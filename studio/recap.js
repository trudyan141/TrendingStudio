import { getUiLang } from '/i18n.js';
import { createInlineProgress, pollServerProgress, startGlobalTask, withButtonLoading } from '/progress.js';
import { wrapVoiceSelectWithPlay } from '/voice_preview.js';

export const RECAP_STYLE_META = {
  story_recap: {
    ratio: 25,
    vi: {
      label: '🎬 Tóm tắt Kịch tính',
      tip: 'Kể lại cốt truyện theo 3 hồi (Mở đầu gây sốc → Cao trào → Kết cục), nhịp nhanh cuốn hút kiểu Mystery Recapped. Phù hợp: phim hành động, kinh dị, trinh thám. YPP: Trung bình — nên kéo thanh bình luận lên >= 50% nếu muốn bật kiếm tiền bền vững.',
    },
    en: {
      label: '🎬 Dramatic Recap',
      tip: 'Fast-paced 3-act storytelling (shocking hook → conflict → twist). Best for thriller/action films. YPP: Moderate — raise commentary >= 50% for safer monetization.',
    },
  },
  review_critique: {
    ratio: 65,
    vi: {
      label: '⭐ Review & Chấm điểm',
      tip: 'Vừa tóm lược tình huống chính vừa lồng ghép nhận xét sắc bén về diễn xuất, logic kịch bản, ưu/nhược điểm và chốt điểm (VD: 8.4/10). Phù hợp: phim chiếu rạp, phim bộ hot. YPP: Cao (Transformative mạnh theo chuẩn Fair Use).',
    },
    en: {
      label: '⭐ Review & Rating',
      tip: 'Blends key story beats with sharp critique on acting, pacing, strengths/flaws, and a final score. High Fair Use / YPP safety.',
    },
  },
  funny_roast: {
    ratio: 60,
    vi: {
      label: '😂 Hài hước / Châm biếm',
      tip: 'Bình luận duyên dáng, cà khịa những tình huống vô lý hoặc quyết định "đi vào lòng đất" của nhân vật. Phù hợp: phim ngôn tình, hành động ảo ma, phim cũ xem lại. YPP: Cao nhờ sáng tạo lời bình gốc mạnh.',
    },
    en: {
      label: '😂 Witty / Roast',
      tip: 'Playful sarcasm and comedic commentary poking fun at absurd plot logic. High originality and strong engagement.',
    },
  },
  deep_analysis: {
    ratio: 75,
    vi: {
      label: '🧠 Phân tích Ẩn ý',
      tip: 'Mổ xẻ tâm lý nhân vật, chi tiết cài cắm (foreshadowing), biểu tượng và thông điệp ẩn của đạo diễn (chuẩn Video Essay). Phù hợp: phim tâm lý, hack não, khoa học viễn tưởng. YPP: An toàn cao nhất.',
    },
    en: {
      label: '🧠 Deep Analysis',
      tip: 'Video-essay style breakdown of symbolism, psychology, and foreshadowing. Highest Fair Use / YPP safety.',
    },
  },
};

export function getRecapStyleLabel(styleKey, isEn = getUiLang() === 'en') {
  const meta = RECAP_STYLE_META[styleKey] ?? RECAP_STYLE_META.review_critique;
  return isEn ? meta.en.label : meta.vi.label;
}

const STYLE_META = RECAP_STYLE_META;

const DURATION_PRESETS = [
  { id: 'shorts_60', sec: 55, vi: '⚡ 45–60s Shorts', en: '⚡ 45–60s Shorts', tipVi: 'Sweet spot Shorts/TikTok/Reels (45–55s): tập trung 1 cảnh cao trào + kết lửng câu comment.' },
  { id: 'short_3m', sec: 150, vi: '🔥 2–3m Ngắn', en: '🔥 2–3m Short', tipVi: 'Tối ưu TikTok Quỹ Sáng Tạo (>= 60s), FB Reels, hoặc chia Part 1/2/3.' },
  { id: 'mid_6m', sec: 360, vi: '🎬 5–7m Nhanh', en: '🎬 5–7m Mid', tipVi: 'Tóm tắt nhanh + nhận xét cho tập phim 20–45 phút hoặc review phim rạp không spoil hết.' },
  { id: 'yt_12m', sec: 720, vi: '🍿 10–15m Full YT', en: '🍿 10–15m Full YT', tipVi: 'Điểm ngọt YouTube Long-form: vượt mốc 8 phút bật Mid-roll Ads tối ưu doanh thu.' },
];

function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== undefined && v !== null) e.setAttribute(k, v);
  }
  e.append(...kids.filter(Boolean));
  return e;
}

