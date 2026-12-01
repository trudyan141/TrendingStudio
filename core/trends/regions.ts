import type { PlatformId } from './types.js';

export interface RegionInfo {
  code: string;
  flag: string;
  name: string;
  nameEn: string;
  lang: string;
  isGroup?: boolean;
  members?: string[];
}

export const REGION_CATALOG: RegionInfo[] = [
  // Multi-market fan-out groups
  {
    code: 'ALL',
    flag: '🌍',
    name: 'Tất cả các nước (Đa vùng)',
    nameEn: 'All Countries (Multi-Region)',
    lang: 'en',
    isGroup: true,
    members: ['US', 'VN', 'GB', 'JP', 'KR', 'CN'],
  },
  {
    code: 'TIER1',
    flag: '💰',
    name: 'Tier-1 RPM Cao (US · UK · CA · AU)',
    nameEn: 'Tier-1 High RPM (US · UK · CA · AU)',
    lang: 'en',
    isGroup: true,
    members: ['US', 'GB', 'CA', 'AU'],
  },
  {
    code: 'ASIA',
    flag: '🌏',
    name: 'Châu Á (VN · JP · KR · TW · TH · CN)',
    nameEn: 'Asia (VN · JP · KR · TW · TH · CN)',
    lang: 'vi',
    isGroup: true,
    members: ['VN', 'JP', 'KR', 'TW', 'TH', 'CN'],
  },
  // Single country markets (15+)
  { code: 'US', flag: '🇺🇸', name: 'Hoa Kỳ (US)', nameEn: 'United States (US)', lang: 'en' },
  { code: 'VN', flag: '🇻🇳', name: 'Việt Nam (VN)', nameEn: 'Vietnam (VN)', lang: 'vi' },
  { code: 'GB', flag: '🇬🇧', name: 'Anh Quốc (UK)', nameEn: 'United Kingdom (UK)', lang: 'en' },
  { code: 'CA', flag: '🇨🇦', name: 'Canada (CA)', nameEn: 'Canada (CA)', lang: 'en' },
  { code: 'AU', flag: '🇦🇺', name: 'Úc (AU)', nameEn: 'Australia (AU)', lang: 'en' },
  { code: 'JP', flag: '🇯🇵', name: 'Nhật Bản (JP)', nameEn: 'Japan (JP)', lang: 'ja' },
  { code: 'KR', flag: '🇰🇷', name: 'Hàn Quốc (KR)', nameEn: 'South Korea (KR)', lang: 'ko' },
  { code: 'DE', flag: '🇩🇪', name: 'Đức (DE)', nameEn: 'Germany (DE)', lang: 'de' },
  { code: 'FR', flag: '🇫🇷', name: 'Pháp (FR)', nameEn: 'France (FR)', lang: 'fr' },
  { code: 'BR', flag: '🇧🇷', name: 'Brazil (BR)', nameEn: 'Brazil (BR)', lang: 'pt' },
  { code: 'IN', flag: '🇮🇳', name: 'Ấn Độ (IN)', nameEn: 'India (IN)', lang: 'en' },
  { code: 'TH', flag: '🇹🇭', name: 'Thái Lan (TH)', nameEn: 'Thailand (TH)', lang: 'th' },
  { code: 'ID', flag: '🇮🇩', name: 'Indonesia (ID)', nameEn: 'Indonesia (ID)', lang: 'id' },
  { code: 'TW', flag: '🇹🇼', name: 'Đài Loan (TW)', nameEn: 'Taiwan (TW)', lang: 'zh-TW' },
  { code: 'CN', flag: '🇨🇳', name: 'Trung Quốc (CN)', nameEn: 'China (CN)', lang: 'zh-CN' },
];

export const SINGLE_REGIONS = REGION_CATALOG.filter((r) => !r.isGroup);

const REGION_MAP = new Map<string, RegionInfo>(REGION_CATALOG.map((r) => [r.code, r]));

export function normalizeRegionCode(raw?: string): string {
  const up = String(raw ?? '').trim().toUpperCase();
  if (!up || up === 'GLOBAL') return 'ALL';
  if (up === 'UK') return 'GB';
  return REGION_MAP.has(up) ? up : 'US';
}

export function getRegionInfo(code?: string): RegionInfo {
  const norm = normalizeRegionCode(code);
  return REGION_MAP.get(norm) ?? REGION_CATALOG[3]; // US
}

export function getRegionLang(code?: string): string {
  return getRegionInfo(code).lang;
}

export function getRegionQueryLangBucket(code?: string): 'en' | 'vi' | 'ja' | 'ko' | 'zh' {
  const norm = normalizeRegionCode(code);
  if (norm === 'VN') return 'vi';
  if (norm === 'JP') return 'ja';
  if (norm === 'KR') return 'ko';
  if (norm === 'CN' || norm === 'TW') return 'zh';
  return 'en';
}

export function expandRegionGroup(code?: string): string[] {
  const norm = normalizeRegionCode(code);
  const info = REGION_MAP.get(norm);
  if (info?.isGroup && info.members?.length) return [...info.members];
  return [norm];
}

/**
 * Resolves the concrete list of ISO regions to query upstream for a given platform,
 * respecting Option B per-platform region overrides first, then falling back to global region.
 */
export function resolvePlatformRegions(
  platform: PlatformId,
  globalRegion?: string,
  platformRegions?: Partial<Record<PlatformId, string>>
): string[] {
  const override = platformRegions?.[platform]?.trim();
  const effective = normalizeRegionCode(override || globalRegion || 'ALL');

  // China-native platforms stay CN unless explicitly overridden to another region
  if (platform === 'bilibili' || platform === 'douyin' || platform === 'weibo' || platform === 'zhihu' || platform === 'toutiao' || platform === 'baidu' || platform === 'v2ex') {
    return ['CN'];
  }

  const expanded = expandRegionGroup(effective);
  // YouTube & TikTok are blocked in mainland CN, so skip CN when fanning out multi-market groups
  if (platform === 'youtube' || platform === 'youtube_long' || platform === 'tiktok' || platform === 'google_trends') {
    const filtered = expanded.filter((r) => r !== 'CN');
    return filtered.length > 0 ? filtered : ['US'];
  }
  return expanded;
}

/**
 * Checks whether an item's region matches the active filter region (including group codes
 * like ALL/TIER1/ASIA and per-platform overrides).
 */
export function matchesRegionFilter(
  itemRegion: string,
  itemPlatform: PlatformId,
  filterRegion?: string,
  platformRegions?: Partial<Record<PlatformId, string>>
): boolean {
  const override = platformRegions?.[itemPlatform]?.trim();
  const effective = normalizeRegionCode(override || filterRegion || 'ALL');
  if (effective === 'ALL') return true;
  // China-native platforms only exist in CN; when their chip is enabled, don't hide their items
  if (itemPlatform === 'bilibili' || itemPlatform === 'douyin' || itemPlatform === 'weibo' || itemPlatform === 'zhihu' || itemPlatform === 'toutiao' || itemPlatform === 'baidu') {
    return true;
  }
  const itemReg = String(itemRegion || 'GLOBAL').toUpperCase();
  if (itemReg === 'GLOBAL' || itemReg === 'ALL') return true;
  const allowed = new Set(expandRegionGroup(effective));
  return allowed.has(itemReg);
}
