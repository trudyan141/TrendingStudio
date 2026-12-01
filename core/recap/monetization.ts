import type { MonetizationAssessment, PlatformStatus, RecapConfig, RecapStyle } from './types.js';

export const STYLE_DEFAULTS: Record<RecapStyle, { commentaryRatio: number; labelVi: string; labelEn: string }> = {
  story_recap: { commentaryRatio: 25, labelVi: '🎬 Tóm tắt Kịch tính', labelEn: '🎬 Dramatic Recap' },
  review_critique: { commentaryRatio: 65, labelVi: '⭐ Review & Chấm điểm', labelEn: '⭐ Review & Rating' },
  funny_roast: { commentaryRatio: 60, labelVi: '😂 Hài hước / Châm biếm', labelEn: '😂 Witty / Roast' },
  deep_analysis: { commentaryRatio: 75, labelVi: '🧠 Phân tích Ẩn ý', labelEn: '🧠 Deep Analysis' },
};

export function targetWordBudget(targetDurationSec: number, lang: 'vi' | 'en', audioOwnership: boolean): {
  words: number;
  wpm: number;
  narrationSec: number;
} {
  const wpm = lang === 'en' ? 160 : 175;
  // When Audio Ownership is ON, ~18% of runtime goes to original dialogue/action beats
  const narrationRatio = audioOwnership ? 0.82 : 0.96;
  const narrationSec = Math.max(15, targetDurationSec * narrationRatio);
  const words = Math.max(45, Math.round((narrationSec / 60) * wpm));
  return { words, wpm, narrationSec: Math.round(narrationSec) };
}

