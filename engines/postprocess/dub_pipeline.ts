import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { getActiveVideoEncoderLabel, getVideoEncodeArgs } from '../../core/media/video_encoder.js';
import { synthesizeWithCache } from '../../core/tts/edge-tts.js';
import { getAudioDurationSec, synthesizeWithVieNeuCache } from '../../core/tts/vieneu-tts.js';
import { buildEnhancedAss } from '../../core/subtitles/ass_generator.js';
import { renderHtmlCanvasSubtitles } from '../../core/subtitles/canvas_renderer.js';
import { FONTS_DIR } from '../../core/subtitles/fonts.js';
import { resolveRenderOutputFile } from '../../core/media/video_versions.js';
import type {
  DubContentMode,
  DubRenderEngine,
  DubSongStyle,
  SubtitleStyleConfig,
} from '../../core/subtitles/styles.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;
const ffprobePath = require('ffprobe-static').path as string;

export type DubAudioMode = 'keep_original' | 'keep_bgm' | 'cc0_bgm';
export type DubSubMode = 'clean_pill' | 'blur_band' | 'delogo' | 'none';
export type DubEngine = 'edge' | 'vieneu';

export interface DubWordTiming {
  start: number;
  end: number;
  word: string;
}

export interface DubMusicAnalysis {
  bpm: number;
  energyStepSec: number;
  energyCurve: number[];
  beats: number[];
}

export interface DubSegment {
  id: number;
  start: number;
  end: number;
  speaker: string;
  text: string;
  translated: string;
  /** Optional word-level timestamps from Whisper ASR for karaoke/word-pop pacing. */
  words?: DubWordTiming[];
  /** Raw Whisper ASR output when OCR corrected `text`. */
  asrText?: string;
  /** Ground-truth burned-in subtitle read by Apple Vision OCR (0 tokens). */
  ocrText?: string;
  /** Character similarity (0..1) between ASR and OCR. */
  ocrMatch?: number;
  /** How `text` was produced: asr | ocr_verified | ocr_rescued | lrc_synced. */
  source?: string;
  /** Source text repaired by LLM when ASR had homophone errors. */
  repairedSource?: string;
  /** Plain literal meaning in target language so non-native users can verify accuracy. */
  literalMeaning?: string;
  /** Translator self-assessed confidence: high | medium | low. */
  confidence?: 'high' | 'medium' | 'low';
  /** Optional QA / slang / pun note for human reviewer. */
  qaNote?: string;
}

export interface DubGlossaryEntry {
  term: string;
  meaning: string;
  translation: string;
}

export interface DubQaIssue {
  id: number;
  severity: 'critical' | 'major' | 'minor';
  reason: string;
  suggested?: string;
}

export interface DubQaReport {
  score: number;
  checkedAt: string;
  summary: string;
  flaggedIds: number[];
  issues: DubQaIssue[];
}

export interface DubProject {
  id: string;
  /** Original episode/dub id when branched into a fresh non-destructive version (_v2, _v3…). */
  parentId?: string;
  /** Original inspected folder id inside workspace/trends/inspected/ (shared by forks to avoid re-download). */
  sourceItemId?: string;
  title?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  sourceDescription?: string;
  sourcePlatform?: string;
  sourceLang: string;
  targetLang: string;
  asrModel?: string;
  video: string;
  cast: Record<string, { engine: DubEngine; voiceId: string }>;
  audioMode: DubAudioMode;
  subMode: DubSubMode;
  bilingual?: boolean;
  /** Content genre routing for Translation Engine v3 & lyric FX. */
  contentMode?: DubContentMode;
  /** Song lyric translation style when contentMode === 'song'. */
  songStyle?: DubSongStyle;
  /** Optional pasted or LRCLIB-fetched official lyrics used as ground truth for song mode. */
  referenceLyrics?: string;
  /** Subtitle render engine: fast libass ASS KFX or high-end Playwright HTML5 Canvas overlay. */
  renderEngine?: DubRenderEngine;
  /** Full typography, color, layout, and lyric animation configuration. */
  subStyle?: SubtitleStyleConfig;
  /** Band covering the old burned-in subtitles + where new subs are placed (fractions of frame height). */
  band?: { yPct: number; hPct: number };
  /** 1-2 sentence story & tone overview in target language for human verification. */
  translationSummary?: string;
  /** Full beginning-to-end story arc or song emotional arc from Stage 1 Blueprint. */
  storyArc?: string;
  /** Explicit speaker-to-speaker pronoun & addressing rules. */
  pronounMatrix?: string;
  /** Consistent character/slang/tech-term glossary used across all segments. */
  glossary?: DubGlossaryEntry[];
  /** Latest AI translation QA audit report. */
  qaReport?: DubQaReport;
  segments: DubSegment[];
}

