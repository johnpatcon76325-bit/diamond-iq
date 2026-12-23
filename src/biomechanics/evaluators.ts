import type {
  BiomechanicsReport,
  CameraAngle,
  Handedness,
  JointDiagnostic,
  JointZoneId,
  MechanicMode,
  PhaseMarker,
  PoseFrame,
  PowerTier,
  WeightLoadPoint,
} from '../types/domain';
import {
  angleBetween3PointsDeg,
  angularDiffDeg,
  clampScore,
  computeWeightLoad,
  estimateYawDeg,
  getLandmark,
  getSideIndices,
  scoreToPowerTier,
} from './scoring';

type EvaluatorFn = (
  frames: PoseFrame[],
  handedness: Handedness,
  cameraAngle: CameraAngle,
  weightTimeline: WeightLoadPoint[],
  quality: TrackingQualityInfo
) => BiomechanicsReport;

interface TrackingQualityInfo {
  qualityPct: number;
  warning?: string;
}

function computeTrackingQuality(frames: PoseFrame[]): TrackingQualityInfo {
  if (!frames.length) {
    return {
      qualityPct: 0,
      warning: 'No athlete pose detected. Record a clear side-view cage/bullpen clip with full body visible.',
    };
  }
  const keyJoints = [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  let visSum = 0;
  let count = 0;
  let avgBodyHeight = 0;

  for (const f of frames) {
    for (const k of keyJoints) {
      visSum += getLandmark(f.landmarks2D, k).visibility;
      count++;
    }
    const headY = getLandmark(f.landmarks2D, 0).y;
    const footY = Math.max(getLandmark(f.landmarks2D, 27).y, getLandmark(f.landmarks2D, 28).y);
    avgBodyHeight += Math.max(0, footY - headY);
  }

  const meanVis = count > 0 ? visSum / count : 0;
  const meanHeight = avgBodyHeight / frames.length;
  const sizeFactor = Math.min(1, meanHeight / 0.34); // athlete should occupy >= 34% of frame height for sharp tracking
  const qualityPct = clampScore(meanVis * 70 + sizeFactor * 30);

  let warning: string | undefined;
  if (meanHeight < 0.25) {
    warning =
      'Athlete is far from the camera (wide/stadium shot). Move closer so the player fills at least half the frame for exact biomechanical metrics.';
  } else if (meanVis < 0.58) {
    warning =
      'Partial body occlusion detected (low joint visibility). Film from a clean open-side cage/bullpen angle with cleats to head clearly visible.';
  }

  return { qualityPct, warning };
}

function buildEmptyReport(
  mode: MechanicMode,
  handedness: Handedness,
  cameraAngle: CameraAngle
): BiomechanicsReport {
  return {
    mode,
    handedness,
    cameraAngle,
    overallScore: 50,
    overallTier: 'orange',
    peakRearLoadPct: 50,
    contactFrontLoadPct: 50,
    hipShoulderSeparationDeg: 0,
    syncFrameSec: 0,
    confidence: 'low',
    trackingQualityPct: 0,
    trackingWarning: 'No athlete pose detected. Record a clear side-view clip with full body visible.',
    weightTimeline: [],
    perFrameJointTiers: [],
    phases: [],
    jointDiagnostics: [],
    priorityFix: 'Record a clear side-view clip with full body visible from head to cleats.',
    proHighlights: [],
    studentImprovements: ['Re-record with full stance visible for full biomechanical scoring.'],
    analyzedAt: new Date().toISOString(),
  };
}

function buildWeightTimeline(
  frames: PoseFrame[],
  handedness: Handedness,
  cameraAngle: CameraAngle
): WeightLoadPoint[] {
  const points: WeightLoadPoint[] = [];
  for (let i = 0; i < frames.length; i++) {
    const f = frames[i];
    const wl = computeWeightLoad(f.landmarks2D, handedness, cameraAngle);
    const prev = points[i - 1];
    const dt = prev ? Math.max(0.016, f.timeSec - prev.timeSec) : 0.05;
    const transferVelocity = prev ? Number((Math.abs(wl.comX - prev.comX) / dt).toFixed(2)) : 0;
    points.push({
      timeSec: f.timeSec,
      rearPct: wl.rearPct,
      frontPct: wl.frontPct,
      comX: Number(wl.comX.toFixed(4)),
      transferVelocity,
      confidence: wl.confidence,
    });
  }
  return points;
}

function computeSeparationProfile(frames: PoseFrame[], handedness: Handedness): number[] {
  const idx = getSideIndices(handedness);
  return frames.map((f) => {
    const hipYaw = estimateYawDeg(
      getLandmark(f.landmarks2D, idx.leadHip),
      getLandmark(f.landmarks2D, idx.rearHip)
    );
    const shYaw = estimateYawDeg(
      getLandmark(f.landmarks2D, idx.leadShoulder),
      getLandmark(f.landmarks2D, idx.rearShoulder)
    );
    return angularDiffDeg(hipYaw, shYaw);
  });
}

/**
 * Automatically detects the real swing/throw kinematic window from actual wrist & hip speed
 * instead of assuming fixed clip percentages (handles idle padding before/after the rep!).
 */
function detectKinematicPhaseIndices(
  frames: PoseFrame[],
  weightTimeline: WeightLoadPoint[],
  handedness: Handedness
): { loadIdx: number; strideIdx: number; launchIdx: number; peakActionIdx: number } {
  const n = frames.length;
  if (n < 6) {
    return {
      loadIdx: 0,
      strideIdx: Math.min(n - 1, 1),
      launchIdx: Math.min(n - 1, 2),
      peakActionIdx: Math.max(0, n - 1),
    };
  }

  const idx = getSideIndices(handedness);
  const wristSpeeds: number[] = new Array(n).fill(0);

  for (let i = 1; i < n; i++) {
    const prev = frames[i - 1];
    const curr = frames[i];
    const dt = Math.max(0.016, curr.timeSec - prev.timeSec);
    const rwPrev = getLandmark(prev.landmarks2D, idx.rearWrist);
    const rwCurr = getLandmark(curr.landmarks2D, idx.rearWrist);
    const lwPrev = getLandmark(prev.landmarks2D, idx.leadWrist);
    const lwCurr = getLandmark(curr.landmarks2D, idx.leadWrist);
    // Pure 3D hand/wrist velocity peaks during swing acceleration -> contact / release
    // (including z-depth prevents a false 2D dip as the hands sweep across the plate toward a side camera)
    const rwSpeed = Math.hypot(
      rwCurr.x - rwPrev.x,
      rwCurr.y - rwPrev.y,
      (rwCurr.z - rwPrev.z) * 0.65
    );
    const lwSpeed = Math.hypot(
      lwCurr.x - lwPrev.x,
      lwCurr.y - lwPrev.y,
      (lwCurr.z - lwPrev.z) * 0.65
    );
    wristSpeeds[i] = (rwSpeed + lwSpeed) / (2 * dt);
  }

  // Smooth wrist speed slightly to suppress single-frame pose spikes
  const smoothed: number[] = new Array(n).fill(0);
  let maxSmoothed = -1;
  let peakSpeedIdx = Math.round(n * 0.65);
  for (let i = 2; i < n - 1; i++) {
    smoothed[i] = (wristSpeeds[i - 1] + wristSpeeds[i] * 2 + wristSpeeds[i + 1]) / 4;
    if (smoothed[i] > maxSmoothed) {
      maxSmoothed = smoothed[i];
      peakSpeedIdx = i;
    }
  }

  // If virtually no motion detected (static frame), fall back to balanced ratios
  if (maxSmoothed < 0.08) {
    return {
      loadIdx: Math.min(n - 1, Math.round(n * 0.22)),
      strideIdx: Math.min(n - 1, Math.round(n * 0.5)),
      launchIdx: Math.min(n - 1, Math.round(n * 0.68)),
      peakActionIdx: Math.min(n - 1, Math.round(n * 0.82)),
    };
  }

  // Contact / ball release occurs at the trailing edge of the high-speed hand acceleration burst
  // (>= 45% of peak wrist speed, within 0.6s of peak velocity)
  const peakSpeedTime = frames[peakSpeedIdx].timeSec;
  let peakActionIdx = peakSpeedIdx;
  for (let i = peakSpeedIdx; i < n - 1; i++) {
    if (frames[i].timeSec - peakSpeedTime > 0.6) break;
    if (smoothed[i] >= maxSmoothed * 0.45) {
      peakActionIdx = i;
    }
  }

  // Walk backward from peakActionIdx to find the start of the active athletic sequence (~0.9s–1.4s before peak)
  const peakTime = frames[peakActionIdx].timeSec;
  let seqStartIdx = 0;
  for (let i = peakActionIdx; i >= 0; i--) {
    if (peakTime - frames[i].timeSec >= 1.25) {
      seqStartIdx = i;
      break;
    }
  }

  // Peak rear-foot load inside [seqStartIdx, peakActionIdx - 2]
  let loadIdx = seqStartIdx;
  let maxRear = -1;
  const loadSearchEnd = Math.max(seqStartIdx + 1, peakActionIdx - Math.max(2, Math.round((peakActionIdx - seqStartIdx) * 0.25)));
  for (let i = seqStartIdx; i <= loadSearchEnd; i++) {
    const r = weightTimeline[i]?.rearPct ?? 50;
    if (r > maxRear) {
      maxRear = r;
      loadIdx = i;
    }
  }

  const span = Math.max(2, peakActionIdx - loadIdx);
  const strideIdx = Math.min(peakActionIdx - 1, loadIdx + Math.round(span * 0.48));
  const launchIdx = Math.min(peakActionIdx - 1, loadIdx + Math.round(span * 0.78));

  return { loadIdx, strideIdx, launchIdx, peakActionIdx };
}

function detectFacingDirection(frame: PoseFrame, handedness: Handedness): number {
  const idx = getSideIndices(handedness);
  const rearAnkle = getLandmark(frame.landmarks2D, idx.rearAnkle);
  const leadAnkle = getLandmark(frame.landmarks2D, idx.leadAnkle);
  const dx = leadAnkle.x - rearAnkle.x;
  if (Math.abs(dx) > 0.025) return Math.sign(dx);
  return handedness === 'R' ? 1 : -1;
}

function buildPerFrameJointTiers(
  frameCount: number,
  diagnostics: JointDiagnostic[]
): Record<JointZoneId, PowerTier>[] {
  const byZone = Object.fromEntries(diagnostics.map((d) => [d.zone, d.score])) as Record<JointZoneId, number>;
  const out: Record<JointZoneId, PowerTier>[] = [];
  for (let i = 0; i < frameCount; i++) {
    const progress = frameCount > 1 ? i / (frameCount - 1) : 0.5;
    const loadBoost = progress < 0.45 ? 4 : -2;
    const transferBoost = progress >= 0.45 ? 3 : 0;
    out.push({
      rearHip: scoreToPowerTier((byZone.rearHip ?? 75) + loadBoost),
      pelvisCore: scoreToPowerTier((byZone.pelvisCore ?? 75) + transferBoost),
      frontKnee: scoreToPowerTier((byZone.frontKnee ?? 75) + (progress > 0.55 ? -2 : 4)),
      shoulders: scoreToPowerTier((byZone.shoulders ?? 75) + transferBoost),
      handsArm: scoreToPowerTier((byZone.handsArm ?? 75) + (progress > 0.65 ? 0 : 3)),
    });
  }
  return out;
}

function evaluateHitting(
  frames: PoseFrame[],
  handedness: Handedness,
  cameraAngle: CameraAngle,
  weightTimeline: WeightLoadPoint[],
  quality: TrackingQualityInfo
): BiomechanicsReport {
  const idx = getSideIndices(handedness);
  const n = frames.length;
  const { loadIdx, strideIdx, launchIdx, peakActionIdx: contactIdx } = detectKinematicPhaseIndices(
    frames,
    weightTimeline,
    handedness
  );

  const peakRearLoadPct = Math.max(
    ...weightTimeline.slice(Math.max(0, loadIdx - 3), Math.max(loadIdx + 1, strideIdx + 1)).map((w) => w.rearPct)
  );
  const contactFrontLoadPct = weightTimeline[contactIdx]?.frontPct ?? 55;

  const loadDeviation = Math.abs(peakRearLoadPct - 69);
  const rearHipScore = clampScore(96 - Math.max(0, loadDeviation - 6) * 2.4);

  const sepSeries = computeSeparationProfile(frames, handedness);
  const peakSepDeg = Math.max(...sepSeries.slice(loadIdx, Math.max(loadIdx + 1, contactIdx + 1)), 0);
  const pelvisCoreScore = clampScore(50 + Math.min(48, peakSepDeg * 2.1));

  const contactLms = frames[contactIdx].landmarks2D;
  const leadKneeAngle = angleBetween3PointsDeg(
    getLandmark(contactLms, idx.leadHip),
    getLandmark(contactLms, idx.leadKnee),
    getLandmark(contactLms, idx.leadAnkle)
  );
  const dir = detectFacingDirection(frames[contactIdx], handedness);
  const pelvisContactX =
    (getLandmark(contactLms, idx.leadHip).x + getLandmark(contactLms, idx.rearHip).x) / 2;
  const headContact = getLandmark(contactLms, 0).x;
  const headLunge = Math.max(0, (headContact - pelvisContactX) * dir);
  const frontKneeScore = clampScore(
    96 - Math.max(0, 158 - leadKneeAngle) * 2.0 - Math.max(0, headLunge - 0.025) * 480
  );

  const shLungePenalty = Math.max(0, headLunge - 0.022) * 420;
  const shouldersScore = clampScore(95 - shLungePenalty - (peakSepDeg < 14 ? 22 : 0));

  const launchLms = frames[launchIdx].landmarks2D;
  const rearSh = getLandmark(launchLms, idx.rearShoulder);
  const rearWrist = getLandmark(launchLms, idx.rearWrist);
  const handReach = Math.hypot(rearWrist.x - rearSh.x, rearWrist.y - rearSh.y);
  const handsScore = clampScore(96 - Math.max(0, handReach - 0.17) * 280);

  const jointDiagnostics: JointDiagnostic[] = [
    {
      zone: 'rearHip',
      label: 'Rear Hip Load',
      score: rearHipScore,
      tier: scoreToPowerTier(rearHipScore),
      summary: `Peak rear load ${peakRearLoadPct}% (pro target 62–76%).`,
      cue: rearHipScore >= 85 ? 'Explosive coil into rear hip pocket.' : 'Sink slightly deeper into rear hip before stride.',
    },
    {
      zone: 'pelvisCore',
      label: 'Hip-Shoulder Separation',
      score: pelvisCoreScore,
      tier: scoreToPowerTier(pelvisCoreScore),
      summary: `Measured ${Math.round(peakSepDeg)}° torso coil separation.`,
      cue: pelvisCoreScore >= 85 ? 'Hips fire cleanly ahead of shoulders.' : 'Hold upper chest closed 0.05s longer as belt buckle fires.',
    },
    {
      zone: 'frontKnee',
      label: 'Front-Side Block',
      score: frontKneeScore,
      tier: scoreToPowerTier(frontKneeScore),
      summary: `Lead knee ${Math.round(leadKneeAngle)}° at launch (head drift ${Math.round(headLunge * 100)}%).`,
      cue: frontKneeScore >= 85 ? 'Firm front leg converts momentum into bat speed.' : 'Firm up the lead leg at foot plant to stop drifting forward.',
    },
    {
      zone: 'shoulders',
      label: 'Torso & Head Stability',
      score: shouldersScore,
      tier: scoreToPowerTier(shouldersScore),
      summary: `Head stayed ${headLunge < 0.05 ? 'centered behind impact' : 'drifting ahead of center'}.`,
      cue: shouldersScore >= 85 ? 'Quiet head keeps eyes level on plane.' : 'Keep nose behind front knee through contact.',
    },
    {
      zone: 'handsArm',
      label: 'Hands & Bat Connection',
      score: handsScore,
      tier: scoreToPowerTier(handsScore),
      summary: `Launch hand-slot radius ${(handReach * 100).toFixed(0)}% torso width.`,
      cue: handsScore >= 85 ? 'Short, connected path inside the ball.' : 'Keep hands tight to rear shoulder—avoid casting early.',
    },
  ];

  const minChainLink = Math.min(frontKneeScore, pelvisCoreScore, handsScore);
  const bottleneckPenalty = Math.max(0, 65 - minChainLink) * 0.45;
  const overallScore = clampScore(
    rearHipScore * 0.18 +
      pelvisCoreScore * 0.24 +
      frontKneeScore * 0.28 +
      shouldersScore * 0.15 +
      handsScore * 0.15 -
      bottleneckPenalty
  );

  const lowest = [...jointDiagnostics].sort((a, b) => a.score - b.score)[0];
  const confidence =
    quality.qualityPct < 50 ? 'low' : weightTimeline[contactIdx]?.confidence ?? 'medium';

  const phases: PhaseMarker[] = [
    { id: 'load', label: 'Load / Coil', timeSec: frames[loadIdx].timeSec, score: rearHipScore, tier: scoreToPowerTier(rearHipScore) },
    { id: 'stride', label: 'Stride & Separation', timeSec: frames[strideIdx].timeSec, score: pelvisCoreScore, tier: scoreToPowerTier(pelvisCoreScore) },
    { id: 'block', label: 'Front-Side Block', timeSec: frames[launchIdx].timeSec, score: frontKneeScore, tier: scoreToPowerTier(frontKneeScore) },
    { id: 'contact', label: 'Contact / Extension', timeSec: frames[contactIdx].timeSec, score: handsScore, tier: scoreToPowerTier(handsScore) },
  ];

  return {
    mode: 'hitting',
    handedness,
    cameraAngle,
    overallScore,
    overallTier: scoreToPowerTier(overallScore),
    peakRearLoadPct,
    contactFrontLoadPct,
    hipShoulderSeparationDeg: Math.round(peakSepDeg),
    syncFrameSec: frames[launchIdx].timeSec,
    confidence,
    trackingQualityPct: quality.qualityPct,
    trackingWarning: quality.warning,
    weightTimeline,
    perFrameJointTiers: buildPerFrameJointTiers(n, jointDiagnostics),
    phases,
    jointDiagnostics,
    priorityFix: `${lowest.label}: ${lowest.cue}`,
    proHighlights: [
      'Loads 65–74% into rear hip while keeping head centered inside back knee.',
      'Fires pelvis ahead of shoulders to build elastic core torque.',
      'Braces lead leg firmly (>155°) so linear energy snaps cleanly into bat speed.',
    ],
    studentImprovements: jointDiagnostics
      .filter((d) => d.score < 85)
      .sort((a, b) => a.score - b.score)
      .map((d) => `${d.label} (${d.tier.toUpperCase()}): ${d.cue}`),
    analyzedAt: new Date().toISOString(),
  };
}

function evaluatePitching(
  frames: PoseFrame[],
  handedness: Handedness,
  cameraAngle: CameraAngle,
  weightTimeline: WeightLoadPoint[],
  quality: TrackingQualityInfo
): BiomechanicsReport {
  const idx = getSideIndices(handedness);
  const n = frames.length;
  const { loadIdx: gatherIdx, strideIdx: driveIdx, launchIdx: strikeIdx, peakActionIdx: releaseIdx } =
    detectKinematicPhaseIndices(frames, weightTimeline, handedness);

  const peakRearLoadPct = Math.max(
    ...weightTimeline.slice(Math.max(0, gatherIdx - 2), Math.max(gatherIdx + 1, driveIdx + 1)).map((w) => w.rearPct)
  );
  const contactFrontLoadPct = weightTimeline[releaseIdx]?.frontPct ?? 68;

  const rearHipScore = clampScore(95 - Math.max(0, 72 - peakRearLoadPct) * 1.8);

  const sepSeries = computeSeparationProfile(frames, handedness);
  const peakSepDeg = Math.max(...sepSeries.slice(driveIdx, Math.max(driveIdx + 1, releaseIdx + 1)), 0);
  const pelvisCoreScore = clampScore(52 + Math.min(46, peakSepDeg * 2.0));

  const relLms = frames[releaseIdx].landmarks2D;
  const leadKneeAngle = angleBetween3PointsDeg(
    getLandmark(relLms, idx.leadHip),
    getLandmark(relLms, idx.leadKnee),
    getLandmark(relLms, idx.leadAnkle)
  );
  const frontKneeScore = clampScore(96 - Math.max(0, 154 - leadKneeAngle) * 2.1);

  const strikeLms = frames[strikeIdx].landmarks2D;
  const strideLen = Math.abs(
    getLandmark(strikeLms, idx.leadAnkle).x - getLandmark(strikeLms, idx.rearAnkle).x
  );
  const shouldersScore = clampScore(92 - Math.max(0, 0.32 - strideLen) * 180);

  const rearSh = getLandmark(strikeLms, idx.rearShoulder);
  const rearElbow = getLandmark(strikeLms, idx.rearElbow);
  const elbowDrop = Math.max(0, rearElbow.y - (rearSh.y + 0.08));
  const handsScore = clampScore(94 - elbowDrop * 260);

  const jointDiagnostics: JointDiagnostic[] = [
    {
      zone: 'rearHip',
      label: 'Back-Leg Load & Slope Drive',
      score: rearHipScore,
      tier: scoreToPowerTier(rearHipScore),
      summary: `Peak back-leg load ${peakRearLoadPct}% riding down the mound.`,
      cue: rearHipScore >= 85 ? 'Strong hip hinge holding tension down the slope.' : 'Stay stacked over rear hip longer before breaking down the mound.',
    },
    {
      zone: 'pelvisCore',
      label: 'Hip-Shoulder Separation',
      score: pelvisCoreScore,
      tier: scoreToPowerTier(pelvisCoreScore),
      summary: `${Math.round(peakSepDeg)}° rotational separation at foot strike.`,
      cue: pelvisCoreScore >= 85 ? 'Great whip created between hips and trunk.' : 'Keep front shoulder closed through foot plant to maximize torque.',
    },
    {
      zone: 'frontKnee',
      label: 'Front-Leg Block',
      score: frontKneeScore,
      tier: scoreToPowerTier(frontKneeScore),
      summary: `Lead knee ${Math.round(leadKneeAngle)}° bracing into release.`,
      cue: frontKneeScore >= 85 ? 'Firm front leg catapults trunk velocity forward.' : 'Stabilize lead knee after strike so lower-half force doesn’t leak.',
    },
    {
      zone: 'shoulders',
      label: 'Stride & Trunk Posture',
      score: shouldersScore,
      tier: scoreToPowerTier(shouldersScore),
      summary: `Stride extension ${(strideLen * 100).toFixed(0)}% frame span.`,
      cue: shouldersScore >= 85 ? 'Full athletic stride toward home plate.' : 'Drive further down the slope before landing.',
    },
    {
      zone: 'handsArm',
      label: 'Arm Timing & Release Slot',
      score: handsScore,
      tier: scoreToPowerTier(handsScore),
      summary: elbowDrop < 0.04 ? 'Throwing arm up on time at foot strike.' : 'Slight arm drag detected at landing.',
      cue: handsScore >= 85 ? 'Clean arm path protecting elbow and velocity.' : 'Get throwing hand above elbow by lead-foot plant.',
    },
  ];

  const overallScore = clampScore(
    rearHipScore * 0.2 +
      pelvisCoreScore * 0.24 +
      frontKneeScore * 0.26 +
      shouldersScore * 0.14 +
      handsScore * 0.16
  );
  const lowest = [...jointDiagnostics].sort((a, b) => a.score - b.score)[0];

  return {
    mode: 'pitching',
    handedness,
    cameraAngle,
    overallScore,
    overallTier: scoreToPowerTier(overallScore),
    peakRearLoadPct,
    contactFrontLoadPct,
    hipShoulderSeparationDeg: Math.round(peakSepDeg),
    syncFrameSec: frames[strikeIdx].timeSec,
    confidence: quality.qualityPct < 50 ? 'low' : weightTimeline[strikeIdx]?.confidence ?? 'medium',
    trackingQualityPct: quality.qualityPct,
    trackingWarning: quality.warning,
    weightTimeline,
    perFrameJointTiers: buildPerFrameJointTiers(n, jointDiagnostics),
    phases: [
      { id: 'gather', label: 'Gather / Balance', timeSec: frames[gatherIdx].timeSec, score: rearHipScore, tier: scoreToPowerTier(rearHipScore) },
      { id: 'drive', label: 'Back-Leg Drive', timeSec: frames[driveIdx].timeSec, score: shouldersScore, tier: scoreToPowerTier(shouldersScore) },
      { id: 'strike', label: 'Foot Strike & Separation', timeSec: frames[strikeIdx].timeSec, score: pelvisCoreScore, tier: scoreToPowerTier(pelvisCoreScore) },
      { id: 'release', label: 'Front-Leg Block & Release', timeSec: frames[releaseIdx].timeSec, score: frontKneeScore, tier: scoreToPowerTier(frontKneeScore) },
    ],
    jointDiagnostics,
    priorityFix: `${lowest.label}: ${lowest.cue}`,
    proHighlights: [
      'Holds rear-hip hinge down the slope before accelerating into foot strike.',
      'Maximizes hip-to-shoulder separation with throwing arm ready at landing.',
      'Locks out front-leg block to transfer mound momentum cleanly through release.',
    ],
    studentImprovements: jointDiagnostics
      .filter((d) => d.score < 85)
      .sort((a, b) => a.score - b.score)
      .map((d) => `${d.label} (${d.tier.toUpperCase()}): ${d.cue}`),
    analyzedAt: new Date().toISOString(),
  };
}

function evaluateCatching(
  frames: PoseFrame[],
  handedness: Handedness,
  cameraAngle: CameraAngle,
  weightTimeline: WeightLoadPoint[],
  quality: TrackingQualityInfo
): BiomechanicsReport {
  const idx = getSideIndices(handedness);
  const n = frames.length;
  const { loadIdx: stanceIdx, strideIdx: exchangeIdx, launchIdx: strideIdx, peakActionIdx: releaseIdx } =
    detectKinematicPhaseIndices(frames, weightTimeline, handedness);

  const peakRearLoadPct = Math.max(
    ...weightTimeline.slice(Math.max(0, stanceIdx - 2), Math.max(stanceIdx + 1, strideIdx + 1)).map((w) => w.rearPct)
  );
  const contactFrontLoadPct = weightTimeline[releaseIdx]?.frontPct ?? 64;

  const stanceHipY = (getLandmark(frames[stanceIdx].landmarks2D, idx.leadHip).y + getLandmark(frames[stanceIdx].landmarks2D, idx.rearHip).y) / 2;
  const exchangeHipY = (getLandmark(frames[exchangeIdx].landmarks2D, idx.leadHip).y + getLandmark(frames[exchangeIdx].landmarks2D, idx.rearHip).y) / 2;
  const popUpRise = Math.max(0, stanceHipY - exchangeHipY);
  const rearHipScore = clampScore(95 - Math.max(0, popUpRise - 0.055) * 420);

  const sepSeries = computeSeparationProfile(frames, handedness);
  const peakSepDeg = Math.max(...sepSeries.slice(exchangeIdx, Math.max(exchangeIdx + 1, releaseIdx + 1)), 0);
  const pelvisCoreScore = clampScore(60 + Math.min(36, peakSepDeg * 1.9));

  const relLms = frames[releaseIdx].landmarks2D;
  const leadKneeAngle = angleBetween3PointsDeg(
    getLandmark(relLms, idx.leadHip),
    getLandmark(relLms, idx.leadKnee),
    getLandmark(relLms, idx.leadAnkle)
  );
  const frontKneeScore = clampScore(94 - Math.max(0, 146 - leadKneeAngle) * 1.8);

  const shouldersScore = clampScore(92 - Math.max(0, popUpRise - 0.06) * 280);

  const exchLms = frames[exchangeIdx].landmarks2D;
  const rearWrist = getLandmark(exchLms, idx.rearWrist);
  const rearSh = getLandmark(exchLms, idx.rearShoulder);
  const transferDist = Math.hypot(rearWrist.x - rearSh.x, rearWrist.y - rearSh.y);
  const handsScore = clampScore(96 - Math.max(0, transferDist - 0.16) * 260);

  const jointDiagnostics: JointDiagnostic[] = [
    {
      zone: 'rearHip',
      label: 'Low Stance & Hip Stay-Down',
      score: rearHipScore,
      tier: scoreToPowerTier(rearHipScore),
      summary: popUpRise < 0.06 ? 'Hips stayed low and athletic through exchange.' : 'Hips popped tall early during transfer.',
      cue: rearHipScore >= 85 ? 'Explosive low base cuts pop-time.' : 'Drive forward out of the crouch—avoid standing straight up before throwing.',
    },
    {
      zone: 'pelvisCore',
      label: 'Exchange & Rotational Coil',
      score: pelvisCoreScore,
      tier: scoreToPowerTier(pelvisCoreScore),
      summary: `${Math.round(peakSepDeg)}° hip-to-shoulder coil during foot replace.`,
      cue: pelvisCoreScore >= 85 ? 'Fast, athletic hip turn toward second base.' : 'Replace right foot cleanly while keeping front shoulder pointed at target.',
    },
    {
      zone: 'frontKnee',
      label: 'Front-Side Throw Block',
      score: frontKneeScore,
      tier: scoreToPowerTier(frontKneeScore),
      summary: `Lead knee ${Math.round(leadKneeAngle)}° braking into release.`,
      cue: frontKneeScore >= 85 ? 'Firm front leg delivers carry through the bag.' : 'Stick the lead foot firmly to transfer linear gain into throw carry.',
    },
    {
      zone: 'shoulders',
      label: 'Directional Alignment',
      score: shouldersScore,
      tier: scoreToPowerTier(shouldersScore),
      summary: 'Shoulder line tracking directly down the throwing lane.',
      cue: shouldersScore >= 85 ? 'Compact directional momentum toward 2B.' : 'Keep chest over toes as you gain ground through the plate.',
    },
    {
      zone: 'handsArm',
      label: 'Quick Exchange & Compact Arm',
      score: handsScore,
      tier: scoreToPowerTier(handsScore),
      summary: `Exchange tightness ${(transferDist * 100).toFixed(0)}% shoulder span.`,
      cue: handsScore >= 85 ? 'Lightning glove-to-ear transfer with short arm path.' : 'Bring glove to throwing hand tight near your ear—avoid long downward loop.',
    },
  ];

  const overallScore = clampScore(
    rearHipScore * 0.24 +
      pelvisCoreScore * 0.18 +
      frontKneeScore * 0.2 +
      shouldersScore * 0.16 +
      handsScore * 0.22
  );
  const lowest = [...jointDiagnostics].sort((a, b) => a.score - b.score)[0];

  return {
    mode: 'catching',
    handedness,
    cameraAngle,
    overallScore,
    overallTier: scoreToPowerTier(overallScore),
    peakRearLoadPct,
    contactFrontLoadPct,
    hipShoulderSeparationDeg: Math.round(peakSepDeg),
    syncFrameSec: frames[exchangeIdx].timeSec,
    confidence: quality.qualityPct < 50 ? 'low' : weightTimeline[exchangeIdx]?.confidence ?? 'medium',
    trackingQualityPct: quality.qualityPct,
    trackingWarning: quality.warning,
    weightTimeline,
    perFrameJointTiers: buildPerFrameJointTiers(n, jointDiagnostics),
    phases: [
      { id: 'stance', label: 'Receiving Stance', timeSec: frames[stanceIdx].timeSec, score: rearHipScore, tier: scoreToPowerTier(rearHipScore) },
      { id: 'exchange', label: 'Quick Exchange', timeSec: frames[exchangeIdx].timeSec, score: handsScore, tier: scoreToPowerTier(handsScore) },
      { id: 'stride', label: 'Directional Stride', timeSec: frames[strideIdx].timeSec, score: pelvisCoreScore, tier: scoreToPowerTier(pelvisCoreScore) },
      { id: 'release', label: 'Block & Release', timeSec: frames[releaseIdx].timeSec, score: frontKneeScore, tier: scoreToPowerTier(frontKneeScore) },
    ],
    jointDiagnostics,
    priorityFix: `${lowest.label}: ${lowest.cue}`,
    proHighlights: [
      'Keeps hips low out of receiving crouch so energy drives forward instead of up.',
      'Executes compact glove-to-ear exchange right as right foot replaces.',
      'Shortens arm stroke and sticks front-side block for sub-1.95s pop-time carry.',
    ],
    studentImprovements: jointDiagnostics
      .filter((d) => d.score < 85)
      .sort((a, b) => a.score - b.score)
      .map((d) => `${d.label} (${d.tier.toUpperCase()}): ${d.cue}`),
    analyzedAt: new Date().toISOString(),
  };
}

export const MECHANIC_EVALUATORS: Record<MechanicMode, EvaluatorFn> = {
  hitting: evaluateHitting,
  pitching: evaluatePitching,
  catching: evaluateCatching,
};

export function evaluateMechanics(
  mode: MechanicMode,
  frames: PoseFrame[],
  handedness: Handedness,
  cameraAngle: CameraAngle
): BiomechanicsReport {
  if (!frames.length) {
    return buildEmptyReport(mode, handedness, cameraAngle);
  }
  const weightTimeline = buildWeightTimeline(frames, handedness, cameraAngle);
  const quality = computeTrackingQuality(frames);
  return MECHANIC_EVALUATORS[mode](frames, handedness, cameraAngle, weightTimeline, quality);
}
