import {
  AIM_PRESETS,
  PROFILE_LIMITS,
  type ProfileStore,
} from '../core/profile-store';
import type {
  AimPresetId,
  AimTelemetry,
  EngineMode,
  GameProfile,
} from '../core/types';

export interface SettingsPanelHost {
  getStore(): ProfileStore;
  getProfile(): GameProfile;
  updateProfile(patch: Partial<GameProfile>): void;
  createProfile(): void;
  duplicateProfile(): void;
  deleteProfile(): void;
  resetBadgePositions(): void;
  clearAllKeys(): void;
  loadFpsPreset(): void;
  applyAimPreset(presetId: AimPresetId): void;
  selectProfile(profileId: string): void;
  exportProfileJson(): string;
  importProfileJson(text: string): boolean;
  getTelemetry(): AimTelemetry;
  toast(message: string): void;
}

type AimNumericKey =
  | 'sensitivityX'
  | 'sensitivityY'
  | 'adsMultiplier'
  | 'antiDeadzone'
  | 'noiseGate'
  | 'responseCurve'
  | 'maxDelta'
  | 'smoothing'
  | 'holdMs';

type SliderKey = AimNumericKey | 'hudOpacity' | 'turnSpeed';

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

interface SliderDefinition {
  key: SliderKey;
  id: string;
  label: string;
  group: 'basic' | 'advanced' | 'hud';
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
  description: string;
  fallback?: number;
}

const TELEMETRY_POLL_MS = 100;
const DEFAULT_TURN_SPEED = 1.8;
const DEFAULT_SENSITIVITY_RATIO = 1.6 / 1.8;
const DEFAULT_SMOOTHING = 0.1;
const DEFAULT_HOLD_MS = 32;

const formatDecimal = (value: number): string => value.toFixed(2);
const formatInteger = (value: number): string => String(Math.round(value));
const formatMilliseconds = (value: number): string =>
  `${Math.round(value)} ms`;

const MODE_EXPLANATION =
  'Overlay + Pointer Lock Fix only shows the HUD and fixes mouse locking. Virtual Aim Engine turns mouse movement into the right stick so the aim sliders below take effect.';

const OVERLAY_ONLY_BANNER_HTML = `
  <div class="xah-banner-title">Aim sliders are inactive in Overlay + Pointer Lock Fix mode</div>
  <div class="xah-banner-text">The aim controls below do NOT control mouse aiming in overlay-only mode. To enable mouse aiming:</div>
  <ol class="xah-banner-steps">
    <li>Press <kbd>F8</kbd> to turn off Better xCloud <strong>Mouse &amp; Keyboard</strong>.</li>
    <li>Switch <strong>Engine mode</strong> to <strong>aim-engine</strong> ("Virtual Aim Engine").</li>
    <li>Press <kbd>F7</kbd> to lock the mouse and start aiming.</li>
  </ol>
`;

const AIM_ENGINE_BANNER_HTML = `
  <div class="xah-banner-title"><span class="xah-banner-dot"></span>Virtual Aim Engine is active</div>
  <div class="xah-banner-text">Click the game view or press <kbd>F7</kbd> to lock the mouse. The aim sliders below are live.</div>
`;

