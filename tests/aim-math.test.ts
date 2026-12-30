import { describe, expect, it } from 'vitest';
import {
  computeStickVector,
  createAimState,
  stepAimState,
} from '../src/core/aim-math';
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

describe('stepAimState', () => {
  const baseConfig = (overrides: Partial<AimConfig> = {}): AimConfig =>
    config({
      noiseGate: 0,
      antiDeadzone: 0,
      responseCurve: 1,
      maxDelta: 1,
      sensitivityX: 1,
      sensitivityY: 1,
      smoothing: 0,
      holdMs: 32,
      ...overrides,
    });

  it('plateau-holds 100% of the held output across a 15 ms zero-delta gap with holdMs 32', () => {
    const cfg = baseConfig({ holdMs: 32 });
    const first = stepAimState(createAimState(), 0.8, 0, 0, cfg, false);
    expect(first.output.x).toBeCloseTo(0.8, 10);
    expect(first.state.idleMs).toBe(0);

    const gap = stepAimState(first.state, 0, 0, 15, cfg, false);
    expect(gap.output.x).toBeCloseTo(0.8, 10);
    expect(gap.output.y).toBe(0);
    expect(gap.state.idleMs).toBe(15);

    const gap2 = stepAimState(gap.state, 0, 0, 15, cfg, false);
    expect(gap2.output.x).toBeCloseTo(0.8, 10);
    expect(gap2.state.idleMs).toBe(30);

    const atHold = stepAimState(gap2.state, 0, 0, 2, cfg, false);
    expect(atHold.output.x).toBeCloseTo(0.8, 10);
    expect(atHold.state.idleMs).toBe(32);
  });

  it('decays linearly over the 16 ms tail after holdMs and zeroes at holdMs + 16', () => {
    const cfg = baseConfig({ holdMs: 32 });
    const first = stepAimState(createAimState(), 0.8, 0, 0, cfg, false);
    expect(first.output.x).toBeCloseTo(0.8, 10);

    const halfTail = stepAimState(first.state, 0, 0, 40, cfg, false);
    expect(halfTail.output.x).toBeCloseTo(0.4, 10);
    expect(halfTail.state.idleMs).toBe(40);

    const quarterTail = stepAimState(first.state, 0, 0, 44, cfg, false);
    expect(quarterTail.output.x).toBeCloseTo(0.2, 10);

    const atEnd = stepAimState(first.state, 0, 0, 48, cfg, false);
    expect(atEnd.output).toEqual({ x: 0, y: 0 });
    expect(atEnd.state).toEqual({ x: 0, y: 0, idleMs: 0 });
    expect(Object.is(atEnd.output.x, -0)).toBe(false);
    expect(Object.is(atEnd.output.y, -0)).toBe(false);

    const continued = stepAimState(halfTail.state, 0, 0, 8, cfg, false);
    expect(continued.output).toEqual({ x: 0, y: 0 });
    expect(continued.state).toEqual({ x: 0, y: 0, idleMs: 0 });

    const overshoot = stepAimState(first.state, 0, 0, 100, cfg, false);
    expect(overshoot.output).toEqual({ x: 0, y: 0 });
    expect(overshoot.state).toEqual({ x: 0, y: 0, idleMs: 0 });
  });

  it('returns zero immediately when holdMs is zero and no new movement arrives', () => {
    const cfg = baseConfig({ holdMs: 0 });
    const moved = stepAimState(createAimState(), 1, 0, 0, cfg, false);
    expect(moved.output.x).toBeCloseTo(1, 10);

    const next = stepAimState(moved.state, 0, 0, 16, cfg, false);
    expect(next.output).toEqual({ x: 0, y: 0 });
    expect(next.state).toEqual({ x: 0, y: 0, idleMs: 0 });
  });

  it('blends successive non-zero inputs with EMA smoothing and stays immediate at zero', () => {
    const smooth = baseConfig({ smoothing: 0.5, holdMs: 32 });
    const immediate = baseConfig({ smoothing: 0, holdMs: 32 });

    const rawFirst = stepAimState(createAimState(), 0.4, 0, 0, immediate, false);
    expect(rawFirst.output.x).toBeCloseTo(0.4, 10);

    const first = stepAimState(createAimState(), 0.4, 0, 0, smooth, false);
    expect(first.output.x).toBeCloseTo(0.4 * (1 - 0.5), 10);

    const second = stepAimState(first.state, 1, 0, 0, smooth, false);
    expect(second.output.x).toBeCloseTo(0.6, 10);
    expect(second.output.x).toBeGreaterThan(first.output.x);
    expect(second.output.x).toBeLessThan(1);

    const immediateSecond = stepAimState(
      createAimState(),
      1,
      0,
      0,
      immediate,
      false,
    );
    expect(immediateSecond.output.x).toBeCloseTo(1, 10);
  });

  it('normalizes deltas to the 16.67 ms reference frame and uses scale 1 for dtMs <= 0', () => {
    const cfg = baseConfig({ maxDelta: 1 });
    const at60Hz = stepAimState(createAimState(), 0.4, 0, 16.67, cfg, false);
    const at120Hz = stepAimState(createAimState(), 0.2, 0, 8.33, cfg, false);
    expect(at60Hz.output.x).toBeCloseTo(0.4, 10);
    expect(at120Hz.output.x).toBeGreaterThan(0);
    expect(Math.abs(at60Hz.output.x - at120Hz.output.x)).toBeLessThan(0.001);

    const zeroDt = stepAimState(createAimState(), 0.4, 0, 0, cfg, false);
    expect(zeroDt.output.x).toBeCloseTo(0.4, 10);
    const negativeDt = stepAimState(createAimState(), 0.4, 0, -10, cfg, false);
    expect(negativeDt.output.x).toBeCloseTo(0.4, 10);

    const minDt = stepAimState(createAimState(), 0.05, 0, 1, cfg, false);
    expect(minDt.output.x).toBeCloseTo(0.05 * (16.67 / 4), 6);
    const maxDt = stepAimState(createAimState(), 5, 0, 200, cfg, false);
    expect(maxDt.output.x).toBeCloseTo(1, 10);
  });

  it('falls through to the idle plateau/tail for noise-gated movement without resetting idle time', () => {
    const cfg = baseConfig({ noiseGate: 0.5, holdMs: 32 });
    const first = stepAimState(createAimState(), 1, 0, 0, cfg, false);
    expect(first.output.x).toBeCloseTo(1, 10);

    const idle30 = stepAimState(first.state, 0, 0, 30, cfg, false);
    expect(idle30.output.x).toBeCloseTo(1, 10);
    expect(idle30.state.idleMs).toBe(30);

    const noisy = stepAimState(idle30.state, 0.1, 0, 10, cfg, false);
    expect(noisy.output.x).toBeCloseTo(0.5, 10);
    expect(noisy.state.idleMs).toBe(40);
  });

  it('sanitizes non-finite dx, dy, and dtMs safely', () => {
    const cfg = baseConfig({ holdMs: 32 });

    const badInput = stepAimState(
      createAimState(),
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NaN,
      cfg,
      false,
    );
    expect(badInput.output).toEqual({ x: 0, y: 0 });
    expect(badInput.state).toEqual({ x: 0, y: 0, idleMs: 0 });

    const moved = stepAimState(createAimState(), 0.8, 0, 0, cfg, false);
    const badDt = stepAimState(moved.state, 0, 0, Number.NaN, cfg, false);
    expect(Number.isFinite(badDt.output.x)).toBe(true);
    expect(badDt.output.x).toBeCloseTo(0.8, 10);
    expect(badDt.state.idleMs).toBe(0);

    const negativeDt = stepAimState(moved.state, 0, 0, -25, cfg, false);
    expect(Number.isFinite(negativeDt.output.x)).toBe(true);
    expect(negativeDt.output.x).toBeCloseTo(0.8, 10);
    expect(negativeDt.state.idleMs).toBe(0);

    const badDeltaWhileHeld = stepAimState(
      moved.state,
      Number.NaN,
      Number.NEGATIVE_INFINITY,
      8,
      cfg,
      false,
    );
    expect(Number.isFinite(badDeltaWhileHeld.output.x)).toBe(true);
    expect(badDeltaWhileHeld.output.x).toBeCloseTo(0.8, 10);
    expect(badDeltaWhileHeld.state.idleMs).toBe(8);
  });

  it('supports legacy configs with default holdMs 32 and never mutates input state', () => {
    const cfg: AimConfig = {
      sensitivityX: 1,
      sensitivityY: 1,
      adsMultiplier: 0.6,
      antiDeadzone: 0,
      noiseGate: 0,
      responseCurve: 1,
      maxDelta: 1,
      disableUnadjustedMovement: true,
    };
    const initial = createAimState();
    const first = stepAimState(initial, 0.8, 0, 0, cfg, false);
    expect(initial).toEqual({ x: 0, y: 0, idleMs: 0 });
    expect(first.state).toEqual({ x: 0.8, y: 0, idleMs: 0 });
    expect(first.output.x).toBeCloseTo(0.8, 10);

    const plateau = stepAimState(first.state, 0, 0, 32, cfg, false);
    expect(plateau.output.x).toBeCloseTo(0.8, 10);
    expect(plateau.state.idleMs).toBe(32);

    const tail = stepAimState(plateau.state, 0, 0, 8, cfg, false);
    expect(tail.output.x).toBeCloseTo(0.4, 10);
    expect(tail.state.idleMs).toBe(40);

    const end = stepAimState(tail.state, 0, 0, 8, cfg, false);
    expect(end.output).toEqual({ x: 0, y: 0 });
    expect(end.state).toEqual({ x: 0, y: 0, idleMs: 0 });
    expect(first.state).toEqual({ x: 0.8, y: 0, idleMs: 0 });
  });
});
