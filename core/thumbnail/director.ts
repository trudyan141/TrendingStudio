import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { sendToGeminiWeb } from '../llm/gemini_web.js';
import { readTrendSettings } from '../trends/radar.js';
import type {
  FrameCandidate,
  ThumbnailArchetypeId,
  ThumbnailBet,
  ThumbnailColorPresetId,
  ThumbnailPlatformId,
  ThumbnailSuggestResult,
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
  lang: 'vi' | 'en';
  engineKind: string;
}

/**
 * Reads minimal title + 1-line hook (<160 chars) from episode metadata across ALL formats
 * (script.json, dub_project.json, recap_project.json) at 0 tokens.
 */
export function extractCompactVideoContext(params: {
  episodeDir: string;
  dubDir?: string | null;
  recapDir?: string | null;
  fallbackId: string;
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
    language?: string;
    engine?: string;
    scenes?: Array<{ text?: string; narration?: string }>;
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
        storyBible?: { logline?: string; hook?: string };
        beats?: Array<{ voiceover?: string }>;
      }>(join(params.recapDir, 'recap_project.json'))
    : null;

  const rawLang =
    recapProject?.targetLang ||
    recapMeta?.targetLang ||
    dubProject?.targetLang ||
    dubMeta?.targetLang ||
    script?.language ||
    'vi';
  const lang: 'vi' | 'en' = rawLang.toLowerCase().startsWith('en') ? 'en' : 'vi';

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
    .slice(0, 110);

  const firstHook = (
    recapProject?.storyBible?.hook ||
    recapProject?.storyBible?.logline ||
    recapProject?.beats?.[0]?.voiceover ||
    dubProject?.blueprint?.summary ||
    dubProject?.segments?.slice(0, 2).map((s) => s.translated || s.text || '').join(' ') ||
    script?.scenes?.[0]?.narration ||
    script?.scenes?.[0]?.text ||
    ''
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);

  const engineKind = recapProject || recapMeta
    ? 'movie-recap'
    : dubProject || dubMeta
      ? 'localized-dub'
      : script?.engine || 'video';

  return { title, hookLine: firstHook, lang, engineKind };
}

/**
 * Ultra-terse 4-line Pipe DSL prompt (~115-145 input tokens total, 0 vision tokens!).
 * Local CV already scored & tagged the top 3 frames so AI focuses 100% on Curiosity Gap copy.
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
  const langLabel = ctx.lang === 'en' ? 'EN' : 'VI';
  const topic = ctx.hookLine && ctx.hookLine !== ctx.title ? `${ctx.title} — ${ctx.hookLine}` : ctx.title;
  const hintLine = customHint?.trim() ? `\nAngle:${customHint.trim().slice(0, 80)}` : '';

  return [
    `3 high-CTR ${platformId} thumbnail hooks (${langLabel}) for: "${topic.slice(0, 210)}"`,
    `Frames: ${frameSpec || '1:center_vivid'}${hintLine}`,
    `Rules: NEVER repeat title; CAPTION 2-4 uppercase words MAX (curiosity gap/shock/question); BADGE 1-3 short words.`,
    `Reply 3 lines ONLY (no intro/markdown): frameIdx|CAPTION|BADGE|archetype(depth/shock/cinema/arrow/vs/clean)|color(yellow/red/cyan/white/gold)`,
  ].join('\n');
}

function parsePipeBets(raw: string, fallbackFrameIndexes: number[], ctx: ThumbnailContextSummary): ThumbnailBet[] {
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
  const text = `${ctx.title} ${ctx.hookLine}`;
  const numMatch = /(\d+[.,]?\d*\s?(?:%|tỷ|triệu|nghìn|năm|tháng|giờ|lần|x|k|m|b|\$))/i.exec(text);
  const statHook = numMatch ? `${numMatch[1].toUpperCase()}?!` : ctx.lang === 'en' ? 'WAIT FOR IT?!' : 'SỰ THẬT GÂY SỐC!';

  if (ctx.lang === 'en') {
    return [
      { id: 'A', angleLabel: '⚡ Shock / Stat', frameIndex: f1, caption: statHook, badge: 'UNBELIEVABLE', archetype: 'shock', color: 'yellow' },
      { id: 'B', angleLabel: '❓ Curiosity Gap', frameIndex: f2, caption: 'THE HIDDEN TRUTH?', badge: 'WATCH CLOSELY', archetype: 'depth', color: 'cyan' },
      { id: 'C', angleLabel: '🔥 Drama / Story', frameIndex: f3, caption: 'NOBODY EXPECTED THIS', badge: 'FULL STORY', archetype: 'cinema', color: 'red' },
    ];
  }
  return [
    { id: 'A', angleLabel: '⚡ Sốc / Tương phản', frameIndex: f1, caption: statHook, badge: 'KHÓ TIN', archetype: 'shock', color: 'yellow' },
    { id: 'B', angleLabel: '❓ Gây Tò Mò', frameIndex: f2, caption: 'BÍ MẬT ĐẰNG SAU?', badge: 'SỰ THẬT', archetype: 'depth', color: 'cyan' },
    { id: 'C', angleLabel: '🔥 Kịch tính / Câu chuyện', frameIndex: f3, caption: 'CÁI KẾT KHÔNG NGỜ', badge: 'XEM NGAY', archetype: 'cinema', color: 'red' },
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
          maxOutputTokens: 160,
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
      return { text, model, tokensUsed: json.usageMetadata?.totalTokenCount ?? 200 };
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
  provider?: 'auto' | 'gemini_api' | 'gemini_web' | 'offline';
  customHint?: string;
  forceRefresh?: boolean;
}): Promise<ThumbnailSuggestResult> {
  const ctx = extractCompactVideoContext({
    episodeDir: params.episodeDir,
    dubDir: params.dubDir,
    recapDir: params.recapDir,
    fallbackId: params.episodeId,
  });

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
    .update(`${ctx.title}|${ctx.hookLine}|${frameIds.join(',')}|${params.customHint?.trim() || ''}`)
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
    return { ok: true, bets, provider: 'offline', model: 'local-heuristic', tokensUsed: 0, cached: false };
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

  // Option A: Gemini 3.x API Key (Free tier works for text! ~1.5s, ~190 tokens, $0)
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
          warning: `Gemini API lỗi (${(err as Error).message}). Đã dùng bộ gợi ý nhanh 0-token cục bộ.`,
        };
      }
      // In 'auto' mode, fall through to Gemini Web or offline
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
  };
}
