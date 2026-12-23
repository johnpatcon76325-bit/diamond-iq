"""
DiamondIQ Cloud GPU Biomechanics Worker (Path B — Modal Serverless NVIDIA L4/T4)
================================================================================
Runs state-of-the-art Vision Transformer pose estimation (ViTPose) + YOLO11x person
tracking & pixel-exact silhouette segmentation + Savitzky-Golay biomechanical smoothing
on uploaded 2–10s baseball clips (hitting, pitching, catching).

Cost: Covered under Modal's $30/month free Starter compute credit (~$0.005–$0.02/clip).

Deploy in 2 commands:
    pip install modal
    modal setup
    modal deploy modal_backend/analyze_video.py
"""

import base64
import math
import os
import tempfile
import traceback
from typing import Any

import modal

app = modal.App("diamond-iq-gpu")
model_cache = modal.Volume.from_name("diamond-iq-model-cache", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.11")
    .apt_install("ffmpeg", "libgl1", "libglib2.0-0")
    .env({"HF_HOME": "/cache/hf", "YOLO_CONFIG_DIR": "/cache/yolo"})
    .pip_install(
        "fastapi[standard]>=0.115.0",
        "python-multipart>=0.0.9",
        "torch>=2.4.0",
        "torchvision>=0.19.0",
        "transformers>=4.46.0",
        "ultralytics>=8.3.0",
        "opencv-python-headless>=4.10.0",
        "numpy>=1.26.0",
        "scipy>=1.13.0",
        "pillow>=10.4.0",
        "accelerate>=0.34.0",
    )
)

# COCO-17 -> MediaPipe-33 index mapping for seamless drop-in compatibility with DiamondIQ
COCO17_TO_MP33 = {
    0: 0,   # nose
    1: 2,   # left eye
    2: 5,   # right eye
    3: 7,   # left ear
    4: 8,   # right ear
    5: 11,  # left shoulder
    6: 12,  # right shoulder
    7: 13,  # left elbow
    8: 14,  # right elbow
    9: 15,  # left wrist
    10: 16, # right wrist
    11: 23, # left hip
    12: 24, # right hip
    13: 25, # left knee
    14: 26, # right knee
    15: 27, # left ankle
    16: 28, # right ankle
}


