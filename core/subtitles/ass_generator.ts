import type { DubMusicAnalysis, DubProject, DubSegment } from '../../engines/postprocess/dub_pipeline.js';
import {
  DEFAULT_SONG_SUBTITLE_STYLE,
  DEFAULT_SUBTITLE_STYLE,
  normalizeSubtitleStyle,
  type LyricEffectId,
  type SubtitleStyleConfig,
} from './styles.js';

export interface AssTimedSegment {
  start: number;
  end: number;
  seg: DubSegment;
}

export interface BuildAssOptions {
  project: DubProject;
  timings: AssTimedSegment[];
  width: number;
  height: number;
  band?: { yPct: number; hPct: number };
  music?: DubMusicAnalysis | null;
}

/** Convert #RRGGBB + optional alpha (00=opaque .. FF=transparent) into ASS &HAABBGGRR. */
export function hexToAssColor(hex: string, alphaHex = '00'): string {
  const clean = (hex || '#FFFFFF').replace('#', '').padEnd(6, 'F').slice(0, 6);
  const r = clean.slice(0, 2);
  const g = clean.slice(2, 4);
  const b = clean.slice(4, 6);
  return `&H${alphaHex.toUpperCase()}${b.toUpperCase()}${g.toUpperCase()}${r.toUpperCase()}`;
}

/** Convert #RRGGBB into ASS inline override &HBBGGRR& (no alpha). */
export function hexToAssInline(hex: string): string {
  const clean = (hex || '#FFFFFF').replace('#', '').padEnd(6, 'F').slice(0, 6);
  const r = clean.slice(0, 2);
  const g = clean.slice(2, 4);
  const b = clean.slice(4, 6);
  return `&H${b.toUpperCase()}${g.toUpperCase()}${r.toUpperCase()}&`;
}

