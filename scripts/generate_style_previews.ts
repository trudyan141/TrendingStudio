/**
 * Generates all 19 high-craft animated WebP preview loops (S0, A1–A9, B1–B9) into
 * `studio/assets/story-styles/<id>.webp` at 100% $0 using:
 *   1. Gemini Web Free (Nano Banana 2 · 0 AGY tok · $0) to paint a full-bleed 16:9 showcase plate
 *      per style from `STORY_STYLE_DNA[id].previewShowcasePrompt` -> `studio/assets/story-styles/plates/<id>.png`.
 *   2. Local Playwright + Overscan 2.5D Camera Motion + Live Style VFX (CRT scanlines, Amber Noir rain,
 *      Ghibli sakura petals, Sepia film scratches, Campfire embers, Crimson thriller pulse) + FFmpeg libwebp.
 *
 * Usage:
 *   ./scripts/env_node.sh npx tsx scripts/generate_style_previews.ts
 *   ./scripts/env_node.sh npx tsx scripts/generate_style_previews.ts --only A1,A2,B1,B2
 *   ./scripts/env_node.sh npx tsx scripts/generate_style_previews.ts --force
 *   ./scripts/env_node.sh npx tsx scripts/generate_style_previews.ts --animate-only
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { generateImageViaGeminiWeb } from '../core/llm/gemini_web.js';
import { STORY_STYLES } from '../core/threejs/story_styles.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

const OUT_DIR = resolve('studio/assets/story-styles');
const PLATES_DIR = resolve(OUT_DIR, 'plates');
const TMP_ROOT = resolve(OUT_DIR, '.tmp_frames');
const WIDTH = 480;
const HEIGHT = 270;
const FPS = 12;
const DURATION_SEC = 2.5;
const TOTAL_FRAMES = Math.round(FPS * DURATION_SEC); // 30 frames per smooth loop

function findChrome(): string {
  return existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
}

const ANIMATOR_HTML = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><style>body{margin:0;overflow:hidden;background:#000;}</style></head>
<body>
<canvas id="c" width="${WIDTH}" height="${HEIGHT}"></canvas>
<script>
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const W = ${WIDTH}, H = ${HEIGHT};
let currentImg = null;

window.setPlateDataUrl = (dataUrl) => new Promise((res, rej) => {
  const img = new Image();
  img.onload = () => { currentImg = img; res(true); };
  img.onerror = (e) => rej(e);
  img.src = dataUrl;
});

function drawOverscan(img, zoom, panX, panY) {
  const iw = img.naturalWidth, ih = img.naturalHeight;
  const targetRatio = W / H;
  const imgRatio = iw / ih;
  let baseCropW = iw, baseCropH = ih;
  if (imgRatio > targetRatio) baseCropW = ih * targetRatio;
  else baseCropH = iw / targetRatio;

  const cropW = baseCropW / Math.max(1.02, zoom);
  const cropH = baseCropH / Math.max(1.02, zoom);
  const maxOx = Math.max(0, (iw - cropW) * 0.5);
  const maxOy = Math.max(0, (ih - cropH) * 0.5);
  const cx = iw * 0.5 + panX * maxOx;
  const cy = ih * 0.5 + panY * maxOy;
  const sx = Math.max(0, Math.min(iw - cropW, cx - cropW * 0.5));
  const sy = Math.max(0, Math.min(ih - cropH, cy - cropH * 0.5));
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, W, H);
}

window.drawAnimatedFrame = (styleId, p) => {
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  // Seamless looping wave: 0 -> 1 -> 0 so the 2.5s WebP loops with zero jump
  const wave = 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
  const swing = Math.sin(p * Math.PI * 2);
  const t = p * ${DURATION_SEC};

  if (currentImg) {
    let zoom = 1.05 + wave * 0.06;
    let panX = swing * 0.35;
    let panY = Math.cos(p * Math.PI * 2) * 0.12;

    if (styleId === 'B7') {
      zoom = 1.03 + wave * 0.03;
      panX = swing * 0.2;
      ctx.imageSmoothingEnabled = false;
    } else if (styleId === 'B6' || styleId === 'B4') {
      zoom = 1.04 + wave * 0.11;
      panX = swing * 0.25;
    } else if (styleId === 'A7') {
      const qWave = Math.floor(wave * 10) / 10;
      zoom = 1.05 + qWave * 0.05;
      panX = Math.sin(Math.floor(p * 12) / 12 * Math.PI * 2) * 0.22;
    }
    drawOverscan(currentImg, zoom, panX, panY);
  }

  // Style-authentic live VFX overlay
  if (styleId === 'B3') {
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1.2);
    const barY = ((p * (H + 60)) % (H + 60)) - 30;
    const bg = ctx.createLinearGradient(0, barY - 18, 0, barY + 18);
    bg.addColorStop(0, 'rgba(56,189,248,0)');
    bg.addColorStop(0.5, 'rgba(56,189,248,0.12)');
    bg.addColorStop(1, 'rgba(56,189,248,0)');
    ctx.fillStyle = bg; ctx.fillRect(0, barY - 18, W, 36);
    const vig = ctx.createRadialGradient(W/2, H/2, W*0.26, W/2, H/2, W*0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(0,0,0,0.52)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  } else if (styleId === 'A6') {
    ctx.strokeStyle = 'rgba(186,200,224,0.26)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 22; i++) {
      const rx = ((i * 37 + p * 110) % (W + 30)) - 15;
      const ry = ((i * 53 + p * 270) % (H + 30)) - 15;
      ctx.beginPath(); ctx.moveTo(rx, ry); ctx.lineTo(rx - 6, ry + 18); ctx.stroke();
    }
    const g = ctx.createRadialGradient(W*0.72, H*0.2, 6, W*0.72, H*0.28, W*0.44);
    g.addColorStop(0, 'rgba(245,158,11,' + (0.14 + wave * 0.08) + ')');
    g.addColorStop(1, 'rgba(245,158,11,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  } else if (styleId === 'A7') {
    ctx.fillStyle = 'rgba(112,74,34,0.12)'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,248,225,0.20)'; ctx.lineWidth = 1;
    const sx = (Math.floor(p * 18) * 97 + 41) % W;
    ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, H); ctx.stroke();
    const vig = ctx.createRadialGradient(W/2, H/2, W*0.28, W/2, H/2, W*0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)'); vig.addColorStop(1, 'rgba(42,24,10,0.42)');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  } else if (styleId === 'A8') {
    ctx.fillStyle = 'rgba(253,164,175,0.82)';
    for (let i = 0; i < 12; i++) {
      const px = ((i * 47 + p * W) % (W + 20)) - 10;
      const py = ((i * 31 + p * 110 + Math.sin(p * 6.28 + i) * 10) % (H + 20)) - 10;
      ctx.save(); ctx.translate(px, py); ctx.rotate(p * 6.28 + i);
      ctx.beginPath(); ctx.ellipse(0, 0, 4.5, 2.2, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  } else if (styleId === 'B4') {
    const vig = ctx.createRadialGradient(W/2, H/2, W*0.24, W/2, H/2, W*0.74);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(185,28,28,' + (0.16 + wave * 0.22) + ')');
    ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  } else if (styleId === 'A3' || styleId === 'A4' || styleId === 'B8') {
    ctx.fillStyle = styleId === 'A3' ? 'rgba(251,146,60,0.62)' : 'rgba(253,224,71,0.48)';
    for (let i = 0; i < 12; i++) {
      const mx = ((i * 43 + Math.sin(p * 6.28 + i) * 16) % W + W) % W;
      const my = ((i * 29 - p * 85) % H + H) % H;
      ctx.beginPath(); ctx.arc(mx, my, 1.8, 0, Math.PI * 2); ctx.fill();
    }
  } else if (styleId === 'A2') {
    const shimmerX = (p * (W + 160)) - 80;
    const sg = ctx.createLinearGradient(shimmerX - 45, 0, shimmerX + 45, H);
    sg.addColorStop(0, 'rgba(6,182,212,0)');
    sg.addColorStop(0.5, 'rgba(6,182,212,0.08)');
    sg.addColorStop(1, 'rgba(6,182,212,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
  }

  // Crisp subtle style ID badge
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.beginPath(); ctx.roundRect(10, H - 30, 44, 20, 6); ctx.fill();
  ctx.fillStyle = '#38bdf8';
  ctx.font = '700 11px Inter, system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(styleId, 32, H - 16);
  ctx.restore();
};
</script>
</body>
</html>`;

async function encodeWebp(frameDir: string, outPath: string): Promise<void> {
  await new Promise<void>((res, rej) => {
    const proc = spawn(
      ffmpegPath,
      [
        '-y',
        '-framerate',
        String(FPS),
        '-i',
        resolve(frameDir, 'frame_%03d.png'),
        '-vcodec',
        'libwebp',
        '-lossless',
        '0',
        '-compression_level',
        '4',
        '-q:v',
        '78',
        '-loop',
        '0',
        '-an',
        outPath,
      ],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
    let err = '';
    proc.stderr.on('data', (d) => (err += d.toString()));
    proc.on('close', (code) => (code === 0 ? res() : rej(new Error(`ffmpeg exit ${code}: ${err.slice(-300)}`))));
  });
}

async function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const animateOnly = args.includes('--animate-only');
  const onlyIdx = args.indexOf('--only');
  const onlySet =
    onlyIdx >= 0 && args[onlyIdx + 1]
      ? new Set(
          args[onlyIdx + 1]
            .split(',')
            .map((s) => s.trim().toUpperCase())
            .filter(Boolean),
        )
      : null;

  const targets = STORY_STYLES.filter((s) => !onlySet || onlySet.has(s.id));

  mkdirSync(OUT_DIR, { recursive: true });
  mkdirSync(PLATES_DIR, { recursive: true });
  mkdirSync(TMP_ROOT, { recursive: true });

  // Phase 1: Paint missing/forced 16:9 showcase plates via Gemini Web Free ($0 / 0 AGY tok)
  if (!animateOnly) {
    let paintedCount = 0;
    for (let i = 0; i < targets.length; i++) {
      const style = targets[i];
      const platePath = resolve(PLATES_DIR, `${style.id}.png`);
      if (!force && existsSync(platePath) && statSync(platePath).size > 20_000) {
        console.log(`⏭️  [${i + 1}/${targets.length}] Plate ${style.id} already exists (${Math.round(statSync(platePath).size / 1024)}KB)`);
        continue;
      }
      if (paintedCount > 0) {
        console.log('⏳ Cooldown 9s before next Gemini Web image...');
        await new Promise((r) => setTimeout(r, 9_000));
      }
      const prompt = style.dna?.previewShowcasePrompt || style.artDirectionLock;
      console.log(`🎨 [${i + 1}/${targets.length}] Painting ${style.id} (${style.nameEn}) via Gemini Web Free ($0)...`);
      let ok = false;
      for (let attempt = 1; attempt <= 2 && !ok; attempt++) {
        try {
          await generateImageViaGeminiWeb({
            prompt,
            outputPath: platePath,
            followUp: false, // Fresh chat per style so styles never bleed into each other!
            timeoutMs: 150_000,
          });
          ok = true;
          paintedCount++;
          console.log(`✅ Painted ${style.id} -> ${platePath} (${Math.round(statSync(platePath).size / 1024)}KB)`);
        } catch (err) {
          const msg = (err as Error).message || '';
          console.error(`❌ Attempt ${attempt} failed painting ${style.id}:`, msg.slice(0, 200));
          if (attempt < 2) {
            console.log('⏳ Waiting 45s for Gemini Web overload cooldown before retry...');
            await new Promise((r) => setTimeout(r, 45_000));
          }
        }
      }
    }
  }

  // Phase 2: Animate all painted plates into smooth 2.5s 12fps looping WebP previews
  const htmlPath = resolve(TMP_ROOT, 'animator.html');
  writeFileSync(htmlPath, ANIMATOR_HTML, 'utf8');

  const browser = await chromium.launch({
    executablePath: findChrome(),
    headless: true,
    args: ['--no-sandbox', '--disable-gpu-sandbox'],
  });
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
  await page.goto(`file://${htmlPath}`, { waitUntil: 'load' });

  let animated = 0;
  for (const style of targets) {
    const platePath = resolve(PLATES_DIR, `${style.id}.png`);
    if (!existsSync(platePath) || statSync(platePath).size < 10_000) {
      console.warn(`⚠️  Skipping animation for ${style.id}: missing plate ${platePath}`);
      continue;
    }
    const b64 = readFileSync(platePath).toString('base64');
    await page.evaluate((u) => (window as unknown as { setPlateDataUrl: (s: string) => Promise<void> }).setPlateDataUrl(u), `data:image/png;base64,${b64}`);

    const frameDir = resolve(TMP_ROOT, style.id);
    mkdirSync(frameDir, { recursive: true });
    for (let f = 0; f < TOTAL_FRAMES; f++) {
      const p = f / TOTAL_FRAMES;
      await page.evaluate(
        ([id, prog]) => (window as unknown as { drawAnimatedFrame: (a: string, b: number) => void }).drawAnimatedFrame(id as string, prog as number),
        [style.id, p],
      );
      await page.screenshot({ path: resolve(frameDir, `frame_${String(f).padStart(3, '0')}.png`) });
    }
    const outPath = resolve(OUT_DIR, `${style.id}.webp`);
    await encodeWebp(frameDir, outPath);
    animated++;
    console.log(`✨ Animated ${style.id}.webp (${Math.round(statSync(outPath).size / 1024)} KB)`);
  }

  await browser.close();
  rmSync(TMP_ROOT, { recursive: true, force: true });
  console.log(`\n🎉 Done! Animated ${animated}/${targets.length} high-craft style previews in ${OUT_DIR}`);
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
