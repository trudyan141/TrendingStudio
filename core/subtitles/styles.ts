export type DubContentMode = 'dialogue' | 'cinema' | 'knowledge' | 'song';
export type DubSongStyle = 'poetic_faithful' | 'singable_rhyme';
export type DubRenderEngine = 'ass_libass' | 'html_canvas';

export type SubtitleBoxStyle = 'none_glow' | 'outline_shadow' | 'soft_pill' | 'glass_pill' | 'opaque_pill';

export type LyricEffectId =
  | 'none'
  | 'poetic_glow'
  | 'karaoke_sweep'
  | 'beat_pulse'
  | 'dreamy_blur'
  | 'word_pop'
  | 'sparkle_drift'
  | 'vertical_poetic'
  | 'chorus_gradient'
  | 'dual_line_active';

export interface SubtitleStyleConfig {
  /** Style preset id for UI highlighting ('custom' when edited manually). */
  presetId?: string;
  /** Exact font family name (matches TTF/OTF OpenType family name). */
  fontFamily: string;
  /** Relative font size scale (0.55..1.85, default 1.0). */
  fontSizeScale: number;
  /** Primary text hex color (#RRGGBB). */
  textColor: string;
  /** Highlight / karaoke / glow accent hex color (#RRGGBB). */
  accentColor: string;
  /** Outline / shadow hex color (#RRGGBB). */
  outlineColor: string;
  /** Backdrop treatment. */
  boxStyle: SubtitleBoxStyle;
  /** Vertical anchor as fraction of frame height (0.08..0.95). */
  positionY: number;
  /** Outline thickness (0..8). */
  outlineWidth: number;
  /** Soft shadow/glow intensity (0..6). */
  shadowDepth: number;
  /** Italic toggle. */
  italic?: boolean;
  /** Bold toggle. */
  bold?: boolean;
  /** Relative scale of secondary bilingual line (0.5..0.9, default 0.68). */
  bilingualScale: number;
  /** Music / Lyric animation preset (active when contentMode === 'song' or chosen explicitly). */
  lyricEffect: LyricEffectId;
  /** Horizontal side for vertical_poetic mode ('right' | 'left'). */
  verticalSide?: 'right' | 'left';
}

export interface SubtitlePresetMeta {
  id: string;
  labelVi: string;
  labelEn: string;
  forSong?: boolean;
  style: Partial<SubtitleStyleConfig>;
}

export interface LyricEffectMeta {
  id: LyricEffectId;
  icon: string;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  bestFor: string;
}

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyleConfig = {
  presetId: 'cinematic_clean',
  fontFamily: 'Be Vietnam Pro',
  fontSizeScale: 1.0,
  textColor: '#FFFFFF',
  accentColor: '#FFD57E',
  outlineColor: '#121218',
  boxStyle: 'outline_shadow',
  positionY: 0.84,
  outlineWidth: 3.2,
  shadowDepth: 2.2,
  italic: false,
  bold: true,
  bilingualScale: 0.68,
  lyricEffect: 'none',
  verticalSide: 'right',
};

export const DEFAULT_SONG_SUBTITLE_STYLE: SubtitleStyleConfig = {
  presetId: 'anime_poetic_glow',
  fontFamily: 'Charm',
  fontSizeScale: 1.08,
  textColor: '#FFF9F2',
  accentColor: '#FFB7D5',
  outlineColor: '#4A1830',
  boxStyle: 'none_glow',
  positionY: 0.85,
  outlineWidth: 2.2,
  shadowDepth: 3.8,
  italic: false,
  bold: false,
  bilingualScale: 0.66,
  lyricEffect: 'poetic_glow',
  verticalSide: 'right',
};

