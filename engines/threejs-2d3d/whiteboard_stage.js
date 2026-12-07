/**
 * Dedicated Tier-3 2D Sub-Renderer: Whiteboard Single-Pen Progressive Stroke Engine
 * (`engines/threejs-2d3d/whiteboard_stage.js`)
 * Powers Style `B9 · Whiteboard Animation` at 100% $0 Local:
 *   - Draws stick figures, diagram cards, arrows & labels stroke-by-stroke with a SINGLE animated marker pen
 *   - Smooth drag-and-align transitions for diagram elements
 *   - Synced deterministically to scene progress `p` (0..1) and TTS narration
 */

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - clamp01(x), 3);
}

/**
 * Deterministic pseudo-random wobble for authentic Rough.js / Perfect-Freehand style marker strokes.
 */
function inkJitter(seed, amp = 1.6) {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return ((s - Math.floor(s)) * 2 - 1) * amp;
}

/**
 * Draw an organic pressure-sensitive hand-drawn line progressively and return the current pen tip [x, y].
 */
function drawProgressiveLine(ctx, x1, y1, x2, y2, prog) {
  const p = clamp01(prog);
  if (p <= 0) return null;
  const dist = Math.hypot(x2 - x1, y2 - y1);
  const steps = Math.max(4, Math.min(28, Math.ceil(dist / 16)));
  const maxStep = steps * p;
  const seedBase = x1 * 0.13 + y1 * 0.29 + x2 * 0.07;

  // Primary felt-tip stroke with subtle organic bow & hand wobble
  const dx = x2 - x1;
  const dy = y2 - y1;
  const nx = dist > 0.001 ? -dy / dist : 0;
  const ny = dist > 0.001 ? dx / dist : 0;
  const bow = inkJitter(seedBase, Math.min(3.5, dist * 0.015));

  ctx.beginPath();
  let tipX = x1;
  let tipY = y1;
  for (let i = 0; i <= steps; i++) {
    const frac = Math.min(p, i / steps);
    const arcBow = Math.sin(frac * Math.PI) * bow;
    const jit = i === 0 ? 0 : inkJitter(seedBase + i * 1.7, 1.05);
    const px = x1 + dx * frac + nx * (arcBow + jit);
    const py = y1 + dy * frac + ny * (arcBow + jit);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
    tipX = px;
    tipY = py;
    if (i >= maxStep) break;
  }
  ctx.stroke();

  // Subtle second-pass dry-erase ink edge for authentic hand-sketched warmth
  ctx.save();
  ctx.globalAlpha *= 0.26;
  ctx.lineWidth = Math.max(1.5, ctx.lineWidth * 0.55);
  ctx.translate(inkJitter(seedBase + 9, 1.2), inkJitter(seedBase + 13, 1.2));
  ctx.stroke();
  ctx.restore();

  return [tipX, tipY];
}

function drawProgressiveCircle(ctx, cx, cy, r, prog) {
  const p = clamp01(prog);
  if (p <= 0) return null;
  const segs = 36;
  const start = -Math.PI / 2;
  const maxAngle = Math.PI * 2 * p;
  const seedBase = cx * 0.11 + cy * 0.19 + r;

  ctx.beginPath();
  let tipX = cx;
  let tipY = cy - r;
  for (let i = 0; i <= segs; i++) {
    const f = Math.min(p, i / segs);
    const ang = start + Math.PI * 2 * f;
    const rWobble = r + Math.sin(ang * 3 + seedBase) * (r * 0.025) + inkJitter(seedBase + i, 0.9);
    const px = cx + Math.cos(ang) * rWobble;
    const py = cy + Math.sin(ang) * rWobble;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
    tipX = px;
    tipY = py;
    if (i / segs >= p) break;
  }
  ctx.stroke();
  return [tipX, tipY];
}

