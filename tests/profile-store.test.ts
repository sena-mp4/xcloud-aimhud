import { describe, expect, it } from 'vitest';
import {
  AIM_PRESETS,
  PROFILE_LIMITS,
  STORAGE_KEY,
  applyAimPreset,
  createDefaultHudStyle,
  createDefaultProfile,
  createFpsWasdPreset,
  createMemoryStorage,
  deleteCustomAimPreset,
  deleteProfile,
  exportProfileJson,
  findProfileByUrl,
  formatBindingLabel,
  getActiveProfile,
  importProfileJson,
  loadStore,
  renameCustomAimPreset,
  renameProfile,
  sanitizeAimConfig,
  sanitizeProfile,
  saveCustomAimPreset,
  saveStore,
  setActiveProfile,
  upsertProfile,
  type ProfileStore,
} from '../src/core/profile-store';
import {
  XBOX_BUTTONS,
  type AimConfig,
  type AimPresetId,
  type CustomAimPreset,
  type GameProfile,
} from '../src/core/types';

const BASELINE_AIM: AimConfig = {
  sensitivityX: 1.75,
  sensitivityY: 1.55,
  adsMultiplier: 1.1,
  antiDeadzone: 0.2,
  noiseGate: 0.15,
  responseCurve: 1.02,
  maxDelta: 20,
  disableUnadjustedMovement: true,
  smoothing: 0.18,
  holdMs: 16,
  deadzoneShape: 'circular',
  adsAntiDeadzone: 0.2,
  adsToggle: false,
  mouseTargetStick: 'right',
};

const { disableUnadjustedMovement: _baselineIgnored, ...BASELINE_PRESET_AIM } =
  BASELINE_AIM;

describe('profile-store defaults', () => {
  it('creates a blank default profile ready for user bindings', () => {
    const profile = createDefaultProfile();
    expect(profile.id).toBe('default-fps');
    expect(profile.name).toBe('FPS Default');
    expect(profile.mode).toBe('overlay-only');
    expect(profile.aim).toEqual(BASELINE_AIM);
    expect(profile.hudVisible).toBe(true);
    expect(profile.hudOpacity).toBe(0.85);
    expect(profile.moveBindings).toEqual({
      up: '',
      down: '',
      left: '',
      right: '',
    });
    expect(profile.hudStyle).toEqual(createDefaultHudStyle());
    expect(profile.hudStyle).toEqual({
      layoutMode: 'bluestacks',
      corner: 'bottom-left',
      buttonScale: 1.0,
      theme: 'xbox-neon',
      shape: 'rounded',
      showInputHistory: true,
    });
    expect(profile.walkSpeed).toBe(0.45);
    expect(profile.walkKeyCode).toBe('');
    expect(profile.matchUrlSlug).toBe('');
    expect(profile.badges).toHaveLength(16);

    const byButton = new Map(profile.badges.map((badge) => [badge.button, badge]));
    for (const button of XBOX_BUTTONS) {
      expect(byButton.has(button)).toBe(true);
    }
    for (const badge of profile.badges) {
      expect(badge.keyCode).toBe('');
      expect(badge.label).toBe('---');
      expect(badge.modifiers).toBeUndefined();
      expect(badge.extraBindings).toBeUndefined();
      expect(badge.x).toBeGreaterThanOrEqual(0);
      expect(badge.x).toBeLessThanOrEqual(100);
      expect(badge.y).toBeGreaterThanOrEqual(0);
      expect(badge.y).toBeLessThanOrEqual(100);
    }
  });

  it('builds the optional FPS WASD preset with blank D-pad slots', () => {
    const preset = createFpsWasdPreset();
    expect(preset.moveBindings).toEqual({
      up: 'KeyW',
      down: 'KeyS',
      left: 'KeyA',
      right: 'KeyD',
    });
    expect(preset.aim).toEqual(BASELINE_AIM);
    expect(preset.hudStyle).toEqual(createDefaultHudStyle());
    expect(preset.walkSpeed).toBe(0.45);

    const byButton = new Map(
      preset.badges.map((badge) => [badge.button, badge]),
    );
    expect(byButton.get('A')).toMatchObject({ keyCode: 'Space', label: 'Space' });
    expect(byButton.get('B')?.keyCode).toBe('ControlLeft');
    expect(byButton.get('X')?.keyCode).toBe('KeyR');
    expect(byButton.get('Y')?.keyCode).toBe('KeyQ');
    expect(byButton.get('RB')?.keyCode).toBe('KeyE');
    expect(byButton.get('LB')?.keyCode).toBe('ShiftLeft');
    expect(byButton.get('LT')?.keyCode).toBe('MouseRight');
    expect(byButton.get('RT')?.keyCode).toBe('MouseLeft');
    expect(byButton.get('View')?.keyCode).toBe('Tab');
    expect(byButton.get('Menu')?.keyCode).toBe('Escape');
    expect(byButton.get('RS')?.keyCode).toBe('KeyF');
    expect(byButton.get('LS')?.keyCode).toBe('KeyC');

    for (const button of ['DpadUp', 'DpadDown', 'DpadLeft', 'DpadRight'] as const) {
      expect(byButton.get(button)).toMatchObject({
        keyCode: '',
        label: '---',
      });
    }
  });
});

