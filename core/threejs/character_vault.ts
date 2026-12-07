/**
 * Self-Growing 3D Character & Part Vault (`core/threejs/character_vault.ts`)
 *
 * Manages `workspace/assets/3d_char_vault/`:
 *   - `index.json`                  — Normalized searchable catalog (tags, category, style, usageCount)
 *   - `parts/{hair,outfits,items,species}/<id>.json` — AI-grown declarative Vector 2D Pro `CHAR_PART_SPEC`s
 *   - `standees/<id>.png` (+ `.rig.json`) — Clean alpha-verified AI 2.5D cartoon standees
 *   - `cutouts/<id>.png`            — Clean alpha-verified AI 2.5D story prop cutouts
 *
 * Also exports the Single Source of Truth for Vector 2D Pro v5 built-in catalogs & the
 * locked `DEFAULT_AI25D_ART_DIRECTION` (2D stick-figure / cartoon bean DNA on 3D diorama).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { CastSpecies, CharPartSpec } from './types.js';

const ROOT = resolve('.');
export const CHAR_VAULT_ROOT = resolve(ROOT, 'workspace/assets/3d_char_vault');
export const CHAR_VAULT_INDEX_PATH = join(CHAR_VAULT_ROOT, 'index.json');

export const DEFAULT_AI25D_ART_DIRECTION =
  'Bold thick black ink outlines (#111827), iconic stylized 2D stick-figure / chibi-bean cartoon character, expressive oversized round cartoon head, crisp flat cel-shading with subtle rim highlight, distinctive detailed hairstyle & role-accurate outfit, simplified expressive limbs, full-body portrait 3:4 centered on solid neon chroma green #00FF00 background, zero text, zero ground shadow.';

export const DEFAULT_AI25D_CUTOUT_DIRECTION =
  'Bold thick black ink outlines (#111827), iconic stylized 2D cartoon prop, crisp flat cel-shading with bright clean colors, isolated centered on solid neon chroma green #00FF00 background, zero text, zero ground shadow, no human hands holding it unless requested.';

export const BUILTIN_HAIR_STYLES = [
  'none',
  'side_part',
  'spiky',
  'curly_crop',
  'bob_clip',
  'bun',
  'inventor_tufts',
  'bald_tufts',
  'long_straight',
  'wavy_long',
  'ponytail',
  'twin_tails',
  'pompadour',
  'afro',
  'messy_bangs',
  'ancient_topknot',
  'elder_silver_long',
  'slick_back',
] as const;

export const BUILTIN_HATS = [
  'none',
  'crown',
  'wizard_hat',
  'straw_hat',
  'chef_toque',
  'beret',
  'hood_cloak',
  'hard_hat',
  'cap',
  'headset',
  'glasses',
  'round_glasses',
  'square_glasses',
  'monocle',
] as const;

export const BUILTIN_FACIAL_HAIR = [
  'none',
  'mustache',
  'handlebar',
  'goatee',
  'chinstrap',
  'full_beard',
  'long_silver_beard',
] as const;

export const BUILTIN_OUTFITS = [
  'suit_tie',
  'polo_lanyard',
  'uniform',
  'apron',
  'bomber',
  'sweater',
  'safety_vest',
  'hoodie',
  'cardigan',
  'lab_coat',
  'peasant_vest',
  'merchant_cloak',
  'giant_tunic',
  'royal_robe',
  'chef_coat',
  'trench_coat',
  'dress',
  'ancient_hanfu',
  'sport_jersey',
  'astronaut',
] as const;

export const BUILTIN_HELD_ITEMS = [
  'none',
  'coffee_cup',
  'flask',
  'pouch',
  'axe',
  'book',
  'briefcase',
  'magnifying_glass',
  'sword',
  'wand',
  'megaphone',
] as const;

export const BUILTIN_SPECIES: readonly CastSpecies[] = [
  'human',
  'cat',
  'dog',
  'rat',
  'cow',
  'horse',
  'bird',
  'ogre',
  'dragon',
  'robot',
  'animal',
  'object',
] as const;

export type CharVaultAssetKind = 'standee' | 'cutout' | 'part';

export interface CharVaultEntry {
  id: string;
  kind: CharVaultAssetKind;
  name: string;
  tags: string[];
  style: 'ai_25d' | 'vector_pro';
  species?: CastSpecies;
  outfit?: string;
  hairStyle?: string;
  partSlot?: CharPartSpec['slot'];
  /** Relative path from workspace/assets/3d_char_vault, e.g. standees/jack.png */
  relPath: string;
  /** Web URL served by Studio under /assets/3d_char_vault/... */
  previewUrl: string;
  rigMetaRelPath?: string;
  prompt?: string;
  usageCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CharVaultIndex {
  version: '1.0';
  updatedAt: string;
  items: CharVaultEntry[];
}

