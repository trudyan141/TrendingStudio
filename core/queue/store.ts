import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import type { QueueJob, QueueSettings } from './types.js';

const ROOT = resolve('.');
export const QUEUE_DIR = resolve(ROOT, 'workspace/queue');
export const QUEUE_LOGS_DIR = join(QUEUE_DIR, 'logs');
export const QUEUE_JOBS_PATH = join(QUEUE_DIR, 'jobs.json');
export const QUEUE_SETTINGS_PATH = join(QUEUE_DIR, 'settings.json');

const MAX_TAIL_CHARS = 18_000;
const MAX_STORED_JOBS = 120;

export const DEFAULT_QUEUE_SETTINGS: QueueSettings = {
  preset: 'balanced',
  maxRenderConcurrent: 2,
  maxLightConcurrent: 3,
  hwAccelVideoToolbox: true,
  autoRetryCount: 2,
  diskGuardMinGb: 5,
  ramGuardMinGb: 2.0,
  notifyOnDone: true,
  notifySound: true,
  pauseNewJobs: false,
  autoMilestones: {
    story: false,
    audio: false,
    assets: false,
    stills: false,
    qaFix: false,
  },
};

function ensureDirs(): void {
  mkdirSync(QUEUE_DIR, { recursive: true });
  mkdirSync(QUEUE_LOGS_DIR, { recursive: true });
}

export function atomicWriteJson(filePath: string, data: unknown): void {
  ensureDirs();
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf8');
  renameSync(tmpPath, filePath);
}

