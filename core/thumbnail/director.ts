import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sendToGeminiWeb } from '../llm/gemini_web.js';
import { readTrendSettings } from '../trends/radar.js';
import {
  THUMBNAIL_LANGUAGES,
  type FrameCandidate,
  type ThumbnailArchetypeId,
  type ThumbnailBet,
  type ThumbnailColorPresetId,
  type ThumbnailLanguage,
  type ThumbnailPlatformId,
  type ThumbnailSuggestResult,
} from './types.js';

const VALID_ARCHETYPES = new Set<ThumbnailArchetypeId>([
  'depth',
  'shock',
  'cinema',
  'arrow',
  'before_after',
  'vs',
  'proof',
  'clean',
]);

const VALID_COLORS = new Set<ThumbnailColorPresetId>(['yellow', 'red', 'cyan', 'white', 'lime', 'gold']);

export interface ThumbnailContextSummary {
  title: string;
  hookLine: string;
  defaultHookCaption: string;
  contentSummary: string;
  lang: ThumbnailLanguage;
  engineKind: string;
}

function deriveDefaultHookCaption(title: string, summary: string, lang: ThumbnailLanguage): string {
  const combined = `${title} ${summary}`;
  if (/một\s+tháng\s+lương/i.test(combined)) return '1 THÁNG LƯƠNG?!';
  const priceOrStat = /(\d+[.,]?\d*\s?(?:%|hkd|usd|tệ|nd[t]?|tỷ|triệu|nghìn|năm|tháng|giờ|lần|k|m|b|\$))/i.exec(combined);
  if (priceOrStat) {
    const val = priceOrStat[1].replace(/\s+/g, ' ').trim().toUpperCase();
    return `${val}?!`.slice(0, 22);
  }
  if (/có\s+đáng/i.test(combined)) return 'CÓ ĐÁNG TIỀN?!';
  if (lang === 'en') return 'WORTH IT?!';
  if (lang === 'zh') return '到底值不值?!';
  if (lang === 'ja') return '本当に価値ある?!';
  if (lang === 'ko') return '진짜 가치 있을까?!';
  if (lang === 'es') return '¿VALE LA PENA?!';
  return 'SỰ THẬT GÂY SỐC!';
}

function normalizeThumbnailLang(raw?: string | null): ThumbnailLanguage {
  const s = String(raw || '').toLowerCase();
  if (s.startsWith('en')) return 'en';
  if (s.startsWith('zh')) return 'zh';
  if (s.startsWith('ja')) return 'ja';
  if (s.startsWith('ko')) return 'ko';
  if (s.startsWith('es')) return 'es';
  return 'vi';
}

