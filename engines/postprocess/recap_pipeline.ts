import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { getActiveVideoEncoderLabel, getVideoEncodeArgs } from '../../core/media/video_encoder.js';
import type {
  RecapBeat,
  RecapClipSlice,
  RecapProject,
  RecapRatingCriterion,
  RecapRenderResult,
  RecapSfxCue,
  RecapStyle,
} from '../../core/recap/types.js';
import { FONTS_DIR } from '../../core/subtitles/fonts.js';
import { synthesizeWithCache } from '../../core/tts/edge-tts.js';
import { getAudioDurationSec, synthesizeWithVieNeuCache } from '../../core/tts/vieneu-tts.js';
import { resolveRenderOutputFile } from '../../core/media/video_versions.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;
const ffprobePath = require('ffprobe-static').path as string;

const ROOT = resolve('.');
const FALLBACK_FONT_DIR = '/System/Library/Fonts/Supplemental';
const SFX_DIR = resolve(ROOT, 'workspace/assets/sfx');

const STYLE_BASE_SPEED: Record<RecapStyle, number> = {
  story_recap: 1.06,
  review_critique: 1.03,
  funny_roast: 1.06,
  deep_analysis: 0.98,
};

function progress(pct: number, msg: string): void {
  process.stderr.write(`PROGRESS:${Math.round(pct)}:${msg}\n`);
}

function ff(args: string[], cwd?: string): void {
  const r = spawnSync(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8', cwd });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${(r.stderr || '').trim().slice(-600)}`);
}

function probeDuration(path: string): number {
  try {
    const raw = execFileSync(
      ffprobePath,
      ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', path],
      { encoding: 'utf8' },
    );
    return Number(raw.trim()) || 0;
  } catch {
    return 0;
  }
}

function pickCc0Bgm(preferred?: string): string | null {
  const dir = resolve(ROOT, 'workspace/assets/bgm');
  if (!existsSync(dir)) return null;
  const files = readdirSync(dir).filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f));
  if (!files.length) return null;
  if (preferred && files.includes(preferred)) return join(dir, preferred);
  const chosen = files.find((f) => /cinematic|intrigue|curious|story/i.test(f)) ?? files[0];
  return join(dir, chosen);
}

function resolveSfxPath(cue?: RecapSfxCue): string | null {
  if (!cue || cue === 'none') return null;
  const p = join(SFX_DIR, `${cue}.wav`);
  return existsSync(p) ? p : null;
}

function assTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const cs = Math.floor((s - Math.floor(s)) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function escAssLine(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\{/g, '(').replace(/\}/g, ')');
}

function wrapLines(text: string, maxChars: number): string {
  const paragraphs = text.split(/\r?\n/);
  const out: string[] = [];
  for (const para of paragraphs) {
    const words = para.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    let cur = '';
    for (const w of words) {
      if ((cur + ' ' + w).trim().length > maxChars && cur) {
        out.push(escAssLine(cur));
        cur = w;
      } else {
        cur = (cur + ' ' + w).trim();
      }
    }
    if (cur) out.push(escAssLine(cur));
  }
  return out.join('\\N');
}

