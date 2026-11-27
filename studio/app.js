import {
  applyStaticI18n,
  getActionButtons,
  getDurationPresets,
  getEngineLabel,
  getProviderInfo,
  getSamples,
  getTemplateInfo,
  getThemeInfo,
  getTransitionLabels,
  getUiLang,
  onUiLangChange,
  setUiLang,
  t,
} from '/i18n.js';

const $ = (sel, root = document) => root.querySelector(sel);

const TEMPLATE_INFO = {
  hook_stat: ['Số nổi bật mở đầu', 'Con số lớn đếm lên trong vòng tròn'],
  bar_chart: ['Biểu đồ cột so sánh', 'Cột mọc lên, có đường mốc'],
  line_chart: ['Đường tăng trưởng', 'Đường vẽ dần, ghim các mốc'],
  comparison_split: ['Đối chiếu hai bên', 'Hai thẻ và nhãn VS'],
  timeline_steps: ['Lộ trình từng bước', 'Các bước sáng lên lần lượt'],
  news_card: ['Thẻ bản tin', 'Đoạn chính được gạch nổi bật'],
  pie_donut: ['Biểu đồ tròn tỷ trọng', 'Cung tròn quét ra, có chú giải'],
  takeaway_cta: ['Công thức chốt', 'Công thức và các ý cần nhớ'],
};

const THEME_INFO = {
  editorial_dark: ['Tối biên tập', ['#080d18', '#f59e0b', '#10b981']],
  clean_finance: ['Sáng tài chính', ['#f7f5ef', '#1d4ed8', '#059669']],
  cyber_terminal: ['Terminal xanh', ['#040c14', '#06b6d4', '#22c55e']],
  newsroom_crimson: ['Bản tin đỏ', ['#0f1117', '#ef4444', '#f59e0b']],
  emerald_wealth: ['Ngọc lục bảo', ['#051611', '#eab308', '#34d399']],
};

const TRANSITION_LABEL = { slide_up: 'Trượt lên', zoom_in: 'Phóng vào', fade: 'Mờ dần', wipe: 'Quét ngang', none: 'Không có' };

const SAMPLES = {
  hook_stat: { template: 'hook_stat', kicker: 'CON SỐ NÓNG', headline: 'Lạm phát ăn mòn sức mua nhanh hơn bạn nghĩ', metric: { from: 0, to: 42, suffix: '%', label: 'Sức mua mất sau 10 năm' }, badge: '+4,2% mỗi năm', series: [100, 94, 88, 81, 75, 67, 58], footerNote: 'Giữ tiền mặt đứng yên là mất giá mỗi ngày.' },
  bar_chart: { template: 'bar_chart', kicker: 'SO SÁNH KÊNH ĐẦU TƯ', headline: '100 triệu sau 10 năm thành bao nhiêu?', unit: 'tr', bars: [{ label: 'Tiền mặt', value: 65 }, { label: 'Tiết kiệm', value: 162 }, { label: 'Trái phiếu', value: 215 }, { label: 'Cổ phiếu', value: 310, highlight: true }], benchmark: { value: 100, label: 'Vốn gốc 100tr' }, footerNote: 'Chênh lệch gần 5 lần.' },
  line_chart: { template: 'line_chart', kicker: 'LÃI KÉP', headline: 'Đường cong tăng trưởng theo thời gian', unit: 'tr', badge: 'Lãi 12% mỗi năm', points: [{ label: 'Năm 0', value: 100, milestone: true, note: '100tr' }, { label: 'Năm 6', value: 200 }, { label: 'Năm 12', value: 400, milestone: true, note: '400tr' }, { label: 'Năm 18', value: 800, milestone: true, note: '800tr' }], footerNote: 'Những năm cuối tạo ra phần lớn lợi nhuận.' },
  comparison_split: { template: 'comparison_split', kicker: 'HAI LỰA CHỌN', headline: 'Bắt đầu tuổi 25 hay đợi tới 35?', left: { tag: 'Bắt đầu sớm', title: 'Đầu tư từ tuổi 25', value: '3,2 tỷ', subtext: 'Góp 3 triệu mỗi tháng trong 10 năm', tone: 'positive' }, right: { tag: 'Bắt đầu muộn', title: 'Đầu tư từ tuổi 35', value: '1,9 tỷ', subtext: 'Góp 3 triệu mỗi tháng suốt 25 năm', tone: 'negative' }, delta: 'Đi trước 10 năm lời hơn 1,3 tỷ' },
  timeline_steps: { template: 'timeline_steps', kicker: 'QUY TRÌNH 3 BƯỚC', headline: '3 bước khóa chặt dòng tiền', steps: [{ stepLabel: 'B1', title: 'Quỹ khẩn cấp 6 tháng', detail: 'Tách riêng tài khoản thanh khoản cao' }, { stepLabel: 'B2', title: 'Tự động trích 20% thu nhập', detail: 'Chuyển ngay đầu tháng', highlight: true }, { stepLabel: 'B3', title: 'Tái đầu tư cổ tức', detail: 'Không rút lãi non trong 5 năm' }], footerNote: 'Kỷ luật tự động thắng cảm xúc.' },
  news_card: { template: 'news_card', kicker: 'DỮ LIỆU VĨ MÔ', headline: 'Vì sao dòng tiền quay lại tài sản thực?', source: 'BẢN TIN THỊ TRƯỜNG', date: 'Q4 / 2026', highlightText: 'Hơn 68% quỹ tổ chức tăng tỷ trọng tài sản tạo dòng tiền.', quote: 'Không ai giàu lên nhờ giữ tiền mất giá.', badge: 'Báo cáo dòng vốn mới nhất' },
  pie_donut: { template: 'pie_donut', kicker: 'PHÂN BỔ DANH MỤC', headline: 'Quy tắc cân bằng 50/30/20', centerValue: '100%', centerLabel: 'Thu nhập tháng', slices: [{ label: 'Thiết yếu', value: 50, highlight: true }, { label: 'Tự do cá nhân', value: 30 }, { label: 'Đầu tư dài hạn', value: 20 }], footerNote: 'Chia rõ từng giỏ để không vung tay quá trán.' },
  takeaway_cta: { template: 'takeaway_cta', kicker: 'TỔNG KẾT', headline: 'Công thức nhân đôi tài sản', formula: '72 ÷ Lãi suất (%) = Số năm nhân đôi', bullets: ['Lãi 6% mất 12 năm', 'Lãi 12% chỉ mất 6 năm', 'Lưu lại để kiểm tra mọi kèo'], cta: 'Theo dõi để xem phần tiếp' },
};

const STARTERS = {
  auto: ['Bí mật tâm lý giá 99k khiến bạn mua nhiều hơn', 'Vì sao đường băng sân bay không bao giờ thẳng tắp hoàn toàn', 'Cách người Nhật tiết kiệm tiền mà không thấy thiếu thốn'],
  'hyperframes-remotion': ['Vì sao lạm phát làm tiền tiết kiệm mất giá', 'Quy tắc 72: nhân đôi tiền trong 3 giây', 'So sánh lãi suất ngân hàng và trái phiếu'],
  'threejs-2d3d': ['Một nghịch lý thống kê đời thường', 'Câu chuyện hiệu ứng ngược trong kinh doanh', 'Vì sao thiết kế quen thuộc lại tồn tại'],
  'ai-video': ['Tại sao thành phố dưới biển sâu sẽ trông như thế nào vào năm 2090', 'Hành trình 1 giọt nước từ đại dương đến đám mây trong 60 giây', 'Nếu Trái Đất ngừng quay trong 5 giây điều gì xảy ra'],
};

const STARTERS_EN = {
  auto: ['Why 99 cents psychology makes you spend more', 'Why airport runways are never perfectly straight', 'The Cobra Effect: when fixing a problem makes it worse'],
  'hyperframes-remotion': ['Why a 2% annual fee eats 40% of your retirement', 'The Rule of 72: double your money in 3 seconds', 'Compound interest vs inflation over 20 years'],
  'threejs-2d3d': ['A counterintuitive everyday statistics paradox', 'Why a tiny design change doubled waiting room satisfaction', 'The unintended consequence that backfired on a whole town'],
  'ai-video': ['What a deep-ocean city could look like in 2090', 'The 60-second journey of one raindrop from ocean to cloud', 'What happens if Earth stops spinning for 5 seconds'],
};

const PROVIDER_INFO = {
  'google-flow': ['Google Flow Credit', 'Tạo clip trên labs.google/fx/tools/flow bằng credit có sẵn, import 1-click về ghép audio', '0 USD API · Khuyên dùng'],
  'veo-api': ['Google Veo 3.1 API', 'Gọi trực tiếp Gemini API (predictLongRunning) bằng GEMINI_API_KEY', 'Tính phí theo giây'],
  'kling-api': ['Kling AI API', 'Gọi Kling REST API qua KLING_ACCESS_KEY / SECRET_KEY', 'Tính phí theo giây'],
  mock: ['Mock Test (0đ)', 'Sinh clip thử nghiệm nội bộ bằng FFmpeg để test timeline & phụ đề', '0 đồng · test nhanh'],
};

const FLOW_TIER_LABELS = {
  veo3_fast: 'Veo 3.1 Fast (20 cr Pro / 10 cr Ultra)',
  veo3_quality: 'Veo 3.1 Quality (100 cr / clip)',
  veo3_lite: 'Veo 3.1 Lite (10 cr / clip)',
};

const DURATION_PRESETS = [
  [30, '30 giây'],
  [60, '60 giây (Shorts)'],
  [90, '90 giây'],
  [120, '2 phút'],
  [180, '3 phút (Shorts dài)'],
];

