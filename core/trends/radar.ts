import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { listAllFormats } from '../formats/registry.js';
import { PROVIDER_CATALOG, runProviderScan } from './providers/registry.js';
import { matchesQueryFilter, scoreRawItem, sortTrendItems } from './scorer.js';
import type {
  PlatformId,
  ProviderStatus,
  RawTrendItem,
  TrendScanFilter,
  TrendScanResult,
  TrendSettings,
  TrendVideoItem,
  ViralDnaSpec,
  VisualThumbnailSignals,
} from './types.js';

const TRENDS_DIR = resolve(process.cwd(), 'workspace/trends');
const SCANS_DIR = resolve(TRENDS_DIR, 'scans');
const INSPECTED_DIR = resolve(TRENDS_DIR, 'inspected');
const DNA_CACHE_DIR = resolve(TRENDS_DIR, 'dna_cache');
const LATEST_SCAN_PATH = resolve(SCANS_DIR, 'latest.json');
const SETTINGS_PATH = resolve(TRENDS_DIR, 'settings.json');
const CACHE_TTL_MS = 30 * 60 * 1000;

interface CachedScanFile {
  scannedAt: string;
  rawItems: RawTrendItem[];
  providerStatuses: ProviderStatus[];
}

function ensureTrendDirs(): void {
  mkdirSync(SCANS_DIR, { recursive: true });
  mkdirSync(INSPECTED_DIR, { recursive: true });
  mkdirSync(DNA_CACHE_DIR, { recursive: true });
}

export function sanitizeItemId(raw: string): string {
  const clean = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return clean || `vid_${createHash('sha1').update(raw).digest('hex').slice(0, 12)}`;
}

export function readTrendSettings(): TrendSettings {
  if (!existsSync(SETTINGS_PATH)) return { autoScanMinutes: 0, defaultRegion: 'VN' };
  try {
    return JSON.parse(readFileSync(SETTINGS_PATH, 'utf8')) as TrendSettings;
  } catch {
    return { autoScanMinutes: 0, defaultRegion: 'VN' };
  }
}

export function saveTrendSettings(patch: TrendSettings): TrendSettings {
  ensureTrendDirs();
  const next: TrendSettings = { ...readTrendSettings(), ...patch };
  writeFileSync(SETTINGS_PATH, JSON.stringify(next, null, 2));
  return next;
}

export function readCachedDna(itemId: string): ViralDnaSpec | null {
  const safe = sanitizeItemId(itemId);
  const p = resolve(DNA_CACHE_DIR, `${safe}.json`);
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as ViralDnaSpec;
  } catch {
    return null;
  }
}

export function saveCachedDna(itemId: string, dna: ViralDnaSpec): string {
  ensureTrendDirs();
  const safe = sanitizeItemId(itemId);
  const p = resolve(DNA_CACHE_DIR, `${safe}.json`);
  writeFileSync(p, JSON.stringify(dna, null, 2));
  return p;
}

export function readInspectedData(itemId: string): {
  inspection: Record<string, unknown> | null;
  dna: ViralDnaSpec | null;
  hasGrid: boolean;
  gridUrl: string | null;
  videoUrl: string | null;
  outDirRel: string;
} {
  const safe = sanitizeItemId(itemId);
  const dir = resolve(INSPECTED_DIR, safe);
  const inspPath = resolve(dir, 'inspection.json');
  const gridPath = resolve(dir, 'frames_4x4.jpg');
  const videoPath = resolve(dir, 'source.mp4');
  let inspection: Record<string, unknown> | null = null;
  if (existsSync(inspPath)) {
    try {
      inspection = JSON.parse(readFileSync(inspPath, 'utf8')) as Record<string, unknown>;
    } catch {
      inspection = null;
    }
  }
  const hasGrid = existsSync(gridPath);
  const hasVideo = existsSync(videoPath);
  return {
    inspection,
    dna: readCachedDna(safe),
    hasGrid,
    gridUrl: hasGrid ? `/media/trends/inspected/${encodeURIComponent(safe)}/frames_4x4.jpg` : null,
    videoUrl: hasVideo ? `/media/trends/inspected/${encodeURIComponent(safe)}/source.mp4` : null,
    outDirRel: `workspace/trends/inspected/${safe}`,
  };
}

