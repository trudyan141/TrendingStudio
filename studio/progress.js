/**
 * Unified loading, button-busy, global sticky activity bar, inline progress cards,
 * XHR upload progress, and server /api/progress poller for TrendingStudio.
 */

export function fmtElapsed(ms) {
  const totalSec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const s = String(totalSec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

const activeTasks = new Map();
let globalTimer = null;
let taskSeq = 0;

function renderGlobalBar() {
  const bar = document.getElementById('studio-activity-bar');
  if (!bar) return;
  if (activeTasks.size === 0) {
    bar.hidden = true;
    if (globalTimer) {
      clearInterval(globalTimer);
      globalTimer = null;
    }
    return;
  }

  const tasks = [...activeTasks.values()];
  const current = tasks[tasks.length - 1];
  bar.hidden = false;

  const titleEl = document.getElementById('activity-title');
  const detailEl = document.getElementById('activity-detail');
  const pctEl = document.getElementById('activity-pct');
  const elapsedEl = document.getElementById('activity-elapsed');
  const extraEl = document.getElementById('activity-extra');
  const fillEl = document.getElementById('activity-fill');

  if (titleEl) titleEl.textContent = current.title || '';
  if (detailEl) detailEl.textContent = current.detail || '';

  const hasPct = typeof current.pct === 'number' && Number.isFinite(current.pct) && !current.indeterminate;
  const clamped = hasPct ? Math.max(0, Math.min(100, Math.round(current.pct))) : null;

  if (pctEl) {
    pctEl.textContent = clamped != null ? `${clamped}%` : '';
    pctEl.hidden = clamped == null;
  }
  if (elapsedEl) elapsedEl.textContent = fmtElapsed(Date.now() - current.startedAt);
  if (extraEl) {
    if (tasks.length > 1) {
      extraEl.hidden = false;
      extraEl.textContent = `+${tasks.length - 1}`;
    } else {
      extraEl.hidden = true;
    }
  }
  if (fillEl) {
    if (clamped != null) {
      fillEl.classList.remove('is-indeterminate');
      fillEl.style.width = `${Math.max(4, clamped)}%`;
    } else {
      fillEl.classList.add('is-indeterminate');
      fillEl.style.width = '38%';
    }
  }

  if (!globalTimer) {
    globalTimer = setInterval(renderGlobalBar, 500);
  }
}

export function startGlobalTask({ title, detail = '', pct = null, indeterminate = true } = {}) {
  const id = `t_${Date.now()}_${++taskSeq}`;
  activeTasks.set(id, {
    id,
    title: title || 'Đang xử lý…',
    detail,
    pct,
    indeterminate: pct != null ? false : Boolean(indeterminate),
    startedAt: Date.now(),
  });
  renderGlobalBar();

  const finish = () => {
    activeTasks.delete(id);
    renderGlobalBar();
  };

  return {
    update(patch = {}) {
      const cur = activeTasks.get(id);
      if (!cur) return;
      if (patch.title !== undefined) cur.title = patch.title;
      if (patch.detail !== undefined) cur.detail = patch.detail;
      if (patch.pct !== undefined) {
        cur.pct = patch.pct;
        if (patch.pct != null && patch.indeterminate === undefined) cur.indeterminate = false;
      }
      if (patch.indeterminate !== undefined) cur.indeterminate = Boolean(patch.indeterminate);
      renderGlobalBar();
    },
    done: finish,
    fail: finish,
  };
}

export function createInlineProgress({ title, detail = '', pct = null, indeterminate = true } = {}) {
  const startedAt = Date.now();
  const el = document.createElement('div');
  el.className = 'inline-progress';
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');

  const head = document.createElement('div');
  head.className = 'inline-prog-head';

  const left = document.createElement('div');
  left.className = 'inline-prog-left';
  const spin = document.createElement('span');
  spin.className = 'spin-ring';
  spin.setAttribute('aria-hidden', 'true');
  const titleEl = document.createElement('strong');
  left.append(spin, titleEl);

  const right = document.createElement('div');
  right.className = 'inline-prog-meta';
  const pctEl = document.createElement('span');
  const elapsedEl = document.createElement('span');
  elapsedEl.textContent = '00:00';
  right.append(pctEl, elapsedEl);

  head.append(left, right);

  const track = document.createElement('div');
  track.className = 'inline-prog-track';
  const fill = document.createElement('div');
  fill.className = 'inline-prog-fill';
  track.append(fill);

  const detailEl = document.createElement('p');
  detailEl.className = 'inline-prog-detail';

  el.append(head, track, detailEl);

  let state = {
    title: title || 'Đang xử lý…',
    detail,
    pct,
    indeterminate: pct != null ? false : Boolean(indeterminate),
  };

  const apply = () => {
    titleEl.textContent = state.title || '';
    detailEl.textContent = state.detail || '';
    detailEl.hidden = !state.detail;
    const hasPct = typeof state.pct === 'number' && Number.isFinite(state.pct) && !state.indeterminate;
    const clamped = hasPct ? Math.max(0, Math.min(100, Math.round(state.pct))) : null;
    pctEl.textContent = clamped != null ? `${clamped}%` : '';
    pctEl.hidden = clamped == null;
    elapsedEl.textContent = fmtElapsed(Date.now() - startedAt);
    if (clamped != null) {
      fill.classList.remove('is-indeterminate');
      fill.style.width = `${Math.max(4, clamped)}%`;
    } else {
      fill.classList.add('is-indeterminate');
      fill.style.width = '38%';
    }
  };

  apply();
  const timer = setInterval(() => {
    if (!el.isConnected) return;
    elapsedEl.textContent = fmtElapsed(Date.now() - startedAt);
  }, 500);

  return {
    el,
    update(patch = {}) {
      if (patch.title !== undefined) state.title = patch.title;
      if (patch.detail !== undefined) state.detail = patch.detail;
      if (patch.pct !== undefined) {
        state.pct = patch.pct;
        if (patch.pct != null && patch.indeterminate === undefined) state.indeterminate = false;
      }
      if (patch.indeterminate !== undefined) state.indeterminate = Boolean(patch.indeterminate);
      apply();
    },
    remove() {
      clearInterval(timer);
      el.remove();
    },
  };
}

export function pollServerProgress(opId, onUpdate, intervalMs = 450) {
  if (!opId) return () => {};
  let stopped = false;
  const tick = async () => {
    if (stopped) return;
    try {
      const r = await fetch(`/api/progress?id=${encodeURIComponent(opId)}`);
      if (!r.ok || stopped) return;
      const data = await r.json();
      if (!stopped && data?.ok && data.progress) {
        onUpdate?.(data.progress);
      }
    } catch {
      // ignore transient poll errors
    }
  };
  void tick();
  const timer = setInterval(() => { void tick(); }, intervalMs);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}

export async function withButtonLoading(btn, loadingText, fn) {
  if (!btn) return fn();
  const prevText = btn.textContent;
  const prevDisabled = btn.disabled;
  btn.disabled = true;
  btn.classList.add('is-loading');
  btn.setAttribute('aria-busy', 'true');
  if (loadingText) btn.textContent = loadingText;
  try {
    return await fn();
  } finally {
    btn.classList.remove('is-loading');
    btn.removeAttribute('aria-busy');
    btn.textContent = prevText;
    btn.disabled = prevDisabled;
  }
}

export function uploadWithProgress(url, file, headers = {}, onPct = () => {}) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url);
    for (const [k, v] of Object.entries(headers)) {
      xhr.setRequestHeader(k, String(v));
    }
    xhr.upload.addEventListener('progress', (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onPct(Math.round((ev.loaded / ev.total) * 100));
      }
    });
    xhr.addEventListener('load', () => {
      try {
        resolve(JSON.parse(xhr.responseText || '{}'));
      } catch (err) {
        reject(new Error(`Invalid server response (${xhr.status}): ${err.message}`));
      }
    });
    xhr.addEventListener('error', () => reject(new Error('Network error during file upload')));
    xhr.addEventListener('abort', () => reject(new Error('Upload aborted')));
    xhr.send(file);
  });
}

export function parseJobProgress(output) {
  const text = String(output || '');
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const lastLine = lines.length > 0 ? lines[lines.length - 1] : '';
  let pct = null;
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i];
    const pctMatch = /(?:^|\s)(\d{1,3})\s*%/.exec(line);
    if (pctMatch) {
      const val = Number(pctMatch[1]);
      if (val >= 0 && val <= 100) {
        pct = val;
        break;
      }
    }
    const ratioMatch = /\b(\d+)\s*\/\s*(\d+)\b/.exec(line);
    if (ratioMatch) {
      const num = Number(ratioMatch[1]);
      const den = Number(ratioMatch[2]);
      if (den > 0 && num <= den) {
        pct = Math.max(0, Math.min(100, Math.round((num / den) * 100)));
        break;
      }
    }
  }
  return { pct, lastLine };
}
