import { spawn } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import type { Timeline } from '../postprocess/tts_pipeline.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function startStaticServer(sceneDir: string, threeDir: string): Promise<{ url: string; close: () => void }> {
  return new Promise((resolvePromise) => {
    const server = createServer((req, res) => {
      const reqPath = (req.url ?? '/').split('?')[0];
      if (reqPath === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }
      const filePath = reqPath.startsWith('/three/')
        ? resolve(threeDir, reqPath.replace('/three/', ''))
        : resolve(sceneDir, reqPath === '/' ? 'scene.html' : reqPath.replace(/^\//, ''));

      if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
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

function findChrome(): string {
  return existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
}

async function launchBrowserPage(chromePath: string, url: string, timeline: Timeline) {
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--no-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: timeline.width, height: timeline.height } });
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
  return { browser, page };
}

async function renderStills(timeline: Timeline, serverUrl: string, chromePath: string, outDir: string) {
  const stillsDir = resolve(outDir, 'stills');
  rmSync(stillsDir, { recursive: true, force: true });
  mkdirSync(stillsDir, { recursive: true });
  const { browser, page } = await launchBrowserPage(chromePath, serverUrl, timeline);

  const isContinuousShots = timeline.scenes.length <= 12;
  const sampleRatios: Array<[string, number]> = isContinuousShots
    ? [
        [`_01_start`, 0.08],
        [`_02_mid`, 0.5],
        [`_03_end`, 0.86],
      ]
    : [
        [`_01_start`, 0.08],
        [`_02_end`, 0.72],
      ];

  const orderedFiles: string[] = [];
  const metricFailures: Array<{ shot: number; t: number; type: string; detail: string }> = [];
  const seenKeys = new Set<string>();

  for (const scene of timeline.scenes) {
    for (const [suffix, ratio] of sampleRatios) {
      const t = scene.startSec + scene.durationSec * ratio;
      const b64 = await page.evaluate((timeSec) => {
        return (window as unknown as { renderAndGrabJpeg: (ts: number) => string }).renderAndGrabJpeg(timeSec);
      }, t);
      const outJpg = resolve(stillsDir, `scene_${String(scene.id).padStart(2, '0')}${suffix}_${scene.location}.jpg`);
      writeFileSync(outJpg, Buffer.from(b64, 'base64'));
      orderedFiles.push(outJpg);
    }

    // 0-token dense geometry/frustum/raycast/penetration sweep across each scene (every 0.5s)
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
        totalShots: timeline.scenes.length,
        recommendedMaxRounds: timeline.scenes.length >= 9 ? 3 : 2,
        issueCount: metricFailures.length,
        issues: metricFailures,
      },
      null,
      2
    )
  );

  // Stitch a single token-efficient contact-sheet montage (stills_qa.jpg) for rapid 1-call Vision QA
  const cols = isContinuousShots ? 3 : 4;
  const rows = Math.ceil(orderedFiles.length / cols);
  const stillsQaPath = resolve(outDir, 'stills_qa.jpg');
  const listFile = resolve(stillsDir, '.concat_list.txt');
  writeFileSync(listFile, orderedFiles.map((f) => `file '${f}'`).join('\n'));
  await new Promise<void>((res, rej) => {
    const ff = spawn(ffmpegPath, [
      '-hide_banner',
      '-loglevel', 'error',
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', listFile,
      '-vf', `scale=360:-1,tile=${cols}x${rows}`,
      '-frames:v', '1',
      '-q:v', '3',
      stillsQaPath,
    ]);
    ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`stills_qa tile failed ${code}`))));
  });
  rmSync(listFile, { force: true });

  console.log(JSON.stringify({ ok: true, mode: 'stills', count: orderedFiles.length, stillsDir, stillsQaPath, qaMetricsPath, metricsIssueCount: metricFailures.length }));
}

