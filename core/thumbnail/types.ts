export type ThumbnailPlatformId =
  | 'youtube_16x9'
  | 'shorts_9x16'
  | 'tiktok_9x16'
  | 'reels_9x16'
  | 'facebook_16x9'
  | 'facebook_9x16'
  | 'bilibili_16x10'
  | 'bilibili_4x3'
  | 'custom';

export type ThumbnailArchetypeId =
  | 'depth'
  | 'shock'
  | 'cinema'
  | 'arrow'
  | 'before_after'
  | 'vs'
  | 'proof'
  | 'clean';

export type ThumbnailColorPresetId = 'yellow' | 'red' | 'cyan' | 'white' | 'lime' | 'gold';

export type ThumbnailGradeId = 'none' | 'viral_pop' | 'teal_orange' | 'drama_dark' | 'clean_tech' | 'warm_cinema';

export type ThumbnailLanguage = 'vi' | 'en' | 'zh' | 'ja' | 'ko' | 'es';

export type ThumbnailTextMode = 'ai_text' | 'leave_space' | 'no_text';

export interface ThumbnailLanguageOption {
  id: ThumbnailLanguage;
  label: string;
  englishName: string;
}

export const THUMBNAIL_LANGUAGES: ThumbnailLanguageOption[] = [
  { id: 'vi', label: '🇻🇳 Tiếng Việt', englishName: 'Vietnamese' },
  { id: 'en', label: '🇺🇸 English', englishName: 'English' },
  { id: 'zh', label: '🇨🇳 中文 (Tiếng Trung)', englishName: 'Simplified Chinese' },
  { id: 'ja', label: '🇯🇵 日本語 (Tiếng Nhật)', englishName: 'Japanese' },
  { id: 'ko', label: '🇰🇷 한국어 (Tiếng Hàn)', englishName: 'Korean' },
  { id: 'es', label: '🇪🇸 Español', englishName: 'Spanish' },
];

export interface ClipStoryGridInfo {
  exists: boolean;
  file: string;
  absPath: string;
  url: string;
  sourceKind: 'recap_contact' | 'inspected_4x4' | 'stills_qa' | 'generated_grid';
  label: string;
}

export interface ThumbnailVersionItem {
  id: string;
  versionNum: number;
  label: string;
  parentId?: string | null;
  kind: 'generate' | 'ai_edit' | 'antigravity' | 'manual_export';
  file: string;
  url: string;
  promptUsed: string;
  editInstruction?: string;
  provider: string;
  model: string;
  platformId: ThumbnailPlatformId;
  width: number;
  height: number;
  language: ThumbnailLanguage;
  textMode: ThumbnailTextMode;
  caption: string;
  title: string;
  archetype: ThumbnailArchetypeId;
  isStarred: boolean;
  createdAt: string;
}

export interface SafeZoneRect {
  /** Normalized 0..1 coordinates relative to canvas W/H */
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  kind: 'danger' | 'grid_guide';
}

export interface PlatformPreset {
  id: ThumbnailPlatformId;
  label: string;
  shortLabel: string;
  width: number;
  height: number;
  aspect: string;
  orientation: 'landscape' | 'portrait' | 'square';
  maxFileBytes: number;
  recommendedFormat: 'jpg' | 'png';
  /** Safe bounding box (normalized 0..1) where text/badges should stay */
  safeBox: { x: number; y: number; w: number; h: number };
  /** Overlay zones rendered in Safe-Zone preview & checked by 0-token CTR Linter */
  overlays: SafeZoneRect[];
  noteVi: string;
}

