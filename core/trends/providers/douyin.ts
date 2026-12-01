import type { NicheSpec, ProviderStatus, RawTrendItem } from '../types.js';
import { resolveNicheQueriesForRegion } from '../niches.js';

interface DouyinHotWord {
  word?: string;
  hot_value?: number;
  label?: number;
  event_time?: number;
  word_cover?: { url_list?: string[] };
  sentence_id?: string;
}

export interface DouyinPaginationCursor {
  baseUrl: string;
  keyword: string;
  offset: number;
  seen: Set<string>;
  pageIndex: number;
  fetchedTotal: number;
  hasMore: boolean;
}

function mapDockerDouyinVideo(aweme: Record<string, unknown>): RawTrendItem | null {
  const id = String(aweme.aweme_id ?? aweme.id ?? '').trim();
  if (!id) return null;
  const desc = String(aweme.desc ?? aweme.title ?? '').trim() || `Douyin Video #${id}`;
  const authorObj = (aweme.author as { nickname?: string; sec_uid?: string } | undefined) ?? {};
  const stats = (aweme.statistics as { play_count?: number; digg_count?: number; comment_count?: number; share_count?: number } | undefined) ?? {};
  const videoObj = (aweme.video as { cover?: { url_list?: string[] }; origin_cover?: { url_list?: string[] }; duration?: number; play_addr?: { url_list?: string[] } } | undefined) ?? {};
  const rawDur = Number(videoObj.duration ?? 35000);
  const durationSec = rawDur > 1000 ? Math.round(rawDur / 1000) : Math.max(5, Math.round(rawDur));
  const created = Number(aweme.create_time ?? 0);
  const diggs = Number(stats.digg_count ?? 5_000) || 5_000;
  const plays = Number(stats.play_count ?? 0) || Math.max(diggs * 18, 50_000);
  const hashtags = [...desc.matchAll(/#([^\s#]+)/g)].map((m) => m[1].toLowerCase()).slice(0, 8);

  return {
    id: `dyv_${id}`,
    platform: 'douyin',
    tier: 'priority',
    title: desc,
    url: `https://www.douyin.com/video/${id}`,
    thumbnail: videoObj.cover?.url_list?.[0] ?? videoObj.origin_cover?.url_list?.[0] ?? '',
    previewVideoUrl: videoObj.play_addr?.url_list?.[0] ?? '',
    author: String(authorObj.nickname ?? 'Douyin Creator'),
    authorUrl: authorObj.sec_uid ? `https://www.douyin.com/user/${authorObj.sec_uid}` : undefined,
    publishedAt: created > 0 ? new Date(created * 1000).toISOString() : new Date().toISOString(),
    durationSec,
    category: 'Douyin Video',
    region: 'CN',
    hashtags: hashtags.length > 0 ? hashtags : ['douyin'],
    isTopicRadarOnly: false,
    views: plays,
    likes: diggs,
    comments: Number(stats.comment_count ?? Math.round(diggs * 0.08)) || 0,
    shares: Number(stats.share_count ?? Math.round(diggs * 0.15)) || 0,
  };
}

async function fetchDockerDouyinVideos(
  baseUrl: string,
  keyword: string,
  count: number,
  offset: number
): Promise<{ items: RawTrendItem[]; hasMore: boolean; nextOffset: number }> {
  const base = baseUrl.replace(/\/+$/, '');
  const candidateEndpoints = keyword
    ? [
        `${base}/api/v1/douyin/web/fetch_general_search?keyword=${encodeURIComponent(keyword)}&offset=${offset}&count=${count}&sort_type=1`,
        `${base}/api/douyin/web/fetch_general_search?keyword=${encodeURIComponent(keyword)}&offset=${offset}&count=${count}`,
      ]
    : [
        `${base}/api/v1/douyin/web/fetch_hot_video_list?count=${count}`,
        `${base}/api/v1/douyin/web/fetch_feed?count=${count}`,
      ];

  for (const ep of candidateEndpoints) {
    try {
      const resp = await fetch(ep, { signal: AbortSignal.timeout(8500) });
      if (!resp.ok) continue;
      const json = (await resp.json()) as {
        data?: {
          aweme_list?: Array<Record<string, unknown>>;
          data?: Array<{ aweme_info?: Record<string, unknown> }>;
          cursor?: number;
          has_more?: number | boolean;
        };
      };
      const awemes: Array<Record<string, unknown>> =
        json.data?.aweme_list ??
        (Array.isArray(json.data?.data)
          ? json.data.data.map((d) => d.aweme_info).filter((x): x is Record<string, unknown> => Boolean(x))
          : []);
      const items = awemes.map(mapDockerDouyinVideo).filter((x): x is RawTrendItem => x !== null);
      if (items.length > 0) {
        const nextOffset = Number(json.data?.cursor ?? offset + items.length) || offset + items.length;
        return {
          items: items.slice(0, count),
          hasMore: Boolean(json.data?.has_more ?? items.length >= 6),
          nextOffset,
        };
      }
    } catch {
      // try next candidate path
    }
  }
  return { items: [], hasMore: false, nextOffset: offset };
}

export async function scanDouyinTrends(opts: {
  query?: string;
  niche?: NicheSpec;
  limit?: number;
  douyinApiBaseUrl?: string;
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus; cursor?: DouyinPaginationCursor }> {
  const start = Date.now();
  const limit = Math.min(35, Math.max(10, opts.limit ?? 20));
  const cleanQuery = (opts.query ?? '').replace(/[+!]\S+/g, '').trim();
  const keyword = cleanQuery || (opts.niche ? resolveNicheQueriesForRegion(opts.niche, 'CN')[0] : '');

  // Priority 1: Self-hosted Evil0ctal/Douyin_TikTok_Download_API -> REAL Douyin videos!
  const dockerBase = opts.douyinApiBaseUrl?.trim();
  if (dockerBase) {
    const vidRes = await fetchDockerDouyinVideos(dockerBase, keyword, limit, 0);
    if (vidRes.items.length > 0) {
      const seen = new Set(vidRes.items.map((x) => x.id));
      const cursor: DouyinPaginationCursor = {
        baseUrl: dockerBase,
        keyword,
        offset: vidRes.nextOffset,
        seen,
        pageIndex: 1,
        fetchedTotal: vidRes.items.length,
        hasMore: vidRes.hasMore,
      };
      return {
        items: vidRes.items,
        cursor,
        status: {
          platform: 'douyin',
          ok: true,
          count: vidRes.items.length,
          source: keyword ? `Douyin Docker Video ("${keyword}")` : 'Douyin Docker Video Feed',
          durationMs: Date.now() - start,
        },
      };
    }

    // Fallback to Docker hot search board if video endpoint not supported on container version
    try {
      const base = dockerBase.replace(/\/+$/, '');
      const resp = await fetch(`${base}/api/v1/douyin/web/fetch_hot_search_result`, { signal: AbortSignal.timeout(7000) });
      if (resp.ok) {
        const json = (await resp.json()) as { data?: { word_list?: DouyinHotWord[] } };
        const words = json.data?.word_list ?? [];
        const items: RawTrendItem[] = words.slice(0, limit).map((w, idx) => {
          const title = w.word ?? `Douyin Hot #${idx + 1}`;
          const hotVal = Number(w.hot_value ?? 800_000);
          return {
            id: `dy_${w.sentence_id || idx}`,
            platform: 'douyin',
            tier: 'priority',
            title,
            url: `https://www.douyin.com/search/${encodeURIComponent(title)}`,
            thumbnail: w.word_cover?.url_list?.[0] ?? '',
            author: 'Douyin Hotboard',
            publishedAt: w.event_time ? new Date(w.event_time * 1000).toISOString() : new Date().toISOString(),
            durationSec: 45,
            category: 'Douyin Hot',
            region: 'CN',
            hashtags: ['douyin'],
            isTopicRadarOnly: true,
            views: hotVal,
            likes: Math.round(hotVal * 0.04),
            comments: Math.round(hotVal * 0.004),
            shares: Math.round(hotVal * 0.008),
          };
        });
        if (items.length > 0) {
          return {
            items,
            status: {
              platform: 'douyin',
              ok: true,
              count: items.length,
              source: 'Douyin Docker Hotboard (Text)',
              durationMs: Date.now() - start,
            },
          };
        }
      }
    } catch {
      // fall through to public hotboard
    }
  }

  // Priority 2: Public Douyin Hot Search JSON (Text topic radar only)
  try {
    const resp = await fetch('https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Referer: 'https://www.douyin.com/',
      },
      signal: AbortSignal.timeout(7500),
    });
    if (resp.ok) {
      const json = (await resp.json()) as { word_list?: DouyinHotWord[] };
      const words = json.word_list ?? [];
      const items: RawTrendItem[] = words.slice(0, limit).map((w, idx) => {
        const title = w.word ?? `Douyin Trend #${idx + 1}`;
        const hotVal = Number(w.hot_value ?? 500_000);
        return {
          id: `dy_hot_${idx}_${Buffer.from(title).toString('hex').slice(0, 8)}`,
          platform: 'douyin',
          tier: 'priority',
          title,
          url: `https://www.douyin.com/search/${encodeURIComponent(title)}`,
          thumbnail: w.word_cover?.url_list?.[0] ?? '',
          author: 'Douyin 热搜榜 (Text)',
          publishedAt: w.event_time
            ? new Date(w.event_time * 1000).toISOString()
            : new Date(Date.now() - Math.min(idx + 1, 18) * 3600_000).toISOString(),
          durationSec: 45,
          category: 'Douyin Hot',
          region: 'CN',
          hashtags: ['douyin', 'hot'],
          isTopicRadarOnly: true,
          views: hotVal,
          likes: Math.round(hotVal * 0.04),
          comments: Math.round(hotVal * 0.005),
          shares: Math.round(hotVal * 0.01),
        };
      });
      if (items.length > 0) {
        return {
          items,
          status: {
            platform: 'douyin',
            ok: true,
            count: items.length,
            source: 'Douyin Hotboard Text (Bật Docker để lấy video thật)',
            durationMs: Date.now() - start,
          },
        };
      }
    }
  } catch (err) {
    return {
      items: [],
      status: {
        platform: 'douyin',
        ok: false,
        count: 0,
        source: 'Douyin Hotboard',
        error: `${(err as Error).message} — bật docker-compose.trend-api.yml để lấy video Douyin thật`,
        durationMs: Date.now() - start,
      },
    };
  }

  return {
    items: [],
    status: {
      platform: 'douyin',
      ok: false,
      count: 0,
      source: 'Douyin',
      error: 'Douyin chặn tạm thời — bật docker-compose.trend-api.yml hoặc dán link Douyin trực tiếp',
      durationMs: Date.now() - start,
    },
  };
}

export async function loadMoreDouyinTrends(
  cursor: DouyinPaginationCursor,
  targetCount = 20
): Promise<{ items: RawTrendItem[]; status: ProviderStatus; hasMore: boolean }> {
  const start = Date.now();
  cursor.pageIndex += 1;
  const res = await fetchDockerDouyinVideos(cursor.baseUrl, cursor.keyword, targetCount, cursor.offset);
  const fresh = res.items.filter((it) => {
    if (cursor.seen.has(it.id)) return false;
    cursor.seen.add(it.id);
    return true;
  });
  cursor.offset = res.nextOffset;
  cursor.fetchedTotal += fresh.length;
  cursor.hasMore = res.hasMore && fresh.length > 0;
  return {
    items: fresh,
    hasMore: cursor.hasMore,
    status: {
      platform: 'douyin',
      ok: true,
      count: fresh.length,
      source: `Douyin Docker Load More (trang ${cursor.pageIndex})`,
      durationMs: Date.now() - start,
    },
  };
}
