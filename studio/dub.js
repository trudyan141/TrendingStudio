import { getUiLang } from '/i18n.js';
import { drawLyricFrame } from '/lyric_canvas_renderer.js';
import { pollServerProgress, withButtonLoading } from '/progress.js';
import { wrapVoiceSelectWithPlay } from '/voice_preview.js';

const T = {
  vi: {
    title: '🌐 Dịch Sub & Lồng tiếng Pro v3 (Ngữ cảnh · Font Cổ trang · 9 Hiệu ứng Nhạc)',
    warn: '⚠️ Dịch / lồng tiếng lại clip của người khác mà không sửa nội dung & hình ảnh KHÔNG nên bật kiếm tiền YouTube YPP / TikTok (rủi ro Reused Content). Video sẽ được gắn nhãn 🔴 "Không bật YPP" ở Tab 3.',
    src: 'Ngôn ngữ nguồn',
    dst: 'Dịch sang',
    asrModel: 'Độ chuẩn bóc tách (Whisper)',
    auto: 'Tự nhận diện',
    sep: 'Tách nhạc nền gốc trước khi nhận diện (Demucs MLX)',
    ocr: 'Đọc phụ đề gốc trên video (Apple Vision OCR · 0 token)',
    extract: '1. Bóc tách chuẩn cao + OCR + Nhịp nhạc (0 token)',
    reextract: 'Bóc tách lại',
    needExtract: 'Chưa bóc tách. Bấm nút để tách giọng sạch, nhận diện lời thoại (large-v3-turbo), đọc phụ đề gốc trên khung hình (OCR), phân tích nhịp nhạc (BPM/beats) và chia vai.',
    contentMode: 'Thể loại nội dung (Chống dịch lủng củng)',
    songStyle: 'Phong cách dịch lời bài hát',
    songModeCheck: '🎵 Sub bài hát / MV (Bật dịch thơ ca + Hiệu ứng chữ theo nhạc)',
    speakers: 'Nhân vật & giọng lồng tiếng',
    segs: 'Lời thoại / Ca từ (so sánh Nghĩa sát gốc & sửa trực tiếp)',
    translate: '2. Nhờ Antigravity dịch v3 (Blueprint + Tín-Đạt-Nhã + Tự chuốt)',
    qaBtn: '🔍 Kiểm định & tự sửa QA',
    reload: 'Tải lại bản dịch',
    save: 'Lưu',
    audio: 'Âm thanh',
    aKeep: 'Giữ nguyên âm gốc — chỉ đè phụ đề mới',
    aBgm: 'Giữ nhạc nền gốc + lồng tiếng mới (Demucs MLX)',
    aCc0: 'Bỏ âm gốc, dùng nhạc nền CC0 + lồng tiếng mới',
    sub: 'Xử lý phụ đề cũ trên video',
    sPill: 'Đè phụ đề mới trực tiếp (theo kiểu chữ bên dưới)',
    sBlur: 'Làm mờ dải phụ đề cũ (blur_band)',
    sLogo: 'Xoá nội suy vùng chữ tĩnh (delogo)',
    sNone: 'Không chèn phụ đề',
    bil: 'Phụ đề song ngữ (thêm dòng gốc nhỏ)',
    band: 'Vị trí dải sub cũ để mờ/xoá (% chiều cao)',
    renderEngine: 'Chế độ Render phụ đề',
    reAss: '⚡ Nhanh — ASS / libass (3–8 giây · xuất kèm file .ass)',
    reCanvas: '✨ Cao cấp — HTML5 Canvas Pro (Gradient · Kính mờ · Cánh hoa rơi)',
    render: '3. Render video & phụ đề (0 token)',
    renderNew: '➕ Render bản mới',
    budget: 'quá dài so với khung giờ',
    result: 'Xong! Xem video ở Tab 3 (Quản lý & Render) với nhãn “Không bật YPP”.',
    copied: 'Studio chạy ngoài Antigravity — đã sao chép lệnh dịch v3, hãy dán vào chat Antigravity.',
    sent: 'Đã giao Antigravity dịch v3 — xong bấm “Tải lại bản dịch”.',
    filterAll: 'Tất cả',
    filterRisk: '⚠️ Cần kiểm tra',
    literalLabel: 'Nghĩa sát gốc:',
  },
  en: {
    title: '🌐 Pro Subtitle & Dub Localizer v3 (Context · Vietnamese Fonts · 9 Lyric FX)',
    warn: '⚠️ Re-dubbing someone else’s clip without transforming content & visuals is NOT recommended for YouTube YPP / TikTok monetization (Reused Content risk). Labeled 🔴 “No YPP” in Tab 3.',
    src: 'Source language',
    dst: 'Translate to',
    asrModel: 'ASR Accuracy (Whisper)',
    auto: 'Auto-detect',
    sep: 'Separate vocals/BGM first (Demucs MLX)',
    ocr: 'Read burned-in subtitles (Apple Vision OCR · 0 tokens)',
    extract: '1. High-accuracy Extract + OCR + Beats (0 tokens)',
    reextract: 'Re-extract',
    needExtract: 'Not extracted yet. Click to isolate clean vocals, transcribe with Whisper large-v3-turbo, cross-verify burned-in subtitles via OCR, detect beats, and split speakers.',
    contentMode: 'Content Genre (Context-Aware Translation)',
    songStyle: 'Song Translation Style',
    songModeCheck: '🎵 Music / MV Lyrics Mode (Poetic translation + Beat-synced FX)',
    speakers: 'Speakers & dub voices',
    segs: 'Dialogue / Lyrics (compare literal meaning & edit inline)',
    translate: '2. Ask Antigravity to translate v3 (Blueprint + Reflection)',
    qaBtn: '🔍 Run QA Audit & Auto-Fix',
    reload: 'Reload translation',
    save: 'Save',
    audio: 'Audio',
    aKeep: 'Keep original audio — only overlay new subtitles',
    aBgm: 'Keep original BGM + new dub (Demucs MLX)',
    aCc0: 'Drop original audio, use CC0 BGM + new dub',
    sub: 'Cover old burned-in subtitles',
    sPill: 'Overlay new subtitles directly (using style below)',
    sBlur: 'Blur the old subtitle band (blur_band)',
    sLogo: 'Interpolate-erase static text (delogo)',
    sNone: 'No subtitles',
    bil: 'Bilingual subtitles (small original line)',
    band: 'Old-sub blur/delogo band (% height)',
    renderEngine: 'Subtitle Render Engine',
    reAss: '⚡ Fast — ASS / libass (3–8s · includes .ass)',
    reCanvas: '✨ Pro — HTML5 Canvas (Gradients · Glass · Petals)',
    render: '3. Render video & subtitles (0 tokens)',
    renderNew: '➕ Render new version',
    budget: 'too long for its time slot',
    result: 'Done! Watch it in Tab 3 (Manage & Render) labeled “No YPP”.',
    copied: 'Studio runs outside Antigravity — v3 translate prompt copied, paste it into the Antigravity chat.',
    sent: 'Sent v3 prompt to Antigravity — click “Reload translation” when finished.',
    filterAll: 'All',
    filterRisk: '⚠️ Needs review',
    literalLabel: 'Literal meaning:',
  },
};

const LANGS = [
  ['auto', 'auto'],
  ['zh', '中文 (Chinese)'],
  ['en', 'English'],
  ['ja', '日本語 (Japanese)'],
  ['ko', '한국어 (Korean)'],
  ['vi', 'Tiếng Việt'],
];

const ASR_MODELS = {
  vi: [
    ['large-v3-turbo', 'Chuẩn cao — large-v3-turbo (Khuyên dùng)'],
    ['medium', 'Khá — medium'],
    ['small', 'Nhanh — small (dễ sai tiếng Trung)'],
  ],
  en: [
    ['large-v3-turbo', 'High accuracy — large-v3-turbo (Recommended)'],
    ['medium', 'Balanced — medium'],
    ['small', 'Fast — small (lower CJK accuracy)'],
  ],
};

const CONTENT_MODES = {
  vi: [
    ['dialogue', '💬 Hội thoại / Hài / Meme / Anime'],
    ['cinema', '🎬 Phim / Kể chuyện / Cảm xúc'],
    ['knowledge', '📚 Kiến thức / Review / Công nghệ'],
    ['song', '🎵 Bài hát / MV / Thơ ca'],
  ],
  en: [
    ['dialogue', '💬 Dialogue / Comedy / Anime Skits'],
    ['cinema', '🎬 Cinema / Storytelling / Drama'],
    ['knowledge', '📚 Knowledge / Review / Tech'],
    ['song', '🎵 Song / MV / Poetry'],
  ],
};

const SONG_STYLES = {
  vi: [
    ['poetic_faithful', '🌸 Mượt giàu chất thơ (giữ sát ý gốc)'],
    ['singable_rhyme', '🎶 Phóng tác có vần điệu (có thể hát theo)'],
  ],
  en: [
    ['poetic_faithful', '🌸 Poetic & Faithful (lyrical imagery)'],
    ['singable_rhyme', '🎶 Singable Rhyming Adaptation'],
  ],
};

const BOX_STYLES = {
  vi: [
    ['none_glow', '✨ Không hộp + Phát sáng mềm (Đẹp nhất cho MV)'],
    ['outline_shadow', '🎬 Không hộp + Viền sắc & Đổ bóng'],
    ['glass_pill', '🪟 Kính mờ Glassmorphism (Bo tròn tinh tế)'],
    ['soft_pill', '🫧 Hộp tối dịu (Bán trong suốt)'],
    ['opaque_pill', '⬛ Hộp đặc đậm (Che sub gốc cứng đầu)'],
  ],
  en: [
    ['none_glow', '✨ No Box + Soft Glow (Best for MV)'],
    ['outline_shadow', '🎬 No Box + Crisp Outline & Shadow'],
    ['glass_pill', '🪟 Glassmorphism Pill'],
    ['soft_pill', '🫧 Soft Translucent Pill'],
    ['opaque_pill', '⬛ Solid Dark Box (Cover old subs)'],
  ],
};

