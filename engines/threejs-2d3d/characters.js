import * as THREE from '/three/three.module.js';

const CUSTOM_CHAR_PARTS = new Map();

/** Register AI-grown CHAR_PART_SPEC entries from worldPlan.customCharParts for 0-latency Vector 2D Pro rendering. */
export function registerCustomCharParts(partsMap) {
  if (!partsMap || typeof partsMap !== 'object') return;
  for (const [id, spec] of Object.entries(partsMap)) {
    if (spec && Array.isArray(spec.shapes)) {
      CUSTOM_CHAR_PARTS.set(id, spec);
    }
  }
}

function drawCustomPartSpec(ctx, partId, layer = 'front') {
  if (!partId || !CUSTOM_CHAR_PARTS.has(partId)) return false;
  const spec = CUSTOM_CHAR_PARTS.get(partId);
  let drew = false;
  for (const sh of spec.shapes || []) {
    const shLayer = sh.layer || 'front';
    if (shLayer !== layer) continue;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = sh.lineWidth ?? 5.5;
    ctx.strokeStyle = sh.stroke || '#111827';
    ctx.fillStyle = sh.fill || '#f59e0b';
    if (sh.type === 'path' && sh.d && typeof Path2D !== 'undefined') {
      const p2d = new Path2D(sh.d);
      if (sh.fill !== 'none') ctx.fill(p2d);
      if (sh.stroke !== 'none') ctx.stroke(p2d);
      drew = true;
    } else if (sh.type === 'circle') {
      ctx.beginPath();
      ctx.arc(sh.x ?? 0, sh.y ?? 0, sh.r ?? 16, 0, Math.PI * 2);
      if (sh.fill !== 'none') ctx.fill();
      if (sh.stroke !== 'none') ctx.stroke();
      drew = true;
    } else if (sh.type === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(sh.x ?? 0, sh.y ?? 0, sh.rx ?? 20, sh.ry ?? 14, 0, 0, Math.PI * 2);
      if (sh.fill !== 'none') ctx.fill();
      if (sh.stroke !== 'none') ctx.stroke();
      drew = true;
    } else if (sh.type === 'rect') {
      ctx.beginPath();
      ctx.roundRect(sh.x ?? -20, sh.y ?? -20, sh.w ?? 40, sh.h ?? 24, 6);
      if (sh.fill !== 'none') ctx.fill();
      if (sh.stroke !== 'none') ctx.stroke();
      drew = true;
    } else if (sh.type === 'polygon' && Array.isArray(sh.points) && sh.points.length >= 3) {
      ctx.beginPath();
      sh.points.forEach(([px, py], idx) => (idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)));
      ctx.closePath();
      if (sh.fill !== 'none') ctx.fill();
      if (sh.stroke !== 'none') ctx.stroke();
      drew = true;
    } else if (sh.type === 'line') {
      ctx.beginPath();
      ctx.moveTo(sh.x1 ?? 0, sh.y1 ?? 0);
      ctx.lineTo(sh.x2 ?? 20, sh.y2 ?? 20);
      ctx.stroke();
      drew = true;
    }
    ctx.restore();
  }
  return drew;
}

function shiftHex(hex, amount) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount));
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount));
  const b = Math.min(255, Math.max(0, (num & 255) + amount));
  return `rgb(${r},${g},${b})`;
}