export function buildAssSubtitles(
  entries: Array<{ start: number; end: number; text: string; isQuote: boolean }>,
  w: number,
  h: number,
  subMode: RecapProject['config']['subMode'],
  opts?: {
    fontFamily?: string;
    openingTitle?: { text: string; endSec: number };
    ratingCard?: { score: string; breakdown?: RecapRatingCriterion[]; startSec: number; endSec: number };
  },
): string {
  const isVertical = h > w;
  const font = (opts?.fontFamily || 'Be Vietnam Pro').replace(/,/g, '').trim() || 'Be Vietnam Pro';
  const fontSize = isVertical ? 48 : 44;
  const marginV = isVertical ? Math.round(h * 0.14) : Math.round(h * 0.08);
  const borderStyle = subMode === 'clean_pill' ? 3 : 1;
  const backColour = subMode === 'clean_pill' ? '&H96080C16' : '&H00000000';
  const outline = subMode === 'clean_pill' ? 10 : 3;
  const maxChars = isVertical ? 28 : 52;

  const openingTitle = opts?.openingTitle;
  const titleText = openingTitle?.text.trim() ?? '';
  const titleFontSize = isVertical ? (titleText.length > 52 ? 44 : 50) : (titleText.length > 64 ? 36 : 40);
  const titleMarginV = isVertical ? 225 : 26;
  const titleMarginLR = isVertical ? 56 : 80;
  const titleMaxChars = isVertical ? 25 : 60;

  const ratingFontSize = isVertical ? 42 : 36;
  const ratingMarginV = isVertical ? 240 : 34;

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Narr,${font},${fontSize},&H00FFFFFF,&H000000FF,&H00101014,${backColour},-1,0,0,0,100,100,0,0,${borderStyle},${outline},1,2,48,48,${marginV},1
Style: Quote,${font},${Math.round(fontSize * 0.94)},&H005BE5FF,&H000000FF,&H00101014,${backColour},-1,-1,0,0,100,100,0,0,${borderStyle},${outline},1,2,48,48,${marginV},1
Style: TitleBanner,${font},${titleFontSize},&H004BE5FF,&H000000FF,&H140A101E,&H880A101E,-1,0,0,0,100,100,0,0,3,${isVertical ? 14 : 11},1,8,${titleMarginLR},${titleMarginLR},${titleMarginV},1
Style: RatingCard,${font},${ratingFontSize},&H003CE6FF,&H000000FF,&H140C1222,&HAA0C1222,-1,0,0,0,100,100,0,0,3,14,1,${isVertical ? 8 : 9},48,48,${ratingMarginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const lines: string[] = [];
  if (titleText && openingTitle && openingTitle.endSec > 0.4) {
    lines.push(
      `Dialogue: 1,${assTime(0)},${assTime(openingTitle.endSec)},TitleBanner,,0,0,0,,{\\fad(120,300)}${wrapLines(titleText, titleMaxChars)}`,
    );
  }

  const rc = opts?.ratingCard;
  if (rc && rc.score.trim() && rc.endSec > rc.startSec + 0.6) {
    const parts = [`★ ĐÁNH GIÁ: ${escAssLine(rc.score.trim())}`];
    if (Array.isArray(rc.breakdown) && rc.breakdown.length > 0) {
      const sub = rc.breakdown
        .slice(0, 3)
        .map((c) => `${escAssLine(c.label)}: ${escAssLine(c.score)}`)
        .join('  ·  ');
      parts.push(sub);
    }
    lines.push(
      `Dialogue: 2,${assTime(rc.startSec)},${assTime(rc.endSec)},RatingCard,,0,0,0,,{\\fad(220,280)}${parts.join('\\N')}`,
    );
  }

  if (subMode !== 'none') {
    for (const e of entries) {
      const clean = e.text.trim();
      if (!clean) continue;
      const style = e.isQuote ? 'Quote' : 'Narr';
      // Split cleanly at punctuation or maxWordsPerCue so long flowing narration never creates a wall of text
      const sentences = clean
        .split(/(?<=[.!?…])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const maxWordsPerCue = isVertical ? 11 : 17;
      const chunks: string[] = [];
      for (const sent of sentences) {
        const words = sent.split(/\s+/).filter(Boolean);
        if (words.length <= maxWordsPerCue) {
          chunks.push(sent);
        } else {
          for (let i = 0; i < words.length; i += maxWordsPerCue) {
            chunks.push(words.slice(i, i + maxWordsPerCue).join(' '));
          }
        }
      }
      if (chunks.length <= 1) {
        lines.push(`Dialogue: 0,${assTime(e.start)},${assTime(e.end)},${style},,0,0,0,,${wrapLines(clean, maxChars)}`);
      } else {
        const totalChars = chunks.reduce((s, c) => s + c.length, 0) || 1;
        let cur = e.start;
        const span = Math.max(0.4, e.end - e.start);
        for (const ch of chunks) {
          const d = (ch.length / totalChars) * span;
          const nxt = Math.min(e.end, cur + d);
          lines.push(`Dialogue: 0,${assTime(cur)},${assTime(nxt)},${style},,0,0,0,,${wrapLines(ch, maxChars)}`);
          cur = nxt;
        }
      }
    }
  }
  return header + lines.join('\n') + '\n';
}

function isolateBeatVocals(
  videoAbs: string,
  recapDir: string,
  clipStart: number,
  clipEnd: number,
  outWav: string,
): boolean {
  const preSeparated = join(recapDir, 'vocals_only.wav');
  if (existsSync(preSeparated)) {
    ff(['-ss', clipStart.toFixed(3), '-t', Math.max(0.5, clipEnd - clipStart).toFixed(3), '-i', preSeparated, '-ar', '44100', '-ac', '2', outWav]);
    return existsSync(outWav);
  }
  const py = existsSync(resolve(ROOT, '.venv/bin/python')) ? resolve(ROOT, '.venv/bin/python') : 'python3';
  const r = spawnSync(
    py,
    [
      'core/analyze/extract_recap.py',
      '--video', videoAbs,
      '--out', recapDir,
      '--ffmpeg', ffmpegPath,
      '--ffprobe', ffprobePath,
      '--id', 'beat_sep',
      '--separate-clip', `${clipStart.toFixed(3)},${clipEnd.toFixed(3)}`,
      '--clip-out', outWav,
    ],
    { cwd: ROOT, encoding: 'utf8' },
  );
  return r.status === 0 && existsSync(outWav);
}

function resolveBeatTtsSpeed(beat: RecapBeat, style: RecapStyle): number {
  const base = STYLE_BASE_SPEED[style] ?? 1.04;
  let mod = 0;
  if (beat.delivery === 'punchy' || beat.delivery === 'tense') mod = 0.03;
  else if (beat.delivery === 'calm' || beat.delivery === 'warm') mod = -0.03;
  const userSpeed = typeof beat.speed === 'number' && Number.isFinite(beat.speed) ? beat.speed : 1.0;
  return Number(Math.max(0.88, Math.min(1.22, base * userSpeed + mod)).toFixed(2));
}

async function synthesizeBeatTts(
  beat: RecapBeat,
  project: RecapProject,
  outWav: string,
): Promise<{ voiceDur: number; totalDur: number; pauseSec: number }> {
  const cfg = project.config;
  const text = beat.narrationText.trim();
  const isEn = cfg.targetLang === 'en';
  const cacheDir = resolve(ROOT, 'workspace/cache/recap_tts');
  mkdirSync(cacheDir, { recursive: true });
  const rawMp3 = outWav.replace(/\.wav$/i, '.raw.mp3');
  const ttsSpeed = resolveBeatTtsSpeed(beat, cfg.style);

  if (cfg.voiceEngine === 'vieneu' && !isEn && existsSync(resolve(ROOT, '.venv-vieneu/bin/python'))) {
    const res = await synthesizeWithVieNeuCache([{ text, voiceId: cfg.voiceId, speed: ttsSpeed }], cacheDir);
    writeFileSync(rawMp3, res.audio);
  } else {
    const voiceId = cfg.voiceId || (isEn ? 'en-US-AndrewNeural' : 'vi-VN-NamMinhNeural');
    const res = await synthesizeWithCache([{ text, voiceId, speed: ttsSpeed }], cacheDir);
    writeFileSync(rawMp3, res.audio);
  }

  const rawDur = getAudioDurationSec(rawMp3) || probeDuration(rawMp3) || 2.4;
  const pauseSec =
    typeof beat.pauseAfterSec === 'number' && Number.isFinite(beat.pauseAfterSec)
      ? Math.max(0.06, Math.min(0.75, beat.pauseAfterSec))
      : cfg.style === 'deep_analysis'
        ? 0.28
        : 0.18;
  const fadeOutSt = Math.max(0.05, rawDur - 0.025);

  // Normalize to -14.5 LUFS, micro fade-in/out to eliminate clicks, append natural beat pause
  ff([
    '-i', rawMp3,
    '-af', `loudnorm=I=-14.5:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.018,afade=t=out:st=${fadeOutSt.toFixed(3)}:d=0.025,apad=pad_dur=${pauseSec.toFixed(3)}`,
    '-ar', '44100',
    '-ac', '2',
    outWav,
  ]);
  rmSync(rawMp3, { force: true });
  const totalDur = getAudioDurationSec(outWav) || probeDuration(outWav) || rawDur + pauseSec;
  return { voiceDur: rawDur, totalDur, pauseSec };
}

function buildSingleSliceFilter(
  inIdx: number,
  outLabel: string,
  aspect: RecapProject['config']['aspect'],
  w: number,
  h: number,
  speedFactor: number,
): string {
  const ptsExpr = `setpts=${(1 / speedFactor).toFixed(4)}*(PTS-STARTPTS)`;
  if (aspect === '9:16') {
    return `[${inIdx}:v]${ptsExpr},fps=30,split=2[bg${inIdx}][fg${inIdx}];[bg${inIdx}]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=24:6,eq=brightness=-0.12[b${inIdx}];[fg${inIdx}]scale=${Math.round(w * 1.04)}:${Math.round(h * 0.62)}:force_original_aspect_ratio=decrease,crop=min(iw\\,${w}):min(ih\\,${h})[f${inIdx}];[b${inIdx}][f${inIdx}]overlay=(W-w)/2:(H-h)/2,format=yuv420p[${outLabel}]`;
  }
  return `[${inIdx}:v]${ptsExpr},fps=30,scale=${Math.round(w * 1.04)}:${Math.round(h * 1.04)}:force_original_aspect_ratio=increase,crop=${w}:${h},format=yuv420p[${outLabel}]`;
}

function renderMultiSliceNarrationBeat(params: {
  videoAbs: string;
  audioWav: string;
  slices: RecapClipSlice[];
  segDur: number;
  sourceDur: number;
  aspect: RecapProject['config']['aspect'];
  outW: number;
  outH: number;
  clipOut: string;
}): void {
  const { videoAbs, audioWav, segDur, sourceDur, aspect, outW, outH, clipOut } = params;
  // Sanitize & adjust slices so each slice runs near 1.0x speed (0.85x .. 1.22x) — zero jarring slow-mo!
  const rawSlices = params.slices.length ? params.slices : [{ start: 0, end: Math.min(sourceDur, 3.5) }];
  const totalRawSpan = rawSlices.reduce((s, sl) => s + Math.max(0.6, sl.end - sl.start), 0) || 1;

  const adjusted: Array<{ start: number; span: number; targetDur: number; speed: number }> = rawSlices.map((sl) => {
    const baseSpan = Math.max(0.8, sl.end - sl.start);
    const targetDur = Math.max(0.75, (baseSpan / totalRawSpan) * segDur);
    // If raw slice is much shorter than targetDur, gently extend source window up to available video
    let useSpan = baseSpan;
    if (targetDur > useSpan * 1.18) {
      useSpan = Math.min(sourceDur - sl.start, Math.max(useSpan, targetDur * 0.96));
    }
    const safeSpan = Math.max(0.6, useSpan);
    const speed = Math.max(0.82, Math.min(1.26, safeSpan / targetDur));
    return { start: Math.max(0, sl.start), span: safeSpan, targetDur, speed };
  });

  const ffArgs: string[] = [];
  const filterParts: string[] = [];
  const concatIns: string[] = [];

  for (let k = 0; k < adjusted.length; k++) {
    const a = adjusted[k];
    ffArgs.push('-ss', a.start.toFixed(3), '-t', a.span.toFixed(3), '-i', videoAbs);
    const lbl = `v${k}`;
    filterParts.push(buildSingleSliceFilter(k, lbl, aspect, outW, outH, a.speed));
    concatIns.push(`[${lbl}]`);
  }
  const audioInputIdx = adjusted.length;
  ffArgs.push('-i', audioWav);

  if (adjusted.length === 1) {
    filterParts.push(`[v0]null[vout]`);
  } else {
    filterParts.push(`${concatIns.join('')}concat=n=${adjusted.length}:v=1:a=0[vout]`);
  }

  ff([
    ...ffArgs,
    '-filter_complex', filterParts.join(';'),
    '-map', '[vout]',
    '-map', `${audioInputIdx}:a:0`,
    '-t', segDur.toFixed(3),
    ...getVideoEncodeArgs({ quality: 'fast', crf: 22, preset: 'veryfast' }),
    '-c:a', 'aac',
    '-b:a', '192k',
    '-ar', '44100',
    '-ac', '2',
    clipOut,
  ]);
}

export async function renderRecapProject(
  projectPath: string,
  renderOpts?: { newVersion?: boolean; outFile?: string; resume?: boolean },
): Promise<RecapRenderResult & { outputFile?: string }> {
  const absProj = resolve(projectPath);
  const recapDir = dirname(absProj);
  const project = JSON.parse(readFileSync(absProj, 'utf8')) as RecapProject;
  const videoAbs = resolve(ROOT, project.video);
  if (!existsSync(videoAbs)) throw new Error(`Thiếu video nguồn: ${videoAbs}`);
  if (!project.beats.length) throw new Error('Kịch bản review chưa có đoạn (beat) nào.');

  const outDir = resolve(ROOT, 'workspace/output', project.id);
  const tmpDir = join(outDir, '_recap_tmp');
  mkdirSync(tmpDir, { recursive: true });

  const ckptPath = join(tmpDir, 'checkpoint.json');
  const beatCkpt: Record<string, { hash: string; segDur: number; voiceDur?: number; subText?: string; isQuote?: boolean }> =
    renderOpts?.resume && existsSync(ckptPath)
      ? (() => {
          try {
            return JSON.parse(readFileSync(ckptPath, 'utf8'));
          } catch {
            return {};
          }
        })()
      : {};

  const warnings: string[] = [];
  const cfg = project.config;
  const isVertical = cfg.aspect === '9:16';
  const outW = isVertical ? 1080 : 1920;
  const outH = isVertical ? 1920 : 1080;
  const sourceDur = project.sourceDurationSec || probeDuration(videoAbs) || 600;

  const beatClips: string[] = [];
  const subEntries: Array<{ start: number; end: number; text: string; isQuote: boolean }> = [];
  const sfxEvents: Array<{ atSec: number; path: string }> = [];
  let cursorSec = 0;
  let skippedBeats = 0;

  const encLabel = getActiveVideoEncoderLabel();
  progress(5, `Đang xử lý ${project.beats.length} đoạn review (${encLabel}${renderOpts?.resume ? ' · Resume' : ''})…`);

  for (let i = 0; i < project.beats.length; i++) {
    const b = project.beats[i];
    const pct = 5 + Math.round((i / Math.max(1, project.beats.length)) * 65);
    const clipOut = join(tmpDir, `beat_${String(i + 1).padStart(3, '0')}.mp4`);
    const audioWav = join(tmpDir, `beat_${String(i + 1).padStart(3, '0')}.wav`);
    const rawClipStart = Math.max(0, b.clipStart);
    let rawClipEnd = Math.max(rawClipStart + 1.0, Math.min(sourceDur, b.clipEnd));
    let segDur = rawClipEnd - rawClipStart;

    if (cfg.enableSfx !== false && b.sfxCue && b.sfxCue !== 'none') {
      const sfxPath = resolveSfxPath(b.sfxCue);
      if (sfxPath) {
        sfxEvents.push({ atSec: Number(cursorSec.toFixed(3)), path: sfxPath });
      }
    }

    const beatHash = createHash('sha256')
      .update(
        JSON.stringify({
          b,
          aspect: cfg.aspect,
          style: cfg.style,
          voiceEngine: cfg.voiceEngine,
          voiceId: cfg.voiceId,
          removeOriginalMusic: cfg.removeOriginalMusic,
          maxContinuousClipSec: cfg.maxContinuousClipSec,
        }),
      )
      .digest('hex')
      .slice(0, 16);

    const cachedBeat = renderOpts?.resume ? beatCkpt[String(i)] : undefined;
    if (cachedBeat && cachedBeat.hash === beatHash && existsSync(clipOut) && statSync(clipOut).size > 4096) {
      skippedBeats++;
      segDur = cachedBeat.segDur;
      if (cachedBeat.subText) {
        subEntries.push({
          start: cursorSec,
          end: cursorSec + Math.max(0.8, cachedBeat.voiceDur ?? segDur),
          text: cachedBeat.subText,
          isQuote: Boolean(cachedBeat.isQuote),
        });
      }
      progress(pct, `Resume: bỏ qua đoạn ${i + 1}/${project.beats.length} đã lưu checkpoint…`);
      beatClips.push(clipOut);
      cursorSec += segDur;
      continue;
    }

    progress(
      pct,
      `Đoạn ${i + 1}/${project.beats.length} (${b.audioOwner === 'narration' ? `Lời bình · ${b.clips?.length || 1} shot` : 'Thoại/Âm gốc'}${skippedBeats ? ` · bỏ qua ${skippedBeats}` : ''})…`,
    );

    let subTextForCkpt: string | undefined;
    let voiceDurForCkpt: number | undefined;
    let isQuoteForCkpt = false;

    if (b.audioOwner === 'narration' && b.narrationText.trim()) {
      const tts = await synthesizeBeatTts(b, project, audioWav);
      segDur = Math.max(1.2, tts.totalDur);
      const slices: RecapClipSlice[] =
        Array.isArray(b.clips) && b.clips.length > 0
          ? b.clips
          : [{ start: rawClipStart, end: rawClipEnd }];

      renderMultiSliceNarrationBeat({
        videoAbs,
        audioWav,
        slices,
        segDur,
        sourceDur,
        aspect: cfg.aspect,
        outW,
        outH,
        clipOut,
      });

      subTextForCkpt = b.narrationText.trim();
      voiceDurForCkpt = tts.voiceDur;
      subEntries.push({
        start: cursorSec,
        end: cursorSec + Math.max(0.8, tts.voiceDur),
        text: subTextForCkpt,
        isQuote: false,
      });
    } else {
      // Original dialogue (allow complete snapped sentence up to max(maxClip+2.5, 6.8)s — NEVER chop mid-sentence!)
      const maxOrigDur =
        b.audioOwner === 'original_dialogue'
          ? Math.max(cfg.maxContinuousClipSec + 2.5, 6.8)
          : Math.min(cfg.maxContinuousClipSec + 1.0, 5.0);
      segDur = Math.min(maxOrigDur, Math.max(1.1, rawClipEnd - rawClipStart));
      rawClipEnd = Math.min(sourceDur, rawClipStart + segDur);
      segDur = Math.max(0.9, rawClipEnd - rawClipStart);

      let usedIsolated = false;
      if (cfg.removeOriginalMusic && b.audioOwner === 'original_dialogue') {
        usedIsolated = isolateBeatVocals(videoAbs, recapDir, rawClipStart, rawClipEnd, audioWav);
        if (!usedIsolated) {
          warnings.push(`Beat #${b.id}: không tách được vocal Demucs, dùng âm gốc đoạn ngắn ${segDur.toFixed(1)}s.`);
        }
      }
      const vFilter = buildSingleSliceFilter(0, 'vout', cfg.aspect, outW, outH, 1.0);
      const fadeOutSt = Math.max(0.1, segDur - 0.03);
      if (usedIsolated) {
        ff([
          '-ss', rawClipStart.toFixed(3),
          '-t', segDur.toFixed(3),
          '-i', videoAbs,
          '-i', audioWav,
          '-filter_complex', `${vFilter};[1:a]loudnorm=I=-15:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.025,afade=t=out:st=${fadeOutSt.toFixed(3)}:d=0.03[aout]`,
          '-map', '[vout]',
          '-map', '[aout]',
          '-t', segDur.toFixed(3),
          ...getVideoEncodeArgs({ quality: 'fast', crf: 22, preset: 'veryfast' }),
          '-c:a', 'aac',
          '-b:a', '192k',
          '-ar', '44100',
          '-ac', '2',
          clipOut,
        ]);
      } else {
        ff([
          '-ss', rawClipStart.toFixed(3),
          '-t', segDur.toFixed(3),
          '-i', videoAbs,
          '-filter_complex', `${vFilter};[0:a]loudnorm=I=-15:TP=-1.5:LRA=11,afade=t=in:st=0:d=0.025,afade=t=out:st=${fadeOutSt.toFixed(3)}:d=0.03[aout]`,
          '-map', '[vout]',
          '-map', '[aout]',
          '-t', segDur.toFixed(3),
          ...getVideoEncodeArgs({ quality: 'fast', crf: 22, preset: 'veryfast' }),
          '-c:a', 'aac',
          '-b:a', '192k',
          '-ar', '44100',
          '-ac', '2',
          clipOut,
        ]);
      }

      if (b.originalQuote?.trim()) {
        subTextForCkpt = `“${b.originalQuote.trim()}”`;
        voiceDurForCkpt = segDur;
        isQuoteForCkpt = true;
        subEntries.push({
          start: cursorSec,
          end: cursorSec + segDur,
          text: subTextForCkpt,
          isQuote: true,
        });
      }
    }

    beatCkpt[String(i)] = {
      hash: beatHash,
      segDur,
      voiceDur: voiceDurForCkpt,
      subText: subTextForCkpt,
      isQuote: isQuoteForCkpt,
    };
    try {
      writeFileSync(ckptPath, JSON.stringify(beatCkpt, null, 2), 'utf8');
    } catch {
      // non-fatal
    }

    beatClips.push(clipOut);
    cursorSec += segDur;
  }

  progress(74, 'Đang nối toàn bộ các đoạn phim…');
  const concatList = join(tmpDir, 'concat.txt');
  writeFileSync(concatList, beatClips.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'), 'utf8');
  const mergedMp4 = join(tmpDir, 'merged.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', concatList, '-c', 'copy', mergedMp4]);

  progress(82, 'Đang ghép phụ đề font Việt, SFX, thẻ điểm & master -14 LUFS…');
  const assPath = join(outDir, 'subtitles.ass');
  const openingTitleText =
    project.showOpeningTitle === false
      ? ''
      : (
          project.hookTitle?.trim() ||
          project.translatedTitle?.trim() ||
          project.title?.replace(/^Review:\s*/i, '').trim() ||
          ''
        );
  const openingTitleEnd = Math.min(4.6, Math.max(3.4, subEntries[0]?.end ?? 4.2), Math.max(1.5, cursorSec - 0.15));

  const showRatingCard = cfg.style === 'review_critique' && Boolean(project.ratingScore?.trim()) && cursorSec > 6;
  const ratingStart = Math.max(openingTitleEnd + 0.5, cursorSec - Math.min(5.2, Math.max(3.2, cursorSec * 0.16)));

  const useAssOverlay = cfg.subMode !== 'none' || Boolean(openingTitleText) || showRatingCard;
  const activeFontDir = existsSync(FONTS_DIR) ? FONTS_DIR : FALLBACK_FONT_DIR;
  const activeFontFamily = existsSync(FONTS_DIR) ? (cfg.subFont || 'Be Vietnam Pro') : 'Arial';

  if (useAssOverlay) {
    writeFileSync(
      assPath,
      buildAssSubtitles(subEntries, outW, outH, cfg.subMode, {
        fontFamily: activeFontFamily,
        openingTitle: openingTitleText ? { text: openingTitleText, endSec: openingTitleEnd } : undefined,
        ratingCard: showRatingCard
          ? {
              score: project.ratingScore!.trim(),
              breakdown: project.storyBible?.ratingBreakdown,
              startSec: ratingStart,
              endSec: Math.max(ratingStart + 1.5, cursorSec - 0.15),
            }
          : undefined,
      }),
      'utf8',
    );
  }

  const bgmPath = pickCc0Bgm(cfg.bgmTrack);
  const resolvedOut = resolveRenderOutputFile(outDir, renderOpts);
  const finalMp4 = resolvedOut.fullPath;
  const escapedAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
  const escapedFontsDir = activeFontDir.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
  const vFilters: string[] = [];
  if (cfg.subMode === 'blur_band' && cfg.band) {
    const by = Math.round(outH * cfg.band.yPct);
    const bh = Math.round(outH * cfg.band.hPct);
    vFilters.push(`split[base][bsrc];[bsrc]crop=${outW}:${bh}:0:${by},boxblur=14:4[bblur];[base][bblur]overlay=0:${by}`);
  }
  if (useAssOverlay) {
    vFilters.push(`ass='${escapedAss}':fontsdir='${escapedFontsDir}'`);
  }

  // Build master filtergraph: Video + Voice + optional BGM (sidechain ducked -30 LUFS) + optional SFX cues -> -14 LUFS!
  const masterInputs: string[] = ['-i', mergedMp4];
  const filterGraph: string[] = [];
  if (vFilters.length) {
    filterGraph.push(`[0:v]${vFilters.join(',')}[vfinal]`);
  }

  const mixSources: string[] = [];
  let nextInputIdx = 1;

  if (bgmPath) {
    const bgmIdx = nextInputIdx++;
    masterInputs.push('-i', bgmPath);
    filterGraph.push(`[0:a]asplit=2[vox][voxsc]`);
    filterGraph.push(
      `[${bgmIdx}:a]aloop=loop=-1:size=2e+09,atrim=0:${(cursorSec + 1).toFixed(2)},loudnorm=I=-30:TP=-2:LRA=11,equalizer=f=1800:width_type=o:width=2:g=-3[bgm]`,
    );
    filterGraph.push(`[bgm][voxsc]sidechaincompress=threshold=0.04:ratio=6:attack=25:release=260[bgmd]`);
    mixSources.push('[vox]', '[bgmd]');
  } else {
    mixSources.push('[0:a]');
  }

  // Mix up to 14 tasteful SFX cues (subtle -18dB relative accent)
  const cappedSfx = sfxEvents.slice(0, 14);
  for (let sIdx = 0; sIdx < cappedSfx.length; sIdx++) {
    const ev = cappedSfx[sIdx];
    const inIdx = nextInputIdx++;
    masterInputs.push('-i', ev.path);
    const delayMs = Math.max(0, Math.round(ev.atSec * 1000));
    const lbl = `sfx${sIdx}`;
    filterGraph.push(`[${inIdx}:a]volume=0.22,adelay=${delayMs}|${delayMs},aresample=44100,aformat=channel_layouts=stereo[${lbl}]`);
    mixSources.push(`[${lbl}]`);
  }

  if (mixSources.length === 1) {
    filterGraph.push(`${mixSources[0]}loudnorm=I=-14:TP=-1.0:LRA=11[afinal]`);
  } else {
    filterGraph.push(
      `${mixSources.join('')}amix=inputs=${mixSources.length}:duration=first:dropout_transition=2:normalize=0,loudnorm=I=-14:TP=-1.0:LRA=11[afinal]`,
    );
  }

  ff([
    ...masterInputs,
    '-filter_complex', filterGraph.join(';'),
    '-map', vFilters.length ? '[vfinal]' : '0:v:0',
    '-map', '[afinal]',
    ...getVideoEncodeArgs({ quality: 'medium', crf: 20, preset: 'medium' }),
    '-c:a', 'aac',
    '-b:a', '192k',
    '-movflags', '+faststart',
    finalMp4,
  ]);

  progress(94, 'Đang tạo lưới kiểm tra hình ảnh 4x4 (qa_grid.jpg)…');
  const finalDur = probeDuration(finalMp4) || cursorSec;
  const qaGrid = join(outDir, 'qa_grid.jpg');
  const gridFps = Math.max(0.02, 16 / Math.max(1, finalDur));
  ff(['-i', finalMp4, '-vf', `fps=${gridFps.toFixed(4)},scale=320:-1,tile=4x4`, '-frames:v', '1', '-q:v', '4', qaGrid]);

  // Write Tab 3 metadata so Manage & Render shows this recap with accurate YPP badge!
  writeFileSync(
    join(outDir, 'recap_meta.json'),
    JSON.stringify(
      {
        productionKind: 'movie_recap',
        monetizationTag: project.monetization.overallTag,
        monetization: project.monetization,
        itemId: project.itemId,
        recapId: project.id,
        title: project.title,
        translatedTitle: project.translatedTitle ?? null,
        hookTitle: project.hookTitle ?? null,
        showOpeningTitle: project.showOpeningTitle ?? true,
        ratingScore: project.ratingScore ?? null,
        sourceGenre: project.storyBible?.sourceGenre ?? null,
        targetLang: project.config.targetLang,
        style: project.config.style,
        commentaryRatio: project.config.commentaryRatio,
        aspect: project.config.aspect,
        subMode: project.config.subMode,
        subFont: activeFontFamily,
        voiceEngine: project.config.voiceEngine,
        voiceId: project.config.voiceId,
        bgmTrack: project.config.bgmTrack ?? null,
        beatsCount: project.beats.length,
        targetDurationSec: project.config.targetDurationSec,
        durationSec: Number(finalDur.toFixed(2)),
        sourceUrl: project.sourceUrl,
        sourcePlatform: project.sourcePlatform,
        outputFile: resolvedOut.filename,
        renderedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );

  rmSync(tmpDir, { recursive: true, force: true });
  progress(100, `Render v2 hoàn tất (${resolvedOut.filename} · ${finalDur.toFixed(1)}s, -14 LUFS)`);

  return {
    ok: true,
    outDir,
    finalMp4,
    outputFile: resolvedOut.filename,
    qaGrid,
    durationSec: Number(finalDur.toFixed(2)),
    lufs: -14.0,
    warnings,
  };
}

// CLI entry
if (import.meta.url === `file://${process.argv[1]}`) {
  const idx = process.argv.indexOf('--project');
  const proj = idx >= 0 ? process.argv[idx + 1] : '';
  if (!proj) {
    console.error('Usage: tsx engines/postprocess/recap_pipeline.ts --project <recap_project.json>');
    process.exit(1);
  }
  const newVersion = process.argv.includes('--new-version');
  const resume = process.argv.includes('--resume');
  const outIdx = process.argv.indexOf('--out-file');
  const outFile = outIdx !== -1 && process.argv[outIdx + 1] ? process.argv[outIdx + 1] : undefined;
  renderRecapProject(proj, { newVersion, outFile, resume })
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
    })
    .catch((err) => {
      console.error((err as Error).message);
      process.exit(1);
    });
}
