import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, extname, join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { getActiveVideoEncoderLabel, getVideoEncodeArgs } from '../../core/media/video_encoder.js';
import { resolveShadiaoDimensions, type ShadiaoConfig } from '../../core/shadiao/types.js';
import type { Timeline } from '../postprocess/tts_pipeline.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;
const ROOT = resolve('.');

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.efk': 'application/octet-stream',
  '.efkefc': 'application/octet-stream',
  '.efkmodel': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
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

function startStaticServer(engineDir: string, threeBuildDir: string, threeAddonsDir: string, episodeDir: string) {
  const vaultDir = resolve(ROOT, 'workspace/assets/shadiao_vault');
  const quarksDir = resolve(ROOT, 'node_modules/three.quarks/dist');
  const quarksCoreDir = resolve(ROOT, 'node_modules/quarks.core/dist');
  const effekseerDir = resolve(engineDir, 'vendor/effekseer');
  return new Promise<{ url: string; close: () => void }>((resolvePromise) => {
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
      } else if (reqPath.startsWith('/vendor/three.quarks/')) {
        filePath = safeResolveUnder(quarksDir, reqPath.slice('/vendor/three.quarks/'.length));
      } else if (reqPath.startsWith('/vendor/quarks.core/')) {
        filePath = safeResolveUnder(quarksCoreDir, reqPath.slice('/vendor/quarks.core/'.length));
      } else if (reqPath.startsWith('/vendor/effekseer/')) {
        filePath = safeResolveUnder(effekseerDir, reqPath.slice('/vendor/effekseer/'.length));
      } else if (reqPath.startsWith('/vault/')) {
        filePath = safeResolveUnder(vaultDir, reqPath.slice('/vault/'.length));
      } else if (reqPath.startsWith('/ep/')) {
        filePath = safeResolveUnder(episodeDir, reqPath.slice('/ep/'.length));
      } else if (reqPath.startsWith('/ws/')) {
        filePath = safeResolveUnder(resolve(ROOT, 'workspace'), reqPath.slice('/ws/'.length));
      } else {
        filePath = safeResolveUnder(engineDir, reqPath === '/' ? 'stage.html' : reqPath.slice(1));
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

function mapPathToServerUrl(relPath: string | undefined): string | undefined {
  if (!relPath || relPath.includes('://')) return undefined;
  const clean = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (clean.startsWith('workspace/')) {
    return `/ws/${clean.slice('workspace/'.length)}`;
  }
  return undefined;
}

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((res, rej) => {
    const child = spawn(ffmpegPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr?.on('data', (c: Buffer) => {
      stderr += c.toString('utf8');
    });
    child.on('error', rej);
    child.on('close', (code) => {
      if (code === 0) res();
      else rej(new Error(`ffmpeg exited ${code}: ${stderr.slice(-500)}`));
    });
  });
}

async function launchWorkerPage(chromePath: string, url: string, timeline: Timeline & { shadiao?: ShadiaoConfig }) {
  const gpuArgs =
    process.platform === 'darwin'
      ? ['--enable-webgl', '--enable-gpu', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=metal', '--no-sandbox']
      : ['--enable-webgl', '--ignore-gpu-blocklist', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'];
  const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: gpuArgs });
  const page = await browser.newPage({ viewport: { width: timeline.width, height: timeline.height } });
  page.on('pageerror', (err) => console.error('[shadiao-stage pageerror]', err.message));
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof (window as unknown as { initShadiaoStage?: unknown }).initShadiaoStage === 'function', {
    timeout: 15_000,
  });
  const initInfo = await page.evaluate(async (tl) => {
    // @ts-expect-error injected by stage.html
    return await window.initShadiaoStage(tl);
  }, timeline);
  return { browser, page, initInfo };
}

async function main() {
  const timelinePath = resolve(getFlag('--timeline') ?? 'workspace/output/shadiao_01/timeline.json');
  const outDir = dirname(timelinePath);
  const stillsOnly = hasFlag('--stills-only');
  const resume = hasFlag('--resume');
  const workers = Math.max(1, Math.min(4, Number(getFlag('--workers') ?? 2) || 2));

  const rawTimeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as Timeline & { shadiao?: ShadiaoConfig };
  const scriptPath = join(outDir, 'script.json');
  if (existsSync(scriptPath)) {
    const scriptObj = JSON.parse(readFileSync(scriptPath, 'utf8')) as {
      shadiao?: ShadiaoConfig;
      scenes?: Array<{ id?: number; shadiaoShot?: unknown; camera?: string }>;
    };
    if (scriptObj.shadiao) {
      rawTimeline.shadiao = scriptObj.shadiao;
    }
    if (Array.isArray(scriptObj.scenes) && Array.isArray(rawTimeline.scenes)) {
      const byId = new Map(scriptObj.scenes.map((s) => [s.id, s]));
      for (let i = 0; i < rawTimeline.scenes.length; i++) {
        const tlScene = rawTimeline.scenes[i] as { id?: number; shadiaoShot?: unknown; camera?: string };
        const fresh = byId.get(tlScene.id) ?? scriptObj.scenes[i];
        if (fresh?.shadiaoShot) {
          tlScene.shadiaoShot = fresh.shadiaoShot;
        }
        if (fresh?.camera) {
          tlScene.camera = fresh.camera;
        }
      }
    }
  }

  const dims = resolveShadiaoDimensions(rawTimeline.shadiao?.aspectRatio ?? '9:16');
  const timeline: Timeline & { shadiao?: ShadiaoConfig } = {
    ...rawTimeline,
    width: dims.width,
    height: dims.height,
    fps: rawTimeline.fps || 30,
  };

  // Attach browser-accessible URLs onto ALL v2 multi-pose character sprites, bangs masks, painted BGs & parallax layers!
  if (timeline.shadiao) {
    for (const ch of Object.values(timeline.shadiao.characters)) {
      const rec = ch as unknown as Record<string, unknown>;
      const url = mapPathToServerUrl(ch.imagePath);
      if (url) rec.imageUrl = url;
      const headUrl = mapPathToServerUrl(ch.headImagePath);
      if (headUrl) rec.headImageUrl = headUrl;
      const bodyUrl = mapPathToServerUrl(ch.bodyImagePath);
      if (bodyUrl) rec.bodyImageUrl = bodyUrl;
      const actionUrl = mapPathToServerUrl(ch.actionImagePath);
      if (actionUrl) rec.actionImageUrl = actionUrl;
      const backUrl = mapPathToServerUrl(ch.backImagePath);
      if (backUrl) rec.backImageUrl = backUrl;
      const bangsUrl = mapPathToServerUrl(ch.bangsMaskPath);
      if (bangsUrl) rec.bangsMaskUrl = bangsUrl;
      const actionBangsUrl = mapPathToServerUrl(ch.actionBangsMaskPath);
      if (actionBangsUrl) rec.actionBangsMaskUrl = actionBangsUrl;
    }
    for (const bg of Object.values(timeline.shadiao.backgrounds)) {
      const rec = bg as unknown as Record<string, unknown>;
      const url = mapPathToServerUrl(bg.imagePath);
      if (url) rec.imageUrl = url;
      const fgUrl = mapPathToServerUrl(bg.foregroundImagePath);
      if (fgUrl) rec.foregroundImageUrl = fgUrl;
      const propUrl = mapPathToServerUrl(bg.midPropImagePath);
      if (propUrl) rec.midPropImageUrl = propUrl;
    }
  }

  // Map dynamic Vault CC0 VFX textures & Kenney Comic Emote bubbles on every scene to browser `/ws/...` URLs!
  for (const sc of timeline.scenes as Array<{ shadiaoShot?: { customVfxTextures?: Array<{ path: string; url?: string }>; emotePropPath?: string; emotePropUrl?: string } }>) {
    const shot = sc.shadiaoShot;
    if (!shot) continue;
    if (Array.isArray(shot.customVfxTextures)) {
      for (const tex of shot.customVfxTextures) {
        const u = mapPathToServerUrl(tex.path);
        if (u) tex.url = u;
      }
    }
    if (shot.emotePropPath) {
      const eu = mapPathToServerUrl(shot.emotePropPath);
      if (eu) shot.emotePropUrl = eu;
    }
  }

  const engineDir = resolve(ROOT, 'engines/shadiao-bear');
  const threeBuildDir = resolve(ROOT, 'node_modules/three/build');
  const threeAddonsDir = resolve(ROOT, 'node_modules/three/examples/jsm');
  const server = await startStaticServer(engineDir, threeBuildDir, threeAddonsDir, outDir);
  const chromePath = findChrome();

  try {
    if (stillsOnly) {
      const stillsDir = join(outDir, '.stills_tmp');
      rmSync(stillsDir, { recursive: true, force: true });
      mkdirSync(stillsDir, { recursive: true });

      const { browser, page, initInfo } = await launchWorkerPage(chromePath, server.url, timeline);
      console.log('🎬 [shadiao-bear v2] Stage Diagnostics:', JSON.stringify((initInfo as { diagnostics?: unknown })?.diagnostics ?? {}));
      const sampleCount = Math.min(16, Math.max(4, timeline.scenes.length * 2));
      const qaFrames: Array<Record<string, unknown>> = [];
      const staticWarnings: string[] = [];
      const seenCharHashes = new Map<string, string>();
      for (const [cid, spec] of Object.entries(timeline.shadiao?.characters ?? {})) {
        const imgPath = (spec as { imagePath?: string }).imagePath;
        if (imgPath && !imgPath.includes('://') && existsSync(resolve(ROOT, imgPath))) {
          const digest = createHash('sha256').update(readFileSync(resolve(ROOT, imgPath))).digest('hex').slice(0, 16);
          const prev = seenCharHashes.get(digest);
          if (prev) staticWarnings.push(`duplicate_character_asset:${cid}_equals_${prev}`);
          else seenCharHashes.set(digest, cid);
        }
      }
      if (timeline.shadiao?.genre === 'zombie') {
        for (const sc of timeline.scenes) {
          if (sc.shadiaoShot?.crowd === 'gossip') {
            staticWarnings.push(`zombie_gossip_crowd:scene_${sc.id}`);
          }
        }
      }
      let warningCount = staticWarnings.length;

      try {
        for (let i = 0; i < sampleCount; i++) {
          const t = (timeline.totalDurationSec * (i + 0.5)) / sampleCount;
          const metrics = (await page.evaluate((timeSec) => {
            // @ts-expect-error injected by stage.html
            const res = window.renderAtTime(timeSec) || {};
            // 0-token white blowout check on downsampled WebGL + HUD canvases
            let blowoutRatio = 0;
            try {
              const glC = document.getElementById('gl-canvas') as HTMLCanvasElement | null;
              const hudC = document.getElementById('hud-canvas') as HTMLCanvasElement | null;
              if (glC && hudC) {
                const probe = document.createElement('canvas');
                probe.width = 64;
                probe.height = 36;
                const pctx = probe.getContext('2d');
                if (pctx) {
                  pctx.drawImage(glC, 0, 0, 64, 36);
                  pctx.drawImage(hudC, 0, 0, 64, 36);
                  const d = pctx.getImageData(0, 0, 64, 36).data;
                  let blown = 0;
                  const pxCount = 64 * 36;
                  for (let k = 0; k < d.length; k += 4) {
                    if (d[k] >= 250 && d[k + 1] >= 250 && d[k + 2] >= 250) blown++;
                  }
                  blowoutRatio = Number((blown / pxCount).toFixed(3));
                }
              }
            } catch {
              blowoutRatio = 0;
            }
            return { ...res, blowoutRatio };
          }, t)) as {
            sceneId: number;
            bgId: string;
            camera: string;
            hudOverlapHead?: boolean;
            blowoutRatio?: number;
            actors: Array<{ id: string; y: number; ndcX: number; headNdcY?: number; faceBoxY?: number | null; actionFaceBoxY?: number | null }>;
          };

          const sc = timeline.scenes.find((x) => Number(x.id) === Number(metrics.sceneId));
          const isSoloClose = metrics.camera === 'closeup_speaker' || metrics.camera === 'crash_zoom' || metrics.camera === 'crash_zoom_punch';
          const isCombat = Boolean(sc?.shadiaoShot?.isCombat);
          const isOutro = Boolean(sc?.shadiaoShot?.isOutroCta);
          const visibleActors = metrics.actors || [];
          const frameWarnings: string[] = [];
          for (let ai = 0; ai < visibleActors.length; ai++) {
            const a = visibleActors[ai];
            const absX = Math.abs(a.ndcX);
            if (a.y < -0.02) frameWarnings.push(`actor_below_floor:${a.id}`);
            if (typeof a.headNdcY === 'number' && a.headNdcY > 0.93) {
              frameWarnings.push(`head_top_clipped:${a.id}:${a.headNdcY}`);
            }
            if (typeof a.faceBoxY === 'number' && a.faceBoxY > 0.33) frameWarnings.push(`facebox_too_low:${a.id}:${a.faceBoxY}`);
            if (typeof a.actionFaceBoxY === 'number' && a.actionFaceBoxY > 0.33) frameWarnings.push(`action_facebox_too_low:${a.id}:${a.actionFaceBoxY}`);
            if (isOutro && absX > 0.92) {
              frameWarnings.push(`outro_clipped:${a.id}:${a.ndcX}`);
            } else if (!isCombat && !isSoloClose && visibleActors.length >= 2 && absX > 0.96) {
              frameWarnings.push(`actor_offscreen_in_duo:${a.id}:${a.ndcX}`);
            } else if (isSoloClose && ai > 0) {
              if (absX > 0.85 && absX < 1.15) frameWarnings.push(`actor_edge_clipped:${a.id}`);
            } else if (absX > 0.88) {
              frameWarnings.push(`actor_off_center:${a.id}:${a.ndcX}`);
            }
          }
          if (metrics.hudOverlapHead) frameWarnings.push('hud_overlaps_head');
          if (typeof metrics.blowoutRatio === 'number' && metrics.blowoutRatio > 0.38) {
            frameWarnings.push(`white_blowout:${metrics.blowoutRatio}`);
          }
          warningCount += frameWarnings.length;
          qaFrames.push({ index: i + 1, t: Number(t.toFixed(2)), ...metrics, warnings: frameWarnings });
          await page.screenshot({ path: join(stillsDir, `still_${String(i + 1).padStart(2, '0')}.png`), type: 'png' });
        }
      } finally {
        await browser.close();
      }

      const cols = sampleCount <= 4 ? 2 : 4;
      const rows = Math.ceil(sampleCount / cols);
      const tileW = timeline.width > timeline.height ? 480 : 270;
      const stillsQaPath = join(outDir, 'stills_qa.jpg');
      await runFfmpeg([
        '-y',
        '-i',
        join(stillsDir, 'still_%02d.png'),
        '-vf',
        `scale=${tileW}:-1,tile=${cols}x${rows}`,
        '-q:v',
        '3',
        stillsQaPath,
      ]);
      rmSync(stillsDir, { recursive: true, force: true });

      const qaReport = {
        engine: 'shadiao-bear',
        aspectRatio: timeline.shadiao?.aspectRatio ?? '9:16',
        resolution: `${timeline.width}x${timeline.height}`,
        sampleCount,
        warnings: warningCount,
        staticWarnings,
        verdict: warningCount === 0 ? 'PASS_0_TOKEN' : 'WARN_CHECK_VISION',
        frames: qaFrames,
      };
      writeFileSync(join(outDir, 'qa_metrics.json'), JSON.stringify(qaReport, null, 2), 'utf8');
      console.log(JSON.stringify({ ok: true, stillsQaPath, qaVerdict: qaReport.verdict, warnings: warningCount }));
      return;
    }

    // Full MP4 frame-by-frame render with --workers & --resume checkpoint
    const fps = timeline.fps;
    const totalFrames = Math.max(1, Math.ceil(timeline.totalDurationSec * fps));
    const framesDir = join(outDir, '.frames_shadiao');
    const hash = createHash('sha256').update(JSON.stringify(timeline)).digest('hex').slice(0, 12);
    const ckptFile = join(framesDir, '.checkpoint.json');

    if (!resume) {
      rmSync(framesDir, { recursive: true, force: true });
    } else if (existsSync(ckptFile)) {
      try {
        const ck = JSON.parse(readFileSync(ckptFile, 'utf8')) as { hash?: string };
        if (ck.hash !== hash) rmSync(framesDir, { recursive: true, force: true });
      } catch {
        rmSync(framesDir, { recursive: true, force: true });
      }
    }
    mkdirSync(framesDir, { recursive: true });
    writeFileSync(ckptFile, JSON.stringify({ hash, totalFrames, fps, width: timeline.width, height: timeline.height }));

    const pending: number[] = [];
    for (let f = 0; f < totalFrames; f++) {
      const fPath = join(framesDir, `frame_${String(f).padStart(6, '0')}.jpg`);
      if (resume && existsSync(fPath) && statSync(fPath).size > 1000) continue;
      pending.push(f);
    }

    console.log(
      `[shadiao-bear] Rendering ${pending.length}/${totalFrames} frames (${timeline.width}x${timeline.height} @ ${fps}fps, workers=${workers}, encoder=${getActiveVideoEncoderLabel()})`,
    );

    let completed = totalFrames - pending.length;
    const workerCount = Math.min(workers, Math.max(1, pending.length));
    const chunkSize = Math.ceil(pending.length / workerCount);

    // Contiguous frame chunking per worker prevents 30fps interleaved flicker in stateful particle/Effekseer systems!
    await Promise.all(
      Array.from({ length: workerCount }, async (_, workerIdx) => {
        const myFrames = pending.slice(workerIdx * chunkSize, (workerIdx + 1) * chunkSize);
        if (myFrames.length === 0) return;
        const { browser, page, initInfo } = await launchWorkerPage(chromePath, server.url, timeline);
        if (workerIdx === 0) {
          console.log('🎬 [shadiao-bear v2.3] Stage Diagnostics:', JSON.stringify((initInfo as { diagnostics?: unknown })?.diagnostics ?? {}));
        }
        try {
          for (const frameNum of myFrames) {
            const t = Math.min(timeline.totalDurationSec - 0.001, frameNum / fps);
            await page.evaluate((timeSec) => {
              // @ts-expect-error injected by stage.html
              window.renderAtTime(timeSec);
            }, t);
            await page.screenshot({
              path: join(framesDir, `frame_${String(frameNum).padStart(6, '0')}.jpg`),
              type: 'jpeg',
              quality: 92,
            });
            completed++;
            if (completed % 60 === 0 || completed === totalFrames) {
              const pct = Math.round((completed / totalFrames) * 100);
              console.log(`[shadiao-bear] Frame ${completed}/${totalFrames} (${pct}%)`);
            }
          }
        } finally {
          await browser.close();
        }
      }),
    );

    const videoRawPath = join(outDir, 'video_raw.mp4');
    await runFfmpeg([
      '-y',
      '-framerate',
      String(fps),
      '-i',
      join(framesDir, 'frame_%06d.jpg'),
      ...getVideoEncodeArgs({ preset: 'fast', crf: 18 }),
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      videoRawPath,
    ]);
    rmSync(framesDir, { recursive: true, force: true });
    console.log(JSON.stringify({ ok: true, videoRawPath, totalFrames, fps, resolution: `${timeline.width}x${timeline.height}` }));
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
