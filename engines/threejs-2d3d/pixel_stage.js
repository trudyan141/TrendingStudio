/**
 * Dedicated Tier-3 2D Sub-Renderer: Pixel Theater (`engines/threejs-2d3d/pixel_stage.js`)
 * Powers Style `B7 · Pixel Theater` at 100% $0 Local:
 *   - Native low-resolution Canvas2D (`320x180` for 16:9 or `180x320` for 9:16)
 *   - Integer nearest-neighbor upscaling (`imageSmoothingEnabled = false`) -> razor-sharp pixel grid
 *   - Animated 16-bit pixel stickman/RPG sprites, Bayer sky dither, RPG HUD & Vietnamese dialogue box
 */

const PALETTE = {
  skyTop: '#1a1c2c',
  skyMid: '#3b2d5e',
  skyBot: '#5d275d',
  groundTop: '#38b764',
  groundMid: '#257179',
  groundDark: '#29366f',
  gold: '#ffcd75',
  orange: '#ef7d57',
  red: '#b13e53',
  white: '#f4f4f4',
  ink: '#10121c',
  boxBg: '#1a1c2c',
  boxBorder: '#f4f4f4',
};

function drawPixelRect(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawPixelCharacter(ctx, cx, groundY, opts = {}) {
  const {
    shirtColor = '#41a6f6',
    t = 0,
    walking = false,
    talking = false,
    facing = 1,
    emotion = 'normal',
    name = '',
  } = opts;
  const step = Math.floor(t * 6) % 2;
  const bob = walking ? (step === 0 ? -1 : 0) : Math.floor(t * 2) % 2 === 0 ? 0 : -1;
  const x = Math.round(cx);
  const y = Math.round(groundY + bob);

  // Ground shadow
  drawPixelRect(ctx, x - 7, groundY - 1, 14, 2, 'rgba(0,0,0,0.45)');

  // Legs
  const legSpread = walking ? (step === 0 ? 3 : 1) : 2;
  drawPixelRect(ctx, x - legSpread - 2, y - 9, 3, 9, PALETTE.ink);
  drawPixelRect(ctx, x + legSpread - 1, y - 9, 3, 9, PALETTE.ink);
  // Boots
  drawPixelRect(ctx, x - legSpread - 2, y - 2, 4, 2, '#566c86');
  drawPixelRect(ctx, x + legSpread - 1, y - 2, 4, 2, '#566c86');

  // Torso (outlined)
  drawPixelRect(ctx, x - 6, y - 21, 12, 13, PALETTE.ink);
  drawPixelRect(ctx, x - 5, y - 20, 10, 11, shirtColor);
  // Highlight pixel stripe
  drawPixelRect(ctx, x - 4, y - 19, 2, 9, 'rgba(255,255,255,0.22)');

  // Arms
  const armWave = talking ? (step === 0 ? -3 : -1) : 0;
  drawPixelRect(ctx, x - 9, y - 19 + armWave, 3, 9, PALETTE.ink);
  drawPixelRect(ctx, x - 8, y - 18 + armWave, 2, 7, shirtColor);
  drawPixelRect(ctx, x + 6, y - 19 - armWave, 3, 9, PALETTE.ink);
  drawPixelRect(ctx, x + 6, y - 18 - armWave, 2, 7, shirtColor);

  // Head (classic crisp pixel head)
  drawPixelRect(ctx, x - 7, y - 34, 14, 13, PALETTE.ink);
  drawPixelRect(ctx, x - 6, y - 33, 12, 11, '#f4f4f4');
  // Hair band
  drawPixelRect(ctx, x - 6, y - 33, 12, 3, '#333c57');

  // Eyes (shifted slightly by facing)
  const ex = facing < 0 ? -1 : 1;
  drawPixelRect(ctx, x - 3 + ex, y - 28, 2, 3, PALETTE.ink);
  drawPixelRect(ctx, x + 2 + ex, y - 28, 2, 3, PALETTE.ink);
  if (emotion === 'shock') {
    drawPixelRect(ctx, x - 1 + ex, y - 24, 3, 2, PALETTE.red);
  } else if (talking && step === 0) {
    drawPixelRect(ctx, x - 2 + ex, y - 24, 4, 2, PALETTE.red);
  } else {
    drawPixelRect(ctx, x - 1 + ex, y - 24, 3, 1, PALETTE.ink);
  }

  // Optional emote bubble
  if (emotion === 'shock' || emotion === 'angry') {
    drawPixelRect(ctx, x + 8, y - 40, 7, 7, PALETTE.white);
    drawPixelRect(ctx, x + 11, y - 39, 2, 3, PALETTE.red);
    drawPixelRect(ctx, x + 11, y - 35, 2, 1, PALETTE.red);
  } else if (name) {
    // tiny indicator pixel dot
    drawPixelRect(ctx, x - 1, y - 37, 2, 1, PALETTE.gold);
  }
}

export function createPixelStageRenderer(width = 1080, height = 1920) {
  const isLandscape = width >= height;
  const lowW = isLandscape ? 320 : 180;
  const lowH = isLandscape ? 180 : 320;

  const lowCanvas = document.createElement('canvas');
  lowCanvas.width = lowW;
  lowCanvas.height = lowH;
  const lctx = lowCanvas.getContext('2d');
  lctx.imageSmoothingEnabled = false;

  function renderToCanvas(targetCtx, timeline, activeScene, t, activeSubtitle) {
    const steppedT = Math.floor(t * 12) / 12;

    // 1. Sky bands + retro pixel dither
    const skyH = Math.round(lowH * 0.68);
    drawPixelRect(lctx, 0, 0, lowW, Math.round(skyH * 0.45), PALETTE.skyTop);
    drawPixelRect(lctx, 0, Math.round(skyH * 0.45), lowW, Math.round(skyH * 0.3), PALETTE.skyMid);
    drawPixelRect(lctx, 0, Math.round(skyH * 0.75), lowW, Math.round(skyH * 0.25), PALETTE.skyBot);

    // Checkerboard dither stripe
    for (let x = 0; x < lowW; x += 2) {
      drawPixelRect(lctx, x, Math.round(skyH * 0.45) - 1, 1, 1, PALETTE.skyMid);
      drawPixelRect(lctx, x + 1, Math.round(skyH * 0.75) - 1, 1, 1, PALETTE.skyBot);
    }

    // Twinkling pixel stars
    for (let i = 0; i < 24; i++) {
      const sx = (i * 37 + 13) % lowW;
      const sy = (i * 23 + 7) % Math.max(20, Math.round(skyH * 0.65));
      const twinkle = (Math.floor(steppedT * 3 + i) % 4) !== 0;
      if (twinkle) drawPixelRect(lctx, sx, sy, 1, 1, i % 3 === 0 ? PALETTE.gold : PALETTE.white);
    }

    // Distant pixel hills / city silhouettes
    for (let x = 0; x < lowW; x += 12) {
      const bh = 12 + ((x * 17) % 24);
      drawPixelRect(lctx, x, skyH - bh, 11, bh, '#29366f');
      // tiny lit windows
      if (bh > 18) {
        drawPixelRect(lctx, x + 3, skyH - bh + 4, 2, 2, PALETTE.gold);
        drawPixelRect(lctx, x + 6, skyH - bh + 9, 2, 2, PALETTE.gold);
      }
    }

    // 2. Ground tiles
    drawPixelRect(lctx, 0, skyH, lowW, 4, PALETTE.groundTop);
    drawPixelRect(lctx, 0, skyH + 4, lowW, lowH - skyH - 4, PALETTE.groundMid);
    for (let gx = 0; gx < lowW; gx += 16) {
      for (let gy = skyH + 6; gy < lowH; gy += 10) {
        drawPixelRect(lctx, gx + ((gy % 20) ? 4 : 0), gy, 6, 2, PALETTE.groundDark);
      }
    }

    // 3. Draw Cast Actors in Pixel Theater
    const actors = activeScene?.actors || [];
    const castMap = timeline?.cast || {};
    const groundY = skyH + 8;
    const count = Math.max(1, actors.length);
    const activeSpeaker = activeScene?.dialogueActor || '';
    const isTalkingNow = Boolean(activeSpeaker);

    if (actors.length > 0) {
      actors.forEach((a, idx) => {
        const cSpec = castMap[a.id] || {};
        const normX = ((idx + 1) / (count + 1));
        const px = Math.round(lowW * normX + (a.x || 0) * 14);
        drawPixelCharacter(lctx, Math.max(18, Math.min(lowW - 18, px)), groundY, {
          shirtColor: cSpec.shirtColor || cSpec.color || '#41a6f6',
          t: steppedT,
          walking: a.armPose === 'walk' || a.toX !== undefined,
          talking: isTalkingNow && activeSpeaker === a.id,
          facing: (a.facing || 0) < 0 ? -1 : 1,
          emotion: a.emotion || activeScene?.emotion || 'normal',
          name: cSpec.name || a.id,
        });
      });
    } else {
      // Default hero sprite if scene has no explicit actors
      drawPixelCharacter(lctx, lowW * 0.5, groundY, {
        shirtColor: '#41a6f6',
        t: steppedT,
        walking: false,
        talking: true,
        facing: 1,
      });
    }

    // 4. Top RPG HUD Bar (Scene / Quest / HP)
    drawPixelRect(lctx, 4, 4, lowW - 8, 12, PALETTE.boxBg);
    drawPixelRect(lctx, 4, 4, lowW - 8, 1, PALETTE.boxBorder);
    drawPixelRect(lctx, 4, 15, lowW - 8, 1, PALETTE.boxBorder);
    drawPixelRect(lctx, 8, 8, 36, 4, PALETTE.red);
    const hpW = Math.max(8, Math.round(36 * (0.65 + 0.35 * Math.sin(steppedT * 0.7))));
    drawPixelRect(lctx, 8, 8, hpW, 4, PALETTE.groundTop);

    // 5. Blit low-res canvas to full-res output using strict nearest-neighbor scaling!
    targetCtx.save();
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.clearRect(0, 0, width, height);
    targetCtx.drawImage(lowCanvas, 0, 0, lowW, lowH, 0, 0, width, height);

    // 6. Crisp Pixel RPG Dialogue Box (drawn at full-res with monospace pixel font for crisp Vietnamese diacritics!)
    const sceneTitle = activeScene?.beat ? `STAGE ${activeScene.id || 1} · ${String(activeScene.beat).toUpperCase()}` : 'PIXEL THEATER';
    targetCtx.font = `bold ${isLandscape ? 24 : 26}px "VT323", "Silkscreen", "Courier New", monospace`;
    targetCtx.fillStyle = PALETTE.gold;
    targetCtx.textAlign = 'right';
    targetCtx.fillText(sceneTitle, width - 40, isLandscape ? 54 : 66);

    const text = (activeSubtitle && activeSubtitle.text) || activeScene?.narration || '';
    if (text) {
      const boxMargin = isLandscape ? 80 : 44;
      const boxH = isLandscape ? 170 : 220;
      const boxY = height - boxH - (isLandscape ? 46 : 160);
      const boxW = width - boxMargin * 2;
      // Double pixel border box
      targetCtx.fillStyle = 'rgba(26, 28, 44, 0.94)';
      targetCtx.fillRect(boxMargin, boxY, boxW, boxH);
      targetCtx.lineWidth = 6;
      targetCtx.strokeStyle = '#f4f4f4';
      targetCtx.strokeRect(boxMargin, boxY, boxW, boxH);
      targetCtx.lineWidth = 3;
      targetCtx.strokeStyle = '#ffcd75';
      targetCtx.strokeRect(boxMargin + 8, boxY + 8, boxW - 16, boxH - 16);

      // Word wrap text cleanly
      const fontSize = isLandscape ? 34 : 36;
      targetCtx.font = `bold ${fontSize}px "Be Vietnam Pro", "Courier New", monospace`;
      targetCtx.fillStyle = '#f4f4f4';
      targetCtx.textAlign = 'left';
      const words = text.trim().split(/\s+/);
      const lines = [];
      let cur = '';
      const maxTextW = boxW - 64;
      for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (targetCtx.measureText(test).width > maxTextW && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);
      lines.slice(0, 3).forEach((ln, idx) => {
        targetCtx.fillText(ln, boxMargin + 32, boxY + 56 + idx * (fontSize + 12));
      });
    }
    targetCtx.restore();
  }

  return { renderToCanvas, lowW, lowH };
}
