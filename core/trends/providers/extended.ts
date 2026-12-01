import type { ProviderStatus, RawTrendItem } from '../types.js';

const BROWSER_UA = 'TrendingStudio/0.2 (TrendRadar; +https://github.com/trudyan141/TrendingStudio)';

function mapRedditListingPosts(
  children: Array<{ data?: Record<string, unknown> }>,
  limit: number,
  videoOnly = false
): RawTrendItem[] {
  const items: RawTrendItem[] = [];
  for (const ch of children) {
    const p = ch.data;
    if (!p || !p.title || p.stickied) continue;
    const titleStr = String(p.title);
    if (titleStr === '[deleted]' || titleStr === '[removed]') continue;
    const id = String(p.id ?? '');
    if (!id) continue;
    const ups = Number(p.ups ?? p.score ?? 0) || 1;
    const numComments = Number(p.num_comments ?? 0) || 0;
    const domain = String(p.domain ?? '');
    const destUrl = String(p.url_overridden_by_dest ?? p.url ?? '');
    const isVideo =
      Boolean(p.is_video) ||
      domain.includes('youtu') ||
      domain.includes('v.redd.it') ||
      domain.includes('streamable.com') ||
      destUrl.includes('v.redd.it') ||
      destUrl.includes('youtube.com/watch') ||
      destUrl.includes('youtu.be/');
    if (videoOnly && !isVideo) continue;
    const createdUtc = Number(p.created_utc ?? 0);
    const previewImgs = (p.preview as { images?: Array<{ source?: { url?: string } }> } | undefined)?.images;
    const thumbRaw = previewImgs?.[0]?.source?.url ?? String(p.thumbnail ?? '');
    const thumb = thumbRaw.startsWith('http') ? thumbRaw.replace(/&amp;/g, '&') : '';

    const crosspost = Array.isArray(p.crosspost_parent_list)
      ? (p.crosspost_parent_list[0] as Record<string, unknown> | undefined)
      : undefined;
    const rv =
      (p.secure_media as { reddit_video?: Record<string, unknown> } | undefined)?.reddit_video ??
      (p.media as { reddit_video?: Record<string, unknown> } | undefined)?.reddit_video ??
      (p.preview as { reddit_video_preview?: Record<string, unknown> } | undefined)?.reddit_video_preview ??
      (crosspost?.secure_media as { reddit_video?: Record<string, unknown> } | undefined)?.reddit_video ??
      (crosspost?.media as { reddit_video?: Record<string, unknown> } | undefined)?.reddit_video;
    let previewVideoUrl = String(rv?.fallback_url ?? '').replace(/&amp;/g, '&').trim();
    if (!previewVideoUrl && isVideo) {
      const vreddMatch = /^https?:\/\/v\.redd\.it\/([a-zA-Z0-9]+)/i.exec(destUrl);
      if (vreddMatch) previewVideoUrl = `https://v.redd.it/${vreddMatch[1]}/CMAF_360.mp4?source=fallback`;
    }
    const mediaDur = Number(rv?.duration ?? 45) || 45;
    const approxViews = Math.max(ups * 42, numComments * 240, 15_000);

    items.push({
      id: `rd_${id}`,
      platform: 'reddit',
      tier: 'extended',
      title: titleStr,
      description: String(p.selftext ?? '').slice(0, 220),
      url:
        isVideo && (destUrl.includes('youtu') || destUrl.includes('v.redd.it') || destUrl.includes('streamable.com'))
          ? destUrl
          : `https://www.reddit.com${String(p.permalink ?? '')}`,
      thumbnail: thumb,
      previewVideoUrl: previewVideoUrl || undefined,
      author: `r/${String(p.subreddit ?? 'reddit')}`,
      publishedAt: createdUtc ? new Date(createdUtc * 1000).toISOString() : new Date().toISOString(),
      durationSec: mediaDur,
      category: String(p.subreddit ?? 'Reddit'),
      region: 'GLOBAL',
      hashtags: [String(p.subreddit ?? 'reddit').toLowerCase()],
      isTopicRadarOnly: !isVideo,
      views: approxViews,
      likes: ups,
      comments: numComments,
      shares: Math.round(ups * 0.15),
    });
  }
  return items.slice(0, limit);
}

export interface RedditPaginationCursor {
  query: string;
  videoOnly: boolean;
  beforeEpochSec: number;
  seen: Set<string>;
  pageIndex: number;
  fetchedTotal: number;
  hasMore: boolean;
}

