import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { AiExecutionMode } from './types.js';

const ROOT = resolve('.');

export interface EngineContractSpec {
  id: string;
  version: string;
  displayName: string;
  /** Short markdown quick-reference injected into ALL AI modes (Antigravity, Hybrid, Gemini Web, future backends). */
  quickRefPath?: string;
  /** Ordered list of reference files to attach in Enhanced / external-LLM modes (first existing world is selected). */
  supportFiles?: string[];
  preferredReferenceWorlds?: string[];
  worldsDir?: string;
  /** Default execution target when `aiExecutionMode === 'hybrid'`. */
  hybridTarget: 'antigravity' | 'gemini_web';
  /** Short rules injected into BOTH Antigravity & external-LLM prompts so all modes stay 100% aligned. */
  promptRules: string[];
  /** Explicit module contract when the LLM generates code for this engine (e.g. worlds/*.js). */
  codeContractLines?: string[];
  /** Visual QA checklist enforced by BOTH Blind Self-QA (Gemini Web) and director-qa (Antigravity). */
  visionQaChecklist: string[];
}

export interface ExecutionRoute {
  mode: AiExecutionMode;
  engineId: string;
  /** Resolved executor backend ('antigravity' | 'gemini_web', extensible for future backends like 'claude_code' | 'local_mlx'). */
  backend: 'antigravity' | 'gemini_web';
  reason: string;
}

