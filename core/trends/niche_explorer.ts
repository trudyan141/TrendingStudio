import { Innertube, Log } from 'youtubei.js';
import { getRegionLang, normalizeRegionCode } from './regions.js';
import { computeChannelMedian, scanYouTubeTrends } from './providers/youtube.js';

Log.setLevel(Log.Level.NONE);

export interface DiscoveredNicheIdea {
  keyword: string;
  source: 'youtube_autocomplete' | 'google_rising' | 'modifier_expansion';
  region: string;
  lang: string;
  hint?: string;
}

export interface NicheScorecard {
  keyword: string;
  region: string;
  sampleCount: number;
  avgViews: number;
  avgVph: number;
  topViews: number;
  breakoutCount: number;
  breakoutRatioPct: number;
  opportunityScore: number; // 0..100 (higher = strong demand + small channels breaking out!)
  verdict: 'hot_opportunity' | 'good' | 'competitive' | 'low_demand';
  verdictLabel: string;
  verdictLabelEn: string;
  topExamples: Array<{
    title: string;
    url: string;
    views: number;
    author: string;
    outlierX: number;
    durationSec: number;
  }>;
}

async function fetchYouTubeAutocomplete(query: string, region: string, lang: string): Promise<string[]> {
  const gl = region === 'ALL' || region === 'TIER1' || region === 'ASIA' ? 'US' : region;
  const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=${encodeURIComponent(lang)}&gl=${encodeURIComponent(gl)}&q=${encodeURIComponent(query)}`;
  try {
    const resp = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return [];
    const data = (await resp.json()) as unknown[];
    if (!Array.isArray(data) || !Array.isArray(data[1])) return [];
    return (data[1] as unknown[]).map((s) => String(s ?? '').trim()).filter(Boolean);
  } catch {
    return [];
  }
}

async function fetchGoogleRisingTopics(region: string, limit = 12): Promise<string[]> {
  const geo = region === 'ALL' || region === 'TIER1' || region === 'ASIA' || region === 'CN' ? 'US' : region;
  try {
    const resp = await fetch(`https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`, {
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; TrendingStudio/0.2)' },
      signal: AbortSignal.timeout(6500),
    });
    if (!resp.ok) return [];
    const xml = await resp.text();
    const out: string[] = [];
    for (const m of xml.matchAll(/<item>[\s\S]*?<title>([\s\S]*?)<\/title>/g)) {
      const t = m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&amp;/g, '&').trim();
      if (t) out.push(t);
      if (out.length >= limit) break;
    }
    return out;
  } catch {
    return [];
  }
}

function buildModifiers(seed: string, lang: string): string[] {
  if (lang === 'vi') {
    return [
      seed,
      `${seed} là gì`,
      `tại sao ${seed}`,
      `sự thật ${seed}`,
      `${seed} giải thích`,
      `${seed} review`,
      `${seed} shorts`,
      `bí mật ${seed}`,
    ];
  }
  if (lang === 'ja') {
    return [seed, `${seed} 解説`, `${seed} 雑学`, `${seed} まとめ`, `${seed} おすすめ`];
  }
  if (lang === 'ko') {
    return [seed, `${seed} 설명`, `${seed} 추천`, `${seed} 정리`, `${seed} 비밀`];
  }
  if (lang.startsWith('zh')) {
    return [seed, `${seed} 科普`, `${seed} 解析`, `${seed} 推荐`, `${seed} 故事`];
  }
  return [
    seed,
    `${seed} explained`,
    `why ${seed}`,
    `${seed} facts`,
    `${seed} documentary`,
    `${seed} stories`,
    `${seed} shorts`,
    `how ${seed}`,
  ];
}

/**
 * 0-Token Niche Discovery: combines YouTube Autocomplete modifier expansion
 * (`suggestqueries.google.com/complete/search?ds=yt`) + Google Rising topics
 * for the selected target country.
 */
export async function discoverNicheIdeas(opts: {
  seed?: string;
  region?: string;
}): Promise<{
  ok: true;
  region: string;
  lang: string;
  seed: string;
  ideas: DiscoveredNicheIdea[];
  risingTopics: DiscoveredNicheIdea[];
}> {
  const normReg = normalizeRegionCode(opts.region || 'US');
  const effectiveReg = normReg === 'ALL' || normReg === 'TIER1' ? 'US' : normReg === 'ASIA' ? 'VN' : normReg;
  const lang = getRegionLang(effectiveReg);
  const seed = (opts.seed ?? '').trim();

  const ideas: DiscoveredNicheIdea[] = [];
  const seen = new Set<string>();

  const pushIdea = (kw: string, source: DiscoveredNicheIdea['source'], hint?: string) => {
    const clean = kw.trim();
    const key = clean.toLowerCase();
    if (!clean || clean.length < 2 || seen.has(key)) return;
    seen.add(key);
    ideas.push({ keyword: clean, source, region: effectiveReg, lang, hint });
  };

  if (seed) {
    const mods = buildModifiers(seed, lang);
    const results = await Promise.all(
      mods.map(async (q, idx) => ({
        idx,
        q,
        suggestions: await fetchYouTubeAutocomplete(q, effectiveReg, lang),
      }))
    );

    for (const r of results) {
      const src: DiscoveredNicheIdea['source'] = r.idx === 0 ? 'youtube_autocomplete' : 'modifier_expansion';
      for (const sug of r.suggestions) {
        if (sug.toLowerCase() === seed.toLowerCase()) continue;
        pushIdea(sug, src, r.idx === 0 ? 'Gợi ý tìm kiếm trực tiếp trên YouTube' : `Mở rộng từ "${r.q}"`);
        if (ideas.length >= 36) break;
      }
      if (ideas.length >= 36) break;
    }
  } else {
    // Broad seed bank when user clicks "Explore trending niches" without typing a seed
    const broadSeeds =
      lang === 'vi'
        ? ['sự thật về', 'tại sao', 'giải thích', 'review phim', 'kiếm tiền AI']
        : lang === 'ja'
          ? ['なぜ', '解説', '雑学', 'AI 活用']
          : lang === 'ko'
            ? ['왜', '설명', '미스터리', 'AI 추천']
            : ['why do', 'explained in', 'dark psychology', 'how money', 'untold history', 'AI tools'];
    const results = await Promise.all(broadSeeds.map((s) => fetchYouTubeAutocomplete(s, effectiveReg, lang)));
    for (const list of results) {
      for (const sug of list.slice(0, 6)) {
        pushIdea(sug, 'youtube_autocomplete', 'Đang được tìm kiếm nhiều trên YouTube');
      }
    }
  }

  // Also fetch Google Rising Topics for that country as bonus breakout niche ideas
  const risingRaw = await fetchGoogleRisingTopics(effectiveReg, 12);
  const risingTopics: DiscoveredNicheIdea[] = risingRaw.map((kw) => ({
    keyword: kw,
    source: 'google_rising',
    region: effectiveReg,
    lang,
    hint: `Đang tăng đột biến tại ${effectiveReg}`,
  }));

  return {
    ok: true,
    region: effectiveReg,
    lang,
    seed,
    ideas: ideas.slice(0, 36),
    risingTopics,
  };
}

/**
 * 0-Token "Icon Method" Niche Opportunity Scorer:
 * Fetches recent videos in a candidate niche on YouTube for `region`, compares each video's
 * views against its channel median, and grades demand + small-channel breakout ratio!
 */
export async function scoreNicheOpportunity(opts: {
  keyword: string;
  region?: string;
}): Promise<{ ok: true; scorecard: NicheScorecard }> {
  const keyword = opts.keyword.trim();
  if (!keyword) throw new Error('Thiếu từ khóa ngách cần chấm điểm.');
  const normReg = normalizeRegionCode(opts.region || 'US');
  const reg = normReg === 'ALL' || normReg === 'TIER1' ? 'US' : normReg === 'ASIA' ? 'VN' : normReg;
  const lang = getRegionLang(reg);

  const [shortRes, longRes] = await Promise.all([
    scanYouTubeTrends({ query: keyword, regions: [reg], limit: 8, mode: 'short' }),
    scanYouTubeTrends({ query: keyword, regions: [reg], limit: 8, mode: 'long' }),
  ]);

  const combined = [...shortRes.items, ...longRes.items];
  const yt = await Innertube.create({ lang, location: reg, retrieve_player: false }).catch(() => null);

  // Measure real channel medians for top 8 videos (bounded parallel)
  if (yt && combined.length > 0) {
    await Promise.allSettled(
      combined.slice(0, 8).map(async (item) => {
        if (!item.channelId || item.channelMedianViews) return;
        const med = await computeChannelMedian(yt, item.channelId);
        if (med) item.channelMedianViews = med;
      })
    );
  }

  const enriched = combined.map((it) => {
    const pubMs = it.publishedAt ? Date.parse(it.publishedAt) : NaN;
    const ageH = Number.isFinite(pubMs) ? Math.max(1, (Date.now() - pubMs) / 3_600_000) : 168;
    const vph = Math.round(it.views / ageH);
    const baseline = it.channelMedianViews && it.channelMedianViews > 0 ? it.channelMedianViews : 25_000;
    const outlierX = Number(Math.max(0.1, Math.min(99, it.views / Math.max(500, baseline))).toFixed(2));
    return { it, vph, outlierX };
  });

  const sampleCount = enriched.length;
  const avgViews = sampleCount > 0 ? Math.round(enriched.reduce((s, x) => s + x.it.views, 0) / sampleCount) : 0;
  const avgVph = sampleCount > 0 ? Math.round(enriched.reduce((s, x) => s + x.vph, 0) / sampleCount) : 0;
  const topViews = sampleCount > 0 ? Math.max(...enriched.map((x) => x.it.views)) : 0;
  const breakoutCount = enriched.filter((x) => x.outlierX >= 3.0 || (x.it.views >= 50_000 && x.outlierX >= 2.0)).length;
  const breakoutRatioPct = sampleCount > 0 ? Math.round((breakoutCount / sampleCount) * 100) : 0;

  // Opportunity Score (0..100): Demand (log avgViews & avgVph) + Breakout Ratio (Icon Method)
  const demandPts = Math.min(50, Math.log10(Math.max(100, avgViews)) * 8.5 + Math.log10(Math.max(10, avgVph)) * 3.5);
  const breakoutPts = Math.min(50, breakoutRatioPct * 0.65 + Math.min(18, breakoutCount * 4));
  const opportunityScore = sampleCount === 0 ? 15 : Math.max(10, Math.min(99, Math.round(demandPts + breakoutPts)));

  let verdict: NicheScorecard['verdict'] = 'good';
  let verdictLabel = '🟢 Ngách tốt — có nhu cầu ổn định';
  let verdictLabelEn = '🟢 Good Niche — Steady Demand';

  if (opportunityScore >= 75 && breakoutCount >= 2) {
    verdict = 'hot_opportunity';
    verdictLabel = '🔥 Ngách VÀNG — Kênh nhỏ dễ bùng nổ (Outlier cao)';
    verdictLabelEn = '🔥 Goldmine Niche — High Small-Channel Breakout';
  } else if (avgViews >= 100_000 && breakoutRatioPct < 20) {
    verdict = 'competitive';
    verdictLabel = '🟡 Cạnh tranh cao — Nhiều kênh lớn chiếm sóng';
    verdictLabelEn = '🟡 Competitive — Dominated by Big Channels';
  } else if (sampleCount < 3 || avgViews < 3_000) {
    verdict = 'low_demand';
    verdictLabel = '⚪ Nhu cầu thấp hoặc quá hẹp';
    verdictLabelEn = '⚪ Low Demand / Too Narrow';
  }

  const topExamples = enriched
    .sort((a, b) => b.outlierX * Math.log10(Math.max(10, b.it.views)) - a.outlierX * Math.log10(Math.max(10, a.it.views)))
    .slice(0, 5)
    .map((x) => ({
      title: x.it.title,
      url: x.it.url,
      views: x.it.views,
      author: x.it.author,
      outlierX: x.outlierX,
      durationSec: x.it.durationSec,
    }));

  return {
    ok: true,
    scorecard: {
      keyword,
      region: reg,
      sampleCount,
      avgViews,
      avgVph,
      topViews,
      breakoutCount,
      breakoutRatioPct,
      opportunityScore,
      verdict,
      verdictLabel,
      verdictLabelEn,
      topExamples,
    },
  };
}
