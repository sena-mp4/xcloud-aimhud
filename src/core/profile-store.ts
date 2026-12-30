import {
  XBOX_BUTTONS,
  type AimConfig,
  type AimPreset,
  type AimPresetId,
  type EngineMode,
  type GameProfile,
  type KeyBadgeMapping,
  type MoveBindings,
  type XboxButton,
} from './types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface ProfileStore {
  version: 1;
  activeProfileId: string;
  profiles: GameProfile[];
}

export const STORAGE_KEY = 'xcloud-aimhud.profile-store.v1';

export const PROFILE_LIMITS = {
  sensitivity: { min: 0, max: 10 },
  adsMultiplier: { min: 0, max: 2 },
  antiDeadzone: { min: 0, max: 0.9 },
  noiseGate: { min: 0, max: 100 },
  responseCurve: { min: 0.05, max: 5 },
  maxDelta: { min: 1, max: 500 },
  smoothing: { min: 0, max: 0.95 },
  holdMs: { min: 0, max: 120 },
  hudOpacity: { min: 0, max: 1 },
} as const;

const BASELINE_AIM_CONFIG: AimConfig = {
  sensitivityX: 1.8,
  sensitivityY: 1.6,
  adsMultiplier: 0.6,
  antiDeadzone: 0.22,
  noiseGate: 0.2,
  responseCurve: 1.0,
  maxDelta: 18,
  smoothing: 0.1,
  holdMs: 32,
  disableUnadjustedMovement: true,
};

const EMPTY_MOVE_BINDINGS: MoveBindings = {
  up: '',
  down: '',
  left: '',
  right: '',
};
const EMPTY_BADGE_LABEL = '---';

const DEFAULT_BADGE_LAYOUT: ReadonlyArray<{
  button: XboxButton;
  x: number;
  y: number;
}> = [
  { button: 'A', x: 88, y: 82 },
  { button: 'B', x: 94, y: 72 },
  { button: 'X', x: 82, y: 72 },
  { button: 'Y', x: 88, y: 62 },
  { button: 'LB', x: 7, y: 62 },
  { button: 'RB', x: 72, y: 62 },
  { button: 'LT', x: 7, y: 72 },
  { button: 'RT', x: 72, y: 72 },
  { button: 'LS', x: 7, y: 82 },
  { button: 'RS', x: 72, y: 82 },
  { button: 'View', x: 7, y: 91 },
  { button: 'Menu', x: 60, y: 91 },
  { button: 'DpadUp', x: 18, y: 62 },
  { button: 'DpadDown', x: 18, y: 82 },
  { button: 'DpadLeft', x: 14, y: 72 },
  { button: 'DpadRight', x: 22, y: 72 },
];

const FPS_ACTION_KEYS: Partial<Record<XboxButton, string>> = {
  A: 'Space',
  B: 'ControlLeft',
  X: 'KeyR',
  Y: 'KeyQ',
  RB: 'KeyE',
  LB: 'ShiftLeft',
  LT: 'MouseRight',
  RT: 'MouseLeft',
  View: 'Tab',
  Menu: 'Escape',
  RS: 'KeyF',
  LS: 'KeyC',
};

const FPS_WASD_MOVE_BINDINGS: MoveBindings = {
  up: 'KeyW',
  down: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
};

function presetAim(
  overrides: Partial<Omit<AimConfig, 'disableUnadjustedMovement'>> = {},
): Omit<AimConfig, 'disableUnadjustedMovement'> {
  const { disableUnadjustedMovement: _ignored, ...baseline } =
    BASELINE_AIM_CONFIG;
  return { ...baseline, ...overrides };
}

