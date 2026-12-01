import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative, resolve } from 'node:path';
import {
  defaultCast,
  validateProject,
  type DubMusicAnalysis,
  type DubProject,
  type DubWordTiming,
} from '../../engines/postprocess/dub_pipeline.js';
import {
  DEFAULT_SONG_SUBTITLE_STYLE,
  DEFAULT_SUBTITLE_STYLE,
  normalizeSubtitleStyle,
  type DubContentMode,
  type DubRenderEngine,
  type DubSongStyle,
} from '../subtitles/styles.js';
import { inspectTrendUrl, sanitizeItemId } from '../trends/radar.js';
import { parseSyncedLrc } from './lrclib.js';
import { listVideoVersions, type VideoVersionInfo } from '../media/video_versions.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

const ROOT = resolve('.');
const DUB_DIR = resolve(ROOT, 'workspace/dub');
const INSPECTED_DIR = resolve(ROOT, 'workspace/trends/inspected');

export interface TranscriptSource {
  id: string;
  sourceLang: string;
  langProbability: number;
  asrModel?: string;
  asrAudioSource?: string;
  durationSec: number;
  videoWidth?: number;
  videoHeight?: number;
  detectedBand?: { yPct: number; hPct: number };
  video: string;
  speakers: Array<{ id: string; gender: string; medianF0: number; segmentCount: number }>;
  speakerMethod: string;
  ocr?: {
    available: boolean;
    engine?: string;
    matched?: number;
    rescuedCount?: number;
    detectedBand?: { yPct: number; hPct: number } | null;
    reason?: string;
  };
  musicAnalysis?: DubMusicAnalysis;
  segments: Array<{
    id: number;
    start: number;
    end: number;
    speaker: string;
    text: string;
    words?: DubWordTiming[];
    asrText?: string;
    ocrText?: string;
    ocrMatch?: number;
    source?: string;
  }>;
  separation: { available: boolean; bgmPath?: string; reason?: string };
}

export interface DubStaticAudit {
  asrModel: string;
  weakAsrWarning: boolean;
  ocrUsed: boolean;
  ocrMatched: number;
  ocrRescued: number;
  totalSegments: number;
  untranslatedCount: number;
  budgetOverflowIds: number[];
  asrOcrMismatchIds: number[];
  suspectTruncationIds: number[];
  lowConfidenceIds: number[];
  longGaps: Array<{ afterId: number; start: number; end: number; gapSec: number }>;
  summaryWarnings: string[];
}

export function dubItemIdOf(idOrItem: string): string {
  const clean = sanitizeItemId(idOrItem);
  return clean.startsWith('dub_') ? clean.slice(4) : clean;
}

export function dubIdFor(itemId: string): string {
  return `dub_${dubItemIdOf(itemId)}`.slice(0, 64);
}

export function dubDirFor(itemId: string): string {
  return resolve(DUB_DIR, dubIdFor(itemId));
}

export function nextDubForkItemId(baseItemId: string): string {
  const bare = dubItemIdOf(baseItemId);
  const root = bare.replace(/_v\d+$/i, '').slice(0, 54) || 'dub';
  let n = 2;
  while (n < 999) {
    const candidateItem = `${root}_v${n}`;
    const candidateId = dubIdFor(candidateItem);
    const inDub = existsSync(resolve(DUB_DIR, candidateId));
    const inOut = existsSync(resolve(ROOT, 'workspace/output', candidateId));
    if (!inDub && !inOut) return candidateItem;
    n++;
  }
  return `${root}_v${Date.now() % 10000}`;
}

export function resolveDubInspectedItemId(itemId: string, project?: DubProject | null): string {
  if (project?.sourceItemId?.trim()) return sanitizeItemId(project.sourceItemId);
  if (project?.video) {
    const abs = resolve(ROOT, project.video);
    const rel = relative(INSPECTED_DIR, abs);
    if (rel && !rel.startsWith('..')) {
      const seg = rel.split(/[\\/]/)[0];
      if (seg) return sanitizeItemId(seg);
    }
  }
  return dubItemIdOf(itemId);
}

