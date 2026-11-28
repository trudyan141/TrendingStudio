import type { StudioFormatSpec } from '../formats/registry.js';
import type {
  AiAssessment,
  HotBadge,
  MonetizationAssessment,
  PlatformId,
  RawTrendItem,
  TrendMetrics,
  TrendScanFilter,
  TrendVideoItem,
} from './types.js';

const PLATFORM_DEFAULT_BASELINES: Record<PlatformId, number> = {
  youtube: 25_000,
  tiktok: 40_000,
  bilibili: 45_000,
  douyin: 50_000,
  reddit: 5_000,
  google_trends: 200,
  weibo: 60_000,
  zhihu: 20_000,
  instagram: 35_000,
  facebook: 35_000,
  x: 25_000,
  other: 25_000,
};

const HIGH_AI_SIGNALS = [
  'why', 'how', 'secret', 'paradox', 'psychology', 'history', 'science', 'space', 'universe', 'ocean', 'nature',
  'finance', 'money', 'invest', 'inflation', 'economy', 'salary', 'market', 'data', 'chart', 'percent', 'fact',
  'facts', 'explained', 'til', 'todayilearned', 'story', 'myth', 'effect', 'trick', 'brain', 'future', '2050',
  '2090', 'ai', 'tech', 'experiment', 'mystery', 'ancient', 'animation', 'comic', 'cartoon', '3d', 'visual',
  'tại sao', 'vì sao', 'bí mật', 'nghịch lý', 'tâm lý', 'lịch sử', 'khoa học', 'vũ trụ', 'thiên nhiên',
  'tài chính', 'tiền', 'đầu tư', 'lạm phát', 'kinh tế', 'số liệu', 'biểu đồ', 'sự thật', 'kể chuyện',
  'hiệu ứng', 'câu chuyện', 'thí nghiệm', 'bí ẩn', 'hoạt hình', 'kiến thức', 'phân tích', 'so sánh',
  '科普', '为什么', '揭秘', '历史', '心理', '财经', '经济', '数据', '宇宙', '动画', '故事', 'AI', '实验',
];

const LOW_AI_SIGNALS = [
  'vlog', 'grwm', 'ootd', 'dance', 'choreography', 'lip sync', 'lipsync', 'mukbang', 'asmr eating', 'unboxing',
  'haul', 'concert', 'fancam', 'highlight', 'goal', 'goals', 'match highlights', 'trailer', 'reaction', 'reacts',
  'twitch clip', 'stream clip', 'prank', 'street interview', 'nhảy', 'cover dance', 'đi ăn', 'review quán',
  'bóng đá', 'highlight bóng đá', 'hát live', 'vlog một ngày', '跳舞', '吃播', '开箱', '演唱会', '集锦',
];

const RISKY_MONETIZATION_SIGNALS = [
  'guaranteed profit', '100% win', 'get rich quick', 'crypto signal', 'cure cancer', 'miracle cure',
  'full movie', 'full episode', 'reupload', 'copyrighted', 'leaked', 'cam kết lãi', 'làm giàu nhanh',
  'chữa bách bệnh', 'phim full', 'cá độ', 'tài xỉu',
];

const CAUTION_MONETIZATION_SIGNALS = [
  'news', 'breaking', 'celebrity', 'politics', 'election', 'war', 'crime', 'drama', 'scandal',
  'tin nóng', 'showbiz', 'chính trị', 'drama', 'bóc phốt', 'tai nạn', 'vụ án', '热搜', '明星', '新闻',
];

function normalizeText(raw: RawTrendItem): string {
  return [raw.title, raw.description ?? '', raw.category, ...raw.hashtags].join(' ').toLowerCase();
}

