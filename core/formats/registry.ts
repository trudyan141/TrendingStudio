import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EngineId, FormatMatchSignals, PlatformId, ViralDnaSpec } from '../trends/types.js';

export interface StudioFormatSpec {
  id: string;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  builtIn: boolean;
  baseEngine: EngineId | 'custom';
  costLabel: string;
  costLabelEn: string;
  createdAt: string;
  sourceUrl?: string;
  sourcePlatform?: PlatformId;
  matchSignals: FormatMatchSignals;
  viralDna?: ViralDnaSpec;
  defaults?: {
    targetDurationSec?: number;
    language?: 'vi' | 'en';
    theme?: string;
    visualStyle?: string;
    voice?: string;
    bgm?: string;
  };
}

export interface FormatBackupPayload {
  schemaVersion: 1;
  app: 'TrendingStudio';
  exportedAt: string;
  formats: StudioFormatSpec[];
}

const FORMATS_DIR = resolve(process.cwd(), 'workspace/formats');
const REGISTRY_PATH = resolve(FORMATS_DIR, 'registry.json');
const SAFE_ID_RE = /^[a-z0-9][a-z0-9_-]{1,48}$/;

export const BUILT_IN_FORMATS: StudioFormatSpec[] = [
  {
    id: 'threejs-2d3d',
    name: 'Hoạt hình 2D trong cảnh 3D',
    nameEn: '2D-in-3D Animation',
    description: 'Nhân vật 2D thoại nhiều giọng, bối cảnh 3D + camera chuyển động mượt.',
    descriptionEn: '2D characters with multi-voice dialogue inside procedural 3D worlds with drifting camera.',
    builtIn: true,
    baseEngine: 'threejs-2d3d',
    costLabel: 'Chi phí API: 0đ',
    costLabelEn: '$0 API cost',
    createdAt: '2026-01-01T00:00:00.000Z',
    matchSignals: {
      keywords: [
        'story', 'paradox', 'psychology', 'history', 'secret', 'why', 'effect', 'trick', 'myth', 'airport', 'human',
        'kể chuyện', 'nghịch lý', 'tâm lý', 'lịch sử', 'bí mật', 'tại sao', 'vì sao', 'hiệu ứng', 'câu chuyện',
        'hội thoại', 'bất ngờ', 'con người', 'thí nghiệm', 'experiment', 'social', 'brain', 'behavior',
        'sự thật', 'kỳ lạ', 'weird', 'explained', 'todayilearned', 'til', 'dialogue', 'situation',
      ],
      hashtags: ['storytime', 'psychology', 'history', 'facts', 'didyouknow', 'paradox', 'animation', 'tamly', 'lichsu', 'kienthuc'],
      visualStyleTags: ['2d_character', '3d_stage', 'stickman', 'explainer_skit', 'storytelling'],
      narrativeArchetypes: ['paradox_story', 'historical_anecdote', 'social_experiment', 'dialogue_skit'],
      durationRange: [20, 120],
    },
    defaults: { targetDurationSec: 60, language: 'vi' },
  },
  {
    id: 'hyperframes-remotion',
    name: 'Đồ họa chuyển động & Số liệu',
    nameEn: 'Motion Graphics & Data',
    description: 'Biểu đồ, con số, bảng tin, so sánh, công thức. Hợp tài chính, kinh tế, tin tức.',
    descriptionEn: 'Charts, stat hooks, news cards, comparisons, formulas. Ideal for finance, economy, and news.',
    builtIn: true,
    baseEngine: 'hyperframes-remotion',
    costLabel: 'Chi phí API: 0đ',
    costLabelEn: '$0 API cost',
    createdAt: '2026-01-01T00:00:00.000Z',
    matchSignals: {
      keywords: [
        'finance', 'money', 'invest', 'inflation', 'stock', 'crypto', 'gdp', 'economy', 'salary', 'tax', 'market',
        'news', 'data', 'chart', 'stat', 'percent', 'billion', 'million', 'vs', 'compare', 'ranking', 'top',
        'tài chính', 'tiền', 'đầu tư', 'lạm phát', 'chứng khoán', 'kinh tế', 'lương', 'thuế', 'thị trường',
        'tin tức', 'số liệu', 'biểu đồ', 'phần trăm', 'tỷ', 'triệu', 'so sánh', 'công thức', 'bảng xếp hạng',
        'ai news', 'tech', 'coding', 'benchmark', 'trends',
      ],
      hashtags: ['finance', 'investing', 'money', 'economy', 'data', 'news', 'taichinh', 'dautu', 'tintuc', 'kinhte'],
      visualStyleTags: ['motion_graphics', 'kinetic_text', 'charts', 'infographic', 'news_card'],
      narrativeArchetypes: ['stat_hook', 'comparison_vs', 'listicle_ranking', 'news_explainer'],
      durationRange: [15, 180],
    },
    defaults: { targetDurationSec: 45, language: 'vi', theme: 'emerald_wealth' },
  },
  {
    id: 'ai-video',
    name: 'Video AI điện ảnh (Flow / Veo / Kling)',
    nameEn: 'AI Cinema Video (Flow / Veo / Kling)',
    description: 'Cảnh quay AI điện ảnh có ảnh neo đồng nhất + phụ đề karaoke qua Google Flow Credit / API.',
    descriptionEn: 'Cinematic AI scenes with consistency anchors and word-sync karaoke captions via Google Flow Credit / API.',
    builtIn: true,
    baseEngine: 'ai-video',
    costLabel: 'Google Flow Credit / API',
    costLabelEn: 'Google Flow Credit / API',
    createdAt: '2026-01-01T00:00:00.000Z',
    matchSignals: {
      keywords: [
        'nature', 'ocean', 'space', 'universe', 'planet', 'earth', 'animal', 'wolf', 'wildlife', 'ancient', 'future',
        '2090', '2100', 'sci-fi', 'cinematic', 'documentary', 'mystery', 'deep sea', 'volcano', 'storm', 'lighthouse',
        'thiên nhiên', 'đại dương', 'vũ trụ', 'hành tinh', 'trái đất', 'động vật', 'cổ đại', 'tương lai', 'điện ảnh',
        'tài liệu', 'bí ẩn', 'biển sâu', 'núi lửa', 'bão', 'kỳ quan', 'khoa học viễn tưởng', 'kiến trúc',
      ],
      hashtags: ['nature', 'space', 'documentary', 'cinematic', 'science', 'wildlife', 'scifi', 'khampha', 'vutru'],
      visualStyleTags: ['cinematic', 'photorealistic', 'documentary', 'scifi', 'epic_landscape'],
      narrativeArchetypes: ['nature_documentary', 'scifi_what_if', 'epic_mystery', 'visual_journey'],
      durationRange: [20, 90],
    },
    defaults: { targetDurationSec: 40, language: 'vi', visualStyle: 'cinematic_doc' },
  },
  {
    id: 'shadiao-bear',
    name: 'Hoạt hình Gấu / Truyện 2D (Tiên hiệp · Huyền huyễn · Zombie · Hài)',
    nameEn: 'Bear / Shadiao 2D Story Animation',
    description: 'Nhân vật Chibi Paper-Doll + Mặt Gấu lật mặt, VFX chiến đấu (kiếm khí, trận pháp, súng), hỗ trợ 9:16 & 16:9, Kho tài nguyên tái dùng.',
    descriptionEn: 'Chibi Paper-Doll + Bear Meme faces, anime combat VFX (sword qi, arrays, gunfire), 9:16 & 16:9, reusable Asset Vault.',
    builtIn: true,
    baseEngine: 'shadiao-bear',
    costLabel: 'Chi phí API: 0đ (10x tối ưu token)',
    costLabelEn: '$0 API cost (10x token-optimized)',
    createdAt: '2026-12-02T00:00:00.000Z',
    matchSignals: {
      keywords: [
        'tu tiên', 'tiên hiệp', 'tông môn', 'hệ thống', 'hoạt hình gấu', 'trận pháp', 'kiếm khí', 'đại đế', 'lão lục',
        'huyền huyễn', 'dị năng', 'mạt thế', 'zombie', 'tang thi', 'tổng tài', 'vả mặt', 'xuyên không',
        'shadiao', 'xianxia', 'cultivation', 'donghua', 'chibi', 'apocalypse', '沙雕动画', '修仙', '熊猫头',
      ],
      hashtags: ['hoathinhgau', 'tutien', 'tienhiep', 'hoathinhtrungquoc', 'shadiao', 'matthe', 'zombie', 'truyentranh'],
      visualStyleTags: ['shadiao_bear', 'chibi_2d', 'anime_donghua', 'combat_vfx', 'system_hud'],
      narrativeArchetypes: ['xianxia_face_slap', 'system_progression', 'zombie_survival', 'comedy_skit'],
      durationRange: [30, 600],
    },
    defaults: { targetDurationSec: 60, language: 'vi' },
  },
];