const COLOR_SWATCHES = [
  { name: 'Hoa Đào', text: '#FFF9F5', accent: '#FFA8CC', outline: '#5C1E38' },
  { name: 'Vàng Kim', text: '#FFFDF7', accent: '#F5C96B', outline: '#2A1D0E' },
  { name: 'Trắng Sạch', text: '#FFFFFF', accent: '#7DD3FC', outline: '#101218' },
  { name: 'Bích Ngọc', text: '#F0FDF4', accent: '#6EE7B7', outline: '#0D2922' },
  { name: 'Tím Mơ', text: '#FAF5FF', accent: '#D8B4FE', outline: '#2E1065' },
  { name: 'Shorts Đậm', text: '#FFF24D', accent: '#FF5E7E', outline: '#0A0A0E' },
];

let cachedCatalog = null;
let injectedFontsStyle = false;
let jassubModPromise = null;

async function loadSubtitleCatalog() {
  if (cachedCatalog) return cachedCatalog;
  try {
    const r = await fetch('/api/subtitles/catalog');
    const j = await r.json();
    if (j.ok) {
      cachedCatalog = j;
      injectFontFaces(j.fonts || []);
      return j;
    }
  } catch { /* ignore */ }
  return {
    fonts: [],
    stylePresets: [],
    lyricEffects: [],
    defaultStyle: {
      fontFamily: 'Be Vietnam Pro',
      fontSizeScale: 1,
      textColor: '#FFFFFF',
      accentColor: '#FFD57E',
      outlineColor: '#121218',
      boxStyle: 'outline_shadow',
      positionY: 0.84,
      outlineWidth: 3.0,
      shadowDepth: 2.2,
      bold: true,
      italic: false,
      bilingualScale: 0.68,
      lyricEffect: 'none',
      verticalSide: 'right',
    },
    defaultSongStyle: {
      fontFamily: 'Charm',
      fontSizeScale: 1.08,
      textColor: '#FFF9F2',
      accentColor: '#FFB7D5',
      outlineColor: '#4A1830',
      boxStyle: 'none_glow',
      positionY: 0.85,
      outlineWidth: 2.2,
      shadowDepth: 3.8,
      bold: false,
      italic: false,
      bilingualScale: 0.66,
      lyricEffect: 'poetic_glow',
      verticalSide: 'right',
    },
  };
}

function injectFontFaces(fonts) {
  if (injectedFontsStyle || !fonts.length) return;
  injectedFontsStyle = true;
  const css = fonts
    .map((f) => `@font-face { font-family: "${f.family.replace(/"/g, '')}"; src: url("${f.url}"); font-display: swap; }`)
    .join('\n');
  const styleEl = document.createElement('style');
  styleEl.id = 'studio-sub-fonts-css';
  styleEl.textContent = css;
  document.head.append(styleEl);
}

async function getJassubClass() {
  if (!jassubModPromise) {
    jassubModPromise = import('/vendor/jassub/jassub.mjs').then((m) => m.default || m).catch(() => null);
  }
  return jassubModPromise;
}

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null) e.setAttribute(k, v);
  }
  e.append(...kids.filter(Boolean));
  return e;
}

function select(options, value, onChange) {
  const s = el('select');
  for (const [v, label] of options) s.append(el('option', { value: v, text: label }));
  s.value = value;
  if (onChange) s.addEventListener('change', () => onChange(s.value));
  return s;
}

async function api(url, body) {
  const r = await fetch(url, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : undefined);
  return r.json();
}

