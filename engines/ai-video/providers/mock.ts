import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, unlinkSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { DEFAULT_AI_CACHE_DIR, probeVideoMeta, storeCachedClip } from '../cache.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

const SCENE_PALETTES = ['0x0b1628', '0x181028', '0x0c1f1c', '0x231311', '0x111a24'];

function findSystemFont(): string | null {
  const candidates = [
    '/System/Library/Fonts/Supplemental/Arial Bold.ttf',
    '/System/Library/Fonts/Supplemental/Arial.ttf',
    '/System/Library/Fonts/Helvetica.ttc',
    '/Library/Fonts/Arial.ttf',
  ];
  return candidates.find((p) => existsSync(p)) ?? null;
}

export function generateMockClip(opts: {
  sceneId: number;
  beat: string;
  durationSeconds: number;
  cacheKey: string;
  cacheDir?: string;
}): { clipPath: string; cacheKey: string } {
  const cacheDir = opts.cacheDir ?? DEFAULT_AI_CACHE_DIR;
  mkdirSync(cacheDir, { recursive: true });
  const tmpFile = join(cacheDir, `_tmp_mock_${opts.cacheKey}_${Date.now()}.mp4`);

  const dur = Math.max(1.5, Number(opts.durationSeconds.toFixed(3)));
  const bgColor = SCENE_PALETTES[(opts.sceneId - 1) % SCENE_PALETTES.length];
  const font = findSystemFont();

  const label = `AI MOCK - SCENE ${String(opts.sceneId).padStart(2, '0')} (${opts.beat.replace(/[^a-zA-Z0-9_-]/g, ' ')})`;
  const drawFilters: string[] = [
    'format=yuv420p',
    `drawbox=x=80:y=220:w=920:h=1120:color=0xffffff@0.06:t=fill`,
    `drawbox=x=80:y=220:w=920:h=1120:color=0xf09436@0.35:t=3`,
  ];

  if (font) {
    const escapedFont = font.replace(/:/g, '\\:').replace(/'/g, "\\'");
    const safeLabel = label.replace(/:/g, '\\:').replace(/'/g, "\\'");
    drawFilters.push(
      `drawtext=fontfile='${escapedFont}':text='${safeLabel}':fontcolor=white:fontsize=42:x=(w-text_w)/2:y=720`,
      `drawtext=fontfile='${escapedFont}':text='%{pts\\:hms}':fontcolor=0xf09436:fontsize=36:x=(w-text_w)/2:y=800`
    );
  }

  try {
    execFileSync(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      `color=c=${bgColor}:s=1080x1920:r=30:d=${dur}`,
      '-vf',
      drawFilters.join(','),
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      tmpFile,
    ]);
    const meta = probeVideoMeta(tmpFile);
    if (!meta.ok) {
      throw new Error(`Mock clip failed probe: ${meta.error}`);
    }
    const clipPath = storeCachedClip(
      opts.cacheKey,
      tmpFile,
      {
        provider: 'mock',
        model: 'mock-v1',
        sceneId: opts.sceneId,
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