const state = {
  overview: null,
  briefMode: 'manual',
  engine: 'hyperframes-remotion',
  template: 'hook_stat',
  theme: 'editorial_dark',
  transition: 'slide_up',
  aiProvider: 'google-flow',
  aiModel: 'veo3_fast',
  aiFlowPlan: 'pro',
  aiStyle: 'cinematic_doc',
  aiSubtitleStyle: 'karaoke_gold',
  language: 'vi',
  autoDurationSec: 0,
  targetDurationSec: 60,
  playing: false,
  t: 0,
  lastTick: 0,
  frameReady: false,
  selectedEpisode: null,
  aiStatus: null,
  jobTimer: null,
  telemetry: null,
};

const DURATION = 6;

/* ---------- Toasts and announcements ---------- */
function announce(msg) {
  if (typeof document.ariaNotify === 'function') document.ariaNotify(msg);
  else $('#sr-live').textContent = msg;
}

function toast(msg, kind = 'ok') {
  const region = $('#toast-region');
  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.kind = kind;
  el.setAttribute('popover', 'manual');
  el.id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const p = document.createElement('p');
  p.textContent = msg;
  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Đóng thông báo');
  close.textContent = 'Đóng';
  close.setAttribute('popovertarget', el.id);
  close.setAttribute('popovertargetaction', 'hide');
  el.append(p, close);
  region.append(el);
  const reflow = () => [...region.children].filter((c) => c.matches(':popover-open')).forEach((c, i) => c.style.setProperty('--i', String(i)));
  el.addEventListener('toggle', (e) => {
    if (e.newState === 'closed') { el.remove(); reflow(); }
  });
  try { el.showPopover(); } catch { /* popover unsupported */ }
  reflow();
  announce(msg);
  if (kind !== 'error') setTimeout(() => { if (el.isConnected && !el.contains(document.activeElement)) { try { el.hidePopover(); } catch { el.remove(); } } }, 6000);
}

/* ---------- Tabs ---------- */
const tabs = [...document.querySelectorAll('.tablist button')];
const panels = tabs.map((t) => document.querySelector(`[role="tabpanel"][aria-labelledby="${t.id}"]`));

function selectTab(tab, focus = false) {
  tabs.forEach((t, i) => {
    const on = t === tab;
    t.ariaSelected = String(on);
    t.toggleAttribute('focusgroupstart', on);
    if (on) { panels[i].hidden = false; panels[i].tabIndex = 0; }
    else { panels[i].hidden = 'until-found'; panels[i].removeAttribute('tabindex'); }
  });
  if (focus) tab.focus();
  if (tab.id === 'tab-manage') renderEpisodes();
}

tabs.forEach((t, i) => {
  t.addEventListener('click', () => selectTab(t));
  if (!('focusGroup' in HTMLElement.prototype)) {
    t.addEventListener('keydown', (e) => {
      let next = -1;
      if (e.key === 'ArrowRight') next = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft') next = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = tabs.length - 1;
      if (next >= 0) { e.preventDefault(); selectTab(tabs[next], true); }
    });
  }
});
panels.forEach((p, i) => p.addEventListener('beforematch', () => selectTab(tabs[i])));

/* ---------- Dialog ---------- */
const dialog = $('#media-dialog');
dialog.addEventListener('close', () => { dialog.returnValue = ''; });
if (!('closedBy' in HTMLDialogElement.prototype)) {
  const outside = (e) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', (e) => { pressedOutside = outside(e); });
  dialog.addEventListener('pointerup', (e) => { if (pressedOutside && outside(e)) dialog.close(); });
}
function openImage(src, title) {
  $('#media-dialog-title').textContent = title;
  const img = $('#media-dialog-img');
  img.src = src;
  img.alt = title;
  dialog.showModal();
}

/* ---------- Monitor (Tab 1) ---------- */
const frame = $('#preview-frame');
const monitorVideo = $('#preview-video');

function buildTimeline() {
  const samples = getSamples();
  const visual = { ...samples[state.template] };
  return {
    title: t('previewLabel'),
    engine: 'hyperframes-remotion',
    motion: { theme: state.theme, kicker: t('previewLabel').toUpperCase(), showProgressBar: true, subtitleStyle: 'kinetic_pill' },
    ttsEngine: 'vieneu',
    fps: 30, width: 1080, height: 1920,
    totalDurationSec: DURATION,
    scenes: [{ id: 1, beat: 'preview', speaker: 'narrator', transition: state.transition, visual, narration: '', startSec: 0, endSec: DURATION, durationSec: DURATION, voiceId: '', words: [] }],
    subtitleChunks: [{ sceneId: 1, text: t('previewSubPlaceholder'), start: 0.2, end: DURATION - 0.2 }],
    allWords: [],
    sfxEvents: [],
  };
}

async function refreshFrame() {
  if (!state.frameReady) return;
  const w = frame.contentWindow;
  await w.initTimeline(buildTimeline());
  w.renderFrame(state.t);
}

frame.addEventListener('load', async () => {
  state.frameReady = true;
  await refreshFrame();
});

function setT(t) {
  state.t = Math.max(0, Math.min(DURATION - 0.01, t));
  $('#scrub').value = String(Math.round((state.t / DURATION) * 1000));
  if (state.frameReady && !frame.hidden) frame.contentWindow.renderFrame(state.t);
}

function tick(now) {
  if (!state.playing) return;
  const dt = (now - state.lastTick) / 1000;
  state.lastTick = now;
  let t = state.t + dt;
  if (t >= DURATION - 0.02) t = 0;
  setT(t);
  requestAnimationFrame(tick);
}

function setPlaying(on) {
  state.playing = on;
  $('#play-btn').textContent = on ? t('pause') : t('play');
  if (on) { state.lastTick = performance.now(); requestAnimationFrame(tick); }
}

$('#play-btn').addEventListener('click', () => setPlaying(!state.playing));
$('#scrub').addEventListener('input', (e) => { setPlaying(false); setT((Number(e.target.value) / 1000) * DURATION); });

function showMonitor(mode, caption) {
  const isFrame = mode === 'frame';
  const isP3 = mode === 'p3card';
  $('#frame-wrap').hidden = !isFrame;
  $('#phase3-preview-card').hidden = !isP3;
  monitorVideo.hidden = isFrame || isP3;
  $('#transport').hidden = !isFrame;
  $('#monitor-caption').textContent = caption;
  if (!isFrame) setPlaying(false);
  if (mode !== 'video') monitorVideo.pause();
}

function modelsForProvider(provider) {
  const p3 = state.overview.phase3;
  if (provider === 'google-flow') return p3.flowTiers.map((id) => [id, FLOW_TIER_LABELS[id] ?? id]);
  if (provider === 'veo-api') return p3.veoModels.map((id) => [id, id]);
  if (provider === 'kling-api') return p3.klingModels.map((id) => [id, id]);
  return [['mock-v1', 'Mock FFmpeg Clip (0đ)']];
}

function estimatePhase3Stats(sec, provider, model, flowPlan) {
  const shots = Math.max(4, Math.round(sec / 7));
  const clipSec = provider === 'kling-api' ? 5 : 8;
  if (provider === 'google-flow') {
    const perShot = model.includes('quality') ? 100 : model.includes('lite') ? 10 : flowPlan === 'ultra' ? 10 : 20;
    return { shots, usd: 0, credits: shots * perShot, perShotCredits: perShot };
  }
  if (provider === 'mock') return { shots, usd: 0, credits: 0, perShotCredits: 0 };
  let rate = 0.15;
  if (provider === 'veo-api') rate = model.includes('fast') ? 0.15 : model.includes('veo-2') ? 0.35 : 0.4;
  if (provider === 'kling-api') rate = model.includes('v3') ? 0.12 : model.includes('turbo') ? 0.07 : 0.08;
  return { shots, usd: Number((shots * clipSec * rate).toFixed(2)), credits: 0, perShotCredits: 0 };
}

