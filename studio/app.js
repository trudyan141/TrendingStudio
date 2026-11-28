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
  startGlobalTask,
  uploadWithProgress,
  withButtonLoading,
} from '/progress.js';

const $ = (sel, root = document) => root.querySelector(sel);

const STARTERS = {
  auto: ['Bí mật tâm lý giá 99k khiến bạn mua nhiều hơn', 'Vì sao đường băng sân bay không bao giờ thẳng tắp hoàn toàn', 'Cách người Nhật tiết kiệm tiền mà không thấy thiếu thốn'],
  'hyperframes-remotion': ['Vì sao lạm phát làm tiền tiết kiệm mất giá', 'Quy tắc 72: nhân đôi tiền trong 3 giây', 'So sánh lãi suất ngân hàng và trái phiếu'],
  'threejs-2d3d': ['Một nghịch lý thống kê đời thường', 'Câu chuyện hiệu ứng ngược trong kinh doanh', 'Vì sao thiết kế quen thuộc lại tồn tại'],
  'ai-video': ['Thành phố dưới biển sâu sẽ trông như thế nào vào năm 2090', 'Hành trình 1 giọt nước từ đại dương đến đám mây trong 60 giây', 'Nếu Trái Đất ngừng quay trong 5 giây điều gì xảy ra'],
};

const STARTERS_EN = {
  auto: ['Why 99 cents psychology makes you spend more', 'Why airport runways are never perfectly straight', 'The Cobra Effect: when fixing a problem makes it worse'],
  'hyperframes-remotion': ['Why a 2% annual fee eats 40% of your retirement', 'The Rule of 72: double your money in 3 seconds', 'Compound interest vs inflation over 20 years'],
  'threejs-2d3d': ['A counterintuitive everyday statistics paradox', 'Why a tiny design change doubled waiting room satisfaction', 'The unintended consequence that backfired on a whole town'],
  'ai-video': ['What a deep-ocean city could look like in 2090', 'The 60-second journey of one raindrop from ocean to cloud', 'What happens if Earth stops spinning for 5 seconds'],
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
  targetDurationSec: 60,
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
const panels = tabs.map((tEl) => document.querySelector(`[role="tabpanel"][aria-labelledby="${tEl.id}"]`));

function selectTab(tab, focus = false) {
  if (!tab) return;
  tabs.forEach((tEl, i) => {
    const on = tEl === tab;
    tEl.ariaSelected = String(on);
    tEl.toggleAttribute('focusgroupstart', on);
    if (on) { panels[i].hidden = false; panels[i].tabIndex = 0; }
    else { panels[i].hidden = 'until-found'; panels[i].removeAttribute('tabindex'); }
  });
  if (focus) tab.focus();
  if (tab.id === 'tab-manage') renderEpisodes();
  if (tab.id === 'tab-create' && state.engine === 'hyperframes-remotion') refreshFrame();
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
    monitorVideo.src = `/media/output/${sampleEp.id}/final.mp4?t=${sampleEp.mtimeMs}`;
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
    state.targetDurationSec = Math.min(300, Math.max(15, fmt.defaults.targetDurationSec));
    $('#f-duration').value = String(state.targetDurationSec);
  }
  $('#f-engine').value = eng;
  onEngineFieldChange();
  suggestId();
  renderFormatCards();
  renderDnaBanner();
  updateFormDurationEstimate();
  updatePrompt();
}

function setEngine(engine) {
  state.engine = engine;
  $('#motion-picker').hidden = engine !== 'hyperframes-remotion';
  $('#anim-picker').hidden = engine !== 'threejs-2d3d';
  $('#ai-picker').hidden = engine !== 'ai-video';
  if (engine === 'hyperframes-remotion') {
    showMonitor('frame', `${t('previewSamplePrefix')} ${getTemplateInfo()[state.template]?.[0] ?? state.template}`);
  } else if (engine === 'threejs-2d3d') {
    const firstSample = state.overview?.episodes?.find((e) => e.engine === 'threejs-2d3d' && e.hasFinalMp4);
    if (firstSample) {
      monitorVideo.src = `/media/output/${firstSample.id}/final.mp4?t=${firstSample.mtimeMs}`;
      showMonitor('video', firstSample.title);
    } else {
      showMonitor('video', isUiLangEn() ? 'Pick a sample episode to preview' : 'Chọn một tập mẫu để xem lại');
    }
  } else {
    renderAiPreview();
  }
}

