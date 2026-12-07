/**
 * CC0 3D GLB Asset Vault + Local Offline ONNX Semantic Search (`core/threejs/vault_store.ts`)
 * - Zero API tokens! Reuses `@huggingface/transformers` (`Xenova/paraphrase-multilingual-MiniLM-L12-v2`)
 *   already cached in `workspace/assets/shadiao_vault/.onnx_cache`.
 * - Persists catalog to `workspace/assets/3d_vault/catalog.json`
 *   and normalized Float32 vectors to `workspace/assets/3d_vault/catalog_vectors.bin`.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { cosineFloat32, embedTextLocal } from '../shadiao/local_embeddings.js';
import type { ThreeDAssetCategory, ThreeDVaultCatalog, ThreeDVaultItem } from './types.js';

const ROOT = resolve('.');
export const THREE_VAULT_DIR = resolve(ROOT, 'workspace/assets/3d_vault');
export const THREE_VAULT_MODELS_DIR = join(THREE_VAULT_DIR, 'models');
export const THREE_CATALOG_PATH = join(THREE_VAULT_DIR, 'catalog.json');
export const THREE_VECTORS_BIN = join(THREE_VAULT_DIR, 'catalog_vectors.bin');
export const THREE_VECTORS_META = join(THREE_VAULT_DIR, 'catalog_vectors.meta.json');

interface VectorMeta {
  modelId: string;
  dim: number;
  updatedAt: string;
  entries: Array<{ id: string; textHash: string; index: number }>;
}

export function readThreeDVaultCatalog(): ThreeDVaultCatalog {
  if (!existsSync(THREE_CATALOG_PATH)) {
    return { version: '1.0.0', updatedAt: new Date().toISOString(), totalModels: 0, items: [] };
  }
  try {
    return JSON.parse(readFileSync(THREE_CATALOG_PATH, 'utf8')) as ThreeDVaultCatalog;
  } catch {
    return { version: '1.0.0', updatedAt: new Date().toISOString(), totalModels: 0, items: [] };
  }
}

export function writeThreeDVaultCatalog(items: ThreeDVaultItem[]): ThreeDVaultCatalog {
  mkdirSync(THREE_VAULT_DIR, { recursive: true });
  const catalog: ThreeDVaultCatalog = {
    version: '1.0.0',
    updatedAt: new Date().toISOString(),
    totalModels: items.length,
    items,
  };
  writeFileSync(THREE_CATALOG_PATH, JSON.stringify(catalog, null, 2));
  return catalog;
}

function hashText(s: string): string {
  return createHash('sha256').update(s).digest('hex').slice(0, 16);
}

export function buildThreeDItemText(item: ThreeDVaultItem): string {
  return `${item.category} ${item.pack} ${item.name} ${item.description} ${item.tags.join(' ')}`.trim();
}

export function readThreeDVectorIndexSync(): { dim: number; vectors: Map<string, Float32Array> } | null {
  if (!existsSync(THREE_VECTORS_BIN) || !existsSync(THREE_VECTORS_META)) return null;
  try {
    const meta = JSON.parse(readFileSync(THREE_VECTORS_META, 'utf8')) as VectorMeta;
    const raw = readFileSync(THREE_VECTORS_BIN);
    const floats = new Float32Array(raw.buffer, raw.byteOffset, Math.floor(raw.byteLength / 4));
    const vectors = new Map<string, Float32Array>();
    for (const entry of meta.entries) {
      const start = entry.index * meta.dim;
      if (start + meta.dim <= floats.length) {
        vectors.set(entry.id, floats.subarray(start, start + meta.dim));
      }
    }
    return { dim: meta.dim, vectors };
  } catch {
    return null;
  }
}

/**
 * Incrementally computes & saves ONNX embeddings for all 3D Vault items into `catalog_vectors.bin`.
 */
