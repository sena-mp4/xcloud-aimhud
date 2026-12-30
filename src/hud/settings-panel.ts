import {
  PROFILE_LIMITS,
  type ProfileStore,
} from '../core/profile-store';
import type { EngineMode, GameProfile } from '../core/types';

export interface SettingsPanelHost {
  getStore(): ProfileStore;
  getProfile(): GameProfile;
  updateProfile(patch: Partial<GameProfile>): void;
  createProfile(): void;
  duplicateProfile(): void;
  deleteProfile(): void;
  resetBadgePositions(): void;
  selectProfile(profileId: string): void;
  exportProfileJson(): string;
  importProfileJson(text: string): boolean;
  toast(message: string): void;
}

type AimNumericKey =
  | 'sensitivityX'
  | 'sensitivityY'
  | 'adsMultiplier'
  | 'antiDeadzone'
  | 'noiseGate'
  | 'responseCurve'
  | 'maxDelta';

type SliderKey = AimNumericKey | 'hudOpacity';

interface SliderDefinition {
  key: SliderKey;
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  format: (value: number) => string;
}

const formatDecimal = (value: number): string => value.toFixed(2);
const formatInteger = (value: number): string => String(Math.round(value));

const SLIDER_DEFINITIONS: readonly SliderDefinition[] = [
  {
    key: 'sensitivityX',
    id: 'xah-sensitivity-x',
    label: 'Sensitivity X',
    ...PROFILE_LIMITS.sensitivity,
    step: 0.05,
    format: formatDecimal,
  },
  {
    key: 'sensitivityY',
    id: 'xah-sensitivity-y',
    label: 'Sensitivity Y',
    ...PROFILE_LIMITS.sensitivity,
    step: 0.05,
    format: formatDecimal,
  },
  {
    key: 'adsMultiplier',
    id: 'xah-ads-multiplier',
    label: 'ADS Multiplier',
    ...PROFILE_LIMITS.adsMultiplier,
    step: 0.05,
    format: formatDecimal,
  },
  {
    key: 'antiDeadzone',
    id: 'xah-anti-deadzone',
    label: 'Radial Anti-deadzone',
    ...PROFILE_LIMITS.antiDeadzone,
    step: 0.01,
    format: formatDecimal,
  },
  {
    key: 'noiseGate',
    id: 'xah-noise-gate',
    label: 'Noise Gate',
    ...PROFILE_LIMITS.noiseGate,
    step: 0.05,
    format: formatDecimal,
  },
  {
    key: 'responseCurve',
    id: 'xah-response-curve',
    label: 'Response Curve',
    ...PROFILE_LIMITS.responseCurve,
    step: 0.05,
    format: formatDecimal,
  },
  {
    key: 'maxDelta',
    id: 'xah-max-delta',
    label: 'Max Delta',
    ...PROFILE_LIMITS.maxDelta,
    step: 1,
    format: formatInteger,
  },
  {
    key: 'hudOpacity',
    id: 'xah-hud-opacity',
    label: 'HUD Opacity',
    ...PROFILE_LIMITS.hudOpacity,
    step: 0.01,
    format: formatDecimal,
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
  width: min(360px, calc(100vw - 28px));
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
  margin-bottom: 9px;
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
    </div>
  `;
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
  private readonly sliderInputs = new Map<
    SliderKey,
    { input: HTMLInputElement; readout: HTMLOutputElement; definition: SliderDefinition }
  >();
  private optionsSignature = '';
  private open = false;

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

    const aimSliders = SLIDER_DEFINITIONS.filter(
      (definition) => definition.key !== 'hudOpacity',
    );
    const opacitySlider = SLIDER_DEFINITIONS.find(
      (definition) => definition.key === 'hudOpacity',
    );

    this.root.innerHTML = `
      <div class="xah-header">
        <div>
          <div class="xah-title">xCloud AimHUD</div>
          <div class="xah-subtitle">Profiles, input mode &amp; aim calibration</div>
        </div>
        <button class="xah-close" type="button" title="Close (F10)" aria-label="Close settings">&times;</button>
      </div>

      <section class="xah-section">
        <label class="xah-label" for="xah-profile">Profile</label>
        <select id="xah-profile" class="xah-select"></select>
        <div class="xah-actions">
          <button class="xah-btn" type="button" data-action="new">New</button>
          <button class="xah-btn" type="button" data-action="duplicate">Duplicate</button>
          <button class="xah-btn" type="button" data-action="delete">Delete</button>
          <button class="xah-btn" type="button" data-action="reset-badges">Reset Badge Positions</button>
          <button class="xah-btn" type="button" data-action="export">Export JSON</button>
          <button class="xah-btn" type="button" data-action="import">Import JSON</button>
        </div>
        <input id="xah-import-file" type="file" accept=".json,application/json" hidden />
        <div class="xah-note">JSON import/export handles one sanitized profile at a time.</div>
      </section>

      <section class="xah-section">
        <label class="xah-label" for="xah-mode">Mode</label>
        <select id="xah-mode" class="xah-select">
          <option value="overlay-only">Overlay + Pointer Lock Fix</option>
          <option value="aim-engine">Virtual Aim Engine</option>
        </select>
      </section>

      <section class="xah-section">
        <div class="xah-section-title">Aim Calibration</div>
        ${aimSliders.map(sliderFieldHtml).join('')}
      </section>

      <section class="xah-section">
        <div class="xah-section-title">Display &amp; Compatibility</div>
        ${opacitySlider ? sliderFieldHtml(opacitySlider) : ''}
        <label class="xah-check">
          <input id="xah-disable-unadjusted" type="checkbox" />
          <span>Pointer Lock compatibility fix (disable unadjustedMovement)</span>
        </label>
        <label class="xah-check">
          <input id="xah-hud-visible" type="checkbox" />
          <span>Show HUD overlay (Alt+H)</span>
        </label>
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

    for (const definition of SLIDER_DEFINITIONS) {
      const input = this.root.querySelector(
        `#${definition.id}`,
      ) as HTMLInputElement;
      const readout = this.root.querySelector(
        `output[data-readout="${definition.key}"]`,
      ) as HTMLOutputElement;
      this.sliderInputs.set(definition.key, { input, readout, definition });
    }

    this.bindEvents();
    this.refresh();
  }

  isOpen(): boolean {
    return this.open;
  }

  setOpen(open: boolean): void {
    this.open = open;
    this.root.hidden = !open;
    if (open) this.refresh();
  }

  toggle(): boolean {
    this.setOpen(!this.open);
    return this.open;
  }

  refresh(): void {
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

    this.modeSelect.value = profile.mode ?? 'overlay-only';
    this.unadjustedCheckbox.checked = profile.aim.disableUnadjustedMovement;
    this.hudVisibleCheckbox.checked = profile.hudVisible;

    for (const [key, field] of this.sliderInputs) {
      const value = key === 'hudOpacity' ? profile.hudOpacity : profile.aim[key];
      const safeValue = Number.isFinite(value)
        ? Math.min(field.definition.max, Math.max(field.definition.min, value))
        : field.definition.min;
      field.input.value = String(safeValue);
      field.readout.textContent = field.definition.format(safeValue);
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
      this.host.updateProfile({
        mode: this.modeSelect.value as EngineMode,
      });
    });

    const actions: Record<string, () => void> = {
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
        } else {
          const profile = this.host.getProfile();
          this.host.updateProfile({
            aim: { ...profile.aim, [key]: value },
          });
        }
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
