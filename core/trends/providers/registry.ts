import { getNicheById } from '../niches.js';
import { resolvePlatformRegions } from '../regions.js';
import type {
  ContentKindFilter,
  PlatformId,
  ProviderCursorInfo,
  ProviderMeta,
  ProviderStatus,
  RawTrendItem,
  TrendSettings,
} from '../types.js';
import {
  loadMoreBilibiliTrends,
  scanBilibiliTrends,
  type BilibiliPaginationCursor,
} from './bilibili.js';
import {
  loadMoreDouyinTrends,
  scanDouyinTrends,
  type DouyinPaginationCursor,
} from './douyin.js';
import {
  loadMoreRedditTrends,
  scanBaiduTrends,
  scanFacebookTrends,
  scanGoogleTrends,
  scanHackerNewsTrends,
  scanRedditTrends,
  scanToutiaoTrends,
  scanV2exTrends,
  scanWeiboTrends,
  scanZhihuTrends,
  type RedditPaginationCursor,
} from './extended.js';
import {
  loadMoreTikTokTrends,
  scanTikTokTrends,
  type TikTokPaginationCursor,
} from './tiktok.js';
import {
  hasMoreYouTube,
  loadMoreYouTubeTrends,
  scanYouTubeTrends,
  type YouTubePaginationCursor,
} from './youtube.js';

