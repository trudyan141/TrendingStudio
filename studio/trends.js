import { getUiLang, onUiLangChange, getTrendMetricGuides } from '/i18n.js';
import { createInlineProgress, pollServerProgress, startGlobalTask, withButtonLoading } from '/progress.js';

const $ = (sel, root = document) => root.querySelector(sel);

function fmtCompact(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return String(v);
}

function fmtAge(hours) {
  const h = Number(hours || 0);
  const en = getUiLang() === 'en';
  if (h < 24) return en ? `${Math.round(h)}h` : `${Math.round(h)}g`;
  const d = Math.round(h / 24);
  return en ? `${d}d` : `${d} ngày`;
}

function platformLabel(id) {
  const map = {
    youtube: 'YouTube Shorts',
    youtube_long: 'YouTube Dài',
    tiktok: 'TikTok',
    bilibili: 'Bilibili',
    douyin: 'Douyin',
    facebook: 'Facebook / Reels',
    reddit: 'Reddit',
    google_trends: 'Google Trends',
    hackernews: 'Hacker News',
    weibo: 'Weibo',
    zhihu: 'Zhihu',
    toutiao: 'Toutiao',
    baidu: 'Baidu',
    v2ex: 'V2EX',
    instagram: 'Instagram',
    x: 'X',
    other: 'Web',
  };
  return map[id] || id;
}

const PLATFORM_BASELINES = {
  youtube: '25K',
  youtube_long: '35K',
  tiktok: '40K',
  bilibili: '45K',
  douyin: '50K',
  facebook: '35K',
  reddit: '5K',
  google_trends: '200',
  hackernews: '20K',
  weibo: '60K',
  zhihu: '20K',
  toutiao: '60K',
  baidu: '50K',
  v2ex: '15K',
  instagram: '35K',
  x: '25K',
  other: '25K',
};

const ownedExpandedTriggers = new WeakSet();
let tooltipRuntimeBooted = false;
let tooltipFallbackInterestReady = false;

function getAccessibleNameText(el) {
  const labelledBy = el.getAttribute('aria-labelledby');
  if (labelledBy) {
    const joined = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? '')
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (joined) return joined;
  }
  const ariaLabel = el.getAttribute('aria-label');
  if (ariaLabel && ariaLabel.trim()) return ariaLabel.replace(/\s+/g, ' ').trim();
  const text = [...el.childNodes]
    .map((n) => (n.nodeType === Node.ELEMENT_NODE && n.tagName === 'IMG' ? n.getAttribute('alt') || '' : n.textContent || ''))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text) return text;
  return (el.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
}

function wireHintPopovers(root = document) {
  const triggers = root.querySelectorAll('[interestfor]');
  for (const trigger of triggers) {
    const hintId = trigger.getAttribute('interestfor');
    if (!hintId) continue;
    const hint = document.getElementById(hintId);
    if (!hint) continue;
    const isHint = hint.getAttribute('popover') === 'hint' || hint.dataset.hintPopover === 'true';
    if (!isHint) continue;

    const hintText = (hint.textContent || '').replace(/\s+/g, ' ').trim();
    const triggerName = getAccessibleNameText(trigger);
    if (hintText && triggerName && hintText === triggerName) continue;

    if (!hint.hasAttribute('role')) hint.setAttribute('role', 'tooltip');

    if (!triggerName) {
      if (!trigger.hasAttribute('aria-labelledby')) trigger.setAttribute('aria-labelledby', hintId);
      continue;
    }

    const opensOnActivate =
      trigger.getAttribute('popovertarget') === hintId || trigger.getAttribute('commandfor') === hintId;
    if (opensOnActivate) {
      if (!trigger.hasAttribute('aria-expanded')) {
        trigger.setAttribute('aria-expanded', String(hint.matches(':popover-open')));
        ownedExpandedTriggers.add(trigger);
      }
    } else if (!trigger.hasAttribute('aria-describedby')) {
      trigger.setAttribute('aria-describedby', hintId);
    }
  }
}

function placeTooltipFallback(hint, trigger) {
  if (!hint || !trigger) return;
  if (typeof CSS !== 'undefined' && CSS.supports?.('position-area: block-start')) return;

  const rect = trigger.getBoundingClientRect();
  hint.classList.add('is-js-placed');
  hint.style.left = '0px';
  hint.style.top = '0px';
  const tipRect = hint.getBoundingClientRect();
  const pad = 10;
  let top = rect.top - tipRect.height - 6;
  let flipBottom = false;
  if (top < pad) {
    top = rect.bottom + 6;
    flipBottom = true;
  }
  let left = rect.left + rect.width / 2 - tipRect.width / 2;
  left = Math.max(pad, Math.min(window.innerWidth - tipRect.width - pad, left));
  hint.style.left = `${Math.round(left)}px`;
  hint.style.top = `${Math.round(top)}px`;
  if (flipBottom) hint.dataset.flip = 'bottom';
  else delete hint.dataset.flip;
}

function attachLocalInterestFallback() {
  if (tooltipFallbackInterestReady) return;
  tooltipFallbackInterestReady = true;

  let activeTrigger = null;
  let activeHint = null;
  let openTimer = null;
  let closeTimer = null;

  const clearTimers = () => {
    clearTimeout(openTimer);
    clearTimeout(closeTimer);
  };

  const closeActive = () => {
    clearTimers();
    if (activeTrigger) activeTrigger.classList.remove('interest-source');
    if (activeHint) {
      activeHint.classList.remove('interest-target');
      try {
        if (activeHint.matches(':popover-open')) activeHint.hidePopover();
      } catch {}
    }
    activeTrigger = null;
    activeHint = null;
  };

  const scheduleClose = () => {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(closeActive, 140);
  };

  const showFor = (trigger) => {
    const id = trigger.getAttribute('interestfor');
    const hint = id ? document.getElementById(id) : null;
    if (!hint) return;
    if (activeHint && activeHint !== hint) {
      try {
        if (activeHint.matches(':popover-open')) activeHint.hidePopover();
      } catch {}
      activeTrigger?.classList.remove('interest-source');
      activeHint.classList.remove('interest-target');
    }
    activeTrigger = trigger;
    activeHint = hint;
    hint._tipTrigger = trigger;
    trigger.classList.add('interest-source');
    hint.classList.add('interest-target');
    try {
      if (!hint.matches(':popover-open')) hint.showPopover({ source: trigger });
    } catch {
      try {
        if (!hint.matches(':popover-open')) hint.showPopover();
      } catch {}
    }
  };

  document.addEventListener('pointerover', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const tip = target.closest('.metric-tip');
    if (tip && tip === activeHint) {
      clearTimeout(closeTimer);
      return;
    }
    const trigger = target.closest('[interestfor]');
    if (!trigger) return;
    clearTimers();
    const delay = activeHint ? 0 : 160;
    openTimer = setTimeout(() => showFor(trigger), delay);
  });

  document.addEventListener('pointerout', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    if (!target) return;
    const related = e.relatedTarget instanceof Element ? e.relatedTarget : null;
    if (related && (related.closest('[interestfor]') === activeTrigger || related.closest('.metric-tip') === activeHint)) {
      return;
    }
    if (target.closest('[interestfor]') || target.closest('.metric-tip')) {
      scheduleClose();
    }
  });

  document.addEventListener('focusin', (e) => {
    const target = e.target instanceof Element ? e.target : null;
    const trigger = target?.closest?.('[interestfor]');
    if (!trigger) return;
    clearTimers();
    showFor(trigger);
  });

  document.addEventListener('focusout', (e) => {
    const related = e.relatedTarget instanceof Element ? e.relatedTarget : null;
    if (related && (related.closest('[interestfor]') === activeTrigger || related.closest('.metric-tip') === activeHint)) {
      return;
    }
    if (e.target instanceof Element && e.target.closest('[interestfor]')) {
      scheduleClose();
    }
  });
}

async function bootTooltipSystem() {
  if (tooltipRuntimeBooted) return;
  tooltipRuntimeBooted = true;

  // Fallback for Safari/browsers where popover="hint" degrades to "manual"
  if (Object.hasOwn(HTMLElement.prototype, 'popover')) {
    const probe = document.createElement('div');
    probe.popover = 'hint';
    if (probe.popover !== 'hint') {
      document.addEventListener(
        'beforetoggle',
        (ev) => {
          const target = ev.target;
          if (!(target instanceof HTMLElement)) return;
          const isToggletip =
            target.getAttribute('popover') === 'hint' &&
            Boolean(document.querySelector(`[popovertarget="${CSS.escape(target.id)}"]`));
          if (ev.newState === 'open' && isToggletip) {
            target.dataset.hintPopover = 'true';
            target.popover = 'auto';
          }
        },
        true
      );
    }
  }

  // Sync aria-expanded from popover toggle state + position fallback for browsers without anchor positioning
  document.addEventListener(
    'toggle',
    (ev) => {
      const target = ev.target;
      if (!(target instanceof HTMLElement) || !target.id) return;
      const isOpen = ev.newState === 'open';
      const triggers = document.querySelectorAll(`[interestfor="${CSS.escape(target.id)}"]`);
      let fallbackTrigger = target._tipTrigger || null;
      for (const trigger of triggers) {
        if (!fallbackTrigger) fallbackTrigger = trigger;
        if (ownedExpandedTriggers.has(trigger)) {
          trigger.setAttribute('aria-expanded', String(isOpen));
        }
      }
      if (isOpen && target.classList.contains('metric-tip')) {
        const activeTrigger =
          document.activeElement?.getAttribute?.('interestfor') === target.id
            ? document.activeElement
            : fallbackTrigger;
        placeTooltipFallback(target, activeTrigger);
      } else if (!isOpen) {
        target.classList.remove('is-js-placed');
        delete target.dataset.flip;
      }
    },
    true
  );

  // Track click trigger for JS fallback positioning when CSS Anchor Positioning isn't supported
  document.addEventListener(
    'click',
    (ev) => {
      const btn = ev.target instanceof Element ? ev.target.closest('[popovertarget]') : null;
      if (!btn) return;
      const id = btn.getAttribute('popovertarget');
      const tip = id ? document.getElementById(id) : null;
      if (tip) tip._tipTrigger = btn;
    },
    true
  );

  wireHintPopovers(document);

  if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
    try {
      await import('https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js');
    } catch {
      // Offline / CSP fallback: keep going cleanly
    }
  }

  if (!('interestForElement' in HTMLButtonElement.prototype)) {
    try {
      await import('https://unpkg.com/interestfor@latest');
    } catch {
      attachLocalInterestFallback();
    }
    if (!('interestForElement' in HTMLButtonElement.prototype)) {
      attachLocalInterestFallback();
    }
  }
}

function fillMetricTipContent(tipEl, guide, liveLine = '') {
  const inner = tipEl.querySelector('.metric-tip-inner') || tipEl;
  inner.replaceChildren();
  const titleEl = document.createElement('strong');
  titleEl.className = 'metric-tip-title';
  titleEl.textContent = guide.title;
  const pDesc = document.createElement('p');
  pDesc.textContent = guide.summary;
  inner.append(titleEl, pDesc);
  if (liveLine) {
    const pLive = document.createElement('p');
    pLive.className = 'metric-tip-live';
    pLive.textContent = liveLine;
    inner.append(pLive);
  }
}

function createMetricToggletip(tipId, guide, liveLine = '') {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'tip-btn';
  btn.textContent = '?';
  btn.setAttribute('interestfor', tipId);
  btn.setAttribute('popovertarget', tipId);
  btn.setAttribute('popovertargetaction', 'show');
  btn.setAttribute('aria-label', guide.ariaLabel);

  const tip = document.createElement('div');
  tip.id = tipId;
  tip.className = 'metric-tip';
  tip.setAttribute('popover', 'hint');
  const inner = document.createElement('div');
  inner.className = 'metric-tip-inner';
  tip.append(inner);
  fillMetricTipContent(tip, guide, liveLine);

  return { btn, tip };
}

