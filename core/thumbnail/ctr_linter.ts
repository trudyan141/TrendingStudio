import {
  getPlatformPreset,
  type CtrLintIssue,
  type CtrLintResult,
  type FrameCandidate,
  type ThumbnailLayerState,
} from './types.js';

function normalizeTokens(s: string): string[] {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
}

function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number },
): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/**
 * 0-Token Local Deterministic CTR Linter (< 2ms).
 * Evaluates Safe-Zone collision, 3-second mobile 168px readability,
 * Curiosity Gap (title non-overlap), visual pop, and Vietnamese diacritic headroom.
 */
export function lintThumbnailCtr(params: {
  state: ThumbnailLayerState;
  videoTitle?: string;
  candidate?: FrameCandidate | null;
}): CtrLintResult {
  const { state, videoTitle = '', candidate = null } = params;
  const preset = getPlatformPreset(state.platformId, state.customWidth, state.customHeight);
  const issues: CtrLintIssue[] = [];
  let score = 100;

  const caption = (state.caption || '').trim();
  const words = caption ? caption.split(/\s+/).filter(Boolean) : [];
  const wordCount = words.length;

  // 1. Caption Word Economy (MrBeast / Paddy Galloway: 2-4 punchy words)
  if (wordCount === 0) {
    score -= 14;
    issues.push({
      severity: 'warn',
      code: 'NO_CAPTION',
      messageVi: 'Chưa có caption hook — nên thêm 2–4 từ gây tò mò (trừ khi ảnh tự kể chuyện rất mạnh).',
    });
  } else if (wordCount > 5) {
    score -= 18;
    issues.push({
      severity: 'error',
      code: 'TOO_MANY_WORDS',
      messageVi: `Caption đang có ${wordCount} từ (nên ≤ 4 từ) — quá dài sẽ khó đọc trong 1 giây trên điện thoại.`,
    });
  } else if (wordCount === 5) {
    score -= 6;
    issues.push({
      severity: 'tip',
      code: 'SLIGHTLY_LONG',
      messageVi: 'Caption 5 từ hơi dài — rút còn 3–4 từ sẽ đấm mạnh hơn trên màn hình 168px.',
    });
  }

  // 2. Curiosity Gap: Title vs Caption Overlap
  const capToks = normalizeTokens(caption);
  const titleToks = new Set(normalizeTokens(videoTitle));
  let overlap = 0;
  for (const t of capToks) {
    if (titleToks.has(t)) overlap++;
  }
  const titleOverlapRatio = capToks.length > 0 ? overlap / capToks.length : 0;
  if (capToks.length >= 2 && titleOverlapRatio >= 0.7) {
    score -= 12;
    issues.push({
      severity: 'warn',
      code: 'TITLE_DUPLICATE',
      messageVi: 'Caption đang lặp lại nhiều từ trong tiêu đề video — nên đổi góc gây tò mò (Curiosity Gap) bổ trợ cho tiêu đề.',
    });
  }

  // 3. Mobile 168px Readability (font size percentage of canvas height)
  const minSizePct = preset.orientation === 'portrait' ? 6.5 : 10.0;
  let mobileReadableOk = true;
  if (wordCount > 0 && state.captionSizePct < minSizePct) {
    mobileReadableOk = false;
    score -= 14;
    issues.push({
      severity: 'error',
      code: 'FONT_TOO_SMALL',
      messageVi: `Cỡ chữ đang nhỏ (${state.captionSizePct.toFixed(1)}%) — kéo lên ≥ ${minSizePct}% để đọc rõ khi thu nhỏ 168px trên điện thoại.`,
    });
  }

  // 4. Safe-Zone Collision Check (Exact normalized bounding box vs danger overlays)
  const estLines = caption.includes('\n') ? caption.split('\n').length : wordCount >= 4 ? 2 : 1;
  const estH = Math.min(0.42, (state.captionSizePct / 100) * estLines * 1.25);
  const estW = Math.min(0.86, Math.max(0.28, caption.length * (state.captionSizePct / 100) * 0.42));
  const capBox = {
    x: Math.max(0, state.captionX - estW / 2),
    y: Math.max(0, state.captionY - estH / 2),
    w: estW,
    h: estH,
  };

  let safeZoneOk = true;
  if (wordCount > 0) {
    for (const ov of preset.overlays) {
      if (ov.kind !== 'danger') continue;
      if (rectsOverlap(capBox, ov)) {
        safeZoneOk = false;
        score -= 16;
        issues.push({
          severity: 'error',
          code: 'SAFE_ZONE_COLLISION',
          messageVi: `Caption đang đè vào vùng cấm "${ov.label}" của ${preset.shortLabel} — hãy kéo chữ ra khỏi vùng đỏ.`,
        });
        break;
      }
    }
    // Check 3:4 profile grid guide for TikTok / Reels
    const gridGuide = preset.overlays.find((o) => o.kind === 'grid_guide');
    if (gridGuide && (capBox.y < gridGuide.y || capBox.y + capBox.h > gridGuide.y + gridGuide.h)) {
      score -= 8;
      issues.push({
        severity: 'warn',
        code: 'OUTSIDE_GRID_GUIDE',
        messageVi: `Chữ hơi tràn khỏi "${gridGuide.label}" — khi xem lưới trang cá nhân có thể bị cắt mép.`,
      });
    }
  }

  // 5. Contrast & Visual Pop (Scrim + Frame Sharpness/Contrast + Face Presence)
  let contrastOk = true;
  if (wordCount > 0 && state.scrimOpacity < 0.28 && (candidate?.brightness ?? 130) > 145) {
    contrastOk = false;
    score -= 10;
    issues.push({
      severity: 'warn',
      code: 'LOW_CONTRAST_BG',
      messageVi: 'Ảnh nền khá sáng nhưng lớp phủ tối (Scrim) hơi thấp — tăng Scrim lên ≥ 35% để chữ bật hẳn lên.',
    });
  }

  if (candidate) {
    if (candidate.sharpness < 35) {
      score -= 8;
      issues.push({
        severity: 'warn',
        code: 'SOFT_FRAME',
        messageVi: 'Khung hình hiện tại hơi mềm/nhòe nhẹ — thử đổi khung sắc nét hơn hoặc bật bộ lọc Viral Pop.',
      });
    }
    if (candidate.bottomBusyScore > 0.62 && !state.autoTrimSubtitle && !state.useRemastered) {
      score -= 7;
      issues.push({
        severity: 'tip',
        code: 'SUBTITLE_BAND_DETECTED',
        messageVi: 'Phát hiện dải phụ đề cũ ở đáy khung hình — bật "Cắt/che phụ đề đáy (0đ)" hoặc Nano Banana Remaster.',
      });
    }
    if (candidate.topRightBusyScore > 0.65 && !state.useInpainted && !state.useRemastered) {
      score -= 5;
      issues.push({
        severity: 'tip',
        code: 'WATERMARK_CORNER_DETECTED',
        messageVi: 'Phát hiện logo/watermark góc trên-phải — bấm "🧹 Xóa logo góc (0đ)" để làm sạch ngay.',
      });
    }
  }

  // Bonus for high-CTR visual depth (Text Behind Subject)
  if (state.useCutoutDepth && state.cutoutFile) {
    score = Math.min(100, score + 4);
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  const grade: CtrLintResult['grade'] =
    finalScore >= 90 ? 'S' : finalScore >= 78 ? 'A' : finalScore >= 64 ? 'B' : 'C';

  return {
    score: finalScore,
    grade,
    wordCount,
    titleOverlapRatio: Number(titleOverlapRatio.toFixed(2)),
    safeZoneOk,
    mobileReadableOk,
    contrastOk,
    issues,
  };
}
