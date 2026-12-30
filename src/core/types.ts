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
}

export interface GameProfile {
  id: string;
  name: string;
  mode?: EngineMode;
  aim: AimConfig;
  badges: KeyBadgeMapping[];
  hudVisible: boolean;
  hudOpacity: number;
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
};

export const HUD_HOST_ID = 'xcloud-aimhud-host';
