import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { getActiveVideoEncoderLabel, getVideoEncodeArgs } from '../../core/media/video_encoder.js';
import type { Timeline } from '../postprocess/tts_pipeline.js';
import { defaultChainFrameRelPath, extractLastFrame } from './anchors.js';
import { probeVideoMeta } from './cache.js';
import { estimateEpisodeCost } from './cost.js';
import { exportGoogleFlowPack } from './providers/google_flow.js';
import { generateKlingApiClip } from './providers/kling_api.js';
import { generateMockClip } from './providers/mock.js';
import { generateVeoApiClip } from './providers/veo_api.js';
import { AI_PROVIDERS, GOOGLE_FLOW_URL, resolveAiConfig, type AiProviderId } from './schema.js';
import { renderAiStoryboard } from './storyboard.js';
import { writeAssSubtitles } from './subtitles.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function escapeAssFilterPath(filePath: string): string {
  const rel = relative(process.cwd(), filePath);
  const chosen = !rel.startsWith('..') ? rel : filePath;
  return chosen.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'");
}

function conformClipToDuration(opts: {
  sourceClip: string;
  outSegment: string;
  targetSec: number;
  trimStartSec?: number;
  width: number;
  height: number;
  fps: number;
}) {
  const meta = probeVideoMeta(opts.sourceClip);
  if (!meta.ok) {
    throw new Error(`Invalid clip ${opts.sourceClip}: ${meta.error}`);
  }

  const trimStart = Math.max(0, Number(opts.trimStartSec ?? 0));
  const usableDur = Math.max(0.2, meta.durationSec - trimStart);
  const filters: string[] = [
    `scale=${opts.width}:${opts.height}:force_original_aspect_ratio=increase`,
    `crop=${opts.width}:${opts.height}`,
    'setsar=1',
    `fps=${opts.fps}`,
  ];

  const args: string[] = ['-hide_banner', '-loglevel', 'error', '-y'];
  if (usableDur >= opts.targetSec) {
    if (trimStart > 0) args.push('-ss', trimStart.toFixed(3));
    args.push('-i', opts.sourceClip);
  } else {
    const ratio = opts.targetSec / usableDur;
    if (ratio <= 1.35) {
      if (trimStart > 0) args.push('-ss', trimStart.toFixed(3));
      args.push('-i', opts.sourceClip);
      filters.push(`setpts=${ratio.toFixed(4)}*PTS`);
    } else {
      args.push('-stream_loop', '-1', '-i', opts.sourceClip);
    }
  }

  args.push(
    '-t',
    opts.targetSec.toFixed(4),
    '-vf',
    filters.join(','),
    ...getVideoEncodeArgs({ quality: 'high', crf: 18, preset: 'fast' }),
    '-an',
    opts.outSegment
  );

  execFileSync(ffmpegPath, args);
}

