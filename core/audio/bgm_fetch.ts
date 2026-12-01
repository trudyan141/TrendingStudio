import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const ffprobePath = require('ffprobe-static').path as string;

const BGM_DIR = resolve('workspace/assets/bgm');
const CREDITS_PATH = join(BGM_DIR, 'CREDITS.json');

export type BgmCategoryId = 'horror' | 'cinematic' | 'lofi' | 'upbeat' | 'corporate' | 'emotional' | 'other';

export interface BgmCategoryDef {
  id: BgmCategoryId;
  icon: string;
  labelVi: string;
  labelEn: string;
  searchQuery: string;
  keywords: string[];
}

export const BGM_CATEGORIES: BgmCategoryDef[] = [
  {
    id: 'horror',
    icon: '👻',
    labelVi: 'Kinh dị / Hồi hộp',
    labelEn: 'Horror / Suspense',
    searchQuery: 'dark horror suspense ambient',
    keywords: [
      'ma', 'con ma', 'kinh dị', 'kinh di', 'ghost', 'horror', 'scary', 'thriller', 'creepy', 'haunted',
      'quỷ', 'rùng rợn', 'rung ron', 'bí ẩn', 'bi an', 'mystery', 'noir', 'suspense', 'dark', 'pizzicato',
      'intrigue', 'nửa đêm', 'bóng tối', 'tâm linh', 'ma mị', 'ám ảnh', 'midnight', 'apparition', 'eerie',
    ],
  },
  {
    id: 'cinematic',
    icon: '🎬',
    labelVi: 'Điện ảnh / Kịch tính',
    labelEn: 'Cinematic / Epic',
    searchQuery: 'cinematic ambient orchestral epic',
    keywords: [
      'cinematic', 'epic', 'điện ảnh', 'dien anh', 'documentary', 'lịch sử', 'lich su', 'history', 'war',
      'space', 'vũ trụ', 'vu tru', 'nature', 'thiên nhiên', 'thien nhien', 'sci-fi', 'khoa học', 'khoa hoc',
      'science', 'physics', 'skyscraper', 'death ray', 'melted', 'solar', 'engineering', 'lighthouse',
      'ambient', 'trailer', 'wolves', 'storm', 'ancient',
    ],
  },
  {
    id: 'lofi',
    icon: '☕',
    labelVi: 'Lofi / Kể chuyện',
    labelEn: 'Lofi / Storytelling',
    searchQuery: 'lofi chill storytelling piano',
    keywords: [
      'lofi', 'chill', 'story', 'kể chuyện', 'ke chuyen', 'curious', 'tò mò', 'to mo', 'marimba',
      'explainer', 'giải thích', 'giai thich', 'tâm lý', 'tam ly', 'psychology', 'mẹo', 'meo',
      'life', 'đời sống', 'doi song', 'thị trấn', 'chuột', 'bounty', 'cobra', 'airport', 'golf', 'paradox',
    ],
  },
  {
    id: 'upbeat',
    icon: '⚡',
    labelVi: 'Sôi động / Vui tươi',
    labelEn: 'Upbeat / Fun',
    searchQuery: 'upbeat happy funky energetic',
    keywords: [
      'upbeat', 'bounce', 'happy', 'vui nhộn', 'hài hước', 'hai huoc', 'funny', 'comedy', 'meme',
      'gaming', 'pet', 'thú cưng', 'thu cung', 'sport', 'thể thao', 'the thao', 'energetic', 'funk',
      'action', 'hành động', 'hanh dong', 'viral challenge', 'prank',
    ],
  },
  {
    id: 'corporate',
    icon: '📊',
    labelVi: 'Tài chính / Tin tức',
    labelEn: 'Finance / News',
    searchQuery: 'corporate tech minimalist background',
    keywords: [
      'corporate', 'finance', 'tài chính', 'tai chinh', 'money', 'tiền', 'invest', 'đầu tư', 'dau tu',
      'economy', 'kinh tế', 'kinh te', 'startup', 'business', 'tech', 'công nghệ', 'cong nghe',
      'news', 'tin tức', 'tin tuc', 'data', 'số liệu', 'so lieu', 'tài sản', 'lãi kép', 'phí', 'thời sự',
      'billion', 'wealth', 'fee', 'market', 'stock',
    ],
  },
  {
    id: 'emotional',
    icon: '💔',
    labelVi: 'Cảm xúc / Sâu lắng',
    labelEn: 'Emotional / Sad',
    searchQuery: 'emotional sad piano strings',
    keywords: [
      'emotional', 'sad', 'buồn', 'cảm động', 'cam dong', 'piano', 'love', 'tình yêu', 'tinh yeu',
      'family', 'gia đình', 'gia dinh', 'nostalgic', 'ký ức', 'ky uc', 'drama', 'melancholy', 'chữa lành',
    ],
  },
];

