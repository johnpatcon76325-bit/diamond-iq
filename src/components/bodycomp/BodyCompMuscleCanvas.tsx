import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dumbbell } from 'lucide-react';
import type { MuscleGroupId, MuscleStrengthRating } from '../../types/domain';
import { POWER_TIER_COLORS, scoreToGradientRgb } from '../hologram/hologramUtils';

export type AnatomyView = 'front' | 'back';

interface MuscleLobe {
  id: MuscleGroupId;
  cx: number; // 0..1 normalized X on 3:4 anatomy canvas
  cy: number; // 0..1 normalized Y on 3:4 anatomy canvas
  rx: number; // horizontal Gaussian spread
  ry: number; // vertical Gaussian spread
}

/**
 * Calibrated anatomical muscle-field lobes mapped precisely onto
 * public/anatomy/hologram-front.jpg and public/anatomy/hologram-back.jpg.
 * Overlapping Gaussian fields create a seamless continuous gradient
 * (Green -> Yellow -> Orange -> Red) integrated directly into the muscle fibers.
 */
const FRONT_MUSCLE_LOBES: MuscleLobe[] = [
  // Shoulders (Deltoids L & R)
  { id: 'shoulders', cx: 0.362, cy: 0.252, rx: 0.068, ry: 0.056 },
  { id: 'shoulders', cx: 0.638, cy: 0.252, rx: 0.068, ry: 0.056 },
  // Chest (Pectorals L & R)
  { id: 'chest', cx: 0.445, cy: 0.266, rx: 0.066, ry: 0.052 },
  { id: 'chest', cx: 0.555, cy: 0.266, rx: 0.066, ry: 0.052 },
  // Core & Obliques (Rectus Abdominis + Obliques)
  { id: 'coreObliques', cx: 0.5, cy: 0.368, rx: 0.088, ry: 0.095 },
  { id: 'coreObliques', cx: 0.43, cy: 0.382, rx: 0.052, ry: 0.075 },
  { id: 'coreObliques', cx: 0.57, cy: 0.382, rx: 0.052, ry: 0.075 },
  // Forearms & Grip (L & R)
  { id: 'forearmsGrip', cx: 0.292, cy: 0.435, rx: 0.055, ry: 0.1 },
  { id: 'forearmsGrip', cx: 0.708, cy: 0.435, rx: 0.055, ry: 0.1 },
  // Quads (L & R)
  { id: 'quads', cx: 0.432, cy: 0.592, rx: 0.068, ry: 0.125 },
  { id: 'quads', cx: 0.568, cy: 0.592, rx: 0.068, ry: 0.125 },
  // Calves / Lower Leg (L & R)
  { id: 'calves', cx: 0.408, cy: 0.785, rx: 0.048, ry: 0.102 },
  { id: 'calves', cx: 0.592, cy: 0.785, rx: 0.048, ry: 0.102 },
];

const BACK_MUSCLE_LOBES: MuscleLobe[] = [
  // Rear Deltoids / Shoulders (L & R)
  { id: 'shoulders', cx: 0.362, cy: 0.252, rx: 0.068, ry: 0.056 },
  { id: 'shoulders', cx: 0.638, cy: 0.252, rx: 0.068, ry: 0.056 },
  // Upper Back, Traps & Lats
  { id: 'upperBack', cx: 0.5, cy: 0.242, rx: 0.112, ry: 0.078 },
  { id: 'upperBack', cx: 0.428, cy: 0.332, rx: 0.07, ry: 0.095 },
  { id: 'upperBack', cx: 0.572, cy: 0.332, rx: 0.07, ry: 0.095 },
  // Forearms & Grip (L & R)
  { id: 'forearmsGrip', cx: 0.295, cy: 0.435, rx: 0.055, ry: 0.1 },
  { id: 'forearmsGrip', cx: 0.705, cy: 0.435, rx: 0.055, ry: 0.1 },
  // Glutes & Hamstrings (Posterior Chain L & R)
  { id: 'glutesHamstrings', cx: 0.442, cy: 0.495, rx: 0.075, ry: 0.074 },
  { id: 'glutesHamstrings', cx: 0.558, cy: 0.495, rx: 0.075, ry: 0.074 },
  { id: 'glutesHamstrings', cx: 0.432, cy: 0.625, rx: 0.065, ry: 0.105 },
  { id: 'glutesHamstrings', cx: 0.568, cy: 0.625, rx: 0.065, ry: 0.105 },
  // Gastrocnemius Calves (L & R)
  { id: 'calves', cx: 0.408, cy: 0.775, rx: 0.052, ry: 0.105 },
  { id: 'calves', cx: 0.592, cy: 0.775, rx: 0.052, ry: 0.105 },
];