describe('profile-store persistence and sanitization', () => {
  it('falls back to defaults on corrupted or missing JSON', () => {
    const memory = createMemoryStorage();
    expect(loadStore(memory).profiles[0].id).toBe('default-fps');

    memory.setItem(STORAGE_KEY, '{not valid json');
    expect(loadStore(memory).profiles).toHaveLength(1);
    expect(loadStore(memory).activeProfileId).toBe('default-fps');

    memory.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 99, activeProfileId: 42, profiles: 'nope' }),
    );
    const loaded = loadStore(memory);
    expect(loaded.profiles).toHaveLength(1);
    expect(loaded.profiles[0].aim).toEqual(BASELINE_AIM);
    expect(loaded.customAimPresets).toEqual([]);
  });

  it('clamps out-of-range values and repairs malformed fields including v0.5 extensions', () => {
    const memory = createMemoryStorage();
    const raw = {
      version: 1,
      activeProfileId: 'missing-id',
      profiles: [
        {
          id: 'p1',
          name: '   ',
          mode: 'turbo-mode',
          aim: {
            sensitivityX: 999,
            sensitivityY: -5,
            adsMultiplier: 9,
            antiDeadzone: 2,
            noiseGate: -3,
            responseCurve: 0,
            maxDelta: -10,
            disableUnadjustedMovement: 'yes',
            smoothing: 5,
            holdMs: 999,
            deadzoneShape: 'hexagonal',
            adsAntiDeadzone: 4,
            adsToggle: 'yes',
            mouseTargetStick: 'up',
          },
          hudStyle: {
            layoutMode: 'flying',
            corner: 'middle',
            buttonScale: 9,
            theme: 'rainbow',
            shape: 'star',
            showInputHistory: 'yes',
          },
          moveBindings: {
            up: ' KeyI ',
            down: 'KeyK',
            left: 42,
            right: '',
          },
          badges: [
            {
              button: 'A',
              keyCode: '',
              label: '',
              x: 150,
              y: -20,
              modifiers: ['ctrl', 'ctrl', 'bogus'],
              extraBindings: [
                { keyCode: ' Digit1 ', label: '', modifiers: ['shift', 'ctrl', 'nope'], toggle: true },
                { keyCode: '', label: 'Empty' },
                'garbage',
              ],
            },
            { button: 'NotAButton', keyCode: 'KeyZ', label: 'Z', x: 10, y: 10 },
            { button: 'A', keyCode: 'KeyZ', label: 'Duplicate', x: 5, y: 5 },
            'garbage',
          ],
          walkKeyCode: '  ControlLeft  ',
          walkSpeed: 9,
          matchUrlSlug: '  Halo-Infinite  ',
          hudVisible: 'maybe',
          hudOpacity: 12,
        },
      ],
      customAimPresets: [
        {
          id: 'fps',
          name: '  My Precision  ',
          description: '  Saved  ',
          aim: {
            sensitivityX: 1.4,
            adsMultiplier: 99,
            deadzoneShape: 'axial',
            disableUnadjustedMovement: false,
          },
        },
        { id: 'fps', name: 'My Precision', aim: {} },
        { id: 'bad', name: '   ', aim: {} },
        'garbage',
      ],
    };

    saveStore(raw as unknown as ProfileStore, memory);
    const loaded = loadStore(memory);
    expect(loaded.activeProfileId).toBe('p1');
    expect(loaded.profiles).toHaveLength(1);

    const profile = loaded.profiles[0];
    expect(profile.id).toBe('p1');
    expect(profile.name).toBe('FPS Default');
    expect(profile.mode).toBe('overlay-only');
    expect(profile.aim).toEqual({
      sensitivityX: 10,
      sensitivityY: 0,
      adsMultiplier: 2.5,
      antiDeadzone: 0.9,
      noiseGate: 0,
      responseCurve: 0.05,
      maxDelta: 1,
      disableUnadjustedMovement: true,
      smoothing: 0.95,
      holdMs: 120,
      deadzoneShape: 'circular',
      adsAntiDeadzone: 0.9,
      adsToggle: false,
      mouseTargetStick: 'right',
    });
    expect(profile.hudStyle).toEqual({
      layoutMode: 'bluestacks',
      corner: 'bottom-left',
      buttonScale: 1.8,
      theme: 'xbox-neon',
      shape: 'rounded',
      showInputHistory: true,
    });
    expect(profile.walkKeyCode).toBe('ControlLeft');
    expect(profile.walkSpeed).toBe(0.85);
    expect(profile.matchUrlSlug).toBe('Halo-Infinite');
    expect(profile.hudVisible).toBe(true);
    expect(profile.hudOpacity).toBe(1);
    expect(profile.moveBindings).toEqual({
      up: 'KeyI',
      down: 'KeyK',
      left: '',
      right: '',
    });
    expect(profile.badges).toHaveLength(16);

    const badgeA = profile.badges.find((badge) => badge.button === 'A');
    expect(badgeA).toMatchObject({
      button: 'A',
      keyCode: '',
      label: '---',
      x: 100,
      y: 0,
      modifiers: ['ctrl'],
      extraBindings: [
        {
          keyCode: 'Digit1',
          label: 'Ctrl+Shift+1',
          modifiers: ['ctrl', 'shift'],
          toggle: true,
        },
      ],
    });
    expect(profile.badges.some((badge) => badge.keyCode === 'KeyZ')).toBe(false);

    expect(loaded.customAimPresets).toHaveLength(2);
    expect(loaded.customAimPresets?.[0]).toMatchObject({
      id: 'fps-custom',
      name: 'My Precision',
      description: 'Saved',
      aim: {
        sensitivityX: 1.4,
        adsMultiplier: 2.5,
        deadzoneShape: 'axial',
        antiDeadzone: 0.2,
      },
    });
    expect(loaded.customAimPresets?.[0].aim).not.toHaveProperty(
      'disableUnadjustedMovement',
    );
    expect(loaded.customAimPresets?.[1].id).toBe('fps-custom-2');
  });

  it('sanitizes legacy v0.1.0-v0.4.0 profiles without new fields', () => {
    const memory = createMemoryStorage();
    const legacy = {
      version: 1,
      activeProfileId: 'legacy',
      profiles: [
        {
          id: 'legacy',
          name: 'Old FPS',
          mode: 'aim-engine',
          aim: {
            sensitivityX: 2,
            sensitivityY: 1.5,
            adsMultiplier: 0.6,
            antiDeadzone: 0.12,
            noiseGate: 0.4,
            responseCurve: 1.25,
            maxDelta: 45,
            disableUnadjustedMovement: true,
          },
          badges: [
            { button: 'A', keyCode: 'Space', label: 'Space', x: 88, y: 82 },
            { button: 'DpadUp', keyCode: 'ArrowUp', label: 'Up', x: 18, y: 62 },
          ],
          hudVisible: true,
          hudOpacity: 0.85,
        },
      ],
    };
    memory.setItem(STORAGE_KEY, JSON.stringify(legacy));

    const loaded = loadStore(memory);
    const profile = loaded.profiles[0];
    expect(profile.aim.sensitivityX).toBe(2);
    expect(profile.aim.sensitivityY).toBe(1.5);
    expect(profile.aim.adsMultiplier).toBe(0.6);
    expect(profile.aim.smoothing).toBe(0.18);
    expect(profile.aim.holdMs).toBe(16);
    expect(profile.aim.deadzoneShape).toBe('circular');
    expect(profile.aim.adsAntiDeadzone).toBe(0.12);
    expect(profile.aim.adsToggle).toBe(false);
    expect(profile.aim.mouseTargetStick).toBe('right');
    expect(profile.hudStyle).toEqual(createDefaultHudStyle());
    expect(profile.walkKeyCode).toBe('');
    expect(profile.walkSpeed).toBe(0.45);
    expect(profile.matchUrlSlug).toBe('');
    expect(profile.moveBindings).toEqual({
      up: '',
      down: '',
      left: '',
      right: '',
    });
    expect(profile.badges).toHaveLength(16);
    expect(
      profile.badges.find((badge) => badge.button === 'A'),
    ).toMatchObject({ keyCode: 'Space', label: 'Space', x: 88, y: 82 });
    expect(
      profile.badges.find((badge) => badge.button === 'DpadUp'),
    ).toMatchObject({ keyCode: 'ArrowUp', label: 'Up', x: 18, y: 62 });
    expect(
      profile.badges.find((badge) => badge.button === 'DpadDown'),
    ).toMatchObject({ keyCode: '', label: '---' });
    expect(loaded.customAimPresets).toEqual([]);
  });

  it('supports CRUD and keeps the active profile valid while preserving custom presets', () => {
    const memory = createMemoryStorage();
    let store = loadStore(memory);
    expect(store.profiles).toHaveLength(1);

    store = saveCustomAimPreset(store, 'My Feel', {
      ...BASELINE_AIM,
      sensitivityX: 1.9,
    });
    expect(store.customAimPresets).toHaveLength(1);

    const second = createDefaultProfile('p2', 'Aim Profile');
    second.mode = 'aim-engine';
    store = upsertProfile(store, second);
    expect(store.profiles.map((profile) => profile.id)).toEqual([
      'default-fps',
      'p2',
    ]);

    store = setActiveProfile(store, 'p2');
    expect(getActiveProfile(store).id).toBe('p2');

    store = upsertProfile(store, { ...second, name: 'Updated Aim' });
    expect(store.profiles).toHaveLength(2);
    expect(
      store.profiles.find((profile) => profile.id === 'p2')?.name,
    ).toBe('Updated Aim');
    expect(store.activeProfileId).toBe('p2');

    store = setActiveProfile(store, 'does-not-exist');
    expect(store.activeProfileId).toBe('p2');

    saveStore(store, memory);
    const reloaded = loadStore(memory);
    expect(reloaded.activeProfileId).toBe('p2');
    expect(reloaded.profiles).toHaveLength(2);
    expect(reloaded.customAimPresets).toHaveLength(1);

    store = deleteProfile(store, 'p2');
    expect(store.profiles).toHaveLength(1);
    expect(store.activeProfileId).toBe('default-fps');
    expect(store.customAimPresets).toHaveLength(1);

    store = deleteProfile(store, 'default-fps');
    expect(store.profiles).toHaveLength(1);
    expect(store.profiles[0].id).toBe('default-fps');
    expect(getActiveProfile(store).id).toBe('default-fps');
    expect(store.customAimPresets).toHaveLength(1);
  });
});