function readJson<T>(p: string): T | null {
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as T;
  } catch {
    return null;
  }
}

export function readDub(itemId: string): {
  transcript: TranscriptSource | null;
  project: DubProject | null;
  hasFinal: boolean;
  versions: VideoVersionInfo[];
  staticAudit: DubStaticAudit | null;
} {
  const dir = dubDirFor(itemId);
  const transcript = readJson<TranscriptSource>(join(dir, 'transcript_source.json'));
  const project = readJson<DubProject>(join(dir, 'dub_project.json'));
  const versions = listVideoVersions(resolve(ROOT, 'workspace/output', dubIdFor(itemId)));
  return {
    transcript,
    project,
    hasFinal: versions.length > 0,
    versions,
    staticAudit: project ? auditDubProjectStatic(project, transcript) : null,
  };
}

export function auditDubProjectStatic(project: DubProject, transcript?: TranscriptSource | null): DubStaticAudit {
  const asrModel = project.asrModel || transcript?.asrModel || 'small (legacy)';
  const weakAsrWarning = asrModel.startsWith('small') || asrModel.startsWith('base') || asrModel.startsWith('tiny');
  const ocrUsed = Boolean(transcript?.ocr?.available);
  const ocrMatched = transcript?.ocr?.matched ?? project.segments.filter((s) => Boolean(s.ocrText)).length;
  const ocrRescued = transcript?.ocr?.rescuedCount ?? project.segments.filter((s) => s.source === 'ocr_rescued').length;

  const isEn = project.targetLang.toLowerCase().startsWith('en');
  const isSubOnly = project.audioMode === 'keep_original';
  const rate = isSubOnly ? (isEn ? 4.4 : 5.6) : isEn ? 2.8 : 3.6;
  const budgetOverflowIds: number[] = [];
  const asrOcrMismatchIds: number[] = [];
  const suspectTruncationIds: number[] = [];
  const lowConfidenceIds: number[] = [];
  const longGaps: Array<{ afterId: number; start: number; end: number; gapSec: number }> = [];
  let untranslatedCount = 0;

  const danglingViRe = /\b(vẫn|đang|sẽ|phải|nên|mà|và|hoặc|của|cho|từ|về|với|để|bị|được|nhưng|nếu|thì|vì|do|giải|làm|xem|nói|đi|ra|vào)$/i;
  const cjkRe = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/g;

  const segs = [...project.segments].sort((a, b) => a.start - b.start);
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    const tr = (s.translated || '').trim();
    if (!tr) {
      untranslatedCount++;
    } else {
      const words = tr.split(/\s+/).filter(Boolean).length;
      const slot = Math.max(0.25, s.end - s.start);
      if (words > Math.max(3, Math.round(slot * rate * 1.3))) {
        budgetOverflowIds.push(s.id);
      }
      // Detect likely semantic truncation (long CJK sentence squeezed into suspiciously short/dangling line)
      const cjkCount = (s.text.match(cjkRe) || []).length;
      if (!isEn && ((cjkCount >= 12 && words <= 5) || (cjkCount >= 10 && danglingViRe.test(tr.replace(/[.!?…]+$/, ''))))) {
        suspectTruncationIds.push(s.id);
      }
    }
    if (typeof s.ocrMatch === 'number' && s.ocrMatch < 0.5 && s.asrText && s.ocrText) {
      asrOcrMismatchIds.push(s.id);
    }
    if (s.confidence === 'low') {
      lowConfidenceIds.push(s.id);
    }
    if (i + 1 < segs.length) {
      const gap = segs[i + 1].start - s.end;
      if (gap >= 3.5) {
        longGaps.push({ afterId: s.id, start: Number(s.end.toFixed(1)), end: Number(segs[i + 1].start.toFixed(1)), gapSec: Number(gap.toFixed(1)) });
      }
    }
  }

  const summaryWarnings: string[] = [];
  if (weakAsrWarning) {
    summaryWarnings.push(`Bản bóc tách hiện tại dùng Whisper "${asrModel}" (dễ nghe nhầm từ đồng âm tiếng Trung) — nên bấm "Bóc tách lại" với chế độ Chuẩn cao (large-v3-turbo + OCR phụ đề gốc).`);
  }
  if (!ocrUsed && (project.sourceLang === 'zh' || project.sourceLang === 'ja' || project.sourceLang === 'ko')) {
    summaryWarnings.push('Chưa đối chiếu OCR phụ đề gốc trên video — bấm "Bóc tách lại" để đọc thẳng chữ gốc, tránh sai tên riêng & thuật ngữ.');
  }
  if (longGaps.length > 0) {
    summaryWarnings.push(`Có ${longGaps.length} khoảng trống dài ≥3.5s (sau câu #${longGaps.slice(0, 4).map((g) => g.afterId).join(', #')}) — có thể ASR cũ đã bỏ sót thoại.`);
  }
  if (suspectTruncationIds.length > 0) {
    summaryWarnings.push(`Có ${suspectTruncationIds.length} câu nghi bị cắt cụt ý (#${suspectTruncationIds.slice(0, 6).join(', #')}).`);
  }
  if (lowConfidenceIds.length > 0) {
    summaryWarnings.push(`AI đánh dấu ${lowConfidenceIds.length} câu độ tin cậy thấp (#${lowConfidenceIds.slice(0, 6).join(', #')}) cần kiểm tra.`);
  }

  return {
    asrModel,
    weakAsrWarning,
    ocrUsed,
    ocrMatched,
    ocrRescued,
    totalSegments: project.segments.length,
    untranslatedCount,
    budgetOverflowIds,
    asrOcrMismatchIds,
    suspectTruncationIds,
    lowConfidenceIds,
    longGaps,
    summaryWarnings,
  };
}

