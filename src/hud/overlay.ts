import {
  createDefaultHudStyle,
  formatBindingLabel,
  labelForKeyCode,
} from '../core/profile-store';
import {
  HUD_HOST_ID,
  XBOX_BUTTONS,
  type GameProfile,
  type HudStyleConfig,
  type InputHistoryEntry,
  type KeyBadgeMapping,
  type LiveHudState,
  type ModifierKey,
  type MoveBindings,
  type XboxButton,
} from '../core/types';
import { createXboxSvg, destroyXboxSvg, updateXboxSvg } from './xbox-svg';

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

type MoveDirection = keyof MoveBindings;
type RebindTarget =
  | { kind: 'button'; button: XboxButton }
  | { kind: 'move'; direction: MoveDirection };

const MOVE_DIRECTIONS: readonly MoveDirection[] = [
  'up',
  'down',
  'left',
  'right',
];
const MOVE_DIRECTION_GLYPHS: Record<MoveDirection, string> = {
  up: '▲',
  down: '▼',
  left: '◀',
  right: '▶',
};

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
  color: var(--hud-text, #f8fafc);
  -webkit-font-smoothing: antialiased;
  user-select: none;
  -webkit-user-select: none;
  --hud-scale: 1;
  --hud-opacity: 0.85;
  --hud-radius: 10px;
  --hud-accent: #22c55e;
  --hud-accent-strong: #15803d;
  --hud-active-bg: rgba(22, 163, 74, 0.95);
  --hud-glow: rgba(34, 197, 94, 0.85);
  --hud-bg: rgba(8, 12, 20, 0.86);
  --hud-border: rgba(255, 255, 255, 0.28);
  --hud-text: #f8fafc;
  --hud-muted: #94a3b8;
  --hud-svg-body: #0d1526;
  --hud-svg-btn: #1a2740;
  --hud-svg-trigger: #162238;
}
.hud-root[data-theme="xbox-neon"] {
  --hud-accent: #22c55e;
  --hud-accent-strong: #15803d;
  --hud-active-bg: rgba(22, 163, 74, 0.95);
  --hud-glow: rgba(34, 197, 94, 0.85);
}
.hud-root[data-theme="cyber-cyan"] {
  --hud-accent: #22d3ee;
  --hud-accent-strong: #0e7490;
  --hud-active-bg: rgba(8, 145, 178, 0.95);
  --hud-glow: rgba(34, 211, 238, 0.85);
}
.hud-root[data-theme="crimson-arcade"] {
  --hud-accent: #fb7185;
  --hud-accent-strong: #be123c;
  --hud-active-bg: rgba(190, 18, 60, 0.95);
  --hud-glow: rgba(244, 63, 94, 0.85);
}
.hud-root[data-theme="stealth-mono"] {
  --hud-accent: #e2e8f0;
  --hud-accent-strong: #475569;
  --hud-active-bg: rgba(71, 85, 105, 0.95);
  --hud-glow: rgba(203, 213, 225, 0.65);
}
.hud-root[data-theme="amber-gold"] {
  --hud-accent: #fbbf24;
  --hud-accent-strong: #b45309;
  --hud-active-bg: rgba(217, 119, 6, 0.95);
  --hud-glow: rgba(245, 158, 11, 0.85);
}
.hud-root[data-shape="rounded"] { --hud-radius: 10px; }
.hud-root[data-shape="pill"] { --hud-radius: 999px; }
.hud-root[data-shape="square"] { --hud-radius: 3px; }
.hud-root [hidden] {
  display: none !important;
}
.hud-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  opacity: var(--hud-opacity);
}
.mode-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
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
  border-radius: var(--hud-radius);
  background: var(--hud-bg);
  border: 1px solid var(--hud-border);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
  transform: translate(-50%, -50%) scale(var(--hud-scale, 1));
  transform-origin: center;
  pointer-events: none;
  white-space: nowrap;
  line-height: 1;
  transition: background-color 70ms ease, border-color 70ms ease, box-shadow 70ms ease;
}
.badge.active {
  background: var(--hud-active-bg);
  border-color: #ffffff;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.4), 0 0 16px var(--hud-glow);
}
.hud-root[data-editing="true"] .badge {
  pointer-events: auto;
  cursor: grab;
  touch-action: none;
}
.hud-root[data-editing="true"] .badge:hover {
  border-color: rgba(255, 255, 255, 0.82);
  background: rgba(15, 23, 42, 0.94);
}
.hud-root[data-editing="true"] .badge.dragging {
  cursor: grabbing;
  z-index: 30;
  border-color: #38bdf8;
  box-shadow: 0 0 0 2px rgba(56, 189, 248, 0.55), 0 8px 24px rgba(0, 0, 0, 0.65);
}
.badge.listening,
.corner-tile.listening,
.move-slot.listening {
  border-color: #facc15;
  background: rgba(30, 27, 10, 0.95);
  box-shadow: 0 0 0 2px rgba(250, 204, 21, 0.55), 0 0 18px rgba(250, 204, 21, 0.55);
  cursor: pointer;
}
.badge.listening .key,
.corner-tile.listening .ct-key,
.move-slot.listening .key {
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
  max-width: 150px;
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
  z-index: 20;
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
  z-index: 50;
  pointer-events: none;
}
.toast {
  position: absolute;
  left: 50%;
  bottom: 28px;
  z-index: 60;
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
.move-cluster {
  position: absolute;
  left: 37%;
  top: 78%;
  transform: translate(-50%, -50%) scale(var(--hud-scale, 1));
  transform-origin: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  pointer-events: none;
}
.move-title {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 7px;
  border-radius: 5px;
  border: 1px solid rgba(255, 255, 255, 0.18);
  background: rgba(8, 12, 20, 0.78);
  color: #cbd5e1;
  font-size: 9px;
  font-weight: 800;
  letter-spacing: 0.08em;
  line-height: 1.2;
  text-transform: uppercase;
  white-space: nowrap;
}
.move-ls-pill {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: #f1f5f9;
  color: #0b1220;
  font-size: 8px;
  letter-spacing: 0.02em;
}
.move-pad {
  display: grid;
  grid-template-columns: repeat(3, minmax(48px, auto));
  grid-template-rows: repeat(3, 26px);
  gap: 4px;
  align-items: center;
  justify-items: center;
}
.move-slot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  width: 100%;
  height: 26px;
  padding: 0 7px;
  border-radius: var(--hud-radius);
  border: 1px solid var(--hud-border);
  background: var(--hud-bg);
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.12);
  color: #f8fafc;
  white-space: nowrap;
  line-height: 1;
  pointer-events: none;
  transition: background-color 70ms ease, border-color 70ms ease, box-shadow 70ms ease;
}
.move-slot[data-move="up"] { grid-area: 1 / 2; }
.move-slot[data-move="left"] { grid-area: 2 / 1; }
.move-slot[data-move="right"] { grid-area: 2 / 3; }
.move-slot[data-move="down"] { grid-area: 3 / 2; }
.move-center {
  grid-area: 2 / 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(8, 12, 20, 0.55);
  color: #94a3b8;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.04em;
}
.move-dir {
  color: #94a3b8;
  font-size: 9px;
  line-height: 1;
}
.move-slot .key {
  max-width: 86px;
  font-size: 11px;
}
.move-slot.blank .key {
  color: #64748b;
  letter-spacing: 0.06em;
}
.move-slot.active {
  background: var(--hud-active-bg);
  border-color: #ffffff;
  box-shadow: 0 0 0 2px rgba(255, 255, 255, 0.4), 0 0 16px var(--hud-glow);
}
.move-slot.active .move-dir,
.move-slot.active .key {
  color: #ffffff;
}
.hud-root[data-editing="true"] .move-slot {
  pointer-events: auto;
  cursor: pointer;
}
.hud-root[data-editing="true"] .move-slot:hover {
  border-color: rgba(255, 255, 255, 0.82);
  background: rgba(15, 23, 42, 0.94);
}
.corner-shell,
.xbox-shell {
  position: absolute;
  transform: scale(var(--hud-scale, 1));
  pointer-events: none;
}
.corner-shell {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.corner-shell[data-corner="top-left"],
.xbox-shell[data-corner="top-left"] {
  top: 14px;
  left: 14px;
  transform-origin: top left;
}
.corner-shell[data-corner="top-right"],
.xbox-shell[data-corner="top-right"] {
  top: 14px;
  right: 14px;
  transform-origin: top right;
  align-items: flex-end;
}
.corner-shell[data-corner="bottom-left"],
.xbox-shell[data-corner="bottom-left"] {
  bottom: 14px;
  left: 14px;
  transform-origin: bottom left;
}
.corner-shell[data-corner="bottom-right"],
.xbox-shell[data-corner="bottom-right"] {
  bottom: 14px;
  right: 14px;
  transform-origin: bottom right;
  align-items: flex-end;
}
.corner-cluster {
  display: grid;
  grid-template-columns: repeat(8, minmax(40px, auto));
  gap: 4px;
  padding: 6px;
  border-radius: 14px;
  border: 1px solid var(--hud-border);
  background: rgba(8, 12, 20, 0.68);
  box-shadow: 0 6px 22px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.08);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.corner-tile {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  min-width: 40px;
  padding: 4px 3px;
  border-radius: var(--hud-radius);
  border: 1px solid rgba(255, 255, 255, 0.2);
  background: var(--hud-bg);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1);
  pointer-events: none;
  transition: background-color 70ms ease, border-color 70ms ease, box-shadow 70ms ease;
}
.corner-tile .ct-key {
  display: block;
  max-width: 44px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: #e2e8f0;
  font-size: 8.5px;
  font-weight: 700;
  line-height: 1.1;
  text-align: center;
}
.corner-tile.blank {
  opacity: 0.48;
}
.corner-tile.blank .ct-key {
  color: #64748b;
}
.corner-tile.active {
  background: var(--hud-active-bg);
  border-color: #ffffff;
  box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.55), 0 0 15px var(--hud-glow);
  opacity: 1;
}
.corner-tile.active .ct-key {
  color: #ffffff;
}
.hud-root[data-editing="true"] .corner-tile {
  pointer-events: auto;
  cursor: pointer;
}
.hud-root[data-editing="true"] .corner-tile:hover {
  border-color: rgba(255, 255, 255, 0.8);
  background: rgba(15, 23, 42, 0.94);
}
.history-strip {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  width: 100%;
  min-width: 240px;
  min-height: 26px;
  max-width: 372px;
  padding: 4px 6px;
  overflow: hidden;
  border-radius: 10px;
  border: 1px solid var(--hud-border);
  background: rgba(8, 12, 20, 0.74);
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}
.history-entry {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex: 0 0 auto;
  padding: 2px 5px;
  border-radius: 6px;
  border: 1px solid rgba(255, 255, 255, 0.1);
  background: rgba(255, 255, 255, 0.05);
  white-space: nowrap;
  animation: hist-in 140ms ease-out;
}
.history-entry.active {
  border-color: var(--hud-accent);
  background: rgba(255, 255, 255, 0.12);
  box-shadow: 0 0 8px var(--hud-glow);
}
.history-entry .xbtn {
  min-width: 18px;
  height: 18px;
  font-size: 8.5px;
  padding: 0 4px;
}
.history-entry .xbtn.face {
  width: 18px;
  font-size: 10px;
}
.history-combo {
  color: #f1f5f9;
  font-size: 10px;
  font-weight: 800;
  line-height: 1;
}
.history-duration {
  color: var(--hud-muted);
  font-size: 9px;
  font-weight: 600;
  line-height: 1;
  font-variant-numeric: tabular-nums;
}
.history-entry.active .history-duration {
  color: #e2e8f0;
}
@keyframes hist-in {
  from { opacity: 0; transform: translateX(8px); }
  to { opacity: 1; transform: translateX(0); }
}
.xbox-shell .xs-root,
.xbox-shell .xs-svg {
  display: block;
  width: 420px;
  height: 270px;
  pointer-events: none;
}
`;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundPercent(value: number): number {
  return Math.round(value * 100) / 100;
}

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function resolveHudStyle(profile: GameProfile): HudStyleConfig {
  const defaults = createDefaultHudStyle();
  const style = profile.hudStyle;
  if (!style) return defaults;
  return {
    layoutMode:
      style.layoutMode === 'corner-fighter' || style.layoutMode === 'xbox-svg'
        ? style.layoutMode
        : 'bluestacks',
    corner:
      style.corner === 'top-left' ||
      style.corner === 'top-right' ||
      style.corner === 'bottom-right'
        ? style.corner
        : 'bottom-left',
    buttonScale: clamp(finiteOr(style.buttonScale, 1), 0.6, 1.8),
    theme: style.theme ?? defaults.theme,
    shape: style.shape ?? defaults.shape,
    showInputHistory: style.showInputHistory !== false,
  };
}

function cloneProfile(profile: GameProfile): GameProfile {
  const moveBindings = profile.moveBindings;
  return {
    ...profile,
    aim: { ...profile.aim },
    badges: profile.badges.map((badge) => ({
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
    })),
    moveBindings: {
      up: moveBindings?.up ?? '',
      down: moveBindings?.down ?? '',
      left: moveBindings?.left ?? '',
      right: moveBindings?.right ?? '',
    },
    ...(profile.hudStyle ? { hudStyle: { ...profile.hudStyle } } : {}),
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

function modifierForCode(code: string): ModifierKey | null {
  if (code === 'ControlLeft' || code === 'ControlRight') return 'ctrl';
  if (code === 'AltLeft' || code === 'AltRight') return 'alt';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'shift';
  return null;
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

function bindingLabel(code: string): string {
  if (code === '') return '---';
  return formatBindingLabel({ keyCode: code, label: '' });
}

function mappingDisplayLabel(mapping: KeyBadgeMapping | undefined): string {
  if (!mapping) return '---';
  if (mapping.keyCode !== '') {
    const primary = formatBindingLabel({
      keyCode: mapping.keyCode,
      label: mapping.label,
      modifiers: mapping.modifiers,
    });
    if (primary && primary !== '---') return primary;
  }
  const extras = (mapping.extraBindings ?? [])
    .map((binding) => formatBindingLabel(binding))
    .filter((label) => label && label !== '---');
  return extras.length > 0 ? extras[0] : '---';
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

function nowMs(): number {
  return typeof performance !== 'undefined' &&
    typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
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
  private liveState: LiveHudState | null = null;

  private readonly badgeElements = new Map<XboxButton, HTMLDivElement>();
  private readonly moveSlotElements = new Map<MoveDirection, HTMLDivElement>();
  private readonly cornerTileElements = new Map<XboxButton, HTMLDivElement>();
  private historyStrip: HTMLDivElement | null = null;
  private historySignature = '';
  private readonly historyRows = new Map<
    number,
    { row: HTMLDivElement; duration: HTMLSpanElement }
  >();
  private xboxRoot: HTMLDivElement | null = null;
  private badgesContainer: HTMLDivElement | null = null;

  private rootElement!: HTMLDivElement;
  private hudLayer!: HTMLDivElement;
  private editBar!: HTMLDivElement;
  private panelSlot!: HTMLDivElement;
  private toastElement!: HTMLDivElement;
  private toastTimer: number | null = null;

  private rebindTarget: RebindTarget | null = null;
  private rebindKeyHandler: ((event: KeyboardEvent) => void) | null = null;
  private rebindMouseHandler: ((event: MouseEvent) => void) | null = null;
  private rebindWheelHandler: ((event: WheelEvent) => void) | null = null;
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
    this.renderMode();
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
    if (this.xboxRoot) {
      destroyXboxSvg(this.xboxRoot);
      this.xboxRoot = null;
    }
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
    return this.rebindTarget !== null;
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
    this.renderMode();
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

  /**
   * Applies a live HUD snapshot (pressed buttons, sticks, triggers, history)
   * to the active corner-fighter or xbox-svg layout without rebuilding nodes.
   */
  updateLiveState(live: LiveHudState): void {
    if (this.destroyed) return;
    this.liveState = live;
    const style = resolveHudStyle(this.profile);
    if (style.layoutMode === 'corner-fighter') {
      const pressed = new Set<XboxButton>(live.pressedButtons ?? []);
      for (const [button, element] of this.cornerTileElements) {
        element.classList.toggle('active', pressed.has(button));
      }
      if (style.showInputHistory) {
        this.updateHistory(live.inputHistory ?? []);
      }
    } else if (style.layoutMode === 'xbox-svg' && this.xboxRoot) {
      updateXboxSvg(this.xboxRoot, live);
    }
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
      <span class="edit-hint">Drag badges · Click to rebind · Chords like Ctrl+1 supported · Backspace clears · Esc cancels</span>
    `;

    this.hudLayer = document.createElement('div');
    this.hudLayer.className = 'hud-layer';

    this.panelSlot = document.createElement('div');
    this.panelSlot.className = 'panel-slot';

    this.toastElement = document.createElement('div');
    this.toastElement.className = 'toast';
    this.toastElement.hidden = true;
    this.toastElement.setAttribute('role', 'status');
    this.toastElement.setAttribute('aria-live', 'polite');

    this.rootElement.append(
      this.editBar,
      this.hudLayer,
      this.panelSlot,
      this.toastElement,
    );
    this.shadow.appendChild(this.rootElement);
  }

  private applyVisualState(): void {
    const style = resolveHudStyle(this.profile);
    const opacity = clamp(finiteOr(this.profile.hudOpacity, 1), 0, 1);
    const scale = clamp(finiteOr(style.buttonScale, 1), 0.6, 1.8);
    this.rootElement.dataset.theme = style.theme;
    this.rootElement.dataset.shape = style.shape;
    this.rootElement.style.setProperty('--hud-scale', String(scale));
    this.rootElement.style.setProperty('--hud-opacity', String(opacity));
    this.hudLayer.hidden = !this.profile.hudVisible;
    this.hudLayer.style.opacity = String(opacity);
    this.hudLayer.setAttribute('aria-hidden', String(!this.profile.hudVisible));
    this.applyEditState();
  }

  private applyEditState(): void {
    this.editBar.hidden = !this.editing;
    this.rootElement.dataset.editing = String(this.editing);
  }

  private getMoveBindings(): MoveBindings {
    const moveBindings = this.profile.moveBindings;
    return {
      up: moveBindings?.up ?? '',
      down: moveBindings?.down ?? '',
      left: moveBindings?.left ?? '',
      right: moveBindings?.right ?? '',
    };
  }

  private renderMode(): void {
    this.badgeElements.clear();
    this.moveSlotElements.clear();
    this.cornerTileElements.clear();
    this.historyRows.clear();
    this.historySignature = '';
    this.historyStrip = null;
    this.badgesContainer = null;
    if (this.xboxRoot) {
      destroyXboxSvg(this.xboxRoot);
      this.xboxRoot = null;
    }
    this.hudLayer.replaceChildren();

    const style = resolveHudStyle(this.profile);
    if (style.layoutMode === 'corner-fighter') {
      this.renderCornerMode(style);
    } else if (style.layoutMode === 'xbox-svg') {
      this.renderXboxSvgMode(style);
    } else {
      this.renderBluestacksMode();
    }
    this.updateHighlights();
  }

  private renderBluestacksMode(): void {
    const container = document.createElement('div');
    container.className = 'badges';
    this.badgesContainer = container;

    for (const mapping of this.profile.badges) {
      const badge = document.createElement('div');
      badge.className = 'badge';
      badge.dataset.button = mapping.button;
      badge.dataset.keyCode = mapping.keyCode;
      badge.style.left = `${clamp(mapping.x, 0, 100)}%`;
      badge.style.top = `${clamp(mapping.y, 0, 100)}%`;

      const isListening =
        this.rebindTarget?.kind === 'button' &&
        this.rebindTarget.button === mapping.button;
      if (isListening) badge.classList.add('listening');
      if (this.draggingButton === mapping.button) badge.classList.add('dragging');
      if (this.editing) {
        badge.title = isListening
          ? 'Press a key, mouse button, wheel, or chord (Ctrl+1) · Backspace clears · Esc cancels'
          : 'Drag to move · Click to rebind';
      }

      const buttonGlyph = document.createElement('span');
      buttonGlyph.className = buttonClassName(mapping.button);
      buttonGlyph.textContent = BUTTON_GLYPHS[mapping.button];

      const keyLabel = document.createElement('span');
      keyLabel.className = 'key';
      keyLabel.textContent = isListening
        ? 'Press key / combo…'
        : mappingDisplayLabel(mapping);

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
      container.appendChild(badge);
    }

    this.renderMoveCluster(container);
    this.hudLayer.appendChild(container);
  }

  private renderMoveCluster(container: HTMLDivElement): void {
    const moveBindings = this.getMoveBindings();
    const cluster = document.createElement('div');
    cluster.className = 'move-cluster';

    const title = document.createElement('div');
    title.className = 'move-title';
    const stickPill = document.createElement('span');
    stickPill.className = 'move-ls-pill';
    stickPill.textContent = 'LS';
    const titleText = document.createElement('span');
    titleText.textContent = 'L-Stick / Move';
    title.append(stickPill, titleText);

    const pad = document.createElement('div');
    pad.className = 'move-pad';

    const center = document.createElement('div');
    center.className = 'move-center';
    center.textContent = 'L';
    pad.appendChild(center);

    for (const direction of MOVE_DIRECTIONS) {
      const code = moveBindings[direction];
      const isListening =
        this.rebindTarget?.kind === 'move' &&
        this.rebindTarget.direction === direction;

      const slot = document.createElement('div');
      slot.className = 'move-slot';
      slot.dataset.move = direction;
      slot.dataset.keyCode = code;
      if (code === '') slot.classList.add('blank');
      if (isListening) slot.classList.add('listening');
      if (this.editing) {
        slot.title = isListening
          ? 'Press a key · Backspace clears · Esc cancels'
          : 'Click to rebind movement key';
      }

      const directionGlyph = document.createElement('span');
      directionGlyph.className = 'move-dir';
      directionGlyph.textContent = MOVE_DIRECTION_GLYPHS[direction];

      const keyLabel = document.createElement('span');
      keyLabel.className = 'key';
      keyLabel.textContent = isListening
        ? 'Press key...'
        : code === ''
          ? '---'
          : bindingLabel(code);

      slot.append(directionGlyph, keyLabel);
      slot.addEventListener('click', (event) => {
        if (!this.editing) return;
        event.preventDefault();
        event.stopPropagation();
        if (this.rebindTarget !== null) return;
        this.startRebinding({ kind: 'move', direction });
      });

      this.moveSlotElements.set(direction, slot);
      pad.appendChild(slot);
    }

    cluster.append(title, pad);
    container.appendChild(cluster);
  }

  private renderCornerMode(style: HudStyleConfig): void {
    const layer = document.createElement('div');
    layer.className = 'mode-layer';

    const shell = document.createElement('div');
    shell.className = 'corner-shell';
    shell.dataset.corner = style.corner;

    const cluster = document.createElement('div');
    cluster.className = 'corner-cluster';

    const byButton = new Map<XboxButton, KeyBadgeMapping>(
      this.profile.badges.map((mapping) => [mapping.button, mapping]),
    );
    for (const button of XBOX_BUTTONS) {
      const mapping = byButton.get(button);
      const label = mappingDisplayLabel(mapping);
      const isListening =
        this.rebindTarget?.kind === 'button' &&
        this.rebindTarget.button === button;

      const tile = document.createElement('div');
      tile.className = 'corner-tile';
      tile.dataset.button = button;
      if (label === '---') tile.classList.add('blank');
      if (isListening) tile.classList.add('listening');
      if (this.editing) {
        tile.title = isListening
          ? 'Press a key, mouse button, wheel, or chord (Ctrl+1) · Backspace clears · Esc cancels'
          : 'Click to rebind this button';
      }

      const glyph = document.createElement('span');
      glyph.className = buttonClassName(button);
      glyph.textContent = BUTTON_GLYPHS[button];

      const key = document.createElement('span');
      key.className = 'ct-key';
      key.textContent = isListening ? 'Press…' : label;

      tile.append(glyph, key);
      tile.addEventListener('click', (event) => {
        if (!this.editing) return;
        event.preventDefault();
        event.stopPropagation();
        if (this.rebindTarget !== null) return;
        this.startRebinding({ kind: 'button', button });
      });

      this.cornerTileElements.set(button, tile);
      cluster.appendChild(tile);
    }

    shell.appendChild(cluster);
    if (style.showInputHistory) {
      const strip = document.createElement('div');
      strip.className = 'history-strip';
      strip.setAttribute('aria-label', 'Input history');
      this.historyStrip = strip;
      shell.appendChild(strip);
    }

    layer.appendChild(shell);
    this.hudLayer.appendChild(layer);

    if (this.liveState) {
      if (style.showInputHistory) {
        this.updateHistory(this.liveState.inputHistory ?? []);
      }
    }
  }

  private renderXboxSvgMode(style: HudStyleConfig): void {
    const layer = document.createElement('div');
    layer.className = 'mode-layer';

    const shell = document.createElement('div');
    shell.className = 'xbox-shell';
    shell.dataset.corner = style.corner;

    this.xboxRoot = createXboxSvg(this.profile);
    shell.appendChild(this.xboxRoot);
    layer.appendChild(shell);
    this.hudLayer.appendChild(layer);

    if (this.liveState) {
      updateXboxSvg(this.xboxRoot, this.liveState);
    }
  }

  private updateHistory(entries: InputHistoryEntry[]): void {
    const strip = this.historyStrip;
    if (!strip) return;
    const visible = entries.slice(-8);
    const signature = visible
      .map(
        (entry) =>
          `${entry.id}:${entry.active ? 1 : 0}:${entry.button}:${entry.comboText}`,
      )
      .join('|');
    if (signature !== this.historySignature) {
      this.historySignature = signature;
      strip.replaceChildren();
      this.historyRows.clear();
      for (const entry of visible) {
        const row = document.createElement('div');
        row.className = 'history-entry';
        if (entry.active) row.classList.add('active');

        const glyph = document.createElement('span');
        glyph.className = buttonClassName(entry.button);
        glyph.textContent = BUTTON_GLYPHS[entry.button] ?? entry.button;

        const combo = document.createElement('span');
        combo.className = 'history-combo';
        combo.textContent = entry.comboText || entry.label || '---';

        const duration = document.createElement('span');
        duration.className = 'history-duration';
        duration.textContent = '0ms';

        row.append(glyph, combo, duration);
        strip.appendChild(row);
        this.historyRows.set(entry.id, { row, duration });
      }
    }

    const byId = new Map<number, InputHistoryEntry>(
      entries.map((entry) => [entry.id, entry]),
    );
    const now = nowMs();
    for (const [id, refs] of this.historyRows) {
      const entry = byId.get(id);
      if (!entry) continue;
      const endTime = entry.active ? now : (entry.endedAt ?? now);
      const elapsed = Math.max(0, Math.round(endTime - entry.startedAt));
      refs.duration.textContent = `${elapsed}ms`;
      refs.row.classList.toggle('active', entry.active);
    }
  }

  private updateHighlights(): void {
    for (const [button, element] of this.badgeElements) {
      element.classList.toggle('active', this.activeButtons.has(button));
    }
    for (const [button, element] of this.cornerTileElements) {
      element.classList.toggle('active', this.activeButtons.has(button));
    }
    const moveBindings = this.getMoveBindings();
    for (const [direction, element] of this.moveSlotElements) {
      const code = moveBindings[direction];
      const isActive = code !== '' && this.activeKeys.has(code);
      element.classList.toggle('active', isActive);
    }
  }

  private handleBadgePointerDown(
    event: PointerEvent,
    button: XboxButton,
    badge: HTMLDivElement,
  ): void {
    if (!this.editing || event.button !== 0) return;
    if (this.rebindTarget !== null) return;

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
      const centerX = clamp(moveEvent.clientX - offsetX, 0, viewportWidth);
      const centerY = clamp(moveEvent.clientY - offsetY, 0, viewportHeight);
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
        this.startRebinding({ kind: 'button', button });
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

  private startRebinding(target: RebindTarget): void {
    if (!this.editing) return;
    this.removeRebindListeners();
    this.rebindTarget = target;
    this.renderMode();

    this.rebindKeyHandler = (event: KeyboardEvent) => {
      if (event.code === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        this.cancelRebinding();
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
        this.clearRebindTarget(target);
        return;
      }
      this.applyRebind(target, event.code, modifiersFromEvent(event));
    };

    if (target.kind === 'button') {
      this.rebindMouseHandler = (event: MouseEvent) => {
        const code = mouseCodeForButton(event.button);
        if (!code) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        this.applyRebind(target, code, modifiersFromEvent(event));
      };
      this.rebindWheelHandler = (event: WheelEvent) => {
        const code = wheelCodeFromDelta(event.deltaY);
        if (!code) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        this.applyRebind(target, code, modifiersFromEvent(event));
      };
    }

    this.rebindContextHandler = (event: MouseEvent) => {
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    window.addEventListener('keydown', this.rebindKeyHandler, true);
    if (this.rebindMouseHandler) {
      window.addEventListener('mousedown', this.rebindMouseHandler, true);
    }
    if (this.rebindWheelHandler) {
      window.addEventListener('wheel', this.rebindWheelHandler, {
        capture: true,
        passive: false,
      });
    }
    window.addEventListener('contextmenu', this.rebindContextHandler, true);
  }

  private applyRebind(
    target: RebindTarget,
    code: string,
    modifiers: ModifierKey[],
  ): void {
    this.removeRebindListeners();
    this.rebindTarget = null;

    if (target.kind === 'button') {
      const mapping = this.profile.badges.find(
        (badge) => badge.button === target.button,
      );
      if (!mapping) {
        this.renderMode();
        return;
      }
      mapping.keyCode = code;
      if (modifiers.length > 0) {
        mapping.modifiers = modifiers;
      } else {
        delete mapping.modifiers;
      }
      mapping.label = formatBindingLabel({
        keyCode: code,
        label: '',
        modifiers,
      });
      this.renderMode();
      this.emitProfileChange();
      return;
    }

    const moveBindings = this.getMoveBindings();
    this.profile.moveBindings = {
      ...moveBindings,
      [target.direction]: code,
    };
    this.renderMode();
    this.emitProfileChange();
  }

  private clearRebindTarget(target: RebindTarget): void {
    this.removeRebindListeners();
    this.rebindTarget = null;
    if (target.kind === 'button') {
      const mapping = this.profile.badges.find(
        (badge) => badge.button === target.button,
      );
      if (mapping) {
        mapping.keyCode = '';
        mapping.label = '---';
        delete mapping.modifiers;
      }
    } else {
      const moveBindings = this.getMoveBindings();
      this.profile.moveBindings = {
        ...moveBindings,
        [target.direction]: '',
      };
    }
    this.renderMode();
    this.emitProfileChange();
  }

  private cancelRebinding(shouldRender = true): void {
    const hadRebinding =
      this.rebindTarget !== null ||
      this.rebindKeyHandler !== null ||
      this.rebindMouseHandler !== null ||
      this.rebindWheelHandler !== null;
    this.removeRebindListeners();
    this.rebindTarget = null;
    if (hadRebinding && shouldRender) this.renderMode();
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
    if (this.rebindWheelHandler) {
      window.removeEventListener('wheel', this.rebindWheelHandler, true);
      this.rebindWheelHandler = null;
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
export { labelForKeyCode };
