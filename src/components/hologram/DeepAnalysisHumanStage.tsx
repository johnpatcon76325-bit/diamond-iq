import React, { useEffect, useRef, useState } from 'react';
import type {
  BiomechanicsReport,
  Handedness,
  JointZoneId,
  Landmark3D,
  MechanicMode,
  PoseFrame,
  PowerTier,
  WeightLoadPoint,
} from '../../types/domain';
import { getSideIndices } from '../../biomechanics/scoring';
import { POWER_TIER_COLORS, scoreToGradientRgb, tierToApproxScore } from './hologramUtils';

interface DeepAnalysisHumanStageProps {
  frame?: PoseFrame;
  report: BiomechanicsReport;
  mode: MechanicMode;
  handedness: Handedness;
  activeWeight: WeightLoadPoint;
  activeJointTiers?: Record<JointZoneId, PowerTier>;
}

interface PartSpec {
  id: string;
  // Normalized crop rectangle on public/anatomy/hologram-front.jpg (480x640)
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  // Anchor top & bottom points inside the cropped sprite (0..1 of sprite)
  topX: number;
  topY: number;
  botX: number;
  botY: number;
  widthMult: number;
  feather: number;
}

const SRC_W = 480;
const SRC_H = 640;

const ANATOMY_PARTS: Record<string, PartSpec> = {
  head: {
    id: 'head',
    sx: 0.41,
    sy: 0.045,
    sw: 0.18,
    sh: 0.175,
    topX: 0.5,
    topY: 0.18,
    botX: 0.5,
    botY: 0.92,
    widthMult: 1.02,
    feather: 0.16,
  },
  torso: {
    id: 'torso',
    sx: 0.34,
    sy: 0.19,
    sw: 0.32,
    sh: 0.355,
    topX: 0.5,
    topY: 0.12,
    botX: 0.5,
    botY: 0.88,
    widthMult: 1.05,
    feather: 0.14,
  },
  leftUpperArm: {
    id: 'leftUpperArm',
    sx: 0.285,
    sy: 0.21,
    sw: 0.125,
    sh: 0.18,
    topX: 0.72,
    topY: 0.18,
    botX: 0.28,
    botY: 0.88,
    widthMult: 1.05,
    feather: 0.22,
  },
  rightUpperArm: {
    id: 'rightUpperArm',
    sx: 0.59,
    sy: 0.21,
    sw: 0.125,
    sh: 0.18,
    topX: 0.28,
    topY: 0.18,
    botX: 0.72,
    botY: 0.88,
    widthMult: 1.05,
    feather: 0.22,
  },
  leftForearm: {
    id: 'leftForearm',
    sx: 0.21,
    sy: 0.355,
    sw: 0.13,
    sh: 0.225,
    topX: 0.74,
    topY: 0.12,
    botX: 0.32,
    botY: 0.78,
    widthMult: 1.08,
    feather: 0.18,
  },
  rightForearm: {
    id: 'rightForearm',
    sx: 0.66,
    sy: 0.355,
    sw: 0.13,
    sh: 0.225,
    topX: 0.26,
    topY: 0.12,
    botX: 0.68,
    botY: 0.78,
    widthMult: 1.08,
    feather: 0.18,
  },
  leftThigh: {
    id: 'leftThigh',
    sx: 0.36,
    sy: 0.48,
    sw: 0.135,
    sh: 0.235,
    topX: 0.56,
    topY: 0.12,
    botX: 0.44,
    botY: 0.9,
    widthMult: 1.06,
    feather: 0.2,
  },
  rightThigh: {
    id: 'rightThigh',
    sx: 0.505,
    sy: 0.48,
    sw: 0.135,
    sh: 0.235,
    topX: 0.44,
    topY: 0.12,
    botX: 0.56,
    botY: 0.9,
    widthMult: 1.06,
    feather: 0.2,
  },
  leftCalf: {
    id: 'leftCalf',
    sx: 0.34,
    sy: 0.675,
    sw: 0.13,
    sh: 0.285,
    topX: 0.58,
    topY: 0.1,
    botX: 0.5,
    botY: 0.86,
    widthMult: 1.06,
    feather: 0.16,
  },
  rightCalf: {
    id: 'rightCalf',
    sx: 0.53,
    sy: 0.675,
    sw: 0.13,
    sh: 0.285,
    topX: 0.42,
    topY: 0.1,
    botX: 0.5,
    botY: 0.86,
    widthMult: 1.06,
    feather: 0.16,
  },
};

