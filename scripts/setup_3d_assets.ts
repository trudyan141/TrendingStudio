/**
 * 1-Click CC0 3D GLB Asset Vault Installer & ONNX Indexer (`scripts/setup_3d_assets.ts`)
 * Command: `./scripts/env_node.sh npm run 3d:setup-assets`
 *
 * Downloads 100% CC0 (Public Domain, commercial/YPP safe) low-poly `.glb` models from:
 *   1. `shorepine/kenney` (Kenney.nl CC0 3D Kits: car, city-commercial, city-suburban,
 *      city-industrial, city-roads, furniture, nature, food, mini-market, minigolf, factory)
 *   2. `kayquer/kit-cidade-lowpoly` (129 CC0 low-poly city `.glb` models <1,500 tris)
 *
 * Verifies every `.glb` binary magic header (`glTF` = 0x46546C67) and indexes all models
 * into `workspace/assets/3d_vault/catalog.json` + `catalog_vectors.bin` via Local ONNX (0 tokens).
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, extname, join, relative, resolve } from 'node:path';
import type { ThreeDAssetCategory, ThreeDVaultItem } from '../core/threejs/types.js';
import {
  syncThreeDVaultEmbeddings,
  THREE_VAULT_DIR,
  THREE_VAULT_MODELS_DIR,
  writeThreeDVaultCatalog,
} from '../core/threejs/vault_store.js';

const ROOT = resolve('.');
const TMP_DIR = join(THREE_VAULT_DIR, '.tmp_dl');

const KENNEY_KITS: Array<{
  slug: string;
  category: ThreeDAssetCategory;
  qaKind: ThreeDVaultItem['qaKind'];
  defaultScale: number;
  viTags: string[];
}> = [
  { slug: 'car', category: 'vehicle', qaKind: 'vehicle', defaultScale: 0.72, viTags: ['xe', 'ô tô', 'giao thông', 'car', 'vehicle', 'traffic'] },
  { slug: 'city-commercial', category: 'building', qaKind: 'building', defaultScale: 1.4, viTags: ['tòa nhà', 'cao ốc', 'cửa hàng', 'phố', 'skyscraper', 'office', 'shop'] },
  { slug: 'city-suburban', category: 'building', qaKind: 'building', defaultScale: 1.35, viTags: ['nhà phố', 'ngoại ô', 'nhà ở', 'house', 'suburban', 'residential'] },
  { slug: 'city-industrial', category: 'industrial', qaKind: 'building', defaultScale: 1.35, viTags: ['nhà máy', 'công nghiệp', 'xưởng', 'factory', 'warehouse', 'chimney'] },
  { slug: 'city-roads', category: 'road', qaKind: 'prop', defaultScale: 1.5, viTags: ['đường phố', 'ngã tư', 'cầu', 'đèn đường', 'road', 'street', 'bridge', 'lamp'] },
  { slug: 'furniture', category: 'furniture', qaKind: 'furniture', defaultScale: 1.15, viTags: ['nội thất', 'bàn', 'ghế', 'giường', 'tủ', 'văn phòng', 'room', 'chair', 'table', 'desk'] },
  { slug: 'nature', category: 'nature', qaKind: 'tree', defaultScale: 1.2, viTags: ['cây', 'thiên nhiên', 'đá', 'rừng', 'công viên', 'tree', 'rock', 'bush', 'park'] },
  { slug: 'mini-market', category: 'prop', qaKind: 'prop', defaultScale: 1.1, viTags: ['siêu thị', 'chợ', 'kệ hàng', 'quầy thu ngân', 'market', 'store', 'cart', 'shelf'] },
  { slug: 'minigolf', category: 'prop', qaKind: 'prop', defaultScale: 1.0, viTags: ['golf', 'sân golf', 'bóng', 'cờ', 'thể thao', 'ball', 'flag', 'course'] },
  { slug: 'food', category: 'food', qaKind: 'prop', defaultScale: 0.9, viTags: ['đồ ăn', 'bánh', 'cà phê', 'bếp', 'nhà hàng', 'food', 'cafe', 'kitchen', 'bakery'] },
];

function isValidGlbFile(filePath: string): boolean {
  try {
    const st = statSync(filePath);
    if (st.size < 20) return false;
    const buf = readFileSync(filePath);
    // Binary glTF magic header: ASCII "glTF" (0x67 0x6C 0x54 0x46)
    return buf[0] === 0x67 && buf[1] === 0x6c && buf[2] === 0x54 && buf[3] === 0x46;
  } catch {
    return false;
  }
}

function copyDirRecursive(src: string, dst: string) {
  mkdirSync(dst, { recursive: true });
  for (const entry of readdirSync(src, { withFileTypes: true })) {
    const s = join(src, entry.name);
    const d = join(dst, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(s, d);
    } else if (entry.isFile()) {
      copyFileSync(s, d);
    }
  }
}

function sparseCloneKenney(): boolean {
  const cloneDir = join(TMP_DIR, 'kenney');
  rmSync(cloneDir, { recursive: true, force: true });
  mkdirSync(TMP_DIR, { recursive: true });
  try {
    console.log('[3d:setup] Sparse-cloning CC0 Kenney 3D kits from github.com/shorepine/kenney...');
    execFileSync(
      'git',
      ['clone', '--depth', '1', '--filter=blob:none', '--sparse', 'https://github.com/shorepine/kenney.git', cloneDir],
      { stdio: 'pipe', timeout: 120_000 },
    );
    const sparsePaths = KENNEY_KITS.map((k) => `3d/${k.slug}`);
    execFileSync('git', ['-C', cloneDir, 'sparse-checkout', 'set', ...sparsePaths], {
      stdio: 'pipe',
      timeout: 180_000,
    });

    let copied = 0;
    for (const kit of KENNEY_KITS) {
      const srcKit = join(cloneDir, '3d', kit.slug);
      if (!existsSync(srcKit)) continue;
      const dstKit = join(THREE_VAULT_MODELS_DIR, `kenney_${kit.slug}`);
      mkdirSync(dstKit, { recursive: true });
      const texSrc = join(srcKit, 'Textures');
      if (existsSync(texSrc)) {
        copyDirRecursive(texSrc, join(dstKit, 'Textures'));
      }
      for (const f of readdirSync(srcKit)) {
        if (extname(f).toLowerCase() !== '.glb') continue;
        const srcFile = join(srcKit, f);
        if (!isValidGlbFile(srcFile)) continue;
        copyFileSync(srcFile, join(dstKit, f));
        copied++;
      }
    }
    console.log(`[3d:setup] Copied ${copied} verified CC0 Kenney .glb models.`);
    return copied > 0;
  } catch (err) {
    console.warn(`[3d:setup] Kenney sparse-clone warning: ${(err as Error).message}`);
    return false;
  } finally {
    rmSync(cloneDir, { recursive: true, force: true });
  }
}

function cloneKitCidadeLowpoly(): boolean {
  const cloneDir = join(TMP_DIR, 'kit-cidade-lowpoly');
  rmSync(cloneDir, { recursive: true, force: true });
  mkdirSync(TMP_DIR, { recursive: true });
  try {
    console.log('[3d:setup] Cloning CC0 kit-cidade-lowpoly (129 city .glb models)...');
    execFileSync(
      'git',
      ['clone', '--depth', '1', 'https://github.com/kayquer/kit-cidade-lowpoly.git', cloneDir],
      { stdio: 'pipe', timeout: 120_000 },
    );
    const dstDir = join(THREE_VAULT_MODELS_DIR, 'kit_cidade_lowpoly');
    mkdirSync(dstDir, { recursive: true });

    let copied = 0;
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, entry.name);
        if (entry.isDirectory()) {
          if (entry.name === '.git') continue;
          walk(full);
        } else if (entry.isFile() && extname(entry.name).toLowerCase() === '.glb') {
          if (!isValidGlbFile(full)) continue;
          copyFileSync(full, join(dstDir, entry.name));
          copied++;
        }
      }
    };
    walk(cloneDir);
    console.log(`[3d:setup] Copied ${copied} verified CC0 kit-cidade-lowpoly .glb models.`);
    return copied > 0;
  } catch (err) {
    console.warn(`[3d:setup] kit-cidade-lowpoly clone warning: ${(err as Error).message}`);
    return false;
  } finally {
    rmSync(cloneDir, { recursive: true, force: true });
  }
}

function inferCategoryAndKind(
  pack: string,
  stem: string,
): { category: ThreeDAssetCategory; qaKind: ThreeDVaultItem['qaKind']; scale: number; extraTags: string[] } {
  const s = stem.toLowerCase();
  const kenneyDef = KENNEY_KITS.find((k) => pack === `kenney_${k.slug}`);
  if (kenneyDef) {
    let qaKind = kenneyDef.qaKind;
    let category = kenneyDef.category;
    if (/lamp|light|pole|sign|signal|hydrant/.test(s)) qaKind = 'pole';
    else if (/tree|bush|plant|flower|palm|pine|oak/.test(s)) {
      qaKind = 'tree';
      category = 'nature';
    } else if (/car|truck|taxi|bus|van|police|ambulance|tractor|sedan|suv/.test(s)) {
      qaKind = 'vehicle';
      category = 'vehicle';
    }
    return { category, qaKind, scale: kenneyDef.defaultScale, extraTags: kenneyDef.viTags };
  }

  // kit-cidade-lowpoly or custom
  if (/car|bus|truck|taxi|van|bike|moto|vehicle|carro|onibus|caminhao/.test(s)) {
    return { category: 'vehicle', qaKind: 'vehicle', scale: 0.8, extraTags: ['xe', 'ô tô', 'city', 'vehicle'] };
  }
  if (/tree|arvore|bush|park|plant|grass|rock|pedra/.test(s)) {
    return { category: 'nature', qaKind: 'tree', scale: 1.0, extraTags: ['cây', 'công viên', 'nature', 'tree'] };
  }
  if (/lamp|poste|light|semaforo|traffic|sign|placa/.test(s)) {
    return { category: 'road', qaKind: 'pole', scale: 1.0, extraTags: ['đèn đường', 'biển báo', 'pole', 'street'] };
  }
  if (/road|rua|street|bridge|ponte|crosswalk|sidewalk|calcada/.test(s)) {
    return { category: 'road', qaKind: 'prop', scale: 1.0, extraTags: ['đường phố', 'vỉa hè', 'road', 'street'] };
  }
  if (/predio|house|casa|building|shop|loja|tower|torre|hospital|school|bank|hotel|mercado/.test(s)) {
    return { category: 'building', qaKind: 'building', scale: 1.0, extraTags: ['tòa nhà', 'nhà phố', 'thành phố', 'building'] };
  }
  if (/bench|banco|chair|table|trash|lixeira|fountain|chafariz|bus_stop/.test(s)) {
    return { category: 'furniture', qaKind: 'furniture', scale: 1.0, extraTags: ['ghế công viên', 'đồ phố', 'urban', 'furniture'] };
  }
  return { category: 'prop', qaKind: 'prop', scale: 1.0, extraTags: ['đạo cụ', 'city', 'prop'] };
}

export async function indexThreeDVault(skipEmbeddings = false): Promise<{
  totalModels: number;
  embeddedCount: number;
  reusedCount: number;
  embeddingsOk: boolean;
}> {
  mkdirSync(THREE_VAULT_MODELS_DIR, { recursive: true });
  const items: ThreeDVaultItem[] = [];

  for (const packEntry of readdirSync(THREE_VAULT_MODELS_DIR, { withFileTypes: true })) {
    if (!packEntry.isDirectory()) continue;
    const pack = packEntry.name;
    const packDir = join(THREE_VAULT_MODELS_DIR, pack);
    const hasTexDir = existsSync(join(packDir, 'Textures'));
    const texturesRel = hasTexDir ? relative(ROOT, join(packDir, 'Textures')).replace(/\\/g, '/') : undefined;

    for (const file of readdirSync(packDir).sort()) {
      if (extname(file).toLowerCase() !== '.glb') continue;
      const fullPath = join(packDir, file);
      if (!isValidGlbFile(fullPath)) continue;
      const st = statSync(fullPath);
      const stem = basename(file, extname(file));
      const cleanName = stem.replace(/[-_]+/g, ' ').trim();
      const id = `${pack}_${stem}`.toLowerCase().replace(/[^a-z0-9_]+/g, '_');
      const inferred = inferCategoryAndKind(pack, stem);
      const words = cleanName
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length >= 2);
      const tags = Array.from(new Set([...words, inferred.category, pack.replace(/^kenney_/, ''), ...inferred.extraTags]));
      items.push({
        id,
        name: cleanName,
        pack,
        category: inferred.category,
        filePath: relative(ROOT, fullPath).replace(/\\/g, '/'),
        texturesDir: texturesRel,
        fileSizeBytes: st.size,
        license: 'CC0',
        source: pack.startsWith('kenney_')
          ? 'kenney'
          : pack === 'kit_cidade_lowpoly'
            ? 'kit-cidade-lowpoly'
            : 'custom',
        tags,
        description: `CC0 3D ${inferred.category} model "${cleanName}" from ${pack} (${tags.slice(0, 6).join(', ')})`,
        defaultScale: inferred.scale,
        qaKind: inferred.qaKind,
      });
    }
  }

  writeThreeDVaultCatalog(items);
  if (skipEmbeddings || items.length === 0) {
    return { totalModels: items.length, embeddedCount: 0, reusedCount: 0, embeddingsOk: false };
  }

  console.log(`[3d:index] Computing Local ONNX embeddings for ${items.length} CC0 .glb models (0 API tokens)...`);
  const emb = await syncThreeDVaultEmbeddings(items);
  if (!emb.ok) {
    console.warn(`[3d:index] ONNX embedding warning: ${emb.error}`);
  } else {
    console.log(
      `[3d:index] Indexed ${items.length} models -> catalog_vectors.bin (dim=${emb.dim}, new=${emb.embeddedCount}, reused=${emb.reusedCount})`,
    );
  }
  return {
    totalModels: items.length,
    embeddedCount: emb.embeddedCount,
    reusedCount: emb.reusedCount,
    embeddingsOk: emb.ok,
  };
}

async function main() {
  const args = process.argv.slice(2);
  const indexOnly = args.includes('--index-only');
  const force = args.includes('--force');

  mkdirSync(THREE_VAULT_MODELS_DIR, { recursive: true });
  const existingPacks = readdirSync(THREE_VAULT_MODELS_DIR).filter((d) =>
    existsSync(join(THREE_VAULT_MODELS_DIR, d)),
  );

  if (!indexOnly && (force || existingPacks.length < 5)) {
    sparseCloneKenney();
    cloneKitCidadeLowpoly();
    rmSync(TMP_DIR, { recursive: true, force: true });
  }

  const res = await indexThreeDVault(false);
  console.log(
    JSON.stringify(
      {
        ok: res.totalModels >= 300 && res.embeddingsOk,
        totalModels: res.totalModels,
        embeddedCount: res.embeddedCount,
        reusedCount: res.reusedCount,
        embeddingsOk: res.embeddingsOk,
        vaultDir: relative(ROOT, THREE_VAULT_DIR),
      },
      null,
      2,
    ),
  );
  if (res.totalModels < 300) {
    process.exitCode = 1;
  }
}

const isDirectRun = process.argv[1] && resolve(process.argv[1]).endsWith('setup_3d_assets.ts');
if (isDirectRun) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
