import { labelForKeyCode } from '../core/profile-store';
import {
  HUD_HOST_ID,
  type GameProfile,
  type KeyBadgeMapping,
  type XboxButton,
} from '../core/types';

export interface OverlayCallbacks {
  onProfileChange?: (profile: GameProfile) => void;
  onEditModeChange?: (editing: boolean) => void;
}

const BUTTON_GLYPHS: Record<XboxButton, string> = {
  A: 'A',
  B: 'B',
  X: 'X',
  Y: 'Y',
  LB: 'LB',
  RB: 'RB',
  LT: 'LT',
  RT: 'RT',
  LS: 'LS',
  RS: 'RS',
  View: 'View',
  Menu: 'Menu',
  DpadUp: '▲',
  DpadDown: '▼',
  DpadLeft: '◀',
  DpadRight: '▶',
};

const FACE_BUTTONS = new Set<XboxButton>(['A', 'B', 'X', 'Y']);
const ICON_BUTTONS = new Set<XboxButton>([
  'DpadUp',
  'DpadDown',
  'DpadLeft',
  'DpadRight',
]);
const TINY_BUTTONS = new Set<XboxButton>(['View', 'Menu']);

const OVERLAY_CSS = `
:host {
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  pointer-events: none;
}
.hud-root,
.hud-root * {
  box-sizing: border-box;
}
.hud-root {
  all: initial;
  display: block;
  position: fixed;
  inset: 0;
  z-index: 2147483640;
  pointer-events: none;
  font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
  font-size: 12px;
  line-height: 1.2;
  color: #f8fafc;
  -webkit-font-smoothing: antialiased;
  user-select: none;
  -webkit-user-select: none;
}
.hud-root [hidden] {
  display: none !important;
}
.badges {
  position: absolute;
  inset: 0;
  pointer-events: none;
  transition: opacity 120ms ease;
}
.badge {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px 4px 5px;
  border-radius: 999px;
  background: rgba(8, 12, 20, 0.84);
  border: 1px solid rgba(255, 255, 255, 0.3);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  transform: translate(-50%, -50%);
  transform-origin: center;
  pointer-events: none;
  white-space: nowrap;
  line-height: 1;
  transition: background-color 70ms ease, border-color 70ms ease, box-shadow 70ms ease;
}
.badge.active {
  background: rgba(29, 78, 216, 0.95);
  border-color: #ffffff;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.4), 0 0 16px rgba(96, 165, 250, 0.85);
}
.badges.editing .badge {
  pointer-events: auto;
  cursor: grab;
  touch-action: none;
}
.badges.editing .badge:hover {
  border-color: rgba(255, 255, 255, 0.82);
  background: rgba(15, 23, 42, 0.94);
}
.badges.editing .badge.dragging {
  cursor: grabbing;
  z-index: 30;
  border-color: #38bdf8;
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.55), 0 8px 24px rgba(0, 0, 0, 0.65);
}
.badge.listening {
  border-color: #facc15;
  background: rgba(30, 27, 10, 0.95);
  box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.55), 0 0 18px rgba(250, 204, 21, 0.55);
  cursor: pointer;
}
.badge.listening .key {
  color: #fde68a;
}
.xbtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 6px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #0b1220;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.01em;
  text-shadow: none;
  flex: 0 0 auto;
}
.xbtn.face {
  width: 22px;
  padding: 0;
  border-radius: 50%;
  color: #ffffff;
  font-size: 12px;
}
.xbtn.face.a { background: #16a34a; }
.xbtn.face.b { background: #dc2626; }
.xbtn.face.x { background: #2563eb; }
.xbtn.face.y { background: #eab308; color: #111827; }
.xbtn.tiny {
  padding: 0 5px;
  font-size: 8px;
  letter-spacing: 0.02em;
}
.xbtn.icon {
  width: 22px;
  padding: 0;
  border-radius: 6px;
  font-size: 10px;
}
.key {
  display: inline-block;
  max-width: 120px;
  overflow: hidden;
  text-overflow: ellipsis;
  color: #f8fafc;
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.01em;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.85);
}
.edit-bar {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 10px;
  max-width: calc(100vw - 24px);
  padding: 8px 12px;
  overflow: hidden;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.24);
  background: rgba(8, 12, 20, 0.92);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.5);
  color: #e2e8f0;
  font-size: 11px;
  font-weight: 600;
  white-space: nowrap;
  pointer-events: auto;
}
.edit-title {
  padding: 3px 7px;
  border-radius: 5px;
  background: #2563eb;
  color: #ffffff;
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
}
.shortcut {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.shortcut kbd {
  display: inline-flex;
  align-items: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  justify-content: center;
  border-radius: 4px;
  border: 1px solid rgba(255, 255, 255, 0.32);
  background: rgba(255, 255, 255, 0.1);
  color: #ffffff;
  font-family: inherit;
  font-size: 10px;
  font-weight: 800;
}
.edit-sep {
  width: 1px;
  height: 16px;
  background: rgba(255, 255, 255, 0.18);
}
.edit-hint {
  color: #94a3b8;
  font-weight: 500;
}
.panel-slot {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.toast {
  position: absolute;
  left: 50%;
  bottom: 28px;
  transform: translateX(-50%);
  max-width: min(540px, calc(100vw - 32px));
  padding: 9px 14px;
  border-radius: 9px;
  border: 1px solid rgba(255, 255, 255, 0.28);
  background: rgba(8, 12, 20, 0.95);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.55);
  color: #f8fafc;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.35;
  text-align: center;
  white-space: normal;
  pointer-events: none;
}
`;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundPercent(value: number): number {
  return Math.round(value * 100) / 100;
}