function renderPhase3Preview() {
  const est = estimatePhase3Stats(state.targetDurationSec, state.aiProvider, state.aiModel, state.aiFlowPlan);
  const pInfo = getProviderInfo()[state.aiProvider] ?? [state.aiProvider, '', ''];
  const costBox = $('#p3-cost-box');
  const isUiEn = getUiLang() === 'en';
  if (state.aiProvider === 'google-flow') {
    costBox.innerHTML = isUiEn
      ? `<strong>Est. Google Flow Credit: ~${est.credits} credits for ${est.shots} shots</strong><span>(${est.perShotCredits} credits/shot · $0 USD API · per-shot SHA-256 cache enabled)</span>`
      : `<strong>Ước tính Google Flow Credit: ~${est.credits} credits cho ${est.shots} cảnh</strong><span>(${est.perShotCredits} credit/cảnh · chi phí API: 0 USD · đã bật cache SHA-256 từng cảnh)</span>`;
  } else if (est.usd > 0) {
    const keyOk = state.aiProvider === 'veo-api' ? state.overview.phase3.apiKeysConfigured.gemini : state.overview.phase3.apiKeysConfigured.kling;
    costBox.innerHTML = isUiEn
      ? `<strong>Est. API Cost: ~$${est.usd.toFixed(2)} USD for ${est.shots} shots</strong><span>${keyOk ? 'API key detected in env · confirmation dialog shown before paid calls.' : 'No API key detected in env — you can still export Flow Prompt Pack.'}</span>`
      : `<strong>Ước tính API: ~$${est.usd.toFixed(2)} USD cho ${est.shots} cảnh</strong><span>${keyOk ? 'Đã phát hiện API key trong môi trường · sẽ hỏi xác nhận trước khi gọi API.' : 'Chưa phát hiện API key trong env — vẫn có thể tạo Prompt Pack hoặc dùng Google Flow Credit.'}</span>`;
  } else {
    costBox.innerHTML = isUiEn
      ? `<strong>Mock Test: $0 USD · 0 credits (${est.shots} shots)</strong><span>Test voiceover & ASS subtitle timing locally before real video generation.</span>`
      : `<strong>Mock Test: 0 USD · 0 credit (${est.shots} cảnh)</strong><span>Dùng để kiểm tra đồng bộ giọng đọc VieNeu và phụ đề ASS trước khi render thật.</span>`;
  }

  if (state.engine !== 'ai-video') return;
  const sampleEp = state.overview.episodes.find((e) => e.engine === 'ai-video' && e.hasFinalMp4);
  if (sampleEp) {
    monitorVideo.src = `/media/output/${sampleEp.id}/final.mp4?t=${sampleEp.mtimeMs}`;
    showMonitor('video', `${isUiEn ? 'AI Sample' : 'Mẫu AI'}: ${sampleEp.title}`);
    return;
  }

  const card = $('#phase3-preview-card');
  const styleObj = state.overview.phase3.visualStyles.find((s) => s.id === state.aiStyle);
  card.innerHTML = `
    <div>
      <span class="p3-badge-pill">9:16 · PHASE 3 AI VIDEO</span>
      <h3 style="margin-top:12px">${pInfo[0]}</h3>
      <p class="hint">${pInfo[1]}</p>
    </div>
    <ul>
      <li><strong>Model:</strong> ${state.aiModel}</li>
      <li><strong>${isUiEn ? 'Style' : 'Phong cách'}:</strong> ${styleObj?.label ?? state.aiStyle}</li>
      <li><strong>${isUiEn ? 'Estimate' : 'Ước tính'}:</strong> ${state.aiProvider === 'google-flow' ? `${est.credits} Flow credits ($0)` : `$${est.usd.toFixed(2)} USD`} · ${est.shots} ${t('shotsUnit')}</li>
      <li><strong>Pipeline:</strong> Audio Gate → English Prompts → Storyboard QA → Flow/API → Master -14 LUFS</li>
    </ul>
    <p class="hint" style="margin:0">${isUiEn ? 'Word-synced ASS karaoke captions included.' : 'Phụ đề ASS karaoke tự động bám sát giọng đọc.'}</p>
  `;
  showMonitor('p3card', `Phase 3 · ${pInfo[0]}`);
}

/* ---------- Tab 1 controls ---------- */
function setEngine(engine) {
  state.engine = engine;
  document.querySelectorAll('.engine-card').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.engine === engine)));
  $('#phase2-picker').hidden = engine !== 'hyperframes-remotion';
  $('#phase1-picker').hidden = engine !== 'threejs-2d3d';
  $('#phase3-picker').hidden = engine !== 'ai-video';
  if (engine === 'hyperframes-remotion') showMonitor('frame', `${t('previewSamplePrefix')} ${getTemplateInfo()[state.template]?.[0] ?? state.template}`);
  else if (engine === 'threejs-2d3d') showMonitor('video', getUiLang() === 'en' ? 'Pick a sample episode to preview' : 'Chọn một tập mẫu để xem lại');
  else renderPhase3Preview();
}

function renderPickers() {
  const ov = state.overview;
  const tplInfo = getTemplateInfo();
  const themeInfo = getThemeInfo();
  const transLabel = getTransitionLabels();
  const provInfo = getProviderInfo();

  const grid = $('#template-grid');
  grid.replaceChildren();
  ov.phase2.templates.forEach((id) => {
    const [name, desc] = tplInfo[id] ?? [id, ''];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tpl-btn';
    b.dataset.id = id;
    b.setAttribute('aria-pressed', String(id === state.template));
    b.innerHTML = `<strong></strong><small></small>`;
    b.firstChild.textContent = name;
    b.lastChild.textContent = desc;
    b.addEventListener('click', () => {
      state.template = id;
      state.t = 0;
      grid.querySelectorAll('.tpl-btn').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      showMonitor('frame', `${t('previewSamplePrefix')} ${name}`);
      refreshFrame();
      setPlaying(true);
    });
    grid.append(b);
  });

  const row = $('#theme-row');
  row.replaceChildren();
  ov.phase2.themes.forEach((id) => {
    const [name, colors] = themeInfo[id] ?? [id, ['#222', '#888', '#aaa']];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.setAttribute('aria-pressed', String(id === state.theme));
    const chip = document.createElement('i');
    colors.forEach((c) => { const s = document.createElement('b'); s.style.background = c; chip.append(s); });
    const label = document.createElement('span');
    label.textContent = name;
    b.append(chip, label);
    b.addEventListener('click', () => {
      state.theme = id;
      row.querySelectorAll('.swatch').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      refreshFrame();
    });
    row.append(b);
  });

  const sel = $('#transition-select');
  sel.replaceChildren();
  ov.phase2.transitions.forEach((id) => {
    const o = document.createElement('option');
    o.value = id;
    o.textContent = transLabel[id] ?? id;
    sel.append(o);
  });
  sel.value = state.transition;
  sel.onchange = () => { state.transition = sel.value; state.t = 0; refreshFrame(); setPlaying(true); };

  const list = $('#phase1-samples');
  list.replaceChildren();
  ov.episodes.filter((e) => e.engine === 'threejs-2d3d' && e.hasFinalMp4).forEach((e) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-pressed', 'false');
    b.innerHTML = '<strong></strong><small></small>';
    b.firstChild.textContent = e.title;
    b.lastChild.textContent = `${e.id} · ${String(e.language || 'vi').toUpperCase()} · ${e.shots} ${t('shotsUnit')}${e.totalDurationSec ? ` · ${e.totalDurationSec.toFixed(0)} ${t('secUnit')}` : ''}`;
    b.addEventListener('click', () => {
      list.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      monitorVideo.src = `/media/output/${e.id}/final.mp4`;
      showMonitor('video', e.title);
      monitorVideo.play().catch(() => {});
    });
    list.append(b);
  });
  if (!list.children.length) {
    list.innerHTML = `<p class="hint">${getUiLang() === 'en' ? 'No rendered 2D-in-3D episodes yet.' : 'Chưa có tập hoạt hình 3D nào có final.mp4.'}</p>`;
  }

  // Phase 3 pickers
  const pGrid = $('#p3-provider-grid');
  pGrid.replaceChildren();
  const fillP3Model = (selEl, prov, current) => {
    selEl.replaceChildren();
    modelsForProvider(prov).forEach(([val, lbl]) => {
      const o = document.createElement('option');
      o.value = val; o.textContent = lbl;
      selEl.append(o);
    });
    if (current && [...selEl.options].some((o) => o.value === current)) selEl.value = current;
    return selEl.value;
  };
  ov.phase3.providers.forEach((pid) => {
    const [name, desc, badge] = provInfo[pid] ?? [pid, '', ''];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'provider-card';
    b.setAttribute('aria-pressed', String(pid === state.aiProvider));
    b.innerHTML = '<strong></strong><span></span><em></em>';
    b.children[0].textContent = name;
    b.children[1].textContent = desc;
    b.children[2].textContent = badge;
    b.addEventListener('click', () => {
      state.aiProvider = pid;
      pGrid.querySelectorAll('.provider-card').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      state.aiModel = fillP3Model($('#p3-model'), pid);
      $('#p3-plan-wrap').hidden = pid !== 'google-flow';
      renderPhase3Preview();
    });
    pGrid.append(b);
  });
  state.aiModel = fillP3Model($('#p3-model'), state.aiProvider, state.aiModel);
  $('#p3-plan-wrap').hidden = state.aiProvider !== 'google-flow';
  $('#p3-model').onchange = () => { state.aiModel = $('#p3-model').value; renderPhase3Preview(); };
  $('#p3-flow-plan').onchange = () => { state.aiFlowPlan = $('#p3-flow-plan').value; renderPhase3Preview(); };

  const sGrid = $('#p3-style-grid');
  sGrid.replaceChildren();
  ov.phase3.visualStyles.forEach((st) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'tpl-btn';
    b.setAttribute('aria-pressed', String(st.id === state.aiStyle));
    b.innerHTML = '<strong></strong><small></small>';
    b.firstChild.textContent = st.label;
    b.lastChild.textContent = st.id;
    b.addEventListener('click', () => {
      state.aiStyle = st.id;
      sGrid.querySelectorAll('.tpl-btn').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      renderPhase3Preview();
    });
    sGrid.append(b);
  });

  renderDurationPresets('#style-dur-row', (sec) => {
    state.targetDurationSec = sec;
    updateStyleDurationHint();
    if (state.engine === 'ai-video') renderPhase3Preview();
  });
  updateStyleDurationHint();
}

function durationEstimateText(sec, engine, lang = state.language) {
  const s = Math.max(15, Math.min(300, Number(sec) || 60));
  const isEn = String(lang || 'vi').startsWith('en');
  const minW = isEn ? Math.round(s * 2.35) : Math.round(s * 3.1);
  const maxW = isEn ? Math.round(s * 2.85) : Math.round(s * 3.45);
  const minShots = Math.max(4, Math.round(s / 8.5));
  const maxShots = Math.max(minShots + 1, Math.round(s / 5.5));
  const renderMin = engine === 'hyperframes-remotion' ? Math.max(0.5, s / 55) : Math.max(1, s / 22);
  const isUiEn = getUiLang() === 'en';
  const renderText = renderMin < 1.2 ? (isUiEn ? '~1 min' : '~1 phút') : (isUiEn ? `~${Math.round(renderMin)} min` : `~${Math.round(renderMin)} phút`);
  if (isUiEn) {
    const langLabel = isEn ? 'English words (Edge Neural)' : 'Vietnamese words (VieNeu)';
    return `Est: ${minW}–${maxW} ${langLabel} · ${minShots}–${maxShots} shots · Render ${renderText}`;
  }
  const langLabel = isEn ? 'từ tiếng Anh (Edge Neural)' : 'từ tiếng Việt (VieNeu)';
  return `Ước lượng: ${minW}–${maxW} ${langLabel} · ${minShots}–${maxShots} cảnh · Render ${renderText}`;
}

