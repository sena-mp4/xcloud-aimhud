import { createAimState, stepAimState, type AimState } from './aim-math';
import {
  DEFAULT_WALK_SPEED,
  createDefaultProfile,
  formatBindingLabel,
  labelForKeyCode,
  normalizeModifiers,
} from './profile-store';
import {
  DEFAULT_AIM_CONFIG,
  HUD_HOST_ID,
  XBOX_BUTTONS,
  type AimConfig,
  type AimTelemetry,
  type EngineMode,
  type InputBinding,
  type InputHistoryEntry,
  type KeyBadgeMapping,
  type LiveHudState,
  type ModifierKey,
  type MoveBindings,
  type XboxButton,
} from './types';

export { formatBindingLabel };

export const XBOX_BUTTON_INDEX: Record<XboxButton, number> = {
  A: 0,
  B: 1,
  X: 2,
  Y: 3,
  LB: 4,
  RB: 5,
  LT: 6,
  RT: 7,
  View: 8,
  Menu: 9,
  LS: 10,
  RS: 11,
  DpadUp: 12,
  DpadDown: 13,
  DpadLeft: 14,
  DpadRight: 15,
};

export const VIRTUAL_GAMEPAD_ID =
  'Xbox 360 Controller (XInput STANDARD GAMEPAD)';

export const WHEEL_PULSE_MS = 70;
const MAX_HISTORY_ENTRIES = 14;

export interface PointerLockRequestOptions {
  unadjustedMovement?: boolean;
}

/**
 * Removes `unadjustedMovement` from Pointer Lock options when the compatibility
 * fix is enabled, leaving the original options untouched otherwise.
 */
export function sanitizePointerLockOptions(
  options: PointerLockRequestOptions | undefined,
  disableUnadjusted: boolean,
): PointerLockRequestOptions | undefined {
  if (!disableUnadjusted || !options) return options;
  if (!('unadjustedMovement' in options)) return options;
  const { unadjustedMovement: _removed, ...rest } = options;
  return rest;
}

export interface VirtualGamepadFrame {
  axes: [number, number, number, number];
  buttons: boolean[];
  isAds: boolean;
  dtMs: number;
}

export type AimEventSource = 'pointerrawupdate' | 'mousemove';

export interface PointerMovementEvent {
  movementX?: number;
  movementY?: number;
  getCoalescedEvents?: () => ReadonlyArray<{
    movementX?: number;
    movementY?: number;
  }>;
}

/**
 * Extracts one pointer movement delta, preferring summed coalesced events
 * when the browser provides a non-empty coalesced list.
 */
export function extractMovementDelta(event: PointerMovementEvent): {
  dx: number;
  dy: number;
} {
  let coalesced: ReadonlyArray<{
    movementX?: number;
    movementY?: number;
  }> | null = null;
  if (typeof event.getCoalescedEvents === 'function') {
    try {
      const result = event.getCoalescedEvents();
      if (Array.isArray(result)) coalesced = result;
    } catch {
      coalesced = null;
    }
  }

  if (coalesced && coalesced.length > 0) {
    let dx = 0;
    let dy = 0;
    for (const item of coalesced) {
      if (Number.isFinite(item.movementX)) dx += item.movementX as number;
      if (Number.isFinite(item.movementY)) dy += item.movementY as number;
    }
    return { dx, dy };
  }

  return {
    dx: Number.isFinite(event.movementX) ? (event.movementX as number) : 0,
    dy: Number.isFinite(event.movementY) ? (event.movementY as number) : 0,
  };
}

function detectAimEventSource(): AimEventSource {
  return typeof window !== 'undefined' &&
    Boolean(window.isSecureContext) &&
    typeof document !== 'undefined' &&
    'onpointerrawupdate' in document
    ? 'pointerrawupdate'
    : 'mousemove';
}

export const MOUSE_BUTTON_CODES: Record<number, string> = {
  0: 'MouseLeft',
  1: 'MouseMiddle',
  2: 'MouseRight',
  3: 'Mouse4',
  4: 'Mouse5',
};

export function wheelCodeFromDelta(
  deltaY: number,
): 'WheelUp' | 'WheelDown' | null {
  if (!Number.isFinite(deltaY) || deltaY === 0) return null;
  return deltaY < 0 ? 'WheelUp' : 'WheelDown';
}

const EMPTY_MOVE_BINDINGS: MoveBindings = {
  up: '',
  down: '',
  left: '',
  right: '',
};

function sanitizeBindingCode(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 64) : '';
}

function normalizeBindingCode(value: string): string {
  if (value === 'MouseBack') return 'Mouse4';
  if (value === 'MouseForward') return 'Mouse5';
  return value;
}

