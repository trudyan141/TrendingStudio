/**
 * Single Source of Truth for all 19 Storytelling Styles (S0 + A1–A9 + B1–B9)
 * and 7 independent Story Modes in TrendingStudio (100% $0 Local + Skill + Code + Gemini Web Free).
 *
 * Consumed by:
 *   - Studio UI (#story-style-picker via /api/overview)
 *   - core/llm/orchestrator.ts (Narrative Bible + Art Lock + Starters)
 *   - core/threejs/world_compiler.ts + asset_painter.ts (Stage/Caption/Art Lock)
 *   - engines/threejs-2d3d/scene.html + render_pipeline.js + sub-renderers
 *   - core/llm/engine_contracts.ts (Tab 3 Manage & Edit parity)
 */

export type StoryStyleId =
  | 'S0'
  | 'A1'
  | 'A2'
  | 'A3'
  | 'A4'
  | 'A5'
  | 'A6'
  | 'A7'
  | 'A8'
  | 'A9'
  | 'B1'
  | 'B2'
  | 'B3'
  | 'B4'
  | 'B5'
  | 'B6'
  | 'B7'
  | 'B8'
  | 'B9';

export type StoryModeId =
  | 'auto'
  | 'paradox_twist'
  | 'step_explainer'
  | 'emotional_story'
  | 'satire_comedy'
  | 'horror_survival'
  | 'history_chronicle';

import { STORY_STYLE_DNA, type StoryStyleDna } from './story_style_dna.js';

export type StoryRendererMode =
  | '3d_pbr'
  | 'state_plate_25d'
  | 'flat_stage'
  | 'voxel_3d'
  | 'pixel_2d'
  | 'whiteboard_2d';

export type StoryCategoryTag = 'explainer' | 'psychology' | 'comedy' | 'thriller' | 'history' | 'story';

export interface StoryStylePostFx {
  crt?: boolean;
  filmGrain?: boolean;
  sepia?: boolean;
  noir?: boolean;
  chiaroscuro?: boolean;
  ghibliParallax?: boolean;
  bloomIntensity?: number;
  bloomThreshold?: number;
  vignetteDarkness?: number;
  saturation?: number;
  contrast?: number;
  brightness?: number;
  aoIntensity?: number;
}

export interface StoryStyleStageConfig {
  rendererMode: StoryRendererMode;
  bgHex: string;
  accentHex: string;
  secondaryHex: string;
  paperTexture?: 'none' | 'ivory' | 'warm_grain' | 'whiteboard' | 'grid_studio';
  lightingMood: string;
  rubberHoseLimbs?: boolean;
  steppedFps?: number;
  particlesPreset?: 'none' | 'ghibli_petals' | 'dust_motes' | 'amber_rain' | 'embers' | 'snow' | 'crt_static';
  postFx: StoryStylePostFx;
}

export interface StoryStyleCaptionConfig {
  preset:
    | 'default_3d'
    | 'minimal_dark'
    | 'minimal_paper'
    | 'ivory_card'
    | 'retro_tv'
    | 'noir_amber'
    | 'thriller_red'
    | 'bold_black_red'
    | 'meme_impact'
    | 'pixel_box'
    | 'whiteboard_ink'
    | 'ghibli_soft'
    | 'myth_gold';
  fontFamily: string;
  textColor: string;
  highlightColor: string;
  bgColor: string;
  borderColor?: string;
  strokeColor?: string;
}

export interface StoryStyleSpec {
  id: StoryStyleId;
  group: 'default' | 'A' | 'B';
  tier: 1 | 2 | 3;
  subGroupVi: string;
  subGroupEn: string;
  nameVi: string;
  nameEn: string;
  badgeVi: string;
  badgeEn: string;
  categoryTags: StoryCategoryTag[];
  visualTraitVi: string;
  bestForVi: string;
  shortDescEn: string;
  tooltipVi: string;
  tooltipEn: string;
  previewAsset: string;
  defaultStoryMode: Exclude<StoryModeId, 'auto'>;
  defaultCharacterStyle: 'vector_pro' | 'ai_25d' | 'ai_stickman';
  recommendedBgm: string;
  recommendedVoiceVi: string;
  recommendedVoiceEn: string;
  supportsHostLock?: boolean;
  overlapNoteVi?: string;
  startersVi: [string, string, string];
  startersEn: [string, string, string];
  narrativeBible: string;
  artDirectionLock: string;
  /** Enriched automatically from STORY_STYLE_DNA (Frozen Character DNA + Env + Negatives + Motion + Preview Prompt) */
  dna?: StoryStyleDna;
  stageConfig: StoryStyleStageConfig;
  captionStyle: StoryStyleCaptionConfig;
}

export interface StoryModeSpec {
  id: StoryModeId;
  labelVi: string;
  labelEn: string;
  beats: string[];
  pacingHint: string;
  promptRule: string;
}

export const STORY_MODES: StoryModeSpec[] = [
  {
    id: 'auto',
    labelVi: '✨ Mặc định theo phong cách',
    labelEn: '✨ Style Default',
    beats: ['hook', 'setup', 'development', 'climax', 'payoff'],
    pacingHint: 'Follow the selected visual style’s native storytelling rhythm.',
    promptRule: 'Follow the exact narrative grammar defined by the selected Story Style.',
  },
  {
    id: 'paradox_twist',
    labelVi: '⚡ Nghịch lý & Twist bất ngờ',
    labelEn: '⚡ Paradox & Twist',
    beats: ['hook', 'setup', 'twist', 'proof', 'payoff'],
    pacingHint: 'Open with a counter-intuitive paradox, escalate belief, then flip expectations with proof.',
    promptRule: 'STORY MODE = PARADOX & TWIST: Open with a surprising paradox or counter-intuitive fact in S1, build the intuitive assumption, drop a sharp reversal twist mid-story, back it with concrete visual proof (SPLIT|/CUTAWAY|), and end on a memorable punchline.',
  },
  {
    id: 'step_explainer',
    labelVi: '📐 Giải thích từng bước (Explainer)',
    labelEn: '📐 Step-by-Step Explainer',
    beats: ['hook', 'problem', 'step_1', 'step_2', 'step_3', 'takeaway'],
    pacingHint: 'Clear, structured visual breakdown with numbered metaphors, diagrams, and crisp takeaways.',
    promptRule: 'STORY MODE = STEP-BY-STEP EXPLAINER: Open with a relatable question, break the mechanism into 3–5 clear visual steps with metaphors/diagrams (CUTAWAY|/CALLOUT|), avoid forced plot twists, and finish with an actionable summary.',
  },
  {
    id: 'emotional_story',
    labelVi: '💛 Kể chuyện cảm xúc & Chữa lành',
    labelEn: '💛 Emotional & Healing Story',
    beats: ['quiet_hook', 'everyday_moment', 'quiet_conflict', 'reflection', 'warm_resolution'],
    pacingHint: 'Unrushed, warm, empathetic pacing with pauses and subtle gestures — zero loud clickbait.',
    promptRule: 'STORY MODE = EMOTIONAL STORYTELLING: Use gentle, relatable everyday observation. Let moments breathe with slower camera drift, warm visual metaphors, inner monologue, and an empathetic resonant ending. Do NOT force shock twists.',
  },
  {
    id: 'satire_comedy',
    labelVi: '😂 Hài châm biếm & Cà khịa',
    labelEn: '😂 Satire & Comedy',
    beats: ['absurd_hook', 'escalation_1', 'escalation_2', 'deadpan_turn', 'punchline'],
    pacingHint: 'Snappy comedic timing, exaggerated reactions, deadpan contrasts, and punchy callouts.',
    promptRule: 'STORY MODE = SATIRE & COMEDY: Open with an absurd everyday irony, escalate through 2–3 comedic exaggerations with expressive emotes and quick cuts, and land a sharp satirical punchline.',
  },
  {
    id: 'horror_survival',
    labelVi: '🕯️ Kinh dị, Bí ẩn & Sinh tồn',
    labelEn: '🕯️ Thriller & Survival Rules',
    beats: ['eerie_hook', 'rule_1', 'rule_2', 'danger_escalation', 'chilling_twist'],
    pacingHint: 'Tense low-key pacing, eerie rules or unexplained facts, close-up tension, and a lingering chill.',
    promptRule: 'STORY MODE = THRILLER & SURVIVAL: Establish an unsettling premise or strict survival rule-set immediately. Build claustrophobic tension with close-ups, shadows, and ominous pauses, ending on an unforgettable chilling twist or final rule.',
  },
  {
    id: 'history_chronicle',
    labelVi: '🏛️ Lịch sử & Thần thoại kể lại',
    labelEn: '🏛️ History & Myth Chronicle',
    beats: ['era_hook', 'context', 'turning_point', 'consequence', 'legacy'],
    pacingHint: 'Vivid period details, witty humanizing narration of historical figures, and lasting legacy.',
    promptRule: 'STORY MODE = HISTORY & MYTH CHRONICLE: Anchor the exact era and setting immediately, bring historical/mythic figures to life with human flaws and vivid period props, highlight the pivotal turning point, and close with the surprising modern echo.',
  },
];

