// Apex Coast GP — the hand-in program (Node 22, standard library only).
//
// It assembles the entry in the output directory: the playable game from
// game/, the screenshots from screenshots/, and dossier.json, the summary
// the judge reads, written by the kit's vendored library. Run it locally as
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// and in the grader MAKEFUN_OUTPUT_DIR is /output. Both runs must write
// the same bytes, so the output folders are cleared before they are filled.

import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, so a local run fails exactly where the gate would:
// the dossier text cap, at most 4 screenshots of 256 KiB each, at most 993
// entries and 48 MiB under game/, and a path of at most 1000 bytes.
const dossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyFresh(source: string, target: string): void {
  if (existsSync(target)) rmSync(target, { recursive: true, force: true });
  cpSync(source, target, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
copyFresh(join(repoRoot, 'game'), join(outputDir, 'game'));
copyFresh(join(repoRoot, 'screenshots'), join(outputDir, 'screenshots'));

try {
  const dossier = buildDossier(outputDir, dossierCaps);
  writeFileSync(join(outputDir, 'dossier.json'), dossier);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${error.message}`);
    process.exitCode = 1;
  } else {
    throw error;
  }
}