export interface DubResult {
  ok: boolean;
  outDir: string;
  finalMp4: string;
  durationSec: number;
  lufs: number | null;
  warnings: string[];
}

const MAX_TEMPO = 1.22;

function progress(pct: number, msg: string): void {
  process.stderr.write(`PROGRESS:${Math.round(pct)}:${msg}\n`);
}

function ff(args: string[], cwd?: string): void {
  const r = spawnSync(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8', cwd });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${(r.stderr || '').trim().slice(-500)}`);
}

function parseFrameRate(raw?: string): number {
  if (!raw) return 30;
  const parts = raw.split('/').map(Number);
  if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
    const v = parts[0] / parts[1];
    return Number.isFinite(v) && v >= 10 && v <= 120 ? v : 30;
  }
  const n = Number(raw);
  return Number.isFinite(n) && n >= 10 && n <= 120 ? n : 30;
}

function probeVideo(path: string): { w: number; h: number; dur: number; fps: number; hasAudio: boolean } {
  const raw = execFileSync(ffprobePath, ['-v', 'error', '-print_format', 'json', '-show_streams', '-show_format', path], {
    encoding: 'utf8',
  });
  const j = JSON.parse(raw) as {
    streams: Array<{ codec_type: string; width?: number; height?: number; r_frame_rate?: string; avg_frame_rate?: string }>;
    format: { duration?: string };
  };
  const v = j.streams.find((s) => s.codec_type === 'video');
  return {
    w: v?.width ?? 1080,
    h: v?.height ?? 1920,
    dur: Number(j.format.duration) || 0,
    fps: parseFrameRate(v?.avg_frame_rate && v.avg_frame_rate !== '0/0' ? v.avg_frame_rate : v?.r_frame_rate),
    hasAudio: j.streams.some((s) => s.codec_type === 'audio'),
  };
}

function even(n: number): number {
  return Math.max(2, Math.round(n / 2) * 2);
}

export function defaultCast(project: Pick<DubProject, 'targetLang'>, speakers: Array<{ id: string; gender?: string }>): DubProject['cast'] {
  const vieneu = existsSync(resolve('.venv-vieneu/bin/python'));
  const en = project.targetLang.toLowerCase().startsWith('en');
  const pool = (gender: string, idx: number): { engine: DubEngine; voiceId: string } => {
    if (en) {
      const m = ['en-US-AndrewNeural', 'en-US-GuyNeural', 'en-US-BrianNeural'];
      const f = ['en-US-EmmaNeural', 'en-US-AriaNeural', 'en-US-AvaNeural'];
      return { engine: 'edge', voiceId: (gender === 'female' ? f : m)[idx % 3] };
    }
    if (vieneu) {
      const m = ['Minh Đức', 'Hải Đăng', 'Thái Sơn'];
      const f = ['Ngọc Huyền', 'Trúc Ly', 'Thùy Dung'];
      return { engine: 'vieneu', voiceId: (gender === 'female' ? f : m)[idx % 3] };
    }
    return { engine: 'edge', voiceId: gender === 'female' ? 'vi-VN-HoaiMyNeural' : 'vi-VN-NamMinhNeural' };
  };
  const used: Record<string, number> = { male: 0, female: 0 };
  const cast: DubProject['cast'] = {};
  for (const sp of speakers) {
    const g = sp.gender === 'female' ? 'female' : 'male';
    cast[sp.id] = pool(g, used[g]++);
  }
  return cast;
}

