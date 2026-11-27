import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import type { Timeline } from '../postprocess/tts_pipeline.js';
import { extractEpisodeChainFrames, extractLastFrame } from './anchors.js';
import { computeShotCacheKey, getCachedClip, probeVideoMeta } from './cache.js';
import { estimateEpisodeCost } from './cost.js';
import { exportGoogleFlowPack, importFlowClip } from './providers/google_flow.js';
import { buildKlingRequestPayload } from './providers/kling_api.js';
import { generateMockClip } from './providers/mock.js';
import { buildVeoRequestPayload } from './providers/veo_api.js';
import { writeAssSubtitles } from './subtitles.js';

function runTsx(relScript: string, args: string[], allowNonZero = false): { status: number; stdout: string; stderr: string } {
  const tsxBin = resolve('node_modules/.bin/tsx');
  const nodeDir = dirname(process.execPath);
  const env = { ...process.env, PATH: `${nodeDir}:${process.env.PATH ?? ''}` };
  const proc = spawnSync(tsxBin, [resolve(relScript), ...args], {
    encoding: 'utf8',
    env,
    maxBuffer: 16 * 1024 * 1024,
  });
  const status = proc.status ?? 1;
  if (!allowNonZero && status !== 0) {
    throw new Error(`${relScript} exited ${status}:\n${proc.stdout}\n${proc.stderr}`);
  }
  return { status, stdout: proc.stdout ?? '', stderr: proc.stderr ?? '' };
}

function parseLastJson(out: string): Record<string, unknown> {
  const lines = out.split('\n').map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].startsWith('{')) return JSON.parse(lines[i]) as Record<string, unknown>;
  }
  throw new Error(`Expected JSON in output:\n${out.slice(-400)}`);
}

