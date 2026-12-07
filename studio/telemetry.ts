import { closeSync, existsSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';

export const BRAIN_DIR = process.env.ANTIGRAVITY_BRAIN_DIR
  ? resolve(process.env.ANTIGRAVITY_BRAIN_DIR)
  : join(homedir(), '.gemini/antigravity/brain');

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface CliJobRef {
  id: string;
  episodeId: string;
  action: string;
  command: string;
  status: 'running' | 'done' | 'failed';
  exitCode: number | null;
  startedAt: number;
  finishedAt: number | null;
}

export type NodeStatus = 'idle' | 'working' | 'returning' | 'done' | 'warning';

export interface NodeSummary {
  id: string;
  label: string;
  subtitle: string;
  kind: 'user' | 'coordinator' | 'subagent' | 'cli' | 'tool';
  status: NodeStatus;
  model: string;
  uncachedInput: number;
  cacheRead: number;
  outputTokens: number;
  totalTokens: number;
  estimatedUsd: number;
  stepCount: number;
  callCount: number;
  cacheMissSpikes: number;
  lastAction: string;
  lastUpdatedMs: number;
}

export interface EdgeSummary {
  id: string;
  from: string;
  to: string;
  label: string;
  kind: 'delegate' | 'cli' | 'qa_loop' | 'output' | 'tool';
  active: boolean;
  returning: boolean;
  done: boolean;
  count: number;
}

export interface OperationItem {
  id: string;
  tsMs: number;
  tsLabel: string;
  nodeId: string;
  nodeLabel: string;
  tool: string;
  summary: string;
  model: string;
  uncachedInput: number;
  cacheRead: number;
  outputTokens: number;
  totalTokens: number;
  isZeroToken: boolean;
  isCacheMissSpike: boolean;
  cacheMissReason?: string;
  isError: boolean;
}

export interface ReplayEvent {
  tIdx: number;
  tsMs: number;
  tsLabel: string;
  nodeId: string;
  edgeId: string | null;
  returning: boolean;
  label: string;
  uncachedDelta: number;
  cacheDelta: number;
  outDelta: number;
  tokensDelta: number;
  usdDelta: number;
  isZeroToken: boolean;
  isCacheMissSpike: boolean;
}

export interface SessionListItem {
  id: string;
  title: string;
  updatedAtMs: number;
  sizeBytes: number;
  isLive: boolean;
  totalTokens: number;
  uncachedInput: number;
  cacheRead: number;
  outputTokens: number;
  estimatedUsd: number;
  subagentCount: number;
  models: string[];
}

export interface CacheMissBreakdown {
  splitBrainRunner: number;
  modelSwitch: number;
  ttlExpired: number;
  serverCacheMiss: number;
  checkpointRewind: number;
  prefixInvalidated: number;
}

export type CacheMissCategory = keyof CacheMissBreakdown;

export interface CacheMissEvent {
  id: string;
  seq: number;
  stepIndex: number;
  tsMs: number;
  tsLabel: string;
  nodeId: string;
  nodeLabel: string;
  tool: string;
  summary: string;
  prevModel: string;
  model: string;
  uncachedInput: number;
  cacheRead: number;
  outputTokens: number;
  totalContext: number;
  estimatedUsd: number;
  elapsedSec: number;
  category: CacheMissCategory;
  reason: string;
}

export interface ModelTokenSummary {
  model: string;
  rawModel: string;
  steps: number;
  uncachedInput: number;
  cacheRead: number;
  outputTokens: number;
  totalTokens: number;
  cacheHitPct: number;
  estimatedUsd: number;
  spikes: number;
}

export interface TelemetrySnapshot {
  ok: true;
  sessionId: string;
  title: string;
  isLive: boolean;
  updatedAtMs: number;
  revision: string;
  liveAction: string;
  totals: {
    uncachedInput: number;
    cacheRead: number;
    outputTokens: number;
    totalTokens: number;
    latestContextTokens: number;
    cacheHitPct: number;
    estimatedUsd: number;
    stepCount: number;
    cacheMissSpikes: number;
    cacheMissBreakdown: CacheMissBreakdown;
    hasSplitBrain: boolean;
    serverRestartCount: number;
    errorCount: number;
    subagentCalls: number;
  };
  activeNodeId: string | null;
  nodes: NodeSummary[];
  edges: EdgeSummary[];
  recentOps: OperationItem[];
  cacheMissEvents: CacheMissEvent[];
  modelBreakdown: ModelTokenSummary[];
  replayEvents: ReplayEvent[];
}

interface PendingInvocation {
  stepIndex: number;
  typeName: string;
  role: string;
  requestedModel: string;
  tsMs: number;
  resolved: boolean;
}

interface SpawnedSubagent {
  cid: string;
  typeName: string;
  role: string;
  requestedModel: string;
  spawnedAtMs: number;
  returnedAtMs: number | null;
}

interface CliHit {
  nodeId: 'cli-trend' | 'cli-audio' | 'cli-qa' | 'cli-master';
  tsMs: number;
  label: string;
}

interface ToolHit {
  nodeId: 'tool-files' | 'tool-shell' | 'tool-web' | 'tool-plan';
  tsMs: number;
  label: string;
}

interface ParsedTranscript {
  cid: string;
  filePath: string;
  mtimeMs: number;
  sizeBytes: number;
  byteOffset: number;
  leftover: Buffer;
  isRootSession: boolean;
  title: string;
  startedAtMs: number;
  lastUpdatedMs: number;
  uncachedInput: number;
  cacheRead: number;
  outputTokens: number;
  latestContextTokens: number;
  estimatedUsd: number;
  stepCount: number;
  cacheMissSpikes: number;
  cacheMissBreakdown: CacheMissBreakdown;
  cacheMissEvents: Array<Omit<CacheMissEvent, 'seq' | 'nodeId' | 'nodeLabel'> & { subNodeHint?: string }>;
  modelStats: Map<string, { steps: number; uncachedInput: number; cacheRead: number; outputTokens: number; estimatedUsd: number; spikes: number }>;
  serverRestartCount: number;
  errorCount: number;
  models: Set<string>;
  lastModel: string;
  prevPlannerTsMs: number;
  prevPlannerStepIndex: number;
  prevStepType: string;
  prevUserHasMedia: boolean;
  lastAction: string;
  pendingInvocations: PendingInvocation[];
  spawnedSubagents: Map<string, SpawnedSubagent>;
  cliHits: CliHit[];
  toolHits: ToolHit[];
  ops: Array<Omit<OperationItem, 'nodeId' | 'nodeLabel'> & { subNodeHint?: string }>;
}

const transcriptCache = new Map<string, ParsedTranscript>();
const knownChildIds = new Set<string>();

function unquoteArg(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (typeof val !== 'string') return String(val);
  const trimmed = val.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const parsed = JSON.parse(trimmed);
      return typeof parsed === 'string' ? parsed : String(parsed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function estimateTokenUsd(model: string, uncachedIn: number, cacheRead: number, out: number): number {
  const m = model.toLowerCase();
  if (m.includes('flash_lite') || m.includes('flash-lite') || m.includes('haiku')) {
    return (uncachedIn * 0.1 + cacheRead * 0.01 + out * 0.4) / 1_000_000;
  }
  if (m.includes('flash')) {
    return (uncachedIn * 0.3 + cacheRead * 0.03 + out * 2.5) / 1_000_000;
  }
  if (m.includes('neon') || m.includes('xhigh') || m.includes('opus')) {
    return (uncachedIn * 2.5 + cacheRead * 0.25 + out * 15.0) / 1_000_000;
  }
  return (uncachedIn * 1.25 + cacheRead * 0.125 + out * 10.0) / 1_000_000;
}

export function shortModelName(model: string): string {
  if (!model) return '—';
  const m = model.toLowerCase();
  if (m.includes('flash_lite') || m.includes('flash-lite')) return 'Flash-Lite';
  if (m.includes('flash')) return 'Flash';
  if (m.includes('neon') && m.includes('high')) return 'Neon High';
  if (m.includes('neon') && m.includes('medium')) return 'Neon Med';
  if (m.includes('neon') && m.includes('low')) return 'Neon Low';
  if (m.includes('neon')) return 'Neon';
  if (m.includes('hydrogen') && m.includes('xhigh')) return 'Hydrogen XH';
  if (m.includes('hydrogen') && m.includes('high')) return 'Hydrogen H';
  if (m.includes('opus')) return 'Opus';
  if (m.includes('sonnet')) return 'Sonnet';
  if (m.includes('haiku')) return 'Haiku';
  return model.length > 16 ? `${model.slice(0, 15)}…` : model;
}

function formatTimeLabel(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '--:--:--';
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function extractUserTitle(raw: string): string {
  const m = /<USER_REQUEST>\s*([\s\S]*?)\s*<\/USER_REQUEST>/i.exec(raw);
  const body = (m ? m[1] : raw)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!body) return 'Phiên làm việc mới';
  return body.length > 68 ? `${body.slice(0, 65)}...` : body;
}

function classifyCliCommand(cmd: string): 'cli-trend' | 'cli-audio' | 'cli-qa' | 'cli-master' | null {
  if (!cmd) return null;
  if (/\b(trends:scan|trends:inspect|inspect_single_video|download_refs|analyze_refs|deep_analyze_refs)\b/.test(cmd)) return 'cli-trend';
  if (/\b(audio:preview|validate|build:tts|tts)\b/.test(cmd)) return 'cli-audio';
  if (/(--stills-only|\bqa:gate\b|\btest:motion\b|\btest:ai\b|\bai:anchors\b|\bsheet\b)/.test(cmd)) return 'cli-qa';
  if (/\b(render:2d3d|render:motion|render:ai|master|remux)\b/.test(cmd)) return 'cli-master';
  return null;
}

function classifyToolNode(name: string, cmd: string): 'cli-trend' | 'cli-audio' | 'cli-qa' | 'cli-master' | 'tool-files' | 'tool-shell' | 'tool-web' | 'tool-plan' | null {
  if (name === 'read_file' || name === 'edit_file' || name === 'write_file') return 'tool-files';
  if (name === 'search_web') return 'tool-web';
  if (name === 'exit_plan_mode' || name === 'enter_plan_mode' || name === 'update_steps' || name === 'update_focus') return 'tool-plan';
  if (name === 'run_command') return classifyCliCommand(cmd) ?? 'tool-shell';
  return null;
}

function summarizeToolCall(name: string, args: Record<string, unknown>): string {
  switch (name) {
    case 'run_command': {
      const s = unquoteArg(args.toolSummary);
      const cmd = unquoteArg(args.CommandLine);
      return s || (cmd.length > 52 ? `${cmd.slice(0, 49)}...` : cmd) || 'run_command';
    }
    case 'read_file':
    case 'edit_file':
    case 'write_file': {
      const p = unquoteArg(args.Path);
      return p ? `${name}: ${basename(p)}` : name;
    }
    case 'invoke_subagent': {
      const t = unquoteArg(args.TypeName) || 'subagent';
      const r = unquoteArg(args.Role);
      return r ? `${t} (${r})` : t;
    }
    case 'send_message': {
      const rec = unquoteArg(args.Recipient).slice(0, 8);
      return rec ? `Nhắn subagent ${rec}` : 'send_message';
    }
    case 'search_web':
      return `Tìm web: ${unquoteArg(args.query).slice(0, 42)}`;
    case 'update_focus':
      return unquoteArg(args.focus).slice(0, 52) || 'update_focus';
    case 'exit_plan_mode':
      return 'Chốt Plan -> Thực thi';
    case 'enter_plan_mode':
      return 'Chuyển về Plan Mode';
    default:
      return name;
  }
}

function emptyCacheBreakdown(): CacheMissBreakdown {
  return {
    splitBrainRunner: 0,
    modelSwitch: 0,
    ttlExpired: 0,
    serverCacheMiss: 0,
    checkpointRewind: 0,
    prefixInvalidated: 0,
  };
}

function createEmptyParsed(cid: string, filePath: string): ParsedTranscript {
  return {
    cid,
    filePath,
    mtimeMs: 0,
    sizeBytes: 0,
    byteOffset: 0,
    leftover: Buffer.alloc(0),
    isRootSession: false,
    title: `Phiên ${cid.slice(0, 8)}`,
    startedAtMs: 0,
    lastUpdatedMs: 0,
    uncachedInput: 0,
    cacheRead: 0,
    outputTokens: 0,
    latestContextTokens: 0,
    estimatedUsd: 0,
    stepCount: 0,
    cacheMissSpikes: 0,
    cacheMissBreakdown: emptyCacheBreakdown(),
    cacheMissEvents: [],
    modelStats: new Map(),
    serverRestartCount: 0,
    errorCount: 0,
    models: new Set<string>(),
    lastModel: '',
    prevPlannerTsMs: 0,
    prevPlannerStepIndex: 0,
    prevStepType: '',
    prevUserHasMedia: false,
    lastAction: 'Chờ thao tác...',
    pendingInvocations: [],
    spawnedSubagents: new Map<string, SpawnedSubagent>(),
    cliHits: [],
    toolHits: [],
    ops: [],
  };
}

function applyTranscriptLine(state: ParsedTranscript, lineStr: string): void {
  if (!lineStr.trim()) return;
  let d: Record<string, unknown>;
  try {
    d = JSON.parse(lineStr) as Record<string, unknown>;
  } catch {
    return;
  }

  const tsMs = d.created_at ? Date.parse(String(d.created_at)) : 0;
  if (tsMs > 0) {
    if (!state.startedAtMs || tsMs < state.startedAtMs) state.startedAtMs = tsMs;
    if (tsMs > state.lastUpdatedMs) state.lastUpdatedMs = tsMs;
  }

  const typ = String(d.type ?? '');
  const stepIndex = Number(d.step_index ?? 0);
  const prevStepType = state.prevStepType;
  if (typ) state.prevStepType = typ;

  if (typ === 'USER_INPUT') {
    state.prevUserHasMedia = Array.isArray(d.media) && d.media.length > 0;
    if (String(d.source ?? '') === 'USER_EXPLICIT') {
      state.isRootSession = true;
      if (state.title.startsWith('Phiên ')) {
        state.title = extractUserTitle(String(d.content ?? ''));
      }
    }
    return;
  }

  if (typ === 'PLANNER_RESPONSE') {
    const uIn = Number(d.input_tokens ?? 0) || 0;
    const uCache = Number(d.cache_read_tokens ?? 0) || 0;
    const uOut = Number(d.output_tokens ?? 0) || 0;
    const model = String(d.model ?? '');
    const prevModel = state.lastModel;
    const prevTs = state.prevPlannerTsMs;
    const prevStepIdx = state.prevPlannerStepIndex;
    const hadUserMedia = state.prevUserHasMedia;
    state.prevUserHasMedia = false;
    if (model) {
      state.models.add(model);
      state.lastModel = model;
    }
    if (tsMs > 0) state.prevPlannerTsMs = tsMs;
    if (stepIndex > 0) state.prevPlannerStepIndex = stepIndex;

    const stepUsd = estimateTokenUsd(model, uIn, uCache, uOut);
    state.uncachedInput += uIn;
    state.cacheRead += uCache;
    state.outputTokens += uOut;
    state.latestContextTokens = uIn + uCache;
    state.estimatedUsd += stepUsd;
    state.stepCount += 1;

    const isSpike = uIn >= 50_000;
    const modelKey = model || 'unknown';
    const ms = state.modelStats.get(modelKey) ?? {
      steps: 0,
      uncachedInput: 0,
      cacheRead: 0,
      outputTokens: 0,
      estimatedUsd: 0,
      spikes: 0,
    };
    ms.steps += 1;
    ms.uncachedInput += uIn;
    ms.cacheRead += uCache;
    ms.outputTokens += uOut;
    ms.estimatedUsd += stepUsd;
    if (isSpike) ms.spikes += 1;
    state.modelStats.set(modelKey, ms);

    let cacheMissReason: string | undefined;
    let cacheMissCategory: CacheMissCategory | undefined;
    const elapsedMs = prevTs > 0 && tsMs > 0 ? tsMs - prevTs : 0;
    const isOutOfOrder = (prevTs > 0 && tsMs > 0 && tsMs < prevTs) || (prevStepIdx > 0 && stepIndex > 0 && stepIndex < prevStepIdx);
    const isSplitBrain =
      (state.serverRestartCount > 0 && prevModel && model && prevModel !== model && (uCache > 0 || isOutOfOrder)) ||
      (prevModel && model && prevModel !== model && isOutOfOrder);

    if (isSpike) {
      state.cacheMissSpikes += 1;
      if (isSplitBrain) {
        state.cacheMissBreakdown.splitBrainRunner += 1;
        cacheMissCategory = 'splitBrainRunner';
        const hitStr = uCache > 0 ? ` · kẹt checkpoint ${Math.round(uCache / 1000)}K` : ' · miss toàn bộ context';
        cacheMissReason = `Chạy song song 2 luồng (server restart): ${shortModelName(prevModel)} ↔ ${shortModelName(model)}${hitStr}`;
      } else if (prevModel && model && prevModel !== model) {
        state.cacheMissBreakdown.modelSwitch += 1;
        cacheMissCategory = 'modelSwitch';
        cacheMissReason = `Đổi model: ${shortModelName(prevModel)} → ${shortModelName(model)}`;
      } else if (elapsedMs >= 3 * 60_000) {
        state.cacheMissBreakdown.ttlExpired += 1;
        cacheMissCategory = 'ttlExpired';
        const mins = elapsedMs >= 10 * 60_000 ? String(Math.round(elapsedMs / 60_000)) : (elapsedMs / 60_000).toFixed(1);
        cacheMissReason = `Hết TTL cache (nghỉ ${mins}p)`;
      } else if (uCache > 0) {
        state.cacheMissBreakdown.checkpointRewind += 1;
        cacheMissCategory = 'checkpointRewind';
        cacheMissReason = `Lệch checkpoint cache cũ (tính lại ${Math.round(uIn / 1000)}K đuôi · vẫn hit ${Math.round(uCache / 1000)}K)`;
      } else if (prevStepType !== 'USER_INPUT') {
        state.cacheMissBreakdown.serverCacheMiss += 1;
        cacheMissCategory = 'serverCacheMiss';
        const ctxK = Math.round(uIn / 1000);
        cacheMissReason = `Miss KV-cache server tạm thời (context ${ctxK}K, không phải do ảnh)`;
      } else {
        state.cacheMissBreakdown.prefixInvalidated += 1;
        cacheMissCategory = 'prefixInvalidated';
        cacheMissReason = hadUserMedia
          ? 'Vỡ prefix cache (lượt mới có ảnh / context mới)'
          : 'Vỡ prefix cache (lượt mới / nén hoặc đổi context)';
      }
    }

    const toolCalls = Array.isArray(d.tool_calls) ? (d.tool_calls as Array<Record<string, unknown>>) : [];
    const firstTc = toolCalls[0];
    const firstToolName = firstTc ? String(firstTc.name ?? 'tool') : 'response';
    const firstToolArgs = firstTc && firstTc.args && typeof firstTc.args === 'object' ? (firstTc.args as Record<string, unknown>) : {};
    const firstToolSummary = firstTc
      ? summarizeToolCall(firstToolName, firstToolArgs)
      : (d.thinking ? 'Phản hồi / Tổng hợp kết quả' : 'Hoàn tất lượt suy luận');
    const firstToolCmd = firstToolName === 'run_command' ? unquoteArg(firstToolArgs.CommandLine) : '';
    const firstSubNodeHint = firstTc ? classifyToolNode(firstToolName, firstToolCmd) ?? undefined : undefined;

    if (isSpike && cacheMissCategory && cacheMissReason) {
      state.cacheMissEvents.push({
        id: `${state.cid}:${stepIndex}:spike:${state.cacheMissEvents.length}`,
        stepIndex,
        tsMs: tsMs || state.lastUpdatedMs,
        tsLabel: formatTimeLabel(tsMs || state.lastUpdatedMs),
        tool: firstToolName,
        summary: firstToolSummary,
        prevModel: shortModelName(prevModel),
        model: shortModelName(model),
        uncachedInput: uIn,
        cacheRead: uCache,
        outputTokens: uOut,
        totalContext: uIn + uCache,
        estimatedUsd: Number(stepUsd.toFixed(4)),
        elapsedSec: Number((elapsedMs / 1000).toFixed(1)),
        category: cacheMissCategory,
        reason: cacheMissReason,
        subNodeHint: firstSubNodeHint,
      });
    }
    if (toolCalls.length === 0) {
      const hasThinking = Boolean(d.thinking);
      const summary = hasThinking ? 'Phản hồi / Tổng hợp kết quả' : 'Hoàn tất lượt suy luận';
      state.lastAction = summary;
      state.ops.push({
        id: `${state.cid}:${stepIndex}:resp`,
        tsMs: tsMs || state.lastUpdatedMs,
        tsLabel: formatTimeLabel(tsMs || state.lastUpdatedMs),
        tool: 'response',
        summary,
        model,
        uncachedInput: uIn,
        cacheRead: uCache,
        outputTokens: uOut,
        totalTokens: uIn + uCache + uOut,
        isZeroToken: false,
        isCacheMissSpike: isSpike,
        cacheMissReason,
        isError: false,
      });
    } else {
      toolCalls.forEach((tc, idx) => {
        const name = String(tc.name ?? 'tool');
        const args = (tc.args && typeof tc.args === 'object' ? tc.args : {}) as Record<string, unknown>;
        const summary = summarizeToolCall(name, args);
        state.lastAction = summary;

        // Attribute step tokens ONLY to the first tool call of the parallel batch so totals never double-count.
        const stepIn = idx === 0 ? uIn : 0;
        const stepCache = idx === 0 ? uCache : 0;
        const stepOut = idx === 0 ? uOut : 0;

        if (name === 'invoke_subagent') {
          state.pendingInvocations.push({
            stepIndex,
            typeName: unquoteArg(args.TypeName) || 'subagent',
            role: unquoteArg(args.Role) || 'Subagent',
            requestedModel: unquoteArg(args.Model) || 'inherit',
            tsMs: tsMs || Date.now(),
            resolved: false,
          });
        }

        const cmd = name === 'run_command' ? unquoteArg(args.CommandLine) : '';
        const targetNode = classifyToolNode(name, cmd);
        if (targetNode === 'cli-trend' || targetNode === 'cli-audio' || targetNode === 'cli-qa' || targetNode === 'cli-master') {
          state.cliHits.push({
            nodeId: targetNode,
            tsMs: tsMs || state.lastUpdatedMs,
            label: summary,
          });
        } else if (targetNode) {
          state.toolHits.push({
            nodeId: targetNode,
            tsMs: tsMs || state.lastUpdatedMs,
            label: summary,
          });
        }

        state.ops.push({
          id: `${state.cid}:${stepIndex}:${idx}`,
          tsMs: tsMs || state.lastUpdatedMs,
          tsLabel: formatTimeLabel(tsMs || state.lastUpdatedMs),
          tool: name,
          summary,
          model,
          uncachedInput: stepIn,
          cacheRead: stepCache,
          outputTokens: stepOut,
          totalTokens: stepIn + stepCache + stepOut,
          isZeroToken: false,
          isCacheMissSpike: idx === 0 && isSpike,
          cacheMissReason: idx === 0 ? cacheMissReason : undefined,
          isError: false,
          subNodeHint: targetNode ?? undefined,
        });
      });
    }
    return;
  }

  if (typ === 'GENERIC') {
    const content = String(d.content ?? '');
    if (content.includes('conversationId')) {
      const m = /"conversationId"\s*:\s*"([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})"/i.exec(content);
      if (m) {
        const childId = m[1];
        if (!state.spawnedSubagents.has(childId)) {
          const pending = state.pendingInvocations.find((p) => !p.resolved && Math.abs(stepIndex - p.stepIndex) <= 16);
          if (pending) {
            pending.resolved = true;
            knownChildIds.add(childId);
            state.spawnedSubagents.set(childId, {
              cid: childId,
              typeName: pending.typeName,
              role: pending.role,
              requestedModel: pending.requestedModel,
              spawnedAtMs: pending.tsMs || tsMs || Date.now(),
              returnedAtMs: null,
            });
          }
        }
      }
    }
    return;
  }

  if (typ === 'SYSTEM_MESSAGE') {
    const content = String(d.content ?? '');
    if (/stopped due to server restart/i.test(content)) {
      state.serverRestartCount += 1;
    }
    const m = /sender=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i.exec(content);
    if (m) {
      const child = state.spawnedSubagents.get(m[1]);
      if (child && !child.returnedAtMs) {
        child.returnedAtMs = tsMs || Date.now();
      }
    }
    return;
  }

  if (typ === 'ERROR_MESSAGE') {
    state.errorCount += 1;
    const msg = String(d.error ?? d.content ?? 'Lỗi hệ thống').slice(0, 80);
    state.lastAction = `Lỗi: ${msg}`;
    state.ops.push({
      id: `${state.cid}:${stepIndex}:err`,
      tsMs: tsMs || state.lastUpdatedMs,
      tsLabel: formatTimeLabel(tsMs || state.lastUpdatedMs),
      tool: 'error',
      summary: msg,
      model: state.lastModel,
      uncachedInput: 0,
      cacheRead: 0,
      outputTokens: 0,
      totalTokens: 0,
      isZeroToken: false,
      isCacheMissSpike: false,
      isError: true,
    });
  }
}

export function parseTranscriptFile(cid: string): ParsedTranscript | null {
  if (!UUID_RE.test(cid)) return null;
  const filePath = join(BRAIN_DIR, cid, '.system_generated/logs/transcript.jsonl');
  if (!existsSync(filePath)) return null;

  let st;
  try {
    st = statSync(filePath);
  } catch {
    return null;
  }

  let cached = transcriptCache.get(cid);
  if (cached && cached.mtimeMs === st.mtimeMs && cached.sizeBytes === st.size) {
    return cached;
  }

  if (!cached || st.size < cached.byteOffset) {
    cached = createEmptyParsed(cid, filePath);
    transcriptCache.set(cid, cached);
  }

  const delta = st.size - cached.byteOffset;
  if (delta > 0) {
    const buf = Buffer.allocUnsafe(delta);
    const fd = openSync(filePath, 'r');
    try {
      let readTotal = 0;
      while (readTotal < delta) {
        const n = readSync(fd, buf, readTotal, delta - readTotal, cached.byteOffset + readTotal);
        if (n <= 0) break;
        readTotal += n;
      }
      const combined = cached.leftover.length > 0 ? Buffer.concat([cached.leftover, buf.subarray(0, readTotal)]) : buf.subarray(0, readTotal);
      let start = 0;
      for (let i = 0; i < combined.length; i++) {
        if (combined[i] === 0x0a) {
          const line = combined.subarray(start, i).toString('utf8');
          applyTranscriptLine(cached, line);
          start = i + 1;
        }
      }
      cached.leftover = start < combined.length ? Buffer.from(combined.subarray(start)) : Buffer.alloc(0);
      cached.byteOffset += readTotal;
    } finally {
      closeSync(fd);
    }
  }

  cached.mtimeMs = st.mtimeMs;
  cached.sizeBytes = st.size;
  if (!cached.lastUpdatedMs) cached.lastUpdatedMs = st.mtimeMs;

  if (cached.ops.length > 260) {
    cached.ops = cached.ops.slice(-260);
  }
  return cached;
}

function mapSubagentNodeId(typeName: string): string {
  const t = typeName.trim().toLowerCase();
  if (t === 'channel-analyst') return 'channel-analyst';
  if (t === 'script-architect') return 'script-architect';
  if (t === 'scene-builder') return 'scene-builder';
  if (t === 'director-qa') return 'director-qa';
  if (t === 'pipeline-runner') return 'pipeline-runner';
  if (t === 'browser') return 'browser';
  return 'channel-analyst';
}

function mapStudioActionToCliNode(action: string): 'cli-trend' | 'cli-audio' | 'cli-qa' | 'cli-master' {
  if (action === 'trends:scan' || action === 'trends:inspect') return 'cli-trend';
  if (action === 'validate' || action === 'audio:preview') return 'cli-audio';
  if (action === 'sheet' || action === 'stills' || action === 'dry-run') return 'cli-qa';
  return 'cli-master';
}

export function listTelemetrySessions(limit = 30): SessionListItem[] {
  if (!existsSync(BRAIN_DIR)) return [];
  const candidates: Array<{ id: string; mtimeMs: number; size: number }> = [];
  for (const name of readdirSync(BRAIN_DIR)) {
    if (!UUID_RE.test(name)) continue;
    const logPath = join(BRAIN_DIR, name, '.system_generated/logs/transcript.jsonl');
    if (!existsSync(logPath)) continue;
    try {
      const st = statSync(logPath);
      if (st.size > 0) candidates.push({ id: name, mtimeMs: st.mtimeMs, size: st.size });
    } catch {
      // ignore unreadable entry
    }
  }

  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  const parsedRoots: ParsedTranscript[] = [];

  for (const c of candidates.slice(0, Math.max(limit * 3, 60))) {
    const p = parseTranscriptFile(c.id);
    if (!p) continue;
    if (p.isRootSession) parsedRoots.push(p);
  }

  const now = Date.now();
  const out: SessionListItem[] = [];
  for (const root of parsedRoots) {
    if (knownChildIds.has(root.cid)) continue;

    let uncached = root.uncachedInput;
    let cache = root.cacheRead;
    let output = root.outputTokens;
    let usd = root.estimatedUsd;
    let latestMs = root.lastUpdatedMs || root.mtimeMs;
    const models = new Set(root.models);

    for (const sub of root.spawnedSubagents.values()) {
      const cp = parseTranscriptFile(sub.cid);
      if (!cp) continue;
      uncached += cp.uncachedInput;
      cache += cp.cacheRead;
      output += cp.outputTokens;
      usd += cp.estimatedUsd;
      if ((cp.lastUpdatedMs || cp.mtimeMs) > latestMs) latestMs = cp.lastUpdatedMs || cp.mtimeMs;
      cp.models.forEach((m) => models.add(m));
    }

    out.push({
      id: root.cid,
      title: root.title,
      updatedAtMs: latestMs,
      sizeBytes: root.sizeBytes,
      isLive: now - latestMs < 18_000,
      totalTokens: uncached + cache + output,
      uncachedInput: uncached,
      cacheRead: cache,
      outputTokens: output,
      estimatedUsd: Number(usd.toFixed(4)),
      subagentCount: root.spawnedSubagents.size,
      models: [...models],
    });
    if (out.length >= limit) break;
  }

  return out;
}

const CANONICAL_NODE_DEFS: Array<{ id: string; label: string; subtitle: string; kind: NodeSummary['kind'] }> = [
  { id: 'user', label: 'User Brief', subtitle: 'Yêu cầu người dùng', kind: 'user' },
  { id: 'coordinator', label: 'Coordinator', subtitle: 'Nhạc trưởng điều phối', kind: 'coordinator' },
  { id: 'tool-plan', label: 'Plan ↔ Execute', subtitle: 'Lập kế hoạch & bước', kind: 'tool' },
  { id: 'tool-files', label: 'Code & Files', subtitle: 'read / edit / write', kind: 'tool' },
  { id: 'tool-shell', label: 'Terminal & Git', subtitle: 'shell / tsc / git / gh', kind: 'tool' },
  { id: 'tool-web', label: 'Web Search', subtitle: 'search_web / docs', kind: 'tool' },
  { id: 'channel-analyst', label: 'channel-analyst', subtitle: 'Phân tích Trend & DNA', kind: 'subagent' },
  { id: 'script-architect', label: 'script-architect', subtitle: 'Biên kịch & Cast', kind: 'subagent' },
  { id: 'scene-builder', label: 'scene-builder', subtitle: 'Dựng cảnh 3D / Motion', kind: 'subagent' },
  { id: 'director-qa', label: 'director-qa', subtitle: 'Đạo diễn duyệt mù', kind: 'subagent' },
  { id: 'browser', label: 'browser', subtitle: 'Google Flow / Web', kind: 'subagent' },
  { id: 'pipeline-runner', label: 'pipeline-runner', subtitle: 'Render & Master', kind: 'subagent' },
  { id: 'cli-trend', label: 'CLI Trend Radar', subtitle: '0-Token · Scan/Whisper/Cut', kind: 'cli' },
  { id: 'cli-audio', label: 'CLI Audio Gate', subtitle: '0-Token · VieNeu TTS', kind: 'cli' },
  { id: 'cli-qa', label: 'CLI Stills & QA', subtitle: '0-Token · Box3/DOM QA', kind: 'cli' },
  { id: 'cli-master', label: 'CLI Render/Master', subtitle: '0-Token · MP4 -14 LUFS', kind: 'cli' },
];

const runStateCache = new Map<string, { running: boolean; checkedAt: number }>();

export async function probeAntigravityRunState(cid: string | null): Promise<boolean | null> {
  if (!cid || !UUID_RE.test(cid)) return null;
  const cached = runStateCache.get(cid);
  if (cached && Date.now() - cached.checkedAt < 1500) return cached.running;

  const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
  const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
  if (!addr || !token) return null;

  try {
    const resp = await fetch(`http://${addr}/product.v1.ConversationService/GetConversation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': token,
      },
      body: JSON.stringify({ conversationId: cid }),
      signal: AbortSignal.timeout(800),
    });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { state?: { runState?: string } };
    const running = data.state?.runState === 'RUN_STATE_RUNNING';
    runStateCache.set(cid, { running, checkedAt: Date.now() });
    return running;
  } catch {
    return null;
  }
}

export function resolveTargetSessionId(cid: string | null): string | null {
  if (cid && UUID_RE.test(cid)) return cid;
  const sessions = listTelemetrySessions(5);
  return sessions[0]?.id ?? null;
}

export function buildSessionSnapshot(
  cid: string | null,
  studioJobs: CliJobRef[] = [],
  opts?: { forceRunning?: boolean | null }
): TelemetrySnapshot {
  const targetCid = resolveTargetSessionId(cid);

  const nodeMap = new Map<string, NodeSummary>();
  for (const def of CANONICAL_NODE_DEFS) {
    nodeMap.set(def.id, {
      id: def.id,
      label: def.label,
      subtitle: def.subtitle,
      kind: def.kind,
      status: 'idle',
      model: def.kind === 'cli' ? '0-Token' : def.kind === 'tool' ? 'Tool' : '—',
      uncachedInput: 0,
      cacheRead: 0,
      outputTokens: 0,
      totalTokens: 0,
      estimatedUsd: 0,
      stepCount: 0,
      callCount: 0,
      cacheMissSpikes: 0,
      lastAction: def.kind === 'cli' ? 'Sẵn sàng' : 'Chờ việc',
      lastUpdatedMs: 0,
    });
  }

  const now = Date.now();
  const root = targetCid ? parseTranscriptFile(targetCid) : null;

  const userNode = nodeMap.get('user')!;
  const coordNode = nodeMap.get('coordinator')!;

  const allOps: OperationItem[] = [];
  const rawTimelineEvents: Array<{
    tsMs: number;
    nodeId: string;
    edgeId: string | null;
    returning: boolean;
    label: string;
    uncachedDelta: number;
    cacheDelta: number;
    outDelta: number;
    usdDelta: number;
    isZeroToken: boolean;
    isCacheMissSpike: boolean;
  }> = [];

  let latestUpdateMs = 0;
  let totalErrors = 0;
  let subagentCalls = 0;
  const qaCounts = { total: 0, loopBack: 0 };
  const mergedBreakdown = emptyCacheBreakdown();
  const allSpikes: CacheMissEvent[] = [];
  const mergedModelStats = new Map<string, { steps: number; uncachedInput: number; cacheRead: number; outputTokens: number; estimatedUsd: number; spikes: number }>();
  let totalServerRestarts = 0;

  const mergeModelStatsFrom = (src: ParsedTranscript) => {
    for (const [rawModel, st] of src.modelStats.entries()) {
      const cur = mergedModelStats.get(rawModel) ?? {
        steps: 0,
        uncachedInput: 0,
        cacheRead: 0,
        outputTokens: 0,
        estimatedUsd: 0,
        spikes: 0,
      };
      cur.steps += st.steps;
      cur.uncachedInput += st.uncachedInput;
      cur.cacheRead += st.cacheRead;
      cur.outputTokens += st.outputTokens;
      cur.estimatedUsd += st.estimatedUsd;
      cur.spikes += st.spikes;
      mergedModelStats.set(rawModel, cur);
    }
  };

  if (root) {
    mergedBreakdown.splitBrainRunner += root.cacheMissBreakdown.splitBrainRunner;
    mergedBreakdown.modelSwitch += root.cacheMissBreakdown.modelSwitch;
    mergedBreakdown.ttlExpired += root.cacheMissBreakdown.ttlExpired;
    mergedBreakdown.serverCacheMiss += root.cacheMissBreakdown.serverCacheMiss;
    mergedBreakdown.checkpointRewind += root.cacheMissBreakdown.checkpointRewind;
    mergedBreakdown.prefixInvalidated += root.cacheMissBreakdown.prefixInvalidated;
    totalServerRestarts += root.serverRestartCount;
    mergeModelStatsFrom(root);
    for (const sp of root.cacheMissEvents) {
      allSpikes.push({
        ...sp,
        seq: 0,
        nodeId: sp.subNodeHint ?? 'coordinator',
        nodeLabel: sp.subNodeHint ? (nodeMap.get(sp.subNodeHint)?.label ?? 'Coordinator') : 'Coordinator',
      });
    }
  }

  if (root) {
    latestUpdateMs = Math.max(latestUpdateMs, root.lastUpdatedMs || root.mtimeMs);
    totalErrors += root.errorCount;

    userNode.status = 'done';
    userNode.lastAction = root.title;
    userNode.lastUpdatedMs = root.startedAtMs || root.mtimeMs;
    userNode.callCount = 1;

    coordNode.model = shortModelName(root.lastModel);
    coordNode.uncachedInput = root.uncachedInput;
    coordNode.cacheRead = root.cacheRead;
    coordNode.outputTokens = root.outputTokens;
    coordNode.totalTokens = root.uncachedInput + root.cacheRead + root.outputTokens;
    coordNode.estimatedUsd = Number(root.estimatedUsd.toFixed(4));
    coordNode.stepCount = root.stepCount;
    coordNode.callCount = root.stepCount;
    coordNode.cacheMissSpikes = root.cacheMissSpikes;
    coordNode.lastAction = root.lastAction;
    coordNode.lastUpdatedMs = root.lastUpdatedMs || root.mtimeMs;

    for (const op of root.ops) {
      allOps.push({
        id: op.id,
        tsMs: op.tsMs,
        tsLabel: op.tsLabel,
        nodeId: op.subNodeHint ?? 'coordinator',
        nodeLabel: op.subNodeHint ? (nodeMap.get(op.subNodeHint)?.label ?? 'Coordinator') : 'Coordinator',
        tool: op.tool,
        summary: op.summary,
        model: shortModelName(op.model),
        uncachedInput: op.uncachedInput,
        cacheRead: op.cacheRead,
        outputTokens: op.outputTokens,
        totalTokens: op.totalTokens,
        isZeroToken: false,
        isCacheMissSpike: op.isCacheMissSpike,
        cacheMissReason: op.cacheMissReason,
        isError: op.isError,
      });

      const edgeId = op.subNodeHint ? `coord->${op.subNodeHint}` : 'user->coord';
      rawTimelineEvents.push({
        tsMs: op.tsMs,
        nodeId: op.subNodeHint ?? 'coordinator',
        edgeId,
        returning: false,
        label: op.summary,
        uncachedDelta: op.uncachedInput,
        cacheDelta: op.cacheRead,
        outDelta: op.outputTokens,
        usdDelta: estimateTokenUsd(op.model, op.uncachedInput, op.cacheRead, op.outputTokens),
        isZeroToken: false,
        isCacheMissSpike: op.isCacheMissSpike,
      });
    }

    for (const hit of root.toolHits) {
      const tNode = nodeMap.get(hit.nodeId)!;
      tNode.callCount += 1;
      tNode.status = 'done';
      if (hit.tsMs >= tNode.lastUpdatedMs) {
        tNode.lastUpdatedMs = hit.tsMs;
        tNode.lastAction = hit.label;
      }
    }

    for (const hit of root.cliHits) {
      const cliNode = nodeMap.get(hit.nodeId)!;
      cliNode.callCount += 1;
      cliNode.status = 'done';
      cliNode.lastAction = hit.label;
      if (hit.tsMs > cliNode.lastUpdatedMs) cliNode.lastUpdatedMs = hit.tsMs;
      allOps.push({
        id: `cli:${hit.nodeId}:${hit.tsMs}:${cliNode.callCount}`,
        tsMs: hit.tsMs,
        tsLabel: formatTimeLabel(hit.tsMs),
        nodeId: hit.nodeId,
        nodeLabel: cliNode.label,
        tool: 'cli',
        summary: hit.label,
        model: '0-Token',
        uncachedInput: 0,
        cacheRead: 0,
        outputTokens: 0,
        totalTokens: 0,
        isZeroToken: true,
        isCacheMissSpike: false,
        isError: false,
      });
      rawTimelineEvents.push({
        tsMs: hit.tsMs,
        nodeId: hit.nodeId,
        edgeId: `coord->${hit.nodeId}`,
        returning: false,
        label: hit.label,
        uncachedDelta: 0,
        cacheDelta: 0,
        outDelta: 0,
        usdDelta: 0,
        isZeroToken: true,
        isCacheMissSpike: false,
      });
    }

    // Aggregate child subagents
    const subRunsByNode = new Map<string, { working: boolean; returning: boolean; done: boolean; latestMs: number }>();

    for (const sub of root.spawnedSubagents.values()) {
      subagentCalls += 1;
      const nodeId = mapSubagentNodeId(sub.typeName);
      if (nodeId === 'director-qa') qaCounts.total += 1;
      const node = nodeMap.get(nodeId)!;
      const cp = parseTranscriptFile(sub.cid);

      const childLastMs = cp ? cp.lastUpdatedMs || cp.mtimeMs : sub.spawnedAtMs;
      if (childLastMs > latestUpdateMs) latestUpdateMs = childLastMs;

      node.callCount += 1;
      if (cp) {
        node.uncachedInput += cp.uncachedInput;
        node.cacheRead += cp.cacheRead;
        node.outputTokens += cp.outputTokens;
        node.totalTokens = node.uncachedInput + node.cacheRead + node.outputTokens;
        node.estimatedUsd = Number((node.estimatedUsd + cp.estimatedUsd).toFixed(4));
        node.stepCount += cp.stepCount;
        node.cacheMissSpikes += cp.cacheMissSpikes;
        mergedBreakdown.splitBrainRunner += cp.cacheMissBreakdown.splitBrainRunner;
        mergedBreakdown.modelSwitch += cp.cacheMissBreakdown.modelSwitch;
        mergedBreakdown.ttlExpired += cp.cacheMissBreakdown.ttlExpired;
        mergedBreakdown.serverCacheMiss += cp.cacheMissBreakdown.serverCacheMiss;
        mergedBreakdown.checkpointRewind += cp.cacheMissBreakdown.checkpointRewind;
        mergedBreakdown.prefixInvalidated += cp.cacheMissBreakdown.prefixInvalidated;
        totalServerRestarts += cp.serverRestartCount;
        mergeModelStatsFrom(cp);
        for (const sp of cp.cacheMissEvents) {
          allSpikes.push({
            ...sp,
            seq: 0,
            nodeId,
            nodeLabel: node.label,
          });
        }
        totalErrors += cp.errorCount;
        if (cp.lastModel) node.model = shortModelName(cp.lastModel);
        if (cp.stepCount > 0 && cp.lastAction && childLastMs >= node.lastUpdatedMs) {
          node.lastAction = cp.lastAction;
        }

        for (const op of cp.ops) {
          allOps.push({
            id: op.id,
            tsMs: op.tsMs,
            tsLabel: op.tsLabel,
            nodeId,
            nodeLabel: node.label,
            tool: op.tool,
            summary: op.summary,
            model: shortModelName(op.model),
            uncachedInput: op.uncachedInput,
            cacheRead: op.cacheRead,
            outputTokens: op.outputTokens,
            totalTokens: op.totalTokens,
            isZeroToken: false,
            isCacheMissSpike: op.isCacheMissSpike,
            cacheMissReason: op.cacheMissReason,
            isError: op.isError,
          });
          rawTimelineEvents.push({
            tsMs: op.tsMs,
            nodeId,
            edgeId: `coord->${nodeId}`,
            returning: false,
            label: op.summary,
            uncachedDelta: op.uncachedInput,
            cacheDelta: op.cacheRead,
            outDelta: op.outputTokens,
            usdDelta: estimateTokenUsd(op.model, op.uncachedInput, op.cacheRead, op.outputTokens),
            isZeroToken: false,
            isCacheMissSpike: op.isCacheMissSpike,
          });
        }
      } else if (sub.requestedModel) {
        node.model = shortModelName(sub.requestedModel);
      }

      if (childLastMs > node.lastUpdatedMs) node.lastUpdatedMs = childLastMs;

      const cur = subRunsByNode.get(nodeId) ?? { working: false, returning: false, done: false, latestMs: 0 };
      if (!sub.returnedAtMs && now - childLastMs < 90_000) {
        cur.working = true;
      } else if (sub.returnedAtMs && now - sub.returnedAtMs < 8_000) {
        cur.returning = true;
      } else {
        cur.done = true;
      }
      if (childLastMs > cur.latestMs) cur.latestMs = childLastMs;
      subRunsByNode.set(nodeId, cur);

      if (sub.returnedAtMs) {
        rawTimelineEvents.push({
          tsMs: sub.returnedAtMs,
          nodeId,
          edgeId: `coord->${nodeId}`,
          returning: true,
          label: `${node.label} trả kết quả`,
          uncachedDelta: 0,
          cacheDelta: 0,
          outDelta: 0,
          usdDelta: 0,
          isZeroToken: false,
          isCacheMissSpike: false,
        });
      }
    }

    for (const [nodeId, st] of subRunsByNode.entries()) {
      const node = nodeMap.get(nodeId)!;
      if (st.working) node.status = 'working';
      else if (st.returning) node.status = 'returning';
      else if (node.cacheMissSpikes > 0 && st.done) node.status = 'done';
      else if (st.done) node.status = 'done';
    }

    if (qaCounts.total > 1) qaCounts.loopBack = qaCounts.total - 1;
  }

  // Merge active & recent Studio CLI jobs (0-token)
  let anyJobRunning = false;
  for (const job of studioJobs) {
    const cliId = mapStudioActionToCliNode(job.action);
    const cliNode = nodeMap.get(cliId)!;
    const jobMs = job.finishedAt ?? job.startedAt;
    if (jobMs > latestUpdateMs) latestUpdateMs = jobMs;
    cliNode.callCount += 1;
    if (jobMs >= cliNode.lastUpdatedMs) {
      cliNode.lastUpdatedMs = jobMs;
      cliNode.lastAction = `Studio: ${job.action} (${job.episodeId})`;
    }
    if (job.status === 'running') {
      anyJobRunning = true;
      cliNode.status = 'working';
    } else if (job.status === 'failed' && cliNode.status !== 'working') {
      cliNode.status = 'warning';
    } else if (cliNode.status === 'idle') {
      cliNode.status = 'done';
    }
    allOps.push({
      id: `studio-job:${job.id}`,
      tsMs: jobMs,
      tsLabel: formatTimeLabel(jobMs),
      nodeId: cliId,
      nodeLabel: cliNode.label,
      tool: `studio:${job.action}`,
      summary: `${job.action} · ${job.episodeId} (${job.status})`,
      model: '0-Token',
      uncachedInput: 0,
      cacheRead: 0,
      outputTokens: 0,
      totalTokens: 0,
      isZeroToken: true,
      isCacheMissSpike: false,
      isError: job.status === 'failed',
    });
  }

  const isLive =
    opts?.forceRunning === true ||
    (opts?.forceRunning !== false && latestUpdateMs > 0 && now - latestUpdateMs < 45_000) ||
    anyJobRunning;

  if (root) {
    const anySubWorking = [...nodeMap.values()].some((n) => n.kind === 'subagent' && n.status === 'working');
    const latestOp = allOps.slice().sort((a, b) => b.tsMs - a.tsMs)[0];
    if (isLive) {
      coordNode.status = latestOp?.isError ? 'warning' : 'working';
      if (!anySubWorking) {
        // Highlight the latest tool/CLI node actively being driven by Coordinator
        const latestToolNode = [...nodeMap.values()]
          .filter((n) => (n.kind === 'tool' || n.kind === 'cli') && n.lastUpdatedMs > 0)
          .sort((a, b) => b.lastUpdatedMs - a.lastUpdatedMs)[0];
        if (latestToolNode && now - latestToolNode.lastUpdatedMs < 60_000) {
          latestToolNode.status = 'working';
        }
      }
    } else if (root.stepCount > 0) {
      coordNode.status = latestOp?.isError ? 'warning' : 'done';
    }
  }

  const nodes = [...nodeMap.values()];
  const getNode = (id: string) => nodeMap.get(id)!;

  const subEdge = (toId: string, label: string, kind: EdgeSummary['kind'] = 'delegate'): EdgeSummary => {
    const target = getNode(toId);
    return {
      id: `coord->${toId}`,
      from: 'coordinator',
      to: toId,
      label,
      kind,
      active: target.status === 'working',
      returning: target.status === 'returning',
      done: target.status === 'done',
      count: target.callCount,
    };
  };

  const edges: EdgeSummary[] = [
    {
      id: 'user->coord',
      from: 'user',
      to: 'coordinator',
      label: 'Brief',
      kind: 'delegate',
      active: isLive,
      returning: false,
      done: coordNode.stepCount > 0,
      count: userNode.callCount,
    },
    subEdge('tool-plan', 'Plan / Steps', 'tool'),
    subEdge('tool-files', 'Code / Files', 'tool'),
    subEdge('tool-shell', 'Shell / Git', 'tool'),
    subEdge('tool-web', 'Web Search', 'tool'),
    subEdge('channel-analyst', 'Phân tích mẫu'),
    subEdge('script-architect', 'Kịch bản'),
    subEdge('scene-builder', 'Dựng cảnh'),
    subEdge('director-qa', 'Blind QA'),
    subEdge('browser', 'Flow Web'),
    subEdge('pipeline-runner', 'Render/Master'),
    subEdge('cli-trend', '0-Token Trend', 'cli'),
    subEdge('cli-audio', '0-Token TTS', 'cli'),
    subEdge('cli-qa', '0-Token Stills', 'cli'),
    subEdge('cli-master', '0-Token MP4', 'cli'),
    {
      id: 'qa->builder',
      from: 'director-qa',
      to: 'scene-builder',
      label: qaCounts.loopBack > 0 ? `Sửa QA (${qaCounts.loopBack}x)` : 'Sửa QA',
      kind: 'qa_loop',
      active: getNode('director-qa').status === 'returning' && getNode('scene-builder').status === 'working',
      returning: false,
      done: qaCounts.loopBack > 0,
      count: qaCounts.loopBack,
    },
  ];

  // Sum totals across coordinator + all subagents
  let totalUncached = 0;
  let totalCache = 0;
  let totalOut = 0;
  let totalUsd = 0;
  let totalSteps = 0;
  let totalSpikes = 0;
  for (const n of nodes) {
    if (n.kind === 'coordinator' || n.kind === 'subagent') {
      totalUncached += n.uncachedInput;
      totalCache += n.cacheRead;
      totalOut += n.outputTokens;
      totalUsd += n.estimatedUsd;
      totalSteps += n.stepCount;
      totalSpikes += n.cacheMissSpikes;
    }
  }
  const totalTokens = totalUncached + totalCache + totalOut;
  const cacheDenom = totalUncached + totalCache;
  const cacheHitPct = cacheDenom > 0 ? Number(((totalCache / cacheDenom) * 100).toFixed(1)) : 0;

  allOps.sort((a, b) => b.tsMs - a.tsMs);
  rawTimelineEvents.sort((a, b) => a.tsMs - b.tsMs);

  // Compress replay events to at most 120 meaningful steps
  const stride = rawTimelineEvents.length > 110 ? Math.ceil(rawTimelineEvents.length / 110) : 1;
  const replayEvents: ReplayEvent[] = [];
  let accUn = 0;
  let accCa = 0;
  let accOut = 0;
  let accUsd = 0;
  for (let i = 0; i < rawTimelineEvents.length; i++) {
    const ev = rawTimelineEvents[i];
    accUn += ev.uncachedDelta;
    accCa += ev.cacheDelta;
    accOut += ev.outDelta;
    accUsd += ev.usdDelta;
    const isMajorMilestone = ev.returning || ev.isCacheMissSpike || i === rawTimelineEvents.length - 1;
    if (isMajorMilestone || i % stride === 0) {
      replayEvents.push({
        tIdx: replayEvents.length,
        tsMs: ev.tsMs,
        tsLabel: formatTimeLabel(ev.tsMs),
        nodeId: ev.nodeId,
        edgeId: ev.edgeId,
        returning: ev.returning,
        label: ev.label,
        uncachedDelta: accUn,
        cacheDelta: accCa,
        outDelta: accOut,
        tokensDelta: accUn + accCa + accOut,
        usdDelta: Number(accUsd.toFixed(4)),
        isZeroToken: ev.isZeroToken && accUn + accCa + accOut === 0,
        isCacheMissSpike: ev.isCacheMissSpike,
      });
      accUn = 0;
      accCa = 0;
      accOut = 0;
      accUsd = 0;
    }
  }

  const activeNode = nodes.find((n) => n.status === 'working' && n.kind === 'subagent')
    ?? nodes.find((n) => n.status === 'working' && (n.kind === 'cli' || n.kind === 'tool'))
    ?? nodes.find((n) => n.status === 'working')
    ?? null;

  const jobsSig = studioJobs.map((j) => `${j.id}:${j.status}:${j.finishedAt ?? 0}`).join(',');
  const activeSig = nodes.filter((n) => n.status === 'working' || n.status === 'returning').map((n) => n.id).join('+');
  const revision = `${targetCid ?? 'none'}:${latestUpdateMs}:${totalTokens}:${totalSteps}:${jobsSig}:${isLive ? 1 : 0}:${activeSig}`;
  const liveAction = activeNode ? `${activeNode.label}: ${activeNode.lastAction}` : coordNode.lastAction;

  allSpikes.sort((a, b) => a.tsMs - b.tsMs || a.stepIndex - b.stepIndex);
  allSpikes.forEach((sp, idx) => {
    sp.seq = idx + 1;
  });

  const modelBreakdown: ModelTokenSummary[] = [...mergedModelStats.entries()]
    .map(([rawModel, st]) => {
      const denom = st.uncachedInput + st.cacheRead;
      return {
        model: shortModelName(rawModel),
        rawModel,
        steps: st.steps,
        uncachedInput: st.uncachedInput,
        cacheRead: st.cacheRead,
        outputTokens: st.outputTokens,
        totalTokens: st.uncachedInput + st.cacheRead + st.outputTokens,
        cacheHitPct: denom > 0 ? Number(((st.cacheRead / denom) * 100).toFixed(1)) : 0,
        estimatedUsd: Number(st.estimatedUsd.toFixed(2)),
        spikes: st.spikes,
      };
    })
    .sort((a, b) => b.totalTokens - a.totalTokens);

  return {
    ok: true,
    sessionId: targetCid ?? 'none',
    title: root?.title ?? 'Chưa có phiên Antigravity nào',
    isLive,
    updatedAtMs: latestUpdateMs,
    revision,
    liveAction,
    totals: {
      uncachedInput: totalUncached,
      cacheRead: totalCache,
      outputTokens: totalOut,
      totalTokens,
      latestContextTokens: root?.latestContextTokens ?? 0,
      cacheHitPct,
      estimatedUsd: Number(totalUsd.toFixed(2)),
      stepCount: totalSteps,
      cacheMissSpikes: totalSpikes,
      cacheMissBreakdown: mergedBreakdown,
      hasSplitBrain: mergedBreakdown.splitBrainRunner > 0,
      serverRestartCount: totalServerRestarts,
      errorCount: totalErrors,
      subagentCalls,
    },
    activeNodeId: activeNode?.id ?? null,
    nodes,
    edges,
    recentOps: allOps.slice(0, 150),
    cacheMissEvents: allSpikes,
    modelBreakdown,
    replayEvents,
  };
}
