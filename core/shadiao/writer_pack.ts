import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { readSeriesBible, buildSelectiveSeriesPromptBlock } from './series_store.js';
import { compileShadiaoDslToScript } from './local_director.js';
import { lintShadiaoScript, autoRepairShadiaoDslText } from './consistency_linter.js';
import { resolveEpisodeAssetsAsync, applyCastingDeckToScript } from './asset_resolver.js';
import { readVaultCatalog } from './vault_store.js';
import { buildStoryDrivenTokenPalette } from './skill_prompt_loader.js';
import type { ShadiaoAspectRatio, ShadiaoFaceStyle, ShadiaoGenre } from './types.js';

const ROOT = resolve('.');
const OUTPUT_DIR = resolve(ROOT, 'workspace/output');
const MEMORY_PATH = resolve(ROOT, 'workspace/STUDIO_MEMORY.md');

function sanitizeEpId(raw: string): string {
  return raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_') || `ep_${Date.now().toString(36)}`;
}

function readRecentEpisodeRows(limit = 5): string {
  if (!existsSync(MEMORY_PATH)) return '(none)';
  const lines = readFileSync(MEMORY_PATH, 'utf8').split('\n');
  const rows = lines.filter((l) => /^\| `[^`]+` \|/.test(l));
  if (!rows.length) return '(none)';
  return rows.slice(-limit).join('\n');
}

function buildCompactVaultChoices(genre?: string): string {
  try {
    const items = readVaultCatalog().items.filter(
      (it) =>
        (it.category === 'character' || it.category === 'background') &&
        it.source !== 'procedural' &&
        !it.filePath.includes('://') &&
        (!genre || it.genres.includes(genre as ShadiaoGenre)),
    );
    if (!items.length) return '(none — use CREATE_NEW with clean English EN: descriptions)';
    const chars = items
      .filter((it) => it.category === 'character')
      .slice(0, 10)
      .map((it) => `- CHAR \`${it.id}\`: ${it.name} (${it.gender ?? 'neutral'}) — ${it.description.slice(0, 70)}`);
    const bgs = items
      .filter((it) => it.category === 'background')
      .slice(0, 8)
      .map((it) => `- BG \`${it.id}\`: ${it.name} — ${it.description.slice(0, 70)}`);
    return [...chars, ...bgs].join('\n');
  } catch {
    return '(none)';
  }
}

/**
 * Generates a self-contained <= 1.5K-token WRITER_PACK.md for 1-shot Antigravity Flash DSL writing.
 * Eliminates reading 25+ engine source files before writing story.dsl.
 */
