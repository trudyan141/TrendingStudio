/**
 * Shadiao Studio v2.2 — HD Inked Bear / Panda Meme Face Pack (36 Genuinely Distinct Presets, 100% YPP-Safe Original Ink Art)
 * + Live AI-Character 4-Viseme Lip-Sync & Blink Overlays!
 *
 * Designed specifically to blend seamlessly onto AI-generated 2D Manhua/Chibi faces UNDERNEATH
 * the extracted `bangsMask` hair layer (matching Ref 1 良郭秀才@沙雕 & Ref 2 @凡十三!).
 *
 * Supports BOTH:
 *  - Explicit `facePreset` ID (any of the 36 unique IDs in `BEAR_FACE_IDS`, e.g. `bear_shock_spit_blood`,
 *    `bear_shock_soul_out`, `bear_smug_glasses`, `bear_cool_money`, `bear_angry_fire`, etc.)
 *  - Automatic `(emotion, variant)` selection across 9 base emotions × 4 genuinely distinct expressions = 36 faces!
 */

export const BEAR_FACE_GROUPS = {
  deadpan: ['bear_deadpan_classic', 'bear_deadpan_sideeye', 'bear_deadpan_stone', 'bear_deadpan_unimpressed'],
  smug: ['bear_smug_troll', 'bear_smug_glasses', 'bear_smug_villain', 'bear_smug_tongue'],
  laugh: ['bear_laugh_yaoming', 'bear_laugh_maniac', 'bear_laugh_snicker', 'bear_laugh_tears'],
  shock: ['bear_shock_jawdrop', 'bear_shock_soul_out', 'bear_shock_spit_blood', 'bear_shock_spiral'],
  angry: ['bear_angry_vein', 'bear_angry_fire', 'bear_angry_dark_aura', 'bear_angry_nose_steam'],
  fear: ['bear_fear_pale', 'bear_fear_scream', 'bear_fear_cringe', 'bear_fear_dizzy_ko'],
  cry: ['bear_cry_waterfall', 'bear_cry_pout', 'bear_cry_ugly', 'bear_cry_blood_tears'],
  sweat: ['bear_sweat_cringe', 'bear_sweat_awkward', 'bear_sweat_blush', 'bear_sweat_sleepy'],
  cool: ['bear_cool_shades', 'bear_cool_starry', 'bear_cool_money', 'bear_cool_heart'],
};

export const BEAR_FACE_IDS = Object.values(BEAR_FACE_GROUPS).flat();

export function resolveBearFacePresetId(emotion = 'deadpan', variant = 0, facePreset = '', opts = {}) {
  if (facePreset && BEAR_FACE_IDS.includes(facePreset)) return facePreset;
  let list = BEAR_FACE_GROUPS[emotion] || BEAR_FACE_GROUPS.deadpan;
  const genre = opts.genre || 'xianxia';
  const action = opts.action || 'idle';
  if (genre === 'xianxia' || genre === 'xuanhuan') {
    const filtered = list.filter((id) => id !== 'bear_smug_glasses' && id !== 'bear_cool_shades' && id !== 'bear_cool_money');
    if (filtered.length > 0) list = filtered;
  }
  if (action !== 'hit') {
    const filtered = list.filter((id) => id !== 'bear_fear_dizzy_ko' && id !== 'bear_shock_spit_blood');
    if (filtered.length > 0) list = filtered;
  }
  if (action === 'back_talk' || action === 'cast' || action === 'slash' || action === 'breakthrough') {
    const filtered = list.filter((id) => id !== 'bear_smug_tongue');
    if (filtered.length > 0) list = filtered;
  }
  if (action === 'idle' || action === 'drink_tea' || action === 'sweat_freeze' || action === 'point_mock') {
    const filtered = list.filter((id) => id !== 'bear_angry_fire' && id !== 'bear_angry_dark_aura' && id !== 'bear_smug_villain');
    if (filtered.length > 0) list = filtered;
  }
  const idx = Math.abs(Math.floor(variant || 0)) % list.length;
  return list[idx];
}

export function shouldUseBearFace(globalFaceStyle, charFaceStyle, role, bearFlip, emotion, opts = {}) {
  if (opts?.isMonster || role === 'monster') return false;
  const mode = charFaceStyle || globalFaceStyle || 'full_chibi';
  if (mode === 'full_bear') return true;
  if (mode === 'full_chibi' || mode === 'stickman') return false;
  if (bearFlip) return true;
  // In hybrid_flip, preserve crisp AI anime eyes on serious/cool/deadpan/angry dialogue;
  // flip to Bear Meme Face only on explicit comedy punchline emotions!
  const comedyEmotions = emotion === 'sweat' || emotion === 'shock' || emotion === 'laugh' || emotion === 'cry' || emotion === 'fear';
  if (comedyEmotions) return true;
  if (role === 'extra' && emotion === 'smug') return true;
  return false;
}

function drawBrushStroke(ctx, pts, wStart, wMid, wEnd, color = '#0f172a') {
  if (pts.length < 2) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const segs = pts.length - 1;
  for (let i = 0; i < segs; i++) {
    const frac = segs === 1 ? 0.5 : i / (segs - 1);
    const w = frac < 0.5 ? wStart + (wMid - wStart) * (frac * 2) : wMid + (wEnd - wMid) * ((frac - 0.5) * 2);
    ctx.lineWidth = Math.max(1.2, w);
    ctx.beginPath();
    ctx.moveTo(pts[i][0], pts[i][1]);
    ctx.lineTo(pts[i + 1][0], pts[i + 1][1]);
    ctx.stroke();
  }
  ctx.restore();
}

