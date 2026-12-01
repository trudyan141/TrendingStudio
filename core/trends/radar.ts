import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { listAllFormats } from '../formats/registry.js';
import {
  PROVIDER_CATALOG,
  runProviderLoadMore,
  runProviderScan,
  summarizeCursors,
  type ProviderCursorBundle,
} from './providers/registry.js';
import { matchesQueryFilter, scoreRawItem, sortTrendItems } from './scorer.js';
import type {
  PlatformId,
  ProviderCursorInfo,
  ProviderStatus,
  RawTrendItem,
  TrendCacheStats,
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
const VISION_GRIDS_DIR = resolve(TRENDS_DIR, 'vision_grids');
const VISION_CACHE_PATH = resolve(TRENDS_DIR, 'vision_cache.json');
const TOPIC_SUMMARY_CACHE_PATH = resolve(TRENDS_DIR, 'topic_summary_cache.json');
const LATEST_SCAN_PATH = resolve(SCANS_DIR, 'latest.json');
const SETTINGS_PATH = resolve(TRENDS_DIR, 'settings.json');
const CACHE_TTL_MS = 30 * 60 * 1000;

export function readVisionCache(): Record<string, VisualThumbnailSignals> {
  if (!existsSync(VISION_CACHE_PATH)) return {};
  try {
    return JSON.parse(readFileSync(VISION_CACHE_PATH, 'utf8')) as Record<string, VisualThumbnailSignals>;
  } catch {
    return {};
  }
}

export function saveVisionCache(patch: Record<string, VisualThumbnailSignals>): Record<string, VisualThumbnailSignals> {
  ensureTrendDirs();
  const next = { ...readVisionCache(), ...patch };
  writeFileSync(VISION_CACHE_PATH, JSON.stringify(next, null, 2));
  return next;
}

interface CachedScanFile {
  scannedAt: string;
  rawItems: RawTrendItem[];
  providerStatuses: ProviderStatus[];
  activeRegion?: string;
  activeNicheId?: string;
  upstreamQuery?: string;
}

interface ScanSessionEntry {
  id: string;
  createdAt: number;
  cursors: ProviderCursorBundle;
  activeRegion: string;
  activeNicheId?: string;
  upstreamQuery?: string;
}

const SESSION_TTL_MS = 45 * 60 * 1000;
const activeScanSessions = new Map<string, ScanSessionEntry>();
let latestSessionId: string | undefined;

function pruneExpiredSessions(): void {
  const now = Date.now();
  for (const [id, entry] of activeScanSessions.entries()) {
    if (now - entry.createdAt > SESSION_TTL_MS) {
      activeScanSessions.delete(id);
    }
  }
  while (activeScanSessions.size > 6) {
    const oldestKey = activeScanSessions.keys().next().value;
    if (!oldestKey) break;
    activeScanSessions.delete(oldestKey);
  }
}

function getActiveSessionInfo(sessionId?: string): {
  sessionId?: string;
  hasMore: boolean;
  loadMorePlatforms: ProviderCursorInfo[];
} {
  pruneExpiredSessions();
  const targetId = sessionId || latestSessionId;
  if (!targetId) return { hasMore: false, loadMorePlatforms: [] };
  const entry = activeScanSessions.get(targetId);
  if (!entry) return { hasMore: false, loadMorePlatforms: [] };
  const info = summarizeCursors(entry.cursors);
  return {
    sessionId: entry.id,
    hasMore: info.some((c) => c.hasMore),
    loadMorePlatforms: info,
  };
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
  filter: TrendScanFilter,
  meta?: {
    sessionId?: string;
    activeRegion?: string;
    activeNicheId?: string;
    skipLocalQueryFilter?: boolean;
    addedCount?: number;
  }
): TrendScanResult {
  // Always re-read all formats + persistent vision_cache.json so cached CLIP/Flash labels apply immediately!
  const allFormats = listAllFormats();
  const visionCache = readVisionCache();
  const scored: TrendVideoItem[] = rawItems.map((raw) => {
    const safe = sanitizeItemId(raw.id);
    const hasLocalInspection = existsSync(resolve(INSPECTED_DIR, safe, 'inspection.json'));
    const cachedDna = readCachedDna(safe);
    const cachedVis = visionCache[raw.id];
    const enrichedRaw =
      cachedVis && (cachedVis.source === 'flash_vision' || !raw.visualSignals || raw.visualSignals.source === 'yunet')
        ? { ...raw, visualSignals: cachedVis }
        : raw;
    return scoreRawItem(enrichedRaw, allFormats, {
      hasLocalInspection,
      hasCachedDna: Boolean(cachedDna),
      cachedDna,
    });
  });

  const platformCounts: Record<string, number> = {};
  let videoCount = 0;
  let textCount = 0;
  for (const it of scored) {
    platformCounts[it.platform] = (platformCounts[it.platform] ?? 0) + 1;
    if (it.isTopicRadarOnly) textCount += 1;
    else videoCount += 1;
  }

  const effectiveFilter: TrendScanFilter = meta?.skipLocalQueryFilter ? { ...filter, query: undefined } : filter;
  const filtered = scored.filter((it) => matchesQueryFilter(it, effectiveFilter));
  const sorted = sortTrendItems(
    filtered,
    effectiveFilter.sortBy ?? 'hotScore',
    effectiveFilter.sortDir ?? 'desc',
    effectiveFilter.contentKind !== 'text'
  );
  const pageSize = Math.min(200, Math.max(5, Number(filter.pageSize ?? 30) || 30));
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(totalPages, Math.max(1, Number(filter.page ?? 1) || 1));
  const startIdx = (page - 1) * pageSize;
  const sess = getActiveSessionInfo(meta?.sessionId);

  return {
    ok: true,
    items: sorted.slice(startIdx, startIdx + pageSize),
    total,
    videoCount,
    textCount,
    page,
    pageSize,
    totalPages,
    platformCounts,
    providerStatuses: statuses,
    scannedAt,
    fromCache,
    sessionId: sess.sessionId,
    hasMore: sess.hasMore,
    loadMorePlatforms: sess.loadMorePlatforms,
    activeRegion: meta?.activeRegion,
    activeNicheId: meta?.activeNicheId,
    addedCount: meta?.addedCount,
  };
}

async function classifyThumbnailsBatch(items: RawTrendItem[]): Promise<Record<string, VisualThumbnailSignals>> {
  const visionCache = readVisionCache();
  const hits: Record<string, VisualThumbnailSignals> = {};
  const targets: Array<{ id: string; thumbnail: string }> = [];

  for (const it of items) {
    if (it.isTopicRadarOnly || !it.thumbnail) continue;
    const cached = visionCache[it.id];
    if (cached && (cached.source === 'flash_vision' || cached.source === 'clip_onnx')) {
      hits[it.id] = cached;
      continue;
    }
    targets.push({ id: it.id, thumbnail: it.thumbnail });
  }
  if (targets.length === 0) return hits;

  const pyBin = existsSync(resolve(process.cwd(), '.venv/bin/python'))
    ? resolve(process.cwd(), '.venv/bin/python')
    : 'python3';
  const scriptPath = resolve(process.cwd(), 'core/trends/visual_classifier.py');
  if (!existsSync(scriptPath)) return hits;

  const fresh = await new Promise<Record<string, VisualThumbnailSignals>>((resolveOut) => {
    const child = spawn(pyBin, [scriptPath], { cwd: process.cwd() });
    let stdout = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGTERM');
      resolveOut({});
    }, 35_000);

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

  if (Object.keys(fresh).length > 0) {
    const now = new Date().toISOString();
    const stamped: Record<string, VisualThumbnailSignals> = {};
    for (const [k, v] of Object.entries(fresh)) {
      stamped[k] = { ...v, verifiedAt: now };
    }
    saveVisionCache(stamped);
    return { ...hits, ...stamped };
  }
  return hits;
}

export async function prepareFlashVisionAuditGrid(itemIds: string[]): Promise<{
  ok: boolean;
  skippedCached: number;
  gridRelPath?: string;
  gridUrl?: string;
  manifest?: Array<{ slot: number; id: string; title: string }>;
  promptText?: string;
  estTokens?: number;
  error?: string;
}> {
  ensureTrendDirs();
  mkdirSync(VISION_GRIDS_DIR, { recursive: true });
  const cached = readCachedScan();
  if (!cached) return { ok: false, skippedCached: 0, error: 'Chưa có dữ liệu quét trend.' };

  const visionCache = readVisionCache();
  const byId = new Map(cached.rawItems.map((x) => [x.id, x]));
  const picked: RawTrendItem[] = [];
  let skippedCached = 0;

  for (const id of itemIds) {
    const it = byId.get(id);
    if (!it || it.isTopicRadarOnly || !it.thumbnail) continue;
    if (visionCache[id]?.source === 'flash_vision') {
      skippedCached += 1;
      continue;
    }
    picked.push(it);
    if (picked.length >= 16) break;
  }

  if (picked.length === 0) {
    return {
      ok: true,
      skippedCached,
      error: skippedCached > 0 ? `Tất cả ${skippedCached} clip đã được Flash Vision kiểm định trong cache (0 token).` : 'Không có video nào có thumbnail để kiểm định.',
    };
  }

  const pyBin = existsSync(resolve(process.cwd(), '.venv/bin/python'))
    ? resolve(process.cwd(), '.venv/bin/python')
    : 'python3';
  const scriptPath = resolve(process.cwd(), 'core/trends/visual_classifier.py');
  const gridName = `grid_${Date.now()}.jpg`;
  const gridAbs = resolve(VISION_GRIDS_DIR, gridName);
  const gridRel = `workspace/trends/vision_grids/${gridName}`;

  const gridOut = await new Promise<{ ok?: boolean; manifest?: Array<{ slot: number; id: string; title: string }>; error?: string }>((resolveOut) => {
    const child = spawn(pyBin, [scriptPath, '--make-grid', gridAbs], { cwd: process.cwd() });
    let stdout = '';
    child.stdout?.on('data', (c: Buffer) => { stdout += c.toString('utf8'); });
    child.on('close', () => {
      try { resolveOut(JSON.parse(stdout.trim() || '{}')); } catch { resolveOut({ ok: false, error: 'Grid parse error' }); }
    });
    child.on('error', (e) => resolveOut({ ok: false, error: e.message }));
    child.stdin?.write(JSON.stringify({ items: picked.map((p) => ({ id: p.id, title: p.title, thumbnail: p.thumbnail })) }));
    child.stdin?.end();
  });

  if (!gridOut.ok || !gridOut.manifest?.length) {
    return { ok: false, skippedCached, error: gridOut.error || 'Không tạo được ảnh lưới 4x4.' };
  }

  const manifestLines = gridOut.manifest.map((m) => `#${m.slot}: ${m.id} — "${m.title}"`).join('\n');
  const promptText = [
    `Đọc ảnh lưới 4x4 tại ${gridRel} (dùng model Flash để tiết kiệm token).`,
    `Mỗi ô được đánh số #1..#${gridOut.manifest.length} ứng với các video sau:`,
    manifestLines,
    `Với mỗi ô, hãy phân loại visualClass vào ĐÚNG 1 trong 5 nhãn: "human_talking_head" (người thật quay), "ai_3d_pixar" (nhân vật 3D Pixar / phim AI), "anime_donghua" (anime 2D / hoạt hình 3D / game PV), "faceless_2d_graphic" (hoạt hình 2D người que / đồ họa số liệu), "faceless_visual" (cảnh quay/3D không mặt người cận cảnh).`,
    `Merge kết quả trực tiếp vào file workspace/trends/vision_cache.json theo dạng { "<id>": { "visualClass": "...", "source": "flash_vision", "faceCount": 0, "maxFaceAreaPct": 0, "totalFaceAreaPct": 0, "maxFaceConf": 0, "flatRatioPct": 0, "top3ColorPct": 0, "verifiedAt": "<ISO>" } } rồi báo ngắn gọn đã cập nhật bao nhiêu clip.`,
  ].join('\n');

  return {
    ok: true,
    skippedCached,
    gridRelPath: gridRel,
    gridUrl: `/media/trends/vision_grids/${encodeURIComponent(gridName)}`,
    manifest: gridOut.manifest,
    promptText,
    estTokens: 1032 + 300 + picked.length * 35,
  };
}

const VALID_VISUAL_CLASSES = new Set([
  'human_talking_head',
  'human_on_camera',
  'ai_3d_pixar',
  'anime_donghua',
  'faceless_2d_graphic',
  'faceless_visual',
]);

export async function runDirectGeminiVisionAudit(itemIds: string[]): Promise<{
  ok: boolean;
  needsApiKey?: boolean;
  model?: string;
  updatedCount?: number;
  skippedCached: number;
  usage?: { promptTokenCount: number; candidatesTokenCount: number; totalTokenCount: number };
  gridUrl?: string;
  error?: string;
}> {
  const settings = readTrendSettings();
  const apiKey = (settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  const model = (settings.geminiVisionModel || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';

  if (!apiKey) {
    return {
      ok: false,
      needsApiKey: true,
      skippedCached: 0,
      error: 'Chưa điền Gemini API Key — hãy dán key miễn phí từ Google AI Studio vào Cài đặt nguồn (không dùng Agent để tránh tốn token).',
    };
  }

  const prep = await prepareFlashVisionAuditGrid(itemIds);
  if (!prep.ok || !prep.gridRelPath || !prep.manifest?.length) {
    return {
      ok: Boolean(prep.ok),
      skippedCached: prep.skippedCached,
      updatedCount: 0,
      model,
      error: prep.error,
    };
  }

  const gridAbs = resolve(process.cwd(), prep.gridRelPath);
  const b64 = readFileSync(gridAbs).toString('base64');
  const slotList = prep.manifest.map((m) => `#${m.slot}=${m.id}`).join(', ');
  const compactPrompt = [
    `Classify each numbered tile in this 4x4 grid (${slotList}) into EXACTLY one class:`,
    `- "human_talking_head": real camera photo/video of real human person(s)`,
    `- "ai_3d_pixar": 3D Pixar/CGI cartoon character, anthropomorphic fruit/animal, or AI 3D film`,
    `- "anime_donghua": 2D anime, 3D Chinese donghua, or game trailer CGI character`,
    `- "faceless_2d_graphic": flat 2D stick figure, whiteboard cartoon, or financial chart/infographic`,
    `- "faceless_visual": cinematic nature/space/3D object/documentary scene without talking head`,
    `Return ONLY a JSON object mapping each video id to its class string.`,
  ].join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { inline_data: { mime_type: 'image/jpeg', data: b64 } },
            { text: compactPrompt },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: 0.1,
        maxOutputTokens: 512,
      },
    }),
    signal: AbortSignal.timeout(25_000),
  });

  const rawText = await resp.text();
  if (!resp.ok) {
    let msg = `Gemini API HTTP ${resp.status}`;
    try {
      const errJson = JSON.parse(rawText) as { error?: { message?: string } };
      if (errJson.error?.message) msg = `Gemini API (${model}): ${errJson.error.message}`;
    } catch {
      // keep status message
    }
    return { ok: false, model, skippedCached: prep.skippedCached, error: msg };
  }

  const data = JSON.parse(rawText) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
  };
  const jsonText = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '{}';
  let parsedMap: Record<string, string> = {};
  try {
    const cleaned = jsonText.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    parsedMap = JSON.parse(cleaned) as Record<string, string>;
  } catch {
    return { ok: false, model, skippedCached: prep.skippedCached, error: 'Gemini trả về JSON không hợp lệ.' };
  }

  const existing = readVisionCache();
  const now = new Date().toISOString();
  const patch: Record<string, VisualThumbnailSignals> = {};
  let updatedCount = 0;

  for (const m of prep.manifest) {
    const rawCls = String(parsedMap[m.id] ?? parsedMap[`#${m.slot}`] ?? '').trim();
    if (!VALID_VISUAL_CLASSES.has(rawCls)) continue;
    const prev = existing[m.id];
    patch[m.id] = {
      visualClass: rawCls as VisualThumbnailSignals['visualClass'],
      clipLabel: prev?.clipLabel,
      clipConfidence: 99,
      source: 'flash_vision',
      faceCount: prev?.faceCount ?? 0,
      maxFaceAreaPct: prev?.maxFaceAreaPct ?? 0,
      totalFaceAreaPct: prev?.totalFaceAreaPct ?? 0,
      maxFaceConf: prev?.maxFaceConf ?? 0,
      flatRatioPct: prev?.flatRatioPct ?? 0,
      top3ColorPct: prev?.top3ColorPct ?? 0,
      verifiedAt: now,
    };
    updatedCount += 1;
  }

  if (updatedCount > 0) saveVisionCache(patch);

  return {
    ok: true,
    model,
    updatedCount,
    skippedCached: prep.skippedCached,
    gridUrl: prep.gridUrl,
    usage: {
      promptTokenCount: Number(data.usageMetadata?.promptTokenCount ?? 0),
      candidatesTokenCount: Number(data.usageMetadata?.candidatesTokenCount ?? 0),
      totalTokenCount: Number(data.usageMetadata?.totalTokenCount ?? 0),
    },
  };
}