function readCachedScan(): CachedScanFile | null {
  if (!existsSync(LATEST_SCAN_PATH)) return null;
  try {
    return JSON.parse(readFileSync(LATEST_SCAN_PATH, 'utf8')) as CachedScanFile;
  } catch {
    return null;
  }
}

function scoreAndFormatScan(
  rawItems: RawTrendItem[],
  statuses: ProviderStatus[],
  scannedAt: string,
  fromCache: boolean,
  filter: TrendScanFilter
): TrendScanResult {
  // Always re-read all formats dynamically so newly created formats immediately re-tag cached items!
  const allFormats = listAllFormats();
  const scored: TrendVideoItem[] = rawItems.map((raw) => {
    const safe = sanitizeItemId(raw.id);
    const hasLocalInspection = existsSync(resolve(INSPECTED_DIR, safe, 'inspection.json'));
    const cachedDna = readCachedDna(safe);
    return scoreRawItem(raw, allFormats, {
      hasLocalInspection,
      hasCachedDna: Boolean(cachedDna),
      cachedDna,
    });
  });

  const platformCounts: Record<string, number> = {};
  for (const it of scored) {
    platformCounts[it.platform] = (platformCounts[it.platform] ?? 0) + 1;
  }

  const filtered = scored.filter((it) => matchesQueryFilter(it, filter));
  const sorted = sortTrendItems(filtered, filter.sortBy ?? 'hotScore', filter.sortDir ?? 'desc');
  const pageSize = Math.min(100, Math.max(5, Number(filter.pageSize ?? 20) || 20));
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, Number(filter.page ?? 1) || 1));
  const startIdx = (page - 1) * pageSize;

  return {
    ok: true,
    items: sorted.slice(startIdx, startIdx + pageSize),
    total,
    page,
    pageSize,
    totalPages,
    platformCounts,
    providerStatuses: statuses,
    scannedAt,
    fromCache,
  };
}

async function classifyThumbnailsBatch(items: RawTrendItem[]): Promise<Record<string, VisualThumbnailSignals>> {
  const targets = items
    .filter((it) => !it.isTopicRadarOnly && Boolean(it.thumbnail) && !it.visualSignals)
    .map((it) => ({ id: it.id, thumbnail: it.thumbnail }));
  if (targets.length === 0) return {};

  const pyBin = existsSync(resolve(process.cwd(), '.venv/bin/python'))
    ? resolve(process.cwd(), '.venv/bin/python')
    : 'python3';
  const scriptPath = resolve(process.cwd(), 'core/trends/visual_classifier.py');
  if (!existsSync(scriptPath)) return {};

  return new Promise((resolveOut) => {
    const child = spawn(pyBin, [scriptPath], { cwd: process.cwd() });
    let stdout = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGTERM');
      resolveOut({});
    }, 15_000);

    child.stdout?.on('data', (chunk: Buffer) => {
      stdout += chunk.toString('utf8');
    });
    child.on('error', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveOut({});
    });
    child.on('close', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        const parsed = JSON.parse(stdout.trim() || '{}') as {
          ok?: boolean;
          results?: Record<string, VisualThumbnailSignals>;
        };
        resolveOut(parsed.ok && parsed.results ? parsed.results : {});
      } catch {
        resolveOut({});
      }
    });
    try {
      child.stdin?.write(JSON.stringify({ items: targets }));
      child.stdin?.end();
    } catch {
      // ignore stdin errors
    }
  });
}

