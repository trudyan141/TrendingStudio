import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DEFAULT_VOICE, synthesizeWithCache, VOICE_PRESETS, type EdgeSpeechSegment } from './edge-tts.js';
import { synthesizeWithVieNeuCache, VIENEU_VOICE_PRESETS } from './vieneu-tts.js';

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

async function main() {
  const engine = (getFlag('--engine') ?? 'edge').toLowerCase();
  const text = getFlag('--text');
  const segmentsFile = getFlag('--segments');
  const defaultVoice = engine === 'vieneu' ? VIENEU_VOICE_PRESETS['vi-male'] : DEFAULT_VOICE;
  const voiceArg = getFlag('--voice') ?? defaultVoice;
  const voiceId =
    engine === 'vieneu'
      ? (VIENEU_VOICE_PRESETS[voiceArg as keyof typeof VIENEU_VOICE_PRESETS] ?? voiceArg)
      : (VOICE_PRESETS[voiceArg as keyof typeof VOICE_PRESETS] ?? voiceArg);
  const speed = Number(getFlag('--speed') ?? (engine === 'vieneu' ? '1.0' : '1'));
  const outMp3 = resolve(getFlag('--out') ?? 'workspace/output/tts-out.mp3');
  const outWords = resolve(getFlag('--words') ?? outMp3.replace(/\.mp3$/i, '.words.json'));
  const cacheDir = resolve(getFlag('--cache-dir') ?? 'workspace/.cache/tts');

  let segments: EdgeSpeechSegment[];
  if (segmentsFile) {
    segments = JSON.parse(readFileSync(resolve(segmentsFile), 'utf8')) as EdgeSpeechSegment[];
  } else if (text) {
    segments = [{ text, voiceId, speed }];
  } else {
    console.error(
      'Usage: npm run tts -- --text "..." [--engine edge|vieneu] [--voice vi-male|Thiện Minh|...] [--speed 1.05] [--out path.mp3]'
    );
    process.exit(1);
  }

  const result =
    engine === 'vieneu'
      ? await synthesizeWithVieNeuCache(segments, cacheDir)
      : await synthesizeWithCache(segments, cacheDir);

  mkdirSync(dirname(outMp3), { recursive: true });
  writeFileSync(outMp3, result.audio);
  writeFileSync(outWords, JSON.stringify(result.wordBoundaries, null, 2));

  console.log(
    JSON.stringify({
      ok: true,
      engine,
      voiceId,
      cached: result.cached,
      cacheKey: result.cacheKey,
      bytes: result.audio.length,
      wordCount: result.wordBoundaries.length,
      timings: result.timings,
      outMp3,
      outWords,
    })
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