/**
 * Maps a comparable-athlete strength ratioPct (e.g. 60%..115%) to our 0..100 continuous
 * thermal color scale (Red < 75%, Orange 75-89%, Yellow 90-104%, Green >= 105%).
 */
function strengthRatioToColorScore(ratioPct: number): number {
  if (ratioPct <= 60) return 24;
  if (ratioPct <= 75) return 24 + ((ratioPct - 60) / 15) * 20; // 24..44 (Red -> Orange edge)
  if (ratioPct <= 90) return 44 + ((ratioPct - 75) / 15) * 22; // 44..66 (Orange -> Yellow edge)
  if (ratioPct <= 105) return 66 + ((ratioPct - 90) / 15) * 24; // 66..90 (Yellow -> Green edge)
  return Math.min(112, 90 + ((ratioPct - 105) / 20) * 22); // 90..112 (Rich Green)
}

interface BodyCompMuscleCanvasProps {
  view: AnatomyView;
  heightLabel: string;
  weightLbs: number;
  bmi: number;
  muscles: MuscleStrengthRating[];
  selectedMuscleId: MuscleGroupId;
  onSelectMuscle: (id: MuscleGroupId) => void;
}

/**
 * Photorealistic Holographic Human Anatomy + Integrated Muscle-Tone Gradient Canvas:
 * Uses sculpted human holographic anatomy images (Front & Back) and blends a continuous
 * Green -> Yellow -> Orange -> Red strength heatmap directly into every real muscle fiber
 * with zero awkward circles. Hovering any muscle group displays the exact lifts that develop it.
 */