export async function scanTrends(opts: {
  forceRefresh?: boolean;
  filter?: TrendScanFilter;
  limitPerPlatform?: number;
  onProgress?: (pct: number, message: string) => void;
}): Promise<TrendScanResult> {
  ensureTrendDirs();
  const filter = opts.filter ?? {};
  const cached = readCachedScan();
  const cacheAgeMs = cached ? Date.now() - Date.parse(cached.scannedAt) : Infinity;

  if (!opts.forceRefresh && cached && cached.rawItems.length > 0 && cacheAgeMs < CACHE_TTL_MS) {
    opts.onProgress?.(100, 'Đang nạp nhanh từ cache…');
    return scoreAndFormatScan(cached.rawItems, cached.providerStatuses, cached.scannedAt, true, filter);
  }

  const settings = readTrendSettings();
  const platforms =
    filter.platforms && filter.platforms.length > 0
      ? filter.platforms
      : PROVIDER_CATALOG.filter((p) => p.enabledByDefault && p.kind !== 'inspector_only').map((p) => p.id);

  const { rawItems, statuses } = await runProviderScan(platforms, {
    query: filter.query,
    region: filter.region ?? settings.defaultRegion ?? 'VN',
    limitPerPlatform: opts.limitPerPlatform ?? 14,
    settings,
    onProgress: opts.onProgress,
  });

  opts.onProgress?.(96, 'Đang nhận diện hình thumbnail (Người thật vs Faceless/AI, 0-token)…');
  const visualMap = await classifyThumbnailsBatch(rawItems);
  for (const item of rawItems) {
    if (visualMap[item.id]) {
      item.visualSignals = visualMap[item.id];
    }
  }

  opts.onProgress?.(98, 'Đang chấm điểm độ hot & đánh giá AI…');

  // Replace items for every platform that was just scanned; only keep cached items
  // from platforms that were NOT part of this targeted refresh (or failed with 0 items).
  const refreshedPlatforms = new Set(
    statuses.filter((s) => s.ok && s.count > 0).map((s) => s.platform)
  );
  const byId = new Map<string, RawTrendItem>();
  if (cached && opts.filter?.platforms?.length) {
    for (const old of cached.rawItems) {
      if (!refreshedPlatforms.has(old.platform)) {
        byId.set(old.id, old);
      }
    }
  }
  for (const fresh of rawItems) byId.set(fresh.id, fresh);
  const merged = [...byId.values()];
  const scannedAt = new Date().toISOString();

  writeFileSync(
    LATEST_SCAN_PATH,
    JSON.stringify({ scannedAt, rawItems: merged, providerStatuses: statuses }, null, 2)
  );

  return scoreAndFormatScan(merged, statuses, scannedAt, false, filter);
}

export function listTrendsFromCache(filter: TrendScanFilter): TrendScanResult {
  const cached = readCachedScan();
  if (!cached) {
    return {
      ok: true,
      items: [],
      total: 0,
      page: 1,
      pageSize: filter.pageSize ?? 20,
      totalPages: 1,
      platformCounts: {},
      providerStatuses: [],
      scannedAt: '',
      fromCache: true,
    };
  }
  return scoreAndFormatScan(cached.rawItems, cached.providerStatuses, cached.scannedAt, true, filter);
}

export function inferPlatformFromUrl(url: string): PlatformId {
  const u = url.toLowerCase();
  if (u.includes('youtube.com') || u.includes('youtu.be')) return 'youtube';
  if (u.includes('tiktok.com')) return 'tiktok';
  if (u.includes('bilibili.com') || u.includes('b23.tv')) return 'bilibili';
  if (u.includes('douyin.com')) return 'douyin';
  if (u.includes('instagram.com')) return 'instagram';
  if (u.includes('facebook.com') || u.includes('fb.watch')) return 'facebook';
  if (u.includes('reddit.com') || u.includes('redd.it')) return 'reddit';
  if (u.includes('x.com') || u.includes('twitter.com')) return 'x';
  return 'other';
}

