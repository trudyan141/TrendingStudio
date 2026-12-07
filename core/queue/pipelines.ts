import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getEngineContract } from '../llm/engine_contracts.js';
import type { AutoMilestonesConfig, EnqueueRequest, QueueJob, QueueStep, ResourceLane } from './types.js';

export const DEFAULT_AUTO_MILESTONES: AutoMilestonesConfig = {
  story: false,
  audio: false,
  assets: false,
  stills: false,
};

export function resolveAutoMilestones(req: EnqueueRequest): AutoMilestonesConfig {
  const payload = req.payload ?? {};
  const guidedSteps = payload.guidedSteps !== false && req.guidedSteps !== false;
  if (!guidedSteps) {
    return { story: true, audio: true, assets: true, stills: true };
  }
  const pAuto = (payload.autoMilestones && typeof payload.autoMilestones === 'object'
    ? payload.autoMilestones
    : {}) as Partial<AutoMilestonesConfig>;
  const rAuto = req.autoMilestones ?? {};
  return {
    story: Boolean(rAuto.story ?? pAuto.story ?? false),
    audio: Boolean(rAuto.audio ?? pAuto.audio ?? false),
    assets: Boolean(rAuto.assets ?? pAuto.assets ?? false),
    stills: Boolean(rAuto.stills ?? pAuto.stills ?? false),
  };
}

const ROOT = resolve('.');

function makeStep(
  partial: Omit<QueueStep, 'status' | 'pct' | 'detail' | 'retries' | 'startedAt' | 'finishedAt' | 'exitCode' | 'error'> &
    Partial<Pick<QueueStep, 'status' | 'pct' | 'detail'>>,
): QueueStep {
  return {
    status: 'pending',
    pct: 0,
    detail: '',
    retries: 0,
    startedAt: null,
    finishedAt: null,
    exitCode: null,
    error: null,
    ...partial,
  };
}

export function resolveRenderNpmScript(engine: string): string {
  const contractRender = getEngineContract(engine).renderNpmScript;
  if (contractRender) return contractRender;
  if (engine === 'hyperframes-remotion') return 'render:motion';
  if (engine === 'ai-video') return 'render:ai';
  return 'render:2d3d';
}

export function resolveEpisodeEngine(episodeId: string, fallback = 'threejs-2d3d'): string {
  const dir = resolve(ROOT, 'workspace/output', episodeId);
  for (const name of ['script.json', 'timeline.json']) {
    const p = join(dir, name);
    if (!existsSync(p)) continue;
    try {
      const parsed = JSON.parse(readFileSync(p, 'utf8')) as { engine?: string };
      if (parsed.engine) return parsed.engine;
    } catch {
      // ignore
    }
  }
  return fallback;
}

