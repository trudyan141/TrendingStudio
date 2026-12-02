import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { CompiledShadiaoScript } from './local_director.js';
import type { SeriesBible, SeriesDeltaOp, ShadiaoAspectRatio, ShadiaoFaceStyle, ShadiaoGenre } from './types.js';

const ROOT = resolve('.');
export const SERIES_ROOT = resolve(ROOT, 'workspace/series');

const DEFAULT_POWER_TIERS: Record<ShadiaoGenre, string[]> = {
  xianxia: ['Phàm Nhân', 'Luyện Khí', 'Trúc Cơ', 'Kim Đan', 'Nguyên Anh', 'Hóa Thần', 'Đại Đế'],
  xuanhuan: ['Cấp F', 'Cấp E', 'Cấp D', 'Cấp C', 'Cấp B', 'Cấp A', 'Cấp S', 'Cấp SS', 'Cấp SSS'],
  zombie: ['Người Thường', 'Sinh Tồn', 'Thức Tỉnh', 'Tinh Anh', 'Biến Dị Cấp S', 'Chúa Tể'],
  modern: ['Thực Tập', 'Nhân Viên', 'Trưởng Phòng', 'Giám Đốc', 'Tổng Tài', 'Chủ Tịch'],
};

export function seriesDirOf(seriesId: string): string {
  const safe = seriesId.replace(/[^a-z0-9_-]/gi, '_').toLowerCase();
  return join(SERIES_ROOT, safe);
}

export function readSeriesBible(seriesId: string): SeriesBible | null {
  const p = join(seriesDirOf(seriesId), 'SERIES_BIBLE.json');
  if (!existsSync(p)) return null;
  try {
    return JSON.parse(readFileSync(p, 'utf8')) as SeriesBible;
  } catch {
    return null;
  }
}