export interface TopicSummaryEntry {
  itemId: string;
  targetLang: 'vi' | 'en';
  translatedTitle: string;
  summary: string;
  keyPoints: string[];
  videoAngle: string;
  model: string;
  totalTokens: number;
  usedSearchGrounding?: boolean;
  createdAt: string;
}

export function readTopicSummaryCache(): Record<string, TopicSummaryEntry> {
  if (!existsSync(TOPIC_SUMMARY_CACHE_PATH)) return {};
  try {
    return JSON.parse(readFileSync(TOPIC_SUMMARY_CACHE_PATH, 'utf8')) as Record<string, TopicSummaryEntry>;
  } catch {
    return {};
  }
}

function saveTopicSummaryCache(key: string, entry: TopicSummaryEntry): void {
  ensureTrendDirs();
  const next = { ...readTopicSummaryCache(), [key]: entry };
  writeFileSync(TOPIC_SUMMARY_CACHE_PATH, JSON.stringify(next, null, 2));
}

async function fetchReadablePageText(url: string): Promise<string> {
  if (!url || !url.startsWith('http')) return '';
  // Skip search-result pages that block anonymous bots (Douyin/Weibo/Baidu search)
  if (/douyin\.com\/search|s\.weibo\.com\/weibo|baidu\.com\/s\?/i.test(url)) return '';
  try {
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.8',
      },
      redirect: 'follow',
      signal: AbortSignal.timeout(6500),
    });
    if (!resp.ok) return '';
    const html = await resp.text();
    const cleaned = html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
      .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;/gi, "'")
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned.slice(0, 4200);
  } catch {
    return '';
  }
}

