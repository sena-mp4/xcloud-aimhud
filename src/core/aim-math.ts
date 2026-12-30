import type { AimConfig, StickOutput } from './types';

export interface AimState {
  x: number;
  y: number;
  idleMs: number;
  filterInitialized?: boolean;
  rawX?: number;
  rawY?: number;
  derivX?: number;
  derivY?: number;
}

export interface AimStepResult {
  state: AimState;
  output: StickOutput;
}

const REFERENCE_DT_MS = 16.67;
const MIN_EFFECTIVE_DT_MS = 6;
const MAX_EFFECTIVE_DT_MS = 50;
export const DECAY_TAIL_MS = 10;
const DEFAULT_HOLD_MS = 16;
const DEFAULT_SMOOTHING = 0;
const SOFT_KNEE_RATIO = 0.18;
const ADS_MULTIPLIER_MIN = 0.25;
const ADS_MULTIPLIER_MAX = 2.5;
const ONE_EURO_MIN_CUTOFF_FAST = 18;
const ONE_EURO_MIN_CUTOFF_SMOOTH = 1.4;
const ONE_EURO_BETA_FAST = 1.2;
const ONE_EURO_BETA_SMOOTH = 0.35;
const ONE_EURO_DERIVATIVE_CUTOFF = 2.0;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

function cleanStickValue(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = clamp(value, -1, 1);
  return clamped === 0 ? 0 : clamped;
}

function zeroOutput(): StickOutput {
  return { x: 0, y: 0 };
}

function zeroState(): AimState {
  return { x: 0, y: 0, idleMs: 0 };
}

/**
 * Soft-knee anti-deadzone: the lower 18% of normalized input ramps smoothly
 * from zero up to the anti-deadzone floor, so micro movements never jump.
 * Medium and fast inputs behave exactly like the classic floor + curve.
 */
function applySoftKnee(magnitude: number, antiDeadzone: number): number {
  const u = clamp(magnitude, 0, 1);
  if (u <= SOFT_KNEE_RATIO) {
    const edge = antiDeadzone + (1 - antiDeadzone) * SOFT_KNEE_RATIO;
    const t = u / SOFT_KNEE_RATIO;
    const smooth = t * t * (3 - 2 * t);
    return edge * smooth;
  }
  return antiDeadzone + (1 - antiDeadzone) * u;
}

function axialComponent(
  value: number,
  maxDelta: number,
  exponent: number,
  antiDeadzone: number,
): number {
  if (value === 0) return 0;
  const abs = Math.abs(value);
  const norm = maxDelta > 0 ? Math.min(1, abs / maxDelta) : Math.min(1, abs);
  const curved = Math.pow(norm, exponent);
  const out = applySoftKnee(curved, antiDeadzone);
  return cleanStickValue(value < 0 ? -out : out);
}

function resolveAdsMultiplier(value: number): number {
  return clamp(
    finiteOr(value, ADS_MULTIPLIER_MAX),
    ADS_MULTIPLIER_MIN,
    ADS_MULTIPLIER_MAX,
  );
}

/**
 * Converts raw mouse movement into a normalized Xbox stick vector.
 *
 * Pipeline: noise gate -> sensitivity + ADS scale/boost -> maxDelta
 * normalization -> response curve -> soft-knee anti-deadzone (circular or
 * axial) -> [-1, 1] clamp.
 */
export function computeStickVector(
  dx: number,
  dy: number,
  config: AimConfig,
  isAds: boolean,
): StickOutput {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) {
    return { x: 0, y: 0 };
  }

  const magnitude = Math.hypot(dx, dy);
  const noiseGate = finiteOr(config.noiseGate, 0);
  if (magnitude === 0 || magnitude < noiseGate) {
    return { x: 0, y: 0 };
  }

  const adsScale = isAds ? resolveAdsMultiplier(config.adsMultiplier) : 1;
  const sx = dx * config.sensitivityX * adsScale;
  const sy = dy * config.sensitivityY * adsScale;
  const scaledMag = Math.hypot(sx, sy);
  if (scaledMag === 0 || !Number.isFinite(scaledMag)) {
    return { x: 0, y: 0 };
  }

  const maxDelta = finiteOr(config.maxDelta, 0);
  const exponent = Math.max(
    0.05,
    Number.isFinite(config.responseCurve) ? config.responseCurve : 1,
  );
  const rawDeadzone =
    isAds && typeof config.adsAntiDeadzone === 'number'
      ? config.adsAntiDeadzone
      : config.antiDeadzone;
  const ad = clamp(finiteOr(rawDeadzone, 0), 0, 0.9);

  if (config.deadzoneShape === 'axial') {
    return {
      x: axialComponent(sx, maxDelta, exponent, ad),
      y: axialComponent(sy, maxDelta, exponent, ad),
    };
  }

  const normMag =
    maxDelta > 0
      ? Math.min(1, scaledMag / maxDelta)
      : Math.min(1, scaledMag);
  const curvedMag = Math.pow(normMag, exponent);
  const outMag = applySoftKnee(curvedMag, ad);

  const ux = sx / scaledMag;
  const uy = sy / scaledMag;

  return {
    x: cleanStickValue(ux * outMag),
    y: cleanStickValue(uy * outMag),
  };
}

export function createAimState(): AimState {
  return zeroState();
}

function oneEuroAlpha(cutoffHz: number, dtSec: number): number {
  const safeCutoff = Math.max(1e-3, cutoffHz);
  const safeDt = Math.max(1e-6, dtSec);
  const tau = 1 / (2 * Math.PI * safeCutoff);
  return 1 / (1 + tau / safeDt);
}