export const AIM_PRESETS: AimPreset[] = [
  {
    id: 'fps',
    label: 'FPS (Fast & Snappy)',
    description:
      'Fast turns and quick flicks for shooters. Great when you want responsive 180s and snappy tracking.',
    aim: presetAim({
      sensitivityX: 2.2,
      sensitivityY: 1.9,
      adsMultiplier: 0.55,
      antiDeadzone: 0.24,
      noiseGate: 0.15,
      responseCurve: 0.95,
      maxDelta: 14,
      smoothing: 0.05,
      holdMs: 28,
    }),
  },
  {
    id: 'rpg',
    label: 'RPG / Third-Person (Balanced)',
    description:
      'Balanced turning with steady small moves for third-person adventures and role-playing games.',
    aim: presetAim({
      sensitivityX: 1.6,
      sensitivityY: 1.4,
      adsMultiplier: 0.65,
      antiDeadzone: 0.2,
      noiseGate: 0.2,
      responseCurve: 1.05,
      maxDelta: 20,
      smoothing: 0.15,
      holdMs: 32,
    }),
  },
  {
    id: 'survival-horror',
    label: 'Survival Horror (Steady & Heavy)',
    description:
      'Slower, heavier and more controlled for careful aiming and tense exploration.',
    aim: presetAim({
      sensitivityX: 1.3,
      sensitivityY: 1.15,
      adsMultiplier: 0.5,
      antiDeadzone: 0.18,
      noiseGate: 0.25,
      responseCurve: 1.15,
      maxDelta: 24,
      smoothing: 0.2,
      holdMs: 36,
    }),
  },
  {
    id: 'rts',
    label: 'RTS / Strategy (Quick Pan)',
    description:
      'Quick, wide cursor panning for real-time strategy and top-down management games.',
    aim: presetAim({
      sensitivityX: 2.0,
      sensitivityY: 2.0,
      adsMultiplier: 0.85,
      antiDeadzone: 0.2,
      noiseGate: 0.1,
      responseCurve: 1.0,
      maxDelta: 16,
      smoothing: 0.0,
      holdMs: 24,
    }),
  },
  {
    id: 'custom',
    label: 'Custom (Reset Baseline)',
    description:
      'Restores the responsive default aim feel so you can fine-tune every slider yourself.',
    aim: presetAim(),
  },
];

const KEY_LABELS: Record<string, string> = {
  Space: 'Space',
  Tab: 'Tab',
  Enter: 'Enter',
  Escape: 'Esc',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Insert: 'Insert',
  Home: 'Home',
  End: 'End',
  PageUp: 'Page Up',
  PageDown: 'Page Down',
  CapsLock: 'Caps Lock',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  ControlLeft: 'Left Ctrl',
  ControlRight: 'Right Ctrl',
  AltLeft: 'Left Alt',
  AltRight: 'Right Alt',
  MetaLeft: 'Left Meta',
  MetaRight: 'Right Meta',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  MouseLeft: 'Left Mouse',
  MouseRight: 'Right Mouse',
  MouseMiddle: 'Middle Mouse',
};

export function labelForKeyCode(code: string): string {
  const known = KEY_LABELS[code];
  if (known) return known;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit[0-9]$/.test(code)) return code.slice(5);
  if (/^Numpad[0-9]$/.test(code)) return `Num ${code.slice(6)}`;
  if (/^F\d{1,2}$/.test(code)) return code;
  return code || 'Unbound';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function cleanId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, 80);
  return trimmed.length > 0 ? trimmed : null;
}

function cleanName(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim().slice(0, 60);
  return trimmed.length > 0 ? trimmed : fallback;
}

