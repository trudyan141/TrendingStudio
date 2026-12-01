import { chromium } from 'playwright-core';
import type { NicheSpec, ProviderStatus, RawTrendItem } from '../types.js';
import { resolveNicheQueriesForRegion } from '../niches.js';

let lastTikwmCallAt = 0;

async function politeTikwmFetch(url: string, timeoutMs = 13_000): Promise<Response> {
  const wait = Math.max(0, 1150 - (Date.now() - lastTikwmCallAt));
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastTikwmCallAt = Date.now();
  return fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
}

function parseViewsFromText(txt: string): number {
  const m = /([\d.,]+)\s*([KMB])/i.exec(txt);
  if (!m) return 0;
  const val = Number(m[1].replace(/,/g, ''));
  if (!Number.isFinite(val)) return 0;
  const u = m[2].toUpperCase();
  if (u === 'K') return Math.round(val * 1_000);
  if (u === 'M') return Math.round(val * 1_000_000);
  if (u === 'B') return Math.round(val * 1_000_000_000);
  return Math.round(val);
}

async function launchSystemBrowser() {
  for (const ch of ['chrome', 'msedge', undefined] as const) {
    try {
      return await chromium.launch(ch ? { headless: true, channel: ch } : { headless: true });
    } catch {
      // try next browser channel
    }
  }
  return chromium.launch({ headless: true });
}

