import { resolve } from 'node:path';
import type { Timeline } from '../postprocess/tts_pipeline.js';
import { findChrome, launchMotionPage, startMotionServer } from './render.js';
import { MOTION_THEMES, type MotionVisualSpec } from './schema.js';

function buildSyntheticTimeline(theme: string): Timeline {
  const specs: Array<{ id: number; beat: string; visual: MotionVisualSpec; text: string }> = [
    {
      id: 1,
      beat: 'hook',
      visual: {
        template: 'hook_stat',
        kicker: 'CHỈ SỐ NÓNG',
        headline: 'Lạm phát ăn mòn sức mua nhanh gấp đôi bạn nghĩ',
        metric: { from: 0, to: 42, suffix: '%', label: 'Sức mua mất đi sau 10 năm' },
        badge: '+4.2% / năm trung bình',
        series: [100, 94, 88, 81, 75, 67, 58],
        footerNote: 'Giữ tiền mặt đứng yên đồng nghĩa mất giá mỗi ngày.',
      },
      text: 'Sức mua giảm 42% chỉ sau 10 năm.',
    },
    {
      id: 2,
      beat: 'bars',
      visual: {
        template: 'bar_chart',
        kicker: 'SO SÁNH KÊNH ĐẦU TƯ',
        headline: '100 triệu sau 10 năm thành bao nhiêu?',
        unit: 'tr',
        bars: [
          { label: 'Tiền mặt', value: 65 },
          { label: 'Tiết kiệm', value: 162 },
          { label: 'Trái phiếu', value: 215 },
          { label: 'Cổ phiếu', value: 310, highlight: true },
        ],
        benchmark: { value: 100, label: 'Vốn gốc 100tr' },
        footerNote: 'Chênh lệch giữa giữ tiền và đầu tư là gần 5 lần.',
      },
      text: 'Cùng 100 triệu nhưng kết quả khác xa nhau.',
    },
    {
      id: 3,
      beat: 'line',
      visual: {
        template: 'line_chart',
        kicker: 'LÃI KÉP',
        headline: 'Đường cong tăng trưởng theo từng thập kỷ',
        unit: 'tr',
        badge: 'Lãi suất 12%/năm',
        points: [
          { label: 'Năm 0', value: 100, milestone: true, note: '100tr' },
          { label: 'Năm 6', value: 200 },
          { label: 'Năm 12', value: 400, milestone: true, note: '400tr' },
          { label: 'Năm 18', value: 800, milestone: true, note: '800tr' },
        ],
        footerNote: 'Những năm cuối luôn tạo ra phần lớn lợi nhuận.',
      },
      text: 'Đường cong lãi kép bứt tốc mạnh về sau.',
    },
    {
      id: 4,
      beat: 'split',
      visual: {
        template: 'comparison_split',
        kicker: 'HAI LỰA CHỌN',
        headline: 'Bắt đầu tuổi 25 hay đợi tới tuổi 35?',
        left: {
          tag: 'Bắt đầu sớm',
          title: 'Đầu tư từ tuổi 25',
          value: '3.2 Tỷ',
          subtext: 'Góp 3 triệu/tháng trong 10 năm rồi dừng',
          tone: 'positive',
        },
        right: {
          tag: 'Bắt đầu muộn',
          title: 'Đầu tư từ tuổi 35',
          value: '1.9 Tỷ',
          subtext: 'Góp 3 triệu/tháng suốt 25 năm liên tục',
          tone: 'negative',
        },
        delta: 'Đi trước 10 năm lời hơn 1.3 tỷ dù bỏ ít vốn hơn',
      },
      text: 'Thời gian quan trọng hơn số tiền bạn góp.',
    },
    {
      id: 5,
      beat: 'steps',
      visual: {
        template: 'timeline_steps',
        kicker: 'QUY TRÌNH 3 BƯỚC',
        headline: '3 bước khóa chặt dòng tiền cá nhân',
        steps: [
          { stepLabel: 'B1', title: 'Quỹ khẩn cấp 6 tháng', detail: 'Tách riêng vào tài khoản thanh khoản cao' },
          { stepLabel: 'B2', title: 'Tự động trích 20% thu nhập', detail: 'Chuyển ngay đầu tháng trước khi chi tiêu', highlight: true },
          { stepLabel: 'B3', title: 'Tái đầu tư cổ tức đều đặn', detail: 'Không rút lãi non trong 5 năm đầu' },
        ],
        footerNote: 'Kỷ luật tự động thắng mọi cảm xúc thị trường.',
      },
      text: 'Chỉ cần lặp lại đúng 3 bước đơn giản.',
    },
    {
      id: 6,
      beat: 'news',
      visual: {
        template: 'news_card',
        kicker: 'DỮ LIỆU VĨ MÔ',
        headline: 'Vì sao dòng tiền toàn cầu quay lại tài sản thực?',
        source: 'BẢN TIN THỊ TRƯỜNG',
        date: 'Q4 / 2026',
        highlightText: 'Hơn 68% quỹ tổ chức tăng tỷ trọng tài sản tạo dòng tiền ổn định.',
        quote: 'Không ai giàu lên nhờ giữ tiền mất giá qua nhiều chu kỳ.',
        badge: 'Báo cáo dòng vốn mới nhất',
      },
      text: 'Các quỹ lớn đang dịch chuyển sang tài sản sinh lời.',
    },
    {
      id: 7,
      beat: 'donut',
      visual: {
        template: 'pie_donut',
        kicker: 'PHÂN BỔ DANH MỤC',
        headline: 'Tỷ trọng danh mục cân bằng 50/30/20',
        centerValue: '100%',
        centerLabel: 'Thu nhập tháng',
        slices: [
          { label: 'Thiết yếu', value: 50, highlight: true },
          { label: 'Tự do cá nhân', value: 30 },
          { label: 'Đầu tư dài hạn', value: 20 },
        ],
        footerNote: 'Chia rõ từng giỏ giúp không bao giờ vung tay quá trán.',
      },
      text: 'Quy tắc phân bổ 50 30 20 dễ áp dụng nhất.',
    },
    {
      id: 8,
      beat: 'cta',
      visual: {
        template: 'takeaway_cta',
        kicker: 'TỔNG KẾT NHANH',
        headline: 'Công thức nhân đôi tài sản trong đầu',
        formula: '72 ÷ Lãi suất (%) = Số năm X2',
        bullets: [
          'Lãi 6%/năm mất 12 năm để nhân đôi',
          'Lãi 12%/năm chỉ mất đúng 6 năm',
          'Lưu lại video để kiểm tra mọi kèo đầu tư',
        ],
        cta: 'Theo dõi kênh để xem phần tiếp theo',
      },
      text: 'Lưu ngay công thức 72 chia lãi suất.',
    },
  ];

  const scenes = specs.map((sp, i) => {
    const startSec = i * 3;
    const endSec = startSec + 3;
    return {
      id: sp.id,
      beat: sp.beat,
      speaker: 'narrator',
      visual: sp.visual,
      narration: sp.text,
      startSec,
      endSec,
      durationSec: 3,
      voiceId: 'Minh Đức',
      words: sp.text.split(/\s+/).map((w, wi) => ({
        text: w,
        start: Number((startSec + wi * 0.25).toFixed(3)),
        end: Number((startSec + (wi + 1) * 0.25).toFixed(3)),
      })),
    };
  });

  return {
    title: 'Phase 2 Smoke Matrix',
    engine: 'hyperframes-remotion',
    motion: {
      theme,
      kicker: 'PHASE 2 QA',
      showProgressBar: true,
      subtitleStyle: 'kinetic_pill',
    },
    ttsEngine: 'vieneu',
    fps: 30,
    width: 1080,
    height: 1920,
    totalDurationSec: scenes.length * 3,
    scenes,
    subtitleChunks: scenes.map((s) => ({
      sceneId: s.id,
      text: s.narration,
      start: s.startSec + 0.1,
      end: s.endSec - 0.1,
    })),
    allWords: scenes.flatMap((s) => s.words),
    sfxEvents: [],
  };
}

