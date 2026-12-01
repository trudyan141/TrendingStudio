import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import type { WordBoundary } from './edge-tts.js';
import { GEMINI_TTS_MODELS, GEMINI_VOICES, getVoiceStylePrompt } from './voice_catalog.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;
const ffprobePath = require('ffprobe-static').path as string;

const CACHE_DIR = resolve('workspace/.cache/tts');
const QUOTA_PATH = join(CACHE_DIR, 'gemini_tts_quota.json');
const SETTINGS_PATH = resolve('workspace/trends/settings.json');

export interface GeminiModelQuotaEntry {
  id: string;
  label: string;
  used: number;
  limit: number;
  remaining: number;
  exhausted: boolean;
  lastUsedAt?: string;
}

export interface GeminiTtsQuotaSnapshot {
  date: string;
  hasApiKey: boolean;
  cacheHits: number;
  totalUsed: number;
  totalLimit: number;
  models: GeminiModelQuotaEntry[];
}

interface StoredQuotaFile {
  date: string;
  cacheHits: number;
  models: Record<string, { used: number; exhausted?: boolean; lastUsedAt?: string }>;
}

function todayStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function resolveGeminiApiKey(): string {
  try {
    if (existsSync(SETTINGS_PATH)) {
      const s = JSON.parse(readFileSync(SETTINGS_PATH, 'utf8')) as { geminiApiKey?: string };
      if (s.geminiApiKey && s.geminiApiKey.trim()) return s.geminiApiKey.trim();
    }
  } catch {
    // ignore
  }
  return (process.env.GEMINI_API_KEY || '').trim();
}

function readStoredQuota(): StoredQuotaFile {
  const today = todayStr();
  if (existsSync(QUOTA_PATH)) {
    try {
      const parsed = JSON.parse(readFileSync(QUOTA_PATH, 'utf8')) as StoredQuotaFile;
      if (parsed && parsed.date === today && parsed.models && typeof parsed.models === 'object') {
        return {
          date: today,
          cacheHits: Number(parsed.cacheHits) || 0,
          models: parsed.models,
        };
      }
    } catch {
      // reset below
    }
  }
  return { date: today, cacheHits: 0, models: {} };
}

function writeStoredQuota(data: StoredQuotaFile): void {
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(QUOTA_PATH, JSON.stringify(data, null, 2));
}

export function getGeminiTtsQuotaSnapshot(): GeminiTtsQuotaSnapshot {
  const stored = readStoredQuota();
  const models: GeminiModelQuotaEntry[] = GEMINI_TTS_MODELS.map((m) => {
    const rec = stored.models[m.id] ?? { used: 0, exhausted: false };
    const used = Math.max(0, Number(rec.used) || 0);
    const exhausted = Boolean(rec.exhausted) || used >= m.dailyLimit;
    return {
      id: m.id,
      label: m.label,
      used,
      limit: m.dailyLimit,
      remaining: exhausted ? 0 : Math.max(0, m.dailyLimit - used),
      exhausted,
      lastUsedAt: rec.lastUsedAt,
    };
  });
  return {
    date: stored.date,
    hasApiKey: Boolean(resolveGeminiApiKey()),
    cacheHits: stored.cacheHits,
    totalUsed: models.reduce((s, x) => s + x.used, 0),
    totalLimit: models.reduce((s, x) => s + x.limit, 0),
    models,
  };
}

function recordModelUse(modelId: string, exhausted = false): void {
  const stored = readStoredQuota();
  const prev = stored.models[modelId] ?? { used: 0, exhausted: false };
  stored.models[modelId] = {
    used: exhausted ? prev.used : (prev.used || 0) + 1,
    exhausted: exhausted || prev.exhausted,
    lastUsedAt: new Date().toISOString(),
  };
  writeStoredQuota(stored);
}

function recordCacheHit(): void {
  const stored = readStoredQuota();
  stored.cacheHits = (stored.cacheHits || 0) + 1;
  writeStoredQuota(stored);
}

function probeDurationSec(audioPath: string): number {
  const raw = execFileSync(
    ffprobePath,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', audioPath],
    { encoding: 'utf8' },
  ).trim();
  return Math.max(0.05, Number(raw) || 0.5);
}