function carryFilterState(state: AimState): Partial<AimState> {
  if (state.filterInitialized !== true) return {};
  return {
    filterInitialized: true,
    rawX: finiteOr(state.rawX ?? 0, 0),
    rawY: finiteOr(state.rawY ?? 0, 0),
    derivX: finiteOr(state.derivX ?? 0, 0),
    derivY: finiteOr(state.derivY ?? 0, 0),
  };
}

/**
 * Pure temporal aim step with a dt-aware One Euro Filter, frame-rate
 * normalization, short plateau hold, and a crisp linear tail decay.
 *
 * Input deltas are normalized to a 60 Hz (16.67 ms) reference frame using the
 * poll interval clamped to [6, 50] ms. When smoothing > 0 the target stick
 * output passes through a One Euro Filter (minCutoff and beta derived from
 * smoothing) so steady micro-aim is smooth while fast flicks open the cutoff
 * automatically with minimal lag. Between mouse updates the held vector stays
 * at 100% for holdMs (default 16 ms), then decays linearly over 10 ms.
 */
export function stepAimState(
  state: AimState,
  dx: number,
  dy: number,
  dtMs: number,
  config: AimConfig,
  isAds: boolean,
): AimStepResult {
  const safeDx = Number.isFinite(dx) ? dx : 0;
  const safeDy = Number.isFinite(dy) ? dy : 0;
  const safeDt = Number.isFinite(dtMs) && dtMs > 0 ? dtMs : 0;

  const holdMs = clamp(
    finiteOr(config.holdMs ?? DEFAULT_HOLD_MS, DEFAULT_HOLD_MS),
    0,
    120,
  );
  const smoothing = clamp(
    finiteOr(config.smoothing ?? DEFAULT_SMOOTHING, DEFAULT_SMOOTHING),
    0,
    0.95,
  );

  const previousX = cleanStickValue(finiteOr(state.x, 0));
  const previousY = cleanStickValue(finiteOr(state.y, 0));
  const previousIdle = Math.max(0, finiteOr(state.idleMs, 0));

  if (safeDx !== 0 || safeDy !== 0) {
    const effectiveDt = clamp(
      safeDt,
      MIN_EFFECTIVE_DT_MS,
      MAX_EFFECTIVE_DT_MS,
    );
    const scale = safeDt > 0 ? REFERENCE_DT_MS / effectiveDt : 1;
    const target = computeStickVector(
      safeDx * scale,
      safeDy * scale,
      config,
      isAds,
    );
    if (target.x !== 0 || target.y !== 0) {
      if (smoothing <= 0) {
        return {
          state: { x: target.x, y: target.y, idleMs: 0 },
          output: { x: target.x, y: target.y },
        };
      }

      const dtSec =
        (safeDt > 0 ? effectiveDt : REFERENCE_DT_MS) / 1000;
      const minCutoff = lerp(
        ONE_EURO_MIN_CUTOFF_FAST,
        ONE_EURO_MIN_CUTOFF_SMOOTH,
        smoothing,
      );
      const beta = lerp(
        ONE_EURO_BETA_FAST,
        ONE_EURO_BETA_SMOOTH,
        smoothing,
      );
      const alphaD = oneEuroAlpha(ONE_EURO_DERIVATIVE_CUTOFF, dtSec);

      const ready = state.filterInitialized === true;
      const prevRawX = ready ? finiteOr(state.rawX ?? 0, 0) : 0;
      const prevRawY = ready ? finiteOr(state.rawY ?? 0, 0) : 0;
      const prevDerivX = ready ? finiteOr(state.derivX ?? 0, 0) : 0;
      const prevDerivY = ready ? finiteOr(state.derivY ?? 0, 0) : 0;

      const rawDerivX = (target.x - prevRawX) / dtSec;
      const rawDerivY = (target.y - prevRawY) / dtSec;
      const derivX = alphaD * rawDerivX + (1 - alphaD) * prevDerivX;
      const derivY = alphaD * rawDerivY + (1 - alphaD) * prevDerivY;

      const cutoffX = minCutoff + beta * Math.abs(derivX);
      const cutoffY = minCutoff + beta * Math.abs(derivY);
      const alphaX = oneEuroAlpha(cutoffX, dtSec);
      const alphaY = oneEuroAlpha(cutoffY, dtSec);

      const nextX = cleanStickValue(
        previousX + alphaX * (target.x - previousX),
      );
      const nextY = cleanStickValue(
        previousY + alphaY * (target.y - previousY),
      );

      return {
        state: {
          x: nextX,
          y: nextY,
          idleMs: 0,
          filterInitialized: true,
          rawX: target.x,
          rawY: target.y,
          derivX,
          derivY,
        },
        output: { x: nextX, y: nextY },
      };
    }
  }

  if (holdMs <= 0) {
    return { state: zeroState(), output: zeroOutput() };
  }
  if (previousX === 0 && previousY === 0) {
    return { state: zeroState(), output: zeroOutput() };
  }

  const idleMs = previousIdle + safeDt;
  if (idleMs >= holdMs + DECAY_TAIL_MS) {
    return { state: zeroState(), output: zeroOutput() };
  }

  const carry = carryFilterState(state);
  if (idleMs <= holdMs) {
    return {
      state: { ...carry, x: previousX, y: previousY, idleMs },
      output: { x: previousX, y: previousY },
    };
  }

  const factor = clamp(1 - (idleMs - holdMs) / DECAY_TAIL_MS, 0, 1);
  return {
    state: { ...carry, x: previousX, y: previousY, idleMs },
    output: {
      x: cleanStickValue(previousX * factor),
      y: cleanStickValue(previousY * factor),
    },
  };
}
