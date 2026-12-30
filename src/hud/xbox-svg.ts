import { formatBindingLabel } from '../core/profile-store';
import {
  XBOX_BUTTONS,
  type GameProfile,
  type KeyBadgeMapping,
  type LiveHudState,
  type XboxButton,
} from '../core/types';

export const XBOX_SVG_VIEWBOX = '0 0 420 270';

interface StickDotRef {
  element: Element;
  baseX: number;
  baseY: number;
  range: number;
}

interface XboxSvgRefs {
  buttons: Map<XboxButton, Element[]>;
  leftDot: StickDotRef | null;
  rightDot: StickDotRef | null;
}

const refsCache = new WeakMap<object, XboxSvgRefs>();

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function truncateLabel(label: string, maxLength = 10): string {
  if (label.length <= maxLength) return label;
  return `${label.slice(0, Math.max(1, maxLength - 1))}…`;
}

function displayBinding(
  mapping: KeyBadgeMapping | undefined,
  maxLength = 10,
): string {
  if (!mapping) return '';
  const primary =
    mapping.keyCode !== ''
      ? formatBindingLabel({
          keyCode: mapping.keyCode,
          label: mapping.label,
          modifiers: mapping.modifiers,
        })
      : '';
  if (primary && primary !== '---') return truncateLabel(primary, maxLength);
  const extras = (mapping.extraBindings ?? [])
    .map((binding) => formatBindingLabel(binding))
    .filter((label) => label && label !== '---');
  return extras.length > 0 ? truncateLabel(extras[0], maxLength) : '';
}

function fullBindingList(mapping: KeyBadgeMapping | undefined): string {
  if (!mapping) return '';
  const labels: string[] = [];
  if (mapping.keyCode !== '') {
    labels.push(
      formatBindingLabel({
        keyCode: mapping.keyCode,
        label: mapping.label,
        modifiers: mapping.modifiers,
      }),
    );
  }
  for (const extra of mapping.extraBindings ?? []) {
    labels.push(formatBindingLabel(extra));
  }
  return labels.join(' / ');
}

function badgeMap(profile: GameProfile): Map<XboxButton, KeyBadgeMapping> {
  const map = new Map<XboxButton, KeyBadgeMapping>();
  for (const mapping of profile.badges ?? []) {
    map.set(mapping.button, mapping);
  }
  return map;
}

function keyText(
  mapping: KeyBadgeMapping | undefined,
  x: number,
  y: number,
  anchor: 'middle' | 'start' | 'end' = 'middle',
  maxLength = 10,
): string {
  const label = displayBinding(mapping, maxLength);
  const title = fullBindingList(mapping);
  if (!label) {
    return `<text class="xs-key xs-key-empty" x="${x}" y="${y}" text-anchor="${anchor}">·</text>`;
  }
  return `<text class="xs-key" x="${x}" y="${y}" text-anchor="${anchor}">${escapeXml(label)}${title && title !== label ? `<title>${escapeXml(title)}</title>` : ''}</text>`;
}

function btnAttr(button: XboxButton): string {
  return `data-xbox-btn="${button}"`;
}