function fallbackUniformBoundaries(text: string, durationSec: number): WordBoundary[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const weights = words.map((w) => Math.max(1, w.length));
  const total = weights.reduce((a, b) => a + b, 0);
  let cur = 0.02;
  const usable = Math.max(0.05, durationSec - 0.04);
  return words.map((w, i) => {
    const d = usable * (weights[i] / total);
    const out = { text: w, start: Number(cur.toFixed(4)), end: Number((cur + d).toFixed(4)) };
    cur += d;
    return out;
  });
}

function alignAudioWithWhisper(audioPath: string, text: string, lang: 'vi' | 'en'): { durationSec: number; wordBoundaries: WordBoundary[] } {
  const venvPy = resolve('.venv-vieneu/bin/python');
  const scriptPy = resolve('core/tts/whisper_align.py');
  if (existsSync(venvPy) && existsSync(scriptPy)) {
    const proc = spawnSync(venvPy, [scriptPy, '--audio', audioPath, '--text', text, '--lang', lang, '--ffprobe', ffprobePath], {
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      timeout: 120_000,
    });
    if (proc.status === 0 && proc.stdout) {
      try {
        const parsed = JSON.parse(proc.stdout.trim()) as { durationSec: number; wordBoundaries: WordBoundary[] };
        if (parsed.durationSec > 0 && Array.isArray(parsed.wordBoundaries)) {
          return parsed;
        }
      } catch {
        // fall through
      }
    }
  }
  const dur = probeDurationSec(audioPath);
  return { durationSec: dur, wordBoundaries: fallbackUniformBoundaries(text, dur) };
}

function resolveGeminiVoiceName(voiceId?: string): string {
  if (voiceId && GEMINI_VOICES.some((v) => v.id.toLowerCase() === voiceId.toLowerCase())) {
    return GEMINI_VOICES.find((v) => v.id.toLowerCase() === voiceId.toLowerCase())!.id;
  }
  return 'Charon';
}

export interface GeminiTtsSynthesisResult {
  ok: boolean;
  fallbackToVieNeu?: boolean;
  reason?: string;
  audioBuffer?: Buffer;
  wordBoundaries?: WordBoundary[];
  durationSec?: number;
  modelUsed?: string;
  fallbackFrom?: string[];
  fromCache?: boolean;
  quota: GeminiTtsQuotaSnapshot;
}