export async function summarizeTopicViaGemini(params: {
  itemId: string;
  title: string;
  description?: string;
  url?: string;
  targetLang: 'vi' | 'en';
  forceRefresh?: boolean;
}): Promise<{
  ok: boolean;
  cached?: boolean;
  needsApiKey?: boolean;
  entry?: TopicSummaryEntry;
  error?: string;
}> {
  const lang = params.targetLang === 'en' ? 'en' : 'vi';
  const cacheKey = `${lang}:${sanitizeItemId(params.itemId)}`;
  if (!params.forceRefresh) {
    const hit = readTopicSummaryCache()[cacheKey];
    if (hit) return { ok: true, cached: true, entry: hit };
  }

  const settings = readTrendSettings();
  const apiKey = (settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  const model = (settings.geminiVisionModel || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
  if (!apiKey) {
    return {
      ok: false,
      needsApiKey: true,
      error: 'Chưa có Gemini API Key — hãy dán key miễn phí từ Google AI Studio vào Cài đặt nguồn.',
    };
  }

  const pageText = await fetchReadablePageText(params.url || '');
  const useSearch = pageText.length < 220;
  const outLangName = lang === 'en' ? 'English' : 'Vietnamese (Tiếng Việt tự nhiên, dễ hiểu)';
  const prompt = [
    `You are a viral content researcher. Summarize this trending topic in ${outLangName}.`,
    `Original title: ${params.title}`,
    params.description ? `Snippet: ${params.description}` : '',
    pageText ? `Article excerpt:\n${pageText}` : 'Note: Full article text could not be fetched directly; use your knowledge / search to explain what this trending topic is about accurately.',
    `Return ONLY a valid JSON object with keys:`,
    `- "translatedTitle": string (title translated cleanly into ${outLangName})`,
    `- "summary": string (3-4 clear sentences explaining what happened and why it is trending)`,
    `- "keyPoints": string[] (exactly 3 concise bullet facts/takeaways)`,
    `- "videoAngle": string (1 punchy 45-60s viral video hook + twist angle for this topic)`,
  ]
    .filter(Boolean)
    .join('\n');

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const reqBody: Record<string, unknown> = {
    contents: [{ parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0.2,
      maxOutputTokens: 650,
      ...(useSearch ? {} : { responseMimeType: 'application/json' }),
    },
    ...(useSearch ? { tools: [{ google_search: {} }] } : {}),
  };

  let resp = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(reqBody),
    signal: AbortSignal.timeout(25_000),
  });
  let rawText = await resp.text();

  // If google_search tool isn't enabled on this model/key, retry cleanly without tool
  if (!resp.ok && useSearch) {
    resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2, maxOutputTokens: 650 },
      }),
      signal: AbortSignal.timeout(25_000),
    });
    rawText = await resp.text();
  }

  if (!resp.ok) {
    let msg = `Gemini API HTTP ${resp.status}`;
    try {
      const ej = JSON.parse(rawText) as { error?: { message?: string } };
      if (ej.error?.message) msg = `Gemini API (${model}): ${ej.error.message}`;
    } catch {}
    return { ok: false, error: msg };
  }

  const data = JSON.parse(rawText) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    usageMetadata?: { totalTokenCount?: number };
  };
  const textOut = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim() ?? '';
  const jsonMatch = /\{[\s\S]*\}/.exec(textOut.replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
  let parsed: Partial<TopicSummaryEntry> = {};
  try {
    parsed = JSON.parse(jsonMatch ? jsonMatch[0] : textOut) as Partial<TopicSummaryEntry>;
  } catch {
    parsed = {
      translatedTitle: params.title,
      summary: textOut.slice(0, 600),
      keyPoints: [],
      videoAngle: '',
    };
  }

  const entry: TopicSummaryEntry = {
    itemId: params.itemId,
    targetLang: lang,
    translatedTitle: String(parsed.translatedTitle || params.title),
    summary: String(parsed.summary || textOut.slice(0, 500)),
    keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.map(String).slice(0, 4) : [],
    videoAngle: String(parsed.videoAngle || ''),
    model,
    totalTokens: Number(data.usageMetadata?.totalTokenCount ?? 0),
    usedSearchGrounding: useSearch,
    createdAt: new Date().toISOString(),
  };
  saveTopicSummaryCache(cacheKey, entry);
  return { ok: true, cached: false, entry };
}

