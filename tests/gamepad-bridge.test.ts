import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  VirtualGamepadState,
  WHEEL_PULSE_MS,
  XBOX_BUTTON_INDEX,
  createGamepadBridge,
  extractMovementDelta,
  formatBindingLabel,
  sanitizePointerLockOptions,
  wheelCodeFromDelta,
} from '../src/core/gamepad-bridge';
import { createFpsWasdPreset } from '../src/core/profile-store';
import {
  DEFAULT_AIM_CONFIG,
  type AimConfig,
  type AimTelemetry,
  type EngineMode,
  type KeyBadgeMapping,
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
    adsAntiDeadzone: 0,
    responseCurve: 1,
    maxDelta: 1,
    sensitivityX: 1,
    sensitivityY: 1,
    adsMultiplier: 1,
    smoothing: 0,
    holdMs: 0,
    ...overrides,
  });
}

function badge(
  button: KeyBadgeMapping['button'],
  keyCode: string,
  overrides: Partial<KeyBadgeMapping> = {},
): KeyBadgeMapping {
  return {
    button,
    keyCode,
    label: keyCode === '' ? '---' : formatBindingLabel({ keyCode, label: '' }),
    x: 50,
    y: 50,
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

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
    expect(first.dtMs).toBe(0);

    const second = state.readFrame(1016.67);
    expect(second.axes[2]).toBe(0);
    expect(second.axes[3]).toBe(0);
    expect(second.dtMs).toBeCloseTo(16.67, 10);

    state.addMouseDelta(0.4, 0);
    const third = state.readFrame(1033.34);
    expect(third.axes[2]).toBeCloseTo(0.4, 10);
  });

  it('plateau-holds the right stick through holdMs, then decays over the 10 ms tail to zero', () => {
    const cfg = linearAimConfig({ holdMs: 32 });
    const state = new VirtualGamepadState(cfg, fpsBindings, wasdMove);

    state.addMouseDelta(0.8, 0);
    const first = state.readFrame(1000);
    expect(first.axes[2]).toBeCloseTo(0.8, 10);

    const at15 = state.readFrame(1015);
    expect(at15.axes[2]).toBeCloseTo(0.8, 10);

    const at32 = state.readFrame(1032);
    expect(at32.axes[2]).toBeCloseTo(0.8, 10);

    const at37 = state.readFrame(1037);
    expect(at37.axes[2]).toBeCloseTo(0.4, 10);
    expect(at37.axes[3]).toBe(0);

    const at42 = state.readFrame(1042);
    expect(at42.axes[2]).toBe(0);
    expect(at42.axes[3]).toBe(0);
  });

  it('resets temporal aim state on clear and reset so resumed reads do not spike', () => {
    const cfg = linearAimConfig({ holdMs: 32 });
    const state = new VirtualGamepadState(cfg, fpsBindings, wasdMove);

    state.addMouseDelta(0.8, 0);
    expect(state.readFrame(1000).axes[2]).toBeCloseTo(0.8, 10);

    state.clearMouseDelta();
    state.addMouseDelta(0.8, 0);
    expect(state.readFrame(50000).axes[2]).toBeCloseTo(0.8, 10);
    expect(state.readFrame(60000).axes[2]).toBe(0);

    state.reset();
    state.addMouseDelta(0.8, 0);
    expect(state.readFrame(2000000).axes[2]).toBeCloseTo(0.8, 10);
    expect(state.readFrame(2000026).axes[2]).toBeCloseTo(0.8, 10);
    expect(state.readFrame(2000080).axes[2]).toBe(0);
  });

  it('ignores non-finite mouse deltas', () => {
    const state = new VirtualGamepadState(linearAimConfig(), fpsBindings, wasdMove);
    state.addMouseDelta(Number.NaN, Number.POSITIVE_INFINITY);
    const badFrame = state.readFrame(1000);
    expect(badFrame.axes[2]).toBe(0);
    expect(badFrame.axes[3]).toBe(0);

    state.addMouseDelta(0, 0.5);
    const frame = state.readFrame(1000);
    expect(Number.isFinite(frame.axes[3])).toBe(true);
    expect(frame.axes[3]).toBeCloseTo(0.5, 10);
  });

  it('applies ADS slowdown and ADS Boost while LT is active', () => {
    const slow = linearAimConfig({ adsMultiplier: 0.6, holdMs: 0 });
    const hip = new VirtualGamepadState(slow, fpsBindings, wasdMove);
    hip.addMouseDelta(0.8, 0);
    const hipX = hip.readFrame(1000).axes[2];

    const ads = new VirtualGamepadState(slow, fpsBindings, wasdMove);
    ads.setMouseButton(2, true);
    expect(ads.isAds).toBe(true);
    ads.addMouseDelta(0.8, 0);
    const adsFrame = ads.readFrame(1000);
    expect(adsFrame.isAds).toBe(true);
    expect(adsFrame.axes[2]).toBeGreaterThan(0);
    expect(adsFrame.axes[2]).toBeCloseTo(hipX * 0.6, 10);

    const boostCfg = linearAimConfig({ adsMultiplier: 2.0, holdMs: 0 });
    const boost = new VirtualGamepadState(boostCfg, fpsBindings, wasdMove);
    boost.setMouseButton(2, true);
    boost.addMouseDelta(0.3, 0);
    const boostFrame = boost.readFrame(1000);
    expect(boostFrame.isAds).toBe(true);
    expect(boostFrame.axes[2]).toBeCloseTo(0.6, 10);
  });

  it('routes the mouse aim vector to the left stick when mouseTargetStick is left', () => {
    const cfg = linearAimConfig({
      holdMs: 0,
      mouseTargetStick: 'left',
    });
    const state = new VirtualGamepadState(cfg, fpsBindings, wasdMove);
    state.addMouseDelta(0.6, -0.3);
    const frame = state.readFrame(1000);
    expect(frame.axes[0]).toBeCloseTo(0.6, 10);
    expect(frame.axes[1]).toBeCloseTo(-0.3, 10);
    expect(frame.axes[2]).toBe(0);
    expect(frame.axes[3]).toBe(0);
    expect(state.lastStickX).toBeCloseTo(0.6, 10);
    expect(state.lastStickY).toBeCloseTo(-0.3, 10);

    const fallback = new VirtualGamepadState(
      linearAimConfig({ holdMs: 0, mouseTargetStick: undefined }),
      fpsBindings,
      wasdMove,
    );
    fallback.addMouseDelta(0.6, 0);
    const fallbackFrame = fallback.readFrame(1000);
    expect(fallbackFrame.axes[2]).toBeCloseTo(0.6, 10);
    expect(fallbackFrame.axes[0]).toBe(0);
  });
});