function drawHatchShadow(ctx, cx, cy, rx, ry, alpha = 0.16) {
  ctx.save();
  const g = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, Math.max(rx, ry));
  g.addColorStop(0, `rgba(15, 23, 42, ${alpha})`);
  g.addColorStop(0.7, `rgba(15, 23, 42, ${alpha * 0.45})`);
  g.addColorStop(1, 'rgba(15, 23, 42, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = `rgba(15, 23, 42, ${alpha * 0.9})`;
  ctx.lineWidth = 1.25;
  for (let i = -3; i <= 3; i++) {
    const x = cx + (i / 3.5) * rx * 0.72;
    ctx.beginPath();
    ctx.moveTo(x - 2, cy - ry * 0.45);
    ctx.lineTo(x + 2, cy + ry * 0.45);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSweatDrop(ctx, x, y, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  const g = ctx.createLinearGradient(0, -14, 0, 12);
  g.addColorStop(0, '#e0f2fe');
  g.addColorStop(1, '#0284c7');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#0369a1';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.quadraticCurveTo(10, 4, 0, 12);
  ctx.quadraticCurveTo(-10, 4, 0, -14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-2.5, 2, 1.8, 3.2, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFourPointStar(ctx, cx, cy, rOuter, rInner, fill, stroke) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const r = i % 2 === 0 ? rOuter : rInner;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawHeart(ctx, cx, cy, size, fill = '#ef4444') {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.55);
  ctx.bezierCurveTo(-size * 1.15, -size * 0.25, -size * 0.65, -size * 1.15, 0, -size * 0.35);
  ctx.bezierCurveTo(size * 0.65, -size * 1.15, size * 1.15, -size * 0.25, 0, size * 0.55);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.65)';
  ctx.beginPath();
  ctx.ellipse(-size * 0.32, -size * 0.26, size * 0.16, size * 0.1, -0.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSpiral(ctx, cx, cy, maxR) {
  ctx.save();
  ctx.strokeStyle = '#0a0f1d';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  const turns = 2.6;
  const steps = 42;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * turns * Math.PI * 2;
    const r = t * maxR;
    const x = cx + Math.cos(ang) * r;
    const y = cy + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFlameEye(ctx, cx, cy, scale = 1) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  const g = ctx.createRadialGradient(0, 2, 2, 0, -4, 16);
  g.addColorStop(0, '#fef08a');
  g.addColorStop(0.55, '#f97316');
  g.addColorStop(1, '#dc2626');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#7f1d1d';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -17);
  ctx.quadraticCurveTo(13, -7, 11, 5);
  ctx.quadraticCurveTo(7, 13, 0, 11);
  ctx.quadraticCurveTo(-7, 13, -11, 5);
  ctx.quadraticCurveTo(-13, -7, 0, -17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.ellipse(0, 2, 4.2, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawComicNose(ctx) {
  ctx.save();
  ctx.strokeStyle = '#0a0f1d';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(1, -2);
  ctx.quadraticCurveTo(-4, 7, -5, 11);
  ctx.quadraticCurveTo(-1, 14.5, 4.5, 12.5);
  ctx.stroke();
  ctx.fillStyle = '#0a0f1d';
  ctx.beginPath();
  ctx.ellipse(-2.2, 12.5, 1.8, 1.1, -0.2, 0, Math.PI * 2);
  ctx.ellipse(2.5, 12.5, 1.6, 1.0, 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTalkingVisemeMouth(ctx, mouthState, emotion) {
  ctx.save();
  // Calm restrained mouth for deadpan/cool emotions (never open a huge laughing grin with tongue!)
  if (emotion === 'deadpan' || emotion === 'cool') {
    const openH = mouthState === 1 ? 3.2 : mouthState === 2 ? 5.6 : 8.2;
    const openW = mouthState === 1 ? 10.5 : mouthState === 2 ? 12.8 : 14.5;
    ctx.strokeStyle = '#0a0f1d';
    ctx.lineWidth = 3.0;
    ctx.fillStyle = '#3b0d14';
    ctx.beginPath();
    ctx.ellipse(0, 28, openW, openH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Sly asymmetrical toothy smirk/talking grin for smug (NEVER looks like panicked screaming!)
  if (emotion === 'smug') {
    const openH = mouthState === 1 ? 4.5 : mouthState === 2 ? 7.5 : 10.5;
    ctx.strokeStyle = '#0a0f1d';
    ctx.lineWidth = 3.0;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-20, 26);
    ctx.quadraticCurveTo(2, 29 + openH * 1.15, 24, 19);
    ctx.quadraticCurveTo(2, 26, -20, 26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, 26); ctx.lineTo(-6, 26 + openH * 0.55);
    ctx.moveTo(6, 25); ctx.lineTo(6, 25 + openH * 0.55);
    ctx.moveTo(15, 22); ctx.lineTo(15, 22 + openH * 0.45);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const openH = mouthState === 1 ? 8.5 : mouthState === 2 ? 15.5 : 22.0;
  const baseW = emotion === 'angry' || emotion === 'shock' || emotion === 'laugh' ? 24 : 18.5;
  const openW = mouthState === 1 ? baseW * 0.78 : mouthState === 2 ? baseW : baseW * 1.18;
  ctx.strokeStyle = '#0a0f1d';
  ctx.lineWidth = 3.4;
  ctx.fillStyle = '#5c0c14';
  ctx.beginPath();
  ctx.ellipse(0, 29, openW, openH, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#f87171';
  ctx.beginPath();
  ctx.ellipse(0, 29 + openH * 0.44, openW * 0.6, openH * 0.46, 0, Math.PI, 0, true);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-openW * 0.74, 29 - openH + 1.5, openW * 1.48, Math.min(7.5, openH * 0.48));
  ctx.strokeRect(-openW * 0.74, 29 - openH + 1.5, openW * 1.48, Math.min(7.5, openH * 0.48));
  ctx.restore();
}

/**
 * Draws any of the 36 genuinely distinct Chinese Bear / Panda Meme Faces (熊猫头 / 暴走表情)
 * centered at (0, 0) in a canonical [-64..+64] coordinate box.
 */
export function drawBearMemeFace(ctx, { emotion = 'deadpan', mouthState = 0, blink = false, variant = 0, facePreset = '', genre = 'xianxia', action = 'idle' }) {
  const preset = resolveBearFacePresetId(emotion, variant, facePreset, { genre, action });
  const talking = Boolean(mouthState && mouthState > 0);
  ctx.save();

  // ---- A) FULL-FACE MOOD BACKDROPS (Stone / Dark Aura / Gloom / Blush) ----
  if (preset === 'bear_deadpan_stone') {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.56)';
    ctx.beginPath();
    ctx.ellipse(0, 6, 56, 52, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'bear_angry_dark_aura' || preset === 'bear_smug_villain') {
    const gDark = ctx.createLinearGradient(0, -48, 0, 12);
    gDark.addColorStop(0, 'rgba(9, 13, 24, 0.88)');
    gDark.addColorStop(0.62, 'rgba(15, 23, 42, 0.65)');
    gDark.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = gDark;
    ctx.beginPath();
    ctx.ellipse(0, -14, 56, 36, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'bear_fear_pale') {
    const gPale = ctx.createLinearGradient(0, -46, 0, 8);
    gPale.addColorStop(0, 'rgba(59, 130, 246, 0.48)');
    gPale.addColorStop(1, 'rgba(59, 130, 246, 0)');
    ctx.fillStyle = gPale;
    ctx.beginPath();
    ctx.ellipse(0, -16, 52, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 58, 138, 0.65)';
    ctx.lineWidth = 1.8;
    for (let x = -34; x <= 34; x += 8) {
      ctx.beginPath();
      ctx.moveTo(x, -42);
      ctx.lineTo(x, -18 + (Math.abs(x) % 5));
      ctx.stroke();
    }
  } else if (preset === 'bear_sweat_blush' || preset === 'bear_cool_heart' || preset === 'bear_laugh_snicker') {
    for (const bx of [-34, 34]) {
      ctx.fillStyle = 'rgba(244, 63, 94, 0.34)';
      ctx.beginPath();
      ctx.ellipse(bx, 16, 15, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      if (preset === 'bear_sweat_blush') {
        ctx.strokeStyle = 'rgba(225, 29, 72, 0.72)';
        ctx.lineWidth = 1.8;
        for (let k = -8; k <= 8; k += 4) {
          ctx.beginPath();
          ctx.moveTo(bx + k - 2, 12);
          ctx.lineTo(bx + k + 2, 20);
          ctx.stroke();
        }
      }
    }
  }

  // ---- B) MONOCHROME COMIC SKETCH SHADING ----
  drawHatchShadow(ctx, -23, 6, 15, 9, 0.13);
  drawHatchShadow(ctx, 23, 6, 15, 9, 0.13);
  drawHatchShadow(ctx, -31, 20, 11, 7, 0.1);
  drawHatchShadow(ctx, 31, 20, 11, 7, 0.1);

  ctx.strokeStyle = '#0a0f1d';
  ctx.fillStyle = '#0a0f1d';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // ---- C) EYEBROWS (Customized per preset family!) ----
  if (preset.startsWith('bear_angry_')) {
    drawBrushStroke(ctx, [[-44, -27], [-24, -18], [-8, -9]], 6.6, 5.4, 3.0);
    drawBrushStroke(ctx, [[44, -27], [24, -18], [8, -9]], 6.6, 5.4, 3.0);
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-6, -15); ctx.lineTo(-4, -24);
    ctx.moveTo(6, -15); ctx.lineTo(4, -24);
    ctx.stroke();
  } else if (preset === 'bear_smug_troll' || preset === 'bear_smug_tongue') {
    drawBrushStroke(ctx, [[-42, -23], [-24, -34], [-9, -18]], 5.5, 6.4, 3.2);
    drawBrushStroke(ctx, [[42, -18], [24, -22], [10, -14]], 4.8, 5.4, 3.0);
  } else if (preset === 'bear_smug_villain') {
    drawBrushStroke(ctx, [[-42, -22], [-22, -26], [-8, -14]], 5.5, 6.0, 3.0, '#e2e8f0');
    drawBrushStroke(ctx, [[42, -22], [22, -26], [8, -14]], 5.5, 6.0, 3.0, '#e2e8f0');
  } else if (preset === 'bear_smug_glasses') {
    drawBrushStroke(ctx, [[-42, -23], [-24, -29], [-10, -22]], 5.0, 5.8, 3.0);
    drawBrushStroke(ctx, [[42, -23], [24, -29], [10, -22]], 5.0, 5.8, 3.0);
  } else if (preset.startsWith('bear_shock_') || preset.startsWith('bear_fear_')) {
    drawBrushStroke(ctx, [[-40, -27], [-23, -38], [-9, -26]], 4.5, 5.2, 3.0);
    drawBrushStroke(ctx, [[9, -26], [23, -38], [40, -27]], 3.0, 5.2, 4.5);
  } else if (preset.startsWith('bear_cry_') || preset.startsWith('bear_sweat_')) {
    drawBrushStroke(ctx, [[-42, -13], [-24, -20], [-10, -26]], 4.5, 5.4, 3.2);
    drawBrushStroke(ctx, [[42, -13], [24, -20], [10, -26]], 4.5, 5.4, 3.2);
  } else if (preset.startsWith('bear_laugh_') || preset === 'bear_cool_starry' || preset === 'bear_cool_money') {
    drawBrushStroke(ctx, [[-40, -24], [-22, -34], [-8, -22]], 5.2, 6.0, 3.4);
    drawBrushStroke(ctx, [[40, -24], [22, -34], [8, -22]], 5.2, 6.0, 3.4);
  } else if (preset === 'bear_deadpan_sideeye') {
    drawBrushStroke(ctx, [[-42, -22], [-22, -25], [-9, -20]], 5.4, 6.0, 3.2);
    drawBrushStroke(ctx, [[42, -19], [22, -21], [9, -18]], 5.4, 5.8, 3.2);
  } else {
    drawBrushStroke(ctx, [[-40, -21], [-23, -20], [-9, -18]], 5.8, 6.0, 3.4);
    drawBrushStroke(ctx, [[40, -21], [23, -20], [9, -18]], 5.8, 6.0, 3.4);
  }

  // ---- D) EYES (36 Distinct Visual Designs!) ----
  const noBlinkPresets = new Set([
    'bear_shock_jawdrop', 'bear_shock_soul_out', 'bear_shock_spit_blood', 'bear_shock_spiral',
    'bear_fear_scream', 'bear_fear_dizzy_ko', 'bear_angry_fire', 'bear_cool_shades', 'bear_smug_glasses',
    'bear_sweat_sleepy', 'bear_cry_waterfall', 'bear_cry_ugly',
  ]);
  if (blink && !noBlinkPresets.has(preset)) {
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-34, -3); ctx.quadraticCurveTo(-22, 1, -10, -3);
    ctx.moveTo(10, -3); ctx.quadraticCurveTo(22, 1, 34, -3);
    ctx.stroke();
  } else if (preset === 'bear_smug_glasses') {
    // Opaque white scheming anime glasses with sharp diagonal glint!
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.roundRect(-44, -13, 37, 21, 5);
    ctx.roundRect(7, -13, 37, 21, 5);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-7, -4); ctx.lineTo(7, -4);
    ctx.stroke();
    // Bright cyan-white glint bars
    ctx.fillStyle = '#bae6fd';
    ctx.beginPath();
    ctx.moveTo(-38, -11); ctx.lineTo(-28, -11); ctx.lineTo(-36, 6); ctx.lineTo(-42, 6); ctx.closePath();
    ctx.moveTo(14, -11); ctx.lineTo(24, -11); ctx.lineTo(16, 6); ctx.lineTo(10, 6); ctx.closePath();
    ctx.fill();
    drawFourPointStar(ctx, 35, -8, 10, 3, '#ffffff', '#0284c7');
  } else if (preset === 'bear_cool_shades') {
    ctx.fillStyle = '#0a0f1d';
    ctx.beginPath();
    ctx.roundRect(-44, -13, 38, 20, 4);
    ctx.roundRect(6, -13, 38, 20, 4);
    ctx.fill();
    ctx.fillRect(-6, -8, 12, 5);
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-36, -10); ctx.lineTo(-22, 4);
    ctx.moveTo(-26, -10); ctx.lineTo(-16, 0);
    ctx.moveTo(14, -10); ctx.lineTo(28, 4);
    ctx.stroke();
  } else if (preset === 'bear_cool_starry') {
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(sx, -1, 14, 0, Math.PI * 2);
      ctx.fill();
      drawFourPointStar(ctx, sx, -1, 13.5, 4.5, '#fde047', '#ca8a04');
      drawFourPointStar(ctx, sx + 8, -10, 5.5, 1.8, '#ffffff', '#eab308');
    }
  } else if (preset === 'bear_cool_money') {
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(sx, -1, 14.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#15803d';
      ctx.font = '900 22px "Arial Black", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('$', sx, 0);
    }
  } else if (preset === 'bear_cool_heart') {
    drawHeart(ctx, -22, 0, 15, '#ef4444');
    drawHeart(ctx, 22, 0, 15, '#ef4444');
  } else if (preset === 'bear_angry_fire') {
    drawFlameEye(ctx, -22, -2, 1.08);
    drawFlameEye(ctx, 22, -2, 1.08);
  } else if (preset === 'bear_angry_dark_aura' || preset === 'bear_smug_villain') {
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#090d16';
      ctx.beginPath();
      ctx.ellipse(sx, -2, 14, 7.5, sx < 0 ? 0.16 : -0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ef4444';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.ellipse(sx, -2, 6.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef2f2';
      ctx.beginPath();
      ctx.arc(sx, -2, 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  } else if (preset === 'bear_shock_spiral') {
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.arc(sx, -1, 14.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      drawSpiral(ctx, sx, -1, 11.5);
    }
  } else if (preset === 'bear_shock_soul_out') {
    // Blank dead-white shocked eyes!
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0a0f1d';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.ellipse(sx, -2, 14, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (preset === 'bear_fear_dizzy_ko') {
    // Bold X - X knockout eyes!
    ctx.strokeStyle = '#0a0f1d';
    ctx.lineWidth = 4.8;
    for (const sx of [-22, 22]) {
      ctx.beginPath();
      ctx.moveTo(sx - 11, -12); ctx.lineTo(sx + 11, 10);
      ctx.moveTo(sx + 11, -12); ctx.lineTo(sx - 11, 10);
      ctx.stroke();
    }
  } else if (preset === 'bear_cry_waterfall' || preset === 'bear_cry_ugly') {
    const gradL = ctx.createLinearGradient(-22, 0, -22, 54);
    gradL.addColorStop(0, 'rgba(56, 189, 248, 0.94)');
    gradL.addColorStop(1, 'rgba(186, 230, 253, 0.22)');
    ctx.fillStyle = gradL;
    ctx.fillRect(-31, 0, 17, 52);
    ctx.fillRect(14, 0, 17, 52);
    ctx.strokeStyle = '#0a0f1d';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-36, -8); ctx.lineTo(-12, -1); ctx.lineTo(-36, 6);
    ctx.moveTo(36, -8); ctx.lineTo(12, -1); ctx.lineTo(36, 6);
    ctx.stroke();
  } else if (preset === 'bear_cry_pout') {
    // Big glossy anime puppy tears pooling at lower lids!
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.ellipse(sx, -1, 13.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(sx, -2, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx - 2.5, -5, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Shimmering tear pool
      ctx.fillStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.beginPath();
      ctx.ellipse(sx, 8.5, 12.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (preset === 'bear_cry_blood_tears') {
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.moveTo(sx - 5, 4);
      ctx.quadraticCurveTo(sx - 7, 26, sx - 2, 46);
      ctx.quadraticCurveTo(sx + 4, 28, sx + 5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(sx, -2, 13, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx, -2, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (preset === 'bear_laugh_yaoming' || preset === 'bear_laugh_snicker' || preset === 'bear_laugh_tears') {
    for (const sx of [-22, 22]) {
      ctx.lineWidth = 4.4;
      ctx.beginPath();
      ctx.arc(sx, 2, 12.5, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(sx + (sx < 0 ? -14 : 14), -2);
      ctx.lineTo(sx + (sx < 0 ? -20 : 20), -6);
      ctx.moveTo(sx + (sx < 0 ? -14 : 14), 2);
      ctx.lineTo(sx + (sx < 0 ? -21 : 21), 4);
      ctx.stroke();
    }
    if (preset === 'bear_laugh_tears') {
      drawSweatDrop(ctx, -43, 2, 0.9);
      drawSweatDrop(ctx, 43, 2, 0.9);
    }
  } else if (preset === 'bear_sweat_sleepy') {
    // Peaceful closed U-U sleeping eyes
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.arc(-22, -3, 11, 0.15, Math.PI - 0.15);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(22, -3, 11, 0.15, Math.PI - 0.15);
    ctx.stroke();
  } else if (preset === 'bear_smug_tongue') {
    // Left eye winking > , right eye cheeky open
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-34, -8); ctx.lineTo(-14, -1); ctx.lineTo(-34, 6);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(22, -2, 13.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0a0f1d';
    ctx.beginPath();
    ctx.arc(20, -2, 4.8, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'bear_fear_cringe') {
    // Tightly squeezed uneven wincing eyes (> <)
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.moveTo(-34, -9); ctx.lineTo(-13, -2); ctx.lineTo(-34, 5);
    ctx.moveTo(34, -6); ctx.lineTo(13, 0); ctx.lineTo(34, 7);
    ctx.stroke();
  } else if (preset === 'bear_shock_jawdrop' || preset === 'bear_shock_spit_blood' || preset === 'bear_fear_scream' || preset === 'bear_fear_pale' || preset === 'bear_laugh_maniac') {
    const eyeRy = preset === 'bear_fear_scream' ? 18 : 15.5;
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.ellipse(sx, -2, 14.5, eyeRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(sx, -2, 9.5, eyeRy * 0.66, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#0a0f1d';
      ctx.beginPath();
      ctx.arc(sx, -1, preset === 'bear_laugh_maniac' ? 3.5 : 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (preset === 'bear_smug_troll' || preset === 'bear_deadpan_sideeye' || preset === 'bear_deadpan_unimpressed') {
    const lookDir = preset === 'bear_deadpan_sideeye' ? 7.5 : preset === 'bear_deadpan_unimpressed' ? 0 : 5.5;
    const ry = preset === 'bear_deadpan_unimpressed' ? 5.8 : 7.8;
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 3.0;
      ctx.beginPath();
      ctx.ellipse(sx, -1, 14, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(15,23,42,0.16)';
      ctx.beginPath();
      ctx.ellipse(sx, -5.5, 14.5, 4.5, 0, Math.PI, 0);
      ctx.fill();
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.moveTo(sx - 15, -5.5); ctx.quadraticCurveTo(sx, -3.5, sx + 15, -5.5);
      ctx.stroke();
      ctx.fillStyle = '#0a0f1d';
      ctx.beginPath();
      ctx.arc(sx + lookDir, -0.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx + lookDir - 1.2, -2, 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(sx, 7.5, 10, 0.2, Math.PI - 0.2);
      ctx.stroke();
    }
  } else {
    // Classic Deadpan / Stone / Angry / Sweat / Awkward / Blush Comic Meme Eyes
    const eyeH = preset.startsWith('bear_angry_') ? 9.5 : preset.startsWith('bear_sweat_') ? 8.8 : 10.5;
    const pupilShift = preset === 'bear_sweat_awkward' || preset === 'bear_sweat_blush' ? -4.5 : 1;
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#ffffff';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(sx, -2, 13.5, eyeH, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(sx, -4, 13.5, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      ctx.fillStyle = '#0a0f1d';
      ctx.beginPath();
      ctx.arc(sx + pupilShift, -2, preset.startsWith('bear_angry_') ? 3.8 : 4.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx + pupilShift - 1.2, -3.8, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, 7.5, 9.5, 0.25, Math.PI - 0.25);
      ctx.stroke();
    }
  }

  // ---- E) COMIC NOSE ----
  drawComicNose(ctx);

  // ---- F) MOUTH (4-Viseme Lip-Sync when speaking, otherwise Preset-Specific Signature Mouth!) ----
  ctx.strokeStyle = '#0a0f1d';
  ctx.lineWidth = 3.2;
  if (talking) {
    drawTalkingVisemeMouth(ctx, mouthState, emotion);
  } else if (preset === 'bear_laugh_yaoming' || preset === 'bear_laugh_maniac' || preset === 'bear_laugh_tears') {
    const extraW = preset === 'bear_laugh_maniac' ? 30 : 25;
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.moveTo(-extraW, 21);
    ctx.quadraticCurveTo(0, 18, extraW, 21);
    ctx.quadraticCurveTo(extraW * 0.78, 45, 0, 45);
    ctx.quadraticCurveTo(-extraW * 0.78, 45, -extraW, 21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-extraW * 0.8, 21, extraW * 1.6, 8);
    ctx.strokeRect(-extraW * 0.8, 21, extraW * 1.6, 8);
  } else if (preset === 'bear_smug_troll' || preset === 'bear_smug_glasses') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-22, 27);
    ctx.quadraticCurveTo(2, 39, 25, 20);
    ctx.quadraticCurveTo(2, 29, -22, 27);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-8, 28); ctx.lineTo(-8, 33);
    ctx.moveTo(4, 27); ctx.lineTo(4, 33);
    ctx.moveTo(15, 24); ctx.lineTo(15, 29);
    ctx.stroke();
  } else if (preset === 'bear_smug_villain') {
    // Jagged sinister villain grin
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(-28, 22);
    ctx.quadraticCurveTo(0, 44, 28, 22);
    ctx.quadraticCurveTo(0, 29, -28, 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 1.8;
    for (let tx = -18; tx <= 18; tx += 6) {
      ctx.beginPath(); ctx.moveTo(tx, 25); ctx.lineTo(tx, 34); ctx.stroke();
    }
  } else if (preset === 'bear_smug_tongue' || preset === 'bear_fear_dizzy_ko') {
    ctx.beginPath();
    ctx.moveTo(-18, 26); ctx.quadraticCurveTo(0, 32, 18, 26);
    ctx.stroke();
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(7, 36, 10, 12, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(6, 28); ctx.lineTo(9, 41); ctx.stroke();
  } else if (preset === 'bear_shock_jawdrop' || preset === 'bear_fear_scream' || preset === 'bear_shock_soul_out' || preset === 'bear_cry_ugly') {
    const rY = preset === 'bear_fear_scream' ? 21 : 15;
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.ellipse(0, 32, 14, rY, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.ellipse(0, 32 + rY * 0.55, 8.5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'bear_angry_vein' || preset === 'bear_angry_nose_steam' || preset === 'bear_fear_pale') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(-22, 22, 44, 15, 6);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-22, 29.5); ctx.lineTo(22, 29.5);
    for (let tx = -12; tx <= 12; tx += 8) {
      ctx.moveTo(tx, 22); ctx.lineTo(tx, 37);
    }
    ctx.stroke();
  } else if (preset === 'bear_angry_fire' || preset === 'bear_angry_dark_aura') {
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.moveTo(-24, 38);
    ctx.quadraticCurveTo(0, 16, 24, 38);
    ctx.quadraticCurveTo(0, 44, -24, 38);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (preset === 'bear_sweat_blush' || preset === 'bear_cool_heart' || preset === 'bear_laugh_snicker') {
    // Cute cat-like ω mouth
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-14, 28);
    ctx.quadraticCurveTo(-7, 36, 0, 28);
    ctx.quadraticCurveTo(7, 36, 14, 28);
    ctx.stroke();
  } else if (preset === 'bear_deadpan_unimpressed' || preset === 'bear_sweat_sleepy') {
    ctx.fillStyle = '#0a0f1d';
    ctx.beginPath();
    ctx.ellipse(0, 30, 5.5, 4.0, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'bear_cool_starry' || preset === 'bear_cool_money' || preset === 'bear_cool_shades') {
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.moveTo(-20, 24);
    ctx.quadraticCurveTo(0, 22, 20, 24);
    ctx.quadraticCurveTo(14, 41, 0, 41);
    ctx.quadraticCurveTo(-14, 41, -20, 24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (preset === 'bear_sweat_cringe' || preset === 'bear_sweat_awkward' || preset === 'bear_shock_spiral' || preset === 'bear_cry_waterfall' || preset === 'bear_cry_pout' || preset === 'bear_fear_cringe') {
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-18, 31);
    ctx.quadraticCurveTo(-9, 24, 0, 31);
    ctx.quadraticCurveTo(9, 37, 18, 28);
    ctx.stroke();
  } else {
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-17, 29);
    ctx.quadraticCurveTo(0, 26, 17, 29);
    ctx.stroke();
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-6, 36); ctx.quadraticCurveTo(0, 38, 6, 36);
    ctx.stroke();
  }

  // ---- G) SIGNATURE COMIC PROPS & FX PER PRESET ----
  if (preset === 'bear_deadpan_stone') {
    // Jagged stone cracks across face
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-40, -34); ctx.lineTo(-26, -18); ctx.lineTo(-32, -4); ctx.lineTo(-18, 12);
    ctx.moveTo(36, -28); ctx.lineTo(24, -12); ctx.lineTo(31, 6);
    ctx.stroke();
  } else if (preset === 'bear_shock_soul_out') {
    // Translucent wispy white ghost floating out of mouth!
    ctx.save();
    ctx.fillStyle = 'rgba(240, 249, 255, 0.88)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(2, 32);
    ctx.bezierCurveTo(22, 18, 30, -8, 42, -26);
    ctx.arc(46, -34, 11, Math.PI * 0.7, Math.PI * 2.1);
    ctx.bezierCurveTo(50, -10, 34, 18, 8, 36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (preset === 'bear_shock_spit_blood') {
    // Dramatic crimson blood spray erupting from mouth!
    ctx.save();
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-6, 31);
    ctx.quadraticCurveTo(-24, 38, -46, 52);
    ctx.quadraticCurveTo(-18, 48, 4, 42);
    ctx.quadraticCurveTo(26, 48, 48, 54);
    ctx.quadraticCurveTo(24, 36, 8, 31);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Flying blood droplets
    for (const [dx, dy, dr] of [[-48, 38, 4.2], [-34, 56, 3.5], [46, 36, 4.0], [32, 58, 3.2]]) {
      ctx.beginPath();
      ctx.arc(dx, dy, dr, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  } else if (preset === 'bear_angry_vein') {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(35, -34); ctx.quadraticCurveTo(42, -27, 35, -20);
    ctx.moveTo(49, -34); ctx.quadraticCurveTo(42, -27, 49, -20);
    ctx.moveTo(35, -34); ctx.quadraticCurveTo(42, -27, 49, -34);
    ctx.stroke();
  } else if (preset === 'bear_angry_nose_steam') {
    // Two white steam clouds puffing out of nostrils!
    ctx.fillStyle = 'rgba(248, 250, 252, 0.92)';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.0;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(dir * 16, 19, 7, 0, Math.PI * 2);
      ctx.arc(dir * 26, 23, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (preset === 'bear_sweat_sleepy') {
    // Big translucent cartoon snot bubble from nose!
    ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(16, 17, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(11, 12, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (preset === 'bear_cry_ugly') {
    // Classic comic runny snot drip
    ctx.fillStyle = '#bae6fd';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(3, 13);
    ctx.quadraticCurveTo(8, 22, 4, 28);
    ctx.quadraticCurveTo(0, 24, 2, 13);
    ctx.fill();
    ctx.stroke();
  } else if (preset === 'bear_cool_money') {
    // Greedy sparkling drool from corner of mouth
    ctx.fillStyle = 'rgba(125, 211, 252, 0.85)';
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(15, 34);
    ctx.quadraticCurveTo(20, 46, 15, 53);
    ctx.quadraticCurveTo(10, 46, 15, 34);
    ctx.fill();
    ctx.stroke();
  } else if (preset === 'bear_sweat_cringe' || preset === 'bear_fear_cringe') {
    drawSweatDrop(ctx, 46, -15, 1.0);
  } else if (preset === 'bear_sweat_awkward' || preset === 'bear_fear_scream') {
    drawSweatDrop(ctx, 46, -18, 0.82);
    drawSweatDrop(ctx, -45, -14, 0.72);
    drawSweatDrop(ctx, 49, 4, 0.62);
  }

  ctx.restore();
}

/**
 * Lightweight, seamless Lip-Sync mouth overlay drawn directly onto AI-generated Chibi Anime characters
 * when they are NOT flipped to Bear Face — matches their sampled cheek skinColor so talking feels alive!
 */
export function drawAiLipSyncMouth(ctx, { mouthState = 0, emotion = 'deadpan', skinColor = '#fff0e3', mouthY = 0, isSpeaking = false, forceNeutralCover = false }) {
  if ((!mouthState || mouthState <= 0) && !isSpeaking && !forceNeutralCover) return;
  ctx.save();
  // Compact elliptical chin-skin eraser matches true chin width without glowing cheek ovals
  const patchRx = 22.0;
  const patchRy = 11.5;
  const cleanHex = String(skinColor || '').trim();
  if (cleanHex && cleanHex !== 'rgba(0,0,0,0)' && /^#[0-9a-f]{6}$/i.test(cleanHex)) {
    const num = parseInt(cleanHex.slice(1), 16);
    const r = (num >> 16) & 255;
    const gCol = (num >> 8) & 255;
    const b = num & 255;
    // Scale radial gradient via ellipse transform so patch matches wide mouth ratio smoothly
    ctx.save();
    ctx.translate(0, mouthY);
    ctx.scale(patchRx, patchRy);
    const rg = ctx.createRadialGradient(0, 0, 0.45, 0, 0, 1.0);
    rg.addColorStop(0, `rgba(${r},${gCol},${b},0.995)`);
    rg.addColorStop(0.65, `rgba(${r},${gCol},${b},0.95)`);
    rg.addColorStop(0.86, `rgba(${r},${gCol},${b},0.62)`);
    rg.addColorStop(1, `rgba(${r},${gCol},${b},0.0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(0, 0, 1.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  if (!mouthState || mouthState <= 0) {
    // Clean closed neutral mouth between syllables so pre-baked grins never flash back!
    ctx.strokeStyle = '#1f0d14';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7.5, mouthY);
    ctx.quadraticCurveTo(0, mouthY + (emotion === 'smug' || emotion === 'cool' ? 1.5 : 0.4), 7.5, mouthY);
    ctx.stroke();
    ctx.restore();
    return;
  }

  const angryWide = emotion === 'angry' || emotion === 'shock' || emotion === 'laugh' || emotion === 'smug';
  const openH = mouthState === 1 ? 2.2 : mouthState === 2 ? 4.6 : 6.8;
  const openW = mouthState === 1 ? (angryWide ? 9.5 : 7.5) : mouthState === 2 ? (angryWide ? 11.5 : 9.0) : (angryWide ? 13.5 : 10.5);

  if (mouthState === 1) {
    // Expressive anime half-open speaking slit
    ctx.strokeStyle = '#1f0d14';
    ctx.lineWidth = 2.0;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-openW, mouthY - 0.5);
    ctx.quadraticCurveTo(0, mouthY + openH * 1.15, openW, mouthY - 0.5);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Crisp anime D-shaped speaking mouth (flat upper lip + rounded lower jaw + subtle tongue + teeth glint)
  const topY = mouthY - openH * 0.48;
  const botY = mouthY + openH * 0.92;
  ctx.beginPath();
  ctx.moveTo(-openW, topY);
  ctx.quadraticCurveTo(0, topY - 1.2, openW, topY);
  ctx.bezierCurveTo(openW * 0.92, botY, -openW * 0.92, botY, -openW, topY);
  ctx.closePath();
  ctx.fillStyle = '#4c1420';
  ctx.fill();

  ctx.save();
  ctx.clip();
  // Top teeth edge
  ctx.fillStyle = 'rgba(255, 250, 248, 0.92)';
  ctx.fillRect(-openW * 0.85, topY - 0.5, openW * 1.7, Math.max(2.0, openH * 0.34));
  // Soft coral tongue at bottom
  ctx.fillStyle = 'rgba(235, 118, 128, 0.84)';
  ctx.beginPath();
  ctx.ellipse(0, botY - openH * 0.14, openW * 0.58, openH * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = '#1e0c12';
  ctx.lineWidth = 1.75;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-openW, topY);
  ctx.quadraticCurveTo(0, topY - 1.2, openW, topY);
  ctx.bezierCurveTo(openW * 0.92, botY, -openW * 0.92, botY, -openW, topY);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

/**
 * Fallback procedural Chibi Anime Face (only used if offline procedural fallback is triggered).
 */
export function drawChibiAnimeFace(ctx, { emotion = 'deadpan', mouthState = 0, blink = false, irisColor = '#2563eb' }) {
  ctx.save();
  ctx.fillStyle = 'rgba(251, 113, 133, 0.32)';
  ctx.beginPath();
  ctx.ellipse(-30, 14, 11, 6, 0, 0, Math.PI * 2);
  ctx.ellipse(30, 14, 11, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#1e293b';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  if (blink && emotion !== 'shock') {
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(-22, 0, 10, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(22, 0, 10, Math.PI * 1.15, Math.PI * 1.85);
    ctx.stroke();
  } else {
    for (const sx of [-22, 22]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(sx, -1, 13, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      const irisGrad = ctx.createLinearGradient(sx, -12, sx, 12);
      irisGrad.addColorStop(0, '#0f172a');
      irisGrad.addColorStop(0.45, irisColor);
      irisGrad.addColorStop(1, '#93c5fd');
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(sx, 0, 9.5, emotion === 'shock' ? 6 : 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(sx - 4, -5, 3.6, 0, Math.PI * 2);
      ctx.arc(sx + 4, 4, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(sx, 1, 13.5, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }
  }

  drawAiLipSyncMouth(ctx, { mouthState: mouthState || 1, emotion, skinColor: 'rgba(0,0,0,0)', mouthY: 22 });
  ctx.restore();
}