export const SUBTITLE_STYLE_PRESETS: SubtitlePresetMeta[] = [
  {
    id: 'cinematic_clean',
    labelVi: '🎬 Điện ảnh sạch (Không hộp)',
    labelEn: '🎬 Cinematic Clean (No Box)',
    style: {
      fontFamily: 'Be Vietnam Pro',
      fontSizeScale: 1.0,
      textColor: '#FFFFFF',
      accentColor: '#FFD57E',
      outlineColor: '#101218',
      boxStyle: 'outline_shadow',
      outlineWidth: 3.0,
      shadowDepth: 2.4,
      bold: true,
      italic: false,
    },
  },
  {
    id: 'anime_poetic_glow',
    labelVi: '🌸 Cổ phong / Anime Hoa Đào',
    labelEn: '🌸 Poetic Anime Sakura Glow',
    forSong: true,
    style: {
      fontFamily: 'Charm',
      fontSizeScale: 1.12,
      textColor: '#FFF9F5',
      accentColor: '#FFA8CC',
      outlineColor: '#5C1E38',
      boxStyle: 'none_glow',
      outlineWidth: 2.0,
      shadowDepth: 4.0,
      bold: false,
      italic: false,
      lyricEffect: 'poetic_glow',
    },
  },
  {
    id: 'ballad_serif_gold',
    labelVi: '✨ Ballad Sang Trọng (Vàng Kim)',
    labelEn: '✨ Luxury Ballad Serif Gold',
    forSong: true,
    style: {
      fontFamily: 'Cormorant Garamond SemiBold',
      fontSizeScale: 1.15,
      textColor: '#FFFDF7',
      accentColor: '#F5C96B',
      outlineColor: '#2A1D0E',
      boxStyle: 'none_glow',
      outlineWidth: 2.2,
      shadowDepth: 3.5,
      bold: false,
      italic: true,
      lyricEffect: 'dreamy_blur',
    },
  },
  {
    id: 'viral_shorts_pop',
    labelVi: '🔥 Viral Shorts Đậm (Vàng Nổi)',
    labelEn: '🔥 Viral Shorts Bold Yellow',
    style: {
      fontFamily: 'Paytone One',
      fontSizeScale: 1.12,
      textColor: '#FFF24D',
      accentColor: '#FF5E7E',
      outlineColor: '#0A0A0E',
      boxStyle: 'outline_shadow',
      outlineWidth: 5.0,
      shadowDepth: 3.0,
      bold: true,
      italic: false,
    },
  },
  {
    id: 'soft_glass_pill',
    labelVi: '🪟 Nền Kính Mờ (Che sub cũ nhẹ)',
    labelEn: '🪟 Soft Glass Pill',
    style: {
      fontFamily: 'Be Vietnam Pro',
      fontSizeScale: 0.98,
      textColor: '#FFFFFF',
      accentColor: '#7DD3FC',
      outlineColor: '#0A0E17',
      boxStyle: 'glass_pill',
      outlineWidth: 1.5,
      shadowDepth: 1.5,
      bold: true,
      italic: false,
    },
  },
  {
    id: 'calligraphy_ink',
    labelVi: '🏮 Thư pháp Cổ trang (Chữ dọc)',
    labelEn: '🏮 East-Asian Vertical Calligraphy',
    forSong: true,
    style: {
      fontFamily: 'Charmonman',
      fontSizeScale: 1.1,
      textColor: '#FFF8EC',
      accentColor: '#F7C97E',
      outlineColor: '#261414',
      boxStyle: 'none_glow',
      outlineWidth: 2.0,
      shadowDepth: 3.6,
      bold: false,
      italic: false,
      lyricEffect: 'vertical_poetic',
      verticalSide: 'right',
    },
  },
  {
    id: 'apple_music_modern',
    labelVi: '🎵 Apple Music 2 Dòng Hiện đại',
    labelEn: '🎵 Apple Music Dual-Line',
    forSong: true,
    style: {
      fontFamily: 'Montserrat',
      fontSizeScale: 1.05,
      textColor: '#FFFFFF',
      accentColor: '#FF7EB6',
      outlineColor: '#121220',
      boxStyle: 'none_glow',
      outlineWidth: 2.2,
      shadowDepth: 3.5,
      bold: true,
      italic: false,
      lyricEffect: 'dual_line_active',
    },
  },
];

