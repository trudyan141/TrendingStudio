import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { Innertube, Log } from 'youtubei.js';
import type { ProviderStatus, RawTrendItem } from '../types.js';

Log.setLevel(Log.Level.NONE);

const execFileAsync = promisify(execFile);
const channelMedianCache = new Map<string, number>();

function parseCompactCount(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const s = String(raw ?? '').trim().toUpperCase().replace(/,/g, '');
  if (!s) return 0;
  const m = /([\d.]+)\s*([KMB])?/.exec(s);
  if (!m) return 0;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return 0;
  if (m[2] === 'K') return Math.round(n * 1_000);
  if (m[2] === 'M') return Math.round(n * 1_000_000);
  if (m[2] === 'B') return Math.round(n * 1_000_000_000);
  return Math.round(n);
}

function parseRelativeAgeHours(raw: string): number {
  const s = raw.toLowerCase();
  const m = /(\d+)\s*(second|sec|minute|min|hour|hr|day|week|month|year|giây|phút|giờ|ngày|tuần|tháng|năm)/.exec(s);
  if (!m) return 48;
  const val = Number(m[1]);
  const u = m[2];
  if (u.startsWith('sec') || u === 'giây' || u.startsWith('min') || u === 'phút') return 1;
  if (u.startsWith('hour') || u === 'hr' || u === 'giờ') return Math.max(1, val);
  if (u.startsWith('day') || u === 'ngày') return val * 24;
  if (u.startsWith('week') || u === 'tuần') return val * 168;
  if (u.startsWith('month') || u === 'tháng') return val * 720;
  return val * 8760;
}

function parseDurationSec(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  const s = String(raw ?? '').trim();
  if (!s) return 45;
  const parts = s.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 45;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 45;
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

async function computeChannelMedian(yt: Innertube, channelId: string): Promise<number | undefined> {
  if (!channelId) return undefined;
  if (channelMedianCache.has(channelId)) return channelMedianCache.get(channelId);
  try {
    const ch = await Promise.race([
      yt.getChannel(channelId),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('channel timeout')), 3500)),
    ]);
    const vids = ch.videos ?? [];
    const counts = vids
      .slice(0, 12)
      .map((v) => {
        const rec = v as unknown as { view_count?: { text?: string }; short_view_count?: { text?: string } };
        return parseCompactCount(rec.view_count?.text ?? rec.short_view_count?.text ?? 0);
      })
      .filter((n) => n > 0);
    if (counts.length >= 3) {
      const med = median(counts);
      channelMedianCache.set(channelId, med);
      return med;
    }
  } catch {
    // ignore per-channel failures
  }
  return undefined;
}

