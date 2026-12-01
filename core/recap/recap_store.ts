import { spawn, type ChildProcess } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { sanitizeItemId } from '../trends/radar.js';
import { evaluateRecapMonetization, STYLE_DEFAULTS } from './monetization.js';
import type { CharacterAlias, RecapBeat, RecapConfig, RecapProject, TimelineFusion } from './types.js';
import { listVideoVersions, type VideoVersionInfo } from '../media/video_versions.js';

const activeRecapProcs = new Map<string, ChildProcess>();

export function cancelRecapTask(itemId: string): boolean {
  const safe = sanitizeItemId(itemId);
  const proc = activeRecapProcs.get(safe);
  if (!proc) return false;
  try {
    proc.kill('SIGTERM');
    setTimeout(() => {
      try { if (!proc.killed) proc.kill('SIGKILL'); } catch {}
    }, 1500);
  } catch {}
  activeRecapProcs.delete(safe);
  return true;
}

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string;
const ffprobePath = require('ffprobe-static').path as string;

const ROOT = resolve('.');
const RECAP_DIR = resolve(ROOT, 'workspace/recap');
const INSPECTED_DIR = resolve(ROOT, 'workspace/trends/inspected');
const TRANSLATION_CACHE_PATH = resolve(ROOT, 'workspace/trends/translation_cache.json');
const TOPIC_SUMMARY_CACHE_PATH = resolve(ROOT, 'workspace/trends/topic_summary_cache.json');

export function lookupCachedTranslatedTitle(
  sourceTitle: string,
  itemId: string,
  targetLang: 'vi' | 'en',
): string | undefined {
  const cleanSrc = sourceTitle.trim().slice(0, 480);
  if (cleanSrc) {
    const tCache = readJson<Record<string, string>>(TRANSLATION_CACHE_PATH);
    if (tCache) {
      const prefix = `${targetLang}:`;
      for (const [k, v] of Object.entries(tCache)) {
        if (k.startsWith(prefix) && k.endsWith(`:${cleanSrc}`) && typeof v === 'string' && v.trim()) {
          return v.trim();
        }
      }
    }
  }
  const sCache = readJson<Record<string, { translatedTitle?: string }>>(TOPIC_SUMMARY_CACHE_PATH);
  const sumHit = sCache?.[`${targetLang}:${sanitizeItemId(itemId)}`]?.translatedTitle?.trim();
  return sumHit || undefined;
}

export function recapItemIdOf(idOrItem: string): string {
  const clean = sanitizeItemId(idOrItem);
  return clean.startsWith('recap_') ? clean.slice(6) : clean;
}

export function recapIdFor(itemId: string): string {
  return `recap_${recapItemIdOf(itemId)}`.slice(0, 64);
}

export function recapDirFor(itemId: string): string {
  return resolve(RECAP_DIR, recapIdFor(itemId));
}

export function nextRecapForkItemId(baseItemId: string): string {
  const bare = recapItemIdOf(baseItemId);
  const root = bare.replace(/_v\d+$/i, '').slice(0, 52) || 'recap';
  let n = 2;
  while (n < 999) {
    const candidateItem = `${root}_v${n}`;
    const candidateId = recapIdFor(candidateItem);
    const inRecap = existsSync(resolve(RECAP_DIR, candidateId));
    const inOut = existsSync(resolve(ROOT, 'workspace/output', candidateId));
    if (!inRecap && !inOut) return candidateItem;
    n++;
  }
  return `${root}_v${Date.now() % 10000}`;
}

export function resolveRecapInspectedItemId(itemId: string, project?: RecapProject | null): string {
  if (project?.sourceItemId?.trim()) return sanitizeItemId(project.sourceItemId);
  if (project?.video) {
    const abs = resolve(ROOT, project.video);
    const rel = relative(INSPECTED_DIR, abs);
    if (rel && !rel.startsWith('..')) {
      const seg = rel.split(/[\\/]/)[0];
      if (seg) return sanitizeItemId(seg);
    }
  }
  return recapItemIdOf(itemId);
}

function readJson<T>(p: string): T | null {
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as T;
  } catch {
    return null;
  }
}