export async function inspectTrendUrl(params: {
  url: string;
  itemId?: string;
  onProgress?: (pct: number, message: string) => void;
}): Promise<{
  item: TrendVideoItem;
  inspection: Record<string, unknown>;
  dna: ViralDnaSpec | null;
  gridUrl: string | null;
  outDirRel: string;
}> {
  ensureTrendDirs();
  const url = params.url.trim();
  const id = sanitizeItemId(params.itemId || `url_${createHash('sha1').update(url).digest('hex').slice(0, 12)}`);
  const outDir = resolve(INSPECTED_DIR, id);
  const pyBin = existsSync(resolve(process.cwd(), '.venv/bin/python'))
    ? resolve(process.cwd(), '.venv/bin/python')
    : 'python3';

  params.onProgress?.(5, 'Đang khởi chạy bóc tách (yt-dlp + ffmpeg + faster-whisper)…');

  await new Promise<void>((resolveProc, rejectProc) => {
    const child = spawn(
      pyBin,
      ['core/analyze/inspect_single_video.py', '--url', url, '--out', outDir, '--model', 'base'],
      { cwd: process.cwd() }
    );
    let errBuf = '';
    const errLines: string[] = [];
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGTERM');
      const tail = errLines.slice(-2).join(' ').trim();
      rejectProc(new Error(`Bóc tách video quá thời gian chờ (180s).${tail ? ` Chi tiết: ${tail}` : ''}`));
    }, 180_000);

    child.stderr?.on('data', (chunk: Buffer) => {
      errBuf += chunk.toString('utf8');
      const parts = errBuf.split(/\r?\n/);
      errBuf = parts.pop() ?? '';
      for (const rawLine of parts) {
        const line = rawLine.trim();
        if (!line) continue;
        const m = /^PROGRESS:(\d+):(.+)$/.exec(line);
        if (m) {
          params.onProgress?.(Math.min(99, Math.max(1, Number(m[1]))), m[2].trim());
        } else {
          errLines.push(line);
        }
      }
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      rejectProc(err);
    });

    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (errBuf.trim()) {
        const m = /^PROGRESS:(\d+):(.+)$/.exec(errBuf.trim());
        if (m) params.onProgress?.(Math.min(99, Math.max(1, Number(m[1]))), m[2].trim());
        else errLines.push(errBuf.trim());
      }
      if (code === 0) resolveProc();
      else rejectProc(new Error(errLines.slice(-4).join(' ') || `inspect_single_video.py exited ${code}`));
    });
  });

  params.onProgress?.(99, 'Đang hoàn tất dữ liệu kiểm tra…');

  const inspPath = resolve(outDir, 'inspection.json');
  const inspection = JSON.parse(readFileSync(inspPath, 'utf8')) as Record<string, unknown>;
  const platform = inferPlatformFromUrl(url);
  const views = Number(inspection.viewCount ?? 0) || 50_000;
  const likes = Number(inspection.likeCount ?? 0) || Math.round(views * 0.05);
  const comments = Number(inspection.commentCount ?? 0) || Math.round(views * 0.005);
  const uploadStr = String(inspection.uploadDate ?? '');
  const isoPub =
    /^\d{8}$/.test(uploadStr)
      ? `${uploadStr.slice(0, 4)}-${uploadStr.slice(4, 6)}-${uploadStr.slice(6, 8)}T12:00:00Z`
      : new Date(Date.now() - 48 * 3600_000).toISOString();

  const rawItem: RawTrendItem = {
    id,
    platform,
    tier: platform === 'youtube' || platform === 'tiktok' || platform === 'bilibili' || platform === 'douyin' ? 'priority' : 'extended',
    title: String(inspection.title ?? url),
    description: String(inspection.description ?? ''),
    url,
    thumbnail: String(inspection.thumbnail ?? ''),
    author: String(inspection.author ?? 'Creator'),
    authorUrl: String(inspection.authorUrl ?? ''),
    publishedAt: isoPub,
    durationSec: Number(inspection.durationSec ?? 45) || 45,
    category: platform,
    region: 'GLOBAL',
    hashtags: [],
    views,
    likes,
    comments,
    shares: Math.round(views * 0.01),
  };

  // Upsert into latest scan cache so the inspected URL also appears in Tab 1 list
  const cached = readCachedScan();
  const prevRaw = cached?.rawItems ?? [];
  const nextRaw = [rawItem, ...prevRaw.filter((x) => x.id !== rawItem.id && x.url !== rawItem.url)];
  writeFileSync(
    LATEST_SCAN_PATH,
    JSON.stringify(
      {
        scannedAt: cached?.scannedAt || new Date().toISOString(),
        rawItems: nextRaw,
        providerStatuses: cached?.providerStatuses ?? [],
      },
      null,
      2
    )
  );

  const cachedDna = readCachedDna(id);
  const scored = scoreRawItem(rawItem, listAllFormats(), {
    hasLocalInspection: true,
    hasCachedDna: Boolean(cachedDna),
    cachedDna,
  });

  return {
    item: scored,
    inspection,
    dna: cachedDna,
    gridUrl: existsSync(resolve(outDir, 'frames_4x4.jpg')) ? `/media/trends/inspected/${encodeURIComponent(id)}/frames_4x4.jpg` : null,
    outDirRel: `workspace/trends/inspected/${id}`,
  };
}