export const STORY_STYLES: StoryStyleSpec[] = [
  // ==========================================================================
  // S0 — FEATURED DEFAULT (Original TrendingStudio 3D Diorama v5.6)
  // ==========================================================================
  {
    id: 'S0',
    group: 'default',
    tier: 1,
    subGroupVi: 'Mặc định gốc TrendingStudio',
    subGroupEn: 'TrendingStudio Native Default',
    nameVi: '3D Diorama Explainer (Gốc)',
    nameEn: '3D Diorama Explainer (Original)',
    badgeVi: 'Mặc định · 3D PBR · 0đ',
    badgeEn: 'Default · 3D PBR · $0',
    categoryTags: ['explainer', 'story'],
    visualTraitVi: 'Sân khấu 3D PBR có chiều sâu, bóng đổ thật, 12 Set Kit & 25 Gadget 3D + nhân vật 2D.',
    bestForVi: 'Nghịch lý, hiệu ứng ngược, giải thích cơ chế, câu chuyện bất ngờ.',
    shortDescEn: '3D PBR diorama sets with real shadows, 12 Set Kits, 25 3D gadgets & 2D characters.',
    tooltipVi: 'Dạng 2D-in-3D đặc sản v5.6 của TrendingStudio: giữ trọn 12 Set Kit, 1.172 GLB, GroundedSkybox 360° và multi-cut camera 3D. Nhịp kể sắc nét, dễ phối mọi chủ đề.',
    tooltipEn: 'Native TrendingStudio v5.6 2D-in-3D Diorama PBR stage with 12 Set Kits, 1,172 GLB models, 360° GroundedSkybox & multi-cut camera.',
    previewAsset: '/assets/story-styles/S0.webp',
    defaultStoryMode: 'paradox_twist',
    defaultCharacterStyle: 'vector_pro',
    recommendedBgm: 'cc0_curious_lofi.wav',
    recommendedVoiceVi: 'Minh Đức',
    recommendedVoiceEn: 'en-US-AndrewNeural',
    overlapNoteVi: 'Chính là dạng 2D/3D gốc hiện tại của TrendingStudio.',
    startersVi: [
      'Một nghịch lý thống kê đời thường ít ai để ý',
      'Câu chuyện hiệu ứng ngược cực gắt trong kinh doanh',
      'Vì sao thiết kế tưởng bất tiện lại cứu cả hệ thống?',
    ],
    startersEn: [
      'An everyday statistical paradox that fools almost everyone',
      'A business backfire effect that inverted the whole market',
      'Why an annoying everyday design secretly saves lives',
    ],
    narrativeBible: 'Crisp 2D-in-3D diorama storytelling: pair concrete 3D physical sets and props with sharp visual comparisons (SPLIT|, CUTAWAY|, 3D gadgets).',
    artDirectionLock: 'Bold thick black ink outlines (#111827), stylized 2D stick-figure / chibi-bean cartoon character, crisp flat cel-shading inside a rich 3D PBR diorama stage',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#0f172a',
      accentHex: '#38bdf8',
      secondaryHex: '#f59e0b',
      paperTexture: 'none',
      lightingMood: 'crisp_daylight',
      particlesPreset: 'none',
      postFx: { bloomIntensity: 0.5, bloomThreshold: 1.28, vignetteDarkness: 0.42, saturation: 0.14, contrast: 0.13, brightness: -0.02, aoIntensity: 2.35 },
    },
    captionStyle: {
      preset: 'default_3d',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#ffffff',
      highlightColor: '#fde047',
      bgColor: 'rgba(15, 23, 42, 0.78)',
      strokeColor: '#020617',
    },
  },

  // ==========================================================================
  // GROUP A — THẾ GIỚI & ĐIỆN ẢNH (A1–A9 · 100% 0đ Local + Gemini Web Free)
  // ==========================================================================
  {
    id: 'A1',
    group: 'A',
    tier: 1,
    subGroupVi: 'Tối giản & Công nghệ',
    subGroupEn: 'Minimal & Tech',
    nameVi: 'Classic Black & White',
    nameEn: 'Classic Black & White',
    badgeVi: 'Triết lý · Tối giản · 0đ',
    badgeEn: 'Philosophy · Minimal · $0',
    categoryTags: ['psychology', 'explainer'],
    visualTraitVi: 'Nền đen tuyền #050505, người que nét trắng tối giản + 1–2 màu nhấn phát sáng (tím/vàng/đỏ).',
    bestForVi: 'Triết lý sống, tâm lý học, phân tích kinh doanh, ẩn dụ thị giác.',
    shortDescEn: 'Pure black canvas, minimalist white-ink stickman & glowing accent metaphors.',
    tooltipVi: 'Tắt skybox rườm rà, tập trung 100% vào nhân vật người que nét trắng và ẩn dụ phát sáng (lồng sắt, cục pin, ngọn lửa) trên nền đen sâu. Giọng trầm điềm tĩnh + nhạc ambient.',
    tooltipEn: 'Flat pure-black stage (#050505) with crisp white-line stickman and selective glowing visual metaphors (cage, battery, spark).',
    previewAsset: '/assets/story-styles/A1.webp',
    defaultStoryMode: 'step_explainer',
    defaultCharacterStyle: 'vector_pro',
    recommendedBgm: 'cc0_cinematic_ambient.wav',
    recommendedVoiceVi: 'Thiền Tâm Đức',
    recommendedVoiceEn: 'en-US-AndrewNeural',
    startersVi: [
      'Vì sao càng cố kiểm soát mọi thứ, bạn càng thấy kiệt sức?',
      'Chiếc lồng vô hình khiến người thông minh mãi đứng yên',
      'Quy luật 1% và cách não bộ tự lừa dối về sự trì hoãn',
    ],
    startersEn: [
      'Why trying to control everything drains your mental battery',
      'The invisible cage that keeps smart people stuck in place',
      'How your brain tricks you into mistaking busyness for progress',
    ],
    narrativeBible: 'A1 CLASSIC BLACK & WHITE: Philosophical, minimalist, metaphor-driven storytelling. Use 1 strong glowing visual metaphor per scene (iron cage, battery bar, heavy boulder, glowing door) on a pure black void. Calm, insightful voiceover.',
    artDirectionLock: 'Minimalist pure white chalk/ink stick-figure lines on solid jet-black background (#050505), high contrast, single selective glowing neon accent (amber #fbbf24 or violet #a855f7), zero cluttered background',
    stageConfig: {
      rendererMode: 'flat_stage',
      bgHex: '#050505',
      accentHex: '#fbbf24',
      secondaryHex: '#a855f7',
      paperTexture: 'none',
      lightingMood: 'neon_noir',
      particlesPreset: 'dust_motes',
      postFx: { bloomIntensity: 0.85, bloomThreshold: 0.95, vignetteDarkness: 0.62, saturation: 0.05, contrast: 0.22, brightness: -0.04, aoIntensity: 0.3 },
    },
    captionStyle: {
      preset: 'minimal_dark',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#f8fafc',
      highlightColor: '#fbbf24',
      bgColor: 'rgba(5, 5, 5, 0.72)',
      borderColor: 'rgba(255,255,255,0.14)',
    },
  },
  {
    id: 'A2',
    group: 'A',
    tier: 1,
    subGroupVi: 'Tối giản & Công nghệ',
    subGroupEn: 'Minimal & Tech',
    nameVi: 'Modern Pop',
    nameEn: 'Modern Pop',
    badgeVi: 'Công nghệ · Host · 0đ',
    badgeEn: 'Tech · Host · $0',
    categoryTags: ['explainer', 'story'],
    visualTraitVi: 'Nhân vật mũ len đỏ áo vàng, studio trắng lưới mờ + kính UI màu cyan rực rỡ.',
    bestForVi: 'Review AI/công nghệ, hướng dẫn công cụ, phát triển bản thân, hành trình sáng tạo.',
    shortDescEn: 'Signature red-beanie yellow-shirt host in a crisp white studio with cyan glass UI.',
    tooltipVi: 'Hỗ trợ Khóa Nhân Vật Chủ Kênh (Host Lock Vault). Không gian studio sáng sạch kết hợp màn hình kính cyan hiện đại, nhịp cắt nhanh năng động. Nhạc upbeat bounce + giọng trẻ trung.',
    tooltipEn: 'Supports Channel Host Lock. Crisp white cyclorama grid studio with glowing cyan UI cards and energetic tech-explainer pacing.',
    previewAsset: '/assets/story-styles/A2.webp',
    defaultStoryMode: 'step_explainer',
    defaultCharacterStyle: 'vector_pro',
    recommendedBgm: 'cc0_upbeat_bounce.wav',
    recommendedVoiceVi: 'Hải Đăng',
    recommendedVoiceEn: 'en-US-BrianNeural',
    supportsHostLock: true,
    startersVi: [
      '3 thói quen dùng AI giúp bạn tiết kiệm 2 tiếng làm việc mỗi ngày',
      'Bí mật thuật toán đề xuất video ngắn năm 2026 hoạt động ra sao?',
      'Lộ trình tự học 1 kỹ năng mới từ con số 0 trong 30 ngày',
    ],
    startersEn: [
      '3 AI workflows that save 2 hours of deep work every single day',
      'How short-form recommendation algorithms actually rank your video',
      'A 30-day blueprint to learn any complex skill from scratch',
    ],
    narrativeBible: 'A2 MODERN POP: Energetic, crisp tech & self-growth creator style. Feature a consistent signature host (red beanie + yellow hoodie/shirt) interacting with floating cyan UI glass cards, checklists, and bright modern studio sets.',
    artDirectionLock: 'Crisp modern pop vector illustration, signature stylized cartoon host wearing a bright red beanie and warm yellow sweater, clean white studio grid backdrop with glowing cyan (#06b6d4) glass UI panels, vibrant saturated palette',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#f1f5f9',
      accentHex: '#06b6d4',
      secondaryHex: '#facc15',
      paperTexture: 'grid_studio',
      lightingMood: 'studio_bright',
      particlesPreset: 'none',
      postFx: { bloomIntensity: 0.45, bloomThreshold: 1.2, vignetteDarkness: 0.18, saturation: 0.22, contrast: 0.1, brightness: 0.03, aoIntensity: 1.5 },
    },
    captionStyle: {
      preset: 'default_3d',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#0f172a',
      highlightColor: '#0284c7',
      bgColor: 'rgba(255, 255, 255, 0.92)',
      borderColor: '#06b6d4',
    },
  },
  {
    id: 'A3',
    group: 'A',
    tier: 1,
    subGroupVi: 'Đời thường, Hài & Lịch sử',
    subGroupEn: 'Cozy, Comedy & History',
    nameVi: 'Prehistoric Cave',
    nameEn: 'Prehistoric Cave',
    badgeVi: 'Hài châm biếm · 0đ',
    badgeEn: 'Satire · Comedy · $0',
    categoryTags: ['comedy', 'story'],
    visualTraitVi: 'Hang động vách đá lửa trại tông đất nâu-cam, nét mực thô, người tiền sử mặc da thú.',
    bestForVi: 'Châm biếm công sở kiểu cổ đại, hài đen, truyện ngụ ngôn có twist cay.',
    shortDescEn: 'Warm earthy cave & campfire scenes with rough-ink cavemen in fur tunics.',
    tooltipVi: 'Dựng bối cảnh hang động vẽ tay tông đất nâu-cam bằng Gemini Web Free + biểu cảm cường điệu. Cực hợp châm biếm đời sống hiện đại qua lăng kính bộ lạc tiền sử.',
    tooltipEn: 'Hand-drawn earthy ochre cave panoramas + rough-ink caveman cast. Perfect for workplace satire and dark-comedy fables.',
    previewAsset: '/assets/story-styles/A3.webp',
    defaultStoryMode: 'satire_comedy',
    defaultCharacterStyle: 'ai_25d',
    recommendedBgm: 'cc0_pizzicato_playful.wav',
    recommendedVoiceVi: 'Adam bựa',
    recommendedVoiceEn: 'en-US-GuyNeural',
    startersVi: [
      'Người tiền sử đi họp KPI cuối tháng với tù trưởng thì sẽ ra sao?',
      'Bí mật người đầu tiên phát minh ra lửa nhưng bị bộ lạc chê vô dụng',
      'Tại sao tổ tiên săn voi ma mút ít stress hơn dân văn phòng ngồi điều hòa?',
    ],
    startersEn: [
      'What a caveman monthly KPI review with the tribe chief looks like',
      'The caveman who invented fire and got rejected by the tribe committee',
      'Why hunting mammoths was less stressful than modern office emails',
    ],
    narrativeBible: 'A3 PREHISTORIC CAVE: Satirical Stone-Age comedy. Contrast modern absurdities (deadlines, meetings, status anxiety) with cavemen holding stone tablets, mammoth spears, and campfire politics. Exaggerated deadpan reactions.',
    artDirectionLock: 'Rough hand-inked prehistoric cartoon illustration, warm earthy ochre, terracotta brown and flickering campfire orange palette, caveman characters wearing spotted fur tunics with wild hair and exaggerated comedic expressions, textured stone cave wall background',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#2b1810',
      accentHex: '#f97316',
      secondaryHex: '#d97706',
      paperTexture: 'warm_grain',
      lightingMood: 'warm_sunset',
      particlesPreset: 'embers',
      postFx: { bloomIntensity: 0.55, bloomThreshold: 1.15, vignetteDarkness: 0.52, saturation: 0.16, contrast: 0.16, brightness: -0.02, aoIntensity: 2.1 },
    },
    captionStyle: {
      preset: 'default_3d',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#fef3c7',
      highlightColor: '#fb923c',
      bgColor: 'rgba(43, 24, 16, 0.86)',
      borderColor: '#d97706',
    },
  },
  {
    id: 'A4',
    group: 'A',
    tier: 1,
    subGroupVi: 'Đời thường, Hài & Lịch sử',
    subGroupEn: 'Cozy, Comedy & History',
    nameVi: 'Cozy Storytelling',
    nameEn: 'Cozy Storytelling',
    badgeVi: 'Cảm xúc · Chữa lành · 0đ',
    badgeEn: 'Emotional · Cozy · $0',
    categoryTags: ['story', 'psychology'],
    visualTraitVi: 'Quán cà phê góc phố, sân ga, phòng ngủ chiều tà màu ấm dịu, nhịp camera chậm rãi.',
    bestForVi: 'Cảm xúc đời thường, tình yêu, tình bạn, áp lực 3h sáng, chữa lành đồng cảm.',
    shortDescEn: 'Warm golden-hour cafes, quiet train stations & gentle, empathetic pacing.',
    tooltipVi: 'Không ép twist sốc. Ưu tiên ánh sáng chiều vàng ấm, nhịp lia máy chậm, nhạc Lo-fi dịu và giọng kể nhẹ nhàng để người xem thấy chính mình trong câu chuyện.',
    tooltipEn: 'Golden-hour warm lighting, slow camera drift, cozy everyday backdrops and empathetic narration without forced shock twists.',
    previewAsset: '/assets/story-styles/A4.webp',
    defaultStoryMode: 'emotional_story',
    defaultCharacterStyle: 'ai_25d',
    recommendedBgm: 'cc0_curious_lofi.wav',
    recommendedVoiceVi: 'Ngọc Huyền',
    recommendedVoiceEn: 'en-US-AriaNeural',
    startersVi: [
      'Cảm giác đứng ở sân ga 7 giờ tối và nhận ra mình đã trưởng thành',
      'Tại sao những tin nhắn lúc 2 giờ sáng luôn thật lòng hơn ban ngày?',
      'Quán cà phê nhỏ nơi hai người lạ chỉ gật đầu chào suốt 3 năm',
    ],
    startersEn: [
      'Standing on a quiet 7 PM train platform realizing you finally grew up',
      'Why 2 AM text messages are always more honest than daytime talks',
      'The tiny corner cafe where two strangers silently nodded for 3 years',
    ],
    narrativeBible: 'A4 COZY STORYTELLING: Warm slice-of-life emotional narrative. Focus on tiny human details (steam from a coffee mug, rain on bus glass, glowing phone at midnight). Slow, gentle camera moves and comforting reflection.',
    artDirectionLock: 'Cozy warm pastel storybook illustration, golden-hour amber and soft peach lighting, gentle ink outlines, comforting slice-of-life everyday backdrops (corner cafe, rain-streaked window, warm bedroom lamp), soft atmospheric depth',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#2c1e16',
      accentHex: '#f59e0b',
      secondaryHex: '#fda4af',
      paperTexture: 'warm_grain',
      lightingMood: 'golden_hour',
      particlesPreset: 'dust_motes',
      postFx: { bloomIntensity: 0.6, bloomThreshold: 1.15, vignetteDarkness: 0.34, saturation: 0.12, contrast: 0.06, brightness: 0.02, aoIntensity: 1.8 },
    },
    captionStyle: {
      preset: 'ivory_card',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#451a03',
      highlightColor: '#c2410c',
      bgColor: 'rgba(255, 251, 235, 0.92)',
      borderColor: '#f59e0b',
    },
  },
  {
    id: 'A5',
    group: 'A',
    tier: 1,
    subGroupVi: 'Đời thường, Hài & Lịch sử',
    subGroupEn: 'Cozy, Comedy & History',
    nameVi: 'Historical Cartoon',
    nameEn: 'Historical Cartoon',
    badgeVi: 'Lịch sử · Cổ trang · 0đ',
    badgeEn: 'History · Period · $0',
    categoryTags: ['history', 'comedy'],
    visualTraitVi: 'Đầu tròn trắng viền mực đậm, trang phục & kiến trúc chuẩn thời đại (Edo, Ai Cập, Việt Nam).',
    bestForVi: 'Lịch sử thế giới hài hước, đời sống cổ nhân, văn minh kỳ thú, nhân vật lịch sử.',
    shortDescEn: 'Bold-ink round-head cartoon figures in period-accurate historical worlds.',
    tooltipVi: 'Kết hợp kiến trúc cổ đại vẽ từ Gemini Web Free với nhân vật hoạt hình dễ thương mặc đúng trang phục thời đại. Kể lịch sử duyên dáng, dễ hiểu, không khô khan.',
    tooltipEn: 'Period-accurate historical panoramas (Edo Japan, Ancient Egypt, Rome, Vietnam) paired with expressive bold-ink cartoon characters.',
    previewAsset: '/assets/story-styles/A5.webp',
    defaultStoryMode: 'history_chronicle',
    defaultCharacterStyle: 'ai_25d',
    recommendedBgm: 'cc0_story_marimba.wav',
    recommendedVoiceVi: 'Minh Đức',
    recommendedVoiceEn: 'en-GB-RyanNeural',
    startersVi: [
      'Một ngày làm việc bình thường của người thợ xây Kim Tự Tháp Ai Cập',
      'Người Nhật thời Edo đã giải quyết rác thải đô thị thông minh thế nào?',
      'Vì sao các vị vua La Mã cổ đại lại sợ... một bát súp muối?',
    ],
    startersEn: [
      'A surprisingly normal workday for an Ancient Egyptian pyramid builder',
      'How Edo-period Japan achieved nearly 100% zero-waste city recycling',
      'The bizarre historical reason Roman generals feared a spilled salt bowl',
    ],
    narrativeBible: 'A5 HISTORICAL CARTOON: Witty, vivid historical storytelling. Ground every scene in accurate period architecture, clothing, and daily tools, while humanizing historical figures with relatable humor and clear cause-and-effect.',
    artDirectionLock: 'Charming historical cartoon illustration, crisp bold black ink outlines, round white expressive cartoon heads paired with authentic period-accurate costumes and painted historical architecture, rich parchment-warm daylight palette',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#272017',
      accentHex: '#d97706',
      secondaryHex: '#b91c1c',
      paperTexture: 'warm_grain',
      lightingMood: 'crisp_daylight',
      particlesPreset: 'dust_motes',
      postFx: { bloomIntensity: 0.4, bloomThreshold: 1.3, vignetteDarkness: 0.36, saturation: 0.14, contrast: 0.12, brightness: 0.0, aoIntensity: 2.0 },
    },
    captionStyle: {
      preset: 'myth_gold',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#fef3c7',
      highlightColor: '#fbbf24',
      bgColor: 'rgba(28, 25, 23, 0.88)',
      borderColor: '#d97706',
    },
  },
  {
    id: 'A6',
    group: 'A',
    tier: 1,
    subGroupVi: 'Noir & Hoạt hình cổ điển',
    subGroupEn: 'Noir & Classic Animation',
    nameVi: 'Amber Noir',
    nameEn: 'Amber Noir',
    badgeVi: 'Bí ẩn · Điện ảnh · 0đ',
    badgeEn: 'Noir · Mystery · $0',
    categoryTags: ['thriller', 'story'],
    visualTraitVi: 'Nền xanh đen #090d16 đổ bóng sâu + ánh đèn đường vàng hổ phách, nhân vật hoodie cam.',
    bestForVi: 'Kịch bản "Nếu như..." (What-if), ngụ ngôn hiện đại, trinh thám nhẹ, bí ẩn bất ngờ.',
    shortDescEn: 'Deep midnight-blue shadows, amber streetlights, orange hoodie & slow cinema angles.',
    tooltipVi: 'Dùng lighting Noir tương phản cao + bloom đèn vàng hổ phách trên nền đêm sâu. Phù hợp giọng kể trầm chậm, kịch bản bí ẩn và giả thuyết What-if.',
    tooltipEn: 'High-contrast Neo-Noir lighting with selective amber (#f59e0b) streetlamp glow against midnight blue (#090d16).',
    previewAsset: '/assets/story-styles/A6.webp',
    defaultStoryMode: 'horror_survival',
    defaultCharacterStyle: 'ai_25d',
    recommendedBgm: 'cc0_cinematic_ambient.wav',
    recommendedVoiceVi: 'Thiền Tâm Đức',
    recommendedVoiceEn: 'en-US-AndrewNeural',
    startersVi: [
      'Nếu toàn bộ đồng hồ trên Trái Đất đột ngột dừng lại đúng 3 phút thì sao?',
      'Bí ẩn căn phòng số 404 không có trên sơ đồ tòa nhà',
      'Điều gì xảy ra nếu bạn là người duy nhất còn nhớ ngày hôm qua?',
    ],
    startersEn: [
      'What if every clock on Earth froze for exactly 3 minutes tonight?',
      'The mystery of Room 404 that does not exist on the building blueprint',
      'What happens when you are the only person who remembers yesterday?',
    ],
    narrativeBible: 'A6 AMBER NOIR: Atmospheric neo-noir mystery & what-if storytelling. Build intrigue with moody urban nightscapes, pools of amber light in deep navy shadow, slow deliberate camera pushes, and sharp investigative clues.',
    artDirectionLock: 'Atmospheric neo-noir 2D-in-3D illustration, deep midnight navy shadows (#090d16), selective glowing amber streetlamp highlights (#f59e0b), protagonist in burnt-orange hoodie, rain-slicked reflections, moody cinematic chiaroscuro',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#090d16',
      accentHex: '#f59e0b',
      secondaryHex: '#38bdf8',
      paperTexture: 'none',
      lightingMood: 'neon_noir',
      particlesPreset: 'amber_rain',
      postFx: { noir: true, bloomIntensity: 0.9, bloomThreshold: 1.0, vignetteDarkness: 0.68, saturation: -0.08, contrast: 0.24, brightness: -0.06, aoIntensity: 2.6 },
    },
    captionStyle: {
      preset: 'noir_amber',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#f8fafc',
      highlightColor: '#f59e0b',
      bgColor: 'rgba(9, 13, 22, 0.86)',
      borderColor: '#f59e0b',
    },
  },
  {
    id: 'A7',
    group: 'A',
    tier: 2,
    subGroupVi: 'Noir & Hoạt hình cổ điển',
    subGroupEn: 'Noir & Classic Animation',
    nameVi: 'Rubber Hose Animation',
    nameEn: 'Rubber Hose 1930s',
    badgeVi: 'Cổ điển 1930s · Bezier · 0đ',
    badgeEn: '1930s Vintage · Bezier · $0',
    categoryTags: ['comedy', 'history'],
    visualTraitVi: 'Hoạt hình thập niên 1930 kiểu Cuphead: tay chân cong ống cao su, nhiễu phim & tông sepia.',
    bestForVi: 'Châm biếm cổ điển, truyện vui nhịp nhún nhảy, lịch sử công nghiệp/tài chính kỳ lạ.',
    shortDescEn: '1930s vintage cartoon style with curved Bezier rubber-hose limbs, sepia & film grain.',
    tooltipVi: 'Module Nhóm 2: Rig tay chân cong Bezier không khớp khuỷu + nhịp hoạt hình stepped 12fps + shader Film Grain & Sepia cổ điển chạy 100% local 0đ.',
    tooltipEn: 'Tier-2 procedural Bezier noodle limbs + stepped 12fps bounce cadence + vintage sepia & film grain post-FX (100% local $0).',
    previewAsset: '/assets/story-styles/A7.webp',
    defaultStoryMode: 'satire_comedy',
    defaultCharacterStyle: 'vector_pro',
    recommendedBgm: 'cc0_pizzicato_playful.wav',
    recommendedVoiceVi: 'Quang Sơn',
    recommendedVoiceEn: 'en-US-GuyNeural',
    startersVi: [
      'Cơn sốt hoa Tulip 1637: Khi 1 củ hoa đắt bằng cả căn biệt thự',
      'Ông chủ nhà máy thập niên 1930 và phát minh khiến công nhân bật ngửa',
      'Chuyện thật như đùa về người đàn ông bán tháp Eiffel... tận 2 lần',
    ],
    startersEn: [
      'Tulip Mania 1637: When a single flower bulb cost a whole mansion',
      'The 1930s factory boss whose bizarre invention backfired hilariously',
      'The true story of the conman who sold the Eiffel Tower twice',
    ],
    narrativeBible: 'A7 RUBBER HOSE 1930s: Vintage Fleischer/Cuphead era whimsy & irony. Bouncy, musical, theatrical narration with exaggerated slapstick props, old-timey title cards, and ironic twist endings.',
    artDirectionLock: '1930s vintage rubber-hose cartoon aesthetic (Cuphead / Fleischer style), pie-cut eyes, white gloves, curved elastic noodle limbs, warm sepia cream and faded ink palette, matte painted vintage backdrop with subtle film grain',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#2c241b',
      accentHex: '#d4a373',
      secondaryHex: '#f4ecd8',
      paperTexture: 'warm_grain',
      lightingMood: 'warm_sunset',
      rubberHoseLimbs: true,
      steppedFps: 12,
      particlesPreset: 'dust_motes',
      postFx: { filmGrain: true, sepia: true, bloomIntensity: 0.25, bloomThreshold: 1.35, vignetteDarkness: 0.58, saturation: -0.32, contrast: 0.18, brightness: -0.02, aoIntensity: 1.4 },
    },
    captionStyle: {
      preset: 'ivory_card',
      fontFamily: '"Georgia", "Be Vietnam Pro", serif',
      textColor: '#292018',
      highlightColor: '#9a3412',
      bgColor: 'rgba(244, 236, 216, 0.94)',
      borderColor: '#443527',
    },
  },
  {
    id: 'A8',
    group: 'A',
    tier: 2,
    subGroupVi: 'Ghibli & Thế giới Khối 3D',
    subGroupEn: 'Ghibli & 3D Voxel World',
    nameVi: 'Studio Ghibli',
    nameEn: 'Studio Ghibli Gouache',
    badgeVi: 'Gouache Parallax · 0đ',
    badgeEn: 'Gouache Parallax · $0',
    categoryTags: ['story', 'psychology'],
    visualTraitVi: 'Nền màu bột gouache tách lớp parallax, bóng xanh lam, mây trôi & cánh hoa nắng bay.',
    bestForVi: 'Chuyện cổ tích hiện đại, tuổi thơ, thiên nhiên, hành trình chữa lành giàu chất thơ.',
    shortDescEn: 'Lush gouache multi-layer parallax skies, drifting clouds, sunbeams & fluttering petals.',
    tooltipVi: 'Module Nhóm 2 (0đ không cần Veo): Đa lớp Gouache Parallax vẽ từ Gemini Web Free + hệ thống hạt nắng/cánh hoa bay + đung đưa lá bằng code local.',
    tooltipEn: 'Tier-2 $0 Local Gouache Multi-Layer Parallax (Gemini Web painted layers) + drifting clouds, swaying foliage & floating petal particles.',
    previewAsset: '/assets/story-styles/A8.webp',
    defaultStoryMode: 'emotional_story',
    defaultCharacterStyle: 'ai_25d',
    recommendedBgm: 'cc0_curious_lofi.wav',
    recommendedVoiceVi: 'Thùy Dung',
    recommendedVoiceEn: 'en-US-EmmaNeural',
    startersVi: [
      'Mùa hè năm 10 tuổi bên chuyến tàu chạy dọc bờ biển không bao giờ quên',
      'Khu rừng nhỏ sau nhà và bài học dịu dàng về sự chậm lại',
      'Nếu gió mùa hạ biết nói, nó sẽ kể gì về những ước mơ ta từng bỏ quên?',
    ],
    startersEn: [
      'The unforgettable summer of age 10 beside a coastal train line',
      'The hidden cedar forest behind grandma’s house and the art of slowing down',
      'What the summer breeze remembers about the dreams we left behind',
    ],
    narrativeBible: 'A8 STUDIO GHIBLI: Poetic, wonder-filled pastoral storytelling. Celebrate nature, sky, wind, quiet kitchens, and gentle personal growth. Unhurried rhythm with lush visual breathers.',
    artDirectionLock: 'Hand-painted Studio Ghibli inspired gouache background art, lush emerald meadows, billowing cumulus clouds, soft cobalt-blue cast shadows, warm sunlit rim light, clean flat cel-shaded cartoon character with expressive dot eyes',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#87ceeb',
      accentHex: '#10b981',
      secondaryHex: '#fde047',
      paperTexture: 'none',
      lightingMood: 'golden_hour',
      particlesPreset: 'ghibli_petals',
      postFx: { ghibliParallax: true, bloomIntensity: 0.65, bloomThreshold: 1.12, vignetteDarkness: 0.22, saturation: 0.24, contrast: 0.08, brightness: 0.04, aoIntensity: 1.2 },
    },
    captionStyle: {
      preset: 'ghibli_soft',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#ffffff',
      highlightColor: '#fef08a',
      bgColor: 'rgba(15, 58, 52, 0.72)',
      borderColor: 'rgba(254, 240, 138, 0.45)',
    },
  },
  {
    id: 'A9',
    group: 'A',
    tier: 2,
    subGroupVi: 'Ghibli & Thế giới Khối 3D',
    subGroupEn: 'Ghibli & 3D Voxel World',
    nameVi: 'Voxel Sandbox',
    nameEn: 'Voxel Sandbox 3D',
    badgeVi: 'Khối 3D Thật · 0đ',
    badgeEn: 'True 3D Voxel · $0',
    categoryTags: ['explainer', 'story', 'comedy'],
    visualTraitVi: 'Thế giới khối lập phương 3D thật (Minecraft-style), nhân vật đầu khối vuông xoay camera 360°.',
    bestForVi: 'Giải thích kinh tế/hệ thống, sinh tồn xây dựng, khoa học mô phỏng, chuyện game.',
    shortDescEn: 'True Three.js InstancedMesh 3D voxel worlds & blocky characters with 360° camera.',
    tooltipVi: 'Module Nhóm 2: Dựng 100% thế giới Voxel 3D thật bằng Three.js InstancedMesh (voxel_builder.js) — cây, nhà, địa hình, nấm phát sáng & nhân vật đầu khối vuông mượt 30fps.',
    tooltipEn: 'Tier-2 native Three.js InstancedMesh voxel world builder + blocky voxel character rig with full 360° camera choreography.',
    previewAsset: '/assets/story-styles/A9.webp',
    defaultStoryMode: 'step_explainer',
    defaultCharacterStyle: 'vector_pro',
    recommendedBgm: 'cc0_story_marimba.wav',
    recommendedVoiceVi: 'Hải Đăng',
    recommendedVoiceEn: 'en-US-BrianNeural',
    startersVi: [
      'Mô phỏng 100 người trên đảo hoang tự lập nền kinh tế chỉ từ 10 đồng xu',
      'Tại sao xây càng nhiều đường cao tốc thì kẹt xe lại càng nặng hơn?',
      'Hành trình sống sót 7 ngày trong thế giới khối chỉ với 1 chiếc rìu gỗ',
    ],
    startersEn: [
      'Simulating 100 islanders building an economy from just 10 gold coins',
      'Why adding more highway lanes actually makes city traffic worse',
      'Surviving 7 days in a voxel wilderness with nothing but a wooden axe',
    ],
    narrativeBible: 'A9 VOXEL SANDBOX: Playful 3D simulation & sandbox storytelling. Treat every concept (economy, traffic, survival, architecture) as a tangible blocky world where blocks stack, glow, and transform before the viewer’s eyes.',
    artDirectionLock: 'Vibrant 3D voxel sandbox aesthetic, crisp matte cubic blocks, blocky square-head stylized character with crisp pixel-block eyes and thin dark limbs, glowing voxel lanterns and stylized cubic trees, bright crisp daylight',
    stageConfig: {
      rendererMode: 'voxel_3d',
      bgHex: '#7dd3fc',
      accentHex: '#22c55e',
      secondaryHex: '#f59e0b',
      paperTexture: 'none',
      lightingMood: 'crisp_daylight',
      particlesPreset: 'dust_motes',
      postFx: { bloomIntensity: 0.45, bloomThreshold: 1.25, vignetteDarkness: 0.24, saturation: 0.2, contrast: 0.12, brightness: 0.02, aoIntensity: 2.2 },
    },
    captionStyle: {
      preset: 'default_3d',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#ffffff',
      highlightColor: '#4ade80',
      bgColor: 'rgba(15, 23, 42, 0.84)',
      borderColor: '#22c55e',
    },
  },

  // ==========================================================================
  // GROUP B — ĐỒ HỌA & GIẢI THÍCH 2D (B1–B9 · 100% 0đ Local + Gemini Web Free)
  // ==========================================================================
  {
    id: 'B1',
    group: 'B',
    tier: 1,
    subGroupVi: 'Vẽ tay & Tâm lý',
    subGroupEn: 'Hand-Drawn & Psychology',
    nameVi: 'Minimal Line Art',
    nameEn: 'Minimal Line Art',
    badgeVi: 'Giáo dục · Giấy trắng · 0đ',
    badgeEn: 'Education · Paper · $0',
    categoryTags: ['explainer', 'psychology'],
    visualTraitVi: 'Nền giấy trắng ngà #faf8f5, nét vẽ tay tối giản + tiêu đề lớn sắc nét & đạo cụ màu nhấn.',
    bestForVi: 'Giải thích kiến thức YouTube, kỹ năng làm việc, học tập, giới thiệu sản phẩm.',
    shortDescEn: 'Clean ivory paper stage, crisp hand-drawn line art, bold headings & color-pop props.',
    tooltipVi: 'Stage phẳng nền giấy trắng ngà sạch mắt kiểu kênh YouTube Explainer hàng triệu view. Tập trung vào chữ tiêu đề lớn và 1–2 đạo cụ màu nhấn xuất hiện đúng nhịp thoại.',
    tooltipEn: 'Clean ivory-paper flat stage (#faf8f5) with minimal line-art stickman, crisp editorial typography and selective color-pop props.',
    previewAsset: '/assets/story-styles/B1.webp',
    defaultStoryMode: 'step_explainer',
    defaultCharacterStyle: 'vector_pro',
    recommendedBgm: 'cc0_curious_lofi.wav',
    recommendedVoiceVi: 'Minh Đức',
    recommendedVoiceEn: 'en-US-AndrewNeural',
    startersVi: [
      'Kỹ thuật Feynman: Cách học bất kỳ môn khó nào trong 15 phút',
      'Tại sao ghi chép càng đẹp bạn lại càng dễ quên kiến thức?',
      '3 nguyên tắc quản lý thời gian của người làm ít mà hiệu quả gấp đôi',
    ],
    startersEn: [
      'The Feynman Technique: Master any complex subject in 15 minutes',
      'Why taking overly neat notes actually makes you forget faster',
      '3 time-management rules used by people who work half the hours',
    ],
    narrativeBible: 'B1 MINIMAL LINE ART: Clean, authoritative YouTube educational explainer. Keep framing airy on warm ivory paper, use crisp CALLOUT| headings for each key concept, and pair each point with 1 memorable color-accented prop.',
    artDirectionLock: 'Minimalist clean black-ink line art on warm ivory paper (#faf8f5), expressive simple stickman character, only 1–2 bright color-pop accent props (amber lightbulb, blue notebook), clean editorial whitespace',
    stageConfig: {
      rendererMode: 'flat_stage',
      bgHex: '#faf8f5',
      accentHex: '#2563eb',
      secondaryHex: '#f59e0b',
      paperTexture: 'ivory',
      lightingMood: 'studio_bright',
      particlesPreset: 'none',
      postFx: { bloomIntensity: 0.15, bloomThreshold: 1.4, vignetteDarkness: 0.14, saturation: 0.08, contrast: 0.08, brightness: 0.02, aoIntensity: 0.2 },
    },
    captionStyle: {
      preset: 'minimal_paper',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#111827',
      highlightColor: '#2563eb',
      bgColor: 'rgba(250, 248, 245, 0.94)',
      borderColor: '#cbd5e1',
    },
  },
  {
    id: 'B2',
    group: 'B',
    tier: 1,
    subGroupVi: 'Vẽ tay & Tâm lý',
    subGroupEn: 'Hand-Drawn & Psychology',
    nameVi: 'Colorful Hand-Drawn',
    nameEn: 'Colorful Hand-Drawn',
    badgeVi: 'Tâm lý · Pastel · 0đ',
    badgeEn: 'Psychology · Pastel · $0',
    categoryTags: ['psychology', 'story'],
    visualTraitVi: 'Nét mực mảnh, màu nước/sáp pastel êm dịu, phụ đề giấy kem + nhiều cảnh ẩn dụ trữ tình.',
    bestForVi: 'Tâm lý học đời thường, mất ngủ, trì hoãn, nghiện điện thoại, thói quen hàng ngày.',
    shortDescEn: 'Soft pastel watercolor/crayon hand-drawn look with ivory subtitle cards & poetic metaphors.',
    tooltipVi: 'Lấy cảm hứng từ @PsychToonsHQ: kết hợp nền giấy kem ấm, nét màu pastel êm dịu và nhiều CUTAWAY| ẩn dụ (thuyền giấy, đồng hồ 3:07 AM) giúp giữ chân người xem lâu.',
    tooltipEn: 'PsychToons-inspired soft pastel hand-drawn art on warm cream paper with poetic CUTAWAY| metaphors and ivory caption cards.',
    previewAsset: '/assets/story-styles/B2.webp',
    defaultStoryMode: 'emotional_story',
    defaultCharacterStyle: 'ai_25d',
    recommendedBgm: 'cc0_curious_lofi.wav',
    recommendedVoiceVi: 'Ngọc Huyền',
    recommendedVoiceEn: 'en-US-AvaNeural',
    startersVi: [
      'Tại sao bạn luôn tỉnh táo nhất vào đúng 3 giờ 07 phút sáng?',
      'Hội chứng "trả thù thức khuya": Khi ban đêm là lúc duy nhất bạn được sống cho mình',
      '5 dấu hiệu âm thầm cho thấy bạn đang mệt mỏi cảm xúc chứ không phải lười',
    ],
    startersEn: [
      'Why your brain suddenly wakes up with 100 ideas at 3:07 AM',
      'Revenge Bedtime Procrastination: Why night feels like your only freedom',
      '5 quiet signs you are emotionally exhausted, not actually lazy',
    ],
    narrativeBible: 'B2 COLORFUL HAND-DRAWN: Empathetic psychology explainer. Blend soft pastel hand-drawn characters with lyrical CUTAWAY| visual metaphors (paper boat drifting, glowing 3:07 AM phone, tangled yarn brain). Gentle, validating tone.',
    artDirectionLock: 'Soft colorful hand-drawn watercolor and colored-pencil illustration on warm cream ivory paper (#fdf8ee), delicate dark-brown ink outlines, soothing pastel sage, sky blue and muted peach tones, gentle storybook warmth',
    stageConfig: {
      rendererMode: 'flat_stage',
      bgHex: '#fdf8ee',
      accentHex: '#0d9488',
      secondaryHex: '#f472b6',
      paperTexture: 'ivory',
      lightingMood: 'golden_hour',
      particlesPreset: 'dust_motes',
      postFx: { bloomIntensity: 0.25, bloomThreshold: 1.35, vignetteDarkness: 0.16, saturation: 0.16, contrast: 0.04, brightness: 0.02, aoIntensity: 0.25 },
    },
    captionStyle: {
      preset: 'ivory_card',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#1f2937',
      highlightColor: '#0d9488',
      bgColor: 'rgba(255, 251, 240, 0.95)',
      borderColor: '#d6cbb8',
    },
  },
  {
    id: 'B3',
    group: 'B',
    tier: 1,
    subGroupVi: 'TV Cổ điển & Sinh tồn',
    subGroupEn: 'Retro TV & Thriller',
    nameVi: 'Retro TV',
    nameEn: 'Retro TV 3AM',
    badgeVi: 'CRT Scanline · Bí ẩn · 0đ',
    badgeEn: 'CRT Scanline · Weird · $0',
    categoryTags: ['thriller', 'explainer'],
    visualTraitVi: 'Màn hình TV tối có sọc quét CRT Scanlines + Vignette cong, nhân vật trắng phát sáng nhẹ.',
    bestForVi: 'Khoa học kỳ lạ, hành vi động vật dị thường, sự thật rùng rợn nhẹ lúc 3 giờ sáng.',
    shortDescEn: 'Dark retro CRT television screen with scanlines, phosphor glow & eerie late-night facts.',
    tooltipVi: 'Chạy shader CRT Scanlines + Phosphor Bloom + Vignette cong trực tiếp trên GPU local. Cực cuốn cho chủ đề khoa học dị thường, không gian sâu và bí ẩn đại dương.',
    tooltipEn: 'Real-time GPU CRT Scanlines + subtle phosphor bloom + curved screen vignette for eerie late-night science & animal facts.',
    previewAsset: '/assets/story-styles/B3.webp',
    defaultStoryMode: 'horror_survival',
    defaultCharacterStyle: 'vector_pro',
    recommendedBgm: 'cc0_cinematic_ambient.wav',
    recommendedVoiceVi: 'Thiền Tâm Đức',
    recommendedVoiceEn: 'en-US-AndrewNeural',
    startersVi: [
      'Loài sinh vật dưới đáy biển có thể sống bất tử bằng cách tự "tua ngược" tuổi',
      '3 âm thanh kỳ lạ dưới đại dương mà khoa học vẫn chưa giải thích nổi',
      'Sự thật rùng mình về giấc mơ lặp lại lúc 3 giờ sáng',
    ],
    startersEn: [
      'The deep-sea creature that escapes death by reversing its own age',
      '3 eerie ocean sounds recorded at 4,000m that still baffle scientists',
      'The strange neuroscience behind waking up at exactly 3:00 AM',
    ],
    narrativeBible: 'B3 RETRO TV: Late-night 3AM analog broadcast vibe. Deliver eerie scientific curiosities and uncanny facts in a calm, hypnotic deadpan voice against glowing white figures on a dark CRT tube.',
    artDirectionLock: 'Retro late-night CRT television graphic aesthetic, deep phosphor-black screen (#080c10), crisp glowing off-white minimal character & diagrams with soft cyan-green CRT phosphor bloom, analog scanline texture',
    stageConfig: {
      rendererMode: 'flat_stage',
      bgHex: '#080c10',
      accentHex: '#67e8f9',
      secondaryHex: '#e2e8f0',
      paperTexture: 'none',
      lightingMood: 'neon_noir',
      particlesPreset: 'crt_static',
      postFx: { crt: true, filmGrain: true, bloomIntensity: 0.95, bloomThreshold: 0.9, vignetteDarkness: 0.72, saturation: -0.15, contrast: 0.24, brightness: -0.04, aoIntensity: 0.2 },
    },
    captionStyle: {
      preset: 'retro_tv',
      fontFamily: '"JetBrains Mono", "Courier New", monospace',
      textColor: '#e2e8f0',
      highlightColor: '#67e8f9',
      bgColor: 'rgba(8, 12, 16, 0.84)',
      borderColor: 'rgba(103, 232, 249, 0.4)',
    },
  },
  {
    id: 'B4',
    group: 'B',
    tier: 1,
    subGroupVi: 'TV Cổ điển & Sinh tồn',
    subGroupEn: 'Retro TV & Thriller',
    nameVi: 'Survival Thriller',
    nameEn: 'Survival Thriller',
    badgeVi: 'Sinh tồn · Tương phản · 0đ',
    badgeEn: 'Survival · Tense · $0',
    categoryTags: ['thriller', 'story'],
    visualTraitVi: 'Ánh sáng nửa sáng nửa tối (Chiaroscuro), cận mặt căng thẳng, bóng đen đe dọa & nhấn đỏ.',
    bestForVi: 'Quy tắc sinh tồn (Survival Rules), truyền thuyết đô thị, thoát hiểm thảm họa, kinh dị twist.',
    shortDescEn: 'High-contrast chiaroscuro shadows, tense close-ups & urgent crimson alert callouts.',
    tooltipVi: 'Đèn Chiaroscuro tương phản gắt + góc máy cận mặt + chuyển cảnh dứt khoát. Gợi ý giọng kể trầm kịch tính và nhạc nền căng thẳng.',
    tooltipEn: 'Stark chiaroscuro lighting, tight close-ups, looming shadow silhouettes & crimson warning callouts for survival rules and thrillers.',
    previewAsset: '/assets/story-styles/B4.webp',
    defaultStoryMode: 'horror_survival',
    defaultCharacterStyle: 'ai_25d',
    recommendedBgm: 'cc0_cinematic_ambient.wav',
    recommendedVoiceVi: 'Thiền Tâm Đức',
    recommendedVoiceEn: 'en-US-AndrewNeural',
    startersVi: [
      '5 quy tắc sống còn nếu thang máy bất ngờ rơi tự do lúc 2 giờ sáng',
      'Đừng bao giờ mở cửa nếu nghe thấy 3 tiếng gõ chậm ở tầng hầm',
      'Cách thoát khỏi dòng chảy xa bờ (Rip Current) trong 30 giây sinh tử',
    ],
    startersEn: [
      '5 survival rules if an elevator suddenly free-falls at 2 AM',
      'Never open the door if you hear 3 slow knocks from the basement',
      'How to escape a deadly ocean rip current in 30 seconds',
    ],
    narrativeBible: 'B4 SURVIVAL THRILLER: High-stakes survival rules & urban thriller. Open with an immediate life-or-death scenario, number every rule sharply with crimson CALLOUT| alerts, and pair tense close-ups with looming shadows.',
    artDirectionLock: 'High-contrast chiaroscuro survival thriller illustration, stark black shadows and harsh cold rim light, crimson red (#ef4444) danger highlights, tense wide-eyed expressions, dramatic graphic-novel framing',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#0a0a0c',
      accentHex: '#ef4444',
      secondaryHex: '#e2e8f0',
      paperTexture: 'none',
      lightingMood: 'neon_noir',
      particlesPreset: 'dust_motes',
      postFx: { chiaroscuro: true, noir: true, bloomIntensity: 0.7, bloomThreshold: 1.05, vignetteDarkness: 0.74, saturation: -0.22, contrast: 0.32, brightness: -0.08, aoIntensity: 2.8 },
    },
    captionStyle: {
      preset: 'thriller_red',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#f8fafc',
      highlightColor: '#ef4444',
      bgColor: 'rgba(10, 10, 12, 0.9)',
      borderColor: '#ef4444',
    },
  },
  {
    id: 'B5',
    group: 'B',
    tier: 1,
    subGroupVi: 'MC Chủ kênh & Meme',
    subGroupEn: 'Channel Host & Meme',
    nameVi: 'Avatar Explainer',
    nameEn: 'Avatar Explainer',
    badgeVi: 'Host Cố định · Đen-Đỏ · 0đ',
    badgeEn: 'Pinned Host · Poster · $0',
    categoryTags: ['explainer', 'comedy'],
    visualTraitVi: 'Nền giấy ấm có vân, 1 MC/Host đại diện cố định (khóa Vault) + chữ in đậm Đen–Đỏ kiểu poster.',
    bestForVi: 'Kênh YouTube faceless có Host cố định, bình luận văn hóa đại chúng, tâm lý hài hước.',
    shortDescEn: 'Warm textured paper, pinned channel host avatar & bold black-red editorial headlines.',
    tooltipVi: 'Hỗ trợ Khóa Nhân Vật Chủ Kênh (Channel Host Lock lưu Vault) để xuất hiện đồng nhất ở mọi tập! Kết hợp chữ poster Đen–Đỏ cực nổi bật trên nền giấy ấm.',
    tooltipEn: 'Supports Pinned Channel Host Lock (saved in Vault across all episodes) + warm textured paper + bold black-and-red poster typography.',
    previewAsset: '/assets/story-styles/B5.webp',
    defaultStoryMode: 'step_explainer',
    defaultCharacterStyle: 'ai_25d',
    recommendedBgm: 'cc0_upbeat_bounce.wav',
    recommendedVoiceVi: 'Hải Đăng',
    recommendedVoiceEn: 'en-US-BrianNeural',
    supportsHostLock: true,
    startersVi: [
      'Vì sao các thương hiệu lớn cố tình thiết kế logo ngày càng "nhạt"?',
      'Sự thật đằng sau những khóa học làm giàu 7 ngày trên mạng xã hội',
      'Tại sao phim ngày nay dài gần 3 tiếng nhưng xem xong chẳng đọng lại gì?',
    ],
    startersEn: [
      'Why every major luxury brand flattened its logo into the exact same font',
      'The psychology behind 7-day get-rich-quick courses on social media',
      'Why modern 3-hour movies feel less memorable than 90-minute classics',
    ],
    narrativeBible: 'B5 AVATAR EXPLAINER: Charismatic faceless-channel commentator with a recurring pinned Host avatar. Direct-to-camera opinionated commentary backed by bold Black-Red poster callouts and sharp visual props.',
    artDirectionLock: 'Bold editorial avatar explainer style on warm textured paper (#f5efe4), expressive recurring cartoon host avatar with distinct jacket/glasses, crisp thick ink outlines, high-impact black (#111827) and crimson red (#dc2626) poster accents',
    stageConfig: {
      rendererMode: 'flat_stage',
      bgHex: '#f5efe4',
      accentHex: '#dc2626',
      secondaryHex: '#111827',
      paperTexture: 'warm_grain',
      lightingMood: 'studio_bright',
      particlesPreset: 'none',
      postFx: { bloomIntensity: 0.15, bloomThreshold: 1.4, vignetteDarkness: 0.18, saturation: 0.12, contrast: 0.14, brightness: 0.01, aoIntensity: 0.3 },
    },
    captionStyle: {
      preset: 'bold_black_red',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#111827',
      highlightColor: '#dc2626',
      bgColor: 'rgba(245, 239, 228, 0.96)',
      borderColor: '#111827',
    },
  },
  {
    id: 'B6',
    group: 'B',
    tier: 1,
    subGroupVi: 'MC Chủ kênh & Meme',
    subGroupEn: 'Channel Host & Meme',
    nameVi: 'Meme Story Animation',
    nameEn: 'Meme Story Animation',
    badgeVi: 'Stickman B6+ · Nhịp nhanh · 0đ',
    badgeEn: 'Stickman B6+ · Snappy · $0',
    categoryTags: ['comedy', 'history', 'story'],
    visualTraitVi: 'Nét mực đậm nhạt linh hoạt, biểu cảm meme lầy lội, cắt cảnh cực nhanh + phóng mặt hài.',
    bestForVi: 'Chuyện lịch sử dị thường, phi vụ lừa đảo có thật, hài hước phi lý, truyện ngắn lật kèo.',
    shortDescEn: 'Expressive meme-face stickman (upgraded B6+), matte colors & punchy zoom cuts.',
    tooltipVi: 'Kế thừa & nâng cấp trực tiếp từ chế độ Stickman B6+ sẵn có, chuyển sang nhịp cắt dựng nhanh kiểu Meme Story (crash-zoom, biểu cảm bất đối xứng). Hợp cả 9:16 lẫn 16:9.',
    tooltipEn: 'Upgrades the built-in B6+ Stickman DNA into full fast-cut Meme Story Animation with crash zooms and deadpan comedic faces.',
    previewAsset: '/assets/story-styles/B6.webp',
    defaultStoryMode: 'satire_comedy',
    defaultCharacterStyle: 'ai_stickman',
    recommendedBgm: 'cc0_pizzicato_playful.wav',
    recommendedVoiceVi: 'Adam bựa',
    recommendedVoiceEn: 'en-US-GuyNeural',
    overlapNoteVi: 'Kế thừa & nâng cấp trực tiếp từ chế độ Stickman B6+ sẵn có.',
    startersVi: [
      'Phi vụ lừa đảo đỉnh cao nhất lịch sử khi tên trộm… tự mở ngân hàng giả',
      'Cuộc chiến hài hước nhất thế giới giữa quân đội Úc và 20.000 con đà điểu',
      'Khi bạn nhờ AI viết đơn xin nghỉ phép nhưng nó viết luôn đơn... từ chức',
    ],
    startersEn: [
      'The wildest real heist where a conman opened a fake bank branch',
      'The Great Emu War: How 20,000 birds outsmarted an entire army',
      'When you ask AI to write a sick-day email and it quits your job',
    ],
    narrativeBible: 'B6 MEME STORY ANIMATION: Rapid-fire internet meme storytelling (Sam O’Nella / Casually Explained energy). Exaggerated asymmetric meme expressions, deadpan narration, fast punch-in zooms, and hilarious visual gags.',
    artDirectionLock: 'Viral meme stickman animation (B6+ DNA), slightly asymmetrical white oval head, thick expressive ink outlines (#111827), heavy-lid smug or shocked meme eyebrows, flat matte solid color fills, punchy clean backdrop',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#e2e8f0',
      accentHex: '#facc15',
      secondaryHex: '#ef4444',
      paperTexture: 'none',
      lightingMood: 'studio_bright',
      particlesPreset: 'none',
      postFx: { bloomIntensity: 0.25, bloomThreshold: 1.35, vignetteDarkness: 0.2, saturation: 0.16, contrast: 0.15, brightness: 0.02, aoIntensity: 1.4 },
    },
    captionStyle: {
      preset: 'meme_impact',
      fontFamily: '"Be Vietnam Pro", "Impact", sans-serif',
      textColor: '#ffffff',
      highlightColor: '#facc15',
      bgColor: 'rgba(15, 23, 42, 0.88)',
      strokeColor: '#000000',
    },
  },
  {
    id: 'B7',
    group: 'B',
    tier: 3,
    subGroupVi: 'Pixel, Thần thoại & Bảng trắng',
    subGroupEn: 'Pixel, Myth & Whiteboard',
    nameVi: 'Pixel Theater',
    nameEn: 'Pixel Theater 16-Bit',
    badgeVi: 'Pixel 320×180 · 0đ',
    badgeEn: 'Crisp Pixel Art · $0',
    categoryTags: ['story', 'comedy', 'explainer'],
    visualTraitVi: 'Độ phân giải pixel gốc 320×180 / 180×320 phóng 6x sắc cạnh tuyệt đối + font pixel tiếng Việt.',
    bestForVi: 'Chuyện game, sinh tồn retro, giải thích lập trình/công nghệ, RPG đời thường.',
    shortDescEn: 'True low-res 320×180 nearest-neighbor pixel theater with Vietnamese pixel UI & dialogue boxes.',
    tooltipVi: 'Sub-Renderer 2D chuyên biệt (Nhóm 3 · pixel_stage.js): Render Canvas2D độ phân giải gốc 320×180 (hoặc 180×320 dọc), tắt hoàn toàn làm mờ (imageSmoothingEnabled=false) để giữ từng hạt pixel sắc lẹm.',
    tooltipEn: 'Dedicated Tier-3 2D sub-renderer (pixel_stage.js): native 320×180 / 180×320 integer nearest-neighbor scaling + RPG pixel dialogue box.',
    previewAsset: '/assets/story-styles/B7.webp',
    defaultStoryMode: 'satire_comedy',
    defaultCharacterStyle: 'vector_pro',
    recommendedBgm: 'cc0_story_marimba.wav',
    recommendedVoiceVi: 'Hải Đăng',
    recommendedVoiceEn: 'en-US-BrianNeural',
    startersVi: [
      'Nếu cuộc đời đi làm là game RPG: Level 1 thực tập sinh đến Boss cuối tháng',
      'Bên trong CPU máy tính thực sự diễn ra gì trong 1 phần tỷ giây?',
      'Hành trình chàng hiệp sĩ pixel đi tìm... nút tắt báo thức 6 giờ sáng',
    ],
    startersEn: [
      'If your 9-to-5 job were a 16-bit RPG from Level 1 Intern to Final Boss',
      'What actually happens inside a CPU during a single nanosecond',
      'The 16-bit knight’s impossible quest to defeat the 6:00 AM alarm',
    ],
    narrativeBible: 'B7 PIXEL THEATER: Nostalgic 16-bit RPG theater. Frame the story with RPG quest stats, pixel HP/XP bars, crisp retro dialogue boxes, and charming pixel-art stickman/hero sprites.',
    artDirectionLock: 'Authentic 16-bit pixel art theater (320x180 base resolution, integer nearest-neighbor upscale, zero anti-aliasing blur), vibrant retro SNES palette, chunky pixel outlines, RPG dialogue box HUD',
    stageConfig: {
      rendererMode: 'pixel_2d',
      bgHex: '#1a1c2c',
      accentHex: '#ffcd75',
      secondaryHex: '#38b764',
      paperTexture: 'none',
      lightingMood: 'studio_bright',
      steppedFps: 12,
      particlesPreset: 'none',
      postFx: { bloomIntensity: 0, vignetteDarkness: 0.15, saturation: 0.1, contrast: 0.1, brightness: 0 },
    },
    captionStyle: {
      preset: 'pixel_box',
      fontFamily: '"VT323", "Silkscreen", "Courier New", monospace',
      textColor: '#f4f4f4',
      highlightColor: '#ffcd75',
      bgColor: 'rgba(26, 28, 44, 0.96)',
      borderColor: '#f4f4f4',
    },
  },
  {
    id: 'B8',
    group: 'B',
    tier: 1,
    subGroupVi: 'Pixel, Thần thoại & Bảng trắng',
    subGroupEn: 'Pixel, Myth & Whiteboard',
    nameVi: 'Greek Mythology',
    nameEn: 'Greek Mythology',
    badgeVi: 'Thần thoại · Ánh vàng · 0đ',
    badgeEn: 'Mythology · Golden · $0',
    categoryTags: ['history', 'story'],
    visualTraitVi: 'Đền Parthenon, đỉnh Olympus sơn tay ánh vàng cổ điển + nhân vật áo choàng vòng nguyệt quế.',
    bestForVi: 'Thần thoại Hy Lạp, truyền thuyết cổ đại, ngụ ngôn về quyền lực, lòng tham và định mệnh.',
    shortDescEn: 'Golden-lit Parthenon & Olympus painted backdrops with laurel-crowned inked characters.',
    tooltipVi: 'Kết hợp panorama thần thoại Hy Lạp vẽ từ Gemini Web Free với ánh sáng vàng sử thi, nhân vật mặc áo choàng toga và phụ đề viền vàng cổ điển.',
    tooltipEn: 'Golden-lit Greek temple panoramas + cel-painted toga characters + epic gilded typography for myths and ancient fables.',
    previewAsset: '/assets/story-styles/B8.webp',
    defaultStoryMode: 'history_chronicle',
    defaultCharacterStyle: 'ai_25d',
    recommendedBgm: 'cc0_cinematic_ambient.wav',
    recommendedVoiceVi: 'Minh Đức',
    recommendedVoiceEn: 'en-GB-RyanNeural',
    startersVi: [
      'Lời nguyền bàn tay vàng của Vua Midas và bài học đắt giá về lòng tham',
      'Icarus đã bay quá gần Mặt Trời vì kiêu ngạo hay vì bị cha giấu sự thật?',
      'Chiếc hộp Pandora: Vì sao thứ cuối cùng còn sót lại lại là Hy Vọng?',
    ],
    startersEn: [
      'King Midas’s Golden Touch and the hidden irony of getting everything you wish',
      'Did Icarus fly too close to the sun out of pride—or curiosity?',
      'Pandora’s Box: Why Hope was the very last thing trapped inside',
    ],
    narrativeBible: 'B8 GREEK MYTHOLOGY: Epic yet accessible mythological storytelling. Paint grand Olympian stakes, divine hubris, and ironies of fate with warm Mediterranean gold-and-marble visuals and memorable moral resonance.',
    artDirectionLock: 'Classical Greek mythology cel-painted illustration, golden Mediterranean sunlight on marble Parthenon columns and sunlit Olympus clouds, crisp ink outlines, characters in draped white-and-gold togas with olive laurel wreaths',
    stageConfig: {
      rendererMode: '3d_pbr',
      bgHex: '#1c1917',
      accentHex: '#eab308',
      secondaryHex: '#38bdf8',
      paperTexture: 'warm_grain',
      lightingMood: 'golden_hour',
      particlesPreset: 'dust_motes',
      postFx: { bloomIntensity: 0.62, bloomThreshold: 1.15, vignetteDarkness: 0.38, saturation: 0.18, contrast: 0.14, brightness: 0.02, aoIntensity: 2.1 },
    },
    captionStyle: {
      preset: 'myth_gold',
      fontFamily: '"Georgia", "Be Vietnam Pro", serif',
      textColor: '#fef9c3',
      highlightColor: '#facc15',
      bgColor: 'rgba(28, 25, 23, 0.88)',
      borderColor: '#eab308',
    },
  },
  {
    id: 'B9',
    group: 'B',
    tier: 3,
    subGroupVi: 'Pixel, Thần thoại & Bảng trắng',
    subGroupEn: 'Pixel, Myth & Whiteboard',
    nameVi: 'Whiteboard Animation',
    nameEn: 'Whiteboard Sketch',
    badgeVi: 'Bút vẽ từng nét · 0đ',
    badgeEn: 'Live Single-Pen · $0',
    categoryTags: ['explainer', 'psychology'],
    visualTraitVi: '1 ngòi bút thật vẽ từng nét đường viền theo thời gian thực + vẽ mũi tên, sơ đồ kéo thả.',
    bestForVi: 'Tóm tắt sách, bài giảng kinh doanh, tài chính cá nhân, giải thích mô hình tư duy.',
    shortDescEn: 'Real single-pen progressive stroke drawing + live diagram drag-and-align synced to speech.',
    tooltipVi: 'Sub-Renderer 2D chuyên biệt (Nhóm 3 · whiteboard_stage.js): Vẽ đường nét tuần tự bằng 1 ngòi bút thật (progressive stroke) kết hợp kéo thả sắp xếp sơ đồ khớp word-timestamps TTS.',
    tooltipEn: 'Dedicated Tier-3 2D sub-renderer (whiteboard_stage.js): single-pen progressive path drawing + diagram drag-and-align synced to TTS.',
    previewAsset: '/assets/story-styles/B9.webp',
    defaultStoryMode: 'step_explainer',
    defaultCharacterStyle: 'vector_pro',
    recommendedBgm: 'cc0_curious_lofi.wav',
    recommendedVoiceVi: 'Minh Đức',
    recommendedVoiceEn: 'en-US-AndrewNeural',
    startersVi: [
      'Tóm tắt sách "Tư duy nhanh và chậm" bằng 3 sơ đồ dễ hiểu trong 5 phút',
      'Quy tắc 50/30/20 quản lý tài chính cá nhân cho người mới đi làm',
      'Mô hình 4 vòng tròn Ikigai giúp tìm ra công việc đáng sống mỗi ngày',
    ],
    startersEn: [
      'Thinking, Fast and Slow summarized in 3 simple whiteboard diagrams',
      'The 50/30/20 personal finance blueprint drawn step by step',
      'The 4-circle Ikigai framework to find meaningful work',
    ],
    narrativeBible: 'B9 WHITEBOARD ANIMATION: Classic RSA Animate / book-summary whiteboard explainer. Structure every scene around 1 clear drawable concept (box, arrow, stickman, icon, chart) that builds sequentially on a clean white board as each sentence is spoken.',
    artDirectionLock: 'Clean dry-erase whiteboard marker illustration on pure bright whiteboard surface (#ffffff), crisp black marker strokes with blue (#2563eb) and red (#dc2626) marker highlights, hand-drawn arrows, boxes, and simple expressive stick figures',
    stageConfig: {
      rendererMode: 'whiteboard_2d',
      bgHex: '#ffffff',
      accentHex: '#2563eb',
      secondaryHex: '#dc2626',
      paperTexture: 'whiteboard',
      lightingMood: 'studio_bright',
      particlesPreset: 'none',
      postFx: { bloomIntensity: 0, vignetteDarkness: 0.08, saturation: 0.05, contrast: 0.06, brightness: 0.02 },
    },
    captionStyle: {
      preset: 'whiteboard_ink',
      fontFamily: '"Be Vietnam Pro", "Inter", sans-serif',
      textColor: '#0f172a',
      highlightColor: '#2563eb',
      bgColor: 'rgba(255, 255, 255, 0.94)',
      borderColor: '#0f172a',
    },
  },
];

