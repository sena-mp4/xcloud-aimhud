import { describe, expect, it } from 'vitest';
import { computeStickVector } from '../src/core/aim-math';
import { DEFAULT_AIM_CONFIG, type AimConfig } from '../src/core/types';

function config(overrides: Partial<AimConfig> = {}): AimConfig {
  return { ...DEFAULT_AIM_CONFIG, ...overrides };
}

describe('computeStickVector', () => {
  it('returns zero for zero movement', () => {
    expect(computeStickVector(0, 0, config(), false)).toEqual({ x: 0, y: 0 });
  });

  it('returns zero for non-finite input', () => {
    const cfg = config({ noiseGate: 0 });
    expect(computeStickVector(Number.NaN, 5, cfg, false)).toEqual({ x: 0, y: 0 });
    expect(computeStickVector(5, Number.POSITIVE_INFINITY, cfg, false)).toEqual({
      x: 0,
      y: 0,
    });
    expect(computeStickVector(Number.NEGATIVE_INFINITY, 5, cfg, true)).toEqual({
      x: 0,
      y: 0,
    });
  });

  it('applies the noise gate at and below its threshold', () => {
    const cfg = config({ noiseGate: 0.4 });
    expect(computeStickVector(0.39, 0, cfg, false)).toEqual({ x: 0, y: 0 });
    expect(computeStickVector(0.4, 0, cfg, false)).not.toEqual({ x: 0, y: 0 });
  });

  it('jumps to the anti-deadzone floor just above the noise gate', () => {
    const cfg = config({
      noiseGate: 0.4,
      antiDeadzone: 0.12,
      maxDelta: 45,
      responseCurve: 1.25,
    });
    const out = computeStickVector(0.41, 0, cfg, false);
    expect(out.x).toBeGreaterThan(0.12);
    expect(out.x).toBeLessThan(0.13);
    expect(out.y).toBe(0);
  });

  it('returns zero safely when sensitivity or ADS multiplier is zero', () => {
    const zeroSens = config({ sensitivityX: 0, sensitivityY: 0 });
    expect(computeStickVector(10, -10, zeroSens, false)).toEqual({ x: 0, y: 0 });

    const zeroAds = config({ adsMultiplier: 0 });
    expect(computeStickVector(10, -10, zeroAds, true)).toEqual({ x: 0, y: 0 });
  });

  it('normalizes diagonal direction to 45 degrees', () => {
    const out = computeStickVector(12, 12, config(), false);
    expect(out.x).toBeGreaterThan(0);
    expect(out.x).toBeCloseTo(out.y, 12);
    expect(Math.hypot(out.x, out.y)).toBeLessThanOrEqual(1);
  });

  it('scales output down when aiming down sights', () => {
    const cfg = config({ adsMultiplier: 0.6 });
    const hip = computeStickVector(20, 0, cfg, false);
    const ads = computeStickVector(20, 0, cfg, true);
    expect(ads.x).toBeGreaterThan(0);
    expect(ads.x).toBeLessThan(hip.x);
    expect(ads.y).toBe(0);
  });

  it('softens micro-aim when responseCurve is above 1', () => {
    const soft = config({ responseCurve: 1.25 });
    const linear = config({ responseCurve: 1 });
    const smallSoft = computeStickVector(3, 0, soft, false);
    const smallLinear = computeStickVector(3, 0, linear, false);
    expect(smallSoft.x).toBeLessThan(smallLinear.x);
  });

  it('clamps extreme deltas to [-1, 1]', () => {
    const cfg = config({ maxDelta: 45 });
    const positive = computeStickVector(1e9, 1e9, cfg, false);
    expect(positive.x).toBeLessThanOrEqual(1);
    expect(positive.y).toBeLessThanOrEqual(1);
    expect(positive.x).toBeGreaterThan(0);

    const negative = computeStickVector(-1e9, 1e9, cfg, false);
    expect(negative.x).toBeGreaterThanOrEqual(-1);
    expect(negative.y).toBeLessThanOrEqual(1);
    expect(negative.x).toBeCloseTo(-Math.SQRT1_2, 10);
    expect(negative.y).toBeCloseTo(Math.SQRT1_2, 10);

    const straight = computeStickVector(-1e9, 0, cfg, false);
    expect(straight.x).toBe(-1);
    expect(straight.y).toBe(0);
  });

  it('falls back to unit normalization when maxDelta is not positive', () => {
    const out = computeStickVector(100, 0, config({ maxDelta: 0 }), false);
    expect(out.x).toBeGreaterThanOrEqual(0.9);
    expect(out.x).toBeLessThanOrEqual(1);
  });
});
