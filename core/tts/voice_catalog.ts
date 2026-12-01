import { inferBgmCategory, type BgmCategoryId } from '../audio/bgm_fetch.js';
import { readCustomVoicesMeta, VOICE_YPP_TAGS, type VoiceYppTag } from './custom_voices.js';

export { VOICE_YPP_TAGS, type VoiceYppTag };

export type VoiceFxId = 'none' | 'horror_dark' | 'horror_crt' | 'cinematic_deep' | 'podcast_warm' | 'news_crisp';

export type VoiceStyleId =
  | 'horror_whisper'
  | 'cinematic_doc'
  | 'story_warm'
  | 'news_sharp'
  | 'comedy_upbeat'
  | 'emotional_soft'
  | 'custom';

export interface VoiceStylePreset {
  id: VoiceStyleId;
  category: BgmCategoryId;
  icon: string;
  labelVi: string;
  labelEn: string;
  prompt: string;
}

export interface VoiceFxPreset {
  id: VoiceFxId;
  icon: string;
  labelVi: string;
  labelEn: string;
  descVi: string;
  descEn: string;
  ffmpegFilter: string;
}

export const GEMINI_TTS_MODELS = [
  { id: 'gemini-3.8-flash-tts', label: 'Gemini 3.8 Flash TTS', dailyLimit: 10 },
  { id: 'gemini-3.8-flash-lite-tts', label: 'Gemini 3.8 Flash-Lite TTS', dailyLimit: 10 },
] as const;

export const VOICE_STYLE_PRESETS: VoiceStylePreset[] = [
  {
    id: 'horror_whisper',
    category: 'horror',
    icon: '👻',
    labelVi: 'Kinh dị / Thì thầm sát mic',
    labelEn: 'Horror / Close-Mic Whisper',
    prompt:
      'Deliver in a dark, chilling, close-microphone horror whisper. Speak slowly with eerie suspenseful pauses, breathless tension, and haunting dread as if telling a ghost story in pitch darkness.',
  },
  {
    id: 'cinematic_doc',
    category: 'cinematic',
    icon: '🎬',
    labelVi: 'Điện ảnh / Tài liệu trầm hùng',
    labelEn: 'Cinematic / Epic Documentary',
    prompt:
      'Deliver like a prestigious cinematic documentary narrator: deep, authoritative, measured pacing, dramatic emphasis on reveals, rich movie-trailer presence.',
  },
  {
    id: 'story_warm',
    category: 'lofi',
    icon: '☕',
    labelVi: 'Kể chuyện / Giải thích cuốn hút',
    labelEn: 'Storytelling / Engaging Explainer',
    prompt:
      'Speak in a warm, natural, intriguing storytelling tone with lively curiosity and crisp rhythm suitable for viral short-form explainers.',
  },
  {
    id: 'news_sharp',
    category: 'corporate',
    icon: '📊',
    labelVi: 'Tài chính / Tin tức sắc nét',
    labelEn: 'Finance / Crisp Newsroom',
    prompt:
      'Speak like a sharp, confident broadcast analyst: crisp articulation, steady informative pace, clear emphasis on numbers and key facts.',
  },
  {
    id: 'comedy_upbeat',
    category: 'upbeat',
    icon: '⚡',
    labelVi: 'Sôi động / Hài hước năng lượng',
    labelEn: 'Upbeat / Witty & Energetic',
    prompt:
      'Deliver with playful, witty, high-energy pacing, expressive comedic timing, bright and engaging tone.',
  },
  {
    id: 'emotional_soft',
    category: 'emotional',
    icon: '💔',
    labelVi: 'Cảm xúc / Sâu lắng chữa lành',
    labelEn: 'Emotional / Heartfelt & Soft',
    prompt:
      'Speak gently with deep emotional warmth, tender pacing, soft breath, and reflective pauses that touch the listener.',
  },
  {
    id: 'custom',
    category: 'other',
    icon: '✍️',
    labelVi: 'Tự nhập chỉ đạo diễn xuất…',
    labelEn: 'Custom acting prompt…',
    prompt: '',
  },
];

