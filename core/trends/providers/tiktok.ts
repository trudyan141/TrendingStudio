import { chromium } from 'playwright-core';
import type { ProviderStatus, RawTrendItem } from '../types.js';

function parseViewsFromText(txt: string): number {
  const m = /([\d.,]+)\s*([KMB])/i.exec(txt);
  if (!m) return 0;
  const val = Number(m[1].replace(/,/g, ''));
  if (!Number.isFinite(val)) return 0;
  const u = m[2].toUpperCase();
  if (u === 'K') return Math.round(val * 1_000);
  if (u === 'M') return Math.round(val * 1_000_000);
  if (u === 'B') return Math.round(val * 1_000_000_000);
  return Math.round(val);
}

async function launchSystemBrowser() {
  for (const ch of ['chrome', 'msedge', undefined] as const) {
    try {
      return await chromium.launch(ch ? { headless: true, channel: ch } : { headless: true });
    } catch {
      // try next browser channel
    }
  }
  return chromium.launch({ headless: true });
}

export async function scanTikTokTrends(opts: {
  region?: string;
  limit?: number;
  douyinApiBaseUrl?: string;
  apifyToken?: string;
}): Promise<{ items: RawTrendItem[]; status: ProviderStatus }> {
  const start = Date.now();
  const region = (opts.region || 'VN').toUpperCase();
  const limit = Math.min(20, Math.max(6, opts.limit ?? 12));
  const ccRegion = region === 'ALL' || region === 'GLOBAL' || region === 'CN' ? 'US' : region;

  // Priority 1: TikWM Public Trending Feed (0-Key JSON, fast & reliable — never call /api/feed/search)
  const tikwmRegions = ccRegion === 'US' ? ['US', 'US'] : [ccRegion, 'US'];
  for (let attempt = 0; attempt < tikwmRegions.length; attempt++) {
    const reg = tikwmRegions[attempt];
    try {
      const tikwmUrl = `https://www.tikwm.com/api/feed/list?region=${encodeURIComponent(reg)}&count=${limit}`;
      const resp = await fetch(tikwmUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(14000),
      });
      if (!resp.ok) {
        if (attempt + 1 < tikwmRegions.length) await new Promise((r) => setTimeout(r, 1100));
        continue;
      }
      const json = (await resp.json()) as {
        code?: number;
        data?: Array<Record<string, unknown>>;
      };
      if (json.code === 0 && Array.isArray(json.data) && json.data.length > 0) {
        const items: RawTrendItem[] = [];
        for (const v of json.data.slice(0, limit)) {
          const id = String(v.video_id ?? v.aweme_id ?? '');
          if (!id) continue;
          const authorObj = (v.author as { unique_id?: string; nickname?: string } | undefined) ?? {};
          const handle = String(authorObj.unique_id ?? '').trim();
          const author = String(authorObj.nickname || handle || 'TikTok Creator');
          const title = String(v.title ?? '').trim() || `TikTok Viral #${id}`;
          const hashtags = [...title.matchAll(/#([^\s#]+)/g)].map((m) => m[1].toLowerCase()).slice(0, 8);
          const created = Number(v.create_time ?? 0);
          items.push({
            id: `tt_${id}`,
            platform: 'tiktok',
            tier: 'priority',
            title,
            url: handle ? `https://www.tiktok.com/@${handle}/video/${id}` : `https://www.tiktok.com/@tiktok/video/${id}`,
            thumbnail: String(v.cover || v.origin_cover || ''),
            previewVideoUrl: String(v.play || v.wmplay || ''),
            author,
            publishedAt: created > 0 ? new Date(created * 1000).toISOString() : '',
            durationSec: Number(v.duration ?? 30) || 30,
            category: 'TikTok Feed',
            region: reg,
            hashtags,
            views: Number(v.play_count ?? 80_000) || 80_000,
            likes: Number(v.digg_count ?? 4_000) || 4_000,
            comments: Number(v.comment_count ?? 150) || 150,
            shares: Number(v.share_count ?? 300) || 300,
          });
        }
        if (items.length > 0) {
          return {
            items,
            status: { platform: 'tiktok', ok: true, count: items.length, source: `TikWM Public Feed (${reg})`, durationMs: Date.now() - start },
          };
        }
      }
      if (attempt + 1 < tikwmRegions.length) await new Promise((r) => setTimeout(r, 1100));
    } catch {
      if (attempt + 1 < tikwmRegions.length) await new Promise((r) => setTimeout(r, 1100));
    }
  }

  // Priority 2: Optional User Docker (Evil0ctal/Douyin_TikTok_Download_API)
  const dockerBase = opts.douyinApiBaseUrl?.trim();
  if (dockerBase) {
    try {
      const apiUrl = `${dockerBase.replace(/\/+$/, '')}/api/v1/tiktok/web/fetch_trending_video?count=${limit}`;
      const dResp = await fetch(apiUrl, { signal: AbortSignal.timeout(7000) });
      if (dResp.ok) {
        const dJson = (await dResp.json()) as {
          data?: { itemList?: Array<Record<string, unknown>>; aweme_list?: Array<Record<string, unknown>> };
        };
        const list = dJson.data?.itemList ?? dJson.data?.aweme_list ?? [];
        const items: RawTrendItem[] = [];
        for (const v of list.slice(0, limit)) {
          const id = String(v.id ?? v.aweme_id ?? '');
          if (!id) continue;
          const authorObj = (v.author as { uniqueId?: string; nickname?: string } | undefined) ?? {};
          const stats = (v.stats as { playCount?: number; diggCount?: number; commentCount?: number; shareCount?: number } | undefined) ?? {};
          const videoObj = (v.video as { cover?: string; duration?: number } | undefined) ?? {};
          const handle = String(authorObj.uniqueId ?? '').trim();
          const createdDocker = Number(v.createTime ?? v.create_time ?? 0);
          items.push({
            id: `tt_${id}`,
            platform: 'tiktok',
            tier: 'priority',
            title: String(v.desc ?? `TikTok Docker #${id}`),
            url: handle ? `https://www.tiktok.com/@${handle}/video/${id}` : `https://www.tiktok.com/@tiktok/video/${id}`,
            thumbnail: String(videoObj.cover ?? ''),
            author: String(authorObj.nickname || handle || 'TikTok Creator'),
            publishedAt: createdDocker > 0 ? new Date(createdDocker * 1000).toISOString() : '',
            durationSec: Number(videoObj.duration ?? 30) || 30,
            category: 'TikTok Docker API',
            region: ccRegion,
            hashtags: [],
            views: Number(stats.playCount ?? 100_000) || 100_000,
            likes: Number(stats.diggCount ?? 5_000) || 5_000,
            comments: Number(stats.commentCount ?? 200) || 200,
            shares: Number(stats.shareCount ?? 350) || 350,
          });
        }
        if (items.length > 0) {
          return {
            items,
            status: { platform: 'tiktok', ok: true, count: items.length, source: 'TikTok Docker API', durationMs: Date.now() - start },
          };
        }
      }
    } catch {
      // fall through to Creative Center Playwright
    }
  }

  // Priority 3: Fallback Playwright Creative Center (updated URL)
  const targetUrl = `https://ads.tiktok.com/creative/creativeCenter/trends?region=${encodeURIComponent(ccRegion)}`;

  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;
  try {
    browser = await launchSystemBrowser();
    const ctx = await browser.newContext({
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    });
    const page = await ctx.newPage();

    const capturedJsonItems: RawTrendItem[] = [];
    page.on('response', async (resp) => {
      const u = resp.url();
      if (!u.includes('creative_radar_api') && !u.includes('popular_trend')) return;
      try {
        const json = (await resp.json()) as { data?: { videos?: Array<Record<string, unknown>> } };
        const videos = json.data?.videos;
        if (!Array.isArray(videos)) return;
        for (const v of videos) {
          const itemUrl = String(v.item_url ?? '');
          const id = String(v.item_id ?? v.id ?? itemUrl.split('/').pop() ?? '');
          if (!id) continue;
          capturedJsonItems.push({
            id: `tt_${id}`,
            platform: 'tiktok',
            tier: 'priority',
            title: String(v.title ?? `TikTok Trend #${id}`),
            url: itemUrl || `https://www.tiktok.com/@tiktok/video/${id}`,
            thumbnail: String(v.cover ?? ''),
            author: String(v.author_name ?? 'TikTok Creator'),
            publishedAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
            durationSec: Number(v.duration ?? 30) || 30,
            category: 'TikTok Creative Center',
            region: ccRegion,
            hashtags: [],
            views: Number(v.vv ?? v.play_count ?? 120_000) || 120_000,
            likes: Number(v.like ?? v.digg_count ?? 8_500) || 8_500,
            comments: Number(v.comment ?? 420) || 420,
            shares: Number(v.share ?? 650) || 650,
            sixSecRetentionPct: Number(v.ctr ?? 0) || undefined,
          });
        }
      } catch {
        // ignore non-json responses
      }
    });

    await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 8500 });
    await page.waitForTimeout(2200);

    if (capturedJsonItems.length === 0) {
      const domItems = await page.evaluate(() => {
        const links = [...document.querySelectorAll('a[href*="tiktok.com/@"]')];
        return links.slice(0, 12).map((a, idx) => {
          const card = a.closest('[class*="Card"], [class*="video"], li, div') || a.parentElement;
          const img = card?.querySelector('img');
          const txt = card?.textContent?.trim() ?? '';
          return {
            idx,
            href: a.getAttribute('href') || '',
            thumb: img?.getAttribute('src') || '',
            text: txt.slice(0, 180),
          };
        });
      });

      for (const d of domItems) {
        if (!d.href) continue;
        const vidId = d.href.split('/').filter(Boolean).pop() ?? String(d.idx);
        const views = parseViewsFromText(d.text) || 150_000;
        capturedJsonItems.push({
          id: `tt_${vidId}`,
          platform: 'tiktok',
          tier: 'priority',
          title: d.text.replace(/\s+/g, ' ').slice(0, 110) || `TikTok Viral ${vidId}`,
          url: d.href,
          thumbnail: d.thumb,
          author: 'TikTok Creator',
          publishedAt: new Date(Date.now() - 24 * 3600_000).toISOString(),
          durationSec: 32,
          category: 'TikTok Creative Center',
          region: ccRegion,
          hashtags: [],
          views,
          likes: Math.round(views * 0.07),
          comments: Math.round(views * 0.005),
          shares: Math.round(views * 0.01),
        });
      }
    }

    const items = capturedJsonItems.slice(0, limit);
    return {
      items,
      status: {
        platform: 'tiktok',
        ok: items.length > 0,
        count: items.length,
        source: 'TikTok Creative Center (Playwright)',
        error: items.length === 0 ? 'TikTok Creative Center yêu cầu login/CAPTCHA tạm thời — hãy dán link TikTok trực tiếp vào ô URL Inspector' : undefined,
        durationMs: Date.now() - start,
      },
    };
  } catch (err) {
    return {
      items: [],
      status: {
        platform: 'tiktok',
        ok: false,
        count: 0,
        source: 'TikTok Creative Center',
        error: `${(err as Error).message} — vẫn có thể dán link TikTok trực tiếp để yt-dlp phân tích`,
        durationMs: Date.now() - start,
      },
    };
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}
