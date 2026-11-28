import type { ProviderStatus, RawTrendItem } from '../types.js';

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
  pic?: string;
  duration?: number;
  pubdate?: number;
  tname?: string;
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

function mapBiliVideo(v: BiliItem): RawTrendItem | null {
  const bvid = v.bvid || (v.aid ? `av${v.aid}` : '');
  if (!bvid || !v.title) return null;
  const stat = v.stat ?? {};
  const views = Number(stat.view ?? 0) || 0;
  const pic = String(v.pic ?? '').replace(/^http:\/\//, 'https://');
  return {
    id: `bili_${bvid}`,
    platform: 'bilibili',
    tier: 'priority',
    title: v.title,
    description: (v.desc ?? '').slice(0, 240),
    url: `https://www.bilibili.com/video/${bvid}`,
    thumbnail: pic,
    author: v.owner?.name ?? 'Bilibili UP',
    authorUrl: v.owner?.mid ? `https://space.bilibili.com/${v.owner.mid}` : undefined,
    publishedAt: v.pubdate ? new Date(v.pubdate * 1000).toISOString() : new Date().toISOString(),
    durationSec: Number(v.duration ?? 60) || 60,
    category: v.tname || 'Bilibili',
    region: 'CN',
    hashtags: v.tname ? [v.tname.toLowerCase()] : [],
    views,
    likes: Number(stat.like ?? 0) || 0,
    comments: Number(stat.reply ?? 0) || 0,
    shares: Number(stat.share ?? 0) || 0,
    coins: Number(stat.coin ?? 0) || 0,
  };
}

export async function scanBilibiliTrends(opts: { limit?: number }): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const limit = Math.min(25, Math.max(8, opts.limit ?? 16));
  const endpoints = [
    `https://api.bilibili.com/x/web-interface/popular?ps=${limit}&pn=1`,
    'https://api.bilibili.com/x/web-interface/ranking/v2?rid=0&type=all',
  ];

  for (const url of endpoints) {
    try {
      const resp = await fetch(url, { headers: BILI_HEADERS, signal: AbortSignal.timeout(8000) });
      if (!resp.ok) continue;
      const json = (await resp.json()) as { code?: number; data?: { list?: BiliItem[] } };
      if (json.code !== 0 || !Array.isArray(json.data?.list)) continue;
      const items = json.data.list
        .slice(0, limit)
        .map(mapBiliVideo)
        .filter((x): x is RawTrendItem => x !== null);
      if (items.length > 0) {
        return {
          items,
          status: {
            platform: 'bilibili',
            ok: true,
            count: items.length,
            source: url.includes('popular') ? 'Bilibili Popular API' : 'Bilibili Ranking v2',
            durationMs: Date.now() - start,
          },
        };
      }
    } catch {
      // try next endpoint
    }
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