describe('VirtualGamepadState modifier chords and combos', () => {
  it('resolves modifier chords by specificity and suppresses the plain base key', () => {
    const state = new VirtualGamepadState(linearAimConfig(), [
      badge('A', 'Digit1'),
      badge('Y', 'Digit1', {
        label: 'Ctrl+1',
        modifiers: ['ctrl'],
      }),
      badge('X', 'Digit1', {
        label: 'Ctrl+Alt+1',
        modifiers: ['ctrl', 'alt'],
      }),
    ]);

    state.setModifier('ctrl', true);
    state.setKeyState('Digit1', true);
    expect(state.buttons[XBOX_BUTTON_INDEX.Y]).toBe(true);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);
    expect(state.buttons[XBOX_BUTTON_INDEX.X]).toBe(false);

    // Releasing Ctrl before the main key keeps Y held and never misfires A.
    state.setModifier('ctrl', false);
    expect(state.buttons[XBOX_BUTTON_INDEX.Y]).toBe(true);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);

    state.setKeyState('Digit1', false);
    expect(state.buttons[XBOX_BUTTON_INDEX.Y]).toBe(false);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);

    // A plain press later triggers the plain binding normally.
    state.setKeyState('Digit1', true);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(true);
    expect(state.buttons[XBOX_BUTTON_INDEX.Y]).toBe(false);
    state.setKeyState('Digit1', false);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);

    // Two modifiers beat one.
    state.setModifier('ctrl', true);
    state.setModifier('alt', true);
    state.setKeyState('Digit1', true);
    expect(state.buttons[XBOX_BUTTON_INDEX.X]).toBe(true);
    expect(state.buttons[XBOX_BUTTON_INDEX.Y]).toBe(false);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);
    state.setModifier('alt', false);
    expect(state.buttons[XBOX_BUTTON_INDEX.X]).toBe(true);
    state.setKeyState('Digit1', false);
    expect(state.buttons.every((pressed) => pressed === false)).toBe(true);
  });

  it('supports extraBindings for every Xbox button, including Mouse4 and Mouse5', () => {
    const state = new VirtualGamepadState(linearAimConfig(), [
      badge('A', 'Space', {
        extraBindings: [
          { keyCode: 'Mouse4', label: 'Mouse4' },
          { keyCode: 'Digit2', label: 'Alt+2', modifiers: ['alt'] },
        ],
      }),
      badge('B', '', {
        extraBindings: [{ keyCode: 'Mouse5', label: 'Mouse5' }],
      }),
      badge('Y', 'Digit2'),
    ]);

    state.setMouseButton(3, true);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(true);
    state.setMouseButton(3, false);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);

    state.setMouseButton(4, true);
    expect(state.buttons[XBOX_BUTTON_INDEX.B]).toBe(true);
    state.setMouseButton(4, false);
    expect(state.buttons[XBOX_BUTTON_INDEX.B]).toBe(false);

    state.setModifier('alt', true);
    state.setKeyState('Digit2', true);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(true);
    expect(state.buttons[XBOX_BUTTON_INDEX.Y]).toBe(false);
    state.setKeyState('Digit2', false);
    state.setModifier('alt', false);
    state.setKeyState('Digit2', true);
    expect(state.buttons[XBOX_BUTTON_INDEX.Y]).toBe(true);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);
  });

  it('maps wheel deltas to clean ~70 ms virtual pulses', () => {
    expect(wheelCodeFromDelta(-100)).toBe('WheelUp');
    expect(wheelCodeFromDelta(100)).toBe('WheelDown');
    expect(wheelCodeFromDelta(0)).toBeNull();
    expect(wheelCodeFromDelta(Number.NaN)).toBeNull();
    expect(WHEEL_PULSE_MS).toBe(70);

    vi.useFakeTimers();
    const state = new VirtualGamepadState(linearAimConfig(), [
      badge('A', 'Space', {
        extraBindings: [{ keyCode: 'WheelUp', label: 'WheelUp' }],
      }),
      badge('B', '', {
        extraBindings: [{ keyCode: 'WheelDown', label: 'WheelDown' }],
      }),
    ]);

    state.pulseKey('WheelUp');
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(true);
    expect(state.getPressedButtons()).toEqual(['A']);
    const history = state.getLiveHudState().inputHistory;
    expect(history[history.length - 1]).toMatchObject({
      button: 'A',
      comboText: 'WheelUp',
      active: true,
      endedAt: null,
    });

    vi.advanceTimersByTime(WHEEL_PULSE_MS - 1);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(true);
    vi.advanceTimersByTime(1);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);
    const finished = state.getLiveHudState().inputHistory;
    expect(finished[finished.length - 1].active).toBe(false);
    expect(finished[finished.length - 1].endedAt).not.toBeNull();

    state.pulseKey('WheelDown');
    expect(state.buttons[XBOX_BUTTON_INDEX.B]).toBe(true);
    vi.advanceTimersByTime(WHEEL_PULSE_MS);
    expect(state.buttons[XBOX_BUTTON_INDEX.B]).toBe(false);
  });

  it('toggles ADS with adsToggle and clears it on clearMouseDelta', () => {
    const cfg = linearAimConfig({ adsToggle: true, adsMultiplier: 1.5, holdMs: 0 });
    const state = new VirtualGamepadState(cfg, fpsBindings, wasdMove);
    expect(state.isAds).toBe(false);

    state.setMouseButton(2, true);
    expect(state.isAds).toBe(true);
    expect(state.buttons[XBOX_BUTTON_INDEX.LT]).toBe(true);
    state.setMouseButton(2, false);
    expect(state.isAds).toBe(true);

    state.setMouseButton(2, true);
    expect(state.isAds).toBe(false);
    state.setMouseButton(2, false);
    expect(state.isAds).toBe(false);

    state.setMouseButton(2, true);
    state.setMouseButton(2, false);
    expect(state.isAds).toBe(true);
    state.clearMouseDelta();
    expect(state.isAds).toBe(false);
    expect(state.buttons[XBOX_BUTTON_INDEX.LT]).toBe(false);
  });

  it('supports per-binding toggle and clears toggles on reset', () => {
    const state = new VirtualGamepadState(linearAimConfig(), [
      badge('A', 'Space', { toggle: true }),
      badge('B', '', {
        extraBindings: [{ keyCode: 'KeyB', label: 'B', toggle: true }],
      }),
    ]);

    state.setKeyState('Space', true);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(true);
    state.setKeyState('Space', false);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(true);
    const history = state.getLiveHudState().inputHistory;
    expect(history[history.length - 1]).toMatchObject({
      button: 'A',
      active: true,
    });

    state.setKeyState('Space', true);
    state.setKeyState('Space', false);
    expect(state.buttons[XBOX_BUTTON_INDEX.A]).toBe(false);
    expect(state.getLiveHudState().inputHistory.slice(-1)[0]).toMatchObject({
      button: 'A',
      active: false,
    });

    state.setKeyState('KeyB', true);
    state.setKeyState('KeyB', false);
    expect(state.buttons[XBOX_BUTTON_INDEX.B]).toBe(true);
    state.reset();
    expect(state.buttons.every((pressed) => pressed === false)).toBe(true);
  });

  it('scales the left stick with the Walk/Stealth modifier', () => {
    const state = new VirtualGamepadState(linearAimConfig(), fpsBindings, wasdMove);
    state.setMoveBindings(wasdMove);

    state.setKeyState('KeyD', true);
    expect(state.readFrame(1000).axes[0]).toBeCloseTo(1, 10);

    state.setWalkConfig('KeyX', 0.45);
    state.setKeyState('KeyX', true);
    expect(state.readFrame(1016).axes[0]).toBeCloseTo(0.45, 10);

    state.setKeyState('KeyW', true);
    const diagonal = state.readFrame(1032);
    expect(diagonal.axes[0]).toBeCloseTo(Math.SQRT1_2 * 0.45, 10);
    expect(diagonal.axes[1]).toBeCloseTo(-Math.SQRT1_2 * 0.45, 10);

    state.setKeyState('KeyX', false);
    expect(state.readFrame(1048).axes[0]).toBeCloseTo(Math.SQRT1_2, 10);

    state.setWalkConfig('KeyX', undefined);
    state.setKeyState('KeyX', true);
    expect(state.readFrame(1064).axes[0]).toBeCloseTo(
      Math.SQRT1_2 * 0.45,
      10,
    );

    state.setWalkConfig('KeyX', 9);
    expect(state.readFrame(1080).axes[0]).toBeCloseTo(
      Math.SQRT1_2 * 0.85,
      10,
    );
  });
});

