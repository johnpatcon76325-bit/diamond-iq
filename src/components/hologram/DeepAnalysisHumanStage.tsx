import React, { useEffect, useRef } from 'react';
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

interface Pt2 {
  x: number;
  y: number;
}

/**
 * Draws an anatomically tapered muscular segment (e.g. bicep, forearm, quad, calf)
 * onto the volumetric heightmap canvas using smooth bezier muscle contours.
 */
function drawTaperedMuscle(
  ctx: CanvasRenderingContext2D,
  a: Pt2,
  b: Pt2,
  rStart: number,
  rPeak: number,
  peakPos: number,
  rEnd: number
) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.max(4, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;

  const pPeakX = a.x + dx * peakPos;
  const pPeakY = a.y + dy * peakPos;

  ctx.beginPath();
  // Start joint cap
  ctx.moveTo(a.x + nx * rStart, a.y + ny * rStart);
  // Outer muscle belly curve (side +1)
  ctx.quadraticCurveTo(pPeakX + nx * rPeak, pPeakY + ny * rPeak, b.x + nx * rEnd, b.y + ny * rEnd);
  // End joint rounded cap
  ctx.arc(b.x, b.y, rEnd, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
  // Inner muscle belly curve (side -1)
  ctx.quadraticCurveTo(pPeakX - nx * rPeak, pPeakY - ny * rPeak, a.x - nx * rStart, a.y - ny * rStart);
  // Start joint rounded cap
  ctx.arc(a.x, a.y, rStart, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
  ctx.closePath();
  ctx.fill();
}

/**
 * Draws the continuous anatomical silhouette into a 2-pass smooth heightmap
 * (soft blurred outer muscle slope + crisp inner muscle core) so finite-difference
 * 3D normal estimation yields realistic rounded 3D muscle volume with zero joint seams.
 */
function renderAnatomicalHeightmap(
  hctx: CanvasRenderingContext2D,
  pts: Pt2[],
  scale: number,
  BW: number,
  BH: number
) {
  hctx.clearRect(0, 0, BW, BH);

  const shL = pts[11];
  const shR = pts[12];
  const hipL = pts[23];
  const hipR = pts[24];
  const shMid = { x: (shL.x + shR.x) / 2, y: (shL.y + shR.y) / 2 };
  const hipMid = { x: (hipL.x + hipR.x) / 2, y: (hipL.y + hipR.y) / 2 };
  const waistMid = { x: shMid.x * 0.42 + hipMid.x * 0.58, y: shMid.y * 0.42 + hipMid.y * 0.58 };
  const nose = pts[0];
  const neckTop = { x: shMid.x * 0.35 + nose.x * 0.65, y: shMid.y * 0.35 + nose.y * 0.65 };

  const drawBodyPass = (inflate: number, alphaHex: string, blurPx: number) => {
    hctx.save();
    hctx.filter = blurPx > 0 ? `blur(${blurPx}px)` : 'none';
    hctx.fillStyle = alphaHex;

    // 1. Sculpted Athletic Torso (handles both front and rotated side-view perspectives smoothly!)
    const shDist = Math.hypot(shR.x - shL.x, shR.y - shL.y);
    const hipDist = Math.hypot(hipR.x - hipL.x, hipR.y - hipL.y);
    const minTorsoW = 24 * scale;
    const minHipW = 21 * scale;
    const torsoAx = hipMid.x - shMid.x;
    const torsoAy = hipMid.y - shMid.y;
    const torsoLen = Math.max(12, Math.hypot(torsoAx, torsoAy));
    const tNx = -torsoAy / torsoLen;
    const tNy = torsoAx / torsoLen;

    // Guarantee realistic anatomical chest & hip thickness even when turned dead sideways in profile
    const halfChestW = Math.max(minTorsoW, shDist * 0.56) * inflate;
    const halfWaistW = Math.max(minHipW * 0.86, (shDist * 0.38 + hipDist * 0.46) * 0.5) * inflate;
    const halfHipW = Math.max(minHipW, hipDist * 0.58) * inflate;

    hctx.beginPath();
    hctx.moveTo(shMid.x - tNx * halfChestW, shMid.y - tNy * halfChestW);
    hctx.quadraticCurveTo(
      shMid.x - (torsoAx / torsoLen) * 10 * scale,
      shMid.y - (torsoAy / torsoLen) * 10 * scale,
      shMid.x + tNx * halfChestW,
      shMid.y + tNy * halfChestW
    );
    hctx.quadraticCurveTo(
      waistMid.x + tNx * halfWaistW,
      waistMid.y + tNy * halfWaistW,
      hipMid.x + tNx * halfHipW,
      hipMid.y + tNy * halfHipW
    );
    hctx.quadraticCurveTo(
      hipMid.x + (torsoAx / torsoLen) * 14 * scale,
      hipMid.y + (torsoAy / torsoLen) * 14 * scale,
      hipMid.x - tNx * halfHipW,
      hipMid.y - tNy * halfHipW
    );
    hctx.quadraticCurveTo(
      waistMid.x - tNx * halfWaistW,
      waistMid.y - tNy * halfWaistW,
      shMid.x - tNx * halfChestW,
      shMid.y - tNy * halfChestW
    );
    hctx.closePath();
    hctx.fill();

    // Shoulder deltoid & hip glute seamless volume bridges
    for (const j of [shL, shR]) {
      hctx.beginPath();
      hctx.arc(j.x, j.y, 13.5 * scale * inflate, 0, Math.PI * 2);
      hctx.fill();
    }
    for (const j of [hipL, hipR]) {
      hctx.beginPath();
      hctx.arc(j.x, j.y, 14.5 * scale * inflate, 0, Math.PI * 2);
      hctx.fill();
    }

    // 2. Neck & Sculpted Cranium
    drawTaperedMuscle(hctx, shMid, neckTop, 9.5 * scale * inflate, 8.2 * scale * inflate, 0.5, 7.5 * scale * inflate);
    hctx.beginPath();
    hctx.ellipse(
      nose.x,
      nose.y - 2 * scale,
      13.5 * scale * inflate,
      16.5 * scale * inflate,
      Math.atan2(nose.x - shMid.x, -(nose.y - shMid.y)) * 0.4,
      0,
      Math.PI * 2
    );
    hctx.fill();

    // 3. Sculpted Muscular Legs (Hip -> Quad/Hamstring -> Knee -> Gastrocnemius Calf -> Ankle -> Cleat)
    for (const [hIdx, kIdx, aIdx] of [
      [23, 25, 27],
      [24, 26, 28],
    ]) {
      drawTaperedMuscle(
        hctx,
        pts[hIdx],
        pts[kIdx],
        15.5 * scale * inflate,
        16.8 * scale * inflate,
        0.38,
        10.5 * scale * inflate
      );
      drawTaperedMuscle(
        hctx,
        pts[kIdx],
        pts[aIdx],
        10.2 * scale * inflate,
        12.4 * scale * inflate,
        0.34,
        6.4 * scale * inflate
      );
      // Athletic cleat silhouette
      hctx.beginPath();
      hctx.ellipse(
        pts[aIdx].x + 5 * scale,
        pts[aIdx].y + 5 * scale,
        12 * scale * inflate,
        5.5 * scale * inflate,
        0,
        0,
        Math.PI * 2
      );
      hctx.fill();
    }

    // 4. Sculpted Muscular Arms (Shoulder -> Deltoid/Bicep -> Elbow -> Forearm -> Hand)
    for (const [sIdx, eIdx, wIdx] of [
      [11, 13, 15],
      [12, 14, 16],
    ]) {
      drawTaperedMuscle(
        hctx,
        pts[sIdx],
        pts[eIdx],
        11.2 * scale * inflate,
        11.8 * scale * inflate,
        0.42,
        8.0 * scale * inflate
      );
      drawTaperedMuscle(
        hctx,
        pts[eIdx],
        pts[wIdx],
        8.2 * scale * inflate,
        9.4 * scale * inflate,
        0.3,
        5.5 * scale * inflate
      );
      // Hand
      hctx.beginPath();
      hctx.arc(pts[wIdx].x, pts[wIdx].y, 6.4 * scale * inflate, 0, Math.PI * 2);
      hctx.fill();
    }

    hctx.restore();
  };

  // Multi-level heightmap passes create smooth rounded 3D muscle depth (outer soft slope -> crisp inner peak)
  drawBodyPass(1.06, 'rgba(255,255,255,0.42)', 5);
  drawBodyPass(0.94, 'rgba(255,255,255,0.46)', 3);
  drawBodyPass(0.76, 'rgba(255,255,255,0.48)', 2);
  drawBodyPass(0.52, 'rgba(255,255,255,0.35)', 1);
}

/**
 * Revamped Volumetric Holographic Athlete Stage for Deep Analysis:
 * Renders a seamless, anatomically sculpted continuous muscular figure (zero broken paper-doll seams!)
 * using a real-time 3D-normal volumetric heightmap shader with electric-cyan Fresnel rim glow,
 * directional muscle highlights, and a smooth integrated Green -> Yellow -> Orange -> Red
 * power-transfer gradient flowing directly through the body.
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
  const heightBufRef = useRef<HTMLCanvasElement | null>(null);
  const shadedBufRef = useRef<HTMLCanvasElement | null>(null);

  const liveRef = useRef({
    frame,
    report,
    mode,
    handedness,
    activeWeight,
    activeJointTiers,
  });
  liveRef.current = { frame, report, mode, handedness, activeWeight, activeJointTiers };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const BW = 340;
    const BH = 340;
    if (!heightBufRef.current) {
      heightBufRef.current = document.createElement('canvas');
      heightBufRef.current.width = BW;
      heightBufRef.current.height = BH;
    }
    if (!shadedBufRef.current) {
      shadedBufRef.current = document.createElement('canvas');
      shadedBufRef.current.width = BW;
      shadedBufRef.current.height = BH;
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

      // 1. Deep Sci-Fi Holographic Lab Void + Subtle Blueprint Grid
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, 20, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      bg.addColorStop(0, '#041a3a');
      bg.addColorStop(0.5, '#020c1e');
      bg.addColorStop(1, '#01050d');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      ctx.strokeStyle = 'rgba(56, 224, 255, 0.055)';
      ctx.lineWidth = 1;
      for (let gx = 0; gx < w; gx += 30) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      for (let gy = 0; gy < h; gy += 30) {
        ctx.beginPath();
        ctx.moveTo(0, gy);
        ctx.lineTo(w, gy);
        ctx.stroke();
      }

      const lms = curFrame?.landmarks2D;
      const heightBuf = heightBufRef.current;
      const shadedBuf = shadedBufRef.current;
      if (!lms || lms.length < 29 || !heightBuf || !shadedBuf) {
        raf = requestAnimationFrame(render);
        return;
      }

      // Project landmarks cleanly into 340x340 volumetric buffer with exact aspect ratio
      const aspect = curFrame?.videoAspect && Number.isFinite(curFrame.videoAspect) ? curFrame.videoAspect : 1.0;
      const ankleMaxY = Math.max(lms[27]?.y ?? 0.88, lms[28]?.y ?? 0.88);
      const headY = lms[0]?.y ?? 0.2;
      const bodyNormH = Math.max(0.28, ankleMaxY - headY);
      const hipCx = ((lms[23]?.x ?? 0.5) + (lms[24]?.x ?? 0.5)) / 2;
      const pxPerNorm = (BH * 0.72) / bodyNormH;
      const groundY = BH * 0.88;

      const toBuf = (lm: Landmark3D): Pt2 => ({
        x: BW * 0.5 + (lm.x - hipCx) * aspect * pxPerNorm,
        y: groundY - (ankleMaxY - lm.y) * pxPerNorm,
      });

      const pts = lms.map(toBuf);
      const bodyPxH = Math.max(110, groundY - pts[0].y);
      const bodyScale = Math.max(0.55, Math.min(1.25, bodyPxH / 235));

      const shMid = { x: (pts[11].x + pts[12].x) / 2, y: (pts[11].y + pts[12].y) / 2 };
      const pelvisMid = { x: (pts[23].x + pts[24].x) / 2, y: (pts[23].y + pts[24].y) / 2 };
      const neckY = shMid.y * 0.65 + pts[0].y * 0.35;

      // 2. Render Seamless Continuous Anatomical Heightmap + 3D-Normal Volumetric Shader Pass
      const hctx = heightBuf.getContext('2d', { willReadFrequently: true });
      const sctx = shadedBuf.getContext('2d');
      if (hctx && sctx) {
        renderAnatomicalHeightmap(hctx, pts, bodyScale, BW, BH);

        try {
          const hData = hctx.getImageData(0, 0, BW, BH).data;
          const outImg = sctx.createImageData(BW, BH);
          const dst = outImg.data;

          // Build continuous Gaussian field across the 5 biomechanical zones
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

          const invTwoSigmaSq = 1 / (2 * Math.pow(bodyPxH * 0.21, 2));
          const fieldNodes = [
            { x: pts[zIdx.rearHip].x, y: pts[zIdx.rearHip].y, score: scoreByZone.rearHip },
            { x: pts[zIdx.rearKnee].x, y: pts[zIdx.rearKnee].y, score: scoreByZone.rearHip },
            { x: (pelvisMid.x + shMid.x) / 2, y: (pelvisMid.y + shMid.y) / 2, score: scoreByZone.pelvisCore },
            { x: pts[zIdx.leadKnee].x, y: pts[zIdx.leadKnee].y, score: scoreByZone.frontKnee },
            { x: pts[zIdx.leadAnkle].x, y: pts[zIdx.leadAnkle].y, score: scoreByZone.frontKnee },
            { x: shMid.x, y: shMid.y, score: scoreByZone.shoulders },
            { x: pts[zIdx.rearWrist].x, y: pts[zIdx.rearWrist].y, score: scoreByZone.handsArm },
            { x: pts[zIdx.rearElbow].x, y: pts[zIdx.rearElbow].y, score: scoreByZone.handsArm },
          ];

          const readH = (x: number, y: number) => hData[(y * BW + x) * 4 + 3] / 255;

          // Studio key light from upper-front-left (normalized)
          const lx = -0.38;
          const ly = -0.52;
          const lz = 0.76;

          for (let y = 2; y < BH - 2; y++) {
            const scanline = y % 3 === 0 ? 1.09 : 0.94;
            const headCut = y < neckY - 8 ? 0 : y > neckY + 14 ? 1 : (y - (neckY - 8)) / 22;
            const rowOff = y * BW;

            for (let x = 2; x < BW - 2; x++) {
              const hVal = readH(x, y);
              if (hVal < 0.08) continue;

              // True 3D surface normal from smooth heightmap gradient -> rounded sculpted muscle lighting!
              const gx = (readH(x + 2, y) - readH(x - 2, y)) * 2.1;
              const gy = (readH(x, y + 2) - readH(x, y - 2)) * 2.1;
              const nx = -gx;
              const ny = -gy;
              const nz = Math.sqrt(Math.max(0.04, 1 - Math.min(0.96, nx * nx + ny * ny)));
              const nLen = Math.hypot(nx, ny, nz);
              const nnx = nx / nLen;
              const nny = ny / nLen;
              const nnz = nz / nLen;

              // Lambertian muscle shading + subtle specular sheen + electric-cyan Fresnel rim
              const diff = Math.max(0.22, nnx * lx + nny * ly + nnz * lz);
              const spec = Math.pow(Math.max(0, nnx * -0.2 + nny * -0.3 + nnz * 0.93), 14) * 0.55;
              const fresnel = Math.pow(1 - nnz, 1.9);

              // Subtle anatomical geodesic wireframe lines curving across the volumetric depth
              const wireLine =
                Math.abs(Math.sin((y * 0.28 + hVal * 3.5))) > 0.97 ||
                Math.abs(Math.sin((x * 0.24 - hVal * 2.8))) > 0.975
                  ? 0.24
                  : 0;

              let baseR = 14;
              let baseG = 148;
              let baseB = 228;

              if (headCut > 0.01) {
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
                const blend = headCut * 0.88;
                baseR = baseR * (1 - blend) + tr * blend;
                baseG = baseG * (1 - blend) + tg * blend;
                baseB = baseB * (1 - blend) + tb * blend;
              }

              const rimWeight = Math.min(0.86, fresnel * 1.15);
              const lit = (diff * 0.95 + 0.14) * scanline;
              const r = baseR * lit * (1 - rimWeight * 0.45) + 76 * rimWeight + (spec + wireLine) * 165;
              const g = baseG * lit * (1 - rimWeight * 0.2) + 245 * rimWeight + (spec + wireLine) * 215;
              const b = baseB * lit * (1 - rimWeight * 0.1) + 255 * rimWeight + (spec + wireLine) * 235;
              const a = Math.min(255, Math.round(Math.min(1, (hVal - 0.08) / 0.25) * 242));

              const o = (rowOff + x) * 4;
              dst[o] = r > 255 ? 255 : r < 0 ? 0 : r | 0;
              dst[o + 1] = g > 255 ? 255 : g < 0 ? 0 : g | 0;
              dst[o + 2] = b > 255 ? 255 : b < 0 ? 0 : b | 0;
              dst[o + 3] = a;
            }
          }
          sctx.putImageData(outImg, 0, 0);
        } catch {
          // ignore
        }
      }

      // Project 340x340 volumetric figure cleanly into the HD viewport
      const stageSize = Math.min(w * 0.96, h * 0.96);
      const sx0 = (w - stageSize) / 2;
      const sy0 = (h - stageSize) / 2;
      const mapX = (bx: number) => sx0 + (bx / BW) * stageSize;
      const mapY = (by: number) => sy0 + (by / BH) * stageSize;

      // Subtle holographic calibration rings under feet
      const floorCx = mapX((pts[27].x + pts[28].x) / 2);
      const floorCy = mapY(groundY + 5);
      ctx.save();
      ctx.strokeStyle = 'rgba(56, 246, 255, 0.3)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(floorCx, floorCy, stageSize * 0.26, stageSize * 0.052, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(56, 246, 255, 0.14)';
      ctx.beginPath();
      ctx.ellipse(floorCx, floorCy, stageSize * 0.35, stageSize * 0.07, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Composite volumetric glowing sculpted athlete
      ctx.save();
      ctx.shadowColor = 'rgba(0, 229, 255, 0.55)';
      ctx.shadowBlur = 18;
      ctx.drawImage(shadedBuf, sx0, sy0, stageSize, stageSize);
      ctx.restore();

      // 3. Glowing Holographic Bat (Hitting) or Release Trajectory Arc (Pitching/Catching)
      const zIdx = getSideIndices(curHand);
      if (curMode === 'hitting') {
        const handMidX = mapX((pts[15].x + pts[16].x) / 2);
        const handMidY = mapY((pts[15].y + pts[16].y) / 2);
        const elbowMidX = mapX((pts[13].x + pts[14].x) / 2);
        const elbowMidY = mapY((pts[13].y + pts[14].y) / 2);
        const dx = handMidX - elbowMidX;
        const dy = handMidY - elbowMidY - 22;
        const len = Math.max(12, Math.hypot(dx, dy));
        const batLen = stageSize * 0.28;

        ctx.save();
        ctx.strokeStyle = '#67f9ff';
        ctx.shadowColor = '#00e5ff';
        ctx.shadowBlur = 16;
        ctx.lineCap = 'round';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.moveTo(handMidX, handMidY);
        ctx.lineTo(handMidX + (dx / len) * batLen, handMidY + (dy / len) * batLen);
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

      // 4. Rear & Front Ground-Force Weight Rings beneath Cleats
      const drawFootRing = (bx: number, by: number, pct: number, color: string, label: string) => {
        const fx = mapX(bx);
        const fy = mapY(by) + 8;
        const rx = 18 + (pct / 100) * 24;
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
        ctx.fillText(`${label} ${pct}%`, fx, fy + ry + 13);
        ctx.restore();
      };
      drawFootRing(pts[zIdx.rearAnkle].x, pts[zIdx.rearAnkle].y, curWeight.rearPct, '#38f6ff', 'REAR');
      drawFootRing(pts[zIdx.leadAnkle].x, pts[zIdx.leadAnkle].y, curWeight.frontPct, '#22c55e', 'FRONT');

      // 5. Internal Luminous Spinal Kinetic Chain + Streaming Energy Pulses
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
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.shadowColor = overallColor;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 1.8;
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

      // 6. Sleek Hairline Telemetry Callouts for Power-Loss Zones (No awkward circles!)
      const zonePins: { zone: JointZoneId; pt: Pt2; label: string }[] = [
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
        ctx.arc(z.pt.x, z.pt.y, 2.4, 0, Math.PI * 2);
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
  }, []);

  return (
    <div className="relative w-full h-full min-h-[380px] bg-[#010611] overflow-hidden flex items-center justify-center">
      <canvas ref={canvasRef} className="w-full h-full block" />
    </div>
  );
};
