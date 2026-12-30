import type { AimConfig, StickOutput } from './types';

export interface AimState {
  x: number;
  y: number;
  idleMs: number;
}

export interface AimStepResult {
  state: AimState;
  output: StickOutput;
}

const REFERENCE_DT_MS = 16.67;
const MIN_EFFECTIVE_DT_MS = 4;
const MAX_EFFECTIVE_DT_MS = 50;
const DECAY_TAIL_MS = 16;
const DEFAULT_HOLD_MS = 32;
const DEFAULT_SMOOTHING = 0;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function finiteOr(value: number, fallback: number): number {
  return Number.isFinite(value) ? value : fallback;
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
 * Pure temporal aim step with EMA smoothing, frame-rate normalization,
 * plateau hold, and a short linear tail decay.
 *
 * Input deltas are normalized to a 60 Hz (16.67 ms) reference frame using the
 * poll interval clamped to [4, 50] ms. Between mouse updates the held stick
 * vector stays at 100% for holdMs, then decays linearly over 16 ms before
 * returning to a zeroed state.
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
      const alpha = 1 - smoothing;
      const nextX = cleanStickValue(
        previousX * (1 - alpha) + target.x * alpha,
      );
      const nextY = cleanStickValue(
        previousY * (1 - alpha) + target.y * alpha,
      );
      return {
        state: { x: nextX, y: nextY, idleMs: 0 },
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

  if (idleMs <= holdMs) {
    return {
      state: { x: previousX, y: previousY, idleMs },
      output: { x: previousX, y: previousY },
    };
  }

  const factor = clamp(
    1 - (idleMs - holdMs) / DECAY_TAIL_MS,
    0,
    1,
  );
  return {
    state: { x: previousX, y: previousY, idleMs },
    output: {
      x: cleanStickValue(previousX * factor),
      y: cleanStickValue(previousY * factor),
    },
  };
}
