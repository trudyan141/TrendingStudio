import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { Innertube, Log } from 'youtubei.js';
import type { NicheSpec, ProviderStatus, RawTrendItem } from '../types.js';
import { resolveNicheQueriesForRegion } from '../niches.js';
import { getRegionLang } from '../regions.js';

Log.setLevel(Log.Level.NONE);

const execFileAsync = promisify(execFile);
const channelMedianCache = new Map<string, number>();
const innertubePool = new Map<string, Promise<Innertube>>();

async function getInnertube(location: string, lang: string): Promise<Innertube> {
  const key = `${location.toUpperCase()}:${lang}`;
  let pending = innertubePool.get(key);
  if (!pending) {
    pending = Innertube.create({
      lang,
      location: location.toUpperCase(),
      retrieve_player: false,
    }).catch((err) => {
      innertubePool.delete(key);
      throw err;
    });
    innertubePool.set(key, pending);
  }
  return pending;
}

export function parseCompactCount(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  const s = String(raw ?? '').trim().toUpperCase();
  if (!s || /\bNO VIEWS?\b|KHÔNG CÓ LƯỢT XEM/.test(s)) return 0;

  // Handle CJK units (万 = 10,000, 億/亿 = 100,000,000, 만 = 10,000, 억 = 100,000,000, 천 = 1,000)
  const cjk = /([\d.,]+)\s*(万|億|亿|만|억|천|千)/.exec(s);
  if (cjk) {
    const n = Number(cjk[1].replace(/,/g, ''));
    if (Number.isFinite(n)) {
      const u = cjk[2];
      if (u === '万' || u === '만') return Math.round(n * 10_000);
      if (u === '億' || u === '亿' || u === '억') return Math.round(n * 100_000_000);
      if (u === '천' || u === '千') return Math.round(n * 1_000);
    }
  }

  // Match Vietnamese/English/European compact counts: "1,4 TR", "98 N", "12.5K", "128.387 lượt xem", "514,243 views"
  const m = /([\d.,]+)\s*(TR(?:IỆU)?|TỶ|NGHÌN|[KMBNT])?(?![A-ZÀ-Ỹ])/i.exec(s);
  if (!m) return 0;
  let numStr = m[1];
  const unit = (m[2] ?? '').toUpperCase();

  if (unit) {
    if (/^\d{1,3}(,\d{3})+$/.test(numStr)) numStr = numStr.replace(/,/g, '');
    else if (/^\d{1,3}(\.\d{3})+$/.test(numStr)) numStr = numStr.replace(/\./g, '');
    else numStr = numStr.replace(/,/g, '.');
  } else {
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
  const m =
    /(\d+)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|wks?|months?|mons?|mo|years?|yrs?|giây|phút|giờ|ngày|tuần|tháng|năm|秒|分钟|分|小时|時間|天|日|周|週間|个月|か月|ヶ月|年|초|분|시간|일|주|개월|년|s|m|h|d|w|y)(?![a-zà-ỹ])/i.exec(
      s
    );
  if (!m) return null;
  const val = Number(m[1]);
  if (!Number.isFinite(val) || val < 0) return null;
  const u = m[2].toLowerCase();
  if (u === 's' || u.startsWith('sec') || u === 'giây' || u === '秒' || u === '초') return 1;
  if (u === 'm' || u.startsWith('min') || u === 'phút' || u === '分钟' || u === '分' || u === '분') return 1;
  if (u === 'h' || u.startsWith('hr') || u.startsWith('hour') || u === 'giờ' || u === '小时' || u === '時間' || u === '시간') return Math.max(1, val);
  if (u === 'd' || u.startsWith('day') || u === 'ngày' || u === '天' || u === '日' || u === '일') return Math.max(1, val) * 24;
  if (u === 'w' || u.startsWith('wk') || u.startsWith('week') || u === 'tuần' || u === '周' || u === '週間' || u === '주') return Math.max(1, val) * 168;
  if (u === 'mo' || u.startsWith('mon') || u === 'tháng' || u === '个月' || u === 'か月' || u === 'ヶ月' || u === '개월') return Math.max(1, val) * 720;
  if (u === 'y' || u.startsWith('yr') || u.startsWith('year') || u === 'năm' || u === '年' || u === '년') return Math.max(1, val) * 8760;
  return null;
}

