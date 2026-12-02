/**
 * TrendingStudio Multi-Thread Render Queue, Checkpoint Stop/Resume,
 * Topbar Live Badge + Popover, and Tab 3.2 Progress Dashboard.
 * 0-token runtime UI driven by SSE (/api/queue/stream).
 */

import { fmtElapsed } from '/progress.js';

const LANE_LABELS = {
  browser_ai: 'Browser AI',
  heavy_ml: 'ML / Giọng',
  render_visual: 'Render Video',
  io_light: 'Nhẹ / I/O',
  external_chat: 'Antigravity (Phiên riêng)',
};

const ENGINE_BADGES = {
  'threejs-2d3d': '2D-3D',
  'hyperframes-remotion': 'Motion',
  'ai-video': 'AI Video',
  'shadiao-bear': 'Hoạt hình Gấu',
  'localized-dub': 'Dub & Sub',
  'movie-recap': 'Review Phim',
};

const STATUS_META = {
  running: { label: 'Đang chạy', icon: '⚡', cls: 'st-running' },
  stopping: { label: 'Đang dừng…', icon: '⏳', cls: 'st-stopping' },
  queued: { label: 'Đang chờ', icon: '🕒', cls: 'st-queued' },
  stopped: { label: 'Đã dừng · Đã lưu', icon: '⏸', cls: 'st-stopped' },
  interrupted: { label: 'Gián đoạn · Đã lưu', icon: '🔌', cls: 'st-stopped' },
  awaiting_review: { label: 'Chờ duyệt Stills QA', icon: '👀', cls: 'st-review' },
  failed: { label: 'Lỗi · Có thể tiếp tục', icon: '⚠', cls: 'st-failed' },
  done: { label: 'Hoàn tất', icon: '✅', cls: 'st-done' },
};