function readEpisodeMemorySummary(): string {
  const memPath = resolve(process.cwd(), 'workspace/STUDIO_MEMORY.md');
  if (!existsSync(memPath)) return '';
  try {
    const raw = readFileSync(memPath, 'utf8');
    const start = raw.indexOf('## 1. Episode Registry');
    const end = raw.indexOf('## 2.');
    const slice = start !== -1 ? raw.slice(start, end > start ? end : start + 1800) : raw.slice(0, 1500);
    return slice.trim().slice(0, 1600);
  } catch {
    return '';
  }
}

function buildCompactInspectionPayload(inspection: Record<string, unknown>): Record<string, unknown> {
  let transcript = String(inspection.transcript ?? inspection.fullText ?? '').trim();
  if (!transcript && Array.isArray(inspection.segments)) {
    transcript = (inspection.segments as Array<{ text?: string }>)
      .map((s) => String(s?.text ?? '').trim())
      .filter(Boolean)
      .join(' ');
  }
  const shotTimestamps = Array.isArray(inspection.shotTimestamps)
    ? inspection.shotTimestamps.slice(0, 28)
    : undefined;
  return {
    title: String(inspection.title ?? '').slice(0, 220),
    description: String(inspection.description ?? '').slice(0, 420),
    durationSec: Number(inspection.durationSec ?? 0) || undefined,
    analyzedDurationSec: Number(inspection.analyzedDurationSec ?? 0) || undefined,
    width: Number(inspection.width ?? 0) || undefined,
    height: Number(inspection.height ?? 0) || undefined,
    totalShots: Number(inspection.totalShots ?? 0) || undefined,
    avgShotSec: Number(inspection.avgShotSec ?? 0) || undefined,
    shotTimestamps,
    language: inspection.language ? String(inspection.language) : undefined,
    wordCount: Number(inspection.wordCount ?? 0) || undefined,
    viewCount: Number(inspection.viewCount ?? 0) || undefined,
    likeCount: Number(inspection.likeCount ?? 0) || undefined,
    commentCount: Number(inspection.commentCount ?? 0) || undefined,
    transcript: transcript.slice(0, 2600),
  };
}

