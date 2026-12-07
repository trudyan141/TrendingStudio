import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  cpSync,
  createReadStream,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { homedir } from 'node:os';
import { createRequire } from 'node:module';
import { extname, resolve, sep } from 'node:path';
import {
  buildAntigravityEngineAddendum,
  getEngineContract,
  listEngineContracts,
  resolveExecutionRoute,
} from '../core/llm/engine_contracts.js';
import { resolveVisualStyleProfile } from '../core/llm/visual_style_prompts.js';
import { STORY_MODES, STORY_STYLES } from '../core/threejs/story_styles.js';
import {
  paintThreeDAssetsOneThread,
  repairEpisodeBrokenAlphaAssets,
  runPaperCutProcessor,
  syncPlanAssetsToScriptAndDeck,
  verifyPngAlphaQuality,
} from '../core/threejs/asset_painter.js';
import {
  CHAR_VAULT_ROOT,
  getBuiltinCharCatalog,
  getCharVaultAbsPath,
  getCharVaultEntry,
  incrementVaultUsage,
  loadCharVaultIndex,
  sanitizeVaultId,
  saveImageAssetToVault,
} from '../core/threejs/character_vault.js';
import type { CastSpecies, CompiledWorldPlan } from '../core/threejs/types.js';
import { designVectorCastWithGeminiWeb, regenerateCharacterSheet } from '../core/threejs/vector_char_designer.js';
import { generateShadiaoAsset } from '../core/shadiao/asset_generator.js';
import {
  analyzeVfxEditIntent,
  applyCastingDeckToScript,
  resolveEpisodeAssetsAsync,
  searchVaultSemantic,
} from '../core/shadiao/asset_resolver.js';
import type { ShadiaoVfxCode } from '../core/shadiao/types.js';
import { BEAR_FACE_CATALOG } from '../core/shadiao/bear_face_catalog.js';
import { indexAllVaultAssets } from '../core/shadiao/index_vault_assets.js';
import { extractComicPagesText } from '../core/shadiao/comic_ocr.js';
import { buildSeriesCompilation } from '../core/shadiao/compilation_builder.js';
import { lintShadiaoScript } from '../core/shadiao/consistency_linter.js';
import { convertDialogueTextToDslZeroToken, distillNovelText } from '../core/shadiao/dsl_parser.js';
import { compileShadiaoDslToScript, type CompiledShadiaoScript } from '../core/shadiao/local_director.js';
import {
  appendEpisodeToStudioMemory,
  buildShadiaoBatchInlinePrompt,
  buildShadiaoCompactInlinePack,
  buildShadiaoWriterPack,
  compileDslFromDisk,
} from '../core/shadiao/writer_pack.js';
import {
  buildSelectiveSeriesPromptBlock,
  commitEpisodeToSeriesBible,
  createOrLoadSeriesBible,
  evolveSeriesCharacterCostume,
  listSeriesBibles,
  listSeriesSnapshots,
  readSeriesBible,
  rollbackSeriesSnapshot,
  updateSeriesCastEntry,
  upsertSeriesThread,
} from '../core/shadiao/series_store.js';
import {
  SHADIAO_ASPECT_RATIOS,
  SHADIAO_FACE_STYLES,
  SHADIAO_GENRES,
  type CastingDeckManifest,
  type ShadiaoAspectRatio,
  type ShadiaoFaceStyle,
  type ShadiaoGenre,
  type VaultAssetCategory,
} from '../core/shadiao/types.js';
import { listVaultAssets, saveAssetToVault, VAULT_DIR } from '../core/shadiao/vault_store.js';
import { listVideoVersions, renameVideoVersion } from '../core/media/video_versions.js';
import { queueManager } from '../core/queue/scheduler.js';
import type { EnqueueRequest, QueueJob, QueueJobKind, QueueSettings } from '../core/queue/types.js';
import {
  BGM_CATEGORIES,
  BGM_LICENSE_TYPES,
  downloadCc0Bgm,
  ensureBgmForTopic,
  listBgmCatalog,
  saveUploadedBgm,
  searchOpenverseCc0Music,
  type BgmCategoryId,
  type BgmLicenseTypeId,
} from '../core/audio/bgm_fetch.js';
import {
  deleteCustomVoice,
  readCustomVoicesMeta,
  upsertCustomVoiceMeta,
  VOICE_YPP_TAGS,
  type VoiceYppTag,
} from '../core/tts/custom_voices.js';
import { ENGLISH_VOICE_LIST, synthesizeWithCache } from '../core/tts/edge-tts.js';
import { postProcessVoiceAudio, resolveVoiceFormantAndPitch } from '../core/tts/formant_runner.js';
import { getGeminiTtsQuotaSnapshot, synthesizeWithGeminiTtsCache } from '../core/tts/gemini-tts.js';
import { synthesizeWithVieNeuCache } from '../core/tts/vieneu-tts.js';
import {
  GEMINI_VOICES,
  getVoiceFxFilter,
  listGeminiVoicesCatalog,
  listVoiceCatalog,
  recommendStyleForTopic,
  recommendVoiceForTopic,
  resolveVoiceYppInfo,
  VOICE_FX_PRESETS,
  VOICE_STYLE_PRESETS,
} from '../core/tts/voice_catalog.js';
import { estimateEpisodeCost } from '../engines/ai-video/cost.js';
import { defaultAnchorRelPath, extractEpisodeChainFrames, inspectEpisodeAnchors } from '../engines/ai-video/anchors.js';
import { automateGoogleFlowEpisode, isFlowAutomationBusy, readFlowState } from '../engines/ai-video/flow_browser.js';
import { exportGoogleFlowPack, importFlowClip, listRecentDownloads } from '../engines/ai-video/providers/google_flow.js';
import {
  AI_CONTINUITY_MODES,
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
  deleteCustomFormat,
  exportFormatsBackup,
  importFormatsBackup,
  listAllFormats,
  saveCustomFormat,
  type SaveFormatInput,
} from '../core/formats/registry.js';
import { PROVIDER_CATALOG } from '../core/trends/providers/registry.js';
import { REGION_CATALOG } from '../core/trends/regions.js';
import { deleteCustomNiche, listAllNiches, saveCustomNiche } from '../core/trends/niches.js';
import { discoverNicheIdeas, scoreNicheOpportunity } from '../core/trends/niche_explorer.js';
import {
  analyzeDnaViaGemini,
  buildDnaAnalysisPrompt,
  clearTrendCache,
  getTrendCacheStats,
  inspectTrendUrl,
  listTrendsFromCache,
  loadMoreTrends,
  readInspectedData,
  readTopicSummaryCache,
  runDirectGeminiVisionAudit,
  summarizeTopicViaGemini,
  readTrendSettings,
  sanitizeItemId,
  saveTrendSettings,
  scanTrends,
} from '../core/trends/radar.js';
import type { PlatformId, TrendScanFilter } from '../core/trends/types.js';
import {
  getGeminiWebStatus,
  openGeminiWebLogin,
  sendToGeminiWeb,
  testGeminiWebConnection,
  verifyGeminiWebLogin,
} from '../core/llm/gemini_web.js';
import {
  analyzeDnaViaGeminiWeb,
  auditDubTranslationViaGeminiWeb,
  blindQaViaGeminiWeb,
  buildShadiaoAssetsStep,
  createEpisodeViaGeminiWeb,
  runThreeJsBuildAssets,
  runThreeJsStillsAndAestheticQa,
  shortenDubSegmentsViaGeminiWeb,
  summarizeTopicViaGeminiWeb,
  translateDubViaGeminiWeb,
  visionAuditViaGeminiWeb,
} from '../core/llm/orchestrator.js';
import { listAllSetKits } from '../core/threejs/set_kit_store.js';
import {
  applyOfficialLyrics,
  auditDubProjectStatic,
  buildTranslatePrompt,
  checkDubProject,
  createFreshDubVersion,
  dubDirFor,
  dubIdFor,
  dubItemIdOf,
  ensureMusicBeats,
  extractDub,
  readDub,
  resolveDubInspectedItemId,
  saveDubProject,
} from '../core/dub/dub_store.js';
import { searchLrcLib } from '../core/dub/lrclib.js';
import { buildEnhancedAss } from '../core/subtitles/ass_generator.js';
import { listSubtitleFonts, resolveFontFilePath } from '../core/subtitles/fonts.js';
import {
  buildConversationalEditPrompt,
  buildFullThumbnailPrompt,
  executeThumbnailAiVersion,
  remasterThumbnailWithNanoBanana,
  type RemasterProvider,
  type RemasterStyleMode,
} from '../core/thumbnail/ai_image.js';
import { lintThumbnailCtr } from '../core/thumbnail/ctr_linter.js';
import { extractCompactVideoContext, suggestThumbnailBets } from '../core/thumbnail/director.js';
import {
  deleteSavedThumbnail,
  deleteThumbnailVersion,
  grabVideoFrameAt,
  listSavedThumbnails,
  listThumbnailVersions,
  mineVideoCandidates,
  readSavedProjectState,
  resolveOrBuildClipGrid,
  runLocalInpaint,
  runSubjectCutout,
  saveExportedThumbnail,
  saveUploadedFrame,
  scanAntigravityDroppedVersions,
  thumbnailsDirFor,
  toggleStarThumbnailVersion,
} from '../core/thumbnail/store.js';
import {
  PLATFORM_PRESETS,
  THUMBNAIL_LANGUAGES,
  type FrameCandidate,
  type ThumbnailArchetypeId,
  type ThumbnailColorPresetId,
  type ThumbnailLanguage,
  type ThumbnailLayerState,
  type ThumbnailPlatformId,
  type ThumbnailTextMode,
} from '../core/thumbnail/types.js';
import {
  DEFAULT_SONG_SUBTITLE_STYLE,
  DEFAULT_SUBTITLE_STYLE,
  LYRIC_EFFECT_PRESETS,
  SUBTITLE_STYLE_PRESETS,
} from '../core/subtitles/styles.js';
import type { DubMusicAnalysis, DubProject } from '../engines/postprocess/dub_pipeline.js';
import {
  buildRecapAgentPrompt,
  cancelRecapTask,
  checkRecapProject,
  createFreshRecapVersion,
  extractRecap,
  readRecap,
  recapDirFor,
  recapIdFor,
  recapItemIdOf,
  saveRecapProject,
} from '../core/recap/recap_store.js';
import { generateRecapScript, polishRecapScript } from '../core/recap/recap_director.js';
import { resolveRecapBeatsAndLint } from '../core/recap/recap_matcher.js';
import type { RecapProject } from '../core/recap/types.js';
import {
  buildSessionSnapshot,
  listTelemetrySessions,
  probeAntigravityRunState,
  resolveTargetSessionId,
  type CliJobRef,
} from './telemetry.js';

const ROOT = resolve('.');
const TTS_CACHE_DIR = resolve(ROOT, 'workspace/.cache/tts');
const requireForServer = createRequire(import.meta.url);
const ffmpegServerPath = requireForServer('ffmpeg-static') as string;
const STUDIO_DIR = resolve(ROOT, 'studio');
const MOTION_DIR = resolve(ROOT, 'engines/hyperframes-remotion');
const OUTPUT_DIR = resolve(ROOT, 'workspace/output');
const RECAP_DIR = resolve(ROOT, 'workspace/recap');
const DUB_DIR = resolve(ROOT, 'workspace/dub');
const TRENDS_DIR = resolve(ROOT, 'workspace/trends');
const BGM_DIR = resolve(ROOT, 'workspace/assets/bgm');
const BRIEF_PATH = resolve(ROOT, 'workspace/STUDIO_BRIEF.json');
const TRANSLATION_CACHE_PATH = resolve(TRENDS_DIR, 'translation_cache.json');

function detectSourceLang(text: string): string {
  if (/[\u3040-\u30ff]/.test(text)) return 'ja';
  if (/[\uac00-\ud7af]/.test(text)) return 'ko';
  if (/[\u4e00-\u9fff]/.test(text)) return 'zh-CN';
  if (/[\u1000-\u109f]/.test(text)) return 'my';
  if (/[\u0e00-\u0e7f]/.test(text)) return 'th';
  if (/[\u0600-\u06ff]/.test(text)) return 'ar';
  if (/[\u0400-\u04ff]/.test(text)) return 'ru';
  if (/[ăâđêôơưàáạảãằắặẳẵầấậẩẫèéẹẻẽềếệểễìíịỉĩòóọỏõồốộổỗờớợởỡùúụủũừứựửữỳýỵỷỹ]/i.test(text)) return 'vi';
  return 'en';
}

function readTranslationCache(): Record<string, string> {
  if (!existsSync(TRANSLATION_CACHE_PATH)) return {};
  try {
    return JSON.parse(readFileSync(TRANSLATION_CACHE_PATH, 'utf8')) as Record<string, string>;
  } catch {
    return {};
  }
}

async function translateTextCached(rawText: string, targetLang: 'vi' | 'en'): Promise<{ translated: string; srcLang: string; sameLang: boolean }> {
  const text = rawText.trim().slice(0, 480);
  if (!text) return { translated: '', srcLang: targetLang, sameLang: true };
  const srcLang = detectSourceLang(text);
  if (srcLang === targetLang) return { translated: text, srcLang, sameLang: true };

  const cacheKey = `${targetLang}:${srcLang}:${text}`;
  const cache = readTranslationCache();
  if (cache[cacheKey]) {
    return { translated: cache[cacheKey], srcLang, sameLang: false };
  }

  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=${encodeURIComponent(`${srcLang}|${targetLang}`)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(5500) });
    if (r.ok) {
      const j = (await r.json()) as { responseData?: { translatedText?: string }; responseStatus?: number };
      const out = String(j.responseData?.translatedText ?? '').trim();
      if (out && !/MYMEMORY WARNING/i.test(out)) {
        mkdirSync(TRENDS_DIR, { recursive: true });
        cache[cacheKey] = out;
        writeFileSync(TRANSLATION_CACHE_PATH, JSON.stringify(cache, null, 2));
        return { translated: out, srcLang, sameLang: false };
      }
    }
  } catch {
    // graceful fallback to original text
  }
  return { translated: text, srcLang, sameLang: true };
}

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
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
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.ass': 'text/plain; charset=utf-8',
};

const ID_RE = /^[a-zA-Z0-9_-]+$/;
const ACTIONS = ['validate', 'audio:preview', 'sheet', 'dry-run', 'stills', 'render', 'master', 'remux:check', 'remux'] as const;
type Action = (typeof ACTIONS)[number];
type JobAction = Action | 'trends:scan' | 'trends:inspect';

interface Job {
  id: string;
  episodeId: string;
  action: JobAction;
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

/**
 * Mirror QueueManager live updates to legacy `opId` pollers (Dub/Recap inline UI) when linked.
 */
const opIdToQueueJob = new Map<string, { opId: string; kind: string }>();
queueManager.on('snapshot', () => {
  for (const [qJobId, meta] of opIdToQueueJob.entries()) {
    const qj = queueManager.getJob(qJobId);
    if (!qj) {
      opIdToQueueJob.delete(qJobId);
      continue;
    }
    if (qj.status === 'done') {
      setProgress(meta.opId, meta.kind, 100, qj.detail || 'Hoàn tất!', 'done');
      opIdToQueueJob.delete(qJobId);
    } else if (qj.status === 'failed' || qj.status === 'stopped' || qj.status === 'interrupted') {
      setProgress(meta.opId, meta.kind, 100, qj.error || qj.detail || 'Đã dừng', 'error');
      opIdToQueueJob.delete(qJobId);
    } else {
      setProgress(meta.opId, meta.kind, qj.overallPct, qj.detail || 'Đang xử lý…', 'running');
    }
  }
});

// Register cooperative in-process executors with QueueManager
queueManager.registerCallback('create_gemini_web_author', async ({ job, signal, onProgress, appendLog }) => {
  const brief = (job.payload?.brief && typeof job.payload.brief === 'object'
    ? job.payload.brief
    : job.payload) as Record<string, unknown>;
  const enhanced = job.payload?.enhanced !== false;
  const hasSeparateAudioStep = job.steps.some((s) => s.id === 'shadiao_audio' || s.id === 'threejs_audio');
  const autoPipeline = hasSeparateAudioStep ? false : job.payload?.autoPipeline !== false;
  const guidedSteps = job.payload?.guidedSteps !== false;
  onProgress(4, `Đang khởi chạy Gemini Web${enhanced ? ' (Enhanced)' : ''} tạo tập ${job.episodeId}…`);
  if (signal.aborted) throw new Error('USER_STOPPED');
  const res = await createEpisodeViaGeminiWeb(brief, {
    autoPipeline,
    guidedSteps,
    enhanced,
    onProgress: (p, m) => {
      if (!signal.aborted) {
        onProgress(p, m);
        appendLog(`[gemini-web] ${p}% ${m}\n`);
      }
    },
  });
  if (signal.aborted) throw new Error('USER_STOPPED');
  if (!res.ok) throw new Error(res.error || 'Gemini Web tạo tập thất bại');
  appendLog(`[gemini-web] OK script=${res.scriptPath}${res.worldPath ? ` world=${res.worldPath}` : ''}\n`);
});

queueManager.registerCallback('shadiao_compile_only', async ({ job, signal, onProgress, appendLog }) => {
  onProgress(20, `Đang biên dịch story.dsl -> script.json (0 token) cho ${job.episodeId}…`);
  if (signal.aborted) throw new Error('USER_STOPPED');
  const brief = (job.payload?.brief && typeof job.payload.brief === 'object' ? job.payload.brief : {}) as Record<string, unknown>;
  const comp = await compileDslFromDisk(job.episodeId, brief);
  appendLog(`[shadiao:compile] scenes=${comp.scenes} lintIssues=${comp.lintIssues.length}\n`);
  if (comp.lintIssues.length > 0) {
    appendLog(`[shadiao:lint] ${comp.lintIssues.join(' | ')}\n`);
  }
  onProgress(100, `Đã biên dịch ${comp.scenes} cảnh (0 token) cho ${job.episodeId}!`);
});

queueManager.registerCallback('threejs_build_assets', async ({ job, signal, onProgress, appendLog }) => {
  onProgress(5, `Đang vẽ Nhân vật Paper-Cut 2.5D, Cutout & Biển hiệu 1-Thread cho ${job.episodeId}…`);
  if (signal.aborted) throw new Error('USER_STOPPED');
  const res = await runThreeJsBuildAssets(job.episodeId, (p, m) => {
    if (!signal.aborted) {
      onProgress(p, m);
      appendLog(`[threejs-assets] ${p}% ${m}\n`);
    }
  });
  if (signal.aborted) throw new Error('USER_STOPPED');
  appendLog(`[threejs-assets] ${res.summary}\n`);
  if (!res.ok) throw new Error(res.summary || 'Vẽ asset 2.5D thất bại');
});

queueManager.registerCallback('threejs_stills_and_qa', async ({ job, signal, onProgress, appendLog }) => {
  onProgress(5, `Đang chụp Stills QA 3D v5 & kiểm tra QA cho ${job.episodeId}…`);
  if (signal.aborted) throw new Error('USER_STOPPED');
  const enhanced = job.payload?.enhanced !== false && getGeminiWebStatus().loggedIn;
  const payloadAuto = (job.payload?.autoMilestones as Record<string, boolean> | undefined) ?? {};
  const settingsAuto = queueManager.getSnapshot().settings.autoMilestones ?? {};
  const autoFixQa = Boolean(payloadAuto.qaFix ?? settingsAuto.qaFix ?? false);
  const res = await runThreeJsStillsAndAestheticQa(job.episodeId, {
    enhanced,
    autoFixQa,
    maxRounds: autoFixQa ? 2 : 1,
    onProgress: (p, m) => {
      if (!signal.aborted) {
        onProgress(p, m);
        appendLog(`[threejs-qa] ${p}% ${m}\n`);
      }
    },
  });
  if (signal.aborted) throw new Error('USER_STOPPED');
  appendLog(`[threejs-qa] verdict=${res.verdict} rounds=${res.roundsRun} autoFixQa=${autoFixQa} ${res.summary}\n`);
});

queueManager.registerCallback('shadiao_build_assets', async ({ job, signal, onProgress, appendLog }) => {
  onProgress(5, `Đang chuẩn bị Nhân vật & Bối cảnh theo luồng Story Bible cho tập ${job.episodeId}…`);
  if (signal.aborted) throw new Error('USER_STOPPED');
  const skipStills = job.steps.some((s) => s.id === 'shadiao_stills');
  const res = await buildShadiaoAssetsStep(
    job.episodeId,
    (p, m) => {
      if (!signal.aborted) {
        onProgress(p, m);
        appendLog(`[shadiao-assets] ${p}% ${m}\n`);
      }
    },
    { skipStills },
  );
  if (signal.aborted) throw new Error('USER_STOPPED');
  appendLog(`[shadiao-assets] ${res.summary}\n`);
  if (!res.ok) {
    throw new Error(res.error || res.summary || 'Tạo ảnh AI cho Nhân vật & Bối cảnh thất bại');
  }
});

queueManager.registerCallback('shadiao_stills_and_qa', async ({ job, signal, onProgress, appendLog }) => {
  const tlRel = `workspace/output/${job.episodeId}/timeline.json`;
  const scriptRel = `workspace/output/${job.episodeId}/script.json`;
  if (!existsSync(resolve(ROOT, tlRel))) {
    onProgress(10, `Đang đồng bộ timeline.json trước khi chụp Stills QA…`);
    await runNpmStepAsync(['run', 'audio:preview', '--', '--script', scriptRel], signal, appendLog);
  }
  if (signal.aborted) throw new Error('USER_STOPPED');
  onProgress(22, `Đang chụp Stills QA 2.5D & chạy kiểm định 0-Token…`);
  const stRes = await runNpmStepAsync(['run', 'render:shadiao', '--', '--timeline', tlRel, '--stills-only'], signal, appendLog);
  if (signal.aborted) throw new Error('USER_STOPPED');
  if (stRes.code !== 0) {
    throw new Error(`Chụp Stills QA thất bại (exit ${stRes.code}): ${stRes.output.slice(-300)}`);
  }
  const metricsPath = resolve(OUTPUT_DIR, job.episodeId, 'qa_metrics.json');
  if (existsSync(metricsPath)) {
    const metrics = readJson<{ verdict?: string; warnings?: number }>(metricsPath);
    appendLog(`[qa:0-token] verdict=${metrics?.verdict ?? 'unknown'} warnings=${metrics?.warnings ?? 0}\n`);
  }
  if (getGeminiWebStatus().loggedIn) {
    onProgress(60, `Đang chạy Vision QA qua Gemini Web (0 AGY token)…`);
    try {
      const qaOut = await blindQaViaGeminiWeb(job.episodeId, (p, m) => {
        if (!signal.aborted) onProgress(60 + Math.round(p * 0.38), m);
      });
      if (qaOut.ok && qaOut.qa) {
        appendLog(`[vision-qa:gemini_web] verdict=${qaOut.qa.verdict} summary=${qaOut.qa.summary}\n`);
      }
    } catch (err) {
      appendLog(`[vision-qa] Bỏ qua lỗi phụ Gemini Web QA: ${(err as Error).message}\n`);
    }
  } else {
    appendLog(`[vision-qa] Gemini Web chưa đăng nhập — dùng kết quả 0-Token qa_metrics.json.\n`);
  }
  onProgress(100, `Đã hoàn tất Stills QA & kiểm định cho ${job.episodeId}!`);
});

function runNpmStepAsync(
  args: string[],
  signal: AbortSignal,
  appendLog: (txt: string) => void,
): Promise<{ code: number; output: string }> {
  return new Promise((resolvePromise, rejectPromise) => {
    const child = spawn('./scripts/env_node.sh', ['npm', ...args], { cwd: ROOT, env: process.env });
    let out = '';
    const onAbort = () => {
      try {
        child.kill('SIGTERM');
      } catch { /* ignore */ }
    };
    signal.addEventListener('abort', onAbort, { once: true });
    child.stdout?.on('data', (d) => {
      const s = String(d);
      out = (out + s).slice(-6000);
      appendLog(s);
    });
    child.stderr?.on('data', (d) => {
      const s = String(d);
      out = (out + s).slice(-6000);
      appendLog(s);
    });
    child.on('error', (err) => {
      signal.removeEventListener('abort', onAbort);
      rejectPromise(err);
    });
    child.on('close', (code) => {
      signal.removeEventListener('abort', onAbort);
      resolvePromise({ code: code ?? 1, output: out });
    });
  });
}

queueManager.registerCallback('shadiao_compile_and_audio', async ({ job, signal, onProgress, appendLog }) => {
  onProgress(15, `Đang biên dịch story.dsl -> script.json (0 token) cho ${job.episodeId}…`);
  const brief = (job.payload?.brief && typeof job.payload.brief === 'object' ? job.payload.brief : {}) as Record<string, unknown>;
  const comp = await compileDslFromDisk(job.episodeId, brief);
  appendLog(`[shadiao:compile] scenes=${comp.scenes} lintIssues=${comp.lintIssues.length}\n`);
  if (comp.lintIssues.length > 0) {
    appendLog(`[shadiao:lint] ${comp.lintIssues.join(' | ')}\n`);
  }
  if (signal.aborted) throw new Error('USER_STOPPED');
  onProgress(45, `Đang chạy Audio Gate (VieNeu-TTS + -14 LUFS) cho ${job.episodeId}…`);
  const audioRes = await runNpmStepAsync(
    ['run', 'audio:preview', '--', '--script', `workspace/output/${job.episodeId}/script.json`],
    signal,
    appendLog,
  );
  if (signal.aborted) throw new Error('USER_STOPPED');
  if (audioRes.code !== 0) {
    throw new Error(`Audio Gate lỗi (exit ${audioRes.code}): ${audioRes.output.slice(-300)}`);
  }
  onProgress(100, `Đã xong compile + audio (-14 LUFS) cho ${job.episodeId}!`);
});

queueManager.registerCallback('vision_qa_zero_agy', async ({ job, signal, onProgress, appendLog }) => {
  onProgress(15, `Đang kiểm tra 0-Token QA Gate cho ${job.episodeId}…`);
  const epDir = resolve(OUTPUT_DIR, job.episodeId);
  const metricsPath = resolve(epDir, 'qa_metrics.json');
  if (existsSync(metricsPath)) {
    const metrics = readJson<{ verdict?: string; warnings?: number }>(metricsPath);
    appendLog(`[qa:0-token] verdict=${metrics?.verdict ?? 'unknown'} warnings=${metrics?.warnings ?? 0}\n`);
  }
  if (signal.aborted) throw new Error('USER_STOPPED');
  if (getGeminiWebStatus().loggedIn) {
    onProgress(45, `Đang chạy Blind Vision QA qua Gemini Web (0 AGY token)…`);
    try {
      const qaOut = await blindQaViaGeminiWeb(job.episodeId, (p, m) => {
        if (!signal.aborted) onProgress(45 + Math.round(p * 0.5), m);
      });
      if (qaOut.ok && qaOut.qa) {
        appendLog(`[vision-qa:gemini_web] verdict=${qaOut.qa.verdict} summary=${qaOut.qa.summary}\n`);
      }
    } catch (err) {
      appendLog(`[vision-qa] Bỏ qua lỗi phụ Gemini Web QA: ${(err as Error).message}\n`);
    }
  } else {
    appendLog(`[vision-qa] Gemini Web chưa đăng nhập — dùng kết quả 0-Token qa_metrics.json.\n`);
  }
  onProgress(100, `Đã hoàn tất QA 0-Token cho ${job.episodeId}`);
});

queueManager.registerCallback('master_and_memory', async ({ job, signal, onProgress, appendLog }) => {
  onProgress(20, `Đang Master âm thanh -14 LUFS & xuất final.mp4 cho ${job.episodeId}…`);
  const mRes = await runNpmStepAsync(['run', 'master', '--', '--dir', `workspace/output/${job.episodeId}`], signal, appendLog);
  if (signal.aborted) throw new Error('USER_STOPPED');
  if (mRes.code !== 0) {
    throw new Error(`Master thất bại (exit ${mRes.code}): ${mRes.output.slice(-300)}`);
  }
  const updated = appendEpisodeToStudioMemory(job.episodeId);
  appendLog(`[studio-memory] ${updated ? 'Đã tự cập nhật 1 dòng vào STUDIO_MEMORY.md (0 token)' : 'Đã có sẵn trong STUDIO_MEMORY.md'}\n`);
  onProgress(100, `Hoàn tất final.mp4 & STUDIO_MEMORY.md cho ${job.episodeId}!`);
});

queueManager.registerCallback('dub_extract', async ({ job, signal, onProgress, appendLog }) => {
  const p = job.payload ?? {};
  const itemId = sanitizeItemId(String(p.itemId ?? job.episodeId.replace(/^dub_/, '')));
  if (signal.aborted) throw new Error('USER_STOPPED');
  const out = await extractDub({
    itemId,
    url: typeof p.url === 'string' ? p.url : undefined,
    separate: p.separate === true,
    ocr: p.ocr !== false,
    asrModel: typeof p.asrModel === 'string' ? p.asrModel : 'large-v3-turbo',
    sourceLang: typeof p.sourceLang === 'string' ? p.sourceLang : 'auto',
    targetLang: typeof p.targetLang === 'string' ? p.targetLang : undefined,
    onProgress: (pct, msg) => {
      if (!signal.aborted) {
        onProgress(pct, msg);
        appendLog(`[dub-extract] ${pct}% ${msg}\n`);
      }
    },
  });
  appendLog(`[dub-extract] OK segments=${out.project.segments.length}\n`);
});

queueManager.registerCallback('recap_extract', async ({ job, signal, onProgress, appendLog }) => {
  const p = job.payload ?? {};
  const itemId = sanitizeItemId(String(p.itemId ?? job.episodeId.replace(/^recap_/, '')));
  const onAbort = () => {
    try { cancelRecapTask(itemId); } catch {}
  };
  signal.addEventListener('abort', onAbort, { once: true });
  try {
    if (signal.aborted) throw new Error('USER_STOPPED');
    const targetLang = p.targetLang === 'en' ? 'en' : 'vi';
    const out = await extractRecap({
      itemId,
      url: typeof p.url === 'string' ? p.url : undefined,
      translatedTitle: typeof p.translatedTitle === 'string' ? p.translatedTitle : undefined,
      sourceLang: typeof p.sourceLang === 'string' ? p.sourceLang : 'auto',
      targetLang,
      force: p.force === true,
      onProgress: (pct, msg) => {
        if (!signal.aborted) {
          onProgress(pct, msg);
          appendLog(`[recap-extract] ${pct}% ${msg}\n`);
        }
      },
    });
    if (!signal.aborted && !out.project.translatedTitle && out.project.sourceTitle) {
      const tr = await translateTextCached(out.project.sourceTitle, targetLang);
      if (!tr.sameLang && tr.translated && tr.translated !== out.project.sourceTitle) {
        saveRecapProject(itemId, {
          translatedTitle: tr.translated,
          hookTitle: out.project.hookTitle || tr.translated,
        });
      }
    }
    appendLog(`[recap-extract] OK recapId=${recapIdFor(itemId)}\n`);
  } finally {
    signal.removeEventListener('abort', onAbort);
  }
});

queueManager.registerCallback('ai_flow', async ({ job, signal, onProgress, appendLog }) => {
  const p = job.payload ?? {};
  const dir = resolve(OUTPUT_DIR, job.episodeId);
  if (signal.aborted) throw new Error('USER_STOPPED');
  const result = await automateGoogleFlowEpisode({
    episodeId: job.episodeId,
    episodeDir: dir,
    sceneIds: Array.isArray(p.sceneIds) ? (p.sceneIds as number[]) : undefined,
    syncOnly: Boolean(p.syncOnly),
    onProgress: (pct, msg) => {
      if (!signal.aborted) {
        onProgress(pct, msg);
        appendLog(`[flow] ${pct}% ${msg}\n`);
      }
    },
  });
  appendLog(`[flow] ${result.message}\n`);
  if (!result.ok) throw new Error(result.message || 'Google Flow automation thất bại');
});

interface LiveProgressEntry {
  id: string;
  kind: string;
  pct: number;
  message: string;
  status: 'running' | 'done' | 'error';
  startedAt: number;
  updatedAt: number;
  meta?: Record<string, unknown>;
}
const liveProgress = new Map<string, LiveProgressEntry>();

function setProgress(
  id: string,
  kind: string,
  pct: number,
  message: string,
  status: 'running' | 'done' | 'error',
  meta?: Record<string, unknown>,
): void {
  const now = Date.now();
  const prev = liveProgress.get(id);
  liveProgress.set(id, {
    id,
    kind,
    pct: Math.max(0, Math.min(100, Math.round(pct))),
    message,
    status,
    startedAt: prev?.startedAt ?? now,
    updatedAt: now,
    meta: meta ? { ...(prev?.meta ?? {}), ...meta } : prev?.meta,
  });
  for (const [k, v] of liveProgress.entries()) {
    if (now - v.updatedAt > 5 * 60_000) liveProgress.delete(k);
  }
}

function recordCliJob(episodeId: string, action: JobAction, command: string): Job {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  const job: Job = {
    id,
    episodeId,
    action,
    command,
    status: 'running',
    exitCode: null,
    startedAt: Date.now(),
    finishedAt: null,
    output: '',
  };
  jobs.set(id, job);
  return job;
}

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
  const ext = extname(filePath).toLowerCase();
  const type = MIME[ext] ?? 'application/octet-stream';
  const range = req.headers.range;
  const cacheControl =
    ext === '.html' || ext === '.js' || ext === '.css'
      ? 'no-store, no-cache, must-revalidate'
      : 'no-cache';
  const baseHeaders = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Cache-Control': cacheControl };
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

async function readBody(req: IncomingMessage, maxBytes = 5 * 1024 * 1024): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const c of req) {
    const b = c as Buffer;
    total += b.length;
    if (total > maxBytes) throw new Error('Body too large');
    chunks.push(b);
  }
  if (!chunks.length) return {};
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
}

function dubVoiceCatalog() {
  return {
    vi: [
      ...['Minh Đức', 'Hải Đăng', 'Thái Sơn', 'Quang Sơn', 'Adam bựa', 'Thiền Tâm Đức'].map((id) => ({ engine: 'vieneu', id, label: `${id} (nam)` })),
      ...['Ngọc Huyền', 'Trúc Ly', 'Thùy Dung', 'Ngọc Trân'].map((id) => ({ engine: 'vieneu', id, label: `${id} (nữ)` })),
      { engine: 'edge', id: 'vi-VN-NamMinhNeural', label: 'Edge NamMinh (nam)' },
      { engine: 'edge', id: 'vi-VN-HoaiMyNeural', label: 'Edge HoaiMy (nữ)' },
    ],
    en: ENGLISH_VOICE_LIST.map((id) => ({ engine: 'edge', id, label: id.replace(/^en-/, '').replace('Neural', '') })),
  };
}

interface EpisodeComplianceItem {
  area: 'video' | 'voice' | 'bgm' | 'audio' | 'qa';
  status: 'ok' | 'warn' | 'block';
  titleVi: string;
  titleEn: string;
  detailVi: string;
  detailEn: string;
  fixHintVi?: string;
  fixHintEn?: string;
}

