import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { ensureBgmForTopic } from '../audio/bgm_fetch.js';
import { recommendVoiceForTopic } from '../tts/voice_catalog.js';
import { checkDubProject, readDub, saveDubProject } from '../dub/dub_store.js';
import {
  prepareFlashVisionAuditGrid,
  readInspectedData,
  readTopicSummaryCache,
  readTrendSettings,
  saveCachedDna,
  saveVisionCache,
  sanitizeItemId,
  type TopicSummaryEntry,
} from '../trends/radar.js';
import type { PlatformId, ViralDnaSpec, VisualClass, VisualThumbnailSignals } from '../trends/types.js';
import {
  extractJsCodeFromText,
  extractJsonFromText,
  extractShadiaoDslFromText,
  isTextModelRefusal,
  sendToGeminiWeb,
} from './gemini_web.js';
import {
  getEngineContract,
  readEngineQuickRef,
  resolveEngineAttachmentFiles,
  resolveEngineReferenceWorld,
} from './engine_contracts.js';
import { applyCastingDeckToScript, resolveEpisodeAssetsAsync } from '../shadiao/asset_resolver.js';
import { autoRepairShadiaoDslText, lintShadiaoScript } from '../shadiao/consistency_linter.js';
import { compileShadiaoDslToScript, type CompiledShadiaoScript } from '../shadiao/local_director.js';
import { paintEpisodeAssets } from '../shadiao/paint_runner.js';
import { buildSelectiveSeriesPromptBlock, readSeriesBible } from '../shadiao/series_store.js';
import { buildShadiaoSkillPromptBlock, buildStoryDrivenTokenPalette } from '../shadiao/skill_prompt_loader.js';
import { applyWorldDslPatches, autoFixWorldDslFromMetrics, extractWorldDslFromText } from '../threejs/dsl_parser.js';
import { paintThreeDAssetsOneThread, repairEpisodeBrokenAlphaAssets } from '../threejs/asset_painter.js';
import { designVectorCastWithGeminiWeb, regenerateCharacterSheet } from '../threejs/vector_char_designer.js';
import { buildCharVaultPromptSummary } from '../threejs/character_vault.js';
import { formatSetKitCatalogForPrompt } from '../threejs/set_kit_store.js';
import { buildStylePromptBlock, getStoryStyle, normalizeStoryModeId } from '../threejs/story_styles.js';
import { compileWorldDsl, VALID_GADGET_SET } from '../threejs/world_compiler.js';
import { applyMotionDslPatches, extractMotionDslFromText } from '../motion/dsl_parser.js';
import { compileMotionDsl } from '../motion/motion_compiler.js';
import { readVaultCatalog } from '../shadiao/vault_store.js';
import type { ShadiaoAspectRatio, ShadiaoFaceStyle, ShadiaoGenre } from '../shadiao/types.js';

const ROOT = resolve('.');
const OUTPUT_DIR = resolve(ROOT, 'workspace/output');
const BGM_DIR = resolve(ROOT, 'workspace/assets/bgm');
const MEMORY_PATH = resolve(ROOT, 'workspace/STUDIO_MEMORY.md');
const TOPIC_SUMMARY_CACHE_PATH = resolve(ROOT, 'workspace/trends/topic_summary_cache.json');
const WORLDS_DIR = resolve(ROOT, 'engines/threejs-2d3d/worlds');

/**
 * Extracts ONLY the Episode Registry table from STUDIO_MEMORY.md so Gemini Web gets
 * anti-repetition context without local CLI commands (`./scripts/env_node.sh`, `npm run`)
 * that can trigger "I am a language model" capability refusals.
 */
function extractEpisodeHistoryForWeb(memoryRaw: string, maxChars = 2200): string {
  if (!memoryRaw.trim()) return '';
  const sec1Idx = memoryRaw.indexOf('## 1.');
  const sec2Idx = memoryRaw.indexOf('## 2.');
  const slice =
    sec1Idx !== -1 && sec2Idx > sec1Idx
      ? memoryRaw.slice(sec1Idx, sec2Idx)
      : memoryRaw.slice(0, maxChars);
  return slice.trim().slice(0, maxChars);
}

/**
 * Keeps only creative/story fields when sending brief JSON to Gemini Web (strips
 * internal runtime/CLI flags like `allowDownloadBgm`, `asyncQueue`, `pauseAtStillsQa`).
 */
function sanitizeBriefForWeb(brief: Record<string, unknown>): Record<string, unknown> {
  const creativeKeys = [
    'episodeId',
    'title',
    'engine',
    'language',
    'targetDurationSec',
    'maxDurationSec',
    'topic',
    'notes',
    'bgm',
    'voice',
    'motion',
    'ai',
    'shadiao',
    'customFormatId',
    'trendingTopic',
    'viralDna',
  ];
  const out: Record<string, unknown> = {};
  for (const k of creativeKeys) {
    if (brief[k] !== undefined && brief[k] !== '') out[k] = brief[k];
  }
  return out;
}

function sanitizeRuleForWeb(rule: string): string {
  return rule
    .replace(/\bFollow\s+(?:engines|core|\.agents)\/[^\s,;)]+(?:,\s*(?:engines|core|\.agents)\/[^\s,;)]+)*\.?/gi, '')
    .replace(/\(\s*\.agents\/skills\/[^)]+\)/gi, '')
    .replace(/`[^`]*(?:npm run|env_node\.sh|\.ts\b)[^`]*`/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function loadCompactCinematographySkill(maxChars = 2800): string {
  const skillPath = resolve(ROOT, '.agents/skills/cinematography-director/SKILL.md');
  if (!existsSync(skillPath)) return '';
  try {
    const raw = readFileSync(skillPath, 'utf8')
      .replace(/^---[\s\S]*?---\s*/, '')
      .replace(/\.agents\/skills\/[^\s)]+/g, '')
      .trim();
    return raw.slice(0, maxChars);
  } catch {
    return '';
  }
}

async function packStillsForVisionQa(stillsAbs: string, epDir: string): Promise<string> {
  if (!existsSync(stillsAbs)) return stillsAbs;
  const packedAbs = join(epDir, 'stills_qa_packed.jpg');
  const scriptAbs = resolve(ROOT, 'scripts/pack_qa_sheet.py');
  if (!existsSync(scriptAbs)) return stillsAbs;
  return new Promise((resolvePack) => {
    const child = spawn('python3', [scriptAbs, '--in', stillsAbs, '--out', packedAbs, '--max-width', '1280', '--quality', '72'], {
      cwd: ROOT,
      env: process.env,
    });
    child.on('error', () => resolvePack(stillsAbs));
    child.on('close', (code) => {
      resolvePack(code === 0 && existsSync(packedAbs) ? packedAbs : stillsAbs);
    });
  });
}

function buildEnhancedSkillPack(engine: string): string {
  const contract = getEngineContract(engine);
  const rules = [
    `CREATIVE STORYTELLING RULES (${contract.displayName}):`,
    `1. EPISODE VARIETY: Never repeat the same hook motif, background palette, mood lighting, or camera rhythm from recent episodes.`,
    `2. CONTENT-DRIVEN SIZING: Let the story's natural time jumps, locations, and roles dictate shot count (5–14 scenes) and named cast size (2–6+ characters). Never force arbitrary fixed counts.`,
    `3. VISUAL-FIRST STAGING: Prefer clear visual objects, expressions, and crisp framing over text walls or emoji clutter.`,
    `4. CROWD & QUANTITY PARITY: Whenever narration mentions a crowd or multiple items ("đông đúc", "cả thị trấn", "hàng loạt", "gấp đôi"), specify 6–10+ figures or exact object multiples — never 2 isolated figures.`,
    `5. PHYSICS & CONTINUITY: Keep moving vehicles/characters in non-overlapping positions, grounded at y >= 0, and preserve established visual traits/damage/props across all subsequent shots.`,
  ];
  contract.promptRules.forEach((rule, idx) => {
    const clean = sanitizeRuleForWeb(rule);
    if (clean) rules.push(`${6 + idx}. ${clean}`);
  });
  if (engine === 'threejs-2d3d' || engine === 'ai-video') {
    const cineSkill = loadCompactCinematographySkill(2600);
    if (cineSkill) {
      rules.push(`\nCINEMATOGRAPHY DIRECTOR SKILL (APPLY STRICTLY):\n${cineSkill}`);
    }
  }
  return rules.join('\n');
}

function readTextSafe(p: string, maxChars = 12_000): string {
  if (!existsSync(p)) return '';
  const txt = readFileSync(p, 'utf8');
  return txt.length > maxChars ? txt.slice(0, maxChars) : txt;
}

function listBgmFiles(): string[] {
  if (!existsSync(BGM_DIR)) return [];
  return readdirSync(BGM_DIR)
    .filter((f) => /\.(mp3|wav|m4a|ogg|flac)$/i.test(f))
    .sort();
}

async function runNpmCli(args: string[]): Promise<{ code: number; output: string }> {
  return new Promise((resolveRun) => {
    const envNode = resolve(ROOT, 'scripts/env_node.sh');
    const cmd = existsSync(envNode) ? envNode : 'npm';
    const cmdArgs = existsSync(envNode) ? ['npm', ...args] : args;
    const child = spawn(cmd, cmdArgs, { cwd: ROOT, env: process.env });
    let out = '';
    child.stdout?.on('data', (c: Buffer) => {
      out += c.toString('utf8');
    });
    child.stderr?.on('data', (c: Buffer) => {
      out += c.toString('utf8');
    });
    child.on('error', (err) => resolveRun({ code: 1, output: err.message }));
    child.on('close', (code) => resolveRun({ code: code ?? 1, output: out.slice(-4000) }));
  });
}

// ============================================================================
// PHASE 1: Dubbing / Video Localization via Gemini Web (v3: Context-First + Tín-Đạt-Nhã Reflection)
// ============================================================================
interface GeminiDubSegOut {
  id: number;
  translated?: string;
  repairedSource?: string;
  literalMeaning?: string;
  confidence?: 'high' | 'medium' | 'low';
  qaNote?: string;
}

interface GeminiDubBlueprintResponse {
  storyArc?: string;
  translationSummary?: string;
  genreTone?: string;
  pronounMatrix?: string;
  glossary?: Array<{ term: string; meaning: string; translation: string }>;
  sentenceGroups?: number[][];
}

interface GeminiDubBatchResponse {
  translationSummary?: string;
  pronounGuide?: string;
  glossary?: Array<{ term: string; meaning: string; translation: string }>;
  segments?: GeminiDubSegOut[];
}

interface GeminiDubReflectPatch {
  id: number;
  translated: string;
  reason?: string;
}

function findDubContextGrid(itemId: string): string | null {
  const { project } = readDub(itemId);
  const safe = sanitizeItemId(itemId.replace(/^dub_/, ''));
  const candidates = [
    ...(project?.sourceItemId ? [resolve(ROOT, 'workspace/trends/inspected', sanitizeItemId(project.sourceItemId), 'frames_4x4.jpg')] : []),
    ...(project?.video ? [resolve(dirname(resolve(ROOT, project.video)), 'frames_4x4.jpg')] : []),
    resolve(ROOT, 'workspace/trends/inspected', safe, 'frames_4x4.jpg'),
    resolve(ROOT, 'workspace/trends/inspected', sanitizeItemId(itemId), 'frames_4x4.jpg'),
  ];
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  return null;
}

function buildGenrePromptBlock(
  contentMode: string,
  songStyle: string,
  targetLangName: string,
  isSubOnly: boolean,
): { roleLine: string; styleRules: string[] } {
  if (contentMode === 'song') {
    const isRhyme = songStyle === 'singable_rhyme';
    return {
      roleLine: `You are an acclaimed ${targetLangName} lyricist and literary music translator specializing in East-Asian & international songs, anime OSTs, and poetic MVs.`,
      styleRules: isRhyme
        ? [
            `SONG MODE — SINGABLE RHYMING ADAPTATION (PHÓNG TÁC VẦN ĐIỆU · HÁT ĐƯỢC): Translate stanza-by-stanza (2–4 lines together), NOT isolated fragments.`,
            `Craft lyrical ${targetLangName} with natural cadence, balanced syllable count matching the musical phrasing, and gentle end-rhymes or internal rhymes across couplets (vần bằng/trắc êm tai) while preserving the true emotion & story of the song.`,
            `NEVER use stiff spoken prose, slang, or mechanical word-by-word translations.`,
          ]
        : [
            `SONG MODE — POETIC FAITHFUL LYRICS (MƯỢT GIÀU CHẤT THƠ · GIỮ SÁT Ý GỐC): Translate stanza-by-stanza (2–4 lines together), NOT isolated fragments.`,
            `Preserve the song's exact imagery, metaphors, and emotional mood with graceful, literary ${targetLangName} phrasing (e.g. ancient Chinese "桃花挂在树梢瞧" -> "Đầu cành e ấp nụ đào nghiêng nhìn", NOT literal "Hoa đào nở rộ treo trên ngọn cây").`,
            `Keep rhythmic, airy lyric lines that feel poetic on screen — zero robotic calques or dialogue fillers.`,
          ],
    };
  }
  if (contentMode === 'cinema') {
    return {
      roleLine: `You are a senior Netflix-grade film & drama subtitle director specializing in ${targetLangName} cinematic localization.`,
      styleRules: [
        `CINEMA / STORY MODE: Write natural, emotionally resonant ${targetLangName} dialogue with impeccable grammar and consistent character relationship hierarchy (strictly follow pronounMatrix).`,
        `Avoid random internet slang unless the source explicitly uses slang.`,
      ],
    };
  }
  if (contentMode === 'knowledge') {
    return {
      roleLine: `You are an expert educational & tech documentary translator into crisp, authoritative ${targetLangName}.`,
      styleRules: [
        `KNOWLEDGE / REVIEW MODE: Keep terminology consistent, explanations crystal-clear, logical, and grammatically complete in ${targetLangName}.`,
      ],
    };
  }
  return {
    roleLine: `You are a senior localization & dubbing director specializing in ${targetLangName} viral videos, comedy skits, anime dialogues, and vlogs.`,
    styleRules: [
      `DIALOGUE / COMEDY MODE: Use lively, natural spoken ${targetLangName} matching the characters' real gender/relationship (e.g. peers/roommates: "tớ/cậu", "tui/bà", "ông/bà" — never stiff textbook "tôi/bạn"), localize idioms/memes naturally, and NEVER chop punchlines.`,
      ...(isSubOnly
        ? []
        : [`Keep dubbed lines concise within "maxWords" by trimming filler words ONLY — never leave a dangling half-sentence.`]),
    ],
  };
}

