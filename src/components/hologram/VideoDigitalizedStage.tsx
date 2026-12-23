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
import { POWER_TIER_COLORS } from './hologramUtils';

interface VideoDigitalizedStageProps {
  videoUrl: string;
  currentTimeSec: number;
  frame?: PoseFrame;
  report: BiomechanicsReport;
  activeWeight: WeightLoadPoint;
  activeJointTiers?: Record<JointZoneId, PowerTier>;
  handedness: Handedness;
  xrayIntensity: number; // 0..1 (0 = subtle blue tint, 1 = deep X-ray hologram)
}

const LIMB_CAPSULES: { a: number; b: number; thickness: number }[] = [
  { a: 11, b: 13, thickness: 18 },
  { a: 13, b: 15, thickness: 14 },
  { a: 12, b: 14, thickness: 18 },
  { a: 14, b: 16, thickness: 14 },
  { a: 23, b: 25, thickness: 26 },
  { a: 25, b: 27, thickness: 19 },
  { a: 24, b: 26, thickness: 26 },
  { a: 26, b: 28, thickness: 19 },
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
 * 1:1 Pixel-Locked Live Athlete Digitalization Stage:
 * Projects the real video frame through a high-contrast electric-cyan X-Ray hologram filter
 * and locks anatomical holographic contours, fiery internal kinetic-chain pathways,
 * Green/Yellow/Orange/Red joint power halos, and floating callouts directly onto the actual player.
 */
export const VideoDigitalizedStage: React.FC<VideoDigitalizedStageProps> = ({
  videoUrl,
  currentTimeSec,
  frame,
  report,
  activeWeight,
  activeJointTiers,
  handedness,
  xrayIntensity,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseAnimRef = useRef(0);

  // Keep underlying real video synced to exact scrub/play timestamp
  useEffect(() => {
    const vid = videoRef.current;
    if (!vid) return;
    if (Math.abs(vid.currentTime - currentTimeSec) > 0.025) {
      vid.currentTime = currentTimeSec;
    }
  }, [currentTimeSec, videoUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const vid = videoRef.current;
    if (!canvas) return;
    let raf = 0;

    const renderFrame = (nowMs: number) => {
      phaseAnimRef.current = nowMs * 0.003;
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
      ctx.clearRect(0, 0, w, h);

      const { offsetX, offsetY, drawW, drawH } = getVideoDisplayRect(
        w,
        h,
        vid?.videoWidth || 16,
        vid?.videoHeight || 9
      );

      const lms = frame?.landmarks2D;
      if (!lms || lms.length < 29) {
        raf = requestAnimationFrame(renderFrame);
        return;
      }

      const toPx = (lm: Landmark3D) => ({
        x: offsetX + lm.x * drawW,
        y: offsetY + lm.y * drawH,
        vis: lm.visibility,
      });

      const idx = getSideIndices(handedness);
      const shL = toPx(lms[11]);
      const shR = toPx(lms[12]);
      const hipL = toPx(lms[23]);
      const hipR = toPx(lms[24]);
      const nose = toPx(lms[0]);
      const bodyHeightPx = Math.max(
        60,
        Math.max(toPx(lms[27]).y, toPx(lms[28]).y) - nose.y
      );
      const scaleF = Math.max(0.45, Math.min(1.65, bodyHeightPx / 280));

      // 1. Holographic Glowing Translucent Anatomical Hull (locked 1:1 onto the real player!)
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      // Sculpted torso polygon with glowing cyan X-ray rim
      ctx.beginPath();
      ctx.moveTo(shL.x, shL.y);
      ctx.lineTo(shR.x, shR.y);
      ctx.lineTo(hipR.x, hipR.y);
      ctx.lineTo(hipL.x, hipL.y);
      ctx.closePath();
      const torsoGrad = ctx.createLinearGradient(
        (shL.x + shR.x) / 2,
        shL.y,
        (hipL.x + hipR.x) / 2,
        hipL.y
      );
      torsoGrad.addColorStop(0, 'rgba(0, 229, 255, 0.34)');
      torsoGrad.addColorStop(0.5, 'rgba(14, 116, 214, 0.22)');
      torsoGrad.addColorStop(1, 'rgba(0, 229, 255, 0.32)');
      ctx.fillStyle = torsoGrad;
      ctx.shadowColor = '#00E5FF';
      ctx.shadowBlur = 18;
      ctx.fill();
      ctx.strokeStyle = 'rgba(103, 243, 255, 0.85)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      // Horizontal anatomical rib/contour scan lines across torso
      ctx.shadowBlur = 6;
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.42)';
      ctx.lineWidth = 1.1;
      for (let r = 1; r <= 5; r++) {
        const frac = r / 6;
        const lx = shL.x + (hipL.x - shL.x) * frac;
        const ly = shL.y + (hipL.y - shL.y) * frac;
        const rx = shR.x + (hipR.x - shR.x) * frac;
        const ry = shR.y + (hipR.y - shR.y) * frac;
        ctx.beginPath();
        ctx.moveTo(lx, ly);
        ctx.lineTo(rx, ry);
        ctx.stroke();
      }

      // Translucent cyan holographic limb envelopes locked to actual arms & legs
      ctx.lineCap = 'round';
      for (const limb of LIMB_CAPSULES) {
        const a = toPx(lms[limb.a]);
        const b = toPx(lms[limb.b]);
        if (a.vis < 0.2 || b.vis < 0.2) continue;
        // Outer soft cyan glow
        ctx.strokeStyle = 'rgba(14, 165, 233, 0.28)';
        ctx.lineWidth = limb.thickness * scaleF;
        ctx.shadowColor = '#00E5FF';
        ctx.shadowBlur = 14;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        // Crisp inner holographic bone edge
        ctx.strokeStyle = 'rgba(165, 243, 252, 0.78)';
        ctx.lineWidth = Math.max(1.8, 2.6 * scaleF);
        ctx.shadowBlur = 6;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      // Head cybernetic scan halo
      if (nose.vis > 0.25) {
        const headR = 16 * scaleF;
        ctx.strokeStyle = 'rgba(103, 243, 255, 0.85)';
        ctx.fillStyle = 'rgba(0, 229, 255, 0.16)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(nose.x, nose.y, headR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // 2. Ground-Force Weight Load Rings directly under rear & lead cleats
      const rearAnkle = toPx(lms[idx.rearAnkle]);
      const leadAnkle = toPx(lms[idx.leadAnkle]);
      const drawFootGauge = (pt: { x: number; y: number }, pct: number, color: string, label: string) => {
        const rx = (18 + (pct / 100) * 28) * scaleF;
        const ry = rx * 0.34;
        ctx.save();
        ctx.strokeStyle = color;
        ctx.shadowColor = color;
        ctx.shadowBlur = 14;
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 5 * scaleF, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = color;
        ctx.font = `bold ${Math.max(10, Math.round(11 * scaleF))}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(`${label} ${pct}%`, pt.x, pt.y + ry + 16 * scaleF);
        ctx.restore();
      };
      drawFootGauge(rearAnkle, activeWeight.rearPct, '#00E5FF', 'REAR');
      drawFootGauge(leadAnkle, activeWeight.frontPct, '#22C55E', 'FRONT');

      // 3. Fiery Internal Kinetic-Chain Energy Pathway (rear foot -> rear hip -> pelvis -> spine -> shoulders -> hands)
      const pelvisMid = { x: (hipL.x + hipR.x) / 2, y: (hipL.y + hipR.y) / 2 };
      const shMid = { x: (shL.x + shR.x) / 2, y: (shL.y + shR.y) / 2 };
      const spineMid = { x: (pelvisMid.x + shMid.x) / 2, y: (pelvisMid.y + shMid.y) / 2 };
      const rearHip = toPx(lms[idx.rearHip]);
      const rearKnee = toPx(lms[idx.rearKnee]);
      const leadKnee = toPx(lms[idx.leadKnee]);
      const rearWrist = toPx(lms[idx.rearWrist]);
      const rearElbow = toPx(lms[idx.rearElbow]);

      const chainPts = [rearAnkle, rearKnee, rearHip, pelvisMid, spineMid, shMid, rearElbow, rearWrist];
      const overallColor = POWER_TIER_COLORS[report.overallTier].hex;

      ctx.save();
      ctx.strokeStyle = overallColor;
      ctx.shadowColor = overallColor;
      ctx.shadowBlur = 18;
      ctx.lineWidth = Math.max(2.5, 3.6 * scaleF);
      ctx.beginPath();
      chainPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();

      // Animated luminous energy pulses riding up the kinetic chain
      const pulsePhase = phaseAnimRef.current % 1;
      for (let pIdx = 0; pIdx < 4; pIdx++) {
        const u = (pulsePhase + pIdx * 0.25) % 1;
        const segFloat = u * (chainPts.length - 1);
        const s0 = Math.floor(segFloat);
        const s1 = Math.min(chainPts.length - 1, s0 + 1);
        const f = segFloat - s0;
        const px = chainPts[s0].x + (chainPts[s1].x - chainPts[s0].x) * f;
        const py = chainPts[s0].y + (chainPts[s1].y - chainPts[s0].y) * f;
        ctx.fillStyle = '#FFFFFF';
        ctx.shadowColor = overallColor;
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(px, py, 4.2 * scaleF, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // 4. Color-Coded Joint Power-Loss Target Cores (Green / Yellow / Orange / Red) + Callout Tags
      const zoneAnchors: { zone: JointZoneId; pt: { x: number; y: number }; shortLabel: string }[] = [
        { zone: 'rearHip', pt: rearHip, shortLabel: 'REAR HIP' },
        { zone: 'pelvisCore', pt: spineMid, shortLabel: 'CORE COIL' },
        { zone: 'frontKnee', pt: leadKnee, shortLabel: 'FRONT BLOCK' },
        { zone: 'shoulders', pt: shMid, shortLabel: 'TORSO' },
        { zone: 'handsArm', pt: rearWrist, shortLabel: 'HANDS' },
      ];

      const pulseR = 1 + 0.16 * Math.sin(phaseAnimRef.current * 4.5);
      for (const z of zoneAnchors) {
        const tier: PowerTier = activeJointTiers?.[z.zone] ?? 'green';
        const color = POWER_TIER_COLORS[tier].hex;
        const baseR = (tier === 'red' ? 14 : tier === 'orange' ? 12 : 9.5) * scaleF;

        ctx.save();
        // Outer volumetric aura
        const aura = ctx.createRadialGradient(z.pt.x, z.pt.y, 1, z.pt.x, z.pt.y, baseR * 2.2 * pulseR);
        aura.addColorStop(0, color);
        aura.addColorStop(0.5, `${color}66`);
        aura.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(z.pt.x, z.pt.y, baseR * 2.2 * pulseR, 0, Math.PI * 2);
        ctx.fill();

        // Crisp concentric HUD ring
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(z.pt.x, z.pt.y, baseR * pulseR, 0, Math.PI * 2);
        ctx.stroke();

        // Hot core dot
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(z.pt.x, z.pt.y, 3 * scaleF, 0, Math.PI * 2);
        ctx.fill();

        // Highlight orange/red power-loss joints directly with crisp floating HUD label
        if (tier === 'orange' || tier === 'red') {
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = 'rgba(5, 9, 20, 0.86)';
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2;
          const tagW = 84;
          const tagH = 18;
          const tx = Math.min(w - tagW - 8, z.pt.x + 14);
          const ty = Math.max(8, z.pt.y - 22);
          ctx.fillRect(tx, ty, tagW, tagH);
          ctx.strokeRect(tx, ty, tagW, tagH);
          ctx.fillStyle = color;
          ctx.font = 'bold 9.5px monospace';
          ctx.textAlign = 'left';
          ctx.fillText(z.shortLabel, tx + 5, ty + 12.5);
        }
        ctx.restore();
      }

      ctx.restore();
      raf = requestAnimationFrame(renderFrame);
    };

    raf = requestAnimationFrame(renderFrame);
    return () => cancelAnimationFrame(raf);
  }, [frame, report, activeWeight, activeJointTiers, handedness]);

  const filterCss = `grayscale(${Math.round(55 + xrayIntensity * 45)}%) contrast(${Math.round(
    115 + xrayIntensity * 60
  )}%) brightness(${Math.round(92 - xrayIntensity * 22)}%) sepia(${Math.round(
    xrayIntensity * 100
  )}%) hue-rotate(165deg) saturate(${Math.round(140 + xrayIntensity * 300)}%)`;

  return (
    <div className="relative w-full h-full min-h-[420px] bg-[#040812] overflow-hidden flex items-center justify-center">
      {/* Real Athlete Video Rendered through Electric-Cyan Digital X-Ray Filter */}
      <video
        ref={videoRef}
        src={videoUrl}
        crossOrigin="anonymous"
        muted
        playsInline
        style={{ filter: filterCss }}
        className="w-full h-full object-contain"
      />

      {/* Subtle Dark Sci-Fi Vignette + Scanlines */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, transparent 45%, rgba(4, 8, 18, 0.85) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(0, 229, 255, 0.16) 0px, rgba(0, 229, 255, 0.16) 1px, transparent 1px, transparent 4px)',
        }}
      />

      {/* 1:1 Pixel-Locked Digitalized Biomechanics Overlay Canvas */}
      <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 w-full h-full z-10" />
    </div>
  );
};
