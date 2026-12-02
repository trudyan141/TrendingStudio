import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { getVideoEncodeArgs } from '../media/video_encoder.js';
import type { DubMusicAnalysis, DubProject } from '../../engines/postprocess/dub_pipeline.js';
import type { AssTimedSegment } from './ass_generator.js';
import { listSubtitleFonts } from './fonts.js';
import { DEFAULT_SONG_SUBTITLE_STYLE, DEFAULT_SUBTITLE_STYLE, normalizeSubtitleStyle } from './styles.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

export interface RenderHtmlCanvasOverlayOptions {
  videoPath: string;
  audioInputs: string[];
  audioMap: string[];
  preVideoFilterChain: string[];
  preVideoLabel: string;
  finalMp4: string;
  width: number;
  height: number;
  durationSec: number;
  fps?: number;
  project: DubProject;
  timings: AssTimedSegment[];
  music?: DubMusicAnalysis | null;
  onProgress?: (pct: number, msg: string) => void;
}

function findChromiumExecutable(): string | undefined {
  const candidates = [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean) as string[];
  for (const c of candidates) {
    if (existsSync(c)) return c;
  }
  return undefined;
}

/**
 * Renders transparent RGBA subtitle/lyric overlay frames using Playwright Chromium + shared
 * `studio/lyric_canvas_renderer.js`, streaming PNG frames directly into FFmpeg to composite
 * onto the source video in a single encoding pass (zero temp frame files on disk!).
 */
export async function renderHtmlCanvasSubtitles(opts: RenderHtmlCanvasOverlayOptions): Promise<void> {
  const {
    videoPath,
    audioInputs,
    audioMap,
    preVideoFilterChain,
    preVideoLabel,
    finalMp4,
    width: W,
    height: H,
    durationSec,
    project,
    timings,
    music,
    onProgress,
  } = opts;

  const fps = Math.min(30, Math.max(15, Math.round(opts.fps ?? 30)));
  const totalFrames = Math.max(1, Math.ceil(durationSec * fps));

  const isSong = project.contentMode === 'song';
  const style = normalizeSubtitleStyle(project.subStyle, isSong ? DEFAULT_SONG_SUBTITLE_STYLE : DEFAULT_SUBTITLE_STYLE);

  // Load only the required font (+ Be Vietnam Pro fallback) as base64 @font-face into Chromium
  const catalog = listSubtitleFonts();
  const neededFonts = catalog.filter(
    (f) => f.family === style.fontFamily || f.family === 'Be Vietnam Pro',
  );
  const fontFaceCss = neededFonts
    .map((f) => {
      const b64 = readFileSync(f.filePath).toString('base64');
      const mime = f.fileName.toLowerCase().endsWith('.otf') ? 'font/otf' : 'font/ttf';
      return `@font-face { font-family: "${f.family.replace(/"/g, '')}"; src: url(data:${mime};base64,${b64}); font-display: block; }`;
    })
    .join('\n');

  const sharedRendererSrc = readFileSync(resolve('studio/lyric_canvas_renderer.js'), 'utf8')
    .replace(/export function /g, 'function ');

  const payload = {
    style,
    bilingual: Boolean(project.bilingual),
    music: music ?? null,
    timings: timings.map((t) => ({
      start: t.start,
      end: t.end,
      seg: {
        id: t.seg.id,
        text: t.seg.text,
        repairedSource: t.seg.repairedSource,
        translated: t.seg.translated,
      },
    })),
  };

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
${fontFaceCss}
html, body { margin: 0; padding: 0; width: ${W}px; height: ${H}px; background: transparent; overflow: hidden; }
canvas { display: block; width: ${W}px; height: ${H}px; background: transparent; }
</style>
</head>
<body>
<canvas id="c" width="${W}" height="${H}"></canvas>
<script>
${sharedRendererSrc}
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d', { alpha: true });
const PAYLOAD = ${JSON.stringify(payload)};
window.__hasSub = (t) => hasActiveSubtitleAt(t, PAYLOAD);
window.__renderFrame = (t) => {
  drawLyricFrame(ctx, ${W}, ${H}, t, PAYLOAD);
};
</script>
</body>
</html>`;

  const execPath = findChromiumExecutable();
  const browser = await chromium.launch({
    headless: true,
    ...(execPath ? { executablePath: execPath } : {}),
    args: ['--no-sandbox', '--disable-gpu-sandbox', '--font-render-hinting=none'],
  });

  try {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);

    // Pre-capture 1 empty transparent PNG buffer to reuse on silent frames (massive speedup!)
    const emptyPng = await page.screenshot({ type: 'png', omitBackground: true });

    // Input indices for ffmpeg:
    //   0: source video
    //   1..(audioInputs.length/2): optional dub audio
    //   last input (pipeIdx): piped transparent PNG overlay stream
    const pipeIdx = 1 + audioInputs.length / 2;
    const filterParts = [...preVideoFilterChain];
    filterParts.push(`[${preVideoLabel}][${pipeIdx}:v]overlay=0:0:shortest=1:format=auto[vout]`);

    const ffArgs = [
      '-hide_banner',
      '-loglevel', 'error',
      '-y',
      '-i', videoPath,
      ...audioInputs,
      '-f', 'image2pipe',
      '-vcodec', 'png',
      '-r', String(fps),
      '-i', 'pipe:0',
      '-filter_complex', filterParts.join(';'),
      '-map', '[vout]',
      ...audioMap,
      ...getVideoEncodeArgs({ quality: 'high', crf: 19, preset: 'veryfast' }),
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      '-t', durationSec.toFixed(3),
      finalMp4,
    ];

    const ffProc = spawn(ffmpegPath, ffArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
    let ffErr = '';
    ffProc.stderr.on('data', (d: Buffer) => {
      ffErr += d.toString('utf8');
    });

    const ffDone = new Promise<void>((res, rej) => {
      ffProc.on('error', rej);
      ffProc.on('close', (code) => {
        if (code === 0) res();
        else rej(new Error(`ffmpeg html_canvas composite failed (exit ${code}): ${ffErr.slice(-500)}`));
      });
    });

    const writeChunk = (buf: Buffer): Promise<void> =>
      new Promise((res, rej) => {
        if (ffProc.stdin.destroyed) return res();
        const ok = ffProc.stdin.write(buf, (err) => (err ? rej(err) : undefined));
        if (ok) res();
        else ffProc.stdin.once('drain', res);
      });

    for (let f = 0; f < totalFrames; f++) {
      const t = f / fps;
      const active = await page.evaluate((ts) => {
        const w = window as unknown as { __hasSub: (x: number) => boolean };
        return w.__hasSub(ts);
      }, t);
      if (!active) {
        await writeChunk(emptyPng);
      } else {
        await page.evaluate((ts) => {
          const w = window as unknown as { __renderFrame: (x: number) => void };
          w.__renderFrame(ts);
        }, t);
        const png = await page.screenshot({ type: 'png', omitBackground: true });
        await writeChunk(png);
      }
      if (f % Math.max(15, Math.round(totalFrames / 20)) === 0 || f === totalFrames - 1) {
        const pct = Math.round(((f + 1) / totalFrames) * 100);
        onProgress?.(pct, `Đang render hiệu ứng HTML5 Canvas Pro (${f + 1}/${totalFrames} frame · ${pct}%)…`);
      }
    }

    ffProc.stdin.end();
    await ffDone;
  } finally {
    await browser.close();
  }
}