describe('VirtualGamepadState live HUD state and input history', () => {
  it('tracks pressed buttons, triggers, sticks, and input history timing', () => {
    const state = new VirtualGamepadState(
      linearAimConfig({ holdMs: 0 }),
      fpsBindings,
      wasdMove,
    );
    state.setKeyState('Space', true, 100);
    let live = state.getLiveHudState();
    expect(live.pressedButtons).toEqual(['A']);
    expect(live.triggers).toEqual({ lt: 0, rt: 0 });
    expect(live.inputHistory).toHaveLength(1);
    expect(live.inputHistory[0]).toMatchObject({
      button: 'A',
      label: 'Space',
      comboText: 'Space',
      startedAt: 100,
      endedAt: null,
      active: true,
    });

    state.setKeyState('Space', false, 180);
    live = state.getLiveHudState();
    expect(live.pressedButtons).toEqual([]);
    expect(live.inputHistory[0]).toMatchObject({
      active: false,
      startedAt: 100,
      endedAt: 180,
    });

    state.setMouseButton(2, true, 200);
    state.setMouseButton(0, true, 200);
    live = state.getLiveHudState();
    expect(live.pressedButtons).toEqual(['LT', 'RT']);
    expect(live.triggers).toEqual({ lt: 1, rt: 1 });

    state.setKeyState('KeyD', true, 220);
    live = state.getLiveHudState();
    expect(live.leftStick.x).toBeCloseTo(1, 10);
    expect(live.leftStick.y).toBe(0);

    state.addMouseDelta(0.5, 0);
    state.readFrame(1000);
    live = state.getLiveHudState();
    expect(live.rightStick.x).toBeCloseTo(0.5, 10);
    expect(live.rightStick.y).toBe(0);
  });

  it('records chord combo labels and closes them on release in any key order', () => {
    const state = new VirtualGamepadState(linearAimConfig(), [
      badge('A', 'Digit1'),
      badge('Y', 'Digit1', { label: 'Ctrl+1', modifiers: ['ctrl'] }),
    ]);
    state.setModifier('ctrl', true);
    state.setKeyState('Digit1', true, 10);
    state.setModifier('ctrl', false);
    state.setKeyState('Digit1', false, 150);
    const history = state.getLiveHudState().inputHistory;
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      button: 'Y',
      label: '1',
      comboText: 'Ctrl+1',
      startedAt: 10,
      endedAt: 150,
      active: false,
    });
  });

  it('keeps only the last 14 input history entries in a ring buffer', () => {
    const bindings: KeyBadgeMapping[] = [
      badge('A', 'KeyA'),
      badge('B', 'KeyB'),
      badge('X', 'KeyX'),
      badge('Y', 'KeyY'),
    ];
    const state = new VirtualGamepadState(linearAimConfig(), bindings);
    const codes = ['KeyA', 'KeyB', 'KeyX', 'KeyY'];
    for (let index = 0; index < 20; index += 1) {
      const code = codes[index % codes.length];
      state.setKeyState(code, true, index * 10);
      state.setKeyState(code, false, index * 10 + 5);
    }
    const history = state.getLiveHudState().inputHistory;
    expect(history).toHaveLength(14);
    for (let index = 1; index < history.length; index += 1) {
      expect(history[index].id).toBeGreaterThan(history[index - 1].id);
    }
    expect(history[history.length - 1].button).toBe('Y');
  });
});

