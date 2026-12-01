import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

export type FontGroupId = 'calligraphy' | 'poetic_serif' | 'modern_vi' | 'handwriting' | 'viral_bold' | 'custom';

export interface FontCatalogItem {
  id: string;
  fileName: string;
  filePath: string;
  url: string;
  /** Exact OpenType family name expected by libass & JASSUB. */
  family: string;
  label: string;
  group: FontGroupId;
  groupLabelVi: string;
  groupLabelEn: string;
  recommendedForSong?: boolean;
}

export const FONTS_DIR = resolve('workspace/assets/fonts');

const KNOWN_META: Record<
  string,
  { label: string; group: FontGroupId; recommendedForSong?: boolean }
> = {
  'Charm': { label: 'Charm (Thư pháp Cổ trang)', group: 'calligraphy', recommendedForSong: true },
  'Charmonman': { label: 'Charmonman (Thư pháp Á Đông)', group: 'calligraphy', recommendedForSong: true },
  'Great Vibes': { label: 'Great Vibes (Chữ ký Bay bổng)', group: 'calligraphy', recommendedForSong: true },
  'Playwrite VN': { label: 'Playwrite VN (Chữ thảo Việt)', group: 'calligraphy', recommendedForSong: true },
  'Cormorant Garamond SemiBold': { label: 'Cormorant Garamond (Cổ phong Thơ)', group: 'poetic_serif', recommendedForSong: true },
  'Playfair Display': { label: 'Playfair Display (Ballad Điện ảnh)', group: 'poetic_serif', recommendedForSong: true },
  'Lora SemiBold': { label: 'Lora (Văn học Dịu dàng)', group: 'poetic_serif', recommendedForSong: true },
  'Be Vietnam Pro': { label: 'Be Vietnam Pro Bold (Chuẩn Việt · Mặc định)', group: 'modern_vi' },
  'Be Vietnam Pro SemiBold': { label: 'Be Vietnam Pro SemiBold (Thanh mảnh)', group: 'modern_vi' },
  'Montserrat': { label: 'Montserrat (Hiện đại Pop/MV)', group: 'modern_vi', recommendedForSong: true },
  'Dancing Script': { label: 'Dancing Script (Viết tay Lãng mạn)', group: 'handwriting', recommendedForSong: true },
  'Mali SemiBold': { label: 'Mali (Dễ thương / Anime Chill)', group: 'handwriting', recommendedForSong: true },
  'Paytone One': { label: 'Paytone One (Đậm Viral / Shorts)', group: 'viral_bold' },
  'Anton': { label: 'Anton (Siêu dày Thumbnail Viral)', group: 'viral_bold' },
  'Oswald': { label: 'Oswald Bold (Cao gọn YouTube)', group: 'viral_bold' },
  'Barlow Condensed ExtraBold': { label: 'Barlow Condensed ExtraBold (Đậm Hiện đại)', group: 'viral_bold' },
};

const GROUP_LABELS: Record<FontGroupId, { vi: string; en: string; order: number }> = {
  calligraphy: { vi: '🏮 Thư pháp / Cổ trang Việt', en: '🏮 Vietnamese Calligraphy', order: 1 },
  poetic_serif: { vi: '🎭 Cổ phong Serif / Điện ảnh', en: '🎭 Poetic Serif & Cinema', order: 2 },
  modern_vi: { vi: '💎 Hiện đại chuẩn Tiếng Việt', en: '💎 Modern Vietnamese Sans', order: 3 },
  handwriting: { vi: '✍️ Viết tay / Acoustic / Chill', en: '✍️ Handwriting & Chill', order: 4 },
  viral_bold: { vi: '🔥 Đậm Viral Shorts / EDM', en: '🔥 Bold Viral & EDM', order: 5 },
  custom: { vi: '📁 Font tự thêm (workspace/assets/fonts)', en: '📁 Custom User Fonts', order: 6 },
};

/**
 * Pure Node.js OpenType/TrueType `name` table parser (reads nameID 1 = Font Family).
 * Works on any .ttf / .otf file including custom SVN-*, UTM-*, iCiel-* Vietnamese fonts.
 */
