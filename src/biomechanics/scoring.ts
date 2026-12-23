import type { CameraAngle, Handedness, Landmark3D, PoseFrame, PowerTier } from '../types/domain';

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 50;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function scoreToPowerTier(score: number): PowerTier {
  const s = clampScore(score);
  if (s >= 85) return 'green';
  if (s >= 65) return 'yellow';
  if (s >= 45) return 'orange';
  return 'red';
}

export function getLandmark(landmarks: Landmark3D[], index: number): Landmark3D {
  const lm = landmarks[index];
  if (
    !lm ||
    !Number.isFinite(lm.x) ||
    !Number.isFinite(lm.y) ||
    !Number.isFinite(lm.z) ||
    !Number.isFinite(lm.visibility)
  ) {
    return { x: 0.5, y: 0.5, z: 0, visibility: 0 };
  }
  return lm;
}

/**
 * Returns anatomical side indices given handedness (R = Left side is lead, Right side is rear).
 */
export function getSideIndices(handedness: Handedness) {
  if (handedness === 'R') {
    return {
      leadShoulder: 11,
      rearShoulder: 12,
      leadElbow: 13,
      rearElbow: 14,
      leadWrist: 15,
      rearWrist: 16,
      leadHip: 23,
      rearHip: 24,
      leadKnee: 25,
      rearKnee: 26,
      leadAnkle: 27,
      rearAnkle: 28,
    };
  }
  return {
    leadShoulder: 12,
    rearShoulder: 11,
    leadElbow: 14,
    rearElbow: 13,
    leadWrist: 16,
    rearWrist: 15,
    leadHip: 24,
    rearHip: 23,
    leadKnee: 26,
    rearKnee: 25,
    leadAnkle: 28,
    rearAnkle: 27,
  };
}

