import { describe, expect, it } from 'vitest';
import {
  VirtualGamepadState,
  XBOX_BUTTON_INDEX,
  createGamepadBridge,
  sanitizePointerLockOptions,
} from '../src/core/gamepad-bridge';
import { createFpsWasdPreset } from '../src/core/profile-store';
import {
  DEFAULT_AIM_CONFIG,
  type AimConfig,
  type AimTelemetry,
  type EngineMode,
  type MoveBindings,
} from '../src/core/types';

function config(overrides: Partial<AimConfig> = {}): AimConfig {
  return { ...DEFAULT_AIM_CONFIG, ...overrides };
}

const blankMove: MoveBindings = { up: '', down: '', left: '', right: '' };
const wasdMove: MoveBindings = {
  up: 'KeyW',
  down: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
};
const fpsBindings = createFpsWasdPreset().badges;

function linearAimConfig(
  overrides: Partial<AimConfig> = {},
): AimConfig {
  return config({
    noiseGate: 0,
    antiDeadzone: 0,
    responseCurve: 1,
    maxDelta: 1,
    sensitivityX: 1,
    sensitivityY: 1,
    smoothing: 0,
    holdMs: 0,
    ...overrides,
  });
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
  it('consumes mouse deltas into axes[2]/axes[3] and clears them on read', () => {
    const state = new VirtualGamepadState(linearAimConfig(), fpsBindings, wasdMove);

    state.addMouseDelta(0.8, 0);
    const first = state.readFrame(1000);
    expect(first.axes[2]).toBeCloseTo(0.8, 10);
    expect(first.axes[3]).toBe(0);

    const second = state.readFrame(1016);
    expect(second.axes[2]).toBe(0);
    expect(second.axes[3]).toBe(0);

    state.addMouseDelta(0.4, 0);
    expect(state.readFrame(1032).axes[2]).toBeCloseTo(0.4, 10);
  });

  it('holds and decays the right stick across zero-delta reads until holdMs expires', () => {
    const cfg = linearAimConfig({ holdMs: 24 });
    const state = new VirtualGamepadState(cfg, fpsBindings, wasdMove);

    state.addMouseDelta(0.8, 0);
    const first = state.readFrame(1000);
    expect(first.axes[2]).toBeCloseTo(0.8, 10);

    const at8 = state.readFrame(1008);
    expect(at8.axes[2]).toBeGreaterThan(0);
    expect(at8.axes[2]).toBeLessThan(first.axes[2]);
    expect(at8.axes[2]).toBeCloseTo(0.8 * (16 / 24), 10);

    const at16 = state.readFrame(1016);
    expect(at16.axes[2]).toBeCloseTo(0.8 * (8 / 24), 10);

    const at24 = state.readFrame(1024);
    expect(at24.axes[2]).toBe(0);
    expect(at24.axes[3]).toBe(0);
  });

  it('resets temporal aim state on clear and reset so resumed reads do not spike', () => {
    const cfg = linearAimConfig({ holdMs: 24 });
    const state = new VirtualGamepadState(cfg, fpsBindings, wasdMove);

    state.addMouseDelta(0.8, 0);
    expect(state.readFrame(1000).axes[2]).toBeCloseTo(0.8, 10);

    state.clearMouseDelta();
    expect(state.readFrame(50000).axes[2]).toBe(0);

    state.addMouseDelta(0.8, 0);
    expect(state.readFrame(999999).axes[2]).toBeCloseTo(0.8, 10);

    state.reset();
    const zeroWithoutInput = state.readFrame(2000000);
    expect(zeroWithoutInput.axes[2]).toBe(0);
    expect(zeroWithoutInput.axes[3]).toBe(0);

    state.addMouseDelta(0.8, 0);
    expect(state.readFrame(3000000).axes[2]).toBeCloseTo(0.8, 10);
  });

  it('ignores non-finite mouse deltas', () => {
    const state = new VirtualGamepadState(linearAimConfig(), fpsBindings, wasdMove);
    state.addMouseDelta(Number.NaN, Number.POSITIVE_INFINITY);
    const badFrame = state.readFrame(1000);
    expect(badFrame.axes[2]).toBe(0);
    expect(badFrame.axes[3]).toBe(0);

    state.addMouseDelta(0, 0.5);
    const frame = state.readFrame(1016);
    expect(Number.isFinite(frame.axes[3])).toBe(true);
    expect(frame.axes[3]).toBeCloseTo(0.5, 10);
  });

  it('applies the ADS multiplier while LT is held', () => {
    const cfg = linearAimConfig({ adsMultiplier: 0.6, holdMs: 0 });
    const hip = new VirtualGamepadState(cfg, fpsBindings, wasdMove);
    hip.addMouseDelta(0.8, 0);
    const hipX = hip.readFrame(1000).axes[2];

    const ads = new VirtualGamepadState(cfg, fpsBindings, wasdMove);
    ads.setMouseButton(2, true);
    expect(ads.isAds).toBe(true);
    ads.addMouseDelta(0.8, 0);
    const adsFrame = ads.readFrame(1000);
    expect(adsFrame.isAds).toBe(true);
    expect(adsFrame.axes[2]).toBeGreaterThan(0);
    expect(adsFrame.axes[2]).toBeCloseTo(hipX * 0.6, 10);
  });
});