export const VOICE_FX_PRESETS: VoiceFxPreset[] = [
  {
    id: 'none',
    icon: '🎙',
    labelVi: 'Giọng gốc sạch (không hiệu ứng)',
    labelEn: 'Clean original voice',
    descVi: 'Giữ nguyên chất giọng tự nhiên, chỉ chuẩn hóa -14 LUFS.',
    descEn: 'Keep original voice clean with -14 LUFS loudness.',
    ffmpegFilter: '',
  },
  {
    id: 'horror_dark',
    icon: '👻',
    labelVi: 'Phòng tối rùng rợn (0đ)',
    labelEn: 'Dark Room Horror (Free DSP)',
    descVi: 'Hạ pitch nhẹ (-1.5 bán cung) + vang phòng tối mỏng + ấm trầm ma mị.',
    descEn: 'Subtle pitch drop (-1.5 semitones) + eerie dark room reverb + deep bass.',
    ffmpegFilter: 'asetrate=24000*0.92,aresample=24000,atempo=1.087,equalizer=f=140:t=q:w=1.2:g=3.5,highpass=f=65,aecho=0.8:0.75:45|90:0.22|0.12',
  },
  {
    id: 'horror_crt',
    icon: '📺',
    labelVi: 'Vọng qua Tivi cũ / Radio (0đ)',
    labelEn: 'Vintage CRT TV / Radio (Free DSP)',
    descVi: 'Lọc bandpass cổ điển + vang ngắn kiểu âm thanh thoát ra từ tivi cũ.',
    descEn: 'Retro bandpass + subtle short echo like audio echoing from an old CRT TV.',
    ffmpegFilter: 'highpass=f=280,lowpass=f=3400,equalizer=f=1200:t=q:w=1.5:g=3,aecho=0.8:0.7:35|70:0.25|0.12',
  },
  {
    id: 'cinematic_deep',
    icon: '🎬',
    labelVi: 'Trầm dày điện ảnh (0đ)',
    labelEn: 'Cinematic Deep Presence (Free DSP)',
    descVi: 'Nâng dải trầm ấm + nén gần mic kiểu trailer phim tài liệu.',
    descEn: 'Warm low-end boost + close-mic documentary trailer presence.',
    ffmpegFilter: 'equalizer=f=130:t=q:w=1.1:g=3.5,equalizer=f=3200:t=q:w=1.4:g=2,acompressor=threshold=-20dB:ratio=2.8:attack=10:release=120',
  },
  {
    id: 'podcast_warm',
    icon: '☕',
    labelVi: 'Podcast ấm áp (0đ)',
    labelEn: 'Warm Podcast (Free DSP)',
    descVi: 'Dịu vùng chói gắt + tăng độ ấm tai cho kể chuyện, tâm lý.',
    descEn: 'Smooth harsh highs + warm midrange for storytelling & podcasts.',
    ffmpegFilter: 'equalizer=f=180:t=q:w=1.2:g=2.5,equalizer=f=6500:t=q:w=2.0:g=-2.5',
  },
  {
    id: 'news_crisp',
    icon: '📊',
    labelVi: 'Sắc nét phòng thu (0đ)',
    labelEn: 'Crisp Studio Broadcast (Free DSP)',
    descVi: 'Cắt ù nền + tăng độ rõ phụ âm cho tài chính, tin tức, công nghệ.',
    descEn: 'Clean rumble cut + crisp vocal clarity for finance & news.',
    ffmpegFilter: 'highpass=f=95,equalizer=f=3500:t=q:w=1.5:g=2.5,acompressor=threshold=-18dB:ratio=2.5:attack=8:release=100',
  },
];

