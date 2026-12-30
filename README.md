# xCloud AimHUD

A BlueStacks-style Xbox key HUD and a calibratable mouse aim engine for Xbox Cloud Gaming in the browser.

## Overview

xCloud AimHUD is a zero-runtime-dependency userscript for desktop Chromium browsers. It pairs Xbox controller buttons with keyboard, mouse, wheel, and modifier-chord bindings in an isolated Shadow DOM overlay, and optionally turns mouse movement into a standard virtual Xbox stick with a smooth, calibrated aim engine.

**v0.5.0** is the mega update that turns v0.4.0 into a complete aiming and HUD toolkit:

- **Aim Engine 2.0**: dt-aware **One Euro Filter** (`1€ Filter`), a **soft-knee anti-deadzone** ramp, **Circular / Axial deadzone** shapes, **ADS Boost up to 2.50x** (and down to 0.25x) with optional **ADS Anti-deadzone** and **Hold / Toggle ADS**, a short default plateau hold (`16 ms`) with a crisp `10 ms` tail decay, and a Right Stick / Left Stick mouse target option.
- **Precise modifier chords and combos**: `Ctrl+1`, `Alt+2`, `Shift+E`, `Ctrl+Alt+1`, and more, resolved by specificity so a chord suppresses its plain base key and never fires both at once. Every Xbox button supports extra bindings (`+ Add Combo`), `Mouse4` / `Mouse5`, `WheelUp` / `WheelDown` (~70 ms virtual pulses), per-binding `Toggle`, and a **Walk / Stealth** L-Stick modifier key.
- **3 customizable HUD layouts**: **BlueStacks Floating** badges + L-Stick cluster, **Corner Fighter + Input History** with live glowing tiles and a scrolling fighting-game input strip, and a **Live Xbox Controller SVG** diagram with mapped key badges, glowing buttons/triggers, and moving thumbsticks. Includes button scale (`0.6x-1.8x`), opacity, 4 screen corners, 5 color themes, and 3 button shapes.
- **Dynamic 5-tab F10 dashboard**: **Aim** (presets, save/rename/delete custom presets, Live Stick Radar, interactive Response Curve graph, Basic and Advanced controls), **Keys & Combos**, **HUD & Style**, **Profiles** (inline rename, New/Duplicate/Delete, auto-switch by game URL, JSON import/export), and **Diagnostics** (12 live rows). Polling runs only while `F10` is open.
- **Full backward compatibility**: saved `localStorage` profiles from v0.1.0-v0.4.0 are sanitized and upgraded automatically; `tsconfig.json`, `scripts/build.mjs`, and `scripts/verify-sync.mjs` are unchanged, and all six `@match` routes (including slashless `https://www.xbox.com/pt-BR/play`) remain intact.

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

## Installation

### Option A: Install from GitHub Releases (recommended)

