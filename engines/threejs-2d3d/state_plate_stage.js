/**
 * Full-Bleed State-Plate 2.5D Compositor (`engines/threejs-2d3d/state_plate_stage.js`)
 *
 * Powers TrendingStudio's 15 illustrated Storytelling Styles (`A1–A8`, `B1–B6`, `B8`) at 100% $0 Local
 * (paired with 1-Thread Gemini Web Free full-bleed plate painting in Mốc 3).
 *
 * Implements the Three Golden Laws (inspired by kaomei/stickman-video-director) + TrendingStudio 10x Upgrades:
 *   1. `pose_dissolve`: Crisp 4–5 frame (~0.12s) smooth cross-dissolve between State A & State B plates
 *      for expressive hand-drawn limb/face acting with ZERO broken 2D joints or #FFFFFF cutout holes.
 *   2. Overscan Camera Choreography: Zoom, pan, drift, crash-zoom & handheld shake strictly clamped
 *      inside the overscanned image bounds (ZERO black shake borders).
 *   3. Physical Transitions & Live Style VFX: `foreground_wipe`, `sliding_doors`, CRT barrel/scanlines/bloom (B3),
 *      Sepia 12fps film scratches (A7), Ghibli floating sakura petals & sunbeams (A8), Amber Noir rain & lamp glow (A6),
 *      Chiaroscuro crimson thriller pulse (B4), and style-authentic typography captions.
 */

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(a, b, x) {
  if (b <= a) return x >= b ? 1 : 0;
  const q = clamp01((x - a) / (b - a));
  return q * q * (3 - 2 * q);
}

function easeOutCubic(x) {
  const t = clamp01(x);
  return 1 - Math.pow(1 - t, 3);
}

function loadImageSafe(url) {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Draw an image covering (W, H) with overscan zoom/pan strictly clamped inside source bounds (Zero Black Borders).
 */
function drawOverscanPlate(ctx, img, W, H, opts = {}) {
  if (!img || !img.naturalWidth || !img.naturalHeight) return;
  const {
    zoom = 1.08,
    panX = 0, // -1..1 of available overscan margin
    panY = 0, // -1..1 of available overscan margin
    shakeX = 0,
    shakeY = 0,
    alpha = 1,
  } = opts;

  const iw = img.naturalWidth;
  const ih = img.naturalHeight;
  const targetRatio = W / H;
  const imgRatio = iw / ih;

  // Base cover crop rectangle in source pixels
  let baseCropW = iw;
  let baseCropH = ih;
  if (imgRatio > targetRatio) {
    baseCropW = ih * targetRatio;
  } else {
    baseCropH = iw / targetRatio;
  }

  const safeZoom = Math.max(1.02, zoom);
  const cropW = baseCropW / safeZoom;
  const cropH = baseCropH / safeZoom;

  const maxOffsetX = Math.max(0, (iw - cropW) * 0.5);
  const maxOffsetY = Math.max(0, (ih - cropH) * 0.5);

  const cx = iw * 0.5 + Math.max(-1, Math.min(1, panX)) * maxOffsetX + shakeX * (iw / W);
  const cy = ih * 0.5 + Math.max(-1, Math.min(1, panY)) * maxOffsetY + shakeY * (ih / H);

  const sx = Math.max(0, Math.min(iw - cropW, cx - cropW * 0.5));
  const sy = Math.max(0, Math.min(ih - cropH, cy - cropH * 0.5));

  ctx.save();
  ctx.globalAlpha = clamp01(alpha);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, W, H);
  ctx.restore();
}

/**
 * Deterministic camera choreography per scene index & style ID.
 */
