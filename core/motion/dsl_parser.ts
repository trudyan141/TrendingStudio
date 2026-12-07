/**
 * Ultra-Compact Pipe-Delimited MOTION-DSL Parser & Surgical Patcher (`core/motion/dsl_parser.ts`)
 *
 * Cuts `hyperframes-remotion` LLM output from ~2,200+ verbose JSON tokens down to ~400–700 tokens
 * (7x–10x total Antigravity savings!) across ALL 8 templates x 5 themes.
 *
 * Grammar:
 *   META|<Title>|<theme>|<kicker>|<vi|en>|<durSec>|[bgm=<file>]|[voice=<name>]|[sub=kinetic_pill|classic_stroke]
 *   S1|<template>|<transition>|<sfx>|<Headline>|<DataSpec>|<Narration>
 *
 * DataSpec examples (by template):
 *   hook_stat:        val=40%|from=0|label=Tài sản mất|badge=Phí 2%/năm|series=2,6,18,40
 *   bar_chart:        bars=A:80*,B:45,C:20|unit=%|badge=So sánh
 *   line_chart:       pts=Y0:0,Y10:33*,Y20:129*,Y30:377*|unit=tr|badge=Tích lũy
 *   comparison_split: left=ETF 0.2%;Lợi suất 7.8%;951tr;+|right=Quỹ 2%;Lợi suất 6%;574tr;-|delta=-377 triệu
 *   timeline_steps:   steps=01:Mở TK:Chọn quỹ phí thấp;02:Đầu tư đều:Tự động hàng tháng*;03:Giữ 30 năm:Tận dụng lãi kép
 *   news_card:        source=BÁO CÁO|date=2026|highlight=Phí 2% gấp 10 lần ETF|quote=Phí trừ thẳng mỗi ngày|badge=Gấp 10x
 *   pie_donut:        slices=Nhà đầu tư:55*,Phí quỹ:45|center=45%|centerLabel=Bị phí ăn mất
 *   takeaway_cta:     bullets=Kiểm tra biểu phí;Ưu tiên ETF <0.3%;Giữ dài hạn|cta=Theo dõi để xem thêm!
 */
import {
  MOTION_TEMPLATES,
  MOTION_THEMES,
  MOTION_TRANSITIONS,
  type MotionTemplateId,
  type MotionThemeId,
  type MotionTransitionId,
} from '../../engines/hyperframes-remotion/schema.js';

export interface MotionDslMeta {
  title: string;
  theme: MotionThemeId;
  kicker: string;
  language: 'vi' | 'en';
  targetDurationSec: number;
  bgm?: string;
  voice?: string;
  subtitleStyle: 'kinetic_pill' | 'classic_stroke';
}

export interface MotionDslScene {
  id: number;
  template: MotionTemplateId;
  transition: MotionTransitionId;
  sfx: string;
  headline: string;
  dataSpec: string;
  narration: string;
}

export interface ParsedMotionDsl {
  meta: MotionDslMeta;
  scenes: MotionDslScene[];
  rawLines: string[];
}

const THEME_SET = new Set<string>(MOTION_THEMES);
const TEMPLATE_SET = new Set<string>(MOTION_TEMPLATES);
const TRANS_SET = new Set<string>(MOTION_TRANSITIONS);

export function extractMotionDslFromText(rawText: string): string {
  const text = String(rawText ?? '').trim();
  const fenced = text.match(/```(?:text|dsl|motion|txt)?\s*\n([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const lines = candidate
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('//'));
  const startIdx = lines.findIndex((l) => /^META\|/i.test(l));
  if (startIdx === -1) {
    throw new Error('Không tìm thấy dòng META| trong MOTION-DSL.');
  }
  return lines.slice(startIdx).join('\n');
}

export function parseMotionDsl(dslText: string): ParsedMotionDsl {
  const lines = dslText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('//'));

  let meta: MotionDslMeta = {
    title: 'Untitled Motion Video',
    theme: 'editorial_dark',
    kicker: 'DATA INSIGHT',
    language: 'vi',
    targetDurationSec: 45,
    subtitleStyle: 'kinetic_pill',
  };
  const scenes: MotionDslScene[] = [];

  for (const line of lines) {
    const cols = line.split('|').map((c) => c.trim());
    const tag = cols[0]?.toUpperCase() ?? '';
    if (tag === 'META') {
      const kv: Record<string, string> = {};
      for (const c of cols.slice(1)) {
        const eq = c.indexOf('=');
        if (eq > 0) kv[c.slice(0, eq).trim().toLowerCase()] = c.slice(eq + 1).trim();
      }
      const rawTheme = (kv.theme || cols[2] || 'editorial_dark').toLowerCase();
      const rawLang = (kv.lang || kv.language || cols[4] || 'vi').toLowerCase();
      const dur = Number(kv.dur || kv.duration || cols[5] || 45);
      meta = {
        title: kv.title || cols[1] || meta.title,
        theme: (THEME_SET.has(rawTheme) ? rawTheme : 'editorial_dark') as MotionThemeId,
        kicker: kv.kicker || (cols[3] && !cols[3].includes('=') ? cols[3] : 'DATA INSIGHT'),
        language: rawLang.startsWith('en') ? 'en' : 'vi',
        targetDurationSec: Number.isFinite(dur) && dur >= 8 && dur <= 1200 ? Math.round(dur) : 45,
        bgm: kv.bgm,
        voice: kv.voice,
        subtitleStyle: kv.sub === 'classic_stroke' ? 'classic_stroke' : 'kinetic_pill',
      };
    } else if (/^S\d+$/i.test(tag)) {
      const id = Number(tag.slice(1));
      const rawTpl = (cols[1] || 'hook_stat').toLowerCase();
      const rawTr = (cols[2] || 'slide_up').toLowerCase();
      const sfx = cols[3] || 'whoosh';
      const headline = cols[4] || '';
      // DataSpec may contain `|`? No, internal separators use `;` and `:` and `,`, so cols[5] is dataSpec and cols[6..] is narration
      const dataSpec = cols[5] || '';
      const narration = cols.slice(6).join(' | ').trim();
      scenes.push({
        id: Number.isFinite(id) ? id : scenes.length + 1,
        template: (TEMPLATE_SET.has(rawTpl) ? rawTpl : 'news_card') as MotionTemplateId,
        transition: (TRANS_SET.has(rawTr) ? rawTr : 'slide_up') as MotionTransitionId,
        sfx,
        headline,
        dataSpec,
        narration,
      });
    }
  }

  return { meta, scenes, rawLines: lines };
}

export function applyMotionDslPatches(originalDsl: string, patchLines: string[]): {
  patchedDsl: string;
  appliedCount: number;
} {
  const lines = originalDsl.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let appliedCount = 0;

  const keyOf = (l: string) => (l.split('|')[0] || '').trim().toUpperCase();
  for (const raw of patchLines) {
    const p = raw.trim();
    if (!p || p.startsWith('#')) continue;
    const k = keyOf(p);
    const idx = lines.findIndex((l) => keyOf(l) === k);
    if (idx !== -1) {
      lines[idx] = p;
      appliedCount++;
    } else {
      lines.push(p);
      appliedCount++;
    }
  }
  return { patchedDsl: lines.join('\n') + '\n', appliedCount };
}