function normalizeMoveBindings(raw: MoveBindings | undefined): MoveBindings {
  return {
    up: sanitizeBindingCode(raw?.up),
    down: sanitizeBindingCode(raw?.down),
    left: sanitizeBindingCode(raw?.left),
    right: sanitizeBindingCode(raw?.right),
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function cleanSigned(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const clamped = clamp(value, -1, 1);
  return clamped === 0 ? 0 : clamped;
}

interface ResolvedBinding {
  button: XboxButton;
  bindingId: string;
  keyCode: string;
  label: string;
  comboText: string;
  modifiers: ModifierKey[];
  toggle: boolean;
  order: number;
}

interface HoldActivation {
  button: XboxButton;
  historyId: number;
}

interface LatchedPress {
  targets: ResolvedBinding[];
  holds: HoldActivation[];
}

function collectCandidates(
  bindings: KeyBadgeMapping[],
  adsToggle: boolean,
): ResolvedBinding[] {
  const candidates: ResolvedBinding[] = [];
  bindings.forEach((badge, badgeIndex) => {
    const primaryCode = normalizeBindingCode(
      sanitizeBindingCode(badge.keyCode),
    );
    if (primaryCode) {
      const modifiers = normalizeModifiers(badge.modifiers);
      candidates.push({
        button: badge.button,
        bindingId: `${badge.button}:primary`,
        keyCode: primaryCode,
        label: labelForKeyCode(primaryCode),
        comboText: formatBindingLabel({
          keyCode: primaryCode,
          label: badge.label,
          modifiers,
        }),
        modifiers,
        toggle: badge.toggle === true || (badge.button === 'LT' && adsToggle),
        order: badgeIndex * 20,
      });
    }

    const extras: InputBinding[] = Array.isArray(badge.extraBindings)
      ? badge.extraBindings
      : [];
    extras.forEach((extra, extraIndex) => {
      const code = normalizeBindingCode(sanitizeBindingCode(extra.keyCode));
      if (!code) return;
      const modifiers = normalizeModifiers(extra.modifiers);
      candidates.push({
        button: badge.button,
        bindingId: `${badge.button}:extra:${extraIndex}`,
        keyCode: code,
        label: labelForKeyCode(code),
        comboText: formatBindingLabel({
          keyCode: code,
          label: extra.label,
          modifiers,
        }),
        modifiers,
        toggle:
          extra.toggle === true || (badge.button === 'LT' && adsToggle),
        order: badgeIndex * 20 + 1 + extraIndex,
      });
    });
  });
  return candidates;
}

function bindingsSignature(bindings: KeyBadgeMapping[]): string {
  const parts: string[] = [];
  bindings.forEach((badge, badgeIndex) => {
    const primaryCode = normalizeBindingCode(
      sanitizeBindingCode(badge.keyCode),
    );
    if (primaryCode) {
      const modifiers = normalizeModifiers(badge.modifiers);
      parts.push(
        `${badgeIndex}:${badge.button}:primary:${primaryCode}:${modifiers.join(',')}:${badge.toggle === true ? 1 : 0}:${formatBindingLabel({ keyCode: primaryCode, label: badge.label, modifiers })}`,
      );
    }
    const extras: InputBinding[] = Array.isArray(badge.extraBindings)
      ? badge.extraBindings
      : [];
    extras.forEach((extra, extraIndex) => {
      const code = normalizeBindingCode(sanitizeBindingCode(extra.keyCode));
      if (!code) return;
      const modifiers = normalizeModifiers(extra.modifiers);
      parts.push(
        `${badgeIndex}:${badge.button}:extra:${extraIndex}:${code}:${modifiers.join(',')}:${extra.toggle === true ? 1 : 0}:${formatBindingLabel({ keyCode: code, label: extra.label, modifiers })}`,
      );
    });
  });
  return parts.join('|');
}

/**
 * Pure, DOM-free virtual Xbox controller state.
 *
 * Configured movement bindings drive the left stick (empty codes never match),
 * bound keys/mouse buttons/wheel pulses drive buttons[0..15], and accumulated
 * mouse deltas are converted to stick axes through stepAimState using the real
 * elapsed time between frame reads. Modifier chords resolve by specificity
 * (more modifiers first) and latch to the main key until it is released.
 */
export class VirtualGamepadState {
  readonly buttons: boolean[] = new Array<boolean>(17).fill(false);

  private mouseDx = 0;
  private mouseDy = 0;
  private config: AimConfig;
  private bindings: KeyBadgeMapping[];
  private bindingSig = '';
  private candidates: ResolvedBinding[] = [];
  private readonly candidateById = new Map<string, ResolvedBinding>();
  private moveBindings: MoveBindings = { ...EMPTY_MOVE_BINDINGS };
  private walkKeyCode = '';
  private walkSpeed = DEFAULT_WALK_SPEED;
  private aimState: AimState = createAimState();
  private lastReadMs: number | null = null;
  private lastStickXValue = 0;
  private lastStickYValue = 0;
  private lastDtMsValue = 0;
  private lastAdsActiveValue = false;
  private readonly stickPeakSamples: Array<{ time: number; value: number }> =
    [];

  private readonly heldModifiers = new Set<ModifierKey>();
  private readonly pressedCodes = new Map<string, LatchedPress>();
  private readonly toggleStates = new Map<string, boolean>();
  private readonly toggleHistoryIds = new Map<string, number>();
  private readonly pulseTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private history: InputHistoryEntry[] = [];
  private historyNextId = 1;

  constructor(
    config: AimConfig = DEFAULT_AIM_CONFIG,
    bindings: KeyBadgeMapping[] = createDefaultProfile().badges,
    moveBindings: MoveBindings = EMPTY_MOVE_BINDINGS,
  ) {
    this.config = config;
    this.bindings = bindings;
    this.moveBindings = normalizeMoveBindings(moveBindings);
    this.bindingSig = bindingsSignature(bindings);
    this.rebuildCandidates();
    this.recomputeButtons();
  }

  setConfig(config: AimConfig): void {
    const previousAdsToggle = this.config.adsToggle === true;
    this.config = config;
    if (previousAdsToggle !== (config.adsToggle === true)) {
      this.clearToggles();
      this.rebuildCandidates();
      this.relatchPresses(nowMs());
    }
  }

  setBindings(bindings: KeyBadgeMapping[]): void {
    const signature = bindingsSignature(bindings);
    if (signature === this.bindingSig) {
      this.bindings = bindings;
      return;
    }
    this.bindings = bindings;
    this.bindingSig = signature;
    this.rebuildCandidates();
    this.relatchPresses(nowMs());
  }

  setMoveBindings(moveBindings: MoveBindings): void {
    this.moveBindings = normalizeMoveBindings(moveBindings);
  }

  setWalkConfig(walkKeyCode?: string, walkSpeed?: number): void {
    this.walkKeyCode = normalizeBindingCode(
      sanitizeBindingCode(walkKeyCode),
    );
    const speed = Number.isFinite(walkSpeed)
      ? (walkSpeed as number)
      : DEFAULT_WALK_SPEED;
    this.walkSpeed = clamp(speed, 0.2, 0.85);
  }

  setModifier(modifier: ModifierKey, pressed: boolean): void {
    if (pressed) {
      this.heldModifiers.add(modifier);
    } else {
      this.heldModifiers.delete(modifier);
    }
  }

  clearModifiers(): void {
    this.heldModifiers.clear();
  }

  setKeyState(code: string, pressed: boolean, now: number = nowMs()): void {
    const normalized = sanitizeBindingCode(code);
    if (!normalized) return;
    if (pressed) {
      this.pressCode(normalized, now);
    } else {
      this.releaseCode(normalized, now);
    }
  }

  setMouseButton(
    button: number,
    pressed: boolean,
    now: number = nowMs(),
  ): void {
    const code = MOUSE_BUTTON_CODES[button];
    if (!code) return;
    this.setKeyState(code, pressed, now);
  }

  /**
   * Presses a virtual code (for example WheelUp/WheelDown) and releases it
   * automatically after durationMs.
   */
  pulseKey(
    code: string,
    durationMs: number = WHEEL_PULSE_MS,
    now: number = nowMs(),
  ): void {
    const normalized = normalizeBindingCode(sanitizeBindingCode(code));
    if (!normalized) return;
    const existing = this.pulseTimers.get(normalized);
    if (existing !== undefined) {
      clearTimeout(existing);
      this.pulseTimers.delete(normalized);
    }
    if (!this.pressedCodes.has(normalized)) {
      this.pressCode(normalized, now);
    }
    const timer = setTimeout(
      () => {
        this.pulseTimers.delete(normalized);
        this.releaseCode(normalized, nowMs());
      },
      Math.max(1, Number.isFinite(durationMs) ? durationMs : WHEEL_PULSE_MS),
    );
    this.pulseTimers.set(normalized, timer);
  }

  addMouseDelta(dx: number, dy: number): void {
    if (Number.isFinite(dx)) this.mouseDx += dx;
    if (Number.isFinite(dy)) this.mouseDy += dy;
  }

  clearMouseDelta(): void {
    this.mouseDx = 0;
    this.mouseDy = 0;
    this.aimState = createAimState();
    this.lastReadMs = null;
    this.lastStickXValue = 0;
    this.lastStickYValue = 0;
    this.lastDtMsValue = 0;
    this.lastAdsActiveValue = false;
    this.stickPeakSamples.length = 0;
    this.clearToggles();
    this.recomputeButtons();
  }

  dispose(): void {
    this.clearAllPulseTimers();
    this.reset();
  }

  reset(): void {
    this.clearAllPulseTimers();
    this.closeAllActiveHistory(nowMs());
    this.pressedCodes.clear();
    this.toggleStates.clear();
    this.toggleHistoryIds.clear();
    this.heldModifiers.clear();
    this.mouseDx = 0;
    this.mouseDy = 0;
    this.aimState = createAimState();
    this.lastReadMs = null;
    this.lastStickXValue = 0;
    this.lastStickYValue = 0;
    this.lastDtMsValue = 0;
    this.lastAdsActiveValue = false;
    this.stickPeakSamples.length = 0;
    this.buttons.fill(false);
  }

  get isAds(): boolean {
    return this.buttons[XBOX_BUTTON_INDEX.LT] === true;
  }

  get lastStickX(): number {
    return this.lastStickXValue;
  }

  get lastStickY(): number {
    return this.lastStickYValue;
  }

  get lastDtMs(): number {
    return this.lastDtMsValue;
  }

  get lastAdsActive(): boolean {
    return this.lastAdsActiveValue;
  }

  getPressedKeys(): string[] {
    return Array.from(this.pressedCodes.keys()).sort();
  }

  getPressedButtons(): XboxButton[] {
    return XBOX_BUTTONS.filter(
      (button) => this.buttons[XBOX_BUTTON_INDEX[button]] === true,
    );
  }

  isCodeBound(code: string): boolean {
    const normalized = normalizeBindingCode(sanitizeBindingCode(code));
    if (!normalized) return false;
    if (this.resolveTargets(normalized).length > 0) return true;
    return [
      this.moveBindings.up,
      this.moveBindings.down,
      this.moveBindings.left,
      this.moveBindings.right,
      this.walkKeyCode,
    ].some((moveCode) => moveCode !== '' && moveCode === normalized);
  }

  getLiveHudState(): LiveHudState {
    const axes = this.computeAxes();
    return {
      pressedButtons: this.getPressedButtons(),
      leftStick: { x: axes.leftX, y: axes.leftY },
      rightStick: { x: axes.rightX, y: axes.rightY },
      triggers: {
        lt: this.buttons[XBOX_BUTTON_INDEX.LT] ? 1 : 0,
        rt: this.buttons[XBOX_BUTTON_INDEX.RT] ? 1 : 0,
      },
      inputHistory: this.history.map((entry) => ({ ...entry })),
    };
  }

  getPeakStick(now: number = nowMs()): number {
    const timestamp = Number.isFinite(now) ? now : nowMs();
    this.prunePeakSamples(timestamp);
    let peak = 0;
    for (const sample of this.stickPeakSamples) {
      if (sample.value > peak) peak = sample.value;
    }
    return Math.min(1, Math.max(0, peak));
  }

  readFrame(nowMsValue: number = nowMs()): VirtualGamepadFrame {
    const now = Number.isFinite(nowMsValue) ? nowMsValue : 0;
    const dtMs =
      this.lastReadMs === null ? 0 : Math.max(0, now - this.lastReadMs);
    this.lastReadMs = now;

    const isAds = this.isAds;
    const step = stepAimState(
      this.aimState,
      this.mouseDx,
      this.mouseDy,
      dtMs,
      this.config,
      isAds,
    );
    this.aimState = step.state;
    this.mouseDx = 0;
    this.mouseDy = 0;
    const stick = step.output;
    this.lastStickXValue = stick.x;
    this.lastStickYValue = stick.y;
    this.lastDtMsValue = dtMs;
    this.lastAdsActiveValue = isAds;
    this.stickPeakSamples.push({
      time: now,
      value: Math.min(1, Math.hypot(stick.x, stick.y)),
    });
    this.prunePeakSamples(now);

    const axes = this.computeAxes();
    return {
      axes: [axes.leftX, axes.leftY, axes.rightX, axes.rightY],
      buttons: [...this.buttons],
      isAds,
      dtMs,
    };
  }

  private computeAxes(): {
    leftX: number;
    leftY: number;
    rightX: number;
    rightY: number;
  } {
    const pressed = (code: string): boolean => {
      if (!code) return false;
      return this.pressedCodes.has(normalizeBindingCode(code));
    };
    const right = pressed(this.moveBindings.right) ? 1 : 0;
    const left = pressed(this.moveBindings.left) ? 1 : 0;
    const down = pressed(this.moveBindings.down) ? 1 : 0;
    const up = pressed(this.moveBindings.up) ? 1 : 0;
    let axisX = right - left;
    let axisY = down - up;
    const leftMagnitude = Math.hypot(axisX, axisY);
    if (leftMagnitude > 1) {
      axisX /= leftMagnitude;
      axisY /= leftMagnitude;
    }
    const walking =
      this.walkKeyCode !== '' && this.pressedCodes.has(this.walkKeyCode);
    if (walking) {
      axisX *= this.walkSpeed;
      axisY *= this.walkSpeed;
    }

    const stickX = this.lastStickXValue;
    const stickY = this.lastStickYValue;
    if (this.config.mouseTargetStick === 'left') {
      return {
        leftX: cleanSigned(axisX + stickX),
        leftY: cleanSigned(axisY + stickY),
        rightX: 0,
        rightY: 0,
      };
    }
    return {
      leftX: cleanSigned(axisX),
      leftY: cleanSigned(axisY),
      rightX: cleanSigned(stickX),
      rightY: cleanSigned(stickY),
    };
  }

  private rebuildCandidates(): void {
    this.candidates = collectCandidates(
      this.bindings,
      this.config.adsToggle === true,
    );
    this.candidateById.clear();
    for (const candidate of this.candidates) {
      this.candidateById.set(candidate.bindingId, candidate);
    }
  }

  private resolveTargets(code: string): ResolvedBinding[] {
    const matches = this.candidates.filter(
      (candidate) =>
        candidate.keyCode === code &&
        candidate.modifiers.every((modifier) =>
          this.heldModifiers.has(modifier),
        ),
    );
    if (matches.length === 0) return [];
    let maxModifiers = 0;
    for (const match of matches) {
      if (match.modifiers.length > maxModifiers) {
        maxModifiers = match.modifiers.length;
      }
    }
    return matches
      .filter((match) => match.modifiers.length === maxModifiers)
      .sort((left, right) => left.order - right.order);
  }

  private pressCode(code: string, now: number): void {
    if (this.pressedCodes.has(code)) return;
    const targets = this.resolveTargets(code);
    const latch: LatchedPress = { targets, holds: [] };
    this.pressedCodes.set(code, latch);
    for (const target of targets) {
      if (target.toggle) {
        this.toggleBinding(target, now);
      } else {
        const historyId = this.recordHistory(target, now);
        latch.holds.push({ button: target.button, historyId });
      }
    }
    this.recomputeButtons();
  }

  private releaseCode(code: string, now: number): void {
    const latch = this.pressedCodes.get(code);
    if (!latch) return;
    this.pressedCodes.delete(code);
    for (const hold of latch.holds) {
      this.closeHistoryEntry(hold.historyId, now);
    }
    this.recomputeButtons();
  }

  private toggleBinding(target: ResolvedBinding, now: number): void {
    const isOn = this.toggleStates.get(target.bindingId) === true;
    if (isOn) {
      this.toggleStates.delete(target.bindingId);
      const historyId = this.toggleHistoryIds.get(target.bindingId);
      if (historyId !== undefined) {
        this.closeHistoryEntry(historyId, now);
        this.toggleHistoryIds.delete(target.bindingId);
      }
      return;
    }
    this.toggleStates.set(target.bindingId, true);
    const historyId = this.recordHistory(target, now);
    this.toggleHistoryIds.set(target.bindingId, historyId);
  }

  private clearToggles(now: number = nowMs()): void {
    for (const historyId of this.toggleHistoryIds.values()) {
      this.closeHistoryEntry(historyId, now);
    }
    this.toggleHistoryIds.clear();
    this.toggleStates.clear();
  }

  private relatchPresses(now: number): void {
    const codes = Array.from(this.pressedCodes.keys());
    for (const code of codes) {
      const latch = this.pressedCodes.get(code);
      if (!latch) continue;
      for (const hold of latch.holds) {
        this.closeHistoryEntry(hold.historyId, now);
      }
    }
    for (const bindingId of Array.from(this.toggleStates.keys())) {
      if (!this.candidateById.has(bindingId)) {
        const historyId = this.toggleHistoryIds.get(bindingId);
        if (historyId !== undefined) {
          this.closeHistoryEntry(historyId, now);
          this.toggleHistoryIds.delete(bindingId);
        }
        this.toggleStates.delete(bindingId);
      }
    }
    for (const code of codes) {
      const targets = this.resolveTargets(code);
      const latch: LatchedPress = { targets, holds: [] };
      for (const target of targets) {
        if (!target.toggle) {
          const historyId = this.recordHistory(target, now);
          latch.holds.push({ button: target.button, historyId });
        }
      }
      this.pressedCodes.set(code, latch);
    }
    this.recomputeButtons();
  }

  private recomputeButtons(): void {
    const activeButtons = new Set<XboxButton>();
    for (const [bindingId, isOn] of this.toggleStates) {
      if (!isOn) continue;
      const candidate = this.candidateById.get(bindingId);
      if (candidate) activeButtons.add(candidate.button);
    }
    for (const latch of this.pressedCodes.values()) {
      for (const target of latch.targets) {
        if (!target.toggle) activeButtons.add(target.button);
      }
    }
    for (const button of XBOX_BUTTONS) {
      this.buttons[XBOX_BUTTON_INDEX[button]] = activeButtons.has(button);
    }
    this.buttons[16] = false;
  }

  private recordHistory(target: ResolvedBinding, now: number): number {
    const id = this.historyNextId;
    this.historyNextId += 1;
    const entry: InputHistoryEntry = {
      id,
      button: target.button,
      label: target.label,
      comboText: target.comboText,
      startedAt: now,
      endedAt: null,
      active: true,
    };
    this.history.push(entry);
    while (this.history.length > MAX_HISTORY_ENTRIES) {
      this.history.shift();
    }
    return id;
  }

  private closeHistoryEntry(historyId: number, now: number): void {
    const entry = this.history.find((item) => item.id === historyId);
    if (!entry || !entry.active) return;
    entry.active = false;
    entry.endedAt = now;
  }

  private closeAllActiveHistory(now: number): void {
    for (const entry of this.history) {
      if (entry.active) {
        entry.active = false;
        entry.endedAt = now;
      }
    }
  }

  private clearAllPulseTimers(): void {
    for (const timer of this.pulseTimers.values()) {
      clearTimeout(timer);
    }
    this.pulseTimers.clear();
  }

  private prunePeakSamples(now: number): void {
    while (
      this.stickPeakSamples.length > 0 &&
      now - this.stickPeakSamples[0].time > 1000
    ) {
      this.stickPeakSamples.shift();
    }
    if (this.stickPeakSamples.length > 512) {
      this.stickPeakSamples.splice(
        0,
        this.stickPeakSamples.length - 512,
      );
    }
  }
}

export interface GamepadBridgeCallbacks {
  getMode: () => EngineMode;
  getAimConfig: () => AimConfig;
  getBindings?: () => KeyBadgeMapping[];
  getMoveBindings?: () => MoveBindings | undefined;
  getWalkKeyCode?: () => string | undefined;
  getWalkSpeed?: () => number | undefined;
  onActiveKeysChange?: (keys: string[]) => void;
  onActiveButtonsChange?: (buttons: XboxButton[]) => void;
  onPointerLockChange?: (locked: boolean) => void;
}

export interface GamepadBridge {
  syncMode(): void;
  refresh(): void;
  resetInput(): void;
  requestPointerLock(): Promise<boolean>;
  exitPointerLock(): void;
  togglePointerLock(): Promise<boolean>;
  isPointerLocked(): boolean;
  getState(): VirtualGamepadState;
  getTelemetry(): AimTelemetry;
  getLiveHudState(): LiveHudState;
  destroy(): void;
}

interface BridgeRegistration {
  mode: EngineMode;
  getDisableUnadjustedMovement(): boolean;
  markUnadjustedBlocked(): void;
  buildGamepadList(real: (Gamepad | null)[]): (Gamepad | null)[];
}

const activeBridges = new Set<BridgeRegistration>();

function getLatestBridge(): BridgeRegistration | null {
  let latest: BridgeRegistration | null = null;
  for (const bridge of activeBridges) latest = bridge;
  return latest;
}

function getLatestAimBridge(): BridgeRegistration | null {
  let latest: BridgeRegistration | null = null;
  for (const bridge of activeBridges) {
    if (bridge.mode === 'aim-engine') latest = bridge;
  }
  return latest;
}

type RequestPointerLockFn = (
  this: Element,
  options?: PointerLockRequestOptions,
) => Promise<void> | void;

let pointerLockPatched = false;
let pointerLockOriginal: RequestPointerLockFn | null = null;
let savedPointerLockDescriptor: PropertyDescriptor | null = null;

function patchedRequestPointerLock(
  this: Element,
  options?: PointerLockRequestOptions,
): Promise<void> | void {
  if (!pointerLockOriginal) return undefined;
  const bridge = getLatestBridge();
  const disable = bridge ? bridge.getDisableUnadjustedMovement() : false;
  const hadUnadjusted =
    options !== undefined &&
    Object.prototype.hasOwnProperty.call(options, 'unadjustedMovement');
  const sanitized = sanitizePointerLockOptions(options, disable);
  if (bridge && disable && hadUnadjusted) {
    bridge.markUnadjustedBlocked();
  }
  return pointerLockOriginal.call(this, sanitized);
}

function installPointerLockPatch(): void {
  if (pointerLockPatched) return;
  if (typeof Element === 'undefined' || !Element.prototype) return;
  const proto = Element.prototype as unknown as {
    requestPointerLock?: RequestPointerLockFn;
  };
  const original = proto.requestPointerLock;
  if (typeof original !== 'function') return;

  pointerLockOriginal = original;
  try {
    const descriptor = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'requestPointerLock',
    );
    Object.defineProperty(Element.prototype, 'requestPointerLock', {
      configurable: true,
      enumerable: descriptor?.enumerable ?? false,
      writable: true,
      value: patchedRequestPointerLock,
    });
    savedPointerLockDescriptor = descriptor ?? null;
    pointerLockPatched = true;
  } catch {
    try {
      proto.requestPointerLock = patchedRequestPointerLock;
      savedPointerLockDescriptor = null;
      pointerLockPatched = true;
    } catch {
      pointerLockOriginal = null;
    }
  }
}

function uninstallPointerLockPatch(): void {
  if (!pointerLockPatched) return;
  try {
    if (savedPointerLockDescriptor) {
      Object.defineProperty(
        Element.prototype,
        'requestPointerLock',
        savedPointerLockDescriptor,
      );
    } else if (typeof Element !== 'undefined' && Element.prototype) {
      delete (Element.prototype as unknown as Record<string, unknown>)
        .requestPointerLock;
    }
  } catch {
    // Best-effort restoration only.
  }
  pointerLockPatched = false;
  pointerLockOriginal = null;
  savedPointerLockDescriptor = null;
}

type GetGamepadsFn = (this: Navigator) => (Gamepad | null)[];

let getGamepadsPatched = false;
let getGamepadsOwner: object | null = null;
let getGamepadsOriginal: GetGamepadsFn | null = null;
let savedGetGamepadsDescriptor: PropertyDescriptor | null = null;

function patchedGetGamepads(this: Navigator): (Gamepad | null)[] {
  const real = getGamepadsOriginal ? getGamepadsOriginal.apply(this) : [];
  const bridge = getLatestAimBridge();
  if (!bridge) return real ?? [];
  return bridge.buildGamepadList(real ?? []);
}

function installGetGamepadsPatch(): void {
  if (getGamepadsPatched) return;
  const owner: object | null =
    typeof Navigator !== 'undefined' && Navigator.prototype
      ? Navigator.prototype
      : typeof navigator !== 'undefined'
        ? (navigator as unknown as object)
        : null;
  if (!owner) return;

  const descriptor = Object.getOwnPropertyDescriptor(owner, 'getGamepads');
  const candidate =
    descriptor && typeof descriptor.value === 'function'
      ? (descriptor.value as GetGamepadsFn)
      : typeof navigator !== 'undefined' &&
          typeof navigator.getGamepads === 'function'
        ? (navigator.getGamepads as GetGamepadsFn).bind(navigator)
        : null;
  const fallback: GetGamepadsFn = () => [];

  getGamepadsOriginal = candidate ?? fallback;
  try {
    Object.defineProperty(owner, 'getGamepads', {
      configurable: true,
      enumerable: descriptor?.enumerable ?? false,
      writable: true,
      value: patchedGetGamepads,
    });
    getGamepadsOwner = owner;
    savedGetGamepadsDescriptor = descriptor ?? null;
    getGamepadsPatched = true;
  } catch {
    try {
      (owner as { getGamepads?: GetGamepadsFn }).getGamepads =
        patchedGetGamepads;
      getGamepadsOwner = owner;
      savedGetGamepadsDescriptor = null;
      getGamepadsPatched = true;
    } catch {
      getGamepadsOriginal = null;
    }
  }
}

function uninstallGetGamepadsPatch(): void {
  if (!getGamepadsPatched) return;
  try {
    if (getGamepadsOwner) {
      if (savedGetGamepadsDescriptor) {
        Object.defineProperty(
          getGamepadsOwner,
          'getGamepads',
          savedGetGamepadsDescriptor,
        );
      } else {
        delete (getGamepadsOwner as Record<string, unknown>).getGamepads;
      }
    }
  } catch {
    // Best-effort restoration only.
  }
  getGamepadsPatched = false;
  getGamepadsOwner = null;
  getGamepadsOriginal = null;
  savedGetGamepadsDescriptor = null;
}

function refreshGetGamepadsPatch(): void {
  let hasAimBridge = false;
  for (const bridge of activeBridges) {
    if (bridge.mode === 'aim-engine') {
      hasAimBridge = true;
      break;
    }
  }
  if (hasAimBridge) {
    installGetGamepadsPatch();
  } else {
    uninstallGetGamepadsPatch();
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (typeof Element === 'undefined' || !(target instanceof Element)) {
    return false;
  }
  const element = target as HTMLElement;
  if (element.isContentEditable) return true;
  const tag = element.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'INPUT') {
    const type = (element as HTMLInputElement).type.toLowerCase();
    return ![
      'button',
      'checkbox',
      'radio',
      'range',
      'submit',
      'reset',
      'color',
      'file',
      'image',
    ].includes(type);
  }
  return false;
}

function isHudEvent(event: Event): boolean {
  if (typeof event.composedPath !== 'function') return false;
  return event.composedPath().some(
    (node) =>
      typeof Element !== 'undefined' &&
      node instanceof Element &&
      node.id === HUD_HOST_ID,
  );
}

function nowMs(): number {
  return typeof performance !== 'undefined' &&
    typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

function modifierForCode(code: string): ModifierKey | null {
  if (code === 'ControlLeft' || code === 'ControlRight') return 'ctrl';
  if (code === 'AltLeft' || code === 'AltRight') return 'alt';
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'shift';
  return null;
}

export function createGamepadBridge(
  callbacks: GamepadBridgeCallbacks,
): GamepadBridge {
  const eventSource: AimEventSource = detectAimEventSource();
  const defaultBindings = createDefaultProfile().badges;
  const getBindings = (): KeyBadgeMapping[] =>
    callbacks.getBindings?.() ?? defaultBindings;
  const getMoveBindings = (): MoveBindings =>
    normalizeMoveBindings(callbacks.getMoveBindings?.());
  const state = new VirtualGamepadState(
    callbacks.getAimConfig(),
    getBindings(),
    getMoveBindings(),
  );
  let lastKeysSignature: string | null = null;
  let lastButtonsSignature: string | null = null;
  let registeredMode: EngineMode | null = null;
  let destroyed = false;
  let pointerLocked = false;
  let lockError: string | null = null;
  let rawDx = 0;
  let rawDy = 0;
  let unadjustedBlocked = false;
  const mouseEventTimes: number[] = [];
  const pulseEmitTimers = new Set<number>();

  const virtualAxes: [number, number, number, number] = [0, 0, 0, 0];
  const virtualButtons = Array.from({ length: 17 }, () => ({
    pressed: false,
    touched: false,
    value: 0,
  }));
  const virtualGamepad = {
    id: VIRTUAL_GAMEPAD_ID,
    index: 0,
    connected: true,
    mapping: 'standard',
    timestamp: 0,
    axes: virtualAxes,
    buttons: virtualButtons,
  };
  const virtualGamepadValue = virtualGamepad as unknown as Gamepad;

  function dispatchGamepadEvent(
    type: 'gamepadconnected' | 'gamepaddisconnected',
  ): void {
    if (typeof window === 'undefined') return;
    try {
      const event = new Event(type);
      Object.defineProperty(event, 'gamepad', {
        configurable: true,
        enumerable: true,
        value: virtualGamepadValue,
      });
      window.dispatchEvent(event);
    } catch {
      // Synthetic Gamepad events are best-effort.
    }
  }

  function emitHighlights(force = false): void {
    if (destroyed && !force) return;

    const keys = state.getPressedKeys();
    const keySignature = keys.join('|');
    if (force || keySignature !== lastKeysSignature) {
      lastKeysSignature = keySignature;
      callbacks.onActiveKeysChange?.(keys);
    }

    const buttons = state.getPressedButtons();
    const buttonSignature = buttons.join('|');
    if (force || buttonSignature !== lastButtonsSignature) {
      lastButtonsSignature = buttonSignature;
      callbacks.onActiveButtonsChange?.(buttons);
    }
  }

  function syncStateFromCallbacks(): void {
    state.setConfig(callbacks.getAimConfig());
    state.setBindings(getBindings());
    state.setMoveBindings(getMoveBindings());
    state.setWalkConfig(
      callbacks.getWalkKeyCode?.(),
      callbacks.getWalkSpeed?.(),
    );
  }

  function recordMouseEvent(timestamp: number): void {
    mouseEventTimes.push(timestamp);
    while (
      mouseEventTimes.length > 0 &&
      timestamp - mouseEventTimes[0] > 1000
    ) {
      mouseEventTimes.shift();
    }
    if (mouseEventTimes.length > 512) {
      mouseEventTimes.splice(0, mouseEventTimes.length - 512);
    }
  }

  function countMouseEventsPerSec(): number {
    const timestamp = nowMs();
    while (
      mouseEventTimes.length > 0 &&
      timestamp - mouseEventTimes[0] > 1000
    ) {
      mouseEventTimes.shift();
    }
    return mouseEventTimes.length;
  }

  function updateGamepadFrame(): Gamepad {
    syncStateFromCallbacks();
    const frame = state.readFrame();
    virtualAxes[0] = frame.axes[0];
    virtualAxes[1] = frame.axes[1];
    virtualAxes[2] = frame.axes[2];
    virtualAxes[3] = frame.axes[3];
    for (let index = 0; index < virtualButtons.length; index += 1) {
      const pressed = frame.buttons[index] === true;
      const button = virtualButtons[index];
      button.pressed = pressed;
      button.touched = pressed;
      button.value = pressed ? 1 : 0;
    }
    virtualGamepad.timestamp = nowMs();
    return virtualGamepadValue;
  }

  function buildGamepadList(real: (Gamepad | null)[]): (Gamepad | null)[] {
    const virtual = updateGamepadFrame();
    const realPads = real.filter(
      (pad): pad is Gamepad => pad !== null && pad !== undefined,
    );
    return [virtual, ...realPads];
  }

  function isPointerLocked(): boolean {
    return (
      typeof document !== 'undefined' && document.pointerLockElement !== null
    );
  }

  function exitPointerLock(): void {
    if (typeof document === 'undefined') return;
    if (typeof document.exitPointerLock !== 'function') return;
    if (!document.pointerLockElement) return;
    try {
      document.exitPointerLock();
    } catch {
      // Ignore exit failures.
    }
  }

  function requestPointerLock(): Promise<boolean> {
    if (callbacks.getMode() !== 'aim-engine' || typeof document === 'undefined') {
      return Promise.resolve(false);
    }
    const target = (document.querySelector('video') ??
      document.querySelector('canvas') ??
      document.documentElement) as HTMLElement | null;
    if (!target || typeof target.requestPointerLock !== 'function') {
      return Promise.resolve(false);
    }
    try {
      const result = target.requestPointerLock() as unknown;
      if (
        result &&
        typeof (result as PromiseLike<void>).then === 'function'
      ) {
        return Promise.resolve(result as PromiseLike<void>).then(
          () => {
            pointerLocked = isPointerLocked();
            lockError = null;
            return true;
          },
          () => {
            pointerLocked = false;
            lockError =
              'Pointer Lock request was rejected by the browser. Click the game view and press F7 to try again.';
            return false;
          },
        );
      }
      return Promise.resolve(true);
    } catch {
      pointerLocked = false;
      lockError =
        'Pointer Lock request failed. Click the game view to focus it, then press F7 to try again.';
      return Promise.resolve(false);
    }
  }

  function togglePointerLock(): Promise<boolean> {
    if (isPointerLocked()) {
      exitPointerLock();
      return Promise.resolve(false);
    }
    return requestPointerLock();
  }

  function syncModifiersFromKeyDown(event: KeyboardEvent): void {
    state.setModifier('ctrl', event.ctrlKey === true);
    state.setModifier('alt', event.altKey === true);
    state.setModifier('shift', event.shiftKey === true);
    const modifier = modifierForCode(event.code);
    if (modifier) state.setModifier(modifier, true);
  }

  function syncModifiersFromMouseLike(event: MouseEvent | WheelEvent): void {
    if (typeof event.ctrlKey === 'boolean') {
      state.setModifier('ctrl', event.ctrlKey);
    }
    if (typeof event.altKey === 'boolean') {
      state.setModifier('alt', event.altKey);
    }
    if (typeof event.shiftKey === 'boolean') {
      state.setModifier('shift', event.shiftKey);
    }
  }

  function onKeyDown(event: KeyboardEvent): void {
    if (isHudEvent(event) || isEditableTarget(event.target)) return;
    if (event.repeat) return;
    const code = event.code;
    if (!code) return;
    syncModifiersFromKeyDown(event);
    syncStateFromCallbacks();
    const mode = callbacks.getMode();
    if (
      mode === 'aim-engine' &&
      code !== 'Escape' &&
      state.isCodeBound(code)
    ) {
      event.preventDefault();
    }
    state.setKeyState(code, true);
    emitHighlights();
  }

  function onKeyUp(event: KeyboardEvent): void {
    const code = event.code;
    if (!code) return;
    const modifier = modifierForCode(code);
    if (modifier) state.setModifier(modifier, false);
    state.setKeyState(code, false);
    emitHighlights();
  }

  function onMouseDown(event: MouseEvent): void {
    if (isHudEvent(event) || isEditableTarget(event.target)) return;
    const code = MOUSE_BUTTON_CODES[event.button];
    if (!code) return;
    syncModifiersFromMouseLike(event);
    syncStateFromCallbacks();
    state.setMouseButton(event.button, true);
    emitHighlights();
  }

  function onMouseUp(event: MouseEvent): void {
    const code = MOUSE_BUTTON_CODES[event.button];
    if (!code) return;
    state.setMouseButton(event.button, false);
    emitHighlights();
  }

  function onWheel(event: WheelEvent): void {
    if (isHudEvent(event) || isEditableTarget(event.target)) return;
    const code = wheelCodeFromDelta(event.deltaY);
    if (!code) return;
    syncModifiersFromMouseLike(event);
    syncStateFromCallbacks();
    if (!state.isCodeBound(code)) return;
    const mode = callbacks.getMode();
    if (mode === 'aim-engine' || isPointerLocked()) {
      event.preventDefault();
    }
    state.pulseKey(code, WHEEL_PULSE_MS);
    emitHighlights();
    if (typeof window !== 'undefined') {
      const timer = window.setTimeout(() => {
        pulseEmitTimers.delete(timer);
        if (!destroyed) emitHighlights();
      }, WHEEL_PULSE_MS + 10);
      pulseEmitTimers.add(timer);
    }
  }

  function onPointerMove(event: Event): void {
    if (callbacks.getMode() !== 'aim-engine') return;
    if (!isPointerLocked() || isHudEvent(event)) return;
    const delta = extractMovementDelta(event as unknown as PointerMovementEvent);
    rawDx = delta.dx;
    rawDy = delta.dy;
    recordMouseEvent(nowMs());
    state.addMouseDelta(delta.dx, delta.dy);
  }

  function onContextMenu(event: MouseEvent): void {
    if (callbacks.getMode() !== 'aim-engine') return;
    if (isHudEvent(event)) return;
    event.preventDefault();
  }

  function onDocumentClick(event: MouseEvent): void {
    if (callbacks.getMode() !== 'aim-engine') return;
    if (event.button !== 0 || isHudEvent(event) || isEditableTarget(event.target)) {
      return;
    }
    if (isPointerLocked()) return;
    void requestPointerLock();
  }

  function onPointerLockChange(): void {
    pointerLocked = isPointerLocked();
    if (pointerLocked) {
      lockError = null;
    } else {
      state.clearMouseDelta();
      emitHighlights();
    }
    callbacks.onPointerLockChange?.(pointerLocked);
  }

  function onPointerLockError(): void {
    pointerLocked = false;
    lockError =
      'Pointer Lock request failed. Click the game view to focus it, then press F7 to try again.';
    state.clearMouseDelta();
    emitHighlights();
    callbacks.onPointerLockChange?.(false);
  }

  function getTelemetry(): AimTelemetry {
    return {
      mode: callbacks.getMode(),
      pointerLocked,
      lockError,
      mouseEventsPerSec: countMouseEventsPerSec(),
      rawDx,
      rawDy,
      stickX: state.lastStickX,
      stickY: state.lastStickY,
      gamepadInjected: registeredMode === 'aim-engine',
      unadjustedBlocked,
      adsActive: state.lastAdsActive,
      eventSource,
      peakStick: state.getPeakStick(),
      lastDtMs: state.lastDtMs,
    };
  }

  const registration: BridgeRegistration = {
    mode: callbacks.getMode(),
    getDisableUnadjustedMovement: () =>
      callbacks.getAimConfig().disableUnadjustedMovement,
    markUnadjustedBlocked: () => {
      unadjustedBlocked = true;
    },
    buildGamepadList,
  };

  function syncMode(): void {
    if (destroyed) return;
    const mode = callbacks.getMode();
    if (mode === registeredMode) return;
    const previous = registeredMode;
    registeredMode = mode;
    registration.mode = mode;
    refreshGetGamepadsPatch();

    syncStateFromCallbacks();
    mouseEventTimes.length = 0;
    rawDx = 0;
    rawDy = 0;
    state.reset();

    if (mode === 'aim-engine') {
      pointerLocked = isPointerLocked();
      dispatchGamepadEvent('gamepadconnected');
    } else {
      if (previous === 'aim-engine') {
        exitPointerLock();
        dispatchGamepadEvent('gamepaddisconnected');
      }
      pointerLocked = false;
      lockError = null;
    }
    emitHighlights(true);
  }

  function refresh(): void {
    if (destroyed) return;
    syncStateFromCallbacks();
    emitHighlights(true);
  }

  function resetInput(): void {
    if (destroyed) return;
    state.reset();
    mouseEventTimes.length = 0;
    rawDx = 0;
    rawDy = 0;
    emitHighlights(true);
  }

  function onWindowBlur(): void {
    resetInput();
  }

  function onDocumentVisibilityChange(): void {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') {
      resetInput();
    }
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    if (registeredMode === 'aim-engine') {
      exitPointerLock();
      dispatchGamepadEvent('gamepaddisconnected');
    }
    for (const timer of pulseEmitTimers) window.clearTimeout(timer);
    pulseEmitTimers.clear();
    state.dispose();
    removeListeners();
    activeBridges.delete(registration);
    if (activeBridges.size === 0) {
      uninstallPointerLockPatch();
      uninstallGetGamepadsPatch();
    } else {
      refreshGetGamepadsPatch();
    }
    callbacks.onActiveKeysChange?.([]);
    callbacks.onActiveButtonsChange?.([]);
  }

  const canUseDom =
    typeof window !== 'undefined' && typeof document !== 'undefined';

  function addListeners(): void {
    if (!canUseDom) return;
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('keyup', onKeyUp, true);
    window.addEventListener('mousedown', onMouseDown, true);
    window.addEventListener('mouseup', onMouseUp, true);
    window.addEventListener('wheel', onWheel, { capture: true, passive: false });
    window.addEventListener(eventSource, onPointerMove, true);
    window.addEventListener('contextmenu', onContextMenu, true);
    window.addEventListener('click', onDocumentClick, true);
    window.addEventListener('blur', onWindowBlur);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    document.addEventListener('visibilitychange', onDocumentVisibilityChange);
  }

  function removeListeners(): void {
    if (!canUseDom) return;
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    window.removeEventListener('mousedown', onMouseDown, true);
    window.removeEventListener('mouseup', onMouseUp, true);
    window.removeEventListener('wheel', onWheel, true);
    window.removeEventListener(eventSource, onPointerMove, true);
    window.removeEventListener('contextmenu', onContextMenu, true);
    window.removeEventListener('click', onDocumentClick, true);
    window.removeEventListener('blur', onWindowBlur);
    document.removeEventListener('pointerlockchange', onPointerLockChange);
    document.removeEventListener('pointerlockerror', onPointerLockError);
    document.removeEventListener('visibilitychange', onDocumentVisibilityChange);
  }

  activeBridges.add(registration);
  installPointerLockPatch();
  addListeners();
  syncMode();

  return {
    syncMode,
    refresh,
    resetInput,
    requestPointerLock,
    exitPointerLock,
    togglePointerLock,
    isPointerLocked,
    getState: () => state,
    getTelemetry,
    getLiveHudState: () => state.getLiveHudState(),
    destroy,
  };
}
