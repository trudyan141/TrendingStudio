/**
 * Live Animated VFX Preview & Modal Inspector (`studio/vfx_preview.js`)
 * Renders real CC0 KanaWorks Sakuga flipbooks, Effekseer textures, and procedural 2D anime overlays
 * directly inside Casting Deck cards and an enlarged inspection modal.
 */

const SAKUGA_BY_VFX = {
  sword_qi: 'light_slash_01',
  zombie_slash: 'dark_slash_01',
  aura_gold: 'light_aura_01',
  aura_dark: 'dark_aura_01',
  explosion: 'fire_impact_01',
  gun_burst: 'fire_impact_02',
  lightning_tribulation: 'thunder_strike_01',
  acid_cloud: 'poison_impact_01',
  comic_burst: 'rock_impact_01',
  energy_clash: 'thunder_impact_02',
};

const TEX_URLS = {
  magic1: '/media/shadiao-vault/vfx/effekseer/01_NextSoft01/Texture/MagicCircle1.png',
  magic4: '/media/shadiao-vault/vfx/effekseer/01_NextSoft01/Texture/MagicCircle4.png',
  intensiveLine: '/media/shadiao-vault/vfx/effekseer/01_Pierre02/Texture/IntensiveLine.png',
  burst2: '/media/shadiao-vault/vfx/effekseer/01_Pierre02/Texture/Burst_2.png',
  thunderBold: '/media/shadiao-vault/vfx/effekseer/01_Pierre02/Texture/Thunder_Bold.png',
};

let sakugaCatalogPromise = null;
const imgCache = new Map();

function loadImg(url) {
  if (!url) return Promise.resolve(null);
  if (imgCache.has(url)) return imgCache.get(url);
  const p = new Promise((resolve) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => resolve(im.naturalWidth > 0 ? im : null);
    im.onerror = () => resolve(null);
    im.src = url;
  });
  imgCache.set(url, p);
  return p;
}

function getSakugaMeta(sakugaId) {
  if (!sakugaId) return Promise.resolve(null);
  if (!sakugaCatalogPromise) {
    sakugaCatalogPromise = fetch('/media/shadiao-vault/vfx/sakuga/catalog.json')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => new Map((data?.assets || []).map((a) => [a.id, a])))
      .catch(() => new Map());
  }
  return sakugaCatalogPromise.then(async (byId) => {
    const meta = byId.get(sakugaId);
    if (!meta) return null;
    const url = `/media/shadiao-vault/vfx/sakuga/assets/${meta.element}/${sakugaId}/${sakugaId}.png`;
    const img = await loadImg(url);
    if (!img) return null;
    const cols = Number(meta.grid?.[0] || 8);
    const rows = Number(meta.grid?.[1] || 8);
    return {
      img,
      cols,
      rows,
      frames: Number(meta.frames || cols * rows),
      cellW: Math.round(img.naturalWidth / cols),
      cellH: Math.round(img.naturalHeight / rows),
    };
  });
}

function drawVein(ctx, x, y, r, rot) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.lineCap = 'round';
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const strokePass = (color, lw) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lw;
    for (const [sx, sy] of corners) {
      ctx.beginPath();
      ctx.moveTo(sx * r * 0.28, sy * r * 0.96);
      ctx.quadraticCurveTo(sx * r * 0.24, sy * r * 0.24, sx * r * 0.96, sy * r * 0.28);
      ctx.stroke();
    }
  };
  strokePass('#020617', Math.max(5, r * 0.34));
  strokePass('#ef4444', Math.max(2.5, r * 0.18));
  ctx.restore();
}

