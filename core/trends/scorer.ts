import type { StudioFormatSpec } from '../formats/registry.js';
import { matchesRegionFilter } from './regions.js';
import type {
  AiAssessment,
  HotBadge,
  MonetizationAssessment,
  PlatformId,
  RawTrendItem,
  TrendMetrics,
  TrendScanFilter,
  TrendVideoItem,
  ViralDnaSpec,
} from './types.js';

const PLATFORM_DEFAULT_BASELINES: Record<PlatformId, number> = {
  youtube: 25_000,
  youtube_long: 35_000,
  tiktok: 40_000,
  bilibili: 45_000,
  douyin: 50_000,
  facebook: 35_000,
  reddit: 5_000,
  google_trends: 200,
  hackernews: 20_000,
  weibo: 60_000,
  zhihu: 20_000,
  toutiao: 60_000,
  baidu: 50_000,
  v2ex: 15_000,
  instagram: 35_000,
  x: 25_000,
  other: 25_000,
};

const HIGH_AI_SIGNALS = [
  'why', 'how', 'secret', 'paradox', 'psychology', 'history', 'science', 'space', 'universe', 'ocean', 'nature',
  'finance', 'money', 'invest', 'inflation', 'economy', 'salary', 'market', 'data', 'chart', 'percent', 'fact',
  'facts', 'explained', 'til', 'todayilearned', 'story', 'myth', 'effect', 'trick', 'brain', 'future', '2050',
  '2090', 'ai generated', 'ai animation', 'ai short', 'veo', 'sora', 'midjourney', 'kling', 'experiment', 'mystery',
  'ancient', 'animation', 'comic', 'cartoon', '3d', 'visual', 'recession', 'crash', 'bubble',
  'tại sao', 'vì sao', 'bí mật', 'nghịch lý', 'tâm lý', 'lịch sử', 'khoa học', 'vũ trụ', 'thiên nhiên',
  'tài chính', 'tiền', 'đầu tư', 'lạm phát', 'kinh tế', 'số liệu', 'biểu đồ', 'sự thật', 'kể chuyện',
  'hiệu ứng', 'câu chuyện', 'thí nghiệm', 'bí ẩn', 'hoạt hình', 'kiến thức', 'phân tích', 'so sánh',
  '科普', '为什么', '揭秘', '历史', '心理', '财经', '经济', '数据', '宇宙', '动画', '故事', '实验',
];

const LOW_AI_SIGNALS = [
  'vlog', 'grwm', 'ootd', 'dance', 'choreography', 'lip sync', 'lipsync', 'mukbang', 'asmr eating', 'unboxing',
  'haul', 'concert', 'fancam', 'highlight', 'goal', 'goals', 'match highlights', 'trailer', 'reaction', 'reacts',
  'twitch clip', 'stream clip', 'prank', 'street interview', 'podcast', 'interview', 'debate', 'commentary',
  'talk show', 'vtc news', 'vtv', 'q&a', 'full episode', 'birthday', 'my knees', 'my own', "guess i'm",
  'me when', 'pov', 'selfie', 'boyfriend', 'girlfriend', 'my mom', 'my dad', 'my dog', 'my cat', 'pet', 'baby',
  'couple', 'wedding', 'party', 'pool', 'beach', 'gym', 'workout', 'fitness', 'makeup', 'skincare', 'outfit',
  'fashion', 'cooking', 'recipe', 'food', 'travel', 'trip', 'vacation', 'fail', 'fails', 'funny', 'comedy',
  'meme', 'memes', 'relatable', 'glow up', 'day in my life', 'get ready', 'football', 'soccer', 'basketball',
  'nba', 'ufc', 'boxing', 'drift', 'car meet', 'music video', 'official mv', 'live performance', 'singing',
  'karaoke', 'nhảy', 'cover dance', 'đi ăn', 'review quán', 'bóng đá', 'highlight bóng đá', 'hát live',
  'vlog một ngày', 'sinh nhật', 'đi chơi', 'du lịch', 'nấu ăn', 'món ăn', 'tập gym', 'hài', 'bắt trend',
  'biến hình', 'đời sống', 'tự quay', '跳舞', '吃播', '开箱', '演唱会', '集锦',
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

const CGI_ANIME_SIGNALS = [
  '国产动画', '国创', '番剧', '动画', '二次元', '首曝pv', 'pv', 'cg', 'mad', 'amv', 'mmd', 'ai短片', 'ai电影',
  'donghua', 'anime', 'animation', 'cartoon', '3d animation', 'cgi', 'unreal engine', 'ue5', 'blender',
  'ai film', 'ai movie', 'ai short', 'ai generated', 'hoạt hình', 'phim 3d', 'phim ai', 'game trailer',
  'official trailer', 'teaser', '绝区零', '原神', '崩坏', '鸣潮', '王者荣耀',
];

const COPYRIGHT_IP_SIGNALS = [
  '哔哩哔哩国创', '独家', '首曝pv', 'pv', 'full episode', 'official trailer', 'teaser', '绝区零', '原神', '崩坏', '鸣潮',
];
const EPISODE_SERIES_RE = /第\s*\d+\s*集|总第\s*\d+\s*集|\bep(?:isode)?\.?\s*\d+\b/i;

const CJK_RE = /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/;
const SIGNAL_RE_CACHE = new Map<string, RegExp>();

function matchesSignal(hay: string, rawSignal: string): boolean {
  const s = rawSignal.trim().toLowerCase();
  if (!s) return false;
  // CJK scripts have no spaces between words, so substring match is appropriate.
  if (CJK_RE.test(s)) return hay.includes(s);
  // For Latin/Vietnamese/numeric signals, enforce Unicode word boundaries so
  // e.g. 'ai' never matches 'captain'/'pain', and 'til' never matches 'still'/'until'.
  let re = SIGNAL_RE_CACHE.get(s);
  if (!re) {
    const escaped = s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'u');
    SIGNAL_RE_CACHE.set(s, re);
  }
  return re.test(hay);
}