export const GEMINI_VOICES: VoiceCatalogItem[] = [
  {
    id: 'Charon',
    lang: 'vi',
    engine: 'gemini-tts',
    gender: 'male',
    region: 'AI Multi',
    category: 'horror',
    categoryIcon: '👻',
    toneVi: 'Trầm tối, lạnh lẽo, diễn xuất thì thầm cực tốt',
    toneEn: 'Deep, dark, chilling whisper capable',
    bestForVi: 'Kinh dị, chuyện ma, bí ẩn, thriller, tài liệu đen tối',
    bestForEn: 'Horror, ghost stories, dark mystery, thrillers',
    recommendedRate: '+0%',
  },
  {
    id: 'Fenrir',
    lang: 'vi',
    engine: 'gemini-tts',
    gender: 'male',
    region: 'AI Multi',
    category: 'cinematic',
    categoryIcon: '🎬',
    toneVi: 'Mạnh mẽ, uy lực, kịch tính điện ảnh',
    toneEn: 'Powerful, dramatic, cinematic',
    bestForVi: 'Phim tài liệu, lịch sử, sci-fi, review phim cao trào',
    bestForEn: 'Documentaries, history, sci-fi, intense movie recaps',
    recommendedRate: '+0%',
  },
  {
    id: 'Orus',
    lang: 'vi',
    engine: 'gemini-tts',
    gender: 'male',
    region: 'AI Multi',
    category: 'corporate',
    categoryIcon: '📊',
    toneVi: 'Đĩnh đạc, sắc nét, đáng tin cậy',
    toneEn: 'Authoritative, crisp, trustworthy',
    bestForVi: 'Tài chính, đầu tư, công nghệ, tin tức phân tích',
    bestForEn: 'Finance, investing, tech, analytical news',
    recommendedRate: '+0%',
  },
  {
    id: 'Puck',
    lang: 'vi',
    engine: 'gemini-tts',
    gender: 'male',
    region: 'AI Multi',
    category: 'upbeat',
    categoryIcon: '⚡',
    toneVi: 'Linh hoạt, hóm hỉnh, năng lượng cao',
    toneEn: 'Playful, witty, energetic',
    bestForVi: 'Hài hước, giải trí, meme, sự thật thú vị',
    bestForEn: 'Comedy, entertainment, fun facts, upbeat Shorts',
    recommendedRate: '+0%',
  },
  {
    id: 'Aoede',
    lang: 'vi',
    engine: 'gemini-tts',
    gender: 'female',
    region: 'AI Multi',
    category: 'lofi',
    categoryIcon: '☕',
    toneVi: 'Truyền cảm, mềm mại, kể chuyện cuốn hút',
    toneEn: 'Expressive, smooth, captivating storyteller',
    bestForVi: 'Kể chuyện, giải thích kiến thức, tâm lý, đời sống',
    bestForEn: 'Storytelling, explainers, psychology, lifestyle',
    recommendedRate: '+0%',
  },
  {
    id: 'Kore',
    lang: 'vi',
    engine: 'gemini-tts',
    gender: 'female',
    region: 'AI Multi',
    category: 'corporate',
    categoryIcon: '📊',
    toneVi: 'Rõ ràng, hiện đại, chuyên nghiệp',
    toneEn: 'Clear, modern, articulate',
    bestForVi: 'Tin công nghệ, AI, giáo dục, thuyết trình ngắn',
    bestForEn: 'Tech news, AI explainers, education',
    recommendedRate: '+0%',
  },
  {
    id: 'Leda',
    lang: 'vi',
    engine: 'gemini-tts',
    gender: 'female',
    region: 'AI Multi',
    category: 'emotional',
    categoryIcon: '💔',
    toneVi: 'Dịu dàng, sâu lắng, giàu cảm xúc',
    toneEn: 'Gentle, soulful, deeply emotional',
    bestForVi: 'Chuyện cảm động, chữa lành, tình cảm, tự sự',
    bestForEn: 'Emotional stories, healing, heartfelt reflections',
    recommendedRate: '+0%',
  },
];

export interface VoiceCatalogItem {
  id: string;
  lang: 'vi' | 'en';
  engine: 'vieneu' | 'edge' | 'gemini-tts';
  gender: 'male' | 'female';
  region: string;
  category: BgmCategoryId;
  categoryIcon: string;
  toneVi: string;
  toneEn: string;
  bestForVi: string;
  bestForEn: string;
  recommendedRate: string;
  yppTag?: VoiceYppTag;
  yppBadge?: string;
  yppTooltipVi?: string;
  yppTooltipEn?: string;
  isCustom?: boolean;
  customKind?: 'morph' | 'clone';
  defaultFormantPct?: number;
  defaultPitchSt?: number;
}

