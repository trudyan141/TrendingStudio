import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const ffprobePath = require('ffprobe-static').path as string;

export const DEFAULT_AI_CACHE_DIR = resolve('workspace/.cache/ai-video');

export interface VideoMeta {
  ok: boolean;
  durationSec: number;
  width: number;
  height: number;
  fps: number;
  error?: string;
}

export function computeShotCacheKey(input: {
  provider: string;
  model: string;
  aspectRatio: string;
  clipDurationSec: number;
  fullPrompt: string;
  negativePrompt: string;
  continuityMode?: string;
  firstFramePath?: string;
  lastFramePath?: string;
  referenceImagePaths?: string[];
}): string {
  const hash = createHash('sha256');
  hash.update(
    JSON.stringify({
      provider: input.provider,
      model: input.model,
      aspectRatio: input.aspectRatio,
      clipDurationSec: Number(input.clipDurationSec.toFixed(2)),
      fullPrompt: input.fullPrompt.trim(),
      negativePrompt: input.negativePrompt.trim(),
      continuityMode: input.continuityMode ?? 'independent',
    })
  );
  if (input.firstFramePath && existsSync(input.firstFramePath)) {
    hash.update(readFileSync(input.firstFramePath));
  }
  if (input.lastFramePath && existsSync(input.lastFramePath)) {
    hash.update(readFileSync(input.lastFramePath));
  }
  if (input.referenceImagePaths?.length) {
    const sorted = [...input.referenceImagePaths].sort();
    for (const refPath of sorted) {
      if (refPath && existsSync(refPath)) {
        hash.update(readFileSync(refPath));
      }
    }
  }
  return hash.digest('hex').slice(0, 24);
}

export function getCachedClip(
  cacheKey: string,
  cacheDir = DEFAULT_AI_CACHE_DIR
): { hit: boolean; clipPath: string; metaPath: string; meta?: Record<string, unknown> } {
  const clipPath = join(cacheDir, `${cacheKey}.mp4`);
  const metaPath = join(cacheDir, `${cacheKey}.json`);
  if (!existsSync(clipPath)) {
    return { hit: false, clipPath, metaPath };
  }
  let meta: Record<string, unknown> | undefined;
  if (existsSync(metaPath)) {
    try {
      meta = JSON.parse(readFileSync(metaPath, 'utf8')) as Record<string, unknown>;
    } catch {
      meta = undefined;
    }
  }
  return { hit: true, clipPath, metaPath, meta };
}

export function storeCachedClip(
  cacheKey: string,
  sourceFile: string,
  meta: Record<string, unknown>,
  cacheDir = DEFAULT_AI_CACHE_DIR
): string {
  mkdirSync(cacheDir, { recursive: true });
  const clipPath = join(cacheDir, `${cacheKey}.mp4`);
  const metaPath = join(cacheDir, `${cacheKey}.json`);
  if (resolve(sourceFile) !== resolve(clipPath)) {
    copyFileSync(sourceFile, clipPath);
  }
  writeFileSync(
    metaPath,
    JSON.stringify(
      {
        cacheKey,
        cachedAt: new Date().toISOString(),
        ...meta,
      },
      null,
      2
    )
  );
  return clipPath;
}

export function findLocalSceneClip(
  episodeDir: string,
  sceneId: number,
  explicitClipPath?: string
): string | null {
  if (explicitClipPath?.trim()) {
    const candidate = resolve(episodeDir, explicitClipPath.trim());
    if (existsSync(candidate)) return candidate;
    const direct = resolve(explicitClipPath.trim());
    if (existsSync(direct)) return direct;
  }

  const padded = String(sceneId).padStart(2, '0');
  const clipsDir = join(episodeDir, 'clips');
  for (const name of [`scene_${padded}`, `${sceneId}`]) {
    for (const ext of ['.mp4', '.mov', '.webm']) {
      const p = join(clipsDir, `${name}${ext}`);
      if (existsSync(p)) return p;
    }
  }
  return null;
}

function parseFps(rateStr: string | undefined): number {
  if (!rateStr) return 30;
  const parts = rateStr.split('/').map(Number);
  if (parts.length === 2 && parts[1] > 0 && Number.isFinite(parts[0] / parts[1])) {
    return Number((parts[0] / parts[1]).toFixed(2));
  }
  const n = Number(rateStr);
  return Number.isFinite(n) && n > 0 ? n : 30;
}

export function probeVideoMeta(filePath: string): VideoMeta {
  if (!existsSync(filePath)) {
    return { ok: false, durationSec: 0, width: 0, height: 0, fps: 0, error: 'File does not exist' };
  }
  try {
    const raw = execFileSync(
      ffprobePath,
      [
        '-v',
        'error',
        '-select_streams',
        'v:0',
        '-show_entries',
        'stream=width,height,r_frame_rate:format=duration',
        '-of',
        'json',
        filePath,
      ],
      { encoding: 'utf8' }
    );
    const parsed = JSON.parse(raw) as {
      streams?: Array<{ width?: number; height?: number; r_frame_rate?: string }>;
      format?: { duration?: string };
    };
    const stream = parsed.streams?.[0];
    const durationSec = Number(parsed.format?.duration ?? 0);
    const width = Number(stream?.width ?? 0);
    const height = Number(stream?.height ?? 0);
    const fps = parseFps(stream?.r_frame_rate);
    if (!stream || width <= 0 || height <= 0 || !Number.isFinite(durationSec) || durationSec <= 0.1) {
      return {
        ok: false,
        durationSec: 0,
        width,
        height,
        fps,
        error: 'No valid video stream or duration <= 0.1s',
      };
    }
    return { ok: true, durationSec: Number(durationSec.toFixed(3)), width, height, fps };
  } catch (err) {
    return {
      ok: false,
      durationSec: 0,
      width: 0,
      height: 0,
      fps: 0,
      error: (err as Error).message,
    };
  }
}
