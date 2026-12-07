import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { getActiveVideoEncoderLabel, getVideoEncodeArgs } from '../../core/media/video_encoder.js';
import type { Timeline } from '../postprocess/tts_pipeline.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.hdr': 'application/octet-stream',
  '.exr': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
};

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function safeResolveUnder(rootDir: string, relPath: string): string | null {
  const clean = relPath.replace(/^\/+/, '');
  const full = resolve(rootDir, clean);
  const rootPrefix = rootDir.endsWith('/') ? rootDir : `${rootDir}/`;
  if (full !== rootDir && !full.startsWith(rootPrefix)) return null;
  return full;
}

function startStaticServer(
  sceneDir: string,
  threeBuildDir: string,
  threeAddonsDir: string,
  vendorDir: string,
  assetsDir: string,
  episodeDir: string
): Promise<{ url: string; close: () => void }> {
  return new Promise((resolvePromise) => {
    const server = createServer((req, res) => {
      const reqPath = decodeURIComponent((req.url ?? '/').split('?')[0]);
      if (reqPath === '/favicon.ico') {
        res.writeHead(204);
        res.end();
        return;
      }

      let filePath: string | null = null;
      if (reqPath.startsWith('/three/addons/')) {
        filePath = safeResolveUnder(threeAddonsDir, reqPath.slice('/three/addons/'.length));
      } else if (reqPath.startsWith('/three/')) {
        filePath = safeResolveUnder(threeBuildDir, reqPath.slice('/three/'.length));
      } else if (reqPath.startsWith('/vendor/')) {
        filePath = safeResolveUnder(vendorDir, reqPath.slice('/vendor/'.length));
      } else if (reqPath.startsWith('/assets/')) {
        filePath = safeResolveUnder(assetsDir, reqPath.slice('/assets/'.length));
      } else if (reqPath.startsWith('/ep/')) {
        filePath = safeResolveUnder(episodeDir, reqPath.slice('/ep/'.length));
      } else {
        filePath = safeResolveUnder(sceneDir, reqPath === '/' ? 'scene.html' : reqPath.slice(1));
      }

      if (!filePath || !existsSync(filePath) || statSync(filePath).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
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

function buildGpuLaunchArgs(gpuMode: string): string[] {
  const mode = gpuMode.toLowerCase();
  const useMetal = mode === 'metal' || (mode === 'auto' && process.platform === 'darwin');
  if (useMetal) {
    return ['--enable-webgl', '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=metal', '--no-sandbox'];
  }
  return ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'];
}

let loggedGpuBackend = false;

async function launchBrowserPage(chromePath: string, url: string, timeline: Timeline, gpuMode = 'auto') {
  const modesToTry =
    gpuMode === 'auto' && process.platform === 'darwin' ? ['metal', 'swiftshader'] : [gpuMode];

  let lastErr: unknown = null;
  for (const mode of modesToTry) {
    const browser = await chromium.launch({
      executablePath: chromePath,
      headless: true,
      args: buildGpuLaunchArgs(mode),
    });
    try {
      const page = await browser.newPage({ viewport: { width: timeline.width, height: timeline.height } });
      page.on('pageerror', (err) => console.error('[PAGEERROR]', err));
      page.on('console', (msg) => {
        if (msg.type() === 'error') console.error('[CONSOLE ERROR]', msg.text());
      });
      await page.goto(url, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => typeof (window as unknown as { initTimeline?: unknown }).initTimeline === 'function', {
        timeout: 15000,
      });
      if (!loggedGpuBackend) {
        loggedGpuBackend = true;
        const gpuInfo = await page.evaluate(() => {
          const gl = (document.getElementById('gl') as HTMLCanvasElement | null)?.getContext('webgl2');
          const ext = gl?.getExtension('WEBGL_debug_renderer_info');
          return ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
        });
        console.error(`[render:2d3d] GPU (${mode}): ${gpuInfo}`);
      }
      await page.evaluate((tl) => {
        return (window as unknown as { initTimeline: (t: Timeline) => Promise<void> | void }).initTimeline(tl);
      }, timeline);
      return { browser, page };
    } catch (err) {
      lastErr = err;
      await browser.close().catch(() => {});
      if (mode === modesToTry[modesToTry.length - 1]) throw err;
      console.error(`[render:2d3d] GPU mode "${mode}" failed, falling back...`, (err as Error).message);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Failed to launch headless WebGL browser');
}

async function renderStills(timeline: Timeline, serverUrl: string, chromePath: string, outDir: string, gpuMode: string) {
  const stillsDir = resolve(outDir, 'stills');
  rmSync(stillsDir, { recursive: true, force: true });
  mkdirSync(stillsDir, { recursive: true });
  const { browser, page } = await launchBrowserPage(chromePath, serverUrl, timeline, gpuMode);

  const isShortEpisode = timeline.scenes.length <= 12;
  const isLongEpisode = timeline.scenes.length > 24;
  const sampleRatios: Array<[string, number]> = isShortEpisode
    ? [
        [`_01_start`, 0.08],
        [`_02_mid`, 0.5],
        [`_03_end`, 0.86],
      ]
    : isLongEpisode
      ? [[`_01_mid`, 0.5]]
      : [
          [`_01_start`, 0.08],
          [`_02_end`, 0.72],
        ];
  // Smart sampling for long episodes (>24 scenes): capture at most 24 evenly spaced representative scenes
  // for stills_qa.jpg while STILL running 100% 0-token inspectFrameMetrics across every single scene!
  const sampledSceneIds = new Set<number>();
  if (isLongEpisode) {
    const maxStills = 24;
    const step = (timeline.scenes.length - 1) / (maxStills - 1);
    for (let i = 0; i < maxStills; i++) {
      const idx = Math.min(timeline.scenes.length - 1, Math.round(i * step));
      sampledSceneIds.add(timeline.scenes[idx].id);
    }
  } else {
    for (const s of timeline.scenes) sampledSceneIds.add(s.id);
  }

  const orderedFiles: string[] = [];
  const metricFailures: Array<{ shot: number; t: number; type: string; detail: string }> = [];
  const seenKeys = new Set<string>();
  const camSamples: Array<{ shot: number; distance: number; azimuthDeg: number; elevationDeg: number; fov: number; shotIntent: string }> = [];

  for (const scene of timeline.scenes) {
    if (sampledSceneIds.has(scene.id)) {
      for (const [suffix, ratio] of sampleRatios) {
        const t = scene.startSec + scene.durationSec * ratio;
        const b64 = await page.evaluate((timeSec) => {
          return (window as unknown as { renderAndGrabJpeg: (ts: number) => string }).renderAndGrabJpeg(timeSec);
        }, t);
        const outJpg = resolve(stillsDir, `scene_${String(scene.id).padStart(2, '0')}${suffix}_${scene.location}.jpg`);
        writeFileSync(outJpg, Buffer.from(b64, 'base64'));
        orderedFiles.push(outJpg);
      }
    }

    // 0-token dense geometry/frustum/raycast/penetration sweep across each scene (every 0.5s, or 1.0s on >24 scenes)
    const sampleStepSec = isLongEpisode ? 1.0 : 0.5;
    const steps = Math.max(3, Math.ceil(scene.durationSec / sampleStepSec));
    for (let si = 0; si <= steps; si++) {
      const t = Math.min(scene.endSec - 0.05, scene.startSec + (scene.durationSec * si) / steps);
      const res = await page.evaluate((timeSec) => {
        return (
          window as unknown as {
            inspectFrameMetrics: (ts: number) => {
              ok: boolean;
              t: number;
              shot: number;
              shotIntent?: string;
              camera?: { distance: number; azimuthDeg: number; elevationDeg: number; fov: number };
              issues: Array<{ shot: number; type: string; detail: string }>;
            };
          }
        ).inspectFrameMetrics(timeSec);
      }, t);
      if (res.camera) {
        camSamples.push({
          shot: res.shot,
          distance: res.camera.distance,
          azimuthDeg: res.camera.azimuthDeg,
          elevationDeg: res.camera.elevationDeg,
          fov: res.camera.fov,
          shotIntent: res.shotIntent ?? 'hero_framing',
        });
      }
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

  const distances = camSamples.map((c) => c.distance);
  const azimuths = camSamples.map((c) => c.azimuthDeg);
  const elevations = camSamples.map((c) => c.elevationDeg);
  const minDist = distances.length ? Math.min(...distances) : 0;
  const maxDist = distances.length ? Math.max(...distances) : 0;
  const scaleRatio = minDist > 0 ? Number((maxDist / minDist).toFixed(2)) : 1;
  const azSpread = azimuths.length ? Number((Math.max(...azimuths) - Math.min(...azimuths)).toFixed(1)) : 0;
  const elSpread = elevations.length ? Number((Math.max(...elevations) - Math.min(...elevations)).toFixed(1)) : 0;

  const qaMetricsPath = resolve(outDir, 'qa_metrics.json');
  writeFileSync(
    qaMetricsPath,
    JSON.stringify(
      {
        ok: metricFailures.length === 0,
        totalShots: timeline.scenes.length,
        recommendedMaxRounds: timeline.scenes.length >= 9 ? 3 : 2,
        issueCount: metricFailures.length,
        cameraDiversity: {
          minDistanceM: Number(minDist.toFixed(2)),
          maxDistanceM: Number(maxDist.toFixed(2)),
          scaleRatio,
          azimuthSpreadDeg: azSpread,
          elevationSpreadDeg: elSpread,
          intentsUsed: [...new Set(camSamples.map((c) => c.shotIntent))],
        },
        issues: metricFailures,
      },
      null,
      2
    )
  );

  // Stitch a single token-efficient contact-sheet montage (stills_qa.jpg) for rapid 1-call Vision QA
  const cols = isShortEpisode ? 3 : 4;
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
  workersCount: number,
  gpuMode: string,
  resume = false
) {
  const totalFrames = Math.ceil(timeline.totalDurationSec * timeline.fps);
  const tmpFramesDir = resolve(dirname(outMp4), '.tmp_frames');
  const hashFile = resolve(tmpFramesDir, '.checkpoint_hash');
  const epDir = dirname(outMp4);
  const castFingerprint = Object.entries(
    (timeline as unknown as { cast?: Record<string, { characterStyle?: string; spriteUrl?: string; rigMetaUrl?: string }> }).cast ?? {}
  )
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([id, spec]) => {
      let fileStamp = 'none';
      if (typeof spec?.spriteUrl === 'string' && spec.spriteUrl.startsWith('/ep/')) {
        const abs = resolve(epDir, spec.spriteUrl.slice('/ep/'.length));
        if (existsSync(abs)) {
          const st = statSync(abs);
          fileStamp = `${st.size}:${Math.trunc(st.mtimeMs)}`;
        }
      }
      return { id, style: spec?.characterStyle ?? '', sprite: spec?.spriteUrl ?? '', rig: spec?.rigMetaUrl ?? '', fileStamp };
    });
  const worldPlanAbs = resolve(epDir, 'world_plan.json');
  const worldPlanStamp = existsSync(worldPlanAbs)
    ? `${statSync(worldPlanAbs).size}:${Math.trunc(statSync(worldPlanAbs).mtimeMs)}`
    : 'none';
  const timelineHash = createHash('sha256')
    .update(
      JSON.stringify({
        totalFrames,
        fps: timeline.fps,
        w: timeline.width,
        h: timeline.height,
        world: timeline.world,
        characterStyle: (timeline as unknown as { characterStyle?: string }).characterStyle ?? '',
        castFingerprint,
        worldPlanStamp,
        scenes: timeline.scenes,
      })
    )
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

  process.stderr.write(`PROGRESS:2:Khởi chạy ${workersCount} worker render 2D-3D (${totalFrames} frames${canResume ? ' · Resume' : ''})…\n`);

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

      const { browser, page } = await launchBrowserPage(chromePath, serverUrl, timeline, gpuMode);
      try {
        for (let idx = 0; idx < missingFrames.length; idx++) {
          const frame = missingFrames[idx];
          const t = frame / timeline.fps;
          const b64 = await page.evaluate((timeSec) => {
            return (window as unknown as { renderAndGrabJpeg: (ts: number) => string }).renderAndGrabJpeg(timeSec);
          }, t);
          writeFileSync(resolve(tmpFramesDir, `${String(frame).padStart(6, '0')}.jpg`), Buffer.from(b64, 'base64'));
          completedFrames++;
          emitFrameProgress();
          if ((idx + 1) % 150 === 0) {
            console.log(`[w${workerIdx}] ${idx + 1}/${missingFrames.length} frames (${Math.round((performance.now() - started) / 1000)}s)`);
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

  // Encode numbered JPEGs into video_raw.mp4
  await new Promise<void>((resolveEnc, rejectEnc) => {
    const ffmpeg = spawn(ffmpegPath, [
      '-hide_banner',
      '-loglevel', 'error',
      '-y',
      '-framerate', String(timeline.fps),
      '-i', resolve(tmpFramesDir, '%06d.jpg'),
      ...getVideoEncodeArgs({ quality: 'high', crf: 18, preset: 'fast' }),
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
  process.stderr.write(`PROGRESS:100:Hoàn tất video_raw.mp4 (${totalFrames} frames · ${encLabel})\n`);
  console.log(
    JSON.stringify({
      ok: true,
      mode: 'video',
      workers: workersCount,
      encoder: encLabel,
      resumedFrames: skippedFrames,
      frames: totalFrames,
      durationSec: timeline.totalDurationSec,
      elapsedSec: Number(((performance.now() - started) / 1000).toFixed(2)),
      outMp4,
    })
  );
}

function syncTimelineCastWithEpisodeAssets(timeline: Timeline, epDir: string, timelinePath: string): void {
  const tlRecord = timeline as unknown as Record<string, unknown> & {
    characterStyle?: string;
    cast?: Record<string, Record<string, unknown>>;
  };
  if (!tlRecord.cast || typeof tlRecord.cast !== 'object') return;

  let scriptCast: Record<string, Record<string, unknown>> | null = null;
  let scriptCharStyle: string | undefined;
  const scriptPath = resolve(epDir, 'script.json');
  if (existsSync(scriptPath)) {
    try {
      const parsed = JSON.parse(readFileSync(scriptPath, 'utf8')) as {
        characterStyle?: string;
        cast?: Record<string, Record<string, unknown>>;
      };
      scriptCast = parsed.cast ?? null;
      scriptCharStyle = parsed.characterStyle;
    } catch {
      // ignore
    }
  }

  let changed = false;
  if (scriptCharStyle && tlRecord.characterStyle !== scriptCharStyle) {
    tlRecord.characterStyle = scriptCharStyle;
    changed = true;
  }

  let syncedCount = 0;
  for (const [id, spec] of Object.entries(tlRecord.cast)) {
    if (!spec || typeof spec !== 'object') continue;
    const scSpec = scriptCast?.[id];
    const effStyle = String(scSpec?.characterStyle || spec.characterStyle || tlRecord.characterStyle || 'ai_25d');
    if (scSpec?.characterStyle && spec.characterStyle !== scSpec.characterStyle) {
      spec.characterStyle = scSpec.characterStyle;
      changed = true;
    }
    if (effStyle === 'vector_pro') continue;

    // Prefer explicit painted sprite from script.json or on-disk `cast/<id>.png`
    let targetSpriteUrl = typeof scSpec?.spriteUrl === 'string' && scSpec.spriteUrl ? scSpec.spriteUrl : (typeof spec.spriteUrl === 'string' ? spec.spriteUrl : '');
    const defaultCastRel = `cast/${id}.png`;
    if (!targetSpriteUrl && existsSync(resolve(epDir, defaultCastRel))) {
      targetSpriteUrl = `/ep/${defaultCastRel}`;
    }
    if (targetSpriteUrl) {
      // Verify local /ep/ file actually exists before binding
      const isEpPath = targetSpriteUrl.startsWith('/ep/');
      const localAbs = isEpPath ? resolve(epDir, targetSpriteUrl.slice('/ep/'.length)) : null;
      if (!isEpPath || (localAbs && existsSync(localAbs))) {
        if (spec.spriteUrl !== targetSpriteUrl) {
          spec.spriteUrl = targetSpriteUrl;
          changed = true;
        }
        const rigCandidate =
          (typeof scSpec?.rigMetaUrl === 'string' && scSpec.rigMetaUrl) ||
          targetSpriteUrl.replace(/\.png$/i, '.rig.json');
        if (rigCandidate.startsWith('/ep/') && existsSync(resolve(epDir, rigCandidate.slice('/ep/'.length)))) {
          if (spec.rigMetaUrl !== rigCandidate) {
            spec.rigMetaUrl = rigCandidate;
            changed = true;
          }
        }
        syncedCount++;
      }
    }
  }

  if (changed) {
    try {
      writeFileSync(timelinePath, JSON.stringify(timeline, null, 2));
      console.error(`[render:2d3d] Synced ${syncedCount} AI cast sprite(s) into timeline.json before render.`);
    } catch {
      // non-fatal; in-memory timeline is already synced
    }
  }
}

async function main() {
  const timelinePath = resolve(getFlag('--timeline') ?? 'workspace/output/demo_01/timeline.json');
  const outMp4 = resolve(getFlag('--out') ?? resolve(dirname(timelinePath), 'video_raw.mp4'));
  const workers = Math.max(1, Number(getFlag('--workers') ?? '4'));
  const gpuMode = getFlag('--gpu') ?? 'auto';
  const stillsOnly = hasFlag('--stills-only');
  const timeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as Timeline;
  const resume = hasFlag('--resume') || (!hasFlag('--no-resume') && timeline.totalDurationSec > 120);

  const epDir = dirname(timelinePath);
  syncTimelineCastWithEpisodeAssets(timeline, epDir, timelinePath);
  const server = await startStaticServer(
    resolve('engines/threejs-2d3d'),
    resolve('node_modules/three/build'),
    resolve('node_modules/three/examples/jsm'),
    resolve('node_modules'),
    resolve('workspace/assets'),
    epDir
  );
  const chromePath = findChrome();

  try {
    if (stillsOnly) {
      await renderStills(timeline, server.url, chromePath, dirname(timelinePath), gpuMode);
    } else {
      await renderVideoParallel(timeline, server.url, chromePath, outMp4, workers, gpuMode, resume);
    }
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
