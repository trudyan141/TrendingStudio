import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import type { EdgeSpeechResult, EdgeSpeechSegment, WordBoundary } from './edge-tts.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;
const ffprobePath = require('ffprobe-static').path as string;

export const VIENEU_VOICE_PRESETS = {
  'vi-male': 'Minh Đức',
  'vi-female': 'Trúc Ly',
  'vi-narrator': 'Minh Đức',
  'vi-story': 'Thiền Tâm Đức',
  'vi-boss': 'Adam bựa',
  'vi-natural-male': 'Hải Đăng',
  'vi-natural-female': 'Ngọc Huyền',
  'vi-south-male': 'Thái Sơn',
  'vi-south-female': 'Thùy Dung',
  'vi-central-male': 'Quang Sơn',
  'vi-central-female': 'Ngọc Trân',
} as const;

export function getAudioDurationSec(audioPath: string): number {
  const raw = execFileSync(
    ffprobePath,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', audioPath],
    { encoding: 'utf8' }
  ).trim();
  return Math.max(0.05, Number(raw) || 0.5);
}

function getVieNeuPython(): string {
  const venvPy = resolve('.venv-vieneu/bin/python');
  if (existsSync(venvPy)) return venvPy;
  throw new Error(
    `VieNeu Python environment not found at ${venvPy}. Create it with Python 3.11 and pip install vieneu faster-whisper.`
  );
}

export async function synthesizeWithVieNeuCache(
  segments: EdgeSpeechSegment[],
  cacheDir: string,
  options: { whisperModel?: 'tiny' | 'base' | 'small' } = {}
): Promise<EdgeSpeechResult & { durationSec: number }> {
  const tStart = Date.now();
  mkdirSync(cacheDir, { recursive: true });

  const resolvedSegments = segments.map((seg) => {
    const rawVoice = seg.voiceId ?? VIENEU_VOICE_PRESETS['vi-male'];
    const voiceId = VIENEU_VOICE_PRESETS[rawVoice as keyof typeof VIENEU_VOICE_PRESETS] ?? rawVoice;
    const speed = seg.speed ?? 1.0;
    const key = createHash('sha256')
      .update(JSON.stringify({ engine: 'vieneu-v3turbo', text: seg.text.trim(), voiceId, speed }))
      .digest('hex')
      .slice(0, 20);
    return {
      text: seg.text.trim(),
      voiceId,
      speed,
      pauseAfterMs: seg.pauseAfterMs ?? 0,
      cacheKey: key,
      mp3Path: join(cacheDir, `vieneu_${key}.mp3`),
      metaPath: join(cacheDir, `vieneu_${key}.json`),
    };
  });

  const missing = resolvedSegments.filter((s) => !(existsSync(s.mp3Path) && existsSync(s.metaPath)));
  const batchHit = missing.length === 0;

  if (missing.length > 0) {
    const reqPath = join(cacheDir, `_vieneu_req_${Date.now()}.json`);
    const runnerPath = resolve('core/tts/vieneu_runner.py');
    const pythonBin = getVieNeuPython();
    writeFileSync(
      reqPath,
      JSON.stringify({
        tasks: missing.map((m) => ({
          cacheKey: m.cacheKey,
          text: m.text,
          voiceId: m.voiceId,
          speed: m.speed,
          outMp3: m.mp3Path,
        })),
      }),
      'utf8'
    );

    const proc = spawnSync(
      pythonBin,
      [
        runnerPath,
        '--input',
        reqPath,
        '--ffmpeg',
        ffmpegPath,
        '--ffprobe',
        ffprobePath,
        '--whisper-model',
        options.whisperModel ?? 'base',
      ],
      { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 }
    );
    if (proc.status !== 0) {
      throw new Error(`VieNeu-TTS failed (exit ${proc.status}):\n${proc.stderr}\n${proc.stdout}`);
    }
    const jsonLine = proc.stdout
      .trim()
      .split('\n')
      .reverse()
      .find((line) => line.trim().startsWith('{'));
    if (!jsonLine) {
      throw new Error(`VieNeu-TTS returned unexpected output:\n${proc.stdout}`);
    }
    const parsed = JSON.parse(jsonLine) as {
      ok: boolean;
      results: Array<{ cacheKey: string; voiceUsed: string; durationSec: number; wordBoundaries: WordBoundary[] }>;
    };
    const byKey = new Map(parsed.results.map((r) => [r.cacheKey, r]));
    for (const m of missing) {
      const res = byKey.get(m.cacheKey);
      if (!res) throw new Error(`Missing synthesis result for ${m.cacheKey}`);
      writeFileSync(m.metaPath, JSON.stringify(res, null, 2), 'utf8');
    }
  }

  // Merge segments seamlessly (inserting exact silence if multi-segment call)
  if (resolvedSegments.length === 1) {
    const seg = resolvedSegments[0];
    const meta = JSON.parse(readFileSync(seg.metaPath, 'utf8')) as {
      durationSec: number;
      wordBoundaries: WordBoundary[];
    };
    return {
      audio: readFileSync(seg.mp3Path),
      wordBoundaries: meta.wordBoundaries,
      durationSec: meta.durationSec,
      cached: batchHit,
      cacheKey: seg.cacheKey,
      timings: { connectMs: 0, firstAudioMs: 0, totalMs: Date.now() - tStart },
    };
  }

  const audioParts: Buffer[] = [];
  const combinedWords: WordBoundary[] = [];
  let cursor = 0;

  for (let i = 0; i < resolvedSegments.length; i++) {
    const seg = resolvedSegments[i];
    const meta = JSON.parse(readFileSync(seg.metaPath, 'utf8')) as {
      durationSec: number;
      wordBoundaries: WordBoundary[];
    };
    const buf = readFileSync(seg.mp3Path);
    audioParts.push(buf);
    for (const w of meta.wordBoundaries) {
      combinedWords.push({
        text: w.text,
        start: Number((w.start + cursor).toFixed(4)),
        end: Number((w.end + cursor).toFixed(4)),
      });
    }
    cursor += meta.durationSec;

    if (seg.pauseAfterMs > 0 && i < resolvedSegments.length - 1) {
      const pauseSec = seg.pauseAfterMs / 1000;
      const pauseMp3 = join(cacheDir, `_silence_${seg.pauseAfterMs}ms.mp3`);
      if (!existsSync(pauseMp3)) {
        execFileSync(ffmpegPath, [
          '-y',
          '-f',
          'lavfi',
          '-i',
          'anullsrc=r=24000:cl=mono',
          '-t',
          pauseSec.toFixed(4),
          '-ar',
          '24000',
          '-ac',
          '1',
          '-b:a',
          '48k',
          '-f',
          'mp3',
          pauseMp3,
        ]);
      }
      audioParts.push(readFileSync(pauseMp3));
      cursor += getAudioDurationSec(pauseMp3);
    }
  }

  const mergedTmp = join(cacheDir, `_merged_${Date.now()}.mp3`);
  writeFileSync(mergedTmp, Buffer.concat(audioParts));
  const durationSec = getAudioDurationSec(mergedTmp);
  const audio = readFileSync(mergedTmp);

  return {
    audio,
    wordBoundaries: combinedWords,
    durationSec,
    cached: batchHit,
    cacheKey: resolvedSegments.map((s) => s.cacheKey).join('_'),
    timings: { connectMs: 0, firstAudioMs: 0, totalMs: Date.now() - tStart },
  };
}