export async function syncThreeDVaultEmbeddings(items: ThreeDVaultItem[]): Promise<{
  ok: boolean;
  dim: number;
  embeddedCount: number;
  reusedCount: number;
  error?: string;
}> {
  const existing = readThreeDVectorIndexSync();
  const prevMeta: VectorMeta | null = existsSync(THREE_VECTORS_META)
    ? (JSON.parse(readFileSync(THREE_VECTORS_META, 'utf8')) as VectorMeta)
    : null;
  const prevHashById = new Map((prevMeta?.entries ?? []).map((e) => [e.id, e.textHash]));

  let dim = existing?.dim ?? 384;
  let embeddedCount = 0;
  let reusedCount = 0;
  const rows: Array<{ id: string; textHash: string; vec: Float32Array }> = [];

  for (const item of items) {
    const text = buildThreeDItemText(item);
    const textHash = hashText(text);
    const prevVec = existing?.vectors.get(item.id);
    if (prevVec && prevHashById.get(item.id) === textHash) {
      rows.push({ id: item.id, textHash, vec: prevVec });
      reusedCount++;
      continue;
    }
    const vec = await embedTextLocal(text);
    if (!vec) {
      return {
        ok: false,
        dim,
        embeddedCount,
        reusedCount,
        error: 'Unable to initialize local ONNX embedding model',
      };
    }
    dim = vec.length;
    rows.push({ id: item.id, textHash, vec });
    embeddedCount++;
  }

  mkdirSync(THREE_VAULT_DIR, { recursive: true });
  const flat = new Float32Array(rows.length * dim);
  const entries: VectorMeta['entries'] = [];
  rows.forEach((r, idx) => {
    flat.set(r.vec, idx * dim);
    entries.push({ id: r.id, textHash: r.textHash, index: idx });
  });
  writeFileSync(THREE_VECTORS_BIN, Buffer.from(flat.buffer, flat.byteOffset, flat.byteLength));
  writeFileSync(
    THREE_VECTORS_META,
    JSON.stringify(
      {
        modelId: 'Xenova/paraphrase-multilingual-MiniLM-L12-v2',
        dim,
        updatedAt: new Date().toISOString(),
        entries,
      } satisfies VectorMeta,
      null,
      2,
    ),
  );
  return { ok: true, dim, embeddedCount, reusedCount };
}

export const MIN_GLB_CONFIDENCE = 0.62;

const QUERY_STOP_MODIFIERS = new Set([
  'a', 'an', 'the', 'of', 'on', 'in', 'at', 'by', 'with', 'for', 'to', 'and', 'or', 'from',
  'prop', 'props', 'item', 'items', 'object', 'objects', 'model', 'asset', '3d', '2d',
  'cartoon', 'stylized', 'vintage', 'retro', 'classic', 'modern', 'ancient', 'old', 'new',
  'big', 'large', 'small', 'tiny', 'huge', 'giant', 'tall', 'short', 'mini', 'micro',
  'wooden', 'wood', 'metal', 'metallic', 'plastic', 'glass', 'stone', 'golden', 'gold',
  'silver', 'bronze', 'iron', 'steel', 'dark', 'light', 'bright', 'red', 'blue', 'green',
  'yellow', 'white', 'black', 'brown', 'orange', 'purple', 'pink', 'gray', 'grey', 'warm',
  'cool', 'glowing', 'neon', 'broken', 'jammed', 'messy', 'clean', 'dirty', 'heavy',
  'simple', 'detailed', 'cute', 'funny', 'comic', 'hero', 'main', 'custom', 'special',
  'set', 'piece', 'unit', 'style', 'themed', 'retro', 'rusty', 'shiny', 'broken',
]);

const GENERIC_SURFACE_NOUNS = new Set([
  'desk', 'table', 'stand', 'rack', 'base', 'shelf', 'pedestal', 'mount', 'box', 'frame',
  'board', 'wall', 'floor', 'sign', 'post', 'display', 'station', 'kit', 'pack', 'tool',
  'machine', 'device', 'setup', 'surface', 'counter', 'bench', 'cabinet', 'crate',
]);

/**
 * Extracts primary Head Nouns from a semantic query so specific story objects
 * (e.g. "vintage typewriter desk prop" -> ["typewriter"]) are NOT silently hijacked
 * by generic surface/modifier words ("desk").
 */
export function extractHeadNouns(query: string): { allNouns: string[]; primaryNouns: string[]; isAsciiEnglish: boolean } {
  const clean = query.toLowerCase().trim();
  const isAsciiEnglish = /^[\x00-\x7f]+$/.test(clean);
  const tokens = clean
    .replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !/^\d+$/.test(w));

  const allNouns = tokens.filter((w) => !QUERY_STOP_MODIFIERS.has(w));
  if (!allNouns.length) {
    return { allNouns: tokens, primaryNouns: tokens, isAsciiEnglish };
  }
  const specificNouns = allNouns.filter((w) => !GENERIC_SURFACE_NOUNS.has(w));
  return {
    allNouns,
    primaryNouns: specificNouns.length > 0 ? specificNouns : allNouns,
    isAsciiEnglish,
  };
}

