import MiniSearch from 'minisearch';
import { matchBearFacePresetFromText } from './bear_face_catalog.js';
import {
  cosineFloat32,
  embedTextLocal,
  readCatalogVectorIndexSync,
  syncCatalogEmbeddings,
} from './local_embeddings.js';
import type { CompiledShadiaoScript } from './local_director.js';
import type {
  AssetMatchCandidate,
  AssetMatchTier,
  CastingDeckManifest,
  CastingDeckSlot,
  SeriesBible,
  ShadiaoBackgroundSpec,
  ShadiaoCharacterSpec,
  ShadiaoGenre,
  VaultAssetCategory,
  VaultAssetItem,
} from './types.js';
import { readVaultCatalog } from './vault_store.js';

/**
 * Bilingual VI <-> EN semantic synonym map so Vietnamese descriptions seamlessly match
 * English CC0 assets (and vice versa) at 0 API tokens and <10ms latency!
 */
const BILINGUAL_SYNONYMS: Array<[RegExp, string]> = [
  [/tóc trắng|toc trang|bạch phát/i, 'white hair silver hair'],
  [/tóc đen|toc den/i, 'black hair dark hair'],
  [/đạo bào|dao bao|trường bào|cổ trang/i, 'cultivator robe hanfu xianxia ancient robe'],
  [/áo xanh|ao xanh|xanh lam/i, 'blue robe cyan'],
  [/áo đen|ao den|hắc bào|giáp đen/i, 'black armor dark robe'],
  [/áo đỏ|ao do|viền đỏ/i, 'red trim crimson'],
  [/áo ngọc|xanh ngọc/i, 'jade green dress'],
  [/loli|tiểu tinh linh|tinh linh|hệ thống/i, 'system fairy chibi girl wings loli'],
  [/trưởng lão|tông chủ|sư phụ|râu bạc|lão tổ/i, 'elder master gold robe white beard'],
  [/sư huynh|phản diện|kiêu ngạo|hung dữ/i, 'arrogant rival villain senior disciple'],
  [/sư muội|tiên nữ|nữ chính/i, 'female cultivator sister jade fairy'],
  [/lôi đài|đấu trường|tỷ thí|bậc thang đá/i, 'stone arena sect stage martial platform stairs'],
  [/đình gỗ|hồ sen|rừng trúc|phòng trà/i, 'wooden pavilion lotus pond bamboo forest garden'],
  [/núi tuyết|vách đá|bồng lai|biển mây/i, 'snow mountain peak cliff clouds'],
  [/ma pháp|huyền huyễn|dị năng|thức tỉnh/i, 'magic citadel arcane hall purple energy'],
  [/thành phố đổ nát|hoang tàn|mạt thế|tang thi/i, 'ruined city apocalypse zombie wasteland street'],
  [/văn phòng|phòng họp|công ty|tổng tài|vest/i, 'modern office suit ceo corporate hall'],
  [/sinh tồn|lính|súng|chiến thuật/i, 'survivor tactical jacket rifle soldier'],
  [/biến dị|quái vật|móng vuốt/i, 'mutant boss zombie claw monster'],
];