export type BgmLicenseTypeId = 'cc0' | 'licensed_own' | 'cc_by' | 'no_ypp';

export interface BgmLicenseTypeDef {
  id: BgmLicenseTypeId;
  badge: string;
  labelVi: string;
  labelEn: string;
  yppSafe: 'safe' | 'credit' | 'no_ypp';
  tooltipVi: string;
  tooltipEn: string;
}

export const BGM_LICENSE_TYPES: BgmLicenseTypeDef[] = [
  {
    id: 'cc0',
    badge: '🟢 CC0',
    labelVi: 'CC0 / Public Domain (Miễn phí bản quyền)',
    labelEn: 'CC0 / Public Domain (Royalty-Free)',
    yppSafe: 'safe',
    tooltipVi: 'Miễn phí bản quyền hoàn toàn, không cần ghi nguồn. An toàn 100% để bật kiếm tiền YouTube YPP & TikTok.',
    tooltipEn: '100% public domain royalty-free, no attribution needed. Fully safe for YouTube YPP & TikTok monetization.',
  },
  {
    id: 'licensed_own',
    badge: '🟢 Licensed',
    labelVi: 'Nhạc tự sở hữu / Đã mua bản quyền',
    labelEn: 'Own / Commercially Licensed',
    yppSafe: 'safe',
    tooltipVi: 'Nhạc bạn tự sáng tác hoặc đã mua giấy phép thương mại (Artlist, Epidemic, Envato...). Bật kiếm tiền YPP bình thường (nhớ giữ hóa đơn/license phòng khi cần gỡ claim Content ID).',
    tooltipEn: 'Original music or commercially licensed (Artlist, Epidemic, Envato...). Safe for YouTube YPP (keep license receipt for Content ID disputes).',
  },
  {
    id: 'cc_by',
    badge: '🟡 CC-BY',
    labelVi: 'CC-BY (Cần ghi nguồn tác giả)',
    labelEn: 'CC-BY (Attribution Required)',
    yppSafe: 'credit',
    tooltipVi: 'Được dùng thương mại và bật kiếm tiền YPP bình thường, NHƯNG bắt buộc ghi tên tác giả + link nguồn trong phần mô tả video.',
    tooltipEn: 'Commercial use & YouTube YPP allowed, BUT you must credit the creator & source link in the video description.',
  },
  {
    id: 'no_ypp',
    badge: '🔴 No-YPP',
    labelVi: 'Có bản quyền bên thứ 3 (Chỉ test / Không YPP)',
    labelEn: '3rd-Party Copyrighted (Test Only / No YPP)',
    yppSafe: 'no_ypp',
    tooltipVi: 'Nhạc phim, nhạc thương mại hoặc nhạc trending có bản quyền. Chỉ dùng dựng nháp / kéo view kênh không bật kiếm tiền — KHÔNG bật YPP (nguy cơ dính bản quyền/chia doanh thu).',
    tooltipEn: 'Copyrighted commercial/trending track. For drafts or non-monetized channels only — DO NOT enable YouTube YPP.',
  },
];

export interface BgmCatalogItem {
  filename: string;
  title: string;
  category: BgmCategoryId;
  categoryIcon: string;
  categoryLabelVi: string;
  categoryLabelEn: string;
  license: string;
  licenseType: BgmLicenseTypeId;
  licenseBadge: string;
  licenseTooltipVi: string;
  licenseTooltipEn: string;
  durationSec: number | null;
  creator?: string;
}