function computeEpisodeCompliance(opts: {
  engine: string;
  isDub: boolean;
  isRecap: boolean;
  dubTag?: string;
  recapTag?: string;
  recap?: RecapProject | null;
  script?: {
    voice?: string;
    ttsEngine?: string;
    bgm?: string;
    targetDurationSec?: number;
  } | null;
  timeline?: { totalDurationSec?: number; ttsEngine?: string; ttsModelUsed?: string } | null;
  qaIssueCount?: number | null;
  bgmCatalog: ReturnType<typeof listBgmCatalog>;
}) {
  const items: EpisodeComplianceItem[] = [];
  let hasBlock = false;
  let hasWarn = false;
  let needsAiLabel = false;

  // 1. Video / Content source check
  if (opts.isDub) {
    hasBlock = true;
    items.push({
      area: 'video',
      status: 'block',
      titleVi: 'Hình ảnh giữ nguyên từ video gốc (Reused Content)',
      titleEn: 'Original video reused as-is (Reused Content)',
      detailVi: 'Video dịch/lồng tiếng lại chưa biến đổi hình ảnh nên có nguy cơ bị YouTube từ chối kiếm tiền YPP.',
      detailEn: 'Translated/redubbed footage without visual transformation risks YouTube Reused Content rejection.',
      fixHintVi: 'Chỉ dùng để test / kéo traffic, hoặc tạo tập mới biến tấu kịch bản & dựng hình riêng ở Tab 2.',
      fixHintEn: 'Use for non-monetized tests/traffic, or create an original transformed video in Tab 2.',
    });
  } else if (opts.isRecap) {
    const ratio = opts.recap?.config?.commentaryRatio;
    const ratioTxt = typeof ratio === 'number' ? ` (${ratio}% bình luận)` : '';
    if (opts.recapTag === 'no_ypp_recap') {
      hasBlock = true;
      items.push({
        area: 'video',
        status: 'block',
        titleVi: `Review / Tóm tắt phim${ratioTxt} — Rủi ro cao Reused Content / Content ID`,
        titleEn: 'Movie Recap — High Reused Content / Content ID Risk',
        detailVi: 'Tỉ lệ bình luận thấp hoặc còn giữ nhạc phim gốc. Hãy bật Demucs xóa nhạc gốc, cắt <= 4s và nâng bình luận >= 55%.',
        detailEn: 'Low commentary ratio or original film music kept. Enable Demucs music removal, micro-cuts <= 4s, and commentary >= 55%.',
        fixHintVi: 'Bấm "✏️ Chỉnh sửa Review & Storyboard" bên dưới để tối ưu sang chuẩn YPP Safe rồi render lại.',
        fixHintEn: 'Click "✏️ Edit Recap & Storyboard" below to auto-optimize for YPP Safe and re-render.',
      });
    } else if (opts.recapTag === 'ypp_safe') {
      items.push({
        area: 'video',
        status: 'ok',
        titleVi: `Review / Tóm tắt phim${ratioTxt} đạt chuẩn Fair Use (Transformative)`,
        titleEn: 'Movie Review / Recap meets Fair Use (Transformative)',
        detailVi: 'Tỉ lệ bình luận cao, micro-cut ngắn, tách nhạc phim gốc bằng Demucs và đổi tên nhân vật — khả năng bật YPP tốt.',
        detailEn: 'High commentary ratio, short micro-cuts, Demucs music removal, and aliased characters — good YPP readiness.',
      });
    } else {
      hasWarn = true;
      items.push({
        area: 'video',
        status: 'warn',
        titleVi: `Review / Tóm tắt phim${ratioTxt} (Fair Use Trung bình)`,
        titleEn: 'Movie Recap / Commentary (Moderate Fair Use)',
        detailVi: 'Cần giữ clip trích <= 4s, đổi tên nhân vật (alias) và tăng tỉ lệ bình luận >= 55% để an toàn YPP hơn.',
        detailEn: 'Keep clips <= 4s, alias character names, and raise commentary >= 55% for stronger YPP safety.',
        fixHintVi: 'Mở "✏️ Chỉnh sửa Review & Storyboard" và bấm "🛡️ Tự tối ưu cho Kiếm Tiền (YPP Safe)".',
        fixHintEn: 'Open "✏️ Edit Recap & Storyboard" and click "🛡️ Auto-optimize for YPP Safe".',
      });
    }
  } else if (opts.engine === 'ai-video') {
    needsAiLabel = true;
    hasWarn = true;
    items.push({
      area: 'video',
      status: 'warn',
      titleVi: 'Video tạo bởi AI (Veo / Flow / Kling)',
      titleEn: 'AI-Generated Video (Veo / Flow / Kling)',
      detailVi: 'Vẫn bật kiếm tiền YouTube YPP bình thường nếu kịch bản gốc của bạn, NHƯNG nhớ tick nhãn "Altered or synthetic content" khi đăng.',
      detailEn: 'Eligible for YouTube YPP if script is original, BUT check "Altered or synthetic content" when uploading.',
      fixHintVi: 'Khi upload YouTube Studio → bật mục "Nội dung bị thay đổi hoặc tổng hợp (AI)".',
      fixHintEn: 'In YouTube Studio upload → disclose "Altered or synthetic content".',
    });
  } else {
    items.push({
      area: 'video',
      status: 'ok',
      titleVi: 'Hình ảnh dựng gốc 100% (2D/3D hoặc Motion)',
      titleEn: '100% Original Rendered Visuals (2D/3D or Motion)',
      detailVi: 'Hình ảnh tự dựng nội bộ, không dính bản quyền hình ảnh bên thứ 3.',
      detailEn: 'Locally rendered visuals with zero 3rd-party footage copyright risk.',
    });
  }

  // 2. Voice compliance check
  const voiceId = opts.script?.voice ?? (opts.isRecap ? opts.recap?.config?.voiceId : undefined);
  const ttsEng = opts.timeline?.ttsEngine || opts.script?.ttsEngine || (opts.isRecap ? opts.recap?.config?.voiceEngine : undefined) || 'vieneu';
  const voiceTag = resolveVoiceYppInfo(voiceId, ttsEng);
  if (voiceTag === 'no_ypp') {
    hasBlock = true;
    items.push({
      area: 'voice',
      status: 'block',
      titleVi: `Giọng đọc "${voiceId}" đang gắn nhãn 🔴 No-YPP (Điều khoản hạn chế)`,
      titleEn: `Voice "${voiceId}" is tagged 🔴 No-YPP (Restricted Terms)`,
      detailVi: 'Giọng này được clone trực tiếp từ audio bên thứ 3 hoặc chưa có quyền thương mại — KHÔNG nên bật kiếm tiền YPP.',
      detailEn: 'This voice was cloned directly from 3rd-party/unlicensed audio — do NOT monetize on YPP.',
      fixHintVi: 'Mở Bước 2 → "✏️ Đổi giọng / BGM" → đổi sang giọng VieNeu gốc hoặc giọng Lai tạo (🧬 Voice Morph 🟢 YPP Safe).',
      fixHintEn: 'Open Step 2 → Edit Voice/BGM → switch to a native VieNeu or Morphed voice (🟢 YPP Safe).',
    });
  } else if (voiceTag === 'ypp_ai_label') {
    needsAiLabel = true;
    hasWarn = true;
    items.push({
      area: 'voice',
      status: 'warn',
      titleVi: `Giọng AI (${ttsEng === 'gemini-tts' ? (opts.timeline?.ttsModelUsed || 'Gemini 3.8 TTS') : 'Edge Neural'})`,
      titleEn: `AI Voice (${ttsEng === 'gemini-tts' ? (opts.timeline?.ttsModelUsed || 'Gemini 3.8 TTS') : 'Edge Neural'})`,
      detailVi: 'Dùng thương mại hợp lệ; có watermark SynthID (Gemini) và nên tick nhãn AI nếu video mang tính tả thực.',
      detailEn: 'Commercial use allowed; carries SynthID (Gemini) — disclose synthetic media if realistic.',
    });
  } else {
    items.push({
      area: 'voice',
      status: 'ok',
      titleVi: `Giọng đọc "${voiceId || 'VieNeu'}" đạt chuẩn 🟢 YPP Safe (Apache-2.0 / Sở hữu)`,
      titleEn: `Voice "${voiceId || 'VieNeu'}" is 🟢 YPP Safe (Apache-2.0 / Owned)`,
      detailVi: 'Giọng local Apache-2.0 / Lai tạo hoặc tự sở hữu, bật kiếm tiền YPP an toàn.',
      detailEn: 'Apache-2.0 local, morphed, or owned voice — safe for YPP monetization.',
    });
  }

  // 3. BGM compliance check
  const bgmFile = opts.script?.bgm ?? (opts.isRecap ? opts.recap?.config?.bgmTrack : undefined);
  if (bgmFile) {
    const bgmItem = opts.bgmCatalog.find((b) => b.filename === bgmFile);
    const licType = bgmItem?.licenseType ?? (bgmFile.toLowerCase().startsWith('cc0_') ? 'cc0' : 'licensed_own');
    if (licType === 'no_ypp') {
      hasBlock = true;
      items.push({
        area: 'bgm',
        status: 'block',
        titleVi: `Nhạc nền "${bgmFile}" là 🔴 No-YPP (Có bản quyền bên thứ 3)`,
        titleEn: `BGM "${bgmFile}" is 🔴 No-YPP (Copyrighted)`,
        detailVi: 'Bài nhạc này gắn nhãn không dùng cho kiếm tiền — upload lên YouTube dễ bị Content ID claim hoặc tắt kiếm tiền.',
        detailEn: 'This BGM is tagged non-commercial / copyrighted — high Content ID claim risk on YouTube.',
        fixHintVi: 'Mở Bước 2 → "✏️ Đổi giọng / BGM" → đổi sang bài có nhãn 🟢 CC0 hoặc 🟢 Licensed rồi bấm Remux nhanh (3s).',
        fixHintEn: 'Open Step 2 → Edit Voice/BGM → pick a 🟢 CC0 or 🟢 Licensed track and Fast Remux (3s).',
      });
    } else if (licType === 'cc_by') {
      hasWarn = true;
      items.push({
        area: 'bgm',
        status: 'warn',
        titleVi: `Nhạc nền "${bgmFile}" là 🟡 CC-BY (Cần ghi nguồn)`,
        titleEn: `BGM "${bgmFile}" is 🟡 CC-BY (Attribution Required)`,
        detailVi: 'Bật YPP được nhưng BẮT BUỘC ghi tên tác giả & link nguồn vào mô tả video khi đăng YouTube.',
        detailEn: 'YPP allowed, MUST credit creator & source link in YouTube video description.',
        fixHintVi: `Thêm dòng credit tác giả (${bgmItem?.creator || 'xem CREDITS.json'}) vào mô tả video YouTube.`,
        fixHintEn: `Include creator credit (${bgmItem?.creator || 'see CREDITS.json'}) in description.`,
      });
    } else {
      items.push({
        area: 'bgm',
        status: 'ok',
        titleVi: `Nhạc nền "${bgmFile}" an toàn bản quyền (${bgmItem?.licenseBadge || '🟢 CC0'})`,
        titleEn: `BGM "${bgmFile}" is copyright-safe (${bgmItem?.licenseBadge || '🟢 CC0'})`,
        detailVi: 'Nhạc CC0 miễn phí bản quyền hoặc nhạc có giấy phép sở hữu, bật YPP bình thường.',
        detailEn: 'Royalty-free CC0 or commercially licensed BGM — safe for YPP.',
      });
    }
  }

  // 4. QA & Shorts duration check
  const dur = opts.timeline?.totalDurationSec;
  const targetDur = opts.script?.targetDurationSec;
  if (typeof dur === 'number' && typeof targetDur === 'number' && targetDur <= 60 && dur > 59.5) {
    hasWarn = true;
    items.push({
      area: 'audio',
      status: 'warn',
      titleVi: `Thời lượng thực tế ${dur.toFixed(1)}s vượt giới hạn 59.5s của Shorts`,
      titleEn: `Duration ${dur.toFixed(1)}s exceeds 59.5s Shorts cap`,
      detailVi: 'YouTube Shorts yêu cầu ≤ 60 giây (nếu dài hơn sẽ thành video ngang/thường).',
      detailEn: 'YouTube Shorts must stay ≤ 60s.',
      fixHintVi: 'Mở Bước 1 → rút gọn vài chữ hoặc tăng tốc độ đọc nhẹ ở Bước 2.',
      fixHintEn: 'Trim a few words in Step 1 or slightly increase pace in Step 2.',
    });
  }
  if (typeof opts.qaIssueCount === 'number' && opts.qaIssueCount > 0) {
    hasWarn = true;
    items.push({
      area: 'qa',
      status: 'warn',
      titleVi: `Còn ${opts.qaIssueCount} cảnh báo QA khung hình`,
      titleEn: `${opts.qaIssueCount} QA layout warnings detected`,
      detailVi: 'Nên xem Ảnh QA hoặc chạy Blind Director QA trước khi xuất bản.',
      detailEn: 'Inspect Stills QA or run Blind Director QA before publishing.',
    });
  }

  const overallStatus: 'ypp_safe' | 'ypp_caution' | 'no_ypp' = hasBlock ? 'no_ypp' : hasWarn ? 'ypp_caution' : 'ypp_safe';
  const monetizationTag = hasBlock
    ? (opts.isDub ? (opts.dubTag ?? 'no_ypp_redub') : 'no_ypp_redub')
    : opts.isRecap
      ? (opts.recapTag ?? 'ypp_caution')
      : needsAiLabel
        ? 'ai_label'
        : 'ypp_safe';

  return { overallStatus, monetizationTag, items };
}

function listEpisodes() {
  const idSet = new Set<string>();
  if (existsSync(OUTPUT_DIR)) {
    for (const name of readdirSync(OUTPUT_DIR)) {
      if (ID_RE.test(name) && statSync(resolve(OUTPUT_DIR, name)).isDirectory()) idSet.add(name);
    }
  }
  if (existsSync(RECAP_DIR)) {
    for (const name of readdirSync(RECAP_DIR)) {
      if (
        ID_RE.test(name) &&
        statSync(resolve(RECAP_DIR, name)).isDirectory() &&
        existsSync(resolve(RECAP_DIR, name, 'recap_project.json'))
      ) {
        idSet.add(name);
      }
    }
  }
  if (existsSync(DUB_DIR)) {
    for (const name of readdirSync(DUB_DIR)) {
      if (
        ID_RE.test(name) &&
        statSync(resolve(DUB_DIR, name)).isDirectory() &&
        existsSync(resolve(DUB_DIR, name, 'dub_project.json'))
      ) {
        idSet.add(name);
      }
    }
  }
  if (!idSet.size) return [];
  const bgmCatalog = listBgmCatalog();
  const rows = [...idSet].map((id) => {
      const dir = resolve(OUTPUT_DIR, id);
      const outExists = existsSync(dir);
      const script = outExists
        ? readJson<{
            title?: string;
            engine?: string;
            parentId?: string;
            language?: string;
            voice?: string;
            ttsEngine?: string;
            bgm?: string;
            world?: string;
            targetDurationSec?: number;
            motion?: { theme?: string };
            ai?: AiVideoConfig;
            scenes?: Array<{ id?: number; aiShot?: { clipPath?: string } }>;
          }>(resolve(dir, 'script.json'))
        : null;
      const timeline = outExists
        ? readJson<{ totalDurationSec?: number; ttsEngine?: string; ttsModelUsed?: string; scenes?: unknown[] }>(resolve(dir, 'timeline.json'))
        : null;
      const qa = outExists ? readJson<{ issueCount?: number }>(resolve(dir, 'qa_metrics.json')) : null;
      const cost = outExists ? readJson<{ readyShots?: number; totalShots?: number; provider?: string }>(resolve(dir, 'cost_estimate.json')) : null;
      const has = (f: string) => outExists && existsSync(resolve(dir, f));
      const clipsDir = resolve(dir, 'clips');
      const clipFilesCount = outExists && existsSync(clipsDir)
        ? readdirSync(clipsDir).filter((f) => /\.(mp4|mov|webm)$/i.test(f) && !f.startsWith('.')).length
        : 0;
      const dubMeta = outExists
        ? readJson<{
            productionKind?: string;
            monetizationTag?: string;
            title?: string;
            sourceTitle?: string;
            sourceUrl?: string;
            sourceLang?: string;
            targetLang?: string;
            segments?: number;
            durationSec?: number;
            warnings?: string[];
          }>(resolve(dir, 'dub_meta.json'))
        : null;
      const dubProjectPath = resolve(DUB_DIR, id, 'dub_project.json');
      const dubProject = readJson<DubProject & { blueprint?: { title?: string; summary?: string } }>(dubProjectPath);
      const dubTranscript = dubProject
        ? readJson<{ asrModel?: string; ocr?: { available?: boolean }; musicAnalysis?: { beats?: unknown[] } }>(
            resolve(DUB_DIR, id, 'transcript_source.json'),
          )
        : null;
      const recapMeta = outExists
        ? readJson<{
            productionKind?: string;
            monetizationTag?: string;
            monetization?: RecapProject['monetization'];
            itemId?: string;
            title?: string;
            translatedTitle?: string | null;
            hookTitle?: string | null;
            ratingScore?: string | null;
            targetLang?: 'vi' | 'en';
            sourceUrl?: string;
            sourcePlatform?: string;
            style?: string;
            commentaryRatio?: number;
            aspect?: string;
            subMode?: string;
            voiceEngine?: string;
            voiceId?: string;
            bgmTrack?: string | null;
            beatsCount?: number;
            targetDurationSec?: number;
            durationSec?: number;
          }>(resolve(dir, 'recap_meta.json'))
        : null;
      const recapDir = resolve(RECAP_DIR, recapMeta?.itemId ? recapIdFor(recapMeta.itemId) : id);
      const recapProjectPath = resolve(recapDir, 'recap_project.json');
      const recapProject = readJson<RecapProject>(recapProjectPath);
      const recapFusion = recapProject
        ? readJson<{ asrModel?: string; ocr?: { available?: boolean }; blocks?: unknown[]; digestFile?: string }>(
            resolve(recapDir, 'timeline_fusion.json'),
          )
        : null;
      const isDub = dubMeta?.productionKind === 'localized_dub' || Boolean(dubProject);
      const isRecap = recapMeta?.productionKind === 'movie_recap' || Boolean(recapProject);
      const engine = isDub ? 'localized-dub' : isRecap ? 'movie-recap' : (script?.engine ?? 'threejs-2d3d');
      const shots = isDub
        ? (dubMeta?.segments ?? dubProject?.segments?.length ?? 0)
        : isRecap
          ? (recapProject?.beats?.length ?? recapMeta?.beatsCount ?? 0)
          : (script?.scenes?.length ?? timeline?.scenes?.length ?? 0);
      const recapTag = recapProject?.monetization?.overallTag ?? recapMeta?.monetizationTag;
      const compliance = computeEpisodeCompliance({
        engine,
        isDub,
        isRecap,
        dubTag: dubMeta?.monetizationTag,
        recapTag,
        recap: recapProject,
        script,
        timeline,
        qaIssueCount: qa?.issueCount ?? null,
        bgmCatalog,
      });
      const dubAsrModel = dubProject?.asrModel ?? dubTranscript?.asrModel ?? 'small (legacy)';
      const dubOcrUsed = Boolean(dubTranscript?.ocr?.available);
      const dubHasBeats = Boolean(
        dubTranscript?.musicAnalysis?.beats?.length || existsSync(resolve(DUB_DIR, id, 'music_beats.json')),
      );
      const dubNeedsOcr = ['zh', 'ja', 'ko'].includes(String(dubProject?.sourceLang ?? dubMeta?.sourceLang ?? '').toLowerCase());
      const dubIsLegacyExtract =
        dubAsrModel.startsWith('small') ||
        dubAsrModel.startsWith('base') ||
        dubAsrModel.startsWith('tiny') ||
        (dubNeedsOcr && !dubOcrUsed);
      const dubInfo = isDub
        ? {
            itemId: dubItemIdOf(id),
            parentId: dubProject?.parentId ?? null,
            sourceItemId: dubProject?.sourceItemId ?? null,
            asrModel: dubAsrModel,
            ocrUsed: dubOcrUsed,
            hasBeats: dubHasBeats,
            contentMode: dubProject?.contentMode ?? 'dialogue',
            songStyle: dubProject?.songStyle ?? 'poetic_faithful',
            renderEngine: dubProject?.renderEngine ?? 'ass_libass',
            fontFamily: dubProject?.subStyle?.fontFamily ?? 'Be Vietnam Pro',
            lyricEffect: dubProject?.subStyle?.lyricEffect ?? 'none',
            audioMode: dubProject?.audioMode ?? 'keep_bgm',
            subMode: dubProject?.subMode ?? 'clean_pill',
            bilingual: Boolean(dubProject?.bilingual),
            untranslatedCount: (dubProject?.segments ?? []).filter((s) => !(s.translated || '').trim()).length,
            isLegacyExtract: dubIsLegacyExtract,
          }
        : null;
      const recapItemId = recapMeta?.itemId ?? recapProject?.itemId ?? recapItemIdOf(id);
      const recapHasDigest = existsSync(resolve(recapDir, recapFusion?.digestFile || 'timeline_digest.txt'));
      const recapHasBlocks = Boolean(recapFusion?.blocks?.length);
      const recapOcrUsed = Boolean(recapFusion?.ocr?.available);
      const recapAsrModel = recapFusion?.asrModel ?? null;
      const recapIsLegacyExtract = Boolean(recapFusion) && (!recapAsrModel || !recapHasBlocks || !recapHasDigest);
      const recapInfo = isRecap
        ? {
            itemId: recapItemId,
            parentId: recapProject?.parentId ?? null,
            sourceItemId: recapProject?.sourceItemId ?? null,
            style: recapProject?.config?.style ?? recapMeta?.style ?? 'review_critique',
            commentaryRatio: recapProject?.config?.commentaryRatio ?? recapMeta?.commentaryRatio ?? 65,
            aspect: recapProject?.config?.aspect ?? recapMeta?.aspect ?? '16:9',
            subMode: recapProject?.config?.subMode ?? recapMeta?.subMode ?? 'clean_pill',
            subFont: recapProject?.config?.subFont ?? 'Be Vietnam Pro',
            enableSfx: recapProject?.config?.enableSfx !== false,
            generationMode: recapProject?.config?.generationMode ?? 'pro',
            voiceEngine: recapProject?.config?.voiceEngine ?? recapMeta?.voiceEngine ?? 'vieneu',
            voiceId: recapProject?.config?.voiceId ?? recapMeta?.voiceId ?? 'Minh Đức',
            bgmTrack: recapProject?.config?.bgmTrack ?? recapMeta?.bgmTrack ?? null,
            hookTitle: recapProject?.hookTitle ?? recapMeta?.hookTitle ?? null,
            ratingScore: recapProject?.ratingScore ?? recapMeta?.ratingScore ?? null,
            sourceTitle: recapProject?.sourceTitle ?? null,
            sourcePlatform: recapProject?.sourcePlatform ?? recapMeta?.sourcePlatform ?? null,
            sourceDurationSec: recapProject?.sourceDurationSec ?? null,
            aliasCount: recapProject?.characterAliases?.length ?? 0,
            beatsCount: recapProject?.beats?.length ?? recapMeta?.beatsCount ?? 0,
            hasStoryBible: Boolean(recapProject?.storyBible),
            sourceGenre: recapProject?.storyBible?.sourceGenre ?? null,
            hasMultiClips: Boolean(recapProject?.beats?.some((b) => Array.isArray(b.clips) && b.clips.length > 1)),
            asrModel: recapAsrModel,
            ocrUsed: recapOcrUsed,
            isLegacyExtract: recapIsLegacyExtract,
            monetization: recapProject?.monetization ?? recapMeta?.monetization ?? null,
          }
        : null;
      const versions = outExists ? listVideoVersions(dir) : [];
      const baseMtime = outExists
        ? statSync(dir).mtimeMs
        : existsSync(recapProjectPath)
          ? statSync(recapProjectPath).mtimeMs
          : existsSync(dubProjectPath)
            ? statSync(dubProjectPath).mtimeMs
            : Date.now();
      const outputFilesMtime = outExists
        ? ['final.mp4', 'video_raw.mp4', 'audio_mastered.mp3', 'voiceover.mp3', 'script.json', 'timeline.json', 'recap_meta.json', 'dub_meta.json'].reduce(
            (maxM, fn) => {
              const p = resolve(dir, fn);
              return existsSync(p) ? Math.max(maxM, statSync(p).mtimeMs) : maxM;
            },
            versions.reduce((maxM, v) => Math.max(maxM, v.mtimeMs), baseMtime),
          )
        : baseMtime;
      const mtimeMs = Math.max(
        outputFilesMtime,
        existsSync(recapProjectPath) ? statSync(recapProjectPath).mtimeMs : 0,
        existsSync(dubProjectPath) ? statSync(dubProjectPath).mtimeMs : 0,
      );
      return {
        id,
        title: isDub
          ? (dubMeta?.title ?? dubProject?.title ?? dubProject?.sourceTitle ?? id)
          : isRecap
            ? (recapProject?.title ?? recapMeta?.title ?? id)
            : (script?.title ?? id),
        sourceTitle: isDub
          ? (dubMeta?.sourceTitle ?? dubProject?.sourceTitle ?? null)
          : isRecap
            ? (recapProject?.sourceTitle ?? null)
            : null,
        translatedTitle: isDub
          ? (dubProject?.blueprint?.title ?? null)
          : isRecap
            ? (recapProject?.translatedTitle ?? recapMeta?.translatedTitle ?? null)
            : null,
        engine,
        productionKind: isDub ? 'localized_dub' : isRecap ? 'movie_recap' : 'original',
        monetizationTag: compliance.monetizationTag,
        compliance,
        sourceUrl: isDub
          ? (dubMeta?.sourceUrl ?? dubProject?.sourceUrl ?? null)
          : isRecap
            ? (recapProject?.sourceUrl ?? recapMeta?.sourceUrl ?? null)
            : null,
        sourceLang: isDub ? (dubMeta?.sourceLang ?? dubProject?.sourceLang ?? null) : null,
        parentId: isDub ? (dubInfo?.parentId ?? null) : isRecap ? (recapInfo?.parentId ?? null) : (script?.parentId ?? null),
        dubWarnings: isDub ? (dubMeta?.warnings ?? []) : [],
        dubInfo,
        recapInfo,
        language: isDub
          ? (dubMeta?.targetLang ?? dubProject?.targetLang ?? 'vi')
          : isRecap
            ? (recapProject?.config?.targetLang ?? recapMeta?.targetLang ?? 'vi')
            : (script?.language ?? 'vi'),
        world: script?.world ?? null,
        theme: script?.motion?.theme ?? null,
        aiProvider: engine === 'ai-video' ? (cost?.provider ?? script?.ai?.provider ?? 'google-flow') : null,
        shots,
        clipsReady: engine === 'ai-video' ? (cost?.readyShots ?? clipFilesCount) : null,
        clipsTotal: engine === 'ai-video' ? (cost?.totalShots ?? shots) : null,
        targetDurationSec: isRecap ? (recapProject?.config?.targetDurationSec ?? recapMeta?.targetDurationSec ?? null) : (script?.targetDurationSec ?? null),
        totalDurationSec: isDub ? (dubMeta?.durationSec ?? null) : isRecap ? (recapMeta?.durationSec ?? null) : (timeline?.totalDurationSec ?? null),
        hasScript: has('script.json'),
        hasAudioPreview: has('audio_mastered.mp3'),
        hasStillsQa: has('stills_qa.jpg'),
        hasQaGrid: has('qa_grid.jpg'),
        hasCharSheet: has('bang_nhan_vat.png'),
        hasFlowPack: has('flow_pack.json'),
        hasCostEstimate: has('cost_estimate.json'),
        hasVideoRaw: has('video_raw.mp4'),
        hasFinalMp4: versions.length > 0,
        versions,
        latestVideoFile: versions[0]?.filename ?? null,
        thumbnails: outExists ? listSavedThumbnails(id, dir) : [],
        qaIssueCount: qa?.issueCount ?? null,
        mtimeMs,
      };
    });
  return rows.sort((a, b) => b.mtimeMs - a.mtimeMs);
}

function listBgm(): string[] {
  if (!existsSync(BGM_DIR)) return [];
  return readdirSync(BGM_DIR).filter((f) => /\.(mp3|wav|m4a|ogg|flac)$/i.test(f)).sort();
}

function listWorlds(): string[] {
  const worldsDir = resolve(ROOT, 'engines/threejs-2d3d/worlds');
  const legacy = existsSync(worldsDir)
    ? readdirSync(worldsDir)
        .filter((f) => f.endsWith('.js'))
        .map((f) => f.replace(/\.js$/, ''))
        .sort()
    : [];
  return ['declarative', ...legacy];
}

function listSfx(): string[] {
  const sfxDir = resolve(ROOT, 'workspace/assets/sfx');
  if (!existsSync(sfxDir)) return [];
  return readdirSync(sfxDir)
    .filter((f) => /\.(mp3|wav|m4a|ogg)$/i.test(f))
    .map((f) => f.replace(/\.(mp3|wav|m4a|ogg)$/i, ''))
    .sort();
}

const FORBIDDEN_PATH_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function setNestedPath(target: Record<string, unknown>, dotPath: string, value: unknown): void {
  const parts = dotPath.split('.').map((p) => p.trim()).filter(Boolean);
  if (!parts.length || parts.some((p) => FORBIDDEN_PATH_KEYS.has(p))) return;
  let cur: Record<string, unknown> = target;
  for (let i = 0; i < parts.length - 1; i++) {
    const k = parts[i];
    const next = cur[k];
    if (!next || typeof next !== 'object' || Array.isArray(next)) {
      cur[k] = {};
    }
    cur = cur[k] as Record<string, unknown>;
  }
  const leaf = parts[parts.length - 1];
  if (value === undefined) {
    delete cur[leaf];
  } else {
    cur[leaf] = value;
  }
}

function nextScriptEpisodeCloneId(sourceId: string): string {
  const stem = sourceId.replace(/_v\d+$/, '');
  for (let n = 2; n < 1000; n++) {
    const candidate = `${stem}_v${n}`;
    if (!existsSync(resolve(OUTPUT_DIR, candidate))) return candidate;
  }
  return `${stem}_v${Date.now().toString(36).slice(-4)}`;
}

function buildPrompt(brief: Record<string, unknown>, executionMode?: 'antigravity' | 'hybrid' | 'gemini_web'): string {
  const id = String(brief.episodeId ?? 'tap_moi');
  const effectiveMode = executionMode ?? (readTrendSettings().aiExecutionMode ?? 'antigravity');
  const aiCfg = (brief.ai as Record<string, unknown> | undefined) ?? {};
  const aiProvider = String(aiCfg.provider ?? 'google-flow');
  const lang = String(brief.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
  const isEn = lang === 'en';
  const rawDur = Number(brief.targetDurationSec ?? 0);
  const hasFixedDur = Number.isFinite(rawDur) && rawDur >= 8 && rawDur <= 300;
  const dur = hasFixedDur ? Math.round(rawDur) : 60;
  const minW = isEn ? Math.round(dur * 2.35) : Math.round(dur * 3.1);
  const maxW = isEn ? Math.round(dur * 2.85) : Math.round(dur * 3.45);
  const maxDurCap = dur <= 60 ? Math.min(59.5, dur) : dur;

  const langRule = isEn
    ? `NGÔN NGỮ BẮT BUỘC: Tiếng Anh ("language": "en", "ttsEngine": "edge", TOÀN BỘ lời thoại narration, hội thoại nhân vật, phụ đề word-sync, biển báo/chữ trên màn hình, tiêu đề đều viết bằng tiếng Anh tự nhiên sắc nét; dùng giọng Edge Neural tiếng Anh như en-US-AndrewNeural, en-US-EmmaNeural, en-US-GuyNeural, en-US-AriaNeural).`
    : `NGÔN NGỮ: Tiếng Việt ("language": "vi", "ttsEngine": "vieneu", giọng VieNeu).`;

  const dna = (brief.viralDna && typeof brief.viralDna === 'object' ? brief.viralDna : null) as Record<string, unknown> | null;
  const tt = (brief.trendingTopic && typeof brief.trendingTopic === 'object' ? brief.trendingTopic : null) as Record<string, unknown> | null;
  const hasTopicSummary = Boolean(
    tt && (tt.summary || (Array.isArray(tt.keyPoints) && tt.keyPoints.length > 0))
  );
  const customFmtId = brief.customFormatId ? String(brief.customFormatId) : '';
  const dnaPart =
    tt && !dna
      ? ` DỰA TRÊN CHỦ ĐỀ NÓNG (${String(tt.platform ?? 'trend')} · "${String(tt.title ?? '')}"${tt.sourceUrl ? ` · link gốc: ${String(tt.sourceUrl)}` : ''}${hasTopicSummary ? ' — đã đính kèm bản tóm tắt, 3 ý chính và link gốc trong trường trendingTopic của STUDIO_BRIEF.json' : ' — xem chi tiết nguồn trong trường trendingTopic của STUDIO_BRIEF.json'}).`
      : dna
        ? ` DỰA TRÊN DNA VIDEO HOT (${String(dna.id ?? '')} · "${String(dna.sourceTitle ?? '')}" — đọc file workspace/trends/dna_cache/${sanitizeItemId(String(dna.id ?? ''))}.json nếu cần, GIỮ NGUYÊN cấu trúc hook/nhịp cắt/dàn dựng nhưng đổi sang NỘI DUNG MỚI 100%, không sao chép sự kiện gốc${hasTopicSummary ? '; đã kèm tóm tắt + 3 ý chính trong trendingTopic của STUDIO_BRIEF.json' : ''}).`
        : customFmtId
          ? ` Áp dụng cấu trúc Dạng Video Đã Lưu "${customFmtId}" trong workspace/formats/${customFmtId}.json.`
          : '';

  if (brief.mode === 'auto') {
    const engineText =
      brief.engine === 'threejs-2d3d'
        ? 'Hoạt hình 2D trong cảnh 3D (engine: "threejs-2d3d")'
        : brief.engine === 'ai-video'
          ? `Video AI điện ảnh (engine: "ai-video", provider: "${aiProvider}")`
          : brief.engine === 'shadiao-bear'
            ? 'Hoạt hình Gấu / Truyện 2D (engine: "shadiao-bear")'
            : 'Đồ họa chuyển động & Số liệu (engine: "hyperframes-remotion")';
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
    if (brief.engine === 'shadiao-bear') {
      if (!brief.forceLegacyFullAg) {
        return buildShadiaoCompactInlinePack(brief).prompt;
      }
      return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ DEV LEGACY A–Z cho tập Hoạt hình Gấu ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule}${dnaPart}${buildAntigravityEngineAddendum('shadiao-bear')} Áp dụng Skill webnovel-storyteller + combat-vfx-choreographer xuất SHADIAO-DSL siêu gọn vào workspace/output/${id}/story.dsl, biên dịch bằng "./scripts/env_node.sh npm run shadiao:compile -- --dsl workspace/output/${id}/story.dsl --out workspace/output/${id}/script.json", qua Audio Gate (audio:preview), tự vẽ slot còn thiếu bằng "npm run shadiao:paint -- --dir workspace/output/${id} --provider gemini_web", chạy "npm run render:shadiao -- --timeline workspace/output/${id}/timeline.json --stills-only" + Render MP4 + Master -14 LUFS rồi cập nhật workspace/STUDIO_MEMORY.md.`;
    }
    if (brief.engine === 'ai-video') {
      return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule}${dnaPart}${buildAntigravityEngineAddendum('ai-video')} Thiết kế mạch chuyện liền mạch kèm 1–3 Master Anchors (ai.anchors) và gán continuityMode (ingredients / chain_last_frame / first_last_frame) cho từng cảnh, viết kịch bản + prompt tiếng Anh chuẩn điện ảnh, qua Audio Gate (audio:preview), chạy "npm run render:ai -- --timeline workspace/output/${id}/timeline.json --dry-run" và "--stills-only" để xuất Google Flow Prompt Pack (flow_prompts.md) / báo giá. Nếu dùng Google Flow credit hãy dừng gửi bảng prompt (kèm Bước 0 ảnh neo) & hướng dẫn nạp vào tab Quản lý & Render trước khi ghép final.mp4 (-14 LUFS).`;
    }
    if (brief.engine === 'threejs-2d3d') {
      return `Đọc workspace/STUDIO_MEMORY.md, engines/threejs-2d3d/WORLD_DSL_QUICKREF.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z siêu tiết kiệm token (Cinema v3 WORLD-DSL) cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule}${dnaPart}${buildAntigravityEngineAddendum('threejs-2d3d')} Xuất bản thiết kế 35–70 dòng WORLD-DSL vào workspace/output/${id}/world.dsl (KHÔNG viết file worlds/*.js 1,200 dòng — ưu tiên Kho 1,172 CC0 .glb + 25 Parametric Gadgets + Spatial Constraints), biên dịch 0-token bằng "./scripts/env_node.sh npm run 3d:compile -- --dsl workspace/output/${id}/world.dsl", qua Audio Gate (audio:preview), chạy sheet + render:2d3d --stills-only + nén ảnh pack_qa_sheet.py -> Blind director-qa (Model: flash, chỉ patch 2–5 dòng DSL nếu cần) -> pipeline-runner Render MP4 + Master -14 LUFS rồi cập nhật workspace/STUDIO_MEMORY.md (<= 1.5K tok).`;
    }
    if (brief.engine === 'hyperframes-remotion') {
      return `Đọc workspace/STUDIO_MEMORY.md, engines/hyperframes-remotion/MOTION_DSL_QUICKREF.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z siêu tiết kiệm token (Motion v2 MOTION-DSL) cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule}${dnaPart}${buildAntigravityEngineAddendum('hyperframes-remotion')} Xuất 8–12 dòng MOTION-DSL vào workspace/output/${id}/motion.dsl, biên dịch 0-token bằng "./scripts/env_node.sh npm run motion:compile -- --dsl workspace/output/${id}/motion.dsl", qua Audio Gate (audio:preview), chạy 0-token DOM QA ("render:motion --stills-only") -> chỉ patch 1–3 dòng DSL nếu DOM QA báo lỗi -> Render MP4 + Master -14 LUFS rồi cập nhật workspace/STUDIO_MEMORY.md.`;
    }
    const briefEngineId = String(brief.engine ?? 'hyperframes-remotion');
    return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json. Chế độ TỰ ĐỘNG A–Z cho tập ${id}${topicPart}, BẮT BUỘC dùng kiểu ${engineText} (${durPart}). ${langRule}${dnaPart}${buildAntigravityEngineAddendum(briefEngineId)} Tự quyết định bảng màu/bối cảnh, mẫu cảnh, dàn nhân vật và ${bgmPart}. Điều phối các subagent (script-architect -> Audio Gate audio:preview -> scene-builder -> --stills-only + Blind director-qa -> pipeline-runner Render MP4 + Master -14 LUFS), cập nhật workspace/STUDIO_MEMORY.md rồi báo cáo kết quả kèm file final.mp4.`;
  }
  if (brief.engine === 'ai-video') {
    return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json rồi làm tập ${id} (Video AI điện ảnh, provider "${aiProvider}", mục tiêu ${dur} giây, ${minW}–${maxW} từ). ${langRule}${dnaPart}${buildAntigravityEngineAddendum('ai-video')} Viết script.json có ai.anchors (1–3 ảnh neo đồng nhất) + continuityMode cho từng cảnh + aiShot.prompt tiếng Anh, chạy audio:preview + render:ai --dry-run + --stills-only rồi gửi tao duyệt prompt & chi phí/credit trước khi tạo clip.`;
  }
  if (brief.engine === 'shadiao-bear' && !brief.forceLegacyFullAg) {
    return buildShadiaoCompactInlinePack(brief).prompt;
  }
  const briefEngineId = String(brief.engine ?? 'threejs-2d3d');
  return `Đọc workspace/STUDIO_MEMORY.md và workspace/STUDIO_BRIEF.json rồi làm tập ${id} (thời lượng mục tiêu ${dur} giây, khoảng ${minW}–${maxW} từ, ghi targetDurationSec=${dur} vào script.json). ${langRule}${dnaPart}${buildAntigravityEngineAddendum(briefEngineId)} Viết kịch bản, qua Audio Gate (audio:preview) và gửi tao duyệt trước khi dựng.`;
}

function saveBrief(brief: Record<string, unknown>) {
  mkdirSync(resolve(ROOT, 'workspace'), { recursive: true });
  writeFileSync(BRIEF_PATH, JSON.stringify(brief, null, 2));
}

function npmArgs(
  action: Action,
  id: string,
  engine: string,
  opts?: { confirmPaid?: boolean; allowPlaceholder?: boolean; newVersion?: boolean; outFile?: string }
): string[] {
  const rel = `workspace/output/${id}`;
  const script = `${rel}/script.json`;
  const timeline = `${rel}/timeline.json`;
  const contractRender = getEngineContract(engine).renderNpmScript;
  const renderCmd =
    contractRender ??
    (engine === 'hyperframes-remotion'
      ? 'render:motion'
      : engine === 'ai-video'
        ? 'render:ai'
        : 'render:2d3d');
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
    case 'master': {
      const extra: string[] = [];
      if (opts?.newVersion) extra.push('--new-version');
      if (opts?.outFile) extra.push('--out-file', opts.outFile);
      return ['run', 'master', '--', '--dir', rel, ...extra];
    }
    case 'remux:check':
      return ['run', 'remux', '--', '--dir', rel, '--check-only'];
    case 'remux': {
      const extra: string[] = [];
      if (opts?.newVersion) extra.push('--new-version');
      if (opts?.outFile) extra.push('--out-file', opts.outFile);
      return ['run', 'remux', '--', '--dir', rel, ...extra];
    }
  }
}

function startJob(
  episodeId: string,
  action: Action,
  opts?: { confirmPaid?: boolean; allowPlaceholder?: boolean; newVersion?: boolean; outFile?: string }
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
  const flowState = readFlowState(dir, episodeId);
  return {
    ok: true,
    hasTimeline,
    flowUrl: flowState.projectUrl || GOOGLE_FLOW_URL,
    flowState,
    config: resolveAiConfig(timeline.ai),
    estimate,
    anchors,
    recentDownloads: listRecentDownloads(12),
  };
}