const BUILTIN_ENGINE_CONTRACTS: Record<string, EngineContractSpec> = {
  'threejs-2d3d': {
    id: 'threejs-2d3d',
    version: '2.0-cinema',
    displayName: 'Hoạt hình 2D trong cảnh 3D (Cinema Engine v2)',
    quickRefPath: 'engines/threejs-2d3d/CINEMA_V2_QUICKREF.md',
    supportFiles: [
      'engines/threejs-2d3d/CINEMA_V2_QUICKREF.md',
      'engines/threejs-2d3d/prefabs.js',
    ],
    worldsDir: 'engines/threejs-2d3d/worlds',
    preferredReferenceWorlds: ['solar_death_ray.js', 'dimple_golf_lab.js', 'rat_bounty_town.js'],
    hybridTarget: 'antigravity',
    promptRules: [
      'THREE.JS CINEMA ENGINE V2.1 (MANDATORY): Follow engines/threejs-2d3d/CINEMA_V2_QUICKREF.md and .agents/skills/cinematography-director/SKILL.md.',
      'Use PBR materials (MeshStandardMaterial / MeshPhysicalMaterial + /pbr_textures.js + RoundedBoxGeometry via addOutlinedBox) — NEVER MeshLambertMaterial or 1px black EdgesGeometry box wireframes.',
      'Use cinemaContext.lightingRig.applyMood(...) (8 MOOD_PRESETS + Physical Sky + 2048px soft shadows), enableShadowsRecursive(root), and createLandscapeBackdrop(...) for outdoor horizons.',
      'CONTENT-DRIVEN CINEMATOGRAPHY: Choose the camera archetype from /camera_director.js (18 SHOT_PRESETS + logDolly) that fits each beat\'s story function (far_to_macro_dive for mechanism/cause, macro_to_landscape_reveal for mystery hook/grand payoff, diorama_tilt_shift for crowds, ots_dialogue/crash_zoom_punch for comedy, low_angle_hero/vertical_crane for giant scale, beam_fly_through for rays/motion, dolly_zoom_vertigo for twists). Keep Steadicam smoothness (default handheld: 0, rollDeg: 0, calm sineInOut drifts; reserve impacts[] shake ONLY for real physical collisions/explosions — NEVER on dialogue or calm shots); use macro_insert/prop_focus when narration focuses on an object rather than people.',
      'Tag solid colliders with userData.qaKind = "furniture" | "vehicle" | "prop" | "building" and keep all actors grounded (y >= 0) within 9:16 safe bounds during hero_framing cuts.',
    ],
    codeContractLines: [
      'CONTRACT (CINEMA V2.1): Export "export function createWorld(scene, keyLight, cinemaContext = null)" returning { update(t, activeScene, p, liveActors), applyCamera(camType, p, t, camera, activePipeline) } (return applyDirectedCamera(...) telemetry so QA knows shotIntent!).',
      'IMPORTS: Use root-relative browser ESM imports ONLY ("three", "three/addons/geometries/RoundedBoxGeometry.js", "/camera_director.js", "/lighting_rig.js", "/landscape_backdrop.js", "/pbr_textures.js", "/prefabs.js", "/props.js", "/characters.js") — NEVER "../prefabs.js".',
      'LIGHTING & HORIZON: Call lightingRig?.applyMood(moodName, nextMood, blend, pipeline) inside update(), call enableShadowsRecursive(root), add createLandscapeBackdrop(...) on outdoor worlds so pullbacks never show void edges, and use HDR emissiveIntensity (2.0..3.4, toneMapped: false) ONLY on true light sources.',
      'CONTENT-AWARE CAMERA: Define WORLD_CAMERA_PLANS choosing diverse presets/cuts from /camera_director.js matched to each beat\'s content (including logarithmic far_to_macro_dive / macro_to_landscape_reveal where justified by the story, NOT forced everywhere) and return applyDirectedCamera(plan, p, t, camera, activePipeline).',
    ],
    visionQaChecklist: [
      'Floating/sinking feet (y < 0), actors clipping into furniture/vehicles, or poles/trees blocking hero faces (note: macro_insert / prop_focus / landscape_reveal shots intentionally center objects or skyline without forcing actors into frame)',
      'Crowd/quantity parity (6–10+ figures when narration describes a crowd) and object/damage continuity across shots',
      'Content-matched cinematography & scale variety: reject monotonous identical front-facing stage angles across consecutive shots; verify camera scale/angle matches beat intent',
      'Cinema lighting & contrast: ensure visible directional shadows, balanced exposure (no washed-out white sky haze), PBR depth, 180m horizon continuity on pullbacks, and clean legibility',
    ],
  },
  'hyperframes-remotion': {
    id: 'hyperframes-remotion',
    version: '1.0',
    displayName: 'Đồ họa chuyển động & Số liệu',
    hybridTarget: 'gemini_web',
    promptRules: [
      'MOTION GRAPHICS ENGINE: Use the 8 built-in templates (hook_stat, bar_chart, line_chart, comparison_split, timeline_steps, news_card, pie_donut, takeaway_cta) + 5 themes (editorial_dark, clean_finance, cyber_terminal, newsroom_crimson, emerald_wealth).',
      'All custom motion animations must be pure deterministic functions of (t, p) — no CSS @keyframes or transitions.',
    ],
    visionQaChecklist: [
      'No empty stage frames, text overflow, or elements clipped outside 9:16 safe bounds',
      'No overlap between subtitles and key chart numbers/labels',
      'High contrast visual hierarchy readable in 1 second with sound muted',
    ],
  },
  'ai-video': {
    id: 'ai-video',
    version: '1.1',
    displayName: 'Video AI điện ảnh (Google Flow / Veo 3.1 / Kling)',
    hybridTarget: 'gemini_web',
    promptRules: [
      'AI VIDEO CONTINUITY: Always define 1–3 master anchors in ai.anchors + a unified ai.worldContext, and assign continuityMode ("ingredients" | "chain_last_frame" | "first_last_frame") on every shot so characters/locations never drift.',
      'CONTENT-DRIVEN CINEMATOGRAPHY (.agents/skills/cinematography-director/SKILL.md): Write crisp cinematic English aiShot.prompt + aiShot.camera choosing scale transitions & optics that fit each beat (far-to-macro aerial dives for cause/mechanism, macro-to-landscape pullbacks for mystery/payoff, tilt-shift diorama for crowds, OTS/crash-zoom for dialogue, vertigo dolly-zoom for twists — never repeat the same camera style consecutively) with zero on-screen text instructions.',
    ],
    visionQaChecklist: [
      'Visual continuity of hero character, outfit, lighting, and environment across shots',
      'Dynamic camera movement matching each narration beat',
      'No garbled AI text artifacts or broken anatomy',
    ],
  },
};

const CUSTOM_CONTRACTS: Record<string, EngineContractSpec> = {};