function matchesKeywordWordBoundary(hay: string, kw: string): boolean {
  const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'iu').test(hay);
}

export function inferBgmCategory(text: string, hints?: { engine?: string; stylePreset?: string; theme?: string }): BgmCategoryId {
  const hay = text.toLowerCase();
  const scores = new Map<BgmCategoryId, number>();
  for (const cat of BGM_CATEGORIES) scores.set(cat.id, 0);

  if (hints?.stylePreset === 'noir_thriller') scores.set('horror', 3);
  else if (hints?.stylePreset === 'cinematic_doc') scores.set('cinematic', 2);
  if (hints?.engine === 'hyperframes-remotion') scores.set('corporate', (scores.get('corporate') ?? 0) + 2);
  if (hints?.theme === 'newsroom_crimson' || hints?.theme === 'clean_finance' || hints?.theme === 'emerald_wealth') {
    scores.set('corporate', (scores.get('corporate') ?? 0) + 2);
  }

  for (const cat of BGM_CATEGORIES) {
    let score = scores.get(cat.id) ?? 0;
    for (const kw of cat.keywords) {
      if (matchesKeywordWordBoundary(hay, kw)) {
        score += kw.includes(' ') || kw.length >= 6 ? 2 : 1;
      }
    }
    scores.set(cat.id, score);
  }

  let bestId: BgmCategoryId = 'lofi';
  let bestScore = 0;
  for (const [id, score] of scores.entries()) {
    if (score > bestScore) {
      bestScore = score;
      bestId = id;
    }
  }
  return bestScore > 0 ? bestId : hints?.engine === 'ai-video' ? 'cinematic' : 'lofi';
}

export function listBgmCatalog(): BgmCatalogItem[] {
  if (!existsSync(BGM_DIR)) return [];
  let credits: Array<Record<string, unknown>> = [];
  if (existsSync(CREDITS_PATH)) {
    try {
      credits = JSON.parse(readFileSync(CREDITS_PATH, 'utf8')) as Array<Record<string, unknown>>;
    } catch {
      credits = [];
    }
  }
  const creditByFile = new Map<string, Record<string, unknown>>();
  for (const c of credits) {
    if (typeof c.filename === 'string') creditByFile.set(c.filename, c);
  }

  const files = readdirSync(BGM_DIR)
    .filter((f) => /\.(wav|mp3|m4a|ogg)$/i.test(f))
    .sort();

  return files.map((filename) => {
    const meta = creditByFile.get(filename);
    const savedCat = typeof meta?.category === 'string' ? (meta.category as BgmCategoryId) : null;
    const rawTitle =
      typeof meta?.title === 'string' && meta.title.trim()
        ? meta.title.trim()
        : filename
            .replace(/^cc0_(?:ov_)?/i, '')
            .replace(/\.[^.]+$/, '')
            .replace(/[_-]+/g, ' ')
            .replace(/\b\w/g, (ch) => ch.toUpperCase());
    const catId: BgmCategoryId =
      savedCat && BGM_CATEGORIES.some((c) => c.id === savedCat)
        ? savedCat
        : inferBgmCategory(`${filename} ${rawTitle}`);
    const cat = BGM_CATEGORIES.find((c) => c.id === catId);
    const isCc0 = filename.toLowerCase().startsWith('cc0_') || String(meta?.license ?? '').toUpperCase().startsWith('CC0') || String(meta?.license ?? '').toUpperCase() === 'PDM';
    const savedLicType = typeof meta?.licenseType === 'string' ? (meta.licenseType as BgmLicenseTypeId) : null;
    const licType: BgmLicenseTypeId =
      savedLicType && BGM_LICENSE_TYPES.some((l) => l.id === savedLicType)
        ? savedLicType
        : isCc0
          ? 'cc0'
          : 'licensed_own';
    const licDef = BGM_LICENSE_TYPES.find((l) => l.id === licType) ?? BGM_LICENSE_TYPES[0];
    return {
      filename,
      title: rawTitle,
      category: catId,
      categoryIcon: cat?.icon ?? '🎵',
      categoryLabelVi: cat?.labelVi ?? 'Khác',
      categoryLabelEn: cat?.labelEn ?? 'Other',
      license: typeof meta?.license === 'string' ? meta.license : licDef.badge,
      licenseType: licType,
      licenseBadge: licDef.badge,
      licenseTooltipVi: licDef.tooltipVi,
      licenseTooltipEn: licDef.tooltipEn,
      durationSec: typeof meta?.durationSec === 'number' ? meta.durationSec : null,
      creator: typeof meta?.creator === 'string' ? meta.creator : undefined,
    };
  });
}