function drawProgressiveRect(ctx, x, y, w, h, prog) {
  const p = clamp01(prog);
  if (p <= 0) return null;
  const perim = 2 * (w + h);
  let rem = p * perim;
  let tip = [x, y];
  const edges = [
    [x, y, x + w, y, w],
    [x + w, y, x + w, y + h, h],
    [x + w, y + h, x, y + h, w],
    [x, y + h, x, y, h],
  ];
  for (const [ax, ay, bx, by, len] of edges) {
    if (rem <= 0) break;
    const edgeProg = Math.min(1, rem / Math.max(1, len));
    const tTip = drawProgressiveLine(ctx, ax, ay, bx, by, edgeProg);
    if (tTip) tip = tTip;
    rem -= len;
  }
  return tip;
}

/**
 * Draw an angled realistic dry-erase marker pen at the active stroke tip [x, y].
 */
function drawMarkerPen(ctx, x, y, inkColor = '#111827') {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.62);
  // Shadow
  ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
  ctx.beginPath();
  ctx.ellipse(42, 16, 48, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  // Nib tip
  ctx.fillStyle = inkColor;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(14, -5);
  ctx.lineTo(14, 5);
  ctx.closePath();
  ctx.fill();
  // Collar
  ctx.fillStyle = '#334155';
  ctx.fillRect(14, -7, 16, 14);
  // White marker barrel
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 3;
  ctx.fillRect(30, -10, 120, 20);
  ctx.strokeRect(30, -10, 120, 20);
  // Colored stripe & cap
  ctx.fillStyle = inkColor;
  ctx.fillRect(46, -10, 22, 20);
  ctx.fillRect(142, -10, 18, 20);
  ctx.restore();
}