interface ExtractedPart {
  spec: PartSpec;
  canvas: HTMLCanvasElement;
  restLen: number;
  restAngle: number;
  topPxX: number;
  topPxY: number;
}

/**
 * Slices a softly feathered anatomical body-part sprite from the photorealistic
 * holographic human image, knocking out pitch-black background so joints overlap seamlessly.
 */
function extractFeatheredPart(srcCanvas: HTMLCanvasElement, spec: PartSpec): ExtractedPart {
  const pw = Math.max(24, Math.round(spec.sw * SRC_W));
  const ph = Math.max(24, Math.round(spec.sh * SRC_H));
  const sx = Math.round(spec.sx * SRC_W);
  const sy = Math.round(spec.sy * SRC_H);

  const partCanvas = document.createElement('canvas');
  partCanvas.width = pw;
  partCanvas.height = ph;
  const ctx = partCanvas.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.drawImage(srcCanvas, sx, sy, pw, ph, 0, 0, pw, ph);
    try {
      const img = ctx.getImageData(0, 0, pw, ph);
      const d = img.data;
      const cx = pw / 2;
      const cy = ph / 2;
      const rx = pw * 0.49;
      const ry = ph * 0.49;

      for (let y = 0; y < ph; y++) {
        for (let x = 0; x < pw; x++) {
          const i = (y * pw + x) * 4;
          const maxC = Math.max(d[i], d[i + 1], d[i + 2]);
          if (maxC < 16) {
            d[i + 3] = 0;
            continue;
          }
          // Smooth radial oval feather near crop edge so limbs blend organically at joints
          const nx = (x - cx) / rx;
          const ny = (y - cy) / ry;
          const rDist = Math.hypot(nx, ny);
          const edgeStart = 1 - spec.feather;
          const edgeFade =
            rDist <= edgeStart
              ? 1
              : rDist >= 1.05
                ? 0
                : Math.max(0, 1 - (rDist - edgeStart) / (1.05 - edgeStart));
          const bgAlpha = Math.min(1, (maxC - 14) / 38);
          d[i + 3] = Math.round(255 * edgeFade * bgAlpha);
        }
      }
      ctx.putImageData(img, 0, 0);
    } catch {
      // ignore
    }
  }

  const topPxX = spec.topX * pw;
  const topPxY = spec.topY * ph;
  const botPxX = spec.botX * pw;
  const botPxY = spec.botY * ph;
  const dx = botPxX - topPxX;
  const dy = botPxY - topPxY;

  return {
    spec,
    canvas: partCanvas,
    restLen: Math.max(10, Math.hypot(dx, dy)),
    restAngle: Math.atan2(dy, dx),
    topPxX,
    topPxY,
  };
}

/**
 * Photorealistic Animated Holographic Human Stage for Deep Analysis:
 * Uses the EXACT SAME sculpted muscular holographic human as Body Comp,
 * articulated live to all 33 pose landmarks on every frame, with a seamless
 * continuous Green -> Yellow -> Orange -> Red thermal gradient integrated right into the muscles!
 */
