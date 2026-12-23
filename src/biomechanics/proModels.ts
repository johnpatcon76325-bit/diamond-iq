import type { Handedness, MechanicMode, ProReference } from '../types/domain';
import { generatePoseSequence } from '../data/sampleData';

function makeBuiltInPro(mode: MechanicMode, handedness: Handedness): ProReference {
  const handLabel = handedness === 'R' ? 'Right-Handed' : 'Left-Handed';
  const frames = generatePoseSequence(mode, handedness, { faultLevel: 'pro' });

  if (mode === 'hitting') {
    return {
      id: `pro-hitting-${handedness}`,
      name: `Elite Rotational Hitter (${handedness}HH)`,
      subtitle: `${handLabel} MLB Mechanical Benchmark`,
      mode,
      handedness,
      isBuiltIn: true,
      syncFrameSec: frames[Math.round(frames.length * 0.68)].timeSec,
      poseFrames: frames,
      benchmarkMetrics: {
        peakRearLoadPct: 70,
        contactFrontLoadPct: 68,
        hipShoulderSeparationDeg: 32,
        targetPowerScore: 94,
      },
      keyPoints: [
        'Coils 68–72% into the rear hip while keeping head centered inside back knee.',
        'Fires pelvis ahead of torso for 30°+ elastic hip-shoulder separation.',
        'Braces lead leg firmly (>160°) at launch so momentum snaps into bat speed.',
        'Hands stay short and connected inside the ball through contact.',
      ],
    };
  }

  if (mode === 'pitching') {
    return {
      id: `pro-pitching-${handedness}`,
      name: `Elite Power Pitcher (${handedness}HP)`,
      subtitle: `${handLabel} Mound Velocity Benchmark`,
      mode,
      handedness,
      isBuiltIn: true,
      syncFrameSec: frames[Math.round(frames.length * 0.68)].timeSec,
      poseFrames: frames,
      benchmarkMetrics: {
        peakRearLoadPct: 82,
        contactFrontLoadPct: 76,
        hipShoulderSeparationDeg: 38,
        targetPowerScore: 95,
      },
      keyPoints: [
        'Rides the mound slope stacked over back hip with zero early collapse.',
        'Lands at foot strike with hips opening and front shoulder closed (35°+ separation).',
        'Throwing forearm is vertical/ready on time at front foot plant (zero arm drag).',
        'Lead knee extends into a rigid front-side block catapulting trunk through release.',
      ],
    };
  }

  return {
    id: `pro-catching-${handedness}`,
    name: `Elite Pop-Time Catcher (${handedness})`,
    subtitle: `${handLabel} Sub-1.90s Throw-Down Benchmark`,
    mode,
    handedness,
    isBuiltIn: true,
    syncFrameSec: frames[Math.round(frames.length * 0.36)].timeSec,
    poseFrames: frames,
    benchmarkMetrics: {
      peakRearLoadPct: 64,
      contactFrontLoadPct: 70,
      hipShoulderSeparationDeg: 26,
      targetPowerScore: 93,
    },
    keyPoints: [
      'Hips stay low out of receiving stance—gains ground forward instead of popping tall.',
      'Executes compact glove-to-ear exchange timed directly with right-foot replace.',
      'Maintains short, quick arm action aligned straight down the 2B throwing lane.',
      'Sticks firm front-side block for carry through the bag.',
    ],
  };
}

export const BUILT_IN_PRO_MODELS: ProReference[] = [
  makeBuiltInPro('hitting', 'R'),
  makeBuiltInPro('hitting', 'L'),
  makeBuiltInPro('pitching', 'R'),
  makeBuiltInPro('pitching', 'L'),
  makeBuiltInPro('catching', 'R'),
  makeBuiltInPro('catching', 'L'),
];

export function getBuiltInProModel(mode: MechanicMode, handedness: Handedness): ProReference {
  return (
    BUILT_IN_PRO_MODELS.find((m) => m.mode === mode && m.handedness === handedness) ??
    BUILT_IN_PRO_MODELS[0]
  );
}
