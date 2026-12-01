import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import type { RecapBeat, RecapProject, RecapRenderResult } from '../../core/recap/types.js';
import { synthesizeWithCache } from '../../core/tts/edge-tts.js';
import { getAudioDurationSec, synthesizeWithVieNeuCache } from '../../core/tts/vieneu-tts.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;
const ffprobePath = require('ffprobe-static').path as string;

const ROOT = resolve('.');
const FONT_DIR = '/System/Library/Fonts/Supplemental';

function progress(pct: number, msg: string): void {
  process.stderr.write(`PROGRESS:${Math.round(pct)}:${msg}\n`);
}

function ff(args: string[], cwd?: string): void {
  const r = spawnSync(ffmpegPath, ['-hide_banner', '-loglevel', 'error', '-y', ...args], { encoding: 'utf8', cwd });
  if (r.status !== 0) throw new Error(`ffmpeg failed: ${(r.stderr || '').trim().slice(-600)}`);
}

function probeDuration(path: string): number {
  try {
    const raw = execFileSync(ffprobePath, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=noprint_wrappers=1:nokey=1', path], {
      encoding: 'utf8',
    });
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
  const chosen =
    files.find((f) => /cinematic|intrigue|curious|story/i.test(f)) ?? files[0];
  return join(dir, chosen);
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
  openingTitle?: { text: string; endSec: number },
): string {
  const isVertical = h > w;
  const fontSize = isVertical ? 50 : 46;
  const marginV = isVertical ? Math.round(h * 0.14) : Math.round(h * 0.08);
  const borderStyle = subMode === 'clean_pill' ? 3 : 1;
  const backColour = subMode === 'clean_pill' ? '&H88000000' : '&H00000000';
  const outline = subMode === 'clean_pill' ? 8 : 3;
  const maxChars = isVertical ? 30 : 54;

  const titleText = openingTitle?.text.trim() ?? '';
  const titleFontSize = isVertical ? (titleText.length > 52 ? 46 : 52) : (titleText.length > 64 ? 36 : 40);
  const titleMarginV = isVertical ? 230 : 24;
  const titleMarginLR = isVertical ? 60 : 80;
  const titleMaxChars = isVertical ? 26 : 62;

  const header = `[Script Info]
ScriptType: v4.00+
PlayResX: ${w}
PlayResY: ${h}
WrapStyle: 0

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Narr,Arial,${fontSize},&H00FFFFFF,&H000000FF,&H00101010,${backColour},-1,0,0,0,100,100,0,0,${borderStyle},${outline},1,2,48,48,${marginV},1
Style: Quote,Arial,${Math.round(fontSize * 0.92)},&H0066E5FF,&H000000FF,&H00101010,${backColour},-1,-1,0,0,100,100,0,0,${borderStyle},${outline},1,2,48,48,${marginV},1
Style: TitleBanner,Arial,${titleFontSize},&H004BE5FF,&H000000FF,&H1A0C1220,&H66000000,-1,0,0,0,100,100,0,0,3,${isVertical ? 16 : 12},1,8,${titleMarginLR},${titleMarginLR},${titleMarginV},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const lines: string[] = [];
  if (titleText && openingTitle && openingTitle.endSec > 0.4) {
    lines.push(
      `Dialogue: 1,${assTime(0)},${assTime(openingTitle.endSec)},TitleBanner,,0,0,0,,{\\fad(0,300)}${wrapLines(titleText, titleMaxChars)}`,
    );
  }

  if (subMode !== 'none') {
    for (const e of entries) {
      const clean = e.text.trim();
      if (!clean) continue;
      const style = e.isQuote ? 'Quote' : 'Narr';
      // Split long narration cleanly into sub-chunks so viewers never see walls of text
      const words = clean.split(/\s+/);
      const maxWordsPerCue = isVertical ? 12 : 18;
      if (words.length <= maxWordsPerCue) {
        lines.push(`Dialogue: 0,${assTime(e.start)},${assTime(e.end)},${style},,0,0,0,,${wrapLines(clean, maxChars)}`);
      } else {
        const chunks: string[] = [];
        for (let i = 0; i < words.length; i += maxWordsPerCue) {
          chunks.push(words.slice(i, i + maxWordsPerCue).join(' '));
        }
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

async function synthesizeBeatTts(beat: RecapBeat, project: RecapProject, outWav: string): Promise<number> {
  const cfg = project.config;
  const text = beat.narrationText.trim();
  const isEn = cfg.targetLang === 'en';
  const cacheDir = resolve(ROOT, 'workspace/cache/recap_tts');
  mkdirSync(cacheDir, { recursive: true });
  const rawMp3 = outWav.replace(/\.wav$/i, '.raw.mp3');

  if (cfg.voiceEngine === 'vieneu' && !isEn && existsSync(resolve(ROOT, '.venv-vieneu/bin/python'))) {
    const res = await synthesizeWithVieNeuCache([{ text, voiceId: cfg.voiceId, speed: 1.08 }], cacheDir);
    writeFileSync(rawMp3, res.audio);
  } else {
    const voiceId = cfg.voiceId || (isEn ? 'en-US-AndrewNeural' : 'vi-VN-NamMinhNeural');
    const res = await synthesizeWithCache([{ text, voiceId, speed: 1.08 }], cacheDir);
    writeFileSync(rawMp3, res.audio);
  }
  // Convert & loudness-normalize speech clip to -14.5 LUFS stereo 44.1kHz
  ff([
    '-i', rawMp3,
    '-af', 'loudnorm=I=-14.5:TP=-1.5:LRA=11',
    '-ar', '44100',
    '-ac', '2',
    outWav,
  ]);
  rmSync(rawMp3, { force: true });
  return getAudioDurationSec(outWav) || probeDuration(outWav) || 2.5;
}

function buildVideoFilter(aspect: RecapProject['config']['aspect'], w: number, h: number, speedFactor: number): string {
  const ptsExpr = `setpts=${(1 / speedFactor).toFixed(4)}*PTS`;
  if (aspect === '9:16') {
    // Blurred background fill + crisp centered zoomed foreground (great for horizontal movies -> 9:16)
    return `[0:v]${ptsExpr},fps=30,split=2[bg][fg];[bg]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=24:6,eq=brightness=-0.12[b];[fg]scale=${Math.round(w * 1.04)}:${Math.round(h * 0.62)}:force_original_aspect_ratio=decrease,crop=min(iw\\,${w}):min(ih\\,${h})[f];[b][f]overlay=(W-w)/2:(H-h)/2,format=yuv420p[vout]`;
  }
  // 16:9 full-frame with subtle 1.04x zoom-crop for clean framing
  return `[0:v]${ptsExpr},fps=30,scale=${Math.round(w * 1.04)}:${Math.round(h * 1.04)}:force_original_aspect_ratio=increase,crop=${w}:${h},format=yuv420p[vout]`;
}

export async function renderRecapProject(projectPath: string): Promise<RecapRenderResult> {
  const absProj = resolve(projectPath);
  const recapDir = dirname(absProj);
  const project = JSON.parse(readFileSync(absProj, 'utf8')) as RecapProject;
  const videoAbs = resolve(ROOT, project.video);
  if (!existsSync(videoAbs)) throw new Error(`Thiếu video nguồn: ${videoAbs}`);
  if (!project.beats.length) throw new Error('Kịch bản review chưa có đoạn (beat) nào.');

  const outDir = resolve(ROOT, 'workspace/output', project.id);
  const tmpDir = join(outDir, '_recap_tmp');
  mkdirSync(tmpDir, { recursive: true });

  const warnings: string[] = [];
  const cfg = project.config;
  const isVertical = cfg.aspect === '9:16';
  const outW = isVertical ? 1080 : 1920;
  const outH = isVertical ? 1920 : 1080;

  const beatClips: string[] = [];
  const subEntries: Array<{ start: number; end: number; text: string; isQuote: boolean }> = [];
  let cursorSec = 0;

  progress(5, `Đang xử lý ${project.beats.length} đoạn review & sinh giọng đọc…`);

  for (let i = 0; i < project.beats.length; i++) {
    const b = project.beats[i];
    const pct = 5 + Math.round((i / Math.max(1, project.beats.length)) * 65);
    progress(pct, `Đoạn ${i + 1}/${project.beats.length} (${b.audioOwner === 'narration' ? 'Giọng review' : 'Thoại gốc'})…`);

    const clipOut = join(tmpDir, `beat_${String(i + 1).padStart(3, '0')}.mp4`);
    const audioWav = join(tmpDir, `beat_${String(i + 1).padStart(3, '0')}.wav`);
    const rawClipStart = Math.max(0, b.clipStart);
    let rawClipEnd = Math.max(rawClipStart + 1.0, Math.min(project.sourceDurationSec || 99999, b.clipEnd));

    let segDur = rawClipEnd - rawClipStart;

    if (b.audioOwner === 'narration' && b.narrationText.trim()) {
      const voiceDur = await synthesizeBeatTts(b, project, audioWav);
      segDur = Math.max(1.2, voiceDur + 0.16);
      // Auto-fit source clip window so speed stays natural (0.78x - 1.38x)
      const curSpan = rawClipEnd - rawClipStart;
      if (segDur > curSpan * 1.35) {
        const needed = Math.min(segDur / 1.05, Math.max(curSpan, (project.sourceDurationSec || rawClipEnd) - rawClipStart));
        rawClipEnd = Math.min(project.sourceDurationSec || rawClipStart + needed, rawClipStart + needed);
      }
      const actualSpan = Math.max(0.8, rawClipEnd - rawClipStart);
      const speedFactor = Math.max(0.72, Math.min(1.42, actualSpan / segDur));
      const vFilter = buildVideoFilter(cfg.aspect, outW, outH, speedFactor);

      ff([
        '-ss', rawClipStart.toFixed(3),
        '-t', actualSpan.toFixed(3),
        '-i', videoAbs,
        '-i', audioWav,
        '-filter_complex', vFilter,
        '-map', '[vout]',
        '-map', '1:a:0',
        '-t', segDur.toFixed(3),
        '-c:v', 'libx264',
        '-preset', 'veryfast',
        '-crf', '22',
        '-c:a', 'aac',
        '-b:a', '192k',
        '-ar', '44100',
        '-ac', '2',
        clipOut,
      ]);

      subEntries.push({
        start: cursorSec,
        end: cursorSec + segDur,
        text: b.narrationText.trim(),
        isQuote: false,
      });
    } else {
      // Original dialogue or action sound beat
      segDur = Math.min(cfg.maxContinuousClipSec + 1.5, Math.max(1.2, rawClipEnd - rawClipStart));
      rawClipEnd = rawClipStart + segDur;
      let usedIsolated = false;
      if (cfg.removeOriginalMusic && b.audioOwner === 'original_dialogue') {
        usedIsolated = isolateBeatVocals(videoAbs, recapDir, rawClipStart, rawClipEnd, audioWav);
        if (!usedIsolated) {
          warnings.push(`Beat #${b.id}: không tách được vocal Demucs, dùng âm gốc đoạn ngắn ${segDur.toFixed(1)}s.`);
        }
      }
      const vFilter = buildVideoFilter(cfg.aspect, outW, outH, 1.0);
      if (usedIsolated) {
        ff([
          '-ss', rawClipStart.toFixed(3),
          '-t', segDur.toFixed(3),
          '-i', videoAbs,
          '-i', audioWav,
          '-filter_complex', `${vFilter};[1:a]loudnorm=I=-15:TP=-1.5:LRA=11[aout]`,
          '-map', '[vout]',
          '-map', '[aout]',
          '-t', segDur.toFixed(3),
          '-c:v', 'libx264',
          '-preset', 'veryfast',
          '-crf', '22',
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
          '-filter_complex', `${vFilter};[0:a]loudnorm=I=-15:TP=-1.5:LRA=11[aout]`,
          '-map', '[vout]',
          '-map', '[aout]',
          '-t', segDur.toFixed(3),
          '-c:v', 'libx264',
          '-preset', 'veryfast',
          '-crf', '22',
          '-c:a', 'aac',
          '-b:a', '192k',
          '-ar', '44100',
          '-ac', '2',
          clipOut,
        ]);
      }

      if (b.originalQuote?.trim()) {
        subEntries.push({
          start: cursorSec,
          end: cursorSec + segDur,
          text: `"${b.originalQuote.trim()}"`,
          isQuote: true,
        });
      }
    }

    beatClips.push(clipOut);
    cursorSec += segDur;
  }

  progress(74, 'Đang nối toàn bộ các đoạn phim…');
  const concatList = join(tmpDir, 'concat.txt');
  writeFileSync(concatList, beatClips.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'), 'utf8');
  const mergedMp4 = join(tmpDir, 'merged.mp4');
  ff(['-f', 'concat', '-safe', '0', '-i', concatList, '-c', 'copy', mergedMp4]);

  progress(82, 'Đang chèn tiêu đề mở màn, phụ đề & mix nhạc nền CC0 (-30 LUFS) + master -14 LUFS…');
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
  const useAssOverlay = cfg.subMode !== 'none' || Boolean(openingTitleText);
  if (useAssOverlay) {
    writeFileSync(
      assPath,
      buildAssSubtitles(
        subEntries,
        outW,
        outH,
        cfg.subMode,
        openingTitleText ? { text: openingTitleText, endSec: openingTitleEnd } : undefined,
      ),
      'utf8',
    );
  }

  const bgmPath = pickCc0Bgm(cfg.bgmTrack);
  const finalMp4 = join(outDir, 'final.mp4');
  const escapedAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
  const vFilters: string[] = [];
  if (cfg.subMode === 'blur_band' && cfg.band) {
    const by = Math.round(outH * cfg.band.yPct);
    const bh = Math.round(outH * cfg.band.hPct);
    vFilters.push(`split[base][bsrc];[bsrc]crop=${outW}:${bh}:0:${by},boxblur=14:4[bblur];[base][bblur]overlay=0:${by}`);
  }
  if (useAssOverlay) {
    vFilters.push(`ass='${escapedAss}':fontsdir='${FONT_DIR}'`);
  }

  if (bgmPath) {
    const vfPart = vFilters.length ? `[0:v]${vFilters.join(',')}[vfinal];` : '';
    const aPart = `[0:a]asplit=2[vox][voxsc];[1:a]aloop=loop=-1:size=2e+09,atrim=0:${(cursorSec + 1).toFixed(2)},loudnorm=I=-30:TP=-2:LRA=11,equalizer=f=1800:width_type=o:width=2:g=-3[bgm];[bgm][voxsc]sidechaincompress=threshold=0.04:ratio=6:attack=25:release=260[bgmd];[vox][bgmd]amix=inputs=2:duration=first:dropout_transition=2,loudnorm=I=-14:TP=-1.0:LRA=11[afinal]`;
    ff([
      '-i', mergedMp4,
      '-i', bgmPath,
      '-filter_complex', `${vfPart}${aPart}`,
      '-map', vfPart ? '[vfinal]' : '0:v:0',
      '-map', '[afinal]',
      '-c:v', 'libx264',
      '-preset', 'medium',
      '-crf', '20',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      finalMp4,
    ]);
  } else {
    const args = ['-i', mergedMp4];
    if (vFilters.length) args.push('-vf', vFilters.join(','));
    args.push('-af', 'loudnorm=I=-14:TP=-1.0:LRA=11', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', finalMp4);
    ff(args);
  }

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
        targetLang: project.config.targetLang,
        style: project.config.style,
        commentaryRatio: project.config.commentaryRatio,
        aspect: project.config.aspect,
        subMode: project.config.subMode,
        voiceEngine: project.config.voiceEngine,
        voiceId: project.config.voiceId,
        bgmTrack: project.config.bgmTrack ?? null,
        beatsCount: project.beats.length,
        targetDurationSec: project.config.targetDurationSec,
        durationSec: Number(finalDur.toFixed(2)),
        sourceUrl: project.sourceUrl,
        sourcePlatform: project.sourcePlatform,
        renderedAt: new Date().toISOString(),
      },
      null,
      2,
    ),
  );

  rmSync(tmpDir, { recursive: true, force: true });
  progress(100, `Render hoàn tất! (${finalDur.toFixed(1)}s, -14 LUFS)`);

  return {
    ok: true,
    outDir,
    finalMp4,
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
  renderRecapProject(proj)
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
    })
    .catch((err) => {
      console.error((err as Error).message);
      process.exit(1);
    });
}