describe('profile-store JSON import/export', () => {
  it('round-trips an extended profile through JSON', () => {
    const profile = createDefaultProfile('custom-id', 'Custom');
    profile.mode = 'aim-engine';
    profile.aim = {
      ...profile.aim,
      sensitivityX: 2.5,
      adsMultiplier: 1.6,
      deadzoneShape: 'axial',
      adsAntiDeadzone: 0.35,
      adsToggle: true,
      mouseTargetStick: 'left',
    };
    profile.moveBindings = {
      up: 'KeyI',
      down: 'KeyK',
      left: 'KeyJ',
      right: 'KeyL',
    };
    profile.hudStyle = {
      layoutMode: 'xbox-svg',
      corner: 'top-right',
      buttonScale: 1.35,
      theme: 'cyber-cyan',
      shape: 'pill',
      showInputHistory: false,
    };
    profile.walkKeyCode = 'KeyX';
    profile.walkSpeed = 0.35;
    profile.matchUrlSlug = 'resident-evil';
    profile.badges[0] = {
      ...profile.badges[0],
      keyCode: 'Digit1',
      label: 'Ctrl+1',
      modifiers: ['ctrl'],
      toggle: true,
      extraBindings: [
        {
          keyCode: 'Mouse4',
          label: 'Mouse4',
          toggle: true,
        },
        {
          keyCode: 'WheelUp',
          label: 'Alt+WheelUp',
          modifiers: ['alt'],
        },
      ],
      x: 42.5,
      y: 61.25,
    };

    const json = exportProfileJson(profile);
    expect(JSON.parse(json).id).toBe('custom-id');
    expect(importProfileJson(json)).toEqual(profile);
  });

  it('rejects invalid JSON and sanitizes out-of-range imports', () => {
    expect(importProfileJson('{oops')).toBeNull();
    expect(importProfileJson('[]')).toBeNull();
    expect(importProfileJson('"text"')).toBeNull();

    const imported = importProfileJson(
      JSON.stringify({
        name: 'Imported',
        mode: 'aim-engine',
        aim: {
          sensitivityX: 500,
          antiDeadzone: 4,
          responseCurve: 99,
          adsMultiplier: 0,
        },
        badges: [
          {
            button: 'A',
            x: 500,
            y: -10,
            keyCode: 'KeyZ',
            label: '',
            extraBindings: [{ keyCode: 'Alt+2', label: '' }],
          },
        ],
      }),
    );
    expect(imported).not.toBeNull();
    const profile = imported as GameProfile;
    expect(profile.id.length).toBeGreaterThan(0);
    expect(profile.name).toBe('Imported');
    expect(profile.mode).toBe('aim-engine');
    expect(profile.aim.sensitivityX).toBe(10);
    expect(profile.aim.antiDeadzone).toBe(0.9);
    expect(profile.aim.responseCurve).toBe(5);
    expect(profile.aim.adsMultiplier).toBe(0.25);
    expect(profile.aim.smoothing).toBe(0.18);
    expect(profile.aim.holdMs).toBe(16);
    expect(profile.hudStyle).toEqual(createDefaultHudStyle());
    expect(profile.moveBindings).toEqual({
      up: '',
      down: '',
      left: '',
      right: '',
    });
    expect(profile.badges).toHaveLength(16);
    expect(profile.badges.find((badge) => badge.button === 'A')).toMatchObject({
      keyCode: 'KeyZ',
      label: 'Z',
      x: 100,
      y: 0,
    });
  });

  it('sanitizes non-finite aim values back to baseline', () => {
    const aim = sanitizeAimConfig({
      sensitivityX: Number.NaN,
      adsMultiplier: Number.POSITIVE_INFINITY,
      deadzoneShape: 'axial',
      adsToggle: true,
      mouseTargetStick: 'left',
    });
    expect(aim.sensitivityX).toBe(BASELINE_AIM.sensitivityX);
    expect(aim.adsMultiplier).toBe(BASELINE_AIM.adsMultiplier);
    expect(aim.deadzoneShape).toBe('axial');
    expect(aim.adsToggle).toBe(true);
    expect(aim.mouseTargetStick).toBe('left');
    expect(sanitizeProfile(null).id.length).toBeGreaterThan(0);
  });
});

