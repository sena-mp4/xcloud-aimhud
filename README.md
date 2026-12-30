# xCloud AimHUD

A BlueStacks-style Xbox key HUD and a calibratable mouse aim engine for Xbox Cloud Gaming in the browser.

## Overview

xCloud AimHUD is a zero-runtime-dependency userscript (Phase 1, v0.1.0) that improves Xbox Cloud Gaming on desktop Chromium browsers. It pairs Xbox controller buttons with live keyboard and mouse bindings in an isolated Shadow DOM overlay, and optionally translates mouse movement into a standard virtual Xbox right stick with fine-grained aim calibration.

The default mode is **Overlay + Pointer Lock Fix** (`overlay-only`). It leaves `navigator.getGamepads` untouched so users running Better xCloud or a real controller avoid conflicting virtual pads until they explicitly opt into **Virtual Aim Engine** (`aim-engine`).

## Features

- **BlueStacks-style key HUD**: 16 high-contrast chips pairing the Xbox button with its bound key or mouse button. Face buttons are color-coded (A green, B red, X blue, Y yellow); triggers, bumpers, stick clicks, D-pad, View, and Menu use neutral high-contrast styling.
- **Isolated rendering**: the HUD lives in an isolated Shadow DOM host with `z-index: 2147483640`. In play mode every layer uses `pointer-events: none`, so clicks and camera movement pass straight through to the game.
- **Immediate highlights**: badges light up on active keys and mouse buttons and clear cleanly on keyup, `window.blur`, or a hidden tab.
- **Live edit mode**: drag badges freely (positions persist as viewport percentages for multi-monitor portability) and click a badge to rebind it to the next key or mouse button. `Escape` cancels rebinding.
- **Calibration panel**: profile management, mode switching, live sliders, checkboxes, and single-profile JSON import/export.
- **Configurable aim math**: noise gate, per-axis sensitivity, ADS multiplier, normalization cap, response curve, and radial anti-deadzone with `[-1, 1]` output clamping.
- **Reversible Pointer Lock fix**: strips `unadjustedMovement` from `requestPointerLock` when the compatibility option is enabled, and restores the original browser methods on teardown.
- **Optional virtual gamepad**: exposes `Xbox 360 Controller (XInput STANDARD GAMEPAD)` through `navigator.getGamepads` in aim-engine mode. WASD drives the left stick, mouse movement drives the right stick, and mapped keys/mouse buttons drive the standard W3C button layout.
- **Profile persistence**: profiles and calibration are stored in `localStorage`; corrupted JSON or out-of-range values fall back safely to sanitized defaults.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `F7` | Toggle Pointer Lock in aim-engine mode. In overlay-only mode it shows a status toast explaining how to enable the aim engine. |
| `F9` | Toggle edit mode. Drag badges to move them; click a badge and press the next key or mouse button to rebind; `Escape` cancels. |
| `F10` | Open or close the calibration panel (the close button works too). |
| `Alt+H` | Toggle HUD visibility. |

> `F8` is intentionally not bound because Better xCloud already uses it. Shortcuts are ignored while a text input, textarea, or content-editable element is focused.

## Installation

### Option A: Install from GitHub Releases (recommended)

