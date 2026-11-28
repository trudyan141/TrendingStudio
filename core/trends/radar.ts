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
