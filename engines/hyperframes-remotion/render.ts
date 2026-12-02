import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { chromium, type CDPSession, type Page } from 'playwright-core';
import { getActiveVideoEncoderLabel, getVideoEncodeArgs } from '../../core/media/video_encoder.js';
import type { Timeline } from '../postprocess/tts_pipeline.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.woff2': 'font/woff2',
};

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

export function startMotionServer(baseDir: string): Promise<{ url: string; close: () => void }> {
  return new Promise((resolvePromise) => {
    const server = createServer((req, res) => {
      const reqPath = (req.url ?? '/').split('?')[0];
      if (reqPath === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      const rel = reqPath === '/' ? 'stage.html' : reqPath.replace(/^\//, '');
      const filePath = resolve(baseDir, rel);
      if (!filePath.startsWith(baseDir) || !existsSync(filePath) || statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME_TYPES[extname(filePath)] ?? 'application/octet-stream' });
      createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolvePromise({ url: `http://127.0.0.1:${port}/`, close: () => server.close() });
    });
  });
}

export function findChrome(): string {
  return existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
}

export async function launchMotionPage(chromePath: string, url: string, timeline: Timeline) {
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--hide-scrollbars'],
  });
  const context = await browser.newContext({
    viewport: { width: timeline.width, height: timeline.height },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => console.error('[PAGEERROR]', err));
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error('[CONSOLE ERROR]', msg.text());
  });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => typeof (window as unknown as { initTimeline?: unknown }).initTimeline === 'function', {
    timeout: 10000,
  });
  await page.evaluate((tl) => {
    return (window as unknown as { initTimeline: (t: Timeline) => Promise<void> | void }).initTimeline(tl);
  }, timeline);
  const cdp = await context.newCDPSession(page);
  return { browser, page, cdp };
}

async function captureFrameJpeg(page: Page, cdp: CDPSession, t: number): Promise<Buffer> {
  await page.evaluate((ts) => {
    return new Promise<void>((res) => {
      (window as unknown as { renderFrame: (sec: number) => void }).renderFrame(ts);
      requestAnimationFrame(() => res());
    });
  }, t);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: 90 });
  return Buffer.from(data, 'base64');
}

