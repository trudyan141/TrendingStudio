export type ResourceLane =
  | 'browser_ai'
  | 'heavy_ml'
  | 'render_visual'
  | 'io_light'
  | 'external_chat';

export type QueueJobStatus =
  | 'queued'
  | 'running'
  | 'stopping'
  | 'stopped'
  | 'awaiting_review'
  | 'failed'
  | 'interrupted'
  | 'done';

export type QueueStepStatus =
  | 'pending'
  | 'running'
  | 'done'
  | 'failed'
  | 'stopped'
  | 'skipped';

export type QueueJobKind =
  | 'episode_action'
  | 'episode_pipeline'
  | 'create_gemini_web'
  | 'create_antigravity'
  | 'hybrid_writer_local'
  | 'dub_extract'
  | 'dub_render'
  | 'recap_extract'
  | 'recap_render'
  | 'ai_flow';

export type MilestoneKey = 'story' | 'audio' | 'assets' | 'stills';
export interface AutoMilestonesConfig {
  story: boolean;
  audio: boolean;
  assets: boolean;
  stills: boolean;
  /** Independent Auto toggle for running QA auto-fix loop (default false: manual review & button trigger) */
  qaFix?: boolean;
}

export interface QueueStep {
  id: string;
  label: string;
  lane: ResourceLane;
  status: QueueStepStatus;
  pct: number;
  detail: string;
  executor: 'cli' | 'callback' | 'external_watch';
  /** For CLI executor: npm args passed to `./scripts/env_node.sh npm ...` */
  npmArgs?: string[];
  /** Extra CLI args automatically appended when resuming this step */
  resumeArgs?: string[];
  /** Supports dynamic `--workers N` scaling based on parallel load */
  supportsDynamicWorkers?: boolean;
  /** For callback executor: named handler registered in server.ts */
  callbackName?: string;
  /** Artifact paths (relative to projectDir or ROOT) that confirm this step is already complete */
  artifactChecks?: string[];
  /** Optional milestone key for per-milestone Auto/Pause toggling */
  milestoneKey?: MilestoneKey;
  /** Pause job with `awaiting_review` right after this step succeeds */
  pauseAfter?: boolean;
  /** Semantic review kind so UI can open the right review screen */
  reviewKind?: 'content' | 'story' | 'audio' | 'assets' | 'stills';
  /** Custom Vietnamese prompt shown while paused for human review */
  pauseHint?: string;
  /** Eligible for smart auto-retry on transient network/browser errors */
  retryable?: boolean;
  retries: number;
  startedAt: number | null;
  finishedAt: number | null;
  exitCode: number | null;
  error: string | null;
}

export interface QueueJob {
  id: string;
  episodeId: string;
  title: string;
  engine: string;
  kind: QueueJobKind;
  status: QueueJobStatus;
  priority: number;
  createdAt: number;
  updatedAt: number;
  startedAt: number | null;
  finishedAt: number | null;
  steps: QueueStep[];
  currentStepIndex: number;
  overallPct: number;
  detail: string;
  etaSec: number | null;
  fps: number | null;
  error: string | null;
  resumeHint: string | null;
  projectDir: string | null;
  tempBytes: number;
  tempStaleDays: number;
  pauseAtStillsQa: boolean;
  autoMilestones?: AutoMilestonesConfig;
  conversationId: string | null;
  payload: Record<string, unknown>;
  outputTail: string;
}

export type QueuePreset = 'light' | 'balanced' | 'max';

export interface QueueSettings {
  preset: QueuePreset;
  maxRenderConcurrent: number;
  maxLightConcurrent: number;
  hwAccelVideoToolbox: boolean;
  autoRetryCount: number;
  diskGuardMinGb: number;
  ramGuardMinGb: number;
  notifyOnDone: boolean;
  notifySound: boolean;
  pauseNewJobs: boolean;
  autoMilestones: AutoMilestonesConfig;
}

export interface HardwareTelemetry {
  platform: string;
  cpuModel: string;
  cpuCores: number;
  totalRamGb: number;
  freeRamGb: number;
  freeDiskGb: number;
  videoToolboxAvailable: boolean;
  hwAccelActive: boolean;
  activeByLane: Record<ResourceLane, number>;
  limitsByLane: Record<ResourceLane, number>;
  diskGuardTriggered: boolean;
  ramGuardTriggered: boolean;
}

export interface QueueSummary {
  total: number;
  running: number;
  queued: number;
  stopped: number;
  awaitingReview: number;
  failed: number;
  interrupted: number;
  done: number;
  activeTotal: number;
}

export interface QueueSnapshot {
  updatedAt: number;
  summary: QueueSummary;
  settings: QueueSettings;
  hardware: HardwareTelemetry;
  jobs: QueueJob[];
}

export interface EnqueueRequest {
  episodeId: string;
  title?: string;
  engine?: string;
  kind: QueueJobKind;
  priority?: number;
  projectDir?: string;
  pauseAtStillsQa?: boolean;
  guidedSteps?: boolean;
  autoMilestones?: Partial<AutoMilestonesConfig>;
  conversationId?: string;
  payload?: Record<string, unknown>;
  steps?: QueueStep[];
}
