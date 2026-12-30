import { createAimState, stepAimState, type AimState } from './aim-math';
import { createDefaultProfile } from './profile-store';
import {
  DEFAULT_AIM_CONFIG,
  HUD_HOST_ID,
  XBOX_BUTTONS,
  type AimConfig,
  type AimTelemetry,
  type EngineMode,
  type KeyBadgeMapping,
  type MoveBindings,
  type XboxButton,
} from './types';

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

const MOUSE_BUTTON_CODES: Record<number, string> = {
  0: 'MouseLeft',
  1: 'MouseMiddle',
  2: 'MouseRight',
};

const EMPTY_MOVE_BINDINGS: MoveBindings = {
  up: '',
  down: '',
  left: '',
  right: '',
};

function sanitizeBindingCode(value: unknown): string {
  return typeof value === 'string' ? value.trim().slice(0, 64) : '';
}

function normalizeMoveBindings(raw: MoveBindings | undefined): MoveBindings {
  return {
    up: sanitizeBindingCode(raw?.up),
    down: sanitizeBindingCode(raw?.down),
    left: sanitizeBindingCode(raw?.left),
    right: sanitizeBindingCode(raw?.right),
  };
}

/**
 * Pure, DOM-free virtual Xbox controller state.
 *
 * Configured movement bindings drive the left stick (empty codes never match),
 * bound keys/mouse buttons drive buttons[0..16], and accumulated mouse deltas
 * are converted to right-stick axes[2]/axes[3] through stepAimState using the
 * real elapsed time between frame reads.
 */
export class VirtualGamepadState {
  readonly buttons: boolean[] = new Array<boolean>(17).fill(false);

  private readonly activeCodes = new Set<string>();
  private mouseDx = 0;
  private mouseDy = 0;
  private config: AimConfig;
  private bindings: KeyBadgeMapping[];
  private moveBindings: MoveBindings = { ...EMPTY_MOVE_BINDINGS };
  private aimState: AimState = createAimState();
  private lastReadMs: number | null = null;
  private lastStickXValue = 0;
  private lastStickYValue = 0;
  private lastDtMsValue = 0;
  private lastAdsActiveValue = false;
  private readonly stickPeakSamples: Array<{ time: number; value: number }> =
    [];

  constructor(
    config: AimConfig = DEFAULT_AIM_CONFIG,
    bindings: KeyBadgeMapping[] = createDefaultProfile().badges,
    moveBindings: MoveBindings = EMPTY_MOVE_BINDINGS,
  ) {
    this.config = config;
    this.bindings = bindings;
    this.moveBindings = normalizeMoveBindings(moveBindings);
    this.recomputeButtons();
  }

  setConfig(config: AimConfig): void {
    this.config = config;
  }

  setBindings(bindings: KeyBadgeMapping[]): void {
    this.bindings = bindings;
    this.recomputeButtons();
  }

  setMoveBindings(moveBindings: MoveBindings): void {
    this.moveBindings = normalizeMoveBindings(moveBindings);
  }

  setKeyState(code: string, pressed: boolean): void {
    if (pressed) {
      this.activeCodes.add(code);
    } else {
      this.activeCodes.delete(code);
    }
    this.recomputeButtons();
  }

  setMouseButton(button: number, pressed: boolean): void {
    const code = MOUSE_BUTTON_CODES[button];
    if (!code) return;
    this.setKeyState(code, pressed);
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
  }

  reset(): void {
    this.activeCodes.clear();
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

    const isPressed = (code: string): boolean =>
      code !== '' && this.activeCodes.has(code);
    const right = isPressed(this.moveBindings.right) ? 1 : 0;
    const left = isPressed(this.moveBindings.left) ? 1 : 0;
    const down = isPressed(this.moveBindings.down) ? 1 : 0;
    const up = isPressed(this.moveBindings.up) ? 1 : 0;
    let axisX = right - left;
    let axisY = down - up;
    const leftMagnitude = Math.hypot(axisX, axisY);
    if (leftMagnitude > 1) {
      axisX /= leftMagnitude;
      axisY /= leftMagnitude;
    }

    return {
      axes: [axisX, axisY, stick.x, stick.y],
      buttons: [...this.buttons],
      isAds,
      dtMs,
    };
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

  private recomputeButtons(): void {
    const activeButtons = new Set<XboxButton>();
    for (const binding of this.bindings) {
      if (binding.keyCode !== '' && this.activeCodes.has(binding.keyCode)) {
        activeButtons.add(binding.button);
      }
    }
    for (const button of XBOX_BUTTONS) {
      this.buttons[XBOX_BUTTON_INDEX[button]] = activeButtons.has(button);
    }
    this.buttons[16] = false;
  }
}

export interface GamepadBridgeCallbacks {
  getMode: () => EngineMode;
  getAimConfig: () => AimConfig;
  getBindings?: () => KeyBadgeMapping[];
  getMoveBindings?: () => MoveBindings | undefined;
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
  const activeKeys = new Set<string>();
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

    const keys = Array.from(activeKeys).sort();
    const keySignature = keys.join('|');
    if (force || keySignature !== lastKeysSignature) {
      lastKeysSignature = keySignature;
      callbacks.onActiveKeysChange?.(keys);
    }

