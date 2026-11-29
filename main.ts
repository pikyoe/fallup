// Fallup's hand-in entrypoint. Node 22, the standard library only, no build step.
//
//   node serve.ts                                         play it at http://localhost:8080
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts    assemble a hand-in locally
//
// A hand-in is three things: a copy of game/ (the whole playable page), a copy of screenshots/
// (the four real renders, in stage order, the first by name the cover), and dossier.json, which
// make.fun's vendored buildDossier derives from exactly those two folders. This file copies the
// first two, reports every screenshot stage by stage, and writes the third.

import { cpSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

/** The submission's own name and promise, and the four scenes its screenshots show. */
const FALLUP = {
  title: 'Fallup',
  description:
    'A 2D voxel sandbox on a floating island where gravity flips: mine and build below, press G to fall up onto the sky island, and collect all six sky gems without falling off the edge.',
  stages: [
    { file: '1-start.jpg', query: '?shot=start', scene: 'title screen' },
    { file: '2-play.jpg', query: '?shot=play', scene: 'gravity flipped, mining the sky-island underside' },
    { file: '3-build.jpg', query: '?shot=build', scene: 'a player-built cabin on the ground island' },
    { file: '4-end.jpg', query: '?shot=end', scene: 'the win screen with all six gems' },
  ],
} as const;

/** The caps the scorer's gate.json supplies. Only text_max_bytes shapes the dossier; the rest
 *  refuse a hand-in the grader would refuse (screenshot count and bytes, game tree size). */
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const repo = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameSource = join(repo, 'game');
const shotSource = join(repo, 'screenshots');
const gameTarget = join(output, 'game');
const shotTarget = join(output, 'screenshots');

/** Replace a copied folder rather than merging into it, so no stale file from an earlier build
 *  survives in the hand-in. Only the build output's own subfolders are touched. */
function copyFresh(source, target, label) {
  rmSync(target, { recursive: true, force: true });
  if (existsSync(source)) {
    cpSync(source, target, { recursive: true });
    console.log(`copied ${label}/ -> ${target}`);
  } else {
    mkdirSync(target, { recursive: true });
    console.warn(`main.ts: no ${label}/ to copy (${source})`);
  }
}

/** Report one screenshot stage: its size, its query, and whether it fits the cap. */
function reportStage(stage, index) {
  const path = join(shotTarget, stage.file);
  const prefix = `  ${index + 1}/${FALLUP.stages.length}  ${stage.file.padEnd(12)} ${stage.query.padEnd(12)}`;
  if (!existsSync(path)) {
    console.warn(`${prefix} MISSING — ${stage.scene}`);
    return false;
  }
  const bytes = statSync(path).size;
  const ok = bytes <= CAPS.screenshots.max_bytes;
  const limit = `${(CAPS.screenshots.max_bytes / 1024).toFixed(0)} KiB`;
  console.log(`${prefix} ${String(bytes).padStart(7)} bytes  ${ok ? 'ok' : `OVER ${limit}`}  ${stage.scene}`);
  return ok;
}

mkdirSync(output, { recursive: true });
copyFresh(gameSource, gameTarget, 'game');
copyFresh(shotSource, shotTarget, 'screenshots');

console.log('');
console.log(`${FALLUP.title} — ${FALLUP.description}`);
console.log(`screenshots (${CAPS.screenshots.max} max, ${(CAPS.screenshots.max_bytes / 1024).toFixed(0)} KiB each):`);
const stagesOk = FALLUP.stages.map(reportStage).every(Boolean);

try {
  const dossier = buildDossier(output, CAPS);
  writeFileSync(join(output, 'dossier.json'), dossier);
  console.log(`wrote ${join(output, 'dossier.json')} (${dossier.byteLength} bytes)`);
  if (!stagesOk) {
    console.error('main.ts: dossier written, but a screenshot stage is missing or over its cap.');
    process.exitCode = 1;
  }
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