export function saveDubProject(itemId: string, incoming: DubProject): DubProject {
  const dir = dubDirFor(itemId);
  const prev = readJson<DubProject>(join(dir, 'dub_project.json'));
  if (!prev) throw new Error('Chưa bóc tách video này — bấm "Bóc tách & chia vai" trước.');
  const audioModes = ['keep_original', 'keep_bgm', 'cc0_bgm'];
  const subModes = ['clean_pill', 'blur_band', 'delogo', 'none'];
  const contentModes: DubContentMode[] = ['dialogue', 'cinema', 'knowledge', 'song'];
  const songStyles: DubSongStyle[] = ['poetic_faithful', 'singable_rhyme'];
  const renderEngines: DubRenderEngine[] = ['ass_libass', 'html_canvas'];

  const nextContentMode: DubContentMode = contentModes.includes(incoming.contentMode as DubContentMode)
    ? (incoming.contentMode as DubContentMode)
    : (prev.contentMode ?? 'dialogue');
  const fallbackStyle = nextContentMode === 'song' ? DEFAULT_SONG_SUBTITLE_STYLE : DEFAULT_SUBTITLE_STYLE;
  const nextSubStyle = incoming.subStyle
    ? normalizeSubtitleStyle(incoming.subStyle, prev.subStyle ?? fallbackStyle)
    : prev.subStyle
      ? normalizeSubtitleStyle(prev.subStyle, fallbackStyle)
      : fallbackStyle;

  const next: DubProject = {
    ...prev,
    targetLang: String(incoming.targetLang || prev.targetLang).slice(0, 12),
    title: typeof incoming.title === 'string' && incoming.title.trim() ? incoming.title.trim().slice(0, 160) : prev.title,
    audioMode: audioModes.includes(incoming.audioMode) ? incoming.audioMode : prev.audioMode,
    subMode: subModes.includes(incoming.subMode) ? incoming.subMode : prev.subMode,
    bilingual: Boolean(incoming.bilingual),
    contentMode: nextContentMode,
    songStyle: songStyles.includes(incoming.songStyle as DubSongStyle)
      ? (incoming.songStyle as DubSongStyle)
      : (prev.songStyle ?? 'poetic_faithful'),
    referenceLyrics:
      typeof incoming.referenceLyrics === 'string' ? incoming.referenceLyrics.slice(0, 14_000) : prev.referenceLyrics,
    renderEngine: renderEngines.includes(incoming.renderEngine as DubRenderEngine)
      ? (incoming.renderEngine as DubRenderEngine)
      : (prev.renderEngine ?? 'ass_libass'),
    subStyle: nextSubStyle,
    band:
      incoming.band && Number.isFinite(incoming.band.yPct) && Number.isFinite(incoming.band.hPct)
        ? {
            yPct: Math.min(0.95, Math.max(0.02, incoming.band.yPct)),
            hPct: Math.min(0.4, Math.max(0.04, incoming.band.hPct)),
          }
        : prev.band,
    translationSummary: typeof incoming.translationSummary === 'string' ? incoming.translationSummary.slice(0, 1000) : prev.translationSummary,
    storyArc: typeof incoming.storyArc === 'string' ? incoming.storyArc.slice(0, 1400) : prev.storyArc,
    pronounMatrix: typeof incoming.pronounMatrix === 'string' ? incoming.pronounMatrix.slice(0, 800) : prev.pronounMatrix,
    glossary: Array.isArray(incoming.glossary) ? incoming.glossary.slice(0, 50) : prev.glossary,
    qaReport: incoming.qaReport ?? prev.qaReport,
    cast: { ...prev.cast },
    segments: prev.segments.map((s) => {
      const inc = incoming.segments?.find((x) => x.id === s.id);
      if (!inc) return s;
      return {
        ...s,
        translated: String(inc.translated ?? '').slice(0, 600),
        speaker: typeof inc.speaker === 'string' && prev.cast[inc.speaker] ? inc.speaker : s.speaker,
        repairedSource: typeof inc.repairedSource === 'string' ? inc.repairedSource.slice(0, 400) : s.repairedSource,
        literalMeaning: typeof inc.literalMeaning === 'string' ? inc.literalMeaning.slice(0, 500) : s.literalMeaning,
        confidence: inc.confidence === 'high' || inc.confidence === 'medium' || inc.confidence === 'low' ? inc.confidence : s.confidence,
        qaNote: typeof inc.qaNote === 'string' ? inc.qaNote.slice(0, 300) : s.qaNote,
      };
    }),
  };
  for (const [sp, v] of Object.entries(incoming.cast ?? {})) {
    if (v && (v.engine === 'edge' || v.engine === 'vieneu') && typeof v.voiceId === 'string' && v.voiceId.length < 80) {
      next.cast[sp] = { engine: v.engine, voiceId: v.voiceId };
    }
  }
  writeFileSync(join(dir, 'dub_project.json'), JSON.stringify(next, null, 2));
  return next;
}

