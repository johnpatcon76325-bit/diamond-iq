import { FilesetResolver, PoseLandmarker, type PoseLandmarkerResult } from '@mediapipe/tasks-vision';
import type { Landmark3D, PoseFrame } from '../types/domain';
import { smoothPoseFrames } from './scoring';
import { saveSilhouetteMasks, type SilhouetteMaskFrame } from './segmentationMaskStore';

let cachedLandmarker: PoseLandmarker | null = null;
// Monotonically increasing timestamp across ALL MediaPipe VIDEO calls in the browser session
let globalLastTimestampMs = 0;

const CLOUD_GPU_STORAGE_KEY = 'diamondiq_cloud_gpu_url';
const CLOUD_GPU_DISABLED_SENTINEL = '__disabled__';

export const DEFAULT_CLOUD_GPU_URL =
  'https://johnpatcon76325--diamond-iq-gpu-biomechanicsgpuanalyzer-web-app.us-east.modal.run';

const WASM_ROOT =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304/wasm';
const HEAVY_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/1/pose_landmarker_heavy.task';
const FULL_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task';

export function getCloudGpuEndpoint(): string {
  try {
    const saved = localStorage.getItem(CLOUD_GPU_STORAGE_KEY)?.trim();
    if (saved === CLOUD_GPU_DISABLED_SENTINEL) return '';
    if (saved) return saved.replace(/\/+$/, '');
  } catch {
    // ignore
  }
  const envUrl = (import.meta.env.VITE_CLOUD_POSE_API_URL as string | undefined)?.trim();
  if (envUrl) return envUrl.replace(/\/+$/, '');
  return DEFAULT_CLOUD_GPU_URL;
}

export function setCloudGpuEndpoint(url: string): void {
  try {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) localStorage.setItem(CLOUD_GPU_STORAGE_KEY, clean);
    else localStorage.setItem(CLOUD_GPU_STORAGE_KEY, CLOUD_GPU_DISABLED_SENTINEL);
  } catch {
    // ignore
  }
}

async function getPoseLandmarker(): Promise<PoseLandmarker> {
  if (cachedLandmarker) return cachedLandmarker;
  const vision = await FilesetResolver.forVisionTasks(WASM_ROOT);
  const createModel = (modelUrl: string, delegate: 'GPU' | 'CPU') =>
    PoseLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: modelUrl,
        delegate,
      },
      runningMode: 'VIDEO',
      numPoses: 3,
      minPoseDetectionConfidence: 0.42,
      minPosePresenceConfidence: 0.42,
      minTrackingConfidence: 0.42,
      outputSegmentationMasks: true,
    });

  // Prefer Heavy (highest accuracy in-browser BlazePose) with graceful fallback to Full/CPU
  try {
    cachedLandmarker = await createModel(HEAVY_MODEL_URL, 'GPU');
  } catch {
    try {
      cachedLandmarker = await createModel(FULL_MODEL_URL, 'GPU');
    } catch {
      cachedLandmarker = await createModel(FULL_MODEL_URL, 'CPU');
    }
  }
  return cachedLandmarker;
}

