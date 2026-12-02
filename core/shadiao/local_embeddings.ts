/**
 * Local Offline Multilingual ONNX Embeddings (`core/shadiao/local_embeddings.ts`):
 *  - Powered by official `@huggingface/transformers` (Apache-2.0) + `Xenova/paraphrase-multilingual-MiniLM-L12-v2`
 *    (pure static `.onnx` + `.json`, zero `.py`/`.pkl`, runs 100% offline after initial download, 0 API tokens!).
 *  - Persists normalized Float32 vectors to `workspace/assets/shadiao_vault/catalog_vectors.bin`
 *    and metadata map to `catalog_vectors.meta.json` so repeated lookups take <1ms!
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { VaultAssetItem } from './types.js';

const ROOT = resolve('.');
const VAULT_DIR = resolve(ROOT, 'workspace/assets/shadiao_vault');
export const CATALOG_VECTORS_BIN = join(VAULT_DIR, 'catalog_vectors.bin');
export const CATALOG_VECTORS_META = join(VAULT_DIR, 'catalog_vectors.meta.json');
const MODEL_ID = 'Xenova/paraphrase-multilingual-MiniLM-L12-v2';

interface VectorStoreMeta {
  modelId: string;
  dim: number;
  updatedAt: string;
  entries: Array<{ id: string; textHash: string; index: number }>;
}

let cachedExtractor: ((text: string, opts?: Record<string, unknown>) => Promise<{ data: Float32Array }>) | null = null;
let loadFailedReason: string | null = null;

async function getExtractor() {
  if (cachedExtractor) return cachedExtractor;
  if (loadFailedReason) return null;
  try {
    const { pipeline, env } = await import('@huggingface/transformers');
    env.cacheDir = resolve(ROOT, 'workspace/assets/shadiao_vault/.onnx_cache');
    mkdirSync(env.cacheDir, { recursive: true });
    const extractor = await pipeline('feature-extraction', MODEL_ID, {
      dtype: 'q8',
    });
    cachedExtractor = extractor as unknown as (text: string, opts?: Record<string, unknown>) => Promise<{ data: Float32Array }>;
    return cachedExtractor;
  } catch (err) {
    loadFailedReason = err instanceof Error ? err.message : String(err);
    return null;
  }
}

function hashText(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

export function buildItemEmbeddingText(item: VaultAssetItem): string {
  return `${item.category} ${item.genres.join(' ')} ${item.gender ?? ''} ${item.age ?? ''} ${item.name} ${item.description} ${item.tags.join(' ')}`.trim();
}

export async function embedTextLocal(text: string): Promise<Float32Array | null> {
  const extractor = await getExtractor();
  if (!extractor) return null;
  const out = await extractor(text, { pooling: 'mean', normalize: true });
  return new Float32Array(out.data);
}

export function cosineFloat32(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}

export interface LoadedVectorIndex {
  dim: number;
  vectors: Map<string, Float32Array>;
}

export function readCatalogVectorIndexSync(): LoadedVectorIndex | null {
  if (!existsSync(CATALOG_VECTORS_BIN) || !existsSync(CATALOG_VECTORS_META)) return null;
  try {
    const meta = JSON.parse(readFileSync(CATALOG_VECTORS_META, 'utf8')) as VectorStoreMeta;
    const raw = readFileSync(CATALOG_VECTORS_BIN);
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
 * Incrementally computes & persists ONNX embeddings for all items in `catalog.json`
 * into `workspace/assets/shadiao_vault/catalog_vectors.bin`.
 * Only embeds items whose description/tags changed since last run.
 */
export async function syncCatalogEmbeddings(items: VaultAssetItem[]): Promise<{
  ok: boolean;
  dim: number;
  embeddedCount: number;
  reusedCount: number;
  error?: string;
}> {
  const existing = readCatalogVectorIndexSync();
  const prevMeta: VectorStoreMeta | null = existsSync(CATALOG_VECTORS_META)
    ? (JSON.parse(readFileSync(CATALOG_VECTORS_META, 'utf8')) as VectorStoreMeta)
    : null;
  const prevHashById = new Map((prevMeta?.entries ?? []).map((e) => [e.id, e.textHash]));

  let dim = existing?.dim ?? 384;
  let embeddedCount = 0;
  let reusedCount = 0;
  const vecList: Array<{ id: string; textHash: string; vec: Float32Array }> = [];

  for (const item of items) {
    const text = buildItemEmbeddingText(item);
    const textHash = hashText(text);
    const prevVec = existing?.vectors.get(item.id);
    if (prevVec && prevHashById.get(item.id) === textHash) {
      vecList.push({ id: item.id, textHash, vec: prevVec });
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
        error: loadFailedReason ?? 'Unable to initialize @huggingface/transformers ONNX model',
      };
    }
    dim = vec.length;
    vecList.push({ id: item.id, textHash, vec });
    embeddedCount++;
  }

  mkdirSync(VAULT_DIR, { recursive: true });
  const flat = new Float32Array(vecList.length * dim);
  const entries: VectorStoreMeta['entries'] = [];
  vecList.forEach((row, idx) => {
    flat.set(row.vec, idx * dim);
    entries.push({ id: row.id, textHash: row.textHash, index: idx });
  });

  writeFileSync(CATALOG_VECTORS_BIN, Buffer.from(flat.buffer, flat.byteOffset, flat.byteLength));
  const meta: VectorStoreMeta = {
    modelId: MODEL_ID,
    dim,
    updatedAt: new Date().toISOString(),
    entries,
  };
  writeFileSync(CATALOG_VECTORS_META, JSON.stringify(meta, null, 2));
  return { ok: true, dim, embeddedCount, reusedCount };
}
