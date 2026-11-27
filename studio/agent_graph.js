import { getStatusText, getUiLang, onUiLangChange, t } from '/i18n.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

const NODE_LAYOUT = {
  user: { x: 14, y: 198, w: 146, h: 92 },
  coordinator: { x: 200, y: 184, w: 196, h: 120 },
  'channel-analyst': { x: 454, y: 14, w: 204, h: 82 },
  'script-architect': { x: 454, y: 118, w: 204, h: 82 },
  'scene-builder': { x: 454, y: 222, w: 204, h: 82 },
  'director-qa': { x: 454, y: 326, w: 204, h: 82 },
  browser: { x: 200, y: 384, w: 196, h: 92 },
  'cli-audio': { x: 716, y: 118, w: 198, h: 82 },
  'cli-qa': { x: 716, y: 222, w: 198, h: 82 },
  'pipeline-runner': { x: 716, y: 326, w: 198, h: 82 },
  'cli-master': { x: 716, y: 422, w: 198, h: 66 },
};

const EDGE_PATHS = {
  'user->coord': 'M 160 244 L 200 244',
  'coord->channel-analyst': 'M 396 204 C 428 204, 426 55, 454 55',
  'coord->script-architect': 'M 396 226 C 426 226, 428 159, 454 159',
  'coord->scene-builder': 'M 396 248 C 426 248, 428 263, 454 263',
  'coord->director-qa': 'M 396 272 C 426 272, 428 367, 454 367',
  'coord->browser': 'M 298 304 L 298 384',
  'coord->cli-audio': 'M 396 210 C 420 140, 430 108, 454 108 L 664 108 C 686 108, 694 134, 716 156',
  'coord->cli-qa': 'M 396 236 C 420 218, 430 212, 454 212 L 664 212 C 686 212, 694 238, 716 260',
  'coord->pipeline-runner': 'M 396 262 C 420 300, 430 316, 454 316 L 664 316 C 686 316, 694 342, 716 364',
  'coord->cli-master': 'M 396 292 C 426 448, 646 455, 716 455',
  'qa->builder': 'M 658 355 C 694 355, 694 274, 658 274',
};

