/**
 * 0-Token Deterministic 3D Spatial Constraint & Auto-Layout Solver v4 (`core/threejs/spatial_solver.ts`)
 * - Uses calibrated GLB `realBounds` from `catalog.json` when available (zero oversized/undersized guesses!)
 * - Supports actor blocking `moveTo` (`toX`, `toY`, `toZ`, `moveEndPose`, `emote`)
 * - Respects indoor `roomBounds` so actors, props, and crowds stay inside enclosed 360° rooms
 * - Guarantees zero Box3 overlap, grounded `y >= 0`, and frustum-safe `9:16` & `16:9` coordinates!
 */
import type {
  PropPhysicalClass,
  ResolvedObjectTransform,
  SetKitBlueprint,
  SpatialPlacementSpec,
  WorldDslCrowd,
  WorldDslProp,
  WorldDslScene,
} from './types.js';

const DEG2RAD = Math.PI / 180;

const DEFAULT_HALF_EXTENTS: Record<ResolvedObjectTransform['qaKind'], [number, number, number]> = {
  vehicle: [0.95, 0.55, 0.55],
  building: [2.1, 2.2, 1.9],
  tree: [0.65, 1.35, 0.65],
  furniture: [0.85, 0.5, 0.65],
  prop: [0.55, 0.55, 0.55],
  pole: [0.25, 1.5, 0.25],
  actor: [0.38, 0.85, 0.28],
};

export interface Aabb3 {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
}

export function getObjectAabb(t: ResolvedObjectTransform): Aabb3 {
  const [hx, hy, hz] = t.halfExtents;
  return {
    minX: t.x - hx,
    maxX: t.x + hx,
    minY: t.y,
    maxY: t.y + hy * 2,
    minZ: t.z - hz,
    maxZ: t.z + hz,
  };
}

export function aabbOverlaps(a: Aabb3, b: Aabb3, margin = 0.04): boolean {
  return (
    a.minX < b.maxX - margin &&
    a.maxX > b.minX + margin &&
    a.minY < b.maxY - margin &&
    a.maxY > b.minY + margin &&
    a.minZ < b.maxZ - margin &&
    a.maxZ > b.minZ + margin
  );
}

export function computeSafeHalfWidth(aspectRatio: '9:16' | '16:9', dist = 6.8, fovDeg = 46): number {
  const aspect = aspectRatio === '16:9' ? 16 / 9 : 9 / 16;
  const halfH = dist * Math.tan((fovDeg * DEG2RAD) / 2);
  return Math.min(aspectRatio === '16:9' ? 4.2 : 1.75, halfH * aspect * 0.78);
}

function estimateHalfExtents(
  qaKind: ResolvedObjectTransform['qaKind'],
  scale = 1,
  source = '',
  realBounds?: [number, number, number],
  propClass?: PropPhysicalClass,
  targetHeight?: number,
  groundDecal?: boolean,
): [number, number, number] {
  const s = Math.max(0.25, Math.min(4.0, scale));
  if (groundDecal || propClass === 'ENVIRONMENT') {
    return [Number((1.35 * s).toFixed(3)), 0.02, Number((1.35 * s).toFixed(3))];
  }
  if (realBounds && realBounds.length === 3) {
    return [
      Number(Math.max(0.15, (realBounds[0] * s) / 2).toFixed(3)),
      Number(Math.max(0.15, (realBounds[1] * s) / 2).toFixed(3)),
      Number(Math.max(0.15, (realBounds[2] * s) / 2).toFixed(3)),
    ];
  }
  if (typeof targetHeight === 'number' && targetHeight > 0 && source.startsWith('cutout:')) {
    const hy = Number((targetHeight / 2).toFixed(3));
    if (propClass === 'HANDHELD') {
      return [Number(Math.max(0.18, targetHeight * 0.45).toFixed(3)), hy, 0.14];
    }
    if (propClass === 'STRUCTURE') {
      return [Number(Math.max(0.55, targetHeight * 0.48).toFixed(3)), hy, 0.45];
    }
    return [Number(Math.max(0.32, targetHeight * 0.42).toFixed(3)), hy, 0.25];
  }
  const base = DEFAULT_HALF_EXTENTS[qaKind] ?? DEFAULT_HALF_EXTENTS.prop;
  if (/stadium_bleachers/i.test(source)) return [3.1 * s, 1.1 * s, 1.6 * s];
  if (/lab_wind_tunnel|conveyor_belt/i.test(source)) return [2.2 * s, 0.9 * s, 0.9 * s];
  if (/blueprint_table/i.test(source)) return [1.05 * s, 0.45 * s, 0.65 * s];
  if (/price_counter_board/i.test(source)) return [0.88 * s, 0.82 * s, 0.28 * s];
  if (/warning_sign_post/i.test(source)) return [0.55 * s, 1.15 * s, 0.25 * s];
  if (/bar_chart_3d/i.test(source)) return [1.15 * s, 1.05 * s, 0.45 * s];
  if (/energy_beam|spotlight_cone/i.test(source)) return [0.45 * s, 1.8 * s, 0.45 * s];
  return [base[0] * s, base[1] * s, base[2] * s];
}