export function createWhiteboardStageRenderer(width = 1080, height = 1920) {
  const isLandscape = width >= height;

  function renderToCanvas(targetCtx, timeline, activeScene, t, activeSubtitle) {
    const startSec = activeScene?.startSec ?? 0;
    const durSec = Math.max(0.5, activeScene?.durationSec ?? 4);
    const p = clamp01((t - startSec) / durSec);

    targetCtx.save();
    // 1. Clean bright whiteboard surface + subtle dry-erase board frame
    targetCtx.fillStyle = '#ffffff';
    targetCtx.fillRect(0, 0, width, height);

    // Subtle dot-grid texture
    targetCtx.fillStyle = 'rgba(148, 163, 184, 0.22)';
    const gridStep = isLandscape ? 48 : 44;
    for (let gx = gridStep; gx < width; gx += gridStep) {
      for (let gy = gridStep; gy < height; gy += gridStep) {
        targetCtx.fillRect(gx, gy, 2, 2);
      }
    }

    // Subtle top header bar
    const padX = isLandscape ? 96 : 64;
    const topY = isLandscape ? 90 : 170;
    targetCtx.lineCap = 'round';
    targetCtx.lineJoin = 'round';

    // Build single-pen sequential stroke queue for this scene!
    // Each stroke has: { weight, color, width, draw(localProg) -> tip }
    const strokes = [];

    // Stroke 1: Top title underline & beat label
    const beatTitle = (activeScene?.beat ? `${activeScene.id || 1}. ${String(activeScene.beat).toUpperCase()}` : 'WHITEBOARD').slice(0, 26);
    strokes.push({
      weight: 0.10,
      color: '#2563eb',
      lineWidth: 7,
      draw(lp) {
        targetCtx.font = `800 ${isLandscape ? 46 : 44}px "Be Vietnam Pro", sans-serif`;
        targetCtx.fillStyle = '#0f172a';
        targetCtx.globalAlpha = clamp01(lp * 2);
        targetCtx.fillText(beatTitle, padX, topY);
        targetCtx.globalAlpha = 1;
        return drawProgressiveLine(targetCtx, padX, topY + 18, padX + Math.min(460, width * 0.55), topY + 18, lp);
      },
    });

    // Stroke 2: Draw Stickman Hero on Left/Center
    const heroX = isLandscape ? width * 0.24 : width * 0.30;
    const heroY = isLandscape ? height * 0.52 : height * 0.44;
    const scale = isLandscape ? 1.05 : 1.0;

    // Head
    strokes.push({
      weight: 0.12,
      color: '#111827',
      lineWidth: 7,
      draw(lp) {
        return drawProgressiveCircle(targetCtx, heroX, heroY - 120 * scale, 46 * scale, lp);
      },
    });
    // Body
    strokes.push({
      weight: 0.08,
      color: '#111827',
      lineWidth: 7,
      draw(lp) {
        return drawProgressiveLine(targetCtx, heroX, heroY - 74 * scale, heroX, heroY + 48 * scale, lp);
      },
    });
    // Arms (pointing toward diagram)
    strokes.push({
      weight: 0.10,
      color: '#111827',
      lineWidth: 6,
      draw(lp) {
        const t1 = drawProgressiveLine(targetCtx, heroX, heroY - 46 * scale, heroX - 58 * scale, heroY + 4 * scale, clamp01(lp * 2));
        const t2 = lp > 0.5 ? drawProgressiveLine(targetCtx, heroX, heroY - 46 * scale, heroX + 86 * scale, heroY - 58 * scale, clamp01((lp - 0.5) * 2)) : null;
        return t2 || t1;
      },
    });
    // Legs
    strokes.push({
      weight: 0.10,
      color: '#111827',
      lineWidth: 6,
      draw(lp) {
        const t1 = drawProgressiveLine(targetCtx, heroX, heroY + 48 * scale, heroX - 42 * scale, heroY + 132 * scale, clamp01(lp * 2));
        const t2 = lp > 0.5 ? drawProgressiveLine(targetCtx, heroX, heroY + 48 * scale, heroX + 42 * scale, heroY + 132 * scale, clamp01((lp - 0.5) * 2)) : null;
        return t2 || t1;
      },
    });
    // Eyes & smile
    strokes.push({
      weight: 0.05,
      color: '#111827',
      lineWidth: 5,
      draw(lp) {
        if (lp <= 0) return null;
        targetCtx.fillStyle = '#111827';
        targetCtx.beginPath();
        targetCtx.arc(heroX - 14 * scale, heroY - 126 * scale, 5, 0, Math.PI * 2);
        targetCtx.arc(heroX + 16 * scale, heroY - 126 * scale, 5, 0, Math.PI * 2);
        targetCtx.fill();
        return drawProgressiveLine(targetCtx, heroX - 14 * scale, heroY - 104 * scale, heroX + 16 * scale, heroY - 102 * scale, lp);
      },
    });

    // Stroke 3: Connecting Arrow to Diagram Box
    const boxX = isLandscape ? width * 0.48 : width * 0.48;
    const boxY = isLandscape ? height * 0.30 : height * 0.31;
    const boxW = isLandscape ? width * 0.42 : width * 0.44;
    const boxH = isLandscape ? 280 : 250;

    // Smooth drag-and-align slide once drawn (p > 0.78)
    const dragOffset = p > 0.78 ? (1 - easeOutCubic((p - 0.78) / 0.16)) * 22 : 22;

    strokes.push({
      weight: 0.10,
      color: '#dc2626',
      lineWidth: 7,
      draw(lp) {
        const ax1 = heroX + 98 * scale;
        const ay1 = heroY - 58 * scale;
        const ax2 = boxX - 24;
        const ay2 = boxY + boxH * 0.45;
        const tip = drawProgressiveLine(targetCtx, ax1, ay1, ax2, ay2, clamp01(lp * 1.25));
        if (lp > 0.75) {
          drawProgressiveLine(targetCtx, ax2, ay2, ax2 - 22, ay2 - 14, clamp01((lp - 0.75) * 4));
          drawProgressiveLine(targetCtx, ax2, ay2, ax2 - 18, ay2 + 18, clamp01((lp - 0.75) * 4));
        }
        return tip;
      },
    });

    // Stroke 4: Concept Diagram Card (Progressive Rect + 3 Bullet Bars)
    strokes.push({
      weight: 0.18,
      color: '#2563eb',
      lineWidth: 7,
      draw(lp) {
        return drawProgressiveRect(targetCtx, boxX, boxY + dragOffset, boxW, boxH, lp);
      },
    });
    strokes.push({
      weight: 0.17,
      color: '#0f172a',
      lineWidth: 6,
      draw(lp) {
        let tip = null;
        for (let i = 0; i < 3; i++) {
          const segStart = i / 3;
          const segP = clamp01((lp - segStart) * 3);
          if (segP > 0) {
            const ly = boxY + dragOffset + 68 + i * 64;
            targetCtx.fillStyle = i === 0 ? '#dc2626' : '#2563eb';
            targetCtx.beginPath();
            targetCtx.arc(boxX + 36, ly, 8, 0, Math.PI * 2);
            targetCtx.fill();
            tip = drawProgressiveLine(targetCtx, boxX + 62, ly, boxX + boxW - 44 - i * 28, ly, segP);
          }
        }
        return tip;
      },
    });

    // Execute sequential single-pen queue over p in [0 .. 0.86]
    const drawPhase = clamp01(p / 0.86);
    const totalW = strokes.reduce((acc, s) => acc + s.weight, 0);
    let cursor = 0;
    let activePenTip = null;
    let activePenColor = '#111827';

    for (const st of strokes) {
      const sStart = cursor / totalW;
      const sEnd = (cursor + st.weight) / totalW;
      cursor += st.weight;
      if (drawPhase < sStart) break;
      const localProg = clamp01((drawPhase - sStart) / Math.max(0.001, sEnd - sStart));
      targetCtx.strokeStyle = st.color;
      targetCtx.lineWidth = st.lineWidth;
      const tip = st.draw(localProg);
      if (localProg < 1 && tip) {
        activePenTip = tip;
        activePenColor = st.color;
      } else if (tip) {
        activePenTip = tip;
        activePenColor = st.color;
      }
    }

    // Draw the single physical marker pen at the live stroke tip (lifts away gently after 90%)
    if (activePenTip && p < 0.94) {
      const liftY = p > 0.86 ? ((p - 0.86) / 0.08) * -60 : 0;
      drawMarkerPen(targetCtx, activePenTip[0], activePenTip[1] + liftY, activePenColor);
    }

    // 2. Crisp Whiteboard Marker Subtitle at bottom
    const text = (activeSubtitle && activeSubtitle.text) || activeScene?.narration || '';
    if (text) {
      const margin = isLandscape ? 110 : 54;
      const subY = height - (isLandscape ? 110 : 280);
      const fontSize = isLandscape ? 38 : 42;
      targetCtx.font = `700 ${fontSize}px "Be Vietnam Pro", sans-serif`;
      targetCtx.textAlign = 'center';
      const maxW = width - margin * 2;
      const words = text.trim().split(/\s+/);
      const lines = [];
      let cur = '';
      for (const w of words) {
        const test = cur ? `${cur} ${w}` : w;
        if (targetCtx.measureText(test).width > maxW && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = test;
        }
      }
      if (cur) lines.push(cur);
      const displayLines = lines.slice(0, 2);
      const boxH = displayLines.length * (fontSize + 14) + 32;
      targetCtx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      targetCtx.strokeStyle = '#0f172a';
      targetCtx.lineWidth = 4;
      targetCtx.fillRect(margin - 16, subY - fontSize - 10, width - (margin - 16) * 2, boxH);
      targetCtx.strokeRect(margin - 16, subY - fontSize - 10, width - (margin - 16) * 2, boxH);
      targetCtx.fillStyle = '#0f172a';
      displayLines.forEach((ln, idx) => {
        targetCtx.fillText(ln, width / 2, subY + idx * (fontSize + 14));
      });
    }

    targetCtx.restore();
  }

  return { renderToCanvas };
}