function ensureFormatsDir(): void {
  mkdirSync(FORMATS_DIR, { recursive: true });
}

export function slugifyFormatId(raw: string): string {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40);
  if (clean.length >= 2 && /^[a-z0-9]/.test(clean)) return clean;
  return `fmt_${Date.now().toString(36)}`;
}

function readCustomRegistry(): StudioFormatSpec[] {
  if (!existsSync(REGISTRY_PATH)) return [];
  try {
    const parsed = JSON.parse(readFileSync(REGISTRY_PATH, 'utf8')) as { formats?: StudioFormatSpec[] } | StudioFormatSpec[];
    const list = Array.isArray(parsed) ? parsed : (parsed.formats ?? []);
    return list.filter((f) => f && typeof f.id === 'string' && !f.builtIn);
  } catch {
    return [];
  }
}

function writeCustomRegistry(formats: StudioFormatSpec[]): void {
  ensureFormatsDir();
  writeFileSync(
    REGISTRY_PATH,
    JSON.stringify({ schemaVersion: 1, updatedAt: new Date().toISOString(), formats }, null, 2)
  );
}

export function listCustomFormats(): StudioFormatSpec[] {
  return readCustomRegistry();
}

export function listAllFormats(): StudioFormatSpec[] {
  return [...BUILT_IN_FORMATS, ...readCustomRegistry()];
}

