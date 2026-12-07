/**
 * Core Types for Three.js Cinema Engine v4
 * (Declarative WORLD-DSL v4 + Self-Growing 3D Set Kit Registry + AI 2.5D Paper-Cut Rig + CC0 GLB Vault)
 */

import type { StoryModeId, StoryStyleCaptionConfig, StoryStyleId, StoryStyleStageConfig } from './story_styles.js';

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
  /** Measured real mesh bounding box [width, height, depth] in meters at scale=1 */
  realBounds?: [number, number, number];
  /** Default qaKind collider tag */
  qaKind: 'vehicle' | 'building' | 'tree' | 'furniture' | 'prop' | 'pole';
}

export interface ThreeDVaultCatalog {
  version: string;
  updatedAt: string;
  totalModels: number;
  items: ThreeDVaultItem[];
}

export type CharacterStyleMode = 'ai_25d' | 'ai_stickman' | 'vector_pro';
export type CastSpecies =
  | 'human'
  | 'cat'
  | 'dog'
  | 'rat'
  | 'cow'
  | 'horse'
  | 'bird'
  | 'ogre'
  | 'dragon'
  | 'robot'
  | 'animal'
  | 'object'
  | (string & {});

/** 4-class universal physical sizing for props (LayoutGPT meter bounds) */
export type PropPhysicalClass = 'ENVIRONMENT' | 'HANDHELD' | 'PROP' | 'STRUCTURE';

export interface SpeechSegmentSpec {
  speakerId: string;
  text: string;
  startSec?: number;
  endSec?: number;
}

export interface WorldDslCutaway {
  id: string;
  sceneId: number;
  startRatio: number;
  endRatio: number;
  prompt: string;
  caption?: string;
  resolvedImageUrl?: string;
}

export interface CharPartShapePrimitive {
  type: 'path' | 'circle' | 'ellipse' | 'rect' | 'polygon' | 'line';
  d?: string;
  x?: number;
  y?: number;
  r?: number;
  rx?: number;
  ry?: number;
  w?: number;
  h?: number;
  x1?: number;
  y1?: number;
  x2?: number;
  y2?: number;
  points?: Array<[number, number]>;
  fill?: string;
  stroke?: string;
  lineWidth?: number;
  layer?: 'back' | 'front';
}

export interface CharPartSpec {
  id: string;
  slot: 'hair' | 'hat' | 'facial_hair' | 'outfit' | 'held_item' | 'species';
  name?: string;
  tags: string[];
  shapes: CharPartShapePrimitive[];
  createdAt?: string;
}

export type SetKitKind =
  | 'indoor_enclosed'
  | 'outdoor_street'
  | 'outdoor_plaza'
  | 'outdoor_nature'
  | 'studio_cyclorama';

export type SetWallMaterial =
  | 'brick'
  | 'wood_panel'
  | 'concrete'
  | 'glass_curtain'
  | 'stone'
  | 'steel_panel'
  | 'plaster';

export type SetCeilingType =
  | 'coffered'
  | 'beams'
  | 'glass_skylight'
  | 'industrial_pipes'
  | 'neon_grid'
  | 'flat';

export type SetFixtureType =
  | 'pendant_edison'
  | 'led_tube'
  | 'chandelier'
  | 'neon_strip'
  | 'spotlight_track'
  | 'street_lamps'
  | 'lanterns';

export type SetFloorMaterial =
  | 'asphalt'
  | 'pavement'
  | 'brick'
  | 'wood'
  | 'turf'
  | 'metal'
  | 'tile'
  | 'cobblestone'
  | 'marble';

export type SetDressingZone =
  | 'back_wall'
  | 'left_wall'
  | 'right_wall'
  | 'left_sidewalk'
  | 'right_sidewalk'
  | 'hero_perimeter'
  | 'ceiling';

export interface SetKitMuralSlot {
  id: string;
  label: string;
  position: [number, number, number];
  size: [number, number];
  rotYDeg?: number;
  frameColor?: string;
  defaultTitle?: string;
  defaultSubtitle?: string;
  bgColor?: string;
  textColor?: string;
  emissive?: boolean;
}

export interface SetKitDressingItem {
  id: string;
  query: string;
  zone: SetDressingZone;
  offset: [number, number, number];
  scale?: number;
  rotYDeg?: number;
  color?: string;
  resolvedGlbUrl?: string;
  resolvedAssetId?: string;
  resolvedBounds?: [number, number, number];
}