function renderDurationPresets(selector, onPick) {
  const box = $(selector);
  box.replaceChildren();
  getDurationPresets().forEach(([sec, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'dur-btn';
    b.dataset.sec = String(sec);
    b.textContent = label;
    b.setAttribute('aria-pressed', String(sec === state.targetDurationSec));
    b.addEventListener('click', () => onPick(sec));
    box.append(b);
  });
}

function syncDurationButtons(selector, currentSec) {
  document.querySelectorAll(`${selector} .dur-btn`).forEach((b) => {
    b.setAttribute('aria-pressed', String(Number(b.dataset.sec) === Number(currentSec)));
  });
}

function updateStyleDurationHint() {
  syncDurationButtons('#style-dur-row', state.targetDurationSec);
  const suffix = getUiLang() === 'en' ? ' (custom 15–300s in New Episode tab)' : ' (có thể nhập tuỳ ý 15–300 giây ở tab Tạo tập mới)';
  $('#style-dur-hint').textContent = `${durationEstimateText(state.targetDurationSec, state.engine, state.language)}${suffix}`;
}

function setAutoDuration(sec) {
  state.autoDurationSec = Number(sec) || 0;
  document.querySelectorAll('#auto-dur-row .auto-dur-btn').forEach((b) => {
    b.setAttribute('aria-pressed', String(Number(b.dataset.sec) === state.autoDurationSec));
  });
  updatePrompt();
}

function setLanguage(lang) {
  const next = String(lang || 'vi').startsWith('en') ? 'en' : 'vi';
  state.language = next;
  document.querySelectorAll('#style-lang-row .lang-btn').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.lang === next));
  });
  const sel = $('#f-language');
  if (sel && sel.value !== next) sel.value = next;

  const voiceSel = $('#f-voice');
  const voices = state.overview?.voicesByLang?.[next] ?? state.overview?.voices ?? [];
  if (voiceSel && voices.length) {
    voiceSel.replaceChildren();
    voices.forEach((v) => {
      const o = document.createElement('option');
      o.value = v;
      o.textContent = v;
      voiceSel.append(o);
    });
  }

  const kicker = $('#f-kicker');
  if (kicker) {
    if (next === 'en' && kicker.value === 'TÀI CHÍNH 60S') kicker.value = 'FINANCE 60S';
    else if (next === 'vi' && kicker.value === 'FINANCE 60S') kicker.value = 'TÀI CHÍNH 60S';
  }

  renderStarters();
  updateStyleDurationHint();
  updateFormDurationEstimate();
  updatePrompt();
}

document.querySelectorAll('#style-lang-row .lang-btn').forEach((b) => {
  b.addEventListener('click', () => setLanguage(b.dataset.lang));
});
document.querySelectorAll('#auto-dur-row .auto-dur-btn').forEach((b) => {
  b.addEventListener('click', () => setAutoDuration(Number(b.dataset.sec)));
});

document.querySelectorAll('.engine-card').forEach((b) => b.addEventListener('click', () => { setEngine(b.dataset.engine); updateStyleDurationHint(); }));

$('#use-config').addEventListener('click', () => {
  $('#f-engine').value = state.engine;
  setLanguage(state.language);
  $('#f-theme').value = state.theme;
  $('#f-duration').value = String(state.targetDurationSec);
  syncDurationButtons('#form-dur-row', state.targetDurationSec);
  document.querySelectorAll('#f-templates input').forEach((c) => { c.checked = c.value === state.template; });
  if (state.engine === 'ai-video') {
    $('#f-ai-provider').value = state.aiProvider;
    syncFormAiModels(state.aiModel);
    $('#f-ai-plan').value = state.aiFlowPlan;
    $('#f-ai-style').value = state.aiStyle;
    $('#f-ai-sub').value = state.aiSubtitleStyle;
  }
  setBriefMode('manual');
  onEngineFieldChange();
  selectTab($('#tab-new'));
  updateFormDurationEstimate();
  updatePrompt();
  toast('Đã chuyển cấu hình sang tab Tạo tập mới.');
});

$('#go-auto').addEventListener('click', () => {
  $('#f-engine').value = state.engine;
  setLanguage(state.language);
  setAutoDuration([30, 60, 90].includes(Number(state.targetDurationSec)) ? Number(state.targetDurationSec) : 0);
  if (state.engine === 'ai-video') $('#f-auto-provider').value = state.aiProvider;
  setBriefMode('auto');
  onEngineFieldChange();
  selectTab($('#tab-new'));
  $('#f-topic').focus();
  toast('Chế độ Tự động A–Z: giữ kiểu video & ngôn ngữ bạn chọn, Antigravity tự lo phần còn lại.');
});

/* ---------- Tab 2 ---------- */
const form = $('#brief-form');

function setBriefMode(mode) {
  state.briefMode = mode;
  document.querySelectorAll('.mode-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
  const isAuto = mode === 'auto';
  $('#auto-options').hidden = !isAuto;
  $('#auto-p3-row').hidden = !(isAuto && $('#f-engine').value === 'ai-video');
  $('#manual-fields').hidden = isAuto;
  $('#f-duration').disabled = isAuto;
  $('#topic-hint').textContent = isAuto ? t('topicHintAuto') : t('topicHintManual');
  $('#send-ag').textContent = isAuto ? t('btnSendAgAuto') : t('btnSendAg');
  renderStarters();
  suggestId();
  updatePrompt();
}

function suggestId() {
  const eng = $('#f-engine').value;
  const prefix = eng === 'hyperframes-remotion' ? 'motion' : eng === 'ai-video' ? 'ai' : 'demo';
  const ids = state.overview.episodes.map((e) => e.id);
  let n = 1;
  const re = new RegExp(`^${prefix}_(\\d+)$`);
  ids.forEach((id) => { const m = re.exec(id); if (m) n = Math.max(n, Number(m[1]) + 1); });
  $('#f-id').value = `${prefix}_${String(n).padStart(2, '0')}`;
}

function renderStarters() {
  const box = $('#starters');
  box.replaceChildren();
  const key = $('#f-engine').value;
  const bank = state.language === 'en' ? STARTERS_EN : STARTERS;
  (bank[key] || bank.auto).forEach((txt) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = txt;
    b.addEventListener('click', () => { $('#f-topic').value = txt; updatePrompt(); });
    box.append(b);
  });
}

function syncFormAiModels(preferred) {
  const prov = $('#f-ai-provider').value;
  const sel = $('#f-ai-model');
  sel.replaceChildren();
  modelsForProvider(prov).forEach(([val, lbl]) => {
    const o = document.createElement('option');
    o.value = val; o.textContent = lbl;
    sel.append(o);
  });
  if (preferred && [...sel.options].some((o) => o.value === preferred)) sel.value = preferred;
  $('#f-ai-plan').closest('label').hidden = prov !== 'google-flow';
}

function onEngineFieldChange() {
  const eng = $('#f-engine').value;
  $('#phase2-fields').hidden = eng !== 'hyperframes-remotion';
  $('#phase3-fields').hidden = eng !== 'ai-video';
  $('#auto-p3-row').hidden = !(state.briefMode === 'auto' && eng === 'ai-video');
  renderStarters();
}

function collectBrief() {
  const engine = $('#f-engine').value;
  const language = $('#f-language')?.value === 'en' ? 'en' : 'vi';
  const ttsEngine = language === 'en' ? 'edge' : 'vieneu';
  if (state.briefMode === 'auto') {
    const out = {
      mode: 'auto',
      episodeId: $('#f-id').value.trim(),
      engine,
      language,
      ttsEngine,
      topic: $('#f-topic').value.trim(),
      autoSelectConfig: true,
      allowDownloadBgm: $('#f-auto-bgm').checked,
      notes: $('#f-notes').value.trim(),
      createdAt: new Date().toISOString(),
    };
    if (state.autoDurationSec > 0) {
      out.targetDurationSec = state.autoDurationSec;
      out.maxDurationSec = state.autoDurationSec <= 60 ? Math.min(59.5, state.autoDurationSec) : state.autoDurationSec;
    }
    if (engine === 'ai-video') {
      out.ai = { provider: $('#f-auto-provider').value };
    }
    return out;
  }
  const dur = Math.max(15, Math.min(300, Number($('#f-duration').value) || 60));
  const brief = {
    mode: 'manual',
    episodeId: $('#f-id').value.trim(),
    engine,
    language,
    ttsEngine,
    targetDurationSec: dur,
    maxDurationSec: dur <= 60 ? Math.min(59.5, dur) : dur,
    topic: $('#f-topic').value.trim(),
    voice: $('#f-voice').value,
    bgm: $('#f-bgm').value,
    notes: $('#f-notes').value.trim(),
    createdAt: new Date().toISOString(),
  };
  if (engine === 'hyperframes-remotion') {
    brief.motion = {
      theme: $('#f-theme').value,
      kicker: $('#f-kicker').value.trim(),
      templates: [...document.querySelectorAll('#f-templates input:checked')].map((c) => c.value),
      transition: state.transition,
    };
  } else if (engine === 'ai-video') {
    brief.ai = {
      provider: $('#f-ai-provider').value,
      model: $('#f-ai-model').value,
      flowPlan: $('#f-ai-plan').value,
      stylePreset: $('#f-ai-style').value,
      subtitleStyle: $('#f-ai-sub').value,
      styleBible: $('#f-ai-bible').value.trim(),
      aspectRatio: '9:16',
    };
  }
  return brief;
}

