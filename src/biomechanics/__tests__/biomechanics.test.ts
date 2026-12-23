import { describe, expect, it } from 'vitest';
import { computeWeightLoad, scoreToPowerTier } from '../scoring';
import { evaluateMechanics } from '../evaluators';
import { getBuiltInProModel } from '../proModels';
import { generatePoseSequence } from '../../data/sampleData';
import type { Landmark3D, MechanicMode, Handedness } from '../../types/domain';

describe('Biomechanics Engine (Hitting, Pitching & Catching)', () => {
  it('maps scores to exact four power tiers (green/yellow/orange/red)', () => {
    expect(scoreToPowerTier(100)).toBe('green');
    expect(scoreToPowerTier(85)).toBe('green');
    expect(scoreToPowerTier(84)).toBe('yellow');
    expect(scoreToPowerTier(65)).toBe('yellow');
    expect(scoreToPowerTier(64)).toBe('orange');
    expect(scoreToPowerTier(45)).toBe('orange');
    expect(scoreToPowerTier(44)).toBe('red');
    expect(scoreToPowerTier(0)).toBe('red');
  });

  it('computes rear/front foot weight load accurately for both right and left handedness', () => {
    const rightFrames = generatePoseSequence('hitting', 'R', { faultLevel: 'pro' });
    const leftFrames = generatePoseSequence('hitting', 'L', { faultLevel: 'pro' });

    const rLoad = computeWeightLoad(rightFrames[6].landmarks2D, 'R', 'side');
    const lLoad = computeWeightLoad(leftFrames[6].landmarks2D, 'L', 'side');

    expect(rLoad.rearPct + rLoad.frontPct).toBe(100);
    expect(lLoad.rearPct + lLoad.frontPct).toBe(100);
    expect(rLoad.rearPct).toBeGreaterThanOrEqual(55);
    expect(lLoad.rearPct).toBeGreaterThanOrEqual(55);
    expect(rLoad.confidence).toBe('high');
  });

  it('handles occluded or missing landmarks without returning NaN', () => {
    const occluded: Landmark3D[] = Array.from({ length: 33 }, () => ({
      x: 0.5,
      y: 0.5,
      z: 0,
      visibility: 0.1,
    }));
    const load = computeWeightLoad(occluded, 'R', 'side');
    expect(Number.isFinite(load.rearPct)).toBe(true);
    expect(Number.isFinite(load.frontPct)).toBe(true);
    expect(load.rearPct + load.frontPct).toBe(100);
    expect(load.confidence).toBe('low');

    const report = evaluateMechanics(
      'hitting',
      [{ timeSec: 0, landmarks2D: occluded, landmarks3D: occluded }],
      'R',
      'side'
    );
    expect(Number.isFinite(report.overallScore)).toBe(true);
    expect(report.confidence).toBe('low');
  });

  it('scores optimal hitting higher than a lunging/collapsed-front-knee leak', () => {
    const proSwing = generatePoseSequence('hitting', 'R', { faultLevel: 'pro' });
    const leakySwing = generatePoseSequence('hitting', 'R', { faultLevel: 'leak' });

    const proReport = evaluateMechanics('hitting', proSwing, 'R', 'side');
    const leakyReport = evaluateMechanics('hitting', leakySwing, 'R', 'side');

    expect(proReport.overallScore).toBeGreaterThanOrEqual(85);
    expect(proReport.overallTier).toBe('green');
    expect(leakyReport.overallScore).toBeLessThan(proReport.overallScore - 15);
    expect(['orange', 'red']).toContain(leakyReport.overallTier);
    expect(leakyReport.studentImprovements.length).toBeGreaterThan(0);
  });

  it('catching mode scores crouched quick-exchange throw-down cleanly without pitching leg-lift penalty', () => {
    const catcherGood = generatePoseSequence('catching', 'R', { faultLevel: 'pro' });
    const report = evaluateMechanics('catching', catcherGood, 'R', 'side');

    expect(report.overallScore).toBeGreaterThanOrEqual(80);
    expect(['green', 'yellow']).toContain(report.overallTier);
    const phaseLabels = report.phases.map((p) => p.label.toLowerCase()).join(' ');
    expect(phaseLabels).toContain('exchange');
    expect(phaseLabels).not.toContain('leg lift');
  });

  it('provides built-in 3D pro reference models for all 6 mode x handedness combinations', () => {
    const modes: MechanicMode[] = ['hitting', 'pitching', 'catching'];
    const hands: Handedness[] = ['R', 'L'];
    for (const mode of modes) {
      for (const hand of hands) {
        const ref = getBuiltInProModel(mode, hand);
        expect(ref.mode).toBe(mode);
        expect(ref.handedness).toBe(hand);
        expect(ref.poseFrames.length).toBeGreaterThanOrEqual(20);
        expect(ref.keyPoints.length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('forces low confidence when ankles are occluded and prevents NaN or 360-wrap on yaw separation', () => {
    const frames = generatePoseSequence('hitting', 'R', { faultLevel: 'pro' });
    // Occlude ONLY ankles (27, 28) while keeping torso highly visible
    const ankleOccluded = frames[6].landmarks2D.map((lm, i) =>
      i === 27 || i === 28 ? { ...lm, visibility: 0.05 } : { ...lm, visibility: 0.96 }
    );
    const load = computeWeightLoad(ankleOccluded, 'R', 'side');
    expect(load.confidence).toBe('low');
    expect(load.rearPct).toBe(50);
    expect(load.frontPct).toBe(50);

    // Non-finite z must not leak NaN into hipShoulderSeparationDeg
    const badZFrames = frames.map((f) => ({
      ...f,
      landmarks2D: f.landmarks2D.map((lm, i) => (i === 23 ? { ...lm, z: Number.NaN } : lm)),
    }));
    const rep = evaluateMechanics('hitting', badZFrames, 'R', 'side');
    expect(Number.isFinite(rep.hipShoulderSeparationDeg)).toBe(true);
    expect(rep.hipShoulderSeparationDeg).toBeLessThanOrEqual(180);
  });
});
