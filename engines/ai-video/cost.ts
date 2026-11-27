import { inspectEpisodeAnchors, resolveShotContinuityAssets } from './anchors.js';
import type { Timeline } from '../postprocess/tts_pipeline.js';
import { computeShotCacheKey, DEFAULT_AI_CACHE_DIR, findLocalSceneClip, getCachedClip } from './cache.js';
import { buildFullShotPrompt, buildNegativePrompt } from './providers/prompt_builder.js';
import {
  resolveAiConfig,
  type AiContinuityMode,
  type AiProviderId,
  type AiShotSpec,
  type GoogleFlowPlan,
  type ResolvedAiConfig,
} from './schema.js';

export type ShotClipStatus = 'local_clip' | 'cached' | 'needs_generation';

export interface ShotCostEstimate {
  sceneId: number;
  beat: string;
  narration: string;
  sceneDurationSec: number;
  clipTargetSec: number;
  continuityMode: AiContinuityMode;
  anchorTags: string[];
  referenceImagePaths: string[];
  expectedReferenceRelPaths: string[];
  fullPrompt: string;
  negativePrompt: string;
  firstFramePath?: string;
  lastFramePath?: string;
  expectedFirstFrameRelPath?: string;
  expectedLastFrameRelPath?: string;
  cacheKey: string;
  status: ShotClipStatus;
  resolvedClipPath?: string;
  usdCost: number;
  flowCredits: number;
}

export interface EpisodeCostEstimate {
  provider: AiProviderId;
  model: string;
  flowPlan: GoogleFlowPlan;
  aspectRatio: string;
  stylePreset: string;
  subtitleStyle: string;
  anchorsTotal: number;
  anchorsReady: number;
  continuitySummary: Record<AiContinuityMode, number>;
  totalShots: number;
  readyShots: number;
  cachedShots: number;
  localClipShots: number;
  missingShots: number;
  estimatedUsd: number;
  estimatedFlowCredits: number;
  totalFullEpisodeUsd: number;
  totalFullEpisodeFlowCredits: number;
  requiresPaidConfirmation: boolean;
  shots: ShotCostEstimate[];
}

export function getFlowCreditsPerShot(model: string, flowPlan: GoogleFlowPlan): number {
  const m = model.toLowerCase();
  if (m.includes('quality')) return 100;
  if (m.includes('lite')) return 10;
  return flowPlan === 'ultra' ? 10 : 20;
}

export function getUsdPerSecond(provider: AiProviderId, model: string): number {
  if (provider === 'google-flow' || provider === 'mock') return 0;
  const m = model.toLowerCase();
  if (provider === 'veo-api') {
    if (m.includes('fast')) return 0.15;
    if (m.includes('veo-2')) return 0.35;
    return 0.4;
  }
  if (provider === 'kling-api') {
    if (m.includes('v3') || m.includes('pro')) return 0.12;
    if (m.includes('v2-5') || m.includes('turbo')) return 0.07;
    return 0.08;
  }
  return 0;
}

function getShotApiDurationSec(
  cfg: ResolvedAiConfig,
  sceneDur: number,
  shot?: AiShotSpec,
  hasRefs = false,
  continuityMode?: AiContinuityMode
): number {
  if (shot?.durationSec && shot.durationSec > 0) return shot.durationSec;
  if (cfg.provider === 'veo-api') {
    if (continuityMode === 'ingredients' && hasRefs) return 8;
    if (sceneDur <= 4) return 4;
    if (sceneDur <= 6) return 6;
    return 8;
  }
  if (cfg.provider === 'kling-api') {
    return sceneDur <= 5 ? 5 : 10;
  }
  return cfg.clipDurationSec;
}

