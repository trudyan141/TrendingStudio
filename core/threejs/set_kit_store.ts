/**
 * Self-Growing 3D Architectural Set Kit Registry (`core/threejs/set_kit_store.ts`)
 *
 * - Stores both the 12 built-in starter Set Kits AND any new Set Kits autonomously created
 *   by AI (`set:new:<kit_id>` + `SET_KIT_SPEC`) under `workspace/assets/3d_set_kits/`.
 * - Enforces a strict **Studio Parity Guard** on every AI-authored kit so newly created
 *   environments ALWAYS match the 12 built-in kits in quality (4 enclosed walls + ceiling
 *   if indoor, safe `roomBounds`, PBR floor, lighting fixtures, >= 6 perimeter GLB dressing
 *   items clear of the hero corridor, and >= 1 mural slot!).
 * - Persists validated new kits permanently into `workspace/assets/3d_set_kits/kits/<id>.json`
 *   and indexes them in `registry.json` so all future episodes can reuse them automatically!
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { BUILTIN_SET_KITS } from './builtin_set_kits.js';
import type {
  SetCeilingType,
  SetDressingZone,
  SetFixtureType,
  SetFloorMaterial,
  SetKitBlueprint,
  SetKitDressingItem,
  SetKitKind,
  SetWallMaterial,
} from './types.js';
import { searchThreeDVault } from './vault_store.js';

const ROOT = resolve('.');
export const SET_KITS_DIR = resolve(ROOT, 'workspace/assets/3d_set_kits');
export const SET_KITS_FILES_DIR = join(SET_KITS_DIR, 'kits');
export const SET_KITS_REGISTRY_PATH = join(SET_KITS_DIR, 'registry.json');

interface SetKitRegistryFile {
  version: string;
  updatedAt: string;
  kits: Array<{
    id: string;
    name: string;
    kind: SetKitKind;
    source: 'builtin' | 'ai_generated';
    tags: string[];
    description: string;
    defaultMood: string;
    filePath: string;
    createdAt: string;
  }>;
}

const VALID_KINDS = new Set<SetKitKind>([
  'indoor_enclosed',
  'outdoor_street',
  'outdoor_plaza',
  'outdoor_nature',
  'studio_cyclorama',
]);
const VALID_WALLS = new Set<SetWallMaterial>([
  'brick',
  'wood_panel',
  'concrete',
  'glass_curtain',
  'stone',
  'steel_panel',
  'plaster',
]);
const VALID_CEILINGS = new Set<SetCeilingType>([
  'coffered',
  'beams',
  'glass_skylight',
  'industrial_pipes',
  'neon_grid',
  'flat',
]);
const VALID_FIXTURES = new Set<SetFixtureType>([
  'pendant_edison',
  'led_tube',
  'chandelier',
  'neon_strip',
  'spotlight_track',
  'street_lamps',
  'lanterns',
]);
const VALID_FLOORS = new Set<SetFloorMaterial>([
  'asphalt',
  'pavement',
  'brick',
  'wood',
  'turf',
  'metal',
  'tile',
  'cobblestone',
  'marble',
]);
const VALID_ZONES = new Set<SetDressingZone>([
  'back_wall',
  'left_wall',
  'right_wall',
  'left_sidewalk',
  'right_sidewalk',
  'hero_perimeter',
  'ceiling',
]);

export function sanitizeKitId(raw: string): string {
  const clean = String(raw || '')
    .toLowerCase()
    .replace(/^set:/, '')
    .replace(/^new:/, '')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
  return clean || `custom_set_${Date.now().toString(36)}`;
}

/**
 * Ensures the 12 built-in kits exist on disk & in `registry.json` without overwriting user/AI kits.
 */