export const PROVIDER_CATALOG: ProviderMeta[] = [
  // Priority Video Sources (Video-First default!)
  {
    id: 'youtube',
    name: 'YouTube Shorts',
    nameEn: 'YouTube Shorts',
    tier: 'priority',
    kind: 'video',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: true,
    regions: ['ALL', 'TIER1', 'ASIA', 'US', 'VN', 'GB', 'CA', 'AU', 'JP', 'KR', 'DE', 'FR', 'BR', 'IN', 'TH', 'ID', 'TW'],
    note: 'Clip ngắn ≤3 phút (Native Shorts + under_three_mins · Đa quốc gia · Load More vô hạn · 0-Key)',
  },
  {
    id: 'youtube_long',
    name: 'YouTube Dài',
    nameEn: 'YouTube Long',
    tier: 'priority',
    kind: 'video',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: true,
    regions: ['ALL', 'TIER1', 'ASIA', 'US', 'VN', 'GB', 'CA', 'AU', 'JP', 'KR', 'DE', 'FR', 'BR', 'IN', 'TH', 'ID', 'TW'],
    note: 'Tất cả thể loại video dài >3 phút đang trending hoặc theo ngách (Đa quốc gia · Load More · 0-Key)',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    nameEn: 'TikTok',
    tier: 'priority',
    kind: 'video',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: true,
    regions: ['ALL', 'TIER1', 'ASIA', 'US', 'VN', 'GB', 'CA', 'AU', 'JP', 'KR', 'DE', 'FR', 'BR', 'TH', 'ID', 'TW'],
    note: 'TikWM Feed & Search theo vùng/ngách (0-Key · Load More cursor) + Docker API tuỳ chọn',
  },
  {
    id: 'bilibili',
    name: 'Bilibili',
    nameEn: 'Bilibili',
    tier: 'priority',
    kind: 'video',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: true,
    regions: ['CN'],
    note: 'Popular (pn=1..N) + Ranking theo ngách (rid) + Tìm kiếm video (0-Key)',
  },
  {
    id: 'reddit',
    name: 'Reddit Video',
    nameEn: 'Reddit Video',
    tier: 'priority',
    kind: 'video',
    enabledByDefault: true,
    requiresDockerOrCookie: false,
    supportsSearch: true,
    regions: ['GLOBAL', 'US'],
    note: 'Lọc clip video thật trên Reddit (v.redd.it / YouTube · 0-Key Arctic Shift + Load More)',
  },
  {
    id: 'douyin',
    name: 'Douyin',
    nameEn: 'Douyin',
    tier: 'priority',
    kind: 'video',
    enabledByDefault: false,
    requiresDockerOrCookie: true,
    supportsSearch: true,
    regions: ['CN'],
    note: 'Video thật khi bật Docker (docker-compose.trend-api.yml); không có Docker sẽ là bảng từ khóa hot text',
  },
  // Extended Topic / Text Radar (Disabled by default so Video Mode stays clean!)
  {
    id: 'facebook',
    name: 'Facebook / Reels',
    nameEn: 'Facebook / Reels',
    tier: 'extended',
    kind: 'topic_radar',
    enabledByDefault: false,
    requiresDockerOrCookie: false,
    supportsSearch: true,
    regions: ['VN', 'US', 'GLOBAL'],
    note: 'Reels thật khi có Apify Token; không có Apify sẽ là Radar tin viral Google News (Text)',
  },
  {
    id: 'google_trends',
    name: 'Google Trends',
    nameEn: 'Google Trends',
    tier: 'extended',
    kind: 'topic_radar',
    enabledByDefault: false,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['US', 'VN', 'GB', 'JP', 'KR', 'DE', 'FR', 'CA', 'AU', 'BR', 'IN', 'TH', 'ID', 'TW'],
    note: 'Radar chủ đề tìm kiếm bùng nổ theo giờ (Text · Topic-to-Video)',
  },
  {
    id: 'hackernews',
    name: 'Hacker News',
    nameEn: 'Hacker News',
    tier: 'extended',
    kind: 'topic_radar',
    enabledByDefault: false,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['GLOBAL', 'US'],
    note: 'Tin Công nghệ / AI / Khoa học / Startup (Text · 0-Key)',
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
    note: 'Bảng nóng Weibo (Text)',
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
    note: 'Zhihu Hot List (Text — nguồn câu hỏi giải thích)',
  },
  {
    id: 'toutiao',
    name: 'Toutiao 头条',
    nameEn: 'Toutiao Hot',
    tier: 'extended',
    kind: 'topic_radar',
    enabledByDefault: false,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['CN'],
    note: 'Bảng nóng ByteDance Toutiao (Text · 0-Key)',
  },
  {
    id: 'baidu',
    name: 'Baidu 热搜',
    nameEn: 'Baidu Hot',
    tier: 'extended',
    kind: 'topic_radar',
    enabledByDefault: false,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['CN'],
    note: 'Bảng tìm kiếm nóng Baidu (Text · 0-Key)',
  },
  {
    id: 'v2ex',
    name: 'V2EX Tech',
    nameEn: 'V2EX Tech',
    tier: 'extended',
    kind: 'topic_radar',
    enabledByDefault: false,
    requiresDockerOrCookie: false,
    supportsSearch: false,
    regions: ['CN', 'GLOBAL'],
    note: 'Cộng đồng Công nghệ/Dev hot topics (Text · 0-Key)',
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

export interface ProviderCursorBundle {
  youtube?: YouTubePaginationCursor;
  youtube_long?: YouTubePaginationCursor;
  tiktok?: TikTokPaginationCursor;
  bilibili?: BilibiliPaginationCursor;
  douyin?: DouyinPaginationCursor;
  reddit?: RedditPaginationCursor;
}

export function summarizeCursors(cursors: ProviderCursorBundle): ProviderCursorInfo[] {
  const out: ProviderCursorInfo[] = [];
  if (cursors.youtube) {
    out.push({
      platform: 'youtube',
      hasMore: hasMoreYouTube(cursors.youtube),
      pageIndex: cursors.youtube.pageIndex,
      fetchedTotal: cursors.youtube.fetchedTotal,
    });
  }
  if (cursors.youtube_long) {
    out.push({
      platform: 'youtube_long',
      hasMore: hasMoreYouTube(cursors.youtube_long),
      pageIndex: cursors.youtube_long.pageIndex,
      fetchedTotal: cursors.youtube_long.fetchedTotal,
    });
  }
  if (cursors.tiktok) {
    out.push({
      platform: 'tiktok',
      hasMore: cursors.tiktok.hasMore,
      pageIndex: cursors.tiktok.pageIndex,
      fetchedTotal: cursors.tiktok.fetchedTotal,
    });
  }
  if (cursors.bilibili) {
    out.push({
      platform: 'bilibili',
      hasMore: cursors.bilibili.hasMore,
      pageIndex: cursors.bilibili.nextPage - 1,
      fetchedTotal: cursors.bilibili.fetchedTotal,
    });
  }
  if (cursors.douyin) {
    out.push({
      platform: 'douyin',
      hasMore: cursors.douyin.hasMore,
      pageIndex: cursors.douyin.pageIndex,
      fetchedTotal: cursors.douyin.fetchedTotal,
    });
  }
  if (cursors.reddit) {
    out.push({
      platform: 'reddit',
      hasMore: cursors.reddit.hasMore,
      pageIndex: cursors.reddit.pageIndex,
      fetchedTotal: cursors.reddit.fetchedTotal,
    });
  }
  return out;
}

export async function runProviderScan(
  platforms: PlatformId[],
  opts: {
    query?: string;
    nicheId?: string;
    region?: string;
    platformRegions?: Partial<Record<PlatformId, string>>;
    contentKind?: ContentKindFilter;
    limitPerPlatform?: number;
    settings?: TrendSettings;
    onProgress?: (pct: number, message: string) => void;
  }
): Promise<{ rawItems: RawTrendItem[]; statuses: ProviderStatus[]; cursors: ProviderCursorBundle }> {
  const chosen = platforms.length > 0
    ? platforms
    : PROVIDER_CATALOG.filter((p) => p.enabledByDefault && p.kind !== 'inspector_only').map((p) => p.id);

  const limit = opts.limitPerPlatform ?? 24;
  const niche = getNicheById(opts.nicheId);
  const mergedPlatformRegions = {
    ...(opts.settings?.platformRegions ?? {}),
    ...(opts.platformRegions ?? {}),
  };
  const videoOnlyReddit = opts.contentKind !== 'all' && opts.contentKind !== 'text';
  const cursors: ProviderCursorBundle = {};
  let completedCount = 0;
  opts.onProgress?.(5, `Đang quét 0/${chosen.length} nền tảng…`);

  const runOne = async (platform: PlatformId): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> => {
    const regions = resolvePlatformRegions(platform, opts.region, mergedPlatformRegions);
    const primaryRegion = regions[0] ?? 'US';

    switch (platform) {
      case 'youtube': {
        const res = await scanYouTubeTrends({
          query: opts.query,
          niche,
          regions,
          region: primaryRegion,
          limit,
          apiKey: opts.settings?.youtubeApiKey || process.env.YOUTUBE_API_KEY,
          mode: 'short',
        });
        if (res.cursor) cursors.youtube = res.cursor;
        return { items: res.items, status: res.status };
      }
      case 'youtube_long': {
        const res = await scanYouTubeTrends({
          query: opts.query,
          niche,
          regions,
          region: primaryRegion,
          limit,
          apiKey: opts.settings?.youtubeApiKey || process.env.YOUTUBE_API_KEY,
          mode: 'long',
        });
        if (res.cursor) cursors.youtube_long = res.cursor;
        return { items: res.items, status: res.status };
      }
      case 'bilibili': {
        const res = await scanBilibiliTrends({
          query: opts.query,
          niche,
          limit,
        });
        if (res.cursor) cursors.bilibili = res.cursor;
        return { items: res.items, status: res.status };
      }
      case 'tiktok': {
        const res = await scanTikTokTrends({
          query: opts.query,
          niche,
          regions,
          region: primaryRegion,
          limit,
          douyinApiBaseUrl: opts.settings?.douyinApiBaseUrl || process.env.DOUYIN_API_BASE_URL,
          apifyToken: opts.settings?.apifyToken || process.env.APIFY_TOKEN,
        });
        if (res.cursor) cursors.tiktok = res.cursor;
        return { items: res.items, status: res.status };
      }
      case 'douyin': {
        const res = await scanDouyinTrends({
          query: opts.query,
          niche,
          limit,
          douyinApiBaseUrl: opts.settings?.douyinApiBaseUrl || process.env.DOUYIN_API_BASE_URL,
        });
        if (res.cursor) cursors.douyin = res.cursor;
        return { items: res.items, status: res.status };
      }
      case 'facebook':
        return scanFacebookTrends({
          query: opts.query,
          region: primaryRegion,
          limit,
          apifyToken: opts.settings?.apifyToken || process.env.APIFY_TOKEN,
        });
      case 'reddit': {
        const res = await scanRedditTrends({
          query: opts.query || (niche ? niche.queries.en?.[0] : undefined),
          limit,
          videoOnly: videoOnlyReddit,
          redditClientId: opts.settings?.redditClientId || process.env.REDDIT_CLIENT_ID,
          redditClientSecret: opts.settings?.redditClientSecret || process.env.REDDIT_CLIENT_SECRET,
        });
        if (res.cursor) cursors.reddit = res.cursor;
        return { items: res.items, status: res.status };
      }
      case 'google_trends':
        return scanGoogleTrends({ region: primaryRegion, limit });
      case 'hackernews':
        return scanHackerNewsTrends({ limit });
      case 'weibo':
        return scanWeiboTrends({ limit });
      case 'zhihu':
        return scanZhihuTrends({ limit });
      case 'toutiao':
        return scanToutiaoTrends({ limit });
      case 'baidu':
        return scanBaiduTrends({ limit });
      case 'v2ex':
        return scanV2exTrends({ limit });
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
      const pct = Math.min(93, Math.round((completedCount / Math.max(1, chosen.length)) * 88) + 5);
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

  return { rawItems, statuses, cursors };
}

export async function runProviderLoadMore(
  cursors: ProviderCursorBundle,
  opts?: {
    platforms?: PlatformId[];
    countPerPlatform?: number;
    onProgress?: (pct: number, message: string) => void;
  }
): Promise<{ rawItems: RawTrendItem[]; statuses: ProviderStatus[]; cursorInfo: ProviderCursorInfo[] }> {
  const count = opts?.countPerPlatform ?? 20;
  const allow = opts?.platforms && opts.platforms.length > 0 ? new Set(opts.platforms) : null;
  const jobs: Array<{ platform: PlatformId; run: () => Promise<{ items: RawTrendItem[]; status: ProviderStatus }> }> = [];

  if (cursors.youtube && hasMoreYouTube(cursors.youtube) && (!allow || allow.has('youtube'))) {
    jobs.push({ platform: 'youtube', run: () => loadMoreYouTubeTrends(cursors.youtube!, count) });
  }
  if (cursors.youtube_long && hasMoreYouTube(cursors.youtube_long) && (!allow || allow.has('youtube_long'))) {
    jobs.push({ platform: 'youtube_long', run: () => loadMoreYouTubeTrends(cursors.youtube_long!, count) });
  }
  if (cursors.tiktok && cursors.tiktok.hasMore && (!allow || allow.has('tiktok'))) {
    jobs.push({ platform: 'tiktok', run: () => loadMoreTikTokTrends(cursors.tiktok!, count) });
  }
  if (cursors.bilibili && cursors.bilibili.hasMore && (!allow || allow.has('bilibili'))) {
    jobs.push({ platform: 'bilibili', run: () => loadMoreBilibiliTrends(cursors.bilibili!, count) });
  }
  if (cursors.douyin && cursors.douyin.hasMore && (!allow || allow.has('douyin'))) {
    jobs.push({ platform: 'douyin', run: () => loadMoreDouyinTrends(cursors.douyin!, count) });
  }
  if (cursors.reddit && cursors.reddit.hasMore && (!allow || allow.has('reddit'))) {
    jobs.push({ platform: 'reddit', run: () => loadMoreRedditTrends(cursors.reddit!, Math.min(16, count)) });
  }

  if (jobs.length === 0) {
    return { rawItems: [], statuses: [], cursorInfo: summarizeCursors(cursors) };
  }

  let done = 0;
  opts?.onProgress?.(10, `Đang tải thêm từ ${jobs.length} nguồn video…`);
  const settled = await Promise.allSettled(
    jobs.map(async (j) => {
      try {
        return await j.run();
      } finally {
        done += 1;
        opts?.onProgress?.(Math.min(90, Math.round((done / jobs.length) * 80) + 10), `Đã tải thêm ${done}/${jobs.length} nguồn (${j.platform})…`);
      }
    })
  );

  const rawItems: RawTrendItem[] = [];
  const statuses: ProviderStatus[] = [];
  for (let i = 0; i < settled.length; i++) {
    const r = settled[i];
    if (r.status === 'fulfilled') {
      rawItems.push(...r.value.items);
      statuses.push(r.value.status);
    } else {
      statuses.push({
        platform: jobs[i].platform,
        ok: false,
        count: 0,
        source: 'load-more error',
        error: String(r.reason),
        durationMs: 0,
      });
    }
  }

  return { rawItems, statuses, cursorInfo: summarizeCursors(cursors) };
}
