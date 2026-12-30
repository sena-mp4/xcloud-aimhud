import {
  AIM_PRESETS,
  DEFAULT_WALK_SPEED,
  PROFILE_LIMITS,
  createDefaultHudStyle,
  formatBindingLabel,
  type ProfileStore,
} from '../core/profile-store';
import type {
  AimConfig,
  AimPresetId,
  AimTelemetry,
  EngineMode,
  GameProfile,
  HudButtonShape,
  HudCorner,
  HudLayoutMode,
  HudStyleConfig,
  HudThemeId,
  InputBinding,
  KeyBadgeMapping,
  ModifierKey,
  MoveBindings,
  XboxButton,
} from '../core/types';
import {
  createCurveGraph,
  createStickRadar,
  updateCurveGraph,
  updateStickRadar,
} from './aim-visuals';

export interface SettingsPanelHost {
  getStore(): ProfileStore;
  getProfile(): GameProfile;
  updateProfile(patch: Partial<GameProfile>): void;
  createProfile(): void;
  duplicateProfile(): void;
  deleteProfile(): void;
  renameProfile(name: string): void;
  resetBadgePositions(): void;
  clearAllKeys(): void;
  loadFpsPreset(): void;
  applyAimPreset(presetId: string): void;
  saveCustomAimPreset(name: string): void;
  renameCustomAimPreset(presetId: string, newName: string): void;
  deleteCustomAimPreset(presetId: string): void;
  selectProfile(profileId: string): void;
  exportProfileJson(): string;
  importProfileJson(text: string): boolean;
  getTelemetry(): AimTelemetry;
  toast(message: string): void;
}

type TabId = 'aim' | 'keys' | 'hud' | 'profiles' | 'diagnostics';

type AimNumericKey =
  | 'sensitivityX'
  | 'sensitivityY'
  | 'adsMultiplier'
  | 'antiDeadzone'
  | 'adsAntiDeadzone'
  | 'noiseGate'
  | 'responseCurve'
  | 'maxDelta'
  | 'smoothing'
  | 'holdMs';

type SliderKey =
  | AimNumericKey
  | 'turnSpeed'
  | 'hudOpacity'
  | 'buttonScale'
  | 'walkSpeed';

type TelemetryKey =
  | 'mode'
  | 'pointerLocked'
  | 'lockError'
  | 'mouseEventsPerSec'
  | 'rawDxDy'
  | 'stickXy'
  | 'gamepadInjected'
  | 'unadjustedBlocked'
  | 'adsActive'
  | 'eventSource'
  | 'peakStick'
  | 'lastDtMs';

type MoveDirection = keyof MoveBindings;

type CaptureTarget =
  | { kind: 'primary'; button: XboxButton }
  | { kind: 'extra'; button: XboxButton; index: number }
  | { kind: 'move'; direction: MoveDirection }
  | { kind: 'walk' };

interface CaptureState {
  target: CaptureTarget;
}

type PresetEditorMode =
  | { type: 'save' }
  | { type: 'rename'; presetId: string }
  | null;

interface SliderDefinition {
  key: SliderKey;
  id: string;
  label: string;
  group: 'basic' | 'advanced' | 'hud' | 'walk';
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  description: string;
  fallback?: number;
}

const TELEMETRY_POLL_MS = 66;
const DEFAULT_TURN_SPEED = 1.75;
const DEFAULT_SENSITIVITY_RATIO = 1.55 / 1.75;
const DEFAULT_SMOOTHING = 0.18;
const DEFAULT_HOLD_MS = 16;
const EMPTY_MOVE_BINDINGS: MoveBindings = {
  up: '',
  down: '',
  left: '',
  right: '',
};
const MOVE_DIRECTIONS: readonly MoveDirection[] = [
  'up',
  'down',
  'left',
  'right',
];
const MOVE_DIRECTION_LABELS: Record<MoveDirection, string> = {
  up: 'L-Stick Up',
  down: 'L-Stick Down',
  left: 'L-Stick Left',
  right: 'L-Stick Right',
};
const SLIDER_READOUT_FORMAT = {
  decimal: (value: number): string => value.toFixed(2),
  times: (value: number): string => `${value.toFixed(2)}x`,
  percent: (value: number): string => `${Math.round(value * 100)}%`,
  integer: (value: number): string => String(Math.round(value)),
  ms: (value: number): string => `${Math.round(value)} ms`,
};

const MODE_EXPLANATION =
  'overlay-only shows the HUD and fixes mouse locking. aim-engine turns mouse movement into the virtual gamepad so the aim controls below take effect.';

const OVERLAY_ONLY_BANNER_HTML = `
  <div class="xah-banner-title">Aim controls are inactive in overlay-only mode</div>
  <div class="xah-banner-text">To turn on mouse aim, follow these 3 steps:</div>
  <ol class="xah-banner-steps">
    <li>Press <kbd>F8</kbd> to turn off Better xCloud <strong>Mouse &amp; Keyboard</strong>.</li>
    <li>Switch <strong>Engine mode</strong> to <strong>aim-engine</strong> (Virtual Aim Engine).</li>
    <li>Press <kbd>F7</kbd> to lock the mouse and start aiming.</li>
  </ol>
`;

const AIM_ENGINE_BANNER_HTML = `
  <div class="xah-banner-title"><span class="xah-banner-dot"></span>aim-engine is active</div>
  <div class="xah-banner-text">Click the game view or press <kbd>F7</kbd> to lock the mouse. The aim controls below are live.</div>
`;

const SLIDER_DEFINITIONS: readonly SliderDefinition[] = [
  {
    key: 'turnSpeed',
    id: 'xah-turn-speed',
    label: 'Turn Speed',
    group: 'basic',
    ...PROFILE_LIMITS.sensitivity,
    step: 0.05,
    format: SLIDER_READOUT_FORMAT.decimal,
    fallback: DEFAULT_TURN_SPEED,
    description:
      'Left/right and up/down turning speed together. Higher = faster turn; lower = slower, more precise aim.',
  },
  {
    key: 'adsMultiplier',
    id: 'xah-ads-multiplier',
    label: 'ADS Speed / Boost',
    group: 'basic',
    ...PROFILE_LIMITS.adsMultiplier,
    step: 0.05,
    format: SLIDER_READOUT_FORMAT.times,
    description:
      'Above 1.0x boosts aim speed while zooming to fix slow Xbox ADS. Below 1.0x slows zoomed aim; 1.0x keeps it even.',
  },
  {
    key: 'antiDeadzone',
    id: 'xah-anti-deadzone',
    label: 'Stuck-Camera Fix (Anti-deadzone)',
    group: 'basic',
    ...PROFILE_LIMITS.antiDeadzone,
    step: 0.01,
    format: SLIDER_READOUT_FORMAT.decimal,
    description:
      'Minimum push sent to the game so slow mouse moves still turn the camera. Tiny inputs now ramp in smoothly instead of jumping.',
  },
  {
    key: 'smoothing',
    id: 'xah-smoothing',
    label: 'Smoothness (1€ Filter)',
    group: 'basic',
    ...PROFILE_LIMITS.smoothing,
    step: 0.05,
    format: SLIDER_READOUT_FORMAT.decimal,
    fallback: DEFAULT_SMOOTHING,
    description:
      'One Euro Filter smoothing: calm steady aim with crisp, low-lag flicks. Higher = smoother; 0 = instant raw input.',
  },
  {
    key: 'sensitivityX',
    id: 'xah-sensitivity-x',
    label: 'Sensitivity X',
    group: 'advanced',
    ...PROFILE_LIMITS.sensitivity,
    step: 0.05,
    format: SLIDER_READOUT_FORMAT.decimal,
    description:
      'Left/right turning speed by itself. Higher = faster turn; lower = slower, more precise turn.',
  },
  {
    key: 'sensitivityY',
    id: 'xah-sensitivity-y',
    label: 'Sensitivity Y',
    group: 'advanced',
    ...PROFILE_LIMITS.sensitivity,
    step: 0.05,
    format: SLIDER_READOUT_FORMAT.decimal,
    description:
      'Up/down look speed by itself. Higher = faster look; lower = steadier vertical aim.',
  },
  {
    key: 'adsAntiDeadzone',
    id: 'xah-ads-anti-deadzone',
    label: 'ADS Anti-deadzone',
    group: 'advanced',
    ...PROFILE_LIMITS.antiDeadzone,
    step: 0.01,
    format: SLIDER_READOUT_FORMAT.decimal,
    description:
      'Anti-deadzone used only while aiming down sights (LT). Lets zoomed aim use a different minimum push than hipfire.',
  },
  {
    key: 'noiseGate',
    id: 'xah-noise-gate',
    label: 'Noise gate',
    group: 'advanced',
    ...PROFILE_LIMITS.noiseGate,
    step: 0.05,
    format: SLIDER_READOUT_FORMAT.decimal,
    description:
      'Ignores tiny accidental jitter when your hand rests still. Raise if the camera shakes while still; lower if very slow drags drop out.',
  },
  {
    key: 'responseCurve',
    id: 'xah-response-curve',
    label: 'Response curve',
    group: 'advanced',
    ...PROFILE_LIMITS.responseCurve,
    step: 0.05,
    format: SLIDER_READOUT_FORMAT.decimal,
    description:
      'Changes the feel of small moves and fast flicks. Higher = calmer small moves and faster big flicks; 1 = straight/linear.',
  },
  {
    key: 'maxDelta',
    id: 'xah-max-delta',
    label: 'Max delta',
    group: 'advanced',
    ...PROFILE_LIMITS.maxDelta,
    step: 1,
    format: SLIDER_READOUT_FORMAT.integer,
    description:
      'Fastest mouse flick mapped to full stick speed. Lower = reaches full turn speed sooner; higher = needs bigger swipes.',
  },
  {
    key: 'holdMs',
    id: 'xah-hold-ms',
    label: 'Hold time (ms)',
    group: 'advanced',
    ...PROFILE_LIMITS.holdMs,
    step: 2,
    format: SLIDER_READOUT_FORMAT.ms,
    fallback: DEFAULT_HOLD_MS,
    description:
      'How long the last aim push lingers between mouse updates so movement does not stutter. Default 16 ms; lower for snappier stops, higher for slow polls.',
  },
  {
    key: 'buttonScale',
    id: 'xah-button-scale',
    label: 'Button Size',
    group: 'hud',
    ...PROFILE_LIMITS.buttonScale,
    step: 0.05,
    format: SLIDER_READOUT_FORMAT.times,
    fallback: 1,
    description:
      'Scales every HUD badge, fighter tile, and the Xbox controller diagram (0.6x to 1.8x).',
  },
  {
    key: 'hudOpacity',
    id: 'xah-hud-opacity',
    label: 'HUD Opacity',
    group: 'hud',
    ...PROFILE_LIMITS.hudOpacity,
    step: 0.01,
    format: SLIDER_READOUT_FORMAT.decimal,
    fallback: 0.85,
    description:
      'Fades the on-screen HUD. Higher = clearer; lower = more see-through.',
  },
  {
    key: 'walkSpeed',
    id: 'xah-walk-speed',
    label: 'Walk Speed (%)',
    group: 'walk',
    ...PROFILE_LIMITS.walkSpeed,
    step: 0.01,
    format: SLIDER_READOUT_FORMAT.percent,
    fallback: DEFAULT_WALK_SPEED,
    description:
      'How fast the left stick moves while the Walk / Stealth key is held.',
  },
];

const MODE_CARDS: ReadonlyArray<{
  id: HudLayoutMode;
  label: string;
  description: string;
  icon: string;
}> = [
  {
    id: 'bluestacks',
    label: 'BlueStacks Floating',
    description: 'Draggable floating badges plus the L-Stick movement cluster.',
    icon: '▣',
  },
  {
    id: 'corner-fighter',
    label: 'Corner Fighter + History',
    description: 'Corner button tiles that light up with a scrolling input history strip.',
    icon: '◈',
  },
  {
    id: 'xbox-svg',
    label: 'Xbox Controller SVG',
    description: 'Live controller diagram with glowing buttons and moving sticks.',
    icon: '◎',
  },
];

const CORNER_OPTIONS: ReadonlyArray<{ id: HudCorner; label: string }> = [
  { id: 'top-left', label: 'Top-Left' },
  { id: 'top-right', label: 'Top-Right' },
  { id: 'bottom-left', label: 'Bottom-Left' },
  { id: 'bottom-right', label: 'Bottom-Right' },
];