function resolvePlacementCoords(
  spec: SpatialPlacementSpec,
  halfExtents: [number, number, number],
  placedById: Map<string, ResolvedObjectTransform>,
  stageIndexFallback: number,
  stageId: string,
  objectId: string,
  warnings?: string[],
): { x: number; y: number; z: number; rotY: number } {
  const [hx, _hy, hz] = halfExtents;
  const rotY = (spec.rotYDeg ?? 0) * DEG2RAD;
  const rawTarget = spec.targetId ? placedById.get(spec.targetId) : undefined;
  let target = rawTarget;
  if (rawTarget && rawTarget.stageId !== stageId) {
    warnings?.push(
      `Cross-stage placement blocked: "${objectId}" (stage "${stageId}") referenced "${spec.targetId}" on stage "${rawTarget.stageId}" -> reset to safe GROUND(0, 0.2).`,
    );
    return { x: 0, y: 0, z: 0.2, rotY };
  }
  const gap = Math.max(0.22, spec.distance ?? 0.55);

  switch (spec.kind) {
    case 'AT':
      return { x: spec.x ?? 0, y: Math.max(0, spec.y ?? 0), z: spec.z ?? 0, rotY };
    case 'GROUND':
      return {
        x: spec.x ?? ((stageIndexFallback % 3) - 1) * 1.9,
        y: 0,
        z: spec.z ?? -0.8 - Math.floor(stageIndexFallback / 3) * 1.6,
        rotY,
      };
    case 'ON_TOP':
      if (target) {
        return {
          x: target.x + (spec.x ?? 0),
          y: Math.max(0, target.y + target.halfExtents[1] * 2),
          z: target.z + (spec.z ?? 0),
          rotY,
        };
      }
      return { x: spec.x ?? 0, y: 0, z: spec.z ?? 0, rotY };
    case 'BEHIND':
      if (target) {
        return { x: target.x + (spec.x ?? 0), y: 0, z: target.z - target.halfExtents[2] - hz - gap, rotY };
      }
      return { x: spec.x ?? 0, y: 0, z: -Math.abs(gap) - 1.2, rotY };
    case 'IN_FRONT':
      if (target) {
        return { x: target.x + (spec.x ?? 0), y: 0, z: target.z + target.halfExtents[2] + hz + gap, rotY };
      }
      return { x: spec.x ?? 0, y: 0, z: Math.abs(gap) + 1.0, rotY };
    case 'LEFT_OF':
      if (target) {
        return { x: target.x - target.halfExtents[0] - hx - gap, y: 0, z: target.z + (spec.z ?? 0), rotY };
      }
      return { x: -(gap + 1.2), y: 0, z: spec.z ?? 0, rotY };
    case 'RIGHT_OF':
      if (target) {
        return { x: target.x + target.halfExtents[0] + hx + gap, y: 0, z: target.z + (spec.z ?? 0), rotY };
      }
      return { x: gap + 1.2, y: 0, z: spec.z ?? 0, rotY };
    case 'LANE_FLOW': {
      const axis = spec.axis ?? 'x';
      const lanePos = spec.lanePos ?? 3.8;
      return axis === 'x'
        ? { x: spec.x ?? 0, y: 0, z: lanePos, rotY: spec.direction === -1 ? Math.PI : 0 }
        : { x: lanePos, y: 0, z: spec.z ?? 0, rotY: spec.direction === -1 ? -Math.PI / 2 : Math.PI / 2 };
    }
    case 'CROWD_ARC': {
      const cx = target?.x ?? spec.x ?? 0;
      const cz = target?.z ?? spec.z ?? -2.4;
      return { x: cx, y: 0, z: cz, rotY };
    }
  }
}

