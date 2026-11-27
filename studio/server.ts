import { spawn } from 'node:child_process';
import {
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { extname, resolve, sep } from 'node:path';
import { downloadCc0Bgm, searchOpenverseCc0Music } from '../core/audio/bgm_fetch.js';
import { ENGLISH_VOICE_LIST } from '../core/tts/edge-tts.js';
import { estimateEpisodeCost } from '../engines/ai-video/cost.js';
import { defaultAnchorRelPath, extractEpisodeChainFrames, inspectEpisodeAnchors } from '../engines/ai-video/anchors.js';
import { exportGoogleFlowPack, importFlowClip, listRecentDownloads } from '../engines/ai-video/providers/google_flow.js';
import {
  AI_PROVIDERS,
  AI_SUBTITLE_STYLES,
  AI_VISUAL_STYLES,
  GOOGLE_FLOW_PLANS,
  GOOGLE_FLOW_TIERS,
  GOOGLE_FLOW_URL,
  KLING_API_MODELS,
  VEO_API_MODELS,
  resolveAiConfig,
  type AiVideoConfig,
} from '../engines/ai-video/schema.js';
import { MOTION_TEMPLATES, MOTION_THEMES, MOTION_TRANSITIONS } from '../engines/hyperframes-remotion/schema.js';
import type { Timeline } from '../engines/postprocess/tts_pipeline.js';
import {
  buildSessionSnapshot,
  listTelemetrySessions,
  probeAntigravityRunState,
  resolveTargetSessionId,
  type CliJobRef,
} from './telemetry.js';

const ROOT = resolve('.');
const STUDIO_DIR = resolve(ROOT, 'studio');
const MOTION_DIR = resolve(ROOT, 'engines/hyperframes-remotion');
const OUTPUT_DIR = resolve(ROOT, 'workspace/output');
const BGM_DIR = resolve(ROOT, 'workspace/assets/bgm');
const BRIEF_PATH = resolve(ROOT, 'workspace/STUDIO_BRIEF.json');

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.flac': 'audio/flac',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

const ID_RE = /^[a-zA-Z0-9_-]+$/;
const ACTIONS = ['validate', 'audio:preview', 'sheet', 'dry-run', 'stills', 'render', 'master', 'remux:check', 'remux'] as const;
type Action = (typeof ACTIONS)[number];

interface Job {
  id: string;
  episodeId: string;
  action: Action;
  command: string;
  status: 'running' | 'done' | 'failed';
  exitCode: number | null;
  startedAt: number;
  finishedAt: number | null;
  output: string;
}
const jobs = new Map<string, Job>();
const MAX_OUTPUT = 200 * 1024;
let pinnedConversationId: string | null = null;

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function safeJoin(base: string, rel: string): string | null {
  let decoded: string;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    return null;
  }
  const p = resolve(base, decoded);
  if (p !== base && !p.startsWith(base + sep)) return null;
  return p;
}

function readJson<T = Record<string, unknown>>(path: string): T | null {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as T;
  } catch {
    return null;
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  const buf = Buffer.from(JSON.stringify(body));
  res.writeHead(status, { 'Content-Type': MIME['.json'], 'Content-Length': buf.length, 'Cache-Control': 'no-store' });
  res.end(buf);
}