1. Install [Tampermonkey](https://www.tampermonkey.net/) in a Chromium-based browser such as Microsoft Edge.
2. Download the `v0.5.0` userscript asset: [`xcloud-aimhud.user.js`](https://github.com/sena-mp4/xcloud-aimhud/releases/download/v0.5.0/xcloud-aimhud.user.js) (or open the [Releases](https://github.com/sena-mp4/xcloud-aimhud/releases) page and pick the `xcloud-aimhud.user.js` asset from Release `v0.5.0`).
3. Tampermonkey opens its install screen; confirm the install. The script matches the six routes listed under **Supported `@match` Routes**.
4. Open `https://www.xbox.com/pt-BR/play` (or another supported play URL), start a stream, and follow the Microsoft Edge / Windows checklist below.

### Option B: Build and install from source

```bash
npm install
npm run typecheck
npm test
npm run build
npm run verify:sync
```

Then drag `dist/xcloud-aimhud.user.js` into the browser, or open Tampermonkey -> **Utilities** -> **Import from file**, or create a new script and paste the generated file. Re-run `npm run build` after changing the source.

## Shortcuts

| Shortcut | Action |
| --- | --- |
| `F7` | Toggle Pointer Lock in `aim-engine` mode. In `overlay-only` mode it explains how to enable the aim engine. |
| `F9` | Toggle HUD edit mode. Drag BlueStacks badges to move them; click any badge or corner tile to rebind a key, mouse button, wheel pulse, or chord (`Ctrl+1`). `Backspace`/`Delete` clears while recording; `Escape` cancels. |
| `F10` | Open or close the 5-tab dashboard (the close button works too). |
| `Alt+H` | Toggle HUD visibility. |

> `F8` is intentionally not bound because Better xCloud already uses it for **Mouse & Keyboard**. Turn that option off with `F8` before using xCloud AimHUD's Virtual Aim Engine. Shortcuts are ignored while a text input, textarea, content-editable element, or a binding recorder is active.

## Microsoft Edge / Windows Checklist

1. **Turn off Better xCloud Mouse & Keyboard** by pressing `F8` (or disabling it in Better xCloud's settings). Two mouse-to-stick layers at once fight each other.
2. Open the `F10` panel, set **Engine mode** to **aim-engine** (Virtual Aim Engine), and leave the `overlay-only` warning banner behind.
3. Click the game view or press `F7` to lock the mouse and start aiming. The diagnostics summary should show `Mode: aim-engine` and `Lock: Locked`.
4. Turn off Windows **Enhance pointer precision** (Settings -> Bluetooth & devices -> Mouse -> Additional mouse settings -> Pointer Options). It adds acceleration on top of your calibrated curve.
5. Keep **hardware acceleration enabled** in Microsoft Edge (Settings -> System and performance) for smooth Pointer Lock and Gamepad polling.
6. If Pointer Lock fails, jitters, or reports a lock error, open **Advanced Settings** in `F10`, toggle **Disable unadjustedMovement**, and try `F7` again. Some Windows/Edge combinations reject raw `unadjustedMovement`.
7. Keep the game tab **out of Edge Sleeping Tabs** (Settings -> System and performance -> Optimize performance -> never put Xbox Cloud Gaming to sleep). A suspended tab drops mouse events and gamepad polls.
8. Check **Live Aim Diagnostics** in the `Diagnostics` tab: `Event source` should show `pointerrawupdate` on secure Edge pages (or `mousemove` as fallback), `Peak stick (1s)` should approach `1.00` during strong swipes, `Poll dt (ms)` should reflect your polling cadence, and `ADS active` should switch to `Yes` while aiming down sights.

## The `F10` Dashboard (5 Tabs)

The dashboard header shows `xCloud AimHUD v0.5.0`, the active profile selector, and a live status pill (`aim-engine` / `overlay-only` plus `Locked` / `Unlocked`).

### Tab 1 - Aim

- **Engine mode** selector with a prominent 3-step warning banner (`F8` -> `aim-engine` -> `F7`) while in `overlay-only` mode.
- **Aim Feel Presets** chips for all seven built-in presets plus your custom presets, with **+ Save Current as Preset**, inline **Rename**, and **Delete** on custom presets. Presets change mouse aim feel only; mapped keys are never overwritten.
- **Live Visuals** row: side-by-side **Live Stick Radar** (120x120, circular or axial boundary, anti-deadzone ring, live dot and numeric readout) and the interactive **Response Curve** SVG graph (Hipfire solid + ADS dashed), redrawn as sliders move.
- **Basic Controls**: **Turn Speed**, **ADS Speed / Boost** (`0.25x` to `2.50x`; above `1.0x` boosts aim speed while zooming to fix slow Xbox ADS), **Stuck-Camera Fix (Anti-deadzone)**, **Smoothness (1€ Filter)**, and **ADS Mode** (`Hold` / `Toggle`).
- **Advanced Settings** (collapsed `<details>`): **Sensitivity X**, **Sensitivity Y**, **ADS Anti-deadzone**, **Deadzone Shape** (`Circular` / `Axial`), **Noise gate**, **Response curve**, **Max delta**, **Hold time (ms)**, **Mouse Stick Target** (`Right Stick` / `Left Stick`), and **Disable unadjustedMovement**.

### Tab 2 - Keys & Combos

- Quick actions: **Load FPS preset (WASD)** and **Clear all keys** (clears action bindings, combos, movement, and the Walk key).
- Clean list of all 16 Xbox buttons with a primary binding slot, **+ Add Combo** extra bindings, click-to-capture chord recorder, clear `x` buttons, and per-binding **Toggle** checkboxes.
- Chord recording accepts a single key, `MouseLeft` / `MouseMiddle` / `MouseRight` / `Mouse4` / `Mouse5`, `WheelUp` / `WheelDown`, or a modifier chord (`Ctrl+1`, `Alt+2`, `Shift+E`, ...). Standalone modifier presses are ignored until the main key arrives; `Backspace`/`Delete` clears; `Escape` cancels.
- **Movement & Walk**: clickable rebind slots for `L-Stick Up / Down / Left / Right`, a **Walk / Stealth Key** slot, and the **Walk Speed (%)** slider (`20%` to `85%`, default `45%`).

### Tab 3 - HUD & Style

- 3 visual mode cards: **BlueStacks Floating**, **Corner Fighter + History**, and **Xbox Controller SVG**.
- **Button Size** (`0.6x` to `1.8x`), **HUD Opacity**, **HUD Visible**, and **Show Fighting Input History**.
- **Screen Corner** selector (`Top-Left`, `Top-Right`, `Bottom-Left`, `Bottom-Right`).
- **Color Theme** swatches: `Xbox Neon`, `Cyber Cyan`, `Crimson Arcade`, `Stealth Mono`, `Amber Gold`.
- **Button Shape**: `Rounded`, `Pill`, `Square`.

### Tab 4 - Profiles

- Inline **Profile name** input + **Save** button.
- **New (Blank)**, **Duplicate**, **Delete** (disabled when only one profile exists), and **Reset Badge Positions**.
- **Auto-Switch by Game URL** input (`matchUrlSlug`, for example `halo-infinite` or `resident-evil`) with a plain-English hint. When the current page URL contains the text (case-insensitive), that profile is activated automatically, including on bootstrap and SPA navigation.
- **Export JSON** and **Import JSON** for one sanitized profile at a time.

### Tab 5 - Diagnostics

Compact summary bar plus the full 12-row **Live Aim Diagnostics** table:

| Field | Meaning |
| --- | --- |
| **Mode** | Active engine mode: `overlay-only` or `aim-engine`. |
| **Pointer Lock** | `Locked` when the game view holds Pointer Lock, otherwise `Unlocked`. |
| **Lock error** | `None` or the plain-English message captured from `pointerlockerror` / a rejected request. |
| **Mouse events/s** | Raw pointer or mouse events received during the last second while locked. |
| **Raw dx / dy** | Latest extracted horizontal and vertical delta from the active pointer listener. |
| **Stick X / Y** | Current virtual stick output after the aim pipeline. |
| **Virtual gamepad injected** | `Yes` when the virtual `Xbox 360 Controller (XInput STANDARD GAMEPAD)` is exposed; `No` in `overlay-only` mode. |
| **unadjustedMovement stripped** | `Yes` once the compatibility patch stripped `unadjustedMovement` from a Pointer Lock request. |
| **ADS active** | `Yes` when the latest poll passed the live aim-down-sights state to the aim engine. |
| **Event source** | `pointerrawupdate` on supported secure-context pages or `mousemove` as the fallback. |
| **Peak stick (1s)** | Highest stick magnitude in the rolling last second, clamped to `[0, 1]`. |
| **Poll dt (ms)** | Most recent interval between stick polls in milliseconds. |

Polling and the Live Stick Radar update about 15 times per second **only while `F10` is open** and stop immediately when the panel closes or is destroyed. The live HUD loop (`corner-fighter` history and `xbox-svg` sticks/triggers) runs at about 30 Hz only while the HUD is visible and one of those two modes is active.

## HUD Modes

### BlueStacks Floating (`bluestacks`, default)

- Draggable action badges for all 16 Xbox buttons, displaying formatted chord labels (`Ctrl+1`, `Alt+2`, `Mouse4`, `WheelUp`).
- Compact `L-Stick / Move` cross with live movement key highlights.
- In `F9` edit mode: drag badges to reposition them (viewport percentages persist), click a badge or movement slot to rebind. Chord capture supports `Ctrl+1`, `Alt+2`, etc.; `Backspace`/`Delete` clears; `Escape` cancels.

### Corner Fighter + Input History (`corner-fighter`)

- Compact glowing button cluster anchored to the selected screen corner; mapped tiles light up vividly when pressed (chord-aware in both engine modes).
- Fighting-game **Input History** strip (toggled by **Show Fighting Input History**) scrolling the recent presses with Xbox button badge + combo label + live duration in milliseconds (for example `Y  Ctrl+1  140ms`). The buffer keeps the last 14 presses.

### Xbox Controller SVG (`xbox-svg`)

- Live inline SVG Xbox controller diagram (`viewBox="0 0 420 270"`) anchored to the selected screen corner and scaled by **Button Size**.
- Shows mapped key/combo badges for triggers, bumpers, D-pad, View/Menu, A/B/X/Y, L-Stick, and R-Stick; blank bindings render as dim dots instead of clutter.
- Glowing pressed buttons/triggers and smooth moving L-Stick/R-Stick dots, updated by toggling classes and transforms without rebuilding the SVG.

### Visual Customization

- **Button Size**: `0.6x` to `1.8x`.
- **HUD Opacity**, **HUD Visible** (also `Alt+H`).
- **Screen Corner**: `top-left`, `top-right`, `bottom-left`, `bottom-right`.
- **Themes**: `xbox-neon`, `cyber-cyan`, `crimson-arcade`, `stealth-mono`, `amber-gold`.
- **Button Shape**: `rounded`, `pill`, `square`.
- In play mode every HUD layer keeps `pointer-events: none`; only the `F10` panel and `F9` edit controls accept input.

## Aim Engine 2.0

### Frame Normalization and One Euro Filter

- Incoming deltas are normalized to a 60 Hz (`16.67 ms`) reference using `effectiveDt = clamp(dtMs, 6, 50)`, with `scale = 1` when `dtMs <= 0`. Raising the lower clamp from `4 ms` to `6 ms` stops `5.5 ms` Edge polls from inflating deltas ~3x into hard snaps.
- When `smoothing <= 0`, the filter is bypassed for instant raw output.
- When `smoothing > 0` (`0..0.95`), the target stick vector passes through a **One Euro Filter**:
  - `minCutoff = lerp(18, 1.4, smoothing)`
  - `beta = lerp(1.2, 0.35, smoothing)`
  - derivative cutoff `dCutoff = 2.0`
  - `alpha(cutoff, dt) = 1 / (1 + 1 / (2 * PI * cutoff * dt))`
  - Steady micro-aim stays smooth, while fast flicks raise the cutoff automatically with minimal lag.
- Deterministic plateau hold across `holdMs` (default `16 ms` when omitted, clamped `0..120`) is followed by a crisp `10 ms` linear tail decay. With `holdMs = 0`, output zeros immediately when no new movement arrives.

### Soft-Knee Anti-deadzone and Deadzone Shapes

- The lower `18%` of normalized input magnitude ramps smoothly from `0` up to the anti-deadzone floor (`edge = ad + (1 - ad) * 0.18`, eased with `smoothstep`), so tiny hand movements glide in instead of jumping abruptly from `0` to `0.24`.
- Medium and fast inputs keep the classic `antiDeadzone + (1 - antiDeadzone) * u` curve and reach `1.00` at full deflection.
- **Circular** deadzone uses one radial boundary around the stick. **Axial** deadzone applies the same soft-knee curve independently per axis for quicker straight pans. Outputs are finite, clamped to `[-1, 1]`, and never `-0`.

### ADS Boost, ADS Anti-deadzone, and Hold/Toggle ADS

- `adsMultiplier` accepts `0.25` to `2.50`. Values above `1.0` boost aim speed while holding `LT` to cancel the console game's built-in ADS slowdown; values below `1.0` slow zoomed aim.
- `adsAntiDeadzone` (optional) overrides `antiDeadzone` only while `isAds` is true, falling back to `antiDeadzone` when unset.
- `ADS Mode` = `Hold` keeps `LT` active only while held. `ADS Mode` = `Toggle`, or a per-binding `Toggle`, flips ADS on/off on each press and resets cleanly on blur, pointer unlock, or mode switch.
- `Mouse Stick Target` routes the mouse vector to the Right Stick (default, `axes[2]/axes[3]`) or Left Stick (`axes[0]/axes[1]`, combining with movement; fallback is `right`).

### Pointer Capture and Telemetry

- Prefers `pointerrawupdate` in secure contexts and sums `getCoalescedEvents()` deltas, falling back to `mousemove` without ever counting both streams.
- Mouse buttons `0..4` map to `MouseLeft`, `MouseMiddle`, `MouseRight`, `Mouse4`, `Mouse5`.
- `WheelUp` (`deltaY < 0`) and `WheelDown` (`deltaY > 0`) trigger clean `70 ms` virtual button pulses.
- `Walk / Stealth Key` scales Left Stick movement axes by `walkSpeed` (clamped `0.2..0.85`, default `0.45`) while held.

## Keys, Combos, and Presets

### Chord Resolution

Bindings are resolved when a main key, mouse button, or wheel pulse is pressed. All candidates matching the key whose required modifiers are held are sorted by modifier count descending (`Ctrl+Alt+1` > `Ctrl+1` > plain `1`). Only the highest-specificity binding (or equal-specificity bindings) activates, so a `Ctrl+1 -> Y` chord suppresses plain `1 -> A`. The binding stays latched to the main key until that key is released, so releasing `Ctrl` before `1` keeps `Y` held cleanly and never misfires `A`.

### Aim Feel Presets (v0.5.0)

Built-in presets never modify mapped keys. **Load FPS preset (WASD)** changes only key bindings (`badges` + `moveBindings`) and preserves the calibrated aim.

| Preset | Label | Sensitivity X / Y | ADS | Anti-deadzone | Noise gate | Curve | Max delta | Smoothing | Hold ms | Deadzone |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `fps` | FPS Snappy | `2.0 / 1.75` | `1.20` | `0.22` | `0.15` | `1.0` | `18` | `0.15` | `14` | `circular` |
| `fps-tactical` | FPS Tactical (Precision) | `1.55 / 1.35` | `1.05` | `0.20` | `0.20` | `1.12` | `22` | `0.28` | `16` | `circular` |
| `rpg` | RPG / Third-Person | `1.65 / 1.45` | `1.10` | `0.20` | `0.18` | `1.05` | `20` | `0.22` | `18` | `circular` |
| `survival-horror` | Survival Horror (Steady + ADS Boost) | `1.45 / 1.25` | `1.25` | `0.22` | `0.20` | `1.10` | `22` | `0.25` | `18` | `circular` |
| `rts` | RTS / Strategy (Quick Pan) | `2.1 / 2.1` | `1.0` | `0.18` | `0.10` | `0.95` | `16` | `0.05` | `12` | `axial` |
| `fighting` | Fighting / Action | `1.6 / 1.4` | `1.0` | `0.18` | `0.20` | `1.0` | `20` | `0.15` | `14` | `circular` |
| `custom` | Custom Baseline | `1.75 / 1.55` | `1.10` | `0.20` | `0.15` | `1.02` | `20` | `0.18` | `16` | `circular` |

`Custom Baseline` restores the responsive default aim feel. New blank profiles and **Load FPS preset (WASD)** use the same baseline plus default HUD style (`bluestacks`, `bottom-left`, `1.0x`, `xbox-neon`, `rounded`, history on) and `walkSpeed: 0.45`. Manual tweaks that match no preset show `Active feel: Custom (manual tuning)`. Custom presets saved from the current aim can be renamed or deleted inline and are stored in `customAimPresets`.

### Default FPS WASD Key Layout

`Space -> A`, `Left Ctrl -> B`, `R -> X`, `Q -> Y`, `E -> RB`, `Left Shift -> LB`, `Right Mouse -> LT`, `Left Mouse -> RT`, `Tab -> View`, `Esc -> Menu`, `F -> RS`, `C -> LS`; movement: `W` up, `S` down, `A` left, `D` right. D-pad slots stay blank until you bind them. New profiles start completely blank (action badges `---`, no movement, no combos) and the Walk key is unbound by default.

## Profiles and JSON

- Profiles, aim calibration, HUD style, combo bindings, walk settings, `customAimPresets`, and URL auto-switch slugs persist in `localStorage` under `xcloud-aimhud.profile-store.v1`.
- Sanitization clamps `adsMultiplier` to `[0.25, 2.50]`, `buttonScale` to `[0.6, 1.8]`, `walkSpeed` to `[0.2, 0.85]`, repairs malformed `modifiers` / `extraBindings` / `hudStyle` / `customAimPresets`, and restores missing fields from the v0.5.0 baseline. Any v0.1.0-v0.4.0 JSON imports cleanly without data loss.
- Corrupted JSON or out-of-range values fall back safely to sanitized defaults; duplicate IDs are replaced with a fresh ID.

## Project Structure

```text
xcloud-aimhud/
|-- scripts/
|   |-- build.mjs              # esbuild IIFE bundler + dynamic ==UserScript== header with 6 @match routes
|   `-- verify-sync.mjs        # clean-tree, tracked-artifact, origin, and HEAD === origin/main gate
|-- src/
|   |-- main.ts                # boot, shortcuts, URL auto-switch watcher, live HUD loop, host wiring
|   |-- core/
|   |   |-- aim-math.ts        # One Euro Filter, soft-knee anti-deadzone, ADS Boost, hold/decay
|   |   |-- gamepad-bridge.ts  # virtual gamepad, Pointer Lock patch, chords, wheel pulses, live HUD state
|   |   |-- profile-store.ts   # persistence, 7 presets, custom preset CRUD, rename, URL matching, sanitize
|   |   `-- types.ts           # shared contracts: HUD style, chords, aim config, live HUD state
|   `-- hud/
|       |-- overlay.ts         # Shadow DOM: 3 HUD layouts, themes, scale, F9 chord rebind
|       |-- xbox-svg.ts        # live inline Xbox controller SVG builder/updater
|       |-- aim-visuals.ts     # F10 Live Stick Radar + interactive Response Curve SVG
|       `-- settings-panel.ts  # 5-tab F10 dashboard, presets, combos, style, profiles, diagnostics
|-- tests/
|   |-- aim-math.test.ts
|   |-- gamepad-bridge.test.ts
|   `-- profile-store.test.ts
|-- package.json
|-- tsconfig.json
`-- README.md
```

`node_modules/` and `dist/` are ignored by Git. Compiled artifacts are attached to GitHub Releases instead of being committed.

## Development

Requirements: Node.js 22 or newer and npm.

```bash
npm install
npm run typecheck   # tsc --noEmit (strict TypeScript)
npm test            # vitest run (Node environment, 3 files, no jsdom)
npm run build       # bundles dist/xcloud-aimhud.user.js
npm run verify:sync # fails if the tree is dirty, artifacts are tracked, or HEAD != origin/main
```

The stack is TypeScript (`strict: true`), esbuild for a single IIFE userscript bundle, and Vitest for unit tests. Runtime dependencies are zero; `devDependencies` are limited to `typescript`, `esbuild`, and `vitest`.

The build reads `version` from `package.json` and injects it into the `@version` tag of the generated `==UserScript==` header, keeping `package.json` and `dist/xcloud-aimhud.user.js` synchronized. `tsconfig.json`, `scripts/build.mjs`, and `scripts/verify-sync.mjs` are intentionally kept untouched from the verified setup.

Run `npm run verify:sync` after pushing `main` to prove that the working tree is clean, no `dist/`/`node_modules/`/`.env*` files are tracked, `origin` points to GitHub, and local `HEAD` matches remote `origin/main`.

## Versioning and Releases

- Releases follow semantic versioning (`MAJOR.MINOR.PATCH`) and are tagged as `vX.Y.Z`; the current release is `v0.5.0`.
- Each task is committed with a conventional commit message; compiled `dist/` output stays out of the repository.
- On a release tag, `dist/xcloud-aimhud.user.js` is attached to the GitHub Release so any PC can install or update the userscript with one download.
- Release history: `v0.1.0` (Phase 1 MVP), `v0.2.0` (temporal aim hold/decay, telemetry, plain-English UI, blank/preset profiles, editable movement slots), `v0.3.0` (slashless pt-BR and locale `@match` coverage, faster aim defaults, genre presets, Basic/Advanced F10 panel, compact diagnostics), `v0.4.0` (plateau hold, 16 ms tail decay, `dtMs` frame-rate normalization, `pointerrawupdate`/coalesced capture with `mousemove` fallback, expanded Full Diagnostics), `v0.5.0` (Aim Engine 2.0 with One Euro Filter, soft-knee anti-deadzone, Circular/Axial deadzone, ADS Boost up to 2.5x with ADS Anti-deadzone and Hold/Toggle ADS, modifier chords/combos with base-key suppression, Mouse4/Mouse5, scroll wheel pulses, Walk/Stealth L-Stick modifier, 3 customizable HUD layouts with 5 themes and button scaling, 5-tab F10 dashboard with Live Stick Radar, interactive Response Curve graph, renameable custom presets and profiles, auto-switch by URL).

## Phase 2 Roadmap

Phase 2 remains reserved for a future cycle. Test `v0.5.0` on Microsoft Edge at `https://www.xbox.com/pt-BR/play` and check the `Diagnostics` tab first (`Event source`, `ADS active`, `Peak stick (1s)`, `Poll dt (ms)`). If browser Pointer Lock still limits aim quality after the One Euro Filter, soft-knee anti-deadzone, ADS Boost, plateau hold, tail decay, frame-rate normalization, and raw pointer capture (for example low event rate, lock errors, or browser-level smoothing), the next step is a native Windows companion app with virtual controller integration (VIIPER). The browser userscript remains the lightweight Phase 1 delivery.

## Notes

- Xbox Cloud Gaming's page structure can change over time; the script avoids fragile selectors and only relies on standard DOM, Pointer Lock, and Gamepad APIs.
- If the HUD is hidden, press `Alt+H` to bring it back. If the dashboard is open, `F10` or its close button dismisses it.
- `F8` is reserved for Better xCloud; xCloud AimHUD never binds it.