describe('profile-store aim presets', () => {
  it('exports all seven genre presets with plain-English copy and valid ranges', () => {
    const expectedIds: AimPresetId[] = [
      'fps',
      'fps-tactical',
      'rpg',
      'survival-horror',
      'rts',
      'fighting',
      'custom',
    ];
    expect(AIM_PRESETS.map((preset) => preset.id).sort()).toEqual(
      [...expectedIds].sort(),
    );

    for (const preset of AIM_PRESETS) {
      expect(preset.label.trim().length).toBeGreaterThan(0);
      expect(preset.description.trim().length).toBeGreaterThan(0);
      const aim = preset.aim;
      expect(aim.sensitivityX).toBeGreaterThanOrEqual(
        PROFILE_LIMITS.sensitivity.min,
      );
      expect(aim.sensitivityX).toBeLessThanOrEqual(
        PROFILE_LIMITS.sensitivity.max,
      );
      expect(aim.sensitivityY).toBeGreaterThanOrEqual(
        PROFILE_LIMITS.sensitivity.min,
      );
      expect(aim.sensitivityY).toBeLessThanOrEqual(
        PROFILE_LIMITS.sensitivity.max,
      );
      expect(aim.adsMultiplier).toBeGreaterThanOrEqual(
        PROFILE_LIMITS.adsMultiplier.min,
      );
      expect(aim.adsMultiplier).toBeLessThanOrEqual(
        PROFILE_LIMITS.adsMultiplier.max,
      );
      expect(aim.antiDeadzone).toBeGreaterThanOrEqual(
        PROFILE_LIMITS.antiDeadzone.min,
      );
      expect(aim.antiDeadzone).toBeLessThanOrEqual(
        PROFILE_LIMITS.antiDeadzone.max,
      );
      expect(aim.noiseGate).toBeGreaterThanOrEqual(
        PROFILE_LIMITS.noiseGate.min,
      );
      expect(aim.noiseGate).toBeLessThanOrEqual(PROFILE_LIMITS.noiseGate.max);
      expect(aim.responseCurve).toBeGreaterThanOrEqual(
        PROFILE_LIMITS.responseCurve.min,
      );
      expect(aim.responseCurve).toBeLessThanOrEqual(
        PROFILE_LIMITS.responseCurve.max,
      );
      expect(aim.maxDelta).toBeGreaterThanOrEqual(PROFILE_LIMITS.maxDelta.min);
      expect(aim.maxDelta).toBeLessThanOrEqual(PROFILE_LIMITS.maxDelta.max);
      expect(typeof aim.smoothing).toBe('number');
      expect(typeof aim.holdMs).toBe('number');
      expect(aim.smoothing as number).toBeGreaterThanOrEqual(
        PROFILE_LIMITS.smoothing.min,
      );
      expect(aim.smoothing as number).toBeLessThanOrEqual(
        PROFILE_LIMITS.smoothing.max,
      );
      expect(aim.holdMs as number).toBeGreaterThanOrEqual(
        PROFILE_LIMITS.holdMs.min,
      );
      expect(aim.holdMs as number).toBeLessThanOrEqual(
        PROFILE_LIMITS.holdMs.max,
      );
      expect(['circular', 'axial']).toContain(aim.deadzoneShape);
      for (const value of Object.values(aim)) {
        if (typeof value === 'number') expect(Number.isFinite(value)).toBe(true);
      }
      expect(aim).not.toHaveProperty('disableUnadjustedMovement');
    }
  });

  it('uses the exact expected labels and values for each genre preset', () => {
    const byId = new Map(AIM_PRESETS.map((preset) => [preset.id, preset]));
    expect(byId.get('fps')).toMatchObject({
      label: 'FPS Snappy',
      aim: {
        ...BASELINE_PRESET_AIM,
        sensitivityX: 2.0,
        sensitivityY: 1.75,
        adsMultiplier: 1.2,
        antiDeadzone: 0.22,
        noiseGate: 0.15,
        responseCurve: 1.0,
        maxDelta: 18,
        smoothing: 0.15,
        holdMs: 14,
        deadzoneShape: 'circular',
      },
    });
    expect(byId.get('fps-tactical')).toMatchObject({
      label: 'FPS Tactical (Precision)',
      aim: {
        ...BASELINE_PRESET_AIM,
        sensitivityX: 1.55,
        sensitivityY: 1.35,
        adsMultiplier: 1.05,
        antiDeadzone: 0.2,
        noiseGate: 0.2,
        responseCurve: 1.12,
        maxDelta: 22,
        smoothing: 0.28,
        holdMs: 16,
        deadzoneShape: 'circular',
      },
    });
    expect(byId.get('rpg')).toMatchObject({
      label: 'RPG / Third-Person',
      aim: {
        ...BASELINE_PRESET_AIM,
        sensitivityX: 1.65,
        sensitivityY: 1.45,
        adsMultiplier: 1.1,
        antiDeadzone: 0.2,
        noiseGate: 0.18,
        responseCurve: 1.05,
        maxDelta: 20,
        smoothing: 0.22,
        holdMs: 18,
        deadzoneShape: 'circular',
      },
    });
    expect(byId.get('survival-horror')).toMatchObject({
      label: 'Survival Horror (Steady + ADS Boost)',
      aim: {
        ...BASELINE_PRESET_AIM,
        sensitivityX: 1.45,
        sensitivityY: 1.25,
        adsMultiplier: 1.25,
        antiDeadzone: 0.22,
        noiseGate: 0.2,
        responseCurve: 1.1,
        maxDelta: 22,
        smoothing: 0.25,
        holdMs: 18,
        deadzoneShape: 'circular',
      },
    });
    expect(byId.get('rts')).toMatchObject({
      label: 'RTS / Strategy (Quick Pan)',
      aim: {
        ...BASELINE_PRESET_AIM,
        sensitivityX: 2.1,
        sensitivityY: 2.1,
        adsMultiplier: 1.0,
        antiDeadzone: 0.18,
        noiseGate: 0.1,
        responseCurve: 0.95,
        maxDelta: 16,
        smoothing: 0.05,
        holdMs: 12,
        deadzoneShape: 'axial',
      },
    });
    expect(byId.get('fighting')).toMatchObject({
      label: 'Fighting / Action',
      aim: {
        ...BASELINE_PRESET_AIM,
        sensitivityX: 1.6,
        sensitivityY: 1.4,
        adsMultiplier: 1.0,
        antiDeadzone: 0.18,
        noiseGate: 0.2,
        responseCurve: 1.0,
        maxDelta: 20,
        smoothing: 0.15,
        holdMs: 14,
        deadzoneShape: 'circular',
      },
    });
    expect(byId.get('custom')).toMatchObject({
      label: 'Custom Baseline',
      aim: BASELINE_PRESET_AIM,
    });
  });

  it('applyAimPreset updates only aim and preserves keys, profile fields, and the input object', () => {
    const profile = createFpsWasdPreset('p1', 'My FPS');
    profile.mode = 'aim-engine';
    profile.hudVisible = false;
    profile.hudOpacity = 0.7;
    profile.hudStyle = {
      ...createDefaultHudStyle(),
      layoutMode: 'corner-fighter',
      theme: 'amber-gold',
    };
    profile.walkKeyCode = 'KeyX';
    profile.walkSpeed = 0.3;
    profile.matchUrlSlug = 'halo-infinite';
    profile.aim = { ...profile.aim, disableUnadjustedMovement: false };
    const before = JSON.parse(JSON.stringify(profile)) as GameProfile;

    const fpsAim = AIM_PRESETS.find((preset) => preset.id === 'fps')
      ?.aim as Omit<AimConfig, 'disableUnadjustedMovement'>;
    const result = applyAimPreset(profile, 'fps');
    expect(result).not.toBe(profile);
    expect(result.aim).not.toBe(profile.aim);
    expect(result.aim).toEqual({
      ...fpsAim,
      disableUnadjustedMovement: false,
    });
    expect(result.id).toBe('p1');
    expect(result.name).toBe('My FPS');
    expect(result.mode).toBe('aim-engine');
    expect(result.hudVisible).toBe(false);
    expect(result.hudOpacity).toBe(0.7);
    expect(result.hudStyle).toEqual(profile.hudStyle);
    expect(result.hudStyle).not.toBe(profile.hudStyle);
    expect(result.walkKeyCode).toBe('KeyX');
    expect(result.walkSpeed).toBe(0.3);
    expect(result.matchUrlSlug).toBe('halo-infinite');
    expect(result.badges).toEqual(before.badges);
    expect(result.moveBindings).toEqual(before.moveBindings);
    expect(result.badges).not.toBe(profile.badges);
    expect(result.moveBindings).not.toBe(profile.moveBindings);
    expect(profile).toEqual(before);

    const custom = applyAimPreset(profile, 'custom');
    expect(custom.aim).toEqual({
      ...BASELINE_PRESET_AIM,
      disableUnadjustedMovement: false,
    });
    expect(custom.badges).toEqual(before.badges);
    expect(custom.moveBindings).toEqual(before.moveBindings);
    expect(profile).toEqual(before);
  });

  it('applyAimPreset supports custom presets and preserves mapped keys and style', () => {
    const profile = createFpsWasdPreset('p2', 'Loadout');
    profile.aim = { ...profile.aim, disableUnadjustedMovement: false };
    const customPresets: CustomAimPreset[] = [
      {
        id: 'custom-abc',
        name: 'My Headshot Feel',
        aim: {
          ...BASELINE_PRESET_AIM,
          sensitivityX: 1.3,
          adsMultiplier: 1.45,
          deadzoneShape: 'axial',
        },
      },
    ];
    const result = applyAimPreset(profile, 'custom-abc', customPresets);
    expect(result.aim).toEqual({
      ...customPresets[0].aim,
      disableUnadjustedMovement: false,
    });
    expect(result.aim.adsMultiplier).toBe(1.45);
    expect(result.aim.deadzoneShape).toBe('axial');
    expect(result.badges).toEqual(profile.badges);
    expect(result.badges).not.toBe(profile.badges);
    expect(result.hudStyle).toEqual(profile.hudStyle);
    expect(result.walkSpeed).toBe(0.45);
  });
});

