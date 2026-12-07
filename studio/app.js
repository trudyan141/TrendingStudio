import {
  applyStaticI18n,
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
import {
  createInlineProgress,
  parseJobProgress,
  pollServerProgress,
  startGlobalTask,
  uploadWithProgress,
  withButtonLoading,
} from '/progress.js';
import { mountDubPanel } from '/dub.js';
import { mountEpisodeEditor } from '/episode_editor.js';
import {
  enqueueQueueJob,
  getEpisodeQueueJob,
  highlightQueueJob,
  initQueueStudio,
  renderQueueDashboard,
} from '/queue.js';
import { getRecapStyleLabel, mountRecapPanel } from '/recap.js';
import { openThumbnailStudio } from '/thumbnail.js';
import { attachVoicePlayButton, wrapVoiceSelectWithPlay } from '/voice_preview.js';

const $ = (sel, root = document) => root.querySelector(sel);

const STARTERS = {
  auto: ['Bí mật tâm lý giá 99k khiến bạn mua nhiều hơn', 'Vì sao đường băng sân bay không bao giờ thẳng tắp hoàn toàn', 'Cách người Nhật tiết kiệm tiền mà không thấy thiếu thốn'],
  'hyperframes-remotion': ['Vì sao lạm phát làm tiền tiết kiệm mất giá', 'Quy tắc 72: nhân đôi tiền trong 3 giây', 'So sánh lãi suất ngân hàng và trái phiếu'],
  'threejs-2d3d': ['Một nghịch lý thống kê đời thường', 'Câu chuyện hiệu ứng ngược trong kinh doanh', 'Vì sao thiết kế quen thuộc lại tồn tại'],
  'ai-video': ['Thành phố dưới biển sâu sẽ trông như thế nào vào năm 2090', 'Hành trình 1 giọt nước từ đại dương đến đám mây trong 60 giây', 'Nếu Trái Đất ngừng quay trong 5 giây điều gì xảy ra'],
  'shadiao-bear': [
    'Tông môn phế vật nhưng ký chủ điểm danh 10 năm đạt Đại Đế, bị sư huynh ép quỳ liền mở trận pháp Long Dương Cổ Giới',
    'Mạt thế Zombie: Đồng đội phản bội đẩy main ra làm mồi, ai ngờ main thức tỉnh hệ thống kho súng vô hạn',
    'Huyền huyễn: Kiểm tra thiên phú ra cấp F bị cười nhạo, quay lưng triệu hồi Vạn Kiếm Quy Tông chấn động đấu trường',
  ],
};

const STARTERS_EN = {
  auto: ['Why 99 cents psychology makes you spend more', 'Why airport runways are never perfectly straight', 'The Cobra Effect: when fixing a problem makes it worse'],
  'hyperframes-remotion': ['Why a 2% annual fee eats 40% of your retirement', 'The Rule of 72: double your money in 3 seconds', 'Compound interest vs inflation over 20 years'],
  'threejs-2d3d': ['A counterintuitive everyday statistics paradox', 'Why a tiny design change doubled waiting room satisfaction', 'The unintended consequence that backfired on a whole town'],
  'ai-video': ['What a deep-ocean city could look like in 2090', 'The 60-second journey of one raindrop from ocean to cloud', 'What happens if Earth stops spinning for 5 seconds'],
  'shadiao-bear': [
    'Trash-ranked sect disciple secretly reached Great Emperor via 10-year check-in system and unleashes Dark Domain',
    'Zombie apocalypse: betrayed by teammates, MC unlocks infinite tactical arsenal system',
  ],
};

const FLOW_TIER_LABELS = {
  veo3_fast: 'Veo 3.1 Fast (20 cr Pro / 10 cr Ultra)',
  veo3_quality: 'Veo 3.1 Quality (100 cr / clip)',
  veo3_lite: 'Veo 3.1 Lite (10 cr / clip)',
};

const state = {
  overview: null,
  briefMode: 'manual',
  engine: 'threejs-2d3d',
  selectedFormatId: 'threejs-2d3d',
  activeViralDna: null,
  activeTopicTrend: null,
  template: 'hook_stat',
  theme: 'emerald_wealth',
  transition: 'slide_up',
  aiProvider: 'google-flow',
  aiModel: 'veo3_fast',
  aiFlowPlan: 'pro',
  aiStyle: 'cinematic_doc',
  aiSubtitleStyle: 'karaoke_gold',
  language: 'vi',
  autoDurationSec: 0,
  targetDurationSec: 90,
  storyStyle: 'S0',
  storyMode: 'auto',
  hostVaultId: '',
  storyStyleTab: 'A',
  storyStyleCat: 'all',
  manualAspectOverride: false,
  playing: false,
  t: 0,
  lastTick: 0,
  frameReady: false,
  selectedEpisode: null,
  aiStatus: null,
  jobTimer: null,
  telemetry: null,
  trends: null,
};

const DURATION = 6;

/* ---------- Toasts and announcements ---------- */
function announce(msg) {
  if (typeof document.ariaNotify === 'function') document.ariaNotify(msg);
  else $('#sr-live').textContent = msg;
}

function openAiConnectionSettings() {
  window.dispatchEvent(new CustomEvent('studio:open-settings'));
}

function toast(msg, kind = 'ok', opts = {}) {
  const region = $('#toast-region');
  const el = document.createElement('div');
  el.className = 'toast';
  el.dataset.kind = kind;
  el.setAttribute('popover', 'manual');
  el.id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const p = document.createElement('p');
  p.textContent = msg;
  el.append(p);
  if (opts?.actionLabel && typeof opts.onAction === 'function') {
    const act = document.createElement('button');
    act.type = 'button';
    act.className = 'toast-action';
    act.textContent = opts.actionLabel;
    act.addEventListener('click', () => {
      try { el.hidePopover(); } catch { el.remove(); }
      opts.onAction();
    });
    el.append(act);
  }
  const close = document.createElement('button');
  close.type = 'button';
  close.setAttribute('aria-label', 'Đóng thông báo');
  close.textContent = 'Đóng';
  close.setAttribute('popovertarget', el.id);
  close.setAttribute('popovertargetaction', 'hide');
  el.append(close);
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

/* ---------- Persistent UI State (localStorage + Backend file for Web & Tauri App) ---------- */
const UI_STATE_STORAGE_KEY = 'trendingstudio_ui_state_v1';
const isMonitorPopout = location.pathname === '/monitor' || location.pathname === '/monitor.html';
let isRestoringUiState = false;
let saveUiStateTimer = null;

function collectUiStateSnapshot() {
  const activeTabEl = tabs.find((tEl) => tEl.ariaSelected === 'true');
  return {
    updatedAt: Date.now(),
    activeTabId: activeTabEl?.id || 'tab-trends',
    selectedEpisode: state.selectedEpisode || null,
    epFilter: { ...epFilter },
    briefMode: state.briefMode,
    engine: state.engine,
    selectedFormatId: state.selectedFormatId || null,
    language: state.language,
    targetDurationSec: state.targetDurationSec,
    autoDurationSec: state.autoDurationSec,
    theme: state.theme,
    template: state.template,
    aiProvider: state.aiProvider,
    aiModel: state.aiModel,
    aiStyle: state.aiStyle,
    aiFlowPlan: state.aiFlowPlan,
    voiceCategory: state.voiceCategory || 'all',
    voice: $('#f-voice')?.value || '',
    bgmCategory: state.bgmCategory || 'all',
    bgm: $('#f-bgm')?.value || '',
    autoBgm: Boolean($('#f-auto-bgm')?.checked ?? true),
    topic: $('#f-topic')?.value || '',
    notes: $('#f-notes')?.value || '',
  };
}

function scheduleSaveUiState(immediateLocal = true) {
  if (isRestoringUiState || isMonitorPopout) return;
  const snap = collectUiStateSnapshot();
  if (immediateLocal) {
    try { localStorage.setItem(UI_STATE_STORAGE_KEY, JSON.stringify(snap)); } catch { /* ignore */ }
  }
  if (saveUiStateTimer) clearTimeout(saveUiStateTimer);
  saveUiStateTimer = setTimeout(() => {
    saveUiStateTimer = null;
    try {
      fetch('/api/ui-state', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: collectUiStateSnapshot() }),
        keepalive: true,
      }).catch(() => {});
    } catch { /* ignore */ }
  }, 350);
}

async function loadSavedUiState() {
  let localSnap = null;
  try {
    const raw = localStorage.getItem(UI_STATE_STORAGE_KEY);
    if (raw) localSnap = JSON.parse(raw);
  } catch { /* ignore */ }

  let serverSnap = null;
  try {
    const res = await fetch('/api/ui-state').then((r) => r.json());
    if (res?.ok && res.state && typeof res.state === 'object' && Object.keys(res.state).length) {
      serverSnap = res.state;
    }
  } catch { /* ignore */ }

  if (!localSnap) return serverSnap;
  if (!serverSnap) return localSnap;
  return (Number(serverSnap.updatedAt) || 0) > (Number(localSnap.updatedAt) || 0) ? serverSnap : localSnap;
}

function applySavedUiState(saved) {
  if (!saved || typeof saved !== 'object') return;
  isRestoringUiState = true;
  try {
    if (saved.language === 'en' || saved.language === 'vi') {
      setLanguage(saved.language);
    }
    if (saved.engine && ['threejs-2d3d', 'hyperframes-remotion', 'ai-video', 'shadiao-bear'].includes(saved.engine)) {
      state.selectedFormatId = saved.selectedFormatId || saved.engine;
      const fEng = $('#f-engine');
      if (fEng) fEng.value = saved.engine;
      setEngine(saved.engine);
    }
    if (saved.briefMode === 'auto' || saved.briefMode === 'manual') {
      setBriefMode(saved.briefMode);
    }
    if (typeof saved.autoDurationSec === 'number') {
      setAutoDuration(saved.autoDurationSec);
    }
    if (typeof saved.targetDurationSec === 'number' && saved.targetDurationSec >= 8 && saved.targetDurationSec <= 1200) {
      state.targetDurationSec = Math.round(saved.targetDurationSec);
      const fDur = $('#f-duration');
      if (fDur) fDur.value = String(state.targetDurationSec);
      syncDurationButtons('#form-dur-row', state.targetDurationSec);
    }
    if (saved.aiProvider && $('#f-ai-provider')) {
      state.aiProvider = saved.aiProvider;
      $('#f-ai-provider').value = saved.aiProvider;
      if ($('#f-auto-provider')) $('#f-auto-provider').value = saved.aiProvider;
      syncFormAiModels(saved.aiModel || state.aiModel);
    }
    if (saved.aiStyle) {
      state.aiStyle = saved.aiStyle;
      if ($('#f-ai-style')) $('#f-ai-style').value = saved.aiStyle;
    }
    if (saved.voiceCategory) state.voiceCategory = saved.voiceCategory;
    renderVoiceFilterAndSelect(saved.voice || undefined);
    if (saved.bgmCategory) state.bgmCategory = saved.bgmCategory;
    if (typeof window.__renderBgmFilterAndSelect === 'function') {
      window.__renderBgmFilterAndSelect(saved.bgm || undefined);
    } else if (saved.bgm && $('#f-bgm')) {
      $('#f-bgm').value = saved.bgm;
    }
    if (typeof saved.autoBgm === 'boolean' && $('#f-auto-bgm')) {
      $('#f-auto-bgm').checked = saved.autoBgm;
    }
    if (typeof saved.topic === 'string' && $('#f-topic')) $('#f-topic').value = saved.topic;
    if (typeof saved.notes === 'string' && $('#f-notes')) $('#f-notes').value = saved.notes;

    if (saved.epFilter && typeof saved.epFilter === 'object') {
      Object.assign(epFilter, {
        q: String(saved.epFilter.q ?? ''),
        engine: String(saved.epFilter.engine ?? 'all'),
        kind: String(saved.epFilter.kind ?? 'all'),
        lang: String(saved.epFilter.lang ?? 'all'),
        ypp: String(saved.epFilter.ypp ?? 'all'),
        status: String(saved.epFilter.status ?? 'all'),
      });
      if ($('#ep-search')) $('#ep-search').value = epFilter.q;
      if ($('#ep-filter-engine')) $('#ep-filter-engine').value = epFilter.engine;
      if ($('#ep-filter-kind')) $('#ep-filter-kind').value = epFilter.kind;
      if ($('#ep-filter-lang')) $('#ep-filter-lang').value = epFilter.lang;
      if ($('#ep-filter-ypp')) $('#ep-filter-ypp').value = epFilter.ypp;
      if ($('#ep-filter-status')) $('#ep-filter-status').value = epFilter.status;
    }
    if (saved.selectedEpisode && state.overview?.episodes?.some((x) => x.id === saved.selectedEpisode)) {
      state.selectedEpisode = saved.selectedEpisode;
    }
    updateFormDurationEstimate();
    updatePrompt();
    if (!isMonitorPopout && saved.activeTabId) {
      const targetTab = $(`#${saved.activeTabId}`);
      if (targetTab) selectTab(targetTab);
    }
  } finally {
    isRestoringUiState = false;
  }
}

window.addEventListener('beforeunload', () => {
  if (isMonitorPopout) return;
  try { localStorage.setItem(UI_STATE_STORAGE_KEY, JSON.stringify(collectUiStateSnapshot())); } catch { /* ignore */ }
});

/* ---------- Tabs ---------- */
const tabs = [...document.querySelectorAll('.tablist button')];
const panels = tabs.map((tEl) => document.querySelector(`[role="tabpanel"][aria-labelledby="${tEl.id}"]`));

function selectTab(tab, focus = false) {
  if (!tab) return;
  if (isMonitorPopout && tab.id !== 'tab-monitor') return;
  tabs.forEach((tEl, i) => {
    const on = tEl === tab;
    tEl.ariaSelected = String(on);
    tEl.toggleAttribute('focusgroupstart', on);
    if (on) { panels[i].hidden = false; panels[i].tabIndex = 0; }
    else { panels[i].hidden = 'until-found'; panels[i].removeAttribute('tabindex'); }
  });
  if (focus) tab.focus();
  if (tab.id === 'tab-manage') {
    renderEpisodes();
    loadOverview().then(() => renderEpisodes()).catch(() => {});
  }
  if (tab.id === 'tab-create' && state.engine === 'hyperframes-remotion') refreshFrame();
  scheduleSaveUiState();
}