export function buildShadiaoWriterPack(brief: Record<string, unknown>): {
  episodeId: string;
  packPath: string;
  packRelPath: string;
} {
  const episodeId = sanitizeEpId(String(brief.episodeId ?? `shadiao_${Date.now().toString(36)}`));
  const epDir = resolve(OUTPUT_DIR, episodeId);
  mkdirSync(epDir, { recursive: true });

  const sg = (brief.shadiao && typeof brief.shadiao === 'object' ? brief.shadiao : {}) as Record<string, unknown>;
  const lang = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const isEn = lang === 'en';
  const rawDur = Number(brief.targetDurationSec ?? 90);
  const dur = Number.isFinite(rawDur) && rawDur >= 8 && rawDur <= 300 ? Math.round(rawDur) : 90;
  const minW = Math.max(18, isEn ? Math.round(dur * 2.2) : Math.round(dur * 2.8));
  const maxW = Math.max(minW + 8, isEn ? Math.round(dur * 2.8) : Math.round(dur * 3.4));
  const sceneRange = dur <= 20 ? '3–4' : dur <= 45 ? '5–7' : dur <= 70 ? '8–10' : dur <= 105 ? '11–14' : dur <= 150 ? '15–19' : '20–26';

  const rawGenre = typeof sg.genre === 'string' ? sg.genre.trim().toLowerCase() : '';
  const genre = rawGenre && rawGenre !== 'auto' ? rawGenre : 'auto (100% content-driven from Topic/Series)';
  const explicitGenreHint = rawGenre && rawGenre !== 'auto' ? rawGenre : undefined;
  const aspect = typeof sg.aspectRatio === 'string' && sg.aspectRatio.trim() ? sg.aspectRatio.trim() : '16:9';
  const faceStyle = typeof sg.faceStyle === 'string' && sg.faceStyle.trim() ? sg.faceStyle.trim() : 'full_chibi';
  const topic = String(brief.topic ?? '').trim() || 'Tự sáng tác chủ đề mới hấp dẫn, không trùng tập cũ';
  const notes = String(brief.notes ?? '').trim();
  const seriesId = typeof sg.seriesId === 'string' && sg.seriesId.trim() ? sg.seriesId.trim() : '';
  const seriesBible = seriesId ? readSeriesBible(seriesId) : null;
  const seriesBlock = seriesBible ? buildSelectiveSeriesPromptBlock(seriesBible) : '';

  const dna = brief.viralDna && typeof brief.viralDna === 'object' ? (brief.viralDna as Record<string, unknown>) : null;
  const tt = brief.trendingTopic && typeof brief.trendingTopic === 'object' ? (brief.trendingTopic as Record<string, unknown>) : null;
  const extraRefLines: string[] = [];
  if (tt?.title) extraRefLines.push(`- **Trending Topic:** ${String(tt.title)} (${String(tt.platform ?? '')})`);
  if (tt?.summary) extraRefLines.push(`- **Topic Summary:** ${String(tt.summary).slice(0, 400)}`);
  if (dna?.sourceTitle) extraRefLines.push(`- **Viral DNA Reference:** ${String(dna.sourceTitle)} (giữ nhịp cắt/hook, đổi nội dung 100% mới)`);

  const packContent = [
    `# WRITER_PACK — \`${episodeId}\` (Strict 1-Shot SHADIAO-DSL)`,
    ``,
    `> **HARD RULES (READ CAREFULLY):**`,
    `> 1. Write ONLY \`workspace/output/${episodeId}/story.dsl\` and **STOP IMMEDIATELY**.`,
    `> 2. **DO NOT** read any \`.ts\`, \`.js\`, \`.py\`, \`script.json\`, or \`qa_metrics.json\` files.`,
    `> 3. **DO NOT** run \`shadiao:compile\`, \`audio:preview\`, \`shadiao:paint\`, \`render:shadiao\`, QA subagents, or edit engine code — the Local Queue executes everything automatically at **0 AGY tokens** once \`story.dsl\` is written.`,
    ``,
    `## 1. Episode Brief`,
    `- **Episode ID:** \`${episodeId}\``,
    `- **Topic:** ${topic}`,
    notes ? `- **Notes:** ${notes}` : null,
    `- **Language:** ${isEn ? 'English' : 'Vietnamese (spoken dialogue/narration)'}`,
    `- **Target Duration:** ${dur}s (${minW}–${maxW} words total across ${sceneRange} scenes; <= 25 words/scene)`,
    `- **Genre:** ${genre} | **Aspect:** ${aspect} | **FaceStyle:** \`${faceStyle}\``,
    ...extraRefLines,
    ``,
    `## 2. Anti-Repetition (Recent Episodes)`,
    readRecentEpisodeRows(5),
    seriesBlock ? `\n## 3. Series Bible Context\n${seriesBlock}` : null,
    ``,
    `## 4. Exact SHADIAO-DSL Syntax & Webnovel Story Craft`,
    `\`\`\`text`,
    `# WORLD_SETTING: <Bối cảnh thời đại/không gian thực tế — vd: Văn phòng công nghệ 1995 / Hoặc xuyên không mang súng về tu tiên>`,
    `# POWER_SYSTEM: <realistic_tech | none_comedy | cultivation_qi | zombie_survival | hybrid:...>`,
    `# VISUAL_ALLOW: <VFX/đạo cụ khớp cốt truyện — KHÔNG nhét chưởng/trận pháp vào truyện hiện đại thuần túy>`,
    `# VISUAL_BAN: <Những thứ vô lý với cốt truyện này — vd: magic_array,energy_clash,sword_qi,cultivation_robes>`,
    `# STORY_SPINE: Hook (khủng hoảng thật) -> Ép thế -> Lật kèo hợp logic -> Người thứ 3 kiểm chứng sốc -> Quả báo & câu chốt`,
    `META|<Title>|<xianxia|xuanhuan|zombie|modern>|<9:16|16:9|9:16-letterbox>|<full_chibi|hybrid_flip|full_bear|stickman>|<targetSec>`,
    `CHAR|<id>|<male|female|neutral>|<child|young|middle|elder>|<era_or_genre>|<mô tả TV ngắn>|<mc_witty|villain_arrogant|elder_reverb|system_robot|girl_cute|crowd_gossip>|<full_chibi|hybrid_flip|full_bear|stickman>|<Tên>|EN:<pure English visual description>`,
    `BG|<bg_id>|<era_or_genre>|<mô tả TV ngắn>|<day|dusk|night|storm>|[VARIANT_OF:<base_bg_id>]|EN:<pure English background description, NO people>`,
    `ASSET_DECISION|<id>|<REUSE:<exact_vault_id>|CREATE_NEW>|<lý do ngắn>`,
    `S1|<bg_id>|<narrator|char_id>|<deadpan|smug|shock|angry|sweat|cry|laugh|fear|cool>|<action[:vfx1+vfx2]>|[TARGET:<char_id>]|[CAM:<camera_mode>]|[HUD:...]|[CROWD:...]|<Lời thoại khẩu ngữ tự nhiên>`,
    `OUTRO|<bg_id>|narrator|<emotion>|<action>|<Câu CTA ngắn (luôn dùng narrator, không để nhân vật nhép miệng)>`,
    ...(seriesBlock
      ? [
          `DELTA|EP_SUMMARY|<Tóm tắt kết cục & bước ngoặt tập này>`,
          `DELTA|NEXT_HOOK|<Mồi câu tập sau>`,
          `# Tùy chọn thêm nếu phát sinh: DELTA|WORLD_SHIFT|<map_mới>|<power_system_mới>|<lý do> | DELTA|ITEM_ADD|<charId>|<vật phẩm> | DELTA|RELATION|<aId>|<bId>|<quan hệ> | DELTA|THREAD_ADD|... | DELTA|REALM_UP|...`,
        ]
      : []),
    `\`\`\``,
    ...buildStoryDrivenTokenPalette(explicitGenreHint),
    `- **Webnovel Anti-AI-Voice & Causal Rules:**`,
    `  - Write the 5 \`#\` planning header lines FIRST so logic, tone, and allowed VFX stay rock-solid across all scenes.`,
    `  - Dialogue MUST sound like natural spoken Vietnamese (no textbook exposition, no telling emotions; show shock/anger via sharp retorts + camera cuts + anime reactions).`,
    `  - Every scene N+1 MUST directly answer or escalate scene N; let a 3rd party / antagonist verify MC's result in shock instead of MC bragging alone.`,
    `  - Every \`CHAR|\` & \`BG|\` MUST match \`# WORLD_SETTING\` and end with \`|EN:<pure English visual description>\` (0 Vietnamese words in EN:).`,
    `  - Every combat/dialogue scene with >=3 cast members MUST specify \`|TARGET:<char_id>|\` so the right opponent appears.`,
    `  - **Causal Continuity:** NEVER jump straight from fighting a street boss to a gate villain kneeling! Bridge scene/location transitions clearly.`,
    `  - **Zombie survival scenes:** NEVER use \`CROWD:gossip\`. Use \`CROWD:panic\` ONLY on outdoor horde attacks.`,
    `  - Keep \`faceStyle\` as \`${faceStyle}\` (do NOT append \`!\` bear-flip unless \`hybrid_flip\` comedy punchline).`,
    ``,
    `## 5. Matching Vault Assets (REUSE if exact visual fit, else CREATE_NEW)`,
    buildCompactVaultChoices(explicitGenreHint),
  ]
    .filter((x) => x !== null)
    .join('\n');

  const packRelPath = `workspace/output/${episodeId}/WRITER_PACK.md`;
  const packPath = resolve(ROOT, packRelPath);
  writeFileSync(packPath, packContent, 'utf8');
  return { episodeId, packPath, packRelPath };
}

