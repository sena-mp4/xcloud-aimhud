import {
  XBOX_BUTTONS,
  type AimConfig,
  type AimPreset,
  type AimPresetId,
  type CustomAimPreset,
  type EngineMode,
  type GameProfile,
  type HudButtonShape,
  type HudCorner,
  type HudLayoutMode,
  type HudStyleConfig,
  type HudThemeId,
  type InputBinding,
  type KeyBadgeMapping,
  type ModifierKey,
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
  customAimPresets?: CustomAimPreset[];
}

export const STORAGE_KEY = 'xcloud-aimhud.profile-store.v1';
export const DEFAULT_WALK_SPEED = 0.45;

export const PROFILE_LIMITS = {
  sensitivity: { min: 0, max: 10 },
  adsMultiplier: { min: 0.25, max: 2.5 },
  antiDeadzone: { min: 0, max: 0.9 },
  noiseGate: { min: 0, max: 100 },
  responseCurve: { min: 0.05, max: 5 },
  maxDelta: { min: 1, max: 500 },
  smoothing: { min: 0, max: 0.95 },
  holdMs: { min: 0, max: 120 },
  hudOpacity: { min: 0, max: 1 },
  buttonScale: { min: 0.6, max: 1.8 },
  walkSpeed: { min: 0.2, max: 0.85 },
} as const;

const BASELINE_AIM_CONFIG: AimConfig = {
  sensitivityX: 1.75,
  sensitivityY: 1.55,
  adsMultiplier: 1.1,
  antiDeadzone: 0.2,
  noiseGate: 0.15,
  responseCurve: 1.02,
  maxDelta: 20,
  smoothing: 0.18,
  holdMs: 16,
  deadzoneShape: 'circular',
  adsAntiDeadzone: 0.2,
  adsToggle: false,
  mouseTargetStick: 'right',
  disableUnadjustedMovement: true,
};

const EMPTY_MOVE_BINDINGS: MoveBindings = {
  up: '',
  down: '',
  left: '',
  right: '',
};
const EMPTY_BADGE_LABEL = '---';

const MODIFIER_ORDER: readonly ModifierKey[] = ['ctrl', 'alt', 'shift'];

const MODIFIER_LABELS: Record<ModifierKey, string> = {
  ctrl: 'Ctrl',
  alt: 'Alt',
  shift: 'Shift',
};

const HUD_LAYOUT_MODES: readonly HudLayoutMode[] = [
  'bluestacks',
  'corner-fighter',
  'xbox-svg',
];

const HUD_CORNERS: readonly HudCorner[] = [
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
];

const HUD_THEMES: readonly HudThemeId[] = [
  'xbox-neon',
  'cyber-cyan',
  'crimson-arcade',
  'stealth-mono',
  'amber-gold',
];

const HUD_SHAPES: readonly HudButtonShape[] = ['rounded', 'pill', 'square'];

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
    label: 'FPS Snappy',
    description:
      'Responsive turns and quick flicks for shooters, with a gentle ADS boost so zoomed aim keeps up.',
    aim: presetAim({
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
    }),
  },
  {
    id: 'fps-tactical',
    label: 'FPS Tactical (Precision)',
    description:
      'Steadier, more controlled tracking for tactical shooters that reward precise micro-aim.',
    aim: presetAim({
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
    }),
  },
  {
    id: 'rpg',
    label: 'RPG / Third-Person',
    description:
      'Balanced turning and camera control for third-person adventures and role-playing games.',
    aim: presetAim({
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
    }),
  },
  {
    id: 'survival-horror',
    label: 'Survival Horror (Steady + ADS Boost)',
    description:
      'Controlled movement with strong ADS boost for tense exploration and careful aiming.',
    aim: presetAim({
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
    }),
  },
  {
    id: 'rts',
    label: 'RTS / Strategy (Quick Pan)',
    description:
      'Fast, wide cursor panning with an axial deadzone for real-time strategy and top-down games.',
    aim: presetAim({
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
    }),
  },
  {
    id: 'fighting',
    label: 'Fighting / Action',
    description:
      'Snappy, direct camera and menu movement tuned for fighting and fast action games.',
    aim: presetAim({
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
    }),
  },
  {
    id: 'custom',
    label: 'Custom Baseline',
    description:
      'Restores the balanced default aim feel so you can fine-tune every slider yourself.',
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
  Mouse4: 'Mouse4',
  Mouse5: 'Mouse5',
  MouseBack: 'Mouse4',
  MouseForward: 'Mouse5',
  WheelUp: 'WheelUp',
  WheelDown: 'WheelDown',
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

export function normalizeModifiers(raw: unknown): ModifierKey[] {
  if (!Array.isArray(raw)) return [];
  const found = new Set<ModifierKey>();
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const lower = item.trim().toLowerCase();
    if (lower === 'ctrl' || lower === 'alt' || lower === 'shift') {
      found.add(lower);
    }
  }
  return MODIFIER_ORDER.filter((modifier) => found.has(modifier));
}

