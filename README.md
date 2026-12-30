# xCloud AimHUD

A BlueStacks-style Xbox key HUD and a calibratable mouse aim engine for Xbox Cloud Gaming in the browser.

## Overview

xCloud AimHUD is a zero-runtime-dependency userscript for desktop Chromium browsers. It pairs Xbox controller buttons with keyboard and mouse bindings in an isolated Shadow DOM overlay, and optionally turns mouse movement into a standard virtual Xbox right stick with fine-grained aim calibration.

**v0.2.0** builds on the v0.1.0 HUD and aim engine with a clearer, more diagnostic user experience:

- Plain-English explanations beneath every calibration control in the `F10` panel.
- A prominent warning banner whenever `overlay-only` mode is active, with the exact steps to enable mouse aiming.
- A Live Aim Telemetry readout for diagnosing Pointer Lock, mouse event rate, and stick output on Microsoft Edge and Windows.
- New `Smoothing` and `Hold time (ms)` sliders that surface the temporal aim engine (EMA smoothing plus short hold/decay between mouse frames).
- Blank default profiles ready for user-defined bindings, plus one-click **Clear all keys** and **Load FPS preset (WASD)** actions.
- Editable left-stick movement slots (`Up`, `Down`, `Left`, `Right`) in `F9` edit mode with live highlights during play.

## Features

- **BlueStacks-style key HUD**: 16 high-contrast action chips pairing the Xbox button with its bound key or mouse button. Face buttons are color-coded (A green, B red, X blue, Y yellow); triggers, bumpers, stick clicks, D-pad, View, and Menu use neutral high-contrast styling.
- **Visual movement cluster**: a compact `L-Stick / Move` cross displays the four movement bindings, highlights active movement keys live, and lets you rebind them directly in `F9` edit mode. Blank slots stay visible as `---`.
- **Isolated rendering**: the HUD lives in an isolated Shadow DOM host with `z-index: 2147483640`. In play mode every layer uses `pointer-events: none`, so clicks and camera movement pass straight through to the game.
- **Immediate highlights**: action badges and movement slots light up on active keys and mouse buttons and clear on keyup, `window.blur`, or a hidden tab.
- **Live edit mode (`F9`)**: drag action badges freely (positions persist as viewport percentages), click an action badge to rebind it to the next key or mouse button, or click a movement slot to bind the next key. `Escape` cancels rebinding without overwriting the old binding.
- **Guardrailed calibration panel (`F10`)**: profile management, mode switching, beginner-friendly help text beneath every control, live sliders, checkboxes, and single-profile JSON import/export.
- **Temporal aim math**: noise gate, per-axis sensitivity, ADS multiplier, normalization cap, response curve, radial anti-deadzone, EMA smoothing, and a short hold/decay window so the right stick does not snap back to zero between mouse frames.
- **Reversible Pointer Lock fix**: strips `unadjustedMovement` from `requestPointerLock` when the compatibility option is enabled, and restores the original browser methods on teardown.
- **Optional virtual gamepad**: exposes `Xbox 360 Controller (XInput STANDARD GAMEPAD)` through `navigator.getGamepads` in `aim-engine` mode. Configured movement bindings drive the left stick, mouse movement drives the right stick, and mapped keys/mouse buttons drive the standard W3C button layout.
- **Profile persistence**: profiles and calibration are stored in `localStorage`; corrupted JSON or out-of-range values fall back safely to sanitized defaults.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `F7` | Toggle Pointer Lock in `aim-engine` mode. In `overlay-only` mode it explains how to enable the aim engine. |
| `F9` | Toggle edit mode. Drag action badges to move them; click an action badge to rebind a key or mouse button; click an `L-Stick` direction slot to rebind a movement key. `Escape` cancels. |
| `F10` | Open or close the calibration panel (the close button works too). |
| `Alt+H` | Toggle HUD visibility. |

> `F8` is intentionally not bound because Better xCloud already uses it for **Mouse & Keyboard**. Turn that option off with `F8` before using xCloud AimHUD's Virtual Aim Engine. Shortcuts are ignored while a text input, textarea, or content-editable element is focused.

## Microsoft Edge / Windows Quick-Start Checklist

