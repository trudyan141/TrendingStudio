/**
 * TrendingStudio Multi-Thread Render Queue, Checkpoint Stop/Resume,
 * Topbar Live Badge + Popover, and Tab 3.2 Progress Dashboard.
 * 0-token runtime UI driven by SSE (/api/queue/stream).
 */

import { fmtElapsed } from '/progress.js';
import { mountCastingDeck } from '/casting_deck.js';
import { buildRichVoiceSelect } from '/voice_picker_helper.js';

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
/** Map<jobId, { stepId: string, kind: string, el: HTMLElement | null }> */
const openInspectors = new Map();
let cachedOverview = null;
async function getCachedOverview() {
  if (cachedOverview) return cachedOverview;
  try {
    const res = await apiJson('/api/overview');
    if (res && res.ok) cachedOverview = res;
  } catch {}
  return cachedOverview || {};
}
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
        const rk = prevStep?.reviewKind || 'stills';
        // Auto-open inline Step Inspector Drawer right on the Queue Card!
        if (prevStep) {
          openInspectors.set(job.id, { stepId: prevStep.id, kind: rk, el: null });
        }
        if (rk === 'story' || rk === 'content') {
          hooks.toast(`📝 "${job.title}" đã xong Mốc 1 (Kịch bản) — kiểm tra truyện rồi bấm Duyệt!`, 'ok', {
            actionLabel: '📝 Mở Tiến trình',
            onAction: () => hooks.onOpenQueueTab(job.id),
          });
        } else if (rk === 'audio') {
          hooks.toast(`🎙 "${job.title}" đã xong Mốc 2 (Giọng đọc & Audio) — nghe thử rồi bấm Duyệt!`, 'ok', {
            actionLabel: '🎙 Nghe thử ngay',
            onAction: () => hooks.onOpenQueueTab(job.id),
          });
        } else if (rk === 'assets') {
          hooks.toast(`🎭 "${job.title}" đã xong Mốc 3 (Nhân vật & Bối cảnh) — mở duyệt từng nhân vật & cảnh!`, 'ok', {
            actionLabel: '🎭 Duyệt Assets ngay',
            onAction: () => hooks.onOpenQueueTab(job.id),
          });
        } else {
          hooks.toast(`👀 "${job.title}" đã xong Mốc 4 (Stills QA) — kiểm tra ảnh rồi bấm Render MP4!`, 'ok', {
            actionLabel: '👀 Xem ảnh',
            onAction: () => hooks.onOpenQueueTab(job.id),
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

async function handleResume(jobId, retryStepIndex = null, extra = null) {
  const body = { ...(extra && typeof extra === 'object' ? extra : {}) };
  if (retryStepIndex != null) body.retryStepIndex = retryStepIndex;
  const r = await apiJson(`/api/queue/${encodeURIComponent(jobId)}/resume`, 'POST', body);
  if (r.ok) {
    hooks.toast(
      retryStepIndex != null
        ? '🔄 Đã xếp hàng tạo lại bước đã chọn!'
        : '▶ Đã tiếp tục chạy nối từ checkpoint đã lưu!',
      'ok',
    );
  } else {
    hooks.toast(r.error || 'Không tiếp tục được', 'error');
  }
  return r;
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

function inferStepInspectorKind(step) {
  if (!step) return 'story';
  if (step.reviewKind) return step.reviewKind;
  if (step.milestoneKey) return step.milestoneKey;
  if (/audio/i.test(step.id)) return 'audio';
  if (/asset/i.test(step.id)) return 'assets';
  if (/still|qa/i.test(step.id)) return 'stills';
  if (/render|master/i.test(step.id)) return 'video';
  return 'story';
}

async function handleToggleJobMilestoneAuto(jobId, milestoneKey, auto) {
  const r = await apiJson(`/api/queue/${encodeURIComponent(jobId)}/step-auto`, 'POST', { milestoneKey, auto });
  if (r.ok) {
    hooks.toast(auto ? `⚡ Mốc "${milestoneKey}" sẽ tự chạy qua (Auto)` : `🛑 Mốc "${milestoneKey}" sẽ dừng chờ duyệt`, 'ok');
  } else {
    hooks.toast(r.error || 'Không cập nhật được chế độ Auto của mốc', 'error');
  }
}

function buildStepInspectorDrawer(job, insState) {
  if (insState.el) return insState.el;
  const wrap = document.createElement('div');
  wrap.className = 'q-inspector';
  insState.el = wrap;

  const head = document.createElement('div');
  head.className = 'q-inspector-head';
  const kindLabels = {
    story: '📝 Xem & Duyệt Kịch bản (Mốc 1)',
    content: '📝 Xem & Duyệt Kịch bản (Mốc 1)',
    audio: '🎙 Nghe & Duyệt Giọng đọc / Audio (Mốc 2)',
    assets: '🎭 Duyệt từng Nhân vật, Bối cảnh & Cảnh (Mốc 3)',
    stills: '👀 Kiểm định Stills QA (Mốc 4)',
    video: '🎬 Xem Video Hoàn Chỉnh',
  };
  const titleEl = document.createElement('strong');
  titleEl.textContent = kindLabels[insState.kind] || '🔍 Chi tiết bước';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-sm';
  closeBtn.textContent = '✕ Đóng';
  closeBtn.onclick = () => {
    openInspectors.delete(job.id);
    renderQueueDashboard();
  };
  head.append(titleEl, closeBtn);

  const body = document.createElement('div');
  body.className = 'q-inspector-body';
  body.innerHTML = '<p class="hint">Đang tải dữ liệu bước…</p>';
  wrap.append(head, body);

  void (async () => {
    const [data, overview] = await Promise.all([
      apiJson(`/api/episodes/${encodeURIComponent(job.episodeId)}/step-inspect`),
      getCachedOverview(),
    ]);
    if (!data?.ok) {
      body.innerHTML = `<p class="hint">Chưa có dữ liệu (${data?.error || 'đang chờ tạo file'}).</p>`;
      return;
    }
    body.replaceChildren();
    const k = insState.kind;
    const stepIndex = job.steps.findIndex((s) => s.id === insState.stepId);

    if (k === 'story' || k === 'content') {
      const meta = document.createElement('div');
      meta.className = 'q-ins-meta';
      const titleInp = document.createElement('input');
      titleInp.type = 'text';
      titleInp.value = data.title || '';
      titleInp.placeholder = 'Tiêu đề tập';
      titleInp.style.cssText = 'flex:1;min-width:180px;font-weight:600;';

      const genreSel = document.createElement('select');
      for (const [gv, gl] of [
        ['modern', 'Đô thị / Hiện đại (modern)'],
        ['xianxia', 'Tiên hiệp (xianxia)'],
        ['xuanhuan', 'Huyền huyễn (xuanhuan)'],
        ['zombie', 'Mạt thế Zombie (zombie)'],
      ]) {
        const o = document.createElement('option');
        o.value = gv;
        o.textContent = gl;
        if (gv === data.genre) o.selected = true;
        genreSel.append(o);
      }

      const aspectSel = document.createElement('select');
      for (const av of ['16:9', '9:16', '9:16-letterbox']) {
        const o = document.createElement('option');
        o.value = av;
        o.textContent = av;
        if (av === data.aspectRatio) o.selected = true;
        aspectSel.append(o);
      }

      const scPill = document.createElement('span');
      scPill.className = 'pill';
      scPill.textContent = `${data.scenes?.length || 0} cảnh`;
      meta.append(titleInp, genreSel, aspectSel, scPill);
      body.append(meta);

      const charsLine = (data.characters || []).map((c) => `<code>${c.name}</code> (${c.role || c.gender})`).join(' · ');
      const bgsLine = (data.backgrounds || []).map((b) => `<code>${b.id}</code>${b.variantOfBgId ? ` → biến thể của <code>${b.variantOfBgId}</code>` : ''}`).join(' · ');
      const castP = document.createElement('p');
      castP.className = 'hint';
      castP.innerHTML = `<strong>Nhân vật:</strong> ${charsLine || '—'}<br><strong>Bối cảnh:</strong> ${bgsLine || '—'}`;
      body.append(castP);

      const speakerChoices = [
        { id: 'narrator', name: 'narrator' },
        ...(data.characters || []).map((c) => ({ id: c.id, name: c.name || c.id })),
      ];

      const scenesWrap = document.createElement('div');
      scenesWrap.className = 'q-ins-scenes';
      const sceneEdits = [];
      (data.scenes || []).forEach((sc) => {
        const row = document.createElement('div');
        row.className = 'q-ins-scene-row';
        const lbl = document.createElement('span');
        lbl.className = 'q-ins-scene-lbl';
        lbl.textContent = `#S${sc.id} [${sc.bgId}]`;

        const spkSel = document.createElement('select');
        spkSel.style.cssText = 'font-size:11.5px;max-width:130px;';
        speakerChoices.forEach((ch) => {
          const o = document.createElement('option');
          o.value = ch.id;
          o.textContent = ch.name;
          if (ch.id === sc.speaker) o.selected = true;
          spkSel.append(o);
        });
        if (!speakerChoices.some((c) => c.id === sc.speaker) && sc.speaker) {
          const o = document.createElement('option');
          o.value = sc.speaker;
          o.textContent = sc.speaker;
          o.selected = true;
          spkSel.append(o);
        }

        const inp = document.createElement('input');
        inp.type = 'text';
        inp.value = sc.narration || '';
        sceneEdits.push({ id: sc.id, inp, spkSel });
        row.append(lbl, spkSel, inp);
        scenesWrap.append(row);
      });
      body.append(scenesWrap);

      if (data.hasDsl) {
        const dslDet = document.createElement('details');
        dslDet.style.marginTop = '6px';
        const sum = document.createElement('summary');
        sum.className = 'hint';
        sum.style.cursor = 'pointer';
        sum.textContent = '📄 Mở xem / sửa trực tiếp file story.dsl gốc (Manual)';
        const ta = document.createElement('textarea');
        ta.rows = 8;
        ta.style.cssText = 'width:100%;font-family:monospace;font-size:11.5px;margin-top:6px;';
        ta.value = data.dslText || '';
        const saveDslBtn = document.createElement('button');
        saveDslBtn.type = 'button';
        saveDslBtn.className = 'btn btn-sm';
        saveDslBtn.style.marginTop = '6px';
        saveDslBtn.textContent = '💾 Lưu & Biên dịch lại DSL (0 tok)';
        saveDslBtn.onclick = async () => {
          const r = await apiJson(`/api/episodes/${encodeURIComponent(job.episodeId)}/story-edit`, 'POST', { dslText: ta.value });
          if (r.ok) {
            hooks.toast(`✅ Đã biên dịch lại ${r.scenes} cảnh từ DSL!`, 'ok');
            insState.el = null;
            renderQueueDashboard();
          } else {
            hooks.toast(r.error || 'Lỗi lưu DSL', 'error');
          }
        };
        dslDet.append(sum, ta, saveDslBtn);
        body.append(dslDet);
      }

      // AI Regenerate Story Box (Gemini Web)
      const regenBox = document.createElement('div');
      regenBox.className = 'q-ins-regen-box';
      const regenTitle = document.createElement('div');
      regenTitle.style.cssText = 'font-size:12px;font-weight:600;color:#bae6fd;';
      regenTitle.textContent = '🤖 Chưa ưng ý? Nhờ AI viết lại Kịch bản (Bước 1):';
      const regenRow = document.createElement('div');
      regenRow.className = 'q-ins-regen-row';
      const aiNotesInp = document.createElement('input');
      aiNotesInp.type = 'text';
      aiNotesInp.className = 'q-ins-ai-notes';
      aiNotesInp.placeholder = 'Ghi chú sửa cho AI (VD: Xuyên không về thập niên 90, bối cảnh hiện đại, KHÔNG tu tiên)…';
      const aiGenreSel = document.createElement('select');
      for (const [gv, gl] of [
        ['', 'Thể loại: Tự nhận diện theo chủ đề'],
        ['modern', 'Ép: Đô thị / Hiện đại (modern)'],
        ['xianxia', 'Ép: Tiên hiệp (xianxia)'],
        ['xuanhuan', 'Ép: Huyền huyễn (xuanhuan)'],
        ['zombie', 'Ép: Mạt thế Zombie (zombie)'],
      ]) {
        const o = document.createElement('option');
        o.value = gv;
        o.textContent = gl;
        aiGenreSel.append(o);
      }
      const regenBtn = document.createElement('button');
      regenBtn.type = 'button';
      regenBtn.className = 'btn btn-sm';
      regenBtn.style.cssText = 'border-color:#a855f7;color:#e9d5ff;font-weight:600;';
      regenBtn.textContent = '🤖 AI Tạo lại Kịch bản';
      regenBtn.onclick = async () => {
        const idx = stepIndex >= 0 ? stepIndex : 0;
        const briefPatch = {};
        if (aiNotesInp.value.trim()) briefPatch.notes = aiNotesInp.value.trim();
        if (aiGenreSel.value) briefPatch.shadiao = { genre: aiGenreSel.value };
        const res = await handleResume(job.id, idx, Object.keys(briefPatch).length ? { briefPatch } : null);
        if (res?.ok) {
          openInspectors.delete(job.id);
          renderQueueDashboard();
        }
      };
      regenRow.append(aiNotesInp, aiGenreSel, regenBtn);
      regenBox.append(regenTitle, regenRow);
      body.append(regenBox);

      const foot = document.createElement('div');
      foot.className = 'q-ins-foot';
      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn btn-sm';
      saveBtn.textContent = '💾 Lưu chỉnh sửa (Manual)';
      saveBtn.onclick = async () => {
        const r = await apiJson(`/api/episodes/${encodeURIComponent(job.episodeId)}/story-edit`, 'POST', {
          title: titleInp.value.trim(),
          genre: genreSel.value,
          aspectRatio: aspectSel.value,
          scenes: sceneEdits.map((x) => ({ id: x.id, speaker: x.spkSel.value, narration: x.inp.value })),
        });
        if (r.ok) {
          hooks.toast('✅ Đã lưu chỉnh sửa kịch bản (Manual)!', 'ok');
          insState.el = null;
          renderQueueDashboard();
        } else {
          hooks.toast(r.error || 'Lỗi lưu kịch bản', 'error');
        }
      };
      foot.append(saveBtn);
      if (job.status === 'awaiting_review') {
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'btn btn-sm primary';
        okBtn.textContent = '✅ Duyệt Kịch bản & Chạy bước tiếp theo';
        okBtn.onclick = () => void handleResume(job.id);
        foot.append(okBtn);
      }
      body.append(foot);
      return;
    }

    if (k === 'audio') {
      const info = document.createElement('div');
      info.className = 'q-ins-meta';
      const durTxt = data.durationSec != null ? `${data.durationSec.toFixed(1)}s` : '?';
      const safeBadge = data.shortsSafe === true ? '🟢 Chuẩn <= 59.5s' : data.shortsSafe === false ? '🟡 > 59.5s (Video dài)' : '';
      info.innerHTML = `<strong>Tổng thời lượng: ${durTxt}</strong> ${safeBadge ? `<span class="pill">${safeBadge}</span>` : ''} <span class="pill">BGM: ${data.bgm || '—'}</span>`;
      body.append(info);

      let aud = null;
      if (data.audioUrl) {
        aud = document.createElement('audio');
        aud.controls = true;
        aud.src = `${data.audioUrl}?t=${Date.now()}`;
        aud.style.cssText = 'width:100%;margin:4px 0;';
        body.append(aud);
      } else {
        const noAud = document.createElement('p');
        noAud.className = 'hint';
        noAud.textContent = 'Chưa có file audio_mastered.mp3 — bạn có thể chỉnh giọng/BGM bên dưới rồi bấm Tạo lại Audio.';
        body.append(noAud);
      }

      // Manual Voice, Rate & BGM Editor
      const langKey = String(data.language || 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
      const bgmCatalog = Array.isArray(overview?.bgmCatalog) ? overview.bgmCatalog : [];

      const cfgBox = document.createElement('div');
      cfgBox.className = 'q-ins-audio-cfg';

      const bgmLbl = document.createElement('label');
      bgmLbl.innerHTML = '<span>Nhạc nền (BGM)</span>';
      const bgmSel = document.createElement('select');
      const seenBgm = new Set();
      if (data.bgm) {
        const o = document.createElement('option');
        o.value = data.bgm;
        o.textContent = `🎵 ${data.bgm} (hiện tại)`;
        o.selected = true;
        bgmSel.append(o);
        seenBgm.add(data.bgm);
      }
      bgmCatalog.forEach((b) => {
        if (seenBgm.has(b.filename)) return;
        const o = document.createElement('option');
        o.value = b.filename;
        o.textContent = `${b.categoryIcon || '🎵'} ${b.title || b.filename}`;
        bgmSel.append(o);
      });
      bgmLbl.append(bgmSel);

      const rateLbl = document.createElement('label');
      rateLbl.innerHTML = '<span>Tốc độ đọc</span>';
      const rateSel = document.createElement('select');
      const curRate = Number(data.rate || 1.0);
      [0.9, 0.95, 1.0, 1.05, 1.1, 1.15, 1.2].forEach((rv) => {
        const o = document.createElement('option');
        o.value = String(rv);
        o.textContent = `${rv.toFixed(2)}x${rv === 1.0 ? ' (Chuẩn)' : ''}`;
        if (Math.abs(rv - curRate) < 0.025) o.selected = true;
        rateSel.append(o);
      });
      rateLbl.append(rateSel);
      cfgBox.append(bgmLbl, rateLbl);

      const voiceSelects = {};
      const voiceKeys = [
        { id: 'narrator', label: 'Giọng Dẫn chuyện (narrator)' },
        ...(data.characters || []).map((c) => ({ id: c.id, label: `Giọng ${c.name || c.id}` })),
      ];
      voiceKeys.forEach((vk) => {
        const vLbl = document.createElement('label');
        const sp = document.createElement('span');
        sp.textContent = vk.label;
        const curV = data.voiceDefaults?.[vk.id] || '';
        const sampleLine = (data.scenes || []).find((sc) => sc.speaker === vk.id)?.narration || '';
        const picker = buildRichVoiceSelect({
          overview,
          lang: langKey,
          value: curV,
          sampleText: sampleLine,
          compact: true,
        });
        voiceSelects[vk.id] = picker.select;
        vLbl.append(sp, picker.root);
        cfgBox.append(vLbl);
      });
      body.append(cfgBox);

      let stopTimer = null;
      const list = document.createElement('div');
      list.className = 'q-ins-scenes';
      const audioLineEdits = [];
      (data.scenes || []).forEach((sc) => {
        const row = document.createElement('div');
        row.className = 'q-ins-scene-row';
        const playSegBtn = document.createElement('button');
        playSegBtn.type = 'button';
        playSegBtn.className = 'btn btn-sm';
        playSegBtn.disabled = !aud;
        playSegBtn.textContent = sc.startSec != null ? `▶ ${sc.startSec.toFixed(1)}s` : '▶';
        playSegBtn.onclick = () => {
          if (!aud) return;
          if (stopTimer) clearTimeout(stopTimer);
          if (sc.startSec != null) aud.currentTime = sc.startSec;
          void aud.play();
          if (sc.endSec != null && sc.startSec != null) {
            stopTimer = setTimeout(() => aud.pause(), Math.max(300, (sc.endSec - sc.startSec) * 1000));
          }
        };
        const spkTag = document.createElement('span');
        spkTag.className = 'q-ins-scene-lbl';
        spkTag.style.minWidth = '130px';
        spkTag.textContent = `#S${sc.id} [${sc.speaker}]`;
        const lineInp = document.createElement('input');
        lineInp.type = 'text';
        lineInp.value = sc.narration || '';
        audioLineEdits.push({ id: sc.id, inp: lineInp });
        row.append(playSegBtn, spkTag, lineInp);
        list.append(row);
      });
      body.append(list);

      const foot = document.createElement('div');
      foot.className = 'q-ins-foot';

      const saveAndRegenBtn = document.createElement('button');
      saveAndRegenBtn.type = 'button';
      saveAndRegenBtn.className = 'btn btn-sm';
      saveAndRegenBtn.textContent = '💾 Lưu giọng/BGM & 🔄 Tạo lại Audio';
      saveAndRegenBtn.onclick = async () => {
        const voiceDefaults = {};
        Object.entries(voiceSelects).forEach(([id, sel]) => {
          voiceDefaults[id] = sel.value;
        });
        const r = await apiJson(`/api/episodes/${encodeURIComponent(job.episodeId)}/audio-edit`, 'POST', {
          bgm: bgmSel.value,
          rate: Number(rateSel.value),
          voiceDefaults,
          scenes: audioLineEdits.map((x) => ({ id: x.id, narration: x.inp.value })),
          jobId: job.id,
          rerunAudio: true,
          audioStepIndex: stepIndex >= 0 ? stepIndex : undefined,
        });
        if (r.ok) {
          hooks.toast('🔄 Đã lưu cấu hình giọng/BGM & xếp hàng tạo lại Audio!', 'ok');
          openInspectors.delete(job.id);
          renderQueueDashboard();
        } else {
          hooks.toast(r.error || 'Lỗi cập nhật Audio', 'error');
        }
      };

      const autoAudioBtn = document.createElement('button');
      autoAudioBtn.type = 'button';
      autoAudioBtn.className = 'btn btn-sm';
      autoAudioBtn.style.cssText = 'border-color:#a855f7;color:#e9d5ff;';
      autoAudioBtn.textContent = '✨ Tự chọn Giọng/BGM & Tạo lại';
      autoAudioBtn.onclick = async () => {
        const r = await apiJson(`/api/episodes/${encodeURIComponent(job.episodeId)}/audio-edit`, 'POST', {
          autoPickVoiceAndBgm: true,
          jobId: job.id,
          rerunAudio: true,
          audioStepIndex: stepIndex >= 0 ? stepIndex : undefined,
        });
        if (r.ok) {
          hooks.toast('✨ Đã tự chọn lại giọng & BGM, đang tạo lại Audio!', 'ok');
          openInspectors.delete(job.id);
          renderQueueDashboard();
        } else {
          hooks.toast(r.error || 'Lỗi tạo lại Audio', 'error');
        }
      };

      const rerunBtn = document.createElement('button');
      rerunBtn.type = 'button';
      rerunBtn.className = 'btn btn-sm';
      rerunBtn.textContent = '🔄 Tạo lại Audio (giữ cấu hình)';
      rerunBtn.onclick = async () => {
        if (stepIndex >= 0) {
          const res = await handleResume(job.id, stepIndex);
          if (res?.ok) {
            openInspectors.delete(job.id);
            renderQueueDashboard();
          }
        }
      };

      foot.append(saveAndRegenBtn, autoAudioBtn, rerunBtn);
      if (job.status === 'awaiting_review') {
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'btn btn-sm primary';
        okBtn.textContent = '✅ Duyệt Audio & Vẽ Nhân vật / Bối cảnh';
        okBtn.onclick = () => void handleResume(job.id);
        foot.append(okBtn);
      }
      body.append(foot);
      return;
    }

    if (k === 'assets') {
      const host = document.createElement('div');
      body.append(host);
      await mountCastingDeck(
        host,
        { id: job.episodeId },
        {
          api: (u) => apiJson(u),
          post: (u, b) => apiJson(u, 'POST', b),
          toast: hooks.toast,
          overview,
          nextButtonLabel: '✅ Duyệt Nhân vật, Bối cảnh & Cảnh → Chụp Stills QA',
          onRegenerateAllAssets:
            stepIndex >= 0
              ? () => {
                  void handleResume(job.id, stepIndex).then((r) => {
                    if (r?.ok) {
                      openInspectors.delete(job.id);
                      renderQueueDashboard();
                    }
                  });
                }
              : undefined,
          onMutated: () => {
            // Keep drawer open while user clicks per-slot approvals
          },
        },
      );
      return;
    }

    if (k === 'stills') {
      if (data.stillsUrl) {
        const im = document.createElement('img');
        im.src = `${data.stillsUrl}?t=${Date.now()}`;
        im.style.cssText = 'width:100%;max-height:420px;object-fit:contain;border-radius:8px;background:#020617;';
        body.append(im);
      } else {
        body.innerHTML = '<p class="hint">Chưa có ảnh stills_qa.jpg.</p>';
      }
      if (data.qaMetrics) {
        const issueCount = data.qaMetrics.issueCount ?? data.qaMetrics.warnings ?? 0;
        const verdictTxt = data.qaMetrics.verdict || (data.qaMetrics.ok && issueCount === 0 ? 'PASS' : 'FAIL');
        const mP = document.createElement('p');
        mP.className = 'hint';
        mP.innerHTML = `<strong>0-Token QA:</strong> <code style="color:${issueCount > 0 ? '#f87171' : '#4ade80'}">${verdictTxt}</code> · lỗi/cảnh báo=<strong>${issueCount}</strong>`;
        body.append(mP);
        if (Array.isArray(data.qaMetrics.issues) && data.qaMetrics.issues.length > 0) {
          // Group duplicate issues by scene number + issue type to avoid spamming 100+ repeated rows
          const sceneMap = new Map();
          for (const iss of data.qaMetrics.issues) {
            const rawScene = typeof iss === 'string'
              ? '?'
              : (iss.shot ?? iss.sceneId ?? iss.scene ?? '?');
            const sceneKey = String(rawScene);
            const code = typeof iss === 'string' ? 'QA' : (iss.type || iss.code || 'QA');
            const rawMsg = typeof iss === 'string'
              ? iss
              : (iss.message || iss.detail || JSON.stringify(iss));
            // Strip fluctuating distance numbers like "at d=3.42m" when grouping duplicates
            const normMsg = String(rawMsg).replace(/\s+at\s+d=[\d.]+m\b/g, '').trim();
            if (!sceneMap.has(sceneKey)) sceneMap.set(sceneKey, new Map());
            const typeMap = sceneMap.get(sceneKey);
            const entryKey = `${code}::${normMsg}`;
            if (!typeMap.has(entryKey)) {
              typeMap.set(entryKey, { code, msg: normMsg, count: 1 });
            } else {
              typeMap.get(entryKey).count += 1;
            }
          }
          const ul = document.createElement('ul');
          ul.className = 'q-qa-issue-list';
          const sortedScenes = [...sceneMap.entries()].sort((a, b) => (Number(a[0]) || 999) - (Number(b[0]) || 999));
          sortedScenes.slice(0, 8).forEach(([sceneKey, typeMap]) => {
            const li = document.createElement('li');
            const parts = [...typeMap.values()].map(
              (it) => `${it.code}${it.count > 1 ? ` ×${it.count}` : ''}: ${it.msg}`,
            );
            li.textContent = `[Cảnh ${sceneKey}] ${parts.join(' · ')}`;
            ul.append(li);
          });
          if (sortedScenes.length > 8) {
            const more = document.createElement('li');
            more.style.color = '#94a3b8';
            more.textContent = `… và còn ${sortedScenes.length - 8} cảnh khác.`;
            ul.append(more);
          }
          body.append(ul);
        }
      }
      if (data.qaVerdict) {
        const vP = document.createElement('p');
        vP.className = 'hint';
        vP.innerHTML = `<strong>Vision QA (${data.qaVerdict.engine || '?'}):</strong> <code>${data.qaVerdict.verdict}</code> — ${data.qaVerdict.summary || ''}`;
        body.append(vP);
      }
      const foot = document.createElement('div');
      foot.className = 'q-ins-foot';
      let autoFixPanel = null;
      if (job.engine === 'threejs-2d3d') {
        autoFixPanel = document.createElement('div');
        autoFixPanel.className = 'q-autofix-panel';
        autoFixPanel.hidden = true;
        autoFixPanel.innerHTML = `
          <div class="q-autofix-head">
            <span class="q-autofix-phase"><span class="q-pulse-dot"></span><strong class="q-af-phase-txt">Đang khởi chạy…</strong></span>
            <span class="q-autofix-right"><span class="q-af-pct">0%</span> · <span class="q-af-timer">⏱ 00:00</span></span>
          </div>
          <div class="q-autofix-bar"><div class="q-autofix-fill" style="width:0%"></div></div>
          <div class="q-autofix-msg">Đang chuẩn bị Tự động Fix QA (0 AGY tok)…</div>
          <div class="q-autofix-stats"></div>
        `;

        const autoFixBtn = document.createElement('button');
        autoFixBtn.type = 'button';
        autoFixBtn.className = 'btn btn-sm primary';
        autoFixBtn.textContent = '🛠 Tự động Fix QA (0 AGY tok)';
        autoFixBtn.onclick = async () => {
          autoFixBtn.disabled = true;
          autoFixBtn.textContent = '⏳ Đang tự sửa QA (0 AGY tok)…';
          autoFixPanel.hidden = false;
          autoFixPanel.classList.remove('is-done', 'is-error');

          const opId = `autofix_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
          const startedMs = Date.now();
          const phaseEl = autoFixPanel.querySelector('.q-af-phase-txt');
          const pctEl = autoFixPanel.querySelector('.q-af-pct');
          const timerEl = autoFixPanel.querySelector('.q-af-timer');
          const fillEl = autoFixPanel.querySelector('.q-autofix-fill');
          const msgEl = autoFixPanel.querySelector('.q-autofix-msg');
          const statsEl = autoFixPanel.querySelector('.q-autofix-stats');

          const fmtClock = (ms) => {
            const sec = Math.max(0, Math.floor(ms / 1000));
            const mm = String(Math.floor(sec / 60)).padStart(2, '0');
            const ss = String(sec % 60).padStart(2, '0');
            return `⏱ ${mm}:${ss}`;
          };

          const renderStats = (meta) => {
            if (!meta || !statsEl) return;
            const chips = [];
            if (meta.alphaChecked !== undefined) {
              chips.push(`Ảnh Alpha: ${meta.alphaRepaired ?? 0}/${meta.alphaChecked} sửa`);
            }
            if (meta.stillsTotal > 0) {
              chips.push(`Cảnh Stills: ${meta.stillsDone ?? 0}/${meta.stillsTotal}`);
            }
            if (meta.patchedLines !== undefined && meta.patchedLines > 0) {
              chips.push(`Vá DSL: ${meta.patchedLines} dòng`);
            }
            if (meta.issuesBefore !== undefined || meta.issuesAfter !== undefined) {
              const bef = meta.issuesBefore ?? '?';
              const aft = meta.issuesAfter ?? '…';
              chips.push(`Lỗi 0-tok: ${bef} → ${aft}`);
            }
            statsEl.innerHTML = chips.map((c) => `<span class="q-af-chip">${c}</span>`).join('');
          };

          const timerId = setInterval(() => {
            if (timerEl) timerEl.textContent = fmtClock(Date.now() - startedMs);
          }, 1000);

          let polling = true;
          const pollProgress = async () => {
            while (polling) {
              try {
                const pr = await fetch(`/api/progress?id=${encodeURIComponent(opId)}`).then((r) => r.json()).catch(() => null);
                const p = pr?.progress;
                if (p) {
                  const pct = Math.max(0, Math.min(100, Number(p.pct || 0)));
                  if (pctEl) pctEl.textContent = `${pct}%`;
                  if (fillEl) fillEl.style.width = `${pct}%`;
                  if (msgEl && p.message) msgEl.textContent = p.message;
                  if (phaseEl && p.meta?.phase) phaseEl.textContent = p.meta.phase;
                  renderStats(p.meta);
                  if (p.status === 'done' || p.status === 'error') break;
                }
              } catch {
                // keep polling until POST resolves
              }
              await new Promise((r) => setTimeout(r, 800));
            }
          };
          void pollProgress();

          try {
            const out = await apiJson(`/api/episodes/${encodeURIComponent(job.episodeId)}/auto-fix-qa`, 'POST', { opId });
            polling = false;
            clearInterval(timerId);
            if (timerEl) timerEl.textContent = fmtClock(Date.now() - startedMs);
            if (out?.ok) {
              const stillHasErrors = out.verdict !== 'PASS' || (out.issuesAfter ?? 0) > 0;
              autoFixPanel.classList.add(stillHasErrors ? 'is-error' : 'is-done');
              if (phaseEl) {
                phaseEl.textContent = stillHasErrors
                  ? `Đã sửa 1 lượt — còn ${out.issuesAfter ?? '?'} lỗi (${out.verdict || 'FAIL'})`
                  : `Hoàn tất (${out.verdict || 'PASS'} · 0 lỗi!)`;
              }
              if (pctEl) pctEl.textContent = '100%';
              if (fillEl) fillEl.style.width = '100%';
              if (msgEl) {
                msgEl.textContent = stillHasErrors
                  ? `${out.summary || 'Vẫn còn lỗi sau vòng sửa này.'} — Bạn có thể bấm nút "Sửa tiếp QA" để chạy tiếp cho đến khi hết lỗi.`
                  : out.summary || 'Đã hoàn tất Tự động Fix QA (0 lỗi)!';
              }
              renderStats({
                alphaChecked: out.alphaChecked,
                alphaRepaired: out.alphaRepaired,
                stillsDone: out.qaMetrics?.totalShots,
                stillsTotal: out.qaMetrics?.totalShots,
                patchedLines: out.patchedLines,
                issuesBefore: out.issuesBefore,
                issuesAfter: out.issuesAfter,
              });
              autoFixBtn.disabled = false;
              autoFixBtn.textContent = stillHasErrors
                ? '🛠 Sửa tiếp QA còn lại (0 AGY tok)'
                : '🛠 Tự động Fix QA (0 AGY tok)';
              hooks.toast(
                `🛠 Auto-Fix QA xong: ${out.verdict} (Alpha sửa: ${out.alphaRepaired || 0}, Vá DSL: ${out.patchedLines || 0}, Lỗi 0-tok: ${out.issuesBefore ?? '?'} → ${out.issuesAfter ?? '?'})`,
                stillHasErrors ? 'warn' : 'ok',
              );
              setTimeout(() => {
                openInspectors.set(job.id, { stepId: insState.stepId, kind: 'stills', el: null });
                renderQueueDashboard();
              }, 1100);
            } else {
              autoFixPanel.classList.add('is-error');
              if (phaseEl) phaseEl.textContent = 'Thất bại';
              if (msgEl) msgEl.textContent = out?.error || 'Auto-Fix QA thất bại';
              hooks.toast(out?.error || 'Auto-Fix QA thất bại', 'error');
              autoFixBtn.disabled = false;
              autoFixBtn.textContent = '🛠 Tự động Fix QA (0 AGY tok)';
            }
          } catch (err) {
            polling = false;
            clearInterval(timerId);
            autoFixPanel.classList.add('is-error');
            if (phaseEl) phaseEl.textContent = 'Lỗi kết nối / timeout';
            if (msgEl) msgEl.textContent = err?.message || 'Lỗi Auto-Fix QA';
            hooks.toast(err?.message || 'Lỗi Auto-Fix QA', 'error');
            autoFixBtn.disabled = false;
            autoFixBtn.textContent = '🛠 Tự động Fix QA (0 AGY tok)';
          }
        };
        foot.append(autoFixBtn);
      }
      const assetsStep = job.steps.find((s) => s.milestoneKey === 'assets' || /asset/i.test(s.id));
      if (assetsStep) {
        const backAssetsBtn = document.createElement('button');
        backAssetsBtn.type = 'button';
        backAssetsBtn.className = 'btn btn-sm';
        backAssetsBtn.textContent = '🎭 Quay lại sửa Nhân vật & Cảnh (Mốc 3)';
        backAssetsBtn.onclick = () => {
          openInspectors.set(job.id, { stepId: assetsStep.id, kind: 'assets', el: null });
          renderQueueDashboard();
        };
        foot.append(backAssetsBtn);
      }
      if (stepIndex >= 0) {
        const rerunStillsBtn = document.createElement('button');
        rerunStillsBtn.type = 'button';
        rerunStillsBtn.className = 'btn btn-sm';
        rerunStillsBtn.textContent = '🔄 Chụp & QA lại Stills';
        rerunStillsBtn.onclick = () => {
          void handleResume(job.id, stepIndex).then((r) => {
            if (r?.ok) {
              openInspectors.delete(job.id);
              renderQueueDashboard();
            }
          });
        };
        foot.append(rerunStillsBtn);
      }
      if (job.status === 'awaiting_review') {
        const okBtn = document.createElement('button');
        okBtn.type = 'button';
        okBtn.className = 'btn btn-sm primary';
        okBtn.textContent = '✅ Duyệt Stills QA & Render MP4';
        okBtn.onclick = () => void handleResume(job.id);
        foot.append(okBtn);
      }
      body.append(foot);
      if (autoFixPanel) body.append(autoFixPanel);
      return;
    }

    if (data.finalUrl) {
      const vid = document.createElement('video');
      vid.controls = true;
      vid.src = `${data.finalUrl}?t=${Date.now()}`;
      vid.style.cssText = 'width:100%;max-height:380px;border-radius:8px;background:#000;';
      body.append(vid);
    } else {
      body.innerHTML = '<p class="hint">Video chưa xuất bản xong.</p>';
    }
  })();

  return wrap;
}

function buildStepStrip(job) {
  const ol = document.createElement('ol');
  ol.className = 'q-steps';
  const curIns = openInspectors.get(job.id);
  job.steps.forEach((step, idx) => {
    const li = document.createElement('li');
    const isCurrent = idx === job.currentStepIndex;
    const isClickable = step.status === 'done' || (job.status === 'awaiting_review' && idx === Math.max(0, job.currentStepIndex - 1));
    const isInspected = curIns && curIns.stepId === step.id;
    li.className = `q-step is-${step.status}${isCurrent ? ' is-current' : ''}${isClickable ? ' is-clickable' : ''}${isInspected ? ' is-inspected' : ''}`;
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
    const lblBtn = document.createElement('button');
    lblBtn.type = 'button';
    lblBtn.className = 'q-step-btn';
    lblBtn.innerHTML = `<span class="q-step-ico">${icon}</span><span class="q-step-lbl"></span>`;
    lblBtn.querySelector('.q-step-lbl').textContent = `${idx + 1}. ${step.label}${pctPart}`;
    if (isClickable) {
      lblBtn.title = 'Click để mở xem nội dung / nghe audio / duyệt ảnh của bước này';
      lblBtn.onclick = () => {
        const kind = inferStepInspectorKind(step);
        if (curIns && curIns.stepId === step.id) {
          openInspectors.delete(job.id);
        } else {
          openInspectors.set(job.id, { stepId: step.id, kind, el: null });
        }
        renderQueueDashboard();
      };
    }
    li.append(lblBtn);

    if (step.milestoneKey) {
      const autoLbl = document.createElement('label');
      autoLbl.className = 'q-step-auto';
      autoLbl.title = 'Tick để tự chạy qua mốc này không cần bấm duyệt tay';
      const autoChk = document.createElement('input');
      autoChk.type = 'checkbox';
      autoChk.checked = step.pauseAfter === false;
      autoChk.onchange = () => void handleToggleJobMilestoneAuto(job.id, step.milestoneKey, autoChk.checked);
      autoLbl.append(autoChk, 'Auto');
      li.append(autoLbl);
    }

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
  let statusText = `${meta.icon} ${meta.label}`;
  if (job.status === 'awaiting_review') {
    const prevStep = job.steps[Math.max(0, (job.currentStepIndex || 1) - 1)];
    const rk = prevStep?.reviewKind || prevStep?.milestoneKey;
    const reviewLabel =
      rk === 'story' || rk === 'content'
        ? 'Chờ duyệt Kịch bản'
        : rk === 'audio'
          ? 'Chờ duyệt Audio'
          : rk === 'assets'
            ? 'Chờ duyệt Nhân vật & Cảnh'
            : 'Chờ duyệt Stills QA';
    statusText = `${meta.icon} ${reviewLabel}`;
  }
  statusBadge.textContent = statusText;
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

    if (job.status === 'awaiting_review') {
      const prevStepIdx = Math.max(0, (job.currentStepIndex || 1) - 1);
      const revBtn = document.createElement('button');
      revBtn.type = 'button';
      revBtn.className = 'btn btn-sm';
      revBtn.style.cssText = 'border-color:#38bdf8;color:#7dd3fc;font-weight:600;';
      revBtn.textContent =
        rk === 'assets'
          ? '✏️ Sửa Nhân vật & Cảnh'
          : rk === 'audio'
            ? '✏️ Nghe / Sửa Audio'
            : rk === 'story' || rk === 'content'
              ? '✏️ Xem / Sửa Kịch bản'
              : '👀 Xem / Sửa Stills QA';
      revBtn.onclick = () => {
        if (prevDoneStep) {
          openInspectors.set(job.id, { stepId: prevDoneStep.id, kind: rk || inferStepInspectorKind(prevDoneStep), el: null });
          renderQueueDashboard();
        }
      };
      actions.append(revBtn);

      if (prevDoneStep) {
        const regenStepBtn = document.createElement('button');
        regenStepBtn.type = 'button';
        regenStepBtn.className = 'btn btn-sm';
        regenStepBtn.style.cssText = 'border-color:#a855f7;color:#e9d5ff;font-weight:600;';
        regenStepBtn.textContent =
          rk === 'story' || rk === 'content'
            ? '🤖 AI Tạo lại Kịch bản'
            : rk === 'audio'
              ? '🔄 Tạo lại Audio'
              : rk === 'assets'
                ? '🤖 AI Vẽ lại Bước 3'
                : '🔄 Chụp lại Stills';
        regenStepBtn.title = 'Mở sửa / chạy lại bước vừa xong bằng AI hoặc Manual thay vì chỉ đi tiếp';
        regenStepBtn.onclick = () => {
          if (rk === 'story' || rk === 'content') {
            openInspectors.set(job.id, { stepId: prevDoneStep.id, kind: rk, el: null });
            renderQueueDashboard();
            setTimeout(() => {
              const cardEl = document.querySelector(`[data-job-id="${CSS.escape(job.id)}"] .q-ins-ai-notes`);
              if (cardEl) cardEl.focus();
            }, 150);
          } else {
            void handleResume(job.id, prevStepIdx);
          }
        };
        actions.append(regenStepBtn);
      }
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

    const editEpBtn = document.createElement('button');
    editEpBtn.type = 'button';
    editEpBtn.className = 'btn btn-sm';
    editEpBtn.style.cssText = 'border-color:#38bdf8;color:#7dd3fc;font-weight:600;';
    editEpBtn.textContent = '✏️ Sửa kịch bản / Nhân vật';
    editEpBtn.title = 'Mở trình chỉnh sửa tập (kịch bản, nhân vật, góc máy, audio) rồi render lại';
    editEpBtn.onclick = () => hooks.onOpenEpisode(job.episodeId, { openEditor: true });
    actions.append(editEpBtn);

    const renderStepIdx = job.steps.findIndex((s) => s.id === 'render' || /(^|_)render$/i.test(String(s.id || '')));
    if (renderStepIdx >= 0 && job.kind !== 'create_antigravity') {
      const rerenderBtn = document.createElement('button');
      rerenderBtn.type = 'button';
      rerenderBtn.className = 'btn btn-sm';
      rerenderBtn.style.cssText = 'border-color:#10b981;color:#6ee7b7;font-weight:600;';
      rerenderBtn.textContent = '🔄 Render lại Video (0 tok)';
      rerenderBtn.title = 'Chạy lại từ bước Render + Master (-14 LUFS) dùng nguyên giọng đọc & ảnh nhân vật đã có (0 AI token, $0)';
      rerenderBtn.onclick = () => void handleResume(job.id, renderStepIdx, { resetDownstream: true });
      actions.append(rerenderBtn);
    }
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

  // Inline Step Inspector Drawer (Story / Audio / Assets & Scenes / Stills / Video)
  const insState = openInspectors.get(job.id);
  if (insState) {
    card.append(buildStepInspectorDrawer(job, insState));
  }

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

  const autoWrap = document.createElement('div');
  autoWrap.className = 'q-auto-defaults';
  autoWrap.innerHTML = '<span class="hint" style="font-size:11.5px">⚡ Auto mặc định qua mốc:</span>';
  const defAuto = settings.autoMilestones || {};
  [
    ['story', '1. Kịch bản'],
    ['audio', '2. Audio'],
    ['assets', '3. Nhân vật/BG'],
    ['stills', '4. Stills QA'],
    ['qaFix', '🛠 Auto Fix QA'],
  ].forEach(([mk, lbl]) => {
    const l = document.createElement('label');
    l.className = 'q-check';
    const c = document.createElement('input');
    c.type = 'checkbox';
    c.checked = Boolean(defAuto[mk]);
    c.onchange = () => void handleUpdateSettings({ autoMilestones: { ...defAuto, [mk]: c.checked } });
    l.append(c, ` ${lbl}`);
    autoWrap.append(l);
  });
  ctrl.append(autoWrap);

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