function cloneProfile(profile: GameProfile): GameProfile {
  return {
    ...profile,
    aim: { ...profile.aim },
    badges: profile.badges.map((badge) => ({ ...badge })),
  };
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
      return 'MouseBack';
    case 4:
      return 'MouseForward';
    default:
      return null;
  }
}

function bindingLabel(code: string): string {
  if (code === 'MouseBack') return 'Mouse 4';
  if (code === 'MouseForward') return 'Mouse 5';
  return labelForKeyCode(code);
}

function buttonClassName(button: XboxButton): string {
  const classes = ['xbtn'];
  if (FACE_BUTTONS.has(button)) {
    classes.push('face', button.toLowerCase());
  } else if (ICON_BUTTONS.has(button)) {
    classes.push('icon');
  } else if (TINY_BUTTONS.has(button)) {
    classes.push('tiny');
  }
  return classes.join(' ');
}

export class HudOverlay {
  readonly host: HTMLElement;
  readonly shadow: ShadowRoot;

  private readonly callbacks: OverlayCallbacks;
  private profile: GameProfile;
  private editing = false;
  private mounted = false;
  private destroyed = false;
  private pendingCleanup: (() => void) | null = null;

  private readonly activeKeys = new Set<string>();
  private readonly activeButtons = new Set<XboxButton>();
  private readonly badgeElements = new Map<XboxButton, HTMLDivElement>();

  private rootElement!: HTMLDivElement;
  private badgesContainer!: HTMLDivElement;
  private editBar!: HTMLDivElement;
  private panelSlot!: HTMLDivElement;
  private toastElement!: HTMLDivElement;
  private toastTimer: number | null = null;

  private rebindingButton: XboxButton | null = null;
  private rebindKeyHandler: ((event: KeyboardEvent) => void) | null = null;
  private rebindMouseHandler: ((event: MouseEvent) => void) | null = null;
  private rebindContextHandler: ((event: MouseEvent) => void) | null = null;
  private draggingButton: XboxButton | null = null;

  constructor(profile: GameProfile, callbacks: OverlayCallbacks = {}) {
    this.profile = cloneProfile(profile);
    this.callbacks = callbacks;

    this.host = document.createElement('div');
    this.host.id = HUD_HOST_ID;
    this.host.setAttribute('data-xcloud-aimhud', '');
    this.host.style.cssText =
      'position:fixed;inset:0;z-index:2147483640;pointer-events:none;';

    this.shadow = this.host.attachShadow({ mode: 'open' });
    this.buildShadow();
    this.applyVisualState();
    this.renderBadges();
  }