export function sanitizeVaultId(raw: string): string {
  return (
    String(raw || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 56) || 'asset_item'
  );
}

export function ensureCharVaultDirs(): void {
  for (const sub of [
    '',
    'parts/hair',
    'parts/outfits',
    'parts/items',
    'parts/species',
    'standees',
    'cutouts',
  ]) {
    mkdirSync(join(CHAR_VAULT_ROOT, sub), { recursive: true });
  }
}

export function loadCharVaultIndex(): CharVaultIndex {
  ensureCharVaultDirs();
  if (!existsSync(CHAR_VAULT_INDEX_PATH)) {
    const empty: CharVaultIndex = {
      version: '1.0',
      updatedAt: new Date().toISOString(),
      items: [],
    };
    writeFileSync(CHAR_VAULT_INDEX_PATH, JSON.stringify(empty, null, 2));
    return empty;
  }
  try {
    const parsed = JSON.parse(readFileSync(CHAR_VAULT_INDEX_PATH, 'utf8')) as CharVaultIndex;
    if (!Array.isArray(parsed.items)) {
      return { version: '1.0', updatedAt: new Date().toISOString(), items: [] };
    }
    return parsed;
  } catch {
    return { version: '1.0', updatedAt: new Date().toISOString(), items: [] };
  }
}

export function saveCharVaultIndex(index: CharVaultIndex): void {
  ensureCharVaultDirs();
  index.updatedAt = new Date().toISOString();
  writeFileSync(CHAR_VAULT_INDEX_PATH, JSON.stringify(index, null, 2));
}

function partSlotSubdir(slot: CharPartSpec['slot']): string {
  if (slot === 'outfit') return 'parts/outfits';
  if (slot === 'held_item') return 'parts/items';
  if (slot === 'species') return 'parts/species';
  return 'parts/hair';
}

export function saveCharPartToVault(spec: CharPartSpec): { entry: CharVaultEntry; isNew: boolean } {
  ensureCharVaultDirs();
  const id = sanitizeVaultId(spec.id);
  const subdir = partSlotSubdir(spec.slot);
  const relPath = `${subdir}/${id}.json`;
  const absPath = join(CHAR_VAULT_ROOT, relPath);
  const now = new Date().toISOString();
  const normalized: CharPartSpec = {
    id,
    slot: spec.slot,
    name: spec.name || id.replace(/_/g, ' '),
    tags: Array.from(new Set((spec.tags || []).map((t) => String(t).toLowerCase().trim()).filter(Boolean))),
    shapes: Array.isArray(spec.shapes) ? spec.shapes.slice(0, 48) : [],
    createdAt: spec.createdAt || now,
  };
  writeFileSync(absPath, JSON.stringify(normalized, null, 2));

  const index = loadCharVaultIndex();
  const existingIdx = index.items.findIndex((x) => x.id === id && x.kind === 'part');
  const entry: CharVaultEntry = {
    id,
    kind: 'part',
    name: normalized.name || id,
    tags: normalized.tags,
    style: 'vector_pro',
    partSlot: normalized.slot,
    relPath,
    previewUrl: `/assets/3d_char_vault/${relPath}`,
    usageCount: existingIdx >= 0 ? index.items[existingIdx].usageCount : 1,
    createdAt: existingIdx >= 0 ? index.items[existingIdx].createdAt : now,
    updatedAt: now,
  };
  const isNew = existingIdx < 0;
  if (existingIdx >= 0) index.items[existingIdx] = entry;
  else index.items.push(entry);
  saveCharVaultIndex(index);
  return { entry, isNew };
}

export function loadAllCustomCharParts(): Record<string, CharPartSpec> {
  const index = loadCharVaultIndex();
  const out: Record<string, CharPartSpec> = {};
  for (const item of index.items) {
    if (item.kind !== 'part') continue;
    const abs = join(CHAR_VAULT_ROOT, item.relPath);
    if (!existsSync(abs)) continue;
    try {
      const spec = JSON.parse(readFileSync(abs, 'utf8')) as CharPartSpec;
      if (spec && spec.id && Array.isArray(spec.shapes)) {
        out[spec.id] = spec;
      }
    } catch {
      // skip corrupt part JSON
    }
  }
  return out;
}