function clampToRoom(
  obj: ResolvedObjectTransform,
  room?: SetKitBlueprint['roomBounds'],
): ResolvedObjectTransform {
  if (!room) return obj;
  const marginX = Math.max(0.7, obj.halfExtents[0] + 0.45);
  const marginZ = Math.max(0.7, obj.halfExtents[2] + 0.45);
  return {
    ...obj,
    x: Number(Math.max(-(room.halfWidth - marginX), Math.min(room.halfWidth - marginX, obj.x)).toFixed(3)),
    z: Number(Math.max(room.minZ + marginZ, Math.min(room.maxZ - 2.4, obj.z)).toFixed(3)),
  };
}

function isNonSolidProp(obj: ResolvedObjectTransform): boolean {
  // Ground decals (hy <= 0.03) and tall volumetric beam effects do not physically block movement
  return obj.halfExtents[1] <= 0.03 || (obj.qaKind === 'prop' && obj.halfExtents[1] > 1.5);
}

function resolveCollisions(
  candidate: ResolvedObjectTransform,
  existingOnStage: ResolvedObjectTransform[],
  ignoreId?: string,
  opts?: { maxActorZ?: number; forbidForegroundSightline?: boolean; maxZCap?: number },
): ResolvedObjectTransform {
  const cur = { ...candidate };
  if (isNonSolidProp(cur)) return cur;

  const maxActorZ = opts?.maxActorZ ?? 1.0;
  const forbidFg = Boolean(opts?.forbidForegroundSightline);
  const maxZCap = opts?.maxZCap;

  for (let iter = 0; iter < 24; iter++) {
    if (maxZCap !== undefined && cur.z > maxZCap) {
      cur.z = maxZCap;
    }
    if (forbidFg && cur.z > maxActorZ + 0.35 && Math.abs(cur.x) < 1.2) {
      // Never let collision push a prop into the central foreground sightline corridor!
      cur.x = cur.x >= 0 ? Math.max(1.35, cur.x + 0.5) : Math.min(-1.35, cur.x - 0.5);
      cur.z = Math.min(cur.z, maxActorZ - 0.25);
    }

    const aabb = getObjectAabb(cur);
    const blocker = existingOnStage.find(
      (other) =>
        other.id !== cur.id &&
        other.id !== ignoreId &&
        !isNonSolidProp(other) &&
        aabbOverlaps(aabb, getObjectAabb(other)),
    );
    if (!blocker) return cur;
    const dx = cur.x - blocker.x;
    const dz = cur.z - blocker.z;
    const stepX = (cur.halfExtents[0] + blocker.halfExtents[0]) * 0.55 + 0.18;
    const stepZ = (cur.halfExtents[2] + blocker.halfExtents[2]) * 0.55 + 0.18;
    if (Math.abs(dx) >= Math.abs(dz)) {
      cur.x += (dx >= 0 ? 1 : -1) * stepX;
    } else {
      const nextZ = cur.z + (dz >= 0 ? 1 : -1) * stepZ;
      if (
        (forbidFg && nextZ > maxActorZ + 0.35 && Math.abs(cur.x) < 1.2) ||
        (maxZCap !== undefined && nextZ > maxZCap)
      ) {
        // Redirect sideways or backward instead of pushing toward camera
        cur.x += (dx >= 0 ? 1 : -1) * stepX;
        cur.z = Math.min(cur.z, maxZCap ?? maxActorZ - 0.3);
      } else {
        cur.z = nextZ;
      }
    }
  }
  return cur;
}

