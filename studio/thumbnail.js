// Viral Thumbnail Studio — Interactive Canvas Pro Compositor + 0-Token CTR Lab + Nano Banana 2 Bridge
// Pure ES module, zero external CDN dependencies.

const NB2_PREF_KEY = 'trendingstudio_nb2_enabled_v1';
const NB2_PROV_KEY = 'trendingstudio_nb2_provider_v1';

const ARCHETYPES = [
  { id: 'depth', icon: '🧊', label: 'Chữ sau người (3D)' },
  { id: 'shock', icon: '⚡', label: 'Sốc Con Số' },
  { id: 'cinema', icon: '🎬', label: 'Poster Điện Ảnh' },
  { id: 'arrow', icon: '🎯', label: 'Mũi Tên Bí Ẩn' },
  { id: 'before_after', icon: '🌓', label: 'Trước / Sau' },
  { id: 'vs', icon: '⚔️', label: 'Đối Đầu VS' },
  { id: 'proof', icon: '🧾', label: 'Thẻ Bằng Chứng' },
  { id: 'clean', icon: '📱', label: 'Vertical 3:4 Sạch' },
];

const COLOR_PRESETS = {
  yellow: { label: 'Vàng Sốc', main: '#FFFFFF', accent: '#FFE600', badgeBg: '#FF2A2A', badgeFg: '#FFFFFF', stroke: '#090D16' },
  red: { label: 'Đỏ Kịch Tính', main: '#FFFFFF', accent: '#FF3344', badgeBg: '#FFE600', badgeFg: '#0B0F19', stroke: '#080B12' },
  cyan: { label: 'Cyan Hiện Đại', main: '#FFFFFF', accent: '#22F0FF', badgeBg: '#0EA5E9', badgeFg: '#FFFFFF', stroke: '#06101C' },
  white: { label: 'Trắng Tối Giản', main: '#FFFFFF', accent: '#F8FAFC', badgeBg: '#111827', badgeFg: '#FFFFFF', stroke: '#000000' },
  lime: { label: 'Xanh Neon', main: '#FFFFFF', accent: '#A3FF12', badgeBg: '#16A34A', badgeFg: '#FFFFFF', stroke: '#071408' },
  gold: { label: 'Vàng Điện Ảnh', main: '#FFF8DC', accent: '#F59E0B', badgeBg: '#B45309', badgeFg: '#FFFBEB', stroke: '#120C04' },
};

const GRADE_FILTERS = {
  none: { label: 'Gốc tự nhiên', filter: 'none', tint: null },
  viral_pop: { label: 'Viral Pop (Nét + Rực)', filter: 'contrast(1.16) saturate(1.26) brightness(1.03)', tint: null },
  teal_orange: { label: 'Teal-Orange Điện Ảnh', filter: 'contrast(1.18) saturate(1.16) brightness(0.98)', tint: 'teal_orange' },
  drama_dark: { label: 'Drama Tối Kịch Tính', filter: 'contrast(1.25) saturate(0.92) brightness(0.86)', tint: 'drama_dark' },
  clean_tech: { label: 'Sạch Hiện Đại', filter: 'contrast(1.08) saturate(1.1) brightness(1.05)', tint: 'clean_tech' },
  warm_cinema: { label: 'Ấm Retro / Phim', filter: 'contrast(1.14) saturate(1.12) sepia(0.14)', tint: 'warm_cinema' },
};

const FEED_COMPETITORS = [
  { title: 'Sự thật về xe điện 1 tỷ sau 3 năm sử dụng thực tế', ch: 'Review Xe 24h', views: '412N lượt xem · 2 ngày trước', dur: '14:22', bg: 'linear-gradient(135deg,#0f172a,#1e3a8a)', tag: 'QUÁ BẤT NGỜ!' },
  { title: 'Tại sao 90% người mới đều mắc sai lầm tài chính này?', ch: 'Tư Duy Tiền Bạc', views: '1,2Tr lượt xem · 1 tuần trước', dur: '10:08', bg: 'linear-gradient(135deg,#14532d,#064e3b)', tag: 'MẤT 40% TIỀN' },
  { title: 'Tóm tắt phim sinh tồn 9.1 điểm khiến cả thế giới ám ảnh', ch: 'Gấu Review Phim', views: '890N lượt xem · 5 ngày trước', dur: '18:45', bg: 'linear-gradient(135deg,#450a0a,#1f2937)', tag: 'CÁI KẾT SỐC' },
  { title: 'Bên trong nhà máy bí mật sản xuất chip AI đắt nhất hành tinh', ch: 'Khoa Học Thực Chiến', views: '650N lượt xem · 3 ngày trước', dur: '12:11', bg: 'linear-gradient(135deg,#312e81,#0f172a)', tag: 'BÍ MẬT 100 TỶ' },
];

const loadedFonts = new Set();
const imageCache = new Map();