function normalizeText(raw: RawTrendItem): string {
  return [raw.title, raw.description ?? '', raw.category, raw.author ?? '', ...raw.hashtags].join(' ').toLowerCase();
}

export function scoreHotness(raw: RawTrendItem): { ageHours: number; metrics: TrendMetrics } {
  const pubMs = raw.publishedAt ? Date.parse(raw.publishedAt) : NaN;
  const hasValidDate = Number.isFinite(pubMs);
  // Conservative 720h (30d) fallback when date is unknown so undated videos NEVER inflate VPH!
  const ageHours = hasValidDate
    ? Math.max(0.5, Number(((Date.now() - pubMs) / 3_600_000).toFixed(1)))
    : 720;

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
  const freshPart = !hasValidDate
    ? 0
    : ageHours <= 24
      ? 10
      : ageHours <= 72
        ? 7
        : ageHours <= 168
          ? 4
          : ageHours <= 720
            ? 1
            : 0;
  const stalePenalty = ageHours > 8760 ? 25 : ageHours > 720 ? 12 : 0;

  const hotScore = Math.max(5, Math.min(100, Math.round(vphScore + outlierPart + engagePart + freshPart - stalePenalty)));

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

export function assessAiAndStudio(
  raw: RawTrendItem,
  allFormats: StudioFormatSpec[],
  cachedDna?: ViralDnaSpec | null
): AiAssessment {
  const hay = normalizeText(raw);
  const tagSet = new Set(raw.hashtags.map((h) => h.replace(/^#/, '').toLowerCase()));

  // Balanced 0-token baseline: NEVER inflate text-only topic radar above genuine video clips!
  let aiScore = raw.isTopicRadarOnly ? 52 : raw.platform === 'tiktok' ? 44 : 50;
  const aiReasons: string[] = [];

  const highHits = HIGH_AI_SIGNALS.filter((k) => matchesSignal(hay, k));
  const lowHits = LOW_AI_SIGNALS.filter((k) => matchesSignal(hay, k));

  if (highHits.length > 0) {
    aiScore += Math.min(36, 18 + highHits.length * 6);
    aiReasons.push(`Chủ đề phù hợp AI kể chuyện/giải thích (${highHits.slice(0, 3).join(', ')})`);
  }
  if (lowHits.length > 0) {
    aiScore -= Math.min(48, 22 + lowHits.length * 9);
    aiReasons.push(`Dấu hiệu quay người thật/đời sống/bản quyền (${lowHits.slice(0, 3).join(', ')})`);
  }

  if (raw.durationSec > 0 && raw.durationSec < 15) {
    aiScore -= 20;
    aiReasons.push(`Clip quá ngắn (${Math.round(raw.durationSec)}s < 15s) — thường là quay đời thực/meme/selfie, ít cấu trúc kịch bản AI`);
  } else if (raw.durationSec >= 20 && raw.durationSec <= 90 && highHits.length > 0) {
    aiScore += 6;
  } else if (raw.durationSec > 300 && raw.platform !== 'youtube_long') {
    aiScore -= 8;
    aiReasons.push('Video gốc dài (>5 phút), cần cô đọng lại khi remix');
  } else if (raw.platform === 'youtube_long' && raw.durationSec >= 180) {
    aiReasons.push(`Video dài (${Math.round(raw.durationSec / 60)} phút) — phù hợp sản xuất dạng Explainer/Documentary dài 16:9`);
  }

  if (raw.isTopicRadarOnly) {
    aiReasons.push('Nguồn radar chủ đề nóng — rất thuận lợi chuyển thẳng thành kịch bản AI gốc');
  }

  // Layer 1B: 0-Token Computer Vision Thumbnail Signals (YuNet Face Detection + 2D Flatness)
  // Guard against false "Real Human" on 3D CGI / Donghua / Anime / Game PV characters!
  const vis = raw.visualSignals;
  const cgiAnimeHits = CGI_ANIME_SIGNALS.filter((k) => matchesSignal(hay, k));
  const ipHits = COPYRIGHT_IP_SIGNALS.filter((k) => matchesSignal(hay, k));
  const isCgiOrAnime = cgiAnimeHits.length > 0 || EPISODE_SERIES_RE.test(hay);
  const isCopyrightIp = ipHits.length > 0 || EPISODE_SERIES_RE.test(hay);

  let visualCap = 97;
  let visualTag: AiAssessment['visualTag'] | undefined;
  let isHumanCamera = false;

  if (vis && !raw.isTopicRadarOnly) {
    const cvSawFace = vis.visualClass === 'human_talking_head' || vis.visualClass === 'human_on_camera';
    const srcTag =
      vis.source === 'flash_vision'
        ? '✓ Flash Vision'
        : vis.source === 'clip_onnx'
          ? `🧠 CLIP ONNX (0-tok${vis.clipConfidence ? ` · ${Math.round(vis.clipConfidence)}%` : ''})`
          : '👁️ CV';

    if (vis.visualClass === 'ai_3d_pixar') {
      aiScore += 44;
      visualTag = 'cgi_anime_ai';
      aiReasons.unshift(
        `${srcTag}: Phim AI / Hoạt hình 3D Pixar (nhân vật 3D CGI, KHÔNG phải người thật quay)`
      );
    } else if (vis.visualClass === 'anime_donghua' || (cvSawFace && isCgiOrAnime)) {
      if (isCopyrightIp) {
        aiScore = Math.max(44, Math.min(56, aiScore + 4));
        visualCap = 58;
        visualTag = 'cgi_anime_ip';
        aiReasons.unshift(
          `🎭 ${srcTag}: Hoạt hình 3D / Anime / Game PV (${cgiAnimeHits.slice(0, 2).join(', ') || 'IP'}) — KHÔNG phải người thật quay, nhưng là IP bản quyền dài tập`
        );
      } else {
        aiScore += 24;
        visualTag = 'cgi_anime_ai';
        aiReasons.unshift(
          `🎭 ${srcTag}: Hoạt hình 3D / Anime / Phim AI — nhân vật đồ họa, KHÔNG phải người thật quay`
        );
      }
    } else if (vis.visualClass === 'human_talking_head') {
      isHumanCamera = true;
      visualTag = 'real_human';
      aiScore -= 38;
      visualCap = 36;
      aiReasons.unshift(
        `${srcTag}: Phát hiện người thật quay cận cảnh (Talking-Head${vis.faceCount ? `: ${vis.faceCount} mặt, ${vis.maxFaceAreaPct}% khung hình` : ''})`
      );
    } else if (vis.visualClass === 'human_on_camera') {
      isHumanCamera = true;
      visualTag = 'real_human';
      aiScore -= 24;
      visualCap = 48;
      aiReasons.unshift(
        `${srcTag}: Phát hiện người thật trên khung hình`
      );
    } else if (vis.visualClass === 'faceless_2d_graphic') {
      visualTag = 'faceless_2d';
      aiScore += 28;
      aiReasons.unshift(
        `${srcTag}: Faceless Hoạt hình 2D / Đồ họa phẳng (flat ${vis.flatRatioPct}%)`
      );
    } else if (vis.visualClass === 'faceless_visual') {
      visualTag = isCgiOrAnime ? (isCopyrightIp ? 'cgi_anime_ip' : 'cgi_anime_ai') : 'faceless_visual';
      aiScore += isCopyrightIp ? 4 : 14;
      aiReasons.unshift(
        isCopyrightIp
          ? `🎭 ${srcTag}: Hoạt hình / Game PV (thuộc IP thương mại)`
          : `${srcTag}: Faceless / Cảnh quay 3D / Tư liệu (không có mặt người cận cảnh)`
      );
    }
  } else if (!raw.isTopicRadarOnly && highHits.length === 0 && lowHits.length === 0) {
    aiReasons.push('Ước tính sơ bộ từ tiêu đề/thời lượng (0-token) — bấm Bước 1 & 2 để AI xem hình 4×4 kiểm định chính xác');
  }

  let aiFeasibility = Math.max(10, Math.min(visualCap, Math.round(aiScore)));
  if (cachedDna?.aiAndMonetizationAudit && Number.isFinite(cachedDna.aiAndMonetizationAudit.aiFeasibilityPct)) {
    aiFeasibility = Math.max(5, Math.min(99, Math.round(cachedDna.aiAndMonetizationAudit.aiFeasibilityPct)));
    aiReasons.unshift(
      `✓ Đã kiểm định bằng AI Vision (DNA): ${aiFeasibility}% (${cachedDna.aiAndMonetizationAudit.monetizationNotes || cachedDna.aiAndMonetizationAudit.recommendedEngine})`
    );
  }

  const aiVerdict: AiAssessment['aiVerdict'] =
    aiFeasibility >= 70 ? 'high' : aiFeasibility >= 45 ? 'medium' : 'low';

  // Layer 2: Dynamic Format-Aware Matching across both built-in and user-saved custom formats
  let bestFormat: StudioFormatSpec | null = null;
  let bestMatchScore = 0;

  for (const fmt of allFormats) {
    let score = 0;
    const sig = fmt.matchSignals;
    const kwHits = (sig.keywords ?? []).filter((k) => k && matchesSignal(hay, k)).length;
    const hashHits = (sig.hashtags ?? []).filter((h) => h && tagSet.has(h.toLowerCase())).length;
    const archHits = (sig.narrativeArchetypes ?? []).filter((a) => a && matchesSignal(hay, a.replace(/_/g, ' '))).length;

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
    if (vis?.visualClass === 'faceless_2d_graphic' && (fmt.baseEngine === 'threejs-2d3d' || fmt.baseEngine === 'hyperframes-remotion')) {
      score += 1.25;
    }
    if ((vis?.visualClass === 'faceless_visual' || visualTag === 'cgi_anime_ai') && fmt.baseEngine === 'ai-video') {
      score += vis?.visualClass === 'ai_3d_pixar' ? 1.35 : 0.95;
    }

    if (score > bestMatchScore) {
      bestMatchScore = score;
      bestFormat = fmt;
    }
  }

  const studioThreshold = 1.15;
  const studioReady = !isHumanCamera && !isCopyrightIp && aiFeasibility >= 45 && bestFormat !== null && bestMatchScore >= studioThreshold;
  const hasVerifiedOrPositiveSignal =
    Boolean(cachedDna) ||
    raw.isTopicRadarOnly ||
    highHits.length > 0 ||
    vis?.visualClass === 'faceless_2d_graphic' ||
    visualTag === 'cgi_anime_ai';
  const isNewFormatCandidate = !isHumanCamera && !isCopyrightIp && aiFeasibility >= 68 && hasVerifiedOrPositiveSignal && !studioReady;

  if (studioReady && bestFormat) {
    return {
      aiFeasibility,
      aiVerdict,
      aiReasons: aiReasons.length ? aiReasons : ['Có thể tái tạo kịch bản gốc và dựng mới bằng công cụ Studio hiện tại'],
      visualTag,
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
    visualTag,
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

export function assessMonetization(
  raw: RawTrendItem,
  ai: AiAssessment,
  cachedDna?: ViralDnaSpec | null
): MonetizationAssessment {
  const hay = normalizeText(raw);
  const riskyHits = RISKY_MONETIZATION_SIGNALS.filter((k) => matchesSignal(hay, k));
  const cautionHits = CAUTION_MONETIZATION_SIGNALS.filter((k) => matchesSignal(hay, k));

  const aiDisclosureRequired =
    cachedDna?.aiAndMonetizationAudit?.aiDisclosureRequired ?? ai.matchedFormatEngine === 'ai-video';

  if (cachedDna?.aiAndMonetizationAudit?.monetizationVerdict) {
    const v = cachedDna.aiAndMonetizationAudit.monetizationVerdict;
    const note = cachedDna.aiAndMonetizationAudit.monetizationNotes || '';
    if (v === 'risky') {
      return {
        verdict: 'risky',
        label: 'Rủi ro cao (Đã kiểm định DNA)',
        labelEn: 'High Risk (DNA Verified)',
        reasons: [note || 'AI Vision xác nhận nội dung rủi ro cao khi bật kiếm tiền'],
        aiDisclosureRequired,
      };
    }
    if (v === 'caution') {
      return {
        verdict: 'caution',
        label: 'Cần biến tấu sâu (Đã kiểm định DNA)',
        labelEn: 'Remix Deeply (DNA Verified)',
        reasons: [note || 'AI Vision khuyến nghị biến tấu sâu kịch bản & hình ảnh'],
        aiDisclosureRequired,
      };
    }
    return {
      verdict: 'safe',
      label: 'An toàn bật kiếm tiền (Đã kiểm định DNA)',
      labelEn: 'YPP Safe (DNA Verified)',
      reasons: [note || 'AI Vision xác nhận phù hợp dựng lại Original Transformative'],
      aiDisclosureRequired,
    };
  }

  if (riskyHits.length > 0 || ai.aiFeasibility < 40) {
    return {
      verdict: 'risky',
      label: 'Rủi ro cao',
      labelEn: 'High Risk',
      reasons:
        riskyHits.length > 0
          ? [`Chạm ngưỡng YMYL/bản quyền (${riskyHits.slice(0, 2).join(', ')})`]
          : ['Video thiên về người thật/clip ngắn đời sống — dễ bị đánh Reused/Inauthentic nếu cố làm lại bằng AI'],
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

  if (!raw.isTopicRadarOnly && ai.aiFeasibility < 55) {
    return {
      verdict: 'caution',
      label: 'Cần kiểm tra hình ảnh',
      labelEn: 'Needs Visual Check',
      reasons: [
        'Điểm ước tính từ tiêu đề (0-token) chưa đủ cao để khẳng định an toàn — nên chạy Bước 1 & 2 xem lưới hình 4×4 trước khi sản xuất',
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
  flags?: { hasLocalInspection?: boolean; hasCachedDna?: boolean; cachedDna?: ViralDnaSpec | null }
): TrendVideoItem {
  const { ageHours, metrics } = scoreHotness(raw);
  const cachedDna = flags?.cachedDna ?? null;
  const aiAssessment = assessAiAndStudio(raw, allFormats, cachedDna);
  const monetization = assessMonetization(raw, aiAssessment, cachedDna);

  return {
    id: raw.id,
    platform: raw.platform,
    tier: raw.tier,
    title: raw.title,
    description: raw.description,
    url: raw.url,
    thumbnail: raw.thumbnail,
    previewVideoUrl: raw.previewVideoUrl,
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
    visualSignals: raw.visualSignals,
    metrics,
    aiAssessment,
    monetization,
    hasLocalInspection: flags?.hasLocalInspection ?? false,
    hasCachedDna: flags?.hasCachedDna ?? false,
  };
}

export function matchesQueryFilter(item: TrendVideoItem, filter: TrendScanFilter): boolean {
  // Video-first contentKind filter
  const kind = filter.contentKind ?? 'all';
  if (kind === 'video' && item.isTopicRadarOnly) return false;
  if (kind === 'short_video' && (item.isTopicRadarOnly || item.durationSec > 180)) return false;
  if (kind === 'long_video' && (item.isTopicRadarOnly || item.durationSec <= 180)) return false;
  if (kind === 'text' && !item.isTopicRadarOnly) return false;

  if (filter.platforms && filter.platforms.length > 0 && !filter.platforms.includes(item.platform)) {
    return false;
  }
  if (filter.category && filter.category !== 'all' && item.category.toLowerCase() !== filter.category.toLowerCase()) {
    return false;
  }
  if (!matchesRegionFilter(item.region, item.platform, filter.region, filter.platformRegions)) {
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

export function sortTrendItems(
  items: TrendVideoItem[],
  sortBy: TrendScanFilter['sortBy'] = 'hotScore',
  sortDir: 'asc' | 'desc' = 'desc',
  videoFirst = true
): TrendVideoItem[] {
  const dir = sortDir === 'asc' ? 1 : -1;
  return [...items].sort((a, b) => {
    // Always prioritize real videos ahead of text-only topic radar when videoFirst is enabled
    if (videoFirst && Boolean(a.isTopicRadarOnly) !== Boolean(b.isTopicRadarOnly)) {
      return a.isTopicRadarOnly ? 1 : -1;
    }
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