export function formatModifierPrefix(
  modifiers?: readonly ModifierKey[],
): string {
  return normalizeModifiers(modifiers)
    .map((modifier) => MODIFIER_LABELS[modifier])
    .join('+');
}

function stripLeadingModifierPrefixes(text: string): string {
  let result = text.trim();
  let changed = true;
  while (changed) {
    changed = false;
    const lower = result.toLowerCase();
    for (const modifier of MODIFIER_ORDER) {
      const token = `${MODIFIER_LABELS[modifier].toLowerCase()}+`;
      if (lower.startsWith(token)) {
        result = result.slice(token.length).trim();
        changed = true;
        break;
      }
    }
  }
  return result;
}

export function formatBindingLabel(binding: {
  keyCode?: string;
  label?: string;
  modifiers?: readonly ModifierKey[];
}): string {
  const keyCode =
    typeof binding.keyCode === 'string' ? binding.keyCode.trim() : '';
  if (!keyCode) return EMPTY_BADGE_LABEL;
  const prefix = formatModifierPrefix(binding.modifiers);
  const rawLabel =
    typeof binding.label === 'string' ? binding.label.trim() : '';
  const fallback = labelForKeyCode(keyCode);
  if (!prefix) {
    return rawLabel && rawLabel !== EMPTY_BADGE_LABEL ? rawLabel : fallback;
  }
  const stripped = stripLeadingModifierPrefixes(
    rawLabel && rawLabel !== EMPTY_BADGE_LABEL ? rawLabel : fallback,
  );
  const base = stripped || fallback;
  return `${prefix}+${base}`;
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

function sanitizeBindingString(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 64) : '';
}

export function generateProfileId(): string {
  return `profile-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function generateCustomPresetId(existingIds: ReadonlySet<string>): string {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const candidate = `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    if (!existingIds.has(candidate)) return candidate;
  }
  return `custom-${Date.now().toString(36)}-${existingIds.size + 1}`;
}

export function createDefaultHudStyle(): HudStyleConfig {
  return {
    layoutMode: 'bluestacks',
    corner: 'bottom-left',
    buttonScale: 1.0,
    theme: 'xbox-neon',
    shape: 'rounded',
    showInputHistory: true,
  };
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
    hudStyle: createDefaultHudStyle(),
    walkKeyCode: '',
    walkSpeed: DEFAULT_WALK_SPEED,
    matchUrlSlug: '',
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
    hudStyle: createDefaultHudStyle(),
    walkKeyCode: '',
    walkSpeed: DEFAULT_WALK_SPEED,
    matchUrlSlug: '',
  };
}

function cloneBinding(binding: InputBinding): InputBinding {
  return {
    keyCode: binding.keyCode,
    label: binding.label,
    ...(binding.modifiers && binding.modifiers.length > 0
      ? { modifiers: [...binding.modifiers] }
      : {}),
    ...(binding.toggle ? { toggle: true } : {}),
  };
}