export interface SetKitBlueprint {
  id: string;
  name: string;
  kind: SetKitKind;
  source: 'builtin' | 'ai_generated';
  tags: string[];
  description: string;
  defaultMood: string;
  roomBounds?: {
    halfWidth: number;
    height: number;
    minZ: number;
    maxZ: number;
  };
  architecture: {
    wallMaterial: SetWallMaterial;
    wallColor: string;
    accentColor: string;
    trimColor?: string;
    wainscoting?: boolean;
    ceilingType: SetCeilingType;
    windows?: {
      count: number;
      style: 'arched' | 'rectangular' | 'floor_to_ceiling' | 'porthole';
      glowColor?: string;
      godRays?: boolean;
    };
    lightingFixtures: {
      type: SetFixtureType;
      color: string;
      intensity?: number;
      count?: number;
    };
    floor: {
      material: SetFloorMaterial;
      color?: string;
      roughness?: number;
      reflectivity?: number;
      roadMarkings?: boolean;
    };
    muralSlots: SetKitMuralSlot[];
  };
  perimeterDressing: SetKitDressingItem[];
  skyAndHorizon: {
    backdropStyle:
      | 'london_city'
      | 'alpine_valley'
      | 'suburban_town'
      | 'industrial_airfield'
      | 'coastal_cliff'
      | 'night_megacity'
      | 'indoor'
      | 'none';
    clouds?: boolean;
    particles?: string;
    aiPanoramaPrompt?: string;
    useGroundedSkybox?: boolean;
    resolvedPanoramaUrl?: string;
  };
  createdAt?: string;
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

export type CharacterHeadShape =
  | 'round_classic'
  | 'bean_tall'
  | 'square_jaw'
  | 'pear_chubby'
  | 'asymmetric_meme';

export type CharacterEyeStyle =
  | 'dot_classic'
  | 'heavy_lid_smug'
  | 'wide_curious'
  | 'sharp_focused'
  | 'tired_deadpan'
  | 'expressive_oval';

export type CharacterBrowStyle =
  | 'normal'
  | 'asymmetric_meme'
  | 'thick_stern'
  | 'arched_curious'
  | 'flat_deadpan';

export type CameraShotSize =
  | 'ECU_PROP'
  | 'SINGLE_CU'
  | 'TRUE_OTS'
  | 'LOW_HERO'
  | 'WIDE_DIORAMA';

export interface DirectorBoardSceneRow {
  sceneId: number;
  stageId: string;
  beat: string;
  narration: string;
  heroPropId?: string;
  heroPropSource?: string;
  heroPropOrigin?: 'GLB' | 'GADGET' | 'CUTOUT' | 'AUTO_PROMOTED_CUTOUT' | 'VAULT' | 'CUSTOM' | 'NONE';
  visibleProps: Array<{
    id: string;
    origin: 'GLB' | 'GADGET' | 'CUTOUT' | 'AUTO_PROMOTED_CUTOUT' | 'VAULT' | 'CUSTOM';
    label: string;
  }>;
  cut1: { preset: string; shotSize: CameraShotSize; distance: number };
  cut2?: { preset: string; shotSize: CameraShotSize; distance: number; atRatio: number };
  shotSizeContrast: string;
  actors: string[];
  warnings: string[];
}

export interface DirectorProposalBoard {
  version: '5.5';
  title: string;
  lookBrief?: string;
  characterStyle: CharacterStyleMode;
  castSummary: Array<{
    id: string;
    name: string;
    species: string;
    headShape?: string;
    eyeStyle?: string;
    outfit: string;
    hairStyle: string;
    color: string;
    customParts: string[];
  }>;
  autoPromotedProps: Array<{ id: string; originalQuery: string; stageId: string }>;
  warnings: string[];
  scenes: DirectorBoardSceneRow[];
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
  characterStyle?: CharacterStyleMode;
  artStyle?: string;
  /** Storytelling visual style ID (S0, A1..A9, B1..B9) */
  storyStyle?: StoryStyleId;
  /** Independent narrative structure mode */
  storyMode?: StoryModeId;
  /** Optional Pinned Channel Host Vault ID (for B5 Avatar Explainer / A2 Modern Pop) */
  hostVaultId?: string;
  /** Era, setting, palette & silhouette direction (`LOOK_BRIEF|...`) */
  lookBrief?: string;
}

export interface WorldDslStage {
  id: string;
  mood: string;
  backdrop: 'london_city' | 'alpine_valley' | 'suburban_town' | 'industrial_airfield' | 'coastal_cliff' | 'indoor' | 'none';
  groundMaterial: SetFloorMaterial;
  groundColor?: string;
  particles?: string;
  /** Cinema v4 Architectural Set Kit reference: `cafe_interior` or `new:mars_dome` */
  setKit?: string;
  /** Optional custom AI painted mural/storefront prompt for this stage's primary muralSlot */
  muralPrompt?: string;
  muralTitle?: string;
  /** Optional custom AI 360/180 sky/backdrop panorama prompt */
  skyPrompt?: string;
  /** Optional Split-Screen Comparison Panel (A vs B) */
  splitCompare?: {
    leftTitle: string;
    rightTitle: string;
    leftSubtitle?: string;
    rightSubtitle?: string;
    leftColor?: string;
    rightColor?: string;
  };
}

export interface WorldDslCastMember {
  id: string;
  name: string;
  bodyType: 'tall' | 'chubby' | 'slim' | 'short' | 'normal';
  outfit: string;
  hairStyle: string;
  hairColor?: string;
  hat?: string;
  facialHair?: string;
  heldItem?: string;
  color: string;
  voice?: string;
  accessory?: string;
  /** Cinema v4/v5: non-human species support, AI 2.5D visual prompt & Self-Growing Vault ref */
  species?: CastSpecies;
  /** Cinema v5.5: expressive face & silhouette DNA for vector_pro (B6+ quality) */
  headShape?: CharacterHeadShape;
  eyeStyle?: CharacterEyeStyle;
  browStyle?: CharacterBrowStyle;
  inkStyle?: 'clean' | 'bold_meme';
  visualEn?: string;
  characterStyle?: CharacterStyleMode;
  /** Explicit vault reuse (`vault:<id>`) or new vault asset (`new:<id>`) */
  assetRef?: string;
  tags?: string[];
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
  /** Explicit size hint (`size=small|medium|large`) from DSL */
  sizeHint?: 'small' | 'medium' | 'large';
  /** Auto-classified 4-group physical category */
  propClass?: PropPhysicalClass;
  /** Computed real-world target height in meters for 2.5D cutouts */
  targetHeight?: number;
  /** True when an ENVIRONMENT cutout is flattened into a horizontal ground decal (`y = 0.02`) */
  groundDecal?: boolean;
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
  /** Optional end-of-scene destination for actor MOVE(from->to) blocking */
  moveTo?: SpatialPlacementSpec;
  facing: 'front' | 'left' | 'right' | 'back';
  pose: 'idle' | 'talk' | 'point' | 'walk' | 'shock' | 'laugh' | 'think';
  moveEndPose?: 'idle' | 'talk' | 'point' | 'walk' | 'shock' | 'laugh' | 'think';
  emote?: 'none' | 'exclaim' | 'question' | 'sweat' | 'bulb' | 'anger' | 'heart' | 'spark';
}

export interface WorldDslCallout {
  sceneId: number;
  text: string;
  subtitle?: string;
  style?: 'alert' | 'info' | 'success' | 'gold' | 'neon';
  targetId?: string;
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
  /** Multi-speaker segments inside a single scene (narrator vs direct cast dialogue) */
  speechSegments?: SpeechSegmentSpec[];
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
  callouts: WorldDslCallout[];
  cutaways: WorldDslCutaway[];
  newSetKits: Array<Partial<SetKitBlueprint> & { id: string }>;
  newCharParts: CharPartSpec[];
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

export interface ThreeDAssetSlot {
  slotKey: string;
  slotType: 'cast' | 'cutout' | 'mural' | 'panorama' | 'cutaway' | 'state_plate';
  refId: string;
  stageId?: string;
  label: string;
  prompt: string;
  relPath: string;
  status: 'pending' | 'painted' | 'procedural_fallback' | 'failed';
  paperCutOutline?: boolean;
  alphaOk?: boolean;
  alphaError?: string;
  rigMetaPath?: string;
  vaultId?: string;
  vaultSource?: 'reused' | 'suggested' | 'new';
  vaultScore?: number;
  saveToVault?: boolean;
  tags?: string[];
  meta?: Record<string, unknown>;
}

export interface CompiledWorldPlan {
  version: '3.0-declarative' | '4.0-declarative';
  worldId: string;
  aspectRatio: '9:16' | '16:9';
  characterStyle: CharacterStyleMode;
  artStyle?: string;
  storyStyle?: StoryStyleId;
  storyMode?: StoryModeId;
  hostVaultId?: string;
  styleConfig?: StoryStyleStageConfig;
  captionStyle?: StoryStyleCaptionConfig;
  stages: Array<
    WorldDslStage & {
      resolvedSetKitId?: string;
      resolvedMuralUrl?: string;
      resolvedPanoramaUrl?: string;
    }
  >;
  setKits: Record<string, SetKitBlueprint>;
  props: Array<
    WorldDslProp & {
      resolvedGlbUrl?: string;
      resolvedAssetId?: string;
      resolvedGadget?: string;
      resolvedCutoutUrl?: string;
      autoPromotedFrom?: string;
      transform: ResolvedObjectTransform;
      laneInstances?: Array<{ x: number; y: number; z: number; rotY: number; phase: number }>;
    }
  >;
  crowds: Array<
    WorldDslCrowd & {
      instances: Array<{ x: number; y: number; z: number; rotY: number; outfit: string; color: string; hairStyle: string }>;
    }
  >;
  callouts: Array<
    WorldDslCallout & {
      position: [number, number, number];
    }
  >;
  cutaways?: WorldDslCutaway[];
  sceneActorTransforms: Record<number, Array<{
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
  }>>;
  cameraPlans: Record<string, {
    cuts: Array<{
      atRatio: number;
      preset: string;
      shotSize?: CameraShotSize;
      params: Record<string, unknown>;
    }>;
  }>;
  assetSlots: ThreeDAssetSlot[];
  customCharParts?: Record<string, CharPartSpec>;
  customProps: Array<{ id: string; modulePath: string }>;
  directorBoard?: DirectorProposalBoard;
  solverReport: {
    totalObjects: number;
    overlapCount: number;
    ungroundedCount: number;
    frustumClampedActors: number;
    occlusionAdjustedCams?: number;
    roomClampedCams?: number;
    autoPromotedCutouts?: number;
  };
}