async function main() {
  const timelinePath = resolve(getFlag('--timeline') ?? 'workspace/output/ai_test_01/timeline.json');
  const episodeDir = dirname(timelinePath);
  const outMp4 = resolve(getFlag('--out') ?? join(episodeDir, 'video_raw.mp4'));
  const dryRun = hasFlag('--dry-run');
  const stillsOnly = hasFlag('--stills-only');
  const confirmPaid = hasFlag('--confirm-paid');
  const allowPlaceholder = hasFlag('--allow-placeholder');

  const providerArg = getFlag('--provider');
  const providerOverride =
    providerArg && (AI_PROVIDERS as readonly string[]).includes(providerArg)
      ? (providerArg as AiProviderId)
      : undefined;

  const timeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as Timeline;
  const cfg = resolveAiConfig(timeline.ai, providerOverride);
  const estimate = estimateEpisodeCost(timeline, episodeDir, providerOverride);

  const costEstimatePath = join(episodeDir, 'cost_estimate.json');
  writeFileSync(costEstimatePath, JSON.stringify(estimate, null, 2));

  let flowPack: { packJsonPath: string; promptsMdPath: string } | null = null;
  if (cfg.provider === 'google-flow') {
    flowPack = exportGoogleFlowPack(timeline, estimate, episodeDir);
  }

  if (dryRun) {
    console.log(
      JSON.stringify({
        ok: true,
        mode: 'dry-run',
        engine: 'ai-video',
        ...estimate,
        costEstimatePath,
        flowUrl: cfg.provider === 'google-flow' ? GOOGLE_FLOW_URL : undefined,
        packJsonPath: flowPack?.packJsonPath,
        promptsMdPath: flowPack?.promptsMdPath,
      })
    );
    return;
  }

  if (stillsOnly) {
    const sb = await renderAiStoryboard(timeline, estimate, episodeDir);
    console.log(
      JSON.stringify({
        ok: true,
        mode: 'stills',
        engine: 'ai-video',
        provider: estimate.provider,
        totalShots: estimate.totalShots,
        clipsReady: estimate.readyShots,
        clipsMissing: estimate.missingShots,
        estimatedUsd: estimate.estimatedUsd,
        estimatedFlowCredits: estimate.estimatedFlowCredits,
        costEstimatePath,
        packJsonPath: flowPack?.packJsonPath,
        promptsMdPath: flowPack?.promptsMdPath,
        stillsQaPath: sb.stillsQaPath,
        qaMetricsPath: sb.qaMetricsPath,
        metricsIssueCount: sb.issueCount,
        count: sb.count,
      })
    );
    return;
  }

  if (estimate.requiresPaidConfirmation && !confirmPaid) {
    console.log(
      JSON.stringify({
        ok: false,
        blockedByCostGate: true,
        provider: estimate.provider,
        model: estimate.model,
        missingShots: estimate.missingShots,
        estimatedUsd: estimate.estimatedUsd,
        costEstimatePath,
        message: 'Paid API confirmation required. Pass --confirm-paid to authorize spend.',
      })
    );
    process.exit(3);
  }

  if (cfg.provider === 'google-flow' && estimate.missingShots > 0 && !allowPlaceholder) {
    const missingSceneIds = estimate.shots
      .filter((s) => s.status === 'needs_generation')
      .map((s) => s.sceneId);
    console.log(
      JSON.stringify({
        ok: false,
        awaitingFlowClips: true,
        provider: 'google-flow',
        flowUrl: GOOGLE_FLOW_URL,
        clipsReady: estimate.readyShots,
        clipsMissing: estimate.missingShots,
        estimatedFlowCredits: estimate.estimatedFlowCredits,
        missingSceneIds,
        packJsonPath: flowPack?.packJsonPath,
        promptsMdPath: flowPack?.promptsMdPath,
        costEstimatePath,
        message:
          'Missing Google Flow clips. Export prompts via Studio UI Tab 3 or flow_prompts.md, upload clips into clips/scene_XX.mp4, or pass --allow-placeholder for rough cut.',
      })
    );
    process.exit(4);
  }

  const tmpDir = join(episodeDir, '.tmp_ai_clips');
  rmSync(tmpDir, { recursive: true, force: true });
  mkdirSync(tmpDir, { recursive: true });

  const segmentPaths: string[] = [];
  const resolvedClipPaths: string[] = [];
  const started = performance.now();

  try {
    for (let i = 0; i < estimate.shots.length; i++) {
      const shot = estimate.shots[i];
      const scene = timeline.scenes[i];
      let clipPath = shot.resolvedClipPath;

      let firstFramePath = shot.firstFramePath;
      if (shot.continuityMode === 'chain_last_frame' && i > 0 && !firstFramePath) {
        const prevClip = resolvedClipPaths[i - 1];
        if (prevClip && existsSync(prevClip)) {
          const outChain = resolve(
            episodeDir,
            shot.expectedFirstFrameRelPath || defaultChainFrameRelPath(estimate.shots[i - 1].sceneId)
          );
          firstFramePath = extractLastFrame(prevClip, outChain).framePath;
        }
      }

      if (!clipPath) {
        if (cfg.provider === 'mock' || (cfg.provider === 'google-flow' && allowPlaceholder)) {
          const gen = generateMockClip({
            sceneId: shot.sceneId,
            beat: shot.beat,
            durationSeconds: Math.max(2, shot.sceneDurationSec),
            cacheKey: shot.cacheKey,
          });
          clipPath = gen.clipPath;
        } else if (cfg.provider === 'veo-api') {
          const gen = await generateVeoApiClip({
            model: cfg.model,
            prompt: shot.fullPrompt,
            negativePrompt: shot.negativePrompt,
            aspectRatio: cfg.aspectRatio,
            durationSeconds: shot.clipTargetSec,
            continuityMode: shot.continuityMode,
            firstFramePath,
            lastFramePath: shot.lastFramePath,
            referenceImagePaths: shot.referenceImagePaths,
            cacheKey: shot.cacheKey,
          });
          clipPath = gen.clipPath;
        } else if (cfg.provider === 'kling-api') {
          const gen = await generateKlingApiClip({
            model: cfg.model,
            prompt: shot.fullPrompt,
            negativePrompt: shot.negativePrompt,
            aspectRatio: cfg.aspectRatio,
            durationSeconds: shot.clipTargetSec,
            firstFramePath,
            lastFramePath: shot.lastFramePath,
            cacheKey: shot.cacheKey,
          });
          clipPath = gen.clipPath;
        }
      }

      if (!clipPath) {
        throw new Error(`No clip resolved for scene ${shot.sceneId}`);
      }
      resolvedClipPaths.push(clipPath);

      if (i + 1 < estimate.shots.length) {
        const nextShot = estimate.shots[i + 1];
        if (nextShot.continuityMode === 'chain_last_frame' && !nextShot.firstFramePath) {
          const outChain = resolve(
            episodeDir,
            nextShot.expectedFirstFrameRelPath || defaultChainFrameRelPath(shot.sceneId)
          );
          if (!existsSync(outChain)) {
            extractLastFrame(clipPath, outChain);
          }
        }
      }

      process.stderr.write(`PROGRESS:${Math.min(82, Math.round(((i + 1) / Math.max(1, estimate.shots.length)) * 80))}:Đang ghép shot ${i + 1}/${estimate.shots.length} (${getActiveVideoEncoderLabel()})…\n`);
      const segPath = join(tmpDir, `seg_${String(shot.sceneId).padStart(2, '0')}.mp4`);
      conformClipToDuration({
        sourceClip: clipPath,
        outSegment: segPath,
        targetSec: shot.sceneDurationSec,
        trimStartSec: scene.aiShot?.trimStartSec,
        width: timeline.width || 1080,
        height: timeline.height || 1920,
        fps: timeline.fps || 30,
      });
      segmentPaths.push(segPath);
    }

    const concatList = join(tmpDir, 'concat.txt');
    writeFileSync(
      concatList,
      segmentPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8'
    );

    const assPath = writeAssSubtitles(
      timeline,
      join(episodeDir, 'subtitles.ass'),
      cfg.subtitleStyle
    );

    if (assPath) {
      const mergedNoSub = join(tmpDir, 'merged_nosub.mp4');
      execFileSync(ffmpegPath, [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatList,
        '-c',
        'copy',
        mergedNoSub,
      ]);

      process.stderr.write(`PROGRESS:88:Đang đốt phụ đề & xuất video_raw.mp4 (${getActiveVideoEncoderLabel()})…\n`);
      execFileSync(ffmpegPath, [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        mergedNoSub,
        '-vf',
        `ass='${escapeAssFilterPath(assPath)}'`,
        ...getVideoEncodeArgs({ quality: 'high', crf: 18, preset: 'fast' }),
        outMp4,
      ]);
    } else {
      execFileSync(ffmpegPath, [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatList,
        '-c',
        'copy',
        outMp4,
      ]);
    }

    writeFileSync(join(episodeDir, 'timeline.rendered.json'), JSON.stringify(timeline, null, 2));
    const finalMeta = probeVideoMeta(outMp4);

    console.log(
      JSON.stringify({
        ok: true,
        mode: 'video',
        engine: 'ai-video',
        provider: cfg.provider,
        model: cfg.model,
        shots: segmentPaths.length,
        subtitlesApplied: Boolean(assPath),
        durationSec: finalMeta.durationSec,
        timelineDurationSec: timeline.totalDurationSec,
        elapsedSec: Number(((performance.now() - started) / 1000).toFixed(2)),
        outMp4,
        costEstimatePath,
      })
    );
  } finally {
    try {
      rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // ignore cleanup
    }
  }
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]).endsWith('render.ts');
if (isEntrypoint) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