/** Draw variable-weight ink outline: thicker at bottom edge, crisper at top. */
function fillAndInk(ctx, drawPath, fillStyle, baseWidth = 8, rimLight = true) {
  // Bottom thicker ink shadow pass
  ctx.save();
  ctx.translate(0, 2.2);
  drawPath();
  ctx.lineWidth = baseWidth + 2.2;
  ctx.strokeStyle = '#111827';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();

  // Fill volume
  drawPath();
  ctx.fillStyle = fillStyle;
  ctx.fill();

  // Inner soft top-left rim highlight
  if (rimLight) {
    ctx.save();
    drawPath();
    ctx.clip();
    ctx.translate(3, 3.5);
    drawPath();
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.stroke();
    ctx.restore();
  }

  // Crisp primary ink outline
  drawPath();
  ctx.lineWidth = baseWidth;
  ctx.strokeStyle = '#111827';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** Draw just the head + hair + facial expression (reused by both full body and 6-expression sheet). */
export function drawCharacterHead(ctx, spec, state, cx, cy, scale = 1) {
  const {
    emotion = 'normal', // 'normal' | 'happy' | 'smug' | 'shock' | 'worried' | 'angry'
    mouthState = null,  // null = emotion default, 0..3 = lip-sync speech cycle
    blink = false,
    facing = 0,
  } = state;

  const bodyType = spec.bodyType || 'normal';
  const headShape = spec.headShape || 'round_classic';
  const eyeStyle = spec.eyeStyle || 'dot_classic';
  const browStyle = spec.browStyle || 'normal';
  const inkStyle = spec.inkStyle || 'clean';
  const baseRx = bodyType === 'chubby' ? 78 : bodyType === 'slim' ? 68 : 74;
  const baseRy = bodyType === 'chubby' ? 72 : 70;
  const headRx =
    headShape === 'bean_tall'
      ? Math.round(baseRx * 0.9)
      : headShape === 'pear_chubby'
        ? Math.round(baseRx * 1.04)
        : headShape === 'asymmetric_meme'
          ? Math.round(baseRx * 1.05)
          : baseRx;
  const headRy =
    headShape === 'bean_tall'
      ? Math.round(baseRy * 1.1)
      : headShape === 'asymmetric_meme'
        ? Math.round(baseRy * 0.93)
        : baseRy;
  const hair = spec.hairStyle || 'none';
  const hairColor = spec.hairColor || '#1e293b';

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // Side hair tufts behind head (e.g., Ông Tư / Sếp Hùng)
  if (hair === 'bald_tufts') {
    for (const side of [-1, 1]) {
      const tuftPath = () => {
        ctx.beginPath();
        ctx.arc(side * (headRx + 2), -4, 15, 0, Math.PI * 2);
      };
      const tuftGrad = ctx.createRadialGradient(side * headRx - 2, -8, 2, side * (headRx + 2), -4, 15);
      tuftGrad.addColorStop(0, '#ffffff');
      tuftGrad.addColorStop(1, '#cbd5e1');
      fillAndInk(ctx, tuftPath, tuftGrad, 5.5, false);
    }
  } else if (hair === 'inventor_tufts') {
    for (const side of [-1, 1]) {
      const tuftPath = () => {
        ctx.beginPath();
        ctx.arc(side * (headRx + 4), -12, 16, 0, Math.PI * 2);
        ctx.arc(side * (headRx + 10), 2, 18, 0, Math.PI * 2);
        ctx.arc(side * (headRx + 2), 14, 14, 0, Math.PI * 2);
      };
      const tuftGrad = ctx.createRadialGradient(side * headRx, -6, 4, side * (headRx + 6), 2, 24);
      tuftGrad.addColorStop(0, '#ffffff');
      tuftGrad.addColorStop(1, '#cbd5e1');
      fillAndInk(ctx, tuftPath, tuftGrad, 5.5, false);
    }
  }

  // Back hair layers (long_straight, wavy_long, ponytail, twin_tails, elder_silver_long, bob_clip, afro)
  const effectiveHairColor = hair === 'elder_silver_long' && !spec.hairColor ? '#e2e8f0' : hairColor;
  drawCustomPartSpec(ctx, hair, 'back');
  drawCustomPartSpec(ctx, spec.hat, 'back');

  if (hair === 'bob_clip' || hair === 'bob') {
    const backHair = () => {
      ctx.beginPath();
      ctx.arc(0, 4, headRx + 10, Math.PI * 0.85, Math.PI * 2.15);
      ctx.quadraticCurveTo(headRx + 14, 48, headRx - 6, 62);
      ctx.lineTo(-headRx + 6, 62);
      ctx.quadraticCurveTo(-headRx - 14, 48, -headRx - 10, 4);
      ctx.closePath();
    };
    const hGrad = ctx.createLinearGradient(-headRx, -headRy, headRx, headRy);
    hGrad.addColorStop(0, shiftHex(effectiveHairColor, 26));
    hGrad.addColorStop(1, shiftHex(effectiveHairColor, -20));
    fillAndInk(ctx, backHair, hGrad, 7, false);
  } else if (hair === 'long_straight' || hair === 'wavy_long' || hair === 'elder_silver_long') {
    const backLong = () => {
      ctx.beginPath();
      ctx.arc(0, 0, headRx + 12, Math.PI * 0.88, Math.PI * 2.12);
      if (hair === 'wavy_long') {
        ctx.bezierCurveTo(headRx + 24, 40, headRx + 2, 74, headRx + 14, 118);
        ctx.quadraticCurveTo(0, 132, -headRx - 14, 118);
        ctx.bezierCurveTo(-headRx - 2, 74, -headRx - 24, 40, -headRx - 12, 0);
      } else {
        ctx.lineTo(headRx + 14, 122);
        ctx.quadraticCurveTo(0, 134, -headRx - 14, 122);
        ctx.lineTo(-headRx - 12, 0);
      }
      ctx.closePath();
    };
    const lGrad = ctx.createLinearGradient(0, -headRy, 0, 128);
    lGrad.addColorStop(0, shiftHex(effectiveHairColor, 24));
    lGrad.addColorStop(1, shiftHex(effectiveHairColor, -22));
    fillAndInk(ctx, backLong, lGrad, 7, false);
  } else if (hair === 'ponytail') {
    const tail = () => {
      ctx.beginPath();
      ctx.moveTo(headRx * 0.65, -36);
      ctx.quadraticCurveTo(headRx + 46, -24, headRx + 30, 58);
      ctx.quadraticCurveTo(headRx + 4, 48, headRx * 0.55, -14);
      ctx.closePath();
    };
    fillAndInk(ctx, tail, effectiveHairColor, 6.5, false);
  } else if (hair === 'twin_tails') {
    for (const s of [-1, 1]) {
      const t = () => {
        ctx.beginPath();
        ctx.moveTo(s * headRx * 0.72, -32);
        ctx.quadraticCurveTo(s * (headRx + 44), -10, s * (headRx + 28), 64);
        ctx.quadraticCurveTo(s * (headRx + 2), 54, s * headRx * 0.65, -8);
        ctx.closePath();
      };
      fillAndInk(ctx, t, effectiveHairColor, 6.5, false);
    }
  } else if (hair === 'afro') {
    const afro = () => {
      ctx.beginPath();
      for (let a = 0; a < 10; a++) {
        const ang = (a / 10) * Math.PI * 2;
        ctx.arc(Math.cos(ang) * (headRx * 0.62), -14 + Math.sin(ang) * (headRy * 0.62), 42, 0, Math.PI * 2);
      }
    };
    fillAndInk(ctx, afro, effectiveHairColor, 7, false);
  }

  // Round 3D-shaded head (warm editorial skin tone in vector_pro mode, crisp ivory in legacy v2)
  const isPro = spec.characterStyle === 'vector_pro' || Boolean(spec.species);
  const skinPalettes = [
    ['#fff1e6', '#fde2cc', '#e8bfa0'],
    ['#ffe8d6', '#f7d1b3', '#dfa983'],
    ['#f5d0b5', '#e2b18c', '#c28a62'],
    ['#fff5eb', '#fae5d3', '#e2c1a4'],
  ];
  const nameHash = String(spec.name || 'a').split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  const [sk0, sk1, sk2] = isPro ? skinPalettes[nameHash % skinPalettes.length] : ['#ffffff', '#f4f6f9', '#cfd8e3'];
  const headGrad = ctx.createRadialGradient(-headRx * 0.3, -headRy * 0.34, 8, 0, 8, headRx * 1.18);
  headGrad.addColorStop(0, sk0);
  headGrad.addColorStop(0.65, sk1);
  headGrad.addColorStop(1, sk2);

  const headPath = () => {
    ctx.beginPath();
    if (headShape === 'asymmetric_meme') {
      // B6+ Expressive Meme Stickman silhouette: hand-drawn slightly squashed & subtly asymmetric contour
      ctx.moveTo(-headRx * 0.98, 4);
      ctx.bezierCurveTo(-headRx * 1.02, -headRy * 0.84, -headRx * 0.36, -headRy * 1.04, 6, -headRy * 0.98);
      ctx.bezierCurveTo(headRx * 0.62, -headRy * 0.92, headRx * 1.03, -headRy * 0.44, headRx * 0.96, 10);
      ctx.bezierCurveTo(headRx * 0.9, headRy * 0.86, headRx * 0.34, headRy * 1.04, -4, headRy * 0.98);
      ctx.bezierCurveTo(-headRx * 0.56, headRy * 0.94, -headRx * 0.94, headRy * 0.62, -headRx * 0.98, 4);
      ctx.closePath();
    } else if (headShape === 'bean_tall') {
      ctx.moveTo(-headRx * 0.94, -8);
      ctx.bezierCurveTo(-headRx * 0.96, -headRy * 0.98, headRx * 0.96, -headRy * 0.98, headRx * 0.94, -8);
      ctx.bezierCurveTo(headRx * 0.92, headRy * 0.88, headRx * 0.48, headRy * 1.02, 0, headRy * 0.98);
      ctx.bezierCurveTo(-headRx * 0.48, headRy * 1.02, -headRx * 0.92, headRy * 0.88, -headRx * 0.94, -8);
      ctx.closePath();
    } else if (headShape === 'square_jaw') {
      ctx.moveTo(-headRx * 0.92, -headRy * 0.25);
      ctx.bezierCurveTo(-headRx * 0.92, -headRy * 1.02, headRx * 0.92, -headRy * 1.02, headRx * 0.92, -headRy * 0.25);
      ctx.lineTo(headRx * 0.86, headRy * 0.48);
      ctx.quadraticCurveTo(headRx * 0.82, headRy * 0.98, headRx * 0.32, headRy * 0.98);
      ctx.lineTo(-headRx * 0.32, headRy * 0.98);
      ctx.quadraticCurveTo(-headRx * 0.82, headRy * 0.98, -headRx * 0.86, headRy * 0.48);
      ctx.closePath();
    } else if (headShape === 'pear_chubby') {
      ctx.moveTo(-headRx * 0.82, -headRy * 0.22);
      ctx.bezierCurveTo(-headRx * 0.78, -headRy * 1.02, headRx * 0.78, -headRy * 1.02, headRx * 0.82, -headRy * 0.22);
      ctx.bezierCurveTo(headRx * 1.08, headRy * 0.42, headRx * 0.96, headRy * 1.04, 0, headRy * 1.02);
      ctx.bezierCurveTo(-headRx * 0.96, headRy * 1.04, -headRx * 1.08, headRy * 0.42, -headRx * 0.82, -headRy * 0.22);
      ctx.closePath();
    } else {
      ctx.ellipse(0, 0, headRx, headRy, 0, 0, Math.PI * 2);
    }
  };
  fillAndInk(ctx, headPath, headGrad, inkStyle === 'bold_meme' ? 8.6 : 7.5, true);

  // B6+ soft cool-lavender under-chin bounce shadow inside head contour (harmonizes with 3D diorama light!)
  if (inkStyle === 'bold_meme' || headShape !== 'round_classic') {
    ctx.save();
    headPath();
    ctx.clip();
    ctx.fillStyle = 'rgba(139, 132, 178, 0.16)';
    ctx.beginPath();
    ctx.ellipse(6, headRy * 0.78, headRx * 0.95, headRy * 0.46, -0.06, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Top Hair / Cap
  if (hair === 'curly_crop' || hair === 'messy') {
    const drawCurls = () => {
      ctx.beginPath();
      ctx.moveTo(-headRx * 0.72, -24);
      ctx.arc(-headRx * 0.58, -32, 22, Math.PI * 0.85, Math.PI * 1.85);
      ctx.arc(-headRx * 0.28, -56, 24, Math.PI * 0.95, Math.PI * 1.9);
      ctx.arc(0, -64, 26, Math.PI * 1.0, Math.PI * 2.0);
      ctx.arc(headRx * 0.28, -56, 24, Math.PI * 1.1, Math.PI * 2.05);
      ctx.arc(headRx * 0.58, -32, 22, Math.PI * 1.15, Math.PI * 0.15);
      ctx.quadraticCurveTo(0, -46, -headRx * 0.72, -24);
      ctx.closePath();
    };
    const cGrad = ctx.createLinearGradient(0, -headRy * 1.2, 0, -16);
    cGrad.addColorStop(0, shiftHex(hairColor, 34));
    cGrad.addColorStop(1, hairColor);
    fillAndInk(ctx, drawCurls, cGrad, 7, false);

    // Glossy hair highlight arc
    ctx.strokeStyle = 'rgba(255,255,255,0.34)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -24, headRx * 0.58, Math.PI * 1.24, Math.PI * 1.76);
    ctx.stroke();
  } else if (hair === 'bob_clip' || hair === 'bob') {
    const bangPath = () => {
      ctx.beginPath();
      ctx.arc(0, -6, headRx + 6, Math.PI * 1.04, Math.PI * 1.96);
      ctx.quadraticCurveTo(16, -headRy * 0.42, -headRx - 4, -8);
      ctx.closePath();
    };
    const bGrad = ctx.createLinearGradient(-40, -headRy, 40, -10);
    bGrad.addColorStop(0, shiftHex(hairColor, 34));
    bGrad.addColorStop(1, hairColor);
    fillAndInk(ctx, bangPath, bGrad, 6.5, false);

    // Hair highlight + cute gold hair clip
    ctx.strokeStyle = 'rgba(255,255,255,0.42)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(-8, -14, headRx * 0.65, Math.PI * 1.25, Math.PI * 1.65);
    ctx.stroke();

    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(24, -44, 24, 9, 4);
    ctx.fill();
    ctx.stroke();
  } else if (hair === 'inventor_tufts') {
    // 2 stray bouncy hairs on top
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -headRy + 2);
    ctx.quadraticCurveTo(-16, -headRy - 22, -26, -headRy - 14);
    ctx.moveTo(4, -headRy + 2);
    ctx.quadraticCurveTo(14, -headRy - 26, 22, -headRy - 18);
    ctx.stroke();
  } else if (hair === 'side_part') {
    const partPath = () => {
      ctx.beginPath();
      ctx.moveTo(-headRx * 0.85, -18);
      ctx.quadraticCurveTo(-headRx * 0.9, -headRy * 1.15, 0, -headRy * 1.12);
      ctx.quadraticCurveTo(headRx * 0.85, -headRy * 1.05, headRx * 0.84, -22);
      ctx.quadraticCurveTo(18, -headRy * 0.62, -headRx * 0.3, -headRy * 0.44);
      ctx.quadraticCurveTo(-headRx * 0.68, -headRy * 0.44, -headRx * 0.85, -18);
      ctx.closePath();
    };
    const pGrad = ctx.createLinearGradient(-headRx, -headRy, headRx, -10);
    pGrad.addColorStop(0, shiftHex(hairColor, 34));
    pGrad.addColorStop(1, hairColor);
    fillAndInk(ctx, partPath, pGrad, 6.5, false);
    ctx.strokeStyle = 'rgba(255,255,255,0.32)';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(-8, -22, headRx * 0.6, Math.PI * 1.25, Math.PI * 1.72);
    ctx.stroke();
  } else if (hair === 'spiky') {
    const spikyPath = () => {
      ctx.beginPath();
      ctx.moveTo(-headRx * 0.8, -28);
      ctx.lineTo(-42, -headRy - 24);
      ctx.lineTo(-14, -headRy - 4);
      ctx.lineTo(8, -headRy - 30);
      ctx.lineTo(30, -headRy - 2);
      ctx.lineTo(54, -headRy - 20);
      ctx.lineTo(headRx * 0.8, -26);
      ctx.quadraticCurveTo(0, -headRy * 0.56, -headRx * 0.8, -28);
      ctx.closePath();
    };
    fillAndInk(ctx, spikyPath, hairColor, 6.5, false);
  } else if (hair === 'bun') {
    const bunPath = () => {
      ctx.beginPath();
      ctx.arc(0, -headRy - 14, 24, 0, Math.PI * 2);
    };
    fillAndInk(ctx, bunPath, effectiveHairColor, 6.5, true);
    const frontPath = () => {
      ctx.beginPath();
      ctx.arc(0, -6, headRx + 2, Math.PI * 1.06, Math.PI * 1.94);
      ctx.quadraticCurveTo(10, -headRy * 0.48, -headRx * 0.92, -10);
      ctx.closePath();
    };
    fillAndInk(ctx, frontPath, effectiveHairColor, 6, false);
    ctx.strokeStyle = 'rgba(255,255,255,0.36)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -18, headRx * 0.58, Math.PI * 1.25, Math.PI * 1.65);
    ctx.stroke();
  } else if (hair === 'long_straight' || hair === 'wavy_long' || hair === 'ponytail' || hair === 'twin_tails' || hair === 'elder_silver_long') {
    const bangs = () => {
      ctx.beginPath();
      ctx.arc(0, -6, headRx + 5, Math.PI * 1.03, Math.PI * 1.97);
      ctx.quadraticCurveTo(18, -headRy * 0.34, 0, -headRy * 0.52);
      ctx.quadraticCurveTo(-22, -headRy * 0.34, -headRx - 4, -8);
      ctx.closePath();
    };
    fillAndInk(ctx, bangs, effectiveHairColor, 6.5, false);
  } else if (hair === 'pompadour') {
    const pomp = () => {
      ctx.beginPath();
      ctx.moveTo(-headRx * 0.8, -24);
      ctx.bezierCurveTo(-headRx * 1.05, -headRy * 1.45, headRx * 0.95, -headRy * 1.55, headRx * 0.95, -42);
      ctx.quadraticCurveTo(headRx * 0.35, -headRy * 0.55, -headRx * 0.8, -24);
      ctx.closePath();
    };
    fillAndInk(ctx, pomp, effectiveHairColor, 6.5, true);
  } else if (hair === 'messy_bangs') {
    const messy = () => {
      ctx.beginPath();
      ctx.arc(0, -8, headRx + 4, Math.PI * 1.05, Math.PI * 1.95);
      ctx.lineTo(headRx * 0.55, -26);
      ctx.lineTo(headRx * 0.32, -46);
      ctx.lineTo(8, -22);
      ctx.lineTo(-14, -44);
      ctx.lineTo(-headRx * 0.42, -20);
      ctx.closePath();
    };
    fillAndInk(ctx, messy, effectiveHairColor, 6.5, false);
  } else if (hair === 'ancient_topknot') {
    const knot = () => {
      ctx.beginPath();
      ctx.roundRect(-18, -headRy - 34, 36, 32, 12);
    };
    fillAndInk(ctx, knot, effectiveHairColor, 6, true);
    // Jade/gold hairpin
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(-36, -headRy - 18);
    ctx.lineTo(36, -headRy - 18);
    ctx.stroke();
    const crownHair = () => {
      ctx.beginPath();
      ctx.arc(0, -6, headRx + 2, Math.PI * 1.06, Math.PI * 1.94);
      ctx.quadraticCurveTo(0, -headRy * 0.56, -headRx * 0.92, -10);
      ctx.closePath();
    };
    fillAndInk(ctx, crownHair, effectiveHairColor, 6, false);
  } else if (hair === 'slick_back') {
    const slick = () => {
      ctx.beginPath();
      ctx.arc(0, -8, headRx + 3, Math.PI * 1.05, Math.PI * 1.95);
      ctx.quadraticCurveTo(0, -headRy * 0.68, -headRx * 0.92, -12);
      ctx.closePath();
    };
    fillAndInk(ctx, slick, effectiveHairColor, 6, false);
  }
  drawCustomPartSpec(ctx, hair, 'front');

  // Vector 2D Pro v5 Hats (`spec.hat`: crown, wizard_hat, straw_hat, chef_toque, beret, hood_cloak, hard_hat, cap, headset)
  const hat = spec.hat || 'none';
  if (hat === 'crown') {
    const cPath = () => {
      ctx.beginPath();
      ctx.moveTo(-42, -headRy + 6);
      ctx.lineTo(-48, -headRy - 34);
      ctx.lineTo(-18, -headRy - 12);
      ctx.lineTo(0, -headRy - 44);
      ctx.lineTo(18, -headRy - 12);
      ctx.lineTo(48, -headRy - 34);
      ctx.lineTo(42, -headRy + 6);
      ctx.closePath();
    };
    fillAndInk(ctx, cPath, '#fbbf24', 6, true);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(0, -headRy - 8, 7, 0, Math.PI * 2);
    ctx.fill();
  } else if (hat === 'wizard_hat') {
    const brim = () => {
      ctx.beginPath();
      ctx.ellipse(0, -headRy + 12, headRx * 1.28, 16, 0, 0, Math.PI * 2);
    };
    fillAndInk(ctx, brim, '#312e81', 6, false);
    const cone = () => {
      ctx.beginPath();
      ctx.moveTo(-headRx * 0.72, -headRy + 10);
      ctx.quadraticCurveTo(-8, -headRy - 82, 24, -headRy - 92);
      ctx.quadraticCurveTo(22, -headRy - 30, headRx * 0.72, -headRy + 10);
      ctx.closePath();
    };
    fillAndInk(ctx, cone, '#4338ca', 6.5, true);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-headRx * 0.56, -headRy - 2, headRx * 1.12, 12);
  } else if (hat === 'straw_hat') {
    const brim = () => {
      ctx.beginPath();
      ctx.ellipse(0, -headRy + 14, headRx * 1.38, 18, 0, 0, Math.PI * 2);
    };
    fillAndInk(ctx, brim, '#fcd34d', 6, false);
    const dome = () => {
      ctx.beginPath();
      ctx.arc(0, -headRy + 12, headRx * 0.74, Math.PI, 0);
      ctx.closePath();
    };
    fillAndInk(ctx, dome, '#fde68a', 6, true);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-headRx * 0.7, -headRy + 1, headRx * 1.4, 11);
  } else if (hat === 'chef_toque') {
    const puff = () => {
      ctx.beginPath();
      ctx.arc(-28, -headRy - 32, 26, 0, Math.PI * 2);
      ctx.arc(0, -headRy - 42, 30, 0, Math.PI * 2);
      ctx.arc(28, -headRy - 32, 26, 0, Math.PI * 2);
      ctx.rect(-46, -headRy - 28, 92, 38);
    };
    fillAndInk(ctx, puff, '#f8fafc', 6, true);
  } else if (hat === 'beret') {
    const beret = () => {
      ctx.beginPath();
      ctx.ellipse(-6, -headRy + 4, headRx * 0.92, 24, -0.18, 0, Math.PI * 2);
    };
    fillAndInk(ctx, beret, spec.capColor || '#be123c', 6, true);
  } else if (hat === 'hood_cloak') {
    const hood = () => {
      ctx.beginPath();
      ctx.arc(0, -2, headRx + 14, Math.PI * 0.84, Math.PI * 2.16);
      ctx.quadraticCurveTo(headRx + 16, 44, headRx * 0.7, 56);
      ctx.lineTo(headRx * 0.85, -8);
      ctx.arc(0, -2, headRx - 2, Math.PI * 1.92, Math.PI * 1.08, true);
      ctx.lineTo(-headRx * 0.7, 56);
      ctx.quadraticCurveTo(-headRx - 16, 44, -headRx - 14, -2);
      ctx.closePath();
    };
    fillAndInk(ctx, hood, spec.capColor || '#475569', 6.5, false);
  }
  drawCustomPartSpec(ctx, hat, 'front');

  // Beanie hat (original casual look)
  if (spec.hasBeanie) {
    const bColor = spec.capColor || '#64748b';
    const bPath = () => {
      ctx.beginPath();
      ctx.arc(0, -24, headRx * 0.96, Math.PI, 0);
      ctx.quadraticCurveTo(0, -18, -headRx * 0.96, -24);
      ctx.closePath();
    };
    const bGrad = ctx.createLinearGradient(-30, -headRy, 30, -20);
    bGrad.addColorStop(0, shiftHex(bColor, 32));
    bGrad.addColorStop(1, shiftHex(bColor, -18));
    fillAndInk(ctx, bPath, bGrad, 6.5, true);
    // Ribbed cuff
    const cuff = () => {
      ctx.beginPath();
      ctx.roundRect(-headRx * 0.98, -36, headRx * 1.96, 18, 9);
    };
    fillAndInk(ctx, cuff, shiftHex(bColor, -12), 5.5, false);
  }

  // Backward baseball cap
  if (spec.hasBackwardCap) {
    const cColor = spec.capColor || '#991b1b';
    const cPath = () => {
      ctx.beginPath();
      ctx.arc(0, -22, headRx * 0.94, Math.PI, 0);
      ctx.quadraticCurveTo(0, -14, -headRx * 0.94, -22);
      ctx.closePath();
    };
    fillAndInk(ctx, cPath, cColor, 6.5, true);
    // Rear brim sticking out to the right/left
    const rearBrim = () => {
      ctx.beginPath();
      ctx.roundRect(headRx * 0.45, -34, 48, 12, 6);
    };
    fillAndInk(ctx, rearBrim, shiftHex(cColor, -22), 5.5, false);
  }

  // Headphones over ears
  if (spec.hasHeadset || spec.hat === 'headset') {
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(0, -4, headRx + 8, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();
    for (const side of [-1, 1]) {
      const ear = () => {
        ctx.beginPath();
        ctx.roundRect(side * (headRx - 4) - 10, -20, 20, 40, 9);
      };
      fillAndInk(ctx, ear, '#f43f5e', 5, true);
    }
  }

  // Gold hoop earrings
  if (spec.hasEarrings) {
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * (headRx - 2), 18, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Uniform Cap
  if (spec.hasCap || spec.hat === 'cap') {
    const capColor = spec.capColor || '#1e3a8a';
    const capPath = () => {
      ctx.beginPath();
      ctx.arc(0, -24, headRx * 0.95, Math.PI, 0);
      ctx.quadraticCurveTo(0, -14, -headRx * 0.95, -24);
      ctx.closePath();
    };
    const capGrad = ctx.createLinearGradient(-30, -headRy, 30, -20);
    capGrad.addColorStop(0, shiftHex(capColor, 36));
    capGrad.addColorStop(1, capColor);
    fillAndInk(ctx, capPath, capGrad, 7, true);

    // Cap badge & brim
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, -52, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const brimPath = () => {
      ctx.beginPath();
      ctx.ellipse(0, -24, headRx * 0.94, 13, 0, 0, Math.PI);
      ctx.quadraticCurveTo(0, -30, -headRx * 0.94, -24);
      ctx.closePath();
    };
    fillAndInk(ctx, brimPath, shiftHex(capColor, -18), 6, false);
  }

  // Construction / Traffic Engineer Hard Hat
  if (spec.hasHardHat || spec.hat === 'hard_hat') {
    const hhColor = spec.capColor || '#facc15';
    const domePath = () => {
      ctx.beginPath();
      ctx.arc(0, -22, headRx * 0.98, Math.PI, 0);
      ctx.closePath();
    };
    const hhGrad = ctx.createLinearGradient(-35, -headRy - 20, 35, -20);
    hhGrad.addColorStop(0, shiftHex(hhColor, 40));
    hhGrad.addColorStop(1, shiftHex(hhColor, -20));
    fillAndInk(ctx, domePath, hhGrad, 6.5, true);
    // Center ridge + front safety brim
    const ridgePath = () => {
      ctx.beginPath();
      ctx.roundRect(-10, -headRy - 28, 20, 44, 8);
    };
    fillAndInk(ctx, ridgePath, shiftHex(hhColor, 20), 5, false);
    const visorPath = () => {
      ctx.beginPath();
      ctx.roundRect(-headRx * 1.05, -28, headRx * 2.1, 14, 7);
    };
    fillAndInk(ctx, visorPath, shiftHex(hhColor, -24), 5.5, false);
  }

  // Vintage Aviator Goggles perched on forehead
  if (spec.hasAviatorGoggles) {
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-headRx * 0.96, -34);
    ctx.lineTo(headRx * 0.96, -34);
    ctx.stroke();
    for (const gx of [-22, 22]) {
      const gog = () => {
        ctx.beginPath();
        ctx.roundRect(gx - 18, -48, 36, 26, 10);
      };
      fillAndInk(ctx, gog, '#7dd3fc', 5.5, true);
      ctx.strokeStyle = '#d97706';
      ctx.lineWidth = 5;
      gog();
      ctx.stroke();
    }
  }

  // Facial coordinates
  const fx = facing * 10;
  const fy = state.lookUp ? -6.5 : 0;
  const eyeY = -4;

  // Blush cheeks (happy / cute)
  if (emotion === 'happy' || emotion === 'smug') {
    ctx.fillStyle = 'rgba(244, 114, 182, 0.36)';
    for (const bx of [-36 + fx, 36 + fx]) {
      ctx.beginPath();
      ctx.ellipse(bx, eyeY + 20, 12, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Eyes & Thick Expressive B6+ Eyebrows (respects eyeStyle + browStyle + emotion!)
  for (const side of [-1, 1]) {
    const ex = side * 24 + fx;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = inkStyle === 'bold_meme' ? 5.6 : 5;
    ctx.lineCap = 'round';

    if (blink) {
      ctx.beginPath();
      ctx.moveTo(ex - 12, eyeY);
      ctx.lineTo(ex + 12, eyeY);
      ctx.stroke();
    } else if (emotion === 'happy') {
      // Cheerful upward arc eye
      ctx.lineWidth = 5.8;
      ctx.beginPath();
      ctx.arc(ex, eyeY + 5, 11, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else if (emotion === 'angry') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 2, 12, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(ex + facing * 2, eyeY + 3, 4.4, 0, Math.PI * 2);
      ctx.fill();
    } else if (emotion === 'shock') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 15.5, 17.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(ex + facing * 2, eyeY + fy, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (state.lookUp && emotion === 'normal') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 13, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(ex + facing * 2, eyeY - 6, 5.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (emotion === 'smug' || emotion === 'worried') {
      // Half-lidded expressive meme eye
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 13.5, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = sk1;
      ctx.beginPath();
      ctx.rect(ex - 15, eyeY - 14, 30, 13);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(ex - 14, eyeY - 1);
      ctx.lineTo(ex + 14, eyeY - 1 + (emotion === 'smug' ? side * -2 : 0));
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(ex + facing * 2 + (emotion === 'smug' ? 2 : 0), eyeY + 3.5, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Normal / Curious state differentiated by `eyeStyle` (B6+ Expressive Grammar!)
      if (eyeStyle === 'heavy_lid_smug') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY + 1, 13.5, 11.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = sk1;
        ctx.beginPath();
        ctx.rect(ex - 15, eyeY - 13, 30, 12);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(ex - 14, eyeY - 1);
        ctx.lineTo(ex + 14, eyeY - 1 + side * -1.8);
        ctx.stroke();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(ex + facing * 2 + 1.5, eyeY + 3.5 + fy, 4.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (eyeStyle === 'wide_curious') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 13.5, 14.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(ex + facing * 2.5, eyeY + 1 + fy, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + facing * 2.5 - 2, eyeY - 1.5 + fy, 2.1, 0, Math.PI * 2);
        ctx.fill();
      } else if (eyeStyle === 'sharp_focused') {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(ex - 13, eyeY - 5 + side * -2);
        ctx.lineTo(ex + 13, eyeY - 5 + side * 2);
        ctx.quadraticCurveTo(ex + 12, eyeY + 10, ex, eyeY + 10);
        ctx.quadraticCurveTo(ex - 12, eyeY + 10, ex - 13, eyeY - 5 + side * -2);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(ex + facing * 2, eyeY + 2 + fy, 4.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (eyeStyle === 'tired_deadpan') {
        // Deadpan flat upper lid + subtle under-eye bag line
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY + 1, 13, 10, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = sk1;
        ctx.fillRect(ex - 14, eyeY - 11, 28, 10);
        ctx.beginPath();
        ctx.moveTo(ex - 14, eyeY - 1);
        ctx.lineTo(ex + 14, eyeY - 1);
        ctx.stroke();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(ex + facing * 2, eyeY + 3.5 + fy, 3.8, 0, Math.PI * 2);
        ctx.fill();
        // Subtle tired bag arc under eye
        ctx.strokeStyle = 'rgba(71, 85, 105, 0.55)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(ex, eyeY + 9, 9, 0.2, Math.PI - 0.2);
        ctx.stroke();
      } else if (eyeStyle === 'expressive_oval') {
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.ellipse(ex + facing * 2, eyeY + 1 + fy, 6.8, 10.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + facing * 2 - 2, eyeY - 3 + fy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // dot_classic
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(ex + facing * 2, eyeY + 1 + fy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + facing * 2 - 2.2, eyeY - 1.5 + fy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Thick visible eyebrows (side = -1 left eye, +1 right eye) with B6+ asymmetry support!
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = browStyle === 'thick_stern' ? 7.2 : 5.8;
    ctx.beginPath();
    if (emotion === 'shock') {
      ctx.moveTo(ex - 12, eyeY - 22);
      ctx.quadraticCurveTo(ex, eyeY - 30, ex + 12, eyeY - 22);
    } else if (emotion === 'angry') {
      ctx.moveTo(ex + side * 14, eyeY - 22);
      ctx.lineTo(ex - side * 14, eyeY - 9);
    } else if (emotion === 'worried') {
      ctx.moveTo(ex + side * 12, eyeY - 11);
      ctx.lineTo(ex - side * 12, eyeY - 22);
    } else if (emotion === 'smug' || browStyle === 'asymmetric_meme') {
      // Iconic B6 asymmetric cocked meme brow (one arched high, one skeptical flat!)
      if (side === 1) {
        ctx.moveTo(ex - 12, eyeY - 19);
        ctx.quadraticCurveTo(ex, eyeY - 28, ex + 12, eyeY - 20);
      } else {
        ctx.moveTo(ex - 13, eyeY - 14);
        ctx.lineTo(ex + 12, eyeY - 16);
      }
    } else if (browStyle === 'flat_deadpan') {
      ctx.moveTo(ex - 13, eyeY - 14);
      ctx.lineTo(ex + 13, eyeY - 14);
    } else if (browStyle === 'arched_curious') {
      ctx.moveTo(ex - 12, eyeY - 17);
      ctx.quadraticCurveTo(ex, eyeY - 25, ex + 12, eyeY - 17);
    } else if (browStyle === 'thick_stern') {
      ctx.moveTo(ex + side * 13, eyeY - 18);
      ctx.lineTo(ex - side * 13, eyeY - 13);
    } else {
      ctx.moveTo(ex - 11, eyeY - 16);
      ctx.quadraticCurveTo(ex, eyeY - 19, ex + 11, eyeY - 16);
    }
    ctx.stroke();
  }

  // Sweat drop for worried
  if (emotion === 'worried') {
    ctx.fillStyle = '#60a5fa';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(headRx - 18, -32);
    ctx.quadraticCurveTo(headRx - 10, -18, headRx - 18, -14);
    ctx.quadraticCurveTo(headRx - 26, -18, headRx - 18, -32);
    ctx.fill();
    ctx.stroke();
  }

  // Glasses / Round Glasses / Square Glasses / Monocle
  if (spec.hasGlasses || spec.hat === 'glasses' || spec.hat === 'round_glasses' || spec.hat === 'square_glasses') {
    const isSquare = spec.hat === 'square_glasses';
    const frameColor = spec.glassesColor || '#111827';
    // Translucent lens fill + crisp diagonal highlight glint
    for (const gx of [-24 + fx, 24 + fx]) {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.28)';
      ctx.beginPath();
      if (isSquare) {
        ctx.roundRect(gx - 18, eyeY - 13, 36, 28, 7);
      } else {
        ctx.arc(gx, eyeY + 1, 17, 0, Math.PI * 2);
      }
      ctx.fill();
      // Subtle specular glint
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(gx - 8, eyeY - 7);
      ctx.lineTo(gx - 2, eyeY - 1);
      ctx.stroke();
      // Bold ink frame
      ctx.strokeStyle = frameColor;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      if (isSquare) {
        ctx.roundRect(gx - 18, eyeY - 13, 36, 28, 7);
      } else {
        ctx.arc(gx, eyeY + 1, 17, 0, Math.PI * 2);
      }
      ctx.stroke();
    }
    // Bridge + side temple arms
    ctx.strokeStyle = frameColor;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-7 + fx, eyeY + 1);
    ctx.lineTo(7 + fx, eyeY + 1);
    ctx.moveTo(-41 + fx, eyeY - 1);
    ctx.lineTo(-headRx + 4, eyeY - 4);
    ctx.moveTo(41 + fx, eyeY - 1);
    ctx.lineTo(headRx - 4, eyeY - 4);
    ctx.stroke();
  } else if (spec.hat === 'monocle') {
    ctx.fillStyle = 'rgba(254, 243, 199, 0.24)';
    ctx.beginPath();
    ctx.arc(24 + fx, eyeY + 1, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(24 + fx, eyeY + 1, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(41 + fx, eyeY + 4);
    ctx.quadraticCurveTo(48 + fx, eyeY + 34, 34 + fx, eyeY + 58);
    ctx.stroke();
  }

  // Mustache / Handlebar / Goatee / Chinstrap / Full Beard / Long Silver Beard (NEVER occludes lip-sync mouth!)
  const my = 32;
  if (spec.facialHair === 'mustache') {
    ctx.fillStyle = effectiveHairColor;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(-10 + fx, my - 13, 13, 6, -0.22, 0, Math.PI * 2);
    ctx.ellipse(10 + fx, my - 13, 13, 6, 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (spec.facialHair === 'handlebar') {
    ctx.fillStyle = effectiveHairColor;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(fx, my - 14);
      ctx.quadraticCurveTo(fx + s * 16, my - 18, fx + s * 28, my - 12);
      ctx.quadraticCurveTo(fx + s * 32, my - 18, fx + s * 24, my - 22);
      ctx.quadraticCurveTo(fx + s * 26, my - 8, fx + s * 14, my - 8);
      ctx.quadraticCurveTo(fx + s * 5, my - 8, fx, my - 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (spec.facialHair === 'goatee') {
    ctx.fillStyle = effectiveHairColor;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(fx, my + 22, 14, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (spec.facialHair === 'chinstrap') {
    // Jawline-hugging beard that stays completely clear of the mouth area
    const csPath = () => {
      ctx.beginPath();
      ctx.moveTo(-headRx * 0.78, 10);
      ctx.quadraticCurveTo(-headRx * 0.68, my + 38, fx, my + 44);
      ctx.quadraticCurveTo(headRx * 0.68, my + 38, headRx * 0.78, 10);
      ctx.lineTo(headRx * 0.64, 14);
      ctx.quadraticCurveTo(headRx * 0.52, my + 24, fx, my + 28);
      ctx.quadraticCurveTo(-headRx * 0.52, my + 24, -headRx * 0.64, 14);
      ctx.closePath();
    };
    fillAndInk(ctx, csPath, effectiveHairColor, 4.5, false);
  } else if (spec.facialHair === 'full_beard' || spec.facialHair === 'long_silver_beard') {
    const bCol = spec.facialHair === 'long_silver_beard' ? '#e2e8f0' : effectiveHairColor;
    const bLen = spec.facialHair === 'long_silver_beard' ? 76 : 44;
    const bPath = () => {
      ctx.beginPath();
      ctx.moveTo(-headRx * 0.72, 14);
      ctx.quadraticCurveTo(-headRx * 0.65, my + bLen * 0.65, fx, my + bLen);
      ctx.quadraticCurveTo(headRx * 0.65, my + bLen * 0.65, headRx * 0.72, 14);
      ctx.quadraticCurveTo(fx, my - 4, -headRx * 0.72, 14);
      ctx.closePath();
    };
    fillAndInk(ctx, bPath, bCol, 5.5, false);
    // Clean skin-toned mouth opening clearance so lip-sync mouth always reads sharply!
    ctx.fillStyle = sk1;
    ctx.beginPath();
    ctx.ellipse(fx, my + 2, 22, 15, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  drawCustomPartSpec(ctx, spec.facialHair, 'front');

  // Mouth (emotion preset or speech lip-sync override; happy uses cheerful closed grin unless speaking!)
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4.8;
  const activeMouth = mouthState !== null ? mouthState : emotion === 'shock' ? 3 : 0;

  if (activeMouth === 0) {
    ctx.beginPath();
    if (emotion === 'smug') {
      ctx.moveTo(-14 + fx, my);
      ctx.quadraticCurveTo(4 + fx, my + 10, 18 + fx, my - 5);
    } else if (emotion === 'worried' || emotion === 'angry') {
      ctx.moveTo(-14 + fx, my + 4);
      ctx.quadraticCurveTo(fx, my - 6, 14 + fx, my + 4);
    } else if (emotion === 'happy') {
      ctx.moveTo(-15 + fx, my - 2);
      ctx.quadraticCurveTo(fx, my + 14, 15 + fx, my - 2);
    } else {
      ctx.moveTo(-12 + fx, my);
      ctx.lineTo(12 + fx, my);
    }
    ctx.stroke();
  } else if (activeMouth === 1) {
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.arc(fx, my, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const rx = activeMouth === 3 ? 16 : 15;
    const ry = activeMouth === 3 ? 14 : 10;
    ctx.fillStyle = '#7f1d1d';
    ctx.beginPath();
    ctx.ellipse(fx, my + 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    // Cute tongue inside wide mouth
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.ellipse(fx, my + ry * 0.55, rx * 0.6, ry * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.beginPath();
    ctx.ellipse(fx, my + 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

/** Draw complete 2D bean-bodied character onto a 512x512 (or custom) canvas context. */
export function drawFullCharacter(ctx, spec, state, cx = 256, cy = 276, scale = 1) {
  const {
    emotion = 'normal',
    mouthState = null,
    blink = false,
    bobY = 0,
    armPose = 'idle',
    armPhase = 0,
    facing = 0,
  } = state;

  const bodyType = spec.bodyType || 'normal';
  const torsoW = bodyType === 'chubby' ? 114 : bodyType === 'slim' ? 76 : 92;
  const torsoH = bodyType === 'tall' ? 116 : bodyType === 'short' ? 88 : 102;
  const legLen = bodyType === 'tall' ? 128 : bodyType === 'short' ? 92 : 112;
  const baseColor = spec.color || '#2563eb';
  const isSitting = armPose === 'sit_type' || armPose === 'sit_chill';
  // Foot baseline alignment when anchorFeet is true (keeps feet at exact bottom of texture!)
  const feetY = torsoH - 8 + (isSitting ? legLen * 0.65 + 2 : legLen + 2);
  const effectiveCy = state.anchorFeet ? cy - feetY * scale : cy;

  ctx.save();
  ctx.translate(cx, effectiveCy + bobY);
  ctx.scale(scale, scale);

  // Legs with slight curve & shoe feet (or seated bent legs for sit_* poses; or 1930s Rubber Hose elastic S-curves for A7!)
  const isRubberHose = Boolean(spec.rubberHose);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = isRubberHose ? 11.5 : 8.5;
  ctx.lineCap = 'round';
  const hipY = torsoH - 8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    if (isSitting) {
      // Bent thigh forward then calf down to floor
      const kneeX = side * torsoW * 0.28 + (facing || 1) * 28;
      const kneeY = hipY + 14;
      ctx.moveTo(side * torsoW * 0.22, hipY);
      ctx.lineTo(kneeX, kneeY);
      ctx.lineTo(kneeX + (facing || 1) * 4, hipY + legLen * 0.65);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(kneeX + (facing || 1) * 4, hipY + legLen * 0.65);
      ctx.lineTo(kneeX + (facing || 1) * 16, hipY + legLen * 0.65 + 2);
      ctx.stroke();
    } else if (isRubberHose) {
      const bounce = Math.sin((state.t || 0) * 8 + side) * 14;
      const stride = armPose === 'walk' ? armPhase * 34 * side : bounce * 0.5;
      const footX = side * torsoW * 0.28 + stride;
      const footY = hipY + legLen - (armPose === 'walk' ? Math.max(0, armPhase * side) * 14 : Math.abs(bounce) * 0.35);
      ctx.moveTo(side * torsoW * 0.2, hipY);
      ctx.bezierCurveTo(
        side * torsoW * 0.52 + stride * 0.4,
        hipY + legLen * 0.34,
        side * torsoW * 0.08 + stride * 0.7,
        hipY + legLen * 0.72,
        footX,
        footY,
      );
      ctx.stroke();
      // Classic 1930s oversized rounded cartoon shoe
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.ellipse(footX + side * 10, footY + 4, 18, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (armPose === 'walk') {
      // Animated walking stride driven cleanly by armPhase (-1..+1)
      const stride = armPhase * 32 * side;
      const footY = hipY + legLen - Math.max(0, armPhase * side) * 10;
      ctx.moveTo(side * torsoW * 0.2, hipY);
      ctx.quadraticCurveTo(side * torsoW * 0.22 + stride * 0.5, hipY + legLen * 0.52, side * torsoW * 0.24 + stride, footY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(side * torsoW * 0.24 + stride, footY);
      ctx.lineTo(side * torsoW * 0.34 + stride, footY + 2);
      ctx.stroke();
    } else {
      ctx.moveTo(side * torsoW * 0.22, hipY);
      ctx.quadraticCurveTo(side * torsoW * 0.26, hipY + legLen * 0.55, side * torsoW * 0.28, hipY + legLen);
      ctx.stroke();
      // Tiny rounded shoe nub
      ctx.beginPath();
      ctx.moveTo(side * torsoW * 0.28, hipY + legLen);
      ctx.lineTo(side * torsoW * 0.36, hipY + legLen + 2);
      ctx.stroke();
    }
  }

  // Arms behind/beside bean torso
  const shX = torsoW * 0.42;
  const shY = 24;
  ctx.beginPath();
  if (armPose === 'shock_up') {
    ctx.moveTo(-shX, shY);
    ctx.quadraticCurveTo(-shX - 38, -14, -shX - 24, -56 + armPhase * 8);
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(shX + 38, -14, shX + 24, -56 - armPhase * 8);
  } else if (armPose === 'type_laptop' || armPose === 'sit_type') {
    ctx.moveTo(-shX, shY);
    ctx.quadraticCurveTo(-shX - 20, shY + 32, -16, shY + 42 + armPhase * 5);
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(shX + 20, shY + 32, 16, shY + 42 - armPhase * 5);
  } else if (armPose === 'point_up') {
    const dir = facing < 0 ? -1 : 1;
    // Extend outward clear of wide hair silhouettes (e.g. bob_clip) then point sharply skyward
    ctx.moveTo(dir * shX, shY);
    ctx.quadraticCurveTo(dir * (shX + 64), -10, dir * (shX + 74), -142 + armPhase * 5);
    // Resting opposite arm at side
    ctx.moveTo(-dir * shX, shY);
    ctx.quadraticCurveTo(-dir * (shX + 28), shY + 36, -dir * (shX + 18), shY + 72);
  } else if (armPose === 'gesture') {
    ctx.moveTo(-shX, shY);
    ctx.quadraticCurveTo(-shX - 40, shY + 18 - armPhase * 16, -shX - 52, shY + 46 - armPhase * 28);
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(shX + 42, shY - 10 + armPhase * 14, shX + 48, shY - 46 + armPhase * 18);
  } else if (armPose === 'walk') {
    const swing = armPhase * 26;
    ctx.moveTo(-shX, shY);
    ctx.quadraticCurveTo(-shX - 24 - swing * 0.4, shY + 34, -shX - 18 - swing, shY + 68);
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(shX + 24 - swing * 0.4, shY + 34, shX + 18 - swing, shY + 68);
  } else if (isRubberHose) {
    const wave = Math.sin((state.t || 0) * 7.5) * 18 + armPhase * 14;
    const lx = -shX - 38;
    const ly = shY + 62 + wave * 0.4;
    const rx = shX + 38;
    const ry = shY + 62 - wave * 0.4;
    ctx.moveTo(-shX, shY);
    ctx.bezierCurveTo(-shX - 46, shY + 8 - wave * 0.5, -shX - 10, shY + 52 + wave * 0.5, lx, ly);
    ctx.moveTo(shX, shY);
    ctx.bezierCurveTo(shX + 46, shY + 8 + wave * 0.5, shX + 10, shY + 52 - wave * 0.5, rx, ry);
    ctx.stroke();
    // Classic 1930s white cartoon gloves
    for (const [gx, gy] of [[lx, ly], [rx, ry]]) {
      ctx.fillStyle = '#fffbeb';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(gx, gy, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
  } else {
    ctx.moveTo(-shX, shY);
    ctx.quadraticCurveTo(-shX - 28, shY + 38, -shX - 18, shY + 76);
    ctx.moveTo(shX, shY);
    ctx.quadraticCurveTo(shX + 28, shY + 38, shX + 18, shY + 76);
  }
  ctx.stroke();

  // Bean / Pear Torso ("thân hạt đậu") with 3D gradient, rim light & subtle fabric lines
  const beanPath = () => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(torsoW * 0.42, 0, torsoW * 0.56, torsoH * 0.48, torsoW * 0.5, torsoH * 0.82);
    ctx.quadraticCurveTo(torsoW * 0.46, torsoH, 0, torsoH);
    ctx.quadraticCurveTo(-torsoW * 0.46, torsoH, -torsoW * 0.5, torsoH * 0.82);
    ctx.bezierCurveTo(-torsoW * 0.56, torsoH * 0.48, -torsoW * 0.42, 0, 0, 0);
    ctx.closePath();
  };

  const torsoGrad = ctx.createRadialGradient(-torsoW * 0.22, torsoH * 0.25, 8, 6, torsoH * 0.55, torsoH);
  torsoGrad.addColorStop(0, shiftHex(baseColor, 34));
  torsoGrad.addColorStop(0.55, baseColor);
  torsoGrad.addColorStop(1, shiftHex(baseColor, -42));

  fillAndInk(ctx, beanPath, torsoGrad, 7.5, true);

  // Subtle fabric texture ("vân vải") + outfit details clipped inside bean
  ctx.save();
  beanPath();
  ctx.clip();

  // Fabric weave subtle lines
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for (let gx = -torsoW * 0.45; gx <= torsoW * 0.45; gx += 10) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, torsoH);
    ctx.stroke();
  }

  const outfit = spec.outfit || 'tshirt';
  if (outfit === 'suit_tie') {
    // Crisp white V-collar + tailored jacket lapels + red tie
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-22, 4);
    ctx.lineTo(22, 4);
    ctx.lineTo(0, 44);
    ctx.closePath();
    ctx.fill();
    // Jacket lapels
    ctx.fillStyle = shiftHex(baseColor, -26);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 22, 4);
      ctx.lineTo(s * 34, 20);
      ctx.lineTo(s * 22, 30);
      ctx.lineTo(0, 44);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 12);
    ctx.lineTo(-8, 56);
    ctx.lineTo(0, 68);
    ctx.lineTo(8, 56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Pocket square & jacket buttons
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(16, 48, 14, 6);
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 78, 4, 0, Math.PI * 2);
    ctx.arc(0, 91, 4, 0, Math.PI * 2);
    ctx.fill();
  } else if (outfit === 'hoodie') {
    // Kangaroo pocket + drawstrings
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.28, torsoH * 0.56, torsoW * 0.56, torsoH * 0.26, 8);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-12, 16);
    ctx.lineTo(-14, 46);
    ctx.moveTo(12, 16);
    ctx.lineTo(14, 46);
    ctx.stroke();
  } else if (outfit === 'apron') {
    // Cafe leather apron over shirt
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.34, 24, torsoW * 0.68, torsoH - 20, 12);
    ctx.fill();
    ctx.stroke();
    // Apron pocket
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.roundRect(-torsoW * 0.2, 54, torsoW * 0.4, 24, 6);
    ctx.fill();
    ctx.stroke();
  } else if (outfit === 'polo_lanyard') {
    // Office polo stripes + ID lanyard
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(-torsoW * 0.52, torsoH * 0.48, torsoW * 1.04, 14);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-14, 4);
    ctx.lineTo(0, 56);
    ctx.lineTo(14, 4);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.fillRect(-10, 54, 20, 24);
    ctx.strokeRect(-10, 54, 20, 24);
  } else if (outfit === 'bomber') {
    // Zipper & collar bomber jacket
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, torsoH);
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-torsoW * 0.52, torsoH - 14, torsoW * 1.04, 14);
  } else if (outfit === 'sweater') {
    // Ribbed turtleneck collar + waist hem
    ctx.fillStyle = shiftHex(baseColor, -20);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.roundRect(-24, 0, 48, 18, 6);
    ctx.fill();
    ctx.stroke();
  } else if (outfit === 'uniform') {
    // Pocket + gold badge + belt
    ctx.fillStyle = shiftHex(baseColor, -24);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    ctx.fillRect(-26, 26, 18, 18);
    ctx.strokeRect(-26, 26, 18, 18);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(18, 34, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-torsoW * 0.55, torsoH * 0.78, torsoW * 1.1, 14);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-10, torsoH * 0.78, 20, 14);
  } else if (outfit === 'safety_vest') {
    // High-visibility engineer vest with reflective neon bands
    ctx.fillStyle = '#facc15';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.fillRect(-torsoW * 0.36, 4, torsoW * 0.72, torsoH - 12);
    ctx.strokeRect(-torsoW * 0.36, 4, torsoW * 0.72, torsoH - 12);
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-torsoW * 0.36, torsoH * 0.45, torsoW * 0.72, 11);
    ctx.fillRect(-torsoW * 0.36, torsoH * 0.7, torsoW * 0.72, 11);
  } else if (outfit === 'cardigan') {
    ctx.fillStyle = '#f5f5f4';
    ctx.beginPath();
    ctx.moveTo(-18, 4);
    ctx.lineTo(18, 4);
    ctx.lineTo(0, 56);
    ctx.closePath();
    ctx.fill();
  } else if (outfit === 'lab_coat') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-torsoW * 0.55, 0, torsoW * 1.1, torsoH);
    ctx.fillStyle = baseColor;
    ctx.beginPath();
    ctx.moveTo(-18, 2); ctx.lineTo(18, 2); ctx.lineTo(0, 48); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 46); ctx.lineTo(0, torsoH);
    ctx.stroke();
    ctx.strokeRect(-torsoW * 0.36, 56, 22, 22);
  } else if (outfit === 'peasant_vest') {
    // Cream tunic + brown laced vest + leather belt
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(-torsoW * 0.55, 0, torsoW * 1.1, torsoH);
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.fillRect(-torsoW * 0.44, 6, torsoW * 0.32, torsoH - 22);
    ctx.fillRect(torsoW * 0.12, 6, torsoW * 0.32, torsoH - 22);
    ctx.fillStyle = '#451a03';
    ctx.fillRect(-torsoW * 0.55, torsoH * 0.72, torsoW * 1.1, 14);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-10, torsoH * 0.72, 20, 14);
  } else if (outfit === 'merchant_cloak' || outfit === 'royal_robe') {
    const trim = outfit === 'royal_robe' ? '#fbbf24' : '#d97706';
    ctx.fillStyle = shiftHex(baseColor, -26);
    ctx.fillRect(-torsoW * 0.55, 0, torsoW * 1.1, torsoH);
    ctx.fillStyle = trim;
    ctx.fillRect(-12, 0, 24, torsoH);
    ctx.fillRect(-torsoW * 0.55, 4, torsoW * 1.1, 14);
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(0, 16, 9, 0, Math.PI * 2);
    ctx.fill();
  } else if (outfit === 'giant_tunic') {
    // Rugged burlap tunic + diagonal leather strap + buckle
    ctx.fillStyle = '#7c2d12';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-torsoW * 0.5, 10);
    ctx.lineTo(-torsoW * 0.3, 4);
    ctx.lineTo(torsoW * 0.5, torsoH * 0.82);
    ctx.lineTo(torsoW * 0.32, torsoH * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3f2c1f';
    ctx.fillRect(-torsoW * 0.55, torsoH * 0.74, torsoW * 1.1, 16);
  } else if (outfit === 'chef_coat') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-torsoW * 0.55, 0, torsoW * 1.1, torsoH);
    ctx.fillStyle = '#1e293b';
    for (const bx of [-12, 12]) {
      for (const by of [28, 48, 68]) {
        ctx.beginPath(); ctx.arc(bx, by, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-20, 4, 40, 12);
  } else if (outfit === 'trench_coat') {
    ctx.fillStyle = '#d6b48c';
    ctx.fillRect(-torsoW * 0.55, 0, torsoW * 1.1, torsoH);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-torsoW * 0.55, torsoH * 0.62, torsoW * 1.1, 12);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(-22, 4); ctx.lineTo(0, 38); ctx.lineTo(22, 4);
    ctx.stroke();
  } else if (outfit === 'dress') {
    ctx.fillStyle = shiftHex(baseColor, 24);
    ctx.fillRect(-torsoW * 0.55, torsoH * 0.56, torsoW * 1.1, 12);
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, 14, 16, 0, Math.PI);
    ctx.fill();
  } else if (outfit === 'ancient_hanfu') {
    // Diagonal crossed Y-collar + silk waist sash
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-28, 2); ctx.lineTo(18, 52);
    ctx.moveTo(28, 2); ctx.lineTo(-10, 44);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(-torsoW * 0.55, torsoH * 0.66, torsoW * 1.1, 16);
  } else if (outfit === 'sport_jersey') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-torsoW * 0.55, 16, torsoW * 1.1, 12);
    ctx.font = '900 34px "Avenir Next", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('10', 0, 68);
  } else if (outfit === 'astronaut') {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-torsoW * 0.55, 0, torsoW * 1.1, torsoH);
    ctx.fillStyle = '#334155';
    ctx.fillRect(-20, 26, 40, 26);
    ctx.fillStyle = '#ef4444';
    ctx.beginPath(); ctx.arc(-8, 39, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#22c55e';
    ctx.beginPath(); ctx.arc(8, 39, 5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1e3a8a';
    ctx.fillRect(-torsoW * 0.55, torsoH * 0.74, torsoW * 1.1, 12);
  }
  drawCustomPartSpec(ctx, outfit, 'front');
  ctx.restore();

  // Crisp colored shoes at feet for Vector 2D Pro v5 (unless sitting)
  if (!isSitting) {
    const shoeY = hipY + legLen;
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4.5;
    for (const side of [-1, 1]) {
      const stride = armPose === 'walk' ? armPhase * 32 * side : 0;
      const sx = side * torsoW * 0.28 + stride + side * 4;
      const sy = armPose === 'walk' ? shoeY - Math.max(0, armPhase * side) * 10 : shoeY;
      ctx.beginPath();
      ctx.ellipse(sx, sy + 2, 16, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Held Item in right hand (`spec.heldItem`: coffee_cup, flask, pouch, axe, book, briefcase, magnifying_glass, sword, wand, megaphone)
  const held = spec.heldItem || 'none';
  if (held && held !== 'none') {
    const hx = shX + 20;
    const hy = shY + 68;
    ctx.save();
    ctx.translate(hx, hy);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4.5;
    if (held === 'coffee_cup') {
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath(); ctx.roundRect(-12, -18, 24, 28, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b45309';
      ctx.fillRect(-10, -8, 20, 10);
    } else if (held === 'flask') {
      ctx.fillStyle = '#34d399';
      ctx.beginPath(); ctx.moveTo(-6, -24); ctx.lineTo(6, -24); ctx.lineTo(18, 12); ctx.lineTo(-18, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (held === 'pouch') {
      ctx.fillStyle = '#d97706';
      ctx.beginPath(); ctx.arc(0, 4, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.font = '900 18px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('$', 0, 10);
    } else if (held === 'axe') {
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(0, 26); ctx.lineTo(0, -34); ctx.stroke();
      ctx.fillStyle = '#cbd5e1'; ctx.strokeStyle = '#111827'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, -32); ctx.quadraticCurveTo(26, -38, 24, -8); ctx.lineTo(0, -14); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (held === 'book') {
      ctx.fillStyle = '#2563eb';
      ctx.beginPath(); ctx.roundRect(-16, -20, 32, 36, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(-10, -14, 20, 6);
    } else if (held === 'briefcase') {
      ctx.fillStyle = '#451a03';
      ctx.beginPath(); ctx.roundRect(-22, -4, 44, 30, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(-5, 6, 10, 6);
    } else if (held === 'magnifying_glass') {
      ctx.beginPath(); ctx.moveTo(0, 18); ctx.lineTo(0, -4); ctx.stroke();
      ctx.fillStyle = '#bae6fd';
      ctx.beginPath(); ctx.arc(0, -22, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (held === 'sword') {
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath(); ctx.moveTo(-6, -4); ctx.lineTo(0, -64); ctx.lineTo(6, -4); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(-16, -6, 32, 8);
    } else if (held === 'wand') {
      ctx.strokeStyle = '#78350f'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(0, 16); ctx.lineTo(14, -36); ctx.stroke();
      ctx.fillStyle = '#fde047';
      ctx.beginPath(); ctx.arc(16, -40, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (held === 'megaphone') {
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(28, -24); ctx.lineTo(28, 12); ctx.lineTo(-8, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      drawCustomPartSpec(ctx, held, 'front');
    }
    ctx.restore();
  }

  // Draw head perched cleanly on top of bean shoulders
  const lookUp = state.lookUp ?? (armPose === 'point_up' || armPose === 'look_up');
  drawCharacterHead(ctx, spec, { emotion, mouthState, blink, facing, lookUp }, 0, -68, 1);

  if (state.emote && state.emote !== 'none') {
    drawEmoteBadge(ctx, state.emote, 82, -148, armPhase);
  }

  ctx.restore();
}

/**
 * Draws a crisp comic emote pop-up badge (`exclaim`, `question`, `sweat`, `bulb`, `anger`, `heart`, `spark`).
 */
export function drawEmoteBadge(ctx, emote, cx, cy, phase = 0) {
  ctx.save();
  ctx.translate(cx, cy + Math.sin(phase * 3) * 6);
  ctx.beginPath();
  ctx.arc(0, 0, 34, 0, Math.PI * 2);
  const bgMap = {
    exclaim: '#ef4444',
    question: '#3b82f6',
    sweat: '#0ea5e9',
    bulb: '#f59e0b',
    anger: '#dc2626',
    heart: '#ec4899',
    spark: '#eab308',
  };
  ctx.fillStyle = bgMap[emote] || '#f59e0b';
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 40px "Avenir Next", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const glyphMap = {
    exclaim: '!',
    question: '?',
    sweat: '💧',
    bulb: '💡',
    anger: '💢',
    heart: '♥',
    spark: '★',
  };
  ctx.fillText(glyphMap[emote] || '!', 0, 2);
  ctx.restore();
}

/**
 * Procedural Vector 2D Pro non-human species renderer (`cat`, `rat`, `dog`, `robot`, `bird`)
 * so non-human cast members (e.g. Schrödinger's Cat!) NEVER render as humans even without AI painting!
 */
function drawSpeciesCharacter(ctx, spec, state, cx, cy) {
  const species = spec.species || 'cat';
  const fur = spec.shirtColor || spec.color || (species === 'cat' ? '#f59e0b' : species === 'rat' ? '#94a3b8' : '#38bdf8');
  const bob = state.bobY || 0;
  const phase = state.armPhase || 0;
  const isTalk = state.mouthState !== null && state.mouthState !== undefined;

  ctx.save();
  ctx.translate(cx, cy - 110 - bob * 1.4);

  if (species === 'cow') {
    // Charming spotted 2D cartoon Dairy Cow with curved horns, pink snout & golden cowbell!
    fillAndInk(ctx, () => { ctx.beginPath(); ctx.ellipse(0, 26, 74, 58, 0, 0, Math.PI * 2); }, '#f8fafc', 7, true);
    // Cow spots
    ctx.fillStyle = '#1e293b';
    ctx.beginPath(); ctx.ellipse(-28, 18, 22, 16, 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(32, 34, 18, 14, -0.4, 0, Math.PI * 2); ctx.fill();
    // 4 Hooves
    for (const lx of [-42, -16, 16, 42]) {
      ctx.strokeStyle = '#111827'; ctx.lineWidth = 13; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(lx, 70); ctx.lineTo(lx, 104); ctx.stroke();
    }
    // Curved horns + ears
    for (const s of [-1, 1]) {
      fillAndInk(ctx, () => { ctx.beginPath(); ctx.ellipse(s * 68, -84, 22, 11, s * 0.3, 0, Math.PI * 2); }, '#f8fafc', 5.5, false);
      fillAndInk(ctx, () => {
        ctx.beginPath();
        ctx.moveTo(s * 30, -110); ctx.quadraticCurveTo(s * 54, -148, s * 42, -158);
        ctx.quadraticCurveTo(s * 30, -138, s * 18, -112); ctx.closePath();
      }, '#fde68a', 5.5, false);
    }
    // Head + pink snout
    fillAndInk(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -68, 62, 54, 0, 0, Math.PI * 2); }, '#f8fafc', 7, true);
    fillAndInk(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -34, 42, 24, 0, 0, Math.PI * 2); }, '#fbcfe8', 6, false);
    ctx.fillStyle = '#111827';
    for (const s of [-1, 1]) {
      ctx.beginPath(); ctx.arc(s * 22, -78, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(s * 14, -36, 5, 4, 0, 0, Math.PI * 2); ctx.fill();
    }
    // Golden cowbell on neck
    fillAndInk(ctx, () => { ctx.beginPath(); ctx.roundRect(-14, -6, 28, 24, 6); }, '#fbbf24', 5, true);
  } else if (species === 'ogre') {
    // Towering 2D cartoon Ogre/Giant with bushy eyebrows, jaw tusks & rugged tunic!
    ctx.scale(1.18, 1.18);
    drawFullCharacter(
      ctx,
      { ...spec, species: 'human', bodyType: 'chubby', outfit: spec.outfit || 'giant_tunic', color: spec.color || '#65a30d' },
      { ...state, anchorFeet: true },
      0,
      106,
      0.92,
    );
  } else if (species === 'bird') {
    // Cute cartoon Bird / Goose with flapping wings & orange beak
    const wingFlap = Math.sin(phase * 5) * 16;
    for (const s of [-1, 1]) {
      fillAndInk(ctx, () => {
        ctx.beginPath();
        ctx.ellipse(s * 64, 10 + wingFlap * 0.5, 34, 18, s * 0.45, 0, Math.PI * 2);
      }, fur, 6, false);
    }
    fillAndInk(ctx, () => { ctx.beginPath(); ctx.ellipse(0, 18, 52, 62, 0, 0, Math.PI * 2); }, fur, 7, true);
    fillAndInk(ctx, () => { ctx.beginPath(); ctx.arc(0, -64, 48, 0, Math.PI * 2); }, fur, 7, true);
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#111827';
      ctx.beginPath(); ctx.arc(s * 18, -72, 7.5, 0, Math.PI * 2); ctx.fill();
    }
    fillAndInk(ctx, () => {
      ctx.beginPath(); ctx.moveTo(-14, -56); ctx.lineTo(14, -56); ctx.lineTo(0, -34); ctx.closePath();
    }, '#f59e0b', 5.5, false);
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 9;
    ctx.beginPath(); ctx.moveTo(-18, 76); ctx.lineTo(-18, 106); ctx.moveTo(18, 76); ctx.lineTo(18, 106); ctx.stroke();
  } else if (species === 'robot') {
    // Stylized rounded sci-fi robot with glowing visor & antenna
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 7;
    // Antenna
    ctx.beginPath();
    ctx.moveTo(0, -135);
    ctx.lineTo(0, -172);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(0, -180, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Body
    fillAndInk(ctx, () => { ctx.beginPath(); ctx.roundRect(-58, -32, 116, 108, 22); }, fur, 7, true);
    // Head
    fillAndInk(ctx, () => { ctx.beginPath(); ctx.roundRect(-66, -136, 132, 96, 26); }, '#e2e8f0', 7, true);
    // Visor
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(-48, -112, 96, 44, 14);
    ctx.fill();
    // Glowing cyan eyes
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(-22, -90, 11, 0, Math.PI * 2);
    ctx.arc(22, -90, 11, 0, Math.PI * 2);
    ctx.fill();
    // Legs
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-26, 76); ctx.lineTo(-26, 106);
    ctx.moveTo(26, 76); ctx.lineTo(26, 106);
    ctx.stroke();
  } else {
    // Expressive cartoon Cat / Dog / Rat with ears, whiskers, tail & paws!
    const tailWag = Math.sin(phase * 4) * 14;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 14;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(48, 48);
    ctx.quadraticCurveTo(96, 18 + tailWag, 86, -34 + tailWag);
    ctx.stroke();
    ctx.strokeStyle = fur;
    ctx.lineWidth = 8;
    ctx.stroke();

    // Sitting/standing cute body
    fillAndInk(ctx, () => { ctx.beginPath(); ctx.ellipse(0, 26, 56, 68, 0, 0, Math.PI * 2); }, fur, 7, true);
    // Soft cream belly patch
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.ellipse(0, 34, 34, 44, 0, 0, Math.PI * 2);
    ctx.fill();

    // Ears
    if (species === 'rat') {
      for (const s of [-1, 1]) {
        fillAndInk(ctx, () => { ctx.beginPath(); ctx.arc(s * 54, -104, 30, 0, Math.PI * 2); }, fur, 6, false);
        ctx.fillStyle = '#fda4af';
        ctx.beginPath();
        ctx.arc(s * 54, -104, 17, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (species === 'dog') {
      // Floppy rounded dog ears (distinct from pointed cat ears!)
      for (const s of [-1, 1]) {
        fillAndInk(ctx, () => {
          ctx.beginPath();
          ctx.ellipse(s * 62, -52, 22, 42, s * 0.22, 0, Math.PI * 2);
        }, shiftHex(fur, -26), 6.5, false);
      }
    } else {
      for (const s of [-1, 1]) {
        fillAndInk(ctx, () => {
          ctx.beginPath();
          ctx.moveTo(s * 18, -110);
          ctx.lineTo(s * 62, -158);
          ctx.lineTo(s * 64, -78);
          ctx.closePath();
        }, fur, 6.5, false);
        ctx.fillStyle = '#fda4af';
        ctx.beginPath();
        ctx.moveTo(s * 28, -106);
        ctx.lineTo(s * 54, -138);
        ctx.lineTo(s * 54, -88);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Head
    fillAndInk(ctx, () => { ctx.beginPath(); ctx.ellipse(0, -68, 66, 58, 0, 0, Math.PI * 2); }, fur, 7, true);

    // Big expressive eyes
    for (const s of [-1, 1]) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(s * 24, -74, 14, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(s * 24 + (state.facing || 0) * 6, -74, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s * 21, -79, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Pink triangle nose + mouth
    ctx.fillStyle = '#fb7185';
    ctx.beginPath();
    ctx.moveTo(-8, -56); ctx.lineTo(8, -56); ctx.lineTo(0, -47); ctx.closePath();
    ctx.fill();

    if (isTalk) {
      ctx.fillStyle = '#991b1b';
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, -34, 12, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#111827';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, -47);
      ctx.quadraticCurveTo(-10, -34, -18, -42);
      ctx.moveTo(0, -47);
      ctx.quadraticCurveTo(10, -34, 18, -42);
      ctx.stroke();
    }

    // Whiskers
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 42, -54); ctx.lineTo(s * 82, -62);
      ctx.moveTo(s * 44, -46); ctx.lineTo(s * 84, -44);
      ctx.stroke();
    }

    // Paws grounded cleanly at bottom
    for (const s of [-1, 1]) {
      fillAndInk(ctx, () => { ctx.beginPath(); ctx.ellipse(s * 26, 92, 18, 13, 0, 0, Math.PI * 2); }, '#fef3c7', 5.5, false);
    }
  }

  if (state.emote && state.emote !== 'none') {
    drawEmoteBadge(ctx, state.emote, 86, -150, phase);
  }
  ctx.restore();
}

/** Creates a Three.js 3D plane rig backed by drawFullCharacter. */
export function createCharacterRig(scene, spec = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const bodyType = spec.bodyType || 'normal';
  const heightScale = bodyType === 'tall' ? 2.18 : bodyType === 'short' ? 1.68 : 1.94;
  const widthScale = bodyType === 'chubby' ? 2.08 : bodyType === 'slim' ? 1.78 : 1.94;

  // Translate plane so local y=0 is the exact bottom edge (feet!), guaranteeing zero floating
  const planeGeo = new THREE.PlaneGeometry(widthScale, heightScale);
  planeGeo.translate(0, heightScale / 2, 0);

  // HD-2D Lit Character Material: reacts naturally to warm/cool scene light while keeping deep crisp ink contrast
  tex.anisotropy = 8;
  const charMat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: '#ffffff',
    emissiveMap: tex,
    emissiveIntensity: 0.16,
    roughness: 0.95,
    metalness: 0.0,
    envMapIntensity: 0.22,
    fog: false,
    transparent: false,
    alphaTest: 0.38,
    side: THREE.DoubleSide,
  });

  const mesh = new THREE.Mesh(planeGeo, charMat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  scene.add(mesh);

  // Soft radial contact-AO anchor under feet (complements real directional sun shadow!)
  const shC = document.createElement('canvas');
  shC.width = 128;
  shC.height = 128;
  const shCtx = shC.getContext('2d');
  const shG = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shG.addColorStop(0, 'rgba(2, 6, 23, 0.42)');
  shG.addColorStop(0.6, 'rgba(2, 6, 23, 0.16)');
  shG.addColorStop(1, 'rgba(2, 6, 23, 0)');
  shCtx.fillStyle = shG;
  shCtx.fillRect(0, 0, 128, 128);
  const shTex = new THREE.CanvasTexture(shC);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.12, 1.12),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  scene.add(shadow);

  let lastKey = '';

  function draw(state) {
    const qBob = Math.round((state.bobY || 0) * 2) / 2;
    const qArm = Math.round((state.armPhase || 0) * 4) / 4;
    const key = `${state.emotion}|${state.mouthState}|${state.blink}|${qBob}|${state.armPose}|${qArm}|${state.facing}|${state.emote || ''}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.clearRect(0, 0, 512, 512);
    if (spec.species && spec.species !== 'human') {
      drawSpeciesCharacter(ctx, spec, { ...state, bobY: qBob, armPhase: qArm }, 256, 506);
    } else {
      drawFullCharacter(ctx, spec, { ...state, anchorFeet: true, bobY: qBob, armPhase: qArm }, 256, 506, 1.0);
    }
    tex.needsUpdate = true;
  }

  function setPosition(x, y, z) {
    mesh.position.set(x, y, z);
    shadow.position.set(x, y + 0.015, z);
  }

  function setVisible(v) {
    mesh.visible = v;
    shadow.visible = v;
  }

  return { mesh, shadow, draw, setPosition, setVisible };
}