1. Install [Tampermonkey](https://www.tampermonkey.net/) in a Chromium-based browser.
2. Download the latest userscript asset: [`dist/xcloud-aimhud.user.js`](https://github.com/sena-mp4/xcloud-aimhud/releases/latest/download/xcloud-aimhud.user.js) (or open the [Releases](https://github.com/sena-mp4/xcloud-aimhud/releases) page and pick the `.user.js` asset from the latest release).
3. Tampermonkey opens its install screen; confirm the install. The script targets `https://www.xbox.com/*/play/*` and `https://xbox.com/play/*`.
4. Open an Xbox Cloud Gaming play page (for example `https://www.xbox.com/en-US/play`) and start a stream.

### Option B: Build and install from source

```bash
npm install
npm run build
```

Then either drag `dist/xcloud-aimhud.user.js` into the browser, or open Tampermonkey → **Utilities** → **Import from file**, or create a new script and paste the generated file. Re-run `npm run build` after changing the source and paste/import again.

## Modes

### Overlay + Pointer Lock Fix (`overlay-only`, default)

- Shows the HUD and tracks active keys/mouse buttons strictly for badge highlights.
- Leaves `navigator.getGamepads` untouched.
- Keeps the Pointer Lock compatibility fix available for other scripts or games.
- Recommended when using Better xCloud or a physical gamepad.

### Virtual Aim Engine (`aim-engine`)

- Patches `navigator.getGamepads` while active and exposes a standard virtual Xbox 360 controller; dispatches `gamepadconnected` and `gamepaddisconnected` when toggling modes.
- `W`, `A`, `S`, `D` drive the virtual left stick (normalized diagonally).
- Mouse movement captured under Pointer Lock drives right-stick axes `2`/`3`. Deltas are consumed per frame read and cleared, preventing runaway camera spin.
- Bound keys and mouse buttons drive buttons `0..15` using the W3C Standard Gamepad index layout; slot `16` stays reserved/unpressed.
- Holding `LT` (bound to right mouse by default) marks the controller as aiming down sights and applies the ADS multiplier.
- Clicking the game view requests Pointer Lock on demand; `F7` toggles it. Press `Escape` to release it or use the browser's pointer-lock exit.
- Bound keys and right-click are intercepted outside HUD controls while in this mode so the game does not receive duplicate input.

## Calibration Guide

Open the calibration panel with `F10`. Every change is saved and applied live.

| Setting | What it does | Tuning tip |
| --- | --- | --- |
| **Sensitivity X / Y** | Multiplies raw horizontal/vertical mouse deltas before normalization. | Lower values require larger hand movement for the same stick deflection; tune X and Y independently if you prefer asymmetric aim. |
| **ADS Multiplier** | Scales both axes while `LT` is held (right mouse by default). | Lower it below `1` for finer aim while aiming down sights. |
| **Noise Gate** | Raw mouse magnitude below this threshold outputs `{ x: 0, y: 0 }`. | Raise it just enough to remove sensor jitter or accidental micro-movements without making slow aim feel unresponsive. |
| **Max Delta** | Magnitude that maps to full stick deflection (`1.0`); larger movement saturates. | Lower it for faster flicks, raise it for more gradual full-range control with high-DPI mice. |
| **Response Curve** | Exponent applied to normalized magnitude. | Above `1` softens micro-aim for precise adjustments; `1` is linear; values closer to `0.05` make tiny inputs more aggressive. |
| **Radial Anti-deadzone** | Adds a radial floor (`0..0.9`) after the curve along the movement direction. | Just above the noise gate the output jumps to this floor, helping the game register slow aim past its own stick deadzone. Lower it if slow aim feels jumpy; raise it if slow movement is ignored. |
| **Disable `unadjustedMovement`** | When checked (default), `unadjustedMovement` is stripped from Pointer Lock requests. | Keeps Pointer Lock working on browsers or game clients that reject raw-mouse options. Uncheck it to pass raw `unadjustedMovement` through on supported setups. |
| **HUD Visible / Opacity** | Shows or hides the badge layer and controls its transparency. | Opacity affects only badges; the edit bar, settings panel, and toasts stay legible. |

Suggested starting workflow:

1. Switch **Mode** to **Virtual Aim Engine**, click the game view, and confirm Pointer Lock works (the `F7` toast confirms or explains failures).
2. Raise **Noise Gate** until stationary mouse jitter no longer moves the camera.
3. Set **Max Delta** for comfortable 180-degree turns.
4. Tune **Response Curve** and **Radial Anti-deadzone** for micro-aim, then adjust **ADS Multiplier** for aiming down sights.

## Profiles and HUD Editing

- The calibration panel includes a profile selector plus **New**, **Duplicate**, **Delete**, **Reset Badge Positions**, **Export JSON**, and **Import JSON**.
- Imported profiles are sanitized: bad enum values fall back to defaults, numbers are clamped to valid ranges, missing badges are restored from the FPS defaults, and duplicate IDs are replaced with a fresh ID.
- `Reset Badge Positions` restores default viewport percentages while keeping your custom key and mouse bindings.
- Default bindings: `WASD` left stick, `Space` → A, `Left Ctrl` → B, `R` → X, `Q` → Y, `E` → RB, `Left Shift` → LB, `Right Mouse` → LT, `Left Mouse` → RT, `Tab` → View, `Esc` → Menu, `F` → RS, `C` → LS, arrow keys → D-pad.

## Project Structure

```text
xcloud-aimhud/
├─ scripts/
│  └─ build.mjs              # esbuild IIFE bundler + dynamic ==UserScript== header
├─ src/
│  ├─ main.ts                # idempotent boot, shortcuts, profile orchestration
│  ├─ core/
│  │  ├─ aim-math.ts         # pure computeStickVector pipeline
│  │  ├─ gamepad-bridge.ts   # virtual gamepad, Pointer Lock patch, highlights
│  │  ├─ profile-store.ts    # persistence, sanitization, CRUD, JSON import/export
│  │  └─ types.ts            # shared contracts and defaults
│  └─ hud/
│     ├─ overlay.ts          # Shadow DOM badges, drag/rebind edit mode, toasts
│     └─ settings-panel.ts   # live calibration and profile panel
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
```

The stack is TypeScript (`strict: true`), esbuild for a single IIFE userscript bundle, and Vitest for unit tests. Runtime dependencies are zero; `devDependencies` are limited to `typescript`, `esbuild`, and `vitest`.

The build reads `version` from `package.json` and injects it into the `@version` tag of the generated `==UserScript==` header, keeping `package.json` and `dist/xcloud-aimhud.user.js` synchronized. The bundle matches `https://www.xbox.com/*/play/*` and `https://xbox.com/play/*` without depending on Better xCloud internal DOM selectors.

## Versioning and Releases

- Releases follow semantic versioning (`MAJOR.MINOR.PATCH`) and are tagged as `vX.Y.Z`; the current release is `v0.1.0`.
- Each task is committed with a conventional commit message; compiled `dist/` output stays out of the repository.
- On a release tag, `dist/xcloud-aimhud.user.js` is attached to the GitHub Release so any PC can install or update the userscript with one download.

## Phase 2 Roadmap

Phase 2 is intentionally left for a future cycle after real browser testing of Phase 1. It will explore a native Windows companion app with virtual controller integration (VIIPER), while the browser userscript remains the lightweight Phase 1 delivery.

## Notes

- Xbox Cloud Gaming's page structure can change over time; the script avoids fragile selectors and only relies on standard DOM, Pointer Lock, and Gamepad APIs.
- If the HUD is hidden, press `Alt+H` to bring it back. If the calibration panel is open, `F10` or its close button dismisses it.