function condenseLines(items: Array<string | undefined | null>, maxChars: number): string {
  const clean = items
    .map((s) => String(s || '').replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  if (!clean.length) return '';
  // Sample start, middle, and ending if too long so full narrative arc is preserved
  const joined = clean.join(' · ');
  if (joined.length <= maxChars) return joined;
  if (clean.length <= 4) return joined.slice(0, maxChars);
  const picks = [
    clean[0],
    clean[Math.floor(clean.length * 0.35)],
    clean[Math.floor(clean.length * 0.7)],
    clean[clean.length - 1],
  ];
  return picks.join(' → ').slice(0, maxChars);
}

/**
 * Reads title + full narrative summary (~750 chars across start, climax, and ending)
 * from episode metadata across ALL formats (script.json, dub_project.json, recap_project.json) at 0 tokens.
 */
export function extractCompactVideoContext(params: {
  episodeDir: string;
  dubDir?: string | null;
  recapDir?: string | null;
  fallbackId: string;
  targetLang?: ThumbnailLanguage;
}): ThumbnailContextSummary {
  const readJsonSafe = <T>(p: string): T | null => {
    if (!existsSync(p)) return null;
    try {
      return JSON.parse(readFileSync(p, 'utf8')) as T;
    } catch {
      return null;
    }
  };

  const script = readJsonSafe<{
    title?: string;
    topic?: string;
    language?: string;
    engine?: string;
    ai?: {
      worldContext?: string;
      anchors?: Array<{ name?: string; type?: string; description?: string }>;
    };
    scenes?: Array<{ text?: string; narration?: string; visual?: string; aiShot?: { prompt?: string } }>;
  }>(join(params.episodeDir, 'script.json'));

  const dubMeta = readJsonSafe<{
    title?: string;
    sourceTitle?: string;
    targetLang?: string;
  }>(join(params.episodeDir, 'dub_meta.json'));

  const dubProject = params.dubDir
    ? readJsonSafe<{
        translatedTitle?: string;
        sourceTitle?: string;
        sourceDescription?: string;
        targetLang?: string;
        blueprint?: { title?: string; summary?: string };
        segments?: Array<{ translated?: string; text?: string }>;
      }>(join(params.dubDir, 'dub_project.json'))
    : null;

  const recapMeta = readJsonSafe<{
    title?: string;
    translatedTitle?: string;
    hookTitle?: string;
    targetLang?: string;
  }>(join(params.episodeDir, 'recap_meta.json'));

  const recapProject = params.recapDir
    ? readJsonSafe<{
        translatedTitle?: string;
        sourceTitle?: string;
        targetLang?: string;
        characterAliases?: Array<{ alias?: string; role?: string }>;
        storyBible?: {
          premise?: string;
          storyArc?: string;
          verifiedFacts?: string[];
          logline?: string;
          hook?: string;
          theme?: string;
        };
        beats?: Array<{ narrationText?: string; voiceover?: string; summary?: string }>;
      }>(join(params.recapDir, 'recap_project.json'))
    : null;

  const detectedLang = normalizeThumbnailLang(
    recapProject?.targetLang ||
      recapMeta?.targetLang ||
      dubProject?.targetLang ||
      dubMeta?.targetLang ||
      script?.language ||
      'vi',
  );
  const lang: ThumbnailLanguage = params.targetLang ? normalizeThumbnailLang(params.targetLang) : detectedLang;

  const title = (
    recapMeta?.hookTitle ||
    recapProject?.translatedTitle ||
    recapMeta?.translatedTitle ||
    dubProject?.translatedTitle ||
    dubProject?.blueprint?.title ||
    dubMeta?.title ||
    script?.title ||
    dubProject?.sourceTitle ||
    dubMeta?.sourceTitle ||
    recapProject?.sourceTitle ||
    params.fallbackId
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);

  const firstHook = (
    recapProject?.storyBible?.hook ||
    recapProject?.storyBible?.premise ||
    recapProject?.storyBible?.logline ||
    recapProject?.beats?.[0]?.narrationText ||
    recapProject?.beats?.[0]?.voiceover ||
    dubProject?.blueprint?.summary ||
    dubProject?.segments?.slice(0, 2).map((s) => s.translated || s.text || '').join(' ') ||
    script?.scenes?.[0]?.narration ||
    script?.scenes?.[0]?.text ||
    ''
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);

  let contentSummary = '';
  if (recapProject) {
    const castStr = (recapProject.characterAliases || [])
      .slice(0, 4)
      .map((c) => c.alias || '')
      .filter(Boolean)
      .join(', ');
    const factsStr = (recapProject.storyBible?.verifiedFacts || []).slice(0, 2).join('; ');
    const bible = [
      recapProject.storyBible?.premise || recapProject.storyBible?.logline || recapProject.storyBible?.hook,
      recapProject.storyBible?.storyArc || recapProject.storyBible?.theme,
      castStr ? `Nhân vật chính: ${castStr}` : '',
      factsStr ? `Chi tiết thực tế: ${factsStr}` : '',
    ]
      .filter(Boolean)
      .join(' — ');
    const beatArc = condenseLines(
      (recapProject.beats || []).map((b) => b.narrationText || b.voiceover || b.summary),
      260,
    );
    contentSummary = (bible.length >= 620 ? bible : [bible, beatArc].filter(Boolean).join(' | ')).slice(0, 880);
  } else if (dubProject) {
    const bp = [dubProject.blueprint?.title, dubProject.blueprint?.summary, dubProject.sourceDescription]
      .filter(Boolean)
      .join(' — ');
    const segArc = condenseLines(
      (dubProject.segments || []).map((s) => s.translated || s.text),
      560,
    );
    contentSummary = [bp, segArc].filter(Boolean).join(' | ').slice(0, 820);
  } else if (script) {
    const anchorSummary = (script.ai?.anchors || [])
      .slice(0, 3)
      .map((a) => `${a.name || ''}: ${(a.description || '').slice(0, 100)}`)
      .filter(Boolean)
      .join('; ');
    const scArc = condenseLines(
      (script.scenes || []).map((s) => s.narration || s.text || s.visual || s.aiShot?.prompt),
      560,
    );
    contentSummary = [script.topic, script.ai?.worldContext, anchorSummary, scArc]
      .filter(Boolean)
      .join(' — ')
      .slice(0, 820);
  }
  if (!contentSummary) contentSummary = firstHook || title;

  const engineKind = recapProject || recapMeta
    ? 'movie-recap'
    : dubProject || dubMeta
      ? 'localized-dub'
      : script?.engine || 'video';

  const defaultHookCaption = deriveDefaultHookCaption(title, contentSummary, lang);

  return { title, hookLine: firstHook, defaultHookCaption, contentSummary, lang, engineKind };
}

/**
 * Compact structured prompt requesting 3 A/B/C Content + Thumbnail Packages (Title + Hook + Visual Concept + Hashtags)
 * in the chosen target language following the Information Split Rule.
 */
export function buildUltraCompactPrompt(params: {
  ctx: ThumbnailContextSummary;
  topFrames: FrameCandidate[];
  platformId: ThumbnailPlatformId;
  customHint?: string;
}): string {
  const { ctx, topFrames, platformId, customHint } = params;
  const frameSpec = topFrames
    .slice(0, 3)
    .map((f) => `${f.index}:${f.tag}`)
    .join(' ');
  const langName = THUMBNAIL_LANGUAGES.find((l) => l.id === ctx.lang)?.englishName || 'Vietnamese';
  const hintLine = customHint?.trim() ? `\nUser angle/request: ${customHint.trim().slice(0, 140)}` : '';

  return [
    `You are a viral YouTube/TikTok Packaging Strategist. Generate 3 distinct high-CTR content & thumbnail concepts in ${langName} for ${platformId}.`,
    `Working title: "${ctx.title}"`,
    `Full video content summary: "${ctx.contentSummary.slice(0, 620)}"`,
    `Candidate frames: ${frameSpec || '1:center_vivid'}${hintLine}`,
    `Rules:
- ALL text (suggestedTitle, caption, badge, visualConcept, hashtags) MUST be in ${langName}.
- Information Split Rule: suggestedTitle delivers the keyword & promise (<=68 chars); thumbnail caption delivers emotional shock/curiosity gap in 2-4 UPPERCASE words MAX and NEVER repeats title words.
- visualConcept: 1 crisp sentence describing the exact focal subject, expression/action, contrast & background for an AI image generator.
- Output ONLY valid JSON array of 3 objects (no markdown):
[{"angle":"Shock / Stat","frameIndex":1,"suggestedTitle":"...","caption":"2-4 WORDS","badge":"1-2 WORDS","visualConcept":"...","hashtags":["#tag1","#tag2","#tag3"],"archetype":"shock","color":"yellow"}]`,
  ].join('\n');
}

function parseJsonBets(raw: string, fallbackFrameIndexes: number[], ctx: ThumbnailContextSummary): ThumbnailBet[] {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```$/i, '').trim();
  const arrStart = trimmed.indexOf('[');
  const arrEnd = trimmed.lastIndexOf(']');
  if (arrStart === -1 || arrEnd <= arrStart) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed.slice(arrStart, arrEnd + 1));
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];

  const ids: Array<'A' | 'B' | 'C'> = ['A', 'B', 'C'];
  const defaultAngles =
    ctx.lang === 'en'
      ? ['⚡ Shock / Contrast', '❓ Curiosity Gap', '🔥 Story / Emotion']
      : ['⚡ Sốc / Tương phản', '❓ Gây Tò Mò', '🔥 Kịch tính / Câu chuyện'];

  const out: ThumbnailBet[] = [];
  for (let i = 0; i < parsed.length && out.length < 3; i++) {
    const item = parsed[i] as Record<string, unknown>;
    if (!item || typeof item !== 'object') continue;
    const caption = String(item.caption || '').trim().slice(0, 48).toUpperCase();
    if (!caption) continue;
    const fNum = Number(item.frameIndex);
    const frameIndex =
      Number.isFinite(fNum) && fallbackFrameIndexes.includes(fNum)
        ? fNum
        : fallbackFrameIndexes[out.length % fallbackFrameIndexes.length] ?? 1;
    const rawArch = String(item.archetype || '').toLowerCase().replace(/[^a-z_]/g, '') as ThumbnailArchetypeId;
    const archetype: ThumbnailArchetypeId = VALID_ARCHETYPES.has(rawArch)
      ? rawArch
      : out.length === 0
        ? 'shock'
        : out.length === 1
          ? 'depth'
          : 'cinema';
    const rawColor = String(item.color || '').toLowerCase().replace(/[^a-z]/g, '') as ThumbnailColorPresetId;
    const color: ThumbnailColorPresetId = VALID_COLORS.has(rawColor)
      ? rawColor
      : out.length === 0
        ? 'yellow'
        : out.length === 1
          ? 'cyan'
          : 'red';
    const id = ids[out.length];
    const hashtags = Array.isArray(item.hashtags)
      ? item.hashtags.map((h) => String(h).trim()).filter(Boolean).slice(0, 5)
      : [];
    out.push({
      id,
      angleLabel: String(item.angle || defaultAngles[out.length]).trim().slice(0, 40),
      frameIndex,
      caption,
      badge: String(item.badge || '').trim().slice(0, 26).toUpperCase(),
      archetype,
      color,
      suggestedTitle: String(item.suggestedTitle || '').trim().slice(0, 110) || undefined,
      visualConcept: String(item.visualConcept || '').trim().slice(0, 260) || undefined,
      hashtags,
    });
  }
  return out;
}

function parsePipeBets(raw: string, fallbackFrameIndexes: number[], ctx: ThumbnailContextSummary): ThumbnailBet[] {
  const jsonTry = parseJsonBets(raw, fallbackFrameIndexes, ctx);
  if (jsonTry.length >= 2) return jsonTry;

  const lines = raw
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/```/g, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.includes('|') && !l.toLowerCase().startsWith('frameidx'));

  const angleLabels: Record<'A' | 'B' | 'C', string> =
    ctx.lang === 'en'
      ? { A: '⚡ Shock / Stat', B: '❓ Curiosity Gap', C: '🔥 Drama / Story' }
      : { A: '⚡ Sốc / Tương phản', B: '❓ Gây Tò Mò', C: '🔥 Kịch tính / Câu chuyện' };

  const ids: Array<'A' | 'B' | 'C'> = ['A', 'B', 'C'];
  const out: ThumbnailBet[] = [];

  for (let i = 0; i < lines.length && out.length < 3; i++) {
    const parts = lines[i].split('|').map((s) => s.trim());
    if (parts.length < 2) continue;
    const fNum = parseInt(parts[0].replace(/[^\d]/g, ''), 10);
    const frameIndex =
      Number.isFinite(fNum) && fallbackFrameIndexes.includes(fNum)
        ? fNum
        : fallbackFrameIndexes[out.length % fallbackFrameIndexes.length] ?? 1;
    const caption = (parts[1] || '').replace(/^["'`]+|["'`]+$/g, '').slice(0, 44).toUpperCase();
    if (!caption) continue;
    const badge = (parts[2] || '').replace(/^["'`]+|["'`]+$/g, '').slice(0, 24).toUpperCase();
    const rawArch = (parts[3] || '').toLowerCase().replace(/[^a-z_]/g, '') as ThumbnailArchetypeId;
    const archetype: ThumbnailArchetypeId = VALID_ARCHETYPES.has(rawArch)
      ? rawArch
      : out.length === 0
        ? 'shock'
        : out.length === 1
          ? 'depth'
          : 'cinema';
    const rawColor = (parts[4] || '').toLowerCase().replace(/[^a-z]/g, '') as ThumbnailColorPresetId;
    const color: ThumbnailColorPresetId = VALID_COLORS.has(rawColor)
      ? rawColor
      : out.length === 0
        ? 'yellow'
        : out.length === 1
          ? 'cyan'
          : 'red';
    const id = ids[out.length];
    out.push({
      id,
      angleLabel: angleLabels[id],
      frameIndex,
      caption,
      badge,
      archetype,
      color,
    });
  }
  return out;
}

/**
 * 0-Token deterministic local fallback bets (instant offline hooks using numeric/contrast extraction).
 */
export function buildOfflineHeuristicBets(ctx: ThumbnailContextSummary, topFrames: FrameCandidate[]): ThumbnailBet[] {
  const f1 = topFrames[0]?.index ?? 1;
  const f2 = topFrames[1]?.index ?? f1;
  const f3 = topFrames[2]?.index ?? f1;
  const text = `${ctx.title} ${ctx.contentSummary || ctx.hookLine}`;
  const numMatch = /(\d+[.,]?\d*\s?(?:%|tỷ|triệu|nghìn|năm|tháng|giờ|lần|x|k|m|b|\$))/i.exec(text);

  if (ctx.lang === 'en') {
    const statHook = numMatch ? `${numMatch[1].toUpperCase()}?!` : 'WAIT FOR IT?!';
    return [
      {
        id: 'A',
        angleLabel: '⚡ Shock / Stat',
        frameIndex: f1,
        caption: statHook,
        badge: 'UNBELIEVABLE',
        archetype: 'shock',
        color: 'yellow',
        suggestedTitle: `${ctx.title} — The Shocking Truth Nobody Talks About`,
        visualConcept: `High-contrast close-up of the key subject from ${ctx.title} with dramatic rim lighting and bold focal emphasis.`,
        hashtags: ['#viral', '#explained', '#truth'],
      },
      {
        id: 'B',
        angleLabel: '❓ Curiosity Gap',
        frameIndex: f2,
        caption: 'THE HIDDEN TRUTH?',
        badge: 'WATCH CLOSELY',
        archetype: 'depth',
        color: 'cyan',
        suggestedTitle: `Why Everyone Missed This Detail About ${ctx.title.slice(0, 40)}`,
        visualConcept: `Cinematic split tension framing the main subject against a clean dark background with mystery spotlight.`,
        hashtags: ['#mystery', '#deepdive', '#review'],
      },
      {
        id: 'C',
        angleLabel: '🔥 Drama / Story',
        frameIndex: f3,
        caption: 'NOBODY EXPECTED THIS',
        badge: 'FULL STORY',
        archetype: 'cinema',
        color: 'red',
        suggestedTitle: `${ctx.title} — What Actually Happened In The End`,
        visualConcept: `Dramatic cinematic movie-poster angle highlighting peak emotion and stark warm-vs-cool contrast.`,
        hashtags: ['#storytime', '#trending', '#shorts'],
      },
    ];
  }

  const statHook = numMatch ? `${numMatch[1].toUpperCase()}?!` : 'SỰ THẬT GÂY SỐC!';
  return [
    {
      id: 'A',
      angleLabel: '⚡ Sốc / Tương phản',
      frameIndex: f1,
      caption: statHook,
      badge: 'KHÓ TIN',
      archetype: 'shock',
      color: 'yellow',
      suggestedTitle: `${ctx.title} — Sự thật gây sốc ít ai ngờ tới`,
      visualConcept: `Cận cảnh chủ thể chính nổi bật với ánh sáng viền kịch tính, độ tương phản cực cao và nền tối sạch.`,
      hashtags: ['#xuhuong', '#suthat', '#review'],
    },
    {
      id: 'B',
      angleLabel: '❓ Gây Tò Mò',
      frameIndex: f2,
      caption: 'BÍ MẬT ĐẰNG SAU?',
      badge: 'SỰ THẬT',
      archetype: 'depth',
      color: 'cyan',
      suggestedTitle: `Điều ít ai để ý đằng sau ${ctx.title.slice(0, 42)}`,
      visualConcept: `Bố cục chiều sâu tách chủ thể sắc nét, ánh sáng tương phản xanh-cam tập trung vào chi tiết gây tò mò.`,
      hashtags: ['#bimat', '#phantich', '#viral'],
    },
    {
      id: 'C',
      angleLabel: '🔥 Kịch tính / Câu chuyện',
      frameIndex: f3,
      caption: 'CÁI KẾT KHÔNG NGỜ',
      badge: 'XEM NGAY',
      archetype: 'cinema',
      color: 'red',
      suggestedTitle: `${ctx.title} — Cái kết khiến ai xem cũng bất ngờ`,
      visualConcept: `Phong cách poster điện ảnh cao trào cảm xúc, màu teal-orange đậm nét và 1 điểm nhấn trung tâm rõ ràng.`,
      hashtags: ['#tomtat', '#kichtinh', '#trending'],
    },
  ];
}

async function callGemini3TextApi(prompt: string): Promise<{ text: string; model: string; tokensUsed: number }> {
  const settings = readTrendSettings();
  const apiKey = (settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Chưa có Gemini API Key trong Cài đặt.');
  }
  // Canonical Active Gemini 3.x Stack (NEVER default to legacy gemini-2.5-*)
  const configured = (settings.geminiVisionModel || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
  const candidates = Array.from(
    new Set([configured, 'gemini-3.5-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-flash-lite']),
  );

  let lastErr = '';
  for (const model of candidates) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.78,
          maxOutputTokens: 560,
        },
      }),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      lastErr = `${model} HTTP ${res.status}: ${errText.slice(0, 180)}`;
      if ([404, 429, 500, 503].includes(res.status)) continue;
      throw new Error(lastErr);
    }
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: { totalTokenCount?: number };
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('\n').trim() ?? '';
    if (text) {
      return { text, model, tokensUsed: json.usageMetadata?.totalTokenCount ?? 320 };
    }
  }
  throw new Error(lastErr || 'Gemini 3.x API không trả về kết quả.');
}

