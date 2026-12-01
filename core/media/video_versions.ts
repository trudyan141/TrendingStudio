import { existsSync, readdirSync, renameSync, statSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';

export interface VideoVersionInfo {
  filename: string;
  stem: string;
  sizeBytes: number;
  mtimeMs: number;
  isDefault: boolean;
}

const IGNORED_MP4 = new Set(['video_raw.mp4']);

/**
 * Sanitize a user-supplied video version name into a safe single-segment `.mp4` filename.
 * Preserves letters/digits/Vietnamese Unicode characters, spaces -> underscores, and `-`/`_`/`.`.
 */
export function sanitizeVersionFilename(raw: string): string {
  const base = basename(String(raw ?? '').trim());
  const noExt = base.replace(/\.mp4$/i, '').trim();
  const cleaned = noExt
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '')
    .replace(/\s+/g, '_')
    .replace(/^\.+/, '')
    .replace(/\.+$/, '')
    .slice(0, 80);
  if (!cleaned || cleaned.toLowerCase() === 'video_raw' || cleaned.startsWith('_')) {
    return '';
  }
  return `${cleaned}.mp4`;
}

/**
 * List all exported video versions (`.mp4`) in an episode output directory,
 * excluding internal/temporary files like `video_raw.mp4` or `_*.mp4`.
 * Sorted newest first.
 */
export function listVideoVersions(outDir: string): VideoVersionInfo[] {
  if (!outDir || !existsSync(outDir)) return [];
  const items: VideoVersionInfo[] = [];
  for (const name of readdirSync(outDir)) {
    if (name.startsWith('.') || name.startsWith('_')) continue;
    if (extname(name).toLowerCase() !== '.mp4') continue;
    if (IGNORED_MP4.has(name.toLowerCase())) continue;
    const full = join(outDir, name);
    try {
      const st = statSync(full);
      if (!st.isFile()) continue;
      items.push({
        filename: name,
        stem: name.replace(/\.mp4$/i, ''),
        sizeBytes: st.size,
        mtimeMs: st.mtimeMs,
        isDefault: name.toLowerCase() === 'final.mp4',
      });
    } catch {
      // ignore transient files
    }
  }
  return items.sort((a, b) => b.mtimeMs - a.mtimeMs || a.filename.localeCompare(b.filename));
}

/**
 * Pick the next non-colliding version filename (`v2.mp4`, `v3.mp4`, ...).
 * If no video exists yet, defaults to `final.mp4`.
 */
export function nextAutoVersionFilename(outDir: string): string {
  const existing = listVideoVersions(outDir);
  if (existing.length === 0) return 'final.mp4';
  const taken = new Set(existing.map((v) => v.filename.toLowerCase()));
  let n = Math.max(2, existing.length + 1);
  // Also respect highest v<N>.mp4 already present
  for (const v of existing) {
    const m = /^v(\d+)$/i.exec(v.stem);
    if (m) n = Math.max(n, Number(m[1]) + 1);
  }
  while (taken.has(`v${n}.mp4`)) n += 1;
  return `v${n}.mp4`;
}

/**
 * Resolve the target `.mp4` path for a render job.
 * - `newVersion: true` NEVER overwrites an existing file.
 * - `outFile` (optional) requests a specific filename (auto-suffixed if `newVersion: true` and already taken).
 * - Otherwise overwrites `outFile` (if valid) or `final.mp4`.
 */
export function resolveRenderOutputFile(
  outDir: string,
  opts?: { newVersion?: boolean; outFile?: string | null },
): { filename: string; fullPath: string } {
  const newVersion = Boolean(opts?.newVersion);
  const requested = opts?.outFile ? sanitizeVersionFilename(opts.outFile) : '';

  if (newVersion) {
    if (requested) {
      let candidate = requested;
      const stem = candidate.replace(/\.mp4$/i, '');
      let idx = 2;
      while (existsSync(resolve(outDir, candidate))) {
        candidate = `${stem}_${idx}.mp4`;
        idx += 1;
      }
      return { filename: candidate, fullPath: resolve(outDir, candidate) };
    }
    const auto = nextAutoVersionFilename(outDir);
    return { filename: auto, fullPath: resolve(outDir, auto) };
  }

  const target = requested || 'final.mp4';
  return { filename: target, fullPath: resolve(outDir, target) };
}

/**
 * Rename an exported video version inside `outDir` without allowing path traversal or overwrites.
 */
export function renameVideoVersion(
  outDir: string,
  fromRaw: string,
  toRaw: string,
): { ok: true; filename: string; versions: VideoVersionInfo[] } | { ok: false; error: string } {
  if (!outDir || !existsSync(outDir)) {
    return { ok: false, error: 'Thư mục output không tồn tại.' };
  }
  const fromName = basename(String(fromRaw ?? '').trim());
  if (!fromName || fromName !== String(fromRaw ?? '').trim() || extname(fromName).toLowerCase() !== '.mp4' || IGNORED_MP4.has(fromName.toLowerCase())) {
    return { ok: false, error: 'Tên file gốc không hợp lệ.' };
  }
  const fromPath = resolve(outDir, fromName);
  if (!existsSync(fromPath)) {
    return { ok: false, error: `Không tìm thấy file ${fromName}.` };
  }
  const toName = sanitizeVersionFilename(toRaw);
  if (!toName) {
    return { ok: false, error: 'Tên version mới không hợp lệ (không được để trống hoặc trùng tên hệ thống).' };
  }
  if (toName.toLowerCase() === fromName.toLowerCase() && toName === fromName) {
    return { ok: true, filename: toName, versions: listVideoVersions(outDir) };
  }
  const toPath = resolve(outDir, toName);
  if (toName.toLowerCase() !== fromName.toLowerCase() && existsSync(toPath)) {
    return { ok: false, error: `Đã tồn tại video tên "${toName}". Vui lòng chọn tên khác.` };
  }
  renameSync(fromPath, toPath);
  return { ok: true, filename: toName, versions: listVideoVersions(outDir) };
}
