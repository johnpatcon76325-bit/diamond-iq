import { describe, expect, it } from 'vitest';
import { computeBaselineDelta, evaluateProgressMilestones } from '../milestoneEngine';
import type { NutritionPlan, ProgressPlan, WorkoutPlan } from '../../types/domain';

function makeFixtures(): { progress: ProgressPlan; workouts: WorkoutPlan; nutrition: NutritionPlan } {
  const progress: ProgressPlan = {
    studentId: 'stu-test',
    updatedAt: '2026-12-22T00:00:00.000Z',
    baseline: {
      maxMph: 78,
      exitVelo: 84,
      popTimeSec: 2.15,
      powerTransferScore: 70,
      recordedAt: '2026-10-01',
    },
    metricHistory: [
      { id: 'r1', date: '2026-10-01', maxMph: 78, exitVelo: 84, popTimeSec: 2.15, powerTransferScore: 70, source: 'baseline' },
      { id: 'r2', date: '2026-12-22', maxMph: 81.5, exitVelo: 87.2, popTimeSec: 1.96, powerTransferScore: 88, source: 'coach_log' },
    ],
    currentGoal: {
      id: 'g1',
      tierNumber: 1,
      title: 'Tier 1: Foundation',
      targetSummary: 'Hit all 4 stepping stones',
      thresholds: [
        { id: 't1', label: 'Strength Threshold', category: 'strength', currentValue: 0, targetValue: 2, unit: 'lift checks', completed: false },
        { id: 't2', label: 'Quickness Threshold', category: 'quickness', currentValue: 0, targetValue: 1, unit: 'explosive checks', completed: false },
        { id: 't3', label: 'Nutrition & Strength Threshold', category: 'nutrition_strength', currentValue: 0, targetValue: 2, unit: 'daily fuel checks', completed: false },
        { id: 't4', label: 'Power Transfer Threshold', category: 'power_transfer', currentValue: 70, targetValue: 85, unit: '% efficiency', completed: false },
      ],
    },
    completedGoals: [],
  };

  const workouts: WorkoutPlan = {
    studentId: 'stu-test',
    title: 'Plan',
    updatedAt: '2026-12-22T00:00:00.000Z',
    days: [
      {
        id: 'd1',
        dayLabel: 'Mon',
        focus: 'Power',
        exercises: [
          { id: 'e1', name: 'Trap Bar Deadlift', category: 'strength', sets: 4, reps: '5', loadNote: '', cue: '', completedDates: ['2026-12-20', '2026-12-22'] },
          { id: 'e2', name: 'Med-Ball Scoop', category: 'quickness', sets: 4, reps: '6', loadNote: '', cue: '', completedDates: ['2026-12-22'] },
        ],
      },
    ],
  };

  const nutrition: NutritionPlan = {
    studentId: 'stu-test',
    updatedAt: '2026-12-22T00:00:00.000Z',
    targets: { calories: 3000, proteinG: 170, carbsG: 370, hydrationOz: 110 },
    coachNotes: '',
    meals: [
      { id: 'm1', timing: 'AM', title: 'Breakfast', items: [], notes: '' },
      { id: 'm2', timing: 'PM', title: 'Dinner', items: [], notes: '' },
    ],
    dailyCheckoffs: { '2026-12-22': ['m1', 'm2'] },
  };

  return { progress, workouts, nutrition };
}

describe('Progress & Automated Milestone Engine', () => {
  it('treats lower pop-time as positive improvement and higher MPH as positive improvement', () => {
    const pop = computeBaselineDelta('popTimeSec', 2.15, 1.96);
    expect(pop).not.toBeNull();
    expect(pop!.improved).toBe(true);
    expect(pop!.delta).toBeCloseTo(-0.19, 2);
    expect(pop!.formatted).toBe('-0.19s');

    const mph = computeBaselineDelta('maxMph', 78, 81.5);
    expect(mph).not.toBeNull();
    expect(mph!.improved).toBe(true);
    expect(mph!.formatted).toBe('+3.5 MPH');
  });

  it('automatically unlocks strength, nutrition, and power transfer thresholds from athlete activity', () => {
    const { progress, workouts, nutrition } = makeFixtures();
    // Leave quickness unchecked so tier stays at Tier 1 (3/4 = 75%)
    workouts.days[0].exercises[1].completedDates = [];

    const result = evaluateProgressMilestones(progress, workouts, nutrition, 88);
    expect(result.goalTierAdvanced).toBe(false);
    expect(result.newlyUnlockedLabels).toContain('Strength Threshold');
    expect(result.newlyUnlockedLabels).toContain('Nutrition & Strength Threshold');
    expect(result.newlyUnlockedLabels).toContain('Power Transfer Threshold');

    const completedCount = result.updatedProgress.currentGoal.thresholds.filter((t) => t.completed).length;
    expect(completedCount).toBe(3);
  });

  it('automatically archives goal and advances to next incremental tier when pie reaches 100%', () => {
    const { progress, workouts, nutrition } = makeFixtures();
    const result = evaluateProgressMilestones(progress, workouts, nutrition, 88);

    expect(result.goalTierAdvanced).toBe(true);
    expect(result.updatedProgress.completedGoals).toHaveLength(1);
    expect(result.updatedProgress.completedGoals[0].tierNumber).toBe(1);
    expect(result.updatedProgress.currentGoal.tierNumber).toBe(2);
    expect(result.updatedProgress.currentGoal.thresholds.length).toBeGreaterThanOrEqual(4);
    expect(result.updatedProgress.currentGoal.thresholds.every((t) => !t.completed)).toBe(true);

    // Re-evaluating immediately on Tier 2 without NEW activity must NOT instantly re-complete Tier 2
    const secondPass = evaluateProgressMilestones(result.updatedProgress, workouts, nutrition, 88);
    expect(secondPass.goalTierAdvanced).toBe(false);
    const strTh = secondPass.updatedProgress.currentGoal.thresholds.find((t) => t.category === 'strength');
    expect(strTh?.currentValue).toBe(0);
    expect(strTh?.completed).toBe(false);
  });

  it('nutrition_strength threshold requires both fuel checkoffs and lifting checkoffs', () => {
    const { progress, workouts, nutrition } = makeFixtures();
    // Zero strength checkoffs, 2 nutrition checkoffs -> nutrition_strength must remain 0 / incomplete!
    workouts.days[0].exercises[0].completedDates = [];
    const res = evaluateProgressMilestones(progress, workouts, nutrition, 70);
    const ns = res.updatedProgress.currentGoal.thresholds.find((t) => t.category === 'nutrition_strength');
    expect(ns?.currentValue).toBe(0);
    expect(ns?.completed).toBe(false);
  });
});
