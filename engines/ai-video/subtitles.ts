import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { Timeline } from '../postprocess/tts_pipeline.js';
import type { AiSubtitleStyle } from './schema.js';

function formatAssTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.min(99, Math.round((safe - Math.floor(safe)) * 100));
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

function escapeAssText(txt: string): string {
  return txt.replace(/\\/g, '\\\\').replace(/\{/g, '(').replace(/\}/g, ')').replace(/\r?\n/g, ' ');
}

export function writeAssSubtitles(
  timeline: Timeline,
  outAssPath: string,
  style: AiSubtitleStyle
): string | null {
  if (style === 'none' || !timeline.subtitleChunks?.length) {
    return null;
  }

  const borderStyle = style === 'clean_pill' ? 3 : 1;
  const outline = style === 'clean_pill' ? 14 : 6;
  const shadow = style === 'clean_pill' ? 0 : 2;
  const backColor = style === 'clean_pill' ? '&HB80A0E17' : '&H90080C14';

  const header = [
    '[Script Info]',
    `Title: ${escapeAssText(timeline.title)}`,
    'ScriptType: v4.00+',
    'PlayResX: 1080',
    'PlayResY: 1920',
    'WrapStyle: 1',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,Arial,74,&H00FFFFFF,&H001BB8F5,${backColor},${backColor},-1,0,0,0,100,100,0,0,${borderStyle},${outline},${shadow},2,72,72,320,1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events: string[] = [];
  const allWords = timeline.allWords ?? [];

  for (const chunk of timeline.subtitleChunks) {
    const chunkWords = allWords.filter(
      (w) => w.start >= chunk.start - 0.06 && w.end <= chunk.end + 0.08
    );

    if (style === 'karaoke_gold' && chunkWords.length >= 2) {
      for (let wi = 0; wi < chunkWords.length; wi++) {
        const w = chunkWords[wi];
        const segStart = wi === 0 ? chunk.start : w.start;
        const nextWord = chunkWords[wi + 1];
        const segEnd =
          wi === chunkWords.length - 1
            ? Math.max(w.end, chunk.end)
            : Math.max(segStart + 0.04, Math.min(chunk.end, nextWord.start));

        const line = chunkWords
          .map((item, idx) => {
            const clean = escapeAssText(item.text);
            return idx === wi
              ? `{\\c&H001BB8F5&}${clean}{\\c&H00FFFFFF&}`
              : clean;
          })
          .join(' ');

        events.push(
          `Dialogue: 0,${formatAssTime(segStart)},${formatAssTime(segEnd)},Default,,0,0,0,,${line}`
        );
      }
    } else {
      events.push(
        `Dialogue: 0,${formatAssTime(chunk.start)},${formatAssTime(chunk.end)},Default,,0,0,0,,${escapeAssText(chunk.text)}`
      );
    }
  }

  mkdirSync(dirname(outAssPath), { recursive: true });
  writeFileSync(outAssPath, [...header, ...events, ''].join('\n'), 'utf8');
  return outAssPath;
}
