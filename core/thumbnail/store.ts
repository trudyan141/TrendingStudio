import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import ffmpegPath from 'ffmpeg-static';
import type {
  ClipStoryGridInfo,
  FrameCandidate,
  FrameMineResult,
  SavedThumbnailItem,
  ThumbnailLayerState,
  ThumbnailPlatformId,
  ThumbnailVersionItem,
} from './types.js';

const require = createRequire(import.meta.url);
const ffprobePkg = require('ffprobe-static') as { path?: string };

const ROOT = resolve('.');
const MINER_SCRIPT = resolve(ROOT, 'core/thumbnail/frame_miner.py');

export function resolvePythonWithCv2(): string {
  const isWin = process.platform === 'win32';
  const candidates = isWin
    ? [
        resolve(ROOT, '.venv/Scripts/python.exe'),
        resolve(ROOT, '.venv-vieneu/Scripts/python.exe'),
        'python',
        'python3',
      ]
    : [
        resolve(ROOT, '.venv/bin/python3'),
        resolve(ROOT, '.venv/bin/python'),
        resolve(ROOT, '.venv-vieneu/bin/python3'),
        'python3',
        'python',
      ];
  for (const py of candidates) {
    if ((py.includes('/') || py.includes('\\')) && !existsSync(py)) continue;
    const probe = spawnSync(py, ['-c', 'import cv2, numpy'], { stdio: 'ignore', timeout: 4000 });
    if (probe.status === 0) return py;
  }
  return candidates[0];
}

function resolveFfmpegBin(): string {
  return (typeof ffmpegPath === 'string' && existsSync(ffmpegPath)) ? ffmpegPath : 'ffmpeg';
}

function resolveFfprobeBin(): string {
  const p = (ffprobePkg as { path?: string })?.path;
  return (typeof p === 'string' && existsSync(p)) ? p : 'ffprobe';
}

function runMiner(args: string[], timeoutMs = 60_000): Record<string, unknown> {
  const py = resolvePythonWithCv2();
  const proc = spawnSync(py, [MINER_SCRIPT, ...args], {
    encoding: 'utf8',
    timeout: timeoutMs,
    maxBuffer: 10 * 1024 * 1024,
  });
  const stdout = (proc.stdout || '').trim();
  const stderr = (proc.stderr || '').trim();
  const lastJsonLine = stdout.split(/\r?\n/).reverse().find((l) => l.trim().startsWith('{')) || stdout;
  let parsed: Record<string, unknown> = {};
  try {
    parsed = JSON.parse(lastJsonLine) as Record<string, unknown>;
  } catch {
    throw new Error(`frame_miner lỗi (${proc.status}): ${(stderr || stdout).slice(0, 260)}`);
  }
  if (!parsed.ok) {
    throw new Error(String(parsed.error || stderr || 'frame_miner thất bại'));
  }
  return parsed;
}

export function thumbnailsDirFor(episodeDir: string): string {
  const dir = join(episodeDir, 'thumbnails');
  mkdirSync(dir, { recursive: true });
  return dir;
}

function manifestPath(episodeDir: string): string {
  return join(thumbnailsDirFor(episodeDir), 'manifest.json');
}

function projectStatePath(episodeDir: string): string {
  return join(thumbnailsDirFor(episodeDir), 'thumb_project.json');
}

export function listSavedThumbnails(episodeId: string, episodeDir: string): SavedThumbnailItem[] {
  const p = join(episodeDir, 'thumbnails', 'manifest.json');
  if (!existsSync(p)) return [];
  try {
    const raw = JSON.parse(readFileSync(p, 'utf8')) as SavedThumbnailItem[];
    if (!Array.isArray(raw)) return [];
    const tDir = join(episodeDir, 'thumbnails');
    return raw
      .filter((item) => item?.filename && existsSync(join(tDir, item.filename)))
      .map((item) => {
        const st = statSync(join(tDir, item.filename));
        return {
          ...item,
          sizeBytes: st.size,
          url: `/media/output/${encodeURIComponent(episodeId)}/thumbnails/${encodeURIComponent(item.filename)}?t=${Math.floor(st.mtimeMs)}`,
        };
      });
  } catch {
    return [];
  }
}