// Enrich all 19 styles with Frozen Character DNA & route illustrated styles (A1-A8, B1-B6, B8) to state_plate_25d
for (const style of STORY_STYLES) {
  const dna = STORY_STYLE_DNA[style.id];
  if (dna) {
    style.dna = dna;
    if (dna.usesStatePlates) {
      style.stageConfig = {
        ...style.stageConfig,
        rendererMode: 'state_plate_25d',
      };
    }
  }
}

const STYLE_MAP = new Map<string, StoryStyleSpec>(STORY_STYLES.map((s) => [s.id.toUpperCase(), s]));
const MODE_MAP = new Map<string, StoryModeSpec>(STORY_MODES.map((m) => [m.id.toLowerCase(), m]));

export function normalizeStoryStyleId(raw?: string | null): StoryStyleId {
  const key = String(raw || 'S0').trim().toUpperCase();
  return (STYLE_MAP.has(key) ? key : 'S0') as StoryStyleId;
}

export function getStoryStyle(raw?: string | null): StoryStyleSpec {
  return STYLE_MAP.get(normalizeStoryStyleId(raw)) ?? STORY_STYLES[0];
}

export function normalizeStoryModeId(raw?: string | null): StoryModeId {
  const key = String(raw || 'auto').trim().toLowerCase();
  return (MODE_MAP.has(key) ? key : 'auto') as StoryModeId;
}