function normalizeViralDnaSpec(
  raw: Record<string, unknown>,
  meta: { itemId: string; url: string; platform: PlatformId; title: string; inspection: Record<string, unknown> }
): ViralDnaSpec {
  const cf = (raw.coreFormula && typeof raw.coreFormula === 'object' ? raw.coreFormula : {}) as Record<string, unknown>;
  const cp = (raw.cameraAndPacing && typeof raw.cameraAndPacing === 'object' ? raw.cameraAndPacing : {}) as Record<string, unknown>;
  const cs = (raw.castAndStaging && typeof raw.castAndStaging === 'object' ? raw.castAndStaging : {}) as Record<string, unknown>;
  const am = (raw.aiAndMonetizationAudit && typeof raw.aiAndMonetizationAudit === 'object' ? raw.aiAndMonetizationAudit : {}) as Record<string, unknown>;
  const ms = (raw.matchSignals && typeof raw.matchSignals === 'object' ? raw.matchSignals : {}) as Record<string, unknown>;

  const validEngines = new Set(['threejs-2d3d', 'hyperframes-remotion', 'ai-video']);
  const rawEngine = String(am.recommendedEngine ?? 'threejs-2d3d');
  const recommendedEngine = (validEngines.has(rawEngine) ? rawEngine : 'threejs-2d3d') as ViralDnaSpec['aiAndMonetizationAudit']['recommendedEngine'];

  const validVerdicts = new Set(['safe', 'caution', 'risky']);
  const rawVerdict = String(am.monetizationVerdict ?? 'caution');
  const monetizationVerdict = (validVerdicts.has(rawVerdict) ? rawVerdict : 'caution') as ViralDnaSpec['aiAndMonetizationAudit']['monetizationVerdict'];

  const toStrArr = (v: unknown, max = 12): string[] =>
    Array.isArray(v) ? v.map((x) => String(x ?? '').trim()).filter(Boolean).slice(0, max) : [];

  const durRaw = Array.isArray(ms.durationRange) ? ms.durationRange : [];
  const dMin = Math.max(5, Number(durRaw[0] ?? 20) || 20);
  const dMax = Math.max(dMin + 5, Number(durRaw[1] ?? 65) || 65);

  const rawIdeas = Array.isArray(raw.newTopicIdeas) ? raw.newTopicIdeas : [];
  const newTopicIdeas = rawIdeas
    .filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'))
    .slice(0, 3)
    .map((idea) => {
      const te = String(idea.targetEngine ?? recommendedEngine);
      return {
        title: String(idea.title ?? 'Chủ đề mới').trim(),
        hook: String(idea.hook ?? '').trim(),
        angle: String(idea.angle ?? '').trim(),
        targetEngine: (validEngines.has(te) ? te : recommendedEngine) as ViralDnaSpec['aiAndMonetizationAudit']['recommendedEngine'],
        targetDurationSec: Math.min(180, Math.max(15, Math.round(Number(idea.targetDurationSec ?? 50) || 50))),
      };
    });

  return {
    id: meta.itemId,
    sourceUrl: String(raw.sourceUrl || meta.url),
    sourcePlatform: meta.platform,
    sourceTitle: String(raw.sourceTitle || meta.title),
    analyzedAt: new Date().toISOString(),
    coreFormula: {
      hookPattern: String(cf.hookPattern ?? '').trim() || 'Mở đầu trực diện gây tò mò trong 3 giây đầu',
      hookDurationSec: Math.min(15, Math.max(1, Number(cf.hookDurationSec ?? 3) || 3)),
      emotionalArc: String(cf.emotionalArc ?? 'Setup -> Tension -> Reversal -> Takeaway').trim(),
      retentionBeats: toStrArr(cf.retentionBeats, 8),
      twistOrPayoff: String(cf.twistOrPayoff ?? '').trim(),
    },
    cameraAndPacing: {
      estimatedShots: Math.max(1, Math.round(Number(cp.estimatedShots ?? meta.inspection.totalShots ?? 8) || 8)),
      avgShotSec: Number((Number(cp.avgShotSec ?? meta.inspection.avgShotSec ?? 4.0) || 4.0).toFixed(1)),
      cameraStyle: String(cp.cameraStyle ?? '').trim(),
      visualLanguage: String(cp.visualLanguage ?? '').trim(),
    },
    castAndStaging: {
      characterCount: Math.max(0, Math.round(Number(cs.characterCount ?? 1) || 0)),
      roles: toStrArr(cs.roles, 8),
      dialogueStyle: String(cs.dialogueStyle ?? '').trim(),
      keyProps: toStrArr(cs.keyProps, 10),
    },
    aiAndMonetizationAudit: {
      aiFeasibilityPct: Math.min(100, Math.max(0, Math.round(Number(am.aiFeasibilityPct ?? 70) || 70))),
      recommendedEngine,
      studioReady: Boolean(am.studioReady ?? true),
      proposedNewFormatName: am.proposedNewFormatName ? String(am.proposedNewFormatName).trim() : undefined,
      monetizationVerdict,
      monetizationNotes: String(am.monetizationNotes ?? '').trim(),
      aiDisclosureRequired: Boolean(am.aiDisclosureRequired ?? (recommendedEngine === 'ai-video')),
    },
    matchSignals: {
      keywords: toStrArr(ms.keywords, 12).map((s) => s.toLowerCase()),
      hashtags: toStrArr(ms.hashtags, 8).map((s) => s.replace(/^#/, '').toLowerCase()),
      visualStyleTags: toStrArr(ms.visualStyleTags, 8).map((s) => s.toLowerCase()),
      narrativeArchetypes: toStrArr(ms.narrativeArchetypes, 6).map((s) => s.toLowerCase()),
      durationRange: [dMin, dMax],
      platforms: (Array.isArray(ms.platforms) && ms.platforms.length > 0
        ? ms.platforms.map((p) => String(p))
        : [meta.platform]) as PlatformId[],
    },
    newTopicIdeas,
  };
}

export async function analyzeDnaViaGemini(params: {
  itemId: string;
  title: string;
  url: string;
  platform: PlatformId;
  metricsSummary: string;
  targetLang?: 'vi' | 'en';
  forceRefresh?: boolean;
  onProgress?: (pct: number, message: string) => void;
}): Promise<{
  ok: boolean;
  cached?: boolean;
  needsApiKey?: boolean;
  dna?: ViralDnaSpec;
  dnaCachePath?: string;
  model?: string;
  usage?: { promptTokenCount: number; candidatesTokenCount: number; totalTokenCount: number };
  error?: string;
}> {
  const safeId = sanitizeItemId(params.itemId);
  const dnaCacheRel = `workspace/trends/dna_cache/${safeId}.json`;
  const data = readInspectedData(safeId);

  if (data.dna && !params.forceRefresh) {
    params.onProgress?.(100, 'Đã nạp DNA từ cache (0 token).');
    return { ok: true, cached: true, dna: data.dna, dnaCachePath: dnaCacheRel };
  }
  if (!data.inspection) {
    return {
      ok: false,
      error: 'Chưa tải & bóc tách thô video (Bước 1). Hãy chạy Bước 1 trước để tiết kiệm token.',
    };
  }

  const settings = readTrendSettings();
  const apiKey = (settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    return {
      ok: false,
      needsApiKey: true,
      error: 'Chưa điền Gemini API Key — hãy dán key miễn phí từ Google AI Studio vào Cài đặt nguồn để phân tích DNA không tốn token Antigravity.',
    };
  }

  const primaryModel = (settings.geminiVisionModel || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
  const fallbackCandidates = Array.from(
    new Set([primaryModel, 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite', 'gemini-2.5-flash', 'gemini-3.6-flash'])
  );

  const lang = params.targetLang === 'en' ? 'en' : 'vi';
  const outLangDesc = lang === 'en' ? 'English' : 'Vietnamese (Tiếng Việt tự nhiên, súc tích, dễ hiểu)';

  params.onProgress?.(10, 'Đang đóng gói lưới khung hình & transcript siêu gọn…');

  const compactInsp = buildCompactInspectionPayload(data.inspection);
  const memorySummary = readEpisodeMemorySummary();
  const gridPath = resolve(INSPECTED_DIR, safeId, 'frames_4x4.jpg');
  const hasGrid = existsSync(gridPath);
  const gridB64 = hasGrid ? readFileSync(gridPath).toString('base64') : null;

  const promptText = [
    `You are an expert viral short-form video analyst. Decode the viral DNA of this video and output ONLY valid JSON matching the exact ViralDnaSpec schema below.`,
    `Write all descriptive text values (hookPattern, emotionalArc, retentionBeats, twistOrPayoff, cameraStyle, visualLanguage, dialogueStyle, monetizationNotes, and newTopicIdeas) in ${outLangDesc}. Keep enum values and JSON keys in exact English.`,
    ``,
    `Video metadata:`,
    `- id: ${safeId}`,
    `- platform: ${params.platform}`,
    `- title: ${params.title}`,
    `- url: ${params.url}`,
    `- metrics: ${params.metricsSummary}`,
    `- inspection (0-token extracted): ${JSON.stringify(compactInsp)}`,
    memorySummary ? `\nPrevious episodes already produced (DO NOT repeat these topics, hooks, or palettes in newTopicIdeas):\n${memorySummary}` : '',
    ``,
    `Scoring & Monetization Rules:`,
    `- Evaluate aiFeasibilityPct (0-100) honestly from the 4x4 contact sheet: real human talking-head/vlog = low (15-38), copyrighted anime/game IP = low-med (30-55), 2D animation / motion graphics / 3D CGI / faceless documentary = high (75-96).`,
    `- recommendedEngine MUST be one of: "threejs-2d3d" (2D characters in 3D world, 0 API cost), "hyperframes-remotion" (motion graphics, charts, finance/explainer, 0 API cost), or "ai-video" (cinematic nature/sci-fi/AI 3D film, set aiDisclosureRequired: true).`,
    `- newTopicIdeas MUST contain EXACTLY 3 brand-new, 100% original topics completely unrelated to the source video's specific facts/plot, borrowing ONLY the viral hook/pacing/retention structure.`,
    ``,
    `Required JSON schema:`,
    `{`,
    `  "id": "${safeId}",`,
    `  "sourceUrl": "${params.url}",`,
    `  "sourcePlatform": "${params.platform}",`,
    `  "sourceTitle": ${JSON.stringify(params.title)},`,
    `  "coreFormula": { "hookPattern": "string", "hookDurationSec": 3, "emotionalArc": "string", "retentionBeats": ["0-3s ...", "3-15s ...", "15-40s ..."], "twistOrPayoff": "string" },`,
    `  "cameraAndPacing": { "estimatedShots": 8, "avgShotSec": 4.2, "cameraStyle": "string", "visualLanguage": "string" },`,
    `  "castAndStaging": { "characterCount": 2, "roles": ["..."], "dialogueStyle": "string", "keyProps": ["..."] },`,
    `  "aiAndMonetizationAudit": { "aiFeasibilityPct": 85, "recommendedEngine": "threejs-2d3d", "studioReady": true, "proposedNewFormatName": "", "monetizationVerdict": "safe", "monetizationNotes": "string", "aiDisclosureRequired": false },`,
    `  "matchSignals": { "keywords": ["8-12 lowercase keywords"], "hashtags": ["5-8 lowercase tags"], "visualStyleTags": ["..."], "narrativeArchetypes": ["..."], "durationRange": [25, 65], "platforms": ["${params.platform}"] },`,
    `  "newTopicIdeas": [ { "title": "string", "hook": "string", "angle": "string", "targetEngine": "threejs-2d3d", "targetDurationSec": 50 } ]`,
    `}`,
  ]
    .filter(Boolean)
    .join('\n');

  const parts: Array<Record<string, unknown>> = [];
  if (gridB64) {
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: gridB64 } });
  }
  parts.push({ text: promptText });

  const reqPayload = JSON.stringify({
    contents: [{ parts }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.25,
      maxOutputTokens: 2048,
    },
  });

  let lastError = 'Gemini API không phản hồi.';
  for (let i = 0; i < fallbackCandidates.length; i++) {
    const model = fallbackCandidates[i];
    params.onProgress?.(
      18 + i * 4,
      i === 0
        ? `Đang streaming phân tích DNA với ${model}…`
        : `Đang tự chuyển sang model dự phòng ${model}…`
    );

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

    let resp: Response;
    try {
      resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: reqPayload,
        signal: AbortSignal.timeout(55_000),
      });
    } catch (err) {
      lastError = `Gemini API (${model}): ${(err as Error).message}`;
      if (i + 1 < fallbackCandidates.length) continue;
      return { ok: false, model, error: lastError };
    }

    if (!resp.ok) {
      const errText = await resp.text().catch(() => '');
      let msg = `Gemini API HTTP ${resp.status}`;
      try {
        const ej = JSON.parse(errText) as { error?: { message?: string } };
        if (ej.error?.message) msg = `Gemini API (${model}): ${ej.error.message}`;
      } catch {
        // keep status msg
      }
      lastError = msg;
      const retryable = resp.status === 429 || resp.status === 503 || resp.status === 404;
      if (retryable && i + 1 < fallbackCandidates.length) {
        const nextModel = fallbackCandidates[i + 1];
        params.onProgress?.(
          20 + i * 4,
          resp.status === 429
            ? `${model} tạm chạm quota (429) — đang tự chuyển sang ${nextModel}…`
            : `${model} không khả dụng (${resp.status}) — đang chuyển sang ${nextModel}…`
        );
        if (resp.status === 429 || resp.status === 503) {
          await new Promise((r) => setTimeout(r, 1200));
        }
        continue;
      }
      return { ok: false, model, error: lastError };
    }

    // Stream SSE chunks incrementally to update progress bar smoothly
    let accumulated = '';
    let usage = { promptTokenCount: 0, candidatesTokenCount: 0, totalTokenCount: 0 };
    let lastStagePct = 24;

    const reportStreamStage = (buf: string) => {
      const stages: Array<[string, number, string]> = [
        ['"newTopicIdeas"', 92, 'Đang sinh 3 chủ đề MỚI 100% không trùng lặp…'],
        ['"matchSignals"', 84, 'Đang trích từ khoá nhận diện dạng video…'],
        ['"aiAndMonetizationAudit"', 74, 'Đang kiểm định AI Fit & an toàn bật kiếm tiền…'],
        ['"castAndStaging"', 62, 'Đang phân tích nhân vật & bối cảnh…'],
        ['"cameraAndPacing"', 48, 'Đang phân tích góc máy & nhịp cắt cảnh…'],
        ['"coreFormula"', 34, 'Đang giải mã Hook 3s & mạch giữ chân…'],
      ];
      for (const [key, pct, label] of stages) {
        if (buf.includes(key) && pct > lastStagePct) {
          lastStagePct = pct;
          params.onProgress?.(pct, `${label} (${model})`);
          break;
        }
      }
    };

    try {
      const reader = resp.body?.getReader();
      if (!reader) {
        accumulated = await resp.text();
      } else {
        const decoder = new TextDecoder('utf-8');
        let lineBuf = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          lineBuf += decoder.decode(value, { stream: true });
          const lines = lineBuf.split(/\r?\n/);
          lineBuf = lines.pop() ?? '';
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line.startsWith('data:')) continue;
            const jsonStr = line.slice(5).trim();
            if (!jsonStr || jsonStr === '[DONE]') continue;
            try {
              const chunk = JSON.parse(jsonStr) as {
                candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
                usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; totalTokenCount?: number };
              };
              const piece = chunk.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
              if (piece) {
                accumulated += piece;
                reportStreamStage(accumulated);
              }
              if (chunk.usageMetadata) {
                usage = {
                  promptTokenCount: Number(chunk.usageMetadata.promptTokenCount ?? usage.promptTokenCount),
                  candidatesTokenCount: Number(chunk.usageMetadata.candidatesTokenCount ?? usage.candidatesTokenCount),
                  totalTokenCount: Number(chunk.usageMetadata.totalTokenCount ?? usage.totalTokenCount),
                };
              }
            } catch {
              // ignore partial SSE comment/keepalive
            }
          }
        }
      }
    } catch (err) {
      lastError = `Lỗi đọc stream Gemini (${model}): ${(err as Error).message}`;
      if (i + 1 < fallbackCandidates.length) continue;
      return { ok: false, model, error: lastError };
    }

    const cleaned = accumulated.replace(/^```json\s*/i, '').replace(/```$/i, '').trim();
    const jsonMatch = /\{[\s\S]*\}/.exec(cleaned);
    let parsedRaw: Record<string, unknown> | null = null;
    try {
      parsedRaw = JSON.parse(jsonMatch ? jsonMatch[0] : cleaned) as Record<string, unknown>;
    } catch {
      lastError = `Gemini (${model}) trả về JSON chưa hoàn chỉnh.`;
      if (i + 1 < fallbackCandidates.length) continue;
      return { ok: false, model, error: lastError };
    }

    const dna = normalizeViralDnaSpec(parsedRaw, {
      itemId: safeId,
      url: params.url,
      platform: params.platform,
      title: params.title,
      inspection: data.inspection,
    });
    saveCachedDna(safeId, dna);
    params.onProgress?.(100, `Đã giải mã DNA xong bằng ${model}!`);

    return {
      ok: true,
      cached: false,
      dna,
      dnaCachePath: dnaCacheRel,
      model,
      usage,
    };
  }

  return { ok: false, error: lastError };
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
    return scoreAndFormatScan(cached.rawItems, cached.providerStatuses, cached.scannedAt, true, filter, {
      activeRegion: cached.activeRegion,
      activeNicheId: cached.activeNicheId,
      skipLocalQueryFilter: Boolean(cached.upstreamQuery && filter.query && cached.upstreamQuery.toLowerCase() === filter.query.trim().toLowerCase()),
    });
  }

  const settings = readTrendSettings();
  const platforms =
    filter.platforms && filter.platforms.length > 0
      ? filter.platforms
      : PROVIDER_CATALOG.filter((p) => p.enabledByDefault && p.kind !== 'inspector_only').map((p) => p.id);

  const activeRegion = (filter.region && filter.region !== 'all' ? filter.region : settings.defaultRegion || 'ALL').toUpperCase();
  const upstreamQuery = (filter.query ?? '').trim();

  const { rawItems, statuses, cursors } = await runProviderScan(platforms, {
    query: upstreamQuery || undefined,
    nicheId: filter.nicheId,
    region: activeRegion,
    platformRegions: filter.platformRegions ?? settings.platformRegions,
    contentKind: filter.contentKind ?? 'video',
    limitPerPlatform: opts.limitPerPlatform ?? 24,
    settings,
    onProgress: opts.onProgress,
  });

  opts.onProgress?.(95, 'Đang nhận diện hình thumbnail (Người thật vs Faceless/AI, 0-token)…');
  const visualMap = await classifyThumbnailsBatch(rawItems);
  for (const item of rawItems) {
    if (visualMap[item.id]) {
      item.visualSignals = visualMap[item.id];
    }
  }

  opts.onProgress?.(98, 'Đang chấm điểm độ hot & lưu phiên Load More…');

  // Fresh region / niche / keyword scan replaces old scan cache cleanly so different markets/niches don't pollute each other.
  // Only preserve non-scanned platforms when doing a same-region/same-niche targeted refresh.
  const sameContext =
    cached &&
    (cached.activeRegion || 'ALL') === activeRegion &&
    (cached.activeNicheId || '') === (filter.nicheId || '') &&
    (cached.upstreamQuery || '') === upstreamQuery;

  const refreshedPlatforms = new Set(
    statuses.filter((s) => s.ok && s.count > 0).map((s) => s.platform)
  );
  const byId = new Map<string, RawTrendItem>();
  if (sameContext && cached && opts.filter?.platforms?.length) {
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
    JSON.stringify(
      {
        scannedAt,
        rawItems: merged,
        providerStatuses: statuses,
        activeRegion,
        activeNicheId: filter.nicheId || undefined,
        upstreamQuery: upstreamQuery || undefined,
      },
      null,
      2
    )
  );

  pruneExpiredSessions();
  const sessionId = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  activeScanSessions.set(sessionId, {
    id: sessionId,
    createdAt: Date.now(),
    cursors,
    activeRegion,
    activeNicheId: filter.nicheId,
    upstreamQuery: upstreamQuery || undefined,
  });
  latestSessionId = sessionId;

  return scoreAndFormatScan(merged, statuses, scannedAt, false, filter, {
    sessionId,
    activeRegion,
    activeNicheId: filter.nicheId,
    skipLocalQueryFilter: Boolean(upstreamQuery),
    addedCount: rawItems.length,
  });
}

