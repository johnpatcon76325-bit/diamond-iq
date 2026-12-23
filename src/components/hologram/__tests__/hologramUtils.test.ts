import { describe, expect, it } from 'vitest';
import { landmarksToHologramPose, POWER_TIER_COLORS } from '../hologramUtils';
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
    // Feet rest near y = 0, head sits well above pelvis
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

  it('handles empty or partial pose frames with a finite athletic fallback', () => {
    const fallback = landmarksToHologramPose(undefined, 'pitching', 'R');
    expect(fallback.joints.length).toBe(33);
    expect(fallback.joints.every((j) => Number.isFinite(j.x) && Number.isFinite(j.y) && Number.isFinite(j.z))).toBe(true);
  });
});
