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
}

/**
 * Resolves a semantic query (Vietnamese or English) or exact ID to the best CC0 `.glb` model in the local 3D Vault.
 */
export async function searchThreeDVault(
  query: string,
  opts?: { category?: ThreeDAssetCategory; limit?: number },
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
    return [{ item: exact, score: 1.0, method: 'exact' }];
  }

  const pool = opts?.category
    ? catalog.items.filter((it) => it.category === opts.category)
    : catalog.items;
  const activePool = pool.length ? pool : catalog.items;

  const vecIndex = readThreeDVectorIndexSync();
  const qVec = vecIndex ? await embedTextLocal(query) : null;

  const scored: ThreeDAssetMatch[] = activePool.map((item) => {
    const lex = lexicalScore(query, item);
    if (qVec && vecIndex) {
      const iv = vecIndex.vectors.get(item.id);
      const cos = iv ? Math.max(0, cosineFloat32(qVec, iv)) : 0;
      return { item, score: cos * 0.68 + lex * 0.32, method: 'onnx_hybrid' as const };
    }
    return { item, score: lex, method: 'lexical' as const };
  });

  scored.sort((a, b) => b.score - a.score);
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
