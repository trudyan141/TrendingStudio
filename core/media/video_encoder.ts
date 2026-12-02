import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

export type VideoEncodeQuality = 'high' | 'medium' | 'fast';

let cachedVtAvailable: boolean | null = null;

/**
 * Checks once whether the bundled ffmpeg binary supports Apple VideoToolbox H.264.
 * Runs at 0 tokens in ~40ms on macOS; always returns false on non-darwin platforms.
 */
export function isVideoToolboxAvailable(): boolean {
  if (cachedVtAvailable !== null) return cachedVtAvailable;
  if (process.platform !== 'darwin') {
    cachedVtAvailable = false;
    return false;
  }
  try {
    const out = execFileSync(ffmpegPath, ['-hide_banner', '-encoders'], {
      encoding: 'utf8',
      timeout: 5000,
    });
    cachedVtAvailable = /\bh264_videotoolbox\b/.test(out);
  } catch {
    cachedVtAvailable = false;
  }
  return cachedVtAvailable;
}

export function shouldUseVideoToolbox(): boolean {
  const envVal = (process.env.TRENDING_HW_ENCODE ?? '1').trim().toLowerCase();
  if (envVal === '0' || envVal === 'false' || envVal === 'off' || envVal === 'libx264') {
    return false;
  }
  return isVideoToolboxAvailable();
}

export interface VideoEncodeOptions {
  quality?: VideoEncodeQuality;
  crf?: number;
  preset?: string;
}

/**
 * Returns optimal FFmpeg `-c:v ...` encoding arguments:
 * - On macOS with Apple Silicon / VideoToolbox enabled: uses hardware `h264_videotoolbox`
 *   (2x-4x faster, ~10x lower CPU usage so multiple videos render smoothly in parallel).
 * - Automatically falls back to `libx264` on Windows/Linux or when disabled via TRENDING_HW_ENCODE=0.
 */
export function getVideoEncodeArgs(opts: VideoEncodeOptions = {}): string[] {
  const quality = opts.quality ?? 'high';
  if (shouldUseVideoToolbox()) {
    // VideoToolbox -q:v scale is 1..100 (higher = better quality; 68 ≈ crf 18, 62 ≈ crf 20, 56 ≈ crf 22)
    let qv = quality === 'high' ? 68 : quality === 'medium' ? 62 : 56;
    if (typeof opts.crf === 'number' && Number.isFinite(opts.crf)) {
      if (opts.crf <= 18) qv = 68;
      else if (opts.crf <= 20) qv = 62;
      else qv = 56;
    }
    return [
      '-c:v',
      'h264_videotoolbox',
      '-q:v',
      String(qv),
      '-allow_sw',
      '1',
      '-pix_fmt',
      'yuv420p',
    ];
  }

  const crf =
    opts.crf ?? (quality === 'high' ? 18 : quality === 'medium' ? 20 : 22);
  const preset =
    opts.preset ?? (quality === 'high' ? 'fast' : quality === 'medium' ? 'veryfast' : 'veryfast');

  return [
    '-c:v',
    'libx264',
    '-preset',
    preset,
    '-crf',
    String(crf),
    '-pix_fmt',
    'yuv420p',
  ];
}

export function getActiveVideoEncoderLabel(): string {
  return shouldUseVideoToolbox() ? 'h264_videotoolbox (Apple HW)' : 'libx264 (CPU)';
}
