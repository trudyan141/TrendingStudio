import type { PlatformId, ProviderMeta, ProviderStatus, RawTrendItem, TrendSettings } from '../types.js';
import { scanBilibiliTrends } from './bilibili.js';
import { scanDouyinTrends } from './douyin.js';
import { scanGoogleTrends, scanRedditTrends, scanWeiboTrends, scanZhihuTrends } from './extended.js';
import { scanTikTokTrends } from './tiktok.js';
import { scanYouTubeTrends } from './youtube.js';

export const PROVIDER_CATALOG: ProviderMeta[] = [
  // Priority Tier 1
  {
    id: 'youtube',
    name: 'YouTube Shorts',
    nameEn: 'YouTube Shorts',
    tier: 'priority',
    kind: 'video',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: true,
    regions: ['VN', 'US', 'GLOBAL'],
    note: 'Innertube 0-Key + Outlier kênh + yt-dlp fallback',
  },
  {
    id: 'bilibili',
    name: 'Bilibili',
    nameEn: 'Bilibili',
    tier: 'priority',
    kind: 'video',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['CN'],
    note: 'Popular & Ranking API (views, coins, shares)',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    nameEn: 'TikTok',
    tier: 'priority',
    kind: 'video',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['VN', 'US'],
    note: 'TikWM Feed 0-Key + Docker/Apify tùy chọn + Dán link yt-dlp',
  },
  {
    id: 'douyin',
    name: 'Douyin',
    nameEn: 'Douyin',
    tier: 'priority',
    kind: 'video',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['CN'],
    note: 'Hotboard API + Optional Docker Douyin_TikTok_Download_API',
  },
  // Extended Tier 2 (from researched GitHub ecosystem)
  {
    id: 'reddit',
    name: 'Reddit Viral',
    nameEn: 'Reddit Viral',
    tier: 'extended',
    kind: 'video',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: true,
    regions: ['GLOBAL', 'US'],
    note: 'Arctic Shift 0-Key + Reddit OAuth miễn phí tùy chọn',
  },
  {
    id: 'google_trends',
    name: 'Google Trends',
    nameEn: 'Google Trends',
    tier: 'extended',
    kind: 'topic_radar',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['VN', 'US'],
    note: 'Radar chủ đề tìm kiếm bùng nổ theo giờ (Topic-to-Video)',
  },
  {
    id: 'weibo',
    name: 'Weibo Hot',
    nameEn: 'Weibo Hot',
    tier: 'extended',
    kind: 'topic_radar',
    enabledByDefault: false,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['CN'],
    note: 'Bảng nóng Weibo (DailyHotApi / TrendRadar pattern)',
  },
  {
    id: 'zhihu',
    name: 'Zhihu Hot',
    nameEn: 'Zhihu Hot',
    tier: 'extended',
    kind: 'topic_radar',
    enabledByDefault: false,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['CN'],
    note: 'Zhihu Hot List API 0-Key — nguồn kịch bản giải thích cực mạnh',
  },
  {
    id: 'instagram',
    name: 'Instagram Reels',
    nameEn: 'Instagram Reels',
    tier: 'extended',
    kind: 'inspector_only',
    enabledByDefault: false,
    requiresDockerOrCookie: true,
    supportsSearch: false,
    regions: ['GLOBAL'],
    note: 'Hỗ trợ bóc tách khi dán link Reels trực tiếp (yt-dlp)',
  },
  {
    id: 'facebook',
    name: 'Facebook Reels',
    nameEn: 'Facebook Reels',
    tier: 'extended',
    kind: 'inspector_only',
    enabledByDefault: false,
    requiresDockerOrCookie: true,
    supportsSearch: false,
    regions: ['VN', 'GLOBAL'],
    note: 'Hỗ trợ bóc tách khi dán link Reel/Video công khai (yt-dlp)',
  },
  {
    id: 'x',
    name: 'X / Twitter Video',
    nameEn: 'X / Twitter Video',
    tier: 'extended',
    kind: 'inspector_only',
    enabledByDefault: false,
    requiresDockerOrCookie: true,
    supportsSearch: false,
    regions: ['GLOBAL'],
    note: 'Hỗ trợ bóc tách khi dán link video X/Twitter trực tiếp (yt-dlp)',
  },
];

export async function runProviderScan(
  platforms: PlatformId[],
  opts: {
    query?: string;
    region?: string;
    limitPerPlatform?: number;
    settings?: TrendSettings;
    onProgress?: (pct: number, message: string) => void;
  }
): Promise<{ rawItems: RawTrendItem[]; statuses: ProviderStatus[] }> {
  const chosen = platforms.length > 0
    ? platforms
    : PROVIDER_CATALOG.filter((p) => p.enabledByDefault && p.kind !== 'inspector_only').map((p) => p.id);

  const limit = opts.limitPerPlatform ?? 14;
  let completedCount = 0;
  opts.onProgress?.(5, `Đang quét 0/${chosen.length} nền tảng…`);

  const runOne = async (platform: PlatformId): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> => {
    switch (platform) {
      case 'youtube':
        return scanYouTubeTrends({
          query: opts.query,
          region: opts.region,
          limit,
          apiKey: opts.settings?.youtubeApiKey || process.env.YOUTUBE_API_KEY,
        });
      case 'bilibili':
        return scanBilibiliTrends({ limit });
      case 'tiktok':
        return scanTikTokTrends({
          region: opts.region,
          limit,
          douyinApiBaseUrl: opts.settings?.douyinApiBaseUrl || process.env.DOUYIN_API_BASE_URL,
          apifyToken: opts.settings?.apifyToken || process.env.APIFY_TOKEN,
        });
      case 'douyin':
        return scanDouyinTrends({
          limit,
          douyinApiBaseUrl: opts.settings?.douyinApiBaseUrl || process.env.DOUYIN_API_BASE_URL,
        });
      case 'reddit':
        return scanRedditTrends({
          query: opts.query,
          limit,
          redditClientId: opts.settings?.redditClientId || process.env.REDDIT_CLIENT_ID,
          redditClientSecret: opts.settings?.redditClientSecret || process.env.REDDIT_CLIENT_SECRET,
        });
      case 'google_trends':
        return scanGoogleTrends({ region: opts.region, limit });
      case 'weibo':
        return scanWeiboTrends({ limit });
      case 'zhihu':
        return scanZhihuTrends({ limit });
      default:
        return {
          items: [],
          status: {
            platform,
            ok: true,
            count: 0,
            source: 'URL Inspector Only',
            error: 'Nền tảng này hỗ trợ qua ô Dán link video trực tiếp (yt-dlp)',
            durationMs: 0,
          },
        };
    }
  };

  const tasks = chosen.map(async (platform): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> => {
    try {
      return await runOne(platform);
    } finally {
      completedCount += 1;
      const pct = Math.min(95, Math.round((completedCount / Math.max(1, chosen.length)) * 90) + 5);
      opts.onProgress?.(pct, `Đã quét ${completedCount}/${chosen.length} nền tảng (${platform})…`);
    }
  });

  const settled = await Promise.allSettled(tasks);
  const rawItems: RawTrendItem[] = [];
  const statuses: ProviderStatus[] = [];

  for (let i = 0; i < settled.length; i++) {
    const res = settled[i];
    if (res.status === 'fulfilled') {
      rawItems.push(...res.value.items);
      statuses.push(res.value.status);
    } else {
      statuses.push({
        platform: chosen[i],
        ok: false,
        count: 0,
        source: 'error',
        error: String(res.reason),
        durationMs: 0,
      });
    }
  }

  return { rawItems, statuses };
}