export const PLATFORM_PRESETS: PlatformPreset[] = [
  {
    id: 'youtube_16x9',
    label: 'YouTube Long-Form (16:9)',
    shortLabel: 'YouTube 16:9',
    width: 1280,
    height: 720,
    aspect: '16:9',
    orientation: 'landscape',
    maxFileBytes: 1_950_000,
    recommendedFormat: 'jpg',
    safeBox: { x: 0.04, y: 0.06, w: 0.92, h: 0.84 },
    overlays: [
      { x: 0.82, y: 0.84, w: 0.17, h: 0.13, label: 'Thời lượng (6:17)', kind: 'danger' },
      { x: 0, y: 0.965, w: 1, h: 0.035, label: 'Thanh tiến độ', kind: 'danger' },
    ],
    noteVi: 'Chuẩn 1280×720 (<2MB). Tránh góc dưới-phải (nhãn thời lượng).',
  },
  {
    id: 'shorts_9x16',
    label: 'YouTube Shorts (9:16)',
    shortLabel: 'Shorts 9:16',
    width: 1080,
    height: 1920,
    aspect: '9:16',
    orientation: 'portrait',
    maxFileBytes: 1_950_000,
    recommendedFormat: 'jpg',
    safeBox: { x: 0.06, y: 0.12, w: 0.79, h: 0.62 },
    overlays: [
      { x: 0, y: 0, w: 1, h: 0.115, label: 'Top UI / Search', kind: 'danger' },
      { x: 0, y: 0.75, w: 1, h: 0.25, label: 'Kênh & Caption Shorts', kind: 'danger' },
      { x: 0.85, y: 0.45, w: 0.15, h: 0.30, label: 'Like / Comment', kind: 'danger' },
    ],
    noteVi: 'Giữ chữ & mặt trong khung an toàn giữa (tránh đáy 480px & mép phải 150px).',
  },
  {
    id: 'tiktok_9x16',
    label: 'TikTok Cover (9:16 + Lưới 3:4)',
    shortLabel: 'TikTok 9:16',
    width: 1080,
    height: 1920,
    aspect: '9:16',
    orientation: 'portrait',
    maxFileBytes: 2_500_000,
    recommendedFormat: 'jpg',
    safeBox: { x: 0.06, y: 0.14, w: 0.80, h: 0.61 },
    overlays: [
      { x: 0, y: 0.125, w: 1, h: 0.75, label: 'Khung lưới Profile 3:4', kind: 'grid_guide' },
      { x: 0, y: 0, w: 1, h: 0.095, label: 'Top Bar TikTok', kind: 'danger' },
      { x: 0, y: 0.77, w: 1, h: 0.23, label: 'Caption & Nhạc đáy', kind: 'danger' },
      { x: 0.86, y: 0.44, w: 0.14, h: 0.33, label: 'Tim / Share', kind: 'danger' },
    ],
    noteVi: 'Đặt tiêu đề gọn trong khung lưới 3:4 chính giữa để không bị cắt trên trang cá nhân.',
  },
  {
    id: 'reels_9x16',
    label: 'Instagram Reels (9:16 + Lưới 3:4)',
    shortLabel: 'IG Reels',
    width: 1080,
    height: 1920,
    aspect: '9:16',
    orientation: 'portrait',
    maxFileBytes: 2_500_000,
    recommendedFormat: 'jpg',
    safeBox: { x: 0.06, y: 0.14, w: 0.80, h: 0.58 },
    overlays: [
      { x: 0, y: 0.125, w: 1, h: 0.75, label: 'Khung lưới Profile 3:4', kind: 'grid_guide' },
      { x: 0, y: 0, w: 1, h: 0.10, label: 'Top Reels UI', kind: 'danger' },
      { x: 0, y: 0.73, w: 1, h: 0.27, label: 'Mô tả & Âm thanh', kind: 'danger' },
      { x: 0.86, y: 0.48, w: 0.14, h: 0.25, label: 'Action Rail', kind: 'danger' },
    ],
    noteVi: 'IG khó đổi cover sau khi đăng — giữ chữ gọn trong hộp 3:4 giữa, né đáy 500px.',
  },
  {
    id: 'facebook_16x9',
    label: 'Facebook Video (16:9)',
    shortLabel: 'FB 16:9',
    width: 1280,
    height: 720,
    aspect: '16:9',
    orientation: 'landscape',
    maxFileBytes: 2_500_000,
    recommendedFormat: 'jpg',
    safeBox: { x: 0.04, y: 0.06, w: 0.92, h: 0.84 },
    overlays: [
      { x: 0.83, y: 0.84, w: 0.16, h: 0.13, label: 'Badge thời lượng', kind: 'danger' },
    ],
    noteVi: 'Chuẩn 1280×720 cho Facebook Watch & Feed.',
  },
  {
    id: 'facebook_9x16',
    label: 'Facebook Reels (9:16)',
    shortLabel: 'FB Reels',
    width: 1080,
    height: 1920,
    aspect: '9:16',
    orientation: 'portrait',
    maxFileBytes: 2_500_000,
    recommendedFormat: 'jpg',
    safeBox: { x: 0.06, y: 0.14, w: 0.80, h: 0.68 },
    overlays: [
      { x: 0, y: 0.148, w: 1, h: 0.703, label: 'Vùng an toàn 4:5 Feed (1080×1350)', kind: 'grid_guide' },
      { x: 0, y: 0.83, w: 1, h: 0.17, label: 'Tên trang & Nút tương tác', kind: 'danger' },
      { x: 0.86, y: 0.50, w: 0.14, h: 0.33, label: 'Like / Share', kind: 'danger' },
    ],
    noteVi: 'Giữ nội dung chính trong hộp giữa 1080×1350 để hiển thị đẹp cả trên News Feed.',
  },
  {
    id: 'bilibili_16x10',
    label: 'Bilibili Cover (16:10 Chuẩn)',
    shortLabel: 'Bilibili 16:10',
    width: 1146,
    height: 717,
    aspect: '16:10',
    orientation: 'landscape',
    maxFileBytes: 4_800_000,
    recommendedFormat: 'jpg',
    safeBox: { x: 0.05, y: 0.08, w: 0.90, h: 0.80 },
    overlays: [
      { x: 0, y: 0.05, w: 1, h: 0.90, label: 'Lõi crop 16:9 chính giữa', kind: 'grid_guide' },
      { x: 0.80, y: 0.84, w: 0.19, h: 0.14, label: 'Thời lượng Bilibili', kind: 'danger' },
    ],
    noteVi: 'Chuẩn 1146×717 Bilibili. Giữ mặt & chữ trong lõi 16:9 giữa, chừa biên 5%.',
  },
  {
    id: 'bilibili_4x3',
    label: 'Bilibili Cover (4:3 Chống Crop)',
    shortLabel: 'Bilibili 4:3',
    width: 1200,
    height: 900,
    aspect: '4:3',
    orientation: 'landscape',
    maxFileBytes: 4_800_000,
    recommendedFormat: 'jpg',
    safeBox: { x: 0.05, y: 0.14, w: 0.90, h: 0.72 },
    overlays: [
      { x: 0, y: 0.125, w: 1, h: 0.75, label: 'Lõi crop 16:9 (1200×675)', kind: 'grid_guide' },
      { x: 0.80, y: 0.84, w: 0.19, h: 0.14, label: 'Thời lượng Bilibili', kind: 'danger' },
    ],
    noteVi: 'Canvas 1200×900: hiển thị nguyên vẹn cả Feed 16:9 lẫn lưới Profile 4:3.',
  },
  {
    id: 'custom',
    label: 'Tùy chỉnh kích thước (Custom W×H)',
    shortLabel: 'Tùy chỉnh',
    width: 1280,
    height: 720,
    aspect: 'custom',
    orientation: 'landscape',
    maxFileBytes: 4_800_000,
    recommendedFormat: 'jpg',
    safeBox: { x: 0.05, y: 0.06, w: 0.90, h: 0.88 },
    overlays: [],
    noteVi: 'Nhập tự do chiều rộng × chiều cao theo nền tảng bạn cần.',
  },
];