function drawSweatDrop(ctx, x, y, h, alpha) {
  const w = h * 0.62;
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(0, -h * 0.55);
  ctx.bezierCurveTo(w * 0.88, -h * 0.02, w * 0.82, h * 0.52, 0, h * 0.52);
  ctx.bezierCurveTo(-w * 0.82, h * 0.52, -w * 0.88, -h * 0.02, 0, -h * 0.55);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -h * 0.5, 0, h * 0.52);
  g.addColorStop(0, '#f0f9ff');
  g.addColorStop(0.5, '#7dd3fc');
  g.addColorStop(1, '#0284c7');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(2, h * 0.08);
  ctx.strokeStyle = '#020617';
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(-w * 0.22, h * 0.12, w * 0.14, h * 0.16, -0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBearSilhouette(ctx, cx, cy, r) {
  ctx.save();
  ctx.fillStyle = 'rgba(148, 163, 184, 0.16)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx - r * 0.68, cy - r * 0.68, r * 0.28, 0, Math.PI * 2);
  ctx.arc(cx + r * 0.68, cy - r * 0.68, r * 0.28, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawProceduralVfxFrame(ctx, w, h, code, t, assets) {
  ctx.clearRect(0, 0, w, h);
  const bg = ctx.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  bg.addColorStop(0, '#1e293b');
  bg.addColorStop(1, '#020617');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.5;
  const minD = Math.min(w, h);
  const p = (t * 0.6) % 1;

  // 1) Sakuga spritesheet flipbooks
  if (assets.sakuga) {
    const fb = assets.sakuga;
    const idx = Math.floor(p * fb.frames) % fb.frames;
    const col = idx % fb.cols;
    const row = Math.floor(idx / fb.cols);
    const sz = minD * 0.88;
    if (code === 'energy_clash') {
      const midX = cx + Math.sin(t * 14) * w * 0.05;
      const bh = minD * 0.14;
      const gL = ctx.createLinearGradient(0, cy, midX, cy);
      gL.addColorStop(0, '#0284c7');
      gL.addColorStop(1, '#ffffff');
      ctx.fillStyle = gL;
      ctx.fillRect(0, cy - bh / 2, midX, bh);
      const gR = ctx.createLinearGradient(midX, cy, w, cy);
      gR.addColorStop(0, '#ffffff');
      gR.addColorStop(1, '#dc2626');
      ctx.fillStyle = gR;
      ctx.fillRect(midX, cy - bh / 2, w - midX, bh);
    }
    ctx.drawImage(
      fb.img,
      col * fb.cellW,
      row * fb.cellH,
      fb.cellW,
      fb.cellH,
      cx - sz / 2,
      cy - sz / 2,
      sz,
      sz,
    );
  } else if (code === 'magic_array') {
    const sz1 = minD * 0.86;
    const sz2 = minD * 0.62;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    if (assets.magic1) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.7);
      ctx.drawImage(assets.magic1, -sz1 / 2, -sz1 / 2, sz1, sz1);
      ctx.restore();
    } else {
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, sz1 * 0.44, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (assets.magic4) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * 1.1);
      ctx.drawImage(assets.magic4, -sz2 / 2, -sz2 / 2, sz2, sz2);
      ctx.restore();
    }
    ctx.restore();
  } else if (code === 'speedlines') {
    ctx.save();
    if (assets.intensiveLine) {
      ctx.translate(cx, cy);
      ctx.rotate((Math.floor(t * 12) % 4) * 0.16);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.75;
      const sz = Math.max(w, h) * 1.1;
      ctx.drawImage(assets.intensiveLine, -sz / 2, -sz / 2, sz, sz);
    } else {
      ctx.translate(cx, cy);
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.7)';
      const step = Math.floor(t * 14);
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + (step % 3) * 0.04;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * minD * 0.25, Math.sin(a) * minD * 0.25);
        ctx.lineTo(Math.cos(a) * w, Math.sin(a) * w);
        ctx.stroke();
      }
    }
    ctx.restore();
  } else if (code === 'anger_vein') {
    drawBearSilhouette(ctx, cx, cy + minD * 0.08, minD * 0.34);
    const pulse = 1 + Math.sin(t * 14) * 0.14;
    drawVein(ctx, cx + minD * 0.24, cy - minD * 0.16, minD * 0.14 * pulse, -0.18 + Math.sin(t * 8) * 0.06);
  } else if (code === 'sweat_drop') {
    drawBearSilhouette(ctx, cx, cy + minD * 0.08, minD * 0.34);
    const cyc = (t * 1.35) % 1;
    drawSweatDrop(ctx, cx + minD * 0.26, cy - minD * 0.14 + cyc * minD * 0.12, minD * 0.28, cyc > 0.85 ? (1 - cyc) / 0.15 : 0.96);
  } else if (code === 'question_marks') {
    drawBearSilhouette(ctx, cx, cy + minD * 0.18, minD * 0.26);
    ctx.font = `900 ${Math.round(minD * 0.24)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#020617';
    ctx.fillStyle = '#fde047';
    const bob = Math.sin(t * 8) * 4;
    for (let i = 0; i < 3; i++) {
      const qx = cx + (i - 1) * minD * 0.28;
      const qy = cy - minD * 0.12 + bob + (i === 1 ? -6 : 0);
      ctx.strokeText('?', qx, qy);
      ctx.fillText('?', qx, qy);
    }
  } else if (code === 'system_ding') {
    const bw = w * 0.72;
    const bh = h * 0.56;
    const bx = cx - bw / 2;
    const by = cy - bh / 2 + Math.sin(t * 4) * 3;
    ctx.fillStyle = 'rgba(8, 47, 73, 0.85)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = `700 ${Math.max(10, Math.round(minD * 0.11))}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('[ HỆ THỐNG: ĐING! ]', cx, cy - minD * 0.04);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = `${Math.max(9, Math.round(minD * 0.09))}px sans-serif`;
    ctx.fillText('+999 Điểm Cấp Độ', cx, cy + minD * 0.14);
  } else if (code === 'crow_flyby') {
    const crowX = w * (1.1 - p * 1.2);
    const crowY = cy + Math.sin(t * 9) * minD * 0.08;
    const wing = Math.sin(t * 20) * 10;
    ctx.save();
    ctx.translate(crowX, crowY);
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 7, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4, -2);
    ctx.quadraticCurveTo(4, -18 + wing, 14, -8 + wing * 0.6);
    ctx.lineTo(4, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = `900 ${Math.max(11, Math.round(minD * 0.12))}px sans-serif`;
    ctx.fillText('• • •', 22, 4);
    ctx.restore();
  } else if (code === 'impact_bw') {
    const flash = p < 0.18;
    ctx.fillStyle = flash ? 'rgba(255,255,255,0.22)' : 'rgba(2,6,23,0.72)';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = flash ? '#0f172a' : '#f8fafc';
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * minD * 0.2, Math.sin(a) * minD * 0.2);
      ctx.lineTo(Math.cos(a - 0.04) * w, Math.sin(a - 0.04) * w);
      ctx.lineTo(Math.cos(a + 0.04) * w, Math.sin(a + 0.04) * w);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(239,68,68,0.65)';
    ctx.lineWidth = 4;
    ctx.strokeRect(-w / 2 + 4, -h / 2 + 2, w - 8, h - 4);
    ctx.strokeStyle = 'rgba(56,189,248,0.65)';
    ctx.strokeRect(-w / 2 + 1, -h / 2 + 1, w - 2, h - 2);
    ctx.restore();
  } else if (code === 'domain_dark') {
    const r = minD * 0.34;
    const g = ctx.createRadialGradient(cx, cy, r * 0.55, cx, cy, r * 1.35);
    g.addColorStop(0, '#04040a');
    g.addColorStop(0.72, '#04040a');
    g.addColorStop(0.86, '#ef4444');
    g.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const a = t * 1.8 + (i * Math.PI) / 3;
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.arc(cx + Math.cos(a) * r * 1.05, cy + Math.sin(a) * r * 1.05, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (code === 'ten_thousand_swords') {
    for (let i = -3; i <= 3; i++) {
      const sx = cx + i * (w * 0.1);
      const sy = cy - Math.abs(i) * 4 + Math.sin(t * 5 + i) * 4;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(i * 0.08);
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, minD * 0.24);
      ctx.lineTo(-4, -minD * 0.2);
      ctx.lineTo(0, -minD * 0.3);
      ctx.lineTo(4, -minD * 0.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  } else if (code === 'sniper_lock') {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2;
    const rr = minD * (0.3 + Math.sin(t * 6) * 0.03);
    ctx.beginPath();
    ctx.arc(cx, cy, rr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - rr * 1.3, cy);
    ctx.lineTo(cx + rr * 1.3, cy);
    ctx.moveTo(cx, cy - rr * 1.3);
    ctx.lineTo(cx, cy + rr * 1.3);
    ctx.stroke();
  } else if (code === 'weapon_summon' || code === 'afterimage') {
    const rr = minD * 0.34;
    ctx.strokeStyle = code === 'weapon_summon' ? '#22d3ee' : '#a78bfa';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      ctx.globalAlpha = 0.3 + i * 0.28;
      ctx.beginPath();
      ctx.arc(cx + (i - 1) * (code === 'afterimage' ? 14 : 0), cy, rr * (1 - i * 0.15), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // 2) Optional Vault/Upload/AI Custom Texture overlay (additive screen blend removes black bg!)
  if (assets.customImg) {
    const sz = minD * 0.78 * (0.94 + Math.sin(t * 4) * 0.05);
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = 0.94;
    ctx.drawImage(assets.customImg, cx - sz / 2, cy - sz / 2, sz, sz);
    ctx.restore();
  }
  if (assets.tint) {
    ctx.save();
    ctx.globalCompositeOperation = 'color';
    ctx.globalAlpha = 0.52;
    ctx.fillStyle = assets.tint;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

export function startVfxCanvasPreview(canvas, vfxCode, customImgUrl = '', tint = '', sakugaOverrideId = '') {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};

  const assets = { sakuga: null, customImg: null, magic1: null, magic4: null, intensiveLine: null, tint };
  const sakugaId = sakugaOverrideId || SAKUGA_BY_VFX[vfxCode];
  if (sakugaId) getSakugaMeta(sakugaId).then((m) => { assets.sakuga = m; });
  if (customImgUrl && !sakugaOverrideId) loadImg(customImgUrl).then((im) => { assets.customImg = im; });
  if (vfxCode === 'magic_array') {
    loadImg(TEX_URLS.magic1).then((im) => { assets.magic1 = im; });
    loadImg(TEX_URLS.magic4).then((im) => { assets.magic4 = im; });
  } else if (vfxCode === 'speedlines') {
    loadImg(TEX_URLS.intensiveLine).then((im) => { assets.intensiveLine = im; });
  }

  let rafId = 0;
  let lastDraw = 0;
  let stopped = false;
  const t0 = performance.now();

  const tick = (now) => {
    if (stopped || !canvas.isConnected) return;
    if (now - lastDraw >= 38) {
      lastDraw = now;
      drawProceduralVfxFrame(ctx, canvas.width, canvas.height, vfxCode, (now - t0) / 1000, assets);
    }
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
  return () => {
    stopped = true;
    cancelAnimationFrame(rafId);
  };
}

function toVaultMediaUrl(filePath) {
  if (!filePath || filePath.includes('://')) return '';
  const clean = String(filePath).replace(/\\/g, '/').replace(/^\/+/, '');
  if (clean.startsWith('workspace/assets/shadiao_vault/')) {
    return `/media/shadiao-vault/${clean.slice('workspace/assets/shadiao_vault/'.length)}`;
  }
  if (clean.startsWith('workspace/output/')) {
    return `/media/output/${clean.slice('workspace/output/'.length)}`;
  }
  return '';
}

function extractSakugaIdFromItem(it) {
  const fp = String(it?.filePath || '');
  const m = fp.match(/\/sakuga\/assets\/[^/]+\/([^/]+)\/\1\.png$/i);
  if (m) return m[1];
  if (String(it?.id || '').startsWith('vfx_sakuga_')) return String(it.id).slice('vfx_sakuga_'.length);
  return '';
}

function inferVfxCodeForVaultItem(it, fallbackCode) {
  const fp = String(it?.filePath || '');
  if (fp.startsWith('vfx://')) return fp.slice(6);
  const tags = (it?.tags || []).map((t) => String(t).toLowerCase());
  const known = [
    'magic_array', 'energy_clash', 'sword_qi', 'ten_thousand_swords', 'domain_dark',
    'lightning_tribulation', 'aura_gold', 'aura_dark', 'explosion', 'gun_burst',
    'sniper_lock', 'zombie_slash', 'acid_cloud', 'speedlines', 'impact_bw',
    'comic_burst', 'system_ding', 'anger_vein', 'sweat_drop', 'question_marks', 'crow_flyby',
  ];
  for (const k of known) {
    if (tags.includes(k)) return k;
  }
  return fallbackCode || 'comic_burst';
}

export function openVfxVaultPickerModal({ slot, items = [], scenesList = [], onApply, onUpload }) {
  const existing = document.getElementById('vfx-vault-picker-modal');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'vfx-vault-picker-modal';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:9999;background:rgba(2,6,23,.84);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;';

  const card = document.createElement('div');
  card.style.cssText =
    'width:min(860px,100%);max-height:90vh;overflow:hidden;background:#0f172a;border:1px solid rgba(56,189,248,.45);border-radius:14px;padding:16px;display:flex;flex-direction:column;gap:12px;color:#e2e8f0;box-shadow:0 24px 60px rgba(0,0,0,.7);';

  const header = document.createElement('div');
  header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;';
  header.innerHTML = `<div><strong style="font-size:15px">📂 Kho VFX — Xem Trước & Chọn cho "${slot.label}"</strong> <code style="font-size:12px;color:#7dd3fc">${slot.id}</code></div>`;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-sm';
  closeBtn.textContent = '✕ Đóng';
  header.append(closeBtn);

  // Filter & search bar
  const filterBar = document.createElement('div');
  filterBar.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center;';
  const searchInp = document.createElement('input');
  searchInp.type = 'search';
  searchInp.placeholder = 'Tìm theo tên, tag (vd: explosion, sword, system, modern…)';
  searchInp.style.cssText = 'flex:1;min-width:200px;font-size:12.5px;';

  const catTabs = [
    ['all', 'Tất cả'],
    ['sakuga', '🎞️ Sakuga Động'],
    ['builtin', '⚡ Chuẩn 3D/Anime'],
    ['png', '🖼️ Overlay PNG'],
  ];
  let activeCat = 'all';
  const tabBtns = new Map();
  const tabBox = document.createElement('div');
  tabBox.style.cssText = 'display:flex;gap:4px;flex-wrap:wrap;';
  for (const [k, lbl] of catTabs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-sm';
    b.textContent = lbl;
    b.onclick = () => {
      activeCat = k;
      renderList();
    };
    tabBtns.set(k, b);
    tabBox.append(b);
  }
  filterBar.append(searchInp, tabBox);

  // Split pane: list left + live animated preview right
  const split = document.createElement('div');
  split.style.cssText = 'display:grid;grid-template-columns:minmax(220px,1fr) minmax(280px,1.2fr);gap:12px;min-height:320px;max-height:60vh;';

  const listPane = document.createElement('div');
  listPane.style.cssText = 'overflow-y:auto;display:flex;flex-direction:column;gap:6px;padding-right:4px;border-right:1px solid rgba(148,163,184,.18);';

  const previewPane = document.createElement('div');
  previewPane.style.cssText = 'display:flex;flex-direction:column;gap:10px;';

  const canvas = document.createElement('canvas');
  canvas.width = 440;
  canvas.height = 230;
  canvas.style.cssText = 'width:100%;height:auto;border-radius:10px;border:1px solid rgba(56,189,248,.35);background:#020617;';

  const itemInfo = document.createElement('div');
  itemInfo.style.cssText = 'font-size:12px;line-height:1.4;color:#cbd5e1;';

  const actionRow = document.createElement('div');
  actionRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;';
  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'btn btn-sm primary';
  applyBtn.textContent = '✅ Áp dụng VFX này (Apply)';

  const scenePrevBtn = document.createElement('button');
  scenePrevBtn.type = 'button';
  scenePrevBtn.className = 'btn btn-sm';
  scenePrevBtn.textContent = '🔍 Xem thử trên cảnh';
  actionRow.append(applyBtn, scenePrevBtn);

  const uploadBox = document.createElement('div');
  uploadBox.style.cssText = 'margin-top:auto;padding-top:8px;border-top:1px solid rgba(148,163,184,.18);display:flex;flex-direction:column;gap:4px;';
  const upLbl = document.createElement('label');
  upLbl.className = 'hint';
  upLbl.style.fontSize = '11px';
  upLbl.textContent = 'Hoặc tải file PNG/Spritesheet mới từ máy vào Kho:';
  const upInp = document.createElement('input');
  upInp.type = 'file';
  upInp.accept = 'image/png,image/jpeg,image/webp';
  uploadBox.append(upLbl, upInp);

  previewPane.append(canvas, itemInfo, actionRow, uploadBox);
  split.append(listPane, previewPane);

  let selectedItem = items.find((it) => it.id === slot.selectedAssetId) || items[0] || null;
  let stopCanvas = null;

  const selectAndPreview = (it) => {
    selectedItem = it;
    if (stopCanvas) {
      stopCanvas();
      stopCanvas = null;
    }
    if (!it) {
      itemInfo.innerHTML = '<span class="hint">Không có VFX khớp bộ lọc.</span>';
      applyBtn.disabled = true;
      return;
    }
    applyBtn.disabled = false;
    const sakId = extractSakugaIdFromItem(it);
    const mediaUrl = toVaultMediaUrl(it.previewPath || it.filePath);
    const vCode = inferVfxCodeForVaultItem(it, slot.id);
    stopCanvas = startVfxCanvasPreview(canvas, vCode, mediaUrl, slot.vfxTint || '', sakId);

    const tagsTxt = (it.tags || []).slice(0, 8).join(', ');
    itemInfo.innerHTML = `
      <div style="font-weight:700;color:#f8fafc;font-size:13.5px">${it.name}</div>
      <div style="color:#94a3b8;margin:2px 0"><code>${it.id}</code> · Nguồn: <b>${it.source || 'cc0'}</b></div>
      ${it.description ? `<div style="margin-top:4px">${it.description}</div>` : ''}
      ${tagsTxt ? `<div style="margin-top:4px;color:#7dd3fc;font-size:11px">Tags: ${tagsTxt}</div>` : ''}
    `;

    listPane.querySelectorAll('[data-vfx-id]').forEach((el) => {
      const isActive = el.dataset.vfxId === it.id;
      el.style.borderColor = isActive ? '#38bdf8' : 'rgba(148,163,184,.2)';
      el.style.background = isActive ? 'rgba(14,116,144,.32)' : 'rgba(15,23,42,.7)';
    });
  };

  const renderList = () => {
    for (const [k, b] of tabBtns) {
      b.style.borderColor = k === activeCat ? '#38bdf8' : '';
      b.style.background = k === activeCat ? 'rgba(14,116,144,.32)' : '';
    }
    const needle = searchInp.value.trim().toLowerCase();
    const filtered = items.filter((it) => {
      const sakId = extractSakugaIdFromItem(it);
      const isBuiltin = String(it.filePath || '').startsWith('vfx://') || String(it.filePath || '').endsWith('.efkefc');
      if (activeCat === 'sakuga' && !sakId) return false;
      if (activeCat === 'builtin' && !isBuiltin) return false;
      if (activeCat === 'png' && (sakId || isBuiltin)) return false;
      if (!needle) return true;
      return `${it.name} ${it.id} ${it.description || ''} ${(it.tags || []).join(' ')}`.toLowerCase().includes(needle);
    });

    listPane.replaceChildren();
    if (!filtered.length) {
      listPane.innerHTML = '<div class="hint" style="padding:12px;">Không có VFX nào khớp tìm kiếm.</div>';
      selectAndPreview(null);
      return;
    }

    filtered.forEach((it) => {
      const row = document.createElement('button');
      row.type = 'button';
      row.dataset.vfxId = it.id;
      row.style.cssText =
        'text-align:left;padding:8px 10px;border-radius:8px;border:1px solid rgba(148,163,184,.2);background:rgba(15,23,42,.7);color:#e2e8f0;cursor:pointer;display:flex;flex-direction:column;gap:2px;';
      const sakId = extractSakugaIdFromItem(it);
      const icon = sakId ? '🎞️' : String(it.filePath || '').startsWith('vfx://') ? '⚡' : '🖼️';
      row.innerHTML = `
        <div style="font-size:12.5px;font-weight:600">${icon} ${it.name}</div>
        <div style="font-size:11px;color:#94a3b8">${it.source || 'cc0'} · ${(it.tags || []).slice(0, 4).join(', ')}</div>
      `;
      row.onclick = () => selectAndPreview(it);
      listPane.append(row);
    });

    const keep = filtered.find((it) => it.id === selectedItem?.id) || filtered[0];
    selectAndPreview(keep);
  };

  searchInp.oninput = () => renderList();

  const cleanup = () => {
    if (stopCanvas) stopCanvas();
    overlay.remove();
    window.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') cleanup();
  };
  closeBtn.onclick = cleanup;
  overlay.onclick = (e) => {
    if (e.target === overlay) cleanup();
  };
  window.addEventListener('keydown', onKey);

  applyBtn.onclick = async () => {
    if (!selectedItem) return;
    applyBtn.disabled = true;
    applyBtn.textContent = '⏳ Đang áp dụng…';
    try {
      await onApply?.(selectedItem);
      cleanup();
    } finally {
      applyBtn.disabled = false;
      applyBtn.textContent = '✅ Áp dụng VFX này (Apply)';
    }
  };

  scenePrevBtn.onclick = () => {
    if (!selectedItem) return;
    const sakId = extractSakugaIdFromItem(selectedItem);
    const mediaUrl = sakId ? '' : toVaultMediaUrl(selectedItem.previewPath || selectedItem.filePath);
    const vCode = inferVfxCodeForVaultItem(selectedItem, slot.id);
    openVfxPreviewModal({
      slot: { ...slot, id: vCode, label: selectedItem.name, description: selectedItem.description, selectedSource: selectedItem.source },
      scenesList,
      customImgUrl: mediaUrl,
    });
  };

  upInp.onchange = async () => {
    const file = upInp.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      await onUpload?.(reader.result, file.name);
      cleanup();
    };
    reader.readAsDataURL(file);
  };

  card.append(header, filterBar, split);
  overlay.append(card);
  document.body.append(overlay);
  renderList();
}

export function openVfxPreviewModal({ slot, scenesList = [], customImgUrl = '' }) {
  const existing = document.getElementById('vfx-preview-modal');
  if (existing) existing.remove();

  const overlay = document.createElement('div');
  overlay.id = 'vfx-preview-modal';
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:9999;background:rgba(2,6,23,.82);backdrop-filter:blur(4px);display:flex;align-items:center;justify-content:center;padding:16px;';

  const card = document.createElement('div');
  card.style.cssText =
    'width:min(560px,100%);background:#0f172a;border:1px solid rgba(56,189,248,.4);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:12px;color:#e2e8f0;box-shadow:0 24px 60px rgba(0,0,0,.6);';

  const header = document.createElement('div');
  header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;gap:8px;';
  header.innerHTML = `<div><strong style="font-size:15px">⚔️ ${slot.label}</strong> <code style="font-size:12px;color:#7dd3fc">${slot.id}</code></div>`;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-sm';
  closeBtn.textContent = '✕ Đóng';
  header.append(closeBtn);

  const canvas = document.createElement('canvas');
  canvas.width = 480;
  canvas.height = 256;
  canvas.style.cssText = 'width:100%;height:auto;border-radius:8px;border:1px solid rgba(148,163,184,.25);background:#020617;';

  const desc = document.createElement('div');
  desc.className = 'hint';
  desc.style.fontSize = '12.5px';
  desc.textContent = `${slot.description || ''} · Nguồn: ${slot.selectedSource || 'cc0_builtin'}`;

  const usedScenes = scenesList.filter((sc) => Array.isArray(sc.vfx) && sc.vfx.includes(slot.id));
  const sceneBox = document.createElement('div');
  sceneBox.style.cssText = 'max-height:150px;overflow:auto;display:flex;flex-direction:column;gap:4px;font-size:12px;';
  if (usedScenes.length === 0) {
    sceneBox.innerHTML = '<span class="hint">Chưa có cảnh nào gắn mã VFX này.</span>';
  } else {
    const title = document.createElement('div');
    title.style.cssText = 'font-weight:600;color:#93c5fd;';
    title.textContent = `Xuất hiện ở ${usedScenes.length} cảnh trong tập này:`;
    sceneBox.append(title);
    for (const sc of usedScenes) {
      const row = document.createElement('div');
      row.style.cssText = 'padding:4px 8px;border-radius:6px;background:rgba(15,23,42,.8);border:1px solid rgba(148,163,184,.16);';
      row.textContent = `#S${sc.id}: "${(sc.narration || '').slice(0, 90)}${(sc.narration || '').length > 90 ? '…' : ''}"`;
      sceneBox.append(row);
    }
  }

  const cleanup = () => {
    overlay.remove();
    window.removeEventListener('keydown', onKey);
  };
  const onKey = (e) => {
    if (e.key === 'Escape') cleanup();
  };
  closeBtn.onclick = cleanup;
  overlay.onclick = (e) => {
    if (e.target === overlay) cleanup();
  };
  window.addEventListener('keydown', onKey);

  card.append(header, canvas, desc, sceneBox);
  overlay.append(card);
  document.body.append(overlay);
  startVfxCanvasPreview(canvas, slot.id, customImgUrl, slot.vfxTint || '');
}
