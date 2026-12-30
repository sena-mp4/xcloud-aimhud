import type { AimConfig, StickOutput } from './types';

export interface AimState {
  x: number;
  y: number;
  remainingHoldMs: number;
  holdDurationMs: number;
}

export interface AimStepResult {
  state: AimState;
  output: StickOutput;
}

const DEFAULT_HOLD_MS = 24;
const DEFAULT_SMOOTHING = 0;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
}

function zeroOutput(): StickOutput {
  return { x: 0, y: 0 };
}

function zeroState(): AimState {
  return { x: 0, y: 0, remainingHoldMs: 0, holdDurationMs: 0 };
}

/**
 * Converts raw mouse movement into a normalized Xbox right-stick vector.
 *
 * Pipeline: noise gate -> sensitivity + ADS scale -> maxDelta normalization ->
 * response curve -> radial anti-deadzone -> [-1, 1] clamp.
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
  if (magnitude === 0 || magnitude < config.noiseGate) {
    return { x: 0, y: 0 };
  }

  const adsScale = isAds ? config.adsMultiplier : 1;
  const sx = dx * config.sensitivityX * adsScale;
  const sy = dy * config.sensitivityY * adsScale;
  const scaledMag = Math.hypot(sx, sy);
  if (scaledMag === 0 || !Number.isFinite(scaledMag)) {
    return { x: 0, y: 0 };
  }

  const normMag =
    config.maxDelta > 0
      ? Math.min(1, scaledMag / config.maxDelta)
      : Math.min(1, scaledMag);
  const exponent = Math.max(
    0.05,
    Number.isFinite(config.responseCurve) ? config.responseCurve : 1,
  );
  const curvedMag = Math.pow(normMag, exponent);

  const rawDeadzone = Number.isFinite(config.antiDeadzone)
    ? config.antiDeadzone
    : 0;
  const ad = clamp(rawDeadzone, 0, 0.9);
  const outMag = ad + (1 - ad) * curvedMag;

  const ux = sx / scaledMag;
  const uy = sy / scaledMag;

  return {
    x: clamp(ux * outMag, -1, 1),
    y: clamp(uy * outMag, -1, 1),
  };
}

export function createAimState(): AimState {
  return zeroState();
}

/**
 * Pure temporal aim step with EMA smoothing and a short hold/decay window.
 *
 * Non-zero mouse input produces a target vector via computeStickVector and
 * blends it with the previously held output. Zero-delta polls between mouse
 * events keep a linearly decaying stick output until the hold window expires.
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
  const safeDt = Number.isFinite(dtMs) ? Math.max(0, dtMs) : 0;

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

  const previousX = clamp(finiteOr(state.x, 0), -1, 1);
  const previousY = clamp(finiteOr(state.y, 0), -1, 1);
  const previousRemaining = Math.max(0, finiteOr(state.remainingHoldMs, 0));
  const previousDuration =
    state.holdDurationMs > 0 && Number.isFinite(state.holdDurationMs)
      ? state.holdDurationMs
      : holdMs;

  if (safeDx !== 0 || safeDy !== 0) {
    const target = computeStickVector(safeDx, safeDy, config, isAds);
    if (target.x !== 0 || target.y !== 0) {
      const alpha = 1 - smoothing;
      const nextX = clamp(
        previousX * (1 - alpha) + target.x * alpha,
        -1,
        1,
      );
      const nextY = clamp(
        previousY * (1 - alpha) + target.y * alpha,
        -1,
        1,
      );
      return {
        state: {
          x: nextX,
          y: nextY,
          remainingHoldMs: holdMs,
          holdDurationMs: holdMs,
        },
        output: { x: nextX, y: nextY },
      };
    }
  }

  if (
    holdMs <= 0 ||
    previousRemaining <= 0 ||
    (previousX === 0 && previousY === 0)
  ) {
    return { state: zeroState(), output: zeroOutput() };
  }

  const remainingHoldMs = Math.max(0, previousRemaining - safeDt);
  if (remainingHoldMs <= 0) {
    return { state: zeroState(), output: zeroOutput() };
  }

  const factor = clamp(
    remainingHoldMs / Math.max(previousDuration, Number.EPSILON),
    0,
    1,
  );
  return {
    state: {
      x: previousX,
      y: previousY,
      remainingHoldMs,
      holdDurationMs: previousDuration,
    },
    output: {
      x: clamp(previousX * factor, -1, 1),
      y: clamp(previousY * factor, -1, 1),
    },
  };
}
