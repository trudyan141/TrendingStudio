import type { ProviderStatus, RawTrendItem } from '../types.js';

interface DouyinHotWord {
  word?: string;
  hot_value?: number;
  label?: number;
  event_time?: number;
  word_cover?: { url_list?: string[] };
  sentence_id?: string;
}

export async function scanDouyinTrends(opts: {
  limit?: number;
  douyinApiBaseUrl?: string;
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const limit = Math.min(25, Math.max(8, opts.limit ?? 15));

  // Optional self-hosted Evil0ctal/Douyin_TikTok_Download_API connector
  if (opts.douyinApiBaseUrl) {
    try {
      const base = opts.douyinApiBaseUrl.replace(/\/+$/, '');
      const resp = await fetch(`${base}/api/douyin/web/fetch_hot_search_result`, { signal: AbortSignal.timeout(7000) });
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
              source: 'Douyin_TikTok_Download_API (Docker)',
              durationMs: Date.now() - start,
            },
          };
        }
      }
    } catch {
      // fall through to public hotboard
    }
  }

  // Public Douyin Hot Search JSON (DailyHotApi / TrendRadar pattern, 0-Docker)
  try {
    const resp = await fetch(
      'https://www.iesdouyin.com/web/api/v2/hotsearch/billboard/word/',
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
          Referer: 'https://www.douyin.com/',
        },
        signal: AbortSignal.timeout(7500),
      }
    );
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
          author: 'Douyin 热搜榜',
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
            source: 'Douyin Hotboard API',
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
        error: `${(err as Error).message} — có thể bật Docker Douyin_TikTok_Download_API hoặc dán link Douyin trực tiếp`,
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
      source: 'Douyin Hotboard',
      error: 'Douyin chặn tạm thời — hãy cấu hình Docker Douyin_TikTok_Download_API hoặc dán link video Douyin trực tiếp',
      durationMs: Date.now() - start,
    },
  };
}
