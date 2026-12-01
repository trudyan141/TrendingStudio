import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function runTsx(scriptRelPath: string, args: string[]): string {
  const tsxBin = resolve('node_modules/.bin/tsx');
  const nodeDir = dirname(process.execPath);
  const env = { ...process.env, PATH: `${nodeDir}:${process.env.PATH ?? ''}` };
  return execFileSync(tsxBin, [resolve(scriptRelPath), ...args], {
    encoding: 'utf8',
    env,
    maxBuffer: 16 * 1024 * 1024,
  }).trim();
}

function parseLastJson(output: string): Record<string, unknown> {
  const lines = output.split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].startsWith('{')) {
      return JSON.parse(lines[i]) as Record<string, unknown>;
    }
  }
  throw new Error(`Expected JSON output, got:\n${output.slice(-500)}`);
}

function main() {
  const scriptPath = resolve(getFlag('--script') ?? 'workspace/output/demo_05/script.json');
  const outDir = resolve(getFlag('--out') ?? dirname(scriptPath));
  const scriptMeta = JSON.parse(readFileSync(scriptPath, 'utf8')) as {
    language?: string;
    ttsEngine?: 'edge' | 'vieneu' | 'gemini-tts';
    targetDurationSec?: number;
    maxDurationSec?: number;
  };
  const isEnglish = (scriptMeta.language ?? 'vi').trim().toLowerCase().startsWith('en');
  const engine =
    getFlag('--engine') ??
    (scriptMeta.ttsEngine === 'gemini-tts' ? 'gemini-tts' : isEnglish ? 'edge' : scriptMeta.ttsEngine ?? 'vieneu');
  const speed = getFlag('--speed');
  const pauseMs = getFlag('--pause-ms');
  const bgm = getFlag('--bgm');
  const bgmLufs = getFlag('--bgm-lufs');
  const sfx = getFlag('--sfx');
  const defaultMaxSec =
    scriptMeta.maxDurationSec ??
    (scriptMeta.targetDurationSec
      ? scriptMeta.targetDurationSec <= 60
        ? Math.min(59.5, scriptMeta.targetDurationSec)
        : scriptMeta.targetDurationSec
      : 59.5);
  const maxSec = Number(getFlag('--max-sec') ?? String(defaultMaxSec));

  // 1. Validate script structure & words
  const valOut = runTsx('core/analyze/validate_script.ts', ['--script', scriptPath]);
  const valJson = parseLastJson(valOut);
  if (!valJson.ok) {
    console.error(JSON.stringify({ ok: false, stage: 'validate', ...valJson }));
    process.exit(1);
  }

  // 2. Build TTS + timeline (multi-voice VieNeu + faster-whisper alignment)
  const ttsArgs = ['--script', scriptPath, '--out', outDir, '--engine', engine];
  if (speed) ttsArgs.push('--speed', speed);
  if (pauseMs) ttsArgs.push('--pause-ms', pauseMs);
  const ttsOut = runTsx('engines/postprocess/tts_pipeline.ts', ttsArgs);
  const ttsJson = parseLastJson(ttsOut);

  // 3. Verify Shorts duration ceiling & per-scene durations
  const timelinePath = resolve(outDir, 'timeline.json');
  const timeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as {
    totalDurationSec: number;
    scenes: Array<{ id: number; beat: string; durationSec: number }>;
  };

  const totalDurationSec = Number(timeline.totalDurationSec ?? ttsJson.totalDurationSec ?? 0);
  const shortsSafe = totalDurationSec <= maxSec;
  const excessSec = Number(Math.max(0, totalDurationSec - maxSec).toFixed(3));

  // 4. Master audio-only preview (-14.5 LUFS speech, -30 LUFS ducked BGM + SFX -> -14 LUFS)
  const masterArgs = ['--dir', outDir, '--audio-only'];
  if (bgm) masterArgs.push('--bgm', bgm);
  if (bgmLufs) masterArgs.push('--bgm-lufs', bgmLufs);
  if (sfx) masterArgs.push('--sfx', sfx);
  const masterOut = runTsx('engines/postprocess/master.ts', masterArgs);
  const masterJson = parseLastJson(masterOut);

  const summary = {
    ok: Boolean(valJson.ok) && Boolean(ttsJson.ok) && Boolean(masterJson.ok),
    shortsSafe,
    language: scriptMeta.language ?? 'vi',
    totalDurationSec,
    maxSec,
    excessSec,
    ttsEngine: ttsJson.ttsEngine ?? engine,
    subtitleChunks: ttsJson.subtitleChunks,
    subtitleBleedCount: ttsJson.subtitleBleedCount ?? 0,
    voicePreppedLufs: masterJson.voicePreppedLufs,
    bgmUsed: masterJson.bgmUsed,
    bgmMeasuredLufs: masterJson.bgmMeasuredLufs,
    sfxCount: masterJson.sfxCount,
    measuredI_LUFS: masterJson.measuredI_LUFS,
    measuredTruePeak_dBFS: masterJson.measuredTruePeak_dBFS,
    audioMasteredMp3: masterJson.audioMasteredMp3,
    timelinePath,
    sceneDurations: timeline.scenes.map((s) => ({
      id: s.id,
      beat: s.beat,
      durationSec: s.durationSec,
    })),
  };

  console.log(JSON.stringify(summary));
  if (!shortsSafe) {
    process.exit(2);
  }
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