function serveFile(req: IncomingMessage, res: ServerResponse, filePath: string) {
  if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const size = statSync(filePath).size;
  const type = MIME[extname(filePath).toLowerCase()] ?? 'application/octet-stream';
  const range = req.headers.range;
  const baseHeaders = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' };
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (m) {
      let start = m[1] ? Number(m[1]) : NaN;
      let end = m[2] ? Number(m[2]) : NaN;
      if (Number.isNaN(start)) {
        start = Math.max(0, size - end);
        end = size - 1;
      } else if (Number.isNaN(end) || end >= size) {
        end = size - 1;
      }
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` });
        res.end();
        return;
      }
      res.writeHead(206, {
        ...baseHeaders,
        'Content-Range': `bytes ${start}-${end}/${size}`,
        'Content-Length': end - start + 1,
      });
      createReadStream(filePath, { start, end }).pipe(res);
      return;
    }
  }
  res.writeHead(200, { ...baseHeaders, 'Content-Length': size });
  createReadStream(filePath).pipe(res);
}

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const c of req) {
    const b = c as Buffer;
    total += b.length;
    if (total > 1024 * 1024) throw new Error('Body too large');
    chunks.push(b);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

function listEpisodes() {
  if (!existsSync(OUTPUT_DIR)) return [];
  const rows = readdirSync(OUTPUT_DIR)
    .filter((name) => ID_RE.test(name) && statSync(resolve(OUTPUT_DIR, name)).isDirectory())
    .map((id) => {
      const dir = resolve(OUTPUT_DIR, id);
      const script = readJson<{
        title?: string;
        engine?: string;
        language?: string;
        world?: string;
        targetDurationSec?: number;
        motion?: { theme?: string };
        ai?: AiVideoConfig;
        scenes?: Array<{ id?: number; aiShot?: { clipPath?: string } }>;
      }>(resolve(dir, 'script.json'));
      const timeline = readJson<{ totalDurationSec?: number; scenes?: unknown[] }>(resolve(dir, 'timeline.json'));
      const qa = readJson<{ issueCount?: number }>(resolve(dir, 'qa_metrics.json'));
      const cost = readJson<{ readyShots?: number; totalShots?: number; provider?: string }>(resolve(dir, 'cost_estimate.json'));
      const has = (f: string) => existsSync(resolve(dir, f));
      const clipsDir = resolve(dir, 'clips');
      const clipFilesCount = existsSync(clipsDir)
        ? readdirSync(clipsDir).filter((f) => /\.(mp4|mov|webm)$/i.test(f) && !f.startsWith('.')).length
        : 0;
      const engine = script?.engine ?? 'threejs-2d3d';
      const shots = script?.scenes?.length ?? timeline?.scenes?.length ?? 0;
      return {
        id,
        title: script?.title ?? id,
        engine,
        language: script?.language ?? 'vi',
        world: script?.world ?? null,
        theme: script?.motion?.theme ?? null,
        aiProvider: engine === 'ai-video' ? (cost?.provider ?? script?.ai?.provider ?? 'google-flow') : null,
        shots,
        clipsReady: engine === 'ai-video' ? (cost?.readyShots ?? clipFilesCount) : null,
        clipsTotal: engine === 'ai-video' ? (cost?.totalShots ?? shots) : null,
        targetDurationSec: script?.targetDurationSec ?? null,
        totalDurationSec: timeline?.totalDurationSec ?? null,
        hasScript: has('script.json'),
        hasAudioPreview: has('audio_mastered.mp3'),
        hasStillsQa: has('stills_qa.jpg'),
        hasQaGrid: has('qa_grid.jpg'),
        hasCharSheet: has('bang_nhan_vat.png'),
        hasFlowPack: has('flow_pack.json'),
        hasCostEstimate: has('cost_estimate.json'),
        hasVideoRaw: has('video_raw.mp4'),
        hasFinalMp4: has('final.mp4'),
        qaIssueCount: qa?.issueCount ?? null,
        mtimeMs: statSync(dir).mtimeMs,
      };
    });
  return rows.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function listBgm(): string[] {
  if (!existsSync(BGM_DIR)) return [];
  return readdirSync(BGM_DIR).filter((f) => /\.(mp3|wav|m4a|ogg|flac)$/i.test(f)).sort();
}

function buildPrompt(brief: Record<string, unknown>): string {
  const id = String(brief.episodeId ?? 'tap_moi');
  const aiCfg = (brief.ai as Record<string, unknown> | undefined) ?? {};
  const aiProvider = String(aiCfg.provider ?? 'google-flow');
  const lang = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const isEn = lang === 'en';
  const rawDur = Number(brief.targetDurationSec ?? 0);
  const hasFixedDur = Number.isFinite(rawDur) && rawDur >= 15 && rawDur <= 300;
  const dur = hasFixedDur ? Math.round(rawDur) : 60;
  const minW = isEn ? Math.round(dur * 2.35) : Math.round(dur * 3.1);
  const maxW = isEn ? Math.round(dur * 2.85) : Math.round(dur * 3.45);
  const maxDurCap = dur <= 60 ? Math.min(59.5, dur) : dur;

  const langRule = isEn
    ? `NGÔN NGỮ BẮT BUỘC: Tiếng Anh ("language": "en", "ttsEngine": "edge", TOÀN BỘ lời thoại narration, hội thoại nhân vật, phụ đề word-sync, biển báo/chữ trên màn hình, tiêu đề đều viết bằng tiếng Anh tự nhiên sắc nét; dùng giọng Edge Neural tiếng Anh như en-US-AndrewNeural, en-US-EmmaNeural, en-US-GuyNeural, en-US-AriaNeural).`
    : `NGÔN NGỮ: Tiếng Việt ("language": "vi", "ttsEngine": "vieneu", giọng VieNeu).`;

  if (brief.mode === 'auto') {
    const engineText =
      brief.engine === 'threejs-2d3d'
        ? 'Phase 1 Hoạt hình 2D trong 3D (engine: "threejs-2d3d")'
        : brief.engine === 'ai-video'
          ? `Phase 3 Video AI điện ảnh (engine: "ai-video", provider: "${aiProvider}")`
          : 'Phase 2 Motion graphics (engine: "hyperframes-remotion")';
    const topic = String(brief.topic ?? '').trim();
    const allowBgm = brief.allowDownloadBgm !== false;
    const topicPart = topic
      ? ` về chủ đề "${topic}"`
      : ' (tự đề xuất 1 chủ đề mới hấp dẫn, không trùng các tập cũ trong STUDIO_MEMORY.md)';
    const durPart = hasFixedDur
      ? `thời lượng mục tiêu ĐÚNG ~${dur} giây (${minW}–${maxW} từ, ghi "targetDurationSec": ${dur}, "maxDurationSec": ${maxDurCap} vào script.json)`
      : 'tự quyết định thời lượng phù hợp';
    const bgmPart = allowBgm
      ? 'nếu kho nhạc hiện tại chưa có track thật khớp cảm xúc, tự chạy "./scripts/env_node.sh npm run bgm:fetch -- --query \\"<mood tiếng Anh>\\"" để tải nhạc nền CC0 mới vào workspace/assets/bgm/'
      : 'chọn nhạc nền hợp nhất trong workspace/assets/bgm/';
    if (brief.engine === 'ai-video') {
      return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule} Thiết kế mạch chuyện liền mạch kèm 1–3 Master Anchors (ai.anchors) và gán continuityMode (ingredients / chain_last_frame / first_last_frame) cho từng cảnh, viết kịch bản + prompt tiếng Anh chuẩn điện ảnh, qua Audio Gate (audio:preview), chạy "npm run render:ai -- --timeline workspace/output/${id}/timeline.json --dry-run" và "--stills-only" để xuất Google Flow Prompt Pack (flow_prompts.md) / báo giá. Nếu dùng Google Flow credit hãy dừng gửi bảng prompt (kèm Bước 0 ảnh neo) & hướng dẫn nạp vào Studio UI Tab 3 trước khi ghép final.mp4 (-14 LUFS).`;
    }
    return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule} Tự quyết định bảng màu/bối cảnh, mẫu cảnh, dàn nhân vật và ${bgmPart}. Điều phối các subagent (script-architect -> Audio Gate audio:preview -> scene-builder -> --stills-only + Blind director-qa -> pipeline-runner Render MP4 + Master -14 LUFS), cập nhật workspace/STUDIO_MEMORY.md rồi báo cáo kết quả kèm file final.mp4.`;
  }
  if (brief.engine === 'ai-video') {
    return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json rồi làm tập ${id} (Phase 3 AI Video, provider "${aiProvider}", mục tiêu ${dur} giây, ${minW}–${maxW} từ). ${langRule} Viết script.json có ai.anchors (1–3 ảnh neo đồng nhất) + continuityMode cho từng cảnh + aiShot.prompt tiếng Anh, chạy audio:preview + render:ai --dry-run + --stills-only rồi gửi tao duyệt prompt & chi phí/credit trước khi tạo clip.`;
  }
  return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json rồi làm tập ${id} (thời lượng mục tiêu ${dur} giây, khoảng ${minW}–${maxW} từ, ghi targetDurationSec=${dur} vào script.json). ${langRule} Viết kịch bản, qua Audio Gate (audio:preview) và gửi tao duyệt trước khi dựng.`;
}

function saveBrief(brief: Record<string, unknown>) {
  mkdirSync(resolve(ROOT, 'workspace'), { recursive: true });
  writeFileSync(BRIEF_PATH, JSON.stringify(brief, null, 2));
}

function npmArgs(
  action: Action,
  id: string,
  engine: string,
  opts?: { confirmPaid?: boolean; allowPlaceholder?: boolean }
): string[] {
  const rel = `workspace/output/${id}`;
  const script = `${rel}/script.json`;
  const timeline = `${rel}/timeline.json`;
  const renderCmd =
    engine === 'hyperframes-remotion'
      ? 'render:motion'
      : engine === 'ai-video'
        ? 'render:ai'
        : 'render:2d3d';
  switch (action) {
    case 'validate':
      return ['run', 'validate', '--', '--script', script];
    case 'audio:preview':
      return ['run', 'audio:preview', '--', '--script', script];
    case 'sheet':
      return ['run', 'sheet', '--', '--script', script];
    case 'dry-run':
      return ['run', 'render:ai', '--', '--timeline', timeline, '--dry-run'];
    case 'stills':
      return ['run', renderCmd, '--', '--timeline', timeline, '--stills-only'];
    case 'render': {
      if (engine === 'ai-video') {
        const extra: string[] = [];
        if (opts?.confirmPaid) extra.push('--confirm-paid');
        if (opts?.allowPlaceholder) extra.push('--allow-placeholder');
        return ['run', 'render:ai', '--', '--timeline', timeline, ...extra];
      }
      return ['run', renderCmd, '--', '--timeline', timeline, '--workers', '3'];
    }
    case 'master':
      return ['run', 'master', '--', '--dir', rel];
    case 'remux:check':
      return ['run', 'remux', '--', '--dir', rel, '--check-only'];
    case 'remux':
      return ['run', 'remux', '--', '--dir', rel];
  }
}

function startJob(
  episodeId: string,
  action: Action,
  opts?: { confirmPaid?: boolean; allowPlaceholder?: boolean }
): Job {
  const dir = resolve(OUTPUT_DIR, episodeId);
  const script = readJson<{ engine?: string }>(resolve(dir, 'script.json'));
  const timeline = readJson<{ engine?: string }>(resolve(dir, 'timeline.json'));
  const engine = script?.engine ?? timeline?.engine ?? 'threejs-2d3d';
  const args = npmArgs(action, episodeId, engine, opts);
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const job: Job = {
    id,
    episodeId,
    action,
    command: `./scripts/env_node.sh npm ${args.join(' ')}`,
    status: 'running',
    exitCode: null,
    startedAt: Date.now(),
    finishedAt: null,
    output: '',
  };
  jobs.set(id, job);
  const append = (d: Buffer) => {
    job.output += d.toString();
    if (job.output.length > MAX_OUTPUT) job.output = job.output.slice(-MAX_OUTPUT);
  };
  const child = spawn('./scripts/env_node.sh', ['npm', ...args], { cwd: ROOT, env: process.env });
  child.stdout.on('data', append);
  child.stderr.on('data', append);
  child.on('error', (err) => {
    job.output += `\n[studio] spawn error: ${err.message}\n`;
    job.status = 'failed';
    job.finishedAt = Date.now();
  });
  child.on('close', (code) => {
    job.exitCode = code;
    job.status = code === 0 ? 'done' : 'failed';
    job.finishedAt = Date.now();
  });
  return job;
}

function buildAiStatus(episodeId: string) {
  const dir = resolve(OUTPUT_DIR, episodeId);
  const timelinePath = resolve(dir, 'timeline.json');
  const scriptPath = resolve(dir, 'script.json');
  const hasTimeline = existsSync(timelinePath);
  const rawTimeline = readJson<Timeline>(timelinePath);
  const rawScript = readJson<{
    title?: string;
    engine?: string;
    ai?: AiVideoConfig;
    scenes?: Array<{ id: number; beat: string; narration: string; aiShot?: Timeline['scenes'][number]['aiShot'] }>;
  }>(scriptPath);

  let timeline: Timeline | null = rawTimeline;
  if (!timeline && rawScript && rawScript.engine === 'ai-video') {
    let cursor = 0;
    const scenes = (rawScript.scenes ?? []).map((s) => {
      const words = (s.narration ?? '').trim().split(/\s+/).filter(Boolean).length;
      const dur = Math.max(4, Number((words / 3.45).toFixed(2)));
      const startSec = Number(cursor.toFixed(2));
      cursor += dur;
      return {
        id: s.id,
        beat: s.beat ?? `shot_${s.id}`,
        speaker: 'narrator',
        narration: s.narration ?? '',
        aiShot: s.aiShot,
        startSec,
        endSec: Number(cursor.toFixed(2)),
        durationSec: dur,
        voiceId: '',
        words: [],
      };
    });
    timeline = {
      title: rawScript.title ?? episodeId,
      engine: 'ai-video',
      ai: rawScript.ai,
      ttsEngine: 'vieneu',
      fps: 30,
      width: 1080,
      height: 1920,
      totalDurationSec: Number(cursor.toFixed(2)),
      scenes,
      subtitleChunks: [],
      allWords: [],
      sfxEvents: [],
    };
  }

  if (!timeline || timeline.engine !== 'ai-video') {
    return null;
  }

  const estimate = estimateEpisodeCost(timeline, dir);
  const anchors = inspectEpisodeAnchors(timeline, dir);
  if (estimate.provider === 'google-flow') {
    exportGoogleFlowPack(timeline, estimate, dir);
  }
  return {
    ok: true,
    hasTimeline,
    flowUrl: GOOGLE_FLOW_URL,
    config: resolveAiConfig(timeline.ai),
    estimate,
    anchors,
    recentDownloads: listRecentDownloads(12),
  };
}

async function handleApi(req: IncomingMessage, res: ServerResponse, path: string, url: URL) {
  const method = req.method ?? 'GET';

  if (method === 'GET' && path === '/api/overview') {
    sendJson(res, 200, {
      ok: true,
      antigravityBridgeAvailable: Boolean(process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN),
      phase2: {
        templates: MOTION_TEMPLATES.filter((t) => t !== 'custom'),
        themes: MOTION_THEMES,
        transitions: MOTION_TRANSITIONS,
      },
      phase3: {
        providers: AI_PROVIDERS,
        flowTiers: GOOGLE_FLOW_TIERS,
        flowPlans: GOOGLE_FLOW_PLANS,
        veoModels: VEO_API_MODELS,
        klingModels: KLING_API_MODELS,
        subtitleStyles: AI_SUBTITLE_STYLES,
        visualStyles: Object.entries(AI_VISUAL_STYLES).map(([id, v]) => ({ id, label: v.label })),
        flowUrl: GOOGLE_FLOW_URL,
        apiKeysConfigured: {
          gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
          kling: Boolean(process.env.KLING_ACCESS_KEY?.trim() && process.env.KLING_SECRET_KEY?.trim()),
        },
      },
      bgmTracks: listBgm(),
      languages: [
        { id: 'vi', label: 'Tiếng Việt (VI)' },
        { id: 'en', label: 'English (EN)' },
      ],
      voices: ['Minh Đức', 'Trúc Ly', 'Adam bựa', 'Thái Sơn', 'Hải Đăng', 'Ngọc Huyền', 'Vĩnh', 'Bình', 'Ngọc', 'Dung'],
      voicesByLang: {
        vi: ['Minh Đức', 'Trúc Ly', 'Adam bựa', 'Thái Sơn', 'Hải Đăng', 'Ngọc Huyền', 'Vĩnh', 'Bình', 'Ngọc', 'Dung'],
        en: [...ENGLISH_VOICE_LIST],
      },
      episodes: listEpisodes(),
      brief: readJson(BRIEF_PATH),
    });
    return;
  }

  const scriptMatch = /^\/api\/episodes\/([^/]+)\/script$/.exec(path);
  if (method === 'GET' && scriptMatch) {
    const id = scriptMatch[1];
    const data = ID_RE.test(id) ? readJson(resolve(OUTPUT_DIR, id, 'script.json')) : null;
    if (!data) return sendJson(res, 404, { ok: false, error: 'script.json not found' });
    return sendJson(res, 200, data);
  }

  if (method === 'POST' && path === '/api/brief') {
    const brief = await readBody(req);
    saveBrief(brief);
    return sendJson(res, 200, { ok: true, briefPath: 'workspace/STUDIO_BRIEF.json', promptText: buildPrompt(brief) });
  }

  if (method === 'GET' && path === '/api/bgm/search') {
    const q = (url.searchParams.get('q') ?? '').trim();
    if (!q) return sendJson(res, 400, { ok: false, error: 'Nhập từ khoá tìm nhạc nền (ví dụ: lofi chill, corporate piano)' });
    const results = await searchOpenverseCc0Music(q, { limit: 6 });
    return sendJson(res, 200, { ok: true, query: q, results });
  }

  if (method === 'POST' && path === '/api/bgm/download') {
    const body = await readBody(req);
    const dl = await downloadCc0Bgm({
      url: String(body.url ?? ''),
      title: String(body.title ?? 'cc0_track'),
      creator: body.creator ? String(body.creator) : undefined,
      license: body.license ? String(body.license) : undefined,
      sourceUrl: body.sourceUrl ? String(body.sourceUrl) : undefined,
      slug: body.slug ? String(body.slug) : undefined,
    });
    return sendJson(res, 200, { ...dl, bgmTracks: listBgm() });
  }

  if (method === 'POST' && path === '/api/antigravity/start') {
    const brief = await readBody(req);
    saveBrief(brief);
    const promptText = buildPrompt(brief);
    const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
    const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
    if (!addr || !token) {
      return sendJson(res, 200, {
        ok: false,
        fallbackCopy: true,
        promptText,
        reason: 'Studio không chạy bên trong Antigravity nên chưa có địa chỉ kết nối. Đã lưu brief, hãy dán lệnh vào chat.',
      });
    }
    try {
      const body: Record<string, unknown> = {
        title: `${brief.mode === 'auto' ? 'Studio A–Z' : 'Studio'}: ${String(brief.episodeId ?? 'tập mới')}`,
        model: 'pro',
        tags: ['studio-ui'],
        prompt: [{ text: promptText }],
      };
      if (process.env.ANTIGRAVITY_PROJECT_ID) body.projectId = process.env.ANTIGRAVITY_PROJECT_ID;
      const r = await fetch(`http://${addr}/product.v1.ConversationService/CreateConversation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Connect-Protocol-Version': '1',
          'x-antigravity-csrf-token': token,
        },
        body: JSON.stringify(body),
      });
      const text = await r.text();
      if (!r.ok) {
        return sendJson(res, 200, { ok: false, fallbackCopy: true, promptText, reason: `Antigravity trả về HTTP ${r.status}: ${text.slice(0, 200)}` });
      }
      const data = JSON.parse(text) as { conversation?: { id?: string } };
      if (data.conversation?.id) pinnedConversationId = data.conversation.id;
      return sendJson(res, 200, { ok: true, conversationId: data.conversation?.id ?? null, promptText });
    } catch (err) {
      return sendJson(res, 200, { ok: false, fallbackCopy: true, promptText, reason: (err as Error).message });
    }
  }

  const aiStatusMatch = /^\/api\/episodes\/([^/]+)\/ai-status$/.exec(path);
  if (method === 'GET' && aiStatusMatch) {
    const id = aiStatusMatch[1];
    if (!ID_RE.test(id) || !existsSync(resolve(OUTPUT_DIR, id))) {
      return sendJson(res, 404, { ok: false, error: 'Tập không tồn tại' });
    }
    const status = buildAiStatus(id);
    if (!status) return sendJson(res, 400, { ok: false, error: 'Tập này không dùng engine ai-video' });
    return sendJson(res, 200, status);
  }

  const aiConfigMatch = /^\/api\/episodes\/([^/]+)\/ai-config$/.exec(path);
  if (method === 'POST' && aiConfigMatch) {
    const id = aiConfigMatch[1];
    if (!ID_RE.test(id) || !existsSync(resolve(OUTPUT_DIR, id))) {
      return sendJson(res, 404, { ok: false, error: 'Tập không tồn tại' });
    }
    const body = await readBody(req);
    const dir = resolve(OUTPUT_DIR, id);
    const patchAi = (filePath: string) => {
      const doc = readJson<{ ai?: AiVideoConfig }>(filePath);
      if (!doc) return;
      const next: AiVideoConfig = { ...(doc.ai ?? {}) };
      if (typeof body.provider === 'string' && (AI_PROVIDERS as readonly string[]).includes(body.provider)) {
        next.provider = body.provider as AiVideoConfig['provider'];
      }
      if (typeof body.model === 'string') next.model = body.model.trim();
      if (typeof body.flowPlan === 'string' && (GOOGLE_FLOW_PLANS as readonly string[]).includes(body.flowPlan)) {
        next.flowPlan = body.flowPlan as AiVideoConfig['flowPlan'];
      }
      if (typeof body.stylePreset === 'string') next.stylePreset = body.stylePreset;
      if (typeof body.subtitleStyle === 'string' && (AI_SUBTITLE_STYLES as readonly string[]).includes(body.subtitleStyle)) {
        next.subtitleStyle = body.subtitleStyle as AiVideoConfig['subtitleStyle'];
      }
      doc.ai = next;
      writeFileSync(filePath, JSON.stringify(doc, null, 2));
    };
    patchAi(resolve(dir, 'script.json'));
    patchAi(resolve(dir, 'timeline.json'));
    return sendJson(res, 200, { ok: true, aiStatus: buildAiStatus(id) });
  }

  const aiImportDownloadMatch = /^\/api\/episodes\/([^/]+)\/ai-import-download$/.exec(path);
  if (method === 'POST' && aiImportDownloadMatch) {
    const id = aiImportDownloadMatch[1];
    if (!ID_RE.test(id) || !existsSync(resolve(OUTPUT_DIR, id))) {
      return sendJson(res, 404, { ok: false, error: 'Tập không tồn tại' });
    }
    const body = await readBody(req);
    const sceneId = Number(body.sceneId);
    const filename = String(body.filename ?? '').trim();
    if (!Number.isInteger(sceneId) || sceneId <= 0) {
      return sendJson(res, 400, { ok: false, error: 'sceneId không hợp lệ' });
    }
    if (!filename || /[\/\\]/.test(filename) || filename.includes('..')) {
      return sendJson(res, 400, { ok: false, error: 'Tên file Downloads không hợp lệ' });
    }
    const sourcePath = resolve(homedir(), 'Downloads', filename);
    if (!existsSync(sourcePath)) {
      return sendJson(res, 404, { ok: false, error: `Không thấy file trong ~/Downloads: ${filename}` });
    }
    const dir = resolve(OUTPUT_DIR, id);
    const timeline = readJson<Timeline>(resolve(dir, 'timeline.json')) ?? undefined;
    const imported = importFlowClip({ episodeDir: dir, sceneId, sourcePath, timeline });
    return sendJson(res, 200, { ok: true, imported, aiStatus: buildAiStatus(id) });
  }

  const aiUploadMatch = /^\/api\/episodes\/([^/]+)\/ai-upload$/.exec(path);
  if (method === 'POST' && aiUploadMatch) {
    const id = aiUploadMatch[1];
    if (!ID_RE.test(id) || !existsSync(resolve(OUTPUT_DIR, id))) {
      return sendJson(res, 404, { ok: false, error: 'Tập không tồn tại' });
    }
    const sceneId = Number(url.searchParams.get('scene'));
    if (!Number.isInteger(sceneId) || sceneId <= 0) {
      return sendJson(res, 400, { ok: false, error: 'Thiếu tham số ?scene=<id>' });
    }
    const origName = String(req.headers['x-file-name'] ?? 'clip.mp4');
    const rawExt = extname(origName).toLowerCase();
    const safeExt = ['.mp4', '.mov', '.webm'].includes(rawExt) ? rawExt : '.mp4';
    const dir = resolve(OUTPUT_DIR, id);
    const clipsDir = resolve(dir, 'clips');
    mkdirSync(clipsDir, { recursive: true });
    const tmpFile = resolve(clipsDir, `.upload_${Date.now()}${safeExt}`);
    const MAX_UPLOAD = 150 * 1024 * 1024;
    let totalBytes = 0;

    try {
      await new Promise<void>((resWrite, rejWrite) => {
        const ws = createWriteStream(tmpFile);
        ws.on('error', rejWrite);
        ws.on('finish', resWrite);
        req.on('data', (chunk: Buffer) => {
          totalBytes += chunk.length;
          if (totalBytes > MAX_UPLOAD) {
            req.destroy();
            ws.destroy(new Error('File clip vượt quá giới hạn 150MB'));
          }
        });
        req.on('error', (err) => ws.destroy(err));
        req.pipe(ws);
      });
      if (totalBytes === 0) {
        return sendJson(res, 400, { ok: false, error: 'File upload rỗng' });
      }
      const timeline = readJson<Timeline>(resolve(dir, 'timeline.json')) ?? undefined;
      const imported = importFlowClip({ episodeDir: dir, sceneId, sourcePath: tmpFile, timeline });
      return sendJson(res, 200, { ok: true, imported, aiStatus: buildAiStatus(id) });
    } finally {
      try {
        if (existsSync(tmpFile)) unlinkSync(tmpFile);
      } catch {
        // ignore cleanup
      }
    }
  }

  const aiExtractChainsMatch = /^\/api\/episodes\/([^/]+)\/ai-extract-chains$/.exec(path);
  if (method === 'POST' && aiExtractChainsMatch) {
    const id = aiExtractChainsMatch[1];
    if (!ID_RE.test(id) || !existsSync(resolve(OUTPUT_DIR, id))) {
      return sendJson(res, 404, { ok: false, error: 'Tập không tồn tại' });
    }
    const dir = resolve(OUTPUT_DIR, id);
    const timeline = readJson<Timeline>(resolve(dir, 'timeline.json'));
    if (!timeline || timeline.engine !== 'ai-video') {
      return sendJson(res, 400, { ok: false, error: 'Tập chưa có timeline.json Phase 3' });
    }
    const chainResult = extractEpisodeChainFrames(timeline, dir);
    return sendJson(res, 200, { ok: true, ...chainResult, aiStatus: buildAiStatus(id) });
  }

  const aiUploadAnchorMatch = /^\/api\/episodes\/([^/]+)\/ai-upload-anchor$/.exec(path);
  if (method === 'POST' && aiUploadAnchorMatch) {
    const id = aiUploadAnchorMatch[1];
    if (!ID_RE.test(id) || !existsSync(resolve(OUTPUT_DIR, id))) {
      return sendJson(res, 404, { ok: false, error: 'Tập không tồn tại' });
    }
    const anchorId = (url.searchParams.get('anchor') ?? '').trim();
    if (!anchorId || !ID_RE.test(anchorId)) {
      return sendJson(res, 400, { ok: false, error: 'Thiếu tham số ?anchor=<id> hợp lệ' });
    }
    const origName = String(req.headers['x-file-name'] ?? 'anchor.png');
    const rawExt = extname(origName).toLowerCase();
    const safeExt = ['.png', '.jpg', '.jpeg', '.webp'].includes(rawExt) ? rawExt : '.png';
    const dir = resolve(OUTPUT_DIR, id);
    const anchorsDir = resolve(dir, 'anchors');
    mkdirSync(anchorsDir, { recursive: true });
    const relPath = `anchors/${anchorId}${safeExt}`;
    const destFile = resolve(dir, relPath);
    const MAX_IMG = 25 * 1024 * 1024;
    let totalBytes = 0;

    await new Promise<void>((resWrite, rejWrite) => {
      const ws = createWriteStream(destFile);
      ws.on('error', rejWrite);
      ws.on('finish', resWrite);
      req.on('data', (chunk: Buffer) => {
        totalBytes += chunk.length;
        if (totalBytes > MAX_IMG) {
          req.destroy();
          ws.destroy(new Error('Ảnh neo vượt quá 25MB'));
        }
      });
      req.on('error', (err) => ws.destroy(err));
      req.pipe(ws);
    });
    if (totalBytes === 0) {
      if (existsSync(destFile)) unlinkSync(destFile);
      return sendJson(res, 400, { ok: false, error: 'File ảnh rỗng' });
    }

    for (const cfgFile of ['script.json', 'timeline.json']) {
      const p = resolve(dir, cfgFile);
      const doc = readJson<{ ai?: AiVideoConfig }>(p);
      if (doc?.ai?.anchors) {
        const target = doc.ai.anchors.find((a) => a.id === anchorId);
        if (target && defaultAnchorRelPath(target) !== relPath) {
          target.imagePath = relPath;
          writeFileSync(p, JSON.stringify(doc, null, 2));
        }
      }
    }

    return sendJson(res, 200, { ok: true, anchorId, relPath, aiStatus: buildAiStatus(id) });
  }

  if (method === 'POST' && path === '/api/run') {
    const body = await readBody(req);
    const episodeId = String(body.episodeId ?? '');
    const action = String(body.action ?? '') as Action;
    if (!ID_RE.test(episodeId) || !existsSync(resolve(OUTPUT_DIR, episodeId))) {
      return sendJson(res, 400, { ok: false, error: 'Tập không hợp lệ' });
    }
    if (!(ACTIONS as readonly string[]).includes(action)) {
      return sendJson(res, 400, { ok: false, error: 'Hành động không hợp lệ' });
    }
    const running = [...jobs.values()].find((j) => j.status === 'running' && j.episodeId === episodeId);
    if (running) return sendJson(res, 409, { ok: false, error: 'Tập này đang chạy một lệnh khác', jobId: running.id });
    const job = startJob(episodeId, action, {
      confirmPaid: Boolean(body.confirmPaid),
      allowPlaceholder: Boolean(body.allowPlaceholder),
    });
    return sendJson(res, 200, { ok: true, jobId: job.id, command: job.command });
  }

  const jobMatch = /^\/api\/jobs\/([^/]+)$/.exec(path);
  if (method === 'GET' && jobMatch) {
    const job = jobs.get(jobMatch[1]);
    if (!job) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy job' });
    return sendJson(res, 200, { ok: true, job });
  }

  if (method === 'GET' && path === '/api/telemetry/sessions') {
    const sessions = listTelemetrySessions(30);
    return sendJson(res, 200, { ok: true, pinnedId: pinnedConversationId, sessions });
  }

  if (method === 'GET' && path === '/api/telemetry/snapshot') {
    const rawCid = (url.searchParams.get('cid') ?? '').trim();
    const cid = resolveTargetSessionId(rawCid && rawCid !== 'auto' ? rawCid : pinnedConversationId);
    const forceRunning = await probeAntigravityRunState(cid);
    const snapshot = buildSessionSnapshot(cid, [...jobs.values()] as CliJobRef[], { forceRunning });
    return sendJson(res, 200, { ok: true, snapshot });
  }

  if (method === 'GET' && path === '/api/telemetry/stream') {
    const rawCid = (url.searchParams.get('cid') ?? '').trim();
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();

    const getCid = () => resolveTargetSessionId(rawCid && rawCid !== 'auto' ? rawCid : pinnedConversationId);
    let lastRev = '';
    let tickCount = 0;
    let inFlight = false;

    const pushIfChanged = async (force = false) => {
      if (res.writableEnded || inFlight) return;
      inFlight = true;
      try {
        const targetCid = getCid();
        const forceRunning = await probeAntigravityRunState(targetCid);
        const snap = buildSessionSnapshot(targetCid, [...jobs.values()] as CliJobRef[], { forceRunning });
        if (force || snap.revision !== lastRev) {
          lastRev = snap.revision;
          res.write(`event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`);
        } else if (tickCount % 30 === 0) {
          res.write(': ping\n\n');
        }
        tickCount += 1;
      } finally {
        inFlight = false;
      }
    };

    void pushIfChanged(true);
    const timer = setInterval(() => void pushIfChanged(false), 500);
    req.on('close', () => clearInterval(timer));
    return;
  }

  sendJson(res, 404, { ok: false, error: 'Unknown API route' });
}