export const BodyCompMuscleCanvas: React.FC<BodyCompMuscleCanvasProps> = ({
  view,
  heightLabel,
  weightLbs,
  bmi,
  muscles,
  selectedMuscleId,
  onSelectMuscle,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const srcPixelsRef = useRef<{ front: ImageData | null; back: ImageData | null }>({
    front: null,
    back: null,
  });
  const [imagesLoadedTick, setImagesLoadedTick] = useState(0);
  const [hoveredMuscleId, setHoveredMuscleId] = useState<MuscleGroupId | null>(null);
  const [hoverPos, setHoverPos] = useState<{ xPct: number; yPct: number }>({ xPct: 50, yPct: 35 });

  const CANVAS_W = 480;
  const CANVAS_H = 640;

  const muscleById = useMemo(
    () => Object.fromEntries(muscles.map((m) => [m.id, m])) as Record<MuscleGroupId, MuscleStrengthRating>,
    [muscles]
  );

  // Preload & decode both Front and Back photorealistic holographic anatomy images once
  useEffect(() => {
    let cancelled = false;
    const loadSide = (side: AnatomyView, src: string) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (cancelled) return;
        const off = document.createElement('canvas');
        off.width = CANVAS_W;
        off.height = CANVAS_H;
        const octx = off.getContext('2d', { willReadFrequently: true });
        if (!octx) return;
        octx.drawImage(img, 0, 0, CANVAS_W, CANVAS_H);
        try {
          srcPixelsRef.current[side] = octx.getImageData(0, 0, CANVAS_W, CANVAS_H);
          setImagesLoadedTick((t) => t + 1);
        } catch {
          // ignore security error if ever tainted
        }
      };
      img.src = src;
    };

    const base = import.meta.env.BASE_URL || './';
    loadSide('front', `${base}anatomy/hologram-front.jpg`);
    loadSide('back', `${base}anatomy/hologram-back.jpg`);
    return () => {
      cancelled = true;
    };
  }, []);

  // Re-composite the continuous Green -> Yellow -> Orange -> Red muscle gradient directly into the human anatomy
  useEffect(() => {
    const canvas = canvasRef.current;
    const srcData = srcPixelsRef.current[view];
    if (!canvas || !srcData) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const src = srcData.data;
    const outImg = ctx.createImageData(CANVAS_W, CANVAS_H);
    const dst = outImg.data;
    const lobes = view === 'front' ? FRONT_MUSCLE_LOBES : BACK_MUSCLE_LOBES;

    // Precompute per-lobe color score & inverse squared spreads in pixel space
    const prepared = lobes.map((l) => {
      const m = muscleById[l.id];
      const colorScore = strengthRatioToColorScore(m?.ratioPct ?? 90);
      return {
        id: l.id,
        px: l.cx * CANVAS_W,
        py: l.cy * CANVAS_H,
        invRxSq: 1 / Math.pow(l.rx * CANVAS_W, 2),
        invRySq: 1 / Math.pow(l.ry * CANVAS_H, 2),
        colorScore,
      };
    });

    const activeHighlightId = hoveredMuscleId ?? selectedMuscleId;

    for (let y = 0; y < CANVAS_H; y++) {
      const rowOff = y * CANVAS_W;
      for (let x = 0; x < CANVAS_W; x++) {
        const pIdx = (rowOff + x) * 4;
        const sr = src[pIdx];
        const sg = src[pIdx + 1];
        const sb = src[pIdx + 2];

        // Pure pitch-black background outside the human silhouette stays untouched dark void
        const maxC = sr > sg ? (sr > sb ? sr : sb) : sg > sb ? sg : sb;
        if (maxC < 14) {
          dst[pIdx] = 1;
          dst[pIdx + 1] = 7;
          dst[pIdx + 2] = 19;
          dst[pIdx + 3] = 255;
          continue;
        }

        // Compute smooth continuous Gaussian field across all muscles on this view
        let weightSum = 0;
        let scoreWeighted = 0;
        let highlightInfluence = 0;

        for (let k = 0; k < prepared.length; k++) {
          const lobe = prepared[k];
          const dx = x - lobe.px;
          const dy = y - lobe.py;
          const d2 = dx * dx * lobe.invRxSq + dy * dy * lobe.invRySq;
          if (d2 > 5.5) continue;
          const w = Math.exp(-d2 * 0.92);
          weightSum += w;
          scoreWeighted += w * lobe.colorScore;
          if (lobe.id === activeHighlightId && w > highlightInfluence) {
            highlightInfluence = w;
          }
        }

        // Preserve original luminous electric-cyan hologram on head, neck, hands, feet & outer edges
        if (weightSum < 0.04) {
          dst[pIdx] = sr;
          dst[pIdx + 1] = sg;
          dst[pIdx + 2] = sb;
          dst[pIdx + 3] = 255;
          continue;
        }

        // Continuous local strength score -> smooth Green/Yellow/Orange/Red RGB
        const localScore = scoreWeighted / weightSum;
        const [tr, tg, tb] = scoreToGradientRgb(localScore);

        // Preserve sculpted human muscle tone (highlights, striations, wireframe lines & deep shadows)
        const lum = (sr * 0.22 + sg * 0.56 + sb * 0.22) / 255;
        // Soft smooth blend factor (0 at muscle periphery -> 0.86 in muscle belly)
        const blend = Math.min(0.86, Math.pow(Math.min(1, weightSum), 0.72) * 0.88);

        // Subtle cyan wireframe rim preservation on brightest edge highlights
        const rimPreserve = lum > 0.74 ? (lum - 0.74) * 1.4 : 0;
        const boost = 1 + (hoveredMuscleId ? highlightInfluence * 0.36 : highlightInfluence * 0.14);

        const toneScale = (0.26 + lum * 1.18) * boost;
        const mr = tr * toneScale;
        const mg = tg * toneScale;
        const mb = tb * toneScale;

        let r = sr * (1 - blend) + mr * blend;
        let g = sg * (1 - blend) + mg * blend;
        let b = sb * (1 - blend) + mb * blend;

        // Keep crisp electric-cyan holographic wireframe gleam on peaks
        if (rimPreserve > 0) {
          r += 35 * rimPreserve;
          g += 110 * rimPreserve;
          b += 130 * rimPreserve;
        }

        dst[pIdx] = r > 255 ? 255 : r < 0 ? 0 : r | 0;
        dst[pIdx + 1] = g > 255 ? 255 : g < 0 ? 0 : g | 0;
        dst[pIdx + 2] = b > 255 ? 255 : b < 0 ? 0 : b | 0;
        dst[pIdx + 3] = 255;
      }
    }

    ctx.putImageData(outImg, 0, 0);
  }, [view, muscleById, hoveredMuscleId, selectedMuscleId, imagesLoadedTick]);

  const detectMuscleAtPointer = (e: React.PointerEvent<HTMLCanvasElement>): {
    id: MuscleGroupId | null;
    xPct: number;
    yPct: number;
  } => {
    const canvas = canvasRef.current;
    if (!canvas) return { id: null, xPct: 50, yPct: 50 };
    const rect = canvas.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / Math.max(1, rect.width);
    const ny = (e.clientY - rect.top) / Math.max(1, rect.height);
    const lobes = view === 'front' ? FRONT_MUSCLE_LOBES : BACK_MUSCLE_LOBES;

    let bestId: MuscleGroupId | null = null;
    let bestWeight = 0;

    for (const l of lobes) {
      const dx = (nx - l.cx) / l.rx;
      const dy = (ny - l.cy) / l.ry;
      const w = Math.exp(-(dx * dx + dy * dy) * 0.92);
      if (w > bestWeight) {
        bestWeight = w;
        bestId = l.id;
      }
    }

    return {
      id: bestWeight >= 0.3 ? bestId : null,
      xPct: nx * 100,
      yPct: ny * 100,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = detectMuscleAtPointer(e);
    setHoveredMuscleId(hit.id);
    if (hit.id) {
      setHoverPos({ xPct: hit.xPct, yPct: hit.yPct });
    }
  };

  const handleClick = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const hit = detectMuscleAtPointer(e);
    if (hit.id) {
      onSelectMuscle(hit.id);
    }
  };

  const hoveredMuscle = hoveredMuscleId ? muscleById[hoveredMuscleId] : null;
  // Subtle physical build scaling reflecting athlete's BMI without distorting anatomy
  const frameWidthScale = Math.max(0.94, Math.min(1.09, 0.84 + (bmi / 24) * 0.16));

  return (
    <div className="relative w-full h-[545px] rounded-xl overflow-hidden bg-[#010713] flex items-center justify-center select-none">
      {/* Subtle rotating holographic floor glow ring beneath feet */}
      <div
        className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 w-56 h-8 rounded-full border border-cyan-400/45"
        style={{
          background: 'radial-gradient(ellipse at center, rgba(56,246,255,0.22) 0%, transparent 72%)',
          boxShadow: '0 0 24px rgba(56,246,255,0.28)',
        }}
      />

      {/* Vertical height & weight caliper ticks */}
      <div className="pointer-events-none absolute left-3 top-6 bottom-8 z-10 flex flex-col justify-between items-start text-[9px] font-mono text-cyan-300/75">
        <span className="border-t border-cyan-400/50 pt-0.5">HEIGHT · {heightLabel}</span>
        <span className="border-t border-cyan-400/30 pt-0.5">{weightLbs} LBS</span>
        <span className="border-t border-cyan-400/30 pt-0.5">BMI {bmi}</span>
        <span className="border-b border-cyan-400/50 pb-0.5">BASE 0.0m</span>
      </div>

      {/* Interactive Photorealistic Anatomy Canvas with Integrated Continuous Muscle Heatmap */}
      <canvas
        ref={canvasRef}
        width={CANVAS_W}
        height={CANVAS_H}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setHoveredMuscleId(null)}
        onClick={handleClick}
        style={{ transform: `scaleX(${frameWidthScale})` }}
        className={`relative z-10 h-full max-h-[535px] w-auto object-contain transition-transform duration-300 ${
          hoveredMuscleId ? 'cursor-pointer' : 'cursor-crosshair'
        }`}
      />

      {/* Instant Floating Hover Tooltip Showing Which Lifts Develop the Hovered Muscle Group */}
      {hoveredMuscle && (
        <div
          className="pointer-events-none absolute z-30 w-60 rounded-xl bg-[#020b1b]/95 border border-cyan-400/60 p-3 shadow-[0_0_26px_rgba(0,229,255,0.32)] backdrop-blur-md transition-all duration-100"
          style={{
            left: hoverPos.xPct > 52 ? '12px' : undefined,
            right: hoverPos.xPct <= 52 ? '12px' : undefined,
            top: `${Math.max(10, Math.min(62, hoverPos.yPct - 12))}%`,
          }}
        >
          <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-cyan-400/20">
            <span className="text-xs font-extrabold text-white flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{
                  backgroundColor: POWER_TIER_COLORS[hoveredMuscle.tier].hex,
                  boxShadow: `0 0 8px ${POWER_TIER_COLORS[hoveredMuscle.tier].hex}`,
                }}
              />
              {hoveredMuscle.label}
            </span>
            <span
              className={`text-[11px] font-mono font-black ${POWER_TIER_COLORS[hoveredMuscle.tier].textClass}`}
            >
              {hoveredMuscle.ratioPct}%
            </span>
          </div>

          <div className="mt-1.5 flex items-center justify-between text-[10px] font-mono text-slate-300">
            <span>Max: <strong className="text-white">{hoveredMuscle.currentLbs} lbs</strong></span>
            <span>Avg: <strong className="text-cyan-300">{hoveredMuscle.comparableAvgLbs} lbs</strong></span>
          </div>

          <div className="mt-2 space-y-1">
            <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-cyan-300 flex items-center gap-1">
              <Dumbbell className="w-3 h-3" /> Lifts That Develop This Group:
            </div>
            <ul className="space-y-0.5">
              {hoveredMuscle.recommendedExercises.map((lift) => (
                <li key={lift} className="text-[11px] text-emerald-200 flex items-start gap-1.5">
                  <span className="text-cyan-400 shrink-0">▸</span>
                  <span>{lift}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-2 pt-1.5 border-t border-cyan-500/15 text-[9px] font-mono text-slate-400">
            Click muscle to pin full telemetry on right
          </div>
        </div>
      )}
    </div>
  );
};