function resolveShadiaoBriefMeta(brief: Record<string, unknown>) {
  const sg = (brief.shadiao && typeof brief.shadiao === 'object' ? brief.shadiao : {}) as Record<string, unknown>;
  const lang = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const isEn = lang === 'en';
  const aspect = typeof sg.aspectRatio === 'string' && sg.aspectRatio.trim() ? sg.aspectRatio.trim() : '16:9';
  const seriesId = typeof sg.seriesId === 'string' && sg.seriesId.trim() ? sg.seriesId.trim() : '';
  const seriesBible = seriesId ? readSeriesBible(seriesId) : null;
  const fallbackDur = seriesBible?.defaultDurationSec ?? (aspect === '9:16' ? 60 : 90);
  const rawDur = Number(brief.targetDurationSec ?? fallbackDur);
  const dur = Number.isFinite(rawDur) && rawDur >= 8 && rawDur <= 300 ? Math.round(rawDur) : fallbackDur;
  const minW = Math.max(18, isEn ? Math.round(dur * 2.2) : Math.round(dur * 2.8));
  const maxW = Math.max(minW + 8, isEn ? Math.round(dur * 2.8) : Math.round(dur * 3.4));
  const sceneRange = dur <= 20 ? '3–4' : dur <= 45 ? '5–7' : dur <= 70 ? '8–10' : dur <= 105 ? '11–14' : dur <= 150 ? '15–19' : '20–26';
  const rawGenre = typeof sg.genre === 'string' ? sg.genre.trim().toLowerCase() : '';
  const explicitGenreHint = rawGenre && rawGenre !== 'auto' ? rawGenre : undefined;
  const genre = explicitGenreHint ? `${explicitGenreHint} (nhưng nội dung/map mới vẫn ưu tiên cao nhất)` : 'auto (100% content-driven from Topic/Series)';
  const faceStyle = typeof sg.faceStyle === 'string' && sg.faceStyle.trim() ? sg.faceStyle.trim() : 'full_chibi';
  const topic = String(brief.topic ?? '').trim() || 'Tự sáng tác chủ đề mới hấp dẫn, không trùng tập cũ';
  const notes = String(brief.notes ?? '').trim();
  const seriesBlock = seriesBible ? buildSelectiveSeriesPromptBlock(seriesBible) : '';
  return { sg, lang, isEn, dur, minW, maxW, sceneRange, genre, explicitGenreHint, aspect, faceStyle, topic, notes, seriesId, seriesBible, seriesBlock };
}