export function defaultRecapConfig(durationSec: number, targetLang: 'vi' | 'en' = 'vi'): RecapConfig {
  const vieneu = existsSync(resolve(ROOT, '.venv-vieneu/bin/python'));
  let durationPreset: RecapConfig['durationPreset'] = 'shorts_60';
  let targetDurationSec = 55;
  if (durationSec >= 1800) {
    durationPreset = 'yt_12m';
    targetDurationSec = 660;
  } else if (durationSec >= 600) {
    durationPreset = 'mid_6m';
    targetDurationSec = 330;
  } else if (durationSec >= 180) {
    durationPreset = 'short_3m';
    targetDurationSec = 150;
  } else {
    durationPreset = 'shorts_60';
    targetDurationSec = Math.max(30, Math.min(58, Math.round(durationSec * 0.65) || 50));
  }

  return {
    targetLang,
    durationPreset,
    targetDurationSec,
    style: 'review_critique',
    commentaryRatio: STYLE_DEFAULTS.review_critique.commentaryRatio,
    audioOwnership: true,
    removeOriginalMusic: true,
    maxContinuousClipSec: 4.0,
    aliasCharacters: true,
    aspect: durationPreset === 'shorts_60' || durationPreset === 'short_3m' ? '9:16' : '16:9',
    subMode: 'clean_pill',
    subFont: 'Be Vietnam Pro',
    band: { yPct: 0.78, hPct: 0.14 },
    voiceEngine: targetLang === 'vi' && vieneu ? 'vieneu' : 'edge',
    voiceId: targetLang === 'vi' ? (vieneu ? 'Minh Đức' : 'vi-VN-NamMinhNeural') : 'en-US-AndrewNeural',
    generationMode: 'pro',
    enableSfx: true,
  };
}

export function readRecap(itemId: string): {
  fusion: TimelineFusion | null;
  project: RecapProject | null;
  hasFinal: boolean;
  versions: VideoVersionInfo[];
} {
  const dir = recapDirFor(itemId);
  const fusion = readJson<TimelineFusion>(join(dir, 'timeline_fusion.json'));
  let project = readJson<RecapProject>(join(dir, 'recap_project.json'));
  if (project) {
    const lang = project.config?.targetLang === 'en' ? 'en' : 'vi';
    const cachedTr =
      project.translatedTitle?.trim() ||
      (project.sourceTitle ? lookupCachedTranslatedTitle(project.sourceTitle, itemId, lang) : undefined);
    if (cachedTr && !project.translatedTitle) {
      project = {
        ...project,
        translatedTitle: cachedTr,
        hookTitle: project.hookTitle?.trim() || cachedTr.slice(0, 140),
        showOpeningTitle: project.showOpeningTitle ?? true,
      };
    } else if (project.showOpeningTitle === undefined) {
      project = { ...project, showOpeningTitle: true };
    }
  }
  const versions: VideoVersionInfo[] = listVideoVersions(resolve(ROOT, 'workspace/output', recapIdFor(itemId)));
  const hasFinal = versions.length > 0;
  return { fusion, project, hasFinal, versions };
}

export function sanitizeRecapConfig(incoming: Partial<RecapConfig>, fallback: RecapConfig): RecapConfig {
  const styles = ['story_recap', 'review_critique', 'funny_roast', 'deep_analysis'] as const;
  const presets = ['shorts_60', 'short_3m', 'mid_6m', 'yt_12m', 'custom'] as const;
  const subModes = ['clean_pill', 'blur_band', 'delogo', 'none'] as const;
  const aspects = ['9:16', '16:9'] as const;

  const targetLang: 'vi' | 'en' = incoming.targetLang === 'en' ? 'en' : incoming.targetLang === 'vi' ? 'vi' : fallback.targetLang;
  const style = styles.includes(incoming.style as (typeof styles)[number]) ? (incoming.style as RecapConfig['style']) : fallback.style;
  const durationPreset = presets.includes(incoming.durationPreset as (typeof presets)[number])
    ? (incoming.durationPreset as RecapConfig['durationPreset'])
    : fallback.durationPreset;
  const targetDurationSec = Number.isFinite(Number(incoming.targetDurationSec))
    ? Math.max(25, Math.min(1200, Math.round(Number(incoming.targetDurationSec))))
    : fallback.targetDurationSec;
  const commentaryRatio = Number.isFinite(Number(incoming.commentaryRatio))
    ? Math.max(0, Math.min(100, Math.round(Number(incoming.commentaryRatio))))
    : fallback.commentaryRatio;
  const maxContinuousClipSec = Number.isFinite(Number(incoming.maxContinuousClipSec))
    ? Math.max(2.0, Math.min(12.0, Number(incoming.maxContinuousClipSec)))
    : fallback.maxContinuousClipSec;
  const aspect = aspects.includes(incoming.aspect as (typeof aspects)[number]) ? (incoming.aspect as RecapConfig['aspect']) : fallback.aspect;
  const subMode = subModes.includes(incoming.subMode as (typeof subModes)[number]) ? (incoming.subMode as RecapConfig['subMode']) : fallback.subMode;
  const voiceEngine = incoming.voiceEngine === 'vieneu' || incoming.voiceEngine === 'edge' ? incoming.voiceEngine : fallback.voiceEngine;
  const voiceId = typeof incoming.voiceId === 'string' && incoming.voiceId.trim() ? incoming.voiceId.trim().slice(0, 80) : fallback.voiceId;
  const generationMode =
    incoming.generationMode === 'fast' || incoming.generationMode === 'pro'
      ? incoming.generationMode
      : (fallback.generationMode ?? 'pro');
  const subFont =
    typeof incoming.subFont === 'string' && incoming.subFont.trim()
      ? incoming.subFont.trim().slice(0, 80)
      : (fallback.subFont ?? 'Be Vietnam Pro');
  const customAngle =
    typeof incoming.customAngle === 'string'
      ? incoming.customAngle.trim().slice(0, 500) || undefined
      : fallback.customAngle;

  return {
    targetLang,
    durationPreset,
    targetDurationSec,
    style,
    commentaryRatio,
    audioOwnership: typeof incoming.audioOwnership === 'boolean' ? incoming.audioOwnership : fallback.audioOwnership,
    removeOriginalMusic: typeof incoming.removeOriginalMusic === 'boolean' ? incoming.removeOriginalMusic : fallback.removeOriginalMusic,
    maxContinuousClipSec,
    aliasCharacters: typeof incoming.aliasCharacters === 'boolean' ? incoming.aliasCharacters : fallback.aliasCharacters,
    aspect,
    subMode,
    subFont,
    band:
      incoming.band && Number.isFinite(incoming.band.yPct) && Number.isFinite(incoming.band.hPct)
        ? {
            yPct: Math.min(0.95, Math.max(0.02, incoming.band.yPct)),
            hPct: Math.min(0.4, Math.max(0.04, incoming.band.hPct)),
          }
        : fallback.band,
    voiceEngine,
    voiceId,
    bgmTrack: typeof incoming.bgmTrack === 'string' && incoming.bgmTrack.trim() ? incoming.bgmTrack.trim().slice(0, 120) : fallback.bgmTrack,
    ...(customAngle ? { customAngle } : {}),
    generationMode,
    enableSfx: typeof incoming.enableSfx === 'boolean' ? incoming.enableSfx : (fallback.enableSfx ?? true),
  };
}

