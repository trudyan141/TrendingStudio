import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { extname, join, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const ffprobePath = require('ffprobe-static').path as string;

const BGM_DIR = resolve('workspace/assets/bgm');
const CREDITS_PATH = join(BGM_DIR, 'CREDITS.json');

const ALLOWED_HOSTS = new Set([
  'cdn.freesound.org',
  'freesound.org',
  'upload.wikimedia.org',
  'commons.wikimedia.org',
  'audio.openverse.org',
  'api.openverse.org',
]);

export interface Cc0Track {
  id: string;
  title: string;
  creator: string;
  license: string;
  licenseUrl: string;
  durationSec: number | null;
  filetype: string;
  url: string;
  sourceUrl: string;
}

interface OpenverseResult {
  id?: string;
  title?: string;
  creator?: string;
  license?: string;
  license_url?: string;
  duration?: number;
  filetype?: string;
  url?: string;
  foreign_landing_url?: string;
}

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

function hasFlag(name: string): boolean {
  return process.argv.includes(name);
}

function slugify(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42) || 'track';
}

function probeDurationSec(filePath: string): number {
  const raw = execFileSync(
    ffprobePath,
    ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', filePath],
    { encoding: 'utf8' }
  ).trim();
  const dur = Number(raw);
  if (!Number.isFinite(dur) || dur <= 0.5) {
    throw new Error(`Invalid audio file (duration=${raw})`);
  }
  return Number(dur.toFixed(2));
}

