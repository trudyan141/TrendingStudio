import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import type { Timeline } from '../../postprocess/tts_pipeline.js';
import { inspectEpisodeAnchors } from '../anchors.js';
import { DEFAULT_AI_CACHE_DIR, probeVideoMeta, storeCachedClip } from '../cache.js';
import { estimateEpisodeCost, type EpisodeCostEstimate, type ShotCostEstimate } from '../cost.js';
import { GOOGLE_FLOW_URL, type AiContinuityMode } from '../schema.js';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

function flowTierLabel(model: string): string {
  const m = model.toLowerCase();
  if (m.includes('quality')) return 'Veo 3.1 Quality (100 credits/clip)';
  if (m.includes('lite')) return 'Veo 3.1 Lite (10 credits/clip)';
  return 'Veo 3.1 Fast (20 credits Pro / 10 credits Ultra)';
}

function flowModeLabel(shot: ShotCostEstimate, sceneIndex: number): string {
  const mode: AiContinuityMode = shot.continuityMode;
  switch (mode) {
    case 'ingredients':
      return 'Ingredients to Video (đính kèm tối đa 3 ảnh neo @Asset)';
    case 'chain_last_frame':
      return sceneIndex > 0
        ? `Frames to Video (Start Frame = khung cuối Cảnh ${sceneIndex})`
        : 'Frames to Video (Start Frame)';
    case 'first_last_frame':
      return 'Frames to Video (Start Frame + End Frame)';
    case 'extend':
      return 'Scene Builder → Extend / Jump To (nối tiếp từ cảnh trước)';
    case 'independent':
      return 'Text to Video (cảnh độc lập)';
  }
}