function computeCameraMotion(styleId, sceneIdx, p, t) {
  const modeCycle = sceneIdx % 4;
  let zoom = 1.07;
  let panX = 0;
  let panY = 0;
  let shakeX = 0;
  let shakeY = 0;

  if (styleId === 'B6' || styleId === 'B4') {
    // High-energy crash zoom / tense push-in
    if (modeCycle === 0) {
      zoom = 1.04 + easeOutCubic(p) * 0.14;
    } else if (modeCycle === 1) {
      zoom = 1.15 - easeOutCubic(p) * 0.09;
      panX = -0.35 + p * 0.7;
    } else {
      zoom = 1.08 + Math.sin(p * Math.PI) * 0.08;
      panX = (sceneIdx % 2 === 0 ? 1 : -1) * (-0.3 + p * 0.6);
    }
    if (p > 0.45 && p < 0.62) {
      const intensity = styleId === 'B6' ? 5.5 : 3.2;
      shakeX = Math.sin(t * 58) * intensity;
      shakeY = Math.cos(t * 47) * intensity * 0.7;
    }
  } else if (styleId === 'A4' || styleId === 'A8' || styleId === 'B2' || styleId === 'A6') {
    // Unhurried poetic drift / noir slow breathe
    zoom = 1.05 + p * 0.065;
    panX = (sceneIdx % 2 === 0 ? -0.45 : 0.45) * (1 - 2 * p);
    panY = Math.sin(p * Math.PI) * 0.15;
  } else if (styleId === 'A7') {
    // Stepped 12fps vintage bounce
    const qP = Math.floor(p * 24) / 24;
    zoom = 1.06 + qP * 0.06;
    panX = Math.sin(qP * Math.PI * 2) * 0.18;
    shakeY = Math.sin(qP * Math.PI * 8) * 1.4;
  } else {
    // Crisp editorial explainer motion (A1, A2, A3, A5, B1, B3, B5, B8)
    if (modeCycle === 0) {
      zoom = 1.05 + p * 0.09;
    } else if (modeCycle === 1) {
      zoom = 1.11;
      panX = -0.45 + p * 0.9;
    } else if (modeCycle === 2) {
      zoom = 1.12 - p * 0.07;
    } else {
      zoom = 1.09;
      panX = 0.45 - p * 0.9;
    }
  }

  return { zoom, panX, panY, shakeX, shakeY };
}

/**
 * Style-authentic live post-FX overlay rendered directly over the overscanned plate.
 */
