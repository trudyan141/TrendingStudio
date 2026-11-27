import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import type { Timeline } from '../postprocess/tts_pipeline.js';
import { findLocalSceneClip, probeVideoMeta } from './cache.js';
import {
  resolveAiConfig,
  resolveShotContinuityMode,
  type AiAnchorAsset,
  type AiContinuityMode,
  type AiShotSpec,
  type ResolvedAiConfig,
} from './schema.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

export function defaultAnchorRelPath(anchor: AiAnchorAsset): string {
  return anchor.imagePath?.trim() || `anchors/${anchor.id}.png`;
}

export function defaultChainFrameRelPath(prevSceneId: number): string {
  return `anchors/chain_from_scene_${String(prevSceneId).padStart(2, '0')}.jpg`;
}

export function extractLastFrame(
  videoPath: string,
  outImagePath: string
): { ok: true; framePath: string; width: number; height: number; atSec: number } {
  const meta = probeVideoMeta(videoPath);
  if (!meta.ok) {
    throw new Error(`Cannot extract last frame from invalid video ${videoPath}: ${meta.error}`);
  }
  const atSec =
    meta.durationSec > 0.35
      ? Math.max(0.05, Number((meta.durationSec - 0.12).toFixed(3)))
      : Math.max(0.02, Number((meta.durationSec * 0.85).toFixed(3)));

  mkdirSync(dirname(outImagePath), { recursive: true });
  execFileSync(ffmpegPath, [
    '-hide_banner',
    '-loglevel',
    'error',
    '-y',
    '-ss',
    atSec.toFixed(3),
    '-i',
    videoPath,
    '-frames:v',
    '1',
    '-q:v',
    '2',
    outImagePath,
  ]);
  if (!existsSync(outImagePath)) {
    throw new Error(`ffmpeg did not produce frame ${outImagePath}`);
  }
  return {
    ok: true,
    framePath: outImagePath,
    width: meta.width,
    height: meta.height,
    atSec,
  };
}

export interface ShotContinuityAssets {
  continuityMode: AiContinuityMode;
  anchorTags: string[];
  referenceImagePaths: string[];
  expectedReferenceRelPaths: string[];
  missingReferenceRelPaths: string[];
  firstFramePath?: string;
  expectedFirstFrameRelPath?: string;
  lastFramePath?: string;
  expectedLastFrameRelPath?: string;
}

export function resolveShotContinuityAssets(
  cfg: ResolvedAiConfig,
  timeline: Timeline,
  sceneIndex: number,
  episodeDir: string
): ShotContinuityAssets {
  const scene = timeline.scenes[sceneIndex];
  const shot: AiShotSpec = scene?.aiShot ?? { prompt: '' };
  const continuityMode = resolveShotContinuityMode(cfg, shot, sceneIndex);
  const byId = new Map(cfg.anchors.map((a) => [a.id, a]));

  const selectedAnchors: AiAnchorAsset[] = [];
  if (shot.referenceIds?.length) {
    for (const id of shot.referenceIds) {
      const found = byId.get(id.trim());
      if (found) selectedAnchors.push(found);
    }
  } else if (continuityMode === 'ingredients' && cfg.anchors.length > 0) {
    selectedAnchors.push(...cfg.anchors.slice(0, 3));
  }

  const anchorTags = selectedAnchors.map((a) => `@${a.name.replace(/\s+/g, '')}`);
  const rawRefRelPaths: string[] = [
    ...selectedAnchors.map((a) => defaultAnchorRelPath(a)),
    ...(shot.referenceImages ?? []).map((p) => p.trim()).filter(Boolean),
  ];

  // Deduplicate while preserving order, cap to Veo 3.1 limit of 3
  const expectedReferenceRelPaths: string[] = [];
  for (const rel of rawRefRelPaths) {
    if (!expectedReferenceRelPaths.includes(rel)) expectedReferenceRelPaths.push(rel);
  }
  const cappedExpectedRefs = expectedReferenceRelPaths.slice(0, 3);

  const referenceImagePaths: string[] = [];
  const missingReferenceRelPaths: string[] = [];
  for (const rel of cappedExpectedRefs) {
    const abs = resolve(episodeDir, rel);
    if (existsSync(abs)) referenceImagePaths.push(abs);
    else missingReferenceRelPaths.push(rel);
  }

  let expectedFirstFrameRelPath = shot.firstFrame?.trim() || undefined;
  if (!expectedFirstFrameRelPath && continuityMode === 'chain_last_frame' && sceneIndex > 0) {
    const prevScene = timeline.scenes[sceneIndex - 1];
    expectedFirstFrameRelPath = defaultChainFrameRelPath(prevScene.id);
  }
  const firstFrameAbs = expectedFirstFrameRelPath ? resolve(episodeDir, expectedFirstFrameRelPath) : undefined;
  const firstFramePath = firstFrameAbs && existsSync(firstFrameAbs) ? firstFrameAbs : undefined;

  const expectedLastFrameRelPath = shot.lastFrame?.trim() || undefined;
  const lastFrameAbs = expectedLastFrameRelPath ? resolve(episodeDir, expectedLastFrameRelPath) : undefined;
  const lastFramePath = lastFrameAbs && existsSync(lastFrameAbs) ? lastFrameAbs : undefined;

  return {
    continuityMode,
    anchorTags,
    referenceImagePaths,
    expectedReferenceRelPaths: cappedExpectedRefs,
    missingReferenceRelPaths,
    firstFramePath,
    expectedFirstFrameRelPath,
    lastFramePath,
    expectedLastFrameRelPath,
  };
}

