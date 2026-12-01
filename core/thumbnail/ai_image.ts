import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateImageViaGeminiWeb } from '../llm/gemini_web.js';
import { readTrendSettings } from '../trends/radar.js';
import { getPlatformPreset, type ThumbnailPlatformId } from './types.js';

export type RemasterProvider = 'gemini_web' | 'gemini_api';
export type RemasterStyleMode = 'clean_cinematic' | 'dramatic_emotion' | 'outpaint_vertical' | 'outpaint_landscape';

export interface ThumbnailRemasterResult {
  ok: boolean;
  file?: string;
  url?: string;
  provider: RemasterProvider;
  model: string;
  cached?: boolean;
  tokensUsed?: number;
  needsPaidBilling?: boolean;
  error?: string;
}

/**
 * Terse ~45-token Nano Banana 2 prompt: ALWAYS requests ZERO baked-in text so
 * Vietnamese typography is composited cleanly on the Local Canvas layer.
 */
function buildNanoBananaPrompt(params: {
  mode: RemasterStyleMode;
  aspect: string;
  customPrompt?: string;
}): string {
  const { mode, aspect, customPrompt } = params;
  const extra = customPrompt?.trim() ? ` Extra: ${customPrompt.trim().slice(0, 120)}.` : '';
  const baseNoText =
    'STRICT: NO text, NO captions, NO subtitles, NO watermarks, NO logos anywhere. Keep exact person identity & main subject.';

  if (mode === 'outpaint_vertical') {
    return `Outpaint and reframe this image into crisp vertical ${aspect} thumbnail photography. Naturally extend top sky/ceiling and bottom foreground. Studio cinematic lighting, vibrant contrast, clean background. ${baseNoText}${extra}`;
  }
  if (mode === 'outpaint_landscape') {
    return `Outpaint and widen this image into crisp horizontal ${aspect} YouTube thumbnail photography. Naturally extend left and right background. Dramatic studio rim-light, vivid subject separation. ${baseNoText}${extra}`;
  }
  if (mode === 'dramatic_emotion') {
    return `Remaster this frame into an ultra-sharp, high-CTR ${aspect} viral thumbnail background. Boost facial expression intensity slightly, add cinematic rim lighting, subtle depth-of-field bokeh, remove all subtitles and corner watermarks. ${baseNoText}${extra}`;
  }
  return `Remaster this video frame into a crystal-clear, high-contrast ${aspect} cinematic thumbnail photo. Remove all bottom subtitles and corner watermarks completely, enhance lighting and color richness, crisp subject focus. ${baseNoText}${extra}`;
}

async function callNanoBanana2Api(params: {
  prompt: string;
  sourceImagePath: string;
  outputPath: string;
  aspect: string;
}): Promise<{ model: string; tokensUsed: number }> {
  const settings = readTrendSettings();
  const apiKey = (settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Chưa cấu hình Gemini API Key trong Cài đặt.');
  }

  // Canonical Active Gemini 3.x Nano Banana 2 Image Model
  const models = ['gemini-3.1-flash-image', 'gemini-3.1-flash-image-preview'];
  const b64 = readFileSync(params.sourceImagePath).toString('base64');
  const mime = params.sourceImagePath.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';

  let lastErr = '';
  let sawBillingOrQuota = false;

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { text: params.prompt },
              { inline_data: { mime_type: mime, data: b64 } },
            ],
          },
        ],
        generationConfig: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: params.aspect === 'custom' ? '16:9' : params.aspect },
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      lastErr = `${model} HTTP ${res.status}: ${errText.slice(0, 220)}`;
      if (
        res.status === 429 ||
        res.status === 403 ||
        /billing|free.?tier|quota|limit:\s*0|paid/i.test(errText)
      ) {
        sawBillingOrQuota = true;
      }
      if (res.status === 404) continue;
      break;
    }

    const json = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ inlineData?: { data?: string; mimeType?: string }; inline_data?: { data?: string; mime_type?: string } }>;
        };
      }>;
      usageMetadata?: { totalTokenCount?: number };
    };

    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const imgPart = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
    const outB64 = imgPart?.inlineData?.data || imgPart?.inline_data?.data;
    if (outB64) {
      mkdirSync(join(params.outputPath, '..'), { recursive: true });
      writeFileSync(params.outputPath, Buffer.from(outB64, 'base64'));
      return { model, tokensUsed: json.usageMetadata?.totalTokenCount ?? 1800 };
    }
    lastErr = `${model} không trả về dữ liệu ảnh.`;
  }

  const err = new Error(lastErr || 'Nano Banana 2 API thất bại.') as Error & { needsPaidBilling?: boolean };
  if (sawBillingOrQuota) err.needsPaidBilling = true;
  throw err;
}

