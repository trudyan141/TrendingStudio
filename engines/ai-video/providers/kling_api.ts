import { createHmac } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_AI_CACHE_DIR, probeVideoMeta, storeCachedClip } from '../cache.js';

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function buildKlingJwt(ak: string, sk: string): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64Url(JSON.stringify({ iss: ak, exp: now + 1800, nbf: now - 5 }));
  const data = `${header}.${payload}`;
  const sig = base64Url(createHmac('sha256', sk).update(data).digest());
  return `${data}.${sig}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function buildKlingRequestPayload(opts: {
  model: string;
  prompt: string;
  negativePrompt: string;
  aspectRatio: string;
  durationSeconds: number;
  firstFramePath?: string;
  lastFramePath?: string;
}): { modePath: 'image2video' | 'text2video'; body: Record<string, unknown> } {
  const hasImage = Boolean(opts.firstFramePath && existsSync(opts.firstFramePath));
  const hasTail = Boolean(opts.lastFramePath && existsSync(opts.lastFramePath));
  const modePath = hasImage ? 'image2video' : 'text2video';

  const body: Record<string, unknown> = {
    model_name: opts.model,
    prompt: opts.prompt,
    negative_prompt: opts.negativePrompt,
    aspect_ratio: opts.aspectRatio,
    duration: opts.durationSeconds <= 5 ? '5' : '10',
    mode: 'std',
  };
  if (hasImage && opts.firstFramePath) {
    body.image = readFileSync(opts.firstFramePath).toString('base64');
  }
  if (hasImage && hasTail && opts.lastFramePath) {
    body.image_tail = readFileSync(opts.lastFramePath).toString('base64');
  }
  return { modePath, body };
}

export async function generateKlingApiClip(opts: {
  model: string;
  prompt: string;
  negativePrompt: string;
  aspectRatio: string;
  durationSeconds: number;
  firstFramePath?: string;
  lastFramePath?: string;
  cacheKey: string;
  cacheDir?: string;
}): Promise<{ clipPath: string; cacheKey: string }> {
  const ak = process.env.KLING_ACCESS_KEY?.trim();
  const sk = process.env.KLING_SECRET_KEY?.trim();
  if (!ak || !sk) {
    throw new Error('KLING_ACCESS_KEY and KLING_SECRET_KEY are required for kling-api provider');
  }

  const baseUrl = process.env.KLING_API_BASE?.trim() || 'https://api-singapore.klingai.com';
  const { modePath, body } = buildKlingRequestPayload(opts);
  const token = buildKlingJwt(ak, sk);

  const startRes = await fetch(`${baseUrl}/v1/videos/${modePath}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!startRes.ok) {
    throw new Error(`Kling API start failed (${startRes.status}): ${(await startRes.text()).slice(0, 400)}`);
  }
  const startJson = (await startRes.json()) as { data?: { task_id?: string }; message?: string };
  const taskId = startJson.data?.task_id;
  if (!taskId) {
    throw new Error(`Kling API did not return task_id: ${JSON.stringify(startJson)}`);
  }

  let videoUrl: string | undefined;
  for (let attempt = 0; attempt < 75; attempt++) {
    await sleep(8000);
    const pollToken = buildKlingJwt(ak, sk);
    const pollRes = await fetch(`${baseUrl}/v1/videos/${modePath}/${encodeURIComponent(taskId)}`, {
      headers: { Authorization: `Bearer ${pollToken}` },
    });
    if (!pollRes.ok) {
      throw new Error(`Kling API poll failed (${pollRes.status})`);
    }
    const pollJson = (await pollRes.json()) as {
      data?: {
        task_status?: string;
        task_status_msg?: string;
        task_result?: { videos?: Array<{ url?: string }> };
      };
    };
    const status = pollJson.data?.task_status;
    if (status === 'succeed') {
      videoUrl = pollJson.data?.task_result?.videos?.[0]?.url;
      break;
    }
    if (status === 'failed') {
      throw new Error(`Kling generation failed: ${pollJson.data?.task_status_msg ?? 'unknown error'}`);
    }
  }

  if (!videoUrl) {
    throw new Error('Kling API timed out or returned no video URL');
  }

  const cacheDir = opts.cacheDir ?? DEFAULT_AI_CACHE_DIR;
  mkdirSync(cacheDir, { recursive: true });
  const tmpFile = join(cacheDir, `_tmp_kling_${opts.cacheKey}_${Date.now()}.mp4`);
  try {
    const dl = await fetch(videoUrl);
    if (!dl.ok) throw new Error(`Kling video download failed (${dl.status})`);
    writeFileSync(tmpFile, Buffer.from(await dl.arrayBuffer()));
    const meta = probeVideoMeta(tmpFile);
    if (!meta.ok) throw new Error(`Downloaded Kling clip invalid: ${meta.error}`);
    const clipPath = storeCachedClip(
      opts.cacheKey,
      tmpFile,
      {
        provider: 'kling-api',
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