export function getPlatformPreset(id: ThumbnailPlatformId, customW?: number, customH?: number): PlatformPreset {
  const base = PLATFORM_PRESETS.find((p) => p.id === id) ?? PLATFORM_PRESETS[0];
  if (id !== 'custom') return base;
  const w = Math.max(320, Math.min(3840, Math.round(customW || base.width)));
  const h = Math.max(320, Math.min(3840, Math.round(customH || base.height)));
  return {
    ...base,
    width: w,
    height: h,
    orientation: w > h ? 'landscape' : h > w ? 'portrait' : 'square',
  };
}

export interface FrameCandidate {
  index: number;
  timeSec: number;
  file: string;
  url: string;
  score: number;
  sharpness: number;
  contrast: number;
  hasFace: boolean;
  faceAreaRatio: number;
  focalX: number;
  focalY: number;
  bottomBusyScore: number;
  topRightBusyScore: number;
  /** Ultra-short CV tag for low-token AI prompt (e.g. "closeup_face_right", "wide_car_bright") */
  tag: string;
  brightness: number;
}

export interface FrameMineResult {
  ok: boolean;
  videoFile: string;
  videoWidth: number;
  videoHeight: number;
  durationSec: number;
  suggestedPlatform: ThumbnailPlatformId;
  hasBottomSubtitleLikely: boolean;
  hasTopRightWatermarkLikely: boolean;
  cutoutEngine: 'apple_vision' | 'rembg' | 'none';
  candidates: FrameCandidate[];
}