export function exportGoogleFlowPack(
  timeline: Timeline,
  estimate: EpisodeCostEstimate,
  episodeDir: string
): { packJsonPath: string; promptsMdPath: string } {
  mkdirSync(episodeDir, { recursive: true });
  mkdirSync(join(episodeDir, 'clips'), { recursive: true });

  const anchorInfo = inspectEpisodeAnchors(timeline, episodeDir);
  if (
    anchorInfo.totalAnchors > 0 ||
    anchorInfo.chainFrames.length > 0 ||
    estimate.shots.some((s) => s.continuityMode !== 'independent')
  ) {
    mkdirSync(join(episodeDir, 'anchors'), { recursive: true });
  }

  const packJsonPath = join(episodeDir, 'flow_pack.json');
  const promptsMdPath = join(episodeDir, 'flow_prompts.md');

  const pack = {
    title: timeline.title,
    flowUrl: GOOGLE_FLOW_URL,
    aspectRatio: estimate.aspectRatio,
    recommendedFlowSettings: {
      aspectRatio: estimate.aspectRatio === '9:16' ? 'Portrait (9:16)' : estimate.aspectRatio,
      tier: flowTierLabel(estimate.model),
      plan: estimate.flowPlan,
      note: 'Tắt tiếng/nhạc trong Flow hoặc giữ nguyên cũng được — pipeline tự ghép giọng VieNeu + BGM -14 LUFS.',
    },
    continuitySummary: estimate.continuitySummary,
    anchors: anchorInfo.anchors.map((a) => ({
      id: a.id,
      type: a.type,
      name: a.name,
      tag: a.tag,
      description: a.description,
      imagePrompt: a.imagePrompt,
      expectedImageFile: a.relPath,
      status: a.exists ? 'ready' : 'needs_generation',
    })),
    chainFrames: anchorInfo.chainFrames.map((c) => ({
      sceneId: c.sceneId,
      fromSceneId: c.fromSceneId,
      expectedFrameFile: c.relPath,
      status: c.exists ? 'ready' : c.sourceClipReady ? 'ready_to_extract' : 'waiting_prev_clip',
    })),
    totalShots: estimate.totalShots,
    readyShots: estimate.readyShots,
    missingShots: estimate.missingShots,
    estimatedRemainingCredits: estimate.estimatedFlowCredits,
    totalFullEpisodeCredits: estimate.totalFullEpisodeFlowCredits,
    shots: estimate.shots.map((s, idx) => {
      const padded = String(s.sceneId).padStart(2, '0');
      const attachFiles: string[] = [];
      if (s.continuityMode === 'ingredients') {
        attachFiles.push(...s.expectedReferenceRelPaths);
      } else if (s.continuityMode === 'chain_last_frame') {
        if (s.expectedFirstFrameRelPath) attachFiles.push(s.expectedFirstFrameRelPath);
      } else if (s.continuityMode === 'first_last_frame') {
        if (s.expectedFirstFrameRelPath) attachFiles.push(s.expectedFirstFrameRelPath);
        if (s.expectedLastFrameRelPath) attachFiles.push(s.expectedLastFrameRelPath);
      }
      return {
        sceneId: s.sceneId,
        beat: s.beat,
        targetDurationSec: s.sceneDurationSec,
        expectedClipFile: `clips/scene_${padded}.mp4`,
        status: s.status,
        continuityMode: s.continuityMode,
        flowModeLabel: flowModeLabel(s, idx),
        anchorTags: s.anchorTags,
        attachFiles,
        expectedFirstFrame: s.expectedFirstFrameRelPath ?? null,
        expectedLastFrame: s.expectedLastFrameRelPath ?? null,
        flowCredits: s.flowCredits,
        prompt: s.fullPrompt,
        negativePrompt: s.negativePrompt,
        narration: s.narration,
      };
    }),
  };

  writeFileSync(packJsonPath, JSON.stringify(pack, null, 2));

  const lines: string[] = [
    `# Google Flow Prompt Pack — ${timeline.title}`,
    '',
    `- **Link Google Flow:** ${GOOGLE_FLOW_URL}`,
    `- **Tỉ lệ khung hình:** \`${estimate.aspectRatio}\` (${estimate.aspectRatio === '9:16' ? 'Portrait / Dọc Shorts' : estimate.aspectRatio})`,
    `- **Model gợi ý:** ${flowTierLabel(estimate.model)}`,
    `- **Ước tính credit còn lại:** **${estimate.estimatedFlowCredits} credits** (${estimate.missingShots}/${estimate.totalShots} cảnh chưa có clip)`,
    '',
    '## Hướng dẫn nhanh (hoặc dùng Studio UI Tab 3 để 1-click Copy & Import)',
    '1. Mở Google Flow (`labs.google/fx/tools/flow`) → tạo Project mới → chọn **Portrait 9:16**.',
    '2. Nếu có **Bước 0 (Master Anchors)** bên dưới: tạo trước 1–3 ảnh neo ở chế độ **Image (Nano Banana 2)**, lưu về `anchors/<id>.png` và ghim vào Flow Library để dùng `@Tag` trong **Ingredients to Video**.',
    '3. Với các cảnh `chain_last_frame`: sau khi xong Cảnh trước, bấm **Trích khung cuối (Chain)** trong Studio UI Tab 3 (hoặc `npm run ai:anchors -- --extract-chain`) để lấy `anchors/chain_from_scene_XX.jpg` làm Start Frame cho **Frames to Video**.',
    '4. Copy từng prompt tiếng Anh bên dưới, bấm Generate rồi tải MP4 về `~/Downloads`, sau đó gán vào Studio UI Tab 3 và bấm **Render MP4**.',
    '',
  ];

  if (pack.anchors.length > 0) {
    lines.push('## Bước 0 — Tạo Ảnh Neo Đồng Nhất (Master Anchors · Image / Nano Banana 2 · 9:16)');
    lines.push('');
    for (const a of pack.anchors) {
      const st = a.status === 'ready' ? 'ĐÃ CÓ ẢNH' : 'CHỜ TẠO ẢNH';
      lines.push(`- **${a.tag}** (${a.type}) [${st}] → File: \`${a.expectedImageFile}\``);
      if (a.description) lines.push(`  - Mô tả khóa cứng: ${a.description}`);
      lines.push('  - Prompt tạo ảnh gốc:');
      lines.push('```text');
      lines.push(a.imagePrompt || `${a.description}, vertical 9:16 reference sheet, clean lighting, no text`);
      lines.push('```');
    }
    lines.push('');
  }

  for (const s of pack.shots) {
    const statusLabel = s.status === 'needs_generation' ? 'CHỜ CLIP' : `ĐÃ CÓ (${s.status})`;
    lines.push(`### Cảnh ${s.sceneId} — ${s.beat} (${s.targetDurationSec.toFixed(1)}s) [${statusLabel}]`);
    lines.push(`- **Chế độ Google Flow:** ${s.flowModeLabel}`);
    if (s.anchorTags.length > 0 || s.attachFiles.length > 0) {
      const tags = s.anchorTags.length ? s.anchorTags.join(', ') : '—';
      const files = s.attachFiles.length ? s.attachFiles.map((f) => `\`${f}\``).join(', ') : '—';
      lines.push(`- **Ảnh/Asset cần đính kèm:** ${tags} (${files})`);
    }
    lines.push(`- **File đích:** \`${s.expectedClipFile}\``);
    lines.push(`- **Lời thoại tham chiếu:** ${s.narration}`);
    lines.push('- **Prompt dán vào Google Flow:**');
    lines.push('```text');
    lines.push(s.prompt || '(Chưa có aiShot.prompt)');
    lines.push('```');
    lines.push('');
  }

  writeFileSync(promptsMdPath, lines.join('\n'));
  return { packJsonPath, promptsMdPath };
}

