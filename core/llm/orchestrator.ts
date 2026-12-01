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
  saveCachedDna,
  saveVisionCache,
  sanitizeItemId,
  type TopicSummaryEntry,
} from '../trends/radar.js';
import type { PlatformId, ViralDnaSpec, VisualClass, VisualThumbnailSignals } from '../trends/types.js';
import { extractJsCodeFromText, extractJsonFromText, sendToGeminiWeb } from './gemini_web.js';
import {
  getEngineContract,
  readEngineQuickRef,
  resolveEngineAttachmentFiles,
  resolveEngineReferenceWorld,
} from './engine_contracts.js';

const ROOT = resolve('.');
const OUTPUT_DIR = resolve(ROOT, 'workspace/output');
const BGM_DIR = resolve(ROOT, 'workspace/assets/bgm');
const MEMORY_PATH = resolve(ROOT, 'workspace/STUDIO_MEMORY.md');
const TOPIC_SUMMARY_CACHE_PATH = resolve(ROOT, 'workspace/trends/topic_summary_cache.json');
const WORLDS_DIR = resolve(ROOT, 'engines/threejs-2d3d/worlds');
const SKILL_CLONER_PATH = resolve(ROOT, '.agents/skills/viral-video-cloner/SKILL.md');

function buildEnhancedSkillPack(engine: string): string {
  const skillExcerpt = readTextSafe(SKILL_CLONER_PATH, 2400);
  const contract = getEngineContract(engine);
  const rules = [
    `STUDIO PRODUCTION RULES (MANDATORY — ENHANCED MODE · ${contract.displayName} v${contract.version}):`,
    `1. EPISODE VARIETY & YPP SAFETY: Never repeat the same hook motif, background palette, mood lighting, or camera rhythm from recent episodes in STUDIO_MEMORY.`,
    `2. CONTENT-DRIVEN SIZING: Let the story's natural time jumps, locations, and roles dictate shot count (5–14 scenes) and named cast size (2–6+ characters). Never force arbitrary fixed counts.`,
    `3. VISUAL-FIRST STAGING: Prefer animated 3D props and crisp CanvasTexture vector signs over text walls or system emoji glyphs. Keep camera sightlines clear of poles/trees.`,
    `4. CROWD & QUANTITY PARITY: Whenever narration mentions a crowd or multiple items ("đông đúc", "cả thị trấn", "hàng loạt", "gấp đôi"), stage 6–10+ staggered figures or exact object multiples — never 2 isolated figures.`,
    `5. ZERO-COLLISION PHYSICS & CONTINUITY: Moving vehicles and walkers must use phase-separated lanes or yielding so they never clip through each other. Anchor all feet at y >= 0. Visual traits established earlier (damage, props, outfits) MUST persist across all subsequent shots.`,
  ];
  contract.promptRules.forEach((rule, idx) => {
    rules.push(`${6 + idx}. ${rule}`);
  });
  if (skillExcerpt) {
    rules.push(`\nSKILL REFERENCE (viral-video-cloner excerpt):\n${skillExcerpt}`);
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
  const m = topic.match(/\b(\d{1,3})\s*(?:s|sec|secs|seconds|giây|giay)\b/i);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 8 && n <= 300 ? Math.round(n) : null;
}

function buildEpisodeSchemaGuide(engine: string, brief: Record<string, unknown>): string {
  const lang = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const isEn = lang === 'en';
  const topicText = String(brief.topic ?? '');
  const topicDur = extractExplicitDurationFromTopic(topicText);
  const rawDur = Number(brief.targetDurationSec ?? 45);
  const baseDur = Number.isFinite(rawDur) && rawDur >= 8 && rawDur <= 300 ? Math.round(rawDur) : 45;
  // If user explicitly wrote a short duration like "16s" in the topic while form stayed on default (40/45/60), honor the topic duration
  const dur =
    topicDur !== null && (rawDur === 0 || rawDur === 40 || rawDur === 45 || rawDur === 60)
      ? topicDur
      : baseDur;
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

export async function createEpisodeViaGeminiWeb(
  brief: Record<string, unknown>,
  opts: {
    autoPipeline?: boolean;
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

  const schemaGuide = buildEpisodeSchemaGuide(engine, brief);
  const skillPack = enhanced ? `\n${buildEnhancedSkillPack(engine)}\n` : '';
  const prompt = [
    `You are the Head Script Architect for TrendingStudio.`,
    `Create a complete, production-ready "script.json" for episode "${episodeId}".`,
    skillPack,
    `ANTI-REPETITION MEMORY (do NOT repeat recent episode topics, hook motifs, or color palettes):\n${memorySnippet}`,
    `\nUSER BRIEF:\n${JSON.stringify(brief, null, 2)}${dnaExtra}`,
    `\n${schemaGuide}`,
    `\nOUTPUT RULE: Return ONLY one valid JSON object for script.json inside a \`\`\`json ... \`\`\` code block. No extra commentary.`,
  ].filter(Boolean).join('\n');

  opts.onProgress?.(8, `Đang gửi yêu cầu viết kịch bản (${engine}${enhanced ? ' · Enhanced' : ''}) sang Gemini Web…`);
  let reply = await sendToGeminiWeb({
    prompt,
    timeoutMs: 240_000,
    onProgress: (p, m) => opts.onProgress?.(Math.min(52, Math.round(p * 0.55)), m),
  });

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

        // Enhanced Mode: 1-round self-fix loop (either fix runtime/syntax crash OR inspect stills_qa.jpg + qa_metrics.json)
        if (enhanced && generatedWorld) {
          const stillsAbs = join(epDir, 'stills_qa.jpg');
          const metricsAbs = join(epDir, 'qa_metrics.json');
          try {
            if (stills.code !== 0) {
              opts.onProgress?.(90, 'Enhanced: Render 3D bị lỗi — đang gửi log lỗi để Gemini Web tự sửa world.js…');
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
            } else if (existsSync(stillsAbs)) {
              opts.onProgress?.(90, 'Enhanced: Đang gửi stills_qa.jpg để Gemini Web tự soi & tinh chỉnh bố cục + góc máy Cinema V2…');
              const metricsText = existsSync(metricsAbs) ? readTextSafe(metricsAbs, 3000) : 'No qa_metrics.json';
              const qaChecklist = engineContract.visionQaChecklist.map((c, i) => `${i + 1}. ${c}`).join('\n');
              const qaFixReply = await sendToGeminiWeb({
                followUp: true,
                files: [stillsAbs],
                timeoutMs: 240_000,
                prompt: [
                  `BLIND DIRECTOR SELF-QA (ENHANCED MODE · ${engineContract.displayName} v${engineContract.version}): Inspect the attached "stills_qa.jpg" contact sheet rendered from your "${worldName}.js", plus qa_metrics.json below.`,
                  `qa_metrics.json:\n${metricsText}`,
                  `Mandatory Visual Audit Checklist:\n${qaChecklist}`,
                  `If all frames look clean, varied, well-lit, and production-ready, reply ONLY with: NO_CHANGES_NEEDED`,
                  `Otherwise, fix ALL CRITICAL/MAJOR visual/camera/lighting issues and return ONLY the complete improved ESM JavaScript code for "${worldName}.js" inside a \`\`\`javascript ... \`\`\` block.`,
                ].join('\n'),
              });
              if (/NO_CHANGES_NEEDED/i.test(qaFixReply.text) && !qaFixReply.text.includes('```')) {
                pipelineSteps.push({
                  step: 'enhanced_3d_vision_qa',
                  ok: true,
                  summary: 'Gemini Web tự soi stills_qa.jpg: đạt chuẩn, không cần sửa thêm',
                });
              } else {
                const improvedCode = extractJsCodeFromText(qaFixReply.text);
                if (improvedCode.includes('createWorld')) {
                  writeFileSync(targetWorldAbs, improvedCode);
                  opts.onProgress?.(95, 'Enhanced: Đang render lại stills_qa.jpg sau khi Gemini Web tự sửa 3D…');
                  stills = await runNpmCli(['run', 'render:2d3d', '--', '--timeline', `workspace/output/${episodeId}/timeline.json`, '--stills-only']);
                  pipelineSteps.push({
                    step: 'enhanced_3d_vision_qa',
                    ok: stills.code === 0,
                    summary: stills.code === 0
                      ? 'Gemini Web đã tự soi stills_qa.jpg, sửa bố cục 3D & render lại thành công'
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

  const metrics = readTextSafe(join(epDir, 'qa_metrics.json'), 3000);
  const script = readTextSafe(join(epDir, 'script.json'), 4500);
  let detectedEngine = 'threejs-2d3d';
  try {
    const parsedScript = JSON.parse(readFileSync(join(epDir, 'script.json'), 'utf8')) as { engine?: string };
    if (parsedScript.engine) detectedEngine = parsedScript.engine;
  } catch {
    // fallback default
  }
  const qaContract = getEngineContract(detectedEngine);
  const qaChecks = qaContract.visionQaChecklist.map((c, i) => `${i + 1}. ${c}`).join('\n');

  const prompt = [
    `You are the Blind Director QA Reviewer for TrendingStudio (${qaContract.displayName} v${qaContract.version}, 9:16 vertical short-form videos).`,
    `Inspect the attached contact sheet image carefully against the script and 0-token QA metrics below.`,
    `Audit Checklist:\n${qaChecks}`,
    `qa_metrics.json:\n${metrics || '(none)'}`,
    `script.json (excerpt):\n${script || '(none)'}`,
    `Return ONLY valid JSON (at most 3 highest-priority issues):`,
    `{
  "verdict": "PASS" | "FAIL",
  "summary": "1-2 sentence concise audit in Vietnamese",
  "issues": [
    { "severity": "CRITICAL" | "MAJOR" | "MINOR", "sceneId": 1, "issue": "Mô tả lỗi bằng tiếng Việt", "fix": "Cách sửa cụ thể" }
  ]
}`,
  ].join('\n');

  const res = await sendToGeminiWeb({
    prompt,
    files: [stillsPath],
    timeoutMs: 120_000,
    onProgress,
  });

  const parsed = extractJsonFromText<{
    verdict?: string;
    summary?: string;
    issues?: BlindQaVerdict['issues'];
  }>(res.text);

  const qa: BlindQaVerdict = {
    verdict: String(parsed.verdict).toUpperCase() === 'FAIL' ? 'FAIL' : 'PASS',
    summary: String(parsed.summary ?? 'Đã kiểm tra xong bằng Gemini Web.'),
    issues: Array.isArray(parsed.issues) ? parsed.issues.slice(0, 3) : [],
    engine: 'gemini_web',
    checkedAt: new Date().toISOString(),
    elapsedMs: res.elapsedMs,
  };

  writeFileSync(join(epDir, 'qa_verdict.json'), JSON.stringify(qa, null, 2));
  return { ok: true, qa };
}