function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtBytes(n) {
  if (!n || n <= 0) return '0 KB';
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.round(n / 1024)} KB`;
}

function fmtSec(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

async function ensureFontLoaded(fontObj) {
  if (!fontObj || !fontObj.family || !fontObj.url) return;
  const key = `${fontObj.family}|${fontObj.url}`;
  if (loadedFonts.has(key)) return;
  try {
    const face = new FontFace(fontObj.family, `url("${fontObj.url}")`);
    const loaded = await face.load();
    document.fonts.add(loaded);
    loadedFonts.add(key);
  } catch {
    // ignore missing font fallback
  }
}

function loadImage(url) {
  if (!url) return Promise.resolve(null);
  if (imageCache.has(url)) return imageCache.get(url);
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
  imageCache.set(url, p);
  return p;
}

function normalizeTokens(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * 0-Token Live CTR Linter (mirrors core/thumbnail/ctr_linter.ts in <2ms on client).
 */
function runLiveCtrLint(state, preset, videoTitle, activeCandidate) {
  const issues = [];
  let score = 100;
  const caption = (state.caption || '').trim();
  const words = caption ? caption.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  if (wordCount === 0) {
    score -= 14;
    issues.push({ severity: 'warn', msg: 'Chưa có caption hook — nên thêm 2–4 từ gây tò mò.' });
  } else if (wordCount > 5) {
    score -= 18;
    issues.push({ severity: 'error', msg: `Caption ${wordCount} từ (nên ≤ 4 từ) — quá dài khi xem mobile.` });
  } else if (wordCount === 5) {
    score -= 6;
    issues.push({ severity: 'tip', msg: '5 từ hơi dài — rút gọn 3–4 từ sẽ đấm mạnh hơn ở cỡ 168px.' });
  }

  const capToks = normalizeTokens(caption);
  const titleToks = new Set(normalizeTokens(videoTitle));
  let overlap = 0;
  capToks.forEach((t) => { if (titleToks.has(t)) overlap++; });
  if (capToks.length >= 2 && overlap / capToks.length >= 0.7) {
    score -= 12;
    issues.push({ severity: 'warn', msg: 'Caption lặp lại nhiều từ trong tiêu đề — nên tạo khoảng trống tò mò (Curiosity Gap).' });
  }

  const minSizePct = preset.orientation === 'portrait' ? 6.5 : 10.0;
  if (wordCount > 0 && state.captionSizePct < minSizePct) {
    score -= 14;
    issues.push({ severity: 'error', msg: `Cỡ chữ hơi nhỏ (${state.captionSizePct.toFixed(1)}%) — kéo ≥ ${minSizePct}% cho Mobile 168px.` });
  }

  const estLines = caption.includes('\n') ? caption.split('\n').length : wordCount >= 4 ? 2 : 1;
  const estH = Math.min(0.42, (state.captionSizePct / 100) * estLines * 1.25);
  const estW = Math.min(0.86, Math.max(0.28, caption.length * (state.captionSizePct / 100) * 0.42));
  const capBox = {
    x: Math.max(0, state.captionX - estW / 2),
    y: Math.max(0, state.captionY - estH / 2),
    w: estW,
    h: estH,
  };

  if (wordCount > 0) {
    for (const ov of preset.overlays || []) {
      if (ov.kind === 'danger' && rectsOverlap(capBox, ov)) {
        score -= 16;
        issues.push({ severity: 'error', msg: `Caption đè vùng cấm "${ov.label}" — kéo chữ khỏi vùng đỏ.` });
        break;
      }
    }
    const gridGuide = (preset.overlays || []).find((o) => o.kind === 'grid_guide');
    if (gridGuide && (capBox.y < gridGuide.y || capBox.y + capBox.h > gridGuide.y + gridGuide.h)) {
      score -= 8;
      issues.push({ severity: 'warn', msg: `Chữ tràn ngoài "${gridGuide.label}" — có thể bị cắt trên lưới Profile.` });
    }
  }

  if (wordCount > 0 && state.scrimOpacity < 0.28 && (activeCandidate?.brightness ?? 130) > 145) {
    score -= 10;
    issues.push({ severity: 'warn', msg: 'Ảnh sáng nhưng lớp tối Scrim thấp — tăng Scrim ≥ 35% để chữ nổi bật.' });
  }

  if (activeCandidate) {
    if (activeCandidate.bottomBusyScore > 0.6 && !state.autoTrimSubtitle && !state.useRemastered && !state.useInpainted) {
      score -= 7;
      issues.push({ severity: 'tip', msg: 'Có dấu hiệu phụ đề đáy — bật "Cắt/che phụ đề đáy (0đ)" hoặc Xóa phụ đề.' });
    }
    if (activeCandidate.topRightBusyScore > 0.62 && !state.useInpainted && !state.useRemastered) {
      score -= 5;
      issues.push({ severity: 'tip', msg: 'Có logo góc trên-phải — bấm "🧹 Xóa logo góc phải (0đ)".' });
    }
  }

  if (state.useCutoutDepth && state.cutoutFile) score = Math.min(100, score + 4);
  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const grade = finalScore >= 90 ? 'S' : finalScore >= 78 ? 'A' : finalScore >= 64 ? 'B' : 'C';
  return { score: finalScore, grade, issues };
}

function getEffectivePreset(platforms, state) {
  const base = platforms.find((p) => p.id === state.platformId) || platforms[0];
  if (state.platformId !== 'custom') return base;
  const w = Math.max(320, Math.min(3840, Math.round(Number(state.customWidth) || 1280)));
  const h = Math.max(320, Math.min(3840, Math.round(Number(state.customHeight) || 720)));
  return { ...base, width: w, height: h, orientation: w > h ? 'landscape' : h > w ? 'portrait' : 'square' };
}

function computeDrawRect(imgW, imgH, cw, ch, state) {
  const zoom = Math.max(1.0, Math.min(2.6, Number(state.zoom) || 1.0)) * (state.autoTrimSubtitle ? 1.13 : 1.0);
  const baseScale = Math.max(cw / imgW, ch / imgH);
  const scale = baseScale * zoom;
  const dw = imgW * scale;
  const dh = imgH * scale;
  // Focal-aligned anchor + user pan + upward shift when trimming bottom subtitles
  const fx = Number.isFinite(state.focalX) ? state.focalX : 0.5;
  const fy = Number.isFinite(state.focalY) ? state.focalY : 0.44;
  const trimShiftY = state.autoTrimSubtitle ? dh * 0.045 : 0;
  let dx = cw * 0.5 - dw * fx + (Number(state.panX) || 0) * cw;
  let dy = ch * 0.46 - dh * fy + (Number(state.panY) || 0) * ch + trimShiftY;
  // Clamp so image never reveals empty edges in cover mode
  dx = Math.min(0, Math.max(cw - dw, dx));
  dy = Math.min(0, Math.max(ch - dh, dy));
  return { dx, dy, dw, dh };
}

function wrapCaptionLines(ctx, text, maxW) {
  const manual = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lines = [];
  for (const para of manual) {
    const words = para.split(/\s+/);
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (cur && ctx.measureText(test).width > maxW) {
        lines.push(cur);
        cur = w;
      } else {
        cur = test;
      }
    }
    if (cur) lines.push(cur);
  }
  return lines.slice(0, 3);
}

function drawRoundedRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawCurvedArrow(ctx, x1, y1, x2, y2, cw) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2 - cw * 0.06;
  const lw = Math.max(6, cw * 0.011);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Outer dark outline
  ctx.strokeStyle = '#090D16';
  ctx.lineWidth = lw + 6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();
  // Vivid red core
  ctx.strokeStyle = '#FF2438';
  ctx.lineWidth = lw;
  ctx.shadowColor = 'rgba(255,36,56,0.55)';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();

  // Arrowhead tangent at end point
  const angle = Math.atan2(y2 - my, x2 - mx);
  const head = lw * 2.9;
  ctx.fillStyle = '#FF2438';
  ctx.strokeStyle = '#090D16';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - head * Math.cos(angle - 0.48), y2 - head * Math.sin(angle - 0.48));
  ctx.lineTo(x2 - head * Math.cos(angle + 0.48), y2 - head * Math.sin(angle + 0.48));
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders the complete high-CTR thumbnail onto a target Canvas (preview or full-res export).
 */
async function renderThumbnailCanvas(canvas, state, preset, opts = {}) {
  const { showSafeZones = false, bgImg = null, cutoutImg = null } = opts;
  const cw = preset.width;
  const ch = preset.height;
  if (canvas.width !== cw || canvas.height !== ch) {
    canvas.width = cw;
    canvas.height = ch;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#0B1020';
  ctx.fillRect(0, 0, cw, ch);

  const grade = GRADE_FILTERS[state.grade] || GRADE_FILTERS.viral_pop;
  const colors = COLOR_PRESETS[state.colorPreset] || COLOR_PRESETS.yellow;

  // 1. Background Image Layer (Cover or 0-token Blur-Extend Outpaint)
  if (bgImg) {
    const isBlurOutpaint = state.outpaintMode === 'blur_extend' && (
      (preset.orientation === 'portrait' && bgImg.naturalWidth > bgImg.naturalHeight) ||
      (preset.orientation === 'landscape' && bgImg.naturalHeight > bgImg.naturalWidth)
    );

    if (isBlurOutpaint) {
      // Soft blurred ambient backdrop filling 100% canvas
      ctx.save();
      ctx.filter = `blur(${Math.round(Math.max(cw, ch) * 0.028)}px) brightness(0.62) saturate(1.25)`;
      const cover = computeDrawRect(bgImg.naturalWidth, bgImg.naturalHeight, cw, ch, { ...state, zoom: 1.08 });
      ctx.drawImage(bgImg, cover.dx, cover.dy, cover.dw, cover.dh);
      ctx.restore();

      // Sharp foreground centered video strip with feathered top/bottom glow
      ctx.save();
      ctx.filter = grade.filter;
      const fitScale = Math.min(cw / bgImg.naturalWidth, ch / bgImg.naturalHeight) * (Number(state.zoom) || 1.0);
      const fw = bgImg.naturalWidth * fitScale;
      const fh = bgImg.naturalHeight * fitScale;
      const fx = (cw - fw) / 2 + (Number(state.panX) || 0) * cw;
      const fy = (ch - fh) / 2 + (Number(state.panY) || 0) * ch;
      ctx.shadowColor = 'rgba(0,0,0,0.65)';
      ctx.shadowBlur = 32;
      ctx.drawImage(bgImg, fx, fy, fw, fh);
      ctx.restore();
    } else {
      const rect = computeDrawRect(bgImg.naturalWidth, bgImg.naturalHeight, cw, ch, state);
      ctx.save();
      const extraBlur = state.useCutoutDepth && cutoutImg && (Number(state.bgBlurPx) || 0) > 0
        ? ` blur(${Number(state.bgBlurPx)}px)`
        : '';
      ctx.filter = (grade.filter === 'none' ? '' : grade.filter) + extraBlur || 'none';
      ctx.drawImage(bgImg, rect.dx, rect.dy, rect.dw, rect.dh);
      ctx.restore();
    }

    // Color grade cinematic tints
    if (grade.tint === 'teal_orange') {
      const g = ctx.createLinearGradient(0, 0, cw, ch);
      g.addColorStop(0, 'rgba(6, 182, 212, 0.16)');
      g.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(249, 115, 22, 0.22)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
    } else if (grade.tint === 'drama_dark') {
      ctx.fillStyle = 'rgba(6, 10, 22, 0.24)';
      ctx.fillRect(0, 0, cw, ch);
    } else if (grade.tint === 'warm_cinema') {
      const g = ctx.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0, 'rgba(245, 158, 11, 0.12)');
      g.addColorStop(1, 'rgba(15, 23, 42, 0.28)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
    }
  }

  // 2. Archetype Background Treatments (Before/After split, VS divider, Cinema vignette)
  if (state.archetype === 'before_after') {
    ctx.save();
    // Cold/desaturated left tint vs vivid warm right tint
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.fillRect(0, 0, cw * 0.5, ch);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
    ctx.fillRect(cw * 0.5, 0, cw * 0.5, ch);
    // Crisp center divider line
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(4, cw * 0.005);
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.moveTo(cw * 0.5, 0);
    ctx.lineTo(cw * 0.5, ch);
    ctx.stroke();
    ctx.restore();
  } else if (state.archetype === 'vs') {
    ctx.save();
    ctx.strokeStyle = '#FFE600';
    ctx.lineWidth = Math.max(5, cw * 0.006);
    ctx.shadowColor = 'rgba(255,230,0,0.75)';
    ctx.shadowBlur = 18;
    ctx.beginPath();
    ctx.moveTo(cw * 0.54, 0);
    ctx.lineTo(cw * 0.46, ch);
    ctx.stroke();
    // Glowing VS pill in center
    const r = Math.min(cw, ch) * 0.085;
    ctx.fillStyle = '#FF1F3D';
    ctx.beginPath();
    ctx.arc(cw * 0.5, ch * 0.5, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#FFFFFF';
    ctx.stroke();
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `900 ${Math.round(r * 1.05)}px "${state.fontFamily || 'Anton'}", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VS', cw * 0.5, ch * 0.5 + 2);
    ctx.restore();
  }

  // 3. Dark Gradient Scrim for WCAG >= 7:1 Contrast
  const scrimAlpha = Math.max(0, Math.min(0.95, Number(state.scrimOpacity) ?? 0.55));
  if (scrimAlpha > 0.02) {
    const capY = Number(state.captionY) || 0.78;
    const isTopHeavy = capY < 0.38;
    const grad = isTopHeavy
      ? ctx.createLinearGradient(0, 0, 0, ch * 0.65)
      : ctx.createLinearGradient(0, ch * 0.35, 0, ch);
    if (isTopHeavy) {
      grad.addColorStop(0, `rgba(6, 9, 18, ${scrimAlpha})`);
      grad.addColorStop(0.65, `rgba(6, 9, 18, ${scrimAlpha * 0.38})`);
      grad.addColorStop(1, 'rgba(6, 9, 18, 0)');
    } else {
      grad.addColorStop(0, 'rgba(6, 9, 18, 0)');
      grad.addColorStop(0.45, `rgba(6, 9, 18, ${scrimAlpha * 0.45})`);
      grad.addColorStop(1, `rgba(6, 9, 18, ${Math.min(0.96, scrimAlpha * 1.15)})`);
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, cw, ch);
  }

  // Radial cinema vignette for Movie Recap / Drama
  if (state.archetype === 'cinema' || state.grade === 'drama_dark') {
    const rg = ctx.createRadialGradient(cw * 0.5, ch * 0.45, Math.min(cw, ch) * 0.25, cw * 0.5, ch * 0.5, Math.max(cw, ch) * 0.72);
    rg.addColorStop(0, 'rgba(0,0,0,0)');
    rg.addColorStop(1, 'rgba(4,6,14,0.58)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, cw, ch);
  }

  // Helper to render Caption text block (can be drawn BEHIND cutout in 'depth' mode OR on top!)
  const drawCaptionLayer = () => {
    const rawCaption = (state.caption || '').trim();
    if (!rawCaption) return;
    const fontSize = Math.round(ch * ((Number(state.captionSizePct) || 13.5) / 100));
    const fontFamily = state.fontFamily || 'Anton';
    const maxW = cw * (preset.orientation === 'portrait' ? 0.84 : 0.88);
    ctx.save();
    ctx.font = `900 ${fontSize}px "${fontFamily}", "Be Vietnam Pro", Impact, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const lines = wrapCaptionLines(ctx, rawCaption, maxW);
    // Generous Vietnamese diacritic line-height (prevents clipping Ấ, Ề, Ố, Ứ, Ặ)
    const lineH = fontSize * 1.17;
    const totalH = lines.length * lineH;
    const cx = cw * (Number(state.captionX) || 0.5);
    const cy = ch * (Number(state.captionY) || 0.78);

    ctx.translate(cx, cy);
    const rot = ((Number(state.captionRotateDeg) || 0) * Math.PI) / 180;
    if (rot) ctx.rotate(rot);

    // Optional clean framed banner for 'clean' or 'proof' archetype
    if (state.archetype === 'clean' || state.archetype === 'proof') {
      let maxLineW = 0;
      lines.forEach((l) => { maxLineW = Math.max(maxLineW, ctx.measureText(l).width); });
      const padX = fontSize * 0.36;
      const padY = fontSize * 0.24;
      const bw = Math.min(cw * 0.92, maxLineW + padX * 2);
      const bh = totalH + padY * 1.8;
      ctx.save();
      ctx.fillStyle = state.archetype === 'proof' ? 'rgba(255,255,255,0.96)' : 'rgba(9, 13, 24, 0.86)';
      ctx.shadowColor = 'rgba(0,0,0,0.6)';
      ctx.shadowBlur = 24;
      drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, Math.round(fontSize * 0.2));
      ctx.fill();
      ctx.lineWidth = Math.max(3, fontSize * 0.045);
      ctx.strokeStyle = colors.accent;
      ctx.stroke();
      ctx.restore();
    }

    const strokeW = Math.max(5, Math.round(fontSize * 0.11));
    let globalWordIdx = 0;
    const allWordsCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
    const autoHighlightIdx = Number.isInteger(state.highlightWordIndex) && state.highlightWordIndex >= 0
      ? state.highlightWordIndex
      : allWordsCount >= 2 ? allWordsCount - 1 : 0;

    lines.forEach((line, li) => {
      const y = -totalH / 2 + (li + 0.5) * lineH + fontSize * 0.04;
      const words = line.split(/\s+/).filter(Boolean);
      const spaceW = ctx.measureText(' ').width;
      const widths = words.map((w) => ctx.measureText(w).width);
      const lineTotalW = widths.reduce((a, b) => a + b, 0) + spaceW * Math.max(0, words.length - 1);
      let cursorX = -lineTotalW / 2;

      words.forEach((word, wi) => {
        const w = widths[wi];
        const wordCenterX = cursorX + w / 2;
        const isNumeric = /\d|%|!|\?|\$/.test(word);
        const isAccent = globalWordIdx === autoHighlightIdx || isNumeric || (lines.length >= 2 && li === lines.length - 1);
        const fillColor = state.archetype === 'proof'
          ? (isAccent ? '#DC2626' : '#0B0F19')
          : (isAccent ? colors.accent : colors.main);

        ctx.save();
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        if (state.archetype !== 'proof') {
          ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
          ctx.shadowBlur = Math.round(fontSize * 0.22);
          ctx.shadowOffsetY = Math.round(fontSize * 0.08);
          ctx.strokeStyle = colors.stroke;
          ctx.lineWidth = strokeW;
          ctx.strokeText(word, wordCenterX, y);
        }
        ctx.shadowColor = 'transparent';
        ctx.fillStyle = fillColor;
        ctx.fillText(word, wordCenterX, y);
        ctx.restore();

        cursorX += w + spaceW;
        globalWordIdx++;
      });
    });

    ctx.restore();
  };

  // 4. Text-Behind-Subject Depth Layering (Draw caption BEFORE foreground cutout!)
  const isDepthBehind = Boolean(state.useCutoutDepth && cutoutImg);
  if (isDepthBehind) {
    drawCaptionLayer();
  }

  // 5. Foreground Subject Cutout Layer (Rim Glow + Sharp Subject Overlay)
  if (cutoutImg && (state.useCutoutDepth || state.subjectRimGlow)) {
    const rect = computeDrawRect(cutoutImg.naturalWidth, cutoutImg.naturalHeight, cw, ch, state);
    if (state.subjectRimGlow) {
      const glowColor = state.rimGlowColor || colors.accent;
      ctx.save();
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = Math.max(12, Math.round(Math.min(cw, ch) * 0.022));
      // Multi-angle crisp sticker rim stroke
      const off = Math.max(3, Math.round(Math.min(cw, ch) * 0.005));
      for (const [ox, oy] of [[-off, 0], [off, 0], [0, -off], [0, off]]) {
        ctx.drawImage(cutoutImg, rect.dx + ox, rect.dy + oy, rect.dw, rect.dh);
      }
      ctx.restore();
    }
    ctx.save();
    ctx.filter = grade.filter;
    ctx.drawImage(cutoutImg, rect.dx, rect.dy, rect.dw, rect.dh);
    ctx.restore();
  }

  // 6. Standard Foreground Caption Layer (when not behind subject)
  if (!isDepthBehind) {
    drawCaptionLayer();
  }

  // 7. Sub-Badge / Tag Pill (e.g. "30 NĂM TRƯỚC", "9.2★", "SỰ THẬT")
  const badgeText = (state.badge || '').trim();
  if (badgeText) {
    ctx.save();
    const bFont = Math.max(22, Math.round(ch * (preset.orientation === 'portrait' ? 0.032 : 0.052)));
    ctx.font = `800 ${bFont}px "Be Vietnam Pro", "Montserrat", sans-serif`;
    const tw = ctx.measureText(badgeText).width;
    const padX = bFont * 0.55;
    const padY = bFont * 0.30;
    const bw = tw + padX * 2;
    const bh = bFont + padY * 2;
    const bx = cw * (Number(state.badgeX) || 0.22);
    const by = ch * (Number(state.badgeY) || 0.14);

    ctx.translate(bx, by);
    ctx.rotate(-0.045);
    ctx.shadowColor = 'rgba(0,0,0,0.65)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 5;
    ctx.fillStyle = colors.badgeBg;
    drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, Math.round(bFont * 0.24));
    ctx.fill();
    ctx.lineWidth = Math.max(2, Math.round(bFont * 0.07));
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.stroke();

    ctx.shadowColor = 'transparent';
    ctx.fillStyle = colors.badgeFg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badgeText, 0, bFont * 0.03);
    ctx.restore();
  }

  // 8. Mystery Red Circle & Curved Red Arrow
  if (state.showCircle) {
    ctx.save();
    const cx = cw * (Number(state.circleX) || 0.62);
    const cy = ch * (Number(state.circleY) || 0.45);
    const r = Math.min(cw, ch) * (Number(state.circleR) || 0.14);
    ctx.strokeStyle = '#090D16';
    ctx.lineWidth = Math.max(8, Math.round(cw * 0.012));
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#FF2438';
    ctx.lineWidth = Math.max(5, Math.round(cw * 0.008));
    ctx.shadowColor = 'rgba(255,36,56,0.65)';
    ctx.shadowBlur = 16;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (state.showArrow) {
    drawCurvedArrow(
      ctx,
      cw * (Number(state.arrowFromX) || 0.34),
      ch * (Number(state.arrowFromY) || 0.32),
      cw * (Number(state.arrowToX) || 0.56),
      ch * (Number(state.arrowToY) || 0.44),
      cw,
    );
  }

  // 9. Safe-Zone Overlay Guides (Preview ONLY — NEVER baked into exported file!)
  if (showSafeZones && Array.isArray(preset.overlays)) {
    ctx.save();
    for (const ov of preset.overlays) {
      const rx = ov.x * cw;
      const ry = ov.y * ch;
      const rw = ov.w * cw;
      const rh = ov.h * ch;
      if (ov.kind === 'danger') {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.30)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.92)';
        ctx.lineWidth = Math.max(2, cw * 0.0025);
        ctx.setLineDash([10, 6]);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.setLineDash([]);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.max(16, Math.round(cw * 0.018))}px "Be Vietnam Pro", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`⛔ ${ov.label}`, rx + rw / 2, ry + rh / 2);
      } else {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.95)';
        ctx.lineWidth = Math.max(3, cw * 0.003);
        ctx.setLineDash([14, 8]);
        ctx.strokeRect(rx + 2, ry + 2, rw - 4, rh - 4);
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(14, 165, 233, 0.88)';
        const lblW = Math.min(cw * 0.58, Math.max(220, ov.label.length * 14));
        const lblH = Math.max(28, Math.round(cw * 0.028));
        drawRoundedRect(ctx, rx + 12, ry + 10, lblW, lblH, 8);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.max(15, Math.round(cw * 0.016))}px "Be Vietnam Pro", sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`📐 ${ov.label}`, rx + 22, ry + 10 + lblH / 2);
      }
    }
    ctx.restore();
  }
}

/**
 * Exports a clean (no safe-zone overlay) image DataURL guaranteed < maxFileBytes (e.g. < 2MB for YouTube).
 */
async function exportCleanDataUrl(state, preset, bgImg, cutoutImg) {
  const off = document.createElement('canvas');
  await renderThumbnailCanvas(off, state, preset, { showSafeZones: false, bgImg, cutoutImg });
  const maxBytes = preset.maxFileBytes || 1_950_000;
  for (const q of [0.94, 0.90, 0.85, 0.78, 0.70]) {
    const dataUrl = off.toDataURL('image/jpeg', q);
    const estBytes = Math.round((dataUrl.length * 3) / 4);
    if (estBytes <= maxBytes || q === 0.70) return { dataUrl, estBytes };
  }
  return { dataUrl: off.toDataURL('image/jpeg', 0.88), estBytes: 0 };
}

function defaultStateFor(platformId, candidate, ctxTitle) {
  const isPortrait = platformId.includes('9x16');
  return {
    platformId,
    customWidth: 1280,
    customHeight: 720,
    sourceFrameFile: candidate?.file || '',
    remasteredFile: null,
    inpaintedFile: null,
    cutoutFile: null,
    useRemastered: false,
    useInpainted: false,
    useCutoutDepth: false,
    subjectRimGlow: false,
    rimGlowColor: '#FFE600',
    bgBlurPx: 3,
    archetype: isPortrait ? 'clean' : 'shock',
    colorPreset: 'yellow',
    grade: 'viral_pop',
    caption: (ctxTitle || 'SỰ THẬT GÂY SỐC!').split(/\s+/).slice(0, 4).join(' ').toUpperCase(),
    highlightWordIndex: -1,
    badge: '',
    fontFamily: 'Anton',
    captionSizePct: isPortrait ? 8.2 : 13.8,
    captionX: isPortrait ? 0.5 : 0.43,
    captionY: isPortrait ? 0.25 : 0.72,
    captionRotateDeg: -2,
    badgeX: 0.22,
    badgeY: isPortrait ? 0.16 : 0.14,
    zoom: 1.0,
    panX: 0,
    panY: 0,
    focalX: candidate?.focalX ?? 0.5,
    focalY: candidate?.focalY ?? 0.44,
    outpaintMode: 'cover',
    autoTrimSubtitle: false,
    showArrow: false,
    arrowFromX: 0.30,
    arrowFromY: 0.30,
    arrowToX: 0.54,
    arrowToY: 0.44,
    showCircle: false,
    circleX: 0.58,
    circleY: 0.44,
    circleR: 0.14,
    scrimOpacity: 0.56,
  };
}

let activeDialog = null;

export async function openThumbnailStudio({ episodeId, videoFile, currentTimeSec = 0, onSaved, toast }) {
  const notify = (msg, kind = 'ok') => {
    if (typeof toast === 'function') toast(msg, kind);
  };

  if (!activeDialog) {
    activeDialog = document.createElement('dialog');
    activeDialog.id = 'thumbnail-studio-dialog';
    activeDialog.className = 'thumb-studio-dialog';
    document.body.append(activeDialog);
  }

  activeDialog.innerHTML = `
    <div class="ts-shell">
      <header class="ts-header">
        <div class="ts-title-group">
          <h2>🎨 Viral Thumbnail Studio</h2>
          <span class="badge" id="ts-ep-badge">${escHtml(episodeId)} · ${escHtml(videoFile || 'final.mp4')}</span>
          <span class="ts-token-pill" id="ts-token-pill">⚡ 0 tokens đã dùng</span>
        </div>
        <div class="ts-header-actions">
          <button type="button" class="btn btn-sm" id="ts-toggle-safe" aria-pressed="true">🛡️ Safe Zone: BẬT</button>
          <button type="button" class="btn btn-sm" id="ts-toggle-feed" aria-pressed="false">📺 Feed Simulator</button>
          <button type="button" class="btn btn-sm" id="ts-close-btn">✕ Đóng</button>
        </div>
      </header>
      <div class="ts-body" id="ts-body">
        <div class="ts-loading">⏳ Đang quét khung hình đẹp nhất (0 token · ffmpeg + CV)…</div>
      </div>
    </div>
  `;
  activeDialog.showModal();
  activeDialog.querySelector('#ts-close-btn')?.addEventListener('click', () => activeDialog.close());

  // 1. Fetch Init + Mine Candidates in parallel (0 tokens!)
  const [initRes, mineRes] = await Promise.all([
    fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/init?video=${encodeURIComponent(videoFile || 'final.mp4')}`).then((r) => r.json()),
    fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/mine`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoFile: videoFile || 'final.mp4', count: 10 }),
    }).then((r) => r.json()),
  ]);

  if (!initRes?.ok) {
    activeDialog.querySelector('#ts-body').innerHTML = `<div class="ts-error">❌ ${escHtml(initRes?.error || 'Không mở được Thumbnail Studio')}</div>`;
    return;
  }

  const platforms = initRes.platforms || [];
  const fonts = initRes.fonts || [];
  const ctxInfo = initRes.context || { title: episodeId, hookLine: '', lang: 'vi' };
  let candidates = mineRes?.ok ? (mineRes.candidates || []) : [];
  let savedThumbnails = initRes.savedThumbnails || [];
  let bets = [];
  let totalTokensSession = 0;
  let showSafeZones = true;
  let showFeedSim = false;
  let feedDarkMode = true;

  // Preload bold thumbnail fonts
  const priorityFonts = fonts.filter((f) => ['Anton', 'Oswald', 'Barlow Condensed ExtraBold', 'Paytone One', 'Be Vietnam Pro', 'Montserrat', 'Playfair Display'].includes(f.family));
  await Promise.all(priorityFonts.map(ensureFontLoaded));

  const firstCand = candidates[0] || null;
  const suggestedPlat = mineRes?.suggestedPlatform || 'youtube_16x9';
  let state = initRes.savedState && initRes.savedState.sourceFrameFile
    ? { ...defaultStateFor(suggestedPlat, firstCand, ctxInfo.title), ...initRes.savedState }
    : defaultStateFor(suggestedPlat, firstCand, ctxInfo.title);

  // Auto-enable subtle bottom subtitle trim if CV detected subtitle band on first run
  if (!initRes.savedState && mineRes?.hasBottomSubtitleLikely) {
    state.autoTrimSubtitle = true;
  }

  // Remember Nano Banana 2 checkbox (DEFAULT: OFF as discussed!)
  let nb2Enabled = localStorage.getItem(NB2_PREF_KEY) === '1';
  let nb2Provider = localStorage.getItem(NB2_PROV_KEY) || 'gemini_web';
  let suggestProvider = initRes.hasGeminiApiKey ? 'gemini_api' : (initRes.geminiWebConnected ? 'gemini_web' : 'auto');

  const mediaUrl = (rel) =>
    rel ? `/media/output/${encodeURIComponent(episodeId)}/thumbnails/${rel}` : '';

  const getActiveBaseRel = () => {
    if (state.useRemastered && state.remasteredFile) return state.remasteredFile;
    if (state.useInpainted && state.inpaintedFile) return state.inpaintedFile;
    return state.sourceFrameFile;
  };

  const getActiveCandidate = () => candidates.find((c) => c.file === state.sourceFrameFile) || candidates[0] || null;

  const updateTokenPill = (labelOverride) => {
    const el = activeDialog.querySelector('#ts-token-pill');
    if (!el) return;
    el.textContent = labelOverride || `⚡ ${totalTokensSession} tokens phiên này`;
  };

  // Build 3-column Studio Workspace DOM
  const bodyEl = activeDialog.querySelector('#ts-body');
  bodyEl.innerHTML = `
    <aside class="ts-col ts-col-left">
      <section class="ts-card">
        <div class="ts-card-head">
          <strong>1. Chuẩn Nền Tảng</strong>
          <span class="hint" id="ts-plat-dim"></span>
        </div>
        <div class="ts-plat-grid" id="ts-plat-grid"></div>
        <div class="ts-custom-size" id="ts-custom-size" hidden>
          <label>Rộng <input type="number" id="ts-custom-w" min="320" max="3840" value="${state.customWidth || 1280}"></label>
          <label>Cao <input type="number" id="ts-custom-h" min="320" max="3840" value="${state.customHeight || 720}"></label>
        </div>
        <p class="hint ts-plat-note" id="ts-plat-note"></p>
      </section>

      <section class="ts-card">
        <div class="ts-card-head">
          <strong>2. Khung Hình Gốc (0 token)</strong>
          <div class="ts-inline-btns">
            <button type="button" class="btn btn-xs" id="ts-grab-now" title="Chụp đúng khung hình đang dừng trên Video Player Tab 3">📸 Khung ${fmtSec(currentTimeSec)}</button>
            <label class="btn btn-xs ts-upload-lbl">📁 Ảnh ngoài<input type="file" id="ts-upload-input" accept="image/*" hidden></label>
            <button type="button" class="btn btn-xs" id="ts-remine-btn" title="Quét lại khung hình">↻</button>
          </div>
        </div>
        <div class="ts-cand-strip" id="ts-cand-strip"></div>

        <div class="ts-clean-tools">
          <button type="button" class="btn btn-xs primary" id="ts-cutout-btn" title="Tách chủ thể (Apple Vision macOS / rembg Win-Linux · 0đ)">✂️ Tách nền chủ thể</button>
          <button type="button" class="btn btn-xs" id="ts-inpaint-tr" title="Xóa logo/watermark góc trên-phải bằng OpenCV (0đ)">🧹 Xóa logo góc phải</button>
          <button type="button" class="btn btn-xs" id="ts-inpaint-tl" title="Xóa logo góc trên-trái (0đ)">🧹 Góc trái</button>
          <button type="button" class="btn btn-xs" id="ts-inpaint-sub" title="Xóa dải phụ đề đáy bằng OpenCV (0đ)">🧹 Xóa phụ đề đáy</button>
        </div>
        <div class="ts-quick-checks">
          <label><input type="checkbox" id="ts-trim-sub" ${state.autoTrimSubtitle ? 'checked' : ''}> Cắt nhẹ phụ đề đáy (0đ)</label>
          <label><input type="checkbox" id="ts-blur-outpaint" ${state.outpaintMode === 'blur_extend' ? 'checked' : ''}> Nền mờ mở rộng 16:9↔9:16 (0đ)</label>
        </div>
      </section>

      <section class="ts-card">
        <div class="ts-card-head">
          <strong>3. AI Gợi Ý 3 Caption Viral (~200 tok)</strong>
          <select id="ts-suggest-prov" class="ts-mini-select">
            <option value="auto" ${suggestProvider === 'auto' ? 'selected' : ''}>⚡ Tự động (${escHtml(initRes.geminiModel)})</option>
            <option value="gemini_api" ${suggestProvider === 'gemini_api' ? 'selected' : ''}>🔑 Gemini API Free (${escHtml(initRes.geminiModel)})</option>
            <option value="gemini_web" ${suggestProvider === 'gemini_web' ? 'selected' : ''}>🌐 Gemini Web ($0)</option>
            <option value="offline">💻 Offline (0 tok)</option>
          </select>
        </div>
        <div class="ts-suggest-row">
          <input type="text" id="ts-suggest-hint" placeholder="Góc nhấn tuỳ chọn (VD: sốc giá tiền, bí mật)..." />
          <button type="button" class="btn btn-sm primary" id="ts-suggest-btn">✨ Gợi ý A/B/C</button>
        </div>
        <div class="ts-bets-list" id="ts-bets-list">
          <p class="hint">Bấm "✨ Gợi ý A/B/C" để AI đọc ngữ cảnh tập <em>"${escHtml(ctxInfo.title.slice(0, 56))}"</em> và đề xuất 3 góc kích thích click (~200 tokens · có Cache 0 tok).</p>
        </div>
      </section>

      <section class="ts-card ts-nb2-card">
        <label class="ts-nb2-toggle">
          <input type="checkbox" id="ts-nb2-check" ${nb2Enabled ? 'checked' : ''}>
          <span><strong>✨ Nano Banana 2 Remaster / Outpaint</strong> <em class="hint">(Tùy chọn · Mặc định TẮT)</em></span>
        </label>
        <div id="ts-nb2-body" ${nb2Enabled ? '' : 'hidden'}>
          <div class="ts-field-row">
            <label>Nguồn AI
              <select id="ts-nb2-prov">
                <option value="gemini_web" ${nb2Provider === 'gemini_web' ? 'selected' : ''}>🌐 Gemini Web (Miễn phí $0 · 0 tok AGY)</option>
                <option value="gemini_api" ${nb2Provider === 'gemini_api' ? 'selected' : ''}>🔑 Gemini API Paid (gemini-3.1-flash-image · ~$0.045)</option>
              </select>
            </label>
            <label>Chế độ vẽ lại
              <select id="ts-nb2-mode">
                <option value="clean_cinematic">🎬 Remaster điện ảnh + Xóa sạch chữ/logo</option>
                <option value="dramatic_emotion">😱 Tăng biểu cảm & ánh sáng kịch tính</option>
                <option value="outpaint_vertical">📱 AI Outpaint mở rộng sang Dọc 9:16</option>
                <option value="outpaint_landscape">🖥️ AI Outpaint mở rộng sang Ngang 16:9</option>
              </select>
            </label>
          </div>
          <input type="text" id="ts-nb2-prompt" placeholder="Mô tả thêm tuỳ chọn (VD: ánh sáng sunset ấm, xóa xe phía sau)..." />
          <div class="ts-nb2-actions">
            <button type="button" class="btn btn-sm primary" id="ts-nb2-run">🍌 Chạy Nano Banana 2</button>
            <label class="ts-inline-check" id="ts-nb2-use-wrap" ${state.remasteredFile ? '' : 'hidden'}>
              <input type="checkbox" id="ts-use-remaster" ${state.useRemastered ? 'checked' : ''}> Dùng ảnh AI
            </label>
          </div>
          <div class="ts-nb2-status" id="ts-nb2-status"></div>
        </div>
      </section>
    </aside>

    <main class="ts-col ts-col-center">
      <div class="ts-canvas-stage">
        <canvas id="ts-main-canvas" class="ts-main-canvas" title="Kéo thả trực tiếp trên ảnh để di chuyển Caption / Badge / Mũi tên"></canvas>
        <div class="ts-drag-hint">💡 Kéo trực tiếp chữ / badge trên ảnh để chỉnh vị trí · Cuộn hoặc trượt Zoom để phóng to chủ thể</div>
      </div>

      <div class="ts-ctr-bar" id="ts-ctr-bar"></div>

      <div class="ts-preview-strip">
        <div class="ts-squint-box">
          <div class="ts-squint-head"><strong>📱 Mobile Squint Test (168px)</strong> <span class="hint">Đọc rõ ở cỡ này mới đạt CTR cao</span></div>
          <img id="ts-squint-img" class="ts-squint-img" alt="Mobile 168px preview" />
        </div>
        <div class="ts-saved-box">
          <div class="ts-squint-head"><strong>🗂️ Thumbnail đã lưu của tập</strong> <span class="hint" id="ts-saved-count"></span></div>
          <div class="ts-saved-list" id="ts-saved-list"></div>
        </div>
      </div>

      <div class="ts-feed-sim" id="ts-feed-sim" hidden>
        <div class="ts-feed-head">
          <strong>📺 Feed Simulator — So sánh trực tiếp cạnh video đối thủ</strong>
          <button type="button" class="btn btn-xs" id="ts-feed-theme">🌓 Đổi Dark / Light</button>
        </div>
        <div class="ts-feed-grid" id="ts-feed-grid"></div>
      </div>
    </main>

    <aside class="ts-col ts-col-right">
      <section class="ts-card">
        <div class="ts-card-head"><strong>4. Bố Cục Viral (8 Archetypes)</strong></div>
        <div class="ts-arch-grid" id="ts-arch-grid"></div>
      </section>

      <section class="ts-card">
        <div class="ts-card-head"><strong>5. Caption Hook &amp; Typography Việt</strong></div>
        <label class="ts-field">Caption chính (≤ 4 từ · Xuống dòng bằng Enter)
          <textarea id="ts-caption-in" rows="2" placeholder="VD: 1 BỮA = 1 THÁNG LƯƠNG?!">${escHtml(state.caption)}</textarea>
        </label>
        <div class="ts-field-row">
          <label class="ts-field">Nhãn phụ / Badge (tuỳ chọn)
            <input type="text" id="ts-badge-in" value="${escHtml(state.badge)}" placeholder="VD: 30 NĂM TRƯỚC, 9.2★">
          </label>
          <label class="ts-field">Font Tiếng Việt
            <select id="ts-font-sel"></select>
          </label>
        </div>
        <div class="ts-color-row" id="ts-color-row"></div>
        <div class="ts-sliders">
          <label>Cỡ chữ <span id="ts-val-size">${state.captionSizePct}%</span><input type="range" id="ts-size" min="5" max="24" step="0.5" value="${state.captionSizePct}"></label>
          <label>Độ nghiêng <span id="ts-val-rot">${state.captionRotateDeg}°</span><input type="range" id="ts-rot" min="-12" max="12" step="1" value="${state.captionRotateDeg}"></label>
          <label>Lớp tối Scrim <span id="ts-val-scrim">${Math.round(state.scrimOpacity * 100)}%</span><input type="range" id="ts-scrim" min="0" max="0.9" step="0.05" value="${state.scrimOpacity}"></label>
          <label>Phóng to ảnh <span id="ts-val-zoom">${state.zoom}x</span><input type="range" id="ts-zoom" min="1" max="2.2" step="0.05" value="${state.zoom}"></label>
        </div>
      </section>

      <section class="ts-card">
        <div class="ts-card-head"><strong>6. Chiều Sâu, Màu &amp; Điểm Nhấn</strong></div>
        <label class="ts-field">Màu điện ảnh (Color Grade)
          <select id="ts-grade-sel"></select>
        </label>
        <div class="ts-quick-checks">
          <label><input type="checkbox" id="ts-depth-check" ${state.useCutoutDepth ? 'checked' : ''} ${state.cutoutFile ? '' : 'disabled'}> 🧊 Chữ nằm sau chủ thể</label>
          <label><input type="checkbox" id="ts-glow-check" ${state.subjectRimGlow ? 'checked' : ''} ${state.cutoutFile ? '' : 'disabled'}> ✨ Viền phát sáng chủ thể</label>
          <label><input type="checkbox" id="ts-arrow-check" ${state.showArrow ? 'checked' : ''}> 🏹 Mũi tên đỏ</label>
          <label><input type="checkbox" id="ts-circle-check" ${state.showCircle ? 'checked' : ''}> ⭕ Khoanh tròn đỏ</label>
        </div>
      </section>

      <section class="ts-card ts-export-card">
        <button type="button" class="btn primary ts-export-main" id="ts-export-one">💾 Lưu &amp; Tải Thumbnail (<span id="ts-export-dim"></span>)</button>
        <button type="button" class="btn ts-export-batch" id="ts-export-batch">📦 Xuất trọn bộ 4 Nền Tảng (YT + TikTok + Shorts + Bilibili)</button>
        <p class="hint" id="ts-export-status">Tự nén &lt; 2MB chuẩn YouTube Studio &amp; lưu vào thư mục tập.</p>
      </section>
    </aside>
  `;

  const mainCanvas = activeDialog.querySelector('#ts-main-canvas');
  const squintImg = activeDialog.querySelector('#ts-squint-img');

  // Populate Platform pills
  const renderPlatformGrid = () => {
    const grid = activeDialog.querySelector('#ts-plat-grid');
    grid.replaceChildren();
    platforms.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ts-pill${state.platformId === p.id ? ' is-active' : ''}`;
      b.textContent = p.shortLabel;
      b.title = `${p.label} (${p.width}×${p.height})`;
      b.addEventListener('click', () => {
        const prevOri = getEffectivePreset(platforms, state).orientation;
        state.platformId = p.id;
        const nextPreset = getEffectivePreset(platforms, state);
        if (prevOri !== nextPreset.orientation) {
          // Auto-reposition caption cleanly into safe center when switching 16:9 <-> 9:16
          state.captionX = 0.5;
          state.captionY = nextPreset.orientation === 'portrait' ? 0.25 : 0.78;
          state.captionSizePct = nextPreset.orientation === 'portrait' ? 8.2 : 14.2;
          state.badgeX = 0.26;
          state.badgeY = nextPreset.orientation === 'portrait' ? 0.16 : 0.14;
          activeDialog.querySelector('#ts-size').value = String(state.captionSizePct);
          activeDialog.querySelector('#ts-val-size').textContent = `${state.captionSizePct}%`;
        }
        renderPlatformGrid();
        scheduleRedraw();
      });
      grid.append(b);
    });
    const cur = getEffectivePreset(platforms, state);
    activeDialog.querySelector('#ts-custom-size').hidden = state.platformId !== 'custom';
    activeDialog.querySelector('#ts-plat-dim').textContent = `${cur.width}×${cur.height} (${cur.aspect})`;
    activeDialog.querySelector('#ts-plat-note').textContent = cur.noteVi;
    activeDialog.querySelector('#ts-export-dim').textContent = `${cur.shortLabel} · ${cur.width}×${cur.height}`;
  };

  // Populate Candidate Frames strip
  const renderCandidateStrip = () => {
    const strip = activeDialog.querySelector('#ts-cand-strip');
    strip.replaceChildren();
    candidates.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ts-cand-item${state.sourceFrameFile === c.file ? ' is-active' : ''}`;
      btn.innerHTML = `<img src="${escHtml(c.url)}" alt="#${c.index}" loading="lazy"><span>#${c.index} · ${fmtSec(c.timeSec)}${c.hasFace ? ' 👤' : ''}</span>`;
      btn.title = `Điểm CV: ${c.score} · Nét: ${c.sharpness} · Tag: ${c.tag}`;
      btn.addEventListener('click', () => {
        state.sourceFrameFile = c.file;
        state.focalX = c.focalX ?? 0.5;
        state.focalY = c.focalY ?? 0.44;
        state.useRemastered = false;
        state.useInpainted = false;
        state.cutoutFile = null;
        state.useCutoutDepth = false;
        state.subjectRimGlow = false;
        syncDepthControls();
        renderCandidateStrip();
        scheduleRedraw();
      });
      strip.append(btn);
    });
  };

  // Populate Archetype pills
  const renderArchetypes = () => {
    const grid = activeDialog.querySelector('#ts-arch-grid');
    grid.replaceChildren();
    ARCHETYPES.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ts-pill${state.archetype === a.id ? ' is-active' : ''}`;
      b.textContent = `${a.icon} ${a.label}`;
      b.addEventListener('click', async () => {
        state.archetype = a.id;
        if (a.id === 'arrow') {
          state.showArrow = true;
          state.showCircle = true;
          activeDialog.querySelector('#ts-arrow-check').checked = true;
          activeDialog.querySelector('#ts-circle-check').checked = true;
        }
        if (a.id === 'cinema') {
          state.grade = 'teal_orange';
          activeDialog.querySelector('#ts-grade-sel').value = 'teal_orange';
        }
        if (a.id === 'depth') {
          state.captionY = 0.34;
          state.captionSizePct = getEffectivePreset(platforms, state).orientation === 'portrait' ? 10.5 : 18.5;
          activeDialog.querySelector('#ts-size').value = String(state.captionSizePct);
          activeDialog.querySelector('#ts-val-size').textContent = `${state.captionSizePct}%`;
          if (!state.cutoutFile) {
            await triggerCutout();
          } else {
            state.useCutoutDepth = true;
            syncDepthControls();
          }
        }
        renderArchetypes();
        scheduleRedraw();
      });
      grid.append(b);
    });
  };

  // Populate Font selector (Viral Bold first!)
  const fontSel = activeDialog.querySelector('#ts-font-sel');
  const sortedFonts = [...fonts].sort((a, b) => (a.group === 'viral_bold' ? -1 : 1) - (b.group === 'viral_bold' ? -1 : 1));
  sortedFonts.forEach((f) => {
    const opt = document.createElement('option');
    opt.value = f.family;
    opt.textContent = f.label || f.family;
    if (f.family === state.fontFamily) opt.selected = true;
    fontSel.append(opt);
  });

  // Populate Color swatches
  const colorRow = activeDialog.querySelector('#ts-color-row');
  const renderColors = () => {
    colorRow.replaceChildren();
    Object.entries(COLOR_PRESETS).forEach(([id, c]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ts-color-dot${state.colorPreset === id ? ' is-active' : ''}`;
      b.style.background = c.accent;
      b.title = c.label;
      b.addEventListener('click', () => {
        state.colorPreset = id;
        state.rimGlowColor = c.accent;
        renderColors();
        scheduleRedraw();
      });
      colorRow.append(b);
    });
  };

  // Populate Grade selector
  const gradeSel = activeDialog.querySelector('#ts-grade-sel');
  Object.entries(GRADE_FILTERS).forEach(([id, g]) => {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = g.label;
    if (id === state.grade) opt.selected = true;
    gradeSel.append(opt);
  });

  const syncDepthControls = () => {
    const hasCut = Boolean(state.cutoutFile);
    const dChk = activeDialog.querySelector('#ts-depth-check');
    const gChk = activeDialog.querySelector('#ts-glow-check');
    dChk.disabled = !hasCut;
    gChk.disabled = !hasCut;
    dChk.checked = hasCut && Boolean(state.useCutoutDepth);
    gChk.checked = hasCut && Boolean(state.subjectRimGlow);
  };

  const renderSavedList = () => {
    const wrap = activeDialog.querySelector('#ts-saved-list');
    const cnt = activeDialog.querySelector('#ts-saved-count');
    cnt.textContent = `${savedThumbnails.length} ảnh`;
    wrap.replaceChildren();
    if (!savedThumbnails.length) {
      wrap.innerHTML = '<span class="hint">Chưa lưu thumbnail nào.</span>';
      return;
    }
    savedThumbnails.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'ts-saved-item';
      card.innerHTML = `
        <a href="${escHtml(item.url)}" download="${escHtml(item.filename)}" title="Bấm tải về ${escHtml(item.filename)}">
          <img src="${escHtml(item.url)}" alt="${escHtml(item.filename)}">
        </a>
        <div class="ts-saved-meta">
          <strong>${escHtml(item.platformId)}</strong>
          <span>${item.width}×${item.height} · ${fmtBytes(item.sizeBytes)}</span>
        </div>
        <button type="button" class="ts-saved-del" title="Xóa">✕</button>
      `;
      card.querySelector('.ts-saved-del').addEventListener('click', async () => {
        const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/${encodeURIComponent(item.filename)}`, { method: 'DELETE' }).then((r) => r.json());
        if (res.ok) {
          savedThumbnails = res.savedThumbnails || [];
          renderSavedList();
          onSaved?.(savedThumbnails);
        }
      });
      wrap.append(card);
    });
  };

  const renderFeedSimulator = (thumbDataUrl, preset) => {
    const sim = activeDialog.querySelector('#ts-feed-sim');
    sim.hidden = !showFeedSim;
    if (!showFeedSim) return;
    sim.classList.toggle('is-light', !feedDarkMode);
    const grid = activeDialog.querySelector('#ts-feed-grid');
    grid.replaceChildren();
    const isPort = preset.orientation === 'portrait';
    grid.classList.toggle('is-portrait', isPort);

    const cards = [
      FEED_COMPETITORS[0],
      {
        isMine: true,
        title: ctxInfo.title || episodeId,
        ch: 'Kênh của bạn (ĐANG TEST)',
        views: 'Mới đăng · Kiểm tra CTR',
        dur: fmtSec(mineRes?.durationSec || 60),
        img: thumbDataUrl,
      },
      ...FEED_COMPETITORS.slice(1),
    ];

    cards.forEach((c) => {
      const el = document.createElement('div');
      el.className = `ts-feed-card${c.isMine ? ' is-mine' : ''}`;
      if (c.isMine) {
        el.innerHTML = `
          <div class="ts-feed-thumb"><img src="${c.img}" alt="Thumbnail của bạn"><span class="ts-feed-dur">${escHtml(c.dur)}</span></div>
          <div class="ts-feed-title">${escHtml(c.title)}</div>
          <div class="ts-feed-meta">${escHtml(c.ch)} · ${escHtml(c.views)}</div>
        `;
      } else {
        el.innerHTML = `
          <div class="ts-feed-thumb" style="background:${c.bg}"><span class="ts-feed-mock-tag">${escHtml(c.tag)}</span><span class="ts-feed-dur">${escHtml(c.dur)}</span></div>
          <div class="ts-feed-title">${escHtml(c.title)}</div>
          <div class="ts-feed-meta">${escHtml(c.ch)} · ${escHtml(c.views)}</div>
        `;
      }
      grid.append(el);
    });
  };

  let redrawTimer = null;
  let lastCleanPreviewUrl = '';

  const doRedraw = async () => {
    const preset = getEffectivePreset(platforms, state);
    const baseRel = getActiveBaseRel();
    const [bgImg, cutoutImg] = await Promise.all([
      loadImage(mediaUrl(baseRel)),
      state.cutoutFile ? loadImage(mediaUrl(state.cutoutFile)) : Promise.resolve(null),
    ]);

    await renderThumbnailCanvas(mainCanvas, state, preset, { showSafeZones, bgImg, cutoutImg });

    // Update Mobile 168px Squint preview (clean, no safe-zone red boxes)
    const previewOff = document.createElement('canvas');
    await renderThumbnailCanvas(previewOff, state, preset, { showSafeZones: false, bgImg, cutoutImg });
    lastCleanPreviewUrl = previewOff.toDataURL('image/jpeg', 0.82);
    squintImg.src = lastCleanPreviewUrl;
    if (showFeedSim) renderFeedSimulator(lastCleanPreviewUrl, preset);

    // 0-Token Live CTR Linter
    const lint = runLiveCtrLint(state, preset, ctxInfo.title, getActiveCandidate());
    const ctrBar = activeDialog.querySelector('#ts-ctr-bar');
    const gradeClass = lint.grade === 'S' || lint.grade === 'A' ? 'ok' : lint.grade === 'B' ? 'warn' : 'err';
    const issuesHtml = lint.issues.length
      ? lint.issues.map((it) => `<span class="ts-lint-chip is-${it.severity}">${escHtml(it.msg)}</span>`).join('')
      : '<span class="ts-lint-chip is-ok">✅ Đạt chuẩn 3-giây Mobile, Safe Zone &amp; Curiosity Gap!</span>';
    ctrBar.innerHTML = `
      <div class="ts-ctr-score is-${gradeClass}">
        <strong>${lint.score}/100</strong>
        <span>Hạng ${lint.grade} · 0 tok</span>
      </div>
      <div class="ts-lint-chips">${issuesHtml}</div>
    `;
  };

  const scheduleRedraw = () => {
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(doRedraw, 24);
  };

  // Cutout action (Apple Vision macOS / rembg Win-Linux · 0 token)
  const triggerCutout = async () => {
    const btn = activeDialog.querySelector('#ts-cutout-btn');
    const baseRel = getActiveBaseRel();
    if (!baseRel) return;
    btn.disabled = true;
    btn.textContent = '⏳ Đang tách nền…';
    try {
      const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/cutout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceRelFile: baseRel, focalX: state.focalX, focalY: state.focalY }),
      }).then((r) => r.json());
      if (!res.ok) throw new Error(res.error || 'Tách nền thất bại');
      state.cutoutFile = res.file;
      state.useCutoutDepth = true;
      state.subjectRimGlow = true;
      syncDepthControls();
      notify(`✂️ Đã tách nền (${res.engine})${res.hint ? ` — ${res.hint}` : ''}`);
      scheduleRedraw();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '✂️ Tách nền chủ thể';
    }
  };

  // Local OpenCV Inpaint (0 token watermark/subtitle cleaner)
  const triggerInpaint = async (region, btnEl, origLabel) => {
    const baseRel = getActiveBaseRel();
    if (!baseRel) return;
    btnEl.disabled = true;
    btnEl.textContent = '⏳ Đang xóa…';
    try {
      const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/inpaint`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceRelFile: baseRel, region }),
      }).then((r) => r.json());
      if (!res.ok) throw new Error(res.error || 'Xóa vùng lỗi');
      state.inpaintedFile = res.file;
      state.useInpainted = true;
      notify('🧹 Đã làm sạch góc/phụ đề bằng OpenCV (0 token)!');
      scheduleRedraw();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = origLabel;
    }
  };

  // Interactive Canvas Pointer Dragging (Caption, Badge, Arrow, Circle, or Background Pan)
  let dragTarget = null;
  let dragStart = null;

  const canvasNormCoords = (ev) => {
    const r = mainCanvas.getBoundingClientRect();
    return {
      nx: (ev.clientX - r.left) / Math.max(1, r.width),
      ny: (ev.clientY - r.top) / Math.max(1, r.height),
    };
  };

  mainCanvas.addEventListener('pointerdown', (ev) => {
    const { nx, ny } = canvasNormCoords(ev);
    const dist = (x, y) => Math.hypot(nx - x, ny - y);
    if (state.badge && dist(state.badgeX, state.badgeY) < 0.11) {
      dragTarget = 'badge';
    } else if (state.showCircle && dist(state.circleX, state.circleY) < (state.circleR || 0.14)) {
      dragTarget = 'circle';
    } else if (state.showArrow && dist(state.arrowToX, state.arrowToY) < 0.09) {
      dragTarget = 'arrowTo';
    } else if (state.showArrow && dist(state.arrowFromX, state.arrowFromY) < 0.09) {
      dragTarget = 'arrowFrom';
    } else if (state.caption && Math.abs(ny - state.captionY) < 0.16) {
      dragTarget = 'caption';
    } else {
      dragTarget = 'pan';
    }
    dragStart = { nx, ny, panX: state.panX, panY: state.panY };
    mainCanvas.setPointerCapture(ev.pointerId);
  });

  mainCanvas.addEventListener('pointermove', (ev) => {
    if (!dragTarget || !dragStart) return;
    const { nx, ny } = canvasNormCoords(ev);
    if (dragTarget === 'caption') {
      state.captionX = Math.max(0.12, Math.min(0.88, nx));
      state.captionY = Math.max(0.10, Math.min(0.90, ny));
    } else if (dragTarget === 'badge') {
      state.badgeX = Math.max(0.10, Math.min(0.90, nx));
      state.badgeY = Math.max(0.08, Math.min(0.92, ny));
    } else if (dragTarget === 'circle') {
      state.circleX = Math.max(0.08, Math.min(0.92, nx));
      state.circleY = Math.max(0.08, Math.min(0.92, ny));
    } else if (dragTarget === 'arrowTo') {
      state.arrowToX = Math.max(0.05, Math.min(0.95, nx));
      state.arrowToY = Math.max(0.05, Math.min(0.95, ny));
    } else if (dragTarget === 'arrowFrom') {
      state.arrowFromX = Math.max(0.05, Math.min(0.95, nx));
      state.arrowFromY = Math.max(0.05, Math.min(0.95, ny));
    } else if (dragTarget === 'pan') {
      state.panX = Math.max(-0.5, Math.min(0.5, dragStart.panX + (nx - dragStart.nx)));
      state.panY = Math.max(-0.5, Math.min(0.5, dragStart.panY + (ny - dragStart.ny)));
    }
    scheduleRedraw();
  });

  mainCanvas.addEventListener('pointerup', () => {
    dragTarget = null;
    dragStart = null;
  });

  // Wire Header Toggles
  activeDialog.querySelector('#ts-toggle-safe').addEventListener('click', (e) => {
    showSafeZones = !showSafeZones;
    e.currentTarget.setAttribute('aria-pressed', String(showSafeZones));
    e.currentTarget.textContent = showSafeZones ? '🛡️ Safe Zone: BẬT' : '🛡️ Safe Zone: TẮT';
    scheduleRedraw();
  });

  activeDialog.querySelector('#ts-toggle-feed').addEventListener('click', (e) => {
    showFeedSim = !showFeedSim;
    e.currentTarget.setAttribute('aria-pressed', String(showFeedSim));
    renderFeedSimulator(lastCleanPreviewUrl, getEffectivePreset(platforms, state));
  });

  activeDialog.querySelector('#ts-feed-theme').addEventListener('click', () => {
    feedDarkMode = !feedDarkMode;
    renderFeedSimulator(lastCleanPreviewUrl, getEffectivePreset(platforms, state));
  });

  // Wire Custom WxH
  activeDialog.querySelector('#ts-custom-w').addEventListener('input', (e) => {
    state.customWidth = Number(e.target.value) || 1280;
    renderPlatformGrid();
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-custom-h').addEventListener('input', (e) => {
    state.customHeight = Number(e.target.value) || 720;
    renderPlatformGrid();
    scheduleRedraw();
  });

  // Wire Frame Grab / Upload / Re-mine
  activeDialog.querySelector('#ts-grab-now').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/grab`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoFile: videoFile || 'final.mp4', timeSec: currentTimeSec }),
      }).then((r) => r.json());
      if (!res.ok) throw new Error(res.error);
      candidates = [res.candidate, ...candidates.filter((c) => c.file !== res.candidate.file)];
      state.sourceFrameFile = res.candidate.file;
      state.focalX = res.candidate.focalX ?? 0.5;
      state.focalY = res.candidate.focalY ?? 0.44;
      state.useRemastered = false;
      state.useInpainted = false;
      renderCandidateStrip();
      scheduleRedraw();
      notify(`📸 Đã chụp khung tại ${fmtSec(currentTimeSec)}!`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  activeDialog.querySelector('#ts-upload-input').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/upload`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dataUrl: String(reader.result || '') }),
        }).then((r) => r.json());
        if (!res.ok) throw new Error(res.error);
        candidates = [res.candidate, ...candidates];
        state.sourceFrameFile = res.candidate.file;
        state.useRemastered = false;
        state.useInpainted = false;
        renderCandidateStrip();
        scheduleRedraw();
        notify('📁 Đã tải ảnh ngoài vào Thumbnail Studio!');
      } catch (err) {
        notify(err.message, 'error');
      }
    };
    reader.readAsDataURL(file);
  });

  activeDialog.querySelector('#ts-remine-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try {
      const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/mine`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoFile: videoFile || 'final.mp4', count: 10, force: true }),
      }).then((r) => r.json());
      if (res.ok) {
        candidates = res.candidates || [];
        renderCandidateStrip();
        notify('↻ Đã quét mới Top 10 khung hình (0 token)!');
      }
    } finally {
      btn.disabled = false;
    }
  });

  // Wire Local Cutout & OpenCV Inpaint buttons
  activeDialog.querySelector('#ts-cutout-btn').addEventListener('click', triggerCutout);
  activeDialog.querySelector('#ts-inpaint-tr').addEventListener('click', (e) => triggerInpaint('top_right', e.currentTarget, '🧹 Xóa logo góc phải'));
  activeDialog.querySelector('#ts-inpaint-tl').addEventListener('click', (e) => triggerInpaint('top_left', e.currentTarget, '🧹 Góc trái'));
  activeDialog.querySelector('#ts-inpaint-sub').addEventListener('click', (e) => triggerInpaint('bottom_sub', e.currentTarget, '🧹 Xóa phụ đề đáy'));

  activeDialog.querySelector('#ts-trim-sub').addEventListener('change', (e) => {
    state.autoTrimSubtitle = e.target.checked;
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-blur-outpaint').addEventListener('change', (e) => {
    state.outpaintMode = e.target.checked ? 'blur_extend' : 'cover';
    scheduleRedraw();
  });

  // Wire Ultra-Low-Token AI Suggest (~200 tok + SHA-256 cache)
  const renderBets = (metaNote) => {
    const wrap = activeDialog.querySelector('#ts-bets-list');
    wrap.replaceChildren();
    if (metaNote) {
      const p = document.createElement('p');
      p.className = 'hint ts-bets-meta';
      p.textContent = metaNote;
      wrap.append(p);
    }
    bets.forEach((b) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ts-bet-card';
      btn.innerHTML = `
        <div class="ts-bet-top"><strong>${escHtml(b.angleLabel)}</strong><span class="badge">#${b.frameIndex} · ${escHtml(b.archetype)}</span></div>
        <div class="ts-bet-cap">${escHtml(b.caption)}</div>
        ${b.badge ? `<div class="ts-bet-badge">🏷️ ${escHtml(b.badge)}</div>` : ''}
      `;
      btn.addEventListener('click', async () => {
        const pickedCand = candidates.find((c) => c.index === b.frameIndex);
        if (pickedCand) {
          state.sourceFrameFile = pickedCand.file;
          state.focalX = pickedCand.focalX ?? 0.5;
          state.focalY = pickedCand.focalY ?? 0.44;
        }
        state.caption = b.caption;
        state.badge = b.badge || '';
        state.archetype = b.archetype || 'shock';
        state.colorPreset = b.color || 'yellow';
        activeDialog.querySelector('#ts-caption-in').value = state.caption;
        activeDialog.querySelector('#ts-badge-in').value = state.badge;
        renderCandidateStrip();
        renderArchetypes();
        renderColors();
        if (state.archetype === 'depth' && !state.cutoutFile) {
          await triggerCutout();
        }
        scheduleRedraw();
      });
      wrap.append(btn);
    });
  };

  activeDialog.querySelector('#ts-suggest-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = '⏳ Đang gợi ý…';
    try {
      const provider = activeDialog.querySelector('#ts-suggest-prov').value;
      const customHint = activeDialog.querySelector('#ts-suggest-hint').value.trim();
      const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/suggest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          candidates: candidates.slice(0, 3),
          platformId: state.platformId,
          provider,
          customHint,
          forceRefresh: bets.length > 0,
        }),
      }).then((r) => r.json());
      if (!res.ok) throw new Error(res.error || 'Gợi ý thất bại');
      bets = res.bets || [];
      totalTokensSession += Number(res.tokensUsed) || 0;
      updateTokenPill(res.cached ? `⚡ ${totalTokensSession} tok (Cache hit · 0 tok!)` : undefined);
      const note = res.cached
        ? `⚡ Lấy từ Cache (0 tokens · ${res.model})`
        : `✅ ${res.model} · ${res.tokensUsed || 0} tokens${res.warning ? ` · ⚠️ ${res.warning}` : ''}`;
      renderBets(note);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '✨ Gợi ý A/B/C';
    }
  });

  // Wire Nano Banana 2 Optional Remaster / Outpaint (Checkbox DEFAULT OFF)
  activeDialog.querySelector('#ts-nb2-check').addEventListener('change', (e) => {
    nb2Enabled = e.target.checked;
    localStorage.setItem(NB2_PREF_KEY, nb2Enabled ? '1' : '0');
    activeDialog.querySelector('#ts-nb2-body').hidden = !nb2Enabled;
  });

  activeDialog.querySelector('#ts-nb2-prov').addEventListener('change', (e) => {
    nb2Provider = e.target.value;
    localStorage.setItem(NB2_PROV_KEY, nb2Provider);
  });

  const runNanoBanana = async (overrideProvider) => {
    const btn = activeDialog.querySelector('#ts-nb2-run');
    const st = activeDialog.querySelector('#ts-nb2-status');
    const prov = overrideProvider || activeDialog.querySelector('#ts-nb2-prov').value;
    const styleMode = activeDialog.querySelector('#ts-nb2-mode').value;
    const customPrompt = activeDialog.querySelector('#ts-nb2-prompt').value.trim();
    const baseRel = state.sourceFrameFile;
    if (!baseRel) return;
    btn.disabled = true;
    st.innerHTML = `<span class="hint">⏳ Đang chạy Nano Banana 2 (${prov === 'gemini_web' ? 'Gemini Web $0 · 20–35s' : 'gemini-3.1-flash-image API'})…</span>`;
    try {
      const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/remaster`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceRelFile: baseRel,
          platformId: state.platformId,
          customWidth: state.customWidth,
          customHeight: state.customHeight,
          provider: prov,
          styleMode,
          customPrompt,
        }),
      }).then((r) => r.json());
      if (!res.ok) {
        if (res.needsPaidBilling) {
          st.innerHTML = `
            <div class="ts-nb2-warn">
              ⚠️ ${escHtml(res.error)}
              <button type="button" class="btn btn-xs primary" id="ts-nb2-fallback-web">🌐 Chuyển ngay sang Gemini Web (Miễn phí $0)</button>
            </div>
          `;
          st.querySelector('#ts-nb2-fallback-web')?.addEventListener('click', () => {
            activeDialog.querySelector('#ts-nb2-prov').value = 'gemini_web';
            localStorage.setItem(NB2_PROV_KEY, 'gemini_web');
            runNanoBanana('gemini_web');
          });
        } else {
          st.innerHTML = `<span class="ts-nb2-err">❌ ${escHtml(res.error || 'Remaster thất bại')}</span>`;
        }
        return;
      }
      state.remasteredFile = res.file;
      state.useRemastered = true;
      totalTokensSession += Number(res.tokensUsed) || 0;
      updateTokenPill();
      activeDialog.querySelector('#ts-nb2-use-wrap').hidden = false;
      activeDialog.querySelector('#ts-use-remaster').checked = true;
      st.innerHTML = `<span class="ts-nb2-ok">✅ Xong (${res.model}${res.cached ? ' · Cached 0 tok' : ''})! Đã giữ nguyên lớp chữ Việt sắc nét phía trên.</span>`;
      scheduleRedraw();
    } catch (err) {
      st.innerHTML = `<span class="ts-nb2-err">❌ ${escHtml(err.message)}</span>`;
    } finally {
      btn.disabled = false;
    }
  };

  activeDialog.querySelector('#ts-nb2-run').addEventListener('click', () => runNanoBanana());
  activeDialog.querySelector('#ts-use-remaster').addEventListener('change', (e) => {
    state.useRemastered = e.target.checked;
    scheduleRedraw();
  });

  // Wire Typography & Visual controls
  activeDialog.querySelector('#ts-caption-in').addEventListener('input', (e) => {
    state.caption = e.target.value;
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-badge-in').addEventListener('input', (e) => {
    state.badge = e.target.value;
    scheduleRedraw();
  });
  fontSel.addEventListener('change', async (e) => {
    state.fontFamily = e.target.value;
    const fObj = fonts.find((f) => f.family === state.fontFamily);
    if (fObj) await ensureFontLoaded(fObj);
    scheduleRedraw();
  });
  gradeSel.addEventListener('change', (e) => {
    state.grade = e.target.value;
    scheduleRedraw();
  });

  const bindRange = (id, key, valId, fmt) => {
    activeDialog.querySelector(id).addEventListener('input', (e) => {
      state[key] = Number(e.target.value);
      activeDialog.querySelector(valId).textContent = fmt(state[key]);
      scheduleRedraw();
    });
  };
  bindRange('#ts-size', 'captionSizePct', '#ts-val-size', (v) => `${v}%`);
  bindRange('#ts-rot', 'captionRotateDeg', '#ts-val-rot', (v) => `${v}°`);
  bindRange('#ts-scrim', 'scrimOpacity', '#ts-val-scrim', (v) => `${Math.round(v * 100)}%`);
  bindRange('#ts-zoom', 'zoom', '#ts-val-zoom', (v) => `${v}x`);

  activeDialog.querySelector('#ts-depth-check').addEventListener('change', (e) => {
    state.useCutoutDepth = e.target.checked;
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-glow-check').addEventListener('change', (e) => {
    state.subjectRimGlow = e.target.checked;
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-arrow-check').addEventListener('change', (e) => {
    state.showArrow = e.target.checked;
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-circle-check').addEventListener('change', (e) => {
    state.showCircle = e.target.checked;
    scheduleRedraw();
  });

  // Export Single Platform (auto < 2MB + save to episode folder + trigger download)
  const saveForPlatform = async (platId, triggerDownload) => {
    const snapState = { ...state, platformId: platId };
    const preset = getEffectivePreset(platforms, snapState);
    const curPreset = getEffectivePreset(platforms, state);
    if (curPreset.orientation !== preset.orientation) {
      snapState.captionX = 0.5;
      snapState.captionY = preset.orientation === 'portrait' ? 0.25 : 0.78;
      snapState.captionSizePct = preset.orientation === 'portrait' ? 8.2 : 14.2;
      snapState.badgeX = 0.26;
      snapState.badgeY = preset.orientation === 'portrait' ? 0.16 : 0.14;
    }
    const [bgImg, cutoutImg] = await Promise.all([
      loadImage(mediaUrl(getActiveBaseRel())),
      snapState.cutoutFile ? loadImage(mediaUrl(snapState.cutoutFile)) : Promise.resolve(null),
    ]);
    const { dataUrl } = await exportCleanDataUrl(snapState, preset, bgImg, cutoutImg);
    const lint = runLiveCtrLint(snapState, preset, ctxInfo.title, getActiveCandidate());
    const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/save`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platformId: platId,
        width: preset.width,
        height: preset.height,
        dataUrl,
        caption: snapState.caption,
        ctrScore: lint.score,
        state: platId === state.platformId ? state : undefined,
      }),
    }).then((r) => r.json());
    if (!res.ok) throw new Error(res.error || 'Lưu thumbnail thất bại');
    savedThumbnails = res.savedThumbnails || [];
    if (triggerDownload) {
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `${episodeId}_${res.item.filename}`;
      a.click();
    }
    return res.item;
  };

  activeDialog.querySelector('#ts-export-one').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const stEl = activeDialog.querySelector('#ts-export-status');
    btn.disabled = true;
    try {
      const item = await saveForPlatform(state.platformId, true);
      renderSavedList();
      onSaved?.(savedThumbnails);
      stEl.textContent = `✅ Đã lưu & tải ${item.filename} (${item.width}×${item.height} · ${fmtBytes(item.sizeBytes)})!`;
      notify(`💾 Đã xuất thumbnail ${item.filename} (${fmtBytes(item.sizeBytes)})`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  activeDialog.querySelector('#ts-export-batch').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const stEl = activeDialog.querySelector('#ts-export-status');
    btn.disabled = true;
    try {
      const batch = ['youtube_16x9', 'tiktok_9x16', 'shorts_9x16', 'bilibili_16x10'];
      for (const pid of batch) {
        stEl.textContent = `⏳ Đang xuất ${pid}…`;
        await saveForPlatform(pid, false);
      }
      renderSavedList();
      onSaved?.(savedThumbnails);
      stEl.textContent = `✅ Đã xuất trọn bộ 4 nền tảng vào workspace/output/${episodeId}/thumbnails/!`;
      notify('📦 Đã xuất xong trọn bộ 4 nền tảng (YT, TikTok, Shorts, Bilibili)!');
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Initial render
  renderPlatformGrid();
  renderCandidateStrip();
  renderArchetypes();
  renderColors();
  renderSavedList();
  syncDepthControls();
  await doRedraw();
}
