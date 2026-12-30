import { computeStickVector } from '../core/aim-math';
import type { AimConfig } from '../core/types';

const RADAR_SIZE = 120;
const RADAR_CENTER = 60;
const RADAR_RADIUS = 48;

const CURVE_WIDTH = 180;
const CURVE_HEIGHT = 118;
const CURVE_LEFT = 22;
const CURVE_TOP = 10;
const CURVE_PLOT_WIDTH = 146;
const CURVE_PLOT_HEIGHT = 84;
const CURVE_SAMPLES = 40;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function formatSigned(value: number): string {
  const safe = finiteOr(value, 0);
  const rounded = Math.abs(safe) < 0.005 ? 0 : safe;
  const text = rounded.toFixed(2);
  return rounded > 0 ? `+${text}` : text;
}

function setDisplay(element: Element | null, visible: boolean): void {
  const styled = element as (Element & { style?: CSSStyleDeclaration }) | null;
  if (!styled || !styled.style) return;
  styled.style.display = visible ? '' : 'none';
}

/**
 * Creates the compact 120x120 live stick radar widget used in the F10 Aim tab.
 */
export function createStickRadar(): HTMLDivElement {
  const root = document.createElement('div');
  root.className = 'av-widget av-radar';
  root.innerHTML = `
    <div class="av-title">Live Stick Radar</div>
    <svg class="av-radar-svg" viewBox="0 0 ${RADAR_SIZE} ${RADAR_SIZE}" role="img" aria-label="Live stick radar">
      <rect class="av-limit av-limit-square" data-role="limit-square" x="${RADAR_CENTER - RADAR_RADIUS}" y="${RADAR_CENTER - RADAR_RADIUS}" width="${RADAR_RADIUS * 2}" height="${RADAR_RADIUS * 2}" rx="7" style="display:none"/>
      <circle class="av-limit av-limit-circle" data-role="limit-circle" cx="${RADAR_CENTER}" cy="${RADAR_CENTER}" r="${RADAR_RADIUS}"/>
      <rect class="av-deadzone av-deadzone-square" data-role="dz-square" x="${RADAR_CENTER - 8}" y="${RADAR_CENTER - 8}" width="16" height="16" rx="2" style="display:none"/>
      <circle class="av-deadzone av-deadzone-circle" data-role="dz-circle" cx="${RADAR_CENTER}" cy="${RADAR_CENTER}" r="8"/>
      <line class="av-cross" x1="${RADAR_CENTER}" y1="${RADAR_CENTER - RADAR_RADIUS}" x2="${RADAR_CENTER}" y2="${RADAR_CENTER + RADAR_RADIUS}"/>
      <line class="av-cross" x1="${RADAR_CENTER - RADAR_RADIUS}" y1="${RADAR_CENTER}" x2="${RADAR_CENTER + RADAR_RADIUS}" y2="${RADAR_CENTER}"/>
      <circle class="av-dot-glow" data-role="glow" cx="${RADAR_CENTER}" cy="${RADAR_CENTER}" r="8"/>
      <circle class="av-dot" data-role="dot" cx="${RADAR_CENTER}" cy="${RADAR_CENTER}" r="4"/>
    </svg>
    <div class="av-readout" data-role="readout">X +0.00 · Y +0.00</div>
  `;
  return root;
}

/**
 * Updates the radar dot, anti-deadzone boundary, outer limit shape, and readout.
 */
export function updateStickRadar(
  el: HTMLElement,
  stickX: number,
  stickY: number,
  aimConfig: AimConfig,
): void {
  const x = clamp(finiteOr(stickX, 0), -1, 1);
  const y = clamp(finiteOr(stickY, 0), -1, 1);
  const cx = RADAR_CENTER + x * RADAR_RADIUS;
  const cy = RADAR_CENTER + y * RADAR_RADIUS;

  const dot = el.querySelector('[data-role="dot"]');
  const glow = el.querySelector('[data-role="glow"]');
  if (dot) {
    dot.setAttribute('cx', cx.toFixed(2));
    dot.setAttribute('cy', cy.toFixed(2));
  }
  if (glow) {
    glow.setAttribute('cx', cx.toFixed(2));
    glow.setAttribute('cy', cy.toFixed(2));
  }

  const shape = aimConfig.deadzoneShape === 'axial' ? 'axial' : 'circular';
  const isAxial = shape === 'axial';
  setDisplay(el.querySelector('[data-role="limit-circle"]'), !isAxial);
  setDisplay(el.querySelector('[data-role="limit-square"]'), isAxial);
  setDisplay(el.querySelector('[data-role="dz-circle"]'), !isAxial);
  setDisplay(el.querySelector('[data-role="dz-square"]'), isAxial);

  const deadzone = clamp(finiteOr(aimConfig.antiDeadzone, 0), 0, 0.9);
  const dzRadius = Math.max(0.5, deadzone * RADAR_RADIUS);
  const dzCircle = el.querySelector('[data-role="dz-circle"]');
  if (dzCircle) {
    dzCircle.setAttribute('r', dzRadius.toFixed(2));
  }
  const dzSquare = el.querySelector('[data-role="dz-square"]');
  if (dzSquare) {
    dzSquare.setAttribute('x', (RADAR_CENTER - dzRadius).toFixed(2));
    dzSquare.setAttribute('y', (RADAR_CENTER - dzRadius).toFixed(2));
    dzSquare.setAttribute(
      'width',
      (dzRadius * 2).toFixed(2),
    );
    dzSquare.setAttribute('height', (dzRadius * 2).toFixed(2));
  }

  const readout = el.querySelector('[data-role="readout"]');
  if (readout) {
    readout.textContent = `X ${formatSigned(x)} · Y ${formatSigned(y)}`;
  }
}