function localPrompt(brief) {
  const id = brief.episodeId || 'tap_moi';
  const aiProv = brief.ai?.provider || 'google-flow';
  const isEn = String(brief.language || 'vi').startsWith('en');
  const rawDur = Number(brief.targetDurationSec || 0);
  const hasFixedDur = Number.isFinite(rawDur) && rawDur >= 15 && rawDur <= 300;
  const dur = hasFixedDur ? Math.round(rawDur) : 60;
  const minW = isEn ? Math.round(dur * 2.35) : Math.round(dur * 3.1);
  const maxW = isEn ? Math.round(dur * 2.85) : Math.round(dur * 3.45);
  const maxDurCap = dur <= 60 ? Math.min(59.5, dur) : dur;
  const langRule = isEn
    ? 'NGÔN NGỮ BẮT BUỘC: Tiếng Anh ("language": "en", "ttsEngine": "edge", TOÀN BỘ lời thoại narration, hội thoại nhân vật, phụ đề word-sync, biển báo/chữ trên màn hình, tiêu đề đều viết bằng tiếng Anh tự nhiên sắc nét; dùng giọng Edge Neural tiếng Anh như en-US-AndrewNeural, en-US-EmmaNeural, en-US-GuyNeural, en-US-AriaNeural).'
    : 'NGÔN NGỮ: Tiếng Việt ("language": "vi", "ttsEngine": "vieneu", giọng VieNeu).';

  if (brief.mode === 'auto') {
    const engineText = brief.engine === 'threejs-2d3d'
      ? 'Phase 1 Hoạt hình 2D trong 3D (engine: "threejs-2d3d")'
      : brief.engine === 'ai-video'
        ? `Phase 3 Video AI điện ảnh (engine: "ai-video", provider: "${aiProv}")`
        : 'Phase 2 Motion graphics (engine: "hyperframes-remotion")';
    const topicPart = brief.topic
      ? ` về chủ đề "${brief.topic}"`
      : ' (tự đề xuất 1 chủ đề mới hấp dẫn, không trùng các tập cũ trong STUDIO_MEMORY.md)';
    const durPart = hasFixedDur
      ? `thời lượng mục tiêu ĐÚNG ~${dur} giây (${minW}–${maxW} từ, ghi "targetDurationSec": ${dur}, "maxDurationSec": ${maxDurCap} vào script.json)`
      : 'tự quyết định thời lượng phù hợp';
    const bgmPart = brief.allowDownloadBgm !== false
      ? 'nếu kho nhạc hiện tại chưa có track thật khớp cảm xúc, tự chạy "./scripts/env_node.sh npm run bgm:fetch -- --query \\"<mood tiếng Anh>\\"" để tải nhạc nền CC0 mới vào workspace/assets/bgm/'
      : 'chọn nhạc nền hợp nhất trong workspace/assets/bgm/';
    if (brief.engine === 'ai-video') {
      return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule} Thiết kế mạch chuyện liền mạch kèm 1–3 Master Anchors (ai.anchors) và gán continuityMode (ingredients / chain_last_frame / first_last_frame) cho từng cảnh, viết kịch bản + prompt tiếng Anh chuẩn điện ảnh, qua Audio Gate (audio:preview), chạy "npm run render:ai -- --timeline workspace/output/${id}/timeline.json --dry-run" và "--stills-only" để xuất Google Flow Prompt Pack (flow_prompts.md) / báo giá. Nếu dùng Google Flow credit hãy dừng gửi bảng prompt (kèm Bước 0 ảnh neo) & hướng dẫn nạp vào Studio UI Tab 3 trước khi ghép final.mp4 (-14 LUFS).`;
    }
    return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule} Tự quyết định bảng màu/bối cảnh, mẫu cảnh, dàn nhân vật và ${bgmPart}. Điều phối các subagent (script-architect -> Audio Gate audio:preview -> scene-builder -> --stills-only + Blind director-qa -> pipeline-runner Render MP4 + Master -14 LUFS), cập nhật workspace/STUDIO_MEMORY.md rồi báo cáo kết quả kèm file final.mp4.`;
  }
  if (brief.engine === 'ai-video') {
    return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json rồi làm tập ${id} (Phase 3 AI Video, provider "${aiProv}", mục tiêu ${dur} giây, ${minW}–${maxW} từ). ${langRule} Viết script.json có ai.anchors (1–3 ảnh neo đồng nhất) + continuityMode cho từng cảnh + aiShot.prompt tiếng Anh, chạy audio:preview + render:ai --dry-run + --stills-only rồi gửi tao duyệt prompt & chi phí/credit trước khi tạo clip.`;
  }
  return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json rồi làm tập ${id} (thời lượng mục tiêu ${dur} giây, khoảng ${minW}–${maxW} từ, ghi targetDurationSec=${dur} vào script.json). ${langRule} Viết kịch bản, qua Audio Gate (audio:preview) và gửi tao duyệt trước khi dựng.`;
}

function updateFormDurationEstimate() {
  const val = Number($('#f-duration').value);
  syncDurationButtons('#form-dur-row', val);
  $('#form-dur-estimate').textContent = Number.isFinite(val) && val >= 15 && val <= 300
    ? durationEstimateText(val, $('#f-engine').value)
    : 'Nhập số từ 15 đến 300 giây để xem ước lượng từ và cảnh.';
}

/* ---------- Post-interaction ARIA validation (validate-input-after-interaction) ---------- */
const flaggedFields = new WeakSet();
const announcedFields = new WeakSet();
function linkFieldError(el, shown) {
  const errId = el.dataset.error;
  if (!errId) return;
  const ids = (el.getAttribute('aria-describedby') || '').split(/\s+/).filter((id) => id && id !== errId);
  if (shown) ids.push(errId);
  if (ids.length) el.setAttribute('aria-describedby', ids.join(' '));
  else el.removeAttribute('aria-describedby');
}
function syncFieldAria(el, shouldAnnounce = false) {
  if (!el.matches?.('input, select, textarea')) return;
  const invalid = el.matches(':user-invalid') || el.classList.contains('user-invalid-fallback');
  if (invalid) {
    if (shouldAnnounce && !announcedFields.has(el)) {
      const err = document.getElementById(el.dataset.error || '');
      if (err) announce(err.textContent.trim());
      announcedFields.add(el);
    }
    el.setAttribute('aria-invalid', 'true');
    linkFieldError(el, true);
    flaggedFields.add(el);
  } else if (flaggedFields.has(el) || el.getAttribute('aria-invalid') !== 'true') {
    el.setAttribute('aria-invalid', 'false');
    linkFieldError(el, false);
    flaggedFields.delete(el);
    announcedFields.delete(el);
  }
}

function updatePrompt() { $('#prompt-preview').textContent = localPrompt(collectBrief()); }

async function post(url, body) {
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

function validBrief() {
  if (!form.reportValidity()) return null;
  return collectBrief();
}

function setupForm() {
  const ov = state.overview;
  const fill = (sel, items, label = (x) => x) => {
    sel.replaceChildren();
    items.forEach((v) => { const o = document.createElement('option'); o.value = v; o.textContent = label(v); sel.append(o); });
  };
  const themeInfo = getThemeInfo();
  const tplInfo = getTemplateInfo();
  const provInfo = getProviderInfo();
  fill($('#f-theme'), ov.phase2.themes, (id) => themeInfo[id]?.[0] ?? id);
  fill($('#f-voice'), ov.voicesByLang?.[state.language] ?? ov.voices);
  fill($('#f-bgm'), ov.bgmTracks.length ? ov.bgmTracks : ['none']);
  fill($('#f-ai-provider'), ov.phase3.providers, (id) => provInfo[id]?.[0] ?? id);
  fill($('#f-ai-style'), ov.phase3.visualStyles.map((s) => s.id), (id) => ov.phase3.visualStyles.find((x) => x.id === id)?.label ?? id);
  syncFormAiModels(state.aiModel);
  $('#f-ai-provider').onchange = () => { syncFormAiModels(); updatePrompt(); };
  $('#f-auto-provider').onchange = updatePrompt;
  const chips = $('#f-templates');
  chips.replaceChildren();
  ov.phase2.templates.forEach((id) => {
    const l = document.createElement('label');
    const c = document.createElement('input');
    c.type = 'checkbox';
    c.value = id;
    c.checked = id === state.template;
    l.append(c, document.createTextNode(tplInfo[id]?.[0] ?? id));
    chips.append(l);
  });
  const setAudio = () => {
    const f = $('#f-bgm').value;
    $('#bgm-audio').src = f && f !== 'none' ? `/media/bgm/${encodeURIComponent(f)}` : '';
  };
  $('#f-bgm').addEventListener('change', setAudio);
  setAudio();
  document.querySelectorAll('.mode-btn').forEach((b) => b.addEventListener('click', () => setBriefMode(b.dataset.mode)));
  $('#f-auto-bgm').addEventListener('change', updatePrompt);

  $('#bgm-search-btn').addEventListener('click', async () => {
    const q = $('#bgm-q').value.trim();
    if (!q) { toast('Nhập từ khoá tiếng Anh để tìm nhạc CC0 (ví dụ: lofi chill).', 'error'); return; }
    const box = $('#bgm-results');
    box.innerHTML = '<p class="hint">Đang tìm nhạc CC0 trên Openverse…</p>';
    try {
      const res = await fetch(`/api/bgm/search?q=${encodeURIComponent(q)}`).then((r) => r.json());
      box.replaceChildren();
      if (!res.ok || !res.results?.length) {
        box.innerHTML = '<p class="hint">Không tìm thấy bài phù hợp, thử từ khoá khác (ví dụ: ambient piano, upbeat marimba).</p>';
        return;
      }
      res.results.forEach((tr) => {
        const row = document.createElement('div');
        row.className = 'bgm-row';
        const head = document.createElement('div');
        head.className = 'bgm-row-head';
        const info = document.createElement('span');
        info.textContent = `${tr.title} · ${tr.durationSec ? `${tr.durationSec}s` : tr.filetype.toUpperCase()} · ${tr.license} (${tr.creator})`;
        const dl = document.createElement('button');
        dl.type = 'button';
        dl.className = 'btn';
        dl.textContent = 'Tải về kho BGM';
        dl.addEventListener('click', async () => {
          dl.disabled = true;
          dl.textContent = 'Đang tải…';
          const out = await post('/api/bgm/download', tr);
          if (out.ok) {
            state.overview.bgmTracks = out.bgmTracks;
            fill($('#f-bgm'), out.bgmTracks);
            $('#f-bgm').value = out.filename;
            setAudio();
            updatePrompt();
            dl.textContent = 'Đã lưu';
            toast(`Đã tải ${out.filename} (${out.durationSec}s) vào kho BGM.`);
          } else {
            dl.disabled = false;
            dl.textContent = 'Tải về kho BGM';
            toast(out.error ?? 'Tải thất bại', 'error');
          }
        });
        head.append(info, dl);
        const au = document.createElement('audio');
        au.controls = true;
        au.preload = 'none';
        au.src = tr.url;
        row.append(head, au);
        box.append(row);
      });
    } catch (err) {
      box.innerHTML = `<p class="hint">Lỗi tìm nhạc: ${err.message}</p>`;
    }
  });
  renderDurationPresets('#form-dur-row', (sec) => {
    state.targetDurationSec = sec;
    $('#f-duration').value = String(sec);
    updateFormDurationEstimate();
    updatePrompt();
  });
  $('#f-duration').addEventListener('input', () => {
    const v = Number($('#f-duration').value);
    if (v >= 15 && v <= 300) state.targetDurationSec = v;
    updateFormDurationEstimate();
  });
  form.querySelectorAll('input, select, textarea').forEach((el) => syncFieldAria(el));
  form.addEventListener('blur', (e) => syncFieldAria(e.target, true), true);
  form.addEventListener('input', (e) => { if (e.target.hasAttribute('aria-invalid')) syncFieldAria(e.target); });
  form.addEventListener('invalid', (e) => { announcedFields.add(e.target); syncFieldAria(e.target); }, true);
  $('#f-engine').addEventListener('change', () => { onEngineFieldChange(); suggestId(); updateFormDurationEstimate(); updatePrompt(); });
  $('#f-language').addEventListener('change', () => setLanguage($('#f-language').value));
  form.addEventListener('input', updatePrompt);
  form.addEventListener('submit', (e) => e.preventDefault());
  onEngineFieldChange();
  setBriefMode('manual');
  updateFormDurationEstimate();
  updatePrompt();

  $('#save-brief').addEventListener('click', async () => {
    const brief = validBrief();
    if (!brief) return;
    const r = await post('/api/brief', brief);
    if (r.ok) toast(`Đã lưu ${r.briefPath}`);
    else toast('Không lưu được brief', 'error');
  });

  $('#copy-prompt').addEventListener('click', async () => {
    const brief = validBrief();
    if (!brief) return;
    const r = await post('/api/brief', brief);
    const ok = await copyText(r.promptText ?? localPrompt(brief));
    toast(ok ? 'Đã lưu brief và sao chép lệnh, dán vào chat Antigravity.' : 'Đã lưu brief. Trình duyệt chặn sao chép, hãy chọn lệnh ở khung bên phải.', ok ? 'ok' : 'error');
  });

  $('#send-ag').addEventListener('click', async () => {
    const brief = validBrief();
    if (!brief) return;
    const r = await post('/api/antigravity/start', brief);
    if (r.ok) {
      if (r.conversationId) state.telemetry?.pinSession(r.conversationId);
      selectTab($('#tab-monitor'));
      toast(`Đã mở cuộc trò chuyện mới trong Antigravity${r.conversationId ? ` (${r.conversationId.slice(0, 8)})` : ''} — đang theo dõi trực tiếp.`);
    } else {
      const ok = await copyText(r.promptText);
      toast(`${r.reason ?? 'Chưa gửi được.'}${ok ? ' Lệnh đã được sao chép.' : ''}`, 'error');
    }
  });
}

/* ---------- Tab 3 ---------- */
const ACTION_BUTTONS = [
  ['validate', 'Kiểm tra kịch bản'],
  ['audio:preview', 'Tạo và nghe thử audio'],
  ['sheet', 'Bảng nhân vật'],
  ['dry-run', 'Báo giá / Flow Pack'],
  ['stills', 'Xuất ảnh QA'],
  ['render', 'Render MP4'],
  ['master', 'Master âm thanh'],
  ['remux:check', 'Kiểm tra độ lệch'],
  ['remux', 'Ghép lại audio'],
];

function engineLabel(e) {
  if (e === 'hyperframes-remotion') return 'Motion';
  if (e === 'ai-video') return 'AI Video';
  return 'Hoạt hình 3D';
}

const costDialog = $('#cost-dialog');
let pendingPaidRun = null;
costDialog.addEventListener('close', () => {
  const ok = costDialog.returnValue === 'confirm';
  costDialog.returnValue = '';
  const job = pendingPaidRun;
  pendingPaidRun = null;
  if (ok && job) runAction(job.episodeId, job.action, job.label, { confirmPaid: true });
});

async function uploadAnchorFile(episodeId, anchorId, file) {
  toast(`Đang nạp ảnh neo ${anchorId}…`);
  const r = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/ai-upload-anchor?anchor=${encodeURIComponent(anchorId)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': file.name },
    body: file,
  });
  const res = await r.json();
  if (!res.ok) {
    toast(res.error ?? 'Không nạp được ảnh neo', 'error');
    return;
  }
  state.aiStatus = res.aiStatus;
  toast(`Đã nạp ảnh neo ${anchorId} (${res.relPath}).`);
  await loadOverview();
  renderEpisodes();
}

function continuityBadgeLabel(shot) {
  switch (shot.continuityMode) {
    case 'ingredients':
      return shot.anchorTags?.length ? `Ingredients: ${shot.anchorTags.join(' ')}` : 'Ingredients';
    case 'chain_last_frame':
      return shot.expectedFirstFrameRelPath ? `Chain (${shot.expectedFirstFrameRelPath})` : 'Chain khung cuối';
    case 'first_last_frame':
      return 'Frames: Start + End';
    case 'extend':
      return 'Scene Builder Extend';
    default:
      return 'Text to Video';
  }
}

async function uploadClipFile(episodeId, sceneId, file) {
  toast(`Đang nạp clip cho cảnh ${sceneId}…`);
  const r = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/ai-upload?scene=${sceneId}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-File-Name': file.name },
    body: file,
  });
  const res = await r.json();
  if (!res.ok) {
    toast(res.error ?? 'Không nạp được clip', 'error');
    return;
  }
  state.aiStatus = res.aiStatus;
  toast(`Đã nạp cảnh ${sceneId}: ${res.imported.meta.durationSec}s (${res.imported.meta.width}x${res.imported.meta.height})`);
  await loadOverview();
  renderEpisodes();
}