function buildStyle(): string {
  return `
    .xs-body {
      fill: var(--hud-svg-body, #0d1526);
      stroke: var(--hud-accent, #22c55e);
      stroke-width: 1.6;
      filter: drop-shadow(0 6px 14px rgba(0, 0, 0, 0.45));
    }
    .xs-grip-line {
      fill: none;
      stroke: rgba(255, 255, 255, 0.08);
      stroke-width: 1;
    }
    .xs-btn {
      fill: var(--hud-svg-btn, #1a2740);
      stroke: rgba(255, 255, 255, 0.28);
      stroke-width: 1;
      transition: fill 70ms ease, stroke 70ms ease, filter 70ms ease;
    }
    .xs-trigger {
      fill: var(--hud-svg-trigger, #162238);
    }
    .xs-btn.active,
    .xs-trigger.active,
    [data-xbox-btn].active .xs-btn:not(.xs-face) {
      fill: var(--hud-accent, #22c55e);
      stroke: #ffffff;
      stroke-width: 1.6;
      filter: drop-shadow(0 0 6px var(--hud-glow, rgba(34, 197, 94, 0.9)));
    }
    .xs-face-a { fill: #16a34a; }
    .xs-face-b { fill: #dc2626; }
    .xs-face-x { fill: #2563eb; }
    .xs-face-y { fill: #eab308; }
    .xs-face.active,
    [data-xbox-btn].active .xs-face {
      stroke: #ffffff;
      stroke-width: 2;
      filter: drop-shadow(0 0 7px var(--hud-glow, rgba(34, 197, 94, 0.9)));
    }
    .xs-stick-band {
      fill: rgba(15, 23, 42, 0.72);
      stroke: rgba(255, 255, 255, 0.26);
      stroke-width: 1.2;
    }
    .xs-stick-ring {
      fill: none;
      stroke: rgba(255, 255, 255, 0.14);
      stroke-width: 1;
    }
    .xs-stick-band.active,
    [data-xbox-btn].active .xs-stick-band {
      stroke: var(--hud-accent, #22c55e);
      fill: rgba(34, 197, 94, 0.16);
    }
    .xs-stick-dot {
      fill: var(--hud-accent, #22c55e);
      stroke: #ffffff;
      stroke-width: 1;
      filter: drop-shadow(0 0 4px var(--hud-glow, rgba(34, 197, 94, 0.85)));
    }
    .xs-dpad-arm {
      fill: var(--hud-svg-btn, #1a2740);
      stroke: rgba(255, 255, 255, 0.24);
      stroke-width: 0.8;
    }
    .xs-dpad-arm.active,
    [data-xbox-btn].active .xs-dpad-arm {
      fill: var(--hud-accent, #22c55e);
      stroke: #ffffff;
    }
    .xs-label {
      fill: #f8fafc;
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 8.5px;
      font-weight: 800;
      text-anchor: middle;
      dominant-baseline: middle;
      pointer-events: none;
    }
    .xs-label-small {
      font-size: 6.6px;
      letter-spacing: 0.02em;
    }
    .xs-key {
      fill: #cbd5e1;
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 7.4px;
      font-weight: 700;
      dominant-baseline: middle;
      pointer-events: none;
    }
    .xs-key-empty {
      fill: rgba(148, 163, 184, 0.38);
      font-size: 9px;
    }
    .xs-face-glyph {
      fill: #ffffff;
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 11px;
      font-weight: 800;
      text-anchor: middle;
      dominant-baseline: central;
      pointer-events: none;
    }
    .xs-dpad-glyph {
      fill: #e2e8f0;
      font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
      font-size: 8px;
      font-weight: 800;
      text-anchor: middle;
      dominant-baseline: central;
      pointer-events: none;
    }
  `;
}

/**
 * Builds the inline SVG markup for the live Xbox controller diagram.
 */