    const bindings = getBindings();
    const activeButtons = new Set<XboxButton>();
    for (const binding of bindings) {
      if (activeKeys.has(binding.keyCode)) activeButtons.add(binding.button);
    }
    const buttons = XBOX_BUTTONS.filter((button) =>
      activeButtons.has(button),
    );
    const buttonSignature = buttons.join('|');
    if (force || buttonSignature !== lastButtonsSignature) {
      lastButtonsSignature = buttonSignature;
      callbacks.onActiveButtonsChange?.(buttons);
    }
  }

  function addActiveCode(code: string): void {
    if (activeKeys.has(code)) return;
    activeKeys.add(code);
    emitHighlights();
  }

  function removeActiveCode(code: string): void {
    if (!activeKeys.delete(code)) return;
    emitHighlights();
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
    state.setConfig(callbacks.getAimConfig());
    state.setBindings(getBindings());
    state.setMoveBindings(getMoveBindings());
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

  function onKeyDown(event: KeyboardEvent): void {
    if (isHudEvent(event) || isEditableTarget(event.target)) return;
    if (event.repeat) return;
    const mode = callbacks.getMode();
    const code = event.code;
    const bindings = getBindings();
    const moveBindings = getMoveBindings();
    const movementCodes = [
      moveBindings.up,
      moveBindings.down,
      moveBindings.left,
      moveBindings.right,
    ].filter((bindCode) => bindCode !== '');
    const isBound =
      bindings.some(
        (binding) => binding.keyCode !== '' && binding.keyCode === code,
      ) || movementCodes.includes(code);

    if (
      mode === 'aim-engine' &&
      isBound &&
      code !== 'Escape' &&
      !event.altKey &&
      !event.ctrlKey &&
      !event.metaKey
    ) {
      event.preventDefault();
    }

    if (mode === 'aim-engine') {
      state.setConfig(callbacks.getAimConfig());
      state.setBindings(bindings);
      state.setMoveBindings(moveBindings);
      state.setKeyState(code, true);
    }
    addActiveCode(code);
  }

  function onKeyUp(event: KeyboardEvent): void {
    if (callbacks.getMode() === 'aim-engine') {
      state.setKeyState(event.code, false);
    }
    removeActiveCode(event.code);
  }

  function onMouseDown(event: MouseEvent): void {
    if (isHudEvent(event) || isEditableTarget(event.target)) return;
    const code = MOUSE_BUTTON_CODES[event.button];
    if (!code) return;
    if (callbacks.getMode() === 'aim-engine') {
      state.setConfig(callbacks.getAimConfig());
      state.setBindings(getBindings());
      state.setMoveBindings(getMoveBindings());
      state.setMouseButton(event.button, true);
    }
    addActiveCode(code);
  }

  function onMouseUp(event: MouseEvent): void {
    const code = MOUSE_BUTTON_CODES[event.button];
    if (!code) return;
    state.setMouseButton(event.button, false);
    removeActiveCode(code);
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
    }
    callbacks.onPointerLockChange?.(pointerLocked);
  }

  function onPointerLockError(): void {
    pointerLocked = false;
    lockError =
      'Pointer Lock request failed. Click the game view to focus it, then press F7 to try again.';
    state.clearMouseDelta();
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

    state.setConfig(callbacks.getAimConfig());
    state.setBindings(getBindings());
    state.setMoveBindings(getMoveBindings());
    mouseEventTimes.length = 0;
    rawDx = 0;
    rawDy = 0;

    if (mode === 'aim-engine') {
      state.reset();
      for (const code of activeKeys) state.setKeyState(code, true);
      pointerLocked = isPointerLocked();
      dispatchGamepadEvent('gamepadconnected');
    } else {
      if (previous === 'aim-engine') {
        exitPointerLock();
        dispatchGamepadEvent('gamepaddisconnected');
      }
      state.reset();
      pointerLocked = false;
      lockError = null;
    }
  }

  function refresh(): void {
    if (destroyed) return;
    state.setConfig(callbacks.getAimConfig());
    state.setBindings(getBindings());
    state.setMoveBindings(getMoveBindings());
    emitHighlights(true);
  }

  function resetInput(): void {
    activeKeys.clear();
    state.reset();
    mouseEventTimes.length = 0;
    rawDx = 0;
    rawDy = 0;
    emitHighlights(true);
  }

  function destroy(): void {
    if (destroyed) return;
    destroyed = true;
    if (registeredMode === 'aim-engine') {
      exitPointerLock();
      dispatchGamepadEvent('gamepaddisconnected');
    }
    activeKeys.clear();
    state.reset();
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
    window.addEventListener(eventSource, onPointerMove, true);
    window.addEventListener('contextmenu', onContextMenu, true);
    window.addEventListener('click', onDocumentClick, true);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
  }

  function removeListeners(): void {
    if (!canUseDom) return;
    window.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('keyup', onKeyUp, true);
    window.removeEventListener('mousedown', onMouseDown, true);
    window.removeEventListener('mouseup', onMouseUp, true);
    window.removeEventListener(eventSource, onPointerMove, true);
    window.removeEventListener('contextmenu', onContextMenu, true);
    window.removeEventListener('click', onDocumentClick, true);
    document.removeEventListener('pointerlockchange', onPointerLockChange);
    document.removeEventListener('pointerlockerror', onPointerLockError);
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
    destroy,
  };
}