function loadOrComputeMusicBeats(projectDir: string, videoPath: string, projectId: string, needed: boolean): DubMusicAnalysis | null {
  const beatsFile = join(projectDir, 'music_beats.json');
  if (existsSync(beatsFile)) {
    try {
      return JSON.parse(readFileSync(beatsFile, 'utf8')) as DubMusicAnalysis;
    } catch { /* ignore */ }
  }
  const trFile = join(projectDir, 'transcript_source.json');
  if (existsSync(trFile)) {
    try {
      const tr = JSON.parse(readFileSync(trFile, 'utf8')) as { musicAnalysis?: DubMusicAnalysis };
      if (tr.musicAnalysis?.beats?.length) {
        writeFileSync(beatsFile, JSON.stringify(tr.musicAnalysis, null, 2));
        return tr.musicAnalysis;
      }
    } catch { /* ignore */ }
  }
  if (!needed) return null;
  const py = existsSync(resolve('.venv/bin/python')) ? resolve('.venv/bin/python') : 'python3';
  const r = spawnSync(
    py,
    ['core/analyze/extract_dub.py', '--video', videoPath, '--out', projectDir, '--ffmpeg', ffmpegPath, '--id', projectId, '--beats-only'],
    { cwd: resolve('.'), encoding: 'utf8' },
  );
  if (r.status === 0 && existsSync(beatsFile)) {
    try {
      return JSON.parse(readFileSync(beatsFile, 'utf8')) as DubMusicAnalysis;
    } catch { /* ignore */ }
  }
  return null;
}

async function synthSegment(
  seg: DubSegment,
  voice: { engine: DubEngine; voiceId: string },
  cacheDir: string,
  outMp3: string
): Promise<void> {
  const run = async (): Promise<Buffer> => {
    if (voice.engine === 'vieneu') {
      try {
        const r = await synthesizeWithVieNeuCache([{ text: seg.translated, voiceId: voice.voiceId }], cacheDir);
        return r.audio;
      } catch (err) {
        throw new Error(`VieNeu lỗi ở câu #${seg.id}: ${(err as Error).message.slice(0, 200)}`);
      }
    }
    const r = await synthesizeWithCache([{ text: seg.translated, voiceId: voice.voiceId }], cacheDir);
    return r.audio;
  };
  let buf: Buffer;
  try {
    buf = await run();
  } catch {
    buf = await run(); // one retry (Edge websocket can drop)
  }
  writeFileSync(outMp3, buf);
}

function pickBgm(): string | null {
  const dir = resolve('workspace/assets/bgm');
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir).filter((f) => /\.(mp3|wav|m4a|ogg|flac)$/i.test(f));
  const pick = files.find((f) => f === 'cc0_story_marimba.wav') ?? files.sort()[0];
  return pick ? join(dir, pick) : null;
}