function parseAiMode(val: unknown): 'antigravity' | 'hybrid' | 'gemini_web' | undefined {
  return val === 'antigravity' || val === 'hybrid' || val === 'gemini_web' ? val : undefined;
}

const AG_BRIDGE_CACHE_PATH = resolve(ROOT, 'workspace', '.antigravity_bridge.json');

function saveAntigravityBridgeCache(address: string, token: string, projectId?: string) {
  try {
    mkdirSync(resolve(ROOT, 'workspace'), { recursive: true });
    writeFileSync(
      AG_BRIDGE_CACHE_PATH,
      JSON.stringify({ address, token, projectId: projectId || undefined, updatedAt: Date.now() }, null, 2),
    );
  } catch { /* ignore */ }
}

function hydrateAntigravityBridgeFromCache() {
  const envAddr = process.env.ANTIGRAVITY_LS_ADDRESS?.trim();
  const envToken = process.env.ANTIGRAVITY_CSRF_TOKEN?.trim();
  if (envAddr && envToken) {
    const cached = readJson<{ address?: string; token?: string }>(AG_BRIDGE_CACHE_PATH);
    if (cached?.address !== envAddr || cached?.token !== envToken) {
      saveAntigravityBridgeCache(envAddr, envToken, process.env.ANTIGRAVITY_PROJECT_ID?.trim());
    }
    return;
  }
  const cached = readJson<{ address?: string; token?: string; projectId?: string }>(AG_BRIDGE_CACHE_PATH);
  if (cached?.address && cached?.token) {
    if (!envAddr) process.env.ANTIGRAVITY_LS_ADDRESS = cached.address;
    if (!envToken) process.env.ANTIGRAVITY_CSRF_TOKEN = cached.token;
    if (cached.projectId && !process.env.ANTIGRAVITY_PROJECT_ID) {
      process.env.ANTIGRAVITY_PROJECT_ID = cached.projectId;
    }
  }
}

hydrateAntigravityBridgeFromCache();

function getAntigravityBridgeStatus() {
  hydrateAntigravityBridgeFromCache();
  const addressSet = Boolean(process.env.ANTIGRAVITY_LS_ADDRESS?.trim());
  const tokenSet = Boolean(process.env.ANTIGRAVITY_CSRF_TOKEN?.trim());
  const connected = addressSet && tokenSet;
  return {
    connected,
    addressSet,
    tokenSet,
    address: addressSet ? process.env.ANTIGRAVITY_LS_ADDRESS : undefined,
    reason: connected
      ? undefined
      : 'Studio đang chạy ngoài Antigravity IDE (thiếu biến môi trường ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN).',
  };
}

function shouldUseGeminiWebForEpisode(
  mode: 'antigravity' | 'hybrid' | 'gemini_web',
  engine: string,
): boolean {
  return resolveExecutionRoute(mode, engine).backend === 'gemini_web';
}