async function main() {
  const server = await startMotionServer(resolve('engines/hyperframes-remotion'));
  const chromePath = findChrome();
  let pageErrors = 0;
  const allIssues: Array<{ theme: string; shot: number; type: string; detail: string }> = [];

  try {
    for (const theme of MOTION_THEMES) {
      const tl = buildSyntheticTimeline(theme);
      const { browser, page } = await launchMotionPage(chromePath, server.url, tl);
      page.on('pageerror', () => {
        pageErrors++;
      });

      for (const scene of tl.scenes) {
        for (const ratio of [0.15, 0.55, 0.90]) {
          const t = scene.startSec + scene.durationSec * ratio;
          const res = await page.evaluate((ts) => {
            return (
              window as unknown as {
                inspectFrameMetrics: (sec: number) => {
                  ok: boolean;
                  shot: number;
                  issues: Array<{ shot: number; type: string; detail: string }>;
                };
              }
            ).inspectFrameMetrics(ts);
          }, t);
          for (const iss of res.issues) {
            allIssues.push({ theme, shot: iss.shot, type: iss.type, detail: iss.detail });
          }
        }
      }
      await browser.close();
    }
  } finally {
    server.close();
  }

  console.log(
    JSON.stringify({
      ok: pageErrors === 0 && allIssues.length === 0,
      templatesTested: 8,
      themesTested: MOTION_THEMES.length,
      pageErrors,
      qaIssues: allIssues.length,
      issues: allIssues.slice(0, 10),
    })
  );

  if (pageErrors > 0 || allIssues.length > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