export function saveRecapProject(itemId: string, incoming: Partial<RecapProject>): RecapProject {
  const dir = recapDirFor(itemId);
  const prev = readJson<RecapProject>(join(dir, 'recap_project.json'));
  if (!prev) throw new Error('Chưa trích xuất timeline phim — hãy bấm "1. Phân tích phim & cảnh (0 token)" trước.');

  const config = sanitizeRecapConfig(incoming.config ?? {}, prev.config);
  const owners = ['narration', 'original_dialogue', 'action_sound'] as const;
  const acts = ['hook', 'setup', 'rising', 'twist', 'climax', 'verdict'] as const;
  const deliveries = ['punchy', 'tense', 'warm', 'sarcastic', 'calm', 'normal'] as const;
  const sfxs = ['none', 'whoosh', 'slam', 'ding', 'pop'] as const;

  const beats: RecapBeat[] = Array.isArray(incoming.beats)
    ? incoming.beats
        .map((b, idx) => {
          const clipStart = Math.max(0, Number(b.clipStart) || 0);
          const clipEnd = Math.max(clipStart + 0.6, Math.min(prev.sourceDurationSec || 99999, Number(b.clipEnd) || clipStart + 3));
          const audioOwner = owners.includes(b.audioOwner as (typeof owners)[number]) ? b.audioOwner : 'narration';
          const speed = Number.isFinite(Number(b.speed)) ? Math.max(0.75, Math.min(1.35, Number(b.speed))) : 1.0;
          const clips = Array.isArray(b.clips)
            ? b.clips
                .map((c) => {
                  const cs = Math.max(0, Number(c.start) || 0);
                  const ce = Math.max(cs + 0.6, Math.min(prev.sourceDurationSec || 99999, Number(c.end) || cs + 3));
                  return { start: Number(cs.toFixed(2)), end: Number(ce.toFixed(2)) };
                })
                .filter((c) => c.end > c.start + 0.4)
            : undefined;
          const act = acts.includes(b.act as (typeof acts)[number]) ? b.act : undefined;
          const delivery = deliveries.includes(b.delivery as (typeof deliveries)[number]) ? b.delivery : undefined;
          const sfxCue = sfxs.includes(b.sfxCue as (typeof sfxs)[number]) ? b.sfxCue : undefined;
          const pauseAfterSec =
            Number.isFinite(Number(b.pauseAfterSec))
              ? Number(Math.max(0.05, Math.min(0.85, Number(b.pauseAfterSec))).toFixed(2))
              : undefined;
          return {
            id: idx + 1,
            clipStart: Number(clipStart.toFixed(2)),
            clipEnd: Number(clipEnd.toFixed(2)),
            ...(clips?.length ? { clips } : {}),
            ...(Number.isFinite(Number(b.anchorBlock)) ? { anchorBlock: Number(b.anchorBlock) } : {}),
            ...(Array.isArray(b.anchorBlocks) && b.anchorBlocks.length
              ? { anchorBlocks: b.anchorBlocks.map(Number).filter(Number.isFinite) }
              : {}),
            ...(b.quoteHint ? { quoteHint: String(b.quoteHint).trim().slice(0, 120) } : {}),
            audioOwner,
            narrationText: String(b.narrationText ?? '').trim().slice(0, 1200),
            originalQuote: b.originalQuote ? String(b.originalQuote).trim().slice(0, 300) : undefined,
            commentaryNote: b.commentaryNote ? String(b.commentaryNote).trim().slice(0, 300) : undefined,
            ...(act ? { act } : {}),
            ...(delivery ? { delivery } : {}),
            ...(pauseAfterSec !== undefined ? { pauseAfterSec } : {}),
            ...(sfxCue ? { sfxCue } : {}),
            speed,
          };
        })
        .filter((b) => b.narrationText.length > 0 || b.audioOwner !== 'narration')
    : prev.beats;

  const characterAliases: CharacterAlias[] = Array.isArray(incoming.characterAliases)
    ? incoming.characterAliases
        .map((a) => ({
          original: String(a.original ?? '').trim().slice(0, 80),
          alias: String(a.alias ?? '').trim().slice(0, 80),
          role: a.role ? String(a.role).trim().slice(0, 80) : undefined,
        }))
        .filter((a) => a.original && a.alias)
    : prev.characterAliases;

  const next: RecapProject = {
    ...prev,
    title: typeof incoming.title === 'string' && incoming.title.trim() ? incoming.title.trim().slice(0, 160) : prev.title,
    translatedTitle:
      typeof incoming.translatedTitle === 'string' && incoming.translatedTitle.trim()
        ? incoming.translatedTitle.trim().slice(0, 180)
        : prev.translatedTitle,
    hookTitle: typeof incoming.hookTitle === 'string' ? incoming.hookTitle.trim().slice(0, 140) : prev.hookTitle,
    showOpeningTitle: typeof incoming.showOpeningTitle === 'boolean' ? incoming.showOpeningTitle : (prev.showOpeningTitle ?? true),
    ratingScore: typeof incoming.ratingScore === 'string' ? incoming.ratingScore.trim().slice(0, 40) : prev.ratingScore,
    config,
    ...(incoming.storyBible !== undefined ? { storyBible: incoming.storyBible } : prev.storyBible ? { storyBible: prev.storyBible } : {}),
    characterAliases,
    beats,
    ...(incoming.linterReport !== undefined
      ? { linterReport: incoming.linterReport }
      : prev.linterReport
        ? { linterReport: prev.linterReport }
        : {}),
    ...(incoming.lastGenStats !== undefined
      ? { lastGenStats: incoming.lastGenStats }
      : prev.lastGenStats
        ? { lastGenStats: prev.lastGenStats }
        : {}),
    monetization: evaluateRecapMonetization(config),
    updatedAt: new Date().toISOString(),
  };

  writeFileSync(join(dir, 'recap_project.json'), JSON.stringify(next, null, 2));
  return next;
}