export function saveUploadedBgm(opts: {
  buffer: Buffer;
  originalName: string;
  title?: string;
  category?: BgmCategoryId;
  licenseType?: BgmLicenseTypeId;
}): { ok: true; filename: string; durationSec: number; category: BgmCategoryId; licenseType: BgmLicenseTypeId } {
  mkdirSync(BGM_DIR, { recursive: true });
  const rawExt = extname(opts.originalName).toLowerCase();
  const ext = ['.mp3', '.wav', '.ogg', '.m4a'].includes(rawExt) ? rawExt : '.mp3';
  const cleanTitle = (opts.title || opts.originalName.replace(/\.[^.]+$/, '')).trim() || 'custom_bgm';
  const licType: BgmLicenseTypeId =
    opts.licenseType && BGM_LICENSE_TYPES.some((l) => l.id === opts.licenseType) ? opts.licenseType : 'licensed_own';
  const prefix = licType === 'cc0' ? 'cc0_up_' : 'usr_';
  const filename = `${prefix}${slugify(cleanTitle)}${ext}`;
  const filePath = join(BGM_DIR, filename);

  writeFileSync(filePath, opts.buffer);
  let durationSec: number;
  try {
    durationSec = probeDurationSec(filePath);
  } catch (err) {
    try {
      unlinkSync(filePath);
    } catch {
      // ignore
    }
    throw err;
  }

  const category: BgmCategoryId =
    opts.category && BGM_CATEGORIES.some((c) => c.id === opts.category)
      ? opts.category
      : inferBgmCategory(cleanTitle);
  const licDef = BGM_LICENSE_TYPES.find((l) => l.id === licType) ?? BGM_LICENSE_TYPES[1];

  let credits: Array<Record<string, unknown>> = [];
  if (existsSync(CREDITS_PATH)) {
    try {
      credits = JSON.parse(readFileSync(CREDITS_PATH, 'utf8')) as Array<Record<string, unknown>>;
    } catch {
      credits = [];
    }
  }
  const filtered = credits.filter((c) => c.filename !== filename);
  filtered.push({
    filename,
    title: cleanTitle,
    creator: 'User Upload',
    license: licDef.badge,
    licenseType: licType,
    category,
    durationSec,
    uploadedAt: new Date().toISOString(),
  });
  writeFileSync(CREDITS_PATH, JSON.stringify(filtered, null, 2));

  return { ok: true, filename, durationSec, category, licenseType: licType };
}

export async function ensureBgmForTopic(
  topic: string,
  engine?: string,
): Promise<{ filename: string; category: BgmCategoryId; downloadedNew: boolean; title: string } | null> {
  const hintText = `${topic} ${engine === 'hyperframes-remotion' ? 'finance data' : ''}`;
  const catId = inferBgmCategory(hintText);
  const cat = BGM_CATEGORIES.find((c) => c.id === catId) ?? BGM_CATEGORIES[1];
  const catalog = listBgmCatalog();
  const existing = catalog.find((t) => t.category === catId);
  if (existing) {
    return { filename: existing.filename, category: catId, downloadedNew: false, title: existing.title };
  }
  try {
    const candidates = await searchOpenverseCc0Music(cat.searchQuery, { minSec: 20, maxSec: 240, limit: 5 });
    for (const tr of candidates) {
      try {
        const dl = await downloadCc0Bgm({
          url: tr.url,
          title: tr.title,
          creator: tr.creator,
          license: tr.license,
          sourceUrl: tr.sourceUrl,
          category: catId,
        });
        return { filename: dl.filename, category: catId, downloadedNew: true, title: tr.title };
      } catch {
        // try next candidate
      }
    }
  } catch {
    // non-fatal network error
  }
  return catalog[0]
    ? { filename: catalog[0].filename, category: catalog[0].category, downloadedNew: false, title: catalog[0].title }
    : null;
}