export function buildSingleActionStep(
  episodeId: string,
  action: string,
  engine: string,
  opts?: { confirmPaid?: boolean; allowPlaceholder?: boolean; newVersion?: boolean; outFile?: string },
): QueueStep {
  const rel = `workspace/output/${episodeId}`;
  const script = `${rel}/script.json`;
  const timeline = `${rel}/timeline.json`;
  const renderCmd = resolveRenderNpmScript(engine);

  switch (action) {
    case 'validate':
      return makeStep({
        id: 'validate',
        label: 'Kiểm tra kịch bản',
        lane: 'io_light',
        executor: 'cli',
        npmArgs: ['run', 'validate', '--', '--script', script],
      });
    case 'audio:preview':
      return makeStep({
        id: 'audio:preview',
        label: 'Tạo giọng đọc & Timeline',
        lane: 'heavy_ml',
        executor: 'cli',
        npmArgs: ['run', 'audio:preview', '--', '--script', script],
        artifactChecks: [`${rel}/timeline.json`, `${rel}/audio_mastered.mp3`],
        retryable: true,
      });
    case 'sheet':
      return makeStep({
        id: 'sheet',
        label: 'Tạo bảng nhân vật',
        lane: 'render_visual',
        executor: 'cli',
        npmArgs: ['run', 'sheet', '--', '--script', script],
        artifactChecks: [`${rel}/character_sheet.png`],
      });
    case 'dry-run':
      return makeStep({
        id: 'dry-run',
        label: 'Ước tính chi phí AI',
        lane: 'io_light',
        executor: 'cli',
        npmArgs: ['run', 'render:ai', '--', '--timeline', timeline, '--dry-run'],
      });
    case 'stills':
      return makeStep({
        id: 'stills',
        label: 'Dựng ảnh kiểm tra (Stills QA)',
        lane: 'render_visual',
        executor: 'cli',
        npmArgs: ['run', renderCmd, '--', '--timeline', timeline, '--stills-only'],
        artifactChecks: [`${rel}/stills_qa.jpg`],
      });
    case 'render': {
      if (engine === 'ai-video') {
        const extra: string[] = [];
        if (opts?.confirmPaid) extra.push('--confirm-paid');
        if (opts?.allowPlaceholder) extra.push('--allow-placeholder');
        return makeStep({
          id: 'render',
          label: 'Ghép Video AI',
          lane: 'render_visual',
          executor: 'cli',
          npmArgs: ['run', 'render:ai', '--', '--timeline', timeline, ...extra],
          artifactChecks: [`${rel}/video_raw.mp4`],
          retryable: true,
        });
      }
      const isParallelFrame = engine === 'threejs-2d3d' || engine === 'hyperframes-remotion' || engine === 'shadiao-bear';
      return makeStep({
        id: 'render',
        label:
          engine === 'hyperframes-remotion'
            ? 'Render Motion Video'
            : engine === 'shadiao-bear'
              ? 'Render Hoạt hình Gấu 2.5D'
              : 'Render Video 2D-3D',
        lane: 'render_visual',
        executor: 'cli',
        npmArgs: ['run', renderCmd, '--', '--timeline', timeline],
        resumeArgs: isParallelFrame ? ['--resume'] : [],
        supportsDynamicWorkers: isParallelFrame,
        artifactChecks: [`${rel}/video_raw.mp4`],
      });
    }
    case 'master': {
      const extra: string[] = [];
      if (opts?.newVersion) extra.push('--new-version');
      if (opts?.outFile) extra.push('--out-file', opts.outFile);
      return makeStep({
        id: 'master',
        label: opts?.newVersion ? 'Xuất bản mới (-14 LUFS)' : 'Master âm thanh & Xuất MP4',
        lane: 'render_visual',
        executor: 'cli',
        npmArgs: ['run', 'master', '--', '--dir', rel, ...extra],
        artifactChecks: opts?.newVersion || opts?.outFile ? [] : [`${rel}/final.mp4`],
      });
    }
    case 'remux:check':
      return makeStep({
        id: 'remux:check',
        label: 'Kiểm tra lệch nhịp Remux',
        lane: 'io_light',
        executor: 'cli',
        npmArgs: ['run', 'remux', '--', '--dir', rel, '--check-only'],
      });
    case 'remux': {
      const extra: string[] = [];
      if (opts?.newVersion) extra.push('--new-version');
      if (opts?.outFile) extra.push('--out-file', opts.outFile);
      return makeStep({
        id: 'remux',
        label: 'Ghép nhanh âm thanh (Remux 3s)',
        lane: 'io_light',
        executor: 'cli',
        npmArgs: ['run', 'remux', '--', '--dir', rel, ...extra],
      });
    }
    default:
      return makeStep({
        id: action,
        label: action,
        lane: 'io_light',
        executor: 'cli',
        npmArgs: ['run', action],
      });
  }
}

