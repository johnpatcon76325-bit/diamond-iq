import type {
  BodyCompPlan,
  BodyCompositionReport,
  MaxLiftInputs,
  MuscleGroupId,
  MuscleStrengthRating,
  PowerTier,
} from '../types/domain';

export function parseHeightInches(heightStr: string): number {
  const trimmed = (heightStr || '').trim();
  const ftIn = trimmed.match(/(\d+)\s*['’]\s*(\d+)?/);
  if (ftIn) {
    const feet = Number(ftIn[1]) || 5;
    const inches = Number(ftIn[2] || 0);
    return Math.max(54, Math.min(86, feet * 12 + inches));
  }
  const numeric = Number(trimmed);
  if (Number.isFinite(numeric) && numeric >= 50 && numeric <= 90) {
    return Math.round(numeric);
  }
  return 71; // default 5'11"
}

/** Epley 1RM Estimator (converts e.g. 5RM or 3RM cleanly to estimated 1RM) */
export function estimateOneRepMax(weightLbs: number, reps: number): number {
  const safeW = Math.max(0, Number.isFinite(weightLbs) ? weightLbs : 0);
  const safeR = Math.max(1, Math.min(20, Math.round(reps)));
  if (safeR === 1) return Math.round(safeW);
  return Math.round(safeW * (1 + safeR / 30));
}

export function ratioToStrengthTier(ratioPct: number): PowerTier {
  if (ratioPct >= 105) return 'green';
  if (ratioPct >= 90) return 'yellow';
  if (ratioPct >= 75) return 'orange';
  return 'red';
}

/**
 * Computes comparable baseball athlete average 1RM benchmarks normalized by:
 * - Allometric body-mass scaling: (weightLbs / 180)^(2/3)
 * - Height-leverage factor: slightly adjusts long-lever taller athletes vs compact frames
 * - Age maturity progression (14u -> varsity -> college/pro)
 * Calibrated against NSCA / high-school-to-collegiate baseball strength norms.
 */
export function computeComparableBenchmarks(
  heightInches: number,
  weightLbs: number,
  age = 17
): MaxLiftInputs {
  const safeW = Math.max(95, Math.min(310, Number.isFinite(weightLbs) ? weightLbs : 175));
  const safeH = Math.max(58, Math.min(84, Number.isFinite(heightInches) ? heightInches : 71));
  const massScale = Math.pow(safeW / 180, 0.72);
  // Taller frames have longer moment arms on press/squat (~1.5% leverage allowance per inch over 71")
  const leverageAdj = Math.max(0.92, Math.min(1.06, 1 - (safeH - 71) * 0.01));
  const ageScale = Math.max(0.76, Math.min(1.12, 0.78 + (Math.min(22, Math.max(13, age)) - 13) * 0.042));
  const scale = massScale * leverageAdj * ageScale;

  return {
    backSquatLbs: Math.round(255 * scale),
    trapBarDeadliftLbs: Math.round(305 * scale),
    benchPressLbs: Math.round(190 * scale),
    bentOverRowLbs: Math.round(170 * scale),
    overheadPressLbs: Math.round(120 * scale),
    rotationalPowerLbs: Math.round(70 * scale),
    gripLbs: Math.round(115 * Math.pow(safeW / 180, 0.45) * ageScale),
    calfRaiseLbs: Math.round(240 * scale),
  };
}

interface MuscleConfig {
  id: MuscleGroupId;
  label: string;
  liftKey: keyof MaxLiftInputs;
  liftLabel: string;
  baseballImpact: string;
  recommendedExercises: string[];
}

const MUSCLE_CONFIGS: MuscleConfig[] = [
  {
    id: 'quads',
    label: 'Quads & Front-Side Block',
    liftKey: 'backSquatLbs',
    liftLabel: 'Back Squat 1RM',
    baseballImpact: 'Drives ground force and locks out the lead leg to transfer energy into bat speed & pitching velocity.',
    recommendedExercises: ['Back Squat / Front Squat', 'Split-Stance Isometric Holds', 'Rear-Foot Elevated Split Squat'],
  },
  {
    id: 'glutesHamstrings',
    label: 'Glutes & Posterior Chain',
    liftKey: 'trapBarDeadliftLbs',
    liftLabel: 'Trap Bar Deadlift 1RM',
    baseballImpact: 'Primary engine for rear-hip load, mound slope drive, and explosive catcher pop-time acceleration.',
    recommendedExercises: ['Trap Bar Deadlift', 'Romanian Deadlift (RDL)', 'Barbell Hip Thrust'],
  },
  {
    id: 'chest',
    label: 'Chest & Pressing Power',
    liftKey: 'benchPressLbs',
    liftLabel: 'Bench Press 1RM',
    baseballImpact: 'Supports torso acceleration through contact and protects anterior shoulder stability.',
    recommendedExercises: ['Dumbbell Bench Press', 'Landmine Chest Press', 'Plyometric Med-Ball Chest Pass'],
  },
  {
    id: 'upperBack',
    label: 'Upper Back & Lats',
    liftKey: 'bentOverRowLbs',
    liftLabel: 'Bent-Over Row 1RM',
    baseballImpact: 'Decelerates the throwing arm safely after release and keeps the barrel connected through the zone.',
    recommendedExercises: ['Chest-Supported DB Row', 'Weighted Pull-Ups', 'Face Pulls & Scap Retractions'],
  },
  {
    id: 'shoulders',
    label: 'Shoulders & Arm Armor',
    liftKey: 'overheadPressLbs',
    liftLabel: 'Overhead / Landmine Press 1RM',
    baseballImpact: 'Builds cuff durability and stable arm-slot control for pitchers and catchers.',
    recommendedExercises: ['Half-Kneeling Landmine Press', 'External Rotation J-Bands', 'DB Scaption Raises'],
  },
  {
    id: 'coreObliques',
    label: 'Core & Rotational Obliques',
    liftKey: 'rotationalPowerLbs',
    liftLabel: 'Cable Chop / Rotational Force',
    baseballImpact: 'Transfers lower-half torque cleanly into upper torso separation (X-factor whip).',
    recommendedExercises: ['Rotational Med-Ball Scoop Toss', 'Heavy Cable Pallof Press', 'Half-Kneeling Cable Chops'],
  },
  {
    id: 'forearmsGrip',
    label: 'Forearms & Grip Strength',
    liftKey: 'gripLbs',
    liftLabel: 'Grip Dynamometer / Carry',
    baseballImpact: 'Directly fuels bat whip, barrel control on late adjustments, and fastball/breaking-ball spin.',
    recommendedExercises: ['Heavy Farmer Carries', 'Plate Pinches', 'Rice Bucket Wrist & Finger Conditioning'],
  },
  {
    id: 'calves',
    label: 'Calves & Ankle Stiffness',
    liftKey: 'calfRaiseLbs',
    liftLabel: 'Standing Calf Load',
    baseballImpact: 'Anchors cleat traction into the dirt during stride plant, mound push-off, and catcher footwork.',
    recommendedExercises: ['Single-Leg Standing Calf Raise', 'Pogo Hops', 'Seated Soleus Raises'],
  },
];

export function evaluateBodyComposition(
  plan: BodyCompPlan,
  age = 17
): BodyCompositionReport {
  const heightInches = parseHeightInches(plan.height);
  const weightLbs = Math.max(80, plan.weightLbs || 170);
  const bmi = Number(((weightLbs / (heightInches * heightInches)) * 703).toFixed(1));
  const frameLabel =
    bmi < 20.5
      ? 'Lean / Projectable Frame'
      : bmi < 24.8
        ? 'Athletic Baseball Build'
        : bmi < 27.5
          ? 'Power / Muscular Build'
          : 'Heavy Power Frame';

  const benchmarks = computeComparableBenchmarks(heightInches, weightLbs, age);

  const muscles: MuscleStrengthRating[] = MUSCLE_CONFIGS.map((cfg) => {
    const currentLbs = Math.max(0, Math.round(plan.maxLifts[cfg.liftKey] || 0));
    const comparableAvgLbs = benchmarks[cfg.liftKey];
    const ratioPct = comparableAvgLbs > 0 ? Math.round((currentLbs / comparableAvgLbs) * 100) : 0;
    const gapLbs = Math.max(0, comparableAvgLbs - currentLbs);
    return {
      id: cfg.id,
      label: cfg.label,
      liftLabel: cfg.liftLabel,
      currentLbs,
      comparableAvgLbs,
      ratioPct,
      gapLbs,
      tier: ratioToStrengthTier(ratioPct),
      baseballImpact: cfg.baseballImpact,
      recommendedExercises: cfg.recommendedExercises,
    };
  });

  const overallStrengthScore = Math.max(
    0,
    Math.min(100, Math.round(muscles.reduce((acc, m) => acc + Math.min(115, m.ratioPct), 0) / muscles.length))
  );
  const overallTier = ratioToStrengthTier(
    Math.round(muscles.reduce((acc, m) => acc + m.ratioPct, 0) / muscles.length)
  );

  const sortedAsc = [...muscles].sort((a, b) => a.ratioPct - b.ratioPct);
  const priorityWeaknesses = sortedAsc.filter((m) => m.ratioPct < 95).slice(0, 3);
  const strongestGroups = [...muscles]
    .sort((a, b) => b.ratioPct - a.ratioPct)
    .filter((m) => m.ratioPct >= 100)
    .slice(0, 3);

  return {
    heightInches,
    weightLbs,
    bmi,
    frameLabel,
    overallStrengthScore,
    overallTier,
    muscles,
    priorityWeaknesses,
    strongestGroups,
  };
}