export function buildXboxSvgMarkup(profile: GameProfile): string {
  const badges = badgeMap(profile);
  const byButton = (button: XboxButton): KeyBadgeMapping | undefined =>
    badges.get(button);

  return `<svg class="xs-svg" xmlns="http://www.w3.org/2000/svg" viewBox="${XBOX_SVG_VIEWBOX}" role="img" aria-label="Live Xbox controller HUD">
  <style>${buildStyle()}</style>
  <path class="xs-body" d="M210 30 C166 30 136 40 110 57 C82 76 62 122 56 170 C52 202 66 226 92 228 C118 230 133 209 147 181 C155 165 165 158 184 156 L236 156 C255 158 265 165 273 181 C287 209 302 230 328 228 C354 226 368 202 364 170 C358 122 338 76 310 57 C284 40 254 30 210 30 Z"/>
  <path class="xs-grip-line" d="M96 190 C104 174 118 166 132 160 M324 190 C316 174 302 166 288 160"/>
  <path class="xs-grip-line" d="M186 156 C198 151 222 151 234 156"/>

  <g ${btnAttr('LT')}>
    <rect class="xs-btn xs-trigger" x="92" y="12" width="72" height="30" rx="10"/>
    <text class="xs-label" x="128" y="23">LT</text>
    ${keyText(byButton('LT'), 128, 35, 'middle', 11)}
  </g>
  <g ${btnAttr('RT')}>
    <rect class="xs-btn xs-trigger" x="256" y="12" width="72" height="30" rx="10"/>
    <text class="xs-label" x="292" y="23">RT</text>
    ${keyText(byButton('RT'), 292, 35, 'middle', 11)}
  </g>

  <g ${btnAttr('LB')}>
    <rect class="xs-btn" x="78" y="46" width="86" height="24" rx="9"/>
    <text class="xs-label xs-label-small" x="121" y="54">LB</text>
    ${keyText(byButton('LB'), 121, 64, 'middle', 11)}
  </g>
  <g ${btnAttr('RB')}>
    <rect class="xs-btn" x="256" y="46" width="86" height="24" rx="9"/>
    <text class="xs-label xs-label-small" x="299" y="54">RB</text>
    ${keyText(byButton('RB'), 299, 64, 'middle', 11)}
  </g>

  <g ${btnAttr('LS')}>
    <circle class="xs-stick-band" cx="134" cy="112" r="28"/>
    <circle class="xs-stick-ring" cx="134" cy="112" r="20"/>
  </g>
  <circle class="xs-stick-dot" data-xbox-stick="left" data-base-x="134" data-base-y="112" data-range="11" cx="134" cy="112" r="10" transform="translate(134, 112)"/>
  ${keyText(byButton('LS'), 96, 115, 'end', 9)}

  <g ${btnAttr('RS')}>
    <circle class="xs-stick-band" cx="290" cy="196" r="28"/>
    <circle class="xs-stick-ring" cx="290" cy="196" r="20"/>
  </g>
  <circle class="xs-stick-dot" data-xbox-stick="right" data-base-x="290" data-base-y="196" data-range="11" cx="290" cy="196" r="10" transform="translate(290, 196)"/>
  ${keyText(byButton('RS'), 326, 200, 'start', 9)}

  <g ${btnAttr('View')}>
    <rect class="xs-btn" x="164" y="100" width="28" height="15" rx="7.5"/>
    <text class="xs-label xs-label-small" x="178" y="108">View</text>
  </g>
  ${keyText(byButton('View'), 178, 128, 'middle', 8)}
  <g ${btnAttr('Menu')}>
    <rect class="xs-btn" x="198" y="100" width="30" height="15" rx="7.5"/>
    <text class="xs-label xs-label-small" x="213" y="108">Menu</text>
  </g>
  ${keyText(byButton('Menu'), 213, 128, 'middle', 8)}

  <g ${btnAttr('Y')}>
    <circle class="xs-btn xs-face xs-face-y" cx="290" cy="91" r="12"/>
    <text class="xs-face-glyph" x="290" y="91">Y</text>
  </g>
  ${keyText(byButton('Y'), 290, 77, 'middle', 8)}
  <g ${btnAttr('X')}>
    <circle class="xs-btn xs-face xs-face-x" cx="269" cy="112" r="12"/>
    <text class="xs-face-glyph" x="269" y="112">X</text>
  </g>
  ${keyText(byButton('X'), 253, 115, 'end', 8)}
  <g ${btnAttr('B')}>
    <circle class="xs-btn xs-face xs-face-b" cx="311" cy="112" r="12"/>
    <text class="xs-face-glyph" x="311" y="112">B</text>
  </g>
  ${keyText(byButton('B'), 327, 115, 'start', 8)}
  <g ${btnAttr('A')}>
    <circle class="xs-btn xs-face xs-face-a" cx="290" cy="133" r="12"/>
    <text class="xs-face-glyph" x="290" y="133">A</text>
  </g>
  ${keyText(byButton('A'), 290, 155, 'middle', 8)}

  <g ${btnAttr('DpadUp')}>
    <rect class="xs-dpad-arm" x="127" y="165" width="18" height="18" rx="4"/>
    <text class="xs-dpad-glyph" x="136" y="174">▲</text>
  </g>
  <g ${btnAttr('DpadDown')}>
    <rect class="xs-dpad-arm" x="127" y="201" width="18" height="18" rx="4"/>
    <text class="xs-dpad-glyph" x="136" y="210">▼</text>
  </g>
  <g ${btnAttr('DpadLeft')}>
    <rect class="xs-dpad-arm" x="109" y="183" width="18" height="18" rx="4"/>
    <text class="xs-dpad-glyph" x="118" y="192">◀</text>
  </g>
  <g ${btnAttr('DpadRight')}>
    <rect class="xs-dpad-arm" x="145" y="183" width="18" height="18" rx="4"/>
    <text class="xs-dpad-glyph" x="154" y="192">▶</text>
  </g>
  ${keyText(byButton('DpadUp'), 170, 172, 'start', 8)}
  ${keyText(byButton('DpadDown'), 170, 214, 'start', 8)}
  ${keyText(byButton('DpadLeft'), 104, 198, 'end', 8)}
  ${keyText(byButton('DpadRight'), 168, 198, 'start', 8)}
</svg>`;
}