tabs.forEach((tEl, i) => {
  tEl.addEventListener('click', () => selectTab(tEl));
  if (!('focusGroup' in HTMLElement.prototype)) {
    tEl.addEventListener('keydown', (e) => {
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

/* ---------- Preview Monitor (Tab 2 Create & Formats) ---------- */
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

function setT(sec) {
  state.t = Math.max(0, Math.min(DURATION - 0.01, sec));
  $('#scrub').value = String(Math.round((state.t / DURATION) * 1000));
  if (state.frameReady && !frame.hidden) frame.contentWindow.renderFrame(state.t);
}

function tick(now) {
  if (!state.playing) return;
  const dt = (now - state.lastTick) / 1000;
  state.lastTick = now;
  let next = state.t + dt;
  if (next >= DURATION - 0.02) next = 0;
  setT(next);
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
  const isAi = mode === 'aicard';
  $('#frame-wrap').hidden = !isFrame;
  $('#ai-preview-card').hidden = !isAi;
  monitorVideo.hidden = isFrame || isAi;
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

function estimateAiStats(sec, provider, model, flowPlan) {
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

function renderAiPreview() {
  const est = estimateAiStats(state.targetDurationSec, state.aiProvider, state.aiModel, state.aiFlowPlan);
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
    monitorVideo.src = `/media/output/${sampleEp.id}/${encodeURIComponent(sampleEp.latestVideoFile || 'final.mp4')}?t=${sampleEp.mtimeMs}`;
    showMonitor('video', `${isUiEn ? 'AI Cinema Sample' : 'Mẫu Video AI'}: ${sampleEp.title}`);
    return;
  }

  const card = $('#ai-preview-card');
  const styleObj = state.overview.phase3.visualStyles.find((s) => s.id === state.aiStyle);
  card.innerHTML = `
    <div>
      <span class="p3-badge-pill">9:16 · AI CINEMA VIDEO</span>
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
  showMonitor('aicard', pInfo[0]);
}

/* ---------- Format Library & Pickers (Tab 2) ---------- */
function renderFormatCards() {
  const box = $('#format-cards');
  if (!box || !state.overview) return;
  box.replaceChildren();
  const isUiEn = getUiLang() === 'en';
  const formats = state.overview.formats ?? [];

  for (const fmt of formats) {
    const card = document.createElement('div');
    card.className = `engine-card-wrap${fmt.builtIn ? '' : ' is-custom'}`;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'engine-card';
    btn.dataset.formatId = fmt.id;
    btn.setAttribute('aria-pressed', String(state.selectedFormatId === fmt.id));

    const title = document.createElement('strong');
    title.textContent = isUiEn ? (fmt.nameEn || fmt.name) : fmt.name;
    const desc = document.createElement('span');
    desc.textContent = isUiEn ? (fmt.descriptionEn || fmt.description) : fmt.description;
    const cost = document.createElement('em');
    cost.textContent = isUiEn ? (fmt.costLabelEn || fmt.costLabel) : fmt.costLabel;

    btn.append(title, desc, cost);
    btn.addEventListener('click', () => selectFormat(fmt));
    card.append(btn);

    if (!fmt.builtIn) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'fmt-del-btn';
      del.title = isUiLangEn() ? 'Delete custom format' : 'Xoá dạng video tự lưu';
      del.textContent = '×';
      del.addEventListener('click', (ev) => {
        ev.stopPropagation();
        withButtonLoading(del, '…', async () => {
          await fetch(`/api/formats/${encodeURIComponent(fmt.id)}`, { method: 'DELETE' });
          await loadOverview();
          renderFormatCards();
          state.trends?.refreshCachedList();
          toast(`Đã xoá dạng "${fmt.name}".`);
        });
      });
      card.append(del);
    }

    box.append(card);
  }
}

function isUiLangEn() {
  return getUiLang() === 'en';
}

function selectFormat(fmt) {
  state.selectedFormatId = fmt.id;
  const eng = fmt.baseEngine === 'custom' ? 'threejs-2d3d' : fmt.baseEngine;
  setEngine(eng);
  if (fmt.viralDna) state.activeViralDna = fmt.viralDna;
  if (fmt.defaults?.targetDurationSec) {
    state.targetDurationSec = Math.min(1200, Math.max(8, fmt.defaults.targetDurationSec));
    $('#f-duration').value = String(state.targetDurationSec);
  }
  $('#f-engine').value = eng;
  onEngineFieldChange(true);
  suggestId();
  renderFormatCards();
  renderDnaBanner();
  updateFormDurationEstimate();
  updatePrompt();
}

function setEngine(engine) {
  state.engine = engine;
  $('#motion-picker').hidden = engine !== 'hyperframes-remotion';
  const ssPicker = $('#story-style-picker');
  if (ssPicker) ssPicker.hidden = engine !== 'threejs-2d3d';
  $('#ai-picker').hidden = engine !== 'ai-video';
  if (engine === 'hyperframes-remotion') {
    showMonitor('frame', `${t('previewSamplePrefix')} ${getTemplateInfo()[state.template]?.[0] ?? state.template}`);
  } else if (engine === 'threejs-2d3d' || engine === 'shadiao-bear') {
    const firstSample = state.overview?.episodes?.find((e) => e.engine === engine && e.hasFinalMp4);
    if (firstSample) {
      monitorVideo.src = `/media/output/${firstSample.id}/${encodeURIComponent(firstSample.latestVideoFile || 'final.mp4')}?t=${firstSample.mtimeMs}`;
      showMonitor('video', firstSample.title);
    } else {
      showMonitor('video', engine === 'shadiao-bear'
        ? (isUiLangEn() ? '🐼 Shadiao Bear 2D Story Engine ready — create & preview' : '🐼 Engine Hoạt hình Gấu đã sẵn sàng — tạo tập để xem trước')
        : (isUiLangEn() ? 'Pick a sample episode to preview' : 'Chọn một tập mẫu để xem lại'));
    }
  } else {
    renderAiPreview();
  }
}

function renderDnaBanner() {
  const banner = $('#active-dna-banner');
  if (!banner) return;
  if (!state.activeViralDna && !state.activeTopicTrend && state.selectedFormatId === state.engine) {
    banner.hidden = true;
    banner.replaceChildren();
    return;
  }
  banner.hidden = false;
  banner.replaceChildren();
  const txt = document.createElement('span');
  if (state.activeTopicTrend && !state.activeViralDna) {
    const hasSum = Boolean(state.activeTopicTrend.summary || state.activeTopicTrend.keyPoints?.length);
    txt.textContent = `📰 Đang bám theo Chủ đề nóng: "${state.activeTopicTrend.title}"${hasSum ? ' (đã kèm tóm tắt Gemini + 3 ý chính + link gốc)' : ' (đã kèm link gốc)'}`;
  } else if (state.activeViralDna) {
    txt.textContent = `🧬 Đang bám theo DNA Video Hot: "${state.activeViralDna.sourceTitle || state.activeViralDna.id}" (Nội dung mới 100%)`;
  } else {
    txt.textContent = `📌 Đang dùng Dạng Video đã lưu: ${state.selectedFormatId}`;
  }
  const clr = document.createElement('button');
  clr.type = 'button';
  clr.className = 'btn btn-sm';
  clr.textContent = state.activeTopicTrend && !state.activeViralDna ? 'Gỡ chủ đề' : 'Gỡ DNA';
  clr.addEventListener('click', () => {
    state.activeViralDna = null;
    state.activeTopicTrend = null;
    if (state.selectedFormatId !== state.engine) state.selectedFormatId = state.engine;
    renderFormatCards();
    renderDnaBanner();
    updatePrompt();
  });
  banner.append(txt, clr);
}

function renderPickers() {
  const ov = state.overview;
  const tplInfo = getTemplateInfo();
  const themeInfo = getThemeInfo();
  const transLabel = getTransitionLabels();
  const provInfo = getProviderInfo();

  renderFormatCards();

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
      $('#f-theme').value = id;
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

  // 19 Storytelling Style Gallery Picker (S0 Featured Banner + Tab A + Tab B + IntersectionObserver)
  renderStoryStylePicker();

  // AI Cinema pickers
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
      $('#f-ai-provider').value = pid;
      pGrid.querySelectorAll('.provider-card').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      state.aiModel = fillP3Model($('#p3-model'), pid);
      syncFormAiModels(state.aiModel);
      $('#p3-plan-wrap').hidden = pid !== 'google-flow';
      renderAiPreview();
      updatePrompt();
    });
    pGrid.append(b);
  });
  state.aiModel = fillP3Model($('#p3-model'), state.aiProvider, state.aiModel);
  $('#p3-plan-wrap').hidden = state.aiProvider !== 'google-flow';
  $('#p3-model').onchange = () => { state.aiModel = $('#p3-model').value; $('#f-ai-model').value = state.aiModel; renderAiPreview(); updatePrompt(); };
  $('#p3-flow-plan').onchange = () => { state.aiFlowPlan = $('#p3-flow-plan').value; $('#f-ai-plan').value = state.aiFlowPlan; renderAiPreview(); updatePrompt(); };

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
      $('#f-ai-style').value = st.id;
      sGrid.querySelectorAll('.tpl-btn').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      renderAiPreview();
      updatePrompt();
    });
    sGrid.append(b);
  });
}

function durationEstimateText(sec, engine, lang = state.language) {
  const s = Math.max(8, Math.min(1200, Number(sec) || 60));
  const isEn = String(lang || 'vi').startsWith('en');
  const minW = isEn ? Math.round(s * 2.35) : Math.round(s * 3.1);
  const maxW = isEn ? Math.round(s * 2.85) : Math.round(s * 3.45);
  const minFloor = s <= 25 ? 2 : 4;
  const minShots = s > 180 ? Math.max(22, Math.min(95, Math.round(s / 9.5))) : Math.max(minFloor, Math.round(s / (engine === 'ai-video' ? 8 : 8.5)));
  const maxShots = s > 180 ? Math.max(minShots + 6, Math.min(115, Math.round(s / 6.8))) : Math.max(minShots + (s <= 12 ? 0 : 1), Math.round(s / 5.5));
  const renderMin = engine === 'hyperframes-remotion' ? Math.max(0.5, s / 55) : Math.max(1, s / 22);
  const isUiEn = getUiLang() === 'en';
  const renderText = renderMin < 1.2 ? (isUiEn ? '~1 min' : '~1 phút') : (isUiEn ? `~${Math.round(renderMin)} min` : `~${Math.round(renderMin)} phút`);
  const longNote = s > 180
    ? (isUiEn ? ' · Chaptered DSL + Auto-Resume + 30s Hook Preview' : ' · Tự chia Chương DSL + Auto-Resume + Nghe thử Hook 30s')
    : '';
  if (isUiEn) {
    const langLabel = isEn ? 'English words (Edge Neural)' : 'Vietnamese words (VieNeu)';
    return `Est: ${minW}–${maxW} ${langLabel} · ${minShots}–${maxShots} shots · Render ${renderText}${longNote}`;
  }
  const langLabel = isEn ? 'từ tiếng Anh (Edge Neural)' : 'từ tiếng Việt (VieNeu)';
  return `Ước lượng: ${minW}–${maxW} ${langLabel} · ${minShots}–${maxShots} cảnh · Render ${renderText}${longNote}`;
}

function applyAutoAspectForDuration(sec) {
  if (state.manualAspectOverride || !sec || sec <= 0) return;
  const targetAspect = sec >= 180 ? '16:9' : '9:16';
  const sel3d = $('#f-3d-aspect');
  if (sel3d && sel3d.value !== targetAspect) {
    sel3d.value = targetAspect;
  }
}

let _styleObserver = null;
function getStyleImgObserver() {
  if (_styleObserver) return _styleObserver;
  if (typeof IntersectionObserver === 'undefined') return null;
  _styleObserver = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const img = entry.target;
      if (entry.isIntersecting && img.dataset.src && img.src !== img.dataset.src) {
        img.src = img.dataset.src;
      }
    }
  }, { rootMargin: '80px' });
  return _styleObserver;
}

function selectStoryStyle(styleId) {
  const styles = state.overview?.storyStyles || [];
  const spec = styles.find((s) => s.id === styleId) || styles[0];
  if (!spec) return;
  state.storyStyle = spec.id;

  // Sync character style & Host Lock visibility
  const charSel = $('#f-3d-char-style');
  if (charSel && spec.defaultCharacterStyle) charSel.value = spec.defaultCharacterStyle;
  const hostWrap = $('#f-3d-host-wrap');
  if (hostWrap) hostWrap.hidden = !spec.supportsHostLock;

  // Suggest matching BGM & Voice if option exists
  const bgmSel = $('#f-bgm');
  if (bgmSel && spec.recommendedBgm && [...bgmSel.options].some((o) => o.value === spec.recommendedBgm)) {
    bgmSel.value = spec.recommendedBgm;
  }
  const voiceSel = $('#f-voice');
  const recVoice = state.language === 'en' ? spec.recommendedVoiceEn : spec.recommendedVoiceVi;
  if (voiceSel && recVoice && [...voiceSel.options].some((o) => o.value === recVoice)) {
    voiceSel.value = recVoice;
  }

  renderStoryStylePicker();
  renderStarters();
  updatePrompt();
}

function buildStyleCardEl(spec, isFeatured = false) {
  const en = isUiLangEn();
  const card = document.createElement('div');
  card.className = isFeatured ? 'ss-featured-s0' : 'ss-card';
  card.setAttribute('role', 'button');
  card.setAttribute('tabindex', '0');
  card.setAttribute('aria-pressed', String(state.storyStyle === spec.id));
  const popId = `ss-pop-${spec.id}`;

  const thumb = document.createElement('div');
  thumb.className = 'ss-thumb';
  const img = document.createElement('img');
  img.alt = `${spec.id} · ${en ? spec.nameEn : spec.nameVi}`;
  img.loading = 'lazy';
  img.dataset.src = spec.previewAsset;
  const obs = getStyleImgObserver();
  if (obs && !isFeatured) obs.observe(img);
  else img.src = spec.previewAsset;
  thumb.append(img);

  const body = document.createElement('div');
  body.style.flex = '1';
  body.style.minWidth = '0';

  const head = document.createElement('div');
  head.className = 'ss-card-head';
  const title = document.createElement('span');
  title.className = 'ss-card-title';
  title.textContent = `${spec.id} · ${en ? spec.nameEn : spec.nameVi}`;
  const rightBox = document.createElement('div');
  rightBox.style.display = 'flex';
  rightBox.style.alignItems = 'center';
  rightBox.style.gap = '4px';

  const badge = document.createElement('span');
  badge.className = 'ss-badge';
  badge.textContent = en ? spec.badgeEn : spec.badgeVi;

  const tipBtn = document.createElement('button');
  tipBtn.type = 'button';
  tipBtn.className = 'ss-tip-btn';
  tipBtn.textContent = '?';
  tipBtn.title = en ? spec.tooltipEn : spec.tooltipVi;
  tipBtn.setAttribute('popovertarget', popId);
  tipBtn.addEventListener('click', (ev) => ev.stopPropagation());

  const pop = document.createElement('div');
  pop.id = popId;
  pop.className = 'ss-popover';
  pop.setAttribute('popover', 'hint');
  pop.innerHTML = `<strong>${spec.id} · ${en ? spec.nameEn : spec.nameVi}</strong><br>${en ? spec.tooltipEn : spec.tooltipVi}<br><small>🎵 BGM: ${spec.recommendedBgm} · 🎙️ ${en ? spec.recommendedVoiceEn : spec.recommendedVoiceVi}</small>`;

  rightBox.append(badge, tipBtn, pop);
  head.append(title, rightBox);

  const desc = document.createElement('p');
  desc.className = 'ss-desc';
  if (en) {
    desc.textContent = spec.shortDescEn;
  } else {
    desc.innerHTML = `${spec.visualTraitVi}<br><strong>Hợp chủ đề:</strong> ${spec.bestForVi}`;
  }

  body.append(head, desc);
  card.append(thumb, body);

  const pick = () => selectStoryStyle(spec.id);
  card.addEventListener('click', pick);
  card.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(); }
  });
  return card;
}

function renderStoryStylePicker() {
  const styles = state.overview?.storyStyles || [];
  const s0Box = $('#ss-featured-s0');
  const grid = $('#ss-grid');
  if (!s0Box || !grid || !styles.length) return;

  const s0 = styles.find((s) => s.id === 'S0');
  s0Box.replaceChildren();
  if (s0) {
    const el = buildStyleCardEl(s0, true);
    s0Box.className = '';
    s0Box.append(el);
  }

  document.querySelectorAll('#story-style-picker .ss-tab-btn').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.group === state.storyStyleTab));
  });
  document.querySelectorAll('#ss-filter-row .ss-filter-pill').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.cat === state.storyStyleCat));
  });

  grid.replaceChildren();
  const filtered = styles.filter((s) => {
    if (s.group !== state.storyStyleTab) return false;
    if (state.storyStyleCat !== 'all' && !(s.categoryTags || []).includes(state.storyStyleCat)) return false;
    return true;
  });
  filtered.forEach((spec) => grid.append(buildStyleCardEl(spec, false)));
}

function renderDurationPresets(selector, onPick, { includeAuto = false, customBarSel = null } = {}) {
  const box = $(selector);
  if (!box) return;
  box.replaceChildren();
  const isEn = getUiLang() === 'en';
  const currentVal = includeAuto ? state.autoDurationSec : state.targetDurationSec;

  const addPresetBtn = (sec, label, tooltip) => {
    const wrap = document.createElement('span');
    wrap.className = 'dur-btn-wrap';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = includeAuto ? 'dur-btn auto-dur-btn' : 'dur-btn';
    b.dataset.sec = String(sec);
    b.textContent = label;
    b.title = tooltip || label;
    b.setAttribute('aria-pressed', String(sec === currentVal));
    b.addEventListener('click', () => {
      if (customBarSel && $(customBarSel)) $(customBarSel).hidden = includeAuto;
      onPick(sec);
    });
    wrap.append(b);
    if (tooltip) {
      const popId = `dur-pop-${selector.replace(/[^a-z0-9]/gi, '')}-${sec}`;
      const pop = document.createElement('div');
      pop.id = popId;
      pop.className = 'ss-popover';
      pop.setAttribute('popover', 'hint');
      pop.textContent = tooltip;
      b.setAttribute('popovertarget', popId);
      wrap.append(pop);
    }
    box.append(wrap);
  };

  if (includeAuto) {
    addPresetBtn(0, isEn ? 'Auto (AI)' : 'Tự động (AI)', isEn ? 'AI picks the optimal duration for your topic & platform.' : 'AI tự chọn thời lượng tối ưu theo độ sâu chủ đề & nền tảng.');
  }
  getDurationPresets().forEach(([sec, label, tooltip]) => addPresetBtn(sec, label, tooltip));

  if (customBarSel) {
    const customBtn = document.createElement('button');
    customBtn.type = 'button';
    customBtn.className = includeAuto ? 'dur-btn auto-dur-btn' : 'dur-btn';
    customBtn.dataset.sec = 'custom';
    customBtn.textContent = isEn ? '⚙️ Custom' : '⚙️ Tùy chỉnh';
    customBtn.addEventListener('click', () => {
      const bar = $(customBarSel);
      if (bar) {
        bar.hidden = false;
        bar.querySelector('input')?.focus();
      }
    });
    box.append(customBtn);
  }
}

function syncDurationButtons(selector, currentSec) {
  document.querySelectorAll(`${selector} .dur-btn`).forEach((b) => {
    b.setAttribute('aria-pressed', String(Number(b.dataset.sec) === Number(currentSec)));
  });
}

function setAutoDuration(sec) {
  state.autoDurationSec = Math.max(0, Math.min(1200, Number(sec) || 0));
  document.querySelectorAll('#auto-dur-row .auto-dur-btn').forEach((b) => {
    b.setAttribute('aria-pressed', String(Number(b.dataset.sec) === state.autoDurationSec));
  });
  if (state.autoDurationSec > 0) applyAutoAspectForDuration(state.autoDurationSec);
  const estEl = $('#auto-dur-estimate');
  if (estEl) {
    estEl.textContent = state.autoDurationSec > 0
      ? durationEstimateText(state.autoDurationSec, $('#f-engine')?.value || state.engine)
      : '';
  }
  updatePrompt();
}

function formatVoiceOptionLabel(v, en) {
  const genderLbl = en ? (v.gender === 'female' ? 'F' : 'M') : (v.gender === 'female' ? 'Nữ' : 'Nam');
  const tone = en ? v.toneEn : v.toneVi;
  const ypp = v.yppBadge ? `${v.yppBadge} · ` : '';
  return `[${ypp}${v.categoryIcon} ${tone}] ${v.id} (${genderLbl} · ${v.region})`;
}

function createVoiceMorphStudioElement(opts = {}) {
  const en = isUiLangEn();
  const box = document.createElement('div');
  box.className = 'voice-studio-box';

  const builtinPool = (state.overview?.voiceCatalog?.vi ?? []).filter((v) => !v.isCustom);
  const bgmCats = state.overview?.bgmCategories ?? [];
  const yppTags = state.overview?.voiceYppTags ?? {};

  const modeTabs = document.createElement('div');
  modeTabs.className = 'voice-studio-tabs';
  let activePane = 'morph';
  const morphTabBtn = document.createElement('button');
  morphTabBtn.type = 'button';
  morphTabBtn.className = 'bgm-cat-btn';
  morphTabBtn.textContent = en ? '🧬 Voice Morph (🟢 YPP Safe)' : '🧬 Lai tạo giọng mới (🟢 YPP Safe 100%)';
  const cloneTabBtn = document.createElement('button');
  cloneTabBtn.type = 'button';
  cloneTabBtn.className = 'bgm-cat-btn';
  cloneTabBtn.textContent = en ? '🎤 Clone from Sample / Gemini' : '🎤 Clone từ file / Gemini Preview';
  modeTabs.append(morphTabBtn, cloneTabBtn);

  const guideP = document.createElement('p');
  guideP.className = 'hint';
  guideP.style.margin = '0';
  guideP.textContent = en
    ? 'How to use: 1. Pick a quick formula (or mix Voice A + B) → 2. Click 🔊 Preview → 3. Click 💾 Save to add to your voice list.'
    : 'Cách dùng nhanh: 1. Bấm công thức mẫu bên dưới (hoặc tự chỉnh A + B) → 2. Bấm 🔊 Nghe thử → 3. Bấm 💾 Lưu vào kho.';
  box.append(modeTabs, guideP);

  const morphPane = document.createElement('div');
  morphPane.className = 'step-ed-grid';
  const clonePane = document.createElement('div');
  clonePane.className = 'step-ed-grid';
  clonePane.hidden = true;

  const syncPane = () => {
    morphTabBtn.setAttribute('aria-pressed', String(activePane === 'morph'));
    cloneTabBtn.setAttribute('aria-pressed', String(activePane === 'clone'));
    morphPane.hidden = activePane !== 'morph';
    clonePane.hidden = activePane !== 'clone';
  };
  morphTabBtn.addEventListener('click', () => { activePane = 'morph'; syncPane(); });
  cloneTabBtn.addEventListener('click', () => { activePane = 'clone'; syncPane(); });
  syncPane();

  // --- MORPH PANE (Apache-2.0 Speaker Blending + Cadence Preservation + Formant Shift) ---
  const mQuickRow = document.createElement('div');
  mQuickRow.className = 'bgm-cat-row';
  mQuickRow.style.gridColumn = '1 / -1';
  const mNameLbl = document.createElement('label');
  mNameLbl.innerHTML = `<span>${en ? 'New Voice Name' : 'Tên giọng mới (có thể sửa)'}</span>`;
  const mNameInp = document.createElement('input');
  mNameInp.type = 'text';
  mNameInp.value = `Giong_Lai_${String(Math.floor(10 + Math.random() * 89))}`;
  mNameInp.placeholder = en ? 'e.g. Midnight Narrator' : 'vd: Giong Ma Mi 01';
  mNameLbl.append(mNameInp);

  const mCatLbl = document.createElement('label');
  mCatLbl.innerHTML = `<span>${en ? 'Target Genre' : 'Thể loại phù hợp'}</span>`;
  const mCatSel = document.createElement('select');
  bgmCats.forEach((c) => {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = `${c.icon} ${en ? c.labelEn : c.labelVi}`;
    mCatSel.append(o);
  });
  mCatLbl.append(mCatSel);

  const fillBuiltinSelect = (sel, defId) => {
    builtinPool.forEach((v) => {
      const o = document.createElement('option');
      o.value = v.id;
      o.textContent = `${v.categoryIcon} ${v.id} (${v.region} · ${en ? v.toneEn : v.toneVi})`;
      sel.append(o);
    });
    if (defId && builtinPool.some((v) => v.id === defId)) sel.value = defId;
  };

  const mStyleLbl = document.createElement('label');
  mStyleLbl.innerHTML = `<span>${en ? 'Cadence / Style Source (Preserved)' : 'Giữ tính chất / nhịp đọc từ'}</span>`;
  const mStyleSel = document.createElement('select');
  fillBuiltinSelect(mStyleSel, 'Thiền Tâm Đức');
  mStyleLbl.append(mStyleSel);

  const mALbl = document.createElement('label');
  mALbl.innerHTML = `<span>${en ? 'Voice A (Timbre)' : 'Màu giọng A'}</span>`;
  const mASel = document.createElement('select');
  fillBuiltinSelect(mASel, 'Thiền Tâm Đức');
  mALbl.append(mASel);

  const mBLbl = document.createElement('label');
  mBLbl.innerHTML = `<span>${en ? 'Voice B (Timbre)' : 'Màu giọng B'}</span>`;
  const mBSel = document.createElement('select');
  fillBuiltinSelect(mBSel, 'Thiện Minh');
  mBLbl.append(mBSel);

  const mMixLbl = document.createElement('label');
  const mMixSpan = document.createElement('span');
  mMixSpan.textContent = en ? 'Mix Ratio (A ↔ B): 50%' : 'Tỉ lệ pha (A ↔ B): 50%';
  const mMixInp = document.createElement('input');
  mMixInp.type = 'range'; mMixInp.min = '0'; mMixInp.max = '100'; mMixInp.value = '50';
  mMixInp.addEventListener('input', () => { mMixSpan.textContent = `${en ? 'Mix Ratio' : 'Tỉ lệ pha'}: ${100 - Number(mMixInp.value)}% A / ${mMixInp.value}% B`; });
  mMixLbl.append(mMixSpan, mMixInp);

  const mFmtLbl = document.createElement('label');
  const mFmtSpan = document.createElement('span');
  mFmtSpan.textContent = 'Formant Shift: -8%';
  const mFmtInp = document.createElement('input');
  mFmtInp.type = 'range'; mFmtInp.min = '-18'; mFmtInp.max = '18'; mFmtInp.step = '1'; mFmtInp.value = '-8';
  mFmtInp.addEventListener('input', () => { const v = Number(mFmtInp.value); mFmtSpan.textContent = `Formant Shift: ${v >= 0 ? '+' : ''}${v}%`; });
  mFmtLbl.append(mFmtSpan, mFmtInp);

  const mPitLbl = document.createElement('label');
  const mPitSpan = document.createElement('span');
  mPitSpan.textContent = 'Pitch Shift: -1.0 st';
  const mPitInp = document.createElement('input');
  mPitInp.type = 'range'; mPitInp.min = '-3.5'; mPitInp.max = '3.5'; mPitInp.step = '0.5'; mPitInp.value = '-1';
  mPitInp.addEventListener('input', () => { const v = Number(mPitInp.value); mPitSpan.textContent = `Pitch Shift: ${v >= 0 ? '+' : ''}${v} st`; });
  mPitLbl.append(mPitSpan, mPitInp);

  morphPane.append(mQuickRow, mNameLbl, mCatLbl, mStyleLbl, mALbl, mBLbl, mMixLbl, mFmtLbl, mPitLbl);

  const MORPH_FORMULAS = [
    { label: '👻 Ma mị trầm sâu', namePrefix: 'Ma_Mi', cat: 'horror', style: 'Thiền Tâm Đức', a: 'Thiền Tâm Đức', b: 'Thiện Minh', mix: 40, fmt: -10, pit: -1.5 },
    { label: '📺 Thời sự dứt khoát', namePrefix: 'Thoi_Su', cat: 'corporate', style: 'Mai Anh', a: 'Hải Đăng', b: 'Minh Triết', mix: 45, fmt: -4, pit: -0.5 },
    { label: '🎬 Điện ảnh uy lực', namePrefix: 'Dien_Anh', cat: 'cinematic', style: 'Đức Trí', a: 'Thái Sơn', b: 'Phạm Tuyên', mix: 50, fmt: -8, pit: -1.0 },
    { label: '☕ Kể chuyện ấm áp', namePrefix: 'Ke_Chuyen', cat: 'lofi', style: 'Ngọc Linh', a: 'Ngọc Huyền', b: 'Mỹ Duyên', mix: 45, fmt: 2, pit: 0.0 },
  ];
  MORPH_FORMULAS.forEach((fm) => {
    const fb = document.createElement('button');
    fb.type = 'button'; fb.className = 'bgm-cat-btn';
    fb.textContent = fm.label;
    fb.addEventListener('click', () => {
      if (builtinPool.some((v) => v.id === fm.style)) mStyleSel.value = fm.style;
      if (builtinPool.some((v) => v.id === fm.a)) mASel.value = fm.a;
      if (builtinPool.some((v) => v.id === fm.b)) mBSel.value = fm.b;
      mCatSel.value = fm.cat;
      mMixInp.value = String(fm.mix);
      mMixSpan.textContent = `${en ? 'Mix Ratio' : 'Tỉ lệ pha'}: ${100 - fm.mix}% A / ${fm.mix}% B`;
      mFmtInp.value = String(fm.fmt);
      mFmtSpan.textContent = `Formant Shift: ${fm.fmt >= 0 ? '+' : ''}${fm.fmt}%`;
      mPitInp.value = String(fm.pit);
      mPitSpan.textContent = `Pitch Shift: ${fm.pit >= 0 ? '+' : ''}${fm.pit} st`;
      mNameInp.value = `${fm.namePrefix}_${Math.floor(10 + Math.random() * 89)}`;
      toast(`Đã nạp công thức "${fm.label}". Bấm "🔊 Nghe thử giọng lai" để kiểm tra!`, 'ok');
    });
    mQuickRow.append(fb);
  });

  const mActions = document.createElement('div');
  mActions.className = 'stage-head-actions';
  mActions.style.gridColumn = '1 / -1';
  const mPrevBtn = document.createElement('button');
  mPrevBtn.type = 'button'; mPrevBtn.className = 'btn btn-sm';
  mPrevBtn.textContent = en ? '🔊 Preview Morphed Voice' : '🔊 Nghe thử giọng lai (0đ)';
  const mSaveBtn = document.createElement('button');
  mSaveBtn.type = 'button'; mSaveBtn.className = 'btn btn-sm primary';
  mSaveBtn.textContent = en ? '💾 Save Morphed Voice (🟢 YPP Safe)' : '💾 Lưu giọng lai vào kho (🟢 YPP Safe)';
  mActions.append(mPrevBtn, mSaveBtn);
  morphPane.append(mActions);

  // --- CLONE PANE (From file or recent Gemini Preview, with explicit YPP compliance tag) ---
  const cNameLbl = document.createElement('label');
  cNameLbl.innerHTML = `<span>${en ? 'Custom Voice Name' : 'Tên giọng riêng'}</span>`;
  const cNameInp = document.createElement('input');
  cNameInp.type = 'text';
  cNameInp.value = `Giong_Clone_${Math.floor(10 + Math.random() * 89)}`;
  cNameInp.placeholder = en ? 'e.g. My Studio Voice' : 'vd: Giong Thu Am Cua Toi';
  cNameLbl.append(cNameInp);

  const cCatLbl = document.createElement('label');
  cCatLbl.innerHTML = `<span>${en ? 'Genre' : 'Thể loại'}</span>`;
  const cCatSel = document.createElement('select');
  bgmCats.forEach((c) => {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = `${c.icon} ${en ? c.labelEn : c.labelVi}`;
    cCatSel.append(o);
  });
  cCatLbl.append(cCatSel);

  const cYppLbl = document.createElement('label');
  cYppLbl.innerHTML = `<span>${en ? 'Source Ownership & YPP Tag' : 'Nguồn gốc & Nhãn kiếm tiền YPP'}</span>`;
  const cYppSel = document.createElement('select');
  Object.values(yppTags).forEach((t) => {
    const o = document.createElement('option');
    o.value = t.id;
    o.textContent = `${t.badge} · ${en ? t.labelEn : t.labelVi}`;
    cYppSel.append(o);
  });
  cYppSel.value = 'no_ypp';
  cYppLbl.append(cYppSel);

  const cFileLbl = document.createElement('label');
  cFileLbl.innerHTML = `<span>${en ? 'Sample Audio (3–10s .mp3/.wav)' : 'File mẫu (3–10s .mp3/.wav) — hoặc dùng Gemini Preview'}</span>`;
  const cFileInp = document.createElement('input');
  cFileInp.type = 'file';
  cFileInp.accept = 'audio/mpeg,audio/wav,audio/mp4,audio/ogg,.mp3,.wav,.m4a,.ogg';
  cFileLbl.append(cFileInp);

  const cFmtLbl = document.createElement('label');
  const cFmtSpan = document.createElement('span');
  cFmtSpan.textContent = 'Formant Shift (đổi màu giọng): 0%';
  const cFmtInp = document.createElement('input');
  cFmtInp.type = 'range'; cFmtInp.min = '-18'; cFmtInp.max = '18'; cFmtInp.step = '1'; cFmtInp.value = '0';
  cFmtInp.addEventListener('input', () => { const v = Number(cFmtInp.value); cFmtSpan.textContent = `Formant Shift: ${v >= 0 ? '+' : ''}${v}%`; });
  cFmtLbl.append(cFmtSpan, cFmtInp);

  const cYppTip = document.createElement('div');
  cYppTip.className = 'lic-tip-box';
  cYppTip.style.gridColumn = '1 / -1';
  const syncCYppTip = () => {
    const def = yppTags[cYppSel.value];
    if (def) cYppTip.textContent = `ℹ️ ${def.badge}: ${en ? def.tooltipEn : def.tooltipVi}`;
  };
  cYppSel.addEventListener('change', syncCYppTip);
  syncCYppTip();

  const cActions = document.createElement('div');
  cActions.className = 'stage-head-actions';
  cActions.style.gridColumn = '1 / -1';
  const cUploadBtn = document.createElement('button');
  cUploadBtn.type = 'button'; cUploadBtn.className = 'btn btn-sm primary';
  cUploadBtn.textContent = en ? '🎤 Clone from File & Save' : '🎤 Clone từ file & Lưu';
  cActions.append(cUploadBtn);

  let cGeminiBtn = null;
  if (typeof opts.getPreviewFile === 'function') {
    cGeminiBtn = document.createElement('button');
    cGeminiBtn.type = 'button'; cGeminiBtn.className = 'btn btn-sm';
    cGeminiBtn.textContent = en ? '🧬 Clone from Latest Gemini Preview' : '🧬 Clone từ giọng Gemini vừa nghe thử';
    cActions.append(cGeminiBtn);
  }

  clonePane.append(cNameLbl, cCatLbl, cYppLbl, cFileLbl, cFmtLbl, cYppTip, cActions);

  // Shared preview audio + custom voices chips
  const stAudio = document.createElement('audio');
  stAudio.controls = true; stAudio.hidden = true; stAudio.style.width = '100%'; stAudio.style.height = '34px';
  const customListDiv = document.createElement('div');
  customListDiv.className = 'voice-custom-list';

  const refreshSavedChips = () => {
    customListDiv.replaceChildren();
    const list = state.overview?.customVoices ?? [];
    list.forEach((cv) => {
      const chip = document.createElement('span');
      chip.className = 'voice-custom-chip';
      const badge = yppTags[cv.yppTag]?.badge || cv.yppTag;
      const lbl = document.createElement('span');
      lbl.textContent = `${cv.kind === 'morph' ? '🧬' : '🎤'} ${cv.id} (${badge})`;
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'btn btn-sm'; del.style.padding = '1px 6px';
      del.textContent = '×';
      del.title = en ? 'Delete custom voice' : 'Xóa giọng này';
      del.addEventListener('click', async () => {
        if (!window.confirm(`Xóa giọng "${cv.id}" khỏi kho?`)) return;
        const out = await fetch(`/api/voices/${encodeURIComponent(cv.id)}`, { method: 'DELETE' }).then((r) => r.json());
        if (out.ok) {
          state.overview.customVoices = out.customVoices;
          if (out.voiceCatalog) state.overview.voiceCatalog = out.voiceCatalog;
          refreshSavedChips();
          opts.onVoiceSaved?.(null);
          toast(`Đã xóa giọng ${cv.id}.`);
        }
      });
      chip.append(lbl, del);
      customListDiv.append(chip);
    });
  };
  refreshSavedChips();

  const runMorph = (previewOnly, btn) => withButtonLoading(btn, previewOnly ? 'Đang tạo thử…' : 'Đang lưu…', async () => {
    const out = await post('/api/voices/morph', {
      name: mNameInp.value.trim(),
      voiceA: mASel.value,
      voiceB: mBSel.value,
      styleVoice: mStyleSel.value,
      mix: Number(mMixInp.value) / 100,
      formantPct: Number(mFmtInp.value),
      pitchSt: Number(mPitInp.value),
      category: mCatSel.value,
      previewOnly,
    });
    if (!out.ok) { toast(out.error || 'Lỗi lai tạo giọng', 'error'); return; }
    if (out.audioUrl) {
      stAudio.hidden = false; stAudio.src = out.audioUrl; stAudio.play().catch(() => {});
    }
    if (!previewOnly) {
      state.overview.customVoices = out.customVoices;
      if (out.voiceCatalog) state.overview.voiceCatalog = out.voiceCatalog;
      refreshSavedChips();
      opts.onVoiceSaved?.(out.voiceId, Number(mFmtInp.value), Number(mPitInp.value));
      toast(`Đã tạo & lưu giọng lai "${out.voiceId}" (🟢 YPP Safe)!`, 'ok');
    }
  });
  mPrevBtn.addEventListener('click', () => runMorph(true, mPrevBtn));
  mSaveBtn.addEventListener('click', () => runMorph(false, mSaveBtn));

  cUploadBtn.addEventListener('click', () => withButtonLoading(cUploadBtn, 'Đang clone…', async () => {
    const f = cFileInp.files?.[0];
    if (!f) { toast('Hãy chọn 1 file audio mẫu (3–10 giây) trước.', 'error'); return; }
    if (!cNameInp.value.trim()) { toast('Hãy đặt tên cho giọng.', 'error'); return; }
    const q = new URLSearchParams({
      name: cNameInp.value.trim(),
      category: cCatSel.value,
      yppTag: cYppSel.value,
      formantPct: cFmtInp.value,
    }).toString();
    const out = await fetch(`/api/voices/clone?${q}`, { method: 'POST', body: f }).then((r) => r.json());
    if (!out.ok) { toast(out.error || 'Clone thất bại', 'error'); return; }
    if (out.audioUrl) { stAudio.hidden = false; stAudio.src = out.audioUrl; stAudio.play().catch(() => {}); }
    state.overview.customVoices = out.customVoices;
    if (out.voiceCatalog) state.overview.voiceCatalog = out.voiceCatalog;
    cFileInp.value = '';
    refreshSavedChips();
    opts.onVoiceSaved?.(out.voiceId, Number(cFmtInp.value), 0);
    toast(`Đã lưu giọng "${out.voiceId}" (${yppTags[cYppSel.value]?.badge || ''})!`, 'ok');
  }));

  cGeminiBtn?.addEventListener('click', () => withButtonLoading(cGeminiBtn, 'Đang clone…', async () => {
    const pf = opts.getPreviewFile?.();
    if (!pf) { toast('Hãy bấm "🔊 Render & Nghe thử giọng ngay" ở trên bằng Gemini TTS trước.', 'error'); return; }
    if (!cNameInp.value.trim()) { toast('Hãy đặt tên cho giọng.', 'error'); return; }
    const q = new URLSearchParams({
      name: cNameInp.value.trim(),
      category: cCatSel.value,
      yppTag: cYppSel.value,
      formantPct: cFmtInp.value,
      previewFile: pf,
      sourceNote: 'Clone từ Gemini 3.8 TTS Preview',
    }).toString();
    const out = await post(`/api/voices/clone?${q}`, {});
    if (!out.ok) { toast(out.error || 'Clone thất bại', 'error'); return; }
    if (out.audioUrl) { stAudio.hidden = false; stAudio.src = out.audioUrl; stAudio.play().catch(() => {}); }
    state.overview.customVoices = out.customVoices;
    if (out.voiceCatalog) state.overview.voiceCatalog = out.voiceCatalog;
    refreshSavedChips();
    opts.onVoiceSaved?.(out.voiceId, Number(cFmtInp.value), 0);
    toast(`Đã lưu giọng "${out.voiceId}" (${yppTags[cYppSel.value]?.badge || ''})!`, 'ok');
  }));

  box.append(morphPane, clonePane, stAudio, customListDiv);
  return box;
}

function renderComplianceBanner(box, compliance, en) {
  if (!box) return;
  if (!compliance || !Array.isArray(compliance.items) || !compliance.items.length) {
    box.hidden = true;
    box.replaceChildren();
    return;
  }
  box.hidden = false;
  box.className = `compliance-banner ${
    compliance.overallStatus === 'no_ypp' ? 'is-block' : compliance.overallStatus === 'ypp_caution' ? 'is-warn' : 'is-ok'
  }`;
  box.replaceChildren();
  const head = document.createElement('strong');
  head.textContent =
    compliance.overallStatus === 'no_ypp'
      ? (en ? '🔴 Monetization / Terms Violation Detected — Fix Before Uploading to YPP:' : '🔴 Cảnh báo Vi phạm Điều khoản / KHÔNG nên bật YPP — Cần sửa trước khi up:')
      : compliance.overallStatus === 'ypp_caution'
        ? (en ? '🟡 YPP Monetization OK (Minor Note: AI Disclosure / Attribution if applicable):' : '🟡 Bật kiếm tiền YPP được (Lưu ý nhỏ: tick nhãn AI hoặc ghi nguồn khi up):')
        : (en ? '🟢 Ready for YouTube YPP / TikTok Monetization (All Checks Clean):' : '🟢 Đủ chuẩn bật kiếm tiền YouTube YPP / TikTok (Sạch bản quyền):');
  box.append(head);

  compliance.items.forEach((it) => {
    const row = document.createElement('div');
    row.className = `compliance-item is-${it.status}`;
    const icon = it.status === 'block' ? '🔴' : it.status === 'warn' ? '🟡' : '🟢';
    const title = document.createElement('div');
    title.innerHTML = `<strong>${icon} ${en ? it.titleEn : it.titleVi}</strong>`;
    const det = document.createElement('span');
    det.className = 'hint';
    det.textContent = en ? it.detailEn : it.detailVi;
    row.append(title, det);
    const fix = en ? it.fixHintEn : it.fixHintVi;
    if (fix) {
      const fixEl = document.createElement('span');
      fixEl.className = 'hint';
      fixEl.style.color = '#fbbf24';
      fixEl.textContent = `👉 ${fix}`;
      row.append(fixEl);
    }
    box.append(row);
  });
}

function renderVoiceFilterAndSelect(preferVoice) {
  const lang = state.language === 'en' ? 'en' : 'vi';
  const catalog = state.overview?.voiceCatalog?.[lang] ?? (state.overview?.voicesByLang?.[lang] ?? state.overview?.voices ?? []).map((id) => ({
    id, lang, gender: 'male', region: lang === 'en' ? 'US' : 'Bắc', category: 'lofi', categoryIcon: '🎙', toneVi: 'Tự nhiên', toneEn: 'Natural', bestForVi: 'Đa dạng thể loại', bestForEn: 'General', recommendedRate: '+0%',
  }));
  const cats = state.overview?.bgmCategories ?? [];
  const en = isUiLangEn();
  state.voiceCategory = state.voiceCategory || 'all';

  const catRow = $('#voice-cat-row');
  if (catRow) {
    catRow.replaceChildren();
    const allBtn = document.createElement('button');
    allBtn.type = 'button';
    allBtn.className = 'bgm-cat-btn';
    allBtn.setAttribute('aria-pressed', String(state.voiceCategory === 'all'));
    allBtn.textContent = en ? `All (${catalog.length})` : `Tất cả (${catalog.length})`;
    allBtn.addEventListener('click', () => { state.voiceCategory = 'all'; renderVoiceFilterAndSelect(); });
    catRow.append(allBtn);

    cats.forEach((c) => {
      const cnt = catalog.filter((v) => v.category === c.id).length;
      if (!cnt) return;
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'bgm-cat-btn';
      b.setAttribute('aria-pressed', String(state.voiceCategory === c.id));
      b.textContent = `${c.icon} ${en ? c.labelEn : c.labelVi} (${cnt})`;
      b.addEventListener('click', () => { state.voiceCategory = c.id; renderVoiceFilterAndSelect(); });
      catRow.append(b);
    });
  }

  const filtered = state.voiceCategory === 'all' ? catalog : catalog.filter((v) => v.category === state.voiceCategory);
  const voiceSel = $('#f-voice');
  if (!voiceSel) return;
  const prev = preferVoice || voiceSel.value;
  voiceSel.replaceChildren();
  filtered.forEach((v) => {
    const o = document.createElement('option');
    o.value = v.id;
    o.textContent = formatVoiceOptionLabel(v, en);
    voiceSel.append(o);
  });
  if (prev && filtered.some((v) => v.id === prev)) voiceSel.value = prev;

  const updateVoiceHint = () => {
    const cur = catalog.find((v) => v.id === voiceSel.value) ?? filtered[0];
    const hintEl = $('#voice-bestfor-hint');
    if (hintEl && cur) {
      hintEl.textContent = en
        ? `${cur.categoryIcon} Best for: ${cur.bestForEn} · Suggested pace: ${cur.recommendedRate}`
        : `${cur.categoryIcon} Hợp làm clip: ${cur.bestForVi} · Tốc độ gợi ý: ${cur.recommendedRate}`;
    }
    const yppTipEl = $('#tab2-voice-ypp-tip');
    if (yppTipEl && cur?.yppBadge) {
      yppTipEl.hidden = false;
      yppTipEl.textContent = `${cur.yppBadge} — ${en ? (cur.yppTooltipEn || '') : (cur.yppTooltipVi || '')}`;
    }
  };
  voiceSel.onchange = () => { updateVoiceHint(); updatePrompt(); };
  const playBtn = $('#f-voice-play-btn');
  if (playBtn && !playBtn.dataset.voiceBound) {
    playBtn.dataset.voiceBound = '1';
    attachVoicePlayButton(
      playBtn,
      () => {
        const curLang = state.language === 'en' ? 'en' : 'vi';
        const curCatalog = state.overview?.voiceCatalog?.[curLang] ?? [];
        const curVoice = curCatalog.find((v) => v.id === voiceSel.value);
        return {
          language: curLang,
          ttsEngine: curVoice?.engine || (curLang === 'en' ? 'edge' : 'vieneu'),
          voice: voiceSel.value,
          rate: curVoice?.recommendedRate || '+0%',
        };
      },
      { onError: (err) => toast(err?.message || 'Không tạo được đoạn nghe thử giọng.', 'error') },
    );
  }
  updateVoiceHint();
  const cntEl = $('#voice-count-hint');
  if (cntEl) cntEl.textContent = en ? `(${filtered.length}/${catalog.length} voices)` : `(${filtered.length}/${catalog.length} giọng đọc)`;

  const tab2Slot = $('#tab2-voice-studio-slot');
  if (tab2Slot && state.language !== 'en') {
    tab2Slot.replaceChildren(
      createVoiceMorphStudioElement({
        onVoiceSaved: (newVoiceId) => {
          state.voiceCategory = 'all';
          renderVoiceFilterAndSelect(newVoiceId || undefined);
          updatePrompt();
        },
      }),
    );
  }
}

function setLanguage(lang) {
  const next = String(lang || 'vi').startsWith('en') ? 'en' : 'vi';
  state.language = next;
  const sel = $('#f-language');
  if (sel && sel.value !== next) sel.value = next;

  state.voiceCategory = 'all';
  renderVoiceFilterAndSelect();

  const kicker = $('#f-kicker');
  if (kicker) {
    if (next === 'en' && kicker.value === 'TÀI CHÍNH 60S') kicker.value = 'FINANCE 60S';
    else if (next === 'vi' && kicker.value === 'FINANCE 60S') kicker.value = 'TÀI CHÍNH 60S';
  }

  renderStarters();
  updateFormDurationEstimate();
  updatePrompt();
}

document.querySelectorAll('#auto-dur-row .auto-dur-btn').forEach((b) => {
  b.addEventListener('click', () => setAutoDuration(Number(b.dataset.sec)));
});

/* ---------- Tab 2 Form ---------- */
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
  const prefix = eng === 'hyperframes-remotion' ? 'motion' : eng === 'ai-video' ? 'ai' : eng === 'shadiao-bear' ? 'shadiao' : 'demo';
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
  if (key === 'threejs-2d3d') {
    const spec = (state.overview?.storyStyles || []).find((s) => s.id === state.storyStyle);
    const list = spec ? (state.language === 'en' ? spec.startersEn : spec.startersVi) : null;
    if (Array.isArray(list) && list.length) {
      list.forEach((txt) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = txt;
        b.addEventListener('click', () => { $('#f-topic').value = txt; updatePrompt(); });
        box.append(b);
      });
      return;
    }
  }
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

let _shadiaoPhase2Mounted = false;
function ensureShadiaoPhase2CreateMounted() {
  if (_shadiaoPhase2Mounted) return;
  const ocrSlot = $('#shadiao-comic-ocr-slot');
  const seriesSlot = $('#shadiao-series-slot');
  if (!ocrSlot && !seriesSlot) return;
  _shadiaoPhase2Mounted = true;
  import('/series_manager.js')
    .then(({ mountShadiaoPhase2CreateTools }) => {
      mountShadiaoPhase2CreateTools({
        ocrSlot,
        seriesSlot,
        onApplyComicText: (digest) => {
          const topicEl = $('#f-topic');
          if (topicEl) topicEl.value = digest;
          const modeEl = $('#f-shadiao-input-mode');
          if (modeEl) modeEl.value = 'comic_ocr';
          applyBridgeText();
        },
        onStartNextEpisode: (bible, selectivePrompt) => {
          const nextNum = (bible.episodes?.length || 0) + 1;
          if ($('#f-id')) $('#f-id').value = `${bible.seriesId}_ep${String(nextNum).padStart(2, '0')}`;
          if ($('#f-shadiao-series')) $('#f-shadiao-series').value = bible.seriesId;
          if ($('#f-shadiao-genre')) $('#f-shadiao-genre').value = 'auto';
          if ($('#f-shadiao-aspect')) $('#f-shadiao-aspect').value = bible.aspectRatio || '16:9';
          if ($('#f-shadiao-face')) $('#f-shadiao-face').value = bible.defaultFaceStyle || 'full_chibi';
          if ($('#f-shadiao-input-mode')) $('#f-shadiao-input-mode').value = 'series_continue';
          const serDur = Number(bible.defaultDurationSec) || 120;
          state.targetDurationSec = Math.min(1200, Math.max(30, serDur));
          if ($('#f-duration')) $('#f-duration').value = String(state.targetDurationSec);
          syncDurationButtons('#form-dur-row', state.targetDurationSec);
          if ($('#form-dur-estimate')) {
            $('#form-dur-estimate').textContent = durationEstimateText(state.targetDurationSec, $('#f-engine')?.value || 'shadiao-bear');
          }
          if ($('#f-topic')) {
            $('#f-topic').value = `Tiếp nối Tập ${nextNum} của Series "${bible.title}":\n${selectivePrompt}`;
          }
          applyBridgeText();
        },
      });
    })
    .catch((err) => console.warn('[shadiao phase2 create tools]', err));
}

async function maybeAutoSwitchShadiaoHybrid() {
  const curMode = state.overview?.llm?.aiExecutionMode;
  if (!state.overview?.llm || curMode === 'hybrid') return;
  try {
    const res = await post('/api/llm/config', { aiExecutionMode: 'hybrid' });
    if (res.ok && state.overview) {
      state.overview.llm = {
        aiExecutionMode: res.aiExecutionMode,
        geminiWebAutoPipeline: res.geminiWebAutoPipeline,
        geminiWebEnhanced: res.geminiWebEnhanced,
        geminiWebKeepOpen: res.geminiWebKeepOpen,
        geminiWebStatus: res.geminiWebStatus,
      };
      applyBridgeText();
      toast(
        '🔀 Đã tự chuyển sang chế độ Hybrid tối ưu cho Hoạt hình Gấu: Antigravity dùng 2 Skill viết kịch bản (~5K tok) → Gemini Web Free (0 tok AGY) vẽ ảnh & QA!',
        'ok',
      );
    }
  } catch {
    // non-fatal
  }
}

function getTab2AutoMilestones() {
  return {
    story: Boolean($('#f-auto-story')?.checked),
    audio: Boolean($('#f-auto-audio')?.checked),
    assets: Boolean($('#f-auto-assets')?.checked),
    stills: Boolean($('#f-auto-stills')?.checked),
    qaFix: Boolean($('#f-auto-qafix')?.checked),
  };
}

function getTab2BatchTopics() {
  const raw = ($('#f-shadiao-batch-topics')?.value || '').trim();
  if (!raw) return [];
  return raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 10);
}

function getTab2SelectedAiChoice() {
  const checked = document.querySelector('input[name="tab2-ai-mode"]:checked');
  if (checked?.value) return checked.value;
  if (state.tab2ForceLegacyDev) return 'legacy_dev';
  return state.overview?.llm?.aiExecutionMode === 'gemini_web' ? 'gemini_web' : 'hybrid';
}

function syncTab2ModeSelectorUi() {
  const choice = getTab2SelectedAiChoice();
  document.querySelectorAll('input[name="tab2-ai-mode"]').forEach((r) => {
    r.checked = r.value === choice;
  });
  const guide = $('#tab2-mode-guide');
  if (guide) {
    if (choice === 'gemini_web') {
      guide.textContent = '🌐 0 token Antigravity (làm vô hạn). Gemini Web viết DSL + vẽ 1-Thread Story Bible + Vision QA miễn phí. Nhất quán hình & lip-sync giống hệt Hybrid/AGY.';
    } else if (choice === 'hybrid') {
      guide.textContent = '🔀 ~18K tok/tập (~4.5K/tập nếu chạy Batch) — chỉ 1 lượt Flash viết story.dsl (bám Series/Skill 9.5/10) → Local Queue vẽ 1-Thread + Audio + QA + Render ở 0 AGY tok.';
    } else {
      guide.textContent = '🛠 ~2–8M tok (Legacy A–Z): Antigravity tự chạy tay mọi lệnh CLI & QA — CHỈ bật khi bạn cần agent sửa code engine.';
    }
  }
}

function onEngineFieldChange(isUserSelection = false) {
  const eng = $('#f-engine').value;
  if ($('#threejs-fields')) $('#threejs-fields').hidden = eng !== 'threejs-2d3d';
  $('#motion-fields').hidden = eng !== 'hyperframes-remotion';
  $('#ai-fields').hidden = eng !== 'ai-video';
  if ($('#shadiao-fields')) $('#shadiao-fields').hidden = eng !== 'shadiao-bear';
  const guidedLbl = $('#f-guided-steps')?.closest('label');
  const pauseLbl = $('#f-pause-stills')?.closest('label');
  const milestoneBox = $('#tab2-milestone-box');
  const uses4Milestones = eng === 'shadiao-bear' || eng === 'threejs-2d3d';
  if (guidedLbl) guidedLbl.hidden = true;
  if (milestoneBox) milestoneBox.hidden = !uses4Milestones;
  if (pauseLbl) pauseLbl.hidden = uses4Milestones;
  if (eng === 'shadiao-bear') {
    ensureShadiaoPhase2CreateMounted();
  }
  syncTab2ModeSelectorUi();
  $('#auto-p3-row').hidden = !(state.briefMode === 'auto' && eng === 'ai-video');
  setEngine(eng);
  if (['threejs-2d3d', 'hyperframes-remotion', 'ai-video', 'shadiao-bear'].includes(state.selectedFormatId)) {
    state.selectedFormatId = eng;
    renderFormatCards();
  }
  renderStarters();
  applyBridgeText();
}

function collectBrief() {
  const engine = $('#f-engine').value;
  const language = $('#f-language')?.value === 'en' ? 'en' : 'vi';
  const ttsEngine = language === 'en' ? 'edge' : 'vieneu';
  const customFormatId = state.selectedFormatId !== engine ? state.selectedFormatId : undefined;
  const viralDna = state.activeViralDna
    ? {
        id: state.activeViralDna.id,
        sourceTitle: state.activeViralDna.sourceTitle,
        sourcePlatform: state.activeViralDna.sourcePlatform,
        hookPattern: state.activeViralDna.coreFormula?.hookPattern,
        emotionalArc: state.activeViralDna.coreFormula?.emotionalArc,
      }
    : undefined;
  const trendingTopic = state.activeTopicTrend
    ? {
        id: state.activeTopicTrend.id,
        title: state.activeTopicTrend.title,
        platform: state.activeTopicTrend.platform,
        sourceUrl: state.activeTopicTrend.sourceUrl,
        ...(state.activeTopicTrend.description ? { description: state.activeTopicTrend.description } : {}),
        ...(state.activeTopicTrend.summary ? { summary: state.activeTopicTrend.summary } : {}),
        ...(state.activeTopicTrend.keyPoints?.length ? { keyPoints: state.activeTopicTrend.keyPoints } : {}),
        ...(state.activeTopicTrend.videoAngle ? { videoAngle: state.activeTopicTrend.videoAngle } : {}),
        ...(state.activeTopicTrend.summaryModel ? { summaryModel: state.activeTopicTrend.summaryModel } : {}),
      }
    : undefined;

  if (state.briefMode === 'auto') {
    const out = {
      mode: 'auto',
      episodeId: $('#f-id').value.trim(),
      engine,
      customFormatId,
      viralDna,
      trendingTopic,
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
    if (engine === 'threejs-2d3d') {
      out.storyStyle = state.storyStyle || 'S0';
      out.storyMode = $('#f-3d-story-mode')?.value || state.storyMode || 'auto';
      const hostId = ($('#f-3d-host-vault')?.value || '').trim();
      if (hostId) out.hostVaultId = hostId;
      out.aspectRatio = $('#f-3d-aspect')?.value || (state.autoDurationSec >= 180 ? '16:9' : '9:16');
    }
    if (engine === 'ai-video') {
      out.ai = { provider: $('#f-auto-provider').value };
    }
    return out;
  }
  const rawDurNum = Number($('#f-duration').value) || 60;
  const durUnit = $('#f-duration-unit')?.value || 'sec';
  const durSecRaw = durUnit === 'min' ? rawDurNum * 60 : rawDurNum;
  const dur = Math.max(8, Math.min(1200, Math.round(durSecRaw)));
  const brief = {
    mode: 'manual',
    episodeId: $('#f-id').value.trim(),
    engine,
    customFormatId,
    viralDna,
    trendingTopic,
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
  } else if (engine === 'shadiao-bear') {
    brief.shadiao = {
      genre: $('#f-shadiao-genre')?.value || 'auto',
      aspectRatio: $('#f-shadiao-aspect')?.value || '16:9',
      faceStyle: $('#f-shadiao-face')?.value || 'full_chibi',
      motionStyle: $('#f-shadiao-motion')?.value || 'anime_cinematic',
      inputMode: $('#f-shadiao-input-mode')?.value || 'idea',
      seriesId: $('#f-shadiao-series')?.value?.trim() || undefined,
    };
    const batch = getTab2BatchTopics();
    if (batch.length >= 2) brief.batchTopics = batch;
  }
  if (engine === 'threejs-2d3d') {
    brief.characterStyle = $('#f-3d-char-style')?.value || 'vector_pro';
    brief.aspectRatio = $('#f-3d-aspect')?.value || '9:16';
    brief.storyStyle = state.storyStyle || 'S0';
    brief.storyMode = $('#f-3d-story-mode')?.value || 'auto';
    const hostId = ($('#f-3d-host-vault')?.value || '').trim();
    if (hostId) brief.hostVaultId = hostId;
  }
  const aiChoice = getTab2SelectedAiChoice();
  brief.executionMode = aiChoice === 'legacy_dev' ? 'antigravity' : aiChoice;
  if (aiChoice === 'legacy_dev') brief.forceLegacyFullAg = true;
  if (engine === 'shadiao-bear' || engine === 'threejs-2d3d') {
    brief.autoMilestones = getTab2AutoMilestones();
  }
  return brief;
}

function localPrompt(brief) {
  const id = brief.episodeId || 'tap_moi';
  const aiProv = brief.ai?.provider || 'google-flow';
  const isEn = String(brief.language || 'vi').startsWith('en');
  const rawDur = Number(brief.targetDurationSec || 0);
  const hasFixedDur = Number.isFinite(rawDur) && rawDur >= 8 && rawDur <= 1200;
  const dur = hasFixedDur ? Math.round(rawDur) : 60;
  const minW = isEn ? Math.round(dur * 2.35) : Math.round(dur * 3.1);
  const maxW = isEn ? Math.round(dur * 2.85) : Math.round(dur * 3.45);
  const maxDurCap = dur <= 60 ? Math.min(59.5, dur) : dur;
  const langRule = isEn
    ? 'NGÔN NGỮ BẮT BUỘC: Tiếng Anh ("language": "en", "ttsEngine": "edge", TOÀN BỘ lời thoại narration, hội thoại nhân vật, phụ đề word-sync, biển báo/chữ trên màn hình, tiêu đề đều viết bằng tiếng Anh tự nhiên sắc nét; dùng giọng Edge Neural tiếng Anh như en-US-AndrewNeural, en-US-EmmaNeural, en-US-GuyNeural, en-US-AriaNeural).'
    : 'NGÔN NGỮ: Tiếng Việt ("language": "vi", "ttsEngine": "vieneu", giọng VieNeu).';
  const tt = brief.trendingTopic;
  const hasTopicSummary = Boolean(tt && (tt.summary || tt.keyPoints?.length));
  const dnaPart = tt && !brief.viralDna
    ? ` DỰA TRÊN CHỦ ĐỀ NÓNG (${tt.platform || 'trend'} · "${tt.title}"${tt.sourceUrl ? ` · link gốc: ${tt.sourceUrl}` : ''}${hasTopicSummary ? ' — đã đính kèm bản tóm tắt, 3 ý chính và link gốc trong trường trendingTopic của STUDIO_BRIEF.json' : ' — xem chi tiết nguồn trong trường trendingTopic của STUDIO_BRIEF.json'}).`
    : brief.viralDna
      ? ` DỰA TRÊN DNA VIDEO HOT (${brief.viralDna.id} · "${brief.viralDna.sourceTitle}" — giữ nguyên cấu trúc hook/nhịp cắt nhưng NỘI DUNG MỚI 100%${hasTopicSummary ? '; đã kèm tóm tắt + 3 ý chính trong trendingTopic' : ''}).`
      : brief.customFormatId
        ? ` Áp dụng Dạng Video đã lưu "${brief.customFormatId}" trong workspace/formats/${brief.customFormatId}.json.`
        : '';

  if (brief.mode === 'auto') {
    const engineText = brief.engine === 'threejs-2d3d'
      ? 'Hoạt hình 2D trong cảnh 3D (engine: "threejs-2d3d")'
      : brief.engine === 'ai-video'
        ? `Video AI điện ảnh (engine: "ai-video", provider: "${aiProv}")`
        : brief.engine === 'shadiao-bear'
          ? 'Hoạt hình Gấu / Truyện 2D (engine: "shadiao-bear")'
          : 'Đồ họa chuyển động & Số liệu (engine: "hyperframes-remotion")';
    const topicPart = brief.topic
      ? ` về chủ đề "${brief.topic}"`
      : ' (tự đề xuất 1 chủ đề mới hấp dẫn, không trùng các tập cũ trong STUDIO_MEMORY.md)';
    const durPart = hasFixedDur
      ? `thời lượng mục tiêu ĐÚNG ~${dur} giây (${minW}–${maxW} từ, ghi "targetDurationSec": ${dur}, "maxDurationSec": ${maxDurCap} vào script.json)`
      : 'tự quyết định thời lượng phù hợp';
    const bgmPart = brief.allowDownloadBgm !== false
      ? 'nếu kho nhạc hiện tại chưa có track thật khớp cảm xúc, tự chạy "./scripts/env_node.sh npm run bgm:fetch -- --query \\"<mood tiếng Anh>\\"" để tải nhạc nền CC0 mới vào workspace/assets/bgm/'
      : 'chọn nhạc nền hợp nhất trong workspace/assets/bgm/';
    if (brief.engine === 'shadiao-bear') {
      const llmMode = getTab2SelectedAiChoice();
      if (llmMode === 'hybrid') {
        return `[1-TURN INLINE PROMPT — 0 read_file] Khi bấm gửi, Studio sẽ nhúng gọn ngữ cảnh + cú pháp DSL (~1K tok) để Antigravity Flash viết 1 lượt vào workspace/output/${id}/story.dsl rồi DỪNG NGAY. Local Queue tự chạy compile, audio, vẽ 1-thread Gemini Web, Stills QA & Render ở 0 AGY token.`;
      }
      if (llmMode === 'gemini_web') {
        return `[PURE GEMINI WEB — 0 AGY TOKEN] Studio sẽ tự mở Gemini Web viết story.dsl, dừng từng mốc kiểm duyệt (Story → Audio → Nhân vật/BG 1-Thread → Stills QA) và render hoàn chỉnh ở 0 token Antigravity.`;
      }
      return `Đọc workspace/STUDIO_MEMORY.md, engines/shadiao-bear/SHADIAO_QUICKREF.md và workspace/STUDIO_BRIEF.json. Chế độ LEGACY DEV A–Z cho tập Hoạt hình Gấu ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule}${dnaPart} ...`;
    }
    if (brief.engine === 'ai-video') {
      return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule}${dnaPart} Thiết kế mạch chuyện liền mạch kèm 1–3 Master Anchors (ai.anchors) và gán continuityMode (ingredients / chain_last_frame / first_last_frame) cho từng cảnh, viết kịch bản + prompt tiếng Anh chuẩn điện ảnh, qua Audio Gate (audio:preview), chạy "npm run render:ai -- --timeline workspace/output/${id}/timeline.json --dry-run" và "--stills-only" để xuất Google Flow Prompt Pack (flow_prompts.md) / báo giá. Nếu dùng Google Flow credit hãy dừng gửi bảng prompt (kèm Bước 0 ảnh neo) & hướng dẫn nạp vào tab Quản lý & Render trước khi ghép final.mp4 (-14 LUFS).`;
    }
    return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule}${dnaPart} Tự quyết định bảng màu/bối cảnh, mẫu cảnh, dàn nhân vật và ${bgmPart}. Điều phối các subagent (script-architect -> Audio Gate audio:preview -> scene-builder -> --stills-only + Blind director-qa -> pipeline-runner Render MP4 + Master -14 LUFS), cập nhật workspace/STUDIO_MEMORY.md rồi báo cáo kết quả kèm file final.mp4.`;
  }
  if (brief.engine === 'ai-video') {
    return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json rồi làm tập ${id} (Video AI điện ảnh, provider "${aiProv}", mục tiêu ${dur} giây, ${minW}–${maxW} từ). ${langRule}${dnaPart} Viết script.json có ai.anchors (1–3 ảnh neo đồng nhất) + continuityMode cho từng cảnh + aiShot.prompt tiếng Anh, chạy audio:preview + render:ai --dry-run + --stills-only rồi gửi tao duyệt prompt & chi phí/credit trước khi tạo clip.`;
  }
  if (brief.engine === 'shadiao-bear') {
    const llmMode = getTab2SelectedAiChoice();
    if (llmMode === 'gemini_web') {
      return `[PURE GEMINI WEB — 0 AGY TOKEN] Studio tự tạo "${id}" bằng Gemini Web Free + Local Queue với 4 mốc duyệt thủ công (Story → Audio → Nhân vật & Bối cảnh 1-Thread → Stills QA → Render MP4).`;
    }
    if (llmMode === 'hybrid') {
      return `[ANTIGRAVITY 1-TURN (~18K tok) + LOCAL QUEUE] Antigravity Flash nhận prompt gộp viết story.dsl cho "${id}" trong 1 lượt rồi DỪNG; Local Queue tự chạy Audio/Paint/QA/Render với 4 mốc duyệt thủ công.`;
    }
    const sg = brief.shadiao || {};
    const seriesNote = sg.seriesId ? `, thuộc Series "${sg.seriesId}" (nạp SERIES_BIBLE.json & xuất DELTA cuối DSL)` : '';
    return `Đọc workspace/STUDIO_MEMORY.md, engines/shadiao-bear/SHADIAO_QUICKREF.md và workspace/STUDIO_BRIEF.json rồi làm tập Hoạt hình Gấu "${id}" (LEGACY DEV: ${sg.genre || 'xianxia'}, ${sg.aspectRatio || '16:9'}, ${sg.faceStyle || 'full_chibi'}${seriesNote}, ${dur}s).`;
  }
  return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json rồi làm tập ${id} (thời lượng mục tiêu ${dur} giây, khoảng ${minW}–${maxW} từ, ghi targetDurationSec=${dur} vào script.json). ${langRule}${dnaPart} Viết kịch bản, qua Audio Gate (audio:preview) và gửi tao duyệt trước khi dựng.`;
}

function updateFormDurationEstimate() {
  const rawVal = Number($('#f-duration').value);
  const unit = $('#f-duration-unit')?.value || 'sec';
  const val = unit === 'min' ? Math.round(rawVal * 60) : Math.round(rawVal);
  const unitHint = $('#f-dur-unit-hint');
  if (unitHint) unitHint.textContent = Number.isFinite(val) ? `= ${val} giây (${(val / 60).toFixed(1)} phút)` : '';
  syncDurationButtons('#form-dur-row', val);
  const eng = $('#f-engine').value;
  $('#form-dur-estimate').textContent = Number.isFinite(val) && val >= 8 && val <= 1200
    ? durationEstimateText(val, eng)
    : 'Nhập thời lượng từ 8 đến 1200 giây (20 phút) để xem ước lượng từ và cảnh.';
  const warnEl = $('#form-dur-warn');
  if (warnEl) {
    if (eng === 'ai-video' && val > 120) {
      const clips = Math.ceil(val / 7.5);
      warnEl.hidden = false;
      warnEl.textContent = `⚠️ Video AI ${Math.round(val / 60)} phút cần ~${clips} clip Veo (~${clips * 20} credit Google Flow Pro). Khuyên dùng Hoạt hình 2D/3D (19 phong cách 0đ) hoặc Shadiao 0đ cho video dài!`;
    } else {
      warnEl.hidden = true;
    }
  }
}

/* ---------- Post-interaction ARIA validation ---------- */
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
  renderVoiceFilterAndSelect();

  state.bgmCategory = state.bgmCategory || 'all';
  const setAudio = () => {
    const f = $('#f-bgm').value;
    $('#bgm-audio').src = f && f !== 'none' ? `/media/bgm/${encodeURIComponent(f)}` : '';
  };
  const renderBgmFilterAndSelect = (preferFilename) => {
    const catalog = state.overview?.bgmCatalog ?? (state.overview?.bgmTracks ?? []).map((fn) => ({
      filename: fn, title: fn, category: 'other', categoryIcon: '🎵', categoryLabelVi: 'Khác', categoryLabelEn: 'Other', license: 'CC0', durationSec: null,
    }));
    const cats = state.overview?.bgmCategories ?? [];
    const en = isUiLangEn();
    const catRow = $('#bgm-cat-row');
    if (catRow) {
      catRow.replaceChildren();
      const allBtn = document.createElement('button');
      allBtn.type = 'button';
      allBtn.className = 'bgm-cat-btn';
      allBtn.setAttribute('aria-pressed', String(state.bgmCategory === 'all'));
      allBtn.textContent = en ? `All (${catalog.length})` : `Tất cả (${catalog.length})`;
      allBtn.addEventListener('click', () => {
        state.bgmCategory = 'all';
        renderBgmFilterAndSelect();
      });
      catRow.append(allBtn);

      cats.forEach((c) => {
        const cnt = catalog.filter((t) => t.category === c.id).length;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'bgm-cat-btn';
        b.setAttribute('aria-pressed', String(state.bgmCategory === c.id));
        b.textContent = `${c.icon} ${en ? c.labelEn : c.labelVi} (${cnt})`;
        b.addEventListener('click', () => {
          state.bgmCategory = c.id;
          const qEl = $('#bgm-q');
          if (qEl && c.searchQuery) qEl.value = c.searchQuery;
          renderBgmFilterAndSelect();
        });
        catRow.append(b);
      });
    }

    const filtered = state.bgmCategory === 'all'
      ? catalog
      : catalog.filter((t) => t.category === state.bgmCategory);
    const sel = $('#f-bgm');
    const prev = preferFilename || sel.value;
    sel.replaceChildren();
    if (!filtered.length) {
      const o = document.createElement('option');
      o.value = 'none';
      o.textContent = en ? 'No tracks in this genre — use CC0 Finder below' : 'Chưa có bài thể loại này — bấm Tìm nhạc CC0 bên dưới';
      sel.append(o);
    } else {
      filtered.forEach((tr) => {
        const o = document.createElement('option');
        o.value = tr.filename;
        const catLbl = en ? tr.categoryLabelEn : tr.categoryLabelVi;
        const durTxt = tr.durationSec ? ` · ${Math.round(tr.durationSec)}s` : '';
        o.textContent = `[${tr.categoryIcon} ${catLbl} · ${tr.license}] ${tr.title}${durTxt}`;
        sel.append(o);
      });
      if (prev && filtered.some((t) => t.filename === prev)) sel.value = prev;
    }
    const hintEl = $('#bgm-count-hint');
    if (hintEl) {
      hintEl.textContent = en
        ? `(${filtered.length}/${catalog.length} royalty-free CC0 tracks)`
        : `(${filtered.length}/${catalog.length} bài miễn phí bản quyền CC0 · YPP Safe)`;
    }
    setAudio();
  };
  window.__renderBgmFilterAndSelect = renderBgmFilterAndSelect;
  renderBgmFilterAndSelect();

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
  $('#f-bgm').addEventListener('change', setAudio);
  document.querySelectorAll('.mode-btn').forEach((b) => b.addEventListener('click', () => setBriefMode(b.dataset.mode)));
  $('#f-auto-bgm').addEventListener('change', updatePrompt);

  $('#bgm-search-btn').addEventListener('click', () => {
    const q = $('#bgm-q').value.trim();
    if (!q) { toast('Nhập từ khoá tiếng Anh để tìm nhạc CC0 (ví dụ: lofi chill).', 'error'); return; }
    const btn = $('#bgm-search-btn');
    const box = $('#bgm-results');
    withButtonLoading(btn, 'Đang tìm…', async () => {
      box.replaceChildren();
      const prog = createInlineProgress({
        title: `Đang tìm nhạc CC0: "${q}"`,
        detail: 'Đang truy vấn Openverse Audio API…',
        pct: null,
        indeterminate: true,
      });
      box.append(prog.el);
      const task = startGlobalTask({ title: `Tìm nhạc nền: "${q}"`, detail: 'Openverse CC0', indeterminate: true });
      try {
        const res = await fetch(`/api/bgm/search?q=${encodeURIComponent(q)}`).then((r) => r.json());
        prog.remove();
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
            const dlTask = startGlobalTask({ title: 'Đang tải nhạc nền CC0', detail: tr.title, indeterminate: true });
            dl.disabled = true;
            dl.classList.add('is-loading');
            dl.textContent = 'Đang tải…';
            try {
              const payload = state.bgmCategory && state.bgmCategory !== 'all' ? { ...tr, category: state.bgmCategory } : tr;
              const out = await post('/api/bgm/download', payload);
              if (out.ok) {
                state.overview.bgmTracks = out.bgmTracks;
                if (out.bgmCatalog) state.overview.bgmCatalog = out.bgmCatalog;
                renderBgmFilterAndSelect(out.filename);
                updatePrompt();
                dl.textContent = 'Đã lưu';
                toast(`Đã tải ${out.filename} (${out.durationSec}s) vào kho BGM.`);
              } else {
                dl.disabled = false;
                dl.textContent = 'Tải về kho BGM';
                toast(out.error ?? 'Tải thất bại', 'error');
              }
            } finally {
              dl.classList.remove('is-loading');
              dlTask.done();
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
        prog.remove();
        box.innerHTML = `<p class="hint">Lỗi tìm nhạc: ${err.message}</p>`;
      } finally {
        task.done();
      }
    });
  });

  renderDurationPresets('#auto-dur-row', (sec) => {
    setAutoDuration(sec);
  }, { includeAuto: true, customBarSel: '#auto-dur-custom' });
  const syncAutoCustom = () => {
    const n = Number($('#f-auto-dur-num')?.value || 0);
    const u = $('#f-auto-dur-unit')?.value || 'sec';
    const s = u === 'min' ? Math.round(n * 60) : Math.round(n);
    if (s >= 8 && s <= 1200) setAutoDuration(s);
  };
  $('#f-auto-dur-num')?.addEventListener('input', syncAutoCustom);
  $('#f-auto-dur-unit')?.addEventListener('change', syncAutoCustom);

  renderDurationPresets('#form-dur-row', (sec) => {
    state.targetDurationSec = sec;
    if ($('#f-duration-unit')) $('#f-duration-unit').value = 'sec';
    $('#f-duration').value = String(sec);
    applyAutoAspectForDuration(sec);
    updateFormDurationEstimate();
    updatePrompt();
  }, { includeAuto: false });

  const syncManualDur = () => {
    const raw = Number($('#f-duration').value);
    const unit = $('#f-duration-unit')?.value || 'sec';
    const v = unit === 'min' ? Math.round(raw * 60) : Math.round(raw);
    if (v >= 8 && v <= 1200) {
      state.targetDurationSec = v;
      applyAutoAspectForDuration(v);
    }
    updateFormDurationEstimate();
    updatePrompt();
  };
  $('#f-duration').addEventListener('input', syncManualDur);
  $('#f-duration-unit')?.addEventListener('change', syncManualDur);
  $('#f-3d-aspect')?.addEventListener('change', () => {
    state.manualAspectOverride = true;
    updatePrompt();
  });
  $('#f-3d-story-mode')?.addEventListener('change', () => {
    state.storyMode = $('#f-3d-story-mode').value;
    updatePrompt();
  });
  $('#f-3d-host-vault')?.addEventListener('input', () => {
    state.hostVaultId = $('#f-3d-host-vault').value.trim();
    updatePrompt();
  });
  document.querySelectorAll('#story-style-picker .ss-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.storyStyleTab = btn.dataset.group || 'A';
      renderStoryStylePicker();
    });
  });
  document.querySelectorAll('#ss-filter-row .ss-filter-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.storyStyleCat = btn.dataset.cat || 'all';
      renderStoryStylePicker();
    });
  });
  form.querySelectorAll('input, select, textarea').forEach((el) => syncFieldAria(el));
  form.addEventListener('blur', (e) => syncFieldAria(e.target, true), true);
  form.addEventListener('input', (e) => { if (e.target.hasAttribute('aria-invalid')) syncFieldAria(e.target); });
  form.addEventListener('invalid', (e) => { announcedFields.add(e.target); syncFieldAria(e.target); }, true);
  $('#f-engine').addEventListener('change', () => { onEngineFieldChange(true); suggestId(); updateFormDurationEstimate(); updatePrompt(); });
  $('#f-language').addEventListener('change', () => setLanguage($('#f-language').value));
  $('#ep-search')?.addEventListener('input', (ev) => { epFilter.q = ev.target.value; scheduleSaveUiState(); renderEpisodes(); });
  $('#ep-filter-engine')?.addEventListener('change', (ev) => {
    epFilter.engine = ev.target.value;
    if (epFilter.engine === 'localized-dub' && (epFilter.ypp === 'ypp_safe' || epFilter.ypp === 'ai_label')) {
      epFilter.ypp = 'all';
      if ($('#ep-filter-ypp')) $('#ep-filter-ypp').value = 'all';
    }
    scheduleSaveUiState();
    renderEpisodes();
  });
  $('#ep-filter-kind')?.addEventListener('change', (ev) => {
    epFilter.kind = ev.target.value;
    if (epFilter.kind === 'localized_dub' && (epFilter.ypp === 'ypp_safe' || epFilter.ypp === 'ai_label')) {
      epFilter.ypp = 'all';
      if ($('#ep-filter-ypp')) $('#ep-filter-ypp').value = 'all';
    }
    scheduleSaveUiState();
    renderEpisodes();
  });
  $('#ep-filter-lang')?.addEventListener('change', (ev) => { epFilter.lang = ev.target.value; scheduleSaveUiState(); renderEpisodes(); });
  $('#ep-filter-ypp')?.addEventListener('change', (ev) => { epFilter.ypp = ev.target.value; scheduleSaveUiState(); renderEpisodes(); });
  $('#ep-filter-status')?.addEventListener('change', (ev) => { epFilter.status = ev.target.value; scheduleSaveUiState(); renderEpisodes(); });
  $('#ep-filter-reset')?.addEventListener('click', () => {
    epFilter.q = '';
    epFilter.engine = 'all';
    epFilter.kind = 'all';
    epFilter.lang = 'all';
    epFilter.ypp = 'all';
    epFilter.status = 'all';
    if ($('#ep-search')) $('#ep-search').value = '';
    if ($('#ep-filter-engine')) $('#ep-filter-engine').value = 'all';
    if ($('#ep-filter-kind')) $('#ep-filter-kind').value = 'all';
    if ($('#ep-filter-lang')) $('#ep-filter-lang').value = 'all';
    if ($('#ep-filter-ypp')) $('#ep-filter-ypp').value = 'all';
    if ($('#ep-filter-status')) $('#ep-filter-status').value = 'all';
    scheduleSaveUiState();
    renderEpisodes();
  });
  window.addEventListener('studio:episodes-changed', () => {
    loadOverview().then(() => renderEpisodes()).catch(() => {});
  });
  form.addEventListener('input', updatePrompt);
  form.addEventListener('submit', (e) => e.preventDefault());

  // Import Formats Backup
  $('#import-formats-file')?.addEventListener('change', async (e) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const task = startGlobalTask({ title: 'Đang nhập backup Dạng Video', detail: f.name, indeterminate: true });
    try {
      const txt = await f.text();
      const payload = JSON.parse(txt);
      const res = await post('/api/formats/import', { payload, mode: 'merge' });
      if (!res.ok) { toast(res.error || 'Import thất bại', 'error'); return; }
      await loadOverview();
      renderFormatCards();
      state.trends?.refreshCachedList();
      toast(`Đã khôi phục ${res.importedCount} dạng video (tổng ${res.totalCustom} dạng tự lưu).`);
    } catch (err) {
      toast(`File backup JSON không hợp lệ: ${err.message}`, 'error');
    } finally {
      e.target.value = '';
      task.done();
    }
  });

  onEngineFieldChange();
  setBriefMode('manual');
  updateFormDurationEstimate();
  updatePrompt();

  $('#save-brief').addEventListener('click', () => {
    const brief = validBrief();
    if (!brief) return;
    withButtonLoading($('#save-brief'), 'Đang lưu…', async () => {
      const r = await post('/api/brief', brief);
      if (r.ok) {
        toast(`Đã lưu ${r.briefPath}`);
        setBriefReceipt({
          status: 'ok',
          title: '✅ Đã lưu Brief thành công',
          detail: `File: ${r.briefPath} · Tập: ${brief.episodeId}`,
          nextStep: 'Bước tiếp theo: Bấm "Gửi thẳng sang Antigravity" hoặc "Sao chép lệnh" để AI bắt đầu sản xuất.',
        });
      } else {
        toast('Không lưu được brief', 'error');
        setBriefReceipt({
          status: 'error',
          title: '❌ Lưu Brief thất bại',
          detail: r.error || 'Không ghi được workspace/STUDIO_BRIEF.json',
          nextStep: 'Kiểm tra lại mã tập hoặc thử lưu lại.',
        });
      }
    });
  });

  $('#copy-prompt').addEventListener('click', () => {
    const brief = validBrief();
    if (!brief) return;
    withButtonLoading($('#copy-prompt'), 'Đang sao chép…', async () => {
      const r = await post('/api/brief', brief);
      const ok = await copyText(r.promptText ?? localPrompt(brief));
      toast(ok ? 'Đã lưu brief và sao chép lệnh, dán vào chat Antigravity.' : 'Đã lưu brief. Trình duyệt chặn sao chép, hãy chọn lệnh ở khung bên phải.', ok ? 'ok' : 'error');
      setBriefReceipt({
        status: ok ? 'ok' : 'error',
        title: ok ? '✅ Đã lưu Brief & sao chép lệnh' : '⚠ Đã lưu Brief (chưa copy được)',
        detail: `File: ${r.briefPath || 'workspace/STUDIO_BRIEF.json'}`,
        nextStep: ok ? 'Dán lệnh vừa sao chép vào chat Antigravity để bắt đầu.' : 'Bôi đen ô "Lệnh sẽ gửi" bên dưới để copy thủ công.',
      });
    });
  });

  $('#send-ag').addEventListener('click', () => {
    const brief = validBrief();
    if (!brief) return;
    const isGw = willUseGeminiWebForBrief(brief.engine);
    const pauseAtStillsQa = Boolean($('#f-pause-stills')?.checked);
    const autoMilestones = getTab2AutoMilestones();
    const guidedSteps = !(autoMilestones.story && autoMilestones.audio && autoMilestones.assets && autoMilestones.stills);
    const loadingText = isGw ? 'Đang đưa vào hàng đợi…' : 'Đang gửi Antigravity…';
    withButtonLoading($('#send-ag'), loadingText, async () => {
      const r = await post('/api/antigravity/start', {
        ...brief,
        autoMilestones,
        pauseAtStillsQa,
        guidedSteps,
        asyncQueue: true,
      });
      if (r.ok && r.queued && r.engine === 'gemini_web') {
        state.activeCreateJobId = r.jobId;
        const batchMsg = r.batchCount >= 2 ? ` (Batch ${r.batchCount} tập)` : '';
        setBriefReceipt({
          status: 'ok',
          title: `🚀 Đang tạo${batchMsg} "${r.episodeId}" (Gemini Web · 0 token AGY)`,
          detail: guidedSteps
            ? 'Quy trình 4 mốc duyệt thủ công: 1. Kịch bản → 2. Audio → 3. Nhân vật/Bối cảnh 1-Thread → 4. Stills QA → Render MP4.'
            : 'Đang chạy tự động các mốc đã bật Auto ra final.mp4.',
          nextStep: 'Đã chuyển sang Tab Tiến trình để bạn bấm vào từng bước xem/duyệt trực tiếp.',
          openQueueJobId: r.jobId,
          allowNextVideo: true,
        });
        toast(`🚀 Đã bắt đầu tạo${batchMsg} "${r.episodeId}" — đang mở Tiến trình trực tiếp!`, 'ok', {
          actionLabel: '⚡ Xem tiến trình',
          onAction: () => openQueueSubtab(r.jobId),
        });
        // Auto-bump episodeId so user can immediately create the next video without overwriting!
        suggestId();
        updatePrompt();
        openQueueSubtab(r.jobId);
      } else if (r.ok && r.engine === 'gemini_web') {
        await loadOverview();
        state.selectedEpisode = r.episodeId || brief.episodeId;
        renderEpisodes();
        const stepsSummary = (r.pipelineSteps || [])
          .map((s) => `${s.ok ? '✅' : '⚠'} ${s.step}: ${s.summary}`)
          .join(' · ');
        setBriefReceipt({
          status: 'ok',
          title: `✅ Đã tạo tập ${r.episodeId} bằng Gemini Web (${((r.elapsedMs || 0) / 1000).toFixed(1)}s · 0 token AGY)`,
          detail: stepsSummary || `Đã lưu ${r.scriptPath}`,
          nextStep: 'Chuyển sang Tab "Quản lý & Render" để xem Stills QA, chấm QA bằng Gemini Web hoặc Render MP4.',
          openMonitor: false,
        });
        selectTab($('#tab-manage'));
        toast(`Đã tạo tập ${r.episodeId} bằng Gemini Web!`);
      } else if (r.ok) {
        if (r.conversationId) state.telemetry?.pinSession(r.conversationId);
        setBriefReceipt({
          status: 'ok',
          title: `✅ Đã mở phiên Antigravity RIÊNG cho "${brief.episodeId}" (không dùng chung context)`,
          detail: `Phiên mới: ${r.conversationId ? r.conversationId.slice(0, 12) : 'Đã khởi tạo'} · Đã gắn thẻ theo dõi 0-token trong Tab Tiến trình.`,
          nextStep: 'Bạn có thể tạo tiếp video khác ngay bây giờ, hoặc bấm Xem tiến trình / Agent Live.',
          openMonitor: true,
          openQueueJobId: r.jobId || null,
          allowNextVideo: true,
        });
        toast(`✅ Đã mở phiên Antigravity riêng cho "${brief.episodeId}" — đang theo dõi ở Tab Tiến trình!`, 'ok', {
          actionLabel: '⚡ Xem tiến trình',
          onAction: () => openQueueSubtab(r.jobId || null),
        });
        suggestId();
        updatePrompt();
      } else {
        const ok = await copyText(r.promptText);
        setBriefReceipt({
          status: 'error',
          title: isGw ? '⚠ Gemini Web chưa chạy được' : '⚠ Chưa gọi được cầu nối Antigravity',
          detail: `${r.reason ?? 'Đang chạy ngoài IDE.'}${ok ? ' (Đã tự sao chép lệnh vào clipboard)' : ''}`,
          nextStep: isGw
            ? 'Bấm "⚙️ Cài đặt" trên header → bấm "🔑 Mở Chrome đăng nhập Gemini Web" rồi thử lại.'
            : (ok ? 'Mở chat Antigravity và dán (Cmd+V) lệnh vừa sao chép.' : 'Sao chép lệnh trong khung bên dưới.'),
        });
        toast(`${r.reason ?? 'Chưa gửi được.'}${ok ? ' Lệnh đã được sao chép.' : ''}`, 'error', {
          actionLabel: '⚙️ Mở Cài đặt kết nối',
          onAction: openAiConnectionSettings,
        });
      }
    });
  });
}

function openQueueSubtab(focusJobId = null) {
  selectTab($('#tab-manage'));
  switchManageSubtab('queue', focusJobId);
}

function switchManageSubtab(which = 'library', focusJobId = null) {
  const isQueue = which === 'queue';
  const libBtn = $('#manage-subtab-library');
  const qBtn = $('#manage-subtab-queue');
  const libView = $('#manage-library-view');
  const qView = $('#manage-queue-view');
  if (libBtn) libBtn.setAttribute('aria-selected', String(!isQueue));
  if (qBtn) qBtn.setAttribute('aria-selected', String(isQueue));
  if (libView) libView.hidden = isQueue;
  if (qView) qView.hidden = !isQueue;
  if (isQueue) {
    renderQueueDashboard();
    if (focusJobId) highlightQueueJob(focusJobId);
  }
}

function setBriefReceipt({ status = 'ok', title, detail, nextStep, openMonitor = false, openQueueJobId = null, allowNextVideo = false }) {
  const box = $('#brief-action-receipt');
  if (!box) return;
  box.hidden = false;
  box.replaceChildren();
  const card = document.createElement('div');
  card.className = `action-receipt-card${status === 'error' ? ' is-error' : ''}`;
  const head = document.createElement('div');
  head.className = 'receipt-head';
  const strong = document.createElement('strong');
  strong.textContent = title;
  const ts = document.createElement('span');
  ts.className = 'hint';
  ts.style.margin = '0';
  ts.textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  head.append(strong, ts);
  card.append(head);

  if (detail) {
    const p = document.createElement('p');
    p.className = 'hint';
    p.style.margin = '0';
    p.textContent = detail;
    card.append(p);
  }
  if (nextStep) {
    const np = document.createElement('p');
    np.className = 'step-next-hint';
    np.textContent = `👉 ${nextStep}`;
    card.append(np);
  }
  const actionRow = document.createElement('div');
  actionRow.className = 'receipt-actions';
  if (openQueueJobId) {
    const qBtn = document.createElement('button');
    qBtn.type = 'button';
    qBtn.className = 'btn btn-sm primary';
    qBtn.textContent = '⚡ Xem tiến trình & Hàng đợi →';
    qBtn.addEventListener('click', () => openQueueSubtab(openQueueJobId));
    actionRow.append(qBtn);
  }
  if (allowNextVideo) {
    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn btn-sm';
    nextBtn.textContent = '➕ Chuẩn bị tạo video tiếp theo';
    nextBtn.addEventListener('click', () => {
      const topicEl = $('#f-topic');
      if (topicEl) {
        topicEl.value = '';
        topicEl.focus();
      }
      suggestId();
      updatePrompt();
      toast('✨ Form đã sẵn sàng cho video tiếp theo (video cũ vẫn chạy nền đa luồng)!', 'ok');
    });
    actionRow.append(nextBtn);
  }
  if (openMonitor) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm';
    btn.textContent = 'Mở Tab Agent & Token Live →';
    btn.addEventListener('click', () => selectTab($('#tab-monitor')));
    actionRow.append(btn);
  }
  if (actionRow.childElementCount > 0) card.append(actionRow);
  box.append(card);
}

/* ---------- Tab 3: Guided 5-Step Stepper & Render ---------- */
const costDialog = $('#cost-dialog');
let pendingPaidRun = null;
const deleteEpDialog = $('#delete-ep-dialog');
let pendingDeleteEp = null;
if (deleteEpDialog) {
  deleteEpDialog.addEventListener('close', async () => {
    const epToDelete = pendingDeleteEp;
    pendingDeleteEp = null;
    if (deleteEpDialog.returnValue !== 'confirm' || !epToDelete) return;
    const delBtn = $('#ep-delete-btn');
    await withButtonLoading(delBtn, isUiLangEn() ? 'Deleting…' : 'Đang xóa…', async () => {
      try {
        const resp = await fetch(`/api/episodes/${encodeURIComponent(epToDelete.id)}`, { method: 'DELETE' });
        const out = await resp.json().catch(() => ({}));
        if (!resp.ok || !out.ok) {
          toast(out.error || (isUiLangEn() ? 'Failed to delete episode.' : 'Không thể xóa tập.'), 'error');
          return;
        }
        toast(isUiLangEn() ? `Deleted episode ${epToDelete.id}.` : `Đã xóa tập ${epToDelete.id}.`, 'ok');
        if (state.selectedEpisode === epToDelete.id) state.selectedEpisode = null;
        scheduleSaveUiState();
        await loadOverview();
      } catch (err) {
        toast(`Lỗi khi xóa tập: ${err?.message ?? err}`, 'error');
      }
    });
  });
}
costDialog.addEventListener('close', () => {
  const ok = costDialog.returnValue === 'confirm';
  costDialog.returnValue = '';
  const job = pendingPaidRun;
  pendingPaidRun = null;
  if (ok && job) runAction(job.episodeId, job.action, job.label, { confirmPaid: true });
});

async function uploadAnchorFile(episodeId, anchorId, file) {
  const task = startGlobalTask({ title: `Đang tải lên ảnh neo ${anchorId}`, detail: file.name, pct: 0, indeterminate: false });
  try {
    const res = await uploadWithProgress(
      `/api/episodes/${encodeURIComponent(episodeId)}/ai-upload-anchor?anchor=${encodeURIComponent(anchorId)}`,
      file,
      { 'Content-Type': 'application/octet-stream', 'X-File-Name': file.name },
      (pct) => task.update({ pct, detail: `${file.name} (${pct}%)` })
    );
    if (!res.ok) { toast(res.error ?? 'Không nạp được ảnh neo', 'error'); return; }
    state.aiStatus = res.aiStatus;
    toast(`Đã nạp ảnh neo ${anchorId} (${res.relPath}).`);
    await loadOverview();
    renderEpisodes();
  } catch (err) {
    toast(`Lỗi tải ảnh neo: ${err.message}`, 'error');
  } finally {
    task.done();
  }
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
  const task = startGlobalTask({ title: `Đang tải clip cho cảnh ${sceneId}`, detail: file.name, pct: 0, indeterminate: false });
  try {
    const res = await uploadWithProgress(
      `/api/episodes/${encodeURIComponent(episodeId)}/ai-upload?scene=${sceneId}`,
      file,
      { 'Content-Type': 'application/octet-stream', 'X-File-Name': file.name },
      (pct) => task.update({ pct, detail: `${file.name} (${pct}%)` })
    );
    if (!res.ok) { toast(res.error ?? 'Không nạp được clip', 'error'); return; }
    state.aiStatus = res.aiStatus;
    toast(`Đã nạp cảnh ${sceneId}: ${res.imported.meta.durationSec}s (${res.imported.meta.width}x${res.imported.meta.height})`);
    await loadOverview();
    renderEpisodes();
  } catch (err) {
    toast(`Lỗi tải clip: ${err.message}`, 'error');
  } finally {
    task.done();
  }
}

function updateStep4FlowButtons(status) {
  const renderBtn = document.querySelector('#stepper-list button[data-action="render"]');
  if (!renderBtn) return;
  const actions = renderBtn.parentElement;
  if (!actions) return;
  actions.querySelectorAll('.flow-sync-step-btn').forEach((el) => el.remove());

  const est4 = status?.estimate;
  const flowSt = status?.flowState;
  const isUiEn = isUiLangEn();
  if (est4?.provider === 'google-flow' && est4.missingShots > 0) {
    const nextMissing = est4.shots?.find((s) => s.status === 'needs_generation')?.sceneId ?? null;
    if (nextMissing && (flowSt?.projectUrl || est4.readyShots > 0)) {
      const syncBtn = document.createElement('button');
      syncBtn.type = 'button';
      syncBtn.className = 'btn btn-sm flow-sync-step-btn';
      syncBtn.textContent = isUiEn ? '🔄 Check & Sync Flow' : '🔄 Check & Đồng bộ Flow';
      syncBtn.addEventListener('click', () => {
        if (typeof window.__runFlowAutoForCurrentEp === 'function') {
          window.__runFlowAutoForCurrentEp(null, syncBtn, { syncOnly: true });
        }
      });
      actions.insertBefore(syncBtn, renderBtn);
      renderBtn.textContent = isUiEn
        ? `▶ Resume Scene ${nextMissing}/${est4.totalShots}`
        : `▶ Tiếp tục từ Cảnh ${nextMissing}/${est4.totalShots}`;
      return;
    }
  }
  renderBtn.textContent = isUiEn ? 'Render Video' : 'Render Video';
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
  if (!res.ok) { wb.hidden = true; return; }
  state.aiStatus = res;
  renderAiWorkbench(ep, res);
  updateStep4FlowButtons(res);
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
    const task = startGlobalTask({ title: 'Đang lưu cấu hình Video AI…', detail: prov, indeterminate: true });
    try {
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
        toast('Đã cập nhật cấu hình Video AI.');
      }
    } finally {
      task.done();
    }
  };
  wbProv.onchange = () => saveWbConfig(true);
  wbModel.onchange = () => saveWbConfig(false);
  wbPlan.onchange = () => saveWbConfig(false);
  wbSub.onchange = () => saveWbConfig(false);

  $('#ai-open-flow').href = status.flowUrl || 'https://labs.google/fx/tools/flow';
  const runFlowAuto = (sceneIds, btnEl, opts = {}) => {
    if (!status.hasTimeline) {
      toast('Hãy chạy Bước 2 (Tạo & nghe thử audio) trước khi chạy Google Flow.', 'error');
      return;
    }
    const targetCount = sceneIds?.length ?? est.missingShots;
    if (!sceneIds?.length && est.missingShots === 0) {
      if (opts.autoRenderAfter) {
        runAction(ep.id, 'render', 'Render Video');
      } else {
        toast('Tất cả các cảnh đã có đủ clip MP4 rồi!');
      }
      return;
    }
    const creditsPerShot = est.totalShots > 0 ? Math.round((est.estimatedFlowCredits || 0) / Math.max(1, est.missingShots || est.totalShots)) : 20;
    const estCr = sceneIds?.length ? sceneIds.length * creditsPerShot : est.estimatedFlowCredits;
    const nextMissingShot = est.shots?.find((s) => s.status === 'needs_generation')?.sceneId ?? 1;
    if (!opts.syncOnly) {
      const confirmMsg = sceneIds?.length
        ? `Chạy Playwright mở Google Flow tạo clip cho Cảnh ${sceneIds.join(', ')} (~${estCr} credits Flow, 0 token AGY)?`
        : opts.autoRenderAfter
          ? `Tự động quét & đồng bộ clip đã xong trên Google Flow, sau đó chạy tiếp từ Cảnh ${nextMissingShot}/${est.totalShots} (còn thiếu ${targetCount} cảnh · tối đa ~${estCr} credits) rồi ghép thành Video MP4 luôn?`
          : `Tự động đồng bộ Project Flow rồi chạy tiếp từ Cảnh ${nextMissingShot}/${est.totalShots} (còn thiếu ${targetCount} cảnh)?`;
      if (!window.confirm(confirmMsg)) return;
    }

    const opId = `flow_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    withButtonLoading(btnEl, opts.syncOnly ? 'Đang kiểm tra Flow…' : 'Đang chạy Flow…', async () => {
      const task = startGlobalTask({
        title: opts.syncOnly ? `Kiểm tra & đồng bộ Flow (${ep.id})` : `Google Flow Playwright (${ep.id})`,
        detail: opts.syncOnly
          ? 'Đang mở Project Flow kiểm tra các clip đã render xong…'
          : `Đang đồng bộ & chạy tiếp từ Cảnh ${nextMissingShot}/${est.totalShots}…`,
      });
      let stopPoll = pollServerProgress(opId, (pr) => {
        task.update?.({ pct: pr.pct, detail: pr.message });
        if (pr.status !== 'running') { stopPoll?.(); stopPoll = null; }
      });
      try {
        const out = await post(`/api/episodes/${encodeURIComponent(ep.id)}/ai-flow-automate`, {
          sceneIds: sceneIds?.length ? sceneIds : undefined,
          syncOnly: Boolean(opts.syncOnly),
          opId,
        });
        if (out.aiStatus) {
          state.aiStatus = out.aiStatus;
          renderAiWorkbench(ep, out.aiStatus);
          updateStep4FlowButtons(out.aiStatus);
        }
        if (out.needsLogin) {
          toast(out.message || 'Hãy đăng nhập Google trong cửa sổ Chrome vừa mở rồi bấm chạy lại.', 'error');
        } else if (out.ok) {
          toast(out.message || 'Đã đồng bộ & nạp clip từ Google Flow thành công!', 'ok');
          await loadOverview();
          const remaining = out.aiStatus?.estimate?.missingShots ?? 0;
          if (!opts.syncOnly && opts.autoRenderAfter && remaining === 0) {
            runAction(ep.id, 'render', 'Render Video');
          }
        } else {
          toast(out.message || out.error || 'Tự chạy Google Flow gặp lỗi.', 'error');
        }
      } catch (err) {
        toast(`Lỗi Google Flow Playwright: ${err?.message ?? err}`, 'error');
      } finally {
        stopPoll?.();
        task.done();
      }
    });
  };
  window.__runFlowAutoForCurrentEp = runFlowAuto;

  const flowAutoBtn = $('#ai-flow-auto-btn');
  if (flowAutoBtn) {
    flowAutoBtn.hidden = est.provider !== 'google-flow';
    flowAutoBtn.disabled = est.missingShots === 0;
    flowAutoBtn.onclick = () => runFlowAuto(null, flowAutoBtn);
  }

  const extractBtn = $('#ai-extract-chains-btn');
  extractBtn.onclick = () => {
    withButtonLoading(extractBtn, 'Đang trích…', async () => {
      const task = startGlobalTask({ title: 'Đang trích khung cuối (Chain)', detail: ep.id, indeterminate: true });
      try {
        const out = await post(`/api/episodes/${encodeURIComponent(ep.id)}/ai-extract-chains`, {});
        if (!out.ok) { toast(out.error ?? 'Không trích được khung cuối', 'error'); return; }
        const n = out.extracted?.length ?? 0;
        toast(n > 0 ? `Đã trích ${n} khung cuối (chain_from_scene_XX.jpg).` : 'Chưa có cảnh chain nào sẵn clip trước để trích.');
        if (out.aiStatus) { state.aiStatus = out.aiStatus; renderAiWorkbench(ep, out.aiStatus); }
      } finally {
        task.done();
      }
    });
  };
  const aiRefreshBtn = $('#ai-refresh-btn');
  aiRefreshBtn.onclick = () => withButtonLoading(aiRefreshBtn, 'Đang quét…', () => loadAiWorkbench(ep.id));
  $('#ai-placeholder-btn').onclick = () => {
    if (!status.hasTimeline) { toast('Hãy chạy Bước 2 (Tạo & nghe thử audio) trước khi dựng nháp Mock.', 'error'); return; }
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
    fileInp.addEventListener('change', () => { const f = fileInp.files?.[0]; if (f) uploadClipFile(ep.id, shot.sceneId, f); });
    fileLbl.append(fileInp, document.createTextNode('Tải clip lên / Kéo thả'));
    actions.append(copyBtn, fileLbl);
    if (est.provider === 'google-flow') {
      const shotFlowBtn = document.createElement('button');
      shotFlowBtn.type = 'button';
      shotFlowBtn.className = 'btn';
      shotFlowBtn.textContent = shot.status === 'needs_generation' ? '🤖 Tạo trên Flow' : '🤖 Tạo lại trên Flow';
      shotFlowBtn.addEventListener('click', () => runFlowAuto([shot.sceneId], shotFlowBtn));
      actions.append(shotFlowBtn);
    }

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
      impBtn.addEventListener('click', () => {
        withButtonLoading(impBtn, 'Đang gán…', async () => {
          const out = await post(`/api/episodes/${encodeURIComponent(ep.id)}/ai-import-download`, { sceneId: shot.sceneId, filename: dlSel.value });
          if (!out.ok) { toast(out.error ?? 'Lỗi gán clip', 'error'); return; }
          toast(`Đã gán ${dlSel.value} vào cảnh ${shot.sceneId}.`);
          await loadOverview();
          renderEpisodes();
        });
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

function buildStepperSteps(ep) {
  const en = isUiLangEn();
  const isAnim = ep.engine === 'threejs-2d3d';
  const isAi = ep.engine === 'ai-video';

  const step3Action = 'stills';
  const step3Title = isAnim
    ? (en ? '3. Preview Characters & Stills QA' : '3. Duyệt Nhân vật & Ảnh tĩnh QA')
    : isAi
      ? (en ? '3. Export Storyboard & Flow Prompts' : '3. Xuất Bảng cảnh & Prompt Flow')
      : (en ? '3. Check Motion Frames & Layout QA' : '3. Kiểm tra khung hình Motion & QA');
  const step3Done = isAi ? (ep.hasStillsQa || ep.hasFlowPack) : ep.hasStillsQa;

  const rawSteps = [
    {
      num: 1,
      action: 'validate',
      title: en ? '1. Validate Script' : '1. Kiểm tra kịch bản',
      desc: en ? 'Verify word count, duration cap, and scene structure.' : 'Kiểm tra số từ, giới hạn thời lượng và cấu trúc các cảnh.',
      cost: '0 Token',
      done: ep.hasScript && ep.hasAudioPreview,
      ready: ep.hasScript,
      btnLabel: en ? 'Validate' : 'Kiểm tra kịch bản',
    },
    {
      num: 2,
      action: 'audio:preview',
      title: en ? '2. Voiceover & Timing Gate' : '2. Tạo giọng đọc & Duyệt thời lượng',
      desc: en ? 'Synthesize VieNeu/Edge speech + word timestamps & preview audio.' : 'Sinh giọng đọc + word timestamps và nghe thử âm thanh trước khi render.',
      cost: '0 Token',
      done: ep.hasAudioPreview,
      ready: ep.hasScript,
      btnLabel: en ? 'Generate Audio' : 'Tạo & Nghe thử Audio',
    },
    {
      num: 3,
      action: step3Action,
      title: step3Title,
      desc: isAnim
        ? (en ? 'Render still frames + 0-token Box3/Frustum geometry check.' : 'Xuất ảnh tĩnh các cảnh & kiểm tra va chạm 3D (không tốn render video).')
        : isAi
          ? (en ? 'Create storyboard preview + check credit/cost estimate.' : 'Xuất ảnh bảng cảnh & kiểm tra prompt / số credit Flow cần dùng.')
          : (en ? 'Verify all templates & subtitle safe bounds before MP4.' : 'Kiểm tra chữ tràn lề & bố cục các cảnh Motion trước khi xuất MP4.'),
      cost: '0 Token',
      done: step3Done,
      ready: ep.hasAudioPreview,
      btnLabel: en ? 'Run Stills QA' : 'Xuất ảnh QA',
      extraAction: isAnim ? { action: 'sheet', label: en ? 'Character Sheet' : 'Bảng nhân vật', done: ep.hasCharSheet } : null,
    },
    {
      num: 4,
      action: 'render',
      title: en ? '4. Render Video Track' : '4. Render video thô (MP4)',
      desc: isAi
        ? (en ? 'Assemble imported Flow clips or run Veo/Kling API + karaoke captions.' : 'Ghép các clip Flow đã nạp (hoặc gọi API) + chèn phụ đề karaoke.')
        : (en ? 'Render full 1080×1920 30fps video frames locally.' : 'Kết xuất toàn bộ khung hình 1080×1920 30fps trên máy.'),
      cost: isAi ? 'Flow / API' : '0 Token',
      done: ep.hasVideoRaw || ep.hasFinalMp4,
      ready: ep.hasAudioPreview,
      btnLabel: en ? 'Render Video' : 'Render Video',
    },
    {
      num: 5,
      action: 'master',
      title: en ? '5. Mix BGM & Master Final MP4' : '5. Ghép nhạc nền & Xuất bản cuối (-14 LUFS)',
      desc: en ? 'Duck BGM at -30 LUFS under voiceover & export final.mp4 + 4x4 QA grid.' : 'Trộn nhạc nền tự né giọng đọc + chuẩn âm lượng -14 LUFS ra final.mp4.',
      cost: '0 Token',
      done: ep.hasFinalMp4,
      ready: ep.hasVideoRaw,
      btnLabel: en ? 'Master final.mp4' : 'Xuất bản final.mp4',
    },
  ];

  // Pick single clear "Next Step" CTA
  let foundNext = false;
  for (const s of rawSteps) {
    if (!s.done && !foundNext && s.ready) {
      s.isNext = true;
      foundNext = true;
    } else {
      s.isNext = false;
    }
  }
  return rawSteps;
}

function triggerEpisodeAction(ep, action, label) {
  if (action === 'render' && ep.engine === 'ai-video' && state.aiStatus?.estimate) {
    const est = state.aiStatus.estimate;
    if (est.requiresPaidConfirmation) {
      pendingPaidRun = { episodeId: ep.id, action, label };
      $('#cost-dialog-body').textContent = `Cần gọi API ${est.provider} (${est.model}) cho ${est.missingShots} cảnh còn thiếu. Chi phí ước tính: ~$${est.estimatedUsd.toFixed(2)} USD.`;
      costDialog.showModal();
      return;
    }
    if (est.provider === 'google-flow' && est.missingShots > 0) {
      if (typeof window.__runFlowAutoForCurrentEp === 'function') {
        window.__runFlowAutoForCurrentEp(null, $('#ai-flow-auto-btn') || document.activeElement, { autoRenderAfter: true });
        return;
      }
      $('#ai-workbench')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      toast(`Còn thiếu ${est.missingShots}/${est.totalShots} clip từ Google Flow. Hãy bấm "🤖 Tự chạy Flow (Playwright)" bên dưới.`, 'error');
      return;
    }
  }
  runAction(ep.id, action, label);
}

const epFilter = { q: '', engine: 'all', kind: 'all', lang: 'all', ypp: 'all', status: 'all' };
const selectedVersionByEp = {};
let openRecapEditorId = null;
let openDubEditorId = null;
let openScriptEditorId = null;

function normSearch(str) {
  return String(str ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');
}

function getEngineContractClient(code) {
  return (state.overview?.engineContracts ?? []).find((c) => c.id === code) || null;
}

function engineFilterLabel(code) {
  const en = isUiLangEn();
  const contract = getEngineContractClient(code);
  if (contract) {
    const icon = contract.icon || '🎞';
    const label = en ? (contract.displayNameEn || contract.displayName) : contract.displayName;
    return `${icon} ${label}`;
  }
  if (code === 'threejs-2d3d') return en ? '🎨 2D/3D Animation' : '🎨 Hoạt hình 2D/3D';
  if (code === 'hyperframes-remotion') return en ? '📊 Motion / Data / Doc' : '📊 Đồ họa / Số liệu / Tài liệu';
  if (code === 'ai-video') return en ? '🎬 AI Video (Veo / Flow / Kling)' : '🎬 Video AI (Veo / Flow / Kling)';
  if (code === 'shadiao-bear') return en ? '🐼 Bear / Shadiao 2D Story' : '🐼 Hoạt hình Gấu / Truyện 2D';
  if (code === 'localized-dub') return en ? '🌐 Sub & Dubbing' : '🌐 Dịch & Lồng tiếng';
  if (code === 'movie-recap') return en ? '🍿 Movie Review & Recap' : '🍿 Review & Tóm tắt phim';
  const customFmt = (state.overview?.formats ?? []).find((f) => f.id === code || f.baseEngine === code);
  if (customFmt) return `✨ ${en ? (customFmt.nameEn || customFmt.name) : customFmt.name}`;
  return `🎞 ${code}`;
}

function populateEpisodeFilterOptions() {
  const all = state.overview?.episodes ?? [];
  const engSel = $('#ep-filter-engine');
  if (engSel) {
    const prev = epFilter.engine;
    const engines = new Set(['threejs-2d3d', 'hyperframes-remotion', 'ai-video', 'localized-dub', 'movie-recap']);
    for (const c of state.overview?.engineContracts ?? []) {
      if (c?.id) engines.add(c.id);
    }
    for (const f of state.overview?.formats ?? []) {
      if (f.baseEngine && f.baseEngine !== 'custom') engines.add(f.baseEngine);
      else if (f.id && !f.builtIn) engines.add(f.id);
    }
    for (const e of all) {
      if (e.engine) engines.add(e.engine);
    }
    engSel.replaceChildren();
    const optAll = document.createElement('option');
    optAll.value = 'all';
    optAll.textContent = isUiLangEn() ? 'All video types' : 'Mọi loại video';
    engSel.append(optAll);
    for (const code of engines) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = engineFilterLabel(code);
      engSel.append(opt);
    }
    engSel.value = engines.has(prev) ? prev : 'all';
    epFilter.engine = engSel.value;
  }

  const langSel = $('#ep-filter-lang');
  if (langSel) {
    const prev = epFilter.lang;
    const langs = new Set(['vi', 'en']);
    for (const e of all) {
      if (e.language) langs.add(String(e.language).toLowerCase());
    }
    langSel.replaceChildren();
    const optAll = document.createElement('option');
    optAll.value = 'all';
    optAll.textContent = isUiLangEn() ? 'All languages' : 'Mọi ngôn ngữ';
    langSel.append(optAll);
    for (const code of langs) {
      const opt = document.createElement('option');
      opt.value = code;
      opt.textContent = code === 'vi' ? '🇻🇳 Tiếng Việt (VI)' : code === 'en' ? '🇺🇸 English (EN)' : code.toUpperCase();
      langSel.append(opt);
    }
    langSel.value = langs.has(prev) ? prev : 'all';
    epFilter.lang = langSel.value;
  }
}

function yppBadgeHtml(e) {
  const en = isUiLangEn();
  if (e.monetizationTag === 'no_ypp_redub') return `<span class="badge bad" title="${en ? 'Translated re-dub of another source — not recommended for YPP' : 'Video dịch/lồng tiếng lại từ nguồn ngoài — không khuyến nghị bật YPP'}">${en ? '🔴 No YPP' : '🔴 Không bật YPP'}</span>`;
  if (e.monetizationTag === 'no_ypp_recap') return `<span class="badge bad" title="${en ? 'Low commentary ratio or original film music kept — high Reused Content / Content ID risk' : 'Tỉ lệ bình luận thấp hoặc còn nhạc phim gốc — rủi ro cao Reused Content / Content ID'}">${en ? '🔴 High YPP Risk' : '🔴 Rủi ro YPP'}</span>`;
  if (e.monetizationTag === 'ypp_caution') return `<span class="badge warn" title="${en ? 'Moderate commentary ratio — review Fair Use before monetizing' : 'Tỉ lệ bình luận trung bình — nên kiểm tra kỹ trước khi bật YPP'}">${en ? '🟡 YPP Caution' : '🟡 YPP Trung bình'}</span>`;
  if (e.monetizationTag === 'ai_label') return `<span class="badge warn">${en ? '🟡 YPP + AI label' : '🟡 YPP + nhãn AI'}</span>`;
  return `<span class="badge ok">${en ? '🟢 YPP safe' : '🟢 An toàn YPP'}</span>`;
}

function episodeMatchesFilter(e) {
  if (epFilter.engine !== 'all' && e.engine !== epFilter.engine) return false;
  if (epFilter.kind !== 'all' && e.productionKind !== epFilter.kind) return false;
  if (epFilter.lang !== 'all' && String(e.language || 'vi').toLowerCase() !== epFilter.lang) return false;
  if (epFilter.ypp !== 'all') {
    if (epFilter.ypp === 'no_ypp_redub') {
      if (e.monetizationTag !== 'no_ypp_redub' && e.monetizationTag !== 'no_ypp_recap') return false;
    } else if (e.monetizationTag !== epFilter.ypp) {
      return false;
    }
  }
  if (epFilter.status === 'rendered' && !e.hasFinalMp4) return false;
  if (epFilter.status === 'draft' && e.hasFinalMp4) return false;
  if (epFilter.status === 'has_warnings') {
    const hasWarn = (e.dubWarnings?.length ?? 0) > 0 || (e.qaIssueCount != null && e.qaIssueCount > 0);
    if (!hasWarn) return false;
  }
  const q = normSearch(epFilter.q.trim());
  if (q) {
    const verNames = Array.isArray(e.versions) ? e.versions.map((v) => v.filename).join(' ') : '';
    const hay = normSearch(
      `${e.id} ${e.title} ${e.sourceTitle ?? ''} ${e.translatedTitle ?? ''} ${e.sourceUrl ?? ''} ${e.language} ${e.sourceLang ?? ''} ${e.engine} ${getEngineLabel(e.engine)} ${engineFilterLabel(e.engine)} ${verNames}`,
    );
    if (!q.split(/\s+/).every((tok) => hay.includes(tok))) return false;
  }
  return true;
}

function focusEpisode(epId, { openEditor = false } = {}) {
  const ep = state.overview?.episodes?.find((x) => x.id === epId) || null;
  let clearedFilter = false;
  if (ep && !episodeMatchesFilter(ep)) {
    if (epFilter.engine !== 'all' && ep.engine !== epFilter.engine) {
      epFilter.engine = 'all';
      if ($('#ep-filter-engine')) $('#ep-filter-engine').value = 'all';
      clearedFilter = true;
    }
    if (epFilter.kind !== 'all' && ep.productionKind !== epFilter.kind) {
      epFilter.kind = 'all';
      if ($('#ep-filter-kind')) $('#ep-filter-kind').value = 'all';
      clearedFilter = true;
    }
    if (epFilter.lang !== 'all' && String(ep.language || 'vi').toLowerCase() !== epFilter.lang) {
      epFilter.lang = 'all';
      if ($('#ep-filter-lang')) $('#ep-filter-lang').value = 'all';
      clearedFilter = true;
    }
    if (epFilter.ypp !== 'all') {
      epFilter.ypp = 'all';
      if ($('#ep-filter-ypp')) $('#ep-filter-ypp').value = 'all';
      clearedFilter = true;
    }
    if (epFilter.status !== 'all') {
      epFilter.status = 'all';
      if ($('#ep-filter-status')) $('#ep-filter-status').value = 'all';
      clearedFilter = true;
    }
    if (epFilter.q.trim() && !episodeMatchesFilter(ep)) {
      epFilter.q = '';
      if ($('#ep-search')) $('#ep-search').value = '';
      clearedFilter = true;
    }
    if (clearedFilter) {
      toast(
        isUiLangEn()
          ? `Filter auto-switched to "All" so "${epId}" stays visible in the list.`
          : `Đã tự chuyển bộ lọc về "Tất cả" để hiển thị tập "${epId}" trong danh sách.`,
      );
    }
  }
  state.selectedEpisode = epId;
  if (openEditor && ep) {
    if (ep.productionKind === 'movie_recap') openRecapEditorId = epId;
    else if (ep.productionKind === 'localized_dub') openDubEditorId = epId;
    else openScriptEditorId = epId;
  }
  scheduleSaveUiState();
  renderEpisodes();
  requestAnimationFrame(() => {
    $('#episode-list button[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' });
  });
}

function makeParentJumpBtn(parentId, en0) {
  if (!parentId) return null;
  const parentEp = state.overview?.episodes?.find((x) => x.id === parentId);
  if (!parentEp) return null;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-sm';
  btn.textContent = en0
    ? `⬅️ Open Original (${parentEp.id})`
    : `⬅️ Xem lại bản cũ (${parentEp.id})`;
  btn.title = en0
    ? `Switch back to original episode ${parentEp.id}${parentEp.hasFinalMp4 ? ' (has rendered video)' : ''}`
    : `Mở lại tập cũ ${parentEp.id}${parentEp.hasFinalMp4 ? ' (vẫn còn nguyên video)' : ''}`;
  btn.addEventListener('click', () => focusEpisode(parentEp.id, { openEditor: false }));
  return btn;
}

function makeChildJumpBtns(epId, en0) {
  const children = (state.overview?.episodes ?? []).filter((x) => {
    const pId = x.parentId || x.recapInfo?.parentId || x.dubInfo?.parentId;
    return pId === epId;
  });
  return children.map((child) => {
    const suffix = child.id.startsWith(`${epId}_`) ? child.id.slice(epId.length + 1) : child.id;
    const statusTag = child.hasFinalMp4
      ? (en0 ? 'Rendered' : 'Đã render')
      : child.shots > 0
        ? (en0 ? `${child.shots} beats` : `${child.shots} đoạn`)
        : (en0 ? 'Draft · Step 2' : 'Chưa render · Bước 2');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm';
    btn.textContent = en0
      ? `➡️ Open ${suffix} (${statusTag})`
      : `➡️ Mở bản mới ${suffix} (${statusTag})`;
    btn.title = en0
      ? `Jump to forked version ${child.id} and open its editor`
      : `Chuyển sang tập mới ${child.id} (tách từ tập này) để chỉnh sửa / viết kịch bản / render`;
    btn.addEventListener('click', () => focusEpisode(child.id, { openEditor: !child.hasFinalMp4 }));
    return btn;
  });
}

function renderEpisodes() {
  populateEpisodeFilterOptions();
  const ul = $('#episode-list');
  ul.replaceChildren();
  const all = state.overview.episodes;
  const shown = all.filter(episodeMatchesFilter);
  const countEl = $('#ep-count');
  if (countEl) countEl.textContent = `${shown.length}/${all.length}`;
  const resetBtn = $('#ep-filter-reset');
  if (resetBtn) {
    const hasActive = Boolean(
      epFilter.q.trim() ||
      epFilter.engine !== 'all' ||
      epFilter.kind !== 'all' ||
      epFilter.lang !== 'all' ||
      epFilter.ypp !== 'all' ||
      epFilter.status !== 'all',
    );
    resetBtn.hidden = !hasActive;
  }
  if (shown.length === 0 && all.length > 0) {
    const emptyLi = document.createElement('li');
    emptyLi.className = 'ep-empty-filter';
    const msg = document.createElement('p');
    msg.className = 'hint';
    msg.textContent = isUiLangEn()
      ? `No episodes match current filter (${all.length} total).`
      : `Không có tập nào khớp bộ lọc hiện tại (đang có tổng ${all.length} tập).`;
    const clr = document.createElement('button');
    clr.type = 'button';
    clr.className = 'btn btn-sm';
    clr.textContent = isUiLangEn() ? '↺ Clear all filters' : '↺ Xoá toàn bộ lọc';
    clr.addEventListener('click', () => $('#ep-filter-reset')?.click());
    emptyLi.append(msg, clr);
    ul.append(emptyLi);
  }
  shown.forEach((e) => {
    const li = document.createElement('li');
    li.className = 'ep-item';
    const b = document.createElement('button');
    b.type = 'button';
    b.setAttribute('aria-pressed', String(state.selectedEpisode === e.id));
    const qa = e.qaIssueCount == null ? '' : e.qaIssueCount === 0 ? `<span class="badge ok">${t('qaClean')}</span>` : `<span class="badge bad">${e.qaIssueCount} ${t('qaErrors')}</span>`;
    const verCount = Array.isArray(e.versions) ? e.versions.length : 0;
    const fin = e.hasFinalMp4
      ? `<span class="badge ok">${verCount > 1 ? (isUiLangEn() ? `${verCount} versions` : `${verCount} bản`) : t('hasFinal')}</span>`
      : `<span class="badge">${t('notRendered')}</span>`;
    const langTag = `<span class="badge">${e.productionKind === 'localized_dub' ? `${String(e.sourceLang || '?').toUpperCase()}→` : ''}${String(e.language || 'vi').toUpperCase()}</span>`;
    const qj = getEpisodeQueueJob(e.id);
    let qBadge = '';
    if (qj) {
      const qLabel =
        qj.status === 'running'
          ? `⚡ ${qj.overallPct}%`
          : qj.status === 'queued'
            ? '🕒 Chờ'
            : qj.status === 'awaiting_review'
              ? '👀 Duyệt'
              : qj.status === 'failed'
                ? '⚠ Lỗi'
                : '⏸ Dừng';
      const qCls = qj.status === 'failed' ? 'bad' : qj.status === 'running' ? 'live' : 'warn';
      qBadge = `<span class="badge q-ep-pill is-${qCls}" data-qjob-id="${qj.id}">${qLabel}</span>`;
    }
    b.innerHTML = `<strong></strong><span class="ep-meta"><span class="badge"></span>${langTag}<span></span>${qa}${fin}${yppBadgeHtml(e)}${qBadge}</span>`;
    b.firstChild.textContent = `${e.id} · ${e.title}`;
    b.querySelector('.badge').textContent = getEngineLabel(e.engine);
    const durStr = e.totalDurationSec
      ? (e.targetDurationSec ? ` · ${e.totalDurationSec.toFixed(0)}/${e.targetDurationSec} ${t('secUnit')}` : ` · ${e.totalDurationSec.toFixed(0)} ${t('secUnit')}`)
      : (e.targetDurationSec ? ` · ${e.targetDurationSec} ${t('secUnit')}` : '');
    b.querySelector('.ep-meta > span:nth-child(3)').textContent = `${e.shots} ${t('shotsUnit')}${durStr}`;
    b.querySelector('.q-ep-pill')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      openQueueSubtab(qj?.id || null);
    });
    b.addEventListener('click', () => { state.selectedEpisode = e.id; scheduleSaveUiState(); renderEpisodes(); });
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
  const stepperList = $('#stepper-list');
  const advBox = $('#pipeline-advanced');
  const revealBtn = $('#ep-reveal-btn');
  const deleteBtn = $('#ep-delete-btn');

  const mediaEmpty = $('#ep-media-empty');

  thumbs.replaceChildren();
  stepperList.replaceChildren();
  advBox.replaceChildren();
  if (mediaEmpty) {
    mediaEmpty.hidden = true;
    mediaEmpty.replaceChildren();
  }

  if (!e) {
    $('#h-stage').textContent = t('hStageDefault');
    $('#stepper-panel').hidden = true;
    $('#ai-workbench').hidden = true;
    if ($('#ep-dub-banner')) $('#ep-dub-banner').hidden = true;
    if ($('#ep-recap-banner')) $('#ep-recap-banner').hidden = true;
    if ($('#ep-script-banner')) $('#ep-script-banner').hidden = true;
    if ($('#blind-qa-panel')) $('#blind-qa-panel').hidden = true;
    if ($('#ep-compliance-banner')) $('#ep-compliance-banner').hidden = true;
    if ($('#ep-version-bar')) $('#ep-version-bar').hidden = true;
    revealBtn.hidden = true;
    if (deleteBtn) deleteBtn.hidden = true;
    video.hidden = true; audio.hidden = true;
    return;
  }

  const blindQaPanel = $('#blind-qa-panel');
  if (blindQaPanel) {
    blindQaPanel.hidden = !(e.hasStillsQa || e.hasQaGrid);
    const resBox = $('#blind-qa-result');
    if (resBox && resBox.dataset.epId !== e.id) {
      resBox.hidden = true;
      resBox.replaceChildren();
    }
  }

  const isDubEp = e.productionKind === 'localized_dub';
  const dubBanner = $('#ep-dub-banner');
  if (dubBanner) {
    dubBanner.hidden = !isDubEp;
    dubBanner.replaceChildren();
    if (isDubEp) {
      const en0 = isUiLangEn();
      const dInfo = e.dubInfo || {};
      const dubItemId = dInfo.itemId || e.id.replace(/^dub_/, '');
      const canQuickRenderDub = (e.shots || 0) > 0 && (dInfo.untranslatedCount ?? 0) === 0;

      const headRow = document.createElement('div');
      headRow.className = 'dub-stage-head';
      const titleBox = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = en0
        ? '🌐 Subtitle & Dubbing Pro v3 (No YPP — Reused Content Risk)'
        : '🌐 Dịch Sub & Lồng tiếng Pro v3 (⚠️ Không khuyến nghị bật YPP)';
      const p = document.createElement('p');
      p.className = 'hint';
      p.style.margin = '2px 0 0';
      const parentNote = dInfo.parentId ? ` · ↳ ${en0 ? 'From' : 'Tách từ'} ${dInfo.parentId}` : '';
      p.textContent = en0
        ? `External source (${(e.sourceLang || '?').toUpperCase()} → ${(e.language || 'vi').toUpperCase()})${parentNote}. Use for translation tests or non-monetized channels.`
        : `Nguồn ngoài (${(e.sourceLang || '?').toUpperCase()} → ${(e.language || 'vi').toUpperCase()})${parentNote} — giữ nguyên bản cũ khi tạo bản mới để thử tối ưu v3 không ảnh hưởng bản đã xuất.`;
      titleBox.append(strong, p);

      const btnBar = document.createElement('div');
      btnBar.className = 'stage-head-actions';

      if (e.sourceUrl) {
        const a = document.createElement('a');
        a.className = 'btn btn-sm';
        a.href = e.sourceUrl; a.target = '_blank'; a.rel = 'noopener noreferrer';
        a.textContent = en0 ? 'Source video ↗' : 'Video gốc ↗';
        btnBar.append(a);
      }

      const editDubBtn = document.createElement('button');
      editDubBtn.type = 'button';
      editDubBtn.className = 'btn btn-sm primary';

      const freshDubBtn = document.createElement('button');
      freshDubBtn.type = 'button';
      freshDubBtn.className = 'btn btn-sm';
      freshDubBtn.textContent = en0 ? '🆕 New Version (Re-analyze v3)' : '🆕 Tạo bản mới (Phân tích lại)';
      freshDubBtn.title = en0
        ? 'Creates a completely separate _v2 episode with Whisper large-v3-turbo + OCR + Beats; keeps this old episode 100% untouched.'
        : 'Tạo tập mới (_v2, _v3…) phân tích lại theo chuẩn v3 (large-v3-turbo + OCR + Beats), giữ nguyên 100% bản cũ không ảnh hưởng.';
      freshDubBtn.addEventListener('click', () => withButtonLoading(freshDubBtn, en0 ? 'Creating…' : 'Đang tạo bản mới…', async () => {
        const opId = `dubnv_tab3_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const task = startGlobalTask({
          title: en0 ? `Creating fresh Dub v3 (${e.id})` : `Tạo bản mới & phân tích lại v3 (${e.id})`,
          detail: en0 ? 'Keeping old episode untouched · 0 tokens' : 'Giữ nguyên bản cũ · Whisper turbo + OCR (0 token)',
          pct: 3,
        });
        let stopPoll = pollServerProgress(opId, (pr) => {
          task.update?.({ pct: pr.pct, detail: pr.message });
          if (pr.status !== 'running') { stopPoll?.(); stopPoll = null; }
        });
        try {
          const out = await post('/api/dub/new-version', {
            itemId: dubItemId,
            mode: 'fresh_extract',
            asrModel: 'large-v3-turbo',
            separate: true,
            ocr: true,
            sourceLang: e.sourceLang || 'auto',
            targetLang: e.language || 'vi',
            opId,
          });
          if (!out.ok) {
            toast(out.error || 'Không tạo được bản mới.', 'error');
            return;
          }
          toast(
            en0
              ? `Created ${out.newDubId} (old ${e.id} kept intact)! Now translate & render in the editor.`
              : `Đã tạo tập mới ${out.newDubId} (video cũ ${e.id} vẫn giữ nguyên)! Hãy dịch & render ở trình chỉnh sửa.`,
          );
          await loadOverview();
          focusEpisode(out.newDubId, { openEditor: true });
        } finally {
          stopPoll?.();
          task.done();
        }
      }));

      const runQuickDubRender = (btnEl, { newVersion = false } = {}) => withButtonLoading(btnEl, en0 ? 'Rendering…' : 'Đang render…', async () => {
        const opId = `dub_tab3_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const task = startGlobalTask({
          title: newVersion
            ? (en0 ? `Rendering new Dub version (${e.id})` : `Render bản mới Dịch & Lồng tiếng (${e.id})`)
            : (en0 ? `Re-rendering Dub (${e.id})` : `Render đè Dịch & Lồng tiếng (${e.id})`),
          detail: e.title,
          pct: 3,
        });
        let stopPoll = pollServerProgress(opId, (pr) => {
          task.update?.({ pct: pr.pct, detail: pr.message });
          if (pr.status !== 'running') { stopPoll?.(); stopPoll = null; }
        });
        try {
          const activeFile = selectedVersionByEp[e.id] || e.latestVideoFile || undefined;
          const out = await post('/api/dub/render', {
            itemId: dubItemId,
            opId,
            newVersion,
            ...(!newVersion && activeFile ? { outFile: activeFile } : {}),
          });
          if (!out.ok) {
            toast(out.error || 'Lỗi khởi chạy render lồng tiếng.', 'error');
            return;
          }
          await new Promise((resolveDone, rejectDone) => {
            const iv = setInterval(async () => {
              const p = await fetch(`/api/progress?id=${encodeURIComponent(opId)}`).then((r) => r.json()).catch(() => null);
              const st = p?.progress?.status;
              if (st === 'done') { clearInterval(iv); resolveDone(st); }
              else if (st === 'error') { clearInterval(iv); rejectDone(new Error(p?.progress?.message || 'Render lỗi')); }
            }, 1200);
          });
          if (newVersion) delete selectedVersionByEp[e.id];
          toast(newVersion ? (en0 ? 'Rendered new Dub version!' : 'Đã render bản mới video lồng tiếng!') : (en0 ? 'Re-rendered Dub!' : 'Đã render lại video lồng tiếng!'));
          await loadOverview();
          renderEpisodes();
        } catch (err) {
          toast(err?.message || 'Lỗi render lồng tiếng.', 'error');
        } finally {
          stopPoll?.();
          task.done();
        }
      });

      const quickRenderDubBtn = document.createElement('button');
      quickRenderDubBtn.type = 'button';
      quickRenderDubBtn.className = 'btn btn-sm';
      quickRenderDubBtn.textContent = en0 ? '🎬 Overwrite Video (0 tokens)' : '🎬 Render đè Video (0 token)';
      quickRenderDubBtn.hidden = !canQuickRenderDub;
      quickRenderDubBtn.addEventListener('click', () => runQuickDubRender(quickRenderDubBtn, { newVersion: false }));

      btnBar.append(editDubBtn, freshDubBtn, quickRenderDubBtn);
      const dubParentBtn = makeParentJumpBtn(dInfo.parentId, en0);
      if (dubParentBtn) btnBar.append(dubParentBtn);
      makeChildJumpBtns(e.id, en0).forEach((b) => btnBar.append(b));
      if (e.hasFinalMp4 && canQuickRenderDub) {
        const quickNewDubBtn = document.createElement('button');
        quickNewDubBtn.type = 'button';
        quickNewDubBtn.className = 'btn btn-sm';
        quickNewDubBtn.textContent = en0 ? '➕ Render New Version' : '➕ Render bản mới';
        quickNewDubBtn.addEventListener('click', () => runQuickDubRender(quickNewDubBtn, { newVersion: true }));
        btnBar.append(quickNewDubBtn);
      }
      headRow.append(titleBox, btnBar);

      const pillsRow = document.createElement('div');
      pillsRow.className = 'recap-stats-bar';
      const addDubPill = (txt, extraClass = '') => {
        if (!txt) return;
        const sp = document.createElement('span');
        sp.className = `recap-pill${extraClass ? ` ${extraClass}` : ''}`;
        sp.textContent = txt;
        pillsRow.append(sp);
      };
      addDubPill(`💬 ${e.shots || 0} ${en0 ? 'lines' : 'câu'}${dInfo.untranslatedCount ? ` · ${dInfo.untranslatedCount} ${en0 ? 'untranslated' : 'chưa dịch'}` : ''}`);
      if (dInfo.isLegacyExtract) {
        addDubPill(`⚠️ ${en0 ? 'Legacy extract' : 'Bản bóc tách cũ'} (${dInfo.asrModel || 'small'})`, 'pill-warn');
      } else {
        addDubPill(`✓ Whisper ${dInfo.asrModel || 'large-v3-turbo'}${dInfo.ocrUsed ? ' + OCR' : ''}`);
      }
      if (dInfo.hasBeats) addDubPill('🎵 Beats ✓');
      const cmLabels = { dialogue: '💬 Hội thoại', cinema: '🎬 Phim', knowledge: '📚 Kiến thức', song: '🎵 Bài hát / MV' };
      addDubPill(cmLabels[dInfo.contentMode] || '💬 Hội thoại');
      addDubPill(dInfo.renderEngine === 'html_canvas' ? '✨ HTML5 Canvas Pro' : '⚡ ASS / libass');
      if (dInfo.fontFamily) addDubPill(`🔤 ${dInfo.fontFamily}`);
      if (dInfo.lyricEffect && dInfo.lyricEffect !== 'none') addDubPill(`✨ FX: ${dInfo.lyricEffect}`);

      dubBanner.append(headRow, pillsRow);

      const warnings = e.dubWarnings ?? [];
      const warnIds = [...new Set(
        warnings
          .map((w) => {
            const m = /#(\d+)/.exec(String(w));
            return m ? Number(m[1]) : NaN;
          })
          .filter((n) => Number.isFinite(n)),
      )];

      if (warnings.length > 0) {
        const warnDet = document.createElement('details');
        warnDet.className = 'dub-collapsible dub-warn-details';
        // Smart content-based default: open only when a small number of quick fixes exist (1-5); collapse if noisy (>5)
        if (warnIds.length > 0 && warnIds.length <= 5) warnDet.open = true;
        const warnSum = document.createElement('summary');
        warnSum.textContent = en0
          ? `⚠️ ${warnings.length} timing/length warning(s) — click for Quick Fix`
          : `⚠️ Có ${warnings.length} cảnh báo câu quá dài / nhịp thoại — bấm để mở Sửa nhanh`;
        warnDet.append(warnSum);

        warnings.slice(0, 8).forEach((w) => {
          const li = document.createElement('p');
          li.className = 'dub-banner-warn';
          li.textContent = `• ${w}`;
          warnDet.append(li);
        });
        if (warnings.length > 8) {
          const more = document.createElement('p');
          more.className = 'dub-banner-warn';
          more.textContent = en0 ? `… and ${warnings.length - 8} more lines.` : `… và ${warnings.length - 8} câu khác.`;
          warnDet.append(more);
        }

        if (warnIds.length > 0) {
          const fixBar = document.createElement('div');
          fixBar.className = 'dub-fix-bar';

          const runAutoShorten = (btnEl, { newVersion = false } = {}) => withButtonLoading(btnEl, en0 ? 'Shortening…' : 'Đang rút gọn & render…', async () => {
            const opId = `dubfix_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
            const task = startGlobalTask({
              title: en0 ? `Shortening ${warnIds.length} dub lines (${e.id})` : `Rút gọn ${warnIds.length} câu lồng tiếng (${e.id})`,
              detail: newVersion ? 'Gemini Web → Render bản mới (0 token AGY)' : 'Gemini Web → Render đè (0 token AGY)',
            });
            let stopPoll = pollServerProgress(opId, (pr) => {
              task.update?.({ pct: pr.pct, detail: pr.message });
              if (pr.status !== 'running') { stopPoll?.(); stopPoll = null; }
            });
            try {
              const activeFile = selectedVersionByEp[e.id] || e.latestVideoFile || undefined;
              const res = await post(`/api/episodes/${encodeURIComponent(e.id)}/dub-fix`, {
                mode: 'gemini_web',
                segmentIds: warnIds,
                rerender: true,
                newVersion,
                ...(!newVersion && activeFile ? { outFile: activeFile } : {}),
                opId,
              });
              if (res.ok) {
                if (newVersion) delete selectedVersionByEp[e.id];
                toast(newVersion
                  ? (en0 ? `Shortened ${res.updatedCount} lines & rendered new version!` : `Đã rút gọn ${res.updatedCount} câu & xuất bản mới!`)
                  : (en0 ? `Shortened ${res.updatedCount} lines & re-rendered!` : `Đã rút gọn ${res.updatedCount} câu & render lại thành công!`));
                await loadOverview();
                renderEpisodes();
              } else {
                toast(res.error || 'Không rút gọn được.', 'error');
              }
            } finally {
              stopPoll?.();
              task.done();
            }
          });

          const autoBtn = document.createElement('button');
          autoBtn.type = 'button';
          autoBtn.className = 'btn btn-sm primary';
          autoBtn.textContent = en0
            ? `✂️ Shorten ${warnIds.length} lines & Overwrite (0 AGY tokens)`
            : `✂️ Rút gọn ${warnIds.length} câu & Render đè (0 token)`;
          autoBtn.addEventListener('click', () => runAutoShorten(autoBtn, { newVersion: false }));

          const autoNewBtn = document.createElement('button');
          autoNewBtn.type = 'button';
          autoNewBtn.className = 'btn btn-sm';
          autoNewBtn.textContent = en0 ? '➕ Shorten & New Version' : '➕ Rút gọn & Render bản mới';
          autoNewBtn.addEventListener('click', () => runAutoShorten(autoNewBtn, { newVersion: true }));

          const manualBtn = document.createElement('button');
          manualBtn.type = 'button';
          manualBtn.className = 'btn btn-sm';
          manualBtn.textContent = en0
            ? `✏️ Quick-edit ${warnIds.length} lines (0 tokens)`
            : `✏️ Sửa nhanh ${warnIds.length} câu này`;

          const editorBox = document.createElement('div');
          editorBox.className = 'dub-fix-editor';
          editorBox.hidden = true;

          manualBtn.addEventListener('click', () => withButtonLoading(manualBtn, '…', async () => {
            if (!editorBox.hidden && editorBox.childElementCount > 0) {
              editorBox.hidden = true;
              return;
            }
            const res = await fetch(`/api/episodes/${encodeURIComponent(e.id)}/dub-segments?ids=${warnIds.join(',')}`).then((r) => r.json());
            if (!res.ok || !Array.isArray(res.segments)) {
              toast(res.error || 'Không tải được danh sách câu.', 'error');
              return;
            }
            editorBox.replaceChildren();
            const isTargetEn = String(res.targetLang || 'vi').toLowerCase().startsWith('en');
            const wps = isTargetEn ? 2.4 : 3.0;
            const inputs = [];
            for (const seg of res.segments) {
              const dur = Math.max(0.35, seg.end - seg.start);
              const idealMax = dur <= 0.6 ? 2 : Math.max(2, Math.floor(dur * wps));
              const row = document.createElement('div');
              row.className = 'dub-fix-row';
              const head = document.createElement('div');
              head.className = 'dub-fix-row-head';
              const meta = document.createElement('span');
              meta.textContent = `#${seg.id} · ${seg.start.toFixed(1)}–${seg.end.toFixed(1)}s (${dur.toFixed(1)}s · nên ≤ ${idealMax} từ)`;
              const wc = document.createElement('span');
              head.append(meta, wc);
              const src = document.createElement('p');
              src.className = 'dub-src';
              src.textContent = seg.text;
              const ta = document.createElement('textarea');
              ta.rows = 2;
              ta.value = seg.translated || '';
              const updateWc = () => {
                const words = ta.value.trim().split(/\s+/).filter(Boolean).length;
                wc.textContent = `${words} từ`;
                wc.style.color = words > idealMax ? '#fcd34d' : '#4ade80';
              };
              ta.addEventListener('input', updateWc);
              updateWc();
              inputs.push({ id: seg.id, ta });
              row.append(head, src, ta);
              editorBox.append(row);
            }

            const saveBar = document.createElement('div');
            saveBar.className = 'dub-fix-bar';
            const runDubFixRender = (btnEl, { newVersion = false } = {}) => withButtonLoading(btnEl, en0 ? 'Rendering…' : 'Đang lưu & render…', async () => {
              const opId = `dubman_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
              const task = startGlobalTask({
                title: newVersion
                  ? (en0 ? `Rendering new dub version (${e.id})` : `Render bản mới lồng tiếng (${e.id})`)
                  : (en0 ? `Re-rendering dub (${e.id})` : `Đang render lại lồng tiếng (${e.id})`),
                detail: '0 token (local TTS + FFmpeg)',
              });
              let stopPoll = pollServerProgress(opId, (pr) => {
                task.update?.({ pct: pr.pct, detail: pr.message });
                if (pr.status !== 'running') { stopPoll?.(); stopPoll = null; }
              });
              try {
                const edits = inputs.map((x) => ({ id: x.id, translated: x.ta.value.trim() }));
                const activeFile = selectedVersionByEp[e.id] || e.latestVideoFile || undefined;
                const out = await post(`/api/episodes/${encodeURIComponent(e.id)}/dub-fix`, {
                  mode: 'manual',
                  edits,
                  rerender: true,
                  newVersion,
                  ...(!newVersion && activeFile ? { outFile: activeFile } : {}),
                  opId,
                });
                if (out.ok) {
                  if (newVersion) delete selectedVersionByEp[e.id];
                  toast(newVersion ? (en0 ? 'Saved & rendered new version!' : 'Đã lưu & tạo version mới!') : (en0 ? 'Saved & re-rendered!' : 'Đã lưu & render lại video lồng tiếng!'));
                  await loadOverview();
                  renderEpisodes();
                } else {
                  toast(out.error || 'Lỗi lưu/render lại.', 'error');
                }
              } finally {
                stopPoll?.();
                task.done();
              }
            });

            const saveRenderBtn = document.createElement('button');
            saveRenderBtn.type = 'button';
            saveRenderBtn.className = 'btn btn-sm primary';
            saveRenderBtn.textContent = en0 ? '💾 Save & Overwrite (0 tokens)' : '💾 Lưu & Render đè (0 token)';
            saveRenderBtn.addEventListener('click', () => runDubFixRender(saveRenderBtn, { newVersion: false }));

            const closeBtn = document.createElement('button');
            closeBtn.type = 'button';
            closeBtn.className = 'btn btn-sm';
            closeBtn.textContent = en0 ? 'Close' : 'Đóng';
            closeBtn.addEventListener('click', () => { editorBox.hidden = true; });

            saveBar.append(saveRenderBtn);
            if (e.hasFinalMp4) {
              const saveNewBtn = document.createElement('button');
              saveNewBtn.type = 'button';
              saveNewBtn.className = 'btn btn-sm';
              saveNewBtn.textContent = en0 ? '➕ Save & Render New Version' : '➕ Lưu & Render bản mới';
              saveNewBtn.addEventListener('click', () => runDubFixRender(saveNewBtn, { newVersion: true }));
              saveBar.append(saveNewBtn);
            }
            saveBar.append(closeBtn);
            editorBox.append(saveBar);
            editorBox.hidden = false;
          }));

          fixBar.append(autoBtn, ...(e.hasFinalMp4 ? [autoNewBtn] : []), manualBtn);
          warnDet.append(fixBar, editorBox);
        }
        dubBanner.append(warnDet);
      }

      const editorWrap = document.createElement('div');
      editorWrap.className = 'dub-stage-editor';
      let isDubEditorOpen = openDubEditorId === e.id || (!e.hasFinalMp4 && openDubEditorId !== `__closed_${e.id}`);
      let dubMounted = false;
      const syncDubEditorUi = () => {
        editorWrap.hidden = !isDubEditorOpen;
        editDubBtn.textContent = isDubEditorOpen
          ? (en0 ? '▲ Hide Dub v3 Editor' : '▲ Thu gọn trình chỉnh sửa')
          : (en0 ? '✏️ Edit Dub & Subs v3' : '✏️ Chỉnh sửa Dịch & Phụ đề v3');
        if (isDubEditorOpen && !dubMounted) {
          dubMounted = true;
          mountDubPanel(
            editorWrap,
            { id: dubItemId, url: e.sourceUrl || '', title: e.title },
            {
              mode: 'manage',
              hideHeader: true,
              toast,
              getSelectedVersion: () => selectedVersionByEp[e.id] || e.latestVideoFile || null,
              onSwitchTab: (tabSel) => {
                const tabBtn = $(tabSel);
                if (tabBtn) selectTab(tabBtn);
              },
              onSaved: async () => {
                await loadOverview();
                renderEpisodes();
              },
              onRendered: async ({ newVersion } = {}) => {
                if (newVersion) delete selectedVersionByEp[e.id];
                await loadOverview();
                renderEpisodes();
              },
              onCreatedVersion: async (newDubId) => {
                await loadOverview();
                focusEpisode(newDubId, { openEditor: true });
              },
            },
          );
        }
      };

      editDubBtn.addEventListener('click', () => {
        isDubEditorOpen = !isDubEditorOpen;
        openDubEditorId = isDubEditorOpen ? e.id : `__closed_${e.id}`;
        syncDubEditorUi();
      });

      dubBanner.append(editorWrap);
      syncDubEditorUi();
    }
  }
  const isRecapEp = e.productionKind === 'movie_recap';
  const recapBanner = $('#ep-recap-banner');
  if (recapBanner) {
    recapBanner.hidden = !isRecapEp;
    recapBanner.replaceChildren();
    if (isRecapEp) {
      const en0 = isUiLangEn();
      const info = e.recapInfo || {};
      const recapItemId = info.itemId || e.id.replace(/^recap_/, '');

      const headRow = document.createElement('div');
      headRow.className = 'recap-stage-head';
      const titleBox = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = en0 ? '🍿 Movie Review & Recap Summary' : '🍿 Tóm tắt & Review Phim';
      const sub = document.createElement('p');
      sub.className = 'hint';
      sub.style.margin = '2px 0 0';
      const styleLbl = getRecapStyleLabel(info.style || 'review_critique', en0);
      const srcPlat = info.sourcePlatform ? `${info.sourcePlatform} · ` : '';
      const parentRecapNote = info.parentId ? ` · ↳ ${en0 ? 'From' : 'Tách từ'} ${info.parentId}` : '';
      sub.textContent = `${srcPlat}${styleLbl} · ${info.commentaryRatio ?? 65}% ${en0 ? 'commentary' : 'bình luận'} · ${info.aspect || '16:9'}${parentRecapNote}`;
      titleBox.append(strong, sub);

      const btnBar = document.createElement('div');
      btnBar.className = 'stage-head-actions';

      if (e.sourceUrl) {
        const srcA = document.createElement('a');
        srcA.className = 'btn btn-sm';
        srcA.href = e.sourceUrl;
        srcA.target = '_blank';
        srcA.rel = 'noopener noreferrer';
        srcA.textContent = en0 ? 'Source video ↗' : 'Video gốc ↗';
        btnBar.append(srcA);
      }

      const editRecapBtn = document.createElement('button');
      editRecapBtn.type = 'button';
      editRecapBtn.className = 'btn btn-sm primary';

      const freshRecapBtn = document.createElement('button');
      freshRecapBtn.type = 'button';
      freshRecapBtn.className = 'btn btn-sm';
      freshRecapBtn.textContent = en0 ? '🆕 New Version (Re-analyze v2)' : '🆕 Tạo bản mới (Phân tích lại)';
      freshRecapBtn.title = en0
        ? 'Creates a completely separate _v2 episode with fresh Demucs + Whisper turbo + Vision OCR + Digest; keeps this old episode 100% untouched.'
        : 'Tạo tập mới (_v2, _v3…) phân tích lại theo chuẩn v2 (Demucs + large-v3-turbo + OCR + Digest), giữ nguyên 100% bản cũ không ảnh hưởng.';
      freshRecapBtn.addEventListener('click', () => withButtonLoading(freshRecapBtn, en0 ? 'Creating…' : 'Đang tạo bản mới…', async () => {
        const opId = `recapnv_tab3_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const task = startGlobalTask({
          title: en0 ? `Creating fresh Recap v2 (${e.id})` : `Tạo bản mới & phân tích lại v2 (${e.id})`,
          detail: en0 ? 'Keeping old episode untouched · 0 tokens' : 'Giữ nguyên bản cũ · Demucs + Whisper turbo + OCR (0 token)',
          pct: 3,
        });
        let stopPoll = pollServerProgress(opId, (pr) => {
          task.update?.({ pct: pr.pct, detail: pr.message });
          if (pr.status !== 'running') { stopPoll?.(); stopPoll = null; }
        });
        try {
          const out = await post('/api/recap/new-version', {
            itemId: recapItemId,
            mode: 'fresh_extract',
            targetLang: e.language === 'en' ? 'en' : 'vi',
            opId,
          });
          if (!out.ok) {
            toast(out.error || 'Không tạo được bản mới.', 'error');
            return;
          }
          toast(
            en0
              ? `Created ${out.newRecapId} (v2 extracted · old ${e.id} kept intact)! Run Step 2 (AI Script) → Step 3 (Render) below.`
              : `Đã tạo tập mới ${out.newRecapId} (đã phân tích lại nguồn v2 · video cũ ${e.id} vẫn giữ nguyên)! Hãy bấm Bước 2 (AI Viết kịch bản) → Bước 3 (Render) ở trên.`,
          );
          await loadOverview();
          focusEpisode(out.newRecapId, { openEditor: true });
        } finally {
          stopPoll?.();
          task.done();
        }
      }));

      const runQuickRecapRender = (btnEl, { newVersion = false } = {}) => {
        const opId = `recap_tab3_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        withButtonLoading(btnEl, en0 ? 'Rendering…' : 'Đang render…', async () => {
          const task = startGlobalTask({
            title: newVersion
              ? (en0 ? `Rendering new Recap version (${e.id})` : `Render bản mới Review & Tóm tắt (${e.id})`)
              : (en0 ? `Rendering Movie Recap (${e.id})` : `Render Review & Tóm tắt (${e.id})`),
            detail: e.title,
            pct: 3,
          });
          let stopPoll = pollServerProgress(opId, (pr) => {
            task.update?.({ pct: pr.pct, detail: pr.message });
            if (pr.status !== 'running') { stopPoll?.(); stopPoll = null; }
          });
          try {
            const activeFile = selectedVersionByEp[e.id] || e.latestVideoFile || undefined;
            const out = await post('/api/recap/render', {
              itemId: recapItemId,
              opId,
              newVersion,
              ...(!newVersion && activeFile ? { outFile: activeFile } : {}),
            });
            if (!out.ok) {
              toast(out.error || 'Lỗi khởi chạy render recap.', 'error');
              return;
            }
            await new Promise((resolveDone, rejectDone) => {
              const iv = setInterval(async () => {
                const p = await fetch(`/api/progress?id=${encodeURIComponent(opId)}`).then((r) => r.json()).catch(() => null);
                const st = p?.progress?.status;
                if (st === 'done') { clearInterval(iv); resolveDone(st); }
                else if (st === 'error') { clearInterval(iv); rejectDone(new Error(p?.progress?.message || 'Render lỗi')); }
              }, 1200);
            });
            if (newVersion) delete selectedVersionByEp[e.id];
            toast(newVersion ? (en0 ? 'Rendered new Movie Recap version!' : 'Đã render bản mới video Review thành công!') : (en0 ? 'Re-rendered Movie Recap!' : 'Đã render lại video Review & Tóm tắt thành công!'));
            await loadOverview();
            renderEpisodes();
          } catch (err) {
            toast(err?.message || 'Lỗi render recap.', 'error');
          } finally {
            stopPoll?.();
            task.done();
          }
        });
      };

      const quickRenderBtn = document.createElement('button');
      quickRenderBtn.type = 'button';
      quickRenderBtn.className = 'btn btn-sm';
      quickRenderBtn.textContent = en0 ? '🎬 Re-render Video (0 tokens)' : '🎬 Render đè Video (0 token)';
      quickRenderBtn.hidden = !(e.shots > 0);
      quickRenderBtn.addEventListener('click', () => runQuickRecapRender(quickRenderBtn, { newVersion: false }));

      btnBar.append(editRecapBtn, freshRecapBtn, quickRenderBtn);
      const recapParentBtn = makeParentJumpBtn(info.parentId, en0);
      if (recapParentBtn) btnBar.append(recapParentBtn);
      makeChildJumpBtns(e.id, en0).forEach((b) => btnBar.append(b));
      if (e.hasFinalMp4 && e.shots > 0) {
        const quickNewBtn = document.createElement('button');
        quickNewBtn.type = 'button';
        quickNewBtn.className = 'btn btn-sm';
        quickNewBtn.textContent = en0 ? '➕ Render New Version' : '➕ Render bản mới';
        quickNewBtn.addEventListener('click', () => runQuickRecapRender(quickNewBtn, { newVersion: true }));
        btnBar.append(quickNewBtn);
      }
      headRow.append(titleBox, btnBar);

      const pillsRow = document.createElement('div');
      pillsRow.className = 'recap-stats-bar';
      const addPill = (txt, extraClass = '') => {
        if (!txt) return;
        const sp = document.createElement('span');
        sp.className = `recap-pill${extraClass ? ` ${extraClass}` : ''}`;
        sp.textContent = txt;
        pillsRow.append(sp);
      };
      addPill(`🎬 ${e.shots || 0} ${en0 ? 'beats' : 'đoạn'}`);
      if (info.isLegacyExtract) {
        addPill(en0 ? '⚠️ Legacy v1 Extract' : '⚠️ Phân tích v1 cũ', 'pill-warn');
      } else if (info.asrModel) {
        addPill(`✓ v2 (${info.asrModel}${info.ocrUsed ? ' + OCR' : ''})`);
      }
      if (info.sourceDurationSec) addPill(`⏱ ${en0 ? 'Source' : 'Phim gốc'}: ${Math.round(info.sourceDurationSec)}s`);
      addPill(`🎙 ${info.voiceEngine || 'vieneu'} · ${info.voiceId || 'Minh Đức'}`);
      addPill(`🎵 ${info.bgmTrack || (en0 ? 'Auto CC0' : 'Tự chọn CC0')}`);
      addPill(`💬 ${info.subMode || 'clean_pill'}${info.subFont ? ` · ${info.subFont}` : ''}`);
      if (info.enableSfx !== false) addPill('🔊 SFX');
      addPill(info.generationMode === 'fast' ? '⚡ Fast' : '✨ Pro 2-Call');
      if (info.hasStoryBible) addPill('📖 Story Bible');
      if (info.hasMultiClips) addPill('🎞️ Multi-Clip');
      if (info.aliasCount > 0) addPill(`🎭 ${info.aliasCount} ${en0 ? 'aliases' : 'nhân vật đổi tên'}`);
      if (info.ratingScore) addPill(`⭐ ${info.ratingScore}`);
      if (info.hookTitle) addPill(`🪝 ${info.hookTitle}`);

      const editorWrap = document.createElement('div');
      editorWrap.className = 'recap-stage-editor';
      let isEditorOpen = openRecapEditorId === e.id || (!e.hasFinalMp4 && openRecapEditorId !== `__closed_${e.id}`);
      let mounted = false;
      const syncEditorUi = () => {
        editorWrap.hidden = !isEditorOpen;
        editRecapBtn.textContent = isEditorOpen
          ? (en0 ? '▲ Hide Recap Editor' : '▲ Thu gọn trình chỉnh sửa')
          : (en0 ? '✏️ Edit Recap & Storyboard' : '✏️ Chỉnh sửa Review & Storyboard');
        if (isEditorOpen && !mounted) {
          mounted = true;
          mountRecapPanel(
            editorWrap,
            { id: recapItemId, url: e.sourceUrl || '', title: e.title },
            {
              mode: 'manage',
              hideHeader: true,
              toast,
              bgmCatalog: state.overview?.bgmCatalog,
              getSelectedVersion: () => selectedVersionByEp[e.id] || e.latestVideoFile || null,
              onSaved: async () => {
                await loadOverview();
                renderEpisodes();
              },
              onRendered: async ({ newVersion } = {}) => {
                if (newVersion) delete selectedVersionByEp[e.id];
                await loadOverview();
                renderEpisodes();
              },
              onCreatedVersion: async (newRecapId) => {
                await loadOverview();
                focusEpisode(newRecapId, { openEditor: true });
              },
            },
          );
        }
      };

      editRecapBtn.addEventListener('click', () => {
        isEditorOpen = !isEditorOpen;
        openRecapEditorId = isEditorOpen ? e.id : `__closed_${e.id}`;
        syncEditorUi();
      });

      recapBanner.append(headRow, pillsRow, editorWrap);
      syncEditorUi();
    }
  }

  const isScriptEp = !isDubEp && !isRecapEp;
  const scriptBanner = $('#ep-script-banner');
  let openUniversalEditor = null;
  if (scriptBanner) {
    scriptBanner.hidden = !isScriptEp;
    scriptBanner.replaceChildren();
    if (isScriptEp) {
      const en0 = isUiLangEn();
      const contract = getEngineContractClient(e.engine);
      const engIcon = contract?.icon || '🎞';
      const engName = contract
        ? (en0 ? (contract.displayNameEn || contract.displayName) : contract.displayName)
        : getEngineLabel(e.engine);
      const engVer = contract?.version ? ` v${contract.version}` : '';

      const headRow = document.createElement('div');
      headRow.className = 'recap-stage-head';
      const titleBox = document.createElement('div');
      const strong = document.createElement('strong');
      strong.textContent = `${engIcon} ${engName}${engVer}`;
      const subP = document.createElement('p');
      subP.className = 'hint';
      subP.style.margin = '2px 0 0';
      const parentNote = e.parentId ? `↳ ${en0 ? 'Cloned from' : 'Nhân bản từ'} ${e.parentId} · ` : '';
      subP.textContent = en0
        ? `${parentNote}Full Create-to-Edit parity: edit format config, scenes, cast/anchors, AI upgrade, or clone to _v2 without touching this version.`
        : `${parentNote}Đầy đủ tùy chỉnh như lúc tạo (cấu hình định dạng, từng cảnh, nhân vật/ảnh neo, nâng cấp AI) hoặc nhân bản sang tập _v2 giữ nguyên bản cũ.`;
      titleBox.append(strong, subP);

      const btnBar = document.createElement('div');
      btnBar.className = 'stage-head-actions';

      const editScriptBtn = document.createElement('button');
      editScriptBtn.type = 'button';
      editScriptBtn.className = 'btn btn-sm primary';

      const cloneEpBtn = document.createElement('button');
      cloneEpBtn.type = 'button';
      cloneEpBtn.className = 'btn btn-sm';
      cloneEpBtn.textContent = en0 ? '🆕 Clone New Version (_v2)' : '🆕 Nhân bản tập mới (_v2)';
      cloneEpBtn.title = en0
        ? 'Create an independent _v2 episode so this original episode stays 100% untouched.'
        : 'Tạo tập độc lập _v2 (giữ nguyên 100% tập cũ để thử tối ưu mới không ảnh hưởng bản đã xuất).';
      cloneEpBtn.addEventListener('click', () => withButtonLoading(cloneEpBtn, en0 ? 'Cloning…' : 'Đang nhân bản…', async () => {
        const out = await post(`/api/episodes/${encodeURIComponent(e.id)}/clone`, { copyAnchors: true });
        if (!out.ok || !out.newId) {
          toast(out.error || 'Nhân bản thất bại', 'error');
          return;
        }
        toast(
          en0 ? `Created independent episode "${out.newId}"!` : `Đã tạo tập mới "${out.newId}" (bản gốc giữ nguyên)!`,
          'ok',
        );
        await loadOverview();
        focusEpisode(out.newId, { openEditor: true });
      }));

      btnBar.append(editScriptBtn, cloneEpBtn);
      const scriptParentBtn = makeParentJumpBtn(e.parentId, en0);
      if (scriptParentBtn) btnBar.append(scriptParentBtn);
      makeChildJumpBtns(e.id, en0).forEach((b) => btnBar.append(b));
      headRow.append(titleBox, btnBar);

      const pillsRow = document.createElement('div');
      pillsRow.className = 'recap-stage-pills';
      const pillItems = [
        `🌐 ${String(e.language || 'vi').toUpperCase()}`,
        `🎬 ${e.shots || 0} ${en0 ? 'scenes' : 'cảnh'}`,
        e.targetDurationSec ? `⏱ ${e.targetDurationSec}s` : null,
        e.world ? `🗺 World: ${e.world}` : null,
        e.theme ? `🎨 Theme: ${e.theme}` : null,
        e.aiProvider ? `🤖 AI: ${e.aiProvider}` : null,
        e.parentId ? `🧬 ${en0 ? 'From' : 'Từ'} ${e.parentId}` : null,
      ].filter(Boolean);
      pillItems.forEach((txt) => {
        const span = document.createElement('span');
        span.className = 'recap-pill';
        span.textContent = txt;
        pillsRow.append(span);
      });

      const editorWrap = document.createElement('div');
      editorWrap.className = 'script-stage-editor';
      let isEditorOpen = openScriptEditorId === e.id || (!e.hasFinalMp4 && e.hasScript && openScriptEditorId !== `__closed_${e.id}`);
      let mounted = false;

      const syncEditorUi = () => {
        editorWrap.hidden = !isEditorOpen;
        editScriptBtn.textContent = isEditorOpen
          ? (en0 ? '▲ Collapse Editor' : '▲ Thu gọn Trình chỉnh sửa')
          : (en0 ? '✏️ Edit Episode & Script' : '✏️ Chỉnh sửa Tập & Kịch bản');
        if (isEditorOpen && !mounted) {
          mounted = true;
          mountEpisodeEditor(editorWrap, e, {
            overview: state.overview,
            isEn: en0,
            post,
            toast,
            withButtonLoading,
            onSaved: async () => {
              await loadOverview();
              renderEpisodes();
            },
            onSaveAndValidate: async () => {
              await loadOverview();
              renderEpisodes();
              triggerEpisodeAction(e, 'validate', en0 ? 'Validate' : 'Kiểm tra kịch bản');
            },
            onCloned: async (newId) => {
              await loadOverview();
              focusEpisode(newId, { openEditor: true });
            },
            onClose: () => {
              isEditorOpen = false;
              openScriptEditorId = `__closed_${e.id}`;
              syncEditorUi();
            },
          });
        }
      };

      openUniversalEditor = () => {
        isEditorOpen = true;
        openScriptEditorId = e.id;
        syncEditorUi();
        scriptBanner.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };

      editScriptBtn.addEventListener('click', () => {
        isEditorOpen = !isEditorOpen;
        openScriptEditorId = isEditorOpen ? e.id : `__closed_${e.id}`;
        syncEditorUi();
      });

      scriptBanner.append(headRow, pillsRow, editorWrap);
      syncEditorUi();
    }
  }

  $('#stepper-panel').hidden = isDubEp || isRecapEp;
  if (isDubEp || isRecapEp) $('#ai-workbench').hidden = true;
  renderComplianceBanner($('#ep-compliance-banner'), e.compliance, isUiLangEn());
  revealBtn.hidden = false;
  revealBtn.onclick = () => withButtonLoading(revealBtn, 'Đang mở…', () => post(`/api/episodes/${encodeURIComponent(e.id)}/reveal`, {}));
  if (deleteBtn) {
    deleteBtn.hidden = false;
    deleteBtn.onclick = () => {
      pendingDeleteEp = e;
      const bodyEl = $('#delete-ep-body');
      if (bodyEl) {
        bodyEl.textContent = isUiLangEn()
          ? `Permanently delete "${e.id} · ${e.title}" and all rendered files in workspace/output/${e.id}? This action cannot be undone.`
          : `Xóa vĩnh viễn tập "${e.id} · ${e.title}" cùng toàn bộ file trong workspace/output/${e.id}? Hành động này không thể hoàn tác.`;
      }
      if (deleteEpDialog) {
        deleteEpDialog.showModal();
      } else if (window.confirm(`Xóa vĩnh viễn tập ${e.id}?`)) {
        deleteEpDialog?.dispatchEvent(new Event('close'));
      }
    };
  }
  $('#h-stage').textContent = `${e.id} · ${e.title}`;

  const isLandscape = isRecapEp && e.recapInfo?.aspect === '16:9';
  video.width = isLandscape ? 480 : 270;
  video.height = isLandscape ? 270 : 480;
  video.style.aspectRatio = isLandscape ? '16 / 9' : '9 / 16';
  video.style.maxWidth = '100%';
  video.style.height = 'auto';

  const bust = `?t=${e.mtimeMs}`;
  const base = `/media/output/${e.id}`;
  const versions = Array.isArray(e.versions) ? e.versions : [];
  if (!selectedVersionByEp[e.id] || !versions.some((v) => v.filename === selectedVersionByEp[e.id])) {
    selectedVersionByEp[e.id] = e.latestVideoFile || versions[0]?.filename || null;
  }
  const activeVideoFile = selectedVersionByEp[e.id];
  const vSrc = activeVideoFile
    ? `${base}/${encodeURIComponent(activeVideoFile)}${bust}`
    : e.hasVideoRaw
      ? `${base}/video_raw.mp4${bust}`
      : '';
  if (vSrc) {
    if (!video.src.endsWith(vSrc)) video.src = vSrc;
    video.hidden = false;
  } else {
    video.removeAttribute('src');
    video.hidden = true;
    if (mediaEmpty) {
      const enEmpty = isUiLangEn();
      mediaEmpty.hidden = false;
      const ttl = document.createElement('strong');
      const desc = document.createElement('p');
      if (isRecapEp) {
        if ((e.shots || 0) === 0) {
          ttl.textContent = enEmpty
            ? `🆕 "${e.id}" finished Step 1 (Source Extract) — 0 script beats & no video rendered yet`
            : `🆕 Tập "${e.id}" mới phân tích xong Bước 1 (0 đoạn kịch bản · chưa render video)`;
          desc.textContent = enEmpty
            ? 'Next: Open the Recap Editor above → click "✨ 2. Generate Review Script & Storyboard" → click "🎬 3. Render Video".'
            : 'Bước tiếp theo: mở trình chỉnh sửa phía trên → bấm "✨ 2. AI Viết kịch bản Review & Bảng Storyboard" → sau đó bấm "🎬 3. Render Video".';
        } else {
          ttl.textContent = enEmpty
            ? `📝 Script ready (${e.shots} beats) — not rendered to MP4 yet`
            : `📝 Đã có kịch bản (${e.shots} đoạn) — chưa render ra file video MP4`;
          desc.textContent = enEmpty
            ? 'Click "🎬 Re-render Video (0 tokens)" above or open the Recap Editor to export MP4.'
            : 'Bấm "🎬 Render đè Video (0 token)" ở thanh công cụ phía trên hoặc mở trình chỉnh sửa để xuất MP4.';
        }
      } else if (isDubEp) {
        ttl.textContent = enEmpty
          ? `🌐 Dub project "${e.id}" has no rendered MP4 yet`
          : `🌐 Tập lồng tiếng "${e.id}" chưa render ra file video MP4`;
        desc.textContent = enEmpty
          ? 'Open the Dub v3 Editor above to verify translations and click Render.'
          : 'Mở trình chỉnh sửa Dịch & Phụ đề v3 phía trên để kiểm tra bản dịch và bấm Render.';
      } else {
        ttl.textContent = enEmpty
          ? `🎞 Episode "${e.id}" has no rendered video yet`
          : `🎞 Tập "${e.id}" chưa render file video MP4`;
        desc.textContent = enEmpty
          ? 'Run the production steps in the Stepper below to generate audio, visuals, and final.mp4.'
          : 'Hãy chạy lần lượt các bước trong Quy trình thực hiện bên dưới để tạo audio, hình ảnh và xuất final.mp4.';
      }
      mediaEmpty.append(ttl, desc);

      const parentId = e.parentId || e.recapInfo?.parentId || e.dubInfo?.parentId;
      const parentEp = parentId ? state.overview?.episodes?.find((x) => x.id === parentId) : null;
      if (parentEp) {
        const parentNote = document.createElement('p');
        parentNote.className = 'ep-parent-ok';
        parentNote.textContent = enEmpty
          ? `✅ Original episode "${parentEp.id}" is still 100% untouched${parentEp.hasFinalMp4 ? ' (rendered video intact)' : ''}.`
          : `✅ Video bản cũ "${parentEp.id}" vẫn còn nguyên vẹn 100%${parentEp.hasFinalMp4 ? ' (đã có file video hoàn chỉnh)' : ''}.`;
        mediaEmpty.append(parentNote);
      }

      const actRow = document.createElement('div');
      actRow.className = 'ep-media-empty-actions';
      if (isRecapEp || isDubEp || e.hasScript) {
        const openEdBtn = document.createElement('button');
        openEdBtn.type = 'button';
        openEdBtn.className = 'btn btn-sm primary';
        openEdBtn.textContent = isRecapEp
          ? (enEmpty ? '✏️ Open Recap Editor (Steps 2 & 3)' : '✏️ Mở trình chỉnh sửa (Bước 2 & 3)')
          : isDubEp
            ? (enEmpty ? '✏️ Open Dub v3 Editor' : '✏️ Mở trình chỉnh sửa Dịch & Lồng tiếng')
            : (enEmpty ? '✏️ Open Script Editor' : '✏️ Mở trình chỉnh sửa Kịch bản');
        openEdBtn.addEventListener('click', () => {
          if (isRecapEp) {
            openRecapEditorId = e.id;
            renderStage();
            $('#ep-recap-banner')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } else if (isDubEp) {
            openDubEditorId = e.id;
            renderStage();
            $('#ep-dub-banner')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          } else {
            openUniversalEditor?.();
          }
        });
        actRow.append(openEdBtn);
      }
      if (parentEp) {
        const backBtn = makeParentJumpBtn(parentEp.id, enEmpty);
        if (backBtn) actRow.append(backBtn);
      }
      if (actRow.childElementCount > 0) mediaEmpty.append(actRow);
    }
  }
  if (e.hasAudioPreview) { audio.src = `${base}/audio_mastered.mp3${bust}`; audio.hidden = false; } else { audio.removeAttribute('src'); audio.hidden = true; }

  const isUiEn = isUiLangEn();
  const verBar = $('#ep-version-bar');
  if (verBar) {
    verBar.replaceChildren();
    if (versions.length > 0) {
      verBar.hidden = false;
      const lbl = document.createElement('strong');
      lbl.className = 'ver-bar-label';
      lbl.textContent = isUiEn
        ? `🎞 Video (${versions.length > 1 ? `${versions.length} versions` : activeVideoFile})`
        : `🎞 Phiên bản (${versions.length > 1 ? `${versions.length} bản` : activeVideoFile})`;
      const pillsWrap = document.createElement('div');
      pillsWrap.className = 'video-ver-pills';
      versions.forEach((v) => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `ver-pill${v.filename === activeVideoFile ? ' is-active' : ''}`;
        pill.textContent = v.filename;
        pill.title = `${v.filename} · ${(v.sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
        pill.addEventListener('click', () => {
          selectedVersionByEp[e.id] = v.filename;
          renderStage();
        });
        pillsWrap.append(pill);
      });
      const renameBtn = document.createElement('button');
      renameBtn.type = 'button';
      renameBtn.className = 'btn btn-sm ver-rename-btn';
      renameBtn.textContent = isUiEn ? '✏️ Rename' : '✏️ Đổi tên';
      renameBtn.addEventListener('click', async () => {
        if (!activeVideoFile) return;
        const curStem = activeVideoFile.replace(/\.mp4$/i, '');
        const nextName = window.prompt(
          isUiEn ? `Rename "${activeVideoFile}" (without .mp4):` : `Đổi tên bản "${activeVideoFile}" (không cần gõ .mp4):`,
          curStem,
        );
        if (!nextName || nextName.trim() === curStem) return;
        const out = await post(`/api/episodes/${encodeURIComponent(e.id)}/versions/rename`, {
          from: activeVideoFile,
          to: nextName.trim(),
        });
        if (!out.ok) {
          toast(out.error || 'Đổi tên thất bại', 'error');
          return;
        }
        selectedVersionByEp[e.id] = out.filename;
        toast(isUiEn ? `Renamed to ${out.filename}` : `Đã đổi tên thành ${out.filename}`);
        await loadOverview();
        renderEpisodes();
      });
      const openThumbModal = () => {
        openThumbnailStudio({
          episodeId: e.id,
          videoFile: activeVideoFile || 'final.mp4',
          currentTimeSec: Number.isFinite(video?.currentTime) ? video.currentTime : 0,
          toast,
          onSaved: async (savedList) => {
            e.thumbnails = savedList;
            await loadOverview();
            renderStage();
          },
        });
      };
      const thumbVerBtn = document.createElement('button');
      thumbVerBtn.type = 'button';
      thumbVerBtn.className = 'btn btn-sm primary';
      thumbVerBtn.textContent = isUiEn ? '🎨 Create Thumbnail' : '🎨 Tạo Thumbnail';
      thumbVerBtn.title = isUiEn
        ? 'Open Viral Thumbnail Studio (multi-platform presets, AI hooks, cutout, Safe Zone)'
        : 'Mở Viral Thumbnail Studio (chuẩn đa nền tảng, caption kích thích click, tách nền & Safe Zone)';
      thumbVerBtn.addEventListener('click', openThumbModal);
      verBar.append(lbl, pillsWrap, thumbVerBtn, renameBtn);
    } else {
      verBar.hidden = true;
    }
  }
  if (versions.length > 0) {
    const thumbBtn = document.createElement('button');
    thumbBtn.type = 'button';
    thumbBtn.className = 'btn primary';
    thumbBtn.textContent = isUiEn ? '🎨 Create Viral Thumbnail' : '🎨 Tạo Thumbnail Viral';
    thumbBtn.addEventListener('click', () => {
      openThumbnailStudio({
        episodeId: e.id,
        videoFile: activeVideoFile || 'final.mp4',
        currentTimeSec: Number.isFinite(video?.currentTime) ? video.currentTime : 0,
        toast,
        onSaved: async (savedList) => {
          e.thumbnails = savedList;
          await loadOverview();
          renderStage();
        },
      });
    });
    thumbs.append(thumbBtn);
  }
  [['hasStillsQa', 'stills_qa.jpg', isUiEn ? 'Stills QA' : 'Ảnh QA'], ['hasQaGrid', 'qa_grid.jpg', isUiEn ? 'QA Grid' : 'Lưới khung hình'], ['hasCharSheet', 'bang_nhan_vat.png', isUiEn ? 'Character Sheet' : 'Bảng nhân vật']].forEach(([flag, file, label]) => {
    if (!e[flag]) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.textContent = label;
    b.addEventListener('click', () => openImage(`${base}/${file}${bust}`, `${e.id}: ${label}`));
    thumbs.append(b);
  });
  if (Array.isArray(e.thumbnails) && e.thumbnails.length > 0) {
    const tStrip = document.createElement('div');
    tStrip.className = 'ep-saved-thumbs';
    e.thumbnails.slice(0, 6).forEach((tItem) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'ep-thumb-chip';
      card.title = `${tItem.filename} (${tItem.width}×${tItem.height}) — bấm xem lớn`;
      card.innerHTML = `<img src="${tItem.url}" alt="${tItem.filename}"><span>${tItem.platformId}</span>`;
      card.addEventListener('click', () => openImage(tItem.url, `${e.id} · ${tItem.filename} (${tItem.width}×${tItem.height})`));
      tStrip.append(card);
    });
    thumbs.append(tStrip);
  }

  // Render 5-Step Guided Stepper
  const steps = buildStepperSteps(e);
  const doneCount = steps.filter((s) => s.done).length;
  $('#stepper-summary').textContent = isUiEn
    ? `${doneCount}/5 steps completed · Format: ${getEngineLabel(e.engine)}`
    : `Hoàn tất ${doneCount}/5 bước · Dạng: ${getEngineLabel(e.engine)}`;

  const qBar = $('#stepper-queue-bar');
  const enqBtn = $('#btn-enqueue-pipeline');
  const pauseChk = $('#chk-pipeline-pause-stills');
  const openQBtn = $('#btn-open-queue-from-stepper');
  if (qBar && enqBtn) {
    const isScriptEp = e.productionKind !== 'localized_dub' && e.productionKind !== 'movie_recap' && e.hasScript;
    qBar.hidden = !isScriptEp;
    if (isScriptEp) {
      const activeQ = getEpisodeQueueJob(e.id);
      if (openQBtn) {
        openQBtn.hidden = !activeQ;
        openQBtn.textContent = activeQ
          ? `⚡ Đang ở hàng đợi (${activeQ.overallPct}%) — Xem tiến trình →`
          : '⚡ Xem tiến trình →';
        openQBtn.onclick = () => openQueueSubtab(activeQ?.id || null);
      }
      enqBtn.disabled = Boolean(activeQ && (activeQ.status === 'running' || activeQ.status === 'queued'));
      enqBtn.onclick = async () => {
        await enqueueQueueJob({
          episodeId: e.id,
          title: e.title || e.id,
          engine: e.engine,
          kind: 'episode_pipeline',
          pauseAtStillsQa: Boolean(pauseChk?.checked),
          payload: {
            skipAudio: Boolean(e.hasAudioPreview && e.hasTimeline),
            skipStills: Boolean(e.hasStillsQa),
          },
        });
      };
    }
  }

  steps.forEach((step) => {
    const li = document.createElement('li');
    li.className = `step-item${step.done ? ' is-done' : step.isNext ? ' is-next' : ' is-pending'}`;

    const info = document.createElement('div');
    info.className = 'step-info';
    const titleRow = document.createElement('div');
    titleRow.className = 'step-title-row';
    const strong = document.createElement('strong');
    strong.textContent = step.title;
    const statusBadge = document.createElement('span');
    statusBadge.className = `badge${step.done ? ' ok' : ''}`;
    statusBadge.textContent = step.done
      ? (isUiEn ? '✅ Done' : '✅ Đã xong')
      : step.isNext
        ? (isUiEn ? '🔵 Next Step' : '🔵 Bước tiếp theo')
        : (isUiEn ? '⚪ Pending' : '⚪ Chưa tới');
    const costBadge = document.createElement('span');
    costBadge.className = 'badge';
    costBadge.textContent = step.cost;
    titleRow.append(strong, statusBadge, costBadge);

    const desc = document.createElement('p');
    desc.className = 'hint';
    desc.style.margin = '2px 0 0';
    desc.textContent = step.desc;
    info.append(titleRow, desc);

    const actions = document.createElement('div');
    actions.className = 'step-actions';

    if (step.extraAction) {
      const eb = document.createElement('button');
      eb.type = 'button';
      eb.className = 'btn btn-sm';
      eb.textContent = step.extraAction.label;
      eb.dataset.action = step.extraAction.action;
      eb.addEventListener('click', () => triggerEpisodeAction(e, step.extraAction.action, step.extraAction.label));
      actions.append(eb);
    }

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn btn-sm${step.isNext ? ' primary' : ''}`;
    btn.textContent = step.action === 'master' && e.hasFinalMp4 && activeVideoFile
      ? (isUiEn ? `Overwrite (${activeVideoFile})` : `Xuất bản đè (${activeVideoFile})`)
      : step.btnLabel;
    btn.dataset.action = step.action;
    btn.addEventListener('click', () => {
      if (step.action === 'master' && e.hasFinalMp4 && activeVideoFile) {
        runAction(e.id, 'master', btn.textContent, { outFile: activeVideoFile });
      } else {
        triggerEpisodeAction(e, step.action, step.btnLabel);
      }
    });

    let inlineEdBox = null;
    if (!isDubEp && !isRecapEp && step.action === 'validate' && typeof openUniversalEditor === 'function') {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-sm';
      editBtn.textContent = isUiEn ? '✏️ Open Full Editor' : '✏️ Mở Trình chỉnh sửa đầy đủ';
      editBtn.addEventListener('click', () => openUniversalEditor());
      actions.append(editBtn);
    } else if (!isDubEp && step.action === 'audio:preview') {
      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-sm';
      editBtn.textContent = isUiEn ? '✏️ Voice / BGM' : '✏️ Đổi giọng / BGM';
      inlineEdBox = document.createElement('div');
      inlineEdBox.className = 'step-inline-editor';
      inlineEdBox.hidden = true;

      editBtn.addEventListener('click', () => withButtonLoading(editBtn, '…', async () => {
        if (!inlineEdBox.hidden && inlineEdBox.childElementCount > 0) {
          inlineEdBox.hidden = true;
          return;
        }
        const res = await fetch(`/api/episodes/${encodeURIComponent(e.id)}/script`).then((r) => r.json());
        const sc = res?.script || (Array.isArray(res?.scenes) ? res : null);
        if (!sc) {
          toast(res?.error || 'Không đọc được script.json', 'error');
          return;
        }
        const rec = res?.recommendedVoice || null;
        inlineEdBox.replaceChildren();

        {
          // Step 2: Multi-Genre Voice (VieNeu / Gemini 3.8 TTS + Quota + Formant/Voice FX) & BGM Manager (Filter + Preview + CC0 Finder + Upload) + Compliance Audit
          const epLang = String(sc.language || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
          const getLocalVoices = () => state.overview?.voiceCatalog?.[epLang] ?? [];
          const geminiVoices = state.overview?.geminiVoices ?? [];
          const voiceStyles = state.overview?.voiceStyles ?? [];
          const voiceFxPresets = state.overview?.voiceFxPresets ?? [];
          const bgmCats = state.overview?.bgmCategories ?? [];
          const licTypes = state.overview?.bgmLicenseTypes ?? [];
          const recStyle = res?.recommendedStyle || null;
          const tlMeta = res?.timelineMeta || null;
          const quota = res?.geminiTtsQuota || state.overview?.geminiTtsQuota || null;
          let latestPreviewFile = null;

          // 0. Live Episode Compliance Audit inside Step 2 Edit so user sees violations before saving
          const stepCompBox = document.createElement('div');
          renderComplianceBanner(stepCompBox, res?.compliance || e.compliance, isUiEn);
          inlineEdBox.append(stepCompBox);

          // 1. Quota + Active Model Status Bar
          const quotaBar = document.createElement('div');
          quotaBar.className = 'step-ed-quota';
          const modelUsedTxt = tlMeta?.ttsModelUsed
            ? `🎙 ${isUiEn ? 'Active model' : 'Model đã dùng'}: ${tlMeta.ttsModelUsed}${tlMeta.ttsFallbackNote ? ` (${tlMeta.ttsFallbackNote})` : ''}`
            : `🎙 ${isUiEn ? 'Current engine' : 'Engine hiện tại'}: ${sc.ttsEngine || (epLang === 'en' ? 'edge' : 'vieneu')}`;
          const qModelsTxt = quota?.models?.length
            ? quota.models.map((m) => `${m.id.replace('gemini-', '')}: ${m.used}/${m.limit}${m.exhausted ? ' (hết)' : ''}`).join(' · ')
            : '';
          const qSpanL = document.createElement('strong');
          qSpanL.textContent = modelUsedTxt;
          const qSpanR = document.createElement('span');
          qSpanR.className = 'hint';
          qSpanR.textContent = quota
            ? `${quota.hasApiKey ? '🟢' : '⚪'} Quota Gemini TTS (${quota.date}): ${qModelsTxt} · Cache hit: ${quota.cacheHits}`
            : '';
          quotaBar.append(qSpanL, qSpanR);
          inlineEdBox.append(quotaBar);

          // 2. Smart Topic Recommendation Banner
          if (rec || recStyle) {
            const recBar = document.createElement('div');
            recBar.className = 'step-ed-rec';
            const recTxt = document.createElement('span');
            recTxt.textContent = isUiEn
              ? `💡 Suggested for this content: ${rec?.categoryIcon ?? ''} ${rec?.id ?? ''} + Style "${recStyle?.labelEn ?? ''}"`
              : `💡 Gợi ý hợp nội dung tập này: ${rec?.categoryIcon ?? ''} ${rec?.id ?? ''} · Phong cách "${recStyle?.labelVi ?? ''}" (hoặc Gemini 3.8 TTS diễn xuất)`;
            const applyBtn = document.createElement('button');
            applyBtn.type = 'button';
            applyBtn.className = 'btn btn-sm primary';
            applyBtn.textContent = isUiEn ? 'Apply Suggestion' : 'Áp dụng gợi ý';
            recBar.append(recTxt, applyBtn);
            inlineEdBox.append(recBar);
            applyBtn.addEventListener('click', () => {
              if (recStyle) styleSel.value = recStyle.id;
              const fxByCat = {
                horror: 'horror_dark',
                cinematic: 'cinematic_deep',
                corporate: 'news_crisp',
                lofi: 'podcast_warm',
                upbeat: 'news_crisp',
                emotional: 'podcast_warm',
              };
              if (recStyle?.category && fxByCat[recStyle.category]) {
                fxSel.value = fxByCat[recStyle.category];
              }
              stepVoiceCat = 'all';
              vSearchInp.value = '';
              if (engSel.value === 'gemini-tts') {
                const gMatch = geminiVoices.find((gv) => gv.category === recStyle?.category) || geminiVoices[0];
                if (gMatch) syncVoiceOptions(gMatch.id);
              } else if (rec) {
                syncVoiceOptions(rec.id);
                rSel.value = rec.recommendedRate || '+0%';
              }
              // Auto-match a BGM track from the same detected genre if available
              const catList = state.overview?.bgmCatalog ?? [];
              const matchingBgm = recStyle?.category ? catList.find((t) => t.category === recStyle.category) : null;
              if (matchingBgm) {
                stepBgmCat = recStyle.category;
                renderStepBgmList(matchingBgm.filename);
              }
              syncStyleCustomVis();
              updateStepVoiceHint();
              updateFxHint();
              voiceDet.open = true;
              toast(
                `✅ Đã áp dụng gợi ý: Giọng "${vSel.value}" · FX "${fxSel.value}"${matchingBgm ? ` · BGM "${matchingBgm.title}"` : ''}. Bấm "🔊 Nghe thử" hoặc "Lưu"!`,
                'ok',
              );
            });
          }

          // 3. Voice Section (Collapsible Card: Engine + Voice Filter/Search + Style + Voice FX + Morph)
          const voiceDet = document.createElement('details');
          voiceDet.className = 'step-ed-collapse';
          const voiceSum = document.createElement('summary');
          const voiceSumTitle = document.createElement('span');
          voiceSumTitle.textContent = isUiEn ? '🎙 Voice, Acting Style & Audio FX' : '🎙 Giọng đọc, Phong cách diễn xuất & Voice FX';
          const voiceSumBadge = document.createElement('span');
          voiceSumBadge.className = 'step-ed-sum-badge';
          voiceSum.append(voiceSumTitle, voiceSumBadge);
          voiceDet.append(voiceSum);

          const voiceSection = document.createElement('div');
          voiceSection.className = 'step-ed-section';
          voiceSection.style.border = 'none';
          voiceSection.style.padding = '0';
          voiceSection.style.background = 'transparent';
          voiceDet.append(voiceSection);

          let stepVoiceCat = 'all';
          const vCatRow = document.createElement('div');
          vCatRow.className = 'bgm-cat-row';
          const vSearchInp = document.createElement('input');
          vSearchInp.type = 'search';
          vSearchInp.placeholder = isUiEn ? 'Search voice by name, tone, region…' : 'Tìm nhanh giọng đọc theo tên, chất giọng, vùng miền…';
          voiceSection.append(vCatRow, vSearchInp);

          const vGrid = document.createElement('div');
          vGrid.className = 'step-ed-grid';

          const engLbl = document.createElement('label');
          engLbl.innerHTML = `<span>${isUiEn ? 'TTS Engine' : 'Nguồn giọng (TTS Engine)'}</span>`;
          const engSel = document.createElement('select');
          [
            ['vieneu', isUiEn ? 'VieNeu-TTS (Local · Free 0 USD · VI)' : 'VieNeu-TTS (Local Apple Silicon · 0đ · Không giới hạn)'],
            ['gemini-tts', isUiEn ? 'Gemini 3.8 TTS (AI Acting · Free Tier 10/day)' : 'Gemini 3.8 Flash TTS (Diễn xuất AI · Free Tier ~10/ngày · Auto-fallback)'],
            ['edge', isUiEn ? 'Edge Neural TTS (Free 0 USD)' : 'Edge Neural TTS (Nhanh · 0đ)'],
          ].forEach(([val, txt]) => {
            const o = document.createElement('option');
            o.value = val;
            o.textContent = txt;
            engSel.append(o);
          });
          engSel.value = sc.ttsEngine || (epLang === 'en' ? 'edge' : 'vieneu');
          engLbl.append(engSel);

          const vLbl = document.createElement('label');
          vLbl.innerHTML = `<span>${isUiEn ? 'Main Voice' : 'Giọng đọc chính'}</span>`;
          const vSel = document.createElement('select');
          vLbl.append(
            wrapVoiceSelectWithPlay(
              vSel,
              () => ({
                language: epLang,
                ttsEngine: engSel.value,
                voice: vSel.value,
                voiceStyle: styleSel.value,
                voiceStylePrompt: styleSel.value === 'custom' ? customPromptInp.value : '',
                voiceFx: fxSel.value,
                voiceFormant: Number(fmtInp.value),
                voicePitch: Number(pitInp.value),
                rate: rSel.value,
              }),
              { onError: (err) => toast(err?.message || 'Không tạo được đoạn nghe thử giọng.', 'error') },
            ),
          );

          const styleLbl = document.createElement('label');
          styleLbl.innerHTML = `<span>${isUiEn ? 'Acting Style (Gemini TTS)' : 'Phong cách diễn xuất (Gemini TTS)'}</span>`;
          const styleSel = document.createElement('select');
          voiceStyles.forEach((st) => {
            const o = document.createElement('option');
            o.value = st.id;
            o.textContent = `${st.icon} ${isUiEn ? st.labelEn : st.labelVi}`;
            styleSel.append(o);
          });
          styleSel.value = sc.voiceStyle || recStyle?.id || 'story_warm';
          styleLbl.append(styleSel);

          const fxLbl = document.createElement('label');
          fxLbl.innerHTML = `<span>${isUiEn ? 'Voice FX (ffmpeg · 0 USD)' : 'Hiệu ứng giọng hậu kỳ (Voice FX · 0đ)'}</span>`;
          const fxSel = document.createElement('select');
          voiceFxPresets.forEach((fx) => {
            const o = document.createElement('option');
            o.value = fx.id;
            o.textContent = `${fx.icon} ${isUiEn ? fx.labelEn : fx.labelVi}`;
            fxSel.append(o);
          });
          fxSel.value = sc.voiceFx || 'none';
          fxLbl.append(fxSel);

          const rLbl = document.createElement('label');
          rLbl.innerHTML = `<span>${isUiEn ? 'Speech Pace (VieNeu / Edge)' : 'Tốc độ đọc (VieNeu / Edge)'}</span>`;
          const rSel = document.createElement('select');
          [
            ['-15%', isUiEn ? '-15% Very slow (Eerie / Horror)' : '-15% Rất chậm (Kinh dị rùng rợn)'],
            ['-12%', isUiEn ? '-12% Slow suspense (Horror)' : '-12% Chậm ma mị (Chuyện ma / Bí ẩn)'],
            ['-5%', isUiEn ? '-5% Calm storytelling' : '-5% Chậm rãi truyền cảm'],
            ['+0%', isUiEn ? '+0% Normal' : '+0% Tốc độ chuẩn'],
            ['+5%', isUiEn ? '+5% Energetic / Fast' : '+5% Nhanh năng lượng'],
          ].forEach(([val, txt]) => {
            const o = document.createElement('option');
            o.value = val;
            o.textContent = txt;
            rSel.append(o);
          });
          rSel.value = sc.rate || '+0%';
          rLbl.append(rSel);

          vGrid.append(engLbl, vLbl, styleLbl, fxLbl, rLbl);

          const fmtLbl = document.createElement('label');
          const fmtSpan = document.createElement('span');
          const initFmt = Number(sc.voiceFormant ?? 0);
          fmtSpan.textContent = `Formant Shift (đổi màu giọng): ${initFmt >= 0 ? '+' : ''}${initFmt}%`;
          const fmtInp = document.createElement('input');
          fmtInp.type = 'range'; fmtInp.min = '-18'; fmtInp.max = '18'; fmtInp.step = '1'; fmtInp.value = String(initFmt);
          fmtInp.addEventListener('input', () => {
            const v = Number(fmtInp.value);
            fmtSpan.textContent = `Formant Shift (đổi màu giọng): ${v >= 0 ? '+' : ''}${v}%`;
          });
          fmtLbl.append(fmtSpan, fmtInp);

          const pitLbl = document.createElement('label');
          const pitSpan = document.createElement('span');
          const initPit = Number(sc.voicePitch ?? 0);
          pitSpan.textContent = `Pitch Shift: ${initPit >= 0 ? '+' : ''}${initPit} st`;
          const pitInp = document.createElement('input');
          pitInp.type = 'range'; pitInp.min = '-3.5'; pitInp.max = '3.5'; pitInp.step = '0.5'; pitInp.value = String(initPit);
          pitInp.addEventListener('input', () => {
            const v = Number(pitInp.value);
            pitSpan.textContent = `Pitch Shift: ${v >= 0 ? '+' : ''}${v} st`;
          });
          pitLbl.append(pitSpan, pitInp);

          vGrid.append(fmtLbl, pitLbl);
          voiceSection.append(vGrid);

          const customPromptInp = document.createElement('input');
          customPromptInp.type = 'text';
          customPromptInp.placeholder = isUiEn
            ? 'Custom acting direction (e.g. Speak in a trembling cold whisper with dramatic pauses)…'
            : 'Nhập chỉ đạo diễn xuất tự do (vd: Đọc giọng thì thầm lạnh gáy, ngắt nghỉ hồi hộp như kể chuyện ma)…';
          customPromptInp.value = sc.voiceStylePrompt || '';
          voiceSection.append(customPromptInp);

          const vHint = document.createElement('p');
          vHint.className = 'hint';
          vHint.style.margin = '0';
          const fxHint = document.createElement('p');
          fxHint.className = 'hint';
          fxHint.style.margin = '0';
          voiceSection.append(vHint, fxHint);

          // Instant Voice-Only Preview (renders ONLY the voice + FX into an inline <audio> before assembling video)
          const vPrevRow = document.createElement('div');
          vPrevRow.className = 'stage-head-actions';
          vPrevRow.style.marginTop = '4px';
          const vPrevBtn = document.createElement('button');
          vPrevBtn.type = 'button';
          vPrevBtn.className = 'btn btn-sm';
          vPrevBtn.textContent = isUiEn ? '🔊 Render & Preview Voice Only' : '🔊 Render & Nghe thử giọng ngay (chưa ghép video)';
          const vPrevMeta = document.createElement('span');
          vPrevMeta.className = 'hint';
          const vPrevAudio = document.createElement('audio');
          vPrevAudio.controls = true;
          vPrevAudio.hidden = true;
          vPrevAudio.style.width = '100%';
          vPrevAudio.style.height = '34px';
          vPrevRow.append(vPrevBtn, vPrevMeta);
          voiceSection.append(vPrevRow, vPrevAudio);

          vPrevBtn.addEventListener('click', () => withButtonLoading(vPrevBtn, isUiEn ? 'Generating voice…' : 'Đang tạo giọng nghe thử…', async () => {
            const out = await post('/api/tts/preview', {
              episodeId: e.id,
              language: epLang,
              ttsEngine: engSel.value,
              voice: vSel.value,
              voiceStyle: styleSel.value,
              voiceStylePrompt: styleSel.value === 'custom' ? customPromptInp.value : '',
              voiceFx: fxSel.value,
              voiceFormant: Number(fmtInp.value),
              voicePitch: Number(pitInp.value),
              rate: rSel.value,
            });
            if (!out.ok || !out.audioUrl) {
              toast(out.error || 'Không tạo được bản nghe thử giọng.', 'error');
              return;
            }
            if (out.previewFile) latestPreviewFile = out.previewFile;
            vPrevAudio.hidden = false;
            vPrevAudio.src = out.audioUrl;
            vPrevAudio.play().catch(() => {});
            vPrevMeta.textContent = `🎙 ${out.modelUsed}${out.fallbackNote ? ` · ${out.fallbackNote}` : ''}`;
            if (out.quota) {
              const qStr = out.quota.models.map((m) => `${m.id.replace('gemini-', '')}: ${m.used}/${m.limit}${m.exhausted ? ' (hết)' : ''}`).join(' · ');
              qSpanR.textContent = `${out.quota.hasApiKey ? '🟢' : '⚪'} Quota Gemini TTS (${out.quota.date}): ${qStr} · Cache hit: ${out.quota.cacheHits}`;
            }
            toast(isUiEn ? `Voice preview ready (${out.modelUsed})` : `Đã tạo xong giọng nghe thử (${out.modelUsed})!`, 'ok');
          }));

          const getActiveVoicePool = () => (engSel.value === 'gemini-tts' ? geminiVoices : getLocalVoices());
          const vYppTip = document.createElement('div');
          vYppTip.className = 'lic-tip-box';
          voiceSection.append(vYppTip);

          const syncVoiceOptions = (preferId) => {
            const fullPool = getActiveVoicePool();
            const q = vSearchInp.value.trim().toLowerCase();
            vCatRow.replaceChildren();
            const makeVCatBtn = (id, lbl) => {
              const b = document.createElement('button');
              b.type = 'button';
              b.className = 'bgm-cat-btn';
              b.setAttribute('aria-pressed', String(stepVoiceCat === id));
              b.textContent = lbl;
              b.addEventListener('click', () => {
                stepVoiceCat = id;
                syncVoiceOptions();
              });
              return b;
            };
            vCatRow.append(makeVCatBtn('all', isUiEn ? `All (${fullPool.length})` : `Tất cả (${fullPool.length})`));
            bgmCats.forEach((c) => {
              const cnt = fullPool.filter((v) => v.category === c.id).length;
              if (cnt) vCatRow.append(makeVCatBtn(c.id, `${c.icon} ${isUiEn ? c.labelEn : c.labelVi} (${cnt})`));
            });

            const pool = fullPool.filter((v) => {
              if (stepVoiceCat !== 'all' && v.category !== stepVoiceCat) return false;
              if (!q) return true;
              const hay = `${v.id} ${v.toneVi} ${v.toneEn} ${v.bestForVi} ${v.bestForEn} ${v.region}`.toLowerCase();
              return hay.includes(q);
            });
            const curVal = preferId || vSel.value;
            vSel.replaceChildren();
            if (!pool.length) {
              const o = document.createElement('option');
              o.value = curVal || (fullPool[0]?.id ?? '');
              o.textContent = isUiEn ? 'No matching voices' : 'Không tìm thấy giọng phù hợp';
              vSel.append(o);
            } else {
              pool.forEach((v) => {
                const o = document.createElement('option');
                o.value = v.id;
                o.textContent = formatVoiceOptionLabel(v, isUiEn);
                vSel.append(o);
              });
              if (curVal && pool.some((v) => v.id === curVal)) vSel.value = curVal;
            }
            styleLbl.hidden = engSel.value !== 'gemini-tts';
            syncStyleCustomVis();
            updateStepVoiceHint();
          };
          vSearchInp.addEventListener('input', () => syncVoiceOptions());
          const syncStyleCustomVis = () => {
            customPromptInp.hidden = engSel.value !== 'gemini-tts' || styleSel.value !== 'custom';
          };
          const updateStepVoiceHint = () => {
            const pool = getActiveVoicePool();
            const cur = pool.find((v) => v.id === vSel.value);
            if (cur) {
              vHint.textContent = isUiEn
                ? `${cur.categoryIcon} Best for: ${cur.bestForEn}`
                : `${cur.categoryIcon} Hợp làm clip: ${cur.bestForVi}`;
              if (cur.yppBadge) {
                vYppTip.hidden = false;
                vYppTip.textContent = `${cur.yppBadge} — ${isUiEn ? (cur.yppTooltipEn || '') : (cur.yppTooltipVi || '')}`;
              } else {
                vYppTip.hidden = true;
              }
              if (cur.isCustom && typeof cur.defaultFormantPct === 'number') {
                fmtInp.value = String(cur.defaultFormantPct);
                fmtSpan.textContent = `Formant Shift (đổi màu giọng): ${cur.defaultFormantPct >= 0 ? '+' : ''}${cur.defaultFormantPct}%`;
              }
              if (cur.isCustom && typeof cur.defaultPitchSt === 'number') {
                pitInp.value = String(cur.defaultPitchSt);
                pitSpan.textContent = `Pitch Shift: ${cur.defaultPitchSt >= 0 ? '+' : ''}${cur.defaultPitchSt} st`;
              }
            }
            voiceSumBadge.textContent = `${engSel.value} · ${vSel.value || '—'} · FX: ${fxSel.value}`;
          };
          const updateFxHint = () => {
            const curFx = voiceFxPresets.find((f) => f.id === fxSel.value);
            fxHint.textContent = curFx ? `${curFx.icon} Voice FX: ${isUiEn ? curFx.descEn : curFx.descVi}` : '';
            voiceSumBadge.textContent = `${engSel.value} · ${vSel.value || '—'} · FX: ${fxSel.value}`;
          };
          engSel.addEventListener('change', () => syncVoiceOptions());
          vSel.addEventListener('change', updateStepVoiceHint);
          styleSel.addEventListener('change', syncStyleCustomVis);
          fxSel.addEventListener('change', updateFxHint);
          syncVoiceOptions(sc.voice);
          updateFxHint();
          const morphDet = document.createElement('details');
          morphDet.style.marginTop = '8px';
          const morphSum = document.createElement('summary');
          morphSum.textContent = isUiEn
            ? '🧬 Voice Morph (🟢 YPP Safe) & Clone Custom Voice Studio'
            : '🧬 Lai tạo giọng độc quyền (🟢 YPP Safe) & Clone lưu giọng riêng';
          morphDet.append(morphSum);
          if (epLang === 'vi') {
            morphDet.append(
              createVoiceMorphStudioElement({
                getPreviewFile: () => latestPreviewFile,
                onVoiceSaved: (newVoiceId, dFmt, dPit) => {
                  if (newVoiceId) {
                    engSel.value = 'vieneu';
                    syncVoiceOptions(newVoiceId);
                    if (typeof dFmt === 'number') {
                      fmtInp.value = String(dFmt);
                      fmtSpan.textContent = `Formant Shift (đổi màu giọng): ${dFmt >= 0 ? '+' : ''}${dFmt}%`;
                    }
                    if (typeof dPit === 'number') {
                      pitInp.value = String(dPit);
                      pitSpan.textContent = `Pitch Shift: ${dPit >= 0 ? '+' : ''}${dPit} st`;
                    }
                  } else {
                    syncVoiceOptions();
                  }
                  renderVoiceFilterAndSelect();
                },
              }),
            );
          } else {
            const pEn = document.createElement('p');
            pEn.className = 'hint';
            pEn.textContent = 'Voice Morph is optimized for Vietnamese VieNeu-TTS v3-Turbo.';
            morphDet.append(pEn);
          }
          voiceSection.append(morphDet);
          inlineEdBox.append(voiceDet);

          // 4. BGM Section (Collapsible Card: Genre Filter + Preview Audio + CC0 Finder with Play + Upload)
          const bgmDet = document.createElement('details');
          bgmDet.className = 'step-ed-collapse';
          const bgmSum = document.createElement('summary');
          const bgmSumTitle = document.createElement('span');
          bgmSumTitle.textContent = isUiEn ? '🎵 Background Music (BGM · Filter, Find CC0 & Upload)' : '🎵 Nhạc nền (BGM · Lọc thể loại, Nghe thử, Tìm CC0 & Upload)';
          const bgmSumBadge = document.createElement('span');
          bgmSumBadge.className = 'step-ed-sum-badge';
          bgmSum.append(bgmSumTitle, bgmSumBadge);
          bgmDet.append(bgmSum);

          const bgmSection = document.createElement('div');
          bgmSection.className = 'step-ed-section';
          bgmSection.style.border = 'none';
          bgmSection.style.padding = '0';
          bgmSection.style.background = 'transparent';
          bgmDet.append(bgmSection);

          let stepBgmCat = 'all';
          const bCatRow = document.createElement('div');
          bCatRow.className = 'bgm-cat-row';
          const bSel = document.createElement('select');
          const bAudio = document.createElement('audio');
          bAudio.controls = true;
          bAudio.style.width = '100%';
          bAudio.style.height = '34px';
          const bLicInfo = document.createElement('div');
          bLicInfo.className = 'lic-tip-box';

          const syncStepBgmAudio = () => {
            const catList = state.overview?.bgmCatalog ?? [];
            const f = bSel.value;
            bAudio.src = f && f !== 'none' ? `/media/bgm/${encodeURIComponent(f)}` : '';
            const item = catList.find((t) => t.filename === f);
            if (item) {
              bLicInfo.hidden = false;
              bLicInfo.textContent = `${item.licenseBadge || item.license} — ${isUiEn ? (item.licenseTooltipEn || '') : (item.licenseTooltipVi || '')}`;
              bgmSumBadge.textContent = `${item.categoryIcon} ${item.title} (${item.licenseBadge || item.license})`;
            } else {
              bLicInfo.hidden = true;
              bgmSumBadge.textContent = f && f !== 'none' ? f : (isUiEn ? 'None' : 'Không dùng');
            }
          };

          const renderStepBgmList = (preferFile) => {
            const catList = state.overview?.bgmCatalog ?? [];
            bCatRow.replaceChildren();
            const makeCatBtn = (id, label, searchQ) => {
              const btnC = document.createElement('button');
              btnC.type = 'button';
              btnC.className = 'bgm-cat-btn';
              btnC.setAttribute('aria-pressed', String(stepBgmCat === id));
              btnC.textContent = label;
              btnC.addEventListener('click', () => {
                stepBgmCat = id;
                if (searchQ) finderInp.value = searchQ;
                renderStepBgmList();
              });
              return btnC;
            };
            bCatRow.append(makeCatBtn('all', isUiEn ? `All (${catList.length})` : `Tất cả (${catList.length})`, ''));
            bgmCats.forEach((c) => {
              const cnt = catList.filter((t) => t.category === c.id).length;
              bCatRow.append(makeCatBtn(c.id, `${c.icon} ${isUiEn ? c.labelEn : c.labelVi} (${cnt})`, c.searchQuery));
            });

            const filtered = stepBgmCat === 'all' ? catList : catList.filter((t) => t.category === stepBgmCat);
            const prev = preferFile || bSel.value;
            bSel.replaceChildren();
            if (!filtered.length) {
              const o = document.createElement('option');
              o.value = 'none';
              o.textContent = isUiEn ? 'No tracks in this genre — search CC0 or upload below' : 'Chưa có bài thể loại này — tìm CC0 hoặc upload bên dưới';
              bSel.append(o);
            } else {
              filtered.forEach((tr) => {
                const o = document.createElement('option');
                o.value = tr.filename;
                const cLbl = isUiEn ? tr.categoryLabelEn : tr.categoryLabelVi;
                const durTxt = tr.durationSec ? ` · ${Math.round(tr.durationSec)}s` : '';
                o.textContent = `[${tr.categoryIcon} ${cLbl} · ${tr.licenseBadge || tr.license}] ${tr.title}${durTxt}`;
                bSel.append(o);
              });
              if (prev && filtered.some((t) => t.filename === prev)) bSel.value = prev;
            }
            syncStepBgmAudio();
          };
          bSel.addEventListener('change', syncStepBgmAudio);

          // Inline CC0 Finder with Play preview on EVERY result
          const finderDet = document.createElement('details');
          const finderSum = document.createElement('summary');
          finderSum.textContent = isUiEn ? '🔍 Find & Preview CC0 BGM Online (Openverse · Free)' : '🔍 Tìm & Nghe thử nhạc nền CC0 mới (Openverse · 0đ)';
          finderDet.append(finderSum);
          const finderRow = document.createElement('div');
          finderRow.className = 'bgm-search-row';
          finderRow.style.marginTop = '8px';
          const finderInp = document.createElement('input');
          finderInp.type = 'text';
          const matchedBgmCat = bgmCats.find((c) => c.id === recStyle?.category);
          finderInp.value = matchedBgmCat?.searchQuery || 'cinematic ambient music';
          finderInp.placeholder = 'dark horror drone, creepy piano, epic orchestral, lofi chill…';
          const finderBtn = document.createElement('button');
          finderBtn.type = 'button';
          finderBtn.className = 'btn btn-sm';
          finderBtn.textContent = isUiEn ? 'Search' : 'Tìm nhạc';
          finderRow.append(finderInp, finderBtn);
          const finderResBox = document.createElement('div');
          finderResBox.className = 'step-ed-bgm-results';
          finderResBox.style.marginTop = '8px';
          finderDet.append(finderRow, finderResBox);

          finderBtn.addEventListener('click', () => withButtonLoading(finderBtn, isUiEn ? 'Searching…' : 'Đang tìm…', async () => {
            const q = finderInp.value.trim();
            if (!q) { toast('Nhập từ khóa tiếng Anh (vd: dark horror drone)', 'error'); return; }
            finderResBox.replaceChildren();
            const out = await fetch(`/api/bgm/search?q=${encodeURIComponent(q)}`).then((r) => r.json());
            if (!out.ok || !out.results?.length) {
              finderResBox.innerHTML = '<p class="hint">Không tìm thấy bài phù hợp, hãy thử từ khóa khác (vd: horror ambient, dark piano, suspense).</p>';
              return;
            }
            out.results.forEach((tr) => {
              const item = document.createElement('div');
              item.className = 'step-ed-bgm-item';
              const top = document.createElement('div');
              top.className = 'step-ed-bgm-item-top';
              const info = document.createElement('span');
              info.textContent = `${tr.title} · ${tr.durationSec ? `${tr.durationSec}s` : tr.filetype.toUpperCase()} · 🟢 ${tr.license} (${tr.creator})`;
              const dlBtn = document.createElement('button');
              dlBtn.type = 'button';
              dlBtn.className = 'btn btn-sm primary';
              dlBtn.textContent = isUiEn ? '⬇ Download & Use' : '⬇ Tải & Gán';
              dlBtn.addEventListener('click', () => withButtonLoading(dlBtn, isUiEn ? 'Saving…' : 'Đang tải…', async () => {
                const payload = stepBgmCat !== 'all' ? { ...tr, category: stepBgmCat } : tr;
                const saved = await post('/api/bgm/download', payload);
                if (!saved.ok) { toast(saved.error || 'Tải thất bại', 'error'); return; }
                state.overview.bgmTracks = saved.bgmTracks;
                if (saved.bgmCatalog) state.overview.bgmCatalog = saved.bgmCatalog;
                stepBgmCat = 'all';
                renderStepBgmList(saved.filename);
                window.__renderBgmFilterAndSelect?.(saved.filename);
                dlBtn.textContent = '✓ Đã gán';
                dlBtn.disabled = true;
                toast(`Đã tải & chọn ${saved.filename} (${saved.durationSec}s).`, 'ok');
              }));
              top.append(info, dlBtn);
              const aud = document.createElement('audio');
              aud.controls = true;
              aud.preload = 'none';
              aud.src = tr.url;
              item.append(top, aud);
              finderResBox.append(item);
            });
          }));

          // Inline Upload Own BGM with Category + License Tag + YPP Tooltip
          const upDet = document.createElement('details');
          const upSum = document.createElement('summary');
          upSum.textContent = isUiEn ? '📤 Upload Own BGM File (.mp3/.wav) with YPP License Tag' : '📤 Upload nhạc nền riêng từ máy (.mp3/.wav) kèm nhãn bản quyền YPP';
          upDet.append(upSum);
          const upGrid = document.createElement('div');
          upGrid.className = 'step-ed-grid';
          upGrid.style.marginTop = '8px';

          const upCatLbl = document.createElement('label');
          upCatLbl.innerHTML = `<span>${isUiEn ? 'Genre' : 'Thể loại nhạc'}</span>`;
          const upCatSel = document.createElement('select');
          bgmCats.forEach((c) => {
            const o = document.createElement('option');
            o.value = c.id;
            o.textContent = `${c.icon} ${isUiEn ? c.labelEn : c.labelVi}`;
            upCatSel.append(o);
          });
          if (recStyle?.category && bgmCats.some((c) => c.id === recStyle.category)) upCatSel.value = recStyle.category;
          upCatLbl.append(upCatSel);

          const upLicLbl = document.createElement('label');
          upLicLbl.innerHTML = `<span>${isUiEn ? 'Copyright / YPP License Tag' : 'Nhãn bản quyền & Kiếm tiền YPP'}</span>`;
          const upLicSel = document.createElement('select');
          licTypes.forEach((l) => {
            const o = document.createElement('option');
            o.value = l.id;
            o.textContent = `${l.badge} · ${isUiEn ? l.labelEn : l.labelVi}`;
            upLicSel.append(o);
          });
          upLicSel.value = 'licensed_own';
          upLicLbl.append(upLicSel);

          const upFileLbl = document.createElement('label');
          upFileLbl.innerHTML = `<span>${isUiEn ? 'Audio file (.mp3/.wav/.m4a)' : 'Chọn file nhạc (.mp3/.wav/.m4a)'}</span>`;
          const upFileInp = document.createElement('input');
          upFileInp.type = 'file';
          upFileInp.accept = 'audio/mpeg,audio/wav,audio/mp4,audio/ogg,.mp3,.wav,.m4a,.ogg';
          upFileLbl.append(upFileInp);

          upGrid.append(upCatLbl, upLicLbl, upFileLbl);
          const upLicTip = document.createElement('div');
          upLicTip.className = 'lic-tip-box';
          upLicTip.style.marginTop = '6px';
          const syncUpLicTip = () => {
            const curL = licTypes.find((l) => l.id === upLicSel.value);
            if (curL) {
              upLicTip.textContent = `ℹ️ ${curL.badge}: ${isUiEn ? curL.tooltipEn : curL.tooltipVi}`;
            }
          };
          upLicSel.addEventListener('change', syncUpLicTip);
          syncUpLicTip();

          const upBtn = document.createElement('button');
          upBtn.type = 'button';
          upBtn.className = 'btn btn-sm primary';
          upBtn.style.marginTop = '8px';
          upBtn.textContent = isUiEn ? '📤 Upload & Assign to Episode' : '📤 Tải lên kho BGM & Gán cho tập';
          upBtn.addEventListener('click', () => withButtonLoading(upBtn, isUiEn ? 'Uploading…' : 'Đang tải lên…', async () => {
            const f = upFileInp.files?.[0];
            if (!f) { toast('Hãy chọn 1 file nhạc (.mp3/.wav) trước.', 'error'); return; }
            const qStr = new URLSearchParams({
              category: upCatSel.value,
              licenseType: upLicSel.value,
            }).toString();
            const resp = await fetch(`/api/bgm/upload?${qStr}`, {
              method: 'POST',
              headers: { 'x-file-name': encodeURIComponent(f.name) },
              body: f,
            });
            const saved = await resp.json().catch(() => ({}));
            if (!resp.ok || !saved.ok) { toast(saved.error || 'Upload thất bại', 'error'); return; }
            state.overview.bgmTracks = saved.bgmTracks;
            if (saved.bgmCatalog) state.overview.bgmCatalog = saved.bgmCatalog;
            stepBgmCat = 'all';
            renderStepBgmList(saved.filename);
            window.__renderBgmFilterAndSelect?.(saved.filename);
            upFileInp.value = '';
            toast(`Đã upload & gán ${saved.filename} (${saved.durationSec}s).`, 'ok');
          }));

          upDet.append(upGrid, upLicTip, upBtn);
          bgmSection.append(bCatRow, bSel, bAudio, bLicInfo, finderDet, upDet);
          renderStepBgmList(sc.bgm);
          inlineEdBox.append(bgmDet);

          // 5. Save Actions (Save & Regenerate Audio + Fast Remux 3s when video_raw exists)
          const rowAct = document.createElement('div');
          rowAct.className = 'stage-head-actions';
          const buildScriptPatch = () => ({
            ttsEngine: engSel.value,
            voice: vSel.value,
            voiceStyle: styleSel.value,
            voiceStylePrompt: styleSel.value === 'custom' ? customPromptInp.value : '',
            voiceFx: fxSel.value,
            voiceFormant: Number(fmtInp.value),
            voicePitch: Number(pitInp.value),
            rate: rSel.value,
            bgm: bSel.value === 'none' ? '' : bSel.value,
          });

          const hasExistingVideo = Boolean(e.hasVideoRaw || e.hasFinalMp4);
          if (hasExistingVideo) {
            const saveAndRemuxBtn = document.createElement('button');
            saveAndRemuxBtn.type = 'button';
            saveAndRemuxBtn.className = 'btn btn-sm primary';
            saveAndRemuxBtn.textContent = isUiEn ? '💾 Save, Generate Audio & Update Final MP4' : '💾 Lưu, Tạo Audio & Ghép lại Video (Final)';
            saveAndRemuxBtn.addEventListener('click', () => withButtonLoading(saveAndRemuxBtn, isUiEn ? 'Saving…' : 'Đang lưu…', async () => {
              const out = await post(`/api/episodes/${encodeURIComponent(e.id)}/script`, buildScriptPatch());
              if (!out.ok) { toast(out.error || 'Lưu thất bại', 'error'); return; }
              inlineEdBox.hidden = true;
              toast(isUiEn ? 'Saved! Generating audio then updating final.mp4…' : 'Đã lưu! Đang tạo giọng mới rồi tự động ghép vào final.mp4…', 'ok');
              runAction(e.id, 'audio:preview', step.btnLabel, {
                onDone: () => runAction(e.id, 'remux', isUiEn ? 'Update final.mp4 (3s)' : 'Ghép audio mới vào final.mp4 (3s)'),
              });
            }));
            rowAct.append(saveAndRemuxBtn);
          }

          const saveBtn = document.createElement('button');
          saveBtn.type = 'button';
          saveBtn.className = hasExistingVideo ? 'btn btn-sm' : 'btn btn-sm primary';
          saveBtn.textContent = hasExistingVideo
            ? (isUiEn ? '💾 Save & Audio Only' : '💾 Lưu & Chỉ tạo file Audio')
            : (isUiEn ? '💾 Save & Regenerate Audio' : '💾 Lưu & Tạo lại Audio');
          saveBtn.addEventListener('click', () => withButtonLoading(saveBtn, isUiEn ? 'Saving…' : 'Đang lưu…', async () => {
            const out = await post(`/api/episodes/${encodeURIComponent(e.id)}/script`, buildScriptPatch());
            if (!out.ok) { toast(out.error || 'Lưu thất bại', 'error'); return; }
            inlineEdBox.hidden = true;
            toast(isUiEn ? 'Saved voice & BGM. Regenerating audio…' : 'Đã lưu giọng, Voice FX & BGM. Đang tạo lại Audio…', 'ok');
            triggerEpisodeAction(e, 'audio:preview', step.btnLabel);
          }));
          rowAct.append(saveBtn);

          if (hasExistingVideo) {
            const remuxBtn = document.createElement('button');
            remuxBtn.type = 'button';
            remuxBtn.className = 'btn btn-sm';
            remuxBtn.textContent = isUiEn ? '⚡ Save & Fast Remux Only (3s)' : '⚡ Lưu & Remux nhanh (3s)';
            remuxBtn.addEventListener('click', () => withButtonLoading(remuxBtn, isUiEn ? 'Saving…' : 'Đang lưu…', async () => {
              const out = await post(`/api/episodes/${encodeURIComponent(e.id)}/script`, buildScriptPatch());
              if (!out.ok) { toast(out.error || 'Lưu thất bại', 'error'); return; }
              inlineEdBox.hidden = true;
              toast(isUiEn ? 'Saved! Fast remuxing audio onto video…' : 'Đã lưu! Đang ghép lại audio vào video (3s)…', 'ok');
              triggerEpisodeAction(e, 'remux', 'Remux nhanh (3s)');
            }));
            rowAct.append(remuxBtn);
          }

          const cancelBtn = document.createElement('button');
          cancelBtn.type = 'button';
          cancelBtn.className = 'btn btn-sm';
          cancelBtn.textContent = isUiEn ? 'Close' : 'Đóng';
          cancelBtn.addEventListener('click', () => { inlineEdBox.hidden = true; });
          rowAct.append(saveBtn, cancelBtn);
          inlineEdBox.append(rowAct);
        }

        inlineEdBox.hidden = false;
      }));
      actions.append(editBtn);
    }

    if (!isDubEp && step.action === 'render' && e.engine === 'ai-video' && state.aiStatus?.estimate?.provider === 'google-flow') {
      const est4 = state.aiStatus.estimate;
      const flowSt = state.aiStatus.flowState;
      const nextMissing = est4.shots?.find((s) => s.status === 'needs_generation')?.sceneId ?? null;
      if (est4.missingShots > 0 && nextMissing) {
        if (flowSt?.projectUrl || est4.readyShots > 0) {
          const syncBtn = document.createElement('button');
          syncBtn.type = 'button';
          syncBtn.className = 'btn btn-sm';
          syncBtn.textContent = isUiEn ? '🔄 Check & Sync Flow' : '🔄 Check & Đồng bộ Flow';
          syncBtn.addEventListener('click', () => {
            if (typeof window.__runFlowAutoForCurrentEp === 'function') {
              window.__runFlowAutoForCurrentEp(null, syncBtn, { syncOnly: true });
            }
          });
          actions.append(syncBtn);
          btn.textContent = isUiEn
            ? `▶ Resume Scene ${nextMissing}/${est4.totalShots}`
            : `▶ Tiếp tục từ Cảnh ${nextMissing}/${est4.totalShots}`;
        }
      }
    }

    actions.append(btn);
    if (!isDubEp && step.action === 'render' && e.hasFinalMp4 && (e.engine === 'threejs-2d3d' || e.engine === 'shadiao-bear' || e.engine === 'hyperframes-remotion')) {
      const rerenderAllBtn = document.createElement('button');
      rerenderAllBtn.type = 'button';
      rerenderAllBtn.className = 'btn btn-sm';
      rerenderAllBtn.style.cssText = 'border-color:#10b981;color:#6ee7b7;font-weight:600;';
      rerenderAllBtn.textContent = isUiEn ? '🔄 Re-Render & Master (0 tok)' : '🔄 Render lại + Master (0 tok)';
      rerenderAllBtn.title = isUiEn
        ? 'Re-render video and export final.mp4 using existing audio & painted cast (0 AI tokens, $0)'
        : 'Render lại toàn bộ video và tự động xuất final.mp4 từ giọng đọc & ảnh nhân vật đã có (0 AI token, $0)';
      rerenderAllBtn.addEventListener('click', () => {
        runAction(e.id, 'render', rerenderAllBtn.textContent, {
          onDone: () => runAction(e.id, 'master', isUiEn ? 'Master -14 LUFS' : 'Xuất bản Master -14 LUFS'),
        });
      });
      actions.append(rerenderAllBtn);
    }
    if (step.action === 'master' && e.hasFinalMp4) {
      const newVerBtn = document.createElement('button');
      newVerBtn.type = 'button';
      newVerBtn.className = 'btn btn-sm';
      newVerBtn.textContent = isUiEn ? '➕ Master New Version' : '➕ Xuất bản mới';
      newVerBtn.title = isUiEn ? 'Export a new version (v2, v3…) without overwriting existing videos' : 'Tạo bản video mới (v2, v3…) không ghi đè bản cũ';
      newVerBtn.addEventListener('click', () => {
        delete selectedVersionByEp[e.id];
        runAction(e.id, 'master', newVerBtn.textContent, { newVersion: true });
      });
      actions.append(newVerBtn);
    }

    li.append(info, actions);
    if (inlineEdBox) li.append(inlineEdBox);
    stepperList.append(li);
  });

  // Secondary / Advanced buttons tucked neatly inside <details>
  const advActions = [
    ['remux:check', isUiEn ? 'Check Audio Drift' : 'Kiểm tra độ lệch audio', null],
    ['remux', isUiEn ? 'Fast Audio Remux (3s)' : 'Ghép lại audio nhanh (3s)', activeVideoFile ? { outFile: activeVideoFile } : null],
  ];
  if (e.hasFinalMp4) {
    advActions.push(['remux', isUiEn ? '➕ Remux New Version (3s)' : '➕ Ghép audio ra bản mới (3s)', { newVersion: true }]);
  }
  if (e.engine === 'ai-video') {
    advActions.unshift(['dry-run', isUiEn ? 'Cost / Flow Pack' : 'Báo giá / Flow Pack', null]);
  }
  advActions.forEach(([action, label, extra]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-sm';
    b.textContent = label;
    b.dataset.action = action;
    b.addEventListener('click', () => {
      if (extra) {
        if (extra.newVersion) delete selectedVersionByEp[e.id];
        runAction(e.id, action, label, extra);
      } else {
        triggerEpisodeAction(e, action, label);
      }
    });
    advBox.append(b);
  });

  if (!isDubEp && !isRecapEp) {
    loadAiWorkbench(e.id).catch(() => {});
  }
}

let activeJobSlotProg = null;
let activeJobTask = null;

function renderJobResultCard({ ok, episodeId, label, elapsedSec, output, exitCode }) {
  const box = $('#job-result-card');
  if (!box) return;
  box.hidden = false;
  box.replaceChildren();

  const card = document.createElement('div');
  card.className = `job-result-card${ok ? '' : ' is-error'}`;

  const head = document.createElement('div');
  head.className = 'receipt-head';
  const strong = document.createElement('strong');
  strong.textContent = ok
    ? `✅ Hoàn tất: ${label} (${elapsedSec}s)`
    : `❌ Lỗi khi chạy: ${label} (mã ${exitCode ?? '?'}, ${elapsedSec}s)`;
  const badge = document.createElement('span');
  badge.className = `badge${ok ? ' ok' : ' bad'}`;
  badge.textContent = ok ? 'Thành công' : 'Thất bại';
  head.append(strong, badge);
  card.append(head);

  const lines = String(output || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const summaryLines = lines.slice(-4).join('\n');
  if (summaryLines) {
    const det = document.createElement('details');
    det.className = 'report-collapse';
    if (!ok) det.open = true;
    const sum = document.createElement('summary');
    sum.textContent = ok ? '📄 Xem kết quả tóm tắt đầu ra' : '⚠ Xem chi tiết dòng lỗi';
    const body = document.createElement('div');
    body.className = 'report-collapse-body';
    const pre = document.createElement('pre');
    pre.className = 'prompt-box';
    pre.textContent = summaryLines;
    body.append(pre);
    det.append(sum, body);
    card.append(det);
  }

  const ep = state.overview?.episodes?.find((x) => x.id === episodeId);
  const nextStep = ep ? buildStepperSteps(ep).find((s) => s.isNext) : null;
  const nextP = document.createElement('p');
  nextP.className = 'step-next-hint';
  if (ok && nextStep) {
    nextP.textContent = `👉 Bước tiếp theo: Bấm "${nextStep.btnLabel}" (${nextStep.title})`;
  } else if (ok && ep?.hasFinalMp4) {
    nextP.textContent = '👉 Đã hoàn tất xuất bản final.mp4! Bạn có thể xem lại video hoặc mở thư mục.';
  } else if (!ok) {
    nextP.style.color = '#fca5a5';
    nextP.textContent = '👉 Kiểm tra chi tiết lỗi bên trên hoặc mở "Nhật ký chạy lệnh" bên dưới trước khi chạy lại.';
  }
  if (nextP.textContent) card.append(nextP);

  box.append(card);
}

const runningActionPollers = new Map();

async function runAction(episodeId, action, label, extra = {}) {
  const { onDone, ...postExtra } = extra || {};
  const jobStartTime = Date.now();

  const resultBox = $('#job-result-card');
  if (resultBox && state.selectedEpisode === episodeId) {
    resultBox.hidden = true;
    resultBox.replaceChildren();
  }

  const r = await post('/api/run', { episodeId, action, ...postExtra });
  if (!r.ok) {
    renderJobResultCard({
      ok: false,
      episodeId,
      label,
      elapsedSec: 0,
      output: r.error ?? 'Không chạy được lệnh',
      exitCode: 1,
    });
    toast(r.error ?? 'Không chạy được lệnh', 'error');
    return;
  }

  state.telemetry?.refreshNow();
  toast(`⚡ Đã đưa "${episodeId}" (${label}) vào Hàng đợi đa luồng!`, 'ok', {
    actionLabel: '⚡ Xem tiến trình',
    onAction: () => openQueueSubtab(r.jobId),
  });

  if (state.selectedEpisode === episodeId) {
    $('#log').firstElementChild.textContent = `$ ${r.command}\n`;
  }

  // Per-episode non-blocking poller (multiple episodes run & complete independently!)
  const prevTimer = runningActionPollers.get(episodeId);
  if (prevTimer) clearInterval(prevTimer);

  const timer = setInterval(async () => {
    try {
      const res = await fetch(`/api/jobs/${r.jobId}`).then((x) => x.json());
      if (!res.ok) return;
      const j = res.job;
      const isViewing = state.selectedEpisode === episodeId;
      if (isViewing) {
        const code = $('#log').firstElementChild;
        if (code) {
          code.textContent = `$ ${j.command}\n${j.output}`;
          $('#log').scrollTop = $('#log').scrollHeight;
        }
      }

      if (j.status !== 'running') {
        clearInterval(timer);
        runningActionPollers.delete(episodeId);
        await loadOverview();
        renderEpisodes();
        if (state.selectedEpisode === episodeId) {
          const logDet = $('#log-collapse');
          if (logDet && j.status !== 'done') logDet.open = true;
          renderJobResultCard({
            ok: j.status === 'done',
            episodeId,
            label,
            elapsedSec: Math.max(1, Math.round((Date.now() - jobStartTime) / 1000)),
            output: j.output,
            exitCode: j.exitCode,
          });
        }
        state.telemetry?.refreshNow();
        if (j.status === 'done' && typeof onDone === 'function') {
          onDone();
        }
      }
    } catch {
      // ignore transient network poll
    }
  }, 1200);
  runningActionPollers.set(episodeId, timer);
}

/* ---------- Tauri v2 Desktop Progressive Enhancement ---------- */
function setupDesktopHooks() {
  const tauriInvoke = window.__TAURI__?.core?.invoke;
  const aotBtn = $('#desktop-aot-btn');
  if (!tauriInvoke || !aotBtn) return;
  aotBtn.hidden = false;
  let pinned = false;
  aotBtn.addEventListener('click', async () => {
    pinned = !pinned;
    try {
      await tauriInvoke('set_always_on_top', { on: pinned });
      aotBtn.dataset.pressed = String(pinned);
      aotBtn.textContent = pinned ? '📌 Đã ghim nổi' : '📌 Ghim nổi';
    } catch {
      // ignore if unsupported
    }
  });
}

/* ---------- Boot ---------- */
function willUseGeminiWebForBrief(engine) {
  const tabChoice = document.querySelector('input[name="tab2-ai-mode"]:checked')?.value;
  if (tabChoice === 'gemini_web') return true;
  if (tabChoice === 'legacy_dev') return false;
  if (tabChoice === 'hybrid') return engine !== 'shadiao-bear';
  const mode = state.overview?.llm?.aiExecutionMode || 'antigravity';
  if (mode === 'gemini_web') return true;
  if (mode === 'hybrid') return engine !== 'shadiao-bear';
  return false;
}

document.querySelectorAll('input[name="tab2-ai-mode"]').forEach((radio) => {
  radio.addEventListener('change', async () => {
    const val = radio.value;
    state.tab2ForceLegacyDev = val === 'legacy_dev';
    syncTab2ModeSelectorUi();
    if (val === 'gemini_web' || val === 'hybrid') {
      try {
        const res = await post('/api/llm/config', { aiExecutionMode: val });
        if (res.ok && state.overview?.llm) {
          state.overview.llm.aiExecutionMode = res.aiExecutionMode;
        }
      } catch {
        // non-fatal
      }
    }
    applyBridgeText();
    updatePrompt();
  });
});

['#f-auto-story', '#f-auto-audio', '#f-auto-assets', '#f-auto-stills', '#f-shadiao-batch-topics'].forEach((sel) => {
  $(sel)?.addEventListener('input', () => updatePrompt());
  $(sel)?.addEventListener('change', () => updatePrompt());
});

function applyBridgeText() {
  if (!state.overview) return;
  const on = state.overview.antigravityBridgeAvailable;
  const llm = state.overview.llm || { aiExecutionMode: 'antigravity', geminiWebEnhanced: true, geminiWebStatus: { loggedIn: false, busy: false } };
  const mode = llm.aiExecutionMode || 'antigravity';
  const curEngine = $('#f-engine')?.value || state.engine || 'threejs-2d3d';
  const isGwForThisEngine = willUseGeminiWebForBrief(curEngine);
  const gwStatus = llm.geminiWebStatus || {};
  window.__studioAiMode = mode;

  const el = $('#bridge-state');
  const isEn = getUiLang() === 'en';
  if (mode === 'gemini_web') {
    el.dataset.online = String(Boolean(gwStatus.loggedIn));
    el.textContent = gwStatus.loggedIn
      ? (isEn ? '🌐 Gemini Web: Connected (0 AGY)' : '🌐 Gemini Web: Đã kết nối (0 token)')
      : (isEn ? '🌐 Gemini Web: Not signed in (Click to connect)' : '🌐 Gemini Web: Chưa đăng nhập (Bấm để kết nối)');
  } else if (mode === 'hybrid') {
    el.dataset.online = String(Boolean(gwStatus.loggedIn && on));
    el.textContent = isEn
      ? `🔀 Hybrid: GW ${gwStatus.loggedIn ? 'OK' : 'Off'} · AGY ${on ? 'OK' : 'Off'}`
      : `🔀 Hybrid: GW ${gwStatus.loggedIn ? 'OK' : 'Chưa ĐN'} · AGY ${on ? 'OK' : 'Chưa KN'}`;
  } else {
    el.dataset.online = String(on);
    el.textContent = on
      ? (isEn ? '⚡ Antigravity: Connected' : '⚡ Antigravity: Đã kết nối')
      : (isEn ? '⚡ Antigravity: Disconnected (Click to setup)' : '⚡ Antigravity: Chưa kết nối (Bấm để cài đặt)');
  }

  document.querySelectorAll('[data-dub-translate-btn]').forEach((b) => {
    const useGw = mode === 'gemini_web' || mode === 'hybrid';
    b.textContent = useGw
      ? (isEn ? '2. Translate via Gemini Web (0 AGY tokens)' : '2. Dịch bằng Gemini Web (0 token AGY)')
      : (isEn ? '2. Translate via Antigravity (fits timing)' : '2. Nhờ Antigravity dịch (khớp giây)');
  });
  document.querySelectorAll('#llm-mode-switch button').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.llmMode === mode));
  });
  syncTab2ModeSelectorUi();
  const dotState = gwStatus.busy ? 'busy' : gwStatus.loggedIn ? 'on' : 'off';
  ['#gemini-web-dot', '#gemini-web-dot-modal'].forEach((sel) => {
    const dot = $(sel);
    if (dot) dot.dataset.state = dotState;
  });
  const agDotState = on ? 'on' : 'off';
  ['#ag-bridge-dot', '#ag-dot-modal'].forEach((sel) => {
    const dot = $(sel);
    if (dot) dot.dataset.state = agDotState;
  });
  const tabChoice = getTab2SelectedAiChoice();
  const hSend = $('#h-send');
  const sendBtn = $('#send-ag');
  if (isGwForThisEngine || tabChoice === 'gemini_web') {
    const enhTag = llm.geminiWebEnhanced !== false ? ' · Enhanced' : '';
    const modeTag = mode === 'hybrid' && tabChoice !== 'gemini_web' ? 'Hybrid → ' : '';
    if (hSend) hSend.textContent = getUiLang() === 'en' ? `Send to ${modeTag}Gemini Web` : `Gửi cho ${modeTag}Gemini Web`;
    if (sendBtn) {
      sendBtn.textContent = getUiLang() === 'en'
        ? `🌐 Run via ${modeTag}Gemini Web${enhTag} (0 AGY tokens)`
        : `🌐 Gửi ${modeTag}Gemini Web${enhTag} & Tự chạy (0 token AGY)`;
    }
    $('#send-hint').textContent = gwStatus.loggedIn
      ? `Đang bật 🌐 Pure Gemini Web${enhTag} — 0 token Antigravity, tự vẽ 1-Thread Story Bible & dừng ở từng mốc duyệt.`
      : 'Đang định tuyến sang Gemini Web nhưng chưa đăng nhập — hãy bấm "⚙️ Cài đặt" trên header và bấm "🔑 Mở Chrome đăng nhập Gemini Web".';
  } else {
    const isShadiaoOneTurn = curEngine === 'shadiao-bear' && tabChoice !== 'legacy_dev';
    if (hSend) {
      hSend.textContent = isShadiaoOneTurn
        ? 'Gửi cho Antigravity 1-Turn (~18K tok) → Local Queue'
        : mode === 'hybrid'
          ? 'Gửi cho Hybrid → Antigravity (3D)'
          : t('hSend');
    }
    if (sendBtn) {
      sendBtn.textContent = isShadiaoOneTurn
        ? (getUiLang() === 'en' ? '🔀 AGY 1-Turn Flash Writer (~18K) → Local Pipeline' : '🔀 AGY 1-Turn Flash viết DSL (~18K) → Local tự chạy 0-Token')
        : mode === 'hybrid'
          ? (getUiLang() === 'en' ? '⚡ Send 3D to Antigravity (Hybrid)' : '⚡ Gửi Antigravity dựng 3D (Hybrid)')
          : t('btnSendAg');
    }
    $('#send-hint').textContent = isShadiaoOneTurn
      ? 'Chế độ 1-Turn tối ưu ~400× token (0 read_file, 1 lượt viết story.dsl rồi DỪNG) → Local Queue tự chạy Audio, vẽ 1-Thread Gemini Web, QA & Render ở 0 AGY token.'
      : mode === 'hybrid'
        ? 'Đang bật 🔀 Hybrid: mọi engine còn lại + 5 Subagent chạy mặc định qua Local 0-Token + Gemini Web / Flash-Lite API.'
        : (on ? t('sendOnlineHint') : t('sendOfflineHint'));
  }
}

document.querySelectorAll('#llm-mode-switch button').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const mode = btn.dataset.llmMode;
    const res = await post('/api/llm/config', { aiExecutionMode: mode });
    if (res.ok && state.overview) {
      state.overview.llm = {
        aiExecutionMode: res.aiExecutionMode,
        geminiWebAutoPipeline: res.geminiWebAutoPipeline,
        geminiWebEnhanced: res.geminiWebEnhanced,
        geminiWebKeepOpen: res.geminiWebKeepOpen,
        geminiWebStatus: res.geminiWebStatus,
      };
      applyBridgeText();
      if ((mode === 'gemini_web' || mode === 'hybrid') && !res.geminiWebStatus?.loggedIn) {
        toast(`Đã chuyển sang ${mode === 'hybrid' ? 'Hybrid' : 'Gemini Web'} — hãy bấm "🔑 Mở Chrome đăng nhập Gemini Web" bên dưới để đăng nhập Chrome 1 lần.`, 'error');
      } else if (mode === 'hybrid') {
        toast('🔀 Đã chuyển sang chế độ Hybrid (3D → Antigravity · Dịch/Trend/Motion/AI Video → Gemini Web).');
      } else if (mode === 'gemini_web') {
        toast('🌐 Đã chuyển sang chế độ Gemini Web (0 token Antigravity).');
      } else {
        toast('⚡ Đã chuyển về chế độ Antigravity Agent.');
      }
    }
  });
});

window.addEventListener('studio:llm-config-changed', () => {
  loadOverview().catch(() => {});
});
$('#bridge-state')?.addEventListener('click', () => openAiConnectionSettings());

$('#btn-blind-qa-web')?.addEventListener('click', () => {
  const epId = state.selectedEpisode;
  if (!epId) return;
  const btn = $('#btn-blind-qa-web');
  const resBox = $('#blind-qa-result');
  const opId = `bqa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  withButtonLoading(btn, 'Đang chấm QA bằng Gemini Web…', async () => {
    const task = startGlobalTask({ title: `Blind Director QA (${epId})`, detail: 'Đang gửi ảnh stills_qa.jpg lên Gemini Web…' });
    let stopPoll = pollServerProgress(opId, (pr) => {
      task.update?.({ pct: pr.pct, detail: pr.message });
      if (pr.status !== 'running') { stopPoll?.(); stopPoll = null; }
    });
    try {
      const out = await post(`/api/episodes/${encodeURIComponent(epId)}/blind-qa`, { opId });
      if (out.ok && out.qa && resBox) {
        resBox.hidden = false;
        resBox.dataset.epId = epId;
        const badgeCls = out.qa.verdict === 'PASS' ? 'ok' : 'bad';
        const issuesHtml = (out.qa.issues || []).length
          ? `<ul>${out.qa.issues.map((i) => `<li><strong>[${i.severity}${i.sceneId ? ` · Cảnh ${i.sceneId}` : ''}]</strong> ${i.issue} — <em>Sửa: ${i.fix}</em></li>`).join('')}</ul>`
          : '<p class="hint">Không phát hiện lỗi nghiêm trọng nào.</p>';
        resBox.innerHTML = `<div><span class="badge ${badgeCls}">${out.qa.verdict}</span> <strong>${out.qa.summary}</strong> <span class="hint">(${((out.qa.elapsedMs || 0) / 1000).toFixed(1)}s · Gemini Web)</span></div>${issuesHtml}`;
        toast(`Blind QA xong: ${out.qa.verdict}`);
      } else {
        toast(out.error || 'Chấm QA thất bại.', 'error');
      }
    } finally {
      stopPoll?.();
      task.done();
    }
  });
});

$('#btn-auto-fix-qa')?.addEventListener('click', () => {
  const epId = state.selectedEpisode;
  if (!epId) return;
  const btn = $('#btn-auto-fix-qa');
  const resBox = $('#blind-qa-result');
  const opId = `afqa_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  withButtonLoading(btn, 'Đang tự động Fix QA (0 AGY tok)…', async () => {
    const task = startGlobalTask({ title: `Tự động Fix QA (${epId})`, detail: 'Đang chạy Local Alpha Repair + Gemini Web QA…' });
    let stopPoll = pollServerProgress(opId, (pr) => {
      task.update?.({ pct: pr.pct, detail: pr.message });
      if (pr.status !== 'running') { stopPoll?.(); stopPoll = null; }
    });
    try {
      const out = await post(`/api/episodes/${encodeURIComponent(epId)}/auto-fix-qa`, { opId });
      if (out?.ok) {
        if (resBox) {
          resBox.hidden = false;
          const issueCount = out.qaMetrics?.issueCount ?? 0;
          const badgeCls = out.verdict === 'PASS' && issueCount === 0 ? 'ok' : 'bad';
          resBox.innerHTML = `<div><span class="badge ${badgeCls}">${out.verdict}</span> <strong>${out.summary || 'Đã hoàn tất Auto-Fix QA'}</strong> · <span class="hint">Lỗi 0-tok: ${issueCount} · Alpha sửa: ${out.alphaRepaired || 0}</span></div>`;
        }
        toast(`🛠 Auto-Fix QA xong: ${out.verdict}`, 'ok');
        await loadEpisodes?.();
      } else {
        toast(out?.error || 'Tự động Fix QA thất bại.', 'error');
      }
    } finally {
      stopPoll?.();
      task.done();
    }
  });
});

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
  setupDesktopHooks();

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
  setEngine('threejs-2d3d');
  state.selectedEpisode = state.overview.episodes[0]?.id ?? null;

  const savedUiState = await loadSavedUiState();
  applySavedUiState(savedUiState);

  // Auto-persist any form / filter change on Tab 2 & Tab 3
  const briefFormEl = $('#brief-form');
  if (briefFormEl) {
    briefFormEl.addEventListener('change', () => scheduleSaveUiState());
    briefFormEl.addEventListener('input', () => scheduleSaveUiState());
    briefFormEl.addEventListener('click', (ev) => {
      if (ev.target?.closest?.('button')) setTimeout(() => scheduleSaveUiState(), 0);
    });
  }
  ['#ep-search', '#ep-filter-engine', '#ep-filter-kind', '#ep-filter-lang', '#ep-filter-ypp', '#ep-filter-status', '#ep-filter-reset'].forEach((sel) => {
    const el = $(sel);
    if (!el) return;
    el.addEventListener('change', () => scheduleSaveUiState());
    el.addEventListener('input', () => scheduleSaveUiState());
    if (sel === '#ep-filter-reset') el.addEventListener('click', () => setTimeout(() => scheduleSaveUiState(), 0));
  });

  $('#manage-subtab-library')?.addEventListener('click', () => switchManageSubtab('library'));
  $('#manage-subtab-queue')?.addEventListener('click', () => switchManageSubtab('queue'));
  window.addEventListener('studio:open-queue', (ev) => {
    openQueueSubtab(ev?.detail?.jobId || null);
  });
  window.addEventListener('studio:shadiao-approved', (ev) => {
    const jid = ev?.detail?.jobId || null;
    if (jid) openQueueSubtab(jid);
  });

  initQueueStudio({
    toast,
    onOpenQueueTab: (jobId = null) => openQueueSubtab(jobId),
    onOpenEpisode: (epId, opts = {}) => {
      const openEditor = Boolean(opts?.openEditor || opts?.focusSection);
      const focusSection = opts?.focusSection || '';
      selectTab($('#tab-manage'));
      switchManageSubtab('library');
      if (epId) {
        const afterFocus = () => {
          if (focusSection === 'assets') {
            setTimeout(() => {
              document.getElementById('ep-casting-deck-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 350);
          }
        };
        loadOverview()
          .then(() => {
            focusEpisode(epId, { openEditor });
            afterFocus();
          })
          .catch(() => {
            focusEpisode(epId, { openEditor });
            afterFocus();
          });
      }
    },
    onOpenMonitorSession: (cid) => {
      if (cid) state.telemetry?.pinSession(cid);
      selectTab($('#tab-monitor'));
    },
    onJobsChanged: (snap, episodeStateChanged) => {
      if (state.activeCreateJobId && snap?.jobs) {
        const activeJob = snap.jobs.find((j) => j.id === state.activeCreateJobId);
        if (activeJob) {
          const isDone = activeJob.status === 'done';
          const isReview = activeJob.status === 'awaiting_review';
          const isErr = activeJob.status === 'failed' || activeJob.status === 'stopped' || activeJob.status === 'interrupted';
          const prevDone = isReview ? activeJob.steps[Math.max(0, (activeJob.currentStepIndex || 1) - 1)] : null;
          const rk = prevDone?.reviewKind;
          setBriefReceipt({
            status: isErr ? 'error' : 'ok',
            title: isDone
              ? `✅ Đã tạo xong video "${activeJob.episodeId}" (100%)`
              : isReview
                ? rk === 'content'
                  ? `📝 "${activeJob.episodeId}" xong Bước 1 (Nội dung & Giọng đọc) — chờ bấm Tạo Nhân vật/Bối cảnh`
                  : rk === 'assets'
                    ? `🎭 "${activeJob.episodeId}" xong Bước 2 (Assets & Chiêu thức) — mở duyệt trước khi Render MP4`
                    : `👀 "${activeJob.episodeId}" đã xong Stills QA (${activeJob.overallPct}%) — chờ bấm Tiếp tục`
                : `⚡ Đang tạo "${activeJob.episodeId}" (${activeJob.overallPct}%)`,
            detail: activeJob.error || activeJob.detail || '',
            nextStep: isDone
              ? 'Video hoàn chỉnh (final.mp4 · -14 LUFS) đã sẵn sàng trong Tab Quản lý & Render.'
              : isReview
                ? rk === 'assets'
                  ? 'Mở Tab Quản lý & Render → kéo tới Pre-Render Casting Deck để xem lý do AI Tái dùng/Tạo mới & bấm "✅ Duyệt Assets & Tạo Video".'
                  : 'Vào Tab Tiến trình hoặc mở Tab Quản lý & Render để kiểm tra rồi bấm "▶ Tiếp tục".'
                : 'Cửa sổ Gemini Web tự thu gọn sau khi viết xong kịch bản; Studio đang chạy tiếp các bước còn lại.',
            openQueueJobId: activeJob.id,
            allowNextVideo: true,
          });
        }
      }
      if (episodeStateChanged) {
        loadOverview().then(() => renderEpisodes()).catch(() => {});
      } else if (state.overview?.episodes?.length) {
        // Lightweight refresh of episode queue badges when viewing Tab 3.1
        const managePanel = $('#panel-manage');
        const libView = $('#manage-library-view');
        if (managePanel && !managePanel.hidden && libView && !libView.hidden) {
          document.querySelectorAll('#episode-list .ep-item button').forEach((btn, idx) => {
            const ep = state.overview.episodes.filter(episodeMatchesFilter)[idx];
            if (!ep) return;
            const qj = getEpisodeQueueJob(ep.id);
            const meta = btn.querySelector('.ep-meta');
            if (!meta) return;
            const existing = meta.querySelector('.q-ep-pill');
            if (!qj) {
              existing?.remove();
              return;
            }
            const qLabel =
              qj.status === 'running'
                ? `⚡ ${qj.overallPct}%`
                : qj.status === 'queued'
                  ? '🕒 Chờ'
                  : qj.status === 'awaiting_review'
                    ? '👀 Duyệt'
                    : qj.status === 'failed'
                      ? '⚠ Lỗi'
                      : '⏸ Dừng';
            const qCls = qj.status === 'failed' ? 'bad' : qj.status === 'running' ? 'live' : 'warn';
            if (existing) {
              existing.textContent = qLabel;
              existing.className = `badge q-ep-pill is-${qCls}`;
              existing.dataset.qjobId = qj.id;
            } else {
              const sp = document.createElement('span');
              sp.className = `badge q-ep-pill is-${qCls}`;
              sp.dataset.qjobId = qj.id;
              sp.textContent = qLabel;
              sp.addEventListener('click', (ev) => {
                ev.stopPropagation();
                openQueueSubtab(qj.id);
              });
              meta.append(sp);
            }
          });
        }
      }
    },
  });

  try {
    const { initTrendsTab } = await import('/trends.js');
    state.trends = initTrendsTab({
      toast,
      openImage,
      onFormatsUpdated: async () => {
        await loadOverview();
        renderFormatCards();
      },
      onPinnedSession: (cid) => state.telemetry?.pinSession(cid),
      onSwitchTab: (tabSel) => selectTab($(tabSel)),
      onUseDnaForEpisode: ({ item, dna, isTopicRadar, topicContext, topic, engine, durationSec, customFormatId }) => {
        if (isTopicRadar) {
          state.activeViralDna = null;
          state.activeTopicTrend = topicContext || {
            id: item.id,
            title: item.title,
            platform: item.platform,
            sourceUrl: item.url,
            description: (item.description || '').trim() || undefined,
          };
        } else {
          state.activeViralDna = dna || { id: item.id, sourceTitle: item.title, sourcePlatform: item.platform };
          state.activeTopicTrend = topicContext || null;
        }
        state.selectedFormatId = customFormatId || engine;
        $('#f-engine').value = engine;
        onEngineFieldChange(true);
        suggestId();
        if (topic) $('#f-topic').value = topic;
        if (durationSec) {
          const clamped = Math.min(1200, Math.max(15, Math.round(durationSec)));
          state.targetDurationSec = clamped;
          $('#f-duration').value = String(clamped);
        }
        renderFormatCards();
        renderDnaBanner();
        updateFormDurationEstimate();
        updatePrompt();
        selectTab($('#tab-create'));
        toast(
          isTopicRadar
            ? (state.activeTopicTrend?.summary
                ? 'Đã chuyển Chủ đề nóng + Tóm tắt Gemini (3 ý chính & link gốc) sang Tab Tạo tập mới!'
                : 'Đã chuyển Chủ đề nóng sang Tab Tạo tập mới!')
            : 'Đã chuyển DNA & chủ đề mới sang Tab Tạo tập mới!'
        );
      },
    });
  } catch (err) {
    toast(`Không tải được Trend Radar (/trends.js) — hãy khởi động lại npm run studio: ${err.message}`, 'error');
  }
}

boot().catch((err) => toast(`Không tải được dữ liệu: ${err.message}`, 'error'));