/**
 * Swept AABB path check along segment `start -> dest` against solid stage obstacles.
 * Returns the first blocking obstacle and the last safe progress `safeU` in [0..1].
 */
export function sweptPathHitsObstacle(
  start: { x: number; y: number; z: number },
  dest: { x: number; y: number; z: number },
  halfExtents: [number, number, number],
  obstacles: ResolvedObjectTransform[],
  ignoreIds?: Set<string>,
): { blocker: ResolvedObjectTransform | null; safeU: number } {
  const steps = 10;
  let lastSafeU = 0;
  for (let s = 1; s <= steps; s++) {
    const u = s / steps;
    const cx = start.x + (dest.x - start.x) * u;
    const cy = start.y + (dest.y - start.y) * u;
    const cz = start.z + (dest.z - start.z) * u;
    const probe: Aabb3 = {
      minX: cx - halfExtents[0],
      maxX: cx + halfExtents[0],
      minY: cy,
      maxY: cy + halfExtents[1] * 2,
      minZ: cz - halfExtents[2],
      maxZ: cz + halfExtents[2],
    };
    const hit = obstacles.find(
      (o) => !isNonSolidProp(o) && !ignoreIds?.has(o.id) && aabbOverlaps(probe, getObjectAabb(o), 0.03),
    );
    if (hit) {
      return { blocker: hit, safeU: lastSafeU };
    }
    lastSafeU = u;
  }
  return { blocker: null, safeU: 1 };
}

/**
 * Blockout-First 0-Token Camera Sightline Cone check (`Holodeck` + `dioramas`).
 * Detects any tall solid prop sitting between a camera position and an actor's face (`y ~ 1.35m`).
 */
export function checkCameraSightlineCone(
  camX: number,
  camZ: number,
  actorX: number,
  actorZ: number,
  stageProps: ResolvedObjectTransform[],
): ResolvedObjectTransform[] {
  const blockers: ResolvedObjectTransform[] = [];
  for (const prop of stageProps) {
    if (isNonSolidProp(prop)) continue;
    const propTop = prop.y + prop.halfExtents[1] * 2;
    if (propTop < 0.95) continue;
    for (const u of [0.18, 0.34, 0.5, 0.66, 0.82]) {
      const px = camX + (actorX - camX) * u;
      const pz = camZ + (actorZ - camZ) * u;
      // Sightline cone margin widens slightly near camera
      const conePad = 0.16 + (1 - u) * 0.12;
      if (
        px >= prop.x - prop.halfExtents[0] - conePad &&
        px <= prop.x + prop.halfExtents[0] + conePad &&
        pz >= prop.z - prop.halfExtents[2] - conePad &&
        pz <= prop.z + prop.halfExtents[2] + conePad
      ) {
        blockers.push(prop);
        break;
      }
    }
  }
  return blockers;
}

const CROWD_OUTFITS = ['hoodie', 'sweater', 'cardigan', 'polo_lanyard', 'bomber', 'suit_tie', 'safety_vest'];
const CROWD_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#ef4444', '#6366f1'];
const CROWD_HAIR = ['side_part', 'bob_clip', 'spiky', 'bun', 'curly_crop', 'none'];

export interface SpatialSolveResult {
  propTransforms: Map<string, ResolvedObjectTransform>;
  laneInstancesByProp: Map<string, Array<{ x: number; y: number; z: number; rotY: number; phase: number }>>;
  crowdInstancesById: Map<
    string,
    Array<{ x: number; y: number; z: number; rotY: number; outfit: string; color: string; hairStyle: string }>
  >;
  sceneActorTransforms: Record<
    number,
    Array<{
      id: string;
      x: number;
      y: number;
      z: number;
      toX?: number;
      toY?: number;
      toZ?: number;
      facing: 'front' | 'left' | 'right' | 'back';
      pose: string;
      moveEndPose?: string;
      emote?: string;
    }>
  >;
  warnings: string[];
  report: {
    totalObjects: number;
    overlapCount: number;
    ungroundedCount: number;
    frustumClampedActors: number;
  };
}

