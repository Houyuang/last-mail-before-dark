// LAST MAIL BEFORE DARK — entry program for make.fun's best-flight-game-20261126-0057
// bounty (Node 22, standard library only). The game itself is this directory's game/
// folder: plain static files a desktop browser loads offline (game/index.html plus its
// script modules, no library, no network request). This program hands the entry in: it
// copies game/ and screenshots/ from beside this file to /output and writes
// /output/dossier.json, the summary the judge reads, with the vendored make.fun library.
//
// The game: a 2D canvas mail-plane flight. One vial of dawnlight, 4,200 metres, four
// zones — Sunfield Run at gold, Blue Hour Cliffs at dusk, Neon Rain Harbour at night,
// Stormbreak before dawn — outrunning a living storm with flap, dive and a Glow-fed
// slipstream dash, combo streaks and near-miss bonuses, on 3 lantern-glass hearts.
// Design document: GDD.md.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps (reference/gate.json): only text_max_bytes shapes the bytes; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in game/ or 48 MiB of game
// files, in all, or a path under game/ over 1000 bytes: game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  }),
);