/**
 * Creates the compact interactive SVG response curve graph widget.
 */
export function createCurveGraph(): HTMLDivElement {
  const root = document.createElement('div');
  root.className = 'av-widget av-curve';
  const bottom = CURVE_TOP + CURVE_PLOT_HEIGHT;
  const right = CURVE_LEFT + CURVE_PLOT_WIDTH;
  root.innerHTML = `
    <div class="av-title">Response Curve</div>
    <svg class="av-curve-svg" viewBox="0 0 ${CURVE_WIDTH} ${CURVE_HEIGHT}" role="img" aria-label="Response curve graph">
      <line class="av-grid" x1="${CURVE_LEFT}" y1="${bottom}" x2="${right}" y2="${bottom}"/>
      <line class="av-grid" x1="${CURVE_LEFT}" y1="${CURVE_TOP}" x2="${CURVE_LEFT}" y2="${bottom}"/>
      <line class="av-grid av-grid-soft" x1="${CURVE_LEFT}" y1="${CURVE_TOP + CURVE_PLOT_HEIGHT / 2}" x2="${right}" y2="${CURVE_TOP + CURVE_PLOT_HEIGHT / 2}"/>
      <line class="av-grid av-grid-soft" x1="${CURVE_LEFT + CURVE_PLOT_WIDTH / 2}" y1="${CURVE_TOP}" x2="${CURVE_LEFT + CURVE_PLOT_WIDTH / 2}" y2="${bottom}"/>
      <polyline class="av-curve-ads" data-role="ads" points=""/>
      <polyline class="av-curve-hip" data-role="hip" points=""/>
      <text class="av-axis-label" x="${CURVE_LEFT}" y="${bottom + 16}">0</text>
      <text class="av-axis-label" x="${right}" y="${bottom + 16}" text-anchor="end" data-role="max-label">max</text>
      <text class="av-axis-label" x="6" y="${CURVE_TOP + 6}">1.0</text>
      <text class="av-axis-label" x="6" y="${bottom}">0</text>
    </svg>
    <div class="av-legend">
      <span class="av-legend-item"><span class="av-legend-swatch av-legend-hip"></span>Hipfire</span>
      <span class="av-legend-item"><span class="av-legend-swatch av-legend-ads"></span>ADS</span>
    </div>
  `;
  return root;
}

function buildCurvePoints(aimConfig: AimConfig, isAds: boolean): string {
  const maxDelta = Math.max(0.0001, finiteOr(aimConfig.maxDelta, 1));
  const points: string[] = [];
  for (let index = 0; index <= CURVE_SAMPLES; index += 1) {
    const t = index / CURVE_SAMPLES;
    const output = computeStickVector(t * maxDelta, 0, aimConfig, isAds);
    const magnitude = clamp(Math.abs(output.x), 0, 1);
    const x = CURVE_LEFT + t * CURVE_PLOT_WIDTH;
    const y = CURVE_TOP + (1 - magnitude) * CURVE_PLOT_HEIGHT;
    points.push(`${x.toFixed(2)},${y.toFixed(2)}`);
  }
  return points.join(' ');
}

/**
 * Samples computeStickVector from 0 to maxDelta and redraws both Hipfire and
 * ADS curves so dragging any aim slider updates the graph in real time.
 */
export function updateCurveGraph(el: HTMLElement, aimConfig: AimConfig): void {
  const hip = el.querySelector('[data-role="hip"]');
  const ads = el.querySelector('[data-role="ads"]');
  if (hip) hip.setAttribute('points', buildCurvePoints(aimConfig, false));
  if (ads) ads.setAttribute('points', buildCurvePoints(aimConfig, true));
  const maxLabel = el.querySelector('[data-role="max-label"]');
  if (maxLabel) {
    const maxDelta = Math.round(finiteOr(aimConfig.maxDelta, 1));
    maxLabel.textContent = String(maxDelta);
  }
}
