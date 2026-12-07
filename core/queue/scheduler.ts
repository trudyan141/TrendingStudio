import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, statfsSync, statSync } from 'node:fs';
import os from 'node:os';
import { resolve } from 'node:path';
import { isVideoToolboxAvailable } from '../media/video_encoder.js';
import {
  areStepArtifactsReady,
  buildPipelineSteps,
  recalcJobProgress,
  resolveAutoMilestones,
  resolveEpisodeEngine,
} from './pipelines.js';
import {
  appendJobLog,
  cleanupJobTempFiles,
  deleteJobLog,
  loadQueueJobs,
  loadQueueSettings,
  readJobLog,
  refreshTempStats,
  saveQueueJobs,
  saveQueueSettings,
  writePipelineStateFile,
} from './store.js';
import type {
  AutoMilestonesConfig,
  EnqueueRequest,
  HardwareTelemetry,
  MilestoneKey,
  QueueJob,
  QueuePreset,
  QueueSettings,
  QueueSnapshot,
  QueueStep,
  QueueSummary,
  ResourceLane,
} from './types.js';

const ROOT = resolve('.');
const TRANSIENT_ERROR_RE =
  /ECONNRESET|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|socket hang up|429|503|502|Too Many Requests|Target page, context or browser has been closed|Navigation timeout|Timeout \d+ms exceeded/i;

export interface CallbackContext {
  job: QueueJob;
  step: QueueStep;
  signal: AbortSignal;
  onProgress: (pct: number, detail: string) => void;
  appendLog: (text: string) => void;
}

export type QueueCallbackExecutor = (ctx: CallbackContext) => Promise<void>;

interface ActiveRunner {
  jobId: string;
  stepId: string;
  lane: ResourceLane;
  child?: ChildProcess;
  abortController?: AbortController;
  startedAt: number;
  lastPct: number;
  lastPctAt: number;
  emaPctPerSec: number | null;
}

function measureRealFreeRamGb(): number {
  const total = os.totalmem();
  if (process.platform === 'darwin') {
    try {
      const out = execFileSync('vm_stat', [], { encoding: 'utf8', timeout: 1500 });
      const pageSizeMatch = /page size of (\d+) bytes/i.exec(out);
      const pageSize = pageSizeMatch ? Number(pageSizeMatch[1]) : 16384;
      const grab = (label: string): number => {
        const m = new RegExp(`${label}:\\s+(\\d+)\\.`, 'i').exec(out);
        return m ? Number(m[1]) : 0;
      };
      // On macOS, free + inactive + speculative + purgeable are immediately reclaimable for new workloads
      const pages =
        grab('Pages free') +
        grab('Pages inactive') +
        grab('Pages speculative') +
        grab('Pages purgeable');
      const availBytes = Math.min(total, pages * pageSize);
      if (availBytes > 0) return Number((availBytes / 1024 ** 3).toFixed(2));
    } catch {
      // fall through
    }
  }
  return Number((os.freemem() / 1024 ** 3).toFixed(2));
}

function measureFreeDiskGb(): number {
  try {
    const st = statfsSync(ROOT);
    const bytes = Number(st.bavail) * Number(st.bsize);
    return Number((bytes / 1024 ** 3).toFixed(1));
  } catch {
    return 50;
  }
}

export class QueueManager extends EventEmitter {
  private jobs: QueueJob[] = [];
  private settings: QueueSettings;
  private active = new Map<string, ActiveRunner>();
  private callbacks = new Map<string, QueueCallbackExecutor>();
  private retryTimers = new Map<string, NodeJS.Timeout>();
  private persistTimer: NodeJS.Timeout | null = null;
  private emitTimer: NodeJS.Timeout | null = null;
  private watchTimer: NodeJS.Timeout | null = null;
  private hwCache: { at: number; freeRamGb: number; freeDiskGb: number } = {
    at: 0,
    freeRamGb: 6,
    freeDiskGb: 50,
  };

  constructor() {
    super();
    this.settings = loadQueueSettings();
    this.jobs = loadQueueJobs();
    this.startExternalWatcher();
  }

  registerCallback(name: string, fn: QueueCallbackExecutor): void {
    this.callbacks.set(name, fn);
  }