export async function scanRedditTrends(opts: {
  query?: string;
  limit?: number;
  videoOnly?: boolean;
  beforeEpochSec?: number;
  redditClientId?: string;
  redditClientSecret?: string;
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus; cursor?: RedditPaginationCursor }> {
  const start = Date.now();
  const limit = Math.min(35, Math.max(8, opts.limit ?? 18));
  const videoOnly = opts.videoOnly !== false;
  const cleanQ = (opts.query ?? '').replace(/[+!]\S+/g, '').trim();

  // Priority 1: Optional Reddit OAuth client_credentials (100 req/min on oauth.reddit.com)
  const clientId = opts.redditClientId?.trim();
  const clientSecret = opts.redditClientSecret?.trim();
  if (clientId && clientSecret && !opts.beforeEpochSec) {
    try {
      const authHeader = `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`;
      const tokResp = await fetch('https://www.reddit.com/api/v1/access_token', {
        method: 'POST',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': BROWSER_UA,
        },
        body: 'grant_type=client_credentials',
        signal: AbortSignal.timeout(7000),
      });
      if (tokResp.ok) {
        const tokJson = (await tokResp.json()) as { access_token?: string };
        if (tokJson.access_token) {
          const oauthUrl = cleanQ
            ? `https://oauth.reddit.com/search?q=${encodeURIComponent(cleanQ)}&sort=hot&t=week&limit=${Math.min(50, limit * 2)}`
            : `https://oauth.reddit.com/r/Damnthatsinteresting+nextfuckinglevel+BeAmazed+interestingasfuck+Unexpected+videos/hot?limit=${Math.min(60, limit * 3)}`;
          const oResp = await fetch(oauthUrl, {
            headers: {
              Authorization: `Bearer ${tokJson.access_token}`,
              'User-Agent': BROWSER_UA,
            },
            signal: AbortSignal.timeout(7000),
          });
          if (oResp.ok) {
            const oJson = (await oResp.json()) as { data?: { children?: Array<{ data?: Record<string, unknown> }> } };
            const oauthItems = mapRedditListingPosts(oJson.data?.children ?? [], limit, videoOnly);
            if (oauthItems.length > 0) {
              return {
                items: oauthItems,
                status: { platform: 'reddit', ok: true, count: oauthItems.length, source: videoOnly ? 'Reddit OAuth (Video)' : 'Reddit OAuth API', durationMs: Date.now() - start },
              };
            }
          }
        }
      }
    } catch {
      // fall through to 0-key Arctic Shift
    }
  }

  // Priority 2: 0-Key Default — Arctic Shift Public API (video-rich subreddits when videoOnly=true)
  try {
    const subs = videoOnly
      ? ['Damnthatsinteresting', 'nextfuckinglevel', 'BeAmazed', 'interestingasfuck', 'Unexpected']
      : ['Damnthatsinteresting', 'todayilearned', 'nextfuckinglevel'];
    const qParam = cleanQ ? `&title=${encodeURIComponent(cleanQ)}` : '';
    const beforeParam = opts.beforeEpochSec ? `${Math.floor(opts.beforeEpochSec)}` : '4h';
    const afterParam = opts.beforeEpochSec ? `${Math.floor(opts.beforeEpochSec - 6 * 86_400)}` : '7d';
    const fetched = await Promise.all(
      subs.map(async (sub) => {
        const apiUrl = `https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=${encodeURIComponent(sub)}&before=${beforeParam}&after=${afterParam}&limit=35&sort=desc${qParam}`;
        const r = await fetch(apiUrl, {
          headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
          signal: AbortSignal.timeout(8500),
        });
        if (!r.ok) return [];
        const j = (await r.json()) as { data?: Array<Record<string, unknown>> };
        return j.data ?? [];
      })
    );
    const byId = new Map<string, Record<string, unknown>>();
    let oldestUtc = Math.floor(Date.now() / 1000) - 5 * 86_400;
    for (const post of fetched.flat()) {
      const pid = String(post.id ?? '');
      const titleStr = String(post.title ?? '');
      if (!pid || !titleStr || post.stickied || titleStr === '[deleted]' || titleStr === '[removed]') continue;
      const cu = Number(post.created_utc ?? 0);
      if (cu > 0 && cu < oldestUtc) oldestUtc = cu;
      if (!byId.has(pid)) byId.set(pid, post);
    }
    const ranked = [...byId.values()].sort((a, b) => {
      const scoreA = (Number(a.score ?? a.ups ?? 0) || 0) + (Number(a.num_comments ?? 0) || 0) * 3;
      const scoreB = (Number(b.score ?? b.ups ?? 0) || 0) + (Number(b.num_comments ?? 0) || 0) * 3;
      return scoreB - scoreA;
    });
    const arcticItems = mapRedditListingPosts(
      ranked.map((p) => ({ data: p })),
      limit,
      videoOnly
    );
    if (arcticItems.length > 0) {
      const seen = new Set(arcticItems.map((x) => x.id));
      const cursor: RedditPaginationCursor = {
        query: cleanQ,
        videoOnly,
        beforeEpochSec: Math.max(1_600_000_000, oldestUtc - 60),
        seen,
        pageIndex: 1,
        fetchedTotal: arcticItems.length,
        hasMore: true,
      };
      return {
        items: arcticItems,
        cursor,
        status: {
          platform: 'reddit',
          ok: true,
          count: arcticItems.length,
          source: videoOnly ? 'Reddit Video (Arctic Shift 0-Key)' : 'Reddit (Arctic Shift 0-Key)',
          durationMs: Date.now() - start,
        },
      };
    }
  } catch {
    // fall through to public Reddit JSON/RSS
  }

  // Priority 3: Public Reddit JSON / RSS fallback
  const jsonUrl = cleanQ
    ? `https://www.reddit.com/search.json?q=${encodeURIComponent(cleanQ)}&sort=hot&t=week&limit=${Math.min(50, limit * 2)}`
    : `https://www.reddit.com/r/Damnthatsinteresting+nextfuckinglevel+BeAmazed+interestingasfuck/hot.json?limit=${Math.min(60, limit * 3)}`;

  try {
    const resp = await fetch(jsonUrl, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (resp.ok) {
      const json = (await resp.json()) as {
        data?: { children?: Array<{ data?: Record<string, unknown> }> };
      };
      const items = mapRedditListingPosts(json.data?.children ?? [], limit, videoOnly);
      if (items.length > 0) {
        return {
          items,
          status: { platform: 'reddit', ok: true, count: items.length, source: videoOnly ? 'Reddit Video JSON' : 'Reddit JSON', durationMs: Date.now() - start },
        };
      }
    }
  } catch {
    // fall through to RSS
  }

  if (videoOnly) {
    return {
      items: [],
      status: {
        platform: 'reddit',
        ok: false,
        count: 0,
        source: 'Reddit Video',
        error: 'Không lấy được Reddit Video tạm thời (có thể thêm Reddit OAuth miễn phí trong Cài đặt nguồn)',
        durationMs: Date.now() - start,
      },
    };
  }

  try {
    const rssUrl = cleanQ
      ? `https://www.reddit.com/search.rss?q=${encodeURIComponent(cleanQ)}&sort=hot&t=week`
      : 'https://www.reddit.com/r/Damnthatsinteresting/hot.rss?limit=15';
    const rResp = await fetch(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FeedReader/1.0)' },
      signal: AbortSignal.timeout(6000),
    });
    if (!rResp.ok) throw new Error(`Reddit chặn IP ẩn danh (HTTP ${rResp.status}) — bấm badge này để điền Reddit Client ID & Secret miễn phí`);
    const xml = await rResp.text();
    const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].slice(0, limit);
    const items: RawTrendItem[] = entries.map((m, idx) => {
      const b = m[1];
      const title = decodeXmlEntities((/<title>([\s\S]*?)<\/title>/.exec(b) ?? [])[1] ?? `Reddit Post #${idx + 1}`);
      const link = (/<link[^>]+href="([^"]+)"/.exec(b) ?? [])[1] ?? 'https://www.reddit.com';
      const updated = (/<updated>([\s\S]*?)<\/updated>/.exec(b) ?? [])[1] ?? new Date().toISOString();
      const cat = (/<category[^>]+term="([^"]+)"/.exec(b) ?? [])[1] ?? 'Reddit';
      const thumb = (/<media:thumbnail[^>]+url="([^"]+)"/.exec(b) ?? [])[1] ?? '';
      const estViews = Math.max(25_000, (limit - idx) * 18_000);
      return {
        id: `rd_rss_${idx}_${Buffer.from(title).toString('hex').slice(0, 8)}`,
        platform: 'reddit',
        tier: 'extended',
        title,
        url: link,
        thumbnail: thumb.replace(/&amp;/g, '&'),
        author: `r/${cat}`,
        publishedAt: updated,
        durationSec: 45,
        category: cat,
        region: 'GLOBAL',
        hashtags: [cat.toLowerCase()],
        isTopicRadarOnly: true,
        views: estViews,
        likes: Math.round(estViews * 0.04),
        comments: Math.round(estViews * 0.005),
        shares: Math.round(estViews * 0.01),
      };
    });
    return {
      items,
      status: { platform: 'reddit', ok: items.length > 0, count: items.length, source: 'Reddit RSS', durationMs: Date.now() - start },
    };
  } catch (err) {
    return {
      items: [],
      status: {
        platform: 'reddit',
        ok: false,
        count: 0,
        source: 'Reddit',
        error: `${(err as Error).message} (hoặc thêm Reddit OAuth miễn phí trong Cài đặt nguồn)`,
        durationMs: Date.now() - start,
      },
    };
  }
}