const THEME_OPTIONS: ReadonlyArray<{
  id: HudThemeId;
  label: string;
  color: string;
}> = [
  { id: 'xbox-neon', label: 'Xbox Neon', color: '#22c55e' },
  { id: 'cyber-cyan', label: 'Cyber Cyan', color: '#22d3ee' },
  { id: 'crimson-arcade', label: 'Crimson Arcade', color: '#fb7185' },
  { id: 'stealth-mono', label: 'Stealth Mono', color: '#cbd5e1' },
  { id: 'amber-gold', label: 'Amber Gold', color: '#fbbf24' },
];

const SHAPE_OPTIONS: ReadonlyArray<{ id: HudButtonShape; label: string }> = [
  { id: 'rounded', label: 'Rounded' },
  { id: 'pill', label: 'Pill' },
  { id: 'square', label: 'Square' },
];

const PANEL_CSS = `
.xah-settings,
.xah-settings * {
  box-sizing: border-box;
}
.xah-settings {
  position: fixed;
  top: 14px;
  right: 14px;
  z-index: 40;
  display: flex;
  flex-direction: column;
  width: min(452px, calc(100vw - 28px));
  max-height: calc(100vh - 28px);
  overflow: hidden;
  border-radius: 14px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: rgba(8, 13, 24, 0.97);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.68);
  color: #e2e8f0;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
  font-size: 12px;
  line-height: 1.35;
  text-align: left;
  pointer-events: auto;
  user-select: none;
  -webkit-user-select: none;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
}
.xah-settings[hidden] {
  display: none !important;
}
.xah-header {
  flex: 0 0 auto;
  padding: 12px 14px 10px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  background: linear-gradient(180deg, rgba(30, 41, 59, 0.5), rgba(8, 13, 24, 0));
}
.xah-header-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.xah-title {
  color: #f8fafc;
  font-size: 14.5px;
  font-weight: 800;
  letter-spacing: 0.01em;
}
.xah-version {
  margin-left: 4px;
  color: #38bdf8;
  font-size: 11px;
  font-weight: 700;
}
.xah-close {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.06);
  color: #e2e8f0;
  font: inherit;
  font-size: 17px;
  line-height: 1;
  cursor: pointer;
  flex: 0 0 auto;
}
.xah-close:hover {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 255, 255, 0.36);
}
.xah-header-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 9px;
}
.xah-profile-select {
  flex: 1 1 auto;
  min-width: 0;
}
.xah-status-pill {
  flex: 0 0 auto;
  padding: 4px 8px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.05);
  color: #94a3b8;
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.02em;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.xah-status-pill.xah-pill-aim {
  color: #7dd3fc;
  border-color: rgba(56, 189, 248, 0.45);
  background: rgba(14, 116, 144, 0.22);
}
.xah-status-pill.xah-pill-locked {
  color: #86efac;
  border-color: rgba(52, 211, 153, 0.5);
  background: rgba(6, 78, 59, 0.35);
}
.xah-tabs {
  flex: 0 0 auto;
  display: flex;
  gap: 2px;
  padding: 6px 8px 0;
  overflow-x: auto;
  border-bottom: 1px solid rgba(255, 255, 255, 0.09);
  background: rgba(255, 255, 255, 0.015);
}
.xah-tab {
  flex: 1 1 auto;
  padding: 7px 6px 8px;
  border: none;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: #94a3b8;
  font: inherit;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.02em;
  white-space: nowrap;
  cursor: pointer;
}
.xah-tab:hover {
  color: #e2e8f0;
}
.xah-tab.active {
  color: #7dd3fc;
  border-bottom-color: #38bdf8;
}
.xah-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 12px 14px 14px;
}
.xah-tab-panel[hidden] {
  display: none !important;
}
.xah-section {
  padding: 10px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}
.xah-subsection-title {
  margin: 14px 0 7px;
  color: #f1f5f9;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.xah-subsection-title:first-child {
  margin-top: 0;
}
.xah-label {
  display: block;
  margin-bottom: 5px;
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 600;
}
.xah-select,
.xah-input {
  width: 100%;
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.17);
  background: #111a2e;
  color: #f1f5f9;
  font: inherit;
  font-size: 11.5px;
  outline: none;
}
.xah-input::placeholder {
  color: #64748b;
}
.xah-select {
  cursor: pointer;
}
.xah-select:focus,
.xah-input:focus {
  border-color: #38bdf8;
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.25);
}
.xah-btn {
  padding: 6px 9px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.07);
  color: #e2e8f0;
  font: inherit;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  cursor: pointer;
  white-space: nowrap;
}
.xah-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 255, 255, 0.35);
}
.xah-btn-accent {
  border-color: rgba(56, 189, 248, 0.5);
  background: rgba(14, 116, 144, 0.32);
  color: #e0f2fe;
}
.xah-btn-accent:hover:not(:disabled) {
  background: rgba(14, 116, 144, 0.52);
}
.xah-btn-danger {
  border-color: rgba(248, 113, 113, 0.4);
  color: #fca5a5;
}
.xah-btn-danger:hover:not(:disabled) {
  background: rgba(127, 29, 29, 0.4);
}
.xah-btn:focus-visible,
.xah-close:focus-visible,
.xah-tab:focus-visible,
.xah-select:focus-visible,
.xah-input:focus-visible,
.xah-bind-btn:focus-visible,
.xah-icon-btn:focus-visible,
.xah-mode-card:focus-visible,
.xah-seg-btn:focus-visible,
.xah-swatch-btn:focus-visible,
.xah-preset-chip:focus-visible,
.xah-add-combo:focus-visible {
  outline: 2px solid #38bdf8;
  outline-offset: 1px;
}
.xah-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.xah-btn-wide {
  width: 100%;
}
.xah-row-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 8px;
}
.xah-inline-editor {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-top: 8px;
}
.xah-inline-editor[hidden] {
  display: none !important;
}
.xah-inline-editor .xah-input {
  flex: 1 1 auto;
  min-width: 0;
}
.xah-note {
  margin-top: 8px;
  color: #94a3b8;
  font-size: 10px;
}
.xah-field {
  margin-bottom: 11px;
}
.xah-field:last-child {
  margin-bottom: 0;
}
.xah-field-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 3px;
}
.xah-field-head label {
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 600;
}
.xah-value {
  color: #7dd3fc;
  font-size: 11px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.xah-range {
  width: 100%;
  height: 16px;
  margin: 0;
  accent-color: #38bdf8;
  cursor: pointer;
}
.xah-help {
  margin: 4px 0 0;
  color: #94a3b8;
  font-size: 10.5px;
  line-height: 1.4;
}
.xah-help-indented {
  margin: 4px 0 2px 22px;
}
.xah-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-top: 8px;
  color: #cbd5e1;
  font-size: 11px;
  line-height: 1.35;
  cursor: pointer;
}
.xah-check input {
  flex: 0 0 auto;
  width: 14px;
  height: 14px;
  margin: 2px 0 0;
  accent-color: #38bdf8;
  cursor: pointer;
}
.xah-advanced {
  margin-top: 10px;
  padding: 0 10px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.025);
}
.xah-advanced > summary {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 9px 0;
  color: #cbd5e1;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.06em;
  line-height: 1.25;
  text-transform: uppercase;
  list-style: none;
  cursor: pointer;
  user-select: none;
}
.xah-advanced > summary::-webkit-details-marker {
  display: none;
}
.xah-advanced > summary::before {
  display: inline-block;
  content: '\\25B8';
  color: #38bdf8;
  font-size: 10px;
  line-height: 1;
  transition: transform 120ms ease;
}
.xah-advanced[open] > summary::before {
  transform: rotate(90deg);
}
.xah-advanced > summary:focus-visible {
  outline: 2px solid #38bdf8;
  outline-offset: 2px;
  border-radius: 4px;
}
.xah-advanced-body {
  padding: 10px 0 11px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}
.xah-preset-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.xah-preset-chip-wrap {
  display: inline-flex;
  align-items: stretch;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  overflow: hidden;
}
.xah-preset-chip-wrap.active {
  border-color: #38bdf8;
  background: rgba(14, 116, 144, 0.34);
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.3);
}
.xah-preset-chip {
  padding: 6px 8px;
  border: none;
  background: transparent;
  color: #e2e8f0;
  font: inherit;
  font-size: 10.5px;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;
}
.xah-preset-chip-wrap:not(.active) .xah-preset-chip:hover {
  background: rgba(255, 255, 255, 0.08);
}
.xah-preset-chip-wrap.active .xah-preset-chip {
  color: #e0f2fe;
}
.xah-preset-actions {
  display: inline-flex;
  align-items: center;
  border-left: 1px solid rgba(255, 255, 255, 0.12);
}
.xah-preset-mini {
  padding: 5px 6px;
  border: none;
  background: transparent;
  color: #94a3b8;
  font: inherit;
  font-size: 9.5px;
  font-weight: 700;
  cursor: pointer;
}
.xah-preset-mini:hover {
  color: #f8fafc;
  background: rgba(255, 255, 255, 0.1);
}
.xah-preset-mini.xah-mini-danger:hover {
  color: #fca5a5;
}
.xah-preset-status {
  color: #7dd3fc;
  font-weight: 700;
}
.xah-banner {
  margin: 0 0 11px;
  padding: 9px 10px;
  border-radius: 9px;
  border: 1px solid;
  font-size: 11px;
  line-height: 1.42;
}
.xah-banner-warning {
  border-color: #f59e0b;
  background: rgba(120, 53, 15, 0.58);
  color: #fef3c7;
}
.xah-banner-warning .xah-banner-title {
  margin-bottom: 3px;
  color: #fde68a;
  font-size: 11.5px;
  font-weight: 800;
}
.xah-banner-ok {
  border-color: rgba(52, 211, 153, 0.55);
  background: rgba(6, 78, 59, 0.42);
  color: #d1fae5;
}
.xah-banner-ok .xah-banner-title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 2px;
  color: #a7f3d0;
  font-size: 11px;
  font-weight: 800;
}
.xah-banner-dot {
  flex: 0 0 auto;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #34d399;
  box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.22);
}
.xah-banner-text {
  color: inherit;
}
.xah-banner-steps {
  margin: 5px 0 0;
  padding-left: 19px;
}
.xah-banner-steps li {
  margin: 2px 0;
}
.xah-banner kbd {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 17px;
  padding: 0 5px;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.38);
  background: rgba(0, 0, 0, 0.28);
  color: #ffffff;
  font-family: inherit;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
}
.xah-visuals-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin-bottom: 6px;
}
.xah-visual-slot {
  min-width: 0;
}
.av-widget {
  padding: 7px 8px 8px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.035);
}
.av-title {
  margin-bottom: 4px;
  color: #cbd5e1;
  font-size: 9.5px;
  font-weight: 800;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}
.av-radar-svg,
.av-curve-svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
}
.av-radar-svg {
  max-width: 120px;
  margin: 0 auto;
}
.av-limit {
  fill: rgba(15, 23, 42, 0.65);
  stroke: rgba(148, 163, 184, 0.45);
  stroke-width: 1.2;
}
.av-deadzone {
  fill: rgba(56, 189, 248, 0.08);
  stroke: rgba(56, 189, 248, 0.65);
  stroke-width: 1;
  stroke-dasharray: 3 2;
}
.av-cross {
  stroke: rgba(255, 255, 255, 0.12);
  stroke-width: 1;
}
.av-dot-glow {
  fill: rgba(56, 189, 248, 0.24);
}
.av-dot {
  fill: #38bdf8;
  stroke: #ffffff;
  stroke-width: 1;
  filter: drop-shadow(0 0 4px rgba(56, 189, 248, 0.9));
}
.av-readout {
  margin-top: 3px;
  color: #7dd3fc;
  font-size: 10px;
  font-weight: 700;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.av-grid {
  stroke: rgba(255, 255, 255, 0.22);
  stroke-width: 1;
}
.av-grid-soft {
  stroke: rgba(255, 255, 255, 0.08);
}
.av-curve-hip {
  fill: none;
  stroke: #38bdf8;
  stroke-width: 2.2;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.av-curve-ads {
  fill: none;
  stroke: #f59e0b;
  stroke-width: 1.8;
  stroke-dasharray: 5 3;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.av-axis-label {
  fill: #64748b;
  font-family: inherit;
  font-size: 7.5px;
  font-weight: 600;
}
.av-legend {
  display: flex;
  justify-content: center;
  gap: 10px;
  margin-top: 3px;
  color: #94a3b8;
  font-size: 9px;
  font-weight: 600;
}
.av-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.av-legend-swatch {
  width: 9px;
  height: 3px;
  border-radius: 2px;
}
.av-legend-hip { background: #38bdf8; }
.av-legend-ads { background: #f59e0b; }
.xah-keys-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 8px;
}
.xah-key-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  background: rgba(255, 255, 255, 0.03);
}
.xah-key-button {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  width: 46px;
}
.xah-key-name {
  color: #94a3b8;
  font-size: 9px;
  font-weight: 700;
  text-align: center;
  line-height: 1.1;
}
.xah-key-button .xbtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 24px;
  height: 24px;
  padding: 0 6px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #0b1220;
  font-size: 10px;
  font-weight: 800;
}
.xah-key-button .xbtn.face {
  width: 24px;
  padding: 0;
  border-radius: 50%;
  color: #ffffff;
  font-size: 12px;
}
.xah-key-button .xbtn.face.a { background: #16a34a; }
.xah-key-button .xbtn.face.b { background: #dc2626; }
.xah-key-button .xbtn.face.x { background: #2563eb; }
.xah-key-button .xbtn.face.y { background: #eab308; color: #111827; }
.xah-key-button .xbtn.tiny { padding: 0 5px; font-size: 8px; }
.xah-bindings {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.xah-binding-row {
  display: flex;
  align-items: center;
  gap: 4px;
}
.xah-bind-btn {
  flex: 1 1 auto;
  min-width: 0;
  padding: 5px 8px;
  overflow: hidden;
  text-overflow: ellipsis;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(255, 255, 255, 0.05);
  color: #f1f5f9;
  font: inherit;
  font-size: 10.5px;
  font-weight: 700;
  text-align: left;
  white-space: nowrap;
  cursor: pointer;
}
.xah-bind-btn:hover {
  border-color: rgba(255, 255, 255, 0.38);
  background: rgba(255, 255, 255, 0.1);
}
.xah-bind-btn.blank {
  color: #64748b;
}
.xah-bind-btn.listening {
  border-color: #facc15;
  background: rgba(30, 27, 10, 0.95);
  color: #fde68a;
  box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.4);
}
.xah-icon-btn {
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  padding: 0;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.04);
  color: #94a3b8;
  font: inherit;
  font-size: 13px;
  line-height: 1;
  cursor: pointer;
}
.xah-icon-btn:hover {
  color: #fca5a5;
  border-color: rgba(248, 113, 113, 0.45);
  background: rgba(127, 29, 29, 0.28);
}
.xah-toggle-label {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  color: #94a3b8;
  font-size: 9.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}
.xah-toggle-label input {
  width: 13px;
  height: 13px;
  margin: 0;
  accent-color: #38bdf8;
  cursor: pointer;
}
.xah-add-combo {
  align-self: flex-start;
  padding: 3px 7px;
  border-radius: 6px;
  border: 1px dashed rgba(56, 189, 248, 0.45);
  background: transparent;
  color: #7dd3fc;
  font: inherit;
  font-size: 9.5px;
  font-weight: 700;
  cursor: pointer;
}
.xah-add-combo:hover {
  background: rgba(14, 116, 144, 0.25);
}
.xah-move-grid {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-top: 6px;
}
.xah-move-item {
  display: flex;
  align-items: center;
  gap: 5px;
}
.xah-move-dir {
  flex: 0 0 auto;
  width: 102px;
  color: #cbd5e1;
  font-size: 10.5px;
  font-weight: 600;
}
.xah-mode-cards {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.xah-mode-card {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  width: 100%;
  padding: 8px 9px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.13);
  background: rgba(255, 255, 255, 0.04);
  color: #e2e8f0;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.xah-mode-card:hover {
  border-color: rgba(255, 255, 255, 0.32);
  background: rgba(255, 255, 255, 0.08);
}
.xah-mode-card.active {
  border-color: #38bdf8;
  background: rgba(14, 116, 144, 0.3);
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.25);
}
.xah-mode-icon {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 7px;
  background: rgba(56, 189, 248, 0.14);
  color: #7dd3fc;
  font-size: 14px;
}
.xah-mode-title {
  display: block;
  color: #f1f5f9;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.25;
}
.xah-mode-desc {
  display: block;
  margin-top: 2px;
  color: #94a3b8;
  font-size: 10px;
  line-height: 1.35;
}
.xah-mode-card.active .xah-mode-desc {
  color: #bae6fd;
}
.xah-segmented {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.xah-seg-btn {
  flex: 1 1 42%;
  padding: 6px 6px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.04);
  color: #cbd5e1;
  font: inherit;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
}
.xah-seg-btn:hover {
  border-color: rgba(255, 255, 255, 0.32);
}
.xah-seg-btn.active {
  border-color: #38bdf8;
  background: rgba(14, 116, 144, 0.36);
  color: #e0f2fe;
}
.xah-theme-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 5px;
}
.xah-swatch-btn {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 7px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.04);
  color: #cbd5e1;
  font: inherit;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  text-align: left;
}
.xah-swatch-btn:hover {
  border-color: rgba(255, 255, 255, 0.32);
}
.xah-swatch-btn.active {
  border-color: #38bdf8;
  background: rgba(14, 116, 144, 0.32);
  color: #e0f2fe;
}
.xah-swatch-dot {
  flex: 0 0 auto;
  width: 13px;
  height: 13px;
  border-radius: 50%;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.12);
}
.xah-telemetry-summary {
  padding: 7px 9px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.035);
  color: #cbd5e1;
  font-size: 10px;
  font-weight: 700;
  line-height: 1.35;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-variant-numeric: tabular-nums;
}
.xah-telemetry {
  margin: 8px 0 0;
  padding: 4px 9px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.035);
}
.xah-telemetry-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 4px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}
.xah-telemetry-row:last-child {
  border-bottom: none;
}
.xah-telemetry-row dt {
  flex: 0 0 auto;
  color: #94a3b8;
  font-size: 10.5px;
}
.xah-telemetry-row dd {
  min-width: 0;
  margin: 0;
  color: #e2e8f0;
  font-size: 10.5px;
  font-weight: 700;
  text-align: right;
  word-break: break-word;
  font-variant-numeric: tabular-nums;
}
.xah-telemetry-row dd.xah-telemetry-good {
  color: #6ee7b7;
}
.xah-telemetry-row dd.xah-telemetry-error {
  color: #fca5a5;
  font-weight: 600;
  text-align: left;
}
`;