export function scoreHotness(raw: RawTrendItem): { ageHours: number; metrics: TrendMetrics } {
  const pubMs = Date.parse(raw.publishedAt);
  const ageHours = Number.isFinite(pubMs)
    ? Math.max(0.5, Number(((Date.now() - pubMs) / 3_600_000).toFixed(1)))
    : 24;

  const views = Math.max(0, Math.round(raw.views || 0));
  const likes = Math.max(0, Math.round(raw.likes || 0));
  const comments = Math.max(0, Math.round(raw.comments || 0));
  const shares = Math.max(0, Math.round(raw.shares || 0));
  const coins = raw.coins !== undefined ? Math.max(0, Math.round(raw.coins)) : undefined;

  const vph = Math.round(views / ageHours);
  const baseline =
    raw.channelMedianViews && raw.channelMedianViews > 0
      ? raw.channelMedianViews
      : PLATFORM_DEFAULT_BASELINES[raw.platform] ?? 25_000;
  const outlierScore = Number(Math.max(0.1, Math.min(99, views / Math.max(500, baseline))).toFixed(2));

  const weightedInteractions = likes + comments * 2 + shares * 3 + (coins ?? 0) * 3;
  const engagementRate = views > 0 ? Number(Math.min(100, (weightedInteractions / views) * 100).toFixed(2)) : 0;

  const vphScore = Math.min(40, Math.log10(Math.max(10, vph)) * 8.2);
  const outlierPart = Math.min(30, Math.log2(Math.max(1, outlierScore) + 0.5) * 9.5);
  const engagePart = Math.min(20, engagementRate * 2.2);
  const freshPart = ageHours <= 24 ? 10 : ageHours <= 72 ? 7 : ageHours <= 168 ? 4 : 1;

  const hotScore = Math.max(5, Math.min(100, Math.round(vphScore + outlierPart + engagePart + freshPart)));

  let hotBadge: HotBadge = 'steady';
  if (outlierScore >= 4.0) hotBadge = 'outlier';
  else if (vph >= 5_000 || hotScore >= 82) hotBadge = 'exploding';
  else if (hotScore >= 60) hotBadge = 'rising';

  return {
    ageHours,
    metrics: {
      views,
      likes,
      comments,
      shares,
      coins,
      vph,
      outlierScore,
      engagementRate,
      hotScore,
      hotBadge,
    },
  };
}