export async function loadMoreRedditTrends(
  cursor: RedditPaginationCursor,
  targetCount = 16
): Promise<{ items: RawTrendItem[]; status: ProviderStatus; hasMore: boolean }> {
  cursor.pageIndex += 1;
  const res = await scanRedditTrends({
    query: cursor.query,
    limit: targetCount,
    videoOnly: cursor.videoOnly,
    beforeEpochSec: cursor.beforeEpochSec,
  });
  const fresh = res.items.filter((it) => {
    if (cursor.seen.has(it.id)) return false;
    cursor.seen.add(it.id);
    return true;
  });
  if (res.cursor) {
    cursor.beforeEpochSec = res.cursor.beforeEpochSec;
  } else {
    cursor.beforeEpochSec -= 6 * 86_400;
  }
  cursor.fetchedTotal += fresh.length;
  cursor.hasMore = fresh.length > 0 && cursor.pageIndex < 8;
  return {
    items: fresh,
    hasMore: cursor.hasMore,
    status: {
      ...res.status,
      count: fresh.length,
      source: `Reddit Video Load More (trang ${cursor.pageIndex})`,
    },
  };
}

function decodeXmlEntities(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

export async function scanGoogleTrends(opts: {
  region?: string;
  limit?: number;
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const region = (opts.region || 'US').toUpperCase();
  const geo = region === 'ALL' || region === 'GLOBAL' || region === 'CN' || region === 'TIER1' || region === 'ASIA' ? 'US' : region;
  const limit = Math.min(25, Math.max(6, opts.limit ?? 15));

  try {
    const resp = await fetch(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`, {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) throw new Error(`Google Trends HTTP ${resp.status}`);
    const xml = await resp.text();
    const blocks = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, limit);
    const items: RawTrendItem[] = blocks.map((m, idx) => {
      const body = m[1];
      const title = decodeXmlEntities((/<title>([\s\S]*?)<\/title>/.exec(body) ?? [])[1] ?? `Trend #${idx + 1}`);
      const trafficRaw = decodeXmlEntities((/<ht:approx_traffic>([\s\S]*?)<\/ht:approx_traffic>/.exec(body) ?? [])[1] ?? '20,000+');
      const trafficNum = Number(trafficRaw.replace(/[^\d]/g, '')) || 20_000;
      const pubDate = decodeXmlEntities((/<pubDate>([\s\S]*?)<\/pubDate>/.exec(body) ?? [])[1] ?? '');
      const pic = decodeXmlEntities((/<ht:picture>([\s\S]*?)<\/ht:picture>/.exec(body) ?? [])[1] ?? '');
      const newsTitle = decodeXmlEntities((/<ht:news_item_title>([\s\S]*?)<\/ht:news_item_title>/.exec(body) ?? [])[1] ?? '');
      const newsUrl = decodeXmlEntities((/<ht:news_item_url>([\s\S]*?)<\/ht:news_item_url>/.exec(body) ?? [])[1] ?? '');
      const rawLink = decodeXmlEntities((/<link>([\s\S]*?)<\/link>/.exec(body) ?? [])[1] ?? '');
      const exploreFallback = `https://trends.google.com/trends/explore?q=${encodeURIComponent(title)}&geo=${encodeURIComponent(geo)}`;
      const link =
        newsUrl && newsUrl.startsWith('http')
          ? newsUrl
          : rawLink && rawLink.startsWith('http') && !/\/trending\/rss/i.test(rawLink)
            ? rawLink
            : exploreFallback;
      const publishedAt = pubDate && Number.isFinite(Date.parse(pubDate)) ? new Date(pubDate).toISOString() : new Date().toISOString();

      return {
        id: `gt_${geo}_${idx}_${Buffer.from(title).toString('hex').slice(0, 8)}`,
        platform: 'google_trends',
        tier: 'extended',
        title,
        description: newsTitle || `Google Search Spike (${trafficRaw})`,
        url: link,
        thumbnail: pic,
        author: `Google Trends (${geo})`,
        publishedAt,
        durationSec: 45,
        category: 'Topic Radar',
        region: geo,
        hashtags: ['trending', geo.toLowerCase()],
        isTopicRadarOnly: true,
        views: trafficNum,
        likes: Math.round(trafficNum * 0.05),
        comments: Math.round(trafficNum * 0.005),
        shares: Math.round(trafficNum * 0.012),
      };
    });

    return {
      items,
      status: { platform: 'google_trends', ok: items.length > 0, count: items.length, source: `Google Trends RSS (${geo})`, durationMs: Date.now() - start },
    };
  } catch (err) {
    return {
      items: [],
      status: { platform: 'google_trends', ok: false, count: 0, source: 'Google Trends RSS', error: (err as Error).message, durationMs: Date.now() - start },
    };
  }
}

export async function scanWeiboTrends(opts: { limit?: number }): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const limit = Math.min(20, Math.max(6, opts.limit ?? 12));
  try {
    const resp = await fetch('https://weibo.com/ajax/side/hotSearch', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Referer: 'https://weibo.com/',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`Weibo HTTP ${resp.status}`);
    const json = (await resp.json()) as {
      data?: { realtime?: Array<{ word?: string; note?: string; num?: number; category?: string }> };
    };
    const list = json.data?.realtime ?? [];
    const items: RawTrendItem[] = list.slice(0, limit).map((w, idx) => {
      const title = w.note || w.word || `Weibo Hot #${idx + 1}`;
      const num = Number(w.num ?? 300_000) || 300_000;
      return {
        id: `wb_${idx}_${Buffer.from(title).toString('hex').slice(0, 8)}`,
        platform: 'weibo',
        tier: 'extended',
        title,
        url: `https://s.weibo.com/weibo?q=${encodeURIComponent(`#${title}#`)}`,
        thumbnail: '',
        author: 'Weibo 热搜',
        publishedAt: new Date(Date.now() - Math.min(idx + 1, 12) * 3600_000).toISOString(),
        durationSec: 45,
        category: w.category || 'Weibo Hot',
        region: 'CN',
        hashtags: ['weibo'],
        isTopicRadarOnly: true,
        views: num,
        likes: Math.round(num * 0.04),
        comments: Math.round(num * 0.005),
        shares: Math.round(num * 0.01),
      };
    });
    return {
      items,
      status: { platform: 'weibo', ok: items.length > 0, count: items.length, source: 'Weibo HotSearch', durationMs: Date.now() - start },
    };
  } catch (err) {
    return {
      items: [],
      status: { platform: 'weibo', ok: false, count: 0, source: 'Weibo HotSearch', error: (err as Error).message, durationMs: Date.now() - start },
    };
  }
}

