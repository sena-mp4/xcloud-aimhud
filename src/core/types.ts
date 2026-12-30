export type XboxButton =
  | 'A'
  | 'B'
  | 'X'
  | 'Y'
  | 'LB'
  | 'RB'
  | 'LT'
  | 'RT'
  | 'LS'
  | 'RS'
  | 'View'
  | 'Menu'
  | 'DpadUp'
  | 'DpadDown'
  | 'DpadLeft'
  | 'DpadRight';

export type EngineMode = 'overlay-only' | 'aim-engine';

export type ModifierKey = 'ctrl' | 'alt' | 'shift';

export type DeadzoneShape = 'circular' | 'axial';

export type HudLayoutMode = 'bluestacks' | 'corner-fighter' | 'xbox-svg';

export type HudCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';

export type HudThemeId =
  | 'xbox-neon'
  | 'cyber-cyan'
  | 'crimson-arcade'
  | 'stealth-mono'
  | 'amber-gold';

export type HudButtonShape = 'rounded' | 'pill' | 'square';

export interface HudStyleConfig {
  layoutMode: HudLayoutMode;
  corner: HudCorner;
  buttonScale: number;
  theme: HudThemeId;
  shape: HudButtonShape;
  showInputHistory: boolean;
}

export interface InputBinding {
  keyCode: string;
  label: string;
  modifiers?: ModifierKey[];
  toggle?: boolean;
}

export interface MoveBindings {
  up: string;
  down: string;
  left: string;
  right: string;
}

export interface AimTelemetry {
  mode: EngineMode;
  pointerLocked: boolean;
  lockError: string | null;
  mouseEventsPerSec: number;
  rawDx: number;
  rawDy: number;
  stickX: number;
  stickY: number;
  gamepadInjected: boolean;
  unadjustedBlocked: boolean;
  adsActive?: boolean;
  eventSource?: 'pointerrawupdate' | 'mousemove';
  peakStick?: number;
  lastDtMs?: number;
}

/**
 * A HUD badge binds one Xbox button to a keyboard/mouse/wheel code,
 * optionally combined with modifier chords and extra bindings.
 * x and y are viewport percentages in the 0..100 range.
 */
export interface KeyBadgeMapping {
  button: XboxButton;
  keyCode: string;
  label: string;
  x: number;
  y: number;
  modifiers?: ModifierKey[];
  toggle?: boolean;
  extraBindings?: InputBinding[];
}

export interface AimConfig {
  sensitivityX: number;
  sensitivityY: number;
  adsMultiplier: number;
  antiDeadzone: number;
  noiseGate: number;
  responseCurve: number;
  maxDelta: number;
  disableUnadjustedMovement: boolean;
  smoothing?: number;
  holdMs?: number;
  deadzoneShape?: DeadzoneShape;
  adsAntiDeadzone?: number;
  adsToggle?: boolean;
  mouseTargetStick?: 'right' | 'left';
}

export type AimPresetId =
  | 'fps'
  | 'fps-tactical'
  | 'rpg'
  | 'survival-horror'
  | 'rts'
  | 'fighting'
  | 'custom';

export type AimPreset = {
  id: AimPresetId;
  label: string;
  description: string;
  aim: Omit<AimConfig, 'disableUnadjustedMovement'>;
};

export interface CustomAimPreset {
  id: string;
  name: string;
  description?: string;
  aim: Omit<AimConfig, 'disableUnadjustedMovement'>;
}

export interface GameProfile {
  id: string;
  name: string;
  mode?: EngineMode;
  aim: AimConfig;
  badges: KeyBadgeMapping[];
  hudVisible: boolean;
  hudOpacity: number;
  moveBindings?: MoveBindings;
  hudStyle?: HudStyleConfig;
  walkKeyCode?: string;
  walkSpeed?: number;
  matchUrlSlug?: string;
}

export interface StickOutput {
  x: number;
  y: number;
}

export interface InputHistoryEntry {
  id: number;
  button: XboxButton | 'LS';
  label: string;
  comboText: string;
  startedAt: number;
  endedAt: number | null;
  active: boolean;
}

export interface LiveHudState {
  pressedButtons: XboxButton[];
  leftStick: { x: number; y: number };
  rightStick: { x: number; y: number };
  triggers: { lt: number; rt: number };
  inputHistory: InputHistoryEntry[];
}

export const XBOX_BUTTONS: readonly XboxButton[] = [
  'A',
  'B',
  'X',
  'Y',
  'LB',
  'RB',
  'LT',
  'RT',
  'LS',
  'RS',
  'View',
  'Menu',
  'DpadUp',
  'DpadDown',
  'DpadLeft',
  'DpadRight',
];

export const DEFAULT_AIM_CONFIG: AimConfig = {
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

export const HUD_HOST_ID = 'xcloud-aimhud-host';
