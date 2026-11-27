import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import type { Timeline } from '../postprocess/tts_pipeline.js';
import { probeVideoMeta } from './cache.js';
import type { EpisodeCostEstimate, ShotCostEstimate } from './cost.js';

function findChrome(): string {
  return existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge';
}

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;

export interface AiQaIssue {
  shot: number;
  type: string;
  detail: string;
}

const VIETNAMESE_DIACRITICS_RE =
  /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;
const TEXT_IN_PROMPT_RE = /\b(subtitles|caption text|text overlay|with title text|on-screen text)\b/i;

function escHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function continuityBadgeText(shot: ShotCostEstimate): string {
  switch (shot.continuityMode) {
    case 'ingredients':
      return shot.anchorTags.length ? `Ingredients: ${shot.anchorTags.join(' ')}` : 'Ingredients';
    case 'chain_last_frame':
      return shot.expectedFirstFrameRelPath ? `Chain (${shot.expectedFirstFrameRelPath})` : 'Chain Last Frame';
    case 'first_last_frame':
      return 'Start + End Frame';
    case 'extend':
      return 'Scene Builder Extend';
    case 'independent':
      return 'Independent T2V';
  }
}

function buildStoryboardCardHtml(shot: ShotCostEstimate, estimate: EpisodeCostEstimate): string {
  const statusBadge =
    estimate.provider === 'google-flow'
      ? `CHỜ CLIP GOOGLE FLOW (${shot.flowCredits} credits)`
      : estimate.provider === 'mock'
        ? 'CHỜ TẠO MOCK CLIP'
        : `CHỜ API ($${shot.usdCost.toFixed(2)})`;
  const contBadge = continuityBadgeText(shot);

  return `<!DOCTYPE html><html lang="vi"><head><meta charset="utf-8"><style>
    *{box-sizing:border-box;margin:0;padding:0}
    body{width:360px;height:640px;background:linear-gradient(165deg,#0d131f 0%,#151d2e 55%,#1b1526 100%);
      color:#eef2f8;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
      padding:20px;display:flex;flex-direction:column;justify-content:space-between;border:2px solid #2b354b}
    .top{display:flex;justify-content:space-between;align-items:center;gap:8px}
    .scene{background:#f09436;color:#1a1206;font-weight:800;font-size:13px;padding:5px 10px;border-radius:999px}
    .dur{font-size:12px;color:#9eb0c9;font-weight:700}
    .badges{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
    .status{display:inline-block;background:rgba(240,148,54,0.14);border:1px solid #f09436;color:#ffd099;
      font-size:11px;font-weight:700;padding:4px 8px;border-radius:6px}
    .cont{display:inline-block;background:rgba(52,211,153,0.14);border:1px solid #34d399;color:#a7f3d0;
      font-size:11px;font-weight:700;padding:4px 8px;border-radius:6px}
    .beat{font-size:16px;font-weight:800;color:#ffffff;margin-top:10px}
    .box{background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.12);border-radius:10px;padding:11px;margin-top:10px}
    .lbl{font-size:10px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:#8fa3bf;margin-bottom:5px}
    .prompt{font-size:12px;line-height:1.45;color:#dbe4f2;display:-webkit-box;-webkit-line-clamp:8;-webkit-box-orient:vertical;overflow:hidden}
    .nar{font-size:12px;line-height:1.4;color:#a5f3fc;display:-webkit-box;-webkit-line-clamp:4;-webkit-box-orient:vertical;overflow:hidden}
    .foot{font-size:11px;color:#8fa3bf;border-top:1px solid rgba(255,255,255,0.12);padding-top:8px;display:flex;justify-content:space-between}
  </style></head><body>
    <div>
      <div class="top">
        <span class="scene">CẢNH ${String(shot.sceneId).padStart(2, '0')}</span>
        <span class="dur">${shot.sceneDurationSec.toFixed(1)}s · ${estimate.aspectRatio}</span>
      </div>
      <div class="badges">
        <span class="status">${escHtml(statusBadge)}</span>
        <span class="cont">${escHtml(contBadge)}</span>
      </div>
      <div class="beat">${escHtml(shot.beat)}</div>
      <div class="box">
        <div class="lbl">Prompt AI (${escHtml(estimate.provider)})</div>
        <div class="prompt">${escHtml(shot.fullPrompt || 'Thiếu aiShot.prompt')}</div>
      </div>
      <div class="box">
        <div class="lbl">Lời thoại tiếng Việt</div>
        <div class="nar">${escHtml(shot.narration)}</div>
      </div>
    </div>
    <div class="foot">
      <span>clips/scene_${String(shot.sceneId).padStart(2, '0')}.mp4</span>
      <span>${escHtml(estimate.stylePreset)}</span>
    </div>
  </body></html>`;
}