export function formatAssTime(sec: number): string {
  const s = Math.max(0, sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = Math.floor(s % 60);
  const cs = Math.min(99, Math.round((s - Math.floor(s)) * 100));
  return `${h}:${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export function escapeAssText(t: string): string {
  return (t || '').replace(/\\/g, '/').replace(/\{/g, '(').replace(/\}/g, ')').replace(/\r?\n/g, ' ').trim();
}

export function wrapSubtitleLines(text: string, maxChars: number): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return [];
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);
  // Re-balance 2 lines so line 2 isn't a lone orphan word
  if (lines.length === 2 && lines[1].split(' ').length === 1 && lines[0].split(' ').length >= 4) {
    const w0 = lines[0].split(' ');
    const moved = w0.pop()!;
    lines[0] = w0.join(' ');
    lines[1] = `${moved} ${lines[1]}`;
  }
  return lines;
}

function sampleEnergy(music: DubMusicAnalysis | null | undefined, t: number): number {
  if (!music?.energyCurve?.length) return 0.5;
  const step = music.energyStepSec || 0.5;
  const idx = Math.max(0, Math.min(music.energyCurve.length - 1, Math.floor(t / step)));
  return music.energyCurve[idx] ?? 0.5;
}

function getBeatsInRange(music: DubMusicAnalysis | null | undefined, start: number, end: number): number[] {
  if (!music?.beats?.length) return [];
  const out: number[] = [];
  for (const b of music.beats) {
    if (b >= start + 0.08 && b <= end - 0.12) out.push(b);
  }
  // Cap to max 8 pulses per line so ASS transform chains stay light and rhythmic
  if (out.length <= 8) return out;
  const stride = Math.ceil(out.length / 8);
  return out.filter((_, i) => i % stride === 0);
}

/** Deterministic PRNG for sparkle/petal particles so preview & render match 100%. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build ASS karaoke (\kf) tagged string proportioned by syllable/character weights. */
function buildKaraokeLine(lines: string[], durSec: number): string {
  const totalCs = Math.max(20, Math.round(durSec * 100));
  const tokens: Array<{ word: string; lineBreakAfter: boolean; weight: number }> = [];
  lines.forEach((line, li) => {
    const ws = line.split(' ').filter(Boolean);
    ws.forEach((w, wi) => {
      tokens.push({
        word: w,
        lineBreakAfter: wi === ws.length - 1 && li < lines.length - 1,
        weight: Math.max(1.2, w.length + 0.8),
      });
    });
  });
  if (!tokens.length) return '';
  const totalWeight = tokens.reduce((s, t) => s + t.weight, 0);
  let usedCs = 0;
  return tokens
    .map((tok, idx) => {
      const isLast = idx === tokens.length - 1;
      const cs = isLast
        ? Math.max(8, totalCs - usedCs)
        : Math.max(6, Math.round((tok.weight / totalWeight) * totalCs));
      usedCs += cs;
      const sep = tok.lineBreakAfter ? '\\N' : isLast ? '' : ' ';
      return `{\\kf${cs}}${tok.word}${sep}`;
    })
    .join('');
}

/** Split Vietnamese/Latin lyric into compact vertical tokens (1–2 short words per stacked row so diacritics stay pristine). */
function buildVerticalLines(text: string): string[] {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length <= 7) return words;
  const rows: string[] = [];
  for (let i = 0; i < words.length; i += 2) {
    rows.push(words[i + 1] ? `${words[i]} ${words[i + 1]}` : words[i]);
  }
  return rows.slice(0, 9);
}

/**
 * Generates an Aegisub/PyonFX-grade ASS subtitle script with full custom Vietnamese fonts,
 * sizing, color/box controls, and all 9 music-synced Lyric/MV animation effects.
 */
export function buildEnhancedAss(opts: BuildAssOptions): string {
  const { project, timings, width: W, height: H, music } = opts;
  const isSong = project.contentMode === 'song';
  const fallbackBase = isSong ? DEFAULT_SONG_SUBTITLE_STYLE : DEFAULT_SUBTITLE_STYLE;
  const style: SubtitleStyleConfig = normalizeSubtitleStyle(project.subStyle, fallbackBase);

  // Base font size scaled to resolution and user slider.
  // libass/FreeType measures full ascent+descent box (~0.74x CSS em-size), so multiply by 1.32
  // to match HTML5 Canvas Pro visual size 1:1 at 100%!
  const baseFactor = H > W ? 0.05 : 0.056;
  const fs = Math.max(22, Math.round(Math.min(W, H) * baseFactor * 1.32 * style.fontSizeScale));
  const maxChars = Math.max(12, Math.floor((W * 0.84) / (fs * 0.42)));

  // Position Y: prefer explicit style.positionY, fallback to band midpoint
  const posYFrac = Number.isFinite(style.positionY)
    ? style.positionY
    : opts.band
      ? opts.band.yPct + opts.band.hPct / 2
      : H > W
        ? 0.78
        : 0.85;
  const yc = Math.max(Math.round(fs * 1.3), Math.min(H - Math.round(fs * 1.15), Math.round(H * posYFrac)));
  const cx = Math.round(W / 2);

  // Determine effective lyric effect
  const effect: LyricEffectId = style.lyricEffect ?? (isSong ? 'poetic_glow' : 'none');

  // Box / border settings
  const useOpaqueBox =
    style.boxStyle === 'opaque_pill' ||
    style.boxStyle === 'soft_pill' ||
    style.boxStyle === 'glass_pill';
  const borderStyle = useOpaqueBox ? 3 : 1;
  const boxAlpha =
    style.boxStyle === 'opaque_pill' ? '30' : style.boxStyle === 'glass_pill' ? '88' : '64';
  const boxOutline = useOpaqueBox ? Math.max(10, Math.round(fs * 0.24)) : Number(style.outlineWidth.toFixed(1));
  const shadow = useOpaqueBox ? 0 : Number(style.shadowDepth.toFixed(1));

  const primaryAss = hexToAssColor(style.textColor, '00');
  const accentAss = hexToAssColor(style.accentColor, '00');
  const outlineAss = useOpaqueBox
    ? hexToAssColor(style.outlineColor, boxAlpha)
    : hexToAssColor(style.outlineColor, '10');
  const backAss = useOpaqueBox
    ? hexToAssColor(style.outlineColor, boxAlpha)
    : hexToAssColor('#000000', '78');

  const boldFlag = style.bold ? -1 : 0;
  const italicFlag = style.italic ? -1 : 0;

  // For karaoke_sweep, SecondaryColour is pre-fill (textColor dimmed) and PrimaryColour is filled (accentColor)
  const karaokeStylePrimary = accentAss;
  const karaokeStyleSecondary = hexToAssColor(style.textColor, '32');

  const stylesBlock = [
    `Style: Default,${style.fontFamily},${fs},${primaryAss},${accentAss},${outlineAss},${backAss},${boldFlag},${italicFlag},0,0,100,100,0.4,0,${borderStyle},${boxOutline},${shadow},5,60,60,0,1`,
    // Glow backdrop layer (wide blur in accent color)
    `Style: GlowBack,${style.fontFamily},${fs},${accentAss},${accentAss},${hexToAssColor(style.accentColor, '40')},${hexToAssColor(style.accentColor, 'FF')},${boldFlag},${italicFlag},0,0,100,100,0.4,0,1,${Math.max(4, Math.round(fs * 0.14))},0,5,60,60,0,1`,
    // Karaoke sweep style
    `Style: Karaoke,${style.fontFamily},${fs},${karaokeStylePrimary},${karaokeStyleSecondary},${outlineAss},${backAss},${boldFlag},${italicFlag},0,0,100,100,0.4,0,1,${Math.max(1.8, style.outlineWidth)},${Math.max(1.2, style.shadowDepth)},5,60,60,0,1`,
    // Next-line preview (Apple Music Dual-Line)
    `Style: NextPreview,${style.fontFamily},${Math.round(fs * 0.78)},${hexToAssColor(style.textColor, '7A')},${accentAss},${hexToAssColor(style.outlineColor, '90')},${hexToAssColor('#000000', 'B0')},0,${italicFlag},0,0,100,100,0.3,0,1,1.6,1.2,5,60,60,0,1`,
    // Bilingual source line style (CJK-safe fallback)
    `Style: Bilingual,Arial Unicode MS,${Math.max(16, Math.round(fs * style.bilingualScale))},${hexToAssColor(style.textColor, '42')},${accentAss},${hexToAssColor('#0A0A10', '50')},${hexToAssColor('#000000', '90')},0,0,0,0,100,100,0,0,1,1.6,1.2,5,60,60,0,1`,
    // Vector sparkle / sakura petal particle style
    `Style: Particle,Arial,20,${accentAss},${accentAss},${hexToAssColor('#FFFFFF', '40')},${hexToAssColor('#000000', 'FF')},0,0,0,0,100,100,0,0,1,0.5,0,5,0,0,0,1`,
  ];

  const head = [
    '[Script Info]',
    `Title: ${escapeAssText(project.title ?? project.id)}`,
    'ScriptType: v4.00+',
    `PlayResX: ${W}`,
    `PlayResY: ${H}`,
    'WrapStyle: 2',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    ...stylesBlock,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events: string[] = [];
  const textInline = hexToAssInline(style.textColor);
  const accentInline = hexToAssInline(style.accentColor);

  const appendBilingual = (start: number, end: number, seg: DubSegment, x: number, y: number, fadeMs = 220) => {
    if (!project.bilingual || !seg.text) return;
    const srcText = escapeAssText(seg.repairedSource || seg.text);
    if (!srcText) return;
    const srcLines = wrapSubtitleLines(srcText, Math.floor(maxChars * 1.35)).slice(0, 2).join('\\N');
    events.push(
      `Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},Bilingual,,0,0,0,,{\\an5\\pos(${x},${y})\\fad(${fadeMs},${fadeMs})}${srcLines}`,
    );
  };

  for (let i = 0; i < timings.length; i++) {
    const { start, end, seg } = timings[i];
    const dur = Math.max(0.25, end - start);
    const durMs = Math.round(dur * 1000);
    const rawTranslated = escapeAssText(seg.translated || seg.text || '');
    if (!rawTranslated) continue;

    const lines = wrapSubtitleLines(rawTranslated, maxChars);
    const body = lines.join('\\N');
    const midEnergy = sampleEnergy(music, (start + end) / 2);
    const isChorus = midEnergy >= 0.62;
    const bilY = Math.min(H - Math.round(fs * 0.6), yc + Math.round(fs * (lines.length > 1 ? 1.35 : 0.95)));

    // ------------------------------------------------------------------
    // 1. STATIC / CLEAN (dialogue or effect === 'none')
    // ------------------------------------------------------------------
    if (effect === 'none') {
      const fade = durMs > 450 ? '\\fad(110,110)' : '';
      const blur = style.boxStyle === 'none_glow' ? '\\blur1.2' : '';
      events.push(
        `Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,{\\an5\\pos(${cx},${yc})${fade}${blur}}${body}`,
      );
      appendBilingual(start, end, seg, cx, bilY, 110);
      continue;
    }

    // ------------------------------------------------------------------
    // 2. POETIC GLOW FLOAT (Cổ phong / Anime Hoa Đào)
    // ------------------------------------------------------------------
    if (effect === 'poetic_glow') {
      const fadeIn = Math.min(420, Math.round(durMs * 0.28));
      const fadeOut = Math.min(360, Math.round(durMs * 0.25));
      const drift = Math.round(fs * 0.34);
      const glowBlur = isChorus ? 11 : 7;
      const glowAlpha = isChorus ? '48' : '6E';
      const moveTag = `\\move(${cx},${yc + drift},${cx},${yc},0,${fadeIn + 120})`;
      events.push(
        `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},GlowBack,,0,0,0,,{\\an5${moveTag}\\fad(${fadeIn},${fadeOut})\\blur${glowBlur}\\alpha&H${glowAlpha}&}${body}`,
      );
      events.push(
        `Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,{\\an5${moveTag}\\fad(${fadeIn},${fadeOut})\\blur0.7}${body}`,
      );
      appendBilingual(start, end, seg, cx, bilY, fadeIn);
      continue;
    }

    // ------------------------------------------------------------------
    // 3. KARAOKE SMOOTH SWEEP (\kf)
    // ------------------------------------------------------------------
    if (effect === 'karaoke_sweep') {
      const kBody = buildKaraokeLine(lines, dur);
      const fadeIn = Math.min(260, Math.round(durMs * 0.2));
      const fadeOut = Math.min(260, Math.round(durMs * 0.2));
      events.push(
        `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},GlowBack,,0,0,0,,{\\an5\\pos(${cx},${yc})\\fad(${fadeIn},${fadeOut})\\blur8\\alpha&H70&}${body}`,
      );
      events.push(
        `Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},Karaoke,,0,0,0,,{\\an5\\pos(${cx},${yc})\\fad(${fadeIn},${fadeOut})\\blur0.6}${kBody}`,
      );
      appendBilingual(start, end, seg, cx, bilY, fadeIn);
      continue;
    }

    // ------------------------------------------------------------------
    // 4. BEAT PULSE SYNC (nhún đúng nhịp trống/bass từ audioBeats[])
    // ------------------------------------------------------------------
    if (effect === 'beat_pulse') {
      const beats = getBeatsInRange(music, start, end);
      // Fallback synthetic rhythm at BPM if beats array empty
      const bpm = music?.bpm || 110;
      const beatStep = 60 / bpm;
      const activeBeats =
        beats.length > 0
          ? beats
          : Array.from({ length: Math.min(7, Math.floor(dur / beatStep)) }, (_, k) => start + (k + 0.5) * beatStep);

      const pulsePeak = isChorus ? 111 : 107;
      const transforms = activeBeats
        .map((bt) => {
          const rel = Math.max(40, Math.round((bt - start) * 1000));
          return `\\t(${rel},${rel + 75},\\fscx${pulsePeak}\\fscy${pulsePeak}\\3c${accentInline})\\t(${rel + 75},${rel + 230},\\fscx100\\fscy100\\3c${hexToAssInline(style.outlineColor)})`;
        })
        .join('');
      const fade = `\\fad(${Math.min(220, Math.round(durMs * 0.2))},${Math.min(220, Math.round(durMs * 0.2))})`;
      events.push(
        `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},GlowBack,,0,0,0,,{\\an5\\pos(${cx},${yc})${fade}\\blur9\\alpha&H66&${transforms}}${body}`,
      );
      events.push(
        `Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,{\\an5\\pos(${cx},${yc})${fade}\\blur0.5${transforms}}${body}`,
      );
      appendBilingual(start, end, seg, cx, bilY, 180);
      continue;
    }

    // ------------------------------------------------------------------
    // 5. APPLE MUSIC DREAMY BLUR (Blur -> Sharp Focus Reveal)
    // ------------------------------------------------------------------
    if (effect === 'dreamy_blur') {
      const inMs = Math.min(480, Math.round(durMs * 0.32));
      const outStart = Math.max(inMs + 80, durMs - Math.min(420, Math.round(durMs * 0.28)));
      const drift = Math.round(fs * 0.28);
      const tag = `\\an5\\move(${cx},${yc + Math.round(drift * 0.6)},${cx},${yc - Math.round(drift * 0.4)},0,${durMs})\\fad(${inMs},${Math.max(180, durMs - outStart)})\\blur10\\fscx93\\fscy93\\t(0,${inMs},\\blur0.6\\fscx100\\fscy100)\\t(${outStart},${durMs},\\blur7\\fscx103\\fscy103)`;
      events.push(`Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},GlowBack,,0,0,0,,{${tag}\\alpha&H72&}${body}`);
      events.push(`Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,{${tag}}${body}`);
      appendBilingual(start, end, seg, cx, bilY, inMs);
      continue;
    }

    // ------------------------------------------------------------------
    // 6. WORD-POP NĂNG ĐỘNG (TikTok / Shorts / EDM)
    // ------------------------------------------------------------------
    if (effect === 'word_pop') {
      const flatWords = lines.flatMap((ln, li) =>
        ln
          .split(' ')
          .filter(Boolean)
          .map((w, wi, arr) => ({ w, br: wi === arr.length - 1 && li < lines.length - 1 })),
      );
      const totalWeight = flatWords.reduce((s, x) => s + Math.max(1.2, x.w.length + 0.7), 0) || 1;
      let cursorSec = start;
      for (let wi = 0; wi < flatWords.length; wi++) {
        const weight = Math.max(1.2, flatWords[wi].w.length + 0.7);
        const wStart = cursorSec;
        const wEnd = wi === flatWords.length - 1 ? end : Math.min(end, cursorSec + (weight / totalWeight) * dur);
        cursorSec = wEnd;
        const renderedLine = flatWords
          .map((item, idx) => {
            const sep = item.br ? '\\N' : idx === flatWords.length - 1 ? '' : ' ';
            if (idx === wi) {
              return `{\\c${accentInline}\\fscx116\\fscy116\\t(0,110,\\fscx106\\fscy106)}${item.w}{\\c${textInline}\\fscx100\\fscy100}${sep}`;
            }
            return `${item.w}${sep}`;
          })
          .join('');
        events.push(
          `Dialogue: 1,${formatAssTime(wStart)},${formatAssTime(wEnd)},Default,,0,0,0,,{\\an5\\pos(${cx},${yc})}${renderedLine}`,
        );
      }
      appendBilingual(start, end, seg, cx, bilY, 120);
      continue;
    }

    // ------------------------------------------------------------------
    // 7. SPARKLE / SAKURA PETAL DRIFT (Hoa rơi + Lấp lánh vector \p1)
    // ------------------------------------------------------------------
    if (effect === 'sparkle_drift') {
      const fadeIn = Math.min(380, Math.round(durMs * 0.25));
      const fadeOut = Math.min(340, Math.round(durMs * 0.25));
      const drift = Math.round(fs * 0.26);
      const moveTag = `\\move(${cx},${yc + drift},${cx},${yc},0,${fadeIn + 100})`;
      events.push(
        `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},GlowBack,,0,0,0,,{\\an5${moveTag}\\fad(${fadeIn},${fadeOut})\\blur10\\alpha&H55&}${body}`,
      );
      events.push(
        `Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,{\\an5${moveTag}\\fad(${fadeIn},${fadeOut})\\blur0.6}${body}`,
      );
      // Spawn drifting ASS vector petals & 4-point sparkles around the text box
      const rand = mulberry32(seg.id * 9781 + 31);
      const count = isChorus ? 10 : 6;
      const spreadX = Math.round(Math.min(W * 0.42, Math.max(160, rawTranslated.length * fs * 0.24)));
      const petalShape = 'm 0 -7 b 5 -5 7 2 0 8 b -7 2 -5 -5 0 -7';
      const starShape = 'm 0 -8 l 2 -2 l 8 0 l 2 2 l 0 8 l -2 2 l -8 0 l -2 -2';
      for (let p = 0; p < count; p++) {
        const isStar = p % 2 === 0;
        const sx = cx + Math.round((rand() * 2 - 1) * spreadX);
        const sy = yc + Math.round((rand() * 2 - 1) * fs * 0.85);
        const ex = sx + Math.round((rand() * 2 - 0.6) * 85);
        const ey = sy + Math.round((isStar ? -1 : 1) * (35 + rand() * 65));
        const pStart = start + rand() * Math.min(0.6, dur * 0.35);
        const pEnd = Math.min(end, pStart + Math.max(0.7, dur * (0.55 + rand() * 0.4)));
        const sc = Math.round(55 + rand() * 70);
        const rot0 = Math.round(rand() * 180);
        const rot1 = rot0 + Math.round(90 + rand() * 140);
        const col = isStar ? hexToAssInline('#FFF7DC') : accentInline;
        events.push(
          `Dialogue: 2,${formatAssTime(pStart)},${formatAssTime(pEnd)},Particle,,0,0,0,,{\\an5\\move(${sx},${sy},${ex},${ey})\\fad(260,320)\\blur2.2\\c${col}\\fscx${sc}\\fscy${sc}\\frz${rot0}\\t(\\frz${rot1})\\p1}${isStar ? starShape : petalShape}{\\p0}`,
        );
      }
      appendBilingual(start, end, seg, cx, bilY, fadeIn);
      continue;
    }

    // ------------------------------------------------------------------
    // 8. VERTICAL POETIC CALLIGRAPHY (Chữ dọc cổ phong bên cạnh khung)
    // ------------------------------------------------------------------
    if (effect === 'vertical_poetic') {
      const vRows = buildVerticalLines(rawTranslated);
      const vFs = Math.max(18, Math.round(fs * 0.84));
      const colX = style.verticalSide === 'left' ? Math.round(W * 0.14) : Math.round(W * 0.86);
      const colY = Math.round(H * 0.48);
      const vBody = vRows.join('\\N');
      const fadeIn = Math.min(420, Math.round(durMs * 0.28));
      const fadeOut = Math.min(360, Math.round(durMs * 0.25));
      const ruleX = style.verticalSide === 'left' ? colX + Math.round(vFs * 1.45) : colX - Math.round(vFs * 1.45);
      const ruleH = Math.min(Math.round(H * 0.56), Math.max(120, Math.round(vRows.length * vFs * 1.15)));
      const halfRule = Math.round(ruleH / 2);
      // Thin poetic vertical gold/accent ink line beside the column
      events.push(
        `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},Particle,,0,0,0,,{\\an5\\pos(${ruleX},${colY})\\fad(${fadeIn},${fadeOut})\\c${accentInline}\\alpha&H55&\\blur0.8\\p1}m 0 ${-halfRule} l 2 ${-halfRule} l 2 ${halfRule} l 0 ${halfRule}{\\p0}`,
      );
      events.push(
        `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},GlowBack,,0,0,0,,{\\an5\\fs${vFs}\\move(${colX},${colY + 14},${colX},${colY},0,${fadeIn})\\fad(${fadeIn},${fadeOut})\\blur9\\alpha&H5C&}${vBody}`,
      );
      events.push(
        `Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,{\\an5\\fs${vFs}\\move(${colX},${colY + 14},${colX},${colY},0,${fadeIn})\\fad(${fadeIn},${fadeOut})\\blur0.5}${vBody}`,
      );
      appendBilingual(start, end, seg, cx, Math.round(H * 0.9), fadeIn);
      continue;
    }

    // ------------------------------------------------------------------
    // 9. CHORUS GRADIENT SHIFT (Đổi sắc & tỏa sáng bùng nổ lúc điệp khúc)
    // ------------------------------------------------------------------
    if (effect === 'chorus_gradient') {
      const fadeIn = Math.min(320, Math.round(durMs * 0.22));
      const fadeOut = Math.min(300, Math.round(durMs * 0.22));
      const halfMs = Math.round(durMs * 0.55);
      const chorusColor = isChorus ? accentInline : textInline;
      const glowBlur = isChorus ? 13 : 5;
      const glowAlpha = isChorus ? '38' : '82';
      const breathe = isChorus ? `\\t(0,${halfMs},\\fscx104\\fscy104\\c${accentInline})\\t(${halfMs},${durMs},\\fscx100\\fscy100\\c${textInline})` : `\\c${textInline}`;
      events.push(
        `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},GlowBack,,0,0,0,,{\\an5\\pos(${cx},${yc})\\fad(${fadeIn},${fadeOut})\\blur${glowBlur}\\alpha&H${glowAlpha}&\\c${chorusColor}}${body}`,
      );
      events.push(
        `Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,{\\an5\\pos(${cx},${yc})\\fad(${fadeIn},${fadeOut})\\blur0.5${breathe}}${body}`,
      );
      appendBilingual(start, end, seg, cx, bilY, fadeIn);
      continue;
    }

    // ------------------------------------------------------------------
    // 10. APPLE MUSIC DUAL-LINE ACTIVE + NEXT PREVIEW (2 dòng)
    // ------------------------------------------------------------------
    if (effect === 'dual_line_active') {
      const fadeIn = Math.min(280, Math.round(durMs * 0.2));
      const fadeOut = Math.min(240, Math.round(durMs * 0.2));
      const activeY = Math.max(Math.round(fs * 1.4), yc - Math.round(fs * 0.58));
      const nextY = Math.min(H - Math.round(fs * 0.8), yc + Math.round(fs * (lines.length > 1 ? 1.15 : 0.72)));
      const slideIn = `\\move(${cx},${activeY + Math.round(fs * 0.38)},${cx},${activeY},0,${fadeIn + 60})`;

      // Active glowing line (top)
      events.push(
        `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},GlowBack,,0,0,0,,{\\an5${slideIn}\\fad(${fadeIn},${fadeOut})\\blur9\\alpha&H58&}${body}`,
      );
      events.push(
        `Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,{\\an5${slideIn}\\fad(${fadeIn},${fadeOut})\\blur0.5}${body}`,
      );

      // Upcoming dimmed preview line (bottom) if next line starts within 5s
      const nxt = timings[i + 1];
      if (nxt && nxt.start - end <= 5.0) {
        const nxtText = escapeAssText(nxt.seg.translated || nxt.seg.text || '');
        if (nxtText) {
          const nxtBody = wrapSubtitleLines(nxtText, Math.round(maxChars * 1.15)).slice(0, 1).join('');
          events.push(
            `Dialogue: 1,${formatAssTime(start)},${formatAssTime(end)},NextPreview,,0,0,0,,{\\an5\\pos(${cx},${nextY})\\fad(${fadeIn},${fadeOut})\\blur1.0}${nxtBody}`,
          );
        }
      }
      continue;
    }
  }

  return [...head, ...events, ''].join('\n');
}