const SLIDER_DEFINITIONS: readonly SliderDefinition[] = [
  {
    key: 'turnSpeed',
    id: 'xah-turn-speed',
    label: 'Turn Speed',
    group: 'basic',
    ...PROFILE_LIMITS.sensitivity,
    step: 0.05,
    format: formatDecimal,
    fallback: DEFAULT_TURN_SPEED,
    description:
      'Left/right and up/down turning speed together. Higher = faster turn; lower = slower, more precise aim.',
  },
  {
    key: 'adsMultiplier',
    id: 'xah-ads-multiplier',
    label: 'Aim Zoom Slowdown',
    group: 'basic',
    ...PROFILE_LIMITS.adsMultiplier,
    step: 0.05,
    format: formatDecimal,
    description:
      'How much slower aiming gets while you hold aim (LT / right mouse). Lower = steadier zoomed aim; higher = faster zoomed aim.',
  },
  {
    key: 'antiDeadzone',
    id: 'xah-anti-deadzone',
    label: 'Stuck-Camera Fix',
    group: 'basic',
    ...PROFILE_LIMITS.antiDeadzone,
    step: 0.01,
    format: formatDecimal,
    description:
      'Minimum push sent to the game so slow mouse moves still turn the camera. Raise if slow movement does nothing; lower if the camera jumps.',
  },
  {
    key: 'smoothing',
    id: 'xah-smoothing',
    label: 'Smoothness',
    group: 'basic',
    ...PROFILE_LIMITS.smoothing,
    step: 0.05,
    format: formatDecimal,
    fallback: DEFAULT_SMOOTHING,
    description:
      'Blends mouse frames for a steadier camera. Higher = smoother feel with a little more lag; 0 = instant raw feel.',
  },
  {
    key: 'hudOpacity',
    id: 'xah-hud-opacity',
    label: 'HUD opacity',
    group: 'hud',
    ...PROFILE_LIMITS.hudOpacity,
    step: 0.01,
    format: formatDecimal,
    description:
      'Fades the on-screen key labels. Higher = clearer; lower = more see-through.',
  },
  {
    key: 'sensitivityX',
    id: 'xah-sensitivity-x',
    label: 'Sensitivity X',
    group: 'advanced',
    ...PROFILE_LIMITS.sensitivity,
    step: 0.05,
    format: formatDecimal,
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
    format: formatDecimal,
    description:
      'Up/down look speed by itself. Higher = faster look; lower = steadier vertical aim.',
  },
  {
    key: 'noiseGate',
    id: 'xah-noise-gate',
    label: 'Noise gate',
    group: 'advanced',
    ...PROFILE_LIMITS.noiseGate,
    step: 0.05,
    format: formatDecimal,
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
    format: formatDecimal,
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
    format: formatInteger,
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
    format: formatMilliseconds,
    fallback: DEFAULT_HOLD_MS,
    description:
      'How long the last aim push lingers between mouse updates so movement does not stutter back to zero. Raise slightly if aiming feels choppy; lower if it keeps drifting after you stop.',
  },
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
  width: min(380px, calc(100vw - 28px));
  max-height: calc(100vh - 28px);
  overflow-y: auto;
  padding: 14px;
  border-radius: 12px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  background: rgba(8, 13, 24, 0.96);
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.65);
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
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.xah-title {
  color: #f8fafc;
  font-size: 15px;
  font-weight: 800;
  letter-spacing: 0.01em;
}
.xah-subtitle {
  margin-top: 2px;
  color: #94a3b8;
  font-size: 10.5px;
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
.xah-section {
  padding: 10px 0;
  border-top: 1px solid rgba(255, 255, 255, 0.1);
}
.xah-section:first-of-type {
  padding-top: 0;
  border-top: none;
}
.xah-section-title {
  margin-bottom: 8px;
  color: #f1f5f9;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.07em;
  text-transform: uppercase;
}
.xah-subsection-title {
  margin: 12px 0 6px;
  color: #e2e8f0;
  font-size: 10.5px;
  font-weight: 800;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}
.xah-label {
  display: block;
  margin-bottom: 4px;
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 600;
}
.xah-select {
  width: 100%;
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: #111a2e;
  color: #f1f5f9;
  font: inherit;
  font-size: 11.5px;
  outline: none;
}
.xah-select:focus {
  border-color: #38bdf8;
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.25);
}
.xah-actions {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
  margin-top: 8px;
}
.xah-btn {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(255, 255, 255, 0.07);
  color: #e2e8f0;
  font: inherit;
  font-size: 11px;
  font-weight: 600;
  line-height: 1.25;
  cursor: pointer;
}
.xah-btn-wide {
  grid-column: 1 / -1;
}
.xah-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.14);
  border-color: rgba(255, 255, 255, 0.35);
}
.xah-btn:focus-visible,
.xah-close:focus-visible,
.xah-select:focus-visible {
  outline: 2px solid #38bdf8;
  outline-offset: 1px;
}
.xah-btn:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
.xah-note {
  margin-top: 6px;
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
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.025);
}
.xah-advanced > summary {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 0;
  color: #cbd5e1;
  font-size: 11px;
  font-weight: 800;
  letter-spacing: 0.05em;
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
  padding: 9px 0 10px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}
