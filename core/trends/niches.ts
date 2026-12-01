import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getRegionQueryLangBucket } from './regions.js';
import type { NicheSpec } from './types.js';

const CUSTOM_NICHES_PATH = resolve(process.cwd(), 'workspace/trends/niches.json');

export const BUILTIN_NICHES: NicheSpec[] = [
  {
    id: 'psychology',
    name: 'Tâm lý & Nghịch lý',
    nameEn: 'Psychology & Paradox',
    icon: '🧠',
    builtIn: true,
    bilibiliRid: 36,
    queries: {
      en: ['psychology facts', 'cognitive bias explained', 'human behavior paradox', 'dark psychology'],
      vi: ['tâm lý học hành vi', 'nghịch lý thú vị', 'sự thật tâm lý con người', 'hiệu ứng tâm lý'],
      ja: ['心理学 雑学', '認知バイアス 解説', '人間の心理'],
      ko: ['심리학 팩트', '인지 편향 설명', '인간 심리'],
      zh: ['心理学 科普', '认知偏差', '人性心理'],
    },
  },
  {
    id: 'finance',
    name: 'Tài chính & Kinh tế',
    nameEn: 'Finance & Economy',
    icon: '💰',
    builtIn: true,
    bilibiliRid: 207,
    queries: {
      en: ['personal finance explained', 'economy recession money', 'investing wealth mistakes', 'wall street'],
      vi: ['tài chính cá nhân', 'kinh tế lạm phát', 'đầu tư chứng khoán tiền', 'bẫy tài chính'],
      ja: ['お金 経済 解説', '投資 資産形成', '金融 ニュース'],
      ko: ['재테크 경제 설명', '투자 금융', '돈 버는 법'],
      zh: ['财经 经济 分析', '金融 投资', '理财 科普'],
    },
  },
  {
    id: 'ai_tech',
    name: 'AI & Công nghệ',
    nameEn: 'AI & Tech',
    icon: '🤖',
    builtIn: true,
    bilibiliRid: 188,
    queries: {
      en: ['AI tools news', 'artificial intelligence breakthrough', 'tech gadgets review', 'future technology'],
      vi: ['công nghệ AI mới nhất', 'trí tuệ nhân tạo', 'review công nghệ', 'tương lai công nghệ'],
      ja: ['AI 最新 ニュース', '生成AI 活用', 'テクノロジー ガジェット'],
      ko: ['AI 최신 기술', '인공지능 도구', '테크 리뷰'],
      zh: ['人工智能 AI 最新', '科技 测评', '数码 科技'],
    },
  },
  {
    id: 'history_war',
    name: 'Lịch sử & Chiến tranh',
    nameEn: 'History & Geopolitics',
    icon: '🏛️',
    builtIn: true,
    bilibiliRid: 36,
    queries: {
      en: ['untold history facts', 'world war secret story', 'ancient civilization mystery', 'geopolitics explained'],
      vi: ['lịch sử thế giới bí ẩn', 'chiến tranh lịch sử', 'địa chính trị phân tích', 'cổ đại sự thật'],
      ja: ['歴史 雑学 ミステリー', '世界史 解説', '地政学 ニュース'],
      ko: ['역사 미스터리', '세계사 이야기', '지정학 분석'],
      zh: ['历史 科普 揭秘', '战争 历史', '地缘政治'],
    },
  },
  {
    id: 'science_space',
    name: 'Khoa học & Vũ trụ',
    nameEn: 'Science & Space',
    icon: '🌌',
    builtIn: true,
    bilibiliRid: 36,
    queries: {
      en: ['space universe facts', 'quantum physics explained', 'science experiment mind blowing', 'ocean deep sea'],
      vi: ['vũ trụ thiên văn', 'khoa học giải thích', 'thí nghiệm khoa học', 'đại dương sâu thẳm'],
      ja: ['宇宙 雑学 科学', '量子力学 解説', '深海 ミステリー'],
      ko: ['우주 과학 미스터리', '양자역학 쉽게', '심해 생물'],
      zh: ['宇宙 太空 科普', '科学 实验', '量子 物理'],
    },
  },
  {
    id: 'mystery_crime',
    name: 'Bí ẩn & True Crime',
    nameEn: 'Mystery & True Crime',
    icon: '🕵️',
    builtIn: true,
    bilibiliRid: 160,
    queries: {
      en: ['unsolved mystery story', 'true crime documentary', 'creepy internet mystery', 'real life survival story'],
      vi: ['vụ án bí ẩn có thật', 'bí ẩn chưa có lời giải', 'câu chuyện sinh tồn', 'kỳ án thế giới'],
      ja: ['未解決事件 ミステリー', '怖い話 実話', '世界の謎'],
      ko: ['미스터리 실화', '미제 사건', '실제 생존 이야기'],
      zh: ['悬案 真实事件', '未解之谜', '奇闻 异事'],
    },
  },
  {
    id: 'movie_recap',
    name: 'Review & Tóm tắt Phim',
    nameEn: 'Movie Recap & Cinema',
    icon: '🍿',
    builtIn: true,
    bilibiliRid: 181,
    queries: {
      en: ['movie recap explained', 'ending explained film analysis', 'sci fi movie summary', 'best thriller movie'],
      vi: ['review phim hay', 'tóm tắt phim kinh dị khoa học', 'giải thích phim', 'phân tích điện ảnh'],
      ja: ['映画 考察 解説', 'ネタバレ 映画 レビュー', '名作 映画'],
      ko: ['영화 리뷰 결말포함', '영화 해석', '명작 영화 추천'],
      zh: ['电影解说', '高分电影 深度解析', '科幻 悬疑 电影'],
    },
  },
  {
    id: 'business_case',
    name: 'Kinh doanh & Case Study',
    nameEn: 'Business & Case Study',
    icon: '📈',
    builtIn: true,
    bilibiliRid: 207,
    queries: {
      en: ['how company makes money', 'business strategy case study', 'billionaire startup story', 'marketing genius'],
      vi: ['chiến lược kinh doanh', 'câu chuyện thương hiệu', 'case study marketing', 'khởi nghiệp thành công'],
      ja: ['ビジネス 戦略 解説', '企業 成功事例', 'マーケティング'],
      ko: ['비즈니스 전략 사례', '기업 성공 스토리', '마케팅 분석'],
      zh: ['商业 案例 分析', '品牌 战略', '创业 故事'],
    },
  },
  {
    id: 'self_help',
    name: 'Triết lý & Phát triển bản thân',
    nameEn: 'Self-Improvement & Stoicism',
    icon: '🧭',
    builtIn: true,
    bilibiliRid: 36,
    queries: {
      en: ['stoicism life advice', 'discipline habits productivity', 'philosophy wisdom explained', 'dopamine detox'],
      vi: ['phát triển bản thân kỷ luật', 'triết lý sống khắc kỷ', 'thói quen người thành công', 'tư duy đột phá'],
      ja: ['自己啓発 習慣', '哲学 生き方', '集中力 生産性'],
      ko: ['자기계발 습관', '철학 인생 조언', '도파민 디톡스'],
      zh: ['个人成长 自律', '哲学 思考', '认知 提升'],
    },
  },
  {
    id: 'health_bio',
    name: 'Sức khỏe & Cơ thể',
    nameEn: 'Health & Human Body',
    icon: '🧬',
    builtIn: true,
    bilibiliRid: 160,
    queries: {
      en: ['human body facts animation', 'what happens when you sleep', 'nutrition health science', 'brain neuroscience'],
      vi: ['cơ thể con người sự thật', 'sức khỏe khoa học giấc ngủ', 'dinh dưỡng não bộ', 'bác sĩ giải thích'],
      ja: ['健康 科学 睡眠', '人体の不思議', '脳科学 解説'],
      ko: ['건강 과학 수면', '인체 신비', '뇌과학 설명'],
      zh: ['健康 科普 医学', '人体 奥秘', '睡眠 营养'],
    },
  },
  {
    id: 'nature_animals',
    name: 'Thiên nhiên & Động vật',
    nameEn: 'Nature & Wildlife',
    icon: '🦁',
    builtIn: true,
    bilibiliRid: 217,
    queries: {
      en: ['wild animals facts nature', 'predator documentary wildlife', 'amazing creatures earth', 'ocean animals'],
      vi: ['thế giới động vật hoang dã', 'sinh vật kỳ lạ thiên nhiên', 'khám phá tự nhiên', 'đại dương sinh vật'],
      ja: ['動物 雑学 生態', '野生動物 ドキュメンタリー', '自然 驚異'],
      ko: ['야생동물 다큐', '신기한 동물', '자연의 신비'],
      zh: ['野生动物 纪录片', '自然 科普', '奇妙 生物'],
    },
  },
  {
    id: 'gaming_anime',
    name: 'Game & Anime / 3D',
    nameEn: 'Gaming & Anime / 3D',
    icon: '🎮',
    builtIn: true,
    bilibiliRid: 4,
    queries: {
      en: ['gaming news lore explained', 'anime fight breakdown', '3D animation short film', 'indie game viral'],
      vi: ['phân tích game cốt truyện', 'anime hoạt hình 3D', 'phim ngắn 3D AI', 'tin game hot'],
      ja: ['ゲーム 解説 考察', 'アニメ 名シーン', '3D アニメーション'],
      ko: ['게임 스토리 해석', '애니메이션 리뷰', '3D 단편'],
      zh: ['游戏 杂谈 剧情', '国创 动画', '3D 短片'],
    },
  },
  {
    id: 'entertainment_viral',
    name: 'Giải trí & Viral Tổng hợp',
    nameEn: 'Viral & Entertainment',
    icon: '🔥',
    builtIn: true,
    bilibiliRid: 0,
    queries: {
      en: ['viral challenge trending', 'insane moments caught on camera', 'crazy engineering builds', 'social experiment'],
      vi: ['thử thách viral hài hước', 'khoảnh khắc khó tin', 'thí nghiệm xã hội', 'xu hướng giải trí'],
      ja: ['バズった 動画 話題', '検証 実験 面白い', 'トレンド 動画'],
      ko: ['인기 급상승 챌린지', '실험 카메라', '화제 영상'],
      zh: ['热门 爆笑 挑战', '脑洞 实验', '全网 爆火'],
    },
  },
];