const port = Number(getFlag('--port') ?? process.env.STUDIO_PORT ?? 3333);

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const path = url.pathname;

  if (path.startsWith('/api/')) {
    handleApi(req, res, path, url).catch((err) => {
      sendJson(res, 500, { ok: false, error: (err as Error).message });
    });
    return;
  }

  if (path === '/favicon.ico') {
    res.writeHead(204);
    res.end();
    return;
  }

  let target: string | null = null;
  if (path === '/' || path === '/index.html' || path === '/monitor' || path === '/monitor.html') {
    target = resolve(STUDIO_DIR, 'index.html');
  } else if (path === '/styles.css' || path === '/app.js' || path === '/agent_graph.js' || path === '/i18n.js') {
    target = resolve(STUDIO_DIR, path.slice(1));
  } else if (path.startsWith('/motion/')) target = safeJoin(MOTION_DIR, path.slice('/motion/'.length));
  else if (path.startsWith('/compositions/')) target = safeJoin(resolve(MOTION_DIR, 'compositions'), path.slice('/compositions/'.length));
  else if (path.startsWith('/media/output/')) target = safeJoin(OUTPUT_DIR, path.slice('/media/output/'.length));
  else if (path.startsWith('/media/bgm/')) target = safeJoin(BGM_DIR, path.slice('/media/bgm/'.length));

  if (!target) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  serveFile(req, res, target);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Studio đang chạy: http://127.0.0.1:${port}`);
});
