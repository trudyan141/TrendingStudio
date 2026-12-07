/**
 * 0-Token Offline GLB Real-Bounds & qaKind Calibration Script (`scripts/calibrate_3d_vault.ts`)
 * - Reads binary `.glb` JSON chunk directly (zero WebGL needed, <1s for 1,172 models!)
 *   to extract exact `realBounds: { width, height, depth }` from POSITION accessors.
 * - Fixes misclassified `qaKind` tags (e.g. `kenney_car_box`, `cone`, `debris` -> `prop` instead of `vehicle`).
 * - Also syncs `workspace/assets/3d_set_kits/registry.json`.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ensureSetKitRegistrySeeded } from '../core/threejs/set_kit_store.js';
import { readThreeDVaultCatalog, writeThreeDVaultCatalog } from '../core/threejs/vault_store.js';

const ROOT = resolve('.');

const NON_VEHICLE_NAME_RE = /(box|cone|debris|bolt|bumper|wheel|tire|sign|barrier|barrel|crate|flag|ramp|tool|oil|can)/i;

function readGlbRealBounds(absPath: string): [number, number, number] | null {
  try {
    const buf = readFileSync(absPath);
    if (buf.length < 20) return null;
    // GLB magic 'glTF' = 0x46546C67
    if (buf.readUInt32LE(0) !== 0x46546c67) return null;
    const jsonChunkLen = buf.readUInt32LE(12);
    const jsonChunkType = buf.readUInt32LE(16);
    if (jsonChunkType !== 0x4e4f534a) return null; // 'JSON'
    const jsonStr = buf.subarray(20, 20 + jsonChunkLen).toString('utf8');
    const gltf = JSON.parse(jsonStr) as {
      meshes?: Array<{ primitives?: Array<{ attributes?: { POSITION?: number } }> }>;
      accessors?: Array<{ min?: number[]; max?: number[] }>;
    };
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    const accessors = gltf.accessors ?? [];
    for (const mesh of gltf.meshes ?? []) {
      for (const prim of mesh.primitives ?? []) {
        const posIdx = prim.attributes?.POSITION;
        if (posIdx === undefined) continue;
        const acc = accessors[posIdx];
        if (!acc?.min || !acc?.max || acc.min.length < 3 || acc.max.length < 3) continue;
        minX = Math.min(minX, acc.min[0]);
        minY = Math.min(minY, acc.min[1]);
        minZ = Math.min(minZ, acc.min[2]);
        maxX = Math.max(maxX, acc.max[0]);
        maxY = Math.max(maxY, acc.max[1]);
        maxZ = Math.max(maxZ, acc.max[2]);
      }
    }
    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;
    return [
      Number(Math.max(0.05, maxX - minX).toFixed(3)),
      Number(Math.max(0.05, maxY - minY).toFixed(3)),
      Number(Math.max(0.05, maxZ - minZ).toFixed(3)),
    ];
  } catch {
    return null;
  }
}

function main() {
  const catalog = readThreeDVaultCatalog();
  if (!catalog.items.length) {
    console.log('No 3D vault items found in workspace/assets/3d_vault/catalog.json');
    return;
  }

  let boundsMeasured = 0;
  let qaFixed = 0;

  for (const item of catalog.items) {
    // 1. Fix misclassified qaKind in kenney_car & other packs
    if (item.qaKind === 'vehicle' && NON_VEHICLE_NAME_RE.test(`${item.id} ${item.name}`)) {
      item.qaKind = 'prop';
      item.category = 'prop';
      item.tags = item.tags.filter((t) => !['vehicle', 'car', 'xe', 'ô tô', 'traffic', 'giao thông'].includes(t.toLowerCase()));
      if (!item.tags.includes('prop')) item.tags.push('prop');
      qaFixed++;
    }

    // 2. Measure exact realBounds from binary GLB
    const abs = resolve(ROOT, item.filePath);
    if (existsSync(abs)) {
      const b = readGlbRealBounds(abs);
      if (b) {
        item.realBounds = b;
        boundsMeasured++;
      }
    }
  }

  writeThreeDVaultCatalog(catalog.items);
  const reg = ensureSetKitRegistrySeeded();
  console.log(
    JSON.stringify(
      {
        ok: true,
        totalModels: catalog.items.length,
        boundsMeasured,
        qaFixed,
        setKitsSynced: reg.kits.length,
      },
      null,
      2,
    ),
  );
}

main();
