import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));

if (typeof pkg.version !== 'string' || !pkg.version) {
  throw new Error('package.json must define a non-empty version');
}

const banner = `// ==UserScript==
// @name         xCloud AimHUD
// @namespace    xcloud-aimhud
// @version      ${pkg.version}
// @description  BlueStacks-style Xbox key HUD and calibratable mouse aim engine for Xbox Cloud Gaming
// @match        https://www.xbox.com/pt-BR/play
// @match        https://www.xbox.com/pt-BR/play/*
// @match        https://www.xbox.com/*/play
// @match        https://www.xbox.com/*/play/*
// @match        https://xbox.com/play
// @match        https://xbox.com/play/*
// @grant        none
// @run-at       document-start
// ==/UserScript==`;

const outfile = path.join(root, 'dist', 'xcloud-aimhud.user.js');
await mkdir(path.dirname(outfile), { recursive: true });

await build({
  entryPoints: [path.join(root, 'src', 'main.ts')],
  outfile,
  bundle: true,
  format: 'iife',
  target: 'es2022',
  charset: 'utf8',
  legalComments: 'none',
  banner: { js: banner },
  logLevel: 'info',
});

console.log(`Built ${path.relative(root, outfile)} (v${pkg.version})`);