export async function loadMoreTrends(opts: {
  sessionId?: string;
  platforms?: PlatformId[];
  filter?: TrendScanFilter;
  countPerPlatform?: number;
  onProgress?: (pct: number, message: string) => void;
}): Promise<TrendScanResult & { error?: string }> {
  ensureTrendDirs();
  pruneExpiredSessions();
  const filter = opts.filter ?? {};
  const targetId = opts.sessionId || latestSessionId;
  const session = targetId ? activeScanSessions.get(targetId) : undefined;
  const cached = readCachedScan();

  if (!session || !cached) {
    // Session expired (e.g. server restarted) — transparently trigger a fresh scan with deeper limit!
    return scanTrends({
      forceRefresh: true,
      filter,
      limitPerPlatform: Math.min(45, (opts.countPerPlatform ?? 20) + 18),
      onProgress: opts.onProgress,
    });
  }

  const { rawItems, statuses } = await runProviderLoadMore(session.cursors, {
    platforms: opts.platforms && opts.platforms.length > 0 ? opts.platforms : filter.platforms,
    countPerPlatform: opts.countPerPlatform ?? 20,
    onProgress: opts.onProgress,
  });

  if (rawItems.length > 0) {
    opts.onProgress?.(93, `Đang nhận diện thumbnail cho ${rawItems.length} clip mới (0-token)…`);
    const visualMap = await classifyThumbnailsBatch(rawItems);
    for (const item of rawItems) {
      if (visualMap[item.id]) item.visualSignals = visualMap[item.id];
    }
  }

  const byId = new Map<string, RawTrendItem>();
  for (const old of cached.rawItems) byId.set(old.id, old);
  let addedCount = 0;
  for (const fresh of rawItems) {
    if (!byId.has(fresh.id)) addedCount += 1;
    byId.set(fresh.id, fresh);
  }
  const merged = [...byId.values()];

  // Merge provider status counts cumulatively
  const statusByPlat = new Map<PlatformId, ProviderStatus>();
  for (const prev of cached.providerStatuses) statusByPlat.set(prev.platform, { ...prev });
  for (const st of statuses) {
    const prev = statusByPlat.get(st.platform);
    statusByPlat.set(st.platform, {
      platform: st.platform,
      ok: st.ok || Boolean(prev?.ok),
      count: (prev?.count ?? 0) + st.count,
      source: st.source || prev?.source || '',
      error: st.error,
      durationMs: st.durationMs,
    });
  }
  const mergedStatuses = [...statusByPlat.values()];
  const scannedAt = new Date().toISOString();

  writeFileSync(
    LATEST_SCAN_PATH,
    JSON.stringify(
      {
        scannedAt,
        rawItems: merged,
        providerStatuses: mergedStatuses,
        activeRegion: session.activeRegion,
        activeNicheId: session.activeNicheId,
        upstreamQuery: session.upstreamQuery,
      },
      null,
      2
    )
  );

  session.createdAt = Date.now();
  opts.onProgress?.(100, `Đã tải thêm ${addedCount} clip mới!`);

  return scoreAndFormatScan(merged, mergedStatuses, scannedAt, false, filter, {
    sessionId: session.id,
    activeRegion: session.activeRegion,
    activeNicheId: session.activeNicheId,
    skipLocalQueryFilter: Boolean(session.upstreamQuery && filter.query && session.upstreamQuery.toLowerCase() === filter.query.trim().toLowerCase()),
    addedCount,
  });
}