function fmtSec(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}p ${String(r).padStart(2, '0')}s` : `${r}s`;
}

function calcWordBudget(cfg) {
  const wpm = cfg.targetLang === 'en' ? 160 : 175;
  const narRatio = cfg.audioOwnership ? 0.82 : 0.96;
  const words = Math.max(45, Math.round(((cfg.targetDurationSec * narRatio) / 60) * wpm));
  return { words, wpm };
}

/** Client-side live mirror of core/recap/monetization.ts for instant UI feedback */
function evaluateLiveMonetization(cfg) {
  const ratio = Math.max(0, Math.min(100, Number(cfg.commentaryRatio) || 0));
  const dur = Math.max(15, Number(cfg.targetDurationSec) || 60);
  const maxClip = Math.max(1.5, Number(cfg.maxContinuousClipSec) || 4.0);
  const cleanMusic = Boolean(cfg.removeOriginalMusic);
  const aliasOn = Boolean(cfg.aliasCharacters);
  const subTransform = cfg.subMode !== 'none';

  let ytScore = 0;
  const ytReasons = [];
  if (ratio >= 55) {
    ytScore += 42;
    ytReasons.push(`Bình luận ${ratio}% (Transformative mạnh — chuẩn Fair Use)`);
  } else if (ratio >= 35) {
    ytScore += 24;
    ytReasons.push(`Bình luận ${ratio}% (trung bình — đẩy >= 55% để an toàn YPP hơn)`);
  } else {
    ytScore += 6;
    ytReasons.push(`Bình luận chỉ ${ratio}% — thiên về kể lại, dễ bị Reused Content`);
  }
  if (cleanMusic) {
    ytScore += 24;
    ytReasons.push('Demucs xóa nhạc phim gốc + BGM CC0 (tránh Content ID âm thanh)');
  } else {
    ytReasons.push('Giữ nhạc gốc — nguy cơ rất cao dính Content ID âm thanh');
  }
  if (maxClip <= 4.5) {
    ytScore += 20;
    ytReasons.push(`Micro-cut <= ${maxClip}s (giảm trùng khớp Content ID hình)`);
  } else {
    ytScore += 6;
    ytReasons.push(`Cắt ${maxClip}s hơi dài — nên hạ <= 4.5s`);
  }
  if (aliasOn) {
    ytScore += 8;
    ytReasons.push('Tự đổi/bịa tên nhân vật (giảm dính từ khóa IP bản quyền)');
  }
  if (subTransform) ytScore += 6;
  const midRoll = dur >= 480;
  if (midRoll) ytReasons.push('>= 8 phút: đủ điều kiện bật Mid-roll Ads (RPM cao)');
  else if (dur <= 60) ytReasons.push('<= 60s Shorts: kéo view nhanh, RPM thấp hơn video dài');

  const ytStatus = !cleanMusic || ratio < 25 ? 'red' : ytScore >= 76 ? 'green' : 'yellow';
  const ytLabel =
    ytStatus === 'green' ? 'Khả năng bật YPP cao' : ytStatus === 'yellow' ? 'Trung bình (cần tối ưu)' : 'Rủi ro cao (Reused / CID)';

  const ttReasons = [];
  let ttStatus = dur >= 60 ? 'green' : 'yellow';
  ttReasons.push(dur >= 60 ? `Đạt mốc >= 60s (${fmtSec(dur)}) cho Quỹ Sáng Tạo` : `Dưới 60s (${fmtSec(dur)}): chỉ kéo view, chưa tính Quỹ Sáng Tạo`);
  if (ratio < 30 || maxClip > 5.0 || !cleanMusic) {
    ttStatus = 'red';
    ttReasons.push('Dễ bị gắn "Không nguyên bản" — cần tăng bình luận & xóa nhạc gốc');
  } else {
    ttReasons.push('Giọng đọc gốc + micro-cut + nhạc sạch CC0');
  }
  if (cfg.aspect !== '9:16') ttReasons.push('Gợi ý đổi sang 9:16 để tối ưu TikTok');
  const ttLabel = ttStatus === 'green' ? 'Đạt chuẩn Quỹ Sáng Tạo' : ttStatus === 'yellow' ? 'Kéo view (chưa đủ 60s)' : 'Rủi ro Unoriginal';

  const fbReasons = [];
  const fbStatus = cleanMusic && ratio >= 35 && maxClip <= 5.0 ? 'green' : !cleanMusic ? 'red' : 'yellow';
  fbReasons.push(cleanMusic ? 'Sạch nhạc bản quyền gốc (FB quét nhạc cực gắt)' : 'Còn nhạc gốc — dễ bị tắt tiếng / chặn kiếm tiền FB');
  fbReasons.push(dur >= 180 ? '>= 3 phút: hợp In-Stream Ads (FB Watch)' : 'Phù hợp Facebook Reels');
  const fbLabel = fbStatus === 'green' ? 'Phù hợp kiếm tiền FB' : fbStatus === 'yellow' ? 'Trung bình — tăng bình luận' : 'Nguy cơ tắt tiếng / chặn';

  return {
    score: Math.min(100, ytScore),
    youtubeYpp: { status: ytStatus, label: ytLabel, reasons: ytReasons, midRoll },
    tiktokRewards: { status: ttStatus, label: ttLabel, reasons: ttReasons },
    facebookWatch: { status: fbStatus, label: fbLabel, reasons: fbReasons },
  };
}

function statusDot(st) {
  return st === 'green' ? '🟢' : st === 'yellow' ? '🟡' : '🔴';
}

export function mountRecapPanel(container, item, ctx = {}) {
  const en = getUiLang() === 'en';
  const toast = ctx.toast ?? (() => {});
  const manageMode = ctx.mode === 'manage';
  container.innerHTML = '';

  const head = ctx.hideHeader
    ? null
    : el('div', { class: 'recap-head' },
        el('h4', { text: en ? '🍿 Movie Review & Recap Studio' : '🍿 Review & Tóm tắt Phim (Tùy chọn độ dài + Đánh giá YPP)' }),
        el('p', {
          class: 'recap-sub',
          text: en
            ? 'Extract scene cuts & dialogue at 0 tokens, pick duration + style blend, check live monetization readiness, edit storyboard, and render final.mp4.'
            : 'Trích xuất mốc chuyển cảnh & lời thoại (0 token), chọn độ dài + phong cách + đổi tên nhân vật tránh bản quyền, xem đánh giá kiếm tiền live, chỉnh storyboard và render final.mp4.',
        }),
      );

  const body = el('div', { class: 'recap-body' }, el('p', { class: 'muted', text: en ? 'Loading recap project…' : 'Đang kiểm tra dữ liệu phim…' }));
  container.append(...[head, body].filter(Boolean));

  let state = {
    fusion: null,
    project: null,
    voices: null,
    fonts: [],
    bgmCatalog: Array.isArray(ctx.bgmCatalog) ? ctx.bgmCatalog : null,
    errors: [],
    hasFinal: false,
    versions: [],
    selectedVersion: null,
    recapId: '',
    srcLang: 'auto',
    dstLang: 'vi',
    busyExtract: false,
    extractOpen: null,
    beatsOpen: null,
  };

  async function runTrackedStep({ btn, busyText, progWrap, title, detail, opId, fn }) {
    const inline = createInlineProgress({ title, detail, pct: 3, indeterminate: false });
    progWrap.replaceChildren(inline.el);
    const task = startGlobalTask({ title, detail, pct: 3, indeterminate: false });
    const stopPoll = pollServerProgress(opId, (p) => {
      const pct = typeof p?.pct === 'number' ? p.pct : undefined;
      const msg = p?.message || '';
      inline.update({ ...(pct !== undefined ? { pct } : {}), ...(msg ? { detail: msg } : {}) });
      task.update({ ...(pct !== undefined ? { pct } : {}), ...(msg ? { detail: msg } : {}) });
    });
    try {
      return await withButtonLoading(btn, busyText, fn);
    } finally {
      stopPoll();
      inline.remove();
      task.done();
    }
  }

  async function load() {
    const [res, ov] = await Promise.all([
      fetch(`/api/recap/project?itemId=${encodeURIComponent(item.id)}`).then((r) => r.json()),
      state.bgmCatalog ? Promise.resolve(null) : fetch('/api/overview').then((r) => r.json()).catch(() => null),
    ]);
    if (res.ok) {
      state = {
        ...state,
        fusion: res.fusion,
        project: res.project,
        voices: res.voices,
        fonts: Array.isArray(res.fonts) ? res.fonts : state.fonts,
        bgmCatalog: ov?.bgmCatalog ?? state.bgmCatalog ?? [],
        errors: res.errors ?? [],
        hasFinal: Boolean(res.hasFinal),
        versions: Array.isArray(res.versions) ? res.versions : [],
        recapId: res.recapId ?? '',
        dstLang: res.project?.config?.targetLang ?? state.dstLang,
      };
    }
    render();
  }

  function render() {
    if (!container.isConnected) return;
    body.innerHTML = '';
    const progWrap = el('div', { class: 'recap-progress' });

    // --- Step 1: Extract ---
    const extractRow = el('div', { class: 'recap-row recap-extract-row' });
    const srcLangSel = el('select', { class: 'recap-sel-sm' },
      ...[
        ['auto', en ? 'Source: Auto-detect' : 'Nguồn: Tự nhận diện'],
        ['en', 'English'],
        ['zh', '中文 (Trung)'],
        ['ja', '日本語 (Nhật)'],
        ['ko', '한국어 (Hàn)'],
        ['vi', 'Tiếng Việt'],
      ].map(([v, l]) => el('option', { value: v, text: l })),
    );
    srcLangSel.value = state.srcLang;
    srcLangSel.addEventListener('change', () => { state.srcLang = srcLangSel.value; });

    const dstLangSel = el('select', { class: 'recap-sel-sm' },
      el('option', { value: 'vi', text: 'Review: Tiếng Việt' }),
      el('option', { value: 'en', text: 'Review: English' }),
    );
    dstLangSel.value = state.dstLang;
    dstLangSel.addEventListener('change', () => { state.dstLang = dstLangSel.value; });

    const cancelExtractBtn = el('button', {
      type: 'button',
      class: 'btn btn-sm',
      text: en ? '✕ Cancel' : '✕ Hủy',
      hidden: 'true',
    });

    const runCreateFreshVersion = async (btnEl, forkMode = 'fresh_extract') => {
      const opId = `recap-nv-${Date.now()}`;
      try {
        const out = await runTrackedStep({
          btn: btnEl,
          busyText: forkMode === 'clone' ? (en ? 'Cloning…' : 'Đang nhân bản…') : (en ? 'Creating & analyzing v2…' : 'Đang tạo bản mới & phân tích…'),
          progWrap,
          title: forkMode === 'clone'
            ? (en ? 'Cloning Recap to new version' : 'Nhân bản dự án Review sang bản mới (giữ bản cũ)')
            : (en ? 'Creating fresh Recap v2 version' : 'Tạo bản mới & phân tích v2 (giữ nguyên bản cũ)'),
          detail: item.title || item.id,
          opId,
          fn: () =>
            fetch('/api/recap/new-version', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                itemId: item.id,
                mode: forkMode,
                sourceLang: srcLangSel.value,
                targetLang: dstLangSel.value,
                opId,
              }),
            }).then((r) => r.json()),
        });
        if (!out.ok) throw new Error(out.error || 'Lỗi tạo bản mới');
        toast(
          en
            ? `Created fresh version ${out.newRecapId} (original untouched)! Run Step 2 (AI Script) → Step 3 (Render).`
            : `Đã tạo tập mới ${out.newRecapId} (video bản cũ giữ nguyên)! Hãy bấm Bước 2 (AI Viết kịch bản) → Bước 3 (Render).`,
        );
        if (manageMode && ctx.onCreatedVersion) {
          await ctx.onCreatedVersion(out.newRecapId);
        } else {
          window.dispatchEvent(new CustomEvent('studio:episodes-changed'));
          await load();
        }
      } catch (err) {
        toast(`Lỗi: ${err.message}`, 'error');
      }
    };

    const extractBtn = el('button', {
      type: 'button',
      class: `btn btn-sm${state.fusion ? '' : ' primary'}`,
      text: state.fusion
        ? (manageMode ? (en ? '🔄 Overwrite-extract this episode' : '🔄 Phân tích đè bản này') : (en ? 'Re-extract Movie & Scenes' : '🔄 Phân tích lại phim & cảnh'))
        : (en ? '1. Extract Movie & Scenes (0 token)' : '1. Phân tích phim & cảnh (0 token)'),
      onclick: async () => {
        if (state.busyExtract) return;
        state.busyExtract = true;
        const opId = `recap-ext-${Date.now()}`;
        const ac = new AbortController();
        cancelExtractBtn.hidden = false;
        cancelExtractBtn.disabled = false;
        const onCancel = async () => {
          cancelExtractBtn.disabled = true;
          ac.abort();
          await fetch('/api/recap/cancel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ itemId: item.id, opId }),
          }).catch(() => {});
          toast(en ? 'Cancelled movie analysis.' : 'Đã hủy tải & phân tích phim.');
        };
        cancelExtractBtn.onclick = onCancel;

        try {
          const out = await runTrackedStep({
            btn: extractBtn,
            busyText: en ? 'Downloading & extracting…' : 'Đang tải & phân tích…',
            progWrap,
            title: en ? 'Extracting movie scenes & dialogue' : 'Đang tải & phân tích phim (0 token)',
            detail: item.title || item.url || item.id,
            opId,
            fn: () =>
              fetch('/api/recap/extract', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                signal: ac.signal,
                body: JSON.stringify({
                  itemId: item.id,
                  url: item.url,
                  translatedTitle: ctx.translatedTitle || item.translatedTitle || undefined,
                  sourceLang: srcLangSel.value,
                  targetLang: dstLangSel.value,
                  force: Boolean(state.fusion),
                  opId,
                }),
              }).then((r) => r.json()),
          });
          if (!out.ok) throw new Error(out.error || 'Lỗi trích xuất');
          state.fusion = out.fusion;
          state.project = out.project;
          state.voices = out.voices;
          toast('Đã phân tích xong mốc cảnh & lời thoại (0 token)!');
          render();
        } catch (err) {
          if (err?.name !== 'AbortError') toast(`Lỗi: ${err.message}`, 'error');
        } finally {
          state.busyExtract = false;
          cancelExtractBtn.hidden = true;
          cancelExtractBtn.onclick = null;
        }
      },
    });

    const freshRecapBtn = state.project
      ? el('button', {
          type: 'button',
          class: 'btn btn-sm primary',
          text: en ? '🆕 New Version & Fresh v2 Extract (keep old)' : '🆕 Tạo bản mới & Phân tích lại v2 (giữ nguyên bản cũ)',
          title: en ? 'Creates a brand-new _v2 episode with Demucs vocals-first + large-v3-turbo + Vision OCR + Digest without modifying the old episode.' : 'Tạo tập _v2 mới hoàn toàn với phân tích v2 (Demucs + large-v3-turbo + OCR + Digest), giữ nguyên toàn bộ bản cũ.',
          onclick: () => runCreateFreshVersion(freshRecapBtn, 'fresh_extract'),
        })
      : null;

    const cloneRecapBtn = state.project
      ? el('button', {
          type: 'button',
          class: 'btn btn-sm',
          text: en ? '📋 Clone to New Version (keep script)' : '📋 Nhân bản sang tập mới (giữ kịch bản hiện tại)',
          title: en ? 'Copies current timeline & storyboard to a new _v2 episode so you can try another style/voice/angle without modifying the old one.' : 'Tạo bản sao độc lập (_v2…) giữ nguyên timeline & kịch bản để thử phong cách/giọng/góc nhìn mới không ảnh hưởng bản cũ.',
          onclick: () => runCreateFreshVersion(cloneRecapBtn, 'clone'),
        })
      : null;

    extractRow.append(...[srcLangSel, dstLangSel, freshRecapBtn, cloneRecapBtn, extractBtn, cancelExtractBtn].filter(Boolean));
    const isLegacyFusion = Boolean(
      state.fusion && (!state.fusion.asrModel || !Array.isArray(state.fusion.blocks) || !state.fusion.blocks.length),
    );
    if (manageMode && state.fusion && state.project) {
      const defaultExtOpen = state.extractOpen !== null ? state.extractOpen : isLegacyFusion;
      const extDet = el(
        'details',
        { class: `recap-details${isLegacyFusion ? ' is-legacy-upgrade' : ''}`, ...(defaultExtOpen ? { open: '' } : {}) },
        el('summary', {
          text: isLegacyFusion
            ? (en
                ? '⚠️ Legacy v1 Extract (no OCR / large-v3-turbo / Digest) — Create Fresh v2 Version or Re-extract'
                : '⚠️ Dữ liệu phân tích v1 cũ (chưa có large-v3-turbo / Vision OCR / Digest) — Tạo bản mới v2 hoặc phân tích lại')
            : (en ? '🔄 Source Film, New Version & Re-extract (0 tokens)' : '🔄 Nguồn phim, Tạo bản mới & Phân tích lại mốc cảnh / thoại (0 token)'),
        }),
        isLegacyFusion
          ? el('p', {
              class: 'hint',
              style: 'margin: 6px 0;',
              text: en
                ? 'Tip: Click "New Version & Fresh v2 Extract" to create a clean _v2 episode with full v2 extraction while keeping the old episode 100% untouched.'
                : '💡 Gợi ý: Bấm "🆕 Tạo bản mới & Phân tích lại v2" để tạo hẳn tập _v2 mới có đầy đủ Demucs + Whisper turbo + Vision OCR + Digest mà giữ nguyên toàn bộ bản cũ.',
            })
          : null,
        extractRow,
      );
      extDet.addEventListener('toggle', () => { state.extractOpen = extDet.open; });
      body.append(extDet, progWrap);
    } else {
      body.append(extractRow, progWrap);
    }

    if (!state.project) {
      body.append(
        el('div', {
          class: 'recap-empty-note',
          text: en
            ? 'Click Step 1 to run 0-token full-length FFmpeg scene detection + faster-whisper transcript + chapter contact sheets (works for both short clips and long 20–120 min videos).'
            : 'Bấm Bước 1 để hệ thống tự tải video & bóc tách 0 token (phát hiện toàn bộ mốc chuyển cảnh + lời thoại + ảnh contact sheet). Hỗ trợ mượt cả video ngắn lẫn phim dài 20–120 phút (lưu cache để đổi độ dài/style không phải chạy lại).',
        }),
      );
      return;
    }

    const proj = state.project;
    const cfg = proj.config;
    const fus = state.fusion || { durationSec: proj.sourceDurationSec || 0, sceneCutCount: 0, segmentCount: 0, sourceLang: '?', separation: { available: false } };

    // Fusion summary pills (v2 aware: ASR model, OCR, blocks, Demucs)
    body.append(
      el('div', { class: 'recap-stats-bar' },
        el('span', { class: 'recap-pill', text: `⏱️ Phim gốc: ${fmtSec(fus.durationSec)}` }),
        el('span', { class: 'recap-pill', text: `🎞️ ${fus.sceneCutCount} mốc cảnh` }),
        el('span', {
          class: 'recap-pill',
          text: `💬 ${fus.segmentCount} câu${fus.blockCount ? ` → ${fus.blockCount} khối nén` : ''} (${fus.sourceLang}${fus.asrModel ? ` · ${fus.asrModel}` : ''})`,
        }),
        fus.ocr?.available
          ? el('span', { class: 'recap-pill', text: `👁️ Vision OCR: khớp ${fus.ocr.matched || 0} câu` })
          : null,
        el('span', {
          class: 'recap-pill',
          text: fus.separation?.available
            ? `🎵 Demucs: ${fus.separation.mode === 'full_preseparated' ? 'Đã tách sẵn vocal' : 'Tách tự động theo beat'} (${fus.separation.engine})`
            : '🎵 Demucs: Không có (dùng BGM CC0)',
        }),
      ),
    );

    // --- Section A: Duration Picker ---
    const durSection = el('div', { class: 'recap-section' });
    const budgetBadge = el('span', { class: 'recap-badge-info' });
    const warnLong = el('div', { class: 'recap-warn-inline', hidden: 'true' });

    const durHeader = el('div', { class: 'recap-sec-head' },
      el('strong', { text: en ? '⏱️ Target Review Duration' : '⏱️ Chọn độ dài đoạn Review / Tóm tắt' }),
      budgetBadge,
    );

    const presetRow = el('div', { class: 'recap-preset-row' });
    const slider = el('input', { type: 'range', min: '30', max: '1200', step: '5', value: String(cfg.targetDurationSec), class: 'recap-slider' });
    const sliderVal = el('span', { class: 'recap-slider-val', text: fmtSec(cfg.targetDurationSec) });

    // Live monetization container (re-rendered whenever config changes)
    const monBox = el('div', { class: 'recap-mon-box' });

    function refreshLiveMetrics() {
      const b = calcWordBudget(cfg);
      budgetBadge.textContent = `~${b.words} từ (${b.wpm} từ/phút)`;
      sliderVal.textContent = fmtSec(cfg.targetDurationSec);
      slider.value = String(cfg.targetDurationSec);

      if (fus.durationSec > 0 && cfg.targetDurationSec > fus.durationSec * 0.85) {
        warnLong.hidden = false;
        warnLong.textContent = `⚠️ Độ dài review (${fmtSec(cfg.targetDurationSec)}) đang gần bằng hoặc dài hơn video gốc (${fmtSec(fus.durationSec)}). Gợi ý chọn <= ${fmtSec(Math.max(30, Math.round(fus.durationSec * 0.65)))} để AI không phải bịa thêm nội dung.`;
      } else {
        warnLong.hidden = true;
      }

      // Highlight active duration preset
      for (const btn of presetRow.querySelectorAll('button')) {
        btn.classList.toggle('active', btn.dataset.preset === cfg.durationPreset);
      }
      renderMonetizationBox();
    }

    for (const p of DURATION_PRESETS) {
      const btn = el('button', {
        type: 'button',
        class: `recap-chip ${cfg.durationPreset === p.id ? 'active' : ''}`,
        'data-preset': p.id,
        title: p.tipVi,
        text: en ? p.en : p.vi,
        onclick: () => {
          cfg.durationPreset = p.id;
          cfg.targetDurationSec = p.sec;
          if (p.id === 'shorts_60' || p.id === 'short_3m') cfg.aspect = '9:16';
          else cfg.aspect = '16:9';
          aspectSel.value = cfg.aspect;
          refreshLiveMetrics();
        },
      });
      presetRow.append(btn);
    }

    slider.addEventListener('input', () => {
      cfg.durationPreset = 'custom';
      cfg.targetDurationSec = Number(slider.value);
      refreshLiveMetrics();
    });

    durSection.append(
      durHeader,
      presetRow,
      el('div', { class: 'recap-slider-row' },
        el('span', { class: 'muted', text: 'Tùy chỉnh (30s → 20p):' }),
        slider,
        sliderVal,
      ),
      warnLong,
    );

    // --- Section B: 4 Styles + Blend Slider + Detailed Tooltips ---
    const styleSection = el('div', { class: 'recap-section' });
    const styleTipBox = el('div', { class: 'recap-tip-box' });
    const styleRow = el('div', { class: 'recap-style-grid' });
    const ratioSlider = el('input', { type: 'range', min: '0', max: '100', step: '5', value: String(cfg.commentaryRatio), class: 'recap-slider' });
    const ratioLabel = el('span', { class: 'recap-slider-val' });

    function updateStyleTip(styleKey) {
      const meta = STYLE_META[styleKey] ?? STYLE_META.review_critique;
      styleTipBox.textContent = `💡 ${en ? meta.en.tip : meta.vi.tip}`;
    }

    function updateRatioLabel() {
      const comm = cfg.commentaryRatio;
      const sum = 100 - comm;
      ratioLabel.textContent = `${sum}% Tóm tắt ↔ ${comm}% Bình luận`;
      ratioSlider.value = String(comm);
    }

    for (const [key, meta] of Object.entries(STYLE_META)) {
      const btn = el('button', {
        type: 'button',
        class: `recap-style-btn ${cfg.style === key ? 'active' : ''}`,
        'data-style': key,
        title: en ? meta.en.tip : meta.vi.tip,
        text: en ? meta.en.label : meta.vi.label,
        onclick: () => {
          cfg.style = key;
          cfg.commentaryRatio = meta.ratio;
          for (const b of styleRow.querySelectorAll('button')) b.classList.toggle('active', b.dataset.style === key);
          updateStyleTip(key);
          updateRatioLabel();
          refreshLiveMetrics();
        },
      });
      btn.addEventListener('mouseenter', () => updateStyleTip(key));
      styleRow.append(btn);
    }

    ratioSlider.addEventListener('input', () => {
      cfg.commentaryRatio = Number(ratioSlider.value);
      updateRatioLabel();
      refreshLiveMetrics();
    });

    updateStyleTip(cfg.style);
    updateRatioLabel();

    const customAngleIn = el('input', {
      type: 'text',
      class: 'recap-angle-in',
      value: cfg.customAngle || '',
      placeholder: en
        ? 'Optional Custom Angle (e.g. "Focus on the ironic contrast between luxury price & humble village")…'
        : 'Góc nhìn / ghi chú riêng của bạn (VD: "Tập trung mổ xẻ giá trị thật của món ăn, cà khịa nhẹ giá đắt")…',
    });
    customAngleIn.addEventListener('input', () => {
      cfg.customAngle = customAngleIn.value.trim() || undefined;
    });

    styleSection.append(
      el('div', { class: 'recap-sec-head' },
        el('strong', { text: en ? '🎭 Style Preset & Recap ↔ Commentary Blend' : '🎭 Chọn Phong cách & Thanh trượt Pha trộn (Hover để xem giải thích)' }),
      ),
      styleRow,
      styleTipBox,
      el('div', {
        class: 'recap-slider-row',
        title: '0–25%: Thuần kể lại cốt truyện (dễ dính Reused Content). 35–50%: Cân bằng kể & nhận xét. 55–100%: Thiên về bình luận/phân tích cá nhân (mạnh về Fair Use & bật kiếm tiền YPP).',
      },
        el('span', { class: 'muted', text: '🎛️ Pha trộn:' }),
        ratioSlider,
        ratioLabel,
      ),
      el('div', { class: 'recap-angle-wrap' },
        el('label', { text: en ? '🎯 Creator Custom Angle (Optional — Top Priority for AI)' : '🎯 Góc nhìn riêng của chủ kênh (Tùy chọn — AI ưu tiên bám sát)' }),
        customAngleIn,
      ),
    );

    // --- Section C: Copyright Guard, Character Aliasing, Audio & Voice ---
    const guardSection = el('div', { class: 'recap-section' });
    const chkAudioOwner = el('input', { type: 'checkbox' });
    chkAudioOwner.checked = Boolean(cfg.audioOwnership);
    chkAudioOwner.addEventListener('change', () => { cfg.audioOwnership = chkAudioOwner.checked; refreshLiveMetrics(); });

    const chkRemoveMusic = el('input', { type: 'checkbox' });
    chkRemoveMusic.checked = Boolean(cfg.removeOriginalMusic);
    chkRemoveMusic.addEventListener('change', () => { cfg.removeOriginalMusic = chkRemoveMusic.checked; refreshLiveMetrics(); });

    const chkAlias = el('input', { type: 'checkbox' });
    chkAlias.checked = Boolean(cfg.aliasCharacters);
    chkAlias.addEventListener('change', () => { cfg.aliasCharacters = chkAlias.checked; refreshLiveMetrics(); });

    const maxClipSel = el('select', {},
      ...[
        ['3.5', 'Cắt <= 3.5s (Rất an toàn)'],
        ['4', 'Cắt <= 4.0s (Chuẩn khuyên dùng)'],
        ['5', 'Cắt <= 5.0s (Nhịp vừa)'],
        ['8', 'Cắt <= 8.0s (Dài — dễ dính CID)'],
      ].map(([v, l]) => el('option', { value: v, text: l })),
    );
    maxClipSel.value = String(cfg.maxContinuousClipSec || 4);
    maxClipSel.addEventListener('change', () => { cfg.maxContinuousClipSec = Number(maxClipSel.value); refreshLiveMetrics(); });

    const aspectSel = el('select', {},
      el('option', { value: '9:16', text: '9:16 Dọc (Shorts / TikTok / Reels)' }),
      el('option', { value: '16:9', text: '16:9 Ngang (YouTube Dài / FB Watch)' }),
    );
    aspectSel.value = cfg.aspect || '9:16';
    aspectSel.addEventListener('change', () => { cfg.aspect = aspectSel.value; refreshLiveMetrics(); });

    const subSel = el('select', {},
      el('option', { value: 'clean_pill', text: 'Phụ đề hộp nền tối (clean_pill)' }),
      el('option', { value: 'blur_band', text: 'Làm mờ dải sub gốc + sub mới' }),
      el('option', { value: 'none', text: 'Không chèn phụ đề' }),
    );
    subSel.value = cfg.subMode || 'clean_pill';
    subSel.addEventListener('change', () => { cfg.subMode = subSel.value; refreshLiveMetrics(); });

    const voiceOptions = [];
    const catalog = state.voices ?? {};
    if (cfg.targetLang === 'en') {
      for (const v of (catalog.edgeEn ?? ['en-US-AndrewNeural', 'en-US-EmmaNeural', 'en-US-GuyNeural'])) {
        voiceOptions.push([`edge:${v}`, `Edge EN · ${v}`]);
      }
    } else {
      for (const v of (catalog.vieneu ?? ['Minh Đức', 'Hải Đăng', 'Ngọc Huyền', 'Thái Sơn', 'Trúc Ly'])) {
        voiceOptions.push([`vieneu:${v}`, `VieNeu · ${v}`]);
      }
      for (const v of (catalog.edgeVi ?? ['vi-VN-NamMinhNeural', 'vi-VN-HoaiMyNeural'])) {
        voiceOptions.push([`edge:${v}`, `Edge VI · ${v}`]);
      }
    }
    const voiceSel = el('select', {}, ...voiceOptions.map(([v, l]) => el('option', { value: v, text: l })));
    const curVoiceVal = `${cfg.voiceEngine}:${cfg.voiceId}`;
    if (voiceOptions.some(([v]) => v === curVoiceVal)) voiceSel.value = curVoiceVal;
    voiceSel.addEventListener('change', () => {
      const [eng, ...rest] = voiceSel.value.split(':');
      cfg.voiceEngine = eng === 'vieneu' ? 'vieneu' : 'edge';
      cfg.voiceId = rest.join(':');
    });

    const bgmOptions = [['', en ? 'Auto CC0 (best match)' : 'Tự chọn CC0 phù hợp']];
    for (const b of state.bgmCatalog ?? []) {
      const tag = b.licenseBadge || b.license || 'CC0';
      bgmOptions.push([b.filename, `[${b.categoryIcon || '🎵'} ${tag}] ${b.title || b.filename}`]);
    }
    if (cfg.bgmTrack && !bgmOptions.some(([v]) => v === cfg.bgmTrack)) {
      bgmOptions.push([cfg.bgmTrack, cfg.bgmTrack]);
    }
    const bgmSel = el('select', {}, ...bgmOptions.map(([v, l]) => el('option', { value: v, text: l })));
    bgmSel.value = cfg.bgmTrack || '';
    bgmSel.addEventListener('change', () => {
      cfg.bgmTrack = bgmSel.value || undefined;
    });

    const chkSfx = el('input', { type: 'checkbox' });
    chkSfx.checked = cfg.enableSfx !== false;
    chkSfx.addEventListener('change', () => { cfg.enableSfx = chkSfx.checked; });

    const genModeSel = el('select', {},
      el('option', { value: 'pro', text: en ? '✨ Pro (2-Call + Copyeditor Polish)' : '✨ Pro (2 lượt: Story Bible + Chuốt văn)' }),
      el('option', { value: 'fast', text: en ? '⚡ Fast (1-Call Economy)' : '⚡ Nhanh (1 lượt siêu tiết kiệm)' }),
    );
    genModeSel.value = cfg.generationMode === 'fast' ? 'fast' : 'pro';
    genModeSel.addEventListener('change', () => { cfg.generationMode = genModeSel.value; });

    const fontOptions = (state.fonts?.length ? state.fonts : [
      { family: 'Be Vietnam Pro', label: 'Be Vietnam Pro Bold (Chuẩn Việt · Mặc định)' },
      { family: 'Montserrat', label: 'Montserrat (Hiện đại)' },
      { family: 'Playfair Display', label: 'Playfair Display (Điện ảnh)' },
      { family: 'Paytone One', label: 'Paytone One (Đậm Viral)' },
    ]).map((f) => [f.family, f.label || f.family]);
    if (cfg.subFont && !fontOptions.some(([fam]) => fam === cfg.subFont)) {
      fontOptions.unshift([cfg.subFont, cfg.subFont]);
    }
    const fontSel = el('select', {}, ...fontOptions.map(([v, l]) => el('option', { value: v, text: l })));
    fontSel.value = cfg.subFont || 'Be Vietnam Pro';
    fontSel.addEventListener('change', () => { cfg.subFont = fontSel.value; });

    guardSection.append(
      el('div', { class: 'recap-sec-head' }, el('strong', { text: '🛡️ Bảo vệ Bản quyền, Đổi tên Nhân vật & Giọng đọc' })),
      el('div', { class: 'recap-check-grid' },
        el('label', {
          class: 'recap-chk',
          title: 'Xen kẽ ~18% câu thoại gốc đắt giá / tiếng hành động giữa các đoạn giọng review để video tự nhiên, có hồn thay vì đọc TTS đều đều.',
        }, chkAudioOwner, el('span', { text: '🗣️ Giữ thoại gốc đắt giá (Audio Ownership)' })),
        el('label', {
          class: 'recap-chk',
          title: 'Dùng Demucs MLX tách & xóa hoàn toàn nhạc phim gốc (nguyên nhân số 1 gây Content ID), chỉ giữ vocal gốc và ghép BGM CC0 (-30 LUFS).',
        }, chkRemoveMusic, el('span', { text: '🎵 Xóa nhạc phim gốc (Demucs) + BGM CC0' })),
        el('label', {
          class: 'recap-chk',
          title: 'Tự động phát hiện tên nhân vật / tên phim gốc rồi bịa biệt danh tiếng Việt nhất quán (VD: Anh Hùng, Tiểu Mỹ, Lão Hắc) để tránh trùng từ khóa IP bản quyền và kể chuyện gần gũi hơn!',
        }, chkAlias, el('span', { text: '🎭 Tự động bịa / đổi tên nhân vật tránh bản quyền' })),
        el('label', {
          class: 'recap-chk',
          title: 'Chèn hiệu ứng âm thanh nhẹ (whoosh/slam/ding/pop) ở điểm Hook, Plot Twist và Chốt điểm.',
        }, chkSfx, el('span', { text: '🔊 Chèn hiệu ứng SFX nhấn nhịp (Hook / Twist / Chấm điểm)' })),
      ),
      el('div', { class: 'recap-select-grid' },
        el('label', {}, el('span', { text: 'Chế độ AI viết' }), genModeSel),
        el('label', {}, el('span', { text: 'Micro-cut tối đa' }), maxClipSel),
        el('label', {}, el('span', { text: 'Khung hình' }), aspectSel),
        el('label', {}, el('span', { text: 'Phụ đề' }), subSel),
        el('label', {}, el('span', { text: 'Font phụ đề Việt' }), fontSel),
        el('label', {}, el('span', { text: 'Giọng review' }), wrapVoiceSelectWithPlay(voiceSel, () => {
          const [eng, ...rest] = voiceSel.value.split(':');
          return { language: cfg.targetLang, ttsEngine: eng === 'vieneu' ? 'vieneu' : 'edge', voice: rest.join(':') };
        })),
        el('label', {}, el('span', { text: en ? 'Background Music (BGM)' : 'Nhạc nền (BGM CC0)' }), bgmSel),
      ),
    );

    // --- Section D: Live Monetization Readiness Evaluator ---
    function renderMonetizationBox() {
      const m = evaluateLiveMonetization(cfg);
      monBox.innerHTML = '';
      const optBtn = el('button', {
        type: 'button',
        class: 'btn btn-sm recap-opt-btn',
        text: '🛡️ Tự tối ưu cho Kiếm Tiền (YPP Safe)',
        title: 'Tự động chỉnh Bình luận 65%, bật Demucs xóa nhạc gốc, khóa cắt <= 4.0s, bật bịa tên nhân vật & phụ đề clean_pill.',
        onclick: () => {
          if (cfg.commentaryRatio < 60) cfg.commentaryRatio = 65;
          if (cfg.style === 'story_recap') cfg.style = 'review_critique';
          cfg.removeOriginalMusic = true;
          cfg.maxContinuousClipSec = 4.0;
          cfg.aliasCharacters = true;
          if (cfg.subMode === 'none') cfg.subMode = 'clean_pill';
          chkRemoveMusic.checked = true;
          chkAlias.checked = true;
          maxClipSel.value = '4';
          subSel.value = cfg.subMode;
          for (const b of styleRow.querySelectorAll('button')) b.classList.toggle('active', b.dataset.style === cfg.style);
          updateStyleTip(cfg.style);
          updateRatioLabel();
          refreshLiveMetrics();
          toast('Đã tối ưu cấu hình sang chuẩn YPP Safe!');
        },
      });

      const makeCard = (title, verdict) =>
        el('div', { class: `recap-mon-card mon-${verdict.status}` },
          el('div', { class: 'recap-mon-title', text: `${statusDot(verdict.status)} ${title}` }),
          el('div', { class: 'recap-mon-label', text: verdict.label }),
          el('ul', { class: 'recap-mon-list' }, ...verdict.reasons.map((r) => el('li', { text: r }))),
        );

      monBox.append(
        el('div', { class: 'recap-mon-head' },
          el('strong', { text: `💰 Đánh giá Khả năng Bật Kiếm Tiền Live (Điểm YPP: ${m.score}/100)` }),
          optBtn,
        ),
        el('div', { class: 'recap-mon-grid' },
          makeCard('YouTube YPP', m.youtubeYpp),
          makeCard('TikTok Creator Rewards', m.tiktokRewards),
          makeCard('Facebook Reels / Watch', m.facebookWatch),
        ),
      );
    }

    refreshLiveMetrics();

    // --- Step 2: Generate Script + Character Aliases + Storyboard ---
    const genRow = el('div', { class: 'recap-row' });
    const genBtn = el('button', {
      type: 'button',
      class: `btn btn-sm${proj.beats.length ? '' : ' primary'}`,
      text: proj.beats.length ? '🔄 2. Tạo lại kịch bản Review (AI)' : '✨ 2. AI Viết kịch bản Review & Bảng Storyboard',
      onclick: async () => {
        const opId = `recap-gen-${Date.now()}`;
        try {
          const out = await runTrackedStep({
            btn: genBtn,
            busyText: 'AI đang viết kịch bản…',
            progWrap,
            title: 'AI đang viết kịch bản Review & Storyboard',
            detail: proj.title || item.id,
            opId,
            fn: () =>
              fetch('/api/recap/generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ itemId: item.id, project: proj, opId }),
              }).then((r) => r.json()),
          });
          if (out.fallbackCopy && out.promptText) {
            await navigator.clipboard?.writeText(out.promptText).catch(() => {});
            toast(out.error || 'Đã sao chép lệnh tạo kịch bản — dán vào chat Antigravity!');
            return;
          }
          if (!out.ok) throw new Error(out.error || 'Lỗi tạo kịch bản');
          state.project = out.project;
          state.errors = out.errors ?? [];
          toast(`Đã tạo xong kịch bản ${out.project.beats.length} đoạn (${out.engine})!`);
          if (manageMode) await ctx.onSaved?.(out.project);
          else window.dispatchEvent(new CustomEvent('studio:episodes-changed'));
          render();
        } catch (err) {
          toast(`Lỗi: ${err.message}`, 'error');
        }
      },
    });

    const saveBtn = el('button', {
      type: 'button',
      class: 'btn btn-sm',
      text: '💾 Lưu cấu hình & Storyboard',
      onclick: async () => {
        const res = await fetch('/api/recap/project', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ itemId: item.id, project: proj }),
        }).then((r) => r.json());
        if (res.ok) {
          state.project = res.project;
          state.errors = res.errors ?? [];
          toast('Đã lưu dự án Review!');
          if (manageMode) await ctx.onSaved?.(res.project);
          else window.dispatchEvent(new CustomEvent('studio:episodes-changed'));
          render();
        } else {
          toast(`Lỗi lưu: ${res.error}`, 'error');
        }
      },
    });

    const reloadBtn = el('button', {
      type: 'button',
      class: 'btn btn-sm',
      text: '↻ Tải lại',
      onclick: () => load(),
    });

    const polishBtn = proj.beats?.length
      ? el('button', {
          type: 'button',
          class: 'btn btn-sm',
          text: '✨ Chuốt lại văn (Reflection)',
          title: 'Biên tập viên bản xứ đọc lại toàn bộ lời bình, diệt văn AI & làm mượt câu văn (0 token trên Gemini Web)',
          onclick: async () => {
            const opId = `recap-pol-${Date.now()}`;
            try {
              const out = await runTrackedStep({
                btn: polishBtn,
                busyText: 'Đang chuốt mượt lời bình…',
                progWrap,
                title: 'Biên tập viên bản xứ chuốt mượt kịch bản',
                detail: proj.title || item.id,
                opId,
                fn: () =>
                  fetch('/api/recap/polish', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ itemId: item.id, project: proj, opId }),
                  }).then((r) => r.json()),
              });
              if (!out.ok) throw new Error(out.error || 'Lỗi chuốt văn');
              state.project = out.project;
              state.errors = out.errors ?? [];
              toast(`Đã chuốt mượt ${out.fixedCount || 0} đoạn lời bình!`);
              if (manageMode) await ctx.onSaved?.(out.project);
              render();
            } catch (err) {
              toast(`Lỗi: ${err.message}`, 'error');
            }
          },
        })
      : null;

    const resolveClipsBtn = proj.beats?.length
      ? el('button', {
          type: 'button',
          class: 'btn btn-sm',
          text: '🧩 Tự ghép Multi-Clip (0 token)',
          title: 'Chạy bộ ghép cảnh Local & Linter (snap sceneCuts, né quảng cáo, không cắt cụt thoại gốc — 0 token)',
          onclick: async () => {
            const out = await fetch('/api/recap/resolve-clips', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ itemId: item.id, project: proj }),
            }).then((r) => r.json());
            if (!out.ok) {
              toast(`Lỗi ghép cảnh: ${out.error}`, 'error');
              return;
            }
            state.project = out.project;
            state.errors = out.errors ?? [];
            toast(`Đã ghép chuẩn ${out.report?.multiClipBeatsCount || 0} đoạn Multi-Clip & snap ${out.report?.dialogueSnappedCount || 0} câu thoại gốc!`);
            render();
          },
        })
      : null;

    genRow.append(...[genBtn, polishBtn, resolveClipsBtn, saveBtn, reloadBtn].filter(Boolean));

    body.append(durSection, styleSection, guardSection, monBox, genRow);

    // --- Story Bible, Auto-Skipped Ads & Linter Stats (v2) ---
    if (proj.storyBible || proj.linterReport) {
      const GENRE_LABELS = {
        movie_drama: '🎬 Phim điện ảnh / Phim bộ',
        anime_donghua: '🎌 Anime / Hoạt hình',
        food_travel_vlog: '🍜 Vlog Ẩm thực / Du lịch',
        documentary_knowledge: '📚 Tài liệu / Kiến thức',
        tech_product: '📱 Công nghệ / Sản phẩm',
        comedy_skit: '🎭 Tiểu phẩm / Hài',
        general: '🎥 Nội dung tổng hợp',
      };
      const sb = proj.storyBible;
      const lr = proj.linterReport;
      const gs = proj.lastGenStats;
      const bibleDet = el('details', { class: 'recap-bible-box', open: 'open' });
      bibleDet.append(
        el('summary', {},
          el('span', { text: '📖 Bản đồ Nội dung (Story Bible v2 · Lọc Quảng cáo · Linter)' }),
          sb?.sourceGenre
            ? el('span', { class: 'recap-genre-pill', text: GENRE_LABELS[sb.sourceGenre] || sb.sourceGenre })
            : null,
          sb?.adRanges?.length
            ? el('span', { class: 'recap-ad-pill', text: `🚫 Đã loại ${sb.adRanges.length} vùng QC` })
            : null,
        ),
      );
      const grid = el('div', { class: 'recap-bible-grid' });
      if (sb?.premise) {
        grid.append(el('div', {}, el('strong', { text: '🎯 Cốt lõi: ' }), el('span', { text: sb.premise })));
      }
      if (sb?.storyArc) {
        grid.append(el('div', {}, el('strong', { text: '🗺️ Mạch truyện: ' }), el('span', { text: sb.storyArc })));
      }
      if (sb?.adRanges?.length) {
        grid.append(
          el('div', { class: 'recap-bible-row' },
            el('strong', { text: '🚫 Vùng QC đã khóa cắt:' }),
            ...sb.adRanges.map((a) =>
              el('span', {
                class: 'recap-ad-pill',
                text: `${fmtSec(a.start)}–${fmtSec(a.end)}${a.brand ? ` (${a.brand})` : ''}`,
              }),
            ),
          ),
        );
      }
      if (sb?.verifiedFacts?.length) {
        grid.append(
          el('div', { class: 'recap-bible-row' },
            el('strong', { text: '✅ Sự kiện/Tên riêng đã chuẩn hóa (OCR+ASR):' }),
            ...sb.verifiedFacts.slice(0, 8).map((f) => el('span', { class: 'recap-fact-pill', text: f })),
          ),
        );
      }
      if (sb?.ratingBreakdown?.length) {
        grid.append(
          el('div', { class: 'recap-bible-row' },
            el('strong', { text: '⭐ Chi tiết điểm:' }),
            ...sb.ratingBreakdown.map((r) => el('span', { class: 'recap-genre-pill', text: `${r.label}: ${r.score}` })),
          ),
        );
      }
      const miniParts = [];
      if (gs) {
        miniParts.push(`AI: ${gs.engine === 'gemini_web' ? 'Gemini Web (0 token)' : `${gs.model || 'Gemini API'} (${gs.tokensUsed ? `${gs.tokensUsed.toLocaleString()} tokens` : 'API'})`}`);
        miniParts.push(`Chế độ: ${gs.mode === 'fast' ? 'Nhanh 1 lượt' : 'Pro 2 lượt'}`);
        if (typeof gs.reflectionFixes === 'number') miniParts.push(`Chuốt văn: ${gs.reflectionFixes} đoạn`);
      }
      if (lr) {
        miniParts.push(`Số từ: ${lr.totalWords}/${lr.targetWords} (~${fmtSec(lr.estimatedDurationSec)})`);
        miniParts.push(`Multi-clip: ${lr.multiClipBeatsCount} đoạn`);
        miniParts.push(`Snap thoại gốc: ${lr.dialogueSnappedCount}`);
      }
      if (miniParts.length) {
        grid.append(el('div', { class: 'recap-stats-mini' }, ...miniParts.map((t) => el('span', { text: `• ${t}` }))));
      }
      bibleDet.append(grid);
      body.append(bibleDet);
    }

    // Character Aliases Table (when generated or aliasCharacters is ON)
    if (proj.characterAliases?.length || cfg.aliasCharacters) {
      const aliasWrap = el('details', { class: 'recap-details', open: proj.characterAliases?.length ? 'open' : undefined });
      aliasWrap.append(
        el('summary', {
          text: `🎭 Bảng Đổi Tên Nhân Vật Tránh Bản Quyền (${proj.characterAliases?.length || 0} tên)`,
        }),
      );
      const aliasList = el('div', { class: 'recap-alias-list' });
      if (!Array.isArray(proj.characterAliases)) proj.characterAliases = [];
      const rows = proj.characterAliases;
      if (!rows.length) {
        aliasList.append(el('p', { class: 'muted', text: 'Bấm "2. AI Viết kịch bản Review" để AI tự phát hiện tên gốc hoặc bấm "+ Thêm nhân vật" bên dưới.' }));
      } else {
        rows.forEach((a, aIdx) => {
          const origIn = el('input', { type: 'text', value: a.original || '', placeholder: 'Tên gốc' });
          const aliIn = el('input', { type: 'text', value: a.alias || '', placeholder: 'Tên đã bịa' });
          const roleIn = el('input', { type: 'text', value: a.role || '', placeholder: 'Vai trò (tuỳ chọn)', class: 'recap-alias-role' });
          origIn.addEventListener('change', () => { a.original = origIn.value; });
          aliIn.addEventListener('change', () => { a.alias = aliIn.value; });
          roleIn.addEventListener('change', () => { a.role = roleIn.value; });
          const delAliasBtn = el('button', {
            type: 'button',
            class: 'btn btn-sm recap-del-btn',
            text: '✕',
            title: 'Xóa nhân vật này',
            onclick: () => {
              proj.characterAliases.splice(aIdx, 1);
              render();
            },
          });
          aliasList.append(
            el('div', { class: 'recap-alias-row' },
              origIn,
              el('span', { text: '→' }),
              aliIn,
              roleIn,
              delAliasBtn,
            ),
          );
        });
      }
      aliasList.append(
        el('button', {
          type: 'button',
          class: 'btn btn-sm',
          style: 'align-self:flex-start',
          text: en ? '+ Add Character Alias' : '+ Thêm nhân vật',
          onclick: () => {
            proj.characterAliases.push({ original: '', alias: '', role: '' });
            render();
          },
        }),
      );
      aliasWrap.append(aliasList);
      body.append(aliasWrap);
    }

    // Storyboard Editor
    if (!Array.isArray(proj.beats)) proj.beats = [];
    {
      const sbWrap = el('div', { class: 'recap-section' });
      const titleIn = el('input', { type: 'text', value: proj.title || '', class: 'recap-title-in', placeholder: 'Tiêu đề tập review…' });
      titleIn.addEventListener('change', () => { proj.title = titleIn.value; });

      const hookIn = el('input', {
        type: 'text',
        value: proj.hookTitle || proj.translatedTitle || '',
        class: 'recap-meta-in',
        placeholder: en ? 'Opening Title Banner (shown at 0–4.5s)…' : 'Tiêu đề mở màn đầu video (0–4.5s — giúp người xem nắm ngay nội dung)…',
      });
      if (!proj.hookTitle && proj.translatedTitle) proj.hookTitle = proj.translatedTitle;
      hookIn.addEventListener('change', () => { proj.hookTitle = hookIn.value; });

      const chkShowOpening = el('input', { type: 'checkbox' });
      chkShowOpening.checked = proj.showOpeningTitle !== false;
      chkShowOpening.addEventListener('change', () => { proj.showOpeningTitle = chkShowOpening.checked; });

      const useTrTitleBtn = proj.translatedTitle
        ? el('button', {
            type: 'button',
            class: 'btn btn-sm',
            title: proj.translatedTitle,
            text: en ? '📋 Use Translated Title' : '📋 Lấy Title dịch',
            onclick: () => {
              proj.hookTitle = proj.translatedTitle;
              hookIn.value = proj.translatedTitle;
            },
          })
        : null;

      const ratingIn = el('input', { type: 'text', value: proj.ratingScore || '', class: 'recap-meta-in recap-rating-in', placeholder: en ? 'Rating (e.g. 8.5/10)' : 'Chấm điểm (VD: 8.5/10)' });
      ratingIn.addEventListener('change', () => { proj.ratingScore = ratingIn.value; });

      const addBeatBtn = el('button', {
        type: 'button',
        class: 'btn btn-sm',
        text: en ? '+ Add Beat' : '+ Thêm đoạn',
        onclick: () => {
          const lastEnd = proj.beats.length ? Number(proj.beats[proj.beats.length - 1].clipEnd) || 0 : 0;
          const nextStart = Number(Math.min(Math.max(0, (fus.durationSec || 600) - 3), lastEnd + 1).toFixed(1));
          const nextEnd = Number(Math.min(fus.durationSec || nextStart + 3.5, nextStart + 3.5).toFixed(1));
          proj.beats.push({
            id: proj.beats.length + 1,
            clipStart: nextStart,
            clipEnd: Math.max(nextStart + 1, nextEnd),
            audioOwner: 'narration',
            narrationText: '',
            commentaryNote: '',
            speed: 1,
          });
          state.beatsOpen = true;
          render();
        },
      });

      sbWrap.append(
        el('div', { class: 'recap-sec-head' },
          el('strong', { text: `🎬 Tiêu đề & Thông tin Storyboard (${proj.beats.length} đoạn)` }),
          addBeatBtn,
        ),
        titleIn,
        el('div', { class: 'recap-meta-row' }, hookIn, useTrTitleBtn, ratingIn),
        el('label', { class: 'recap-chk' },
          chkShowOpening,
          el('span', { text: en ? '🎬 Show Opening Title Banner at start of video (0–4.5s)' : '🎬 Ghép Title mở màn ở đầu video (0–4.5s để người xem hiểu ngay chủ đề)' }),
        ),
      );

      const list = el('div', { class: 'recap-beats-list' });
      proj.beats.forEach((b, idx) => {
        const startIn = el('input', { type: 'number', step: '0.1', value: String(b.clipStart), class: 'recap-num-in' });
        const endIn = el('input', { type: 'number', step: '0.1', value: String(b.clipEnd), class: 'recap-num-in' });
        startIn.addEventListener('change', () => {
          b.clipStart = Number(startIn.value) || 0;
          b.clips = [{ start: b.clipStart, end: Math.max(b.clipStart + 0.8, b.clipEnd) }];
        });
        endIn.addEventListener('change', () => {
          b.clipEnd = Number(endIn.value) || b.clipStart + 3;
          b.clips = [{ start: b.clipStart, end: Math.max(b.clipStart + 0.8, b.clipEnd) }];
        });

        const ownerSel = el('select', { class: 'recap-owner-sel' },
          el('option', { value: 'narration', text: '🎙️ Lời bình' }),
          el('option', { value: 'original_dialogue', text: '🗣️ Thoại gốc' }),
          el('option', { value: 'action_sound', text: '💥 Hành động' }),
        );
        ownerSel.value = b.audioOwner || 'narration';
        ownerSel.addEventListener('change', () => {
          b.audioOwner = ownerSel.value;
          render();
        });

        const noteIn = el('input', {
          type: 'text',
          value: b.commentaryNote || '',
          class: 'recap-note-in',
          placeholder: en ? 'Beat note…' : 'Ghi chú ý đồ…',
        });
        noteIn.addEventListener('input', () => { b.commentaryNote = noteIn.value; });

        const textIn = el('textarea', {
          rows: '2',
          class: 'recap-beat-txt',
          placeholder: b.audioOwner === 'narration' ? 'Lời bình / tóm tắt của giọng đọc…' : 'Phụ đề dịch cho câu thoại gốc…',
        });
        textIn.value = b.audioOwner === 'narration' ? (b.narrationText || '') : (b.originalQuote || '');
        textIn.addEventListener('input', () => {
          if (b.audioOwner === 'narration') b.narrationText = textIn.value;
          else b.originalQuote = textIn.value;
        });

        const delBtn = el('button', {
          type: 'button',
          class: 'btn btn-sm recap-del-btn',
          text: '✕',
          title: 'Xóa đoạn này',
          onclick: () => {
            proj.beats.splice(idx, 1);
            render();
          },
        });

        const sfxSel = el('select', { class: 'recap-owner-sel', title: 'Hiệu ứng âm thanh đầu đoạn' },
          ...[
            ['none', '🔇 SFX'],
            ['whoosh', '💨 Whoosh'],
            ['slam', '💥 Slam'],
            ['ding', '🔔 Ding'],
            ['pop', '✨ Pop'],
          ].map(([v, l]) => el('option', { value: v, text: l })),
        );
        sfxSel.value = b.sfxCue || 'none';
        sfxSel.addEventListener('change', () => { b.sfxCue = sfxSel.value; });

        const multiClipTag =
          Array.isArray(b.clips) && b.clips.length > 1
            ? el('span', {
                class: 'recap-multiclip-tag',
                title: b.clips.map((c) => `${c.start}–${c.end}s`).join(' | '),
                text: `🎞️ ${b.clips.length} shots`,
              })
            : null;

        const actTag = b.act ? el('span', { class: 'recap-act-tag', text: b.act }) : null;

        list.append(
          el('div', { class: `recap-beat-card owner-${b.audioOwner}` },
            el('div', { class: 'recap-beat-meta' },
              el('strong', { text: `#${idx + 1}` }),
              actTag,
              el('span', { class: 'muted', text: 'Cắt:' }),
              startIn,
              el('span', { text: '–' }),
              endIn,
              el('span', { class: 'muted', text: 's' }),
              multiClipTag,
              ownerSel,
              sfxSel,
              noteIn,
              delBtn,
            ),
            textIn,
          ),
        );
      });
      const defaultBeatsOpen =
        state.beatsOpen !== null ? state.beatsOpen : !state.hasFinal || proj.beats.length <= 12;
      const multiCount = proj.beats.filter((b) => Array.isArray(b.clips) && b.clips.length > 1).length;
      const beatsDet = el(
        'details',
        { class: 'recap-details', ...(defaultBeatsOpen ? { open: '' } : {}) },
        el('summary', {
          text: en
            ? `✏️ Manual Storyboard Beats Editor (${proj.beats.length} beats${multiCount ? ` · 🎞️ ${multiCount} multi-clip` : ''})`
            : `✏️ Sửa tay từng đoạn Storyboard (${proj.beats.length} đoạn${multiCount ? ` · 🎞️ ${multiCount} multi-clip` : ''})`,
        }),
        list,
      );
      beatsDet.addEventListener('toggle', () => { state.beatsOpen = beatsDet.open; });
      sbWrap.append(beatsDet);
      body.append(sbWrap);

      if (proj.beats.length > 0) {
        // --- Step 3: Render ---
        const versions = Array.isArray(state.versions) ? state.versions : [];
        const externalVer = typeof ctx.getSelectedVersion === 'function' ? ctx.getSelectedVersion() : null;
        if (externalVer && versions.some((v) => v.filename === externalVer)) {
          state.selectedVersion = externalVer;
        } else if (!state.selectedVersion || !versions.some((v) => v.filename === state.selectedVersion)) {
          state.selectedVersion = versions[0]?.filename || 'final.mp4';
        }
        const renderRow = el('div', { class: 'recap-row recap-render-row' });
        const runRecapRender = async (btnEl, { newVersion = false } = {}) => {
          const opId = `recap-ren-${Date.now()}`;
          try {
            let queuedJobId = null;
            await runTrackedStep({
              btn: btnEl,
              busyText: 'Đang đưa vào hàng đợi…',
              progWrap,
              title: newVersion ? 'Render bản mới Review & Tóm tắt (0 token)' : 'Render Video Review & Tóm tắt (0 token)',
              detail: proj.title || item.id,
              opId,
              fn: async () => {
                const targetOut = (typeof ctx.getSelectedVersion === 'function' ? ctx.getSelectedVersion() : null) || state.selectedVersion;
                const payload = { itemId: item.id, project: proj, opId, newVersion };
                if (!newVersion && state.hasFinal && targetOut) {
                  payload.outFile = targetOut;
                }
                const out = await fetch('/api/recap/render', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(payload),
                }).then((r) => r.json());
                if (!out.ok) throw new Error(out.error || 'Lỗi khởi chạy render');
                if (out.queued && out.jobId) {
                  queuedJobId = out.jobId;
                  toast('🚀 Đã đưa video Review vào Hàng đợi đa luồng — bạn có thể làm tiếp video khác!', 'ok', {
                    actionLabel: '⚡ Xem tiến trình',
                    onAction: () => window.dispatchEvent(new CustomEvent('studio:open-queue', { detail: { jobId: out.jobId } })),
                  });
                  return;
                }
                await new Promise((resolveDone, rejectDone) => {
                  const iv = setInterval(async () => {
                    const p = await fetch(`/api/progress?id=${encodeURIComponent(opId)}`).then((r) => r.json()).catch(() => null);
                    const st = p?.progress?.status;
                    if (st === 'done') {
                      clearInterval(iv);
                      resolveDone(st);
                    } else if (st === 'error') {
                      clearInterval(iv);
                      rejectDone(new Error(p?.progress?.message || 'Render lỗi'));
                    }
                  }, 1200);
                });
              },
            });
            if (queuedJobId) return;
            if (newVersion) state.selectedVersion = null;
            toast(
              newVersion
                ? 'Đã render bản mới video Review thành công!'
                : manageMode
                  ? 'Đã render lại video Review thành công!'
                  : 'Đã render xong video Review! Mở Tab 3 để xem & tải về.',
            );
            if (manageMode) await ctx.onRendered?.({ newVersion });
            else window.dispatchEvent(new CustomEvent('studio:episodes-changed'));
            await load();
          } catch (err) {
            toast(`Lỗi render: ${err.message}`, 'error');
          }
        };

        const renderBtn = el('button', {
          type: 'button',
          class: 'btn btn-sm primary',
          text: state.hasFinal
            ? `🎬 Lưu & Render đè (${state.selectedVersion})`
            : manageMode
              ? '🎬 Lưu & Render Video (0 token · -14 LUFS)'
              : '🎬 3. Render Video Review & Tóm tắt (0 token · -14 LUFS)',
          onclick: () => runRecapRender(renderBtn, { newVersion: false }),
        });
        renderRow.append(renderBtn);

        if (state.hasFinal) {
          const newVerBtn = el('button', {
            type: 'button',
            class: 'btn btn-sm',
            text: '➕ Render bản mới',
            title: 'Tạo version mới (v2, v3…) không ghi đè bản cũ',
            onclick: () => runRecapRender(newVerBtn, { newVersion: true }),
          });
          renderRow.append(newVerBtn);
        }

        if (state.hasFinal && !manageMode) {
          renderRow.append(
            el('button', {
              type: 'button',
              class: 'btn btn-sm',
              text: '▶️ Xem thành phẩm ở Tab 3 →',
              onclick: () => ctx.onSwitchTab?.('#tab-manage'),
            }),
          );
        }
        body.append(renderRow);

        if (state.hasFinal && versions.length > 0 && !manageMode) {
          const activeFile = state.selectedVersion || versions[0].filename;
          const verBar = el('div', { class: 'video-ver-bar' });
          const verLabel = el('strong', {
            class: 'dub-h',
            text: `✅ Video đã xuất (${versions.length > 1 ? `${versions.length} phiên bản` : activeFile})`,
          });
          const pillsWrap = el('div', { class: 'video-ver-pills' });
          versions.forEach((v) => {
            const pill = el('button', {
              type: 'button',
              class: `ver-pill${v.filename === activeFile ? ' is-active' : ''}`,
              text: v.filename,
              title: `${v.filename} · ${(v.sizeBytes / (1024 * 1024)).toFixed(1)} MB`,
              onclick: () => {
                state.selectedVersion = v.filename;
                render();
              },
            });
            pillsWrap.append(pill);
          });
          const renameBtn = el('button', {
            type: 'button',
            class: 'btn btn-sm ver-rename-btn',
            text: '✏️ Đổi tên',
            onclick: async () => {
              const curStem = activeFile.replace(/\.mp4$/i, '');
              const nextName = window.prompt(`Đổi tên bản "${activeFile}" (không cần gõ .mp4):`, curStem);
              if (!nextName || nextName.trim() === curStem) return;
              const out = await fetch(`/api/episodes/${encodeURIComponent(state.recapId)}/versions/rename`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ from: activeFile, to: nextName.trim() }),
              }).then((r) => r.json());
              if (!out.ok) {
                toast(out.error || 'Đổi tên thất bại', 'error');
                return;
              }
              state.selectedVersion = out.filename;
              toast(`Đã đổi tên thành ${out.filename}`);
              window.dispatchEvent(new CustomEvent('studio:episodes-changed'));
              await load();
            },
          });
          verBar.append(verLabel, pillsWrap, renameBtn);
          body.append(
            el('div', { class: 'dub-final-box' },
              verBar,
              el('video', {
                controls: '',
                preload: 'metadata',
                class: 'dub-video',
                src: `/media/output/${encodeURIComponent(state.recapId)}/${encodeURIComponent(activeFile)}?t=${Date.now()}`,
              }),
            ),
          );
        }
      }
    }
  }

  load();
}