export function ensureSetKitRegistrySeeded(): SetKitRegistryFile {
  mkdirSync(SET_KITS_FILES_DIR, { recursive: true });
  let reg: SetKitRegistryFile = {
    version: '4.0.0',
    updatedAt: new Date().toISOString(),
    kits: [],
  };
  if (existsSync(SET_KITS_REGISTRY_PATH)) {
    try {
      const parsed = JSON.parse(readFileSync(SET_KITS_REGISTRY_PATH, 'utf8')) as SetKitRegistryFile;
      if (Array.isArray(parsed.kits)) reg = parsed;
    } catch {
      // rebuild cleanly
    }
  }

  const byId = new Map(reg.kits.map((k) => [k.id, k]));
  let dirty = false;

  for (const kit of BUILTIN_SET_KITS) {
    const filePath = `workspace/assets/3d_set_kits/kits/${kit.id}.json`;
    const abs = resolve(ROOT, filePath);
    if (!existsSync(abs)) {
      writeFileSync(abs, JSON.stringify({ ...kit, createdAt: kit.createdAt || new Date().toISOString() }, null, 2));
      dirty = true;
    }
    if (!byId.has(kit.id)) {
      byId.set(kit.id, {
        id: kit.id,
        name: kit.name,
        kind: kit.kind,
        source: 'builtin',
        tags: kit.tags,
        description: kit.description,
        defaultMood: kit.defaultMood,
        filePath,
        createdAt: new Date().toISOString(),
      });
      dirty = true;
    }
  }

  if (dirty || !existsSync(SET_KITS_REGISTRY_PATH)) {
    reg.kits = Array.from(byId.values());
    reg.updatedAt = new Date().toISOString();
    writeFileSync(SET_KITS_REGISTRY_PATH, JSON.stringify(reg, null, 2));
  }
  return reg;
}

export function listAllSetKits(): SetKitBlueprint[] {
  const reg = ensureSetKitRegistrySeeded();
  const out: SetKitBlueprint[] = [];
  for (const entry of reg.kits) {
    const abs = resolve(ROOT, entry.filePath);
    if (existsSync(abs)) {
      try {
        out.push(JSON.parse(readFileSync(abs, 'utf8')) as SetKitBlueprint);
        continue;
      } catch {
        // fallback to builtin
      }
    }
    const builtin = BUILTIN_SET_KITS.find((b) => b.id === entry.id);
    if (builtin) out.push(builtin);
  }
  return out;
}

export function getSetKitById(kitId: string): SetKitBlueprint | null {
  const clean = sanitizeKitId(kitId);
  ensureSetKitRegistrySeeded();
  const abs = join(SET_KITS_FILES_DIR, `${clean}.json`);
  if (existsSync(abs)) {
    try {
      return JSON.parse(readFileSync(abs, 'utf8')) as SetKitBlueprint;
    } catch {
      // fall through
    }
  }
  return BUILTIN_SET_KITS.find((b) => b.id === clean) ?? null;
}

/**
 * Finds the best existing Set Kit via fast lexical + tag matching along with its confidence score.
 * Used by the 3-Tier Universal Stage router to avoid forcing mismatched settings into `vibrant_high_street`.
 */
export function findBestMatchingSetKitWithScore(query: string): { kit: SetKitBlueprint; score: number } {
  const kits = listAllSetKits();
  const tokens = String(query || '')
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\u1e00-\u1eff]+/gi, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  let best = kits[0] ?? BUILTIN_SET_KITS[0];
  let bestScore = 0;
  for (const k of kits) {
    const hay = `${k.id} ${k.name} ${k.kind} ${k.tags.join(' ')} ${k.description}`.toLowerCase();
    let sc = 0;
    for (const t of tokens) {
      if (k.id === t) sc += 5;
      else if (k.tags.some((tg) => tg.toLowerCase() === t)) sc += 3;
      else if (hay.includes(t)) sc += 1.2;
    }
    if (sc > bestScore) {
      bestScore = sc;
      best = k;
    }
  }
  return { kit: best, score: Number(bestScore.toFixed(2)) };
}

/**
 * Finds the best existing Set Kit via fast lexical + tag matching (for fallback or auto-suggestion).
 */
export function findBestMatchingSetKit(query: string): SetKitBlueprint {
  return findBestMatchingSetKitWithScore(query).kit;
}

/**
 * Compact 1-line-per-kit catalog injected into Gemini Web Mốc 1 prompt so AI can
 * autonomously decide: reuse an existing kit (`set:<id>`) OR author a brand-new kit (`set:new:<id>` + `SET_KIT_SPEC`).
 */
export function formatSetKitCatalogForPrompt(): string {
  const kits = listAllSetKits();
  return kits
    .map((k) => {
      const badge = k.source === 'ai_generated' ? '[SAVED-AI]' : '[BUILTIN]';
      return `- ${k.id} ${badge} (${k.kind}, mood=${k.defaultMood}): ${k.description.slice(0, 120)}`;
    })
    .join('\n');
}

/**
 * Studio Parity Guard: guarantees ANY AI-authored SetKitBlueprint matches the architectural
 * richness, 360° enclosure safety, lighting, mural slots, and non-colliding perimeter dressing
 * of the 12 built-in Studio Set Kits!
 */