function getFileSizeSafe(p: string): number {
  if (!existsSync(p)) return 0;
  try {
    return statSync(p).size;
  } catch {
    return 0;
  }
}

function getDirStatsSafe(dirPath: string): { bytes: number; entries: number } {
  if (!existsSync(dirPath)) return { bytes: 0, entries: 0 };
  let bytes = 0;
  let entries = 0;
  try {
    const items = readdirSync(dirPath, { withFileTypes: true });
    entries = items.length;
    const walk = (cur: string) => {
      for (const ent of readdirSync(cur, { withFileTypes: true })) {
        const full = resolve(cur, ent.name);
        if (ent.isDirectory()) walk(full);
        else if (ent.isFile()) bytes += getFileSizeSafe(full);
      }
    };
    walk(dirPath);
  } catch {
    // ignore read errors
  }
  return { bytes, entries };
}

export function getTrendCacheStats(): TrendCacheStats {
  pruneExpiredSessions();
  const cached = readCachedScan();
  const scanItems = cached?.rawItems ?? [];
  let scanVideoCount = 0;
  let scanTextCount = 0;
  for (const it of scanItems) {
    if (it.isTopicRadarOnly) scanTextCount += 1;
    else scanVideoCount += 1;
  }
  const scanBytes = getFileSizeSafe(LATEST_SCAN_PATH);
  const scanAgeMinutes = cached?.scannedAt
    ? Math.max(0, Math.round((Date.now() - Date.parse(cached.scannedAt)) / 60_000))
    : null;

  const visionMap = readVisionCache();
  const visionCount = Object.keys(visionMap).length;
  const visionBytes = getFileSizeSafe(VISION_CACHE_PATH);
  const visionGrids = getDirStatsSafe(VISION_GRIDS_DIR);

  let summaryCount = 0;
  const summaryBytes = getFileSizeSafe(TOPIC_SUMMARY_CACHE_PATH);
  if (summaryBytes > 0) {
    try {
      summaryCount = Object.keys(JSON.parse(readFileSync(TOPIC_SUMMARY_CACHE_PATH, 'utf8'))).length;
    } catch {
      summaryCount = 0;
    }
  }

  const inspected = getDirStatsSafe(INSPECTED_DIR);
  const dna = getDirStatsSafe(DNA_CACHE_DIR);

  const totalBytes = scanBytes + visionBytes + visionGrids.bytes + summaryBytes + inspected.bytes + dna.bytes;
  const totalMb = totalBytes / (1024 * 1024);

  let health: TrendCacheStats['health'] = 'light';
  let recommendation = 'Cache đang nhẹ — chưa cần xóa (giữ lại giúp tiết kiệm token Vision & DNA).';
  let recommendationEn = 'Cache is lightweight — no cleanup needed yet (keeps Vision & DNA token savings).';

  if (totalMb >= 500 || scanItems.length >= 600) {
    health = 'heavy';
    recommendation =
      totalMb >= 500
        ? `Ổ đĩa cache đang nặng (${totalMb.toFixed(0)} MB, chủ yếu từ video đã tải bóc tách). Nên dọn "Video bóc tách cũ" hoặc "Reset danh sách quét".`
        : `Danh sách quét đã tích lũy ${scanItems.length} mục — nên xóa "Danh sách quét hiện tại" để giao diện mượt và bắt trend mới nhất.`;
    recommendationEn =
      totalMb >= 500
        ? `Cache is heavy (${totalMb.toFixed(0)} MB, mostly downloaded inspected videos). Clean old inspected videos or reset scan cache.`
        : `Scan list has ${scanItems.length} items — clear scan cache to keep UI snappy and trends fresh.`;
  } else if (totalMb >= 200 || scanItems.length >= 300 || (scanAgeMinutes !== null && scanAgeMinutes >= 120 && scanItems.length > 0)) {
    health = 'recommend_clean';
    recommendation =
      scanAgeMinutes !== null && scanAgeMinutes >= 120
        ? `Dữ liệu quét đã cũ (${Math.round(scanAgeMinutes / 60)} giờ trước) — nên bấm Quét lại hoặc xóa danh sách quét cũ.`
        : `Cache đang ở mức trung bình (${scanItems.length} clip · ${totalMb.toFixed(1)} MB) — có thể dọn bớt khi muốn bắt đầu đợt săn ngách mới.`;
    recommendationEn =
      scanAgeMinutes !== null && scanAgeMinutes >= 120
        ? `Cached scan is ${Math.round(scanAgeMinutes / 60)}h old — consider rescanning or clearing old scan list.`
        : `Moderate cache (${scanItems.length} items · ${totalMb.toFixed(1)} MB) — clean anytime before starting a new niche hunt.`;
  }

  return {
    totalBytes,
    scanItemCount: scanItems.length,
    scanVideoCount,
    scanTextCount,
    scanBytes,
    scanAgeMinutes,
    visionCount,
    visionBytes,
    visionGridCount: visionGrids.entries,
    visionGridBytes: visionGrids.bytes,
    summaryCount,
    summaryBytes,
    inspectedCount: inspected.entries,
    inspectedBytes: inspected.bytes,
    dnaCount: dna.entries,
    dnaBytes: dna.bytes,
    activeSessions: activeScanSessions.size,
    health,
    recommendation,
    recommendationEn,
  };
}