function fmtBytes(bytes) {
  const b = Number(bytes || 0);
  if (b <= 0) return '0 B';
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} KB`;
  if (b < 1024 ** 3) return `${(b / (1024 * 1024)).toFixed(1)} MB`;
  return `${(b / 1024 ** 3).toFixed(2)} GB`;
}

function fmtEta(sec) {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return '';
  if (sec < 60) return `~${Math.round(sec)}s`;
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return `~${m}p${String(s).padStart(2, '0')}s`;
}

function playGentleChime(ok = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    const now = ctx.currentTime;
    if (ok) {
      osc.frequency.setValueAtTime(587.33, now); // D5
      osc.frequency.setValueAtTime(880, now + 0.09); // A5
    } else {
      osc.frequency.setValueAtTime(392, now);
      osc.frequency.setValueAtTime(293.66, now + 0.12);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.34);
    setTimeout(() => { try { ctx.close(); } catch {} }, 450);
  } catch {
    // ignore autoplay restriction
  }
}

function showBrowserNotification(title, body) {
  try {
    if (!('Notification' in window)) return;
    if (Notification.permission === 'granted') {
      new Notification(title, { body });
    }
  } catch {
    // ignore
  }
}

async function apiJson(url, method = 'GET', body = null) {
  const opts = { method, headers: {} };
  if (body !== null) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const r = await fetch(url, opts);
  return r.json();
}

let currentSnapshot = null;
let currentFilter = 'all';
const openLogJobs = new Set();
const fullLogsCache = new Map();
const prevStatuses = new Map();
let hooks = {
  onOpenQueueTab: () => {},
  onOpenEpisode: () => {},
  onOpenMonitorSession: () => {},
  onJobsChanged: () => {},
  toast: () => {},
};
let eventSource = null;
let reconnectTimer = null;
let elapsedTimer = null;
let popoverOpen = false;

export function getQueueSnapshot() {
  return currentSnapshot;
}

export function getEpisodeQueueJob(episodeId) {
  if (!currentSnapshot?.jobs?.length || !episodeId) return null;
  const list = currentSnapshot.jobs.filter((j) => j.episodeId === episodeId);
  if (!list.length) return null;
  return (
    list.find((j) => j.status === 'running' || j.status === 'stopping') ||
    list.find((j) => j.status === 'queued') ||
    list.find((j) => j.status === 'awaiting_review' || j.status === 'stopped' || j.status === 'interrupted' || j.status === 'failed') ||
    null
  );
}

export async function enqueueQueueJob(payload) {
  const res = await apiJson('/api/queue/enqueue', 'POST', payload);
  if (!res.ok) {
    hooks.toast(res.error || 'Không thể đưa vào hàng đợi', 'error');
    return res;
  }
  hooks.toast(`🚀 Đã đưa "${res.job?.title || payload.episodeId}" vào hàng đợi!`, 'ok', {
    actionLabel: '⚡ Xem tiến trình',
    onAction: () => hooks.onOpenQueueTab(res.jobId),
  });
  return res;
}

function handleTransitions(snap) {
  if (!snap?.jobs) return;
  const settings = snap.settings || {};
  let anyEpisodeStateChanged = false;
  for (const job of snap.jobs) {
    const prev = prevStatuses.get(job.id);
    if (prev && prev !== job.status) {
      if (job.status === 'done' && (prev === 'running' || prev === 'queued' || prev === 'stopping')) {
        anyEpisodeStateChanged = true;
        if (settings.notifySound) playGentleChime(true);
        if (settings.notifyOnDone) {
          showBrowserNotification(`✅ Xong video: ${job.title}`, job.detail || 'Đã sẵn sàng xem trong Tab Quản lý & Render.');
        }
        hooks.toast(`✅ Hoàn tất: ${job.title}`, 'ok', {
          actionLabel: '🎬 Xem ngay',
          onAction: () => hooks.onOpenEpisode(job.episodeId),
        });
      } else if (job.status === 'failed' && prev === 'running') {
        anyEpisodeStateChanged = true;
        if (settings.notifySound) playGentleChime(false);
        if (settings.notifyOnDone) {
          showBrowserNotification(`⚠ Lỗi render: ${job.title}`, job.error || 'Bấm Tiếp tục để chạy nối.');
        }
        hooks.toast(`⚠ Lỗi: ${job.title} — tiến độ trước đó đã được lưu!`, 'error', {
          actionLabel: '⚡ Mở tiến trình',
          onAction: () => hooks.onOpenQueueTab(job.id),
        });
      } else if (job.status === 'awaiting_review' && prev === 'running') {
        anyEpisodeStateChanged = true;
        if (settings.notifySound) playGentleChime(true);
        const prevStep = job.steps[Math.max(0, (job.currentStepIndex || 1) - 1)];
        const rk = prevStep?.reviewKind;
        if (rk === 'content') {
          hooks.toast(`📝 "${job.title}" đã xong Bước 1 (Nội dung & Giọng đọc) — kiểm tra rồi bấm Tiếp tục!`, 'ok', {
            actionLabel: '📝 Xem Nội dung',
            onAction: () => hooks.onOpenEpisode(job.episodeId, { openEditor: true, focusSection: 'content' }),
          });
        } else if (rk === 'assets') {
          hooks.toast(`🎭 "${job.title}" đã xong Nhân vật, Bối cảnh & Chiêu thức — mở duyệt trước khi tạo Video!`, 'ok', {
            actionLabel: '🎭 Mở màn hình Assets',
            onAction: () => hooks.onOpenEpisode(job.episodeId, { openEditor: true, focusSection: 'assets' }),
          });
        } else {
          hooks.toast(`👀 "${job.title}" đã xong Stills QA — mở kiểm tra rồi bấm Tiếp tục!`, 'ok', {
            actionLabel: '👀 Xem ảnh',
            onAction: () => hooks.onOpenEpisode(job.episodeId, { openEditor: false }),
          });
        }
      } else if (job.status === 'stopped' || prev === 'stopped') {
        anyEpisodeStateChanged = true;
      }
    }
    prevStatuses.set(job.id, job.status);
  }
  hooks.onJobsChanged(snap, anyEpisodeStateChanged);
}

function renderTopbarBadge() {
  const pill = document.getElementById('topbar-queue-badge');
  const popBtn = document.getElementById('topbar-queue-popbtn');
  const subTabCount = document.getElementById('manage-subtab-queue-count');
  if (!currentSnapshot) return;

  const s = currentSnapshot.summary;
  const attention = s.failed + s.stopped + s.interrupted + s.awaitingReview;
  const activeCount = s.running + s.queued;

  if (subTabCount) {
    if (activeCount > 0) {
      subTabCount.textContent = `${s.running} chạy${s.queued ? ` · ${s.queued} chờ` : ''}`;
      subTabCount.className = 'queue-pill-count is-live';
      subTabCount.hidden = false;
    } else if (attention > 0) {
      subTabCount.textContent = `${attention} cần xử lý`;
      subTabCount.className = 'queue-pill-count is-warn';
      subTabCount.hidden = false;
    } else {
      subTabCount.textContent = String(s.total);
      subTabCount.className = 'queue-pill-count';
      subTabCount.hidden = s.total === 0;
    }
  }

  if (!pill) return;
  pill.dataset.state =
    activeCount > 0
      ? 'live'
      : s.failed > 0
        ? 'error'
        : attention > 0
          ? 'warn'
          : 'idle';

  const labelEl = pill.querySelector('.qbadge-text');
  const extraEl = pill.querySelector('.qbadge-warn');
  const dotEl = pill.querySelector('.qbadge-dot');

  if (dotEl) {
    dotEl.className = activeCount > 0 ? 'qbadge-dot is-spin' : 'qbadge-dot';
  }
  if (labelEl) {
    if (s.running > 0 && s.queued > 0) {
      labelEl.textContent = `Đang tạo ${s.running} · Chờ ${s.queued}`;
    } else if (s.running > 0) {
      labelEl.textContent = `Đang tạo ${s.running} video`;
    } else if (s.queued > 0) {
      labelEl.textContent = `Đang chờ ${s.queued} video`;
    } else if (s.awaitingReview > 0) {
      labelEl.textContent = `Chờ duyệt ${s.awaitingReview}`;
    } else if (s.stopped + s.interrupted > 0) {
      labelEl.textContent = `Tạm dừng ${s.stopped + s.interrupted}`;
    } else if (s.failed > 0) {
      labelEl.textContent = `${s.failed} lỗi render`;
    } else {
      labelEl.textContent = 'Tiến trình (0)';
    }
  }
  if (extraEl) {
    if (activeCount > 0 && attention > 0) {
      extraEl.hidden = false;
      extraEl.textContent = s.failed > 0 ? `⚠ ${s.failed}` : `⏸ ${attention}`;
    } else {
      extraEl.hidden = true;
    }
  }
  if (popBtn) {
    popBtn.hidden = s.total === 0;
  }

  if (popoverOpen) renderTopbarPopover();
}

function renderTopbarPopover() {
  const pop = document.getElementById('topbar-queue-popover');
  if (!pop || !currentSnapshot) return;
  pop.hidden = !popoverOpen;
  if (!popoverOpen) return;

  const jobs = currentSnapshot.jobs.filter((j) => j.status !== 'done').slice(0, 6);
  pop.replaceChildren();

  const head = document.createElement('div');
  head.className = 'qpop-head';
  head.innerHTML = `<strong>⚡ Luồng tạo video</strong>`;
  const openAll = document.createElement('button');
  openAll.type = 'button';
  openAll.className = 'btn btn-sm';
  openAll.textContent = 'Mở trang tiến trình →';
  openAll.onclick = () => {
    popoverOpen = false;
    pop.hidden = true;
    hooks.onOpenQueueTab();
  };
  head.append(openAll);
  pop.append(head);

  if (!jobs.length) {
    const empty = document.createElement('p');
    empty.className = 'hint qpop-empty';
    empty.textContent = 'Không có video nào đang chạy hoặc chờ.';
    pop.append(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'qpop-list';
  for (const job of jobs) {
    const meta = STATUS_META[job.status] || STATUS_META.queued;
    const row = document.createElement('div');
    row.className = `qpop-row ${meta.cls}`;

    const top = document.createElement('div');
    top.className = 'qpop-row-top';
    const title = document.createElement('strong');
    title.textContent = `${meta.icon} ${job.title}`;
    const pct = document.createElement('span');
    pct.className = 'qpop-pct';
    pct.textContent = `${job.overallPct}%`;
    top.append(title, pct);

    const det = document.createElement('div');
    det.className = 'qpop-det';
    det.textContent = job.detail || meta.label;

    const bar = document.createElement('div');
    bar.className = 'q-bar-track sm';
    const fill = document.createElement('div');
    fill.className = `q-bar-fill ${meta.cls}`;
    fill.style.width = `${Math.max(3, job.overallPct)}%`;
    bar.append(fill);

    const acts = document.createElement('div');
    acts.className = 'qpop-acts';
    if (job.status === 'running' || job.status === 'queued') {
      const stopBtn = document.createElement('button');
      stopBtn.type = 'button';
      stopBtn.className = 'btn btn-sm btn-danger';
      stopBtn.textContent = '⏹ Dừng & Lưu';
      stopBtn.onclick = () => void handleStop(job.id);
      acts.append(stopBtn);
    } else if (job.status === 'stopped' || job.status === 'interrupted' || job.status === 'failed' || job.status === 'awaiting_review') {
      const resBtn = document.createElement('button');
      resBtn.type = 'button';
      resBtn.className = 'btn btn-sm primary';
      resBtn.textContent = '▶ Tiếp tục';
      resBtn.onclick = () => void handleResume(job.id);
      acts.append(resBtn);
    }
    const viewBtn = document.createElement('button');
    viewBtn.type = 'button';
    viewBtn.className = 'btn btn-sm';
    viewBtn.textContent = 'Chi tiết';
    viewBtn.onclick = () => {
      popoverOpen = false;
      pop.hidden = true;
      hooks.onOpenQueueTab(job.id);
    };
    acts.append(viewBtn);

    row.append(top, bar, det, acts);
    list.append(row);
  }
  pop.append(list);
}

async function handleStop(jobId) {
  const r = await apiJson(`/api/queue/${encodeURIComponent(jobId)}/stop`, 'POST');
  if (r.ok) hooks.toast('⏸ Đã dừng & lưu checkpoint tiến độ — bấm Tiếp tục bất kỳ lúc nào!', 'ok');
  else hooks.toast(r.error || 'Không dừng được tiến trình', 'error');
}

async function handleResume(jobId, retryStepIndex = null) {
  const body = retryStepIndex != null ? { retryStepIndex } : {};
  const r = await apiJson(`/api/queue/${encodeURIComponent(jobId)}/resume`, 'POST', body);
  if (r.ok) hooks.toast('▶ Đã tiếp tục chạy nối từ checkpoint đã lưu!', 'ok');
  else hooks.toast(r.error || 'Không tiếp tục được', 'error');
}

async function handlePriority(jobId) {
  const r = await apiJson(`/api/queue/${encodeURIComponent(jobId)}/priority`, 'POST');
  if (r.ok) hooks.toast('⬆ Đã đẩy lên đầu hàng đợi!', 'ok');
}

async function handleCleanupTemp(jobId) {
  const r = await apiJson(`/api/queue/${encodeURIComponent(jobId)}/cleanup-temp`, 'POST');
  if (r.ok) hooks.toast(`🧹 Đã dọn ${fmtBytes(r.freedBytes)} file tạm checkpoint.`, 'ok');
}

async function handleRemove(jobId) {
  const r = await apiJson(`/api/queue/${encodeURIComponent(jobId)}`, 'DELETE');
  if (!r.ok) hooks.toast(r.error || 'Không xóa được', 'error');
}

async function handleUpdateSettings(patch) {
  if (patch.notifyOnDone && 'Notification' in window && Notification.permission === 'default') {
    try { await Notification.requestPermission(); } catch {}
  }
  const r = await apiJson('/api/queue/settings', 'POST', patch);
  if (!r.ok) hooks.toast('Không lưu được cài đặt hàng đợi', 'error');
}

function buildStepStrip(job) {
  const ol = document.createElement('ol');
  ol.className = 'q-steps';
  job.steps.forEach((step, idx) => {
    const li = document.createElement('li');
    const isCurrent = idx === job.currentStepIndex;
    li.className = `q-step is-${step.status}${isCurrent ? ' is-current' : ''}`;
    const icon =
      step.status === 'done'
        ? '✅'
        : step.status === 'running'
          ? '🔵'
          : step.status === 'failed'
            ? '❌'
            : step.status === 'stopped'
              ? '⏸'
              : step.status === 'skipped'
                ? '⏭'
                : job.status === 'awaiting_review' && isCurrent
                  ? '👀'
                  : '○';
    const pctPart =
      (step.status === 'running' || step.status === 'stopped') && step.pct > 0 && step.pct < 100
        ? ` (${step.pct}%)`
        : '';
    li.innerHTML = `<span class="q-step-ico">${icon}</span><span class="q-step-lbl"></span>`;
    li.querySelector('.q-step-lbl').textContent = `${idx + 1}. ${step.label}${pctPart}`;
    if (step.error) li.title = step.error;
    ol.append(li);
  });
  return ol;
}

function buildJobCard(job) {
  const meta = STATUS_META[job.status] || STATUS_META.queued;
  const curStep = job.steps[job.currentStepIndex] || job.steps[0];
  const card = document.createElement('article');
  card.className = `q-card ${meta.cls}`;
  card.dataset.jobId = job.id;

  // Header
  const head = document.createElement('div');
  head.className = 'q-card-head';

  const left = document.createElement('div');
  left.className = 'q-card-title-wrap';
  const titleEl = document.createElement('strong');
  titleEl.className = 'q-card-title';
  titleEl.textContent = job.title || job.episodeId;

  const badges = document.createElement('div');
  badges.className = 'q-card-badges';
  const engBadge = document.createElement('span');
  engBadge.className = 'badge';
  engBadge.textContent = ENGINE_BADGES[job.engine] || job.engine;
  const epBadge = document.createElement('span');
  epBadge.className = 'badge mono';
  epBadge.textContent = job.episodeId;
  const laneBadge = document.createElement('span');
  laneBadge.className = 'badge';
  laneBadge.textContent = LANE_LABELS[curStep?.lane] || curStep?.lane || '';
  const statusBadge = document.createElement('span');
  statusBadge.className = `q-status-pill ${meta.cls}`;
  statusBadge.textContent = `${meta.icon} ${meta.label}`;
  badges.append(statusBadge, engBadge, epBadge, laneBadge);
  left.append(titleEl, badges);

  const right = document.createElement('div');
  right.className = 'q-card-timing';
  const elapsedMs =
    job.startedAt
      ? (job.finishedAt || (job.status === 'running' ? Date.now() : job.updatedAt)) - job.startedAt
      : 0;
  const parts = [];
  if (elapsedMs > 0) parts.push(`⏱ ${fmtElapsed(elapsedMs)}`);
  if (job.status === 'running' && job.etaSec) parts.push(`còn ${fmtEta(job.etaSec)}`);
  if (job.status === 'running' && job.fps) parts.push(`${job.fps} fps`);
  right.textContent = parts.join(' · ');
  if (job.status === 'running' && job.startedAt) {
    right.dataset.startedAt = String(job.startedAt);
    right.dataset.etaSec = job.etaSec ? String(job.etaSec) : '';
    right.dataset.fps = job.fps ? String(job.fps) : '';
  }

  head.append(left, right);
  card.append(head);

  // Horizontal Pipeline Stepper
  card.append(buildStepStrip(job));

  // Progress Bar + Detail
  const progRow = document.createElement('div');
  progRow.className = 'q-prog-row';
  const track = document.createElement('div');
  track.className = 'q-bar-track';
  const fill = document.createElement('div');
  fill.className = `q-bar-fill ${meta.cls}${job.status === 'running' && job.overallPct <= 4 ? ' is-indeterminate' : ''}`;
  fill.style.width = `${Math.max(job.status === 'queued' ? 0 : 4, job.overallPct)}%`;
  track.append(fill);
  const pctSpan = document.createElement('span');
  pctSpan.className = 'q-pct-num';
  pctSpan.textContent = `${job.overallPct}%`;
  progRow.append(track, pctSpan);
  card.append(progRow);

  const detailP = document.createElement('p');
  detailP.className = 'q-detail-line';
  detailP.textContent = job.detail || meta.label;
  card.append(detailP);

  // Resume Hint / Error Callout
  if ((job.resumeHint || job.error) && (job.status === 'stopped' || job.status === 'interrupted' || job.status === 'failed' || job.status === 'awaiting_review')) {
    const hintBox = document.createElement('div');
    hintBox.className = `q-hint-box ${meta.cls}`;
    const errText = job.status === 'failed' && job.error ? `❌ Lỗi bước ${job.currentStepIndex + 1}/${job.steps.length}: ${job.error}` : '';
    hintBox.textContent = [errText, job.resumeHint].filter(Boolean).join(' · ');
    if (job.tempBytes > 0) {
      const tmpSpan = document.createElement('span');
      tmpSpan.className = 'q-temp-pill';
      tmpSpan.textContent = `💾 Đang giữ ${fmtBytes(job.tempBytes)} checkpoint${job.tempStaleDays >= 7 ? ` (⚠ cũ ${job.tempStaleDays} ngày)` : ''}`;
      hintBox.append(' ', tmpSpan);
    }
    card.append(hintBox);
  }

  // Action Bar
  const actions = document.createElement('div');
  actions.className = 'q-card-actions';

  if (job.status === 'running' || job.status === 'stopping') {
    const stopBtn = document.createElement('button');
    stopBtn.type = 'button';
    stopBtn.className = 'btn btn-sm btn-danger';
    stopBtn.disabled = job.status === 'stopping';
    stopBtn.textContent = job.status === 'stopping' ? '⏳ Đang dừng & lưu…' : '⏹ Dừng & Lưu tiến độ';
    stopBtn.onclick = () => void handleStop(job.id);
    actions.append(stopBtn);
  } else if (job.status === 'queued') {
    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'btn btn-sm';
    upBtn.textContent = '⬆ Đẩy lên đầu';
    upBtn.onclick = () => void handlePriority(job.id);
    const stopBtn = document.createElement('button');
    stopBtn.type = 'button';
    stopBtn.className = 'btn btn-sm btn-danger';
    stopBtn.textContent = '⏹ Dừng / Tạm gỡ';
    stopBtn.onclick = () => void handleStop(job.id);
    actions.append(upBtn, stopBtn);
  } else if (job.status === 'stopped' || job.status === 'interrupted' || job.status === 'failed' || job.status === 'awaiting_review') {
    const prevDoneStep = job.steps[Math.max(0, (job.currentStepIndex || 1) - 1)];
    const rk = prevDoneStep?.reviewKind;
    const resBtn = document.createElement('button');
    resBtn.type = 'button';
    resBtn.className = 'btn btn-sm primary';
    if (job.status === 'failed') {
      resBtn.textContent = `🔄 Thử lại bước ${job.currentStepIndex + 1}/${job.steps.length}`;
      resBtn.onclick = () => void handleResume(job.id, job.currentStepIndex);
    } else {
      resBtn.textContent =
        job.status === 'awaiting_review'
          ? rk === 'content'
            ? '▶ Tiếp tục: Tạo Nhân vật & Bối cảnh (Bước 2)'
            : rk === 'assets'
              ? '✅ Duyệt Assets & Tạo Video (Bước 3)'
              : `▶ Duyệt xong · Chạy tiếp (${curStep?.label || 'Render'})`
          : `▶ Tiếp tục từ bước ${job.currentStepIndex + 1}/${job.steps.length}`;
      resBtn.onclick = () => void handleResume(job.id);
    }
    actions.append(resBtn);

    if (job.status === 'awaiting_review' && (rk === 'assets' || rk === 'content')) {
      const revBtn = document.createElement('button');
      revBtn.type = 'button';
      revBtn.className = 'btn btn-sm';
      revBtn.style.cssText = 'border-color:#38bdf8;color:#7dd3fc;font-weight:600;';
      revBtn.textContent = rk === 'assets' ? '🎭 Mở màn hình Assets & Chiêu thức' : '📝 Mở xem Nội dung';
      revBtn.onclick = () =>
        hooks.onOpenEpisode(job.episodeId, {
          openEditor: true,
          focusSection: rk === 'assets' ? 'assets' : 'content',
        });
      actions.append(revBtn);
    }

    if (job.status === 'stopped' || job.status === 'interrupted') {
      const retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-sm';
      retryBtn.textContent = '🔄 Chạy lại bước này';
      retryBtn.onclick = () => void handleResume(job.id, job.currentStepIndex);
      actions.append(retryBtn);
    }

    if (job.tempBytes > 0) {
      const cleanBtn = document.createElement('button');
      cleanBtn.type = 'button';
      cleanBtn.className = 'btn btn-sm';
      cleanBtn.textContent = `🧹 Dọn tạm (${fmtBytes(job.tempBytes)})`;
      cleanBtn.onclick = () => void handleCleanupTemp(job.id);
      actions.append(cleanBtn);
    }
  } else if (job.status === 'done') {
    const watchBtn = document.createElement('button');
    watchBtn.type = 'button';
    watchBtn.className = 'btn btn-sm primary';
    watchBtn.textContent = '🎬 Xem video ngay';
    watchBtn.onclick = () => hooks.onOpenEpisode(job.episodeId);
    actions.append(watchBtn);
  }

  if (job.status !== 'done') {
    const openEp = document.createElement('button');
    openEp.type = 'button';
    openEp.className = 'btn btn-sm';
    openEp.textContent = '📂 Mở tập (Tab 3.1)';
    openEp.onclick = () => hooks.onOpenEpisode(job.episodeId);
    actions.append(openEp);
  }

  if (job.conversationId) {
    const agBtn = document.createElement('button');
    agBtn.type = 'button';
    agBtn.className = 'btn btn-sm';
    agBtn.textContent = '🤖 Xem Agent Live';
    agBtn.onclick = () => hooks.onOpenMonitorSession(job.conversationId);
    actions.append(agBtn);
  }

  const logBtn = document.createElement('button');
  logBtn.type = 'button';
  logBtn.className = 'btn btn-sm';
  const isLogOpen = openLogJobs.has(job.id);
  logBtn.textContent = isLogOpen ? '📄 Ẩn Log' : '📄 Xem Log';
  logBtn.onclick = async () => {
    if (openLogJobs.has(job.id)) {
      openLogJobs.delete(job.id);
    } else {
      openLogJobs.add(job.id);
      try {
        const res = await apiJson(`/api/queue/${encodeURIComponent(job.id)}/log`);
        if (res.ok && res.log) fullLogsCache.set(job.id, res.log);
      } catch {}
    }
    renderQueueDashboard();
  };
  actions.append(logBtn);

  if (job.status !== 'running' && job.status !== 'stopping') {
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'btn btn-sm';
    delBtn.title = 'Xóa khỏi danh sách tiến trình (không xóa video đã tạo)';
    delBtn.textContent = '🗑';
    delBtn.onclick = () => void handleRemove(job.id);
    actions.append(delBtn);
  }

  card.append(actions);

  // Collapsible Log Drawer
  if (isLogOpen) {
    const pre = document.createElement('pre');
    pre.className = 'q-log-box';
    const text = job.outputTail || fullLogsCache.get(job.id) || '(Chưa có log đầu ra)';
    pre.textContent = text;
    card.append(pre);
    requestAnimationFrame(() => { pre.scrollTop = pre.scrollHeight; });
  }

  return card;
}

export function renderQueueDashboard() {
  const root = document.getElementById('manage-queue-view');
  if (!root || !currentSnapshot) return;

  const { settings, hardware, summary, jobs } = currentSnapshot;
  root.replaceChildren();

  // 1. Hardware & Controls Header Card
  const ctrl = document.createElement('section');
  ctrl.className = 'q-ctrl-card';

  const hwRow = document.createElement('div');
  hwRow.className = 'q-hw-row';
  const hwChips = [
    `💻 ${hardware.cpuCores} nhân CPU`,
    `🧠 RAM khả dụng: ${hardware.freeRamGb} / ${hardware.totalRamGb} GB`,
    `💾 SSD trống: ${hardware.freeDiskGb} GB`,
    hardware.videoToolboxAvailable
      ? (hardware.hwAccelActive ? '⚡ Apple VideoToolbox: BẬT (Nhanh 3×)' : '🔧 Encoder: libx264 CPU')
      : '🔧 Encoder: libx264 CPU',
    `🎬 Render: ${hardware.activeByLane.render_visual}/${hardware.limitsByLane.render_visual}`,
    `🤖 Browser AI: ${hardware.activeByLane.browser_ai}/${hardware.limitsByLane.browser_ai}`,
    `🎙 ML/Giọng: ${hardware.activeByLane.heavy_ml}/${hardware.limitsByLane.heavy_ml}`,
  ];
  for (const txt of hwChips) {
    const chip = document.createElement('span');
    chip.className = 'q-hw-chip';
    chip.textContent = txt;
    hwRow.append(chip);
  }
  ctrl.append(hwRow);

  if (hardware.diskGuardTriggered || hardware.ramGuardTriggered) {
    const warn = document.createElement('div');
    warn.className = 'q-guard-banner';
    warn.textContent = hardware.diskGuardTriggered
      ? `🛑 Đã tự tạm giữ việc mới vì SSD trống (${hardware.freeDiskGb} GB) thấp hơn ngưỡng an toàn (${settings.diskGuardMinGb} GB). Hãy dọn file tạm hoặc xóa video cũ!`
      : `⚠ RAM khả dụng đang thấp (${hardware.freeRamGb} GB) — hệ thống sẽ tạm hoãn mở thêm luồng nặng để tránh treo máy.`;
    ctrl.append(warn);
  }

  const bar = document.createElement('div');
  bar.className = 'q-ctrl-bar';

  // Speed Preset buttons
  const presetsWrap = document.createElement('div');
  presetsWrap.className = 'q-preset-group';
  presetsWrap.setAttribute('role', 'group');
  presetsWrap.setAttribute('aria-label', 'Mức đa luồng render');
  const presets = [
    { id: 'light', label: '🐢 Nhẹ máy (1 luồng)' },
    { id: 'balanced', label: '⚡ Cân bằng (2 luồng)' },
    { id: 'max', label: '🔥 Tối đa (3 luồng)' },
  ];
  for (const p of presets) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn btn-sm${settings.preset === p.id ? ' primary' : ''}`;
    b.textContent = p.label;
    b.onclick = () => void handleUpdateSettings({ preset: p.id });
    presetsWrap.append(b);
  }

  // Toggles
  const toggles = document.createElement('div');
  toggles.className = 'q-toggle-group';

  if (hardware.videoToolboxAvailable) {
    const vtLbl = document.createElement('label');
    vtLbl.className = 'q-check';
    const vtIn = document.createElement('input');
    vtIn.type = 'checkbox';
    vtIn.checked = Boolean(settings.hwAccelVideoToolbox);
    vtIn.onchange = () => void handleUpdateSettings({ hwAccelVideoToolbox: vtIn.checked });
    vtLbl.append(vtIn, ' ⚡ VideoToolbox HW');
    toggles.append(vtLbl);
  }

  const sndLbl = document.createElement('label');
  sndLbl.className = 'q-check';
  const sndIn = document.createElement('input');
  sndIn.type = 'checkbox';
  sndIn.checked = Boolean(settings.notifySound);
  sndIn.onchange = () => void handleUpdateSettings({ notifySound: sndIn.checked, notifyOnDone: sndIn.checked });
  sndLbl.append(sndIn, ' 🔔 Báo khi xong');
  toggles.append(sndLbl);

  // Global Actions
  const globActs = document.createElement('div');
  globActs.className = 'q-global-acts';

  const pauseQueueBtn = document.createElement('button');
  pauseQueueBtn.type = 'button';
  pauseQueueBtn.className = `btn btn-sm${settings.pauseNewJobs ? ' primary' : ''}`;
  pauseQueueBtn.textContent = settings.pauseNewJobs ? '▶ Mở lại nhận việc mới' : '⏸ Tạm dừng hàng đợi';
  pauseQueueBtn.onclick = () => void handleUpdateSettings({ pauseNewJobs: !settings.pauseNewJobs });
  globActs.append(pauseQueueBtn);

  if (summary.stopped + summary.interrupted + summary.failed > 0) {
    const resumeAllBtn = document.createElement('button');
    resumeAllBtn.type = 'button';
    resumeAllBtn.className = 'btn btn-sm primary';
    resumeAllBtn.textContent = `▶ Tiếp tục tất cả (${summary.stopped + summary.interrupted + summary.failed})`;
    resumeAllBtn.onclick = async () => {
      const r = await apiJson('/api/queue/resume-all', 'POST');
      if (r.ok) hooks.toast(`▶ Đã tiếp tục ${r.resumed} tiến trình từ checkpoint!`, 'ok');
    };
    globActs.append(resumeAllBtn);
  }

  if (summary.done > 0) {
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'btn btn-sm';
    clearBtn.textContent = `🧹 Dọn mục đã xong (${summary.done})`;
    clearBtn.onclick = async () => {
      await apiJson('/api/queue/clear-done', 'POST');
    };
    globActs.append(clearBtn);
  }

  bar.append(presetsWrap, toggles, globActs);
  ctrl.append(bar);
  root.append(ctrl);

  // 2. Filter Bar
  const filters = document.createElement('div');
  filters.className = 'q-filter-bar';
  const filterDefs = [
    { id: 'all', label: `Tất cả (${summary.total})` },
    { id: 'running', label: `⚡ Đang chạy (${summary.running})` },
    { id: 'queued', label: `🕒 Đang chờ (${summary.queued})` },
    { id: 'attention', label: `⏸ Dừng / Lỗi / Duyệt (${summary.stopped + summary.interrupted + summary.failed + summary.awaitingReview})` },
    { id: 'done', label: `✅ Hoàn tất (${summary.done})` },
  ];
  for (const f of filterDefs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `q-filter-chip${currentFilter === f.id ? ' is-active' : ''}`;
    b.textContent = f.label;
    b.onclick = () => {
      currentFilter = f.id;
      renderQueueDashboard();
    };
    filters.append(b);
  }
  root.append(filters);

  // 3. Job Cards List
  const filtered = jobs.filter((j) => {
    if (currentFilter === 'running') return j.status === 'running' || j.status === 'stopping';
    if (currentFilter === 'queued') return j.status === 'queued';
    if (currentFilter === 'attention') {
      return j.status === 'stopped' || j.status === 'interrupted' || j.status === 'failed' || j.status === 'awaiting_review';
    }
    if (currentFilter === 'done') return j.status === 'done';
    return true;
  });

  if (!filtered.length) {
    const empty = document.createElement('div');
    empty.className = 'q-empty-state';
    empty.innerHTML = `
      <div class="q-empty-ico">🎬</div>
      <h3>Chưa có tiến trình nào${currentFilter !== 'all' ? ' trong bộ lọc này' : ''}</h3>
      <p class="hint">Bạn có thể tạo nhiều video liên tiếp ở <strong>Tab 2 (Tạo tập mới)</strong>, render <strong>Dub / Review Phim</strong> ở <strong>Tab 1</strong>, hoặc bấm <strong>🚀 Chạy trọn gói vào hàng đợi</strong> ở <strong>Tab 3.1 (Thư viện tập)</strong> — tất cả sẽ chạy đa luồng tại đây!</p>
    `;
    root.append(empty);
    return;
  }

  const list = document.createElement('div');
  list.className = 'q-cards-list';
  for (const job of filtered) {
    list.append(buildJobCard(job));
  }
  root.append(list);
}

