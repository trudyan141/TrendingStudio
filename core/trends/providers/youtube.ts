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
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  const s = String(raw ?? '').trim().toUpperCase();
  if (!s || /\bNO VIEWS?\b|KHÔNG CÓ LƯỢT XEM/.test(s)) return 0;

  // Match Vietnamese/English compact counts: "1,4 TR", "98 N", "12.5K", "128.387 lượt xem", "514,243 views"
  const m = /([\d.,]+)\s*(TR(?:IỆU)?|TỶ|NGHÌN|[KMBNT])?(?![A-ZÀ-Ỹ])/i.exec(s);
  if (!m) return 0;
  let numStr = m[1];
  const unit = (m[2] ?? '').toUpperCase();

  if (unit) {
    // With unit suffix ("1,4 Tr", "12,5K"): comma is decimal separator unless thousands
    if (/^\d{1,3}(,\d{3})+$/.test(numStr)) numStr = numStr.replace(/,/g, '');
    else if (/^\d{1,3}(\.\d{3})+$/.test(numStr)) numStr = numStr.replace(/\./g, '');
    else numStr = numStr.replace(/,/g, '.');
  } else {
    // Plain integer count: "128.387" (VI dot thousands) or "514,243" (EN comma thousands)
    if (/^\d{1,3}(\.\d{3})+$/.test(numStr)) numStr = numStr.replace(/\./g, '');
    else if (/^\d{1,3}(,\d{3})+$/.test(numStr)) numStr = numStr.replace(/,/g, '');
    else numStr = numStr.replace(/[.,]/g, '');
  }

  const n = Number(numStr);
  if (!Number.isFinite(n)) return 0;
  if (unit === 'K' || unit === 'N' || unit === 'NGHÌN') return Math.round(n * 1_000);
  if (unit === 'M' || unit === 'TR' || unit === 'TRIỆU') return Math.round(n * 1_000_000);
  if (unit === 'B' || unit === 'T' || unit === 'TỶ') return Math.round(n * 1_000_000_000);
  return Math.round(n);
}

function parseRelativeAgeHours(raw: string): number | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  // Support full + compact EN ("10y ago", "4d ago", "3mo ago", "2w ago", "5h ago"), VI, and CJK units.
  // Order multi-char units (mo/min/month) before single-char units (m).
  const m =
    /(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|wks?|months?|mons?|mo|years?|yrs?|giây|phút|giờ|ngày|tuần|tháng|năm|秒|分钟|小时|天|周|个月|年|s|m|h|d|w|y)(?![a-zà-ỹ])/i.exec(
      s
    );
  if (!m) return null;
  const val = Number(m[1]);
  if (!Number.isFinite(val) || val < 0) return null;
  const u = m[2].toLowerCase();
  if (u === 's' || u.startsWith('sec') || u === 'giây' || u === '秒') return 1;
  if (u === 'm' || u.startsWith('min') || u === 'phút' || u === '分钟') return 1;
  if (u === 'h' || u.startsWith('hr') || u.startsWith('hour') || u === 'giờ' || u === '小时') return Math.max(1, val);
  if (u === 'd' || u.startsWith('day') || u === 'ngày' || u === '天') return Math.max(1, val) * 24;
  if (u === 'w' || u.startsWith('wk') || u.startsWith('week') || u === 'tuần' || u === '周') return Math.max(1, val) * 168;
  if (u === 'mo' || u.startsWith('mon') || u === 'tháng' || u === '个月') return Math.max(1, val) * 720;
  if (u === 'y' || u.startsWith('yr') || u.startsWith('year') || u === 'năm' || u === '年') return Math.max(1, val) * 8760;
  return null;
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
  const publishedAfter = new Date(Date.now() - 14 * 86_400_000).toISOString();
  const endpoint = query
    ? `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=viewCount&publishedAfter=${encodeURIComponent(publishedAfter)}&maxResults=${limit}&regionCode=${gl}&q=${encodeURIComponent(query)}&key=${encodeURIComponent(apiKey)}`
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
  const searchQuery = query ? `${query} shorts` : 'psychology facts finance explained';
  const { stdout } = await execFileAsync(
    bin,
    ['--flat-playlist', '--dump-json', `ytsearchdate${Math.min(12, limit)}:${searchQuery}`],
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
      const ts = Number(d.timestamp ?? d.release_timestamp ?? 0);
      const upStr = String(d.upload_date ?? '');
      const publishedAt =
        ts > 0
          ? new Date(ts * 1000).toISOString()
          : /^\d{8}$/.test(upStr)
            ? `${upStr.slice(0, 4)}-${upStr.slice(4, 6)}-${upStr.slice(6, 8)}T12:00:00Z`
            : '';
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
        publishedAt,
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
      ? [cleanQuery, `${cleanQuery} #shorts`]
      : region === 'VN'
        ? ['sự thật thú vị', 'tài chính kinh tế', 'lịch sử tâm lý']
        : ['finance explained', 'science history', 'psychology explained'];

    const candidates: Array<{ item: RawTrendItem; ageH: number }> = [];
    const seen = new Set<string>();
    const minViews = cleanQuery ? 200 : 1_000;

    const collectWindow = async (uploadDate: 'week' | 'month') => {
      for (const q of queries) {
        if (candidates.length >= limit * 2) break;
        const search = await yt.search(q, { type: 'video', upload_date: uploadDate });
        for (const node of search.results) {
          const r = node as unknown as Record<string, unknown>;
          const id = String(r.video_id ?? r.content_id ?? r.id ?? '').trim();
          if (!/^[a-zA-Z0-9_-]{11}$/.test(id) || seen.has(id)) continue;

          const titleObj = r.title as { text?: string } | undefined;
          const authorObj = r.author as { name?: string; id?: string; url?: string } | undefined;
          const viewObj = r.view_count as { text?: string } | undefined;
          const shortViewObj = r.short_view_count as { text?: string } | undefined;
          const pubObj = r.published as { text?: string } | undefined;
          const durObj = r.duration as { seconds?: number; text?: string } | undefined;
          const thumbs = r.thumbnails as Array<{ url?: string }> | undefined;

          const title = (titleObj?.text ?? '').trim();
          const views = parseCompactCount(viewObj?.text ?? shortViewObj?.text ?? 0);
          const ageH = parseRelativeAgeHours(pubObj?.text ?? '');
          // Reject undated/unparseable nodes or stale >35d videos so old clips never fake trending!
          if (!title || views < minViews || ageH === null || ageH > 35 * 24) continue;
          seen.add(id);

          const durationSec = durObj?.seconds ? Math.round(durObj.seconds) : parseDurationSec(durObj?.text);
          const hashtags = [...title.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase());

          candidates.push({
            ageH,
            item: {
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
            },
          });
        }
      }
    };

    await collectWindow('week');
    if (candidates.length < Math.min(6, limit)) {
      await collectWindow('month');
    }

    // Rank fresh candidates by VPH (views / ageHours) so actual viral videos rise to the top
    const collected = candidates
      .sort((a, b) => b.item.views / Math.max(1, b.ageH) - a.item.views / Math.max(1, a.ageH))
      .slice(0, limit)
      .map((c) => c.item);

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