const ALLOWED_HOSTS = new Set([
  'cdn.freesound.org',
  'freesound.org',
  'upload.wikimedia.org',
  'commons.wikimedia.org',
  'audio.openverse.org',
  'api.openverse.org',
]);

export interface Cc0Track {
  id: string;
  title: string;
  creator: string;
  license: string;
  licenseUrl: string;
  durationSec: number | null;
  filetype: string;
  url: string;
  sourceUrl: string;
}

interface OpenverseResult {
  id?: string;
  title?: string;
  creator?: string;
  license?: string;
  license_url?: string;
  duration?: number;
  filetype?: string;
  url?: string;
  foreign_landing_url?: string;
}

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42) || 'track';
}

function probeDurationSec(filePath: string): number {
  const raw = execFileSync(
    ffprobePath,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', filePath],
    { encoding: 'utf8' }
  ).trim();
  const dur = Number(raw);
  if (!Number.isFinite(dur) || dur <= 0.5) {
    throw new Error(`Invalid audio file (duration=${raw})`);
  }
  return Number(dur.toFixed(2));
}

async function queryOpenverse(query: string, withCategory: boolean): Promise<OpenverseResult[]> {
  const cat = withCategory ? '&category=music' : '';
  const apiUrl = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(query)}&license=cc0,pdm${cat}&page_size=20`;
  const resp = await fetch(apiUrl, { headers: { Accept: 'application/json', 'User-Agent': 'makeVideoTrending/1.0' } });
  if (!resp.ok) {
    throw new Error(`Openverse API error HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as { results?: OpenverseResult[] };
  return Array.isArray(data.results) ? data.results : [];
}