export async function renderAiStoryboard(
  timeline: Timeline,
  estimate: EpisodeCostEstimate,
  episodeDir: string
): Promise<{ stillsQaPath: string; qaMetricsPath: string; issueCount: number; count: number }> {
  const stillsDir = resolve(episodeDir, 'stills');
  rmSync(stillsDir, { recursive: true, force: true });
  mkdirSync(stillsDir, { recursive: true });

  const issues: AiQaIssue[] = [];
  const continuityWarnings: AiQaIssue[] = [];
  const orderedFiles: string[] = [];

  const needsBrowser = estimate.shots.some((s) => !s.resolvedClipPath);
  const chromePath = needsBrowser ? findChrome() : '';
  const browser = needsBrowser
    ? await chromium.launch({
        executablePath: chromePath,
        headless: true,
        args: ['--no-sandbox', '--disable-dev-shm-usage'],
      })
    : null;
  const page = browser
    ? await browser.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 })
    : null;

  try {
    for (const shot of estimate.shots) {
      const scene = timeline.scenes.find((s) => s.id === shot.sceneId);
      const rawPrompt = scene?.aiShot?.prompt?.trim() ?? '';

      if (!rawPrompt) {
        issues.push({
          shot: shot.sceneId,
          type: 'MISSING_PROMPT',
          detail: `Shot ${shot.sceneId} lacks aiShot.prompt`,
        });
      } else {
        if (rawPrompt.length < 15) {
          issues.push({
            shot: shot.sceneId,
            type: 'SHORT_PROMPT',
            detail: `Shot ${shot.sceneId} aiShot.prompt is too short (${rawPrompt.length} chars)`,
          });
        }
        if (VIETNAMESE_DIACRITICS_RE.test(rawPrompt)) {
          issues.push({
            shot: shot.sceneId,
            type: 'NON_ENGLISH_PROMPT',
            detail: `Shot ${shot.sceneId} aiShot.prompt contains Vietnamese diacritics — use English for best AI video quality`,
          });
        }
        if (TEXT_IN_PROMPT_RE.test(rawPrompt)) {
          issues.push({
            shot: shot.sceneId,
            type: 'TEXT_IN_AI_PROMPT',
            detail: `Shot ${shot.sceneId} asks AI generator to render text/subtitles (pipeline adds ASS subtitles cleanly)`,
          });
        }
      }

      const rawRefCount =
        (scene?.aiShot?.referenceIds?.length ?? 0) + (scene?.aiShot?.referenceImages?.length ?? 0);
      if (rawRefCount > 3) {
        issues.push({
          shot: shot.sceneId,
          type: 'TOO_MANY_REFERENCE_IMAGES',
          detail: `Shot ${shot.sceneId} declares ${rawRefCount} reference assets (Veo 3.1 supports max 3)`,
        });
      }

      if (!shot.resolvedClipPath) {
        const missingRefs = shot.expectedReferenceRelPaths.filter(
          (rel) => !existsSync(resolve(episodeDir, rel))
        );
        if (missingRefs.length > 0) {
          continuityWarnings.push({
            shot: shot.sceneId,
            type: 'ANCHOR_IMAGE_PENDING',
            detail: `Anchor image(s) not yet created: ${missingRefs.join(', ')}`,
          });
        }
        if (shot.expectedFirstFrameRelPath && !shot.firstFramePath) {
          continuityWarnings.push({
            shot: shot.sceneId,
            type: 'FIRST_FRAME_PENDING',
            detail: `Start frame not yet extracted/created: ${shot.expectedFirstFrameRelPath}`,
          });
        }
      }

      if (shot.resolvedClipPath) {
        const meta = probeVideoMeta(shot.resolvedClipPath);
        if (!meta.ok) {
          issues.push({
            shot: shot.sceneId,
            type: 'CLIP_UNREADABLE',
            detail: `Clip ${shot.resolvedClipPath} invalid: ${meta.error}`,
          });
        } else {
          if (meta.durationSec < shot.sceneDurationSec * 0.5) {
            issues.push({
              shot: shot.sceneId,
              type: 'CLIP_TOO_SHORT',
              detail: `Clip duration ${meta.durationSec}s < half of scene duration ${shot.sceneDurationSec}s`,
            });
          }
          if (estimate.aspectRatio === '9:16' && meta.width > meta.height) {
            issues.push({
              shot: shot.sceneId,
              type: 'CLIP_LANDSCAPE_WARNING',
              detail: `Clip is landscape (${meta.width}x${meta.height}); will be center-cropped to 9:16`,
            });
          }

          for (const [suffix, ratio] of [
            ['_01_start', 0.25],
            ['_02_end', 0.75],
          ] as const) {
            const ts = Math.max(0.05, Math.min(meta.durationSec - 0.08, meta.durationSec * ratio));
            const outJpg = join(
              stillsDir,
              `scene_${String(shot.sceneId).padStart(2, '0')}${suffix}_${shot.beat}.jpg`
            );
            execFileSync(ffmpegPath, [
              '-hide_banner',
              '-loglevel',
              'error',
              '-y',
              '-ss',
              ts.toFixed(3),
              '-i',
              shot.resolvedClipPath,
              '-frames:v',
              '1',
              '-vf',
              'scale=360:640:force_original_aspect_ratio=increase,crop=360:640',
              '-q:v',
              '3',
              outJpg,
            ]);
            orderedFiles.push(outJpg);
          }
          continue;
        }
      }

      if (page) {
        await page.setContent(buildStoryboardCardHtml(shot, estimate), { waitUntil: 'load' });
        const outJpg = join(
          stillsDir,
          `scene_${String(shot.sceneId).padStart(2, '0')}_01_card_${shot.beat}.jpg`
        );
        await page.screenshot({ path: outJpg, type: 'jpeg', quality: 90 });
        orderedFiles.push(outJpg);
      }
    }
  } finally {
    if (browser) await browser.close();
  }

  const qaMetricsPath = resolve(episodeDir, 'qa_metrics.json');
  writeFileSync(
    qaMetricsPath,
    JSON.stringify(
      {
        ok: issues.length === 0,
        engine: 'ai-video',
        provider: estimate.provider,
        totalShots: estimate.totalShots,
        clipsReady: estimate.readyShots,
        clipsMissing: estimate.missingShots,
        anchorsTotal: estimate.anchorsTotal,
        anchorsReady: estimate.anchorsReady,
        continuitySummary: estimate.continuitySummary,
        continuityWarnings,
        recommendedMaxRounds: estimate.totalShots >= 9 ? 3 : 2,
        issueCount: issues.length,
        issues,
      },
      null,
      2
    )
  );

  const cols = orderedFiles.length <= 6 ? Math.max(1, orderedFiles.length) : 3;
  const rows = Math.ceil(orderedFiles.length / cols);
  const stillsQaPath = resolve(episodeDir, 'stills_qa.jpg');
  const listFile = join(stillsDir, '.concat_list.txt');
  writeFileSync(listFile, orderedFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'));

  await new Promise<void>((res, rej) => {
    const ff = spawn(ffmpegPath, [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listFile,
      '-vf',
      `scale=360:-1,tile=${cols}x${rows}`,
      '-frames:v',
      '1',
      '-q:v',
      '3',
      stillsQaPath,
    ]);
    ff.on('close', (code) => (code === 0 ? res() : rej(new Error(`stills_qa tile failed (${code})`))));
  });
  rmSync(listFile, { force: true });

  return {
    stillsQaPath,
    qaMetricsPath,
    issueCount: issues.length,
    count: orderedFiles.length,
  };
}