function applySnapshot(snap) {
  currentSnapshot = snap;
  handleTransitions(snap);
  renderTopbarBadge();
  const view = document.getElementById('manage-queue-view');
  if (view && !view.hidden) {
    renderQueueDashboard();
  }
}

function connectSse() {
  if (eventSource) {
    try { eventSource.close(); } catch {}
    eventSource = null;
  }
  try {
    const es = new EventSource('/api/queue/stream');
    eventSource = es;
    es.addEventListener('snapshot', (ev) => {
      try {
        const snap = JSON.parse(ev.data);
        applySnapshot(snap);
      } catch {}
    });
    es.onerror = () => {
      try { es.close(); } catch {}
      eventSource = null;
      if (!reconnectTimer) {
        reconnectTimer = setTimeout(() => {
          reconnectTimer = null;
          connectSse();
        }, 2500);
      }
    };
  } catch {
    // fallback polling if SSE unavailable
  }
}

export function highlightQueueJob(jobId) {
  if (!jobId) return;
  requestAnimationFrame(() => {
    const el = document.querySelector(`.q-card[data-job-id="${CSS.escape(jobId)}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('is-flash');
      setTimeout(() => el.classList.remove('is-flash'), 1400);
    }
  });
}

export function initQueueStudio(options = {}) {
  hooks = { ...hooks, ...options };

  const badge = document.getElementById('topbar-queue-badge');
  const popBtn = document.getElementById('topbar-queue-popbtn');
  const pop = document.getElementById('topbar-queue-popover');

  badge?.addEventListener('click', () => {
    popoverOpen = false;
    if (pop) pop.hidden = true;
    hooks.onOpenQueueTab();
  });

  popBtn?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    popoverOpen = !popoverOpen;
    renderTopbarPopover();
  });

  document.addEventListener('click', (ev) => {
    if (!popoverOpen || !pop) return;
    if (!pop.contains(ev.target) && ev.target !== popBtn) {
      popoverOpen = false;
      pop.hidden = true;
    }
  });

  // Initial fetch + live SSE stream
  apiJson('/api/queue')
    .then((res) => { if (res?.ok) applySnapshot(res); })
    .catch(() => {});
  connectSse();

  // Lightweight 1s live elapsed timer tick for running cards
  if (!elapsedTimer) {
    elapsedTimer = setInterval(() => {
      document.querySelectorAll('.q-card-timing[data-started-at]').forEach((el) => {
        const st = Number(el.dataset.startedAt || 0);
        if (!st) return;
        const parts = [`⏱ ${fmtElapsed(Date.now() - st)}`];
        if (el.dataset.etaSec) parts.push(`còn ${fmtEta(Number(el.dataset.etaSec))}`);
        if (el.dataset.fps) parts.push(`${el.dataset.fps} fps`);
        el.textContent = parts.join(' · ');
      });
    }, 1000);
  }
}
