/**
 * Shadiao Studio v2 — Batch Auto-Paint CLI (`npm run shadiao:paint`)
 * Delegates to shared `paintEpisodeAssets` runner in `core/shadiao/paint_runner.ts`.
 */
import { basename, resolve } from 'node:path';
import { closeGeminiWebSession } from '../llm/gemini_web.js';
import { paintEpisodeAssets } from './paint_runner.js';

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}
function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

async function main() {
  const dirArg = getFlag('--dir');
  if (!dirArg) {
    console.error(
      'Usage: npm run shadiao:paint -- --dir workspace/output/<ep> [--provider gemini_web|gemini_api] [--force] [--only char:id|bg:id]',
    );
    process.exit(1);
  }
  const epDir = resolve(dirArg);
  const episodeId = basename(epDir);
  const provider = (getFlag('--provider') as 'gemini_web' | 'gemini_api' | undefined) ?? 'gemini_web';
  const force = hasFlag('--force');
  const onlyFilter = getFlag('--only');
  const skipOverlays = hasFlag('--skip-overlays');

  console.log(`🎨 [shadiao:paint] Episode: ${episodeId} | Provider: ${provider} | Force: ${force}`);
  try {
    const result = await paintEpisodeAssets({
      episodeDir: epDir,
      provider,
      force,
      onlyFilter,
      skipOverlays,
    });

    if (!result.ok && result.failedSlots.length > 0) {
      const first = result.failedSlots[0];
      throw new Error(`Failed painting ${first.slotKey}: ${first.error}`);
    }

    console.log(
      `🎉 [shadiao:paint] Complete! totalSlots=${result.deck.summary.totalSlots}, reused=${result.reusedCount}, painted=${result.paintedCount}, proceduralRemaining=${result.proceduralRemaining}`,
    );
  } finally {
    await closeGeminiWebSession();
  }
}

main()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('❌ shadiao:paint failed:', err);
    process.exit(1);
  });