function decodeBase64ToUint8(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/**
 * Calls the Modal Cloud GPU ViTPose-Large + YOLO11x-seg endpoint when configured.
 * Returns null if not configured or unreachable so caller can fall back cleanly.
 */
async function tryCloudGpuExtraction(
  videoUrl: string,
  trimStartSec: number,
  trimEndSec: number,
  anchorXY?: { x: number; y: number } | null,
  onProgress?: (pct: number) => void,
  clipId?: string
): Promise<{ frames: PoseFrame[]; engine: string } | null> {
  const baseUrl = getCloudGpuEndpoint();
  if (!baseUrl || !videoUrl || videoUrl.startsWith('sample://')) return null;

  try {
    onProgress?.(18);
    const vidResp = await fetch(videoUrl);
    if (!vidResp.ok) return null;
    const blob = await vidResp.blob();

    onProgress?.(35);
    const form = new FormData();
    const ext = blob.type.includes('webm')
      ? 'webm'
      : blob.type.includes('quicktime')
        ? 'mov'
        : 'mp4';
    form.append('video', blob, `clip.${ext}`);
    form.append('trim_start', String(Math.max(0, trimStartSec)));
    form.append('trim_end', String(Math.max(trimStartSec + 0.2, trimEndSec)));
    if (anchorXY) {
      form.append('anchor_x', String(anchorXY.x));
      form.append('anchor_y', String(anchorXY.y));
    }

    const analyzeUrl = baseUrl.endsWith('/analyze') ? baseUrl : `${baseUrl}/analyze`;
    const res = await fetch(analyzeUrl, { method: 'POST', body: form });
    if (!res.ok) return null;
    onProgress?.(85);

    const data = (await res.json()) as {
      engine?: string;
      poseFrames?: PoseFrame[];
      silhouetteMasks?: { timeSec: number; width: number; height: number; alphaB64: string }[];
    };

    if (!data.poseFrames || data.poseFrames.length === 0) return null;

    if (clipId && data.silhouetteMasks && data.silhouetteMasks.length > 0) {
      const decoded: SilhouetteMaskFrame[] = data.silhouetteMasks.map((m) => ({
        timeSec: m.timeSec,
        width: m.width,
        height: m.height,
        alpha: decodeBase64ToUint8(m.alphaB64),
      }));
      saveSilhouetteMasks(clipId, decoded);
    }

    onProgress?.(100);
    return {
      frames: data.poseFrames,
      engine: data.engine || 'modal-vitpose-gpu',
    };
  } catch {
    return null;
  }
}

function seekVideo(videoEl: HTMLVideoElement, timeSec: number): Promise<void> {
  const waitPaintedFrame = () =>
    new Promise<void>((res) => {
      const anyVid = videoEl as HTMLVideoElement & {
        requestVideoFrameCallback?: (cb: () => void) => number;
      };
      if (typeof anyVid.requestVideoFrameCallback === 'function') {
        let done = false;
        const t = setTimeout(() => {
          if (!done) {
            done = true;
            res();
          }
        }, 120);
        anyVid.requestVideoFrameCallback(() => {
          if (!done) {
            done = true;
            clearTimeout(t);
            res();
          }
        });
      } else {
        requestAnimationFrame(() => requestAnimationFrame(() => res()));
      }
    });

  if (Math.abs(videoEl.currentTime - timeSec) < 0.002 && videoEl.readyState >= 2) {
    return waitPaintedFrame();
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      videoEl.removeEventListener('seeked', finish);
      videoEl.removeEventListener('error', finish);
      waitPaintedFrame().then(resolve);
    };
    const timer = setTimeout(finish, 2500);
    videoEl.addEventListener('seeked', finish, { once: true });
    videoEl.addEventListener('error', finish, { once: true });
    videoEl.currentTime = timeSec;
  });
}

function averageCoreVisibility(lms: Landmark3D[]): number {
  const key = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  let sum = 0;
  for (const idx of key) sum += lms[idx]?.visibility ?? 0;
  return sum / key.length;
}

/**
 * Selects the primary athlete among up to 3 detected people in frame (e.g. batter vs catcher/umpire).
 * Strongly respects a coach-clicked anchorXY pin on frame 0 and temporal continuity thereafter.
 */