export function buildPipelineSteps(req: EnqueueRequest): QueueStep[] {
  if (Array.isArray(req.steps) && req.steps.length > 0) return req.steps;

  const engine = req.engine || resolveEpisodeEngine(req.episodeId);
  const payload = req.payload ?? {};

  switch (req.kind) {
    case 'episode_action': {
      const action = String(payload.action ?? 'render');
      return [
        buildSingleActionStep(req.episodeId, action, engine, {
          confirmPaid: Boolean(payload.confirmPaid),
          allowPlaceholder: Boolean(payload.allowPlaceholder),
          newVersion: Boolean(payload.newVersion),
          outFile: typeof payload.outFile === 'string' ? payload.outFile : undefined,
        }),
      ];
    }

    case 'episode_pipeline': {
      const steps: QueueStep[] = [];
      const includeAudio = payload.skipAudio !== true;
      const includeStills = payload.skipStills !== true && engine !== 'ai-video';
      const pauseAtStills = Boolean(req.pauseAtStillsQa);

      if (includeAudio) {
        steps.push(buildSingleActionStep(req.episodeId, 'audio:preview', engine));
      }
      if (includeStills) {
        const s = buildSingleActionStep(req.episodeId, 'stills', engine);
        if (pauseAtStills) s.pauseAfter = true;
        steps.push(s);
      }
      steps.push(
        buildSingleActionStep(req.episodeId, 'render', engine, {
          confirmPaid: Boolean(payload.confirmPaid),
          allowPlaceholder: Boolean(payload.allowPlaceholder),
        }),
      );
      steps.push(
        buildSingleActionStep(req.episodeId, 'master', engine, {
          newVersion: Boolean(payload.newVersion),
          outFile: typeof payload.outFile === 'string' ? payload.outFile : undefined,
        }),
      );
      return steps;
    }

    case 'create_gemini_web': {
      const autoRender = payload.autoRender !== false;
      const auto = resolveAutoMilestones(req);
      const rel = `workspace/output/${req.episodeId}`;
      if (engine === 'shadiao-bear') {
        const storyStep = makeStep({
          id: 'gemini_web_author',
          label: '1. Kịch bản & Story Bible (Gemini Web)',
          lane: 'browser_ai',
          executor: 'callback',
          callbackName: 'create_gemini_web_author',
          artifactChecks: [`${rel}/script.json`],
          milestoneKey: 'story',
          pauseAfter: !auto.story,
          reviewKind: 'story',
          pauseHint:
            '📝 Mốc 1 xong: Đã viết Kịch bản & Story Bible! Bấm vào bước này để đọc/chỉnh truyện rồi bấm "✅ Duyệt & Tạo Audio".',
          retryable: true,
        });
        const audioStep = makeStep({
          id: 'shadiao_audio',
          label: '2. Giọng đọc & Audio Gate (-14 LUFS)',
          lane: 'heavy_ml',
          executor: 'cli',
          npmArgs: ['run', 'audio:preview', '--', '--script', `${rel}/script.json`],
          artifactChecks: [`${rel}/timeline.json`, `${rel}/audio_mastered.mp3`],
          milestoneKey: 'audio',
          pauseAfter: !auto.audio,
          reviewKind: 'audio',
          pauseHint:
            '🎙 Mốc 2 xong: Đã tạo xong Giọng đọc & Nhạc nền! Bấm vào bước này để nghe toàn bài / từng cảnh rồi bấm "✅ Duyệt & Vẽ Nhân vật".',
          retryable: true,
        });
        const assetsStep = makeStep({
          id: 'shadiao_assets',
          label: '3. Nhân vật & Bối cảnh (1-Thread Story Chat)',
          lane: 'browser_ai',
          executor: 'callback',
          callbackName: 'shadiao_build_assets',
          artifactChecks: [`${rel}/casting_deck.json`],
          milestoneKey: 'assets',
          pauseAfter: !auto.assets,
          reviewKind: 'assets',
          pauseHint:
            '🎭 Mốc 3 xong: Đã vẽ xong Nhân vật & Bối cảnh theo Story Bible! Mở màn hình Duyệt để xem/vẽ lại từng Nhân vật, Bối cảnh & từng Cảnh.',
          retryable: true,
        });
        const stillsStep = makeStep({
          id: 'shadiao_stills',
          label: '4. Stills QA 0-Token & Vision QA',
          lane: 'render_visual',
          executor: 'callback',
          callbackName: 'shadiao_stills_and_qa',
          artifactChecks: [`${rel}/stills_qa.jpg`, `${rel}/qa_metrics.json`],
          milestoneKey: 'stills',
          pauseAfter: !auto.stills,
          reviewKind: 'stills',
          pauseHint:
            '👀 Mốc 4 xong: Đã chụp Stills QA & kiểm định kỹ thuật! Mở xem lưới ảnh rồi bấm "✅ Duyệt & Render MP4".',
          retryable: true,
        });
        const steps: QueueStep[] = [storyStep, audioStep, assetsStep, stillsStep];
        if (autoRender) {
          steps.push(buildSingleActionStep(req.episodeId, 'render', engine));
          steps.push(
            makeStep({
              id: 'master',
              label: '6. Master -14 LUFS & STUDIO_MEMORY',
              lane: 'render_visual',
              executor: 'callback',
              callbackName: 'master_and_memory',
              artifactChecks: [`${rel}/final.mp4`],
            }),
          );
        }
        return steps;
      }

      if (engine === 'threejs-2d3d') {
        const storyStep = makeStep({
          id: 'gemini_web_author',
          label: '1. Kịch bản & World Blueprint 3D v4 (Gemini Web)',
          lane: 'browser_ai',
          executor: 'callback',
          callbackName: 'create_gemini_web_author',
          artifactChecks: [`${rel}/script.json`, `${rel}/world_plan.json`],
          milestoneKey: 'story',
          pauseAfter: !auto.story,
          reviewKind: 'story',
          pauseHint:
            '📝 Mốc 1 xong: Đã viết Kịch bản & thiết kế World 3D (Set Kit + Cast + Cutout + Callout)! Bấm vào bước này để kiểm tra/chỉnh rồi bấm "✅ Duyệt & Tạo Audio".',
          retryable: true,
        });
        const audioStep = makeStep({
          id: 'threejs_audio',
          label: '2. Giọng đọc & Audio Gate (-14 LUFS)',
          lane: 'heavy_ml',
          executor: 'cli',
          npmArgs: ['run', 'audio:preview', '--', '--script', `${rel}/script.json`],
          artifactChecks: [`${rel}/timeline.json`, `${rel}/audio_mastered.mp3`],
          milestoneKey: 'audio',
          pauseAfter: !auto.audio,
          reviewKind: 'audio',
          pauseHint:
            '🎙 Mốc 2 xong: Đã tạo Giọng đọc & Timeline (-14 LUFS)! Nghe thử rồi bấm "✅ Duyệt & Vẽ Asset 2.5D".',
          retryable: true,
        });
        const assetsStep = makeStep({
          id: 'threejs_assets',
          label: '3. Vẽ Nhân vật 2.5D, Cutout & Biển hiệu (1-Thread $0)',
          lane: 'browser_ai',
          executor: 'callback',
          callbackName: 'threejs_build_assets',
          artifactChecks: [`${rel}/casting_deck.json`],
          milestoneKey: 'assets',
          pauseAfter: !auto.assets,
          reviewKind: 'assets',
          pauseHint:
            '🎭 Mốc 3 xong: Đã vẽ xong Nhân vật Paper-Cut 2.5D, Cutout & Biển hiệu 1-Thread! Mở màn hình Duyệt để xem/vẽ lại từng món rồi bấm "✅ Duyệt & Stills QA".',
          retryable: true,
        });
        const stillsStep = makeStep({
          id: 'threejs_stills',
          label: '4. Stills QA 3D & Aesthetic Vision QA (2 vòng)',
          lane: 'render_visual',
          executor: 'callback',
          callbackName: 'threejs_stills_and_qa',
          artifactChecks: [`${rel}/stills_qa.jpg`, `${rel}/qa_metrics.json`],
          milestoneKey: 'stills',
          pauseAfter: !auto.stills,
          reviewKind: 'stills',
          pauseHint:
            '👀 Mốc 4 xong: Đã chụp Stills QA 3D & chấm Aesthetic Director QA! Mở xem lưới ảnh rồi bấm "✅ Duyệt & Render MP4".',
          retryable: true,
        });
        const steps: QueueStep[] = [storyStep, audioStep, assetsStep, stillsStep];
        if (autoRender) {
          steps.push(buildSingleActionStep(req.episodeId, 'render', engine));
          steps.push(
            makeStep({
              id: 'master',
              label: '6. Master -14 LUFS & STUDIO_MEMORY',
              lane: 'render_visual',
              executor: 'callback',
              callbackName: 'master_and_memory',
              artifactChecks: [`${rel}/final.mp4`],
            }),
          );
        }
        return steps;
      }

      const authorStep = makeStep({
        id: 'gemini_web_author',
        label: 'Gemini Web: Kịch bản, Audio & Stills QA',
        lane: 'browser_ai',
        executor: 'callback',
        callbackName: 'create_gemini_web_author',
        artifactChecks: [`workspace/output/${req.episodeId}/script.json`],
        pauseAfter: Boolean(req.pauseAtStillsQa) && autoRender && engine !== 'ai-video',
        reviewKind: 'stills',
        retryable: true,
      });
      const steps: QueueStep[] = [authorStep];
      if (autoRender && engine !== 'ai-video') {
        steps.push(buildSingleActionStep(req.episodeId, 'render', engine));
        steps.push(buildSingleActionStep(req.episodeId, 'master', engine));
      }
      return steps;
    }

    case 'hybrid_writer_local': {
      // Optimized 1-Turn Antigravity / Hybrid Writer + 0-AGY-Token Local Pipeline with 4 Manual Milestones!
      const rel = `workspace/output/${req.episodeId}`;
      const autoRender = payload.autoRender !== false;
      const auto = resolveAutoMilestones(req);
      const steps: QueueStep[] = [
        makeStep({
          id: 'ag_writer',
          label: '1A. Antigravity 1-Turn viết story.dsl',
          lane: 'external_chat',
          executor: 'external_watch',
          artifactChecks: [`${rel}/story.dsl`],
        }),
        makeStep({
          id: 'shadiao_compile',
          label: '1B. Biên dịch & Kiểm định Kịch bản (0 tok)',
          lane: 'io_light',
          executor: 'callback',
          callbackName: 'shadiao_compile_only',
          artifactChecks: [`${rel}/script.json`],
          milestoneKey: 'story',
          pauseAfter: !auto.story,
          reviewKind: 'story',
          pauseHint:
            '📝 Mốc 1 xong: Antigravity đã viết xong Kịch bản & biên dịch! Bấm vào bước này để đọc/sửa truyện rồi bấm "✅ Duyệt & Tạo Audio".',
          retryable: true,
        }),
        makeStep({
          id: 'shadiao_audio',
          label: '2. Giọng đọc & Audio Gate (-14 LUFS, 0 tok)',
          lane: 'heavy_ml',
          executor: 'cli',
          npmArgs: ['run', 'audio:preview', '--', '--script', `${rel}/script.json`],
          artifactChecks: [`${rel}/timeline.json`, `${rel}/audio_mastered.mp3`],
          milestoneKey: 'audio',
          pauseAfter: !auto.audio,
          reviewKind: 'audio',
          pauseHint:
            '🎙 Mốc 2 xong: Đã tạo Giọng đọc & Timeline (-14 LUFS)! Bấm vào bước này để nghe trước toàn bài / từng cảnh rồi bấm "✅ Duyệt & Vẽ Nhân vật".',
          retryable: true,
        }),
        makeStep({
          id: 'shadiao_assets',
          label: '3. Vẽ Nhân vật & Bối cảnh 1-Thread (0 AGY tok)',
          lane: 'browser_ai',
          executor: 'callback',
          callbackName: 'shadiao_build_assets',
          artifactChecks: [`${rel}/casting_deck.json`],
          milestoneKey: 'assets',
          pauseAfter: !auto.assets,
          reviewKind: 'assets',
          pauseHint:
            '🎭 Mốc 3 xong: Đã chuẩn bị xong Nhân vật & Bối cảnh! Bấm vào bước này để duyệt/thay thế/vẽ lại từng Nhân vật, Bối cảnh & từng Cảnh.',
          retryable: true,
        }),
        makeStep({
          id: 'shadiao_stills',
          label: '4. Stills QA 0-Token + Vision QA (0 AGY tok)',
          lane: 'render_visual',
          executor: 'callback',
          callbackName: 'shadiao_stills_and_qa',
          artifactChecks: [`${rel}/stills_qa.jpg`, `${rel}/qa_metrics.json`],
          milestoneKey: 'stills',
          pauseAfter: !auto.stills,
          reviewKind: 'stills',
          pauseHint:
            '👀 Mốc 4 xong: Đã chụp Stills QA & kiểm định kỹ thuật! Mở xem lưới ảnh rồi bấm "✅ Duyệt & Render MP4".',
          retryable: true,
        }),
      ];
      if (autoRender) {
        steps.push(buildSingleActionStep(req.episodeId, 'render', engine));
        steps.push(
          makeStep({
            id: 'master',
            label: '6. Master -14 LUFS & Cập nhật STUDIO_MEMORY (0 tok)',
            lane: 'render_visual',
            executor: 'callback',
            callbackName: 'master_and_memory',
            artifactChecks: [`${rel}/final.mp4`],
          }),
        );
      }
      return steps;
    }

    case 'create_antigravity': {
      // Zero-token watcher for a fresh Antigravity conversation (1 Video = 1 Fresh Chat)
      const rel = `workspace/output/${req.episodeId}`;
      return [
        makeStep({
          id: 'ag_script',
          label: 'Antigravity: Kịch bản (Phiên mới)',
          lane: 'external_chat',
          executor: 'external_watch',
          artifactChecks: [`${rel}/script.json`],
        }),
        makeStep({
          id: 'ag_audio',
          label: 'Audio Gate & Timeline',
          lane: 'external_chat',
          executor: 'external_watch',
          artifactChecks: [`${rel}/timeline.json`, `${rel}/audio_mastered.mp3`],
        }),
        makeStep({
          id: 'ag_stills',
          label: 'Stills QA',
          lane: 'external_chat',
          executor: 'external_watch',
          artifactChecks: [`${rel}/stills_qa.jpg`],
        }),
        makeStep({
          id: 'ag_render',
          label: 'Render Video Raw',
          lane: 'external_chat',
          executor: 'external_watch',
          artifactChecks: [`${rel}/video_raw.mp4`],
        }),
        makeStep({
          id: 'ag_master',
          label: 'Xuất bản final.mp4',
          lane: 'external_chat',
          executor: 'external_watch',
          artifactChecks: [`${rel}/final.mp4`],
        }),
      ];
    }

    case 'dub_extract': {
      const dubDir = req.projectDir || `workspace/dub/${req.episodeId}`;
      return [
        makeStep({
          id: 'dub_extract',
          label: 'Tách nhạc & nhận diện thoại (Demucs + Whisper)',
          lane: 'heavy_ml',
          executor: 'callback',
          callbackName: 'dub_extract',
          artifactChecks: [`${dubDir}/dub_project.json`],
          retryable: false,
        }),
      ];
    }

    case 'dub_render': {
      const projPath = String(payload.projPath ?? resolve(ROOT, req.projectDir || `workspace/dub/${req.episodeId}`, 'dub_project.json'));
      const args = ['run', 'dub:render', '--', '--project', projPath];
      if (payload.newVersion) args.push('--new-version');
      if (typeof payload.outFile === 'string' && payload.outFile.trim()) {
        args.push('--out-file', payload.outFile.trim());
      }
      return [
        makeStep({
          id: 'dub_render',
          label: payload.newVersion ? 'Lồng tiếng & Đốt phụ đề (Bản mới)' : 'Lồng tiếng & Đốt phụ đề',
          lane: 'render_visual',
          executor: 'cli',
          npmArgs: args,
          resumeArgs: ['--resume'],
          retryable: false,
        }),
      ];
    }

    case 'recap_extract': {
      const recapDir = req.projectDir || `workspace/recap/${req.episodeId}`;
      return [
        makeStep({
          id: 'recap_extract',
          label: 'Phân tích phim (Demucs + Whisper + OCR + Contact Sheet)',
          lane: 'heavy_ml',
          executor: 'callback',
          callbackName: 'recap_extract',
          artifactChecks: [`${recapDir}/timeline_fusion.json`, `${recapDir}/recap_project.json`],
          retryable: false,
        }),
      ];
    }

    case 'recap_render': {
      const projPath = String(payload.projPath ?? resolve(ROOT, req.projectDir || `workspace/recap/${req.episodeId}`, 'recap_project.json'));
      const args = ['run', 'recap:render', '--', '--project', projPath];
      if (payload.newVersion) args.push('--new-version');
      if (typeof payload.outFile === 'string' && payload.outFile.trim()) {
        args.push('--out-file', payload.outFile.trim());
      }
      return [
        makeStep({
          id: 'recap_render',
          label: payload.newVersion ? 'Render Review Phim (Bản mới)' : 'Render Video Review & Tóm tắt Phim',
          lane: 'render_visual',
          executor: 'cli',
          npmArgs: args,
          resumeArgs: ['--resume'],
          retryable: false,
        }),
      ];
    }

    case 'ai_flow': {
      const steps: QueueStep[] = [
        makeStep({
          id: 'ai_flow_generate',
          label: 'Google Flow: Sinh Anchors & Video Clips',
          lane: 'browser_ai',
          executor: 'callback',
          callbackName: 'ai_flow',
          retryable: true,
        }),
      ];
      if (payload.autoRenderAfter !== false) {
        steps.push(buildSingleActionStep(req.episodeId, 'render', 'ai-video'));
        steps.push(buildSingleActionStep(req.episodeId, 'master', 'ai-video'));
      }
      return steps;
    }
  }
}

