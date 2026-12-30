import {
  createGamepadBridge,
  type GamepadBridge,
} from './core/gamepad-bridge';
import {
  applyAimPreset as applyAimPresetToProfile,
  createDefaultProfile,
  createFpsWasdPreset,
  deleteProfile as removeProfileFromStore,
  exportProfileJson as serializeProfile,
  generateProfileId,
  getActiveProfile,
  getDefaultBadges,
  importProfileJson as parseProfileJson,
  loadStore,
  saveStore,
  setActiveProfile,
  upsertProfile,
  type ProfileStore,
} from './core/profile-store';
import type { AimPresetId, AimTelemetry, GameProfile } from './core/types';
import { HudOverlay } from './hud/overlay';
import { SettingsPanel, type SettingsPanelHost } from './hud/settings-panel';

declare global {
  interface Window {
    __xcloudAimHudMounted?: boolean;
  }
}

const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'email',
  'password',
  'url',
  'tel',
  'number',
  'date',
  'datetime-local',
  'month',
  'time',
  'week',
]);

function boot(): void {
  let store: ProfileStore = loadStore();
  let activeProfile: GameProfile = getActiveProfile(store);
  let overlay: HudOverlay | null = null;
  let panel: SettingsPanel | null = null;
  let bridge: GamepadBridge | null = null;

  function uniqueProfileName(base: string): string {
    const taken = new Set(store.profiles.map((profile) => profile.name));
    const trimmed = base.slice(0, 60);
    if (!taken.has(trimmed)) return trimmed;
    let counter = 2;
    for (;;) {
      const suffix = ` ${counter}`;
      const candidate = `${base.slice(0, 60 - suffix.length)}${suffix}`;
      if (!taken.has(candidate)) return candidate;
      counter += 1;
    }
  }

  function commitStore(nextStore: ProfileStore): void {
    const previousMode = activeProfile.mode ?? 'overlay-only';
    store = saveStore(nextStore);
    activeProfile = getActiveProfile(store);
    const nextMode = activeProfile.mode ?? 'overlay-only';

    overlay?.updateProfile(activeProfile);
    bridge?.syncMode();
    bridge?.refresh();
    panel?.refresh();

    if (previousMode !== nextMode) {
      overlay?.showToast(
        nextMode === 'aim-engine'
          ? 'Virtual Aim Engine enabled. Click the game view or press F7 to capture the mouse.'
          : 'Overlay + Pointer Lock Fix enabled.',
      );
    }
  }

  overlay = new HudOverlay(activeProfile, {
    onProfileChange: (profile) => {
      commitStore(upsertProfile(store, profile));
    },
  });

  const host: SettingsPanelHost = {
    getStore: () => store,
    getProfile: () => activeProfile,
    updateProfile: (patch) => {
      const aim = patch.aim ? { ...patch.aim } : { ...activeProfile.aim };
      const badges = patch.badges
        ? patch.badges.map((badge) => ({ ...badge }))
        : activeProfile.badges;
      const moveBindings = patch.moveBindings
        ? { ...patch.moveBindings }
        : activeProfile.moveBindings
          ? { ...activeProfile.moveBindings }
          : undefined;
      const nextProfile: GameProfile = {
        ...activeProfile,
        ...patch,
        aim,
        badges,
        moveBindings,
      };
      commitStore(upsertProfile(store, nextProfile));
    },
    createProfile: () => {
      const taken = new Set(store.profiles.map((profile) => profile.name));
      let index = store.profiles.length + 1;
      while (taken.has(`Profile ${index}`)) index += 1;
      const profile = createDefaultProfile(
        generateProfileId(),
        `Profile ${index}`,
      );
      const next = setActiveProfile(
        upsertProfile(store, profile),
        profile.id,
      );
      commitStore(next);
    },
    duplicateProfile: () => {
      const clone: GameProfile = {
        ...activeProfile,
        id: generateProfileId(),
        name: uniqueProfileName(`${activeProfile.name} Copy`),
        aim: { ...activeProfile.aim },
        badges: activeProfile.badges.map((badge) => ({ ...badge })),
        moveBindings: activeProfile.moveBindings
          ? { ...activeProfile.moveBindings }
          : undefined,
      };
      const next = setActiveProfile(upsertProfile(store, clone), clone.id);
      commitStore(next);
    },
    deleteProfile: () => {
      commitStore(removeProfileFromStore(store, activeProfile.id));
    },
    resetBadgePositions: () => {
      const defaults = new Map(
        getDefaultBadges().map((badge) => [badge.button, badge]),
      );
      const badges = activeProfile.badges.map((badge) => {
        const fallback = defaults.get(badge.button);
        return fallback ? { ...badge, x: fallback.x, y: fallback.y } : { ...badge };
      });
      host.updateProfile({ badges });
    },
    clearAllKeys: () => {
      const badges = activeProfile.badges.map((badge) => ({
        ...badge,
        keyCode: '',
        label: '---',
      }));
      host.updateProfile({
        badges,
        moveBindings: { up: '', down: '', left: '', right: '' },
      });
    },
    loadFpsPreset: () => {
      const preset = createFpsWasdPreset();
      host.updateProfile({
        badges: preset.badges.map((badge) => ({ ...badge })),
        moveBindings: preset.moveBindings
          ? { ...preset.moveBindings }
          : { up: '', down: '', left: '', right: '' },
      });
    },
    applyAimPreset: (presetId: AimPresetId) => {
      const nextProfile = applyAimPresetToProfile(activeProfile, presetId);
      commitStore(upsertProfile(store, nextProfile));
    },
    selectProfile: (profileId) => {
      commitStore(setActiveProfile(store, profileId));
    },
    exportProfileJson: () => serializeProfile(activeProfile),
    importProfileJson: (text) => {
      const imported = parseProfileJson(text);
      if (!imported) return false;
      if (store.profiles.some((profile) => profile.id === imported.id)) {
        imported.id = generateProfileId();
      }
      const next = setActiveProfile(
        upsertProfile(store, imported),
        imported.id,
      );
      commitStore(next);
      return true;
    },
    getTelemetry: () => {
      const telemetry: AimTelemetry = bridge
        ? bridge.getTelemetry()
        : {
            mode: activeProfile.mode ?? 'overlay-only',
            pointerLocked: false,
            lockError: null,
            mouseEventsPerSec: 0,
            rawDx: 0,
            rawDy: 0,
            stickX: 0,
            stickY: 0,
            gamepadInjected: false,
            unadjustedBlocked: false,
          };
      return telemetry;
    },
    toast: (message) => {
      overlay?.showToast(message);
    },
  };

  panel = new SettingsPanel(
    overlay.getShadowRoot(),
    overlay.getPanelMount(),
    host,
  );

  function isTextEntryElement(target: EventTarget | null): boolean {
    if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
      return false;
    }
    if (target.isContentEditable) return true;
    const tag = target.tagName;
    if (tag === 'TEXTAREA') return true;
    if (tag === 'INPUT') {
      const type = (target as HTMLInputElement).type.toLowerCase();
      return TEXT_INPUT_TYPES.has(type);
    }
    return false;
  }

  function isTextEntryContext(event: KeyboardEvent): boolean {
    if (isTextEntryElement(event.target)) return true;
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    if (path.length > 0 && isTextEntryElement(path[0])) return true;
    if (isTextEntryElement(document.activeElement)) return true;
    const shadowActive = overlay?.getShadowRoot().activeElement ?? null;
    return isTextEntryElement(shadowActive);
  }

  function onShortcutKeyDown(event: KeyboardEvent): void {
    if (event.repeat) return;
    if (overlay?.isRebinding()) return;
    if (isTextEntryContext(event)) return;

    if (
      event.altKey &&
      !event.ctrlKey &&
      !event.metaKey &&
      event.code === 'KeyH'
    ) {
      event.preventDefault();
      event.stopImmediatePropagation();
      host.updateProfile({ hudVisible: !activeProfile.hudVisible });
      overlay?.showToast(
        activeProfile.hudVisible
          ? 'HUD shown.'
          : 'HUD hidden — press Alt+H to show it again.',
      );
      return;
    }

    if (event.code === 'F7') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if ((activeProfile.mode ?? 'overlay-only') !== 'aim-engine') {
        overlay?.showToast(
          'Aim engine is off. Press F8 to turn off Better xCloud Mouse & Keyboard, choose Virtual Aim Engine in Settings (F10), then press F7.',
        );
        return;
      }
      if (!bridge) return;
      if (bridge.isPointerLocked()) {
        bridge.exitPointerLock();
        overlay?.showToast('Pointer Lock released.');
        return;
      }
      void bridge.requestPointerLock().then((locked) => {
        overlay?.showToast(
          locked
            ? 'Pointer Lock active — press F7 to release.'
            : 'Pointer Lock request failed or was denied. Click the game view, then press F7.',
        );
      });
      return;
    }

    if (event.code === 'F9') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!overlay) return;
      const editing = overlay.toggleEditMode();
      overlay.showToast(
        editing
          ? 'Edit mode: drag badges to move · click a badge or L-Stick move slot to rebind · Esc cancels.'
          : 'Edit mode off.',
      );
      return;
    }

    if (event.code === 'F10') {
      event.preventDefault();
      event.stopImmediatePropagation();
      panel?.toggle();
    }
  }

  function resetInput(): void {
    bridge?.resetInput();
    overlay?.clearHighlights();
  }

  function onVisibilityChange(): void {
    if (document.visibilityState === 'hidden') resetInput();
  }

  window.addEventListener('keydown', onShortcutKeyDown, true);
  window.addEventListener('blur', resetInput);
  document.addEventListener('visibilitychange', onVisibilityChange);

  bridge = createGamepadBridge({
    getMode: () => activeProfile.mode ?? 'overlay-only',
    getAimConfig: () => activeProfile.aim,
    getBindings: () => activeProfile.badges,
    getMoveBindings: () => activeProfile.moveBindings,
    onActiveKeysChange: (keys) => {
      overlay?.setActiveKeys(keys);
    },
    onActiveButtonsChange: (buttons) => {
      overlay?.setActiveButtons(buttons);
    },
  });

  void overlay.mount();
}

if (!window.__xcloudAimHudMounted) {
  window.__xcloudAimHudMounted = true;
  boot();
}

export {};