function buildCompactDslRulesSnippet(faceStyle: string, genreHint?: string, hasSeries = false): string {
  return [
    `## SHADIAO-DSL Syntax + Webnovel 5-Point Craft (1-Shot Compact Spec)`,
    `# WORLD_SETTING: <Bối cảnh thời đại/thế giới — vd: Văn phòng công nghệ 1995 / Hoặc xuyên không mang súng về tu tiên>`,
    `# POWER_SYSTEM: <realistic_tech | none_comedy | cultivation_qi | zombie_survival | hybrid:...>`,
    `# VISUAL_ALLOW: <VFX/đạo cụ khớp cốt truyện — KHÔNG nhét chưởng/trận pháp vào truyện hiện đại thuần túy>`,
    `# VISUAL_BAN: <VFX/đạo cụ vô lý với cốt truyện này>`,
    `# STORY_SPINE: Hook (khủng hoảng thật) -> Ép thế -> Lật kèo hợp logic -> Người thứ 3 kiểm chứng sốc -> Quả báo & câu chốt`,
    `META|<Title>|<xianxia|xuanhuan|zombie|modern>|<9:16|16:9|9:16-letterbox>|<full_chibi|hybrid_flip|full_bear|stickman>|<targetSec>`,
    `CHAR|<id>|<male|female|neutral>|<child|young|middle|elder>|<era_or_genre>|<mô tả TV ngắn>|<mc_witty|villain_arrogant|elder_reverb|system_robot|girl_cute|crowd_gossip>|${faceStyle}|<Tên>|EN:<pure English visual prompt>`,
    `BG|<bg_id>|<era_or_genre>|<mô tả TV ngắn>|<day|dusk|night|storm>|[VARIANT_OF:<base_bg_id>]|EN:<pure English interior/landscape, NO people>`,
    `ASSET_DECISION|<id>|<REUSE:<exact_vault_id>|CREATE_NEW>|<lý do ngắn>`,
    `S1|<bg_id>|<narrator|char_id>|<deadpan|smug|shock|angry|sweat|cry|laugh|fear|cool>|<action[:vfx]>|[TARGET:<char_id>]|[CAM:<mode>]|[HUD:SYS:<text>]|[CROWD:<type>]|<Lời thoại khẩu ngữ tự nhiên <=25 từ>`,
    `OUTRO|<bg_id>|narrator|<emotion>|<action>|<Câu CTA ngắn (luôn dùng narrator)>`,
    ...(hasSeries
      ? [
          `DELTA|EP_SUMMARY|<Tóm tắt kết cục & cao trào tập này>`,
          `DELTA|NEXT_HOOK|<Mồi câu tập tiếp theo>`,
          `# Tùy chọn khi phát sinh: DELTA|WORLD_SHIFT|<map_mới>|<power_system_mới>|<lý do> | DELTA|ITEM_ADD|<charId>|<vật phẩm> | DELTA|RELATION|<aId>|<bId>|<quan hệ> | DELTA|THREAD_ADD|... | DELTA|REALM_UP|...`,
        ]
      : []),
    ...buildStoryDrivenTokenPalette(genreHint),
    `• Anti-AI-Voice & Continuity: Thoại như người thật nói chuyện (cấm kể lể cảm xúc, cấm giải thích kiểu văn báo cáo). Cảnh N+1 trả lời trực tiếp cảnh N; để người thứ 3/đối thủ test và sốc. Same-room variants dùng BG|...|VARIANT_OF:<base_bg_id>|EN:... Every CHAR & BG MUST end with EN:<English only> matching # WORLD_SETTING.`,
  ].join('\n');
}