.xah-preset-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: 6px;
  margin-top: 6px;
}
.xah-preset-btn {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
  width: 100%;
  padding: 7px 8px;
  border-radius: 7px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.05);
  color: #e2e8f0;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.xah-preset-btn:hover {
  background: rgba(255, 255, 255, 0.11);
  border-color: rgba(255, 255, 255, 0.3);
}
.xah-preset-btn:focus-visible {
  outline: 2px solid #38bdf8;
  outline-offset: 1px;
}
.xah-preset-btn.active {
  border-color: #38bdf8;
  background: rgba(14, 116, 144, 0.38);
  box-shadow: inset 0 0 0 1px rgba(56, 189, 248, 0.35);
}
.xah-preset-label {
  color: #f1f5f9;
  font-size: 11.5px;
  font-weight: 800;
  line-height: 1.3;
}
.xah-preset-btn.active .xah-preset-label {
  color: #e0f2fe;
}
.xah-preset-desc {
  color: #94a3b8;
  font-size: 10px;
  line-height: 1.35;
}
.xah-preset-btn.active .xah-preset-desc {
  color: #bae6fd;
}
.xah-preset-status {
  color: #7dd3fc;
  font-weight: 700;
}
.xah-banner {
  margin: 8px 0 11px;
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid;
  font-size: 11px;
  line-height: 1.4;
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
.xah-telemetry-summary {
  padding: 6px 8px;
  border-radius: 7px;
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
.xah-diagnostics-details {
  margin-top: 7px;
}
.xah-diagnostics-details .xah-telemetry {
  padding: 0;
  border: none;
  background: transparent;
}
.xah-telemetry {
  margin: 0;
  padding: 8px 9px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.035);
}
.xah-telemetry-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 3px 0;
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

export class SettingsPanel {
  private readonly host: SettingsPanelHost;
  private readonly root: HTMLDivElement;
  private readonly profileSelect: HTMLSelectElement;
  private readonly modeSelect: HTMLSelectElement;
  private readonly deleteButton: HTMLButtonElement;
  private readonly hudVisibleCheckbox: HTMLInputElement;
  private readonly unadjustedCheckbox: HTMLInputElement;
  private readonly fileInput: HTMLInputElement;
  private readonly aimBanner: HTMLDivElement;
  private readonly presetStatus: HTMLDivElement;
  private readonly telemetrySummary: HTMLDivElement;
  private readonly sliderInputs = new Map<
    SliderKey,
    { input: HTMLInputElement; readout: HTMLOutputElement; definition: SliderDefinition }
  >();
  private readonly presetButtons = new Map<AimPresetId, HTMLButtonElement>();
  private readonly telemetryElements = new Map<TelemetryKey, HTMLElement>();
  private optionsSignature = '';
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
    this.root.setAttribute('aria-label', 'xCloud AimHUD calibration');

    const basicSliders = SLIDER_DEFINITIONS.filter(
      (definition) => definition.group === 'basic',
    );
    const advancedSliders = SLIDER_DEFINITIONS.filter(
      (definition) => definition.group === 'advanced',
    );
    const opacitySlider = SLIDER_DEFINITIONS.find(
      (definition) => definition.group === 'hud',
    );

    this.root.innerHTML = `
      <div class="xah-header">
        <div>
          <div class="xah-title">xCloud AimHUD</div>
          <div class="xah-subtitle">Aim feel, profiles &amp; diagnostics</div>
        </div>
        <button class="xah-close" type="button" title="Close (F10)" aria-label="Close settings">&times;</button>
      </div>

      <section class="xah-section">
        <label class="xah-label" for="xah-profile">Profile</label>
        <select id="xah-profile" class="xah-select"></select>
        <div class="xah-actions">
          <button class="xah-btn xah-btn-wide" type="button" data-action="clear-keys">Clear all keys</button>
          <button class="xah-btn xah-btn-wide" type="button" data-action="fps-preset">Load FPS preset (WASD)</button>
          <button class="xah-btn" type="button" data-action="new">New</button>
          <button class="xah-btn" type="button" data-action="duplicate">Duplicate</button>
          <button class="xah-btn" type="button" data-action="delete">Delete</button>
          <button class="xah-btn" type="button" data-action="reset-badges">Reset Badge Positions</button>
          <button class="xah-btn" type="button" data-action="export">Export JSON</button>
          <button class="xah-btn" type="button" data-action="import">Import JSON</button>
        </div>
        <input id="xah-import-file" type="file" accept=".json,application/json" hidden />
        <div class="xah-note">New profiles start blank. JSON import/export handles one sanitized profile at a time.</div>
      </section>

      <section class="xah-section">
        <div class="xah-section-title">Basic</div>
        <label class="xah-label" for="xah-mode">Engine mode</label>
        <select id="xah-mode" class="xah-select">
          <option value="overlay-only">Overlay + Pointer Lock Fix</option>
          <option value="aim-engine">Virtual Aim Engine</option>
        </select>
        <p class="xah-help">${MODE_EXPLANATION}</p>
        <div id="xah-aim-banner" class="xah-banner" role="status"></div>

        <div class="xah-subsection-title">Aim Feel Preset</div>
        <div id="xah-preset-grid" class="xah-preset-grid"></div>
        <p class="xah-help">Changes mouse aim feel only. Your mapped keys stay untouched.</p>
        <div id="xah-preset-status" class="xah-help xah-preset-status">Active feel: -</div>

        <div class="xah-subsection-title">Basic Aim Sliders</div>
        ${basicSliders.map(sliderFieldHtml).join('')}

        <div class="xah-subsection-title">HUD</div>
        ${opacitySlider ? sliderFieldHtml(opacitySlider) : ''}
        <label class="xah-check">
          <input id="xah-hud-visible" type="checkbox" />
          <span>HUD visible</span>
        </label>
        <p class="xah-help xah-help-indented">Shows or hides the on-screen key labels. Same as pressing Alt+H.</p>
      </section>

      <section class="xah-section">
        <details class="xah-advanced">
          <summary>Advanced Settings</summary>
          <div class="xah-advanced-body">
            ${advancedSliders.map(sliderFieldHtml).join('')}
            <label class="xah-check">
              <input id="xah-disable-unadjusted" type="checkbox" />
              <span>Disable unadjustedMovement</span>
            </label>
            <p class="xah-help xah-help-indented">Turns off Chromium's raw-input Pointer Lock option when Edge or Windows makes the mouse jitter or fail to lock.</p>
          </div>
        </details>
      </section>

      <section class="xah-section">
        <div class="xah-section-title">Live Aim Diagnostics</div>
        <div id="xah-telemetry-summary" class="xah-telemetry-summary" aria-live="polite">Mode: overlay-only · Lock: Unlocked · 0 ev/s · Stick: 0.00 / 0.00</div>
        <details class="xah-advanced xah-diagnostics-details">
          <summary>Full diagnostics</summary>
          <div class="xah-advanced-body">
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
          </div>
        </details>
        <div class="xah-note">Updates 10 times per second only while this panel is open.</div>
      </section>
    `;

    mount.appendChild(this.root);

    this.profileSelect = this.root.querySelector(
      '#xah-profile',
    ) as HTMLSelectElement;
    this.modeSelect = this.root.querySelector('#xah-mode') as HTMLSelectElement;
    this.deleteButton = this.root.querySelector(
      'button[data-action="delete"]',
    ) as HTMLButtonElement;
    this.hudVisibleCheckbox = this.root.querySelector(
      '#xah-hud-visible',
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
    this.presetStatus = this.root.querySelector(
      '#xah-preset-status',
    ) as HTMLDivElement;
    this.telemetrySummary = this.root.querySelector(
      '#xah-telemetry-summary',
    ) as HTMLDivElement;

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

    this.buildPresetButtons();
    this.bindEvents();
    this.refresh();
  }

  isOpen(): boolean {
    return this.open;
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
    this.open = false;
    this.root.hidden = true;
    this.root.remove();
  }

  refresh(): void {
    if (this.destroyed) return;
    const store = this.host.getStore();
    const profile = this.host.getProfile();

    const signature = store.profiles
      .map((item) => `${item.id}\u0000${item.name}`)
      .join('\u0001');
    if (signature !== this.optionsSignature) {
      this.optionsSignature = signature;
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
    this.hudVisibleCheckbox.checked = profile.hudVisible;

    for (const [key, field] of this.sliderInputs) {
      let rawValue: number | undefined;
      if (key === 'hudOpacity') {
        rawValue = profile.hudOpacity;
      } else if (key === 'turnSpeed') {
        rawValue = profile.aim.sensitivityX;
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

    const activePresetId = this.detectActivePreset(profile);
    for (const [id, button] of this.presetButtons) {
      const isActive = id === activePresetId;
      button.classList.toggle('active', isActive);
      button.setAttribute('aria-pressed', String(isActive));
    }
    const activePreset = activePresetId
      ? AIM_PRESETS.find((preset) => preset.id === activePresetId)
      : null;
    this.presetStatus.textContent = activePreset
      ? `Active feel: ${activePreset.label}`
      : 'Active feel: Custom (manual tuning)';

    if (this.open) this.updateTelemetry();
  }

  private buildPresetButtons(): void {
    const grid = this.root.querySelector(
      '#xah-preset-grid',
    ) as HTMLDivElement;
    for (const preset of AIM_PRESETS) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'xah-preset-btn';
      button.dataset.presetId = preset.id;
      button.title = preset.description;
      button.setAttribute('aria-pressed', 'false');

      const label = document.createElement('span');
      label.className = 'xah-preset-label';
      label.textContent = preset.label;

      const description = document.createElement('span');
      description.className = 'xah-preset-desc';
      description.textContent = preset.description;

      button.append(label, description);
      button.addEventListener('click', () => {
        this.host.applyAimPreset(preset.id);
        this.host.toast(
          `Aim feel preset applied: ${preset.label}. Mapped keys stay untouched.`,
        );
      });
      this.presetButtons.set(preset.id, button);
      grid.appendChild(button);
    }
  }

  private detectActivePreset(profile: GameProfile): AimPresetId | null {
    const aim = profile.aim;
    const smoothing = aim.smoothing ?? DEFAULT_SMOOTHING;
    const holdMs = aim.holdMs ?? DEFAULT_HOLD_MS;
    for (const preset of AIM_PRESETS) {
      const candidate = preset.aim;
      const matches =
        nearlyEqual(aim.sensitivityX, candidate.sensitivityX) &&
        nearlyEqual(aim.sensitivityY, candidate.sensitivityY) &&
        nearlyEqual(aim.adsMultiplier, candidate.adsMultiplier) &&
        nearlyEqual(aim.antiDeadzone, candidate.antiDeadzone) &&
        nearlyEqual(aim.noiseGate, candidate.noiseGate) &&
        nearlyEqual(aim.responseCurve, candidate.responseCurve) &&
        nearlyEqual(aim.maxDelta, candidate.maxDelta) &&
        nearlyEqual(
          smoothing,
          candidate.smoothing ?? DEFAULT_SMOOTHING,
        ) &&
        nearlyEqual(holdMs, candidate.holdMs ?? DEFAULT_HOLD_MS);
      if (matches) return preset.id;
    }
    return null;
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
      this.host.updateProfile({
        mode: this.modeSelect.value as EngineMode,
      });
    });

    const actions: Record<string, () => void> = {
      'clear-keys': () => {
        this.host.clearAllKeys();
        this.host.toast('Cleared all action and movement keys on the active profile.');
      },
      'fps-preset': () => {
        this.host.loadFpsPreset();
        this.host.toast('Loaded the FPS WASD preset on the active profile.');
      },
      new: () => this.host.createProfile(),
      duplicate: () => this.host.duplicateProfile(),
      delete: () => this.host.deleteProfile(),
      'reset-badges': () => this.host.resetBadgePositions(),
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
}

export function createSettingsPanel(
  shadowRoot: ShadowRoot,
  mount: HTMLElement,
  host: SettingsPanelHost,
): SettingsPanel {
  return new SettingsPanel(shadowRoot, mount, host);
}
