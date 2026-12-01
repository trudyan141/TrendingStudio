import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';
import { defaultCast, validateProject, type DubProject } from '../../engines/postprocess/dub_pipeline.js';
import { inspectTrendUrl, sanitizeItemId } from '../trends/radar.js';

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
  segments: Array<{
    id: number;
    start: number;
    end: number;
    speaker: string;
    text: string;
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

export function dubIdFor(itemId: string): string {
  return `dub_${sanitizeItemId(itemId)}`.slice(0, 64);
}

export function dubDirFor(itemId: string): string {
  return resolve(DUB_DIR, dubIdFor(itemId));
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
  staticAudit: DubStaticAudit | null;
} {
  const dir = dubDirFor(itemId);
  const transcript = readJson<TranscriptSource>(join(dir, 'transcript_source.json'));
  const project = readJson<DubProject>(join(dir, 'dub_project.json'));
  return {
    transcript,
    project,
    hasFinal: existsSync(resolve(ROOT, 'workspace/output', dubIdFor(itemId), 'final.mp4')),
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
  const rate = isEn ? 2.8 : 3.6;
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
  const next: DubProject = {
    ...prev,
    targetLang: String(incoming.targetLang || prev.targetLang).slice(0, 12),
    title: typeof incoming.title === 'string' && incoming.title.trim() ? incoming.title.trim().slice(0, 160) : prev.title,
    audioMode: audioModes.includes(incoming.audioMode) ? incoming.audioMode : prev.audioMode,
    subMode: subModes.includes(incoming.subMode) ? incoming.subMode : prev.subMode,
    bilingual: Boolean(incoming.bilingual),
    band:
      incoming.band && Number.isFinite(incoming.band.yPct) && Number.isFinite(incoming.band.hPct)
        ? {
            yPct: Math.min(0.95, Math.max(0.02, incoming.band.yPct)),
            hPct: Math.min(0.4, Math.max(0.04, incoming.band.hPct)),
          }
        : prev.band,
    translationSummary: typeof incoming.translationSummary === 'string' ? incoming.translationSummary.slice(0, 800) : prev.translationSummary,
    glossary: Array.isArray(incoming.glossary) ? incoming.glossary.slice(0, 40) : prev.glossary,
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
  separate?: boolean;
  ocr?: boolean;
  asrModel?: string;
  sourceLang?: string;
  targetLang?: string;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{ transcript: TranscriptSource; project: DubProject; staticAudit: DubStaticAudit }> {
  const safe = sanitizeItemId(params.itemId);
  const videoAbs = resolve(INSPECTED_DIR, safe, 'source.mp4');
  if (!existsSync(videoAbs)) {
    if (!params.url) throw new Error('Chưa tải video nguồn và thiếu URL để tải.');
    params.onProgress?.(3, 'Đang tải video nguồn…');
    await inspectTrendUrl({
      url: params.url,
      itemId: safe,
      onProgress: (p, m) => params.onProgress?.(3 + p * 0.3, m),
    });
  }
  const inspection = readJson<Record<string, unknown>>(resolve(INSPECTED_DIR, safe, 'inspection.json')) ?? {};
  const dir = dubDirFor(params.itemId);
  mkdirSync(dir, { recursive: true });
  const py = existsSync(resolve(ROOT, '.venv/bin/python')) ? resolve(ROOT, '.venv/bin/python') : 'python3';
  const allowedModels = new Set(['small', 'medium', 'large-v3-turbo', 'large-v3']);
  const model = params.asrModel && allowedModels.has(params.asrModel) ? params.asrModel : 'large-v3-turbo';
  const titleStr = String(inspection.title ?? '').trim();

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

  const base: DubProject = {
    id: dubIdFor(params.itemId),
    title: String(inspection.title ?? params.itemId).slice(0, 120),
    sourceUrl: String(inspection.url ?? params.url ?? ''),
    sourceTitle: String(inspection.title ?? ''),
    sourceDescription: String(inspection.description ?? '').slice(0, 500),
    sourcePlatform: String(inspection.platform ?? ''),
    sourceLang: transcript.sourceLang,
    targetLang: target,
    asrModel: transcript.asrModel ?? model,
    video: relative(ROOT, videoAbs),
    cast: {},
    audioMode: transcript.separation.available ? 'keep_bgm' : 'cc0_bgm',
    subMode: 'clean_pill',
    bilingual: false,
    band: defaultBand,
    segments: transcript.segments.map((s) => ({ ...s, translated: '' })),
  };
  base.cast = defaultCast(base, transcript.speakers);
  writeFileSync(join(dir, 'dub_project.json'), JSON.stringify(base, null, 2));
  return { transcript, project: base, staticAudit: auditDubProjectStatic(base, transcript) };
}

export function checkDubProject(itemId: string): string[] {
  const p = readJson<DubProject>(join(dubDirFor(itemId), 'dub_project.json'));
  return p ? validateProject(p) : ['Chưa có dự án dịch.'];
}

export function buildTranslatePrompt(itemId: string, targetLang: string): string {
  const id = dubIdFor(itemId);
  const safe = sanitizeItemId(itemId);
  const gridPath = `workspace/trends/inspected/${safe}/frames_4x4.jpg`;
  const hasGrid = existsSync(resolve(ROOT, gridPath));
  const lang = targetLang.startsWith('en') ? 'Tiếng Anh' : 'Tiếng Việt';
  return [
    `Đọc skill .agents/skills/video-localizer/SKILL.md rồi dịch chuẩn bản địa hóa (2-pass + tự sửa lỗi ASR đồng âm + lập Glossary & Nghĩa sát gốc) cho dự án workspace/dub/${id}/dub_project.json sang ${lang} (targetLang="${targetLang}").`,
    hasGrid ? `Hãy xem thêm ảnh ngữ cảnh ${gridPath} để nắm nhân vật, giới tính, meme/nhãn trên màn hình và tông giọng trước khi dịch.` : '',
    `Điền đầy đủ: translationSummary, glossary[], và với từng segment điền translated, repairedSource (nếu ASR sai đồng âm), literalMeaning (nghĩa sát gốc dễ hiểu cho người không biết ngoại ngữ đối chiếu), confidence (high|medium|low), qaNote (nếu có chơi chữ/tiếng lóng). Không đổi id/start/end/speaker/text.`,
    `Tuyệt đối không cắt mất từ khóa hoặc punchline gây cười khi rút gọn theo khung giờ. Xong chạy tự rà soát lại các câu confidence!=high rồi báo ngắn gọn số câu đã dịch, Glossary chính, và điểm chất lượng.`,
  ]
    .filter(Boolean)
    .join('\n');
}
