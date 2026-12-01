import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { targetWordBudget } from './monetization.js';
import type {
  RecapAdRange,
  RecapBeat,
  RecapBeatAct,
  RecapClipSlice,
  RecapConfig,
  RecapLinterReport,
  RecapProject,
  RecapSfxCue,
  RecapStoryBible,
  RecapStyle,
  TimelineBlock,
  TimelineFusion,
  TimelineSegment,
} from './types.js';

const STYLE_WPM_VI: Record<RecapStyle, number> = {
  story_recap: 185,
  review_critique: 175,
  funny_roast: 182,
  deep_analysis: 158,
};

const STYLE_WPM_EN: Record<RecapStyle, number> = {
  story_recap: 168,
  review_critique: 160,
  funny_roast: 166,
  deep_analysis: 148,
};

const SENTENCE_END_RE = /[。！？!?…\.]\s*$/;
const MIN_CLIP_SLICE_SEC = 0.85;

/** Synthesize semantic blocks on the fly when reading a legacy v1 timeline_fusion.json */
export function ensureTimelineBlocks(fusion: TimelineFusion): TimelineBlock[] {
  if (Array.isArray(fusion.blocks) && fusion.blocks.length > 0) {
    return fusion.blocks;
  }
  const segs = fusion.segments ?? [];
  if (!segs.length) return [];

  const maxSpan = fusion.durationSec <= 1500 ? 14 : fusion.durationSec <= 3600 ? 20 : 28;
  const maxChars = fusion.durationSec <= 1500 ? 240 : 360;
  const blocks: TimelineBlock[] = [];
  let cur: { id: number; start: number; end: number; speaker: string; segIds: number[]; texts: string[] } | null = null;

  for (const s of segs) {
    const txt = (s.text || '').trim();
    if (!txt) continue;
    const spk = (s.speaker || 'SPEAKER_00').replace('SPEAKER_0', 'S').replace('SPEAKER_', 'S');
    const needSplit =
      cur !== null &&
      (s.start - cur.end >= 2.2 ||
        s.end - cur.start > maxSpan ||
        (cur.texts.join(' ').length + txt.length > maxChars && cur.segIds.length >= 2));

    if (!cur || needSplit) {
      if (cur) {
        blocks.push({
          id: cur.id,
          start: Number(cur.start.toFixed(2)),
          end: Number(cur.end.toFixed(2)),
          speaker: cur.speaker,
          segIds: cur.segIds,
          text: cur.texts.join(' '),
        });
      }
      cur = { id: blocks.length + 1, start: s.start, end: s.end, speaker: spk, segIds: [s.id], texts: [txt] };
    } else {
      cur.end = s.end;
      cur.segIds.push(s.id);
      cur.texts.push(txt);
    }
  }
  if (cur) {
    blocks.push({
      id: cur.id,
      start: Number(cur.start.toFixed(2)),
      end: Number(cur.end.toFixed(2)),
      speaker: cur.speaker,
      segIds: cur.segIds,
      text: cur.texts.join(' '),
    });
  }
  return blocks;
}