const STATUS_TEXT = {
  idle: 'Chờ việc',
  working: 'Đang chạy',
  returning: 'Trả kết quả',
  done: 'Hoàn tất',
  warning: 'Cảnh báo',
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
    animationsPaused: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    replayTimer: null,
    replayIndex: -1,
    replayOverlay: null,
    eventSource: null,
    isPopout,
  };

  if (isPopout) {
    document.body.classList.add('monitor-popout');
    document.title = 'Agent & Token Monitor · Studio';
    const panel = document.getElementById('panel-monitor');
    if (panel) {
      panel.hidden = false;
      panel.tabIndex = 0;
    }
  }

  const svg = document.getElementById('ag-svg');
  const sessionSelect = document.getElementById('ag-session-select');
  const livePill = document.getElementById('ag-live-pill');
  const replayBtn = document.getElementById('ag-replay-btn');
  const pauseBtn = document.getElementById('ag-pause-btn');
  const popoutBtn = document.getElementById('ag-popout-btn');
  const refreshBtn = document.getElementById('ag-refresh-btn');
  const topbarBadge = document.getElementById('topbar-telemetry-badge');
  const topbarPopoutBtn = document.getElementById('topbar-popout-btn');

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
      if (!rn) return { ...n, status: 'idle', totalTokens: 0, uncachedInput: 0, cacheRead: 0, outputTokens: 0, lastAction: t('waitingAction') };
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

  function renderGraph(snap) {
    svg.replaceChildren();

    const defs = svgEl('defs');
    const markers = [
      ['arrow-idle', '#475569'],
      ['arrow-active', '#f09436'],
      ['arrow-return', '#38bdf8'],
      ['arrow-ok', '#22c55e'],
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
        markerId = 'arrow-ok';
      }

      const pathId = `ag-path-${edge.id.replace(/[^a-z0-9]/gi, '-')}`;
      const path = svgEl('path', {
        id: pathId,
        d,
        class: `ag-edge ag-edge-${stateClass} ag-kind-${edge.kind}`,
        'marker-end': `url(#${markerId})`,
      });
      edgesGroup.append(path);

      if ((edge.active || edge.returning) && !monitor.animationsPaused) {
        const packet = svgEl('circle', {
          r: '4.5',
          class: `ag-packet ${edge.returning ? 'returning' : 'active'}`,
        });
        const animAttrs = {
          dur: '1.4s',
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

    const statusTxt = getStatusText();
    for (const node of snap.nodes) {
      const box = NODE_LAYOUT[node.id];
      if (!box) continue;

      const selected = monitor.filterNodeId === node.id;
      const g = svgEl('g', {
        class: `ag-node ag-status-${node.status} ag-kind-${node.kind}${selected ? ' is-selected' : ''}`,
        transform: `translate(${box.x}, ${box.y})`,
        tabindex: '0',
        role: 'button',
        'aria-label': `${node.label}, ${statusTxt[node.status] ?? node.status}, ${fmtTok(node.totalTokens)} token`,
        'aria-pressed': String(selected),
      });

      if (node.status === 'working' || node.status === 'returning') {
        g.append(svgEl('rect', {
          x: '-4',
          y: '-4',
          width: box.w + 8,
          height: box.h + 8,
          rx: '12',
          class: `ag-node-pulse ${node.status}`,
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

      // Top status bar accent
      g.append(svgEl('rect', {
        x: '0',
        y: '0',
        width: '4',
        height: box.h,
        rx: '2',
        class: 'ag-node-stripe',
      }));

      g.append(svgEl('text', { x: '11', y: '21', class: 'ag-node-title' }, trunc(node.label, 19)));

      // Model badge pill top-right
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

      if (box.h >= 78) {
        const subText = node.kind === 'cli'
          ? `${node.callCount} ${t('runsUnit')}`
          : `${statusTxt[node.status] ?? node.status} · ${fmtTok(node.totalTokens)} tok`;
        g.append(svgEl('text', { x: '12', y: '41', class: 'ag-node-meta' }, trunc(subText, 24)));
        g.append(svgEl('text', { x: '12', y: '60', class: 'ag-node-action' }, trunc(node.lastAction, 23)));
        if (box.h >= 100 && node.cacheMissSpikes > 0) {
          g.append(svgEl('text', { x: '12', y: '82', class: 'ag-node-warn' }, `⚠ ${node.cacheMissSpikes} ${getUiLang() === 'en' ? 'cache spikes' : 'lần vỡ cache'}`));
        } else if (box.h >= 100 && node.totalTokens > 0) {
          g.append(svgEl('text', { x: '12', y: '82', class: 'ag-node-meta' }, `In: ${fmtTok(node.uncachedInput)} · Out: ${fmtTok(node.outputTokens)}`));
        }
      } else {
        g.append(svgEl('text', { x: '12', y: '41', class: 'ag-node-meta' }, `${node.callCount} ${t('runsUnit')} · ${statusTxt[node.status] ?? ''}`));
        g.append(svgEl('text', { x: '12', y: '57', class: 'ag-node-action' }, trunc(node.lastAction, 21)));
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
      ? `<span class="badge bad">⚠ ${totals.cacheMissSpikes} ${t('kpiSpike')}</span>`
      : `<span class="badge ok">${t('kpiCacheOk')}</span>`;

    kpi.innerHTML = `
      <div class="ag-kpi-head">
        <div>
          <span class="ag-kpi-label">${t('kpiTotalTokens')}</span>
          <strong class="ag-kpi-total">${totals.totalTokens.toLocaleString('en-US')}</strong>
        </div>
        <div class="ag-kpi-badges">
          <span class="badge ok">Cache Hit ${totals.cacheHitPct}%</span>
          <span class="badge" title="Estimated USD across model tiers">${fmtUsd(totals.estimatedUsd)}</span>
          ${spikeHtml}
        </div>
      </div>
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
    `;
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
      cIn.textContent = n.kind === 'cli' ? '0' : fmtTok(n.uncachedInput);

      const cCache = document.createElement('td');
      cCache.textContent = n.kind === 'cli' ? '0' : fmtTok(n.cacheRead);

      const cOut = document.createElement('td');
      cOut.textContent = n.kind === 'cli' ? '0' : fmtTok(n.outputTokens);

      const cUsd = document.createElement('td');
      cUsd.textContent = n.kind === 'cli' ? '0đ' : fmtUsd(n.estimatedUsd);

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

    const items = monitor.filterNodeId
      ? snap.recentOps.filter((op) => op.nodeId === monitor.filterNodeId)
      : snap.recentOps;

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
    renderGraph(snap);
    renderKpi(snap);
    renderAgentTable(snap);
    renderOpFeed(snap);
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

    const state = {
      activeNodeId: 'user',
      activeEdgeId: 'user->coord',
      returning: false,
      seenEdges: new Set(),
      nodeMap: new Map(),
      uncached: 0,
      cache: 0,
      out: 0,
      usd: 0,
      spikes: 0,
    };
    monitor.replayOverlay = state;
    monitor.replayIndex = -1;
    if (replayBtn) replayBtn.textContent = t('btnStopReplay');

    const step = () => {
      monitor.replayIndex += 1;
      if (monitor.replayIndex >= events.length) {
        clearInterval(monitor.replayTimer);
        monitor.replayTimer = null;
        if (replayBtn) replayBtn.textContent = t('btnReplay');
        state.activeNodeId = null;
        state.activeEdgeId = null;
        renderAll();
        return;
      }
      const ev = events[monitor.replayIndex];
      state.activeNodeId = ev.nodeId;
      state.activeEdgeId = ev.edgeId;
      state.returning = ev.returning;
      if (ev.edgeId) state.seenEdges.add(ev.edgeId);

      const prev = state.nodeMap.get(ev.nodeId) ?? { id: ev.nodeId, uncached: 0, cache: 0, out: 0, usd: 0, lastAction: '' };
      prev.uncached += ev.uncachedDelta;
      prev.cache += ev.cacheDelta;
      prev.out += ev.outDelta;
      prev.usd += ev.usdDelta;
      prev.lastAction = ev.label;
      state.nodeMap.set(ev.nodeId, prev);

      state.uncached += ev.uncachedDelta;
      state.cache += ev.cacheDelta;
      state.out += ev.outDelta;
      state.usd += ev.usdDelta;
      if (ev.isCacheMissSpike) state.spikes += 1;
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
      'width=1120,height=760,menubar=no,toolbar=no,location=no'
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
    refreshBtn.addEventListener('click', async () => {
      await loadSessions();
      await refreshNow();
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
