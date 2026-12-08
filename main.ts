// LAST LIGHT DERBY — make.fun best-soccer-game-20261207-1600 entry program.
// Node 22, standard library only. It hands the game in: copy the static game
// and the screenshots beside this file into the output directory, then write
// /output/dossier.json with the vendored make.fun library. Run it locally with
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The grader runs it twice; both runs must write identical bytes.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { lstatSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const gameDir = join(root, 'game');
const shotsDir = join(root, 'screenshots');

if (!existsSync(join(gameDir, 'index.html'))) {
  console.error('missing game/index.html: nothing to hand in');
  process.exitCode = 1;
} else {
  mkdirSync(outDir, { recursive: true });
  cpSync(gameDir, join(outDir, 'game'), { recursive: true });
  mkdirSync(join(outDir, 'screenshots'), { recursive: true });
  if (existsSync(shotsDir)) {
    cpSync(shotsDir, join(outDir, 'screenshots'), { recursive: true });
  }

  // The caps the scorer enforces (reference/gate.json): only text_max_bytes
  // shapes the dossier bytes; the rest refuse an entry the scorer would refuse.
  const caps: DossierCaps = {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  };
  try {
    writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    for (const line of dossierRefusals(outDir, 'game', caps, err)) {
      console.error(line);
    }
    process.exitCode = 1;
  }
}

// ---- dossier refusals: the same report block every make.fun game kit's main.ts carries ----

/**
 * Every refusal buildDossier would make of `dir` under `caps`, one line each.
 * buildDossier itself stops at the first refusal, so this lists them all:
 * a cap (`dossier cap:`) with the path over it and what was measured, or
 * another rule a file breaks (`dossier:`). `root` is the directory the kit
 * hands in, game or app. It reads only directory listings and each
 * screenshot's first 8 bytes.
 */
function isDirectory(path: string): boolean {
  try {
    return lstatSync(path).isDirectory();
  } catch {
    return false;
  }
}

function dossierRefusals(
  dir: string,
  root: 'game' | 'app',
  caps: DossierCaps,
  err: DossierError,
): string[] {
  const found: string[] = [`dossier: ${err.message}`];
  const n = (v: number): string => v.toLocaleString('en-US');
  const cap = (
    k: 'max_files' | 'max_bytes' | 'path_max_bytes',
  ): number | undefined =>
    (caps as unknown as Record<string, number | undefined>)[`${root}_${k}`];
  // Walk the handed-in directory and report every file that breaks a cap,
  // so a local run shows all of them at once instead of one at a time.
  const walk = (path: string, shown: string): { count: number; bytes: number } => {
    let count = 0;
    let bytes = 0;
    let entries;
    try {
      entries = readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return { count, bytes };
    }
    for (const entry of entries) {
      const at = join(path, entry.name);
      const label = `${shown}/${entry.name}`;
      if (entry.isDirectory()) {
        const sub = walk(at, label);
        count += sub.count;
        bytes += sub.bytes;
        continue;
      }
      count += 1;
      let size = 0;
      try {
        size = lstatSync(at).size;
      } catch {
        found.push(`dossier: ${label} cannot be read`);
        continue;
      }
      bytes += size;
      if (Buffer.byteLength(label, 'utf8') > GAME_PATH_MAX_BYTES) {
        found.push(
          `dossier cap: ${label} path is over ${GAME_PATH_MAX_BYTES} bytes`,
        );
      }
    }
    return { count, bytes };
  };
  const gameDir = join(dir, root);
  if (isDirectory(gameDir)) {
    const { count, bytes } = walk(gameDir, root);
    const maxFiles = cap('max_files');
    if (maxFiles !== undefined && count > maxFiles) {
      found.push(`dossier cap: ${root}/ holds ${n(count)} files, over ${n(maxFiles)}`);
    }
    const maxBytes = cap('max_bytes');
    if (maxBytes !== undefined && bytes > maxBytes) {
      found.push(`dossier cap: ${root}/ is ${n(bytes)} bytes, over ${n(maxBytes)}`);
    }
  } else {
    found.push(`dossier: ${root}/ is missing from ${dir}`);
  }
  return found;
}

void DOSSIER_MAX_BYTES;
void DOSSIER_MAX_IMAGES;
