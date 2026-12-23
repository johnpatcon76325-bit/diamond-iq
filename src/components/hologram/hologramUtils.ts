import type { Handedness, JointZoneId, MechanicMode, PoseFrame, PowerTier } from '../../types/domain';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface HologramPose {
  joints: Vec3[]; // 33 upright meters-scale joints, feet near y = 0
  spineMid: Vec3;
  pelvisMid: Vec3;
  shoulderMid: Vec3;
  neckBase: Vec3;
  batSegment?: { handle: Vec3; tip: Vec3 };
  releaseArc?: Vec3[];
}

export interface AthleteProportions {
  shoulderRadius: number;
  waistRadius: number;
  hipRadius: number;
  headScale: number;
  limbThicknessScale: number;
}

export interface KineticPathData {
  primarySpine: Vec3[];
  secondaryBranches: Vec3[][];
}

export const POWER_TIER_COLORS: Record<
  PowerTier,
  { hex: string; glow: string; label: string; bgClass: string; textClass: string }
> = {
  green: {
    hex: '#22C55E',
    glow: 'rgba(34, 197, 94, 0.78)',
    label: 'Optimal Transfer',
    bgClass: 'bg-emerald-500/20 border-emerald-400/50',
    textClass: 'text-emerald-300',
  },
  yellow: {
    hex: '#EAB308',
    glow: 'rgba(234, 179, 8, 0.78)',
    label: 'Minor Leak',
    bgClass: 'bg-amber-500/20 border-amber-400/50',
    textClass: 'text-amber-300',
  },
  orange: {
    hex: '#F97316',
    glow: 'rgba(249, 115, 22, 0.85)',
    label: 'Moderate Power Loss',
    bgClass: 'bg-orange-500/20 border-orange-400/50',
    textClass: 'text-orange-300',
  },
  red: {
    hex: '#EF4444',
    glow: 'rgba(239, 68, 68, 0.92)',
    label: 'Major Power Loss',
    bgClass: 'bg-red-500/20 border-red-400/50',
    textClass: 'text-red-300',
  },
};

/**
 * Smooth continuous thermal/kinetic gradient (0..100+):
 * Red (<38) -> smooth fade to Orange (52) -> smooth fade to Yellow (72) -> smooth fade to Green (90+).
 * Used across Body Comp and Deep Analysis so colors integrate organically into the human figure
 * without harsh edges or awkward circles.
 */
export function scoreToGradientRgb(score: number): [number, number, number] {
  const s = Math.max(0, Math.min(115, Number.isFinite(score) ? score : 70));
  const stops: { at: number; rgb: [number, number, number] }[] = [
    { at: 32, rgb: [239, 48, 48] },   // Intense Red (deficient / major power loss)
    { at: 52, rgb: [249, 115, 22] },  // Vivid Orange (moderate leak / needs work)
    { at: 74, rgb: [238, 198, 18] },  // Bright Yellow (solid / mild leak)
    { at: 92, rgb: [24, 214, 102] },  // Rich Emerald Green (optimal / elite)
    { at: 115, rgb: [16, 236, 134] }, // Peak Neon Green
  ];

  if (s <= stops[0].at) return stops[0].rgb;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (s <= b.at) {
      const t = (s - a.at) / (b.at - a.at);
      return [
        Math.round(a.rgb[0] + (b.rgb[0] - a.rgb[0]) * t),
        Math.round(a.rgb[1] + (b.rgb[1] - a.rgb[1]) * t),
        Math.round(a.rgb[2] + (b.rgb[2] - a.rgb[2]) * t),
      ];
    }
  }
  return stops[stops.length - 1].rgb;
}

export function tierToApproxScore(tier: PowerTier): number {
  if (tier === 'green') return 94;
  if (tier === 'yellow') return 75;
  if (tier === 'orange') return 54;
  return 32;
}

export function midpoint(a: Vec3, b: Vec3): Vec3 {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 };
}