function isTikTokUrl(url: string): boolean {
  return /https?:\/\/([^/]*\.)?(tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com)\//i.test(url);
}

async function downloadTikTokViaTikWm(params: {
  url: string;
  videoAbs: string;
  inspPath: string;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<void> {
  params.onProgress?.(10, 'yt-dlp bị TikTok chặn — đang thử tải qua TikWM fallback…');
  const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(params.url)}&hd=1`;
  const resp = await fetch(apiUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      Accept: 'application/json',
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!resp.ok) {
    throw new Error(`TikWM HTTP ${resp.status}`);
  }
  const json = (await resp.json()) as {
    code?: number;
    msg?: string;
    data?: {
      title?: string;
      duration?: number;
      play?: string;
      hdplay?: string;
      wmplay?: string;
      author?: { unique_id?: string; nickname?: string };
    };
  };
  if (json.code !== 0 || !json.data) {
    throw new Error(`TikWM từ chối (${json.code ?? 'err'}): ${json.msg || 'Không lấy được link video'}`);
  }
  const rawMedia = json.data.hdplay || json.data.play || json.data.wmplay;
  if (!rawMedia) {
    throw new Error('TikWM không trả về URL video hợp lệ');
  }
  const mediaUrl = rawMedia.startsWith('/') ? `https://www.tikwm.com${rawMedia}` : rawMedia;
  params.onProgress?.(16, 'Đang tải file MP4 từ TikWM…');
  const vidResp = await fetch(mediaUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
      Referer: 'https://www.tiktok.com/',
    },
    signal: AbortSignal.timeout(120_000),
  });
  if (!vidResp.ok) {
    throw new Error(`Tải MP4 từ TikWM thất bại (HTTP ${vidResp.status})`);
  }
  const buf = Buffer.from(await vidResp.arrayBuffer());
  if (buf.length < 1024) {
    throw new Error('File video tải từ TikWM quá nhỏ hoặc bị rỗng');
  }
  const tmpPath = `${params.videoAbs}.part`;
  writeFileSync(tmpPath, buf);
  renameSync(tmpPath, params.videoAbs);
  params.onProgress?.(26, 'Đã tải xong video TikTok qua TikWM!');

  if (!existsSync(params.inspPath)) {
    writeFileSync(
      params.inspPath,
      JSON.stringify(
        {
          title: json.data.title ?? '',
          description: json.data.title ?? '',
          url: params.url,
          platform: 'TikTok',
          durationSec: Number(json.data.duration ?? 0) || 0,
          author: json.data.author?.unique_id || json.data.author?.nickname || '',
        },
        null,
        2,
      ),
    );
  }
}