export function enforceSetKitParityGuard(
  raw: Partial<SetKitBlueprint> & { id: string },
): SetKitBlueprint {
  const id = sanitizeKitId(raw.id);
  const kind: SetKitKind = VALID_KINDS.has(raw.kind as SetKitKind)
    ? (raw.kind as SetKitKind)
    : /indoor|room|hall|court|cafe|lab|office|sub|ship|temple|castle|shop|kitchen|hospital|school|bar|pub/i.test(
          `${id} ${raw.name ?? ''} ${raw.description ?? ''}`,
        )
      ? 'indoor_enclosed'
      : 'outdoor_street';

  const isIndoor = kind === 'indoor_enclosed' || kind === 'studio_cyclorama';

  const roomBounds = isIndoor
    ? {
        halfWidth: Math.max(6.2, Math.min(11.0, Number(raw.roomBounds?.halfWidth ?? 7.6))),
        height: Math.max(4.6, Math.min(8.0, Number(raw.roomBounds?.height ?? 5.4))),
        minZ: Math.min(-4.8, Number(raw.roomBounds?.minZ ?? -5.4)),
        maxZ: Math.max(11.5, Number(raw.roomBounds?.maxZ ?? 12.5)),
      }
    : undefined;

  const archIn = raw.architecture ?? ({} as SetKitBlueprint['architecture']);
  const wallMaterial: SetWallMaterial = VALID_WALLS.has(archIn.wallMaterial as SetWallMaterial)
    ? archIn.wallMaterial
    : isIndoor
      ? 'wood_panel'
      : 'brick';
  const ceilingType: SetCeilingType = VALID_CEILINGS.has(archIn.ceilingType as SetCeilingType)
    ? archIn.ceilingType
    : isIndoor
      ? 'beams'
      : 'flat';
  const floorMat: SetFloorMaterial = VALID_FLOORS.has(archIn.floor?.material as SetFloorMaterial)
    ? archIn.floor.material
    : isIndoor
      ? 'wood'
      : 'pavement';
  const fixtureType: SetFixtureType = VALID_FIXTURES.has(archIn.lightingFixtures?.type as SetFixtureType)
    ? archIn.lightingFixtures.type
    : isIndoor
      ? 'pendant_edison'
      : 'street_lamps';

  const muralSlots =
    Array.isArray(archIn.muralSlots) && archIn.muralSlots.length > 0
      ? archIn.muralSlots.map((m, idx) => ({
          id: m.id || (idx === 0 ? 'main_mural' : `mural_${idx + 1}`),
          label: m.label || 'Hero Signboard / Wall Display',
          position: (Array.isArray(m.position) && m.position.length === 3
            ? m.position.map(Number)
            : [0, isIndoor ? 2.9 : 3.6, isIndoor ? (roomBounds!.minZ + 0.28) : -4.4]) as [number, number, number],
          size: (Array.isArray(m.size) && m.size.length === 2 ? m.size.map(Number) : [3.8, 1.45]) as [number, number],
          rotYDeg: Number(m.rotYDeg ?? 0),
          frameColor: m.frameColor || '#1e293b',
          defaultTitle: m.defaultTitle || (raw.name || id).toUpperCase().slice(0, 28),
          defaultSubtitle: m.defaultSubtitle || 'FEATURED SETTING',
          bgColor: m.bgColor || '#0f172a',
          textColor: m.textColor || '#fef08a',
          emissive: Boolean(m.emissive),
        }))
      : [
          {
            id: 'main_mural',
            label: 'Hero Signboard / Wall Art',
            position: [0, isIndoor ? 2.9 : 3.6, isIndoor ? (roomBounds!.minZ + 0.28) : -4.4] as [number, number, number],
            size: [3.8, 1.45] as [number, number],
            frameColor: '#1e293b',
            defaultTitle: (raw.name || id).toUpperCase().slice(0, 28),
            defaultSubtitle: 'CUSTOM 3D SET',
            bgColor: '#0f172a',
            textColor: '#fef08a',
            emissive: kind === 'studio_cyclorama',
          },
        ];

  // Sanitize perimeter dressing and guarantee clear central hero corridor (|x| >= 3.2 or z <= -3.6)
  const rawDressing: SetKitDressingItem[] = Array.isArray(raw.perimeterDressing) ? raw.perimeterDressing : [];
  const cleanedDressing: SetKitDressingItem[] = rawDressing
    .filter((d) => d && typeof d.query === 'string' && d.query.trim())
    .slice(0, 14)
    .map((d, idx) => {
      const zone: SetDressingZone = VALID_ZONES.has(d.zone) ? d.zone : 'back_wall';
      let [ox, oy, oz] = Array.isArray(d.offset) && d.offset.length === 3 ? d.offset.map(Number) : [0, 0, -4.4];
      // Keep central hero corridor [-2.6..+2.6, -2.6..+3.5] completely unobstructed!
      if (Math.abs(ox) < 3.0 && oz > -3.4 && oz < 4.0) {
        ox = ox >= 0 ? 4.4 + (idx % 3) * 0.6 : -4.4 - (idx % 3) * 0.6;
      }
      if (isIndoor && roomBounds) {
        ox = Math.max(-(roomBounds.halfWidth - 1.0), Math.min(roomBounds.halfWidth - 1.0, ox));
        oz = Math.max(roomBounds.minZ + 0.9, Math.min(roomBounds.maxZ - 2.0, oz));
      }
      return {
        id: d.id || `dress_${idx + 1}`,
        query: d.query.trim(),
        zone,
        offset: [Number(ox.toFixed(2)), Math.max(0, Number((oy || 0).toFixed(2))), Number(oz.toFixed(2))],
        scale: Math.max(0.5, Math.min(3.2, Number(d.scale ?? 1.35))),
        rotYDeg: Number(d.rotYDeg ?? 0),
        color: d.color,
      };
    });

  // Studio Parity Guard: guarantee >= 6 perimeter dressing items so AI-created kits are NEVER bare!
  const defaultFillers: Array<Omit<SetKitDressingItem, 'id'>> = isIndoor
    ? [
        { query: 'wooden table desk', zone: 'left_wall', offset: [-5.5, 0, -2.5], scale: 1.3, rotYDeg: 90 },
        { query: 'wooden table desk', zone: 'right_wall', offset: [5.5, 0, -2.5], scale: 1.3, rotYDeg: -90 },
        { query: 'bookcase cabinet shelf', zone: 'back_wall', offset: [-4.4, 0, -4.4], scale: 1.35, rotYDeg: 0 },
        { query: 'bookcase cabinet shelf', zone: 'back_wall', offset: [4.4, 0, -4.4], scale: 1.35, rotYDeg: 0 },
        { query: 'potted indoor plant', zone: 'left_wall', offset: [-5.8, 0, 0.8], scale: 1.45, rotYDeg: 0 },
        { query: 'potted indoor plant', zone: 'right_wall', offset: [5.8, 0, 0.8], scale: 1.45, rotYDeg: 0 },
      ]
    : [
        { query: 'commercial building house', zone: 'back_wall', offset: [0, 0, -6.5], scale: 2.2, rotYDeg: 0 },
        { query: 'commercial building house', zone: 'left_sidewalk', offset: [-6.5, 0, -5.6], scale: 2.1, rotYDeg: 15 },
        { query: 'commercial building house', zone: 'right_sidewalk', offset: [6.5, 0, -5.6], scale: 2.1, rotYDeg: -15 },
        { query: 'green leafy tree', zone: 'left_sidewalk', offset: [-4.6, 0, -2.4], scale: 1.5, rotYDeg: 0 },
        { query: 'green leafy tree', zone: 'right_sidewalk', offset: [4.6, 0, -2.4], scale: 1.5, rotYDeg: 0 },
        { query: 'park bench lamp', zone: 'left_sidewalk', offset: [-4.2, 0, 0.6], scale: 1.25, rotYDeg: 30 },
      ];

  let fillIdx = 0;
  while (cleanedDressing.length < 6 && fillIdx < defaultFillers.length) {
    const f = defaultFillers[fillIdx++];
    cleanedDressing.push({ id: `parity_dress_${cleanedDressing.length + 1}`, ...f });
  }

  return {
    id,
    name: String(raw.name || id.replace(/_/g, ' ')).trim(),
    kind,
    source: raw.source === 'builtin' ? 'builtin' : 'ai_generated',
    tags: Array.isArray(raw.tags) && raw.tags.length ? raw.tags.map(String) : [id, kind],
    description: String(raw.description || `AI-authored 3D architectural set kit: ${id}`).trim(),
    defaultMood: String(raw.defaultMood || (isIndoor ? 'cozy_cafe' : 'crisp_daylight')),
    roomBounds,
    architecture: {
      wallMaterial,
      wallColor: archIn.wallColor || (isIndoor ? '#475569' : '#94a3b8'),
      accentColor: archIn.accentColor || '#f59e0b',
      trimColor: archIn.trimColor || '#1e293b',
      wainscoting: archIn.wainscoting ?? isIndoor,
      ceilingType,
      windows:
        archIn.windows ??
        (isIndoor && kind !== 'studio_cyclorama'
          ? { count: 2, style: 'rectangular', glowColor: '#fef3c7', godRays: true }
          : undefined),
      lightingFixtures: {
        type: fixtureType,
        color: archIn.lightingFixtures?.color || '#fde68a',
        intensity: Number(archIn.lightingFixtures?.intensity ?? 2.4),
        count: Math.max(2, Math.min(8, Number(archIn.lightingFixtures?.count ?? 5))),
      },
      floor: {
        material: floorMat,
        color: archIn.floor?.color,
        roughness: archIn.floor?.roughness,
        reflectivity: archIn.floor?.reflectivity,
        roadMarkings: archIn.floor?.roadMarkings ?? kind === 'outdoor_street',
      },
      muralSlots,
    },
    perimeterDressing: cleanedDressing,
    skyAndHorizon: {
      backdropStyle: raw.skyAndHorizon?.backdropStyle || (isIndoor ? 'indoor' : 'suburban_town'),
      clouds: raw.skyAndHorizon?.clouds ?? !isIndoor,
      particles: raw.skyAndHorizon?.particles || '#fde68a',
      aiPanoramaPrompt: raw.skyAndHorizon?.aiPanoramaPrompt,
    },
    createdAt: raw.createdAt || new Date().toISOString(),
  };
}