/**
 * Allows future plugins, formats, or custom engines to register their contract once
 * so ALL execution modes (Antigravity, Hybrid, Gemini Web, future backends) inherit it automatically.
 */
export function registerEngineContract(spec: EngineContractSpec): void {
  CUSTOM_CONTRACTS[spec.id] = spec;
}

export function listEngineContracts(): EngineContractSpec[] {
  return Object.values({ ...BUILTIN_ENGINE_CONTRACTS, ...CUSTOM_CONTRACTS });
}

export function getEngineContract(engineId: string): EngineContractSpec {
  return (
    CUSTOM_CONTRACTS[engineId] ??
    BUILTIN_ENGINE_CONTRACTS[engineId] ?? {
      id: engineId,
      version: '1.0',
      displayName: engineId,
      hybridTarget: 'antigravity',
      promptRules: [`CUSTOM ENGINE "${engineId}": Follow its workspace engine contract and pass --stills-only QA.`],
      visionQaChecklist: [
        'Clean 9:16 framing with zero clipped subjects or subtitle overlaps',
        'Visual variety, clear lighting contrast, and 1-second narrative clarity',
      ],
    }
  );
}

/**
 * Single routing resolver for ALL AI execution modes (extensible for future backends).
 */
export function resolveExecutionRoute(mode: AiExecutionMode, engineId: string): ExecutionRoute {
  if (mode === 'gemini_web') {
    return {
      mode,
      engineId,
      backend: 'gemini_web',
      reason: `Gemini Web mode executes "${engineId}" directly via Gemini Web (0 AGY tokens).`,
    };
  }
  if (mode === 'hybrid') {
    const contract = getEngineContract(engineId);
    const backend = contract.hybridTarget;
    return {
      mode,
      engineId,
      backend,
      reason:
        backend === 'antigravity'
          ? `Hybrid mode routes "${engineId}" (${contract.version}) to Antigravity for high-precision code/3D builds.`
          : `Hybrid mode routes "${engineId}" to Gemini Web to save Antigravity tokens.`,
    };
  }
  return {
    mode,
    engineId,
    backend: 'antigravity',
    reason: `Antigravity mode executes "${engineId}" via local multi-agent studio pipeline.`,
  };
}

function readSafe(absPath: string, maxChars: number): string {
  if (!existsSync(absPath)) return '';
  const txt = readFileSync(absPath, 'utf8');
  return txt.length > maxChars ? txt.slice(0, maxChars) : txt;
}

export function readEngineQuickRef(engineId: string, maxChars = 6500): string {
  const contract = getEngineContract(engineId);
  if (!contract.quickRefPath) return '';
  return readSafe(resolve(ROOT, contract.quickRefPath), maxChars);
}

export function resolveEngineReferenceWorld(engineId: string): string | null {
  const contract = getEngineContract(engineId);
  if (!contract.worldsDir) return null;
  const dirAbs = resolve(ROOT, contract.worldsDir);
  if (!existsSync(dirAbs)) return null;
  for (const name of contract.preferredReferenceWorlds ?? []) {
    const candidate = join(dirAbs, name);
    if (existsSync(candidate)) return candidate;
  }
  const first = readdirSync(dirAbs).filter((f) => f.endsWith('.js')).sort()[0];
  return first ? join(dirAbs, first) : null;
}

export function resolveEngineAttachmentFiles(engineId: string): string[] {
  const contract = getEngineContract(engineId);
  const files: string[] = [];
  for (const rel of contract.supportFiles ?? []) {
    const abs = resolve(ROOT, rel);
    if (existsSync(abs)) files.push(abs);
  }
  const refWorld = resolveEngineReferenceWorld(engineId);
  if (refWorld && !files.includes(refWorld)) files.push(refWorld);
  return files;
}

/**
 * Concise addendum appended to Antigravity prompts (`buildPrompt`) so Antigravity & Gemini Web
 * never drift out of sync when an engine is upgraded or added.
 */
export function buildAntigravityEngineAddendum(engineId: string): string {
  const contract = getEngineContract(engineId);
  const refHint = contract.quickRefPath ? ` Đọc chuẩn mới nhất tại ${contract.quickRefPath}.` : '';
  return ` [${contract.displayName} v${contract.version}]${refHint}`;
}