  async mount(): Promise<void> {
    if (this.mounted || this.destroyed) return;
    if (document.documentElement) {
      this.attach();
      return;
    }

    await new Promise<void>((resolve) => {
      let observer: MutationObserver | null = null;

      const cleanup = () => {
        document.removeEventListener('DOMContentLoaded', onReady);
        document.removeEventListener('readystatechange', onStateChange);
        if (observer) {
          observer.disconnect();
          observer = null;
        }
        this.pendingCleanup = null;
      };

      const tryAttach = () => {
        if (this.destroyed) {
          cleanup();
          resolve();
          return;
        }
        if (!document.documentElement) return;
        cleanup();
        this.attach();
        resolve();
      };

      const onReady = () => tryAttach();
      const onStateChange = () => {
        if (document.readyState !== 'loading') tryAttach();
      };

      this.pendingCleanup = cleanup;
      document.addEventListener('DOMContentLoaded', onReady);
      document.addEventListener('readystatechange', onStateChange);

      if (typeof MutationObserver !== 'undefined') {
        observer = new MutationObserver(() => {
          if (document.documentElement) tryAttach();
        });
        observer.observe(document, { childList: true });
      }
    });
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (this.pendingCleanup) this.pendingCleanup();
    this.cancelRebinding(false);
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.host.remove();
  }

  getShadowRoot(): ShadowRoot {
    return this.shadow;
  }

  getPanelMount(): HTMLElement {
    return this.panelSlot;
  }

  isEditMode(): boolean {
    return this.editing;
  }

  isRebinding(): boolean {
    return this.rebindingButton !== null;
  }

  setEditMode(editing: boolean): void {
    if (this.editing === editing) return;
    this.editing = editing;
    if (!editing) {
      this.cancelRebinding();
    }
    this.applyEditState();
    this.callbacks.onEditModeChange?.(editing);
  }

  toggleEditMode(): boolean {
    this.setEditMode(!this.editing);
    return this.editing;
  }

  updateProfile(profile: GameProfile): void {
    this.profile = cloneProfile(profile);
    this.applyVisualState();
    this.renderBadges();
  }

  setActiveKeys(keys: Iterable<string>): void {
    this.activeKeys.clear();
    for (const key of keys) this.activeKeys.add(key);
    this.updateHighlights();
  }

  setActiveButtons(buttons: Iterable<XboxButton>): void {
    this.activeButtons.clear();
    for (const button of buttons) this.activeButtons.add(button);
    this.updateHighlights();
  }

  clearHighlights(): void {
    this.activeKeys.clear();
    this.activeButtons.clear();
    this.updateHighlights();
  }

  showToast(message: string, duration = 2600): void {
    if (this.destroyed) return;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toastElement.textContent = message;
    this.toastElement.hidden = false;
    this.toastTimer = window.setTimeout(() => {
      this.toastElement.hidden = true;
      this.toastTimer = null;
    }, duration);
  }

  private attach(): void {
    if (this.mounted || this.destroyed) return;
    document.documentElement.appendChild(this.host);
    this.mounted = true;
  }

  private buildShadow(): void {
    const style = document.createElement('style');
    style.textContent = OVERLAY_CSS;
    this.shadow.appendChild(style);

    this.rootElement = document.createElement('div');
    this.rootElement.className = 'hud-root';

    this.editBar = document.createElement('div');
    this.editBar.className = 'edit-bar';
    this.editBar.hidden = true;
    this.editBar.innerHTML = `
      <span class="edit-title">EDIT</span>
      <span class="shortcut"><kbd>F7</kbd> Lock aim</span>
      <span class="shortcut"><kbd>F9</kbd> Edit</span>
      <span class="shortcut"><kbd>F10</kbd> Settings</span>
      <span class="shortcut"><kbd>Alt</kbd>+<kbd>H</kbd> Toggle HUD</span>
      <span class="edit-sep"></span>
      <span class="edit-hint">Drag to move · Click to rebind · Esc cancels</span>
    `;

    this.badgesContainer = document.createElement('div');
    this.badgesContainer.className = 'badges';

    this.panelSlot = document.createElement('div');
    this.panelSlot.className = 'panel-slot';

    this.toastElement = document.createElement('div');
    this.toastElement.className = 'toast';
    this.toastElement.hidden = true;
    this.toastElement.setAttribute('role', 'status');
    this.toastElement.setAttribute('aria-live', 'polite');

    this.rootElement.append(
      this.editBar,
      this.badgesContainer,
      this.panelSlot,
      this.toastElement,
    );
    this.shadow.appendChild(this.rootElement);
  }