function sliderFieldHtml(definition: SliderDefinition): string {
  return `
    <div class="xah-field">
      <div class="xah-field-head">
        <label for="${definition.id}">${definition.label}</label>
        <output class="xah-value" for="${definition.id}" data-readout="${definition.key}"></output>
      </div>
      <input
        id="${definition.id}"
        class="xah-range"
        type="range"
        min="${definition.min}"
        max="${definition.max}"
        step="${definition.step}"
      />
      <p class="xah-help">${definition.description}</p>
    </div>
  `;
}

function telemetryRowHtml(key: TelemetryKey, label: string): string {
  return `<div class="xah-telemetry-row"><dt>${label}</dt><dd data-telemetry="${key}">-</dd></div>`;
}

function formatMetric(value: number, digits: number): string {
  return Number.isFinite(value) ? value.toFixed(digits) : (0).toFixed(digits);
}

function nearlyEqual(left: number, right: number): boolean {
  return (
    Number.isFinite(left) &&
    Number.isFinite(right) &&
    Math.abs(left - right) < 1e-6
  );
}

function sanitizeFileName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'profile';
}

function modifiersFromEvent(event: {
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}): ModifierKey[] {
  const modifiers: ModifierKey[] = [];
  if (event.ctrlKey === true) modifiers.push('ctrl');
  if (event.altKey === true) modifiers.push('alt');
  if (event.shiftKey === true) modifiers.push('shift');
  return modifiers;
}

function modifierForCode(code: string): ModifierKey | null {
  if (code === 'ControlLeft' || code === 'ControlRight') return 'ctrl';
  if (code === 'AltLeft' || code === 'AltRight') return 'alt';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'shift';
  return null;
}

function mouseCodeForButton(button: number): string | null {
  switch (button) {
    case 0:
      return 'MouseLeft';
    case 1:
      return 'MouseMiddle';
    case 2:
      return 'MouseRight';
    case 3:
      return 'Mouse4';
    case 4:
      return 'Mouse5';
    default:
      return null;
  }
}

function wheelCodeFromDelta(deltaY: number): 'WheelUp' | 'WheelDown' | null {
  if (!Number.isFinite(deltaY) || deltaY === 0) return null;
  return deltaY < 0 ? 'WheelUp' : 'WheelDown';
}

function cloneBadges(badges: KeyBadgeMapping[]): KeyBadgeMapping[] {
  return badges.map((badge) => ({
    ...badge,
    ...(badge.modifiers ? { modifiers: [...badge.modifiers] } : {}),
    ...(badge.extraBindings
      ? {
          extraBindings: badge.extraBindings.map((binding) => ({
            ...binding,
            ...(binding.modifiers
              ? { modifiers: [...binding.modifiers] }
              : {}),
          })),
        }
      : {}),
  }));
}

function cloneMoveBindings(raw: MoveBindings | undefined): MoveBindings {
  return {
    up: raw?.up ?? '',
    down: raw?.down ?? '',
    left: raw?.left ?? '',
    right: raw?.right ?? '',
  };
}

function displayBindingLabel(
  keyCode: string,
  label: string,
  modifiers?: readonly ModifierKey[],
): string {
  if (!keyCode) return '---';
  return formatBindingLabel({ keyCode, label, modifiers });
}

function formatMoveCode(code: string): string {
  if (!code) return '---';
  return formatBindingLabel({ keyCode: code, label: '' });
}

function compareAimToPreset(
  aim: AimConfig,
  preset: Omit<AimConfig, 'disableUnadjustedMovement'>,
): boolean {
  return (
    nearlyEqual(aim.sensitivityX, preset.sensitivityX) &&
    nearlyEqual(aim.sensitivityY, preset.sensitivityY) &&
    nearlyEqual(aim.adsMultiplier, preset.adsMultiplier) &&
    nearlyEqual(aim.antiDeadzone, preset.antiDeadzone) &&
    nearlyEqual(aim.noiseGate, preset.noiseGate) &&
    nearlyEqual(aim.responseCurve, preset.responseCurve) &&
    nearlyEqual(aim.maxDelta, preset.maxDelta) &&
    nearlyEqual(
      aim.smoothing ?? DEFAULT_SMOOTHING,
      preset.smoothing ?? DEFAULT_SMOOTHING,
    ) &&
    nearlyEqual(
      aim.holdMs ?? DEFAULT_HOLD_MS,
      preset.holdMs ?? DEFAULT_HOLD_MS,
    ) &&
    (aim.deadzoneShape ?? 'circular') ===
      (preset.deadzoneShape ?? 'circular')
  );
}

export class SettingsPanel {
  private readonly host: SettingsPanelHost;
  private readonly root: HTMLDivElement;
  private readonly profileSelect: HTMLSelectElement;
  private readonly statusPill: HTMLDivElement;
  private readonly modeSelect: HTMLSelectElement;
  private readonly adsModeSelect: HTMLSelectElement;
  private readonly deadzoneShapeSelect: HTMLSelectElement;
  private readonly mouseTargetStickSelect: HTMLSelectElement;
  private readonly deleteButton: HTMLButtonElement;
  private readonly hudVisibleCheckbox: HTMLInputElement;
  private readonly showHistoryCheckbox: HTMLInputElement;
  private readonly unadjustedCheckbox: HTMLInputElement;
  private readonly fileInput: HTMLInputElement;
  private readonly aimBanner: HTMLDivElement;
  private readonly presetGrid: HTMLDivElement;
  private readonly presetStatus: HTMLDivElement;
  private readonly presetEditorRow: HTMLDivElement;
  private readonly presetEditorInput: HTMLInputElement;
  private readonly radarElement: HTMLDivElement;
  private readonly curveElement: HTMLDivElement;
  private readonly keysList: HTMLDivElement;
  private readonly moveGrid: HTMLDivElement;
  private readonly renameInput: HTMLInputElement;
  private readonly matchUrlInput: HTMLInputElement;
  private readonly telemetrySummary: HTMLDivElement;