export async function suggestThumbnailBets(params: {
  episodeDir: string;
  dubDir?: string | null;
  recapDir?: string | null;
  episodeId: string;
  candidates: FrameCandidate[];
  platformId: ThumbnailPlatformId;
  targetLang?: ThumbnailLanguage;
  videoTitleOverride?: string;
  contentSummaryOverride?: string;
  provider?: 'auto' | 'gemini_api' | 'gemini_web' | 'offline';
  customHint?: string;
  forceRefresh?: boolean;
}): Promise<ThumbnailSuggestResult> {
  const baseCtx = extractCompactVideoContext({
    episodeDir: params.episodeDir,
    dubDir: params.dubDir,
    recapDir: params.recapDir,
    fallbackId: params.episodeId,
    targetLang: params.targetLang,
  });

  const ctx: ThumbnailContextSummary = {
    ...baseCtx,
    title: params.videoTitleOverride?.trim() ? params.videoTitleOverride.trim().slice(0, 120) : baseCtx.title,
    contentSummary: params.contentSummaryOverride?.trim()
      ? params.contentSummaryOverride.trim().slice(0, 780)
      : baseCtx.contentSummary,
  };

  const topFrames = params.candidates.slice(0, 3);
  const frameIds = topFrames.length > 0 ? topFrames.map((f) => f.index) : [1];
  const prompt = buildUltraCompactPrompt({
    ctx,
    topFrames,
    platformId: params.platformId,
    customHint: params.customHint,
  });

  // SHA-256 cache -> 0 tokens on re-open or switching platform!
  const cacheDir = join(params.episodeDir, 'thumbnails');
  mkdirSync(cacheDir, { recursive: true });
  const cachePath = join(cacheDir, 'suggestions_cache.json');
  const cacheKey = createHash('sha256')
    .update(`${ctx.lang}|${ctx.title}|${ctx.contentSummary.slice(0, 200)}|${frameIds.join(',')}|${params.customHint?.trim() || ''}`)
    .digest('hex')
    .slice(0, 16);

  let cacheMap: Record<string, ThumbnailSuggestResult> = {};
  if (existsSync(cachePath)) {
    try {
      cacheMap = JSON.parse(readFileSync(cachePath, 'utf8')) as Record<string, ThumbnailSuggestResult>;
    } catch {
      cacheMap = {};
    }
  }

  if (!params.forceRefresh && cacheMap[cacheKey]?.bets?.length) {
    return { ...cacheMap[cacheKey], cached: true, tokensUsed: 0 };
  }

  const mode = params.provider || 'auto';
  if (mode === 'offline') {
    const bets = buildOfflineHeuristicBets(ctx, topFrames);
    return { ok: true, bets, provider: 'offline', model: 'local-heuristic', tokensUsed: 0, cached: false, language: ctx.lang };
  }

  const settings = readTrendSettings();
  const hasApiKey = Boolean((settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim());

  const saveAndReturn = (res: ThumbnailSuggestResult): ThumbnailSuggestResult => {
    cacheMap[cacheKey] = { ...res, cached: false };
    try {
      writeFileSync(cachePath, JSON.stringify(cacheMap, null, 2));
    } catch {
      // ignore cache write failure
    }
    return res;
  };

  // Option A: Gemini 3.x API Key
  if (mode === 'gemini_api' || (mode === 'auto' && hasApiKey)) {
    try {
      const apiRes = await callGemini3TextApi(prompt);
      const bets = parsePipeBets(apiRes.text, frameIds, ctx);
      if (bets.length >= 2) {
        return saveAndReturn({
          ok: true,
          bets,
          provider: 'gemini_api',
          model: apiRes.model,
          tokensUsed: apiRes.tokensUsed,
          cached: false,
          language: ctx.lang,
        });
      }
    } catch (err) {
      if (mode === 'gemini_api') {
        const bets = buildOfflineHeuristicBets(ctx, topFrames);
        return {
          ok: true,
          bets,
          provider: 'offline_fallback',
          model: 'local-heuristic',
          tokensUsed: 0,
          cached: false,
          language: ctx.lang,
          warning: `Gemini API lỗi (${(err as Error).message}). Đã dùng bộ gợi ý nhanh 0-token cục bộ.`,
        };
      }
    }
  }

  // Option B: Gemini Web (0 AGY tokens, $0)
  if (mode === 'gemini_web' || mode === 'auto') {
    try {
      const webRes = await sendToGeminiWeb({ prompt, timeoutMs: 60_000 });
      const bets = parsePipeBets(webRes.text, frameIds, ctx);
      if (bets.length >= 2) {
        return saveAndReturn({
          ok: true,
          bets,
          provider: 'gemini_web',
          model: 'gemini-web',
          tokensUsed: 0,
          cached: false,
          language: ctx.lang,
        });
      }
    } catch (err) {
      const bets = buildOfflineHeuristicBets(ctx, topFrames);
      return {
        ok: true,
        bets,
        provider: 'offline_fallback',
        model: 'local-heuristic',
        tokensUsed: 0,
        cached: false,
        language: ctx.lang,
        warning: `Gemini Web chưa sẵn sàng (${(err as Error).message}). Đã sinh 3 gợi ý 0-token cục bộ.`,
      };
    }
  }

  const bets = buildOfflineHeuristicBets(ctx, topFrames);
  return {
    ok: true,
    bets,
    provider: 'offline',
    model: 'local-heuristic',
    tokensUsed: 0,
    cached: false,
    language: ctx.lang,
  };
}