function mapTikwmVideo(v: Record<string, unknown>, reg: string, category: string): RawTrendItem | null {
  const id = String(v.video_id ?? v.aweme_id ?? '').trim();
  if (!id) return null;
  const authorObj = (v.author as { unique_id?: string; nickname?: string } | undefined) ?? {};
  const handle = String(authorObj.unique_id ?? '').trim();
  const author = String(authorObj.nickname || handle || 'TikTok Creator');
  const title = String(v.title ?? '').trim() || `TikTok Viral #${id}`;
  const hashtags = [...title.matchAll(/#([^\s#]+)/g)].map((m) => m[1].toLowerCase()).slice(0, 8);
  const created = Number(v.create_time ?? 0);
  return {
    id: `tt_${id}`,
    platform: 'tiktok',
    tier: 'priority',
    title,
    url: handle ? `https://www.tiktok.com/@${handle}/video/${id}` : `https://www.tiktok.com/@tiktok/video/${id}`,
    thumbnail: String(v.cover || v.origin_cover || ''),
    previewVideoUrl: String(v.play || v.wmplay || ''),
    author,
    publishedAt: created > 0 ? new Date(created * 1000).toISOString() : '',
    durationSec: Number(v.duration ?? 30) || 30,
    category,
    region: reg,
    hashtags,
    views: Number(v.play_count ?? 80_000) || 80_000,
    likes: Number(v.digg_count ?? 4_000) || 4_000,
    comments: Number(v.comment_count ?? 150) || 150,
    shares: Number(v.share_count ?? 300) || 300,
  };
}

function mapDockerTikTokVideo(v: Record<string, unknown>, reg: string): RawTrendItem | null {
  const id = String(v.id ?? v.aweme_id ?? '').trim();
  if (!id) return null;
  const authorObj = (v.author as { uniqueId?: string; unique_id?: string; nickname?: string } | undefined) ?? {};
  const stats = (v.stats as { playCount?: number; diggCount?: number; commentCount?: number; shareCount?: number } | undefined) ?? {};
  const videoObj = (v.video as { cover?: string; originCover?: string; duration?: number; playAddr?: string } | undefined) ?? {};
  const handle = String(authorObj.uniqueId ?? authorObj.unique_id ?? '').trim();
  const createdDocker = Number(v.createTime ?? v.create_time ?? 0);
  const title = String(v.desc ?? `TikTok Video #${id}`).trim();
  const hashtags = [...title.matchAll(/#([^\s#]+)/g)].map((m) => m[1].toLowerCase()).slice(0, 8);
  return {
    id: `tt_${id}`,
    platform: 'tiktok',
    tier: 'priority',
    title,
    url: handle ? `https://www.tiktok.com/@${handle}/video/${id}` : `https://www.tiktok.com/@tiktok/video/${id}`,
    thumbnail: String(videoObj.cover ?? videoObj.originCover ?? ''),
    previewVideoUrl: String(videoObj.playAddr ?? ''),
    author: String(authorObj.nickname || handle || 'TikTok Creator'),
    publishedAt: createdDocker > 0 ? new Date(createdDocker * 1000).toISOString() : '',
    durationSec: Number(videoObj.duration ?? 30) || 30,
    category: 'TikTok Docker API',
    region: reg,
    hashtags,
    views: Number(stats.playCount ?? 100_000) || 100_000,
    likes: Number(stats.diggCount ?? 5_000) || 5_000,
    comments: Number(stats.commentCount ?? 200) || 200,
    shares: Number(stats.shareCount ?? 350) || 350,
  };
}

export interface TikTokPaginationCursor {
  regions: string[];
  regionIdx: number;
  keywords: string[];
  keywordIdx: number;
  searchCursor: number;
  mode: 'docker_search' | 'docker_feed' | 'tikwm_search' | 'tikwm_feed';
  douyinApiBaseUrl?: string;
  seen: Set<string>;
  pageIndex: number;
  fetchedTotal: number;
  hasMore: boolean;
}

async function fetchTikwmSearch(
  keyword: string,
  region: string,
  cursorVal: number,
  count: number
): Promise<{ items: RawTrendItem[]; nextCursor: number; hasMore: boolean }> {
  const url = `https://www.tikwm.com/api/feed/search?keywords=${encodeURIComponent(keyword)}&count=${Math.min(30, count)}&cursor=${cursorVal}&region=${encodeURIComponent(region)}`;
  const resp = await politeTikwmFetch(url, 13_000);
  if (!resp.ok) return { items: [], nextCursor: 0, hasMore: false };
  const json = (await resp.json()) as {
    code?: number;
    data?: { videos?: Array<Record<string, unknown>>; cursor?: number; hasMore?: boolean };
  };
  if (json.code !== 0 || !Array.isArray(json.data?.videos)) {
    return { items: [], nextCursor: 0, hasMore: false };
  }
  const items = json.data.videos
    .map((v) => mapTikwmVideo(v, region, `TikTok Search (${keyword})`))
    .filter((x): x is RawTrendItem => x !== null);
  return {
    items,
    nextCursor: Number(json.data.cursor ?? 0) || 0,
    hasMore: Boolean(json.data.hasMore && items.length > 0),
  };
}

async function fetchTikwmFeed(region: string, count: number): Promise<RawTrendItem[]> {
  const url = `https://www.tikwm.com/api/feed/list?region=${encodeURIComponent(region)}&count=${Math.min(25, count)}`;
  const resp = await politeTikwmFetch(url, 13_000);
  if (!resp.ok) return [];
  const json = (await resp.json()) as { code?: number; data?: Array<Record<string, unknown>> };
  if (json.code !== 0 || !Array.isArray(json.data)) return [];
  return json.data
    .map((v) => mapTikwmVideo(v, region, 'TikTok Feed'))
    .filter((x): x is RawTrendItem => x !== null);
}

async function fetchDockerTikTok(
  dockerBase: string,
  keyword: string,
  region: string,
  limit: number,
  offset: number
): Promise<{ items: RawTrendItem[]; hasMore: boolean; nextOffset: number }> {
  const base = dockerBase.replace(/\/+$/, '');
  const endpoint = keyword
    ? `${base}/api/v1/tiktok/web/fetch_search_video?keyword=${encodeURIComponent(keyword)}&count=${limit}&offset=${offset}`
    : `${base}/api/v1/tiktok/web/fetch_trending_video?count=${limit}`;
  const resp = await fetch(endpoint, { signal: AbortSignal.timeout(8500) });
  if (!resp.ok) return { items: [], hasMore: false, nextOffset: offset };
  const dJson = (await resp.json()) as {
    data?: {
      itemList?: Array<Record<string, unknown>>;
      aweme_list?: Array<Record<string, unknown>>;
      data?: Array<{ item?: Record<string, unknown> }>;
      cursor?: number;
      has_more?: number | boolean;
    };
  };
  const rawList =
    dJson.data?.itemList ??
    dJson.data?.aweme_list ??
    (Array.isArray(dJson.data?.data) ? dJson.data.data.map((x) => x.item).filter((x): x is Record<string, unknown> => Boolean(x)) : []);
  const items = rawList
    .slice(0, limit)
    .map((v) => mapDockerTikTokVideo(v, region))
    .filter((x): x is RawTrendItem => x !== null);
  const nextOffset = Number(dJson.data?.cursor ?? offset + items.length) || offset + items.length;
  return {
    items,
    hasMore: Boolean(dJson.data?.has_more ?? items.length >= Math.min(10, limit)),
    nextOffset,
  };
}

export async function scanTikTokTrends(opts: {
  query?: string;
  niche?: NicheSpec;
  region?: string;
  regions?: string[];
  limit?: number;
  douyinApiBaseUrl?: string;
  apifyToken?: string;
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus; cursor?: TikTokPaginationCursor }> {
  const start = Date.now();
  const limit = Math.min(40, Math.max(10, opts.limit ?? 22));
  const rawRegions =
    opts.regions && opts.regions.length > 0
      ? opts.regions.map((r) => r.toUpperCase())
      : [String(opts.region || 'US').toUpperCase()];
  const regions = rawRegions
    .map((r) => (r === 'ALL' || r === 'GLOBAL' || r === 'CN' ? 'US' : r))
    .filter((v, i, a) => a.indexOf(v) === i);
  if (regions.length === 0) regions.push('US');

  const cleanQuery = (opts.query ?? '').replace(/[+!]\S+/g, '').trim();
  const nicheKeywords = opts.niche ? resolveNicheQueriesForRegion(opts.niche, regions[0]) : [];
  const keywords = cleanQuery ? [cleanQuery] : nicheKeywords;
  const seen = new Set<string>();
  const collected: RawTrendItem[] = [];
  const dockerBase = opts.douyinApiBaseUrl?.trim();

  // Priority 1: Optional self-hosted Docker API (Evil0ctal/Douyin_TikTok_Download_API)
  if (dockerBase) {
    try {
      const kw = keywords[0] ?? '';
      const res = await fetchDockerTikTok(dockerBase, kw, regions[0], limit, 0);
      for (const it of res.items) {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          collected.push(it);
        }
      }
      if (collected.length > 0) {
        const cursor: TikTokPaginationCursor = {
          regions,
          regionIdx: 0,
          keywords,
          keywordIdx: 0,
          searchCursor: res.nextOffset,
          mode: kw ? 'docker_search' : 'docker_feed',
          douyinApiBaseUrl: dockerBase,
          seen,
          pageIndex: 1,
          fetchedTotal: collected.length,
          hasMore: res.hasMore || keywords.length > 1 || regions.length > 1,
        };
        return {
          items: collected,
          cursor,
          status: {
            platform: 'tiktok',
            ok: true,
            count: collected.length,
            source: kw ? `TikTok Docker Search (${kw})` : `TikTok Docker API (${regions[0]})`,
            durationMs: Date.now() - start,
          },
        };
      }
    } catch {
      // fall through to TikWM
    }
  }

  // Priority 2A: Keyword / Niche Search via TikWM /api/feed/search (real cursor pagination!)
  if (keywords.length > 0) {
    let nextCursor = 0;
    let hasMoreSearch = false;
    try {
      const kw = keywords[0];
      const reg = regions[0];
      const sRes = await fetchTikwmSearch(kw, reg, 0, Math.min(25, limit));
      for (const it of sRes.items) {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          collected.push(it);
        }
      }
      nextCursor = sRes.nextCursor;
      hasMoreSearch = sRes.hasMore;

      if (collected.length > 0) {
        const cursor: TikTokPaginationCursor = {
          regions,
          regionIdx: 0,
          keywords,
          keywordIdx: 0,
          searchCursor: nextCursor,
          mode: 'tikwm_search',
          douyinApiBaseUrl: dockerBase,
          seen,
          pageIndex: 1,
          fetchedTotal: collected.length,
          hasMore: hasMoreSearch || keywords.length > 1 || regions.length > 1,
        };
        return {
          items: collected,
          cursor,
          status: {
            platform: 'tiktok',
            ok: true,
            count: collected.length,
            source: `TikWM Search (${reg} · "${kw}")`,
            durationMs: Date.now() - start,
          },
        };
      }
    } catch {
      // fall through to regional trending feed
    }
  }

  // Priority 2B: TikWM Regional Trending Feed (fan-out up to 2 regions on initial scan; remaining regions queued for Load More!)
  const initialRegions = regions.slice(0, 2);
  let lastRegUsed = initialRegions[0];
  for (const reg of initialRegions) {
    try {
      const batch = await fetchTikwmFeed(reg, Math.min(25, Math.ceil(limit / initialRegions.length) + 4));
      for (const it of batch) {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          collected.push(it);
        }
      }
      lastRegUsed = reg;
    } catch {
      // try next region
    }
  }

  // Fallback to US if chosen small region returned empty
  if (collected.length === 0 && !initialRegions.includes('US')) {
    try {
      const batch = await fetchTikwmFeed('US', Math.min(25, limit));
      for (const it of batch) {
        if (!seen.has(it.id)) {
          seen.add(it.id);
          collected.push(it);
        }
      }
      lastRegUsed = 'US';
    } catch {
      // fall through to Playwright Creative Center
    }
  }

  if (collected.length > 0) {
    const fallbackMoreQueries = ['viral trending', 'facts explained', 'mind blowing', 'funny moments'];
    const cursor: TikTokPaginationCursor = {
      regions,
      regionIdx: initialRegions.length,
      keywords: fallbackMoreQueries,
      keywordIdx: 0,
      searchCursor: 0,
      mode: 'tikwm_feed',
      douyinApiBaseUrl: dockerBase,
      seen,
      pageIndex: 1,
      fetchedTotal: collected.length,
      hasMore: true,
    };
    const regLabel = initialRegions.length > 1 ? initialRegions.join(',') : lastRegUsed;
    return {
      items: collected.slice(0, limit),
      cursor,
      status: {
        platform: 'tiktok',
        ok: true,
        count: Math.min(limit, collected.length),
        source: `TikWM Feed (${regLabel})`,
        durationMs: Date.now() - start,
      },
    };
  }

  // Priority 3: Playwright TikTok Creative Center fallback
  const ccRegion = regions[0] || 'US';
  const targetUrl = `https://ads.tiktok.com/creative/creativeCenter/trends?region=${encodeURIComponent(ccRegion)}`;

  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
  try {
    browser = await launchSystemBrowser();
    const ctx = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    });
    const page = await ctx.newPage();

    const capturedJsonItems: RawTrendItem[] = [];
    page.on('response', async (resp) => {
      const u = resp.url();
      if (!u.includes('creative_radar_api') && !u.includes('popular_trend')) return;
      try {
        const json = (await resp.json()) as { data?: { videos?: Array<Record<string, unknown>> } };
        const videos = json.data?.videos;
        if (!Array.isArray(videos)) return;
        for (const v of videos) {
          const itemUrl = String(v.item_url ?? '');
          const id = String(v.item_id ?? v.id ?? itemUrl.split('/').pop() ?? '');
          if (!id) continue;
          capturedJsonItems.push({
            id: `tt_${id}`,
            platform: 'tiktok',
            tier: 'priority',
            title: String(v.title ?? `TikTok Trend #${id}`),
            url: itemUrl || `https://www.tiktok.com/@tiktok/video/${id}`,
            thumbnail: String(v.cover ?? ''),
            author: String(v.author_name ?? 'TikTok Creator'),
            publishedAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
            durationSec: Number(v.duration ?? 30) || 30,
            category: 'TikTok Creative Center',
            region: ccRegion,
            hashtags: [],
            views: Number(v.vv ?? v.play_count ?? 120_000) || 120_000,
            likes: Number(v.like ?? v.digg_count ?? 8_500) || 8_500,
            comments: Number(v.comment ?? 420) || 420,
            shares: Number(v.share ?? 650) || 650,
            sixSecRetentionPct: Number(v.ctr ?? 0) || undefined,
          });
        }
      } catch {
        // ignore non-json responses
      }
    });

    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 8500 });
    await page.waitForTimeout(2200);

    if (capturedJsonItems.length === 0) {
      const domItems = await page.evaluate(() => {
        const links = [...document.querySelectorAll('a[href*="tiktok.com/@"]')];
        return links.slice(0, 16).map((a, idx) => {
          const card = a.closest('[class*="Card"], [class*="video"], li, div') || a.parentElement;
          const img = card?.querySelector('img');
          const txt = card?.textContent?.trim() ?? '';
          return {
            idx,
            href: a.getAttribute('href') || '',
            thumb: img?.getAttribute('src') || '',
            text: txt.slice(0, 180),
          };
        });
      });

      for (const d of domItems) {
        if (!d.href) continue;
        const vidId = d.href.split('/').filter(Boolean).pop() ?? String(d.idx);
        const views = parseViewsFromText(d.text) || 150_000;
        capturedJsonItems.push({
          id: `tt_${vidId}`,
          platform: 'tiktok',
          tier: 'priority',
          title: d.text.replace(/\s+/g, ' ').slice(0, 110) || `TikTok Viral ${vidId}`,
          url: d.href,
          thumbnail: d.thumb,
          author: 'TikTok Creator',
          publishedAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
          durationSec: 32,
          category: 'TikTok Creative Center',
          region: ccRegion,
          hashtags: [],
          views,
          likes: Math.round(views * 0.07),
          comments: Math.round(views * 0.005),
          shares: Math.round(views * 0.01),
        });
      }
    }

    const items = capturedJsonItems.slice(0, limit);
    return {
      items,
      status: {
        platform: 'tiktok',
        ok: items.length > 0,
        count: items.length,
        source: `TikTok Creative Center (${ccRegion})`,
        error: items.length === 0 ? 'TikTok giới hạn tạm thời — có thể bật Docker Douyin/TikTok API trong Cài đặt nguồn hoặc dán link trực tiếp' : undefined,
        durationMs: Date.now() - start,
      },
    };
  } catch (err) {
    return {
      items: [],
      status: {
        platform: 'tiktok',
        ok: false,
        count: 0,
        source: 'TikTok',
        error: `${(err as Error).message} — có thể bật Docker API hoặc dán link TikTok trực tiếp`,
        durationMs: Date.now() - start,
      },
    };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

export async function loadMoreTikTokTrends(
  cursor: TikTokPaginationCursor,
  targetCount = 20
): Promise<{ items: RawTrendItem[]; status: ProviderStatus; hasMore: boolean }> {
  const start = Date.now();
  cursor.pageIndex += 1;
  const fresh: RawTrendItem[] = [];

  try {
    // 1) Docker API pagination
    if ((cursor.mode === 'docker_search' || cursor.mode === 'docker_feed') && cursor.douyinApiBaseUrl) {
      const kw = cursor.keywords[cursor.keywordIdx] ?? '';
      const reg = cursor.regions[cursor.regionIdx] ?? cursor.regions[0] ?? 'US';
      const res = await fetchDockerTikTok(cursor.douyinApiBaseUrl, kw, reg, targetCount, cursor.searchCursor);
      for (const it of res.items) {
        if (!cursor.seen.has(it.id)) {
          cursor.seen.add(it.id);
          fresh.push(it);
        }
      }
      cursor.searchCursor = res.nextOffset;
      cursor.hasMore = res.hasMore && fresh.length > 0;
      cursor.fetchedTotal += fresh.length;
      return {
        items: fresh,
        hasMore: cursor.hasMore,
        status: {
          platform: 'tiktok',
          ok: true,
          count: fresh.length,
          source: `TikTok Docker Load More (trang ${cursor.pageIndex})`,
          durationMs: Date.now() - start,
        },
      };
    }

    // 2) Remaining queued regions in multi-region feed mode
    if (cursor.mode === 'tikwm_feed' && cursor.regionIdx < cursor.regions.length) {
      const nextRegs = cursor.regions.slice(cursor.regionIdx, cursor.regionIdx + 2);
      cursor.regionIdx += nextRegs.length;
      for (const reg of nextRegs) {
        const batch = await fetchTikwmFeed(reg, Math.min(20, targetCount));
        for (const it of batch) {
          if (!cursor.seen.has(it.id)) {
            cursor.seen.add(it.id);
            fresh.push(it);
          }
        }
      }
      cursor.fetchedTotal += fresh.length;
      cursor.hasMore = cursor.regionIdx < cursor.regions.length || cursor.keywordIdx < cursor.keywords.length;
      return {
        items: fresh,
        hasMore: cursor.hasMore,
        status: {
          platform: 'tiktok',
          ok: true,
          count: fresh.length,
          source: `TikWM Feed (${nextRegs.join(',')} · trang ${cursor.pageIndex})`,
          durationMs: Date.now() - start,
        },
      };
    }

    // 3) TikWM Search with cursor pagination (for both keyword search & deep feed continuation)
    const reg = cursor.regions[Math.min(cursor.regionIdx, cursor.regions.length - 1)] ?? 'US';
    const kw = cursor.keywords[cursor.keywordIdx];
    if (!kw) {
      cursor.hasMore = false;
      return {
        items: [],
        hasMore: false,
        status: { platform: 'tiktok', ok: true, count: 0, source: 'TikWM (hết trang)', durationMs: Date.now() - start },
      };
    }

    const sRes = await fetchTikwmSearch(kw, reg, cursor.searchCursor, Math.min(25, targetCount));
    for (const it of sRes.items) {
      if (!cursor.seen.has(it.id)) {
        cursor.seen.add(it.id);
        fresh.push(it);
      }
    }

    if (sRes.hasMore && sRes.nextCursor > cursor.searchCursor) {
      cursor.searchCursor = sRes.nextCursor;
    } else {
      cursor.keywordIdx += 1;
      cursor.searchCursor = 0;
    }

    cursor.fetchedTotal += fresh.length;
    cursor.hasMore = cursor.keywordIdx < cursor.keywords.length;

    return {
      items: fresh,
      hasMore: cursor.hasMore,
      status: {
        platform: 'tiktok',
        ok: true,
        count: fresh.length,
        source: `TikWM Search Load More ("${kw}" · trang ${cursor.pageIndex})`,
        durationMs: Date.now() - start,
      },
    };
  } catch (err) {
    return {
      items: fresh,
      hasMore: false,
      status: {
        platform: 'tiktok',
        ok: fresh.length > 0,
        count: fresh.length,
        source: 'TikTok Load More',
        error: (err as Error).message,
        durationMs: Date.now() - start,
      },
    };
  }
}