async function queryOpenverse(query: string, withCategory: boolean): Promise<OpenverseResult[]> {
  const cat = withCategory ? '&category=music' : '';
  const apiUrl = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(query)}&license=cc0,pdm${cat}&page_size=20`;
  const resp = await fetch(apiUrl, { headers: { Accept: 'application/json', 'User-Agent': 'makeVideoTrending/1.0' } });
  if (!resp.ok) {
    throw new Error(`Openverse API error HTTP ${resp.status}`);
  }
  const data = (await resp.json()) as { results?: OpenverseResult[] };
  return Array.isArray(data.results) ? data.results : [];
}

export async function searchOpenverseCc0Music(
  query: string,
  opts: { minSec?: number; maxSec?: number; limit?: number } = {}
): Promise<Cc0Track[]> {
  const minSec = opts.minSec ?? 15;
  const maxSec = opts.maxSec ?? 360;
  const limit = opts.limit ?? 8;

  let raw = await queryOpenverse(query, true);
  if (raw.length === 0) {
    raw = await queryOpenverse(query, false);
  }
  if (raw.length === 0) {
    const words = query.trim().split(/\s+/).filter(Boolean);
    if (words.length >= 3) {
      raw = await queryOpenverse(`${words[0]} ${words[words.length - 1]}`, true);
      if (raw.length === 0) raw = await queryOpenverse(words[words.length - 1], false);
    } else if (words.length === 2) {
      raw = await queryOpenverse(words[words.length - 1], false);
    }
  }

  const tracks: Cc0Track[] = [];
  for (const r of raw) {
    const lic = String(r.license ?? '').toLowerCase();
    if (lic !== 'cc0' && lic !== 'pdm') continue;
    const urlStr = String(r.url ?? '');
    if (!urlStr.startsWith('https://')) continue;
    let host = '';
    try {
      host = new URL(urlStr).hostname.toLowerCase();
    } catch {
      continue;
    }
    if (!ALLOWED_HOSTS.has(host)) continue;

    const ext = String(r.filetype ?? '').toLowerCase() || extname(new URL(urlStr).pathname).replace('.', '').toLowerCase();
    if (!['mp3', 'wav', 'ogg', 'm4a'].includes(ext)) continue;

    const durSec = typeof r.duration === 'number' && r.duration > 0 ? Number((r.duration / 1000).toFixed(1)) : null;
    if (durSec !== null && (durSec < minSec || durSec > maxSec)) continue;
    if (durSec === null && ext !== 'mp3') continue;

    tracks.push({
      id: String(r.id ?? ''),
      title: String(r.title ?? 'Untitled CC0 Track').trim(),
      creator: String(r.creator ?? 'Unknown').trim(),
      license: lic.toUpperCase(),
      licenseUrl: String(r.license_url ?? 'https://creativecommons.org/publicdomain/zero/1.0/'),
      durationSec: durSec,
      filetype: ext,
      url: urlStr,
      sourceUrl: String(r.foreign_landing_url ?? urlStr),
    });
    if (tracks.length >= limit) break;
  }

  return tracks;
}

export async function downloadCc0Bgm(track: {
  url: string;
  title: string;
  creator?: string;
  license?: string;
  sourceUrl?: string;
  slug?: string;
}): Promise<{ ok: true; filename: string; filePath: string; durationSec: number; sizeKB: number; license: string }> {
  let parsed: URL;
  try {
    parsed = new URL(track.url);
  } catch {
    throw new Error('Invalid BGM URL');
  }
  if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Disallowed BGM host: ${parsed.hostname}`);
  }

  mkdirSync(BGM_DIR, { recursive: true });
  const rawExt = extname(parsed.pathname).toLowerCase();
  const ext = ['.mp3', '.wav', '.ogg', '.m4a'].includes(rawExt) ? rawExt : '.mp3';
  const baseSlug = slugify(track.slug || track.title);
  const filename = baseSlug.startsWith('cc0_ov_') ? `${baseSlug}${ext}` : `cc0_ov_${baseSlug}${ext}`;
  const filePath = join(BGM_DIR, filename);

  const resp = await fetch(track.url, { headers: { 'User-Agent': 'makeVideoTrending/1.0' } });
  if (!resp.ok) {
    throw new Error(`Download failed HTTP ${resp.status}`);
  }
  const buf = Buffer.from(await resp.arrayBuffer());
  if (buf.length < 10 * 1024 || buf.length > 25 * 1024 * 1024) {
    throw new Error(`Unexpected audio size: ${buf.length} bytes`);
  }

  writeFileSync(filePath, buf);
  let durationSec: number;
  try {
    durationSec = probeDurationSec(filePath);
  } catch (err) {
    try {
      unlinkSync(filePath);
    } catch {
      // ignore
    }
    throw err;
  }

  let credits: Array<Record<string, unknown>> = [];
  if (existsSync(CREDITS_PATH)) {
    try {
      credits = JSON.parse(readFileSync(CREDITS_PATH, 'utf8')) as Array<Record<string, unknown>>;
    } catch {
      credits = [];
    }
  }
  const filtered = credits.filter((c) => c.filename !== filename);
  filtered.push({
    filename,
    title: track.title,
    creator: track.creator ?? 'Unknown',
    license: track.license ?? 'CC0',
    sourceUrl: track.sourceUrl ?? track.url,
    durationSec,
    downloadedAt: new Date().toISOString(),
  });
  writeFileSync(CREDITS_PATH, JSON.stringify(filtered, null, 2));

  return {
    ok: true,
    filename,
    filePath,
    durationSec,
    sizeKB: Number((buf.length / 1024).toFixed(1)),
    license: track.license ?? 'CC0',
  };
}

async function main() {
  const query = getFlag('--query');
  if (!query) {
    console.error('Usage: npm run bgm:fetch -- --query "<mood keywords>" [--search-only] [--pick 0] [--out-name slug]');
    process.exit(1);
  }
  const searchOnly = hasFlag('--search-only');
  const pick = Math.max(0, Number(getFlag('--pick') ?? '0'));
  const slug = getFlag('--out-name');
  const minSec = Number(getFlag('--min-sec') ?? '15');
  const maxSec = Number(getFlag('--max-sec') ?? '360');

  const results = await searchOpenverseCc0Music(query, { minSec, maxSec, limit: 10 });
  if (searchOnly) {
    console.log(JSON.stringify({ ok: true, query, count: results.length, results }, null, 2));
    return;
  }
  if (results.length === 0) {
    throw new Error(`No CC0/PDM music found on Openverse for query: "${query}"`);
  }
  const chosen = results[Math.min(pick, results.length - 1)];
  const dl = await downloadCc0Bgm({ ...chosen, slug });
  console.log(JSON.stringify({ ...dl, query, chosenTitle: chosen.title, creator: chosen.creator, sourceUrl: chosen.sourceUrl }));
}

const isEntrypoint = process.argv[1] && resolve(process.argv[1]).endsWith('bgm_fetch.ts');
if (isEntrypoint) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