/** Build compact text digest (works for both v2 and legacy v1 timeline_fusion.json) */
export function buildCompactDigestFromFusion(fusion: TimelineFusion, maxChars = 15_000): string {
  const blocks = ensureTimelineBlocks(fusion);
  const parts: string[] = [`DURATION:${fusion.durationSec.toFixed(1)}s | BLOCKS:${blocks.length}`];
  if (fusion.speakers?.length) {
    parts.push(
      `SPEAKERS:${fusion.speakers
        .map((sp) => `${sp.id.replace('SPEAKER_0', 'S').replace('SPEAKER_', 'S')}(${sp.gender},${sp.segmentCount})`)
        .join(',')}`,
    );
  }
  if (fusion.energyPeaks?.length) {
    parts.push(`PEAKS:${fusion.energyPeaks.slice(0, 14).map((p) => `${Math.round(p.t)}s`).join(',')}`);
  }
  const header = parts.join(' | ');
  if (!blocks.length) {
    return `${header}\n(Video không có lời thoại rõ ràng — dựa vào lưới ảnh contact_01.jpg có dấu thời gian [MM:SS].)`;
  }

  const lines = blocks.map((b) => {
    const ocrS = b.ocrHints?.length ? ` [OCR:${b.ocrHints.join(';')}]` : '';
    return `B${b.id}[${Math.round(b.start)}-${Math.round(b.end)}s ${b.speaker}]${b.text}${ocrS}`;
  });
  const full = `${header}\n${lines.join('\n')}`;
  if (full.length <= maxChars) return full;

  // Extractive spine for very long films: 100% intro + 100% ending + evenly spaced high-info middle blocks
  const n = blocks.length;
  const headN = Math.max(4, Math.floor(n * 0.12));
  const tailN = Math.max(4, Math.floor(n * 0.12));
  const keep = new Set<number>();
  for (let i = 0; i < headN; i++) keep.add(i);
  for (let i = Math.max(headN, n - tailN); i < n; i++) keep.add(i);

  const budget = maxChars - header.length - 160;
  let used = [...keep].reduce((acc, idx) => acc + lines[idx].length + 1, 0);
  const midIndices: Array<{ idx: number; score: number }> = [];
  for (let i = headN; i < Math.max(headN, n - tailN); i++) {
    const b = blocks[i];
    let score = Math.min(3, b.text.length / 80);
    if (/[?？!！]/.test(b.text)) score += 1.2;
    if (/\d/.test(b.text)) score += 0.8;
    if (b.ocrHints?.length) score += 0.9;
    midIndices.push({ idx: i, score });
  }
  midIndices.sort((a, b) => b.score - a.score);
  for (const m of midIndices) {
    if (used + lines[m.idx].length + 1 <= budget) {
      keep.add(m.idx);
      used += lines[m.idx].length + 1;
    }
  }
  const ordered = [...keep].sort((a, b) => a - b).map((i) => lines[i]);
  return `${header} (EXTRACTIVE_SPINE ${ordered.length}/${n})\n${ordered.join('\n')}`;
}

function mergeRanges(ranges: RecapAdRange[], durationSec: number): Array<{ start: number; end: number }> {
  const clean = ranges
    .map((r) => ({
      start: Math.max(0, Math.min(durationSec, Number(r.start) || 0)),
      end: Math.max(0, Math.min(durationSec, Number(r.end) || 0)),
    }))
    .filter((r) => r.end > r.start + 0.5)
    .sort((a, b) => a.start - b.start);

  const merged: Array<{ start: number; end: number }> = [];
  for (const r of clean) {
    const last = merged[merged.length - 1];
    if (last && r.start <= last.end + 1.0) {
      last.end = Math.max(last.end, r.end);
    } else {
      merged.push({ ...r });
    }
  }
  return merged;
}

function overlapsRange(s: number, e: number, r: { start: number; end: number }): boolean {
  return Math.min(e, r.end) - Math.max(s, r.start) > 0.35;
}

function overlapsAny(s: number, e: number, ranges: Array<{ start: number; end: number }>): boolean {
  return ranges.some((r) => overlapsRange(s, e, r));
}