export function generateProfileId(): string {
  return `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function getDefaultBadges(): KeyBadgeMapping[] {
  return DEFAULT_BADGE_LAYOUT.map(({ button, x, y }) => ({
    button,
    keyCode: '',
    label: EMPTY_BADGE_LABEL,
    x,
    y,
  }));
}

function getFpsWasdBadges(): KeyBadgeMapping[] {
  return getDefaultBadges().map((badge) => {
    const keyCode = FPS_ACTION_KEYS[badge.button];
    if (!keyCode) return badge;
    return {
      ...badge,
      keyCode,
      label: labelForKeyCode(keyCode),
    };
  });
}

export function createDefaultProfile(
  id = 'default-fps',
  name = 'FPS Default',
): GameProfile {
  return {
    id,
    name,
    mode: 'overlay-only',
    aim: { ...BASELINE_AIM_CONFIG },
    badges: getDefaultBadges(),
    moveBindings: { ...EMPTY_MOVE_BINDINGS },
    hudVisible: true,
    hudOpacity: 0.85,
  };
}

export function createFpsWasdPreset(
  id = 'fps-wasd',
  name = 'FPS WASD',
): GameProfile {
  return {
    id,
    name,
    mode: 'overlay-only',
    aim: { ...BASELINE_AIM_CONFIG },
    badges: getFpsWasdBadges(),
    moveBindings: { ...FPS_WASD_MOVE_BINDINGS },
    hudVisible: true,
    hudOpacity: 0.85,
  };
}

export function applyAimPreset(
  profile: GameProfile,
  presetId: AimPresetId,
): GameProfile {
  const preset =
    AIM_PRESETS.find((item) => item.id === presetId) ??
    AIM_PRESETS[AIM_PRESETS.length - 1];
  return {
    ...profile,
    aim: {
      ...preset.aim,
      disableUnadjustedMovement: profile.aim.disableUnadjustedMovement,
    },
    badges: profile.badges.map((badge) => ({ ...badge })),
    moveBindings: profile.moveBindings
      ? { ...profile.moveBindings }
      : profile.moveBindings,
  };
}

export function sanitizeAimConfig(raw: unknown): AimConfig {
  const source = isRecord(raw) ? raw : {};
  const fallback = BASELINE_AIM_CONFIG;

  return {
    sensitivityX: clamp(
      finiteNumber(source.sensitivityX, fallback.sensitivityX),
      PROFILE_LIMITS.sensitivity.min,
      PROFILE_LIMITS.sensitivity.max,
    ),
    sensitivityY: clamp(
      finiteNumber(source.sensitivityY, fallback.sensitivityY),
      PROFILE_LIMITS.sensitivity.min,
      PROFILE_LIMITS.sensitivity.max,
    ),
    adsMultiplier: clamp(
      finiteNumber(source.adsMultiplier, fallback.adsMultiplier),
      PROFILE_LIMITS.adsMultiplier.min,
      PROFILE_LIMITS.adsMultiplier.max,
    ),
    antiDeadzone: clamp(
      finiteNumber(source.antiDeadzone, fallback.antiDeadzone),
      PROFILE_LIMITS.antiDeadzone.min,
      PROFILE_LIMITS.antiDeadzone.max,
    ),
    noiseGate: clamp(
      finiteNumber(source.noiseGate, fallback.noiseGate),
      PROFILE_LIMITS.noiseGate.min,
      PROFILE_LIMITS.noiseGate.max,
    ),
    responseCurve: clamp(
      finiteNumber(source.responseCurve, fallback.responseCurve),
      PROFILE_LIMITS.responseCurve.min,
      PROFILE_LIMITS.responseCurve.max,
    ),
    maxDelta: clamp(
      finiteNumber(source.maxDelta, fallback.maxDelta),
      PROFILE_LIMITS.maxDelta.min,
      PROFILE_LIMITS.maxDelta.max,
    ),
    disableUnadjustedMovement:
      typeof source.disableUnadjustedMovement === 'boolean'
        ? source.disableUnadjustedMovement
        : fallback.disableUnadjustedMovement,
    smoothing: clamp(
      finiteNumber(source.smoothing, fallback.smoothing ?? 0.1),
      PROFILE_LIMITS.smoothing.min,
      PROFILE_LIMITS.smoothing.max,
    ),
    holdMs: clamp(
      finiteNumber(source.holdMs, fallback.holdMs ?? 32),
      PROFILE_LIMITS.holdMs.min,
      PROFILE_LIMITS.holdMs.max,
    ),
  };
}

function sanitizeBadges(raw: unknown): KeyBadgeMapping[] {
  const defaults = getDefaultBadges();
  const defaultsByButton = new Map<XboxButton, KeyBadgeMapping>(
    defaults.map((badge) => [badge.button, badge]),
  );
  const byButton = new Map<XboxButton, KeyBadgeMapping>();

  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (!isRecord(item)) continue;
      const button = item.button;
      if (
        typeof button !== 'string' ||
        !(XBOX_BUTTONS as readonly string[]).includes(button)
      ) {
        continue;
      }
      const typedButton = button as XboxButton;
      if (byButton.has(typedButton)) continue;
      const fallback = defaultsByButton.get(typedButton);
      if (!fallback) continue;

      const rawKeyCode =
        typeof item.keyCode === 'string' ? item.keyCode.trim().slice(0, 64) : '';
      const keyCode = rawKeyCode;
      const rawLabel =
        typeof item.label === 'string' ? item.label.trim().slice(0, 40) : '';
      const label = keyCode
        ? rawLabel || labelForKeyCode(keyCode)
        : EMPTY_BADGE_LABEL;

      byButton.set(typedButton, {
        button: typedButton,
        keyCode,
        label,
        x: clamp(
          finiteNumber(item.x, fallback.x),
          0,
          100,
        ),
        y: clamp(
          finiteNumber(item.y, fallback.y),
          0,
          100,
        ),
      });
    }
  }

  return XBOX_BUTTONS.map((button) => {
    const existing = byButton.get(button);
    if (existing) return existing;
    const fallback = defaultsByButton.get(button);
    return fallback
      ? { ...fallback }
      : { button, keyCode: '', label: EMPTY_BADGE_LABEL, x: 50, y: 50 };
  });
}

function sanitizeBindingString(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 64) : '';
}

function sanitizeMoveBindings(raw: unknown): MoveBindings {
  const source = isRecord(raw) ? raw : {};
  return {
    up: sanitizeBindingString(source.up),
    down: sanitizeBindingString(source.down),
    left: sanitizeBindingString(source.left),
    right: sanitizeBindingString(source.right),
  };
}

export function sanitizeProfile(
  raw: unknown,
  fallbackId = generateProfileId(),
): GameProfile {
  const source = isRecord(raw) ? raw : {};
  const fallback = createDefaultProfile(fallbackId);
  const id = cleanId(source.id) ?? fallbackId;
  const name = cleanName(source.name, fallback.name);

  const mode: EngineMode =
    source.mode === 'overlay-only' || source.mode === 'aim-engine'
      ? source.mode
      : 'overlay-only';

  return {
    id,
    name,
    mode,
    aim: sanitizeAimConfig(source.aim),
    badges: sanitizeBadges(source.badges),
    moveBindings: sanitizeMoveBindings(source.moveBindings),
    hudVisible:
      typeof source.hudVisible === 'boolean'
        ? source.hudVisible
        : fallback.hudVisible,
    hudOpacity: clamp(
      finiteNumber(source.hudOpacity, fallback.hudOpacity),
      PROFILE_LIMITS.hudOpacity.min,
      PROFILE_LIMITS.hudOpacity.max,
    ),
  };
}

export function createDefaultStore(): ProfileStore {
  const profile = createDefaultProfile();
  return {
    version: 1,
    activeProfileId: profile.id,
    profiles: [profile],
  };
}

export function sanitizeStore(raw: unknown): ProfileStore {
  const source = isRecord(raw) ? raw : {};
  const rawProfiles = Array.isArray(source.profiles) ? source.profiles : [];
  const seen = new Set<string>();
  const profiles: GameProfile[] = [];

  rawProfiles.forEach((item, index) => {
    const candidate = sanitizeProfile(
      item,
      index === 0 ? 'default-fps' : `profile-${index + 1}`,
    );
    let id = candidate.id;
    let suffix = 2;
    while (seen.has(id)) {
      id = `${candidate.id}-${suffix}`;
      suffix += 1;
    }
    candidate.id = id;
    seen.add(id);
    profiles.push(candidate);
  });

  if (profiles.length === 0) {
    return createDefaultStore();
  }

  const requestedActive =
    typeof source.activeProfileId === 'string'
      ? source.activeProfileId
      : '';
  const activeProfileId = seen.has(requestedActive)
    ? requestedActive
    : profiles[0].id;

  return {
    version: 1,
    activeProfileId,
    profiles,
  };
}

export function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      return map.has(key) ? (map.get(key) as string) : null;
    },
    setItem(key: string, value: string): void {
      map.set(key, String(value));
    },
  };
}

let cachedDefaultStorage: StorageLike | null = null;

function resolveStorage(storage?: StorageLike): StorageLike {
  if (storage) return storage;
  if (cachedDefaultStorage) return cachedDefaultStorage;

  if (typeof window !== 'undefined') {
    try {
      const local = window.localStorage;
      if (
        local &&
        typeof local.getItem === 'function' &&
        typeof local.setItem === 'function'
      ) {
        const probe = '__xcloud_aimhud_probe__';
        local.setItem(probe, '1');
        try {
          local.removeItem(probe);
        } catch {
          // Ignore cleanup failures on restricted storage implementations.
        }
        cachedDefaultStorage = local;
        return local;
      }
    } catch {
      // Privacy modes or sandboxed frames can throw on localStorage access.
    }
  }

  cachedDefaultStorage = createMemoryStorage();
  return cachedDefaultStorage;
}

export function loadStore(storage?: StorageLike): ProfileStore {
  try {
    const raw = resolveStorage(storage).getItem(STORAGE_KEY);
    if (!raw) return createDefaultStore();
    return sanitizeStore(JSON.parse(raw) as unknown);
  } catch {
    return createDefaultStore();
  }
}

export function saveStore(
  store: ProfileStore,
  storage?: StorageLike,
): ProfileStore {
  const sanitized = sanitizeStore(store);
  try {
    resolveStorage(storage).setItem(STORAGE_KEY, JSON.stringify(sanitized));
  } catch {
    // Storage failures must never break live gameplay.
  }
  return sanitized;
}

export function getActiveProfile(store: ProfileStore): GameProfile {
  const sanitized = sanitizeStore(store);
  return (
    sanitized.profiles.find(
      (profile) => profile.id === sanitized.activeProfileId,
    ) ?? sanitized.profiles[0]
  );
}

export function upsertProfile(
  store: ProfileStore,
  profile: GameProfile,
): ProfileStore {
  const base = sanitizeStore(store);
  const source: Record<string, unknown> = isRecord(profile) ? profile : {};
  const fallbackId = cleanId(source.id) ?? generateProfileId();
  const clean = sanitizeProfile({ ...source, id: fallbackId }, fallbackId);
  const existingIndex = base.profiles.findIndex(
    (item) => item.id === clean.id,
  );

  const profiles =
    existingIndex >= 0
      ? base.profiles.map((item, index) =>
          index === existingIndex ? clean : item,
        )
      : [...base.profiles, clean];

  return {
    version: 1,
    activeProfileId: base.activeProfileId,
    profiles,
  };
}

export function deleteProfile(
  store: ProfileStore,
  profileId: string,
): ProfileStore {
  const base = sanitizeStore(store);
  const profiles = base.profiles.filter((item) => item.id !== profileId);
  if (profiles.length === 0) {
    return createDefaultStore();
  }
  const activeProfileId = profiles.some(
    (item) => item.id === base.activeProfileId,
  )
    ? base.activeProfileId
    : profiles[0].id;
  return { version: 1, activeProfileId, profiles };
}

export function setActiveProfile(
  store: ProfileStore,
  profileId: string,
): ProfileStore {
  const base = sanitizeStore(store);
  if (!base.profiles.some((item) => item.id === profileId)) {
    return base;
  }
  return { ...base, activeProfileId: profileId };
}

export function exportProfileJson(profile: GameProfile): string {
  const source: Record<string, unknown> = isRecord(profile) ? profile : {};
  const fallbackId = cleanId(source.id) ?? generateProfileId();
  return JSON.stringify(
    sanitizeProfile({ ...source, id: fallbackId }, fallbackId),
    null,
    2,
  );
}

export function importProfileJson(json: string): GameProfile | null {
  try {
    const parsed = JSON.parse(json) as unknown;
    if (!isRecord(parsed)) return null;
    const fallbackId = cleanId(parsed.id) ?? generateProfileId();
    return sanitizeProfile({ ...parsed, id: fallbackId }, fallbackId);
  } catch {
    return null;
  }
}