export function getStoryMode(raw?: string | null): StoryModeSpec {
  return MODE_MAP.get(normalizeStoryModeId(raw)) ?? STORY_MODES[0];
}

export function listStoryStyles(): StoryStyleSpec[] {
  return STORY_STYLES;
}

export function buildStylePromptBlock(
  styleIdRaw?: string | null,
  modeIdRaw?: string | null,
  hostVaultId?: string | null,
): string {
  const style = getStoryStyle(styleIdRaw);
  const mode = getStoryMode(modeIdRaw);
  const effectiveMode = mode.id === 'auto' ? getStoryMode(style.defaultStoryMode) : mode;

  const dna = style.dna || STORY_STYLE_DNA[style.id];
  const lines = [
    `STORYTELLING STYLE LOCK (${style.id} · ${style.nameEn} — 100% $0 Local + Gemini Web):`,
    `- Visual Style: ${style.id} (${style.nameEn}) | Renderer Mode: ${style.stageConfig.rendererMode} | Default Cast Style: ${style.defaultCharacterStyle}`,
    `- Narrative Bible: ${style.narrativeBible}`,
    `- Art Direction Lock (use in META art= & visual=): ${style.artDirectionLock}`,
    ...(dna
      ? [
          `- FROZEN CHARACTER DNA ANCHOR (preserve verbatim across every scene): ${dna.characterDnaAnchor}`,
          `- ENVIRONMENT & LIGHTING SPEC: ${dna.environmentSpec}`,
          `- NEGATIVE CONSTRAINTS (strictly avoid): ${dna.negativeConstraints}`,
          `- MOTION & CAMERA GRAMMAR: ${dna.motionGrammar}`,
        ]
      : []),
    `- Story Mode (${effectiveMode.id}): ${effectiveMode.promptRule}`,
    `- Recommended Beat Flow: ${effectiveMode.beats.join(' -> ')}`,
  ];

  if (hostVaultId && hostVaultId.trim()) {
    lines.push(
      `- PINNED CHANNEL HOST LOCK: Reuse the recurring channel host \`asset=vault:${hostVaultId.trim()}\` as the primary presenter/host character in CAST| so the channel keeps 100% visual identity across episodes!`,
    );
  }
  return lines.join('\n');
}