export async function searchOpenverseCc0Music(
  query: string,
  opts: { minSec?: number; maxSec?: number; limit?: number } = {}
): Promise<Cc0Track[]> {
  const minSec = opts.minSec ?? 15;
  const maxSec = opts.maxSec ?? 360;
  const limit = opts.limit ?? 8;

  let raw = await queryOpenverse(query, true);
  if (raw.length === 0) {
    raw = await queryOpenverse(query, false);
  }
  if (raw.length === 0) {
    const words = query.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 3) {
      raw = await queryOpenverse(`${words[0]} ${words[words.length - 1]}`, true);
      if (raw.length === 0) raw = await queryOpenverse(words[words.length - 1], false);
    } else if (words.length === 2) {
      raw = await queryOpenverse(words[words.length - 1], false);
    }
  }

  const tracks: Cc0Track[] = [];
  for (const r of raw) {
    const lic = String(r.license ?? '').toLowerCase();
    if (lic !== 'cc0' && lic !== 'pdm') continue;
    const urlStr = String(r.url ?? '');
    if (!urlStr.startsWith('https://')) continue;
    let host = '';
    try {
      host = new URL(urlStr).hostname.toLowerCase();
    } catch {
      continue;
    }
    if (!ALLOWED_HOSTS.has(host)) continue;

    const ext = String(r.filetype ?? '').toLowerCase() || extname(new URL(urlStr).pathname).replace('.', '').toLowerCase();
    if (!['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) continue;

    const durSec = typeof r.duration === 'number' && r.duration > 0 ? Number((r.duration / 1000).toFixed(1)) : null;
    if (durSec !== null && (durSec < minSec || durSec > maxSec)) continue;
    if (durSec === null && ext !== 'mp3') continue;

    const rawTitle = String(r.title ?? 'Untitled CC0 Track').trim();
    if (/\b(?:talking|crowd|people|speech|voice|chatter|footstep|ambience\s*\/)\b/i.test(rawTitle)) continue;

    tracks.push({
      id: String(r.id ?? ''),
      title: rawTitle,
      creator: String(r.creator ?? 'Unknown').trim(),
      license: lic.toUpperCase(),
      licenseUrl: String(r.license_url ?? 'https://creativecommons.org/publicdomain/zero/1.0/'),
      durationSec: durSec,
      filetype: ext,
      url: urlStr,
      sourceUrl: String(r.foreign_landing_url ?? urlStr),
    });
    if (tracks.length >= limit) break;
  }

  return tracks;
}

export async function downloadCc0Bgm(track: {
  url: string;
  title: string;
  creator?: string;
  license?: string;
  sourceUrl?: string;
  slug?: string;
  category?: BgmCategoryId;
}): Promise<{ ok: true; filename: string; filePath: string; durationSec: number; sizeKB: number; license: string; category: BgmCategoryId }> {
  let parsed: URL;
  try {
    parsed = new URL(track.url);
  } catch {
    throw new Error('Invalid BGM URL');
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Disallowed BGM host: ${parsed.hostname}`);
  }

  mkdirSync(BGM_DIR, { recursive: true });
  const rawExt = extname(parsed.pathname).toLowerCase();
  const ext = ['.mp3', '.wav', '.ogg', '.m4a'].includes(rawExt) ? rawExt : '.mp3';
  const baseSlug = slugify(track.slug || track.title);
  const filename = baseSlug.startsWith('cc0_ov_') ? `${baseSlug}${ext}` : `cc0_ov_${baseSlug}${ext}`;
  const filePath = join(BGM_DIR, filename);

  const resp = await fetch(track.url, { headers: { 'User-Agent': 'makeVideoTrending/1.0' } });
  if (!resp.ok) {
    throw new Error(`Download failed HTTP ${resp.status}`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.length < 10 * 1024 || buf.length > 25 * 1024 * 1024) {
    throw new Error(`Unexpected audio size: ${buf.length} bytes`);
  }

  writeFileSync(filePath, buf);
  let durationSec: number;
  try {
    durationSec = probeDurationSec(filePath);
  } catch (err) {
    try {
      unlinkSync(filePath);
    } catch {
      // ignore
    }
    throw err;
  }

  let credits: Array<Record<string, unknown>> = [];
  if (existsSync(CREDITS_PATH)) {
    try {
      credits = JSON.parse(readFileSync(CREDITS_PATH, 'utf8')) as Array<Record<string, unknown>>;
    } catch {
      credits = [];
    }
  }
  const category: BgmCategoryId = track.category ?? inferBgmCategory(`${track.slug ?? ''} ${track.title}`);
  const filtered = credits.filter((c) => c.filename !== filename);
  filtered.push({
    filename,
    title: track.title,
    creator: track.creator ?? 'Unknown',
    license: track.license ?? 'CC0',
    sourceUrl: track.sourceUrl ?? track.url,
    category,
    durationSec,
    downloadedAt: new Date().toISOString(),
  });
  writeFileSync(CREDITS_PATH, JSON.stringify(filtered, null, 2));

  return {
    ok: true,
    filename,
    filePath,
    durationSec,
    sizeKB: Number((buf.length / 1024).toFixed(1)),
    license: track.license ?? 'CC0',
    category,
  };
}

async function main() {
  const query = getFlag('--query');
  if (!query) {
    console.error('Usage: npm run bgm:fetch -- --query "<mood keywords>" [--search-only] [--pick 0] [--out-name slug]');
    process.exit(1);
  }
  const searchOnly = hasFlag('--search-only');
  const pick = Math.max(0, Number(getFlag('--pick') ?? '0'));
  const slug = getFlag('--out-name');
  const minSec = Number(getFlag('--min-sec') ?? '15');
  const maxSec = Number(getFlag('--max-sec') ?? '360');

  const results = await searchOpenverseCc0Music(query, { minSec, maxSec, limit: 10 });
  if (searchOnly) {
    console.log(JSON.stringify({ ok: true, query, count: results.length, results }, null, 2));
    return;
  }
  if (results.length === 0) {
    throw new Error(`No CC0/PDM music found on Openverse for query: "${query}"`);
  }
  const chosen = results[Math.min(pick, results.length - 1)];
  const dl = await downloadCc0Bgm({ ...chosen, slug });
  console.log(JSON.stringify({ ...dl, query, chosenTitle: chosen.title, creator: chosen.creator, sourceUrl: chosen.sourceUrl }));
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]).endsWith('bgm_fetch.ts');
if (isEntrypoint) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