function pickPrimaryAthleteIndex(
  result: PoseLandmarkerResult,
  prevPelvis: { x: number; y: number } | null,
  anchorXY?: { x: number; y: number } | null
): number {
  const candidates = result.landmarks ?? [];
  if (candidates.length <= 1) return 0;

  let bestIdx = 0;
  let bestScore = -Infinity;
  const targetRef = prevPelvis || anchorXY;

  for (let i = 0; i < candidates.length; i++) {
    const raw = candidates[i];
    if (!raw || raw.length < 29) continue;
    const pelvisX = ((raw[23]?.x ?? 0.5) + (raw[24]?.x ?? 0.5)) / 2;
    const pelvisY = ((raw[23]?.y ?? 0.5) + (raw[24]?.y ?? 0.5)) / 2;
    const headY = raw[0]?.y ?? 0.2;
    const footY = Math.max(raw[27]?.y ?? 0.8, raw[28]?.y ?? 0.8);
    const bodyHeight = Math.max(0.05, footY - headY);
    const centerDist = Math.hypot(pelvisX - 0.5, pelvisY - 0.55);

    let visSum = 0;
    for (const k of [0, 11, 12, 23, 24, 25, 26, 27, 28]) visSum += raw[k]?.visibility ?? 0.5;
    const avgVis = visSum / 9;

    const continuity = targetRef
      ? Math.max(0, 1 - Math.hypot(pelvisX - targetRef.x, pelvisY - targetRef.y) * 3.4) * 2.8
      : (1 - centerDist) * 0.9;

    const score = continuity + bodyHeight * 1.65 + avgVis * 0.8;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestIdx;
}

function downsampleMask(
  src: Float32Array,
  srcW: number,
  srcH: number,
  targetW = 160
): { width: number; height: number; alpha: Uint8Array } {
  const w = Math.min(targetW, Math.max(32, srcW));
  const h = Math.max(24, Math.round((w * srcH) / Math.max(1, srcW)));
  const alpha = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(srcH - 1, Math.floor((y / h) * srcH));
    const srcRow = sy * srcW;
    const dstRow = y * w;
    for (let x = 0; x < w; x++) {
      const sx = Math.min(srcW - 1, Math.floor((x / w) * srcW));
      const v = src[srcRow + sx];
      alpha[dstRow + x] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
    }
  }
  return { width: w, height: h, alpha };
}

function suppressOutlierJumps(frames: PoseFrame[]): PoseFrame[] {
  if (frames.length <= 2) return frames;
  const out: PoseFrame[] = [frames[0]];
  for (let i = 1; i < frames.length; i++) {
    const prev = out[out.length - 1];
    const curr = frames[i];
    const prevPelvisX = ((prev.landmarks2D[23]?.x ?? 0.5) + (prev.landmarks2D[24]?.x ?? 0.5)) / 2;
    const currPelvisX = ((curr.landmarks2D[23]?.x ?? 0.5) + (curr.landmarks2D[24]?.x ?? 0.5)) / 2;
    const prevPelvisY = ((prev.landmarks2D[23]?.y ?? 0.5) + (prev.landmarks2D[24]?.y ?? 0.5)) / 2;
    const currPelvisY = ((curr.landmarks2D[23]?.y ?? 0.5) + (curr.landmarks2D[24]?.y ?? 0.5)) / 2;
    const jump = Math.hypot(currPelvisX - prevPelvisX, currPelvisY - prevPelvisY);

    if (jump > 0.22 && averageCoreVisibility(curr.landmarks2D) < 0.72) {
      out.push({
        timeSec: curr.timeSec,
        landmarks2D: prev.landmarks2D,
        landmarks3D: prev.landmarks3D,
        videoAspect: curr.videoAspect,
      });
    } else {
      out.push(curr);
    }
  }
  return out;
}

/**
 * Extracts 33 2D + metric 3D landmarks & silhouette masks from a real video.
 * Routes automatically to Path B Modal Cloud GPU (ViTPose-Large + YOLO11x-seg) if configured,
 * and falls back seamlessly to local MediaPipe PoseLandmarker Heavy.
 */