  private applyVisualState(): void {
    const opacity = clamp(
      Number.isFinite(this.profile.hudOpacity) ? this.profile.hudOpacity : 1,
      0,
      1,
    );
    this.badgesContainer.hidden = !this.profile.hudVisible;
    this.badgesContainer.style.opacity = String(opacity);
    this.badgesContainer.setAttribute(
      'aria-hidden',
      String(!this.profile.hudVisible),
    );
    this.applyEditState();
  }

  private applyEditState(): void {
    this.editBar.hidden = !this.editing;
    this.badgesContainer.classList.toggle('editing', this.editing);
    this.rootElement.dataset.editing = String(this.editing);
  }

  private renderBadges(): void {
    this.badgesContainer.replaceChildren();
    this.badgeElements.clear();

    for (const mapping of this.profile.badges) {
      const badge = document.createElement('div');
      badge.className = 'badge';
      badge.dataset.button = mapping.button;
      badge.dataset.keyCode = mapping.keyCode;
      badge.style.left = `${clamp(mapping.x, 0, 100)}%`;
      badge.style.top = `${clamp(mapping.y, 0, 100)}%`;

      const isListening = this.rebindingButton === mapping.button;
      if (isListening) badge.classList.add('listening');
      if (this.draggingButton === mapping.button) badge.classList.add('dragging');
      if (this.editing) {
        badge.title = isListening
          ? 'Press a key or mouse button · Esc cancels'
          : 'Drag to move · Click to rebind';
      }

      const buttonGlyph = document.createElement('span');
      buttonGlyph.className = buttonClassName(mapping.button);
      buttonGlyph.textContent = BUTTON_GLYPHS[mapping.button];

      const keyLabel = document.createElement('span');
      keyLabel.className = 'key';
      keyLabel.textContent = isListening ? 'Press a key…' : mapping.label;

      badge.append(buttonGlyph, keyLabel);
      badge.addEventListener('pointerdown', (event) =>
        this.handleBadgePointerDown(event, mapping.button, badge),
      );
      badge.addEventListener('click', (event) => {
        if (!this.editing) return;
        event.preventDefault();
        event.stopPropagation();
      });

      this.badgeElements.set(mapping.button, badge);
      this.badgesContainer.appendChild(badge);
    }

    this.updateHighlights();
  }

  private updateHighlights(): void {
    for (const [button, element] of this.badgeElements) {
      const mapping = this.profile.badges.find(
        (badge) => badge.button === button,
      );
      const isActive =
        this.activeButtons.has(button) ||
        (mapping ? this.activeKeys.has(mapping.keyCode) : false);
      element.classList.toggle('active', isActive);
    }
  }

  private handleBadgePointerDown(
    event: PointerEvent,
    button: XboxButton,
    badge: HTMLDivElement,
  ): void {
    if (!this.editing || event.button !== 0) return;
    if (this.rebindingButton !== null) return;

    event.preventDefault();
    event.stopPropagation();

    const mapping = this.profile.badges.find((item) => item.button === button);
    if (!mapping) return;

    const rect = badge.getBoundingClientRect();
    const startCenterX = rect.left + rect.width / 2;
    const startCenterY = rect.top + rect.height / 2;
    const offsetX = event.clientX - startCenterX;
    const offsetY = event.clientY - startCenterY;
    const startX = event.clientX;
    const startY = event.clientY;
    let moved = false;

    try {
      badge.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture can fail if the pointer is already released.
    }

    const onMove = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== event.pointerId) return;
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;
      if (!moved && Math.hypot(dx, dy) > 4) {
        moved = true;
        this.draggingButton = button;
        badge.classList.add('dragging');
      }
      if (!moved) return;