export function listSeriesBibles(): SeriesBible[] {
  if (!existsSync(SERIES_ROOT)) return [];
  const out: SeriesBible[] = [];
  for (const name of readdirSync(SERIES_ROOT)) {
    const bible = readSeriesBible(name);
    if (bible) out.push(bible);
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function createOrLoadSeriesBible(opts: {
  seriesId: string;
  title: string;
  genre: ShadiaoGenre;
  aspectRatio: ShadiaoAspectRatio;
  defaultFaceStyle: ShadiaoFaceStyle;
  corePremise?: string;
}): SeriesBible {
  const existing = readSeriesBible(opts.seriesId);
  if (existing) return existing;
  const dir = seriesDirOf(opts.seriesId);
  mkdirSync(join(dir, 'snapshots'), { recursive: true });
  const bible: SeriesBible = {
    schemaVersion: 1,
    seriesId: opts.seriesId,
    title: opts.title,
    genre: opts.genre,
    aspectRatio: opts.aspectRatio,
    defaultFaceStyle: opts.defaultFaceStyle,
    worldRules: {
      powerTiers: DEFAULT_POWER_TIERS[opts.genre],
      corePremise: opts.corePremise ?? opts.title,
    },
    castRegistry: {},
    openThreads: [],
    episodes: [],
    updatedAt: new Date().toISOString(),
  };
  writeFileSync(join(dir, 'SERIES_BIBLE.json'), JSON.stringify(bible, null, 2), 'utf8');
  return bible;
}

/**
 * Selective Memory Extractor (<250 tokens):
 * Extracts ONLY worldRules, active alive/injured characters, last episode's endingHook,
 * and open foreshadowing threads — preventing token bloat even at Episode 50!
 */
export function buildSelectiveSeriesPromptBlock(bible: SeriesBible): string {
  const lines: string[] = [
    `SERIES_MEMORY|${bible.seriesId}|${bible.title}|genre=${bible.genre}|nextEp=${bible.episodes.length + 1}`,
    `TIERS|${bible.worldRules.powerTiers.join(' > ')}`,
    `PREMISE|${bible.worldRules.corePremise}`,
  ];
  const activeCast = Object.values(bible.castRegistry)
    .filter((c) => c.status !== 'dead')
    .slice(0, 6);
  for (const c of activeCast) {
    lines.push(`CAST|${c.id}|${c.name}|realm=${c.currentRealm}|status=${c.status}|trait=${c.personality.slice(0, 60)}`);
  }
  const deadCast = Object.values(bible.castRegistry).filter((c) => c.status === 'dead');
  if (deadCast.length > 0) {
    lines.push(`DEAD_DO_NOT_REVIVE|${deadCast.map((c) => `${c.id}(${c.name})`).join(', ')}`);
  }
  const lastEp = bible.episodes[bible.episodes.length - 1];
  if (lastEp) {
    lines.push(`LAST_EP_${lastEp.ep}|${lastEp.summary.slice(0, 140)}`);
    lines.push(`CONTINUE_FROM_HOOK|${lastEp.endingHook}`);
  }
  const open = bible.openThreads.filter((t) => t.status === 'OPEN').slice(0, 4);
  for (const t of open) {
    lines.push(`OPEN_THREAD|${t.id}|${t.text}`);
  }
  return lines.join('\n');
}

/**
 * Commits an episode + its Single-Pass DELTA lines into SERIES_BIBLE.json with automatic snapshot backup.
 */
export function commitEpisodeToSeriesBible(
  bible: SeriesBible,
  episodeId: string,
  script: CompiledShadiaoScript,
  deltas: SeriesDeltaOp[],
  durationSec = 60,
): SeriesBible {
  const dir = seriesDirOf(bible.seriesId);
  mkdirSync(join(dir, 'snapshots'), { recursive: true });
  const epNum = bible.episodes.length + 1;

  // Save rollback snapshot before mutating
  writeFileSync(join(dir, 'snapshots', `bible_before_ep${String(epNum).padStart(2, '0')}.json`), JSON.stringify(bible, null, 2), 'utf8');

  // Lock all cast assets & voices used in this episode
  for (const [charId, ch] of Object.entries(script.shadiao.characters)) {
    if (!bible.castRegistry[charId]) {
      bible.castRegistry[charId] = {
        id: charId,
        name: ch.name,
        aliases: [],
        gender: ch.gender,
        vaultAssetId: ch.vaultAssetId,
        imagePath: ch.imagePath,
        costumeHistory: [{ fromEp: epNum, assetId: ch.vaultAssetId, note: ch.description.slice(0, 80) }],
        faceStyle: ch.faceStyle ?? bible.defaultFaceStyle,
        voiceId: script.voice_defaults[charId] ?? 'Minh Đức',
        voiceRole: ch.voiceRole,
        currentRealm: ch.realm ?? bible.worldRules.powerTiers[1] ?? 'Sơ cấp',
        inventory: [],
        status: 'alive',
        personality: ch.description.slice(0, 90),
        relationships: {},
      };
    } else if (ch.vaultAssetId && bible.castRegistry[charId].vaultAssetId !== ch.vaultAssetId) {
      bible.castRegistry[charId].vaultAssetId = ch.vaultAssetId;
      bible.castRegistry[charId].imagePath = ch.imagePath;
      bible.castRegistry[charId].costumeHistory.push({ fromEp: epNum, assetId: ch.vaultAssetId, note: `Đổi skin Tập ${epNum}` });
    }
  }

  let nextHook = script.scenes[script.scenes.length - 1]?.narration ?? '';
  for (const d of deltas) {
    if (d.op === 'NEW_CHAR' && d.args[0]) {
      const [id, name, realm, note] = d.args;
      if (bible.castRegistry[id]) {
        if (realm) bible.castRegistry[id].currentRealm = realm;
        if (note) bible.castRegistry[id].personality = note;
      } else {
        bible.castRegistry[id] = {
          id,
          name: name || id,
          aliases: [],
          gender: 'male',
          costumeHistory: [],
          faceStyle: bible.defaultFaceStyle,
          voiceId: 'Minh Đức',
          voiceRole: 'ally' as unknown as 'mc_witty',
          currentRealm: realm || bible.worldRules.powerTiers[1],
          inventory: [],
          status: 'alive',
          personality: note || '',
          relationships: {},
        };
      }
    } else if (d.op === 'REALM_UP' && d.args[0] && bible.castRegistry[d.args[0]]) {
      bible.castRegistry[d.args[0]].currentRealm = d.args[1] || bible.castRegistry[d.args[0]].currentRealm;
    } else if (d.op === 'STATUS' && d.args[0] && bible.castRegistry[d.args[0]]) {
      const st = d.args[1] as 'alive' | 'injured' | 'dead' | 'missing';
      if (['alive', 'injured', 'dead', 'missing'].includes(st)) {
        bible.castRegistry[d.args[0]].status = st;
      }
    } else if (d.op === 'THREAD_ADD' && d.args[0]) {
      const [tid, text] = d.args;
      if (!bible.openThreads.some((t) => t.id === tid)) {
        bible.openThreads.push({ id: tid, status: 'OPEN', sinceEp: epNum, text: text || tid });
      }
    } else if (d.op === 'THREAD_CLOSE' && d.args[0]) {
      const found = bible.openThreads.find((t) => t.id === d.args[0]);
      if (found) {
        found.status = 'RESOLVED';
        found.resolvedEp = epNum;
        found.resolution = d.args[1] || 'Đã giải quyết';
      }
    } else if (d.op === 'NEXT_HOOK' && d.args[0]) {
      nextHook = d.args.join(' ');
    }
  }

  const summary = script.scenes
    .slice(0, 3)
    .map((s) => s.narration)
    .join(' ')
    .slice(0, 180);

  bible.episodes.push({
    ep: epNum,
    episodeId,
    episodeDir: `workspace/output/${episodeId}`,
    title: script.title,
    summary,
    endingHook: nextHook,
    lastLocation: script.scenes[script.scenes.length - 1]?.location ?? 'main_stage',
    durationSec,
    createdAt: new Date().toISOString(),
  });
  bible.updatedAt = new Date().toISOString();
  writeFileSync(join(dir, 'SERIES_BIBLE.json'), JSON.stringify(bible, null, 2), 'utf8');
  return bible;
}

export function saveSeriesBible(bible: SeriesBible): SeriesBible {
  const dir = seriesDirOf(bible.seriesId);
  mkdirSync(join(dir, 'snapshots'), { recursive: true });
  bible.updatedAt = new Date().toISOString();
  writeFileSync(join(dir, 'SERIES_BIBLE.json'), JSON.stringify(bible, null, 2), 'utf8');
  return bible;
}

export function listSeriesSnapshots(seriesId: string): Array<{ file: string; mtime: string }> {
  const snapDir = join(seriesDirOf(seriesId), 'snapshots');
  if (!existsSync(snapDir)) return [];
  return readdirSync(snapDir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .reverse()
    .map((file) => ({
      file,
      mtime: file.replace(/^bible_/, '').replace(/\.json$/, ''),
    }));
}

export function rollbackSeriesSnapshot(seriesId: string, snapshotFile: string): SeriesBible | null {
  const safeFile = snapshotFile.replace(/[^a-z0-9_.-]/gi, '');
  const dir = seriesDirOf(seriesId);
  const snapPath = join(dir, 'snapshots', safeFile);
  if (!existsSync(snapPath)) return null;
  const current = readSeriesBible(seriesId);
  if (current) {
    writeFileSync(join(dir, 'snapshots', `bible_before_rollback_${Date.now()}.json`), JSON.stringify(current, null, 2), 'utf8');
  }
  const restored = JSON.parse(readFileSync(snapPath, 'utf8')) as SeriesBible;
  return saveSeriesBible(restored);
}

/**
 * Costume Evolution / Skin Swap (Phase 2):
 * Lets a character evolve outfits across episodes (e.g. ragged robes -> Emperor gold robes)
 * while keeping the exact same character ID, faceStyle, voiceId, and lore continuity!
 */
export function evolveSeriesCharacterCostume(
  seriesId: string,
  charId: string,
  opts: { assetId?: string; imagePath?: string; note: string; fromEp?: number },
): SeriesBible | null {
  const bible = readSeriesBible(seriesId);
  if (!bible || !bible.castRegistry[charId]) return null;
  const dir = seriesDirOf(seriesId);
  mkdirSync(join(dir, 'snapshots'), { recursive: true });
  writeFileSync(join(dir, 'snapshots', `bible_before_skin_${charId}_${Date.now()}.json`), JSON.stringify(bible, null, 2), 'utf8');

  const entry = bible.castRegistry[charId];
  const epNum = opts.fromEp ?? bible.episodes.length + 1;
  if (opts.assetId) entry.vaultAssetId = opts.assetId;
  if (opts.imagePath) entry.imagePath = opts.imagePath;
  entry.costumeHistory.push({
    fromEp: epNum,
    assetId: opts.assetId,
    note: opts.note || `Tiến hóa trang phục Tập ${epNum}`,
  });
  return saveSeriesBible(bible);
}

export function updateSeriesCastEntry(
  seriesId: string,
  charId: string,
  patch: Partial<{
    name: string;
    currentRealm: string;
    status: 'alive' | 'injured' | 'dead' | 'missing';
    faceStyle: ShadiaoFaceStyle;
    voiceId: string;
    personality: string;
  }>,
): SeriesBible | null {
  const bible = readSeriesBible(seriesId);
  if (!bible || !bible.castRegistry[charId]) return null;
  Object.assign(bible.castRegistry[charId], patch);
  return saveSeriesBible(bible);
}

export function upsertSeriesThread(
  seriesId: string,
  thread: { id?: string; text: string; status?: 'OPEN' | 'RESOLVED'; resolution?: string },
): SeriesBible | null {
  const bible = readSeriesBible(seriesId);
  if (!bible) return null;
  const tid = thread.id || `T${bible.openThreads.length + 1}`;
  const existing = bible.openThreads.find((t) => t.id === tid);
  if (existing) {
    if (thread.text) existing.text = thread.text;
    if (thread.status) {
      existing.status = thread.status;
      if (thread.status === 'RESOLVED') existing.resolvedEp = bible.episodes.length;
    }
    if (thread.resolution) existing.resolution = thread.resolution;
  } else {
    bible.openThreads.push({
      id: tid,
      status: thread.status ?? 'OPEN',
      sinceEp: Math.max(1, bible.episodes.length),
      text: thread.text,
      resolution: thread.resolution,
    });
  }
  return saveSeriesBible(bible);
}