def _coco17_to_mp33(
    kpts: list[tuple[float, float, float]],
    width: int,
    height: int,
) -> tuple[list[dict[str, float]], list[dict[str, float]]]:
    """Converts 17 ViTPose COCO keypoints (px x, y, conf) into 33 MediaPipe-compatible
    normalized 2D landmarks + aspect-true metric 3D landmarks."""
    aspect = width / max(1.0, float(height))
    lms2d = [{"x": 0.5, "y": 0.5, "z": 0.0, "visibility": 0.0} for _ in range(33)]

    for coco_i, mp_i in COCO17_TO_MP33.items():
        if coco_i < len(kpts):
            x_px, y_px, conf = kpts[coco_i]
            lms2d[mp_i] = {
                "x": float(max(0.0, min(1.0, x_px / max(1, width)))),
                "y": float(max(0.0, min(1.0, y_px / max(1, height)))),
                "z": 0.0,
                "visibility": float(max(0.0, min(1.0, conf))),
            }

    # Populate foot/hand auxiliary points smoothly from ankles & wrists
    for ankle_i, heel_i, toe_i in [(27, 29, 31), (28, 30, 32)]:
        a = lms2d[ankle_i]
        lms2d[heel_i] = {"x": a["x"], "y": min(1.0, a["y"] + 0.02), "z": 0.0, "visibility": a["visibility"]}
        lms2d[toe_i] = {"x": a["x"], "y": min(1.0, a["y"] + 0.025), "z": 0.0, "visibility": a["visibility"]}

    # Estimate torso-relative 3D depth (z) from shoulder/hip foreshortening + limb proportions
    sh_l, sh_r = lms2d[11], lms2d[12]
    hip_l, hip_r = lms2d[23], lms2d[24]
    ankle_y = max(lms2d[27]["y"], lms2d[28]["y"])
    head_y = lms2d[0]["y"]
    body_h = max(0.25, ankle_y - head_y)

    # Shoulder & hip foreshortening estimate for yaw depth
    sh_span_norm = abs(sh_l["x"] - sh_r["x"]) * aspect / body_h
    hip_span_norm = abs(hip_l["x"] - hip_r["x"]) * aspect / body_h
    sh_depth = math.sqrt(max(0.0, 0.24**2 - min(0.24, sh_span_norm) ** 2)) * 0.5
    hip_depth = math.sqrt(max(0.0, 0.16**2 - min(0.16, hip_span_norm) ** 2)) * 0.5

    sh_sign = 1.0 if sh_l["x"] >= sh_r["x"] else -1.0
    hip_sign = 1.0 if hip_l["x"] >= hip_r["x"] else -1.0
    lms2d[11]["z"] = -sh_depth * sh_sign
    lms2d[12]["z"] = sh_depth * sh_sign
    lms2d[23]["z"] = -hip_depth * hip_sign
    lms2d[24]["z"] = hip_depth * hip_sign
    lms2d[13]["z"] = lms2d[11]["z"] * 0.9
    lms2d[14]["z"] = lms2d[12]["z"] * 0.9
    lms2d[15]["z"] = lms2d[11]["z"] * 0.85
    lms2d[16]["z"] = lms2d[12]["z"] * 0.85

    # Build true metric 3D worldLandmarks (meters, centered at hip midpoint)
    hip_cx = (hip_l["x"] + hip_r["x"]) / 2.0
    hip_cy = (hip_l["y"] + hip_r["y"]) / 2.0
    scale_m = 1.68 / body_h
    lms3d = []
    for lm in lms2d:
        lms3d.append(
            {
                "x": round((lm["x"] - hip_cx) * aspect * scale_m, 4),
                "y": round((lm["y"] - hip_cy) * scale_m, 4),
                "z": round(lm["z"] * scale_m, 4),
                "visibility": round(lm["visibility"], 3),
            }
        )

    return lms2d, lms3d