/**
 * Builds an ultra-compact <=1.2K-token inline prompt for 1-Turn Antigravity Mode
 * (0 read_file turns, 1 write_file(story.dsl) turn, then STOP immediately).
 */
export function buildShadiaoCompactInlinePack(brief: Record<string, unknown>): {
  episodeId: string;
  prompt: string;
  packRelPath: string;
} {
  const { episodeId, packRelPath } = buildShadiaoWriterPack(brief);
  const { isEn, dur, minW, maxW, sceneRange, genre, explicitGenreHint, aspect, faceStyle, topic, notes, seriesBlock } =
    resolveShadiaoBriefMeta(brief);

  const prompt = [
    `[1-TURN SHADIAO WRITER — DO NOT CALL read_file / ls / run_command / subagents]`,
    `Mục tiêu DUY NHẤT: Gọi 1 lần \`write_file\` tạo \`workspace/output/${episodeId}/story.dsl\` rồi DỪNG NGAY LẬP TỨC (Local Queue tự lo compile, audio, vẽ 1-thread Gemini Web, stills QA & render ở 0 AGY token).`,
    ``,
    `## Brief: ${episodeId}`,
    `- Topic: ${topic}`,
    notes ? `- Notes: ${notes}` : null,
    `- Language: ${isEn ? 'English' : 'Vietnamese'} | Target: ${dur}s (${minW}–${maxW} từ, ${sceneRange} cảnh, <=25 từ/cảnh)`,
    `- Genre Mode: ${genre} | Aspect: ${aspect} | FaceStyle: ${faceStyle}`,
    seriesBlock ? `\n## Series Bible\n${seriesBlock}` : null,
    `\n## Recent Episodes (Anti-Repetition)\n${readRecentEpisodeRows(4)}`,
    `\n## Matching Vault IDs (REUSE nếu khớp đúng bối cảnh/thời đại, else CREATE_NEW)\n${buildCompactVaultChoices(explicitGenreHint)}`,
    `\n${buildCompactDslRulesSnippet(faceStyle, explicitGenreHint, Boolean(seriesBlock))}`,
    ``,
    `Hãy viết NGAY \`workspace/output/${episodeId}/story.dsl\` bằng \`write_file\` (kèm 5 dòng \`#\` định hướng cốt truyện & VFX ở đầu file) và kết thúc lượt.`,
  ]
    .filter((x) => x !== null)
    .join('\n');

  return { episodeId, prompt, packRelPath };
}

