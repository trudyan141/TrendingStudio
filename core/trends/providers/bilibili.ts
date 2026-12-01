import type { NicheSpec, ProviderStatus, RawTrendItem } from '../types.js';
import { resolveNicheQueriesForRegion } from '../niches.js';

const BILI_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Referer: 'https://www.bilibili.com',
  Accept: 'application/json, text/plain, */*',
};

interface BiliItem {
  bvid?: string;
  aid?: number;
  title?: string;
  desc?: string;
  description?: string;
  pic?: string;
  duration?: number | string;
  pubdate?: number;
  tname?: string;
  typename?: string;
  author?: string;
  mid?: number;
  play?: number;
  like?: number;
  review?: number;
  favorites?: number;
  owner?: { name?: string; mid?: number };
  stat?: {
    view?: number;
    like?: number;
    reply?: number;
    favorite?: number;
    coin?: number;
    share?: number;
  };
}

function stripHtml(s: string): string {
  return s.replace(/<[^>]+>/g, '').trim();
}

function parseBiliDuration(raw: number | string | undefined): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  const s = String(raw ?? '').trim();
  if (!s) return 60;
  const parts = s.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 60;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 60;
}

function mapBiliVideo(v: BiliItem): RawTrendItem | null {
  const bvid = v.bvid || (v.aid ? `av${v.aid}` : '');
  const title = stripHtml(String(v.title ?? ''));
  if (!bvid || !title) return null;
  const stat = v.stat ?? {};
  const views = Number(stat.view ?? v.play ?? 0) || 0;
  let pic = String(v.pic ?? '').trim();
  if (pic.startsWith('//')) pic = `https:${pic}`;
  pic = pic.replace(/^http:\/\//, 'https://');
  const cat = v.tname || v.typename || 'Bilibili';
  const ownerName = v.owner?.name || v.author || 'Bilibili UP';
  const ownerMid = v.owner?.mid || v.mid;
  return {
    id: `bili_${bvid}`,
    platform: 'bilibili',
    tier: 'priority',
    title,
    description: stripHtml(String(v.desc ?? v.description ?? '')).slice(0, 240),
    url: `https://www.bilibili.com/video/${bvid}`,
    thumbnail: pic,
    author: ownerName,
    authorUrl: ownerMid ? `https://space.bilibili.com/${ownerMid}` : undefined,
    publishedAt: v.pubdate ? new Date(v.pubdate * 1000).toISOString() : new Date().toISOString(),
    durationSec: parseBiliDuration(v.duration),
    category: cat,
    region: 'CN',
    hashtags: cat ? [cat.toLowerCase()] : [],
    views,
    likes: Number(stat.like ?? v.like ?? Math.round(views * 0.04)) || 0,
    comments: Number(stat.reply ?? v.review ?? 0) || 0,
    shares: Number(stat.share ?? Math.round(views * 0.008)) || 0,
    coins: Number(stat.coin ?? 0) || 0,
  };
}

export interface BilibiliPaginationCursor {
  mode: 'search' | 'popular' | 'ranking';
  keyword?: string;
  rid: number;
  nextPage: number;
  seen: Set<string>;
  fetchedTotal: number;
  hasMore: boolean;
}

async function fetchBiliSearchPage(keyword: string, page: number, pageSize: number): Promise<RawTrendItem[]> {
  const url = `https://api.bilibili.com/x/web-interface/search/type?search_type=video&keyword=${encodeURIComponent(keyword)}&order=click&page=${page}&page_size=${Math.min(30, pageSize)}`;
  const resp = await fetch(url, {
    headers: { ...BILI_HEADERS, Cookie: 'buvid3=0' },
    signal: AbortSignal.timeout(8000),
  });
  if (!resp.ok) return [];
  const json = (await resp.json()) as { code?: number; data?: { result?: BiliItem[] } };
  if (json.code !== 0 || !Array.isArray(json.data?.result)) return [];
  return json.data.result.map(mapBiliVideo).filter((x): x is RawTrendItem => x !== null);
}

async function fetchBiliPopularPage(page: number, pageSize: number): Promise<{ items: RawTrendItem[]; noMore: boolean }> {
  const url = `https://api.bilibili.com/x/web-interface/popular?ps=${Math.min(30, pageSize)}&pn=${page}`;
  const resp = await fetch(url, { headers: BILI_HEADERS, signal: AbortSignal.timeout(8000) });
  if (!resp.ok) return { items: [], noMore: true };
  const json = (await resp.json()) as { code?: number; data?: { list?: BiliItem[]; no_more?: boolean } };
  if (json.code !== 0 || !Array.isArray(json.data?.list)) return { items: [], noMore: true };
  const items = json.data.list.map(mapBiliVideo).filter((x): x is RawTrendItem => x !== null);
  return { items, noMore: Boolean(json.data?.no_more || items.length === 0) };
}

async function fetchBiliRanking(rid: number, limit: number): Promise<RawTrendItem[]> {
  const url = `https://api.bilibili.com/x/web-interface/ranking/v2?rid=${rid}&type=all`;
  const resp = await fetch(url, { headers: BILI_HEADERS, signal: AbortSignal.timeout(8000) });
  if (!resp.ok) return [];
  const json = (await resp.json()) as { code?: number; data?: { list?: BiliItem[] } };
  if (json.code !== 0 || !Array.isArray(json.data?.list)) return [];
  return json.data.list
    .slice(0, limit)
    .map(mapBiliVideo)
    .filter((x): x is RawTrendItem => x !== null);
}

export async function scanBilibiliTrends(opts: {
  query?: string;
  niche?: NicheSpec;
  limit?: number;
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus; cursor?: BilibiliPaginationCursor }> {
  const start = Date.now();
  const limit = Math.min(40, Math.max(12, opts.limit ?? 25));
  const cleanQuery = (opts.query ?? '').replace(/[+!]\S+/g, '').trim();
  const rid = opts.niche?.bilibiliRid ?? 0;
  const searchKw = cleanQuery || (opts.niche ? resolveNicheQueriesForRegion(opts.niche, 'CN')[0] : '');
  const seen = new Set<string>();

  // 1) If user explicitly typed a search query, try Bilibili video search first
  if (cleanQuery) {
    try {
      const searchItems = await fetchBiliSearchPage(cleanQuery, 1, limit);
      const unique = searchItems.filter((it) => {
        if (seen.has(it.id)) return false;
        seen.add(it.id);
        return true;
      });
      if (unique.length > 0) {
        const cursor: BilibiliPaginationCursor = {
          mode: 'search',
          keyword: cleanQuery,
          rid,
          nextPage: 2,
          seen,
          fetchedTotal: unique.length,
          hasMore: true,
        };
        return {
          items: unique.slice(0, limit),
          cursor,
          status: {
            platform: 'bilibili',
            ok: true,
            count: Math.min(limit, unique.length),
            source: `Bilibili Search ("${cleanQuery}")`,
            durationMs: Date.now() - start,
          },
        };
      }
    } catch {
      // fall through to niche ranking / popular
    }
  }

  // 2) If niche has a dedicated Bilibili partition `rid > 0`, fetch that partition's ranking first
  if (rid > 0) {
    try {
      const rankItems = await fetchBiliRanking(rid, limit);
      const unique = rankItems.filter((it) => {
        if (seen.has(it.id)) return false;
        seen.add(it.id);
        return true;
      });
      if (unique.length > 0) {
        const cursor: BilibiliPaginationCursor = {
          mode: 'popular',
          keyword: searchKw,
          rid,
          nextPage: 1,
          seen,
          fetchedTotal: unique.length,
          hasMore: true,
        };
        return {
          items: unique,
          cursor,
          status: {
            platform: 'bilibili',
            ok: true,
            count: unique.length,
            source: `Bilibili Ranking (rid=${rid})`,
            durationMs: Date.now() - start,
          },
        };
      }
    } catch {
      // fall through to Popular
    }
  }

  // 3) Default: Bilibili Popular API (supports real pn=1, 2, 3... Load More!)
  try {
    const pop = await fetchBiliPopularPage(1, limit);
    const unique = pop.items.filter((it) => {
      if (seen.has(it.id)) return false;
      seen.add(it.id);
      return true;
    });
    if (unique.length > 0) {
      const cursor: BilibiliPaginationCursor = {
        mode: 'popular',
        rid: 0,
        nextPage: 2,
        seen,
        fetchedTotal: unique.length,
        hasMore: !pop.noMore,
      };
      return {
        items: unique,
        cursor,
        status: {
          platform: 'bilibili',
          ok: true,
          count: unique.length,
          source: 'Bilibili Popular API (pn=1)',
          durationMs: Date.now() - start,
        },
      };
    }
  } catch {
    // fall through to general ranking
  }

  try {
    const fallback = await fetchBiliRanking(0, limit);
    if (fallback.length > 0) {
      return {
        items: fallback,
        status: {
          platform: 'bilibili',
          ok: true,
          count: fallback.length,
          source: 'Bilibili Ranking v2',
          durationMs: Date.now() - start,
        },
      };
    }
  } catch {
    // ignore
  }

  return {
    items: [],
    status: {
      platform: 'bilibili',
      ok: false,
      count: 0,
      source: 'Bilibili Public API',
      error: 'Không lấy được Bilibili Popular/Ranking (có thể bị giới hạn mạng tạm thời)',
      durationMs: Date.now() - start,
    },
  };
}

export async function loadMoreBilibiliTrends(
  cursor: BilibiliPaginationCursor,
  targetCount = 24
): Promise<{ items: RawTrendItem[]; status: ProviderStatus; hasMore: boolean }> {
  const start = Date.now();
  const page = cursor.nextPage;
  cursor.nextPage += 1;

  try {
    let raw: RawTrendItem[] = [];
    let hasMore = false;

    if (cursor.mode === 'search' && cursor.keyword) {
      raw = await fetchBiliSearchPage(cursor.keyword, page, targetCount);
      hasMore = raw.length >= 8 && page < 10;
    } else {
      const pop = await fetchBiliPopularPage(page, targetCount);
      raw = pop.items;
      hasMore = !pop.noMore && page < 12;
    }

    const fresh = raw.filter((it) => {
      if (cursor.seen.has(it.id)) return false;
      cursor.seen.add(it.id);
      return true;
    });
    cursor.fetchedTotal += fresh.length;
    cursor.hasMore = hasMore && fresh.length > 0;

    return {
      items: fresh,
      hasMore: cursor.hasMore,
      status: {
        platform: 'bilibili',
        ok: true,
        count: fresh.length,
        source: `Bilibili Load More (pn=${page})`,
        durationMs: Date.now() - start,
      },
    };
  } catch (err) {
    cursor.hasMore = false;
    return {
      items: [],
      hasMore: false,
      status: {
        platform: 'bilibili',
        ok: false,
        count: 0,
        source: 'Bilibili Load More',
        error: (err as Error).message,
        durationMs: Date.now() - start,
      },
    };
  }
}