  private schedulePersist(): void {
    if (this.persistTimer) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      saveQueueJobs(this.jobs);
    }, 250);
  }

  private persistNow(): void {
    if (this.persistTimer) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    saveQueueJobs(this.jobs);
  }

  private scheduleBroadcast(): void {
    if (this.emitTimer) return;
    this.emitTimer = setTimeout(() => {
      this.emitTimer = null;
      this.emit('snapshot', this.getSnapshot());
    }, 220);
  }

  private broadcastNow(): void {
    if (this.emitTimer) {
      clearTimeout(this.emitTimer);
      this.emitTimer = null;
    }
    this.emit('snapshot', this.getSnapshot());
  }

  private getLimitsByLane(): Record<ResourceLane, number> {
    return {
      browser_ai: 1,
      heavy_ml: 1,
      render_visual: Math.max(1, Math.min(4, this.settings.maxRenderConcurrent)),
      io_light: Math.max(1, Math.min(6, this.settings.maxLightConcurrent)),
      external_chat: 99,
    };
  }

  private getActiveByLane(): Record<ResourceLane, number> {
    const counts: Record<ResourceLane, number> = {
      browser_ai: 0,
      heavy_ml: 0,
      render_visual: 0,
      io_light: 0,
      external_chat: 0,
    };
    for (const r of this.active.values()) {
      counts[r.lane] = (counts[r.lane] ?? 0) + 1;
    }
    for (const j of this.jobs) {
      if (j.kind === 'create_antigravity' && j.status === 'running') {
        counts.external_chat += 1;
      }
    }
    return counts;
  }

  getHardwareTelemetry(force = false): HardwareTelemetry {
    const now = Date.now();
    if (force || now - this.hwCache.at > 3000) {
      this.hwCache = {
        at: now,
        freeRamGb: measureRealFreeRamGb(),
        freeDiskGb: measureFreeDiskGb(),
      };
    }
    const cpus = os.cpus();
    const vt = isVideoToolboxAvailable();
    const activeByLane = this.getActiveByLane();
    const limitsByLane = this.getLimitsByLane();
    return {
      platform: process.platform,
      cpuModel: cpus[0]?.model?.trim() || 'CPU',
      cpuCores: cpus.length || 4,
      totalRamGb: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
      freeRamGb: this.hwCache.freeRamGb,
      freeDiskGb: this.hwCache.freeDiskGb,
      videoToolboxAvailable: vt,
      hwAccelActive: vt && this.settings.hwAccelVideoToolbox,
      activeByLane,
      limitsByLane,
      diskGuardTriggered: this.hwCache.freeDiskGb < this.settings.diskGuardMinGb,
      ramGuardTriggered: this.hwCache.freeRamGb < this.settings.ramGuardMinGb,
    };
  }

  getSummary(): QueueSummary {
    const summary: QueueSummary = {
      total: this.jobs.length,
      running: 0,
      queued: 0,
      stopped: 0,
      awaitingReview: 0,
      failed: 0,
      interrupted: 0,
      done: 0,
      activeTotal: 0,
    };
    for (const j of this.jobs) {
      if (j.status === 'running' || j.status === 'stopping') summary.running++;
      else if (j.status === 'queued') summary.queued++;
      else if (j.status === 'stopped') summary.stopped++;
      else if (j.status === 'awaiting_review') summary.awaitingReview++;
      else if (j.status === 'failed') summary.failed++;
      else if (j.status === 'interrupted') summary.interrupted++;
      else if (j.status === 'done') summary.done++;
    }
    summary.activeTotal = summary.running + summary.queued;
    return summary;
  }

  getSnapshot(): QueueSnapshot {
    return {
      updatedAt: Date.now(),
      summary: this.getSummary(),
      settings: { ...this.settings },
      hardware: this.getHardwareTelemetry(),
      jobs: this.jobs,
    };
  }

  getJob(jobId: string): QueueJob | undefined {
    return this.jobs.find((j) => j.id === jobId);
  }

  getJobLog(jobId: string): string {
    const fileLog = readJobLog(jobId);
    if (fileLog) return fileLog;
    return this.getJob(jobId)?.outputTail ?? '';
  }

  hasActiveJobForEpisode(episodeId: string): QueueJob | undefined {
    return this.jobs.find(
      (j) => j.episodeId === episodeId && (j.status === 'running' || j.status === 'stopping' || j.status === 'queued'),
    );
  }

  updateSettings(patch: Partial<QueueSettings>): QueueSettings {
    const next: QueueSettings = { ...this.settings, ...patch };
    if (patch.preset && patch.maxRenderConcurrent === undefined) {
      const presetMap: Record<QueuePreset, number> = { light: 1, balanced: 2, max: 3 };
      next.maxRenderConcurrent = presetMap[patch.preset] ?? 2;
    }
    next.maxRenderConcurrent = Math.max(1, Math.min(4, Number(next.maxRenderConcurrent || 2)));
    next.maxLightConcurrent = Math.max(1, Math.min(6, Number(next.maxLightConcurrent || 3)));
    next.autoRetryCount = Math.max(0, Math.min(3, Number(next.autoRetryCount ?? 2)));
    next.diskGuardMinGb = Math.max(1, Math.min(50, Number(next.diskGuardMinGb ?? 5)));
    next.ramGuardMinGb = Math.max(0.5, Math.min(12, Number(next.ramGuardMinGb ?? 2)));
    if (patch.autoMilestones && typeof patch.autoMilestones === 'object') {
      next.autoMilestones = {
        ...this.settings.autoMilestones,
        ...patch.autoMilestones,
      };
    }
    this.settings = next;
    saveQueueSettings(this.settings);
    this.broadcastNow();
    this.tick();
    return { ...this.settings };
  }

  setJobMilestoneAuto(
    jobId: string,
    milestoneKey: MilestoneKey,
    auto: boolean,
  ): { ok: boolean; error?: string; job?: QueueJob } {
    const job = this.getJob(jobId);
    if (!job) return { ok: false, error: 'Không tìm thấy tiến trình' };
    const current: AutoMilestonesConfig = job.autoMilestones ?? {
      story: false,
      audio: false,
      assets: false,
      stills: false,
    };
    job.autoMilestones = { ...current, [milestoneKey]: auto };
    for (const s of job.steps) {
      if (s.milestoneKey === milestoneKey) {
        s.pauseAfter = !auto;
      }
    }
    job.updatedAt = Date.now();
    // If paused right after this milestone and user just switched it to Auto, immediately resume!
    const prevStep = job.currentStepIndex > 0 ? job.steps[job.currentStepIndex - 1] : undefined;
    if (auto && job.status === 'awaiting_review' && prevStep?.milestoneKey === milestoneKey) {
      return this.resumeJob(jobId);
    }
    writePipelineStateFile(job);
    this.persistNow();
    this.broadcastNow();
    return { ok: true, job };
  }

  enqueue(req: EnqueueRequest): QueueJob {
    const now = Date.now();
    const id = `q_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const engine = req.engine || resolveEpisodeEngine(req.episodeId);
    const mergedAuto: AutoMilestonesConfig = {
      ...this.settings.autoMilestones,
      ...(req.autoMilestones ?? {}),
    };
    const reqWithAuto: EnqueueRequest = { ...req, engine, autoMilestones: mergedAuto };
    const autoMilestones = resolveAutoMilestones(reqWithAuto);
    const steps = buildPipelineSteps(reqWithAuto);

    const job: QueueJob = {
      id,
      episodeId: req.episodeId,
      title: req.title?.trim() || req.episodeId,
      engine,
      kind: req.kind,
      status: req.kind === 'create_antigravity' ? 'running' : 'queued',
      priority: typeof req.priority === 'number' ? req.priority : 0,
      createdAt: now,
      updatedAt: now,
      startedAt: req.kind === 'create_antigravity' ? now : null,
      finishedAt: null,
      steps,
      currentStepIndex: 0,
      overallPct: 0,
      detail:
        req.kind === 'create_antigravity'
          ? 'Đã mở phiên chat Antigravity mới (0 token theo dõi tiến độ)…'
          : 'Đang chờ trong hàng đợi…',
      etaSec: null,
      fps: null,
      error: null,
      resumeHint: null,
      projectDir: req.projectDir ?? null,
      tempBytes: 0,
      tempStaleDays: 0,
      pauseAtStillsQa: Boolean(req.pauseAtStillsQa),
      autoMilestones,
      conversationId: req.conversationId ?? null,
      payload: req.payload ?? {},
      outputTail: '',
    };

    refreshTempStats(job);
    this.jobs.unshift(job);
    writePipelineStateFile(job);
    this.persistNow();
    this.broadcastNow();
    this.tick();
    return job;
  }

  async stopJob(jobId: string): Promise<{ ok: boolean; error?: string; job?: QueueJob }> {
    const job = this.getJob(jobId);
    if (!job) return { ok: false, error: 'Không tìm thấy tiến trình' };

    const retryT = this.retryTimers.get(jobId);
    if (retryT) {
      clearTimeout(retryT);
      this.retryTimers.delete(jobId);
    }

    if (job.status === 'queued') {
      job.status = 'stopped';
      job.updatedAt = Date.now();
      job.detail = 'Đã dừng khi đang chờ — bấm Tiếp tục để đưa lại vào hàng đợi.';
      job.resumeHint = 'Chưa chạy bước nào — bấm Tiếp tục để bắt đầu.';
      writePipelineStateFile(job);
      this.persistNow();
      this.broadcastNow();
      return { ok: true, job };
    }

    if (job.kind === 'create_antigravity' && job.status === 'running') {
      job.status = 'stopped';
      job.updatedAt = Date.now();
      job.detail = 'Đã ngừng theo dõi phiên Antigravity này (phiên chat vẫn giữ nguyên trong Antigravity).';
      job.resumeHint = 'Bấm Tiếp tục để theo dõi lại tiến độ file của tập này.';
      this.persistNow();
      this.broadcastNow();
      return { ok: true, job };
    }

    const runner = this.active.get(jobId);
    if (!runner) {
      if (job.status === 'running' || job.status === 'stopping') {
        job.status = 'stopped';
        job.updatedAt = Date.now();
        this.persistNow();
        this.broadcastNow();
      }
      return { ok: true, job };
    }

    job.status = 'stopping';
    job.updatedAt = Date.now();
    job.detail = 'Đang dừng sạch tiến trình & lưu checkpoint…';
    this.broadcastNow();

    // Cooperative callback abort
    if (runner.abortController) {
      try {
        runner.abortController.abort(new Error('USER_STOPPED'));
      } catch {
        // ignore
      }
    }

    // Kill entire process group cleanly so zero zombie Chrome/FFmpeg/Python remain
    if (runner.child && runner.child.pid) {
      const pid = runner.child.pid;
      await this.killProcessTree(pid, runner.child);
    }

    const step = job.steps[job.currentStepIndex];
    if (step && step.status === 'running') {
      step.status = 'stopped';
    }
    job.status = 'stopped';
    job.etaSec = null;
    job.fps = null;
    job.updatedAt = Date.now();
    refreshTempStats(job);
    const stepLabel = step?.label ?? 'bước hiện tại';
    const pctText = step && step.pct > 0 ? ` (${step.pct}%)` : '';
    job.resumeHint = `Đã dừng tại "${stepLabel}"${pctText} & giữ nguyên checkpoint. Bấm "Tiếp tục" để chạy nối!`;
    job.detail = job.resumeHint;
    this.active.delete(jobId);
    writePipelineStateFile(job);
    this.persistNow();
    this.broadcastNow();
    this.tick();
    return { ok: true, job };
  }

  private async killProcessTree(pid: number, child: ChildProcess): Promise<void> {
    const tryKill = (sig: NodeJS.Signals) => {
      if (process.platform !== 'win32') {
        try {
          process.kill(-pid, sig);
          return;
        } catch {
          // fallback to single pid
        }
      }
      try {
        child.kill(sig);
      } catch {
        // ignore already exited
      }
    };

    tryKill('SIGTERM');
    await new Promise<void>((resolveWait) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolveWait();
      };
      const t = setTimeout(() => {
        tryKill('SIGKILL');
        setTimeout(finish, 250);
      }, 1800);
      child.once('close', () => {
        clearTimeout(t);
        finish();
      });
      if (child.exitCode !== null || child.killed) {
        clearTimeout(t);
        finish();
      }
    });
  }

  resumeJob(
    jobId: string,
    opts?: { retryStepIndex?: number; briefPatch?: Record<string, unknown>; resetDownstream?: boolean },
  ): { ok: boolean; error?: string; job?: QueueJob } {
    const job = this.getJob(jobId);
    if (!job) return { ok: false, error: 'Không tìm thấy tiến trình' };
    if (job.status === 'running' || job.status === 'stopping') {
      return { ok: false, error: 'Tiến trình đang chạy' };
    }

    if (opts?.briefPatch && typeof opts.briefPatch === 'object') {
      const payload = (job.payload && typeof job.payload === 'object' ? job.payload : {}) as Record<string, unknown>;
      const prevBrief = (payload.brief && typeof payload.brief === 'object' ? payload.brief : {}) as Record<string, unknown>;
      const patch = opts.briefPatch;
      const mergedShadiao =
        patch.shadiao && typeof patch.shadiao === 'object'
          ? {
              ...(prevBrief.shadiao && typeof prevBrief.shadiao === 'object' ? (prevBrief.shadiao as Record<string, unknown>) : {}),
              ...(patch.shadiao as Record<string, unknown>),
            }
          : prevBrief.shadiao;
      const nextBrief: Record<string, unknown> = {
        ...prevBrief,
        ...patch,
      };
      if (mergedShadiao !== undefined) nextBrief.shadiao = mergedShadiao;
      if (typeof nextBrief.topic === 'string' && nextBrief.topic.trim()) {
        job.title = nextBrief.topic.trim().slice(0, 90);
      }
      job.payload = { ...payload, brief: nextBrief };
    }

    if (job.kind === 'create_antigravity') {
      job.status = 'running';
      job.updatedAt = Date.now();
      job.detail = 'Đang tiếp tục theo dõi tiến độ phiên Antigravity…';
      this.persistNow();
      this.broadcastNow();
      return { ok: true, job };
    }

    if (typeof opts?.retryStepIndex === 'number' && opts.retryStepIndex >= 0 && opts.retryStepIndex < job.steps.length) {
      job.currentStepIndex = opts.retryStepIndex;
      const target = job.steps[opts.retryStepIndex];
      target.status = 'pending';
      target.pct = 0;
      target.error = null;
      target.exitCode = null;
      target.retries = 0;
      target.finishedAt = null;
      const isStoryRetry = target.milestoneKey === 'story' || target.reviewKind === 'story' || target.reviewKind === 'content';
      const isAudioRetry = target.milestoneKey === 'audio' || target.reviewKind === 'audio';
      for (let i = opts.retryStepIndex + 1; i < job.steps.length; i++) {
        const ds = job.steps[i];
        const keepAssetsWhenAudioOnly = isAudioRetry && ds.milestoneKey === 'assets' && ds.status === 'done' && opts.resetDownstream !== true;
        const shouldReset =
          opts.resetDownstream === true ||
          isStoryRetry ||
          (isAudioRetry && !keepAssetsWhenAudioOnly) ||
          ds.status === 'failed' ||
          ds.status === 'stopped' ||
          (opts.retryStepIndex >= 2 && ds.status === 'done');
        if (shouldReset) {
          ds.status = 'pending';
          ds.pct = 0;
          ds.error = null;
          ds.exitCode = null;
          ds.finishedAt = null;
        }
      }
      job.finishedAt = null;
      job.resumeHint = null;
      recalcJobProgress(job);
    } else if (job.status === 'awaiting_review') {
      // Advance past the paused stills step
      const nextIdx = job.steps.findIndex((s) => s.status !== 'done' && s.status !== 'skipped');
      if (nextIdx === -1) {
        job.status = 'done';
        job.overallPct = 100;
        job.finishedAt = Date.now();
        this.persistNow();
        this.broadcastNow();
        return { ok: true, job };
      }
      job.currentStepIndex = nextIdx;
    } else {
      // Find first incomplete step (skipping already-done steps!)
      let idx = job.steps.findIndex((s) => s.status !== 'done' && s.status !== 'skipped');
      if (idx === -1) idx = job.steps.length - 1;
      job.currentStepIndex = idx;
      const cur = job.steps[idx];
      cur.status = 'pending';
      cur.error = null;
      cur.exitCode = null;
      cur.retries = 0;
    }

    job.status = 'queued';
    job.error = null;
    job.updatedAt = Date.now();
    const curLabel = job.steps[job.currentStepIndex]?.label ?? 'bước tiếp theo';
    job.detail = `Đã xếp hàng tiếp tục từ: ${curLabel}…`;
    writePipelineStateFile(job);
    this.persistNow();
    this.broadcastNow();
    this.tick();
    return { ok: true, job };
  }

  resumeAll(): { resumed: number } {
    if (this.settings.pauseNewJobs) {
      this.settings.pauseNewJobs = false;
      saveQueueSettings(this.settings);
    }
    let resumed = 0;
    for (const j of this.jobs) {
      if (j.status === 'stopped' || j.status === 'interrupted' || j.status === 'failed') {
        const r = this.resumeJob(j.id);
        if (r.ok) resumed++;
      }
    }
    this.tick();
    return { resumed };
  }

  prioritizeJob(jobId: string): { ok: boolean } {
    const job = this.getJob(jobId);
    if (!job) return { ok: false };
    const maxPrio = this.jobs.reduce((m, j) => Math.max(m, j.priority), 0);
    job.priority = maxPrio + 1;
    job.updatedAt = Date.now();
    this.persistNow();
    this.broadcastNow();
    this.tick();
    return { ok: true };
  }

  removeJob(jobId: string): { ok: boolean; error?: string } {
    const idx = this.jobs.findIndex((j) => j.id === jobId);
    if (idx === -1) return { ok: false, error: 'Không tìm thấy tiến trình' };
    const job = this.jobs[idx];
    if (job.status === 'running' || job.status === 'stopping') {
      return { ok: false, error: 'Hãy bấm Dừng trước khi xóa tiến trình đang chạy' };
    }
    this.jobs.splice(idx, 1);
    deleteJobLog(jobId);
    this.persistNow();
    this.broadcastNow();
    return { ok: true };
  }

  cleanupTemp(jobId: string): { ok: boolean; freedBytes: number } {
    const job = this.getJob(jobId);
    if (!job) return { ok: false, freedBytes: 0 };
    if (job.status === 'running' || job.status === 'stopping') {
      return { ok: false, freedBytes: 0 };
    }
    const { freedBytes } = cleanupJobTempFiles(job);
    this.persistNow();
    this.broadcastNow();
    return { ok: true, freedBytes };
  }

  clearDone(): { cleared: number } {
    const before = this.jobs.length;
    const removed = this.jobs.filter((j) => j.status === 'done');
    this.jobs = this.jobs.filter((j) => j.status !== 'done');
    for (const r of removed) deleteJobLog(r.id);
    this.persistNow();
    this.broadcastNow();
    return { cleared: before - this.jobs.length };
  }

  /**
   * Core Multi-Lane Resource-Aware Scheduler tick.
   */
  tick(): void {
    if (this.settings.pauseNewJobs) return;

    const hw = this.getHardwareTelemetry(true);
    if (hw.diskGuardTriggered) {
      // Auto-hold new jobs when disk space is dangerously low (< diskGuardMinGb)
      this.scheduleBroadcast();
      return;
    }

    const activeByLane = this.getActiveByLane();
    const limitsByLane = this.getLimitsByLane();

    // Sort queued jobs: highest priority first, then FIFO (oldest createdAt first)
    const candidates = this.jobs
      .filter((j) => j.status === 'queued' && !this.active.has(j.id))
      .sort((a, b) => (b.priority - a.priority) || (a.createdAt - b.createdAt));

    for (const job of candidates) {
      // Skip episodes that already have another active running job (prevent file write race on same episodeId)
      const sameEpisodeRunning = this.jobs.some(
        (other) => other.id !== job.id && other.episodeId === job.episodeId && other.status === 'running',
      );
      if (sameEpisodeRunning) continue;

      const step = job.steps[job.currentStepIndex];
      if (!step) {
        this.markJobDone(job);
        continue;
      }

      const lane = step.lane;
      const limit = limitsByLane[lane] ?? 1;
      if ((activeByLane[lane] ?? 0) >= limit) continue;

      // RAM Guard: protect Apple M1 16GB from swap thrashing when stacking heavy ML/Render jobs
      const isHeavyLane = lane === 'heavy_ml' || lane === 'render_visual';
      const totalHeavyRunning = activeByLane.heavy_ml + activeByLane.render_visual;
      if (isHeavyLane && totalHeavyRunning > 0 && hw.ramGuardTriggered) {
        continue;
      }

      // Launch this step!
      activeByLane[lane] = (activeByLane[lane] ?? 0) + 1;
      void this.runJobStep(job, step);
    }
  }

  private async runJobStep(job: QueueJob, step: QueueStep): Promise<void> {
    const now = Date.now();

    // Level-1 Checkpoint Skip: if step was already marked done, advance immediately
    if (step.status === 'done' || step.status === 'skipped') {
      this.advanceAfterStepDone(job, step);
      return;
    }

    // If this is a multi-step pipeline and we are resuming from an earlier step whose artifacts are already verified valid,
    // only skip when `step.status === 'done'` (explicitly completed previously), NOT if user manually clicked retry-step.
    job.status = 'running';
    if (!job.startedAt) job.startedAt = now;
    job.updatedAt = now;
    job.error = null;
    step.status = 'running';
    step.startedAt = now;
    step.finishedAt = null;
    step.error = null;
    step.exitCode = null;
    if (step.pct >= 100) step.pct = 0;

    const runner: ActiveRunner = {
      jobId: job.id,
      stepId: step.id,
      lane: step.lane,
      startedAt: now,
      lastPct: step.pct,
      lastPctAt: now,
      emaPctPerSec: null,
    };
    this.active.set(job.id, runner);
    this.updateJobProgress(job, step, step.pct || 2, `Đang chạy: ${step.label}…`);
    writePipelineStateFile(job);
    this.persistNow();
    this.broadcastNow();

    const append = (chunk: string) => {
      if (!chunk) return;
      appendJobLog(job.id, chunk);
      job.outputTail = (job.outputTail + chunk).slice(-18_000);
    };

    try {
      if (step.executor === 'callback') {
        const cb = step.callbackName ? this.callbacks.get(step.callbackName) : undefined;
        if (!cb) throw new Error(`Chưa đăng ký callback executor: ${step.callbackName}`);
        const ac = new AbortController();
        runner.abortController = ac;
        append(`\n=== [STEP ${job.currentStepIndex + 1}/${job.steps.length}] ${step.label} ===\n`);
        await cb({
          job,
          step,
          signal: ac.signal,
          onProgress: (pct, msg) => {
            if (job.status !== 'running') return;
            this.updateJobProgress(job, step, pct, msg);
          },
          appendLog: (txt) => {
            append(txt);
            this.scheduleBroadcast();
          },
        });
        if (ac.signal.aborted || (job.status as string) === 'stopping' || (job.status as string) === 'stopped') {
          return;
        }
      } else if (step.executor === 'cli') {
        const args = this.buildEffectiveNpmArgs(job, step);
        const cmdText = `./scripts/env_node.sh npm ${args.join(' ')}`;
        append(`\n=== [STEP ${job.currentStepIndex + 1}/${job.steps.length}] ${step.label} ===\n$ ${cmdText}\n`);
        const exitCode = await this.spawnCliStep(job, step, runner, args, append);
        if ((job.status as string) === 'stopping' || (job.status as string) === 'stopped') {
          return;
        }
        step.exitCode = exitCode;
        if (exitCode !== 0) {
          throw new Error(this.extractLastErrorLine(job.outputTail) || `Lệnh thoát với mã lỗi ${exitCode}`);
        }
      } else if (step.executor === 'external_watch') {
        const ac = new AbortController();
        runner.abortController = ac;
        append(`\n=== [STEP ${job.currentStepIndex + 1}/${job.steps.length}] Đang chờ ${step.artifactChecks?.join(', ') || 'tác vụ ngoài'} ===\n`);
        this.updateJobProgress(job, step, 15, `Đang chờ Antigravity ghi ${step.artifactChecks?.[0] ?? 'file'}…`);
        const deadline = Date.now() + 20 * 60_000;
        let lastSize = -1;
        let stableTicks = 0;
        while (!ac.signal.aborted && (job.status as string) === 'running') {
          if (areStepArtifactsReady(step)) {
            const targetAbs = step.artifactChecks?.[0] ? resolve(ROOT, step.artifactChecks[0]) : '';
            const curSize = targetAbs && existsSync(targetAbs) ? statSync(targetAbs).size : 100;
            if (curSize === lastSize && curSize > 64) {
              stableTicks++;
            } else {
              lastSize = curSize;
              stableTicks = 0;
            }
            if (stableTicks >= 1) break;
          }
          if (Date.now() > deadline) {
            throw new Error(`Hết thời gian chờ Antigravity ghi ${step.artifactChecks?.join(', ')}`);
          }
          await new Promise((r) => setTimeout(r, 1500));
        }
        if (ac.signal.aborted || (job.status as string) === 'stopping' || (job.status as string) === 'stopped') {
          return;
        }
        append(`[external_watch] Đã nhận diện file hoàn tất: ${step.artifactChecks?.join(', ')}\n`);
      }

      // Step succeeded!
      step.status = 'done';
      step.pct = 100;
      step.finishedAt = Date.now();
      step.error = null;
      this.active.delete(job.id);
      this.advanceAfterStepDone(job, step);
    } catch (err) {
      this.active.delete(job.id);
      if ((job.status as string) === 'stopping' || (job.status as string) === 'stopped') {
        return;
      }
      const errMsg = (err as Error)?.message || String(err);
      append(`\n[ERROR] ${errMsg}\n`);

      // Smart Auto-Retry for transient network/browser errors
      const canRetry =
        Boolean(step.retryable) &&
        step.retries < this.settings.autoRetryCount &&
        TRANSIENT_ERROR_RE.test(`${errMsg}\n${job.outputTail.slice(-800)}`);

      if (canRetry) {
        step.retries += 1;
        const delayMs = step.retries === 1 ? 5000 : 15000;
        step.status = 'pending';
        step.error = `Lỗi tạm thời — tự thử lại lần ${step.retries}/${this.settings.autoRetryCount} sau ${delayMs / 1000}s…`;
        job.status = 'queued';
        job.detail = step.error;
        job.updatedAt = Date.now();
        this.persistNow();
        this.broadcastNow();
        const t = setTimeout(() => {
          this.retryTimers.delete(job.id);
          this.tick();
        }, delayMs);
        this.retryTimers.set(job.id, t);
        return;
      }

      step.status = 'failed';
      step.finishedAt = Date.now();
      step.error = errMsg;
      job.status = 'failed';
      job.error = errMsg;
      job.etaSec = null;
      job.fps = null;
      job.updatedAt = Date.now();
      refreshTempStats(job);
      job.resumeHint = `Lỗi tại bước "${step.label}" — các bước trước đã lưu, bấm "Tiếp tục" để chạy lại đúng bước này!`;
      job.detail = errMsg;
      writePipelineStateFile(job);
      this.persistNow();
      this.broadcastNow();
      this.tick();
    }
  }

  private buildEffectiveNpmArgs(job: QueueJob, step: QueueStep): string[] {
    const args = [...(step.npmArgs ?? [])];
    // Dynamic --workers scaling for 2D-3D & Motion render engines
    if (step.supportsDynamicWorkers && !args.includes('--workers')) {
      const otherVisualRunning = [...this.active.values()].filter(
        (r) => r.jobId !== job.id && r.lane === 'render_visual',
      ).length;
      const anotherVisualQueued = this.jobs.some(
        (j) =>
          j.id !== job.id &&
          j.status === 'queued' &&
          j.steps[j.currentStepIndex]?.lane === 'render_visual',
      );
      const workers =
        this.settings.maxRenderConcurrent >= 2 && (otherVisualRunning > 0 || anotherVisualQueued)
          ? 2
          : this.settings.preset === 'light'
            ? 2
            : 3;
      args.push('--workers', String(workers));
    }
    // Always pass --resume for engines that support intra-step checkpointing (frame/beat/seg skip)
    if (step.resumeArgs?.length) {
      for (const flag of step.resumeArgs) {
        if (!args.includes(flag)) args.push(flag);
      }
    }
    return args;
  }

  private spawnCliStep(
    job: QueueJob,
    step: QueueStep,
    runner: ActiveRunner,
    npmArgs: string[],
    append: (chunk: string) => void,
  ): Promise<number> {
    return new Promise((resolveExit, rejectExit) => {
      const env: NodeJS.ProcessEnv = {
        ...process.env,
        TRENDING_HW_ENCODE: this.settings.hwAccelVideoToolbox ? '1' : '0',
      };
      const child = spawn('./scripts/env_node.sh', ['npm', ...npmArgs], {
        cwd: ROOT,
        env,
        detached: process.platform !== 'win32',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      runner.child = child;

      let lineBuf = '';
      const handleChunk = (buf: Buffer) => {
        const text = buf.toString('utf8');
        append(text);
        lineBuf += text;
        const lines = lineBuf.split(/\r?\n/);
        lineBuf = lines.pop() ?? '';
        for (const rawLine of lines) {
          this.parseProgressLine(job, step, runner, rawLine.trim());
        }
      };

      child.stdout?.on('data', handleChunk);
      child.stderr?.on('data', handleChunk);
      child.on('error', (err) => rejectExit(err));
      child.on('close', (code) => {
        if (lineBuf.trim()) this.parseProgressLine(job, step, runner, lineBuf.trim());
        resolveExit(code ?? 1);
      });
    });
  }

  private parseProgressLine(job: QueueJob, step: QueueStep, runner: ActiveRunner, line: string): void {
    if (!line || job.status !== 'running') return;

    // 1. Structured PROGRESS:pct:message (emitted by dub, recap, 2d3d, motion, ai-video, master)
    const progMatch = /^PROGRESS:(\d+(?:\.\d+)?):(.+)$/.exec(line);
    if (progMatch) {
      const pct = Math.max(0, Math.min(99, Math.round(Number(progMatch[1]))));
      const msg = progMatch[2].trim();
      const fpsMatch = /(\d+(?:\.\d+)?)\s*fps/i.exec(msg);
      if (fpsMatch) job.fps = Number(fpsMatch[1]);
      this.updateJobProgress(job, step, pct, msg);
      return;
    }

    // 2. Worker frame line: [w0] 150/450 frames (12s)
    const workerMatch = /\[w\d+\]\s*(\d+)\s*\/\s*(\d+)\s*frames/i.exec(line);
    if (workerMatch) {
      const done = Number(workerMatch[1]);
      const total = Number(workerMatch[2]);
      if (total > 0) {
        const pct = Math.min(95, Math.round((done / total) * 92));
        this.updateJobProgress(job, step, Math.max(step.pct, pct), line);
      }
      return;
    }

    // 3. Generic percentage fallback
    const pctMatch = /(?:^|\s)(\d{1,3})\s*%/.exec(line);
    if (pctMatch) {
      const val = Number(pctMatch[1]);
      if (val >= 0 && val <= 99 && val >= step.pct) {
        this.updateJobProgress(job, step, val, line);
      }
    }
  }

  private updateJobProgress(job: QueueJob, step: QueueStep, pct: number, detail: string): void {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const now = Date.now();
    const runner = this.active.get(job.id);
    if (runner && clamped > runner.lastPct && now - runner.lastPctAt >= 600) {
      const dtSec = (now - runner.lastPctAt) / 1000;
      const rate = (clamped - runner.lastPct) / dtSec;
      runner.emaPctPerSec =
        runner.emaPctPerSec === null ? rate : runner.emaPctPerSec * 0.65 + rate * 0.35;
      runner.lastPct = clamped;
      runner.lastPctAt = now;
      if (runner.emaPctPerSec > 0.01 && clamped < 100) {
        job.etaSec = Math.max(1, Math.round((100 - clamped) / runner.emaPctPerSec));
      }
    }

    step.pct = clamped;
    step.detail = detail;
    job.detail = detail;
    job.updatedAt = now;
    recalcJobProgress(job);
    this.schedulePersist();
    this.scheduleBroadcast();
  }

  private advanceAfterStepDone(job: QueueJob, finishedStep: QueueStep): void {
    const now = Date.now();
    job.etaSec = null;
    job.fps = null;
    recalcJobProgress(job);

    // Human-in-the-loop Gate: pause after Stills QA or guided review step if requested
    if (finishedStep.pauseAfter && job.currentStepIndex + 1 < job.steps.length) {
      job.currentStepIndex += 1;
      job.status = 'awaiting_review';
      job.updatedAt = now;
      job.resumeHint =
        finishedStep.pauseHint ||
        '👀 Đã tạo xong ảnh Stills QA! Xem ảnh ở Thư viện rồi bấm "Tiếp tục" để chạy Render & Master.';
      job.detail = job.resumeHint;
      writePipelineStateFile(job);
      this.persistNow();
      this.broadcastNow();
      this.tick();
      return;
    }

    // Move to next step
    const nextIdx = job.currentStepIndex + 1;
    if (nextIdx >= job.steps.length) {
      this.markJobDone(job);
      return;
    }

    job.currentStepIndex = nextIdx;
    job.status = 'queued';
    job.updatedAt = now;
    job.detail = `Hoàn tất "${finishedStep.label}" — chuyển sang "${job.steps[nextIdx].label}"…`;
    writePipelineStateFile(job);
    this.persistNow();
    this.broadcastNow();
    this.tick();
  }

  private markJobDone(job: QueueJob): void {
    const now = Date.now();
    job.status = 'done';
    job.overallPct = 100;
    job.etaSec = null;
    job.fps = null;
    job.finishedAt = now;
    job.updatedAt = now;
    job.error = null;
    job.resumeHint = null;
    job.detail = 'Hoàn tất xuất bản! Có thể xem ngay trong Thư viện tập.';
    // Auto-cleanup temp checkpoint directories once job completes successfully!
    cleanupJobTempFiles(job);
    writePipelineStateFile(job);
    this.persistNow();
    this.broadcastNow();
    this.emit('job:done', job);
    this.tick();
  }

  private extractLastErrorLine(output: string): string {
    const lines = String(output || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('PROGRESS:'));
    return lines.slice(-3).join(' · ').slice(0, 320);
  }

  /**
   * 0-token local artifact watcher for `create_antigravity` fresh-conversation tracker cards.
   */
  private startExternalWatcher(): void {
    if (this.watchTimer) return;
    this.watchTimer = setInterval(() => {
      let changed = false;
      for (const job of this.jobs) {
        if (job.kind !== 'create_antigravity' || job.status !== 'running') continue;
        let highestDone = -1;
        for (let i = 0; i < job.steps.length; i++) {
          const s = job.steps[i];
          if (areStepArtifactsReady(s)) {
            if (s.status !== 'done') {
              s.status = 'done';
              s.pct = 100;
              s.finishedAt = Date.now();
              changed = true;
            }
            highestDone = i;
          }
        }
        const nextIdx = Math.min(job.steps.length - 1, highestDone + 1);
        if (highestDone === job.steps.length - 1) {
          this.markJobDone(job);
          changed = true;
        } else if (job.currentStepIndex !== nextIdx) {
          job.currentStepIndex = nextIdx;
          const cur = job.steps[nextIdx];
          if (cur && cur.status === 'pending') cur.status = 'running';
          job.detail = `Phiên Antigravity riêng: đang ở bước "${cur?.label ?? ''}"`;
          recalcJobProgress(job);
          job.updatedAt = Date.now();
          changed = true;
        }
      }
      if (changed) {
        this.schedulePersist();
        this.scheduleBroadcast();
      }
    }, 3000);
    this.watchTimer.unref?.();
  }
}

export const queueManager = new QueueManager();
