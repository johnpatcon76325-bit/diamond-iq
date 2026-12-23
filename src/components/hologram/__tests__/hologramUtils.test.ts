import { describe, expect, it } from 'vitest';
import {
  computeAthleteProportions,
  landmarksToHologramPose,
  POWER_TIER_COLORS,
  sampleKineticPathPoints,
  scoreToGradientRgb,
} from '../hologramUtils';
import { generatePoseSequence } from '../../../data/sampleData';

describe('Hologram Retargeting & Power-Loss Visual Mapping', () => {
  it('maps four power tiers to exact diagnostic colors', () => {
    expect(POWER_TIER_COLORS.green.hex).toBe('#22C55E');
    expect(POWER_TIER_COLORS.yellow.hex).toBe('#EAB308');
    expect(POWER_TIER_COLORS.orange.hex).toBe('#F97316');
    expect(POWER_TIER_COLORS.red.hex).toBe('#EF4444');
  });

  it('normalizes 33 pose landmarks into centered upright 3D hologram coordinates', () => {
    const frames = generatePoseSequence('hitting', 'R', { faultLevel: 'pro' });
    const pose = landmarksToHologramPose(frames[18], 'hitting', 'R');

    expect(pose.joints.length).toBe(33);
    const head = pose.joints[0];
    const leftAnkle = pose.joints[27];
    const rightAnkle = pose.joints[28];
    const minFootY = Math.min(leftAnkle.y, rightAnkle.y);
    expect(minFootY).toBeGreaterThanOrEqual(-0.05);
    expect(minFootY).toBeLessThanOrEqual(0.25);
    expect(head.y).toBeGreaterThan(1.2);
    expect(pose.batSegment).toBeDefined();
    expect(Number.isFinite(pose.batSegment!.tip.x)).toBe(true);
  });

  it('derives individual athlete body proportions and internal kinetic chain spline from real pose', () => {
    const frames = generatePoseSequence('pitching', 'R', { faultLevel: 'pro' });
    const pose = landmarksToHologramPose(frames[18], 'pitching', 'R');
    const props = computeAthleteProportions(pose, 195);
    expect(props.shoulderRadius).toBeGreaterThan(0.12);
    expect(props.hipRadius).toBeGreaterThan(0.09);
    expect(props.limbThicknessScale).toBeGreaterThan(0.8);

    const path = sampleKineticPathPoints(pose, 'R');
    expect(path.primarySpine.length).toBeGreaterThanOrEqual(8);
    expect(path.secondaryBranches.length).toBeGreaterThanOrEqual(2);
  });

  it('handles empty or partial pose frames with a finite athletic fallback', () => {
    const fallback = landmarksToHologramPose(undefined, 'pitching', 'R');
    expect(fallback.joints.length).toBe(33);
    expect(fallback.joints.every((j) => Number.isFinite(j.x) && Number.isFinite(j.y) && Number.isFinite(j.z))).toBe(true);
  });

  it('uses metric 3D worldLandmarks without 16:9 horizontal squashing on real video frames', () => {
    // Simulate a real 16:9 widescreen MediaPipe frame where 2D x is squashed but 3D worldLandmarks are true meters
    const lms2D = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, z: 0, visibility: 0.95 }));
    const lms3D = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.95 }));
    lms3D[0] = { x: 0, y: -0.78, z: 0, visibility: 0.95 };
    lms3D[11] = { x: 0.2, y: -0.52, z: 0, visibility: 0.95 };
    lms3D[12] = { x: -0.2, y: -0.52, z: 0, visibility: 0.95 };
    lms3D[23] = { x: 0.12, y: 0.0, z: 0, visibility: 0.95 };
    lms3D[24] = { x: -0.12, y: 0.0, z: 0, visibility: 0.95 };
    lms3D[27] = { x: 0.22, y: 0.84, z: 0, visibility: 0.95 };
    lms3D[28] = { x: -0.22, y: 0.84, z: 0, visibility: 0.95 };

    const pose = landmarksToHologramPose(
      { timeSec: 0.5, landmarks2D: lms2D, landmarks3D: lms3D, videoAspect: 16 / 9 },
      'hitting',
      'R'
    );
    const shWidth = Math.abs(pose.joints[11].x - pose.joints[12].x);
    expect(shWidth).toBeGreaterThan(0.32);
    expect(shWidth).toBeLessThan(0.55);
    expect(pose.joints[0].y).toBeGreaterThan(1.5);
  });

  it('produces a smooth continuous Red -> Orange -> Yellow -> Green gradient', () => {
    const red = scoreToGradientRgb(28);
    const orange = scoreToGradientRgb(52);
    const yellow = scoreToGradientRgb(74);
    const green = scoreToGradientRgb(95);

    expect(red[0]).toBeGreaterThan(200);
    expect(red[1]).toBeLessThan(80);
    expect(orange[0]).toBeGreaterThan(220);
    expect(orange[1]).toBeGreaterThan(95);
    expect(yellow[0]).toBeGreaterThan(200);
    expect(yellow[1]).toBeGreaterThan(180);
    expect(green[1]).toBeGreaterThan(200);
    expect(green[0]).toBeLessThan(60);
  });
});
