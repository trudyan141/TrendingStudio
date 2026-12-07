import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
    scenes?: Array<{ id: number; beat?: string; narration?: string; [k: string]: unknown }>;
    [k: string]: unknown;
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
  const hookPreview = process.argv.includes('--hook-preview') || Boolean(getFlag('--hook-sec'));
  const hookSec = Math.max(10, Math.min(60, Number(getFlag('--hook-sec') ?? '30') || 30));

  // Optional 30s Hook Preview mode for long-form videos (>3 min):
  // Synthesizes only the opening ~30s of scenes into audio_hook_preview.mp3 without overwriting timeline.json.
  if (hookPreview && Array.isArray(scriptMeta.scenes) && scriptMeta.scenes.length > 0) {
    const wordsPerSec = isEnglish ? 2.7 : engine === 'vieneu' ? 3.3 : 3.9;
    const maxHookWords = Math.max(30, Math.round(hookSec * wordsPerSec));
    const hookScenes: Array<Record<string, unknown>> = [];
    let accWords = 0;
    for (const sc of scriptMeta.scenes) {
      const wc = String(sc.narration ?? '').trim().split(/\s+/).filter(Boolean).length;
      if (hookScenes.length > 0 && accWords + wc > maxHookWords * 1.15) break;
      hookScenes.push(sc);
      accWords += wc;
      if (accWords >= maxHookWords) break;
    }
    const tmpHookDir = resolve(outDir, '.hook_preview_tmp');
    rmSync(tmpHookDir, { recursive: true, force: true });
    mkdirSync(tmpHookDir, { recursive: true });
    const tmpScriptPath = resolve(tmpHookDir, 'script.json');
    writeFileSync(
      tmpScriptPath,
      JSON.stringify(
        {
          ...scriptMeta,
          targetDurationSec: hookSec,
          maxDurationSec: hookSec + 10,
          scenes: hookScenes,
        },
        null,
        2
      )
    );
    const ttsArgs = ['--script', tmpScriptPath, '--out', tmpHookDir, '--engine', engine];
    if (speed) ttsArgs.push('--speed', speed);
    if (pauseMs) ttsArgs.push('--pause-ms', pauseMs);
    const ttsOut = runTsx('engines/postprocess/tts_pipeline.ts', ttsArgs);
    const ttsJson = parseLastJson(ttsOut);
    const masterArgs = ['--dir', tmpHookDir, '--audio-only'];
    if (bgm) masterArgs.push('--bgm', bgm);
    if (bgmLufs) masterArgs.push('--bgm-lufs', bgmLufs);
    if (sfx) masterArgs.push('--sfx', sfx);
    const masterOut = runTsx('engines/postprocess/master.ts', masterArgs);
    const masterJson = parseLastJson(masterOut);
    const outHookMp3 = resolve(outDir, 'audio_hook_preview.mp3');
    const srcMp3 = String(masterJson.audioMasteredMp3 ?? resolve(tmpHookDir, 'audio_mastered.mp3'));
    if (existsSync(srcMp3)) copyFileSync(srcMp3, outHookMp3);
    rmSync(tmpHookDir, { recursive: true, force: true });
    console.log(
      JSON.stringify({
        ok: Boolean(ttsJson.ok) && Boolean(masterJson.ok),
        hookPreview: true,
        hookSec,
        scenesIncluded: hookScenes.length,
        totalDurationSec: Number(ttsJson.totalDurationSec ?? 0),
        ttsEngine: ttsJson.ttsEngine ?? engine,
        bgmUsed: masterJson.bgmUsed,
        measuredI_LUFS: masterJson.measuredI_LUFS,
        audioHookPreviewMp3: outHookMp3,
      })
    );
    return;
  }

  const targetDur = Number(scriptMeta.targetDurationSec ?? 60);
  const isShortsTarget = targetDur <= 60;
  const defaultMaxSec =
    scriptMeta.maxDurationSec ??
    (isShortsTarget ? Math.min(59.5, targetDur) : targetDur);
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
  // Only enforce strict Shorts ceiling (<=59.5s) when user's targetDurationSec <= 60s.
  // For longer videos (>60s), check ±15% tolerance against targetDurationSec.
  const shortsSafe = isShortsTarget ? totalDurationSec <= maxSec : true;
  const durationDeltaRatio = targetDur > 0 ? Math.abs(totalDurationSec - targetDur) / targetDur : 0;
  const durationOnTarget = isShortsTarget ? shortsSafe : durationDeltaRatio <= 0.15;
  const excessSec = Number(Math.max(0, totalDurationSec - maxSec).toFixed(3));

  // 4. Master audio-only preview (-14.5 LUFS speech, -30 LUFS ducked BGM + SFX -> -14 LUFS)
  const masterArgs = ['--dir', outDir, '--audio-only'];
  if (bgm) masterArgs.push('--bgm', bgm);
  if (bgmLufs) masterArgs.push('--bgm-lufs', bgmLufs);
  if (sfx) masterArgs.push('--sfx', sfx);
  const masterOut = runTsx('engines/postprocess/master.ts', masterArgs);
  const masterJson = parseLastJson(masterOut);

  const strictShorts = process.argv.includes('--strict-shorts');
  const warningMsg = !shortsSafe
    ? `Audio duration ${totalDurationSec.toFixed(1)}s exceeds Shorts ceiling ${maxSec}s (+${excessSec}s). Adjust voice rate or trim script at Milestone 2 if needed.`
    : !durationOnTarget
      ? `Audio duration ${totalDurationSec.toFixed(1)}s differs >15% from target ${targetDur}s (${Math.round(durationDeltaRatio * 100)}%).`
      : undefined;
  const summary = {
    ok: Boolean(valJson.ok) && Boolean(ttsJson.ok) && Boolean(masterJson.ok),
    shortsSafe,
    isShortsTarget,
    durationOnTarget,
    ...(warningMsg ? { warning: warningMsg } : {}),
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
  if (!shortsSafe && strictShorts) {
    process.exit(2);
  }
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