export const LYRIC_EFFECT_PRESETS: LyricEffectMeta[] = [
  {
    id: 'none',
    icon: '➖',
    labelVi: 'Không hiệu ứng nhạc (Tĩnh sạch)',
    labelEn: 'None (Clean static)',
    descVi: 'Hiện/ẩn rõ nét, hợp thoại & thuyết minh.',
    descEn: 'Clean appearance for standard dialogue.',
    bestFor: 'Dialogue',
  },
  {
    id: 'poetic_glow',
    icon: '🌸',
    labelVi: 'Cổ Phong Bay Bổng (Poetic Glow Float)',
    labelEn: 'Poetic Glow Float',
    descVi: '2 lớp phát sáng mềm + chữ trôi nhẹ sương mờ, sáng mạnh hơn ở điệp khúc.',
    descEn: 'Dual-layer soft bloom + gentle float, brighter on chorus.',
    bestFor: 'Cổ trang / Anime MV / Ballad',
  },
  {
    id: 'karaoke_sweep',
    icon: '🎤',
    labelVi: 'Karaoke Quét Màu Mượt (Smooth Sweep)',
    labelEn: 'Karaoke Smooth Sweep',
    descVi: 'Quét màu mượt từ trái sang phải theo từng từ/âm tiết hát (ASS \\kf).',
    descEn: 'Smooth left-to-right color wipe synced to sung pacing.',
    bestFor: 'Karaoke / Acoustic / Pop',
  },
  {
    id: 'beat_pulse',
    icon: '💓',
    labelVi: 'Nhún Theo Nhịp Beat (Beat Pulse)',
    labelEn: 'Beat Pulse Sync',
    descVi: 'Chữ tự nhún nhẹ & lóe sáng đúng nhịp trống/bass phân tích từ nhạc nền.',
    descEn: 'Text pulses & glows right on detected drum/bass beats.',
    bestFor: 'Pop / EDM / Anime OP',
  },
  {
    id: 'dreamy_blur',
    icon: '🌙',
    labelVi: 'Apple Music Dreamy Blur (Lấy nét mơ màng)',
    labelEn: 'Apple Music Dreamy Blur',
    descVi: 'Chữ hiện từ mờ ảo sang sắc nét rồi tan dần nhẹ nhàng lên trên.',
    descEn: 'Soft blur-to-sharp focus reveal with airy float-out.',
    bestFor: 'Lo-fi / Indie / Ballad buồn',
  },
  {
    id: 'word_pop',
    icon: '⚡',
    labelVi: 'Word-Pop Năng Động (TikTok / EDM)',
    labelEn: 'Dynamic Word-Pop',
    descVi: 'Từng từ bật phóng nổi + đổi màu nhấn theo nhịp hát.',
    descEn: 'Words pop & highlight sequentially with energetic bounce.',
    bestFor: 'Shorts / Remix / Rap',
  },
  {
    id: 'sparkle_drift',
    icon: '✨',
    labelVi: 'Hoa Rơi / Lấp Lánh (Sparkle Drift)',
    labelEn: 'Sakura & Sparkle Drift',
    descVi: 'Chữ phát sáng kèm cánh hoa / hạt sáng lấp lánh trôi quanh câu hát.',
    descEn: 'Glowing lyrics surrounded by drifting petals/sparkles (intensifies on chorus).',
    bestFor: 'MV Hoa Đào / Fantasy / Cổ phong',
  },
  {
    id: 'vertical_poetic',
    icon: '📜',
    labelVi: 'Chữ Dọc Cổ Phong (Vertical Calligraphy)',
    labelEn: 'Vertical Poetic Calligraphy',
    descVi: 'Dàn chữ dọc thanh tao bên cạnh khung hình, giữ nguyên dấu Tiếng Việt & không che nhân vật.',
    descEn: 'Refined vertical lyric column on frame edge, clear of center character.',
    bestFor: 'Cổ trang / Anime MV / Thơ',
  },
  {
    id: 'chorus_gradient',
    icon: '🌈',
    labelVi: 'Gradient Cao Trào (Chorus Gradient Shift)',
    labelEn: 'Chorus Gradient Shift',
    descVi: 'Màu chữ dịu ở đoạn nhẹ và bùng sắc gradient rực rỡ khi vào điệp khúc!',
    descEn: 'Subtle tint on verses shifting to luminous gradient during high-energy chorus.',
    bestFor: 'MV Cao trào / J-Pop / OST',
  },
  {
    id: 'dual_line_active',
    icon: '🎵',
    labelVi: '2 Dòng Apple Music (Đang hát + Câu kế)',
    labelEn: 'Apple Music Dual-Line Preview',
    descVi: 'Hiện câu đang hát sáng rõ phía trên + câu sắp tới mờ dịu phía dưới.',
    descEn: 'Active line illuminated on top with upcoming lyric dimmed underneath.',
    bestFor: 'Mọi MV Ca nhạc / Lyric Video',
  },
];