describe('pointer delta accumulation', () => {
  it('sums coalesced event deltas and accumulates multiple events until one poll', () => {
    const state = new VirtualGamepadState(linearAimConfig(), fpsBindings, wasdMove);
    const events = [
      {
        movementX: 99,
        movementY: 99,
        getCoalescedEvents: () => [
          { movementX: 0.1, movementY: 0.05 },
          { movementX: 0.2, movementY: 0.05 },
        ],
      },
      { movementX: 0.1, movementY: -0.05 },
      {
        movementX: 0.1,
        movementY: 0.05,
        getCoalescedEvents: () => [],
      },
    ];

    for (const event of events) {
      const delta = extractMovementDelta(event);
      state.addMouseDelta(delta.dx, delta.dy);
    }

    const frame = state.readFrame(1000);
    expect(frame.axes[2]).toBeCloseTo(0.5, 10);
    expect(frame.axes[3]).toBeCloseTo(0.1, 10);
    const next = state.readFrame(1016.67);
    expect(next.axes[2]).toBe(0);
    expect(next.axes[3]).toBe(0);
  });

  it('falls back to the event delta when coalesced events are unavailable, empty, or non-finite', () => {
    expect(
      extractMovementDelta({ movementX: 4, movementY: -2 }),
    ).toEqual({ dx: 4, dy: -2 });
    expect(
      extractMovementDelta({
        movementX: 7,
        movementY: 8,
        getCoalescedEvents: () => [],
      }),
    ).toEqual({ dx: 7, dy: 8 });
    expect(
      extractMovementDelta({
        movementX: 7,
        movementY: 8,
        getCoalescedEvents: () => [
          { movementX: Number.NaN, movementY: 2 },
          { movementX: 3, movementY: Number.POSITIVE_INFINITY },
        ],
      }),
    ).toEqual({ dx: 3, dy: 2 });
    expect(
      extractMovementDelta({
        movementX: Number.NaN,
        movementY: Number.NEGATIVE_INFINITY,
      }),
    ).toEqual({ dx: 0, dy: 0 });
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
  it('returns accurate AimTelemetry snapshots and a live HUD state', () => {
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
      adsActive: false,
      eventSource: 'mousemove',
      peakStick: 0,
      lastDtMs: 0,
    });
    expect(Object.keys(initial).sort()).toEqual(
      [
        'adsActive',
        'eventSource',
        'gamepadInjected',
        'lastDtMs',
        'lockError',
        'mode',
        'mouseEventsPerSec',
        'peakStick',
        'pointerLocked',
        'rawDx',
        'rawDy',
        'stickX',
        'stickY',
        'unadjustedBlocked',
      ].sort(),
    );
    expect(bridge.getLiveHudState()).toEqual({
      pressedButtons: [],
      leftStick: { x: 0, y: 0 },
      rightStick: { x: 0, y: 0 },
      triggers: { lt: 0, rt: 0 },
      inputHistory: [],
    });

    mode = 'aim-engine';
    bridge.syncMode();
    const aimTelemetry: AimTelemetry = bridge.getTelemetry();
    expect(aimTelemetry).not.toBe(initial);
    expect(aimTelemetry.mode).toBe('aim-engine');
    expect(aimTelemetry.gamepadInjected).toBe(true);
    expect(aimTelemetry.pointerLocked).toBe(false);
    expect(aimTelemetry.unadjustedBlocked).toBe(false);

    const state = bridge.getState();
    state.setKeyState('Space', true, 100);
    const live = bridge.getLiveHudState();
    expect(live.pressedButtons).toEqual(['A']);
    expect(live.inputHistory).toHaveLength(1);
    expect(live.inputHistory[0].comboText).toBe('Space');

    mode = 'overlay-only';
    bridge.syncMode();
    expect(bridge.getTelemetry().gamepadInjected).toBe(false);
    expect(bridge.getTelemetry().mode).toBe('overlay-only');
    expect(bridge.getLiveHudState().pressedButtons).toEqual([]);

    bridge.destroy();
  });

  it('populates adsActive, eventSource, peakStick, and lastDtMs from live right-stick state', () => {
    const aimConfig = linearAimConfig({ holdMs: 32, adsMultiplier: 1 });
    const bridge = createGamepadBridge({
      getMode: () => 'aim-engine',
      getAimConfig: () => aimConfig,
      getBindings: () => fpsBindings,
      getMoveBindings: () => wasdMove,
    });
    const state = bridge.getState();
    state.setConfig(aimConfig);
    state.setMouseButton(2, true);

    const base = performance.now();
    state.addMouseDelta(1, 0);
    const first = state.readFrame(base);
    expect(first.isAds).toBe(true);
    expect(first.axes[2]).toBeCloseTo(1, 10);
    expect(first.dtMs).toBe(0);

    state.addMouseDelta(0, 0.2);
    const second = state.readFrame(base + 16);
    expect(second.dtMs).toBeCloseTo(16, 10);

    const telemetry = bridge.getTelemetry();
    expect(telemetry.adsActive).toBe(true);
    expect(telemetry.eventSource).toBe('mousemove');
    expect(telemetry.peakStick).toBeCloseTo(1, 5);
    expect(telemetry.peakStick as number).toBeGreaterThanOrEqual(0);
    expect(telemetry.peakStick as number).toBeLessThanOrEqual(1);
    expect(telemetry.lastDtMs).toBeCloseTo(16, 5);
    expect(telemetry.stickX).toBeCloseTo(0, 10);
    expect(telemetry.stickY).toBeGreaterThan(0);

    expect(state.getPeakStick(base + 500)).toBeCloseTo(1, 5);
    expect(state.getPeakStick(base + 1500)).toBe(0);

    state.clearMouseDelta();
    const cleared = bridge.getTelemetry();
    expect(cleared.peakStick).toBe(0);
    expect(cleared.stickX).toBe(0);
    expect(cleared.stickY).toBe(0);
    expect(cleared.adsActive).toBe(false);

    bridge.destroy();
  });
});