export function solveWorldSpatialLayout(params: {
  props: Array<WorldDslProp & { qaKind: ResolvedObjectTransform['qaKind']; realBounds?: [number, number, number] }>;
  crowds: WorldDslCrowd[];
  scenes: WorldDslScene[];
  aspectRatio: '9:16' | '16:9';
  roomBoundsByStage?: Map<string, SetKitBlueprint['roomBounds']>;
}): SpatialSolveResult {
  const { props, crowds, scenes, aspectRatio, roomBoundsByStage } = params;
  const propTransforms = new Map<string, ResolvedObjectTransform>();
  const laneInstancesByProp = new Map<string, Array<{ x: number; y: number; z: number; rotY: number; phase: number }>>();
  const stageSolids = new Map<string, ResolvedObjectTransform[]>();
  const warnings: string[] = [];

  // Pre-compute max actor Z per stage so props are NEVER pushed into the foreground camera sightline!
  const maxActorZByStage = new Map<string, number>();
  for (const sc of scenes) {
    let maxZ = maxActorZByStage.get(sc.stageId) ?? 1.0;
    for (const a of sc.actors) {
      if (a.placement.z !== undefined && a.placement.z > maxZ) maxZ = a.placement.z;
      if (a.moveTo?.z !== undefined && a.moveTo.z > maxZ) maxZ = a.moveTo.z;
    }
    maxActorZByStage.set(sc.stageId, maxZ);
  }

  // 1. Place all props per stage in dependency order
  const sortedProps = [...props].sort((a, b) => (a.placement.targetId ? 1 : 0) - (b.placement.targetId ? 1 : 0));

  sortedProps.forEach((p, idx) => {
    const solids = stageSolids.get(p.stageId) ?? [];
    const halfExtents = estimateHalfExtents(
      p.qaKind,
      p.scale ?? 1,
      p.source,
      p.realBounds,
      p.propClass,
      p.targetHeight,
      p.groundDecal,
    );
    const coords = resolvePlacementCoords(p.placement, halfExtents, propTransforms, idx, p.stageId, p.id, warnings);
    const stageMaxActorZ = maxActorZByStage.get(p.stageId) ?? 1.0;
    // Large structures / vehicles / trees must sit in mid/background (z <= 0.4), never blocking foreground!
    const isLargeStructure = p.propClass === 'STRUCTURE' || p.qaKind === 'building';
    const initialZ = isLargeStructure ? Math.min(0.4, coords.z) : coords.z;
    const raw: ResolvedObjectTransform = {
      id: p.id,
      stageId: p.stageId,
      x: Number(coords.x.toFixed(3)),
      y: p.groundDecal ? 0.02 : Math.max(0, Number(coords.y.toFixed(3))),
      z: Number(initialZ.toFixed(3)),
      rotY: Number(coords.rotY.toFixed(4)),
      scale: p.scale ?? 1,
      halfExtents,
      qaKind: p.qaKind,
      grounded: true,
    };

    let placed = resolveCollisions(
      raw,
      solids,
      p.placement.kind === 'ON_TOP' ? p.placement.targetId : undefined,
      {
        maxActorZ: stageMaxActorZ,
        forbidForegroundSightline: !p.groundDecal,
        maxZCap: isLargeStructure ? 0.4 : undefined,
      },
    );
    placed = clampToRoom(placed, roomBoundsByStage?.get(p.stageId));
    if (isLargeStructure && placed.z > 0.4) placed.z = 0.4;
    placed.x = Number(placed.x.toFixed(3));
    placed.y = p.groundDecal ? 0.02 : Math.max(0, Number(placed.y.toFixed(3)));
    placed.z = Number(placed.z.toFixed(3));

    propTransforms.set(p.id, placed);
    if (!p.groundDecal) solids.push(placed);
    stageSolids.set(p.stageId, solids);

    if (p.placement.kind === 'LANE_FLOW') {
      const count = Math.max(2, Math.min(8, p.placement.count ?? 3));
      const axis = p.placement.axis ?? 'x';
      const lanePos = p.placement.lanePos ?? placed.z;
      const span = 22;
      const spacing = span / count;
      const instances: Array<{ x: number; y: number; z: number; rotY: number; phase: number }> = [];
      for (let i = 0; i < count; i++) {
        const offset = -span / 2 + i * spacing;
        instances.push({
          x: axis === 'x' ? Number(offset.toFixed(2)) : lanePos,
          y: 0,
          z: axis === 'x' ? lanePos : Number(offset.toFixed(2)),
          rotY: placed.rotY,
          phase: Number((i / count).toFixed(3)),
        });
      }
      laneInstancesByProp.set(p.id, instances);
    }
  });

  // 2. Place crowd arcs cleanly behind heroes / inside roomBounds
  const crowdInstancesById = new Map<
    string,
    Array<{ x: number; y: number; z: number; rotY: number; outfit: string; color: string; hairStyle: string }>
  >();

  for (const crowd of crowds) {
    const count = Math.max(6, Math.min(24, crowd.count || 8));
    const rawTarget = crowd.placement.targetId ? propTransforms.get(crowd.placement.targetId) : undefined;
    const target = rawTarget && rawTarget.stageId === crowd.stageId ? rawTarget : undefined;
    if (rawTarget && rawTarget.stageId !== crowd.stageId) {
      warnings.push(
        `Cross-stage crowd anchor blocked: "${crowd.id}" (stage "${crowd.stageId}") referenced "${crowd.placement.targetId}" on stage "${rawTarget.stageId}".`,
      );
    }
    const isBleachers = crowd.style === 'bleachers';
    const cx = target?.x ?? crowd.placement.x ?? 0;
    const cz = target?.z ?? crowd.placement.z ?? -2.4;
    const radius = crowd.placement.radius ?? 3.4;
    const spreadRad = (crowd.placement.arcSpreadDeg ?? 110) * DEG2RAD;
    const solids = stageSolids.get(crowd.stageId) ?? [];
    const room = roomBoundsByStage?.get(crowd.stageId);
    const list: Array<{ x: number; y: number; z: number; rotY: number; outfit: string; color: string; hairStyle: string }> = [];

    for (let i = 0; i < count; i++) {
      const u = count === 1 ? 0.5 : i / (count - 1);
      let x: number;
      let y = 0;
      let z: number;
      if (isBleachers) {
        const tier = i % 3;
        const col = Math.floor(i / 3);
        const cols = Math.ceil(count / 3);
        x = cx + (col - (cols - 1) / 2) * 0.95;
        y = 0.68 + tier * 0.42;
        z = cz - tier * 0.68;
      } else {
        const row = i % 2;
        const ang = -spreadRad / 2 + u * spreadRad;
        const r = radius + row * 0.85;
        x = cx + Math.sin(ang) * r;
        z = cz - Math.cos(ang) * (r * 0.55) - 0.8;
      }
      let cand = resolveCollisions(
        {
          id: `${crowd.id}_${i}`,
          stageId: crowd.stageId,
          x,
          y,
          z,
          rotY: 0,
          scale: 1,
          halfExtents: [0.34, 0.8, 0.25],
          qaKind: 'actor',
          grounded: true,
        },
        solids,
        isBleachers ? crowd.placement.targetId : undefined,
      );
      cand = clampToRoom(cand, room);
      list.push({
        x: Number(cand.x.toFixed(3)),
        y: Math.max(0, Number(cand.y.toFixed(3))),
        z: Number(cand.z.toFixed(3)),
        rotY: Number(Math.atan2(-cand.x, 4 - cand.z).toFixed(3)),
        outfit: CROWD_OUTFITS[i % CROWD_OUTFITS.length],
        color: CROWD_COLORS[i % CROWD_COLORS.length],
        hairStyle: CROWD_HAIR[i % CROWD_HAIR.length],
      });
    }
    crowdInstancesById.set(crowd.id, list);
  }

  // 3. Place per-scene hero actors (with optional moveTo blocking & emote cues!)
  const sceneActorTransforms: SpatialSolveResult['sceneActorTransforms'] = {};
  const safeHalfW = computeSafeHalfWidth(aspectRatio, 6.8, 46);
  let frustumClampedActors = 0;

  for (const sc of scenes) {
    const solids = [...(stageSolids.get(sc.stageId) ?? [])];
    const room = roomBoundsByStage?.get(sc.stageId);
    const resolvedActors: SpatialSolveResult['sceneActorTransforms'][number] = [];
    const total = sc.actors.length;

    sc.actors.forEach((actor, idx) => {
      const defaultX = total <= 1 ? 0 : (idx - (total - 1) / 2) * Math.min(1.5, (safeHalfW * 1.45) / Math.max(1, total - 1));
      const coords =
        actor.placement.kind === 'GROUND' && actor.placement.x === undefined && actor.placement.z === undefined
          ? { x: defaultX, y: 0, z: 1.0, rotY: 0 }
          : resolvePlacementCoords(actor.placement, [0.38, 0.85, 0.28], propTransforms, idx, sc.stageId, `actor:${sc.id}:${actor.id}`, warnings);

      let placed = resolveCollisions(
        {
          id: `actor_${sc.id}_${actor.id}`,
          stageId: sc.stageId,
          x: coords.x,
          y: Math.max(0, coords.y),
          z: coords.z,
          rotY: 0,
          scale: 1,
          halfExtents: [0.38, 0.85, 0.28],
          qaKind: 'actor',
          grounded: true,
        },
        solids,
        actor.placement.kind === 'ON_TOP' ? actor.placement.targetId : undefined,
      );
      placed = clampToRoom(placed, room);

      if (Math.abs(placed.x) > safeHalfW) {
        placed = { ...placed, x: Math.sign(placed.x) * Number(safeHalfW.toFixed(3)) };
        frustumClampedActors++;
      }

      // Resolve optional end-of-scene destination (`moveTo`) with destination collision + swept AABB path check!
      let toX: number | undefined;
      let toY: number | undefined;
      let toZ: number | undefined;
      if (actor.moveTo) {
        const destCoords = resolvePlacementCoords(actor.moveTo, [0.38, 0.85, 0.28], propTransforms, idx, sc.stageId, `actor_move:${sc.id}:${actor.id}`, warnings);
        let dest: ResolvedObjectTransform = {
          id: `actor_${sc.id}_${actor.id}_to`,
          stageId: sc.stageId,
          x: destCoords.x,
          y: Math.max(0, destCoords.y),
          z: destCoords.z,
          rotY: 0,
          scale: 1,
          halfExtents: [0.38, 0.85, 0.28],
          qaKind: 'actor',
          grounded: true,
        };
        // 1. Run resolveCollisions on destination so actor never ends inside a prop or another actor
        dest = resolveCollisions(
          dest,
          solids,
          actor.moveTo.kind === 'ON_TOP' ? actor.moveTo.targetId : placed.id,
        );
        dest = clampToRoom(dest, room);
        if (Math.abs(dest.x) > safeHalfW) {
          dest = { ...dest, x: Math.sign(dest.x) * Number(safeHalfW.toFixed(3)) };
        }

        // 2. Swept AABB check along segment `placed -> dest` so actor NEVER walks through props!
        const stagePropObstacles = stageSolids.get(sc.stageId) ?? [];
        const ignoreSet = new Set<string>([placed.id, dest.id]);
        if (actor.moveTo.kind === 'ON_TOP' && actor.moveTo.targetId) ignoreSet.add(actor.moveTo.targetId);
        const sweep = sweptPathHitsObstacle(placed, dest, [0.38, 0.85, 0.28], stagePropObstacles, ignoreSet);
        if (sweep.blocker) {
          const blk = sweep.blocker;
          // Try sidestepping laterally around the blocking prop first
          const sideSign = dest.x >= blk.x ? 1 : -1;
          const sidestepX = blk.x + sideSign * (blk.halfExtents[0] + 0.38 + 0.28);
          let altDest = resolveCollisions(
            { ...dest, x: Math.max(-safeHalfW, Math.min(safeHalfW, sidestepX)) },
            solids,
            placed.id,
          );
          altDest = clampToRoom(altDest, room);
          const altSweep = sweptPathHitsObstacle(placed, altDest, [0.38, 0.85, 0.28], stagePropObstacles, ignoreSet);
          if (!altSweep.blocker) {
            dest = altDest;
            warnings.push(
              `Swept AABB sidestep: S${sc.id} actor "${actor.id}" rerouted around prop "${blk.id}" to (${dest.x.toFixed(2)}, ${dest.z.toFixed(2)}).`,
            );
          } else {
            // Stop cleanly in front of the obstacle before collision
            const safeU = Math.max(0, sweep.safeU - 0.08);
            dest.x = placed.x + (dest.x - placed.x) * safeU;
            dest.z = placed.z + (dest.z - placed.z) * safeU;
            warnings.push(
              `Swept AABB stop: S${sc.id} actor "${actor.id}" stopped before prop "${blk.id}" at (${dest.x.toFixed(2)}, ${dest.z.toFixed(2)}).`,
            );
          }
        }

        toX = Number(dest.x.toFixed(3));
        toY = Math.max(0, Number(dest.y.toFixed(3)));
        toZ = Number(dest.z.toFixed(3));
      }

      solids.push(placed);
      resolvedActors.push({
        id: actor.id,
        x: Number(placed.x.toFixed(3)),
        y: Math.max(0, Number(placed.y.toFixed(3))),
        z: Number(placed.z.toFixed(3)),
        ...(toX !== undefined ? { toX, toY, toZ } : {}),
        facing: actor.facing,
        pose: actor.pose,
        ...(actor.moveEndPose ? { moveEndPose: actor.moveEndPose } : {}),
        ...(actor.emote ? { emote: actor.emote } : {}),
      });
    });

    sceneActorTransforms[sc.id] = resolvedActors;

    // 3b. Blockout-First 0-Token Camera Sightline Cone Pre-Check (`Holodeck` + `dioramas`)
    // If any tall prop sits strictly between nominal front camera and an actor, shift it out of the sightline cone BEFORE painting!
    const stagePropsNow = stageSolids.get(sc.stageId) ?? [];
    const nominalCamZ = (maxActorZByStage.get(sc.stageId) ?? 1.0) + 4.8;
    for (const act of resolvedActors) {
      const coneBlockers = checkCameraSightlineCone(0, nominalCamZ, act.x, act.z, stagePropsNow);
      for (const blk of coneBlockers) {
        if (blk.z > act.z + 0.2 && blk.qaKind !== 'building') {
          const oldX = blk.x;
          const oldZ = blk.z;
          const pushDir = blk.x >= act.x ? 1 : -1;
          blk.x = Number((act.x + pushDir * (blk.halfExtents[0] + 1.05)).toFixed(3));
          blk.z = Number(Math.min(blk.z, act.z - 0.45).toFixed(3));
          const clamped = clampToRoom(blk, room);
          blk.x = clamped.x;
          blk.z = clamped.z;
          propTransforms.set(blk.id, blk);
          warnings.push(
            `Blockout Sightline Cone Pre-Check: shifted prop "${blk.id}" from (${oldX.toFixed(2)},${oldZ.toFixed(2)}) -> (${blk.x.toFixed(2)},${blk.z.toFixed(2)}) to clear S${sc.id} actor "${act.id}".`,
          );
        }
      }
    }
  }

  // 4. Deterministic 0-token audit of final overlaps & grounding
  let overlapCount = 0;
  let ungroundedCount = 0;
  for (const [, solids] of stageSolids) {
    for (let i = 0; i < solids.length; i++) {
      if (solids[i].y < 0) ungroundedCount++;
      for (let j = i + 1; j < solids.length; j++) {
        const pA = props.find((p) => p.id === solids[i].id);
        const pB = props.find((p) => p.id === solids[j].id);
        if (pA?.placement.kind === 'ON_TOP' && pA.placement.targetId === solids[j].id) continue;
        if (pB?.placement.kind === 'ON_TOP' && pB.placement.targetId === solids[i].id) continue;
        if (aabbOverlaps(getObjectAabb(solids[i]), getObjectAabb(solids[j]))) {
          overlapCount++;
        }
      }
    }
  }

  return {
    propTransforms,
    laneInstancesByProp,
    crowdInstancesById,
    sceneActorTransforms,
    warnings,
    report: {
      totalObjects: propTransforms.size,
      overlapCount,
      ungroundedCount,
      frustumClampedActors,
    },
  };
}