export async function scanZhihuTrends(opts: { limit?: number }): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const limit = Math.min(20, Math.max(6, opts.limit ?? 12));
  try {
    const resp = await fetch(`https://api.zhihu.com/topstory/hot-list?limit=${limit}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`Zhihu HTTP ${resp.status}`);
    const json = (await resp.json()) as {
      data?: Array<{
        detail_text?: string;
        target?: { id?: number; title?: string; excerpt?: string; answer_count?: number; created?: number };
        children?: Array<{ thumbnail?: string }>;
      }>;
    };
    const items: RawTrendItem[] = [];
    for (const row of (json.data ?? []).slice(0, limit)) {
      const t = row.target;
      if (!t?.title) continue;
      const heatDigits = Number(String(row.detail_text ?? '').replace(/[^\d]/g, '')) || 100;
      const approxViews = heatDigits * 10_000;
      items.push({
        id: `zh_${t.id ?? items.length}`,
        platform: 'zhihu',
        tier: 'extended',
        title: t.title,
        description: (t.excerpt ?? '').slice(0, 240),
        url: t.id ? `https://www.zhihu.com/question/${t.id}` : 'https://www.zhihu.com/hot',
        thumbnail: row.children?.[0]?.thumbnail ?? '',
        author: 'Zhihu 热榜',
        publishedAt: t.created ? new Date(t.created * 1000).toISOString() : new Date().toISOString(),
        durationSec: 60,
        category: 'Zhihu Q&A',
        region: 'CN',
        hashtags: ['zhihu', 'explained'],
        isTopicRadarOnly: true,
        views: approxViews,
        likes: Math.round(approxViews * 0.03),
        comments: Number(t.answer_count ?? 120) || 120,
        shares: Math.round(approxViews * 0.008),
      });
    }
    return {
      items,
      status: { platform: 'zhihu', ok: items.length > 0, count: items.length, source: 'Zhihu Hot API (0-Key)', durationMs: Date.now() - start },
    };
  } catch (err) {
    return {
      items: [],
      status: { platform: 'zhihu', ok: false, count: 0, source: 'Zhihu Hot List', error: (err as Error).message, durationMs: Date.now() - start },
    };
  }
}