async function downloadRecapSourceVideo(params: {
  safeId: string;
  url: string;
  videoAbs: string;
  inspPath: string;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<void> {
  const outDir = dirname(params.videoAbs);
  mkdirSync(outDir, { recursive: true });
  const localYt = resolve(ROOT, '.venv/bin/yt-dlp');
  const ytDlp = existsSync(localYt) ? localYt : 'yt-dlp';
  const infoPath = params.videoAbs.replace(/\.mp4$/i, '.info.json');

  try {
    const useImpersonate = /https?:\/\/([^/]*\.)?(bilibili\.com|b23\.tv|tiktok\.com|vt\.tiktok\.com|vm\.tiktok\.com|douyin\.com)\//i.test(params.url);
    await new Promise<void>((ok, fail) => {
      const args = [
        '--no-warnings',
        '--no-playlist',
        '--retries',
        '4',
        '--fragment-retries',
        '4',
        '--retry-sleep',
        '2',
        '--force-ipv4',
        '--socket-timeout',
        '25',
        ...(useImpersonate ? ['--impersonate', 'chrome'] : []),
        '-f',
        'bestvideo[height<=480][vcodec^=avc]+bestaudio[ext=m4a]/bestvideo[height<=720][vcodec^=avc]+bestaudio/best[height<=720][ext=mp4]/best[ext=mp4]/best',
        '--merge-output-format',
        'mp4',
        '--write-info-json',
        '--ffmpeg-location',
        dirname(ffmpegPath),
        '-o',
        params.videoAbs,
        params.url,
      ];
      const child = spawn(ytDlp, args, { cwd: ROOT, env: process.env });
      activeRecapProcs.set(params.safeId, child);
      let settled = false;
      let errTail = '';
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { child.kill('SIGTERM'); } catch {}
        activeRecapProcs.delete(params.safeId);
        fail(new Error('Tải video nguồn quá thời gian chờ (20 phút).'));
      }, 20 * 60_000);

      const handleLine = (raw: string) => {
        const line = raw.trim();
        if (!line) return;
        const dl = /\[download\]\s+(\d+(?:\.\d+)?)%/.exec(line);
        if (dl) {
          const pct = Math.min(26, Math.max(3, 3 + Number(dl[1]) * 0.23));
          params.onProgress?.(pct, `Đang tải video nguồn (${Math.round(Number(dl[1]))}%)…`);
        } else if (/Merging formats/i.test(line)) {
          params.onProgress?.(27, 'Đang ghép video + audio nguồn…');
        } else {
          errTail = (errTail + '\n' + line).slice(-1000);
        }
      };

      let bufOut = '';
      let bufErr = '';
      child.stdout?.on('data', (c: Buffer) => {
        bufOut += c.toString('utf8');
        const lines = bufOut.split(/[\r\n]+/);
        bufOut = lines.pop() ?? '';
        lines.forEach(handleLine);
      });
      child.stderr?.on('data', (c: Buffer) => {
        bufErr += c.toString('utf8');
        const lines = bufErr.split(/[\r\n]+/);
        bufErr = lines.pop() ?? '';
        lines.forEach(handleLine);
      });
      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        activeRecapProcs.delete(params.safeId);
        fail(err);
      });
      child.on('close', (code, sig) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        activeRecapProcs.delete(params.safeId);
        if (code === 0 && existsSync(params.videoAbs)) ok();
        else if (sig === 'SIGTERM' || sig === 'SIGKILL') fail(new Error('Đã hủy tải video theo yêu cầu.'));
        else fail(new Error(`yt-dlp lỗi (${code ?? sig}): ${errTail.trim() || 'Không tải được video'}`));
      });
    });
  } catch (ytErr) {
    const msg = ytErr instanceof Error ? ytErr.message : String(ytErr);
    if (isTikTokUrl(params.url) && !/Đã hủy/i.test(msg)) {
      try {
        await downloadTikTokViaTikWm({
          url: params.url,
          videoAbs: params.videoAbs,
          inspPath: params.inspPath,
          onProgress: params.onProgress,
        });
        return;
      } catch (tikErr) {
        const tikMsg = tikErr instanceof Error ? tikErr.message : String(tikErr);
        throw new Error(`${msg}\n[TikWM fallback cũng thất bại: ${tikMsg}]`);
      }
    }
    throw ytErr;
  }

  // Persist lightweight inspection metadata without running duplicate Whisper/scene-cut passes
  if (!existsSync(params.inspPath) && existsSync(infoPath)) {
    const info = readJson<Record<string, unknown>>(infoPath);
    if (info) {
      writeFileSync(
        params.inspPath,
        JSON.stringify(
          {
            title: info.title ?? '',
            description: info.description ?? '',
            url: params.url,
            platform: info.extractor_key ?? '',
            durationSec: Number(info.duration ?? 0) || 0,
            author: info.uploader ?? info.channel ?? '',
          },
          null,
          2,
        ),
      );
    }
    try { unlinkSync(infoPath); } catch {}
  }
}