export function areStepArtifactsReady(step: QueueStep): boolean {
  if (!step.artifactChecks || step.artifactChecks.length === 0) return false;
  return step.artifactChecks.every((relOrAbs) => {
    const abs = resolve(ROOT, relOrAbs);
    if (!existsSync(abs)) return false;
    try {
      return statSync(abs).size > 32;
    } catch {
      return false;
    }
  });
}

export function laneLabelVi(lane: ResourceLane): string {
  switch (lane) {
    case 'browser_ai':
      return 'Browser AI (1)';
    case 'heavy_ml':
      return 'ML / Giọng (1)';
    case 'render_visual':
      return 'Render Video';
    case 'io_light':
      return 'Nhẹ / I/O';
    case 'external_chat':
      return 'Antigravity Chat';
  }
}

export function recalcJobProgress(job: QueueJob): void {
  if (!job.steps.length) {
    job.overallPct = job.status === 'done' ? 100 : 0;
    return;
  }
  let sum = 0;
  for (const s of job.steps) {
    if (s.status === 'done' || s.status === 'skipped') sum += 100;
    else if (s.status === 'running' || s.status === 'stopped') sum += Math.max(0, Math.min(99, s.pct));
  }
  job.overallPct = Math.max(0, Math.min(100, Math.round(sum / job.steps.length)));
}