function singularizeSimple(word: string): string {
  if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
  if (word.length > 4 && word.endsWith('es')) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function itemMatchesHeadNoun(item: ThreeDVaultItem, primaryNouns: string[]): boolean {
  if (!primaryNouns.length) return true;
  const itemTokens = `${item.id} ${item.name} ${item.tags.join(' ')}`
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const itemStems = new Set(itemTokens.flatMap((w) => [w, singularizeSimple(w)]));

  return primaryNouns.some((noun) => {
    const stem = singularizeSimple(noun);
    if (itemStems.has(noun) || itemStems.has(stem)) return true;
    // Allow compound word match when noun is >= 4 chars (e.g. "typewriter" in "typewriter_old")
    if (stem.length >= 4) {
      return itemTokens.some((t) => t.includes(stem) || (t.length >= 4 && stem.includes(t)));
    }
    return false;
  });
}

function lexicalScore(query: string, item: ThreeDVaultItem): number {
  const qTokens = query
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  if (!qTokens.length) return 0;
  const hay = `${item.id} ${item.name} ${item.pack} ${item.category} ${item.tags.join(' ')} ${item.description}`.toLowerCase();
  let hits = 0;
  for (const t of qTokens) {
    if (item.id.toLowerCase() === t || item.name.toLowerCase() === t) hits += 2.5;
    else if (item.tags.some((tg) => tg.toLowerCase() === t)) hits += 1.6;
    else if (hay.includes(t)) hits += 1.0;
  }
  return Math.min(1, hits / (qTokens.length * 1.4));
}

export interface ThreeDAssetMatch {
  item: ThreeDVaultItem;
  score: number;
  method: 'exact' | 'onnx_hybrid' | 'lexical';
  headNounMatched?: boolean;
}

/**
 * Resolves a semantic query (Vietnamese or English) or exact ID to the best CC0 `.glb` model in the local 3D Vault.
 * When `opts.strict` is true (used by `world_compiler.ts`), enforces `MIN_GLB_CONFIDENCE` AND
 * requires at least one primary Head Noun to match `item.id / name / tags` (preventing silent prop substitution).
 */
export async function searchThreeDVault(
  query: string,
  opts?: { category?: ThreeDAssetCategory; limit?: number; strict?: boolean; minScore?: number },
): Promise<ThreeDAssetMatch[]> {
  const catalog = readThreeDVaultCatalog();
  if (!catalog.items.length) return [];
  const limit = opts?.limit ?? 5;
  const cleanQuery = query.trim().toLowerCase();

  // Fast exact ID / filename match
  const exact = catalog.items.find(
    (it) =>
      it.id.toLowerCase() === cleanQuery ||
      it.name.toLowerCase() === cleanQuery ||
      it.id.toLowerCase().endsWith(`_${cleanQuery}`),
  );
  if (exact) {
    return [{ item: exact, score: 1.0, method: 'exact', headNounMatched: true }];
  }

  const pool = opts?.category
    ? catalog.items.filter((it) => it.category === opts.category)
    : catalog.items;
  const activePool = pool.length ? pool : catalog.items;

  const { primaryNouns, isAsciiEnglish } = extractHeadNouns(query);
  const vecIndex = readThreeDVectorIndexSync();
  const qVec = vecIndex ? await embedTextLocal(query) : null;

  const scored: ThreeDAssetMatch[] = activePool.map((item) => {
    const lex = lexicalScore(query, item);
    const headOk = isAsciiEnglish ? itemMatchesHeadNoun(item, primaryNouns) : true;
    if (qVec && vecIndex) {
      const iv = vecIndex.vectors.get(item.id);
      const cos = iv ? Math.max(0, cosineFloat32(qVec, iv)) : 0;
      return { item, score: cos * 0.68 + lex * 0.32, method: 'onnx_hybrid' as const, headNounMatched: headOk };
    }
    return { item, score: lex, method: 'lexical' as const, headNounMatched: headOk };
  });

  scored.sort((a, b) => b.score - a.score);

  if (opts?.strict) {
    const threshold = opts.minScore ?? MIN_GLB_CONFIDENCE;
    const filtered = scored.filter((m) => {
      if (m.score < threshold) return false;
      if (isAsciiEnglish && !m.headNounMatched) return false;
      return true;
    });
    return filtered.slice(0, limit);
  }

  return scored.slice(0, limit);
}

/**
 * Synchronous lexical fallback for deterministic zero-async lookup when needed.
 */
export function searchThreeDVaultSync(
  query: string,
  opts?: { category?: ThreeDAssetCategory; limit?: number },
): ThreeDAssetMatch[] {
  const catalog = readThreeDVaultCatalog();
  if (!catalog.items.length) return [];
  const cleanQuery = query.trim().toLowerCase();
  const exact = catalog.items.find(
    (it) => it.id.toLowerCase() === cleanQuery || it.name.toLowerCase() === cleanQuery,
  );
  if (exact) return [{ item: exact, score: 1.0, method: 'exact' }];
  const pool = opts?.category ? catalog.items.filter((it) => it.category === opts.category) : catalog.items;
  const activePool = pool.length ? pool : catalog.items;
  return activePool
    .map((item) => ({ item, score: lexicalScore(query, item), method: 'lexical' as const }))
    .sort((a, b) => b.score - a.score)
    .slice(0, opts?.limit ?? 5);
}
