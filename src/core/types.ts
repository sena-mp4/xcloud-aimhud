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
 * A HUD badge binds one Xbox button to a keyboard/mouse code.
 * x and y are viewport percentages in the 0..100 range.
 */
export interface KeyBadgeMapping {
  button: XboxButton;
  keyCode: string;
  label: string;
  x: number;
  y: number;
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
}

export type AimPresetId =
  | 'fps'
  | 'rpg'
  | 'rts'
  | 'survival-horror'
  | 'custom';

export type AimPreset = {
  id: AimPresetId;
  label: string;
  description: string;
  aim: Omit<AimConfig, 'disableUnadjustedMovement'>;
};

export interface GameProfile {
  id: string;
  name: string;
  mode?: EngineMode;
  aim: AimConfig;
  badges: KeyBadgeMapping[];
  hudVisible: boolean;
  hudOpacity: number;
  moveBindings?: MoveBindings;
}

export interface StickOutput {
  x: number;
  y: number;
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
  sensitivityX: 1,
  sensitivityY: 1,
  adsMultiplier: 0.6,
  antiDeadzone: 0.12,
  noiseGate: 0.4,
  responseCurve: 1.25,
  maxDelta: 45,
  disableUnadjustedMovement: true,
  smoothing: 0.25,
  holdMs: 24,
};

export const HUD_HOST_ID = 'xcloud-aimhud-host';
