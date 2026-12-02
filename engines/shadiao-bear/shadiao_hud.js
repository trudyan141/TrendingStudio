/**
 * Shadiao Studio v2 — Authentic Guofeng / Donghua Storytelling HUD (`engines/shadiao-bear/shadiao_hud.js`)
 * Modeled directly on Ref 1 (良郭秀才@沙雕) & Ref 2 (@凡十三):
 *  1. 3D Perspective Translucent Cyan Glassmorphism System Hologram (Ref 1 Frame 5)
 *  2. Organic Sumi-e Ink Brush Vertical Calligraphy Name Tag + Vermilion Red Seal Stamp (Ref 1 Frames 8 & 14)
 *  3. Flaming Calligraphy Skill Title Banner with Ink Slash & Embers — ZERO raw emoji! (Ref 2 Frame 2)
 *  4. Circular Glass-Rimmed PiP Thought / Reaction Medallion showing live cropped character head (Ref 1 Frame 16)
 *  5. Upgraded Grey-Beige Bobbing Spectator Crowd with varied hair silhouettes (Ref 2 Frames 1-5 & 14)
 *  6. Clean Anime/Donghua Outlined Subtitles — NO ugly thick grey backing box!
 */

function wrapLines(ctx, text, maxW) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Draws authentic @凡十三 foreground bobbing spectator crowd with varied heads, hair tufts, and soft rim shading.
 */