function renderDnaBanner() {
  const banner = $('#active-dna-banner');
  if (!banner) return;
  if (!state.activeViralDna && state.selectedFormatId === state.engine) {
    banner.hidden = true;
    banner.replaceChildren();
    return;
  }
  banner.hidden = false;
  banner.replaceChildren();
  const txt = document.createElement('span');
  txt.textContent = state.activeViralDna
    ? `🧬 Đang bám theo DNA Video Hot: "${state.activeViralDna.sourceTitle || state.activeViralDna.id}" (Nội dung mới 100%)`
    : `📌 Đang dùng Dạng Video đã lưu: ${state.selectedFormatId}`;
  const clr = document.createElement('button');
  clr.type = 'button';
  clr.className = 'btn btn-sm';
  clr.textContent = 'Gỡ DNA';
  clr.addEventListener('click', () => {
    state.activeViralDna = null;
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

  const list = $('#anim-samples');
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
    list.innerHTML = `<p class="hint">${isUiLangEn() ? 'No rendered 2D-in-3D episodes yet.' : 'Chưa có tập hoạt hình 3D nào có final.mp4.'}</p>`;
  }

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
  $('#motion-fields').hidden = eng !== 'hyperframes-remotion';
  $('#ai-fields').hidden = eng !== 'ai-video';
  $('#auto-p3-row').hidden = !(state.briefMode === 'auto' && eng === 'ai-video');
  setEngine(eng);
  if (state.selectedFormatId === 'threejs-2d3d' || state.selectedFormatId === 'hyperframes-remotion' || state.selectedFormatId === 'ai-video') {
    state.selectedFormatId = eng;
    renderFormatCards();
  }
  renderStarters();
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

  if (state.briefMode === 'auto') {
    const out = {
      mode: 'auto',
      episodeId: $('#f-id').value.trim(),
      engine,
      customFormatId,
      viralDna,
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
    customFormatId,
    viralDna,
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
  const dnaPart = brief.viralDna
    ? ` DỰA TRÊN DNA VIDEO HOT (${brief.viralDna.id} · "${brief.viralDna.sourceTitle}" — giữ nguyên cấu trúc hook/nhịp cắt nhưng NỘI DUNG MỚI 100%).`
    : brief.customFormatId
      ? ` Áp dụng Dạng Video đã lưu "${brief.customFormatId}" trong workspace/formats/${brief.customFormatId}.json.`
      : '';

  if (brief.mode === 'auto') {
    const engineText = brief.engine === 'threejs-2d3d'
      ? 'Hoạt hình 2D trong cảnh 3D (engine: "threejs-2d3d")'
      : brief.engine === 'ai-video'
        ? `Video AI điện ảnh (engine: "ai-video", provider: "${aiProv}")`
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
    if (brief.engine === 'ai-video') {
      return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule}${dnaPart} Thiết kế mạch chuyện liền mạch kèm 1–3 Master Anchors (ai.anchors) và gán continuityMode (ingredients / chain_last_frame / first_last_frame) cho từng cảnh, viết kịch bản + prompt tiếng Anh chuẩn điện ảnh, qua Audio Gate (audio:preview), chạy "npm run render:ai -- --timeline workspace/output/${id}/timeline.json --dry-run" và "--stills-only" để xuất Google Flow Prompt Pack (flow_prompts.md) / báo giá. Nếu dùng Google Flow credit hãy dừng gửi bảng prompt (kèm Bước 0 ảnh neo) & hướng dẫn nạp vào tab Quản lý & Render trước khi ghép final.mp4 (-14 LUFS).`;
    }
    return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule}${dnaPart} Tự quyết định bảng màu/bối cảnh, mẫu cảnh, dàn nhân vật và ${bgmPart}. Điều phối các subagent (script-architect -> Audio Gate audio:preview -> scene-builder -> --stills-only + Blind director-qa -> pipeline-runner Render MP4 + Master -14 LUFS), cập nhật workspace/STUDIO_MEMORY.md rồi báo cáo kết quả kèm file final.mp4.`;
  }
  if (brief.engine === 'ai-video') {
    return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json rồi làm tập ${id} (Video AI điện ảnh, provider "${aiProv}", mục tiêu ${dur} giây, ${minW}–${maxW} từ). ${langRule}${dnaPart} Viết script.json có ai.anchors (1–3 ảnh neo đồng nhất) + continuityMode cho từng cảnh + aiShot.prompt tiếng Anh, chạy audio:preview + render:ai --dry-run + --stills-only rồi gửi tao duyệt prompt & chi phí/credit trước khi tạo clip.`;
  }
  return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json rồi làm tập ${id} (thời lượng mục tiêu ${dur} giây, khoảng ${minW}–${maxW} từ, ghi targetDurationSec=${dur} vào script.json). ${langRule}${dnaPart} Viết kịch bản, qua Audio Gate (audio:preview) và gửi tao duyệt trước khi dựng.`;
}

function updateFormDurationEstimate() {
  const val = Number($('#f-duration').value);
  syncDurationButtons('#form-dur-row', val);
  $('#form-dur-estimate').textContent = Number.isFinite(val) && val >= 15 && val <= 300
    ? durationEstimateText(val, $('#f-engine').value)
    : 'Nhập số từ 15 đến 300 giây để xem ước lượng từ và cảnh.';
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
    withButtonLoading($('#send-ag'), 'Đang gửi Antigravity…', async () => {
      const task = startGlobalTask({ title: 'Đang gửi brief sang Antigravity', detail: brief.episodeId || 'new episode', indeterminate: true });
      try {
        const r = await post('/api/antigravity/start', brief);
        if (r.ok) {
          if (r.conversationId) state.telemetry?.pinSession(r.conversationId);
          setBriefReceipt({
            status: 'ok',
            title: '✅ Đã gửi sang Antigravity',
            detail: `Phiên: ${r.conversationId ? r.conversationId.slice(0, 12) : 'Đã khởi tạo'}`,
            nextStep: 'Chuyển sang Tab "Agent & Token Live" để theo dõi tiến độ từng Subagent.',
            openMonitor: true,
          });
          selectTab($('#tab-monitor'));
          toast(`Đã mở cuộc trò chuyện mới trong Antigravity${r.conversationId ? ` (${r.conversationId.slice(0, 8)})` : ''} — đang theo dõi trực tiếp.`);
        } else {
          const ok = await copyText(r.promptText);
          setBriefReceipt({
            status: 'error',
            title: '⚠ Chưa gọi được cầu nối Antigravity',
            detail: `${r.reason ?? 'Đang chạy ngoài IDE.'}${ok ? ' (Đã tự sao chép lệnh vào clipboard)' : ''}`,
            nextStep: ok ? 'Mở chat Antigravity và dán (Cmd+V) lệnh vừa sao chép.' : 'Sao chép lệnh trong khung bên dưới.',
          });
          toast(`${r.reason ?? 'Chưa gửi được.'}${ok ? ' Lệnh đã được sao chép.' : ''}`, 'error');
        }
      } finally {
        task.done();
      }
    });
  });
}

function setBriefReceipt({ status = 'ok', title, detail, nextStep, openMonitor = false }) {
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
  if (openMonitor) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm';
    btn.textContent = 'Mở Tab Agent & Token Live →';
    btn.addEventListener('click', () => selectTab($('#tab-monitor')));
    card.append(btn);
  }
  box.append(card);
}

/* ---------- Tab 3: Guided 5-Step Stepper & Render ---------- */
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
      toast(`Còn thiếu ${est.missingShots}/${est.totalShots} clip từ Google Flow. Hãy gán clip ở bên dưới hoặc bấm "Dựng nháp Mock".`, 'error');
      return;
    }
  }
  runAction(ep.id, action, label);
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
  const stepperList = $('#stepper-list');
  const advBox = $('#pipeline-advanced');
  const revealBtn = $('#ep-reveal-btn');

  thumbs.replaceChildren();
  stepperList.replaceChildren();
  advBox.replaceChildren();

  if (!e) {
    $('#h-stage').textContent = t('hStageDefault');
    $('#stepper-panel').hidden = true;
    $('#ai-workbench').hidden = true;
    revealBtn.hidden = true;
    video.hidden = true; audio.hidden = true;
    return;
  }

  $('#stepper-panel').hidden = false;
  revealBtn.hidden = false;
  revealBtn.onclick = () => withButtonLoading(revealBtn, 'Đang mở…', () => post(`/api/episodes/${encodeURIComponent(e.id)}/reveal`, {}));
  $('#h-stage').textContent = `${e.id} · ${e.title}`;

  const bust = `?t=${e.mtimeMs}`;
  const base = `/media/output/${e.id}`;
  const vSrc = e.hasFinalMp4 ? `${base}/final.mp4${bust}` : e.hasVideoRaw ? `${base}/video_raw.mp4${bust}` : '';
  if (vSrc) { if (!video.src.endsWith(vSrc)) video.src = vSrc; video.hidden = false; } else { video.removeAttribute('src'); video.hidden = true; }
  if (e.hasAudioPreview) { audio.src = `${base}/audio_mastered.mp3${bust}`; audio.hidden = false; } else { audio.removeAttribute('src'); audio.hidden = true; }

  const isUiEn = isUiLangEn();
  [['hasStillsQa', 'stills_qa.jpg', isUiEn ? 'Stills QA' : 'Ảnh QA'], ['hasQaGrid', 'qa_grid.jpg', isUiEn ? 'QA Grid' : 'Lưới khung hình'], ['hasCharSheet', 'bang_nhan_vat.png', isUiEn ? 'Character Sheet' : 'Bảng nhân vật']].forEach(([flag, file, label]) => {
    if (!e[flag]) return;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn';
    b.textContent = label;
    b.addEventListener('click', () => openImage(`${base}/${file}${bust}`, `${e.id}: ${label}`));
    thumbs.append(b);
  });

  // Render 5-Step Guided Stepper
  const steps = buildStepperSteps(e);
  const doneCount = steps.filter((s) => s.done).length;
  $('#stepper-summary').textContent = isUiEn
    ? `${doneCount}/5 steps completed · Format: ${getEngineLabel(e.engine)}`
    : `Hoàn tất ${doneCount}/5 bước · Dạng: ${getEngineLabel(e.engine)}`;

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
    btn.textContent = step.btnLabel;
    btn.dataset.action = step.action;
    btn.addEventListener('click', () => triggerEpisodeAction(e, step.action, step.btnLabel));
    actions.append(btn);

    li.append(info, actions);
    stepperList.append(li);
  });

  // Secondary / Advanced buttons tucked neatly inside <details>
  const advActions = [
    ['remux:check', isUiEn ? 'Check Audio Drift' : 'Kiểm tra độ lệch audio'],
    ['remux', isUiEn ? 'Fast Audio Remux (3s)' : 'Ghép lại audio nhanh (3s)'],
  ];
  if (e.engine === 'ai-video') {
    advActions.unshift(['dry-run', isUiEn ? 'Cost / Flow Pack' : 'Báo giá / Flow Pack']);
  }
  advActions.forEach(([action, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-sm';
    b.textContent = label;
    b.dataset.action = action;
    b.addEventListener('click', () => triggerEpisodeAction(e, action, label));
    advBox.append(b);
  });

  loadAiWorkbench(e.id).catch(() => {});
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

async function runAction(episodeId, action, label, extra = {}) {
  const jobStartTime = Date.now();
  const task = startGlobalTask({ title: `Đang chạy: ${label}`, detail: episodeId, indeterminate: true });
  activeJobTask?.done();
  activeJobTask = task;

  const resultBox = $('#job-result-card');
  if (resultBox) { resultBox.hidden = true; resultBox.replaceChildren(); }

  const r = await post('/api/run', { episodeId, action, ...extra });
  if (!r.ok) {
    task.fail();
    activeJobTask = null;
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
  document.querySelectorAll('#stepper-panel button, #ai-workbench button').forEach((b) => {
    b.disabled = true;
    if (b.dataset.action === action) b.classList.add('is-loading');
  });

  const slot = $('#job-progress-card');
  if (slot) {
    activeJobSlotProg?.remove();
    slot.replaceChildren();
    slot.hidden = false;
    activeJobSlotProg = createInlineProgress({
      title: `Đang chạy: ${label}`,
      detail: r.command,
      pct: null,
      indeterminate: true,
    });
    slot.append(activeJobSlotProg.el);
  }
  task.update({ detail: r.command });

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

    const parsed = parseJobProgress(j.output);
    const liveDetail = parsed.lastLine || j.command;
    if (activeJobSlotProg) {
      activeJobSlotProg.update({
        detail: liveDetail,
        pct: parsed.pct,
        indeterminate: parsed.pct == null,
      });
    }
    task.update({
      detail: liveDetail,
      pct: parsed.pct,
      indeterminate: parsed.pct == null,
    });

    if (j.status !== 'running') {
      clearInterval(state.jobTimer);
      activeJobSlotProg?.remove();
      activeJobSlotProg = null;
      if (slot) slot.hidden = true;
      task.done();
      activeJobTask = null;
      document.querySelectorAll('#stepper-panel button, #ai-workbench button').forEach((b) => b.classList.remove('is-loading'));
      const logDet = $('#log-collapse');
      if (logDet && j.status !== 'done') logDet.open = true;
      toast(j.status === 'done' ? `Xong: ${label}` : `Lỗi khi chạy: ${label} (mã ${j.exitCode})`, j.status === 'done' ? 'ok' : 'error');
      await loadOverview();
      renderEpisodes();
      renderJobResultCard({
        ok: j.status === 'done',
        episodeId,
        label,
        elapsedSec: Math.max(1, Math.round((Date.now() - jobStartTime) / 1000)),
        output: j.output,
        exitCode: j.exitCode,
      });
      state.telemetry?.refreshNow();
    }
  }, 1000);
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
      onUseDnaForEpisode: ({ item, dna, topic, engine, durationSec, customFormatId }) => {
        state.activeViralDna = dna || { id: item.id, sourceTitle: item.title, sourcePlatform: item.platform };
        state.selectedFormatId = customFormatId || engine;
        $('#f-engine').value = engine;
        onEngineFieldChange();
        suggestId();
        if (topic) $('#f-topic').value = topic;
        if (durationSec) {
          const clamped = Math.min(300, Math.max(15, Math.round(durationSec)));
          state.targetDurationSec = clamped;
          $('#f-duration').value = String(clamped);
        }
        renderFormatCards();
        renderDnaBanner();
        updateFormDurationEstimate();
        updatePrompt();
        selectTab($('#tab-create'));
        toast('Đã chuyển DNA & chủ đề mới sang Tab Tạo tập mới!');
      },
    });
  } catch (err) {
    toast(`Không tải được Trend Radar (/trends.js) — hãy khởi động lại npm run studio: ${err.message}`, 'error');
  }
}

boot().catch((err) => toast(`Không tải được dữ liệu: ${err.message}`, 'error'));