export const DeepAnalysisHumanStage: React.FC<DeepAnalysisHumanStageProps> = ({
  frame,
  report,
  mode,
  handedness,
  activeWeight,
  activeJointTiers,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rigBufRef = useRef<HTMLCanvasElement | null>(null);
  const partsRef = useRef<Record<string, ExtractedPart> | null>(null);
  const [partsReady, setPartsReady] = useState(false);

  const liveRef = useRef({
    frame,
    report,
    mode,
    handedness,
    activeWeight,
    activeJointTiers,
  });
  liveRef.current = { frame, report, mode, handedness, activeWeight, activeJointTiers };

  // Preload photorealistic sculpted holographic human & extract feathered anatomical parts once
  useEffect(() => {
    let cancelled = false;
    const base = import.meta.env.BASE_URL || './';
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      const src = document.createElement('canvas');
      src.width = SRC_W;
      src.height = SRC_H;
      const sctx = src.getContext('2d', { willReadFrequently: true });
      if (!sctx) return;
      sctx.drawImage(img, 0, 0, SRC_W, SRC_H);
      const extracted: Record<string, ExtractedPart> = {};
      for (const [key, spec] of Object.entries(ANATOMY_PARTS)) {
        extracted[key] = extractFeatheredPart(src, spec);
      }
      partsRef.current = extracted;
      setPartsReady(true);
    };
    img.src = `${base}anatomy/hologram-front.jpg`;
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!rigBufRef.current) {
      rigBufRef.current = document.createElement('canvas');
      rigBufRef.current.width = 420;
      rigBufRef.current.height = 420;
    }

    let raf = 0;

    const render = (nowMs: number) => {
      const {
        frame: curFrame,
        report: curReport,
        mode: curMode,
        handedness: curHand,
        activeWeight: curWeight,
        activeJointTiers: curTiers,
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

      // 1. Deep Holographic Lab Void + Perspective Floor Scanner Grid
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      bg.addColorStop(0, '#041a3a');
      bg.addColorStop(0.5, '#020c1e');
      bg.addColorStop(1, '#01050d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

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

      const lms = curFrame?.landmarks2D;
      const parts = partsRef.current;
      const rigBuf = rigBufRef.current;
      if (!lms || lms.length < 29 || !rigBuf) {
        raf = requestAnimationFrame(render);
        return;
      }

      // Compute clean aspect-preserved stage projection into the 420x420 rig buffer
      const BW = rigBuf.width;
      const BH = rigBuf.height;
      const aspect = curFrame?.videoAspect && Number.isFinite(curFrame.videoAspect) ? curFrame.videoAspect : 1.0;

      const ankleMaxY = Math.max(lms[27]?.y ?? 0.88, lms[28]?.y ?? 0.88);
      const headY = lms[0]?.y ?? 0.2;
      const bodyNormH = Math.max(0.28, ankleMaxY - headY);
      const hipCx = ((lms[23]?.x ?? 0.5) + (lms[24]?.x ?? 0.5)) / 2;
      const pxPerNorm = (BH * 0.74) / bodyNormH;
      const groundY = BH * 0.88;

      const toBuf = (lm: Landmark3D) => ({
        x: BW * 0.5 + (lm.x - hipCx) * aspect * pxPerNorm,
        y: groundY - (ankleMaxY - lm.y) * pxPerNorm,
        z: lm.z ?? 0,
      });

      const pts = lms.map(toBuf);
      const shMid = { x: (pts[11].x + pts[12].x) / 2, y: (pts[11].y + pts[12].y) / 2, z: (pts[11].z + pts[12].z) / 2 };
      const pelvisMid = { x: (pts[23].x + pts[24].x) / 2, y: (pts[23].y + pts[24].y) / 2, z: (pts[23].z + pts[24].z) / 2 };
      const neckAnchor = { x: shMid.x + (pts[0].x - shMid.x) * 0.32, y: shMid.y + (pts[0].y - shMid.y) * 0.32, z: shMid.z };
      const headTop = { x: pts[0].x + (pts[0].x - neckAnchor.x) * 0.65, y: pts[0].y + (pts[0].y - neckAnchor.y) * 0.65, z: pts[0].z };

      // 2. Render Articulated Photorealistic Human Parts into Offscreen Buffer
      const rctx = rigBuf.getContext('2d', { willReadFrequently: true });
      if (rctx && parts) {
        rctx.clearRect(0, 0, BW, BH);

        const drawRigPart = (
          partKey: string,
          from: { x: number; y: number },
          to: { x: number; y: number },
          extraWidth = 1.0,
          extraLen = 1.0
        ) => {
          const part = parts[partKey];
          if (!part) return;
          const dx = to.x - from.x;
          const dy = to.y - from.y;
          const targetLen = Math.max(12, Math.hypot(dx, dy) * extraLen);
          const targetAngle = Math.atan2(dy, dx);
          const scaleY = targetLen / part.restLen;
          const scaleX = scaleY * part.spec.widthMult * extraWidth;

          rctx.save();
          rctx.translate(from.x, from.y);
          rctx.rotate(targetAngle - part.restAngle);
          rctx.scale(scaleX, scaleY);
          rctx.drawImage(part.canvas, -part.topPxX, -part.topPxY);
          rctx.restore();
        };

        // Depth-sort limbs (further z drawn behind torso, nearer z drawn in front!)
        const drawList: { z: number; draw: () => void }[] = [
          { z: (pts[23].z + pts[25].z) / 2 - 0.02, draw: () => drawRigPart('leftThigh', pts[23], pts[25], 1.05, 1.08) },
          { z: (pts[24].z + pts[26].z) / 2 - 0.02, draw: () => drawRigPart('rightThigh', pts[24], pts[26], 1.05, 1.08) },
          { z: (pts[25].z + pts[27].z) / 2 - 0.01, draw: () => drawRigPart('leftCalf', pts[25], pts[27], 1.04, 1.1) },
          { z: (pts[26].z + pts[28].z) / 2 - 0.01, draw: () => drawRigPart('rightCalf', pts[26], pts[28], 1.04, 1.1) },
          {
            z: (shMid.z + pelvisMid.z) / 2,
            draw: () => {
              // Keep realistic athletic torso width even during 3/4 side rotation
              const shSpan = Math.hypot(pts[11].x - pts[12].x, pts[11].y - pts[12].y);
              const torsoH = Math.max(30, Math.hypot(pelvisMid.x - shMid.x, pelvisMid.y - shMid.y));
              const twistWidth = Math.max(0.76, Math.min(1.12, (shSpan / (torsoH * 0.72)) * 0.55 + 0.45));
              drawRigPart('torso', shMid, pelvisMid, twistWidth, 1.12);
            },
          },
          { z: pts[0].z + 0.01, draw: () => drawRigPart('head', headTop, neckAnchor, 1.05, 1.12) },
          { z: (pts[11].z + pts[13].z) / 2 + 0.03, draw: () => drawRigPart('leftUpperArm', pts[11], pts[13], 1.06, 1.08) },
          { z: (pts[12].z + pts[14].z) / 2 + 0.03, draw: () => drawRigPart('rightUpperArm', pts[12], pts[14], 1.06, 1.08) },
          { z: (pts[13].z + pts[15].z) / 2 + 0.04, draw: () => drawRigPart('leftForearm', pts[13], pts[15], 1.05, 1.12) },
          { z: (pts[14].z + pts[16].z) / 2 + 0.04, draw: () => drawRigPart('rightForearm', pts[14], pts[16], 1.05, 1.12) },
        ];

        // MediaPipe smaller z = closer to camera, so draw largest z first
        drawList.sort((a, b) => b.z - a.z);
        for (const item of drawList) item.draw();

        // 3. Pixel-Level Continuous Green -> Yellow -> Orange -> Red Thermal Gradient
        // Integrated RIGHT INTO the sculpted photorealistic muscle fibers (exact Body Comp look!)
        try {
          const rigImg = rctx.getImageData(0, 0, BW, BH);
          const d = rigImg.data;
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
          if (curTiers) {
            (['rearHip', 'pelvisCore', 'frontKnee', 'shoulders', 'handsArm'] as JointZoneId[]).forEach((z) => {
              const tScore = tierToApproxScore(curTiers[z]);
              scoreByZone[z] = scoreByZone[z] * 0.65 + tScore * 0.35;
            });
          }

          const bodyPxH = Math.max(120, groundY - pts[0].y);
          const invTwoSigmaSq = 1 / (2 * Math.pow(bodyPxH * 0.2, 2));
          const fieldNodes = [
            { x: pts[zIdx.rearHip].x, y: pts[zIdx.rearHip].y, score: scoreByZone.rearHip },
            { x: pts[zIdx.rearKnee].x, y: pts[zIdx.rearKnee].y, score: scoreByZone.rearHip },
            { x: (pelvisMid.x + shMid.x) / 2, y: (pelvisMid.y + shMid.y) / 2, score: scoreByZone.pelvisCore },
            { x: pts[zIdx.leadKnee].x, y: pts[zIdx.leadKnee].y, score: scoreByZone.frontKnee },
            { x: pts[zIdx.leadHip].x, y: pts[zIdx.leadHip].y, score: (scoreByZone.frontKnee + scoreByZone.pelvisCore) / 2 },
            { x: shMid.x, y: shMid.y, score: scoreByZone.shoulders },
            { x: pts[zIdx.rearWrist].x, y: pts[zIdx.rearWrist].y, score: scoreByZone.handsArm },
            { x: pts[zIdx.rearElbow].x, y: pts[zIdx.rearElbow].y, score: scoreByZone.handsArm },
          ];
          const headYCutoff = neckAnchor.y;

          for (let y = 0; y < BH; y++) {
            const rowOff = y * BW;
            // Keep head/face in crisp glowing cyan hologram while muscles below neck carry the smooth gradient
            const headBlendFactor =
              y < headYCutoff - 12 ? 0 : y > headYCutoff + 16 ? 1 : (y - (headYCutoff - 12)) / 28;

            for (let x = 0; x < BW; x++) {
              const i = (rowOff + x) * 4;
              const alpha = d[i + 3];
              if (alpha < 12) continue;

              const sr = d[i];
              const sg = d[i + 1];
              const sb = d[i + 2];
              if (headBlendFactor <= 0.01) continue;

              let wSum = 0.0001;
              let sSum = curReport.overallScore * 0.0001;
              for (let k = 0; k < fieldNodes.length; k++) {
                const dx = x - fieldNodes[k].x;
                const dy = y - fieldNodes[k].y;
                const wt = Math.exp(-(dx * dx + dy * dy) * invTwoSigmaSq);
                wSum += wt;
                sSum += wt * fieldNodes[k].score;
              }

              const localScore = sSum / wSum;
              const [tr, tg, tb] = scoreToGradientRgb(localScore);

              // Preserve sculpted human muscle tone & glowing cyan wireframe highlights
              const lum = (sr * 0.22 + sg * 0.56 + sb * 0.22) / 255;
              const blend = Math.min(0.84, Math.pow(Math.min(1, wSum), 0.7) * 0.86) * headBlendFactor;
              const rimPreserve = lum > 0.72 ? (lum - 0.72) * 1.45 : 0;
              const toneScale = 0.28 + lum * 1.18;

              let r = sr * (1 - blend) + tr * toneScale * blend;
              let g = sg * (1 - blend) + tg * toneScale * blend;
              let b = sb * (1 - blend) + tb * toneScale * blend;

              if (rimPreserve > 0) {
                r += 35 * rimPreserve;
                g += 115 * rimPreserve;
                b += 135 * rimPreserve;
              }

              d[i] = r > 255 ? 255 : r < 0 ? 0 : r | 0;
              d[i + 1] = g > 255 ? 255 : g < 0 ? 0 : g | 0;
              d[i + 2] = b > 255 ? 255 : b < 0 ? 0 : b | 0;
            }
          }
          rctx.putImageData(rigImg, 0, 0);
        } catch {
          // ignore
        }
      }

      // Project the 420x420 rig buffer centered cleanly into the main HD viewport
      const stageSize = Math.min(w * 0.96, h * 0.96);
      const sx0 = (w - stageSize) / 2;
      const sy0 = (h - stageSize) / 2;
      const mapX = (bx: number) => sx0 + (bx / BW) * stageSize;
      const mapY = (by: number) => sy0 + (by / BH) * stageSize;

      // Subtle sci-fi floor calibration rings under athlete
      const floorCenterX = mapX((pts[27].x + pts[28].x) / 2);
      const floorCenterY = mapY(groundY + 6);
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 246, 255, 0.28)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(floorCenterX, floorCenterY, stageSize * 0.28, stageSize * 0.055, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 246, 255, 0.14)';
      ctx.beginPath();
      ctx.ellipse(floorCenterX, floorCenterY, stageSize * 0.36, stageSize * 0.072, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Draw the glowing photorealistic animated human
      ctx.save();
      ctx.shadowColor = 'rgba(0, 229, 255, 0.5)';
      ctx.shadowBlur = 18;
      ctx.drawImage(rigBuf, sx0, sy0, stageSize, stageSize);
      ctx.restore();

      // 4. Holographic Bat (Hitting) or Release Trajectory Arc (Pitching/Catching)
      const zIdx = getSideIndices(curHand);
      if (curMode === 'hitting') {
        const handMidX = mapX((pts[15].x + pts[16].x) / 2);
        const handMidY = mapY((pts[15].y + pts[16].y) / 2);
        const elbowMidX = mapX((pts[13].x + pts[14].x) / 2);
        const elbowMidY = mapY((pts[13].y + pts[14].y) / 2);
        const dx = handMidX - elbowMidX;
        const dy = handMidY - elbowMidY - 24;
        const len = Math.max(12, Math.hypot(dx, dy));
        const batLen = stageSize * 0.28;
        const tipX = handMidX + (dx / len) * batLen;
        const tipY = handMidY + (dy / len) * batLen;

        ctx.save();
        ctx.strokeStyle = '#67f9ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 16;
        ctx.lineCap = 'round';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(handMidX, handMidY);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      } else {
        const handX = mapX(pts[zIdx.rearWrist].x);
        const handY = mapY(pts[zIdx.rearWrist].y);
        const dir = curHand === 'R' ? 1 : -1;
        ctx.save();
        ctx.strokeStyle = '#38f6ff';
        ctx.shadowColor = '#38f6ff';
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.4;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(handX, handY);
        ctx.quadraticCurveTo(handX + dir * 55, handY - 18, handX + dir * 120, handY + 4);
        ctx.stroke();
        ctx.restore();
      }

      // 5. Rear & Front Ground-Force Weight Rings beneath Cleats
      const drawFootRing = (bx: number, by: number, pct: number, color: string, label: string) => {
        const fx = mapX(bx);
        const fy = mapY(by) + 8;
        const rx = 18 + (pct / 100) * 26;
        const ry = rx * 0.3;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(fx, fy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = 'bold 10.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`${label} ${pct}%`, fx, fy + ry + 14);
        ctx.restore();
      };
      drawFootRing(pts[zIdx.rearAnkle].x, pts[zIdx.rearAnkle].y, curWeight.rearPct, '#38f6ff', 'REAR');
      drawFootRing(pts[zIdx.leadAnkle].x, pts[zIdx.leadAnkle].y, curWeight.frontPct, '#22c55e', 'FRONT');

      // 6. Luminous Internal Kinetic Energy Pulses Climbing the Spine
      const chain = [
        pts[zIdx.rearAnkle],
        pts[zIdx.rearKnee],
        pts[zIdx.rearHip],
        pelvisMid,
        shMid,
        pts[zIdx.rearElbow],
        pts[zIdx.rearWrist],
      ].map((p) => ({ x: mapX(p.x), y: mapY(p.y) }));

      const overallColor = POWER_TIER_COLORS[curReport.overallTier].hex;
      ctx.save();
      ctx.strokeStyle = `${overallColor}aa`;
      ctx.shadowColor = overallColor;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;
      ctx.beginPath();
      chain.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      const phase = (tAnim * 0.85) % 1;
      for (let p = 0; p < 3; p++) {
        const u = (phase + p * 0.33) % 1;
        const seg = u * (chain.length - 1);
        const s0 = Math.floor(seg);
        const s1 = Math.min(chain.length - 1, s0 + 1);
        const f = seg - s0;
        const px = chain[s0].x + (chain[s1].x - chain[s0].x) * f;
        const py = chain[s0].y + (chain[s1].y - chain[s0].y) * f;
        ctx.fillStyle = '#ffffff';
        ctx.shadowColor = overallColor;
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 7. Sleek Micro-Pin Telemetry Tags for Power-Loss Zones (No awkward circles!)
      const zonePins: { zone: JointZoneId; pt: { x: number; y: number }; label: string }[] = [
        { zone: 'rearHip', pt: { x: mapX(pts[zIdx.rearHip].x), y: mapY(pts[zIdx.rearHip].y) }, label: 'REAR HIP' },
        {
          zone: 'pelvisCore',
          pt: { x: mapX((pelvisMid.x + shMid.x) / 2), y: mapY((pelvisMid.y + shMid.y) / 2) },
          label: 'CORE COIL',
        },
        { zone: 'frontKnee', pt: { x: mapX(pts[zIdx.leadKnee].x), y: mapY(pts[zIdx.leadKnee].y) }, label: 'FRONT BLOCK' },
        { zone: 'shoulders', pt: { x: mapX(shMid.x), y: mapY(shMid.y) }, label: 'TORSO' },
        { zone: 'handsArm', pt: { x: mapX(pts[zIdx.rearWrist].x), y: mapY(pts[zIdx.rearWrist].y) }, label: 'HANDS' },
      ];

      for (const z of zonePins) {
        const tier: PowerTier = curTiers?.[z.zone] ?? 'green';
        if (tier === 'green') continue;
        const color = POWER_TIER_COLORS[tier].hex;
        const diag = curReport.jointDiagnostics.find((d) => d.zone === z.zone);
        const text = `${z.label} ${diag ? `${diag.score}%` : ''}`.trim();
        const tagW = Math.max(88, text.length * 6.3 + 12);
        const tagH = 19;
        const toRight = z.pt.x < w * 0.58;
        const tx = toRight ? Math.min(w - tagW - 8, z.pt.x + 28) : Math.max(8, z.pt.x - tagW - 28);
        const ty = Math.max(10, Math.min(h - tagH - 10, z.pt.y - 16));

        ctx.save();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(z.pt.x, z.pt.y, 2.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(z.pt.x, z.pt.y);
        ctx.lineTo(toRight ? tx : tx + tagW, ty + tagH / 2);
        ctx.stroke();

        ctx.fillStyle = 'rgba(2, 10, 24, 0.92)';
        ctx.fillRect(tx, ty, tagW, tagH);
        ctx.strokeRect(tx, ty, tagW, tagH);
        ctx.fillStyle = color;
        ctx.font = 'bold 9.5px monospace';
        ctx.textAlign = 'left';
        ctx.fillText(text, tx + 6, ty + 13);
        ctx.restore();
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf);
  }, [partsReady]);

  return (
    <div className="relative w-full h-full min-h-[460px] bg-[#010611] overflow-hidden flex items-center justify-center">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