/**
 * Builds a single 1-turn Batch prompt to author N episodes' `story.dsl` files at once (~4.5K tok/ep).
 */
export function buildShadiaoBatchInlinePrompt(
  baseBrief: Record<string, unknown>,
  items: Array<{ episodeId: string; topic: string }>,
): string {
  const { isEn, dur, minW, maxW, sceneRange, genre, explicitGenreHint, aspect, faceStyle, seriesBlock } =
    resolveShadiaoBriefMeta(baseBrief);

  const listLines = items.map((it, idx) => `${idx + 1}. \`workspace/output/${it.episodeId}/story.dsl\` — Chủ đề: ${it.topic}`);

  return [
    `[BATCH 1-TURN SHADIAO WRITER — ${items.length} TẬP — DO NOT CALL read_file / run_command / subagents]`,
    `Nhiệm vụ DUY NHẤT: Gọi \`write_file\` viết song song/liên tiếp ĐÚNG ${items.length} file \`story.dsl\` dưới đây rồi DỪNG NGAY LẬP TỨC:`,
    ...listLines,
    ``,
    `- Config chung: ${isEn ? 'English' : 'Vietnamese'} | ${dur}s (${minW}–${maxW} từ, ${sceneRange} cảnh) | Genre Mode: ${genre} | Aspect: ${aspect} | FaceStyle: ${faceStyle}`,
    seriesBlock ? `\n## Series Bible\n${seriesBlock}` : null,
    `\n## Recent Episodes\n${readRecentEpisodeRows(4)}`,
    `\n## Vault Assets\n${buildCompactVaultChoices(explicitGenreHint)}`,
    `\n${buildCompactDslRulesSnippet(faceStyle, explicitGenreHint, Boolean(seriesBlock))}`,
    ``,
    `Viết xong cả ${items.length} file \`story.dsl\` là DỪNG NGAY.`,
  ]
    .filter((x) => x !== null)
    .join('\n');
}

/**
 * 0-Token local compilation of `story.dsl` -> `script.json` + `casting_deck.json`.
 */
