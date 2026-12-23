import React, { useEffect, useRef } from 'react';
import type {
  BiomechanicsReport,
  Handedness,
  JointZoneId,
  Landmark3D,
  PoseFrame,
  PowerTier,
  WeightLoadPoint,
} from '../../types/domain';
import { getSideIndices } from '../../biomechanics/scoring';
import { findNearestSilhouetteMask } from '../../biomechanics/segmentationMaskStore';
import { POWER_TIER_COLORS, scoreToGradientRgb, tierToApproxScore } from './hologramUtils';

interface VideoDigitalizedStageProps {
  clipId: string;
  videoUrl: string;
  currentTimeSec: number;
  frame?: PoseFrame;
  report: BiomechanicsReport;
  activeWeight: WeightLoadPoint;
  activeJointTiers?: Record<JointZoneId, PowerTier>;
  handedness: Handedness;
  /** 0 = pure dark-void hologram (reference image style), 0.5 = subtle real-video X-Ray backdrop */
  backdropBlend: number;
}

const LIMB_MESH_SEGMENTS: { a: number; b: number; radiusStart: number; radiusEnd: number }[] = [
  { a: 11, b: 13, radiusStart: 12, radiusEnd: 9 },
  { a: 13, b: 15, radiusStart: 9, radiusEnd: 6.5 },
  { a: 12, b: 14, radiusStart: 12, radiusEnd: 9 },
  { a: 14, b: 16, radiusStart: 9, radiusEnd: 6.5 },
  { a: 23, b: 25, radiusStart: 17, radiusEnd: 12 },
  { a: 25, b: 27, radiusStart: 12, radiusEnd: 7.5 },
  { a: 24, b: 26, radiusStart: 17, radiusEnd: 12 },
  { a: 26, b: 28, radiusStart: 12, radiusEnd: 7.5 },
];

function getVideoDisplayRect(
  containerW: number,
  containerH: number,
  videoW: number,
  videoH: number
) {
  if (!videoW || !videoH) {
    return { offsetX: 0, offsetY: 0, drawW: containerW, drawH: containerH };
  }
  const containerRatio = containerW / Math.max(1, containerH);
  const videoRatio = videoW / Math.max(1, videoH);
  if (videoRatio > containerRatio) {
    const drawW = containerW;
    const drawH = containerW / videoRatio;
    return { offsetX: 0, offsetY: (containerH - drawH) / 2, drawW, drawH };
  }
  const drawH = containerH;
  const drawW = containerH * videoRatio;
  return { offsetX: (containerW - drawW) / 2, offsetY: 0, drawW, drawH };
}

/**
 * Synthesizes a smooth soft-body silhouette alpha mask from 33 landmarks
 * when MediaPipe segmentation masks are not cached in memory (e.g. after page reload).
 */
function buildFallbackBodyMask(
  maskCanvas: HTMLCanvasElement,
  lms: Landmark3D[],
  w: number,
  h: number
): Uint8ClampedArray {
  if (maskCanvas.width !== w || maskCanvas.height !== h) {
    maskCanvas.width = w;
    maskCanvas.height = h;
  }
  const mctx = maskCanvas.getContext('2d', { willReadFrequently: true });
  if (!mctx) return new Uint8ClampedArray(w * h);
  mctx.clearRect(0, 0, w, h);
  mctx.filter = 'blur(3px)';
  mctx.fillStyle = '#ffffff';
  mctx.strokeStyle = '#ffffff';
  mctx.lineCap = 'round';
  mctx.lineJoin = 'round';

  const px = (idx: number) => ({ x: (lms[idx]?.x ?? 0.5) * w, y: (lms[idx]?.y ?? 0.5) * h });
  const nose = px(0);
  const shL = px(11);
  const shR = px(12);
  const hipL = px(23);
  const hipR = px(24);
  const bodyH = Math.max(30, Math.max(px(27).y, px(28).y) - nose.y);
  const sc = Math.max(0.35, Math.min(1.6, bodyH / 120));

  // Torso polygon expanded slightly
  mctx.beginPath();
  mctx.moveTo(shL.x, shL.y);
  mctx.lineTo(shR.x, shR.y);
  mctx.lineTo(hipR.x, hipR.y);
  mctx.lineTo(hipL.x, hipL.y);
  mctx.closePath();
  mctx.lineWidth = 10 * sc;
  mctx.fill();
  mctx.stroke();

  // Head
  mctx.beginPath();
  mctx.arc(nose.x, nose.y, 8.5 * sc, 0, Math.PI * 2);
  mctx.fill();

  // Limbs
  for (const seg of LIMB_MESH_SEGMENTS) {
    const a = px(seg.a);
    const b = px(seg.b);
    mctx.lineWidth = ((seg.radiusStart + seg.radiusEnd) * 0.55) * sc;
    mctx.beginPath();
    mctx.moveTo(a.x, a.y);
    mctx.lineTo(b.x, b.y);
    mctx.stroke();
  }
  mctx.filter = 'none';

  const img = mctx.getImageData(0, 0, w, h).data;
  const out = new Uint8ClampedArray(w * h);
  for (let i = 0; i < w * h; i++) out[i] = img[i * 4 + 3];
  return out;
}

