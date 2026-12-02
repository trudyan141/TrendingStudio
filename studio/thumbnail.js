// AI Thumbnail Studio — Prompt-First Composer + Conversational AI Edit + Non-Destructive Version History
// Pure ES module, zero external CDN dependencies.

const THUMB_LANG_KEY = 'trendingstudio_thumb_lang_v1';
const THUMB_PROV_KEY = 'trendingstudio_thumb_ai_prov_v1';

const ARCHETYPES = [
  { id: 'shock', icon: '⚡', label: 'Sốc Con Số' },
  { id: 'cinema', icon: '🎬', label: 'Poster Điện Ảnh' },
  { id: 'depth', icon: '🧊', label: 'Chiều Sâu 3D' },
  { id: 'arrow', icon: '🎯', label: 'Điểm Nhấn Bí Ẩn' },
  { id: 'before_after', icon: '🌓', label: 'Trước / Sau' },
  { id: 'vs', icon: '⚔️', label: 'Đối Đầu VS' },
  { id: 'proof', icon: '🧾', label: 'Bằng Chứng Thực Tế' },
  { id: 'clean', icon: '📱', label: 'Tối Giản Nổi Bật' },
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

const QUICK_EDIT_CHIPS = [
  { label: '🎬 Sát nhân vật & bối cảnh clip gốc', text: 'Giữ đúng ngoại hình nhân vật, trang phục, món đồ và bối cảnh thật từ ảnh clip gốc (Image 2/3), không tự bịa người lạ hay nền đen trơn.' },
  { label: '🔠 Chữ Hook to & nổi bật hơn', text: 'Thêm hoặc làm chữ Hook ngắn (2–4 từ) trên ảnh to hơn, đậm hơn, viền đen dày nổi bật ở cỡ nhỏ.' },
  { label: '😱 Biểu cảm / Kịch tính hơn', text: 'Tăng kịch tính và biểu cảm chủ thể mạnh hơn, ánh sáng viền nổi bật hơn.' },
  { label: '🎨 Tương phản chữ / hậu cảnh', text: 'Làm hậu cảnh dịu tương phản hơn để chữ Hook và chủ thể chính bật hẳn lên nhưng vẫn giữ bối cảnh thật của clip.' },
  { label: '🧹 Xóa chữ thừa / logo rác', text: 'Xóa sạch các chữ nhỏ, phụ đề thừa hoặc logo góc ảnh, giữ ảnh sạch sẽ.' },
  { label: '📐 Né góc dưới-phải Safe Zone', text: 'Dịch chủ thể và chữ khỏi góc dưới-bên-phải để không bị nhãn thời lượng video che mất.' },
];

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
 * 0-Token Live CTR Linter.
 */
function runLiveCtrLint(state, preset, videoTitle, activeCandidate, manualOverlayEnabled) {
  const issues = [];
  let score = 100;
  const caption = (state.caption || '').trim();
  const words = caption ? caption.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  if (state.textMode !== 'no_text') {
    if (wordCount === 0) {
      score -= 12;
      issues.push({ severity: 'warn', msg: 'Chưa có chữ hook trên ảnh — nên thêm 2–4 từ gây tò mò.' });
    } else if (wordCount > 5) {
      score -= 18;
      issues.push({ severity: 'error', msg: `Chữ trên ảnh ${wordCount} từ (nên ≤ 4 từ) — khó đọc trên điện thoại.` });
    } else if (wordCount === 5) {
      score -= 6;
      issues.push({ severity: 'tip', msg: '5 từ hơi dài — rút còn 3–4 từ sẽ đấm mạnh hơn ở cỡ 168px.' });
    }

    const capToks = normalizeTokens(caption);
    const titleToks = new Set(normalizeTokens(videoTitle));
    let overlap = 0;
    capToks.forEach((t) => { if (titleToks.has(t)) overlap++; });
    if (capToks.length >= 2 && overlap / capToks.length >= 0.7) {
      score -= 12;
      issues.push({ severity: 'warn', msg: 'Chữ trên ảnh lặp lại tiêu đề — nên tạo khoảng trống tò mò (Curiosity Gap).' });
    }
  }

  if (manualOverlayEnabled && wordCount > 0) {
    const minSizePct = preset.orientation === 'portrait' ? 6.5 : 10.0;
    if (state.captionSizePct < minSizePct) {
      score -= 14;
      issues.push({ severity: 'error', msg: `Cỡ chữ hơi nhỏ (${state.captionSizePct.toFixed(1)}%) — kéo ≥ ${minSizePct}%.` });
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
    for (const ov of preset.overlays || []) {
      if (ov.kind === 'danger' && rectsOverlap(capBox, ov)) {
        score -= 16;
        issues.push({ severity: 'error', msg: `Chữ đè vùng cấm "${ov.label}" — kéo chữ khỏi vùng đỏ.` });
        break;
      }
    }
  }

  if (!state.activeVersionId && activeCandidate) {
    if (activeCandidate.bottomBusyScore > 0.6 && !state.autoTrimSubtitle) {
      score -= 6;
      issues.push({ severity: 'tip', msg: 'Khung gốc có phụ đề đáy — khi chạy AI, AI sẽ tự loại bỏ phụ đề này.' });
    }
  }

  if (state.activeVersionId) score = Math.min(100, score + 4);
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
  const fx = Number.isFinite(state.focalX) ? state.focalX : 0.5;
  const fy = Number.isFinite(state.focalY) ? state.focalY : 0.44;
  const trimShiftY = state.autoTrimSubtitle ? dh * 0.045 : 0;
  let dx = cw * 0.5 - dw * fx + (Number(state.panX) || 0) * cw;
  let dy = ch * 0.46 - dh * fy + (Number(state.panY) || 0) * ch + trimShiftY;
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
  ctx.strokeStyle = '#090D16';
  ctx.lineWidth = lw + 6;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();
  ctx.strokeStyle = '#FF2438';
  ctx.lineWidth = lw;
  ctx.shadowColor = 'rgba(255,36,56,0.55)';
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();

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
 * Renders either:
 * - Pure AI Thumbnail Version (when pureAiMode=true: crisp cover render + optional Safe Zone guides)
 * - Or Manual Canvas Overlay (when user chose leave_space / expanded Manual Typography drawer)
 */
async function renderThumbnailCanvas(canvas, state, preset, opts = {}) {
  const { showSafeZones = false, bgImg = null, cutoutImg = null, pureAiMode = false } = opts;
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

  if (pureAiMode) {
    if (bgImg) {
      const rect = computeDrawRect(bgImg.naturalWidth, bgImg.naturalHeight, cw, ch, {
        ...state,
        zoom: 1.0,
        panX: 0,
        panY: 0,
        focalX: 0.5,
        focalY: 0.5,
        autoTrimSubtitle: false,
      });
      ctx.drawImage(bgImg, rect.dx, rect.dy, rect.dw, rect.dh);
    }
  } else {
    const grade = GRADE_FILTERS[state.grade] || GRADE_FILTERS.viral_pop;
    const colors = COLOR_PRESETS[state.colorPreset] || COLOR_PRESETS.yellow;

    if (bgImg) {
      const rect = computeDrawRect(bgImg.naturalWidth, bgImg.naturalHeight, cw, ch, state);
      ctx.save();
      ctx.filter = grade.filter === 'none' ? 'none' : grade.filter;
      ctx.drawImage(bgImg, rect.dx, rect.dy, rect.dw, rect.dh);
      ctx.restore();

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

    const scrimAlpha = Math.max(0, Math.min(0.95, Number(state.scrimOpacity) ?? 0.52));
    if (scrimAlpha > 0.02) {
      const capY = Number(state.captionY) || 0.76;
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
      const lineH = fontSize * 1.17;
      const totalH = lines.length * lineH;
      const cx = cw * (Number(state.captionX) || 0.5);
      const cy = ch * (Number(state.captionY) || 0.76);
      ctx.translate(cx, cy);
      const rot = ((Number(state.captionRotateDeg) || 0) * Math.PI) / 180;
      if (rot) ctx.rotate(rot);

      const strokeW = Math.max(5, Math.round(fontSize * 0.11));
      let globalWordIdx = 0;
      const allWordsCount = lines.join(' ').split(/\s+/).filter(Boolean).length;
      const autoHighlightIdx = allWordsCount >= 2 ? allWordsCount - 1 : 0;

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
          const fillColor = isAccent ? colors.accent : colors.main;

          ctx.save();
          ctx.lineJoin = 'round';
          ctx.miterLimit = 2;
          ctx.shadowColor = 'rgba(0, 0, 0, 0.85)';
          ctx.shadowBlur = Math.round(fontSize * 0.22);
          ctx.shadowOffsetY = Math.round(fontSize * 0.08);
          ctx.strokeStyle = colors.stroke;
          ctx.lineWidth = strokeW;
          ctx.strokeText(word, wordCenterX, y);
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

    const isDepthBehind = Boolean(state.useCutoutDepth && cutoutImg);
    if (isDepthBehind) drawCaptionLayer();
    if (cutoutImg && (state.useCutoutDepth || state.subjectRimGlow)) {
      const rect = computeDrawRect(cutoutImg.naturalWidth, cutoutImg.naturalHeight, cw, ch, state);
      ctx.save();
      ctx.drawImage(cutoutImg, rect.dx, rect.dy, rect.dw, rect.dh);
      ctx.restore();
    }
    if (!isDepthBehind) drawCaptionLayer();

    const badgeText = (state.badge || '').trim();
    if (badgeText) {
      ctx.save();
      const bFont = Math.max(22, Math.round(ch * (preset.orientation === 'portrait' ? 0.032 : 0.052)));
      ctx.font = `800 ${bFont}px "Be Vietnam Pro", "Montserrat", sans-serif`;
      const tw = ctx.measureText(badgeText).width;
      const bw = tw + bFont * 1.1;
      const bh = bFont * 1.6;
      ctx.translate(cw * (Number(state.badgeX) || 0.22), ch * (Number(state.badgeY) || 0.14));
      ctx.rotate(-0.045);
      ctx.fillStyle = colors.badgeBg;
      drawRoundedRect(ctx, -bw / 2, -bh / 2, bw, bh, Math.round(bFont * 0.24));
      ctx.fill();
      ctx.fillStyle = colors.badgeFg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, 0, bFont * 0.03);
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
  }

  // Safe-Zone Overlay Guides (Preview ONLY — NEVER exported!)
  if (showSafeZones && Array.isArray(preset.overlays)) {
    ctx.save();
    for (const ov of preset.overlays) {
      const rx = ov.x * cw;
      const ry = ov.y * ch;
      const rw = ov.w * cw;
      const rh = ov.h * ch;
      if (ov.kind === 'danger') {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.26)';
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.9)';
        ctx.lineWidth = Math.max(2, cw * 0.0025);
        ctx.setLineDash([10, 6]);
        ctx.strokeRect(rx, ry, rw, rh);
        ctx.setLineDash([]);
        ctx.fillStyle = '#FFFFFF';
        ctx.font = `700 ${Math.max(15, Math.round(cw * 0.017))}px "Be Vietnam Pro", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`⛔ ${ov.label}`, rx + rw / 2, ry + rh / 2);
      } else {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.92)';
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

async function exportCleanDataUrl(state, preset, bgImg, cutoutImg, pureAiMode) {
  const off = document.createElement('canvas');
  await renderThumbnailCanvas(off, state, preset, { showSafeZones: false, bgImg, cutoutImg, pureAiMode });
  const maxBytes = preset.maxFileBytes || 1_950_000;
  for (const q of [0.94, 0.90, 0.85, 0.78, 0.70]) {
    const dataUrl = off.toDataURL('image/jpeg', q);
    const estBytes = Math.round((dataUrl.length * 3) / 4);
    if (estBytes <= maxBytes || q === 0.70) return { dataUrl, estBytes };
  }
  return { dataUrl: off.toDataURL('image/jpeg', 0.88), estBytes: 0 };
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
          <h2>🎨 AI Thumbnail Studio</h2>
          <span class="badge" id="ts-ep-badge">${escHtml(episodeId)} · ${escHtml(videoFile || 'final.mp4')}</span>
          <span class="ts-token-pill" id="ts-token-pill">⚡ 0 tokens</span>
        </div>
        <div class="ts-header-actions">
          <button type="button" class="btn btn-sm" id="ts-toggle-safe" aria-pressed="true">🛡️ Safe Zone: BẬT</button>
          <button type="button" class="btn btn-sm" id="ts-toggle-compare" aria-pressed="false" disabled>🔍 So sánh Trước/Sau</button>
          <button type="button" class="btn btn-sm" id="ts-toggle-feed" aria-pressed="false">📺 Feed Simulator</button>
          <button type="button" class="btn btn-sm" id="ts-close-btn">✕ Đóng</button>
        </div>
      </header>
      <div class="ts-body" id="ts-body">
        <div class="ts-loading">⏳ Đang chuẩn bị lưới ảnh toàn cảnh video &amp; khung hình đẹp nhất (0 token)…</div>
      </div>
    </div>
  `;
  activeDialog.showModal();
  activeDialog.querySelector('#ts-close-btn')?.addEventListener('click', () => activeDialog.close());

  const [initRes, mineRes] = await Promise.all([
    fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/init?video=${encodeURIComponent(videoFile || 'final.mp4')}`).then((r) => r.json()),
    fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/mine`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoFile: videoFile || 'final.mp4', count: 8 }),
    }).then((r) => r.json()),
  ]);

  if (!initRes?.ok) {
    activeDialog.querySelector('#ts-body').innerHTML = `<div class="ts-error">❌ ${escHtml(initRes?.error || 'Không mở được Thumbnail Studio')}</div>`;
    return;
  }

  const platforms = initRes.platforms || [];
  const languages = initRes.languages || [
    { id: 'vi', label: '🇻🇳 Tiếng Việt' },
    { id: 'en', label: '🇺🇸 English' },
  ];
  const fonts = initRes.fonts || [];
  const ctxInfo = initRes.context || { title: episodeId, hookLine: '', contentSummary: '', lang: 'vi' };
  const clipGrid = initRes.clipGrid || null;
  let candidates = mineRes?.ok ? (mineRes.candidates || []) : [];
  let thumbVersions = initRes.thumbVersions || [];
  let savedThumbnails = initRes.savedThumbnails || [];
  let bets = [];
  let totalTokensSession = 0;
  let showSafeZones = true;
  let showCompare = false;
  let showFeedSim = false;
  let feedDarkMode = true;
  let promptManuallyEdited = false;

  const priorityFonts = fonts.filter((f) => ['Anton', 'Oswald', 'Barlow Condensed ExtraBold', 'Paytone One', 'Be Vietnam Pro'].includes(f.family));
  await Promise.all(priorityFonts.map(ensureFontLoaded));

  const suggestedPlat = mineRes?.suggestedPlatform || 'youtube_16x9';
  const savedLang = localStorage.getItem(THUMB_LANG_KEY) || ctxInfo.lang || 'vi';
  const defaultProv =
    localStorage.getItem(THUMB_PROV_KEY) ||
    (initRes.geminiWebConnected ? 'gemini_web' : initRes.antigravityBridgeAvailable ? 'antigravity' : 'gemini_web');

  const isPortraitInit = suggestedPlat.includes('9x16');
  const firstCand = candidates[0] || null;
  const activeVerInit = thumbVersions.find((v) => v.isStarred) || thumbVersions[0] || null;

  let state = {
    platformId: suggestedPlat,
    customWidth: 1280,
    customHeight: 720,
    language: savedLang,
    videoTitle: ctxInfo.title || episodeId,
    contentSummary: ctxInfo.contentSummary || ctxInfo.hookLine || ctxInfo.title || '',
    visualConcept: '',
    caption: ctxInfo.defaultHookCaption || '',
    badge: '',
    textMode: 'ai_text', // 'ai_text' | 'leave_space' | 'no_text'
    archetype: isPortraitInit ? 'clean' : 'shock',
    colorPreset: 'yellow',
    customNotes: '',
    aiProvider: defaultProv,
    includeClipGrid: Boolean(clipGrid?.exists),
    includeHeroFrame: Boolean(firstCand),
    heroRelFile: firstCand?.file || '',
    extraRefRelFile: '',
    activeVersionId: activeVerInit?.id || null,
    compareBaseId: thumbVersions.length >= 2 ? thumbVersions[1].id : null,
    // Manual Canvas fallback state (only used when textMode === 'leave_space' or Manual drawer enabled)
    manualOverlayEnabled: false,
    grade: 'viral_pop',
    fontFamily: 'Anton',
    captionSizePct: isPortraitInit ? 8.2 : 13.8,
    captionX: isPortraitInit ? 0.5 : 0.34,
    captionY: isPortraitInit ? 0.24 : 0.74,
    captionRotateDeg: -2,
    badgeX: 0.22,
    badgeY: isPortraitInit ? 0.14 : 0.14,
    zoom: 1.0,
    panX: 0,
    panY: 0,
    focalX: firstCand?.focalX ?? 0.5,
    focalY: firstCand?.focalY ?? 0.44,
    cutoutFile: null,
    useCutoutDepth: false,
    subjectRimGlow: false,
    showArrow: false,
    arrowFromX: 0.3,
    arrowFromY: 0.3,
    arrowToX: 0.54,
    arrowToY: 0.44,
    scrimOpacity: 0.5,
    autoTrimSubtitle: false,
  };

  if (initRes.savedState) {
    state = {
      ...state,
      ...initRes.savedState,
      caption: initRes.savedState.caption || state.caption,
      contentSummary: state.contentSummary.length > (initRes.savedState.contentSummary || '').length
        ? state.contentSummary
        : (initRes.savedState.contentSummary || state.contentSummary),
      activeVersionId: activeVerInit?.id || initRes.savedState.activeVersionId || null,
    };
  }

  let suggestProvider = initRes.hasGeminiApiKey ? 'gemini_api' : initRes.geminiWebConnected ? 'gemini_web' : 'auto';
  let lastAntigravityPrompt = '';

  const mediaUrl = (rel) => (rel ? `/media/output/${encodeURIComponent(episodeId)}/thumbnails/${rel}` : '');
  const getActiveVersion = () => thumbVersions.find((v) => v.id === state.activeVersionId) || null;
  const getActiveCandidate = () => candidates.find((c) => c.file === state.heroRelFile) || candidates[0] || null;
  const isManualOverlayActive = () => state.manualOverlayEnabled || state.textMode === 'leave_space';

  const updateTokenPill = (labelOverride) => {
    const el = activeDialog.querySelector('#ts-token-pill');
    if (el) el.textContent = labelOverride || `⚡ ${totalTokensSession} tokens phiên này`;
  };

  const bodyEl = activeDialog.querySelector('#ts-body');
  bodyEl.innerHTML = `
    <aside class="ts-col ts-col-left">
      <section class="ts-card">
        <div class="ts-card-head">
          <strong>1. Ngôn ngữ &amp; Chuẩn Nền tảng</strong>
          <span class="hint" id="ts-plat-dim"></span>
        </div>
        <div class="ts-field-row">
          <label class="ts-field">Ngôn ngữ Thumbnail &amp; Content
            <select id="ts-lang-sel"></select>
          </label>
          <label class="ts-field">Nguồn AI Tạo / Sửa ảnh
            <select id="ts-ai-prov">
              <option value="gemini_web">🌐 Gemini Web ($0 · Full-Size 2K+)</option>
              <option value="antigravity">⚡ Antigravity (Agent + Copy)</option>
              <option value="gemini_api">🔑 Gemini API (gemini-3.1-flash-image)</option>
            </select>
          </label>
        </div>
        <div class="ts-plat-grid" id="ts-plat-grid"></div>
        <div class="ts-custom-size" id="ts-custom-size" hidden>
          <label>Rộng <input type="number" id="ts-custom-w" min="320" max="3840" value="${state.customWidth}"></label>
          <label>Cao <input type="number" id="ts-custom-h" min="320" max="3840" value="${state.customHeight}"></label>
        </div>
        <p class="hint ts-plat-note" id="ts-plat-note"></p>
      </section>

      <section class="ts-card">
        <div class="ts-card-head">
          <strong>2. Ảnh Nội dung Video gửi cho AI</strong>
          <div class="ts-inline-btns">
            <button type="button" class="btn btn-xs" id="ts-grab-now" title="Chụp khung đang dừng trên Player">📸 ${fmtSec(currentTimeSec)}</button>
            <label class="btn btn-xs ts-upload-lbl" title="Thêm ảnh nhân vật / logo / mẫu riêng">📁 Ảnh mẫu<input type="file" id="ts-upload-input" accept="image/*" hidden></label>
          </div>
        </div>
        ${clipGrid ? `
          <div class="ts-grid-preview-row">
            <img src="${escHtml(clipGrid.url)}" alt="Lưới toàn video" class="ts-grid-thumb" />
            <div class="ts-grid-meta">
              <label class="ts-check-line"><input type="checkbox" id="ts-use-grid" ${state.includeClipGrid ? 'checked' : ''}> <strong>Gửi Lưới toàn cảnh video (4×4)</strong></label>
              <span class="hint">${escHtml(clipGrid.label)} — giúp AI hiểu hết nhân vật, bối cảnh &amp; mạch clip.</span>
            </div>
          </div>
        ` : `<p class="hint">Video chưa có lưới 4×4; hệ thống sẽ tự gửi khung hình rõ nhất.</p>`}
        <label class="ts-check-line"><input type="checkbox" id="ts-use-hero" ${state.includeHeroFrame ? 'checked' : ''}> Kẹp thêm 1 khung cận nét cao (giữ sát mặt nhân vật/đồ vật clip)</label>
        <details class="ts-sub-details">
          <summary>Chọn khung hình cận / Ảnh mẫu ngoài (${candidates.length} khung)</summary>
          <div class="ts-cand-strip" id="ts-cand-strip"></div>
        </details>
      </section>

      <section class="ts-card">
        <div class="ts-card-head">
          <strong>3. Content &amp; Gợi ý AI (Title + Hook)</strong>
          <select id="ts-suggest-prov" class="ts-mini-select">
            <option value="auto" ${suggestProvider === 'auto' ? 'selected' : ''}>⚡ Tự động (${escHtml(initRes.geminiModel)})</option>
            <option value="gemini_api" ${suggestProvider === 'gemini_api' ? 'selected' : ''}>🔑 Gemini API Free</option>
            <option value="gemini_web" ${suggestProvider === 'gemini_web' ? 'selected' : ''}>🌐 Gemini Web ($0)</option>
            <option value="offline">💻 Offline (0 tok)</option>
          </select>
        </div>
        <div class="ts-suggest-row">
          <input type="text" id="ts-suggest-hint" placeholder="Góc nhấn tuỳ chọn (VD: xe 2 tỷ, cái kết sốc)..." />
          <button type="button" class="btn btn-sm primary" id="ts-suggest-btn">✨ Gợi ý Content A/B/C</button>
        </div>
        <div class="ts-bets-list" id="ts-bets-list"></div>

        <label class="ts-field">Tiêu đề Video (Title — AI dựa vào để không lặp chữ)
          <div class="ts-inline-input">
            <input type="text" id="ts-title-in" value="${escHtml(state.videoTitle)}" placeholder="VD: Đánh giá Li Mega sau 10.000km...">
            <button type="button" class="btn btn-xs" id="ts-copy-title" title="Copy Tiêu đề">📋</button>
          </div>
        </label>
        <label class="ts-field">Tóm tắt nội dung Video (AI đọc để dựng ảnh hợp lý)
          <textarea id="ts-summary-in" rows="3" placeholder="Tóm tắt diễn biến chính, điểm cao trào, vật thể chính của clip...">${escHtml(state.contentSummary)}</textarea>
        </label>
        <div class="ts-field-row">
          <label class="ts-field">Chữ Hook trên Thumbnail (≤ 4 từ)
            <input type="text" id="ts-caption-in" value="${escHtml(state.caption)}" placeholder="Để trống = AI tự nghĩ Hook 2–4 từ">
          </label>
          <label class="ts-field">Chế độ Chữ
            <select id="ts-textmode-sel">
              <option value="ai_text" ${state.textMode === 'ai_text' ? 'selected' : ''}>🤖 AI tự vẽ chữ vào ảnh</option>
              <option value="leave_space" ${state.textMode === 'leave_space' ? 'selected' : ''}>🎨 AI chừa trống + Studio đè chữ Việt</option>
              <option value="no_text" ${state.textMode === 'no_text' ? 'selected' : ''}>🖼️ Không chữ (Thuần hình ảnh)</option>
            </select>
          </label>
        </div>
      </section>

      <section class="ts-card ts-generate-card">
        <div class="ts-card-head"><strong>4. Phong cách &amp; Tạo Thumbnail AI</strong></div>
        <div class="ts-arch-grid" id="ts-arch-grid"></div>
        <div class="ts-color-row" id="ts-color-row"></div>
        <input type="text" id="ts-notes-in" value="${escHtml(state.customNotes)}" placeholder="Yêu cầu thêm tuỳ chọn (VD: ánh sáng sunset, góc cận xe)..." />
        <details class="ts-sub-details" id="ts-prompt-details">
          <summary>👁️ Xem / Chỉnh sửa Prompt đầy đủ gửi sang AI</summary>
          <textarea id="ts-full-prompt" rows="6" placeholder="Prompt sẽ tự sinh từ toàn bộ config &amp; nội dung ở trên..."></textarea>
          <button type="button" class="btn btn-xs" id="ts-reset-prompt">↻ Tạo lại Prompt theo Config</button>
        </details>
        <button type="button" class="btn primary ts-gen-main" id="ts-gen-btn">🚀 Tạo Thumbnail AI (Lưu thành Version mới)</button>
        <div class="ts-nb2-status" id="ts-gen-status"></div>
        <div class="ts-ag-box" id="ts-ag-box" hidden>
          <p class="hint" id="ts-ag-note"></p>
          <div class="ts-inline-btns">
            <button type="button" class="btn btn-xs primary" id="ts-ag-copy">📋 Copy Prompt Antigravity</button>
            <button type="button" class="btn btn-xs" id="ts-ag-open">📂 Mở thư mục ảnh</button>
            <button type="button" class="btn btn-xs" id="ts-ag-scan">↻ Quét ảnh mới</button>
          </div>
        </div>
      </section>
    </aside>

    <main class="ts-col ts-col-center">
      <div class="ts-canvas-stage" id="ts-stage-wrap">
        <div class="ts-stage-badge-row">
          <span class="badge" id="ts-active-ver-badge">Chưa có bản AI — đang xem khung gốc</span>
          <span class="hint" id="ts-active-ver-meta"></span>
        </div>
        <div class="ts-compare-wrap" id="ts-compare-wrap">
          <canvas id="ts-main-canvas" class="ts-main-canvas"></canvas>
          <div class="ts-compare-overlay" id="ts-compare-overlay" hidden>
            <img id="ts-compare-before-img" alt="Bản trước" />
          </div>
          <input type="range" id="ts-compare-slider" class="ts-compare-slider" min="5" max="95" value="50" hidden />
        </div>
        <div class="ts-compare-controls" id="ts-compare-controls" hidden>
          <label>So sánh với bản cũ: <select id="ts-compare-ver-sel"></select></label>
          <span class="hint">Kéo thanh giữa ảnh để soi Trước ↔ Sau</span>
        </div>
      </div>

      <section class="ts-card ts-history-card">
        <div class="ts-card-head">
          <strong>🗂️ Lịch sử các Version Thumbnail (Không bao giờ mất bản đạt)</strong>
          <span class="hint" id="ts-ver-count">${thumbVersions.length} version</span>
        </div>
        <div class="ts-ver-strip" id="ts-ver-strip"></div>
      </section>

      <div class="ts-ctr-bar" id="ts-ctr-bar"></div>

      <div class="ts-preview-strip">
        <div class="ts-squint-box">
          <div class="ts-squint-head"><strong>📱 Mobile Squint (168px)</strong> <span class="hint">Rõ ở cỡ này = CTR cao</span></div>
          <img id="ts-squint-img" class="ts-squint-img" alt="Mobile 168px preview" />
        </div>
        <div class="ts-saved-box">
          <div class="ts-squint-head"><strong>💾 File đã xuất của tập</strong> <span class="hint" id="ts-saved-count"></span></div>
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
      <section class="ts-card ts-edit-card">
        <div class="ts-card-head">
          <strong>🪄 Yêu cầu AI Sửa Thumbnail này</strong>
          <span class="badge" id="ts-edit-target-badge">${activeVerInit ? activeVerInit.id : 'Frame gốc'}</span>
        </div>
        <p class="hint ts-edit-desc">Chọn bản bạn ưng ở dải Lịch sử rồi mô tả điểm muốn sửa — AI sẽ sửa dựa trên chính ảnh đó và lưu thành <strong>Version mới</strong> (giữ nguyên bản cũ).</p>
        <div class="ts-quick-chips" id="ts-quick-chips"></div>
        <textarea id="ts-edit-prompt" rows="4" placeholder="VD: Giữ đúng nhân vật & bối cảnh tiệm ăn từ clip gốc, thêm chữ Hook '1 THÁNG LƯƠNG?!' màu vàng to rõ ở góc trên..."></textarea>
        <label class="ts-check-line"><input type="checkbox" id="ts-edit-keep-refs" checked> Kẹp kèm ảnh clip gốc (giúp AI lấy đúng mặt/bối cảnh khi sửa)</label>
        <button type="button" class="btn primary ts-gen-main" id="ts-edit-btn">🪄 Gửi AI Sửa → Tạo Version mới</button>
        <div class="ts-nb2-status" id="ts-edit-status"></div>
      </section>

      <details class="ts-card ts-manual-details" id="ts-manual-details" ${state.textMode === 'leave_space' ? 'open' : ''}>
        <summary><strong>🎨 Chèn chữ Việt &amp; Chỉnh tay nâng cao</strong> <span class="hint">(Tuỳ chọn)</span></summary>
        <div class="ts-manual-body">
          <label class="ts-check-line"><input type="checkbox" id="ts-manual-enable" ${isManualOverlayActive() ? 'checked' : ''}> Bật lớp chữ Việt của Studio lên ảnh đang xem</label>
          <div class="ts-field-row">
            <label class="ts-field">Font Tiếng Việt<select id="ts-font-sel"></select></label>
            <label class="ts-field">Nhãn Badge<input type="text" id="ts-badge-in" value="${escHtml(state.badge)}" placeholder="VD: SỰ THẬT"></label>
          </div>
          <label class="ts-field">Màu điện ảnh (Color Grade)<select id="ts-grade-sel"></select></label>
          <div class="ts-sliders">
            <label>Cỡ chữ <span id="ts-val-size">${state.captionSizePct}%</span><input type="range" id="ts-size" min="5" max="24" step="0.5" value="${state.captionSizePct}"></label>
            <label>Độ nghiêng <span id="ts-val-rot">${state.captionRotateDeg}°</span><input type="range" id="ts-rot" min="-12" max="12" step="1" value="${state.captionRotateDeg}"></label>
            <label>Lớp tối Scrim <span id="ts-val-scrim">${Math.round(state.scrimOpacity * 100)}%</span><input type="range" id="ts-scrim" min="0" max="0.9" step="0.05" value="${state.scrimOpacity}"></label>
            <label>Phóng to ảnh <span id="ts-val-zoom">${state.zoom}x</span><input type="range" id="ts-zoom" min="1" max="2.2" step="0.05" value="${state.zoom}"></label>
          </div>
          <div class="ts-inline-btns">
            <button type="button" class="btn btn-xs" id="ts-cutout-btn">✂️ Tách chủ thể 3D</button>
            <label class="ts-check-line"><input type="checkbox" id="ts-arrow-check" ${state.showArrow ? 'checked' : ''}> 🏹 Mũi tên đỏ</label>
          </div>
        </div>
      </details>

      <section class="ts-card ts-export-card">
        <div class="ts-card-head"><strong>💾 Xuất Thumbnail Đạt Chuẩn</strong></div>
        <button type="button" class="btn primary ts-export-main" id="ts-export-one">💾 Tải &amp; Lưu bản đang xem (<span id="ts-export-dim"></span>)</button>
        <button type="button" class="btn ts-export-batch" id="ts-export-batch">📦 Xuất trọn bộ 4 Nền tảng (YT + TikTok + Shorts + Bilibili)</button>
        <p class="hint" id="ts-export-status">Tự nén &lt; 2MB chuẩn YouTube Studio &amp; lưu vào thư mục tập.</p>
      </section>
    </aside>
  `;

  const mainCanvas = activeDialog.querySelector('#ts-main-canvas');
  const squintImg = activeDialog.querySelector('#ts-squint-img');

  // Populate Language selector
  const langSel = activeDialog.querySelector('#ts-lang-sel');
  languages.forEach((l) => {
    const opt = document.createElement('option');
    opt.value = l.id;
    opt.textContent = l.label;
    if (l.id === state.language) opt.selected = true;
    langSel.append(opt);
  });
  activeDialog.querySelector('#ts-ai-prov').value = state.aiProvider;

  // Sync full prompt preview from server (0 tokens)
  let promptSyncTimer = null;
  const syncPromptPreview = (force = false) => {
    if (promptManuallyEdited && !force) return;
    clearTimeout(promptSyncTimer);
    promptSyncTimer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/build-prompt`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            platformId: state.platformId,
            customWidth: state.customWidth,
            customHeight: state.customHeight,
            language: state.language,
            videoTitle: state.videoTitle,
            contentSummary: state.contentSummary,
            visualConcept: state.visualConcept,
            caption: state.caption,
            badge: state.badge,
            textMode: state.textMode,
            archetype: state.archetype,
            colorPreset: state.colorPreset,
            customNotes: state.customNotes,
            hasClipGrid: state.includeClipGrid && Boolean(clipGrid?.exists),
            hasHeroFrame: state.includeHeroFrame && Boolean(state.heroRelFile),
            hasExtraRef: Boolean(state.extraRefRelFile),
          }),
        }).then((r) => r.json());
        if (res?.ok && res.prompt) {
          const box = activeDialog.querySelector('#ts-full-prompt');
          if (box) box.value = res.prompt;
        }
      } catch {
        // ignore transient preview error
      }
    }, 120);
  };

  // Render Platforms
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
        state.platformId = p.id;
        renderPlatformGrid();
        syncPromptPreview();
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

  // Render Candidates
  const renderCandidateStrip = () => {
    const strip = activeDialog.querySelector('#ts-cand-strip');
    strip.replaceChildren();
    candidates.forEach((c) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ts-cand-item${state.heroRelFile === c.file ? ' is-active' : ''}`;
      btn.innerHTML = `<img src="${escHtml(c.url)}" alt="#${c.index}" loading="lazy"><span>#${c.index} · ${fmtSec(c.timeSec)}${c.hasFace ? ' 👤' : ''}</span>`;
      btn.addEventListener('click', () => {
        state.heroRelFile = c.file;
        state.focalX = c.focalX ?? 0.5;
        state.focalY = c.focalY ?? 0.44;
        if (!state.activeVersionId) scheduleRedraw();
        renderCandidateStrip();
        syncPromptPreview();
      });
      strip.append(btn);
    });
  };

  // Render Archetypes & Colors
  const renderArchetypes = () => {
    const grid = activeDialog.querySelector('#ts-arch-grid');
    grid.replaceChildren();
    ARCHETYPES.forEach((a) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ts-pill${state.archetype === a.id ? ' is-active' : ''}`;
      b.textContent = `${a.icon} ${a.label}`;
      b.addEventListener('click', () => {
        state.archetype = a.id;
        renderArchetypes();
        syncPromptPreview();
        scheduleRedraw();
      });
      grid.append(b);
    });
  };

  const renderColors = () => {
    const row = activeDialog.querySelector('#ts-color-row');
    row.replaceChildren();
    Object.entries(COLOR_PRESETS).forEach(([id, c]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `ts-color-dot${state.colorPreset === id ? ' is-active' : ''}`;
      b.style.background = c.accent;
      b.title = c.label;
      b.addEventListener('click', () => {
        state.colorPreset = id;
        renderColors();
        syncPromptPreview();
        scheduleRedraw();
      });
      row.append(b);
    });
  };

  // Render Version History Strip (Non-Destructive)
  const renderVersionStrip = () => {
    const strip = activeDialog.querySelector('#ts-ver-strip');
    const cntEl = activeDialog.querySelector('#ts-ver-count');
    const cmpBtn = activeDialog.querySelector('#ts-toggle-compare');
    const cmpSel = activeDialog.querySelector('#ts-compare-ver-sel');
    const editBadge = activeDialog.querySelector('#ts-edit-target-badge');
    const activeVer = getActiveVersion();

    cntEl.textContent = `${thumbVersions.length} version`;
    editBadge.textContent = activeVer ? activeVer.id : 'Frame gốc';
    cmpBtn.disabled = thumbVersions.length < 2;
    if (thumbVersions.length < 2 && showCompare) {
      showCompare = false;
      cmpBtn.setAttribute('aria-pressed', 'false');
    }

    cmpSel.replaceChildren();
    thumbVersions
      .filter((v) => v.id !== state.activeVersionId)
      .forEach((v) => {
        const o = document.createElement('option');
        o.value = v.id;
        o.textContent = `${v.id} (${v.provider})`;
        if (v.id === state.compareBaseId) o.selected = true;
        cmpSel.append(o);
      });

    strip.replaceChildren();
    if (!thumbVersions.length) {
      strip.innerHTML = '<div class="ts-ver-empty hint">Chưa có Thumbnail AI nào. Hãy kiểm tra Config/Nội dung bên trái và bấm <strong>🚀 Tạo Thumbnail AI</strong>!</div>';
      return;
    }

    thumbVersions.forEach((v) => {
      const card = document.createElement('div');
      const isActive = v.id === state.activeVersionId;
      card.className = `ts-ver-card${isActive ? ' is-active' : ''}${v.isStarred ? ' is-starred' : ''}`;
      card.title = v.editInstruction ? `Sửa: ${v.editInstruction}` : v.promptUsed?.slice(0, 220) || v.label;
      card.innerHTML = `
        <div class="ts-ver-thumb-wrap">
          <img src="${escHtml(v.url)}" alt="${escHtml(v.id)}" loading="lazy" />
          <span class="ts-ver-pill">${escHtml(v.id)}${v.parentId ? ` ← ${escHtml(v.parentId)}` : ''}</span>
          <button type="button" class="ts-ver-star" title="Đánh dấu đạt ⭐">${v.isStarred ? '⭐' : '☆'}</button>
          <button type="button" class="ts-ver-del" title="Xóa version này">✕</button>
        </div>
        <div class="ts-ver-meta">
          <strong>${escHtml(v.editInstruction ? v.editInstruction.slice(0, 26) : v.kind === 'antigravity' ? 'Antigravity AI' : 'AI Tạo mới')}</strong>
          <span>${escHtml(v.provider)} · ${v.width}×${v.height}</span>
        </div>
      `;
      card.querySelector('.ts-ver-thumb-wrap img').addEventListener('click', () => {
        state.activeVersionId = v.id;
        renderVersionStrip();
        scheduleRedraw();
      });
      card.querySelector('.ts-ver-star').addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/version-star`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ versionId: v.id }),
        }).then((r) => r.json());
        if (res.ok) {
          thumbVersions = res.versions || [];
          renderVersionStrip();
        }
      });
      card.querySelector('.ts-ver-del').addEventListener('click', async (ev) => {
        ev.stopPropagation();
        const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/version-delete`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ versionId: v.id }),
        }).then((r) => r.json());
        if (res.ok) {
          thumbVersions = res.versions || [];
          if (state.activeVersionId === v.id) state.activeVersionId = thumbVersions[0]?.id || null;
          renderVersionStrip();
          scheduleRedraw();
        }
      });
      strip.append(card);
    });
  };

  // Populate Quick Edit Chips
  const chipsWrap = activeDialog.querySelector('#ts-quick-chips');
  QUICK_EDIT_CHIPS.forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-xs ts-chip-btn';
    b.textContent = c.label;
    b.addEventListener('click', () => {
      const box = activeDialog.querySelector('#ts-edit-prompt');
      box.value = box.value.trim() ? `${box.value.trim()} ${c.text}` : c.text;
      box.focus();
    });
    chipsWrap.append(b);
  });

  // Populate Font & Grade selectors
  const fontSel = activeDialog.querySelector('#ts-font-sel');
  [...fonts]
    .sort((a, b) => (a.group === 'viral_bold' ? -1 : 1) - (b.group === 'viral_bold' ? -1 : 1))
    .forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f.family;
      opt.textContent = f.label || f.family;
      if (f.family === state.fontFamily) opt.selected = true;
      fontSel.append(opt);
    });
  const gradeSel = activeDialog.querySelector('#ts-grade-sel');
  Object.entries(GRADE_FILTERS).forEach(([id, g]) => {
    const opt = document.createElement('option');
    opt.value = id;
    opt.textContent = g.label;
    if (id === state.grade) opt.selected = true;
    gradeSel.append(opt);
  });

  const renderSavedList = () => {
    const wrap = activeDialog.querySelector('#ts-saved-list');
    const cnt = activeDialog.querySelector('#ts-saved-count');
    cnt.textContent = `${savedThumbnails.length} ảnh`;
    wrap.replaceChildren();
    if (!savedThumbnails.length) {
      wrap.innerHTML = '<span class="hint">Chưa xuất file nào.</span>';
      return;
    }
    savedThumbnails.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'ts-saved-item';
      card.innerHTML = `
        <a href="${escHtml(item.url)}" download="${escHtml(item.filename)}"><img src="${escHtml(item.url)}" alt="${escHtml(item.filename)}"></a>
        <div class="ts-saved-meta"><strong>${escHtml(item.platformId)}</strong><span>${item.width}×${item.height} · ${fmtBytes(item.sizeBytes)}</span></div>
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
    grid.classList.toggle('is-portrait', preset.orientation === 'portrait');
    const cards = [
      FEED_COMPETITORS[0],
      {
        isMine: true,
        title: state.videoTitle || episodeId,
        ch: 'Kênh của bạn',
        views: 'Kiểm tra CTR',
        dur: fmtSec(mineRes?.durationSec || 60),
        img: thumbDataUrl,
      },
      ...FEED_COMPETITORS.slice(1),
    ];
    cards.forEach((c) => {
      const el = document.createElement('div');
      el.className = `ts-feed-card${c.isMine ? ' is-mine' : ''}`;
      el.innerHTML = c.isMine
        ? `<div class="ts-feed-thumb"><img src="${c.img}" alt="Thumbnail"><span class="ts-feed-dur">${escHtml(c.dur)}</span></div><div class="ts-feed-title">${escHtml(c.title)}</div><div class="ts-feed-meta">${escHtml(c.ch)} · ${escHtml(c.views)}</div>`
        : `<div class="ts-feed-thumb" style="background:${c.bg}"><span class="ts-feed-mock-tag">${escHtml(c.tag)}</span><span class="ts-feed-dur">${escHtml(c.dur)}</span></div><div class="ts-feed-title">${escHtml(c.title)}</div><div class="ts-feed-meta">${escHtml(c.ch)} · ${escHtml(c.views)}</div>`;
      grid.append(el);
    });
  };

  let redrawTimer = null;
  let lastCleanPreviewUrl = '';

  const getActiveImageUrl = () => {
    const ver = getActiveVersion();
    if (ver) return ver.url;
    if (state.heroRelFile) return mediaUrl(state.heroRelFile);
    if (clipGrid?.url) return clipGrid.url;
    return '';
  };

  const doRedraw = async () => {
    const preset = getEffectivePreset(platforms, state);
    const activeVer = getActiveVersion();
    const verBadge = activeDialog.querySelector('#ts-active-ver-badge');
    const verMeta = activeDialog.querySelector('#ts-active-ver-meta');
    if (activeVer) {
      verBadge.textContent = `${activeVer.isStarred ? '⭐ ' : ''}${activeVer.label}`;
      verMeta.textContent = `${activeVer.provider} · ${activeVer.width}×${activeVer.height}`;
    } else {
      verBadge.textContent = 'Chưa có Thumbnail AI — đang xem khung gốc';
      verMeta.textContent = clipGrid ? 'Đã nạp lưới toàn video 4×4' : '';
    }

    const pureAiMode = Boolean(activeVer) && !isManualOverlayActive();
    const [bgImg, cutoutImg] = await Promise.all([
      loadImage(getActiveImageUrl()),
      state.cutoutFile ? loadImage(mediaUrl(state.cutoutFile)) : Promise.resolve(null),
    ]);

    await renderThumbnailCanvas(mainCanvas, state, preset, { showSafeZones, bgImg, cutoutImg, pureAiMode });

    const previewOff = document.createElement('canvas');
    await renderThumbnailCanvas(previewOff, state, preset, { showSafeZones: false, bgImg, cutoutImg, pureAiMode });
    lastCleanPreviewUrl = previewOff.toDataURL('image/jpeg', 0.82);
    squintImg.src = lastCleanPreviewUrl;
    if (showFeedSim) renderFeedSimulator(lastCleanPreviewUrl, preset);

    // Update Before/After Compare overlay if active
    const cmpOverlay = activeDialog.querySelector('#ts-compare-overlay');
    const cmpSlider = activeDialog.querySelector('#ts-compare-slider');
    const cmpControls = activeDialog.querySelector('#ts-compare-controls');
    const cmpBeforeImg = activeDialog.querySelector('#ts-compare-before-img');
    if (showCompare && thumbVersions.length >= 2) {
      const otherVer = thumbVersions.find((v) => v.id === state.compareBaseId) || thumbVersions.find((v) => v.id !== state.activeVersionId);
      if (otherVer) {
        cmpBeforeImg.src = otherVer.url;
        cmpOverlay.hidden = false;
        cmpSlider.hidden = false;
        cmpControls.hidden = false;
        cmpOverlay.style.clipPath = `inset(0 ${100 - Number(cmpSlider.value)}% 0 0)`;
      }
    } else {
      cmpOverlay.hidden = true;
      cmpSlider.hidden = true;
      cmpControls.hidden = true;
    }

    const lint = runLiveCtrLint(state, preset, state.videoTitle, getActiveCandidate(), isManualOverlayActive());
    const ctrBar = activeDialog.querySelector('#ts-ctr-bar');
    const gradeClass = lint.grade === 'S' || lint.grade === 'A' ? 'ok' : lint.grade === 'B' ? 'warn' : 'err';
    const issuesHtml = lint.issues.length
      ? lint.issues.map((it) => `<span class="ts-lint-chip is-${it.severity}">${escHtml(it.msg)}</span>`).join('')
      : '<span class="ts-lint-chip is-ok">✅ Đạt chuẩn 3-giây Mobile, Safe Zone &amp; Curiosity Gap!</span>';
    ctrBar.innerHTML = `
      <div class="ts-ctr-score is-${gradeClass}"><strong>${lint.score}/100</strong><span>Hạng ${lint.grade}</span></div>
      <div class="ts-lint-chips">${issuesHtml}</div>
    `;
  };

  const scheduleRedraw = () => {
    clearTimeout(redrawTimer);
    redrawTimer = setTimeout(doRedraw, 24);
  };

  // Drag-to-move text/badge when Manual Overlay is active
  let dragTarget = null;
  mainCanvas.addEventListener('pointerdown', (ev) => {
    if (!isManualOverlayActive()) return;
    const r = mainCanvas.getBoundingClientRect();
    const nx = (ev.clientX - r.left) / Math.max(1, r.width);
    const ny = (ev.clientY - r.top) / Math.max(1, r.height);
    if (state.badge && Math.hypot(nx - state.badgeX, ny - state.badgeY) < 0.12) dragTarget = 'badge';
    else if (state.caption) dragTarget = 'caption';
    if (dragTarget) mainCanvas.setPointerCapture(ev.pointerId);
  });
  mainCanvas.addEventListener('pointermove', (ev) => {
    if (!dragTarget) return;
    const r = mainCanvas.getBoundingClientRect();
    const nx = Math.max(0.1, Math.min(0.9, (ev.clientX - r.left) / Math.max(1, r.width)));
    const ny = Math.max(0.1, Math.min(0.9, (ev.clientY - r.top) / Math.max(1, r.height)));
    if (dragTarget === 'badge') { state.badgeX = nx; state.badgeY = ny; }
    else { state.captionX = nx; state.captionY = ny; }
    scheduleRedraw();
  });
  mainCanvas.addEventListener('pointerup', () => { dragTarget = null; });

  // Wire Header Toggles & Compare
  activeDialog.querySelector('#ts-toggle-safe').addEventListener('click', (e) => {
    showSafeZones = !showSafeZones;
    e.currentTarget.setAttribute('aria-pressed', String(showSafeZones));
    e.currentTarget.textContent = showSafeZones ? '🛡️ Safe Zone: BẬT' : '🛡️ Safe Zone: TẮT';
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-toggle-compare').addEventListener('click', (e) => {
    showCompare = !showCompare;
    e.currentTarget.setAttribute('aria-pressed', String(showCompare));
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-compare-slider').addEventListener('input', (e) => {
    activeDialog.querySelector('#ts-compare-overlay').style.clipPath = `inset(0 ${100 - Number(e.target.value)}% 0 0)`;
  });
  activeDialog.querySelector('#ts-compare-ver-sel').addEventListener('change', (e) => {
    state.compareBaseId = e.target.value;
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

  // Wire Left Column Config + Content
  langSel.addEventListener('change', (e) => {
    state.language = e.target.value;
    localStorage.setItem(THUMB_LANG_KEY, state.language);
    syncPromptPreview();
  });
  activeDialog.querySelector('#ts-ai-prov').addEventListener('change', (e) => {
    state.aiProvider = e.target.value;
    localStorage.setItem(THUMB_PROV_KEY, state.aiProvider);
  });
  activeDialog.querySelector('#ts-custom-w').addEventListener('input', (e) => {
    state.customWidth = Number(e.target.value) || 1280;
    renderPlatformGrid();
    syncPromptPreview();
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-custom-h').addEventListener('input', (e) => {
    state.customHeight = Number(e.target.value) || 720;
    renderPlatformGrid();
    syncPromptPreview();
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-use-grid')?.addEventListener('change', (e) => {
    state.includeClipGrid = e.target.checked;
    syncPromptPreview();
  });
  activeDialog.querySelector('#ts-use-hero').addEventListener('change', (e) => {
    state.includeHeroFrame = e.target.checked;
    syncPromptPreview();
  });
  activeDialog.querySelector('#ts-title-in').addEventListener('input', (e) => {
    state.videoTitle = e.target.value;
    syncPromptPreview();
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-copy-title').addEventListener('click', async () => {
    await navigator.clipboard.writeText(state.videoTitle || '');
    notify('📋 Đã copy Tiêu đề video!');
  });
  activeDialog.querySelector('#ts-summary-in').addEventListener('input', (e) => {
    state.contentSummary = e.target.value;
    syncPromptPreview();
  });
  activeDialog.querySelector('#ts-caption-in').addEventListener('input', (e) => {
    state.caption = e.target.value;
    syncPromptPreview();
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-textmode-sel').addEventListener('change', (e) => {
    state.textMode = e.target.value;
    if (state.textMode === 'leave_space') {
      state.manualOverlayEnabled = true;
      activeDialog.querySelector('#ts-manual-enable').checked = true;
      activeDialog.querySelector('#ts-manual-details').open = true;
    }
    syncPromptPreview();
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-notes-in').addEventListener('input', (e) => {
    state.customNotes = e.target.value;
    syncPromptPreview();
  });
  activeDialog.querySelector('#ts-full-prompt').addEventListener('input', () => {
    promptManuallyEdited = true;
  });
  activeDialog.querySelector('#ts-reset-prompt').addEventListener('click', () => {
    promptManuallyEdited = false;
    syncPromptPreview(true);
  });

  // Grab Frame & Upload Custom Image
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
      state.heroRelFile = res.candidate.file;
      state.includeHeroFrame = true;
      activeDialog.querySelector('#ts-use-hero').checked = true;
      renderCandidateStrip();
      syncPromptPreview();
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
        state.extraRefRelFile = res.candidate.file;
        renderCandidateStrip();
        syncPromptPreview();
        notify('📁 Đã thêm ảnh mẫu vào gói tham chiếu gửi AI!');
      } catch (err) {
        notify(err.message, 'error');
      }
    };
    reader.readAsDataURL(file);
  });

  // Wire AI Suggest Content (Title + Description/Hashtags + Hook + Concept)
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
      const tagsHtml = b.hashtags?.length ? `<span class="ts-bet-tags">${escHtml(b.hashtags.join(' '))}</span>` : '';
      btn.innerHTML = `
        <div class="ts-bet-top"><strong>${escHtml(b.angleLabel)}</strong><span class="badge">${escHtml(b.archetype)}</span></div>
        ${b.suggestedTitle ? `<div class="ts-bet-title">📺 ${escHtml(b.suggestedTitle)}</div>` : ''}
        <div class="ts-bet-cap">🖼️ ${escHtml(b.caption)}${b.badge ? ` · 🏷️ ${escHtml(b.badge)}` : ''}</div>
        ${b.visualConcept ? `<div class="ts-bet-concept">${escHtml(b.visualConcept)}</div>` : ''}
        ${tagsHtml}
      `;
      btn.addEventListener('click', () => {
        if (b.suggestedTitle) {
          state.videoTitle = b.suggestedTitle;
          activeDialog.querySelector('#ts-title-in').value = b.suggestedTitle;
        }
        if (b.visualConcept) state.visualConcept = b.visualConcept;
        state.caption = b.caption || '';
        state.badge = b.badge || '';
        state.archetype = b.archetype || 'shock';
        state.colorPreset = b.color || 'yellow';
        const picked = candidates.find((c) => c.index === b.frameIndex);
        if (picked) state.heroRelFile = picked.file;
        activeDialog.querySelector('#ts-caption-in').value = state.caption;
        activeDialog.querySelector('#ts-badge-in').value = state.badge;
        renderArchetypes();
        renderColors();
        renderCandidateStrip();
        promptManuallyEdited = false;
        syncPromptPreview(true);
        scheduleRedraw();
        notify(`✅ Đã áp dụng gói Content ${b.id}!`);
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
          targetLang: state.language,
          videoTitle: state.videoTitle,
          contentSummary: state.contentSummary,
          provider,
          customHint,
          forceRefresh: bets.length > 0,
        }),
      }).then((r) => r.json());
      if (!res.ok) throw new Error(res.error || 'Gợi ý thất bại');
      bets = res.bets || [];
      totalTokensSession += Number(res.tokensUsed) || 0;
      updateTokenPill(res.cached ? `⚡ ${totalTokensSession} tok (Cache 0 tok)` : undefined);
      renderBets(
        res.cached
          ? `⚡ Cache (${res.model} · 0 tok)`
          : `✅ ${res.model} · ${res.tokensUsed || 0} tokens${res.warning ? ` · ⚠️ ${res.warning}` : ''}`,
      );
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = '✨ Gợi ý Content A/B/C';
    }
  });

  // Unified AI Version Execution Handler (Generate OR Conversational Edit)
  const handleAiResult = (res, statusEl, isEdit) => {
    if (!res.ok) {
      if (res.needsPaidBilling) {
        statusEl.innerHTML = `<div class="ts-nb2-warn">⚠️ ${escHtml(res.error)}</div>`;
      } else {
        statusEl.innerHTML = `<span class="ts-nb2-err">❌ ${escHtml(res.error || 'Tạo ảnh thất bại')}</span>`;
      }
      return;
    }
    if (res.provider === 'antigravity') {
      lastAntigravityPrompt = res.promptUsed || '';
      const agBox = activeDialog.querySelector('#ts-ag-box');
      const agNote = activeDialog.querySelector('#ts-ag-note');
      agBox.hidden = false;
      agNote.textContent = res.antigravityDispatched
        ? `⚡ Đã gửi task sang Antigravity (ID: ${res.antigravityConversationId || 'live'}). Sau khi Antigravity báo xong, bấm "↻ Quét ảnh mới" để nạp vào Lịch sử Version.`
        : `⚠️ ${res.antigravityReason}`;
      statusEl.innerHTML = res.antigravityDispatched
        ? '<span class="ts-nb2-ok">✅ Đã đẩy sang Antigravity Agent!</span>'
        : '<span class="ts-nb2-warn">📋 Đã tạo Prompt + Đường dẫn ảnh sẵn sàng để dán vào Antigravity Chat!</span>';
      return;
    }
    if (res.version) {
      thumbVersions = res.versions || [res.version, ...thumbVersions];
      if (state.activeVersionId && state.activeVersionId !== res.version.id) {
        state.compareBaseId = state.activeVersionId;
      }
      state.activeVersionId = res.version.id;
      totalTokensSession += Number(res.tokensUsed) || 0;
      updateTokenPill();
      renderVersionStrip();
      scheduleRedraw();
      statusEl.innerHTML = `<span class="ts-nb2-ok">✅ Đã ${isEdit ? 'sửa' : 'tạo'} xong <strong>${escHtml(res.version.id)}</strong> (${escHtml(res.model)})!</span>`;
      notify(`🎨 Đã lưu ${res.version.id} vào Lịch sử Version!`);
    }
  };

  activeDialog.querySelector('#ts-gen-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const st = activeDialog.querySelector('#ts-gen-status');
    btn.disabled = true;
    const prov = state.aiProvider;
    st.innerHTML = `<span class="hint">⏳ Đang gửi toàn bộ config + ảnh clip sang ${prov === 'gemini_web' ? 'Gemini Web ($0 · 20–40s)' : prov === 'antigravity' ? 'Antigravity' : 'Nano Banana 2 API'}…</span>`;
    try {
      const promptOverride = promptManuallyEdited ? activeDialog.querySelector('#ts-full-prompt').value.trim() : '';
      const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoFile: videoFile || 'final.mp4',
          platformId: state.platformId,
          customWidth: state.customWidth,
          customHeight: state.customHeight,
          language: state.language,
          provider: prov,
          videoTitle: state.videoTitle,
          contentSummary: state.contentSummary,
          visualConcept: state.visualConcept,
          caption: state.caption,
          badge: state.badge,
          textMode: state.textMode,
          archetype: state.archetype,
          colorPreset: state.colorPreset,
          customNotes: state.customNotes,
          includeClipGrid: state.includeClipGrid,
          includeHeroFrame: state.includeHeroFrame,
          heroRelFile: state.heroRelFile,
          extraRefRelFile: state.extraRefRelFile,
          promptOverride,
        }),
      }).then((r) => r.json());
      handleAiResult(res, st, false);
    } catch (err) {
      st.innerHTML = `<span class="ts-nb2-err">❌ ${escHtml(err.message)}</span>`;
    } finally {
      btn.disabled = false;
    }
  });

  // Conversational AI Edit Handler
  activeDialog.querySelector('#ts-edit-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const st = activeDialog.querySelector('#ts-edit-status');
    const editInstruction = activeDialog.querySelector('#ts-edit-prompt').value.trim();
    if (!editInstruction) {
      notify('Hãy nhập hoặc chọn chip nội dung bạn muốn AI sửa.', 'error');
      return;
    }
    const activeVer = getActiveVersion();
    const fallbackRel = !activeVer ? (state.heroRelFile || (clipGrid?.exists ? clipGrid.file : '')) : '';
    if (!activeVer && !fallbackRel) {
      notify('Chưa có ảnh nào để sửa — hãy Tạo Thumbnail AI trước.', 'error');
      return;
    }
    btn.disabled = true;
    st.innerHTML = `<span class="hint">⏳ AI đang sửa từ <strong>${escHtml(activeVer ? activeVer.id : 'khung gốc')}</strong>…</span>`;
    try {
      const keepRefs = activeDialog.querySelector('#ts-edit-keep-refs')?.checked !== false;
      const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/edit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baseVersionId: activeVer?.id || '',
          fallbackRelFile: fallbackRel,
          editInstruction,
          platformId: state.platformId,
          customWidth: state.customWidth,
          customHeight: state.customHeight,
          language: state.language,
          provider: state.aiProvider,
          videoTitle: state.videoTitle,
          contentSummary: state.contentSummary,
          caption: state.caption,
          includeClipRefs: keepRefs,
          includeClipGrid: state.includeClipGrid,
          includeHeroFrame: state.includeHeroFrame,
          heroRelFile: state.heroRelFile,
        }),
      }).then((r) => r.json());
      handleAiResult(res, st, true);
    } catch (err) {
      st.innerHTML = `<span class="ts-nb2-err">❌ ${escHtml(err.message)}</span>`;
    } finally {
      btn.disabled = false;
    }
  });

  // Antigravity helper buttons
  activeDialog.querySelector('#ts-ag-copy').addEventListener('click', async () => {
    await navigator.clipboard.writeText(lastAntigravityPrompt || activeDialog.querySelector('#ts-full-prompt').value);
    notify('📋 Đã copy Prompt + đường dẫn ảnh! Dán vào Antigravity Chat để chạy.');
  });
  activeDialog.querySelector('#ts-ag-open').addEventListener('click', async () => {
    await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/open-folder`, { method: 'POST' });
  });
  activeDialog.querySelector('#ts-ag-scan').addEventListener('click', async () => {
    const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/scan-antigravity`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        platformId: state.platformId,
        language: state.language,
        videoTitle: state.videoTitle,
        caption: state.caption,
        promptUsed: lastAntigravityPrompt,
      }),
    }).then((r) => r.json());
    if (res.ok) {
      thumbVersions = res.versions || [];
      if (res.added > 0 && thumbVersions[0]) state.activeVersionId = thumbVersions[0].id;
      renderVersionStrip();
      scheduleRedraw();
      notify(res.added > 0 ? `✅ Đã nạp ${res.added} ảnh mới từ Antigravity!` : 'Chưa thấy ảnh mới trong thư mục versions/.');
    }
  });

  // Manual Canvas Overlay controls (Collapsed by default)
  activeDialog.querySelector('#ts-manual-enable').addEventListener('change', (e) => {
    state.manualOverlayEnabled = e.target.checked;
    scheduleRedraw();
  });
  activeDialog.querySelector('#ts-badge-in').addEventListener('input', (e) => {
    state.badge = e.target.value;
    syncPromptPreview();
    scheduleRedraw();
  });
  fontSel.addEventListener('change', async (e) => {
    state.fontFamily = e.target.value;
    const fObj = fonts.find((f) => f.family === state.fontFamily);
    if (fObj) await ensureFontLoaded(fObj);
    scheduleRedraw();
  });
  gradeSel.addEventListener('change', (e) => { state.grade = e.target.value; scheduleRedraw(); });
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
  activeDialog.querySelector('#ts-arrow-check').addEventListener('change', (e) => { state.showArrow = e.target.checked; scheduleRedraw(); });

  activeDialog.querySelector('#ts-cutout-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    const ver = getActiveVersion();
    const rel = ver ? ver.file : state.heroRelFile;
    if (!rel) return;
    btn.disabled = true;
    try {
      const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/thumbnail/cutout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sourceRelFile: rel, focalX: state.focalX, focalY: state.focalY }),
      }).then((r) => r.json());
      if (!res.ok) throw new Error(res.error);
      state.cutoutFile = res.file;
      state.useCutoutDepth = true;
      state.subjectRimGlow = true;
      state.manualOverlayEnabled = true;
      activeDialog.querySelector('#ts-manual-enable').checked = true;
      scheduleRedraw();
      notify(`✂️ Đã tách nền chủ thể (${res.engine})!`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      btn.disabled = false;
    }
  });

  // Export Single & 4-Platform Batch
  const saveForPlatform = async (platId, triggerDownload) => {
    const snapState = { ...state, platformId: platId };
    const preset = getEffectivePreset(platforms, snapState);
    const activeVer = getActiveVersion();
    const pureAiMode = Boolean(activeVer) && !isManualOverlayActive();
    const [bgImg, cutoutImg] = await Promise.all([
      loadImage(getActiveImageUrl()),
      snapState.cutoutFile ? loadImage(mediaUrl(snapState.cutoutFile)) : Promise.resolve(null),
    ]);
    const { dataUrl } = await exportCleanDataUrl(snapState, preset, bgImg, cutoutImg, pureAiMode);
    const lint = runLiveCtrLint(snapState, preset, state.videoTitle, getActiveCandidate(), isManualOverlayActive());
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
      notify(`💾 Đã xuất ${item.filename}`);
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
      for (const pid of ['youtube_16x9', 'tiktok_9x16', 'shorts_9x16', 'bilibili_16x10']) {
        stEl.textContent = `⏳ Đang xuất ${pid}…`;
        await saveForPlatform(pid, false);
      }
      renderSavedList();
      onSaved?.(savedThumbnails);
      stEl.textContent = `✅ Đã xuất trọn bộ 4 nền tảng vào workspace/output/${episodeId}/thumbnails/!`;
      notify('📦 Đã xuất xong trọn bộ 4 nền tảng!');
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
  renderVersionStrip();
  renderSavedList();
  syncPromptPreview(true);
  await doRedraw();
}
