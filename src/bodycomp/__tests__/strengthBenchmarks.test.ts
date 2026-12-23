import { describe, expect, it } from 'vitest';
import {
  computeComparableBenchmarks,
  estimateOneRepMax,
  evaluateBodyComposition,
  parseHeightInches,
} from '../strengthBenchmarks';
import type { BodyCompPlan } from '../../types/domain';

describe('Body Composition & Comparable-Athlete Strength Benchmarks', () => {
  it('parses height strings accurately and scales comparable athlete averages by height and weight', () => {
    expect(parseHeightInches(`5'11"`)).toBe(71);
    expect(parseHeightInches(`6'3"`)).toBe(75);

    const lighter = computeComparableBenchmarks(70, 155, 16);
    const heavier = computeComparableBenchmarks(74, 210, 18);
    expect(heavier.backSquatLbs).toBeGreaterThan(lighter.backSquatLbs);
    expect(heavier.benchPressLbs).toBeGreaterThan(lighter.benchPressLbs);
    expect(heavier.trapBarDeadliftLbs).toBeGreaterThan(lighter.trapBarDeadliftLbs);
  });

  it('converts rep-maxes to estimated 1RM via Epley formula cleanly', () => {
    expect(estimateOneRepMax(225, 1)).toBe(225);
    expect(estimateOneRepMax(200, 5)).toBe(233);
  });

  it('classifies muscle groups into green/yellow/orange/red proficiency vs comparable height/weight averages', () => {
    const plan: BodyCompPlan = {
      studentId: 'stu-1',
      height: `6'0"`,
      weightLbs: 185,
      bodyFatPct: 12,
      updatedAt: '2026-12-22T00:00:00.000Z',
      maxLifts: {
        backSquatLbs: 325,        // elite -> green quads/glutes
        trapBarDeadliftLbs: 375,  // elite -> green posterior chain
        benchPressLbs: 195,       // near average -> yellow chest
        bentOverRowLbs: 145,      // moderate deficit -> orange back
        overheadPressLbs: 80,     // major deficit -> red shoulders
        rotationalPowerLbs: 75,   // solid -> yellow/green core
        gripLbs: 135,             // strong -> green forearms
        calfRaiseLbs: 220,        // developing -> orange/yellow calves
      },
    };

    const result = evaluateBodyComposition(plan, 17);
    const byId = Object.fromEntries(result.muscles.map((m) => [m.id, m]));

    expect(byId.quads.tier).toBe('green');
    expect(byId.glutesHamstrings.tier).toBe('green');
    expect(byId.shoulders.tier).toBe('red');
    expect(byId.shoulders.gapLbs).toBeGreaterThan(0);
    expect(result.overallStrengthScore).toBeGreaterThan(0);
    expect(result.overallStrengthScore).toBeLessThanOrEqual(100);
    expect(result.priorityWeaknesses[0].id).toBe('shoulders');
  });
});