export interface ThumbnailBet {
  id: 'A' | 'B' | 'C';
  angleLabel: string;
  frameIndex: number;
  caption: string;
  badge: string;
  archetype: ThumbnailArchetypeId;
  color: ThumbnailColorPresetId;
  suggestedTitle?: string;
  suggestedDescription?: string;
  hashtags?: string[];
  visualConcept?: string;
}

export interface ThumbnailSuggestResult {
  ok: boolean;
  bets: ThumbnailBet[];
  provider: string;
  model: string;
  tokensUsed: number;
  cached: boolean;
  language?: ThumbnailLanguage;
  warning?: string;
}

export interface ThumbnailLayerState {
  platformId: ThumbnailPlatformId;
  customWidth?: number;
  customHeight?: number;
  sourceFrameFile: string;
  remasteredFile?: string | null;
  inpaintedFile?: string | null;
  cutoutFile?: string | null;
  useRemastered?: boolean;
  useInpainted?: boolean;
  useCutoutDepth?: boolean;
  subjectRimGlow?: boolean;
  rimGlowColor?: string;
  bgBlurPx?: number;
  archetype: ThumbnailArchetypeId;
  colorPreset: ThumbnailColorPresetId;
  grade: ThumbnailGradeId;
  caption: string;
  highlightWordIndex?: number;
  badge: string;
  fontFamily: string;
  captionSizePct: number;
  captionX: number;
  captionY: number;
  captionRotateDeg: number;
  badgeX: number;
  badgeY: number;
  zoom: number;
  panX: number;
  panY: number;
  focalX: number;
  focalY: number;
  outpaintMode: 'cover' | 'blur_extend';
  autoTrimSubtitle: boolean;
  showArrow: boolean;
  arrowFromX: number;
  arrowFromY: number;
  arrowToX: number;
  arrowToY: number;
  showCircle: boolean;
  circleX: number;
  circleY: number;
  circleR: number;
  scrimOpacity: number;
}

export interface SavedThumbnailItem {
  filename: string;
  url: string;
  platformId: ThumbnailPlatformId;
  width: number;
  height: number;
  sizeBytes: number;
  caption: string;
  ctrScore: number;
  updatedAt: string;
}

export interface CtrLintIssue {
  severity: 'error' | 'warn' | 'tip';
  code: string;
  messageVi: string;
}

export interface CtrLintResult {
  score: number;
  grade: 'S' | 'A' | 'B' | 'C';
  wordCount: number;
  titleOverlapRatio: number;
  safeZoneOk: boolean;
  mobileReadableOk: boolean;
  contrastOk: boolean;
  issues: CtrLintIssue[];
}