export async function extractRecap(params: {
  itemId: string;
  url?: string;
  videoPath?: string;
  sourceItemId?: string;
  parentId?: string;
  sourceTitle?: string;
  sourcePlatform?: string;
  translatedTitle?: string;
  sourceLang?: string;
  targetLang?: 'vi' | 'en';
  force?: boolean;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{ fusion: TimelineFusion; project: RecapProject }> {
  const safe = recapItemIdOf(params.itemId);
  const dir = recapDirFor(params.itemId);
  mkdirSync(dir, { recursive: true });

  // Cache reuse: if already extracted and not forced, return existing fusion + project
  const existing = readRecap(params.itemId);
  if (!params.force && existing.fusion && existing.project) {
    if (params.translatedTitle?.trim() && !existing.project.translatedTitle) {
      const updated = saveRecapProject(params.itemId, {
        translatedTitle: params.translatedTitle.trim(),
        hookTitle: existing.project.hookTitle || params.translatedTitle.trim(),
      });
      params.onProgress?.(100, 'Đã nạp lại dữ liệu trích xuất từ cache!');
      return { fusion: existing.fusion, project: updated };
    }
    params.onProgress?.(100, 'Đã nạp lại dữ liệu trích xuất từ cache!');
    return { fusion: existing.fusion, project: existing.project };
  }

  const origSourceItemId = params.sourceItemId
    ? sanitizeItemId(params.sourceItemId)
    : resolveRecapInspectedItemId(params.itemId, existing.project);
  let videoAbs = resolve(INSPECTED_DIR, origSourceItemId, 'source.mp4');
  if (params.videoPath && existsSync(resolve(ROOT, params.videoPath))) {
    videoAbs = resolve(ROOT, params.videoPath);
  } else if (!existsSync(videoAbs) && existing.project?.video && existsSync(resolve(ROOT, existing.project.video))) {
    videoAbs = resolve(ROOT, existing.project.video);
  } else if (!existsSync(videoAbs)) {
    const fallbackAbs = resolve(INSPECTED_DIR, safe, 'source.mp4');
    if (existsSync(fallbackAbs)) {
      videoAbs = fallbackAbs;
    }
  }
  const inspDir = dirname(videoAbs).startsWith(INSPECTED_DIR) ? dirname(videoAbs) : resolve(INSPECTED_DIR, origSourceItemId || safe);
  const inspPath = resolve(inspDir, 'inspection.json');
  if (!existsSync(videoAbs)) {
    if (!params.url) throw new Error('Chưa tải video nguồn và thiếu URL để tải.');
    params.onProgress?.(3, 'Đang tải video nguồn bằng yt-dlp…');
    await downloadRecapSourceVideo({
      safeId: origSourceItemId || safe,
      url: params.url,
      videoAbs,
      inspPath,
      onProgress: params.onProgress,
    });
  } else {
    params.onProgress?.(25, 'Đã có sẵn video nguồn trong cache — đang bóc tách cảnh & thoại…');
  }

  const inspection = readJson<Record<string, unknown>>(inspPath) ?? {};
  const py = existsSync(resolve(ROOT, '.venv/bin/python')) ? resolve(ROOT, '.venv/bin/python') : 'python3';
  const rawHintTitle = String(inspection.title ?? params.sourceTitle ?? params.translatedTitle ?? '').trim().slice(0, 160);

  await new Promise<void>((ok, fail) => {
    const args = [
      'core/analyze/extract_recap.py',
      '--video', videoAbs,
      '--out', dir,
      '--ffmpeg', ffmpegPath,
      '--ffprobe', ffprobePath,
      '--id', recapIdFor(params.itemId),
      '--lang', params.sourceLang || 'auto',
      ...(rawHintTitle ? ['--title', rawHintTitle] : []),
      '--separate-full',
    ];
    const child = spawn(py, args, { cwd: ROOT, env: process.env });
    activeRecapProcs.set(safe, child);
    let errTail = '';
    let buf = '';
    child.stderr.on('data', (chunk: Buffer) => {
      buf += chunk.toString('utf8');
      const lines = buf.split(/\r?\n/);
      buf = lines.pop() ?? '';
      for (const line of lines) {
        const m = /^PROGRESS:(\d+):(.+)$/.exec(line.trim());
        if (m) params.onProgress?.(28 + Number(m[1]) * 0.72, m[2]);
        else if (line.trim()) errTail = (errTail + '\n' + line).slice(-1200);
      }
    });
    child.on('error', (err) => {
      activeRecapProcs.delete(safe);
      fail(err);
    });
    child.on('close', (code, sig) => {
      activeRecapProcs.delete(safe);
      if (code === 0) ok();
      else if (sig === 'SIGTERM' || sig === 'SIGKILL') fail(new Error('Đã hủy phân tích phim theo yêu cầu.'));
      else fail(new Error(`extract_recap.py thoát mã ${code}: ${errTail.trim()}`));
    });
  });

  const fusion = readJson<TimelineFusion>(join(dir, 'timeline_fusion.json'));
  if (!fusion) throw new Error('extract_recap.py không tạo được timeline_fusion.json');

  const prevProject = readJson<RecapProject>(join(dir, 'recap_project.json'));
  const targetLang = params.targetLang ?? prevProject?.config?.targetLang ?? 'vi';
  const baseCfg = prevProject?.config
    ? sanitizeRecapConfig({ ...prevProject.config, targetLang }, defaultRecapConfig(fusion.durationSec, targetLang))
    : defaultRecapConfig(fusion.durationSec, targetLang);
  const cfg = fusion.detectedBand
    ? { ...baseCfg, band: fusion.detectedBand }
    : baseCfg;
  const rawSrcTitle = String(inspection.title ?? params.sourceTitle ?? prevProject?.sourceTitle ?? '');
  const resolvedSourceItem = basename(inspDir) || origSourceItemId || safe;
  const resolvedTranslated =
    params.translatedTitle?.trim() ||
    prevProject?.translatedTitle?.trim() ||
    (rawSrcTitle ? lookupCachedTranslatedTitle(rawSrcTitle, resolvedSourceItem, targetLang) : undefined);

  const project: RecapProject = prevProject
    ? {
        ...prevProject,
        ...(params.parentId ? { parentId: params.parentId } : {}),
        sourceItemId: prevProject.sourceItemId || resolvedSourceItem,
        translatedTitle: resolvedTranslated || prevProject.translatedTitle,
        hookTitle: prevProject.hookTitle || resolvedTranslated?.slice(0, 140),
        showOpeningTitle: prevProject.showOpeningTitle ?? true,
        sourceDurationSec: fusion.durationSec,
        video: relative(ROOT, videoAbs),
        config: cfg,
        monetization: evaluateRecapMonetization(cfg),
        updatedAt: new Date().toISOString(),
      }
    : {
        id: recapIdFor(params.itemId),
        itemId: safe,
        ...(params.parentId ? { parentId: params.parentId } : {}),
        sourceItemId: resolvedSourceItem,
        title: (resolvedTranslated || rawSrcTitle || safe).slice(0, 120),
        ...(resolvedTranslated ? { translatedTitle: resolvedTranslated.slice(0, 180) } : {}),
        ...(resolvedTranslated ? { hookTitle: resolvedTranslated.slice(0, 140) } : {}),
        showOpeningTitle: true,
        sourceUrl: params.url || String(inspection.url ?? ''),
        sourceTitle: rawSrcTitle,
        sourcePlatform: params.sourcePlatform || String(inspection.platform ?? ''),
        sourceDurationSec: fusion.durationSec,
        video: relative(ROOT, videoAbs),
        config: cfg,
        characterAliases: [],
        beats: [],
        monetization: evaluateRecapMonetization(cfg),
        updatedAt: new Date().toISOString(),
      };

  writeFileSync(join(dir, 'recap_project.json'), JSON.stringify(project, null, 2));
  return { fusion, project };
}

/**
 * Create a completely independent new version (_v2, _v3…) from an existing Movie Recap episode
 * so the original episode's timeline, script, storyboard, and rendered MP4s remain 100% untouched.
 */
export async function createFreshRecapVersion(params: {
  sourceId: string;
  mode?: 'fresh_extract' | 'clone';
  sourceLang?: string;
  targetLang?: 'vi' | 'en';
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{
  newItemId: string;
  newRecapId: string;
  fusion: TimelineFusion | null;
  project: RecapProject;
}> {
  const srcItem = recapItemIdOf(params.sourceId);
  const srcRecapId = recapIdFor(srcItem);
  const srcDir = recapDirFor(srcItem);
  const { fusion: srcFusion, project: srcProj } = readRecap(srcItem);
  if (!srcProj) {
    throw new Error('Không tìm thấy dự án Review gốc để tạo bản mới.');
  }
  const origSourceItemId = resolveRecapInspectedItemId(srcItem, srcProj);
  const newItemId = nextRecapForkItemId(srcItem);
  const newRecapId = recapIdFor(newItemId);
  const newDir = recapDirFor(newItemId);
  const mode = params.mode === 'clone' ? 'clone' : 'fresh_extract';

  if (mode === 'clone') {
    params.onProgress?.(20, `Đang nhân bản dữ liệu sang ${newRecapId} (giữ nguyên bản cũ)…`);
    mkdirSync(newDir, { recursive: true });
    const clonedCfg = sanitizeRecapConfig(
      { ...srcProj.config, ...(params.targetLang ? { targetLang: params.targetLang } : {}) },
      defaultRecapConfig(srcProj.sourceDurationSec, params.targetLang ?? srcProj.config.targetLang),
    );
    const clonedProj: RecapProject = {
      ...structuredClone(srcProj),
      id: newRecapId,
      itemId: newItemId,
      parentId: srcRecapId,
      sourceItemId: origSourceItemId,
      config: clonedCfg,
      monetization: evaluateRecapMonetization(clonedCfg),
      updatedAt: new Date().toISOString(),
    };
    writeFileSync(join(newDir, 'recap_project.json'), JSON.stringify(clonedProj, null, 2));
    if (existsSync(srcDir)) {
      for (const fn of readdirSync(srcDir)) {
        if (fn === 'recap_project.json') continue;
        if (/^(timeline_fusion\.json|timeline_digest\.txt|contact_\d+\.jpg|vocals_only\.wav|bgm_only\.wav)$/i.test(fn)) {
          copyFileSync(join(srcDir, fn), join(newDir, fn));
        }
      }
    }
    params.onProgress?.(100, `Đã tạo bản mới ${newRecapId}!`);
    return {
      newItemId,
      newRecapId,
      fusion: srcFusion,
      project: clonedProj,
    };
  }

  params.onProgress?.(5, `Khởi tạo bản mới ${newRecapId} & phân tích v2 (giữ nguyên ${srcRecapId})…`);
  const out = await extractRecap({
    itemId: newItemId,
    url: srcProj.sourceUrl || undefined,
    videoPath: srcProj.video || undefined,
    sourceItemId: origSourceItemId,
    parentId: srcRecapId,
    sourceTitle: srcProj.sourceTitle || undefined,
    sourcePlatform: srcProj.sourcePlatform || undefined,
    translatedTitle: srcProj.translatedTitle || undefined,
    sourceLang: params.sourceLang || srcFusion?.sourceLang || 'auto',
    targetLang: params.targetLang ?? srcProj.config?.targetLang ?? 'vi',
    force: true,
    onProgress: params.onProgress,
  });
  return {
    newItemId,
    newRecapId,
    ...out,
  };
}

export function checkRecapProject(itemId: string): string[] {
  const { project } = readRecap(itemId);
  if (!project) return ['Chưa trích xuất timeline phim.'];
  const errs: string[] = [];
  if (!project.beats.length) errs.push('Chưa có kịch bản review/tóm tắt nào — bấm "2. AI Viết kịch bản Review" trước.');
  const spoken = project.beats.filter((b) => b.audioOwner === 'narration' && b.narrationText.trim());
  if (!spoken.length) errs.push('Cần ít nhất 1 đoạn có lời bình (narration).');
  if (!existsSync(resolve(ROOT, project.video))) errs.push(`Thiếu file video nguồn: ${project.video}`);
  return errs;
}

export function buildRecapAgentPrompt(itemId: string): string {
  const dir = relative(ROOT, recapDirFor(itemId));
  return `Hãy đọc skill .agents/skills/movie-recap/SKILL.md cùng ${dir}/timeline_digest.txt (bản nén 6x — không cần đọc timeline_fusion.json nặng), ${dir}/contact_01.jpg và ${dir}/recap_project.json. Lập Story Bible, viết & tự chuốt kịch bản Review/Tóm tắt theo đúng Style Bible + Custom Angle (chỉ gắn anchorBlock, không cần tính clipStart/clipEnd), ghi vào ${dir}/recap_project.json rồi chạy ./scripts/env_node.sh npm run recap:resolve-clips -- --project ${dir}/recap_project.json (0 token) để tự động ghép multi-clip và lint chuẩn xác.`;
}