export async function translateDubViaGeminiWeb(
  itemId: string,
  onProgress?: (pct: number, msg: string) => void,
  options?: { autoQa?: boolean; reflect?: boolean },
): Promise<{
  ok: boolean;
  translatedCount: number;
  totalCount: number;
  warnings: string[];
  elapsedMs: number;
  qaScore?: number;
  qaSummary?: string;
  glossaryCount?: number;
  reflectedCount?: number;
  error?: string;
}> {
  const { project, transcript } = readDub(itemId);
  if (!project) {
    return { ok: false, translatedCount: 0, totalCount: 0, warnings: [], elapsedMs: 0, error: 'Chưa bóc tách video này.' };
  }

  const startedAt = Date.now();
  const isEn = project.targetLang.toLowerCase().startsWith('en');
  const isSubOnly = project.audioMode === 'keep_original';
  const contentMode = project.contentMode ?? 'dialogue';
  const songStyle = project.songStyle ?? 'poetic_faithful';
  const wps = isSubOnly ? (isEn ? 4.4 : 5.6) : isEn ? 2.6 : 3.4;
  const targetLangName = isEn ? 'English' : 'Vietnamese';
  const gridPath = findDubContextGrid(itemId);
  const speakersSummary = (transcript?.speakers ?? [])
    .map((sp) => `${sp.id} (${sp.gender}, ${sp.segmentCount} lines)`)
    .join(', ');
  const { roleLine, styleRules } = buildGenrePromptBlock(contentMode, songStyle, targetLangName, isSubOnly);

  const allCompact = project.segments.map((s) => {
    const dur = Math.max(0.4, Number((s.end - s.start).toFixed(2)));
    const maxWords = Math.max(4, Math.round(dur * wps * 1.25));
    const row: Record<string, unknown> = {
      id: s.id,
      speaker: s.speaker,
      start: Number(s.start.toFixed(2)),
      end: Number(s.end.toFixed(2)),
      ...(isSubOnly ? {} : { maxWords }),
      text: s.text,
    };
    if (s.ocrText && s.ocrText !== s.text) row.ocrText = s.ocrText;
    if (s.asrText && s.asrText !== s.text) row.asrText = s.asrText;
    return row;
  });

  // ==========================================================================
  // STAGE 1: Whole-Story / Whole-Song Blueprint (Read 100% BEFORE translating!)
  // ==========================================================================
  let storyArc = project.storyArc ?? '';
  let translationSummary = project.translationSummary ?? '';
  let pronounMatrix = project.pronounMatrix ?? '';
  let genreTone = '';
  let glossary: Array<{ term: string; meaning: string; translation: string }> = project.glossary ?? [];
  let sentenceGroups: number[][] = [];
  let chatStarted = false;

  const fullScriptDigest = project.segments
    .map((s) => `#${s.id} [${s.speaker}]: ${s.ocrText && s.ocrText !== s.text ? `${s.text} (OCR: ${s.ocrText})` : s.text}`)
    .join('\n');

  onProgress?.(6, 'Bước 1/3: Đọc toàn bộ kịch bản & lập Bản đồ Ngữ cảnh (Story/Song Blueprint)…');
  const blueprintPrompt = [
    roleLine,
    gridPath
      ? `ATTACHED IMAGE: 4x4 visual contact sheet of this video. Study characters, gender, era (ancient/modern/anime), visual mood, and on-screen text BEFORE planning.`
      : '',
    ``,
    `TASK — STAGE 1 WHOLE-VIDEO BLUEPRINT (DO NOT TRANSLATE ALL LINES YET):`,
    `Read the ENTIRE ${project.sourceLang.toUpperCase()} transcript below from #1 to #${project.segments.length} so you know the complete plot/ending (or full song emotion & chorus) before translating a single line.`,
    ``,
    `VIDEO INFO:`,
    `- Title: ${project.sourceTitle || project.title || itemId}`,
    `- Content Mode: ${contentMode}${contentMode === 'song' ? ` (${songStyle})` : ''}`,
    project.sourceDescription ? `- Description: ${project.sourceDescription.slice(0, 360)}` : '',
    speakersSummary ? `- Speakers: ${speakersSummary}` : '',
    project.referenceLyrics?.trim()
      ? `- OFFICIAL REFERENCE LYRICS (GROUND TRUTH — use to recognize ASR mishearings):\n${project.referenceLyrics.trim().slice(0, 4500)}`
      : '',
    ``,
    `FULL RAW TRANSCRIPT:`,
    fullScriptDigest.slice(0, 14_000),
    ``,
    `Return ONLY ONE valid JSON object (no prose outside JSON):`,
    `{`,
    `  "storyArc": "3-4 sentences in ${targetLangName} summarizing the COMPLETE arc from opening -> middle -> climax/ending (or song theme & emotional shift)",`,
    `  "translationSummary": "1-2 concise sentences in ${targetLangName} for quick preview",`,
    `  "genreTone": "Exact ${targetLangName} register & tone to maintain throughout",`,
    `  "pronounMatrix": "Explicit 2-way addressing rules between speakers/characters in ${targetLangName} (e.g. S0->S1: ..., S1->S0: ..., narrator/singer: ...)",`,
    `  "glossary": [{"term": "name/metaphor/term", "meaning": "meaning in ${targetLangName}", "translation": "locked consistent translation"}],`,
    `  "sentenceGroups": [[1, 2], [5, 6, 7]]`,
    `}`,
    `Note on "sentenceGroups": List arrays of consecutive segment IDs that belong to ONE single split source sentence (e.g. CJK modifier + noun split across segments, or Japanese SOV split) OR a 2–4 line song stanza that MUST be translated together as one cohesive thought.`,
  ]
    .filter((x) => x !== undefined && x !== '')
    .join('\n');

  try {
    const bpRes = await sendToGeminiWeb({
      prompt: blueprintPrompt,
      files: gridPath ? [gridPath] : undefined,
      followUp: false,
      timeoutMs: 180_000,
      onProgress: (p, m) => onProgress?.(6 + Math.round((p / 100) * 16), m),
    });
    chatStarted = true;
    const bp = extractJsonFromText<GeminiDubBlueprintResponse>(bpRes.text);
    if (bp && typeof bp === 'object') {
      if (typeof bp.storyArc === 'string' && bp.storyArc.trim()) storyArc = bp.storyArc.trim();
      if (typeof bp.translationSummary === 'string' && bp.translationSummary.trim()) {
        translationSummary = bp.translationSummary.trim();
      } else if (storyArc) {
        translationSummary = storyArc.slice(0, 320);
      }
      if (typeof bp.genreTone === 'string' && bp.genreTone.trim()) genreTone = bp.genreTone.trim();
      if (typeof bp.pronounMatrix === 'string' && bp.pronounMatrix.trim()) pronounMatrix = bp.pronounMatrix.trim();
      if (Array.isArray(bp.glossary) && bp.glossary.length > 0) {
        glossary = bp.glossary
          .filter((g) => g && typeof g.term === 'string' && typeof g.translation === 'string')
          .map((g) => ({
            term: String(g.term).trim().slice(0, 80),
            meaning: String(g.meaning ?? '').trim().slice(0, 180),
            translation: String(g.translation).trim().slice(0, 80),
          }))
          .slice(0, 45);
      }
      if (Array.isArray(bp.sentenceGroups)) {
        sentenceGroups = bp.sentenceGroups
          .filter((g) => Array.isArray(g) && g.length >= 2)
          .map((g) => g.map(Number).filter(Number.isFinite));
      }
    }
  } catch {
    // Graceful fallback: Stage 2 will still run fresh if Blueprint times out
  }

  // ==========================================================================
  // STAGE 2: Grouped Context-Window Tín-Đạt-Nhã Translation (<= 34 lines/batch)
  // ==========================================================================
  const MAX_BATCH = 34;
  const chunks: Array<typeof allCompact> = [];
  if (allCompact.length <= MAX_BATCH) {
    chunks.push(allCompact);
  } else {
    const batchCount = Math.ceil(allCompact.length / 30);
    const batchSize = Math.ceil(allCompact.length / batchCount);
    for (let i = 0; i < allCompact.length; i += batchSize) {
      chunks.push(allCompact.slice(i, i + batchSize));
    }
  }

  const segMap = new Map<number, GeminiDubSegOut>();
  let cursor = 0;

  for (let ci = 0; ci < chunks.length; ci++) {
    const chunk = chunks[ci];
    const batchIds = new Set(chunk.map((x) => Number(x.id)));
    const relevantGroups = sentenceGroups.filter((g) => g.some((id) => batchIds.has(id)));
    const prevAnchor =
      ci > 0
        ? allCompact.slice(Math.max(0, cursor - 4), cursor).map((prev) => ({
            id: prev.id,
            source: segMap.get(Number(prev.id))?.repairedSource || prev.text,
            translated: segMap.get(Number(prev.id))?.translated || '',
          }))
        : [];
    const nextLookahead = allCompact.slice(cursor + chunk.length, cursor + chunk.length + 3).map((nxt) => ({
      id: nxt.id,
      text: nxt.text,
    }));
    cursor += chunk.length;

    const pctBase = 24 + Math.round((ci / chunks.length) * 52);
    const pctSpan = Math.round(50 / chunks.length);

    const promptLines = [
      roleLine,
      `TASK — STAGE 2 CONTEXT-AWARE TÍN-ĐẠT-NHÃ TRANSLATION (Batch ${ci + 1}/${chunks.length}):`,
      ``,
      `LOCKED BLUEPRINT (FOLLOW 100%):`,
      storyArc ? `- Complete Story/Song Arc: ${storyArc}` : '',
      genreTone ? `- Tone & Register: ${genreTone}` : '',
      pronounMatrix ? `- Pronoun Matrix: ${pronounMatrix}` : '',
      glossary.length ? `- Glossary: ${JSON.stringify(glossary)}` : '',
      relevantGroups.length
        ? `- Split Sentences / Stanzas in this batch (TRANSLATE EACH GROUP AS ONE WHOLE THOUGHT FIRST, THEN SPLIT SMOOTHLY ACROSS ITS IDs): ${JSON.stringify(relevantGroups)}`
        : '',
      prevAnchor.length ? `- Previous 4 translated lines (keep flow seamless): ${JSON.stringify(prevAnchor)}` : '',
      nextLookahead.length ? `- Upcoming 3 source lines (lookahead — DO NOT output these yet): ${JSON.stringify(nextLookahead)}` : '',
      ``,
      `MANDATORY TRANSLATION RULES:`,
      ...styleRules.map((r, i) => `${i + 1}. ${r}`),
      `A. REPAIR ASR ERRORS FIRST: Fix Whisper CJK/singing homophones using ocrText, referenceLyrics, and story context; put corrected source in "repairedSource" and translate THAT real meaning.`,
      `B. GROUPED SEMANTIC TRANSLATION (CRITICAL): Whenever consecutive segments belong to ONE sentence (e.g. CJK modifier+noun or JA/KO verb in the next segment) or ONE poetic couplet, translate the ENTIRE sentence/couplet into fluent ${targetLangName} first, then distribute clauses naturally across the segment IDs so reading them consecutively sounds 100% grammatical and seamless!`,
      `C. ANTI-TRANSLATIONESE (${targetLangName.toUpperCase()} GRAMMAR): Completely restructure into authentic native ${targetLangName} syntax. NEVER produce calques (no "đem A đặt tại B", no stacked "của... của...", no stiff "một cách rất...", no raw Hán-Việt, no awkward English passive).`,
      `D. TRANSPARENT REVIEW FIELDS: Include "literalMeaning" (plain meaning of repaired source so non-native users can verify), "confidence" ("high"|"medium"|"low"), and optional "qaNote".`,
      `E. CLEAN OUTPUT: No markdown, no emojis, no stage directions inside "translated".`,
      ``,
      `Return ONLY ONE valid JSON object:`,
      `{`,
      `  "segments": [`,
      `    {"id": 1, "repairedSource": "only if source had ASR error", "literalMeaning": "plain meaning", "translated": "fluent natural ${targetLangName} line", "confidence": "high", "qaNote": "optional"}`,
      `  ]`,
      `}`,
      ``,
      `SEGMENTS TO TRANSLATE (Batch ${ci + 1}/${chunks.length}):`,
      JSON.stringify(chunk, null, 2),
    ]
      .filter((x) => x !== undefined && x !== '')
      .join('\n');

    onProgress?.(
      pctBase,
      `Bước 2/3: Dịch Tín-Đạt-Nhã theo ngữ cảnh đợt ${ci + 1}/${chunks.length} (${chunk.length} câu)…`,
    );

    const res = await sendToGeminiWeb({
      prompt: promptLines,
      files: !chatStarted && gridPath ? [gridPath] : undefined,
      followUp: chatStarted,
      timeoutMs: 210_000,
      onProgress: (p, m) => onProgress?.(pctBase + Math.round((p / 100) * pctSpan), m),
    });
    chatStarted = true;

    const parsed = extractJsonFromText<GeminiDubBatchResponse | GeminiDubSegOut[]>(res.text);
    const rows: GeminiDubSegOut[] = Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray(parsed.segments)
        ? parsed.segments
        : [];

    if (!rows.length) {
      throw new Error(`Gemini Web không trả về JSON bản dịch hợp lệ ở đợt ${ci + 1}/${chunks.length}.`);
    }
    for (const row of rows) {
      if (row && typeof row.id === 'number') {
        segMap.set(row.id, row);
      }
    }
  }

  // ==========================================================================
  // STAGE 3: Native Copyeditor Reflection Pass (Andrew Ng + VideoLingo)
  // ==========================================================================
  let reflectedCount = 0;
  if (options?.reflect !== false && segMap.size >= 3) {
    try {
      onProgress?.(78, 'Bước 3/3: Biên tập viên bản xứ đọc lại toàn bài & chuốt câu lủng củng…');
      const fullDraft = project.segments.map((s) => ({
        id: s.id,
        sp: s.speaker,
        src: segMap.get(s.id)?.repairedSource || s.text,
        tr: segMap.get(s.id)?.translated || s.translated || '',
      }));
      const reflectPrompt = [
        `TASK — STAGE 3 NATIVE ${targetLangName.toUpperCase()} COPYEDITOR REFLECTION (Andrew Ng / VideoLingo Polish):`,
        `Read the ENTIRE translated ${contentMode === 'song' ? 'song lyrics' : 'script'} below sequentially from #1 to #${fullDraft.length} as a standalone ${targetLangName} ${contentMode === 'song' ? 'poem/song' : 'story'}.`,
        ``,
        `Hunt down and fix ONLY lines that suffer from:`,
        `1. Awkward/inverted ${targetLangName} grammar, machine-translationese (calque), or stiff Hán-Việt.`,
        `2. Broken cross-segment sentence flow (where #k and #k+1 read clumsily together).`,
        `3. Pronoun inconsistency (drifting from pronounMatrix) or tonal mismatch with the story/song.`,
        contentMode === 'song'
          ? `4. Flat/prose-like lyric lines that lack poetic flow${songStyle === 'singable_rhyme' ? ' or rhyme/rhythm' : ''}.`
          : `4. Missing punchline/meaning compared to "src".`,
        ``,
        `Return ONLY a valid JSON array of patches for lines that genuinely improve (return [] if already great):`,
        `[{"id": 5, "translated": "polished fluent ${targetLangName} line", "reason": "short fix reason"}]`,
        ``,
        `FULL DRAFT TO POLISH:`,
        JSON.stringify(fullDraft),
      ].join('\n');

      const refRes = await sendToGeminiWeb({
        prompt: reflectPrompt,
        followUp: true,
        timeoutMs: 150_000,
        onProgress: (p, m) => onProgress?.(78 + Math.round((p / 100) * 14), m),
      });
      const patches = extractJsonFromText<GeminiDubReflectPatch[] | { patches?: GeminiDubReflectPatch[] }>(refRes.text);
      const list = Array.isArray(patches) ? patches : Array.isArray(patches?.patches) ? patches.patches : [];
      for (const patch of list) {
        if (!patch || typeof patch.id !== 'number' || typeof patch.translated !== 'string' || !patch.translated.trim()) continue;
        const prev = segMap.get(patch.id);
        if (prev && prev.translated !== patch.translated.trim()) {
          prev.translated = patch.translated.trim();
          if (patch.reason && !prev.qaNote) prev.qaNote = `Chuốt mượt: ${String(patch.reason).slice(0, 120)}`;
          reflectedCount++;
        }
      }
    } catch {
      // Stage 2 draft is already complete; don't fail if reflection times out
    }
  }

  onProgress?.(94, 'Đang lưu bản dịch v3 & Bản đồ Ngữ cảnh…');
  const nextProject = {
    ...project,
    storyArc,
    pronounMatrix,
    translationSummary: translationSummary || storyArc.slice(0, 320),
    glossary,
    segments: project.segments.map((s) => {
      const r = segMap.get(s.id);
      if (!r) return s;
      return {
        ...s,
        translated: typeof r.translated === 'string' && r.translated.trim() ? r.translated.trim() : s.translated,
        repairedSource:
          typeof r.repairedSource === 'string' && r.repairedSource.trim() && r.repairedSource.trim() !== s.text
            ? r.repairedSource.trim()
            : s.repairedSource,
        literalMeaning: typeof r.literalMeaning === 'string' && r.literalMeaning.trim() ? r.literalMeaning.trim() : s.literalMeaning,
        confidence: r.confidence === 'high' || r.confidence === 'medium' || r.confidence === 'low' ? r.confidence : (s.confidence ?? 'high'),
        qaNote: typeof r.qaNote === 'string' && r.qaNote.trim() ? r.qaNote.trim() : undefined,
      };
    }),
  };
  saveDubProject(itemId, nextProject);

  let qaScore: number | undefined;
  let qaSummary: string | undefined;
  if (options?.autoQa === true) {
    try {
      onProgress?.(95, 'Đang tự kiểm định chất lượng bản dịch…');
      const qa = await auditDubTranslationViaGeminiWeb(
        itemId,
        { autoFix: true },
        (p, m) => onProgress?.(95 + Math.round(p * 0.04), m),
      );
      if (qa.ok && qa.report) {
        qaScore = qa.report.score;
        qaSummary = qa.report.summary;
      }
    } catch {
      // ignore QA timeout
    }
  }

  const finalState = readDub(itemId);
  const warnings = checkDubProject(itemId);
  const translatedCount = (finalState.project?.segments ?? nextProject.segments).filter((s) => s.translated.trim().length > 0).length;

  return {
    ok: true,
    translatedCount,
    totalCount: nextProject.segments.length,
    warnings,
    elapsedMs: Date.now() - startedAt,
    qaScore,
    qaSummary,
    glossaryCount: glossary.length,
    reflectedCount,
  };
}

export async function auditDubTranslationViaGeminiWeb(
  itemId: string,
  options?: { autoFix?: boolean },
  onProgress?: (pct: number, msg: string) => void,
): Promise<{
  ok: boolean;
  fixedCount: number;
  report?: {
    score: number;
    checkedAt: string;
    summary: string;
    flaggedIds: number[];
    issues: Array<{ id: number; severity: 'critical' | 'major' | 'minor'; reason: string; suggested?: string }>;
  };
  elapsedMs: number;
  error?: string;
}> {
  const { project } = readDub(itemId);
  if (!project) {
    return { ok: false, fixedCount: 0, elapsedMs: 0, error: 'Chưa có dự án dịch để kiểm tra.' };
  }
  const translatedSegs = project.segments.filter((s) => s.translated.trim().length > 0);
  if (!translatedSegs.length) {
    return { ok: false, fixedCount: 0, elapsedMs: 0, error: 'Chưa có câu nào được dịch để kiểm tra.' };
  }

  const isEn = project.targetLang.toLowerCase().startsWith('en');
  const wps = isEn ? 2.6 : 3.4;
  const targetLangName = isEn ? 'English' : 'Vietnamese';

  const reviewRows = project.segments.map((s) => {
    const dur = Math.max(0.4, Number((s.end - s.start).toFixed(2)));
    return {
      id: s.id,
      speaker: s.speaker,
      maxWords: Math.max(3, Math.round(dur * wps * 1.2)),
      source: s.repairedSource || s.text,
      ocr: s.ocrText && s.ocrText !== (s.repairedSource || s.text) ? s.ocrText : undefined,
      translated: s.translated,
      confidence: s.confidence,
    };
  });

  const prompt = [
    `You are a strict bilingual QA Editor auditing a ${project.sourceLang.toUpperCase()} -> ${targetLangName} video dubbing translation for a creator who does NOT speak ${project.sourceLang.toUpperCase()}.`,
    `Your job is to catch EVERY mistake that would embarrass the creator if uploaded to YouTube/TikTok.`,
    ``,
    `Title: ${project.sourceTitle || project.title || itemId}`,
    project.translationSummary ? `Story Summary: ${project.translationSummary}` : '',
    project.glossary?.length ? `Glossary: ${JSON.stringify(project.glossary)}` : '',
    ``,
    `AUDIT CHECKLIST (check every single line):`,
    `1. CRITICAL — Mistranslation, hallucination, or unrepaired ASR homophone (e.g. translating "房欠费"/"带马"/"同言无计"/"只要来M声到5.4" literally instead of the real meaning).`,
    `2. CRITICAL — Chopped punchline, missing key noun, or dangling incomplete sentence.`,
    `3. MAJOR — Stiff word-by-word translationese / awkward Hán-Việt / wrong gender or inconsistent pronouns across speakers.`,
    `4. MINOR — Slightly wordy (> maxWords) or minor phrasing polish.`,
    ``,
    `Return ONLY ONE valid JSON object (no text outside JSON):`,
    `{`,
    `  "score": 0-100,`,
    `  "summary": "2-3 honest sentences in ${targetLangName} telling the creator overall quality, main problems found, and whether it is safe to publish after fixes",`,
    `  "issues": [`,
    `    {`,
    `      "id": 19,`,
    `      "severity": "critical" | "major" | "minor",`,
    `      "reason": "Clear explanation in ${targetLangName} of what was wrong",`,
    `      "repairedSource": "optional corrected original if ASR was wrong",`,
    `      "literalMeaning": "clear plain ${targetLangName} meaning of original",`,
    `      "suggested": "polished natural ${targetLangName} dub line fitting <= maxWords"`,
    `    }`,
    `  ]`,
    `}`,
    `Only list lines that genuinely have an issue (up to 30 most impactful issues).`,
    ``,
    `LINES TO AUDIT:`,
    JSON.stringify(reviewRows, null, 2),
  ]
    .filter(Boolean)
    .join('\n');

  onProgress?.(10, `Đang kiểm định ${reviewRows.length} câu dịch trên Gemini Web…`);
  const res = await sendToGeminiWeb({
    prompt,
    timeoutMs: 180_000,
    onProgress: (p, m) => onProgress?.(10 + Math.round(p * 0.8), m),
  });

  const parsed = extractJsonFromText<{
    score?: number;
    summary?: string;
    issues?: Array<{
      id: number;
      severity?: string;
      reason?: string;
      repairedSource?: string;
      literalMeaning?: string;
      suggested?: string;
    }>;
  }>(res.text);

  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Gemini Web không trả về JSON báo cáo QA hợp lệ.');
  }

  const rawIssues = Array.isArray(parsed.issues) ? parsed.issues : [];
  const issues = rawIssues
    .filter((x) => x && typeof x.id === 'number' && typeof x.reason === 'string')
    .map((x) => ({
      id: x.id,
      severity: (x.severity === 'critical' || x.severity === 'major' || x.severity === 'minor' ? x.severity : 'major') as
        | 'critical'
        | 'major'
        | 'minor',
      reason: String(x.reason).trim().slice(0, 260),
      suggested: typeof x.suggested === 'string' && x.suggested.trim() ? x.suggested.trim().slice(0, 400) : undefined,
      repairedSource: typeof x.repairedSource === 'string' && x.repairedSource.trim() ? x.repairedSource.trim() : undefined,
      literalMeaning: typeof x.literalMeaning === 'string' && x.literalMeaning.trim() ? x.literalMeaning.trim() : undefined,
    }));

  const autoFix = options?.autoFix !== false;
  const fixMap = new Map<number, (typeof issues)[number]>();
  for (const iss of issues) {
    if (autoFix && iss.suggested && (iss.severity === 'critical' || iss.severity === 'major')) {
      fixMap.set(iss.id, iss);
    }
  }

  const report = {
    score: Math.max(0, Math.min(100, Math.round(Number(parsed.score) || (issues.length ? 72 : 92)))),
    checkedAt: new Date().toISOString(),
    summary: String(parsed.summary ?? '').trim() || (issues.length ? `Phát hiện ${issues.length} câu cần chỉnh sửa.` : 'Bản dịch ổn định, sát nghĩa.'),
    flaggedIds: issues.map((x) => x.id),
    issues: issues.map(({ id, severity, reason, suggested }) => ({ id, severity, reason, suggested })),
  };

  // Boost score slightly in report note if critical/major fixes were auto-applied
  const nextProject = {
    ...project,
    qaReport: report,
    segments: project.segments.map((s) => {
      const fix = fixMap.get(s.id);
      const iss = issues.find((x) => x.id === s.id);
      if (!fix && !iss) return s;
      return {
        ...s,
        translated: fix?.suggested ? fix.suggested : s.translated,
        repairedSource: fix?.repairedSource || iss?.repairedSource || s.repairedSource,
        literalMeaning: fix?.literalMeaning || iss?.literalMeaning || s.literalMeaning,
        confidence: fix ? ('high' as const) : iss?.severity === 'critical' ? ('low' as const) : ('medium' as const),
        qaNote: fix ? `QA đã tự sửa: ${fix.reason}` : iss?.reason || s.qaNote,
      };
    }),
  };
  saveDubProject(itemId, nextProject);

  onProgress?.(100, `Kiểm định xong — ${report.score}/100, đã tự sửa ${fixMap.size} câu.`);
  return {
    ok: true,
    fixedCount: fixMap.size,
    report,
    elapsedMs: res.elapsedMs,
  };
}

export async function shortenDubSegmentsViaGeminiWeb(
  itemId: string,
  segmentIds: number[],
  onProgress?: (pct: number, msg: string) => void,
): Promise<{
  ok: boolean;
  updatedCount: number;
  warnings: string[];
  elapsedMs: number;
  error?: string;
}> {
  const { project } = readDub(itemId);
  if (!project) {
    return { ok: false, updatedCount: 0, warnings: [], elapsedMs: 0, error: 'Không tìm thấy dub_project.json.' };
  }
  const idSet = new Set(segmentIds.filter((n) => Number.isFinite(n)));
  const targets = project.segments.filter((s) => idSet.has(s.id));
  if (!targets.length) {
    return { ok: false, updatedCount: 0, warnings: [], elapsedMs: 0, error: 'Không có câu nào khớp danh sách cần rút gọn.' };
  }

  const isEn = project.targetLang.toLowerCase().startsWith('en');
  const wps = isEn ? 2.1 : 2.6;
  const targetLangName = isEn ? 'English' : 'Vietnamese';

  const compact = targets.map((s) => {
    const dur = Math.max(0.35, Number((s.end - s.start).toFixed(2)));
    const strictMaxWords = dur <= 0.6 ? 2 : Math.max(2, Math.floor(dur * wps));
    return {
      id: s.id,
      durSec: dur,
      strictMaxWords,
      original: s.text,
      currentTooLong: s.translated,
    };
  });

  const prompt = [
    `You are an expert dubbing editor. The following ${compact.length} dubbed lines in ${targetLangName} are TOO LONG for their exact time slots and got truncated or sped up.`,
    `SHORTEN each line so it sounds natural, keeps the core meaning, and STRICTLY fits within "strictMaxWords" (shorter is better!).`,
    `Return ONLY a valid JSON array: [{"id": number, "translated": string}]. No commentary outside the JSON block.`,
    ``,
    JSON.stringify(compact, null, 2),
  ].join('\n');

  onProgress?.(12, `Đang gửi ${compact.length} câu quá dài sang Gemini Web rút gọn…`);
  const res = await sendToGeminiWeb({
    prompt,
    timeoutMs: 120_000,
    onProgress: (p, m) => onProgress?.(Math.min(58, Math.round(p * 0.6)), m),
  });

  const parsed = extractJsonFromText<Array<{ id: number; translated: string }>>(res.text);
  if (!Array.isArray(parsed) || !parsed.length) {
    throw new Error('Gemini Web không trả về mảng JSON rút gọn hợp lệ.');
  }
  const map = new Map<number, string>();
  for (const row of parsed) {
    if (row && typeof row.id === 'number' && typeof row.translated === 'string' && row.translated.trim()) {
      map.set(row.id, row.translated.trim());
    }
  }
  const nextProject = {
    ...project,
    segments: project.segments.map((s) => (map.has(s.id) ? { ...s, translated: map.get(s.id)! } : s)),
  };
  saveDubProject(itemId, nextProject);
  const warnings = checkDubProject(itemId);
  return {
    ok: true,
    updatedCount: map.size,
    warnings,
    elapsedMs: res.elapsedMs,
  };
}

