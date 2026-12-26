import type {
  MetricReading,
  MilestoneThreshold,
  NutritionPlan,
  ProgressGoalTier,
  ProgressPlan,
  WorkoutPlan,
} from '../types/domain';
import { formatLocalDateKey } from '../data/quoteBank';

export type TrackableMetricKey =
  | 'maxMph'
  | 'exitVelo'
  | 'popTimeSec'
  | 'powerTransferScore'
  | 'quicknessScore';

export function computeBaselineDelta(
  metric: TrackableMetricKey,
  baseline: number | undefined,
  current: number | undefined
): { delta: number; improved: boolean; formatted: string } | null {
  if (baseline === undefined || current === undefined) return null;
  if (!Number.isFinite(baseline) || !Number.isFinite(current)) return null;

  const delta = Number((current - baseline).toFixed(2));
  const lowerIsBetter = metric === 'popTimeSec';
  const improved = lowerIsBetter ? delta < 0 : delta > 0;
  const sign = delta > 0 ? '+' : '';

  let unit = '';
  if (metric === 'maxMph' || metric === 'exitVelo') unit = ' MPH';
  else if (metric === 'popTimeSec') unit = 's';
  else if (metric === 'powerTransferScore') unit = '%';
  else unit = ' pts';

  const formattedNumber = metric === 'popTimeSec' ? delta.toFixed(2) : delta.toFixed(1).replace(/\.0$/, '');
  return {
    delta,
    improved,
    formatted: `${sign}${formattedNumber}${unit}`,
  };
}

export function getLatestMetricValue(
  history: MetricReading[],
  metric: TrackableMetricKey,
  fallback?: number
): number | undefined {
  for (let i = history.length - 1; i >= 0; i--) {
    const val = history[i][metric];
    if (typeof val === 'number' && Number.isFinite(val)) return val;
  }
  return fallback;
}

export function getPieCompletionPct(goal: ProgressGoalTier): number {
  if (!goal.thresholds.length) return 0;
  const sum = goal.thresholds.reduce((acc, th) => {
    if (th.completed) return acc + 1;
    if (th.lowerIsBetter) {
      if (th.currentValue <= th.targetValue) return acc + 1;
      const gap = Math.max(0.01, th.currentValue - th.targetValue);
      return acc + Math.max(0.15, Math.min(0.95, 1 - gap / 0.35));
    }
    if (th.targetValue <= 0) return acc;
    return acc + Math.max(0, Math.min(1, th.currentValue / th.targetValue));
  }, 0);
  return Math.round((sum / goal.thresholds.length) * 100);
}

function createNextTier(
  prev: ProgressGoalTier,
  currentTotals: { strength: number; quickness: number; nutrition: number }
): ProgressGoalTier {
  const nextNum = prev.tierNumber + 1;
  const thresholds: MilestoneThreshold[] = prev.thresholds.map((th, idx) => {
    const stepTarget = th.lowerIsBetter
      ? Number(Math.max(1.75, th.targetValue - 0.05).toFixed(2))
      : th.category === 'power_transfer'
        ? Math.min(96, th.targetValue + 3)
        : th.category === 'metric_checkpoint'
          ? Number((th.targetValue + 1.5).toFixed(1))
          : th.targetValue + 2;

    return {
      id: `tier-${nextNum}-th-${idx + 1}`,
      label: th.label,
      category: th.category,
      currentValue: th.category === 'strength' || th.category === 'quickness' || th.category === 'nutrition_strength' ? 0 : th.currentValue,
      targetValue: stepTarget,
      unit: th.unit,
      lowerIsBetter: th.lowerIsBetter,
      completed: false,
    };
  });

  return {
    id: `goal-tier-${nextNum}-${Date.now()}`,
    tierNumber: nextNum,
    title: `Tier ${nextNum}: Next-Level Power & Consistency`,
    targetSummary: `Complete ${thresholds.length} incremental thresholds to advance to Tier ${nextNum + 1}`,
    baselineOffsets: { ...currentTotals },
    thresholds,
  };
}