export const VOICE_CATALOG: VoiceCatalogItem[] = [
  // ===== VIETNAMESE (VieNeu-TTS · Apache-2.0 YPP Safe) =====
  {
    id: 'Thiền Tâm Đức',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Bắc',
    category: 'horror',
    categoryIcon: '👻',
    toneVi: 'Trầm sâu, chậm rãi, ma mị',
    toneEn: 'Deep, slow, eerie & resonant',
    bestForVi: 'Kinh dị, chuyện ma, bí ẩn, tâm linh, trinh thám đêm khuya',
    bestForEn: 'Horror, ghost stories, dark mystery, nocturnal suspense',
    recommendedRate: '-12%',
  },
  {
    id: 'Quang Sơn',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Trung',
    category: 'horror',
    categoryIcon: '👻',
    toneVi: 'Trầm khàn, bí ẩn, đậm chất kể chuyện',
    toneEn: 'Gravelly, mysterious, atmospheric',
    bestForVi: 'Truyện ma miền quê, trinh thám, bí ẩn lịch sử, thriller',
    bestForEn: 'Folklore horror, detective noir, eerie mysteries',
    recommendedRate: '-8%',
  },
  {
    id: 'Minh Đức',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Bắc',
    category: 'lofi',
    categoryIcon: '☕',
    toneVi: 'Rõ chữ, ấm áp, tự nhiên',
    toneEn: 'Clear, warm, natural narrator',
    bestForVi: 'Giải thích kiến thức, kể chuyện 2D/3D, tâm lý, mẹo hay',
    bestForEn: 'Explainers, 2D/3D storytelling, psychology, trivia',
    recommendedRate: '+0%',
  },
  {
    id: 'Hải Đăng',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Bắc',
    category: 'corporate',
    categoryIcon: '📊',
    toneVi: 'Sắc nét, đĩnh đạc, chuyên nghiệp',
    toneEn: 'Crisp, authoritative, newsroom',
    bestForVi: 'Tài chính, đầu tư, công nghệ, biểu đồ số liệu, tin tức',
    bestForEn: 'Finance, investing, tech, data charts, newsroom',
    recommendedRate: '+2%',
  },
  {
    id: 'Ngọc Huyền',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Bắc',
    category: 'cinematic',
    categoryIcon: '🎬',
    toneVi: 'Truyền cảm, mượt mà, giàu hình ảnh',
    toneEn: 'Expressive, smooth, cinematic',
    bestForVi: 'Phim tài liệu điện ảnh, thiên nhiên, vũ trụ, lịch sử',
    bestForEn: 'Cinematic documentary, nature, space, history',
    recommendedRate: '-4%',
  },
  {
    id: 'Thái Sơn',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Nam',
    category: 'cinematic',
    categoryIcon: '🎬',
    toneVi: 'Khỏe khoắn, dứt khoát, kịch tính',
    toneEn: 'Bold, decisive, dramatic',
    bestForVi: 'Review phim, hành động, khoa học viễn tưởng, cao trào',
    bestForEn: 'Movie recaps, action, sci-fi, high-stakes stories',
    recommendedRate: '+0%',
  },
  {
    id: 'Adam bựa',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Nam',
    category: 'upbeat',
    categoryIcon: '⚡',
    toneVi: 'Hài hước, năng lượng, lém lỉnh',
    toneEn: 'Playful, energetic, witty',
    bestForVi: 'Hài hước, meme, thú cưng, giải trí nhanh, phản biện vui',
    bestForEn: 'Comedy, memes, pets, fast entertainment, satire',
    recommendedRate: '+5%',
  },
  {
    id: 'Trúc Ly',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Nam',
    category: 'upbeat',
    categoryIcon: '⚡',
    toneVi: 'Tươi sáng, thân thiện, trẻ trung',
    toneEn: 'Bright, friendly, youthful',
    bestForVi: 'Đời sống, du lịch, ẩm thực, review sản phẩm, giải trí',
    bestForEn: 'Lifestyle, travel, food, product reviews',
    recommendedRate: '+2%',
  },
  {
    id: 'Thùy Dung',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Nam',
    category: 'emotional',
    categoryIcon: '💔',
    toneVi: 'Nhẹ nhàng, sâu lắng, giàu cảm xúc',
    toneEn: 'Gentle, emotional, heartfelt',
    bestForVi: 'Chuyện cảm động, gia đình, tình yêu, chữa lành, tự sự',
    bestForEn: 'Heartfelt stories, family, love, healing, reflections',
    recommendedRate: '-5%',
  },
  {
    id: 'Ngọc Trân',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Trung',
    category: 'emotional',
    categoryIcon: '💔',
    toneVi: 'Dịu dàng, hoài niệm, truyền cảm',
    toneEn: 'Soft, nostalgic, soulful',
    bestForVi: 'Ký ức, chuyện xưa, tâm sự, văn học, cảm xúc sâu lắng',
    bestForEn: 'Nostalgia, memoirs, soulful storytelling',
    recommendedRate: '-5%',
  },
  {
    id: 'Thanh Bình',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Bắc',
    category: 'corporate',
    categoryIcon: '📊',
    toneVi: 'Điềm tĩnh, chuẩn mực, kể chuyện rõ ràng',
    toneEn: 'Calm, steady, articulate storyteller',
    bestForVi: 'Tin tức tổng hợp, phân tích kinh tế, hướng dẫn kỹ thuật',
    bestForEn: 'News briefs, economic analysis, tutorials',
    recommendedRate: '+0%',
  },
  {
    id: 'Xuân Vĩnh',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Bắc',
    category: 'lofi',
    categoryIcon: '☕',
    toneVi: 'Gần gũi, mộc mạc, kể chuyện đời thường',
    toneEn: 'Down-to-earth, casual storyteller',
    bestForVi: 'Kể chuyện đời thường, góc nhìn cuộc sống, podcast ngắn',
    bestForEn: 'Everyday stories, life lessons, short podcasts',
    recommendedRate: '+0%',
  },
  {
    id: 'Thiện Minh',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Bắc',
    category: 'horror',
    categoryIcon: '👻',
    toneVi: 'Đọc truyện trầm ấm, chậm rãi, hồi hộp',
    toneEn: 'Deep storytelling, measured suspense',
    bestForVi: 'Kể chuyện đêm khuya, bí ẩn, truyện ma, tiểu thuyết',
    bestForEn: 'Late-night stories, mystery, ghost tales',
    recommendedRate: '-8%',
  },
  {
    id: 'Mai Anh',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Bắc',
    category: 'corporate',
    categoryIcon: '📊',
    toneVi: 'Nữ phát thanh viên tin tức, sắc nét',
    toneEn: 'Female news anchor, crisp & sharp',
    bestForVi: 'Thời sự, bản tin nhanh, tài chính, công nghệ',
    bestForEn: 'News bulletins, finance, tech briefings',
    recommendedRate: '+2%',
  },
  {
    id: 'Minh Triết',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Nam',
    category: 'corporate',
    categoryIcon: '📊',
    toneVi: 'Nam miền Nam tin tức, gãy gọn chuyên nghiệp',
    toneEn: 'Southern male news anchor, sharp & clear',
    bestForVi: 'Tin tức kinh doanh, phân tích số liệu, review công nghệ',
    bestForEn: 'Business news, data analysis, tech reviews',
    recommendedRate: '+2%',
  },
  {
    id: 'Đức Trí',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Nam',
    category: 'cinematic',
    categoryIcon: '🎬',
    toneVi: 'Đọc truyện miền Nam trầm ấm, kịch tính',
    toneEn: 'Southern male storyteller, warm & dramatic',
    bestForVi: 'Review phim, truyện trinh thám, tài liệu lịch sử',
    bestForEn: 'Movie recaps, detective stories, history docs',
    recommendedRate: '-4%',
  },
  {
    id: 'Ngọc Linh',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Bắc',
    category: 'lofi',
    categoryIcon: '☕',
    toneVi: 'Nữ đọc truyện nhẹ nhàng, truyền cảm',
    toneEn: 'Female storyteller, gentle & expressive',
    bestForVi: 'Kể chuyện tâm lý, sách nói, giải thích nhẹ nhàng',
    bestForEn: 'Psychology stories, audiobooks, calm explainers',
    recommendedRate: '-2%',
  },
  {
    id: 'Quỳnh Anh',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Bắc',
    category: 'emotional',
    categoryIcon: '💔',
    toneVi: 'Nữ đọc truyện sâu lắng, giàu cảm xúc',
    toneEn: 'Female storyteller, soulful & emotional',
    bestForVi: 'Chuyện cảm động, ký ức, truyện ngắn nhân văn',
    bestForEn: 'Heartfelt stories, memoirs, human drama',
    recommendedRate: '-4%',
  },
  {
    id: 'Mỹ Duyên',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Nam',
    category: 'lofi',
    categoryIcon: '☕',
    toneVi: 'Nữ miền Nam đọc truyện ngọt ấm',
    toneEn: 'Southern female storyteller, warm & melodic',
    bestForVi: 'Truyện đời thường, tâm sự, podcast thư giãn',
    bestForEn: 'Everyday stories, reflections, chill podcasts',
    recommendedRate: '+0%',
  },
  {
    id: 'Thục Đoan',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Nam',
    category: 'emotional',
    categoryIcon: '💔',
    toneVi: 'Nữ miền Nam đọc truyện truyền cảm, dịu sâu',
    toneEn: 'Southern female storyteller, tender & deep',
    bestForVi: 'Chuyện gia đình, chữa lành, tự sự cảm xúc',
    bestForEn: 'Family stories, healing, emotional narration',
    recommendedRate: '-4%',
  },
  {
    id: 'Kim Thanh',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Nam',
    category: 'cinematic',
    categoryIcon: '🎬',
    toneVi: 'Nữ miền Nam đọc truyện sắc sảo, cuốn hút',
    toneEn: 'Southern female narrator, vivid & captivating',
    bestForVi: 'Review phim, bí ẩn, truyện kỳ bí',
    bestForEn: 'Movie recaps, mysteries, suspense tales',
    recommendedRate: '+0%',
  },
  {
    id: 'Đoan Trang',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'female',
    region: 'Bắc',
    category: 'upbeat',
    categoryIcon: '⚡',
    toneVi: 'Nữ miền Bắc tự nhiên, thanh thoát',
    toneEn: 'Northern female natural & bright',
    bestForVi: 'Đời sống, mẹo hay, giáo dục, giải trí',
    bestForEn: 'Lifestyle, tips, education, entertainment',
    recommendedRate: '+2%',
  },
  {
    id: 'Phạm Tuyên',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Bắc',
    category: 'cinematic',
    categoryIcon: '🎬',
    toneVi: 'Nam miền Bắc tự nhiên, chững chạc',
    toneEn: 'Northern male natural & poised',
    bestForVi: 'Lịch sử, văn hóa, khoa học thường thức',
    bestForEn: 'History, culture, popular science',
    recommendedRate: '+0%',
  },
  {
    id: 'Adam',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Nam',
    category: 'upbeat',
    categoryIcon: '⚡',
    toneVi: 'Nam miền Nam tự nhiên, trẻ trung',
    toneEn: 'Southern male natural & youthful',
    bestForVi: 'Vlog ngắn, giải trí, review đời sống',
    bestForEn: 'Short vlogs, entertainment, lifestyle reviews',
    recommendedRate: '+2%',
  },
  {
    id: 'Quốc Tuấn',
    lang: 'vi',
    engine: 'vieneu',
    gender: 'male',
    region: 'Bắc',
    category: 'lofi',
    categoryIcon: '☕',
    toneVi: 'Nam miền Bắc tự nhiên, thân thiện',
    toneEn: 'Northern male natural & friendly',
    bestForVi: 'Kể chuyện, chia sẻ kiến thức, podcast',
    bestForEn: 'Storytelling, knowledge sharing, podcasts',
    recommendedRate: '+0%',
  },

  // ===== ENGLISH (Edge Neural) =====
  {
    id: 'en-GB-RyanNeural',
    lang: 'en',
    engine: 'edge',
    gender: 'male',
    region: 'UK',
    category: 'horror',
    categoryIcon: '👻',
    toneVi: 'Anh-Anh trầm lạnh, kịch tính',
    toneEn: 'Deep British, chilling & suspenseful',
    bestForVi: 'Kinh dị, bí ẩn, tài liệu noir, chuyện ma tiếng Anh',
    bestForEn: 'Horror, dark mysteries, noir thrillers, ghost stories',
    recommendedRate: '-10%',
  },
  {
    id: 'en-US-BrianNeural',
    lang: 'en',
    engine: 'edge',
    gender: 'male',
    region: 'US',
    category: 'cinematic',
    categoryIcon: '🎬',
    toneVi: 'Trầm ấm, chuẩn phim tài liệu',
    toneEn: 'Deep, warm documentary narrator',
    bestForVi: 'Phim tài liệu AI, lịch sử, khoa học, điện ảnh',
    bestForEn: 'Cinematic docs, history, science, dramatic narration',
    recommendedRate: '-4%',
  },
  {
    id: 'en-US-AndrewNeural',
    lang: 'en',
    engine: 'edge',
    gender: 'male',
    region: 'US',
    category: 'lofi',
    categoryIcon: '☕',
    toneVi: 'Tự nhiên, linh hoạt, dễ cuốn',
    toneEn: 'Natural, engaging everyday narrator',
    bestForVi: 'Giải thích kiến thức, 2D/3D storytelling, Shorts viral',
    bestForEn: 'Explainers, 2D/3D storytelling, viral Shorts',
    recommendedRate: '+0%',
  },
  {
    id: 'en-US-GuyNeural',
    lang: 'en',
    engine: 'edge',
    gender: 'male',
    region: 'US',
    category: 'corporate',
    categoryIcon: '📊',
    toneVi: 'Chuyên nghiệp, dứt khoát, tin tức',
    toneEn: 'Professional, crisp news & finance',
    bestForVi: 'Tài chính, kinh doanh, dữ liệu, công nghệ',
    bestForEn: 'Finance, business, data charts, tech news',
    recommendedRate: '+2%',
  },
  {
    id: 'en-US-EmmaNeural',
    lang: 'en',
    engine: 'edge',
    gender: 'female',
    region: 'US',
    category: 'upbeat',
    categoryIcon: '⚡',
    toneVi: 'Tươi tắn, nhanh nhạy, hiện đại',
    toneEn: 'Bright, modern, energetic',
    bestForVi: 'Giải trí, xu hướng, đời sống, mẹo vặt nhanh',
    bestForEn: 'Trends, lifestyle, upbeat trivia, quick tips',
    recommendedRate: '+4%',
  },
  {
    id: 'en-US-AvaNeural',
    lang: 'en',
    engine: 'edge',
    gender: 'female',
    region: 'US',
    category: 'emotional',
    categoryIcon: '💔',
    toneVi: 'Ấm áp, giàu cảm xúc, truyền cảm',
    toneEn: 'Warm, empathetic, emotional',
    bestForVi: 'Chuyện cảm động, tâm lý, chữa lành, tự sự',
    bestForEn: 'Emotional stories, psychology, heartfelt reflections',
    recommendedRate: '-4%',
  },
  {
    id: 'en-US-AriaNeural',
    lang: 'en',
    engine: 'edge',
    gender: 'female',
    region: 'US',
    category: 'corporate',
    categoryIcon: '📊',
    toneVi: 'Sắc sảo, rõ ràng, hiện đại',
    toneEn: 'Articulate, sharp, modern presenter',
    bestForVi: 'Tin công nghệ, AI, thuyết trình ngắn, kiến thức',
    bestForEn: 'Tech, AI explainers, sharp presentations',
    recommendedRate: '+0%',
  },
  {
    id: 'en-GB-SoniaNeural',
    lang: 'en',
    engine: 'edge',
    gender: 'female',
    region: 'UK',
    category: 'cinematic',
    categoryIcon: '🎬',
    toneVi: 'Anh-Anh thanh lịch, cuốn hút',
    toneEn: 'Elegant British, refined storytelling',
    bestForVi: 'Lịch sử, nghệ thuật, du lịch, tài liệu sang trọng',
    bestForEn: 'History, art, luxury travel, refined documentaries',
    recommendedRate: '-2%',
  },
];

