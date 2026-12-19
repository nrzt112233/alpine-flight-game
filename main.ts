// Alpine Ridge Flight — entry hand-in (Node 22, standard library only).
// Copies this repository's game/ and screenshots/ beside this file into the
// output directory and writes /output/dossier.json with the vendored make.fun
// library, so the sealed scorer can check the entry and the judge can read it.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps for this bounty: the dossier text cap shapes the
// bytes; the rest refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; game/ over 993 files or 48 MiB in all, or
// a path under game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handIn() {
  // Refuse early, with a plain message, when a hand-in folder is missing —
  // buildDossier would refuse later, but this names the missing folder first.
  for (const dir of ['game', 'screenshots']) {
    if (!existsSync(join(here, dir))) {
      console.error(`main.ts: ${dir}/ is missing beside main.ts; nothing was written.`);
      process.exitCode = 1;
      return;
    }
  }
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  const shotNames = readdirSync(join(out, 'screenshots'))
    .filter((n) => !n.startsWith('.'))
    .sort();
  const shotBytes = shotNames.reduce(
    (sum, n) => sum + statSync(join(out, 'screenshots', n)).size, 0,
  );
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    console.error('main.ts: fix the file the message names, then run again.');
    process.exitCode = 1;
    return;
  }
  console.log(`main.ts: wrote ${out}/dossier.json (${shotNames.length} screenshots, ${shotBytes} bytes)`);
}

handIn();
