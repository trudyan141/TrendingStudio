export type PlatformId =
  | 'youtube'
  | 'youtube_long'
  | 'tiktok'
  | 'bilibili'
  | 'douyin'
  | 'facebook'
  | 'reddit'
  | 'google_trends'
  | 'hackernews'
  | 'weibo'
  | 'zhihu'
  | 'toutiao'
  | 'baidu'
  | 'v2ex'
  | 'instagram'
  | 'x'
  | 'other';

export type PlatformTier = 'priority' | 'extended';

export type HotBadge = 'exploding' | 'rising' | 'outlier' | 'steady';

export type MonetizationVerdict = 'safe' | 'caution' | 'risky';

export type EngineId = 'threejs-2d3d' | 'hyperframes-remotion' | 'ai-video' | 'shadiao-bear';

export type VisualClass =
  | 'human_talking_head'
  | 'human_on_camera'
  | 'ai_3d_pixar'
  | 'anime_donghua'
  | 'faceless_2d_graphic'
  | 'faceless_visual';

export interface VisualThumbnailSignals {
  visualClass: VisualClass;
  clipLabel?: string;
  clipConfidence?: number;
  source?: 'clip_onnx' | 'flash_vision' | 'yunet';
  faceCount: number;
  maxFaceAreaPct: number;
  totalFaceAreaPct: number;
  maxFaceConf: number;
  flatRatioPct: number;
  top3ColorPct: number;
  verifiedAt?: string;
}

export interface RawTrendItem {
  id: string;
  platform: PlatformId;
  tier: PlatformTier;
  title: string;
  description?: string;
  url: string;
  thumbnail: string;
  previewVideoUrl?: string;
  author: string;
  authorUrl?: string;
  channelId?: string;
  channelMedianViews?: number;
  publishedAt: string;
  durationSec: number;
  category: string;
  region: string;
  hashtags: string[];
  views: number;
  likes: number;
  comments: number;
  shares: number;
  coins?: number;
  sixSecRetentionPct?: number;
  isTopicRadarOnly?: boolean;
  visualSignals?: VisualThumbnailSignals;
}

export interface TrendMetrics {
  views: number;
  likes: number;
  comments: number;
  shares: number;
  coins?: number;
  vph: number;
  outlierScore: number;
  engagementRate: number;
  hotScore: number;
  hotBadge: HotBadge;
}

export interface AiAssessment {
  aiFeasibility: number;
  aiVerdict: 'high' | 'medium' | 'low';
  aiReasons: string[];
  visualTag?: 'real_human' | 'cgi_anime_ip' | 'cgi_anime_ai' | 'faceless_2d' | 'faceless_visual';
  studioReady: boolean;
  matchedFormatId: string | null;
  matchedFormatName: string | null;
  matchedFormatNameEn: string | null;
  matchedFormatEngine: EngineId | 'custom' | null;
  matchedFormatBuiltIn: boolean;
  isNewFormatCandidate: boolean;
  suggestedFormatNote: string;
}

export interface MonetizationAssessment {
  verdict: MonetizationVerdict;
  label: string;
  labelEn: string;
  reasons: string[];
  aiDisclosureRequired: boolean;
}

export interface TrendVideoItem {
  id: string;
  platform: PlatformId;
  tier: PlatformTier;
  title: string;
  description?: string;
  url: string;
  thumbnail: string;
  previewVideoUrl?: string;
  author: string;
  authorUrl?: string;
  channelMedianViews?: number;
  publishedAt: string;
  ageHours: number;
  durationSec: number;
  category: string;
  region: string;
  hashtags: string[];
  isTopicRadarOnly?: boolean;
  visualSignals?: VisualThumbnailSignals;
  metrics: TrendMetrics;
  aiAssessment: AiAssessment;
  monetization: MonetizationAssessment;
  hasLocalInspection?: boolean;
  hasCachedDna?: boolean;
}

export interface ProviderMeta {
  id: PlatformId;
  name: string;
  nameEn: string;
  tier: PlatformTier;
  kind: 'video' | 'topic_radar' | 'inspector_only';
  enabledByDefault: boolean;
  requiresDockerOrCookie: boolean;
  supportsSearch: boolean;
  regions: string[];
  note: string;
}

export interface ProviderStatus {
  platform: PlatformId;
  ok: boolean;
  count: number;
  source: string;
  error?: string;
  durationMs: number;
}

export type ContentKindFilter = 'video' | 'short_video' | 'long_video' | 'text' | 'all';