export function mountDubPanel(host, item, ctx = {}) {
  const {
    toast = () => {},
    onSwitchTab,
    onPinnedSession,
    mode = 'inspect',
    hideHeader = false,
    getSelectedVersion,
    onSaved,
    onRendered,
    onCreatedVersion,
  } = ctx;
  const manageMode = mode === 'manage';
  const en = getUiLang() === 'en';
  const t = T[en ? 'en' : 'vi'];
  const state = {
    data: null,
    catalog: null,
    srcLang: 'auto',
    dstLang: 'vi',
    asrModel: 'large-v3-turbo',
    separate: true,
    ocr: true,
    onlyRisky: false,
    segsOpen: null,
    extractOpen: null,
    lrcResults: null,
    jassub: null,
    jassubFontLoaded: null,
    rafId: 0,
    previewDebounce: 0,
    previewVideo: null,
    previewCanvas: null,
    previewBadge: null,
    lastPreviewAss: '',
  };

  function cleanupPreview() {
    if (state.rafId) {
      cancelAnimationFrame(state.rafId);
      state.rafId = 0;
    }
    if (state.previewDebounce) {
      clearTimeout(state.previewDebounce);
      state.previewDebounce = 0;
    }
    if (state.jassub) {
      try { state.jassub.destroy(); } catch { /* ignore */ }
      state.jassub = null;
      state.jassubFontLoaded = null;
    }
  }

  host.replaceChildren(
    ...(hideHeader ? [] : [el('strong', { text: t.title }), el('p', { class: 'dub-warn', text: t.warn })]),
  );
  const body = el('div', { class: 'dub-body' });
  host.append(body);

  const voiceOptions = (lang) => {
    const list = state.data?.voices?.[lang.startsWith('en') ? 'en' : 'vi'] ?? [];
    return list.map((v) => [`${v.engine}|${v.id}`, v.label]);
  };

  function getActiveStyle(p) {
    const cat = state.catalog;
    const base = p.contentMode === 'song'
      ? (cat?.defaultSongStyle ?? { fontFamily: 'Charm', fontSizeScale: 1.08, textColor: '#FFF9F2', accentColor: '#FFB7D5', outlineColor: '#4A1830', boxStyle: 'none_glow', positionY: 0.85, outlineWidth: 2.2, shadowDepth: 3.8, bold: false, italic: false, bilingualScale: 0.66, lyricEffect: 'poetic_glow', verticalSide: 'right' })
      : (cat?.defaultStyle ?? { fontFamily: 'Be Vietnam Pro', fontSizeScale: 1.0, textColor: '#FFFFFF', accentColor: '#FFD57E', outlineColor: '#121218', boxStyle: 'outline_shadow', positionY: 0.84, outlineWidth: 3.0, shadowDepth: 2.2, bold: true, italic: false, bilingualScale: 0.68, lyricEffect: 'none', verticalSide: 'right' });
    return { ...base, ...(p.subStyle ?? {}) };
  }

  function collectProject() {
    const p = structuredClone(state.data.project);
    p.targetLang = state.dstLang;
    const q = (sel) => body.querySelector(sel);
    if (q('[data-f="audio"]')) p.audioMode = q('[data-f="audio"]').value;
    if (q('[data-f="sub"]')) p.subMode = q('[data-f="sub"]').value;
    if (q('[data-f="bil"]')) p.bilingual = q('[data-f="bil"]').checked;
    if (q('[data-f="contentMode"]')) p.contentMode = q('[data-f="contentMode"]').value;
    if (q('[data-f="songStyle"]')) p.songStyle = q('[data-f="songStyle"]').value;
    if (q('[data-f="refLyrics"]')) p.referenceLyrics = q('[data-f="refLyrics"]').value;
    if (q('[data-f="renderEngine"]')) p.renderEngine = q('[data-f="renderEngine"]').value;
    if (q('[data-f="bandY"]') && q('[data-f="bandH"]')) {
      p.band = {
        yPct: Number(q('[data-f="bandY"]').value) / 100,
        hPct: Number(q('[data-f="bandH"]').value) / 100,
      };
    }

    const st = getActiveStyle(p);
    if (q('[data-st="fontFamily"]')) st.fontFamily = q('[data-st="fontFamily"]').value;
    if (q('[data-st="fontSizeScale"]')) st.fontSizeScale = Number(q('[data-st="fontSizeScale"]').value) / 100;
    if (q('[data-st="positionY"]')) st.positionY = Number(q('[data-st="positionY"]').value) / 100;
    if (q('[data-st="textColor"]')) st.textColor = q('[data-st="textColor"]').value;
    if (q('[data-st="accentColor"]')) st.accentColor = q('[data-st="accentColor"]').value;
    if (q('[data-st="outlineColor"]')) st.outlineColor = q('[data-st="outlineColor"]').value;
    if (q('[data-st="boxStyle"]')) st.boxStyle = q('[data-st="boxStyle"]').value;
    if (q('[data-st="outlineWidth"]')) st.outlineWidth = Number(q('[data-st="outlineWidth"]').value);
    if (q('[data-st="shadowDepth"]')) st.shadowDepth = Number(q('[data-st="shadowDepth"]').value);
    if (q('[data-st="bold"]')) st.bold = q('[data-st="bold"]').checked;
    if (q('[data-st="italic"]')) st.italic = q('[data-st="italic"]').checked;
    if (q('[data-st="lyricEffect"]')) st.lyricEffect = q('[data-st="lyricEffect"]').value;
    if (q('[data-st="verticalSide"]')) st.verticalSide = q('[data-st="verticalSide"]').value;
    p.subStyle = st;

    body.querySelectorAll('[data-voice]').forEach((s) => {
      const [engine, ...rest] = s.value.split('|');
      p.cast[s.dataset.voice] = { engine, voiceId: rest.join('|') };
    });
    body.querySelectorAll('[data-seg]').forEach((row) => {
      const seg = p.segments.find((x) => x.id === Number(row.dataset.seg));
      if (!seg) return;
      seg.translated = row.querySelector('textarea').value;
      seg.speaker = row.querySelector('select').value;
    });
    return p;
  }

  async function syncLivePreview(immediate = false) {
    if (!state.previewVideo || !state.data?.project) return;
    const run = async () => {
      const proj = collectProject();
      const video = state.previewVideo;
      const canvas = state.previewCanvas;
      const badge = state.previewBadge;
      if (!video || !canvas || !document.contains(video)) return;

      const isCanvasMode = proj.renderEngine === 'html_canvas';

      if (proj.subMode === 'none') {
        if (state.jassub) { try { state.jassub.destroy(); } catch {} state.jassub = null; state.jassubFontLoaded = null; }
        if (state.rafId) { cancelAnimationFrame(state.rafId); state.rafId = 0; }
        canvas.getContext('2d')?.clearRect(0, 0, canvas.width, canvas.height);
        if (badge) badge.textContent = en ? 'Subtitles hidden' : 'Đang ẩn phụ đề';
        return;
      }

      if (!isCanvasMode) {
        // MODE 1: Live JASSUB WASM running REAL generated .ass file!
        if (state.rafId) { cancelAnimationFrame(state.rafId); state.rafId = 0; }
        canvas.style.display = 'none';
        const tr = state.data.transcript;
        const w = video.videoWidth || tr?.videoWidth || 1080;
        const h = video.videoHeight || tr?.videoHeight || 1920;
        const resp = await api('/api/dub/preview-ass', { itemId: item.id, project: proj, width: w, height: h });
        if (!resp.ok || !resp.ass) return;
        state.lastPreviewAss = resp.ass;

        const JASSUB = await getJassubClass();
        if (JASSUB) {
          const fontsList = state.catalog?.fonts ?? [];
          const avail = {};
          const preloadUrls = [];
          const targetFam = (proj.subStyle?.fontFamily || 'Be Vietnam Pro').toLowerCase();
          for (const f of fontsList) {
            avail[f.family.toLowerCase()] = f.url;
            avail[f.family] = f.url;
            if (f.family.toLowerCase() === targetFam || f.family === 'Be Vietnam Pro') {
              preloadUrls.push(f.url);
            }
          }
          try {
            if (state.jassub && state.jassubFontLoaded === targetFam) {
              await state.jassub.ready;
              await state.jassub.renderer.setTrack(resp.ass);
            } else {
              if (state.jassub) { try { await state.jassub.destroy(); } catch {} state.jassub = null; }
              state.jassub = new JASSUB({
                video,
                subContent: resp.ass,
                workerUrl: '/vendor/jassub/worker.mjs',
                wasmUrl: '/vendor/jassub/jassub-worker.wasm',
                modernWasmUrl: '/vendor/jassub/jassub-worker-modern.wasm',
                wasmWorkerUrl: '/vendor/jassub/jassub-worker.js',
                modernWasmWorkerUrl: '/vendor/jassub/jassub-worker-modern.js',
                availableFonts: avail,
                fonts: preloadUrls,
                defaultFont: 'be vietnam pro',
                prescaleFactor: 0.9,
              });
              state.jassubFontLoaded = targetFam;
              await state.jassub.ready;
            }
            if (badge) badge.textContent = en ? '🔴 LIVE .ASS (JASSUB WASM)' : '🔴 LIVE .ASS THẬT (JASSUB WASM)';
            return;
          } catch {
            // Graceful fallback to shared Canvas renderer if JASSUB fails in restricted WebView
            if (state.jassub) { try { state.jassub.destroy(); } catch {} state.jassub = null; state.jassubFontLoaded = null; }
          }
        }
      }

      // MODE 2 (or fallback): Shared HTML5 Canvas Pro WYSIWYG Preview
      if (state.jassub) { try { state.jassub.destroy(); } catch {} state.jassub = null; state.jassubFontLoaded = null; }
      canvas.style.display = 'block';
      if (badge) {
        badge.textContent = isCanvasMode
          ? (en ? '✨ LIVE HTML5 CANVAS PRO' : '✨ LIVE HTML5 CANVAS PRO (WYSIWYG)')
          : (en ? 'LIVE PREVIEW (Canvas fallback)' : 'LIVE PREVIEW (Canvas)');
      }

      const payload = {
        style: proj.subStyle,
        bilingual: Boolean(proj.bilingual),
        music: state.data.musicAnalysis || state.data.transcript?.musicAnalysis || null,
        timings: [...proj.segments]
          .sort((a, b) => a.start - b.start)
          .map((seg) => ({ start: seg.start, end: seg.end, seg })),
      };
      const ctx = canvas.getContext('2d');
      const tr = state.data.transcript;
      const paint = () => {
        if (!document.contains(video)) { state.rafId = 0; return; }
        const vw = video.videoWidth || tr?.videoWidth || 1080;
        const vh = video.videoHeight || tr?.videoHeight || 1920;
        if (canvas.width !== vw || canvas.height !== vh) {
          canvas.width = vw;
          canvas.height = vh;
        }
        drawLyricFrame(ctx, vw, vh, video.currentTime || 0, payload);
        state.rafId = requestAnimationFrame(paint);
      };
      if (state.rafId) cancelAnimationFrame(state.rafId);
      state.rafId = requestAnimationFrame(paint);
    };

    if (state.previewDebounce) clearTimeout(state.previewDebounce);
    if (immediate) void run();
    else state.previewDebounce = setTimeout(() => void run(), 220);
  }

  async function save(silent = false) {
    const out = await api('/api/dub/project', { itemId: item.id, project: collectProject() });
    if (!out.ok) {
      toast(out.error || 'Không lưu được', 'error');
      return null;
    }
    state.data.project = out.project;
    state.data.staticAudit = out.staticAudit;
    state.data.errors = out.errors;
    state.data.translatePrompt = out.translatePrompt;
    if (!silent) {
      toast(en ? 'Saved.' : 'Đã lưu.');
      if (manageMode) await onSaved?.(out.project);
    }
    return out;
  }

  async function runCreateFreshVersion(btn, forkMode = 'fresh_extract') {
    const opId = `dubnv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const stop = pollServerProgress(opId, (p) => {
      btn.textContent = `${p.message} (${p.pct}%)`;
    });
    try {
      const out = await api('/api/dub/new-version', {
        itemId: item.id,
        mode: forkMode,
        opId,
        sourceLang: state.srcLang,
        targetLang: state.dstLang,
        asrModel: state.asrModel,
        separate: state.separate,
        ocr: state.ocr,
      });
      if (!out.ok) {
        toast(out.error || 'Tạo bản mới thất bại', 'error');
        return;
      }
      toast(
        en
          ? `Created fresh version ${out.newDubId} (original untouched)! Now translate & render.`
          : `Đã tạo tập mới ${out.newDubId} (bản cũ giữ nguyên)! Hãy dịch & render cho tập mới.`,
      );
      if (manageMode && onCreatedVersion) {
        await onCreatedVersion(out.newDubId);
      } else {
        window.dispatchEvent(new CustomEvent('studio:episodes-changed'));
        await refresh(false);
      }
    } finally {
      stop();
    }
  }

  async function runExtract(btn) {
    const opId = `dubx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const stop = pollServerProgress(opId, (p) => {
      btn.textContent = `${p.message} (${p.pct}%)`;
    });
    try {
      const out = await api('/api/dub/extract', {
        itemId: item.id,
        url: item.url,
        opId,
        sourceLang: state.srcLang,
        targetLang: state.dstLang,
        asrModel: state.asrModel,
        separate: state.separate,
        ocr: state.ocr,
      });
      if (!out.ok) {
        toast(out.error || 'Bóc tách thất bại', 'error');
        return;
      }
      state.data = { ...out, hasFinal: false, errors: ['Còn câu chưa dịch.'] };
      state.dstLang = out.project.targetLang;
      await refresh(false);
    } finally {
      stop();
    }
  }

  function isRiskySegment(seg, audit, qaFlagSet, rate) {
    if (qaFlagSet.has(seg.id)) return true;
    if (seg.confidence === 'low' || seg.confidence === 'medium') return true;
    if (audit?.suspectTruncationIds?.includes(seg.id)) return true;
    if (audit?.asrOcrMismatchIds?.includes(seg.id)) return true;
    const words = (seg.translated || '').trim().split(/\s+/).filter(Boolean).length;
    const slot = Math.max(0.25, seg.end - seg.start);
    if (words > Math.max(3, Math.round(slot * rate * 1.3))) return true;
    return false;
  }

  function applyLocalProjectUpdate(mutator, reRender = true) {
    const cur = collectProject();
    mutator(cur);
    state.data.project = cur;
    if (reRender) render();
    else void syncLivePreview(false);
  }

  function render() {
    cleanupPreview();
    body.replaceChildren();
    const d = state.data;
    const cat = state.catalog;

    // 1. Extract / Re-extract / Create Fresh Version bar (smart collapsible in manageMode)
    const langRow = el('div', { class: 'dub-row' },
      el('label', {}, t.src, select(LANGS.map(([v, l]) => [v, v === 'auto' ? t.auto : l]), state.srcLang, (v) => (state.srcLang = v))),
      el('label', {}, t.dst, select([['vi', 'Tiếng Việt'], ['en', 'English']], state.dstLang, async (v) => {
        state.dstLang = v;
        if (d?.project) { d.project.targetLang = v; await save(true); await refresh(true); }
      })),
      el('label', {}, t.asrModel, select(ASR_MODELS[en ? 'en' : 'vi'], state.asrModel, (v) => (state.asrModel = v))),
    );
    const extractChecks = el('div', { class: 'dub-checks' },
      el('label', { class: 'check-row' }, el('input', { type: 'checkbox', ...(state.separate ? { checked: '' } : {}), onchange: (e) => (state.separate = e.target.checked) }), t.sep),
      el('label', { class: 'check-row' }, el('input', { type: 'checkbox', ...(state.ocr ? { checked: '' } : {}), onchange: (e) => (state.ocr = e.target.checked) }), t.ocr),
    );
    const exBtn = el('button', {
      type: 'button',
      class: `btn btn-sm${d?.project ? '' : ' primary'}`,
      text: d?.project
        ? (manageMode ? (en ? '🔄 Overwrite-extract this episode' : '🔄 Bóc tách đè bản này') : t.reextract)
        : t.extract,
    });
    exBtn.addEventListener('click', () => withButtonLoading(exBtn, '', () => runExtract(exBtn)));

    const exBtns = [];
    if (d?.project) {
      const freshVerBtn = el('button', {
        type: 'button',
        class: 'btn btn-sm primary',
        text: en ? '🆕 New Version & Fresh v3 Extract (keep old intact)' : '🆕 Tạo bản mới & Phân tích lại v3 (giữ nguyên bản cũ)',
        title: en ? 'Creates a brand-new _v2 episode with fresh Whisper turbo + OCR + Beats without modifying the original.' : 'Tạo tập mới (_v2, _v3…) với dữ liệu bóc tách v3 mới hoàn toàn, không đụng tới bản cũ.',
      });
      freshVerBtn.addEventListener('click', () => withButtonLoading(freshVerBtn, '', () => runCreateFreshVersion(freshVerBtn, 'fresh_extract')));
      const cloneVerBtn = el('button', {
        type: 'button',
        class: 'btn btn-sm',
        text: en ? '📋 Clone to New Version (keep transcript)' : '📋 Nhân bản sang tập mới (giữ thoại hiện tại)',
        title: en ? 'Copies current transcript & translation into a new _v2 episode so you can test new styles/voices/re-translate without touching the old one.' : 'Tạo bản sao độc lập (_v2…) giữ nguyên lời thoại/dịch để thử style, font, giọng mới hoặc dịch lại mà không ảnh hưởng bản cũ.',
      });
      cloneVerBtn.addEventListener('click', () => withButtonLoading(cloneVerBtn, '', () => runCreateFreshVersion(cloneVerBtn, 'clone')));
      exBtns.push(freshVerBtn, cloneVerBtn);
    }
    exBtns.push(exBtn);

    const auditPre = d?.staticAudit;
    const isLegacyPre = Boolean(
      d?.project &&
      (auditPre?.weakAsrWarning ||
        (!auditPre?.ocrUsed && ['zh', 'ja', 'ko'].includes(String(d.project.sourceLang || '').toLowerCase()))),
    );
    if (manageMode && d?.project) {
      const defaultExtOpen = state.extractOpen !== null ? state.extractOpen : isLegacyPre;
      const extDet = el(
        'details',
        { class: `dub-collapsible${isLegacyPre ? ' is-legacy-upgrade' : ''}`, ...(defaultExtOpen ? { open: '' } : {}) },
        el('summary', {
          text: isLegacyPre
            ? (en
                ? `⚠️ Legacy Extract (${auditPre?.asrModel || 'legacy'}) — Create New v3 Version or Re-extract`
                : `⚠️ Bản bóc tách cũ (${auditPre?.asrModel || 'legacy'}${!auditPre?.ocrUsed ? ' · chưa OCR' : ''}) — Tạo bản mới v3 hoặc bóc tách lại`)
            : (en ? '🔄 Source Video, New Version & Re-extract (0 tokens)' : '🔄 Nguồn video, Tạo bản mới & Bóc tách lại (0 token)'),
        }),
        isLegacyPre
          ? el('p', {
              class: 'hint',
              text: en
                ? 'Tip: Click "New Version & Fresh v3 Extract" to create a clean _v2 episode with Whisper large-v3-turbo + Apple Vision OCR + Beats while keeping this old version 100% untouched.'
                : '💡 Gợi ý: Bấm "🆕 Tạo bản mới & Phân tích lại v3" để tạo hẳn tập _v2 mới với Whisper large-v3-turbo + OCR + Beats mà giữ nguyên toàn bộ bản cũ.',
            })
          : null,
        langRow,
        extractChecks,
        el('div', { class: 'insp-btn-row' }, ...exBtns),
      );
      extDet.addEventListener('toggle', () => { state.extractOpen = extDet.open; });
      body.append(extDet);
    } else {
      body.append(langRow, extractChecks, el('div', { class: 'insp-btn-row' }, ...exBtns));
    }

    if (!d?.project) {
      body.append(el('p', { class: 'hint', text: t.needExtract }));
      return;
    }

    const p = d.project;
    const tr = d.transcript;
    const audit = d.staticAudit;
    const isSong = p.contentMode === 'song';
    const st = getActiveStyle(p);
    const music = d.musicAnalysis || tr?.musicAnalysis || null;

    const ocrStat = tr?.ocr?.available
      ? ` · OCR ✓ (${tr.ocr.matched ?? 0}${tr.ocr.rescuedCount ? ` +${tr.ocr.rescuedCount} cứu` : ''})`
      : '';
    const beatStat = music?.beats?.length ? ` · 🎵 ${music.bpm} BPM (${music.beats.length} beats)` : '';
    const modelLabel = p.asrModel || tr?.asrModel || 'small';
    body.append(
      el('p', {
        class: 'hint',
        text: `${en ? 'Detected' : 'Nhận diện'}: ${p.sourceLang.toUpperCase()} · Whisper ${modelLabel} · ${tr?.segments?.length ?? p.segments.length} ${en ? 'lines' : 'câu'} · ${tr?.speakers?.length ?? 1} ${en ? 'speaker(s)' : 'nhân vật'}${tr?.separation?.available ? ' · BGM ✓' : ''}${ocrStat}${beatStat}`,
      }),
    );

    // 2. Content Mode + Song Mode + LRCLIB Official Lyrics Card
    const modeCard = el('div', { class: 'dub-mode-card' });
    const modeSelect = select(CONTENT_MODES[en ? 'en' : 'vi'], p.contentMode || 'dialogue', (val) => {
      applyLocalProjectUpdate((proj) => {
        proj.contentMode = val;
        if (val === 'song') {
          proj.audioMode = 'keep_original';
          if (!proj.subStyle || !proj.subStyle.lyricEffect || proj.subStyle.lyricEffect === 'none') {
            proj.subStyle = { ...(cat?.defaultSongStyle ?? st), positionY: proj.subStyle?.positionY ?? 0.85 };
          }
        }
      }, true);
    });
    modeSelect.dataset.f = 'contentMode';

    const songQuickToggle = el('label', { class: 'check-row dub-song-toggle' },
      el('input', {
        type: 'checkbox',
        ...(isSong ? { checked: '' } : {}),
        onchange: (e) => {
          const checked = e.target.checked;
          applyLocalProjectUpdate((proj) => {
            proj.contentMode = checked ? 'song' : 'dialogue';
            if (checked) {
              proj.audioMode = 'keep_original';
              proj.subStyle = { ...(cat?.defaultSongStyle ?? st), positionY: proj.subStyle?.positionY ?? 0.85 };
            } else if (proj.subStyle) {
              proj.subStyle.lyricEffect = 'none';
            }
          }, true);
        },
      }),
      t.songModeCheck,
    );

    const modeGrid = el('div', { class: 'dub-row' },
      el('label', {}, t.contentMode, modeSelect),
    );
    if (isSong) {
      const ss = select(SONG_STYLES[en ? 'en' : 'vi'], p.songStyle || 'poetic_faithful', (val) => {
        applyLocalProjectUpdate((proj) => { proj.songStyle = val; }, false);
      });
      ss.dataset.f = 'songStyle';
      modeGrid.append(el('label', {}, t.songStyle, ss));
    }
    modeCard.append(songQuickToggle, modeGrid);

    // Song Official Lyrics (LRCLIB 0-token + Paste box)
    if (isSong) {
      const lrcBox = el('details', { class: 'dub-lrc-box', ...(p.referenceLyrics || state.lrcResults ? { open: '' } : {}) },
        el('summary', {
          text: en
            ? '🎼 Official Lyrics Grounding (LRCLIB 0-token search / Paste lyrics to fix Whisper singing typos)'
            : '🎼 Lời bài hát chuẩn (Tìm LRCLIB · 0 token hoặc Dán lời gốc để sửa sạch lỗi Whisper nghe nhầm)',
        }),
      );
      const qInput = el('input', {
        type: 'text',
        class: 'dub-lrc-input',
        placeholder: en ? 'Song title & artist (e.g. 桃花诺 邓紫棋)…' : 'Nhập tên bài hát / ca sĩ (vd: 桃花诺, Tên bài)…',
        value: (p.sourceTitle || p.title || '').replace(/[#【】\[\]()（）].*/g, '').trim().slice(0, 60),
      });
      const searchBtn = el('button', { type: 'button', class: 'btn btn-xs primary', text: en ? '🔍 Search LRCLIB' : '🔍 Tìm trên LRCLIB (0 token)' });
      const resHost = el('div', { class: 'dub-lrc-results' });

      const renderLrcList = () => {
        resHost.replaceChildren();
        if (!state.lrcResults) return;
        if (!state.lrcResults.length) {
          resHost.append(el('p', { class: 'hint', text: en ? 'No matching lyrics found on LRCLIB — try shorter title or paste lyrics below.' : 'Không tìm thấy trên LRCLIB — thử gõ ngắn tên bài hát hơn hoặc dán lời trực tiếp vào ô dưới.' }));
          return;
        }
        for (const trk of state.lrcResults) {
          const useRefBtn = el('button', { type: 'button', class: 'btn btn-xs', text: en ? '📋 Use as Ground Truth' : '📋 Dùng làm lời chuẩn' });
          useRefBtn.addEventListener('click', () => withButtonLoading(useRefBtn, '…', async () => {
            const out = await api('/api/dub/lyrics/apply', {
              itemId: item.id,
              plainLyrics: trk.plainLyrics || trk.syncedLyrics,
              syncedLyrics: trk.syncedLyrics,
              replaceTimings: false,
            });
            if (out.ok) {
              toast(en ? 'Official lyrics attached as translation ground truth!' : 'Đã nạp lời bài hát chuẩn làm ground truth để AI dịch chính xác!');
              await refresh(true);
            } else toast(out.error || 'Lỗi', 'error');
          }));

          const syncBtn = trk.syncedLyrics
            ? el('button', { type: 'button', class: 'btn btn-xs primary', text: en ? '⏱️ Apply .LRC Timings' : '⏱️ Áp dụng mốc giờ .LRC' })
            : null;
          syncBtn?.addEventListener('click', () => withButtonLoading(syncBtn, '…', async () => {
            const out = await api('/api/dub/lyrics/apply', {
              itemId: item.id,
              plainLyrics: trk.plainLyrics || trk.syncedLyrics,
              syncedLyrics: trk.syncedLyrics,
              replaceTimings: true,
            });
            if (out.ok) {
              toast(en ? `Applied ${out.replacedCount} synced .LRC lines!` : `Đã nạp ${out.replacedCount} câu khớp mốc thời gian .LRC chuẩn!`);
              await refresh(true);
            } else toast(out.error || 'Lỗi', 'error');
          }));

          resHost.append(
            el('div', { class: 'dub-lrc-item' },
              el('div', {},
                el('strong', { text: `${trk.trackName} — ${trk.artistName}` }),
                el('small', { class: 'hint', text: ` · ${Math.round(trk.duration)}s${trk.syncedLyrics ? ' · .LRC Synced ✓' : ' · Plain'}` }),
              ),
              el('div', { class: 'dub-lrc-btns' }, useRefBtn, syncBtn),
            ),
          );
        }
      };

      searchBtn.addEventListener('click', () => withButtonLoading(searchBtn, '…', async () => {
        const out = await api('/api/dub/lyrics/search', { query: qInput.value });
        if (!out.ok) { toast(out.error || 'LRCLIB lỗi', 'error'); return; }
        state.lrcResults = out.tracks || [];
        renderLrcList();
      }));

      const refTa = el('textarea', {
        rows: '3',
        placeholder: en ? 'Or paste official original lyrics here (used by AI to fix Whisper mishearings)…' : 'Hoặc dán thẳng lời bài hát gốc vào đây (AI sẽ dựa vào lời chuẩn này để sửa lỗi nghe nhầm và dịch mượt)…',
      });
      refTa.dataset.f = 'refLyrics';
      refTa.value = p.referenceLyrics || '';

      renderLrcList();
      lrcBox.append(el('div', { class: 'dub-lrc-search' }, qInput, searchBtn), resHost, refTa);
      modeCard.append(lrcBox);
    }
    body.append(modeCard);

    // 3. Static Diagnostics, Blueprint (StoryArc + PronounMatrix) & AI QA Card
    if (audit?.summaryWarnings?.length || p.qaReport || p.storyArc || p.pronounMatrix || p.translationSummary || p.glossary?.length) {
      const qaBox = el('div', { class: 'dub-qa-card' });

      if (p.qaReport) {
        const sc = p.qaReport.score;
        const cls = sc >= 85 ? 'good' : sc >= 70 ? 'mid' : 'bad';
        qaBox.append(
          el('div', { class: 'dub-qa-head' },
            el('span', { class: `dub-score ${cls}`, text: `QA ${sc}/100` }),
            el('strong', { text: en ? 'Translation Quality Audit' : 'Báo cáo kiểm định bản dịch' }),
          ),
          el('p', { class: 'dub-qa-summary', text: p.qaReport.summary }),
        );
      }

      if (p.storyArc || p.translationSummary) {
        qaBox.append(
          el('p', { class: 'dub-story-summary' },
            el('strong', { text: en ? 'Whole-Story / Song Arc: ' : 'Mạch cốt truyện / Cảm xúc toàn bài: ' }),
            document.createTextNode(p.storyArc || p.translationSummary),
          ),
        );
      }

      if (p.pronounMatrix) {
        qaBox.append(
          el('p', { class: 'dub-story-summary' },
            el('strong', { text: en ? 'Pronoun Matrix: ' : 'Quy tắc xưng hô 2 chiều: ' }),
            document.createTextNode(p.pronounMatrix),
          ),
        );
      }

      if (p.glossary?.length) {
        const det = el('details', { class: 'dub-glossary' },
          el('summary', { text: `${en ? 'Glossary & Character Names' : 'Bảng thuật ngữ & tên nhân vật'} (${p.glossary.length})` }),
        );
        const grid = el('div', { class: 'dub-glossary-list' });
        for (const g of p.glossary) {
          grid.append(
            el('div', { class: 'dub-gloss-item' },
              el('strong', { text: g.term }),
              el('span', { class: 'dub-gloss-arrow', text: ' → ' }),
              el('span', { class: 'dub-gloss-tr', text: g.translation }),
              g.meaning ? el('small', { class: 'dub-gloss-mean', text: ` (${g.meaning})` }) : null,
            ),
          );
        }
        det.append(grid);
        qaBox.append(det);
      }

      if (audit?.summaryWarnings?.length) {
        const ul = el('ul', { class: 'dub-audit-warns' });
        for (const w of audit.summaryWarnings) ul.append(el('li', { text: `⚠ ${w}` }));
        qaBox.append(ul);
      }

      body.append(qaBox);
    }

    // 4. Cast & Dub Voices (compact details when keep_original so MV workflow stays clean)
    const castWrap = el('details', { class: 'dub-cast-details', ...(p.audioMode !== 'keep_original' ? { open: '' } : {}) },
      el('summary', { text: `${t.speakers} (${(tr?.speakers ?? Object.keys(p.cast)).length})` }),
    );
    const castBox = el('div', { class: 'dub-cast' });
    for (const sp of tr?.speakers ?? Object.keys(p.cast).map((id) => ({ id }))) {
      const g = sp.gender ? (sp.gender === 'male' ? '♂' : '♀') : '';
      const s = select(voiceOptions(p.targetLang), `${p.cast[sp.id]?.engine}|${p.cast[sp.id]?.voiceId}`);
      s.dataset.voice = sp.id;
      const voiceRow = wrapVoiceSelectWithPlay(s, () => {
        const [engine, ...rest] = s.value.split('|');
        return { language: p.targetLang, ttsEngine: engine, voice: rest.join('|') };
      });
      castBox.append(el('label', {}, `${sp.id} ${g}${sp.segmentCount ? ` (${sp.segmentCount})` : ''}`, voiceRow));
    }
    castWrap.append(castBox);
    body.append(castWrap);

    // 5. Segments list + risk filter (collapsible with smart content-based default!)
    const isSubOnly = p.audioMode === 'keep_original';
    const rate = isSubOnly ? (p.targetLang.startsWith('en') ? 4.4 : 5.6) : (p.targetLang.startsWith('en') ? 2.8 : 3.6);
    const qaFlagSet = new Set(p.qaReport?.flaggedIds ?? []);
    const qaIssueMap = new Map((p.qaReport?.issues ?? []).map((x) => [x.id, x]));
    const riskyCount = p.segments.filter((seg) => isRiskySegment(seg, audit, qaFlagSet, rate)).length;
    const untranslatedCount = audit?.untranslatedCount ?? p.segments.filter((s) => !(s.translated || '').trim()).length;
    const defaultSegsOpen =
      state.segsOpen !== null
        ? state.segsOpen
        : !d.hasFinal || untranslatedCount > 0 || p.segments.length <= 15 || state.onlyRisky;

    const segHead = el('div', { class: 'dub-segs-head' },
      el('strong', { class: 'dub-h', text: t.segs }),
      el('div', { class: 'dub-filter-pills' },
        el('button', {
          type: 'button',
          class: `btn btn-xs${!state.onlyRisky ? ' primary' : ''}`,
          text: `${t.filterAll} (${p.segments.length})`,
          onclick: () => { state.onlyRisky = false; state.segsOpen = true; render(); },
        }),
        el('button', {
          type: 'button',
          class: `btn btn-xs${state.onlyRisky ? ' primary' : ''}`,
          text: `${t.filterRisk} (${riskyCount})`,
          onclick: () => { state.onlyRisky = true; state.segsOpen = true; render(); },
        }),
      ),
    );

    const list = el('div', { class: 'dub-segs' });
    const spOpts = Object.keys(p.cast).map((id) => [id, id.replace('SPEAKER_', 'S')]);
    for (const seg of p.segments) {
      const risky = isRiskySegment(seg, audit, qaFlagSet, rate);
      if (state.onlyRisky && !risky) continue;

      const row = el('div', { class: `dub-seg${seg.confidence === 'low' ? ' dub-seg-low' : ''}`, 'data-seg': String(seg.id) });
      const ta = el('textarea', { rows: '2', maxlength: '600' });
      ta.value = seg.translated;
      const warn = el('small', { class: 'dub-budget' });
      const check = () => {
        const words = ta.value.trim().split(/\s+/).filter(Boolean).length;
        const slot = seg.end - seg.start;
        const over = words > Math.max(3, Math.round(slot * rate * 1.3));
        warn.textContent = over ? `⚠ ${words} ${en ? 'words' : 'từ'} / ${slot.toFixed(1)}s — ${t.budget}` : '';
      };
      ta.addEventListener('input', () => { check(); void syncLivePreview(false); });
      check();

      const badges = el('span', { class: 'dub-badges' });
      if (seg.source === 'ocr_verified') badges.append(el('span', { class: 'dub-badge ocr', text: 'OCR ✓' }));
      else if (seg.source === 'ocr_rescued') badges.append(el('span', { class: 'dub-badge rescued', text: 'OCR cứu' }));
      else if (seg.source === 'lrc_synced') badges.append(el('span', { class: 'dub-badge ocr', text: '.LRC ✓' }));
      if (seg.repairedSource) badges.append(el('span', { class: 'dub-badge repaired', text: 'ASR đã sửa' }));
      if (seg.confidence === 'low') badges.append(el('span', { class: 'dub-badge low', text: 'Tin cậy thấp' }));
      else if (seg.confidence === 'medium') badges.append(el('span', { class: 'dub-badge mid', text: 'Cần xem' }));

      const srcLine = seg.repairedSource
        ? `${seg.repairedSource}  (ASR: ${seg.text})`
        : seg.ocrText && seg.ocrText !== seg.text
          ? `${seg.text}  [OCR: ${seg.ocrText}]`
          : seg.text;

      const qaIss = qaIssueMap.get(seg.id);
      const noteText = seg.qaNote || (qaIss ? `[${qaIss.severity.toUpperCase()}] ${qaIss.reason}` : '');

      // Click time to jump live preview right to this line!
      const timeJump = el('button', {
        type: 'button',
        class: 'dub-time-jump',
        text: `#${seg.id} · ${seg.start.toFixed(1)}–${seg.end.toFixed(1)}s`,
        title: en ? 'Jump preview to this line' : 'Nhảy video xem trước tới đúng câu này',
        onclick: () => {
          if (state.previewVideo) {
            state.previewVideo.currentTime = Math.max(0, seg.start + 0.05);
            state.previewVideo.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }
        },
      });

      row.append(
        el('div', { class: 'dub-seg-meta' },
          el('span', {}, timeJump, ' ', badges),
          select(spOpts, seg.speaker),
        ),
        el('p', { class: 'dub-src', text: srcLine }),
        seg.literalMeaning
          ? el('p', { class: 'dub-literal' }, el('strong', { text: `${t.literalLabel} ` }), document.createTextNode(seg.literalMeaning))
          : null,
        ta,
        noteText ? el('small', { class: 'dub-qa-note', text: `💡 ${noteText}` }) : null,
        warn,
      );
      list.append(row);
    }
    const segsDet = el(
      'details',
      { class: 'dub-collapsible', ...(defaultSegsOpen ? { open: '' } : {}) },
      el('summary', {
        text: en
          ? `✏️ Manual Line-by-Line Editor (${p.segments.length} lines${untranslatedCount ? ` · ${untranslatedCount} untranslated` : ''}${riskyCount ? ` · ⚠️ ${riskyCount} flagged` : ' · ✓ clean'})`
          : `✏️ Sửa tay từng câu thoại / ca từ (${p.segments.length} câu${untranslatedCount ? ` · ${untranslatedCount} chưa dịch` : ''}${riskyCount ? ` · ⚠️ ${riskyCount} cần xem` : ' · ✓ ổn'})`,
      }),
      segHead,
      list,
    );
    segsDet.addEventListener('toggle', () => { state.segsOpen = segsDet.open; });
    body.append(segsDet);

    // 6. 🎨 Typography, 9 Music FX & Dual-Engine Live Preview Studio Card
    const styleCard = el('div', { class: 'dub-style-card' });
    styleCard.append(
      el('div', { class: 'dub-style-head' },
        el('strong', { text: en ? '🎨 Subtitle Typography, 9 Lyric FX & Live Preview' : '🎨 Phông chữ, Cỡ chữ, 9 Hiệu ứng Nhạc & Xem trước Trực tiếp' }),
        el('a', {
          class: 'btn btn-xs',
          href: `/api/dub/download-ass?itemId=${encodeURIComponent(item.id)}`,
          target: '_blank',
          text: en ? '⬇️ Download .ASS' : '⬇️ Tải file .ASS',
        }),
      ),
    );

    // Quick Style Presets Row
    if (cat?.stylePresets?.length) {
      const presetBar = el('div', { class: 'dub-preset-bar' });
      for (const pr of cat.stylePresets) {
        const active = st.presetId === pr.id;
        const btn = el('button', {
          type: 'button',
          class: `btn btn-xs${active ? ' primary' : ''}`,
          text: en ? pr.labelEn : pr.labelVi,
          onclick: () => {
            applyLocalProjectUpdate((proj) => {
              proj.subStyle = { ...getActiveStyle(proj), ...pr.style, presetId: pr.id };
              if (pr.forSong && proj.contentMode !== 'song') {
                proj.contentMode = 'song';
                proj.audioMode = 'keep_original';
              }
            }, true);
          },
        });
        presetBar.append(btn);
      }
      styleCard.append(presetBar);
    }

    // Grouped Font Selector (showing real Vietnamese font previews)
    const fontSel = el('select', { 'data-st': 'fontFamily' });
    const fonts = cat?.fonts ?? [];
    if (fonts.length) {
      const byGroup = new Map();
      for (const f of fonts) {
        const gLabel = en ? f.groupLabelEn : f.groupLabelVi;
        if (!byGroup.has(gLabel)) byGroup.set(gLabel, []);
        byGroup.get(gLabel).push(f);
      }
      for (const [gLabel, items] of byGroup) {
        const og = el('optgroup', { label: gLabel });
        for (const f of items) {
          const opt = el('option', { value: f.family, text: f.label });
          opt.style.fontFamily = `"${f.family}", sans-serif`;
          og.append(opt);
        }
        fontSel.append(og);
      }
      fontSel.value = fonts.some((f) => f.family === st.fontFamily) ? st.fontFamily : fonts[0].family;
    } else {
      fontSel.append(el('option', { value: st.fontFamily, text: st.fontFamily }));
    }
    fontSel.style.fontFamily = `"${fontSel.value}", sans-serif`;
    fontSel.addEventListener('change', () => {
      fontSel.style.fontFamily = `"${fontSel.value}", sans-serif`;
      void syncLivePreview(false);
    });

    // Font Size Slider
    const sizeVal = el('span', { class: 'dub-range-val', text: `${Math.round((st.fontSizeScale || 1) * 100)}%` });
    const sizeSlider = el('input', {
      type: 'range',
      min: '55',
      max: '185',
      step: '5',
      value: String(Math.round((st.fontSizeScale || 1) * 100)),
      'data-st': 'fontSizeScale',
      oninput: (e) => { sizeVal.textContent = `${e.target.value}%`; void syncLivePreview(false); },
    });

    // Position Y Slider
    const posVal = el('span', { class: 'dub-range-val', text: `${Math.round((st.positionY ?? 0.84) * 100)}%` });
    const posSlider = el('input', {
      type: 'range',
      min: '10',
      max: '94',
      step: '1',
      value: String(Math.round((st.positionY ?? 0.84) * 100)),
      'data-st': 'positionY',
      oninput: (e) => { posVal.textContent = `${e.target.value}%`; void syncLivePreview(false); },
    });

    // Box Style
    const boxSel = select(BOX_STYLES[en ? 'en' : 'vi'], st.boxStyle || 'outline_shadow', () => void syncLivePreview(false));
    boxSel.dataset.st = 'boxStyle';

    // Lyric Effect Selector (all 9 effects + none)
    const fxList = cat?.lyricEffects ?? [];
    const fxSel = select(
      fxList.map((fx) => [fx.id, `${fx.icon} ${en ? fx.labelEn : fx.labelVi}`]),
      st.lyricEffect || 'none',
      () => {
        const curFx = fxList.find((x) => x.id === fxSel.value);
        if (fxDesc && curFx) fxDesc.textContent = `${en ? curFx.descEn : curFx.descVi} (${curFx.bestFor})`;
        if (vSideWrap) vSideWrap.hidden = fxSel.value !== 'vertical_poetic';
        void syncLivePreview(false);
      },
    );
    fxSel.dataset.st = 'lyricEffect';
    const initFx = fxList.find((x) => x.id === fxSel.value);
    const fxDesc = el('small', {
      class: 'hint dub-fx-desc',
      text: initFx ? `${en ? initFx.descEn : initFx.descVi} · ${initFx.bestFor}` : '',
    });

    const vSideSel = select(
      [['right', en ? 'Right edge' : 'Cạnh phải'], ['left', en ? 'Left edge' : 'Cạnh trái']],
      st.verticalSide || 'right',
      () => void syncLivePreview(false),
    );
    vSideSel.dataset.st = 'verticalSide';
    const vSideWrap = el('label', {}, en ? 'Vertical column side' : 'Cạnh đặt chữ dọc', vSideSel);
    vSideWrap.hidden = fxSel.value !== 'vertical_poetic';

    // Colors + Swatches + Bold/Italic + Outline/Shadow
    const textCol = el('input', { type: 'color', value: st.textColor || '#FFFFFF', 'data-st': 'textColor', oninput: () => void syncLivePreview(false) });
    const accentCol = el('input', { type: 'color', value: st.accentColor || '#FFB7D5', 'data-st': 'accentColor', oninput: () => void syncLivePreview(false) });
    const outCol = el('input', { type: 'color', value: st.outlineColor || '#121218', 'data-st': 'outlineColor', oninput: () => void syncLivePreview(false) });

    const swatchRow = el('div', { class: 'dub-swatches' });
    for (const sw of COLOR_SWATCHES) {
      const b = el('button', {
        type: 'button',
        class: 'dub-swatch',
        title: sw.name,
        text: sw.name,
        style: { borderColor: sw.accent, color: sw.text, background: sw.outline },
        onclick: () => {
          textCol.value = sw.text;
          accentCol.value = sw.accent;
          outCol.value = sw.outline;
          void syncLivePreview(false);
        },
      });
      swatchRow.append(b);
    }

    const boldChk = el('input', { type: 'checkbox', 'data-st': 'bold', ...(st.bold ? { checked: '' } : {}), onchange: () => void syncLivePreview(false) });
    const italicChk = el('input', { type: 'checkbox', 'data-st': 'italic', ...(st.italic ? { checked: '' } : {}), onchange: () => void syncLivePreview(false) });
    const outWVal = el('span', { class: 'dub-range-val', text: String(st.outlineWidth ?? 2.6) });
    const outWSlider = el('input', {
      type: 'range', min: '0', max: '7', step: '0.5', value: String(st.outlineWidth ?? 2.6), 'data-st': 'outlineWidth',
      oninput: (e) => { outWVal.textContent = e.target.value; void syncLivePreview(false); },
    });
    const shVal = el('span', { class: 'dub-range-val', text: String(st.shadowDepth ?? 2.4) });
    const shSlider = el('input', {
      type: 'range', min: '0', max: '6', step: '0.5', value: String(st.shadowDepth ?? 2.4), 'data-st': 'shadowDepth',
      oninput: (e) => { shVal.textContent = e.target.value; void syncLivePreview(false); },
    });

    // Dual Render Engine Selector
    const engineSel = select(
      [['ass_libass', t.reAss], ['html_canvas', t.reCanvas]],
      p.renderEngine || 'ass_libass',
      () => void syncLivePreview(true),
    );
    engineSel.dataset.f = 'renderEngine';

    styleCard.append(
      el('div', { class: 'dub-style-grid' },
        el('label', {}, en ? 'Font family (workspace/assets/fonts)' : 'Phông chữ Tiếng Việt (tự quét font thả thêm)', fontSel),
        el('label', {}, en ? 'Backdrop / Box style' : 'Kiểu nền / Viền chữ', boxSel),
        el('label', {}, el('span', { class: 'dub-range-lbl' }, en ? 'Font size' : 'Cỡ chữ', sizeVal), sizeSlider),
        el('label', {}, el('span', { class: 'dub-range-lbl' }, en ? 'Vertical position (Y)' : 'Vị trí dọc trên khung hình', posVal), posSlider),
        el('label', {}, en ? 'Outline thickness' : 'Độ dày viền', el('span', { class: 'dub-range-lbl' }, outWSlider, outWVal)),
        el('label', {}, en ? 'Shadow / Glow' : 'Độ đổ bóng / Phát sáng', el('span', { class: 'dub-range-lbl' }, shSlider, shVal)),
      ),
      el('div', { class: 'dub-color-bar' },
        el('label', { class: 'dub-col-pick' }, textCol, en ? 'Text' : 'Chữ'),
        el('label', { class: 'dub-col-pick' }, accentCol, en ? 'Glow/Accent' : 'Nhấn/Glow'),
        el('label', { class: 'dub-col-pick' }, outCol, en ? 'Outline/Box' : 'Viền/Hộp'),
        el('label', { class: 'check-row' }, boldChk, en ? 'Bold' : 'Đậm'),
        el('label', { class: 'check-row' }, italicChk, en ? 'Italic' : 'Nghiêng'),
        swatchRow,
      ),
      el('div', { class: 'dub-style-grid' },
        el('label', {}, en ? '🎵 Lyric Animation Effect (9 Music FX)' : '🎵 Hiệu ứng Animation theo nhạc (9 kiểu)', fxSel),
        vSideWrap,
        el('label', {}, t.renderEngine, engineSel),
      ),
      fxDesc,
    );

    // LIVE PREVIEW STAGE (JASSUB real .ass OR HTML5 Canvas Pro right over source video!)
    const latestFile = d.versions?.[0]?.filename || 'final.mp4';
    const previewSrc = d.sourceVideoUrl || (d.hasFinal ? `/media/output/${d.dubId}/${encodeURIComponent(latestFile)}` : null);
    if (previewSrc) {
      const stage = el('div', { class: 'dub-preview-stage' });
      const vWrap = el('div', { class: 'dub-preview-wrap' });
      const vEl = el('video', {
        controls: '',
        preload: 'metadata',
        playsinline: '',
        class: 'dub-preview-video',
        src: previewSrc,
      });
      const cEl = el('canvas', { class: 'dub-preview-canvas' });
      vWrap.append(vEl, cEl);

      const pBadge = el('span', { class: 'dub-preview-badge', text: 'LIVE PREVIEW' });
      const beatBtn = el('button', {
        type: 'button',
        class: 'btn btn-xs',
        text: music?.beats?.length
          ? `🎵 ${music.bpm} BPM · ${music.beats.length} beats ✓`
          : (en ? '🎵 Analyze Beats (0 token)' : '🎵 Phân tích nhịp Beat (0 token)'),
      });
      beatBtn.addEventListener('click', () => withButtonLoading(beatBtn, '…', async () => {
        const out = await api('/api/dub/beats', { itemId: item.id });
        if (out.ok && out.musicAnalysis) {
          state.data.musicAnalysis = out.musicAnalysis;
          beatBtn.textContent = `🎵 ${out.musicAnalysis.bpm} BPM · ${out.musicAnalysis.beats.length} beats ✓`;
          toast(en ? 'Music beats analyzed!' : `Đã phân tích xong ${out.musicAnalysis.beats.length} nhịp beat (${out.musicAnalysis.bpm} BPM)!`);
          void syncLivePreview(true);
        } else {
          toast(en ? 'Could not analyze beats' : 'Không phân tích được nhịp nhạc', 'error');
        }
      }));

      const jumpFirstBtn = el('button', {
        type: 'button',
        class: 'btn btn-xs',
        text: en ? '▶ Preview 1st Lyric' : '▶ Nhảy tới câu đầu',
        onclick: () => {
          const firstSeg = p.segments.find((s) => (s.translated || s.text || '').trim());
          if (firstSeg) {
            vEl.currentTime = Math.max(0, firstSeg.start + 0.08);
            void vEl.play().catch(() => {});
          }
        },
      });

      stage.append(
        el('div', { class: 'dub-preview-bar' }, pBadge, el('div', { class: 'dub-preview-tools' }, jumpFirstBtn, beatBtn)),
        vWrap,
      );
      styleCard.append(stage);

      state.previewVideo = vEl;
      state.previewCanvas = cEl;
      state.previewBadge = pBadge;
      vEl.addEventListener('loadedmetadata', () => void syncLivePreview(true), { once: true });
      setTimeout(() => void syncLivePreview(true), 80);
    }

    body.append(styleCard);

    // 7. Audio & Old-Sub Band options
    const defaultBandY = Math.round((p.band?.yPct ?? ((tr?.videoHeight ?? 1920) > (tr?.videoWidth ?? 1080) ? 0.7 : 0.84)) * 100);
    const defaultBandH = Math.round((p.band?.hPct ?? 0.13) * 100);
    const audioSel = select([['keep_original', t.aKeep], ['keep_bgm', t.aBgm], ['cc0_bgm', t.aCc0]], p.audioMode);
    audioSel.dataset.f = 'audio';
    const subSel = select([['clean_pill', t.sPill], ['blur_band', t.sBlur], ['delogo', t.sLogo], ['none', t.sNone]], p.subMode, () => void syncLivePreview(false));
    subSel.dataset.f = 'sub';
    const bilChk = el('input', { type: 'checkbox', 'data-f': 'bil', ...(p.bilingual ? { checked: '' } : {}), onchange: () => void syncLivePreview(false) });
    const bandYIn = el('input', { type: 'number', min: '2', max: '95', step: '1', value: String(defaultBandY), 'data-f': 'bandY' });
    const bandHIn = el('input', { type: 'number', min: '4', max: '40', step: '1', value: String(defaultBandH), 'data-f': 'bandH' });

    const opt = el('div', { class: 'dub-opts' },
      el('label', {}, t.audio, audioSel),
      el('label', {}, t.sub, subSel),
      el('label', { class: 'check-row' }, bilChk, t.bil),
      el('label', {}, t.band, el('span', { class: 'dub-band' }, bandYIn, bandHIn)),
    );
    body.append(opt);

    // 8. Action buttons (Translate v3, QA, Reload, Save, Render)
    const curAiMode = window.__studioAiMode || 'antigravity';
    const useGwDub = curAiMode === 'gemini_web' || curAiMode === 'hybrid';
    const trLabel = useGwDub
      ? (en ? '2. Translate v3 via Gemini Web (Blueprint + Context + Polish · 0 AGY tokens)' : '2. Dịch v3 bằng Gemini Web (Toàn bài + Ngữ cảnh + Tự chuốt · 0 token)')
      : t.translate;
    const trBtn = el('button', { type: 'button', class: 'btn btn-sm primary', 'data-dub-translate-btn': '1', text: trLabel });
    trBtn.addEventListener('click', () => withButtonLoading(trBtn, '…', async () => {
      const saved = await save(true);
      if (!saved) return;
      const opId = `dubt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const out = await api('/api/dub/translate', { itemId: item.id, opId, autoQa: false, reflect: true });
      if (out.ok && out.async && out.engine === 'gemini_web') {
        await new Promise((resolve) => {
          const stop = pollServerProgress(opId, (pr) => {
            status.textContent = `${pr.message} (${pr.pct}%)`;
            if (pr.status !== 'running') {
              stop();
              resolve();
              toast(pr.message, pr.status === 'done' ? 'info' : 'error');
            }
          });
        });
        await refresh(true);
      } else if (out.ok && out.engine === 'gemini_web') {
        const refTag = out.reflectedCount ? ` · chuốt ${out.reflectedCount} câu` : '';
        toast(
          en
            ? `Translated ${out.translatedCount}/${out.totalCount} lines via Gemini Web!`
            : `Đã dịch v3 xong ${out.translatedCount}/${out.totalCount} câu${refTag}!`,
        );
        await refresh(true);
      } else if (out.ok) {
        if (out.conversationId) onPinnedSession?.(out.conversationId);
        toast(t.sent);
        onSwitchTab?.('#tab-monitor');
      } else {
        if (out.promptText || saved.translatePrompt) {
          try { await navigator.clipboard.writeText(out.promptText || saved.translatePrompt); } catch { /* clipboard blocked */ }
        }
        const errMsg = out.error || out.reason || t.copied;
        const openSettings = () => window.dispatchEvent(new CustomEvent('studio:open-settings'));
        status.replaceChildren(
          document.createTextNode(`${errMsg} `),
          (() => {
            const btn = el('button', { type: 'button', class: 'btn btn-sm', text: en ? '⚙️ Open Connection Settings' : '⚙️ Mở Cài đặt kết nối' });
            btn.addEventListener('click', openSettings);
            return btn;
          })(),
        );
        toast(errMsg, 'error', {
          actionLabel: en ? '⚙️ Connection Settings' : '⚙️ Mở Cài đặt kết nối',
          onAction: openSettings,
        });
      }
    }));

    const qaBtn = el('button', { type: 'button', class: 'btn btn-sm', text: t.qaBtn });
    qaBtn.addEventListener('click', () => withButtonLoading(qaBtn, '…', async () => {
      const saved = await save(true);
      if (!saved) return;
      const opId = `dubq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const out = await api('/api/dub/qa', { itemId: item.id, opId, autoFix: true });
      if (out.ok && out.async) {
        await new Promise((resolve) => {
          const stop = pollServerProgress(opId, (pr) => {
            status.textContent = `${pr.message} (${pr.pct}%)`;
            if (pr.status !== 'running') {
              stop();
              resolve();
              toast(pr.message, pr.status === 'done' ? 'info' : 'error');
            }
          });
        });
        await refresh(true);
      } else if (out.ok) {
        toast(
          en
            ? `QA ${out.report?.score ?? '--'}/100 · auto-fixed ${out.fixedCount} line(s)!`
            : `QA xong: ${out.report?.score ?? '--'}/100 · đã tự sửa ${out.fixedCount} câu!`,
        );
        await refresh(true);
      } else {
        toast(out.error || 'Kiểm định QA thất bại', 'error');
      }
    }));

    const reBtn = el('button', { type: 'button', class: 'btn btn-sm', text: t.reload });
    reBtn.addEventListener('click', () => refresh(true));
    const saveBtn = el('button', { type: 'button', class: 'btn btn-sm', text: t.save });
    saveBtn.addEventListener('click', () => withButtonLoading(saveBtn, '…', async () => { await save(); await refresh(true); }));
    const errs = d.errors ?? [];
    const versions = Array.isArray(d.versions) ? d.versions : [];
    const externalVer = typeof getSelectedVersion === 'function' ? getSelectedVersion() : null;
    if (externalVer && versions.some((v) => v.filename === externalVer)) {
      state.selectedVersion = externalVer;
    } else if (!state.selectedVersion || !versions.some((v) => v.filename === state.selectedVersion)) {
      state.selectedVersion = versions[0]?.filename || 'final.mp4';
    }
    const status = el('p', { class: 'hint dub-status' });
    const runDubRender = async (btnEl, { newVersion = false } = {}) => {
      const saved = await save(true);
      if (!saved) return;
      if (saved.errors.length) {
        status.hidden = false;
        status.textContent = saved.errors.join(' ');
        toast(saved.errors[0], 'error');
        return;
      }
      status.hidden = false;
      const opId = `dubr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const targetOut = (typeof getSelectedVersion === 'function' ? getSelectedVersion() : null) || state.selectedVersion;
      const payload = { itemId: item.id, opId, newVersion };
      if (!newVersion && d.hasFinal && targetOut) {
        payload.outFile = targetOut;
      }
      const out = await api('/api/dub/render', payload);
      if (!out.ok) { toast(out.error || 'Không render được', 'error'); status.textContent = out.error || ''; return; }
      if (out.queued && out.jobId) {
        status.textContent = '🚀 Đã đưa vào Hàng đợi đa luồng — bạn có thể làm tiếp video khác!';
        toast('🚀 Đã đưa video Lồng tiếng vào Hàng đợi đa luồng!', 'ok', {
          actionLabel: '⚡ Xem tiến trình',
          onAction: () => window.dispatchEvent(new CustomEvent('studio:open-queue', { detail: { jobId: out.jobId } })),
        });
        const stop = pollServerProgress(opId, (pr) => {
          if (status.isConnected) status.textContent = `${pr.message} (${pr.pct}%)`;
          if (pr.status !== 'running') {
            stop();
            if (newVersion) state.selectedVersion = null;
            if (pr.status === 'done') {
              void refresh(true);
              if (manageMode && onRendered) void onRendered({ newVersion });
              else window.dispatchEvent(new CustomEvent('studio:episodes-changed'));
            }
          }
        });
        return;
      }
      await new Promise((resolve) => {
        const stop = pollServerProgress(opId, (pr) => {
          status.textContent = `${pr.message} (${pr.pct}%)`;
          btnEl.textContent = `${pr.pct}%`;
          if (pr.status !== 'running') { stop(); resolve(); if (pr.status === 'done') { toast(t.result); } else { toast(pr.message, 'error'); } }
        });
      });
      if (newVersion) state.selectedVersion = null;
      await refresh(true);
      if (manageMode && onRendered) await onRendered({ newVersion });
      else window.dispatchEvent(new CustomEvent('studio:episodes-changed'));
    };

    const rnBtn = el('button', {
      type: 'button',
      class: 'btn btn-sm primary',
      text: d.hasFinal ? (en ? `🎬 Overwrite (${state.selectedVersion})` : `🎬 Render đè (${state.selectedVersion})`) : t.render,
    });
    rnBtn.disabled = errs.length > 0;
    rnBtn.addEventListener('click', () => withButtonLoading(rnBtn, '', () => runDubRender(rnBtn, { newVersion: false })));

    const btnList = [trBtn, qaBtn, reBtn, saveBtn, rnBtn];
    if (d.hasFinal) {
      const rnNewBtn = el('button', {
        type: 'button',
        class: 'btn btn-sm',
        text: t.renderNew,
        title: en ? 'Export a new version (v2, v3…) without overwriting existing videos' : 'Tạo file video mới (v2, v3…) không ghi đè bản cũ',
      });
      rnNewBtn.disabled = errs.length > 0;
      rnNewBtn.addEventListener('click', () => withButtonLoading(rnNewBtn, '', () => runDubRender(rnNewBtn, { newVersion: true })));
      btnList.push(rnNewBtn);
    }

    if (errs.length) {
      status.textContent = errs.join(' ');
      status.hidden = false;
    } else {
      status.textContent = '';
      status.hidden = true;
    }
    body.append(el('div', { class: 'insp-btn-row' }, ...btnList), status);

    if (d.hasFinal && versions.length && !manageMode) {
      const activeFile = state.selectedVersion || versions[0].filename;
      const verBar = el('div', { class: 'video-ver-bar' });
      const verLabel = el('strong', {
        class: 'dub-h',
        text: en
          ? `✅ Rendered Output (${versions.length > 1 ? `${versions.length} versions` : activeFile})`
          : `✅ Video đã xuất (${versions.length > 1 ? `${versions.length} phiên bản` : activeFile})`,
      });
      const pillsWrap = el('div', { class: 'video-ver-pills' });
      versions.forEach((v) => {
        const pill = el('button', {
          type: 'button',
          class: `ver-pill${v.filename === activeFile ? ' is-active' : ''}`,
          text: v.filename,
          title: `${v.filename} · ${(v.sizeBytes / (1024 * 1024)).toFixed(1)} MB`,
        });
        pill.addEventListener('click', () => {
          state.selectedVersion = v.filename;
          render();
        });
        pillsWrap.append(pill);
      });
      const renameBtn = el('button', {
        type: 'button',
        class: 'btn btn-sm ver-rename-btn',
        text: en ? '✏️ Rename' : '✏️ Đổi tên',
      });
      renameBtn.addEventListener('click', async () => {
        const curStem = activeFile.replace(/\.mp4$/i, '');
        const nextName = window.prompt(
          en ? `Rename "${activeFile}" (without .mp4):` : `Đổi tên bản "${activeFile}" (không cần gõ .mp4):`,
          curStem,
        );
        if (!nextName || nextName.trim() === curStem) return;
        const out = await api(`/api/episodes/${encodeURIComponent(d.dubId)}/versions/rename`, {
          from: activeFile,
          to: nextName.trim(),
        });
        if (!out.ok) {
          toast(out.error || 'Đổi tên thất bại', 'error');
          return;
        }
        state.selectedVersion = out.filename;
        toast(en ? `Renamed to ${out.filename}` : `Đã đổi tên thành ${out.filename}`);
        await refresh(true);
        window.dispatchEvent(new CustomEvent('studio:episodes-changed'));
      });
      verBar.append(verLabel, pillsWrap, renameBtn);
      body.append(
        el('div', { class: 'dub-final-box' },
          verBar,
          el('video', {
            controls: '',
            preload: 'metadata',
            class: 'dub-video',
            src: `/media/output/${encodeURIComponent(d.dubId)}/${encodeURIComponent(activeFile)}?t=${Date.now()}`,
          }),
        ),
      );
    }
  }

  async function refresh(keepSelections) {
    if (!state.catalog) state.catalog = await loadSubtitleCatalog();
    const out = await api(`/api/dub/project?itemId=${encodeURIComponent(item.id)}`);
    if (out.ok) {
      state.data = out;
      if (out.project && !keepSelections) {
        state.dstLang = out.project.targetLang;
        if (out.project.asrModel && ['large-v3-turbo', 'medium', 'small'].includes(out.project.asrModel)) {
          state.asrModel = out.project.asrModel;
        }
      }
    }
    render();
  }

  void refresh(false);
}
