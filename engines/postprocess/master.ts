import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';
import { resolveRenderOutputFile } from '../../core/media/video_versions.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;
const ffprobePath = require('ffprobe-static').path as string;

interface SfxEvent {
  sfx: string;
  atSec: number;
  volume?: number;
}

interface TimelineLike {
  bgm?: string;
  totalDurationSec?: number;
  sfxEvents?: SfxEvent[];
}

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function measureLoudnormPass1(audioPath: string, targetI: number, targetTp = -1.2, lra = 7): {
  i: string;
  tp: string;
  lra: string;
  thresh: string;
  offset: string;
} {
  const proc = spawnSync(
    ffmpegPath,
    ['-hide_banner', '-i', audioPath, '-af', `loudnorm=I=${targetI}:TP=${targetTp}:LRA=${lra}:print_format=json`, '-f', 'null', '-'],
    { encoding: 'utf8' }
  );
  const out = `${proc.stdout ?? ''}\n${proc.stderr ?? ''}`;
  const jsonMatch = out.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
  if (!jsonMatch) throw new Error(`loudnorm pass1 JSON missing for ${audioPath}:\n${out.slice(-600)}`);
  const d = JSON.parse(jsonMatch[0]);
  return {
    i: d.input_i,
    tp: d.input_tp,
    lra: d.input_lra,
    thresh: d.input_thresh,
    offset: d.target_offset,
  };
}

function measureEbur128(mediaPath: string): { lufs: number | null; truePeak: number | null } {
  const proc = spawnSync(
    ffmpegPath,
    ['-hide_banner', '-i', mediaPath, '-af', 'ebur128=peak=true', '-f', 'null', '-'],
    { encoding: 'utf8' }
  );
  const out = `${proc.stdout ?? ''}\n${proc.stderr ?? ''}`;
  const iMatch = [...out.matchAll(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/g)].at(-1);
  const tpMatch = [...out.matchAll(/Peak:\s*(-?\d+(?:\.\d+)?)\s*dBFS/g)].at(-1);
  return {
    lufs: iMatch ? Number(iMatch[1]) : null,
    truePeak: tpMatch ? Number(tpMatch[1]) : null,
  };
}

function getDurationSec(mediaPath: string): number {
  const raw = execFileSync(ffprobePath, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', mediaPath], {
    encoding: 'utf8',
  }).trim();
  return Math.max(1, Number(raw) || 10);
}

function resolveBgmTrack(bgmArg: string | undefined, timelineBgm: string | undefined): string | null {
  const choice = bgmArg ?? timelineBgm ?? 'auto';
  if (choice === 'none' || choice === 'off') return null;

  if (choice !== 'auto') {
    const direct = resolve(choice);
    if (existsSync(direct)) return direct;
    const inAssets = resolve('workspace/assets/bgm', choice);
    if (existsSync(inAssets)) return inAssets;
  }

  const bgmDir = resolve('workspace/assets/bgm');
  if (!existsSync(bgmDir)) return null;
  const audioFiles = readdirSync(bgmDir).filter((f) => /\.(mp3|wav|m4a|ogg|flac)$/i.test(f));
  if (audioFiles.length === 0) return null;

  // Prefer user-dropped YouTube Audio Library tracks (non cc0_*) over built-in CC0 loops
  const ytTracks = audioFiles.filter((f) => !f.startsWith('cc0_')).sort();
  if (ytTracks.length > 0) return join(bgmDir, ytTracks[0]);

  const preferred = audioFiles.find((f) => f === 'cc0_story_marimba.wav') ?? audioFiles.sort()[0];
  return join(bgmDir, preferred);
}

function resolveSfxPath(name: string): string | null {
  const clean = name.replace(/\.(wav|mp3|ogg)$/i, '');
  const searchDirs = [
    resolve('workspace/assets/sfx'),
    resolve('workspace/assets/shadiao_vault/sfx'),
    resolve('workspace/assets/shadiao_vault/sfx/impact'),
    resolve('workspace/assets/shadiao_vault/sfx/rpg'),
  ];
  for (const dir of searchDirs) {
    for (const ext of ['.wav', '.ogg', '.mp3']) {
      const candidate = join(dir, `${clean}${ext}`);
      if (existsSync(candidate)) return candidate;
    }
  }
  return null;
}

/**
 * Vocal-first broadcast mixing:
 * 1) Pre-normalize voiceover stem independently to -14.5 LUFS + subtle vocal presence EQ so speech ALWAYS leads.
 * 2) Normalize BGM independently to target bgmLufs (default -30 LUFS -> ~15.5 dB below speech),
 *    carve vocal presence frequencies (2.2kHz dip + 4.2kHz lowpass), and sidechain-duck under active voice.
 * 3) Mix transition/beat SFX tastefully at scheduled timestamps.
 */
