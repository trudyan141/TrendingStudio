/**
 * 0-Token MOTION-DSL Compiler (`core/motion/motion_compiler.ts`)
 * Compiles compact pipe-delimited `motion.dsl` (~400–700 tokens) into full
 * `hyperframes-remotion` `script.json` across ALL 8 templates x 5 themes with automatic
 * DOM overflow length clamping (keeps headlines/badges safe inside 9:16 bounds!).
 */
import type { MotionVisualSpec } from '../../engines/hyperframes-remotion/schema.js';
import { parseMotionDsl } from './dsl_parser.js';

function parseDataKv(spec: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!spec.trim()) return out;
  // Split on top-level `~` or `;` ONLY when followed by `key=`
  const parts = spec.split(/;(?=[a-zA-Z_]+=)/);
  for (const p of parts) {
    const eq = p.indexOf('=');
    if (eq > 0) {
      out[p.slice(0, eq).trim().toLowerCase()] = p.slice(eq + 1).trim();
    }
  }
  return out;
}

function clampText(text: string, maxChars: number): string {
  const clean = text.trim();
  return clean.length > maxChars ? `${clean.slice(0, maxChars - 1).trimEnd()}…` : clean;
}

function compileVisualSpec(template: string, headline: string, dataSpec: string, kicker: string): MotionVisualSpec {
  const kv = parseDataKv(dataSpec);
  const base: MotionVisualSpec = {
    template,
    kicker: clampText(kv.kicker || kicker, 34),
    headline: clampText(headline, 62),
    ...(kv.sub ? { subheadline: clampText(kv.sub, 72) } : {}),
    ...(kv.badge ? { badge: clampText(kv.badge, 42) } : {}),
    ...(kv.footer ? { footerNote: clampText(kv.footer, 78) } : {}),
  };

  switch (template) {
    case 'hook_stat': {
      const valRaw = kv.val || kv.to || '40%';
      const m = valRaw.match(/^([^0-9-]*)(-?\d+(?:\.\d+)?)(.*)$/);
      const prefix = kv.prefix ?? (m?.[1] || '');
      const to = m ? Number(m[2]) : 40;
      const suffix = kv.suffix ?? (m?.[3] || '');
      const decimals = m?.[2]?.includes('.') ? m[2].split('.')[1].length : 0;
      const series = kv.series
        ? kv.series.split(',').map(Number).filter(Number.isFinite)
        : [Math.round(to * 0.1), Math.round(to * 0.35), Math.round(to * 0.65), to];
      return {
        ...base,
        metric: {
          from: Number(kv.from ?? 0),
          to,
          prefix,
          suffix,
          decimals,
          label: clampText(kv.label || headline, 42),
        },
        series,
      };
    }
    case 'bar_chart': {
      const barsRaw = (kv.bars || 'A:80*,B:45,C:25').split(',');
      const bars = barsRaw.map((item) => {
        const highlight = item.includes('*');
        const clean = item.replace(/\*/g, '');
        const [label, vStr] = clean.split(':').map((x) => x.trim());
        const num = Number((vStr || '50').replace(/[^0-9.-]/g, '')) || 50;
        return {
          label: clampText(label || 'Item', 20),
          value: num,
          display: vStr || `${num}${kv.unit || ''}`,
          highlight,
        };
      });
      return { ...base, unit: kv.unit || '', bars };
    }
    case 'line_chart': {
      const ptsRaw = (kv.pts || kv.points || 'Y0:0,Y10:35*,Y20:95*,Y30:220*').split(',');
      const points = ptsRaw.map((item) => {
        const milestone = item.includes('*');
        const clean = item.replace(/\*/g, '');
        const [label, vStr, note] = clean.split(':').map((x) => x.trim());
        const num = Number((vStr || '0').replace(/[^0-9.-]/g, '')) || 0;
        return {
          label: clampText(label || 'T', 12),
          value: num,
          milestone,
          note: note || `${num}${kv.unit ? ` ${kv.unit}` : ''}`,
        };
      });
      return { ...base, unit: kv.unit || '', points };
    }
    case 'comparison_split': {
      const parseSide = (raw: string | undefined, defaultTone: 'positive' | 'negative') => {
        const segs = (raw || 'A;Metric;100').split('/').map((x) => x.trim());
        const toneToken = segs[3];
        const tone = toneToken === '+' ? 'positive' : toneToken === '-' ? 'negative' : defaultTone;
        return {
          tag: clampText(segs[0] || 'OPTION', 26),
          title: clampText(segs[1] || 'Details', 34),
          value: clampText(segs[2] || '0', 20),
          subtext: segs[4] ? clampText(segs[4], 54) : undefined,
          tone,
        };
      };
      return {
        ...base,
        left: parseSide(kv.left, 'positive'),
        right: parseSide(kv.right, 'negative'),
        ...(kv.delta ? { delta: clampText(kv.delta, 56) } : {}),
      };
    }
    case 'timeline_steps': {
      const stepsRaw = (kv.steps || '01:Bước 1:Khởi đầu,02:Bước 2:Tăng tốc*,03:Bước 3:Kết quả').split(',');
      const steps = stepsRaw.map((item, idx) => {
        const highlight = item.includes('*');
        const clean = item.replace(/\*/g, '');
        const [lbl, title, detail] = clean.split(':').map((x) => x.trim());
        return {
          stepLabel: lbl || `0${idx + 1}`,
          title: clampText(title || `Step ${idx + 1}`, 30),
          detail: clampText(detail || '', 58),
          highlight,
        };
      });
      return { ...base, steps };
    }
    case 'news_card': {
      return {
        ...base,
        source: clampText(kv.source || 'DATA REPORT', 28),
        date: clampText(kv.date || 'ANALYSIS', 20),
        highlightText: clampText(kv.highlight || headline, 96),
        ...(kv.quote ? { quote: clampText(kv.quote, 108) } : {}),
      };
    }
    case 'pie_donut': {
      const slicesRaw = (kv.slices || 'Phần A:60*,Phần B:40').split(',');
      const slices = slicesRaw.map((item) => {
        const highlight = item.includes('*');
        const clean = item.replace(/\*/g, '');
        const [label, vStr] = clean.split(':').map((x) => x.trim());
        const num = Number((vStr || '50').replace(/[^0-9.-]/g, '')) || 50;
        return { label: clampText(label || 'Slice', 22), value: num, highlight };
      });
      return {
        ...base,
        slices,
        centerValue: kv.center || `${slices[0]?.value ?? 50}%`,
        centerLabel: clampText(kv.centerlabel || slices[0]?.label || '', 24),
      };
    }
    case 'takeaway_cta':
    default: {
      const bullets = (kv.bullets || 'Điểm chính 1,Điểm chính 2,Điểm chính 3')
        .split(',')
        .map((b) => clampText(b, 56))
        .filter(Boolean);
      return {
        ...base,
        template: 'takeaway_cta',
        bullets,
        ...(kv.formula ? { formula: clampText(kv.formula, 48) } : {}),
        cta: clampText(kv.cta || 'Lưu lại & Theo dõi để xem thêm!', 48),
      };
    }
  }
}

