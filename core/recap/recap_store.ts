import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { sanitizeItemId } from '../trends/radar.js';
import { evaluateRecapMonetization, STYLE_DEFAULTS } from './monetization.js';
import type { CharacterAlias, RecapBeat, RecapConfig, RecapProject, TimelineFusion } from './types.js';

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

export function recapIdFor(itemId: string): string {
  return `recap_${sanitizeItemId(itemId)}`.slice(0, 64);
}

export function recapDirFor(itemId: string): string {
  return resolve(RECAP_DIR, recapIdFor(itemId));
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
    band: { yPct: 0.78, hPct: 0.14 },
    voiceEngine: targetLang === 'vi' && vieneu ? 'vieneu' : 'edge',
    voiceId: targetLang === 'vi' ? (vieneu ? 'Minh Đức' : 'vi-VN-NamMinhNeural') : 'en-US-AndrewNeural',
  };
}

export function readRecap(itemId: string): {
  fusion: TimelineFusion | null;
  project: RecapProject | null;
  hasFinal: boolean;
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
  const hasFinal = existsSync(resolve(ROOT, 'workspace/output', recapIdFor(itemId), 'final.mp4'));
  return { fusion, project, hasFinal };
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
  };
}

export function saveRecapProject(itemId: string, incoming: Partial<RecapProject>): RecapProject {
  const dir = recapDirFor(itemId);
  const prev = readJson<RecapProject>(join(dir, 'recap_project.json'));
  if (!prev) throw new Error('Chưa trích xuất timeline phim — hãy bấm "1. Phân tích phim & cảnh (0 token)" trước.');

  const config = sanitizeRecapConfig(incoming.config ?? {}, prev.config);
  const owners = ['narration', 'original_dialogue', 'action_sound'] as const;

  const beats: RecapBeat[] = Array.isArray(incoming.beats)
    ? incoming.beats
        .map((b, idx) => {
          const clipStart = Math.max(0, Number(b.clipStart) || 0);
          const clipEnd = Math.max(clipStart + 0.6, Math.min(prev.sourceDurationSec || 99999, Number(b.clipEnd) || clipStart + 3));
          const audioOwner = owners.includes(b.audioOwner as (typeof owners)[number]) ? b.audioOwner : 'narration';
          const speed = Number.isFinite(Number(b.speed)) ? Math.max(0.75, Math.min(1.35, Number(b.speed))) : 1.0;
          return {
            id: idx + 1,
            clipStart: Number(clipStart.toFixed(2)),
            clipEnd: Number(clipEnd.toFixed(2)),
            audioOwner,
            narrationText: String(b.narrationText ?? '').trim().slice(0, 900),
            originalQuote: b.originalQuote ? String(b.originalQuote).trim().slice(0, 300) : undefined,
            commentaryNote: b.commentaryNote ? String(b.commentaryNote).trim().slice(0, 300) : undefined,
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
    characterAliases,
    beats,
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
  translatedTitle?: string;
  sourceLang?: string;
  targetLang?: 'vi' | 'en';
  force?: boolean;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<{ fusion: TimelineFusion; project: RecapProject }> {
  const safe = sanitizeItemId(params.itemId);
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

  const videoAbs = resolve(INSPECTED_DIR, safe, 'source.mp4');
  const inspPath = resolve(INSPECTED_DIR, safe, 'inspection.json');
  if (!existsSync(videoAbs)) {
    if (!params.url) throw new Error('Chưa tải video nguồn và thiếu URL để tải.');
    params.onProgress?.(3, 'Đang tải video nguồn bằng yt-dlp…');
    await downloadRecapSourceVideo({
      safeId: safe,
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

  await new Promise<void>((ok, fail) => {
    const args = [
      'core/analyze/extract_recap.py',
      '--video', videoAbs,
      '--out', dir,
      '--ffmpeg', ffmpegPath,
      '--ffprobe', ffprobePath,
      '--id', recapIdFor(params.itemId),
      '--lang', params.sourceLang || 'auto',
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
  const cfg = prevProject?.config ?? defaultRecapConfig(fusion.durationSec, targetLang);
  const rawSrcTitle = String(inspection.title ?? prevProject?.sourceTitle ?? '');
  const resolvedTranslated =
    params.translatedTitle?.trim() ||
    prevProject?.translatedTitle?.trim() ||
    (rawSrcTitle ? lookupCachedTranslatedTitle(rawSrcTitle, safe, targetLang) : undefined);

  const project: RecapProject = prevProject
    ? {
        ...prevProject,
        translatedTitle: resolvedTranslated || prevProject.translatedTitle,
        hookTitle: prevProject.hookTitle || resolvedTranslated?.slice(0, 140),
        showOpeningTitle: prevProject.showOpeningTitle ?? true,
        sourceDurationSec: fusion.durationSec,
        video: relative(ROOT, videoAbs),
        monetization: evaluateRecapMonetization(cfg),
        updatedAt: new Date().toISOString(),
      }
    : {
        id: recapIdFor(params.itemId),
        itemId: safe,
        title: (resolvedTranslated || String(inspection.title ?? safe)).slice(0, 120),
        ...(resolvedTranslated ? { translatedTitle: resolvedTranslated.slice(0, 180) } : {}),
        ...(resolvedTranslated ? { hookTitle: resolvedTranslated.slice(0, 140) } : {}),
        showOpeningTitle: true,
        sourceUrl: params.url || String(inspection.url ?? ''),
        sourceTitle: rawSrcTitle,
        sourcePlatform: String(inspection.platform ?? ''),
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
  return `Hãy đọc skill .agents/skills/movie-recap/SKILL.md cùng 2 file ${dir}/timeline_fusion.json và ${dir}/recap_project.json, sau đó viết kịch bản Review/Tóm tắt phim đúng theo config (độ dài, style, tỉ lệ bình luận, đổi tên nhân vật, Audio Ownership) rồi ghi kết quả (hookTitle, ratingScore, characterAliases, beats[]) vào ${dir}/recap_project.json.`;
}