export function drawSpectatorCrowd(ctx, rect, crowdMode, t, genre = 'xianxia') {
  // NEVER draw bottom-edge cartoon spectator heads in zombie apocalypse genre!
  if (!crowdMode || crowdMode === 'none' || genre === 'zombie') return;
  const { x: rx, y: ry, w, h } = rect;
  const count = w > h ? 13 : 7;
  const baseY = ry + h + 12;
  const isZombiePanic = genre === 'zombie' && crowdMode === 'panic';
  const isZombieGossip = genre === 'zombie' && crowdMode === 'gossip';

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, w, h);
  ctx.clip();

  for (let i = 0; i < count; i++) {
    const frac = (i + 0.5) / count;
    const px = rx + w * frac + Math.sin(i * 4.3) * 16;
    const speed = crowdMode === 'panic' ? 14 : 6.0;
    const amp = crowdMode === 'panic' ? 8 : 4.0;
    const bob = Math.abs(Math.sin(t * speed + i * 1.65)) * amp;
    const rHead = Math.min(w, h) * (0.025 + (i % 3) * 0.0022);
    const py = baseY - rHead * 1.35 - bob;
    const tilt = isZombiePanic ? Math.sin(i * 2.7 + t * 5) * 0.14 : 0;

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(tilt);

    const grad = ctx.createLinearGradient(0, -rHead, 0, rHead * 2.2);
    if (isZombiePanic) {
      grad.addColorStop(0, i % 2 === 0 ? '#273524' : '#1e293b');
      grad.addColorStop(1, '#0f172a');
    } else if (isZombieGossip) {
      grad.addColorStop(0, i % 2 === 0 ? '#475569' : '#334155');
      grad.addColorStop(1, '#1e293b');
    } else {
      grad.addColorStop(0, i % 2 === 0 ? '#e2e8f0' : '#e7e5e4');
      grad.addColorStop(1, '#94a3b8');
    }

    ctx.fillStyle = grad;
    ctx.strokeStyle = isZombiePanic ? '#14261a' : '#1e293b';
    ctx.lineWidth = 2.5;

    // Shoulders
    ctx.beginPath();
    ctx.arc(0, rHead * 1.48, rHead * 1.44, Math.PI, 0);
    ctx.fill();
    ctx.stroke();

    // Raised zombie claw hands in panic horde mode
    if (isZombiePanic && i % 2 === 0) {
      ctx.beginPath();
      ctx.moveTo(-rHead * 1.15, rHead * 0.9);
      ctx.lineTo(-rHead * 1.38, -rHead * 0.35);
      ctx.lineTo(-rHead * 1.05, -rHead * 0.52);
      ctx.stroke();
    }

    // Head
    ctx.beginPath();
    ctx.arc(0, 0, rHead, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isZombiePanic) {
      // Glowing bio-mutant horde eyes
      ctx.fillStyle = i % 3 === 0 ? '#ef4444' : '#a3e635';
      ctx.beginPath();
      ctx.arc(-rHead * 0.32, -rHead * 0.08, rHead * 0.14, 0, Math.PI * 2);
      ctx.arc(rHead * 0.32, -rHead * 0.08, rHead * 0.14, 0, Math.PI * 2);
      ctx.fill();
    } else if (isZombieGossip) {
      // Tactical helmet / cap brim for squadmate onlookers
      ctx.beginPath();
      ctx.arc(0, -rHead * 0.25, rHead * 1.05, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
    } else if (i % 2 === 0) {
      // Subtle Chinese cultivator topknot / hair tuft silhouette (alternating)
      ctx.beginPath();
      ctx.arc(0, -rHead * 1.05, rHead * 0.34, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (i % 3 === 1) {
      // Tiny spiky side tufts
      ctx.beginPath();
      ctx.moveTo(-rHead * 0.5, -rHead * 0.85);
      ctx.lineTo(-rHead * 0.15, -rHead * 1.32);
      ctx.lineTo(rHead * 0.12, -rHead * 0.92);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws an organic painted sumi-e ink brush stroke rectangle (irregular feathery edges, NOT a sterile box!).
 */
function drawSumieBrushBackdrop(ctx, x, y, w, h, vertical = true) {
  ctx.save();
  ctx.fillStyle = 'rgba(10, 12, 18, 0.88)';
  ctx.beginPath();
  if (vertical) {
    ctx.moveTo(x + w * 0.18, y);
    ctx.quadraticCurveTo(x + w * 0.55, y - 10, x + w * 0.92, y + 6);
    ctx.bezierCurveTo(x + w + 8, y + h * 0.32, x + w - 5, y + h * 0.68, x + w * 0.88, y + h + 8);
    ctx.quadraticCurveTo(x + w * 0.48, y + h + 16, x + w * 0.12, y + h - 4);
    ctx.bezierCurveTo(x - 8, y + h * 0.65, x + 6, y + h * 0.28, x + w * 0.18, y);
  } else {
    ctx.moveTo(x - 18, y + h * 0.18);
    ctx.quadraticCurveTo(x + w * 0.5, y - 8, x + w + 24, y + h * 0.12);
    ctx.lineTo(x + w + 8, y + h * 0.88);
    ctx.quadraticCurveTo(x + w * 0.5, y + h + 10, x - 28, y + h * 0.84);
  }
  ctx.closePath();
  ctx.fill();

  // Dry-brush ink splatter streaks around edges
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    if (vertical) {
      const ox = x + (i % 2 === 0 ? -4 : w + 3);
      ctx.moveTo(ox, y + h * (0.12 + i * 0.18));
      ctx.lineTo(ox + (i % 2 === 0 ? -3 : 4), y + h * (0.34 + i * 0.16));
    } else {
      const oy = y + (i % 2 === 0 ? -4 : h + 4);
      ctx.moveTo(x + w * (0.08 + i * 0.22), oy);
      ctx.lineTo(x + w * (0.28 + i * 0.2), oy + (i % 2 === 0 ? -2 : 2));
    }
    ctx.stroke();
  }
  ctx.restore();
}

function toActorHeadBoxes(rect, actorBounds) {
  if (!Array.isArray(actorBounds) || actorBounds.length === 0) return [];
  const { x: rx, y: ry, w, h } = rect;
  const boxes = [];
  for (const a of actorBounds) {
    if (typeof a?.ndcX !== 'number' || Math.abs(a.ndcX) > 1.05) continue;
    const cx = rx + ((a.ndcX + 1) * 0.5) * w;
    const headNdc = typeof a.headNdcY === 'number' ? a.headNdcY : (a.ndcY ?? 0) + 0.32;
    const midNdc = a.ndcY ?? 0;
    const topY = ry + ((1 - headNdc) * 0.5) * h;
    const midY = ry + ((1 - midNdc) * 0.5) * h;
    const halfW = w * (w > h ? 0.11 : 0.22);
    boxes.push({
      id: a.id,
      cx,
      x: cx - halfW,
      y: Math.max(ry, topY - h * 0.05),
      w: halfW * 2,
      h: Math.max(h * 0.26, (midY - topY) * 1.45),
    });
  }
  return boxes;
}

function rectOverlapArea(a, b) {
  const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ox * oy;
}

function pickClearHudSlot(candidates, actorBoxes) {
  if (!actorBoxes.length) return candidates[0];
  let best = candidates[0];
  let bestScore = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const c = candidates[i];
    let overlap = 0;
    for (const ab of actorBoxes) {
      overlap += rectOverlapArea(c, ab);
    }
    // Slight tie-breaker for preferred ordering
    const score = overlap + i * 0.5;
    if (score < bestScore) {
      bestScore = score;
      best = c;
    }
  }
  return best;
}

function getSystemHudHeader(genre) {
  if (genre === 'zombie') return '[ HỆ THỐNG SINH TỒN MẠT THẾ ]';
  if (genre === 'modern') return '[ HỆ THỐNG ĐÔ THỊ ]';
  if (genre === 'xuanhuan') return '[ HỆ THỐNG HUYỀN HUYỄN ]';
  return '[ HỆ THỐNG TU TIÊN ]';
}

export function drawShadiaoHud(ctx, rect, hudList, t, p, rigMap = null, actorBounds = [], genre = 'xianxia') {
  if (!Array.isArray(hudList) || hudList.length === 0) return { hudOverlapHead: false };
  const { x: rx, y: ry, w, h } = rect;
  const enter = Math.min(1, p / 0.14);
  const easeOut = 1 - Math.pow(1 - enter, 3);
  const isWide = w > h;
  const actorBoxes = toActorHeadBoxes(rect, actorBounds);
  let hudOverlapHead = false;

  ctx.save();
  ctx.beginPath();
  ctx.rect(rx, ry, w, h);
  ctx.clip();

  for (const item of hudList) {
    if (item.type === 'system_ding') {
      // 1) 3D Perspective Translucent Cyan Glassmorphism System Hologram — placed in clear top sky slot!
      const boxW = Math.min(w * (isWide ? 0.31 : 0.84), 560);
      const boxH = Math.min(h * (isWide ? 0.155 : 0.175), 156);
      const slots = isWide
        ? [
            { x: rx + w - boxW - 72, y: ry + h * 0.03, w: boxW, h: boxH },
            { x: rx + (w - boxW) / 2, y: ry + h * 0.025, w: boxW, h: boxH },
            { x: rx + 72, y: ry + h * 0.03, w: boxW, h: boxH },
          ]
        : [
            { x: rx + (w - boxW) / 2, y: ry + h * 0.04, w: boxW, h: boxH },
            { x: rx + (w - boxW) / 2, y: ry + h * 0.11, w: boxW, h: boxH },
          ];
      const chosen = pickClearHudSlot(slots, actorBoxes);
      const bx = chosen.x;
      const by = chosen.y;
      for (const ab of actorBoxes) {
        if (rectOverlapArea(chosen, ab) > 1200) hudOverlapHead = true;
      }

      ctx.save();
      ctx.globalAlpha = 0.94 * easeOut;
      ctx.translate(bx + boxW / 2, by + boxH / 2);
      // Subtle 3D perspective tilt matching Ref 1 Frame 5 floating glass pane!
      if (isWide) ctx.transform(1, -0.055, -0.04, 1, 0, 0);
      ctx.scale(0.86 + easeOut * 0.14, 0.86 + easeOut * 0.14);
      ctx.translate(-boxW / 2, -boxH / 2);

      // Outer holographic bloom glow
      ctx.shadowColor = 'rgba(56, 189, 248, 0.72)';
      ctx.shadowBlur = 24;

      const grad = ctx.createLinearGradient(0, 0, boxW, boxH);
      grad.addColorStop(0, 'rgba(6, 182, 212, 0.32)');
      grad.addColorStop(0.5, 'rgba(14, 116, 144, 0.48)');
      grad.addColorStop(1, 'rgba(15, 23, 42, 0.62)');
      ctx.fillStyle = grad;
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.92)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(0, 0, boxW, boxH, 12);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Holographic tech corner brackets
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 4.5;
      const bLen = 26;
      for (const [cx, cy, dx, dy] of [
        [0, 0, 1, 1],
        [boxW, 0, -1, 1],
        [0, boxH, 1, -1],
        [boxW, boxH, -1, -1],
      ]) {
        ctx.beginPath();
        ctx.moveTo(cx + dx * bLen, cy);
        ctx.lineTo(cx, cy);
        ctx.lineTo(cx, cy + dy * bLen);
        ctx.stroke();
      }

      // Moving diagonal glass sheen & holographic grid scanlines
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.16)';
      ctx.lineWidth = 1.2;
      for (let sy = 18; sy < boxH; sy += 16) {
        ctx.beginPath(); ctx.moveTo(6, sy); ctx.lineTo(boxW - 6, sy); ctx.stroke();
      }
      const sweepX = ((t * 180) % (boxW + 180)) - 90;
      const sheen = ctx.createLinearGradient(sweepX - 45, 0, sweepX + 45, boxH);
      sheen.addColorStop(0, 'rgba(255,255,255,0)');
      sheen.addColorStop(0.5, 'rgba(224,242,254,0.16)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, boxW, boxH);

      // Header (dynamic by genre!)
      ctx.fillStyle = genre === 'zombie' ? '#fbbf24' : '#7dd3fc';
      ctx.font = `800 ${isWide ? 21 : 23}px "Noto Sans", sans-serif`;
      ctx.textAlign = 'left';
      ctx.fillText(getSystemHudHeader(genre), 22, 36);

      // Body
      ctx.fillStyle = '#f8fafc';
      ctx.font = `700 ${isWide ? 24 : 26}px "Noto Sans", sans-serif`;
      const lines = wrapLines(ctx, item.text, boxW - 44).slice(0, 3);
      lines.forEach((ln, idx) => {
        ctx.fillText(ln, 22, 76 + idx * 34);
      });
      ctx.restore();
    } else if (item.type === 'name_tag') {
      // 2) Authentic Sumi-e Brush Calligraphy Vertical Name Tag + Red Seal Stamp (auto-sized + safe inset!)
      const words = String(item.text || '').trim().split(/\s+/).slice(0, 4);
      const fontSize = isWide ? 23 : 22;
      ctx.font = `900 ${fontSize}px "Georgia", "Times New Roman", serif`;
      let maxWordW = 0;
      for (const word of words) {
        maxWordW = Math.max(maxWordW, ctx.measureText(word.slice(0, 10)).width);
      }
      const tagW = Math.max(isWide ? 112 : 94, Math.min(168, Math.ceil(maxWordW + 36)));
      const tagH = Math.min(h * 0.42, 320);
      const safeEdge = isWide ? 128 : 56;
      const ty = ry + h * 0.12;
      const rightSlot = { x: rx + w - tagW - safeEdge, y: ty, w: tagW, h: tagH };
      const leftSlot = { x: rx + safeEdge, y: ty, w: tagW, h: tagH };
      const targetBox = item.actorId ? actorBoxes.find((ab) => ab.id === item.actorId) : null;
      const chosenTag = targetBox
        ? targetBox.cx <= rx + w * 0.5
          ? leftSlot
          : rightSlot
        : pickClearHudSlot([rightSlot, leftSlot], actorBoxes);
      const tx = Math.max(rx + (isWide ? 96 : 40), Math.min(rx + w - tagW - (isWide ? 96 : 40), chosenTag.x));

      ctx.save();
      ctx.globalAlpha = easeOut;
      ctx.translate(0, (1 - easeOut) * -24);

      drawSumieBrushBackdrop(ctx, tx, ty, tagW, tagH, true);

      // Vertical Calligraphy Serif Text
      ctx.fillStyle = '#fefce8';
      ctx.shadowColor = 'rgba(0,0,0,0.85)';
      ctx.shadowBlur = 8;
      ctx.font = `900 ${fontSize}px "Georgia", "Times New Roman", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const usableH = tagH - 64;
      const stepY = usableH / Math.max(1, words.length);
      words.forEach((word, idx) => {
        ctx.fillText(word.slice(0, 10), tx + tagW / 2, ty + 32 + (idx + 0.5) * stepY, tagW - 18);
      });
      ctx.shadowBlur = 0;

      // Traditional Vermilion Red Seal Stamp (Dấu triện đỏ cổ trang!)
      const stampSize = 30;
      const sx = tx + (tagW - stampSize) / 2;
      const sy = ty + tagH - stampSize - 10;
      ctx.fillStyle = '#b91c1c';
      ctx.strokeStyle = '#fecaca';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(sx, sy, stampSize, stampSize, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef2f2';
      ctx.font = '900 17px serif';
      ctx.fillText('印', sx + stampSize / 2, sy + stampSize / 2 + 1);

      ctx.restore();
    } else if (item.type === 'skill_banner') {
      // 3) Flaming Calligraphy Skill Title Banner — ZERO raw emoji! (Ref 2 Frame 2!)
      const bW = Math.min(w * (isWide ? 0.52 : 0.84), 720);
      const bH = 78;
      const bx = rx + (w - bW) / 2;
      const by = ry + h * 0.028;

      ctx.save();
      ctx.globalAlpha = easeOut;
      const punch = 1 + (1 - easeOut) * 0.35;
      ctx.translate(bx + bW / 2, by + bH / 2);
      ctx.scale(punch, punch);
      ctx.translate(-bW / 2, -bH / 2);

      // Sweeping dark sumi-e ink slash
      drawSumieBrushBackdrop(ctx, 0, 0, bW, bH, false);

      // Crimson-gold inner flame aura lines
      const flameLine = ctx.createLinearGradient(0, 0, bW, 0);
      flameLine.addColorStop(0, 'rgba(239,68,68,0)');
      flameLine.addColorStop(0.2, 'rgba(251,146,60,0.95)');
      flameLine.addColorStop(0.5, 'rgba(254,240,138,1)');
      flameLine.addColorStop(0.8, 'rgba(251,146,60,0.95)');
      flameLine.addColorStop(1, 'rgba(239,68,68,0)');
      ctx.fillStyle = flameLine;
      ctx.fillRect(0, 6, bW, 4);
      ctx.fillRect(0, bH - 10, bW, 4);

      // Animated ember sparks floating off the banner
      for (let e = 0; e < 12; e++) {
        const ex = ((e * 73 + t * 140) % bW);
        const ey = bH * 0.5 + Math.sin(t * 9 + e * 1.7) * 32;
        ctx.fillStyle = e % 2 === 0 ? '#fde047' : '#fb923c';
        ctx.beginPath();
        ctx.arc(ex, ey, 2.5 + (e % 3), 0, Math.PI * 2);
        ctx.fill();
      }

      // Fiery metallic gradient bold typography
      const label = String(item.text || '').toUpperCase();
      ctx.font = `900 ${isWide ? 48 : 40}px "Georgia", "Times New Roman", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      ctx.shadowColor = '#dc2626';
      ctx.shadowBlur = 22;
      ctx.lineWidth = 10;
      ctx.strokeStyle = '#450a0a';
      ctx.strokeText(label, bW / 2, bH / 2 + 2);

      const txtGrad = ctx.createLinearGradient(0, 14, 0, bH - 14);
      txtGrad.addColorStop(0, '#fffbeb');
      txtGrad.addColorStop(0.45, '#fde047');
      txtGrad.addColorStop(1, '#f97316');
      ctx.fillStyle = txtGrad;
      ctx.fillText(label, bW / 2, bH / 2 + 2);
      ctx.shadowBlur = 0;

      ctx.restore();
    } else if (item.type === 'realm_badge') {
      // Refined Ancient Jade/Gold Realm Plaque (top-left, no crude emoji!)
      ctx.save();
      ctx.globalAlpha = easeOut;
      const bx = rx + (isWide ? 38 : 22);
      const by = ry + (isWide ? 32 : 24);
      const badgeW = 290;
      const badgeH = 50;

      drawSumieBrushBackdrop(ctx, bx, by, badgeW, badgeH, false);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(bx + 6, by + 6, badgeW - 12, badgeH - 12);

      ctx.fillStyle = '#fef08a';
      ctx.font = '800 22px "Georgia", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`〔 ${item.text} 〕`, bx + badgeW / 2, by + badgeH / 2 + 1);
      ctx.restore();
    } else if (item.type === 'pip_reaction') {
      // 4) Circular PiP Thought / Reaction Inset Medallion — placed clear of character hair/topknots!
      const rad = Math.min(w, h) * (isWide ? 0.112 : 0.125);
      const edgePad = isWide ? 48 : 26;
      const topPad = isWide ? 34 : 30;
      const pipSlots = [
        { x: rx + edgePad, y: ry + topPad, w: rad * 2, h: rad * 2, cx: rx + rad + edgePad, cy: ry + rad + topPad },
        { x: rx + w - rad * 2 - edgePad, y: ry + topPad, w: rad * 2, h: rad * 2, cx: rx + w - rad - edgePad, cy: ry + rad + topPad },
        { x: rx + (w - rad * 2) / 2, y: ry + topPad * 0.7, w: rad * 2, h: rad * 2, cx: rx + w / 2, cy: ry + rad + topPad * 0.7 },
      ];
      // Prefer corner opposite the target actor so thought trail leads cleanly toward them
      const targetBox = actorBoxes.find((b) => b.id === item.actorId);
      const orderedSlots = targetBox && targetBox.cx < rx + w * 0.5 ? [pipSlots[1], pipSlots[0], pipSlots[2]] : pipSlots;
      const chosenPip = pickClearHudSlot(orderedSlots, actorBoxes);
      const cx = chosenPip.cx;
      const cy = chosenPip.cy;
      const trailDir = targetBox && targetBox.cx > cx ? 1 : -1;

      ctx.save();
      ctx.globalAlpha = easeOut;
      ctx.translate(cx, cy);
      ctx.scale(0.75 + easeOut * 0.25, 0.75 + easeOut * 0.25);

      // Comic thought trail bubbles pointing toward the reacting actor
      ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      for (const [bx, by, br] of [
        [trailDir * rad * 0.92, rad * 0.82, rad * 0.15],
        [trailDir * rad * 1.16, rad * 1.06, rad * 0.095],
      ]) {
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Medallion glowing rim
      ctx.shadowColor = 'rgba(56, 189, 248, 0.55)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(241, 245, 249, 0.92)';
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;

      // Clip inside circle and draw live cropped portrait of the target actor!
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, rad - 5, 0, Math.PI * 2);
      ctx.clip();

      const bgG = ctx.createRadialGradient(0, -rad * 0.2, 8, 0, 0, rad);
      bgG.addColorStop(0, '#e0f2fe');
      bgG.addColorStop(1, '#94a3b8');
      ctx.fillStyle = bgG;
      ctx.fillRect(-rad, -rad, rad * 2, rad * 2);

      const rig = rigMap?.get(item.actorId) || (rigMap ? Array.from(rigMap.values())[0] : null);
      if (rig?.getPortraitCanvas) {
        const src = rig.getPortraitCanvas();
        const fb = rig.getFaceBox ? rig.getFaceBox() : { x: 0.3, y: 0.1, w: 0.4, h: 0.35 };
        // Crop generous head+shoulders area centered around faceBox
        const sx = Math.max(0, (fb.x - fb.w * 0.55) * src.width);
        const sy = Math.max(0, (fb.y - fb.h * 0.55) * src.height);
        const sw = Math.min(src.width - sx, fb.w * 2.1 * src.width);
        const sh = Math.min(src.height - sy, fb.h * 2.1 * src.height);
        ctx.drawImage(src, sx, sy, sw, sh, -rad, -rad, rad * 2, rad * 2);
      }
      ctx.restore();

      // Double ink-and-gold outer ring
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(0, 0, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, rad + 3, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
    }
  }

  ctx.restore();
  return { hudOverlapHead };
}

/**
 * Clean Chinese Donghua / Anime Outlined Subtitles — ZERO ugly grey rectangle box!
 */
export function drawShadiaoSubtitles(ctx, fullW, fullH, stageRect, aspectRatio, chunkText, titleText, hasCrowd = false) {
  ctx.save();

  // For 9:16-letterbox mode (Ref 2 @凡十三), draw dramatic episode header above the 16:9 cinema band!
  if (aspectRatio === '9:16-letterbox' && titleText) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 48px "Georgia", "Noto Sans", serif';
    const titleLines = wrapLines(ctx, titleText, fullW * 0.88).slice(0, 2);
    titleLines.forEach((ln, idx) => {
      const ty = stageRect.y - 132 + idx * 60;
      ctx.shadowColor = 'rgba(234, 88, 12, 0.7)';
      ctx.shadowBlur = 14;
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#0f172a';
      ctx.strokeText(ln, fullW / 2, ty);
      const tg = ctx.createLinearGradient(0, ty - 24, 0, ty + 24);
      tg.addColorStop(0, '#fffbeb');
      tg.addColorStop(1, '#facc15');
      ctx.fillStyle = tg;
      ctx.fillText(ln, fullW / 2, ty);
    });
    ctx.shadowBlur = 0;
  }

  if (!chunkText) {
    ctx.restore();
    return;
  }

  const isLandscape = aspectRatio === '16:9';
  const fontSize = isLandscape ? 44 : 50;
  ctx.font = `800 ${fontSize}px "Noto Sans", "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxTextW = fullW * (isLandscape ? 0.78 : 0.84);
  const lines = wrapLines(ctx, chunkText, maxTextW).slice(0, 2);
  const lineH = fontSize * 1.24;

  const baseY =
    aspectRatio === '9:16-letterbox'
      ? stageRect.y + stageRect.h + 115
      : isLandscape
        ? fullH - (hasCrowd ? 156 : 72)
        : fullH - 340;

  lines.forEach((line, idx) => {
    const y = baseY + (idx - (lines.length - 1) / 2) * lineH;
    // Crisp dark ink outline + soft cinematic drop shadow (clean Donghua style — NO grey pill box!)
    ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    ctx.lineWidth = 8;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#090d16';
    ctx.strokeText(line, fullW / 2, y);

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = '#fffef2';
    ctx.fillText(line, fullW / 2, y);
  });

  ctx.restore();
}