export async function scanFacebookTrends(opts: {
  query?: string;
  region?: string;
  limit?: number;
  apifyToken?: string;
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const region = (opts.region || 'VN').toUpperCase();
  const limit = Math.min(18, Math.max(6, opts.limit ?? 10));
  const cleanQ = (opts.query ?? '').replace(/[+!]\S+/g, '').trim();

  // Priority 1: Optional Apify Facebook Reels Scraper if user entered Apify Token
  const apifyToken = opts.apifyToken?.trim();
  if (apifyToken) {
    try {
      const resp = await fetch(
        `https://api.apify.com/v2/acts/apify~facebook-reels-scraper/run-sync-get-dataset-items?token=${encodeURIComponent(apifyToken)}&timeout=15`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resultsLimit: limit, startUrls: [{ url: 'https://www.facebook.com/reel/' }] }),
          signal: AbortSignal.timeout(16000),
        }
      );
      if (resp.ok) {
        const arr = (await resp.json()) as Array<Record<string, unknown>>;
        const items: RawTrendItem[] = arr.slice(0, limit).map((v, idx) => {
          const url = String(v.url ?? v.videoUrl ?? 'https://www.facebook.com/reel/');
          const id = String(v.id ?? `apify_${idx}`);
          const views = Number(v.playCount ?? v.views ?? 80_000) || 80_000;
          return {
            id: `fb_${id}`,
            platform: 'facebook',
            tier: 'extended',
            title: String(v.text ?? v.title ?? `Facebook Reel #${idx + 1}`).slice(0, 140),
            url,
            thumbnail: String(v.thumbnailUrl ?? v.thumbnail ?? ''),
            author: String(v.userName ?? v.pageName ?? 'Facebook Creator'),
            publishedAt: v.time ? new Date(String(v.time)).toISOString() : '',
            durationSec: Number(v.duration ?? 35) || 35,
            category: 'Facebook Reels',
            region,
            hashtags: ['facebook', 'reels'],
            views,
            likes: Number(v.likes ?? Math.round(views * 0.04)) || 0,
            comments: Number(v.comments ?? Math.round(views * 0.004)) || 0,
            shares: Number(v.shares ?? Math.round(views * 0.01)) || 0,
          };
        });
        if (items.length > 0) {
          return {
            items,
            status: { platform: 'facebook', ok: true, count: items.length, source: 'Facebook Reels (Apify)', durationMs: Date.now() - start },
          };
        }
      }
    } catch {
      // fall through to 0-Key Viral Facebook Radar
    }
  }

  // Priority 2: 0-Key Viral Facebook / Reels Radar via Google News RSS (Meta blocks anonymous FB login)
  try {
    const isVn = region === 'VN' || region === 'ALL';
    const q = cleanQ
      ? `${cleanQ} facebook OR reels when:7d`
      : isVn
        ? '(facebook OR reels OR "gây sốt mạng xã hội" OR "viral facebook") when:7d'
        : '("facebook reels" OR "viral on facebook" OR "facebook video") when:7d';
    const hl = isVn ? 'vi' : 'en-US';
    const gl = isVn ? 'VN' : 'US';
    const ceid = isVn ? 'VN:vi' : 'US:en';
    const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=${hl}&gl=${gl}&ceid=${ceid}`;
    const resp = await fetch(rssUrl, { headers: { 'User-Agent': BROWSER_UA }, signal: AbortSignal.timeout(8000) });
    if (!resp.ok) throw new Error(`Facebook Radar HTTP ${resp.status}`);
    const xml = await resp.text();
    const blocks = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, limit);
    const items: RawTrendItem[] = blocks.map((m, idx) => {
      const b = m[1];
      const title = decodeXmlEntities((/<title>([\s\S]*?)<\/title>/.exec(b) ?? [])[1] ?? `Facebook Trend #${idx + 1}`);
      const link = decodeXmlEntities((/<link>([\s\S]*?)<\/link>/.exec(b) ?? [])[1] ?? 'https://www.facebook.com/watch');
      const pubDate = decodeXmlEntities((/<pubDate>([\s\S]*?)<\/pubDate>/.exec(b) ?? [])[1] ?? '');
      const source = decodeXmlEntities((/<source[^>]*>([\s\S]*?)<\/source>/.exec(b) ?? [])[1] ?? 'Facebook Viral Radar');
      const publishedAt = pubDate && Number.isFinite(Date.parse(pubDate)) ? new Date(pubDate).toISOString() : '';
      const approxViews = Math.max(30_000, (limit - idx) * 24_000);
      return {
        id: `fb_rad_${idx}_${Buffer.from(title).toString('hex').slice(0, 8)}`,
        platform: 'facebook',
        tier: 'extended',
        title,
        description: `Chủ đề/clip đang viral trên Facebook (${source}) · Có thể dán link FB Reel trực tiếp vào ô Kiểm tra link (yt-dlp).`,
        url: link,
        thumbnail: '',
        author: source,
        publishedAt,
        durationSec: 45,
        category: 'Facebook / Reels Radar',
        region: gl,
        hashtags: ['facebook', 'reels'],
        isTopicRadarOnly: true,
        views: approxViews,
        likes: Math.round(approxViews * 0.045),
        comments: Math.round(approxViews * 0.006),
        shares: Math.round(approxViews * 0.015),
      };
    });
    return {
      items,
      status: {
        platform: 'facebook',
        ok: items.length > 0,
        count: items.length,
        source: 'Facebook Viral Radar (0-Key · Apify tùy chọn)',
        durationMs: Date.now() - start,
      },
    };
  } catch (err) {
    return {
      items: [],
      status: {
        platform: 'facebook',
        ok: false,
        count: 0,
        source: 'Facebook / Reels',
        error: `${(err as Error).message} — có thể điền Apify Token trong Cài đặt nguồn hoặc dán link facebook.com/reel trực tiếp`,
        durationMs: Date.now() - start,
      },
    };
  }
}