async function loadAiWorkbench(episodeId) {
  const wb = $('#ai-workbench');
  const ep = state.overview.episodes.find((x) => x.id === episodeId);
  if (!ep || ep.engine !== 'ai-video') {
    wb.hidden = true;
    state.aiStatus = null;
    return;
  }
  wb.hidden = false;
  const res = await fetch(`/api/episodes/${encodeURIComponent(episodeId)}/ai-status`).then((r) => r.json());
  if (!res.ok) {
    wb.hidden = true;
    return;
  }
  state.aiStatus = res;
  renderAiWorkbench(ep, res);
}

function renderAiWorkbench(ep, status) {
  const est = status.estimate;
  const cfg = status.config;
  const wbProv = $('#wb-provider');
  const wbModel = $('#wb-model');
  const wbPlan = $('#wb-plan');
  const wbSub = $('#wb-sub');

  const provInfo = getProviderInfo();
  wbProv.replaceChildren();
  state.overview.phase3.providers.forEach((p) => {
    const o = document.createElement('option');
    o.value = p; o.textContent = provInfo[p]?.[0] ?? p;
    wbProv.append(o);
  });
  wbProv.value = cfg.provider;

  wbModel.replaceChildren();
  modelsForProvider(cfg.provider).forEach(([val, lbl]) => {
    const o = document.createElement('option');
    o.value = val; o.textContent = lbl;
    wbModel.append(o);
  });
  wbModel.value = cfg.model;
  wbPlan.value = cfg.flowPlan;
  wbPlan.closest('label').hidden = cfg.provider !== 'google-flow';
  wbSub.value = cfg.subtitleStyle;

  const saveWbConfig = async (resetModel = false) => {
    const prov = wbProv.value;
    const mod = resetModel ? modelsForProvider(prov)[0]?.[0] : wbModel.value;
    const out = await post(`/api/episodes/${encodeURIComponent(ep.id)}/ai-config`, {
      provider: prov,
      model: mod,
      flowPlan: wbPlan.value,
      subtitleStyle: wbSub.value,
    });
    if (out.ok && out.aiStatus) {
      state.aiStatus = out.aiStatus;
      await loadOverview();
      renderAiWorkbench(ep, out.aiStatus);
      toast('Đã cập nhật cấu hình Phase 3.');
    }
  };
  wbProv.onchange = () => saveWbConfig(true);
  wbModel.onchange = () => saveWbConfig(false);
  wbPlan.onchange = () => saveWbConfig(false);
  wbSub.onchange = () => saveWbConfig(false);

  $('#ai-open-flow').href = status.flowUrl || 'https://labs.google/fx/tools/flow';
  $('#ai-extract-chains-btn').onclick = async () => {
    const out = await post(`/api/episodes/${encodeURIComponent(ep.id)}/ai-extract-chains`, {});
    if (!out.ok) {
      toast(out.error ?? 'Không trích được khung cuối', 'error');
      return;
    }
    const n = out.extracted?.length ?? 0;
    toast(n > 0 ? `Đã trích ${n} khung cuối (chain_from_scene_XX.jpg).` : 'Chưa có cảnh chain nào sẵn clip trước để trích.');
    if (out.aiStatus) {
      state.aiStatus = out.aiStatus;
      renderAiWorkbench(ep, out.aiStatus);
    }
  };
  $('#ai-refresh-btn').onclick = () => loadAiWorkbench(ep.id);
  $('#ai-placeholder-btn').onclick = () => {
    if (!status.hasTimeline) {
      toast('Hãy chạy "Tạo và nghe thử audio" trước khi dựng nháp Mock.', 'error');
      return;
    }
    runAction(ep.id, 'render', 'Dựng nháp Mock', { allowPlaceholder: true });
  };

  if (est.provider === 'google-flow') {
    $('#ai-wb-summary').textContent = `Google Flow Credit · Còn thiếu ${est.missingShots}/${est.totalShots} cảnh (~${est.estimatedFlowCredits} credits). Copy từng prompt, tạo video 9:16 trên Flow rồi nạp clip bên dưới.`;
  } else if (est.requiresPaidConfirmation) {
    $('#ai-wb-summary').textContent = `${provInfo[est.provider]?.[0] ?? est.provider} · Còn thiếu ${est.missingShots}/${est.totalShots} cảnh (ước tính $${est.estimatedUsd.toFixed(2)} USD).`;
  } else {
    $('#ai-wb-summary').textContent = `${provInfo[est.provider]?.[0] ?? est.provider} · Đã đủ clip hoặc dùng chế độ 0 USD (${est.readyShots}/${est.totalShots} sẵn sàng).`;
  }

  const prog = $('#ai-clips-progress');
  prog.max = Math.max(1, est.totalShots);
  prog.value = est.readyShots;
  $('#ai-progress-count').textContent = `${est.readyShots}/${est.totalShots} cảnh`;

  const anchorsBox = $('#ai-anchors-box');
  const anchorsList = $('#ai-anchors-list');
  const anchorsData = status.anchors?.anchors ?? [];
  const chainData = status.anchors?.chainFrames ?? [];
  if (anchorsData.length > 0 || chainData.length > 0) {
    anchorsBox.hidden = false;
    anchorsList.replaceChildren();
    anchorsData.forEach((a) => {
      const card = document.createElement('div');
      card.className = 'ai-anchor-card';
      const head = document.createElement('div');
      head.className = 'ai-shot-top';
      head.innerHTML = `<strong>${a.tag} · ${a.type}</strong><span class="badge${a.exists ? ' ok' : ''}">${a.exists ? 'Đã có ảnh' : 'Chờ tạo ảnh'}</span>`;
      card.append(head);
      if (a.exists) {
        const img = document.createElement('img');
        img.className = 'ai-anchor-thumb';
        img.src = `/media/output/${encodeURIComponent(ep.id)}/${a.relPath}?t=${Date.now()}`;
        img.alt = a.name;
        card.append(img);
      }
      const desc = document.createElement('p');
      desc.className = 'hint';
      desc.style.margin = '0';
      desc.textContent = a.description || a.imagePrompt;
      const act = document.createElement('div');
      act.className = 'ai-shot-actions';
      const cp = document.createElement('button');
      cp.type = 'button';
      cp.className = 'btn';
      cp.textContent = 'Chép prompt ảnh';
      cp.addEventListener('click', async () => {
        const ok = await copyText(a.imagePrompt || a.description);
        toast(ok ? `Đã chép prompt ảnh neo ${a.tag}.` : 'Không sao chép được.', ok ? 'ok' : 'error');
      });
      const lbl = document.createElement('label');
      lbl.className = 'file-pick-label';
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp';
      inp.addEventListener('change', () => {
        const f = inp.files?.[0];
        if (f) uploadAnchorFile(ep.id, a.id, f);
      });
      lbl.append(inp, document.createTextNode('Tải ảnh lên'));
      act.append(cp, lbl);
      card.append(desc, act);
      anchorsList.append(card);
    });
    chainData.forEach((c) => {
      const card = document.createElement('div');
      card.className = 'ai-anchor-card';
      const head = document.createElement('div');
      head.className = 'ai-shot-top';
      head.innerHTML = `<strong>Chain Cảnh ${c.fromSceneId} → ${c.sceneId}</strong><span class="badge${c.exists ? ' ok' : ''}">${c.exists ? 'Đã trích khung' : c.sourceClipReady ? 'Sẵn sàng trích' : 'Chờ clip trước'}</span>`;
      card.append(head);
      if (c.exists) {
        const img = document.createElement('img');
        img.className = 'ai-anchor-thumb';
        img.src = `/media/output/${encodeURIComponent(ep.id)}/${c.relPath}?t=${Date.now()}`;
        img.alt = `Chain ${c.fromSceneId} -> ${c.sceneId}`;
        card.append(img);
      }
      const p = document.createElement('p');
      p.className = 'hint';
      p.style.margin = '0';
      p.textContent = c.relPath;
      card.append(p);
      anchorsList.append(card);
    });
  } else {
    anchorsBox.hidden = true;
    anchorsList.replaceChildren();
  }

  const list = $('#ai-shots-list');
  list.replaceChildren();
  est.shots.forEach((shot) => {
    const card = document.createElement('div');
    card.className = 'ai-shot-card';

    const top = document.createElement('div');
    top.className = 'ai-shot-top';
    const badgeClass = shot.status === 'needs_generation' ? 'badge' : 'badge ok';
    const statusText = shot.status === 'local_clip' ? 'Đã có clip' : shot.status === 'cached' ? 'Cached SHA-256' : est.provider === 'google-flow' ? `Chờ Flow (${shot.flowCredits} cr)` : `Chờ API ($${shot.usdCost.toFixed(2)})`;
    top.innerHTML = `<strong>Cảnh ${shot.sceneId} · ${shot.beat} (${shot.sceneDurationSec.toFixed(1)}s)</strong><span><span class="ai-continuity-pill">${continuityBadgeLabel(shot)}</span> <span class="${badgeClass}">${statusText}</span></span>`;

    const nar = document.createElement('p');
    nar.className = 'hint';
    nar.style.margin = '0';
    nar.textContent = `Thoại: ${shot.narration}`;

    const pre = document.createElement('pre');
    pre.className = 'ai-shot-prompt';
    pre.textContent = shot.fullPrompt || '(Chưa có aiShot.prompt)';

    const actions = document.createElement('div');
    actions.className = 'ai-shot-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn';
    copyBtn.textContent = 'Sao chép prompt';
    copyBtn.addEventListener('click', async () => {
      const ok = await copyText(shot.fullPrompt);
      toast(ok ? `Đã chép prompt cảnh ${shot.sceneId} để dán vào Google Flow.` : 'Không sao chép được.', ok ? 'ok' : 'error');
    });

    const fileLbl = document.createElement('label');
    fileLbl.className = 'file-pick-label';
    const fileInp = document.createElement('input');
    fileInp.type = 'file';
    fileInp.accept = 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm';
    fileInp.addEventListener('change', () => {
      const f = fileInp.files?.[0];
      if (f) uploadClipFile(ep.id, shot.sceneId, f);
    });
    fileLbl.append(fileInp, document.createTextNode('Tải clip lên / Kéo thả'));

    actions.append(copyBtn, fileLbl);

    if (status.recentDownloads?.length) {
      const dlSel = document.createElement('select');
      dlSel.setAttribute('aria-label', `Chọn file từ Downloads cho cảnh ${shot.sceneId}`);
      status.recentDownloads.forEach((d) => {
        const o = document.createElement('option');
        o.value = d.filename;
        o.textContent = `${d.filename} (${d.sizeMb} MB)`;
        dlSel.append(o);
      });
      const impBtn = document.createElement('button');
      impBtn.type = 'button';
      impBtn.className = 'btn';
      impBtn.textContent = 'Gán từ Downloads';
      impBtn.addEventListener('click', async () => {
        impBtn.disabled = true;
        const out = await post(`/api/episodes/${encodeURIComponent(ep.id)}/ai-import-download`, {
          sceneId: shot.sceneId,
          filename: dlSel.value,
        });
        impBtn.disabled = false;
        if (!out.ok) {
          toast(out.error ?? 'Lỗi gán clip', 'error');
          return;
        }
        toast(`Đã gán ${dlSel.value} vào cảnh ${shot.sceneId}.`);
        await loadOverview();
        renderEpisodes();
      });
      actions.append(dlSel, impBtn);
    }

    card.addEventListener('dragover', (e) => { e.preventDefault(); card.classList.add('drag-over'); });
    card.addEventListener('dragleave', () => card.classList.remove('drag-over'));
    card.addEventListener('drop', (e) => {
      e.preventDefault();
      card.classList.remove('drag-over');
      const f = e.dataTransfer?.files?.[0];
      if (f) uploadClipFile(ep.id, shot.sceneId, f);
    });

    card.append(top, nar, pre, actions);
    list.append(card);
  });
}