export interface EpisodeAnchorsInspection {
  anchors: Array<
    AiAnchorAsset & {
      tag: string;
      relPath: string;
      absPath: string;
      exists: boolean;
    }
  >;
  chainFrames: Array<{
    sceneId: number;
    fromSceneId: number;
    relPath: string;
    absPath: string;
    exists: boolean;
    sourceClipReady: boolean;
  }>;
  totalAnchors: number;
  readyAnchors: number;
  missingAnchors: number;
}

export function inspectEpisodeAnchors(timeline: Timeline, episodeDir: string): EpisodeAnchorsInspection {
  const cfg = resolveAiConfig(timeline.ai);
  const anchors = cfg.anchors.map((a) => {
    const relPath = defaultAnchorRelPath(a);
    const absPath = resolve(episodeDir, relPath);
    return {
      ...a,
      tag: `@${a.name.replace(/\s+/g, '')}`,
      relPath,
      absPath,
      exists: existsSync(absPath),
    };
  });

  const chainFrames: EpisodeAnchorsInspection['chainFrames'] = [];
  for (let i = 1; i < timeline.scenes.length; i++) {
    const scene = timeline.scenes[i];
    const prevScene = timeline.scenes[i - 1];
    const shot: AiShotSpec = scene.aiShot ?? { prompt: '' };
    const mode = resolveShotContinuityMode(cfg, shot, i);
    if (mode !== 'chain_last_frame') continue;

    const relPath = shot.firstFrame?.trim() || defaultChainFrameRelPath(prevScene.id);
    const absPath = resolve(episodeDir, relPath);
    const prevClip = findLocalSceneClip(episodeDir, prevScene.id, prevScene.aiShot?.clipPath);
    chainFrames.push({
      sceneId: scene.id,
      fromSceneId: prevScene.id,
      relPath,
      absPath,
      exists: existsSync(absPath),
      sourceClipReady: Boolean(prevClip),
    });
  }

  const readyAnchors = anchors.filter((a) => a.exists).length;
  return {
    anchors,
    chainFrames,
    totalAnchors: anchors.length,
    readyAnchors,
    missingAnchors: anchors.length - readyAnchors,
  };
}

export function extractEpisodeChainFrames(
  timeline: Timeline,
  episodeDir: string,
  resolvedClipBySceneId?: Map<number, string>
): {
  extracted: Array<{ sceneId: number; fromSceneId: number; relPath: string; absPath: string; atSec: number }>;
  skipped: Array<{ sceneId: number; fromSceneId: number; reason: string }>;
} {
  const cfg = resolveAiConfig(timeline.ai);
  const extracted: Array<{ sceneId: number; fromSceneId: number; relPath: string; absPath: string; atSec: number }> = [];
  const skipped: Array<{ sceneId: number; fromSceneId: number; reason: string }> = [];

  for (let i = 1; i < timeline.scenes.length; i++) {
    const scene = timeline.scenes[i];
    const prevScene = timeline.scenes[i - 1];
    const shot: AiShotSpec = scene.aiShot ?? { prompt: '' };
    const mode = resolveShotContinuityMode(cfg, shot, i);
    if (mode !== 'chain_last_frame') continue;

    const defaultRel = defaultChainFrameRelPath(prevScene.id);
    const relPath = shot.firstFrame?.trim() || defaultRel;
    if (shot.firstFrame?.trim() && shot.firstFrame.trim() !== defaultRel && existsSync(resolve(episodeDir, relPath))) {
      skipped.push({ sceneId: scene.id, fromSceneId: prevScene.id, reason: 'custom_first_frame_exists' });
      continue;
    }

    const prevClip =
      resolvedClipBySceneId?.get(prevScene.id) ??
      findLocalSceneClip(episodeDir, prevScene.id, prevScene.aiShot?.clipPath);
    if (!prevClip) {
      skipped.push({ sceneId: scene.id, fromSceneId: prevScene.id, reason: 'previous_clip_missing' });
      continue;
    }

    const outAbs = resolve(episodeDir, relPath);
    const res = extractLastFrame(prevClip, outAbs);
    extracted.push({
      sceneId: scene.id,
      fromSceneId: prevScene.id,
      relPath,
      absPath: res.framePath,
      atSec: res.atSec,
    });
  }

  return { extracted, skipped };
}

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]).endsWith('anchors.ts');
if (isEntrypoint) {
  const timelinePath = resolve(getFlag('--timeline') ?? 'workspace/output/ai_01/timeline.json');
  const episodeDir = dirname(timelinePath);
  const extractChain = process.argv.includes('--extract-chain');
  const timeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as Timeline;
  const chainResult = extractChain ? extractEpisodeChainFrames(timeline, episodeDir) : null;
  const inspection = inspectEpisodeAnchors(timeline, episodeDir);
  console.log(
    JSON.stringify(
      {
        ok: true,
        timelinePath,
        ...inspection,
        chainExtraction: chainResult ?? undefined,
      },
      null,
      2
    )
  );
}