export function assessAiAndStudio(raw: RawTrendItem, allFormats: StudioFormatSpec[]): AiAssessment {
  const hay = normalizeText(raw);
  const tagSet = new Set(raw.hashtags.map((h) => h.replace(/^#/, '').toLowerCase()));

  let aiScore = raw.isTopicRadarOnly ? 78 : 62;
  const aiReasons: string[] = [];

  const highHits = HIGH_AI_SIGNALS.filter((k) => hay.includes(k));
  const lowHits = LOW_AI_SIGNALS.filter((k) => hay.includes(k));

  if (highHits.length > 0) {
    aiScore += Math.min(30, 12 + highHits.length * 5);
    aiReasons.push(`Chủ đề phù hợp AI kể chuyện/giải thích (${highHits.slice(0, 3).join(', ')})`);
  }
  if (lowHits.length > 0) {
    aiScore -= Math.min(48, 24 + lowHits.length * 10);
    aiReasons.push(`Phụ thuộc người thật/bản quyền (${lowHits.slice(0, 2).join(', ')})`);
  }

  if (raw.durationSec > 0 && raw.durationSec <= 90) {
    aiScore += 6;
  } else if (raw.durationSec > 300) {
    aiScore -= 8;
    aiReasons.push('Video gốc dài (>5 phút), cần cô đọng lại khi remix');
  }

  if (raw.isTopicRadarOnly) {
    aiReasons.push('Nguồn radar chủ đề nóng — rất thuận lợi chuyển thẳng thành kịch bản AI gốc');
  }

  const aiFeasibility = Math.max(10, Math.min(97, Math.round(aiScore)));
  const aiVerdict: AiAssessment['aiVerdict'] =
    aiFeasibility >= 70 ? 'high' : aiFeasibility >= 45 ? 'medium' : 'low';

  // Layer 2: Dynamic Format-Aware Matching across both built-in and user-saved custom formats
  let bestFormat: StudioFormatSpec | null = null;
  let bestMatchScore = 0;

  for (const fmt of allFormats) {
    let score = 0;
    const sig = fmt.matchSignals;
    const kwHits = (sig.keywords ?? []).filter((k) => k && hay.includes(k.toLowerCase())).length;
    const hashHits = (sig.hashtags ?? []).filter((h) => h && tagSet.has(h.toLowerCase())).length;
    const archHits = (sig.narrativeArchetypes ?? []).filter((a) => a && hay.includes(a.replace(/_/g, ' '))).length;

    const customBoost = fmt.builtIn ? 1.0 : 1.35;
    score += kwHits * 0.95 * customBoost;
    score += hashHits * 1.2 * customBoost;
    score += archHits * 1.1 * customBoost;

    if (sig.platforms?.includes(raw.platform)) score += 0.4;
    if (
      raw.durationSec > 0 &&
      sig.durationRange?.length === 2 &&
      raw.durationSec >= sig.durationRange[0] &&
      raw.durationSec <= sig.durationRange[1]
    ) {
      score += 0.35;
    }

    if (score > bestMatchScore) {
      bestMatchScore = score;
      bestFormat = fmt;
    }
  }

  const studioThreshold = 1.15;
  const studioReady = aiFeasibility >= 45 && bestFormat !== null && bestMatchScore >= studioThreshold;
  const isNewFormatCandidate = aiFeasibility >= 62 && !studioReady;

  if (studioReady && bestFormat) {
    return {
      aiFeasibility,
      aiVerdict,
      aiReasons: aiReasons.length ? aiReasons : ['Có thể tái tạo kịch bản gốc và dựng mới bằng công cụ Studio hiện tại'],
      studioReady: true,
      matchedFormatId: bestFormat.id,
      matchedFormatName: bestFormat.name,
      matchedFormatNameEn: bestFormat.nameEn,
      matchedFormatEngine: bestFormat.baseEngine,
      matchedFormatBuiltIn: bestFormat.builtIn,
      isNewFormatCandidate: false,
      suggestedFormatNote: bestFormat.builtIn
        ? `Studio sẵn có: ${bestFormat.name}`
        : `Studio đã học dạng mới: ${bestFormat.name}`,
    };
  }

  return {
    aiFeasibility,
    aiVerdict,
    aiReasons:
      aiReasons.length > 0
        ? aiReasons
        : aiFeasibility >= 45
          ? ['AI có thể tái tạo bằng phong cách mới']
          : ['Khó tái tạo giữ nguyên sức hút bằng AI thuần'],
    studioReady: false,
    matchedFormatId: null,
    matchedFormatName: null,
    matchedFormatNameEn: null,
    matchedFormatEngine: null,
    matchedFormatBuiltIn: false,
    isNewFormatCandidate,
    suggestedFormatNote: isNewFormatCandidate
      ? '✨ Dạng video mới tiềm năng (Antigravity có thể thiết kế & lưu vào Studio)'
      : 'Ít phù hợp để làm lại bằng AI',
  };
}

export function assessMonetization(raw: RawTrendItem, ai: AiAssessment): MonetizationAssessment {
  const hay = normalizeText(raw);
  const riskyHits = RISKY_MONETIZATION_SIGNALS.filter((k) => hay.includes(k));
  const cautionHits = CAUTION_MONETIZATION_SIGNALS.filter((k) => hay.includes(k));

  const aiDisclosureRequired = ai.matchedFormatEngine === 'ai-video';

  if (riskyHits.length > 0 || ai.aiFeasibility < 35) {
    return {
      verdict: 'risky',
      label: 'Rủi ro cao',
      labelEn: 'High Risk',
      reasons:
        riskyHits.length > 0
          ? [`Chạm ngưỡng YMYL/bản quyền (${riskyHits.slice(0, 2).join(', ')})`]
          : ['Dễ bị tính là Reused/Inauthentic nếu cố làm lại bằng AI'],
      aiDisclosureRequired,
    };
  }

  if (cautionHits.length > 0) {
    return {
      verdict: 'caution',
      label: 'Cần biến tấu sâu',
      labelEn: 'Remix Deeply',
      reasons: [
        `Chủ đề nhạy cảm/thời sự (${cautionHits.slice(0, 2).join(', ')}) — cần viết lại góc nhìn gốc và kiểm chứng nguồn`,
        aiDisclosureRequired ? 'Cần bật nhãn AI Disclosure nếu dùng cảnh tả thực' : 'Hoạt hình/Motion graphics ít rủi ro deepfake',
      ],
      aiDisclosureRequired,
    };
  }

  return {
    verdict: 'safe',
    label: 'An toàn bật kiếm tiền',
    labelEn: 'YPP Safe',
    reasons: [
      'Khi viết câu chuyện mới 100% + hình ảnh dựng mới + giọng đọc riêng + nhạc CC0 → đạt chuẩn Original Transformative (YouTube YPP & TikTok)',
      aiDisclosureRequired ? 'Nên bật tick AI Disclosure khi dùng cảnh quay AI tả thực (không làm giảm doanh thu)' : 'Không cần gắn nhãn deepfake với Hoạt hình 2D-3D / Đồ họa số liệu',
    ],
    aiDisclosureRequired,
  };
}

export function scoreRawItem(
  raw: RawTrendItem,
  allFormats: StudioFormatSpec[],
  flags?: { hasLocalInspection?: boolean; hasCachedDna?: boolean }
): TrendVideoItem {
  const { ageHours, metrics } = scoreHotness(raw);
  const aiAssessment = assessAiAndStudio(raw, allFormats);
  const monetization = assessMonetization(raw, aiAssessment);

  return {
    id: raw.id,
    platform: raw.platform,
    tier: raw.tier,
    title: raw.title,
    description: raw.description,
    url: raw.url,
    thumbnail: raw.thumbnail,
    author: raw.author,
    authorUrl: raw.authorUrl,
    channelMedianViews: raw.channelMedianViews,
    publishedAt: raw.publishedAt,
    ageHours,
    durationSec: raw.durationSec,
    category: raw.category,
    region: raw.region,
    hashtags: raw.hashtags,
    isTopicRadarOnly: raw.isTopicRadarOnly,
    metrics,
    aiAssessment,
    monetization,
    hasLocalInspection: flags?.hasLocalInspection ?? false,
    hasCachedDna: flags?.hasCachedDna ?? false,
  };
}

export function matchesQueryFilter(item: TrendVideoItem, filter: TrendScanFilter): boolean {
  if (filter.platforms && filter.platforms.length > 0 && !filter.platforms.includes(item.platform)) {
    return false;
  }
  if (filter.category && filter.category !== 'all' && item.category.toLowerCase() !== filter.category.toLowerCase()) {
    return false;
  }
  if (filter.region && filter.region !== 'all' && item.region.toUpperCase() !== filter.region.toUpperCase()) {
    return false;
  }
  if (filter.timeRange && filter.timeRange !== 'all') {
    const maxHours = filter.timeRange === '24h' ? 24 : filter.timeRange === '7d' ? 168 : 720;
    if (item.ageHours > maxHours) return false;
  }
  if (filter.durationBucket && filter.durationBucket !== 'all') {
    if (filter.durationBucket === 'short' && item.durationSec > 65) return false;
    if (filter.durationBucket === 'medium' && (item.durationSec <= 65 || item.durationSec > 180)) return false;
    if (filter.durationBucket === 'long' && item.durationSec <= 180) return false;
  }
  if (filter.minHotScore && item.metrics.hotScore < filter.minHotScore) return false;
  if (filter.minOutlier && item.metrics.outlierScore < filter.minOutlier) return false;
  if (filter.minAiScore && item.aiAssessment.aiFeasibility < filter.minAiScore) return false;
  if (filter.monetization && filter.monetization !== 'all' && item.monetization.verdict !== filter.monetization) {
    return false;
  }
  if (filter.studioReady === 'ready' && !item.aiAssessment.studioReady) return false;
  if (filter.studioReady === 'new_candidate' && !item.aiAssessment.isNewFormatCandidate) return false;

  const q = (filter.query ?? '').trim();
  if (q) {
    const hay = [item.title, item.description ?? '', item.author, item.category, ...item.hashtags].join(' ').toLowerCase();
    const tokens = q.split(/\s+/).filter(Boolean);
    const softTerms: string[] = [];
    for (const tok of tokens) {
      if (tok.startsWith('!') && tok.length > 1) {
        if (hay.includes(tok.slice(1).toLowerCase())) return false;
      } else if (tok.startsWith('+') && tok.length > 1) {
        if (!hay.includes(tok.slice(1).toLowerCase())) return false;
      } else {
        softTerms.push(tok.toLowerCase());
      }
    }
    if (softTerms.length > 0 && !softTerms.every((t) => hay.includes(t))) {
      return false;
    }
  }
  return true;
}

export function sortTrendItems(items: TrendVideoItem[], sortBy: TrendScanFilter['sortBy'] = 'hotScore', sortDir: 'asc' | 'desc' = 'desc'): TrendVideoItem[] {
  const dir = sortDir === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    const val = (it: TrendVideoItem): number => {
      switch (sortBy) {
        case 'outlierScore':
          return it.metrics.outlierScore;
        case 'vph':
          return it.metrics.vph;
        case 'views':
          return it.metrics.views;
        case 'aiFeasibility':
          return it.aiAssessment.aiFeasibility;
        case 'hotScore':
        default:
          return it.metrics.hotScore;
      }
    };
    return (val(a) - val(b)) * dir;
  });
}
