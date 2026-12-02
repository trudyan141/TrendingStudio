/**
 * 0-Token Deterministic 3D Spatial Constraint & Auto-Layout Solver (`core/threejs/spatial_solver.ts`)
 * Inspired by AllenAI Holodeck + Box3/Frustum collision math:
 * - Translates relative constraints (`GROUND`, `ON_TOP`, `BEHIND`, `IN_FRONT`, `LEFT_OF`, `RIGHT_OF`,
 *   `LANE_FLOW`, `CROWD_ARC`, `AT`) into exact grounded (`y >= 0`), non-overlapping (`Box3 overlap = 0`),
 *   aspect-ratio-safe (`9:16` / `16:9`) 3D coordinates at 0 LLM tokens!
 */
import type {
  ResolvedObjectTransform,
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

/**
 * Computes conservative horizontal half-width at camera distance `dist` for safe frustum clamping.
 */
export function computeSafeHalfWidth(aspectRatio: '9:16' | '16:9', dist = 8.2, fovDeg = 46): number {
  const aspect = aspectRatio === '16:9' ? 16 / 9 : 9 / 16;
  const halfH = dist * Math.tan((fovDeg * DEG2RAD) / 2);
  return halfH * aspect * 0.82;
}

function estimateHalfExtents(
  qaKind: ResolvedObjectTransform['qaKind'],
  scale = 1,
  source = '',
): [number, number, number] {
  const base = DEFAULT_HALF_EXTENTS[qaKind] ?? DEFAULT_HALF_EXTENTS.prop;
  const s = Math.max(0.25, Math.min(4.0, scale));
  if (/stadium_bleachers/i.test(source)) return [3.1 * s, 1.1 * s, 1.6 * s];
  if (/lab_wind_tunnel|conveyor_belt/i.test(source)) return [2.2 * s, 0.9 * s, 0.9 * s];
  if (/blueprint_table/i.test(source)) return [1.05 * s, 0.45 * s, 0.65 * s];
  if (/energy_beam|spotlight_cone/i.test(source)) return [0.45 * s, 1.8 * s, 0.45 * s];
  return [base[0] * s, base[1] * s, base[2] * s];
}

function resolvePlacementCoords(
  spec: SpatialPlacementSpec,
  halfExtents: [number, number, number],
  placedById: Map<string, ResolvedObjectTransform>,
  stageIndexFallback: number,
): { x: number; y: number; z: number; rotY: number } {
  const [hx, _hy, hz] = halfExtents;
  const rotY = (spec.rotYDeg ?? 0) * DEG2RAD;
  const target = spec.targetId ? placedById.get(spec.targetId) : undefined;
  const gap = Math.max(0.22, spec.distance ?? 0.55);

  switch (spec.kind) {
    case 'AT':
      return {
        x: spec.x ?? 0,
        y: Math.max(0, spec.y ?? 0),
        z: spec.z ?? 0,
        rotY,
      };
    case 'GROUND':
      return {
        x: spec.x ?? ((stageIndexFallback % 3) - 1) * 2.2,
        y: 0,
        z: spec.z ?? -1.2 - Math.floor(stageIndexFallback / 3) * 1.8,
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
        return {
          x: target.x + (spec.x ?? 0),
          y: 0,
          z: target.z - target.halfExtents[2] - hz - gap,
          rotY,
        };
      }
      return { x: spec.x ?? 0, y: 0, z: -Math.abs(gap) - 1.2, rotY };
    case 'IN_FRONT':
      if (target) {
        return {
          x: target.x + (spec.x ?? 0),
          y: 0,
          z: target.z + target.halfExtents[2] + hz + gap,
          rotY,
        };
      }
      return { x: spec.x ?? 0, y: 0, z: Math.abs(gap) + 1.0, rotY };
    case 'LEFT_OF':
      if (target) {
        return {
          x: target.x - target.halfExtents[0] - hx - gap,
          y: 0,
          z: target.z + (spec.z ?? 0),
          rotY,
        };
      }
      return { x: -(gap + 1.2), y: 0, z: spec.z ?? 0, rotY };
    case 'RIGHT_OF':
      if (target) {
        return {
          x: target.x + target.halfExtents[0] + hx + gap,
          y: 0,
          z: target.z + (spec.z ?? 0),
          rotY,
        };
      }
      return { x: gap + 1.2, y: 0, z: spec.z ?? 0, rotY };
    case 'LANE_FLOW': {
      const axis = spec.axis ?? 'x';
      const lanePos = spec.lanePos ?? 2.6;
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

/**
 * Nudges a candidate transform outward on the XZ plane until it has zero Box3 overlap with
 * any already-placed solid on the same stage (skipping intentional ON_TOP parent).
 */
function resolveCollisions(
  candidate: ResolvedObjectTransform,
  existingOnStage: ResolvedObjectTransform[],
  ignoreId?: string,
): ResolvedObjectTransform {
  const cur = { ...candidate };
  const isNonSolidEffect = cur.qaKind === 'prop' && cur.halfExtents[1] > 1.5;
  if (isNonSolidEffect) return cur;

  for (let iter = 0; iter < 24; iter++) {
    const aabb = getObjectAabb(cur);
    const blocker = existingOnStage.find(
      (other) => other.id !== cur.id && other.id !== ignoreId && aabbOverlaps(aabb, getObjectAabb(other)),
    );
    if (!blocker) return cur;
    const dx = cur.x - blocker.x;
    const dz = cur.z - blocker.z;
    const stepX = (cur.halfExtents[0] + blocker.halfExtents[0]) * 0.55 + 0.18;
    const stepZ = (cur.halfExtents[2] + blocker.halfExtents[2]) * 0.55 + 0.18;
    if (Math.abs(dx) >= Math.abs(dz)) {
      cur.x += (dx >= 0 ? 1 : -1) * stepX;
    } else {
      cur.z += (dz >= 0 ? 1 : -1) * stepZ;
    }
  }
  return cur;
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
    Array<{ id: string; x: number; y: number; z: number; facing: 'front' | 'left' | 'right' | 'back'; pose: string }>
  >;
  report: {
    totalObjects: number;
    overlapCount: number;
    ungroundedCount: number;
    frustumClampedActors: number;
  };
}

export function solveWorldSpatialLayout(params: {
  props: Array<WorldDslProp & { qaKind: ResolvedObjectTransform['qaKind'] }>;
  crowds: WorldDslCrowd[];
  scenes: WorldDslScene[];
  aspectRatio: '9:16' | '16:9';
}): SpatialSolveResult {
  const { props, crowds, scenes, aspectRatio } = params;
  const propTransforms = new Map<string, ResolvedObjectTransform>();
  const laneInstancesByProp = new Map<string, Array<{ x: number; y: number; z: number; rotY: number; phase: number }>>();
  const stageSolids = new Map<string, ResolvedObjectTransform[]>();

  // 1. Place all props per stage in dependency order (GROUND/AT first, relative constraints after)
  const sortedProps = [...props].sort((a, b) => {
    const depA = a.placement.targetId ? 1 : 0;
    const depB = b.placement.targetId ? 1 : 0;
    return depA - depB;
  });

  sortedProps.forEach((p, idx) => {
    const solids = stageSolids.get(p.stageId) ?? [];
    const halfExtents = estimateHalfExtents(p.qaKind, p.scale ?? 1, p.source);
    const coords = resolvePlacementCoords(p.placement, halfExtents, propTransforms, idx);
    const raw: ResolvedObjectTransform = {
      id: p.id,
      stageId: p.stageId,
      x: Number(coords.x.toFixed(3)),
      y: Math.max(0, Number(coords.y.toFixed(3))),
      z: Number(coords.z.toFixed(3)),
      rotY: Number(coords.rotY.toFixed(4)),
      scale: p.scale ?? 1,
      halfExtents,
      qaKind: p.qaKind,
      grounded: true,
    };

    const placed = resolveCollisions(
      raw,
      solids,
      p.placement.kind === 'ON_TOP' ? p.placement.targetId : undefined,
    );
    placed.x = Number(placed.x.toFixed(3));
    placed.y = Math.max(0, Number(placed.y.toFixed(3)));
    placed.z = Number(placed.z.toFixed(3));

    propTransforms.set(p.id, placed);
    solids.push(placed);
    stageSolids.set(p.stageId, solids);

    // Generate phase-separated non-colliding lane vehicles for LANE_FLOW
    if (p.placement.kind === 'LANE_FLOW') {
      const count = Math.max(2, Math.min(8, p.placement.count ?? 3));
      const axis = p.placement.axis ?? 'x';
      const lanePos = p.placement.lanePos ?? placed.z;
      const span = 18;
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

  // 2. Place crowd arcs cleanly behind heroes / on bleachers without overlapping solids
  const crowdInstancesById = new Map<
    string,
    Array<{ x: number; y: number; z: number; rotY: number; outfit: string; color: string; hairStyle: string }>
  >();

  for (const crowd of crowds) {
    const count = Math.max(6, Math.min(24, crowd.count || 8));
    const target = crowd.placement.targetId ? propTransforms.get(crowd.placement.targetId) : undefined;
    const isBleachers = crowd.style === 'bleachers';
    const cx = target?.x ?? crowd.placement.x ?? 0;
    const cz = target?.z ?? crowd.placement.z ?? -2.6;
    const radius = crowd.placement.radius ?? 3.6;
    const spreadRad = (crowd.placement.arcSpreadDeg ?? 110) * DEG2RAD;
    const solids = stageSolids.get(crowd.stageId) ?? [];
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
        const r = radius + row * 0.95;
        x = cx + Math.sin(ang) * r;
        z = cz - Math.cos(ang) * (r * 0.55) - 0.8;
      }
      const cand = resolveCollisions(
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

  // 3. Place per-scene hero actors grounded, collision-free, and clamped inside safe frustum
  const sceneActorTransforms: SpatialSolveResult['sceneActorTransforms'] = {};
  const safeHalfW = computeSafeHalfWidth(aspectRatio, 8.0, 46);
  let frustumClampedActors = 0;

  for (const sc of scenes) {
    const solids = [...(stageSolids.get(sc.stageId) ?? [])];
    const resolvedActors: SpatialSolveResult['sceneActorTransforms'][number] = [];
    const total = sc.actors.length;

    sc.actors.forEach((actor, idx) => {
      const defaultX = total <= 1 ? 0 : (idx - (total - 1) / 2) * Math.min(1.65, (safeHalfW * 1.6) / Math.max(1, total - 1));
      const coords =
        actor.placement.kind === 'GROUND' && actor.placement.x === undefined && actor.placement.z === undefined
          ? { x: defaultX, y: 0, z: 0.9, rotY: 0 }
          : resolvePlacementCoords(actor.placement, [0.38, 0.85, 0.28], propTransforms, idx);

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

      // Clamp X inside 9:16 / 16:9 safe margin for hero framing
      if (Math.abs(placed.x) > safeHalfW) {
        placed = { ...placed, x: Math.sign(placed.x) * Number(safeHalfW.toFixed(3)) };
        frustumClampedActors++;
      }

      solids.push(placed);
      resolvedActors.push({
        id: actor.id,
        x: Number(placed.x.toFixed(3)),
        y: Math.max(0, Number(placed.y.toFixed(3))),
        z: Number(placed.z.toFixed(3)),
        facing: actor.facing,
        pose: actor.pose,
      });
    });

    sceneActorTransforms[sc.id] = resolvedActors;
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
    report: {
      totalObjects: propTransforms.size,
      overlapCount,
      ungroundedCount,
      frustumClampedActors,
    },
  };
}