export function saveImageAssetToVault(opts: {
  id: string;
  kind: 'standee' | 'cutout';
  name: string;
  srcPngPath: string;
  srcRigJsonPath?: string;
  tags?: string[];
  species?: CastSpecies;
  outfit?: string;
  hairStyle?: string;
  prompt?: string;
}): { entry: CharVaultEntry; isNew: boolean } {
  ensureCharVaultDirs();
  if (!existsSync(opts.srcPngPath)) {
    throw new Error(`Source PNG not found for vault save: ${opts.srcPngPath}`);
  }
  const id = sanitizeVaultId(opts.id);
  const folder = opts.kind === 'standee' ? 'standees' : 'cutouts';
  const relPath = `${folder}/${id}.png`;
  const dstPng = join(CHAR_VAULT_ROOT, relPath);
  copyFileSync(opts.srcPngPath, dstPng);

  let rigMetaRelPath: string | undefined;
  if (opts.kind === 'standee' && opts.srcRigJsonPath && existsSync(opts.srcRigJsonPath)) {
    rigMetaRelPath = `${folder}/${id}.rig.json`;
    copyFileSync(opts.srcRigJsonPath, join(CHAR_VAULT_ROOT, rigMetaRelPath));
  }

  const now = new Date().toISOString();
  const index = loadCharVaultIndex();
  const existingIdx = index.items.findIndex((x) => x.id === id && x.kind === opts.kind);
  const tagSet = new Set<string>(
    (opts.tags || [])
      .map((t) => String(t).toLowerCase().trim())
      .filter(Boolean),
  );
  if (opts.species) tagSet.add(opts.species);
  if (opts.outfit) tagSet.add(opts.outfit);
  if (opts.hairStyle && opts.hairStyle !== 'none') tagSet.add(opts.hairStyle);
  for (const tok of `${id} ${opts.name}`.toLowerCase().split(/[^a-z0-9\u00C0-\u024F\u1E00-\u1EFF]+/)) {
    if (tok.length >= 2) tagSet.add(tok);
  }

  const entry: CharVaultEntry = {
    id,
    kind: opts.kind,
    name: opts.name || id,
    tags: Array.from(tagSet).slice(0, 24),
    style: 'ai_25d',
    species: opts.species,
    outfit: opts.outfit,
    hairStyle: opts.hairStyle,
    relPath,
    previewUrl: `/assets/3d_char_vault/${relPath}`,
    rigMetaRelPath,
    prompt: opts.prompt,
    usageCount: existingIdx >= 0 ? index.items[existingIdx].usageCount + 1 : 1,
    createdAt: existingIdx >= 0 ? index.items[existingIdx].createdAt : now,
    updatedAt: now,
  };
  const isNew = existingIdx < 0;
  if (existingIdx >= 0) index.items[existingIdx] = entry;
  else index.items.push(entry);
  saveCharVaultIndex(index);
  return { entry, isNew };
}

export function getCharVaultEntry(idOrRef: string, kind?: CharVaultAssetKind): CharVaultEntry | null {
  const cleanId = sanitizeVaultId(String(idOrRef || '').replace(/^vault:/i, ''));
  const index = loadCharVaultIndex();
  const hit = index.items.find((x) => x.id === cleanId && (!kind || x.kind === kind));
  if (!hit) return null;
  if (!existsSync(join(CHAR_VAULT_ROOT, hit.relPath))) return null;
  return hit;
}

export function getCharVaultAbsPath(entry: CharVaultEntry): string {
  return join(CHAR_VAULT_ROOT, entry.relPath);
}

export function incrementVaultUsage(id: string): void {
  const index = loadCharVaultIndex();
  const hit = index.items.find((x) => x.id === id);
  if (!hit) return;
  hit.usageCount = (hit.usageCount || 0) + 1;
  hit.updatedAt = new Date().toISOString();
  saveCharVaultIndex(index);
}

function tokenizeQuery(text: string): Set<string> {
  return new Set(
    String(text || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 2),
  );
}