export function loadQueueSettings(): QueueSettings {
  ensureDirs();
  if (!existsSync(QUEUE_SETTINGS_PATH)) return { ...DEFAULT_QUEUE_SETTINGS };
  try {
    const raw = JSON.parse(readFileSync(QUEUE_SETTINGS_PATH, 'utf8')) as Partial<QueueSettings>;
    const preset = raw.preset === 'light' || raw.preset === 'max' ? raw.preset : 'balanced';
    return {
      ...DEFAULT_QUEUE_SETTINGS,
      ...raw,
      preset,
      maxRenderConcurrent: Math.max(1, Math.min(4, Number(raw.maxRenderConcurrent ?? DEFAULT_QUEUE_SETTINGS.maxRenderConcurrent))),
      maxLightConcurrent: Math.max(1, Math.min(6, Number(raw.maxLightConcurrent ?? DEFAULT_QUEUE_SETTINGS.maxLightConcurrent))),
      autoRetryCount: Math.max(0, Math.min(3, Number(raw.autoRetryCount ?? DEFAULT_QUEUE_SETTINGS.autoRetryCount))),
      diskGuardMinGb: Math.max(1, Math.min(50, Number(raw.diskGuardMinGb ?? DEFAULT_QUEUE_SETTINGS.diskGuardMinGb))),
      ramGuardMinGb: Math.max(0.5, Math.min(12, Number(raw.ramGuardMinGb ?? DEFAULT_QUEUE_SETTINGS.ramGuardMinGb))),
      autoMilestones: {
        ...DEFAULT_QUEUE_SETTINGS.autoMilestones,
        ...(raw.autoMilestones ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_QUEUE_SETTINGS };
  }
}

export function saveQueueSettings(settings: QueueSettings): void {
  atomicWriteJson(QUEUE_SETTINGS_PATH, settings);
}

export function loadQueueJobs(): QueueJob[] {
  ensureDirs();
  if (!existsSync(QUEUE_JOBS_PATH)) return [];
  try {
    const parsed = JSON.parse(readFileSync(QUEUE_JOBS_PATH, 'utf8')) as { jobs?: QueueJob[] } | QueueJob[];
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.jobs) ? parsed.jobs : [];
    const now = Date.now();
    let mutated = false;
    for (const job of list) {
      // Crash recovery: jobs left in running/stopping state when server died become 'interrupted'
      if (job.status === 'running' || job.status === 'stopping') {
        if (job.kind === 'create_antigravity') {
          // External chat watcher resumes cleanly on startup
          continue;
        }
        job.status = 'interrupted';
        job.updatedAt = now;
        job.etaSec = null;
        job.fps = null;
        const step = job.steps[job.currentStepIndex];
        if (step && step.status === 'running') {
          step.status = 'stopped';
        }
        job.resumeHint =
          'Server vừa khởi động lại — toàn bộ tiến độ trước đó đã được lưu. Bấm "Tiếp tục" để chạy nối!';
        mutated = true;
      }
      refreshTempStats(job);
    }
    if (mutated) saveQueueJobs(list);
    return list;
  } catch {
    return [];
  }
}

export function saveQueueJobs(jobs: QueueJob[]): void {
  const trimmed = jobs.slice(0, MAX_STORED_JOBS).map((j) => ({
    ...j,
    outputTail: j.outputTail.length > MAX_TAIL_CHARS ? j.outputTail.slice(-MAX_TAIL_CHARS) : j.outputTail,
  }));
  atomicWriteJson(QUEUE_JOBS_PATH, { version: 1, savedAt: Date.now(), jobs: trimmed });
}

export function jobLogPath(jobId: string): string {
  ensureDirs();
  return join(QUEUE_LOGS_DIR, `${jobId.replace(/[^a-zA-Z0-9_-]/g, '_')}.log`);
}

export function appendJobLog(jobId: string, chunk: string): void {
  try {
    appendFileSync(jobLogPath(jobId), chunk, 'utf8');
  } catch {
    // non-fatal
  }
}

export function readJobLog(jobId: string, maxBytes = 200_000): string {
  const p = jobLogPath(jobId);
  if (!existsSync(p)) return '';
  try {
    const content = readFileSync(p, 'utf8');
    return content.length > maxBytes ? content.slice(-maxBytes) : content;
  } catch {
    return '';
  }
}

export function deleteJobLog(jobId: string): void {
  try {
    const p = jobLogPath(jobId);
    if (existsSync(p)) unlinkSync(p);
  } catch {
    // ignore
  }
}

function dirSizeBytes(dirPath: string): { bytes: number; oldestMtime: number | null } {
  if (!existsSync(dirPath)) return { bytes: 0, oldestMtime: null };
  let bytes = 0;
  let oldestMtime: number | null = null;
  try {
    const entries = readdirSync(dirPath, { withFileTypes: true });
    for (const ent of entries) {
      const full = join(dirPath, ent.name);
      if (ent.isDirectory()) {
        const sub = dirSizeBytes(full);
        bytes += sub.bytes;
        if (sub.oldestMtime !== null && (oldestMtime === null || sub.oldestMtime < oldestMtime)) {
          oldestMtime = sub.oldestMtime;
        }
      } else {
        try {
          const st = statSync(full);
          bytes += st.size;
          if (oldestMtime === null || st.mtimeMs < oldestMtime) oldestMtime = st.mtimeMs;
        } catch {
          // ignore race
        }
      }
    }
  } catch {
    // ignore
  }
  return { bytes, oldestMtime };
}

export function tempDirsForJob(job: QueueJob): string[] {
  const dirs: string[] = [];
  const outDir = resolve(ROOT, 'workspace/output', job.episodeId);
  dirs.push(join(outDir, '.tmp_frames'));
  dirs.push(join(outDir, '_recap_tmp'));
  dirs.push(join(outDir, '.ai_tmp'));
  if (job.projectDir) {
    const absProj = resolve(ROOT, job.projectDir);
    dirs.push(join(absProj, '.tmp_frames'));
    dirs.push(join(absProj, '_recap_tmp'));
    dirs.push(join(absProj, 'seg'));
  }
  return [...new Set(dirs)];
}

export function refreshTempStats(job: QueueJob): { tempBytes: number; tempStaleDays: number } {
  let total = 0;
  let oldest: number | null = null;
  for (const d of tempDirsForJob(job)) {
    const s = dirSizeBytes(d);
    total += s.bytes;
    if (s.oldestMtime !== null && (oldest === null || s.oldestMtime < oldest)) {
      oldest = s.oldestMtime;
    }
  }
  const staleDays =
    oldest !== null && total > 0 ? Math.max(0, Math.floor((Date.now() - oldest) / (24 * 3600 * 1000))) : 0;
  job.tempBytes = total;
  job.tempStaleDays = staleDays;
  return { tempBytes: total, tempStaleDays: staleDays };
}

export function cleanupJobTempFiles(job: QueueJob): { freedBytes: number } {
  const before = refreshTempStats(job).tempBytes;
  for (const d of tempDirsForJob(job)) {
    if (existsSync(d)) {
      try {
        rmSync(d, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
      } catch {
        // ignore
      }
    }
  }
  const after = refreshTempStats(job).tempBytes;
  return { freedBytes: Math.max(0, before - after) };
}

export function writePipelineStateFile(job: QueueJob): void {
  const dir = job.projectDir
    ? resolve(ROOT, job.projectDir)
    : resolve(ROOT, 'workspace/output', job.episodeId);
  if (!existsSync(dir)) return;
  try {
    atomicWriteJson(join(dir, '.pipeline_state.json'), {
      jobId: job.id,
      episodeId: job.episodeId,
      kind: job.kind,
      status: job.status,
      currentStepIndex: job.currentStepIndex,
      overallPct: job.overallPct,
      resumeHint: job.resumeHint,
      updatedAt: job.updatedAt,
      steps: job.steps.map((s) => ({
        id: s.id,
        label: s.label,
        status: s.status,
        pct: s.pct,
        finishedAt: s.finishedAt,
        error: s.error,
      })),
    });
  } catch {
    // non-fatal
  }
}