function mixVoiceBgmAndSfx(opts: {
  voiceMp3: string;
  outMixWav: string;
  bgmPath: string | null;
  bgmLufs: number;
  sfxEvents: SfxEvent[];
  durationSec: number;
}): { bgmUsed: string | null; sfxCount: number; bgmMeasuredLufs: number | null; voicePreppedLufs: number | null } {
  const { voiceMp3, outMixWav, bgmPath, bgmLufs, sfxEvents, durationSec } = opts;

  const resolvedSfx = sfxEvents
    .map((ev) => ({ ...ev, file: resolveSfxPath(ev.sfx) }))
    .filter((ev): ev is { sfx: string; atSec: number; volume?: number; file: string } => Boolean(ev.file));

  // Step 1: Pre-normalize voiceover to -14.5 LUFS + clean broadcast vocal clarity EQ BEFORE mixing BGM/SFX
  const preppedVoiceWav = `${outMixWav}.voice.wav`;
  const mVo = measureLoudnormPass1(voiceMp3, -14.5, -1.5, 7);
  const afVo = [
    'highpass=f=85',
    'equalizer=f=2800:t=q:w=1.2:g=2.2',
    `loudnorm=I=-14.5:TP=-1.5:LRA=7:linear=true:measured_I=${mVo.i}:measured_TP=${mVo.tp}:measured_LRA=${mVo.lra}:measured_thresh=${mVo.thresh}:offset=${mVo.offset}`,
  ].join(',');
  execFileSync(ffmpegPath, [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-i',
    voiceMp3,
    '-af',
    afVo,
    '-ar',
    '48000',
    '-ac',
    '2',
    preppedVoiceWav,
  ]);
  const voicePreppedLufs = measureEbur128(preppedVoiceWav).lufs;

  let preppedBgmWav: string | null = null;
  let bgmMeasuredLufs: number | null = null;

  try {
    if (bgmPath) {
      preppedBgmWav = `${outMixWav}.bgm.wav`;
      const mBgm = measureLoudnormPass1(bgmPath, bgmLufs, -3.0, 11);
      const afBgm = [
        'lowpass=f=4200',
        'equalizer=f=2200:t=q:w=1.0:g=-4.5',
        `loudnorm=I=${bgmLufs}:TP=-3.0:LRA=11:linear=true:measured_I=${mBgm.i}:measured_TP=${mBgm.tp}:measured_LRA=${mBgm.lra}:measured_thresh=${mBgm.thresh}:offset=${mBgm.offset}`,
      ].join(',');
      const fadeOutStart = Math.max(0.5, durationSec - 1.2);
      execFileSync(ffmpegPath, [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-stream_loop',
        '-1',
        '-i',
        bgmPath,
        '-t',
        durationSec.toFixed(3),
        '-af',
        `${afBgm},afade=t=in:st=0:d=0.45,afade=t=out:st=${fadeOutStart.toFixed(3)}:d=1.2`,
        '-ar',
        '48000',
        '-ac',
        '2',
        preppedBgmWav,
      ]);
      bgmMeasuredLufs = measureEbur128(preppedBgmWav).lufs;
    }

    if (!preppedBgmWav && resolvedSfx.length === 0) {
      execFileSync(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', '-i', preppedVoiceWav, '-c:a', 'copy', outMixWav]);
      return { bgmUsed: null, sfxCount: 0, bgmMeasuredLufs: null, voicePreppedLufs };
    }

    const args: string[] = ['-hide_banner', '-loglevel', 'error', '-y', '-i', preppedVoiceWav];
    const filterParts: string[] = [
      '[0:a]aresample=48000,aformat=channel_layouts=stereo,asplit=2[vo_main][vo_sc]',
    ];

    const mixInputs: string[] = ['[vo_main]'];
    let inputIdx = 1;

    if (preppedBgmWav) {
      args.push('-i', preppedBgmWav);
      // Firm, smooth sidechain ducking under normalized speech so BGM stays clearly in background
      filterParts.push(
        `[${inputIdx}:a][vo_sc]sidechaincompress=threshold=0.015:ratio=4.5:attack=15:release=350:makeup=1.0[bgm_duck]`
      );
      mixInputs.push('[bgm_duck]');
      inputIdx++;
    }

    for (let i = 0; i < resolvedSfx.length; i++) {
      const ev = resolvedSfx[i];
      args.push('-i', ev.file);
      const delayMs = Math.max(0, Math.round(ev.atSec * 1000));
      const vol = Math.min(0.42, (ev.volume ?? 0.24) * 0.92);
      filterParts.push(
        `[${inputIdx}:a]aresample=48000,aformat=channel_layouts=stereo,volume=${vol.toFixed(3)},adelay=${delayMs}|${delayMs}[sfx_${i}]`
      );
      mixInputs.push(`[sfx_${i}]`);
      inputIdx++;
    }

    filterParts.push(
      `${mixInputs.join('')}amix=inputs=${mixInputs.length}:duration=first:normalize=0:dropout_transition=0[mix_out]`
    );

    args.push('-filter_complex', filterParts.join(';'), '-map', '[mix_out]', '-ar', '48000', '-ac', '2', outMixWav);
    execFileSync(ffmpegPath, args);

    return { bgmUsed: bgmPath, sfxCount: resolvedSfx.length, bgmMeasuredLufs, voicePreppedLufs };
  } finally {
    for (const f of [preppedVoiceWav, preppedBgmWav]) {
      if (!f) continue;
      try {
        unlinkSync(f);
      } catch {
        // ignore cleanup
      }
    }
  }
}

function main() {
  const dir = resolve(getFlag('--dir') ?? 'workspace/output/demo_01');
  const audioOnly = hasFlag('--audio-only');
  const bgmFlag = getFlag('--bgm');
  const sfxFlag = (getFlag('--sfx') ?? 'auto').toLowerCase();
  const bgmLufs = Number(getFlag('--bgm-lufs') ?? '-30');
  const newVersion = hasFlag('--new-version');
  const outFileFlag = getFlag('--out-file');

  const rawVideo = resolve(dir, 'video_raw.mp4');
  const voiceMp3 = resolve(dir, 'voiceover.mp3');
  const timelinePath = resolve(dir, 'timeline.json');
  const resolvedOut = resolveRenderOutputFile(dir, { newVersion, outFile: outFileFlag });
  const finalMp4 = resolvedOut.fullPath;
  const audioMasteredMp3 = resolve(dir, 'audio_mastered.mp3');
  const qaGrid = resolve(dir, 'qa_grid.jpg');
  const tempMixWav = resolve(dir, `_master_mix_${Date.now()}.wav`);

  let timeline: TimelineLike = {};
  if (existsSync(timelinePath)) {
    timeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as TimelineLike;
  }

  const durSec = timeline.totalDurationSec ?? getDurationSec(voiceMp3);
  const bgmPath = resolveBgmTrack(bgmFlag, timeline.bgm);
  const sfxEvents = sfxFlag === 'none' || sfxFlag === 'off' ? [] : (timeline.sfxEvents ?? []);

  const mixInfo = mixVoiceBgmAndSfx({
    voiceMp3,
    outMixWav: tempMixWav,
    bgmPath,
    bgmLufs,
    sfxEvents,
    durationSec: durSec,
  });

  // Two-pass EBU R128 loudnorm (-14 LUFS, safety headroom -1.2 dBTP -> output <= -1.0 dBTP)
  const m = measureLoudnormPass1(tempMixWav, -14, -1.2, 7);
  const afFilter = `loudnorm=I=-14:TP=-1.2:LRA=7:linear=true:measured_I=${m.i}:measured_TP=${m.tp}:measured_LRA=${m.lra}:measured_thresh=${m.thresh}:offset=${m.offset}`;

  try {
    if (audioOnly) {
      execFileSync(ffmpegPath, [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        tempMixWav,
        '-af',
        afFilter,
        '-c:a',
        'libmp3lame',
        '-ar',
        '48000',
        '-b:a',
        '192k',
        audioMasteredMp3,
      ]);
      const eb = measureEbur128(audioMasteredMp3);
      console.log(
        JSON.stringify({
          ok: true,
          mode: 'audio-only',
          audioMasteredMp3,
          durationSec: getDurationSec(audioMasteredMp3),
          voicePreppedLufs: mixInfo.voicePreppedLufs,
          bgmUsed: mixInfo.bgmUsed,
          bgmMeasuredLufs: mixInfo.bgmMeasuredLufs,
          sfxCount: mixInfo.sfxCount,
          measuredI_LUFS: eb.lufs,
          measuredTruePeak_dBFS: eb.truePeak,
        })
      );
      return;
    }

    execFileSync(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      rawVideo,
      '-i',
      tempMixWav,
      '-c:v',
      'copy',
      '-af',
      afFilter,
      '-c:a',
      'aac',
      '-ar',
      '48000',
      '-b:a',
      '192k',
      '-shortest',
      finalMp4,
    ]);

    const eb = measureEbur128(finalMp4);
    const dur = getDurationSec(finalMp4);
    const gridFps = (16 / dur).toFixed(4);
    execFileSync(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      finalMp4,
      '-vf',
      `fps=${gridFps},scale=360:-1,tile=4x4`,
      '-frames:v',
      '1',
      '-q:v',
      '3',
      qaGrid,
    ]);

    console.log(
      JSON.stringify({
        ok: true,
        mode: 'video+audio',
        finalMp4,
        outputFile: resolvedOut.filename,
        qaGrid,
        voicePreppedLufs: mixInfo.voicePreppedLufs,
        bgmUsed: mixInfo.bgmUsed,
        bgmMeasuredLufs: mixInfo.bgmMeasuredLufs,
        sfxCount: mixInfo.sfxCount,
        measuredI_LUFS: eb.lufs,
        measuredTruePeak_dBFS: eb.truePeak,
      })
    );
  } finally {
    try {
      unlinkSync(tempMixWav);
    } catch {
      // ignore cleanup
    }
  }
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