export async function remasterThumbnailWithNanoBanana(params: {
  episodeId: string;
  episodeDir: string;
  sourceImagePath: string;
  platformId: ThumbnailPlatformId;
  customWidth?: number;
  customHeight?: number;
  provider: RemasterProvider;
  styleMode?: RemasterStyleMode;
  customPrompt?: string;
  forceRefresh?: boolean;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<ThumbnailRemasterResult> {
  if (!existsSync(params.sourceImagePath)) {
    return {
      ok: false,
      provider: params.provider,
      model: 'gemini-3.1-flash-image',
      error: 'Không tìm thấy ảnh khung hình nguồn để remaster.',
    };
  }

  const preset = getPlatformPreset(params.platformId, params.customWidth, params.customHeight);
  const mode: RemasterStyleMode = params.styleMode || 'clean_cinematic';
  const prompt = buildNanoBananaPrompt({
    mode,
    aspect: preset.aspect,
    customPrompt: params.customPrompt,
  });

  const thumbDir = join(params.episodeDir, 'thumbnails', 'remastered');
  mkdirSync(thumbDir, { recursive: true });

  const hash = createHash('sha256')
    .update(`${params.sourceImagePath}|${preset.aspect}|${mode}|${params.customPrompt?.trim() || ''}`)
    .digest('hex')
    .slice(0, 12);
  const relFile = `remastered/nb2_${hash}.jpg`;
  const absOut = join(params.episodeDir, 'thumbnails', relFile);
  const url = `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${relFile}?t=${Date.now()}`;

  if (!params.forceRefresh && existsSync(absOut)) {
    return {
      ok: true,
      file: relFile,
      url,
      provider: params.provider,
      model: params.provider === 'gemini_web' ? 'gemini-web-nb2' : 'gemini-3.1-flash-image',
      cached: true,
      tokensUsed: 0,
    };
  }

  if (params.provider === 'gemini_api') {
    try {
      params.onProgress?.(25, 'Đang gọi Nano Banana 2 API (gemini-3.1-flash-image)…');
      const res = await callNanoBanana2Api({
        prompt,
        sourceImagePath: params.sourceImagePath,
        outputPath: absOut,
        aspect: preset.aspect,
      });
      params.onProgress?.(100, 'Đã remaster xong bằng Nano Banana 2 API!');
      return {
        ok: true,
        file: relFile,
        url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${relFile}?t=${Date.now()}`,
        provider: 'gemini_api',
        model: res.model,
        cached: false,
        tokensUsed: res.tokensUsed,
      };
    } catch (err) {
      const e = err as Error & { needsPaidBilling?: boolean };
      return {
        ok: false,
        provider: 'gemini_api',
        model: 'gemini-3.1-flash-image',
        needsPaidBilling: Boolean(e.needsPaidBilling),
        error: e.needsPaidBilling
          ? 'Gemini API Free Key không hỗ trợ tạo/remaster ảnh (Google yêu cầu Paid Billing cho gemini-3.1-flash-image). Hãy bấm chuyển sang "🌐 Gemini Web (Miễn phí $0)"!'
          : e.message,
      };
    }
  }

  // Default Option: Free $0 via logged-in Gemini Web Chrome profile
  try {
    await generateImageViaGeminiWeb({
      prompt,
      referenceImagePath: params.sourceImagePath,
      outputPath: absOut,
      onProgress: params.onProgress,
    });
    return {
      ok: true,
      file: relFile,
      url: `/media/output/${encodeURIComponent(params.episodeId)}/thumbnails/${relFile}?t=${Date.now()}`,
      provider: 'gemini_web',
      model: 'gemini-web-nb2',
      cached: false,
      tokensUsed: 0,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'gemini_web',
      model: 'gemini-web-nb2',
      error: (err as Error).message,
    };
  }
}