export async function extractDub(params: {
  itemId: string;
  url?: string;
  videoPath?: string;
  sourceItemId?: string;
  parentId?: string;
  separate?: boolean;
  ocr?: boolean;
  asrModel?: string;
  sourceLang?: string;
  targetLang?: string;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{ transcript: TranscriptSource; project: DubProject; staticAudit: DubStaticAudit }> {
  const safe = dubItemIdOf(params.itemId);
  const dir = dubDirFor(params.itemId);
  const prevProj = readJson<DubProject>(join(dir, 'dub_project.json'));
  const origSourceItemId = params.sourceItemId
    ? sanitizeItemId(params.sourceItemId)
    : resolveDubInspectedItemId(params.itemId, prevProj);

  let videoAbs = resolve(INSPECTED_DIR, origSourceItemId, 'source.mp4');
  if (params.videoPath && existsSync(resolve(ROOT, params.videoPath))) {
    videoAbs = resolve(ROOT, params.videoPath);
  } else if (!existsSync(videoAbs) && prevProj?.video && existsSync(resolve(ROOT, prevProj.video))) {
    videoAbs = resolve(ROOT, prevProj.video);
  } else if (!existsSync(videoAbs)) {
    const fallbackAbs = resolve(INSPECTED_DIR, safe, 'source.mp4');
    if (existsSync(fallbackAbs)) {
      videoAbs = fallbackAbs;
    } else {
      if (!params.url) throw new Error('Chưa tải video nguồn và thiếu URL để tải.');
      params.onProgress?.(3, 'Đang tải video nguồn…');
      await inspectTrendUrl({
        url: params.url,
        itemId: origSourceItemId || safe,
        onProgress: (p, m) => params.onProgress?.(3 + p * 0.3, m),
      });
      videoAbs = resolve(INSPECTED_DIR, origSourceItemId || safe, 'source.mp4');
    }
  }
  const inspDir = dirname(videoAbs).startsWith(INSPECTED_DIR) ? dirname(videoAbs) : resolve(INSPECTED_DIR, origSourceItemId || safe);
  const inspection = readJson<Record<string, unknown>>(resolve(inspDir, 'inspection.json')) ?? {};
  mkdirSync(dir, { recursive: true });
  const py = existsSync(resolve(ROOT, '.venv/bin/python')) ? resolve(ROOT, '.venv/bin/python') : 'python3';
  const allowedModels = new Set(['small', 'medium', 'large-v3-turbo', 'large-v3']);
  const model = params.asrModel && allowedModels.has(params.asrModel) ? params.asrModel : 'large-v3-turbo';
  const titleStr = String(inspection.title ?? prevProj?.sourceTitle ?? prevProj?.title ?? '').trim();

  await new Promise<void>((ok, fail) => {
    const args = [
      'core/analyze/extract_dub.py',
      '--video', videoAbs,
      '--out', dir,
      '--ffmpeg', ffmpegPath,
      '--id', dubIdFor(params.itemId),
      '--model', model,
      '--lang', params.sourceLang && params.sourceLang !== 'auto' ? params.sourceLang : 'auto',
    ];
    if (titleStr) args.push('--title', titleStr);
    if (params.separate) args.push('--separate');
    if (params.ocr === false) args.push('--no-ocr');
    const child = spawn(py, args, { cwd: ROOT });
    const tail: string[] = [];
    let buf = '';
    child.stderr?.on('data', (c: Buffer) => {
      buf += c.toString('utf8');
      const parts = buf.split(/\r?\n/);
      buf = parts.pop() ?? '';
      for (const line of parts) {
        const m = /^PROGRESS:(\d+):(.+)$/.exec(line.trim());
        if (m) params.onProgress?.(25 + Number(m[1]) * 0.75, m[2]);
        else if (line.trim()) tail.push(line.trim());
      }
    });
    child.on('error', fail);
    child.on('close', (code) => (code === 0 ? ok() : fail(new Error(tail.slice(-3).join(' ') || `extract_dub.py exit ${code}`))));
  });

  const transcript = readJson<TranscriptSource>(join(dir, 'transcript_source.json'));
  if (!transcript) throw new Error('Không đọc được transcript_source.json');
  if (!transcript.segments.length) throw new Error('Không nhận diện được lời thoại nào trong video này.');

  const target = params.targetLang || (transcript.sourceLang === 'vi' ? 'en' : 'vi');
  const defaultBand =
    transcript.detectedBand ??
    ((transcript.videoHeight ?? 1920) > (transcript.videoWidth ?? 1080)
      ? { yPct: 0.7, hPct: 0.12 }
      : { yPct: 0.84, hPct: 0.13 });
  const resolvedSourceItem = basename(inspDir) || origSourceItemId || safe;

  const base: DubProject = {
    id: dubIdFor(params.itemId),
    ...(params.parentId ? { parentId: params.parentId } : prevProj?.parentId ? { parentId: prevProj.parentId } : {}),
    sourceItemId: resolvedSourceItem,
    title: String(inspection.title ?? prevProj?.title ?? params.itemId).slice(0, 120),
    sourceUrl: String(inspection.url ?? params.url ?? prevProj?.sourceUrl ?? ''),
    sourceTitle: String(inspection.title ?? prevProj?.sourceTitle ?? ''),
    sourceDescription: String(inspection.description ?? prevProj?.sourceDescription ?? '').slice(0, 500),
    sourcePlatform: String(inspection.platform ?? prevProj?.sourcePlatform ?? ''),
    sourceLang: transcript.sourceLang,
    targetLang: target,
    asrModel: transcript.asrModel ?? model,
    video: relative(ROOT, videoAbs),
    cast: {},
    audioMode: transcript.separation.available ? 'keep_bgm' : 'cc0_bgm',
    subMode: 'clean_pill',
    bilingual: false,
    contentMode: 'dialogue',
    songStyle: 'poetic_faithful',
    renderEngine: 'ass_libass',
    subStyle: { ...DEFAULT_SUBTITLE_STYLE, positionY: Number((defaultBand.yPct + defaultBand.hPct / 2).toFixed(2)) },
    band: defaultBand,
    segments: transcript.segments.map((s) => ({ ...s, translated: '' })),
  };
  base.cast = defaultCast(base, transcript.speakers);
  writeFileSync(join(dir, 'dub_project.json'), JSON.stringify(base, null, 2));
  return { transcript, project: base, staticAudit: auditDubProjectStatic(base, transcript) };
}

/**
 * Create a completely independent new version (_v2, _v3…) from an existing Dub episode
 * so the original episode's files, transcript, translations, and rendered MP4s remain 100% untouched.
 */
export async function createFreshDubVersion(params: {
  sourceId: string;
  mode?: 'fresh_extract' | 'clone';
  asrModel?: string;
  separate?: boolean;
  ocr?: boolean;
  sourceLang?: string;
  targetLang?: string;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{
  newItemId: string;
  newDubId: string;
  transcript: TranscriptSource | null;
  project: DubProject;
  staticAudit: DubStaticAudit;
}> {
  const srcItem = dubItemIdOf(params.sourceId);
  const srcDubId = dubIdFor(srcItem);
  const srcDir = dubDirFor(srcItem);
  const { project: srcProj, transcript: srcTr } = readDub(srcItem);
  if (!srcProj) {
    throw new Error('Không tìm thấy dự án gốc để tạo bản mới.');
  }
  const origSourceItemId = resolveDubInspectedItemId(srcItem, srcProj);
  const newItemId = nextDubForkItemId(srcItem);
  const newDubId = dubIdFor(newItemId);
  const newDir = dubDirFor(newItemId);
  const mode = params.mode === 'clone' ? 'clone' : 'fresh_extract';

  if (mode === 'clone') {
    params.onProgress?.(20, `Đang nhân bản dữ liệu sang ${newDubId} (giữ nguyên bản cũ)…`);
    mkdirSync(newDir, { recursive: true });
    const clonedProj: DubProject = {
      ...structuredClone(srcProj),
      id: newDubId,
      parentId: srcDubId,
      sourceItemId: origSourceItemId,
    };
    writeFileSync(join(newDir, 'dub_project.json'), JSON.stringify(clonedProj, null, 2));
    for (const fn of ['transcript_source.json', 'bgm_only.wav', 'music_beats.json']) {
      const from = join(srcDir, fn);
      if (existsSync(from)) copyFileSync(from, join(newDir, fn));
    }
    params.onProgress?.(100, `Đã tạo bản mới ${newDubId}!`);
    return {
      newItemId,
      newDubId,
      transcript: srcTr,
      project: clonedProj,
      staticAudit: auditDubProjectStatic(clonedProj, srcTr),
    };
  }

  params.onProgress?.(5, `Khởi tạo bản mới ${newDubId} & bóc tách v3 (giữ nguyên ${srcDubId})…`);
  const out = await extractDub({
    itemId: newItemId,
    url: srcProj.sourceUrl || undefined,
    videoPath: srcProj.video || undefined,
    sourceItemId: origSourceItemId,
    parentId: srcDubId,
    separate: params.separate !== false,
    ocr: params.ocr !== false,
    asrModel: params.asrModel || 'large-v3-turbo',
    sourceLang: params.sourceLang || srcProj.sourceLang || 'auto',
    targetLang: params.targetLang || srcProj.targetLang || 'vi',
    onProgress: params.onProgress,
  });
  return {
    newItemId,
    newDubId,
    ...out,
  };
}

export async function ensureMusicBeats(itemId: string): Promise<DubMusicAnalysis | null> {
  const dir = dubDirFor(itemId);
  const beatsFile = join(dir, 'music_beats.json');
  const cached = readJson<DubMusicAnalysis>(beatsFile);
  if (cached && Array.isArray(cached.beats)) return cached;

  const transcript = readJson<TranscriptSource>(join(dir, 'transcript_source.json'));
  if (transcript?.musicAnalysis?.beats?.length) {
    writeFileSync(beatsFile, JSON.stringify(transcript.musicAnalysis, null, 2));
    return transcript.musicAnalysis;
  }

  const proj = readJson<DubProject>(join(dir, 'dub_project.json'));
  if (!proj) return null;
  const videoAbs = resolve(ROOT, proj.video);
  if (!existsSync(videoAbs)) return null;

  const py = existsSync(resolve(ROOT, '.venv/bin/python')) ? resolve(ROOT, '.venv/bin/python') : 'python3';
  await new Promise<void>((ok, fail) => {
    const child = spawn(
      py,
      [
        'core/analyze/extract_dub.py',
        '--video', videoAbs,
        '--out', dir,
        '--ffmpeg', ffmpegPath,
        '--id', dubIdFor(itemId),
        '--beats-only',
      ],
      { cwd: ROOT },
    );
    child.on('error', fail);
    child.on('close', (code) => (code === 0 ? ok() : fail(new Error(`beats-only exit ${code}`))));
  }).catch(() => {});

  return readJson<DubMusicAnalysis>(beatsFile);
}

export function applyOfficialLyrics(
  itemId: string,
  opts: { plainLyrics?: string; syncedLyrics?: string; replaceTimings?: boolean },
): { project: DubProject; replacedCount: number } {
  const dir = dubDirFor(itemId);
  const prev = readJson<DubProject>(join(dir, 'dub_project.json'));
  if (!prev) throw new Error('Chưa bóc tách video này.');
  const transcript = readJson<TranscriptSource>(join(dir, 'transcript_source.json'));
  const rawRef = (opts.plainLyrics || opts.syncedLyrics || '').trim();
  const next: DubProject = {
    ...prev,
    contentMode: 'song',
    audioMode: 'keep_original',
    referenceLyrics: rawRef.slice(0, 14_000),
    subStyle: prev.subStyle?.lyricEffect && prev.subStyle.lyricEffect !== 'none'
      ? prev.subStyle
      : { ...DEFAULT_SONG_SUBTITLE_STYLE, positionY: prev.subStyle?.positionY ?? 0.85 },
  };
  let replacedCount = 0;
  if (opts.replaceTimings && opts.syncedLyrics?.trim()) {
    const parsed = parseSyncedLrc(opts.syncedLyrics, transcript?.durationSec);
    if (parsed.length >= 2) {
      const defaultSp = Object.keys(prev.cast)[0] ?? 'SPEAKER_00';
      next.segments = parsed.map((line, idx) => ({
        id: idx + 1,
        start: line.start,
        end: line.end,
        speaker: defaultSp,
        text: line.text,
        translated: '',
        source: 'lrc_synced',
      }));
      replacedCount = parsed.length;
    }
  }
  writeFileSync(join(dir, 'dub_project.json'), JSON.stringify(next, null, 2));
  return { project: next, replacedCount };
}

export function checkDubProject(itemId: string): string[] {
  const p = readJson<DubProject>(join(dubDirFor(itemId), 'dub_project.json'));
  return p ? validateProject(p) : ['Chưa có dự án dịch.'];
}

export function buildTranslatePrompt(itemId: string, targetLang: string): string {
  const id = dubIdFor(itemId);
  const proj = readJson<DubProject>(join(dubDirFor(itemId), 'dub_project.json'));
  const safe = resolveDubInspectedItemId(itemId, proj);
  const gridPath = `workspace/trends/inspected/${safe}/frames_4x4.jpg`;
  const hasGrid = existsSync(resolve(ROOT, gridPath));
  const lang = targetLang.startsWith('en') ? 'Tiếng Anh' : 'Tiếng Việt';
  const mode = proj?.contentMode ?? 'dialogue';
  const songStyle = proj?.songStyle ?? 'poetic_faithful';
  const modeDesc =
    mode === 'song'
      ? songStyle === 'singable_rhyme'
        ? `CHẾ ĐỘ BÀI HÁT / MV — PHÓNG TÁC CÓ VẦN ĐIỆU (HÁT THEO ĐƯỢC): dịch theo khổ thơ 2–4 câu, gieo vần tự nhiên êm tai và giữ nhịp hát khớp cảm xúc toàn bài.`
        : `CHẾ ĐỘ BÀI HÁT / MV — MƯỢT GIÀU CHẤT THƠ (GIỮ SÁT Ý GỐC): dịch theo khổ thơ 2–4 câu, giữ hình ảnh ẩn dụ cổ phong/thơ ca, ngôn từ uyển chuyển, tuyệt đối không dịch word-by-word khô cứng.`
      : mode === 'cinema'
        ? `CHẾ ĐỘ PHIM / KỂ CHUYỆN: ngôn ngữ điện ảnh chuẩn ngữ pháp ${lang}, giữ chiều sâu cảm xúc và ma trận xưng hô nhất quán.`
        : mode === 'knowledge'
          ? `CHẾ ĐỘ KIẾN THỨC / REVIEW: chuẩn thuật ngữ, mạch lạc, súc tích, đúng ngữ pháp ${lang}.`
          : `CHẾ ĐỘ HỘI THOẠI / HÀI / MEME: tự nhiên như người bản xứ nói, giữ đúng punchline và xưng hô hợp nhân vật.`;
  const hasRefLyrics = Boolean(proj?.referenceLyrics?.trim());

  return [
    `Đọc skill .agents/skills/video-localizer/SKILL.md (v3 — Context-First & Tín-Đạt-Nhã) rồi dịch dự án workspace/dub/${id}/dub_project.json sang ${lang} (targetLang="${targetLang}").`,
    modeDesc,
    hasGrid ? `Xem ảnh ngữ cảnh ${gridPath} để nắm nhân vật, giới tính, bối cảnh (cổ trang/hiện đại/anime) và tông cảm xúc trước khi dịch.` : '',
    hasRefLyrics ? `Dự án có trường referenceLyrics (lời bài hát chuẩn) — hãy đối chiếu nó như ground truth để sửa sạch lỗi Whisper nghe nhầm trong repairedSource!` : '',
    `Thực hiện đủ 3 bước: (1) Đọc hết 100% kịch bản trước để lập storyArc, pronounMatrix, glossary và nhóm câu bị Whisper cắt giữa câu/khổ thơ; (2) Dịch gộp trọn câu/khổ theo chuẩn Tín-Đạt-Nhã chống dịch máy/Hán-Việt sống rồi chia mượt lại theo từng id; (3) Đọc liền mạch toàn bộ bản dịch như biên tập viên bản xứ để tự chuốt lại mọi câu còn lủng củng hoặc gãy mạch. Không đổi id/start/end/speaker/text.`,
  ]
    .filter(Boolean)
    .join('\n');
}