export function angleBetween3PointsDeg(a: Landmark3D, b: Landmark3D, c: Landmark3D): number {
  const abx = a.x - b.x;
  const aby = a.y - b.y;
  const cbx = c.x - b.x;
  const cby = c.y - b.y;
  const mag1 = Math.hypot(abx, aby);
  const mag2 = Math.hypot(cbx, cby);
  if (mag1 < 1e-5 || mag2 < 1e-5) return 160;
  const cos = Math.max(-1, Math.min(1, (abx * cbx + aby * cby) / (mag1 * mag2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function computeWeightLoad(
  landmarks: Landmark3D[],
  handedness: Handedness,
  cameraAngle: CameraAngle
): { rearPct: number; frontPct: number; comX: number; confidence: 'high' | 'medium' | 'low' } {
  const idx = getSideIndices(handedness);
  const rearAnkle = getLandmark(landmarks, idx.rearAnkle);
  const leadAnkle = getLandmark(landmarks, idx.leadAnkle);
  const rearHip = getLandmark(landmarks, idx.rearHip);
  const leadHip = getLandmark(landmarks, idx.leadHip);
  const rearSh = getLandmark(landmarks, idx.rearShoulder);
  const leadSh = getLandmark(landmarks, idx.leadShoulder);
  const nose = getLandmark(landmarks, 0);

  const keyVis = [
    rearAnkle.visibility,
    leadAnkle.visibility,
    rearHip.visibility,
    leadHip.visibility,
    rearSh.visibility,
    leadSh.visibility,
  ];
  const minAnkleVis = Math.min(rearAnkle.visibility, leadAnkle.visibility);
  const minHipVis = Math.min(rearHip.visibility, leadHip.visibility);
  const avgVis = keyVis.reduce((a, b) => a + b, 0) / keyVis.length;
  const anklesOrHipsOccluded = minAnkleVis < 0.4 || minHipVis < 0.4;
  const confidence: 'high' | 'medium' | 'low' =
    avgVis < 0.45 || anklesOrHipsOccluded ? 'low' : cameraAngle === 'side' ? 'high' : 'medium';

  if (avgVis < 0.25 || anklesOrHipsOccluded) {
    return { rearPct: 50, frontPct: 50, comX: 0.5, confidence: 'low' };
  }

  // Anthropometric weighted horizontal Center of Mass (pelvis 44%, upper torso 34%, head 10%, thighs/knees 12%)
  const hipMidX = (rearHip.x + leadHip.x) / 2;
  const shMidX = (rearSh.x + leadSh.x) / 2;
  const rearKnee = getLandmark(landmarks, idx.rearKnee);
  const leadKnee = getLandmark(landmarks, idx.leadKnee);
  const kneeMidX = (rearKnee.x + leadKnee.x) / 2;
  const comX = hipMidX * 0.44 + shMidX * 0.34 + nose.x * 0.1 + kneeMidX * 0.12;

  const stanceVec = leadAnkle.x - rearAnkle.x;
  const stanceSpan = Math.abs(stanceVec);

  if (stanceSpan < 0.02) {
    // Feet stacked (e.g., pitching leg-lift balance point) -> bias onto planted rear leg
    const rearY = rearAnkle.y;
    const leadY = leadAnkle.y;
    const rearPct = leadY < rearY - 0.03 ? 88 : 52;
    return { rearPct, frontPct: 100 - rearPct, comX, confidence };
  }

  // Project CoM along rearAnkle -> leadAnkle vector (0 = directly over rear foot, 1 = directly over lead foot)
  const rawProgress = (comX - rearAnkle.x) / stanceVec;
  // Account for lifted lead foot during stride/leg lift (airborne lead foot carries ~0% weight)
  const leadLift = Math.max(0, rearAnkle.y - leadAnkle.y);
  const airborneBias = Math.min(0.32, leadLift * 2.2);

  const clampedFrontRatio = Math.max(0.12, Math.min(0.88, rawProgress - airborneBias));
  const frontPct = Math.round(clampedFrontRatio * 100);
  const rearPct = 100 - frontPct;

  return { rearPct, frontPct, comX, confidence };
}

export function estimateYawDeg(left: Landmark3D, right: Landmark3D): number {
  const dx = right.x - left.x;
  const dz = (right.z - left.z) * 1.6;
  if (!Number.isFinite(dx) || !Number.isFinite(dz)) return 0;
  return (Math.atan2(dz, dx) * 180) / Math.PI;
}

export function angularDiffDeg(aDeg: number, bDeg: number): number {
  if (!Number.isFinite(aDeg) || !Number.isFinite(bDeg)) return 0;
  let diff = Math.abs(aDeg - bDeg) % 360;
  if (diff > 180) diff = 360 - diff;
  return diff;
}

/**
 * Lightweight One-Euro inspired exponential smoothing filter on pose frames
 * to suppress MediaPipe jitter while preserving high-speed swing/throw acceleration.
 */
export function smoothPoseFrames(frames: PoseFrame[], alpha = 0.62): PoseFrame[] {
  if (frames.length <= 2) return frames;
  const out: PoseFrame[] = [frames[0]];
  for (let i = 1; i < frames.length; i++) {
    const prev = out[i - 1];
    const curr = frames[i];
    const smoothList = (prevList: Landmark3D[], currList: Landmark3D[]) =>
      currList.map((lm, idx) => {
        const p = prevList[idx] ?? lm;
        const speed = Math.hypot(lm.x - p.x, lm.y - p.y);
        const adaptiveAlpha = Math.min(0.92, alpha + speed * 3.5);
        return {
          x: p.x + (lm.x - p.x) * adaptiveAlpha,
          y: p.y + (lm.y - p.y) * adaptiveAlpha,
          z: p.z + (lm.z - p.z) * adaptiveAlpha,
          visibility: lm.visibility,
        };
      });
    out.push({
      timeSec: curr.timeSec,
      landmarks2D: smoothList(prev.landmarks2D, curr.landmarks2D),
      landmarks3D: smoothList(prev.landmarks3D, curr.landmarks3D),
      ...(curr.videoAspect ? { videoAspect: curr.videoAspect } : {}),
    });
  }
  return out;
}