def _smooth_sequence(frames: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Applies Savitzky-Golay biomechanical filtering across all 33 joints to remove
    high-frequency pixel jitter while preserving peak swing/pitch acceleration."""
    from scipy.signal import savgol_filter
    import numpy as np

    n = len(frames)
    if n < 7:
        return frames
    win = min(7, n if n % 2 == 1 else n - 1)
    if win < 5:
        return frames

    for field in ("landmarks2D", "landmarks3D"):
        for j in range(33):
            for axis in ("x", "y", "z"):
                vals = np.array([f[field][j][axis] for f in frames], dtype=np.float64)
                smoothed = savgol_filter(vals, window_length=win, polyorder=2)
                for i in range(n):
                    frames[i][field][j][axis] = round(float(smoothed[i]), 5)
    return frames


@app.cls(
    gpu=["T4", "A10G", "L4"],
    image=image,
    volumes={"/cache": model_cache},
    scaledown_window=30,
    timeout=180,
)
class BiomechanicsGPUAnalyzer:
    @modal.enter()
    def load_models(self):
        import torch
        from transformers import AutoProcessor, VitPoseForPoseEstimation
        from ultralytics import YOLO

        os.makedirs("/cache/hf", exist_ok=True)
        os.makedirs("/cache/yolo", exist_ok=True)
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        # YOLO11x-seg detects all people & generates pixel-exact silhouette masks
        self.detector = YOLO("/cache/yolo/yolo11x-seg.pt")
        # ViTPose-Large Vision Transformer for high-speed sports joint accuracy
        model_id = "usyd-community/vitpose-plus-large"
        self.processor = AutoProcessor.from_pretrained(model_id)
        self.pose_model = VitPoseForPoseEstimation.from_pretrained(model_id).to(self.device)
        self.pose_model.eval()
        model_cache.commit()

    def _pick_target_person(
        self,
        boxes_xyxy: list[list[float]],
        img_w: int,
        img_h: int,
        prev_center: tuple[float, float] | None,
        anchor_xy: tuple[float, float] | None,
    ) -> int:
        if len(boxes_xyxy) == 1:
            return 0
        best_idx = 0
        best_score = -1e9
        ref = prev_center or anchor_xy or (0.5, 0.55)
        for i, (x1, y1, x2, y2) in enumerate(boxes_xyxy):
            cx = ((x1 + x2) / 2.0) / max(1, img_w)
            cy = ((y1 + y2) / 2.0) / max(1, img_h)
            bh = max(0.05, (y2 - y1) / max(1, img_h))
            dist = math.hypot(cx - ref[0], cy - ref[1])
            proximity = max(0.0, 1.0 - dist * 2.8)
            score = proximity * (2.6 if prev_center or anchor_xy else 1.1) + bh * 1.6
            if score > best_score:
                best_score = score
                best_idx = i
        return best_idx

    def _run_analysis(
        self,
        raw_bytes: bytes,
        filename: str = "clip.mp4",
        trim_start: float = 0.0,
        trim_end: float = 10.0,
        anchor_x: float | None = None,
        anchor_y: float | None = None,
    ) -> dict[str, Any]:
        import cv2
        import numpy as np
        import torch
        from PIL import Image

        _, ext = os.path.splitext(filename or "clip.mp4")
        safe_ext = ext if ext.lower() in (".mp4", ".webm", ".mov", ".m4v", ".avi") else ".mp4"
        with tempfile.NamedTemporaryFile(suffix=safe_ext, delete=False) as tmp:
            tmp.write(raw_bytes)
            tmp_path = tmp.name

        try:
            cap = cv2.VideoCapture(tmp_path)
            fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
            vid_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 960)
            vid_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 540)
            duration = total_frames / max(1.0, fps)

            safe_start = max(0.0, float(trim_start))
            safe_end = min(duration if duration > 0 else float(trim_end), safe_start + 10.0, max(safe_start + 0.2, float(trim_end)))
            target_fps = 24.0 if (safe_end - safe_start) <= 5.0 else 16.0
            step = max(1, int(round(fps / target_fps)))

            start_f = int(safe_start * fps)
            end_f = int(safe_end * fps) if total_frames > 0 else start_f + int((safe_end - safe_start) * fps)
            cap.set(cv2.CAP_PROP_POS_FRAMES, start_f)

            anchor_xy = (
                (float(anchor_x), float(anchor_y))
                if anchor_x is not None and anchor_y is not None
                else None
            )
            prev_center: tuple[float, float] | None = None

            pose_frames: list[dict[str, Any]] = []
            masks_out: list[dict[str, Any]] = []
            aspect = vid_w / max(1.0, float(vid_h))
            mask_w = 160
            mask_h = max(24, int(round(mask_w * vid_h / max(1, vid_w))))

            f_idx = start_f
            while f_idx <= end_f and len(pose_frames) < 180:
                ok, frame_bgr = cap.read()
                if not ok:
                    break
                if (f_idx - start_f) % step != 0:
                    f_idx += 1
                    continue

                time_sec = round(f_idx / max(1.0, fps), 3)
                det = self.detector.predict(frame_bgr, classes=[0], conf=0.35, verbose=False)[0]
                if det.boxes is None or len(det.boxes) == 0:
                    f_idx += 1
                    continue

                boxes_xyxy = det.boxes.xyxy.cpu().numpy().tolist()
                best_i = self._pick_target_person(boxes_xyxy, vid_w, vid_h, prev_center, anchor_xy)
                x1, y1, x2, y2 = boxes_xyxy[best_i]
                prev_center = (((x1 + x2) / 2.0) / max(1, vid_w), ((y1 + y2) / 2.0) / max(1, vid_h))

                # Convert YOLO xyxy -> COCO xywh for ViTPose
                box_coco = [[[float(x1), float(y1), float(max(4.0, x2 - x1)), float(max(4.0, y2 - y1))]]]
                pil_img = Image.fromarray(cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2RGB))

                inputs = self.processor(pil_img, boxes=box_coco, return_tensors="pt").to(self.device)
                with torch.no_grad():
                    outputs = self.pose_model(**inputs, dataset_index=torch.tensor([0], device=self.device))
                results = self.processor.post_process_pose_estimation(outputs, boxes=box_coco)
                person_pose = results[0][0]
                raw_kpts = person_pose["keypoints"]
                raw_sc = person_pose["scores"]
                kpts_xy = raw_kpts.detach().cpu().numpy() if hasattr(raw_kpts, "cpu") else np.asarray(raw_kpts)
                kpts_sc = raw_sc.detach().cpu().numpy() if hasattr(raw_sc, "cpu") else np.asarray(raw_sc)
                kpts = [(float(kpts_xy[k][0]), float(kpts_xy[k][1]), float(kpts_sc[k])) for k in range(len(kpts_xy))]

                lms2d, lms3d = _coco17_to_mp33(kpts, vid_w, vid_h)
                pose_frames.append(
                    {
                        "timeSec": time_sec,
                        "landmarks2D": lms2d,
                        "landmarks3D": lms3d,
                        "videoAspect": round(aspect, 4),
                    }
                )

                # Extract pixel-exact athlete silhouette mask from YOLO11x-seg
                if det.masks is not None and best_i < len(det.masks.data):
                    raw_mask = det.masks.data[best_i].cpu().numpy()
                    resized = cv2.resize(raw_mask, (mask_w, mask_h), interpolation=cv2.INTER_LINEAR)
                    u8 = np.clip(resized * 255.0, 0, 255).astype(np.uint8)
                    masks_out.append(
                        {
                            "timeSec": time_sec,
                            "width": mask_w,
                            "height": mask_h,
                            "alphaB64": base64.b64encode(u8.tobytes()).decode("ascii"),
                        }
                    )

                f_idx += 1

            cap.release()
            pose_frames = _smooth_sequence(pose_frames)

            return {
                "engine": "modal-vitpose-large-yolo11x-seg",
                "frameCount": len(pose_frames),
                "videoAspect": round(aspect, 4),
                "poseFrames": pose_frames,
                "silhouetteMasks": masks_out,
            }
        finally:
            if os.path.exists(tmp_path):
                os.unlink(tmp_path)

    @modal.asgi_app()
    def web_app(self):
        from fastapi import FastAPI, Request
        from fastapi.middleware.cors import CORSMiddleware
        from fastapi.responses import JSONResponse

        api = FastAPI(title="DiamondIQ Cloud GPU Biomechanics")
        api.add_middleware(
            CORSMiddleware,
            allow_origins=["*"],
            allow_methods=["*"],
            allow_headers=["*"],
        )

        @api.get("/health")
        async def health():
            return {"status": "ok", "engine": "modal-vitpose-large-yolo11x-seg"}

        @api.post("/analyze")
        async def analyze(request: Request):
            try:
                form = await request.form()
                upload = form.get("video")
                if upload is None or not hasattr(upload, "read"):
                    return JSONResponse(status_code=400, content={"error": "Missing video upload"})
                raw_bytes = await upload.read()
                filename = getattr(upload, "filename", None) or "clip.mp4"
                trim_start = float(form.get("trim_start", 0.0) or 0.0)
                trim_end = float(form.get("trim_end", 10.0) or 10.0)
                ax_raw = form.get("anchor_x")
                ay_raw = form.get("anchor_y")
                anchor_x = float(ax_raw) if ax_raw not in (None, "") else None
                anchor_y = float(ay_raw) if ay_raw not in (None, "") else None
                return self._run_analysis(
                    raw_bytes,
                    filename,
                    trim_start,
                    trim_end,
                    anchor_x,
                    anchor_y,
                )
            except Exception as exc:
                return JSONResponse(
                    status_code=500,
                    content={"error": str(exc), "traceback": traceback.format_exc()},
                )

        return api
