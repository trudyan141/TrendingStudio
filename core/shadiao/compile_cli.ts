import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, basename, resolve } from 'node:path';
import { applyCastingDeckToScript, resolveEpisodeAssetsAsync } from './asset_resolver.js';
import { lintShadiaoScript } from './consistency_linter.js';
import { convertDialogueTextToDslZeroToken } from './dsl_parser.js';
import { compileShadiaoDslToScript } from './local_director.js';
import { readSeriesBible } from './series_store.js';
import type { ShadiaoAspectRatio, ShadiaoFaceStyle, ShadiaoGenre } from './types.js';
import { ensureVaultInitialized } from './vault_store.js';

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

async function main() {
  if (hasFlag('--seed-vault')) {
    const catalog = ensureVaultInitialized();
    console.log(
      JSON.stringify(
        {
          ok: true,
          vaultItems: catalog.items.length,
          categories: catalog.items.reduce<Record<string, number>>((acc, i) => {
            acc[i.category] = (acc[i.category] ?? 0) + 1;
            return acc;
          }, {}),
        },
        null,
        2,
      ),
    );
    return;
  }

  const dslPath = getFlag('--dsl');
  const dialoguePath = getFlag('--dialogue');
  const outPath = resolve(getFlag('--out') ?? 'workspace/output/shadiao_01/script.json');
  const genre = getFlag('--genre') as ShadiaoGenre | undefined;
  const aspectRatio = getFlag('--aspect') as ShadiaoAspectRatio | undefined;
  const faceStyle = getFlag('--face-style') as ShadiaoFaceStyle | undefined;
  const seriesId = getFlag('--series');
  const ttsEngine = (getFlag('--tts') as 'vieneu' | 'edge' | undefined) ?? 'vieneu';

  ensureVaultInitialized();

  let dslText = '';
  if (dslPath && existsSync(resolve(dslPath))) {
    dslText = readFileSync(resolve(dslPath), 'utf8');
  } else if (dialoguePath && existsSync(resolve(dialoguePath))) {
    const raw = readFileSync(resolve(dialoguePath), 'utf8');
    dslText = convertDialogueTextToDslZeroToken({
      title: getFlag('--title') ?? 'Tập Hoạt Hình Gấu',
      genre: genre ?? 'xianxia',
      aspectRatio: aspectRatio ?? '9:16',
      faceStyle: faceStyle ?? 'full_chibi',
      targetDurationSec: Number(getFlag('--duration') ?? 60),
      text: raw,
    });
  } else {
    throw new Error('Provide --dsl <story.dsl>, --dialogue <dialogue.txt>, or --seed-vault');
  }

  const episodeId = basename(dirname(outPath));
  const seriesBible = seriesId ? readSeriesBible(seriesId) : null;
  let compiled = compileShadiaoDslToScript(dslText, {
    genre,
    aspectRatio,
    faceStyle,
    seriesId,
    episodeNumber: seriesBible ? seriesBible.episodes.length + 1 : 1,
    ttsEngine,
  });

  const casting = await resolveEpisodeAssetsAsync(compiled, { episodeId, seriesBible });
  compiled = applyCastingDeckToScript(compiled, casting);
  const lint = lintShadiaoScript(compiled, seriesBible);

  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, JSON.stringify(compiled, null, 2), 'utf8');
  writeFileSync(resolve(dirname(outPath), 'casting_deck.json'), JSON.stringify(casting, null, 2), 'utf8');

  console.log(
    JSON.stringify(
      {
        ok: lint.ok,
        outPath,
        episodeId,
        scenes: compiled.scenes.length,
        genre: compiled.shadiao.genre,
        aspectRatio: compiled.shadiao.aspectRatio,
        faceStyle: compiled.shadiao.faceStyle,
        castingSummary: casting.summary,
        lintIssues: lint.issues,
      },
      null,
      2,
    ),
  );
  if (!lint.ok) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