export interface NicheSpec {
  id: string;
  name: string;
  nameEn: string;
  icon: string;
  builtIn: boolean;
  queries: Partial<Record<'en' | 'vi' | 'ja' | 'ko' | 'zh', string[]>>;
  bilibiliRid?: number;
  tiktokIndustryId?: string;
  preferredRegion?: string;
  createdAt?: string;
}

export interface ProviderCursorInfo {
  platform: PlatformId;
  hasMore: boolean;
  pageIndex: number;
  fetchedTotal: number;
  note?: string;
}

export interface TrendCacheStats {
  totalBytes: number;
  scanItemCount: number;
  scanVideoCount: number;
  scanTextCount: number;
  scanBytes: number;
  scanAgeMinutes: number | null;
  visionCount: number;
  visionBytes: number;
  visionGridCount: number;
  visionGridBytes: number;
  summaryCount: number;
  summaryBytes: number;
  inspectedCount: number;
  inspectedBytes: number;
  dnaCount: number;
  dnaBytes: number;
  activeSessions: number;
  health: 'light' | 'recommend_clean' | 'heavy';
  recommendation: string;
  recommendationEn: string;
}

export interface TrendScanFilter {
  platforms?: PlatformId[];
  query?: string;
  nicheId?: string;
  category?: string;
  region?: string;
  platformRegions?: Partial<Record<PlatformId, string>>;
  contentKind?: ContentKindFilter;
  timeRange?: '24h' | '7d' | '30d' | 'all';
  durationBucket?: 'short' | 'medium' | 'long' | 'all';
  minHotScore?: number;
  minOutlier?: number;
  minAiScore?: number;
  monetization?: MonetizationVerdict | 'all';
  studioReady?: 'all' | 'ready' | 'new_candidate';
  sortBy?: 'hotScore' | 'outlierScore' | 'vph' | 'views' | 'aiFeasibility';
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface TrendScanResult {
  ok: true;
  items: TrendVideoItem[];
  total: number;
  videoCount: number;
  textCount: number;
  page: number;
  pageSize: number;
  totalPages: number;
  platformCounts: Record<string, number>;
  providerStatuses: ProviderStatus[];
  scannedAt: string;
  fromCache: boolean;
  sessionId?: string;
  hasMore?: boolean;
  loadMorePlatforms?: ProviderCursorInfo[];
  activeRegion?: string;
  activeNicheId?: string;
  addedCount?: number;
}

export interface FormatMatchSignals {
  keywords: string[];
  hashtags: string[];
  visualStyleTags: string[];
  narrativeArchetypes: string[];
  durationRange: [number, number];
  platforms?: PlatformId[];
}

export interface ViralDnaTopicIdea {
  title: string;
  hook: string;
  angle: string;
  targetEngine: EngineId;
  targetDurationSec: number;
}

export interface ViralDnaSpec {
  id: string;
  sourceUrl: string;
  sourcePlatform: PlatformId;
  sourceTitle: string;
  analyzedAt: string;
  coreFormula: {
    hookPattern: string;
    hookDurationSec: number;
    emotionalArc: string;
    retentionBeats: string[];
    twistOrPayoff: string;
  };
  cameraAndPacing: {
    estimatedShots: number;
    avgShotSec: number;
    cameraStyle: string;
    visualLanguage: string;
  };
  castAndStaging: {
    characterCount: number;
    roles: string[];
    dialogueStyle: string;
    keyProps: string[];
  };
  aiAndMonetizationAudit: {
    aiFeasibilityPct: number;
    recommendedEngine: EngineId;
    studioReady: boolean;
    proposedNewFormatName?: string;
    monetizationVerdict: MonetizationVerdict;
    monetizationNotes: string;
    aiDisclosureRequired: boolean;
  };
  matchSignals: FormatMatchSignals;
  newTopicIdeas: ViralDnaTopicIdea[];
}

export type AiExecutionMode = 'antigravity' | 'hybrid' | 'gemini_web';

export interface TrendSettings {
  aiExecutionMode?: AiExecutionMode;
  geminiWebAutoPipeline?: boolean;
  geminiWebEnhanced?: boolean;
  geminiWebKeepOpen?: boolean;
  geminiApiKey?: string;
  geminiVisionModel?: string;
  youtubeApiKey?: string;
  redditClientId?: string;
  redditClientSecret?: string;
  douyinApiBaseUrl?: string;
  apifyToken?: string;
  autoScanMinutes?: number;
  defaultRegion?: string;
  platformRegions?: Partial<Record<PlatformId, string>>;
}
