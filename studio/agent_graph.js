import { getStatusText, getUiLang, onUiLangChange, t } from '/i18n.js';
import { withButtonLoading } from '/progress.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const NODE_LAYOUT = {
  user: { x: 14, y: 184, w: 144, h: 90 },
  coordinator: { x: 198, y: 168, w: 204, h: 124 },
  'tool-plan': { x: 14, y: 344, w: 168, h: 74 },
  'tool-files': { x: 198, y: 344, w: 196, h: 74 },
  'tool-web': { x: 14, y: 444, w: 168, h: 74 },
  'tool-shell': { x: 198, y: 444, w: 196, h: 74 },
  'channel-analyst': { x: 468, y: 14, w: 204, h: 78 },
  'script-architect': { x: 468, y: 110, w: 204, h: 78 },
  'scene-builder': { x: 468, y: 206, w: 204, h: 78 },
  'director-qa': { x: 468, y: 302, w: 204, h: 78 },
  browser: { x: 468, y: 398, w: 204, h: 78 },
  'pipeline-runner': { x: 468, y: 494, w: 204, h: 78 },
  'cli-trend': { x: 734, y: 14, w: 208, h: 78 },
  'cli-audio': { x: 734, y: 122, w: 208, h: 78 },
  'cli-qa': { x: 734, y: 230, w: 208, h: 78 },
  'cli-master': { x: 734, y: 338, w: 208, h: 78 },
};

const EDGE_PATHS = {
  'user->coord': 'M 158 229 L 198 229',
  'coord->tool-plan': 'M 232 292 C 216 324, 152 324, 118 344',
  'coord->tool-files': 'M 296 292 L 296 344',
  'coord->tool-web': 'M 212 292 C 190 365, 186 426, 98 444',
  'coord->tool-shell': 'M 366 292 C 424 345, 424 440, 394 481',
  'coord->channel-analyst': 'M 402 192 C 434 192, 434 53, 468 53',
  'coord->script-architect': 'M 402 212 C 434 212, 434 149, 468 149',
  'coord->scene-builder': 'M 402 232 C 434 232, 434 245, 468 245',
  'coord->director-qa': 'M 402 252 C 434 252, 434 341, 468 341',
  'coord->browser': 'M 402 268 C 434 282, 434 437, 468 437',
  'coord->pipeline-runner': 'M 402 282 C 430 330, 426 533, 468 533',
  'coord->cli-trend': 'M 402 184 C 428 96, 442 6, 468 6 L 688 6 C 710 6, 716 32, 734 53',
  'coord->cli-audio': 'M 402 196 C 430 120, 442 100, 468 100 L 682 100 C 704 100, 712 128, 734 150',
  'coord->cli-qa': 'M 402 224 C 428 200, 442 196, 468 196 L 682 196 C 704 196, 712 246, 734 270',
  'coord->cli-master': 'M 402 244 C 432 292, 444 292, 468 292 L 684 292 C 706 292, 714 358, 734 378',
  'qa->builder': 'M 672 332 C 708 332, 708 254, 672 254',
};