1. **Turn off Better xCloud Mouse & Keyboard** by pressing `F8` (or disabling it in Better xCloud's settings). Two mouse-to-stick layers at once fight each other.
2. Open the `F10` panel, set **Engine mode** to **Virtual Aim Engine** (`aim-engine`), and leave the `overlay-only` warning banner behind.
3. Click the game view or press `F7` to lock the mouse and start aiming. The telemetry panel should show `Mode: aim-engine` and `Pointer Lock: Locked`.
4. Turn off Windows **Enhance pointer precision** (Settings → Bluetooth & devices → Mouse → Additional mouse settings → Pointer Options). It adds acceleration on top of your calibrated curve.
5. Keep **hardware acceleration enabled** in Microsoft Edge (Settings → System and performance) for smooth Pointer Lock and Gamepad polling.
6. If Pointer Lock fails, jitters, or reports a lock error, toggle **Disable unadjustedMovement** in the `F10` panel and try `F7` again. Some Windows/Edge combinations reject raw `unadjustedMovement`.
7. Keep the game tab **out of Edge Sleeping Tabs** (Settings → System and performance → Optimize performance → never put Xbox Cloud Gaming to sleep). A suspended tab drops mouse events and gamepad polls.
8. Check **Live Aim Telemetry** in `F10` while testing: you should see mouse events per second rise when moving the mouse and stick values respond in `aim-engine` mode.

### Blank profiles vs. the FPS WASD preset

- **New profiles start blank**: every action badge starts as `---` with no key assigned, and `moveBindings` starts empty. Click **Clear all keys** at any time to return the active profile to blank.
- **Load FPS preset (WASD)** one-click fills standard FPS action bindings and `WASD` movement while keeping the active profile's `id`, `name`, `mode`, and calibrated aim settings. D-pad slots stay blank.
- Default FPS preset action bindings: `Space` → A, `Left Ctrl` → B, `R` → X, `Q` → Y, `E` → RB, `Left Shift` → LB, `Right Mouse` → LT, `Left Mouse` → RT, `Tab` → View, `Esc` → Menu, `F` → RS, `C` → LS. Movement: `W` up, `S` down, `A` left, `D` right.
- The default profile is blank (no pre-assigned arrow keys or movement keys); use **Load FPS preset (WASD)** if you want a familiar FPS layout instantly.

## Modes

### Overlay + Pointer Lock Fix (`overlay-only`, default)

- Shows the HUD and movement cluster, and tracks active keys/mouse buttons strictly for badge highlights.
- Leaves `navigator.getGamepads` untouched.
- Keeps the Pointer Lock compatibility fix available for other scripts or games.
- The aim sliders do **not** control mouse aiming in this mode; the `F10` panel shows a warning banner with the `F8` → `aim-engine` → `F7` steps.

### Virtual Aim Engine (`aim-engine`)

- Patches `navigator.getGamepads` while active and exposes a standard virtual Xbox 360 controller; dispatches `gamepadconnected` and `gamepaddisconnected` when toggling modes.
- Configured movement bindings (for example `WASD` from the preset) drive the virtual left stick, normalized diagonally. Empty bindings never trigger.
- Mouse movement captured under Pointer Lock drives right-stick axes `2`/`3` through the temporal aim pipeline (`stepAimState`). `Smoothing` blends successive inputs; `Hold time (ms)` keeps the last push decaying smoothly between mouse events instead of snapping to zero.
- Bound keys and mouse buttons drive buttons `0..15` using the W3C Standard Gamepad index layout; slot `16` stays reserved/unpressed.
- Holding `LT` (bound to right mouse by default in the FPS preset) marks the controller as aiming down sights and applies the ADS multiplier.
- Clicking the game view requests Pointer Lock on demand; `F7` toggles it. Press `Escape` to release it or use the browser's pointer-lock exit.
- Bound keys and right-click are intercepted outside HUD controls while in this mode so the game does not receive duplicate input.

## Calibration Guide (`F10`)

Open the calibration panel with `F10`. Every change is saved and applied live, and each control includes a short plain-English explanation in the panel.

| Setting | What it does in plain English |
| --- | --- |
| **Engine mode** | `Overlay + Pointer Lock Fix` only shows the HUD and fixes mouse locking. `Virtual Aim Engine` turns mouse movement into the right stick so the aim sliders take effect. |
| **Sensitivity X** | Left/right turning speed. Higher = faster turn; lower = slower, more precise turn. |
| **Sensitivity Y** | Up/down look speed. Higher = faster look; lower = steadier vertical aim. |
| **ADS Multiplier** | Aim speed while holding aim (LT / right mouse). Lower = steadier aim; higher = faster aim while zoomed. |
| **Anti-deadzone** | Minimum push sent to the game so tiny mouse moves are not ignored. Raise if slow movement does nothing; lower if the camera jumps. |
| **Noise gate** | Ignores tiny accidental jitter when your hand rests still. Raise if the camera shakes while still; lower if very slow drags drop out. |
| **Response curve** | Changes the feel of small moves and fast flicks. Higher = calmer small moves and faster big flicks; `1` = straight/linear. |
| **Max delta** | Fastest mouse flick mapped to full stick speed. Lower = reaches full turn speed sooner; higher = needs bigger swipes. |
| **Smoothing** | Blends mouse frames for a steadier camera. Higher = smoother feel with a little more lag; `0` = instant raw feel. Range `0..0.95`. |
| **Hold time (ms)** | How long the last aim push lingers between mouse updates so movement does not stutter back to zero. Raise slightly if aiming feels choppy; lower if it keeps drifting after you stop. Range `0..120` ms. |
| **Disable unadjustedMovement** | Turns off Chromium's raw-input Pointer Lock option when Edge or Windows makes the mouse jitter or fail to lock. |
| **HUD visible** | Shows or hides the on-screen key labels. Same as pressing `Alt+H`. |
| **HUD opacity** | Fades the on-screen key labels. Higher = clearer; lower = more see-through. |

Values from legacy v0.1.0 profiles that lack `smoothing` or `holdMs` automatically adopt safe defaults (`0.25` and `24` ms).

## Live Aim Telemetry

Open `F10` to see the **Live Aim Telemetry** section. It polls about 10 times per second (~100 ms) **only while the panel is open** and stops immediately when the panel closes.

| Field | Meaning |
| --- | --- |
| **Mode** | Active engine mode: `overlay-only` or `aim-engine`. |
| **Pointer Lock** | `Locked` when the game view currently holds Pointer Lock, otherwise `Unlocked`. |
| **Lock error** | `None` or the plain-English message captured from the browser's `pointerlockerror` event (or a rejected request). |
| **Mouse events/s** | Number of mouse-move events received during the last second while locked. `0` means the mouse is not reaching the page. |
| **Raw dx / dy** | Latest raw horizontal and vertical mouse movement values reported by the browser. |
| **Stick X / Y** | Current virtual right-stick output after noise gate, sensitivity, ADS, response curve, anti-deadzone, smoothing, and hold/decay. |
| **Virtual gamepad injected** | `Yes` when the virtual `Xbox 360 Controller (XInput STANDARD GAMEPAD)` is being exposed to the game; `No` in `overlay-only` mode. |
| **unadjustedMovement stripped** | `Yes` once the compatibility patch has stripped `unadjustedMovement` from a Pointer Lock request. |

## Profiles and HUD Editing

- The calibration panel includes a profile selector plus **Clear all keys**, **Load FPS preset (WASD)**, **New**, **Duplicate**, **Delete**, **Reset Badge Positions**, **Export JSON**, and **Import JSON**.
- **Clear all keys** blanks every action badge (`keyCode: ''`, `label: '---'`) and clears all four movement bindings on the active profile.
- **Load FPS preset (WASD)** copies the preset's action badges and `WASD` movement bindings onto the active profile while preserving its `id`, `name`, `mode`, and calibrated `aim` values.
- Imported profiles are sanitized: bad enum values fall back to defaults, numbers are clamped to valid ranges, missing badges are restored from blank defaults, and duplicate IDs are replaced with a fresh ID. Legacy v0.1.0 data with valid key bindings keeps those bindings.
- `Reset Badge Positions` restores default viewport percentages while keeping your custom key and mouse bindings.
- `F9` edit mode exposes the four movement slots (`Up`, `Down`, `Left`, `Right`) in the `L-Stick / Move` cluster. Click a slot, press the key you want, or press `Escape` to cancel. Changes save immediately and apply live to the overlay and gamepad bridge.

## Installation

### Option A: Install from GitHub Releases (recommended)

1. Install [Tampermonkey](https://www.tampermonkey.net/) in a Chromium-based browser such as Microsoft Edge.
2. Download the `v0.2.0` userscript asset: [`xcloud-aimhud.user.js`](https://github.com/sena-mp4/xcloud-aimhud/releases/latest/download/xcloud-aimhud.user.js) (or open the [Releases](https://github.com/sena-mp4/xcloud-aimhud/releases) page and pick the `xcloud-aimhud.user.js` asset from Release `v0.2.0`).
3. Tampermonkey opens its install screen; confirm the install. The script targets `https://www.xbox.com/*/play/*` and `https://xbox.com/play/*`.
4. Open an Xbox Cloud Gaming play page (for example `https://www.xbox.com/en-US/play`), start a stream, and follow the Microsoft Edge / Windows quick-start checklist above.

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
│  ├─ build.mjs              # esbuild IIFE bundler + dynamic ==UserScript== header
│  └─ verify-sync.mjs        # clean-tree, tracked-artifact, origin, and HEAD === origin/main gate
├─ src/
│  ├─ main.ts                # idempotent boot, shortcuts, telemetry polling wiring, profile orchestration
│  ├─ core/
│  │  ├─ aim-math.ts         # computeStickVector + temporal stepAimState (EMA smoothing, hold/decay)
│  │  ├─ gamepad-bridge.ts   # virtual gamepad, Pointer Lock patch, moveBindings, telemetry
│  │  ├─ profile-store.ts    # persistence, sanitization, blank defaults, createFpsWasdPreset()
│  │  └─ types.ts            # shared contracts, MoveBindings, AimTelemetry, defaults
│  └─ hud/
│     ├─ overlay.ts          # Shadow DOM action badges, L-Stick/Move cluster, drag/rebind edit mode
│     └─ settings-panel.ts   # plain-English F10 panel, banner, live telemetry, sliders, profile actions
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

The build reads `version` from `package.json` and injects it into the `@version` tag of the generated `==UserScript==` header, keeping `package.json` and `dist/xcloud-aimhud.user.js` synchronized. The bundle matches `https://www.xbox.com/*/play/*` and `https://xbox.com/play/*` without depending on Better xCloud internal DOM selectors.

Run `npm run verify:sync` after pushing `main` to prove that the working tree is clean, no `dist/`/`node_modules/`/`.env*` files are tracked, `origin` points to GitHub, and local `HEAD` matches remote `origin/main`.

## Versioning and Releases

- Releases follow semantic versioning (`MAJOR.MINOR.PATCH`) and are tagged as `vX.Y.Z`; the current release is `v0.2.0`.
- Each task is committed with a conventional commit message; compiled `dist/` output stays out of the repository.
- On a release tag, `dist/xcloud-aimhud.user.js` is attached to the GitHub Release so any PC can install or update the userscript with one download.
- Release history: `v0.1.0` (Phase 1 MVP), `v0.2.0` (temporal aim hold/decay, telemetry, plain-English UI, blank/preset profiles, editable movement slots).

## Phase 2 Roadmap

Phase 2 remains reserved for a future cycle. If Microsoft Edge and browser Pointer Lock still cap aim quality after checking the live telemetry (for example low event rate, lock errors, or browser-level smoothing), the next step is a native Windows companion app with virtual controller integration (VIIPER). The browser userscript remains the lightweight Phase 1 delivery.

## Notes

- Xbox Cloud Gaming's page structure can change over time; the script avoids fragile selectors and only relies on standard DOM, Pointer Lock, and Gamepad APIs.
- If the HUD is hidden, press `Alt+H` to bring it back. If the calibration panel is open, `F10` or its close button dismisses it.
- `F8` is reserved for Better xCloud; xCloud AimHUD never binds it.
