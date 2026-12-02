import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { getVideoEncodeArgs } from '../media/video_encoder.js';
import { readSeriesBible } from './series_store.js';
import type { ShadiaoAspectRatio } from './types.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;
const ffprobeStatic = require('ffprobe-static') as { path: string };
const ffprobePath = ffprobeStatic.path;

const ROOT = resolve('.');

export interface CompilationOptions {
  seriesId?: string;
  /** Ordered list of episode IDs (e.g. ['shadiao_01_v2', 'shadiao_02']). If omitted, reads from SERIES_BIBLE.json. */
  episodeIds?: string[];
  title?: string;
  outputId?: string;
  aspectRatio?: ShadiaoAspectRatio;
  transitionMode?: 'cut' | 'crossfade' | 'chapter_card';
  /** Automatically trim trailing `cta_outro` beat from episodes 1..N-1 so compilation flows seamlessly! */
  trimOutroCta?: boolean;
  chapterCardSec?: number;
}

export interface CompilationChapter {
  epIndex: number;
  episodeId: string;
  title: string;
  startSec: number;
  timestamp: string;
  durationSec: number;
  trimmedOutroSec: number;
}

export interface CompilationResult {
  ok: boolean;
  outputDir: string;
  videoPath: string;
  srtPath?: string;
  chaptersPath: string;
  chaptersText: string;
  chapters: CompilationChapter[];
  totalDurationSec: number;
  error?: string;
}