async function renderStills(timeline: Timeline, serverUrl: string, chromePath: string, outDir: string) {
  const stillsDir = resolve(outDir, 'stills');
  rmSync(stillsDir, { recursive: true, force: true });
  mkdirSync(stillsDir, { recursive: true });
  const { browser, page, cdp } = await launchMotionPage(chromePath, serverUrl, timeline);

  const isContinuousShots = timeline.scenes.length <= 12;
  const sampleRatios: Array<[string, number]> = isContinuousShots
    ? [
        ['_01_start', 0.14],
        ['_02_mid', 0.54],
        ['_03_end', 0.88],
      ]
    : [
        ['_01_start', 0.16],
        ['_02_end', 0.78],
      ];

  const orderedFiles: string[] = [];
  const metricFailures: Array<{ shot: number; t: number; type: string; detail: string }> = [];
  const seenKeys = new Set<string>();

  for (const scene of timeline.scenes) {
    const label = scene.visual?.template ?? scene.beat ?? 'motion';
    for (const [suffix, ratio] of sampleRatios) {
      const t = scene.startSec + scene.durationSec * ratio;
      const jpgBuf = await captureFrameJpeg(page, cdp, t);
      const outJpg = resolve(stillsDir, `scene_${String(scene.id).padStart(2, '0')}${suffix}_${label}.jpg`);
      writeFileSync(outJpg, jpgBuf);
      orderedFiles.push(outJpg);
    }

    // 0-token dense DOM / safe-bounds / overflow / overlap sweep across each scene (every 0.5s)
    const steps = Math.max(3, Math.ceil(scene.durationSec / 0.5));
    for (let si = 0; si <= steps; si++) {
      const t = Math.min(scene.endSec - 0.05, scene.startSec + (scene.durationSec * si) / steps);
      const res = await page.evaluate((timeSec) => {
        return (
          window as unknown as {
            inspectFrameMetrics: (ts: number) => {
              ok: boolean;
              t: number;
              shot: number;
              issues: Array<{ shot: number; type: string; detail: string }>;
            };
          }
        ).inspectFrameMetrics(timeSec);
      }, t);
      for (const iss of res.issues) {
        const key = `${iss.shot}|${iss.type}|${iss.detail.split('(')[0]}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          metricFailures.push({ shot: iss.shot, t: res.t, type: iss.type, detail: iss.detail });
        }
      }
    }
  }

  await browser.close();

  const qaMetricsPath = resolve(outDir, 'qa_metrics.json');
  writeFileSync(
    qaMetricsPath,
    JSON.stringify(
      {
        ok: metricFailures.length === 0,
        engine: 'hyperframes-remotion',
        totalShots: timeline.scenes.length,
        recommendedMaxRounds: timeline.scenes.length >= 9 ? 3 : 2,
        issueCount: metricFailures.length,
        issues: metricFailures,
      },
      null,
      2
    )
  );

  const cols = isContinuousShots ? 3 : 4;
  const rows = Math.ceil(orderedFiles.length / cols);
  const stillsQaPath = resolve(outDir, 'stills_qa.jpg');
  const listFile = resolve(stillsDir, '.concat_list.txt');
  writeFileSync(listFile, orderedFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'));
  await new Promise<void>((res, rej) => {
    const ff = spawn(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listFile,
      '-vf',
      `scale=360:-1,tile=${cols}x${rows}`,
      '-frames:v',
      '1',
      '-q:v',
      '3',
      stillsQaPath,
    ]);
    ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`stills_qa tile failed ${code}`))));
  });
  rmSync(listFile, { force: true });

  console.log(
    JSON.stringify({
      ok: true,
      mode: 'stills',
      engine: 'hyperframes-remotion',
      count: orderedFiles.length,
      stillsDir,
      stillsQaPath,
      qaMetricsPath,
      metricsIssueCount: metricFailures.length,
    })
  );
}

async function renderVideoParallel(
  timeline: Timeline,
  serverUrl: string,
  chromePath: string,
  outMp4: string,
  workersCount: number,
  resume = false
) {
  const totalFrames = Math.ceil(timeline.totalDurationSec * timeline.fps);
  const tmpFramesDir = resolve(dirname(outMp4), '.tmp_frames');
  const hashFile = resolve(tmpFramesDir, '.checkpoint_hash');
  const timelineHash = createHash('sha256')
    .update(JSON.stringify({ totalFrames, fps: timeline.fps, w: timeline.width, h: timeline.height, motion: timeline.motion, scenes: timeline.scenes }))
    .digest('hex')
    .slice(0, 16);

  const canResume = resume && existsSync(hashFile) && readFileSync(hashFile, 'utf8').trim() === timelineHash;
  if (!canResume) {
    rmSync(tmpFramesDir, { recursive: true, force: true });
    mkdirSync(tmpFramesDir, { recursive: true });
    writeFileSync(hashFile, timelineHash, 'utf8');
  } else {
    mkdirSync(tmpFramesDir, { recursive: true });
  }

  const started = performance.now();
  const chunkSize = Math.ceil(totalFrames / workersCount);
  let completedFrames = 0;
  let skippedFrames = 0;
  let lastEmitAt = 0;

  const emitFrameProgress = (force = false) => {
    const now = performance.now();
    if (!force && now - lastEmitAt < 350) return;
    lastEmitAt = now;
    const elapsedSec = Math.max(0.1, (now - started) / 1000);
    const renderedNow = Math.max(0, completedFrames - skippedFrames);
    const fps = renderedNow > 0 ? (renderedNow / elapsedSec).toFixed(1) : '0.0';
    const pct = Math.min(92, Math.round((completedFrames / Math.max(1, totalFrames)) * 92));
    const resumeNote = skippedFrames > 0 ? ` · bỏ qua ${skippedFrames} frame đã lưu` : '';
    process.stderr.write(`PROGRESS:${pct}:Frame ${completedFrames}/${totalFrames} (${fps} fps · ${workersCount}w${resumeNote})\n`);
  };

  process.stderr.write(`PROGRESS:2:Khởi chạy ${workersCount} worker Motion Graphics (${totalFrames} frames${canResume ? ' · Resume' : ''})…\n`);

  await Promise.all(
    Array.from({ length: workersCount }, async (_, workerIdx) => {
      const startFrame = workerIdx * chunkSize;
      const endFrame = Math.min(totalFrames, startFrame + chunkSize);
      if (startFrame >= endFrame) return;

      const missingFrames: number[] = [];
      for (let frame = startFrame; frame < endFrame; frame++) {
        const fp = resolve(tmpFramesDir, `${String(frame).padStart(6, '0')}.jpg`);
        if (canResume && existsSync(fp) && statSync(fp).size > 512) {
          completedFrames++;
          skippedFrames++;
        } else {
          missingFrames.push(frame);
        }
      }
      if (missingFrames.length === 0) {
        emitFrameProgress(true);
        return;
      }

      const { browser, page, cdp } = await launchMotionPage(chromePath, serverUrl, timeline);
      try {
        for (let idx = 0; idx < missingFrames.length; idx++) {
          const frame = missingFrames[idx];
          const t = frame / timeline.fps;
          const jpgBuf = await captureFrameJpeg(page, cdp, t);
          writeFileSync(resolve(tmpFramesDir, `${String(frame).padStart(6, '0')}.jpg`), jpgBuf);
          completedFrames++;
          emitFrameProgress();
          if ((idx + 1) % 150 === 0) {
            console.log(
              `[w${workerIdx}] ${idx + 1}/${missingFrames.length} frames (${Math.round((performance.now() - started) / 1000)}s)`
            );
          }
        }
      } finally {
        await browser.close();
      }
    })
  );
  emitFrameProgress(true);

  const encLabel = getActiveVideoEncoderLabel();
  process.stderr.write(`PROGRESS:94:Đang mã hóa video_raw.mp4 bằng ${encLabel}…\n`);

  await new Promise<void>((resolveEnc, rejectEnc) => {
    const ffmpeg = spawn(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-framerate',
      String(timeline.fps),
      '-i',
      resolve(tmpFramesDir, '%06d.jpg'),
      ...getVideoEncodeArgs({ quality: 'high', crf: 18, preset: 'fast' }),
      outMp4,
    ]);
    let errLog = '';
    ffmpeg.stderr.on('data', (d) => {
      errLog += d.toString();
    });
    ffmpeg.on('close', (code) => {
      if (code === 0) resolveEnc();
      else rejectEnc(new Error(`ffmpeg failed (${code}): ${errLog}`));
    });
  });

  writeFileSync(resolve(dirname(outMp4), 'timeline.rendered.json'), JSON.stringify(timeline, null, 2));

  try {
    rmSync(tmpFramesDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  } catch (cleanupErr) {
    console.warn(`[render:motion] warning cleaning .tmp_frames: ${(cleanupErr as Error).message}`);
  }

  process.stderr.write(`PROGRESS:100:Hoàn tất video_raw.mp4 (${totalFrames} frames · ${encLabel})\n`);
  console.log(
    JSON.stringify({
      ok: true,
      mode: 'video',
      engine: 'hyperframes-remotion',
      encoder: encLabel,
      resumedFrames: skippedFrames,
      workers: workersCount,
      frames: totalFrames,
      durationSec: timeline.totalDurationSec,
      elapsedSec: Number(((performance.now() - started) / 1000).toFixed(2)),
      outMp4,
    })
  );
}

async function main() {
  const timelinePath = resolve(getFlag('--timeline') ?? 'workspace/output/motion_test_01/timeline.json');
  const outMp4 = resolve(getFlag('--out') ?? resolve(dirname(timelinePath), 'video_raw.mp4'));
  const workers = Math.max(1, Number(getFlag('--workers') ?? '4'));
  const stillsOnly = hasFlag('--stills-only');
  const resume = hasFlag('--resume');
  const timeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as Timeline;

  const server = await startMotionServer(resolve('engines/hyperframes-remotion'));
  const chromePath = findChrome();

  try {
    if (stillsOnly) {
      await renderStills(timeline, server.url, chromePath, dirname(timelinePath));
    } else {
      await renderVideoParallel(timeline, server.url, chromePath, outMp4, workers, resume);
    }
  } finally {
    server.close();
  }
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]).endsWith('render.ts');
if (isEntrypoint) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