export function lerpVec3(a: Vec3, b: Vec3, t: number): Vec3 {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

function makeNeutralStance(): Vec3[] {
  const j: Vec3[] = Array.from({ length: 33 }, () => ({ x: 0, y: 1.0, z: 0 }));
  j[0] = { x: 0, y: 1.66, z: 0.04 };
  j[11] = { x: 0.19, y: 1.42, z: 0 };
  j[12] = { x: -0.19, y: 1.42, z: 0 };
  j[13] = { x: 0.27, y: 1.16, z: 0.08 };
  j[14] = { x: -0.27, y: 1.16, z: 0.08 };
  j[15] = { x: 0.22, y: 0.96, z: 0.16 };
  j[16] = { x: -0.22, y: 0.96, z: 0.16 };
  j[23] = { x: 0.12, y: 0.94, z: 0 };
  j[24] = { x: -0.12, y: 0.94, z: 0 };
  j[25] = { x: 0.17, y: 0.5, z: 0.05 };
  j[26] = { x: -0.17, y: 0.5, z: 0.05 };
  j[27] = { x: 0.2, y: 0.08, z: 0 };
  j[28] = { x: -0.2, y: 0.08, z: 0 };
  return j;
}

/**
 * Converts a MediaPipe PoseFrame into upright 3D hologram coordinates (meters, feet resting near y = 0).
 * Uses MediaPipe's true metric 3D worldLandmarks when valid (eliminating 16:9 horizontal squashing!),
 * with aspect-ratio-corrected 2D fallback if world landmarks are unavailable.
 */
export function landmarksToHologramPose(
  frame: PoseFrame | undefined,
  mode: MechanicMode,
  handedness: Handedness
): HologramPose {
  const raw2D = frame?.landmarks2D;
  const raw3D = frame?.landmarks3D;
  if (!raw2D || raw2D.length < 29) {
    const joints = makeNeutralStance();
    const pelvisMid = midpoint(joints[23], joints[24]);
    const shoulderMid = midpoint(joints[11], joints[12]);
    return {
      joints,
      pelvisMid,
      shoulderMid,
      spineMid: midpoint(pelvisMid, shoulderMid),
      neckBase: lerpVec3(shoulderMid, joints[0], 0.28),
    };
  }

  // Check if metric worldLandmarks (landmarks3D) contain valid full-body coordinates
  const hasMetric3D = Boolean(
    raw3D &&
      raw3D.length >= 29 &&
      Number.isFinite(raw3D[0]?.y) &&
      Number.isFinite(raw3D[27]?.y) &&
      Number.isFinite(raw3D[28]?.y) &&
      Math.max(raw3D[27].y, raw3D[28].y) - raw3D[0].y > 0.45
  );

  let joints: Vec3[];
  if (hasMetric3D && raw3D) {
    const ankleMaxY = Math.max(raw3D[27].y, raw3D[28].y);
    const headY = raw3D[0].y;
    const spanY = Math.max(0.6, ankleMaxY - headY);
    const scale = 1.66 / spanY;
    const centerX = ((raw3D[23]?.x ?? 0) + (raw3D[24]?.x ?? 0)) / 2;
    const centerZ = ((raw3D[23]?.z ?? 0) + (raw3D[24]?.z ?? 0)) / 2;

    joints = Array.from({ length: 33 }, (_, i) => {
      const p3 = raw3D[i] ?? { x: centerX, y: 0, z: centerZ, visibility: 0 };
      const x = Number.isFinite(p3.x) ? (p3.x - centerX) * scale : 0;
      const y = Number.isFinite(p3.y) ? Math.max(0.02, (ankleMaxY - p3.y) * scale + 0.06) : 0.9;
      const z = Number.isFinite(p3.z) ? -(p3.z - centerZ) * scale * 0.85 : 0;
      return { x, y, z };
    });
  } else {
    const ankleMinY = Math.max(raw2D[27]?.y ?? 0.88, raw2D[28]?.y ?? 0.88);
    const headY = raw2D[0]?.y ?? 0.22;
    const pixelHeight = Math.max(0.25, ankleMinY - headY);
    const scale = 1.66 / pixelHeight;
    const aspect = frame?.videoAspect && Number.isFinite(frame.videoAspect) ? frame.videoAspect : 1.0;
    const centerX = ((raw2D[23]?.x ?? 0.5) + (raw2D[24]?.x ?? 0.5)) / 2;

    joints = Array.from({ length: 33 }, (_, i) => {
      const p2 = raw2D[i] ?? { x: 0.5, y: 0.5, z: 0, visibility: 0 };
      const x = Number.isFinite(p2.x) ? (p2.x - centerX) * aspect * scale : 0;
      const y = Number.isFinite(p2.y) ? Math.max(0.02, (ankleMinY - p2.y) * scale + 0.06) : 0.9;
      const z = Number.isFinite(p2.z) ? -p2.z * scale * 0.65 : 0;
      return { x, y, z };
    });
  }

  const pelvisMid = midpoint(joints[23], joints[24]);
  const shoulderMid = midpoint(joints[11], joints[12]);
  const spineMid = midpoint(pelvisMid, shoulderMid);
  const neckBase = lerpVec3(shoulderMid, joints[0], 0.28);

  let batSegment: { handle: Vec3; tip: Vec3 } | undefined;
  let releaseArc: Vec3[] | undefined;

  if (mode === 'hitting') {
    const handle = midpoint(joints[15], joints[16]);
    const elbowMid = midpoint(joints[13], joints[14]);
    const dx = handle.x - elbowMid.x;
    const dy = handle.y - elbowMid.y + 0.14;
    const dz = handle.z - elbowMid.z + 0.18;
    const len = Math.max(0.05, Math.hypot(dx, dy, dz));
    const batLen = 0.86;
    batSegment = {
      handle,
      tip: {
        x: handle.x + (dx / len) * batLen,
        y: handle.y + (dy / len) * batLen,
        z: handle.z + (dz / len) * batLen,
      },
    };
  } else {
    const throwingHand = handedness === 'R' ? joints[16] : joints[15];
    const dir = handedness === 'R' ? 1 : -1;
    releaseArc = [
      throwingHand,
      { x: throwingHand.x + dir * 0.36, y: throwingHand.y + 0.08, z: throwingHand.z + 0.12 },
      { x: throwingHand.x + dir * 0.82, y: throwingHand.y + 0.02, z: throwingHand.z + 0.22 },
    ];
  }

  return { joints, pelvisMid, shoulderMid, spineMid, neckBase, batSegment, releaseArc };
}

/**
 * Fits sculpted anatomical mesh radii directly to the individual athlete's real landmark spans
 * and body mass so the digitalized hologram matches that specific player's build.
 */
export function computeAthleteProportions(
  pose: HologramPose,
  weightLbs = 175
): AthleteProportions {
  const shSpan = Math.hypot(
    pose.joints[11].x - pose.joints[12].x,
    pose.joints[11].z - pose.joints[12].z
  );
  const hipSpan = Math.hypot(
    pose.joints[23].x - pose.joints[24].x,
    pose.joints[23].z - pose.joints[24].z
  );
  const buildFactor = Math.max(0.84, Math.min(1.22, 0.72 + (weightLbs / 175) * 0.28));

  const shoulderRadius = Math.max(0.145, Math.min(0.24, Math.max(0.165, shSpan * 0.56) * buildFactor));
  const hipRadius = Math.max(0.115, Math.min(0.19, Math.max(0.13, hipSpan * 0.62) * buildFactor));
  const waistRadius = Math.max(0.105, Math.min(0.175, (shoulderRadius * 0.42 + hipRadius * 0.58) * 0.92));

  return {
    shoulderRadius,
    waistRadius,
    hipRadius,
    headScale: Math.max(0.92, Math.min(1.12, buildFactor * 0.98)),
    limbThicknessScale: buildFactor,
  };
}

/**
 * Builds the internal anatomical kinetic-chain spine and branching energy pathways
 * (modeled on glowing internal vascular/nervous filaments radiating power from ground to hands).
 */
export function sampleKineticPathPoints(
  pose: HologramPose,
  handedness: Handedness
): KineticPathData {
  const isR = handedness === 'R';
  const rearAnkle = pose.joints[isR ? 28 : 27];
  const rearKnee = pose.joints[isR ? 26 : 25];
  const rearHip = pose.joints[isR ? 24 : 23];
  const leadAnkle = pose.joints[isR ? 27 : 28];
  const leadKnee = pose.joints[isR ? 25 : 26];
  const leadHip = pose.joints[isR ? 23 : 24];
  const rearShoulder = pose.joints[isR ? 12 : 11];
  const leadShoulder = pose.joints[isR ? 11 : 12];
  const rearElbow = pose.joints[isR ? 14 : 13];
  const leadElbow = pose.joints[isR ? 13 : 14];
  const rearWrist = pose.joints[isR ? 16 : 15];
  const leadWrist = pose.joints[isR ? 15 : 16];

  const lumbar = lerpVec3(pose.pelvisMid, pose.spineMid, 0.5);
  const thoracic = lerpVec3(pose.spineMid, pose.shoulderMid, 0.55);

  const primarySpine: Vec3[] = [
    rearAnkle,
    rearKnee,
    rearHip,
    pose.pelvisMid,
    lumbar,
    pose.spineMid,
    thoracic,
    pose.shoulderMid,
    pose.neckBase,
  ];

  const secondaryBranches: Vec3[][] = [
    // Lead-leg front-side block pathway
    [pose.pelvisMid, leadHip, leadKnee, leadAnkle],
    // Rear-arm power delivery filament
    [thoracic, rearShoulder, rearElbow, rearWrist],
    // Lead-arm stabilization filament
    [thoracic, leadShoulder, leadElbow, leadWrist],
  ];

  return { primarySpine, secondaryBranches };
}

export function getZoneAnchorPosition(
  pose: HologramPose,
  zone: JointZoneId,
  handedness: Handedness
): Vec3 {
  const isR = handedness === 'R';
  switch (zone) {
    case 'rearHip':
      return isR ? pose.joints[24] : pose.joints[23];
    case 'pelvisCore':
      return pose.spineMid;
    case 'frontKnee':
      return isR ? pose.joints[25] : pose.joints[26];
    case 'shoulders':
      return pose.shoulderMid;
    case 'handsArm':
      return isR ? pose.joints[16] : pose.joints[15];
  }
}

export function isWebGLAvailable(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null;
    if (!gl) return false;
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export function findNearestFrameIndex(frames: PoseFrame[], timeSec: number): number {
  if (frames.length <= 1) return 0;
  let bestIdx = 0;
  let bestDiff = Math.abs(frames[0].timeSec - timeSec);
  for (let i = 1; i < frames.length; i++) {
    const diff = Math.abs(frames[i].timeSec - timeSec);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestIdx = i;
    }
  }
  return bestIdx;
}