export function initTrendsTab({ toast, openImage, onFormatsUpdated, onUseDnaForEpisode, onPinnedSession, onSwitchTab }) {
  const st = {
    providers: [],
    selectedPlatforms: new Set(['youtube', 'bilibili', 'tiktok', 'douyin', 'reddit', 'google_trends']),
    filter: {
      query: '',
      region: 'all',
      timeRange: 'all',
      durationBucket: 'all',
      studioReady: 'all',
      monetization: 'all',
      minOutlier: 0,
      sortBy: 'hotScore',
      sortDir: 'desc',
      page: 1,
      pageSize: 20,
    },
    scanResult: null,
    selectedItemId: null,
    inspected: null,
    inspecting: null,
    activeInspectProg: null,
    stepFeedback: {},
    translations: {},
    topicSummaries: {}, // `${lang}:${itemId}` -> TopicSummaryEntry
    selectedTopicIdx: 0,
    customTopicText: '',
    lastDnaPrompt: '',
  };

  async function ensureItemTranslation(item) {
    if (!item) return;
    const lang = getUiLang() === 'en' ? 'en' : 'vi';
    const key = `${lang}:${item.id}`;
    if (st.translations[key]) return;
    st.translations[key] = { loading: true, targetLang: lang };
    try {
      const res = await postJson('/api/trends/translate', {
        title: item.title || '',
        description: item.description || '',
        targetLang: lang,
      });
      if (res.ok) {
        st.translations[key] = res;
        if (st.selectedItemId === item.id) renderInspector();
      } else {
        delete st.translations[key];
      }
    } catch {
      delete st.translations[key];
    }
  }

  function getStepFeedback(id) {
    if (!id) return {};
    return st.stepFeedback[id] || {};
  }

  function setStepFeedback(id, stepKey, data) {
    if (!id) return;
    if (!st.stepFeedback[id]) st.stepFeedback[id] = {};
    if (data == null) delete st.stepFeedback[id][stepKey];
    else st.stepFeedback[id][stepKey] = { ...data, at: Date.now() };
  }

  async function postJson(url, body) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    return r.json();
  }

  function renderPlatformChips() {
    const priBox = $('#trend-platforms-priority');
    const extBox = $('#trend-platforms-extended');
    if (!priBox || !extBox) return;
    priBox.replaceChildren();
    extBox.replaceChildren();

    const counts = st.scanResult?.platformCounts ?? {};
    for (const p of st.providers) {
      if (p.kind === 'inspector_only') continue;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'plat-chip';
      btn.dataset.platform = p.id;
      const active = st.selectedPlatforms.has(p.id);
      btn.setAttribute('aria-pressed', String(active));
      const cnt = counts[p.id] ? ` (${counts[p.id]})` : '';
      btn.textContent = `${p.name}${cnt}`;
      btn.title = p.note;
      btn.addEventListener('click', () => {
        if (st.selectedPlatforms.has(p.id)) st.selectedPlatforms.delete(p.id);
        else st.selectedPlatforms.add(p.id);
        st.filter.page = 1;
        renderPlatformChips();
        refreshCachedList();
      });
      (p.tier === 'priority' ? priBox : extBox).append(btn);
    }
  }

  function buildListQuery() {
    const qs = new URLSearchParams();
    if (st.selectedPlatforms.size > 0) {
      qs.set('platforms', [...st.selectedPlatforms].join(','));
    }
    if (st.filter.query) qs.set('q', st.filter.query);
    if (st.filter.region !== 'all') qs.set('region', st.filter.region);
    if (st.filter.timeRange !== 'all') qs.set('timeRange', st.filter.timeRange);
    if (st.filter.durationBucket !== 'all') qs.set('duration', st.filter.durationBucket);
    if (st.filter.studioReady !== 'all') qs.set('studioReady', st.filter.studioReady);
    if (st.filter.monetization !== 'all') qs.set('monetization', st.filter.monetization);
    if (st.filter.minOutlier > 0) qs.set('minOutlier', String(st.filter.minOutlier));
    qs.set('sortBy', st.filter.sortBy);
    qs.set('sortDir', st.filter.sortDir);
    qs.set('page', String(st.filter.page));
    qs.set('pageSize', String(st.filter.pageSize));
    return qs.toString();
  }

  async function refreshCachedList() {
    const res = await fetch(`/api/trends/list?${buildListQuery()}`).then((r) => r.json());
    if (res.ok) {
      st.scanResult = res;
      renderPlatformChips();
      renderStatusStrip();
      renderTable();
      renderPagination();
    }
  }

  async function runScan(forceRefresh = true) {
    const btn = $('#trend-scan-btn');
    const urlBtn = $('#trend-url-btn');
    const slot = $('#trend-toolbar-progress');
    const en = getUiLang() === 'en';
    const prevTxt = btn.textContent;
    const prevUrlDisabled = urlBtn ? urlBtn.disabled : false;
    const opId = `scan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    btn.disabled = true;
    btn.classList.add('is-loading');
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = en ? 'Scanning…' : 'Đang quét…';
    if (urlBtn) urlBtn.disabled = true;

    const initTitle = en ? 'Scanning multi-platform trends' : 'Đang quét Trend đa nền tảng';
    const initDetail = en ? 'Contacting enabled providers (0 tokens)…' : 'Đang lấy dữ liệu từ các nền tảng (0 tokens)…';
    const task = startGlobalTask({ title: initTitle, detail: initDetail, pct: 5, indeterminate: false });
    let inlineProg = null;
    if (slot) {
      slot.replaceChildren();
      slot.hidden = false;
      inlineProg = createInlineProgress({ title: initTitle, detail: initDetail, pct: 5, indeterminate: false });
      slot.append(inlineProg.el);
    }

    const stopPoll = pollServerProgress(opId, (p) => {
      task.update({ pct: p.pct, detail: p.message, indeterminate: false });
      inlineProg?.update({ pct: p.pct, detail: p.message, indeterminate: false });
    });

    try {
      const platforms = [...st.selectedPlatforms];
      const res = await postJson('/api/trends/scan', {
        opId,
        forceRefresh,
        limitPerPlatform: 14,
        filter: {
          ...st.filter,
          platforms: platforms.length > 0 ? platforms : undefined,
        },
      });
      if (!res.ok) {
        toast(res.error || 'Quét trend thất bại', 'error');
        return;
      }
      st.scanResult = res;
      renderPlatformChips();
      renderStatusStrip();
      renderTable();
      renderPagination();
      if (res.items.length > 0 && !st.selectedItemId) {
        selectItem(res.items[0].id);
      } else if (st.selectedItemId) {
        renderInspector();
      }
      toast(en ? `Found ${res.total} trending items (0 tokens).` : `Đã quét được ${res.total} video/chủ đề hot (0 tokens).`);
    } catch (err) {
      toast(`Lỗi quét trend: ${err.message}`, 'error');
    } finally {
      stopPoll();
      inlineProg?.remove();
      if (slot) slot.hidden = true;
      task.done();
      btn.classList.remove('is-loading');
      btn.removeAttribute('aria-busy');
      btn.disabled = false;
      btn.textContent = prevTxt || (en ? 'Scan Trends (0 Token)' : 'Quét Trend (0 Token)');
      if (urlBtn) urlBtn.disabled = prevUrlDisabled;
    }
  }

  async function inspectUrl(url, itemId, triggerBtn = null) {
    const en = getUiLang() === 'en';
    const urlBtn = $('#trend-url-btn');
    const scanBtn = $('#trend-scan-btn');
    const slot = $('#trend-toolbar-progress');
    const opId = `insp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const prevUrlTxt = urlBtn?.textContent;
    const prevScanDisabled = scanBtn ? scanBtn.disabled : false;

    if (urlBtn) {
      urlBtn.disabled = true;
      urlBtn.classList.add('is-loading');
      urlBtn.setAttribute('aria-busy', 'true');
      urlBtn.textContent = en ? 'Extracting…' : 'Đang bóc tách…';
    }
    if (scanBtn) scanBtn.disabled = true;
    if (triggerBtn && triggerBtn !== urlBtn) {
      triggerBtn.disabled = true;
      triggerBtn.classList.add('is-loading');
      triggerBtn.setAttribute('aria-busy', 'true');
      triggerBtn.textContent = en ? 'Extracting…' : 'Đang bóc tách…';
    }

    const initDetail = en ? 'Starting yt-dlp + ffmpeg + faster-whisper…' : 'Đang khởi chạy yt-dlp + ffmpeg + faster-whisper…';
    st.inspecting = {
      itemId: itemId || null,
      url,
      pct: 5,
      detail: initDetail,
    };

    const taskTitle = en ? 'Downloading & extracting video (0 tokens)' : 'Đang tải & bóc tách video (0 Token)';
    const task = startGlobalTask({ title: taskTitle, detail: initDetail, pct: 5, indeterminate: false });
    let toolbarProg = null;
    if (!itemId && slot) {
      slot.replaceChildren();
      slot.hidden = false;
      toolbarProg = createInlineProgress({ title: taskTitle, detail: initDetail, pct: 5, indeterminate: false });
      slot.append(toolbarProg.el);
    }

    if (itemId && itemId === st.selectedItemId) {
      renderInspector();
    }

    const stopPoll = pollServerProgress(opId, (p) => {
      if (st.inspecting) {
        st.inspecting.pct = p.pct;
        st.inspecting.detail = p.message;
      }
      task.update({ pct: p.pct, detail: p.message, indeterminate: false });
      toolbarProg?.update({ pct: p.pct, detail: p.message, indeterminate: false });
      st.activeInspectProg?.update({ pct: p.pct, detail: p.message, indeterminate: false });
    });

    const fbTargetId = itemId || st.selectedItemId || '__url__';
    setStepFeedback(fbTargetId, 'step1', null);
    toast(en ? 'Downloading & extracting transcript + 4x4 grid (0 tokens)…' : 'Đang tải & bóc tách transcript + lưới 4x4 (0 tokens)…');
    try {
      const res = await postJson('/api/trends/inspect', { opId, url, itemId });
      if (!res.ok) {
        const errMsg = res.error || 'Không bóc tách được video này';
        setStepFeedback(fbTargetId, 'step1', { status: 'error', message: errMsg });
        toast(errMsg, 'error');
        return;
      }
      st.selectedItemId = res.item.id;
      st.inspected = {
        inspection: res.inspection,
        dna: res.dna,
        hasGrid: Boolean(res.gridUrl),
        gridUrl: res.gridUrl,
        outDirRel: res.outDirRel,
      };
      setStepFeedback(res.item.id, 'step1', {
        status: 'ok',
        message: en ? 'Extraction complete (0 Token)' : 'Bóc tách hoàn tất (0 Token)',
      });
      await refreshCachedList();
      toast(en ? 'Inspection done (0 tokens)! Ready for DNA analysis.' : 'Đã bóc tách thô xong (0 tokens)! Có thể bấm Phân tích DNA.');
    } catch (err) {
      const errMsg = `Lỗi bóc tách: ${err.message}`;
      setStepFeedback(fbTargetId, 'step1', { status: 'error', message: errMsg });
      toast(errMsg, 'error');
    } finally {
      stopPoll();
      st.inspecting = null;
      st.activeInspectProg?.remove();
      st.activeInspectProg = null;
      toolbarProg?.remove();
      if (slot && !slot.children.length) slot.hidden = true;
      task.done();
      if (urlBtn) {
        urlBtn.classList.remove('is-loading');
        urlBtn.removeAttribute('aria-busy');
        urlBtn.disabled = false;
        urlBtn.textContent = prevUrlTxt || (en ? 'Inspect URL (0 Token)' : 'Kiểm tra link (0 Token)');
      }
      if (scanBtn) scanBtn.disabled = prevScanDisabled;
      renderInspector();
    }
  }

  function renderStatusStrip() {
    const strip = $('#trend-status-strip');
    if (!strip || !st.scanResult) return;
    strip.replaceChildren();
    const en = getUiLang() === 'en';

    const metaSpan = document.createElement('span');
    metaSpan.className = 'hint';
    metaSpan.style.margin = '0';
    if (!st.scanResult.scannedAt) {
      metaSpan.textContent = en
        ? 'No cached scan yet — click "Scan Trends (0 Token)" or paste any video URL above.'
        : 'Chưa có dữ liệu quét — bấm "Quét Trend (0 Token)" hoặc dán link video bất kỳ ở trên.';
      strip.append(metaSpan);
      return;
    }

    const dt = new Date(st.scanResult.scannedAt);
    const hm = `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
    metaSpan.textContent = en
      ? `${st.scanResult.total} matching items · Scanned ${hm} ${st.scanResult.fromCache ? '(cached)' : '(fresh)'}`
      : `${st.scanResult.total} kết quả khớp bộ lọc · Quét lúc ${hm} ${st.scanResult.fromCache ? '(cache)' : '(mới)'}`;
    strip.append(metaSpan);

    for (const s of st.scanResult.providerStatuses ?? []) {
      if (s.ok) {
        const pill = document.createElement('span');
        pill.className = 'badge ok';
        pill.textContent = `${platformLabel(s.platform)}: ${s.count}`;
        if (s.source) pill.title = s.source;
        strip.append(pill);
      } else {
        const pillBtn = document.createElement('button');
        pillBtn.type = 'button';
        pillBtn.className = 'badge bad badge-btn';
        pillBtn.textContent = `${platformLabel(s.platform)}: 0 ⚙`;
        pillBtn.title = s.error || (en ? 'Click for details & source settings' : 'Bấm để xem lý do & mở Cài đặt nguồn');
        pillBtn.addEventListener('click', () => {
          toast(`${platformLabel(s.platform)}: ${s.error || '0 kết quả'}`, 'error');
          openSettingsDialog();
        });
        strip.append(pillBtn);
      }
    }
  }

  function renderTable() {
    const tbody = $('#trend-tbody');
    if (!tbody) return;
    tbody.replaceChildren();
    const en = getUiLang() === 'en';
    const items = st.scanResult?.items ?? [];

    if (items.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 7;
      td.className = 'hint';
      td.textContent = en
        ? 'No items yet. Click "Scan Trends (0 Token)" or relax your filters.'
        : 'Chưa có video nào khớp bộ lọc. Bấm "Quét Trend (0 Token)" hoặc nới bộ lọc.';
      tr.append(td);
      tbody.append(tr);
      return;
    }

    for (const it of items) {
      const tr = document.createElement('tr');
      tr.dataset.itemId = it.id;
      tr.tabIndex = 0;
      if (it.id === st.selectedItemId) tr.classList.add('is-selected');

      // Col 1: Video & Source
      const th = document.createElement('th');
      th.scope = 'row';
      const cell = document.createElement('div');
      cell.className = 'trend-video-cell';
      if (it.thumbnail) {
        const img = document.createElement('img');
        img.src = it.thumbnail;
        img.alt = '';
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        cell.append(img);
      }
      const meta = document.createElement('div');
      meta.className = 'trend-video-meta';
      const titleEl = document.createElement('strong');
      titleEl.textContent = it.title;
      const subEl = document.createElement('small');
      const durTxt = it.isTopicRadarOnly ? 'Topic Radar' : `${it.durationSec}s`;
      const ageTxt = it.publishedAt ? fmtAge(it.ageHours) : '—';
      subEl.textContent = `${platformLabel(it.platform)} · ${it.author} · ${ageTxt} · ${durTxt}`;
      meta.append(titleEl, subEl);
      cell.append(meta);
      th.append(cell);

      // Col 2: Views
      const cViews = document.createElement('td');
      cViews.dataset.value = String(it.metrics.views);
      cViews.textContent = fmtCompact(it.metrics.views);

      // Col 3: VPH
      const cVph = document.createElement('td');
      cVph.dataset.value = String(it.metrics.vph);
      cVph.textContent = `${fmtCompact(it.metrics.vph)}/h`;

      // Col 4: Outlier
      const cOut = document.createElement('td');
      cOut.dataset.value = String(it.metrics.outlierScore);
      const outBadge = document.createElement('span');
      outBadge.className = `badge${it.metrics.outlierScore >= 3 ? ' ok' : ''}`;
      outBadge.textContent = `${it.metrics.outlierScore}x`;
      cOut.append(outBadge);

      // Col 5: Hot Score
      const cHot = document.createElement('td');
      cHot.dataset.value = String(it.metrics.hotScore);
      const hotIcon = it.metrics.hotBadge === 'outlier' ? '⭐' : it.metrics.hotBadge === 'exploding' ? '🔥' : it.metrics.hotBadge === 'rising' ? '📈' : '•';
      cHot.textContent = `${hotIcon} ${it.metrics.hotScore}`;

      // Col 6: AI & Studio
      const cAi = document.createElement('td');
      cAi.dataset.value = String(it.aiAssessment.aiFeasibility);
      const aiWrap = document.createElement('div');
      aiWrap.className = 'trend-ai-cell';
      const aiPct = document.createElement('span');
      aiPct.className = `badge badge-has-tip${it.aiAssessment.aiFeasibility >= 70 ? ' ok' : it.aiAssessment.aiFeasibility < 40 ? ' bad' : ''}`;
      aiPct.tabIndex = 0;
      aiPct.dataset.tipKind = 'ai';
      aiPct.dataset.tipId = it.id;
      aiPct.textContent = it.hasCachedDna
        ? `✓ AI ${it.aiAssessment.aiFeasibility}%`
        : `~AI ${it.aiAssessment.aiFeasibility}%`;
      const studioTag = document.createElement('small');
      if (it.aiAssessment.studioReady) {
        studioTag.className = it.aiAssessment.matchedFormatBuiltIn ? 'tag-studio' : 'tag-studio-custom';
        studioTag.textContent = en
          ? (it.aiAssessment.matchedFormatNameEn || it.aiAssessment.matchedFormatName)
          : it.aiAssessment.matchedFormatName;
      } else if (it.aiAssessment.isNewFormatCandidate) {
        studioTag.className = 'tag-new-fmt';
        studioTag.textContent = en ? '✨ New Format' : '✨ Dạng mới';
      } else {
        studioTag.className = 'hint';
        const vt = it.aiAssessment.visualTag;
        if (vt === 'cgi_anime_ip') {
          studioTag.textContent = en ? '🎭 3D / Anime (IP)' : '🎭 3D / Anime (IP)';
        } else if (vt === 'cgi_anime_ai') {
          studioTag.textContent = en ? '🎭 3D / AI Film' : '🎭 3D / Phim AI';
        } else if (vt === 'real_human') {
          studioTag.textContent = en ? '👤 Real Person' : '👤 Người thật quay';
        } else {
          studioTag.textContent = en ? 'Low fit' : 'Ít hợp';
        }
      }
      if (it.visualSignals?.visualClass === 'faceless_2d_graphic' && it.aiAssessment.studioReady) {
        studioTag.textContent = `🎨 ${studioTag.textContent}`;
      }
      aiWrap.append(aiPct, studioTag);
      cAi.append(aiWrap);

      // Col 7: Monetization
      const cMon = document.createElement('td');
      const mBadge = document.createElement('span');
      const v = it.monetization.verdict;
      mBadge.className = `badge badge-has-tip${v === 'safe' ? ' ok' : v === 'risky' ? ' bad' : ''}`;
      mBadge.tabIndex = 0;
      mBadge.dataset.tipKind = 'money';
      mBadge.dataset.tipId = it.id;
      mBadge.textContent = v === 'safe' ? (en ? '🟢 Safe' : '🟢 Bật được') : v === 'caution' ? (en ? '🟡 Remix' : '🟡 Biến tấu') : (en ? '🔴 Risky' : '🔴 Rủi ro');
      cMon.append(mBadge);

      tr.append(th, cViews, cVph, cOut, cHot, cAi, cMon);
      const onPick = () => selectItem(it.id);
      tr.addEventListener('click', onPick);
      tr.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPick();
        }
      });
      tbody.append(tr);
    }
    bindRowBadgeTooltips();
  }

  let rowTipEl = null;
  let rowTipHideTimer = null;
  let rowTipShownAt = 0;

  function ensureRowTipEl() {
    if (rowTipEl) return rowTipEl;
    rowTipEl = document.createElement('div');
    rowTipEl.id = 'trend-row-tip';
    rowTipEl.className = 'row-badge-tip';
    rowTipEl.setAttribute('role', 'tooltip');
    const inner = document.createElement('div');
    inner.className = 'metric-tip-inner';
    rowTipEl.append(inner);
    document.body.append(rowTipEl);
    return rowTipEl;
  }

  function hideRowTip() {
    clearTimeout(rowTipHideTimer);
    if (!rowTipEl) return;
    rowTipEl.classList.remove('is-open');
  }

  function showRowTip(badgeEl) {
    const id = badgeEl.dataset.tipId;
    const kind = badgeEl.dataset.tipKind;
    const item = (st.scanResult?.items ?? []).find((x) => x.id === id);
    if (!item) return;

    clearTimeout(rowTipHideTimer);
    const tip = ensureRowTipEl();
    const inner = tip.querySelector('.metric-tip-inner');
    inner.replaceChildren();
    const en = getUiLang() === 'en';

    const titleEl = document.createElement('strong');
    titleEl.className = 'metric-tip-title';
    const ul = document.createElement('ul');
    ul.className = 'row-badge-tip-list';
    const footEl = document.createElement('p');
    footEl.className = 'row-badge-tip-legend';

    if (kind === 'ai') {
      const score = item.aiAssessment.aiFeasibility;
      if (score >= 70) {
        titleEl.textContent = en
          ? `🟢 Green (${score}% ≥ 70%) — High AI Remake Fit`
          : `🟢 Xanh (${score}% ≥ 70%) — Rất hợp làm lại bằng AI`;
      } else if (score >= 40) {
        titleEl.textContent = en
          ? `⚪ Gray (${score}%, 40–69%) — Medium · Check Visuals`
          : `⚪ Xám (${score}%, 40–69%) — Trung bình · Cần kiểm tra`;
      } else {
        titleEl.textContent = en
          ? `🔴 Red (${score}% < 40%) — Low AI Remake Fit`
          : `🔴 Đỏ (${score}% < 40%) — Ít hợp làm bằng AI`;
      }

      const reasons = item.aiAssessment.aiReasons?.length
        ? item.aiAssessment.aiReasons
        : [item.aiAssessment.suggestedFormatNote];
      for (const r of reasons.slice(0, 4)) {
        const li = document.createElement('li');
        li.textContent = r;
        ul.append(li);
      }

      const srcTxt = item.hasCachedDna
        ? (en ? '✓ Verified by AI Vision DNA' : '✓ Đã kiểm định bằng AI Vision (DNA)')
        : (en ? '0-token CV Thumbnail + Title score' : 'Chấm 0-token từ CV Thumbnail + Tiêu đề');
      footEl.textContent = en
        ? `Color key: 🟢 ≥70% High · ⚪ 40–69% Medium · 🔴 <40% Low · ${srcTxt}`
        : `Quy ước màu: 🟢 ≥70% Rất hợp · ⚪ 40–69% Trung bình · 🔴 <40% Ít hợp · ${srcTxt}`;
    } else {
      const v = item.monetization.verdict;
      titleEl.textContent =
        v === 'safe'
          ? (en ? '🟢 Green — YPP / TikTok Monetization Safe' : '🟢 Xanh — An toàn bật kiếm tiền (YPP / TikTok)')
          : v === 'caution'
            ? (en ? '🟡 Yellow — Needs Visual Check / Deep Remix' : '🟡 Vàng — Cần kiểm tra / biến tấu sâu')
            : (en ? '🔴 Red — High Monetization / Reused Risk' : '🔴 Đỏ — Rủi ro cao (người thật / bản quyền / Reused)');

      for (const r of (item.monetization.reasons ?? []).slice(0, 3)) {
        const li = document.createElement('li');
        li.textContent = r;
        ul.append(li);
      }
      footEl.textContent = en
        ? 'Color key: 🟢 ≥55% Original Transformative · 🟡 Sensitive / Unverified · 🔴 <40% or Policy Risk'
        : 'Quy ước màu: 🟢 ≥55% An toàn · 🟡 Nhạy cảm / Chờ kiểm tra hình · 🔴 <40% hoặc chạm bản quyền';
    }

    inner.append(titleEl, ul, footEl);
    rowTipShownAt = Date.now();
    tip.classList.add('is-open');

    // Position cleanly above the badge (or below if too close to top of viewport)
    const rect = badgeEl.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    let top = rect.top - tipRect.height - 8;
    if (top < 12) top = rect.bottom + 8;
    let left = rect.right - tipRect.width;
    if (left < 12) left = 12;
    if (left + tipRect.width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - tipRect.width - 12);
    }
    tip.style.top = `${Math.round(top)}px`;
    tip.style.left = `${Math.round(left)}px`;
  }

  function showActionTip(anchorEl, title, bullets, footer = '') {
    clearTimeout(rowTipHideTimer);
    const tip = ensureRowTipEl();
    const inner = tip.querySelector('.metric-tip-inner');
    inner.replaceChildren();

    const titleEl = document.createElement('strong');
    titleEl.className = 'metric-tip-title';
    titleEl.textContent = title;
    const ul = document.createElement('ul');
    ul.className = 'row-badge-tip-list';
    for (const b of bullets) {
      const li = document.createElement('li');
      li.textContent = b;
      ul.append(li);
    }
    inner.append(titleEl, ul);
    if (footer) {
      const footEl = document.createElement('p');
      footEl.className = 'row-badge-tip-legend';
      footEl.textContent = footer;
      inner.append(footEl);
    }

    rowTipShownAt = Date.now();
    tip.classList.add('is-open');

    const rect = anchorEl.getBoundingClientRect();
    const tipRect = tip.getBoundingClientRect();
    let top = rect.top - tipRect.height - 8;
    if (top < 12) top = rect.bottom + 8;
    let left = rect.left;
    if (left + tipRect.width > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - tipRect.width - 12);
    }
    if (left < 12) left = 12;
    tip.style.top = `${Math.round(top)}px`;
    tip.style.left = `${Math.round(left)}px`;
  }

  function attachActionTooltip(el, title, bullets, footer = '') {
    el.addEventListener('pointerenter', () => showActionTip(el, title, bullets, footer));
    el.addEventListener('pointerleave', () => { rowTipHideTimer = setTimeout(hideRowTip, 100); });
    el.addEventListener('focus', () => showActionTip(el, title, bullets, footer));
    el.addEventListener('blur', hideRowTip);
  }

  function bindRowBadgeTooltips() {
    const tbody = $('#trend-tbody');
    if (!tbody || tbody.dataset.rowTipBound === '1') return;
    tbody.dataset.rowTipBound = '1';
    tbody.addEventListener('pointerover', (e) => {
      const target = e.target instanceof Element ? e.target.closest('.badge-has-tip') : null;
      if (target) showRowTip(target);
    });
    tbody.addEventListener('pointerout', (e) => {
      const target = e.target instanceof Element ? e.target.closest('.badge-has-tip') : null;
      if (!target) return;
      const related = e.relatedTarget instanceof Element ? e.relatedTarget.closest('.badge-has-tip') : null;
      if (related === target) return;
      rowTipHideTimer = setTimeout(hideRowTip, 120);
    });
    tbody.addEventListener('focusin', (e) => {
      const target = e.target instanceof Element ? e.target.closest('.badge-has-tip') : null;
      if (target) showRowTip(target);
    });
    tbody.addEventListener('focusout', (e) => {
      const target = e.target instanceof Element ? e.target.closest('.badge-has-tip') : null;
      if (target) hideRowTip();
    });
    const wrap = $('.trend-table-wrap');
    wrap?.addEventListener(
      'scroll',
      () => {
        if (Date.now() - rowTipShownAt > 250) hideRowTip();
      },
      { passive: true }
    );
  }

  function renderPagination() {
    const box = $('#trend-pagination');
    if (!box || !st.scanResult) return;
    box.replaceChildren();
    const { page, totalPages, total } = st.scanResult;
    const en = getUiLang() === 'en';
    const info = document.createElement('span');
    info.className = 'hint';
    info.style.margin = '0';
    info.textContent = en ? `Page ${page} / ${totalPages} (${total} total)` : `Trang ${page} / ${totalPages} (tổng ${total})`;

    const prev = document.createElement('button');
    prev.type = 'button';
    prev.className = 'btn btn-sm';
    prev.textContent = en ? '← Prev' : '← Trước';
    prev.disabled = page <= 1;
    prev.addEventListener('click', () => {
      st.filter.page = Math.max(1, page - 1);
      refreshCachedList();
    });

    const next = document.createElement('button');
    next.type = 'button';
    next.className = 'btn btn-sm';
    next.textContent = en ? 'Next →' : 'Sau →';
    next.disabled = page >= totalPages;
    next.addEventListener('click', () => {
      st.filter.page = Math.min(totalPages, page + 1);
      refreshCachedList();
    });

    box.append(prev, info, next);
  }

  async function selectItem(itemId) {
    st.selectedItemId = itemId;
    st.selectedTopicIdx = 0;
    st.customTopicText = '';
    st.lastDnaPrompt = '';
    document.querySelectorAll('#trend-tbody tr').forEach((r) => {
      r.classList.toggle('is-selected', r.dataset.itemId === itemId);
    });
    try {
      const res = await fetch(`/api/trends/inspected/${encodeURIComponent(itemId)}`).then((r) => r.json());
      st.inspected = res.ok ? res : null;
    } catch {
      st.inspected = null;
    }
    renderInspector();
    const pickedItem = (st.scanResult?.items ?? []).find((x) => x.id === itemId);
    if (pickedItem) {
      ensureItemTranslation(pickedItem);
      const lang = getUiLang() === 'en' ? 'en' : 'vi';
      const sKey = `${lang}:${pickedItem.id}`;
      if (!st.topicSummaries[sKey]) {
        fetch(`/api/trends/topic-summary?itemId=${encodeURIComponent(pickedItem.id)}&targetLang=${lang}`)
          .then((r) => r.json())
          .then((d) => {
            if (d.ok && d.entry) {
              st.topicSummaries[sKey] = d.entry;
              if (st.selectedItemId === pickedItem.id) renderInspector();
            }
          })
          .catch(() => {});
      }
    }
  }

  function openSaveFormatDialog(item, dna) {
    const dlg = $('#format-save-dialog');
    const proposed = dna?.aiAndMonetizationAudit?.proposedNewFormatName || item.title.slice(0, 48);
    $('#fmt-name').value = proposed;
    $('#fmt-name-en').value = '';
    $('#fmt-engine').value = dna?.aiAndMonetizationAudit?.recommendedEngine || item.aiAssessment.matchedFormatEngine || 'threejs-2d3d';
    const kws = dna?.matchSignals?.keywords?.join(', ') || [...item.hashtags, ...item.title.toLowerCase().split(/\s+/).filter((w) => w.length > 3).slice(0, 5)].join(', ');
    $('#fmt-keywords').value = kws;
    $('#fmt-desc').value = dna
      ? `${dna.coreFormula?.hookPattern || ''} · ${dna.cameraAndPacing?.cameraStyle || ''}`.trim()
      : `Học theo phong cách video: ${item.title}`;

    const confirmBtn = $('#fmt-confirm-btn');
    confirmBtn.onclick = () => {
      const name = $('#fmt-name').value.trim();
      if (!name) { toast('Nhập tên dạng video mới.', 'error'); return; }
      const keywords = $('#fmt-keywords').value.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
      withButtonLoading(confirmBtn, 'Đang lưu…', async () => {
        const task = startGlobalTask({ title: 'Đang lưu Dạng Video Mới', detail: name, indeterminate: true });
        try {
          const out = await postJson('/api/formats', {
            name,
            nameEn: $('#fmt-name-en').value.trim() || name,
            description: $('#fmt-desc').value.trim() || name,
            baseEngine: $('#fmt-engine').value,
            sourceUrl: item.url,
            sourcePlatform: item.platform,
            matchSignals: {
              keywords: keywords.length ? keywords : [name.toLowerCase()],
              hashtags: dna?.matchSignals?.hashtags ?? item.hashtags ?? [],
              visualStyleTags: dna?.matchSignals?.visualStyleTags ?? [],
              narrativeArchetypes: dna?.matchSignals?.narrativeArchetypes ?? [],
              durationRange: dna?.matchSignals?.durationRange ?? [Math.max(15, item.durationSec - 20), item.durationSec + 25],
              platforms: [item.platform],
            },
            viralDna: dna || undefined,
            defaults: { targetDurationSec: Math.min(90, Math.max(30, item.durationSec || 60)) },
          });
          if (!out.ok) {
            const errMsg = out.error || 'Không lưu được dạng video mới';
            setStepFeedback(item.id, 'step3', { status: 'error', message: errMsg });
            renderInspector();
            toast(errMsg, 'error');
            return;
          }
          dlg.close();
          setStepFeedback(item.id, 'step3', {
            status: 'ok',
            message: `Đã lưu Dạng Video Mới: "${out.format.name}" (Engine: ${out.format.baseEngine}). Các lần quét trend sau sẽ tự gắn nhãn dạng này.`,
          });
          await onFormatsUpdated?.();
          await refreshCachedList();
          renderInspector();
          toast(`Đã lưu "${out.format.name}" vào Thư viện Studio — các lần quét trend sẽ tự nhận diện dạng này!`);
        } finally {
          task.done();
        }
      });
    };

    dlg.showModal();
  }

  function buildInlineVideoPreview(item, localVideoUrl, en) {
    const det = document.createElement('details');
    det.className = 'insp-preview-collapse';
    det.open = true;

    const sum = document.createElement('summary');
    const sumLabel = document.createElement('span');
    sumLabel.textContent = en ? '▶ Inline Preview' : '▶ Xem trước video tại chỗ';
    sum.append(sumLabel);

    const pBody = document.createElement('div');
    pBody.className = 'insp-preview-body';

    const makeFrameWrap = (isVertical) => {
      const w = document.createElement('div');
      w.className = `insp-preview-frame-wrap${isVertical ? ' is-vertical' : ''}`;
      return w;
    };

    // 1. Local MP4 (if Step 1 already downloaded source.mp4) OR direct MP4 stream (e.g. TikWM play URL)
    const directVideoSrc = localVideoUrl || item.previewVideoUrl || '';
    if (directVideoSrc) {
      sumLabel.textContent = localVideoUrl
        ? (en ? '▶ Inline Preview (Local MP4)' : '▶ Xem trước video tại chỗ (MP4 đã tải)')
        : (en ? '▶ Inline Video Preview' : '▶ Xem trước video tại chỗ');
      const wrap = makeFrameWrap(item.platform === 'tiktok' || (item.durationSec > 0 && item.durationSec <= 65));
      const vid = document.createElement('video');
      vid.controls = true;
      vid.playsInline = true;
      vid.preload = 'metadata';
      vid.setAttribute('referrerpolicy', 'no-referrer');
      if (item.thumbnail) vid.poster = item.thumbnail;
      vid.src = directVideoSrc;
      wrap.append(vid);
      pBody.append(wrap);
      det.append(sum, pBody);
      return det;
    }

    // 2. YouTube official nocookie embed (Shorts + Long)
    const ytMatch =
      /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/.exec(item.url || '') ||
      (item.platform === 'youtube' || item.platform === 'youtube_long' ? /^ytl?_([a-zA-Z0-9_-]{11})$/.exec(item.id || '') : null);
    if (ytMatch) {
      const ytId = ytMatch[1];
      const isShort = (item.url || '').includes('/shorts/') || (item.durationSec > 0 && item.durationSec <= 65);
      const wrap = makeFrameWrap(isShort);
      const iframe = document.createElement('iframe');
      iframe.src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?rel=0&modestbranding=1`;
      iframe.title = item.title;
      iframe.loading = 'lazy';
      iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
      wrap.append(iframe);
      pBody.append(wrap);
      det.append(sum, pBody);
      return det;
    }

    // 3. Bilibili official HTML5 player embed
    const biliMatch =
      /bilibili\.com\/video\/(BV[0-9A-Za-z]+)/i.exec(item.url || '') ||
      (item.platform === 'bilibili' ? /^bili_(BV[0-9A-Za-z]+)$/i.exec(item.id || '') : null);
    if (biliMatch) {
      const bvid = biliMatch[1];
      const wrap = makeFrameWrap(false);
      const iframe = document.createElement('iframe');
      iframe.src = `https://player.bilibili.com/player.html?bvid=${encodeURIComponent(bvid)}&page=1&high_quality=1&danmaku=0&autoplay=0`;
      iframe.title = item.title;
      iframe.loading = 'lazy';
      iframe.allowFullscreen = true;
      iframe.referrerPolicy = 'no-referrer';
      wrap.append(iframe);
      pBody.append(wrap);
      det.append(sum, pBody);
      return det;
    }

    // 4. TikTok without direct MP4 URL (TikTok's /embed/v2 iframe renders blank white on localhost)
    if (item.platform === 'tiktok') {
      sumLabel.textContent = en ? '▶ TikTok Preview' : '▶ Xem trước TikTok';
      const card = document.createElement('div');
      card.className = 'insp-preview-fallback';
      if (item.thumbnail) {
        const img = document.createElement('img');
        img.src = item.thumbnail;
        img.alt = '';
        img.referrerPolicy = 'no-referrer';
        card.append(img);
      }
      const meta = document.createElement('div');
      meta.className = 'insp-preview-fallback-meta';
      const note = document.createElement('span');
      note.textContent = en
        ? 'Click "Scan Trends" to refresh direct MP4 stream, or run Step 1 to download & play locally.'
        : 'Bấm "Quét Trend" để nạp link phát MP4 trực tiếp, hoặc bấm Bước 1 "Tải & Bóc tách" để phát ngay tại đây.';
      const openLink = document.createElement('a');
      openLink.href = item.url;
      openLink.target = '_blank';
      openLink.rel = 'noopener noreferrer';
      openLink.className = 'btn btn-sm';
      openLink.style.justifySelf = 'start';
      openLink.textContent = en ? 'Open on TikTok ↗' : 'Mở trên TikTok ↗';
      meta.append(note, openLink);
      card.append(meta);
      pBody.append(card);
      det.append(sum, pBody);
      return det;
    }

    // 5. Rich Topic / Summary Preview Card (shows actual topic content & context so user can decide!)
    sumLabel.textContent = item.isTopicRadarOnly
      ? (en ? '📰 Topic Details (Read before creating)' : '📰 Nội dung chủ đề nóng (Đọc nhanh để quyết định)')
      : (en ? '🖼 Quick Preview' : '🖼 Xem nhanh nội dung');
    const card = document.createElement('div');
    card.className = 'insp-preview-fallback';
    if (item.thumbnail) {
      const img = document.createElement('img');
      img.src = item.thumbnail;
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      card.append(img);
    }
    const meta = document.createElement('div');
    meta.className = 'insp-preview-fallback-meta';
    const trKey = `${en ? 'en' : 'vi'}:${item.id}`;
    const trData = st.translations[trKey];

    if (trData?.loading) {
      const ld = document.createElement('span');
      ld.style.color = '#7dd3fc';
      ld.textContent = en ? '🌐 Translating to English…' : '🌐 Đang dịch sang Tiếng Việt…';
      meta.append(ld);
    } else if (trData && (!trData.titleSameLang || !trData.descriptionSameLang)) {
      const trBox = document.createElement('div');
      trBox.className = 'insp-translated-box';
      const lbl = document.createElement('small');
      lbl.textContent = en ? `🌐 Translated to English (from ${trData.srcLang || 'auto'})` : `🌐 Bản dịch Tiếng Việt (từ ${trData.srcLang || 'gốc'})`;
      const trT = document.createElement('strong');
      trT.style.fontSize = '13px';
      trT.textContent = trData.title || item.title;
      trBox.append(lbl, trT);
      if (trData.description && !trData.descriptionSameLang) {
        const trD = document.createElement('span');
        trD.textContent = trData.description.slice(0, 420);
        trBox.append(trD);
      }
      meta.append(trBox);
    }

    const topicTitle = document.createElement('strong');
    topicTitle.style.color = trData && !trData.titleSameLang ? 'var(--muted)' : 'var(--text)';
    topicTitle.style.fontSize = trData && !trData.titleSameLang ? '12px' : '13px';
    topicTitle.textContent = trData && !trData.titleSameLang
      ? `${en ? 'Original:' : 'Gốc:'} ${item.title}`
      : item.title;
    const desc = document.createElement('span');
    const cleanDesc = (item.description || '').trim();
    const tagsTxt = item.hashtags?.length ? item.hashtags.map((h) => `#${h}`).join(' ') : '';
    desc.textContent = cleanDesc
      ? cleanDesc.slice(0, 420)
      : en
        ? `Category: ${item.category} · Source: ${item.author}${tagsTxt ? ` · ${tagsTxt}` : ''} · Heat: ${fmtCompact(item.metrics.views)}`
        : `Chuyên mục: ${item.category} · Nguồn: ${item.author}${tagsTxt ? ` · ${tagsTxt}` : ''} · Độ nóng: ${fmtCompact(item.metrics.views)} lượt tìm/tương tác`;
    const openLink = document.createElement('a');
    openLink.href = item.url;
    openLink.target = '_blank';
    openLink.rel = 'noopener noreferrer';
    openLink.className = 'btn btn-sm';
    openLink.textContent = en ? 'Read Full Source ↗' : 'Đọc bài gốc ↗';

    const sumKey = `${en ? 'en' : 'vi'}:${item.id}`;
    const cachedSum = st.topicSummaries[sumKey];
    const sumBtn = document.createElement('button');
    sumBtn.type = 'button';
    sumBtn.className = 'btn btn-sm';
    sumBtn.textContent = cachedSum
      ? (en ? '🔄 Refresh Summary (Gemini)' : '🔄 Tóm tắt lại (Gemini)')
      : (en ? '📄 Summarize Article (Gemini Flash)' : '📄 Lấy tóm tắt nội dung (Gemini Flash)');
    sumBtn.addEventListener('click', () => {
      withButtonLoading(sumBtn, en ? 'Summarizing…' : 'Đang đọc & tóm tắt…', async () => {
        const task = startGlobalTask({
          title: en ? 'Summarizing topic via Gemini Flash REST API' : 'Đang tóm tắt chủ đề qua Gemini Flash API',
          detail: item.title,
          indeterminate: true,
        });
        try {
          const out = await postJson('/api/trends/topic-summary', {
            itemId: item.id,
            title: item.title,
            description: item.description || '',
            url: item.url,
            targetLang: en ? 'en' : 'vi',
            forceRefresh: Boolean(cachedSum),
          });
          if (out.needsApiKey) {
            toast(out.error || 'Chưa có Gemini API Key — đang mở Cài đặt nguồn.', 'error');
            await openSettingsDialog();
            $('#set-gemini-key')?.focus();
            return;
          }
          if (!out.ok || !out.entry) {
            toast(out.error || 'Không tóm tắt được chủ đề này.', 'error');
            return;
          }
          st.topicSummaries[sumKey] = out.entry;
          renderInspector();
          toast(
            out.cached
              ? (en ? 'Loaded cached summary (0 tokens).' : 'Đã nạp tóm tắt từ cache (0 token).')
              : (en
                  ? `Summarized via ${out.entry.model} (${out.entry.totalTokens.toLocaleString()} tokens).`
                  : `Đã tóm tắt bằng ${out.entry.model} (tốn ${out.entry.totalTokens.toLocaleString()} tokens · đã lưu cache).`)
          );
        } finally {
          task.done();
        }
      });
    });

    const actRow = document.createElement('div');
    actRow.className = 'insp-btn-row';
    actRow.append(sumBtn, openLink);
    meta.append(topicTitle, desc, actRow);

    if (cachedSum) {
      const sCard = document.createElement('div');
      sCard.className = 'topic-summary-card';
      const sHead = document.createElement('strong');
      sHead.textContent = en ? `📄 AI Summary (${cachedSum.model})` : `📄 Tóm tắt nội dung (${cachedSum.model})`;
      const sText = document.createElement('span');
      sText.textContent = cachedSum.summary;
      sCard.append(sHead, sText);
      if (cachedSum.keyPoints?.length) {
        const ul = document.createElement('ul');
        for (const kp of cachedSum.keyPoints) {
          const li = document.createElement('li');
          li.textContent = kp;
          ul.append(li);
        }
        sCard.append(ul);
      }
      if (cachedSum.videoAngle) {
        const ang = document.createElement('div');
        ang.className = 'topic-summary-angle';
        const angTxt = document.createElement('span');
        angTxt.textContent = `💡 ${en ? 'Suggested Video Angle:' : 'Góc làm video gợi ý:'} ${cachedSum.videoAngle}`;
        const useAngBtn = document.createElement('button');
        useAngBtn.type = 'button';
        useAngBtn.className = 'btn btn-sm';
        useAngBtn.style.justifySelf = 'start';
        useAngBtn.textContent = en ? 'Use as topic in Step 3' : 'Dùng góc này cho Bước 3';
        useAngBtn.addEventListener('click', () => {
          st.customTopicText = cachedSum.videoAngle;
          renderInspector();
          toast(en ? 'Applied video angle to Step 3 topic.' : 'Đã điền góc làm video vào ô chủ đề Bước 3!');
        });
        ang.append(angTxt, useAngBtn);
        sCard.append(ang);
      }
      const metaFoot = document.createElement('small');
      metaFoot.className = 'hint';
      metaFoot.style.margin = '0';
      metaFoot.textContent = `${cachedSum.model} · ${Number(cachedSum.totalTokens || 0).toLocaleString()} tokens · ${en ? 'Cached' : 'Đã lưu cache'}`;
      sCard.append(metaFoot);
      meta.append(sCard);
    }
    card.append(meta);
    pBody.append(card);
    det.append(sum, pBody);
    return det;
  }

  function renderInspector() {
    const empty = $('#inspector-empty');
    const body = $('#inspector-body');
    const item = (st.scanResult?.items ?? []).find((x) => x.id === st.selectedItemId);
    if (!item) {
      empty.hidden = false;
      body.hidden = true;
      return;
    }
    empty.hidden = true;
    body.hidden = false;
    body.replaceChildren();

    const en = getUiLang() === 'en';
    const insp = st.inspected?.inspection;
    const dna = st.inspected?.dna;

    // Header
    const trKey = `${en ? 'en' : 'vi'}:${item.id}`;
    const trData = st.translations[trKey];
    if (!trData) ensureItemTranslation(item);

    const head = document.createElement('div');
    head.className = 'insp-head';
    const h2 = document.createElement('h2');
    h2.textContent = item.title;
    head.append(h2);
    if (trData && !trData.loading && !trData.titleSameLang && trData.title && trData.title !== item.title) {
      const trTitle = document.createElement('p');
      trTitle.className = 'insp-translated-title';
      trTitle.textContent = `🌐 ${trData.title}`;
      head.append(trTitle);
    }
    const srcLink = document.createElement('a');
    srcLink.href = item.url;
    srcLink.target = '_blank';
    srcLink.rel = 'noopener noreferrer';
    srcLink.className = 'hint';
    srcLink.textContent = `${platformLabel(item.platform)} · ${item.author} ↗`;
    head.append(srcLink);

    // Metrics Grid (with accessible toggletips)
    const guides = getTrendMetricGuides();
    const metrics = document.createElement('div');
    metrics.className = 'insp-metrics';
    const baselineTxt = item.channelMedianViews
      ? fmtCompact(item.channelMedianViews)
      : (PLATFORM_BASELINES[item.platform] ?? '25K');
    const hotBadgeTxt =
      item.metrics.hotBadge === 'outlier'
        ? (en ? '⭐ Super Outlier (≥ 4x)' : '⭐ Siêu Outlier (≥ 4x)')
        : item.metrics.hotBadge === 'exploding'
          ? (en ? '🔥 Exploding' : '🔥 Đang bùng nổ')
          : item.metrics.hotBadge === 'rising'
            ? (en ? '📈 Rising' : '📈 Đang lên')
            : (en ? '• Steady' : '• Ổn định');

    const mRows = [
      [
        'views',
        'Views',
        fmtCompact(item.metrics.views),
        en
          ? `This video: ${Number(item.metrics.views || 0).toLocaleString()} views · ${fmtAge(item.ageHours)} old`
          : `Video này: ${Number(item.metrics.views || 0).toLocaleString()} views · đăng cách đây ${fmtAge(item.ageHours)}`,
      ],
      [
        'vph',
        'VPH',
        `${fmtCompact(item.metrics.vph)}/h`,
        en
          ? `This video: ~${Number(item.metrics.vph || 0).toLocaleString()} views/hour over ${fmtAge(item.ageHours)}`
          : `Video này: ~${Number(item.metrics.vph || 0).toLocaleString()} views/giờ trong ${fmtAge(item.ageHours)}`,
      ],
      [
        'outlier',
        'Outlier',
        `${item.metrics.outlierScore}x`,
        en
          ? `Compared to baseline ${baselineTxt} (${platformLabel(item.platform)})`
          : `Đang so với mốc chuẩn ${baselineTxt} (${platformLabel(item.platform)})`,
      ],
      [
        'engage',
        'Engage',
        `${item.metrics.engagementRate}%`,
        en
          ? `${fmtCompact(item.metrics.likes)} likes · ${fmtCompact(item.metrics.comments)} comments · ${fmtCompact(item.metrics.shares)} shares`
          : `${fmtCompact(item.metrics.likes)} like · ${fmtCompact(item.metrics.comments)} bình luận · ${fmtCompact(item.metrics.shares)} chia sẻ`,
      ],
      [
        'hot',
        'Hot',
        `${item.metrics.hotScore}/100`,
        en ? `Status: ${hotBadgeTxt}` : `Trạng thái: ${hotBadgeTxt}`,
      ],
      [
        'aiFit',
        'AI Fit',
        `${item.aiAssessment.aiFeasibility}%`,
        item.aiAssessment.aiReasons?.[0] || '',
      ],
    ];
    for (const [key, label, val, liveNote] of mRows) {
      const box = document.createElement('div');
      box.className = 'insp-stat';
      const headRow = document.createElement('div');
      headRow.className = 'insp-stat-head';
      const sk = document.createElement('span');
      sk.textContent = label;
      const { btn, tip } = createMetricToggletip(`insp-tip-${key}`, guides[key], liveNote);
      headRow.append(sk, btn, tip);
      const sv = document.createElement('strong');
      sv.textContent = val;
      box.append(headRow, sv);
      metrics.append(box);
    }

    // Guided Next-Step Banner
    const fb = getStepFeedback(item.id);
    const isThisInspecting = Boolean(
      st.inspecting && (st.inspecting.itemId === item.id || st.inspecting.url === item.url)
    );
    const nextBanner = document.createElement('div');
    nextBanner.className = 'next-step-banner';
    const nbTitle = document.createElement('strong');
    const nbSub = document.createElement('span');
    if (isThisInspecting) {
      nbTitle.textContent = en ? '⏳ Step 1/3 Running: Extracting video…' : '⏳ Bước 1/3 đang chạy: Đang tải & bóc tách video…';
      nbSub.textContent = st.inspecting?.detail || '';
    } else if (fb.step1?.status === 'error' && !insp) {
      nextBanner.classList.add('is-error');
      nbTitle.textContent = en ? '❌ Step 1 Failed' : '❌ Bước 1 gặp lỗi — xem chi tiết ở thẻ Bước 1 bên dưới';
      nbSub.textContent = fb.step1.message;
    } else if (fb.step2?.status === 'error' && !dna) {
      nextBanner.classList.add('is-error');
      nbTitle.textContent = en ? '❌ Step 2 Failed' : '❌ Bước 2 gặp lỗi khi phân tích DNA';
      nbSub.textContent = fb.step2.message;
    } else if (dna) {
      nextBanner.classList.add('is-ready');
      nbTitle.textContent = en ? '✅ DNA Ready — Next: Step 3 (Create Video or Save Format)' : '✅ Đã giải mã xong DNA · Bước tiếp theo: Tạo video mới hoặc Lưu dạng mới ở Bước 3';
      nbSub.textContent = en ? 'Pick 1 of 3 original topic ideas below, or type your own topic.' : 'Chọn 1 trong 3 ý tưởng mới bên dưới hoặc tự nhập chủ đề rồi bấm Tạo video mới.';
    } else if (insp) {
      nbTitle.textContent = en ? '✅ Step 1/3 Done — Next: Run Step 2 "Analyze DNA (Flash)"' : '✅ Bước 1/3 đã xong · Bước tiếp theo: Bấm "Phân tích DNA (Flash)" ở Bước 2';
      nbSub.textContent = `${insp.width}×${insp.height} · ${insp.durationSec}s · ${insp.totalShots} cảnh · ${insp.wordCount} từ`;
    } else if (item.isTopicRadarOnly) {
      nextBanner.classList.add('is-ready');
      nbTitle.textContent = en ? '📌 Topic Radar Item — Skip Steps 1–2, Jump to Step 3' : '📌 Chủ đề Radar Nóng — Bỏ qua Bước 1–2, bấm tạo video ngay ở Bước 3';
      nbSub.textContent = en ? 'This trending topic has no direct video file; go straight to Step 3.' : 'Nguồn này là chủ đề nóng (không có file video), bạn có thể tạo video mới ngay.';
    } else {
      nbTitle.textContent = en ? '🔵 Step 1/3 Ready — Click "Run Extract (0 Tok)" below' : '🔵 Chưa bóc tách · Bước tiếp theo: Bấm "Tải & Bóc tách (0 Tok)" ở Bước 1';
      nbSub.textContent = en ? 'Downloads video locally, extracts 4×4 contact sheet & transcript (0 AI tokens).' : 'Tải video về máy, xuất lưới 4×4 và bóc tách lời thoại bằng 0 token AI.';
    }
    nextBanner.append(nbTitle, nbSub);

    // AI + Studio + Monetization Card
    const auditBox = document.createElement('div');
    auditBox.className = 'insp-card';
    const pStudio = document.createElement('p');
    const studioLblWrap = document.createElement('span');
    studioLblWrap.className = 'insp-label-row';
    const studioStrong = document.createElement('strong');
    studioStrong.textContent = en ? 'Studio Readiness:' : 'Đánh giá Studio:';
    const studioTip = createMetricToggletip('insp-tip-studio', guides.studio);
    studioLblWrap.append(studioStrong, studioTip.btn, studioTip.tip);
    const studioVal = document.createElement('span');
    studioVal.textContent = ` ${item.aiAssessment.suggestedFormatNote}`;
    pStudio.append(studioLblWrap, studioVal);

    const pMoney = document.createElement('p');
    const moneyLblWrap = document.createElement('span');
    moneyLblWrap.className = 'insp-label-row';
    const moneyStrong = document.createElement('strong');
    moneyStrong.textContent = en ? 'Monetization:' : 'Bật kiếm tiền:';
    const moneyTip = createMetricToggletip('insp-tip-monetization', guides.monetization);
    moneyLblWrap.append(moneyStrong, moneyTip.btn, moneyTip.tip);
    const moneyVal = document.createElement('span');
    moneyVal.textContent = ` ${en ? item.monetization.labelEn : item.monetization.label} — ${item.monetization.reasons[0] || ''}`;
    pMoney.append(moneyLblWrap, moneyVal);
    auditBox.append(pStudio, pMoney);

    // Step 1: 0-Token Inspection
    const step1 = document.createElement('div');
    const s1Failed = !isThisInspecting && fb.step1?.status === 'error';
    const s1StateClass = isThisInspecting ? ' is-running' : s1Failed ? ' is-error' : insp ? ' is-done' : (!item.isTopicRadarOnly ? ' is-next' : '');
    step1.className = `insp-card${s1StateClass}`;
    const s1Head = document.createElement('div');
    s1Head.className = 'insp-step-head';
    const s1Wrap = document.createElement('div');
    s1Wrap.className = 'step-title-wrap';
    const s1Title = document.createElement('strong');
    s1Title.textContent = en ? '1. Download & Local Extract (0 Token)' : '1. Tải & Bóc tách thô (0 Token)';
    const s1Pill = document.createElement('span');
    if (isThisInspecting) {
      s1Pill.className = 'step-status-pill is-running';
      s1Pill.textContent = en ? '⏳ Running' : '⏳ Đang chạy';
    } else if (s1Failed) {
      s1Pill.className = 'step-status-pill is-error';
      s1Pill.textContent = en ? '❌ Error' : '❌ Lỗi';
    } else if (insp) {
      s1Pill.className = 'step-status-pill is-done';
      s1Pill.textContent = en ? '✅ Done' : '✅ Đã xong';
    } else if (item.isTopicRadarOnly) {
      s1Pill.className = 'step-status-pill is-locked';
      s1Pill.textContent = en ? '⏭ Skipped (Topic)' : '⏭ Bỏ qua (Topic)';
    } else {
      s1Pill.className = 'step-status-pill is-ready';
      s1Pill.textContent = en ? '⚪ Not run' : '⚪ Chưa chạy';
    }
    s1Wrap.append(s1Title, s1Pill);

    const s1Btn = document.createElement('button');
    s1Btn.type = 'button';
    s1Btn.className = `btn btn-sm${insp ? '' : ' primary'}${isThisInspecting ? ' is-loading' : ''}`;
    s1Btn.textContent = isThisInspecting
      ? (en ? 'Extracting…' : 'Đang bóc tách…')
      : insp
        ? (en ? 'Re-extract (0 Tok)' : 'Bóc tách lại (0 Tok)')
        : (en ? 'Run Extract (0 Tok)' : 'Tải & Bóc tách (0 Tok)');
    s1Btn.disabled = Boolean(item.isTopicRadarOnly) || Boolean(st.inspecting);
    if (isThisInspecting) s1Btn.setAttribute('aria-busy', 'true');
    s1Btn.addEventListener('click', () => inspectUrl(item.url, item.id, s1Btn));
    s1Head.append(s1Wrap, s1Btn);
    step1.append(s1Head);

    st.activeInspectProg = null;
    if (isThisInspecting) {
      const prog = createInlineProgress({
        title: en ? 'Downloading & extracting video (0 Token)' : 'Đang tải & bóc tách thô (0 Token)',
        detail: st.inspecting.detail || '',
        pct: st.inspecting.pct ?? 5,
        indeterminate: false,
      });
      prog.el.id = 'insp-extract-progress';
      st.activeInspectProg = prog;
      step1.append(prog.el);
    }

    if (s1Failed) {
      const errBox = document.createElement('div');
      errBox.className = 'step-error-box';
      const ts = new Date(fb.step1.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const errTitle = document.createElement('strong');
      errTitle.textContent = en ? `Extraction failed (${ts}):` : `Bóc tách thất bại lúc ${ts}:`;
      const errMsg = document.createElement('span');
      errMsg.textContent = fb.step1.message;
      const errTip = document.createElement('small');
      errTip.textContent = en
        ? 'Tip: Try clicking Re-extract once (downloaded video stays cached), or paste a shorter clip link.'
        : 'Mẹo: Bấm thử lại 1 lần (video đã tải vẫn còn trong cache máy) hoặc chọn video ngắn hơn.';
      errBox.append(errTitle, errMsg, errTip);
      step1.append(errBox);
    }

    if (item.isTopicRadarOnly && !insp) {
      const note = document.createElement('p');
      note.className = 'hint';
      note.textContent = en
        ? 'This is a Topic Radar item (not a direct video file) — you can jump straight to creating an original video from this trending topic!'
        : 'Đây là mục Radar Chủ Đề Nóng (không phải file video) — bạn có thể bấm tạo ngay video mới theo chủ đề này!';
      step1.append(note);
    }

    if (insp) {
      const kv = document.createElement('div');
      kv.className = 'report-kv-chips';
      const analyzedNote = insp.analyzedDurationSec && insp.durationSec > insp.analyzedDurationSec
        ? ` (soi ${insp.analyzedDurationSec}s đầu)`
        : '';
      const chipTexts = [
        `📐 ${insp.width || '?'}×${insp.height || '?'}`,
        `⏱ ${insp.durationSec ?? '?'}s${analyzedNote}`,
        `🎬 ${insp.totalShots ?? '?'} cảnh (~${insp.avgShotSec ?? '?'}s/cảnh)`,
        `🗣 ${insp.wordCount ?? 0} từ · ${String(insp.language || '?').toUpperCase()}`,
      ];
      for (const txt of chipTexts) {
        const sp = document.createElement('span');
        sp.className = 'report-kv-chip';
        sp.textContent = txt;
        kv.append(sp);
      }
      step1.append(kv);

      const det = document.createElement('details');
      det.className = 'report-collapse';
      det.open = !dna;
      const sum = document.createElement('summary');
      sum.textContent = en
        ? '📊 Extraction Report (4×4 Grid · Shot Cuts · Transcript)'
        : '📊 Báo cáo bóc tách chi tiết (Lưới 4×4 · Mốc cắt cảnh · Lời thoại)';
      const repBody = document.createElement('div');
      repBody.className = 'report-collapse-body';

      if (st.inspected?.gridUrl) {
        const gridImg = document.createElement('img');
        gridImg.className = 'insp-grid-img';
        gridImg.src = `${st.inspected.gridUrl}?t=${Date.now()}`;
        gridImg.alt = '4x4 Contact Sheet';
        gridImg.addEventListener('click', () => openImage(gridImg.src, `${item.title} · 4x4 Grid`));
        repBody.append(gridImg);
      }

      const cutsArr = Array.isArray(insp.cutTimestamps) ? insp.cutTimestamps : [];
      const cutsLine = document.createElement('p');
      cutsLine.className = 'hint';
      cutsLine.style.margin = '0';
      cutsLine.textContent = cutsArr.length > 0
        ? `Mốc cắt cảnh (${cutsArr.length}): ${cutsArr.slice(0, 14).map((c) => `${c}s`).join(', ')}${cutsArr.length > 14 ? '…' : ''}`
        : 'Mốc cắt cảnh: 1 cảnh liền mạch (không phát hiện cut lớn).';
      repBody.append(cutsLine);

      const trPre = document.createElement('pre');
      trPre.className = 'prompt-box';
      trPre.textContent = insp.fullText
        ? String(insp.fullText)
        : (en ? '(No speech detected / music-only video)' : '(Không phát hiện lời thoại / video nhạc nền hoặc ít thoại)');
      repBody.append(trPre);

      if (st.inspected?.outDirRel) {
        const pathP = document.createElement('p');
        pathP.className = 'hint';
        pathP.style.margin = '0';
        pathP.textContent = `📂 Đã lưu tại: ${st.inspected.outDirRel}/inspection.json`;
        repBody.append(pathP);
      }

      det.append(sum, repBody);
      step1.append(det);

      if (!dna) {
        const next1 = document.createElement('p');
        next1.className = 'step-next-hint';
        next1.textContent = en
          ? '→ Next step: Click "Analyze DNA (Flash)" in Step 2 below.'
          : '→ Bước tiếp theo: Bấm "Phân tích DNA (Flash)" ở Bước 2 bên dưới.';
        step1.append(next1);
      }
    }

    // Step 2: Antigravity Flash DNA Analysis
    const step2 = document.createElement('div');
    const s2Status = dna
      ? 'done'
      : fb.step2?.status === 'error'
        ? 'error'
        : fb.step2?.status === 'pending'
          ? 'running'
          : fb.step2?.status === 'prompt' || st.lastDnaPrompt
            ? 'prompt'
            : insp
              ? 'ready'
              : 'locked';
    step2.className = `insp-card${s2Status === 'done' ? ' is-done' : s2Status === 'error' ? ' is-error' : s2Status === 'running' ? ' is-running' : s2Status === 'ready' ? ' is-next' : ''}`;
    const s2Head = document.createElement('div');
    s2Head.className = 'insp-step-head';
    const s2Wrap = document.createElement('div');
    s2Wrap.className = 'step-title-wrap';
    const s2Title = document.createElement('strong');
    s2Title.textContent = en ? '2. Decode Viral DNA (Flash · Low Token)' : '2. Phân tích DNA bằng Antigravity (Flash)';
    const s2Pill = document.createElement('span');
    if (s2Status === 'done') {
      s2Pill.className = 'step-status-pill is-done';
      s2Pill.textContent = en ? '✅ DNA Decoded' : '✅ Đã giải mã DNA';
    } else if (s2Status === 'running') {
      s2Pill.className = 'step-status-pill is-running';
      s2Pill.textContent = en ? '⏳ Waiting Antigravity' : '⏳ Chờ Antigravity';
    } else if (s2Status === 'prompt') {
      s2Pill.className = 'step-status-pill is-ready';
      s2Pill.textContent = en ? '📋 Prompt Ready' : '📋 Đã tạo lệnh';
    } else if (s2Status === 'error') {
      s2Pill.className = 'step-status-pill is-error';
      s2Pill.textContent = en ? '❌ Error' : '❌ Lỗi';
    } else if (s2Status === 'ready') {
      s2Pill.className = 'step-status-pill is-ready';
      s2Pill.textContent = en ? '⚪ Ready' : '⚪ Sẵn sàng';
    } else {
      s2Pill.className = 'step-status-pill is-locked';
      s2Pill.textContent = en ? '🔒 Need Step 1' : '🔒 Chờ Bước 1';
    }
    s2Wrap.append(s2Title, s2Pill);

    const s2Btns = document.createElement('div');
    s2Btns.className = 'insp-btn-row';
    const s2Btn = document.createElement('button');
    s2Btn.type = 'button';
    s2Btn.className = `btn btn-sm${insp && !dna ? ' primary' : ''}`;
    s2Btn.textContent = dna ? (en ? 'Re-decode DNA' : 'Phân tích lại') : (en ? 'Analyze DNA (Flash)' : 'Phân tích DNA (Flash)');
    s2Btn.disabled = !insp;
    s2Btn.addEventListener('click', () => {
      withButtonLoading(s2Btn, en ? 'Analyzing…' : 'Đang gửi Flash…', async () => {
        const task = startGlobalTask({ title: en ? 'Sending DNA analysis to Antigravity' : 'Đang gửi phân tích DNA (Flash)', detail: item.title, indeterminate: true });
        try {
          const out = await postJson('/api/trends/analyze', {
            itemId: item.id,
            title: item.title,
            url: item.url,
            platform: item.platform,
            metricsSummary: `Views ${item.metrics.views}, VPH ${item.metrics.vph}, Outlier ${item.metrics.outlierScore}x, Hot ${item.metrics.hotScore}`,
            forceRefresh: Boolean(dna),
          });
          if (out.ok && out.dna) {
            st.inspected.dna = out.dna;
            setStepFeedback(item.id, 'step2', { status: 'ok', message: 'Đã nạp DNA từ cache (0 token).' });
            renderInspector();
            toast('Đã nạp DNA từ cache (0 token)!');
            return;
          }
          if (out.ok) {
            if (out.conversationId) onPinnedSession?.(out.conversationId);
            setStepFeedback(item.id, 'step2', {
              status: 'pending',
              conversationId: out.conversationId || null,
              message: `Đã gửi lệnh phân tích DNA sang Antigravity (Flash). Theo dõi ở Tab Agent Live rồi bấm "Tải lại DNA".`,
            });
            renderInspector();
            toast('Đã gửi Antigravity (Flash) phân tích DNA — đang chuyển sang Tab Agent Live!');
            onSwitchTab?.('#tab-monitor');
          } else if (out.promptText) {
            st.lastDnaPrompt = out.promptText;
            setStepFeedback(item.id, 'step2', {
              status: 'prompt',
              message: out.reason || 'Đã tạo lệnh phân tích DNA (Flash) — sao chép dán vào chat Antigravity rồi bấm "Tải lại DNA".',
            });
            renderInspector();
            toast(out.reason || 'Đã tạo prompt phân tích DNA — sao chép dán vào chat Antigravity.');
          } else {
            const errMsg = out.error || out.reason || 'Không gửi được yêu cầu phân tích DNA';
            setStepFeedback(item.id, 'step2', { status: 'error', message: errMsg });
            renderInspector();
            toast(errMsg, 'error');
          }
        } catch (err) {
          const errMsg = `Lỗi phân tích DNA: ${err.message}`;
          setStepFeedback(item.id, 'step2', { status: 'error', message: errMsg });
          renderInspector();
          toast(errMsg, 'error');
        } finally {
          task.done();
        }
      });
    });
    const reloadDnaBtn = document.createElement('button');
    reloadDnaBtn.type = 'button';
    reloadDnaBtn.className = 'btn btn-sm';
    reloadDnaBtn.textContent = en ? 'Reload DNA' : 'Tải lại DNA';
    reloadDnaBtn.addEventListener('click', () => withButtonLoading(reloadDnaBtn, en ? 'Reloading…' : 'Đang tải…', () => selectItem(item.id)));
    s2Btns.append(s2Btn, reloadDnaBtn);
    s2Head.append(s2Wrap, s2Btns);
    step2.append(s2Head);

    if (!dna && fb.step2?.status === 'error') {
      const eBox = document.createElement('div');
      eBox.className = 'step-error-box';
      eBox.textContent = fb.step2.message;
      step2.append(eBox);
    } else if (!dna && fb.step2?.status === 'pending') {
      const rBox = document.createElement('div');
      rBox.className = 'step-report-box';
      const msg = document.createElement('span');
      msg.textContent = `⏳ ${fb.step2.message}${fb.step2.conversationId ? ` (Phiên: ${fb.step2.conversationId.slice(0, 8)})` : ''}`;
      const jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'btn btn-sm';
      jumpBtn.textContent = en ? 'Open Agent Live →' : 'Xem ở Agent Live →';
      jumpBtn.addEventListener('click', () => onSwitchTab?.('#tab-monitor'));
      rBox.append(msg, jumpBtn);
      step2.append(rBox);
    }

    if (st.lastDnaPrompt && !dna) {
      const pBox = document.createElement('div');
      pBox.className = 'step-report-box';
      if (fb.step2?.message) {
        const note = document.createElement('span');
        note.textContent = fb.step2.message;
        pBox.append(note);
      }
      const det = document.createElement('details');
      det.className = 'report-collapse';
      det.open = true;
      const sum = document.createElement('summary');
      sum.textContent = en ? '📋 Flash Prompt for Antigravity (click to collapse)' : '📋 Lệnh phân tích DNA (bấm để thu gọn/mở)';
      const dBody = document.createElement('div');
      dBody.className = 'report-collapse-body';
      const pPre = document.createElement('pre');
      pPre.className = 'prompt-box';
      pPre.textContent = st.lastDnaPrompt;
      const cpBtn = document.createElement('button');
      cpBtn.type = 'button';
      cpBtn.className = 'btn btn-sm';
      cpBtn.textContent = en ? 'Copy Prompt' : 'Sao chép lệnh này';
      cpBtn.addEventListener('click', async () => {
        try {
          await navigator.clipboard.writeText(st.lastDnaPrompt);
          toast('Đã sao chép lệnh phân tích DNA!');
        } catch {
          toast('Không tự copy được, hãy chọn khung lệnh trên để copy.', 'error');
        }
      });
      dBody.append(pPre, cpBtn);
      det.append(sum, dBody);
      pBox.append(det);
      step2.append(pBox);
    }

    if (dna) {
      const dnaKv = document.createElement('div');
      dnaKv.className = 'report-kv-chips';
      const dnaChips = [
        `🤖 AI Fit: ${dna.aiAndMonetizationAudit?.aiFeasibilityPct ?? item.aiAssessment.aiFeasibility}%`,
        `🎬 Engine: ${dna.aiAndMonetizationAudit?.recommendedEngine || 'threejs-2d3d'}`,
        `✂ ${dna.cameraAndPacing?.estimatedShots ?? '?'} cảnh (~${dna.cameraAndPacing?.avgShotSec ?? '?'}s)`,
        `🎭 ${dna.castAndStaging?.characterCount ?? 0} vai`,
      ];
      for (const txt of dnaChips) {
        const sp = document.createElement('span');
        sp.className = 'report-kv-chip';
        sp.textContent = txt;
        dnaKv.append(sp);
      }
      step2.append(dnaKv);

      const hookLine = document.createElement('p');
      hookLine.style.margin = '0';
      hookLine.innerHTML = '<strong>Hook (3s):</strong> <span></span>';
      hookLine.querySelector('span').textContent = dna.coreFormula?.hookPattern || '';
      step2.append(hookLine);

      const dnaDet = document.createElement('details');
      dnaDet.className = 'report-collapse';
      const dnaSum = document.createElement('summary');
      dnaSum.textContent = en
        ? '🧬 Full Viral DNA Report (Arc · Beats · Camera · Cast · Monetization)'
        : '🧬 Báo cáo DNA đầy đủ (Mạch cảm xúc · Nhịp giữ chân · Quay dựng · YPP)';
      const dnaBody = document.createElement('div');
      dnaBody.className = 'report-collapse-body dna-details';
      const beats = (dna.coreFormula?.retentionBeats ?? []).join(' → ');
      const kws = (dna.matchSignals?.keywords ?? []).join(', ');
      dnaBody.innerHTML = `
        <p><strong>Mạch cảm xúc:</strong> <span class="d-arc"></span></p>
        <p><strong>Nhịp giữ chân:</strong> <span class="d-beats"></span></p>
        <p><strong>Twist / Kết:</strong> <span class="d-twist"></span></p>
        <p><strong>Quay & Nhịp cắt:</strong> <span class="d-cam"></span></p>
        <p><strong>Nhân vật & Đạo cụ:</strong> <span class="d-cast"></span></p>
        <p><strong>Lưu ý Bật kiếm tiền:</strong> <span class="d-mon"></span></p>
        <p><strong>Từ khoá nhận diện:</strong> <span class="d-kw"></span></p>
      `;
      dnaBody.querySelector('.d-arc').textContent = dna.coreFormula?.emotionalArc || '';
      dnaBody.querySelector('.d-beats').textContent = beats || '—';
      dnaBody.querySelector('.d-twist').textContent = dna.coreFormula?.twistOrPayoff || '—';
      dnaBody.querySelector('.d-cam').textContent = `${dna.cameraAndPacing?.estimatedShots ?? '?'} cảnh (~${dna.cameraAndPacing?.avgShotSec ?? '?'}s) · ${dna.cameraAndPacing?.cameraStyle || ''} · ${dna.cameraAndPacing?.visualLanguage || ''}`;
      dnaBody.querySelector('.d-cast').textContent = `${dna.castAndStaging?.characterCount ?? 0} vai (${(dna.castAndStaging?.roles ?? []).join(', ')}) · Đạo cụ: ${(dna.castAndStaging?.keyProps ?? []).join(', ')}`;
      dnaBody.querySelector('.d-mon').textContent = dna.aiAndMonetizationAudit?.monetizationNotes || '';
      dnaBody.querySelector('.d-kw').textContent = kws || '—';
      dnaDet.append(dnaSum, dnaBody);
      step2.append(dnaDet);

      const ideas = dna.newTopicIdeas ?? [];
      if (ideas.length > 0) {
        const ideasTitle = document.createElement('strong');
        ideasTitle.textContent = en ? '3 Original New Topic Ideas (100% distinct):' : '3 Đề xuất Chủ đề MỚI 100% (giữ nguyên DNA giữ chân):';
        const ideasList = document.createElement('div');
        ideasList.className = 'dna-ideas-list';
        ideas.forEach((idea, idx) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'dna-idea-btn';
          b.setAttribute('aria-pressed', String(st.selectedTopicIdx === idx));
          b.innerHTML = '<strong></strong><small></small>';
          b.firstChild.textContent = idea.title;
          b.lastChild.textContent = `Hook: ${idea.hook}`;
          b.addEventListener('click', () => {
            st.selectedTopicIdx = idx;
            st.customTopicText = '';
            renderInspector();
          });
          ideasList.append(b);
        });
        step2.append(ideasTitle, ideasList);
      }

      const next2 = document.createElement('p');
      next2.className = 'step-next-hint';
      next2.textContent = en
        ? '→ Next step: Pick a new topic above and click "Create New Video from DNA →" in Step 3.'
        : '→ Bước tiếp theo: Chọn 1 chủ đề mới bên trên rồi bấm "Tạo video mới từ DNA này →" ở Bước 3.';
      step2.append(next2);
    }

    // Step 2b + Step 3: Save Format & Remix into New Video
    const step3 = document.createElement('div');
    const s3Fb = fb.step3;
    const s3Ready = Boolean(dna || item.isTopicRadarOnly);
    step3.className = `insp-card${s3Fb?.status === 'ok' ? ' is-done' : s3Fb?.status === 'error' ? ' is-error' : s3Ready ? ' is-next' : ''}`;
    const s3Head = document.createElement('div');
    s3Head.className = 'insp-step-head';
    const s3Wrap = document.createElement('div');
    s3Wrap.className = 'step-title-wrap';
    const s3Title = document.createElement('strong');
    s3Title.textContent = en ? '3. Save Format or Create New Video' : '3. Lưu Dạng Mới hoặc Tạo Video Mới';
    const s3Pill = document.createElement('span');
    if (s3Fb?.status === 'ok') {
      s3Pill.className = 'step-status-pill is-done';
      s3Pill.textContent = en ? '✅ Done' : '✅ Đã thực hiện';
    } else if (s3Fb?.status === 'error') {
      s3Pill.className = 'step-status-pill is-error';
      s3Pill.textContent = en ? '❌ Error' : '❌ Lỗi';
    } else {
      s3Pill.className = 'step-status-pill is-ready';
      s3Pill.textContent = en ? '⚪ Ready' : '⚪ Sẵn sàng';
    }
    s3Wrap.append(s3Title, s3Pill);
    s3Head.append(s3Wrap);

    const customTopic = document.createElement('input');
    customTopic.type = 'text';
    customTopic.placeholder = en ? 'Or enter your own brand-new topic…' : 'Hoặc gõ chủ đề mới của riêng bạn…';
    customTopic.value = st.customTopicText;
    customTopic.addEventListener('input', () => { st.customTopicText = customTopic.value; });

    const btnRow = document.createElement('div');
    btnRow.className = 'insp-btn-row';

    const saveFmtBtn = document.createElement('button');
    saveFmtBtn.type = 'button';
    saveFmtBtn.className = 'btn btn-sm';
    saveFmtBtn.textContent = en ? '+ Save as New Studio Format' : '+ Lưu thành Dạng Video Mới';
    saveFmtBtn.addEventListener('click', () => openSaveFormatDialog(item, dna));
    attachActionTooltip(
      saveFmtBtn,
      en ? '+ Save as New Studio Format' : '+ Lưu thành Dạng Video Mới',
      en
        ? [
            'Saves this video’s viral DNA into Studio’s Format Library (reusing one of the 3 existing engines: 2D-3D, Motion Data, or AI Cinema).',
            'Future trend scans will automatically recognize and tag similar videos.',
          ]
        : [
            'Lưu công thức DNA của video này vào Thư viện Studio (dùng 1 trong 3 engine có sẵn: Hoạt hình 2D-3D, Đồ họa số liệu, hoặc Video AI).',
            'Các lần quét trend sau sẽ tự nhận diện và gắn nhãn dạng video này.',
          ]
    );

    const codeEngineBtn = document.createElement('button');
    codeEngineBtn.type = 'button';
    codeEngineBtn.className = 'btn btn-sm';
    codeEngineBtn.textContent = en ? '✨ Code New Engine (Antigravity)' : '✨ Code Engine mới (Antigravity)';
    attachActionTooltip(
      codeEngineBtn,
      en ? '✨ Code New Engine (Antigravity)' : '✨ Code Engine mới (Antigravity) — Dùng khi nào?',
      en
        ? [
            'Use when a viral video uses a completely NEW visual format that our 3 existing engines cannot render yet (e.g. map animation, chat UI simulator, 2D physics, motion comic).',
            'Sends a task to Antigravity to write new render/template code in engines/ and register it permanently in TrendingStudio.',
          ]
        : [
            'Dùng khi video hot thuộc kiểu dựng HOÀN TOÀN MỚI mà 3 engine hiện tại chưa làm được (VD: mô phỏng bản đồ lịch sử, giả lập tin nhắn chat, truyện tranh chuyển động, thí nghiệm vật lý 2D…).',
            'Bấm nút này sẽ giao cho Antigravity tự viết thêm code Engine/Template mới vào thư mục engines/ và đăng ký luôn vào Studio (chi phí render 0đ API).',
          ],
      en ? 'Tip: If 2D-3D / Motion / AI Cinema already fits, click "+ Save Format" or "Create New Video" instead.' : 'Mẹo: Nếu 3 dạng sẵn có đã làm được thì chỉ cần bấm "+ Lưu thành Dạng Video Mới" hoặc "Tạo video mới từ DNA này".'
    );
    codeEngineBtn.addEventListener('click', () => {
      withButtonLoading(codeEngineBtn, en ? 'Sending…' : 'Đang gửi Antigravity…', async () => {
        const task = startGlobalTask({ title: 'Đang giao Antigravity code Engine mới', detail: item.title, indeterminate: true });
        try {
          const dnaRef = dna ? `workspace/trends/dna_cache/${item.id}.json` : item.url;
          const customPrompt = [
            `Đọc workspace/STUDIO_MEMORY.md và phân tích video hot "${item.title}" (${item.platform}, ${item.url}) từ ${dnaRef}.`,
            `Dạng video này là mẫu mới (${item.aiAssessment.suggestedFormatNote}). Hãy thiết kế & code thêm một module/template render mới trong engines/ (hoặc mở rộng engines/hyperframes-remotion/compositions/ hay engines/threejs-2d3d/) để TrendingStudio tự sản xuất được dạng video này với chi phí 0đ API, rồi đăng ký vào core/formats/registry.ts (workspace/formats/registry.json) kèm matchSignals để lần quét trend sau tự nhận diện.`,
          ].join('\n');
          const out = await postJson('/api/antigravity/start', {
            title: `New Engine: ${item.title.slice(0, 40)}`,
            customPrompt,
          });
          if (out.ok) {
            if (out.conversationId) onPinnedSession?.(out.conversationId);
            setStepFeedback(item.id, 'step3', {
              status: 'ok',
              conversationId: out.conversationId || null,
              message: `Đã gửi lệnh code Engine mới sang Antigravity${out.conversationId ? ` (Phiên: ${out.conversationId.slice(0, 8)})` : ''}.`,
            });
            renderInspector();
            toast(en ? 'Sent new Engine task to Antigravity — opening Agent Live!' : 'Đã giao Antigravity code thêm Engine mới — đang mở Tab Agent Live!');
            onSwitchTab?.('#tab-monitor');
          } else {
            try { await navigator.clipboard.writeText(out.promptText || customPrompt); } catch {}
            setStepFeedback(item.id, 'step3', {
              status: 'error',
              detail: out.promptText || customPrompt,
              message: out.reason || 'Chưa kết nối cầu nối Antigravity — đã sao chép lệnh code Engine mới vào clipboard.',
            });
            renderInspector();
            toast(out.reason || 'Đã sao chép lệnh code Engine mới để dán vào chat Antigravity.', 'error');
          }
        } finally {
          task.done();
        }
      });
    });

    const createBtn = document.createElement('button');
    createBtn.type = 'button';
    createBtn.className = 'btn btn-sm primary';
    createBtn.textContent = en ? 'Create New Video from DNA →' : 'Tạo video mới từ DNA này →';
    createBtn.addEventListener('click', () => {
      const pickedIdea = dna?.newTopicIdeas?.[st.selectedTopicIdx];
      const topic = st.customTopicText.trim() || pickedIdea?.title || (item.isTopicRadarOnly ? item.title : '');
      const targetEngine = pickedIdea?.targetEngine || dna?.aiAndMonetizationAudit?.recommendedEngine || item.aiAssessment.matchedFormatEngine || 'threejs-2d3d';
      setStepFeedback(item.id, 'step3', {
        status: 'ok',
        message: `Đã nạp DNA & chủ đề "${topic || item.title}" sang Tab Tạo tập mới (${targetEngine}).`,
      });
      onUseDnaForEpisode?.({
        item,
        dna: dna || null,
        topic,
        engine: targetEngine,
        durationSec: pickedIdea?.targetDurationSec || Math.min(90, Math.max(30, item.durationSec || 60)),
        customFormatId: !item.aiAssessment.matchedFormatBuiltIn ? item.aiAssessment.matchedFormatId : null,
      });
    });

    // Smart 1-Button Auto-Routing:
    // - If Studio already supports this format -> 1 Primary button "Tạo video mới bằng <Format> →"
    // - If Studio does NOT have this format yet -> 1 Primary button "✨ Giao Antigravity code Engine mới"
    // - Secondary options tucked cleanly inside a collapsible "Tuỳ chọn nâng cao" so user is never confused!
    const studioSupports =
      Boolean(item.aiAssessment.studioReady) ||
      Boolean(dna?.aiAndMonetizationAudit?.studioReady) ||
      Boolean(item.isTopicRadarOnly);
    const matchedLabel =
      (en ? item.aiAssessment.matchedFormatNameEn || item.aiAssessment.matchedFormatName : item.aiAssessment.matchedFormatName) ||
      (dna?.aiAndMonetizationAudit?.recommendedEngine === 'hyperframes-remotion'
        ? (en ? 'Motion Graphics & Data' : 'Đồ họa chuyển động & Số liệu')
        : dna?.aiAndMonetizationAudit?.recommendedEngine === 'ai-video'
          ? (en ? 'AI Cinema Video' : 'Video AI điện ảnh')
          : (en ? '2D-in-3D Animation' : 'Hoạt hình 2D trong cảnh 3D'));

    const routeHint = document.createElement('p');
    routeHint.className = 'hint';
    routeHint.style.margin = '0';
    if (studioSupports) {
      routeHint.textContent = en
        ? `✅ Recommended: Studio already supports this style (${matchedLabel}). You can still ask Antigravity to code a new Engine if needed.`
        : `✅ Gợi ý: TrendingStudio đã hỗ trợ dạng này (${matchedLabel}). Bạn vẫn có thể bấm nút bên cạnh nếu muốn code thêm Engine mới.`;
      createBtn.className = 'btn btn-sm primary';
      createBtn.textContent = en ? `Create New Video (${matchedLabel}) →` : `Tạo video mới (${matchedLabel}) →`;
      codeEngineBtn.className = 'btn btn-sm';
      codeEngineBtn.textContent = en ? '✨ Code New Engine (Antigravity)' : '✨ Giao Antigravity code Engine mới';
      btnRow.append(createBtn, codeEngineBtn);
    } else {
      routeHint.textContent = en
        ? '✨ Recommended: This looks like a NEW style — let Antigravity code a new Engine, or create with existing Studio formats.'
        : '✨ Gợi ý: Dạng này có thể chưa có sẵn trong Studio — bấm nút cam để Antigravity code Engine mới, hoặc bấm nút kế bên để vẫn tạo bằng dạng sẵn có.';
      codeEngineBtn.className = 'btn btn-sm primary';
      codeEngineBtn.textContent = en ? '✨ Code New Engine (Antigravity) →' : '✨ Giao Antigravity code Engine mới →';
      createBtn.className = 'btn btn-sm';
      createBtn.textContent = en ? 'Create with Existing Studio →' : 'Tạo video mới (Studio sẵn có) →';
      btnRow.append(codeEngineBtn, createBtn);
    }

    const advDet = document.createElement('details');
    advDet.className = 'report-collapse';
    const advSum = document.createElement('summary');
    advSum.textContent = en ? 'Advanced (Save DNA preset)' : 'Tuỳ chọn nâng cao (Lưu preset mẫu dùng lại)';
    const advBody = document.createElement('div');
    advBody.className = 'report-collapse-body';
    const advRow = document.createElement('div');
    advRow.className = 'insp-btn-row';
    advRow.append(saveFmtBtn);
    advBody.append(advRow);
    advDet.append(advSum, advBody);

    step3.append(s3Head, routeHint, customTopic, btnRow, advDet);

    if (s3Fb) {
      const s3Box = document.createElement('div');
      s3Box.className = s3Fb.status === 'error' ? 'step-error-box' : 'step-report-box';
      const s3Msg = document.createElement('span');
      s3Msg.textContent = s3Fb.message;
      s3Box.append(s3Msg);
      if (s3Fb.conversationId) {
        const jumpBtn = document.createElement('button');
        jumpBtn.type = 'button';
        jumpBtn.className = 'btn btn-sm';
        jumpBtn.textContent = en ? 'Open Agent Live →' : 'Xem ở Agent Live →';
        jumpBtn.addEventListener('click', () => onSwitchTab?.('#tab-monitor'));
        s3Box.append(jumpBtn);
      }
      if (s3Fb.detail) {
        const det = document.createElement('details');
        det.className = 'report-collapse';
        const sum = document.createElement('summary');
        sum.textContent = en ? 'View generated prompt' : 'Xem lệnh đã tạo';
        const dBody = document.createElement('div');
        dBody.className = 'report-collapse-body';
        const pre = document.createElement('pre');
        pre.className = 'prompt-box';
        pre.textContent = s3Fb.detail;
        dBody.append(pre);
        det.append(sum, dBody);
        s3Box.append(det);
      }
      step3.append(s3Box);
    }

    const previewBox = buildInlineVideoPreview(item, st.inspected?.videoUrl || null, en);
    body.append(head, metrics, previewBox, nextBanner, auditBox, step1, step2, step3);
    wireHintPopovers(body);
  }

  function renderTableHeaderTooltips() {
    const guides = getTrendMetricGuides();
    const map = [
      ['th-tip-views', guides.views],
      ['th-tip-vph', guides.vph],
      ['th-tip-outlier', guides.outlier],
      ['th-tip-hot', guides.hot],
      ['th-tip-aiFit', guides.aiFit],
      ['th-tip-monetization', guides.monetization],
    ];
    for (const [id, guide] of map) {
      const tip = document.getElementById(id);
      if (tip) fillMetricTipContent(tip, guide);
    }
    const moneyBtn = $('#th-money-tip-btn');
    if (moneyBtn) moneyBtn.setAttribute('aria-label', guides.monetization.ariaLabel);
    const table = $('#trend-table');
    if (table) wireHintPopovers(table);
  }

  function wireControls() {
    $('#trend-scan-btn')?.addEventListener('click', () => runScan(true));
    $('#trend-url-btn')?.addEventListener('click', () => {
      const u = $('#trend-url-input').value.trim();
      if (!u) { toast('Dán link video vào ô URL trước.', 'error'); return; }
      inspectUrl(u);
    });

    const visionAuditBtn = $('#trend-vision-audit-btn');
    if (visionAuditBtn) {
      attachActionTooltip(
        visionAuditBtn,
        '👁️ Duyệt chuẩn 16 clip bằng Gemini Flash API (Tuỳ chọn · Mặc định TẮT)',
        [
          'Mặc định đã dùng Local CLIP ONNX (0 token) phân loại Người thật vs 3D Pixar/AI vs Anime vs 2D.',
          'Bấm nút này sẽ gọi THẲNG Gemini Flash API (VD: gemini-3.5-flash-lite) cho 1 ảnh lưới 4×4 (~1.5K–1.8K tokens / 16 clip, KHÔNG mở Agent 125K token).',
          'Tự động bỏ qua các clip đã duyệt trong vision_cache.json nên không bao giờ tốn token 2 lần.',
        ]
      );
      visionAuditBtn.addEventListener('click', () => {
        const visibleIds = (st.scanResult?.items ?? []).filter((x) => !x.isTopicRadarOnly && x.thumbnail).slice(0, 16).map((x) => x.id);
        if (visibleIds.length === 0) { toast('Chưa có video nào có thumbnail để duyệt.', 'error'); return; }
        withButtonLoading(visionAuditBtn, 'Đang gọi Gemini Flash…', async () => {
          const task = startGlobalTask({ title: 'Đang duyệt chuẩn 16 clip bằng Gemini Flash API', detail: `${visibleIds.length} clip · lưới 4×4`, indeterminate: true });
          try {
            const out = await postJson('/api/trends/vision-audit', { itemIds: visibleIds });
            if (out.needsApiKey) {
              toast(out.error || 'Chưa điền Gemini API Key — đang mở Cài đặt nguồn.', 'error');
              await openSettingsDialog();
              $('#set-gemini-key')?.focus();
              return;
            }
            if (!out.ok) {
              toast(out.error || 'Lỗi gọi Gemini Vision API', 'error');
              return;
            }
            if ((out.updatedCount ?? 0) > 0) {
              await refreshCachedList();
              renderInspector();
              const tok = out.usage?.totalTokenCount ? ` · thực tế tốn ${out.usage.totalTokenCount.toLocaleString()} tokens` : '';
              toast(`✅ Đã duyệt ${out.updatedCount} clip bằng ${out.model}${tok} (bỏ qua ${out.skippedCached} clip đã cache)!`);
            } else {
              toast(out.error || `Tất cả ${out.skippedCached} clip đã có trong cache (0 token)!`);
            }
          } finally {
            task.done();
          }
        });
      });
    }

    let qTimer = null;
    $('#trend-q')?.addEventListener('input', (e) => {
      st.filter.query = e.target.value.trim();
      st.filter.page = 1;
      clearTimeout(qTimer);
      qTimer = setTimeout(refreshCachedList, 200);
    });

    const bindSel = (selId, key, transform = (v) => v) => {
      $(selId)?.addEventListener('change', (e) => {
        st.filter[key] = transform(e.target.value);
        st.filter.page = 1;
        refreshCachedList();
      });
    };
    bindSel('#trend-region', 'region');
    bindSel('#trend-time', 'timeRange');
    bindSel('#trend-duration', 'durationBucket');
    bindSel('#trend-studio-filter', 'studioReady');
    bindSel('#trend-monetization-filter', 'monetization');
    bindSel('#trend-min-outlier', 'minOutlier', Number);
    bindSel('#trend-sort', 'sortBy');
    bindSel('#trend-pagesize', 'pageSize', Number);

    // Modern sortable-table command invoker + fallback for browsers without Invoker Commands
    const table = $('#trend-table');
    const sortByButton = (button) => {
      const th = button.closest('th');
      const key = button.dataset.sortKey;
      if (!th || !key) return;
      const dir = th.getAttribute('aria-sort') === 'descending' ? 'ascending' : 'descending';
      for (const h of table.tHead.rows[0].cells) h.removeAttribute('aria-sort');
      th.setAttribute('aria-sort', dir);
      st.filter.sortBy = key;
      st.filter.sortDir = dir === 'ascending' ? 'asc' : 'desc';
      st.filter.page = 1;
      const status = $('#trend-sort-status');
      if (status) status.textContent = `Sorted by ${button.textContent.trim()}, ${dir}`;
      refreshCachedList();
    };
    table?.addEventListener('command', (ev) => {
      if (ev.command === '--sort' && ev.source) sortByButton(ev.source);
    });
    if (!('commandForElement' in HTMLButtonElement.prototype)) {
      table?.tHead?.querySelectorAll('button[command="--sort"]').forEach((btn) => {
        btn.addEventListener('click', () => sortByButton(btn));
      });
    }

    // Settings dialog
    const settingsDlg = $('#trend-settings-dialog');
    $('#trend-settings-btn')?.addEventListener('click', () => openSettingsDialog());
    $('#settings-cancel-btn')?.addEventListener('click', () => settingsDlg.close());
    const modelSel = $('#set-gemini-model');
    const modelCustom = $('#set-gemini-model-custom');
    modelSel?.addEventListener('change', () => {
      if (modelCustom) modelCustom.hidden = modelSel.value !== '__custom__';
    });

    $('#settings-save-btn')?.addEventListener('click', () => {
      withButtonLoading($('#settings-save-btn'), 'Đang lưu…', async () => {
        const pickedModel =
          modelSel?.value === '__custom__'
            ? (modelCustom?.value.trim() || 'gemini-3.5-flash-lite')
            : (modelSel?.value || 'gemini-3.5-flash-lite');
        await postJson('/api/trends/settings', {
          geminiApiKey: $('#set-gemini-key').value.trim(),
          geminiVisionModel: pickedModel,
          youtubeApiKey: $('#set-yt-key').value.trim(),
          redditClientId: $('#set-rd-id').value.trim(),
          redditClientSecret: $('#set-rd-secret').value.trim(),
          douyinApiBaseUrl: $('#set-dy-url').value.trim(),
          apifyToken: $('#set-apify-token').value.trim(),
          defaultRegion: $('#set-region').value,
          autoScanMinutes: Number($('#set-autoscan').value) || 0,
        });
        settingsDlg.close();
        toast('Đã lưu cài đặt nguồn & Gemini Vision API.');
      });
    });
    $('#fmt-cancel-btn')?.addEventListener('click', () => $('#format-save-dialog').close());
  }

  async function openSettingsDialog() {
    const settingsDlg = $('#trend-settings-dialog');
    if (!settingsDlg) return;
    try {
      const res = await fetch('/api/trends/providers').then((r) => r.json());
      if (res.ok && res.settings) {
        $('#set-gemini-key').value = res.settings.geminiApiKey || '';
        const savedModel = res.settings.geminiVisionModel || 'gemini-3.5-flash-lite';
        const sel = $('#set-gemini-model');
        const custom = $('#set-gemini-model-custom');
        const hasOpt = sel && [...sel.options].some((o) => o.value === savedModel && o.value !== '__custom__');
        if (sel) sel.value = hasOpt ? savedModel : '__custom__';
        if (custom) {
          custom.value = hasOpt ? '' : savedModel;
          custom.hidden = hasOpt;
        }
        $('#set-yt-key').value = res.settings.youtubeApiKey || '';
        $('#set-rd-id').value = res.settings.redditClientId || '';
        $('#set-rd-secret').value = res.settings.redditClientSecret || '';
        $('#set-dy-url').value = res.settings.douyinApiBaseUrl || '';
        $('#set-apify-token').value = res.settings.apifyToken || '';
        $('#set-region').value = res.settings.defaultRegion || 'VN';
        $('#set-autoscan').value = String(res.settings.autoScanMinutes ?? 0);
      }
    } catch {
      // keep existing field values
    }
    settingsDlg.showModal();
  }

  async function bootTrends() {
    wireControls();
    renderTableHeaderTooltips();
    bootTooltipSystem().catch(() => {});
    const provRes = await fetch('/api/trends/providers').then((r) => r.json());
    if (provRes.ok) {
      st.providers = provRes.providers ?? [];
      renderPlatformChips();
    }
    await refreshCachedList();
  }

  onUiLangChange(() => {
    renderTableHeaderTooltips();
    renderPlatformChips();
    renderStatusStrip();
    renderTable();
    renderPagination();
    renderInspector();
    const pickedItem = (st.scanResult?.items ?? []).find((x) => x.id === itemId);
    if (pickedItem) {
      ensureItemTranslation(pickedItem);
      const lang = getUiLang() === 'en' ? 'en' : 'vi';
      const sKey = `${lang}:${pickedItem.id}`;
      if (!st.topicSummaries[sKey]) {
        fetch(`/api/trends/topic-summary?itemId=${encodeURIComponent(pickedItem.id)}&targetLang=${lang}`)
          .then((r) => r.json())
          .then((d) => {
            if (d.ok && d.entry) {
              st.topicSummaries[sKey] = d.entry;
              if (st.selectedItemId === pickedItem.id) renderInspector();
            }
          })
          .catch(() => {});
      }
    }
  });

  bootTrends().catch(() => {});

  return {
    refreshCachedList,
    runScan,
  };
}