export function importFlowClip(opts: {
  episodeDir: string;
  sceneId: number;
  sourcePath: string;
  timeline?: Timeline;
  cacheDir?: string;
}): { clipPath: string; cacheKey: string | null; meta: { durationSec: number; width: number; height: number; fps: number } } {
  const { episodeDir, sceneId, sourcePath, timeline, cacheDir = DEFAULT_AI_CACHE_DIR } = opts;
  const meta = probeVideoMeta(sourcePath);
  if (!meta.ok) {
    throw new Error(`File video không hợp lệ (${basename(sourcePath)}): ${meta.error ?? 'corrupt video'}`);
  }

  const clipsDir = join(episodeDir, 'clips');
  mkdirSync(clipsDir, { recursive: true });
  const destPath = join(clipsDir, `scene_${String(sceneId).padStart(2, '0')}.mp4`);

  if (extname(sourcePath).toLowerCase() === '.mp4') {
    copyFileSync(sourcePath, destPath);
  } else {
    execFileSync(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      sourcePath,
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p',
      '-an',
      destPath,
    ]);
  }

  let cacheKey: string | null = null;
  if (timeline) {
    const est = estimateEpisodeCost(timeline, episodeDir, undefined, cacheDir);
    const shot = est.shots.find((s) => s.sceneId === sceneId);
    if (shot) {
      cacheKey = shot.cacheKey;
      storeCachedClip(
        shot.cacheKey,
        destPath,
        {
          provider: 'google-flow',
          model: est.model,
          sceneId,
          importedFrom: basename(sourcePath),
          durationSec: meta.durationSec,
          width: meta.width,
          height: meta.height,
        },
        cacheDir
      );
    }
  }

  return {
    clipPath: destPath,
    cacheKey,
    meta: {
      durationSec: meta.durationSec,
      width: meta.width,
      height: meta.height,
      fps: meta.fps,
    },
  };
}

export function listRecentDownloads(limit = 12): Array<{ filename: string; sizeMb: number; mtimeMs: number }> {
  const downloadsDir = resolve(homedir(), 'Downloads');
  if (!existsSync(downloadsDir)) return [];
  try {
    const entries = readdirSync(downloadsDir)
      .filter((name) => /\.(mp4|mov|webm)$/i.test(name) && !name.startsWith('.'))
      .map((name) => {
        const st = statSync(join(downloadsDir, name));
        return {
          filename: name,
          sizeMb: Number((st.size / (1024 * 1024)).toFixed(2)),
          mtimeMs: st.mtimeMs,
        };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);
    return entries.slice(0, Math.max(1, limit));
  } catch {
    return [];
  }
}