export function getVoiceStylePrompt(styleId?: string, customPrompt?: string): string {
  if (styleId === 'custom' && customPrompt?.trim()) return customPrompt.trim();
  const preset = VOICE_STYLE_PRESETS.find((s) => s.id === styleId);
  return preset?.prompt || VOICE_STYLE_PRESETS[2].prompt;
}

export function getVoiceFxFilter(fxId?: string): string {
  const preset = VOICE_FX_PRESETS.find((f) => f.id === fxId);
  return preset?.ffmpegFilter || '';
}

const CAT_ICON: Record<string, string> = {
  horror: '👻',
  cinematic: '🎬',
  lofi: '☕',
  upbeat: '⚡',
  corporate: '📊',
  emotional: '💔',
  other: '🧬',
};

function enrichVoiceYpp(v: VoiceCatalogItem): VoiceCatalogItem {
  const tag: VoiceYppTag = v.yppTag ?? (v.engine === 'vieneu' ? 'ypp_safe' : 'ypp_ai_label');
  const def = VOICE_YPP_TAGS[tag];
  return {
    ...v,
    yppTag: tag,
    yppBadge: def.badge,
    yppTooltipVi: def.tooltipVi,
    yppTooltipEn: def.tooltipEn,
  };
}

export function listVoiceCatalog(lang?: 'vi' | 'en'): VoiceCatalogItem[] {
  const customs: VoiceCatalogItem[] = readCustomVoicesMeta().map((c) => {
    const tagDef = VOICE_YPP_TAGS[c.yppTag] ?? VOICE_YPP_TAGS.no_ypp;
    const isMorph = c.kind === 'morph';
    return {
      id: c.id,
      lang: c.lang || 'vi',
      engine: 'vieneu',
      gender: c.gender || 'male',
      region: isMorph ? '🧬 Morph' : '🎤 Clone',
      category: c.category || 'lofi',
      categoryIcon: CAT_ICON[c.category] || '🧬',
      toneVi: isMorph ? `Giọng lai (${c.voiceA} + ${c.voiceB})` : `Giọng nhân bản (${c.sourceNote || 'file mẫu'})`,
      toneEn: isMorph ? `Morphed (${c.voiceA} + ${c.voiceB})` : `Cloned (${c.sourceNote || 'sample'})`,
      bestForVi: c.sourceNote || (isMorph ? 'Giọng độc quyền mới, giữ nguyên tính chất thể loại' : 'Giọng lưu từ file mẫu'),
      bestForEn: c.sourceNote || (isMorph ? 'Unique morphed voice preserving genre cadence' : 'Saved cloned voice'),
      recommendedRate: c.recommendedRate || '+0%',
      yppTag: c.yppTag,
      yppBadge: tagDef.badge,
      yppTooltipVi: tagDef.tooltipVi,
      yppTooltipEn: tagDef.tooltipEn,
      isCustom: true,
      customKind: c.kind,
      defaultFormantPct: c.formantPct,
      defaultPitchSt: c.pitchSt,
    };
  });

  const base = VOICE_CATALOG.map(enrichVoiceYpp);
  const all = [...customs, ...base];
  if (!lang) return all;
  return all.filter((v) => v.lang === lang);
}