async function handleApi(req: IncomingMessage, res: ServerResponse, path: string, url: URL) {
  const method = req.method ?? 'GET';

  if (method === 'GET' && path === '/api/overview') {
    const tSettings = readTrendSettings();
    const geminiWebStatus = getGeminiWebStatus();
    sendJson(res, 200, {
      ok: true,
      antigravityBridgeAvailable: Boolean(process.env.ANTIGRAVITY_LS_ADDRESS && process.env.ANTIGRAVITY_CSRF_TOKEN),
      llm: {
        aiExecutionMode: tSettings.aiExecutionMode ?? 'antigravity',
        geminiWebAutoPipeline: tSettings.geminiWebAutoPipeline !== false,
        geminiWebEnhanced: tSettings.geminiWebEnhanced !== false,
        geminiWebKeepOpen: tSettings.geminiWebKeepOpen !== false,
        geminiWebStatus,
      },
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
        continuityModes: AI_CONTINUITY_MODES,
        visualStyles: Object.entries(AI_VISUAL_STYLES).map(([id, v]) => ({ id, label: v.label })),
        flowUrl: GOOGLE_FLOW_URL,
        apiKeysConfigured: {
          gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
          kling: Boolean(process.env.KLING_ACCESS_KEY?.trim() && process.env.KLING_SECRET_KEY?.trim()),
        },
      },
      engineContracts: listEngineContracts(),
      storyStyles: STORY_STYLES,
      storyModes: STORY_MODES,
      shadiao: {
        genres: SHADIAO_GENRES,
        aspectRatios: SHADIAO_ASPECT_RATIOS,
        faceStyles: SHADIAO_FACE_STYLES,
        series: listSeriesBibles().map((b) => ({
          seriesId: b.seriesId,
          title: b.title,
          genre: b.genre,
          episodeCount: b.episodes.length,
        })),
      },
      worlds: listWorlds(),
      sfxTracks: listSfx(),
      bgmTracks: listBgm(),
      bgmCatalog: listBgmCatalog(),
      bgmCategories: BGM_CATEGORIES,
      bgmLicenseTypes: BGM_LICENSE_TYPES,
      geminiVoices: listGeminiVoicesCatalog(),
      voiceStyles: VOICE_STYLE_PRESETS,
      voiceFxPresets: VOICE_FX_PRESETS,
      voiceYppTags: VOICE_YPP_TAGS,
      customVoices: readCustomVoicesMeta(),
      geminiTtsQuota: getGeminiTtsQuotaSnapshot(),
      languages: [
        { id: 'vi', label: 'Tiếng Việt (VI)' },
        { id: 'en', label: 'English (EN)' },
      ],
      voices: listVoiceCatalog('vi').map((v) => v.id),
      voicesByLang: {
        vi: listVoiceCatalog('vi').map((v) => v.id),
        en: listVoiceCatalog('en').map((v) => v.id),
      },
      voiceCatalog: {
        vi: listVoiceCatalog('vi'),
        en: listVoiceCatalog('en'),
      },
      formats: listAllFormats(),
      episodes: listEpisodes(),
      brief: readJson(BRIEF_PATH),
    });
    return;
  }

  const scriptMatch = /^\/api\/episodes\/([^/]+)\/script$/.exec(path);
  if (method === 'GET' && scriptMatch) {
    const id = decodeURIComponent(scriptMatch[1]);
    const data = ID_RE.test(id) ? readJson<Record<string, unknown>>(resolve(OUTPUT_DIR, id, 'script.json')) : null;
    if (!data) return sendJson(res, 404, { ok: false, error: 'script.json not found' });
    const lang: 'vi' | 'en' = String(data.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const topicHint = `${String(data.title ?? '')} ${Array.isArray(data.scenes) ? data.scenes.map((s: Record<string, unknown>) => String(s.narration ?? '')).join(' ') : ''}`;
    const hintMeta = {
      engine: String(data.engine ?? ''),
      stylePreset: String((data.ai as Record<string, unknown> | undefined)?.stylePreset ?? ''),
      theme: String((data.motion as Record<string, unknown> | undefined)?.theme ?? ''),
    };
    const recommendedVoice = recommendVoiceForTopic(topicHint, lang, hintMeta);
    const recommendedStyle = recommendStyleForTopic(topicHint, hintMeta);
    const tl = readJson<Record<string, unknown>>(resolve(OUTPUT_DIR, id, 'timeline.json'));
    const qa = readJson<{ issueCount?: number }>(resolve(OUTPUT_DIR, id, 'qa_metrics.json'));
    const dubMeta = readJson<{ productionKind?: string; monetizationTag?: string }>(resolve(OUTPUT_DIR, id, 'dub_meta.json'));
    const recapMeta = readJson<{ productionKind?: string; monetizationTag?: string }>(resolve(OUTPUT_DIR, id, 'recap_meta.json'));
    const isDub = dubMeta?.productionKind === 'localized_dub';
    const isRecap = recapMeta?.productionKind === 'movie_recap';
    const compliance = computeEpisodeCompliance({
      engine: isDub ? 'localized-dub' : isRecap ? 'movie-recap' : String(data.engine ?? 'threejs-2d3d'),
      isDub,
      isRecap,
      dubTag: dubMeta?.monetizationTag,
      recapTag: recapMeta?.monetizationTag,
      script: data as { voice?: string; ttsEngine?: string; bgm?: string; targetDurationSec?: number },
      timeline: tl as { totalDurationSec?: number; ttsEngine?: string; ttsModelUsed?: string } | null,
      qaIssueCount: qa?.issueCount ?? null,
      bgmCatalog: listBgmCatalog(),
    });
    const timelineMeta = tl
      ? {
          ttsEngine: tl.ttsEngine,
          ttsModelUsed: tl.ttsModelUsed,
          ttsFallbackNote: tl.ttsFallbackNote,
          voiceFx: tl.voiceFx,
        }
      : null;
    return sendJson(res, 200, {
      ...data,
      ok: true,
      script: data,
      recommendedVoice,
      recommendedStyle,
      timelineMeta,
      compliance,
      geminiTtsQuota: getGeminiTtsQuotaSnapshot(),
    });
  }

  if (method === 'POST' && path === '/api/brief') {
    const brief = await readBody(req);
    saveBrief(brief);
    const settings = readTrendSettings();
    const effectiveMode = parseAiMode(brief.executionMode) ?? (settings.aiExecutionMode ?? 'antigravity');
    if (effectiveMode === 'hybrid' && String(brief.engine ?? '') === 'shadiao-bear') {
      buildShadiaoWriterPack(brief);
    }
    return sendJson(res, 200, { ok: true, briefPath: 'workspace/STUDIO_BRIEF.json', promptText: buildPrompt(brief, effectiveMode) });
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
      category: body.category ? (String(body.category) as BgmCategoryId) : undefined,
    });
    return sendJson(res, 200, { ...dl, bgmTracks: listBgm(), bgmCatalog: listBgmCatalog() });
  }

  if (method === 'POST' && path === '/api/tts/preview') {
    const body = await readBody(req);
    const episodeId = typeof body.episodeId === 'string' && ID_RE.test(body.episodeId) ? body.episodeId : '';
    const lang: 'vi' | 'en' = String(body.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
    const requestedEngine = String(body.ttsEngine ?? (lang === 'en' ? 'edge' : 'vieneu')).toLowerCase();
    const voice = String(body.voice ?? (requestedEngine === 'gemini-tts' ? 'Charon' : lang === 'en' ? 'en-US-AndrewNeural' : 'Minh Đức')).trim();
    const voiceStyle = typeof body.voiceStyle === 'string' ? body.voiceStyle : 'story_warm';
    const voiceStylePrompt = typeof body.voiceStylePrompt === 'string' ? body.voiceStylePrompt : '';
    const voiceFx = typeof body.voiceFx === 'string' ? body.voiceFx : 'none';
    const explicitFormant = typeof body.voiceFormant === 'number' ? body.voiceFormant : undefined;
    const explicitPitch = typeof body.voicePitch === 'number' ? body.voicePitch : undefined;
    const { formantPct, pitchSt } = resolveVoiceFormantAndPitch(voice, explicitFormant, explicitPitch);
    const rate = typeof body.rate === 'string' ? body.rate : '+0%';

    let text = typeof body.text === 'string' ? body.text.trim() : '';
    if (!text && episodeId) {
      const sc = readJson<{ scenes?: Array<{ narration?: string }> }>(resolve(OUTPUT_DIR, episodeId, 'script.json'));
      if (sc?.scenes?.length) {
        text = sc.scenes.map((s) => String(s.narration ?? '').trim()).filter(Boolean).join('\n');
      }
    }
    if (!text) {
      text = lang === 'en'
        ? 'At midnight, the unplugged television suddenly flickered to life in the dark room.'
        : 'Đúng nửa đêm, chiếc tivi cũ đã rút điện bỗng tự bật sáng giữa căn phòng tối.';
    }

    mkdirSync(TTS_CACHE_DIR, { recursive: true });
    let rawAudioBuf: Buffer | null = null;
    let modelUsed = requestedEngine;
    let fallbackNote = '';

    if (requestedEngine === 'gemini-tts') {
      const gem = await synthesizeWithGeminiTtsCache({
        fullText: text,
        voiceName: voice,
        styleId: voiceStyle,
        customStylePrompt: voiceStylePrompt,
        language: lang,
      });
      if (gem.ok && gem.audioBuffer) {
        rawAudioBuf = gem.audioBuffer;
        modelUsed = gem.modelUsed || 'gemini-3.8-flash-tts';
        if (gem.fromCache) fallbackNote = 'Cached SHA-256 (0 quota)';
        else if (gem.fallbackFrom?.length) fallbackNote = `Auto-fallback → ${modelUsed}`;
      } else {
        fallbackNote = gem.reason || 'Gemini TTS unavailable → fallback local';
      }
    }

    if (!rawAudioBuf) {
      const m = rate.trim().match(/^([+-]?\d+(?:\.\d+)?)%$/);
      const speed = m ? Math.max(0.7, Math.min(1.4, Number((1 + Number(m[1]) / 100).toFixed(2)))) : 1.0;
      const sampleText = text.split('\n')[0] || text;
      if (!lang.startsWith('en') && (requestedEngine === 'vieneu' || requestedEngine === 'gemini-tts')) {
        const one = await synthesizeWithVieNeuCache([{ text: sampleText, voiceId: voice, speed }], TTS_CACHE_DIR);
        rawAudioBuf = one.audio;
        modelUsed = 'VieNeu-TTS (Local 0đ)';
      } else {
        const one = await synthesizeWithCache([{ text: sampleText, voiceId: voice, speed }], TTS_CACHE_DIR);
        rawAudioBuf = one.audio;
        modelUsed = 'Edge Neural TTS (0đ)';
      }
    }

    const previewHash = createHash('sha256')
      .update(JSON.stringify({ modelUsed, voice, voiceStyle, voiceStylePrompt, voiceFx, formantPct, pitchSt, rate, text: text.slice(0, 200) }))
      .digest('hex')
      .slice(0, 16);
    const outName = `preview_${previewHash}.mp3`;
    const outFile = resolve(TTS_CACHE_DIR, outName);
    const tmpIn = resolve(TTS_CACHE_DIR, `_prev_in_${Date.now()}.mp3`);
    writeFileSync(tmpIn, rawAudioBuf);
    try {
      postProcessVoiceAudio({
        inPath: tmpIn,
        outPath: outFile,
        voiceFxId: voiceFx,
        formantPct,
        pitchSt,
      });
    } finally {
      try {
        unlinkSync(tmpIn);
      } catch {
        // ignore
      }
    }

    return sendJson(res, 200, {
      ok: true,
      audioUrl: `/media/tts-preview/${outName}?t=${Date.now()}`,
      previewFile: outName,
      modelUsed,
      fallbackNote,
      voiceFx,
      formantPct,
      pitchSt,
      quota: getGeminiTtsQuotaSnapshot(),
    });
  }

  if (method === 'POST' && path === '/api/voices/morph') {
    const body = await readBody(req);
    const name = String(body.name ?? '').trim();
    const voiceA = String(body.voiceA ?? 'Thiền Tâm Đức').trim();
    const voiceB = String(body.voiceB ?? 'Thiện Minh').trim();
    const styleVoice = String(body.styleVoice ?? voiceA).trim();
    const mix = Math.max(0, Math.min(1, Number(body.mix ?? 0.5)));
    const variation = Math.max(0, Math.min(0.25, Number(body.variation ?? 0.08)));
    const seed = Math.round(Number(body.seed ?? Date.now() % 10000));
    const formantPct = Math.max(-20, Math.min(20, Number(body.formantPct ?? 0)));
    const pitchSt = Math.max(-4, Math.min(4, Number(body.pitchSt ?? 0)));
    const category = String(body.category ?? 'horror') as BgmCategoryId;
    const gender = body.gender === 'female' ? 'female' : 'male';
    const recommendedRate = String(body.recommendedRate ?? '+0%');
    const previewOnly = Boolean(body.previewOnly);
    const sampleText = String(body.sampleText ?? 'Đúng nửa đêm, chiếc tivi cũ đã rút điện bỗng tự bật sáng giữa căn phòng tối.').trim();
    if (!name && !previewOnly) return sendJson(res, 400, { ok: false, error: 'Hãy đặt tên cho giọng lai mới.' });

    const targetName = previewOnly ? `_tmp_morph_${Date.now()}` : name;
    const venvPy = resolve(ROOT, '.venv-vieneu/bin/python');
    const morphScript = resolve(ROOT, 'core/tts/voice_morph.py');
    const morphProc = spawnSync(
      venvPy,
      [
        morphScript,
        'morph',
        '--name',
        targetName,
        '--voice-a',
        voiceA,
        '--voice-b',
        voiceB,
        '--style-voice',
        styleVoice,
        '--mix',
        String(mix),
        '--variation',
        String(variation),
        '--seed',
        String(seed),
        '--description',
        `Lai tạo ${voiceA} + ${voiceB} (style=${styleVoice}, formant=${formantPct}%, pitch=${pitchSt}st)`,
      ],
      { cwd: ROOT, encoding: 'utf8', timeout: 60_000 },
    );
    if (morphProc.status !== 0) {
      return sendJson(res, 500, { ok: false, error: morphProc.stderr || morphProc.stdout || 'Morph voice failed' });
    }

    mkdirSync(TTS_CACHE_DIR, { recursive: true });
    const prevName = `morph_${Date.now()}.mp3`;
    const prevPath = resolve(TTS_CACHE_DIR, prevName);
    const prevProc = spawnSync(
      venvPy,
      [
        morphScript,
        'preview',
        '--name',
        targetName,
        '--text',
        sampleText,
        '--out',
        prevPath,
        '--ffmpeg',
        ffmpegServerPath,
        '--formant',
        String(formantPct),
        '--pitch',
        String(pitchSt),
      ],
      { cwd: ROOT, encoding: 'utf8', timeout: 90_000 },
    );

    if (previewOnly) {
      deleteCustomVoice(targetName);
      if (prevProc.status !== 0) {
        return sendJson(res, 500, { ok: false, error: prevProc.stderr || prevProc.stdout || 'Preview morph failed' });
      }
      return sendJson(res, 200, {
        ok: true,
        audioUrl: `/media/tts-preview/${prevName}?t=${Date.now()}`,
      });
    }

    const customVoices = upsertCustomVoiceMeta({
      id: name,
      kind: 'morph',
      lang: 'vi',
      gender,
      category,
      yppTag: 'ypp_safe',
      sourceNote: `Lai tạo Apache-2.0 (${voiceA} ${Math.round((1 - mix) * 100)}% + ${voiceB} ${Math.round(mix * 100)}% · nhịp ${styleVoice} · Formant ${formantPct >= 0 ? '+' : ''}${formantPct}%)`,
      voiceA,
      voiceB,
      styleVoice,
      mix,
      formantPct,
      pitchSt,
      recommendedRate,
      createdAt: new Date().toISOString(),
    });
    return sendJson(res, 200, {
      ok: true,
      voiceId: name,
      audioUrl: prevProc.status === 0 ? `/media/tts-preview/${prevName}?t=${Date.now()}` : null,
      customVoices,
      voiceCatalog: { vi: listVoiceCatalog('vi'), en: listVoiceCatalog('en') },
    });
  }

  if (method === 'POST' && path === '/api/voices/clone') {
    const name = decodeURIComponent(String(url.searchParams.get('name') ?? '')).trim();
    const category = (url.searchParams.get('category') || 'horror') as BgmCategoryId;
    const gender = url.searchParams.get('gender') === 'female' ? 'female' : 'male';
    const rawYpp = url.searchParams.get('yppTag') || 'no_ypp';
    const yppTag: VoiceYppTag = rawYpp === 'ypp_safe' || rawYpp === 'ypp_ai_label' ? rawYpp : 'no_ypp';
    const formantPct = Math.max(-20, Math.min(20, Number(url.searchParams.get('formantPct') ?? 0)));
    const pitchSt = Math.max(-4, Math.min(4, Number(url.searchParams.get('pitchSt') ?? 0)));
    const previewFile = (url.searchParams.get('previewFile') || '').trim();
    const sourceNote = decodeURIComponent(String(url.searchParams.get('sourceNote') ?? '')).trim();
    if (!name) return sendJson(res, 400, { ok: false, error: 'Hãy nhập tên giọng riêng.' });

    const tmpSample = resolve(TTS_CACHE_DIR, `_clone_src_${Date.now()}.bin`);
    mkdirSync(TTS_CACHE_DIR, { recursive: true });
    try {
      if (previewFile) {
        const safePrev = safeJoin(TTS_CACHE_DIR, previewFile);
        if (!safePrev || !existsSync(safePrev)) {
          return sendJson(res, 404, { ok: false, error: 'Không tìm thấy file audio preview vừa tạo.' });
        }
        writeFileSync(tmpSample, readFileSync(safePrev));
      } else {
        const chunks: Buffer[] = [];
        let total = 0;
        const MAX_AUDIO = 20 * 1024 * 1024;
        await new Promise<void>((resolveReq, rejectReq) => {
          req.on('data', (chunk: Buffer) => {
            total += chunk.length;
            if (total > MAX_AUDIO) {
              rejectReq(new Error('File mẫu vượt quá 20MB'));
              req.destroy();
              return;
            }
            chunks.push(chunk);
          });
          req.on('end', () => resolveReq());
          req.on('error', rejectReq);
        });
        const buf = Buffer.concat(chunks);
        if (buf.length < 2048) return sendJson(res, 400, { ok: false, error: 'File mẫu quá ngắn hoặc rỗng.' });
        writeFileSync(tmpSample, buf);
      }

      // Trim cleanly to first 8s speech (eliminating leading silence) at 44.1kHz mono WAV for optimal VieNeu cloning
      const cleanWav = resolve(TTS_CACHE_DIR, `_clone_clean_${Date.now()}.wav`);
      try {
        execFileSync(ffmpegServerPath, [
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          tmpSample,
          '-af',
          'silenceremove=start_periods=1:start_duration=0.05:start_threshold=-40dB',
          '-t',
          '8',
          '-ar',
          '44100',
          '-ac',
          '1',
          cleanWav,
        ]);
        const venvPy = resolve(ROOT, '.venv-vieneu/bin/python');
        const morphScript = resolve(ROOT, 'core/tts/voice_morph.py');
        const cloneProc = spawnSync(
          venvPy,
          [morphScript, 'clone', '--name', name, '--ref-audio', cleanWav, '--gender', gender, '--description', sourceNote || 'Cloned sample'],
          { cwd: ROOT, encoding: 'utf8', timeout: 90_000 },
        );
        if (cloneProc.status !== 0) {
          return sendJson(res, 500, { ok: false, error: cloneProc.stderr || cloneProc.stdout || 'Clone voice failed' });
        }

        const prevOutName = `clone_${Date.now()}.mp3`;
        const prevOutPath = resolve(TTS_CACHE_DIR, prevOutName);
        const prevProc = spawnSync(
          venvPy,
          [
            morphScript,
            'preview',
            '--name',
            name,
            '--text',
            'Đúng nửa đêm, chiếc tivi cũ đã rút điện bỗng tự bật sáng giữa căn phòng tối.',
            '--out',
            prevOutPath,
            '--ffmpeg',
            ffmpegServerPath,
            '--formant',
            String(formantPct),
            '--pitch',
            String(pitchSt),
          ],
          { cwd: ROOT, encoding: 'utf8', timeout: 90_000 },
        );

        const customVoices = upsertCustomVoiceMeta({
          id: name,
          kind: 'clone',
          lang: 'vi',
          gender,
          category,
          yppTag,
          sourceNote: sourceNote || (previewFile ? 'Nhân bản từ Gemini TTS Preview' : 'Nhân bản từ file audio upload'),
          formantPct,
          pitchSt,
          createdAt: new Date().toISOString(),
        });
        return sendJson(res, 200, {
          ok: true,
          voiceId: name,
          audioUrl: prevProc.status === 0 ? `/media/tts-preview/${prevOutName}?t=${Date.now()}` : null,
          customVoices,
          voiceCatalog: { vi: listVoiceCatalog('vi'), en: listVoiceCatalog('en') },
        });
      } finally {
        if (existsSync(cleanWav)) unlinkSync(cleanWav);
      }
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
    } finally {
      if (existsSync(tmpSample)) {
        try {
          unlinkSync(tmpSample);
        } catch {
          // ignore
        }
      }
    }
  }

  const voiceDelMatch = /^\/api\/voices\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && voiceDelMatch) {
    const vid = decodeURIComponent(voiceDelMatch[1]);
    const customVoices = deleteCustomVoice(vid);
    return sendJson(res, 200, {
      ok: true,
      customVoices,
      voiceCatalog: { vi: listVoiceCatalog('vi'), en: listVoiceCatalog('en') },
    });
  }

  if (method === 'POST' && path === '/api/bgm/upload') {
    const origName = decodeURIComponent(String(req.headers['x-file-name'] ?? 'custom_bgm.mp3'));
    const category = (url.searchParams.get('category') || undefined) as BgmCategoryId | undefined;
    const licenseType = (url.searchParams.get('licenseType') || 'licensed_own') as BgmLicenseTypeId;
    const title = (url.searchParams.get('title') || '').trim() || undefined;
    const MAX_BGM = 30 * 1024 * 1024;
    const chunks: Buffer[] = [];
    let total = 0;
    try {
      await new Promise<void>((resolveReq, rejectReq) => {
        req.on('data', (chunk: Buffer) => {
          total += chunk.length;
          if (total > MAX_BGM) {
            rejectReq(new Error('File nhạc vượt quá 30MB'));
            req.destroy();
            return;
          }
          chunks.push(chunk);
        });
        req.on('end', () => resolveReq());
        req.on('error', rejectReq);
      });
      const buf = Buffer.concat(chunks);
      if (buf.length < 4096) return sendJson(res, 400, { ok: false, error: 'File nhạc quá nhỏ hoặc rỗng.' });
      const saved = saveUploadedBgm({ buffer: buf, originalName: origName, title, category, licenseType });
      return sendJson(res, 200, { ...saved, bgmTracks: listBgm(), bgmCatalog: listBgmCatalog() });
    } catch (err) {
      return sendJson(res, 400, { ok: false, error: err instanceof Error ? err.message : String(err) });
    }
  }

  if (method === 'GET' && path === '/api/ui-state') {
    const uiStatePath = resolve(ROOT, 'workspace/.studio_ui_state.json');
    const saved = readJson<Record<string, unknown>>(uiStatePath) ?? {};
    return sendJson(res, 200, { ok: true, state: saved });
  }

  if (method === 'POST' && path === '/api/ui-state') {
    const body = await readBody(req);
    const uiStatePath = resolve(ROOT, 'workspace/.studio_ui_state.json');
    const prev = readJson<Record<string, unknown>>(uiStatePath) ?? {};
    const incoming = body.state && typeof body.state === 'object' ? (body.state as Record<string, unknown>) : body;
    const next = { ...prev, ...incoming, updatedAt: Date.now() };
    mkdirSync(resolve(ROOT, 'workspace'), { recursive: true });
    writeFileSync(uiStatePath, JSON.stringify(next, null, 2));
    return sendJson(res, 200, { ok: true });
  }

  if (method === 'GET' && path === '/api/llm/config') {
    const s = readTrendSettings();
    return sendJson(res, 200, {
      ok: true,
      aiExecutionMode: s.aiExecutionMode ?? 'antigravity',
      geminiWebAutoPipeline: s.geminiWebAutoPipeline !== false,
      geminiWebEnhanced: s.geminiWebEnhanced !== false,
      geminiWebKeepOpen: s.geminiWebKeepOpen !== false,
      geminiWebStatus: getGeminiWebStatus(),
      antigravityBridgeStatus: getAntigravityBridgeStatus(),
    });
  }

  if (method === 'POST' && path === '/api/llm/config') {
    const body = await readBody(req);
    const mode = parseAiMode(body.aiExecutionMode);
    const saved = saveTrendSettings({
      aiExecutionMode: mode,
      geminiWebAutoPipeline: typeof body.geminiWebAutoPipeline === 'boolean' ? body.geminiWebAutoPipeline : undefined,
      geminiWebEnhanced: typeof body.geminiWebEnhanced === 'boolean' ? body.geminiWebEnhanced : undefined,
      geminiWebKeepOpen: typeof body.geminiWebKeepOpen === 'boolean' ? body.geminiWebKeepOpen : undefined,
    });
    return sendJson(res, 200, {
      ok: true,
      aiExecutionMode: saved.aiExecutionMode ?? 'antigravity',
      geminiWebAutoPipeline: saved.geminiWebAutoPipeline !== false,
      geminiWebEnhanced: saved.geminiWebEnhanced !== false,
      geminiWebKeepOpen: saved.geminiWebKeepOpen !== false,
      geminiWebStatus: getGeminiWebStatus(),
      antigravityBridgeStatus: getAntigravityBridgeStatus(),
    });
  }

  if (method === 'POST' && path === '/api/llm/antigravity/test') {
    const status = getAntigravityBridgeStatus();
    if (!status.connected) {
      return sendJson(res, 200, {
        ok: false,
        connected: false,
        status,
        error: 'Chưa có cầu nối Antigravity (thiếu ANTIGRAVITY_LS_ADDRESS / ANTIGRAVITY_CSRF_TOKEN). Hãy mở Terminal tích hợp trong Antigravity IDE và chạy ./scripts/env_node.sh npm run studio, hoặc chuyển sang Gemini Web.',
      });
    }
    const t0 = Date.now();
    try {
      const r = await fetch(`http://${process.env.ANTIGRAVITY_LS_ADDRESS}/product.v1.ConversationService/GetConversation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Connect-Protocol-Version': '1',
          'x-antigravity-csrf-token': String(process.env.ANTIGRAVITY_CSRF_TOKEN),
        },
        body: JSON.stringify({ conversationId: '00000000-0000-0000-0000-000000000000' }),
        signal: AbortSignal.timeout(2500),
      });
      // Any HTTP response (even 404/400 for dummy UUID) proves the Language Server bridge is reachable & authenticated
      if (r.status === 401 || r.status === 403) {
        return sendJson(res, 200, { ok: false, connected: false, status, error: `CSRF Token không hợp lệ (HTTP ${r.status}).` });
      }
      return sendJson(res, 200, { ok: true, connected: true, elapsedMs: Date.now() - t0, status });
    } catch (err) {
      return sendJson(res, 200, {
        ok: false,
        connected: false,
        status,
        error: `Không kết nối được tới Antigravity Bridge (${(err as Error).message}). Hãy khởi động lại Studio từ Terminal trong Antigravity IDE.`,
      });
    }
  }

  if (method === 'POST' && path === '/api/llm/antigravity/connect') {
    const body = await readBody(req);
    const address = String(body.address ?? '').trim().replace(/^https?:\/\//i, '');
    const token = String(body.token ?? '').trim();
    if (!address || !token) {
      return sendJson(res, 400, { ok: false, error: 'Vui lòng nhập đủ Địa chỉ Bridge (VD: 127.0.0.1:PORT) và CSRF Token.' });
    }
    process.env.ANTIGRAVITY_LS_ADDRESS = address;
    process.env.ANTIGRAVITY_CSRF_TOKEN = token;
    const projectId = String(body.projectId ?? '').trim();
    if (projectId) process.env.ANTIGRAVITY_PROJECT_ID = projectId;
    saveAntigravityBridgeCache(address, token, projectId || process.env.ANTIGRAVITY_PROJECT_ID);
    const status = getAntigravityBridgeStatus();
    return sendJson(res, 200, { ok: true, status });
  }

  if (method === 'GET' && path === '/api/llm/gemini-web/status') {
    return sendJson(res, 200, { ok: true, status: getGeminiWebStatus() });
  }

  if (method === 'POST' && path === '/api/llm/gemini-web/login') {
    try {
      const status = await openGeminiWebLogin();
      return sendJson(res, 200, { ok: true, status });
    } catch (err) {
      return sendJson(res, 200, { ok: false, error: (err as Error).message, status: getGeminiWebStatus() });
    }
  }

  if (method === 'POST' && path === '/api/llm/gemini-web/verify') {
    try {
      const status = await verifyGeminiWebLogin();
      return sendJson(res, 200, { ok: true, status });
    } catch (err) {
      return sendJson(res, 200, { ok: false, error: (err as Error).message, status: getGeminiWebStatus() });
    }
  }

  if (method === 'POST' && path === '/api/llm/gemini-web/test') {
    const result = await testGeminiWebConnection();
    return sendJson(res, 200, { ...result, status: getGeminiWebStatus() });
  }

  if (method === 'POST' && path === '/api/dub/translate') {
    const body = await readBody(req);
    const itemId = String(body.itemId ?? '').trim();
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    const settings = readTrendSettings();
    const effectiveMode = parseAiMode(body.mode) ?? (settings.aiExecutionMode ?? 'antigravity');
    const useGeminiWeb = effectiveMode === 'gemini_web' || effectiveMode === 'hybrid';

    if (useGeminiWeb) {
      const autoQa = body.autoQa === true;
      const runTranslate = async () => {
        try {
          const result = await translateDubViaGeminiWeb(
            itemId,
            opId ? (p, m) => setProgress(opId, 'dub-translate', p, m, 'running') : undefined,
            { autoQa, reflect: body.reflect !== false },
          );
          const refTag = result.reflectedCount ? ` · biên tập chuốt ${result.reflectedCount} câu` : '';
          const doneMsg = result.ok
            ? `Đã dịch v3 xong ${result.translatedCount}/${result.totalCount} câu${refTag}${result.qaScore !== undefined ? ` · QA ${result.qaScore}/100` : ''}!`
            : (result.error ?? 'Lỗi dịch');
          if (opId) setProgress(opId, 'dub-translate', 100, doneMsg, result.ok ? 'done' : 'error');
          return result;
        } catch (err) {
          const msg = (err as Error).message;
          if (opId) setProgress(opId, 'dub-translate', 100, msg, 'error');
          return { ok: false, translatedCount: 0, totalCount: 0, warnings: [], elapsedMs: 0, error: msg };
        }
      };
      if (opId) {
        setProgress(opId, 'dub-translate', 5, 'Đang gửi phụ đề + ảnh ngữ cảnh sang Gemini Web…', 'running');
        void runTranslate();
        return sendJson(res, 200, { ok: true, async: true, opId, engine: 'gemini_web' });
      }
      const result = await runTranslate();
      return sendJson(res, 200, { ...result, engine: 'gemini_web' });
    }

    // Antigravity mode
    const dub = readDub(itemId);
    const targetLang = dub.project?.targetLang ?? 'vi';
    const promptText = buildTranslatePrompt(itemId, targetLang);
    const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
    const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
    if (!addr || !token) {
      return sendJson(res, 200, { ok: false, engine: 'antigravity', fallbackCopy: true, promptText, reason: 'Chưa kết nối cầu nối Antigravity — đã sao chép lệnh dịch.' });
    }
    try {
      const reqBody: Record<string, unknown> = {
        title: `Dịch lồng tiếng: ${String(dub.project?.title ?? itemId).slice(0, 40)}`,
        model: 'pro',
        tags: ['studio-dub'],
        prompt: [{ text: promptText }],
      };
      if (process.env.ANTIGRAVITY_PROJECT_ID) reqBody.projectId = process.env.ANTIGRAVITY_PROJECT_ID;
      const r = await fetch(`http://${addr}/product.v1.ConversationService/CreateConversation`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Connect-Protocol-Version': '1', 'x-antigravity-csrf-token': token },
        body: JSON.stringify(reqBody),
      });
      const text = await r.text();
      if (!r.ok) return sendJson(res, 200, { ok: false, engine: 'antigravity', fallbackCopy: true, promptText, reason: `Antigravity HTTP ${r.status}: ${text.slice(0, 180)}` });
      const data = JSON.parse(text) as { conversation?: { id?: string } };
      if (data.conversation?.id) pinnedConversationId = data.conversation.id;
      return sendJson(res, 200, { ok: true, engine: 'antigravity', conversationId: data.conversation?.id ?? null, promptText });
    } catch (err) {
      return sendJson(res, 200, { ok: false, engine: 'antigravity', fallbackCopy: true, promptText, reason: (err as Error).message });
    }
  }

  if (method === 'POST' && path === '/api/dub/qa') {
    const body = await readBody(req);
    const itemId = String(body.itemId ?? '').trim();
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const autoFix = body.autoFix !== false;
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    const runQa = async () => {
      try {
        const result = await auditDubTranslationViaGeminiWeb(
          itemId,
          { autoFix },
          opId ? (p, m) => setProgress(opId, 'dub-qa', p, m, 'running') : undefined,
        );
        if (opId) {
          setProgress(
            opId,
            'dub-qa',
            100,
            result.ok ? `QA xong: ${result.report?.score ?? '--'}/100 · đã tự sửa ${result.fixedCount} câu` : (result.error ?? 'QA lỗi'),
            result.ok ? 'done' : 'error',
          );
        }
        return result;
      } catch (err) {
        const msg = (err as Error).message;
        if (opId) setProgress(opId, 'dub-qa', 100, msg, 'error');
        return { ok: false, fixedCount: 0, elapsedMs: 0, error: msg };
      }
    };
    if (opId) {
      setProgress(opId, 'dub-qa', 5, 'Đang gửi bản dịch sang Gemini Web kiểm định QA…', 'running');
      void runQa();
      return sendJson(res, 200, { ok: true, async: true, opId });
    }
    const result = await runQa();
    return sendJson(res, 200, result);
  }

  const autoFixQaMatch = /^\/api\/episodes\/([^/]+)\/auto-fix-qa$/.exec(path);
  if (method === 'POST' && autoFixQaMatch) {
    const id = decodeURIComponent(autoFixQaMatch[1]);
    const body = (await readBody(req).catch(() => ({}))) as Record<string, unknown>;
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const epDir = resolve(OUTPUT_DIR, id);
    if (!ID_RE.test(id) || !existsSync(epDir)) {
      return sendJson(res, 404, { ok: false, error: 'Tập không tồn tại' });
    }
    const sc = readJson<Record<string, unknown>>(resolve(epDir, 'script.json')) ?? {};
    if (sc.engine !== 'threejs-2d3d') {
      return sendJson(res, 400, { ok: false, error: 'Tự động Fix QA hiện hỗ trợ định dạng threejs-2d3d (0 AGY tok).' });
    }
    if (opId) {
      setProgress(opId, 'auto-fix-qa', 5, '🛠 Bước 1/4: Đang khởi chạy Tự động Fix QA (0 AGY tok)…', 'running', {
        phase: 'Bước 1/4: Local Alpha Repair',
        stepIndex: 1,
        stepTotal: 4,
      });
    }
    try {
      const enhanced = body.localOnly !== true && getGeminiWebStatus().loggedIn;
      const out = await runThreeJsStillsAndAestheticQa(id, {
        enhanced,
        autoFixQa: true,
        maxRounds: Math.max(1, Math.min(4, Number(body.maxRounds ?? 3))),
        onProgress: opId
          ? (p, m, meta) => setProgress(opId, 'auto-fix-qa', p, m, 'running', meta as Record<string, unknown> | undefined)
          : undefined,
      });
      const metrics = readJson<Record<string, unknown>>(resolve(epDir, 'qa_metrics.json')) ?? null;
      if (opId) {
        setProgress(opId, 'auto-fix-qa', 100, `Hoàn tất Auto-Fix QA: ${out.verdict}`, 'done', {
          phase: 'Hoàn tất',
          stepIndex: 4,
          stepTotal: 4,
          alphaChecked: out.alphaChecked,
          alphaRepaired: out.alphaRepaired,
          alphaRemoved: out.alphaRemoved,
          patchedLines: out.patchedLines,
          issuesBefore: out.issuesBefore,
          issuesAfter: out.issuesAfter,
        });
      }
      return sendJson(res, 200, { ...out, qaMetrics: metrics });
    } catch (err) {
      const msg = (err as Error).message;
      if (opId) setProgress(opId, 'auto-fix-qa', 100, msg, 'error');
      return sendJson(res, 500, { ok: false, error: msg });
    }
  }

  const blindQaMatch = /^\/api\/episodes\/([^/]+)\/blind-qa$/.exec(path);
  if (method === 'POST' && blindQaMatch) {
    const id = blindQaMatch[1];
    const body = await readBody(req);
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    if (!ID_RE.test(id) || !existsSync(resolve(OUTPUT_DIR, id))) {
      return sendJson(res, 404, { ok: false, error: 'Tập không tồn tại' });
    }
    if (opId) setProgress(opId, 'blind-qa', 6, 'Đang gửi ảnh Stills QA sang Gemini Web chấm điểm…', 'running');
    try {
      const out = await blindQaViaGeminiWeb(id, opId ? (p, m) => setProgress(opId, 'blind-qa', p, m, 'running') : undefined);
      if (opId) setProgress(opId, 'blind-qa', 100, out.ok ? `QA xong: ${out.qa?.verdict ?? 'DONE'}` : (out.error ?? 'QA lỗi'), out.ok ? 'done' : 'error');
      return sendJson(res, 200, out);
    } catch (err) {
      const msg = (err as Error).message;
      if (opId) setProgress(opId, 'blind-qa', 100, msg, 'error');
      return sendJson(res, 200, { ok: false, error: msg });
    }
  }

  const dubSegsMatch = /^\/api\/episodes\/([^/]+)\/dub-segments$/.exec(path);
  if (method === 'GET' && dubSegsMatch) {
    const epId = dubSegsMatch[1];
    const itemId = epId.replace(/^dub_/, '');
    const { project } = readDub(itemId);
    if (!project) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy dub_project.json cho tập này.' });
    const idsParam = (url.searchParams.get('ids') ?? '').trim();
    const idSet = idsParam
      ? new Set(idsParam.split(',').map((x) => Number(x.trim())).filter((n) => Number.isFinite(n)))
      : null;
    const segments = (idSet && idSet.size > 0)
      ? project.segments.filter((s) => idSet.has(s.id))
      : project.segments;
    return sendJson(res, 200, { ok: true, targetLang: project.targetLang, sourceLang: project.sourceLang, segments });
  }

  const dubFixMatch = /^\/api\/episodes\/([^/]+)\/dub-fix$/.exec(path);
  if (method === 'POST' && dubFixMatch) {
    const epId = dubFixMatch[1];
    const itemId = epId.replace(/^dub_/, '');
    const body = await readBody(req);
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const mode = body.mode === 'manual' ? 'manual' : 'gemini_web';
    const shouldRerender = body.rerender !== false;
    const { project } = readDub(itemId);
    if (!project) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy dub_project.json cho tập này.' });

    let updatedCount = 0;
    try {
      if (mode === 'gemini_web') {
        const segmentIds = Array.isArray(body.segmentIds) ? body.segmentIds.map(Number).filter((n) => Number.isFinite(n)) : [];
        if (!segmentIds.length) return sendJson(res, 400, { ok: false, error: 'Thiếu danh sách câu cần rút gọn.' });
        if (opId) setProgress(opId, 'dub-fix', 8, `Đang gửi ${segmentIds.length} câu quá dài sang Gemini Web…`, 'running');
        const resFix = await shortenDubSegmentsViaGeminiWeb(
          itemId,
          segmentIds,
          opId ? (p, m) => setProgress(opId, 'dub-fix', p, m, 'running') : undefined,
        );
        if (!resFix.ok) {
          if (opId) setProgress(opId, 'dub-fix', 100, resFix.error ?? 'Lỗi rút gọn', 'error');
          return sendJson(res, 200, resFix);
        }
        updatedCount = resFix.updatedCount;
      } else {
        const edits = Array.isArray(body.edits) ? (body.edits as Array<{ id: number; translated: string }>) : [];
        const map = new Map<number, string>();
        for (const row of edits) {
          if (row && typeof row.id === 'number' && typeof row.translated === 'string') {
            map.set(row.id, row.translated.trim());
          }
        }
        const nextProject: DubProject = {
          ...project,
          segments: project.segments.map((s) => (map.has(s.id) ? { ...s, translated: map.get(s.id)! } : s)),
        };
        saveDubProject(itemId, nextProject);
        updatedCount = map.size;
      }

      if (shouldRerender) {
        const projPath = resolve(dubDirFor(itemId), 'dub_project.json');
        const newVersion = Boolean(body.newVersion);
        const outFile = typeof body.outFile === 'string' && body.outFile.trim() ? body.outFile.trim() : '';
        const dubArgs = ['npm', 'run', 'dub:render', '--', '--project', projPath];
        if (newVersion) dubArgs.push('--new-version');
        if (outFile) dubArgs.push('--out-file', outFile);
        if (opId) setProgress(opId, 'dub-fix', 65, newVersion ? 'Đang render version mới (0 token)…' : 'Đang render lại video lồng tiếng (0 token)…', 'running');
        const renderResult = await new Promise<{ ok: boolean; error?: string }>((resolveRun) => {
          const child = spawn('./scripts/env_node.sh', dubArgs, { cwd: ROOT, env: process.env });
          const tail: string[] = [];
          let buf = '';
          child.stderr.on('data', (c: Buffer) => {
            buf += c.toString('utf8');
            const parts = buf.split(/\r?\n/);
            buf = parts.pop() ?? '';
            for (const line of parts) {
              const m = /^PROGRESS:(\d+):(.+)$/.exec(line.trim());
              if (m && opId) {
                const scaled = 65 + Math.round((Number(m[1]) / 100) * 33);
                setProgress(opId, 'dub-fix', Math.min(98, scaled), m[2], 'running');
              } else if (line.trim()) {
                tail.push(line.trim());
              }
            }
          });
          child.on('error', (err) => resolveRun({ ok: false, error: err.message }));
          child.on('close', (code) => resolveRun(code === 0 ? { ok: true } : { ok: false, error: tail.slice(-3).join(' ') || `dub:render thoát mã ${code}` }));
        });
        if (!renderResult.ok) {
          if (opId) setProgress(opId, 'dub-fix', 100, renderResult.error ?? 'Lỗi render lại', 'error');
          return sendJson(res, 200, { ok: false, updatedCount, error: renderResult.error });
        }
      }

      if (opId) setProgress(opId, 'dub-fix', 100, `Đã cập nhật ${updatedCount} câu & render lại thành công!`, 'done');
      return sendJson(res, 200, { ok: true, updatedCount, rerendered: shouldRerender });
    } catch (err) {
      const msg = (err as Error).message;
      if (opId) setProgress(opId, 'dub-fix', 100, msg, 'error');
      return sendJson(res, 200, { ok: false, error: msg });
    }
  }

  if (method === 'POST' && path === '/api/antigravity/start') {
    const brief = await readBody(req);
    const hasCustomPrompt = typeof brief.customPrompt === 'string' && brief.customPrompt.trim().length > 0;
    if (!hasCustomPrompt) saveBrief(brief);
    const settings = readTrendSettings();
    const forceAntigravity = Boolean(brief.forceAntigravity) || hasCustomPrompt;
    const effectiveMode = parseAiMode(brief.executionMode) ?? (settings.aiExecutionMode ?? 'antigravity');
    const briefEngine = String(brief.engine ?? 'hyperframes-remotion');
    const forceLegacyFullAg = Boolean(brief.forceLegacyFullAg);
    const isShadiaoOneTurnWriter =
      !hasCustomPrompt &&
      briefEngine === 'shadiao-bear' &&
      !forceLegacyFullAg &&
      (effectiveMode === 'hybrid' || effectiveMode === 'antigravity');

    const rawBatch = Array.isArray(brief.batchTopics)
      ? (brief.batchTopics as Array<unknown>)
          .map((x) => String(x ?? '').trim())
          .filter(Boolean)
          .slice(0, 10)
      : [];
    const baseEpId = sanitizeItemId(String(brief.episodeId ?? `ep_${Date.now().toString(36)}`));
    const batchItems =
      rawBatch.length >= 2 && briefEngine === 'shadiao-bear'
        ? rawBatch.map((topic, idx) => ({
            episodeId: sanitizeItemId(`${baseEpId}_${String(idx + 1).padStart(2, '0')}`),
            topic,
          }))
        : null;

    if (isShadiaoOneTurnWriter && !batchItems) {
      buildShadiaoWriterPack({ ...brief, episodeId: baseEpId });
    } else if (isShadiaoOneTurnWriter && batchItems) {
      for (const bi of batchItems) {
        buildShadiaoWriterPack({ ...brief, episodeId: bi.episodeId, topic: bi.topic });
      }
    }

    const promptText = hasCustomPrompt
      ? String(brief.customPrompt).trim()
      : batchItems && isShadiaoOneTurnWriter
        ? buildShadiaoBatchInlinePrompt(brief, batchItems)
        : buildPrompt(brief, effectiveMode);
    const useGeminiWeb = !forceAntigravity && shouldUseGeminiWebForEpisode(effectiveMode, briefEngine);
    const reqAutoMilestones =
      brief.autoMilestones && typeof brief.autoMilestones === 'object'
        ? (brief.autoMilestones as Record<string, boolean>)
        : undefined;

    if (useGeminiWeb) {
      const opId = typeof brief.opId === 'string' ? brief.opId.trim() : '';
      const enhanced = settings.geminiWebEnhanced !== false;
      const rawId = String(brief.episodeId ?? `ep_${Date.now().toString(36)}`);
      const safeEpId = sanitizeItemId(rawId);
      const autoPipeline = settings.geminiWebAutoPipeline !== false;
      const pauseAtStillsQa = Boolean(brief.pauseAtStillsQa);
      const guidedSteps = brief.guidedSteps !== false;
      const asyncQueue = brief.asyncQueue !== false;

      if (batchItems && batchItems.length >= 2) {
        const jobs = batchItems.map((bi) =>
          queueManager.enqueue({
            episodeId: bi.episodeId,
            title: bi.topic.slice(0, 90),
            engine: briefEngine,
            kind: 'create_gemini_web',
            pauseAtStillsQa,
            guidedSteps,
            autoMilestones: reqAutoMilestones,
            payload: {
              brief: { ...brief, episodeId: bi.episodeId, topic: bi.topic },
              enhanced,
              autoPipeline,
              guidedSteps,
              autoRender: brief.autoRender !== false && brief.mode === 'auto',
            },
          }),
        );
        return sendJson(res, 202, {
          ok: true,
          queued: true,
          batchCount: jobs.length,
          jobId: jobs[0]?.id,
          job: jobs[0],
          episodeId: jobs[0]?.episodeId,
          engine: 'gemini_web',
          promptText,
        });
      }

      if (asyncQueue) {
        const qJob = queueManager.enqueue({
          episodeId: safeEpId,
          title: String(brief.topic || brief.title || safeEpId).slice(0, 90),
          engine: briefEngine,
          kind: 'create_gemini_web',
          pauseAtStillsQa,
          guidedSteps,
          autoMilestones: reqAutoMilestones,
          payload: {
            brief: { ...brief, episodeId: safeEpId },
            enhanced,
            autoPipeline,
            guidedSteps,
            autoRender: brief.autoRender !== false && brief.mode === 'auto',
          },
        });
        if (opId) {
          opIdToQueueJob.set(qJob.id, { opId, kind: 'create-episode' });
          setProgress(opId, 'create-episode', 5, `Đã đưa tập ${safeEpId} vào Hàng đợi Gemini Web…`, 'running');
        }
        return sendJson(res, 202, {
          ok: true,
          queued: true,
          jobId: qJob.id,
          job: qJob,
          episodeId: safeEpId,
          engine: 'gemini_web',
          promptText,
        });
      }

      if (opId) setProgress(opId, 'create-episode', 5, `Đang khởi chạy Gemini Web${enhanced ? ' (Enhanced)' : ''} tạo kịch bản & pipeline…`, 'running');
      try {
        const result = await createEpisodeViaGeminiWeb(brief, {
          autoPipeline,
          guidedSteps,
          enhanced,
          onProgress: opId ? (p, m) => setProgress(opId, 'create-episode', p, m, 'running') : undefined,
        });
        if (opId) setProgress(opId, 'create-episode', 100, `Hoàn tất tập ${result.episodeId} bằng Gemini Web!`, 'done');
        return sendJson(res, 200, { ...result, engine: 'gemini_web', promptText });
      } catch (err) {
        const msg = (err as Error).message;
        if (opId) setProgress(opId, 'create-episode', 100, msg, 'error');
        return sendJson(res, 200, { ok: false, engine: 'gemini_web', fallbackCopy: true, promptText, reason: msg });
      }
    }
    const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
    const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
    const trackEpId = sanitizeItemId(String(brief.episodeId ?? ''));
    const enqueueHybridOrWatch = (convId?: string | null) => {
      if (hasCustomPrompt) return null;
      if (batchItems && batchItems.length >= 2 && isShadiaoOneTurnWriter) {
        const batchJobs = batchItems.map((bi) =>
          queueManager.enqueue({
            episodeId: bi.episodeId,
            title: bi.topic.slice(0, 90),
            engine: briefEngine,
            kind: 'hybrid_writer_local',
            pauseAtStillsQa: Boolean(brief.pauseAtStillsQa),
            guidedSteps: brief.guidedSteps !== false,
            autoMilestones: reqAutoMilestones,
            conversationId: convId ?? undefined,
            payload: {
              mode: brief.mode ?? 'auto',
              brief: { ...brief, episodeId: bi.episodeId, topic: bi.topic },
              autoRender: brief.autoRender !== false && brief.mode === 'auto',
              guidedSteps: brief.guidedSteps !== false,
            },
          }),
        );
        return batchJobs[0]?.id ?? null;
      }
      if (!trackEpId) return null;
      const qJob = queueManager.enqueue({
        episodeId: trackEpId,
        title: String(brief.topic || brief.title || trackEpId).slice(0, 90),
        engine: briefEngine,
        kind: isShadiaoOneTurnWriter ? 'hybrid_writer_local' : 'create_antigravity',
        pauseAtStillsQa: Boolean(brief.pauseAtStillsQa),
        guidedSteps: brief.guidedSteps !== false,
        autoMilestones: reqAutoMilestones,
        conversationId: convId ?? undefined,
        payload: {
          mode: brief.mode ?? 'proposal',
          brief: { ...brief, episodeId: trackEpId },
          autoRender: brief.autoRender !== false && brief.mode === 'auto',
          guidedSteps: brief.guidedSteps !== false,
        },
      });
      return qJob.id;
    };
    if (!addr || !token) {
      const queueJobId = isShadiaoOneTurnWriter ? enqueueHybridOrWatch(null) : null;
      return sendJson(res, 200, {
        ok: false,
        fallbackCopy: true,
        jobId: queueJobId,
        promptText,
        reason: hasCustomPrompt
          ? 'Studio chạy ngoài Antigravity — đã tạo lệnh mở rộng Engine mới, hãy dán vào chat Antigravity.'
          : isShadiaoOneTurnWriter
            ? 'Studio đã chuẩn bị gói 1-Turn & mở Hàng đợi chờ story.dsl. Hãy dán lệnh vào Antigravity!'
            : 'Studio không chạy bên trong Antigravity nên chưa có địa chỉ kết nối. Đã lưu brief, hãy dán lệnh vào chat.',
      });
    }
    try {
      const convTitle =
        typeof brief.title === 'string' && brief.title.trim()
          ? brief.title.trim()
          : `${batchItems ? `Batch ${batchItems.length} tập` : isShadiaoOneTurnWriter ? 'AGY 1-Turn (~18K)' : brief.mode === 'auto' ? 'Studio A–Z' : 'Studio'}: ${String(brief.episodeId ?? 'tập mới')}`;
      const body: Record<string, unknown> = {
        title: convTitle,
        model: isShadiaoOneTurnWriter ? 'flash' : 'pro',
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
      const convId = data.conversation?.id ?? null;
      if (convId) pinnedConversationId = convId;
      // Track fresh 1-video-1-chat conversation at 0 extra tokens via local artifact watcher
      const queueJobId = enqueueHybridOrWatch(convId);
      return sendJson(res, 200, { ok: true, conversationId: convId, jobId: queueJobId, promptText });
    } catch (err) {
      return sendJson(res, 200, { ok: false, fallbackCopy: true, promptText, reason: (err as Error).message });
    }
  }

  const epScriptMatch = /^\/api\/episodes\/([^/]+)\/script$/.exec(path);
  if (method === 'POST' && epScriptMatch) {
    const id = decodeURIComponent(epScriptMatch[1]);
    if (!ID_RE.test(id)) return sendJson(res, 400, { ok: false, error: 'ID tập không hợp lệ' });
    const dir = resolve(OUTPUT_DIR, id);
    const scriptPath = resolve(dir, 'script.json');
    if (!dir.startsWith(OUTPUT_DIR + sep) || !existsSync(scriptPath)) {
      return sendJson(res, 404, { ok: false, error: 'Không tìm thấy script.json của tập này' });
    }
    const body = await readBody(req);
    const current = readJson<Record<string, unknown>>(scriptPath) ?? {};

    // Full validated raw JSON replacement (for Advanced JSON editor / future custom engine keys)
    if (body.rawScript && typeof body.rawScript === 'object' && !Array.isArray(body.rawScript)) {
      const raw = body.rawScript as Record<string, unknown>;
      if (!Array.isArray(raw.scenes) || raw.scenes.length === 0) {
        return sendJson(res, 400, { ok: false, error: 'script.json phải có mảng scenes (ít nhất 1 cảnh).' });
      }
      writeFileSync(scriptPath, JSON.stringify(raw, null, 2));
      const tlPath = resolve(dir, 'timeline.json');
      const tlDoc = readJson<Record<string, unknown>>(tlPath);
      if (tlDoc) {
        if (raw.motion && typeof raw.motion === 'object') tlDoc.motion = raw.motion;
        if (raw.ai && typeof raw.ai === 'object') tlDoc.ai = raw.ai;
        if (typeof raw.world === 'string' && raw.world.trim()) tlDoc.world = raw.world.trim();
        writeFileSync(tlPath, JSON.stringify(tlDoc, null, 2));
      }
      return sendJson(res, 200, { ok: true, script: raw });
    }

    const next: Record<string, unknown> = JSON.parse(JSON.stringify(current));
    if (typeof body.title === 'string' && body.title.trim()) next.title = body.title.trim();
    if (typeof body.language === 'string' && body.language.trim()) next.language = body.language.trim();
    if (typeof body.world === 'string') next.world = body.world.trim() || undefined;
    if (typeof body.ttsEngine === 'string' && ['vieneu', 'edge', 'gemini-tts'].includes(body.ttsEngine)) {
      next.ttsEngine = body.ttsEngine;
    }
    if (typeof body.voice === 'string' && body.voice.trim()) next.voice = body.voice.trim();
    if (typeof body.voiceStyle === 'string') next.voiceStyle = body.voiceStyle.trim() || undefined;
    if (typeof body.voiceStylePrompt === 'string') next.voiceStylePrompt = body.voiceStylePrompt.trim() || undefined;
    if (typeof body.voiceFx === 'string') next.voiceFx = body.voiceFx.trim() || 'none';
    if (typeof body.voiceFormant === 'number' && Number.isFinite(body.voiceFormant)) {
      next.voiceFormant = Math.max(-20, Math.min(20, Number(body.voiceFormant)));
    }
    if (typeof body.voicePitch === 'number' && Number.isFinite(body.voicePitch)) {
      next.voicePitch = Math.max(-4, Math.min(4, Number(body.voicePitch)));
    }
    if (typeof body.bgm === 'string') next.bgm = body.bgm.trim() || undefined;
    if (typeof body.rate === 'string' && body.rate.trim()) next.rate = body.rate.trim();
    if (typeof body.targetDurationSec === 'number' && Number.isFinite(body.targetDurationSec)) {
      const d = Math.max(8, Math.min(1200, Math.round(body.targetDurationSec)));
      next.targetDurationSec = d;
      next.maxDurationSec = d <= 60 ? Math.min(59.5, d) : d;
    }

    // Generic dot-path configPatch driven by core/llm/engine_contracts.ts (works for ALL current & future engines!)
    if (body.configPatch && typeof body.configPatch === 'object' && !Array.isArray(body.configPatch)) {
      for (const [dotPath, val] of Object.entries(body.configPatch as Record<string, unknown>)) {
        if (dotPath === 'targetDurationSec' && typeof val === 'number' && Number.isFinite(val)) {
          const d = Math.max(8, Math.min(1200, Math.round(val)));
          next.targetDurationSec = d;
          next.maxDurationSec = d <= 60 ? Math.min(59.5, d) : d;
        } else {
          setNestedPath(next, dotPath, val);
        }
      }
    }

    if (Array.isArray(body.cast) || (body.cast && typeof body.cast === 'object')) {
      next.cast = body.cast;
    }
    if (Array.isArray(body.aiAnchors)) {
      const aiObj = (next.ai && typeof next.ai === 'object' ? { ...(next.ai as Record<string, unknown>) } : {}) as Record<string, unknown>;
      aiObj.anchors = body.aiAnchors;
      next.ai = aiObj;
    }

    if (Array.isArray(body.scenes)) {
      if (body.replaceScenes === true) {
        // Allows adding, deleting, reordering scenes while preserving existing untouched keys by id
        const origById = new Map<number, Record<string, unknown>>();
        if (Array.isArray(current.scenes)) {
          for (const orig of current.scenes as Array<Record<string, unknown>>) {
            origById.set(Number(orig.id), orig);
          }
        }
        next.scenes = (body.scenes as Array<Record<string, unknown>>).map((patch, idx) => {
          const base = typeof patch.id === 'number' && origById.has(patch.id)
            ? JSON.parse(JSON.stringify(origById.get(patch.id)))
            : {};
          const merged: Record<string, unknown> = { ...base, id: idx + 1 };
          if (patch.fieldPatch && typeof patch.fieldPatch === 'object' && !Array.isArray(patch.fieldPatch)) {
            for (const [dp, v] of Object.entries(patch.fieldPatch as Record<string, unknown>)) {
              setNestedPath(merged, dp, v);
            }
          }
          if (typeof patch.narration === 'string') merged.narration = patch.narration.trim();
          if (typeof patch.sfx === 'string') merged.sfx = patch.sfx.trim() || undefined;
          if (typeof patch.aiPrompt === 'string') setNestedPath(merged, 'aiShot.prompt', patch.aiPrompt.trim());
          return merged;
        });
      } else if (Array.isArray(current.scenes)) {
        const byId = new Map<number, Record<string, unknown>>();
        for (const s of body.scenes as Array<Record<string, unknown>>) {
          if (typeof s.id === 'number') byId.set(s.id, s);
        }
        next.scenes = (current.scenes as Array<Record<string, unknown>>).map((orig) => {
          const patch = byId.get(Number(orig.id));
          if (!patch) return orig;
          const merged: Record<string, unknown> = JSON.parse(JSON.stringify(orig));
          if (patch.fieldPatch && typeof patch.fieldPatch === 'object' && !Array.isArray(patch.fieldPatch)) {
            for (const [dp, v] of Object.entries(patch.fieldPatch as Record<string, unknown>)) {
              setNestedPath(merged, dp, v);
            }
          }
          if (typeof patch.narration === 'string') merged.narration = patch.narration.trim();
          if (typeof patch.sfx === 'string') merged.sfx = patch.sfx.trim() || undefined;
          if (typeof patch.aiPrompt === 'string' && orig.aiShot && typeof orig.aiShot === 'object') {
            merged.aiShot = { ...(orig.aiShot as Record<string, unknown>), prompt: patch.aiPrompt.trim() };
          }
          return merged;
        });
      }
    }

    writeFileSync(scriptPath, JSON.stringify(next, null, 2));
    // Sync compatible config fields (motion / ai / world) into timeline.json if already generated
    const tlPath = resolve(dir, 'timeline.json');
    const tlDoc = readJson<Record<string, unknown>>(tlPath);
    if (tlDoc) {
      let tlChanged = false;
      if (next.motion && typeof next.motion === 'object') {
        tlDoc.motion = next.motion;
        tlChanged = true;
      }
      if (next.ai && typeof next.ai === 'object') {
        tlDoc.ai = next.ai;
        tlChanged = true;
      }
      if (typeof next.world === 'string' && next.world.trim()) {
        tlDoc.world = next.world.trim();
        tlChanged = true;
      }
      if (tlChanged) writeFileSync(tlPath, JSON.stringify(tlDoc, null, 2));
    }
    return sendJson(res, 200, { ok: true, script: next });
  }

  const epCloneMatch = /^\/api\/episodes\/([^/]+)\/clone$/.exec(path);
  if (method === 'POST' && epCloneMatch) {
    const id = decodeURIComponent(epCloneMatch[1]);
    if (!ID_RE.test(id)) return sendJson(res, 400, { ok: false, error: 'ID tập không hợp lệ' });
    const srcDir = resolve(OUTPUT_DIR, id);
    const srcScriptPath = resolve(srcDir, 'script.json');
    if (!srcDir.startsWith(OUTPUT_DIR + sep) || !existsSync(srcScriptPath)) {
      return sendJson(res, 404, { ok: false, error: 'Không tìm thấy script.json của tập gốc để nhân bản.' });
    }
    const body = await readBody(req);
    const copyAnchors = body.copyAnchors !== false;
    const copyClips = body.copyClips === true;
    const customId = typeof body.newId === 'string' ? body.newId.trim() : '';
    const newId = customId && ID_RE.test(customId) && !existsSync(resolve(OUTPUT_DIR, customId))
      ? customId
      : nextScriptEpisodeCloneId(id);
    const destDir = resolve(OUTPUT_DIR, newId);
    if (!destDir.startsWith(OUTPUT_DIR + sep)) {
      return sendJson(res, 400, { ok: false, error: 'ID tập mới không hợp lệ.' });
    }
    mkdirSync(destDir, { recursive: true });
    const srcScript = readJson<Record<string, unknown>>(srcScriptPath) ?? {};
    const clonedScript: Record<string, unknown> = {
      ...JSON.parse(JSON.stringify(srcScript)),
      parentId: id,
    };
    const origTitle = String(srcScript.title ?? id);
    const suffixMatch = /_v(\d+)$/.exec(newId);
    if (suffixMatch && !origTitle.includes(`(v${suffixMatch[1]})`)) {
      clonedScript.title = `${origTitle.replace(/\s*\(v\d+\)\s*$/, '')} (v${suffixMatch[1]})`;
    }
    writeFileSync(resolve(destDir, 'script.json'), JSON.stringify(clonedScript, null, 2));

    // Optionally reuse generated AI anchors (and clips if requested) so user never pays twice
    const srcAnchors = resolve(srcDir, 'anchors');
    if (copyAnchors && existsSync(srcAnchors)) {
      cpSync(srcAnchors, resolve(destDir, 'anchors'), { recursive: true });
    }
    const srcClips = resolve(srcDir, 'clips');
    if (copyClips && existsSync(srcClips)) {
      cpSync(srcClips, resolve(destDir, 'clips'), { recursive: true });
    }
    return sendJson(res, 200, { ok: true, sourceId: id, newId, script: clonedScript });
  }

  const epAiEditMatch = /^\/api\/episodes\/([^/]+)\/ai-edit-prompt$/.exec(path);
  if (method === 'POST' && epAiEditMatch) {
    const id = decodeURIComponent(epAiEditMatch[1]);
    if (!ID_RE.test(id)) return sendJson(res, 400, { ok: false, error: 'ID tập không hợp lệ' });
    const scriptPath = resolve(OUTPUT_DIR, id, 'script.json');
    const sc = readJson<Record<string, unknown>>(scriptPath);
    if (!sc) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy script.json.' });
    const body = await readBody(req);
    const instruction = String(body.instruction ?? '').trim()
      || 'Nâng cấp kịch bản & hình ảnh theo chuẩn Engine Contract mới nhất, tối ưu nhịp kể và giữ nhất quán nhân vật/bối cảnh.';
    const engine = String(sc.engine ?? 'threejs-2d3d');
    const contract = getEngineContract(engine);
    const addendum = buildAntigravityEngineAddendum(engine);
    const promptLines = [
      `Hãy chỉnh sửa / nâng cấp tập video "${id}" (${String(sc.title ?? id)}) tại workspace/output/${id}/script.json${addendum}`,
      `Engine: ${engine} (v${contract.version}).`,
      `Yêu cầu chỉnh sửa của người dùng: ${instruction}`,
      contract.quickRefPath ? `Đọc tài liệu chuẩn mới nhất tại: ${contract.quickRefPath}` : '',
      `Quy tắc bắt buộc:`,
      ...contract.promptRules.map((r) => `- ${r}`),
      `Sau khi cập nhật script.json (và file world/assets nếu cần), hãy chạy ./scripts/env_node.sh npm run validate -- --script workspace/output/${id}/script.json và audio:preview để xác nhận sạch lỗi.`,
    ].filter(Boolean);
    return sendJson(res, 200, { ok: true, engine, promptText: promptLines.join('\n') });
  }

  const epDeleteMatch = /^\/api\/episodes\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && epDeleteMatch) {
    const id = decodeURIComponent(epDeleteMatch[1]);
    if (!ID_RE.test(id)) {
      return sendJson(res, 400, { ok: false, error: 'ID tập không hợp lệ' });
    }
    const dir = resolve(OUTPUT_DIR, id);
    const recapDir = resolve(RECAP_DIR, id);
    const dubDirDirect = resolve(DUB_DIR, id);
    const hasOut = dir.startsWith(OUTPUT_DIR + sep) && existsSync(dir);
    const hasRecap = recapDir.startsWith(RECAP_DIR + sep) && existsSync(recapDir);
    const hasDub = dubDirDirect.startsWith(DUB_DIR + sep) && existsSync(dubDirDirect);
    if (!hasOut && !hasRecap && !hasDub) {
      return sendJson(res, 404, { ok: false, error: 'Tập không tồn tại' });
    }
    if (
      [...jobs.values()].some((j) => j.episodeId === id && j.status === 'running') ||
      Boolean(queueManager.hasActiveJobForEpisode(id))
    ) {
      return sendJson(res, 409, { ok: false, error: 'Tập này đang chạy lệnh, hãy chờ xong trước khi xóa.' });
    }
    try {
      const dubMeta = hasOut ? readJson<{ itemId?: string }>(resolve(dir, 'dub_meta.json')) : null;
      const recapMeta = hasOut ? readJson<{ itemId?: string }>(resolve(dir, 'recap_meta.json')) : null;
      if (hasOut) rmSync(dir, { recursive: true, force: true });
      if (hasDub) rmSync(dubDirDirect, { recursive: true, force: true });
      if (dubMeta?.itemId && ID_RE.test(dubMeta.itemId)) {
        const dubDir = resolve(ROOT, 'workspace/dub', dubMeta.itemId);
        const dubRoot = resolve(ROOT, 'workspace/dub');
        if (dubDir.startsWith(dubRoot + sep) && existsSync(dubDir)) {
          rmSync(dubDir, { recursive: true, force: true });
        }
      }
      if (hasRecap) rmSync(recapDir, { recursive: true, force: true });
      if (recapMeta?.itemId && ID_RE.test(recapMeta.itemId)) {
        const rDir = recapDirFor(recapMeta.itemId);
        if (rDir.startsWith(RECAP_DIR + sep) && existsSync(rDir)) {
          rmSync(rDir, { recursive: true, force: true });
        }
      }
      return sendJson(res, 200, { ok: true, deletedId: id });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err instanceof Error ? err.message : String(err) });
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
      return sendJson(res, 400, { ok: false, error: 'Tập chưa có timeline.json Video AI' });
    }
    const chainResult = extractEpisodeChainFrames(timeline, dir);
    return sendJson(res, 200, { ok: true, ...chainResult, aiStatus: buildAiStatus(id) });
  }

  const aiFlowAutomateMatch = /^\/api\/episodes\/([^/]+)\/ai-flow-automate$/.exec(path);
  if (method === 'POST' && aiFlowAutomateMatch) {
    const id = aiFlowAutomateMatch[1];
    if (!ID_RE.test(id) || !existsSync(resolve(OUTPUT_DIR, id))) {
      return sendJson(res, 404, { ok: false, error: 'Tập không tồn tại' });
    }
    const body = (await readBody(req).catch(() => ({}))) as { sceneIds?: number[]; syncOnly?: boolean; opId?: string; asyncQueue?: boolean; autoRenderAfter?: boolean };
    const opId = typeof body.opId === 'string' && body.opId.trim() ? body.opId.trim() : '';
    const syncOnly = Boolean(body.syncOnly);
    const sceneIds = Array.isArray(body.sceneIds)
      ? body.sceneIds.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
      : undefined;
    const dir = resolve(OUTPUT_DIR, id);
    if (body.asyncQueue) {
      const sc = readJson<{ title?: string }>(resolve(dir, 'script.json'));
      const qJob = queueManager.enqueue({
        episodeId: id,
        title: sc?.title || id,
        engine: 'ai-video',
        kind: 'ai_flow',
        payload: { sceneIds, syncOnly, autoRenderAfter: body.autoRenderAfter !== false },
      });
      if (opId) {
        opIdToQueueJob.set(qJob.id, { opId, kind: 'flow-automate' });
        setProgress(opId, 'flow-automate', 3, 'Đã đưa Google Flow vào hàng đợi…', 'running');
      }
      return sendJson(res, 202, { ok: true, queued: true, jobId: qJob.id, job: qJob, aiStatus: buildAiStatus(id) });
    }
    if (isFlowAutomationBusy()) {
      return sendJson(res, 409, { ok: false, error: 'Google Flow Playwright đang chạy. Hãy chờ hoàn tất.' });
    }
    if (opId) {
      setProgress(
        opId,
        'flow-automate',
        3,
        syncOnly ? 'Đang mở Project Google Flow để kiểm tra & đồng bộ clip đã xong…' : 'Đang khởi động Chrome Playwright mở Google Flow…',
        'running',
      );
    }
    try {
      const result = await automateGoogleFlowEpisode({
        episodeId: id,
        episodeDir: dir,
        sceneIds,
        syncOnly,
        onProgress: opId ? (pct, msg) => setProgress(opId, 'flow-automate', pct, msg, 'running') : undefined,
      });
      if (opId) {
        setProgress(
          opId,
          'flow-automate',
          100,
          result.message,
          result.ok ? 'done' : 'error',
        );
      }
      return sendJson(res, result.ok || result.needsLogin ? 200 : 500, {
        ...result,
        aiStatus: buildAiStatus(id),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (opId) setProgress(opId, 'flow-automate', 100, msg, 'error');
      return sendJson(res, 500, { ok: false, error: msg, aiStatus: buildAiStatus(id) });
    }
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

  /* ---------- Multi-Thread Render Queue & Checkpoint API ---------- */
  if (method === 'GET' && path === '/api/queue') {
    return sendJson(res, 200, { ok: true, ...queueManager.getSnapshot() });
  }

  if (method === 'GET' && path === '/api/queue/stream') {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders?.();
    const pushSnap = (snap: unknown) => {
      try {
        res.write(`event: snapshot\ndata: ${JSON.stringify(snap)}\n\n`);
      } catch {
        // ignore disconnected client
      }
    };
    pushSnap(queueManager.getSnapshot());
    const onSnap = (snap: unknown) => pushSnap(snap);
    queueManager.on('snapshot', onSnap);
    const ping = setInterval(() => {
      try {
        res.write(`: ping ${Date.now()}\n\n`);
      } catch {
        // ignore
      }
    }, 15_000);
    req.on('close', () => {
      clearInterval(ping);
      queueManager.off('snapshot', onSnap);
    });
    return;
  }

  if (method === 'POST' && path === '/api/queue/enqueue') {
    const body = await readBody(req);
    const episodeId = sanitizeItemId(String(body.episodeId ?? ''));
    const kind = String(body.kind ?? 'episode_pipeline') as QueueJobKind;
    if (!episodeId) return sendJson(res, 400, { ok: false, error: 'Thiếu episodeId hợp lệ' });
    const existing = queueManager.hasActiveJobForEpisode(episodeId);
    if (existing && !body.allowDuplicate) {
      return sendJson(res, 409, {
        ok: false,
        error: `Tập "${episodeId}" đã có tiến trình đang chạy/chờ trong hàng đợi.`,
        jobId: existing.id,
      });
    }
    const dir = resolve(OUTPUT_DIR, episodeId);
    const sc = readJson<{ title?: string; engine?: string }>(resolve(dir, 'script.json'));
    const tl = readJson<{ title?: string; engine?: string }>(resolve(dir, 'timeline.json'));
    const reqObj: EnqueueRequest = {
      episodeId,
      title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : (sc?.title ?? tl?.title ?? episodeId),
      engine: typeof body.engine === 'string' && body.engine.trim() ? body.engine.trim() : (sc?.engine ?? tl?.engine),
      kind,
      priority: typeof body.priority === 'number' ? body.priority : 0,
      projectDir: typeof body.projectDir === 'string' ? body.projectDir : undefined,
      pauseAtStillsQa: Boolean(body.pauseAtStillsQa),
      payload: body.payload && typeof body.payload === 'object' ? (body.payload as Record<string, unknown>) : {},
    };
    const job = queueManager.enqueue(reqObj);
    return sendJson(res, 202, { ok: true, jobId: job.id, job });
  }

  if (method === 'POST' && path === '/api/queue/settings') {
    const body = await readBody(req);
    const settings = queueManager.updateSettings(body as Partial<QueueSettings>);
    return sendJson(res, 200, { ok: true, settings, hardware: queueManager.getHardwareTelemetry(true) });
  }

  if (method === 'POST' && path === '/api/queue/resume-all') {
    return sendJson(res, 200, { ok: true, ...queueManager.resumeAll() });
  }

  if (method === 'POST' && path === '/api/queue/clear-done') {
    return sendJson(res, 200, { ok: true, ...queueManager.clearDone() });
  }

  const qStopMatch = /^\/api\/queue\/([^/]+)\/stop$/.exec(path);
  if (method === 'POST' && qStopMatch) {
    const out = await queueManager.stopJob(decodeURIComponent(qStopMatch[1]));
    return sendJson(res, out.ok ? 200 : 404, out);
  }

  const qResumeMatch = /^\/api\/queue\/([^/]+)\/resume$/.exec(path);
  if (method === 'POST' && qResumeMatch) {
    const body = (await readBody(req).catch(() => ({}))) as {
      retryStepIndex?: unknown;
      briefPatch?: unknown;
      resetDownstream?: unknown;
    };
    const retryStepIndex =
      typeof body.retryStepIndex === 'number' && Number.isFinite(body.retryStepIndex)
        ? body.retryStepIndex
        : undefined;
    const briefPatch =
      body.briefPatch && typeof body.briefPatch === 'object' && !Array.isArray(body.briefPatch)
        ? (body.briefPatch as Record<string, unknown>)
        : undefined;
    const resetDownstream = typeof body.resetDownstream === 'boolean' ? body.resetDownstream : undefined;
    const out = queueManager.resumeJob(decodeURIComponent(qResumeMatch[1]), {
      retryStepIndex,
      briefPatch,
      resetDownstream,
    });
    return sendJson(res, out.ok ? 200 : 400, out);
  }

  const qPrioMatch = /^\/api\/queue\/([^/]+)\/priority$/.exec(path);
  if (method === 'POST' && qPrioMatch) {
    const out = queueManager.prioritizeJob(decodeURIComponent(qPrioMatch[1]));
    return sendJson(res, out.ok ? 200 : 404, out);
  }

  const qCleanMatch = /^\/api\/queue\/([^/]+)\/cleanup-temp$/.exec(path);
  if (method === 'POST' && qCleanMatch) {
    const out = queueManager.cleanupTemp(decodeURIComponent(qCleanMatch[1]));
    return sendJson(res, out.ok ? 200 : 400, out);
  }

  const qLogMatch = /^\/api\/queue\/([^/]+)\/log$/.exec(path);
  if (method === 'GET' && qLogMatch) {
    const id = decodeURIComponent(qLogMatch[1]);
    return sendJson(res, 200, { ok: true, jobId: id, log: queueManager.getJobLog(id) });
  }

  const qStepAutoMatch = /^\/api\/queue\/([^/]+)\/step-auto$/.exec(path);
  if (method === 'POST' && qStepAutoMatch) {
    const id = decodeURIComponent(qStepAutoMatch[1]);
    const body = (await readBody(req).catch(() => ({}))) as { milestoneKey?: string; auto?: boolean };
    const mk = body.milestoneKey;
    if (mk !== 'story' && mk !== 'audio' && mk !== 'assets' && mk !== 'stills') {
      return sendJson(res, 400, { ok: false, error: 'milestoneKey không hợp lệ' });
    }
    const out = queueManager.setJobMilestoneAuto(id, mk, Boolean(body.auto));
    return sendJson(res, out.ok ? 200 : 400, out);
  }

  const qDelMatch = /^\/api\/queue\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && qDelMatch) {
    const out = queueManager.removeJob(decodeURIComponent(qDelMatch[1]));
    return sendJson(res, out.ok ? 200 : 400, out);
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
    const existingActive = queueManager.hasActiveJobForEpisode(episodeId);
    if (existingActive) {
      return sendJson(res, 409, { ok: false, error: 'Tập này đang chạy hoặc đang chờ trong hàng đợi', jobId: existingActive.id });
    }
    const dir = resolve(OUTPUT_DIR, episodeId);
    const sc = readJson<{ title?: string; engine?: string }>(resolve(dir, 'script.json'));
    const tl = readJson<{ title?: string; engine?: string }>(resolve(dir, 'timeline.json'));
    const engine = sc?.engine ?? tl?.engine ?? 'threejs-2d3d';
    const qJob = queueManager.enqueue({
      episodeId,
      title: sc?.title ?? tl?.title ?? episodeId,
      engine,
      kind: 'episode_action',
      payload: {
        action,
        confirmPaid: Boolean(body.confirmPaid),
        allowPlaceholder: Boolean(body.allowPlaceholder),
        newVersion: Boolean(body.newVersion),
        outFile: typeof body.outFile === 'string' && body.outFile.trim() ? body.outFile.trim() : undefined,
      },
    });
    const cmdStr = qJob.steps[0]?.npmArgs ? `./scripts/env_node.sh npm ${qJob.steps[0].npmArgs.join(' ')}` : action;
    return sendJson(res, 200, { ok: true, queued: true, jobId: qJob.id, job: qJob, command: cmdStr });
  }

  const renameVerMatch = /^\/api\/episodes\/([^/]+)\/versions\/rename$/.exec(path);
  if (method === 'POST' && renameVerMatch) {
    const id = decodeURIComponent(renameVerMatch[1]);
    if (!ID_RE.test(id)) return sendJson(res, 400, { ok: false, error: 'ID tập không hợp lệ' });
    const body = await readBody(req);
    const from = String(body.from ?? '');
    const to = String(body.to ?? '');
    const out = renameVideoVersion(resolve(OUTPUT_DIR, id), from, to);
    return sendJson(res, 200, out);
  }

  const jobMatch = /^\/api\/jobs\/([^/]+)$/.exec(path);
  if (method === 'GET' && jobMatch) {
    const qj = queueManager.getJob(jobMatch[1]);
    if (qj) {
      const legacyStatus =
        qj.status === 'done'
          ? 'done'
          : qj.status === 'running' || qj.status === 'queued' || qj.status === 'stopping'
            ? 'running'
            : 'failed';
      const step0 = qj.steps[qj.currentStepIndex] ?? qj.steps[0];
      return sendJson(res, 200, {
        ok: true,
        job: {
          id: qj.id,
          episodeId: qj.episodeId,
          action: step0?.id ?? qj.kind,
          command: step0?.npmArgs ? `./scripts/env_node.sh npm ${step0.npmArgs.join(' ')}` : qj.detail,
          status: legacyStatus,
          queueStatus: qj.status,
          exitCode: step0?.exitCode ?? (legacyStatus === 'done' ? 0 : null),
          startedAt: qj.startedAt ?? qj.createdAt,
          finishedAt: qj.finishedAt,
          output: qj.outputTail || qj.detail,
          queueJob: qj,
        },
      });
    }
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

  /* ---------- Trend Radar & Format Registry APIs ---------- */
  if (method === 'GET' && path === '/api/trends/providers') {
    return sendJson(res, 200, {
      ok: true,
      providers: PROVIDER_CATALOG,
      regions: REGION_CATALOG,
      niches: listAllNiches(),
      cacheStats: getTrendCacheStats(),
      settings: readTrendSettings(),
      envKeys: {
        youtube: Boolean(process.env.YOUTUBE_API_KEY?.trim()),
        douyinDocker: Boolean(process.env.DOUYIN_API_BASE_URL?.trim()),
        redditOauth: Boolean(process.env.REDDIT_CLIENT_ID?.trim() && process.env.REDDIT_CLIENT_SECRET?.trim()),
        apify: Boolean(process.env.APIFY_TOKEN?.trim()),
      },
    });
  }

  if (method === 'POST' && path === '/api/trends/settings') {
    const body = await readBody(req);
    let platformRegionsPatch: Partial<Record<PlatformId, string>> | undefined;
    if (body.platformRegions && typeof body.platformRegions === 'object' && !Array.isArray(body.platformRegions)) {
      platformRegionsPatch = {};
      for (const [k, v] of Object.entries(body.platformRegions as Record<string, unknown>)) {
        const cleanVal = String(v ?? '').trim().toUpperCase();
        if (cleanVal && cleanVal !== 'INHERIT') {
          platformRegionsPatch[k as PlatformId] = cleanVal;
        }
      }
    }
    const saved = saveTrendSettings({
      aiExecutionMode: parseAiMode(body.aiExecutionMode),
      geminiWebAutoPipeline: typeof body.geminiWebAutoPipeline === 'boolean' ? body.geminiWebAutoPipeline : undefined,
      geminiWebEnhanced: typeof body.geminiWebEnhanced === 'boolean' ? body.geminiWebEnhanced : undefined,
      geminiWebKeepOpen: typeof body.geminiWebKeepOpen === 'boolean' ? body.geminiWebKeepOpen : undefined,
      geminiApiKey: typeof body.geminiApiKey === 'string' ? body.geminiApiKey.trim() : undefined,
      geminiVisionModel: typeof body.geminiVisionModel === 'string' ? body.geminiVisionModel.trim() : undefined,
      youtubeApiKey: typeof body.youtubeApiKey === 'string' ? body.youtubeApiKey.trim() : undefined,
      redditClientId: typeof body.redditClientId === 'string' ? body.redditClientId.trim() : undefined,
      redditClientSecret: typeof body.redditClientSecret === 'string' ? body.redditClientSecret.trim() : undefined,
      douyinApiBaseUrl: typeof body.douyinApiBaseUrl === 'string' ? body.douyinApiBaseUrl.trim() : undefined,
      apifyToken: typeof body.apifyToken === 'string' ? body.apifyToken.trim() : undefined,
      autoScanMinutes: typeof body.autoScanMinutes === 'number' ? Math.max(0, Math.round(body.autoScanMinutes)) : undefined,
      defaultRegion: typeof body.defaultRegion === 'string' ? body.defaultRegion.trim().toUpperCase() : undefined,
      ...(platformRegionsPatch !== undefined ? { platformRegions: platformRegionsPatch } : {}),
    });
    return sendJson(res, 200, { ok: true, settings: saved, geminiWebStatus: getGeminiWebStatus() });
  }

  if (method === 'GET' && path === '/api/trends/list') {
    const platformsRaw = (url.searchParams.get('platforms') ?? '').trim();
    const settings = readTrendSettings();
    const filter: TrendScanFilter = {
      platforms: platformsRaw ? (platformsRaw.split(',').map((s) => s.trim()).filter(Boolean) as PlatformId[]) : undefined,
      query: url.searchParams.get('q') ?? undefined,
      nicheId: url.searchParams.get('nicheId') ?? undefined,
      category: url.searchParams.get('category') ?? undefined,
      region: url.searchParams.get('region') ?? undefined,
      platformRegions: settings.platformRegions,
      contentKind: (url.searchParams.get('contentKind') as TrendScanFilter['contentKind']) ?? 'video',
      timeRange: (url.searchParams.get('timeRange') as TrendScanFilter['timeRange']) ?? undefined,
      durationBucket: (url.searchParams.get('duration') as TrendScanFilter['durationBucket']) ?? undefined,
      minHotScore: Number(url.searchParams.get('minHot') ?? 0) || undefined,
      minOutlier: Number(url.searchParams.get('minOutlier') ?? 0) || undefined,
      minAiScore: Number(url.searchParams.get('minAi') ?? 0) || undefined,
      monetization: (url.searchParams.get('monetization') as TrendScanFilter['monetization']) ?? undefined,
      studioReady: (url.searchParams.get('studioReady') as TrendScanFilter['studioReady']) ?? undefined,
      sortBy: (url.searchParams.get('sortBy') as TrendScanFilter['sortBy']) ?? 'hotScore',
      sortDir: (url.searchParams.get('sortDir') as TrendScanFilter['sortDir']) ?? 'desc',
      page: Number(url.searchParams.get('page') ?? 1) || 1,
      pageSize: Number(url.searchParams.get('pageSize') ?? 30) || 30,
    };
    return sendJson(res, 200, { ...listTrendsFromCache(filter), cacheStats: getTrendCacheStats() });
  }

  if (method === 'GET' && path === '/api/trends/cache/stats') {
    return sendJson(res, 200, { ok: true, stats: getTrendCacheStats() });
  }

  if (method === 'POST' && path === '/api/trends/cache/clear') {
    const body = await readBody(req);
    const validScopes = new Set(['scan', 'vision', 'summary', 'inspected', 'dna', 'all_light', 'all']);
    const scopeRaw = String(body.scope ?? 'scan');
    const scope = (validScopes.has(scopeRaw) ? scopeRaw : 'scan') as
      | 'scan'
      | 'vision'
      | 'summary'
      | 'inspected'
      | 'dna'
      | 'all_light'
      | 'all';
    const out = clearTrendCache(scope);
    return sendJson(res, 200, out);
  }

  if (method === 'GET' && path === '/api/trends/niches') {
    return sendJson(res, 200, { ok: true, niches: listAllNiches() });
  }

  if (method === 'POST' && path === '/api/trends/niches') {
    const body = await readBody(req);
    const name = String(body.name ?? '').trim();
    const rawKeywords = Array.isArray(body.keywords)
      ? body.keywords.map(String)
      : String(body.keywords ?? name)
          .split(/[,;\n]+/)
          .map((s) => s.trim())
          .filter(Boolean);
    const saved = saveCustomNiche({
      id: typeof body.id === 'string' ? body.id : undefined,
      name,
      nameEn: typeof body.nameEn === 'string' ? body.nameEn : undefined,
      icon: typeof body.icon === 'string' ? body.icon : undefined,
      keywords: rawKeywords,
      preferredRegion: typeof body.preferredRegion === 'string' ? body.preferredRegion : undefined,
    });
    return sendJson(res, 200, { ok: true, niche: saved, niches: listAllNiches() });
  }

  if (method === 'DELETE' && path.startsWith('/api/trends/niches/')) {
    const id = decodeURIComponent(path.slice('/api/trends/niches/'.length));
    const removed = deleteCustomNiche(id);
    return sendJson(res, 200, { ok: removed, niches: listAllNiches() });
  }

  if (method === 'POST' && path === '/api/trends/niches/discover') {
    const body = await readBody(req);
    const out = await discoverNicheIdeas({
      seed: typeof body.seed === 'string' ? body.seed : '',
      region: typeof body.region === 'string' ? body.region : 'US',
    });
    return sendJson(res, 200, out);
  }

  if (method === 'POST' && path === '/api/trends/niches/score') {
    const body = await readBody(req);
    const keyword = String(body.keyword ?? '').trim();
    if (!keyword) return sendJson(res, 400, { ok: false, error: 'Thiếu từ khóa ngách.' });
    const out = await scoreNicheOpportunity({
      keyword,
      region: typeof body.region === 'string' ? body.region : 'US',
    });
    return sendJson(res, 200, out);
  }

  /* ---------- Localization: transcript → translate → dub & subs (Tab 1) ---------- */
  if (method === 'POST' && path === '/api/dub/extract') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    if (body.asyncQueue) {
      const qJob = queueManager.enqueue({
        episodeId: dubIdFor(itemId),
        title: `Dub Extract: ${itemId}`,
        engine: 'localized-dub',
        kind: 'dub_extract',
        projectDir: dubDirFor(itemId),
        payload: {
          itemId,
          url: typeof body.url === 'string' ? body.url.trim() : undefined,
          separate: body.separate === true,
          ocr: body.ocr !== false,
          asrModel: typeof body.asrModel === 'string' ? body.asrModel : 'large-v3-turbo',
          sourceLang: typeof body.sourceLang === 'string' ? body.sourceLang : 'auto',
          targetLang: typeof body.targetLang === 'string' ? body.targetLang : undefined,
        },
      });
      if (opId) {
        opIdToQueueJob.set(qJob.id, { opId, kind: 'dub-extract' });
        setProgress(opId, 'dub-extract', 3, 'Đã đưa vào Hàng đợi bóc tách lồng tiếng…', 'running');
      }
      return sendJson(res, 202, { ok: true, queued: true, jobId: qJob.id, dubId: dubIdFor(itemId), opId });
    }
    const job = recordCliJob(itemId, 'trends:inspect', `extract_dub.py --id ${itemId}`);
    if (opId) setProgress(opId, 'dub-extract', 2, 'Đang bắt đầu bóc tách…', 'running');
    try {
      const out = await extractDub({
        itemId,
        url: typeof body.url === 'string' ? body.url.trim() : undefined,
        separate: body.separate === true,
        ocr: body.ocr !== false,
        asrModel: typeof body.asrModel === 'string' ? body.asrModel : 'large-v3-turbo',
        sourceLang: typeof body.sourceLang === 'string' ? body.sourceLang : 'auto',
        targetLang: typeof body.targetLang === 'string' ? body.targetLang : undefined,
        onProgress: opId ? (p, m) => setProgress(opId, 'dub-extract', p, m, 'running') : undefined,
      });
      if (opId) setProgress(opId, 'dub-extract', 100, 'Bóc tách xong!', 'done');
      job.status = 'done'; job.exitCode = 0; job.finishedAt = Date.now();
      return sendJson(res, 200, { ok: true, ...out, voices: dubVoiceCatalog() });
    } catch (err) {
      if (opId) setProgress(opId, 'dub-extract', 100, (err as Error).message, 'error');
      job.status = 'failed'; job.exitCode = 1; job.finishedAt = Date.now();
      return sendJson(res, 200, { ok: false, error: (err as Error).message });
    }
  }

  if (method === 'GET' && path === '/api/subtitles/catalog') {
    return sendJson(res, 200, {
      ok: true,
      fonts: listSubtitleFonts(),
      stylePresets: SUBTITLE_STYLE_PRESETS,
      lyricEffects: LYRIC_EFFECT_PRESETS,
      defaultStyle: DEFAULT_SUBTITLE_STYLE,
      defaultSongStyle: DEFAULT_SONG_SUBTITLE_STYLE,
    });
  }

  if (method === 'POST' && path === '/api/dub/new-version') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const mode = body.mode === 'clone' ? 'clone' : 'fresh_extract';
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    const job = recordCliJob(dubIdFor(itemId), 'trends:inspect', `dub:new-version (${mode}) --id ${itemId}`);
    if (opId) {
      setProgress(
        opId,
        'dub-new-version',
        3,
        mode === 'clone' ? 'Đang nhân bản sang tập mới (giữ nguyên bản cũ)…' : 'Đang tạo bản mới & phân tích lại v3 (giữ nguyên bản cũ)…',
        'running',
      );
    }
    try {
      const out = await createFreshDubVersion({
        sourceId: itemId,
        mode,
        separate: body.separate !== false,
        ocr: body.ocr !== false,
        asrModel: typeof body.asrModel === 'string' ? body.asrModel : 'large-v3-turbo',
        sourceLang: typeof body.sourceLang === 'string' ? body.sourceLang : undefined,
        targetLang: typeof body.targetLang === 'string' ? body.targetLang : undefined,
        onProgress: opId ? (p, m) => setProgress(opId, 'dub-new-version', p, m, 'running') : undefined,
      });
      if (opId) setProgress(opId, 'dub-new-version', 100, `Đã tạo xong bản mới ${out.newDubId}!`, 'done');
      job.status = 'done'; job.exitCode = 0; job.finishedAt = Date.now();
      return sendJson(res, 200, { ok: true, ...out, voices: dubVoiceCatalog() });
    } catch (err) {
      if (opId) setProgress(opId, 'dub-new-version', 100, (err as Error).message, 'error');
      job.status = 'failed'; job.exitCode = 1; job.finishedAt = Date.now();
      return sendJson(res, 200, { ok: false, error: (err as Error).message });
    }
  }

  if (method === 'GET' && path === '/api/dub/project') {
    const itemId = sanitizeItemId(url.searchParams.get('itemId') ?? '');
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    const d = readDub(itemId);
    const beatsPath = resolve(dubDirFor(itemId), 'music_beats.json');
    let musicAnalysis: DubMusicAnalysis | null = d.transcript?.musicAnalysis ?? null;
    if (!musicAnalysis && existsSync(beatsPath)) {
      try {
        musicAnalysis = JSON.parse(readFileSync(beatsPath, 'utf8')) as DubMusicAnalysis;
      } catch { /* ignore */ }
    }
    const safeItem = resolveDubInspectedItemId(itemId, d.project);
    const sourceMp4 = resolve(TRENDS_DIR, 'inspected', safeItem, 'source.mp4');
    const sourceVideoUrl = existsSync(sourceMp4) ? `/media/trends/inspected/${safeItem}/source.mp4` : null;
    return sendJson(res, 200, {
      ok: true,
      ...d,
      dubId: dubIdFor(itemId),
      sourceVideoUrl,
      musicAnalysis,
      errors: d.project ? checkDubProject(itemId) : [],
      voices: dubVoiceCatalog(),
      translatePrompt: buildTranslatePrompt(itemId, d.project?.targetLang ?? 'vi'),
    });
  }

  if (method === 'POST' && path === '/api/dub/preview-ass') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    const { project: stored, transcript } = readDub(itemId);
    const project = (body.project as DubProject | undefined) ?? stored;
    if (!project) return sendJson(res, 404, { ok: false, error: 'Chưa có dự án dịch.' });
    const w = Number(body.width) || transcript?.videoWidth || 1080;
    const h = Number(body.height) || transcript?.videoHeight || 1920;
    const beatsPath = resolve(dubDirFor(itemId), 'music_beats.json');
    let music: DubMusicAnalysis | null = transcript?.musicAnalysis ?? null;
    if (!music && existsSync(beatsPath)) {
      try { music = JSON.parse(readFileSync(beatsPath, 'utf8')) as DubMusicAnalysis; } catch { /* ignore */ }
    }
    const timings = [...(project.segments ?? [])]
      .sort((a, b) => a.start - b.start)
      .map((seg) => ({ start: seg.start, end: seg.end, seg }));
    const ass = buildEnhancedAss({ project, timings, width: w, height: h, band: project.band, music });
    return sendJson(res, 200, { ok: true, ass, width: w, height: h, hasBeats: Boolean(music?.beats?.length) });
  }

  if (method === 'GET' && path === '/api/dub/download-ass') {
    const itemId = sanitizeItemId(url.searchParams.get('itemId') ?? '');
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    const { project, transcript } = readDub(itemId);
    if (!project) return sendJson(res, 404, { ok: false, error: 'Chưa có dự án dịch.' });
    const w = transcript?.videoWidth || 1080;
    const h = transcript?.videoHeight || 1920;
    const beatsPath = resolve(dubDirFor(itemId), 'music_beats.json');
    let music: DubMusicAnalysis | null = transcript?.musicAnalysis ?? null;
    if (!music && existsSync(beatsPath)) {
      try { music = JSON.parse(readFileSync(beatsPath, 'utf8')) as DubMusicAnalysis; } catch { /* ignore */ }
    }
    const timings = [...(project.segments ?? [])]
      .sort((a, b) => a.start - b.start)
      .map((seg) => ({ start: seg.start, end: seg.end, seg }));
    const ass = buildEnhancedAss({ project, timings, width: w, height: h, band: project.band, music });
    const buf = Buffer.from(ass, 'utf8');
    res.writeHead(200, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="${dubIdFor(itemId)}.ass"`,
      'Content-Length': buf.length,
    });
    res.end(buf);
    return;
  }

  if (method === 'POST' && path === '/api/dub/beats') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    const musicAnalysis = await ensureMusicBeats(itemId);
    return sendJson(res, 200, { ok: Boolean(musicAnalysis), musicAnalysis });
  }

  if (method === 'POST' && path === '/api/dub/lyrics/search') {
    const body = await readBody(req);
    const query = String(body.query ?? '').trim();
    if (!query) return sendJson(res, 400, { ok: false, error: 'Nhập tên bài hát / ca sĩ để tìm.' });
    try {
      const tracks = await searchLrcLib(query, 8);
      return sendJson(res, 200, { ok: true, tracks });
    } catch (err) {
      return sendJson(res, 200, { ok: false, error: `LRCLIB lỗi: ${(err as Error).message}` });
    }
  }

  if (method === 'POST' && path === '/api/dub/lyrics/apply') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    try {
      const out = applyOfficialLyrics(itemId, {
        plainLyrics: typeof body.plainLyrics === 'string' ? body.plainLyrics : undefined,
        syncedLyrics: typeof body.syncedLyrics === 'string' ? body.syncedLyrics : undefined,
        replaceTimings: body.replaceTimings === true,
      });
      const { transcript } = readDub(itemId);
      return sendJson(res, 200, {
        ok: true,
        ...out,
        staticAudit: auditDubProjectStatic(out.project, transcript),
        errors: checkDubProject(itemId),
        translatePrompt: buildTranslatePrompt(itemId, out.project.targetLang),
      });
    } catch (err) {
      return sendJson(res, 200, { ok: false, error: (err as Error).message });
    }
  }

  if (method === 'POST' && path === '/api/dub/project') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    try {
      const saved = saveDubProject(itemId, body.project as DubProject);
      const { transcript } = readDub(itemId);
      return sendJson(res, 200, {
        ok: true,
        project: saved,
        staticAudit: auditDubProjectStatic(saved, transcript),
        errors: checkDubProject(itemId),
        translatePrompt: buildTranslatePrompt(itemId, saved.targetLang),
      });
    } catch (err) {
      return sendJson(res, 200, { ok: false, error: (err as Error).message });
    }
  }

  if (method === 'POST' && path === '/api/dub/render') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const newVersion = Boolean(body.newVersion);
    const outFile = typeof body.outFile === 'string' && body.outFile.trim() ? body.outFile.trim() : '';
    const errors = checkDubProject(itemId);
    if (errors.length) return sendJson(res, 200, { ok: false, error: errors.join(' ') });
    const projPath = resolve(dubDirFor(itemId), 'dub_project.json');
    const dubProj = readJson<{ title?: string; sourceTitle?: string }>(projPath);
    const dId = dubIdFor(itemId);
    const qJob = queueManager.enqueue({
      episodeId: dId,
      title: dubProj?.title || dubProj?.sourceTitle || dId,
      engine: 'localized-dub',
      kind: 'dub_render',
      projectDir: dubDirFor(itemId),
      payload: { itemId, projPath, newVersion, outFile },
    });
    if (opId) {
      opIdToQueueJob.set(qJob.id, { opId, kind: 'dub-render' });
      setProgress(opId, 'dub-render', 2, newVersion ? 'Đã đưa bản mới vào Hàng đợi render…' : 'Đã đưa vào Hàng đợi render lồng tiếng…', 'running');
    }
    return sendJson(res, 200, { ok: true, queued: true, jobId: qJob.id, job: qJob, dubId: dId, opId });
  }

  /* ---------- Movie Review & Recap (Tab 1 Sub-tab 3) ---------- */
  if (method === 'POST' && path === '/api/recap/cancel') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const cancelled = itemId ? cancelRecapTask(itemId) : false;
    if (opId) setProgress(opId, 'recap-extract', 100, 'Đã hủy theo yêu cầu.', 'error');
    return sendJson(res, 200, { ok: true, cancelled });
  }

  if (method === 'POST' && path === '/api/recap/new-version') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const mode = body.mode === 'clone' ? 'clone' : 'fresh_extract';
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    const job = recordCliJob(recapIdFor(itemId), 'trends:inspect', `recap:new-version (${mode}) --id ${itemId}`);
    if (opId) {
      setProgress(
        opId,
        'recap-new-version',
        3,
        mode === 'clone' ? 'Đang nhân bản dự án Review sang bản mới (giữ nguyên bản cũ)…' : 'Đang tạo bản mới & phân tích lại v2 (giữ nguyên bản cũ)…',
        'running',
      );
    }
    try {
      const targetLang = body.targetLang === 'en' ? 'en' : body.targetLang === 'vi' ? 'vi' : undefined;
      const out = await createFreshRecapVersion({
        sourceId: itemId,
        mode,
        sourceLang: typeof body.sourceLang === 'string' ? body.sourceLang : undefined,
        targetLang,
        onProgress: opId ? (p, m) => setProgress(opId, 'recap-new-version', p, m, 'running') : undefined,
      });
      if (opId) setProgress(opId, 'recap-new-version', 100, `Đã tạo xong bản mới ${out.newRecapId}!`, 'done');
      job.status = 'done'; job.exitCode = 0; job.finishedAt = Date.now();
      return sendJson(res, 200, {
        ok: true,
        ...out,
        recapId: out.newRecapId,
        voices: dubVoiceCatalog(),
        fonts: listSubtitleFonts(),
        agentPrompt: buildRecapAgentPrompt(out.newItemId),
      });
    } catch (err) {
      if (opId) setProgress(opId, 'recap-new-version', 100, (err as Error).message, 'error');
      job.status = 'failed'; job.exitCode = 1; job.finishedAt = Date.now();
      return sendJson(res, 200, { ok: false, error: (err as Error).message });
    }
  }

  if (method === 'POST' && path === '/api/recap/extract') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    if (body.asyncQueue) {
      const targetLang = body.targetLang === 'en' ? 'en' : 'vi';
      const qJob = queueManager.enqueue({
        episodeId: recapIdFor(itemId),
        title: `Phân tích phim: ${typeof body.translatedTitle === 'string' && body.translatedTitle.trim() ? body.translatedTitle.trim() : itemId}`,
        engine: 'movie-recap',
        kind: 'recap_extract',
        projectDir: recapDirFor(itemId),
        payload: {
          itemId,
          url: typeof body.url === 'string' ? body.url.trim() : undefined,
          translatedTitle: typeof body.translatedTitle === 'string' ? body.translatedTitle.trim() : undefined,
          sourceLang: typeof body.sourceLang === 'string' ? body.sourceLang : 'auto',
          targetLang,
          force: body.force === true,
        },
      });
      if (opId) {
        opIdToQueueJob.set(qJob.id, { opId, kind: 'recap-extract' });
        setProgress(opId, 'recap-extract', 3, 'Đã đưa vào Hàng đợi phân tích phim…', 'running');
      }
      return sendJson(res, 202, { ok: true, queued: true, jobId: qJob.id, recapId: recapIdFor(itemId), opId });
    }
    const job = recordCliJob(itemId, 'trends:inspect', `extract_recap.py --id ${itemId}`);
    if (opId) setProgress(opId, 'recap-extract', 2, 'Đang khởi chạy bóc tách phim & cảnh (0 token)…', 'running');
    try {
      const targetLang = body.targetLang === 'en' ? 'en' : 'vi';
      let translatedTitle = typeof body.translatedTitle === 'string' ? body.translatedTitle.trim() : undefined;
      const out = await extractRecap({
        itemId,
        url: typeof body.url === 'string' ? body.url.trim() : undefined,
        translatedTitle,
        sourceLang: typeof body.sourceLang === 'string' ? body.sourceLang : 'auto',
        targetLang,
        force: body.force === true,
        onProgress: opId ? (p, m) => setProgress(opId, 'recap-extract', p, m, 'running') : undefined,
      });
      if (!out.project.translatedTitle && out.project.sourceTitle) {
        const tr = await translateTextCached(out.project.sourceTitle, targetLang);
        if (!tr.sameLang && tr.translated && tr.translated !== out.project.sourceTitle) {
          out.project = saveRecapProject(itemId, {
            translatedTitle: tr.translated,
            hookTitle: out.project.hookTitle || tr.translated,
          });
        }
      }
      if (opId) setProgress(opId, 'recap-extract', 100, 'Phân tích phim & cảnh xong!', 'done');
      job.status = 'done'; job.exitCode = 0; job.finishedAt = Date.now();
      return sendJson(res, 200, {
        ok: true,
        ...out,
        recapId: recapIdFor(itemId),
        voices: dubVoiceCatalog(),
        agentPrompt: buildRecapAgentPrompt(itemId),
      });
    } catch (err) {
      if (opId) setProgress(opId, 'recap-extract', 100, (err as Error).message, 'error');
      job.status = 'failed'; job.exitCode = 1; job.finishedAt = Date.now();
      return sendJson(res, 200, { ok: false, error: (err as Error).message });
    }
  }

  if (method === 'GET' && path === '/api/recap/project') {
    const itemId = sanitizeItemId(url.searchParams.get('itemId') ?? '');
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    const d = readRecap(itemId);
    return sendJson(res, 200, {
      ok: true,
      ...d,
      recapId: recapIdFor(itemId),
      errors: d.project ? checkRecapProject(itemId) : [],
      voices: dubVoiceCatalog(),
      fonts: listSubtitleFonts(),
      agentPrompt: buildRecapAgentPrompt(itemId),
    });
  }

  if (method === 'POST' && path === '/api/recap/project') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    try {
      const saved = saveRecapProject(itemId, (body.project ?? {}) as Partial<RecapProject>);
      return sendJson(res, 200, {
        ok: true,
        project: saved,
        errors: checkRecapProject(itemId),
        agentPrompt: buildRecapAgentPrompt(itemId),
      });
    } catch (err) {
      return sendJson(res, 200, { ok: false, error: (err as Error).message });
    }
  }

  if (method === 'POST' && path === '/api/recap/generate') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });

    // Save latest UI config before generating script
    if (body.project && typeof body.project === 'object') {
      try {
        saveRecapProject(itemId, body.project as Partial<RecapProject>);
      } catch {
        // handled below if not extracted yet
      }
    }

    const settings = readTrendSettings();
    const effectiveMode = parseAiMode(body.mode) ?? (settings.aiExecutionMode ?? 'antigravity');
    const useGeminiWeb = effectiveMode === 'gemini_web' || effectiveMode === 'hybrid';
    const hasGeminiApi = Boolean((settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim());

    if (useGeminiWeb) {
      if (opId) setProgress(opId, 'recap-gen', 5, 'Đang gửi timeline phim sang Gemini Web (0 token)…', 'running');
      const result = await generateRecapScript({
        itemId,
        engine: 'gemini_web',
        onProgress: opId ? (p, m) => setProgress(opId, 'recap-gen', p, m, 'running') : undefined,
      });
      if (opId) setProgress(opId, 'recap-gen', 100, result.ok ? 'Đã tạo xong kịch bản Review bằng Gemini Web!' : (result.error ?? 'Lỗi tạo kịch bản'), result.ok ? 'done' : 'error');
      return sendJson(res, 200, { ...result, errors: result.ok ? checkRecapProject(itemId) : [] });
    }

    if (body.preferApi === true || hasGeminiApi) {
      if (opId) setProgress(opId, 'recap-gen', 5, 'Đang gọi Gemini API viết kịch bản Review…', 'running');
      const result = await generateRecapScript({
        itemId,
        engine: 'gemini_api',
        onProgress: opId ? (p, m) => setProgress(opId, 'recap-gen', p, m, 'running') : undefined,
      });
      if (opId) setProgress(opId, 'recap-gen', 100, result.ok ? `Đã tạo xong kịch bản Review (${result.model ?? 'Gemini API'})!` : (result.error ?? 'Lỗi tạo kịch bản'), result.ok ? 'done' : 'error');
      return sendJson(res, 200, { ...result, errors: result.ok ? checkRecapProject(itemId) : [] });
    }

    // Antigravity agent handoff
    const promptText = buildRecapAgentPrompt(itemId);
    return sendJson(res, 200, {
      ok: false,
      engine: 'antigravity',
      fallbackCopy: true,
      promptText,
      error: 'Đang ở chế độ Antigravity (chưa có Gemini API Key) — đã sao chép lệnh tạo kịch bản Review v2 (đọc timeline_digest.txt siêu gọn) để dán vào chat Antigravity.',
    });
  }

  if (method === 'POST' && path === '/api/recap/polish') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    if (body.project && typeof body.project === 'object') {
      try {
        saveRecapProject(itemId, body.project as Partial<RecapProject>);
      } catch {}
    }
    const settings = readTrendSettings();
    const effectiveMode = parseAiMode(body.mode) ?? (settings.aiExecutionMode ?? 'antigravity');
    const useGeminiWeb = effectiveMode === 'gemini_web' || effectiveMode === 'hybrid';
    const hasGeminiApi = Boolean((settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim());
    const engine: 'gemini_web' | 'gemini_api' | null = useGeminiWeb ? 'gemini_web' : hasGeminiApi ? 'gemini_api' : null;
    if (!engine) {
      return sendJson(res, 200, {
        ok: false,
        error: 'Hãy bật chế độ Gemini Web (0 token) hoặc gắn Gemini API Key trong Cài đặt để chạy nút Chuốt văn tự động.',
      });
    }
    if (opId) setProgress(opId, 'recap-polish', 8, 'Biên tập viên bản xứ đang chuốt mượt toàn bài…', 'running');
    const result = await polishRecapScript({
      itemId,
      engine,
      onProgress: opId ? (p, m) => setProgress(opId, 'recap-polish', p, m, 'running') : undefined,
    });
    if (opId) setProgress(opId, 'recap-polish', 100, result.ok ? `Đã chuốt mượt ${result.fixedCount} đoạn!` : (result.error ?? 'Lỗi chuốt văn'), result.ok ? 'done' : 'error');
    return sendJson(res, 200, { ...result, errors: result.ok ? checkRecapProject(itemId) : [] });
  }

  if (method === 'POST' && path === '/api/recap/resolve-clips') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    if (body.project && typeof body.project === 'object') {
      try {
        saveRecapProject(itemId, body.project as Partial<RecapProject>);
      } catch {}
    }
    const { fusion, project } = readRecap(itemId);
    if (!fusion || !project) {
      return sendJson(res, 200, { ok: false, error: 'Chưa trích xuất timeline phim.' });
    }
    const { beats, report } = resolveRecapBeatsAndLint({
      fusion,
      config: project.config,
      rawBeats: project.beats,
      storyBible: project.storyBible,
    });
    const saved = saveRecapProject(itemId, { beats, linterReport: report });
    return sendJson(res, 200, { ok: true, project: saved, report, errors: checkRecapProject(itemId) });
  }

  if (method === 'POST' && path === '/api/recap/render') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    if (body.project && typeof body.project === 'object') {
      try {
        saveRecapProject(itemId, body.project as Partial<RecapProject>);
      } catch {
        // check below
      }
    }
    const errors = checkRecapProject(itemId);
    if (errors.length) return sendJson(res, 200, { ok: false, error: errors.join(' ') });
    const newVersion = Boolean(body.newVersion);
    const outFile = typeof body.outFile === 'string' && body.outFile.trim() ? body.outFile.trim() : '';
    const projPath = resolve(recapDirFor(itemId), 'recap_project.json');
    const recapProj = readJson<{ title?: string; translatedTitle?: string; hookTitle?: string }>(projPath);
    const rId = recapIdFor(itemId);
    const qJob = queueManager.enqueue({
      episodeId: rId,
      title: recapProj?.hookTitle || recapProj?.translatedTitle || recapProj?.title || rId,
      engine: 'movie-recap',
      kind: 'recap_render',
      projectDir: recapDirFor(itemId),
      payload: { itemId, projPath, newVersion, outFile },
    });
    if (opId) {
      opIdToQueueJob.set(qJob.id, { opId, kind: 'recap-render' });
      setProgress(opId, 'recap-render', 2, newVersion ? 'Đã đưa bản mới vào Hàng đợi render Review…' : 'Đã đưa vào Hàng đợi render Review phim…', 'running');
    }
    return sendJson(res, 200, { ok: true, queued: true, jobId: qJob.id, job: qJob, recapId: rId, opId });
  }

  if (method === 'GET' && path === '/api/progress') {
    const id = (url.searchParams.get('id') ?? '').trim();
    return sendJson(res, 200, { ok: true, progress: id ? (liveProgress.get(id) ?? null) : null });
  }

  if (method === 'POST' && path === '/api/trends/scan') {
    const body = await readBody(req);
    const filter = (body.filter && typeof body.filter === 'object' ? body.filter : {}) as TrendScanFilter;
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const job = recordCliJob('trend-radar', 'trends:scan', './scripts/env_node.sh npm run trends:scan');
    if (opId) setProgress(opId, 'scan', 4, 'Đang khởi chạy quét trend đa nền tảng…', 'running');
    try {
      const result = await scanTrends({
        forceRefresh: body.forceRefresh !== false,
        filter,
        limitPerPlatform: Number(body.limitPerPlatform ?? 24) || 24,
        onProgress: opId ? (pct, message) => setProgress(opId, 'scan', pct, message, 'running') : undefined,
      });
      if (opId) setProgress(opId, 'scan', 100, 'Quét trend hoàn tất!', 'done');
      job.status = 'done';
      job.exitCode = 0;
      job.finishedAt = Date.now();
      return sendJson(res, 200, { ...result, cacheStats: getTrendCacheStats() });
    } catch (err) {
      if (opId) setProgress(opId, 'scan', 100, (err as Error).message, 'error');
      job.status = 'failed';
      job.exitCode = 1;
      job.finishedAt = Date.now();
      throw err;
    }
  }

  if (method === 'POST' && path === '/api/trends/load-more') {
    const body = await readBody(req);
    const filter = (body.filter && typeof body.filter === 'object' ? body.filter : {}) as TrendScanFilter;
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId.trim() : undefined;
    const platforms = Array.isArray(body.platforms) ? (body.platforms as PlatformId[]) : undefined;
    if (opId) setProgress(opId, 'load-more', 5, 'Đang tải thêm video từ các nguồn…', 'running');
    try {
      const result = await loadMoreTrends({
        sessionId,
        platforms,
        filter,
        countPerPlatform: Number(body.countPerPlatform ?? 20) || 20,
        onProgress: opId ? (pct, message) => setProgress(opId, 'load-more', pct, message, 'running') : undefined,
      });
      if (opId) setProgress(opId, 'load-more', 100, `Đã tải thêm ${result.addedCount ?? 0} clip mới!`, 'done');
      return sendJson(res, 200, { ...result, cacheStats: getTrendCacheStats() });
    } catch (err) {
      if (opId) setProgress(opId, 'load-more', 100, (err as Error).message, 'error');
      throw err;
    }
  }

  if (method === 'POST' && path === '/api/trends/inspect') {
    const body = await readBody(req);
    const targetUrl = String(body.url ?? '').trim();
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      return sendJson(res, 400, { ok: false, error: 'Nhập URL hợp lệ bắt đầu bằng http:// hoặc https://' });
    }
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const itemId = body.itemId ? sanitizeItemId(String(body.itemId)) : 'url-inspect';
    const job = recordCliJob(itemId, 'trends:inspect', `./scripts/env_node.sh npm run trends:inspect -- --url "${targetUrl}"`);
    if (opId) setProgress(opId, 'inspect', 4, 'Đang bắt đầu tải & bóc tách video…', 'running');
    try {
      const inspected = await inspectTrendUrl({
        url: targetUrl,
        itemId: body.itemId ? String(body.itemId) : undefined,
        onProgress: opId ? (pct, message) => setProgress(opId, 'inspect', pct, message, 'running') : undefined,
      });
      if (opId) setProgress(opId, 'inspect', 100, 'Bóc tách video hoàn tất!', 'done');
      job.status = 'done';
      job.exitCode = 0;
      job.finishedAt = Date.now();
      return sendJson(res, 200, { ok: true, ...inspected });
    } catch (err) {
      if (opId) setProgress(opId, 'inspect', 100, (err as Error).message, 'error');
      job.status = 'failed';
      job.exitCode = 1;
      job.finishedAt = Date.now();
      return sendJson(res, 500, { ok: false, error: (err as Error).message });
    }
  }

  const inspectedMatch = /^\/api\/trends\/inspected\/([^/]+)$/.exec(path);
  if (method === 'GET' && inspectedMatch) {
    const id = sanitizeItemId(inspectedMatch[1]);
    return sendJson(res, 200, { ok: true, ...readInspectedData(id) });
  }

  if (method === 'POST' && path === '/api/trends/translate') {
    const body = await readBody(req);
    const targetLang = body.targetLang === 'en' ? 'en' : 'vi';
    const title = String(body.title ?? '');
    const description = String(body.description ?? '');
    const [tRes, dRes] = await Promise.all([
      translateTextCached(title, targetLang),
      description ? translateTextCached(description, targetLang) : Promise.resolve({ translated: '', srcLang: targetLang, sameLang: true }),
    ]);
    return sendJson(res, 200, {
      ok: true,
      targetLang,
      srcLang: tRes.srcLang,
      title: tRes.translated,
      titleSameLang: tRes.sameLang,
      description: dRes.translated,
      descriptionSameLang: dRes.sameLang,
    });
  }

  if (method === 'POST' && path === '/api/trends/vision-audit') {
    const body = await readBody(req);
    const itemIds = Array.isArray(body.itemIds) ? body.itemIds.map(String) : [];
    const settings = readTrendSettings();
    const hasApiKey = Boolean(settings.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim());
    const canFallbackWeb =
      settings.aiExecutionMode === 'gemini_web' ||
      settings.aiExecutionMode === 'hybrid' ||
      getGeminiWebStatus().loggedIn;

    if (hasApiKey) {
      const result = await runDirectGeminiVisionAudit(itemIds);
      if (result.ok || !canFallbackWeb) return sendJson(res, 200, result);
    }
    if (canFallbackWeb) {
      try {
        const webRes = await visionAuditViaGeminiWeb(itemIds);
        return sendJson(res, 200, webRes);
      } catch (err) {
        return sendJson(res, 200, { ok: false, engine: 'gemini_web', error: (err as Error).message });
      }
    }
    const result = await runDirectGeminiVisionAudit(itemIds);
    return sendJson(res, 200, result);
  }

  if (method === 'GET' && path === '/api/trends/topic-summary') {
    const itemId = url.searchParams.get('itemId') ?? '';
    const lang = url.searchParams.get('targetLang') === 'en' ? 'en' : 'vi';
    const key = `${lang}:${sanitizeItemId(itemId)}`;
    const entry = readTopicSummaryCache()[key] ?? null;
    return sendJson(res, 200, { ok: true, entry });
  }

  if (method === 'POST' && path === '/api/trends/topic-summary') {
    const body = await readBody(req);
    const reqParams = {
      itemId: String(body.itemId ?? ''),
      title: String(body.title ?? ''),
      description: String(body.description ?? ''),
      url: String(body.url ?? ''),
      targetLang: (body.targetLang === 'en' ? 'en' : 'vi') as 'vi' | 'en',
      forceRefresh: Boolean(body.forceRefresh),
    };
    const settings = readTrendSettings();
    const hasApiKey = Boolean(settings.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim());
    const canFallbackWeb =
      settings.aiExecutionMode === 'gemini_web' ||
      settings.aiExecutionMode === 'hybrid' ||
      getGeminiWebStatus().loggedIn;

    if (hasApiKey) {
      const result = await summarizeTopicViaGemini(reqParams);
      if (result.ok || !canFallbackWeb) return sendJson(res, 200, result);
    }
    if (canFallbackWeb) {
      try {
        const webRes = await summarizeTopicViaGeminiWeb(reqParams);
        return sendJson(res, 200, webRes);
      } catch (err) {
        return sendJson(res, 200, { ok: false, engine: 'gemini_web', error: (err as Error).message });
      }
    }
    const result = await summarizeTopicViaGemini(reqParams);
    return sendJson(res, 200, result);
  }

  if (method === 'POST' && path === '/api/trends/analyze') {
    const body = await readBody(req);
    const itemId = sanitizeItemId(String(body.itemId ?? ''));
    if (!itemId) return sendJson(res, 400, { ok: false, error: 'Thiếu itemId' });
    const data = readInspectedData(itemId);
    if (data.dna && !body.forceRefresh) {
      return sendJson(res, 200, { ok: true, cached: true, engine: 'cache', ...data });
    }
    if (!data.inspection) {
      return sendJson(res, 400, { ok: false, error: 'Chưa tải & bóc tách thô video (Bước 1). Hãy chạy Bước 1 trước để tiết kiệm token.' });
    }

    const mode = body.mode === 'antigravity' ? 'antigravity' : 'gemini';
    const opId = typeof body.opId === 'string' ? body.opId.trim() : '';
    const title = String(body.title ?? data.inspection.title ?? itemId);
    const itemUrl = String(body.url ?? data.inspection.url ?? '');
    const platform = (String(body.platform ?? 'youtube') as PlatformId);
    const metricsSummary = String(
      body.metricsSummary ?? `Views: ${String(data.inspection.viewCount ?? 0)}, Shots: ${String(data.inspection.totalShots ?? 0)}`
    );

    if (mode === 'gemini') {
      const settings = readTrendSettings();
      const hasApiKey = Boolean(settings.geminiApiKey?.trim() || process.env.GEMINI_API_KEY?.trim());
      const canFallbackWeb =
      settings.aiExecutionMode === 'gemini_web' ||
      settings.aiExecutionMode === 'hybrid' ||
      getGeminiWebStatus().loggedIn;

      if (hasApiKey) {
        if (opId) setProgress(opId, 'dna', 5, 'Đang khởi chạy Gemini REST API (Streaming)…', 'running');
        try {
          const result = await analyzeDnaViaGemini({
            itemId,
            title,
            url: itemUrl,
            platform,
            metricsSummary,
            targetLang: body.targetLang === 'en' ? 'en' : 'vi',
            forceRefresh: Boolean(body.forceRefresh),
            onProgress: opId ? (pct, message) => setProgress(opId, 'dna', pct, message, 'running') : undefined,
          });
          if (result.ok || !canFallbackWeb) {
            if (opId) {
              setProgress(
                opId,
                'dna',
                100,
                result.ok ? 'Phân tích DNA hoàn tất!' : (result.error ?? 'Phân tích DNA thất bại'),
                result.ok ? 'done' : 'error'
              );
            }
            return sendJson(res, 200, { ...result, engine: 'gemini_api' });
          }
        } catch (err) {
          if (!canFallbackWeb) {
            const msg = (err as Error).message;
            if (opId) setProgress(opId, 'dna', 100, msg, 'error');
            return sendJson(res, 200, { ok: false, engine: 'gemini_api', error: msg });
          }
        }
      }

      if (canFallbackWeb) {
        if (opId) setProgress(opId, 'dna', 8, 'Đang tự động chuyển sang Gemini Web phân tích DNA (0đ API)…', 'running');
        try {
          const webRes = await analyzeDnaViaGeminiWeb({
            itemId,
            title,
            url: itemUrl,
            platform,
            metricsSummary,
            targetLang: body.targetLang === 'en' ? 'en' : 'vi',
            onProgress: opId ? (pct, message) => setProgress(opId, 'dna', pct, message, 'running') : undefined,
          });
          if (opId) {
            setProgress(
              opId,
              'dna',
              100,
              webRes.ok ? 'Phân tích DNA bằng Gemini Web hoàn tất!' : (webRes.error ?? 'Phân tích DNA thất bại'),
              webRes.ok ? 'done' : 'error'
            );
          }
          return sendJson(res, 200, webRes);
        } catch (err) {
          const msg = (err as Error).message;
          if (opId) setProgress(opId, 'dna', 100, msg, 'error');
          return sendJson(res, 200, { ok: false, engine: 'gemini_web', error: msg });
        }
      }

      // Neither API key nor Gemini Web logged in — run standard Gemini API path to return clear missing-key guidance
      if (opId) setProgress(opId, 'dna', 5, 'Đang khởi chạy Gemini REST API (Streaming)…', 'running');
      try {
        const result = await analyzeDnaViaGemini({
          itemId,
          title,
          url: itemUrl,
          platform,
          metricsSummary,
          targetLang: body.targetLang === 'en' ? 'en' : 'vi',
          forceRefresh: Boolean(body.forceRefresh),
          onProgress: opId ? (pct, message) => setProgress(opId, 'dna', pct, message, 'running') : undefined,
        });
        if (opId) {
          setProgress(
            opId,
            'dna',
            100,
            result.ok ? 'Phân tích DNA hoàn tất!' : (result.error ?? 'Phân tích DNA thất bại'),
            result.ok ? 'done' : 'error'
          );
        }
        return sendJson(res, 200, { ...result, engine: 'gemini_api' });
      } catch (err) {
        const msg = (err as Error).message;
        if (opId) setProgress(opId, 'dna', 100, msg, 'error');
        return sendJson(res, 200, { ok: false, engine: 'gemini_api', error: msg });
      }
    }

    const promptText = buildDnaAnalysisPrompt({
      itemId,
      title,
      url: itemUrl,
      platform,
      metricsSummary,
      outDirRel: data.outDirRel,
      dnaCacheRel: `workspace/trends/dna_cache/${itemId}.json`,
    });

    const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
    const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
    if (!addr || !token) {
      return sendJson(res, 200, {
        ok: false,
        fallbackCopy: true,
        promptText,
        reason: 'Studio chạy ngoài Antigravity — đã tạo lệnh phân tích siêu gọn (Flash). Hãy dán vào chat Antigravity rồi bấm Tải lại DNA.',
      });
    }
    try {
      const reqBody: Record<string, unknown> = {
        title: `DNA Trend: ${title.slice(0, 42)}`,
        model: 'flash',
        tags: ['trend-dna'],
        prompt: [{ text: promptText }],
      };
      if (process.env.ANTIGRAVITY_PROJECT_ID) reqBody.projectId = process.env.ANTIGRAVITY_PROJECT_ID;
      const r = await fetch(`http://${addr}/product.v1.ConversationService/CreateConversation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Connect-Protocol-Version': '1',
          'x-antigravity-csrf-token': token,
        },
        body: JSON.stringify(reqBody),
      });
      const text = await r.text();
      if (!r.ok) {
        return sendJson(res, 200, { ok: false, fallbackCopy: true, promptText, reason: `Antigravity HTTP ${r.status}: ${text.slice(0, 180)}` });
      }
      const respJson = JSON.parse(text) as { conversation?: { id?: string } };
      if (respJson.conversation?.id) pinnedConversationId = respJson.conversation.id;
      return sendJson(res, 200, { ok: true, engine: 'antigravity', conversationId: respJson.conversation?.id ?? null, promptText, dnaCachePath: `workspace/trends/dna_cache/${itemId}.json` });
    } catch (err) {
      return sendJson(res, 200, { ok: false, fallbackCopy: true, promptText, reason: (err as Error).message });
    }
  }

  if (method === 'GET' && path === '/api/formats') {
    return sendJson(res, 200, { ok: true, formats: listAllFormats() });
  }

  if (method === 'POST' && path === '/api/formats') {
    const body = await readBody(req) as unknown as SaveFormatInput;
    if (!body.name || !body.matchSignals) {
      return sendJson(res, 400, { ok: false, error: 'Thiếu name hoặc matchSignals cho dạng video mới' });
    }
    const format = saveCustomFormat(body);
    return sendJson(res, 200, { ok: true, format, formats: listAllFormats() });
  }

  if (method === 'GET' && path === '/api/formats/export') {
    const payload = exportFormatsBackup();
    if (url.searchParams.get('download') === '1') {
      const buf = Buffer.from(JSON.stringify(payload, null, 2));
      res.writeHead(200, {
        'Content-Type': MIME['.json'],
        'Content-Length': buf.length,
        'Content-Disposition': 'attachment; filename="trendingstudio-formats-backup.json"',
      });
      res.end(buf);
      return;
    }
    return sendJson(res, 200, { ok: true, backup: payload });
  }

  if (method === 'POST' && path === '/api/formats/import') {
    const body = await readBody(req);
    const mode = body.mode === 'replace' ? 'replace' : 'merge';
    const result = importFormatsBackup(body.payload ?? body, mode);
    return sendJson(res, 200, { ok: true, ...result, allFormats: listAllFormats() });
  }

  const fmtDeleteMatch = /^\/api\/formats\/([^/]+)$/.exec(path);
  if (method === 'DELETE' && fmtDeleteMatch) {
    const deleted = deleteCustomFormat(decodeURIComponent(fmtDeleteMatch[1]));
    return sendJson(res, 200, { ok: deleted, formats: listAllFormats() });
  }

  // ── Viral Thumbnail Studio API (Tab 3 · 0-Token Frame Miner + ~200-Tok AI + Nano Banana 2) ──
  const thumbMatch = /^\/api\/episodes\/([^/]+)\/thumbnail\/([a-z0-9_.-]+)$/i.exec(path);
  if (thumbMatch) {
    const epId = decodeURIComponent(thumbMatch[1]);
    const action = decodeURIComponent(thumbMatch[2]);
    if (!ID_RE.test(epId)) return sendJson(res, 400, { ok: false, error: 'ID tập không hợp lệ' });
    const epDir = resolve(OUTPUT_DIR, epId);
    if (!existsSync(epDir)) return sendJson(res, 404, { ok: false, error: 'Chưa có thư mục video đã render cho tập này.' });

    const dubDirCandidate = resolve(DUB_DIR, epId);
    const recapMetaFile = resolve(epDir, 'recap_meta.json');
    const recapMetaParsed = readJson<{ itemId?: string; recapId?: string }>(recapMetaFile);
    const recapCandidates = [
      recapMetaParsed?.recapId ? resolve(RECAP_DIR, recapMetaParsed.recapId) : null,
      recapMetaParsed?.itemId ? resolve(RECAP_DIR, recapIdFor(recapMetaParsed.itemId)) : null,
      resolve(RECAP_DIR, epId),
    ].filter((p): p is string => Boolean(p));
    const dubDir = existsSync(dubDirCandidate) ? dubDirCandidate : null;
    const recapDir = recapCandidates.find((p) => existsSync(p)) ?? null;

    if (method === 'GET' && action === 'init') {
      const settings = readTrendSettings();
      const ctx = extractCompactVideoContext({ episodeDir: epDir, dubDir, recapDir, fallbackId: epId });
      const versions = listVideoVersions(epDir);
      const videoFile = url.searchParams.get('video') || versions[0]?.filename || 'final.mp4';
      const clipGrid = resolveOrBuildClipGrid({ episodeId: epId, episodeDir: epDir, dubDir, recapDir, videoFile });
      const thumbVersions = listThumbnailVersions(epId, epDir);
      return sendJson(res, 200, {
        ok: true,
        episodeId: epId,
        videoFile,
        versions,
        context: ctx,
        clipGrid,
        thumbVersions,
        languages: THUMBNAIL_LANGUAGES,
        platforms: PLATFORM_PRESETS,
        fonts: listSubtitleFonts(),
        savedThumbnails: listSavedThumbnails(epId, epDir),
        savedState: readSavedProjectState(epDir),
        hasGeminiApiKey: Boolean((settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim()),
        geminiModel: (settings.geminiVisionModel || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite',
        geminiWebConnected: Boolean(getGeminiWebStatus().loggedIn),
        antigravityBridgeAvailable: getAntigravityBridgeStatus().connected,
      });
    }

    if (method === 'POST' && action === 'mine') {
      const body = await readBody(req);
      const versions = listVideoVersions(epDir);
      const videoFile = String(body.videoFile || versions[0]?.filename || 'final.mp4').replace(/[/\\]/g, '');
      const count = Number(body.count) || 10;
      const force = Boolean(body.force);
      const mined = mineVideoCandidates({ episodeId: epId, episodeDir: epDir, videoFile, count, force });
      return sendJson(res, 200, mined);
    }

    if (method === 'POST' && action === 'grab') {
      const body = await readBody(req);
      const versions = listVideoVersions(epDir);
      const videoFile = String(body.videoFile || versions[0]?.filename || 'final.mp4').replace(/[/\\]/g, '');
      const timeSec = Math.max(0, Number(body.timeSec) || 0);
      const candidate = grabVideoFrameAt({ episodeId: epId, episodeDir: epDir, videoFile, timeSec });
      return sendJson(res, 200, { ok: true, candidate });
    }

    if (method === 'POST' && action === 'upload') {
      const body = await readBody(req, 14 * 1024 * 1024);
      const dataUrl = String(body.dataUrl || '');
      const candidate = saveUploadedFrame({ episodeId: epId, episodeDir: epDir, dataUrl });
      return sendJson(res, 200, { ok: true, candidate });
    }

    if (method === 'POST' && action === 'cutout') {
      const body = await readBody(req);
      const sourceRelFile = String(body.sourceRelFile || '');
      const out = runSubjectCutout({
        episodeId: epId,
        episodeDir: epDir,
        sourceRelFile,
        focalX: Number(body.focalX) || 0.5,
        focalY: Number(body.focalY) || 0.45,
      });
      return sendJson(res, 200, out);
    }

    if (method === 'POST' && action === 'inpaint') {
      const body = await readBody(req);
      const sourceRelFile = String(body.sourceRelFile || '');
      const region = (String(body.region || 'top_right') as 'top_right' | 'top_left' | 'bottom_sub' | 'custom');
      const box = typeof body.box === 'string' ? body.box : undefined;
      const out = runLocalInpaint({ episodeId: epId, episodeDir: epDir, sourceRelFile, region, box });
      return sendJson(res, 200, out);
    }

    if (method === 'POST' && action === 'suggest') {
      const body = await readBody(req);
      const candidates = (Array.isArray(body.candidates) ? body.candidates : []) as FrameCandidate[];
      const platformId = (String(body.platformId || 'youtube_16x9') as ThumbnailPlatformId);
      const provider = (String(body.provider || 'auto') as 'auto' | 'gemini_api' | 'gemini_web' | 'offline');
      const targetLang = typeof body.targetLang === 'string' ? (body.targetLang as ThumbnailLanguage) : undefined;
      const videoTitleOverride = typeof body.videoTitle === 'string' ? body.videoTitle : undefined;
      const contentSummaryOverride = typeof body.contentSummary === 'string' ? body.contentSummary : undefined;
      const customHint = typeof body.customHint === 'string' ? body.customHint : undefined;
      const forceRefresh = Boolean(body.forceRefresh);
      const result = await suggestThumbnailBets({
        episodeDir: epDir,
        dubDir,
        recapDir,
        episodeId: epId,
        candidates,
        platformId,
        targetLang,
        videoTitleOverride,
        contentSummaryOverride,
        provider,
        customHint,
        forceRefresh,
      });
      return sendJson(res, 200, result);
    }

    if (method === 'POST' && action === 'build-prompt') {
      const body = await readBody(req);
      const prompt = buildFullThumbnailPrompt({
        platformId: String(body.platformId || 'youtube_16x9') as ThumbnailPlatformId,
        customWidth: Number(body.customWidth) || undefined,
        customHeight: Number(body.customHeight) || undefined,
        language: String(body.language || 'vi') as ThumbnailLanguage,
        videoTitle: String(body.videoTitle || ''),
        contentSummary: String(body.contentSummary || ''),
        visualConcept: typeof body.visualConcept === 'string' ? body.visualConcept : undefined,
        caption: typeof body.caption === 'string' ? body.caption : undefined,
        badge: typeof body.badge === 'string' ? body.badge : undefined,
        textMode: String(body.textMode || 'ai_text') as ThumbnailTextMode,
        archetype: String(body.archetype || 'shock') as ThumbnailArchetypeId,
        colorPreset: String(body.colorPreset || 'yellow') as ThumbnailColorPresetId,
        customNotes: typeof body.customNotes === 'string' ? body.customNotes : undefined,
        hasClipGrid: Boolean(body.hasClipGrid),
        hasHeroFrame: Boolean(body.hasHeroFrame),
        hasExtraRef: Boolean(body.hasExtraRef),
      });
      return sendJson(res, 200, { ok: true, prompt });
    }

    if (method === 'POST' && action === 'generate') {
      const body = await readBody(req);
      const platformId = String(body.platformId || 'youtube_16x9') as ThumbnailPlatformId;
      const customWidth = Number(body.customWidth) || undefined;
      const customHeight = Number(body.customHeight) || undefined;
      const language = String(body.language || 'vi') as ThumbnailLanguage;
      const textMode = String(body.textMode || 'ai_text') as ThumbnailTextMode;
      const archetype = String(body.archetype || 'shock') as ThumbnailArchetypeId;
      const colorPreset = String(body.colorPreset || 'yellow') as ThumbnailColorPresetId;
      const provider = String(body.provider || 'gemini_web') as RemasterProvider;
      const videoTitle = String(body.videoTitle || '');
      const contentSummary = String(body.contentSummary || '');
      const caption = String(body.caption || '');
      const badge = String(body.badge || '');

      const tRoot = thumbnailsDirFor(epDir);
      const referencePaths: string[] = [];
      let hasClipGrid = false;
      let hasHeroFrame = false;
      let hasExtraRef = false;

      if (body.includeClipGrid !== false) {
        const gridInfo = resolveOrBuildClipGrid({
          episodeId: epId,
          episodeDir: epDir,
          dubDir,
          recapDir,
          videoFile: typeof body.videoFile === 'string' ? body.videoFile : undefined,
        });
        if (gridInfo && existsSync(gridInfo.absPath)) {
          referencePaths.push(gridInfo.absPath);
          hasClipGrid = true;
        }
      }
      if (body.includeHeroFrame && typeof body.heroRelFile === 'string' && body.heroRelFile.trim()) {
        const absHero = resolve(tRoot, body.heroRelFile.trim());
        if (absHero.startsWith(tRoot) && existsSync(absHero)) {
          referencePaths.push(absHero);
          hasHeroFrame = true;
        }
      }
      if (typeof body.extraRefRelFile === 'string' && body.extraRefRelFile.trim()) {
        const absExtra = resolve(tRoot, body.extraRefRelFile.trim());
        if (absExtra.startsWith(tRoot) && existsSync(absExtra)) {
          referencePaths.push(absExtra);
          hasExtraRef = true;
        }
      }

      const customPromptText = typeof body.promptOverride === 'string' && body.promptOverride.trim() ? body.promptOverride.trim() : '';
      const prompt =
        customPromptText ||
        buildFullThumbnailPrompt({
          platformId,
          customWidth,
          customHeight,
          language,
          videoTitle,
          contentSummary,
          visualConcept: typeof body.visualConcept === 'string' ? body.visualConcept : undefined,
          caption,
          badge,
          textMode,
          archetype,
          colorPreset,
          customNotes: typeof body.customNotes === 'string' ? body.customNotes : undefined,
          hasClipGrid,
          hasHeroFrame,
          hasExtraRef,
        });

      const opId = typeof body.opId === 'string' ? body.opId : '';
      const out = await executeThumbnailAiVersion({
        episodeId: epId,
        episodeDir: epDir,
        provider,
        prompt,
        referencePaths,
        platformId,
        customWidth,
        customHeight,
        language,
        textMode,
        caption,
        title: videoTitle || epId,
        archetype,
        onProgress: opId ? (pct, msg) => setProgress(opId, 'thumb-generate', pct, msg, pct >= 100 ? 'done' : 'running') : undefined,
      });
      return sendJson(res, 200, out);
    }

    if (method === 'POST' && action === 'edit') {
      const body = await readBody(req);
      const baseVersionId = String(body.baseVersionId || '');
      const editInstruction = String(body.editInstruction || '').trim();
      if (!editInstruction) {
        return sendJson(res, 400, { ok: false, error: 'Hãy nhập nội dung cần AI chỉnh sửa.' });
      }
      const versionsList = listThumbnailVersions(epId, epDir);
      const baseVer = versionsList.find((v) => v.id === baseVersionId);
      const tRoot = thumbnailsDirFor(epDir);
      const fallbackRel = typeof body.fallbackRelFile === 'string' ? body.fallbackRelFile : '';
      const baseAbs = baseVer ? resolve(tRoot, baseVer.file) : fallbackRel ? resolve(tRoot, fallbackRel) : '';
      if (!baseAbs || !baseAbs.startsWith(tRoot) || !existsSync(baseAbs)) {
        return sendJson(res, 404, { ok: false, error: 'Không tìm thấy ảnh version gốc để chỉnh sửa.' });
      }

      const platformId = (String(body.platformId || baseVer?.platformId || 'youtube_16x9') as ThumbnailPlatformId);
      const customWidth = Number(body.customWidth) || baseVer?.width;
      const customHeight = Number(body.customHeight) || baseVer?.height;
      const language = (String(body.language || baseVer?.language || 'vi') as ThumbnailLanguage);
      const provider = String(body.provider || 'gemini_web') as RemasterProvider;
      const videoTitle = String(body.videoTitle || baseVer?.title || '');
      const contentSummary = typeof body.contentSummary === 'string' ? body.contentSummary : '';
      const caption = typeof body.caption === 'string' ? body.caption : baseVer?.caption || '';

      const editRefs: string[] = [baseAbs];
      let hasClipGrid = false;
      let hasHeroFrame = false;
      if (body.includeClipRefs !== false) {
        if (body.includeClipGrid !== false) {
          const gridInfo = resolveOrBuildClipGrid({ episodeId: epId, episodeDir: epDir, dubDir, recapDir });
          if (gridInfo && existsSync(gridInfo.absPath) && gridInfo.absPath !== baseAbs) {
            editRefs.push(gridInfo.absPath);
            hasClipGrid = true;
          }
        }
        if (body.includeHeroFrame && typeof body.heroRelFile === 'string' && body.heroRelFile.trim()) {
          const absHero = resolve(tRoot, body.heroRelFile.trim());
          if (absHero.startsWith(tRoot) && existsSync(absHero) && absHero !== baseAbs) {
            editRefs.push(absHero);
            hasHeroFrame = true;
          }
        }
      }

      const prompt = buildConversationalEditPrompt({
        editInstruction,
        platformId,
        customWidth,
        customHeight,
        language,
        videoTitle,
        contentSummary,
        caption,
        hasClipGrid,
        hasHeroFrame,
      });

      const out = await executeThumbnailAiVersion({
        episodeId: epId,
        episodeDir: epDir,
        provider,
        prompt,
        referencePaths: editRefs,
        platformId,
        customWidth,
        customHeight,
        language,
        textMode: baseVer?.textMode || 'ai_text',
        caption,
        title: videoTitle || epId,
        archetype: baseVer?.archetype || 'cinema',
        parentId: baseVer?.id || null,
        editInstruction,
      });
      return sendJson(res, 200, out);
    }

    if (method === 'POST' && action === 'version-star') {
      const body = await readBody(req);
      const versionId = String(body.versionId || '');
      const versions = toggleStarThumbnailVersion(epId, epDir, versionId);
      return sendJson(res, 200, { ok: true, versions });
    }

    if (method === 'POST' && action === 'version-delete') {
      const body = await readBody(req);
      const versionId = String(body.versionId || '');
      const versions = deleteThumbnailVersion(epId, epDir, versionId);
      return sendJson(res, 200, { ok: true, versions });
    }

    if (method === 'POST' && action === 'scan-antigravity') {
      const body = await readBody(req);
      const scanned = scanAntigravityDroppedVersions(epId, epDir, {
        platformId: typeof body.platformId === 'string' ? (body.platformId as ThumbnailPlatformId) : undefined,
        language: typeof body.language === 'string' ? (body.language as ThumbnailLanguage) : undefined,
        title: typeof body.videoTitle === 'string' ? body.videoTitle : undefined,
        caption: typeof body.caption === 'string' ? body.caption : undefined,
        promptUsed: typeof body.promptUsed === 'string' ? body.promptUsed : undefined,
      });
      return sendJson(res, 200, { ok: true, ...scanned });
    }

    if (method === 'POST' && action === 'open-folder') {
      const tDir = thumbnailsDirFor(epDir);
      const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
      spawn(cmd, [tDir], { detached: true, stdio: 'ignore' }).unref();
      return sendJson(res, 200, { ok: true, path: tDir });
    }

    if (method === 'POST' && action === 'remaster') {
      const body = await readBody(req);
      const sourceRelFile = String(body.sourceRelFile || '');
      const absSource = resolve(epDir, 'thumbnails', sourceRelFile);
      if (!absSource.startsWith(resolve(epDir, 'thumbnails')) || !existsSync(absSource)) {
        return sendJson(res, 404, { ok: false, error: 'Không tìm thấy khung hình nguồn để remaster.' });
      }
      const platformId = (String(body.platformId || 'youtube_16x9') as ThumbnailPlatformId);
      const provider = (String(body.provider || 'gemini_web') as RemasterProvider);
      const styleMode = (String(body.styleMode || 'clean_cinematic') as RemasterStyleMode);
      const opId = typeof body.opId === 'string' ? body.opId : '';
      const result = await remasterThumbnailWithNanoBanana({
        episodeId: epId,
        episodeDir: epDir,
        sourceImagePath: absSource,
        platformId,
        customWidth: Number(body.customWidth) || undefined,
        customHeight: Number(body.customHeight) || undefined,
        provider,
        styleMode,
        customPrompt: typeof body.customPrompt === 'string' ? body.customPrompt : undefined,
        forceRefresh: Boolean(body.forceRefresh),
        onProgress: opId ? (pct, msg) => setProgress(opId, 'thumb-remaster', pct, msg, pct >= 100 ? 'done' : 'running') : undefined,
      });
      return sendJson(res, 200, result);
    }

    if (method === 'POST' && action === 'lint') {
      const body = await readBody(req);
      const state = body.state as ThumbnailLayerState;
      const videoTitle = typeof body.videoTitle === 'string' ? body.videoTitle : '';
      const candidate = (body.candidate as FrameCandidate | null) ?? null;
      return sendJson(res, 200, { ok: true, ...lintThumbnailCtr({ state, videoTitle, candidate }) });
    }

    if (method === 'POST' && action === 'save') {
      const body = await readBody(req, 14 * 1024 * 1024);
      const item = saveExportedThumbnail({
        episodeId: epId,
        episodeDir: epDir,
        platformId: (String(body.platformId || 'youtube_16x9') as ThumbnailPlatformId),
        width: Number(body.width) || 1280,
        height: Number(body.height) || 720,
        dataUrl: String(body.dataUrl || ''),
        caption: String(body.caption || ''),
        ctrScore: Number(body.ctrScore) || 0,
        state: body.state as ThumbnailLayerState | undefined,
        customStem: typeof body.customStem === 'string' ? body.customStem : undefined,
      });
      return sendJson(res, 200, { ok: true, item, savedThumbnails: listSavedThumbnails(epId, epDir) });
    }

    if (method === 'DELETE') {
      const remaining = deleteSavedThumbnail(epId, epDir, action);
      return sendJson(res, 200, { ok: true, savedThumbnails: remaining });
    }
  }

  // ---- Shadiao Bear Global Asset Vault & Pre-Render Casting Deck APIs ----
  if (method === 'GET' && path === '/api/3d/set-kits') {
    const kits = listAllSetKits();
    return sendJson(res, 200, { ok: true, total: kits.length, kits });
  }

  if (method === 'GET' && path === '/api/shadiao/vault') {
    const category = (url.searchParams.get('category') || undefined) as VaultAssetCategory | undefined;
    const genre = (url.searchParams.get('genre') || undefined) as ShadiaoGenre | undefined;
    const search = (url.searchParams.get('search') || '').trim();
    const limit = Math.max(1, Math.min(200, Number(url.searchParams.get('limit') || 80) || 80));

    if (search) {
      const hits = await searchVaultSemantic(search, { category, genre, limit });
      const items = hits.map((h) => ({ ...h.item, matchScore: h.score }));
      return sendJson(res, 200, { ok: true, mode: 'semantic_hybrid_onnx', items, total: items.length });
    }
    const allItems = listVaultAssets({ category, genre });
    const byCategory: Record<string, number> = {};
    for (const it of allItems) byCategory[it.category] = (byCategory[it.category] || 0) + 1;
    return sendJson(res, 200, {
      ok: true,
      mode: 'catalog',
      items: allItems.slice(0, limit),
      total: allItems.length,
      byCategory,
    });
  }

  if (method === 'POST' && path === '/api/shadiao/vault/reindex') {
    const report = await indexAllVaultAssets({ skipEmbeddings: false });
    return sendJson(res, 200, { ok: true, report });
  }

  if (method === 'POST' && path === '/api/shadiao/vault/save') {
    const body = await readBody(req);
    const name = String(body.name || '').trim();
    const category = String(body.category || 'character') as VaultAssetCategory;
    const genres: ShadiaoGenre[] = Array.isArray(body.genres) ? (body.genres as ShadiaoGenre[]) : ['xianxia'];
    const tags = Array.isArray(body.tags) ? body.tags.map((t) => String(t)) : [name];
    const description = String(body.description || name);
    const sourceFilePath = String(body.sourceFilePath || `procedural://${Date.now()}`);
    if (!name) return sendJson(res, 400, { ok: false, error: 'Thiếu tên tài nguyên' });
    const item = saveAssetToVault({
      id: typeof body.id === 'string' ? body.id : undefined,
      name,
      category,
      genres,
      gender: body.gender as 'male' | 'female' | 'neutral' | undefined,
      tags,
      description,
      source: sourceFilePath.includes('://') ? 'procedural' : 'ai_generated',
      sourceFilePath,
    });
    return sendJson(res, 200, { ok: true, item });
  }

  if (method === 'POST' && path === '/api/shadiao/compile') {
    const body = await readBody(req);
    const episodeId = String(body.episodeId || '').trim();
    if (!ID_RE.test(episodeId)) return sendJson(res, 400, { ok: false, error: 'Mã tập không hợp lệ' });
    const genre = (body.genre || 'xianxia') as ShadiaoGenre;
    const aspectRatio = (body.aspectRatio || '9:16') as ShadiaoAspectRatio;
    const faceStyle = (body.faceStyle || 'hybrid_flip') as ShadiaoFaceStyle;
    const seriesId = typeof body.seriesId === 'string' && body.seriesId.trim() ? body.seriesId.trim() : undefined;
    const seriesBible = seriesId ? readSeriesBible(seriesId) : null;

    let dslText = String(body.dsl || '').trim();
    let distilledMeta: ReturnType<typeof distillNovelText> | null = null;
    if (!dslText && typeof body.dialogueText === 'string' && body.dialogueText.trim()) {
      dslText = convertDialogueTextToDslZeroToken({
        title: String(body.title || episodeId),
        genre,
        aspectRatio,
        faceStyle,
        targetDurationSec: Number(body.targetDurationSec || 60),
        text: body.dialogueText,
      });
    } else if (!dslText && typeof body.novelText === 'string' && body.novelText.trim()) {
      distilledMeta = distillNovelText(body.novelText, Number(body.targetDurationSec || 60));
      dslText = convertDialogueTextToDslZeroToken({
        title: String(body.title || episodeId),
        genre,
        aspectRatio,
        faceStyle,
        targetDurationSec: Number(body.targetDurationSec || 60),
        text: distilledMeta.distilled,
      });
    }
    if (!dslText) return sendJson(res, 400, { ok: false, error: 'Cần cung cấp dsl, dialogueText hoặc novelText' });

    let compiled = compileShadiaoDslToScript(dslText, {
      genre,
      aspectRatio,
      faceStyle,
      motionStyle: body.motionStyle === 'comedy_bouncy' ? 'comedy_bouncy' : 'anime_cinematic',
      seriesId,
      inputMode: typeof body.inputMode === 'string' ? (body.inputMode as CompiledShadiaoScript['shadiao']['inputMode']) : undefined,
      language: typeof body.language === 'string' ? body.language : 'vi',
      ttsEngine: body.ttsEngine === 'edge' ? 'edge' : 'vieneu',
      titleOverride: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : undefined,
    });
    const manifest = await resolveEpisodeAssetsAsync(compiled, { episodeId, seriesBible });
    compiled = applyCastingDeckToScript(compiled, manifest);
    const lint = lintShadiaoScript(compiled, seriesBible);

    const epDir = resolve(OUTPUT_DIR, episodeId);
    mkdirSync(epDir, { recursive: true });
    writeFileSync(resolve(epDir, 'story.dsl'), dslText, 'utf8');
    writeFileSync(resolve(epDir, 'script.json'), JSON.stringify(compiled, null, 2), 'utf8');
    writeFileSync(resolve(epDir, 'casting_deck.json'), JSON.stringify(manifest, null, 2), 'utf8');
    return sendJson(res, 200, { ok: true, episodeId, script: compiled, manifest, lint, distilledMeta });
  }

  const stepInspectMatch = /^\/api\/episodes\/([^/]+)\/step-inspect$/.exec(path);
  if (method === 'GET' && stepInspectMatch) {
    const epId = decodeURIComponent(stepInspectMatch[1]);
    if (!ID_RE.test(epId)) return sendJson(res, 400, { ok: false, error: 'Mã tập không hợp lệ' });
    const epDir = resolve(OUTPUT_DIR, epId);
    const dslPath = resolve(epDir, 'story.dsl');
    const scriptPath = resolve(epDir, 'script.json');
    const timelinePath = resolve(epDir, 'timeline.json');
    const deckPath = resolve(epDir, 'casting_deck.json');
    const qaMetricsPath = resolve(epDir, 'qa_metrics.json');
    const qaVerdictPath = resolve(epDir, 'qa_verdict.json');
    const audioMasteredPath = resolve(epDir, 'audio_mastered.mp3');
    const voiceoverPath = resolve(epDir, 'voiceover.mp3');
    const stillsPath = resolve(epDir, 'stills_qa.jpg');
    const finalPath = resolve(epDir, 'final.mp4');

    const dslText = existsSync(dslPath) ? readFileSync(dslPath, 'utf8') : '';
    const scriptObj = existsSync(scriptPath) ? readJson<CompiledShadiaoScript>(scriptPath) : null;
    const tlObj = existsSync(timelinePath)
      ? readJson<{
          totalDurationSec?: number;
          scenes?: Array<{ id?: number; startSec?: number; endSec?: number; narration?: string; speaker?: string }>;
        }>(timelinePath)
      : null;
    const deck = existsSync(deckPath) ? readJson<CastingDeckManifest>(deckPath) : null;
    const qaMetrics = existsSync(qaMetricsPath) ? readJson<Record<string, unknown>>(qaMetricsPath) : null;
    const qaVerdict = existsSync(qaVerdictPath) ? readJson<Record<string, unknown>>(qaVerdictPath) : null;

    const tlSceneById = new Map((tlObj?.scenes ?? []).map((s) => [s.id, s]));
    const scenes = (scriptObj?.scenes ?? []).map((sc) => {
      const tls = tlSceneById.get(sc.id);
      return {
        id: sc.id,
        beat: sc.beat,
        speaker: sc.speaker,
        voiceId: scriptObj?.voice_defaults?.[sc.speaker] ?? '',
        narration: sc.narration,
        bgId: sc.shadiaoShot?.bgId ?? sc.location,
        camera: sc.shadiaoShot?.camera ?? sc.camera,
        vfx: sc.shadiaoShot?.vfx ?? [],
        approved: Boolean(sc.shadiaoShot?.approved),
        startSec: tls?.startSec ?? null,
        endSec: tls?.endSec ?? null,
        actors: (sc.shadiaoShot?.actors ?? []).map((a) => ({
          id: a.id,
          name: scriptObj?.shadiao?.characters?.[a.id]?.name ?? a.id,
          emotion: a.emotion,
          action: a.action,
          facePreset: a.facePreset ?? '',
          bearFlip: Boolean(a.bearFlip),
        })),
      };
    });

    const audioFile = existsSync(audioMasteredPath)
      ? 'audio_mastered.mp3'
      : existsSync(voiceoverPath)
        ? 'voiceover.mp3'
        : null;

    return sendJson(res, 200, {
      ok: true,
      episodeId: epId,
      hasDsl: Boolean(dslText),
      dslText,
      title: scriptObj?.title ?? epId,
      engine: scriptObj?.engine ?? 'shadiao-bear',
      language: scriptObj?.language ?? 'vi',
      genre: scriptObj?.shadiao?.genre ?? '',
      aspectRatio: scriptObj?.shadiao?.aspectRatio ?? '',
      faceStyle: scriptObj?.shadiao?.faceStyle ?? '',
      bgm: scriptObj?.bgm ?? '',
      rate: (() => {
        const raw = (scriptObj as unknown as { rate?: unknown } | null)?.rate;
        if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
        if (typeof raw === 'string') {
          const m = raw.trim().match(/^([+-]?\d+(?:\.\d+)?)%$/);
          if (m) return Number((1 + Number(m[1]) / 100).toFixed(2));
        }
        return 1.0;
      })(),
      voiceDefaults: scriptObj?.voice_defaults ?? {},
      characters: Object.values(scriptObj?.shadiao?.characters ?? {}),
      backgrounds: Object.values(scriptObj?.shadiao?.backgrounds ?? {}),
      scenes,
      audioUrl: audioFile ? `/media/output/${encodeURIComponent(epId)}/${audioFile}` : null,
      durationSec: tlObj?.totalDurationSec ?? null,
      shortsSafe:
        typeof tlObj?.totalDurationSec === 'number'
          ? ((scriptObj as { targetDurationSec?: number } | null)?.targetDurationSec ?? 60) <= 60
            ? tlObj.totalDurationSec <= 59.5
            : true
          : null,
      stillsUrl: existsSync(stillsPath) ? `/media/output/${encodeURIComponent(epId)}/stills_qa.jpg` : null,
      finalUrl: existsSync(finalPath) ? `/media/output/${encodeURIComponent(epId)}/final.mp4` : null,
      storyChatUrl: deck?.storyChatUrl ?? null,
      deck,
      qaMetrics,
      qaVerdict,
    });
  }

  const storyEditMatch = /^\/api\/episodes\/([^/]+)\/story-edit$/.exec(path);
  if (method === 'POST' && storyEditMatch) {
    const epId = decodeURIComponent(storyEditMatch[1]);
    if (!ID_RE.test(epId)) return sendJson(res, 400, { ok: false, error: 'Mã tập không hợp lệ' });
    const epDir = resolve(OUTPUT_DIR, epId);
    const body = (await readBody(req).catch(() => ({}))) as {
      dslText?: string;
      title?: string;
      genre?: string;
      aspectRatio?: string;
      scenes?: Array<{ id: number; narration?: string; speaker?: string }>;
    };
    const dslPath = resolve(epDir, 'story.dsl');
    const scriptPath = resolve(epDir, 'script.json');
    if (typeof body.dslText === 'string' && body.dslText.trim()) {
      mkdirSync(epDir, { recursive: true });
      writeFileSync(dslPath, body.dslText.trim(), 'utf8');
      const prevScript = existsSync(scriptPath) ? readJson<CompiledShadiaoScript>(scriptPath) : null;
      const comp = await compileDslFromDisk(epId, {
        language: prevScript?.language ?? 'vi',
        shadiao: prevScript?.shadiao ?? {},
      });
      return sendJson(res, 200, { ok: true, recompiled: true, scenes: comp.scenes, lintIssues: comp.lintIssues });
    }
    if (!existsSync(scriptPath)) {
      return sendJson(res, 404, { ok: false, error: 'Chưa có script.json' });
    }
    const sc = readJson<CompiledShadiaoScript>(scriptPath);
    if (!sc) return sendJson(res, 404, { ok: false, error: 'Không đọc được script.json' });
    if (typeof body.title === 'string' && body.title.trim()) sc.title = body.title.trim();
    if (sc.shadiao) {
      if (typeof body.genre === 'string' && ['xianxia', 'xuanhuan', 'zombie', 'modern'].includes(body.genre.trim())) {
        sc.shadiao.genre = body.genre.trim() as ShadiaoGenre;
      }
      if (typeof body.aspectRatio === 'string' && ['9:16', '16:9', '9:16-letterbox'].includes(body.aspectRatio.trim())) {
        sc.shadiao.aspectRatio = body.aspectRatio.trim() as ShadiaoAspectRatio;
      }
    }
    if (Array.isArray(body.scenes)) {
      for (const patch of body.scenes) {
        const target = sc.scenes.find((s) => s.id === Number(patch.id));
        if (!target) continue;
        if (typeof patch.narration === 'string' && patch.narration.trim()) target.narration = patch.narration.trim();
        if (typeof patch.speaker === 'string' && patch.speaker.trim()) target.speaker = patch.speaker.trim();
      }
    }
    writeFileSync(scriptPath, JSON.stringify(sc, null, 2), 'utf8');
    return sendJson(res, 200, { ok: true, recompiled: false, scenes: sc.scenes.length });
  }

  const audioEditMatch = /^\/api\/episodes\/([^/]+)\/audio-edit$/.exec(path);
  if (method === 'POST' && audioEditMatch) {
    const epId = decodeURIComponent(audioEditMatch[1]);
    if (!ID_RE.test(epId)) return sendJson(res, 400, { ok: false, error: 'Mã tập không hợp lệ' });
    const epDir = resolve(OUTPUT_DIR, epId);
    const scriptPath = resolve(epDir, 'script.json');
    if (!existsSync(scriptPath)) {
      return sendJson(res, 404, { ok: false, error: 'Chưa có script.json' });
    }
    const sc = readJson<CompiledShadiaoScript & { rate?: string }>(scriptPath);
    if (!sc) return sendJson(res, 404, { ok: false, error: 'Không đọc được script.json' });

    const body = (await readBody(req).catch(() => ({}))) as {
      bgm?: string;
      rate?: number | string;
      voiceDefaults?: Record<string, string>;
      scenes?: Array<{ id: number; narration?: string }>;
      autoPickVoiceAndBgm?: boolean;
      jobId?: string;
      rerunAudio?: boolean;
      audioStepIndex?: number;
    };

    if (body.autoPickVoiceAndBgm) {
      const lang: 'vi' | 'en' = String(sc.language ?? 'vi').toLowerCase().startsWith('en') ? 'en' : 'vi';
      const topicHint = `${sc.title ?? ''} ${(sc.scenes ?? []).slice(0, 3).map((s) => s.narration ?? '').join(' ')}`.trim();
      const recVoice = recommendVoiceForTopic(topicHint, lang);
      sc.voice_defaults = sc.voice_defaults ?? { narrator: recVoice.id };
      sc.voice_defaults.narrator = recVoice.id;
      if (recVoice.recommendedRate) sc.rate = recVoice.recommendedRate;
      try {
        const bgmMatch = await ensureBgmForTopic(topicHint || (sc.shadiao?.genre ?? 'modern'), sc.engine ?? 'shadiao-bear');
        if (bgmMatch?.filename) sc.bgm = bgmMatch.filename;
      } catch {
        // non-fatal
      }
    } else {
      if (typeof body.bgm === 'string' && body.bgm.trim()) {
        sc.bgm = body.bgm.trim();
      }
      if (typeof body.rate === 'number' && Number.isFinite(body.rate) && body.rate >= 0.7 && body.rate <= 1.5) {
        const pct = Math.round((body.rate - 1) * 100);
        sc.rate = `${pct >= 0 ? '+' : ''}${pct}%`;
      } else if (typeof body.rate === 'string' && /^[+-]?\d+(?:\.\d+)?%$/.test(body.rate.trim())) {
        sc.rate = body.rate.trim();
      }
      if (body.voiceDefaults && typeof body.voiceDefaults === 'object') {
        sc.voice_defaults = { ...(sc.voice_defaults ?? {}) };
        for (const [k, v] of Object.entries(body.voiceDefaults)) {
          if (typeof v === 'string' && v.trim()) {
            sc.voice_defaults[k] = v.trim();
          }
        }
      }
    }

    if (Array.isArray(body.scenes)) {
      for (const patch of body.scenes) {
        const target = sc.scenes.find((s) => s.id === Number(patch.id));
        if (!target) continue;
        if (typeof patch.narration === 'string' && patch.narration.trim()) {
          target.narration = patch.narration.trim();
        }
      }
    }

    writeFileSync(scriptPath, JSON.stringify(sc, null, 2), 'utf8');

    let reQueuedJobId: string | null = null;
    if (body.rerunAudio && typeof body.jobId === 'string' && body.jobId.trim()) {
      const qj = queueManager.getJob(body.jobId.trim());
      if (qj) {
        const idx =
          typeof body.audioStepIndex === 'number' && Number.isFinite(body.audioStepIndex)
            ? body.audioStepIndex
            : qj.steps.findIndex((s) => s.milestoneKey === 'audio' || /audio/i.test(s.id));
        if (idx >= 0) {
          const r = queueManager.resumeJob(qj.id, { retryStepIndex: idx });
          if (r.ok) reQueuedJobId = qj.id;
        }
      }
    }

    return sendJson(res, 200, {
      ok: true,
      bgm: sc.bgm,
      rate: sc.rate ?? 1.0,
      voiceDefaults: sc.voice_defaults,
      reQueuedJobId,
    });
  }

  if (method === 'GET' && path === '/api/threejs/char-vault') {
    const idx = loadCharVaultIndex();
    const kind = url.searchParams.get('kind') || '';
    const items = kind ? idx.items.filter((it) => it.kind === kind) : idx.items;
    return sendJson(res, 200, {
      ok: true,
      items: items.map((it) => ({
        ...it,
        filePath: `workspace/assets/3d_char_vault/${it.relPath}`,
        previewPath: `workspace/assets/3d_char_vault/${it.relPath}`,
      })),
      builtinCatalog: getBuiltinCharCatalog(),
    });
  }

  async function rewriteCastingPromptWithAi(opts: {
    engine: 'threejs-2d3d' | 'shadiao-bear';
    slotType: string;
    label: string;
    genre?: string;
    styleMode?: string;
    currentPrompt: string;
    instruction: string;
    paperCutOutline?: boolean;
    artStyle?: string;
    storyChatUrl?: string;
  }): Promise<{
    rewrittenPrompt: string;
    summaryVi: string;
    providerUsed: 'gemini_api' | 'gemini_web' | 'local_merge';
    modelUsed: string;
  }> {
    const cleanInstruction = opts.instruction.trim();
    const basePrompt = opts.currentPrompt.trim();
    const profile = resolveVisualStyleProfile(opts.engine, opts.styleMode);
    const styleLock =
      opts.engine === 'threejs-2d3d'
        ? [
            opts.paperCutOutline ? profile.rewriteLockCharacter : profile.rewriteLockBackground,
            opts.artStyle ? `Art direction note: ${opts.artStyle}.` : '',
          ]
            .filter(Boolean)
            .join(' ')
        : [
            `Genre: ${opts.genre || 'modern'}.`,
            opts.slotType === 'character' ? profile.rewriteLockCharacter : profile.rewriteLockBackground,
          ].join(' ');

    const llmPrompt = [
      `You are an expert English Image Prompt Director for Gemini Image Generation (Nano Banana 2 / Gemini Image).`,
      `Slot: "${opts.label}" (type: ${opts.slotType}).`,
      styleLock,
      `CURRENT ENGLISH PROMPT:\n"""\n${basePrompt || opts.label}\n"""`,
      `USER EDIT REQUEST (Vietnamese or English):\n"""\n${cleanInstruction}\n"""`,
      `TASK: Rewrite the CURRENT ENGLISH PROMPT to accurately and vividly apply the USER EDIT REQUEST while preserving the character identity, composition, and ALL critical art-direction/background locks above.`,
      `If the user asks to change clothing, color, expression, pose, props, or lighting, update or replace any conflicting parts of the current prompt cleanly.`,
      `Return STRICT JSON only (no markdown fences):`,
      `{"rewrittenPrompt":"<single clean English image generation prompt, 35-95 words>","summaryVi":"<1 short Vietnamese sentence summarizing what was changed>"}`,
    ].join('\n\n');

    const parseJsonResult = (raw: string): { rewrittenPrompt: string; summaryVi: string } | null => {
      const cleaned = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start >= 0 && end > start) {
        try {
          const parsed = JSON.parse(cleaned.slice(start, end + 1)) as {
            rewrittenPrompt?: string;
            summaryVi?: string;
          };
          if (typeof parsed.rewrittenPrompt === 'string' && parsed.rewrittenPrompt.trim().length > 10) {
            return {
              rewrittenPrompt: parsed.rewrittenPrompt.trim(),
              summaryVi:
                typeof parsed.summaryVi === 'string' && parsed.summaryVi.trim()
                  ? parsed.summaryVi.trim()
                  : `Đã cập nhật prompt theo yêu cầu: "${cleanInstruction}"`,
            };
          }
        } catch {
          // fall through
        }
      }
      return null;
    };

    // 1. Primary: Gemini 3.x REST API (fast ~1-2s, reads active model from TrendSettings)
    const settings = readTrendSettings();
    const apiKey = (process.env.GEMINI_API_KEY || settings.geminiApiKey || '').trim();
    if (apiKey) {
      const configured = (settings.geminiVisionModel || 'gemini-3.5-flash-lite').trim() || 'gemini-3.5-flash-lite';
      const candidates = [...new Set([configured, 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.1-flash-lite'])];
      for (const model of candidates) {
        try {
          const resp = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contents: [{ role: 'user', parts: [{ text: llmPrompt }] }],
                generationConfig: { temperature: 0.25, responseMimeType: 'application/json' },
              }),
              signal: AbortSignal.timeout(18_000),
            },
          );
          if (!resp.ok) continue;
          const json = (await resp.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
          };
          const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
          const parsed = parseJsonResult(rawText);
          if (parsed) {
            return {
              ...parsed,
              providerUsed: 'gemini_api',
              modelUsed: model,
            };
          }
        } catch {
          // try next fallback model
        }
      }
    }

    // 2. Fallback: Gemini Web Free ($0)
    try {
      const webRes = await sendToGeminiWeb({
        prompt: llmPrompt,
        followUp: false,
        timeoutMs: 45_000,
      });
      const parsed = parseJsonResult(webRes.text || '');
      if (parsed) {
        return {
          ...parsed,
          providerUsed: 'gemini_web',
          modelUsed: 'Gemini Web Free',
        };
      }
    } catch {
      // fall through to deterministic local merge
    }

    // 3. Offline fallback: deterministic merge so user is never blocked
    const merged = basePrompt
      ? `${basePrompt.replace(/[.\s]+$/, '')}. Edit adjustments: ${cleanInstruction}.`
      : `${opts.label}, ${cleanInstruction}`;
    return {
      rewrittenPrompt: merged,
      summaryVi: `Đã ghép trực tiếp ghi chú sửa vào prompt (chưa có kết nối Gemini API/Web).`,
      providerUsed: 'local_merge',
      modelUsed: 'local',
    };
  }

  const castingMatch = /^\/api\/episodes\/([^/]+)\/casting-deck(?:\/(select|generate|rewrite-prompt|design-vector|regen-sheet|update-scene|approve|confirm|vfx-edit))?$/.exec(path);
  if (castingMatch) {
    const epId = decodeURIComponent(castingMatch[1]);
    const subAction = castingMatch[2];
    if (!ID_RE.test(epId)) return sendJson(res, 400, { ok: false, error: 'Mã tập không hợp lệ' });
    const epDir = resolve(OUTPUT_DIR, epId);
    const scriptPath = resolve(epDir, 'script.json');
    if (!existsSync(scriptPath)) return sendJson(res, 404, { ok: false, error: 'Chưa tìm thấy script.json của tập' });
    const rawScript = JSON.parse(readFileSync(scriptPath, 'utf8')) as Record<string, unknown>;

    // ── THREE.JS 2D-IN-3D CASTING DECK ADAPTER (Pillar 3) ──────────────────────
    if (rawScript.engine === 'threejs-2d3d') {
      const planPath = resolve(epDir, 'world_plan.json');
      const deckPath = resolve(epDir, 'casting_deck.json');
      const plan: CompiledWorldPlan = existsSync(planPath)
        ? (JSON.parse(readFileSync(planPath, 'utf8')) as CompiledWorldPlan)
        : ({
            version: '4.0-declarative',
            worldId: String(rawScript.worldId || epId),
            aspectRatio: rawScript.aspectRatio === '16:9' ? '16:9' : '9:16',
            characterStyle: rawScript.characterStyle === 'ai_25d' ? 'ai_25d' : rawScript.characterStyle === 'ai_stickman' ? 'ai_stickman' : 'vector_pro',
            stages: [],
            setKits: {},
            props: [],
            crowds: [],
            callouts: [],
            sceneActorTransforms: {},
            cameraPlans: {},
            assetSlots: [],
            customProps: [],
            solverReport: { totalObjects: 0, overlapCount: 0, ungroundedCount: 0, frustumClampedActors: 0 },
          } as CompiledWorldPlan);

      const savedDeck = existsSync(deckPath)
        ? (JSON.parse(readFileSync(deckPath, 'utf8')) as Record<string, unknown>)
        : {};
      const castMap = (rawScript.cast && typeof rawScript.cast === 'object' && !Array.isArray(rawScript.cast)
        ? (rawScript.cast as Record<string, Record<string, unknown>>)
        : {});

      const buildThreeJsManifest = (checkAlphaNow = false) => {
        const prevSlotsArr = Array.isArray(savedDeck.slots)
          ? (savedDeck.slots as Array<Record<string, unknown>>)
          : [];
        const prevApprovedByKey = new Map<string, boolean>();
        for (const ps of prevSlotsArr) {
          if (typeof ps.slotKey === 'string') prevApprovedByKey.set(ps.slotKey, Boolean(ps.approved));
        }

        const uiSlots = (plan.assetSlots || []).map((s) => {
          const absOut = resolve(epDir, s.relPath);
          const fileExists = existsSync(absOut);
          let alphaOk = s.paperCutOutline ? s.alphaOk : true;
          let alphaError = s.alphaError;
          if (s.paperCutOutline && fileExists && (checkAlphaNow || alphaOk === undefined)) {
            const chk = verifyPngAlphaQuality(absOut);
            alphaOk = chk.alphaOk;
            alphaError = chk.alphaOk ? undefined : chk.error || 'Thiếu nền trong suốt (4 góc không trong suốt)';
            s.alphaOk = alphaOk;
            s.alphaError = alphaError;
          }
          const castMeta = s.slotType === 'cast' ? castMap[s.refId] || {} : {};
          const tier =
            fileExists && alphaOk !== false
              ? 'REUSE_EXACT'
              : s.vaultSource === 'suggested'
                ? 'SUGGEST_REMIX'
                : 'GENERATE_NEW';
          return {
            slotKey: s.slotKey,
            slotType: s.slotType,
            id: s.refId,
            stageId: s.stageId,
            label: s.label,
            description: s.prompt,
            suggestedPrompt: s.prompt,
            editNotes: typeof (s.meta as Record<string, unknown> | undefined)?.editNotes === 'string'
              ? String((s.meta as Record<string, unknown>).editNotes)
              : '',
            selectedFilePath: fileExists ? `workspace/output/${epId}/${s.relPath}` : '',
            selectedAssetId: s.vaultId || s.refId,
            selectedSource: s.vaultSource === 'reused' ? 'vault_reused' : fileExists ? 'ai_generated' : 'pending',
            tier,
            confidence: fileExists && alphaOk !== false ? 1.0 : s.vaultScore ?? 0,
            paperCutOutline: Boolean(s.paperCutOutline),
            alphaOk: s.paperCutOutline ? Boolean(alphaOk) : true,
            alphaError,
            vaultId: s.vaultId,
            vaultSource: s.vaultSource,
            saveToVault: s.saveToVault !== false,
            approved: prevApprovedByKey.get(s.slotKey) ?? false,
            characterStyle: (castMeta.characterStyle as string) || plan.characterStyle || 'vector_pro',
            species: (castMeta.species as string) || (s.meta?.species as string) || 'human',
            outfit: (castMeta.outfit as string) || (s.meta?.outfit as string) || 'hoodie',
            hairStyle: (castMeta.hairStyle as string) || (s.meta?.hairStyle as string) || 'side_part',
            hat: (castMeta.hat as string) || '',
            facialHair: (castMeta.facialHair as string) || '',
            heldItem: (castMeta.heldItem as string) || '',
            voiceId: (castMeta.voice as string) || '',
          };
        });

        const reusedCount = uiSlots.filter((x) => x.tier === 'REUSE_EXACT').length;
        const remixCount = uiSlots.filter((x) => x.tier === 'SUGGEST_REMIX').length;
        const needsGenerateCount = uiSlots.filter((x) => x.tier === 'GENERATE_NEW').length;

        return {
          version: '5.0-threejs',
          episodeId: epId,
          engine: 'threejs-2d3d',
          characterStyle: plan.characterStyle || 'vector_pro',
          storyChatUrl: typeof savedDeck.storyChatUrl === 'string' ? savedDeck.storyChatUrl : undefined,
          summary: {
            totalSlots: uiSlots.length,
            reusedCount,
            remixCount,
            needsGenerateCount,
          },
          slots: uiSlots,
        };
      };

      if (method === 'GET' && !subAction) {
        const forceRefresh = url.searchParams.get('refresh') === '1';
        const manifest = buildThreeJsManifest(forceRefresh || true);
        writeFileSync(planPath, JSON.stringify(plan, null, 2), 'utf8');
        const scenesSummary = (Array.isArray(rawScript.scenes) ? rawScript.scenes : []).map((sc: Record<string, unknown>) => ({
          id: sc.id,
          beat: sc.beat,
          speaker: sc.speaker,
          dialogueActor: sc.dialogueActor,
          narration: sc.narration,
          camera: sc.camera,
          approved: true,
        }));
        const boardPath = resolve(epDir, 'director_board.json');
        let directorBoard = plan.directorBoard || null;
        if (!directorBoard && existsSync(boardPath)) {
          try {
            directorBoard = JSON.parse(readFileSync(boardPath, 'utf8'));
          } catch {
            directorBoard = null;
          }
        }
        return sendJson(res, 200, {
          ok: true,
          engine: 'threejs-2d3d',
          manifest,
          directorBoard,
          scenes: scenesSummary,
          facePresets: [],
          builtinCatalog: getBuiltinCharCatalog(),
          castingConfirmed: Boolean(rawScript.castingConfirmed),
          stillsExists: existsSync(resolve(epDir, 'stills_qa.jpg')),
          sheetUrl: existsSync(resolve(epDir, 'bang_nhan_vat.png'))
            ? `/api/episodes/${encodeURIComponent(epId)}/file/bang_nhan_vat.png`
            : null,
          vectorCast: Object.entries(castMap).map(([id, c]) => ({
            id,
            displayName: String(c.displayName || c.name || id),
            role: String(c.role || ''),
            bodyType: String(c.bodyType || 'normal'),
            color: String(c.color || '#2563eb'),
            hairColor: String(c.hairColor || '#1e293b'),
            outfit: String(c.outfit || 'hoodie'),
            hairStyle: String(c.hairStyle || 'side_part'),
            hat: String(c.hat || ''),
            facialHair: String(c.facialHair || ''),
            heldItem: String(c.heldItem || ''),
            hasGlasses: Boolean(c.hasGlasses),
            species: String(c.species || 'human'),
            characterStyle: String(c.characterStyle || plan.characterStyle || 'vector_pro'),
          })),
          customCharPartsCount: Object.keys(plan.customCharParts || {}).length,
        });
      }

      if (method === 'POST' && subAction === 'design-vector') {
        const body = await readBody(req);
        const instruction = typeof body.instruction === 'string' ? body.instruction.trim() : '';
        const castId = typeof body.castId === 'string' && body.castId.trim() ? body.castId.trim() : undefined;
        const designed = await designVectorCastWithGeminiWeb({
          episodeId: epId,
          epDir,
          instruction: instruction || undefined,
          castId,
        });
        return sendJson(res, designed.ok ? 200 : 400, {
          ...designed,
          sheetUrl: existsSync(resolve(epDir, 'bang_nhan_vat.png'))
            ? `/api/episodes/${encodeURIComponent(epId)}/file/bang_nhan_vat.png`
            : null,
        });
      }

      if (method === 'POST' && subAction === 'regen-sheet') {
        const sh = regenerateCharacterSheet(epDir);
        return sendJson(res, sh.ok ? 200 : 500, {
          ok: sh.ok,
          error: sh.error,
          sheetUrl: sh.ok ? `/api/episodes/${encodeURIComponent(epId)}/file/bang_nhan_vat.png` : null,
        });
      }

      if (method === 'POST' && subAction === 'select') {
        const body = await readBody(req);
        const slotKey = String(body.slotKey || '');
        const slot = (plan.assetSlots || []).find((s) => s.slotKey === slotKey);
        if (!slot) return sendJson(res, 404, { ok: false, error: `Không tìm thấy slot "${slotKey}"` });
        const absOut = resolve(epDir, slot.relPath);
        mkdirSync(resolve(absOut, '..'), { recursive: true });

        if (typeof body.suggestedPrompt === 'string' && body.suggestedPrompt.trim()) {
          slot.prompt = body.suggestedPrompt.trim();
        }
        if (slot.slotType === 'cast' && castMap[slot.refId]) {
          const cm = castMap[slot.refId];
          for (const k of ['characterStyle', 'species', 'outfit', 'hairStyle', 'hat', 'facialHair', 'heldItem'] as const) {
            if (typeof body[k] === 'string') cm[k] = body[k];
          }
          if (typeof body.voiceId === 'string' && body.voiceId) cm.voice = body.voiceId;
          writeFileSync(scriptPath, JSON.stringify(rawScript, null, 2), 'utf8');
        }

        if (typeof body.uploadDataUrl === 'string' && body.uploadDataUrl.startsWith('data:image/')) {
          const m = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(body.uploadDataUrl);
          if (m) {
            const rawTmp = resolve(epDir, '.raw_paint', `${slot.slotKey.replace(/[^a-z0-9_]/gi, '_')}_upload.png`);
            mkdirSync(resolve(rawTmp, '..'), { recursive: true });
            writeFileSync(rawTmp, Buffer.from(m[2], 'base64'));
            if (slot.paperCutOutline) {
              const cut = runPaperCutProcessor(rawTmp, absOut, { outlinePx: 4, extractRigMeta: slot.slotType === 'cast' });
              slot.alphaOk = cut.alphaOk;
              slot.alphaError = cut.alphaOk ? undefined : cut.error;
              slot.status = cut.alphaOk ? 'painted' : 'failed';
              if (cut.rigMetaPath) slot.rigMetaPath = slot.relPath.replace(/\.png$/i, '.rig.json');
            } else {
              writeFileSync(absOut, readFileSync(rawTmp));
              slot.alphaOk = true;
              slot.status = 'painted';
            }
          }
        } else if (typeof body.assetId === 'string' && body.assetId.trim()) {
          const entry = getCharVaultEntry(body.assetId.trim());
          if (!entry) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy asset trong Kho 3D' });
          cpSync(getCharVaultAbsPath(entry), absOut);
          if (entry.rigMetaRelPath) {
            const rigSrc = resolve(CHAR_VAULT_ROOT, entry.rigMetaRelPath);
            if (existsSync(rigSrc)) {
              cpSync(rigSrc, absOut.replace(/\.png$/i, '.rig.json'));
              slot.rigMetaPath = slot.relPath.replace(/\.png$/i, '.rig.json');
            }
          }
          slot.vaultId = entry.id;
          slot.vaultSource = 'reused';
          slot.alphaOk = true;
          slot.alphaError = undefined;
          slot.status = 'painted';
          incrementVaultUsage(entry.id);
        }

        if (body.saveCurrentToVault === true && existsSync(absOut) && (slot.slotType === 'cast' || slot.slotType === 'cutout')) {
          const rigAbs = absOut.replace(/\.png$/i, '.rig.json');
          const saved = saveImageAssetToVault({
            id: sanitizeVaultId(String(body.vaultId || slot.vaultId || `${slot.slotType}_${plan.worldId}_${slot.refId}`)),
            kind: slot.slotType === 'cast' ? 'standee' : 'cutout',
            name: slot.label,
            srcPngPath: absOut,
            srcRigJsonPath: existsSync(rigAbs) ? rigAbs : undefined,
            tags: slot.tags,
            species: (slot.meta?.species as CastSpecies) || undefined,
            outfit: (slot.meta?.outfit as string) || undefined,
            hairStyle: (slot.meta?.hairStyle as string) || undefined,
            prompt: slot.prompt,
          });
          slot.vaultId = saved.entry.id;
          slot.vaultSource = 'reused';
        }

        syncPlanAssetsToScriptAndDeck(epDir, plan, typeof savedDeck.storyChatUrl === 'string' ? savedDeck.storyChatUrl : undefined, epId);
        return sendJson(res, 200, { ok: true, manifest: buildThreeJsManifest(false) });
      }

      if (method === 'POST' && subAction === 'rewrite-prompt') {
        const body = await readBody(req);
        const slotKey = String(body.slotKey || '');
        const instruction = String(body.instruction || '').trim();
        const slot = (plan.assetSlots || []).find((s) => s.slotKey === slotKey);
        if (!slot) return sendJson(res, 404, { ok: false, error: `Không tìm thấy slot "${slotKey}"` });
        if (!instruction) {
          return sendJson(res, 400, { ok: false, error: 'Hãy nhập yêu cầu sửa (tiếng Việt hoặc tiếng Anh) trước khi bấm AI viết lại Prompt' });
        }
        const currentPrompt =
          typeof body.currentPrompt === 'string' && body.currentPrompt.trim()
            ? body.currentPrompt.trim()
            : slot.prompt;
        const rewritten = await rewriteCastingPromptWithAi({
          engine: 'threejs-2d3d',
          slotType: slot.slotType,
          label: slot.label,
          styleMode: plan.characterStyle,
          currentPrompt,
          instruction,
          paperCutOutline: Boolean(slot.paperCutOutline),
          artStyle: plan.artStyle,
          storyChatUrl: typeof savedDeck.storyChatUrl === 'string' ? savedDeck.storyChatUrl : undefined,
        });
        slot.meta = { ...(slot.meta || {}), editNotes: instruction };
        writeFileSync(planPath, JSON.stringify(plan, null, 2), 'utf8');
        return sendJson(res, 200, {
          ok: true,
          rewrittenPrompt: rewritten.rewrittenPrompt,
          summaryVi: rewritten.summaryVi,
          providerUsed: rewritten.providerUsed,
          modelUsed: rewritten.modelUsed,
        });
      }

      if (method === 'POST' && subAction === 'generate') {
        const body = await readBody(req);
        const slotKey = String(body.slotKey || '');
        const slot = (plan.assetSlots || []).find((s) => s.slotKey === slotKey);
        if (!slot) return sendJson(res, 404, { ok: false, error: `Không tìm thấy slot "${slotKey}"` });
        let nextPrompt =
          typeof body.prompt === 'string' && body.prompt.trim()
            ? body.prompt.trim()
            : slot.prompt;
        const editNotes = typeof body.editNotes === 'string' ? body.editNotes.trim() : '';
        if (editNotes) {
          slot.meta = { ...(slot.meta || {}), editNotes };
          if (body.autoRewriteIfNotes === true) {
            const rewritten = await rewriteCastingPromptWithAi({
              engine: 'threejs-2d3d',
              slotType: slot.slotType,
              label: slot.label,
              styleMode: plan.characterStyle,
              currentPrompt: nextPrompt,
              instruction: editNotes,
              paperCutOutline: Boolean(slot.paperCutOutline),
              artStyle: plan.artStyle,
              storyChatUrl: typeof savedDeck.storyChatUrl === 'string' ? savedDeck.storyChatUrl : undefined,
            });
            nextPrompt = rewritten.rewrittenPrompt;
          }
        }
        slot.prompt = nextPrompt;
        writeFileSync(planPath, JSON.stringify(plan, null, 2), 'utf8');
        const paintRes = await paintThreeDAssetsOneThread({
          episodeId: epId,
          epDir,
          forceRepaintKeys: [slotKey],
          saveToVault: body.saveToVault !== false,
        });
        const reloadedPlan = JSON.parse(readFileSync(planPath, 'utf8')) as CompiledWorldPlan;
        plan.assetSlots = reloadedPlan.assetSlots;
        return sendJson(res, 200, {
          ok: paintRes.failed === 0,
          manifest: buildThreeJsManifest(false),
          storyChatUrl: paintRes.storyChatUrl ?? null,
          appliedPrompt: nextPrompt,
          error: paintRes.failed > 0 ? 'Vẽ lại hoặc tách nền không đạt Alpha Quality Guard' : undefined,
        });
      }

      if (method === 'POST' && subAction === 'approve') {
        const body = (await readBody(req).catch(() => ({}))) as { slotKey?: string; approved?: boolean; approveAll?: boolean };
        const manifest = buildThreeJsManifest(false);
        if (body.approveAll) {
          const val = body.approved !== false;
          manifest.slots.forEach((s) => { s.approved = val; });
        } else if (body.slotKey) {
          const hit = manifest.slots.find((s) => s.slotKey === body.slotKey);
          if (hit) hit.approved = body.approved !== false;
        }
        writeFileSync(deckPath, JSON.stringify(manifest, null, 2), 'utf8');
        return sendJson(res, 200, { ok: true, manifest });
      }

      if (method === 'POST' && subAction === 'confirm') {
        const body = (await readBody(req).catch(() => ({}))) as Record<string, unknown>;
        rawScript.castingConfirmed = true;
        writeFileSync(scriptPath, JSON.stringify(rawScript, null, 2), 'utf8');
        let resumedJobId: string | null = null;
        const snap = queueManager.getSnapshot();
        const pendingJob = snap.jobs.find(
          (j) => j.episodeId === epId && (j.status === 'awaiting_review' || j.status === 'stopped' || j.status === 'interrupted'),
        );
        if (pendingJob && body.triggerRender !== false) {
          const resOut = queueManager.resumeJob(pendingJob.id);
          if (resOut.ok) resumedJobId = pendingJob.id;
        }
        return sendJson(res, 200, { ok: true, resumedJobId, castingConfirmed: true });
      }

      return sendJson(res, 400, { ok: false, error: `Action "${subAction || ''}" chưa hỗ trợ cho threejs-2d3d` });
    }

    const scriptObj = rawScript as unknown as CompiledShadiaoScript;
    if (scriptObj.engine !== 'shadiao-bear' || !scriptObj.shadiao) {
      return sendJson(res, 400, { ok: false, error: 'Tập này không hỗ trợ Casting Deck' });
    }
    const deckPath = resolve(epDir, 'casting_deck.json');
    const seriesBible = scriptObj.shadiao.seriesId ? readSeriesBible(scriptObj.shadiao.seriesId) : null;

    if (method === 'GET' && !subAction) {
      const forceRefresh = url.searchParams.get('refresh') === '1';
      let manifest: CastingDeckManifest;
      if (!forceRefresh && existsSync(deckPath)) {
        manifest = JSON.parse(readFileSync(deckPath, 'utf8')) as CastingDeckManifest;
      } else {
        manifest = await resolveEpisodeAssetsAsync(scriptObj, { episodeId: epId, seriesBible });
        writeFileSync(deckPath, JSON.stringify(manifest, null, 2), 'utf8');
      }
      const scenesSummary = (scriptObj.scenes || []).map((sc) => ({
        id: sc.id,
        beat: sc.beat,
        speaker: sc.speaker,
        dialogueActor: sc.dialogueActor,
        narration: sc.narration,
        camera: sc.shadiaoShot?.camera || sc.camera,
        bgId: sc.shadiaoShot?.bgId,
        vfx: sc.shadiaoShot?.vfx || [],
        customVfxCount: sc.shadiaoShot?.customVfxTextures?.length || 0,
        emotePropPath: sc.shadiaoShot?.emotePropPath || '',
        actors: (sc.shadiaoShot?.actors || []).map((a) => ({
          id: a.id,
          name: scriptObj.shadiao.characters[a.id]?.name || a.id,
          emotion: a.emotion,
          facePreset: a.facePreset || '',
          bearFlip: Boolean(a.bearFlip),
          action: a.action,
        })),
      }));
      const facePresets = BEAR_FACE_CATALOG.map((f) => ({
        id: f.id,
        emotion: f.emotion,
        viLabel: f.name,
        modernOnly: !f.genres.includes('xianxia') && !f.genres.includes('xuanhuan'),
      }));
      return sendJson(res, 200, {
        ok: true,
        manifest,
        scenes: scenesSummary,
        facePresets,
        castingConfirmed: Boolean(scriptObj.shadiao.castingConfirmed),
        stillsExists: existsSync(resolve(epDir, 'stills_qa.jpg')),
      });
    }

    if (method === 'POST' && subAction === 'select') {
      const body = await readBody(req);
      const slotKey = String(body.slotKey || '');
      const manifest: CastingDeckManifest = existsSync(deckPath)
        ? (JSON.parse(readFileSync(deckPath, 'utf8')) as CastingDeckManifest)
        : await resolveEpisodeAssetsAsync(scriptObj, { episodeId: epId, seriesBible });
      const slot = manifest.slots.find((s) => s.slotKey === slotKey);
      if (!slot) return sendJson(res, 404, { ok: false, error: `Không tìm thấy slot "${slotKey}"` });

      let voiceChanged = false;
      if (typeof body.description === 'string' && body.description.trim()) {
        slot.description = body.description.trim();
        if (slot.slotType === 'character' && scriptObj.shadiao.characters[slot.id]) {
          scriptObj.shadiao.characters[slot.id].description = slot.description;
        } else if (slot.slotType === 'background' && scriptObj.shadiao.backgrounds[slot.id]) {
          scriptObj.shadiao.backgrounds[slot.id].description = slot.description;
        }
      }
      if (typeof body.suggestedPrompt === 'string' && body.suggestedPrompt.trim()) {
        slot.suggestedPrompt = body.suggestedPrompt.trim();
      }
      if (typeof body.faceStyle === 'string' && slot.slotType === 'character') {
        slot.faceStyle = body.faceStyle as ShadiaoFaceStyle;
      }
      if (typeof body.voiceId === 'string' && slot.slotType === 'character') {
        if (slot.voiceId !== body.voiceId) voiceChanged = true;
        slot.voiceId = body.voiceId;
      }

      if (typeof body.uploadDataUrl === 'string' && body.uploadDataUrl.startsWith('data:image/')) {
        const m = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(body.uploadDataUrl);
        if (m) {
          const ext = m[1].toLowerCase() === 'jpeg' ? 'jpg' : m[1].toLowerCase();
          const upDir = resolve(epDir, 'shadiao_assets');
          mkdirSync(upDir, { recursive: true });
          const absOut = resolve(upDir, `${slot.slotType}_${slot.id}_upload_${Date.now()}.${ext}`);
          writeFileSync(absOut, Buffer.from(m[2], 'base64'));
          const relPath = `workspace/output/${epId}/shadiao_assets/${absOut.split(sep).pop()}`;
          if (body.saveToVault !== false) {
            const saved = saveAssetToVault({
              id: `${slot.slotType}_${slot.genre}_${slot.id}_user`,
              name: `${slot.label} (Upload)`,
              category: slot.slotType === 'vfx' ? 'vfx' : slot.slotType,
              genres: [slot.genre],
              tags: [slot.genre, slot.id, slot.label, 'upload'],
              description: slot.description,
              source: 'user_upload',
              sourceFilePath: relPath,
            });
            slot.selectedAssetId = saved.id;
            slot.selectedFilePath = saved.filePath;
            slot.selectedSource = 'user_upload';
          } else {
            slot.selectedFilePath = relPath;
            slot.selectedSource = 'user_upload';
          }
          slot.tier = 'REUSE_EXACT';
          slot.confidence = 1.0;
        }
      } else if (body.resetVfxDefault === true && slot.slotType === 'vfx') {
        const catalogDoc = listVaultAssets({ category: 'vfx' }).find((v) => v.id === `vfx_${slot.id}`);
        slot.selectedAssetId = catalogDoc?.id ?? `vfx_${slot.id}`;
        slot.selectedFilePath = catalogDoc?.filePath ?? `vfx://${slot.id}`;
        slot.selectedSource = 'cc0_builtin';
        slot.tier = 'EXACT_DICT';
        slot.confidence = 1.0;
        delete slot.vfxTint;
        delete slot.vfxScale;
      } else if (typeof body.assetId === 'string' && body.assetId.trim()) {
        const assetIdTrim = body.assetId.trim();
        const chosen = listVaultAssets().find((v) => v.id === assetIdTrim);
        if (!chosen) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy tài nguyên trong Kho' });
        slot.selectedAssetId = chosen.id;
        slot.selectedFilePath = chosen.filePath;
        slot.selectedSource = chosen.source;
        slot.tier = 'REUSE_EXACT';
        slot.confidence = 1.0;
      }

      const updated = applyCastingDeckToScript(scriptObj, manifest);
      if (voiceChanged) {
        (updated.shadiao as unknown as Record<string, unknown>).audioNeedsRefresh = true;
      }
      if (seriesBible && slot.slotType === 'character') {
        updateSeriesCastEntry(seriesBible.seriesId, slot.id, {
          ...(typeof body.voiceId === 'string' && body.voiceId ? { voiceId: body.voiceId } : {}),
          ...(typeof body.faceStyle === 'string' ? { faceStyle: body.faceStyle as ShadiaoFaceStyle } : {}),
          ...(slot.selectedAssetId ? { vaultAssetId: slot.selectedAssetId } : {}),
          ...(slot.selectedFilePath ? { imagePath: slot.selectedFilePath } : {}),
        });
      }
      writeFileSync(scriptPath, JSON.stringify(updated, null, 2), 'utf8');
      writeFileSync(deckPath, JSON.stringify(manifest, null, 2), 'utf8');
      return sendJson(res, 200, { ok: true, manifest, voiceChanged });
    }

    if (method === 'POST' && subAction === 'rewrite-prompt') {
      const body = await readBody(req);
      const slotKey = String(body.slotKey || '');
      const instruction = String(body.instruction || '').trim();
      if (!instruction) {
        return sendJson(res, 400, { ok: false, error: 'Hãy nhập yêu cầu sửa (tiếng Việt hoặc tiếng Anh) trước khi bấm AI viết lại Prompt' });
      }
      const manifest: CastingDeckManifest = existsSync(deckPath)
        ? (JSON.parse(readFileSync(deckPath, 'utf8')) as CastingDeckManifest)
        : await resolveEpisodeAssetsAsync(scriptObj, { episodeId: epId, seriesBible });
      const slot = manifest.slots.find((s) => s.slotKey === slotKey);
      if (!slot || slot.slotType === 'vfx') {
        return sendJson(res, 404, { ok: false, error: `Không tìm thấy slot "${slotKey}"` });
      }
      const currentPrompt =
        typeof body.currentPrompt === 'string' && body.currentPrompt.trim()
          ? body.currentPrompt.trim()
          : slot.suggestedPrompt || slot.description;
      const rewritten = await rewriteCastingPromptWithAi({
        engine: 'shadiao-bear',
        slotType: slot.slotType,
        label: slot.label,
        genre: slot.genre,
        styleMode: slot.faceStyle || scriptObj.shadiao.faceStyle,
        currentPrompt,
        instruction,
        storyChatUrl: manifest.storyChatUrl,
      });
      slot.editNotes = instruction;
      slot.suggestedPrompt = rewritten.rewrittenPrompt;
      writeFileSync(deckPath, JSON.stringify(manifest, null, 2), 'utf8');
      return sendJson(res, 200, {
        ok: true,
        rewrittenPrompt: rewritten.rewrittenPrompt,
        summaryVi: rewritten.summaryVi,
        providerUsed: rewritten.providerUsed,
        modelUsed: rewritten.modelUsed,
      });
    }

    if (method === 'POST' && subAction === 'generate') {
      const body = await readBody(req);
      const slotKey = String(body.slotKey || '');
      const manifest: CastingDeckManifest = existsSync(deckPath)
        ? (JSON.parse(readFileSync(deckPath, 'utf8')) as CastingDeckManifest)
        : await resolveEpisodeAssetsAsync(scriptObj, { episodeId: epId, seriesBible });
      const slot = manifest.slots.find((s) => s.slotKey === slotKey);
      if (!slot || slot.slotType === 'vfx') {
        return sendJson(res, 400, { ok: false, error: 'Slot không hỗ trợ AI tạo ảnh' });
      }
      const ch = slot.slotType === 'character' ? scriptObj.shadiao.characters[slot.id] : undefined;
      // Style-Lock: reuse the first already-painted character in this episode as visual style reference for remaining characters!
      const styleRefSlot =
        slot.slotType === 'character' && !body.remixFromCurrent
          ? manifest.slots.find(
              (s) =>
                s.slotType === 'character' &&
                s.id !== slot.id &&
                s.selectedFilePath &&
                !s.selectedFilePath.includes('://') &&
                existsSync(resolve(ROOT, s.selectedFilePath)),
            )
          : undefined;
      const editNotes = typeof body.editNotes === 'string' ? body.editNotes.trim() : '';
      if (editNotes) slot.editNotes = editNotes;
      const genRes = await generateShadiaoAsset({
        episodeId: epId,
        slotType: slot.slotType,
        slotId: slot.id,
        label: slot.label,
        genre: slot.genre,
        faceStyle: slot.faceStyle || ch?.faceStyle || scriptObj.shadiao.faceStyle,
        gender: ch?.gender,
        age: ch?.age,
        role: ch?.role,
        prompt: String(body.prompt || slot.suggestedPrompt || slot.description),
        referenceImagePath: body.remixFromCurrent ? slot.selectedFilePath : undefined,
        styleReferencePath: styleRefSlot?.selectedFilePath,
        followUp: Boolean(manifest.storyChatUrl),
        chatUrl: manifest.storyChatUrl,
        editNotes: editNotes || undefined,
        variantOfBgId: slot.variantOfBgId,
        sheetMode: body.sheetMode === 'three_pose' ? 'three_pose' : 'single',
        provider: body.provider === 'gemini_api' ? 'gemini_api' : 'gemini_web',
        saveToVault: body.saveToVault !== false,
      });
      if (!genRes.ok || !genRes.imagePath) {
        return sendJson(res, 500, {
          ok: false,
          error: genRes.error || 'AI tạo ảnh thất bại',
          retryAfterSec: genRes.retryAfterSec,
          retryAtLocal: genRes.retryAtLocal,
        });
      }
      if (genRes.chatUrl && !manifest.storyChatUrl) {
        manifest.storyChatUrl = genRes.chatUrl;
      }
      slot.selectedFilePath = genRes.imagePath;
      slot.selectedAssetId = genRes.vaultItem?.id ?? slot.selectedAssetId;
      slot.selectedSource = 'ai_generated';
      slot.tier = 'REUSE_EXACT';
      slot.confidence = 1.0;
      slot.approved = false;

      const updated = applyCastingDeckToScript(scriptObj, manifest);
      writeFileSync(scriptPath, JSON.stringify(updated, null, 2), 'utf8');
      writeFileSync(deckPath, JSON.stringify(manifest, null, 2), 'utf8');
      return sendJson(res, 200, {
        ok: true,
        manifest,
        cutoutApplied: genRes.cutoutApplied,
        vaultItem: genRes.vaultItem,
        storyChatUrl: manifest.storyChatUrl ?? null,
      });
    }

    if (method === 'POST' && subAction === 'update-scene') {
      const body = await readBody(req);
      const sceneId = Number(body.sceneId);
      const scene = scriptObj.scenes.find((s) => s.id === sceneId);
      if (!scene || !scene.shadiaoShot) {
        return sendJson(res, 404, { ok: false, error: `Không tìm thấy cảnh #${sceneId}` });
      }
      if (Array.isArray(body.actors)) {
        for (const patch of body.actors as Array<{ id?: string; facePreset?: string; bearFlip?: boolean; action?: string }>) {
          const target = scene.shadiaoShot.actors.find((a) => a.id === patch.id);
          if (!target) continue;
          if (typeof patch.facePreset === 'string') {
            target.facePreset = patch.facePreset.trim() || undefined;
          }
          if (typeof patch.bearFlip === 'boolean') {
            target.bearFlip = patch.bearFlip;
          }
          if (typeof patch.action === 'string' && patch.action.trim()) {
            target.action = patch.action.trim() as typeof target.action;
          }
        }
      }
      if (Array.isArray(body.vfx)) {
        scene.shadiaoShot.vfx = body.vfx.map((v) => String(v).trim()).filter(Boolean) as typeof scene.shadiaoShot.vfx;
      }
      if (typeof body.bgId === 'string' && body.bgId.trim()) {
        scene.shadiaoShot.bgId = body.bgId.trim();
        scene.location = scene.shadiaoShot.bgId;
      }
      if (typeof body.camera === 'string' && body.camera.trim()) {
        scene.shadiaoShot.camera = body.camera.trim() as typeof scene.shadiaoShot.camera;
        scene.camera = scene.shadiaoShot.camera;
      }
      if (typeof body.approved === 'boolean') {
        scene.shadiaoShot.approved = body.approved;
      }
      if (body.clearEmote === true) {
        delete scene.shadiaoShot.emotePropPath;
        delete scene.shadiaoShot.emotePropUrl;
      }
      writeFileSync(scriptPath, JSON.stringify(scriptObj, null, 2), 'utf8');

      let stillsOk = false;
      let stillsLog = '';
      if (body.rerenderStills) {
        const tlRel = `workspace/output/${epId}/timeline.json`;
        if (!existsSync(resolve(ROOT, tlRel))) {
          await new Promise<void>((resP) => {
            const c = spawn('./scripts/env_node.sh', ['npm', 'run', 'audio:preview', '--', '--script', `workspace/output/${epId}/script.json`], {
              cwd: ROOT,
              env: process.env,
            });
            c.on('close', () => resP());
            c.on('error', () => resP());
          });
        }
        stillsOk = await new Promise<boolean>((resP) => {
          const c = spawn('./scripts/env_node.sh', ['npm', 'run', 'render:shadiao', '--', '--timeline', tlRel, '--stills-only'], {
            cwd: ROOT,
            env: process.env,
          });
          c.stdout.on('data', (d) => (stillsLog += d.toString()));
          c.stderr.on('data', (d) => (stillsLog += d.toString()));
          c.on('close', (code) => resP(code === 0));
          c.on('error', () => resP(false));
        });
      }
      return sendJson(res, 200, { ok: true, sceneId, stillsOk, stillsLog: stillsLog.slice(-600) });
    }

    if (method === 'POST' && subAction === 'approve') {
      const body = (await readBody(req).catch(() => ({}))) as {
        slotKey?: string;
        sceneId?: number;
        approved?: boolean;
        approveAll?: boolean;
      };
      const manifest: CastingDeckManifest = existsSync(deckPath)
        ? (JSON.parse(readFileSync(deckPath, 'utf8')) as CastingDeckManifest)
        : await resolveEpisodeAssetsAsync(scriptObj, { episodeId: epId, seriesBible });

      if (body.approveAll) {
        const val = body.approved !== false;
        for (const s of manifest.slots) {
          if (s.slotType !== 'vfx') s.approved = val;
        }
        for (const sc of scriptObj.scenes) {
          if (sc.shadiaoShot) sc.shadiaoShot.approved = val;
        }
      } else {
        if (typeof body.slotKey === 'string' && body.slotKey.trim()) {
          const slot = manifest.slots.find((s) => s.slotKey === body.slotKey);
          if (slot) slot.approved = body.approved !== false;
        }
        if (typeof body.sceneId === 'number' && Number.isFinite(body.sceneId)) {
          const sc = scriptObj.scenes.find((s) => s.id === body.sceneId);
          if (sc?.shadiaoShot) sc.shadiaoShot.approved = body.approved !== false;
        }
      }
      writeFileSync(deckPath, JSON.stringify(manifest, null, 2), 'utf8');
      writeFileSync(scriptPath, JSON.stringify(scriptObj, null, 2), 'utf8');
      return sendJson(res, 200, { ok: true, manifest });
    }

    if (method === 'POST' && subAction === 'vfx-edit') {
      const body = await readBody(req);
      const slotKey = String(body.slotKey || '');
      const instruction = String(body.instruction || '').trim();
      const mode = body.mode === 'generate_texture' ? 'generate_texture' : 'smart_remap';
      if (!instruction) {
        return sendJson(res, 400, { ok: false, error: 'Vui lòng nhập mô tả chỉnh sửa VFX' });
      }
      const manifest: CastingDeckManifest = existsSync(deckPath)
        ? (JSON.parse(readFileSync(deckPath, 'utf8')) as CastingDeckManifest)
        : await resolveEpisodeAssetsAsync(scriptObj, { episodeId: epId, seriesBible });
      const slotIndex = manifest.slots.findIndex((s) => s.slotKey === slotKey);
      const slot = slotIndex >= 0 ? manifest.slots[slotIndex] : undefined;
      if (!slot || slot.slotType !== 'vfx') {
        return sendJson(res, 404, { ok: false, error: `Không tìm thấy slot VFX "${slotKey}"` });
      }

      const oldCode = slot.id as ShadiaoVfxCode;
      const analysis = await analyzeVfxEditIntent({
        currentVfxCode: oldCode,
        instruction,
        genre: slot.genre,
        preferAi: body.preferAi !== false,
      });

      if (mode === 'generate_texture') {
        const genRes = await generateShadiaoAsset({
          episodeId: epId,
          slotType: 'vfx',
          slotId: slot.id,
          label: analysis.descriptionVi || slot.label,
          genre: slot.genre,
          prompt: analysis.texturePromptEn,
          editNotes: instruction,
          provider: body.provider === 'gemini_api' ? 'gemini_api' : 'gemini_web',
          saveToVault: body.saveToVault !== false,
          tags: [slot.genre, slot.id, 'custom_vfx', 'ai_generated'],
        });
        if (!genRes.ok || !genRes.imagePath) {
          return sendJson(res, 500, {
            ok: false,
            error: genRes.error || 'AI vẽ VFX thất bại',
            retryAfterSec: genRes.retryAfterSec,
            retryAtLocal: genRes.retryAtLocal,
          });
        }
        slot.selectedFilePath = genRes.imagePath;
        slot.selectedAssetId = genRes.vaultItem?.id ?? `vfx_ai_${slot.id}`;
        slot.selectedSource = 'ai_generated';
        slot.tier = 'REUSE_EXACT';
        slot.confidence = 1.0;
        slot.description = analysis.descriptionVi;
        slot.editNotes = instruction;
        slot.suggestedPrompt = analysis.texturePromptEn;
        if (analysis.tint) slot.vfxTint = analysis.tint;
        if (typeof analysis.scale === 'number') slot.vfxScale = analysis.scale;
        slot.approved = true;

        const updated = applyCastingDeckToScript(scriptObj, manifest);
        writeFileSync(scriptPath, JSON.stringify(updated, null, 2), 'utf8');
        writeFileSync(deckPath, JSON.stringify(manifest, null, 2), 'utf8');
        return sendJson(res, 200, { ok: true, manifest, analysis, mode });
      }

      // mode === 'smart_remap': swap engine VFX code on scenes + optionally attach Vault PNG/tint/scale
      const newCode = analysis.targetVfxCode;
      let replacedScenesCount = 0;
      for (const sc of scriptObj.scenes) {
        const shot = sc.shadiaoShot;
        if (!shot || !Array.isArray(shot.vfx)) continue;
        if (shot.vfx.includes(oldCode)) {
          replacedScenesCount++;
          const nextVfx = shot.vfx.map((v) => (v === oldCode ? newCode : v));
          shot.vfx = [...new Set(nextVfx)] as ShadiaoVfxCode[];
          if (oldCode !== newCode && Array.isArray(shot.customVfxTextures)) {
            shot.customVfxTextures = shot.customVfxTextures.filter((t) => t.role !== `slot_vfx:${oldCode}`);
          }
        }
      }

      const targetKey = `vfx:${newCode}`;
      const existingTargetIdx = manifest.slots.findIndex((s, i) => i !== slotIndex && s.slotKey === targetKey);
      const catalogDoc = listVaultAssets({ category: 'vfx' }).find((v) => v.id === `vfx_${newCode}`);

      const targetSlot = existingTargetIdx >= 0 ? manifest.slots[existingTargetIdx] : slot;
      targetSlot.slotKey = targetKey;
      targetSlot.id = newCode;
      targetSlot.label = catalogDoc?.name ?? `VFX: ${newCode}`;
      targetSlot.description = analysis.descriptionVi || catalogDoc?.description || `Hiệu ứng ${newCode}`;
      targetSlot.editNotes = instruction;
      targetSlot.suggestedPrompt = analysis.texturePromptEn;
      if (analysis.tint) targetSlot.vfxTint = analysis.tint;
      else delete targetSlot.vfxTint;
      if (typeof analysis.scale === 'number') targetSlot.vfxScale = analysis.scale;
      else delete targetSlot.vfxScale;

      if (analysis.vaultAsset) {
        targetSlot.selectedAssetId = analysis.vaultAsset.id;
        targetSlot.selectedFilePath = analysis.vaultAsset.filePath;
        targetSlot.selectedSource = analysis.vaultAsset.source;
        targetSlot.tier = 'REUSE_EXACT';
        targetSlot.confidence = 0.95;
      } else {
        targetSlot.selectedAssetId = catalogDoc?.id ?? `vfx_${newCode}`;
        targetSlot.selectedFilePath = catalogDoc?.filePath ?? `vfx://${newCode}`;
        targetSlot.selectedSource = 'cc0_builtin';
        targetSlot.tier = 'EXACT_DICT';
        targetSlot.confidence = 1.0;
      }
      targetSlot.approved = true;

      if (existingTargetIdx >= 0) {
        manifest.slots.splice(slotIndex, 1);
        manifest.summary.totalSlots = manifest.slots.length;
        manifest.summary.reusedCount = manifest.slots.filter(
          (s) => s.tier === 'SERIES_LOCKED' || s.tier === 'EXACT_DICT' || s.tier === 'REUSE_EXACT',
        ).length;
      }

      const updated = applyCastingDeckToScript(scriptObj, manifest);
      writeFileSync(scriptPath, JSON.stringify(updated, null, 2), 'utf8');
      writeFileSync(deckPath, JSON.stringify(manifest, null, 2), 'utf8');
      return sendJson(res, 200, { ok: true, manifest, analysis, mode, replacedScenesCount });
    }

    if (method === 'POST' && subAction === 'confirm') {
      const body = (await readBody(req).catch(() => ({}))) as Record<string, unknown>;
      const audioNeedsRefresh = Boolean((scriptObj.shadiao as unknown as Record<string, unknown>).audioNeedsRefresh);
      if (audioNeedsRefresh) {
        delete (scriptObj.shadiao as unknown as Record<string, unknown>).audioNeedsRefresh;
      }
      scriptObj.shadiao.castingConfirmed = true;
      writeFileSync(scriptPath, JSON.stringify(scriptObj, null, 2), 'utf8');

      let resumedJobId: string | null = null;
      let enqueuedJobId: string | null = null;
      const snap = queueManager.getSnapshot();
      const pendingJob = snap.jobs.find(
        (j) =>
          j.episodeId === epId &&
          (j.status === 'awaiting_review' || j.status === 'stopped' || j.status === 'interrupted'),
      );
      if (pendingJob && body.triggerRender !== false && !audioNeedsRefresh) {
        const resOut = queueManager.resumeJob(pendingJob.id);
        if (resOut.ok) resumedJobId = pendingJob.id;
      } else if (body.triggerRender !== false) {
        const runningJob = snap.jobs.find(
          (j) => j.episodeId === epId && (j.status === 'running' || j.status === 'queued'),
        );
        if (!runningJob) {
          const newJob = queueManager.enqueue({
            episodeId: epId,
            title: scriptObj.title || epId,
            engine: 'shadiao-bear',
            kind: 'episode_pipeline',
            payload: {
              skipAudio: !audioNeedsRefresh && existsSync(resolve(epDir, 'timeline.json')),
              skipStills: !audioNeedsRefresh && existsSync(resolve(epDir, 'stills_qa.jpg')),
            },
          });
          enqueuedJobId = newJob.id;
        }
      }
      return sendJson(res, 200, {
        ok: true,
        castingConfirmed: true,
        resumedJobId,
        enqueuedJobId,
      });
    }
  }

  // ---- Phase 2: Shadiao Series Bible Manager, Compilation Builder & Comic/Manga OCR APIs ----
  if (method === 'GET' && path === '/api/shadiao/series') {
    const list = listSeriesBibles();
    return sendJson(res, 200, { ok: true, series: list });
  }

  if (method === 'POST' && path === '/api/shadiao/series') {
    const body = await readBody(req);
    const seriesId = String(body.seriesId || '').trim().replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
    const title = String(body.title || seriesId).trim();
    if (!seriesId) return sendJson(res, 400, { ok: false, error: 'Thiếu mã Series (seriesId)' });
    const rawDur = Number(body.defaultDurationSec);
    const bible = createOrLoadSeriesBible({
      seriesId,
      title,
      genre: (body.genre && body.genre !== 'auto' ? body.genre : 'modern') as ShadiaoGenre,
      aspectRatio: (body.aspectRatio || '16:9') as ShadiaoAspectRatio,
      defaultFaceStyle: (body.defaultFaceStyle || 'full_chibi') as ShadiaoFaceStyle,
      corePremise: typeof body.corePremise === 'string' ? body.corePremise.trim() : undefined,
      defaultDurationSec: Number.isFinite(rawDur) && rawDur >= 30 && rawDur <= 1200 ? Math.round(rawDur) : 120,
      macroArc: typeof body.macroArc === 'string' && body.macroArc.trim() ? body.macroArc.trim() : undefined,
    });
    return sendJson(res, 200, {
      ok: true,
      bible,
      selectivePrompt: buildSelectiveSeriesPromptBlock(bible),
      snapshots: listSeriesSnapshots(seriesId),
    });
  }

  const seriesSubMatch = /^\/api\/shadiao\/series\/([^/]+)(?:\/(commit|thread|rollback|compile-compilation|cast\/([^/]+)))?$/.exec(path);
  if (seriesSubMatch) {
    const sid = decodeURIComponent(seriesSubMatch[1]);
    const action = seriesSubMatch[2];
    const castCharId = seriesSubMatch[3] ? decodeURIComponent(seriesSubMatch[3]) : undefined;

    if (method === 'GET' && !action) {
      const bible = readSeriesBible(sid);
      if (!bible) return sendJson(res, 404, { ok: false, error: `Không tìm thấy Series "${sid}"` });
      return sendJson(res, 200, {
        ok: true,
        bible,
        selectivePrompt: buildSelectiveSeriesPromptBlock(bible),
        snapshots: listSeriesSnapshots(sid),
      });
    }

    if (method === 'POST' && action === 'commit') {
      const body = await readBody(req);
      const epId = String(body.episodeId || '').trim();
      if (!ID_RE.test(epId)) return sendJson(res, 400, { ok: false, error: 'Mã tập không hợp lệ' });
      const epDir = resolve(OUTPUT_DIR, epId);
      const scriptPath = resolve(epDir, 'script.json');
      if (!existsSync(scriptPath)) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy script.json của tập' });
      const scriptObj = JSON.parse(readFileSync(scriptPath, 'utf8')) as CompiledShadiaoScript;
      const bible =
        readSeriesBible(sid) ||
        createOrLoadSeriesBible({
          seriesId: sid,
          title: String(body.seriesTitle || scriptObj.title || sid),
          genre: scriptObj.shadiao?.genre ?? 'xianxia',
          aspectRatio: scriptObj.shadiao?.aspectRatio ?? '16:9',
          defaultFaceStyle: scriptObj.shadiao?.faceStyle ?? 'hybrid_flip',
        });
      const tlPath = resolve(epDir, 'timeline.json');
      const dur = existsSync(tlPath)
        ? Number((JSON.parse(readFileSync(tlPath, 'utf8')) as { totalDurationSec?: number }).totalDurationSec || 60)
        : scriptObj.targetDurationSec || 60;
      const updated = commitEpisodeToSeriesBible(bible, epId, scriptObj, scriptObj.deltas ?? [], dur);
      return sendJson(res, 200, {
        ok: true,
        bible: updated,
        selectivePrompt: buildSelectiveSeriesPromptBlock(updated),
        snapshots: listSeriesSnapshots(sid),
      });
    }

    if (method === 'POST' && action?.startsWith('cast/') && castCharId) {
      const body = await readBody(req);
      let updated = readSeriesBible(sid);
      if (!updated) return sendJson(res, 404, { ok: false, error: `Không tìm thấy Series "${sid}"` });
      if (body.evolveCostume) {
        updated = evolveSeriesCharacterCostume(sid, castCharId, {
          assetId: typeof body.assetId === 'string' ? body.assetId : undefined,
          imagePath: typeof body.imagePath === 'string' ? body.imagePath : undefined,
          note: String(body.note || 'Tiến hóa trang phục mới'),
          fromEp: typeof body.fromEp === 'number' ? body.fromEp : undefined,
        });
      } else {
        updated = updateSeriesCastEntry(sid, castCharId, {
          name: typeof body.name === 'string' ? body.name : undefined,
          currentRealm: typeof body.currentRealm === 'string' ? body.currentRealm : undefined,
          status: body.status as 'alive' | 'injured' | 'dead' | 'missing' | undefined,
          faceStyle: body.faceStyle as ShadiaoFaceStyle | undefined,
          voiceId: typeof body.voiceId === 'string' ? body.voiceId : undefined,
          personality: typeof body.personality === 'string' ? body.personality : undefined,
        });
      }
      if (!updated) return sendJson(res, 404, { ok: false, error: `Không tìm thấy nhân vật "${castCharId}"` });
      return sendJson(res, 200, { ok: true, bible: updated, snapshots: listSeriesSnapshots(sid) });
    }

    if (method === 'POST' && action === 'thread') {
      const body = await readBody(req);
      const updated = upsertSeriesThread(sid, {
        id: typeof body.id === 'string' ? body.id : undefined,
        text: String(body.text || '').trim(),
        status: body.status === 'RESOLVED' ? 'RESOLVED' : 'OPEN',
        resolution: typeof body.resolution === 'string' ? body.resolution : undefined,
      });
      if (!updated) return sendJson(res, 404, { ok: false, error: `Không tìm thấy Series "${sid}"` });
      return sendJson(res, 200, { ok: true, bible: updated });
    }

    if (method === 'POST' && action === 'rollback') {
      const body = await readBody(req);
      const snapFile = String(body.snapshotFile || '').trim();
      const restored = rollbackSeriesSnapshot(sid, snapFile);
      if (!restored) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy file snapshot để rollback' });
      return sendJson(res, 200, { ok: true, bible: restored, snapshots: listSeriesSnapshots(sid) });
    }

    if (method === 'POST' && action === 'compile-compilation') {
      const body = await readBody(req);
      const resComp = buildSeriesCompilation({
        seriesId: sid === '_custom' ? undefined : sid,
        episodeIds: Array.isArray(body.episodeIds) ? body.episodeIds.map((x) => String(x)) : undefined,
        title: typeof body.title === 'string' ? body.title : undefined,
        aspectRatio: body.aspectRatio as ShadiaoAspectRatio | undefined,
        transitionMode:
          body.transitionMode === 'crossfade' || body.transitionMode === 'cut' ? body.transitionMode : 'chapter_card',
        trimOutroCta: body.trimOutroCta !== false,
      });
      return sendJson(res, resComp.ok ? 200 : 400, resComp as unknown as Record<string, unknown>);
    }
  }

  if (method === 'POST' && path === '/api/shadiao/comic-ocr') {
    const body = await readBody(req);
    const pages = Array.isArray(body.pages)
      ? (body.pages as Array<{ name: string; dataUrl: string }>)
      : [];
    const ocrRes = await extractComicPagesText({
      base64Pages: pages,
      genre: (body.genre || 'xianxia') as ShadiaoGenre,
      rtl: Boolean(body.rtl),
      preferVisionAi: Boolean(body.preferVisionAi),
    });
    return sendJson(res, ocrRes.ok ? 200 : 400, ocrRes as unknown as Record<string, unknown>);
  }

  const hookPrevMatch = /^\/api\/episodes\/([^/]+)\/audio-hook-preview$/.exec(path);
  if (method === 'POST' && hookPrevMatch) {
    const id = decodeURIComponent(hookPrevMatch[1]);
    if (!ID_RE.test(id)) return sendJson(res, 400, { ok: false, error: 'Mã tập không hợp lệ' });
    const scriptFile = resolve(OUTPUT_DIR, id, 'script.json');
    if (!existsSync(scriptFile)) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy script.json' });
    const body = (await readBody(req).catch(() => ({}))) as { hookSec?: number };
    const hookSec = Math.max(10, Math.min(60, Number(body.hookSec ?? 30) || 30));
    const tsxBin = resolve(ROOT, 'node_modules/.bin/tsx');
    const out = await new Promise<{ code: number; stdout: string; stderr: string }>((resolveProc) => {
      const child = spawn(tsxBin, [resolve(ROOT, 'engines/postprocess/audio_preview.ts'), '--script', scriptFile, '--hook-preview', '--hook-sec', String(hookSec)], {
        cwd: ROOT,
        env: process.env,
      });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (d) => { stdout += d.toString(); });
      child.stderr.on('data', (d) => { stderr += d.toString(); });
      child.on('close', (code) => resolveProc({ code: code ?? 1, stdout, stderr }));
    });
    if (out.code !== 0) {
      return sendJson(res, 500, { ok: false, error: out.stderr.slice(-400) || out.stdout.slice(-400) || 'Hook preview failed' });
    }
    return sendJson(res, 200, {
      ok: true,
      hookSec,
      audioUrl: `/media/output/${encodeURIComponent(id)}/audio_hook_preview.mp3?t=${Date.now()}`,
    });
  }

  const revealMatch = /^\/api\/episodes\/([^/]+)\/reveal$/.exec(path);
  if (method === 'POST' && revealMatch) {
    const id = decodeURIComponent(revealMatch[1]);
    const outDir = ID_RE.test(id) ? resolve(OUTPUT_DIR, id) : null;
    const recDir = ID_RE.test(id) ? resolve(RECAP_DIR, id) : null;
    const dir = outDir && existsSync(outDir) ? outDir : recDir && existsSync(recDir) ? recDir : null;
    if (!dir) return sendJson(res, 404, { ok: false, error: 'Không tìm thấy thư mục tập' });
    const cmd = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : 'xdg-open';
    spawn(cmd, [dir], { detached: true, stdio: 'ignore' }).unref();
    return sendJson(res, 200, { ok: true, path: dir });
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
  } else if (path === '/styles.css' || /^\/[a-z0-9_-]+\.js$/i.test(path)) {
    target = safeJoin(STUDIO_DIR, path.slice(1));
  } else if (path.startsWith('/assets/story-styles/')) {
    target = safeJoin(resolve(STUDIO_DIR, 'assets/story-styles'), path.slice('/assets/story-styles/'.length));
  } else if (path.startsWith('/vendor/jassub/')) target = safeJoin(resolve(STUDIO_DIR, 'vendor/jassub'), path.slice('/vendor/jassub/'.length));
  else if (path.startsWith('/media/fonts/')) {
    const fname = decodeURIComponent(path.slice('/media/fonts/'.length));
    target = resolveFontFilePath(fname);
  }
  else if (path.startsWith('/motion/')) target = safeJoin(MOTION_DIR, path.slice('/motion/'.length));
  else if (path.startsWith('/compositions/')) target = safeJoin(resolve(MOTION_DIR, 'compositions'), path.slice('/compositions/'.length));
  else if (path.startsWith('/media/output/')) target = safeJoin(OUTPUT_DIR, path.slice('/media/output/'.length));
  else if (path.startsWith('/media/trends/')) target = safeJoin(TRENDS_DIR, path.slice('/media/trends/'.length));
  else if (path.startsWith('/media/bgm/')) target = safeJoin(BGM_DIR, path.slice('/media/bgm/'.length));
  else if (path.startsWith('/media/shadiao-vault/')) target = safeJoin(VAULT_DIR, path.slice('/media/shadiao-vault/'.length));
  else if (path.startsWith('/media/char-vault/')) target = safeJoin(CHAR_VAULT_ROOT, path.slice('/media/char-vault/'.length));
  else if (path.startsWith('/media/tts-preview/')) target = safeJoin(TTS_CACHE_DIR, path.slice('/media/tts-preview/'.length));

  if (!target) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  serveFile(req, res, target);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`TrendingStudio đang chạy: http://127.0.0.1:${port}`);
});