function renderEpisodes() {
  const ul = $('#episode-list');
  ul.replaceChildren();
  state.overview.episodes.forEach((e) => {
    const li = document.createElement('li');
    li.className = 'ep-item';
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(state.selectedEpisode === e.id));
    const qa = e.qaIssueCount == null ? '' : e.qaIssueCount === 0 ? `<span class="badge ok">${t('qaClean')}</span>` : `<span class="badge bad">${e.qaIssueCount} ${t('qaErrors')}</span>`;
    const fin = e.hasFinalMp4 ? `<span class="badge ok">${t('hasFinal')}</span>` : `<span class="badge">${t('notRendered')}</span>`;
    const langTag = `<span class="badge">${String(e.language || 'vi').toUpperCase()}</span>`;
    b.innerHTML = `<strong></strong><span class="ep-meta"><span class="badge"></span>${langTag}<span></span>${qa}${fin}</span>`;
    b.firstChild.textContent = `${e.id} · ${e.title}`;
    b.querySelector('.badge').textContent = getEngineLabel(e.engine);
    const durStr = e.totalDurationSec
      ? (e.targetDurationSec ? ` · ${e.totalDurationSec.toFixed(0)}/${e.targetDurationSec} ${t('secUnit')}` : ` · ${e.totalDurationSec.toFixed(0)} ${t('secUnit')}`)
      : (e.targetDurationSec ? ` · ${e.targetDurationSec} ${t('secUnit')}` : '');
    b.querySelector('.ep-meta > span:nth-child(3)').textContent = `${e.shots} ${t('shotsUnit')}${durStr}`;
    b.addEventListener('click', () => { state.selectedEpisode = e.id; renderEpisodes(); });
    li.append(b);
    ul.append(li);
  });
  renderStage();
}