export function listGeminiVoicesCatalog(): VoiceCatalogItem[] {
  return GEMINI_VOICES.map(enrichVoiceYpp);
}

export function resolveVoiceYppInfo(voiceId?: string, ttsEngine?: string): VoiceYppTag {
  if (ttsEngine === 'gemini-tts') return 'ypp_ai_label';
  const custom = readCustomVoicesMeta().find((c) => c.id === voiceId);
  if (custom) return custom.yppTag;
  const built = VOICE_CATALOG.find((v) => v.id === voiceId);
  if (built) return built.yppTag ?? (built.engine === 'vieneu' ? 'ypp_safe' : 'ypp_ai_label');
  return ttsEngine === 'edge' ? 'ypp_ai_label' : 'ypp_safe';
}

export function recommendVoiceForTopic(
  topic: string,
  lang: 'vi' | 'en' = 'vi',
  hints?: { engine?: string; stylePreset?: string; theme?: string },
): VoiceCatalogItem {
  const cat = inferBgmCategory(topic, hints);
  const pool = listVoiceCatalog(lang);
  return pool.find((v) => v.category === cat) ?? pool[0];
}

export function recommendStyleForTopic(
  topic: string,
  hints?: { engine?: string; stylePreset?: string; theme?: string },
): VoiceStylePreset {
  const cat = inferBgmCategory(topic, hints);
  return VOICE_STYLE_PRESETS.find((s) => s.category === cat) ?? VOICE_STYLE_PRESETS[2];
}