export async function scanHackerNewsTrends(opts: { limit?: number }): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const limit = Math.min(20, Math.max(6, opts.limit ?? 12));
  try {
    const idsResp = await fetch('https://hacker-news.firebaseio.com/v0/topstories.json', { signal: AbortSignal.timeout(7000) });
    if (!idsResp.ok) throw new Error(`HN HTTP ${idsResp.status}`);
    const ids = ((await idsResp.json()) as number[]).slice(0, limit);
    const stories = await Promise.all(
      ids.map(async (id) => {
        try {
          const r = await fetch(`https://hacker-news.firebaseio.com/v0/item/${id}.json`, { signal: AbortSignal.timeout(5000) });
          return r.ok ? ((await r.json()) as Record<string, unknown>) : null;
        } catch {
          return null;
        }
      })
    );
    const items: RawTrendItem[] = [];
    for (const s of stories) {
      if (!s || !s.title) continue;
      const score = Number(s.score ?? 50) || 50;
      const comments = Number(s.descendants ?? 10) || 10;
      const approxViews = Math.max(score * 320, comments * 450, 20_000);
      const created = Number(s.time ?? 0);
      items.push({
        id: `hn_${s.id}`,
        platform: 'hackernews',
        tier: 'extended',
        title: String(s.title),
        description: `Hacker News Top Story (${score} points · ${comments} comments)`,
        url: String(s.url ?? `https://news.ycombinator.com/item?id=${s.id}`),
        thumbnail: '',
        author: `HN · ${String(s.by ?? 'user')}`,
        publishedAt: created > 0 ? new Date(created * 1000).toISOString() : '',
        durationSec: 60,
        category: 'Tech & Science',
        region: 'GLOBAL',
        hashtags: ['tech', 'science', 'explained'],
        isTopicRadarOnly: true,
        views: approxViews,
        likes: score,
        comments,
        shares: Math.round(score * 0.2),
      });
    }
    return {
      items,
      status: { platform: 'hackernews', ok: items.length > 0, count: items.length, source: 'Hacker News Official API (0-Key)', durationMs: Date.now() - start },
    };
  } catch (err) {
    return {
      items: [],
      status: { platform: 'hackernews', ok: false, count: 0, source: 'Hacker News', error: (err as Error).message, durationMs: Date.now() - start },
    };
  }
}