function renderStage() {
  const e = state.overview.episodes.find((x) => x.id === state.selectedEpisode);
  const video = $('#ep-video');
  const audio = $('#ep-audio');
  const thumbs = $('#ep-thumbs');
  const pipe = $('#pipeline');
  thumbs.replaceChildren();
  pipe.replaceChildren();
  if (!e) {
    $('#h-stage').textContent = t('hStageDefault');
    $('#ai-workbench').hidden = true;
    video.hidden = true; audio.hidden = true;
    return;
  }
  $('#h-stage').textContent = `${e.id} · ${e.title}`;
  const bust = `?t=${e.mtimeMs}`;
  const base = `/media/output/${e.id}`;
  const vSrc = e.hasFinalMp4 ? `${base}/final.mp4${bust}` : e.hasVideoRaw ? `${base}/video_raw.mp4${bust}` : '';
  if (vSrc) { if (!video.src.endsWith(vSrc)) video.src = vSrc; video.hidden = false; } else { video.removeAttribute('src'); video.hidden = true; }
  if (e.hasAudioPreview) { audio.src = `${base}/audio_mastered.mp3${bust}`; audio.hidden = false; } else { audio.removeAttribute('src'); audio.hidden = true; }
  const isUiEn = getUiLang() === 'en';
  [['hasStillsQa', 'stills_qa.jpg', isUiEn ? 'Stills QA' : 'Ảnh QA'], ['hasQaGrid', 'qa_grid.jpg', isUiEn ? 'QA Grid' : 'Lưới khung hình'], ['hasCharSheet', 'bang_nhan_vat.png', isUiEn ? 'Character Sheet' : 'Bảng nhân vật']].forEach(([flag, file, label]) => {
    if (!e[flag]) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.textContent = label;
    b.addEventListener('click', () => openImage(`${base}/${file}${bust}`, `${e.id}: ${label}`));
    thumbs.append(b);
  });
  getActionButtons().forEach(([action, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn${action === 'render' ? ' primary' : ''}`;
    b.textContent = label;
    b.dataset.action = action;
    if (action === 'sheet' && e.engine !== 'threejs-2d3d') {
      b.disabled = true;
      b.title = 'Chỉ áp dụng cho kiểu hoạt hình 3D';
    }
    if (action === 'dry-run' && e.engine !== 'ai-video') {
      b.disabled = true;
      b.title = 'Chỉ áp dụng cho Video AI (Phase 3)';
    }
    b.addEventListener('click', () => {
      if (action === 'render' && e.engine === 'ai-video' && state.aiStatus?.estimate) {
        const est = state.aiStatus.estimate;
        if (est.requiresPaidConfirmation) {
          pendingPaidRun = { episodeId: e.id, action, label };
          $('#cost-dialog-body').textContent = `Cần gọi API ${est.provider} (${est.model}) cho ${est.missingShots} cảnh còn thiếu. Chi phí ước tính: ~$${est.estimatedUsd.toFixed(2)} USD.`;
          costDialog.showModal();
          return;
        }
        if (est.provider === 'google-flow' && est.missingShots > 0) {
          toast(`Còn thiếu ${est.missingShots}/${est.totalShots} clip từ Google Flow. Hãy gán clip ở bên dưới hoặc bấm "Dựng nháp Mock".`, 'error');
          return;
        }
      }
      runAction(e.id, action, label);
    });
    pipe.append(b);
  });
  loadAiWorkbench(e.id).catch(() => {});
}

async function runAction(episodeId, action, label, extra = {}) {
  const r = await post('/api/run', { episodeId, action, ...extra });
  if (!r.ok) { toast(r.error ?? 'Không chạy được lệnh', 'error'); return; }
  state.telemetry?.refreshNow();
  document.querySelectorAll('#pipeline button').forEach((b) => { b.disabled = true; });
  $('#log').firstElementChild.textContent = `$ ${r.command}\n`;
  toast(`Đang chạy: ${label}`);
  clearInterval(state.jobTimer);
  state.jobTimer = setInterval(async () => {
    const res = await fetch(`/api/jobs/${r.jobId}`).then((x) => x.json());
    if (!res.ok) return;
    const j = res.job;
    const code = $('#log').firstElementChild;
    code.textContent = `$ ${j.command}\n${j.output}`;
    $('#log').scrollTop = $('#log').scrollHeight;
    if (j.status !== 'running') {
      clearInterval(state.jobTimer);
      toast(j.status === 'done' ? `Xong: ${label}` : `Lỗi khi chạy: ${label} (mã ${j.exitCode})`, j.status === 'done' ? 'ok' : 'error');
      await loadOverview();
      renderEpisodes();
      state.telemetry?.refreshNow();
    }
  }, 1000);
}

/* ---------- Boot ---------- */
function applyBridgeText() {
  if (!state.overview) return;
  const on = state.overview.antigravityBridgeAvailable;
  const el = $('#bridge-state');
  el.dataset.online = String(on);
  el.textContent = on ? t('bridgeOnline') : t('bridgeOffline');
  $('#send-hint').textContent = on ? t('sendOnlineHint') : t('sendOfflineHint');
}

async function loadOverview() {
  state.overview = await fetch('/api/overview').then((r) => r.json());
  applyBridgeText();
}

function refreshUiLanguage() {
  applyStaticI18n();
  applyBridgeText();
  renderPickers();
  setEngine(state.engine);
  setBriefMode(state.briefMode);
  const ov = state.overview;
  if (ov) {
    const themeInfo = getThemeInfo();
    const provInfo = getProviderInfo();
    const curTheme = $('#f-theme').value;
    const curProv = $('#f-ai-provider').value;
    const fill = (sel, items, label) => {
      sel.replaceChildren();
      items.forEach((v) => { const o = document.createElement('option'); o.value = v; o.textContent = label(v); sel.append(o); });
    };
    fill($('#f-theme'), ov.phase2.themes, (id) => themeInfo[id]?.[0] ?? id);
    if (curTheme) $('#f-theme').value = curTheme;
    fill($('#f-ai-provider'), ov.phase3.providers, (id) => provInfo[id]?.[0] ?? id);
    if (curProv) $('#f-ai-provider').value = curProv;
  }
  updateFormDurationEstimate();
  renderEpisodes();
  refreshFrame();
  $('#play-btn').textContent = state.playing ? t('pause') : t('play');
}

document.querySelectorAll('#ui-lang-switch button').forEach((b) => {
  b.addEventListener('click', () => setUiLang(b.dataset.uiLang));
});
onUiLangChange(() => refreshUiLanguage());

async function boot() {
  document.documentElement.lang = getUiLang();
  applyStaticI18n();
  try {
    const { initAgentMonitor } = await import('/agent_graph.js');
    state.telemetry = initAgentMonitor({ onOpenTab: () => selectTab($('#tab-monitor')) });
  } catch {
    const badge = $('#topbar-telemetry-badge');
    if (badge) badge.textContent = 'Telemetry offline';
  }
  await loadOverview();
  renderPickers();
  setupForm();
  setEngine('hyperframes-remotion');
  state.selectedEpisode = state.overview.episodes[0]?.id ?? null;
  setPlaying(true);
}

boot().catch((err) => toast(`Không tải được dữ liệu: ${err.message}`, 'error'));