  private readonly tabButtons = new Map<TabId, HTMLButtonElement>();
  private readonly tabPanels = new Map<TabId, HTMLElement>();
  private readonly sliderInputs = new Map<
    SliderKey,
    {
      input: HTMLInputElement;
      readout: HTMLOutputElement;
      definition: SliderDefinition;
    }
  >();
  private readonly telemetryElements = new Map<TelemetryKey, HTMLElement>();
  private readonly presetChipWraps = new Map<string, HTMLDivElement>();
  private readonly modeCards = new Map<HudLayoutMode, HTMLButtonElement>();
  private readonly cornerButtons = new Map<HudCorner, HTMLButtonElement>();
  private readonly themeSwatches = new Map<HudThemeId, HTMLButtonElement>();
  private readonly shapeButtons = new Map<HudButtonShape, HTMLButtonElement>();

  private activeTab: TabId = 'aim';
  private optionsSignature = '';
  private presetStructureSignature = '';
  private keysSignature = '';
  private profileFieldSignature = '';
  private presetEditorMode: PresetEditorMode = null;
  private captureState: CaptureState | null = null;
  private captureKeyHandler: ((event: KeyboardEvent) => void) | null = null;
  private captureMouseHandler: ((event: MouseEvent) => void) | null = null;
  private captureWheelHandler: ((event: WheelEvent) => void) | null = null;
  private captureContextHandler: ((event: MouseEvent) => void) | null = null;
  private open = false;
  private destroyed = false;
  private telemetryTimer: number | null = null;

  constructor(shadowRoot: ShadowRoot, mount: HTMLElement, host: SettingsPanelHost) {
    this.host = host;

    const style = document.createElement('style');
    style.textContent = PANEL_CSS;
    shadowRoot.appendChild(style);

    this.root = document.createElement('div');
    this.root.className = 'xah-settings';
    this.root.hidden = true;
    this.root.setAttribute('role', 'dialog');
    this.root.setAttribute('aria-label', 'xCloud AimHUD v0.5.0 dashboard');

    const basicSliders = SLIDER_DEFINITIONS.filter(
      (definition) => definition.group === 'basic',
    );
    const advancedSliders = SLIDER_DEFINITIONS.filter(
      (definition) => definition.group === 'advanced',
    );
    const buttonScaleSlider = SLIDER_DEFINITIONS.find(
      (definition) => definition.key === 'buttonScale',
    );
    const opacitySlider = SLIDER_DEFINITIONS.find(
      (definition) => definition.key === 'hudOpacity',
    );
    const walkSpeedSlider = SLIDER_DEFINITIONS.find(
      (definition) => definition.key === 'walkSpeed',
    );

    this.root.innerHTML = `
      <div class="xah-header">
        <div class="xah-header-row">
          <div class="xah-title">xCloud AimHUD <span class="xah-version">v0.5.0</span></div>
          <button class="xah-close" type="button" title="Close (F10)" aria-label="Close settings">&times;</button>
        </div>
        <div class="xah-header-controls">
          <select id="xah-profile" class="xah-select xah-profile-select" aria-label="Active profile"></select>
          <div id="xah-status-pill" class="xah-status-pill">overlay-only · Unlocked</div>
        </div>
      </div>

      <nav class="xah-tabs" role="tablist" aria-label="Settings sections">
        <button class="xah-tab active" type="button" role="tab" aria-selected="true" data-tab="aim">Aim</button>
        <button class="xah-tab" type="button" role="tab" aria-selected="false" data-tab="keys">Keys &amp; Combos</button>
        <button class="xah-tab" type="button" role="tab" aria-selected="false" data-tab="hud">HUD &amp; Style</button>
        <button class="xah-tab" type="button" role="tab" aria-selected="false" data-tab="profiles">Profiles</button>
        <button class="xah-tab" type="button" role="tab" aria-selected="false" data-tab="diagnostics">Diagnostics</button>
      </nav>

      <div class="xah-body">
        <section class="xah-tab-panel" role="tabpanel" data-panel="aim">
          <div id="xah-aim-banner" class="xah-banner" role="status"></div>
          <div class="xah-field">
            <label class="xah-label" for="xah-mode">Engine mode</label>
            <select id="xah-mode" class="xah-select">
              <option value="overlay-only">overlay-only (Overlay + Pointer Lock Fix)</option>
              <option value="aim-engine">aim-engine (Virtual Aim Engine)</option>
            </select>
            <p class="xah-help">${MODE_EXPLANATION}</p>
          </div>

          <div class="xah-subsection-title">Aim Feel Presets</div>
          <div id="xah-preset-grid" class="xah-preset-grid"></div>
          <div class="xah-row-actions">
            <button class="xah-btn xah-btn-wide xah-btn-accent" type="button" data-action="save-preset">+ Save Current as Preset</button>
          </div>
          <div id="xah-preset-editor" class="xah-inline-editor" hidden>
            <input id="xah-preset-editor-input" class="xah-input" type="text" maxlength="60" placeholder="Preset name" />
            <button id="xah-preset-editor-save" class="xah-btn xah-btn-accent" type="button">Save</button>
            <button id="xah-preset-editor-cancel" class="xah-btn" type="button">Cancel</button>
          </div>
          <p class="xah-help">Changes mouse aim feel only. Your mapped keys stay untouched. Custom presets can be renamed or deleted inline.</p>
          <div id="xah-preset-status" class="xah-help xah-preset-status">Active feel: -</div>

          <div class="xah-subsection-title">Live Visuals</div>
          <div class="xah-visuals-row">
            <div id="xah-radar-slot" class="xah-visual-slot"></div>
            <div id="xah-curve-slot" class="xah-visual-slot"></div>
          </div>

          <div class="xah-subsection-title">Basic Controls</div>
          ${basicSliders.map(sliderFieldHtml).join('')}
          <div class="xah-field">
            <label class="xah-label" for="xah-ads-mode">ADS Mode</label>
            <select id="xah-ads-mode" class="xah-select">
              <option value="hold">Hold (LT active while held)</option>
              <option value="toggle">Toggle (press once to stay zoomed)</option>
            </select>
            <p class="xah-help">Choose whether holding LT aims only while held or toggles ADS on and off. Toggle resets on blur, pointer unlock, or mode switch.</p>
          </div>

          <details class="xah-advanced">
            <summary>Advanced Settings</summary>
            <div class="xah-advanced-body">
              ${advancedSliders.map(sliderFieldHtml).join('')}
              <div class="xah-field">
                <label class="xah-label" for="xah-deadzone-shape">Deadzone Shape</label>
                <select id="xah-deadzone-shape" class="xah-select">
                  <option value="circular">Circular (round ring around the stick)</option>
                  <option value="axial">Axial (each axis crosses separately)</option>
                </select>
                <p class="xah-help">Circular uses one round deadzone around the stick. Axial applies the deadzone to each axis separately for quicker straight pans.</p>
              </div>
              <div class="xah-field">
                <label class="xah-label" for="xah-mouse-target">Mouse Stick Target</label>
                <select id="xah-mouse-target" class="xah-select">
                  <option value="right">Right Stick (standard aim)</option>
                  <option value="left">Left Stick</option>
                </select>
                <p class="xah-help">Routes mouse movement to the right stick by default, or to the left stick for games that read camera input there.</p>
              </div>
              <label class="xah-check">
                <input id="xah-disable-unadjusted" type="checkbox" />
                <span>Disable unadjustedMovement</span>
              </label>
              <p class="xah-help xah-help-indented">Turns off Chromium's raw-input Pointer Lock option when Edge or Windows makes the mouse jitter or fail to lock.</p>
            </div>
          </details>
        </section>

        <section class="xah-tab-panel" role="tabpanel" data-panel="keys" hidden>
          <div class="xah-subsection-title">Bindings &amp; Combos</div>
          <div class="xah-row-actions">
            <button class="xah-btn" type="button" data-action="fps-preset">Load FPS preset (WASD)</button>
            <button class="xah-btn" type="button" data-action="clear-keys">Clear all keys</button>
          </div>
          <p class="xah-help">Click any binding to record a key, Mouse4/Mouse5, WheelUp/WheelDown, or a modifier chord like Ctrl+1 or Alt+2. Backspace/Delete clears while recording; Esc cancels. Use + Add Combo for extra bindings and Toggle for one-press buttons.</p>
          <div id="xah-keys-list" class="xah-keys-list"></div>

          <div class="xah-subsection-title">Movement &amp; Walk</div>
          <div id="xah-move-grid" class="xah-move-grid"></div>
          ${walkSpeedSlider ? sliderFieldHtml(walkSpeedSlider) : ''}
        </section>

        <section class="xah-tab-panel" role="tabpanel" data-panel="hud" hidden>
          <div class="xah-subsection-title">HUD Layout</div>
          <div id="xah-mode-cards" class="xah-mode-cards"></div>

          <div class="xah-subsection-title">Size &amp; Visibility</div>
          ${buttonScaleSlider ? sliderFieldHtml(buttonScaleSlider) : ''}
          ${opacitySlider ? sliderFieldHtml(opacitySlider) : ''}
          <label class="xah-check">
            <input id="xah-hud-visible" type="checkbox" />
            <span>HUD Visible</span>
          </label>
          <p class="xah-help xah-help-indented">Shows or hides the on-screen HUD. Alt+H also toggles it.</p>
          <label class="xah-check">
            <input id="xah-show-history" type="checkbox" />
            <span>Show Fighting Input History</span>
          </label>
          <p class="xah-help xah-help-indented">Shows the scrolling input/combo history strip in Corner Fighter mode.</p>

          <div class="xah-subsection-title">Screen Corner</div>
          <div id="xah-corner-grid" class="xah-segmented"></div>
          <p class="xah-help">Anchors Corner Fighter and Xbox Controller SVG layouts to that screen corner.</p>

          <div class="xah-subsection-title">Color Theme</div>
          <div id="xah-theme-grid" class="xah-theme-grid"></div>

          <div class="xah-subsection-title">Button Shape</div>
          <div id="xah-shape-grid" class="xah-segmented"></div>
        </section>

        <section class="xah-tab-panel" role="tabpanel" data-panel="profiles" hidden>
          <div class="xah-subsection-title">Active Profile</div>
          <label class="xah-label" for="xah-rename">Profile name</label>
          <div class="xah-inline-editor">
            <input id="xah-rename" class="xah-input" type="text" maxlength="60" />
            <button class="xah-btn xah-btn-accent" type="button" data-action="save-rename">Save</button>
          </div>
          <div class="xah-row-actions">
            <button class="xah-btn" type="button" data-action="new">New (Blank)</button>
            <button class="xah-btn" type="button" data-action="duplicate">Duplicate</button>
            <button class="xah-btn xah-btn-danger" type="button" data-action="delete">Delete</button>
            <button class="xah-btn" type="button" data-action="reset-badges">Reset Badge Positions</button>
          </div>

          <div class="xah-subsection-title">Auto-Switch by Game URL</div>
          <label class="xah-label" for="xah-match-url">URL text to match</label>
          <div class="xah-inline-editor">
            <input id="xah-match-url" class="xah-input" type="text" maxlength="80" placeholder="e.g. halo-infinite or resident-evil" />
            <button class="xah-btn xah-btn-accent" type="button" data-action="save-url">Save</button>
          </div>
          <p class="xah-help">When the current Xbox Cloud Gaming page URL contains this text (case-insensitive), this profile is activated automatically. Try halo-infinite or resident-evil. Leave blank to disable.</p>

          <div class="xah-subsection-title">Backup</div>
          <div class="xah-row-actions">
            <button class="xah-btn" type="button" data-action="export">Export JSON</button>
            <button class="xah-btn" type="button" data-action="import">Import JSON</button>
          </div>
          <input id="xah-import-file" type="file" accept=".json,application/json" hidden />
          <p class="xah-help">New profiles start blank. JSON import/export handles one sanitized profile at a time and keeps HUD style, combos, and walk settings.</p>
        </section>

        <section class="xah-tab-panel" role="tabpanel" data-panel="diagnostics" hidden>
          <div class="xah-subsection-title">Live Aim Diagnostics</div>
          <div id="xah-telemetry-summary" class="xah-telemetry-summary" aria-live="polite">Mode: overlay-only · Lock: Unlocked · 0 ev/s · Stick: 0.00 / 0.00</div>
          <dl class="xah-telemetry">
            ${telemetryRowHtml('mode', 'Mode')}
            ${telemetryRowHtml('pointerLocked', 'Pointer Lock')}
            ${telemetryRowHtml('lockError', 'Lock error')}
            ${telemetryRowHtml('mouseEventsPerSec', 'Mouse events/s')}
            ${telemetryRowHtml('rawDxDy', 'Raw dx / dy')}
            ${telemetryRowHtml('stickXy', 'Stick X / Y')}
            ${telemetryRowHtml('gamepadInjected', 'Virtual gamepad injected')}
            ${telemetryRowHtml('unadjustedBlocked', 'unadjustedMovement stripped')}
            ${telemetryRowHtml('adsActive', 'ADS active')}
            ${telemetryRowHtml('eventSource', 'Event source')}
            ${telemetryRowHtml('peakStick', 'Peak stick (1s)')}
            ${telemetryRowHtml('lastDtMs', 'Poll dt (ms)')}
          </dl>
          <div class="xah-note">Updates about 15 times per second only while this panel is open.</div>
        </section>
      </div>
    `;

    mount.appendChild(this.root);

    this.profileSelect = this.root.querySelector(
      '#xah-profile',
    ) as HTMLSelectElement;
    this.statusPill = this.root.querySelector(
      '#xah-status-pill',
    ) as HTMLDivElement;
    this.modeSelect = this.root.querySelector('#xah-mode') as HTMLSelectElement;
    this.adsModeSelect = this.root.querySelector(
      '#xah-ads-mode',
    ) as HTMLSelectElement;
    this.deadzoneShapeSelect = this.root.querySelector(
      '#xah-deadzone-shape',
    ) as HTMLSelectElement;
    this.mouseTargetStickSelect = this.root.querySelector(
      '#xah-mouse-target',
    ) as HTMLSelectElement;
    this.deleteButton = this.root.querySelector(
      'button[data-action="delete"]',
    ) as HTMLButtonElement;
    this.hudVisibleCheckbox = this.root.querySelector(
      '#xah-hud-visible',
    ) as HTMLInputElement;
    this.showHistoryCheckbox = this.root.querySelector(
      '#xah-show-history',
    ) as HTMLInputElement;
    this.unadjustedCheckbox = this.root.querySelector(
      '#xah-disable-unadjusted',
    ) as HTMLInputElement;
    this.fileInput = this.root.querySelector(
      '#xah-import-file',
    ) as HTMLInputElement;
    this.aimBanner = this.root.querySelector(
      '#xah-aim-banner',
    ) as HTMLDivElement;
    this.presetGrid = this.root.querySelector(
      '#xah-preset-grid',
    ) as HTMLDivElement;
    this.presetStatus = this.root.querySelector(
      '#xah-preset-status',
    ) as HTMLDivElement;
    this.presetEditorRow = this.root.querySelector(
      '#xah-preset-editor',
    ) as HTMLDivElement;
    this.presetEditorInput = this.root.querySelector(
      '#xah-preset-editor-input',
    ) as HTMLInputElement;
    this.radarElement = this.root.querySelector(
      '#xah-radar-slot',
    ) as HTMLDivElement;
    this.curveElement = this.root.querySelector(
      '#xah-curve-slot',
    ) as HTMLDivElement;
    this.keysList = this.root.querySelector(
      '#xah-keys-list',
    ) as HTMLDivElement;
    this.moveGrid = this.root.querySelector(
      '#xah-move-grid',
    ) as HTMLDivElement;
    this.renameInput = this.root.querySelector(
      '#xah-rename',
    ) as HTMLInputElement;
    this.matchUrlInput = this.root.querySelector(
      '#xah-match-url',
    ) as HTMLInputElement;
    this.telemetrySummary = this.root.querySelector(
      '#xah-telemetry-summary',
    ) as HTMLDivElement;

    this.radarElement.appendChild(createStickRadar());
    this.curveElement.appendChild(createCurveGraph());

    for (const button of Array.from(
      this.root.querySelectorAll<HTMLButtonElement>('button[data-tab]'),
    )) {
      const tab = button.dataset.tab as TabId | undefined;
      if (!tab) continue;
      this.tabButtons.set(tab, button);
      button.addEventListener('click', () => this.setActiveTab(tab));
    }
    for (const panel of Array.from(
      this.root.querySelectorAll<HTMLElement>('[data-panel]'),
    )) {
      const tab = panel.dataset.panel as TabId | undefined;
      if (tab) this.tabPanels.set(tab, panel);
    }

    for (const definition of SLIDER_DEFINITIONS) {
      const input = this.root.querySelector(
        `#${definition.id}`,
      ) as HTMLInputElement;
      const readout = this.root.querySelector(
        `output[data-readout="${definition.key}"]`,
      ) as HTMLOutputElement;
      this.sliderInputs.set(definition.key, { input, readout, definition });
    }

    for (const element of Array.from(
      this.root.querySelectorAll<HTMLElement>('[data-telemetry]'),
    )) {
      const key = element.dataset.telemetry as TelemetryKey | undefined;
      if (key) this.telemetryElements.set(key, element);
    }

    this.buildHudControls();
    this.bindEvents();
    this.refresh();
  }

