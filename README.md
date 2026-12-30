# xCloud AimHUD

A BlueStacks-style Xbox key HUD and a calibratable mouse aim engine for Xbox Cloud Gaming in the browser.

## Overview

xCloud AimHUD is a zero-runtime-dependency userscript for desktop Chromium browsers. It pairs Xbox controller buttons with keyboard and mouse bindings in an isolated Shadow DOM overlay, and optionally turns mouse movement into a standard virtual Xbox right stick with fast, calibrated aim.

**v0.4.0** overhauls the mouse aim pipeline so Microsoft Edge keeps full right-stick force between its ~15 ms mouse updates, and adds deeper diagnostics:

- **Plateau hold + 16 ms tail decay**: the held right-stick vector stays at 100% for `holdMs` (default `32` ms), then decays linearly over a 16 ms tail instead of dropping during normal gaps between mouse events.
- **Frame-rate normalization**: incoming deltas are normalized to a 60 Hz (`16.67` ms) reference using the clamped poll interval (`4..50` ms), so 60 Hz and 120 Hz polling produce consistent turning speed for the same physical hand speed.
- **High-frequency raw capture**: prefers `pointerrawupdate` in secure contexts and sums `getCoalescedEvents()` deltas, falling back automatically to `mousemove` without ever counting both event streams.
- **Expanded Full Diagnostics**: adds `ADS active`, `Event source`, `Peak stick (1s)`, and `Poll dt (ms)` so you can verify stick strength, ADS state, and capture timing on Edge.
- Existing v0.3.0 features remain: six explicit `@match` rules (including slashless `https://www.xbox.com/pt-BR/play` and wildcard paths), faster baseline aim defaults, five genre-based **Aim Feel Presets** that never overwrite mapped keys, the Basic/Advanced `F10` layout, plain-English help, the `overlay-only` warning banner, blank default profiles, the FPS WASD key preset, JSON import/export, and editable `L-Stick / Move` slots in `F9` edit mode.

## Features

- **BlueStacks-style key HUD**: 16 high-contrast action chips pairing the Xbox button with its bound key or mouse button. Face buttons are color-coded (A green, B red, X blue, Y yellow); triggers, bumpers, stick clicks, D-pad, View, and Menu use neutral high-contrast styling.
- **Visual movement cluster**: a compact `L-Stick / Move` cross displays the four movement bindings, highlights active movement keys live, and lets you rebind them directly in `F9` edit mode. Blank slots stay visible as `---`.
- **Isolated rendering**: the HUD lives in an isolated Shadow DOM host with `z-index: 2147483640`. In play mode every layer uses `pointer-events: none`, so clicks and camera movement pass straight through to the game.
- **Live edit mode (`F9`)**: drag action badges freely (positions persist as viewport percentages), click an action badge to rebind it to the next key or mouse button, or click a movement slot to bind the next key. `Escape` cancels rebinding without overwriting the old binding.
- **Basic and Advanced `F10` panel**: four friendly Basic sliders and genre presets up front, with every fine-tuning control available under collapsed **Advanced Settings**. Each control has a short plain-English explanation underneath.
- **Temporal aim math**: noise gate, per-axis sensitivity, ADS multiplier, normalization cap, response curve, radial anti-deadzone, EMA smoothing, frame-rate normalization, plateau hold, and a 16 ms tail decay so the right stick keeps full force across mouse-update gaps and still stops cleanly when the hand stops.
- **High-frequency pointer capture**: uses `pointerrawupdate` with summed `getCoalescedEvents()` deltas when available, or `mousemove` as a clean fallback, accumulating into the next gamepad poll without double counting.
- **Reversible Pointer Lock fix**: strips `unadjustedMovement` from `requestPointerLock` when the compatibility option is enabled, and restores the original browser methods on teardown.
- **Optional virtual gamepad**: exposes `Xbox 360 Controller (XInput STANDARD GAMEPAD)` through `navigator.getGamepads` in `aim-engine` mode. Configured movement bindings drive the left stick, mouse movement drives the right stick, and mapped keys/mouse buttons drive the standard W3C button layout.
- **Profile persistence**: profiles and calibration are stored in `localStorage`; corrupted JSON or out-of-range values fall back safely to sanitized defaults.

## Supported `@match` Routes

The build emits six explicit `@match` lines so Tampermonkey injects the userscript on both slashless and wildcard play URLs:

```text
https://www.xbox.com/pt-BR/play
https://www.xbox.com/pt-BR/play/*
https://www.xbox.com/*/play
https://www.xbox.com/*/play/*
https://xbox.com/play
https://xbox.com/play/*
```

In particular, `https://www.xbox.com/pt-BR/play` (no trailing slash) and `https://www.xbox.com/pt-BR/play/...` are both covered.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `F7` | Toggle Pointer Lock in `aim-engine` mode. In `overlay-only` mode it explains how to enable the aim engine. |
| `F9` | Toggle edit mode. Drag action badges to move them; click an action badge to rebind a key or mouse button; click an `L-Stick` direction slot to rebind a movement key. `Escape` cancels. |
| `F10` | Open or close the calibration panel (the close button works too). |
| `Alt+H` | Toggle HUD visibility. |

> `F8` is intentionally not bound because Better xCloud already uses it for **Mouse & Keyboard**. Turn that option off with `F8` before using xCloud AimHUD's Virtual Aim Engine. Shortcuts are ignored while a text input, textarea, or content-editable element is focused.

## Microsoft Edge / Windows Checklist

1. **Turn off Better xCloud Mouse & Keyboard** by pressing `F8` (or disabling it in Better xCloud's settings). Two mouse-to-stick layers at once fight each other.
2. Open the `F10` panel, set **Engine mode** to **Virtual Aim Engine** (`aim-engine`), and leave the `overlay-only` warning banner behind.
3. Click the game view or press `F7` to lock the mouse and start aiming. The diagnostics summary should show `Mode: aim-engine` and `Lock: Locked`.
4. Turn off Windows **Enhance pointer precision** (Settings → Bluetooth & devices → Mouse → Additional mouse settings → Pointer Options). It adds acceleration on top of your calibrated curve.
5. Keep **hardware acceleration enabled** in Microsoft Edge (Settings → System and performance) for smooth Pointer Lock and Gamepad polling.
6. If Pointer Lock fails, jitters, or reports a lock error, open **Advanced Settings** in `F10`, toggle **Disable unadjustedMovement**, and try `F7` again. Some Windows/Edge combinations reject raw `unadjustedMovement`.
7. Keep the game tab **out of Edge Sleeping Tabs** (Settings → System and performance → Optimize performance → never put Xbox Cloud Gaming to sleep). A suspended tab drops mouse events and gamepad polls.
8. Check **Live Aim Diagnostics** in `F10`: you should see mouse events per second rise when moving the mouse and stick values respond in `aim-engine` mode. In **Full diagnostics**, `Event source` should show `pointerrawupdate` on secure Edge pages (or `mousemove` as fallback), `Peak stick (1s)` should approach `1.00` during strong swipes, `Poll dt (ms)` should reflect your polling cadence, and `ADS active` should switch to `Yes` while holding right mouse (`LT`).

## The `F10` Panel: Basic and Advanced

### Basic (open by default)

- **Engine mode**: `Overlay + Pointer Lock Fix` (`overlay-only`) or `Virtual Aim Engine` (`aim-engine`), with the `F8` → `aim-engine` → `F7` warning banner while overlay-only is selected.
- **Aim Feel Preset** button grid powered by `AIM_PRESETS`, showing each preset's label and plain-English description. A note reminds you: **Changes mouse aim feel only. Your mapped keys stay untouched.** The active preset is highlighted when the current values match, and manual slider tweaks show `Active feel: Custom (manual tuning)`.
- **Four simple sliders** with plain-English help:
  1. **Turn Speed** — adjusts `sensitivityX` and `sensitivityY` together while preserving the current `sensitivityY / sensitivityX` ratio. If `sensitivityX <= 0`, the ratio falls back to `1.6 / 1.8` so new values stay valid and non-zero.
  2. **Aim Zoom Slowdown** — `adsMultiplier`, the speed change while holding aim (`LT` / right mouse).
  3. **Stuck-Camera Fix** — `antiDeadzone`, the minimum push sent to the game so slow mouse movement is not ignored.
  4. **Smoothness** — `smoothing`, frame blending for a steadier camera.
- **Quick HUD controls**: `HUD visible` and `HUD opacity`.
- **Profile and key actions**: `Clear all keys`, `Load FPS preset (WASD)`, `New`, `Duplicate`, `Delete`, `Reset Badge Positions`, `Export JSON`, and `Import JSON`.

### Advanced Settings (collapsed `<details>` by default)

Open **Advanced Settings** for fine tuning, each with a concise plain-English explanation:

- **Sensitivity X** and **Sensitivity Y** (independent horizontal and vertical speeds)
- **Noise gate**
- **Response curve**
- **Max delta**
- **Hold time (ms)**
- **Disable unadjustedMovement**

Basic and Advanced sliders stay synchronized live whenever a preset is clicked or any slider moves.

## Aim Feel Presets vs. WASD Key Layout

Aim feel presets and key layouts are deliberately separate:

- **Aim Feel Presets** change only `profile.aim`. They preserve `disableUnadjustedMovement`, profile `id`, `name`, `mode`, `badges`, `moveBindings`, `hudVisible`, and `hudOpacity`. Your mapped keys are never overwritten.
- **Load FPS preset (WASD)** changes only key bindings (`badges` and `moveBindings`) and preserves your calibrated aim.

### Baseline Aim Defaults (v0.3.0 baseline, unchanged in v0.4.0)

| Setting | Value |
| --- | --- |
| Sensitivity X | `1.8` |
| Sensitivity Y | `1.6` |
| ADS Multiplier | `0.6` |
| Anti-deadzone | `0.22` |
| Noise gate | `0.2` |
| Response curve | `1.0` |
| Max delta | `18` |
| Smoothing | `0.1` |
| Hold time | `32` ms |
| Disable unadjustedMovement | `true` |

These faster defaults apply to new blank profiles and to `Load FPS preset (WASD)`. Explicit saved values on existing profiles are preserved; missing fields on legacy profiles fall back to these baseline values.

### Genre Aim Presets

| Preset | Label | Sensitivity X / Y | ADS | Anti-deadzone | Noise gate | Curve | Max delta | Smoothing | Hold ms |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `fps` | FPS (Fast & Snappy) | `2.2 / 1.9` | `0.55` | `0.24` | `0.15` | `0.95` | `14` | `0.05` | `28` |
| `rpg` | RPG / Third-Person (Balanced) | `1.6 / 1.4` | `0.65` | `0.20` | `0.20` | `1.05` | `20` | `0.15` | `32` |
| `survival-horror` | Survival Horror (Steady & Heavy) | `1.3 / 1.15` | `0.50` | `0.18` | `0.25` | `1.15` | `24` | `0.20` | `36` |
| `rts` | RTS / Strategy (Quick Pan) | `2.0 / 2.0` | `0.85` | `0.20` | `0.10` | `1.00` | `16` | `0.00` | `24` |
| `custom` | Custom (Reset Baseline) | `1.8 / 1.6` | `0.60` | `0.22` | `0.20` | `1.00` | `18` | `0.10` | `32` |

`Custom (Reset Baseline)` restores the responsive baseline so you can tune every slider manually. Manual tweaks that match no preset show `Custom (manual tuning)`.

### Blank Profiles, WASD Key Layout, and Movement Editing

- **New profiles start blank**: every action badge starts as `---` with no key assigned, and `moveBindings` starts empty.
- **Clear all keys** blanks every action badge (`keyCode: ''`, `label: '---'`) and clears all four movement bindings on the active profile.
- **Load FPS preset (WASD)** fills standard FPS action bindings and `WASD` movement while keeping the active profile's `id`, `name`, `mode`, and calibrated `aim` settings. D-pad slots stay blank.
- Default FPS preset action bindings: `Space` → A, `Left Ctrl` → B, `R` → X, `Q` → Y, `E` → RB, `Left Shift` → LB, `Right Mouse` → LT, `Left Mouse` → RT, `Tab` → View, `Esc` → Menu, `F` → RS, `C` → LS. Movement: `W` up, `S` down, `A` left, `D` right.
- `F9` edit mode exposes the four movement slots (`Up`, `Down`, `Left`, `Right`) in the `L-Stick / Move` cluster. Click a slot, press the key you want, or press `Escape` to cancel. Changes save immediately and apply live to the overlay and gamepad bridge.

## Modes

### Overlay + Pointer Lock Fix (`overlay-only`, default)

- Shows the HUD and movement cluster, and tracks active keys/mouse buttons strictly for badge highlights.
- Leaves `navigator.getGamepads` untouched.
- Keeps the Pointer Lock compatibility fix available for other scripts or games.
- The aim sliders do **not** control mouse aiming in this mode; the `F10` panel shows a warning banner with the `F8` → `aim-engine` → `F7` steps.

### Virtual Aim Engine (`aim-engine`)

- Patches `navigator.getGamepads` while active and exposes a standard virtual Xbox 360 controller; dispatches `gamepadconnected` and `gamepaddisconnected` when toggling modes.
- Configured movement bindings (for example `WASD` from the key preset) drive the virtual left stick, normalized diagonally. Empty bindings never trigger.
- Mouse movement captured under Pointer Lock drives right-stick axes `2`/`3` through the temporal aim pipeline (`stepAimState`). `Smoothness` blends successive inputs; `Hold time (ms)` keeps the last push at 100% across mouse-update gaps, then a 16 ms tail decays it smoothly to zero. Deltas are normalized to a 16.67 ms reference frame, and secure-context Edge pages use `pointerrawupdate` with `getCoalescedEvents()` (falling back to `mousemove`).
- Bound keys and mouse buttons drive buttons `0..15` using the W3C Standard Gamepad index layout; slot `16` stays reserved/unpressed.
- Holding `LT` (bound to right mouse by default in the FPS key preset) marks the controller as aiming down sights and applies the `Aim Zoom Slowdown` (`adsMultiplier`).
- Clicking the game view requests Pointer Lock on demand; `F7` toggles it. Press `Escape` to release it or use the browser's pointer-lock exit.
- Bound keys and right-click are intercepted outside HUD controls while in this mode so the game does not receive duplicate input.

## Aim Engine: Plateau Hold, Tail Decay, and Frame-Rate Normalization

- **Frame-rate normalization (`dtMs`)**: every right-stick poll measures the time since the previous poll (`Poll dt (ms)`), clamps it to `4..50` ms, and scales incoming deltas by `16.67 / clampedDt`. Half the delta arriving twice as often (for example `8.33` ms at 120 Hz versus `16.67` ms at 60 Hz) produces matching stick output for the same physical hand speed (`px/ms`). When `dtMs <= 0`, scale stays `1`.
- **Plateau hold**: after active movement updates the held vector, zero-delta polls keep 100% of that vector while idle time is at or below `holdMs` (default `32` ms). A ~15 ms gap between Edge mouse updates therefore stays at full strength instead of collapsing.
- **16 ms tail decay**: once idle time passes `holdMs`, output decays linearly to zero over a 16 ms tail and resets cleanly at `holdMs + 16` ms. With `Hold time (ms)` set to `0`, output zeros immediately on the next zero-delta poll.
- **Raw pointer capture without double counting**: in a secure context where `onpointerrawupdate` exists, the bridge listens only to `pointerrawupdate`; otherwise it listens only to `mousemove`. When `getCoalescedEvents()` returns a non-empty list, finite deltas from every coalesced event are summed; otherwise the event's own finite `movementX`/`movementY` are used. Deltas accumulate until the next `getGamepads()` poll consumes them. Both event streams are never summed together.
- **Noise-gated input**: movement dropped by the noise gate falls through to the idle plateau/tail instead of resetting the hold timer.

## Live Aim Diagnostics

The `F10` panel shows a compact one-line summary such as:

```text
Mode: aim-engine · Lock: Locked · 42 ev/s · Stick: 0.31 / -0.08
```

Open **Full diagnostics** inside the panel for the complete breakdown. Polling runs about 10 times per second (~100 ms) **only while `F10` is open** and stops immediately when the panel closes or is destroyed.

| Field | Meaning |
| --- | --- |
| **Mode** | Active engine mode: `overlay-only` or `aim-engine`. |
| **Pointer Lock** | `Locked` when the game view currently holds Pointer Lock, otherwise `Unlocked`. |
| **Lock error** | `None` or the plain-English message captured from the browser's `pointerlockerror` event (or a rejected request). |
| **Mouse events/s** | Number of raw pointer or mouse events received during the last second while locked. `0` means the mouse is not reaching the page. |
| **Raw dx / dy** | Latest extracted horizontal and vertical delta reported by the active pointer listener. |
| **Stick X / Y** | Current virtual right-stick output after noise gate, sensitivity, ADS, response curve, anti-deadzone, smoothing, frame-rate normalization, plateau hold, and tail decay. |
| **Virtual gamepad injected** | `Yes` when the virtual `Xbox 360 Controller (XInput STANDARD GAMEPAD)` is being exposed to the game; `No` in `overlay-only` mode. |
| **unadjustedMovement stripped** | `Yes` once the compatibility patch has stripped `unadjustedMovement` from a Pointer Lock request. |
| **ADS active** | `Yes` when the latest right-stick poll passed the live aim-down-sights (`LT`) boolean to `stepAimState`, otherwise `No`. |
| **Event source** | Active raw pointer listener: `pointerrawupdate` on supported secure-context pages or `mousemove` as the fallback. |
| **Peak stick (1s)** | Highest stick magnitude in the rolling last second, shown to 2 decimals and clamped to `[0, 1]`. Strong swipes should approach `1.00`. |
| **Poll dt (ms)** | Most recent interval between right-stick polls in milliseconds, shown to 1 decimal place. |

## Plain-English Calibration Reference

| Control | What it does in plain English |
| --- | --- |
| **Turn Speed** | Left/right and up/down turning speed together. Higher = faster turn; lower = slower, more precise aim. |
| **Aim Zoom Slowdown** | How much slower aiming gets while you hold aim (LT / right mouse). Lower = steadier zoomed aim; higher = faster zoomed aim. |
| **Stuck-Camera Fix** | Minimum push sent to the game so slow mouse moves still turn the camera. Raise if slow movement does nothing; lower if the camera jumps. |
| **Smoothness** | Blends mouse frames for a steadier camera. Higher = smoother feel with a little more lag; `0` = instant raw feel. |
| **Sensitivity X / Y** | Independent left/right and up/down speeds for advanced tuning. |
| **Noise gate** | Ignores tiny accidental jitter when your hand rests still. Raise if the camera shakes while still; lower if very slow drags drop out. |
| **Response curve** | Changes the feel of small moves and fast flicks. Higher = calmer small moves and faster big flicks; `1` = straight/linear. |
| **Max delta** | Fastest mouse flick mapped to full stick speed. Lower = reaches full turn speed sooner; higher = needs bigger swipes. |
| **Hold time (ms)** | How long the last aim push lingers between mouse updates so movement does not stutter back to zero. Raise slightly if aiming feels choppy; lower if it keeps drifting after you stop. |
| **Disable unadjustedMovement** | Turns off Chromium's raw-input Pointer Lock option when Edge or Windows makes the mouse jitter or fail to lock. |
| **HUD visible** | Shows or hides the on-screen key labels. Same as pressing `Alt+H`. |
| **HUD opacity** | Fades the on-screen key labels. Higher = clearer; lower = more see-through. |

## Profiles and JSON

- The calibration panel includes a profile selector plus **Clear all keys**, **Load FPS preset (WASD)**, **New**, **Duplicate**, **Delete**, **Reset Badge Positions**, **Export JSON**, and **Import JSON**.
- Imported profiles are sanitized: bad enum values fall back to defaults, numbers are clamped to valid ranges, missing badges are restored from blank defaults, and duplicate IDs are replaced with a fresh ID. Legacy data with valid key bindings keeps those bindings.
- `Reset Badge Positions` restores default viewport percentages while keeping your custom key and mouse bindings.

## Installation

### Option A: Install from GitHub Releases (recommended)

1. Install [Tampermonkey](https://www.tampermonkey.net/) in a Chromium-based browser such as Microsoft Edge.
2. Download the `v0.4.0` userscript asset: [`xcloud-aimhud.user.js`](https://github.com/sena-mp4/xcloud-aimhud/releases/download/v0.4.0/xcloud-aimhud.user.js) (or open the [Releases](https://github.com/sena-mp4/xcloud-aimhud/releases) page and pick the `xcloud-aimhud.user.js` asset from Release `v0.4.0`).
3. Tampermonkey opens its install screen; confirm the install. The script matches the six routes listed under **Supported `@match` Routes**.
4. Open `https://www.xbox.com/pt-BR/play` (or another supported play URL), start a stream, and follow the Microsoft Edge / Windows checklist above.

### Option B: Build and install from source

```bash
npm install
npm run build
```

Then drag `dist/xcloud-aimhud.user.js` into the browser, or open Tampermonkey → **Utilities** → **Import from file**, or create a new script and paste the generated file. Re-run `npm run build` after changing the source.

## Project Structure

```text
xcloud-aimhud/
├─ scripts/
│  ├─ build.mjs              # esbuild IIFE bundler + dynamic ==UserScript== header with 6 @match routes
│  └─ verify-sync.mjs        # clean-tree, tracked-artifact, origin, and HEAD === origin/main gate
├─ src/
│  ├─ main.ts                # idempotent boot, shortcuts, telemetry wiring, profile/action orchestration
│  ├─ core/
│  │  ├─ aim-math.ts         # computeStickVector + temporal stepAimState (dt normalization, plateau hold, 16 ms tail)
│  │  ├─ gamepad-bridge.ts   # virtual gamepad, Pointer Lock patch, pointerrawupdate/coalesced capture, telemetry
│  │  ├─ profile-store.ts    # persistence, faster baseline defaults, AIM_PRESETS, applyAimPreset()
│  │  └─ types.ts            # shared contracts: MoveBindings, AimTelemetry, AimPreset, defaults
│  └─ hud/
│     ├─ overlay.ts          # Shadow DOM action badges, L-Stick/Move cluster, drag/rebind edit mode
│     └─ settings-panel.ts   # Basic/Advanced F10 panel, presets, plain-English help, live diagnostics
├─ tests/
│  ├─ aim-math.test.ts
│  ├─ gamepad-bridge.test.ts
│  └─ profile-store.test.ts
├─ package.json
├─ tsconfig.json
└─ README.md
```

`node_modules/` and `dist/` are ignored by Git. Compiled artifacts are attached to GitHub Releases instead of being committed.

## Development

Requirements: Node.js 22 or newer and npm.

```bash
npm install
npm run typecheck   # tsc --noEmit (strict TypeScript)
npm test            # vitest run (Node environment, no jsdom)
npm run build       # bundles dist/xcloud-aimhud.user.js
npm run verify:sync # fails if the tree is dirty, artifacts are tracked, or HEAD != origin/main
```

The stack is TypeScript (`strict: true`), esbuild for a single IIFE userscript bundle, and Vitest for unit tests. Runtime dependencies are zero; `devDependencies` are limited to `typescript`, `esbuild`, and `vitest`.

The build reads `version` from `package.json` and injects it into the `@version` tag of the generated `==UserScript==` header, keeping `package.json` and `dist/xcloud-aimhud.user.js` synchronized. The bundle matches all six routes listed under **Supported `@match` Routes** without depending on Better xCloud internal DOM selectors.

Run `npm run verify:sync` after pushing `main` to prove that the working tree is clean, no `dist/`/`node_modules/`/`.env*` files are tracked, `origin` points to GitHub, and local `HEAD` matches remote `origin/main`.

## Versioning and Releases

- Releases follow semantic versioning (`MAJOR.MINOR.PATCH`) and are tagged as `vX.Y.Z`; the current release is `v0.4.0`.
- Each task is committed with a conventional commit message; compiled `dist/` output stays out of the repository.
- On a release tag, `dist/xcloud-aimhud.user.js` is attached to the GitHub Release so any PC can install or update the userscript with one download.
- Release history: `v0.1.0` (Phase 1 MVP), `v0.2.0` (temporal aim hold/decay, telemetry, plain-English UI, blank/preset profiles, editable movement slots), `v0.3.0` (slashless pt-BR and locale `@match` coverage, faster aim defaults, 5 genre aim presets, Basic/Advanced F10 panel, compact diagnostics), `v0.4.0` (plateau hold, 16 ms tail decay, `dtMs` frame-rate normalization, `pointerrawupdate`/coalesced capture with `mousemove` fallback, expanded Full Diagnostics).

## Phase 2 Roadmap

Phase 2 remains reserved for a future cycle. Test `v0.4.0` on Microsoft Edge at `https://www.xbox.com/pt-BR/play` and check **Full diagnostics** first (`Event source`, `ADS active`, `Peak stick (1s)`, and `Poll dt (ms)`). If browser Pointer Lock still limits aim quality after the plateau hold, tail decay, frame-rate normalization, and raw pointer capture (for example low event rate, lock errors, or browser-level smoothing), the next step is a native Windows companion app with virtual controller integration (VIIPER). The browser userscript remains the lightweight Phase 1 delivery.

## Notes

- Xbox Cloud Gaming's page structure can change over time; the script avoids fragile selectors and only relies on standard DOM, Pointer Lock, and Gamepad APIs.
- If the HUD is hidden, press `Alt+H` to bring it back. If the calibration panel is open, `F10` or its close button dismisses it.
- `F8` is reserved for Better xCloud; xCloud AimHUD never binds it.