describe('VirtualGamepadState controls', () => {
  it('maps custom moveBindings to normalized left-stick axes', () => {
    const state = new VirtualGamepadState(
      linearAimConfig(),
      fpsBindings,
      { up: 'KeyI', down: 'KeyK', left: 'KeyJ', right: 'KeyL' },
    );

    state.setKeyState('KeyL', true);
    state.setKeyState('KeyI', true);
    const diagonal = state.readFrame(1000);
    expect(diagonal.axes[0]).toBeCloseTo(Math.SQRT1_2, 12);
    expect(diagonal.axes[1]).toBeCloseTo(-Math.SQRT1_2, 12);

    state.setKeyState('KeyI', false);
    const right = state.readFrame(1016);
    expect(right.axes[0]).toBe(1);
    expect(right.axes[1]).toBe(0);

    state.setKeyState('KeyJ', true);
    const cancelled = state.readFrame(1032);
    expect(cancelled.axes[0]).toBe(0);
    expect(cancelled.axes[1]).toBe(0);

    state.reset();
    state.setKeyState('KeyK', true);
    const down = state.readFrame(1048);
    expect(down.axes[0]).toBe(0);
    expect(down.axes[1]).toBe(1);

    state.reset();
    state.setKeyState('KeyW', true);
    state.setKeyState('KeyD', true);
    const ignored = state.readFrame(1064);
    expect(ignored.axes[0]).toBe(0);
    expect(ignored.axes[1]).toBe(0);
  });

  it('keeps blank movement bindings and empty key codes inert', () => {
    const withMovement = new VirtualGamepadState(
      linearAimConfig(),
      fpsBindings,
      blankMove,
    );
    withMovement.setKeyState('KeyW', true);
    withMovement.setKeyState('KeyA', true);
    withMovement.setKeyState('KeyS', true);
    withMovement.setKeyState('KeyD', true);
    const held = withMovement.readFrame(1000);
    expect(held.axes[0]).toBe(0);
    expect(held.axes[1]).toBe(0);

    const blank = new VirtualGamepadState(linearAimConfig());
    blank.setKeyState('', true);
    blank.setKeyState('KeyW', true);
    blank.setKeyState('KeyA', true);
    blank.setKeyState('KeyS', true);
    blank.setKeyState('KeyD', true);
    const frame = blank.readFrame(1000);
    expect(frame.axes[0]).toBe(0);
    expect(frame.axes[1]).toBe(0);
    expect(frame.buttons.every((pressed) => !pressed)).toBe(true);
  });

  it('tracks Xbox buttons 0..16 from bindings and mouse buttons', () => {
    const state = new VirtualGamepadState(linearAimConfig(), fpsBindings, wasdMove);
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
    expect(state.readFrame(1000).buttons.every((pressed) => !pressed)).toBe(true);
  });

  it('reacts to updated bindings while keys are held', () => {
    const state = new VirtualGamepadState(linearAimConfig());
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

describe('createGamepadBridge telemetry', () => {
  it('returns accurate AimTelemetry snapshots', () => {
    let mode: EngineMode = 'overlay-only';
    const bridge = createGamepadBridge({
      getMode: () => mode,
      getAimConfig: () => config(),
      getBindings: () => fpsBindings,
      getMoveBindings: () => wasdMove,
    });

    const initial = bridge.getTelemetry();
    expect(initial).toEqual({
      mode: 'overlay-only',
      pointerLocked: false,
      lockError: null,
      mouseEventsPerSec: 0,
      rawDx: 0,
      rawDy: 0,
      stickX: 0,
      stickY: 0,
      gamepadInjected: false,
      unadjustedBlocked: false,
    });
    expect(Object.keys(initial).sort()).toEqual(
      [
        'gamepadInjected',
        'lockError',
        'mode',
        'mouseEventsPerSec',
        'pointerLocked',
        'rawDx',
        'rawDy',
        'stickX',
        'stickY',
        'unadjustedBlocked',
      ].sort(),
    );

    mode = 'aim-engine';
    bridge.syncMode();
    const aimTelemetry: AimTelemetry = bridge.getTelemetry();
    expect(aimTelemetry).not.toBe(initial);
    expect(aimTelemetry.mode).toBe('aim-engine');
    expect(aimTelemetry.gamepadInjected).toBe(true);
    expect(aimTelemetry.pointerLocked).toBe(false);
    expect(aimTelemetry.unadjustedBlocked).toBe(false);

    mode = 'overlay-only';
    bridge.syncMode();
    expect(bridge.getTelemetry().gamepadInjected).toBe(false);
    expect(bridge.getTelemetry().mode).toBe('overlay-only');

    bridge.destroy();
  });
});
