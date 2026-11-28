import type { ProviderStatus, RawTrendItem } from '../types.js';

const BROWSER_UA = 'TrendingStudio/0.2 (TrendRadar; +https://github.com/trudyan141/TrendingStudio)';

export async function scanRedditTrends(opts: {
  query?: string;
  limit?: number;
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const limit = Math.min(20, Math.max(6, opts.limit ?? 12));
  const cleanQ = (opts.query ?? '').replace(/[+!]\S+/g, '').trim();
  const jsonUrl = cleanQ
    ? `https://www.reddit.com/search.json?q=${encodeURIComponent(cleanQ)}&sort=hot&t=week&limit=${limit}`
    : `https://www.reddit.com/r/Damnthatsinteresting+todayilearned+explainlikeimfive+nextfuckinglevel/hot.json?limit=${limit}`;

  try {
    const resp = await fetch(jsonUrl, {
      headers: { 'User-Agent': BROWSER_UA, Accept: 'application/json' },
      signal: AbortSignal.timeout(7000),
    });
    if (resp.ok) {
      const json = (await resp.json()) as {
        data?: { children?: Array<{ data?: Record<string, unknown> }> };
      };
      const items: RawTrendItem[] = [];
      for (const ch of json.data?.children ?? []) {
        const p = ch.data;
        if (!p || !p.title || p.stickied) continue;
        const id = String(p.id ?? '');
        const ups = Number(p.ups ?? p.score ?? 0) || 0;
        const numComments = Number(p.num_comments ?? 0) || 0;
        const isVideo = Boolean(p.is_video) || String(p.domain ?? '').includes('youtu') || String(p.domain ?? '').includes('v.redd.it');
        const createdUtc = Number(p.created_utc ?? 0);
        const previewImgs = (p.preview as { images?: Array<{ source?: { url?: string } }> } | undefined)?.images;
        const thumbRaw = previewImgs?.[0]?.source?.url ?? String(p.thumbnail ?? '');
        const thumb = thumbRaw.startsWith('http') ? thumbRaw.replace(/&amp;/g, '&') : '';
        const mediaDur = Number((p.media as { reddit_video?: { duration?: number } } | undefined)?.reddit_video?.duration ?? 45) || 45;
        const approxViews = Math.max(ups * 38, numComments * 220, 5_000);

        items.push({
          id: `rd_${id}`,
          platform: 'reddit',
          tier: 'extended',
          title: String(p.title),
          description: String(p.selftext ?? '').slice(0, 220),
          url: isVideo && String(p.url_overridden_by_dest ?? '').includes('youtu')
            ? String(p.url_overridden_by_dest)
            : `https://www.reddit.com${String(p.permalink ?? '')}`,
          thumbnail: thumb,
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
      if (items.length > 0) {
        return {
          items: items.slice(0, limit),
          status: { platform: 'reddit', ok: true, count: items.slice(0, limit).length, source: 'Reddit JSON', durationMs: Date.now() - start },
        };
      }
    }
  } catch {
    // fall through to RSS
  }

  // Fallback to Reddit Atom RSS (bypasses JSON 403 rate limits)
  try {
    const rssUrl = cleanQ
      ? `https://www.reddit.com/search.rss?q=${encodeURIComponent(cleanQ)}&sort=hot&t=week`
      : 'https://www.reddit.com/r/Damnthatsinteresting/hot.rss?limit=15';
    const rResp = await fetch(rssUrl, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; FeedReader/1.0)' },
      signal: AbortSignal.timeout(7000),
    });
    if (!rResp.ok) throw new Error(`Reddit RSS HTTP ${rResp.status}`);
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
      status: { platform: 'reddit', ok: false, count: 0, source: 'Reddit JSON/RSS', error: (err as Error).message, durationMs: Date.now() - start },
    };
  }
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
  const region = (opts.region || 'VN').toUpperCase();
  const geo = region === 'ALL' || region === 'GLOBAL' || region === 'CN' ? 'VN' : region;
  const limit = Math.min(20, Math.max(6, opts.limit ?? 12));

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
      const link = decodeXmlEntities((/<link>([\s\S]*?)<\/link>/.exec(body) ?? [])[1] ?? `https://trends.google.com/trending?geo=${geo}`);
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
    const resp = await fetch('https://www.zhihu.com/api/v3/feed/topstory/hot-lists/total?limit=20&desktop=true', {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Referer: 'https://www.zhihu.com/hot',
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
      status: { platform: 'zhihu', ok: items.length > 0, count: items.length, source: 'Zhihu Hot List', durationMs: Date.now() - start },
    };
  } catch (err) {
    return {
      items: [],
      status: { platform: 'zhihu', ok: false, count: 0, source: 'Zhihu Hot List', error: (err as Error).message, durationMs: Date.now() - start },
    };
  }
}
