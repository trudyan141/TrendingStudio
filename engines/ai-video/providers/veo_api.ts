import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { DEFAULT_AI_CACHE_DIR, probeVideoMeta, storeCachedClip } from '../cache.js';
import type { AiContinuityMode } from '../schema.js';

function mimeFromPath(p: string): string {
  const ext = extname(p).toLowerCase();
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  return 'image/png';
}

function encodeImageAsset(filePath: string): { mimeType: string; bytesBase64Encoded: string } {
  return {
    mimeType: mimeFromPath(filePath),
    bytesBase64Encoded: readFileSync(filePath).toString('base64'),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export interface VeoRequestBuildOpts {
  model: string;
  prompt: string;
  negativePrompt: string;
  aspectRatio: string;
  durationSeconds: number;
  continuityMode?: AiContinuityMode;
  firstFramePath?: string;
  lastFramePath?: string;
  referenceImagePaths?: string[];
}

/**
 * Build Veo 3.1 `predictLongRunning` JSON payload enforcing REST constraints:
 * `referenceImages` (up to 3 assets, requires 8s) and `lastFrame` are mutually exclusive.
 */
export function buildVeoRequestPayload(opts: VeoRequestBuildOpts): {
  instances: Array<Record<string, unknown>>;
  parameters: Record<string, unknown>;
} {
  const instance: Record<string, unknown> = { prompt: opts.prompt };
  const hasFirst = Boolean(opts.firstFramePath && existsSync(opts.firstFramePath));
  const hasLast = Boolean(opts.lastFramePath && existsSync(opts.lastFramePath));
  const validRefs = (opts.referenceImagePaths ?? []).filter((p) => Boolean(p && existsSync(p))).slice(0, 3);

  let clampedDur = opts.durationSeconds <= 4 ? 4 : opts.durationSeconds <= 6 ? 6 : 8;

  if ((opts.continuityMode === 'first_last_frame' || hasLast) && hasFirst && opts.firstFramePath) {
    instance.image = encodeImageAsset(opts.firstFramePath);
    if (hasLast && opts.lastFramePath) {
      instance.lastFrame = encodeImageAsset(opts.lastFramePath);
    }
  } else if (opts.continuityMode === 'chain_last_frame' && hasFirst && opts.firstFramePath) {
    instance.image = encodeImageAsset(opts.firstFramePath);
  } else if (validRefs.length > 0) {
    instance.referenceImages = validRefs.map((refPath) => ({
      referenceType: 'asset',
      image: encodeImageAsset(refPath),
    }));
    clampedDur = 8;
  } else if (hasFirst && opts.firstFramePath) {
    instance.image = encodeImageAsset(opts.firstFramePath);
  }

  return {
    instances: [instance],
    parameters: {
      aspectRatio: opts.aspectRatio,
      durationSeconds: clampedDur,
      sampleCount: 1,
      negativePrompt: opts.negativePrompt,
    },
  };
}

export async function generateVeoApiClip(opts: {
  model: string;
  prompt: string;
  negativePrompt: string;
  aspectRatio: string;
  durationSeconds: number;
  continuityMode?: AiContinuityMode;
  firstFramePath?: string;
  lastFramePath?: string;
  referenceImagePaths?: string[];
  cacheKey: string;
  cacheDir?: string;
}): Promise<{ clipPath: string; cacheKey: string }> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing in environment for veo-api provider');
  }

  const payload = buildVeoRequestPayload(opts);
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(opts.model)}:predictLongRunning`;
  const startRes = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(payload),
  });

  if (!startRes.ok) {
    const errText = await startRes.text();
    throw new Error(`Veo API start failed (${startRes.status}): ${errText.slice(0, 400)}`);
  }

  const startJson = (await startRes.json()) as { name?: string };
  if (!startJson.name) {
    throw new Error(`Veo API did not return operation name: ${JSON.stringify(startJson)}`);
  }

  let videoUri: string | undefined;
  for (let attempt = 0; attempt < 60; attempt++) {
    await sleep(10000);
    const pollRes = await fetch(`https://generativelanguage.googleapis.com/v1beta/${startJson.name}`, {
      headers: { 'x-goog-api-key': apiKey },
    });
    if (!pollRes.ok) {
      throw new Error(`Veo API poll failed (${pollRes.status}): ${(await pollRes.text()).slice(0, 300)}`);
    }
    const op = (await pollRes.json()) as {
      done?: boolean;
      error?: { message?: string };
      response?: {
        generateVideoResponse?: { generatedSamples?: Array<{ video?: { uri?: string } }> };
        generatedVideos?: Array<{ video?: { uri?: string } }>;
      };
    };
    if (!op.done) continue;
    if (op.error) {
      throw new Error(`Veo API operation error: ${op.error.message ?? JSON.stringify(op.error)}`);
    }
    videoUri =
      op.response?.generateVideoResponse?.generatedSamples?.[0]?.video?.uri ??
      op.response?.generatedVideos?.[0]?.video?.uri;
    break;
  }

  if (!videoUri) {
    throw new Error('Veo API timed out or returned no video URI');
  }

  const cacheDir = opts.cacheDir ?? DEFAULT_AI_CACHE_DIR;
  mkdirSync(cacheDir, { recursive: true });
  const tmpFile = join(cacheDir, `_tmp_veo_${opts.cacheKey}_${Date.now()}.mp4`);
  try {
    const dl = await fetch(videoUri, { headers: { 'x-goog-api-key': apiKey } });
    if (!dl.ok) {
      throw new Error(`Veo video download failed (${dl.status})`);
    }
    const buf = Buffer.from(await dl.arrayBuffer());
    writeFileSync(tmpFile, buf);
    const meta = probeVideoMeta(tmpFile);
    if (!meta.ok) {
      throw new Error(`Downloaded Veo clip failed validation: ${meta.error}`);
    }
    const clipPath = storeCachedClip(
      opts.cacheKey,
      tmpFile,
      {
        provider: 'veo-api',
        model: opts.model,
        durationSec: meta.durationSec,
        width: meta.width,
        height: meta.height,
      },
      cacheDir
    );
    return { clipPath, cacheKey: opts.cacheKey };
  } finally {
    try {
      if (existsSync(tmpFile)) unlinkSync(tmpFile);
    } catch {
      // ignore cleanup
    }
  }
}