function measureLufs(path: string): number | null {
  const r = spawnSync(ffmpegPath, ['-hide_banner', '-i', path, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' });
  const m = [...`${r.stdout}\n${r.stderr}`.matchAll(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/g)].at(-1);
  return m ? Number(m[1]) : null;
}

export function validateProject(p: DubProject): string[] {
  const errs: string[] = [];
  if (!p.segments?.length) errs.push('Chưa có câu thoại nào.');
  const missing = (p.segments ?? []).filter((s) => !s.translated?.trim()).map((s) => s.id);
  if (missing.length) errs.push(`Còn ${missing.length} câu chưa có bản dịch (#${missing.slice(0, 8).join(', #')}${missing.length > 8 ? '…' : ''}).`);
  if (!existsSync(resolve(p.video))) errs.push(`Không thấy video nguồn: ${p.video}`);
  for (const sp of new Set((p.segments ?? []).map((s) => s.speaker))) {
    if (p.audioMode !== 'keep_original' && !p.cast?.[sp]) errs.push(`Nhân vật ${sp} chưa được gán giọng.`);
  }
  return errs;
}

export async function renderDub(
  project: DubProject,
  projectDir: string,
  renderOpts?: { newVersion?: boolean; outFile?: string; resume?: boolean },
): Promise<DubResult & { outputFile?: string }> {
  const errs = validateProject(project);
  if (errs.length) throw new Error(errs.join(' '));

  const warnings: string[] = [];
  const videoPath = resolve(project.video);
  const info = probeVideo(videoPath);
  const outDir = resolve('workspace/output', project.id);
  mkdirSync(outDir, { recursive: true });
  const segDir = join(projectDir, 'seg');
  const cacheDir = join(projectDir, 'tts_cache');
  mkdirSync(segDir, { recursive: true });
  mkdirSync(cacheDir, { recursive: true });

  const segCkptPath = join(segDir, 'checkpoint.json');
  const segCkpt: Record<string, { hash: string; finalDur: number; tempo: number; trimmed: boolean }> =
    renderOpts?.resume && existsSync(segCkptPath)
      ? (() => {
          try {
            return JSON.parse(readFileSync(segCkptPath, 'utf8'));
          } catch {
            return {};
          }
        })()
      : {};

  const segs = [...project.segments].sort((a, b) => a.start - b.start);
  const total = info.dur || (segs.at(-1)?.end ?? 0) + 1;
  const timings: Array<{ start: number; end: number; seg: DubSegment }> = [];
  const fitted: Array<{ file: string; startMs: number }> = [];

  if (project.audioMode === 'keep_original') {
    segs.forEach((seg) => timings.push({ start: seg.start, end: seg.end, seg }));
    progress(60, 'Chế độ giữ âm thanh gốc — chỉ ghép phụ đề mới');
  } else {
    let skippedSegs = 0;
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const nextStart = segs[i + 1]?.start ?? total;
      const fitFile = join(segDir, `seg_${seg.id}_fit.wav`);
      const voice = project.cast[seg.speaker];
      const segHash = createHash('sha256')
        .update(JSON.stringify({ t: seg.translated, v: voice, s: seg.start, e: seg.end, n: nextStart }))
        .digest('hex')
        .slice(0, 16);
      const cached = renderOpts?.resume ? segCkpt[String(seg.id)] : undefined;
      if (cached && cached.hash === segHash && existsSync(fitFile) && statSync(fitFile).size > 512) {
        skippedSegs++;
        progress(8 + (50 * (i + 1)) / segs.length, `Resume: giữ lại câu ${i + 1}/${segs.length} đã lồng tiếng…`);
        fitted.push({ file: fitFile, startMs: Math.round(seg.start * 1000) });
        timings.push({ start: seg.start, end: Math.min(nextStart - 0.02, seg.start + cached.finalDur + 0.15), seg });
        continue;
      }

      progress(8 + (50 * i) / segs.length, `Đang lồng tiếng câu ${i + 1}/${segs.length} (${seg.speaker}${skippedSegs ? ` · bỏ qua ${skippedSegs}` : ''})…`);
      const mp3 = join(segDir, `seg_${seg.id}.mp3`);
      await synthSegment(seg, voice, cacheDir, mp3);
      const dur = getAudioDurationSec(mp3);
      const gap = Math.max(0, nextStart - seg.end);
      const slot = seg.end - seg.start + Math.min(gap * 0.7, 1.2);
      const hardMax = Math.max(0.3, nextStart - seg.start - 0.04);
      let tempo = 1;
      if (dur > slot) tempo = Math.min(MAX_TEMPO, dur / Math.max(slot, 0.2));
      let finalDur = dur / tempo;
      const af = [tempo > 1.001 ? `atempo=${tempo.toFixed(4)}` : null];
      let trimmed = false;
      if (finalDur > hardMax) {
        trimmed = true;
        af.push(`afade=t=out:st=${Math.max(0, hardMax - 0.08).toFixed(3)}:d=0.08`);
        finalDur = hardMax;
      }
      ff(['-i', mp3, '-af', af.filter(Boolean).join(',') || 'anull', '-t', finalDur.toFixed(3), '-ar', '48000', '-ac', '1', fitFile]);
      segCkpt[String(seg.id)] = { hash: segHash, finalDur, tempo, trimmed };
      try {
        writeFileSync(segCkptPath, JSON.stringify(segCkpt, null, 2), 'utf8');
      } catch {
        // non-fatal
      }
      if (tempo >= 1.15) warnings.push(`Câu #${seg.id}: phải tăng tốc ${tempo.toFixed(2)}x — nên rút gọn bản dịch cho tự nhiên.`);
      if (trimmed) warnings.push(`Câu #${seg.id}: bản dịch quá dài (${dur.toFixed(1)}s) so với khung ${hardMax.toFixed(1)}s — đã bị cắt đuôi, hãy rút gọn.`);
      fitted.push({ file: fitFile, startMs: Math.round(seg.start * 1000) });
      timings.push({ start: seg.start, end: Math.min(nextStart - 0.02, seg.start + finalDur + 0.15), seg });
    }
  }

  // ---- audio ----
  const finalAudio = join(outDir, 'dub_audio.m4a');
  const assPath = join(outDir, 'dub.ass');
  let audioInputs: string[] = [];
  if (project.audioMode !== 'keep_original') {
    progress(62, 'Đang ghép giọng lồng tiếng lên timeline…');
    const parts = fitted.map((f, i) => `[${i}:a]adelay=${f.startMs}|${f.startMs}[d${i}]`);
    const labels = fitted.map((_, i) => `[d${i}]`).join('');
    const voiceTrack = join(projectDir, 'voice_track.wav');
    ff(
      [
        ...fitted.flatMap((f) => ['-i', f.file]),
        '-filter_complex',
        `${parts.join(';')};${labels}amix=inputs=${fitted.length}:normalize=0:duration=longest,apad=whole_dur=${total.toFixed(3)}[v]`,
        '-map',
        '[v]',
        '-t',
        total.toFixed(3),
        '-ar',
        '48000',
        '-ac',
        '2',
        voiceTrack,
      ]
    );

    let bgm: string | null = null;
    let bgmLufs = -30;
    if (project.audioMode === 'keep_bgm') {
      const sep = join(projectDir, 'bgm_only.wav');
      if (existsSync(sep)) {
        bgm = sep;
        bgmLufs = -26;
      } else {
        warnings.push('Chưa có bgm_only.wav (Demucs chưa cài / chưa tách) — đã dùng nhạc nền CC0 thay thế, giọng gốc vẫn bị tắt.');
      }
    }
    if (!bgm) bgm = pickBgm();
    progress(70, 'Đang trộn nhạc nền & chuẩn âm lượng -14 LUFS…');
    if (bgm) {
      ff([
        '-i', voiceTrack,
        '-stream_loop', '-1', '-i', bgm,
        '-filter_complex',
        `[0:a]highpass=f=85,loudnorm=I=-14.5:TP=-1.5:LRA=7,asplit=2[v1][v2];` +
          `[1:a]atrim=0:${total.toFixed(3)},lowpass=f=4200,loudnorm=I=${bgmLufs}:TP=-3:LRA=11[b];` +
          `[b][v2]sidechaincompress=threshold=0.04:ratio=8:attack=20:release=300[bd];` +
          `[v1][bd]amix=inputs=2:normalize=0:duration=first,loudnorm=I=-14:TP=-1.0:LRA=9[a]`,
        '-map', '[a]', '-t', total.toFixed(3), '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', finalAudio,
      ]);
    } else {
      warnings.push('Không tìm thấy nhạc nền CC0 trong workspace/assets/bgm — xuất giọng lồng tiếng không nhạc.');
      ff(['-i', voiceTrack, '-af', 'highpass=f=85,loudnorm=I=-14:TP=-1.0:LRA=9', '-t', total.toFixed(3), '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', finalAudio]);
    }
    audioInputs = ['-i', finalAudio];
  }

  // ---- video ----
  const band = project.band ?? (info.h > info.w ? { yPct: 0.7, hPct: 0.12 } : { yPct: 0.82, hPct: 0.13 });
  const bandY = Math.min(even(info.h * band.yPct), info.h - 4);
  const bandH = Math.min(even(info.h * band.hPct), info.h - bandY - 2);
  const needBeats = project.contentMode === 'song' || Boolean(project.subStyle?.lyricEffect && project.subStyle.lyricEffect !== 'none');
  const music = loadOrComputeMusicBeats(projectDir, videoPath, project.id, needBeats);

  // Always emit a clean Aegisub-ready .ass file (used both for fast render AND user download)
  writeFileSync(
    assPath,
    buildEnhancedAss({ project, timings, width: info.w, height: info.h, band, music }),
    'utf8',
  );

  const chain: string[] = [];
  let cur = '0:v';
  if (project.subMode === 'blur_band') {
    chain.push(`[${cur}]split[a][b]`, `[b]crop=${info.w}:${bandH}:0:${bandY},boxblur=24:3[bl]`, `[a][bl]overlay=0:${bandY}[bg]`);
    cur = 'bg';
  } else if (project.subMode === 'delogo') {
    chain.push(`[${cur}]delogo=x=1:y=${Math.max(1, bandY)}:w=${info.w - 3}:h=${Math.max(2, bandH - 2)}[bg]`);
    cur = 'bg';
  }
  const resolvedOut = resolveRenderOutputFile(outDir, renderOpts);
  const finalMp4 = resolvedOut.fullPath;
  const audioMap = project.audioMode === 'keep_original' ? (info.hasAudio ? ['-map', '0:a'] : []) : ['-map', '1:a'];
  const useHtmlCanvas = project.renderEngine === 'html_canvas' && project.subMode !== 'none';

  if (useHtmlCanvas) {
    progress(76, 'Đang khởi chạy HTML5 Canvas Pro Renderer (hiệu ứng cao cấp)…');
    await renderHtmlCanvasSubtitles({
      videoPath,
      audioInputs,
      audioMap,
      preVideoFilterChain: chain,
      preVideoLabel: cur,
      finalMp4,
      width: info.w,
      height: info.h,
      durationSec: total,
      fps: Math.min(30, Math.round(info.fps || 30)),
      project,
      timings,
      music,
      onProgress: (pct, msg) => progress(76 + Math.round(pct * 0.17), msg),
    });
  } else {
    progress(80, `Đang che phụ đề cũ & đốt phụ đề ASS (${getActiveVideoEncoderLabel()})…`);
    if (project.subMode !== 'none') {
      const escapedFontsDir = FONTS_DIR.replace(/:/g, '\\:').replace(/'/g, "\\'");
      chain.push(`[${cur}]ass=dub.ass:fontsdir=${escapedFontsDir}[vout]`);
    } else if (chain.length) {
      chain.push(`[${cur}]null[vout]`);
    }
    const videoArgs = chain.length ? ['-filter_complex', chain.join(';'), '-map', '[vout]'] : ['-map', '0:v'];
    ff(
      [
        '-i', videoPath,
        ...audioInputs,
        ...videoArgs,
        ...audioMap,
        ...getVideoEncodeArgs({ quality: 'medium', crf: 20, preset: 'veryfast' }),
        '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart',
        '-t', total.toFixed(3),
        finalMp4,
      ],
      outDir,
    );
  }

  progress(94, 'Đang tạo lưới QA 4x4…');
  try {
    ff(['-i', finalMp4, '-vf', `fps=${Math.max(0.05, 16 / Math.max(total, 1)).toFixed(4)},scale=320:-1,tile=4x4`, '-frames:v', '1', '-q:v', '3', join(outDir, 'qa_grid.jpg')]);
  } catch (e) {
    warnings.push(`Không tạo được qa_grid.jpg: ${(e as Error).message.slice(0, 120)}`);
  }

  const lufs = measureLufs(finalMp4);
  const meta = {
    productionKind: 'localized_dub',
    monetizationTag: 'no_ypp_redub',
    title: project.title ?? project.sourceTitle ?? project.id,
    sourceUrl: project.sourceUrl ?? null,
    sourceTitle: project.sourceTitle ?? null,
    sourcePlatform: project.sourcePlatform ?? null,
    sourceLang: project.sourceLang,
    targetLang: project.targetLang,
    audioMode: project.audioMode,
    subMode: project.subMode,
    contentMode: project.contentMode ?? 'dialogue',
    songStyle: project.songStyle ?? 'poetic_faithful',
    renderEngine: useHtmlCanvas ? 'html_canvas' : 'ass_libass',
    fontFamily: project.subStyle?.fontFamily ?? 'Be Vietnam Pro',
    lyricEffect: project.subStyle?.lyricEffect ?? 'none',
    bilingual: Boolean(project.bilingual),
    segments: segs.length,
    speakers: Object.keys(project.cast),
    durationSec: Number(total.toFixed(2)),
    lufs,
    outputFile: resolvedOut.filename,
    warnings,
    createdAt: new Date().toISOString(),
  };
  writeFileSync(join(outDir, 'dub_meta.json'), JSON.stringify(meta, null, 2));
  copyFileSync(join(projectDir, 'dub_project.json'), join(outDir, 'dub_project.json'));
  progress(100, `Hoàn tất (${resolvedOut.filename})`);
  return { ok: true, outDir, finalMp4, outputFile: resolvedOut.filename, durationSec: total, lufs, warnings };
}

async function main(): Promise<void> {
  const idx = process.argv.indexOf('--project');
  const projPath = idx !== -1 ? resolve(process.argv[idx + 1]) : '';
  if (!projPath || !existsSync(projPath)) throw new Error('Cần --project <đường dẫn dub_project.json>');
  const project = JSON.parse(readFileSync(projPath, 'utf8')) as DubProject;
  if (process.argv.includes('--check-only')) {
    const errs = validateProject(project);
    console.log(JSON.stringify({ ok: errs.length === 0, errors: errs }));
    process.exit(errs.length ? 1 : 0);
  }
  const newVersion = process.argv.includes('--new-version');
  const resume = process.argv.includes('--resume');
  const outIdx = process.argv.indexOf('--out-file');
  const outFile = outIdx !== -1 && process.argv[outIdx + 1] ? process.argv[outIdx + 1] : undefined;
  const res = await renderDub(project, dirname(projPath), { newVersion, outFile, resume });
  console.log(JSON.stringify(res));
}

if (process.argv[1]?.endsWith('dub_pipeline.ts')) {
  main().catch((err) => {
    console.error(String((err as Error).message ?? err));
    process.exit(1);
  });
}