export function evaluateProgressMilestones(
  progress: ProgressPlan,
  workouts: WorkoutPlan,
  nutrition: NutritionPlan,
  latestPowerScore?: number
): {
  updatedProgress: ProgressPlan;
  newlyUnlockedLabels: string[];
  goalTierAdvanced: boolean;
} {
  const today = formatLocalDateKey();

  const allExercises = workouts.days.flatMap((d) => d.exercises);
  const strengthTotal = allExercises
    .filter((e) => e.category === 'strength')
    .reduce((acc, e) => acc + e.completedDates.length, 0);
  const quicknessTotal = allExercises
    .filter((e) => e.category === 'quickness' || e.category === 'vision_reflex')
    .reduce((acc, e) => acc + e.completedDates.length, 0);
  const nutritionTotal = Object.values(nutrition.dailyCheckoffs).reduce(
    (acc, ids) => acc + ids.length,
    0
  );

  const offsets = progress.currentGoal.baselineOffsets ?? { strength: 0, quickness: 0, nutrition: 0 };
  const strengthCheckoffs = Math.max(0, strengthTotal - offsets.strength);
  const quicknessCheckoffs = Math.max(0, quicknessTotal - offsets.quickness);
  const nutritionCheckoffs = Math.max(0, nutritionTotal - offsets.nutrition);

  const effectivePower =
    latestPowerScore ??
    getLatestMetricValue(progress.metricHistory, 'powerTransferScore', progress.baseline.powerTransferScore) ??
    0;
  const latestPop = getLatestMetricValue(progress.metricHistory, 'popTimeSec', progress.baseline.popTimeSec);
  const latestMph = getLatestMetricValue(progress.metricHistory, 'maxMph', progress.baseline.maxMph);
  const latestExit = getLatestMetricValue(progress.metricHistory, 'exitVelo', progress.baseline.exitVelo);

  const newlyUnlockedLabels: string[] = [];

  const updatedThresholds: MilestoneThreshold[] = progress.currentGoal.thresholds.map((th) => {
    let currentValue = th.currentValue;
    if (th.category === 'strength') {
      currentValue = strengthCheckoffs;
    } else if (th.category === 'quickness') {
      currentValue = quicknessCheckoffs;
    } else if (th.category === 'nutrition_strength') {
      // Requires BOTH fueling checkoffs and lifting checkoffs to advance
      currentValue = Math.min(nutritionCheckoffs, strengthCheckoffs);
    } else if (th.category === 'power_transfer') {
      currentValue = effectivePower;
    } else if (th.category === 'metric_checkpoint') {
      if (th.lowerIsBetter && latestPop !== undefined) currentValue = latestPop;
      else if (th.unit.toLowerCase().includes('mph') && latestMph !== undefined) currentValue = latestMph;
      else if (latestExit !== undefined) currentValue = latestExit;
    }

    const met = th.lowerIsBetter ? currentValue <= th.targetValue : currentValue >= th.targetValue;
    const completed = th.completed || met;
    if (!th.completed && completed) {
      newlyUnlockedLabels.push(th.label);
    }

    return {
      ...th,
      currentValue,
      completed,
      completedAt: completed ? (th.completedAt ?? today) : undefined,
    };
  });

  const allCompleted =
    updatedThresholds.length > 0 && updatedThresholds.every((th) => th.completed);

  if (allCompleted) {
    const finishedTier: ProgressGoalTier = {
      ...progress.currentGoal,
      thresholds: updatedThresholds,
      completedAt: today,
    };
    const nextGoal = createNextTier(finishedTier, {
      strength: strengthTotal,
      quickness: quicknessTotal,
      nutrition: nutritionTotal,
    });
    return {
      updatedProgress: {
        ...progress,
        currentGoal: nextGoal,
        completedGoals: [finishedTier, ...progress.completedGoals],
        updatedAt: new Date().toISOString(),
      },
      newlyUnlockedLabels,
      goalTierAdvanced: true,
    };
  }

  return {
    updatedProgress: {
      ...progress,
      currentGoal: {
        ...progress.currentGoal,
        thresholds: updatedThresholds,
      },
      updatedAt: new Date().toISOString(),
    },
    newlyUnlockedLabels,
    goalTierAdvanced: false,
  };
}