async function scanViaYouTubeDataApi(apiKey: string, region: string, query: string, limit: number): Promise<RawTrendItem[]> {
  const gl = region === 'VN' || region === 'US' ? region : 'US';
  const endpoint = query
    ? `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoDuration=short&order=viewCount&maxResults=${limit}&regionCode=${gl}&q=${encodeURIComponent(query)}&key=${encodeURIComponent(apiKey)}`
    : `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&chart=mostPopular&maxResults=${limit}&regionCode=${gl}&key=${encodeURIComponent(apiKey)}`;

  const r = await fetch(endpoint, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`YouTube Data API HTTP ${r.status}`);
  const data = (await r.json()) as { items?: Array<Record<string, unknown>> };
  const items = data.items ?? [];

  if (query && items.length > 0) {
    const ids = items
      .map((x) => String((x.id as { videoId?: string })?.videoId ?? ''))
      .filter(Boolean)
      .slice(0, limit);
    if (ids.length === 0) return [];
    const detailUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${ids.join(',')}&key=${encodeURIComponent(apiKey)}`;
    const dr = await fetch(detailUrl, { signal: AbortSignal.timeout(8000) });
    if (dr.ok) {
      const dData = (await dr.json()) as { items?: Array<Record<string, unknown>> };
      return (dData.items ?? []).map((v) => mapApiVideoItem(v, gl));
    }
  }
  return items.map((v) => mapApiVideoItem(v, gl));
}

function mapApiVideoItem(v: Record<string, unknown>, region: string): RawTrendItem {
  const id = String(typeof v.id === 'string' ? v.id : (v.id as { videoId?: string })?.videoId ?? '');
  const snip = (v.snippet ?? {}) as Record<string, unknown>;
  const stats = (v.statistics ?? {}) as Record<string, unknown>;
  const content = (v.contentDetails ?? {}) as Record<string, unknown>;
  const thumbs = (snip.thumbnails ?? {}) as Record<string, { url?: string }>;
  const isoDur = String(content.duration ?? 'PT45S');
  const dm = /PT(?:(\d+)M)?(?:(\d+)S)?/.exec(isoDur);
  const durationSec = dm ? (Number(dm[1] ?? 0) * 60 + Number(dm[2] ?? 0)) || 45 : 45;
  const views = Number(stats.viewCount ?? 0) || 0;
  const likes = Number(stats.likeCount ?? Math.round(views * 0.045)) || 0;
  const comments = Number(stats.commentCount ?? Math.round(views * 0.004)) || 0;
  const tags = Array.isArray(snip.tags) ? (snip.tags as string[]).slice(0, 6) : [];
  return {
    id: `yt_${id}`,
    platform: 'youtube',
    tier: 'priority',
    title: String(snip.title ?? 'YouTube Video'),
    description: String(snip.description ?? '').slice(0, 260),
    url: durationSec <= 65 ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
    thumbnail: thumbs.high?.url ?? thumbs.medium?.url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    author: String(snip.channelTitle ?? 'YouTube Creator'),
    channelId: String(snip.channelId ?? ''),
    publishedAt: String(snip.publishedAt ?? new Date().toISOString()),
    durationSec,
    category: 'YouTube',
    region,
    hashtags: tags,
    views,
    likes,
    comments,
    shares: Math.round(views * 0.008),
  };
}

async function scanViaYtDlp(query: string, limit: number, region: string): Promise<RawTrendItem[]> {
  const venvBin = resolve(process.cwd(), '.venv/bin/yt-dlp');
  const bin = existsSync(venvBin) ? venvBin : 'yt-dlp';
  const searchQuery = query ? `${query} shorts` : 'psychology facts history paradox shorts';
  const { stdout } = await execFileAsync(
    bin,
    ['--flat-playlist', '--dump-json', `ytsearch${Math.min(12, limit)}:${searchQuery}`],
    { timeout: 15_000, maxBuffer: 4 * 1024 * 1024 }
  );
  const out: RawTrendItem[] = [];
  for (const line of stdout.split('\n').filter(Boolean)) {
    try {
      const d = JSON.parse(line) as Record<string, unknown>;
      const id = String(d.id ?? '');
      if (!id) continue;
      const dur = Number(d.duration ?? 45) || 45;
      const views = Number(d.view_count ?? 0) || 0;
      out.push({
        id: `yt_${id}`,
        platform: 'youtube',
        tier: 'priority',
        title: String(d.title ?? 'YouTube Video'),
        description: String(d.description ?? '').slice(0, 220),
        url: dur <= 65 ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        author: String(d.channel ?? d.uploader ?? 'YouTube Creator'),
        channelId: String(d.channel_id ?? ''),
        publishedAt: new Date(Date.now() - 36 * 3600_000).toISOString(),
        durationSec: dur,
        category: dur <= 65 ? 'Shorts' : 'Video',
        region,
        hashtags: [],
        views,
        likes: Math.round(views * 0.045),
        comments: Math.round(views * 0.004),
        shares: Math.round(views * 0.008),
      });
    } catch {
      // skip malformed line
    }
  }
  return out;
}

export async function scanYouTubeTrends(opts: {
  query?: string;
  region?: string;
  limit?: number;
  apiKey?: string;
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const limit = Math.min(25, Math.max(6, opts.limit ?? 16));
  const region = (opts.region || 'VN').toUpperCase();
  const cleanQuery = (opts.query ?? '').replace(/[+!]\S+/g, '').trim();

  if (opts.apiKey) {
    try {
      const items = await scanViaYouTubeDataApi(opts.apiKey, region, cleanQuery, limit);
      if (items.length > 0) {
        return {
          items,
          status: { platform: 'youtube', ok: true, count: items.length, source: 'YouTube Data API v3', durationMs: Date.now() - start },
        };
      }
    } catch {
      // fall through to youtubei.js
    }
  }

  try {
    const yt = await Innertube.create({
      lang: region === 'VN' ? 'vi' : 'en',
      location: region === 'VN' || region === 'US' ? region : 'US',
      retrieve_player: false,
    });

    const queries = cleanQuery
      ? [`${cleanQuery} #shorts`, cleanQuery]
      : region === 'VN'
        ? ['sự thật thú vị tâm lý lịch sử #shorts', 'tài chính kinh tế giải thích #shorts']
        : ['psychology paradox facts #shorts', 'finance data explained #shorts'];

    const collected: RawTrendItem[] = [];
    const seen = new Set<string>();

    for (const q of queries) {
      if (collected.length >= limit) break;
      const search = await yt.search(q, { type: 'video' });
      for (const node of search.results) {
        if (collected.length >= limit) break;
        const r = node as unknown as Record<string, unknown>;
        const id = String(r.video_id ?? r.content_id ?? r.id ?? '');
        if (!id || seen.has(id)) continue;
        seen.add(id);

        const titleObj = r.title as { text?: string } | undefined;
        const authorObj = r.author as { name?: string; id?: string; url?: string } | undefined;
        const viewObj = r.view_count as { text?: string } | undefined;
        const shortViewObj = r.short_view_count as { text?: string } | undefined;
        const pubObj = r.published as { text?: string } | undefined;
        const durObj = r.duration as { seconds?: number; text?: string } | undefined;
        const thumbs = r.thumbnails as Array<{ url?: string }> | undefined;

        const views = parseCompactCount(viewObj?.text ?? shortViewObj?.text ?? 0);
        if (views <= 0) continue;
        const durationSec = durObj?.seconds ? Math.round(durObj.seconds) : parseDurationSec(durObj?.text);
        const ageH = parseRelativeAgeHours(pubObj?.text ?? '2 days ago');
        const title = titleObj?.text ?? String(r.title ?? 'YouTube Video');
        const hashtags = [...title.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase());

        collected.push({
          id: `yt_${id}`,
          platform: 'youtube',
          tier: 'priority',
          title,
          description: String((r.description_snippet as { text?: string })?.text ?? '').slice(0, 240),
          url: durationSec <= 65 ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
          thumbnail: thumbs?.[0]?.url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
          author: authorObj?.name ?? 'YouTube Creator',
          authorUrl: authorObj?.url,
          channelId: authorObj?.id ?? '',
          publishedAt: new Date(Date.now() - ageH * 3600_000).toISOString(),
          durationSec,
          category: durationSec <= 65 ? 'Shorts' : 'Explainer',
          region,
          hashtags,
          views,
          likes: Math.round(views * 0.048),
          comments: Math.round(views * 0.004),
          shares: Math.round(views * 0.009),
        });
      }
    }

    // Compute real channel medians for top 5 candidates (bounded concurrency)
    await Promise.allSettled(
      collected.slice(0, 5).map(async (item) => {
        if (!item.channelId) return;
        const med = await computeChannelMedian(yt, item.channelId);
        if (med) item.channelMedianViews = med;
      })
    );

    if (collected.length > 0) {
      return {
        items: collected,
        status: {
          platform: 'youtube',
          ok: true,
          count: collected.length,
          source: 'YouTube.js (Innertube 0-Key)',
          durationMs: Date.now() - start,
        },
      };
    }
    throw new Error('Innertube returned 0 parsed videos');
  } catch (err) {
    // fallback to yt-dlp search
    try {
      const items = await scanViaYtDlp(cleanQuery, limit, region);
      return {
        items,
        status: {
          platform: 'youtube',
          ok: items.length > 0,
          count: items.length,
          source: 'yt-dlp fallback',
          error: items.length === 0 ? (err as Error).message : undefined,
          durationMs: Date.now() - start,
        },
      };
    } catch (dlErr) {
      return {
        items: [],
        status: {
          platform: 'youtube',
          ok: false,
          count: 0,
          source: 'youtubei.js + yt-dlp',
          error: (dlErr as Error).message,
          durationMs: Date.now() - start,
        },
      };
    }
  }

  return {
    items: [],
    status: { platform: 'youtube', ok: false, count: 0, source: 'youtubei.js', error: 'No items returned', durationMs: Date.now() - start },
  };
}
