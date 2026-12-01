import * as THREE from '/three/three.module.js';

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
  const headRx = bodyType === 'chubby' ? 78 : bodyType === 'slim' ? 68 : 74;
  const headRy = bodyType === 'chubby' ? 72 : 70;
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

  // Bob hair back layer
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
    hGrad.addColorStop(0, shiftHex(hairColor, 26));
    hGrad.addColorStop(1, shiftHex(hairColor, -20));
    fillAndInk(ctx, backHair, hGrad, 7, false);
  }

  // Round 3D-shaded head
  const headGrad = ctx.createRadialGradient(-headRx * 0.3, -headRy * 0.34, 8, 0, 8, headRx * 1.18);
  headGrad.addColorStop(0, '#ffffff');
  headGrad.addColorStop(0.65, '#f4f6f9');
  headGrad.addColorStop(1, '#cfd8e3');

  const headPath = () => {
    ctx.beginPath();
    ctx.ellipse(0, 0, headRx, headRy, 0, 0, Math.PI * 2);
  };
  fillAndInk(ctx, headPath, headGrad, 7.5, true);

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
    fillAndInk(ctx, bunPath, hairColor, 6.5, true);
    const frontPath = () => {
      ctx.beginPath();
      ctx.arc(0, -6, headRx + 2, Math.PI * 1.06, Math.PI * 1.94);
      ctx.quadraticCurveTo(10, -headRy * 0.48, -headRx * 0.92, -10);
      ctx.closePath();
    };
    fillAndInk(ctx, frontPath, hairColor, 6, false);
    ctx.strokeStyle = 'rgba(255,255,255,0.36)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, -18, headRx * 0.58, Math.PI * 1.25, Math.PI * 1.65);
    ctx.stroke();
  }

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
  if (spec.hasHeadset) {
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
  if (spec.hasCap) {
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
  if (spec.hasHardHat) {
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

  // Eyes & Thick Expressive Eyebrows
  for (const side of [-1, 1]) {
    const ex = side * 24 + fx;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';

    if (blink) {
      ctx.beginPath();
      ctx.moveTo(ex - 12, eyeY);
      ctx.lineTo(ex + 12, eyeY);
      ctx.stroke();
    } else if (emotion === 'happy') {
      // Cheerful upward arc eye
      ctx.lineWidth = 5.5;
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
      ctx.arc(ex + facing * 2, eyeY + 3, 4.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (emotion === 'shock') {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 15, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(ex + facing * 2, eyeY + fy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (state.lookUp && emotion === 'normal') {
      // Explicit white sclera + upward pupils so upward gaze reads clearly even behind glasses
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(ex, eyeY, 13, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#111827';
      ctx.beginPath();
      ctx.arc(ex + facing * 2, eyeY - 6, 5.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // normal / smug / worried
      ctx.fillStyle = '#111827';
      if (emotion === 'normal') {
        ctx.beginPath();
        ctx.arc(ex + facing * 2, eyeY + 1 + fy, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ex + facing * 2 - 2.2, eyeY - 1.5 + fy, 2.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Half-lidded eye
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 13, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f4f6f9';
        ctx.beginPath();
        ctx.rect(ex - 14, eyeY - 14, 28, 13);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(ex - 13, eyeY - 1);
        ctx.lineTo(ex + 13, eyeY - 1);
        ctx.stroke();
        ctx.fillStyle = '#111827';
        ctx.beginPath();
        ctx.arc(ex + facing * 2, eyeY + 3, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Thick visible eyebrows (side = -1 left eye, +1 right eye)
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 5.5;
    ctx.beginPath();
    if (emotion === 'shock') {
      ctx.moveTo(ex - 12, eyeY - 22);
      ctx.quadraticCurveTo(ex, eyeY - 29, ex + 12, eyeY - 22);
    } else if (emotion === 'angry') {
      // Inner edge (ex - side*13) slants DOWN toward nose bridge (V shape)
      ctx.moveTo(ex + side * 13, eyeY - 21);
      ctx.lineTo(ex - side * 13, eyeY - 10);
    } else if (emotion === 'worried') {
      // Inner edge (ex - side*12) slants UP toward center (/\ worried shape)
      ctx.moveTo(ex + side * 12, eyeY - 11);
      ctx.lineTo(ex - side * 12, eyeY - 21);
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

  // Glasses
  if (spec.hasGlasses) {
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(-24 + fx, eyeY + 1, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(24 + fx, eyeY + 1, 17, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-7 + fx, eyeY + 1);
    ctx.lineTo(7 + fx, eyeY + 1);
    ctx.stroke();
  }

  // Mustache / Goatee
  const my = 32;
  if (spec.facialHair === 'mustache') {
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(-9 + fx, my - 11, 13, 6.5, -0.2, 0, Math.PI * 2);
    ctx.ellipse(9 + fx, my - 11, 13, 6.5, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (spec.facialHair === 'goatee') {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(fx, my + 19, 13, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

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

  // Legs with slight curve & shoe feet (or seated bent legs for sit_* poses)
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 8.5;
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
    // Crisp white V-collar + red tie + jacket lapels
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.moveTo(-20, 4);
    ctx.lineTo(20, 4);
    ctx.lineTo(0, 40);
    ctx.closePath();
    ctx.fill();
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
    // Jacket button
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 80, 4, 0, Math.PI * 2);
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
  }
  ctx.restore();

  // Draw head perched cleanly on top of bean shoulders
  const lookUp = state.lookUp ?? (armPose === 'point_up' || armPose === 'look_up');
  drawCharacterHead(ctx, spec, { emotion, mouthState, blink, facing, lookUp }, 0, -68, 1);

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
    const key = `${state.emotion}|${state.mouthState}|${state.blink}|${qBob}|${state.armPose}|${qArm}|${state.facing}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.clearRect(0, 0, 512, 512);
    // Anchor feet at y=506 on 512px canvas (~6px margin for anti-aliased stroke)
    drawFullCharacter(ctx, spec, { ...state, anchorFeet: true, bobY: qBob, armPhase: qArm }, 256, 506, 1.0);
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
