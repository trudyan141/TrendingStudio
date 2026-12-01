/**
 * 0-Token Official & Synced Lyrics Lookup via LRCLIB (https://lrclib.net)
 * Open-source, free, no API key required. Supports EN/ZH/JA/KO/VI songs.
 */

export interface LrcLibTrack {
  id: number;
  trackName: string;
  artistName: string;
  albumName: string;
  duration: number;
  instrumental: boolean;
  plainLyrics: string;
  syncedLyrics: string;
}

export interface ParsedLrcLine {
  start: number;
  end: number;
  text: string;
}

export async function searchLrcLib(query: string, limit = 8): Promise<LrcLibTrack[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `https://lrclib.net/api/search?q=${encodeURIComponent(q)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10_000);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'TrendingStudio/0.2 (https://github.com/trending-studio)',
        Accept: 'application/json',
      },
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error(`LRCLIB HTTP ${res.status}`);
    const data = (await res.json()) as Array<Record<string, unknown>>;
    if (!Array.isArray(data)) return [];
    return data
      .filter((x) => !x.instrumental && (typeof x.syncedLyrics === 'string' || typeof x.plainLyrics === 'string'))
      .slice(0, limit)
      .map((x) => ({
        id: Number(x.id) || 0,
        trackName: String(x.trackName ?? '').trim(),
        artistName: String(x.artistName ?? '').trim(),
        albumName: String(x.albumName ?? '').trim(),
        duration: Number(x.duration) || 0,
        instrumental: Boolean(x.instrumental),
        plainLyrics: String(x.plainLyrics ?? '').trim(),
        syncedLyrics: String(x.syncedLyrics ?? '').trim(),
      }));
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Parse standard LRC timestamps (`[mm:ss.xx] line`) into sorted segments with clean end times.
 */
export function parseSyncedLrc(lrc: string, totalDurationSec?: number): ParsedLrcLine[] {
  const raw: Array<{ start: number; text: string }> = [];
  const lineRe = /^((?:\[\d{1,2}:\d{2}(?:\.\d{1,3})?\])+)(.*)$/;
  const tagRe = /\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const row of lrc.split(/\r?\n/)) {
    const m = lineRe.exec(row.trim());
    if (!m) continue;
    const text = m[2].trim();
    if (!text) continue;
    // Skip LRC metadata lines like "作词 : ..." only if pure credits? Keep lyrics intact.
    let tm: RegExpExecArray | null;
    tagRe.lastIndex = 0;
    while ((tm = tagRe.exec(m[1])) !== null) {
      const mins = Number(tm[1]);
      const secs = Number(tm[2]);
      const fracStr = tm[3] ?? '0';
      const frac = fracStr.length === 3 ? Number(fracStr) / 1000 : Number(fracStr) / Math.pow(10, fracStr.length);
      raw.push({ start: Number((mins * 60 + secs + frac).toFixed(2)), text });
    }
  }

  raw.sort((a, b) => a.start - b.start);
  const out: ParsedLrcLine[] = [];
  for (let i = 0; i < raw.length; i++) {
    const cur = raw[i];
    const next = raw[i + 1];
    const fallbackEnd = totalDurationSec && totalDurationSec > cur.start ? Math.min(totalDurationSec, cur.start + 4.5) : cur.start + 4.0;
    const end = next ? Math.max(cur.start + 0.45, Math.min(cur.start + 6.5, Number((next.start - 0.05).toFixed(2)))) : Number(fallbackEnd.toFixed(2));
    out.push({ start: cur.start, end, text: cur.text });
  }
  return out;
}