async function main() {
  const tmpCacheDir = resolve('workspace/.cache/ai-video-test');
  const testEpDir = resolve('workspace/output/ai_test_01');
  rmSync(tmpCacheDir, { recursive: true, force: true });
  rmSync(testEpDir, { recursive: true, force: true });
  mkdirSync(testEpDir, { recursive: true });

  const sampleScript = {
    title: 'Bí Ẩn Thành Phố Dưới Đáy Biển (AI Test)',
    engine: 'ai-video',
    ttsEngine: 'vieneu',
    targetDurationSec: 18,
    maxDurationSec: 25,
    bgm: 'cc0_curious_lofi.wav',
    ai: {
      provider: 'google-flow',
      model: 'veo3_fast',
      flowPlan: 'pro',
      stylePreset: 'cinematic_doc',
      styleBible: 'Deep ocean bioluminescent cyan and warm golden interior glow, 35mm anamorphic',
      aspectRatio: '9:16',
      subtitleStyle: 'karaoke_gold',
    },
    scenes: [
      {
        id: 1,
        beat: 'hook_dome',
        speaker: 'narrator',
        sfx: 'whoosh',
        narration: 'Nếu con người xây thành phố dưới đáy đại dương, cuộc sống sẽ ra sao?',
        aiShot: {
          prompt: 'Wide cinematic aerial view diving into deep blue ocean toward a glowing glass underwater dome city with warm amber street lights',
          camera: 'slow descending drone push-in',
          mood: 'mysterious deep blue with golden city glow',
        },
      },
      {
        id: 2,
        beat: 'engineering_glass',
        speaker: 'narrator',
        sfx: 'pop',
        narration: 'Lớp kính chịu áp lực khổng lồ giữ không khí trong lành, còn điện lấy từ dòng hải lưu.',
        aiShot: {
          prompt: 'Close-up inside transparent reinforced underwater tunnel while giant manta rays glide smoothly overhead above glowing coral gardens',
          camera: 'smooth tracking shot along curved glass corridor',
          mood: 'serene underwater daylight rays',
        },
      },
      {
        id: 3,
        beat: 'payoff_skyline',
        speaker: 'narrator',
        sfx: 'ding',
        narration: 'Một thế giới tĩnh lặng, không khói bụi và luôn tràn ngập ánh sáng sinh học.',
        aiShot: {
          prompt: 'Vertical panoramic shot of futuristic underwater gardens and glass towers illuminated by glowing jellyfish at night',
          camera: 'gentle upward tilt reveal',
          mood: 'hopeful bioluminescent twilight',
        },
      },
    ],
  };

  const scriptPath = join(testEpDir, 'script.json');
  writeFileSync(scriptPath, JSON.stringify(sampleScript, null, 2));

  // 1. Validate Phase 3 script
  const valRes = parseLastJson(runTsx('core/analyze/validate_script.ts', ['--script', scriptPath]).stdout);
  assert.equal(valRes.ok, true, 'validate_script should pass');
  assert.equal(valRes.engine, 'ai-video');

  // 2. Run Audio Gate (VieNeu TTS + faster-whisper + mastered audio preview)
  const audioRes = parseLastJson(
    runTsx('engines/postprocess/audio_preview.ts', ['--script', scriptPath, '--engine', 'vieneu']).stdout
  );
  assert.equal(audioRes.ok, true, 'audio:preview should succeed');
  const timelinePath = join(testEpDir, 'timeline.json');
  const timeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as Timeline;
  assert.equal(timeline.scenes.length, 3);

  // 3. Cost & Credit Estimator assertions across providers
  const estFlowPro = estimateEpisodeCost(timeline, testEpDir, 'google-flow', tmpCacheDir);
  assert.equal(estFlowPro.estimatedUsd, 0);
  assert.equal(estFlowPro.estimatedFlowCredits, 60, '3 shots * 20 credits on Pro veo3_fast');
  assert.equal(estFlowPro.requiresPaidConfirmation, false);

  const estFlowUltra = estimateEpisodeCost(
    { ...timeline, ai: { ...timeline.ai, flowPlan: 'ultra' } },
    testEpDir,
    'google-flow',
    tmpCacheDir
  );
  assert.equal(estFlowUltra.estimatedFlowCredits, 30, '3 shots * 10 credits on Ultra veo3_fast');

  const estVeo = estimateEpisodeCost(timeline, testEpDir, 'veo-api', tmpCacheDir);
  assert.ok(estVeo.estimatedUsd > 0 && estVeo.requiresPaidConfirmation, 'veo-api requires paid confirmation');

  const estKling = estimateEpisodeCost(timeline, testEpDir, 'kling-api', tmpCacheDir);
  assert.ok(estKling.estimatedUsd > 0 && estKling.requiresPaidConfirmation, 'kling-api requires paid confirmation');

  // 4. Paid Cost Gate refusal check (must exit 3 without calling API)
  const gateProc = runTsx(
    'engines/ai-video/render.ts',
    ['--timeline', timelinePath, '--provider', 'veo-api'],
    true
  );
  assert.equal(gateProc.status, 3, 'Paid API without --confirm-paid must exit 3');
  const gateJson = parseLastJson(gateProc.stdout);
  assert.equal(gateJson.blockedByCostGate, true);

  // 5. Google Flow dry-run & missing clips gate (exit 4)
  const dryRes = parseLastJson(
    runTsx('engines/ai-video/render.ts', ['--timeline', timelinePath, '--dry-run']).stdout
  );
  assert.equal(dryRes.ok, true);
  assert.equal(dryRes.estimatedFlowCredits, 60);
  assert.ok(existsSync(join(testEpDir, 'flow_pack.json')));
  assert.ok(existsSync(join(testEpDir, 'flow_prompts.md')));

  const flowGate = runTsx('engines/ai-video/render.ts', ['--timeline', timelinePath], true);
  assert.equal(flowGate.status, 4, 'google-flow with missing clips must exit 4');
  assert.equal(parseLastJson(flowGate.stdout).awaitingFlowClips, true);

  // 6. Test SHA-256 cache + importFlowClip + exportGoogleFlowPack
  const mock1 = generateMockClip({
    sceneId: 1,
    beat: 'test',
    durationSeconds: 3,
    cacheKey: estFlowPro.shots[0].cacheKey,
    cacheDir: tmpCacheDir,
  });
  assert.equal(getCachedClip(estFlowPro.shots[0].cacheKey, tmpCacheDir).hit, true);

  const imported = importFlowClip({
    episodeDir: testEpDir,
    sceneId: 1,
    sourcePath: mock1.clipPath,
    timeline,
    cacheDir: tmpCacheDir,
  });
  assert.ok(existsSync(imported.clipPath));
  assert.equal(imported.meta.width, 1080);
  assert.equal(imported.meta.height, 1920);

  const estAfterImport = estimateEpisodeCost(timeline, testEpDir, 'google-flow', tmpCacheDir);
  assert.equal(estAfterImport.readyShots, 1);
  assert.equal(estAfterImport.missingShots, 2);
  assert.equal(estAfterImport.estimatedFlowCredits, 40);
  exportGoogleFlowPack(timeline, estAfterImport, testEpDir);

  // Clean up test clips/scene_01 so mock smoke render exercises full pipeline cleanly
  rmSync(join(testEpDir, 'clips'), { recursive: true, force: true });

  // 7. Storyboard stills QA (--stills-only)
  const stillsRes = parseLastJson(
    runTsx('engines/ai-video/render.ts', ['--timeline', timelinePath, '--stills-only']).stdout
  );
  assert.equal(stillsRes.ok, true);
  assert.equal(stillsRes.metricsIssueCount, 0);
  assert.ok(existsSync(join(testEpDir, 'stills_qa.jpg')));
  assert.ok(existsSync(join(testEpDir, 'qa_metrics.json')));

  // 8. ASS subtitle writer check
  const assPath = writeAssSubtitles(timeline, join(testEpDir, 'subtitles.ass'), 'karaoke_gold');
  assert.ok(assPath && existsSync(assPath));

  // 9. End-to-end Mock render + Master -14 LUFS + remux check
  const renderRes = parseLastJson(
    runTsx('engines/ai-video/render.ts', ['--timeline', timelinePath, '--provider', 'mock']).stdout
  );
  assert.equal(renderRes.ok, true);
  assert.equal(renderRes.subtitlesApplied, true);
  const rawMeta = probeVideoMeta(join(testEpDir, 'video_raw.mp4'));
  assert.equal(rawMeta.ok, true);
  assert.equal(rawMeta.width, 1080);
  assert.equal(rawMeta.height, 1920);

  const masterRes = parseLastJson(
    runTsx('engines/postprocess/master.ts', ['--dir', testEpDir]).stdout
  );
  assert.equal(masterRes.ok, true);
  assert.ok(existsSync(join(testEpDir, 'final.mp4')));
  assert.ok(existsSync(join(testEpDir, 'qa_grid.jpg')));

  const remuxRes = parseLastJson(
    runTsx('engines/postprocess/remux.ts', ['--dir', testEpDir, '--check-only']).stdout
  );
  assert.equal(remuxRes.ok, true);
  assert.equal(remuxRes.recommendation, 'SAFE_REMUX');

  rmSync(tmpCacheDir, { recursive: true, force: true });

  // 10-13: Multi-shot continuity checks (Anchors, Chain Last Frame, Veo/Kling REST payloads, Validator)
  const contDir = resolve('workspace/.cache/ai-continuity-test');
  rmSync(contDir, { recursive: true, force: true });
  mkdirSync(join(contDir, 'anchors'), { recursive: true });
  mkdirSync(join(contDir, 'clips'), { recursive: true });

  const onePxPng = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64'
  );
  const envPng = join(contDir, 'anchors', 'env_lab.png');
  const heroPng = join(contDir, 'anchors', 'hero_dr.png');
  const endPng = join(contDir, 'anchors', 'end_portal.png');
  writeFileSync(envPng, onePxPng);
  writeFileSync(heroPng, onePxPng);
  writeFileSync(endPng, onePxPng);

  const contScript = {
    title: 'Continuity Pipeline Verification',
    engine: 'ai-video',
    ttsEngine: 'vieneu',
    ai: {
      provider: 'google-flow',
      model: 'veo3_fast',
      flowPlan: 'pro',
      stylePreset: 'cinematic_doc',
      worldContext: 'Sleek subterranean glass laboratory lit by cyan reactor tubes',
      anchors: [
        {
          id: 'env_lab',
          type: 'environment',
          name: 'GlassLab',
          description: 'Circular subterranean glass research hall with cyan core',
          imagePrompt: 'Vertical 9:16 architectural photo of circular subterranean glass research hall',
        },
        {
          id: 'hero_dr',
          type: 'character',
          name: 'DrMinh',
          description: 'Vietnamese scientist in navy lab coat with silver rimless glasses',
          imagePrompt: 'Vertical 9:16 portrait of Vietnamese scientist in navy lab coat, clean neutral backdrop',
        },
      ],
    },
    scenes: [
      {
        id: 1,
        beat: 'establish_lab',
        speaker: 'narrator',
        narration: 'Cảnh một giới thiệu phòng thí nghiệm.',
        aiShot: {
          prompt: 'DrMinh inspecting holographic gauges inside GlassLab',
          continuityMode: 'ingredients',
          referenceIds: ['env_lab', 'hero_dr'],
        },
      },
      {
        id: 2,
        beat: 'chain_reaction',
        speaker: 'narrator',
        narration: 'Cảnh hai nối tiếp khung cuối.',
        aiShot: {
          prompt: 'DrMinh turns sharply toward the glowing reactor core',
          continuityMode: 'chain_last_frame',
        },
      },
      {
        id: 3,
        beat: 'bridge_portal',
        speaker: 'narrator',
        narration: 'Cảnh ba chuyển từ khung đầu tới khung cuối.',
        aiShot: {
          prompt: 'Camera pushes into the glowing cyan portal',
          continuityMode: 'first_last_frame',
          firstFrame: 'anchors/hero_dr.png',
          lastFrame: 'anchors/end_portal.png',
        },
      },
    ],
  };

  const contTimeline: Timeline = {
    title: contScript.title,
    engine: 'ai-video',
    ai: contScript.ai as Timeline['ai'],
    ttsEngine: 'vieneu',
    fps: 30,
    width: 1080,
    height: 1920,
    totalDurationSec: 15,
    scenes: contScript.scenes.map((s, idx) => ({
      ...s,
      startSec: idx * 5,
      endSec: (idx + 1) * 5,
      durationSec: 5,
      voiceId: 'Minh Đức',
      words: [],
    })) as Timeline['scenes'],
    subtitleChunks: [],
    allWords: [],
    sfxEvents: [],
  };

  // Check 10: Flow pack exports Step 0 anchors & per-shot continuity mode
  const contEst = estimateEpisodeCost(contTimeline, contDir, 'google-flow', tmpCacheDir);
  assert.equal(contEst.anchorsTotal, 2);
  assert.equal(contEst.anchorsReady, 2);
  assert.equal(contEst.continuitySummary.ingredients, 1);
  assert.equal(contEst.continuitySummary.chain_last_frame, 1);
  assert.equal(contEst.continuitySummary.first_last_frame, 1);
  const flowPack = exportGoogleFlowPack(contTimeline, contEst, contDir);
  const packMd = readFileSync(flowPack.promptsMdPath, 'utf8');
  assert.ok(packMd.includes('Bước 0'), 'flow_prompts.md must include Step 0 Master Anchors');
  assert.ok(packMd.includes('@DrMinh'), 'flow_prompts.md must include @DrMinh tag');
  assert.ok(packMd.includes('Frames to Video'), 'flow_prompts.md must specify Frames to Video for chain shot');

  // Check 11: Last-frame extraction & chain cache invalidation
  const scene1Clip = generateMockClip({
    sceneId: 1,
    beat: 'establish_lab',
    durationSeconds: 2,
    cacheKey: contEst.shots[0].cacheKey,
    cacheDir: contDir,
  }).clipPath;
  const importedS1 = importFlowClip({
    episodeDir: contDir,
    sceneId: 1,
    sourcePath: scene1Clip,
    timeline: contTimeline,
    cacheDir: contDir,
  });
  assert.ok(existsSync(importedS1.clipPath));
  const chainBeforeKey = contEst.shots[1].cacheKey;
  const extracted = extractEpisodeChainFrames(contTimeline, contDir);
  assert.equal(extracted.extracted.length, 1, 'Should extract chain frame from scene 1');
  assert.ok(existsSync(join(contDir, 'anchors', 'chain_from_scene_01.jpg')));
  const directFrame = extractLastFrame(importedS1.clipPath, join(contDir, 'anchors', 'direct_check.jpg'));
  assert.ok(existsSync(directFrame.framePath));
  const contEstAfterChain = estimateEpisodeCost(contTimeline, contDir, 'google-flow', tmpCacheDir);
  assert.notEqual(
    contEstAfterChain.shots[1].cacheKey,
    chainBeforeKey,
    'Cache key must change once chain frame is extracted'
  );
  const keyNoRef = computeShotCacheKey({
    provider: 'veo-api',
    model: 'veo-3.1-fast-generate-preview',
    aspectRatio: '9:16',
    clipDurationSec: 8,
    fullPrompt: 'test',
    negativePrompt: 'none',
    continuityMode: 'ingredients',
  });
  const keyWithRef = computeShotCacheKey({
    provider: 'veo-api',
    model: 'veo-3.1-fast-generate-preview',
    aspectRatio: '9:16',
    clipDurationSec: 8,
    fullPrompt: 'test',
    negativePrompt: 'none',
    continuityMode: 'ingredients',
    referenceImagePaths: [envPng],
  });
  assert.notEqual(keyNoRef, keyWithRef, 'Reference image bytes must affect cache key');

  // Check 12: Veo 3.1 REST mutual exclusion & Kling tail frame payload
  const veoIngredients = buildVeoRequestPayload({
    model: 'veo-3.1-generate-preview',
    prompt: 'DrMinh inside GlassLab',
    negativePrompt: 'text',
    aspectRatio: '9:16',
    durationSeconds: 4,
    continuityMode: 'ingredients',
    referenceImagePaths: [envPng, heroPng],
  });
  assert.equal(veoIngredients.parameters.durationSeconds, 8, 'Veo referenceImages requires 8s duration');
  assert.equal((veoIngredients.instances[0].referenceImages as unknown[]).length, 2);
  assert.equal(veoIngredients.instances[0].lastFrame, undefined);

  const veoFirstLast = buildVeoRequestPayload({
    model: 'veo-3.1-generate-preview',
    prompt: 'Transition to portal',
    negativePrompt: 'text',
    aspectRatio: '9:16',
    durationSeconds: 6,
    continuityMode: 'first_last_frame',
    firstFramePath: heroPng,
    lastFramePath: endPng,
    referenceImagePaths: [envPng],
  });
  assert.ok(veoFirstLast.instances[0].image, 'first_last_frame sets image');
  assert.ok(veoFirstLast.instances[0].lastFrame, 'first_last_frame sets lastFrame');
  assert.equal(veoFirstLast.instances[0].referenceImages, undefined, 'Must omit referenceImages when lastFrame is set');

  const klingPayload = buildKlingRequestPayload({
    model: 'kling-v2-5-turbo',
    prompt: 'Transition to portal',
    negativePrompt: 'text',
    aspectRatio: '9:16',
    durationSeconds: 5,
    firstFramePath: heroPng,
    lastFramePath: endPng,
  });
  assert.equal(klingPayload.modePath, 'image2video');
  assert.ok(klingPayload.body.image && klingPayload.body.image_tail);

  // Check 13: validate_script continuity warnings & >3 ref error
  const noAnchorScriptPath = join(contDir, 'no_anchor_script.json');
  writeFileSync(
    noAnchorScriptPath,
    JSON.stringify({
      title: 'No Anchor Warning Test',
      engine: 'ai-video',
      ttsEngine: 'vieneu',
      ai: { provider: 'google-flow' },
      scenes: [1, 2, 3, 4].map((id) => ({
        id,
        beat: `shot_${id}`,
        speaker: 'narrator',
        narration: 'Một câu ngắn để kiểm tra cảnh báo liên kết bối cảnh.',
        aiShot: { prompt: 'Detailed cinematic mountain river shot with dramatic sky' },
      })),
    })
  );
  const valWarn = parseLastJson(
    runTsx('core/analyze/validate_script.ts', ['--script', noAnchorScriptPath]).stdout
  );
  assert.equal(valWarn.ok, true);
  assert.ok(
    Array.isArray(valWarn.warnings) &&
      valWarn.warnings.some((w) => String(w).includes('NO_CONTINUITY_ANCHORS')),
    'Should warn when 4+ AI shots have no continuity anchors'
  );

  const tooManyRefsPath = join(contDir, 'too_many_refs.json');
  writeFileSync(
    tooManyRefsPath,
    JSON.stringify({
      ...contScript,
      scenes: [
        {
          id: 1,
          beat: 'too_many',
          speaker: 'narrator',
          narration: 'Kiểm tra giới hạn ba ảnh tham chiếu.',
          aiShot: {
            prompt: 'Shot referencing four images which exceeds Veo 3.1 limit',
            referenceIds: ['env_lab', 'hero_dr'],
            referenceImages: ['anchors/a.png', 'anchors/b.png'],
          },
        },
      ],
    })
  );
  const valErr = runTsx('core/analyze/validate_script.ts', ['--script', tooManyRefsPath], true);
  assert.notEqual(valErr.status, 0, 'Should fail when > 3 reference images are declared');

  rmSync(contDir, { recursive: true, force: true });

  console.log(
    JSON.stringify({
      ok: true,
      testsPassed: 13,
      testEpisode: 'workspace/output/ai_test_01',
      durationSec: rawMeta.durationSec,
      measuredI_LUFS: masterRes.measuredI_LUFS,
      measuredTruePeak_dBFS: masterRes.measuredTruePeak_dBFS,
      remuxRecommendation: remuxRes.recommendation,
    })
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
