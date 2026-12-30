import { describe, expect, it } from 'vitest';
import {
  VirtualGamepadState,
  XBOX_BUTTON_INDEX,
  sanitizePointerLockOptions,
} from '../src/core/gamepad-bridge';
import { DEFAULT_AIM_CONFIG, type AimConfig } from '../src/core/types';

function config(overrides: Partial<AimConfig> = {}): AimConfig {
  return { ...DEFAULT_AIM_CONFIG, ...overrides };
}

describe('XBOX_BUTTON_INDEX', () => {
  it('follows the W3C Standard Gamepad layout', () => {
    expect(XBOX_BUTTON_INDEX).toEqual({
      A: 0,
      B: 1,
      X: 2,
      Y: 3,
      LB: 4,
      RB: 5,
      LT: 6,
      RT: 7,
      View: 8,
      Menu: 9,
      LS: 10,
      RS: 11,
      DpadUp: 12,
      DpadDown: 13,
      DpadLeft: 14,
      DpadRight: 15,
    });
  });
});

describe('sanitizePointerLockOptions', () => {
  it('strips unadjustedMovement when the compatibility fix is enabled', () => {
    const result = sanitizePointerLockOptions(
      { unadjustedMovement: true },
      true,
    );
    expect(result).toEqual({});
    expect(result).not.toHaveProperty('unadjustedMovement');

    expect(sanitizePointerLockOptions({ unadjustedMovement: false }, true)).toEqual(
      {},
    );
  });

  it('preserves options and undefined when the fix is disabled', () => {
    const options = { unadjustedMovement: true };
    expect(sanitizePointerLockOptions(options, false)).toBe(options);
    expect(sanitizePointerLockOptions(undefined, true)).toBeUndefined();
    expect(sanitizePointerLockOptions(undefined, false)).toBeUndefined();

    const other = {};
    expect(sanitizePointerLockOptions(other, true)).toBe(other);
  });
});

describe('VirtualGamepadState mouse aiming', () => {
  it('accumulates mouse deltas into axes[2]/axes[3] and clears on read', () => {
    const state = new VirtualGamepadState(
      config({ noiseGate: 0.1, antiDeadzone: 0.1, maxDelta: 45 }),
    );

    state.addMouseDelta(10, 0);
    const first = state.readFrame();
    expect(first.axes[2]).toBeGreaterThan(0);
    expect(first.axes[3]).toBe(0);

    const second = state.readFrame();
    expect(second.axes[2]).toBe(0);
    expect(second.axes[3]).toBe(0);

    state.addMouseDelta(5, 0);
    expect(state.readFrame().axes[2]).toBeGreaterThan(0);
  });

  it('ignores non-finite mouse deltas', () => {
    const state = new VirtualGamepadState(config({ noiseGate: 0 }));
    state.addMouseDelta(Number.NaN, Number.POSITIVE_INFINITY);
    expect(state.readFrame().axes[2]).toBe(0);
    expect(state.readFrame().axes[3]).toBe(0);

    state.addMouseDelta(0, 5);
    const frame = state.readFrame();
    expect(Number.isFinite(frame.axes[3])).toBe(true);
    expect(frame.axes[3]).toBeGreaterThan(0);
  });

  it('applies the ADS multiplier while LT is held', () => {
    const cfg = config({
      noiseGate: 0.4,
      antiDeadzone: 0.12,
      adsMultiplier: 0.6,
      maxDelta: 45,
    });

    const hip = new VirtualGamepadState(cfg);
    hip.addMouseDelta(20, 0);
    const hipX = hip.readFrame().axes[2];

    const ads = new VirtualGamepadState(cfg);
    ads.setMouseButton(2, true);
    expect(ads.isAds).toBe(true);
    ads.addMouseDelta(20, 0);
    const adsFrame = ads.readFrame();
    expect(adsFrame.isAds).toBe(true);
    expect(adsFrame.axes[2]).toBeGreaterThan(0);
    expect(adsFrame.axes[2]).toBeLessThan(hipX);
  });
});

describe('VirtualGamepadState controls', () => {
  it('normalizes diagonal WASD movement on the left stick', () => {
    const state = new VirtualGamepadState(config());

    state.setKeyState('KeyD', true);
    state.setKeyState('KeyW', true);
    const diagonal = state.readFrame();
    expect(diagonal.axes[0]).toBeCloseTo(Math.SQRT1_2, 12);
    expect(diagonal.axes[1]).toBeCloseTo(-Math.SQRT1_2, 12);

    state.setKeyState('KeyW', false);
    const right = state.readFrame();
    expect(right.axes[0]).toBe(1);
    expect(right.axes[1]).toBe(0);

    state.setKeyState('KeyA', true);
    const cancelled = state.readFrame();
    expect(cancelled.axes[0]).toBe(0);
    expect(cancelled.axes[1]).toBe(0);

    state.reset();
    state.setKeyState('KeyS', true);
    const down = state.readFrame();
    expect(down.axes[0]).toBe(0);
    expect(down.axes[1]).toBe(1);
  });

  it('tracks Xbox buttons 0..16 from bindings and mouse buttons', () => {
    const state = new VirtualGamepadState(config());
    expect(state.buttons).toHaveLength(17);

    state.setKeyState('KeyR', true);
    state.setKeyState('Space', true);
    expect(state.buttons[XBOX_BUTTON_INDEX.X]).toBe(true);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(true);
    expect(state.buttons[16]).toBe(false);

    state.setMouseButton(0, true);
    expect(state.buttons[XBOX_BUTTON_INDEX.RT]).toBe(true);

    state.setMouseButton(2, true);
    expect(state.buttons[XBOX_BUTTON_INDEX.LT]).toBe(true);
    expect(state.isAds).toBe(true);

    state.setKeyState('KeyR', false);
    state.setKeyState('Space', false);
    state.setMouseButton(0, false);
    state.setMouseButton(2, false);
    expect(state.buttons.every((pressed) => pressed === false)).toBe(true);
    expect(state.isAds).toBe(false);
    expect(state.readFrame().buttons.every((pressed) => !pressed)).toBe(true);
  });

  it('reacts to updated bindings while keys are held', () => {
    const state = new VirtualGamepadState(config());
    state.setKeyState('KeyZ', true);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);

    state.setBindings([
      { button: 'A', keyCode: 'KeyZ', label: 'Z', x: 50, y: 50 },
    ]);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(true);

    state.setBindings([
      { button: 'B', keyCode: 'KeyZ', label: 'Z', x: 50, y: 50 },
    ]);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);
    expect(state.buttons[XBOX_BUTTON_INDEX.B]).toBe(true);
  });
});