export function readSavedProjectState(episodeDir: string): ThumbnailLayerState | null {
  const p = join(episodeDir, 'thumbnails', 'thumb_project.json');
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as ThumbnailLayerState;
  } catch {
    return null;
  }
}

export function saveProjectState(episodeDir: string, state: ThumbnailLayerState): void {
  writeFileSync(projectStatePath(episodeDir), JSON.stringify(state, null, 2));
}

export function mineVideoCandidates(params: {
  episodeId: string;
  episodeDir: string;
  videoFile: string;
  count?: number;
  force?: boolean;
}): FrameMineResult {
  const videoPath = resolve(params.episodeDir, params.videoFile);
  if (!existsSync(videoPath)) {
    throw new Error(`Không tìm thấy file video "${params.videoFile}".`);
  }
  const tDir = thumbnailsDirFor(params.episodeDir);
  const st = statSync(videoPath);
  const cacheMetaPath = join(tDir, 'candidates_meta.json');
  const sig = `${params.videoFile}|${st.size}|${Math.floor(st.mtimeMs)}|${params.count ?? 10}`;

  if (!params.force && existsSync(cacheMetaPath)) {
    try {
      const cached = JSON.parse(readFileSync(cacheMetaPath, 'utf8')) as FrameMineResult & { _sig?: string };
      if (
        cached._sig === sig &&
        Array.isArray(cached.candidates) &&
        cached.candidates.length > 0 &&
        existsSync(join(tDir, cached.candidates[0].file))
      ) {
        return {
          ...cached,
          candidates: cached.candidates.map((c) => ({
            ...c,
            url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${c.file}?t=${Math.floor(st.mtimeMs)}`,
          })),
        };
      }
    } catch {
      // re-mine
    }
  }

  const parsed = runMiner(
    [
      'mine',
      '--video',
      videoPath,
      '--out-dir',
      tDir,
      '--count',
      String(params.count ?? 10),
      '--ffmpeg',
      resolveFfmpegBin(),
      '--ffprobe',
      resolveFfprobeBin(),
    ],
    90_000,
  );

  const now = Date.now();
  const candidates = ((parsed.candidates as FrameCandidate[]) || []).map((c) => ({
    ...c,
    url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${c.file}?t=${now}`,
  }));

  const result: FrameMineResult = {
    ok: true,
    videoFile: params.videoFile,
    videoWidth: Number(parsed.videoWidth) || 1280,
    videoHeight: Number(parsed.videoHeight) || 720,
    durationSec: Number(parsed.durationSec) || 10,
    suggestedPlatform: (parsed.suggestedPlatform as ThumbnailPlatformId) || 'youtube_16x9',
    hasBottomSubtitleLikely: Boolean(parsed.hasBottomSubtitleLikely),
    hasTopRightWatermarkLikely: Boolean(parsed.hasTopRightWatermarkLikely),
    cutoutEngine: (parsed.cutoutEngine as FrameMineResult['cutoutEngine']) || 'none',
    candidates,
  };

  writeFileSync(cacheMetaPath, JSON.stringify({ ...result, _sig: sig }, null, 2));
  return result;
}

export function grabVideoFrameAt(params: {
  episodeId: string;
  episodeDir: string;
  videoFile: string;
  timeSec: number;
}): FrameCandidate {
  const videoPath = resolve(params.episodeDir, params.videoFile);
  if (!existsSync(videoPath)) throw new Error(`Không tìm thấy file video "${params.videoFile}".`);
  const tDir = thumbnailsDirFor(params.episodeDir);
  const candDir = join(tDir, 'candidates');
  mkdirSync(candDir, { recursive: true });
  const stamp = Math.round(Math.max(0, params.timeSec) * 10);
  const relFile = `candidates/grab_${stamp}.jpg`;
  const absOut = join(tDir, relFile);

  const parsed = runMiner([
    'grab',
    '--video',
    videoPath,
    '--time',
    String(Math.max(0, params.timeSec)),
    '--out',
    absOut,
    '--ffmpeg',
    resolveFfmpegBin(),
  ]);

  return {
    index: 99,
    timeSec: Number(parsed.timeSec) || params.timeSec,
    file: relFile,
    url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${relFile}?t=${Date.now()}`,
    score: Number(parsed.score) || 80,
    sharpness: Number(parsed.sharpness) || 70,
    contrast: Number(parsed.contrast) || 70,
    brightness: Number(parsed.brightness) || 120,
    hasFace: Boolean(parsed.hasFace),
    faceAreaRatio: Number(parsed.faceAreaRatio) || 0,
    focalX: Number(parsed.focalX) || 0.5,
    focalY: Number(parsed.focalY) || 0.45,
    bottomBusyScore: Number(parsed.bottomBusyScore) || 0,
    topRightBusyScore: Number(parsed.topRightBusyScore) || 0,
    tag: String(parsed.tag || 'grab_frame'),
  };
}

export function runSubjectCutout(params: {
  episodeId: string;
  episodeDir: string;
  sourceRelFile: string;
  focalX?: number;
  focalY?: number;
}): { ok: boolean; file: string; url: string; engine: string; hint?: string } {
  const tDir = thumbnailsDirFor(params.episodeDir);
  const absIn = resolve(tDir, params.sourceRelFile);
  if (!absIn.startsWith(tDir) || !existsSync(absIn)) {
    throw new Error('Không tìm thấy ảnh nguồn để tách nền chủ thể.');
  }
  const hash = createHash('sha256').update(params.sourceRelFile).digest('hex').slice(0, 12);
  const relOut = `cutouts/cut_${hash}.png`;
  const absOut = join(tDir, relOut);

  if (existsSync(absOut) && statSync(absOut).size > 1000) {
    return {
      ok: true,
      file: relOut,
      url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${relOut}?t=${Math.floor(statSync(absOut).mtimeMs)}`,
      engine: 'cached',
    };
  }

  const parsed = runMiner(
    [
      'cutout',
      '--input',
      absIn,
      '--out',
      absOut,
      '--focal-x',
      String(params.focalX ?? 0.5),
      '--focal-y',
      String(params.focalY ?? 0.45),
    ],
    60_000,
  );

  return {
    ok: true,
    file: relOut,
    url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${relOut}?t=${Date.now()}`,
    engine: String(parsed.engine || 'unknown'),
    hint: parsed.hint ? String(parsed.hint) : undefined,
  };
}

export function runLocalInpaint(params: {
  episodeId: string;
  episodeDir: string;
  sourceRelFile: string;
  region: 'top_right' | 'top_left' | 'bottom_sub' | 'custom';
  box?: string;
}): { ok: boolean; file: string; url: string; region: string } {
  const tDir = thumbnailsDirFor(params.episodeDir);
  const absIn = resolve(tDir, params.sourceRelFile);
  if (!absIn.startsWith(tDir) || !existsSync(absIn)) {
    throw new Error('Không tìm thấy ảnh nguồn để xóa watermark/phụ đề.');
  }
  const hash = createHash('sha256')
    .update(`${params.sourceRelFile}|${params.region}|${params.box || ''}`)
    .digest('hex')
    .slice(0, 12);
  const relOut = `inpainted/clean_${hash}.jpg`;
  const absOut = join(tDir, relOut);

  const args = ['inpaint', '--input', absIn, '--out', absOut, '--region', params.region];
  if (params.box) args.push('--box', params.box);
  runMiner(args, 30_000);

  return {
    ok: true,
    file: relOut,
    url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${relOut}?t=${Date.now()}`,
    region: params.region,
  };
}

export function saveUploadedFrame(params: {
  episodeId: string;
  episodeDir: string;
  dataUrl: string;
}): FrameCandidate {
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(params.dataUrl.trim());
  if (!m) throw new Error('Định dạng ảnh tải lên không hợp lệ (chỉ hỗ trợ JPG/PNG/WebP).');
  const ext = m[1].toLowerCase() === 'png' ? 'png' : 'jpg';
  const buf = Buffer.from(m[2], 'base64');
  const tDir = thumbnailsDirFor(params.episodeDir);
  const upDir = join(tDir, 'uploads');
  mkdirSync(upDir, { recursive: true });
  const hash = createHash('sha256').update(buf).digest('hex').slice(0, 10);
  const relFile = `uploads/up_${hash}.${ext}`;
  writeFileSync(join(tDir, relFile), buf);
  return {
    index: 100,
    timeSec: 0,
    file: relFile,
    url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${relFile}?t=${Date.now()}`,
    score: 90,
    sharpness: 85,
    contrast: 80,
    brightness: 125,
    hasFace: true,
    faceAreaRatio: 0.1,
    focalX: 0.5,
    focalY: 0.42,
    bottomBusyScore: 0,
    topRightBusyScore: 0,
    tag: 'uploaded_custom_image',
  };
}

export function saveExportedThumbnail(params: {
  episodeId: string;
  episodeDir: string;
  platformId: ThumbnailPlatformId;
  width: number;
  height: number;
  dataUrl: string;
  caption: string;
  ctrScore: number;
  state?: ThumbnailLayerState;
  customStem?: string;
}): SavedThumbnailItem {
  const m = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(params.dataUrl.trim());
  if (!m) throw new Error('Dữ liệu ảnh xuất không hợp lệ.');
  const ext = m[1].toLowerCase() === 'png' ? 'png' : m[1].toLowerCase() === 'webp' ? 'webp' : 'jpg';
  const buf = Buffer.from(m[2], 'base64');
  const tDir = thumbnailsDirFor(params.episodeDir);

  const safeStem = (params.customStem || `thumb_${params.platformId}`)
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || `thumb_${params.platformId}`;
  const filename = `${safeStem}.${ext}`;
  const absOut = join(tDir, filename);
  writeFileSync(absOut, buf);

  if (params.state) {
    saveProjectState(params.episodeDir, params.state);
  }

  const item: SavedThumbnailItem = {
    filename,
    url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${encodeURIComponent(filename)}?t=${Date.now()}`,
    platformId: params.platformId,
    width: params.width,
    height: params.height,
    sizeBytes: buf.length,
    caption: params.caption,
    ctrScore: params.ctrScore,
    updatedAt: new Date().toISOString(),
  };

  const existing = listSavedThumbnails(params.episodeId, params.episodeDir).filter((x) => x.filename !== filename);
  const next = [item, ...existing];
  writeFileSync(manifestPath(params.episodeDir), JSON.stringify(next, null, 2));
  return item;
}

export function deleteSavedThumbnail(episodeId: string, episodeDir: string, filename: string): SavedThumbnailItem[] {
  const safeName = filename.replace(/[/\\]/g, '');
  const tDir = join(episodeDir, 'thumbnails');
  const target = resolve(tDir, safeName);
  if (target.startsWith(tDir) && existsSync(target)) {
    try {
      unlinkSync(target);
    } catch {
      // ignore
    }
  }
  const next = listSavedThumbnails(episodeId, episodeDir).filter((x) => x.filename !== safeName);
  writeFileSync(manifestPath(episodeDir), JSON.stringify(next, null, 2));
  return next;
}

// ---------------------------------------------------------------------------
// Clip Story Grid (1 merged 4x4 image representing the full video at 0 tokens)
// ---------------------------------------------------------------------------

function sanitizeIdForInspect(s: string): string {
  return String(s || '').replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
}

export function resolveOrBuildClipGrid(params: {
  episodeId: string;
  episodeDir: string;
  dubDir?: string | null;
  recapDir?: string | null;
  videoFile?: string;
}): ClipStoryGridInfo | null {
  const tDir = thumbnailsDirFor(params.episodeDir);
  const gridRel = 'clip_story_grid.jpg';
  const gridAbs = join(tDir, gridRel);
  const toInfo = (sourceKind: ClipStoryGridInfo['sourceKind'], label: string): ClipStoryGridInfo => {
    const mtime = existsSync(gridAbs) ? Math.floor(statSync(gridAbs).mtimeMs) : Date.now();
    return {
      exists: true,
      file: gridRel,
      absPath: gridAbs,
      url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${gridRel}?t=${mtime}`,
      sourceKind,
      label,
    };
  };

  if (existsSync(gridAbs) && statSync(gridAbs).size > 2000) {
    return toInfo('generated_grid', 'Lưới toàn cảnh video (4×4)');
  }

  // 1. Check existing Recap contact_01.jpg
  if (params.recapDir) {
    const recapContact = join(params.recapDir, 'contact_01.jpg');
    if (existsSync(recapContact) && statSync(recapContact).size > 2000) {
      copyFileSync(recapContact, gridAbs);
      return toInfo('recap_contact', 'Lưới toàn phim Recap (contact_01.jpg)');
    }
  }

  // 2. Check existing Inspected Trend frames_4x4.jpg (used by Dub & Trend Cloner)
  const inspectedRoots: string[] = [];
  if (params.dubDir) {
    const dubProjPath = join(params.dubDir, 'dub_project.json');
    if (existsSync(dubProjPath)) {
      try {
        const dp = JSON.parse(readFileSync(dubProjPath, 'utf8')) as { sourceItemId?: string; video?: string };
        if (dp.sourceItemId) {
          inspectedRoots.push(resolve(ROOT, 'workspace/trends/inspected', sanitizeIdForInspect(dp.sourceItemId), 'frames_4x4.jpg'));
        }
        if (dp.video) {
          inspectedRoots.push(resolve(ROOT, dp.video, '..', 'frames_4x4.jpg'));
        }
      } catch {
        // ignore
      }
    }
  }
  const dubMetaPath = join(params.episodeDir, 'dub_meta.json');
  if (existsSync(dubMetaPath)) {
    try {
      const dm = JSON.parse(readFileSync(dubMetaPath, 'utf8')) as { sourceItemId?: string; itemId?: string };
      if (dm.sourceItemId) inspectedRoots.push(resolve(ROOT, 'workspace/trends/inspected', sanitizeIdForInspect(dm.sourceItemId), 'frames_4x4.jpg'));
      if (dm.itemId) inspectedRoots.push(resolve(ROOT, 'workspace/trends/inspected', sanitizeIdForInspect(dm.itemId), 'frames_4x4.jpg'));
    } catch {
      // ignore
    }
  }
  inspectedRoots.push(resolve(ROOT, 'workspace/trends/inspected', sanitizeIdForInspect(params.episodeId), 'frames_4x4.jpg'));
  for (const cand of inspectedRoots) {
    if (existsSync(cand) && statSync(cand).size > 2000) {
      copyFileSync(cand, gridAbs);
      return toInfo('inspected_4x4', 'Lưới nội dung gốc 4×4 (frames_4x4.jpg)');
    }
  }

  // 3. Check 3D / Motion / AI Cinema stills_qa.jpg
  const stillsQa = join(params.episodeDir, 'stills_qa.jpg');
  if (existsSync(stillsQa) && statSync(stillsQa).size > 2000) {
    copyFileSync(stillsQa, gridAbs);
    return toInfo('stills_qa', 'Lưới cảnh phim (stills_qa.jpg)');
  }

  // 4. Build 4x4 grid directly from the rendered MP4 at 0 tokens
  const videoName = params.videoFile || 'final.mp4';
  const videoPath = resolve(params.episodeDir, videoName);
  if (existsSync(videoPath)) {
    try {
      runMiner(
        [
          'grid',
          '--video',
          videoPath,
          '--out',
          gridAbs,
          '--ffmpeg',
          resolveFfmpegBin(),
          '--ffprobe',
          resolveFfprobeBin(),
        ],
        45_000,
      );
      if (existsSync(gridAbs)) {
        return toInfo('generated_grid', 'Lưới toàn cảnh video (tạo tự động 0 tok)');
      }
    } catch {
      // ignore grid failure gracefully
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Non-Destructive Thumbnail AI Version History (v1, v2, v3...)
// ---------------------------------------------------------------------------

function versionsJsonPath(episodeDir: string): string {
  return join(thumbnailsDirFor(episodeDir), 'versions.json');
}

export function versionsDirFor(episodeDir: string): string {
  const dir = join(thumbnailsDirFor(episodeDir), 'versions');
  mkdirSync(dir, { recursive: true });
  return dir;
}

function writeVersionsList(episodeDir: string, list: ThumbnailVersionItem[]): void {
  writeFileSync(versionsJsonPath(episodeDir), JSON.stringify(list, null, 2));
}

export function listThumbnailVersions(episodeId: string, episodeDir: string): ThumbnailVersionItem[] {
  const p = join(episodeDir, 'thumbnails', 'versions.json');
  if (!existsSync(p)) return [];
  try {
    const raw = JSON.parse(readFileSync(p, 'utf8')) as ThumbnailVersionItem[];
    if (!Array.isArray(raw)) return [];
    const tDir = join(episodeDir, 'thumbnails');
    return raw
      .filter((v) => v?.file && existsSync(join(tDir, v.file)))
      .map((v) => {
        const st = statSync(join(tDir, v.file));
        return {
          ...v,
          url: `/media/output/${encodeURIComponent(episodeId)}/thumbnails/${v.file}?t=${Math.floor(st.mtimeMs)}`,
        };
      });
  } catch {
    return [];
  }
}

export function addThumbnailVersion(
  episodeId: string,
  episodeDir: string,
  input: Omit<ThumbnailVersionItem, 'id' | 'versionNum' | 'label' | 'url' | 'createdAt'> & { label?: string },
): ThumbnailVersionItem {
  const existing = listThumbnailVersions(episodeId, episodeDir);
  const nextNum = existing.reduce((mx, v) => Math.max(mx, v.versionNum || 0), 0) + 1;
  const id = `v${nextNum}`;
  const item: ThumbnailVersionItem = {
    ...input,
    id,
    versionNum: nextNum,
    label: input.label || (input.parentId ? `${id} · Sửa từ ${input.parentId}` : `${id} · Tạo mới`),
    url: `/media/output/${encodeURIComponent(episodeId)}/thumbnails/${input.file}?t=${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  writeVersionsList(episodeDir, [item, ...existing]);
  return item;
}

export function toggleStarThumbnailVersion(
  episodeId: string,
  episodeDir: string,
  versionId: string,
): ThumbnailVersionItem[] {
  const list = listThumbnailVersions(episodeId, episodeDir).map((v) =>
    v.id === versionId ? { ...v, isStarred: !v.isStarred } : v,
  );
  writeVersionsList(episodeDir, list);
  return list;
}

export function deleteThumbnailVersion(
  episodeId: string,
  episodeDir: string,
  versionId: string,
): ThumbnailVersionItem[] {
  const tDir = thumbnailsDirFor(episodeDir);
  const list = listThumbnailVersions(episodeId, episodeDir);
  const target = list.find((v) => v.id === versionId);
  if (target) {
    const abs = resolve(tDir, target.file);
    if (abs.startsWith(tDir) && existsSync(abs)) {
      try {
        unlinkSync(abs);
      } catch {
        // ignore
      }
    }
  }
  const remaining = list.filter((v) => v.id !== versionId);
  writeVersionsList(episodeDir, remaining);
  return remaining;
}

/**
 * Picks up any image newly dropped into thumbnails/versions/ by external agents (e.g. Antigravity image-generator)
 * and registers it in versions.json automatically without overwriting prior versions.
 */
export function scanAntigravityDroppedVersions(
  episodeId: string,
  episodeDir: string,
  fallbackMeta?: {
    platformId?: ThumbnailPlatformId;
    width?: number;
    height?: number;
    language?: ThumbnailVersionItem['language'];
    textMode?: ThumbnailVersionItem['textMode'];
    title?: string;
    caption?: string;
    promptUsed?: string;
  },
): { added: number; versions: ThumbnailVersionItem[] } {
  const vDir = versionsDirFor(episodeDir);
  const current = listThumbnailVersions(episodeId, episodeDir);
  const knownFiles = new Set(current.map((v) => v.file));
  let added = 0;

  const files = readdirSync(vDir)
    .filter((f) => /\.(png|jpe?g|webp)$/i.test(f))
    .sort();
  for (const fname of files) {
    const rel = `versions/${fname}`;
    if (knownFiles.has(rel)) continue;
    addThumbnailVersion(episodeId, episodeDir, {
      parentId: null,
      kind: 'antigravity',
      file: rel,
      promptUsed: fallbackMeta?.promptUsed || 'Tạo bởi Antigravity Agent',
      provider: 'antigravity',
      model: 'antigravity-image-generator',
      platformId: fallbackMeta?.platformId || 'youtube_16x9',
      width: fallbackMeta?.width || 1280,
      height: fallbackMeta?.height || 720,
      language: fallbackMeta?.language || 'vi',
      textMode: fallbackMeta?.textMode || 'ai_text',
      caption: fallbackMeta?.caption || '',
      title: fallbackMeta?.title || episodeId,
      archetype: 'cinema',
      isStarred: false,
      label: undefined,
    });
    knownFiles.add(rel);
    added++;
  }
  return { added, versions: listThumbnailVersions(episodeId, episodeDir) };
}