function stripDiacritics(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function expandSemanticText(text: string): string {
  const extras: string[] = [];
  for (const [re, syn] of BILINGUAL_SYNONYMS) {
    if (re.test(text)) extras.push(syn);
  }
  return `${text} ${stripDiacritics(text)} ${extras.join(' ')}`.trim();
}

function tokenize(text: string): string[] {
  return stripDiacritics(expandSemanticText(text))
    .split(/[^a-z0-9_]+/)
    .filter((t) => t.length >= 2);
}

function cosineBagSimilarity(aTokens: string[], bTokens: string[]): number {
  if (!aTokens.length || !bTokens.length) return 0;
  const freqA = new Map<string, number>();
  const freqB = new Map<string, number>();
  for (const t of aTokens) freqA.set(t, (freqA.get(t) ?? 0) + 1);
  for (const t of bTokens) freqB.set(t, (freqB.get(t) ?? 0) + 1);

  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (const [k, v] of freqA) {
    normA += v * v;
    const vb = freqB.get(k);
    if (vb) dot += v * vb;
  }
  for (const v of freqB.values()) normB += v * v;
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

const VI_TO_EN_VISUAL_DICT: Array<[RegExp, string]> = [
  [/tóc đen rối|tóc đen bù xù/gi, 'messy black spiky anime hair'],
  [/tóc đen cột cao|tóc đen buộc cao/gi, 'high ponytail black hair'],
  [/tóc trắng|tóc bạc/gi, 'silver-white flowing hair'],
  [/tóc vàng/gi, 'golden blonde hair'],
  [/tóc đỏ/gi, 'crimson red hair'],
  [/râu trắng dài|râu bạc/gi, 'long white beard'],
  [/áo khoác chiến thuật rách|áo khoác chiến thuật/gi, 'weathered torn dark tactical survival jacket with utility straps and pockets'],
  [/áo giáp|giáp vai/gi, 'layered combat shoulder armor'],
  [/đạo bào trắng/gi, 'flowing white Xianxia cultivation hanfu robes'],
  [/đạo bào xanh|áo xanh/gi, 'blue and white Xianxia hanfu robes'],
  [/chiến bào đen đỏ/gi, 'black and crimson martial warrior robes with gold trim'],
  [/bộ vest|com lê|vest/gi, 'sleek modern business suit'],
  [/tang thi vương|vua tang thi|trùm zombie|zombie boss/gi, 'towering stylized cartoon mutant monster boss with dark purple glowing crystal armor and clawed hands'],
  [/tang thi|xác sống|zombie/gi, 'stylized cartoon green-grey sci-fi mutant creature'],
  [/kẻ phản bội|phản bội/gi, 'sly scheming rival in dark jacket with smug expression'],
  [/trưởng lão|lão giả/gi, 'dignified elder martial master'],
  [/thanh niên|thiếu niên/gi, 'young anime male protagonist'],
  [/thiếu nữ|cô gái|tiên nữ/gi, 'young anime female heroine'],
  [/hệ thống|tinh linh|linh thú/gi, 'cute floating glowing holographic chibi sprite'],
  [/ánh mắt sắc lạnh|ánh mắt lạnh lùng/gi, 'sharp determined eyes'],
  [/hầm trú ẩn|boong-ke|bunker/gi, 'reinforced steel underground survival bunker interior with glowing control monitors, supply crates, and warm ceiling lamps'],
  [/cao tốc hoang tàn|đường cao tốc/gi, 'overgrown post-apocalyptic broken concrete highway with abandoned rusted cars and dramatic sunset clouds'],
  [/lôi đài|đấu trường/gi, 'ancient carved stone martial arts sect arena surrounded by floating jade mountains and mist'],
  [/đình trà|rừng trúc/gi, 'traditional Chinese wooden tea pavilion surrounded by misty green bamboo forest'],
  [/văn phòng|công ty/gi, 'sleek modern city office with floor-to-ceiling glass windows'],
  [/thành phố đổ nát|tàn tích/gi, 'ruined overgrown post-apocalyptic city street at dusk'],
  [/bụi bặm|rách rưới/gi, 'dusty weathered worn'],
  [/súng trường|súng máy|gatling/gi, 'stylized sci-fi heavy blaster rifle'],
  [/kiếm|linh kiếm/gi, 'glowing spirit sword'],
];

/**
 * Produces a 100% pure English visual description (zero mixed Vietnamese, zero policy trigger words)
 * for Gemini Web / Gemini Image API prompts. Prefers `visualEn` emitted by DSL when present.
 */
export function toCleanEnglishVisualDesc(
  visualEn: string | undefined,
  rawDesc: string | undefined,
  fallbackEn: string,
): string {
  const sanitizeSafety = (s: string) =>
    s
      .replace(/\b(blood|bloody|gore|gory|corpse|rotting|decomposed|flesh|kill|murder|loli|nude|naked|zombie corpse)\b/gi, 'stylized mutant')
      .replace(/\s+/g, ' ')
      .trim();

  if (visualEn && visualEn.trim().length >= 8 && !/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(visualEn)) {
    return sanitizeSafety(visualEn);
  }

  const src = (rawDesc || '').trim();
  if (!src) return fallbackEn;

  // If already pure English, sanitize and use directly
  if (!/[àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ]/i.test(src)) {
    return sanitizeSafety(src);
  }

  const matched: string[] = [];
  for (const [re, en] of VI_TO_EN_VISUAL_DICT) {
    if (re.test(src) && !matched.includes(en)) {
      matched.push(en);
    }
  }
  return sanitizeSafety(matched.length > 0 ? matched.join(', ') : fallbackEn);
}

function resolveCharacterGenreActionAndBack(ch: ShadiaoCharacterSpec): {
  genreStyle: string;
  actionHint: string;
  backHint: string;
  defaultVisualEn: string;
} {
  const isBossMonster =
    ch.genre === 'zombie' &&
    /\b(boss|zombie|tang_thi|tang thi|quai_vat|quái vật|mutant|monster|xac_song|xác sống)\b/i.test(
      `${ch.id} ${ch.name} ${ch.description} ${ch.visualEn ?? ''}`,
    );

  if (ch.genre === 'zombie') {
    if (isBossMonster) {
      return {
        genreStyle:
          'High-detail stylized 2D anime/manhua Q-version Chibi monster illustration (2.3-head proportion), dramatic cartoon dark-purple bio-crystal armor plates and glowing eyes, crisp dark ink outlines, refined cel-shading (stylized non-gory game art)',
        actionHint: 'fierce roaring lunge combat pose swiping glowing purple energy claws forward',
        backHint: 'back of crystalline spikes, tattered cloak, and muscular shoulders',
        defaultVisualEn: 'stylized cartoon mutant overlord with dark crystal shoulder spikes and glowing violet eyes',
      };
    }
    return {
      genreStyle:
        'High-detail post-apocalyptic survival 2D anime/manhua Q-version Chibi illustration (2.3-head proportion), weathered tactical survival jacket, utility belt and combat boots, crisp dark ink outlines, refined cel-shading',
      actionHint:
        ch.role === 'system'
          ? 'floating excitedly with glowing holographic blue wings and data sparkles'
          : ch.role === 'antagonist'
            ? 'arrogantly pointing forward or gripping a heavy crowbar in a tense survival stance'
            : 'confident braced combat stance aiming a stylized futuristic tactical blaster rifle forward',
      backHint: 'back of hair, weathered tactical jacket, backpack straps, and combat boots',
      defaultVisualEn: `young ${ch.gender} survivalist in weathered dark tactical jacket, utility straps, and combat boots`,
    };
  }

  if (ch.genre === 'modern') {
    return {
      genreStyle:
        'High-detail East-Asian modern urban 2D manhua Q-version Chibi illustration (2.3-head proportion), stylish layered streetwear or business outfit, crisp ink outlines, refined cel-shading',
      actionHint:
        ch.role === 'system'
          ? 'floating cheerfully with glowing neon hologram sparkles'
          : ch.role === 'antagonist'
            ? 'arrogantly pointing forward with an exaggerated smug grin'
            : 'dynamic expressive comedy-action stance pointing dramatically or clenching fist',
      backHint: 'back of hair, modern jacket/shirt, and casual trousers',
      defaultVisualEn: `stylish ${ch.age} ${ch.gender} modern urban anime character in layered casual jacket`,
    };
  }

  if (ch.genre === 'xuanhuan') {
    return {
      genreStyle:
        'High-detail East-Asian Xuanhuan fantasy 2D Manhua Q-version Chibi illustration (2.3-head proportion), ornate glowing arcane armor and cape, crisp dark ink outlines, multi-strand glossy hair, refined cel-shading',
      actionHint:
        ch.role === 'system'
          ? 'floating with tiny glowing rune wings and sparkling aura'
          : ch.role === 'antagonist'
            ? 'menacingly raising a dark arcane battle weapon with fierce expression'
            : 'heroic fantasy battle pose channeling a glowing arcane energy blade or spell orb',
      backHint: 'back of hair, fantasy cape, and layered battle armor',
      defaultVisualEn: `${ch.age} ${ch.gender} fantasy warrior in ornate glowing arcane battle armor and cloak`,
    };
  }

  return {
    genreStyle:
      'High-detail Chinese Xianxia 2D Manhua/Donghua Q-version Chibi illustration (2.3-head proportion), ornate flowing hanfu cultivation robes with layered fabric folds, jade sash and metallic embroidery, multi-strand glossy anime hair with wispy bangs, crisp dark ink outlines, refined cel-shading',
    actionHint:
      ch.role === 'system'
        ? 'floating excitedly with tiny fairy wings spread and glowing sparkle'
        : ch.role === 'antagonist'
          ? 'arrogantly pointing forward or raising a dark blade in a threatening martial pose'
          : 'confident martial cultivator combat pose holding a glowing spirit sword or casting a spell',
    backHint: 'back of hair and flowing cultivation hanfu robes',
    defaultVisualEn: `${ch.age} ${ch.gender} Xianxia cultivator in ornate layered hanfu robes with jade sash`,
  };
}

export function buildCharacterImagePrompt(ch: ShadiaoCharacterSpec): string {
  const { genreStyle, actionHint, backHint, defaultVisualEn } = resolveCharacterGenreActionAndBack(ch);
  const visualEn = toCleanEnglishVisualDesc(ch.visualEn, ch.description, defaultVisualEn);

  return [
    `Wide 16:9 2D game character turnaround sprite sheet showing EXACTLY 3 separate full-body poses of the SAME single cartoon character arranged cleanly side-by-side in 1 horizontal row with generous empty spacing between them (no overlap, no grid borders, no boxes, no text):`,
    `(Left) Front-facing standing idle pose looking slightly right;`,
    `(Center) Expressive action pose (${actionHint});`,
    `(Right) Full 180-degree back-view standing pose showing the ${backHint}.`,
    `${genreStyle}.`,
    `Character appearance (${ch.gender}, ${ch.age}): ${visualEn}.`,
    `Consistent outfit, hair, and proportions across all 3 poses. PURE FLAT SOLID CHROMA GREEN (#00FF00) background with ZERO shadows on the background, ZERO floor line, ZERO text, ZERO labels, ZERO watermark.`,
  ].join(' ');
}

export function buildSinglePoseCharacterPrompt(
  ch: ShadiaoCharacterSpec,
  pose: 'front' | 'action' | 'back',
): string {
  const { genreStyle, actionHint, backHint, defaultVisualEn } = resolveCharacterGenreActionAndBack(ch);
  const visualEn = toCleanEnglishVisualDesc(ch.visualEn, ch.description, defaultVisualEn);
  const poseClause =
    pose === 'front'
      ? 'Single centered full-body front-facing standing idle pose looking slightly right, feet fully visible.'
      : pose === 'action'
        ? `Single centered full-body dynamic action pose (${actionHint}), feet fully visible, matching the exact same character outfit and hair.`
        : `Single centered full-body 180-degree back-view standing pose showing the ${backHint}, feet fully visible, matching the exact same character outfit and hair.`;

  return [
    `Clean 2D anime/manhua character game sprite illustration (no real people, stylized cartoon art):`,
    poseClause,
    `${genreStyle}.`,
    `Character appearance (${ch.gender}, ${ch.age}): ${visualEn}.`,
    `PURE FLAT SOLID CHROMA GREEN (#00FF00) background with ZERO shadows on the background, ZERO floor line, ZERO text, ZERO labels, ZERO watermark.`,
  ].join(' ');
}

export function buildBackgroundImagePrompt(bg: ShadiaoBackgroundSpec): string {
  const genreStyle =
    bg.genre === 'xianxia'
      ? 'Masterpiece 2D Chinese Xianxia Donghua / Guofeng painted background illustration (16:9 widescreen), delicate architectural ink linework with rich watercolor-cel shading, soft misty jade mountains, tranquil atmospheric depth, professional anime studio quality'
      : bg.genre === 'xuanhuan'
        ? 'Masterpiece 2D East-Asian Xuanhuan fantasy painted background illustration (16:9 widescreen), ancient arcane monoliths, glowing floating runes, epic atmospheric depth, anime studio quality'
        : bg.genre === 'zombie'
          ? 'Masterpiece 2D post-apocalyptic ruined city anime background illustration (16:9 widescreen), overgrown broken concrete architecture, moody cinematic lighting, crisp architectural detail'
          : 'Masterpiece 2D modern East-Asian anime interior/city background illustration (16:9 widescreen), crisp architectural perspective, warm cinematic lighting';
  const defaultBgEn =
    bg.genre === 'zombie'
      ? 'post-apocalyptic ruined concrete street and shelter entrance with moody dramatic sky'
      : bg.genre === 'modern'
        ? 'sleek modern urban office or city street'
        : bg.genre === 'xuanhuan'
          ? 'ancient fantasy stone arena with glowing arcane runes'
          : 'ancient Chinese stone sect arena surrounded by misty mountain peaks';
  const locEn = toCleanEnglishVisualDesc(bg.visualEn, bg.description, defaultBgEn);
  return [
    `${genreStyle}.`,
    `Location: ${locEn}. Time of day: ${bg.timeOfDay ?? 'day'}.`,
    `Eye-level theatrical stage composition with a clean, spacious, well-lit foreground floor occupying the bottom 30% of the frame so 2D animated characters can stand naturally on it.`,
    `ZERO people, ZERO characters, ZERO silhouettes, ZERO text, ZERO watermark.`,
  ].join(' ');
}

export function buildForegroundOverlayPrompt(bg: ShadiaoBackgroundSpec): string {
  const motif =
    bg.genre === 'xianxia'
      ? /pavilion|dinh|truc|bamboo|ho|pond/i.test(`${bg.id} ${bg.description}`)
        ? 'dark mahogany ancient Chinese wooden pavilion pillars on the far left and far right edges with soft translucent cream silk curtains gracefully draped and tied along the pillars, plus a few delicate green bamboo leaves peeking from the top corners'
        : 'ancient carved stone temple pillar edges on the far left and far right borders with subtle mist and overhanging pine/bamboo branches in the top corners'
      : bg.genre === 'zombie'
        ? 'rusted broken concrete rebar pillars and hanging wires framing the far left and far right edges'
        : 'clean architectural doorway columns and soft curtains framing the far left and far right edges';
  return [
    `Wide 16:9 2D anime/manhua foreground framing overlay asset.`,
    `Draw ONLY ${motif}, leaving the ENTIRE middle 68% of the frame COMPLETELY EMPTY.`,
    `Fill the entire empty middle area with PURE FLAT SOLID CHROMA GREEN (#00FF00) for clean alpha cutout.`,
    `Crisp 2D Guofeng donghua ink linework and soft shading matching a Chinese Xianxia animation.`,
    `ZERO characters, ZERO people, ZERO text, ZERO watermark.`,
  ].join(' ');
}

export function buildMidPropPrompt(propLabel: string, genre: ShadiaoGenre): string {
  return [
    `Single isolated 2D Chinese ${genre} donghua/manhua stage prop illustration: ${propLabel}.`,
    `Clean eye-level 3/4 view, crisp dark ink outlines, refined cel-shading matching high-end 2D Chinese animation.`,
    `Centered on a PURE FLAT SOLID CHROMA GREEN (#00FF00) background with ZERO ground shadow, ZERO characters, ZERO text, ZERO watermark.`,
  ].join(' ');
}

export interface HybridResolveOptions {
  episodeId: string;
  seriesBible?: SeriesBible | null;
  reuseThreshold?: number; // default 0.78
  remixThreshold?: number; // default 0.52
  /** Optional pre-computed query vectors from local ONNX multilingual embeddings. */
  queryVectors?: Map<string, Float32Array>;
}

/**
 * 0-Token Hybrid Asset Resolver:
 * Tier 1: Series Bible hard lock (score 1.00)
 * Tier 2: Exact dictionary match for VFX/Face/SFX (score 1.00)
 * Tier 3: Hard Facets (category + genre + gender) + MiniSearch BM25 + Local ONNX Multilingual Vector Cosine + Cast Uniqueness
 * Tier 4: 3-Zone Confidence Threshold -> REUSE_EXACT (>=0.78) | SUGGEST_REMIX (0.52..0.78) | NEEDS_GENERATE (<0.52)
 * STRICT ART-FIRST RULE: procedural:// placeholders are capped at 0.35 (always NEEDS_GENERATE) unless manually picked!
 */
function hasVisualTraitConflict(queryDesc: string, asset: VaultAssetItem): string | null {
  const q = stripDiacritics(queryDesc);
  const a = stripDiacritics(`${asset.name} ${asset.description} ${asset.tags.join(' ')}`);

  // Hair color mismatch check (e.g. black hair vs white/silver hair)
  const qWhite = /\b(toc trang|bach phat|white hair|silver hair)\b/.test(q);
  const qBlack = /\b(toc den|hac phat|black hair|dark hair)\b/.test(q);
  const aWhite = /\b(toc trang|bach phat|white hair|silver hair)\b/.test(a);
  const aBlack = /\b(toc den|hac phat|black hair|dark hair)\b/.test(a);
  if (qBlack && aWhite && !aBlack) return 'Màu tóc đen khác với nhân vật tóc trắng trong Kho';
  if (qWhite && aBlack && !aWhite) return 'Màu tóc trắng khác với nhân vật tóc đen trong Kho';

  // Background domain/location mismatch check (e.g. ancient domain/bamboo pavilion vs stone arena)
  if (/\b(co gioi|vuc tham|tinh khong|dia nguc|cung dien|rung truc|ho sen|dinh go)\b/.test(q) && /\b(loi dai|arena|martial platform)\b/.test(a) && !/\b(loi dai|san ty vo|san da)\b/.test(q)) {
    return 'Bối cảnh khác biệt rõ rệt so với Lôi đài đá trong Kho';
  }
  return null;
}

export function resolveEpisodeAssets(
  script: CompiledShadiaoScript,
  opts: HybridResolveOptions,
): CastingDeckManifest {
  const catalog = readVaultCatalog();
  const vectorIndex = readCatalogVectorIndexSync();
  const reuseTh = opts.reuseThreshold ?? 0.86;
  const remixTh = opts.remixThreshold ?? 0.56;

  const mini = new MiniSearch<VaultAssetItem & { expandedText: string }>({
    fields: ['name', 'description', 'tags', 'expandedText'],
    storeFields: ['id', 'name', 'category', 'genres', 'gender', 'source', 'filePath', 'previewPath'],
    extractField: (doc, fieldName) => {
      if (fieldName === 'tags') return doc.tags.join(' ');
      return String((doc as unknown as Record<string, unknown>)[fieldName] ?? '');
    },
    searchOptions: { prefix: true, fuzzy: 0.2, boost: { tags: 2.2, name: 1.8 } },
  });

  const indexedDocs = catalog.items.map((item) => ({
    ...item,
    expandedText: expandSemanticText(`${item.name} ${item.description} ${item.tags.join(' ')}`),
  }));
  mini.addAll(indexedDocs);
  const byId = new Map(indexedDocs.map((d) => [d.id, d]));

  const slots: CastingDeckSlot[] = [];
  const usedCharacterAssetIds = new Set<string>();

  function searchPool(
    pool: typeof indexedDocs,
    queryKey: string,
    queryText: string,
    preferNonProcedural: boolean,
  ): Array<{ item: (typeof indexedDocs)[number]; score: number; reason: string }> {
    const qExpanded = expandSemanticText(queryText);
    const qTokens = tokenize(qExpanded);
    const qOnnxVec = opts.queryVectors?.get(queryKey) ?? null;
    const bm25Raw = mini.search(qExpanded);
    const bm25Max = bm25Raw[0]?.score || 1;
    const bm25Map = new Map(bm25Raw.map((r) => [String(r.id), r.score / bm25Max]));

    const ranked = pool.map((doc) => {
      const bm25Norm = bm25Map.get(doc.id) ?? 0;
      const docOnnxVec = vectorIndex?.vectors.get(doc.id) ?? null;
      const semanticCos =
        qOnnxVec && docOnnxVec
          ? Math.max(0, cosineFloat32(qOnnxVec, docOnnxVec))
          : cosineBagSimilarity(qTokens, tokenize(doc.expandedText));
      const isRealArtwork = doc.source !== 'procedural' && !doc.filePath.includes('://');
      const realImgBoost = preferNonProcedural && isRealArtwork ? 0.1 : 0;
      let combined = Math.min(0.99, bm25Norm * 0.42 + semanticCos * 0.58 + realImgBoost);

      // ART-FIRST GUARD: Never let procedural:// masquerade as a real high-score illustration!
      if (!isRealArtwork) {
        combined = Math.min(0.35, combined);
      }

      const reason =
        doc.source === 'ai_generated' || doc.source === 'user_upload'
          ? qOnnxVec && docOnnxVec
            ? 'Kho Đã Lưu (Ảnh thật · ONNX)'
            : 'Kho Đã Lưu (Ảnh thật)'
          : doc.source === 'cc0_builtin'
            ? 'Kho CC0 Chuẩn'
            : 'Placeholder Procedural (Cần sinh ảnh AI thật)';
      return { item: doc, score: Number(combined.toFixed(3)), reason };
    });

    ranked.sort((a, b) => b.score - a.score);
    return ranked;
  }

  // 1) Resolve Characters
  for (const [charId, ch] of Object.entries(script.shadiao.characters)) {
    const seriesEntry = opts.seriesBible?.castRegistry?.[charId];
    const lockedAsset = seriesEntry?.vaultAssetId ? byId.get(seriesEntry.vaultAssetId) : undefined;

    if (seriesEntry && lockedAsset) {
      usedCharacterAssetIds.add(lockedAsset.id);
      slots.push({
        slotKey: `char:${charId}`,
        slotType: 'character',
        id: charId,
        label: ch.name,
        genre: ch.genre,
        description: ch.description,
        tier: 'SERIES_LOCKED',
        confidence: 1.0,
        selectedAssetId: lockedAsset.id,
        selectedFilePath: lockedAsset.filePath,
        selectedSource: lockedAsset.source,
        suggestedPrompt: buildCharacterImagePrompt(ch),
        alternatives: [],
        faceStyle: seriesEntry.faceStyle ?? ch.faceStyle ?? script.shadiao.faceStyle,
        voiceId: seriesEntry.voiceId ?? script.voice_defaults[charId],
        voiceRole: ch.voiceRole,
        lockedBySeries: true,
      });
      continue;
    }

    // Hard Facet Filter: category === 'character' && matching genre && matching gender (unless neutral)
    const hardPool = indexedDocs.filter(
      (d) =>
        d.category === 'character' &&
        d.genres.includes(ch.genre) &&
        (ch.gender === 'neutral' || !d.gender || d.gender === ch.gender) &&
        !usedCharacterAssetIds.has(d.id),
    );
    const ranked = searchPool(
      hardPool,
      `char:${charId}`,
      `${ch.name} ${ch.description} ${ch.genre} ${ch.age} ${ch.role ?? ''}`,
      true,
    );
    const top = ranked[0];

    // If script already had an explicit manual vaultAssetId selected (and it's a REAL non-procedural image), respect it!
    const explicitAsset = ch.vaultAssetId ? byId.get(ch.vaultAssetId) : undefined;
    const explicitIsReal = Boolean(explicitAsset && explicitAsset.source !== 'procedural' && !explicitAsset.filePath.includes('://'));

    const aiDec = ch.aiDecision;
    const aiPickedAsset =
      aiDec?.decision === 'reuse' && aiDec.assetId ? byId.get(aiDec.assetId) : undefined;
    const aiPickedIsReal = Boolean(
      aiPickedAsset && aiPickedAsset.source !== 'procedural' && !aiPickedAsset.filePath.includes('://'),
    );

    let chosen = explicitIsReal ? explicitAsset : aiPickedIsReal ? aiPickedAsset : top?.item;
    let score = explicitIsReal ? 0.99 : aiPickedIsReal ? 0.92 : (top?.score ?? 0);

    // STRICT ART-FIRST RULE: procedural:// placeholders NEVER pass as REUSE or REMIX automatically!
    if (chosen && (chosen.source === 'procedural' || chosen.filePath.includes('://'))) {
      score = Math.min(0.35, score);
    }

    let tier: AssetMatchTier =
      score >= reuseTh ? 'REUSE_EXACT' : score >= remixTh ? 'SUGGEST_REMIX' : 'NEEDS_GENERATE';
    let finalAiDecision = aiDec;

    if (!explicitIsReal) {
      if (aiDec?.decision === 'create_new') {
        tier = 'NEEDS_GENERATE';
        chosen = undefined;
        score = 0;
      } else if (chosen) {
        const conflict = hasVisualTraitConflict(`${ch.name} ${ch.description}`, chosen);
        if (conflict) {
          tier = 'NEEDS_GENERATE';
          finalAiDecision = {
            decision: 'create_new',
            reason: conflict,
            decidedBy: 'semantic_guard',
          };
          chosen = undefined;
          score = 0;
        } else if (!finalAiDecision) {
          finalAiDecision =
            tier === 'REUSE_EXACT'
              ? {
                  decision: 'reuse',
                  assetId: chosen.id,
                  reason: `Khớp mô tả nhân vật trong Kho (${Math.round(score * 100)}%)`,
                  decidedBy: 'semantic_guard',
                }
              : {
                  decision: 'create_new',
                  reason: `Chưa có nhân vật khớp sát trong Kho (chỉ đạt ${Math.round(score * 100)}%) — đề xuất vẽ mới`,
                  decidedBy: 'semantic_guard',
                };
        }
      } else if (!finalAiDecision) {
        finalAiDecision = {
          decision: 'create_new',
          reason: 'Chưa có nhân vật phù hợp trong Kho — cần vẽ mới',
          decidedBy: 'semantic_guard',
        };
      }
    }

    if (chosen && tier !== 'NEEDS_GENERATE') {
      usedCharacterAssetIds.add(chosen.id);
    }

    const alternatives: AssetMatchCandidate[] = ranked.slice(0, 5).map((r) => ({
      assetId: r.item.id,
      name: r.item.name,
      score: r.score,
      reason: r.reason,
      previewPath: r.item.previewPath,
      source: r.item.source,
    }));

    slots.push({
      slotKey: `char:${charId}`,
      slotType: 'character',
      id: charId,
      label: ch.name,
      genre: ch.genre,
      description: ch.description,
      tier,
      confidence: Number(score.toFixed(2)),
      selectedAssetId: chosen?.id,
      selectedFilePath: chosen?.filePath,
      selectedSource: chosen?.source,
      suggestedPrompt: buildCharacterImagePrompt(ch),
      alternatives,
      faceStyle: ch.faceStyle ?? script.shadiao.faceStyle,
      voiceId: script.voice_defaults[charId],
      voiceRole: ch.voiceRole,
      lockedBySeries: false,
      aiDecision: finalAiDecision,
    });
  }

  // 2) Resolve Backgrounds
  for (const [bgId, bg] of Object.entries(script.shadiao.backgrounds)) {
    const hardPool = indexedDocs.filter((d) => d.category === 'background' && d.genres.includes(bg.genre));
    const ranked = searchPool(
      hardPool,
      `bg:${bgId}`,
      `${bg.name} ${bg.description} ${bg.genre} ${bg.timeOfDay ?? ''}`,
      true,
    );
    const explicitAsset = bg.vaultAssetId ? byId.get(bg.vaultAssetId) : undefined;
    const explicitIsReal = Boolean(explicitAsset && explicitAsset.source !== 'procedural' && !explicitAsset.filePath.includes('://'));

    const aiDec = bg.aiDecision;
    const aiPickedAsset =
      aiDec?.decision === 'reuse' && aiDec.assetId ? byId.get(aiDec.assetId) : undefined;
    const aiPickedIsReal = Boolean(
      aiPickedAsset && aiPickedAsset.source !== 'procedural' && !aiPickedAsset.filePath.includes('://'),
    );

    let chosen = explicitIsReal ? explicitAsset : aiPickedIsReal ? aiPickedAsset : ranked[0]?.item;
    let score = explicitIsReal ? 0.99 : aiPickedIsReal ? 0.92 : (ranked[0]?.score ?? 0);
    if (chosen && (chosen.source === 'procedural' || chosen.filePath.includes('://'))) {
      score = Math.min(0.35, score);
    }
    let tier: AssetMatchTier =
      score >= reuseTh ? 'REUSE_EXACT' : score >= remixTh ? 'SUGGEST_REMIX' : 'NEEDS_GENERATE';
    let finalAiDecision = aiDec;

    if (!explicitIsReal) {
      if (aiDec?.decision === 'create_new') {
        tier = 'NEEDS_GENERATE';
        chosen = undefined;
        score = 0;
      } else if (chosen) {
        const conflict = hasVisualTraitConflict(`${bg.name} ${bg.description}`, chosen);
        if (conflict) {
          tier = 'NEEDS_GENERATE';
          finalAiDecision = {
            decision: 'create_new',
            reason: conflict,
            decidedBy: 'semantic_guard',
          };
          chosen = undefined;
          score = 0;
        } else if (!finalAiDecision) {
          finalAiDecision =
            tier === 'REUSE_EXACT'
              ? {
                  decision: 'reuse',
                  assetId: chosen.id,
                  reason: `Khớp bối cảnh trong Kho (${Math.round(score * 100)}%)`,
                  decidedBy: 'semantic_guard',
                }
              : {
                  decision: 'create_new',
                  reason: `Chưa có bối cảnh khớp sát (${Math.round(score * 100)}%) — đề xuất vẽ mới`,
                  decidedBy: 'semantic_guard',
                };
        }
      } else if (!finalAiDecision) {
        finalAiDecision = {
          decision: 'create_new',
          reason: 'Chưa có bối cảnh phù hợp trong Kho — cần vẽ mới',
          decidedBy: 'semantic_guard',
        };
      }
    }

    slots.push({
      slotKey: `bg:${bgId}`,
      slotType: 'background',
      id: bgId,
      label: bg.name,
      genre: bg.genre,
      description: bg.description,
      tier,
      confidence: Number(score.toFixed(2)),
      selectedAssetId: chosen?.id,
      selectedFilePath: chosen?.filePath,
      selectedSource: chosen?.source,
      suggestedPrompt: buildBackgroundImagePrompt(bg),
      alternatives: ranked.slice(0, 5).map((r) => ({
        assetId: r.item.id,
        name: r.item.name,
        score: r.score,
        reason: r.reason,
        previewPath: r.item.previewPath,
        source: r.item.source,
      })),
      aiDecision: finalAiDecision,
    });
  }

  // 3) Resolve Unique VFX Codes (Tier 2 Exact Dictionary Match)
  const uniqueVfx = new Set<string>();
  for (const s of script.scenes) {
    for (const v of s.shadiaoShot?.vfx ?? []) uniqueVfx.add(v);
  }
  for (const vfxCode of uniqueVfx) {
    const doc = byId.get(`vfx_${vfxCode}`);
    slots.push({
      slotKey: `vfx:${vfxCode}`,
      slotType: 'vfx',
      id: vfxCode,
      label: doc?.name ?? `VFX: ${vfxCode}`,
      genre: script.shadiao.genre,
      description: doc?.description ?? `Hiệu ứng chiến đấu ${vfxCode} (three.quarks / Effekseer / GLSL)`,
      tier: 'EXACT_DICT',
      confidence: 1.0,
      selectedAssetId: doc?.id ?? `vfx_${vfxCode}`,
      selectedFilePath: doc?.filePath ?? `vfx://${vfxCode}`,
      selectedSource: 'cc0_builtin',
      suggestedPrompt: '',
      alternatives: [],
    });
  }

  const reusedCount = slots.filter((s) => s.tier === 'SERIES_LOCKED' || s.tier === 'EXACT_DICT' || s.tier === 'REUSE_EXACT').length;
  const remixCount = slots.filter((s) => s.tier === 'SUGGEST_REMIX').length;
  const needsGenerateCount = slots.filter((s) => s.tier === 'NEEDS_GENERATE').length;

  return {
    episodeId: opts.episodeId,
    genre: script.shadiao.genre,
    aspectRatio: script.shadiao.aspectRatio,
    faceStyle: script.shadiao.faceStyle,
    generatedAt: new Date().toISOString(),
    summary: {
      totalSlots: slots.length,
      reusedCount,
      remixCount,
      needsGenerateCount,
    },
    slots,
  };
}

/**
 * Async wrapper that first syncs ONNX multilingual embeddings (`catalog_vectors.bin`)
 * and embeds all episode queries offline (0 API tokens!) before running Hybrid Resolution.
 */
export async function resolveEpisodeAssetsAsync(
  script: CompiledShadiaoScript,
  opts: HybridResolveOptions,
): Promise<CastingDeckManifest> {
  const catalog = readVaultCatalog();
  await syncCatalogEmbeddings(catalog.items);
  const queryVectors = new Map<string, Float32Array>();
  for (const [charId, ch] of Object.entries(script.shadiao.characters)) {
    const vec = await embedTextLocal(`${ch.genre} ${ch.gender} ${ch.age} ${ch.name} ${ch.description}`);
    if (vec) queryVectors.set(`char:${charId}`, vec);
  }
  for (const [bgId, bg] of Object.entries(script.shadiao.backgrounds)) {
    const vec = await embedTextLocal(`${bg.genre} ${bg.name} ${bg.description} ${bg.timeOfDay ?? ''}`);
    if (vec) queryVectors.set(`bg:${bgId}`, vec);
  }
  return resolveEpisodeAssets(script, { ...opts, queryVectors });
}

/**
 * Applies resolved/user-approved Casting Deck selections directly back onto script.json in memory,
 * propagating ALL v2 Art-First rigMeta fields (multi-pose sprites, bangsMask, faceBox, skinColor, foreground/mid props).
 */
export function applyCastingDeckToScript(
  script: CompiledShadiaoScript,
  manifest: CastingDeckManifest,
): CompiledShadiaoScript {
  const catalog = readVaultCatalog();
  const byId = new Map(catalog.items.map((i) => [i.id, i]));

  for (const slot of manifest.slots) {
    const asset = slot.selectedAssetId ? byId.get(slot.selectedAssetId) : undefined;
    if (slot.slotType === 'character' && script.shadiao.characters[slot.id]) {
      const ch = script.shadiao.characters[slot.id];
      if (slot.aiDecision) ch.aiDecision = slot.aiDecision;
      if (slot.selectedAssetId) ch.vaultAssetId = slot.selectedAssetId;
      else delete ch.vaultAssetId;
      if (slot.selectedFilePath && !slot.selectedFilePath.includes('://')) {
        ch.imagePath = slot.selectedFilePath;
      } else if (asset && !asset.filePath.includes('://')) {
        ch.imagePath = asset.filePath;
      } else {
        delete ch.imagePath;
      }
      if (asset?.rigMeta) {
        if (asset.rigMeta.headFilePath) ch.headImagePath = asset.rigMeta.headFilePath;
        if (asset.rigMeta.bodyFilePath) ch.bodyImagePath = asset.rigMeta.bodyFilePath;
        if (asset.rigMeta.neckPivotY) ch.neckPivotY = asset.rigMeta.neckPivotY;
        if (asset.rigMeta.actionFilePath) ch.actionImagePath = asset.rigMeta.actionFilePath;
        if (asset.rigMeta.backFilePath) ch.backImagePath = asset.rigMeta.backFilePath;
        if (asset.rigMeta.bangsMaskPath) ch.bangsMaskPath = asset.rigMeta.bangsMaskPath;
        if (asset.rigMeta.actionBangsMaskPath) ch.actionBangsMaskPath = asset.rigMeta.actionBangsMaskPath;
        if (asset.rigMeta.faceBox) ch.faceBox = asset.rigMeta.faceBox;
        if (asset.rigMeta.mouthAnchor) ch.mouthAnchor = asset.rigMeta.mouthAnchor;
        if (asset.rigMeta.actionFaceBox) ch.actionFaceBox = asset.rigMeta.actionFaceBox;
        if (asset.rigMeta.actionMouthAnchor) ch.actionMouthAnchor = asset.rigMeta.actionMouthAnchor;
        if (asset.rigMeta.skinColor) ch.skinColor = asset.rigMeta.skinColor;
        if (typeof asset.rigMeta.hasBeard === 'boolean') ch.hasBeard = asset.rigMeta.hasBeard;
        if (asset.rigMeta.heightScale) ch.heightScale = asset.rigMeta.heightScale;
      }
      if (asset?.palette && !ch.palette) {
        ch.palette = {
          primary: asset.palette.primary,
          secondary: asset.palette.secondary,
          accent: asset.palette.accent,
          hair: asset.palette.hair ?? '#1e293b',
        };
      }
      if (slot.faceStyle) ch.faceStyle = slot.faceStyle;
      if (slot.voiceId) script.voice_defaults[slot.id] = slot.voiceId;
    } else if (slot.slotType === 'background' && script.shadiao.backgrounds[slot.id]) {
      const bg = script.shadiao.backgrounds[slot.id];
      if (slot.aiDecision) bg.aiDecision = slot.aiDecision;
      if (slot.selectedAssetId) bg.vaultAssetId = slot.selectedAssetId;
      else delete bg.vaultAssetId;
      if (slot.selectedFilePath && !slot.selectedFilePath.includes('://')) {
        bg.imagePath = slot.selectedFilePath;
      } else if (asset && !asset.filePath.includes('://')) {
        bg.imagePath = asset.filePath;
      } else {
        delete bg.imagePath;
      }
      if (asset?.rigMeta?.foregroundFilePath) bg.foregroundImagePath = asset.rigMeta.foregroundFilePath;
      if (asset?.rigMeta?.midPropFilePath) bg.midPropImagePath = asset.rigMeta.midPropFilePath;
      if (asset?.palette?.skyTop) {
        bg.palette = {
          skyTop: asset.palette.skyTop,
          skyBottom: asset.palette.skyBottom ?? '#cbd5e1',
          ground: asset.palette.ground ?? '#64748b',
          accent: asset.palette.accent,
        };
      }
    }
  }
  return enrichScenesWithVaultAssets(script);
}

/**
 * 0-Token Hybrid Semantic Search across ALL indexed Vault assets (1,100+ items:
 * characters, backgrounds, props/emotes, Effekseer/Kenney VFX, 36 Bear Faces, and SFX).
 * Combines MiniSearch BM25 + Local ONNX 384-dim Cosine Similarity (with bilingual VI/EN expansion).
 */
export async function searchVaultSemantic(
  query: string,
  opts: {
    category?: VaultAssetCategory;
    genre?: ShadiaoGenre;
    limit?: number;
    useOnnx?: boolean;
  } = {},
): Promise<Array<{ item: VaultAssetItem; score: number }>> {
  const catalog = readVaultCatalog();
  const pool = catalog.items.filter((it) => {
    if (opts.category && it.category !== opts.category) return false;
    if (opts.genre && !it.genres.includes(opts.genre)) return false;
    return true;
  });
  const limit = Math.max(1, Math.min(200, opts.limit ?? 40));
  const cleanQ = query.trim();
  if (!cleanQ) {
    return pool.slice(0, limit).map((item) => ({ item, score: 1 }));
  }

  const mini = new MiniSearch<VaultAssetItem & { expandedText: string }>({
    fields: ['name', 'description', 'tags', 'expandedText'],
    storeFields: ['id'],
    extractField: (doc, fieldName) => {
      if (fieldName === 'tags') return doc.tags.join(' ');
      return String((doc as unknown as Record<string, unknown>)[fieldName] ?? '');
    },
    searchOptions: { prefix: true, fuzzy: 0.2, boost: { tags: 2.2, name: 1.8 } },
  });
  const docs = pool.map((it) => ({
    ...it,
    expandedText: expandSemanticText(`${it.name} ${it.description} ${it.tags.join(' ')}`),
  }));
  mini.addAll(docs);

  const qExpanded = expandSemanticText(cleanQ);
  const qTokens = tokenize(qExpanded);
  const bm25Raw = mini.search(qExpanded);
  const bm25Max = bm25Raw[0]?.score || 1;
  const bm25Map = new Map(bm25Raw.map((r) => [String(r.id), r.score / bm25Max]));

  const vecIdx = readCatalogVectorIndexSync();
  const qOnnx = opts.useOnnx !== false && vecIdx ? await embedTextLocal(cleanQ) : null;

  const scored = docs.map((doc) => {
    const bm25 = bm25Map.get(doc.id) ?? 0;
    const dVec = vecIdx?.vectors.get(doc.id) ?? null;
    const cos =
      qOnnx && dVec
        ? Math.max(0, cosineFloat32(qOnnx, dVec))
        : cosineBagSimilarity(qTokens, tokenize(doc.expandedText));
    const score = Number(Math.min(0.99, bm25 * 0.45 + cos * 0.55).toFixed(3));
    return { item: doc as VaultAssetItem, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.filter((s) => s.score > 0.08).slice(0, limit);
}

const DYNAMIC_ELEMENTAL_VFX_CUES: Array<{ re: RegExp; role: string; tint: string; scale: number }> = [
  { re: /\b(băng phong|hàn khí|đóng băng|băng kiếm|tuyết|băng giá)\b/i, role: 'ice', tint: '#7dd3fc', scale: 0.46 },
  { re: /\b(dị hỏa|hỏa diễm|lửa|thiêu đốt|phượng hoàng|bùng cháy|cầu lửa)\b/i, role: 'fire', tint: '#fb923c', scale: 0.48 },
  { re: /\b(thủy|sóng nước|hải long|mưa bão|thủy linh)\b/i, role: 'water', tint: '#38bdf8', scale: 0.44 },
  { re: /\b(độc khí|axit|ăn mòn|ma khí|hắc hóa|ám hắc|huyết sát)\b/i, role: 'dark_void', tint: '#a855f7', scale: 0.48 },
  { re: /\b(thánh quang|hồi phục|chữa trị|hào quang|đột phá|thăng cấp|cảnh giới)\b/i, role: 'holy_aura', tint: '#fde047', scale: 0.46 },
  { re: /\b(phù văn|trận pháp|bùa chú|phong ấn|kết ấn)\b/i, role: 'magic_circle', tint: '#60a5fa', scale: 0.5 },
  { re: /\b(bắn tỉa|tâm ngắm|khóa mục tiêu|ngắm bắn|sniper)\b/i, role: 'sniper_lock', tint: '#ef4444', scale: 0.34 },
  { re: /\b(cuồng phong|lốc xoáy|phong bạo|cơn gió)\b/i, role: 'wind', tint: '#a7f3d0', scale: 0.46 },
];

const EMOTE_BUBBLE_CUES: Array<{ re: RegExp; tag: string }> = [
  { re: /\b(chấm hỏi|cái gì|sao lại|hả|không hiểu)\b/i, tag: 'question' },
  { re: /\b(giật mình|sốc|trời ơi|không thể tin|cảnh báo)\b/i, tag: 'alert' },
  { re: /\b(tức|láo xược|điên tiết|bốc hỏa|phẫn nộ)\b/i, tag: 'anger' },
  { re: /\b(cạn lời|quê độ|bó tay|mồ hôi)\b/i, tag: 'drop' },
  { re: /\b(linh thạch|tiền|vàng|tài bảo|phần thưởng|giàu)\b/i, tag: 'cash' },
  { re: /\b(ngủ gật|buồn ngủ|ngáy|lười)\b/i, tag: 'sleep' },
  { re: /\b(si tình|mỹ nữ|tiên nữ|xinh đẹp|yêu)\b/i, tag: 'heart' },
  { re: /\b(toang|chết chắc|bay màu|xong đời)\b/i, tag: 'skull' },
];

/**
 * 0-Token Content-Driven Vault Enrichment:
 * Automatically binds exact 36-Face Bear Meme presets (`facePreset`), dynamic elemental CC0 VFX PNGs
 * (`customVfxTextures` from the 890+ indexed Effekseer/Kenney VFX pool), and Kenney Comic Emote Bubbles
 * (`emotePropPath`) onto every scene based on its narration/dialogue cues.
 */
export function enrichScenesWithVaultAssets(script: CompiledShadiaoScript): CompiledShadiaoScript {
  const catalog = readVaultCatalog();
  const vfxPngPool = catalog.items.filter(
    (it) =>
      it.category === 'vfx' &&
      it.filePath.endsWith('.png') &&
      !it.filePath.includes('://') &&
      it.tags.includes('overlay_safe') &&
      !it.tags.includes('spritesheet') &&
      !it.tags.includes('opaque_bg') &&
      !it.tags.includes('utility_tex'),
  );
  const emotePool = catalog.items.filter(
    (it) =>
      it.category === 'prop' &&
      it.id.startsWith('prop_emote_') &&
      it.filePath.endsWith('.png') &&
      !it.tags.includes('tiny_icon'),
  );
  const BUILTIN_HEAVY_3D_VFX = new Set([
    'magic_array',
    'ten_thousand_swords',
    'domain_dark',
    'energy_clash',
    'lightning_tribulation',
  ]);

  for (let i = 0; i < script.scenes.length; i++) {
    const scene = script.scenes[i];
    const shot = scene.shadiaoShot;
    if (!shot) continue;
    const text = `${scene.narration || ''} ${scene.beat || ''}`.trim();
    if (!text) continue;

    // 1) Auto-bind context-safe Bear Meme Face preset (strictly guarded against modern tropes & combat false-positives!)
    const speakerId = scene.dialogueActor || shot.actors[0]?.id;
    for (const actor of shot.actors) {
      if (actor.facePreset) continue;
      if (actor.id === speakerId || shot.actors.length === 1) {
        const matchedFace = matchBearFacePresetFromText(text, actor.emotion, {
          isCombat: Boolean(shot.isCombat),
          action: actor.action,
          genre: script.shadiao.genre,
        });
        if (matchedFace) {
          actor.facePreset = matchedFace.id;
        }
      }
    }

    // 2) Auto-bind 1 clean transparent single-frame CC0 VFX PNG ONLY when scene lacks heavy 3D VFX
    const hasHeavyBuiltinVfx = (shot.vfx || []).some((v) => BUILTIN_HEAVY_3D_VFX.has(v));
    if (!hasHeavyBuiltinVfx && !shot.customVfxTextures?.length && vfxPngPool.length > 0) {
      for (const cue of DYNAMIC_ELEMENTAL_VFX_CUES) {
        if (!cue.re.test(text)) continue;
        const candidates = vfxPngPool.filter((it) => it.tags.includes(cue.role));
        if (candidates.length > 0) {
          const picked = candidates[i % candidates.length];
          shot.customVfxTextures = [
            {
              path: picked.filePath,
              role: cue.role,
              tint: cue.tint,
              scale: cue.scale,
            },
          ];
          break;
        }
      }
    }

    // 3) Auto-bind high-res comic emote bubble on non-combat comedy/reaction beats
    if (!shot.emotePropPath && !shot.isCombat && emotePool.length > 0) {
      for (const cue of EMOTE_BUBBLE_CUES) {
        if (!cue.re.test(text)) continue;
        const matched = emotePool.find((it) => it.id.includes(cue.tag) || it.tags.includes(cue.tag));
        if (matched) {
          shot.emotePropPath = matched.filePath;
          break;
        }
      }
    }
  }

  return script;
}