function cloneBadge(badge: KeyBadgeMapping): KeyBadgeMapping {
  return {
    ...badge,
    ...(badge.modifiers && badge.modifiers.length > 0
      ? { modifiers: [...badge.modifiers] }
      : {}),
    ...(badge.extraBindings && badge.extraBindings.length > 0
      ? { extraBindings: badge.extraBindings.map(cloneBinding) }
      : {}),
  };
}

function cloneHudStyle(style: HudStyleConfig): HudStyleConfig {
  return { ...style };
}

export function applyAimPreset(
  profile: GameProfile,
  presetId: AimPresetId | string,
  customPresets: CustomAimPreset[] = [],
): GameProfile {
  const builtIn = AIM_PRESETS.find((item) => item.id === presetId);
  const custom = builtIn
    ? undefined
    : customPresets.find((item) => item.id === presetId);
  const preset =
    builtIn ??
    custom ??
    AIM_PRESETS[AIM_PRESETS.length - 1];
  const aim = sanitizeAimConfig({
    ...preset.aim,
    disableUnadjustedMovement: profile.aim.disableUnadjustedMovement,
  });
  return {
    ...profile,
    aim,
    badges: profile.badges.map(cloneBadge),
    moveBindings: profile.moveBindings
      ? { ...profile.moveBindings }
      : profile.moveBindings,
    hudStyle: profile.hudStyle
      ? cloneHudStyle(profile.hudStyle)
      : profile.hudStyle,
  };
}

export function sanitizeAimConfig(raw: unknown): AimConfig {
  const source = isRecord(raw) ? raw : {};
  const fallback = BASELINE_AIM_CONFIG;

  const antiDeadzone = clamp(
    finiteNumber(source.antiDeadzone, fallback.antiDeadzone),
    PROFILE_LIMITS.antiDeadzone.min,
    PROFILE_LIMITS.antiDeadzone.max,
  );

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
    antiDeadzone,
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
      finiteNumber(source.smoothing, fallback.smoothing ?? 0.18),
      PROFILE_LIMITS.smoothing.min,
      PROFILE_LIMITS.smoothing.max,
    ),
    holdMs: clamp(
      finiteNumber(source.holdMs, fallback.holdMs ?? 16),
      PROFILE_LIMITS.holdMs.min,
      PROFILE_LIMITS.holdMs.max,
    ),
    deadzoneShape: source.deadzoneShape === 'axial' ? 'axial' : 'circular',
    adsAntiDeadzone: clamp(
      finiteNumber(source.adsAntiDeadzone, antiDeadzone),
      PROFILE_LIMITS.antiDeadzone.min,
      PROFILE_LIMITS.antiDeadzone.max,
    ),
    adsToggle: typeof source.adsToggle === 'boolean' ? source.adsToggle : false,
    mouseTargetStick: source.mouseTargetStick === 'left' ? 'left' : 'right',
  };
}