export function getFormatById(id: string): StudioFormatSpec | null {
  return listAllFormats().find((f) => f.id === id) ?? null;
}

export interface SaveFormatInput {
  id?: string;
  name: string;
  nameEn?: string;
  description: string;
  descriptionEn?: string;
  baseEngine?: EngineId | 'custom';
  costLabel?: string;
  costLabelEn?: string;
  sourceUrl?: string;
  sourcePlatform?: PlatformId;
  matchSignals: FormatMatchSignals;
  viralDna?: ViralDnaSpec;
  defaults?: StudioFormatSpec['defaults'];
}

export function saveCustomFormat(input: SaveFormatInput): StudioFormatSpec {
  const builtInIds = new Set(BUILT_IN_FORMATS.map((b) => b.id));
  let id = input.id ? slugifyFormatId(input.id) : slugifyFormatId(input.name);
  if (builtInIds.has(id) || !SAFE_ID_RE.test(id)) {
    id = `custom_${slugifyFormatId(input.name)}`.slice(0, 44);
  }

  const baseEngine: StudioFormatSpec['baseEngine'] =
    input.baseEngine === 'threejs-2d3d' || input.baseEngine === 'hyperframes-remotion' || input.baseEngine === 'ai-video'
      ? input.baseEngine
      : 'threejs-2d3d';

  const defaultCost = baseEngine === 'ai-video' ? 'Google Flow Credit / API' : 'Chi phí API: 0đ (DNA Remix)';
  const defaultCostEn = baseEngine === 'ai-video' ? 'Google Flow Credit / API' : '$0 API cost (DNA Remix)';

  const spec: StudioFormatSpec = {
    id,
    name: input.name.trim(),
    nameEn: (input.nameEn || input.name).trim(),
    description: input.description.trim(),
    descriptionEn: (input.descriptionEn || input.description).trim(),
    builtIn: false,
    baseEngine,
    costLabel: (input.costLabel || defaultCost).trim(),
    costLabelEn: (input.costLabelEn || defaultCostEn).trim(),
    createdAt: new Date().toISOString(),
    sourceUrl: input.sourceUrl,
    sourcePlatform: input.sourcePlatform,
    matchSignals: {
      keywords: [...new Set((input.matchSignals?.keywords ?? []).map((k) => k.trim().toLowerCase()).filter(Boolean))],
      hashtags: [...new Set((input.matchSignals?.hashtags ?? []).map((h) => h.replace(/^#/, '').trim().toLowerCase()).filter(Boolean))],
      visualStyleTags: [...new Set((input.matchSignals?.visualStyleTags ?? []).map((v) => v.trim().toLowerCase()).filter(Boolean))],
      narrativeArchetypes: [...new Set((input.matchSignals?.narrativeArchetypes ?? []).map((a) => a.trim().toLowerCase()).filter(Boolean))],
      durationRange:
        Array.isArray(input.matchSignals?.durationRange) && input.matchSignals.durationRange.length === 2
          ? [Number(input.matchSignals.durationRange[0]) || 15, Number(input.matchSignals.durationRange[1]) || 90]
          : [15, 90],
      platforms: input.matchSignals?.platforms,
    },
    viralDna: input.viralDna,
    defaults: input.defaults,
  };

  ensureFormatsDir();
  writeFileSync(resolve(FORMATS_DIR, `${id}.json`), JSON.stringify(spec, null, 2));

  const current = readCustomRegistry().filter((f) => f.id !== id);
  current.unshift(spec);
  writeCustomRegistry(current);
  return spec;
}

export function deleteCustomFormat(id: string): boolean {
  if (BUILT_IN_FORMATS.some((b) => b.id === id)) {
    throw new Error('Cannot delete built-in studio format');
  }
  const current = readCustomRegistry();
  const next = current.filter((f) => f.id !== id);
  if (next.length === current.length) return false;
  writeCustomRegistry(next);
  const singlePath = resolve(FORMATS_DIR, `${id}.json`);
  if (existsSync(singlePath)) {
    try {
      unlinkSync(singlePath);
    } catch {
      // ignore cleanup error
    }
  }
  return true;
}

export function exportFormatsBackup(): FormatBackupPayload {
  const custom = readCustomRegistry();
  const enriched = custom.map((fmt) => {
    const filePath = resolve(FORMATS_DIR, `${fmt.id}.json`);
    if (existsSync(filePath)) {
      try {
        return JSON.parse(readFileSync(filePath, 'utf8')) as StudioFormatSpec;
      } catch {
        return fmt;
      }
    }
    return fmt;
  });
  return {
    schemaVersion: 1,
    app: 'TrendingStudio',
    exportedAt: new Date().toISOString(),
    formats: enriched,
  };
}

export function importFormatsBackup(
  payload: unknown,
  mode: 'merge' | 'replace' = 'merge'
): { importedCount: number; totalCustom: number; formats: StudioFormatSpec[] } {
  const obj = (payload && typeof payload === 'object' ? payload : {}) as { formats?: unknown[] };
  const rawList = Array.isArray(payload) ? payload : Array.isArray(obj.formats) ? obj.formats : null;
  if (!rawList) {
    throw new Error('Backup JSON không hợp lệ: thiếu mảng formats.');
  }

  if (mode === 'replace') {
    ensureFormatsDir();
    for (const f of readdirSync(FORMATS_DIR)) {
      if (f.endsWith('.json') && f !== 'registry.json') {
        try {
          unlinkSync(resolve(FORMATS_DIR, f));
        } catch {
          // ignore
        }
      }
    }
    writeCustomRegistry([]);
  }

  let importedCount = 0;
  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<StudioFormatSpec>;
    if (!rec.name || !rec.matchSignals) continue;
    saveCustomFormat({
      id: rec.id,
      name: rec.name,
      nameEn: rec.nameEn,
      description: rec.description || rec.name,
      descriptionEn: rec.descriptionEn,
      baseEngine: rec.baseEngine || 'threejs-2d3d',
      costLabel: rec.costLabel,
      costLabelEn: rec.costLabelEn,
      sourceUrl: rec.sourceUrl,
      sourcePlatform: rec.sourcePlatform,
      matchSignals: rec.matchSignals,
      viralDna: rec.viralDna,
      defaults: rec.defaults,
    });
    importedCount += 1;
  }

  const allCustom = readCustomRegistry();
  return { importedCount, totalCustom: allCustom.length, formats: allCustom };
}