export function readOpenTypeFamily(filePath: string): string | null {
  try {
    const buf = readFileSync(filePath);
    if (buf.length < 16) return null;
    const numTables = buf.readUInt16BE(4);
    let nameOffset = 0;
    for (let i = 0; i < numTables; i++) {
      const off = 12 + i * 16;
      if (off + 16 > buf.length) break;
      const tag = buf.subarray(off, off + 4).toString('latin1');
      if (tag === 'name') {
        nameOffset = buf.readUInt32BE(off + 8);
        break;
      }
    }
    if (!nameOffset || nameOffset + 6 > buf.length) return null;
    const count = buf.readUInt16BE(nameOffset + 2);
    const stringOffset = buf.readUInt16BE(nameOffset + 4);
    let fallback: string | null = null;
    for (let i = 0; i < count; i++) {
      const ro = nameOffset + 6 + i * 12;
      if (ro + 12 > buf.length) break;
      const platformId = buf.readUInt16BE(ro);
      const langId = buf.readUInt16BE(ro + 4);
      const nameId = buf.readUInt16BE(ro + 6);
      const length = buf.readUInt16BE(ro + 8);
      const offset = buf.readUInt16BE(ro + 10);
      if (nameId !== 1) continue;
      const start = nameOffset + stringOffset + offset;
      if (start + length > buf.length) continue;
      const slice = buf.subarray(start, start + length);
      let decoded = '';
      if (platformId === 3 || platformId === 0) {
        // UTF-16BE
        const swapped = Buffer.allocUnsafe(slice.length);
        for (let j = 0; j + 1 < slice.length; j += 2) {
          swapped[j] = slice[j + 1];
          swapped[j + 1] = slice[j];
        }
        decoded = swapped.toString('utf16le').replace(/\0/g, '').trim();
      } else if (platformId === 1) {
        decoded = slice.toString('latin1').replace(/\0/g, '').trim();
      }
      if (!decoded) continue;
      if (platformId === 3 && (langId === 0x0409 || langId === 0)) return decoded;
      if (!fallback) fallback = decoded;
    }
    return fallback;
  } catch {
    return null;
  }
}

export function listSubtitleFonts(): FontCatalogItem[] {
  if (!existsSync(FONTS_DIR)) return [];
  const files = readdirSync(FONTS_DIR)
    .filter((f) => /\.(ttf|otf)$/i.test(f) && !f.startsWith('.'))
    .sort();

  const seen = new Map<string, FontCatalogItem>();
  for (const fileName of files) {
    const filePath = join(FONTS_DIR, fileName);
    const family =
      readOpenTypeFamily(filePath) ??
      fileName.slice(0, -extname(fileName).length).replace(/[-_]+/g, ' ');
    if (seen.has(family)) continue;
    const known = KNOWN_META[family];
    const group: FontGroupId = known?.group ?? 'custom';
    seen.set(family, {
      id: fileName.slice(0, -extname(fileName).length),
      fileName,
      filePath,
      url: `/media/fonts/${encodeURIComponent(fileName)}`,
      family,
      label: known?.label ?? `${family} (Custom)`,
      group,
      groupLabelVi: GROUP_LABELS[group].vi,
      groupLabelEn: GROUP_LABELS[group].en,
      recommendedForSong: known?.recommendedForSong ?? false,
    });
  }

  return [...seen.values()].sort((a, b) => {
    const oa = GROUP_LABELS[a.group].order;
    const ob = GROUP_LABELS[b.group].order;
    if (oa !== ob) return oa - ob;
    return a.label.localeCompare(b.label);
  });
}

export function resolveFontFilePath(fileName: string): string | null {
  const safe = fileName.replace(/[^a-zA-Z0-9._\-\s]/g, '');
  if (!safe || safe.includes('..')) return null;
  const p = resolve(FONTS_DIR, safe);
  if (!p.startsWith(FONTS_DIR) || !existsSync(p)) return null;
  return p;
}