describe('profile-store custom presets, rename, and URL matching', () => {
  it('saves, updates, renames, and deletes custom aim presets immutably', () => {
    const base = loadStore(createMemoryStorage());
    const aim1: AimConfig = { ...BASELINE_AIM, sensitivityX: 1.9, adsMultiplier: 1.8 };
    const saved = saveCustomAimPreset(base, '  My Snappy  ', aim1);
    expect(saved).not.toBe(base);
    expect(base.customAimPresets).toEqual([]);
    expect(saved.customAimPresets).toHaveLength(1);
    const preset = saved.customAimPresets?.[0] as CustomAimPreset;
    expect(preset.name).toBe('My Snappy');
    expect(preset.id.length).toBeGreaterThan(0);
    expect(preset.aim.sensitivityX).toBe(1.9);
    expect(preset.aim.adsMultiplier).toBe(1.8);
    expect(preset.aim).not.toHaveProperty('disableUnadjustedMovement');
    expect(preset.aim.adsToggle).toBe(false);

    const updated = saveCustomAimPreset(saved, 'my snappy', {
      ...BASELINE_AIM,
      sensitivityX: 1.25,
      adsMultiplier: 99,
    });
    expect(updated.customAimPresets).toHaveLength(1);
    expect(updated.customAimPresets?.[0].id).toBe(preset.id);
    expect(updated.customAimPresets?.[0].aim.sensitivityX).toBe(1.25);
    expect(updated.customAimPresets?.[0].aim.adsMultiplier).toBe(2.5);

    expect(saveCustomAimPreset(saved, '   ', aim1)).toEqual(saved);

    const renamed = renameCustomAimPreset(saved, preset.id, '  New Name  ');
    expect(renamed.customAimPresets?.[0].name).toBe('New Name');
    expect(renamed.customAimPresets?.[0].aim).toEqual(preset.aim);
    expect(renameCustomAimPreset(saved, preset.id, '   ').customAimPresets?.[0].name).toBe(
      'My Snappy',
    );
    expect(renameCustomAimPreset(saved, 'missing', 'Other')).toEqual(saved);

    const deleted = deleteCustomAimPreset(saved, preset.id);
    expect(deleted.customAimPresets).toEqual([]);
    expect(deleteCustomAimPreset(saved, 'missing')).toEqual(saved);
    expect(saved.customAimPresets).toHaveLength(1);

    const second = saveCustomAimPreset(renamed, 'Another', aim1);
    expect(second.customAimPresets).toHaveLength(2);
    expect(second.customAimPresets?.[1].id).not.toBe(preset.id);
  });

  it('renames profiles cleanly and rejects empty names', () => {
    let store = loadStore(createMemoryStorage());
    store = upsertProfile(store, createDefaultProfile('p2', 'Second'));
    const renamed = renameProfile(store, 'p2', '  Precision Loadout  ');
    expect(renamed).not.toBe(store);
    expect(renamed.profiles.find((p) => p.id === 'p2')?.name).toBe(
      'Precision Loadout',
    );
    expect(store.profiles.find((p) => p.id === 'p2')?.name).toBe('Second');
    expect(renameProfile(store, 'p2', '   ')).toEqual(store);
    expect(renameProfile(store, 'missing', 'Name')).toEqual(store);
    expect(renamed.activeProfileId).toBe(store.activeProfileId);
  });

  it('finds profiles by case-insensitive URL slug substring', () => {
    let store = loadProfileStoreWithUrl();
    function loadProfileStoreWithUrl(): ProfileStore {
      let s = loadStore(createMemoryStorage());
      const halo = createDefaultProfile('p-halo', 'Halo');
      halo.matchUrlSlug = '  Halo-Infinite  ';
      const re = createDefaultProfile('p-re', 'Resident Evil');
      re.matchUrlSlug = 'resident-evil';
      s = upsertProfile(s, halo);
      s = upsertProfile(s, re);
      return s;
    }
    const halo = findProfileByUrl(
      store,
      'https://www.xbox.com/pt-BR/play/play?title=HALO-INFINITE',
    );
    expect(halo?.id).toBe('p-halo');
    const re = findProfileByUrl(
      store,
      'https://www.xbox.com/pt-BR/play/launch/resident-evil-4',
    );
    expect(re?.id).toBe('p-re');
    expect(findProfileByUrl(store, 'https://www.xbox.com/pt-BR/play')).toBeNull();
    expect(findProfileByUrl(store, '')).toBeNull();

    store = renameProfile(store, 'p-re', 'RE Renamed');
    expect(findProfileByUrl(store, 'resident-evil')?.name).toBe('RE Renamed');
  });

  it('formats chord and mouse/wheel binding labels', () => {
    expect(formatBindingLabel({ keyCode: 'Digit1', label: '1', modifiers: ['ctrl'] })).toBe(
      'Ctrl+1',
    );
    expect(formatBindingLabel({ keyCode: 'Digit1', label: 'Ctrl+1', modifiers: ['ctrl'] })).toBe(
      'Ctrl+1',
    );
    expect(
      formatBindingLabel({
        keyCode: 'Digit2',
        label: '2',
        modifiers: ['shift', 'alt'],
      }),
    ).toBe('Alt+Shift+2');
    expect(formatBindingLabel({ keyCode: 'Mouse4', label: 'Mouse4' })).toBe(
      'Mouse4',
    );
    expect(formatBindingLabel({ keyCode: 'WheelUp', label: 'WheelUp' })).toBe(
      'WheelUp',
    );
    expect(formatBindingLabel({ keyCode: '', label: '---' })).toBe('---');
    expect(formatBindingLabel({ keyCode: 'Space', label: '' })).toBe('Space');
  });
});