export async function scanToutiaoTrends(opts: { limit?: number }): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const limit = Math.min(20, Math.max(6, opts.limit ?? 12));
  try {
    const resp = await fetch('https://www.toutiao.com/hot-event/hot-board/?origin=toutiao_pc', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`Toutiao HTTP ${resp.status}`);
    const json = (await resp.json()) as { data?: Array<Record<string, unknown>> };
    const items: RawTrendItem[] = (json.data ?? []).slice(0, limit).map((row, idx) => {
      const title = String(row.Title ?? `Toutiao Hot #${idx + 1}`);
      const hotVal = Number(row.HotValue ?? 500_000) || 500_000;
      const imgObj = row.Image as { url?: string } | undefined;
      return {
        id: `tt_cn_${String(row.ClusterId ?? idx)}`,
        platform: 'toutiao',
        tier: 'extended',
        title,
        url: String(row.Url ?? `https://www.toutiao.com/search/?keyword=${encodeURIComponent(title)}`),
        thumbnail: imgObj?.url ?? '',
        author: 'Toutiao 今日头条',
        publishedAt: new Date(Date.now() - Math.min(idx + 1, 14) * 3600_000).toISOString(),
        durationSec: 60,
        category: String(row.LabelDesc ?? 'Toutiao Hot'),
        region: 'CN',
        hashtags: ['toutiao'],
        isTopicRadarOnly: true,
        views: hotVal,
        likes: Math.round(hotVal * 0.03),
        comments: Math.round(hotVal * 0.004),
        shares: Math.round(hotVal * 0.008),
      };
    });
    return {
      items,
      status: { platform: 'toutiao', ok: items.length > 0, count: items.length, source: 'Toutiao Hotboard (0-Key)', durationMs: Date.now() - start },
    };
  } catch (err) {
    return {
      items: [],
      status: { platform: 'toutiao', ok: false, count: 0, source: 'Toutiao', error: (err as Error).message, durationMs: Date.now() - start },
    };
  }
}