export interface CharVaultSearchMatch {
  entry: CharVaultEntry;
  score: number;
}

export function searchCharVault(opts: {
  query?: string;
  kind?: CharVaultAssetKind;
  species?: CastSpecies;
  outfit?: string;
  hairStyle?: string;
  tags?: string[];
  limit?: number;
}): CharVaultSearchMatch[] {
  const index = loadCharVaultIndex();
  const qTokens = tokenizeQuery(
    [opts.query || '', opts.species || '', opts.outfit || '', opts.hairStyle || '', ...(opts.tags || [])].join(' '),
  );
  const results: CharVaultSearchMatch[] = [];

  for (const entry of index.items) {
    if (opts.kind && entry.kind !== opts.kind) continue;
    if (!existsSync(join(CHAR_VAULT_ROOT, entry.relPath))) continue;
    if (opts.species && entry.species && entry.species !== opts.species) continue;

    if (qTokens.size === 0) {
      results.push({ entry, score: 0.5 });
      continue;
    }

    const eTokens = tokenizeQuery(
      [entry.id, entry.name, entry.species || '', entry.outfit || '', entry.hairStyle || '', ...entry.tags].join(' '),
    );
    let overlap = 0;
    for (const t of qTokens) {
      if (eTokens.has(t)) overlap++;
    }
    let score = overlap / Math.max(1, Math.min(qTokens.size, 6));
    if (opts.species && entry.species === opts.species) score += 0.22;
    if (opts.outfit && entry.outfit === opts.outfit) score += 0.18;
    if (opts.hairStyle && entry.hairStyle === opts.hairStyle) score += 0.12;
    score = Math.min(1, Number(score.toFixed(3)));
    if (score >= 0.2) {
      results.push({ entry, score });
    }
  }

  results.sort((a, b) => b.score - a.score || (b.entry.usageCount || 0) - (a.entry.usageCount || 0));
  return results.slice(0, opts.limit ?? 8);
}

/**
 * Compact ~150-250 token catalog summary injected into WORLD-DSL prompts so the LLM
 * can consciously decide whether to REUSE (`asset=vault:<id>`) or GENERATE NEW (`asset=new:<id>` / `CHAR_PART_SPEC|`).
 */
export function buildCharVaultPromptSummary(topicQuery = '', maxItems = 14): string {
  const index = loadCharVaultIndex();
  const existing = index.items.filter((x) => existsSync(join(CHAR_VAULT_ROOT, x.relPath)));
  if (existing.length === 0) {
    return '3D Character Vault (`workspace/assets/3d_char_vault/`): hiện chưa có asset AI/Custom Part nào — hãy dùng Built-in Vector Pro v5 hoặc tạo mới `asset=new:<id>` / `CHAR_PART_SPEC|...` để tự làm giàu kho!';
  }

  const ranked = topicQuery.trim()
    ? searchCharVault({ query: topicQuery, limit: maxItems }).map((m) => m.entry)
    : [...existing].sort((a, b) => (b.usageCount || 0) - (a.usageCount || 0)).slice(0, maxItems);

  const standees = ranked.filter((x) => x.kind === 'standee').map((x) => `${x.id}(${x.species || 'human'}:${x.tags.slice(0, 3).join(',')})`);
  const cutouts = ranked.filter((x) => x.kind === 'cutout').map((x) => `${x.id}(${x.tags.slice(0, 3).join(',')})`);
  const parts = ranked.filter((x) => x.kind === 'part').map((x) => `${x.id}[${x.partSlot}]`);

  const lines = [`3D Character Vault (${existing.length} assets sẵn sàng tái dùng 0-tok):`];
  if (standees.length) lines.push(`- Standees (\`asset=vault:<id>\`): ${standees.join(', ')}`);
  if (cutouts.length) lines.push(`- Cutouts (\`vault:<id>\`): ${cutouts.join(', ')}`);
  if (parts.length) lines.push(`- Custom Vector Parts: ${parts.join(', ')}`);
  return lines.join('\n');
}

export function getBuiltinCharCatalog() {
  return {
    hairStyles: [...BUILTIN_HAIR_STYLES],
    hats: [...BUILTIN_HATS],
    facialHair: [...BUILTIN_FACIAL_HAIR],
    outfits: [...BUILTIN_OUTFITS],
    heldItems: [...BUILTIN_HELD_ITEMS],
    species: [...BUILTIN_SPECIES],
  };
}
