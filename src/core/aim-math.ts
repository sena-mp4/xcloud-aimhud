import type { AimConfig, StickOutput } from './types';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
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