function sanitizeExtraBinding(raw: unknown): InputBinding | null {
  if (!isRecord(raw)) return null;
  const keyCode = sanitizeBindingString(raw.keyCode);
  if (!keyCode) return null;
  const modifiers = normalizeModifiers(raw.modifiers);
  const rawLabel =
    typeof raw.label === 'string' ? raw.label.trim().slice(0, 40) : '';
  const label = formatBindingLabel({
    keyCode,
    label: rawLabel,
    modifiers,
  });
  return {
    keyCode,
    label,
    ...(modifiers.length > 0 ? { modifiers } : {}),
    ...(raw.toggle === true ? { toggle: true } : {}),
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

      const keyCode = sanitizeBindingString(item.keyCode);
      const modifiers = normalizeModifiers(item.modifiers);
      const rawLabel =
        typeof item.label === 'string' ? item.label.trim().slice(0, 40) : '';
      const label = keyCode
        ? formatBindingLabel({ keyCode, label: rawLabel, modifiers })
        : EMPTY_BADGE_LABEL;

      const extraBindings: InputBinding[] = [];
      if (Array.isArray(item.extraBindings)) {
        for (const extra of item.extraBindings) {
          const binding = sanitizeExtraBinding(extra);
          if (binding && extraBindings.length < 8) extraBindings.push(binding);
        }
      }

      byButton.set(typedButton, {
        button: typedButton,
        keyCode,
        label,
        x: clamp(finiteNumber(item.x, fallback.x), 0, 100),
        y: clamp(finiteNumber(item.y, fallback.y), 0, 100),
        ...(modifiers.length > 0 ? { modifiers } : {}),
        ...(item.toggle === true ? { toggle: true } : {}),
        ...(extraBindings.length > 0 ? { extraBindings } : {}),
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

function sanitizeMoveBindings(raw: unknown): MoveBindings {
  const source = isRecord(raw) ? raw : {};
  return {
    up: sanitizeBindingString(source.up),
    down: sanitizeBindingString(source.down),
    left: sanitizeBindingString(source.left),
    right: sanitizeBindingString(source.right),
  };
}

export function sanitizeHudStyle(raw: unknown): HudStyleConfig {
  const source = isRecord(raw) ? raw : {};
  const defaults = createDefaultHudStyle();
  const layoutMode = HUD_LAYOUT_MODES.includes(
    source.layoutMode as HudLayoutMode,
  )
    ? (source.layoutMode as HudLayoutMode)
    : defaults.layoutMode;
  const corner = HUD_CORNERS.includes(source.corner as HudCorner)
    ? (source.corner as HudCorner)
    : defaults.corner;
  const theme = HUD_THEMES.includes(source.theme as HudThemeId)
    ? (source.theme as HudThemeId)
    : defaults.theme;
  const shape = HUD_SHAPES.includes(source.shape as HudButtonShape)
    ? (source.shape as HudButtonShape)
    : defaults.shape;
  return {
    layoutMode,
    corner,
    buttonScale: clamp(
      finiteNumber(source.buttonScale, defaults.buttonScale),
      PROFILE_LIMITS.buttonScale.min,
      PROFILE_LIMITS.buttonScale.max,
    ),
    theme,
    shape,
    showInputHistory:
      typeof source.showInputHistory === 'boolean'
        ? source.showInputHistory
        : defaults.showInputHistory,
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
    hudStyle: sanitizeHudStyle(source.hudStyle),
    walkKeyCode: sanitizeBindingString(source.walkKeyCode),
    walkSpeed: clamp(
      finiteNumber(source.walkSpeed, DEFAULT_WALK_SPEED),
      PROFILE_LIMITS.walkSpeed.min,
      PROFILE_LIMITS.walkSpeed.max,
    ),
    matchUrlSlug: sanitizeBindingString(source.matchUrlSlug).slice(0, 80),
  };
}

function sanitizeCustomAimPresets(raw: unknown): CustomAimPreset[] {
  if (!Array.isArray(raw)) return [];
  const builtInIds = new Set<string>(AIM_PRESETS.map((preset) => preset.id));
  const seen = new Set<string>();
  const result: CustomAimPreset[] = [];

  raw.forEach((item, index) => {
    if (!isRecord(item)) return;
    const name = cleanName(item.name, '');
    if (!name) return;
    let id = cleanId(item.id) ?? `custom-${index + 1}`;
    if (builtInIds.has(id)) id = `${id}-custom`;
    let candidate = id;
    let suffix = 2;
    while (seen.has(candidate)) {
      candidate = `${id}-${suffix}`;
      suffix += 1;
    }
    seen.add(candidate);

    const fullAim = sanitizeAimConfig(item.aim);
    const { disableUnadjustedMovement: _ignored, ...aim } = fullAim;
    const description =
      typeof item.description === 'string' && item.description.trim()
        ? item.description.trim().slice(0, 160)
        : undefined;

    result.push({
      id: candidate,
      name,
      ...(description ? { description } : {}),
      aim,
    });
  });

  return result;
}

export function createDefaultStore(): ProfileStore {
  const profile = createDefaultProfile();
  return {
    version: 1,
    activeProfileId: profile.id,
    profiles: [profile],
    customAimPresets: [],
  };
}

export function sanitizeStore(raw: unknown): ProfileStore {
  const source = isRecord(raw) ? raw : {};
  const rawProfiles = Array.isArray(source.profiles) ? source.profiles : [];
  const seen = new Set<string>();
  const profiles: GameProfile[] = [];
  const customAimPresets = sanitizeCustomAimPresets(source.customAimPresets);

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
    const fallbackStore = createDefaultStore();
    return { ...fallbackStore, customAimPresets };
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
    customAimPresets,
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
    ...base,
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
    return { ...createDefaultStore(), customAimPresets: base.customAimPresets };
  }
  const activeProfileId = profiles.some(
    (item) => item.id === base.activeProfileId,
  )
    ? base.activeProfileId
    : profiles[0].id;
  return { ...base, activeProfileId, profiles };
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

export function renameProfile(
  store: ProfileStore,
  profileId: string,
  newName: string,
): ProfileStore {
  const base = sanitizeStore(store);
  const clean = typeof newName === 'string' ? newName.trim().slice(0, 60) : '';
  if (!clean) return base;
  if (!base.profiles.some((profile) => profile.id === profileId)) {
    return base;
  }
  return {
    ...base,
    profiles: base.profiles.map((profile) =>
      profile.id === profileId ? { ...profile, name: clean } : profile,
    ),
  };
}

export function findProfileByUrl(
  store: ProfileStore,
  url: string,
): GameProfile | null {
  if (typeof url !== 'string' || !url.trim()) return null;
  const base = sanitizeStore(store);
  const haystack = url.toLowerCase();
  for (const profile of base.profiles) {
    const slug = (profile.matchUrlSlug ?? '').trim().toLowerCase();
    if (slug && haystack.includes(slug)) return profile;
  }
  return null;
}

export function saveCustomAimPreset(
  store: ProfileStore,
  name: string,
  aim: AimConfig,
): ProfileStore {
  const base = sanitizeStore(store);
  const clean = typeof name === 'string' ? name.trim().slice(0, 60) : '';
  if (!clean) return base;

  const fullAim = sanitizeAimConfig(aim);
  const { disableUnadjustedMovement: _ignored, ...presetAim } = fullAim;
  const existingList = base.customAimPresets ?? [];
  const existing = existingList.find(
    (preset) => preset.name.toLowerCase() === clean.toLowerCase(),
  );
  if (existing) {
    return {
      ...base,
      customAimPresets: existingList.map((preset) =>
        preset.id === existing.id
          ? { ...preset, name: clean, aim: presetAim }
          : preset,
      ),
    };
  }

  const usedIds = new Set<string>([
    ...AIM_PRESETS.map((preset) => preset.id),
    ...existingList.map((preset) => preset.id),
  ]);
  const id = generateCustomPresetId(usedIds);
  return {
    ...base,
    customAimPresets: [...existingList, { id, name: clean, aim: presetAim }],
  };
}

export function renameCustomAimPreset(
  store: ProfileStore,
  presetId: string,
  newName: string,
): ProfileStore {
  const base = sanitizeStore(store);
  const clean = typeof newName === 'string' ? newName.trim().slice(0, 60) : '';
  if (!clean) return base;
  const existingList = base.customAimPresets ?? [];
  if (!existingList.some((preset) => preset.id === presetId)) return base;
  return {
    ...base,
    customAimPresets: existingList.map((preset) =>
      preset.id === presetId ? { ...preset, name: clean } : preset,
    ),
  };
}

export function deleteCustomAimPreset(
  store: ProfileStore,
  presetId: string,
): ProfileStore {
  const base = sanitizeStore(store);
  const existingList = base.customAimPresets ?? [];
  if (!existingList.some((preset) => preset.id === presetId)) return base;
  return {
    ...base,
    customAimPresets: existingList.filter((preset) => preset.id !== presetId),
  };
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