export function normalizeSubtitleStyle(
  incoming?: Partial<SubtitleStyleConfig> | null,
  fallbackBase: SubtitleStyleConfig = DEFAULT_SUBTITLE_STYLE,
): SubtitleStyleConfig {
  const s = incoming ?? {};
  const hexRe = /^#[0-9a-fA-F]{6}$/;
  const validBoxes: SubtitleBoxStyle[] = ['none_glow', 'outline_shadow', 'soft_pill', 'glass_pill', 'opaque_pill'];
  const validEffects = new Set<LyricEffectId>(LYRIC_EFFECT_PRESETS.map((e) => e.id));
  return {
    presetId: typeof s.presetId === 'string' ? s.presetId.slice(0, 40) : fallbackBase.presetId,
    fontFamily: typeof s.fontFamily === 'string' && s.fontFamily.trim() ? s.fontFamily.trim().slice(0, 80) : fallbackBase.fontFamily,
    fontSizeScale: Number.isFinite(Number(s.fontSizeScale))
      ? Math.min(1.85, Math.max(0.55, Number(s.fontSizeScale)))
      : fallbackBase.fontSizeScale,
    textColor: typeof s.textColor === 'string' && hexRe.test(s.textColor) ? s.textColor.toUpperCase() : fallbackBase.textColor,
    accentColor: typeof s.accentColor === 'string' && hexRe.test(s.accentColor) ? s.accentColor.toUpperCase() : fallbackBase.accentColor,
    outlineColor: typeof s.outlineColor === 'string' && hexRe.test(s.outlineColor) ? s.outlineColor.toUpperCase() : fallbackBase.outlineColor,
    boxStyle: validBoxes.includes(s.boxStyle as SubtitleBoxStyle) ? (s.boxStyle as SubtitleBoxStyle) : fallbackBase.boxStyle,
    positionY: Number.isFinite(Number(s.positionY)) ? Math.min(0.95, Math.max(0.08, Number(s.positionY))) : fallbackBase.positionY,
    outlineWidth: Number.isFinite(Number(s.outlineWidth)) ? Math.min(8, Math.max(0, Number(s.outlineWidth))) : fallbackBase.outlineWidth,
    shadowDepth: Number.isFinite(Number(s.shadowDepth)) ? Math.min(6, Math.max(0, Number(s.shadowDepth))) : fallbackBase.shadowDepth,
    italic: typeof s.italic === 'boolean' ? s.italic : fallbackBase.italic,
    bold: typeof s.bold === 'boolean' ? s.bold : fallbackBase.bold,
    bilingualScale: Number.isFinite(Number(s.bilingualScale))
      ? Math.min(0.9, Math.max(0.45, Number(s.bilingualScale)))
      : fallbackBase.bilingualScale,
    lyricEffect: validEffects.has(s.lyricEffect as LyricEffectId) ? (s.lyricEffect as LyricEffectId) : fallbackBase.lyricEffect,
    verticalSide: s.verticalSide === 'left' ? 'left' : 'right',
  };
}
