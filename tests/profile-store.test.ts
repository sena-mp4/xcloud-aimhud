import { describe, expect, it } from 'vitest';
import {
  STORAGE_KEY,
  createDefaultProfile,
  createFpsWasdPreset,
  createMemoryStorage,
  deleteProfile,
  exportProfileJson,
  getActiveProfile,
  importProfileJson,
  loadStore,
  saveStore,
  setActiveProfile,
  upsertProfile,
  type ProfileStore,
} from '../src/core/profile-store';
import {
  DEFAULT_AIM_CONFIG,
  XBOX_BUTTONS,
  type GameProfile,
} from '../src/core/types';

describe('profile-store defaults', () => {
  it('creates a blank default profile ready for user bindings', () => {
    const profile = createDefaultProfile();
    expect(profile.id).toBe('default-fps');
    expect(profile.name).toBe('FPS Default');
    expect(profile.mode).toBe('overlay-only');
    expect(profile.aim).toEqual({
      sensitivityX: 1,
      sensitivityY: 1,
      adsMultiplier: 0.6,
      antiDeadzone: 0.12,
      noiseGate: 0.4,
      responseCurve: 1.25,
      maxDelta: 45,
      disableUnadjustedMovement: true,
      holdMs: 24,
      smoothing: 0.25,
    });
    expect(profile.hudVisible).toBe(true);
    expect(profile.hudOpacity).toBe(0.85);
    expect(profile.moveBindings).toEqual({
      up: '',
      down: '',
      left: '',
      right: '',
    });
    expect(profile.badges).toHaveLength(16);

    const byButton = new Map(profile.badges.map((badge) => [badge.button, badge]));
    for (const button of XBOX_BUTTONS) {
      expect(byButton.has(button)).toBe(true);
    }
    for (const badge of profile.badges) {
      expect(badge.keyCode).toBe('');
      expect(badge.label).toBe('---');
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
    expect(preset.aim.holdMs).toBe(24);
    expect(preset.aim.smoothing).toBe(0.25);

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
    expect(loaded.profiles[0].aim).toEqual(DEFAULT_AIM_CONFIG);
  });

  it('clamps out-of-range values and repairs malformed fields', () => {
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
          },
          moveBindings: {
            up: ' KeyI ',
            down: 'KeyK',
            left: 42,
            right: '',
          },
          badges: [
            { button: 'A', keyCode: '', label: '', x: 150, y: -20 },
            { button: 'NotAButton', keyCode: 'KeyZ', label: 'Z', x: 10, y: 10 },
            { button: 'A', keyCode: 'KeyZ', label: 'Duplicate', x: 5, y: 5 },
            'garbage',
          ],
          hudVisible: 'maybe',
          hudOpacity: 12,
        },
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
      adsMultiplier: 2,
      antiDeadzone: 0.9,
      noiseGate: 0,
      responseCurve: 0.05,
      maxDelta: 1,
      disableUnadjustedMovement: true,
      smoothing: 0.95,
      holdMs: 120,
    });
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
    });
    expect(profile.badges.some((badge) => badge.keyCode === 'KeyZ')).toBe(false);
  });

  it('sanitizes legacy v0.1.0 profiles without moveBindings, smoothing, or holdMs', () => {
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
    expect(profile.aim.smoothing).toBe(0.25);
    expect(profile.aim.holdMs).toBe(24);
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
  });

  it('supports CRUD and keeps the active profile valid', () => {
    const memory = createMemoryStorage();
    let store = loadStore(memory);
    expect(store.profiles).toHaveLength(1);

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

    store = deleteProfile(store, 'p2');
    expect(store.profiles).toHaveLength(1);
    expect(store.activeProfileId).toBe('default-fps');

    store = deleteProfile(store, 'default-fps');
    expect(store.profiles).toHaveLength(1);
    expect(store.profiles[0].id).toBe('default-fps');
    expect(getActiveProfile(store).id).toBe('default-fps');
  });
});

describe('profile-store JSON import/export', () => {
  it('round-trips a profile through JSON', () => {
    const profile = createDefaultProfile('custom-id', 'Custom');
    profile.mode = 'aim-engine';
    profile.aim = { ...profile.aim, sensitivityX: 2.5, adsMultiplier: 0.4 };
    profile.moveBindings = {
      up: 'KeyI',
      down: 'KeyK',
      left: 'KeyJ',
      right: 'KeyL',
    };
    profile.badges[0] = {
      ...profile.badges[0],
      keyCode: 'KeyZ',
      label: 'Jump',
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
        aim: { sensitivityX: 500, antiDeadzone: 4, responseCurve: 99 },
        badges: [{ button: 'A', x: 500, y: -10, keyCode: 'KeyZ', label: '' }],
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
    expect(profile.aim.smoothing).toBe(0.25);
    expect(profile.aim.holdMs).toBe(24);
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
});