export function clearTrendCache(
  scope: 'scan' | 'vision' | 'summary' | 'inspected' | 'dna' | 'all_light' | 'all'
): { ok: true; cleared: string[]; stats: TrendCacheStats } {
  const cleared: string[] = [];
  const removePath = (p: string, recreateDir = false) => {
    if (existsSync(p)) {
      rmSync(p, { recursive: true, force: true });
    }
    if (recreateDir) mkdirSync(p, { recursive: true });
  };

  if (scope === 'scan' || scope === 'all_light' || scope === 'all') {
    removePath(LATEST_SCAN_PATH);
    activeScanSessions.clear();
    latestSessionId = undefined;
    cleared.push('scan');
  }
  if (scope === 'vision' || scope === 'all') {
    removePath(VISION_CACHE_PATH);
    removePath(VISION_GRIDS_DIR, true);
    cleared.push('vision');
  } else if (scope === 'all_light') {
    removePath(VISION_GRIDS_DIR, true);
    cleared.push('vision_grids');
  }
  if (scope === 'summary' || scope === 'all_light' || scope === 'all') {
    removePath(TOPIC_SUMMARY_CACHE_PATH);
    cleared.push('summary');
  }
  if (scope === 'inspected' || scope === 'all') {
    removePath(INSPECTED_DIR, true);
    cleared.push('inspected');
  }
  if (scope === 'dna' || scope === 'all') {
    removePath(DNA_CACHE_DIR, true);
    cleared.push('dna');
  }

  return { ok: true, cleared, stats: getTrendCacheStats() };
}

export function listTrendsFromCache(filter: TrendScanFilter): TrendScanResult {
  const cached = readCachedScan();
  if (!cached) {
    return {
      ok: true,
      items: [],
      total: 0,
      videoCount: 0,
      textCount: 0,
      page: 1,
      pageSize: filter.pageSize ?? 30,
      totalPages: 1,
      platformCounts: {},
      providerStatuses: [],
      scannedAt: '',
      fromCache: true,
      hasMore: false,
      loadMorePlatforms: [],
    };
  }
  return scoreAndFormatScan(cached.rawItems, cached.providerStatuses, cached.scannedAt, true, filter, {
    activeRegion: cached.activeRegion,
    activeNicheId: cached.activeNicheId,
    skipLocalQueryFilter: Boolean(
      cached.upstreamQuery &&
        filter.query &&
        cached.upstreamQuery.toLowerCase() === filter.query.trim().toLowerCase()
    ),
  });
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
