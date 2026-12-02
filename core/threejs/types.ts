/**
 * Core Types for Three.js Cinema Engine v3 (Declarative WORLD-DSL + CC0 GLB Vault + Spatial Solver)
 */

export type ThreeDAssetCategory =
  | 'vehicle'
  | 'building'
  | 'nature'
  | 'furniture'
  | 'prop'
  | 'road'
  | 'food'
  | 'industrial'
  | 'gadget';

export interface ThreeDVaultItem {
  id: string;
  name: string;
  pack: string;
  category: ThreeDAssetCategory;
  /** Relative path from workspace root, e.g. workspace/assets/3d_vault/models/car/taxi.glb */
  filePath: string;
  /** Optional relative path to texture directory if kit uses external textures */
  texturesDir?: string;
  fileSizeBytes: number;
  license: 'CC0';
  source: 'kenney' | 'kit-cidade-lowpoly' | '3dassets.dev' | 'custom';
  tags: string[];
  description: string;
  /** Default uniform scale normalization factor */
  defaultScale?: number;
  /** Default qaKind collider tag */
  qaKind: 'vehicle' | 'building' | 'tree' | 'furniture' | 'prop' | 'pole';
}

export interface ThreeDVaultCatalog {
  version: string;
  updatedAt: string;
  totalModels: number;
  items: ThreeDVaultItem[];
}

export type SpatialConstraintKind =
  | 'GROUND'
  | 'ON_TOP'
  | 'BEHIND'
  | 'IN_FRONT'
  | 'LEFT_OF'
  | 'RIGHT_OF'
  | 'LANE_FLOW'
  | 'CROWD_ARC'
  | 'AT';

export interface SpatialPlacementSpec {
  kind: SpatialConstraintKind;
  targetId?: string;
  distance?: number;
  /** Explicit x,y,z when kind === 'AT' or optional offset */
  x?: number;
  y?: number;
  z?: number;
  /** Yaw rotation in degrees */
  rotYDeg?: number;
  /** For LANE_FLOW */
  axis?: 'x' | 'z';
  lanePos?: number;
  count?: number;
  speed?: number;
  direction?: 1 | -1;
  /** For CROWD_ARC */
  radius?: number;
  arcSpreadDeg?: number;
}

export interface WorldDslMeta {
  title: string;
  worldId: string;
  language: 'vi' | 'en';
  aspectRatio: '9:16' | '16:9';
  targetDurationSec: number;
  bgm?: string;
  voice?: string;
  ttsEngine?: 'vieneu' | 'edge';
}

export interface WorldDslStage {
  id: string;
  mood: string;
  backdrop: 'london_city' | 'alpine_valley' | 'suburban_town' | 'industrial_airfield' | 'coastal_cliff' | 'indoor' | 'none';
  groundMaterial: 'asphalt' | 'pavement' | 'brick' | 'wood' | 'turf' | 'metal' | 'tile';
  groundColor?: string;
  particles?: string;
}

export interface WorldDslCastMember {
  id: string;
  name: string;
  bodyType: 'tall' | 'chubby' | 'slim' | 'short' | 'normal';
  outfit: 'suit_tie' | 'polo_lanyard' | 'uniform' | 'apron' | 'bomber' | 'sweater' | 'safety_vest' | 'hoodie' | 'cardigan';
  hairStyle: 'none' | 'bob_clip' | 'inventor_tufts' | 'side_part' | 'spiky' | 'bun' | 'curly_crop';
  color: string;
  voice?: string;
  accessory?: string;
}

export interface WorldDslProp {
  id: string;
  stageId: string;
  /**
   * Tier 1: semantic GLB query or `gadget:<gadget_name>` or `prefab:<name>`
   * Tier 2: `cutout:<prompt_or_path>` (Gemini Web Free $0 2.5D sprite cutout in 3D space)
   * Tier 3: `custom:<module_rel_path>` (Escape Hatch <= 50-line JS prop)
   */
  source: string;
  tier: 1 | 2 | 3;
  placement: SpatialPlacementSpec;
  scale?: number;
  color?: string;
  params?: Record<string, unknown>;
  /** Optional scene IDs where this prop appears (defaults to all scenes on its stage) */
  visibleScenes?: number[];
  /** Optional persistent state mutation (damage/transform/anim) */
  anim?: string;
}

export interface WorldDslCrowd {
  id: string;
  stageId: string;
  count: number;
  placement: SpatialPlacementSpec;
  style?: 'commuters' | 'spectators' | 'workers' | 'panic' | 'bleachers';
}

export interface WorldDslSceneActor {
  id: string;
  placement: SpatialPlacementSpec;
  facing: 'front' | 'left' | 'right' | 'back';
  pose: 'idle' | 'talk' | 'point' | 'walk' | 'shock' | 'laugh' | 'think';
}

export interface WorldDslScene {
  id: number;
  stageId: string;
  beat: string;
  cameraPreset: string;
  cameraTarget?: string;
  secondaryPreset?: string;
  speaker: string; // 'narrator' or cast id
  emotion: string;
  sfx: string;
  actors: WorldDslSceneActor[];
  crowdHint?: boolean;
  narration: string;
  /** Optional prop state triggers e.g. { thermometer: { value: 117 } } */
  propStates?: Record<string, Record<string, unknown>>;
}

export interface ParsedWorldDsl {
  meta: WorldDslMeta;
  stages: WorldDslStage[];
  cast: WorldDslCastMember[];
  props: WorldDslProp[];
  crowds: WorldDslCrowd[];
  scenes: WorldDslScene[];
  customProps: Array<{ id: string; modulePath: string }>;
  rawLines: string[];
}

export interface ResolvedObjectTransform {
  id: string;
  stageId: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  halfExtents: [number, number, number];
  qaKind: 'vehicle' | 'building' | 'tree' | 'furniture' | 'prop' | 'pole' | 'actor';
  grounded: boolean;
}

export interface CompiledWorldPlan {
  version: '3.0-declarative';
  worldId: string;
  aspectRatio: '9:16' | '16:9';
  stages: WorldDslStage[];
  props: Array<
    WorldDslProp & {
      resolvedGlbUrl?: string;
      resolvedAssetId?: string;
      resolvedGadget?: string;
      resolvedCutoutUrl?: string;
      transform: ResolvedObjectTransform;
      laneInstances?: Array<{ x: number; y: number; z: number; rotY: number; phase: number }>;
    }
  >;
  crowds: Array<
    WorldDslCrowd & {
      instances: Array<{ x: number; y: number; z: number; rotY: number; outfit: string; color: string; hairStyle: string }>;
    }
  >;
  sceneActorTransforms: Record<number, Array<{
    id: string;
    x: number;
    y: number;
    z: number;
    facing: 'front' | 'left' | 'right' | 'back';
    pose: string;
  }>>;
  cameraPlans: Record<string, {
    cuts: Array<{
      atRatio: number;
      preset: string;
      params: Record<string, unknown>;
    }>;
  }>;
  customProps: Array<{ id: string; modulePath: string }>;
  solverReport: {
    totalObjects: number;
    overlapCount: number;
    ungroundedCount: number;
    frustumClampedActors: number;
  };
}
