# xCloud AimHUD

BlueStacks-style Xbox key HUD and a calibratable mouse aim engine for Xbox Cloud Gaming in the browser.

## Phase 1 goals

- Show a crisp, isolated Shadow DOM overlay pairing Xbox controller buttons with live keyboard and mouse bindings.
- Offer an overlay-only mode by default so Better xCloud users avoid virtual gamepad conflicts.
- Provide an optional aim-engine mode with configurable sensitivity, ADS multiplier, radial anti-deadzone, noise gate, response curve, and a Pointer Lock `unadjustedMovement` fix.
- Ship a single dependency-free userscript bundle at `dist/xcloud-aimhud.user.js`.

## Prerequisites

- Node.js 20 or newer and npm (for building and testing from source).
- A userscript manager such as Tampermonkey in a Chromium-based browser.

## Scripts

```bash
npm install
npm run typecheck
npm test
npm run build
```

`npm run build` bundles `src/main.ts` into `dist/xcloud-aimhud.user.js` and injects the userscript header with the version from `package.json`.

## Tampermonkey installation

1. Run `npm run build` (or download the `xcloud-aimhud.user.js` asset from GitHub Releases).
2. Open the Tampermonkey dashboard and choose **Add a new script** (or drag the `.user.js` file into the browser).
3. Replace the template with the contents of `dist/xcloud-aimhud.user.js` and save.
4. Open an Xbox Cloud Gaming play page, for example `https://www.xbox.com/en-US/play`, and start a stream.

## Versioning

Releases follow semantic versioning (`MAJOR.MINOR.PATCH`) and are tagged as `vX.Y.Z` (current release: `v0.1.0`). Compiled artifacts in `dist/` stay out of Git and are attached to GitHub Releases.

## Phase 2 note

A future phase will explore a native Windows companion app and virtual controller integration (VIIPER). Phase 1 stays focused on the browser userscript.
