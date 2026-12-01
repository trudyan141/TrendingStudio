/**
 * Shared HTML5 Canvas 2D Subtitle & Lyric Pro Renderer
 * Used identically by:
 *   1. Studio UI Live Preview (when renderEngine === 'html_canvas')
 *   2. Playwright headless Chromium compositor (core/subtitles/canvas_renderer.ts)
 * Guarantees 100% WYSIWYG parity between preview and rendered MP4!
 */

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function easeOutCubic(t) {
  const x = clamp(t, 0, 1);
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBack(t) {
  const x = clamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function hexToRgba(hex, alpha = 1) {
  const c = (hex || '#FFFFFF').replace('#', '').padEnd(6, 'F').slice(0, 6);
  const r = parseInt(c.slice(0, 2), 16) || 255;
  const g = parseInt(c.slice(2, 4), 16) || 255;
  const b = parseInt(c.slice(4, 6), 16) || 255;
  return `rgba(${r},${g},${b},${clamp(alpha, 0, 1).toFixed(3)})`;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleEnergy(music, t) {
  if (!music || !Array.isArray(music.energyCurve) || !music.energyCurve.length) return 0.5;
  const step = music.energyStepSec || 0.5;
  const idx = clamp(Math.floor(t / step), 0, music.energyCurve.length - 1);
  return music.energyCurve[idx] ?? 0.5;
}

function beatImpulse(music, t) {
  if (!music || !Array.isArray(music.beats) || !music.beats.length) {
    const bpm = (music && music.bpm) || 110;
    const phase = (t * bpm / 60) % 1;
    return phase < 0.28 ? Math.exp(-phase * 14) * 0.7 : 0;
  }
  let best = 0;
  for (let i = 0; i < music.beats.length; i++) {
    const dt = t - music.beats[i];
    if (dt >= 0 && dt < 0.26) {
      const imp = Math.exp(-dt * 14);
      if (imp > best) best = imp;
    } else if (music.beats[i] > t + 0.05) {
      break;
    }
  }
  return best;
}

function wrapLines(ctx, text, maxWidth) {
  const words = (text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return [];
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  // Prevent orphan last word on 2-line wrap
  if (lines.length === 2 && lines[1].split(' ').length === 1 && lines[0].split(' ').length >= 4) {
    const w0 = lines[0].split(' ');
    const moved = w0.pop();
    lines[0] = w0.join(' ');
    lines[1] = `${moved} ${lines[1]}`;
  }
  return lines;
}

function buildVerticalRows(text) {
  const words = (text || '').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length <= 7) return words;
  const rows = [];
  for (let i = 0; i < words.length; i += 2) {
    rows.push(words[i + 1] ? `${words[i]} ${words[i + 1]}` : words[i]);
  }
  return rows.slice(0, 9);
}

function roundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawRoundedBackdrop(ctx, boxStyle, outlineColor, accentColor, cx, yc, boxW, boxH, fs) {
  if (boxStyle === 'none_glow' || boxStyle === 'outline_shadow') return;
  const padX = Math.round(fs * 0.58);
  const padY = Math.round(fs * 0.34);
  const x = cx - boxW / 2 - padX;
  const y = yc - boxH / 2 - padY;
  const w = boxW + padX * 2;
  const h = boxH + padY * 2;
  const r = Math.round(fs * 0.42);

  ctx.save();
  roundRectPath(ctx, x, y, w, h, r);
  if (boxStyle === 'glass_pill') {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, hexToRgba(outlineColor, 0.44));
    grad.addColorStop(1, hexToRgba('#050810', 0.62));
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, fs * 0.03);
    ctx.strokeStyle = hexToRgba('#FFFFFF', 0.24);
    ctx.stroke();
    // Subtle top sheen
    ctx.beginPath();
    ctx.moveTo(x + r, y + 1.5);
    ctx.lineTo(x + w - r, y + 1.5);
    ctx.strokeStyle = hexToRgba(accentColor, 0.32);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  } else if (boxStyle === 'soft_pill') {
    ctx.fillStyle = hexToRgba(outlineColor, 0.62);
    ctx.fill();
  } else {
    ctx.fillStyle = hexToRgba(outlineColor, 0.84);
    ctx.fill();
  }
  ctx.restore();
}

function drawSakuraPetal(ctx, x, y, size, rot, color, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 1.4;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.bezierCurveTo(size * 0.85, -size * 0.65, size * 0.95, size * 0.45, 0, size);
  ctx.bezierCurveTo(-size * 0.95, size * 0.45, -size * 0.85, -size * 0.65, 0, -size);
  ctx.fill();
  ctx.restore();
}

function drawFourPointStar(ctx, x, y, size, rot, color, alpha) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = size * 1.8;
  ctx.beginPath();
  const inner = size * 0.24;
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? size : inner;
    const ang = (i * Math.PI) / 4;
    const px = Math.cos(ang) * r;
    const py = Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

/**
 * Check if any subtitle or effect is visible at `timeSec` (allows fast empty-frame caching).
 */
export function hasActiveSubtitleAt(timeSec, payload) {
  const timings = payload?.timings || [];
  for (let i = 0; i < timings.length; i++) {
    if (timeSec >= timings[i].start - 0.02 && timeSec <= timings[i].end + 0.02) {
      return true;
    }
  }
  return false;
}

/**
 * Draw one transparent RGBA frame of styled/animated subtitles onto `ctx`.
 */
export function drawLyricFrame(ctx, W, H, timeSec, payload) {
  ctx.clearRect(0, 0, W, H);
  const timings = payload?.timings || [];
  if (!timings.length) return false;

  let activeIdx = -1;
  for (let i = 0; i < timings.length; i++) {
    if (timeSec >= timings[i].start && timeSec <= timings[i].end) {
      activeIdx = i;
      break;
    }
  }
  if (activeIdx === -1) return false;

  const cur = timings[activeIdx];
  const seg = cur.seg || cur;
  const text = (seg.translated || seg.text || '').trim();
  if (!text) return false;

  const style = payload.style || {};
  const music = payload.music || null;
  const bilingual = Boolean(payload.bilingual);
  const effect = style.lyricEffect || 'none';

  const baseFactor = H > W ? 0.05 : 0.056;
  const fs = Math.max(18, Math.round(Math.min(W, H) * baseFactor * (style.fontSizeScale || 1)));
  const fontFamily = style.fontFamily || 'Be Vietnam Pro';
  const weight = style.bold ? '700' : '500';
  const italic = style.italic ? 'italic ' : '';
  const fontSpec = `${italic}${weight} ${fs}px "${fontFamily}", "Be Vietnam Pro", sans-serif`;

  const textColor = style.textColor || '#FFFFFF';
  const accentColor = style.accentColor || '#FFB7D5';
  const outlineColor = style.outlineColor || '#121218';
  const boxStyle = style.boxStyle || 'outline_shadow';
  const outlineW = Number.isFinite(style.outlineWidth) ? style.outlineWidth : 2.6;
  const shadowD = Number.isFinite(style.shadowDepth) ? style.shadowDepth : 2.6;

  const dur = Math.max(0.25, cur.end - cur.start);
  const elapsed = Math.max(0, timeSec - cur.start);
  const remain = Math.max(0, cur.end - timeSec);
  const progress = clamp(elapsed / dur, 0, 1);

  const energy = sampleEnergy(music, timeSec);
  const isChorus = energy >= 0.6;
  const beatImp = beatImpulse(music, timeSec);

  const posY = Number.isFinite(style.positionY) ? style.positionY : H > W ? 0.78 : 0.85;
  const cx = Math.round(W / 2);
  const yc = clamp(Math.round(H * posY), Math.round(fs * 1.4), H - Math.round(fs * 1.2));

  ctx.save();
  ctx.font = fontSpec;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  // =========================================================================
  // VERTICAL POETIC CALLIGRAPHY
  // =========================================================================
  if (effect === 'vertical_poetic') {
    const vFs = Math.max(18, Math.round(fs * 0.84));
    ctx.font = `${italic}${weight} ${vFs}px "${fontFamily}", "Charm", serif`;
    const rows = buildVerticalRows(text);
    const fadeIn = easeOutCubic(elapsed / Math.min(0.42, dur * 0.28));
    const fadeOut = easeOutCubic(remain / Math.min(0.36, dur * 0.25));
    const alpha = clamp(fadeIn * fadeOut, 0, 1);
    const colX = style.verticalSide === 'left' ? Math.round(W * 0.14) : Math.round(W * 0.86);
    const lineH = Math.round(vFs * 1.28);
    const totalH = rows.length * lineH;
    const startY = Math.round(H * 0.48 - totalH / 2 + lineH / 2 + (1 - fadeIn) * 16);

    ctx.globalAlpha = alpha;
    // Ornamental vertical accent line
    const ruleX = style.verticalSide === 'left' ? colX + Math.round(vFs * 1.55) : colX - Math.round(vFs * 1.55);
    const lineGrad = ctx.createLinearGradient(ruleX, startY - vFs, ruleX, startY + totalH);
    lineGrad.addColorStop(0, hexToRgba(accentColor, 0));
    lineGrad.addColorStop(0.25, hexToRgba(accentColor, 0.85));
    lineGrad.addColorStop(0.75, hexToRgba(accentColor, 0.85));
    lineGrad.addColorStop(1, hexToRgba(accentColor, 0));
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = Math.max(1.5, vFs * 0.055);
    ctx.beginPath();
    ctx.moveTo(ruleX, startY - vFs * 0.7);
    ctx.lineTo(ruleX, startY + totalH - vFs * 0.3);
    ctx.stroke();

    for (let r = 0; r < rows.length; r++) {
      const ry = startY + r * lineH;
      // Soft bloom pass
      ctx.save();
      ctx.shadowColor = hexToRgba(accentColor, isChorus ? 0.95 : 0.7);
      ctx.shadowBlur = isChorus ? vFs * 0.55 : vFs * 0.38;
      ctx.fillStyle = textColor;
      ctx.fillText(rows[r], colX, ry);
      ctx.restore();
      if (outlineW > 0.2) {
        ctx.strokeStyle = hexToRgba(outlineColor, 0.85);
        ctx.lineWidth = outlineW * 1.1;
        ctx.strokeText(rows[r], colX, ry);
      }
      ctx.fillStyle = textColor;
      ctx.fillText(rows[r], colX, ry);
    }
    ctx.restore();
    return true;
  }

  // Standard wrapped horizontal lines
  const maxWidth = W * 0.84;
  const lines = wrapLines(ctx, text, maxWidth);
  const lineH = Math.round(fs * 1.28);
  const blockH = lines.length * lineH;
  const blockW = Math.max(...lines.map((l) => ctx.measureText(l).width), fs * 3);

  // Entrance & Exit envelope
  const fadeInDur = effect === 'none' ? 0.12 : Math.min(0.42, dur * 0.28);
  const fadeOutDur = effect === 'none' ? 0.12 : Math.min(0.36, dur * 0.25);
  const inP = easeOutCubic(elapsed / Math.max(0.05, fadeInDur));
  const outP = easeOutCubic(remain / Math.max(0.05, fadeOutDur));
  const alpha = clamp(inP * outP, 0, 1);

  let offsetY = 0;
  let scale = 1.0;
  let blurPx = 0;

  if (effect === 'poetic_glow' || effect === 'sparkle_drift') {
    offsetY = (1 - inP) * (fs * 0.35);
  } else if (effect === 'dreamy_blur') {
    offsetY = (1 - inP) * (fs * 0.22) - (1 - outP) * (fs * 0.24);
    scale = 0.94 + inP * 0.06 + (1 - outP) * 0.03;
    blurPx = (1 - inP) * 8 + (1 - outP) * 6;
  } else if (effect === 'beat_pulse') {
    scale = 1 + beatImp * (isChorus ? 0.11 : 0.075);
  } else if (effect === 'chorus_gradient') {
    scale = isChorus ? 1 + 0.025 * Math.sin(elapsed * 4.2) + beatImp * 0.04 : 1.0;
  } else if (effect === 'dual_line_active') {
    offsetY = -fs * 0.52 + (1 - easeOutBack(inP)) * (fs * 0.34);
  }

  // Particles behind/around text for sparkle_drift
  if (effect === 'sparkle_drift') {
    const rand = mulberry32((seg.id || activeIdx + 1) * 9781 + 31);
    const pCount = isChorus ? 18 : 10;
    const spreadX = Math.min(W * 0.44, blockW * 0.62 + 80);
    for (let p = 0; p < pCount; p++) {
      const isStar = p % 2 === 0;
      const sx = cx + (rand() * 2 - 1) * spreadX;
      const sy = yc + (rand() * 2 - 1) * (blockH * 0.7 + fs * 0.7);
      const vx = (rand() * 2 - 0.5) * 42;
      const vy = (isStar ? -1 : 1) * (18 + rand() * 36);
      const delay = rand() * 0.35;
      const localT = elapsed - delay;
      if (localT < 0) continue;
      const life = clamp(localT / Math.max(0.6, dur * 0.8), 0, 1);
      const pAlpha = Math.sin(life * Math.PI) * alpha * (isChorus ? 0.95 : 0.72);
      const px = sx + vx * localT + Math.sin(localT * 3 + p) * 10;
      const py = sy + vy * localT;
      const sz = (isStar ? 5 : 6) + rand() * 6;
      const rot = rand() * Math.PI * 2 + localT * (isStar ? 1.8 : 2.6);
      if (isStar) drawFourPointStar(ctx, px, py, sz, rot, '#FFF7DC', pAlpha);
      else drawSakuraPetal(ctx, px, py, sz, rot, accentColor, pAlpha);
    }
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cx, yc + offsetY);
  ctx.scale(scale, scale);
  if (blurPx > 0.25 && 'filter' in ctx) {
    ctx.filter = `blur(${blurPx.toFixed(1)}px)`;
  }

  // Rounded glass / pill backdrop
  drawRoundedBackdrop(ctx, boxStyle, outlineColor, accentColor, 0, 0, blockW, blockH, fs);

  const startY = -blockH / 2 + lineH / 2;

  // Draw helper for glowing / outlined text line
  const renderLineStyled = (lineText, lx, ly, customFill) => {
    const glowStrength =
      effect === 'poetic_glow' || effect === 'sparkle_drift' || effect === 'chorus_gradient' || effect === 'dual_line_active' || boxStyle === 'none_glow'
        ? (isChorus ? fs * 0.48 : fs * 0.32) + beatImp * 10
        : shadowD * 3;
    // Glow pass
    if (glowStrength > 1) {
      ctx.save();
      ctx.shadowColor =
        effect === 'beat_pulse' && beatImp > 0.2
          ? hexToRgba(accentColor, 0.95)
          : boxStyle === 'none_glow' || effect !== 'none'
            ? hexToRgba(accentColor, isChorus ? 0.9 : 0.65)
            : hexToRgba('#000000', 0.75);
      ctx.shadowBlur = glowStrength;
      ctx.shadowOffsetY = boxStyle === 'outline_shadow' ? Math.max(1.5, shadowD) : 0;
      ctx.fillStyle = customFill || textColor;
      ctx.fillText(lineText, lx, ly);
      ctx.restore();
    }
    // Crisp outline pass
    if (outlineW > 0.2 && boxStyle !== 'opaque_pill' && boxStyle !== 'soft_pill' && boxStyle !== 'glass_pill') {
      ctx.strokeStyle = hexToRgba(outlineColor, 0.9);
      ctx.lineWidth = Math.max(1.2, outlineW * 1.4);
      ctx.strokeText(lineText, lx, ly);
    }
    ctx.fillStyle = customFill || textColor;
    ctx.fillText(lineText, lx, ly);
  };

  if (effect === 'karaoke_sweep') {
    const totalChars = lines.reduce((s, l) => s + l.length, 0) || 1;
    let charCursor = 0;
    for (let li = 0; li < lines.length; li++) {
      const ln = lines[li];
      const ly = startY + li * lineH;
      const lnStart = charCursor / totalChars;
      const lnEnd = (charCursor + ln.length) / totalChars;
      charCursor += ln.length;
      const lnProg = clamp((progress - lnStart) / Math.max(0.001, lnEnd - lnStart), 0, 1);
      const lw = ctx.measureText(ln).width;
      // Base dim text
      renderLineStyled(ln, 0, ly, hexToRgba(textColor, 0.55));
      // Clipped glowing accent sweep
      if (lnProg > 0) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(-lw / 2 - 20, ly - lineH, (lw + 40) * lnProg, lineH * 2);
        ctx.clip();
        const sweepGrad = ctx.createLinearGradient(-lw / 2, ly, lw / 2, ly);
        sweepGrad.addColorStop(0, accentColor);
        sweepGrad.addColorStop(1, '#FFFFFF');
        ctx.shadowColor = accentColor;
        ctx.shadowBlur = fs * 0.35;
        ctx.fillStyle = sweepGrad;
        ctx.fillText(ln, 0, ly);
        ctx.restore();
      }
    }
  } else if (effect === 'word_pop') {
    const allWords = lines.flatMap((ln, li) => ln.split(' ').filter(Boolean).map((w) => ({ w, li })));
    const totalW = allWords.reduce((s, x) => s + Math.max(1.2, x.w.length + 0.7), 0) || 1;
    let acc = 0;
    let activeWordIdx = 0;
    for (let i = 0; i < allWords.length; i++) {
      const wNorm = Math.max(1.2, allWords[i].w.length + 0.7) / totalW;
      if (progress >= acc && progress <= acc + wNorm + 0.001) {
        activeWordIdx = i;
        break;
      }
      acc += wNorm;
    }
    let globalIdx = 0;
    for (let li = 0; li < lines.length; li++) {
      const words = lines[li].split(' ').filter(Boolean);
      const ly = startY + li * lineH;
      const spaceW = ctx.measureText(' ').width;
      const widths = words.map((w) => ctx.measureText(w).width);
      const totalLineW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, words.length - 1);
      let wx = -totalLineW / 2;
      for (let wi = 0; wi < words.length; wi++) {
        const isPop = globalIdx === activeWordIdx;
        const wordCenterX = wx + widths[wi] / 2;
        ctx.save();
        ctx.translate(wordCenterX, ly);
        if (isPop) ctx.scale(1.16, 1.16);
        renderLineStyled(words[wi], 0, 0, isPop ? accentColor : textColor);
        ctx.restore();
        wx += widths[wi] + spaceW;
        globalIdx++;
      }
    }
  } else if (effect === 'chorus_gradient') {
    const phase = (elapsed * (isChorus ? 0.55 : 0.2)) % 2;
    const shift = (phase - 1) * blockW * 0.5;
    for (let li = 0; li < lines.length; li++) {
      const ly = startY + li * lineH;
      const grad = ctx.createLinearGradient(-blockW / 2 + shift, ly - fs / 2, blockW / 2 + shift, ly + fs / 2);
      if (isChorus) {
        grad.addColorStop(0, '#FFFFFF');
        grad.addColorStop(0.35, accentColor);
        grad.addColorStop(0.7, '#FFE599');
        grad.addColorStop(1, '#FFFFFF');
      } else {
        grad.addColorStop(0, textColor);
        grad.addColorStop(0.5, hexToRgba(accentColor, 0.85));
        grad.addColorStop(1, textColor);
      }
      renderLineStyled(lines[li], 0, ly, grad);
    }
  } else {
    for (let li = 0; li < lines.length; li++) {
      renderLineStyled(lines[li], 0, startY + li * lineH);
    }
  }
  ctx.restore();

  // Dual-line upcoming preview (Apple Music style)
  if (effect === 'dual_line_active') {
    const nxt = timings[activeIdx + 1];
    if (nxt && nxt.start - cur.end <= 5.0) {
      const nxtSeg = nxt.seg || nxt;
      const nxtText = (nxtSeg.translated || nxtSeg.text || '').trim();
      if (nxtText) {
        const nxtFs = Math.round(fs * 0.78);
        ctx.save();
        ctx.font = `${italic}500 ${nxtFs}px "${fontFamily}", "Be Vietnam Pro", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = alpha * 0.52;
        if ('filter' in ctx) ctx.filter = 'blur(0.7px)';
        const nxtY = Math.min(H - nxtFs, yc + Math.round(fs * (lines.length > 1 ? 1.15 : 0.75)));
        const nxtLine = wrapLines(ctx, nxtText, maxWidth * 1.05)[0] || nxtText;
        ctx.strokeStyle = hexToRgba(outlineColor, 0.55);
        ctx.lineWidth = 2;
        ctx.strokeText(nxtLine, cx, nxtY);
        ctx.fillStyle = textColor;
        ctx.fillText(nxtLine, cx, nxtY);
        ctx.restore();
      }
    }
  }

  // Bilingual secondary line
  if (bilingual && seg.text && effect !== 'dual_line_active') {
    const srcText = (seg.repairedSource || seg.text || '').trim();
    if (srcText) {
      const bFs = Math.max(15, Math.round(fs * (style.bilingualScale || 0.68)));
      ctx.save();
      ctx.font = `500 ${bFs}px "PingFang SC", "Hiragino Sans", "Arial Unicode MS", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.globalAlpha = alpha * 0.82;
      const bilY = Math.min(H - Math.round(bFs * 0.75), yc + offsetY + blockH / 2 + Math.round(bFs * 0.88));
      const srcLine = wrapLines(ctx, srcText, W * 0.88)[0] || srcText;
      ctx.strokeStyle = 'rgba(8,10,16,0.75)';
      ctx.lineWidth = 2.6;
      ctx.strokeText(srcLine, cx, bilY);
      ctx.fillStyle = hexToRgba(textColor, 0.88);
      ctx.fillText(srcLine, cx, bilY);
      ctx.restore();
    }
  }

  ctx.restore();
  return true;
}