function readDot(dot: Element | null): StickDotRef | null {
  if (!dot) return null;
  const baseX = Number(dot.getAttribute('data-base-x'));
  const baseY = Number(dot.getAttribute('data-base-y'));
  const range = Number(dot.getAttribute('data-range'));
  return {
    element: dot,
    baseX: Number.isFinite(baseX) ? baseX : 0,
    baseY: Number.isFinite(baseY) ? baseY : 0,
    range: Number.isFinite(range) && range > 0 ? range : 11,
  };
}

function collectRefs(root: Element | DocumentFragment): XboxSvgRefs {
  const buttons = new Map<XboxButton, Element[]>();
  for (const button of XBOX_BUTTONS) {
    const elements = Array.from(
      root.querySelectorAll(`[data-xbox-btn="${button}"]`),
    );
    if (elements.length > 0) buttons.set(button, elements);
  }
  const leftDot = readDot(root.querySelector('[data-xbox-stick="left"]'));
  const rightDot = readDot(root.querySelector('[data-xbox-stick="right"]'));
  return { buttons, leftDot, rightDot };
}

/**
 * Creates a wrapper element containing the live Xbox controller SVG and caches
 * its element references for fast per-frame updates.
 */
export function createXboxSvg(profile: GameProfile): HTMLDivElement {
  const root = document.createElement('div');
  root.className = 'xs-root';
  root.innerHTML = buildXboxSvgMarkup(profile);
  refsCache.set(root, collectRefs(root));
  return root;
}

function clampAxis(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(-1, value));
}

function setDotTransform(dot: StickDotRef | null, x: number, y: number): void {
  if (!dot) return;
  const axisX = clampAxis(x);
  const axisY = clampAxis(y);
  const nextX = Math.round((dot.baseX + axisX * dot.range) * 10) / 10;
  const nextY = Math.round((dot.baseY + axisY * dot.range) * 10) / 10;
  dot.element.setAttribute('transform', `translate(${nextX}, ${nextY})`);
}

/**
 * Updates pressed/active classes and thumbstick dot transforms without
 * rebuilding the SVG markup.
 */
export function updateXboxSvg(
  root: Element | DocumentFragment,
  liveState: LiveHudState,
): void {
  let refs = refsCache.get(root);
  if (!refs) {
    refs = collectRefs(root);
    refsCache.set(root, refs);
  }
  const pressed = new Set<XboxButton>(liveState.pressedButtons ?? []);
  for (const [button, elements] of refs.buttons) {
    const isActive = pressed.has(button);
    for (const element of elements) {
      element.classList.toggle('active', isActive);
    }
  }
  setDotTransform(refs.leftDot, liveState.leftStick?.x ?? 0, liveState.leftStick?.y ?? 0);
  setDotTransform(refs.rightDot, liveState.rightStick?.x ?? 0, liveState.rightStick?.y ?? 0);
}

export function destroyXboxSvg(root: Element | DocumentFragment): void {
  refsCache.delete(root);
}