function fmtTok(n) {
  const v = Number(n || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000) return `${(v / 1_000).toFixed(1)}K`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(2)}K`;
  return String(v);
}

function fmtUsd(v) {
  return `~$${Number(v || 0).toFixed(2)}`;
}

function trunc(str, max) {
  const s = String(str || '');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

function svgEl(tag, attrs = {}, text = '') {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, val] of Object.entries(attrs)) {
    el.setAttribute(k, String(val));
  }
  if (text) el.textContent = text;
  return el;
}

export function initAgentMonitor({ onOpenTab } = {}) {
  const isPopout = location.pathname === '/monitor' || location.pathname === '/monitor.html';
  const urlCid = new URLSearchParams(location.search).get('cid');

  const monitor = {
    selectedCid: urlCid || 'auto',
    snapshot: null,
    sessions: [],
    filterNodeId: null,
    feedMode: 'all',
    inspectorTab: 'spikes',
    inspectorSpikeCat: 'all',
    animationsPaused: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    replayTimer: null,
    replayIndex: -1,
    replayOverlay: null,
    eventSource: null,
    lastGraphKey: '',
    isPopout,
  };

  if (isPopout) {
    document.body.classList.add('monitor-popout');
    document.title = t('monitorPageTitle');
    const panel = document.getElementById('panel-monitor');
    if (panel) {
      panel.hidden = false;
      panel.tabIndex = 0;
    }
  }

  const svg = document.getElementById('ag-svg');
  const sessionSelect = document.getElementById('ag-session-select');
  const livePill = document.getElementById('ag-live-pill');
  const liveStrip = document.getElementById('ag-live-strip');
  const liveStripBadge = document.getElementById('ag-live-strip-badge');
  const liveStripText = document.getElementById('ag-live-strip-text');
  const replayBtn = document.getElementById('ag-replay-btn');
  const pauseBtn = document.getElementById('ag-pause-btn');
  const popoutBtn = document.getElementById('ag-popout-btn');
  const refreshBtn = document.getElementById('ag-refresh-btn');
  const topbarBadge = document.getElementById('topbar-telemetry-badge');
  const topbarPopoutBtn = document.getElementById('topbar-popout-btn');
  const feedChips = document.getElementById('ag-feed-chips');
  const inspectorDialog = document.getElementById('ag-inspector-dialog');
  const inspectorTitle = document.getElementById('ag-inspector-title');
  const inspectorSub = document.getElementById('ag-inspector-sub');
  const inspectorBody = document.getElementById('ag-inspector-body');
  const tabSpikesBtn = document.getElementById('ag-tab-spikes');
  const tabTokensBtn = document.getElementById('ag-tab-tokens');

  // Light-dismiss fallback for browsers without native <dialog closedby="any"> (Safari/WebKit)
  if (inspectorDialog && !('closedBy' in HTMLDialogElement.prototype)) {
    const outside = (e) => {
      const r = inspectorDialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    inspectorDialog.addEventListener('pointerdown', (e) => {
      pressedOutside = outside(e);
    });
    inspectorDialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && outside(e)) inspectorDialog.close();
    });
  }

  function escHtml(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function spikeCatLabel(cat) {
    switch (cat) {
      case 'splitBrainRunner': return t('cacheSplitBrain');
      case 'modelSwitch': return t('cacheModelSwitch');
      case 'ttlExpired': return t('cacheTtlExpired');
      case 'serverCacheMiss': return t('cacheServerMiss');
      case 'checkpointRewind': return t('cacheCheckpointRewind');
      case 'prefixInvalidated': return t('cachePrefixInvalidated');
      default: return cat;
    }
  }

  function renderInspectorContent() {
    if (!inspectorDialog || !inspectorBody || !monitor.snapshot) return;
    const snap = monitor.snapshot;
    const totals = snap.totals;
    const spikes = snap.cacheMissEvents ?? [];
    const models = snap.modelBreakdown ?? [];
    const isEn = getUiLang() === 'en';

    if (inspectorTitle) inspectorTitle.textContent = t('dlgInspectorTitle');
    if (inspectorSub) {
      inspectorSub.textContent = `${snap.title} · ${totals.stepCount} steps · ${fmtTok(totals.totalTokens)} tok (${fmtUsd(totals.estimatedUsd)})`;
    }
    if (tabSpikesBtn) {
      tabSpikesBtn.textContent = `⚠ ${t('tabSpikes')} (${spikes.length})`;
      const active = monitor.inspectorTab === 'spikes';
      tabSpikesBtn.classList.toggle('is-active', active);
      tabSpikesBtn.setAttribute('aria-selected', String(active));
    }
    if (tabTokensBtn) {
      tabTokensBtn.textContent = `📊 ${t('tabTokens')} (${fmtTok(totals.totalTokens)})`;
      const active = monitor.inspectorTab === 'tokens';
      tabTokensBtn.classList.toggle('is-active', active);
      tabTokensBtn.setAttribute('aria-selected', String(active));
    }

    if (monitor.inspectorTab === 'spikes') {
      const totalSpikeIn = spikes.reduce((a, s) => a + (s.uncachedInput || 0), 0);
      const totalSpikeUsd = spikes.reduce((a, s) => a + (s.estimatedUsd || 0), 0);
      const bd = totals.cacheMissBreakdown ?? {};
      const cats = [
        ['all', isEn ? `All (${spikes.length})` : `Tất cả (${spikes.length})`],
        ['splitBrainRunner', `${spikeCatLabel('splitBrainRunner')} (${bd.splitBrainRunner || 0})`],
        ['modelSwitch', `${spikeCatLabel('modelSwitch')} (${bd.modelSwitch || 0})`],
        ['checkpointRewind', `${spikeCatLabel('checkpointRewind')} (${bd.checkpointRewind || 0})`],
        ['serverCacheMiss', `${spikeCatLabel('serverCacheMiss')} (${bd.serverCacheMiss || 0})`],
        ['ttlExpired', `${spikeCatLabel('ttlExpired')} (${bd.ttlExpired || 0})`],
        ['prefixInvalidated', `${spikeCatLabel('prefixInvalidated')} (${bd.prefixInvalidated || 0})`],
      ].filter(([k]) => k === 'all' || (bd[k] || 0) > 0);

      const filtered = monitor.inspectorSpikeCat === 'all'
        ? spikes
        : spikes.filter((s) => s.category === monitor.inspectorSpikeCat);

      const splitAlert = totals.hasSplitBrain
        ? `<div class="ag-insp-alert">🚨 ${escHtml(t('splitBrainBanner'))}</div>`
        : '';

      const catChips = cats.map(([k, lbl]) =>
        `<button type="button" class="ag-chip${monitor.inspectorSpikeCat === k ? ' is-active' : ''}" data-spike-cat="${k}">${escHtml(lbl)}</button>`
      ).join('');

      const rowsHtml = filtered.length === 0
        ? `<tr><td colspan="7" class="hint">${escHtml(t('noSpikesInSession'))}</td></tr>`
        : filtered.map((sp) => {
            const modelFlow = sp.prevModel && sp.prevModel !== '—' && sp.prevModel !== sp.model
              ? `${escHtml(sp.prevModel)} → <strong>${escHtml(sp.model)}</strong>`
              : `<strong>${escHtml(sp.model)}</strong>`;
            return `
              <tr>
                <td class="num">#${sp.seq}</td>
                <td class="num">${escHtml(sp.tsLabel)}<br><span class="hint">idx ${sp.stepIndex}</span></td>
                <td>${modelFlow}</td>
                <td class="num"><strong style="color:#fca5a5">+${fmtTok(sp.uncachedInput)}</strong><br><span class="hint">${fmtUsd(sp.estimatedUsd)}</span></td>
                <td class="num">${fmtTok(sp.cacheRead)}<br><span class="hint">ctx ${fmtTok(sp.totalContext)}</span></td>
                <td><div class="ag-insp-tool">${escHtml(sp.tool)}: ${escHtml(trunc(sp.summary, 42))}</div></td>
                <td><div class="ag-insp-reason">${escHtml(sp.reason)}</div></td>
              </tr>
            `;
          }).join('');

      inspectorBody.innerHTML = `
        <div class="ag-insp-summary-grid">
          <div class="ag-insp-stat${spikes.length > 0 ? ' is-bad' : ' is-good'}">
            <span>${isEn ? 'Total Spikes (>50K in)' : 'Tổng số lần vỡ cache'}</span>
            <strong>${spikes.length}</strong>
          </div>
          <div class="ag-insp-stat is-bad">
            <span>${isEn ? 'Uncached Burned in Spikes' : 'Uncached đốt vì vỡ cache'}</span>
            <strong>${fmtTok(totalSpikeIn)}</strong>
          </div>
          <div class="ag-insp-stat">
            <span>${isEn ? 'Est. Spike Cost' : 'Chi phí ước tính do vỡ'}</span>
            <strong>${fmtUsd(totalSpikeUsd)}</strong>
          </div>
          <div class="ag-insp-stat">
            <span>${isEn ? 'Latest Context Size' : 'Độ dài Context hiện tại'}</span>
            <strong>${fmtTok(totals.latestContextTokens)}</strong>
          </div>
        </div>
        ${splitAlert}
        <div class="ag-feed-chips">${catChips}</div>
        <div class="ag-insp-table-wrap">
          <table class="ag-insp-table">
            <thead>
              <tr>
                <th class="num">#</th>
                <th class="num">${isEn ? 'Time' : 'Giờ'}</th>
                <th>Model</th>
                <th class="num">Uncached In</th>
                <th class="num">Cache Hit</th>
                <th>${isEn ? 'Tool / Action' : 'Tác vụ'}</th>
                <th>${isEn ? 'Root Cause' : 'Nguyên nhân'}</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      `;

      for (const btn of inspectorBody.querySelectorAll('[data-spike-cat]')) {
        btn.addEventListener('click', () => {
          monitor.inspectorSpikeCat = btn.dataset.spikeCat || 'all';
          renderInspectorContent();
        });
      }
      return;
    }

    // Tab 2: Token & Model Breakdown
    const modelRows = models.length === 0
      ? `<tr><td colspan="7" class="hint">${escHtml(t('tableEmpty'))}</td></tr>`
      : models.map((m) => `
          <tr>
            <td><strong>${escHtml(m.model)}</strong><br><span class="hint">${escHtml(m.rawModel)}</span></td>
            <td class="num">${m.steps}</td>
            <td class="num">${fmtTok(m.uncachedInput)}</td>
            <td class="num">${fmtTok(m.cacheRead)} (${m.cacheHitPct}%)</td>
            <td class="num">${fmtTok(m.outputTokens)}</td>
            <td class="num">${m.spikes > 0 ? `<span class="badge bad">${m.spikes}</span>` : '0'}</td>
            <td class="num"><strong>${fmtTok(m.totalTokens)}</strong><br><span class="hint">${fmtUsd(m.estimatedUsd)}</span></td>
          </tr>
        `).join('');

    const topOps = (snap.recentOps ?? [])
      .filter((op) => op.uncachedInput > 0)
      .slice()
      .sort((a, b) => b.uncachedInput - a.uncachedInput)
      .slice(0, 10);

    const topRows = topOps.length === 0
      ? `<tr><td colspan="5" class="hint">${escHtml(t('tableEmpty'))}</td></tr>`
      : topOps.map((op) => `
          <tr>
            <td class="num">${escHtml(op.tsLabel)}</td>
            <td><strong>${escHtml(op.model)}</strong></td>
            <td class="num"><strong${op.isCacheMissSpike ? ' style="color:#fca5a5"' : ''}>+${fmtTok(op.uncachedInput)}</strong></td>
            <td class="num">${fmtTok(op.cacheRead)}</td>
            <td><div class="ag-insp-tool">${escHtml(op.tool)}: ${escHtml(trunc(op.summary, 48))}</div>${op.cacheMissReason ? `<div class="ag-insp-reason">⚠ ${escHtml(op.cacheMissReason)}</div>` : ''}</td>
          </tr>
        `).join('');

    inspectorBody.innerHTML = `
      <div class="ag-insp-note">💡 ${escHtml(t('tokenFormulaNote'))}</div>
      <div class="ag-insp-summary-grid">
        <div class="ag-insp-stat">
          <span>${t('kpiTotalTokens')}</span>
          <strong>${totals.totalTokens.toLocaleString('en-US')}</strong>
        </div>
        <div class="ag-insp-stat is-bad">
          <span>Uncached Input</span>
          <strong>${fmtTok(totals.uncachedInput)}</strong>
        </div>
        <div class="ag-insp-stat is-good">
          <span>Cache Read (${totals.cacheHitPct}%)</span>
          <strong>${fmtTok(totals.cacheRead)}</strong>
        </div>
        <div class="ag-insp-stat">
          <span>Output · ${fmtUsd(totals.estimatedUsd)}</span>
          <strong>${fmtTok(totals.outputTokens)}</strong>
        </div>
      </div>
      <h2 class="ag-insp-sec-title">${escHtml(t('thModelBreakdown'))}</h2>
      <div class="ag-insp-table-wrap">
        <table class="ag-insp-table">
          <thead>
            <tr>
              <th>Model</th>
              <th class="num">Steps</th>
              <th class="num">Uncached</th>
              <th class="num">Cache Read</th>
              <th class="num">Output</th>
              <th class="num">${isEn ? 'Spikes' : 'Vỡ cache'}</th>
              <th class="num">${isEn ? 'Total / Est.' : 'Tổng / Ước tính'}</th>
            </tr>
          </thead>
          <tbody>${modelRows}</tbody>
        </table>
      </div>
      <h2 class="ag-insp-sec-title">${escHtml(t('thTopSteps'))}</h2>
      <div class="ag-insp-table-wrap">
        <table class="ag-insp-table">
          <thead>
            <tr>
              <th class="num">${isEn ? 'Time' : 'Giờ'}</th>
              <th>Model</th>
              <th class="num">Uncached In</th>
              <th class="num">Cache Hit</th>
              <th>${isEn ? 'Operation' : 'Thao tác'}</th>
            </tr>
          </thead>
          <tbody>${topRows}</tbody>
        </table>
      </div>
    `;
  }

  function openInspector(tab = 'spikes') {
    if (!inspectorDialog || !monitor.snapshot) return;
    monitor.inspectorTab = tab;
    monitor.inspectorSpikeCat = 'all';
    renderInspectorContent();
    if (!inspectorDialog.open) inspectorDialog.showModal();
  }

  if (tabSpikesBtn) {
    tabSpikesBtn.addEventListener('click', () => {
      monitor.inspectorTab = 'spikes';
      renderInspectorContent();
    });
  }
  if (tabTokensBtn) {
    tabTokensBtn.addEventListener('click', () => {
      monitor.inspectorTab = 'tokens';
      renderInspectorContent();
    });
  }

  if (!svg || !sessionSelect) {
    return {
      pinSession() {},
      refreshNow() {},
    };
  }

  function syncPauseUi() {
    const wrap = svg.closest('.ag-svg-wrap');
    if (wrap) wrap.classList.toggle('animations-paused', monitor.animationsPaused);
    if (pauseBtn) {
      pauseBtn.textContent = monitor.animationsPaused ? t('btnResumeAnim') : t('btnPauseAnim');
    }
    try {
      if (monitor.animationsPaused) svg.pauseAnimations();
      else svg.unpauseAnimations();
    } catch {
      // ignore if SVG animations unsupported
    }
  }

  function effectiveSnapshot() {
    if (!monitor.snapshot) return null;
    if (!monitor.replayOverlay) return monitor.snapshot;

    const base = monitor.snapshot;
    const ov = monitor.replayOverlay;
    const nodes = base.nodes.map((n) => {
      const rn = ov.nodeMap.get(n.id);
      if (!rn) {
        return {
          ...n,
          status: 'idle',
          totalTokens: 0,
          uncachedInput: 0,
          cacheRead: 0,
          outputTokens: 0,
          lastAction: t('waitingAction'),
        };
      }
      return {
        ...n,
        status: rn.id === ov.activeNodeId ? (ov.returning ? 'returning' : 'working') : 'done',
        uncachedInput: rn.uncached,
        cacheRead: rn.cache,
        outputTokens: rn.out,
        totalTokens: rn.uncached + rn.cache + rn.out,
        estimatedUsd: Number(rn.usd.toFixed(4)),
        lastAction: rn.lastAction,
      };
    });
    const edges = base.edges.map((e) => ({
      ...e,
      active: e.id === ov.activeEdgeId && !ov.returning,
      returning: e.id === ov.activeEdgeId && ov.returning,
      done: ov.seenEdges.has(e.id) && e.id !== ov.activeEdgeId,
    }));

    const cacheDenom = ov.uncached + ov.cache;
    return {
      ...base,
      isLive: false,
      liveAction: ov.lastLabel || base.liveAction,
      totals: {
        ...base.totals,
        uncachedInput: ov.uncached,
        cacheRead: ov.cache,
        outputTokens: ov.out,
        totalTokens: ov.uncached + ov.cache + ov.out,
        cacheHitPct: cacheDenom > 0 ? Number(((ov.cache / cacheDenom) * 100).toFixed(1)) : 0,
        estimatedUsd: Number(ov.usd.toFixed(2)),
        cacheMissSpikes: ov.spikes,
      },
      activeNodeId: ov.activeNodeId,
      nodes,
      edges,
    };
  }

  function renderTopbarBadge(snap) {
    if (!topbarBadge || !snap) return;
    const activeNode = snap.nodes.find((n) => n.id === snap.activeNodeId);
    const dot = snap.isLive ? 'LIVE' : 'IDLE';
    const who = activeNode && snap.isLive ? `${activeNode.label}` : `${snap.totals.subagentCalls} ${t('subagentWord')}`;
    topbarBadge.dataset.live = String(snap.isLive);
    topbarBadge.innerHTML = `<span class="mini-dot" aria-hidden="true"></span><strong>${dot}</strong><span>${who} · ${fmtTok(snap.totals.totalTokens)} tok</span>`;
  }

  function renderLiveStrip(snap) {
    if (!liveStrip || !liveStripBadge || !liveStripText) return;
    if (monitor.replayOverlay) {
      liveStrip.dataset.live = 'replay';
      liveStripBadge.textContent = `REPLAY ${monitor.replayIndex + 1}/${monitor.snapshot.replayEvents.length}`;
      liveStripText.textContent = monitor.replayOverlay.lastLabel || snap.title;
      return;
    }
    if (snap.isLive) {
      liveStrip.dataset.live = 'true';
      const coord = snap.nodes.find((n) => n.id === 'coordinator');
      liveStripBadge.textContent = `LIVE · ${coord?.model || 'Agent'}`;
      liveStripText.textContent = snap.liveAction || snap.title;
      return;
    }
    liveStrip.dataset.live = 'false';
    liveStripBadge.textContent = 'IDLE';
    liveStripText.textContent = t('liveIdleStrip');
  }

  function buildNodeTextParts(node, box, statusTxt) {
    if (box.h >= 100) {
      const meta = `${statusTxt[node.status] ?? node.status} · ${fmtTok(node.totalTokens)} tok`;
      const third = node.cacheMissSpikes > 0
        ? `⚠ ${node.cacheMissSpikes} ${getUiLang() === 'en' ? 'cache spikes' : 'lần vỡ cache'}`
        : node.totalTokens > 0
          ? `In: ${fmtTok(node.uncachedInput)} · Out: ${fmtTok(node.outputTokens)}`
          : '';
      return { meta, action: node.lastAction, third };
    }
    if (node.kind === 'cli' || node.kind === 'tool') {
      return {
        meta: `${node.callCount} ${t('runsUnit')} · ${statusTxt[node.status] ?? ''}`,
        action: node.lastAction,
        third: '',
      };
    }
    return {
      meta: `${statusTxt[node.status] ?? node.status} · ${fmtTok(node.totalTokens)} tok`,
      action: node.lastAction,
      third: '',
    };
  }

  function renderGraph(snap) {
    const statusTxt = getStatusText();
    const graphKey = [
      snap.edges.map((e) => `${e.id}:${e.active ? 1 : 0}${e.returning ? 1 : 0}${e.done ? 1 : 0}`).join('|'),
      snap.nodes.map((n) => `${n.id}:${n.status}:${n.cacheMissSpikes > 0 ? 1 : 0}`).join('|'),
      monitor.filterNodeId ?? '',
      monitor.animationsPaused ? 1 : 0,
      getUiLang(),
    ].join('||');

    if (graphKey === monitor.lastGraphKey && svg.children.length > 0) {
      // Update node texts in-place so running SVG <animateMotion> energy orbs never restart/stutter
      for (const node of snap.nodes) {
        const box = NODE_LAYOUT[node.id];
        const g = svg.querySelector(`.ag-node[data-node-id="${node.id}"]`);
        if (!box || !g) continue;
        const parts = buildNodeTextParts(node, box, statusTxt);
        const metaEl = g.querySelector('.ag-node-meta');
        const actEl = g.querySelector('.ag-node-action');
        const thirdEl = g.querySelector('.ag-node-third');
        const modelEl = g.querySelector('.ag-model-text');
        if (metaEl) metaEl.textContent = trunc(parts.meta, 25);
        if (actEl) actEl.textContent = trunc(parts.action, 24);
        if (thirdEl) thirdEl.textContent = parts.third;
        if (modelEl) modelEl.textContent = trunc(node.model, 11);
      }
      return;
    }
    monitor.lastGraphKey = graphKey;
    svg.replaceChildren();

    const defs = svgEl('defs');
    const glow = svgEl('filter', { id: 'ag-glow', x: '-30%', y: '-30%', width: '160%', height: '160%' });
    glow.append(svgEl('feGaussianBlur', { stdDeviation: '3.2', result: 'blur' }));
    const merge = svgEl('feMerge');
    merge.append(svgEl('feMergeNode', { in: 'blur' }), svgEl('feMergeNode', { in: 'SourceGraphic' }));
    glow.append(merge);
    defs.append(glow);

    const markers = [
      ['arrow-idle', '#475569'],
      ['arrow-active', '#f09436'],
      ['arrow-return', '#38bdf8'],
      ['arrow-ok', '#22c55e'],
      ['arrow-tool', '#60a5fa'],
      ['arrow-warn', '#ef4444'],
    ];
    for (const [id, color] of markers) {
      const m = svgEl('marker', {
        id,
        viewBox: '0 0 10 10',
        refX: '8.5',
        refY: '5',
        markerWidth: '6.5',
        markerHeight: '6.5',
        orient: 'auto-start-reverse',
      });
      m.append(svgEl('path', { d: 'M 1 1.5 L 9 5 L 1 8.5 z', fill: color }));
      defs.append(m);
    }
    svg.append(defs);

    const edgesGroup = svgEl('g', { class: 'ag-edges' });
    const nodesGroup = svgEl('g', { class: 'ag-nodes' });

    for (const edge of snap.edges) {
      const d = EDGE_PATHS[edge.id];
      if (!d) continue;

      let stateClass = 'idle';
      let markerId = 'arrow-idle';
      if (edge.active) {
        stateClass = 'active';
        markerId = 'arrow-active';
      } else if (edge.returning) {
        stateClass = 'returning';
        markerId = 'arrow-return';
      } else if (edge.done) {
        stateClass = 'done';
        markerId = edge.kind === 'tool' ? 'arrow-tool' : 'arrow-ok';
      }

      const pathId = `ag-path-${edge.id.replace(/[^a-z0-9]/gi, '-')}`;
      if (edge.active || edge.returning) {
        edgesGroup.append(svgEl('path', {
          d,
          class: `ag-edge-glow ${edge.returning ? 'returning' : 'active'}`,
          filter: 'url(#ag-glow)',
        }));
      }

      const path = svgEl('path', {
        id: pathId,
        d,
        class: `ag-edge ag-edge-${stateClass} ag-kind-${edge.kind}`,
        'marker-end': `url(#${markerId})`,
      });
      edgesGroup.append(path);

      if ((edge.active || edge.returning) && !monitor.animationsPaused) {
        for (const begin of ['0s', '0.46s', '0.92s']) {
          const packet = svgEl('circle', {
            r: '4.8',
            class: `ag-packet ${edge.returning ? 'returning' : 'active'}`,
            filter: 'url(#ag-glow)',
          });
          const animAttrs = {
            dur: '1.4s',
            begin,
            repeatCount: 'indefinite',
            rotate: 'auto',
          };
          if (edge.returning) {
            animAttrs.keyPoints = '1;0';
            animAttrs.keyTimes = '0;1';
            animAttrs.calcMode = 'linear';
          }
          const anim = svgEl('animateMotion', animAttrs);
          anim.append(svgEl('mpath', { href: `#${pathId}` }));
          packet.append(anim);
          edgesGroup.append(packet);
        }
      }
    }

    for (const node of snap.nodes) {
      const box = NODE_LAYOUT[node.id];
      if (!box) continue;

      const selected = monitor.filterNodeId === node.id;
      const g = svgEl('g', {
        'data-node-id': node.id,
        class: `ag-node ag-status-${node.status} ag-kind-${node.kind}${selected ? ' is-selected' : ''}`,
        transform: `translate(${box.x}, ${box.y})`,
        tabindex: '0',
        role: 'button',
        'aria-label': `${node.label}, ${statusTxt[node.status] ?? node.status}, ${fmtTok(node.totalTokens)} token`,
        'aria-pressed': String(selected),
      });

      if (node.status === 'working' || node.status === 'returning') {
        g.append(svgEl('rect', {
          x: '-7',
          y: '-7',
          width: box.w + 14,
          height: box.h + 14,
          rx: '14',
          class: `ag-node-pulse-outer ${node.status}`,
        }));
        g.append(svgEl('rect', {
          x: '-3.5',
          y: '-3.5',
          width: box.w + 7,
          height: box.h + 7,
          rx: '11',
          class: `ag-node-pulse ${node.status}`,
          filter: 'url(#ag-glow)',
        }));
      }

      g.append(svgEl('rect', {
        x: '0',
        y: '0',
        width: box.w,
        height: box.h,
        rx: '8',
        class: 'ag-node-box',
      }));

      g.append(svgEl('rect', {
        x: '0',
        y: '0',
        width: '4',
        height: box.h,
        rx: '2',
        class: 'ag-node-stripe',
      }));

      g.append(svgEl('text', { x: '11', y: '21', class: 'ag-node-title' }, trunc(node.label, 19)));

      const modelTxt = trunc(node.model, 11);
      const pillW = Math.max(40, modelTxt.length * 5.8 + 10);
      g.append(svgEl('rect', {
        x: box.w - pillW - 7,
        y: '8',
        width: pillW,
        height: '17',
        rx: '8.5',
        class: 'ag-model-pill',
      }));
      g.append(svgEl('text', {
        x: box.w - pillW / 2 - 7,
        y: '20',
        'text-anchor': 'middle',
        class: 'ag-model-text',
      }, modelTxt));

      const parts = buildNodeTextParts(node, box, statusTxt);
      g.append(svgEl('text', { x: '11', y: '40', class: 'ag-node-meta' }, trunc(parts.meta, 25)));
      g.append(svgEl('text', { x: '11', y: '58', class: 'ag-node-action' }, trunc(parts.action, 24)));
      if (box.h >= 100 && parts.third) {
        g.append(svgEl('text', {
          x: '11',
          y: '82',
          class: `ag-node-third ${node.cacheMissSpikes > 0 ? 'ag-node-warn' : 'ag-node-meta'}`,
        }, parts.third));
      }

      const toggleFilter = () => {
        monitor.filterNodeId = monitor.filterNodeId === node.id ? null : node.id;
        renderAll();
      };
      g.addEventListener('click', toggleFilter);
      g.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          toggleFilter();
        }
      });

      nodesGroup.append(g);
    }

    svg.append(edgesGroup, nodesGroup);
    syncPauseUi();
  }

  function renderKpi(snap) {
    const kpi = document.getElementById('ag-kpi');
    if (!kpi) return;
    const totals = snap.totals;
    const total = Math.max(1, totals.totalTokens);
    const pUn = ((totals.uncachedInput / total) * 100).toFixed(1);
    const pCa = ((totals.cacheRead / total) * 100).toFixed(1);
    const pOut = ((totals.outputTokens / total) * 100).toFixed(1);

    const spikeHtml = totals.cacheMissSpikes > 0
      ? `<button type="button" class="badge bad is-clickable" id="ag-open-spikes-badge" title="${t('clickToInspect')}">⚠ ${totals.cacheMissSpikes} ${t('kpiSpike')} ↗</button>`
      : `<span class="badge ok">${t('kpiCacheOk')}</span>`;

    const bd = totals.cacheMissBreakdown ?? {
      splitBrainRunner: 0,
      modelSwitch: 0,
      ttlExpired: 0,
      serverCacheMiss: 0,
      checkpointRewind: 0,
      prefixInvalidated: 0,
    };
    const parts = [];
    if (bd.splitBrainRunner > 0) parts.push(`${bd.splitBrainRunner}x ${t('cacheSplitBrain')}`);
    if (bd.modelSwitch > 0) parts.push(`${bd.modelSwitch}x ${t('cacheModelSwitch')}`);
    if (bd.ttlExpired > 0) parts.push(`${bd.ttlExpired}x ${t('cacheTtlExpired')}`);
    if (bd.serverCacheMiss > 0) parts.push(`${bd.serverCacheMiss}x ${t('cacheServerMiss')}`);
    if (bd.checkpointRewind > 0) parts.push(`${bd.checkpointRewind}x ${t('cacheCheckpointRewind')}`);
    if (bd.prefixInvalidated > 0) parts.push(`${bd.prefixInvalidated}x ${t('cachePrefixInvalidated')}`);
    const breakdownHtml = totals.cacheMissSpikes > 0 && parts.length > 0
      ? `<button type="button" class="ag-cache-breakdown" id="ag-open-spikes-banner"><span>${t('cacheBreakTitle')} ${parts.join(' · ')}</span><span class="ag-breakdown-cta">${t('clickToInspect')}</span></button>`
      : '';
    const ctxTokens = Number(totals.latestContextTokens || 0);
    const ctxWarnHtml = ctxTokens >= 200_000
      ? `<div class="ag-ctx-warn">${t('ctxHeavyWarn').replace('{k}', String(Math.round(ctxTokens / 1000)))}</div>`
      : '';

    kpi.innerHTML = `
      <div class="ag-kpi-head">
        <button type="button" class="ag-kpi-total-btn" id="ag-open-tokens-total" title="${t('clickToInspect')}">
          <span class="ag-kpi-label">${t('kpiTotalTokens')}</span>
          <strong class="ag-kpi-total">${totals.totalTokens.toLocaleString('en-US')}</strong>
          <span class="ag-kpi-total-sub">${t('clickToInspect')}</span>
        </button>
        <div class="ag-kpi-badges">
          <span class="badge ok">Cache Hit ${totals.cacheHitPct}%</span>
          <span class="badge" title="Estimated USD across model tiers">${fmtUsd(totals.estimatedUsd)}</span>
          ${spikeHtml}
        </div>
      </div>
      ${breakdownHtml}
      ${ctxWarnHtml}
      <div class="ag-stack-bar" role="img" aria-label="Token ratio">
        <span class="bar-uncached" style="width:${pUn}%"></span>
        <span class="bar-cache" style="width:${pCa}%"></span>
        <span class="bar-output" style="width:${pOut}%"></span>
      </div>
      <div class="ag-kpi-stats">
        <div><i class="dot-uncached"></i><span>Uncached In</span><strong>${fmtTok(totals.uncachedInput)}</strong></div>
        <div><i class="dot-cache"></i><span>Cache Read</span><strong>${fmtTok(totals.cacheRead)}</strong></div>
        <div><i class="dot-output"></i><span>Output</span><strong>${fmtTok(totals.outputTokens)}</strong></div>
        <div><span>${t('kpiSubSteps')}</span><strong>${totals.subagentCalls} / ${totals.stepCount}</strong></div>
      </div>
      <div class="ag-kpi-actions">
        <button type="button" class="btn btn-sm" id="ag-btn-inspect-tokens">📊 ${t('btnInspectTokens')}</button>
        <button type="button" class="btn btn-sm${totals.cacheMissSpikes > 0 ? ' btn-spike-alert' : ''}" id="ag-btn-inspect-spikes">⚠ ${t('btnInspectSpikes')} (${totals.cacheMissSpikes})</button>
      </div>
    `;

    kpi.querySelector('#ag-open-tokens-total')?.addEventListener('click', () => openInspector('tokens'));
    kpi.querySelector('#ag-btn-inspect-tokens')?.addEventListener('click', () => openInspector('tokens'));
    kpi.querySelector('#ag-open-spikes-badge')?.addEventListener('click', () => openInspector('spikes'));
    kpi.querySelector('#ag-open-spikes-banner')?.addEventListener('click', () => openInspector('spikes'));
    kpi.querySelector('#ag-btn-inspect-spikes')?.addEventListener('click', () => openInspector('spikes'));
  }

  function renderAgentTable(snap) {
    const tbody = document.getElementById('ag-agent-tbody');
    if (!tbody) return;
    tbody.replaceChildren();

    const rows = snap.nodes
      .filter((n) => n.kind !== 'user' && (n.totalTokens > 0 || n.callCount > 0 || n.status !== 'idle'))
      .sort((a, b) => b.totalTokens - a.totalTokens || b.callCount - a.callCount);

    if (rows.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.textContent = t('tableEmpty');
      td.className = 'hint';
      tr.append(td);
      tbody.append(tr);
      return;
    }

    for (const n of rows) {
      const tr = document.createElement('tr');
      tr.className = `ag-row-status-${n.status}${monitor.filterNodeId === n.id ? ' is-selected' : ''}`;
      tr.tabIndex = 0;

      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = n.label;

      const cModel = document.createElement('td');
      cModel.textContent = n.model;

      const cIn = document.createElement('td');
      cIn.textContent = n.kind === 'cli' || n.kind === 'tool' ? `${n.callCount}x` : fmtTok(n.uncachedInput);

      const cCache = document.createElement('td');
      cCache.textContent = n.kind === 'cli' || n.kind === 'tool' ? '—' : fmtTok(n.cacheRead);

      const cOut = document.createElement('td');
      cOut.textContent = n.kind === 'cli' || n.kind === 'tool' ? '—' : fmtTok(n.outputTokens);

      const cUsd = document.createElement('td');
      cUsd.textContent = n.kind === 'cli' ? '0đ' : n.kind === 'tool' ? 'Tool' : fmtUsd(n.estimatedUsd);

      tr.append(th, cModel, cIn, cCache, cOut, cUsd);
      const toggle = () => {
        monitor.filterNodeId = monitor.filterNodeId === n.id ? null : n.id;
        renderAll();
      };
      tr.addEventListener('click', toggle);
      tr.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' || ev.key === ' ') {
          ev.preventDefault();
          toggle();
        }
      });
      tbody.append(tr);
    }
  }

  function renderOpFeed(snap) {
    const feed = document.getElementById('ag-op-feed');
    const filterInfo = document.getElementById('ag-feed-filter');
    if (!feed) return;

    if (filterInfo) {
      if (monitor.filterNodeId) {
        filterInfo.hidden = false;
        filterInfo.innerHTML = `<span>${t('filteringLabel')} <strong></strong></span><button type="button" class="btn btn-sm" id="ag-clear-filter">${t('showAll')}</button>`;
        filterInfo.querySelector('strong').textContent = monitor.filterNodeId;
        filterInfo.querySelector('#ag-clear-filter').addEventListener('click', () => {
          monitor.filterNodeId = null;
          renderAll();
        });
      } else {
        filterInfo.hidden = true;
      }
    }

    const allByNode = monitor.filterNodeId
      ? snap.recentOps.filter((op) => op.nodeId === monitor.filterNodeId)
      : snap.recentOps;

    const spikeItems = (snap.cacheMissEvents ?? []).filter((sp) => !monitor.filterNodeId || sp.nodeId === monitor.filterNodeId);
    const errCount = allByNode.filter((op) => op.isError).length;
    const cliCount = allByNode.filter((op) => op.isZeroToken).length;

    if (feedChips) {
      const chipAll = feedChips.querySelector('#ag-chip-all');
      const chipSpikes = feedChips.querySelector('#ag-chip-spikes');
      const chipErrors = feedChips.querySelector('#ag-chip-errors');
      const chipCli = feedChips.querySelector('#ag-chip-cli');
      if (chipAll) {
        chipAll.textContent = `${t('feedFilterAll')} (${allByNode.length})`;
        chipAll.classList.toggle('is-active', monitor.feedMode === 'all');
      }
      if (chipSpikes) {
        chipSpikes.textContent = `${t('feedFilterSpikes')} (${spikeItems.length})`;
        chipSpikes.classList.toggle('is-active', monitor.feedMode === 'spikes');
        chipSpikes.classList.toggle('has-spikes', spikeItems.length > 0);
      }
      if (chipErrors) {
        chipErrors.textContent = `${t('feedFilterErrors')} (${errCount})`;
        chipErrors.classList.toggle('is-active', monitor.feedMode === 'errors');
      }
      if (chipCli) {
        chipCli.textContent = `${t('feedFilterCli')} (${cliCount})`;
        chipCli.classList.toggle('is-active', monitor.feedMode === 'cli');
      }
    }

    let items = allByNode;
    if (monitor.feedMode === 'spikes') {
      items = spikeItems
        .slice()
        .reverse()
        .map((sp) => ({
          id: sp.id,
          tsLabel: sp.tsLabel,
          nodeLabel: sp.nodeLabel,
          tool: sp.tool,
          summary: sp.summary,
          uncachedInput: sp.uncachedInput,
          cacheRead: sp.cacheRead,
          outputTokens: sp.outputTokens,
          totalTokens: sp.uncachedInput + sp.cacheRead + sp.outputTokens,
          isZeroToken: false,
          isCacheMissSpike: true,
          cacheMissReason: sp.reason,
          isError: false,
        }));
    } else if (monitor.feedMode === 'errors') {
      items = allByNode.filter((op) => op.isError);
    } else if (monitor.feedMode === 'cli') {
      items = allByNode.filter((op) => op.isZeroToken);
    }

    feed.replaceChildren();
    if (items.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = t('feedEmpty');
      feed.append(empty);
      return;
    }

    for (const op of items.slice(0, 45)) {
      const card = document.createElement('div');
      card.className = `ag-op-item${op.isCacheMissSpike ? ' is-spike' : ''}${op.isError ? ' is-error' : ''}`;

      const top = document.createElement('div');
      top.className = 'ag-op-top';
      const left = document.createElement('span');
      left.innerHTML = `<time></time> <strong class="ag-op-node"></strong> · <span class="ag-op-tool"></span>`;
      left.querySelector('time').textContent = op.tsLabel;
      left.querySelector('.ag-op-node').textContent = op.nodeLabel;
      left.querySelector('.ag-op-tool').textContent = op.tool;

      const right = document.createElement('span');
      if (op.isZeroToken) {
        right.className = 'badge ok';
        right.textContent = '0 tokens';
      } else {
        right.className = `badge${op.isCacheMissSpike ? ' bad' : ''}`;
        right.textContent = op.totalTokens > 0
          ? `+${fmtTok(op.uncachedInput)} in · ${fmtTok(op.cacheRead)} cache · +${fmtTok(op.outputTokens)} out`
          : '0 tok';
      }
      top.append(left, right);

      const sum = document.createElement('div');
      sum.className = 'ag-op-summary';
      sum.textContent = op.summary;
      card.append(top, sum);

      if (op.cacheMissReason) {
        const reasonEl = document.createElement('div');
        reasonEl.className = 'ag-spike-reason';
        reasonEl.textContent = `⚠ ${op.cacheMissReason}`;
        card.append(reasonEl);
      }

      feed.append(card);
    }
  }

  function renderAll() {
    const snap = effectiveSnapshot();
    if (!snap) return;

    if (livePill) {
      if (monitor.replayOverlay) {
        livePill.dataset.state = 'replay';
        livePill.textContent = `REPLAY (${monitor.replayIndex + 1}/${monitor.snapshot.replayEvents.length})`;
      } else if (snap.isLive) {
        livePill.dataset.state = 'live';
        livePill.textContent = t('pillLive');
      } else {
        livePill.dataset.state = 'idle';
        livePill.textContent = t('pillIdle');
      }
    }

    renderTopbarBadge(snap);
    renderLiveStrip(snap);
    renderGraph(snap);
    renderKpi(snap);
    renderAgentTable(snap);
    renderOpFeed(snap);
    if (inspectorDialog?.open) renderInspectorContent();
  }

  function stopReplay() {
    if (monitor.replayTimer) {
      clearInterval(monitor.replayTimer);
      monitor.replayTimer = null;
    }
    monitor.replayIndex = -1;
    monitor.replayOverlay = null;
    if (replayBtn) replayBtn.textContent = t('btnReplay');
    renderAll();
  }

  function startReplay() {
    const events = monitor.snapshot?.replayEvents ?? [];
    if (!events.length) return;
    if (monitor.replayTimer) {
      stopReplay();
      return;
    }

    const ovState = {
      activeNodeId: 'user',
      activeEdgeId: 'user->coord',
      returning: false,
      lastLabel: '',
      seenEdges: new Set(),
      nodeMap: new Map(),
      uncached: 0,
      cache: 0,
      out: 0,
      usd: 0,
      spikes: 0,
    };
    monitor.replayOverlay = ovState;
    monitor.replayIndex = -1;
    if (replayBtn) replayBtn.textContent = t('btnStopReplay');

    const step = () => {
      monitor.replayIndex += 1;
      if (monitor.replayIndex >= events.length) {
        clearInterval(monitor.replayTimer);
        monitor.replayTimer = null;
        if (replayBtn) replayBtn.textContent = t('btnReplay');
        ovState.activeNodeId = null;
        ovState.activeEdgeId = null;
        renderAll();
        return;
      }
      const ev = events[monitor.replayIndex];
      ovState.activeNodeId = ev.nodeId;
      ovState.activeEdgeId = ev.edgeId;
      ovState.returning = ev.returning;
      ovState.lastLabel = ev.label;
      if (ev.edgeId) ovState.seenEdges.add(ev.edgeId);

      const prev = ovState.nodeMap.get(ev.nodeId) ?? { id: ev.nodeId, uncached: 0, cache: 0, out: 0, usd: 0, lastAction: '' };
      prev.uncached += ev.uncachedDelta;
      prev.cache += ev.cacheDelta;
      prev.out += ev.outDelta;
      prev.usd += ev.usdDelta;
      prev.lastAction = ev.label;
      ovState.nodeMap.set(ev.nodeId, prev);

      ovState.uncached += ev.uncachedDelta;
      ovState.cache += ev.cacheDelta;
      ovState.out += ev.outDelta;
      ovState.usd += ev.usdDelta;
      if (ev.isCacheMissSpike) ovState.spikes += 1;
      renderAll();
    };

    step();
    monitor.replayTimer = setInterval(step, 340);
  }

  async function loadSessions() {
    const res = await fetch('/api/telemetry/sessions').then((r) => r.json());
    if (!res.ok) return;
    monitor.sessions = res.sessions ?? [];
    const prev = monitor.selectedCid;
    sessionSelect.replaceChildren();

    const autoOpt = document.createElement('option');
    autoOpt.value = 'auto';
    autoOpt.textContent = t('sessionAutoOpt');
    sessionSelect.append(autoOpt);

    for (const s of monitor.sessions) {
      const o = document.createElement('option');
      o.value = s.id;
      const d = new Date(s.updatedAtMs);
      const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
      o.textContent = `${s.isLive ? '● ' : ''}[${hm}] ${trunc(s.title, 36)} · ${fmtTok(s.totalTokens)} tok (${s.subagentCount} sub)`;
      sessionSelect.append(o);
    }

    if ([...sessionSelect.options].some((o) => o.value === prev)) {
      sessionSelect.value = prev;
    } else {
      sessionSelect.value = 'auto';
      monitor.selectedCid = 'auto';
    }
  }

  function connectStream() {
    if (monitor.eventSource) {
      monitor.eventSource.close();
      monitor.eventSource = null;
    }
    const cidParam = encodeURIComponent(monitor.selectedCid || 'auto');
    const es = new EventSource(`/api/telemetry/stream?cid=${cidParam}`);
    monitor.eventSource = es;
    es.addEventListener('snapshot', (ev) => {
      try {
        monitor.snapshot = JSON.parse(ev.data);
        if (!monitor.replayOverlay) renderAll();
      } catch {
        // ignore malformed frame
      }
    });
  }

  async function refreshNow() {
    const cidParam = encodeURIComponent(monitor.selectedCid || 'auto');
    const res = await fetch(`/api/telemetry/snapshot?cid=${cidParam}`).then((r) => r.json());
    if (res.ok && res.snapshot) {
      monitor.snapshot = res.snapshot;
      if (!monitor.replayOverlay) renderAll();
    }
  }

  function openPopout() {
    const targetCid = monitor.selectedCid !== 'auto'
      ? monitor.selectedCid
      : monitor.snapshot?.sessionId && monitor.snapshot.sessionId !== 'none'
        ? monitor.snapshot.sessionId
        : 'auto';
    window.open(
      `/monitor?cid=${encodeURIComponent(targetCid)}`,
      'studio-agent-monitor',
      'width=1140,height=800,menubar=no,toolbar=no,location=no'
    );
  }

  sessionSelect.addEventListener('change', () => {
    stopReplay();
    monitor.selectedCid = sessionSelect.value;
    monitor.filterNodeId = null;
    connectStream();
  });

  if (replayBtn) replayBtn.addEventListener('click', startReplay);
  if (pauseBtn) {
    pauseBtn.addEventListener('click', () => {
      monitor.animationsPaused = !monitor.animationsPaused;
      renderAll();
    });
  }
  if (popoutBtn) popoutBtn.addEventListener('click', openPopout);
  if (topbarPopoutBtn) topbarPopoutBtn.addEventListener('click', openPopout);
  if (refreshBtn) {
    refreshBtn.addEventListener('click', () => {
      const label = getUiLang() === 'en' ? 'Refreshing…' : 'Đang làm mới…';
      withButtonLoading(refreshBtn, label, async () => {
        await loadSessions();
        await refreshNow();
      });
    });
  }
  if (feedChips) {
    feedChips.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-feed-mode]');
      if (!btn) return;
      monitor.feedMode = btn.dataset.feedMode || 'all';
      renderOpFeed(effectiveSnapshot());
    });
  }
  if (topbarBadge) {
    topbarBadge.addEventListener('click', () => {
      if (onOpenTab) onOpenTab();
    });
  }

  syncPauseUi();
  onUiLangChange(() => {
    loadSessions().catch(() => {});
    renderAll();
    syncPauseUi();
  });
  loadSessions().then(connectStream).catch(() => {});

  return {
    pinSession(cid) {
      if (!cid) return;
      stopReplay();
      monitor.selectedCid = cid;
      loadSessions().then(connectStream).catch(() => {});
    },
    refreshNow() {
      refreshNow().catch(() => {});
    },
  };
}