      moveEvent.preventDefault();
      const viewportWidth =
        window.innerWidth || document.documentElement.clientWidth || 1;
      const viewportHeight =
        window.innerHeight || document.documentElement.clientHeight || 1;
      const centerX = clamp(
        moveEvent.clientX - offsetX,
        0,
        viewportWidth,
      );
      const centerY = clamp(
        moveEvent.clientY - offsetY,
        0,
        viewportHeight,
      );
      const xPercent = roundPercent((centerX / viewportWidth) * 100);
      const yPercent = roundPercent((centerY / viewportHeight) * 100);
      mapping.x = xPercent;
      mapping.y = yPercent;
      badge.style.left = `${xPercent}%`;
      badge.style.top = `${yPercent}%`;
    };

    const detach = () => {
      badge.removeEventListener('pointermove', onMove);
      badge.removeEventListener('pointerup', onUp);
      badge.removeEventListener('pointercancel', onCancel);
      try {
        if (badge.hasPointerCapture(event.pointerId)) {
          badge.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Ignore capture release failures.
      }
      badge.classList.remove('dragging');
      this.draggingButton = null;
    };

    const onUp = (upEvent: PointerEvent) => {
      if (upEvent.pointerId !== event.pointerId) return;
      detach();
      if (moved) {
        this.emitProfileChange();
      } else {
        this.startRebinding(button);
      }
    };

    const onCancel = (cancelEvent: PointerEvent) => {
      if (cancelEvent.pointerId !== event.pointerId) return;
      detach();
      if (moved) this.emitProfileChange();
    };

    badge.addEventListener('pointermove', onMove);
    badge.addEventListener('pointerup', onUp);
    badge.addEventListener('pointercancel', onCancel);
  }

  private startRebinding(button: XboxButton): void {
    if (!this.editing) return;
    this.removeRebindListeners();
    this.rebindingButton = button;
    this.renderBadges();

    this.rebindKeyHandler = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.cancelRebinding();
        return;
      }
      if (event.repeat) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.code) return;
      this.applyRebind(button, event.code);
    };

    this.rebindMouseHandler = (event: MouseEvent) => {
      const code = mouseCodeForButton(event.button);
      if (!code) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      this.applyRebind(button, code);
    };

    this.rebindContextHandler = (event: MouseEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    window.addEventListener('keydown', this.rebindKeyHandler, true);
    window.addEventListener('mousedown', this.rebindMouseHandler, true);
    window.addEventListener('contextmenu', this.rebindContextHandler, true);
  }

  private applyRebind(button: XboxButton, code: string): void {
    const mapping = this.profile.badges.find(
      (badge) => badge.button === button,
    );
    this.removeRebindListeners();
    this.rebindingButton = null;
    if (!mapping) {
      this.renderBadges();
      return;
    }
    mapping.keyCode = code;
    mapping.label = bindingLabel(code);
    this.renderBadges();
    this.emitProfileChange();
  }

  private cancelRebinding(shouldRender = true): void {
    const hadRebinding =
      this.rebindingButton !== null || this.rebindKeyHandler !== null;
    this.removeRebindListeners();
    this.rebindingButton = null;
    if (hadRebinding && shouldRender) this.renderBadges();
  }

  private removeRebindListeners(): void {
    if (this.rebindKeyHandler) {
      window.removeEventListener('keydown', this.rebindKeyHandler, true);
      this.rebindKeyHandler = null;
    }
    if (this.rebindMouseHandler) {
      window.removeEventListener('mousedown', this.rebindMouseHandler, true);
      this.rebindMouseHandler = null;
    }
    if (this.rebindContextHandler) {
      window.removeEventListener('contextmenu', this.rebindContextHandler, true);
      this.rebindContextHandler = null;
    }
  }

  private emitProfileChange(): void {
    this.callbacks.onProfileChange?.(cloneProfile(this.profile));
  }
}

export function createOverlay(
  profile: GameProfile,
  callbacks: OverlayCallbacks = {},
): HudOverlay {
  return new HudOverlay(profile, callbacks);
}

export type { KeyBadgeMapping };
