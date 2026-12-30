import { describe, expect, it } from 'vitest';
import {
  DECAY_TAIL_MS,
  computeStickVector,
  createAimState,
  stepAimState,
} from '../src/core/aim-math';
import { DEFAULT_AIM_CONFIG, type AimConfig } from '../src/core/types';

function config(overrides: Partial<AimConfig> = {}): AimConfig {
  return { ...DEFAULT_AIM_CONFIG, ...overrides };
}

function linearConfig(overrides: Partial<AimConfig> = {}): AimConfig {
  return config({
    sensitivityX: 1,
    sensitivityY: 1,
    adsMultiplier: 1,
    antiDeadzone: 0,
    adsAntiDeadzone: 0,
    noiseGate: 0,
    responseCurve: 1,
    maxDelta: 1,
    smoothing: 0,
    holdMs: 16,
    ...overrides,
  });
}

describe('computeStickVector', () => {
  it('returns zero for zero movement and non-finite input', () => {
    expect(computeStickVector(0, 0, config(), false)).toEqual({ x: 0, y: 0 });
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

  it('applies the noise gate below its threshold and passes at exactly the threshold', () => {
    const cfg = config({ noiseGate: 0.4 });
    expect(computeStickVector(0.39, 0, cfg, false)).toEqual({ x: 0, y: 0 });
    expect(computeStickVector(0.4, 0, cfg, false)).not.toEqual({ x: 0, y: 0 });
  });

  it('soft-knees tiny inputs instead of jumping to the anti-deadzone floor', () => {
    const cfg = config({
      sensitivityX: 1,
      sensitivityY: 1,
      noiseGate: 0,
      antiDeadzone: 0.24,
      maxDelta: 10,
      responseCurve: 1,
      deadzoneShape: 'circular',
    });
    const micro = computeStickVector(0.05, 0, cfg, false);
    expect(micro.x).toBeGreaterThan(0);
    expect(micro.x).toBeLessThan(0.02);
    expect(micro.x).toBeLessThan(0.24 * 0.05);

    const values = [0.1, 0.4, 0.9, 1.4, 1.8, 2.0, 3.0].map(
      (dx) => computeStickVector(dx, 0, cfg, false).x,
    );
    for (let index = 1; index < values.length; index += 1) {
      expect(values[index]).toBeGreaterThan(values[index - 1]);
    }

    const belowKnee = computeStickVector(1.8, 0, cfg, false).x;
    const aboveKnee = computeStickVector(1.8001, 0, cfg, false).x;
    expect(belowKnee).toBeGreaterThan(0.3);
    expect(belowKnee).toBeLessThan(0.45);
    expect(Math.abs(aboveKnee - belowKnee)).toBeLessThan(0.001);
  });

  it('still crosses the deadzone cleanly and reaches full stick at maxDelta', () => {
    const cfg = config({
      sensitivityX: 1,
      sensitivityY: 1,
      noiseGate: 0,
      antiDeadzone: 0.24,
      maxDelta: 10,
      responseCurve: 1,
    });
    const medium = computeStickVector(5, 0, cfg, false);
    expect(medium.x).toBeCloseTo(0.24 + 0.76 * 0.5, 10);
    const full = computeStickVector(10, 0, cfg, false);
    expect(full.x).toBeCloseTo(1, 10);
    const beyond = computeStickVector(999, 0, cfg, false);
    expect(beyond.x).toBe(1);
  });

  it('boosts turning speed while aiming down sights (ADS Boost above 1.0x up to 2.5x)', () => {
    const base = linearConfig({ maxDelta: 10, adsMultiplier: 1.5 });
    const hip = computeStickVector(2, 0, base, false);
    const boosted = computeStickVector(2, 0, base, true);
    expect(boosted.x).toBeGreaterThan(hip.x);
    expect(boosted.x).toBeCloseTo(hip.x * 1.5, 10);

    const capped = linearConfig({ maxDelta: 100, adsMultiplier: 9 });
    const minCapped = linearConfig({ maxDelta: 100, adsMultiplier: 0 });
    const maxOut = computeStickVector(80, 0, capped, true);
    const minOut = computeStickVector(80, 0, minCapped, true);
    expect(maxOut.x).toBe(1);
    expect(minOut.x).toBeCloseTo(0.2, 10);
    expect(maxOut.x).toBeGreaterThan(minOut.x);
  });

  it('supports a slower ADS multiplier and an optional ADS anti-deadzone', () => {
    const slow = linearConfig({ maxDelta: 10, adsMultiplier: 0.5 });
    expect(computeStickVector(4, 0, slow, true).x).toBeCloseTo(
      computeStickVector(4, 0, slow, false).x * 0.5,
      10,
    );

    const cfg = linearConfig({
      maxDelta: 10,
      antiDeadzone: 0.1,
      adsAntiDeadzone: 0.4,
    });
    const hip = computeStickVector(5, 0, cfg, false);
    const ads = computeStickVector(5, 0, cfg, true);
    expect(hip.x).toBeCloseTo(0.1 + 0.9 * 0.5, 10);
    expect(ads.x).toBeCloseTo(0.4 + 0.6 * 0.5, 10);
    expect(ads.x).toBeGreaterThan(hip.x);

    const fallback = linearConfig({
      maxDelta: 10,
      antiDeadzone: 0.3,
      adsAntiDeadzone: undefined,
    });
    expect(computeStickVector(5, 0, fallback, true).x).toBeCloseTo(
      0.3 + 0.7 * 0.5,
      10,
    );
  });

  it('switches between circular and axial deadzone shapes', () => {
    const circular = linearConfig({
      maxDelta: 10,
      antiDeadzone: 0.2,
      deadzoneShape: 'circular',
    });
    const axial = linearConfig({
      maxDelta: 10,
      antiDeadzone: 0.2,
      deadzoneShape: 'axial',
    });
    const c = computeStickVector(5, 5, circular, false);
    const a = computeStickVector(5, 5, axial, false);
    expect(c.x).toBeCloseTo(c.y, 12);
    expect(a.x).toBeCloseTo(a.y, 12);
    expect(a.x).toBeGreaterThan(c.x);
    expect(Math.hypot(a.x, a.y)).toBeGreaterThan(Math.hypot(c.x, c.y));

    expect(computeStickVector(5, 0, axial, false).x).toBeCloseTo(0.6, 10);
    expect(computeStickVector(0, 5, axial, false).y).toBeCloseTo(0.6, 10);
    const negativeAxial = computeStickVector(0, -5, axial, false);
    expect(negativeAxial.x).toBe(0);
    expect(negativeAxial.y).toBeCloseTo(-0.6, 10);
    expect(Object.is(negativeAxial.x, -0)).toBe(false);

    const diagonal = computeStickVector(10, 10, circular, false);
    expect(diagonal.x).toBeCloseTo(Math.SQRT1_2, 10);
    expect(diagonal.y).toBeCloseTo(Math.SQRT1_2, 10);
  });

  it('softens micro-aim when responseCurve is above 1', () => {
    const soft = linearConfig({ responseCurve: 1.25, maxDelta: 10 });
    const linear = linearConfig({ responseCurve: 1, maxDelta: 10 });
    const smallSoft = computeStickVector(3, 0, soft, false);
    const smallLinear = computeStickVector(3, 0, linear, false);
    expect(smallSoft.x).toBeLessThan(smallLinear.x);
  });

  it('clamps extreme deltas to [-1, 1] without negative zero', () => {
    const cfg = linearConfig({ maxDelta: 45 });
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

    const axial = linearConfig({ deadzoneShape: 'axial' });
    const tinyNegative = computeStickVector(-0, 0, axial, false);
    expect(Object.is(tinyNegative.x, -0)).toBe(false);
    expect(Object.is(tinyNegative.y, -0)).toBe(false);
  });

  it('falls back to unit normalization when maxDelta is not positive', () => {
    const out = computeStickVector(100, 0, config({ maxDelta: 0 }), false);
    expect(out.x).toBeGreaterThanOrEqual(0.9);
    expect(out.x).toBeLessThanOrEqual(1);
  });
});

describe('stepAimState', () => {
  it('bypasses the One Euro Filter when smoothing is zero', () => {
    const cfg = linearConfig({ smoothing: 0, maxDelta: 10 });
    const first = stepAimState(createAimState(), 4, 0, 0, cfg, false);
    expect(first.output.x).toBeCloseTo(0.4, 10);
    expect(first.state).toEqual({ x: 0.4, y: 0, idleMs: 0 });
    expect(first.state.filterInitialized).toBeUndefined();
  });

  it('uses a dt-aware One Euro Filter when smoothing is positive', () => {
    const cfg = linearConfig({ smoothing: 0.5, maxDelta: 10, holdMs: 16 });
    const first = stepAimState(createAimState(), 4, 0, 16.67, cfg, false);
    expect(first.output.x).toBeGreaterThan(0);
    expect(first.output.x).toBeLessThan(0.4);
    expect(first.state.filterInitialized).toBe(true);
    expect(first.state.idleMs).toBe(0);

    let state = first.state;
    let previous = first.output.x;
    for (let index = 0; index < 12; index += 1) {
      const next = stepAimState(state, 4, 0, 16.67, cfg, false);
      expect(next.output.x).toBeGreaterThanOrEqual(previous - 1e-9);
      expect(next.output.x).toBeLessThanOrEqual(0.4 + 1e-9);
      previous = next.output.x;
      state = next.state;
    }
    expect(previous).toBeGreaterThan(0.35);
    expect(previous).toBeLessThan(0.4);
  });

  it('opens the filter cutoff on fast flicks more than on slow moves', () => {
    const cfg = linearConfig({ smoothing: 0.5, maxDelta: 10 });
    const slowTarget = 0.5 / 10;
    const fastTarget = 8 / 10;
    const slow = stepAimState(createAimState(), 0.5, 0, 16.67, cfg, false);
    const fast = stepAimState(createAimState(), 8, 0, 16.67, cfg, false);
    expect(slow.output.x / slowTarget).toBeGreaterThan(0);
    expect(slow.output.x / slowTarget).toBeLessThan(1);
    expect(fast.output.x / fastTarget).toBeGreaterThan(
      slow.output.x / slowTarget,
    );
  });

  it('stays deterministic for identical filter inputs', () => {
    const cfg = linearConfig({ smoothing: 0.35, maxDelta: 20 });
    const run = () => {
      let state = createAimState();
      const outputs: number[] = [];
      const deltas = [2, 5, -3, 7, 1, 0, 0, 4];
      const dts = [16.67, 8.33, 16.67, 11, 16.67, 5.5, 5.5, 16.67];
      deltas.forEach((dx, index) => {
        const result = stepAimState(state, dx, 0, dts[index], cfg, false);
        state = result.state;
        outputs.push(result.output.x);
      });
      return outputs;
    };
    expect(run()).toEqual(run());
  });

  it('normalizes deltas to 16.67 ms with a 6..50 ms clamp and avoids 5.5 ms inflation', () => {
    const cfg = linearConfig({ maxDelta: 1, smoothing: 0 });
    const at60Hz = stepAimState(createAimState(), 0.4, 0, 16.67, cfg, false);
    const at120Hz = stepAimState(createAimState(), 0.2, 0, 8.33, cfg, false);
    expect(at60Hz.output.x).toBeCloseTo(0.4, 10);
    expect(at120Hz.output.x).toBeGreaterThan(0);
    expect(Math.abs(at60Hz.output.x - at120Hz.output.x)).toBeLessThan(0.001);

    const zeroDt = stepAimState(createAimState(), 0.4, 0, 0, cfg, false);
    expect(zeroDt.output.x).toBeCloseTo(0.4, 10);
    const negativeDt = stepAimState(createAimState(), 0.4, 0, -10, cfg, false);
    expect(negativeDt.output.x).toBeCloseTo(0.4, 10);

    const edgePoll = stepAimState(createAimState(), 0.2, 0, 5.5, cfg, false);
    expect(edgePoll.output.x).toBeCloseTo(0.2 * (16.67 / 6), 6);
    expect(edgePoll.output.x).toBeLessThan(0.6);

    const belowMin = stepAimState(createAimState(), 0.05, 0, 1, cfg, false);
    const atMin = stepAimState(createAimState(), 0.05, 0, 6, cfg, false);
    expect(belowMin.output.x).toBeCloseTo(atMin.output.x, 10);
    expect(belowMin.output.x).toBeGreaterThan(0);
    const maxDt = stepAimState(createAimState(), 5, 0, 200, cfg, false);
    expect(maxDt.output.x).toBeCloseTo(1, 10);
  });

  it('keeps the filtered stream bounded at 5.5 ms polls without a lag explosion', () => {
    const cfg = linearConfig({ smoothing: 0.2, maxDelta: 1, holdMs: 16 });
    let state = createAimState();
    let output = 0;
    for (let index = 0; index < 3; index += 1) {
      const result = stepAimState(state, 0.2, 0, 5.5, cfg, false);
      state = result.state;
      output = result.output.x;
    }
    expect(output).toBeGreaterThan(0.25);
    expect(output).toBeLessThan(0.6);
    const targetPerEvent = 0.2 * (16.67 / 6);
    expect(output).toBeLessThan(targetPerEvent);
  });

  it('holds the plateau for holdMs then decays linearly over the 10 ms tail', () => {
    expect(DECAY_TAIL_MS).toBe(10);
    const cfg = linearConfig({ holdMs: 32, maxDelta: 1 });
    const first = stepAimState(createAimState(), 0.8, 0, 0, cfg, false);
    expect(first.output.x).toBeCloseTo(0.8, 10);
    expect(first.state.idleMs).toBe(0);

    const gap = stepAimState(first.state, 0, 0, 15, cfg, false);
    expect(gap.output.x).toBeCloseTo(0.8, 10);
    expect(gap.state.idleMs).toBe(15);

    const atHold = stepAimState(first.state, 0, 0, 32, cfg, false);
    expect(atHold.output.x).toBeCloseTo(0.8, 10);
    expect(atHold.state.idleMs).toBe(32);

    const halfTail = stepAimState(first.state, 0, 0, 37, cfg, false);
    expect(halfTail.output.x).toBeCloseTo(0.4, 10);
    expect(halfTail.state.idleMs).toBe(37);

    const quarterTail = stepAimState(first.state, 0, 0, 39.5, cfg, false);
    expect(quarterTail.output.x).toBeCloseTo(0.2, 10);

    const atEnd = stepAimState(first.state, 0, 0, 42, cfg, false);
    expect(atEnd.output).toEqual({ x: 0, y: 0 });
    expect(atEnd.state).toEqual({ x: 0, y: 0, idleMs: 0 });
    expect(Object.is(atEnd.output.x, -0)).toBe(false);
    expect(Object.is(atEnd.output.y, -0)).toBe(false);

    const overshoot = stepAimState(first.state, 0, 0, 100, cfg, false);
    expect(overshoot.output).toEqual({ x: 0, y: 0 });
    expect(overshoot.state).toEqual({ x: 0, y: 0, idleMs: 0 });

    const continued = stepAimState(halfTail.state, 0, 0, 8, cfg, false);
    expect(continued.output).toEqual({ x: 0, y: 0 });
    expect(continued.state).toEqual({ x: 0, y: 0, idleMs: 0 });
  });

  it('returns zero immediately when holdMs is zero and no new movement arrives', () => {
    const cfg = linearConfig({ holdMs: 0 });
    const moved = stepAimState(createAimState(), 1, 0, 0, cfg, false);
    expect(moved.output.x).toBeCloseTo(1, 10);

    const next = stepAimState(moved.state, 0, 0, 16, cfg, false);
    expect(next.output).toEqual({ x: 0, y: 0 });
    expect(next.state).toEqual({ x: 0, y: 0, idleMs: 0 });
  });

  it('holds the filtered plateau value and decays it cleanly', () => {
    const cfg = linearConfig({ smoothing: 0.4, maxDelta: 10, holdMs: 16 });
    const first = stepAimState(createAimState(), 4, 0, 16.67, cfg, false);
    const held = first.output.x;
    expect(held).toBeGreaterThan(0);
    expect(held).toBeLessThan(0.4);

    const plateau = stepAimState(first.state, 0, 0, 16, cfg, false);
    expect(plateau.output.x).toBeCloseTo(held, 10);
    const tail = stepAimState(first.state, 0, 0, 21, cfg, false);
    expect(tail.output.x).toBeCloseTo(held * 0.5, 10);
    const end = stepAimState(first.state, 0, 0, 26, cfg, false);
    expect(end.output).toEqual({ x: 0, y: 0 });
  });

  it('falls through to the idle plateau/tail for noise-gated movement without resetting idle time', () => {
    const cfg = linearConfig({ noiseGate: 0.5, holdMs: 32, maxDelta: 1 });
    const first = stepAimState(createAimState(), 1, 0, 0, cfg, false);
    expect(first.output.x).toBeCloseTo(1, 10);

    const idle30 = stepAimState(first.state, 0, 0, 30, cfg, false);
    expect(idle30.output.x).toBeCloseTo(1, 10);
    expect(idle30.state.idleMs).toBe(30);

    const noisy = stepAimState(idle30.state, 0.1, 0, 10, cfg, false);
    expect(noisy.output.x).toBeCloseTo(0.2, 10);
    expect(noisy.state.idleMs).toBe(40);
  });

  it('sanitizes non-finite dx, dy, and dtMs safely', () => {
    const cfg = linearConfig({ holdMs: 32, maxDelta: 1 });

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

  it('defaults holdMs to 16 ms for legacy configs and never mutates input state', () => {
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

    const plateau = stepAimState(first.state, 0, 0, 16, cfg, false);
    expect(plateau.output.x).toBeCloseTo(0.8, 10);
    expect(plateau.state.idleMs).toBe(16);

    const tail = stepAimState(plateau.state, 0, 0, 5, cfg, false);
    expect(tail.output.x).toBeCloseTo(0.4, 10);
    expect(tail.state.idleMs).toBe(21);

    const end = stepAimState(tail.state, 0, 0, 5, cfg, false);
    expect(end.output).toEqual({ x: 0, y: 0 });
    expect(end.state).toEqual({ x: 0, y: 0, idleMs: 0 });
    expect(first.state).toEqual({ x: 0.8, y: 0, idleMs: 0 });
  });
});