  isOpen(): boolean {
    return this.open;
  }

  isCapturing(): boolean {
    return this.captureState !== null;
  }

  setOpen(open: boolean): void {
    if (this.destroyed) return;
    this.open = open;
    this.root.hidden = !open;
    if (open) {
      this.refresh();
      this.startTelemetryPolling();
    } else {
      this.stopTelemetryPolling();
      this.cancelCapture(false);
      this.hidePresetEditor();
    }
  }

  toggle(): boolean {
    this.setOpen(!this.open);
    return this.open;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stopTelemetryPolling();
    this.cancelCapture(false);
    this.hidePresetEditor();
    this.open = false;
    this.root.hidden = true;
    this.root.remove();
  }

  refresh(): void {
    if (this.destroyed) return;
    const store = this.host.getStore();
    const profile = this.host.getProfile();
    const hudStyle: HudStyleConfig = {
      ...createDefaultHudStyle(),
      ...(profile.hudStyle ?? {}),
    };

    const profileSignature = store.profiles
      .map((item) => `${item.id}\u0000${item.name}`)
      .join('\u0001');
    if (profileSignature !== this.optionsSignature) {
      this.optionsSignature = profileSignature;
      this.profileSelect.replaceChildren();
      for (const item of store.profiles) {
        const option = document.createElement('option');
        option.value = item.id;
        option.textContent = item.name;
        this.profileSelect.appendChild(option);
      }
    }
    this.profileSelect.value = store.activeProfileId;
    if (this.profileSelect.value !== store.activeProfileId) {
      this.profileSelect.value = profile.id;
    }
    this.deleteButton.disabled = store.profiles.length <= 1;
    if (this.deleteButton.disabled) {
      this.deleteButton.title = 'At least one profile is required';
    } else {
      this.deleteButton.removeAttribute('title');
    }

    const mode = profile.mode ?? 'overlay-only';
    this.modeSelect.value = mode;
    if (mode === 'overlay-only') {
      this.aimBanner.className = 'xah-banner xah-banner-warning';
      this.aimBanner.innerHTML = OVERLAY_ONLY_BANNER_HTML;
    } else {
      this.aimBanner.className = 'xah-banner xah-banner-ok';
      this.aimBanner.innerHTML = AIM_ENGINE_BANNER_HTML;
    }

    this.unadjustedCheckbox.checked = profile.aim.disableUnadjustedMovement;
    this.adsModeSelect.value = profile.aim.adsToggle === true ? 'toggle' : 'hold';
    this.deadzoneShapeSelect.value =
      profile.aim.deadzoneShape === 'axial' ? 'axial' : 'circular';
    this.mouseTargetStickSelect.value =
      profile.aim.mouseTargetStick === 'left' ? 'left' : 'right';
    this.hudVisibleCheckbox.checked = profile.hudVisible;
    this.showHistoryCheckbox.checked = hudStyle.showInputHistory;

    for (const [key, field] of this.sliderInputs) {
      let rawValue: number | undefined;
      if (key === 'hudOpacity') {
        rawValue = profile.hudOpacity;
      } else if (key === 'buttonScale') {
        rawValue = hudStyle.buttonScale;
      } else if (key === 'walkSpeed') {
        rawValue = profile.walkSpeed ?? DEFAULT_WALK_SPEED;
      } else if (key === 'turnSpeed') {
        rawValue = profile.aim.sensitivityX;
      } else if (key === 'adsAntiDeadzone') {
        rawValue = profile.aim.adsAntiDeadzone ?? profile.aim.antiDeadzone;
      } else {
        rawValue = profile.aim[key];
      }
      const fallback = field.definition.fallback ?? field.definition.min;
      const value =
        typeof rawValue === 'number' && Number.isFinite(rawValue)
          ? rawValue
          : fallback;
      const safeValue = Math.min(
        field.definition.max,
        Math.max(field.definition.min, value),
      );
      field.input.value = String(safeValue);
      field.readout.textContent = field.definition.format(safeValue);
    }

    this.refreshPresetChips(profile, store);
    updateCurveGraph(this.curveElement, profile.aim);

    for (const [id, button] of this.modeCards) {
      const active = hudStyle.layoutMode === id;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    for (const [id, button] of this.cornerButtons) {
      const active = hudStyle.corner === id;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    for (const [id, button] of this.themeSwatches) {
      const active = hudStyle.theme === id;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    for (const [id, button] of this.shapeButtons) {
      const active = hudStyle.shape === id;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    }

    const fieldSignature = `${profile.id}\u0000${profile.name}\u0000${profile.matchUrlSlug ?? ''}`;
    if (fieldSignature !== this.profileFieldSignature) {
      this.profileFieldSignature = fieldSignature;
      this.renameInput.value = profile.name;
      this.matchUrlInput.value = profile.matchUrlSlug ?? '';
    }

    this.renderKeysList();
    this.updateStatusPill(this.host.getTelemetry());
    if (this.open) this.updateTelemetry();
  }

  private setActiveTab(tab: TabId): void {
    this.activeTab = tab;
    for (const [id, button] of this.tabButtons) {
      const active = id === tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    }
    for (const [id, panel] of this.tabPanels) {
      panel.hidden = id !== tab;
    }
  }

  private buildHudControls(): void {
    const modeCards = this.root.querySelector(
      '#xah-mode-cards',
    ) as HTMLDivElement;
    for (const card of MODE_CARDS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'xah-mode-card';
      button.dataset.modeCard = card.id;
      button.setAttribute('aria-pressed', 'false');
      button.innerHTML = `
        <span class="xah-mode-icon">${card.icon}</span>
        <span>
          <span class="xah-mode-title">${card.label}</span>
          <span class="xah-mode-desc">${card.description}</span>
        </span>
      `;
      button.addEventListener('click', () => {
        this.updateHudStyle({ layoutMode: card.id });
        this.host.toast(`HUD layout set to ${card.label}.`);
      });
      this.modeCards.set(card.id, button);
      modeCards.appendChild(button);
    }

    const cornerGrid = this.root.querySelector(
      '#xah-corner-grid',
    ) as HTMLDivElement;
    for (const corner of CORNER_OPTIONS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'xah-seg-btn';
      button.dataset.corner = corner.id;
      button.textContent = corner.label;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        this.updateHudStyle({ corner: corner.id });
      });
      this.cornerButtons.set(corner.id, button);
      cornerGrid.appendChild(button);
    }

    const themeGrid = this.root.querySelector(
      '#xah-theme-grid',
    ) as HTMLDivElement;
    for (const theme of THEME_OPTIONS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'xah-swatch-btn';
      button.dataset.theme = theme.id;
      button.setAttribute('aria-pressed', 'false');
      const dot = document.createElement('span');
      dot.className = 'xah-swatch-dot';
      dot.style.background = theme.color;
      const label = document.createElement('span');
      label.textContent = theme.label;
      button.append(dot, label);
      button.addEventListener('click', () => {
        this.updateHudStyle({ theme: theme.id });
      });
      this.themeSwatches.set(theme.id, button);
      themeGrid.appendChild(button);
    }

    const shapeGrid = this.root.querySelector(
      '#xah-shape-grid',
    ) as HTMLDivElement;
    for (const shape of SHAPE_OPTIONS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'xah-seg-btn';
      button.dataset.shape = shape.id;
      button.textContent = shape.label;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', () => {
        this.updateHudStyle({ shape: shape.id });
      });
      this.shapeButtons.set(shape.id, button);
      shapeGrid.appendChild(button);
    }
  }

  private updateHudStyle(patch: Partial<HudStyleConfig>): void {
    const profile = this.host.getProfile();
    const style: HudStyleConfig = {
      ...createDefaultHudStyle(),
      ...(profile.hudStyle ?? {}),
      ...patch,
    };
    this.host.updateProfile({ hudStyle: style });
  }

  private refreshPresetChips(profile: GameProfile, store: ProfileStore): void {
    const customPresets = store.customAimPresets ?? [];
    const structureSignature = [
      ...AIM_PRESETS.map((preset) => `b:${preset.id}:${preset.label}`),
      ...customPresets.map((preset) => `c:${preset.id}:${preset.name}`),
    ].join('|');
    if (structureSignature !== this.presetStructureSignature) {
      this.presetStructureSignature = structureSignature;
      this.presetChipWraps.clear();
      this.presetGrid.replaceChildren();

      for (const preset of AIM_PRESETS) {
        const wrap = document.createElement('div');
        wrap.className = 'xah-preset-chip-wrap';
        wrap.dataset.presetId = preset.id;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'xah-preset-chip';
        chip.textContent = preset.label;
        chip.title = preset.description;
        chip.setAttribute('aria-pressed', 'false');
        chip.addEventListener('click', () => {
          this.host.applyAimPreset(preset.id as AimPresetId);
          this.host.toast(
            `Aim feel preset applied: ${preset.label}. Mapped keys stay untouched.`,
          );
        });
        wrap.appendChild(chip);
        this.presetChipWraps.set(preset.id, wrap);
        this.presetGrid.appendChild(wrap);
      }

      for (const preset of customPresets) {
        const wrap = document.createElement('div');
        wrap.className = 'xah-preset-chip-wrap';
        wrap.dataset.presetId = preset.id;

        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'xah-preset-chip';
        chip.textContent = preset.name;
        chip.title = preset.description ?? 'Custom aim feel preset';
        chip.setAttribute('aria-pressed', 'false');
        chip.addEventListener('click', () => {
          this.host.applyAimPreset(preset.id);
          this.host.toast(
            `Aim feel preset applied: ${preset.name}. Mapped keys stay untouched.`,
          );
        });

        const actions = document.createElement('span');
        actions.className = 'xah-preset-actions';
        const rename = document.createElement('button');
        rename.type = 'button';
        rename.className = 'xah-preset-mini';
        rename.textContent = 'Rename';
        rename.title = `Rename ${preset.name}`;
        rename.addEventListener('click', (event) => {
          event.stopPropagation();
          this.openPresetEditor({ type: 'rename', presetId: preset.id });
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'xah-preset-mini xah-mini-danger';
        remove.textContent = 'Delete';
        remove.title = `Delete ${preset.name}`;
        remove.addEventListener('click', (event) => {
          event.stopPropagation();
          this.host.deleteCustomAimPreset(preset.id);
          this.host.toast(`Custom preset deleted: ${preset.name}.`);
        });
        actions.append(rename, remove);
        wrap.append(chip, actions);
        this.presetChipWraps.set(preset.id, wrap);
        this.presetGrid.appendChild(wrap);
      }
    }

    let activeId: string | null = null;
    let activeLabel: string | null = null;
    for (const preset of AIM_PRESETS) {
      if (compareAimToPreset(profile.aim, preset.aim)) {
        activeId = preset.id;
        activeLabel = preset.label;
        break;
      }
    }
    if (!activeId) {
      for (const preset of customPresets) {
        if (compareAimToPreset(profile.aim, preset.aim)) {
          activeId = preset.id;
          activeLabel = preset.name;
          break;
        }
      }
    }
    for (const [id, wrap] of this.presetChipWraps) {
      const isActive = id === activeId;
      wrap.classList.toggle('active', isActive);
      const chip = wrap.querySelector('.xah-preset-chip');
      if (chip) chip.setAttribute('aria-pressed', String(isActive));
    }
    this.presetStatus.textContent = activeLabel
      ? `Active feel: ${activeLabel}`
      : 'Active feel: Custom (manual tuning)';
  }

  private openPresetEditor(mode: Exclude<PresetEditorMode, null>): void {
    this.presetEditorMode = mode;
    this.presetEditorRow.hidden = false;
    if (mode.type === 'rename') {
      const preset = (this.host.getStore().customAimPresets ?? []).find(
        (item) => item.id === mode.presetId,
      );
      this.presetEditorInput.value = preset?.name ?? '';
      this.presetEditorInput.placeholder = 'New preset name';
    } else {
      this.presetEditorInput.value = '';
      this.presetEditorInput.placeholder = 'Preset name';
    }
    this.presetEditorInput.focus();
    this.presetEditorInput.select();
  }

  private hidePresetEditor(): void {
    this.presetEditorMode = null;
    this.presetEditorRow.hidden = true;
  }

  private commitPresetEditor(): void {
    const mode = this.presetEditorMode;
    if (!mode) return;
    const name = this.presetEditorInput.value.trim();
    if (!name) {
      this.host.toast('Enter a preset name first.');
      return;
    }
    if (mode.type === 'save') {
      this.host.saveCustomAimPreset(name);
      this.host.toast(`Saved custom aim feel preset: ${name}.`);
    } else {
      this.host.renameCustomAimPreset(mode.presetId, name);
      this.host.toast(`Custom preset renamed to ${name}.`);
    }
    this.hidePresetEditor();
  }

  private renderKeysList(force = false): void {
    const profile = this.host.getProfile();
    const captureKey = this.captureState
      ? JSON.stringify(this.captureState.target)
      : 'null';
    const signature = `${JSON.stringify(profile.badges)}\u0000${profile.walkKeyCode ?? ''}\u0000${captureKey}`;
    if (!force && signature === this.keysSignature) return;
    this.keysSignature = signature;

    this.keysList.replaceChildren();
    this.moveGrid.replaceChildren();

    for (const badge of profile.badges) {
      const button = badge.button;
      const target = this.captureState?.target;
      const extraBindings = badge.extraBindings ?? [];

      const row = document.createElement('div');
      row.className = 'xah-key-row';
      row.dataset.button = button;

      const buttonCol = document.createElement('div');
      buttonCol.className = 'xah-key-button';
      const glyph = document.createElement('span');
      glyph.className = keyGlyphClass(button);
      glyph.textContent = keyGlyph(button);
      const name = document.createElement('span');
      name.className = 'xah-key-name';
      name.textContent = button;
      buttonCol.append(glyph, name);

      const bindingsCol = document.createElement('div');
      bindingsCol.className = 'xah-bindings';

      const primaryListening =
        target?.kind === 'primary' && target.button === button;
      const primaryRow = document.createElement('div');
      primaryRow.className = 'xah-binding-row';
      const primaryButton = document.createElement('button');
      primaryButton.type = 'button';
      primaryButton.className = 'xah-bind-btn';
      primaryButton.dataset.bind = 'primary';
      primaryButton.dataset.button = button;
      primaryButton.title =
        'Click to record a key, mouse button, wheel pulse, or chord (Ctrl+1)';
      if (primaryListening) {
        primaryButton.classList.add('listening');
        primaryButton.textContent = 'Press key / combo…';
      } else {
        const label = displayBindingLabel(
          badge.keyCode,
          badge.label,
          badge.modifiers,
        );
        if (label === '---') primaryButton.classList.add('blank');
        primaryButton.textContent = label;
      }
      const primaryClear = document.createElement('button');
      primaryClear.type = 'button';
      primaryClear.className = 'xah-icon-btn';
      primaryClear.dataset.clear = 'primary';
      primaryClear.dataset.button = button;
      primaryClear.title = `Clear ${button} binding`;
      primaryClear.textContent = '×';
      const primaryToggleLabel = document.createElement('label');
      primaryToggleLabel.className = 'xah-toggle-label';
      primaryToggleLabel.title = 'Press once to toggle this button on/off';
      const primaryToggle = document.createElement('input');
      primaryToggle.type = 'checkbox';
      primaryToggle.checked = badge.toggle === true;
      primaryToggle.dataset.toggle = 'primary';
      primaryToggle.dataset.button = button;
      primaryToggleLabel.append(primaryToggle, document.createTextNode('Toggle'));
      primaryRow.append(primaryButton, primaryClear, primaryToggleLabel);
      bindingsCol.appendChild(primaryRow);

      const extraCount = extraBindings.length;
      const showPhantomExtra =
        target?.kind === 'extra' &&
        target.button === button &&
        target.index >= extraCount;
      const totalExtraRows = showPhantomExtra ? extraCount + 1 : extraCount;
      for (let index = 0; index < totalExtraRows; index += 1) {
        const binding = index < extraCount ? extraBindings[index] : null;
        const extraListening =
          target?.kind === 'extra' &&
          target.button === button &&
          target.index === index;
        const extraRow = document.createElement('div');
        extraRow.className = 'xah-binding-row';

        const bindButton = document.createElement('button');
        bindButton.type = 'button';
        bindButton.className = 'xah-bind-btn';
        bindButton.dataset.bind = 'extra';
        bindButton.dataset.button = button;
        bindButton.dataset.index = String(index);
        bindButton.title =
          'Click to record a key, mouse button, wheel pulse, or chord (Ctrl+1)';
        if (extraListening) {
          bindButton.classList.add('listening');
          bindButton.textContent = 'Press key / combo…';
        } else if (binding) {
          bindButton.textContent = displayBindingLabel(
            binding.keyCode,
            binding.label,
            binding.modifiers,
          );
        } else {
          bindButton.textContent = '---';
          bindButton.classList.add('blank');
        }

        const clearButton = document.createElement('button');
        clearButton.type = 'button';
        clearButton.className = 'xah-icon-btn';
        clearButton.dataset.clear = 'extra';
        clearButton.dataset.button = button;
        clearButton.dataset.index = String(index);
        clearButton.title = `Remove combo binding ${index + 1} for ${button}`;
        clearButton.textContent = '×';

        const toggleLabel = document.createElement('label');
        toggleLabel.className = 'xah-toggle-label';
        toggleLabel.title = 'Press once to toggle this button on/off';
        const toggle = document.createElement('input');
        toggle.type = 'checkbox';
        toggle.checked = binding?.toggle === true;
        toggle.dataset.toggle = 'extra';
        toggle.dataset.button = button;
        toggle.dataset.index = String(index);
        toggleLabel.append(toggle, document.createTextNode('Toggle'));

        extraRow.append(bindButton, clearButton, toggleLabel);
        bindingsCol.appendChild(extraRow);
      }

      const addCombo = document.createElement('button');
      addCombo.type = 'button';
      addCombo.className = 'xah-add-combo';
      addCombo.dataset.addCombo = button;
      addCombo.textContent = '+ Add Combo';
      bindingsCol.appendChild(addCombo);

      row.append(buttonCol, bindingsCol);
      this.keysList.appendChild(row);
    }

    const moveBindings = cloneMoveBindings(profile.moveBindings);
    for (const direction of MOVE_DIRECTIONS) {
      const code = moveBindings[direction];
      const isListening =
        this.captureState?.target.kind === 'move' &&
        this.captureState.target.direction === direction;
      const item = document.createElement('div');
      item.className = 'xah-move-item';

      const label = document.createElement('span');
      label.className = 'xah-move-dir';
      label.textContent = MOVE_DIRECTION_LABELS[direction];

      const bindButton = document.createElement('button');
      bindButton.type = 'button';
      bindButton.className = 'xah-bind-btn';
      bindButton.dataset.bind = 'move';
      bindButton.dataset.direction = direction;
      bindButton.title = 'Click to rebind this L-Stick direction';
      if (isListening) {
        bindButton.classList.add('listening');
        bindButton.textContent = 'Press key…';
      } else {
        const formatted = formatMoveCode(code);
        if (formatted === '---') bindButton.classList.add('blank');
        bindButton.textContent = formatted;
      }

      const clearButton = document.createElement('button');
      clearButton.type = 'button';
      clearButton.className = 'xah-icon-btn';
      clearButton.dataset.clear = 'move';
      clearButton.dataset.direction = direction;
      clearButton.title = `Clear ${MOVE_DIRECTION_LABELS[direction]} binding`;
      clearButton.textContent = '×';

      item.append(label, bindButton, clearButton);
      this.moveGrid.appendChild(item);
    }

    const walkCode = profile.walkKeyCode ?? '';
    const walkListening = this.captureState?.target.kind === 'walk';
    const walkItem = document.createElement('div');
    walkItem.className = 'xah-move-item';
    const walkLabel = document.createElement('span');
    walkLabel.className = 'xah-move-dir';
    walkLabel.textContent = 'Walk / Stealth Key';
    const walkButton = document.createElement('button');
    walkButton.type = 'button';
    walkButton.className = 'xah-bind-btn';
    walkButton.dataset.bind = 'walk';
    walkButton.title = 'Hold this key to slow the L-Stick for stealth movement';
    if (walkListening) {
      walkButton.classList.add('listening');
      walkButton.textContent = 'Press key…';
    } else {
      const formatted = formatMoveCode(walkCode);
      if (formatted === '---') walkButton.classList.add('blank');
      walkButton.textContent = formatted;
    }
    const walkClear = document.createElement('button');
    walkClear.type = 'button';
    walkClear.className = 'xah-icon-btn';
    walkClear.dataset.clear = 'walk';
    walkClear.title = 'Clear Walk / Stealth key';
    walkClear.textContent = '×';
    walkItem.append(walkLabel, walkButton, walkClear);
    this.moveGrid.appendChild(walkItem);
  }

  private startCapture(target: CaptureTarget): void {
    this.removeCaptureListeners();
    this.captureState = { target };
    this.renderKeysList(true);

    this.captureKeyHandler = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.cancelCapture();
        return;
      }
      if (event.repeat) return;
      if (modifierForCode(event.code) !== null || !event.code) {
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.code === 'Backspace' || event.code === 'Delete') {
        this.clearCaptureTarget(target);
        return;
      }
      const modifiers =
        target.kind === 'primary' || target.kind === 'extra'
          ? modifiersFromEvent(event)
          : [];
      this.applyCapture(target, event.code, modifiers);
    };

    this.captureMouseHandler = (event: MouseEvent) => {
      const code = mouseCodeForButton(event.button);
      if (!code) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const modifiers =
        target.kind === 'primary' || target.kind === 'extra'
          ? modifiersFromEvent(event)
          : [];
      this.applyCapture(target, code, modifiers);
    };

    this.captureWheelHandler = (event: WheelEvent) => {
      const code = wheelCodeFromDelta(event.deltaY);
      if (!code) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const modifiers =
        target.kind === 'primary' || target.kind === 'extra'
          ? modifiersFromEvent(event)
          : [];
      this.applyCapture(target, code, modifiers);
    };

    this.captureContextHandler = (event: MouseEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    window.addEventListener('keydown', this.captureKeyHandler, true);
    window.addEventListener('mousedown', this.captureMouseHandler, true);
    window.addEventListener('wheel', this.captureWheelHandler, {
      capture: true,
      passive: false,
    });
    window.addEventListener('contextmenu', this.captureContextHandler, true);
  }

  private removeCaptureListeners(): void {
    if (this.captureKeyHandler) {
      window.removeEventListener('keydown', this.captureKeyHandler, true);
      this.captureKeyHandler = null;
    }
    if (this.captureMouseHandler) {
      window.removeEventListener('mousedown', this.captureMouseHandler, true);
      this.captureMouseHandler = null;
    }
    if (this.captureWheelHandler) {
      window.removeEventListener('wheel', this.captureWheelHandler, true);
      this.captureWheelHandler = null;
    }
    if (this.captureContextHandler) {
      window.removeEventListener('contextmenu', this.captureContextHandler, true);
      this.captureContextHandler = null;
    }
  }

  private cancelCapture(shouldRender = true): void {
    const hadCapture =
      this.captureState !== null ||
      this.captureKeyHandler !== null ||
      this.captureMouseHandler !== null ||
      this.captureWheelHandler !== null;
    this.removeCaptureListeners();
    this.captureState = null;
    if (hadCapture && shouldRender) this.renderKeysList(true);
  }

  private applyCapture(
    target: CaptureTarget,
    keyCode: string,
    modifiers: ModifierKey[],
  ): void {
    this.removeCaptureListeners();
    this.captureState = null;
    const profile = this.host.getProfile();
    const badges = cloneBadges(profile.badges);

    if (target.kind === 'primary') {
      const mapping = badges.find((badge) => badge.button === target.button);
      if (mapping) {
        mapping.keyCode = keyCode;
        if (modifiers.length > 0) {
          mapping.modifiers = modifiers;
        } else {
          delete mapping.modifiers;
        }
        mapping.label = formatBindingLabel({
          keyCode,
          label: '',
          modifiers,
        });
      }
      this.host.updateProfile({ badges });
      this.host.toast(
        `${target.button} bound to ${displayBindingLabel(keyCode, '', modifiers)}.`,
      );
      return;
    }

    if (target.kind === 'extra') {
      const mapping = badges.find((badge) => badge.button === target.button);
      if (mapping) {
        const extras = (mapping.extraBindings ?? []).map((binding) => ({
          ...binding,
          ...(binding.modifiers
            ? { modifiers: [...binding.modifiers] }
            : {}),
        }));
        const nextBinding: InputBinding = {
          keyCode,
          label: formatBindingLabel({ keyCode, label: '', modifiers }),
          ...(modifiers.length > 0 ? { modifiers } : {}),
        };
        if (target.index >= extras.length) {
          extras.push(nextBinding);
        } else {
          const existing = extras[target.index];
          extras[target.index] = {
            ...nextBinding,
            ...(existing.toggle === true ? { toggle: true } : {}),
          };
        }
        mapping.extraBindings = extras;
      }
      this.host.updateProfile({ badges });
      this.host.toast(
        `${target.button} combo bound to ${displayBindingLabel(keyCode, '', modifiers)}.`,
      );
      return;
    }

    if (target.kind === 'move') {
      const moveBindings = cloneMoveBindings(profile.moveBindings);
      moveBindings[target.direction] = keyCode;
      this.host.updateProfile({ moveBindings });
      this.host.toast(
        `${MOVE_DIRECTION_LABELS[target.direction]} bound to ${formatMoveCode(keyCode)}.`,
      );
      return;
    }

    this.host.updateProfile({ walkKeyCode: keyCode });
    this.host.toast(`Walk / Stealth key bound to ${formatMoveCode(keyCode)}.`);
  }

  private clearCaptureTarget(target: CaptureTarget): void {
    this.removeCaptureListeners();
    this.captureState = null;

    if (target.kind === 'extra') {
      const profile = this.host.getProfile();
      const mapping = profile.badges.find(
        (badge) => badge.button === target.button,
      );
      const extras = mapping?.extraBindings ?? [];
      if (target.index >= extras.length) {
        this.renderKeysList(true);
        return;
      }
    }

    this.clearBinding(target);
  }

  private clearBinding(target: CaptureTarget): void {
    const profile = this.host.getProfile();
    if (target.kind === 'primary') {
      const badges = cloneBadges(profile.badges);
      const mapping = badges.find((badge) => badge.button === target.button);
      if (mapping) {
        mapping.keyCode = '';
        mapping.label = '---';
        delete mapping.modifiers;
      }
      this.host.updateProfile({ badges });
      this.host.toast(`Cleared ${target.button} binding.`);
      return;
    }
    if (target.kind === 'extra') {
      const badges = cloneBadges(profile.badges);
      const mapping = badges.find((badge) => badge.button === target.button);
      if (mapping) {
        const extras = [...(mapping.extraBindings ?? [])];
        extras.splice(target.index, 1);
        if (extras.length > 0) {
          mapping.extraBindings = extras;
        } else {
          delete mapping.extraBindings;
        }
      }
      this.host.updateProfile({ badges });
      this.host.toast(`Removed combo ${target.index + 1} from ${target.button}.`);
      return;
    }
    if (target.kind === 'move') {
      const moveBindings = cloneMoveBindings(profile.moveBindings);
      moveBindings[target.direction] = '';
      this.host.updateProfile({ moveBindings });
      this.host.toast(`Cleared ${MOVE_DIRECTION_LABELS[target.direction]} binding.`);
      return;
    }
    this.host.updateProfile({ walkKeyCode: '' });
    this.host.toast('Cleared Walk / Stealth key.');
  }

  private startTelemetryPolling(): void {
    this.stopTelemetryPolling();
    this.updateTelemetry();
    this.telemetryTimer = window.setInterval(() => {
      if (this.open && !this.destroyed) this.updateTelemetry();
    }, TELEMETRY_POLL_MS);
  }

  private stopTelemetryPolling(): void {
    if (this.telemetryTimer !== null) {
      window.clearInterval(this.telemetryTimer);
      this.telemetryTimer = null;
    }
  }

  private updateStatusPill(telemetry: AimTelemetry): void {
    const lockLabel = telemetry.pointerLocked ? 'Locked' : 'Unlocked';
    this.statusPill.textContent = `${telemetry.mode} · ${lockLabel}`;
    this.statusPill.classList.toggle(
      'xah-pill-aim',
      telemetry.mode === 'aim-engine',
    );
    this.statusPill.classList.toggle(
      'xah-pill-locked',
      telemetry.pointerLocked,
    );
  }

  private updateTelemetry(): void {
    if (this.destroyed) return;
    const telemetry = this.host.getTelemetry();

    const setText = (key: TelemetryKey, text: string): void => {
      const element = this.telemetryElements.get(key);
      if (element) element.textContent = text;
    };
    const setTone = (
      key: TelemetryKey,
      tone: 'good' | 'error',
      active: boolean,
    ): void => {
      const element = this.telemetryElements.get(key);
      if (!element) return;
      const className =
        tone === 'good' ? 'xah-telemetry-good' : 'xah-telemetry-error';
      element.classList.toggle(className, active);
    };

    const lockLabel = telemetry.pointerLocked ? 'Locked' : 'Unlocked';
    const summary = `Mode: ${telemetry.mode} · Lock: ${lockLabel} · ${Math.round(telemetry.mouseEventsPerSec)} ev/s · Stick: ${formatMetric(telemetry.stickX, 2)} / ${formatMetric(telemetry.stickY, 2)}`;
    this.telemetrySummary.textContent = summary;
    this.telemetrySummary.title = summary;
    this.updateStatusPill(telemetry);

    setText('mode', telemetry.mode);
    setTone('mode', 'good', telemetry.mode === 'aim-engine');

    setText('pointerLocked', lockLabel);
    setTone('pointerLocked', 'good', telemetry.pointerLocked);

    setText('lockError', telemetry.lockError ? telemetry.lockError : 'None');
    setTone('lockError', 'error', Boolean(telemetry.lockError));

    setText('mouseEventsPerSec', String(Math.round(telemetry.mouseEventsPerSec)));
    setText(
      'rawDxDy',
      `${formatMetric(telemetry.rawDx, 1)} / ${formatMetric(telemetry.rawDy, 1)}`,
    );
    setText(
      'stickXy',
      `${formatMetric(telemetry.stickX, 2)} / ${formatMetric(telemetry.stickY, 2)}`,
    );

    setText('gamepadInjected', telemetry.gamepadInjected ? 'Yes' : 'No');
    setTone('gamepadInjected', 'good', telemetry.gamepadInjected);

    setText('unadjustedBlocked', telemetry.unadjustedBlocked ? 'Yes' : 'No');
    setTone('unadjustedBlocked', 'good', telemetry.unadjustedBlocked);

    const adsActive = telemetry.adsActive === true;
    setText('adsActive', adsActive ? 'Yes' : 'No');
    setTone('adsActive', 'good', adsActive);

    setText('eventSource', telemetry.eventSource ?? 'mousemove');
    setText('peakStick', formatMetric(telemetry.peakStick ?? 0, 2));
    setText('lastDtMs', formatMetric(telemetry.lastDtMs ?? 0, 1));

    const profile = this.host.getProfile();
    const radarWidget =
      this.radarElement.querySelector<HTMLElement>('.av-radar');
    if (radarWidget) {
      updateStickRadar(radarWidget, telemetry.stickX, telemetry.stickY, profile.aim);
    }
  }

  private exportProfile(): void {
    const profile = this.host.getProfile();
    const json = this.host.exportProfileJson();
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${sanitizeFileName(profile.name)}.xcloud-aimhud.json`;
      anchor.style.display = 'none';
      this.root.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      this.host.toast(`Exported "${profile.name}" profile JSON.`);
    } catch {
      this.host.toast('Could not export the profile JSON.');
    }
  }

  private bindEvents(): void {
    const closeButton = this.root.querySelector(
      '.xah-close',
    ) as HTMLButtonElement;
    closeButton.addEventListener('click', () => this.setOpen(false));

    this.profileSelect.addEventListener('change', () => {
      this.host.selectProfile(this.profileSelect.value);
    });

    this.modeSelect.addEventListener('change', () => {
      const mode = this.modeSelect.value as EngineMode;
      this.host.updateProfile({ mode });
      this.host.toast(
        mode === 'aim-engine'
          ? 'aim-engine enabled. Press F7 to lock the mouse.'
          : 'overlay-only enabled.',
      );
    });

    this.adsModeSelect.addEventListener('change', () => {
      const profile = this.host.getProfile();
      const adsToggle = this.adsModeSelect.value === 'toggle';
      this.host.updateProfile({
        aim: { ...profile.aim, adsToggle },
      });
    });

    this.deadzoneShapeSelect.addEventListener('change', () => {
      const profile = this.host.getProfile();
      const deadzoneShape =
        this.deadzoneShapeSelect.value === 'axial' ? 'axial' : 'circular';
      this.host.updateProfile({
        aim: { ...profile.aim, deadzoneShape },
      });
    });

    this.mouseTargetStickSelect.addEventListener('change', () => {
      const profile = this.host.getProfile();
      const mouseTargetStick =
        this.mouseTargetStickSelect.value === 'left' ? 'left' : 'right';
      this.host.updateProfile({
        aim: { ...profile.aim, mouseTargetStick },
      });
    });

    this.unadjustedCheckbox.addEventListener('change', () => {
      const profile = this.host.getProfile();
      this.host.updateProfile({
        aim: {
          ...profile.aim,
          disableUnadjustedMovement: this.unadjustedCheckbox.checked,
        },
      });
    });

    this.hudVisibleCheckbox.addEventListener('change', () => {
      this.host.updateProfile({ hudVisible: this.hudVisibleCheckbox.checked });
    });

    this.showHistoryCheckbox.addEventListener('change', () => {
      this.updateHudStyle({
        showInputHistory: this.showHistoryCheckbox.checked,
      });
    });

    this.presetEditorInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        this.commitPresetEditor();
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        this.hidePresetEditor();
      }
    });
    (
      this.root.querySelector(
        '#xah-preset-editor-save',
      ) as HTMLButtonElement
    ).addEventListener('click', () => this.commitPresetEditor());
    (
      this.root.querySelector(
        '#xah-preset-editor-cancel',
      ) as HTMLButtonElement
    ).addEventListener('click', () => this.hidePresetEditor());

    const actions: Record<string, () => void> = {
      'save-preset': () => this.openPresetEditor({ type: 'save' }),
      'clear-keys': () => {
        this.host.clearAllKeys();
        this.host.toast('Cleared all action, combo, movement, and walk keys on the active profile.');
      },
      'fps-preset': () => {
        this.host.loadFpsPreset();
        this.host.toast('Loaded the FPS WASD key preset. Aim settings stay untouched.');
      },
      'save-rename': () => {
        const name = this.renameInput.value.trim();
        if (!name) {
          this.host.toast('Profile name cannot be empty.');
          return;
        }
        this.host.renameProfile(name);
        this.host.toast(`Profile renamed to "${name}".`);
      },
      new: () => {
        this.host.createProfile();
        this.host.toast('Created a new blank profile.');
      },
      duplicate: () => {
        this.host.duplicateProfile();
        this.host.toast('Duplicated the active profile.');
      },
      delete: () => {
        if (this.host.getStore().profiles.length <= 1) return;
        this.host.deleteProfile();
        this.host.toast('Deleted the active profile.');
      },
      'reset-badges': () => {
        this.host.resetBadgePositions();
        this.host.toast('Reset floating badge positions.');
      },
      'save-url': () => {
        const slug = this.matchUrlInput.value.trim();
        this.host.updateProfile({ matchUrlSlug: slug });
        this.host.toast(
          slug
            ? `Auto-switch URL text saved: ${slug}.`
            : 'Auto-switch by URL disabled for this profile.',
        );
      },
      export: () => this.exportProfile(),
      import: () => this.fileInput.click(),
    };
    for (const button of Array.from(
      this.root.querySelectorAll<HTMLButtonElement>('button[data-action]'),
    )) {
      const action = button.dataset.action;
      if (!action || !actions[action]) continue;
      button.addEventListener('click', actions[action]);
    }

    this.renameInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        actions['save-rename']();
      }
    });
    this.matchUrlInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        actions['save-url']();
      }
    });

    this.fileInput.addEventListener('change', () => {
      const file = this.fileInput.files?.[0];
      if (!file) return;
      const selectedFile = file;
      this.fileInput.value = '';
      void selectedFile
        .text()
        .then((text) => {
          const ok = this.host.importProfileJson(text);
          this.host.toast(
            ok
              ? 'Profile imported and activated.'
              : 'Invalid profile JSON: the file was not imported.',
          );
        })
        .catch(() => {
          this.host.toast('Could not read the selected JSON file.');
        });
    });

    for (const [key, field] of this.sliderInputs) {
      field.input.addEventListener('input', () => {
        const value = Number(field.input.value);
        if (!Number.isFinite(value)) return;
        field.readout.textContent = field.definition.format(value);
        if (key === 'hudOpacity') {
          this.host.updateProfile({ hudOpacity: value });
          return;
        }
        if (key === 'buttonScale') {
          this.updateHudStyle({ buttonScale: value });
          return;
        }
        if (key === 'walkSpeed') {
          this.host.updateProfile({ walkSpeed: value });
          return;
        }
        const profile = this.host.getProfile();
        if (key === 'turnSpeed') {
          const currentX = profile.aim.sensitivityX;
          const currentY = profile.aim.sensitivityY;
          const ratio =
            currentX > 0 &&
            Number.isFinite(currentX) &&
            Number.isFinite(currentY)
              ? currentY / currentX
              : DEFAULT_SENSITIVITY_RATIO;
          const nextY = Math.min(
            PROFILE_LIMITS.sensitivity.max,
            Math.max(PROFILE_LIMITS.sensitivity.min, value * ratio),
          );
          this.host.updateProfile({
            aim: {
              ...profile.aim,
              sensitivityX: value,
              sensitivityY: nextY,
            },
          });
          return;
        }
        this.host.updateProfile({
          aim: { ...profile.aim, [key]: value },
        });
      });
    }

    this.keysList.addEventListener('click', (event) => {
      const targetEl = event.target as Element | null;
      if (!targetEl) return;
      const clearEl = targetEl.closest('[data-clear]') as HTMLElement | null;
      if (clearEl) {
        const kind = clearEl.dataset.clear;
        if (kind === 'primary') {
          const button = clearEl.dataset.button as XboxButton | undefined;
          if (button) this.clearBinding({ kind: 'primary', button });
          return;
        }
        if (kind === 'extra') {
          const button = clearEl.dataset.button as XboxButton | undefined;
          const index = Number(clearEl.dataset.index);
          if (button && Number.isFinite(index)) {
            if (this.isPendingExtra(button, index)) {
              this.cancelCapture();
            } else {
              this.clearBinding({ kind: 'extra', button, index });
            }
          }
          return;
        }
      }
      const addEl = targetEl.closest('[data-add-combo]') as HTMLElement | null;
      if (addEl) {
        const button = addEl.dataset.addCombo as XboxButton | undefined;
        if (!button) return;
        const profile = this.host.getProfile();
        const mapping = profile.badges.find((badge) => badge.button === button);
        this.startCapture({
          kind: 'extra',
          button,
          index: mapping?.extraBindings?.length ?? 0,
        });
        return;
      }
      const bindEl = targetEl.closest('[data-bind]') as HTMLElement | null;
      if (!bindEl) return;
      const kind = bindEl.dataset.bind;
      if (kind === 'primary') {
        const button = bindEl.dataset.button as XboxButton | undefined;
        if (button) this.startCapture({ kind: 'primary', button });
      } else if (kind === 'extra') {
        const button = bindEl.dataset.button as XboxButton | undefined;
        const index = Number(bindEl.dataset.index);
        if (button && Number.isFinite(index)) {
          this.startCapture({ kind: 'extra', button, index });
        }
      }
    });

    this.keysList.addEventListener('change', (event) => {
      const targetEl = event.target as HTMLInputElement | null;
      if (!targetEl || targetEl.dataset.toggle === undefined) return;
      const kind = targetEl.dataset.toggle;
      const button = targetEl.dataset.button as XboxButton | undefined;
      if (!button) return;
      const profile = this.host.getProfile();
      const badges = cloneBadges(profile.badges);
      const mapping = badges.find((badge) => badge.button === button);
      if (!mapping) return;
      if (kind === 'primary') {
        if (targetEl.checked) {
          mapping.toggle = true;
        } else {
          delete mapping.toggle;
        }
      } else if (kind === 'extra') {
        const index = Number(targetEl.dataset.index);
        const extras = (mapping.extraBindings ?? []).map((binding) => ({
          ...binding,
          ...(binding.modifiers
            ? { modifiers: [...binding.modifiers] }
            : {}),
        }));
        if (extras[index]) {
          if (targetEl.checked) {
            extras[index].toggle = true;
          } else {
            delete extras[index].toggle;
          }
          mapping.extraBindings = extras;
        }
      }
      this.host.updateProfile({ badges });
    });

    this.moveGrid.addEventListener('click', (event) => {
      const targetEl = event.target as Element | null;
      if (!targetEl) return;
      const clearEl = targetEl.closest('[data-clear]') as HTMLElement | null;
      if (clearEl) {
        const kind = clearEl.dataset.clear;
        if (kind === 'move') {
          const direction = clearEl.dataset.direction as
            | MoveDirection
            | undefined;
          if (direction) this.clearBinding({ kind: 'move', direction });
        } else if (kind === 'walk') {
          this.clearBinding({ kind: 'walk' });
        }
        return;
      }
      const bindEl = targetEl.closest('[data-bind]') as HTMLElement | null;
      if (!bindEl) return;
      const kind = bindEl.dataset.bind;
      if (kind === 'move') {
        const direction = bindEl.dataset.direction as
          | MoveDirection
          | undefined;
        if (direction) this.startCapture({ kind: 'move', direction });
      } else if (kind === 'walk') {
        this.startCapture({ kind: 'walk' });
      }
    });
  }

  private isPendingExtra(button: XboxButton, index: number): boolean {
    const profile = this.host.getProfile();
    const mapping = profile.badges.find((badge) => badge.button === button);
    const length = mapping?.extraBindings?.length ?? 0;
    return index >= length;
  }
}

function keyGlyph(button: XboxButton): string {
  switch (button) {
    case 'DpadUp':
      return '▲';
    case 'DpadDown':
      return '▼';
    case 'DpadLeft':
      return '◀';
    case 'DpadRight':
      return '▶';
    default:
      return button;
  }
}

function keyGlyphClass(button: XboxButton): string {
  const classes = ['xbtn'];
  if (button === 'A' || button === 'B' || button === 'X' || button === 'Y') {
    classes.push('face', button.toLowerCase());
  } else if (button === 'View' || button === 'Menu') {
    classes.push('tiny');
  }
  return classes.join(' ');
}

export function createSettingsPanel(
  shadowRoot: ShadowRoot,
  mount: HTMLElement,
  host: SettingsPanelHost,
): SettingsPanel {
  return new SettingsPanel(shadowRoot, mount, host);
}