/**
 * Cinema-grade 1:1 Real-Video Holographic Digitalization Stage:
 * Isolates the real athlete directly from the video frame using MediaPipe segmentation masks,
 * remaps their exact silhouette into glowing electric-cyan Fresnel rim + cobalt volumetric shading
 * + internal Sobel edge contours, and locks geodesic wireframe mesh, luminous branching spinal
 * energy pathways, Green/Yellow/Orange/Red power-loss hotspots, and ground-force rings onto them.
 */
export const VideoDigitalizedStage: React.FC<VideoDigitalizedStageProps> = ({
  clipId,
  videoUrl,
  currentTimeSec,
  frame,
  report,
  activeWeight,
  activeJointTiers,
  handedness,
  backdropBlend,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const holoCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fallbackMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastProcessedRef = useRef<{ timeKey: number; ready: boolean; dirty: boolean }>({
    timeKey: -1,
    ready: false,
    dirty: true,
  });
  const liveRef = useRef({
    clipId,
    currentTimeSec,
    frame,
    report,
    activeWeight,
    activeJointTiers,
    handedness,
    backdropBlend,
  });
  liveRef.current = {
    clipId,
    currentTimeSec,
    frame,
    report,
    activeWeight,
    activeJointTiers,
    handedness,
    backdropBlend,
  };

  // Reset processed cache and mark dirty on clip/video change or video frame decode events
  useEffect(() => {
    lastProcessedRef.current = { timeKey: -1, ready: false, dirty: true };
    const vid = videoRef.current;
    if (!vid) return;
    const markDirty = () => {
      lastProcessedRef.current.dirty = true;
    };
    vid.addEventListener('loadeddata', markDirty);
    vid.addEventListener('seeked', markDirty);
    vid.addEventListener('canplay', markDirty);
    return () => {
      vid.removeEventListener('loadeddata', markDirty);
      vid.removeEventListener('seeked', markDirty);
      vid.removeEventListener('canplay', markDirty);
    };
  }, [clipId, videoUrl]);

  // Keep hidden real <video> synced cleanly to exact playhead/scrub timestamp
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (Math.abs(vid.currentTime - currentTimeSec) > 0.02) {
      vid.currentTime = currentTimeSec;
      lastProcessedRef.current.dirty = true;
    }
  }, [currentTimeSec, videoUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const vid = videoRef.current;
    if (!canvas) return;
    if (!sampleCanvasRef.current) sampleCanvasRef.current = document.createElement('canvas');
    if (!holoCanvasRef.current) holoCanvasRef.current = document.createElement('canvas');
    if (!fallbackMaskCanvasRef.current) fallbackMaskCanvasRef.current = document.createElement('canvas');

    let raf = 0;

    const renderFrame = (nowMs: number) => {
      const {
        clipId: curClipId,
        currentTimeSec: curTime,
        frame: curFrame,
        report: curReport,
        activeWeight: curWeight,
        activeJointTiers: curJointTiers,
        handedness: curHand,
        backdropBlend: curBackdrop,
      } = liveRef.current;

      const tAnim = nowMs * 0.0028;
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(1, Math.round(rect.width * dpr));
      const ch = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const w = rect.width;
      const h = rect.height;

      // 1. Deep Futuristic Holographic Lab Void + Subtle Blueprint Grid
      const bgGrad = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      bgGrad.addColorStop(0, '#041a3a');
      bgGrad.addColorStop(0.48, '#020c1e');
      bgGrad.addColorStop(1, '#01050d');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      // Subtle cybernetic background grid
      ctx.strokeStyle = 'rgba(56, 224, 255, 0.055)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 32) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 32) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const vw = vid?.videoWidth || 16;
      const vh = vid?.videoHeight || 9;
      const { offsetX, offsetY, drawW, drawH } = getVideoDisplayRect(w, h, vw, vh);

      // 2. Optional Dimmed Blue-Tinted Real Video Backdrop (0 = pure dark void like reference image)
      const videoReady = Boolean(vid && vid.readyState >= 2 && vid.videoWidth > 0 && vid.videoHeight > 0);
      if (videoReady && vid && curBackdrop > 0.01) {
        ctx.save();
        ctx.globalAlpha = curBackdrop;
        ctx.filter = 'grayscale(100%) contrast(135%) brightness(58%) sepia(100%) hue-rotate(175deg) saturate(260%)';
        ctx.drawImage(vid, offsetX, offsetY, drawW, drawH);
        ctx.restore();
      }

      const lms = curFrame?.landmarks2D;
      const toPx = (lm: Landmark3D) => ({
        x: offsetX + lm.x * drawW,
        y: offsetY + lm.y * drawH,
        vis: lm.visibility,
      });

      // Subtle glowing rotating calibration reticle behind athlete torso
      if (lms && lms.length >= 29) {
        const pelvisMid = {
          x: (toPx(lms[23]).x + toPx(lms[24]).x) / 2,
          y: (toPx(lms[23]).y + toPx(lms[24]).y) / 2,
        };
        const shMid = {
          x: (toPx(lms[11]).x + toPx(lms[12]).x) / 2,
          y: (toPx(lms[11]).y + toPx(lms[12]).y) / 2,
        };
        const center = { x: (pelvisMid.x + shMid.x) / 2, y: (pelvisMid.y + shMid.y) / 2 };
        const ringR = Math.max(48, Math.min(130, drawH * 0.24));
        ctx.save();
        ctx.translate(center.x, center.y);
        ctx.rotate(tAnim * 0.22);
        ctx.strokeStyle = 'rgba(56, 224, 255, 0.18)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([14, 10, 4, 10]);
        ctx.beginPath();
        ctx.arc(0, 0, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 3. PIXEL-EXACT REAL-VIDEO ATHLETE DIGITALIZATION (Fresnel Cyan Silhouette + Internal Edges)
      const sampleCanvas = sampleCanvasRef.current;
      const holoCanvas = holoCanvasRef.current;
      const fallbackCanvas = fallbackMaskCanvasRef.current;

      if (videoReady && vid && sampleCanvas && holoCanvas && fallbackCanvas && lms && lms.length >= 29) {
        const sw = 320;
        const sh = Math.max(120, Math.round((sw * vh) / Math.max(1, vw)));
        if (sampleCanvas.width !== sw || sampleCanvas.height !== sh) {
          sampleCanvas.width = sw;
          sampleCanvas.height = sh;
          holoCanvas.width = sw;
          holoCanvas.height = sh;
        }

        const timeKey = Math.round((vid.currentTime || curTime) * 30);
        // Never lock in a half-seeked frame while browser is still decoding the seek target
        const shouldReprocess =
          !vid.seeking &&
          (lastProcessedRef.current.dirty ||
            !lastProcessedRef.current.ready ||
            lastProcessedRef.current.timeKey !== timeKey);

        if (shouldReprocess) {
          const sctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
          const hctx = holoCanvas.getContext('2d');
          if (sctx && hctx) {
            try {
              sctx.drawImage(vid, 0, 0, sw, sh);
              const srcImg = sctx.getImageData(0, 0, sw, sh);
              const src = srcImg.data;
              const dstImg = hctx.createImageData(sw, sh);
              const dst = dstImg.data;

              // Prefer exact MediaPipe body segmentation mask; fall back smoothly to landmark hull mask
              const segMask = findNearestSilhouetteMask(curClipId, curTime);
              const fallbackAlpha = segMask
                ? null
                : buildFallbackBodyMask(fallbackCanvas, lms, sw, sh);

              // Precompute grayscale luma buffer for fast Sobel internal contour edges
              const lumaBuf = new Uint8Array(sw * sh);
              for (let p = 0, j = 0; p < sw * sh; p++, j += 4) {
                lumaBuf[p] = (src[j] * 77 + src[j + 1] * 150 + src[j + 2] * 29) >> 8;
              }

              const mw = segMask ? segMask.width : sw;
              const mh = segMask ? segMask.height : sh;
              const mData = segMask ? segMask.alpha : fallbackAlpha!;

              const readMask = (x: number, y: number): number => {
                if (segMask) {
                  const mx = Math.min(mw - 1, Math.max(0, Math.floor((x / sw) * mw)));
                  const my = Math.min(mh - 1, Math.max(0, Math.floor((y / sh) * mh)));
                  return mData[my * mw + mx];
                }
                const cx = Math.min(sw - 1, Math.max(0, x));
                const cy = Math.min(sh - 1, Math.max(0, y));
                return mData[cy * sw + cx];
              };

              // Precompute 5 anatomical zone anchors & continuous power scores in sample-canvas coords
              // so Green -> Yellow -> Orange -> Red integrates seamlessly INSIDE the real athlete's body
              const zIdx = getSideIndices(curHand);
              const scoreByZone: Record<JointZoneId, number> = {
                rearHip: 85,
                pelvisCore: 85,
                frontKnee: 85,
                shoulders: 85,
                handsArm: 85,
              };
              for (const diag of curReport.jointDiagnostics) {
                scoreByZone[diag.zone] = diag.score;
              }
              if (curJointTiers) {
                (['rearHip', 'pelvisCore', 'frontKnee', 'shoulders', 'handsArm'] as JointZoneId[]).forEach((z) => {
                  const tierTarget = tierToApproxScore(curJointTiers[z]);
                  scoreByZone[z] = scoreByZone[z] * 0.65 + tierTarget * 0.35;
                });
              }

              const sPt = (i: number) => ({ x: (lms[i]?.x ?? 0.5) * sw, y: (lms[i]?.y ?? 0.5) * sh });
              const sPelvis = {
                x: (sPt(23).x + sPt(24).x) / 2,
                y: (sPt(23).y + sPt(24).y) / 2,
              };
              const sShMid = {
                x: (sPt(11).x + sPt(12).x) / 2,
                y: (sPt(11).y + sPt(12).y) / 2,
              };
              const sBodyH = Math.max(36, Math.max(sPt(27).y, sPt(28).y) - sPt(0).y);
              const invTwoSigmaSq = 1 / (2 * Math.pow(sBodyH * 0.21, 2));

              const fieldNodes = [
                { x: sPt(zIdx.rearHip).x, y: sPt(zIdx.rearHip).y, score: scoreByZone.rearHip },
                { x: sPt(zIdx.rearKnee).x, y: sPt(zIdx.rearKnee).y, score: scoreByZone.rearHip },
                { x: sPelvis.x, y: (sPelvis.y + sShMid.y) / 2, score: scoreByZone.pelvisCore },
                { x: sPt(zIdx.leadKnee).x, y: sPt(zIdx.leadKnee).y, score: scoreByZone.frontKnee },
                { x: sPt(zIdx.leadAnkle).x, y: sPt(zIdx.leadAnkle).y, score: scoreByZone.frontKnee },
                { x: sShMid.x, y: sShMid.y, score: scoreByZone.shoulders },
                { x: sPt(zIdx.rearWrist).x, y: sPt(zIdx.rearWrist).y, score: scoreByZone.handsArm },
                { x: sPt(zIdx.rearElbow).x, y: sPt(zIdx.rearElbow).y, score: scoreByZone.handsArm },
              ];

              for (let y = 1; y < sh - 1; y++) {
                const scanlineMod = y % 3 === 0 ? 1.12 : 0.92;
                const rowOff = y * sw;
                for (let x = 1; x < sw - 1; x++) {
                  const m = readMask(x, y);
                  if (m < 42) continue;

                  // Silhouette Fresnel rim strength (crisp electric-cyan outline around the athlete)
                  const mGx = Math.abs(readMask(x + 2, y) - readMask(x - 2, y));
                  const mGy = Math.abs(readMask(x, y + 2) - readMask(x, y - 2));
                  const rim = Math.min(1, (mGx + mGy) / 145);

                  // Real-video internal Sobel edge strength (preserves muscle, jersey, helmet & arm contours)
                  const idxP = rowOff + x;
                  const gx = Math.abs(lumaBuf[idxP + 1] - lumaBuf[idxP - 1]);
                  const gy = Math.abs(lumaBuf[idxP + sw] - lumaBuf[idxP - sw]);
                  const internalEdge = Math.min(1, (gx + gy) / 62);

                  // Smooth Gaussian-weighted continuous power score at this exact body pixel
                  let wSum = 0.0001;
                  let scoreSum = curReport.overallScore * 0.0001;
                  for (let k = 0; k < fieldNodes.length; k++) {
                    const dx = x - fieldNodes[k].x;
                    const dy = y - fieldNodes[k].y;
                    const wt = Math.exp(-(dx * dx + dy * dy) * invTwoSigmaSq);
                    wSum += wt;
                    scoreSum += wt * fieldNodes[k].score;
                  }
                  const localScore = scoreSum / wSum;
                  const [gr, gg, gb] = scoreToGradientRgb(localScore);

                  const lum = lumaBuf[idxP] / 255;
                  const shade = (0.36 + lum * 0.72 + internalEdge * 0.55) * scanlineMod;
                  const coreMask = Math.min(1, (m - 42) / 135);

                  // Integrate Green->Yellow->Orange->Red into real body shading + electric cyan outer rim
                  const rimMix = Math.min(0.82, rim * 0.95);
                  const baseR = gr * shade;
                  const baseG = gg * shade;
                  const baseB = gb * shade;

                  const r = Math.min(255, Math.round(baseR * (1 - rimMix) + 64 * rimMix + internalEdge * 42));
                  const g = Math.min(255, Math.round(baseG * (1 - rimMix) + 246 * rimMix + internalEdge * 42));
                  const b = Math.min(255, Math.round(baseB * (1 - rimMix) + 255 * rimMix + internalEdge * 48));
                  const a = Math.min(255, Math.round(coreMask * 215 + rim * 115 + internalEdge * 45));

                  const o = idxP * 4;
                  dst[o] = r;
                  dst[o + 1] = g;
                  dst[o + 2] = b;
                  dst[o + 3] = a;
                }
              }

              hctx.putImageData(dstImg, 0, 0);
              lastProcessedRef.current = { timeKey, ready: true, dirty: false };
            } catch {
              // Tainted cross-origin video fallback handled gracefully below
            }
          }
        }

        if (lastProcessedRef.current.ready) {
          // Outer radiant cyan holographic bloom pass
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          ctx.shadowColor = '#00e5ff';
          ctx.shadowBlur = 24;
          ctx.drawImage(holoCanvas, offsetX, offsetY, drawW, drawH);
          // Crisp foreground detail pass
          ctx.shadowBlur = 6;
          ctx.drawImage(holoCanvas, offsetX, offsetY, drawW, drawH);
          ctx.restore();
        }
      }

      if (!lms || lms.length < 29) {
        raf = requestAnimationFrame(renderFrame);
        return;
      }

      // 4. Anatomical Geodesic Wireframe Mesh & Luminous Branching Internal Spine
      const idx = getSideIndices(curHand);
      const shL = toPx(lms[11]);
      const shR = toPx(lms[12]);
      const hipL = toPx(lms[23]);
      const hipR = toPx(lms[24]);
      const nose = toPx(lms[0]);
      const bodyHeightPx = Math.max(60, Math.max(toPx(lms[27]).y, toPx(lms[28]).y) - nose.y);
      const scaleF = Math.max(0.45, Math.min(1.65, bodyHeightPx / 280));

      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // Curved geodesic rib/torso contour mesh lines (signature look of reference hologram)
      ctx.strokeStyle = 'rgba(103, 245, 255, 0.5)';
      ctx.lineWidth = 1.15;
      ctx.shadowColor = '#38f6ff';
      ctx.shadowBlur = 6;
      for (let r = 0; r <= 6; r++) {
        const frac = r / 6;
        const lx = shL.x + (hipL.x - shL.x) * frac;
        const ly = shL.y + (hipL.y - shL.y) * frac;
        const rx = shR.x + (hipR.x - shR.x) * frac;
        const ry = shR.y + (hipR.y - shR.y) * frac;
        const mx = (lx + rx) / 2;
        const my = (ly + ry) / 2 + 4 * scaleF * Math.sin(frac * Math.PI);
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.quadraticCurveTo(mx, my, rx, ry);
        ctx.stroke();
      }
      // Vertical longitude torso mesh lines
      for (let c = 1; c <= 3; c++) {
        const frac = c / 4;
        const tx = shL.x + (shR.x - shL.x) * frac;
        const ty = shL.y + (shR.y - shL.y) * frac;
        const bx = hipL.x + (hipR.x - hipL.x) * frac;
        const by = hipL.y + (hipR.y - hipL.y) * frac;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(bx, by);
        ctx.stroke();
      }

      // Geodesic contour bands wrapping each real limb segment
      for (const seg of LIMB_MESH_SEGMENTS) {
        const a = toPx(lms[seg.a]);
        const b = toPx(lms[seg.b]);
        if (a.vis < 0.25 || b.vis < 0.25) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const nx = -dy / len;
        const ny = dx / len;

        // Twin glowing edge rails along the limb
        ctx.strokeStyle = 'rgba(110, 245, 255, 0.55)';
        ctx.lineWidth = 1.25;
        for (const side of [-1, 1]) {
          const rA = seg.radiusStart * scaleF * side * 0.72;
          const rB = seg.radiusEnd * scaleF * side * 0.72;
          ctx.beginPath();
          ctx.moveTo(a.x + nx * rA, a.y + ny * rA);
          ctx.lineTo(b.x + nx * rB, b.y + ny * rB);
          ctx.stroke();
        }
        // Cross geodesic rings along the limb
        ctx.strokeStyle = 'rgba(56, 224, 255, 0.34)';
        ctx.lineWidth = 0.95;
        for (const f of [0.25, 0.5, 0.75]) {
          const cx = a.x + dx * f;
          const cy = a.y + dy * f;
          const rad = (seg.radiusStart + (seg.radiusEnd - seg.radiusStart) * f) * scaleF * 0.72;
          ctx.beginPath();
          ctx.moveTo(cx - nx * rad, cy - ny * rad);
          ctx.lineTo(cx + nx * rad, cy + ny * rad);
          ctx.stroke();
        }
      }

      // 5. Ground-Force Weight Transfer Rings directly beneath real cleats
      const rearAnkle = toPx(lms[idx.rearAnkle]);
      const leadAnkle = toPx(lms[idx.leadAnkle]);
      const drawFootGauge = (pt: { x: number; y: number }, pct: number, color: string, label: string) => {
        const rx = (20 + (pct / 100) * 30) * scaleF;
        const ry = rx * 0.32;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 16;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 5 * scaleF, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = `${color}66`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 5 * scaleF, rx * 1.32, ry * 1.32, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = color;
        ctx.font = `bold ${Math.max(10, Math.round(11 * scaleF))}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(`${label} ${pct}%`, pt.x, pt.y + ry * 1.32 + 15 * scaleF);
        ctx.restore();
      };
      drawFootGauge(rearAnkle, curWeight.rearPct, '#38f6ff', 'REAR');
      drawFootGauge(leadAnkle, curWeight.frontPct, '#22c55e', 'FRONT');

      // 6. Luminous Internal Kinetic-Chain Spine & Branching Neural/Energy Filaments
      const pelvisMid = { x: (hipL.x + hipR.x) / 2, y: (hipL.y + hipR.y) / 2 };
      const shMid = { x: (shL.x + shR.x) / 2, y: (shL.y + shR.y) / 2 };
      const spineMid = { x: (pelvisMid.x + shMid.x) / 2, y: (pelvisMid.y + shMid.y) / 2 };
      const rearHip = toPx(lms[idx.rearHip]);
      const rearKnee = toPx(lms[idx.rearKnee]);
      const leadHip = toPx(lms[idx.leadHip]);
      const leadKnee = toPx(lms[idx.leadKnee]);
      const rearWrist = toPx(lms[idx.rearWrist]);
      const rearElbow = toPx(lms[idx.rearElbow]);
      const leadElbow = toPx(lms[idx.leadElbow]);
      const leadWrist = toPx(lms[idx.leadWrist]);

      const overallColor = POWER_TIER_COLORS[curReport.overallTier].hex;
      const chainPts = [rearAnkle, rearKnee, rearHip, pelvisMid, spineMid, shMid, rearElbow, rearWrist];
      const branches = [
        [pelvisMid, leadHip, leadKnee, leadAnkle],
        [shMid, leadElbow, leadWrist],
      ];

      ctx.save();
      ctx.strokeStyle = overallColor;
      ctx.shadowColor = overallColor;
      ctx.shadowBlur = 18;
      ctx.lineWidth = Math.max(2.2, 3.2 * scaleF);
      ctx.beginPath();
      chainPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Secondary glowing nerve/kinetic branches
      ctx.lineWidth = Math.max(1.4, 2.0 * scaleF);
      ctx.strokeStyle = '#67f9ff';
      ctx.shadowColor = '#38f6ff';
      for (const br of branches) {
        ctx.beginPath();
        br.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      }

      // Luminous vertebral nodes along the torso spine
      for (let v = 0; v <= 6; v++) {
        const f = v / 6;
        const vx = pelvisMid.x + (shMid.x - pelvisMid.x) * f;
        const vy = pelvisMid.y + (shMid.y - pelvisMid.y) * f;
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = overallColor;
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(vx, vy, 2.6 * scaleF, 0, Math.PI * 2);
        ctx.fill();
      }

      // Animated high-energy pulses climbing the kinetic chain
      const pulsePhase = (tAnim * 0.9) % 1;
      for (let pIdx = 0; pIdx < 4; pIdx++) {
        const u = (pulsePhase + pIdx * 0.25) % 1;
        const segFloat = u * (chainPts.length - 1);
        const s0 = Math.floor(segFloat);
        const s1 = Math.min(chainPts.length - 1, s0 + 1);
        const f = segFloat - s0;
        const px = chainPts[s0].x + (chainPts[s1].x - chainPts[s0].x) * f;
        const py = chainPts[s0].y + (chainPts[s1].y - chainPts[s0].y) * f;
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = overallColor;
        ctx.shadowBlur = 18;
        ctx.beginPath();
        ctx.arc(px, py, 4.2 * scaleF, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 7. Sleek Micro-Pin Joint Telemetry Callouts (NO awkward circles — color gradient lives inside the body!)
      const zoneAnchors: { zone: JointZoneId; pt: { x: number; y: number }; shortLabel: string }[] = [
        { zone: 'rearHip', pt: rearHip, shortLabel: 'REAR HIP' },
        { zone: 'pelvisCore', pt: spineMid, shortLabel: 'CORE COIL' },
        { zone: 'frontKnee', pt: leadKnee, shortLabel: 'FRONT BLOCK' },
        { zone: 'shoulders', pt: shMid, shortLabel: 'TORSO' },
        { zone: 'handsArm', pt: rearWrist, shortLabel: 'HANDS' },
      ];

      for (const z of zoneAnchors) {
        const tier: PowerTier = curJointTiers?.[z.zone] ?? 'green';
        const color = POWER_TIER_COLORS[tier].hex;

        ctx.save();
        // Tiny precision crosshair pin instead of a clunky circle
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(z.pt.x, z.pt.y, 2.4 * scaleF, 0, Math.PI * 2);
        ctx.fill();

        if (tier === 'orange' || tier === 'red' || tier === 'yellow') {
          ctx.globalCompositeOperation = 'source-over';
          const diag = curReport.jointDiagnostics.find((d) => d.zone === z.zone);
          const tagText = `${z.shortLabel} ${diag ? `${diag.score}%` : ''}`.trim();
          const tagW = Math.max(88, tagText.length * 6.4 + 12);
          const tagH = 19;
          const tx = Math.min(w - tagW - 8, z.pt.x + 18);
          const ty = Math.max(8, z.pt.y - 22);
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(z.pt.x + 4, z.pt.y - 2);
          ctx.lineTo(tx, ty + tagH / 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(2, 10, 24, 0.9)';
          ctx.fillRect(tx, ty, tagW, tagH);
          ctx.strokeRect(tx, ty, tagW, tagH);
          ctx.fillStyle = color;
          ctx.font = 'bold 9.5px monospace';
          ctx.textAlign = 'left';
          ctx.fillText(tagText, tx + 6, ty + 13);
        }
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <div className="relative w-full h-full min-h-[450px] bg-[#010611] overflow-hidden flex items-center justify-center">
      {/* Hidden source video element decoded synchronously onto the holographic canvas */}
      <video
        ref={videoRef}
        src={videoUrl}
        crossOrigin="anonymous"
        muted
        playsInline
        preload="auto"
        className="pointer-events-none absolute opacity-0 w-1 h-1"
      />

      {/* Full-HD 1:1 Pixel-Locked Holographic Digitalization Canvas */}
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