function nearestCut(cuts: number[], t: number, maxDelta = 0.55): number {
  if (!cuts.length) return t;
  let best = t;
  let bestDist = maxDelta + 0.001;
  for (const c of cuts) {
    const d = Math.abs(c - t);
    if (d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

function findCleanFallbackWindow(
  prefStart: number,
  wantDur: number,
  durationSec: number,
  adRanges: Array<{ start: number; end: number }>,
  cuts: number[],
): RecapClipSlice {
  const safeDur = Math.max(1.2, Math.min(wantDur, Math.max(1.2, durationSec - 0.2)));
  const candidates: number[] = [];
  // Probe around prefStart outwards in both directions
  for (let delta = 0; delta <= durationSec; delta += Math.max(2.0, safeDur)) {
    const fwd = prefStart + delta;
    if (fwd + safeDur <= durationSec) candidates.push(fwd);
    if (delta > 0) {
      const bwd = prefStart - delta;
      if (bwd >= 0 && bwd + safeDur <= durationSec) candidates.push(bwd);
    }
    if (candidates.length > 120) break;
  }
  for (const cStart of candidates) {
    const snappedS = nearestCut(cuts, cStart, 0.5);
    const s = Math.max(0, Math.min(durationSec - safeDur, snappedS));
    const e = Math.min(durationSec, s + safeDur);
    if (!overlapsAny(s, e, adRanges)) {
      return { start: Number(s.toFixed(2)), end: Number(e.toFixed(2)) };
    }
  }
  const s = Math.max(0, Math.min(durationSec - safeDur, prefStart));
  return { start: Number(s.toFixed(2)), end: Number(Math.min(durationSec, s + safeDur).toFixed(2)) };
}

function estimateNarrationSec(text: string, cfg: RecapConfig): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (!words) return 2.2;
  const wpm = cfg.targetLang === 'en' ? STYLE_WPM_EN[cfg.style] : STYLE_WPM_VI[cfg.style];
  return Math.max(1.5, (words / wpm) * 60 + 0.18);
}

function defaultPauseSec(act: RecapBeatAct | undefined, owner: RecapBeat['audioOwner'], style: RecapStyle): number {
  const deepBonus = style === 'deep_analysis' ? 0.1 : 0;
  if (owner !== 'narration') return 0.16;
  if (act === 'twist') return Number((0.42 + deepBonus).toFixed(2));
  if (act === 'climax') return Number((0.34 + deepBonus).toFixed(2));
  if (act === 'hook') return Number((0.26 + deepBonus).toFixed(2));
  if (act === 'verdict') return Number((0.32 + deepBonus).toFixed(2));
  return Number((0.18 + deepBonus).toFixed(2));
}

function textOverlapScore(a: string, b: string): number {
  const cleanA = a.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').trim();
  const cleanB = b.toLowerCase().replace(/[^\p{L}\p{N}\s]+/gu, ' ').trim();
  if (!cleanA || !cleanB) return 0;
  // CJK text has no spaces between words -> compare character bigrams + direct substring hits
  const hasCjk = /[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(cleanA + cleanB);
  if (hasCjk) {
    const compactA = cleanA.replace(/\s+/g, '');
    const compactB = cleanB.replace(/\s+/g, '');
    const partsA = cleanA.split(/\s+/).filter(Boolean);
    let subHits = 0;
    for (const p of partsA) {
      if (p.length >= 2 && compactB.includes(p)) subHits += p.length;
    }
    const bigrams = (s: string) => {
      const set = new Set<string>();
      for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
      if (!set.size && s.length === 1) set.add(s);
      return set;
    };
    const ba = bigrams(compactA);
    const bb = bigrams(compactB);
    let biHits = 0;
    for (const g of ba) if (bb.has(g)) biHits++;
    const biScore = biHits / Math.max(1, Math.min(ba.size, bb.size));
    const subScore = subHits / Math.max(1, compactA.length);
    return Math.max(biScore, subScore);
  }
  const ta = cleanA.split(/\s+/).filter((w) => w.length >= 2);
  const tb = new Set(cleanB.split(/\s+/).filter((w) => w.length >= 2));
  if (!ta.length || !tb.size) return 0;
  let hits = 0;
  for (const w of ta) if (tb.has(w)) hits++;
  return hits / Math.max(ta.length, tb.size);
}

function snapOriginalDialogueSlice(
  beat: RecapBeat,
  windowStart: number,
  windowEnd: number,
  fusion: TimelineFusion,
  maxClip: number,
  adRanges: Array<{ start: number; end: number }>,
): { slice: RecapClipSlice; snapped: boolean } {
  const segs = fusion.segments ?? [];
  const dur = fusion.durationSec || 600;
  if (!segs.length) {
    const s = Math.max(0, Math.min(dur - 1.5, windowStart));
    return { slice: { start: Number(s.toFixed(2)), end: Number(Math.min(dur, s + Math.min(maxClip, 3.5)).toFixed(2)) }, snapped: false };
  }

  // Collect candidate segments inside anchor window (with small +/- 4s cushion)
  let cands = segs.filter((seg) => seg.end > windowStart - 2.0 && seg.start < windowEnd + 2.0 && !overlapsAny(seg.start, seg.end, adRanges));
  if (!cands.length) {
    // Fallback to nearest non-ad segment to windowStart
    const sorted = segs
      .filter((seg) => !overlapsAny(seg.start, seg.end, adRanges))
      .sort((a, b) => Math.abs(a.start - windowStart) - Math.abs(b.start - windowStart));
    if (sorted.length) cands = [sorted[0]];
  }
  if (!cands.length) {
    return {
      slice: findCleanFallbackWindow(windowStart, Math.min(maxClip, 3.4), dur, adRanges, fusion.sceneCuts),
      snapped: false,
    };
  }

  // Choose best anchor segment: prefer quoteHint match, else middle/punchiest segment in window
  let bestSeg: TimelineSegment = cands[0];
  if (beat.quoteHint?.trim()) {
    let bestScore = -1;
    for (const seg of cands) {
      const sc = Math.max(
        textOverlapScore(beat.quoteHint, seg.text),
        seg.ocrText ? textOverlapScore(beat.quoteHint, seg.ocrText) : 0,
      );
      if (sc > bestScore) {
        bestScore = sc;
        bestSeg = seg;
      }
    }
  } else if (cands.length > 1) {
    // Prefer dramatic punctuation or clean 1.6-4.0s utterance
    bestSeg =
      cands.find((seg) => /[!?！？]/.test(seg.text) && seg.end - seg.start >= 1.2 && seg.end - seg.start <= maxClip + 1.5) ??
      cands.find((seg) => seg.end - seg.start >= 1.5 && seg.end - seg.start <= maxClip + 1.0) ??
      cands[Math.floor(cands.length / 2)];
  }

  const segIdx = segs.findIndex((s) => s.id === bestSeg.id);
  let firstSeg = bestSeg;
  let lastSeg = bestSeg;
  const maxDialogueSpan = Math.max(maxClip + 2.2, 6.2);

  // Expand forward if current segment ends mid-sentence and next segment continues tightly (FunClip boundary rule!)
  if (segIdx >= 0) {
    let curIdx = segIdx;
    while (curIdx + 1 < segs.length) {
      const cur = segs[curIdx];
      const nxt = segs[curIdx + 1];
      const gap = nxt.start - cur.end;
      const combined = nxt.end - firstSeg.start;
      const endsCleanly = SENTENCE_END_RE.test(cur.text.trim());
      const sameSpeaker = !cur.speaker || !nxt.speaker || cur.speaker === nxt.speaker;
      if (
        !endsCleanly &&
        sameSpeaker &&
        gap <= 0.45 &&
        combined <= maxDialogueSpan &&
        !overlapsAny(nxt.start, nxt.end, adRanges)
      ) {
        lastSeg = nxt;
        curIdx++;
      } else {
        break;
      }
    }
    // If still very short (<1.5s) and previous segment is part of same sentence, include it
    if (lastSeg.end - firstSeg.start < 1.5 && segIdx > 0) {
      const prev = segs[segIdx - 1];
      const gap = firstSeg.start - prev.end;
      if (
        !SENTENCE_END_RE.test(prev.text.trim()) &&
        gap <= 0.4 &&
        lastSeg.end - prev.start <= maxDialogueSpan &&
        !overlapsAny(prev.start, prev.end, adRanges)
      ) {
        firstSeg = prev;
      }
    }
  }

  // Exact word-timestamp padding (-0.12s lead-in, +0.18s release) so actors are NEVER clipped mid-word!
  const rawStart = firstSeg.words?.length ? firstSeg.words[0].start : firstSeg.start;
  const rawEnd = lastSeg.words?.length ? lastSeg.words[lastSeg.words.length - 1].end : lastSeg.end;
  const start = Math.max(0, rawStart - 0.12);
  const end = Math.min(dur, Math.max(start + 1.1, rawEnd + 0.18));
  return {
    slice: { start: Number(start.toFixed(2)), end: Number(end.toFixed(2)) },
    snapped: true,
  };
}

function buildMultiClipMontage(params: {
  winStart: number;
  winEnd: number;
  needDurSec: number;
  maxClip: number;
  durationSec: number;
  cuts: number[];
  adRanges: Array<{ start: number; end: number }>;
  recentClips: RecapClipSlice[];
}): { clips: RecapClipSlice[]; adsAvoided: number; flashFixed: number; dupFixed: number } {
  const { needDurSec, maxClip, durationSec, cuts, adRanges, recentClips } = params;
  const targetMaxSlice = Math.max(2.0, Math.min(maxClip, 4.0));
  const sliceCount = Math.max(1, Math.min(4, Math.ceil(needDurSec / Math.max(2.2, targetMaxSlice * 0.92))));
  const idealSliceDur = Math.max(1.4, Math.min(targetMaxSlice, needDurSec / sliceCount));

  // Ensure window is wide enough to hold sliceCount distinct slices
  let winStart = Math.max(0, params.winStart);
  let winEnd = Math.min(durationSec, Math.max(winStart + idealSliceDur * sliceCount + 0.6, params.winEnd));
  if (winEnd - winStart < idealSliceDur * sliceCount) {
    winStart = Math.max(0, winEnd - idealSliceDur * sliceCount - 0.5);
  }

  let adsAvoided = 0;
  let flashFixed = 0;
  let dupFixed = 0;

  // Gather candidate real shot intervals inside [winStart - 2, winEnd + 4] from sceneCuts
  const localCuts = cuts.filter((c) => c >= Math.max(0, winStart - 2.0) && c <= Math.min(durationSec, winEnd + 4.0));
  const shotPool: RecapClipSlice[] = [];
  if (localCuts.length >= 2) {
    for (let i = 0; i < localCuts.length - 1; i++) {
      const s = localCuts[i];
      const e = localCuts[i + 1];
      const len = e - s;
      if (len < MIN_CLIP_SLICE_SEC) {
        flashFixed++;
        continue;
      }
      if (overlapsAny(s, e, adRanges)) {
        adsAvoided++;
        continue;
      }
      if (len <= targetMaxSlice) {
        shotPool.push({ start: Number(s.toFixed(2)), end: Number(e.toFixed(2)) });
      } else {
        // Sub-slice long continuous shots cleanly into <= targetMaxSlice pieces
        let cur = s;
        while (cur + MIN_CLIP_SLICE_SEC < e && shotPool.length < 18) {
          const nxt = Math.min(e, cur + idealSliceDur);
          if (nxt - cur >= MIN_CLIP_SLICE_SEC && !overlapsAny(cur, nxt, adRanges)) {
            shotPool.push({ start: Number(cur.toFixed(2)), end: Number(nxt.toFixed(2)) });
          }
          cur = nxt + 0.35; // slight jump-cut skip avoids monotonous static long shot
        }
      }
    }
  }

  const chosen: RecapClipSlice[] = [];
  const usedNow: RecapClipSlice[] = [...recentClips];

  // Pick evenly spread shots from shotPool avoiding recent duplicates
  if (shotPool.length >= sliceCount) {
    const step = shotPool.length / sliceCount;
    for (let k = 0; k < sliceCount; k++) {
      const prefIdx = Math.min(shotPool.length - 1, Math.floor(k * step));
      let pick: RecapClipSlice | null = null;
      for (let off = 0; off < shotPool.length; off++) {
        const idx = (prefIdx + off) % shotPool.length;
        const cand = shotPool[idx];
        const dup = overlapsAny(cand.start, cand.end, usedNow);
        if (!dup) {
          pick = cand;
          break;
        }
      }
      if (!pick) {
        dupFixed++;
        pick = shotPool[prefIdx];
      }
      chosen.push(pick);
      usedNow.push(pick);
    }
  } else {
    // Fallback uniform stepping inside [winStart, winEnd] snapped to nearest sceneCut
    const span = Math.max(idealSliceDur * sliceCount, winEnd - winStart);
    const step = span / sliceCount;
    for (let k = 0; k < sliceCount; k++) {
      const rawS = Math.min(Math.max(0, durationSec - idealSliceDur), winStart + k * step);
      let s = nearestCut(cuts, rawS, 0.5);
      let e = Math.min(durationSec, s + idealSliceDur);
      if (e - s < MIN_CLIP_SLICE_SEC) {
        flashFixed++;
        e = Math.min(durationSec, s + Math.max(1.4, idealSliceDur));
      }
      if (overlapsAny(s, e, adRanges)) {
        adsAvoided++;
        const clean = findCleanFallbackWindow(e + 0.5, idealSliceDur, durationSec, [...adRanges, ...usedNow], cuts);
        s = clean.start;
        e = clean.end;
      } else if (overlapsAny(s, e, usedNow)) {
        dupFixed++;
        const shifted = findCleanFallbackWindow(e + 1.2, idealSliceDur, durationSec, [...adRanges, ...usedNow], cuts);
        s = shifted.start;
        e = shifted.end;
      }
      const slice = { start: Number(s.toFixed(2)), end: Number(e.toFixed(2)) };
      chosen.push(slice);
      usedNow.push(slice);
    }
  }

  chosen.sort((a, b) => a.start - b.start);
  return { clips: chosen, adsAvoided, flashFixed, dupFixed };
}

/**
 * 0-Token Deterministic Visual Matcher & Recap Linter:
 * Converts narrative beats (carrying lightweight anchorBlock IDs) into exact,
 * Content-ID safe, sceneCut-snapped multi-clip B-roll sequences & word-exact original dialogue beats.
 */
export function resolveRecapBeatsAndLint(params: {
  fusion: TimelineFusion;
  config: RecapConfig;
  rawBeats: RecapBeat[];
  storyBible?: RecapStoryBible;
}): { beats: RecapBeat[]; report: RecapLinterReport } {
  const { fusion, config, rawBeats, storyBible } = params;
  const durationSec = Math.max(1, fusion.durationSec || 60);
  const blocks = ensureTimelineBlocks(fusion);
  const blockMap = new Map<number, TimelineBlock>(blocks.map((b) => [b.id, b]));
  const cuts = Array.isArray(fusion.sceneCuts) ? fusion.sceneCuts : [];
  const peaks = Array.isArray(fusion.energyPeaks) ? fusion.energyPeaks : [];
  const adRanges = mergeRanges(storyBible?.adRanges ?? [], durationSec);
  const maxClip = Math.max(2.0, Math.min(12.0, Number(config.maxContinuousClipSec) || 4.0));

  const recentClips: RecapClipSlice[] = [];
  const resolved: RecapBeat[] = [];
  let adsAvoidedCount = 0;
  let dialogueSnappedCount = 0;
  let multiClipBeatsCount = 0;
  let flashFramesFixed = 0;
  let duplicateClipsFixed = 0;
  let totalWords = 0;
  let estTotalSec = 0;
  let lastSfxBeatIdx = -99;

  const validSfx = new Set<RecapSfxCue>(['none', 'whoosh', 'slam', 'ding', 'pop']);
  const totalCount = Math.max(1, rawBeats.length);

  for (let i = 0; i < rawBeats.length; i++) {
    const raw = rawBeats[i];
    const owner: RecapBeat['audioOwner'] =
      raw.audioOwner === 'original_dialogue' || raw.audioOwner === 'action_sound' ? raw.audioOwner : 'narration';

    // Determine source timeline window from anchorBlocks / anchorBlock / clipStart-clipEnd / proportional position
    let winStart = Number.isFinite(raw.clipStart) && raw.clipStart >= 0 ? raw.clipStart : -1;
    let winEnd = Number.isFinite(raw.clipEnd) && raw.clipEnd > winStart ? raw.clipEnd : -1;

    const anchorIds: number[] = [];
    if (Array.isArray(raw.anchorBlocks)) {
      for (const id of raw.anchorBlocks) if (Number.isFinite(id) && blockMap.has(Number(id))) anchorIds.push(Number(id));
    }
    if (Number.isFinite(raw.anchorBlock) && blockMap.has(Number(raw.anchorBlock)) && !anchorIds.includes(Number(raw.anchorBlock))) {
      anchorIds.push(Number(raw.anchorBlock));
    }

    if (anchorIds.length > 0) {
      anchorIds.sort((a, b) => a - b);
      const bFirst = blockMap.get(anchorIds[0])!;
      const bLast = blockMap.get(anchorIds[anchorIds.length - 1])!;
      winStart = bFirst.start;
      winEnd = Math.max(bLast.end, bFirst.start + 3.0);
    } else if (winStart < 0 || winEnd <= winStart) {
      // Proportional fallback across full video duration
      const frac = i / totalCount;
      winStart = Math.max(0, frac * Math.max(1, durationSec - 4));
      winEnd = Math.min(durationSec, winStart + Math.max(5.0, durationSec / totalCount));
    }

    let clips: RecapClipSlice[] = [];
    if (owner === 'original_dialogue') {
      const { slice, snapped } = snapOriginalDialogueSlice(raw, winStart, winEnd, fusion, maxClip, adRanges);
      if (snapped) dialogueSnappedCount++;
      clips = [slice];
      estTotalSec += slice.end - slice.start;
    } else if (owner === 'action_sound') {
      // Snap to strongest nearby energy peak inside [winStart-4, winEnd+4]
      const nearPeak = peaks
        .filter((p) => p.t >= winStart - 4 && p.t <= winEnd + 4 && !overlapsAny(p.t - 1.2, p.t + 1.8, adRanges))
        .sort((a, b) => b.score - a.score)[0];
      const wantDur = Math.min(maxClip, 3.0);
      const prefS = nearPeak ? Math.max(0, nearPeak.t - 1.1) : winStart;
      const slice = overlapsAny(prefS, prefS + wantDur, adRanges)
        ? findCleanFallbackWindow(prefS, wantDur, durationSec, adRanges, cuts)
        : {
            start: Number(Math.max(0, nearestCut(cuts, prefS, 0.45)).toFixed(2)),
            end: Number(Math.min(durationSec, Math.max(0, nearestCut(cuts, prefS, 0.45)) + wantDur).toFixed(2)),
          };
      clips = [slice];
      estTotalSec += slice.end - slice.start;
    } else {
      const txt = (raw.narrationText || '').trim();
      const words = txt.split(/\s+/).filter(Boolean).length;
      totalWords += words;
      const needDur = estimateNarrationSec(txt, config);
      estTotalSec += needDur;

      // If raw beat already has valid user-edited multi-clips and no anchor override, respect & sanitize them
      if (Array.isArray(raw.clips) && raw.clips.length > 0 && anchorIds.length === 0) {
        clips = raw.clips
          .map((c) => ({
            start: Number(Math.max(0, Math.min(durationSec - 0.8, Number(c.start) || 0)).toFixed(2)),
            end: Number(Math.min(durationSec, Math.max((Number(c.start) || 0) + 0.8, Number(c.end) || 3)).toFixed(2)),
          }))
          .filter((c) => !overlapsAny(c.start, c.end, adRanges));
      }
      if (!clips.length) {
        const res = buildMultiClipMontage({
          winStart,
          winEnd,
          needDurSec: needDur,
          maxClip,
          durationSec,
          cuts,
          adRanges,
          recentClips: recentClips.slice(-10),
        });
        clips = res.clips;
        adsAvoidedCount += res.adsAvoided;
        flashFramesFixed += res.flashFixed;
        duplicateClipsFixed += res.dupFixed;
      }
      if (clips.length > 1) multiClipBeatsCount++;
    }

    for (const c of clips) recentClips.push(c);

    // Pause & tasteful SFX spacing (at most 1 SFX every 3 beats)
    const pauseAfterSec =
      typeof raw.pauseAfterSec === 'number' && Number.isFinite(raw.pauseAfterSec)
        ? Number(Math.max(0.05, Math.min(0.85, raw.pauseAfterSec)).toFixed(2))
        : defaultPauseSec(raw.act, owner, config.style);

    let sfxCue: RecapSfxCue = raw.sfxCue && validSfx.has(raw.sfxCue) ? raw.sfxCue : 'none';
    if (sfxCue === 'none' && config.enableSfx !== false) {
      if (i === 0 && raw.act === 'hook') sfxCue = 'whoosh';
      else if (raw.act === 'twist') sfxCue = 'slam';
      else if (raw.act === 'verdict' && config.style === 'review_critique') sfxCue = 'ding';
    }
    if (sfxCue !== 'none') {
      if (i - lastSfxBeatIdx < 3 && i !== 0) {
        sfxCue = 'none';
      } else {
        lastSfxBeatIdx = i;
      }
    }

    const firstClip = clips[0] ?? { start: 0, end: Math.min(durationSec, 3) };
    const lastClip = clips[clips.length - 1] ?? firstClip;

    resolved.push({
      id: resolved.length + 1,
      clipStart: firstClip.start,
      clipEnd: clips.length === 1 ? firstClip.end : lastClip.end,
      clips,
      ...(anchorIds.length === 1 ? { anchorBlock: anchorIds[0] } : anchorIds.length > 1 ? { anchorBlocks: anchorIds } : {}),
      ...(raw.quoteHint ? { quoteHint: raw.quoteHint } : {}),
      audioOwner: owner,
      narrationText: owner === 'narration' ? (raw.narrationText || '').trim() : '',
      ...(raw.originalQuote?.trim() ? { originalQuote: raw.originalQuote.trim() } : {}),
      ...(raw.commentaryNote?.trim() ? { commentaryNote: raw.commentaryNote.trim() } : {}),
      ...(raw.act ? { act: raw.act } : {}),
      ...(raw.delivery ? { delivery: raw.delivery } : {}),
      pauseAfterSec,
      sfxCue,
      speed: typeof raw.speed === 'number' && Number.isFinite(raw.speed) ? raw.speed : 1.0,
    });
  }

  const budget = targetWordBudget(config.targetDurationSec, config.targetLang, config.audioOwnership);
  const warnings: string[] = [];
  if (totalWords < budget.words * 0.72) {
    warnings.push(`Số từ lời bình (${totalWords}) hơi ngắn so với mục tiêu (~${budget.words} từ).`);
  } else if (totalWords > budget.words * 1.28) {
    warnings.push(`Số từ lời bình (${totalWords}) hơi dài so với mục tiêu (~${budget.words} từ).`);
  }
  if (adRanges.length > 0) {
    warnings.push(`Đã tự động khóa & né ${adRanges.length} vùng quảng cáo/tài trợ.`);
  }

  return {
    beats: resolved,
    report: {
      totalWords,
      targetWords: budget.words,
      estimatedDurationSec: Number(estTotalSec.toFixed(1)),
      adsAvoidedCount,
      dialogueSnappedCount,
      multiClipBeatsCount,
      flashFramesFixed,
      duplicateClipsFixed,
      warnings,
    },
  };
}

// CLI entry: `npm run recap:resolve-clips -- --project workspace/recap/<id>/recap_project.json`
if (import.meta.url === `file://${process.argv[1]}`) {
  const idx = process.argv.indexOf('--project');
  const projPath = idx >= 0 ? resolve(process.argv[idx + 1] ?? '') : '';
  if (!projPath || !existsSync(projPath)) {
    console.error('Usage: tsx core/recap/recap_matcher.ts --project <recap_project.json>');
    process.exit(1);
  }
  const dir = dirname(projPath);
  const fusionPath = join(dir, 'timeline_fusion.json');
  if (!existsSync(fusionPath)) {
    console.error(`Missing timeline_fusion.json in ${dir}`);
    process.exit(1);
  }
  const project = JSON.parse(readFileSync(projPath, 'utf8')) as RecapProject;
  const fusion = JSON.parse(readFileSync(fusionPath, 'utf8')) as TimelineFusion;
  const { beats, report } = resolveRecapBeatsAndLint({
    fusion,
    config: project.config,
    rawBeats: project.beats,
    storyBible: project.storyBible,
  });
  const next: RecapProject = {
    ...project,
    beats,
    linterReport: report,
    updatedAt: new Date().toISOString(),
  };
  writeFileSync(projPath, JSON.stringify(next, null, 2));
  console.log(JSON.stringify({ ok: true, beats: beats.length, report }, null, 2));
}