function probeDurationSec(filePath: string): number {
  const out = execFileSync(
    ffprobePath,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', filePath],
    { encoding: 'utf8' },
  ).trim();
  const n = Number(out);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function formatYtTimestamp(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  if (hh > 0) return `${hh}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
  return `${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

function formatSrtTime(sec: number): string {
  const ms = Math.max(0, Math.round(sec * 1000));
  const hh = Math.floor(ms / 3600000);
  const mm = Math.floor((ms % 3600000) / 60000);
  const ss = Math.floor((ms % 60000) / 1000);
  const rem = ms % 1000;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')},${String(rem).padStart(3, '0')}`;
}

function escapeDrawtext(s: string): string {
  return s
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, "\\'")
    .replace(/%/g, '\\%')
    .replace(/\[/g, '\\[')
    .replace(/\]/g, '\\]');
}

function resolveDims(aspect: ShadiaoAspectRatio): { w: number; h: number } {
  if (aspect === '16:9') return { w: 1920, h: 1080 };
  return { w: 1080, h: 1920 };
}

interface TimelineLike {
  title?: string;
  totalDurationSec?: number;
  scenes?: Array<{
    beat?: string;
    startSec: number;
    endSec: number;
    shadiaoShot?: { isOutroCta?: boolean };
  }>;
  subtitleChunks?: Array<{ start: number; end: number; text: string }>;
}

function buildChapterCardSegment(opts: {
  outPath: string;
  title: string;
  subtitle: string;
  w: number;
  h: number;
  durSec: number;
}): void {
  const sfxDing = resolve(ROOT, 'workspace/assets/sfx/ding.wav');
  const hasDing = existsSync(sfxDing);
  const fontCandidates = [
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    '/System/Library/Fonts/Helvetica.ttc',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  ];
  const fontFile = fontCandidates.find((f) => existsSync(f));
  const fontArg = fontFile ? `:fontfile='${escapeDrawtext(fontFile)}'` : '';
  const mainTxt = escapeDrawtext(opts.title.toUpperCase().slice(0, 42));
  const subTxt = escapeDrawtext(opts.subtitle.slice(0, 56));
  const vf = [
    `drawbox=x=0:y=0:w=iw:h=ih:color=#070b18:t=fill`,
    `drawbox=x=iw*0.14:y=ih*0.44:w=iw*0.72:h=4:color=#eab308@0.85:t=fill`,
    `drawtext=text='${mainTxt}'${fontArg}:fontcolor=#facc15:fontsize=${Math.round(opts.w * 0.044)}:x=(w-text_w)/2:y=(h*0.36)`,
    `drawtext=text='${subTxt}'${fontArg}:fontcolor=#f8fafc:fontsize=${Math.round(opts.w * 0.028)}:x=(w-text_w)/2:y=(h*0.50)`,
    `fade=t=in:st=0:d=0.25,fade=t=out:st=${Math.max(0.2, opts.durSec - 0.25).toFixed(2)}:d=0.25`,
  ].join(',');

  const encArgs = getVideoEncodeArgs({ preset: 'fast', crf: 20 });
  const args: string[] = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-f',
    'lavfi',
    '-i',
    `color=c=#070b18:s=${opts.w}x${opts.h}:r=30:d=${opts.durSec}`,
  ];
  if (hasDing) {
    args.push('-i', sfxDing, '-filter_complex', `[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=0.45,apad=whole_dur=${opts.durSec}[aout]`);
    args.push('-vf', vf, '-map', '0:v', '-map', '[aout]');
  } else {
    args.push('-f', 'lavfi', '-i', `anullsrc=r=48000:cl=stereo:d=${opts.durSec}`);
    args.push('-vf', vf, '-map', '0:v', '-map', '1:a');
  }
  args.push('-t', String(opts.durSec), ...encArgs, '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', opts.outPath);
  execFileSync(ffmpegPath, args);
}

/**
 * 0-Token Multi-Episode Series Compilation Builder (`core/shadiao/compilation_builder.ts`):
 *  - Concatenates 2..50 episodes into a YouTube Long / TikTok Compilation MP4 at 0 AI tokens!
 *  - Smart Outro CTA Trim: automatically cuts `beat === 'cta_outro'` / `isOutroCta` off episodes 1..N-1
 *    while keeping the final episode's CTA intact.
 *  - Supports 3 transition styles: 'cut', 'crossfade' (0.4s), and 'chapter_card' (1.5s title + gong SFX).
 *  - Normalizes compiled audio to -14.0 LUFS, merges unified `.srt`, and exports `youtube_chapters.txt`.
 */
export function buildSeriesCompilation(opts: CompilationOptions): CompilationResult {
  const bible = opts.seriesId ? readSeriesBible(opts.seriesId) : null;
  const epIds =
    opts.episodeIds && opts.episodeIds.length > 0
      ? opts.episodeIds
      : bible?.episodes.map((e) => e.episodeId) ?? [];

  if (epIds.length === 0) {
    return {
      ok: false,
      outputDir: '',
      videoPath: '',
      chaptersPath: '',
      chaptersText: '',
      chapters: [],
      totalDurationSec: 0,
      error: 'Không có tập nào để ghép Compilation. Hãy chọn ít nhất 1 tập đã render final.mp4.',
    };
  }

  const aspect: ShadiaoAspectRatio = opts.aspectRatio ?? bible?.aspectRatio ?? '16:9';
  const { w, h } = resolveDims(aspect);
  const transitionMode = opts.transitionMode ?? 'chapter_card';
  const trimOutroCta = opts.trimOutroCta ?? true;
  const cardSec = Math.max(0.8, Math.min(3.0, opts.chapterCardSec ?? 1.5));

  const compSlug =
    opts.outputId ||
    `${(opts.seriesId || 'shadiao_comp').replace(/[^a-z0-9_-]/gi, '_')}_full_${Date.now().toString().slice(-5)}`;
  const outDir = resolve(ROOT, 'workspace/output', compSlug);
  const tmpDir = join(outDir, '.compile_tmp');
  mkdirSync(tmpDir, { recursive: true });

  const normalizedClips: string[] = [];
  const chapters: CompilationChapter[] = [];
  const mergedSrtEntries: Array<{ start: number; end: number; text: string }> = [];
  let cursorSec = 0;

  try {
    const encArgs = getVideoEncodeArgs({ preset: 'fast', crf: 19 });

    for (let i = 0; i < epIds.length; i++) {
      const epId = epIds[i];
      const epDir = resolve(ROOT, 'workspace/output', epId);
      const mp4Path = join(epDir, 'final.mp4');
      if (!existsSync(mp4Path)) {
        throw new Error(`Tập "${epId}" chưa có final.mp4 (${mp4Path}).`);
      }

      const tlPath = join(epDir, 'timeline.json');
      const tl: TimelineLike | null = existsSync(tlPath) ? (JSON.parse(readFileSync(tlPath, 'utf8')) as TimelineLike) : null;
      const rawDur = probeDurationSec(mp4Path) || tl?.totalDurationSec || 0;
      const epTitle = bible?.episodes.find((e) => e.episodeId === epId)?.title || tl?.title || `Tập ${i + 1}`;

      // Smart Outro CTA Trim on all episodes EXCEPT the final episode
      let effectiveDur = rawDur;
      let trimmedOutroSec = 0;
      const isLast = i === epIds.length - 1;
      if (trimOutroCta && !isLast && tl?.scenes && tl.scenes.length > 1) {
        const lastScene = tl.scenes[tl.scenes.length - 1];
        if (lastScene.beat === 'cta_outro' || lastScene.shadiaoShot?.isOutroCta) {
          if (lastScene.startSec > 2.0 && lastScene.startSec < rawDur) {
            effectiveDur = lastScene.startSec;
            trimmedOutroSec = Number((rawDur - effectiveDur).toFixed(2));
          }
        }
      }

      // Optional Chapter Card before Episode 2..N (or before Ep 1 too for clear YouTube structure)
      if (transitionMode === 'chapter_card' && i > 0) {
        const cardPath = join(tmpDir, `card_${String(i + 1).padStart(2, '0')}.mp4`);
        buildChapterCardSegment({
          outPath: cardPath,
          title: `TẬP ${i + 1}`,
          subtitle: epTitle,
          w,
          h,
          durSec: cardSec,
        });
        normalizedClips.push(cardPath);
        cursorSec += cardSec;
      }

      chapters.push({
        epIndex: i + 1,
        episodeId: epId,
        title: epTitle,
        startSec: Number(cursorSec.toFixed(2)),
        timestamp: formatYtTimestamp(cursorSec),
        durationSec: Number(effectiveDur.toFixed(2)),
        trimmedOutroSec,
      });

      // Merge subtitle chunks with exact offset & trim boundary
      if (tl?.subtitleChunks) {
        for (const ch of tl.subtitleChunks) {
          if (ch.start >= effectiveDur) continue;
          mergedSrtEntries.push({
            start: cursorSec + ch.start,
            end: cursorSec + Math.min(ch.end, effectiveDur),
            text: ch.text,
          });
        }
      }

      // Normalize resolution, fps=30, pixel format & stereo 48kHz audio (+ optional soft fade for crossfade feel)
      const normPath = join(tmpDir, `ep_${String(i + 1).padStart(2, '0')}.mp4`);
      const vfParts = [
        `scale=${w}:${h}:force_original_aspect_ratio=decrease`,
        `pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=#020617`,
        `fps=30`,
        `format=yuv420p`,
      ];
      if (transitionMode === 'crossfade') {
        if (i > 0) vfParts.push(`fade=t=in:st=0:d=0.35`);
        if (!isLast) vfParts.push(`fade=t=out:st=${Math.max(0.2, effectiveDur - 0.35).toFixed(2)}:d=0.35`);
      }
      const afParts = ['aresample=48000', 'aformat=channel_layouts=stereo'];
      if (transitionMode === 'crossfade') {
        if (i > 0) afParts.push(`afade=t=in:st=0:d=0.25`);
        if (!isLast) afParts.push(`afade=t=out:st=${Math.max(0.2, effectiveDur - 0.25).toFixed(2)}:d=0.25`);
      }

      execFileSync(ffmpegPath, [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        mp4Path,
        '-t',
        effectiveDur.toFixed(3),
        '-vf',
        vfParts.join(','),
        '-af',
        afParts.join(','),
        ...encArgs,
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-ar',
        '48000',
        '-ac',
        '2',
        normPath,
      ]);

      normalizedClips.push(normPath);
      cursorSec += effectiveDur;
    }

    // Concatenate all normalized segments & master-normalize audio to -14.0 LUFS (`TP <= -1.0 dBTP`)
    const concatListPath = join(tmpDir, 'concat.txt');
    writeFileSync(
      concatListPath,
      normalizedClips.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8',
    );
    const finalVideoPath = join(outDir, 'final.mp4');
    execFileSync(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListPath,
      '-c:v',
      'copy',
      '-af',
      'loudnorm=I=-14:TP=-1.0:LRA=11',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-movflags',
      '+faststart',
      finalVideoPath,
    ]);

    // Write merged SRT
    let srtRelPath: string | undefined;
    if (mergedSrtEntries.length > 0) {
      const srtPath = join(outDir, 'subtitles.srt');
      const srtBody = mergedSrtEntries
        .map((e, idx) => `${idx + 1}\n${formatSrtTime(e.start)} --> ${formatSrtTime(e.end)}\n${e.text}\n`)
        .join('\n');
      writeFileSync(srtPath, srtBody, 'utf8');
      srtRelPath = relative(ROOT, srtPath).replace(/\\/g, '/');
    }

    // Write YouTube Chapters text
    const chaptersText = chapters
      .map((c) => `${c.timestamp} Tập ${c.epIndex}: ${c.title.replace(/^Tập\s*\d+\s*[:\-–]\s*/i, '')}`)
      .join('\n');
    const chaptersPath = join(outDir, 'youtube_chapters.txt');
    writeFileSync(chaptersPath, `${opts.title || bible?.title || 'Series Compilation'}\n\n${chaptersText}\n`, 'utf8');

    // Write lightweight compilation metadata so Tab 3 discovers it cleanly
    writeFileSync(
      join(outDir, 'compilation_meta.json'),
      JSON.stringify(
        {
          seriesId: opts.seriesId,
          title: opts.title || bible?.title || compSlug,
          aspectRatio: aspect,
          transitionMode,
          trimOutroCta,
          totalDurationSec: Number(cursorSec.toFixed(2)),
          chapters,
          createdAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      'utf8',
    );

    rmSync(tmpDir, { recursive: true, force: true });

    return {
      ok: true,
      outputDir: relative(ROOT, outDir).replace(/\\/g, '/'),
      videoPath: relative(ROOT, finalVideoPath).replace(/\\/g, '/'),
      srtPath: srtRelPath,
      chaptersPath: relative(ROOT, chaptersPath).replace(/\\/g, '/'),
      chaptersText,
      chapters,
      totalDurationSec: Number(cursorSec.toFixed(2)),
    };
  } catch (err) {
    rmSync(tmpDir, { recursive: true, force: true });
    return {
      ok: false,
      outputDir: relative(ROOT, outDir).replace(/\\/g, '/'),
      videoPath: '',
      chaptersPath: '',
      chaptersText: '',
      chapters,
      totalDurationSec: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// Optional CLI entrypoint: npm run shadiao:compile-series -- --series <id> [--episodes ep1,ep2] [--transition chapter_card]
if (process.argv[1] && process.argv[1].endsWith('compilation_builder.ts')) {
  const getArg = (flag: string): string | undefined => {
    const idx = process.argv.indexOf(flag);
    return idx >= 0 && idx + 1 < process.argv.length ? process.argv[idx + 1] : undefined;
  };
  const seriesId = getArg('--series');
  const epsRaw = getArg('--episodes');
  const transitionMode = (getArg('--transition') as CompilationOptions['transitionMode']) || 'chapter_card';
  const aspectRatio = getArg('--aspect') as ShadiaoAspectRatio | undefined;
  const res = buildSeriesCompilation({
    seriesId,
    episodeIds: epsRaw ? epsRaw.split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    transitionMode,
    aspectRatio,
    trimOutroCta: !process.argv.includes('--keep-cta'),
  });
  console.log(JSON.stringify(res, null, 2));
  if (!res.ok) process.exit(1);
}