export function evaluateRecapMonetization(cfg: RecapConfig): MonetizationAssessment {
  const ratio = Math.max(0, Math.min(100, Number(cfg.commentaryRatio) || 0));
  const dur = Math.max(15, Number(cfg.targetDurationSec) || 60);
  const maxClip = Math.max(1.5, Number(cfg.maxContinuousClipSec) || 4.0);
  const cleanMusic = Boolean(cfg.removeOriginalMusic);
  const aliasOn = Boolean(cfg.aliasCharacters);
  const subTransform = cfg.subMode !== 'none';

  // --- 1. YouTube YPP ---
  let ytScore = 0;
  const ytVi: string[] = [];
  const ytEn: string[] = [];

  if (ratio >= 55) {
    ytScore += 42;
    ytVi.push(`Tỉ lệ bình luận ${ratio}% (Transformative cao — mạnh về Fair Use)`);
    ytEn.push(`Commentary ratio ${ratio}% (strong transformative Fair Use value)`);
  } else if (ratio >= 35) {
    ytScore += 24;
    ytVi.push(`Tỉ lệ bình luận ${ratio}% (trung bình — nên đẩy >= 55% để an toàn YPP hơn)`);
    ytEn.push(`Commentary ratio ${ratio}% (moderate — raise to >= 55% for safer YPP)`);
  } else {
    ytScore += 6;
    ytVi.push(`Tỉ lệ bình luận chỉ ${ratio}% — thiên về kể lại thuần túy, dễ bị YouTube gắn Reused Content`);
    ytEn.push(`Commentary ratio only ${ratio}% — pure plot retelling risks Reused Content`);
  }

  if (cleanMusic) {
    ytScore += 24;
    ytVi.push('Đã bật Demucs xóa nhạc phim gốc + dùng BGM CC0 (tránh Content ID âm thanh)');
    ytEn.push('Demucs strips original soundtrack + CC0 BGM (avoids audio Content ID)');
  } else {
    ytVi.push('Chưa xóa nhạc phim gốc — nguy cơ cao dính Content ID âm thanh');
    ytEn.push('Original film music kept — high audio Content ID risk');
  }

  if (maxClip <= 4.5) {
    ytScore += 20;
    ytVi.push(`Micro-cut <= ${maxClip}s mỗi đoạn (giảm trùng khớp Content ID hình ảnh)`);
    ytEn.push(`Micro-cuts <= ${maxClip}s per clip (reduces visual Content ID match)`);
  } else {
    ytScore += 6;
    ytVi.push(`Đoạn cắt ${maxClip}s khá dài — nên hạ <= 4.5s để hạn chế quét hình`);
    ytEn.push(`Clip length ${maxClip}s is long — lower to <= 4.5s to reduce visual claims`);
  }

  if (aliasOn) {
    ytScore += 8;
    ytVi.push('Đổi/bịa tên nhân vật tự động (giảm trùng từ khóa IP bản quyền)');
    ytEn.push('Auto character aliasing enabled (reduces IP keyword triggers)');
  }
  if (subTransform) {
    ytScore += 6;
  }

  const midRollEligible = dur >= 480;
  if (midRollEligible) {
    ytVi.push('Độ dài >= 8 phút: đủ điều kiện bật quảng cáo giữa video (Mid-roll Ads, RPM cao)');
    ytEn.push('Duration >= 8 min: eligible for Mid-roll Ads (higher RPM)');
  } else if (dur <= 60) {
    ytVi.push('Định dạng Shorts (<= 60s): kéo view/sub nhanh, RPM thấp hơn video dài');
    ytEn.push('Shorts format (<= 60s): fast reach, lower RPM than long-form');
  }

  const ytStatus: PlatformStatus = !cleanMusic || ratio < 25 ? 'red' : ytScore >= 76 ? 'green' : 'yellow';
  const ytLabelVi =
    ytStatus === 'green'
      ? 'Khả năng bật YPP cao (Transformative)'
      : ytStatus === 'yellow'
        ? 'Trung bình — nên tối ưu thêm trước khi bật kiếm tiền'
        : 'Rủi ro cao — dễ bị Reused Content / Content ID';
  const ytLabelEn =
    ytStatus === 'green'
      ? 'High YPP Readiness (Transformative)'
      : ytStatus === 'yellow'
        ? 'Moderate — optimize before monetizing'
        : 'High Risk — Reused Content / Content ID';

  // --- 2. TikTok Creator Rewards ---
  const ttVi: string[] = [];
  const ttEn: string[] = [];
  let ttStatus: PlatformStatus = 'green';
  if (dur < 60) {
    ttStatus = 'yellow';
    ttVi.push(`Video ${dur}s (< 60s): chưa đủ điều kiện Quỹ Sáng Tạo TikTok (chỉ để kéo view/follow)`);
    ttEn.push(`Video ${dur}s (< 60s): under TikTok Creator Rewards 1-min minimum`);
  } else {
    ttVi.push(`Video >= 60s (${Math.round(dur)}s): đạt mốc thời lượng Quỹ Sáng Tạo TikTok`);
    ttEn.push(`Video >= 60s (${Math.round(dur)}s): meets Creator Rewards duration`);
  }
  if (ratio < 30 || maxClip > 5.0 || !cleanMusic) {
    ttStatus = 'red';
    ttVi.push('Dễ bị TikTok gắn nhãn "Nội dung không nguyên bản" (Unoriginal) — cần tăng bình luận & cắt <= 4.5s');
    ttEn.push('High risk of TikTok Unoriginal flag — raise commentary & keep cuts <= 4.5s');
  } else {
    ttVi.push('Có giọng đọc gốc + cắt ngắn + nhạc sạch CC0 (Originality tốt)');
    ttEn.push('Original narration + micro-cuts + CC0 BGM (good originality)');
  }
  if (cfg.aspect !== '9:16') {
    ttVi.push('Gợi ý: chuyển khung hình sang 9:16 để tối ưu hiển thị TikTok');
    ttEn.push('Tip: switch aspect ratio to 9:16 for TikTok feed');
  }

  const ttLabelVi =
    ttStatus === 'green'
      ? 'Đạt chuẩn Quỹ Sáng Tạo (>= 60s)'
      : ttStatus === 'yellow'
        ? 'Kéo view tốt (chưa đủ 60s tính quỹ)'
        : 'Rủi ro bị gắn Unoriginal';
  const ttLabelEn =
    ttStatus === 'green'
      ? 'Creator Rewards Ready (>= 60s)'
      : ttStatus === 'yellow'
        ? 'Good for reach (under 60s rewards min)'
        : 'High Unoriginal Risk';

  // --- 3. Facebook Reels / Watch ---
  const fbVi: string[] = [];
  const fbEn: string[] = [];
  let fbStatus: PlatformStatus = cleanMusic && ratio >= 35 && maxClip <= 5.0 ? 'green' : !cleanMusic ? 'red' : 'yellow';
  if (cleanMusic) {
    fbVi.push('Sạch nhạc bản quyền gốc (Facebook quét nhạc cực gắt)');
    fbEn.push('Clean of original film music (Facebook strictly flags music)');
  } else {
    fbVi.push('Còn nhạc gốc — rất dễ bị tắt tiếng hoặc chặn kiếm tiền trên Facebook');
    fbEn.push('Original music retained — likely muted or demonetized on Facebook');
  }
  if (dur >= 180) {
    fbVi.push('Độ dài >= 3 phút: phù hợp kiếm tiền In-Stream Ads (FB Watch)');
    fbEn.push('Duration >= 3 min: eligible for FB Watch In-Stream Ads');
  } else {
    fbVi.push('Phù hợp Facebook Reels (tăng độ phủ & thưởng Reels)');
    fbEn.push('Great fit for Facebook Reels reach & bonuses');
  }
  if (ratio < 35) {
    fbVi.push('Nên tăng bình luận >= 35% để tránh lỗi "Nội dung ít nguyên bản"');
    fbEn.push('Increase commentary >= 35% to avoid Limited Originality');
  }

  const fbLabelVi =
    fbStatus === 'green'
      ? 'Phù hợp kiếm tiền FB Reels/Watch'
      : fbStatus === 'yellow'
        ? 'Trung bình — cần tăng bình luận'
        : 'Nguy cơ bị tắt tiếng / chặn kiếm tiền';
  const fbLabelEn =
    fbStatus === 'green'
      ? 'Good for FB Reels/Watch monetization'
      : fbStatus === 'yellow'
        ? 'Moderate — add more commentary'
        : 'High mute / demonetization risk';

  const overallTag = ytStatus === 'green' ? 'ypp_safe' : ytStatus === 'yellow' ? 'ypp_caution' : 'no_ypp_recap';

  return {
    youtubeYpp: {
      status: ytStatus,
      labelVi: ytLabelVi,
      labelEn: ytLabelEn,
      reasonsVi: ytVi,
      reasonsEn: ytEn,
      midRollEligible,
    },
    tiktokRewards: {
      status: ttStatus,
      labelVi: ttLabelVi,
      labelEn: ttLabelEn,
      reasonsVi: ttVi,
      reasonsEn: ttEn,
    },
    facebookWatch: {
      status: fbStatus,
      labelVi: fbLabelVi,
      labelEn: fbLabelEn,
      reasonsVi: fbVi,
      reasonsEn: fbEn,
    },
    overallTag,
    score: Math.min(100, ytScore),
  };
}