export function buildDnaAnalysisPrompt(params: {
  itemId: string;
  title: string;
  url: string;
  platform: PlatformId;
  metricsSummary: string;
  outDirRel: string;
  dnaCacheRel: string;
}): string {
  return [
    `Sử dụng skill trend-scout (.agents/skills/trend-scout/SKILL.md) để giải mã DNA video hot "${params.title}" (${params.platform}, ${params.url}).`,
    `ĐỂ TIẾT KIỆM TOKEN TỐI ĐA: Giao subagent "channel-analyst" (Model: "flash") CHỈ đọc đúng 3 file:`,
    `1) ${params.outDirRel}/inspection.json`,
    `2) ${params.outDirRel}/frames_4x4.jpg`,
    `3) workspace/STUDIO_MEMORY.md (để tránh trùng ý tưởng đã làm)`,
    `Chỉ số độ hot hiện tại (0-token): ${params.metricsSummary}.`,
    `Hãy xuất JSON chuẩn theo schema ViralDnaSpec (gồm: id="${params.itemId}", sourceUrl, sourcePlatform, sourceTitle, analyzedAt, coreFormula, cameraAndPacing, castAndStaging, aiAndMonetizationAudit, matchSignals, và newTopicIdeas gồm ĐÚNG 3 chủ đề MỚI 100% khác hoàn toàn câu chuyện gốc nhưng giữ nguyên cấu trúc giữ chân) rồi lưu vào đúng file: ${params.dnaCacheRel}.`,
    `Không tự render video ở bước này — chỉ trả về tóm tắt ngắn gọn kết quả phân tích sau khi lưu ${params.dnaCacheRel}.`,
  ].join('\n');
}

// CLI entrypoint: `npm run trends:scan` / `npm run trends:inspect`
async function main() {
  const mode = process.argv[2];
  if (!mode || (mode !== 'scan' && mode !== 'inspect')) return;

  const getArg = (flag: string): string | undefined => {
    const i = process.argv.indexOf(flag);
    return i !== -1 ? process.argv[i + 1] : undefined;
  };

  if (mode === 'scan') {
    const platformsRaw = getArg('--platforms');
    const platforms = platformsRaw ? (platformsRaw.split(',').map((s) => s.trim()).filter(Boolean) as PlatformId[]) : undefined;
    const query = getArg('--query');
    const region = getArg('--region') ?? 'all';
    const limit = Number(getArg('--limit') ?? 10) || 10;
    const res = await scanTrends({
      forceRefresh: true,
      limitPerPlatform: limit,
      filter: { platforms, query, region, pageSize: 50 },
    });
    console.log(
      JSON.stringify(
        {
          ok: true,
          total: res.total,
          platformCounts: res.platformCounts,
          providerStatuses: res.providerStatuses,
          top5: res.items.slice(0, 5).map((it) => ({
            id: it.id,
            platform: it.platform,
            title: it.title,
            views: it.metrics.views,
            vph: it.metrics.vph,
            outlier: it.metrics.outlierScore,
            hotScore: it.metrics.hotScore,
            aiFeasibility: it.aiAssessment.aiFeasibility,
            studioFormat: it.aiAssessment.matchedFormatName ?? 'NEW_CANDIDATE',
            monetization: it.monetization.verdict,
          })),
        },
        null,
        2
      )
    );
    return;
  }

  if (mode === 'inspect') {
    const url = getArg('--url');
    if (!url) throw new Error('Missing --url <video_url>');
    const res = await inspectTrendUrl({ url, itemId: getArg('--id') });
    console.log(JSON.stringify({ ok: true, id: res.item.id, outDirRel: res.outDirRel, metrics: res.item.metrics }, null, 2));
  }
}

const isMain = process.argv[1]?.endsWith('radar.ts');
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