export async function synthesizeWithGeminiTtsCache(opts: {
  fullText: string;
  voiceName?: string;
  styleId?: string;
  customStylePrompt?: string;
  language?: 'vi' | 'en';
  preferredModel?: string;
}): Promise<GeminiTtsSynthesisResult> {
  mkdirSync(CACHE_DIR, { recursive: true });
  const apiKey = resolveGeminiApiKey();
  const voiceName = resolveGeminiVoiceName(opts.voiceName);
  const lang: 'vi' | 'en' = opts.language === 'en' ? 'en' : 'vi';
  const stylePrompt = getVoiceStylePrompt(opts.styleId, opts.customStylePrompt);

  const hash = createHash('sha256')
    .update(JSON.stringify({ v: 1, text: opts.fullText.trim(), voiceName, stylePrompt, lang }))
    .digest('hex')
    .slice(0, 24);
  const mp3CachePath = join(CACHE_DIR, `gemini_tts_${hash}.mp3`);
  const metaCachePath = join(CACHE_DIR, `gemini_tts_${hash}.json`);

  if (existsSync(mp3CachePath) && existsSync(metaCachePath)) {
    try {
      const meta = JSON.parse(readFileSync(metaCachePath, 'utf8')) as {
        durationSec: number;
        wordBoundaries: WordBoundary[];
        modelUsed: string;
      };
      recordCacheHit();
      return {
        ok: true,
        audioBuffer: readFileSync(mp3CachePath),
        wordBoundaries: meta.wordBoundaries,
        durationSec: meta.durationSec,
        modelUsed: meta.modelUsed || GEMINI_TTS_MODELS[0].id,
        fallbackFrom: [],
        fromCache: true,
        quota: getGeminiTtsQuotaSnapshot(),
      };
    } catch {
      // regenerate
    }
  }

  if (!apiKey) {
    return {
      ok: false,
      fallbackToVieNeu: true,
      reason: 'Chưa có Gemini API Key trong Cài đặt nguồn — tự động dùng VieNeu-TTS local (0đ).',
      quota: getGeminiTtsQuotaSnapshot(),
    };
  }

  const snapshot = getGeminiTtsQuotaSnapshot();
  const orderedModels = [...GEMINI_TTS_MODELS.map((m) => m.id)];
  if (opts.preferredModel && orderedModels.includes(opts.preferredModel as (typeof GEMINI_TTS_MODELS)[number]['id'])) {
    orderedModels.sort((a, b) => (a === opts.preferredModel ? -1 : b === opts.preferredModel ? 1 : 0));
  }

  const fallbackFrom: string[] = [];
  let lastError = '';

  for (const modelId of orderedModels) {
    const qEntry = snapshot.models.find((m) => m.id === modelId);
    if (qEntry && (qEntry.exhausted || qEntry.remaining <= 0)) {
      fallbackFrom.push(`${modelId} (hết quota ${qEntry.used}/${qEntry.limit})`);
      continue;
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelId)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const langHint = lang === 'vi' ? 'Vietnamese' : 'English';
    const promptBody = `${stylePrompt}\nRead the following ${langHint} narration naturally with clear pronunciation and accurate tones (do NOT read these instructions aloud):\n\n${opts.fullText.trim()}`;

    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: promptBody }] }],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName },
              },
            },
          },
        }),
      });

      if (resp.status === 429) {
        recordModelUse(modelId, true);
        fallbackFrom.push(`${modelId} (HTTP 429)`);
        lastError = `${modelId} chạm giới hạn Free Tier (HTTP 429)`;
        continue;
      }

      if (!resp.ok) {
        const errTxt = await resp.text().catch(() => '');
        fallbackFrom.push(`${modelId} (HTTP ${resp.status})`);
        lastError = `${modelId} lỗi HTTP ${resp.status}: ${errTxt.slice(0, 140)}`;
        continue;
      }

      const data = (await resp.json()) as {
        candidates?: Array<{
          content?: {
            parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }>;
          };
        }>;
      };
      const inline = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (!inline?.data) {
        fallbackFrom.push(`${modelId} (không trả audio)`);
        lastError = `${modelId} không trả về dữ liệu audio`;
        continue;
      }

      const rawBuf = Buffer.from(inline.data, 'base64');
      const mime = (inline.mimeType || 'audio/L16;rate=24000').toLowerCase();
      const tmpIn = join(CACHE_DIR, `tmp_gemini_${hash}_${Date.now()}.bin`);
      writeFileSync(tmpIn, rawBuf);
      try {
        if (mime.includes('l16') || mime.includes('pcm')) {
          const rateMatch = mime.match(/rate=(\d+)/);
          const sampleRate = rateMatch ? rateMatch[1] : '24000';
          execFileSync(
            ffmpegPath,
            ['-y', '-f', 's16le', '-ar', sampleRate, '-ac', '1', '-i', tmpIn, '-c:a', 'libmp3lame', '-b:a', '192k', mp3CachePath],
            { stdio: 'pipe' },
          );
        } else {
          execFileSync(ffmpegPath, ['-y', '-i', tmpIn, '-c:a', 'libmp3lame', '-b:a', '192k', mp3CachePath], { stdio: 'pipe' });
        }
      } finally {
        try {
          unlinkSync(tmpIn);
        } catch {
          // ignore
        }
      }

      recordModelUse(modelId, false);
      const aligned = alignAudioWithWhisper(mp3CachePath, opts.fullText, lang);
      writeFileSync(
        metaCachePath,
        JSON.stringify({ durationSec: aligned.durationSec, wordBoundaries: aligned.wordBoundaries, modelUsed: modelId }, null, 2),
      );

      return {
        ok: true,
        audioBuffer: readFileSync(mp3CachePath),
        wordBoundaries: aligned.wordBoundaries,
        durationSec: aligned.durationSec,
        modelUsed: modelId,
        fallbackFrom,
        fromCache: false,
        quota: getGeminiTtsQuotaSnapshot(),
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      fallbackFrom.push(`${modelId} (${msg.slice(0, 60)})`);
      lastError = msg;
    }
  }

  return {
    ok: false,
    fallbackToVieNeu: true,
    reason: `Tất cả model Gemini TTS đều hết quota hoặc lỗi (${lastError || fallbackFrom.join(', ')}) → tự chuyển sang VieNeu-TTS local (0đ).`,
    fallbackFrom,
    quota: getGeminiTtsQuotaSnapshot(),
  };
}