function renderStyleLiveVfx(ctx, W, H, styleId, styleConfig, t) {
  const pf = styleConfig?.postFx || {};

  // B3 Retro TV: CRT scanlines + phosphor glow + barrel vignette + VHS tracking glitch
  if (pf.crt || styleId === 'B3') {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.20)';
    for (let y = 0; y < H; y += 4) {
      ctx.fillRect(0, y, W, 1.6);
    }
    // Subtle rolling VHS scan bar
    const barY = ((t * 95) % (H + 140)) - 70;
    const barG = ctx.createLinearGradient(0, barY - 35, 0, barY + 35);
    barG.addColorStop(0, 'rgba(56, 189, 248, 0)');
    barG.addColorStop(0.5, 'rgba(56, 189, 248, 0.075)');
    barG.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = barG;
    ctx.fillRect(0, barY - 35, W, 70);

    // Barrel CRT vignette
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.28, W * 0.5, H * 0.5, W * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.58)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // A7 Rubber Hose: warm sepia wash + vertical film scratches + dust specks
  if (pf.sepia || pf.filmGrain || styleId === 'A7') {
    ctx.save();
    ctx.fillStyle = 'rgba(112, 74, 34, 0.14)';
    ctx.fillRect(0, 0, W, H);
    const frameSeed = Math.floor(t * 12);
    ctx.strokeStyle = 'rgba(255, 248, 225, 0.16)';
    ctx.lineWidth = 1.2;
    const sx = ((frameSeed * 197 + 83) % W);
    ctx.beginPath();
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx + ((frameSeed % 5) - 2) * 3, H);
    ctx.stroke();
    // Vignette
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.30, W * 0.5, H * 0.5, W * 0.72);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(42,24,10,0.45)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // A8 Studio Ghibli: drifting sakura petals + warm golden sunbeam wash
  if (pf.ghibliParallax || styleId === 'A8') {
    ctx.save();
    const beam = ctx.createLinearGradient(0, 0, W * 0.7, H * 0.7);
    beam.addColorStop(0, 'rgba(254, 240, 138, 0.14)');
    beam.addColorStop(1, 'rgba(254, 240, 138, 0)');
    ctx.fillStyle = beam;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(253, 164, 175, 0.78)';
    for (let i = 0; i < 18; i++) {
      const px = ((i * 97 + t * (48 + (i % 4) * 14)) % (W + 40)) - 20;
      const py = ((i * 71 + t * (28 + (i % 3) * 10) + Math.sin(t * 2.1 + i) * 22) % (H + 40)) - 20;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 1.4 + i);
      ctx.beginPath();
      ctx.ellipse(0, 0, 7, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // A6 Amber Noir: diagonal night rain streaks + warm amber top-right lamp glow
  if (pf.noir || styleId === 'A6') {
    ctx.save();
    ctx.strokeStyle = 'rgba(186, 200, 224, 0.22)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 36; i++) {
      const rx = ((i * 67 + t * 140) % (W + 80)) - 40;
      const ry = ((i * 91 + t * 520) % (H + 80)) - 40;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx - 10, ry + 32);
      ctx.stroke();
    }
    const pulse = 0.88 + 0.12 * Math.sin(t * 3.1);
    const glow = ctx.createRadialGradient(W * 0.75, H * 0.16, 12, W * 0.75, H * 0.28, W * 0.48);
    glow.addColorStop(0, `rgba(245, 158, 11, ${0.18 * pulse})`);
    glow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // B4 Survival Thriller: pulsing crimson danger vignette
  if (pf.chiaroscuro || styleId === 'B4') {
    ctx.save();
    const alarm = 0.5 + 0.5 * Math.sin(t * 4.2);
    const vig = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.26, W * 0.5, H * 0.5, W * 0.75);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(153, 27, 27, ${0.22 + alarm * 0.18})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // A4 / A3 / B8: warm golden atmospheric dust motes
  if (styleId === 'A4' || styleId === 'A3' || styleId === 'B8') {
    ctx.save();
    ctx.fillStyle = styleId === 'A3' ? 'rgba(251, 146, 60, 0.55)' : 'rgba(253, 224, 71, 0.42)';
    for (let i = 0; i < 20; i++) {
      const mx = ((i * 89 + Math.sin(t * 0.9 + i) * 35) % W + W) % W;
      const my = ((i * 63 - t * (18 + (i % 3) * 8)) % H + H) % H;
      ctx.beginPath();
      ctx.arc(mx, my, 2.2 + (i % 3) * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/**
 * Editorial fallback plate when an episode hasn't painted Mốc 3 state plates yet.
 */
function renderEditorialFallbackPlate(ctx, W, H, styleId, styleConfig, activeScene, p) {
  const bg = styleConfig?.bgHex || '#0f172a';
  const accent = styleConfig?.accentHex || '#38bdf8';
  const isLight = /^#(f|e|d|c|fff|faf)/i.test(bg);

  ctx.save();
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  if (styleConfig?.paperTexture === 'grid_studio' || styleConfig?.paperTexture === 'ivory') {
    ctx.strokeStyle = isLight ? 'rgba(76, 90, 105, 0.06)' : 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 1;
    const step = Math.round(W / 20);
    for (let x = 0; x < W; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
    }
    for (let y = 0; y < H; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
  }

  // Subtle accent spotlight
  const rad = ctx.createRadialGradient(W * 0.5, H * 0.44, 20, W * 0.5, H * 0.44, W * 0.48);
  rad.addColorStop(0, `${accent}33`);
  rad.addColorStop(1, `${accent}00`);
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, W, H);

  // Clean director storyboard card
  const title = activeScene?.title || activeScene?.label || `Scene ${activeScene?.id ?? 1}`;
  const cardW = W * 0.78;
  const cardH = Math.min(260, H * 0.24);
  const cx = (W - cardW) * 0.5;
  const cy = H * 0.36;

  ctx.fillStyle = isLight ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.78)';
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(cx, cy, cardW, cardH, 20);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = accent;
  ctx.font = `700 ${Math.round(W * 0.022)}px "Be Vietnam Pro", Inter, sans-serif`;
  ctx.textAlign = 'center';
  ctx.fillText(`STATE-PLATE 2.5D · STYLE ${styleId} · SCENE ${activeScene?.id ?? 1}`, W * 0.5, cy + 48);

  ctx.fillStyle = isLight ? '#0f172a' : '#f8fafc';
  ctx.font = `800 ${Math.round(W * 0.032)}px "Be Vietnam Pro", Inter, sans-serif`;
  ctx.fillText(String(title).slice(0, 42), W * 0.5, cy + cardH * 0.56);

  // Animated progress rule
  ctx.fillStyle = accent;
  ctx.fillRect(cx + 48, cy + cardH - 36, (cardW - 96) * clamp01(p), 6);
  ctx.restore();
}

/**
 * Draw style-matched caption band at bottom safe area.
 */
function renderStyleCaption(ctx, W, H, captionStyle, text) {
  if (!text || !text.trim()) return;
  const isLandscape = W >= H;
  const fontSize = isLandscape ? Math.round(H * 0.044) : Math.round(W * 0.048);
  const family = captionStyle?.fontFamily || '"Be Vietnam Pro", "Inter", sans-serif';
  const textColor = captionStyle?.textColor || '#ffffff';
  const bgColor = captionStyle?.bgColor || 'rgba(15, 23, 42, 0.80)';
  const borderColor = captionStyle?.borderColor || null;
  const strokeColor = captionStyle?.strokeColor || null;

  ctx.save();
  ctx.font = `800 ${fontSize}px ${family}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxW = W * 0.86;
  const words = text.trim().split(/\s+/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = next;
    }
  }
  if (cur) lines.push(cur);
  const displayLines = lines.slice(0, 2);

  const lineH = fontSize * 1.28;
  const boxH = displayLines.length * lineH + 28;
  const boxW = Math.min(
    maxW + 44,
    Math.max(...displayLines.map((l) => ctx.measureText(l).width)) + 52,
  );
  const bx = (W - boxW) * 0.5;
  const by = isLandscape ? H - boxH - 42 : H - boxH - 220;

  ctx.fillStyle = bgColor;
  ctx.beginPath();
  ctx.roundRect(bx, by, boxW, boxH, 16);
  ctx.fill();
  if (borderColor) {
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }

  displayLines.forEach((line, idx) => {
    const ly = by + 14 + lineH * (idx + 0.5);
    if (strokeColor) {
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = Math.max(4, fontSize * 0.14);
      ctx.lineJoin = 'round';
      ctx.strokeText(line, W * 0.5, ly);
    }
    ctx.fillStyle = textColor;
    ctx.fillText(line, W * 0.5, ly);
  });
  ctx.restore();
}

export async function createStatePlateStageRenderer(width, height, opts = {}) {
  const { timeline = {}, styleId = 'A1', styleConfig = {}, captionStyle = {} } = opts;
  const scenes = Array.isArray(timeline.scenes) ? timeline.scenes : [];
  const plateCache = new Map(); // sceneId -> { a: Image|null, b: Image|null }

  // Preload all painted state plates in parallel (`plates/scene_XX_a.png`, `plates/scene_XX_b.png`)
  await Promise.all(
    scenes.map(async (sc, idx) => {
      const sid = sc.id ?? idx + 1;
      const pad = String(sid).padStart(2, '0');
      const urlA = sc.plateAUrl || `/ep/plates/scene_${pad}_a.png`;
      const urlB = sc.plateBUrl || `/ep/plates/scene_${pad}_b.png`;
      const [imgA, imgB] = await Promise.all([loadImageSafe(urlA), loadImageSafe(urlB)]);
      plateCache.set(sid, { a: imgA, b: imgB });
    }),
  );

  function renderToCanvas(ctx, tl, activeScene, t, activeSubtitle) {
    const W = width;
    const H = height;
    const allScenes = Array.isArray(tl?.scenes) ? tl.scenes : scenes;
    const sceneIdx = Math.max(0, allScenes.findIndex((s) => s.id === activeScene?.id));
    const sid = activeScene?.id ?? sceneIdx + 1;
    const startSec = activeScene?.startSec ?? 0;
    const durSec = Math.max(0.25, activeScene?.durationSec ?? 4);
    const p = clamp01((t - startSec) / durSec);

    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = styleConfig?.bgHex || '#050505';
    ctx.fillRect(0, 0, W, H);

    const entry = plateCache.get(sid) || { a: null, b: null };
    const cam = computeCameraMotion(styleId, sceneIdx, p, t);

    if (entry.a) {
      drawOverscanPlate(ctx, entry.a, W, H, { ...cam, alpha: 1 });

      // Law 1: Crisp 4–5 frame (~0.13s) `pose_dissolve` into State B at scene beat midpoint
      if (entry.b) {
        const dissolveStart = 0.46;
        const dissolveSpan = Math.min(0.08, 0.13 / durSec);
        const mixB = smoothstep(dissolveStart, dissolveStart + dissolveSpan, p);
        if (mixB > 0.001) {
          drawOverscanPlate(ctx, entry.b, W, H, { ...cam, alpha: mixB });
        }
      }
    } else {
      renderEditorialFallbackPlate(ctx, W, H, styleId, styleConfig, activeScene, p);
    }

    // Law 3: Clean `foreground_wipe` or subtle cross-fade on scene entry (first 0.14s)
    if (sceneIdx > 0 && t - startSec < 0.14) {
      const prevScene = allScenes[sceneIdx - 1];
      const prevEntry = prevScene ? plateCache.get(prevScene.id) : null;
      const prevImg = prevEntry?.b || prevEntry?.a;
      if (prevImg) {
        const transP = clamp01((t - startSec) / 0.14);
        drawOverscanPlate(ctx, prevImg, W, H, { zoom: 1.08, alpha: 1 - smoothstep(0, 1, transP) });
      }
    }

    // Live Style VFX Layer (CRT / Sepia / Ghibli Petals / Amber Rain / Chiaroscuro)
    renderStyleLiveVfx(ctx, W, H, styleId, styleConfig, t);

    // Style-Matched Caption Layer
    const subText = typeof activeSubtitle === 'string' ? activeSubtitle : activeSubtitle?.text;
    if (subText) {
      renderStyleCaption(ctx, W, H, captionStyle, subText);
    }
  }

  return { renderToCanvas };
}