/**
 * Resolves all perimeter dressing `.glb` URLs via Local ONNX (0 tokens) for a Set Kit.
 */
export async function resolveSetKitDressingGlbs(kit: SetKitBlueprint): Promise<SetKitBlueprint> {
  const resolvedDressing: SetKitDressingItem[] = [];
  for (const item of kit.perimeterDressing) {
    if (item.resolvedGlbUrl) {
      resolvedDressing.push(item);
      continue;
    }
    const matches = await searchThreeDVault(item.query, { limit: 1 });
    const top = matches[0];
    if (top) {
      const rel = top.item.filePath.replace(/^workspace\/assets\//, '');
      resolvedDressing.push({
        ...item,
        scale: Number(((item.scale ?? 1.2) * (top.item.defaultScale ?? 1)).toFixed(3)),
        resolvedAssetId: top.item.id,
        resolvedGlbUrl: `/assets/${rel}`,
        resolvedBounds: top.item.realBounds,
      });
    } else {
      resolvedDressing.push(item);
    }
  }
  return {
    ...kit,
    perimeterDressing: resolvedDressing,
  };
}

/**
 * Validates an AI-authored Set Kit via Studio Parity Guard, resolves its CC0 `.glb` dressing,
 * and permanently saves it to `workspace/assets/3d_set_kits/kits/<id>.json` + `registry.json`!
 */
export async function registerAndSaveNewSetKit(
  raw: Partial<SetKitBlueprint> & { id: string },
): Promise<{ kit: SetKitBlueprint; savedPath: string; isNew: boolean }> {
  const reg = ensureSetKitRegistrySeeded();
  const guarded = enforceSetKitParityGuard({ ...raw, source: 'ai_generated' });
  const resolved = await resolveSetKitDressingGlbs(guarded);

  const relPath = `workspace/assets/3d_set_kits/kits/${resolved.id}.json`;
  const absPath = resolve(ROOT, relPath);
  const alreadyExisted = existsSync(absPath);

  writeFileSync(absPath, JSON.stringify(resolved, null, 2));

  const idx = reg.kits.findIndex((k) => k.id === resolved.id);
  const summaryEntry = {
    id: resolved.id,
    name: resolved.name,
    kind: resolved.kind,
    source: 'ai_generated' as const,
    tags: resolved.tags,
    description: resolved.description,
    defaultMood: resolved.defaultMood,
    filePath: relPath,
    createdAt: resolved.createdAt || new Date().toISOString(),
  };
  if (idx >= 0) reg.kits[idx] = summaryEntry;
  else reg.kits.push(summaryEntry);

  reg.updatedAt = new Date().toISOString();
  writeFileSync(SET_KITS_REGISTRY_PATH, JSON.stringify(reg, null, 2));

  return { kit: resolved, savedPath: relPath, isNew: !alreadyExisted };
}