function readCustomNiches(): NicheSpec[] {
  if (!existsSync(CUSTOM_NICHES_PATH)) return [];
  try {
    const parsed = JSON.parse(readFileSync(CUSTOM_NICHES_PATH, 'utf8'));
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((x): x is NicheSpec => Boolean(x && typeof x === 'object' && typeof x.id === 'string' && typeof x.name === 'string'))
      .map((x) => ({ ...x, builtIn: false }));
  } catch {
    return [];
  }
}

function writeCustomNiches(list: NicheSpec[]): void {
  mkdirSync(dirname(CUSTOM_NICHES_PATH), { recursive: true });
  writeFileSync(CUSTOM_NICHES_PATH, JSON.stringify(list, null, 2));
}

export function listAllNiches(): NicheSpec[] {
  const custom = readCustomNiches();
  return [...custom, ...BUILTIN_NICHES];
}

export function getNicheById(id?: string): NicheSpec | undefined {
  if (!id) return undefined;
  return listAllNiches().find((n) => n.id === id);
}

export function saveCustomNiche(input: {
  id?: string;
  name: string;
  nameEn?: string;
  icon?: string;
  keywords: string[];
  preferredRegion?: string;
}): NicheSpec {
  const cleanName = input.name.trim().slice(0, 60);
  if (!cleanName) throw new Error('Tên ngách không được để trống.');
  const kws = input.keywords
    .map((k) => k.trim())
    .filter(Boolean)
    .slice(0, 8);
  if (kws.length === 0) kws.push(cleanName);

  const slug =
    input.id?.trim() ||
    `custom_${cleanName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 28) || Date.now().toString(36)}`;

  const existing = readCustomNiches();
  const entry: NicheSpec = {
    id: slug,
    name: cleanName,
    nameEn: (input.nameEn || cleanName).trim().slice(0, 60),
    icon: (input.icon || '⭐').trim().slice(0, 4) || '⭐',
    builtIn: false,
    queries: {
      en: kws,
      vi: kws,
      ja: kws,
      ko: kws,
      zh: kws,
    },
    preferredRegion: input.preferredRegion?.trim().toUpperCase() || undefined,
    createdAt: new Date().toISOString(),
  };

  const next = [entry, ...existing.filter((n) => n.id !== entry.id)];
  writeCustomNiches(next);
  return entry;
}

export function deleteCustomNiche(id: string): boolean {
  const existing = readCustomNiches();
  const next = existing.filter((n) => n.id !== id);
  if (next.length === existing.length) return false;
  writeCustomNiches(next);
  return true;
}

export function resolveNicheQueriesForRegion(niche: NicheSpec | undefined, regionCode: string): string[] {
  if (!niche) return [];
  const bucket = getRegionQueryLangBucket(regionCode);
  const localized = niche.queries[bucket];
  if (localized && localized.length > 0) return localized;
  return niche.queries.en ?? niche.queries.vi ?? Object.values(niche.queries).find((a) => a && a.length > 0) ?? [niche.name];
}