export function estimateEpisodeCost(
  timeline: Timeline,
  episodeDir: string,
  providerOverride?: AiProviderId,
  cacheDir = DEFAULT_AI_CACHE_DIR
): EpisodeCostEstimate {
  const cfg = resolveAiConfig(timeline.ai, providerOverride);
  const usdPerSec = getUsdPerSecond(cfg.provider, cfg.model);
  const flowCreditsPerShot = cfg.provider === 'google-flow' ? getFlowCreditsPerShot(cfg.model, cfg.flowPlan) : 0;
  const anchorInspection = inspectEpisodeAnchors(timeline, episodeDir);

  let cachedShots = 0;
  let localClipShots = 0;
  let missingShots = 0;
  let estimatedUsd = 0;
  let estimatedFlowCredits = 0;
  let totalFullEpisodeUsd = 0;
  let totalFullEpisodeFlowCredits = 0;
  const continuitySummary: Record<AiContinuityMode, number> = {
    ingredients: 0,
    chain_last_frame: 0,
    first_last_frame: 0,
    extend: 0,
    independent: 0,
  };

  const shots: ShotCostEstimate[] = timeline.scenes.map((scene, idx) => {
    const shotSpec: AiShotSpec = scene.aiShot ?? { prompt: '' };
    const assets = resolveShotContinuityAssets(cfg, timeline, idx, episodeDir);
    continuitySummary[assets.continuityMode]++;

    const hasRefs =
      assets.referenceImagePaths.length > 0 || assets.expectedReferenceRelPaths.length > 0;
    const clipTargetSec = getShotApiDurationSec(
      cfg,
      scene.durationSec,
      shotSpec,
      hasRefs,
      assets.continuityMode
    );
    const fullPrompt = shotSpec.prompt?.trim()
      ? buildFullShotPrompt(cfg, shotSpec, scene.narration, {
          sceneIndex: idx,
          prevBeat: idx > 0 ? timeline.scenes[idx - 1].beat : undefined,
        })
      : '';
    const negativePrompt = buildNegativePrompt(cfg, shotSpec);

    const cacheKey = computeShotCacheKey({
      provider: cfg.provider,
      model: cfg.model,
      aspectRatio: cfg.aspectRatio,
      clipDurationSec: clipTargetSec,
      fullPrompt,
      negativePrompt,
      continuityMode: assets.continuityMode,
      firstFramePath: assets.firstFramePath,
      lastFramePath: assets.lastFramePath,
      referenceImagePaths: assets.referenceImagePaths,
    });

    const localClip = findLocalSceneClip(episodeDir, scene.id, shotSpec.clipPath);
    const cached = getCachedClip(cacheKey, cacheDir);

    let status: ShotClipStatus = 'needs_generation';
    let resolvedClipPath: string | undefined;
    if (localClip) {
      status = 'local_clip';
      resolvedClipPath = localClip;
      localClipShots++;
    } else if (cached.hit) {
      status = 'cached';
      resolvedClipPath = cached.clipPath;
      cachedShots++;
    } else {
      missingShots++;
    }

    const shotUsd = Number((clipTargetSec * usdPerSec).toFixed(2));
    const shotCredits = flowCreditsPerShot;
    totalFullEpisodeUsd += shotUsd;
    totalFullEpisodeFlowCredits += shotCredits;

    if (status === 'needs_generation') {
      estimatedUsd += shotUsd;
      estimatedFlowCredits += shotCredits;
    }

    return {
      sceneId: scene.id,
      beat: scene.beat,
      narration: scene.narration,
      sceneDurationSec: scene.durationSec,
      clipTargetSec,
      continuityMode: assets.continuityMode,
      anchorTags: assets.anchorTags,
      referenceImagePaths: assets.referenceImagePaths,
      expectedReferenceRelPaths: assets.expectedReferenceRelPaths,
      fullPrompt,
      negativePrompt,
      firstFramePath: assets.firstFramePath,
      lastFramePath: assets.lastFramePath,
      expectedFirstFrameRelPath: assets.expectedFirstFrameRelPath,
      expectedLastFrameRelPath: assets.expectedLastFrameRelPath,
      cacheKey,
      status,
      resolvedClipPath,
      usdCost: shotUsd,
      flowCredits: shotCredits,
    };
  });

  const roundedMissingUsd = Number(estimatedUsd.toFixed(2));
  return {
    provider: cfg.provider,
    model: cfg.model,
    flowPlan: cfg.flowPlan,
    aspectRatio: cfg.aspectRatio,
    stylePreset: cfg.stylePreset,
    subtitleStyle: cfg.subtitleStyle,
    anchorsTotal: anchorInspection.totalAnchors,
    anchorsReady: anchorInspection.readyAnchors,
    continuitySummary,
    totalShots: shots.length,
    readyShots: localClipShots + cachedShots,
    cachedShots,
    localClipShots,
    missingShots,
    estimatedUsd: roundedMissingUsd,
    estimatedFlowCredits,
    totalFullEpisodeUsd: Number(totalFullEpisodeUsd.toFixed(2)),
    totalFullEpisodeFlowCredits,
    requiresPaidConfirmation: roundedMissingUsd > 0,
    shots,
  };
}