export async function scanBaiduTrends(opts: { limit?: number }): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const limit = Math.min(20, Math.max(6, opts.limit ?? 12));
  try {
    const resp = await fetch('https://top.baidu.com/api/board?platform=wise&tab=realtime', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`Baidu HTTP ${resp.status}`);
    const json = (await resp.json()) as {
      data?: { cards?: Array<{ content?: Array<{ content?: Array<Record<string, unknown>> }> }> };
    };
    const list = json.data?.cards?.[0]?.content?.[0]?.content ?? [];
    const items: RawTrendItem[] = list.slice(0, limit).map((row, idx) => {
      const title = String(row.word ?? row.query ?? `Baidu Hot #${idx + 1}`);
      const hotScore = Number(row.hotScore ?? 400_000) || 400_000;
      return {
        id: `bd_${idx}_${Buffer.from(title).toString('hex').slice(0, 8)}`,
        platform: 'baidu',
        tier: 'extended',
        title,
        description: String(row.desc ?? '').slice(0, 220),
        url: String(row.appUrl ?? row.url ?? `https://www.baidu.com/s?wd=${encodeURIComponent(title)}`),
        thumbnail: String(row.img ?? ''),
        author: 'Baidu 热搜',
        publishedAt: new Date(Date.now() - Math.min(idx + 1, 14) * 3600_000).toISOString(),
        durationSec: 60,
        category: 'Baidu Hot',
        region: 'CN',
        hashtags: ['baidu'],
        isTopicRadarOnly: true,
        views: hotScore,
        likes: Math.round(hotScore * 0.03),
        comments: Math.round(hotScore * 0.004),
        shares: Math.round(hotScore * 0.008),
      };
    });
    return {
      items,
      status: { platform: 'baidu', ok: items.length > 0, count: items.length, source: 'Baidu Hot Search (0-Key)', durationMs: Date.now() - start },
    };
  } catch (err) {
    return {
      items: [],
      status: { platform: 'baidu', ok: false, count: 0, source: 'Baidu', error: (err as Error).message, durationMs: Date.now() - start },
    };
  }
}

export async function scanV2exTrends(opts: { limit?: number }): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const limit = Math.min(20, Math.max(6, opts.limit ?? 12));
  try {
    const resp = await fetch('https://www.v2ex.com/api/topics/hot.json', {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (!resp.ok) throw new Error(`V2EX HTTP ${resp.status}`);
    const list = (await resp.json()) as Array<Record<string, unknown>>;
    const items: RawTrendItem[] = list.slice(0, limit).map((row) => {
      const replies = Number(row.replies ?? 20) || 20;
      const approxViews = Math.max(replies * 650, 15_000);
      const created = Number(row.created ?? 0);
      const node = (row.node as { title?: string } | undefined) ?? {};
      return {
        id: `v2ex_${row.id}`,
        platform: 'v2ex',
        tier: 'extended',
        title: String(row.title ?? 'V2EX Topic'),
        description: String(row.content ?? '').slice(0, 220),
        url: String(row.url ?? `https://www.v2ex.com/t/${row.id}`),
        thumbnail: '',
        author: `V2EX · ${node.title ?? 'Hot'}`,
        publishedAt: created > 0 ? new Date(created * 1000).toISOString() : '',
        durationSec: 60,
        category: node.title ?? 'Tech',
        region: 'CN',
        hashtags: ['tech', 'v2ex'],
        isTopicRadarOnly: true,
        views: approxViews,
        likes: Math.round(replies * 2),
        comments: replies,
        shares: Math.round(replies * 0.4),
      };
    });
    return {
      items,
      status: { platform: 'v2ex', ok: items.length > 0, count: items.length, source: 'V2EX Hot API (0-Key)', durationMs: Date.now() - start },
    };
  } catch (err) {
    return {
      items: [],
      status: { platform: 'v2ex', ok: false, count: 0, source: 'V2EX', error: (err as Error).message, durationMs: Date.now() - start },
    };
  }
}
