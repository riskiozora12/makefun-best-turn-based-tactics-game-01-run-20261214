// Emberfall Tactics — hand-in program (Node 22, standard library only).
//
// The game itself is the static site in game/ (index.html plus ES modules under
// game/src/, procedural canvas art and WebAudio sound, no network requests).
// This program copies game/ and screenshots/ into the output directory and
// writes dossier.json there with the vendored make.fun library, which is what
// the judge reads. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// To play locally, serve game/ with any static server, e.g.
//   npx serve game        (or: python3 -m http.server -d game)

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The output directory itself belongs to the grader: create it if needed and
// empty only its contents, never remove the directory.
mkdirSync(out, { recursive: true });
for (const entry of readdirSync(out)) {
  rmSync(join(out, entry), { recursive: true, force: true });
}

cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

// Caps from the competition gate: the dossier text is capped at 160 KiB, at most
// 4 screenshots of 256 KiB each, game/ at most 993 entries / 48 MiB, and every
// path under game/ at most 1000 UTF-8 bytes.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Emberfall Tactics handed in: dossier.json ${Buffer.byteLength(dossier)} bytes -> ${out}`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: buildDossier refuses this entry: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}