export function compileMotionDsl(dslText: string): {
  script: Record<string, unknown>;
  stats: { scenes: number; templates: string[] };
} {
  const parsed = parseMotionDsl(dslText);
  const isEn = parsed.meta.language === 'en';
  const maxDur =
    parsed.meta.targetDurationSec <= 60
      ? Math.min(59.5, parsed.meta.targetDurationSec)
      : parsed.meta.targetDurationSec;

  const scenes = parsed.scenes.map((sc) => ({
    id: sc.id,
    beat: `beat_${sc.id}_${sc.template}`,
    speaker: 'narrator',
    transition: sc.transition,
    sfx: sc.sfx || 'whoosh',
    visual: compileVisualSpec(sc.template, sc.headline, sc.dataSpec, parsed.meta.kicker),
    narration: sc.narration,
  }));

  const script: Record<string, unknown> = {
    title: parsed.meta.title,
    engine: 'hyperframes-remotion',
    motionVersion: '2.0-dsl',
    language: parsed.meta.language,
    ttsEngine: isEn ? 'edge' : 'vieneu',
    targetDurationSec: parsed.meta.targetDurationSec,
    maxDurationSec: maxDur,
    bgm: parsed.meta.bgm || 'cc0_story_marimba.wav',
    motion: {
      theme: parsed.meta.theme,
      kicker: parsed.meta.kicker,
      showProgressBar: true,
      subtitleStyle: parsed.meta.subtitleStyle,
    },
    voice_defaults: {
      narrator: parsed.meta.voice || (isEn ? 'en-US-AndrewNeural' : 'Hải Đăng'),
    },
    scenes,
  };

  return {
    script,
    stats: {
      scenes: scenes.length,
      templates: Array.from(new Set(parsed.scenes.map((s) => s.template))),
    },
  };
}