async function renderVideoParallel(
  timeline: Timeline,
  serverUrl: string,
  chromePath: string,
  outMp4: string,
  workersCount: number
) {
  const totalFrames = Math.ceil(timeline.totalDurationSec * timeline.fps);
  const tmpFramesDir = resolve(dirname(outMp4), '.tmp_frames');
  rmSync(tmpFramesDir, { recursive: true, force: true });
  mkdirSync(tmpFramesDir, { recursive: true });

  const started = performance.now();
  const chunkSize = Math.ceil(totalFrames / workersCount);

  await Promise.all(
    Array.from({ length: workersCount }, async (_, workerIdx) => {
      const startFrame = workerIdx * chunkSize;
      const endFrame = Math.min(totalFrames, startFrame + chunkSize);
      if (startFrame >= endFrame) return;

      const { browser, page } = await launchBrowserPage(chromePath, serverUrl, timeline);
      for (let frame = startFrame; frame < endFrame; frame++) {
        const t = frame / timeline.fps;
        const b64 = await page.evaluate((timeSec) => {
          return (window as unknown as { renderAndGrabJpeg: (ts: number) => string }).renderAndGrabJpeg(timeSec);
        }, t);
        writeFileSync(resolve(tmpFramesDir, `${String(frame).padStart(6, '0')}.jpg`), Buffer.from(b64, 'base64'));
        if ((frame - startFrame + 1) % 150 === 0) {
          console.log(`[w${workerIdx}] ${frame - startFrame + 1}/${endFrame - startFrame} frames (${Math.round((performance.now() - started) / 1000)}s)`);
        }
      }
      await browser.close();
    })
  );

  // Encode numbered JPEGs into video_raw.mp4
  await new Promise<void>((resolveEnc, rejectEnc) => {
    const ffmpeg = spawn(ffmpegPath, [
      '-hide_banner',
      '-loglevel', 'error',
      '-y',
      '-framerate', String(timeline.fps),
      '-i', resolve(tmpFramesDir, '%06d.jpg'),
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '18',
      '-pix_fmt', 'yuv420p',
      outMp4,
    ]);
    let errLog = '';
    ffmpeg.stderr.on('data', (d) => { errLog += d.toString(); });
    ffmpeg.on('close', (code) => {
      if (code === 0) resolveEnc();
      else rejectEnc(new Error(`ffmpeg failed (${code}): ${errLog}`));
    });
  });

  // Save timeline snapshot matching this video_raw.mp4 so `npm run remux` can measure per-scene drift later
  writeFileSync(resolve(dirname(outMp4), 'timeline.rendered.json'), JSON.stringify(timeline, null, 2));

  try {
    rmSync(tmpFramesDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 250 });
  } catch (cleanupErr) {
    console.warn(`[render:2d3d] warning cleaning .tmp_frames: ${(cleanupErr as Error).message}`);
  }
  console.log(
    JSON.stringify({
      ok: true,
      mode: 'video',
      workers: workersCount,
      frames: totalFrames,
      durationSec: timeline.totalDurationSec,
      elapsedSec: Number(((performance.now() - started) / 1000).toFixed(2)),
      outMp4,
    })
  );
}

async function main() {
  const timelinePath = resolve(getFlag('--timeline') ?? 'workspace/output/demo_01/timeline.json');
  const outMp4 = resolve(getFlag('--out') ?? resolve(dirname(timelinePath), 'video_raw.mp4'));
  const workers = Math.max(1, Number(getFlag('--workers') ?? '4'));
  const stillsOnly = hasFlag('--stills-only');
  const timeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as Timeline;

  const server = await startStaticServer(resolve('engines/threejs-2d3d'), resolve('node_modules/three/build'));
  const chromePath = findChrome();

  try {
    if (stillsOnly) {
      await renderStills(timeline, server.url, chromePath, dirname(timelinePath));
    } else {
      await renderVideoParallel(timeline, server.url, chromePath, outMp4, workers);
    }
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