export async function compileDslFromDisk(
  episodeId: string,
  brief?: Record<string, unknown>,
): Promise<{ ok: boolean; scenes: number; lintIssues: string[] }> {
  const safeId = sanitizeEpId(episodeId);
  const epDir = resolve(OUTPUT_DIR, safeId);
  const dslPath = join(epDir, 'story.dsl');
  if (!existsSync(dslPath)) {
    throw new Error(`Chưa thấy file ${dslPath}`);
  }
  const rawDslText = readFileSync(dslPath, 'utf8');
  const sg = (brief?.shadiao && typeof brief.shadiao === 'object' ? brief.shadiao : {}) as Record<string, unknown>;
  const hintGenre =
    typeof sg.genre === 'string' && ['xianxia', 'xuanhuan', 'zombie', 'modern'].includes(sg.genre)
      ? (sg.genre as ShadiaoGenre)
      : undefined;
  const lockGenre = Boolean(sg.lockGenre) ? hintGenre : undefined;
  const repair = autoRepairShadiaoDslText(
    rawDslText,
    typeof brief?.topic === 'string' ? brief.topic : undefined,
    lockGenre,
  );
  const dslText = repair.repairedText;
  if (repair.fixes.length > 0 && dslText !== rawDslText) {
    writeFileSync(dslPath, dslText, 'utf8');
  }
  const lang = String(brief?.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const ttsEngine: 'vieneu' | 'edge' = lang === 'en' ? 'edge' : 'vieneu';
  const seriesId = typeof sg.seriesId === 'string' && sg.seriesId.trim() ? sg.seriesId.trim() : undefined;
  const seriesBible = seriesId ? readSeriesBible(seriesId) : null;

  let compiled = compileShadiaoDslToScript(dslText, {
    language: lang,
    ttsEngine,
    genre: lockGenre,
    aspectRatio: typeof sg.aspectRatio === 'string' && ['9:16', '16:9', '9:16-letterbox'].includes(sg.aspectRatio) ? (sg.aspectRatio as ShadiaoAspectRatio) : undefined,
    faceStyle: typeof sg.faceStyle === 'string' && ['hybrid_flip', 'full_bear', 'full_chibi', 'stickman'].includes(sg.faceStyle) ? (sg.faceStyle as ShadiaoFaceStyle) : undefined,
    motionStyle: sg.motionStyle === 'comedy_bouncy' ? 'comedy_bouncy' : 'anime_cinematic',
    seriesId,
    episodeNumber: seriesBible ? seriesBible.episodes.length + 1 : 1,
  });

  if (typeof brief?.bgm === 'string' && brief.bgm.trim()) {
    compiled.bgm = brief.bgm.trim();
  }
  const lint = lintShadiaoScript(compiled, seriesBible);
  const manifest = await resolveEpisodeAssetsAsync(compiled, { episodeId: safeId, seriesBible });
  compiled = applyCastingDeckToScript(compiled, manifest);

  writeFileSync(join(epDir, 'script.json'), JSON.stringify(compiled, null, 2), 'utf8');
  writeFileSync(join(epDir, 'casting_deck.json'), JSON.stringify(manifest, null, 2), 'utf8');
  return {
    ok: lint.ok,
    scenes: compiled.scenes.length,
    lintIssues: [...repair.fixes, ...lint.issues.map((i) => `${i.code}: ${i.message}`)],
  };
}

/**
 * 0-Token deterministic updater for `workspace/STUDIO_MEMORY.md` Episode Registry.
 */
export function appendEpisodeToStudioMemory(episodeId: string): boolean {
  const safeId = sanitizeEpId(episodeId);
  const scriptPath = join(OUTPUT_DIR, safeId, 'script.json');
  if (!existsSync(MEMORY_PATH) || !existsSync(scriptPath)) return false;

  const mem = readFileSync(MEMORY_PATH, 'utf8');
  if (mem.includes(`\`${safeId}\``)) return false;

  const sc = JSON.parse(readFileSync(scriptPath, 'utf8')) as {
    title?: string;
    engine?: string;
    language?: string;
    ttsEngine?: string;
    bgm?: string;
    cast?: Record<string, unknown>;
    scenes?: Array<{ beat?: string; narration?: string }>;
    shadiao?: { genre?: string; aspectRatio?: string };
  };

  const titleShort = String(sc.title ?? safeId).replace(/\|/g, '/').slice(0, 22);
  const genre = sc.shadiao?.genre ?? 'custom';
  const aspect = sc.shadiao?.aspectRatio ?? '16:9';
  const engineCell = sc.engine === 'shadiao-bear' ? `\`shadiao:${genre}\` *(${aspect})*` : `\`${sc.engine ?? 'custom'}\``;
  const scenesCount = Array.isArray(sc.scenes) ? sc.scenes.length : 0;
  const castCount = sc.cast && typeof sc.cast === 'object' ? Object.keys(sc.cast).length : 0;
  const hook = String(sc.scenes?.[0]?.narration ?? sc.scenes?.[0]?.beat ?? 'Hook').replace(/\|/g, '/').slice(0, 26);
  const tts = sc.ttsEngine === 'edge' ? 'Edge' : 'VieNeu';
  const row = `| \`${safeId}\` | ${titleShort} | ${engineCell} | ${scenesCount}/${castCount} | ${hook} | ${genre} | ${tts} + \`${String(sc.bgm ?? 'auto').replace(/\.[^.]+$/, '')}\` |`;

  const lines = mem.split('\n');
  let insertIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^\| `[^`]+` \|/.test(lines[i])) insertIdx = i;
  }
  if (insertIdx === -1) return false;
  lines.splice(insertIdx + 1, 0, row);
  writeFileSync(MEMORY_PATH, lines.join('\n'), 'utf8');
  return true;
}