function parseDurationSec(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  const s = String(raw ?? '').trim();
  if (!s) return 0;
  const parts = s.split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function median(nums: number[]): number {
  if (nums.length === 0) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export async function computeChannelMedian(yt: Innertube, channelId: string): Promise<number | undefined> {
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

/**
 * Broad trending queries for ALL genres (user requested: YouTube Long > 3min should
 * cover ALL trending genres, not only documentary/essay/recap!).
 */
function buildDefaultQueries(mode: 'short' | 'long', region: string): string[] {
  const reg = region.toUpperCase();
  if (mode === 'short') {
    if (reg === 'VN') {
      return [
        'xu hướng #shorts',
        'sự thật thú vị #shorts',
        'hài hước viral #shorts',
        'công nghệ AI tài chính #shorts',
        'review phim bí ẩn #shorts',
        'thử thách bất ngờ #shorts',
      ];
    }
    if (reg === 'JP') return ['人気 トレンド #shorts', '雑学 面白い #shorts', 'AI テクノロジー #shorts', '検証 実験 #shorts'];
    if (reg === 'KR') return ['인기 급상승 #shorts', '흥미로운 사실 #shorts', '유용한 정보 AI #shorts', '리뷰 챌린지 #shorts'];
    if (reg === 'DE') return ['viral trending #shorts', 'fakten interessant #shorts', 'tech geschichte #shorts'];
    if (reg === 'FR') return ['tendance viral #shorts', 'faits incroyables #shorts', 'science histoire #shorts'];
    if (reg === 'BR') return ['viral trending #shorts', 'curiosidades incríveis #shorts', 'tecnologia fatos #shorts'];
    if (reg === 'TH') return ['กระแส มาแรง #shorts', 'เรื่องน่ารู้ #shorts', 'รีวิว เทคโนโลยี #shorts'];
    if (reg === 'ID') return ['viral trending #shorts', 'fakta unik #shorts', 'teknologi cerita #shorts'];
    if (reg === 'TW') return ['熱門 爆紅 #shorts', '冷知識 科普 #shorts', '電影 科技 #shorts'];
    return [
      'facts you didnt know #shorts',
      'crazy experiment challenge #shorts',
      'tech gadget AI review #shorts',
      'psychology money explained #shorts',
      'insane sports funny moment #shorts',
      'science history mystery #shorts',
    ];
  }

  // mode === 'long': ALL trending genres > 3 minutes (entertainment, tech, gaming, sports, news, vlog, finance, science, cinema...)
  if (reg === 'VN') {
    return [
      'thử thách trải nghiệm 24 giờ',
      'phân tích sự kiện nóng mới nhất',
      'review công nghệ game phim mới',
      'khám phá du lịch ẩm thực',
      'tài chính kinh tế khoa học lịch sử',
      'podcast trò chuyện câu chuyện có thật',
    ];
  }
  if (reg === 'JP') return ['検証 実験 やってみた', '話題 ニュース 解説', 'ゲーム テクノロジー レビュー', 'ドキュメンタリー 雑学'];
  if (reg === 'KR') return ['리뷰 챌린지 브이로그', '화제 이슈 분석', '테크 게임 영화 해설', '미스터리 다큐멘터리'];
  if (reg === 'DE') return ['erklärt doku deutsch', 'tech review test 2026', 'challenge experiment unterhaltung'];
  if (reg === 'FR') return ['enquête documentaire français', 'tech test avis 2026', 'défi expérience divertissement'];
  if (reg === 'BR') return ['curiosidades ciência história', 'review tecnologia teste', 'desafio experimento entretenimento'];
  if (reg === 'TH') return ['รีวิว เทคโนโลยี เกม', 'เล่าเรื่อง สารคดี ประวัติศาสตร์', 'ทดลอง ชาเลนจ์ ไทย'];
  if (reg === 'ID') return ['fakta sejarah sains', 'review teknologi gadget', 'eksperimen tantangan cerita'];
  if (reg === 'TW') return ['科技 評測 開箱', '深度解析 紀錄片 故事', '挑戰 實驗 電影解說'];
  return [
    'I tried for 30 days challenge',
    'tech AI gadget review breakdown',
    'deep dive documentary explained',
    'gaming survival challenge full',
    'movie breakdown ending explained',
    'podcast interview viral story',
  ];
}

function flattenSearchNodes(rawNodes: unknown[]): Record<string, unknown>[] {
  const flat: Record<string, unknown>[] = [];
  const stack: unknown[] = [...rawNodes];
  let safety = 0;
  while (stack.length > 0 && safety < 500) {
    safety += 1;
    const node = stack.shift();
    if (!node || typeof node !== 'object') continue;
    const r = node as Record<string, unknown>;
    const typeName = String(r.type ?? (r.constructor as { name?: string } | undefined)?.name ?? '');

    if (
      typeName === 'ReelShelf' ||
      typeName === 'GridShelfView' ||
      typeName === 'Shelf' ||
      typeName === 'RichShelf' ||
      typeName === 'HorizontalList' ||
      typeName === 'ItemSection'
    ) {
      const nested = (r.items ?? r.contents ?? (r.content as { items?: unknown[] } | undefined)?.items) as unknown[] | undefined;
      if (Array.isArray(nested)) {
        for (const child of nested) stack.push(child);
      }
      continue;
    }
    flat.push(r);
  }
  return flat;
}

function extractVideoCandidate(
  r: Record<string, unknown>,
  mode: 'short' | 'long',
  platformId: 'youtube' | 'youtube_long',
  region: string,
  minViews: number,
  seen: Set<string>,
  fromShortsQuery: boolean
): { item: RawTrendItem; ageH: number } | null {
  const typeName = String(r.type ?? (r.constructor as { name?: string } | undefined)?.name ?? '');

  // Handle ShortsLockupView / ReelItem nodes (commonly omitted when reading only search.videos!)
  if (typeName === 'ShortsLockupView' || typeName === 'ReelItem' || r.overlay_metadata) {
    const tap = r.on_tap_endpoint as { payload?: { videoId?: string } } | undefined;
    const entityStr = String(r.entity_id ?? r.id ?? '');
    const entityIdMatch = /([a-zA-Z0-9_-]{11})$/.exec(entityStr);
    const id = String(tap?.payload?.videoId ?? r.video_id ?? entityIdMatch?.[1] ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id) || seen.has(id)) return null;
    if (mode === 'long') return null;

    const overlay = (r.overlay_metadata ?? {}) as {
      primary_text?: { text?: string };
      secondary_text?: { text?: string };
    };
    const a11yText = String(r.accessibility_text ?? '').trim();
    const rawTitle = String(overlay.primary_text?.text ?? (r.title as { text?: string } | undefined)?.text ?? '').trim();
    const cleanedA11yTitle = a11yText
      .replace(/,\s*[\d.,]+\s*(?:nghìn|triệu|tỷ|thousand|million|billion|K|M|B|N|TR|万|億|만|억)?\s*(?:lượt xem|views?|回視聴|조회수|次观看).*$/i, '')
      .replace(/\s*[-–]\s*(?:play Short|phát video ngắn)\s*$/i, '')
      .trim();
    const title = rawTitle || cleanedA11yTitle;
    if (!title) return null;

    let views = parseCompactCount(
      overlay.secondary_text?.text ??
        (r.views as { text?: string } | undefined)?.text ??
        (r.view_count as { text?: string } | undefined)?.text ??
        0
    );
    if (views <= 0 && a11yText) {
      const a11yViews = /([\d.,]+\s*(?:nghìn|triệu|tỷ|thousand|million|billion|K|M|B|N|TR|万|億|만|억)?)\s*(?:lượt xem|views?|回視聴|조회수|次观看)/i.exec(a11yText);
      if (a11yViews) views = parseCompactCount(a11yViews[1]);
    }
    if (views > 0 && views < Math.min(500, minViews)) return null;

    const thumbCandidates = [
      (r.thumbnail_view_model as { image?: Array<{ url?: string }> } | undefined)?.image,
      r.thumbnail as Array<{ url?: string }> | undefined,
      r.thumbnails as Array<{ url?: string }> | undefined,
    ];
    const thumbArr = thumbCandidates.find((arr) => Array.isArray(arr) && arr.length > 0);
    const thumbUrl = thumbArr?.[0]?.url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    seen.add(id);

    const hashtags = [...title.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase());
    // Parse relative age from accessibility_text if present; otherwise assign conservative 5d (120h)
    const parsedA11yAge = a11yText ? parseRelativeAgeHours(a11yText) : null;
    const ageH = parsedA11yAge ?? 120;
    const safeViews = views > 0 ? views : 25_000;

    return {
      ageH,
      item: {
        id: `yt_${id}`,
        platform: platformId,
        tier: 'priority',
        title: title.slice(0, 180),
        description: '',
        url: `https://www.youtube.com/shorts/${id}`,
        thumbnail: thumbUrl,
        author: String((r.author as { name?: string } | undefined)?.name ?? 'YouTube Shorts'),
        channelId: String((r.author as { id?: string } | undefined)?.id ?? ''),
        publishedAt: new Date(Date.now() - ageH * 3600_000).toISOString(),
        durationSec: 45,
        category: 'Shorts',
        region,
        hashtags,
        views: safeViews,
        likes: Math.round(safeViews * 0.05),
        comments: Math.round(safeViews * 0.004),
        shares: Math.round(safeViews * 0.01),
      },
    };
  }

  // Handle LockupView nodes (YouTube's newer search/home card container)
  if (typeName === 'LockupView') {
    const contentType = String(r.content_type ?? '');
    if (contentType === 'PLAYLIST' || contentType === 'CHANNEL' || contentType === 'ALBUM') return null;
    const id = String(r.content_id ?? '').trim();
    if (!/^[a-zA-Z0-9_-]{11}$/.test(id) || seen.has(id)) return null;

    const meta = r.metadata as {
      title?: { text?: string };
      metadata?: { metadata_rows?: Array<{ metadata_parts?: Array<{ text?: { text?: string } | null }> }> };
    } | null;
    const title = String(meta?.title?.text ?? '').trim();
    if (!title) return null;
    if (region !== 'IN' && /[\u0900-\u097F]|\bringtone\b|bhojpuri|hindi song/i.test(title)) return null;

    const rows = meta?.metadata?.metadata_rows ?? [];
    const partTexts: string[] = [];
    for (const row of rows) {
      for (const part of row.metadata_parts ?? []) {
        const t = String(part.text?.text ?? '').trim();
        if (t) partTexts.push(t);
      }
    }
    const viewText = partTexts.find((t) => /lượt xem|views?|回視聴|조회수|次观看/i.test(t)) ?? '';
    const pubText = partTexts.find((t) => parseRelativeAgeHours(t) !== null) ?? '';
    const authorText = partTexts.find((t) => t !== viewText && t !== pubText) ?? 'YouTube Creator';

    const views = parseCompactCount(viewText || 0);
    if (views < minViews) return null;

    const parsedAge = parseRelativeAgeHours(pubText);
    if (parsedAge !== null && parsedAge > 60 * 24) return null;
    const ageH = parsedAge ?? (fromShortsQuery ? 120 : 240);

    const durObj = r.duration as { seconds?: number; text?: string } | undefined;
    let durationSec = durObj?.seconds ? Math.round(durObj.seconds) : parseDurationSec(durObj?.text);
    const isShortType = contentType === 'SHORT' || fromShortsQuery;
    if (durationSec <= 0) durationSec = isShortType ? 45 : mode === 'long' ? 480 : 50;
    if (mode === 'short' && durationSec > 180) return null;
    if (mode === 'long' && durationSec <= 180) return null;
    seen.add(id);

    const ci = r.content_image as {
      image?: Array<{ url?: string }>;
      primary_thumbnail?: { image?: Array<{ url?: string }> };
    } | null;
    const thumbUrl = ci?.image?.[0]?.url ?? ci?.primary_thumbnail?.image?.[0]?.url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
    const hashtags = [...title.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase());
    const isShortUrl = durationSec <= 65 || contentType === 'SHORT';

    return {
      ageH,
      item: {
        id: mode === 'long' ? `ytl_${id}` : `yt_${id}`,
        platform: platformId,
        tier: 'priority',
        title,
        description: '',
        url: isShortUrl ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
        thumbnail: thumbUrl,
        author: authorText,
        channelId: '',
        publishedAt: new Date(Date.now() - ageH * 3600_000).toISOString(),
        durationSec,
        category: mode === 'long' ? 'YouTube Long' : durationSec <= 65 ? 'Shorts' : 'Short Video',
        region,
        hashtags,
        views,
        likes: Math.round(views * 0.048),
        comments: Math.round(views * 0.004),
        shares: Math.round(views * 0.009),
      },
    };
  }

  // Standard Video / CompactVideo / GridVideo / LockupView node
  const id = String(r.video_id ?? r.content_id ?? r.id ?? '').trim();
  if (!/^[a-zA-Z0-9_-]{11}$/.test(id) || seen.has(id)) return null;

  const titleObj = r.title as { text?: string } | undefined;
  const authorObj = r.author as { name?: string; id?: string; url?: string } | undefined;
  const viewObj = r.view_count as { text?: string } | undefined;
  const shortViewObj = r.short_view_count as { text?: string } | undefined;
  const pubObj = r.published as { text?: string } | undefined;
  const durObj = r.duration as { seconds?: number; text?: string } | undefined;
  const thumbs = r.thumbnails as Array<{ url?: string }> | undefined;
  const isLive = Boolean(r.is_live || r.is_upcoming);
  if (isLive) return null;

  const title = (titleObj?.text ?? '').trim();
  if (!title) return null;
  // Filter out off-region Devanagari / ringtone spam when targeting Western/VN/JP/KR markets
  if (region !== 'IN' && /[\u0900-\u097F]|\bringtone\b|bhojpuri|hindi song/i.test(title)) return null;

  const views = parseCompactCount(viewObj?.text ?? shortViewObj?.text ?? 0);
  if (views < minViews) return null;

  const parsedAge = parseRelativeAgeHours(pubObj?.text ?? '');
  if (parsedAge !== null && parsedAge > 60 * 24) return null; // drop stale >60d
  const ageH = parsedAge ?? (fromShortsQuery ? 120 : 240);

  let durationSec = durObj?.seconds ? Math.round(durObj.seconds) : parseDurationSec(durObj?.text);
  const endpointCmd = String((r.endpoint as { metadata?: { url?: string } } | undefined)?.metadata?.url ?? '');
  const looksLikeShort = endpointCmd.includes('/shorts/') || fromShortsQuery;
  if (durationSec <= 0) durationSec = looksLikeShort ? 45 : mode === 'long' ? 480 : 50;

  if (mode === 'short' && durationSec > 180) return null;
  if (mode === 'long' && durationSec <= 180) return null;
  seen.add(id);

  const hashtags = [...title.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].toLowerCase());
  const isShortUrl = durationSec <= 65 || endpointCmd.includes('/shorts/');

  return {
    ageH,
    item: {
      id: mode === 'long' ? `ytl_${id}` : `yt_${id}`,
      platform: platformId,
      tier: 'priority',
      title,
      description: String((r.description_snippet as { text?: string })?.text ?? '').slice(0, 240),
      url: isShortUrl ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
      thumbnail: thumbs?.[0]?.url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      author: authorObj?.name ?? 'YouTube Creator',
      authorUrl: authorObj?.url,
      channelId: authorObj?.id ?? '',
      publishedAt: new Date(Date.now() - ageH * 3600_000).toISOString(),
      durationSec,
      category: mode === 'long' ? 'YouTube Long' : durationSec <= 65 ? 'Shorts' : 'Short Video',
      region,
      hashtags,
      views,
      likes: Math.round(views * 0.048),
      comments: Math.round(views * 0.004),
      shares: Math.round(views * 0.009),
    },
  };
}

async function scanViaYouTubeDataApi(
  apiKey: string,
  region: string,
  query: string,
  limit: number,
  mode: 'short' | 'long',
  pageToken?: string
): Promise<{ items: RawTrendItem[]; nextPageToken?: string }> {
  const gl = region && region !== 'ALL' && region !== 'GLOBAL' ? region : 'US';
  const publishedAfter = new Date(Date.now() - 21 * 86_400_000).toISOString();
  const maxResults = Math.min(50, Math.max(10, limit));
  const durParam = mode === 'short' ? '&videoDuration=short' : '&videoDuration=medium';
  const tokenParam = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';

  const endpoint = query
    ? `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video${durParam}&order=viewCount&publishedAfter=${encodeURIComponent(publishedAfter)}&maxResults=${maxResults}&regionCode=${gl}&q=${encodeURIComponent(query)}${tokenParam}&key=${encodeURIComponent(apiKey)}`
    : `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&chart=mostPopular&maxResults=${maxResults}&regionCode=${gl}${tokenParam}&key=${encodeURIComponent(apiKey)}`;

  const r = await fetch(endpoint, { signal: AbortSignal.timeout(9000) });
  if (!r.ok) throw new Error(`YouTube Data API HTTP ${r.status}`);
  const data = (await r.json()) as { items?: Array<Record<string, unknown>>; nextPageToken?: string };
  const rawList = data.items ?? [];

  let mapped: RawTrendItem[] = [];
  if (query && rawList.length > 0) {
    const ids = rawList
      .map((x) => String((x.id as { videoId?: string })?.videoId ?? ''))
      .filter(Boolean)
      .slice(0, maxResults);
    if (ids.length > 0) {
      const detailUrl = `https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics,contentDetails&id=${ids.join(',')}&key=${encodeURIComponent(apiKey)}`;
      const dr = await fetch(detailUrl, { signal: AbortSignal.timeout(9000) });
      if (dr.ok) {
        const dData = (await dr.json()) as { items?: Array<Record<string, unknown>> };
        mapped = (dData.items ?? []).map((v) => mapApiVideoItem(v, gl, mode));
      }
    }
  } else {
    mapped = rawList.map((v) => mapApiVideoItem(v, gl, mode));
  }

  const filtered = mapped.filter((it) => (mode === 'short' ? it.durationSec <= 180 : it.durationSec > 180));
  return { items: filtered, nextPageToken: data.nextPageToken };
}

function mapApiVideoItem(v: Record<string, unknown>, region: string, mode: 'short' | 'long'): RawTrendItem {
  const id = String(typeof v.id === 'string' ? v.id : (v.id as { videoId?: string })?.videoId ?? '');
  const snip = (v.snippet ?? {}) as Record<string, unknown>;
  const stats = (v.statistics ?? {}) as Record<string, unknown>;
  const content = (v.contentDetails ?? {}) as Record<string, unknown>;
  const thumbs = (snip.thumbnails ?? {}) as Record<string, { url?: string }>;
  const isoDur = String(content.duration ?? 'PT45S');
  const dm = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(isoDur);
  const durationSec = dm
    ? (Number(dm[1] ?? 0) * 3600 + Number(dm[2] ?? 0) * 60 + Number(dm[3] ?? 0)) || 45
    : 45;
  const views = Number(stats.viewCount ?? 0) || 0;
  const likes = Number(stats.likeCount ?? Math.round(views * 0.045)) || 0;
  const comments = Number(stats.commentCount ?? Math.round(views * 0.004)) || 0;
  const tags = Array.isArray(snip.tags) ? (snip.tags as string[]).slice(0, 6) : [];
  const platformId = mode === 'long' ? 'youtube_long' : 'youtube';
  return {
    id: mode === 'long' ? `ytl_${id}` : `yt_${id}`,
    platform: platformId,
    tier: 'priority',
    title: String(snip.title ?? 'YouTube Video'),
    description: String(snip.description ?? '').slice(0, 260),
    url: durationSec <= 65 ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
    thumbnail: thumbs.high?.url ?? thumbs.medium?.url ?? `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
    author: String(snip.channelTitle ?? 'YouTube Creator'),
    channelId: String(snip.channelId ?? ''),
    publishedAt: String(snip.publishedAt ?? new Date().toISOString()),
    durationSec,
    category: mode === 'long' ? 'YouTube Long' : durationSec <= 65 ? 'Shorts' : 'Short Video',
    region,
    hashtags: tags,
    views,
    likes,
    comments,
    shares: Math.round(views * 0.008),
  };
}

async function scanViaYtDlp(query: string, limit: number, region: string, mode: 'short' | 'long'): Promise<RawTrendItem[]> {
  const venvBin = resolve(process.cwd(), '.venv/bin/yt-dlp');
  const bin = existsSync(venvBin) ? venvBin : 'yt-dlp';
  const searchQuery = query
    ? mode === 'short' ? `${query} #shorts` : query
    : mode === 'short' ? '#shorts' : 'trending video 2026';
  const target =
    mode === 'short'
      ? `https://www.youtube.com/results?search_query=${encodeURIComponent(searchQuery)}&sp=EgQQARgB`
      : `ytsearch${Math.min(20, limit)}:${searchQuery}`;
  const args =
    mode === 'short'
      ? ['--flat-playlist', '--dump-json', '--playlist-end', String(Math.min(25, limit)), target]
      : ['--flat-playlist', '--dump-json', target];
  const { stdout } = await execFileAsync(bin, args, { timeout: 18_000, maxBuffer: 6 * 1024 * 1024 });
  const out: RawTrendItem[] = [];
  const platformId = mode === 'long' ? 'youtube_long' : 'youtube';
  for (const line of stdout.split('\n').filter(Boolean)) {
    try {
      const d = JSON.parse(line) as Record<string, unknown>;
      const id = String(d.id ?? '');
      if (!id) continue;
      const dur = Number(d.duration ?? (mode === 'short' ? 45 : 420)) || 45;
      if (mode === 'short' && dur > 180) continue;
      if (mode === 'long' && dur <= 180) continue;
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
        id: mode === 'long' ? `ytl_${id}` : `yt_${id}`,
        platform: platformId,
        tier: 'priority',
        title: String(d.title ?? 'YouTube Video'),
        description: String(d.description ?? '').slice(0, 220),
        url: dur <= 65 ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        author: String(d.channel ?? d.uploader ?? 'YouTube Creator'),
        channelId: String(d.channel_id ?? ''),
        publishedAt,
        durationSec: dur,
        category: mode === 'long' ? 'YouTube Long' : dur <= 65 ? 'Shorts' : 'Short Video',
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

export interface YouTubeSearchSlot {
  region: string;
  query: string;
  searchType: 'shorts' | 'video';
  duration?: 'under_three_mins' | 'three_to_twenty_mins' | 'over_twenty_mins';
  uploadDate?: 'week' | 'month';
}

export interface YouTubeActiveHandle {
  region: string;
  fromShortsQuery: boolean;
  searchObj: {
    has_continuation?: boolean;
    getContinuation: () => Promise<unknown>;
    videos?: unknown[];
    results?: unknown[];
  };
}

export interface YouTubePaginationCursor {
  mode: 'short' | 'long';
  platformId: 'youtube' | 'youtube_long';
  apiKey?: string;
  apiRegion?: string;
  apiQuery?: string;
  apiNextPageToken?: string;
  minViews: number;
  seen: Set<string>;
  activeHandles: YouTubeActiveHandle[];
  pendingSlots: YouTubeSearchSlot[];
  pageIndex: number;
  fetchedTotal: number;
}

function buildSearchSlots(
  mode: 'short' | 'long',
  regions: string[],
  cleanQuery: string,
  niche?: NicheSpec
): YouTubeSearchSlot[] {
  const slots: YouTubeSearchSlot[] = [];
  // Keep multi-market initial sweep balanced across up to 5 regions
  const regList = regions.slice(0, 6);

  for (const reg of regList) {
    const queries = cleanQuery
      ? mode === 'short'
        ? [cleanQuery, `${cleanQuery} #shorts`]
        : [cleanQuery]
      : niche
        ? resolveNicheQueriesForRegion(niche, reg)
        : buildDefaultQueries(mode, reg);

    if (mode === 'short') {
      for (const q of queries) {
        // Native YouTube Shorts search (type: 'shorts' MUST omit upload_date/prioritize or Innertube returns 0 items)
        slots.push({ region: reg, query: q, searchType: 'shorts' });
        slots.push({ region: reg, query: q, searchType: 'video', duration: 'under_three_mins', uploadDate: 'week' });
      }
      for (const q of queries.slice(0, 2)) {
        slots.push({ region: reg, query: q, searchType: 'video', duration: 'under_three_mins', uploadDate: 'month' });
      }
    } else {
      for (const q of queries) {
        slots.push({ region: reg, query: q, searchType: 'video', duration: 'three_to_twenty_mins', uploadDate: 'week' });
      }
      for (const q of queries.slice(0, 3)) {
        slots.push({ region: reg, query: q, searchType: 'video', duration: 'over_twenty_mins', uploadDate: 'month' });
      }
    }
  }
  return slots;
}

async function runSlot(
  slot: YouTubeSearchSlot,
  cursor: YouTubePaginationCursor,
  candidates: Array<{ item: RawTrendItem; ageH: number }>
): Promise<void> {
  const lang = getRegionLang(slot.region);
  const yt = await getInnertube(slot.region, lang);
  const filters: Record<string, unknown> = {
    type: slot.searchType,
  };
  if (slot.searchType !== 'shorts') {
    if (slot.uploadDate) filters.upload_date = slot.uploadDate;
    if (slot.duration) filters.duration = slot.duration;
    // Omit `prioritize: 'popularity'` for Shorts (<3m): YouTube returns sparse 1-26 view results with it.
    if (cursor.mode === 'long') filters.prioritize = 'popularity';
  }

  const search = await Promise.race([
    yt.search(slot.query, filters),
    new Promise<never>((_, rej) => setTimeout(() => rej(new Error('YouTube search timeout')), 9000)),
  ]);

  const rawNodes = [
    ...((search.results as unknown[]) ?? []),
    ...((search.videos as unknown[]) ?? []),
  ];
  const flat = flattenSearchNodes(rawNodes);
  const fromShorts = slot.searchType === 'shorts' || slot.duration === 'under_three_mins';

  for (const node of flat) {
    const cand = extractVideoCandidate(node, cursor.mode, cursor.platformId, slot.region, cursor.minViews, cursor.seen, fromShorts);
    if (cand) candidates.push(cand);
  }

  if ((search as { has_continuation?: boolean }).has_continuation) {
    cursor.activeHandles.push({
      region: slot.region,
      fromShortsQuery: fromShorts,
      searchObj: search as unknown as YouTubeActiveHandle['searchObj'],
    });
  }
}

export async function scanYouTubeTrends(opts: {
  query?: string;
  niche?: NicheSpec;
  region?: string;
  regions?: string[];
  limit?: number;
  apiKey?: string;
  mode?: 'short' | 'long';
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus; cursor?: YouTubePaginationCursor }> {
  const start = Date.now();
  const mode = opts.mode ?? 'short';
  const platformId = mode === 'long' ? 'youtube_long' : 'youtube';
  const limit = Math.min(60, Math.max(12, opts.limit ?? 26));
  const regions =
    opts.regions && opts.regions.length > 0
      ? opts.regions.map((r) => r.toUpperCase())
      : [String(opts.region || 'US').toUpperCase()];
  const cleanQuery = (opts.query ?? '').replace(/[+!]\S+/g, '').trim();
  const minViews = cleanQuery ? 150 : mode === 'long' ? 1_500 : 800;

  // Priority 1: YouTube Data API v3 when user configured API key (single-region fast path)
  if (opts.apiKey && regions.length === 1) {
    try {
      const apiRes = await scanViaYouTubeDataApi(opts.apiKey, regions[0], cleanQuery, limit, mode);
      if (apiRes.items.length > 0) {
        const cursor: YouTubePaginationCursor = {
          mode,
          platformId,
          apiKey: opts.apiKey,
          apiRegion: regions[0],
          apiQuery: cleanQuery,
          apiNextPageToken: apiRes.nextPageToken,
          minViews,
          seen: new Set(apiRes.items.map((x) => x.id.replace(/^ytl?_/, ''))),
          activeHandles: [],
          pendingSlots: [],
          pageIndex: 1,
          fetchedTotal: apiRes.items.length,
        };
        return {
          items: apiRes.items,
          cursor,
          status: {
            platform: platformId,
            ok: true,
            count: apiRes.items.length,
            source: `YouTube Data API v3 (${regions[0]})`,
            durationMs: Date.now() - start,
          },
        };
      }
    } catch {
      // fall through to youtubei.js
    }
  }

  const cursor: YouTubePaginationCursor = {
    mode,
    platformId,
    minViews,
    seen: new Set<string>(),
    activeHandles: [],
    pendingSlots: buildSearchSlots(mode, regions, cleanQuery, opts.niche),
    pageIndex: 1,
    fetchedTotal: 0,
  };

  try {
    const candidates: Array<{ item: RawTrendItem; ageH: number }> = [];

    // For YouTube Long with NO specific query/niche: also pull localized HomeFeed trending (ALL genres > 3m!)
    if (mode === 'long' && !cleanQuery && !opts.niche) {
      await Promise.allSettled(
        regions.slice(0, 3).map(async (reg) => {
          try {
            const yt = await getInnertube(reg, getRegionLang(reg));
            const home = await Promise.race([
              yt.getHomeFeed(),
              new Promise<never>((_, rej) => setTimeout(() => rej(new Error('home timeout')), 6500)),
            ]);
            const homeContents = home.contents as unknown;
            const homeGridItems = Array.isArray(homeContents)
              ? homeContents
              : Array.isArray((homeContents as { contents?: unknown[] } | undefined)?.contents)
                ? ((homeContents as { contents?: unknown[] }).contents ?? [])
                : [];
            const homeNodes = flattenSearchNodes([...((home.videos as unknown[]) ?? []), ...homeGridItems]);
            for (const node of homeNodes) {
              const cand = extractVideoCandidate(node, 'long', platformId, reg, minViews, cursor.seen, false);
              if (cand) candidates.push(cand);
            }
          } catch {
            // home feed optional on anonymous session
          }
        })
      );
    }

    // Pull initial search slots concurrently in small batches until we reach target limit
    const initialBudget = Math.min(cursor.pendingSlots.length, Math.max(4, regions.length * 2));
    const batchSlots = cursor.pendingSlots.splice(0, initialBudget);
    await Promise.allSettled(batchSlots.map((slot) => runSlot(slot, cursor, candidates)));

    // If still below limit, consume one more wave of slots
    if (candidates.length < limit && cursor.pendingSlots.length > 0) {
      const extraSlots = cursor.pendingSlots.splice(0, Math.min(4, cursor.pendingSlots.length));
      await Promise.allSettled(extraSlots.map((slot) => runSlot(slot, cursor, candidates)));
    }

    const collected = candidates
      .sort((a, b) => b.item.views / Math.max(1, b.ageH) - a.item.views / Math.max(1, a.ageH))
      .slice(0, limit)
      .map((c) => c.item);

    // Compute real channel medians for top 5 candidates (bounded concurrency)
    if (collected.length > 0) {
      const firstReg = regions[0] || 'US';
      const ytForMedian = await getInnertube(firstReg, getRegionLang(firstReg)).catch(() => null);
      if (ytForMedian) {
        await Promise.allSettled(
          collected.slice(0, 5).map(async (item) => {
            if (!item.channelId) return;
            const med = await computeChannelMedian(ytForMedian, item.channelId);
            if (med) item.channelMedianViews = med;
          })
        );
      }
    }

    cursor.fetchedTotal = collected.length;
    if (collected.length > 0) {
      const regBadge = regions.length > 1 ? `${regions.length} vùng (${regions.slice(0, 3).join(',')})` : regions[0];
      return {
        items: collected,
        cursor,
        status: {
          platform: platformId,
          ok: true,
          count: collected.length,
          source: mode === 'long' ? `YouTube.js Dài · ${regBadge} (0-Key)` : `YouTube.js Shorts · ${regBadge} (0-Key)`,
          durationMs: Date.now() - start,
        },
      };
    }
    throw new Error('Innertube returned 0 parsed videos');
  } catch (err) {
    try {
      const items = await scanViaYtDlp(cleanQuery, Math.min(18, limit), regions[0] || 'US', mode);
      return {
        items,
        status: {
          platform: platformId,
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
          platform: platformId,
          ok: false,
          count: 0,
          source: 'youtubei.js + yt-dlp',
          error: (dlErr as Error).message,
          durationMs: Date.now() - start,
        },
      };
    }
  }
}

export function hasMoreYouTube(cursor?: YouTubePaginationCursor): boolean {
  if (!cursor) return false;
  if (cursor.apiKey) return Boolean(cursor.apiNextPageToken);
  return cursor.activeHandles.length > 0 || cursor.pendingSlots.length > 0;
}

export async function loadMoreYouTubeTrends(
  cursor: YouTubePaginationCursor,
  targetCount = 24
): Promise<{ items: RawTrendItem[]; status: ProviderStatus; hasMore: boolean }> {
  const start = Date.now();
  cursor.pageIndex += 1;

  // Data API v3 continuation
  if (cursor.apiKey && cursor.apiNextPageToken) {
    try {
      const apiRes = await scanViaYouTubeDataApi(
        cursor.apiKey,
        cursor.apiRegion || 'US',
        cursor.apiQuery || '',
        targetCount,
        cursor.mode,
        cursor.apiNextPageToken
      );
      const fresh = apiRes.items.filter((it) => {
        const rawId = it.id.replace(/^ytl?_/, '');
        if (cursor.seen.has(rawId)) return false;
        cursor.seen.add(rawId);
        return true;
      });
      cursor.apiNextPageToken = apiRes.nextPageToken;
      cursor.fetchedTotal += fresh.length;
      return {
        items: fresh,
        hasMore: Boolean(cursor.apiNextPageToken),
        status: {
          platform: cursor.platformId,
          ok: true,
          count: fresh.length,
          source: `YouTube Data API v3 (trang ${cursor.pageIndex})`,
          durationMs: Date.now() - start,
        },
      };
    } catch (err) {
      cursor.apiNextPageToken = undefined;
      return {
        items: [],
        hasMore: false,
        status: {
          platform: cursor.platformId,
          ok: false,
          count: 0,
          source: 'YouTube Data API v3',
          error: (err as Error).message,
          durationMs: Date.now() - start,
        },
      };
    }
  }

  const candidates: Array<{ item: RawTrendItem; ageH: number }> = [];

  // 1) Advance up to 3 active search continuation handles first (true YouTube pagination!)
  const handlesToAdvance = cursor.activeHandles.splice(0, 3);
  await Promise.allSettled(
    handlesToAdvance.map(async (h) => {
      try {
        const nextSearch = (await Promise.race([
          h.searchObj.getContinuation(),
          new Promise<never>((_, rej) => setTimeout(() => rej(new Error('continuation timeout')), 8500)),
        ])) as YouTubeActiveHandle['searchObj'];

        const rawNodes = [...(nextSearch.results ?? []), ...(nextSearch.videos ?? [])];
        const flat = flattenSearchNodes(rawNodes);
        for (const node of flat) {
          const cand = extractVideoCandidate(
            node,
            cursor.mode,
            cursor.platformId,
            h.region,
            cursor.minViews,
            cursor.seen,
            h.fromShortsQuery
          );
          if (cand) candidates.push(cand);
        }
        if (nextSearch.has_continuation) {
          cursor.activeHandles.push({
            region: h.region,
            fromShortsQuery: h.fromShortsQuery,
            searchObj: nextSearch,
          });
        }
      } catch {
        // drop exhausted continuation handle
      }
    })
  );

  // 2) If continuation returned fewer than targetCount, pull next pending (region, query) slots
  if (candidates.length < targetCount && cursor.pendingSlots.length > 0) {
    const nextSlots = cursor.pendingSlots.splice(0, 3);
    await Promise.allSettled(nextSlots.map((slot) => runSlot(slot, cursor, candidates)));
  }

  const items = candidates
    .sort((a, b) => b.item.views / Math.max(1, b.ageH) - a.item.views / Math.max(1, a.ageH))
    .slice(0, targetCount)
    .map((c) => c.item);

  cursor.fetchedTotal += items.length;
  const more = hasMoreYouTube(cursor);

  return {
    items,
    hasMore: more,
    status: {
      platform: cursor.platformId,
      ok: true,
      count: items.length,
      source: `YouTube.js Load More (trang ${cursor.pageIndex})`,
      durationMs: Date.now() - start,
    },
  };
}