export async function extractPoseFromVideo(
  videoEl: HTMLVideoElement,
  trimStartSec: number,
  trimEndSec: number,
  onProgress?: (pct: number) => void,
  clipId?: string,
  anchorXY?: { x: number; y: number } | null
): Promise<PoseFrame[]> {
  // 1. Try Path B Cloud GPU (ViTPose + YOLO11x-seg) if configured
  const cloudResult = await tryCloudGpuExtraction(
    videoEl.currentSrc || videoEl.src,
    trimStartSec,
    trimEndSec,
    anchorXY,
    onProgress,
    clipId
  );
  if (cloudResult && cloudResult.frames.length > 0) {
    return cloudResult.frames;
  }

  // 2. Local Browser Fallback: MediaPipe PoseLandmarker Heavy
  const landmarker = await getPoseLandmarker();
  const safeStart = Math.max(0, Number.isFinite(trimStartSec) ? trimStartSec : 0);
  const rawDur = Number.isFinite(videoEl.duration) && videoEl.duration > 0 ? videoEl.duration : trimEndSec;
  const safeEnd = Math.min(rawDur, safeStart + 10, Math.max(safeStart + 0.2, trimEndSec));
  const windowSec = Math.max(0.2, safeEnd - safeStart);
  const fps = windowSec > 5 ? 16 : 24;
  const totalSteps = Math.max(12, Math.min(180, Math.round(windowSec * fps)));

  const wasPaused = videoEl.paused;
  const prevTime = videoEl.currentTime;
  videoEl.pause();

  if (videoEl.readyState < 2) {
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(t);
        videoEl.removeEventListener('loadeddata', done);
        videoEl.removeEventListener('canplay', done);
        resolve();
      };
      const t = setTimeout(done, 3000);
      videoEl.addEventListener('loadeddata', done, { once: true });
      videoEl.addEventListener('canplay', done, { once: true });
    });
  }

  const srcW = videoEl.videoWidth || 960;
  const srcH = videoEl.videoHeight || 540;
  const videoAspect = srcW / Math.max(1, srcH);

  const workW = Math.min(960, srcW);
  const workH = Math.max(180, Math.round((workW * srcH) / Math.max(1, srcW)));
  const workCanvas = document.createElement('canvas');
  workCanvas.width = workW;
  workCanvas.height = workH;
  const workCtx = workCanvas.getContext('2d');

  const frames: PoseFrame[] = [];
  const masks: SilhouetteMaskFrame[] = [];
  let prevPelvis: { x: number; y: number } | null = null;

  for (let i = 0; i < totalSteps; i++) {
    const t = safeStart + (i / Math.max(1, totalSteps - 1)) * windowSec;
    await seekVideo(videoEl, t);
    globalLastTimestampMs = Math.max(globalLastTimestampMs + 33, Math.round(performance.now()));

    let inputSource: HTMLCanvasElement | HTMLVideoElement = videoEl;
    if (workCtx && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
      workCtx.drawImage(videoEl, 0, 0, workW, workH);
      inputSource = workCanvas;
    }

    const result = landmarker.detectForVideo(inputSource, globalLastTimestampMs);
    try {
      const bestIdx = pickPrimaryAthleteIndex(result, prevPelvis, anchorXY);
      const raw2D = result.landmarks?.[bestIdx] ?? [];
      const raw3D = result.worldLandmarks?.[bestIdx] ?? raw2D;

      const lms2D: Landmark3D[] = raw2D.map((p) => ({
        x: p.x,
        y: p.y,
        z: p.z,
        visibility: p.visibility ?? 0.85,
      }));
      const lms3D: Landmark3D[] = raw3D.map((p) => ({
        x: p.x,
        y: p.y,
        z: p.z,
        visibility: p.visibility ?? 0.85,
      }));

      if (lms2D.length === 33) {
        const px = ((lms2D[23]?.x ?? 0.5) + (lms2D[24]?.x ?? 0.5)) / 2;
        const py = ((lms2D[23]?.y ?? 0.5) + (lms2D[24]?.y ?? 0.5)) / 2;
        prevPelvis = { x: px, y: py };

        const timeSec = Number(t.toFixed(3));
        frames.push({
          timeSec,
          landmarks2D: lms2D,
          landmarks3D: lms3D,
          videoAspect,
        });

        const rawMask = result.segmentationMasks?.[bestIdx] ?? result.segmentationMasks?.[0];
        if (rawMask && rawMask.width > 0 && rawMask.height > 0) {
          const f32 = rawMask.getAsFloat32Array();
          const compact = downsampleMask(f32, rawMask.width, rawMask.height, 160);
          masks.push({ timeSec, ...compact });
        }
      }
    } finally {
      if (result.segmentationMasks) {
        for (const m of result.segmentationMasks) {
          try {
            m.close();
          } catch {
            // ignore
          }
        }
      }
    }

    onProgress?.(Math.round(((i + 1) / totalSteps) * 100));
  }

  videoEl.currentTime = prevTime;
  if (!wasPaused) {
    videoEl.play().catch(() => undefined);
  }

  if (clipId && masks.length > 0) {
    saveSilhouetteMasks(clipId, masks);
  }

  return smoothPoseFrames(suppressOutlierJumps(frames), 0.58);
}