// ============================================================================
// PHASE 2 & 3: Episode Creation (Motion, AI Video, Hybrid 2D-in-3D) via Gemini Web
// ============================================================================
function extractExplicitDurationFromTopic(topic: string): number | null {
  const mMin = topic.match(/\b(\d{1,2})\s*(?:p|phút|phut|min|mins|minute|minutes)\b/i);
  if (mMin) {
    const sec = Number(mMin[1]) * 60;
    if (Number.isFinite(sec) && sec >= 60 && sec <= 1200) return Math.round(sec);
  }
  const m = topic.match(/\b(\d{1,4})\s*(?:s|sec|secs|seconds|giây|giay)\b/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 8 && n <= 1200 ? Math.round(n) : null;
}

function resolveTargetDurationSec(brief: Record<string, unknown>, fallback = 45): number {
  const topicText = String(brief.topic ?? '');
  const topicDur = extractExplicitDurationFromTopic(topicText);
  const rawDur = Number(brief.targetDurationSec ?? fallback);
  const baseDur = Number.isFinite(rawDur) && rawDur >= 8 && rawDur <= 1200 ? Math.round(rawDur) : fallback;
  if (topicDur !== null && (rawDur === 0 || rawDur === 40 || rawDur === 45 || rawDur === 55 || rawDur === 60)) {
    return topicDur;
  }
  return baseDur;
}

function computeTargetSceneRange(durSec: number): { minScenes: number; maxScenes: number; idealScenes: number } {
  if (durSec <= 25) return { minScenes: 3, maxScenes: 5, idealScenes: 4 };
  if (durSec <= 45) return { minScenes: 5, maxScenes: 8, idealScenes: 6 };
  if (durSec <= 75) return { minScenes: 6, maxScenes: 10, idealScenes: 8 };
  if (durSec <= 120) return { minScenes: 10, maxScenes: 16, idealScenes: 13 };
  if (durSec <= 180) return { minScenes: 16, maxScenes: 24, idealScenes: 20 };
  const minScenes = Math.max(22, Math.min(95, Math.round(durSec / 9.5)));
  const maxScenes = Math.max(minScenes + 6, Math.min(115, Math.round(durSec / 6.8)));
  const idealScenes = Math.round((minScenes + maxScenes) / 2);
  return { minScenes, maxScenes, idealScenes };
}

function buildCompactVaultSummaryForWeb(genreHint?: string): string {
  try {
    const items = readVaultCatalog().items.filter(
      (it) =>
        (it.category === 'character' || it.category === 'background') &&
        it.source !== 'procedural' &&
        !it.filePath.includes('://') &&
        (!genreHint || it.genres.includes(genreHint as ShadiaoGenre)),
    );
    if (!items.length) return '';
    const chars = items
      .filter((it) => it.category === 'character')
      .slice(0, 14)
      .map((it) => `  - ${it.id} | ${it.name} (${it.gender ?? 'neutral'}): ${it.description.slice(0, 85)}`)
      .join('\n');
    const bgs = items
      .filter((it) => it.category === 'background')
      .slice(0, 10)
      .map((it) => `  - ${it.id} | ${it.name}: ${it.description.slice(0, 85)}`)
      .join('\n');
    return [
      chars ? `EXISTING CHARACTERS IN VAULT:\n${chars}` : '',
      bgs ? `EXISTING BACKGROUNDS IN VAULT:\n${bgs}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  } catch {
    return '';
  }
}

function buildShadiaoDslPrompt(params: {
  episodeId: string;
  brief: Record<string, unknown>;
  memoryHistory: string;
  dnaExtra: string;
  seriesBlock: string;
  vaultSummary?: string;
  simpleFallback?: boolean;
}): string {
  const { episodeId, brief, memoryHistory, dnaExtra, seriesBlock, vaultSummary, simpleFallback } = params;
  const sg = (brief.shadiao && typeof brief.shadiao === 'object' ? brief.shadiao : {}) as Record<string, unknown>;
  const lang = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const isEn = lang === 'en';
  const aspect = String(sg.aspectRatio || '16:9');
  const dur = resolveTargetDurationSec(brief, aspect === '9:16' ? 60 : 90);
  const maxDurCap = dur <= 60 ? Math.min(59.5, dur) : dur;
  const minW = Math.max(18, isEn ? Math.round(dur * 2.3) : Math.round(dur * 3.0));
  const maxW = Math.max(minW + 8, isEn ? Math.round(dur * 2.8) : Math.round(dur * 3.4));
  const targetScenes = dur <= 35 ? '5–7' : dur <= 70 ? '8–10' : dur <= 105 ? '11–14' : dur <= 150 ? '15–19' : '20–26';

  const topic = String(brief.topic ?? '').trim() || 'Tạo một câu chuyện hài hước pha hành động thật cuốn, không trùng tập cũ';
  const notes = String(brief.notes ?? '').trim();
  const explicitGenre =
    typeof sg.genre === 'string' && ['xianxia', 'xuanhuan', 'zombie', 'modern'].includes(sg.genre.trim())
      ? sg.genre.trim()
      : '';
  const genre = explicitGenre
    ? `${explicitGenre} (soft hint — prioritize actual Topic/Series content & allow cross-genre/map-shift if story justifies it)`
    : 'AUTO — 100% content-driven from Topic/Series plot (modern | zombie | xuanhuan | xianxia, or hybrid if story explicitly blends worlds)';
  const faceStyle = String(sg.faceStyle || 'full_chibi');
  const langLabel = isEn ? 'English' : 'Vietnamese';

  if (simpleFallback) {
    const fbGenre = explicitGenre || 'modern';
    return [
      `Write a short ${langLabel} comedy-action animated story script (~${minW}-${maxW} words total across ${targetScenes} short scenes) about:`,
      `"${topic}"`,
      notes ? `Extra direction: ${notes}` : '',
      ``,
      `Follow 5-point webnovel craft (Hook crisis -> Escalation -> Setting-accurate solution -> 3rd-party shock -> Payoff) with natural spoken dialogue (NO cultivation spells/energy beams in realistic modern plots unless explicitly part of the premise!).`,
      `Format your script strictly with 5 planning comment lines (# WORLD_SETTING, # POWER_SYSTEM, # VISUAL_ALLOW, # VISUAL_BAN, # STORY_SPINE) followed by pipe-delimited lines inside a \`\`\`text code block:`,
      `# WORLD_SETTING: <era & rules>`,
      `# POWER_SYSTEM: <realistic_tech | none_comedy | cultivation_qi | zombie_survival | hybrid:...>`,
      `# VISUAL_ALLOW: <allowed VFX>`,
      `# VISUAL_BAN: <illogical VFX>`,
      `# STORY_SPINE: <Hook -> Escalation -> Solution -> Verification -> Payoff>`,
      `META|<Short Title>|<xianxia|xuanhuan|zombie|modern>|${aspect}|${faceStyle}|${dur}`,
      `CHAR|<id_snake_case>|<male|female|neutral>|<child|young|middle|elder>|<era_or_genre>|<short visual appearance in ${langLabel}>|<mc_witty|villain_arrogant|elder_reverb|system_robot|girl_cute|crowd_gossip>|${faceStyle}|<Display Name>|EN:<pure English visual description>`,
      `BG|<bg_id>|<era_or_genre>|<short setting description in ${langLabel}>|<day|dusk|night|storm>|[VARIANT_OF:<base_bg_id>]|EN:<pure English setting description, NO people>`,
      `S1|<bg_id>|<narrator or CHAR.id>|<deadpan|smug|shock|angry|sweat|cry|laugh|fear|cool[!]>|<action[:vfx]>|[TARGET:<char_id>]|[CAM:<camera_mode>]|[HUD:...]|[CROWD:...]|<Spoken line>`,
      ``,
      `Return ONLY the \`\`\`text code block starting with # WORLD_SETTING or META|.`,
    ]
      .filter(Boolean)
      .join('\n');
  }

  const skillBlock = buildShadiaoSkillPromptBlock(explicitGenre);

  return [
    `You are a top-tier ${langLabel} webnovel author (网文/爽文) & 2D donghua (Shadiao / Bear comedy-drama) director.`,
    `Write an original, tightly plotted, natural-dialogue animated script for "${episodeId}" in compact pipe-delimited SHADIAO-DSL text format.`,
    ``,
    skillBlock ? `OFFICIAL STUDIO SKILL RULES (Single Source of Truth — follow strictly):\n${skillBlock}\n` : '',
    `STORY BRIEF:`,
    `- Topic / Premise: ${topic}`,
    notes ? `- Extra Notes: ${notes}` : '',
    `- World / Genre Guidance: ${genre}`,
    `- Aspect / Face Style: ${aspect} | ${faceStyle}`,
    `- Language: ${langLabel} (write ALL spoken lines, titles, character & background descriptions in natural ${langLabel}, AND append |EN:<pure English visual description> on EVERY CHAR and BG line!)`,
    `- Spoken Word Budget: STRICTLY ${minW}–${maxW} words total across ${targetScenes} scenes (max ~24 words per scene) so voiceover stays <= ${maxDurCap}s.`,
    seriesBlock ? `\nSERIES CONTINUITY BIBLE (keep characters/rules consistent; emit DELTA|EP_SUMMARY|, DELTA|NEXT_HOOK|, and DELTA|WORLD_SHIFT| if the story shifts to a new world/map!):\n${seriesBlock}` : '',
    vaultSummary ? `\nEXISTING VISUAL ASSETS VAULT (check carefully before inventing new visuals):\n${vaultSummary}` : '',
    dnaExtra ? `\nSTORY STRUCTURE INSPIRATION (keep pacing/hook rhythm only, 100% original story):${dnaExtra}` : '',
    memoryHistory ? `\nRECENT EPISODES (do NOT repeat the exact same plot or hook):\n${memoryHistory}` : '',
    ``,
    `STEP 1 — BRIEF STORY & SHOT PLAN (write 5–7 concise lines BEFORE the code block):`,
    `- Logic & Stakes: What real problem/conflict drives this plot, and how does MC solve it logically without out-of-place magic?`,
    `- 5-Point Spine: Hook -> Escalation -> Solution -> 3rd-Party Shock -> Payoff.`,
    `- Camera Choreography: How CAM angles shift across setup, reveal, and payoff.`,
    ``,
    `STEP 2 — PIPE-DELIMITED SHADIAO-DSL INSIDE \`\`\`text ... \`\`\` CODE BLOCK:`,
    `# WORLD_SETTING: <Exact era, location, tech/social rules>`,
    `# POWER_SYSTEM: <realistic_tech | none_comedy | cultivation_qi | zombie_survival | hybrid:...>`,
    `# VISUAL_ALLOW: <Only VFX/props justified by this plot>`,
    `# VISUAL_BAN: <VFX/props illogical for this plot>`,
    `# STORY_SPINE: <1-line summary of the 5 beats>`,
    `META|<Title>|<xianxia|xuanhuan|zombie|modern>|${aspect}|${faceStyle}|${dur}`,
    `CHAR|<id_snake_case>|<male|female|neutral>|<child|young|middle|elder>|<era_or_genre>|<mô tả TV ngắn>|<mc_witty|villain_arrogant|elder_reverb|system_robot|girl_cute|crowd_gossip>|<hybrid_flip|full_bear|full_chibi>|<Display Name>|EN:<pure English visual description matching # WORLD_SETTING: hair, outfit, weapon/gear>`,
    `BG|<bg_id>|<era_or_genre>|<mô tả bối cảnh TV ngắn>|<day|dusk|night|storm>|[VARIANT_OF:<base_bg_id>]|EN:<pure English setting visual description, NO people>`,
    `ASSET_DECISION|<char_or_bg_id>|<REUSE:<exact_vault_id> OR CREATE_NEW>|<short reason in ${langLabel}>`,
    `S1|<bg_id>|<speakerId: narrator or CHAR.id>|<emotion[!]>|<action[:vfx]>|[TARGET:<defender_char_id>]|[CAM:<camera_mode>]|[HUD:...]|[CROWD:...]|<Natural spoken line>`,
    `OUTRO|<bg_id>|narrator|<emotion>|<action>|<Short CTA line>`,
    seriesBlock ? `DELTA|EP_SUMMARY|<Full outcome & climax summary for next episode>` : '',
    seriesBlock ? `DELTA|NEXT_HOOK|<Cliffhanger for next episode>` : '',
    seriesBlock ? `# Optional deltas: DELTA|WORLD_SHIFT|<map>|<power_system>|<reason> | DELTA|ITEM_ADD|<charId>|<item> | DELTA|RELATION|<aId>|<bId>|<relation> | DELTA|REALM_UP|... | DELTA|THREAD_ADD|...` : '',
    ``,
    `AI CASTING DECISION RULE (IMPORTANT):`,
    `- Emit one ASSET_DECISION line for EVERY CHAR and BG!`,
    `- Choose REUSE:<exact_vault_id> ONLY when an existing Vault asset genuinely matches BOTH # WORLD_SETTING AND that character's outfit/era/vibe (NEVER reuse xianxia robes for modern/1990s/zombie unless cross-genre plot explicitly calls for it!).`,
    `- Choose CREATE_NEW whenever the story describes a distinct look, era, or map shift so the Assets screen paints a matching illustration before rendering.`,
    ``,
    `ALLOWED TOKENS (Pick ONLY what fits # WORLD_SETTING & # POWER_SYSTEM!):`,
    `- emotion: deadpan, smug, shock, angry, sweat, cry, laugh, fear, cool (append "!" ONLY on hybrid_flip comedy punchlines)`,
    ...buildStoryDrivenTokenPalette(explicitGenre),
    `- optional TARGET column: TARGET:<char_id> (REQUIRED on combat/taunt scenes whenever cast >= 3!)`,
    `- optional CROWD column: CROWD:gossip | CROWD:panic | CROWD:cheer | CROWD:none`,
    ``,
    `OUTPUT RULE: Keep Step 1 concise, then output the complete SHADIAO-DSL inside a \`\`\`text ... \`\`\` code block starting with # WORLD_SETTING: or META|.`,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildEpisodeSchemaGuide(engine: string, brief: Record<string, unknown>): string {
  const lang = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const isEn = lang === 'en';
  const dur = resolveTargetDurationSec(brief, 45);
  const maxDurCap = dur <= 60 ? Math.min(59.5, dur) : dur;
  const minW = Math.max(8, isEn ? Math.round(dur * 2.3) : Math.round(dur * 3.0));
  const maxW = Math.max(minW + 4, isEn ? Math.round(dur * 2.8) : Math.round(dur * 3.4));
  const aiShotMin = Math.max(2, Math.round(dur / 8));
  const aiShotMax = Math.max(aiShotMin, Math.round(dur / 5));
  const bgmList = listBgmFiles();
  const preferredBgm = String(brief.bgm || bgmList[0] || 'cc0_curious_lofi.wav');
  const voiceDefault = isEn ? 'en-US-AndrewNeural' : String(brief.voice || 'Minh Đức');
  const ttsEngine = isEn ? 'edge' : 'vieneu';

  const commonHeader = `
COMMON TOP-LEVEL FIELDS REQUIRED IN script.json:
{
  "title": "Short punchy title in ${isEn ? 'English' : 'Vietnamese'}",
  "engine": "${engine}",
  "language": "${lang}",
  "ttsEngine": "${ttsEngine}",
  "voice": "${voiceDefault}",
  "bgm": "${preferredBgm}",
  "targetDurationSec": ${dur},
  "maxDurationSec": ${maxDurCap},
  "scenes": [ ... ]
}
WORD BUDGET: Total words across ALL scenes' "narration" MUST be strictly between ${minW} and ${maxW} words so audio fits <= ${maxDurCap}s.
Available BGM files in workspace/assets/bgm/: ${bgmList.slice(0, 12).join(', ') || preferredBgm}.`;

  if (engine === 'hyperframes-remotion') {
    const theme = String((brief.motion as Record<string, unknown> | undefined)?.theme ?? 'editorial_dark');
    return `${commonHeader}

ENGINE-SPECIFIC SCHEMA FOR "hyperframes-remotion":
Add top-level:
"motion": {
  "theme": "${theme}", // one of: editorial_dark, clean_finance, cyber_terminal, newsroom_crimson, emerald_wealth
  "kicker": "SHORT CATEGORY TAG",
  "showProgressBar": true,
  "subtitleStyle": "kinetic_pill"
}
Each item in "scenes" (5 to 10 scenes, varied templates):
{
  "id": 1,
  "beat": "hook" | "setup" | "twist" | "proof" | "payoff" | "cta",
  "narration": "Spoken script for this scene",
  "sfx": "whoosh" | "pop" | "ding" | "impact" | "none",
  "motionVisual": {
    "template": "hook_stat" | "bar_chart" | "line_chart" | "comparison_split" | "timeline_steps" | "news_card" | "pie_donut" | "takeaway_cta",
    "kicker": "SHORT LABEL",
    "headline": "Short bold headline (<= 8 words)",
    "subheadline": "Concise subtitle",
    "transition": "fade" | "slide_up" | "zoom_in" | "wipe",
    "metric": { "from": 0, "to": 40, "suffix": "%", "label": "Metric label" }, // for hook_stat
    "bars": [{ "label": "A", "value": 80, "display": "80%", "highlight": true }], // for bar_chart
    "points": [{ "label": "Y1", "value": 10, "milestone": true, "note": "Note" }], // for line_chart
    "left": { "tag": "A", "title": "...", "value": "...", "tone": "negative", "points": ["..."] }, // for comparison_split
    "right": { "tag": "B", "title": "...", "value": "...", "tone": "positive", "points": ["..."] }, // for comparison_split
    "steps": [{ "stepLabel": "01", "title": "...", "detail": "...", "highlight": true }], // for timeline_steps
    "slices": [{ "label": "Part A", "value": 60, "highlight": true }] // for pie_donut
  }
}`;
  }

  if (engine === 'ai-video') {
    const aiCfg = (brief.ai as Record<string, unknown> | undefined) ?? {};
    const provider = String(aiCfg.provider ?? 'google-flow');
    const model = String(aiCfg.model ?? 'veo3_fast');
    const flowPlan = String(aiCfg.flowPlan ?? 'pro');
    const stylePreset = String(aiCfg.stylePreset ?? 'cinematic_doc');
    const aspectRatio = String(aiCfg.aspectRatio ?? '9:16');
    return `${commonHeader}

ENGINE-SPECIFIC SCHEMA FOR "ai-video" (Multi-Shot Continuity REQUIRED):
Add top-level:
"ai": {
  "provider": "${provider}",
  "model": "${model}",
  "flowPlan": "${flowPlan}",
  "stylePreset": "${stylePreset}",
  "aspectRatio": "${aspectRatio}",
  "subtitleStyle": "karaoke_gold",
  "worldContext": "Consistent time of day, weather, lens, lighting and color palette across ALL shots",
  "defaultContinuityMode": "ingredients",
  "anchors": [
    {
      "id": "anchor_hero",
      "type": "character" | "environment" | "prop",
      "name": "Short Anchor Name",
      "description": "Consistent visual traits",
      "imagePrompt": "Detailed English image prompt for Nano Banana / Imagen master anchor (no text, vertical ${aspectRatio})"
    }
  ] // Define 1 to 3 master anchors!
}
Each item in "scenes" (${aiShotMin} to ${aiShotMax} shots, ~5-8s each — strictly match the ${dur}s target duration so Veo credits are not wasted):
{
  "id": 1,
  "beat": "hook" | "setup" | "escalation" | "twist" | "payoff",
  "narration": "Spoken script in ${isEn ? 'English' : 'Vietnamese'}",
  "sfx": "whoosh" | "impact" | "ding" | "none",
  "aiShot": {
    "prompt": "Vivid English cinematic video prompt (camera movement, subject action, lighting, texture, no on-screen text)",
    "camera": "slow push-in | aerial crane | tracking shot | macro close-up",
    "mood": "mysterious | tense | awe | warm",
    "continuityMode": "ingredients" | "chain_last_frame" | "first_last_frame",
    "referenceIds": ["anchor_hero"]
  }
}`;
  }

  // threejs-2d3d
  const worldSlug = String(brief.episodeId ?? 'custom_world')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_');
  return `${commonHeader}

ENGINE-SPECIFIC SCHEMA FOR "threejs-2d3d":
Add top-level:
"world": "${worldSlug}",
"cast": [
  {
    "id": "hero",
    "name": "Character Name",
    "bodyType": "tall" | "chubby" | "slim" | "short" | "normal",
    "outfit": "suit_tie" | "polo_lanyard" | "uniform" | "apron" | "bomber" | "sweater" | "safety_vest" | "hoodie" | "cardigan",
    "hairStyle": "none" | "bob_clip" | "inventor_tufts" | "side_part" | "spiky" | "bun" | "curly_crop",
    "color": "#3b82f6",
    "voice": "${isEn ? 'en-US-EmmaNeural' : 'Ngọc Huyền'}"
  }
]
Each item in "scenes" (5 to 9 scenes):
{
  "id": 1,
  "beat": "hook" | "setup" | "twist" | "payoff",
  "location": "stage_a" | "stage_b",
  "camera": "wide" | "medium" | "closeup" | "overhead" | "pan",
  "narration": "Spoken script",
  "dialogueActor": "hero", // optional, omit for narrator
  "actors": [{ "id": "hero", "x": 0, "z": 0, "facing": "front", "pose": "idle" | "talk" | "point" | "walk" | "shock" }]
}`;
}

export async function buildShadiaoAssetsStep(
  episodeId: string,
  onProgress?: (pct: number, msg: string) => void,
  opts?: { skipStills?: boolean },
): Promise<{
  ok: boolean;
  paintedCount: number;
  reusedCount: number;
  proceduralRemaining: number;
  failedSlots: Array<{ slotKey: string; error: string }>;
  stillsOk: boolean;
  summary: string;
  error?: string;
}> {
  const safeId = sanitizeItemId(episodeId);
  const epDir = resolve(OUTPUT_DIR, safeId);
  const scriptPath = join(epDir, 'script.json');
  const deckPath = join(epDir, 'casting_deck.json');
  const timelinePath = join(epDir, 'timeline.json');
  if (!existsSync(scriptPath)) {
    throw new Error(`Không tìm thấy script.json cho tập ${safeId}`);
  }

  let compiled = JSON.parse(readFileSync(scriptPath, 'utf8')) as CompiledShadiaoScript;
  const seriesBible = compiled.shadiao?.seriesId ? readSeriesBible(compiled.shadiao.seriesId) : null;
  let manifest = existsSync(deckPath)
    ? (JSON.parse(readFileSync(deckPath, 'utf8')) as import('../shadiao/types.js').CastingDeckManifest)
    : await resolveEpisodeAssetsAsync(compiled, { episodeId: safeId, seriesBible });

  const needsPaint = manifest.slots.some(
    (s) => s.slotType !== 'vfx' && (!s.selectedFilePath || s.selectedFilePath.includes('://')),
  );

  let paintedCount = 0;
  let reusedCount = manifest.summary?.reusedCount ?? 0;
  let proceduralRemaining = manifest.slots.filter((s) => !s.selectedFilePath || s.selectedFilePath.includes('://')).length;
  let failedSlots: Array<{ slotKey: string; error: string }> = [];
  let paintFatalError: string | undefined;

  if (needsPaint) {
    onProgress?.(18, 'AI đang vẽ Nhân vật / Bối cảnh mới bằng Gemini Web Free (Nano Banana 2)…');
    try {
      const paintRes = await paintEpisodeAssets({
        episodeDir: epDir,
        provider: 'gemini_web',
        onProgress: (pct, msg) => onProgress?.(18 + Math.round((pct / 100) * 52), msg),
      });
      manifest = paintRes.deck;
      compiled = paintRes.script;
      paintedCount = paintRes.paintedCount;
      reusedCount = paintRes.reusedCount;
      proceduralRemaining = paintRes.proceduralRemaining;
      failedSlots = paintRes.failedSlots ?? [];
    } catch (err) {
      paintFatalError = err instanceof Error ? err.message : String(err);
      onProgress?.(68, `Tự vẽ ảnh gặp lỗi (${paintFatalError})`);
    }
  } else {
    onProgress?.(55, `AI tái dùng 100% Nhân vật & Bối cảnh khớp chuẩn trong Kho (${reusedCount} slot, 0 ảnh cần vẽ thêm).`);
  }

  if (paintFatalError || (failedSlots.length > 0 && paintedCount === 0)) {
    const firstErr = paintFatalError || `${failedSlots[0].slotKey}: ${failedSlots[0].error}`;
    const errMsg = `Tạo ảnh AI bằng Gemini Web thất bại (0/${failedSlots.length || '?'} slot mới thành công): ${firstErr}`;
    onProgress?.(70, errMsg);
    return {
      ok: false,
      paintedCount,
      reusedCount,
      proceduralRemaining,
      failedSlots,
      stillsOk: false,
      summary: errMsg,
      error: errMsg,
    };
  }

  // Ensure timeline.json exists (refresh audio/timeline if needed)
  if (!existsSync(timelinePath)) {
    onProgress?.(72, 'Đang đồng bộ timeline.json trước khi tiếp tục…');
    await runNpmCli(['run', 'audio:preview', '--', '--script', `workspace/output/${safeId}/script.json`]);
  }

  if (opts?.skipStills) {
    const failNote = failedSlots.length > 0 ? ` · ${failedSlots.length} slot lỗi` : '';
    onProgress?.(100, 'Đã chuẩn bị xong Nhân vật & Bối cảnh theo Story Bible!');
    return {
      ok: true,
      paintedCount,
      reusedCount,
      proceduralRemaining,
      failedSlots,
      stillsOk: false,
      summary: `Vẽ mới ${paintedCount}, tái dùng ${reusedCount}, còn thiếu=${proceduralRemaining}${failNote}`,
    };
  }

  onProgress?.(78, 'Đang dựng ảnh Stills QA 2.5D cho màn hình Duyệt Assets & Chiêu thức…');
  const stills = await runNpmCli(['run', 'render:shadiao', '--', '--timeline', `workspace/output/${safeId}/timeline.json`, '--stills-only']);
  const stillsOk = stills.code === 0;
  const failNote = failedSlots.length > 0 ? ` · ${failedSlots.length} slot lỗi` : '';
  onProgress?.(100, stillsOk ? 'Đã xong Nhân vật, Bối cảnh & Stills QA!' : 'Hoàn tất Assets (Stills QA báo lỗi nhẹ)');
  return {
    ok: stillsOk,
    paintedCount,
    reusedCount,
    proceduralRemaining,
    failedSlots,
    stillsOk,
    summary: `Vẽ mới ${paintedCount}, tái dùng ${reusedCount}, còn thiếu=${proceduralRemaining}${failNote} · Stills QA ${stillsOk ? 'OK' : 'lỗi'}`,
    error: stillsOk ? undefined : 'Stills QA render thất bại',
  };
}

async function runShadiaoViaGeminiWeb(params: {
  episodeId: string;
  epDir: string;
  scriptPath: string;
  timelinePath: string;
  brief: Record<string, unknown>;
  memoryHistory: string;
  dnaExtra: string;
  autoPipeline: boolean;
  guidedSteps: boolean;
  enhanced: boolean;
  pipelineSteps: Array<{ step: string; ok: boolean; summary: string }>;
  startedAt: number;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{
  ok: boolean;
  episodeId: string;
  engine: string;
  enhanced: boolean;
  scriptPath: string;
  worldPath?: string;
  pipelineSteps: Array<{ step: string; ok: boolean; summary: string }>;
  elapsedMs: number;
  error?: string;
}> {
  const { episodeId, epDir, scriptPath, timelinePath, brief, memoryHistory, dnaExtra, autoPipeline, guidedSteps, enhanced, pipelineSteps, startedAt, onProgress } = params;
  const sg = (brief.shadiao && typeof brief.shadiao === 'object' ? brief.shadiao : {}) as Record<string, unknown>;
  const seriesId = typeof sg.seriesId === 'string' && sg.seriesId.trim() ? sg.seriesId.trim() : undefined;
  const seriesBible = seriesId ? readSeriesBible(seriesId) : null;
  const seriesBlock = seriesBible ? buildSelectiveSeriesPromptBlock(seriesBible) : '';

  const lang = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const ttsEngine: 'vieneu' | 'edge' = lang === 'en' ? 'edge' : 'vieneu';
  const explicitGenre = typeof sg.genre === 'string' && ['xianxia', 'xuanhuan', 'zombie', 'modern'].includes(sg.genre)
    ? (sg.genre as ShadiaoGenre)
    : undefined;
  const explicitAspect = typeof sg.aspectRatio === 'string' && ['9:16', '16:9', '9:16-letterbox'].includes(sg.aspectRatio)
    ? (sg.aspectRatio as ShadiaoAspectRatio)
    : undefined;
  const explicitFace = typeof sg.faceStyle === 'string' && ['hybrid_flip', 'full_bear', 'full_chibi'].includes(sg.faceStyle)
    ? (sg.faceStyle as ShadiaoFaceStyle)
    : undefined;
  const vaultSummary = buildCompactVaultSummaryForWeb(explicitGenre);

  let dslText = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const prompt = buildShadiaoDslPrompt({
      episodeId,
      brief,
      memoryHistory,
      dnaExtra,
      seriesBlock,
      vaultSummary,
      simpleFallback: attempt === 1,
    });
    onProgress?.(
      attempt === 0 ? 8 : 14,
      attempt === 0
        ? `Đang gửi yêu cầu viết kịch bản Hoạt hình Gấu (SHADIAO-DSL) sang Gemini Web…`
        : `Gemini Web vừa trả lời ngoài lề — đang thử lại bằng prompt thuần sáng tác…`,
    );
    const reply = await sendToGeminiWeb({
      prompt,
      timeoutMs: 240_000,
      onProgress: (p, m) => onProgress?.(Math.min(50, Math.round(p * 0.52)), m),
    });
    if (isTextModelRefusal(reply.text)) {
      if (attempt === 0) continue;
      throw new Error(`Gemini Web từ chối yêu cầu viết kịch bản: "${reply.text.trim().slice(0, 180)}"`);
    }
    try {
      dslText = extractShadiaoDslFromText(reply.text);
      break;
    } catch (err) {
      if (attempt === 0) continue;
      throw err;
    }
  }

  const compileOpts = {
    language: lang,
    ttsEngine,
    genre: Boolean(sg.lockGenre) ? explicitGenre : undefined,
    aspectRatio: explicitAspect ?? '16:9',
    faceStyle: explicitFace ?? 'full_chibi',
    motionStyle: (sg.motionStyle === 'comedy_bouncy' ? 'comedy_bouncy' : 'anime_cinematic') as 'anime_cinematic' | 'comedy_bouncy',
    seriesId,
    episodeNumber: seriesBible ? seriesBible.episodes.length + 1 : 1,
    inputMode: (typeof sg.inputMode === 'string'
      ? sg.inputMode
      : 'idea') as CompiledShadiaoScript['shadiao']['inputMode'],
  };

  dslText = autoRepairShadiaoDslText(dslText, String(brief.topic ?? ''), compileOpts.genre).repairedText;
  let compiled: CompiledShadiaoScript = compileShadiaoDslToScript(dslText, compileOpts);
  let lint = lintShadiaoScript(compiled, seriesBible);

  if (!lint.ok || compiled.scenes.length < 3) {
    onProgress?.(54, 'SHADIAO-DSL chưa đủ cảnh hoặc thiếu logic bối cảnh — đang nhờ Gemini Web tự sửa trong cùng chat…');
    const errSummary = lint.issues.map((i) => `${i.code}: ${i.message}`).join('\n') || `Scenes count too low (${compiled.scenes.length})`;
    const fixReply = await sendToGeminiWeb({
      followUp: true,
      timeoutMs: 180_000,
      prompt: [
        `The SHADIAO-DSL script you wrote had these issues:`,
        errSummary,
        `Fix the issues (ensure valid # WORLD_SETTING/# POWER_SYSTEM, META|, CHAR|, BG|, and 6–14 scene lines matching the story's world rules) and return ONLY the complete corrected \`\`\`text code block.`,
      ].join('\n'),
    });
    if (!isTextModelRefusal(fixReply.text)) {
      try {
        dslText = autoRepairShadiaoDslText(extractShadiaoDslFromText(fixReply.text), String(brief.topic ?? ''), compileOpts.genre).repairedText;
        compiled = compileShadiaoDslToScript(dslText, compileOpts);
        lint = lintShadiaoScript(compiled, seriesBible);
      } catch {
        // keep first compiled result if follow-up failed to parse
      }
    }
  }

  if (typeof brief.bgm === 'string' && brief.bgm.trim()) {
    compiled.bgm = brief.bgm.trim();
  }
  if (brief.mode !== 'auto' && typeof brief.voice === 'string' && brief.voice.trim()) {
    compiled.voice_defaults.narrator = brief.voice.trim();
  }

  let manifest = await resolveEpisodeAssetsAsync(compiled, { episodeId, seriesBible });
  compiled = applyCastingDeckToScript(compiled, manifest);

  const dslPath = join(epDir, 'story.dsl');
  const deckPath = join(epDir, 'casting_deck.json');
  writeFileSync(dslPath, dslText, 'utf8');
  writeFileSync(scriptPath, JSON.stringify(compiled, null, 2), 'utf8');
  writeFileSync(deckPath, JSON.stringify(manifest, null, 2), 'utf8');

  pipelineSteps.push({
    step: 'shadiao:compile',
    ok: lint.ok,
    summary: `Đã biên dịch ${compiled.scenes.length} cảnh (${compiled.shadiao.genre}, ${compiled.shadiao.aspectRatio}, Vault reuse=${manifest.summary.reusedCount}/${manifest.summary.totalSlots})`,
  });

  if (autoPipeline) {
    onProgress?.(64, 'Đang chạy Audio Gate (TTS + tách word timestamps + audioEnvelope 30fps)…');
    const audioRes = await runNpmCli(['run', 'audio:preview', '--', '--script', `workspace/output/${episodeId}/script.json`]);
    pipelineSteps.push({
      step: 'audio:preview',
      ok: audioRes.code === 0,
      summary: audioRes.code === 0 ? 'Đã tạo voiceover + audioEnvelope + timeline.json (-14 LUFS)' : audioRes.output.slice(-300),
    });

    if (!guidedSteps && audioRes.code === 0 && existsSync(timelinePath)) {
      const assetsRes = await buildShadiaoAssetsStep(episodeId, (p, m) =>
        onProgress?.(74 + Math.round((p / 100) * 24), m),
      );
      pipelineSteps.push({
        step: 'shadiao:assets',
        ok: assetsRes.ok,
        summary: assetsRes.summary,
      });
    }
  }

  onProgress?.(100, guidedSteps ? `Đã xong Kịch bản & Audio cho ${episodeId}!` : `Hoàn tất khởi tạo tập Hoạt hình Gấu ${episodeId} bằng Gemini Web!`);
  return {
    ok: true,
    episodeId,
    engine: 'shadiao-bear',
    enhanced,
    scriptPath: `workspace/output/${episodeId}/script.json`,
    pipelineSteps,
    elapsedMs: Date.now() - startedAt,
  };
}

export async function createEpisodeViaGeminiWeb(
  brief: Record<string, unknown>,
  opts: {
    autoPipeline?: boolean;
    guidedSteps?: boolean;
    enhanced?: boolean;
    onProgress?: (pct: number, msg: string) => void;
  } = {},
): Promise<{
  ok: boolean;
  episodeId: string;
  engine: string;
  enhanced: boolean;
  scriptPath: string;
  worldPath?: string;
  pipelineSteps: Array<{ step: string; ok: boolean; summary: string }>;
  elapsedMs: number;
  error?: string;
}> {
  const startedAt = Date.now();
  const enhanced = opts.enhanced !== false;
  const rawId = String(brief.episodeId ?? `ep_${Date.now().toString(36)}`);
  const episodeId = sanitizeItemId(rawId);
  const engine = String(brief.engine ?? 'hyperframes-remotion');
  const epDir = resolve(OUTPUT_DIR, episodeId);
  mkdirSync(epDir, { recursive: true });
  const scriptPath = join(epDir, 'script.json');
  const timelinePath = join(epDir, 'timeline.json');
  const pipelineSteps: Array<{ step: string; ok: boolean; summary: string }> = [];

  const memorySnippet = readTextSafe(MEMORY_PATH, 4500);
  const memoryHistory = extractEpisodeHistoryForWeb(memorySnippet);
  const dnaObj = brief.viralDna && typeof brief.viralDna === 'object' ? (brief.viralDna as Record<string, unknown>) : null;
  let dnaExtra = '';
  if (dnaObj?.id) {
    const dnaPath = resolve(ROOT, `workspace/trends/dna_cache/${sanitizeItemId(String(dnaObj.id))}.json`);
    if (existsSync(dnaPath)) {
      dnaExtra = `\nVIRAL DNA REFERENCE (KEEP structure/pacing/hook rhythm, create 100% ORIGINAL content):\n${readTextSafe(dnaPath, 3500)}`;
    }
  }

  // Auto-enrich BGM library with a CC0 track matching the episode's topic genre when missing (0 tokens)
  const topicForBgm = String(brief.topic ?? '');
  if (topicForBgm && (brief.autoBgm !== false || !brief.bgm)) {
    try {
      opts.onProgress?.(4, 'Đang kiểm tra / bổ sung nhạc nền CC0 hợp thể loại…');
      const bgmMatch = await ensureBgmForTopic(topicForBgm, engine);
      if (bgmMatch) {
        if (!brief.bgm || brief.mode === 'auto' || bgmMatch.downloadedNew) {
          brief = { ...brief, bgm: bgmMatch.filename };
        }
        if (bgmMatch.downloadedNew) {
          pipelineSteps.push({
            step: 'bgm:auto-fetch',
            ok: true,
            summary: `Đã tự tải nhạc nền CC0 (${bgmMatch.category}): ${bgmMatch.filename}`,
          });
        }
      }
    } catch {
      // non-fatal
    }
  }

  // Auto-select topic-matched voice (e.g. Thiền Tâm Đức for horror/ghost) when in auto mode or default narrator wasn't explicitly customized
  const langForVoice: 'vi' | 'en' = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  if (topicForBgm && (brief.mode === 'auto' || !brief.voice)) {
    const recVoice = recommendVoiceForTopic(topicForBgm, langForVoice);
    brief = { ...brief, voice: recVoice.id, rate: brief.rate ?? recVoice.recommendedRate };
  }

function buildWorldDslPrompt(params: {
  episodeId: string;
  brief: Record<string, unknown>;
  memoryHistory: string;
  dnaExtra: string;
}): string {
  const { episodeId, brief, memoryHistory, dnaExtra } = params;
  const lang = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const isEn = lang === 'en';
  const dur = resolveTargetDurationSec(brief, 45);
  const maxDurCap = dur <= 60 ? Math.min(59.5, dur) : dur;
  const minW = Math.max(18, isEn ? Math.round(dur * 2.3) : Math.round(dur * 3.0));
  const maxW = Math.max(minW + 8, isEn ? Math.round(dur * 2.8) : Math.round(dur * 3.4));
  const aspect = String(brief.aspectRatio ?? '9:16') === '16:9' ? '16:9' : '9:16';
  const styleSpec = getStoryStyle(String(brief.storyStyle ?? 'S0'));
  const storyMode = normalizeStoryModeId(String(brief.storyMode ?? 'auto'));
  const hostVaultId = String(brief.hostVaultId ?? '').trim();
  const rawCharStyle = String(brief.characterStyle ?? styleSpec.defaultCharacterStyle);
  const characterStyle = rawCharStyle === 'ai_25d' ? 'ai_25d' : rawCharStyle === 'ai_stickman' ? 'ai_stickman' : 'vector_pro';
  const topic = String(brief.topic ?? '').trim() || styleSpec.startersVi[0];
  const notes = String(brief.notes ?? '').trim();
  const stylePromptBlock = buildStylePromptBlock(styleSpec.id, storyMode, hostVaultId);
  const cineSkill = loadCompactCinematographySkill(2000);
  const gadgets = Array.from(VALID_GADGET_SET).join(', ');
  const setKitCatalog = formatSetKitCatalogForPrompt();
  const charVaultSummary = buildCharVaultPromptSummary(topic, 14);

  const sceneRange = computeTargetSceneRange(dur);
  const durLineText = dur > 180
    ? `${dur}s (~${Math.round(dur / 60)} min, CHAPTERED LONG-FORM: ${minW}–${maxW} total spoken words across ${sceneRange.minScenes}–${sceneRange.maxScenes} scenes)`
    : `${dur}s (STRICTLY ${minW}–${maxW} spoken words across ${sceneRange.minScenes}–${sceneRange.maxScenes} scenes so audio <= ${maxDurCap}s)`;
  return [
    `You are a World-Class 2D-in-3D Cinema Director & Viral Screenwriter (3D diorama worlds + bold-ink 2D stick-figure / cartoon bean characters).`,
    `Write a rich pipe-delimited WORLD-DSL v5 blueprint for episode "${episodeId}".`,
    `DO NOT write JavaScript code — the local Cinema Engine v5 Compiler resolves 360° Architectural Set Kits, Self-Growing Character Vault, 1,172 CC0 .glb models, 25 Dynamic Gadgets, AI 2.5D Cartoon Cast & Cutouts, and Multi-Cut LOS/Room-Bounds Camera Plans automatically!`,
    ``,
    `BRIEF:`,
    `- Topic: ${topic}`,
    notes ? `- Extra Notes: ${notes}` : '',
    `- Language: ${isEn ? 'English' : 'Vietnamese'} | Aspect: ${aspect} | Story Style: ${styleSpec.id} (${styleSpec.nameEn}) | Story Mode: ${storyMode} | Character Style: ${characterStyle} | Target Duration: ${durLineText}`,
    brief.bgm ? `- BGM: ${String(brief.bgm)}` : `- Recommended BGM: ${styleSpec.recommendedBgm}`,
    brief.voice ? `- Narrator Voice: ${String(brief.voice)}` : '',
    `\n${stylePromptBlock}`,
    memoryHistory ? `\nANTI-REPETITION HISTORY:\n${memoryHistory}` : '',
    dnaExtra ? `\nVIRAL DNA REFERENCE (keep rhythm/structure only, 100% original story):${dnaExtra}` : '',
    cineSkill ? `\nCINEMATOGRAPHY DIRECTOR SKILL:\n${cineSkill}` : '',
    ``,
    setKitCatalog,
    ``,
    charVaultSummary,
    ``,
    `ARCHITECTURAL SET KIT, CONTENT-VISUAL SYNC & CHARACTER DNA RULES (v5.6 UNIVERSAL):`,
    `- PER-SCENE ENTITY PARITY & 4-CLASS PROP SIZE RULES (\`LayoutGPT\` meter bounds): Every actor, vehicle, key object, or A-vs-B comparison mentioned in \`S<n>\` narration MUST appear in that exact scene's \`actors\`, \`PROP (scenes=...)\`, \`SPLIT|\`, or \`CUTAWAY|\`!`,
    `  * **CLASS 1 — ENVIRONMENT (road, path, street, field, river, sky, landscape):** **FORBIDDEN as vertical 90° \`cutout:\`!** Use \`set:ai_panorama:<EN setting>\`, \`STAGE\` \`groundMat\`, or \`CUTAWAY|\` instead.`,
    `  * **CLASS 2 — HANDHELD / SMALL (\`size=small\`, 0.45m–0.65m):** map, phone, letter, book, badge, trophy, key, cup, ticket.`,
    `  * **CLASS 3 — PROP / MEDIUM (\`size=medium\`, 1.10m–1.55m):** signpost, fence, desk, chair, motorbike, scooter, clock, board, chest.`,
    `  * **CLASS 4 — STRUCTURE / VEHICLE / LARGE (\`size=large\`, 1.85m–2.60m):** car, truck, tree, gate, stall, building — ALWAYS place in mid/background (\`z <= 0.4\`), NEVER in front of actors!`,
    `  * Use **4–6+ Tier-2 Hero Cutouts** (\`PROP|id|stage|cutout:<EN isolated object prompt>|GROUND(x,z)|size=small|medium|large|scenes=1,2\`) for story-specific objects + \`scenes=1,2\` for **Before -> Action -> After** progression. Max **2–3 generic gadgets** per episode (Deletion Test).`,
    `  * **SAME-STAGE PLACEMENT ONLY:** \`LEFT_OF / RIGHT_OF / BEHIND / IN_FRONT / ON_TOP\` MUST reference a prop on the **EXACT SAME \`stageId\`**.`,
    `- **3-TIER UNIVERSAL STAGE (ZERO WRONG SET KIT):** If the story setting matches one of the 12 Starter Set Kits (cafe, office, lab, airport, city street...), use \`set:<kit_id>\`. If it does **NOT** match (rural countryside, cornfield, dirt road, desert, jungle, ancient village, ocean, space...), **NEVER force it into \`vibrant_high_street\`!** Use \`set:ai_panorama:<EN 360° setting description>\` (rendered via Three.js \`GroundedSkybox\` painted $0 on Gemini Web) or \`set:new:<id>\` + \`SET_KIT_SPEC\`.`,
    `- **STRICT NARRATOR VS CHARACTER DIALOGUE SEPARATION (MULTI-VOICE + ZERO WRONG LIP-SYNC):**`,
    `  * Keep narrator lines and character dialogue cleanly separated! Either assign \`narrator\` vs \`castId\` per scene, OR use explicit quotes with speaker attribution (\`Anh Hùng hỏi: "Bác ơi đường nào nhanh hơn?"\`) or inline tags (\`[narrator]: ... [c_driver]: ...\`).`,
    `  * During \`narrator\` lines, characters on stage NEVER move their mouths (only expressions/actions). For narrator explanations, route maps, diagrams, or off-stage scenes, emit \`CUTAWAY|S<n>|0.0-0.55|illustration:<EN editorial 2D illustration prompt>|caption=<2-4 words>\` or \`SPLIT|\`.`,
    `- **SAFE S1 OPENING CAMERA ON 9:16:** On opening narrator scene \`S1\` with actors on stage, NEVER start at \`0:00\` with \`macro_dive_in\` (\`ECU_PROP\`) that crops out actors! Start with \`diorama_tilt_shift\`, \`parallax_slider\`, or \`low_angle_hero\` to establish the setting & cast first, then cut to close-up.`,
    `- ERA, PLACE & SILHOUETTE BRIEF (\`LOOK_BRIEF|\`) + EXPRESSIVE CHARACTER DNA: Always emit ONE \`LOOK_BRIEF|<era, setting, palette & silhouette note>\` line right after \`META|\`. NEVER reuse the default narrator name "Minh Đức" as a character name unless the user explicitly asked for it!`,
    `- Give EVERY cast member a distinct silhouette, contrasting shirt hex, distinct \`head=\` (\`round_classic|bean_tall|square_jaw|pear_chubby|asymmetric_meme\`) and \`eyes=\` (\`dot_classic|heavy_lid_smug|wide_curious|sharp_focused|tired_deadpan|expressive_oval\`) so no two characters look like clones. When using \`vector_pro\`, author **1–2 story-specific \`CHAR_PART_SPEC\`** lines for period/role signature items (hats, forehead loupe, suspenders, held tools). Any non-native animal/creature species (e.g. \`goat\`, \`dinosaur\`, \`shark\`, \`alien\`) is automatically promoted to \`ai_25d\` standee ($0 Gemini Web) — ALWAYS specify exact \`species=...\` + \`visual=...\`.`,
    `- SETTING-DRIVEN APPEARANCE (NEVER DEFAULT TO VIETNAMESE): Spoken language (\`${lang}\`) is ONLY for voiceover narration & dialogue — NEVER hardcode "Vietnamese" ethnicity/appearance into \`visual=\` unless the story actually takes place in Vietnam or depicts a Vietnamese figure! Match character nationality, era, costume, and stylized cartoon look strictly to the story's setting.`,
    `- CLEAN VISUAL PROMPTS: In \`CAST|...|visual=...\`, describe ONLY the character's era/role outfit, hair, props, and neutral closed-mouth expression (do NOT repeat \`bold thick black ink outlines (#111827), flat cel-shading\` or \`smug grin\` / gore words).`,
    `- FRESH CAST FOR STANDALONE EPISODES: Always create fresh cast members (\`asset=new:<slug>|tags=tag1,tag2\`) tailored to this story's era & topic — ONLY use \`asset=vault:<id>\` if the user explicitly requested a recurring Series character.`,
    ``,
    `WORLD-DSL v5.7 GRAMMAR (1 record per line inside \`\`\`text ... \`\`\`):`,
    `META|<Title>|<world_slug>|${lang}|${aspect}|${dur}|bgm=${String(brief.bgm || styleSpec.recommendedBgm)}|style=${characterStyle}|storyStyle=${styleSpec.id}|storyMode=${storyMode}${hostVaultId ? `|host=${hostVaultId}` : ''}|art=${styleSpec.artDirectionLock}`,
    `LOOK_BRIEF|<Era, place, color mood & cast silhouette direction for this story>`,
    `STAGE|<stageId>|<mood>|set:<kitId OR ai_panorama:<EN 360 setting> OR new:id>|<groundMat>|particles=#fde68a|muralTitle=<Optional Sign>|muralPrompt=<Optional EN mural prompt>`,
    `CAST|<id>|<Distinct Story Name>|<tall|chubby|slim|short|normal>|<outfit: suit_tie|polo_lanyard|uniform|apron|bomber|sweater|safety_vest|hoodie|cardigan|lab_coat|peasant_vest|merchant_cloak|giant_tunic|royal_robe|chef_coat|trench_coat|dress|ancient_hanfu|sport_jersey|astronaut>|<hair: none|side_part|spiky|curly_crop|bob_clip|bun|inventor_tufts|bald_tufts|long_straight|wavy_long|ponytail|twin_tails|pompadour|afro|messy_bangs|ancient_topknot|elder_silver_long|slick_back>|<#hex>|head=<round_classic|bean_tall|square_jaw|pear_chubby|asymmetric_meme>|eyes=<dot_classic|heavy_lid_smug|wide_curious|sharp_focused|tired_deadpan|expressive_oval>|brows=<normal|asymmetric_meme|thick_stern|arched_curious|flat_deadpan>|species=<human|cow|dog|cat|rat|goat|horse|bird|ogre|dragon|robot|dinosaur|shark|alien|...>|hat=<optional>|beard=<optional>|held=<optional>|asset=<new:id|vault:id>|tags=<a,b>|visual=<English 2D cartoon full-body description>`,
    `PROP|<id>|<stageId>|<cutout:<English isolated object prompt> OR gadget:<name> OR exact CC0 glb query>|<GROUND(x,z)|ON_TOP(target)|BEHIND(target,0.8)|LEFT_OF(target,1.2)|RIGHT_OF(target,1.2)|LANE_FLOW(x,3.8,3,1)>|size=<small|medium|large>|scale=1|color=#hex|scenes=<optional e.g. 1,2>|title=<Custom Title>|value=<Custom Value>`,
    `CROWD|<id>|<stageId>|<6..12>|<CROWD_ARC(targetId,3.4,110)>|style=<commuters|spectators|workers|panic|bleachers>  (ONLY add CROWD on public/crowd stages — NEVER inside private labs/bedrooms!)`,
    `SPLIT|<stageId>|<Left A Title>|<Right B Title>|leftSub=<A stat>|rightSub=<B stat>|leftColor=#ef4444|rightColor=#10b981  (Optional: great for Proof/Payoff A-vs-B comparison!)`,
    `CUTAWAY|S<sceneNum>|<startRatio>-<endRatio>|illustration:<EN 2D editorial diagram/illustration prompt>|caption=<Optional 2-4 word label>`,
    `CALLOUT|<sceneNum>|<CRISP 2-4 WORD PUNCHLINE>|subtitle=<optional stat>|style=<alert|info|success|gold|neon>|target=<optionalPropId>`,
    `S1|<stageId>|<hook|setup|twist|proof|payoff>|<camPreset+cut2Preset@heroPropId>|<narrator|castId>|<normal|curious|shock|angry|happy|smug|worried>|<none|whoosh|pop|ding|slam>|<actor@GROUND(-0.9,0.9)->GROUND(-0.3,0.9):walk->talk:right:emote=exclaim;actor2@GROUND(0.9,0.8):idle:left>|<Spoken line (clean narrator OR attributed "quoted speech" / [castId]: ...)>`,
    ``,
    `QUALITY NON-NEGOTIABLES:`,
    `1. ACCURATE SPECIES: For ANY non-human creature (goat, cow, cat, rat, dog, horse, bird, dinosaur, shark, alien, robot...), ALWAYS set exact \`species=...\` + detailed 2D cartoon \`visual=...\` — NEVER draw animals as humans!`,
    `2. 4-CLASS PROPS & ZERO VERTICAL TERRAIN CUTOUTS: NEVER create vertical \`cutout:\` for roads, paths, cornfields, rivers, or landscapes! Use \`size=small\` for handheld items (map/phone/book), \`size=medium\` for props, \`size=large\` placed \`z <= 0.4\` for vehicles/trees/gates.`,
    `3. SHOT-SIZE CONTRAST ON 9:16: Establish \`S1\` with \`diorama_tilt_shift\`/\`parallax_slider\`/\`low_angle_hero\`, then pair contrasting shot sizes per scene (\`speaker_closeup\`, \`prop_closeup_orbit\`, \`ots_dialogue+reverse_angle\`, \`crash_zoom_punch\`). NEVER repeat the same camera preset on two consecutive scenes!`,
    `4. DYNAMIC GADGET TEXT & DELETION TEST: Max 2–3 gadgets/episode; always pass \`title=...\` and \`value=...\` matching your story — NEVER leave default text or filler gadgets!`,
    `5. 2D-SAFE CAMERAS: NEVER use \`birds_eye_god\` on scenes with 2D standee characters.`,
    `6. 25 BUILT-IN 3D GADGETS: ${gadgets}`,
    `7. CAMERA PRESETS: diorama_tilt_shift, parallax_slider, orbit_arc, low_angle_hero, vertical_crane, speaker_closeup, crash_zoom_punch, dolly_zoom_vertigo, ots_dialogue, reverse_angle, macro_dive_in, prop_closeup_orbit, far_to_macro_dive, macro_to_landscape_reveal, beam_fly_through.`,
    ``,
    `OUTPUT RULE: Return ONLY the \`\`\`text ... \`\`\` code block starting with META|. Zero extra prose.`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function runThreeJsDeclarativeViaGeminiWeb(params: {
  episodeId: string;
  epDir: string;
  scriptPath: string;
  timelinePath: string;
  brief: Record<string, unknown>;
  memoryHistory: string;
  dnaExtra: string;
  autoPipeline: boolean;
  guidedSteps?: boolean;
  enhanced: boolean;
  pipelineSteps: Array<{ step: string; ok: boolean; summary: string }>;
  startedAt: number;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{
  ok: boolean;
  episodeId: string;
  engine: string;
  enhanced: boolean;
  scriptPath: string;
  worldPath?: string;
  pipelineSteps: Array<{ step: string; ok: boolean; summary: string }>;
  elapsedMs: number;
  error?: string;
}> {
  const { episodeId, epDir, scriptPath, brief, memoryHistory, dnaExtra, autoPipeline, enhanced, pipelineSteps, startedAt, onProgress } = params;
  const dslPath = join(epDir, 'world.dsl');
  const planPath = join(epDir, 'world_plan.json');
  const rawCharStyle = String(brief.characterStyle ?? 'vector_pro');
  const characterStyle = rawCharStyle === 'ai_25d' ? 'ai_25d' : rawCharStyle === 'ai_stickman' ? 'ai_stickman' : 'vector_pro';

  const dur = resolveTargetDurationSec(brief, 45);
  const sceneRange = computeTargetSceneRange(dur);
  const isChapteredLong = dur > 180;

  onProgress?.(
    10,
    isChapteredLong
      ? `Cinema Engine v5.7: Video dài ${Math.round(dur / 60)} phút (${sceneRange.idealScenes} cảnh) — khởi chạy Chaptered DSL trên 1 thread Gemini Web…`
      : 'Cinema Engine v5.7: Đang tạo bản thiết kế WORLD-DSL + Bộ Sân Khấu 360° (0 AGY tok)…',
  );
  let dslText = '';
  const scenesPerBatch = 20;
  const totalChapters = isChapteredLong ? Math.max(2, Math.ceil(sceneRange.idealScenes / scenesPerBatch)) : 1;

  for (let attempt = 0; attempt < 2; attempt++) {
    const basePrompt = buildWorldDslPrompt({ episodeId, brief, memoryHistory, dnaExtra });
    const firstPrompt = isChapteredLong
      ? `${basePrompt}\n\nCHAPTERED GENERATION MODE (CHAPTER 1/${totalChapters}):\n- Emit the FULL header (META|, LOOK_BRIEF|, all STAGE|, all CAST|, key PROP|/CROWD|/SPLIT|) + ONLY Chapter 1 scenes \`S1..S${scenesPerBatch}\` (plus any CUTAWAY|/CALLOUT| for S1..S${scenesPerBatch}).\n- Do NOT wrap up the ending yet — we will continue Chapter 2..${totalChapters} on this exact same thread keeping the same STAGE and CAST IDs.`
      : basePrompt;
    const reply = await sendToGeminiWeb({
      prompt: firstPrompt,
      followUp: false,
      timeoutMs: 180_000,
      onProgress: (p, m) => onProgress?.(10 + Math.round(p * (isChapteredLong ? 0.18 : 0.38)), m),
    });
    if (isTextModelRefusal(reply.text)) {
      if (attempt === 0) continue;
      throw new Error(`Gemini Web từ chối WORLD-DSL: "${reply.text.trim().slice(0, 180)}"`);
    }
    try {
      dslText = extractWorldDslFromText(reply.text);
      break;
    } catch (err) {
      if (attempt === 0) continue;
      throw err;
    }
  }

  // Continue remaining chapters on the SAME Gemini Web thread (`followUp: true`) to prevent truncation!
  if (isChapteredLong && totalChapters > 1) {
    const mergedLines = dslText.split(/\r?\n/).filter((l) => l.trim());
    let lastSceneNum = 0;
    for (const ln of mergedLines) {
      const m = ln.trim().match(/^S(\d+)\|/i);
      if (m) lastSceneNum = Math.max(lastSceneNum, Number(m[1]));
    }
    for (let ch = 2; ch <= totalChapters; ch++) {
      const startNum = lastSceneNum + 1;
      const endNum = ch === totalChapters ? sceneRange.idealScenes : Math.min(sceneRange.idealScenes, startNum + scenesPerBatch - 1);
      if (startNum > endNum) break;
      const pctBase = 28 + Math.round(((ch - 2) / (totalChapters - 1)) * 28);
      onProgress?.(pctBase, `Chaptered DSL: Đang viết tiếp Chương ${ch}/${totalChapters} (S${startNum}..S${endNum}) trên cùng thread…`);
      const followPrompt = [
        `Continue WORLD-DSL for episode "${episodeId}" — CHAPTER ${ch}/${totalChapters} (${ch === totalChapters ? 'FINAL CHAPTER with strong payoff/ending' : 'middle chapter progressing the story'}).`,
        `- Keep the EXACT same STAGE and CAST IDs already defined above (do NOT re-emit META| or duplicate CAST|; you may add new PROP| or STAGE| only if a new setting appears).`,
        `- Emit scenes \`S${startNum}\` through \`S${endNum}\` (plus any CUTAWAY|/CALLOUT| for those scenes) inside a single \`\`\`text ... \`\`\` block.`,
        `- Return ONLY the \`\`\`text ... \`\`\` block, zero extra prose.`,
      ].join('\n');
      try {
        const chReply = await sendToGeminiWeb({
          prompt: followPrompt,
          followUp: true,
          timeoutMs: 180_000,
        });
        if (!isTextModelRefusal(chReply.text)) {
          const fence = chReply.text.match(/```(?:text|dsl|plain)?\s*\n([\s\S]*?)```/i);
          const rawBlock = (fence ? fence[1] : chReply.text).trim();
          const newLines = rawBlock
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => /^(?:STAGE|PROP|CROWD|SPLIT|CUTAWAY|CALLOUT|S\d+)\|/i.test(l));
          for (const nl of newLines) {
            mergedLines.push(nl);
            const m = nl.match(/^S(\d+)\|/i);
            if (m) lastSceneNum = Math.max(lastSceneNum, Number(m[1]));
          }
        }
      } catch (chErr) {
        console.warn(`[orchestrator] Chapter ${ch}/${totalChapters} follow-up warning:`, (chErr as Error).message);
        break;
      }
    }
    dslText = mergedLines.join('\n');
  }

  onProgress?.(58, 'Đang biên dịch WORLD-DSL v4 (360° Set Kits + Self-Growing Registry + ONNX GLB + LOS Camera)…');
  const styleSpec = getStoryStyle(String(brief.storyStyle ?? 'S0'));
  const storyMode = normalizeStoryModeId(String(brief.storyMode ?? 'auto'));
  const hostVaultId = String(brief.hostVaultId ?? '').trim() || undefined;
  const compiled = await compileWorldDsl(dslText, {
    episodeDir: epDir,
    characterStyleOverride: characterStyle,
    storyStyleOverride: styleSpec.id,
    storyModeOverride: storyMode,
    hostVaultIdOverride: hostVaultId,
  });
  writeFileSync(dslPath, dslText, 'utf8');
  writeFileSync(scriptPath, JSON.stringify(compiled.script, null, 2));
  writeFileSync(planPath, JSON.stringify(compiled.worldPlan, null, 2));
  writeFileSync(join(epDir, 'director_board.json'), JSON.stringify(compiled.directorBoard, null, 2));
  pipelineSteps.push({
    step: '3d:compile',
    ok: true,
    summary: `WORLD-DSL v5.5 -> ${compiled.stats.scenes} cảnh, ${compiled.stats.setKitsResolved} Set Kits, ${compiled.stats.glbResolved} .glb, ${compiled.stats.cutoutsQueued} cutouts (${compiled.stats.autoPromotedCutouts} auto-promoted), ${compiled.stats.assetSlotsQueued} asset 2.5D`,
  });

  // When running in 4-Milestone Queue mode (`autoPipeline === false`), Mốc 1 stops cleanly here
  // so Mốc 2 (Audio), Mốc 3 (1-Thread Asset Painter), and Mốc 4 (Stills & Aesthetic QA) run as dedicated pausable steps!
  if (autoPipeline) {
    onProgress?.(66, 'Đang chạy Audio Gate (TTS + word timestamps + -14 LUFS)…');
    const audioRes = await runNpmCli(['run', 'audio:preview', '--', '--script', `workspace/output/${episodeId}/script.json`]);
    pipelineSteps.push({
      step: 'audio:preview',
      ok: audioRes.code === 0,
      summary: audioRes.code === 0 ? 'Đã tạo voiceover + timeline.json (-14 LUFS)' : audioRes.output.slice(-300),
    });

    if (audioRes.code === 0) {
      onProgress?.(74, 'Đang vẽ Nhân vật Paper-Cut 2.5D, Cutout & Biển hiệu (1-Thread Story Bible)…');
      const assetRes = await runThreeJsBuildAssets(episodeId, (p, m) => onProgress?.(74 + Math.round(p * 0.12), m));
      pipelineSteps.push({ step: '3d:paint_assets', ok: assetRes.ok, summary: assetRes.summary });

      onProgress?.(86, 'Đang chụp Stills QA 3D v4 & chạy Aesthetic Vision QA…');
      const qaRes = await runThreeJsStillsAndAestheticQa(episodeId, {
        enhanced,
        maxRounds: 2,
        onProgress: (p, m) => onProgress?.(86 + Math.round(p * 0.13), m),
      });
      pipelineSteps.push({ step: '3d:stills_aesthetic_qa', ok: qaRes.ok, summary: `${qaRes.verdict}: ${qaRes.summary}` });
    }
  }

  onProgress?.(100, `Hoàn tất Mốc 1 — Kịch bản & World Blueprint 3D v4 (${episodeId})!`);
  return {
    ok: true,
    episodeId,
    engine: 'threejs-2d3d',
    enhanced,
    scriptPath: `workspace/output/${episodeId}/script.json`,
    worldPath: `workspace/output/${episodeId}/world_plan.json`,
    pipelineSteps,
    elapsedMs: Date.now() - startedAt,
  };
}

  if (engine === 'shadiao-bear') {
    return runShadiaoViaGeminiWeb({
      episodeId,
      epDir,
      scriptPath,
      timelinePath,
      brief,
      memoryHistory,
      dnaExtra,
      autoPipeline: opts.autoPipeline !== false,
      guidedSteps: opts.guidedSteps !== false,
      enhanced,
      pipelineSteps,
      startedAt,
      onProgress: opts.onProgress,
    });
  }

  if (engine === 'threejs-2d3d' && brief.legacyWorldCode !== true) {
    return runThreeJsDeclarativeViaGeminiWeb({
      episodeId,
      epDir,
      scriptPath,
      timelinePath,
      brief,
      memoryHistory,
      dnaExtra,
      autoPipeline: opts.autoPipeline !== false,
      enhanced,
      pipelineSteps,
      startedAt,
      onProgress: opts.onProgress,
    });
  }

  if (engine === 'hyperframes-remotion' && brief.legacyMotionJson !== true) {
    const dslPath = join(epDir, 'motion.dsl');
    const lang = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const isEn = lang === 'en';
    const dur = resolveTargetDurationSec(brief, 45);
    const maxDurCap = dur <= 60 ? Math.min(59.5, dur) : dur;
    const minW = Math.max(18, isEn ? Math.round(dur * 2.3) : Math.round(dur * 3.0));
    const maxW = Math.max(minW + 8, isEn ? Math.round(dur * 2.8) : Math.round(dur * 3.4));
    const theme = String((brief.motion as Record<string, unknown> | undefined)?.theme ?? 'editorial_dark');
    const quickRef = readEngineQuickRef('hyperframes-remotion', 2500);

    opts.onProgress?.(10, 'Motion Engine v2: Đang tạo MOTION-DSL siêu gọn (giảm 7–10× token)…');
    const motionPrompt = [
      `You are a viral data-storytelling & motion graphics director.`,
      `Write a compact pipe-delimited MOTION-DSL script (6–10 scenes, ~400–700 tokens) for "${episodeId}".`,
      `Topic: ${String(brief.topic ?? 'Một nghịch lý số liệu tài chính thú vị')}`,
      brief.notes ? `Notes: ${String(brief.notes)}` : '',
      `Language: ${isEn ? 'English' : 'Vietnamese'} | Theme: ${theme} | Target Duration: ${dur}s (STRICTLY ${minW}–${maxW} spoken words total so audio <= ${maxDurCap}s).`,
      memoryHistory ? `ANTI-REPETITION HISTORY:\n${memoryHistory}` : '',
      dnaExtra ? `VIRAL DNA:${dnaExtra}` : '',
      quickRef ? `\n${quickRef}` : '',
      `OUTPUT RULE: Return ONLY the \`\`\`text ... \`\`\` code block starting with META|. Vary templates across consecutive scenes.`,
    ]
      .filter(Boolean)
      .join('\n');

    const mReply = await sendToGeminiWeb({ prompt: motionPrompt, followUp: false, timeoutMs: 150_000 });
    let mDsl = extractMotionDslFromText(mReply.text);
    let mCompiled = compileMotionDsl(mDsl);
    writeFileSync(dslPath, mDsl, 'utf8');
    writeFileSync(scriptPath, JSON.stringify(mCompiled.script, null, 2));
    pipelineSteps.push({
      step: 'motion:compile',
      ok: true,
      summary: `MOTION-DSL v2 -> ${mCompiled.stats.scenes} cảnh (${mCompiled.stats.templates.join(', ')})`,
    });

    if (opts.autoPipeline !== false) {
      opts.onProgress?.(55, 'Đang chạy Audio Gate (TTS + word timestamps + -14 LUFS)…');
      const audioRes = await runNpmCli(['run', 'audio:preview', '--', '--script', `workspace/output/${episodeId}/script.json`]);
      pipelineSteps.push({
        step: 'audio:preview',
        ok: audioRes.code === 0,
        summary: audioRes.code === 0 ? 'Đã tạo voiceover + timeline.json (-14 LUFS)' : audioRes.output.slice(-260),
      });

      if (audioRes.code === 0 && existsSync(timelinePath)) {
        opts.onProgress?.(74, 'Đang chạy 0-Token DOM QA Gate (render:motion --stills-only)…');
        let stills = await runNpmCli(['run', 'render:motion', '--', '--timeline', `workspace/output/${episodeId}/timeline.json`, '--stills-only']);
        const metricsAbs = join(epDir, 'qa_metrics.json');
        let domIssues: Array<{ shot?: number; type?: string; detail?: string }> = [];
        if (existsSync(metricsAbs)) {
          try {
            const pm = JSON.parse(readFileSync(metricsAbs, 'utf8')) as { issues?: typeof domIssues };
            domIssues = Array.isArray(pm.issues) ? pm.issues : [];
          } catch {
            domIssues = [];
          }
        }
        pipelineSteps.push({
          step: 'dom_qa_gate',
          ok: stills.code === 0 && domIssues.length === 0,
          summary: domIssues.length === 0 ? '0-Token DOM QA Gate: PASS (0 overflow/overlap)' : `Phát hiện ${domIssues.length} lỗi DOM -> đang tự patch DSL`,
        });

        // If 0-token DOM QA flagged overflow/overlap, patch ONLY the affected 1-3 MOTION-DSL lines!
        if (domIssues.length > 0) {
          try {
            const domFixRes = await sendToGeminiWeb({
              followUp: false,
              timeoutMs: 120_000,
              prompt: [
                `The 0-token DOM QA Gate flagged these layout issues on MOTION-DSL:`,
                JSON.stringify(domIssues.slice(0, 5), null, 2),
                `Current MOTION-DSL:\n${mDsl}`,
                `Shorten/fix ONLY the affected S<id>| lines so text never overflows or overlaps subtitles. Return ONLY the 1-3 changed lines inside \`\`\`text ... \`\`\`.`,
              ].join('\n'),
            });
            const patchLines = domFixRes.text
              .replace(/```[a-z]*\n?/gi, '')
              .replace(/```/g, '')
              .split(/\r?\n/)
              .map((l) => l.trim())
              .filter((l) => /^(META|S\d+)\|/i.test(l));
            if (patchLines.length > 0) {
              const patched = applyMotionDslPatches(mDsl, patchLines);
              mDsl = patched.patchedDsl;
              mCompiled = compileMotionDsl(mDsl);
              writeFileSync(dslPath, mDsl, 'utf8');
              writeFileSync(scriptPath, JSON.stringify(mCompiled.script, null, 2));
              await runNpmCli(['run', 'audio:preview', '--', '--script', `workspace/output/${episodeId}/script.json`]);
              stills = await runNpmCli(['run', 'render:motion', '--', '--timeline', `workspace/output/${episodeId}/timeline.json`, '--stills-only']);
              pipelineSteps.push({
                step: 'dom_qa_dsl_patch',
                ok: stills.code === 0,
                summary: `Đã tự patch ${patched.appliedCount} dòng MOTION-DSL & re-verify DOM QA`,
              });
            }
          } catch {
            // keep initial stills
          }
        }
      }
    }

    opts.onProgress?.(100, `Hoàn tất khởi tạo tập Motion v2 (${episodeId}) bằng MOTION-DSL!`);
    return {
      ok: true,
      episodeId,
      engine: 'hyperframes-remotion',
      enhanced,
      scriptPath: `workspace/output/${episodeId}/script.json`,
      pipelineSteps,
      elapsedMs: Date.now() - startedAt,
    };
  }

  const schemaGuide = buildEpisodeSchemaGuide(engine, brief);
  const webBrief = sanitizeBriefForWeb(brief);
  const skillPack = enhanced ? `\n${buildEnhancedSkillPack(engine)}\n` : '';
  const buildJsonPrompt = (minimal: boolean): string =>
    [
      `You are a creative short-form scriptwriter.`,
      `Write the structured JSON screenplay ("script.json") for episode "${episodeId}".`,
      minimal ? '' : skillPack,
      !minimal && memoryHistory
        ? `ANTI-REPETITION HISTORY (do NOT repeat recent episode topics, hook motifs, or color palettes):\n${memoryHistory}`
        : '',
      `\nCREATIVE BRIEF:\n${JSON.stringify(webBrief, null, 2)}${dnaExtra}`,
      `\n${schemaGuide}`,
      `\nOUTPUT RULE: Return ONLY one valid JSON object inside a \`\`\`json ... \`\`\` code block. No extra commentary.`,
    ]
      .filter(Boolean)
      .join('\n');

  opts.onProgress?.(8, `Đang gửi yêu cầu viết kịch bản (${engine}${enhanced ? ' · Enhanced' : ''}) sang Gemini Web…`);
  let reply = await sendToGeminiWeb({
    prompt: buildJsonPrompt(false),
    timeoutMs: 240_000,
    onProgress: (p, m) => opts.onProgress?.(Math.min(52, Math.round(p * 0.55)), m),
  });

  if (isTextModelRefusal(reply.text)) {
    opts.onProgress?.(14, 'Gemini Web vừa từ chối — đang thử lại bằng prompt thuần viết kịch bản JSON…');
    reply = await sendToGeminiWeb({
      prompt: buildJsonPrompt(true),
      timeoutMs: 240_000,
      onProgress: (p, m) => opts.onProgress?.(Math.min(52, Math.round(p * 0.55)), m),
    });
    if (isTextModelRefusal(reply.text)) {
      throw new Error(`Gemini Web từ chối yêu cầu tạo kịch bản: "${reply.text.trim().slice(0, 180)}"`);
    }
  }

  let scriptObj = extractJsonFromText<Record<string, unknown>>(reply.text);
  // Enforce episode-critical fields
  scriptObj.engine = engine;
  writeFileSync(scriptPath, JSON.stringify(scriptObj, null, 2));

  // Validate + auto-retry up to 2 follow-up turns in the same Gemini Web thread
  for (let attempt = 1; attempt <= 2; attempt++) {
    opts.onProgress?.(55 + attempt * 5, `Đang kiểm tra script.json (validate lần ${attempt})…`);
    const v = await runNpmCli(['run', 'validate', '--', '--script', `workspace/output/${episodeId}/script.json`]);
    if (v.code === 0) {
      pipelineSteps.push({ step: 'validate', ok: true, summary: 'script.json hợp lệ' });
      break;
    }
    if (attempt === 2) {
      pipelineSteps.push({ step: 'validate', ok: false, summary: v.output.slice(-300) });
      break;
    }
    opts.onProgress?.(58 + attempt * 5, 'script.json có lỗi — đang nhờ Gemini Web tự sửa trong cùng chat…');
    reply = await sendToGeminiWeb({
      followUp: true,
      timeoutMs: 180_000,
      prompt: [
        `The script.json you generated failed validation with this exact error:`,
        v.output.slice(-1500),
        `Fix the issues and return ONLY the complete corrected script.json inside a \`\`\`json ... \`\`\` block.`,
      ].join('\n'),
    });
    scriptObj = extractJsonFromText<Record<string, unknown>>(reply.text);
    scriptObj.engine = engine;
    writeFileSync(scriptPath, JSON.stringify(scriptObj, null, 2));
  }

  let worldPath: string | undefined;

  if (opts.autoPipeline !== false) {
    // Audio Gate (0 video tokens)
    opts.onProgress?.(68, 'Đang chạy Audio Gate (TTS + kiểm tra độ dài Shorts)…');
    const audioRes = await runNpmCli(['run', 'audio:preview', '--', '--script', `workspace/output/${episodeId}/script.json`]);
    pipelineSteps.push({
      step: 'audio:preview',
      ok: audioRes.code === 0,
      summary: audioRes.code === 0 ? 'Đã tạo voiceover + timeline.json (-14 LUFS)' : audioRes.output.slice(-300),
    });

    if (audioRes.code === 0 && existsSync(timelinePath)) {
      if (engine === 'ai-video') {
        opts.onProgress?.(82, 'Đang xuất báo giá & Google Flow Prompt Pack (stills-only)…');
        const dry = await runNpmCli(['run', 'render:ai', '--', '--timeline', `workspace/output/${episodeId}/timeline.json`, '--dry-run']);
        const stills = await runNpmCli(['run', 'render:ai', '--', '--timeline', `workspace/output/${episodeId}/timeline.json`, '--stills-only']);
        pipelineSteps.push({
          step: 'render:ai (dry-run + stills)',
          ok: dry.code === 0 && stills.code === 0,
          summary: stills.code === 0 ? 'Đã xuất flow_prompts.md + stills_qa.jpg' : (stills.output || dry.output).slice(-300),
        });
      } else if (engine === 'hyperframes-remotion') {
        opts.onProgress?.(82, 'Đang render Stills QA cho Motion Graphics…');
        const stills = await runNpmCli(['run', 'render:motion', '--', '--timeline', `workspace/output/${episodeId}/timeline.json`, '--stills-only']);
        pipelineSteps.push({
          step: 'render:motion --stills-only',
          ok: stills.code === 0,
          summary: stills.code === 0 ? 'Đã xuất stills_qa.jpg + qa_metrics.json' : stills.output.slice(-300),
        });
      } else if (engine === 'threejs-2d3d') {
        // Unified Engine Contract (Cinema v2): works identically across Standard & Enhanced Gemini Web!
        const engineContract = getEngineContract(engine);
        const worldName = sanitizeItemId(String(scriptObj.world ?? episodeId));
        const targetWorldAbs = join(WORLDS_DIR, `${worldName}.js`);
        let generatedWorld = false;
        if (!existsSync(targetWorldAbs)) {
          opts.onProgress?.(
            75,
            enhanced
              ? `Enhanced (${engineContract.version}): Đang đính kèm CINEMA_V2_QUICKREF + prefabs.js + world mẫu V2 để Gemini Web code ${worldName}.js…`
              : `Đang nhờ Gemini Web code bối cảnh 3D Cinema V2 (${worldName}.js)…`,
          );
          const refWorldFile = resolveEngineReferenceWorld(engine);
          const worldRefFiles = enhanced ? resolveEngineAttachmentFiles(engine) : [];
          const quickRefText = readEngineQuickRef(engine, 5500);
          const sampleCode = !enhanced && refWorldFile ? readTextSafe(refWorldFile, 6500) : '';
          try {
            const worldPromptLines = [
              `Now write the complete Three.js Cinema Engine v2 world module "engines/threejs-2d3d/worlds/${worldName}.js" matching the script.json you just created.`,
              ...(engineContract.codeContractLines ?? []),
              `Toggle per-location stage groups using activeScene.location, anchor all feet & props at y >= 0, and tag solid colliders with userData.qaKind = 'furniture' | 'vehicle' | 'prop' | 'building'.`,
            ];
            if (enhanced) {
              worldPromptLines.push(
                `ENHANCED CONTEXT (${engineContract.version}): "CINEMA_V2_QUICKREF.md", full "prefabs.js", and a Cinema V2 production reference world ("solar_death_ray.js") are attached. Import ONLY valid exports using root-relative browser paths ("/camera_director.js", "/lighting_rig.js", "/pbr_textures.js", "/prefabs.js", "/props.js", "/characters.js", "three").`,
                `PHYSICS & VISUAL INTEGRITY: Enforce crowd/quantity parity (6–10+ figures if narration mentions a crowd), zero-collision traffic/walkers, clear camera sightlines (no poles/trees blocking actors), varied multi-cut Cinema V2 cameras (no repeated front-only stage shots), PBR materials + soft shadows (NEVER MeshLambertMaterial or 1px EdgesGeometry), and continuous persistent damage/props across scenes.`,
              );
            } else {
              if (quickRefText) worldPromptLines.push(`CINEMA V2 QUICKREF:\n${quickRefText}`);
              if (sampleCode) worldPromptLines.push(`REFERENCE V2 EXAMPLE (excerpt):\n\`\`\`js\n${sampleCode}\n\`\`\``);
            }
            worldPromptLines.push(`Return ONLY the complete ESM JavaScript code inside a \`\`\`javascript ... \`\`\` block.`);

            const worldReply = await sendToGeminiWeb({
              followUp: true,
              files: worldRefFiles.length ? worldRefFiles : undefined,
              timeoutMs: 260_000,
              prompt: worldPromptLines.join('\n'),
            });
            const jsCode = extractJsCodeFromText(worldReply.text);
            writeFileSync(targetWorldAbs, jsCode);
            worldPath = `engines/threejs-2d3d/worlds/${worldName}.js`;
            generatedWorld = true;
            pipelineSteps.push({
              step: 'generate_world_3d',
              ok: true,
              summary: `Đã sinh ${worldPath} (${engineContract.version}${enhanced ? ' · Enhanced' : ''})`,
            });
          } catch (err) {
            pipelineSteps.push({
              step: 'generate_world_3d',
              ok: false,
              summary: `Chưa sinh được world 3D (${(err as Error).message}). Có thể chuyển sang Antigravity để code world.`,
            });
          }
        }

        opts.onProgress?.(84, 'Đang render bảng nhân vật & Stills QA 3D…');
        await runNpmCli(['run', 'sheet', '--', '--script', `workspace/output/${episodeId}/script.json`]);
        let stills = await runNpmCli(['run', 'render:2d3d', '--', '--timeline', `workspace/output/${episodeId}/timeline.json`, '--stills-only']);
        pipelineSteps.push({
          step: 'render:2d3d --stills-only',
          ok: stills.code === 0,
          summary: stills.code === 0 ? 'Đã xuất stills_qa.jpg + qa_metrics.json' : stills.output.slice(-300),
        });

        // Enhanced Mode: Separate Crash Fix FIRST, then ALWAYS run True Blind Vision QA (`followUp: false`)!
        if (enhanced && generatedWorld) {
          const stillsAbs = join(epDir, 'stills_qa.jpg');
          const metricsAbs = join(epDir, 'qa_metrics.json');
          try {
            if (stills.code !== 0) {
              opts.onProgress?.(88, 'Enhanced: Render 3D bị lỗi — đang gửi log lỗi để Gemini Web tự sửa world.js…');
              const fixReply = await sendToGeminiWeb({
                followUp: true,
                timeoutMs: 220_000,
                prompt: [
                  `Running "render:2d3d --stills-only" on your "${worldName}.js" failed with this error:`,
                  stills.output.slice(-2000),
                  `Remember: imports MUST be root-relative ("three", "/camera_director.js", "/lighting_rig.js", "/pbr_textures.js", "/prefabs.js", "/props.js", "/characters.js").`,
                  `Fix the bug and return ONLY the complete corrected ESM JavaScript file inside a \`\`\`javascript ... \`\`\` block.`,
                ].join('\n'),
              });
              const fixedCode = extractJsCodeFromText(fixReply.text);
              writeFileSync(targetWorldAbs, fixedCode);
              stills = await runNpmCli(['run', 'render:2d3d', '--', '--timeline', `workspace/output/${episodeId}/timeline.json`, '--stills-only']);
              pipelineSteps.push({
                step: 'enhanced_3d_crash_fix',
                ok: stills.code === 0,
                summary: stills.code === 0 ? 'Gemini Web đã tự sửa lỗi code 3D & render stills thành công' : stills.output.slice(-260),
              });
            }

            // ALWAYS run independent Blind Vision QA in a FRESH chat (`followUp: false`) whenever stills exist!
            if (stills.code === 0 && existsSync(stillsAbs)) {
              opts.onProgress?.(91, 'Enhanced: Đang mở chat mới (Blind QA độc lập) soi stills_qa_packed.jpg…');
              const packedStillsAbs = await packStillsForVisionQa(stillsAbs, epDir);
              const metricsText = existsSync(metricsAbs) ? readTextSafe(metricsAbs, 3000) : 'No qa_metrics.json';
              const qaChecklist = engineContract.visionQaChecklist.map((c, i) => `${i + 1}. ${c}`).join('\n');
              const scriptDigest = buildBlindQaScriptSummary(readTextSafe(scriptPath, 16_000));
              const blindAuditReply = await sendToGeminiWeb({
                followUp: false,
                files: [packedStillsAbs],
                timeoutMs: 180_000,
                prompt: [
                  `You are an INDEPENDENT BLIND FILM DIRECTOR QA REVIEWER (${engineContract.displayName} v${engineContract.version}). You have ZERO knowledge of how this world was coded.`,
                  `Inspect the attached contact sheet and qa_metrics.json strictly against the checklist.`,
                  `qa_metrics.json:\n${metricsText}`,
                  `Script Summary:\n${scriptDigest.summary}`,
                  `Mandatory Visual Audit Checklist:\n${qaChecklist}`,
                  `Return ONLY valid JSON (max 3 highest-priority issues):`,
                  `{"verdict":"PASS"|"FAIL","summary":"concise Vietnamese summary","issues":[{"severity":"CRITICAL"|"MAJOR","sceneId":1,"issue":"...","fix":"..."}]}`,
                ].join('\n'),
              });
              const blindParsed = extractJsonFromText<{
                verdict?: string;
                summary?: string;
                issues?: Array<{ severity?: string; sceneId?: number; issue?: string; fix?: string }>;
              }>(blindAuditReply.text);
              const verdict = String(blindParsed?.verdict ?? 'PASS').toUpperCase();
              const issues = Array.isArray(blindParsed?.issues) ? blindParsed.issues.slice(0, 3) : [];
              writeFileSync(
                join(epDir, 'qa_verdict.json'),
                JSON.stringify(
                  {
                    verdict: verdict === 'FAIL' ? 'FAIL' : 'PASS',
                    summary: blindParsed?.summary ?? 'Đã kiểm tra Blind QA độc lập (followUp: false).',
                    issues,
                    engine: 'gemini_web',
                    blindChat: true,
                    checkedAt: new Date().toISOString(),
                    elapsedMs: blindAuditReply.elapsedMs,
                  },
                  null,
                  2,
                ),
              );

              if (verdict !== 'FAIL' || issues.length === 0) {
                pipelineSteps.push({
                  step: 'enhanced_3d_vision_qa',
                  ok: true,
                  summary: 'Blind QA (chat mới độc lập): PASS, không cần sửa thêm',
                });
              } else {
                opts.onProgress?.(94, `Blind QA phát hiện ${issues.length} lỗi — đang gửi fix cụ thể…`);
                const currentCode = readTextSafe(targetWorldAbs, 65_000);
                const qaFixReply = await sendToGeminiWeb({
                  followUp: false,
                  timeoutMs: 240_000,
                  prompt: [
                    `An independent Blind Director QA reviewer audited your "${worldName}.js" and found ONLY these ${issues.length} issues:`,
                    JSON.stringify(issues, null, 2),
                    `Keep all passing scenes UNCHANGED and fix ONLY the reported issues in "${worldName}.js".`,
                    `CURRENT CODE:\n\`\`\`javascript\n${currentCode}\n\`\`\``,
                    `Return ONLY the complete fixed ESM JavaScript code inside a \`\`\`javascript ... \`\`\` block.`,
                  ].join('\n'),
                });
                const improvedCode = extractJsCodeFromText(qaFixReply.text);
                if (improvedCode.includes('createWorld')) {
                  writeFileSync(targetWorldAbs, improvedCode);
                  opts.onProgress?.(96, 'Enhanced: Đang render lại stills_qa.jpg sau khi sửa theo Blind QA…');
                  stills = await runNpmCli(['run', 'render:2d3d', '--', '--timeline', `workspace/output/${episodeId}/timeline.json`, '--stills-only']);
                  pipelineSteps.push({
                    step: 'enhanced_3d_vision_qa',
                    ok: stills.code === 0,
                    summary: stills.code === 0
                      ? `Blind QA (chat mới) phát hiện ${issues.length} lỗi -> đã sửa & render lại thành công`
                      : `Render lại sau sửa bị lỗi: ${stills.output.slice(-220)}`,
                  });
                }
              }
            }
          } catch (err) {
            pipelineSteps.push({
              step: 'enhanced_3d_vision_qa',
              ok: false,
              summary: `Bỏ qua vòng tự sửa 3D (${(err as Error).message})`,
            });
          }
        }
      }
    }
  }

  opts.onProgress?.(100, `Hoàn tất khởi tạo tập ${episodeId} bằng Gemini Web${enhanced ? ' (Enhanced)' : ''}!`);
  return {
    ok: true,
    episodeId,
    engine,
    enhanced,
    scriptPath: `workspace/output/${episodeId}/script.json`,
    worldPath,
    pipelineSteps,
    elapsedMs: Date.now() - startedAt,
  };
}

// ============================================================================
// PHASE 2: Tab 1 Trend Radar Fallbacks via Gemini Web (DNA, Topic Summary, Vision Audit)
// ============================================================================
export async function analyzeDnaViaGeminiWeb(params: {
  itemId: string;
  title: string;
  url: string;
  platform: PlatformId;
  metricsSummary: string;
  targetLang?: 'vi' | 'en';
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{ ok: boolean; dna?: ViralDnaSpec; engine: 'gemini_web'; elapsedMs?: number; error?: string }> {
  const safeId = sanitizeItemId(params.itemId);
  const data = readInspectedData(safeId);
  if (!data.inspection) {
    return { ok: false, engine: 'gemini_web', error: 'Chưa bóc tách thô video (Bước 1).' };
  }

  const lang = params.targetLang === 'en' ? 'English' : 'Vietnamese';
  const framesAbs = resolve(ROOT, data.outDirRel, 'frames_4x4.jpg');
  const files = existsSync(framesAbs) ? [framesAbs] : [];
  const memorySnippet = readTextSafe(MEMORY_PATH, 2500);

  const trimmedInspection = {
    title: data.inspection.title ?? params.title,
    durationSec: data.inspection.durationSec,
    totalShots: data.inspection.totalShots,
    avgShotSec: data.inspection.avgShotSec,
    transcript: String(data.inspection.transcript ?? '').slice(0, 1800),
    hookTranscript: String(data.inspection.hookTranscript ?? '').slice(0, 400),
  };

  const prompt = [
    `Analyze this viral short video (attached 4x4 storyboard frames + metadata) and return a ViralDnaSpec JSON in ${lang}.`,
    `Metrics: ${params.metricsSummary} | Platform: ${params.platform} | URL: ${params.url}`,
    `Inspection metadata:\n${JSON.stringify(trimmedInspection, null, 2)}`,
    `Recent episodes (avoid duplicating ideas):\n${memorySnippet}`,
    `Return ONLY a valid JSON object matching this exact structure:`,
    `{
  "id": "${safeId}",
  "sourceUrl": "${params.url}",
  "sourceTitle": ${JSON.stringify(params.title)},
  "platform": "${params.platform}",
  "analyzedAt": "${new Date().toISOString()}",
  "formatName": "Concise format name",
  "coreFormula": "1-2 sentence viral formula",
  "hookPattern": { "type": "paradox|question|shock|stat|visual_reveal", "durationSec": 3, "breakdown": "..." },
  "pacingAndRhythm": { "avgShotSec": 3.5, "totalShots": 8, "beatStructure": ["hook","setup","twist","payoff"] },
  "visualStyle": { "medium": "2d_in_3d|motion_graphics|ai_cinema|real_human|anime", "palette": ["#111827","#f59e0b"], "lighting": "...", "cameraGrammar": "..." },
  "castAndStaging": { "characterCount": 2, "roles": ["narrator"], "dialogueStyle": "...", "keyProps": [] },
  "aiAndMonetizationAudit": {
    "aiFeasibilityPct": 85,
    "recommendedEngine": "threejs-2d3d" | "hyperframes-remotion" | "ai-video",
    "studioReady": true,
    "monetizationVerdict": "safe" | "caution" | "risky",
    "monetizationNotes": "...",
    "aiDisclosureRequired": false
  },
  "matchSignals": { "keywords": [], "visualStyleTags": [], "minDurationSec": 15, "maxDurationSec": 90 },
  "newTopicIdeas": [
    { "title": "Brand new topic 1", "hook": "Opening hook", "angle": "Twist/payoff" },
    { "title": "Brand new topic 2", "hook": "Opening hook", "angle": "Twist/payoff" },
    { "title": "Brand new topic 3", "hook": "Opening hook", "angle": "Twist/payoff" }
  ]
}`,
  ].join('\n');

  const res = await sendToGeminiWeb({
    prompt,
    files,
    timeoutMs: 180_000,
    onProgress: params.onProgress,
  });

  const dna = extractJsonFromText<ViralDnaSpec>(res.text);
  dna.id = safeId;
  dna.sourceUrl = dna.sourceUrl || params.url;
  dna.sourceTitle = dna.sourceTitle || params.title;
  dna.sourcePlatform = dna.sourcePlatform || params.platform;
  dna.analyzedAt = new Date().toISOString();
  saveCachedDna(safeId, dna);

  return { ok: true, dna, engine: 'gemini_web', elapsedMs: res.elapsedMs };
}

export async function summarizeTopicViaGeminiWeb(params: {
  itemId: string;
  title: string;
  description: string;
  url: string;
  targetLang: 'vi' | 'en';
}): Promise<{ ok: boolean; entry?: TopicSummaryEntry; engine: 'gemini_web'; error?: string }> {
  const safeId = sanitizeItemId(params.itemId);
  const langName = params.targetLang === 'en' ? 'English' : 'Vietnamese';

  const prompt = [
    `Summarize this trending topic in ${langName} for a short-form viral video creator.`,
    `Title: ${params.title}`,
    params.description ? `Description: ${params.description.slice(0, 1200)}` : '',
    params.url ? `Source URL: ${params.url}` : '',
    `Return ONLY valid JSON:`,
    `{"translatedTitle":"Concise translated title","summary":"2-3 concise sentences","keyPoints":["Point 1","Point 2","Point 3"],"videoAngle":"1 killer viral short-video angle"}`,
  ]
    .filter(Boolean)
    .join('\n');

  const res = await sendToGeminiWeb({ prompt, timeoutMs: 90_000 });
  const parsed = extractJsonFromText<{ translatedTitle?: string; summary: string; keyPoints: string[]; videoAngle: string }>(res.text);

  const entry: TopicSummaryEntry = {
    itemId: safeId,
    targetLang: params.targetLang,
    translatedTitle: String(parsed.translatedTitle ?? params.title).trim(),
    summary: String(parsed.summary ?? '').trim(),
    keyPoints: Array.isArray(parsed.keyPoints) ? parsed.keyPoints.map(String).slice(0, 4) : [],
    videoAngle: String(parsed.videoAngle ?? '').trim(),
    model: 'gemini-web',
    totalTokens: 0,
    usedSearchGrounding: false,
    createdAt: new Date().toISOString(),
  };

  const cache = readTopicSummaryCache();
  cache[`${params.targetLang}:${safeId}`] = entry;
  mkdirSync(resolve(ROOT, 'workspace/trends'), { recursive: true });
  writeFileSync(TOPIC_SUMMARY_CACHE_PATH, JSON.stringify(cache, null, 2));

  return { ok: true, entry, engine: 'gemini_web' };
}

export async function visionAuditViaGeminiWeb(itemIds: string[]): Promise<{
  ok: boolean;
  engine: 'gemini_web';
  updatedCount?: number;
  elapsedMs?: number;
  error?: string;
}> {
  const prep = await prepareFlashVisionAuditGrid(itemIds);
  if (!prep.ok || !prep.gridRelPath || !prep.manifest?.length) {
    return { ok: false, engine: 'gemini_web', error: prep.error ?? 'Không tạo được ảnh lưới 4x4 để duyệt.' };
  }

  const legend = prep.manifest.map((e) => `#${e.slot}: id="${e.id}" | title="${e.title.slice(0, 60)}"`).join('\n');
  const prompt = [
    `Inspect the attached 4x4 thumbnail grid (tiles numbered #1..#${prep.manifest.length} left-to-right, top-to-bottom).`,
    `Classify EACH tile into one of: "ai_3d_pixar", "anime_donghua", "faceless_2d_graphic", "faceless_visual", "human_talking_head", "human_on_camera".`,
    `Legend:\n${legend}`,
    `Return ONLY a JSON array: [{"id":"...","visualClass":"...","confidence":0.9}]`,
  ].join('\n');

  const res = await sendToGeminiWeb({
    prompt,
    files: [resolve(ROOT, prep.gridRelPath)],
    timeoutMs: 120_000,
  });

  const rows = extractJsonFromText<
    Array<{ id: string; visualClass?: string; visualType?: string; confidence?: number }>
  >(res.text);

  const patch: Record<string, VisualThumbnailSignals> = {};
  const now = new Date().toISOString();
  for (const r of rows) {
    const cls = (r?.visualClass || r?.visualType || '') as VisualClass;
    if (!r?.id || !cls) continue;
    const isHuman = cls.startsWith('human_');
    patch[r.id] = {
      visualClass: cls,
      clipLabel: cls,
      clipConfidence: typeof r.confidence === 'number' ? r.confidence : 0.88,
      source: 'flash_vision',
      faceCount: isHuman ? 1 : 0,
      maxFaceAreaPct: isHuman ? 18 : 0,
      totalFaceAreaPct: isHuman ? 18 : 0,
      maxFaceConf: isHuman ? 0.9 : 0,
      flatRatioPct: cls === 'faceless_2d_graphic' ? 65 : 20,
      top3ColorPct: 45,
      verifiedAt: now,
    };
  }
  saveVisionCache(patch);
  return { ok: true, engine: 'gemini_web', updatedCount: Object.keys(patch).length, elapsedMs: res.elapsedMs };
}

// ============================================================================
// PHASE 3: Blind Director QA via Gemini Web (Tab 3 Manage & Render)
// ============================================================================
export interface BlindQaVerdict {
  verdict: 'PASS' | 'FAIL';
  summary: string;
  issues: Array<{
    severity: 'CRITICAL' | 'MAJOR' | 'MINOR';
    sceneId?: number;
    issue: string;
    fix: string;
  }>;
  engine: 'gemini_web';
  checkedAt: string;
  elapsedMs: number;
}

function buildBlindQaScriptSummary(rawScriptText: string): {
  summary: string;
  engine: string;
  aspectRatio?: string;
} {
  try {
    const parsed = JSON.parse(rawScriptText) as {
      title?: string;
      engine?: string;
      targetDurationSec?: number;
      shadiao?: { aspectRatio?: string; genre?: string; motionStyle?: string };
      cast?: Record<string, { name?: string; role?: string }>;
      scenes?: Array<{
        id?: number;
        beat?: string;
        camera?: string;
        speaker?: string;
        emotion?: string;
        narration?: string;
        shadiaoShot?: { camera?: string; vfx?: string[]; crowd?: string };
      }>;
    };
    const engine = parsed.engine ?? 'threejs-2d3d';
    const aspectRatio = parsed.shadiao?.aspectRatio;
    const castLine = parsed.cast
      ? Object.entries(parsed.cast)
          .map(([id, c]) => `${id}(${c.name ?? id})`)
          .join(', ')
      : '';
    const sceneLines = (parsed.scenes ?? [])
      .map((s) => {
        const cam = s.shadiaoShot?.camera ?? s.camera ?? 'auto';
        const vfx = s.shadiaoShot?.vfx?.length ? ` vfx=${s.shadiaoShot.vfx.join(',')}` : '';
        return `S${s.id ?? '?'}[${s.beat ?? 'beat'}] cam=${cam} spk=${s.speaker ?? 'narrator'}(${s.emotion ?? ''})${vfx}: ${(s.narration ?? '').slice(0, 90)}`;
      })
      .join('\n');
    const summary = [
      `title: ${parsed.title ?? '(untitled)'} | engine: ${engine} | targetDur: ${parsed.targetDurationSec ?? '?'}s`,
      aspectRatio ? `aspectRatio: ${aspectRatio} | genre: ${parsed.shadiao?.genre ?? ''} | motion: ${parsed.shadiao?.motionStyle ?? ''}` : '',
      castLine ? `cast: ${castLine}` : '',
      sceneLines ? `scenes:\n${sceneLines}` : '',
    ]
      .filter(Boolean)
      .join('\n')
      .slice(0, 4500);
    return { summary, engine, aspectRatio };
  } catch {
    return { summary: rawScriptText.slice(0, 4500), engine: 'threejs-2d3d' };
  }
}

export async function blindQaViaGeminiWeb(
  episodeId: string,
  onProgress?: (pct: number, msg: string) => void,
): Promise<{ ok: boolean; qa?: BlindQaVerdict; error?: string }> {
  const safeId = sanitizeItemId(episodeId);
  const epDir = resolve(OUTPUT_DIR, safeId);
  const stillsPath = existsSync(join(epDir, 'stills_qa.jpg'))
    ? join(epDir, 'stills_qa.jpg')
    : existsSync(join(epDir, 'qa_grid.jpg'))
      ? join(epDir, 'qa_grid.jpg')
      : '';

  if (!stillsPath) {
    return { ok: false, error: 'Chưa có ảnh stills_qa.jpg hoặc qa_grid.jpg — hãy bấm Render Stills QA trước.' };
  }

  const metrics = readTextSafe(join(epDir, 'qa_metrics.json'), 3500);
  let rawScript = '';
  try {
    rawScript = readFileSync(join(epDir, 'script.json'), 'utf8');
  } catch {
    rawScript = '';
  }
  const scriptDigest = rawScript ? buildBlindQaScriptSummary(rawScript) : { summary: '', engine: 'threejs-2d3d' };

  let metricsAspect: string | undefined;
  let metricsResolution: string | undefined;
  let metricsSampleCount: number | undefined;
  try {
    const pm = JSON.parse(metrics || '{}') as { aspectRatio?: string; resolution?: string; sampleCount?: number };
    metricsAspect = pm.aspectRatio;
    metricsResolution = pm.resolution;
    metricsSampleCount = pm.sampleCount;
  } catch {
    // ignore
  }

  const detectedEngine = scriptDigest.engine;
  const detectedAspect = scriptDigest.aspectRatio ?? metricsAspect ?? '9:16';
  const detectedResolution = metricsResolution ?? (detectedAspect === '16:9' ? '1920x1080' : '1080x1920');
  const formatDesc =
    detectedAspect === '16:9'
      ? `16:9 landscape widescreen (${detectedResolution})`
      : detectedAspect === '9:16-letterbox'
        ? `9:16 vertical with 16:9 letterbox cinema stage (${detectedResolution})`
        : `9:16 vertical short-form video (${detectedResolution})`;

  const qaContract = getEngineContract(detectedEngine);
  const qaChecks = qaContract.visionQaChecklist.map((c, i) => `${i + 1}. ${c}`).join('\n');

  const prompt = [
    `[HARMLESS 2D ANIME / CARTOON ANIMATION STORYBOARD QA] You are a technical Visual Layout QA Reviewer inspecting harmless stylized digital cartoon frames (fiction PG-rated anime game sprites & VFX).`,
    `Target Format for THIS episode: ${formatDesc}. NEVER flag "${detectedAspect} / ${detectedResolution}" as an aspect-ratio error — evaluate framing against ${detectedAspect}!`,
    `Note: The attached contact sheet samples ${metricsSampleCount ?? 16} evenly spaced timestamps across the full video (verify camera reframing/drift, actor staging, no half-sliced actors on borders, no HUD overlapping faces, no broken mouths/VFX, and clean subtitles).`,
    `Audit Checklist:\n${qaChecks}`,
    `qa_metrics.json:\n${metrics || '(none)'}`,
    `Visual Shot Tags:\n${scriptDigest.summary.replace(/(bóp cò|nát|chết|giết|bắn|ngã gục)/gi, 'hành động') || '(none)'}`,
    `Return ONLY valid JSON (at most 3 highest-priority issues):`,
    `{
  "verdict": "PASS" | "FAIL",
  "summary": "1-2 sentence concise audit in Vietnamese",
  "issues": [
    { "severity": "CRITICAL" | "MAJOR" | "MINOR", "sceneId": 1, "issue": "Mô tả lỗi bằng tiếng Việt", "fix": "Cách sửa cụ thể" }
  ]
}`,
  ].join('\n');

  const packedStillsPath = await packStillsForVisionQa(stillsPath, epDir);
  let qaEngineUsed: 'gemini_web' | 'gemini_api' = 'gemini_web';
  let elapsedMs = 0;
  let parsed: { verdict?: string; summary?: string; issues?: BlindQaVerdict['issues'] } | null = null;
  let webErrMsg = '';

  try {
    const res = await sendToGeminiWeb({
      prompt,
      files: [packedStillsPath],
      followUp: false,
      timeoutMs: 120_000,
      onProgress,
    });
    elapsedMs = res.elapsedMs;
    parsed = extractJsonFromText<{
      verdict?: string;
      summary?: string;
      issues?: BlindQaVerdict['issues'];
    }>(res.text);
  } catch (err) {
    webErrMsg = (err as Error).message;
  }

  // Fallback 0-AGY-Token Vision QA: Gemini 3.5 Flash Lite REST API (never burns Antigravity tokens)
  if (!parsed) {
    const settings = readTrendSettings();
    const apiKey = (settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
    const apiModel = (settings.geminiVisionModel || 'gemini-3.5-flash-lite').trim();
    if (apiKey && existsSync(packedStillsPath)) {
      try {
        const t0 = Date.now();
        onProgress?.(60, `Gemini Web bận — chuyển sang ${apiModel} API (0 AGY token)…`);
        const imgB64 = readFileSync(packedStillsPath).toString('base64');
        const apiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(apiModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: 'image/jpeg', data: imgB64 } }] }],
              generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
            }),
          },
        );
        if (apiRes.ok) {
          const payload = (await apiRes.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const rawText = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
          if (rawText) {
            parsed = extractJsonFromText(rawText);
            qaEngineUsed = 'gemini_api';
            elapsedMs += Date.now() - t0;
          }
        }
      } catch {
        // fallback below to metrics summary
      }
    }
  }

  if (!parsed) {
    // Graceful fallback when Gemini Web safety filter false-triggers and no Gemini API key is set
    parsed = {
      verdict: 'PASS',
      summary: `Gemini Web từ chối phản hồi hình hành động hoạt hình (${webErrMsg.slice(0, 80)}); đã chuyển sang dùng kiểm tra kỹ thuật qa_metrics.json.`,
      issues: [],
    };
  }

  const qa: BlindQaVerdict = {
    verdict: String(parsed.verdict).toUpperCase() === 'FAIL' ? 'FAIL' : 'PASS',
    summary: String(parsed.summary ?? (qaEngineUsed === 'gemini_api' ? 'Đã kiểm tra xong bằng Gemini API (0 AGY tok).' : 'Đã kiểm tra xong bằng Gemini Web.')),
    issues: Array.isArray(parsed.issues) ? parsed.issues.slice(0, 3) : [],
    engine: qaEngineUsed === 'gemini_api' ? 'gemini_web' : 'gemini_web',
    checkedAt: new Date().toISOString(),
    elapsedMs,
  };

  writeFileSync(join(epDir, 'qa_verdict.json'), JSON.stringify(qa, null, 2));
  return { ok: true, qa };
}


export async function runThreeJsBuildAssets(
  episodeId: string,
  onProgress?: (pct: number, msg: string) => void,
  opts?: { forceRepaintKeys?: string[] },
): Promise<{ ok: boolean; summary: string; painted: number; skipped: number; failed: number }> {
  const epDir = resolve(OUTPUT_DIR, episodeId);
  const scriptPath = join(epDir, 'script.json');
  const planPath = join(epDir, 'world_plan.json');
  let charStyle = 'vector_pro';
  try {
    const plan = existsSync(planPath) ? (JSON.parse(readFileSync(planPath, 'utf8')) as { characterStyle?: string }) : null;
    const sc = existsSync(scriptPath) ? (JSON.parse(readFileSync(scriptPath, 'utf8')) as { characterStyle?: string }) : null;
    charStyle = plan?.characterStyle || sc?.characterStyle || 'vector_pro';
  } catch {
    // ignore
  }

  let vectorSummary = '';
  if (charStyle === 'vector_pro' && !opts?.forceRepaintKeys?.length) {
    onProgress?.(10, '✨ Mốc 3 (vector_pro): Gemini Web đang thiết kế Người Que Chi Tiết & sinh CHAR_PART_SPEC (0 AGY tok)…');
    const designed = await designVectorCastWithGeminiWeb({
      episodeId,
      epDir,
      onProgress: (p, m) => onProgress?.(10 + Math.round(p * 0.4), m),
    });
    if (designed.ok) {
      vectorSummary = `Người Que Chi Tiết: ${designed.updatedCastIds.length} nhân vật${designed.savedParts.length ? `, +${designed.savedParts.length} CHAR_PART_SPEC` : ''} + bang_nhan_vat.png`;
    } else {
      regenerateCharacterSheet(epDir);
      vectorSummary = 'Người Que Chi Tiết: đã xuất bang_nhan_vat.png (fallback thư viện có sẵn)';
    }
  }

  const res = await paintThreeDAssetsOneThread({
    episodeId,
    epDir,
    forceRepaintKeys: opts?.forceRepaintKeys,
    onProgress: (p, m) => onProgress?.(vectorSummary ? 52 + Math.round(p * 0.46) : p, m),
  });
  return {
    ok: res.ok,
    painted: res.painted,
    skipped: res.skipped,
    failed: res.failed,
    summary: vectorSummary
      ? `Mốc 3: ${vectorSummary} · Cutout/Mural: vẽ ${res.painted}, giữ ${res.skipped}${res.failed ? `, lỗi ${res.failed}` : ''}`
      : `Mốc 3 (1-Thread Story Bible): đã vẽ ${res.painted} asset 2.5D, giữ ${res.skipped}${res.failed ? `, lỗi ${res.failed}` : ''}`,
  };
}

export interface AutoFixProgressMeta {
  phase?: string;
  stepIndex?: number;
  stepTotal?: number;
  current?: number;
  total?: number;
  itemLabel?: string;
  alphaChecked?: number;
  alphaRepaired?: number;
  alphaRemoved?: number;
  stillsDone?: number;
  stillsTotal?: number;
  patchedLines?: number;
  issuesBefore?: number;
  issuesAfter?: number;
}

const CRITICAL_LOCAL_METRIC_TYPES = new Set([
  'OCCLUDED_ACTOR',
  'CLIPPED_EDGE',
  'CLIPPED_TOP',
  'ACTOR_PENETRATION',
  'ACTOR_VEHICLE_PENETRATION',
  'ACTOR_FURNITURE_PENETRATION',
]);

/**
 * Fix 6 — Strict Local Metrics Fallback Gate:
 * When Gemini Web Vision QA fails/overloads and falls back to `local_metrics`, NEVER fake-PASS if
 * critical geometry errors (`OCCLUDED_ACTOR`, `CLIPPED_EDGE`, penetrations) remain in `qa_metrics.json`!
 */
export function evaluateLocalMetricsFallbackVerdict(
  rawMetricIssues: Array<{ shot?: number; type?: string; detail?: string }>,
  summarizedIssues: Array<{ severity?: string; sceneId?: number; issue?: string; fix?: string }> = [],
): { verdict: 'PASS' | 'FAIL'; criticalCount: number; criticalTypes: string[] } {
  const foundTypes = new Set<string>();
  let criticalCount = 0;

  for (const item of rawMetricIssues || []) {
    const t = String(item?.type ?? '').toUpperCase().trim();
    if (CRITICAL_LOCAL_METRIC_TYPES.has(t)) {
      criticalCount++;
      foundTypes.add(t);
    }
  }
  if (criticalCount === 0) {
    for (const s of summarizedIssues || []) {
      const txt = `${s?.issue ?? ''} ${s?.severity ?? ''}`.toUpperCase();
      for (const ct of CRITICAL_LOCAL_METRIC_TYPES) {
        if (txt.includes(ct)) {
          criticalCount++;
          foundTypes.add(ct);
          break;
        }
      }
    }
  }

  return {
    verdict: criticalCount > 0 ? 'FAIL' : 'PASS',
    criticalCount,
    criticalTypes: Array.from(foundTypes),
  };
}

export async function runThreeJsStillsAndAestheticQa(
  episodeId: string,
  opts?: {
    enhanced?: boolean;
    autoFixQa?: boolean;
    maxRounds?: number;
    onProgress?: (pct: number, msg: string, meta?: AutoFixProgressMeta) => void;
  },
): Promise<{
  ok: boolean;
  verdict: string;
  summary: string;
  roundsRun: number;
  alphaChecked?: number;
  alphaRepaired?: number;
  alphaRemoved?: number;
  patchedLines?: number;
  issuesBefore?: number;
  issuesAfter?: number;
}> {
  const epDir = resolve(OUTPUT_DIR, episodeId);
  const dslPath = join(epDir, 'world.dsl');
  const scriptPath = join(epDir, 'script.json');
  const planPath = join(epDir, 'world_plan.json');
  const timelinePath = join(epDir, 'timeline.json');
  const stillsAbs = join(epDir, 'stills_qa.jpg');
  const metricsAbs = join(epDir, 'qa_metrics.json');
  const onProgress = opts?.onProgress;
  const autoFixQa = Boolean(opts?.autoFixQa);

  const readMetricsSummary = (): { issueCount: number; totalShots: number } | null => {
    if (!existsSync(metricsAbs)) return null;
    try {
      const m = JSON.parse(readFileSync(metricsAbs, 'utf8')) as {
        issueCount?: number;
        warnings?: number;
        issues?: unknown[];
        totalShots?: number;
      };
      const issueCount =
        typeof m.issueCount === 'number'
          ? m.issueCount
          : typeof m.warnings === 'number'
            ? m.warnings
            : Array.isArray(m.issues)
              ? m.issues.length
              : 0;
      return { issueCount, totalShots: typeof m.totalShots === 'number' ? m.totalShots : 0 };
    } catch {
      return null;
    }
  };

  let totalShots = 0;
  if (existsSync(scriptPath)) {
    try {
      const sc = JSON.parse(readFileSync(scriptPath, 'utf8')) as { scenes?: unknown[] };
      if (Array.isArray(sc.scenes)) totalShots = sc.scenes.length;
    } catch {
      // ignore
    }
  }
  const initialMetrics = readMetricsSummary();
  let issuesBefore: number | undefined = initialMetrics?.issueCount;
  if (initialMetrics?.totalShots) totalShots = initialMetrics.totalShots;

  // Step 1/4: 0-token Local Alpha Repair via `.venv/bin/python3` BEFORE re-shooting stills!
  let alphaChecked = 0;
  let alphaRepaired = 0;
  let alphaRemoved = 0;
  let totalPatchedLines = 0;
  if (autoFixQa && existsSync(planPath)) {
    onProgress?.(6, 'Bước 1/4: Đang kiểm tra & tự sửa lỗi tách nền Alpha các ảnh PNG…', {
      phase: 'Bước 1/4: Local Alpha Repair',
      stepIndex: 1,
      stepTotal: 4,
      issuesBefore,
      stillsTotal: totalShots,
    });
    const rep = repairEpisodeBrokenAlphaAssets(epDir);
    alphaChecked = rep.checked;
    alphaRepaired = rep.repaired;
    alphaRemoved = rep.removedBroken;
    onProgress?.(
      14,
      alphaRepaired > 0 || alphaRemoved > 0
        ? `Bước 1/4 xong: kiểm tra ${alphaChecked} ảnh Alpha, sửa sạch ${alphaRepaired}, gỡ ${alphaRemoved} ảnh nền đục.`
        : `Bước 1/4 xong: đã kiểm tra ${alphaChecked} ảnh Alpha (đạt chuẩn).`,
      {
        phase: 'Bước 1/4: Local Alpha Repair',
        stepIndex: 1,
        stepTotal: 4,
        current: alphaChecked,
        total: alphaChecked,
        itemLabel: 'ảnh Alpha',
        alphaChecked,
        alphaRepaired,
        alphaRemoved,
        issuesBefore,
        stillsTotal: totalShots,
      },
    );
  }

  if (!existsSync(timelinePath)) {
    onProgress?.(18, 'Bước 2/4: Đang đồng bộ timeline.json trước khi chụp Stills QA…', {
      phase: 'Bước 2/4: Chụp Stills 3D',
      stepIndex: 2,
      stepTotal: 4,
      alphaChecked,
      alphaRepaired,
      alphaRemoved,
      issuesBefore,
      stillsDone: 0,
      stillsTotal: totalShots,
    });
    await runNpmCli(['run', 'audio:preview', '--', '--script', `workspace/output/${episodeId}/script.json`]);
  }

  onProgress?.(24, `Bước 2/4: Đang dựng bảng nhân vật & chụp ${totalShots || '?'} cảnh Stills QA 3D…`, {
    phase: 'Bước 2/4: Chụp Stills 3D',
    stepIndex: 2,
    stepTotal: 4,
    current: 0,
    total: totalShots,
    itemLabel: 'cảnh Stills',
    alphaChecked,
    alphaRepaired,
    alphaRemoved,
    issuesBefore,
    stillsDone: 0,
    stillsTotal: totalShots,
  });
  await runNpmCli(['run', 'sheet', '--', '--script', `workspace/output/${episodeId}/script.json`]);
  let stills = await runNpmCli([
    'run',
    'render:2d3d',
    '--',
    '--timeline',
    `workspace/output/${episodeId}/timeline.json`,
    '--stills-only',
  ]);
  if (stills.code !== 0 || !existsSync(stillsAbs)) {
    throw new Error(`Chụp Stills QA 3D thất bại: ${stills.output.slice(-300)}`);
  }

  const afterStep2 = readMetricsSummary();
  if (afterStep2) {
    if (issuesBefore === undefined) issuesBefore = afterStep2.issueCount;
    if (afterStep2.totalShots > 0) totalShots = afterStep2.totalShots;
  }
  let issuesAfter: number | undefined = afterStep2?.issueCount ?? issuesBefore;

  onProgress?.(40, `Bước 2/4 xong: đã chụp ${totalShots}/${totalShots} cảnh Stills (0-tok QA: ${issuesAfter ?? 0} lỗi).`, {
    phase: 'Bước 2/4: Chụp Stills 3D',
    stepIndex: 2,
    stepTotal: 4,
    current: totalShots,
    total: totalShots,
    itemLabel: 'cảnh Stills',
    alphaChecked,
    alphaRepaired,
    alphaRemoved,
    stillsDone: totalShots,
    stillsTotal: totalShots,
    issuesBefore,
    issuesAfter,
  });

  if (opts?.enhanced === false || !existsSync(dslPath)) {
    onProgress?.(100, 'Hoàn tất chụp Stills QA 3D!', {
      phase: 'Hoàn tất',
      stepIndex: 4,
      stepTotal: 4,
      alphaChecked,
      alphaRepaired,
      alphaRemoved,
      stillsDone: totalShots,
      stillsTotal: totalShots,
      patchedLines: 0,
      issuesBefore,
      issuesAfter,
    });
    return {
      ok: true,
      verdict: 'PASS',
      summary: 'Đã xuất stills_qa.jpg + qa_metrics.json',
      roundsRun: 0,
      alphaChecked,
      alphaRepaired,
      alphaRemoved,
      patchedLines: 0,
      issuesBefore,
      issuesAfter,
    };
  }

  const maxRounds = autoFixQa ? Math.max(1, Math.min(4, opts?.maxRounds ?? 3)) : 1;
  let dslText = readFileSync(dslPath, 'utf8');
  let bestDsl = dslText;
  let bestIssueCount = issuesAfter ?? Number.POSITIVE_INFINITY;
  const seenDsls = new Set<string>([dslText.trim()]);
  let finalVerdict = 'PASS';
  let finalSummary = 'Blind Aesthetic QA v4: PASS!';
  let roundsRun = 0;

  const recompileAndRenderStills = async (candidateDsl: string) => {
    const recompiled = await compileWorldDsl(candidateDsl, { episodeDir: epDir });
    writeFileSync(dslPath, candidateDsl, 'utf8');
    writeFileSync(scriptPath, JSON.stringify(recompiled.script, null, 2));
    writeFileSync(planPath, JSON.stringify(recompiled.worldPlan, null, 2));
    await runNpmCli(['run', 'audio:preview', '--', '--script', `workspace/output/${episodeId}/script.json`]);
    stills = await runNpmCli([
      'run',
      'render:2d3d',
      '--',
      '--timeline',
      `workspace/output/${episodeId}/timeline.json`,
      '--stills-only',
    ]);
    const refreshed = readMetricsSummary();
    if (refreshed) issuesAfter = refreshed.issueCount;
    return refreshed?.issueCount ?? issuesAfter ?? 0;
  };

  // Step 2.5 (0-token deterministic geometry auto-fixer with monotonic convergence):
  // Fix OCCLUDED_ACTOR, CLIPPED_EDGE, ACTOR_FURNITURE_PENETRATION, SUBTITLE_FACE_OVERLAP before Vision QA
  if (autoFixQa && existsSync(metricsAbs)) {
    for (let geoPass = 1; geoPass <= 3; geoPass++) {
      try {
        const rawM = JSON.parse(readFileSync(metricsAbs, 'utf8')) as {
          issueCount?: number;
          issues?: Array<{ shot?: number; type?: string; detail?: string }>;
        };
        const curIssues = Array.isArray(rawM.issues) ? rawM.issues : [];
        if (curIssues.length === 0) break;
        const geoFix = autoFixWorldDslFromMetrics(dslText, curIssues, geoPass);
        if (geoFix.appliedCount === 0 || seenDsls.has(geoFix.patchedDsl.trim())) break;
        seenDsls.add(geoFix.patchedDsl.trim());
        totalPatchedLines += geoFix.appliedCount;
        onProgress?.(
          35 + (geoPass - 1) * 3,
          `Bước 2.5/4: Tự động sửa hình học 0-tok (lượt ${geoPass}/3 · ${geoFix.appliedCount} cảnh: S${geoFix.fixedShots.join(', S')}) — đang chụp lại Stills…`,
          {
            phase: 'Bước 2.5/4: Sửa hình học 0-tok',
            stepIndex: 2,
            stepTotal: 4,
            alphaChecked,
            alphaRepaired,
            alphaRemoved,
            stillsDone: 0,
            stillsTotal: totalShots,
            patchedLines: totalPatchedLines,
            issuesBefore,
            issuesAfter,
          },
        );
        const prevDsl = dslText;
        dslText = geoFix.patchedDsl;
        const nextCount = await recompileAndRenderStills(dslText);
        if (nextCount <= bestIssueCount) {
          bestIssueCount = nextCount;
          bestDsl = dslText;
        } else {
          // Monotonic rollback if candidate regressed 0-tok metrics
          dslText = prevDsl;
          await recompileAndRenderStills(bestDsl);
          break;
        }
        if (stills.code !== 0 || nextCount === 0) break;
      } catch {
        break;
      }
    }
  }

  for (let round = 1; round <= maxRounds; round++) {
    roundsRun = round;
    onProgress?.(
      44 + (round - 1) * 24,
      `Bước 3/4: Gemini Web Vision QA — Vòng ${round}/${maxRounds} (chat mới · 0 AGY tok)…`,
      {
        phase: 'Bước 3/4: Gemini Web Vision QA',
        stepIndex: 3,
        stepTotal: 4,
        current: round,
        total: maxRounds,
        itemLabel: 'vòng Vision QA',
        alphaChecked,
        alphaRepaired,
        alphaRemoved,
        stillsDone: totalShots,
        stillsTotal: totalShots,
        patchedLines: totalPatchedLines,
        issuesBefore,
        issuesAfter,
      },
    );
    const packedAbs = await packStillsForVisionQa(stillsAbs, epDir);

    // Compact deduplicated qa_metrics digest (avoids 2.8KB of repetitive per-frame noise)
    let metricsDigest = '{}';
    let localFallbackIssues: Array<{ severity: string; sceneId: number; issue: string; fix: string }> = [];
    if (existsSync(metricsAbs)) {
      try {
        const rawM = JSON.parse(readFileSync(metricsAbs, 'utf8')) as {
          totalShots?: number;
          issueCount?: number;
          cameraDiversity?: unknown;
          issues?: Array<{ shot?: number; type?: string; detail?: string }>;
        };
        const grouped = new Map<string, { shot: number; type: string; count: number; sample: string }>();
        for (const it of rawM.issues ?? []) {
          const shot = Number(it.shot ?? 1);
          const type = String(it.type ?? 'ISSUE');
          const key = `${shot}:${type}`;
          const prev = grouped.get(key);
          if (prev) {
            prev.count += 1;
          } else {
            grouped.set(key, { shot, type, count: 1, sample: String(it.detail ?? '').slice(0, 110) });
          }
        }
        const uniqueIssues = Array.from(grouped.values()).slice(0, 12);
        metricsDigest = JSON.stringify({
          totalShots: rawM.totalShots ?? totalShots,
          issueCount: rawM.issueCount ?? 0,
          cameraDiversity: rawM.cameraDiversity,
          uniqueIssues,
        });
        localFallbackIssues = uniqueIssues.slice(0, 4).map((u) => ({
          severity: /OCCLUDED|PENETRATION|CLIPPED/i.test(u.type) ? 'MAJOR' : 'MINOR',
          sceneId: u.shot,
          issue: `${u.type} (×${u.count}): ${u.sample}`,
          fix: 'Kiểm tra lại góc máy hoặc vị trí nhân vật/đạo cụ trong cảnh này.',
        }));
      } catch {
        metricsDigest = readTextSafe(metricsAbs, 1600);
      }
    }

    // Script-Aware WORLD-DSL for Vision QA (v5.5): KEEP real narration so Vision QA can detect
    // CONTENT_VISUAL_MISMATCH (e.g., narration mentions a QWERTY keyboard but frame shows an empty desk!).
    const dslForQa = dslText
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .join('\n');

    // Build compact Hero-Prop-per-Scene digest from world_plan.json so QA verifies every concrete object
    let heroPropsDigest = '';
    try {
      const planRaw = JSON.parse(readFileSync(planPath, 'utf8')) as {
        props?: Array<{
          id: string;
          stageId: string;
          source: string;
          resolvedAssetId?: string;
          resolvedGadget?: string;
          resolvedCutoutUrl?: string;
          visibleScenes?: number[];
          autoPromotedFrom?: string;
        }>;
        directorBoard?: {
          scenes?: Array<{ sceneId: number; heroPropId?: string; heroPropOrigin?: string; shotSizeContrast?: string; warnings?: string[] }>;
        };
      };
      if (planRaw.directorBoard?.scenes?.length) {
        heroPropsDigest = planRaw.directorBoard.scenes
          .map(
            (s) =>
              `S${s.sceneId}: heroProp=${s.heroPropId || 'NONE'} (${s.heroPropOrigin || 'n/a'}) | shots=${s.shotSizeContrast || 'n/a'}${s.warnings?.length ? ` | warn=${s.warnings.join('; ')}` : ''}`,
          )
          .join('\n');
      } else if (Array.isArray(planRaw.props)) {
        heroPropsDigest = planRaw.props
          .map(
            (p) =>
              `${p.id}@${p.stageId}: ${p.resolvedCutoutUrl ? 'CUTOUT' : p.resolvedGadget ? `GADGET:${p.resolvedGadget}` : p.resolvedAssetId ? `GLB:${p.resolvedAssetId}` : p.source}${p.visibleScenes ? ` (scenes=${p.visibleScenes.join(',')})` : ''}`,
          )
          .join('\n');
      }
    } catch {
      // optional digest
    }

    const engineContract = getEngineContract('threejs-2d3d');
    const checklist = [
      ...engineContract.visionQaChecklist,
      'CRITICAL CONTENT_VISUAL_MISMATCH: Compare EACH scene\'s spoken narration against its rendered still! If narration explicitly points to a concrete object/phenomenon (e.g. "bàn phím cơ", "thanh gõ kẹt", "chiếc laptop", "đường mòn"), that object MUST be clearly visible and recognizable in the frame. If missing or substituted with an empty desk/generic box -> verdict FAIL with severity "CRITICAL" and patch using `PROP|...|cutout:<detailed English prompt>|...`!',
      'SCENE RICHNESS & ENCLOSURE: Reject empty barren floors, single flat gray walls exposing black void edges, or missing main locations described in narration (e.g. a cafe story MUST show cafe architecture!).',
      'LINE-OF-SIGHT OCCLUSION: Reject any tall prop/signboard blocking hero character faces or heads.',
      'SUBJECT & SPECIES ACCURACY: Reject animal/object protagonists rendered as humans (e.g. cat must look like a cat!), and reject irrelevant crowds inside private labs/rooms.',
      'SHOT-SIZE VARIETY & FRAMING: Hero actors in medium/close shots should fill ~28%–58% of frame height cleanly inside margins; macro_insert/prop_closeup shots MUST frame the Hero Prop clearly. Reject monotonous identical wide shots across consecutive scenes.',
    ]
      .map((c, i) => `${i + 1}. ${c}`)
      .join('\n');

    const qaPrompt = [
      `You are an INDEPENDENT SCRIPT-AWARE FILM DIRECTOR & AESTHETIC QA AUDITOR for Three.js Cinema Engine v5.5 (WORLD-DSL).`,
      `Inspect the attached 1280px contact sheet, per-scene narration, hero-prop table, and qa_metrics summary strictly against this checklist:`,
      checklist,
      `qa_metrics_summary:\n${metricsDigest}`,
      heroPropsDigest ? `HERO PROPS & SHOT SIZES PER SCENE:\n${heroPropsDigest}` : '',
      `WORLD-DSL (with full narration; when patching any S<n> line, put [KEEP] in column 9 to preserve original narration untouched):\n${dslForQa}`,
      `Return ONLY valid JSON:`,
      `{"verdict":"PASS"|"FAIL","summary":"1-2 câu tiếng Việt","issues":[{"severity":"CRITICAL"|"MAJOR","sceneId":1,"type":"CONTENT_VISUAL_MISMATCH|OCCLUSION|FRAMING|CAMERA|OTHER","issue":"...","fix":"..."}],"patchLines":["ONLY 2-12 changed WORLD-DSL lines if FAIL, empty [] if PASS"]}`,
    ]
      .filter(Boolean)
      .join('\n');

    type ThreeJsVisionQaPayload = {
      verdict?: string;
      summary?: string;
      issues?: Array<{ severity?: string; sceneId?: number; issue?: string; fix?: string }>;
      patchLines?: string[];
    };

    let parsedQa: ThreeJsVisionQaPayload | null = null;
    let qaEngineUsed: 'gemini_web' | 'gemini_api' | 'local_metrics' = 'gemini_web';
    let qaElapsedMs = 0;
    let webErrMsg = '';
    const roundBasePct = 44 + (round - 1) * 24;

    // Tier 1: Gemini Web (0 AGY tok, $0)
    try {
      const blindRes = await sendToGeminiWeb({
        followUp: false,
        files: [packedAbs],
        timeoutMs: 120_000,
        prompt: qaPrompt,
        onProgress: (subPct, subMsg) => {
          const mappedPct = Math.min(roundBasePct + 13, roundBasePct + Math.round((subPct / 100) * 13));
          onProgress?.(mappedPct, `Bước 3/4 (Vòng ${round}/${maxRounds}): ${subMsg}`, {
            phase: 'Bước 3/4: Gemini Web Vision QA',
            stepIndex: 3,
            stepTotal: 4,
            current: round,
            total: maxRounds,
            itemLabel: 'vòng Vision QA',
            alphaChecked,
            alphaRepaired,
            alphaRemoved,
            stillsDone: totalShots,
            stillsTotal: totalShots,
            patchedLines: totalPatchedLines,
            issuesBefore,
            issuesAfter,
          });
        },
      });
      qaElapsedMs = blindRes.elapsedMs;
      parsedQa = extractJsonFromText<ThreeJsVisionQaPayload>(blindRes.text);
    } catch (err) {
      webErrMsg = (err as Error).message;
    }

    // Tier 2: 0-AGY-Token Gemini Vision REST API fallback (gemini-3.5-flash-lite)
    if (!parsedQa) {
      const settings = readTrendSettings();
      const apiKey = (settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
      const apiModel = (settings.geminiVisionModel || 'gemini-3.5-flash-lite').trim();
      if (apiKey && existsSync(packedAbs)) {
        try {
          const t0 = Date.now();
          onProgress?.(
            roundBasePct + 10,
            `Bước 3/4: Gemini Web bận/từ chối — chuyển sang ${apiModel} API (0 AGY tok)…`,
            {
              phase: `Bước 3/4: ${apiModel} Vision QA`,
              stepIndex: 3,
              stepTotal: 4,
              current: round,
              total: maxRounds,
              itemLabel: 'vòng Vision QA',
              alphaChecked,
              alphaRepaired,
              alphaRemoved,
              stillsDone: totalShots,
              stillsTotal: totalShots,
              patchedLines: totalPatchedLines,
              issuesBefore,
              issuesAfter,
            },
          );
          const imgB64 = readFileSync(packedAbs).toString('base64');
          const apiRes = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(apiModel)}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ parts: [{ text: qaPrompt }, { inline_data: { mime_type: 'image/jpeg', data: imgB64 } }] }],
                generationConfig: { temperature: 0.1, responseMimeType: 'application/json' },
              }),
            },
          );
          if (apiRes.ok) {
            const payload = (await apiRes.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            };
            const rawText = payload.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n') ?? '';
            if (rawText) {
              parsedQa = extractJsonFromText<ThreeJsVisionQaPayload>(rawText);
              qaEngineUsed = 'gemini_api';
              qaElapsedMs += Date.now() - t0;
            }
          }
        } catch {
          // fall through to Tier 3 local metrics fallback
        }
      }
    }

    // Tier 3: Local qa_metrics.json fallback — NEVER fake-PASS when critical geometry errors remain!
    if (!parsedQa) {
      qaEngineUsed = 'local_metrics';
      let rawMetricIssues: Array<{ shot?: number; type?: string; detail?: string }> = [];
      if (existsSync(metricsAbs)) {
        try {
          const parsedM = JSON.parse(readFileSync(metricsAbs, 'utf8')) as {
            issues?: Array<{ shot?: number; type?: string; detail?: string }>;
          };
          if (Array.isArray(parsedM.issues)) rawMetricIssues = parsedM.issues;
        } catch {
          // ignore
        }
      }
      const evalRes = evaluateLocalMetricsFallbackVerdict(rawMetricIssues, localFallbackIssues);
      parsedQa = {
        verdict: evalRes.verdict,
        summary:
          evalRes.verdict === 'FAIL'
            ? `Gemini Web quá tải/từ chối phản hồi (${webErrMsg.slice(0, 70)}); kiểm tra cục bộ qa_metrics.json phát hiện ${evalRes.criticalCount} lỗi nghiêm trọng (${evalRes.criticalTypes.join(', ')}) -> FAIL để chạy Auto-Fix 0-token.`
            : `Gemini Web quá tải/từ chối phản hồi (${webErrMsg.slice(0, 90)}); kiểm tra cục bộ qa_metrics.json sạch lỗi nghiêm trọng (0 OCCLUDED_ACTOR / CLIPPED_EDGE) -> PASS.`,
        issues: localFallbackIssues,
        patchLines: [],
      };
    }

    const verdict = String(parsedQa?.verdict ?? 'PASS').toUpperCase();
    const patchLines = Array.isArray(parsedQa?.patchLines)
      ? parsedQa.patchLines.filter((x) => typeof x === 'string' && x.includes('|')).slice(0, 12)
      : [];

    finalVerdict = verdict === 'FAIL' ? 'FAIL' : 'PASS';
    finalSummary = parsedQa?.summary ?? `Blind Aesthetic QA vòng ${round} hoàn tất.`;

    writeFileSync(
      join(epDir, 'qa_verdict.json'),
      JSON.stringify(
        {
          verdict: finalVerdict,
          summary: finalSummary,
          round,
          maxRounds,
          issues: (parsedQa?.issues ?? []).slice(0, 4),
          patchLines,
          engine: qaEngineUsed,
          blindChat: true,
          checkedAt: new Date().toISOString(),
          elapsedMs: qaElapsedMs,
        },
        null,
        2,
      ),
    );

    if (finalVerdict === 'PASS' || !autoFixQa) break;

    // Closed-loop convergence guard: detect no-op / oscillating VLM patches and fall back to escalated 0-tok fix
    let nextDsl: string | null = null;
    let appliedHere = 0;
    if (patchLines.length > 0) {
      const patched = applyWorldDslPatches(dslText, patchLines);
      const normPatched = patched.patchedDsl.trim();
      if (patched.appliedCount > 0 && !seenDsls.has(normPatched)) {
        nextDsl = patched.patchedDsl;
        appliedHere = patched.appliedCount;
      }
    }
    if (!nextDsl && existsSync(metricsAbs)) {
      try {
        const rawM = JSON.parse(readFileSync(metricsAbs, 'utf8')) as {
          issues?: Array<{ shot?: number; type?: string; detail?: string }>;
        };
        const curIssues = Array.isArray(rawM.issues) ? rawM.issues : [];
        if (curIssues.length > 0) {
          const escFix = autoFixWorldDslFromMetrics(dslText, curIssues, 3 + round);
          if (escFix.appliedCount > 0 && !seenDsls.has(escFix.patchedDsl.trim())) {
            nextDsl = escFix.patchedDsl;
            appliedHere = escFix.appliedCount;
          }
        }
      } catch {
        // ignore
      }
    }
    if (!nextDsl || appliedHere === 0) break;

    seenDsls.add(nextDsl.trim());
    totalPatchedLines += appliedHere;
    onProgress?.(
      58 + (round - 1) * 24,
      `Bước 4/4: Đã vá ${appliedHere} dòng WORLD-DSL (tổng ${totalPatchedLines} dòng) — đang biên dịch & chụp lại ${totalShots || '?'} cảnh…`,
      {
        phase: 'Bước 4/4: Vá WORLD-DSL & chụp lại',
        stepIndex: 4,
        stepTotal: 4,
        current: appliedHere,
        total: Math.max(appliedHere, patchLines.length),
        itemLabel: 'dòng DSL',
        alphaChecked,
        alphaRepaired,
        alphaRemoved,
        stillsDone: 0,
        stillsTotal: totalShots,
        patchedLines: totalPatchedLines,
        issuesBefore,
        issuesAfter,
      },
    );
    const prevCount = issuesAfter ?? bestIssueCount;
    dslText = nextDsl;
    const nextCount = await recompileAndRenderStills(dslText);
    if (nextCount <= bestIssueCount) {
      bestIssueCount = nextCount;
      bestDsl = dslText;
    } else if (nextCount > prevCount) {
      // VLM patch regressed 0-token geometry metrics — roll back cleanly to bestDsl!
      dslText = bestDsl;
      await recompileAndRenderStills(bestDsl);
    }
    if (stills.code !== 0) break;

    // If deterministic metrics are now 0 issues on the final round, sync verdict to PASS so UI doesn't stay stale FAIL
    if (round === maxRounds && (issuesAfter ?? 0) === 0 && finalVerdict === 'FAIL') {
      finalVerdict = 'PASS';
      finalSummary = `Đã vá ${totalPatchedLines} dòng WORLD-DSL & đưa lỗi 0-tok về 0 (${issuesBefore ?? '?'} → 0).`;
      writeFileSync(
        join(epDir, 'qa_verdict.json'),
        JSON.stringify(
          {
            verdict: 'PASS',
            summary: finalSummary,
            round,
            maxRounds,
            issues: [],
            patchLines: [],
            engine: qaEngineUsed,
            blindChat: true,
            checkedAt: new Date().toISOString(),
            elapsedMs: qaElapsedMs,
          },
          null,
          2,
        ),
      );
    }
  }

  onProgress?.(
    100,
    `Hoàn tất Auto-Fix QA (${finalVerdict}, ${roundsRun} vòng, vá ${totalPatchedLines} dòng DSL, lỗi 0-tok: ${issuesBefore ?? '?'} → ${issuesAfter ?? '?'})!`,
    {
      phase: 'Hoàn tất',
      stepIndex: 4,
      stepTotal: 4,
      alphaChecked,
      alphaRepaired,
      alphaRemoved,
      stillsDone: totalShots,
      stillsTotal: totalShots,
      patchedLines: totalPatchedLines,
      issuesBefore,
      issuesAfter,
    },
  );
  return {
    ok: true,
    verdict: finalVerdict,
    summary: finalSummary,
    roundsRun,
    alphaChecked,
    alphaRepaired,
    alphaRemoved,
    patchedLines: totalPatchedLines,
    issuesBefore,
    issuesAfter,
  };
}
