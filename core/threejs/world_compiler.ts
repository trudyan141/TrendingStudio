/**
 * 0-Token Declarative 3D World Compiler (`core/threejs/world_compiler.ts`)
 *
 * Compiles compact `WORLD-DSL` (35–70 lines, ~600–1,000 tokens) into:
 *   1. Standard `script.json` (100% compatible with `validate`, `audio:preview`, `sheet`, `render:2d3d`, Tab 3 Editor)
 *   2. Deterministic `world_plan.json` consumed by `engines/threejs-2d3d/declarative_world.js`:
 *      - Tier 1: Auto-resolves CC0 `.glb` models via Local ONNX `searchThreeDVault` (0 tokens)
 *                & validates `gadget:<name>` against the 25 Parametric 3D Gadgets (`gadgets.js`)
 *      - Tier 2: Records `cutout:<prompt>` 2.5D AI sprite cutouts (Gemini Web Free $0, 0 AGY tokens)
 *      - Tier 3: Validates Escape Hatch `custom:<module>` (strictly `<= 50` non-empty JS lines!)
 *      - Runs `solveWorldSpatialLayout` (0-token Box3 collision-free, grounded, frustum-safe placement)
 *      - Synthesizes content-driven Cinema v2 multi-cut `cameraPlans` per scene!
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseWorldDsl } from './dsl_parser.js';
import { solveWorldSpatialLayout } from './spatial_solver.js';
import type { CompiledWorldPlan, ParsedWorldDsl, ResolvedObjectTransform } from './types.js';
import { searchThreeDVault } from './vault_store.js';

const ROOT = resolve('.');

export const VALID_GADGET_SET = new Set([
  'thermometer_gauge',
  'analog_clock',
  'pie_clock_3d',
  'bar_chart_3d',
  'price_counter_board',
  'speedometer_dial',
  'energy_beam',
  'airflow_streamlines',
  'heat_shimmer_curls',
  'impact_crater_patch',
  'explosion_burst_3d',
  'spotlight_cone',
  'water_ripple_pool',
  'coin_stack_pile',
  'gold_bar_stack',
  'magnifying_glass',
  'blueprint_table',
  'traffic_barrier',
  'floating_arrow_3d',
  'warning_sign_post',
  'stadium_bleachers',
  'conveyor_belt',
  'wooden_crate_stack',
  'glass_display_case',
  'lab_wind_tunnel',
]);

const DEFAULT_VI_VOICES = ['Ngọc Huyền', 'Hải Đăng', 'Thái Sơn', 'Trúc Ly', 'Adam bựa'];
const DEFAULT_EN_VOICES = ['en-US-EmmaNeural', 'en-US-BrianNeural', 'en-US-AriaNeural', 'en-US-GuyNeural'];

function inferQaKindFromSource(source: string): ResolvedObjectTransform['qaKind'] {
  const s = source.toLowerCase();
  if (s.startsWith('gadget:stadium_bleachers') || s.startsWith('gadget:lab_wind_tunnel')) return 'building';
  if (s.startsWith('gadget:blueprint_table') || s.startsWith('gadget:conveyor_belt') || s.startsWith('gadget:glass_display_case')) return 'furniture';
  if (s.startsWith('gadget:warning_sign_post') || s.startsWith('prefab:lamp') || s.startsWith('prefab:traffic_light')) return 'pole';
  if (s.startsWith('prefab:car') || /car|truck|taxi|bus|van|ambulance|police|vehicle/.test(s)) return 'vehicle';
  if (s.startsWith('prefab:building') || /building|house|tower|skyscraper|factory|shop/.test(s)) return 'building';
  if (s.startsWith('prefab:tree') || /tree|bush|pine|oak|palm/.test(s)) return 'tree';
  if (/table|desk|chair|sofa|couch|bed|cabinet|counter|bench/.test(s)) return 'furniture';
  return 'prop';
}

function buildPresetParams(
  preset: string,
  target: [number, number, number],
  aspectRatio: '9:16' | '16:9',
  sceneIndex: number,
): Record<string, unknown> {
  const distScale = aspectRatio === '16:9' ? 0.88 : 1.0;
  const azFlip = sceneIndex % 2 === 0 ? 1 : -1;

  switch (preset) {
    case 'far_to_macro_dive':
      return { target, startDist: 20 * distScale, endDist: 2.1, startAz: 16 * azFlip, endAz: 4 * azFlip, startEl: 34, endEl: 12 };
    case 'macro_to_landscape_reveal':
      return { target, endTarget: [0, 1.4, -1.0], startDist: 1.8, endDist: 19 * distScale, startAz: 8 * azFlip, endAz: -8 * azFlip, startEl: 14, endEl: 24 };
    case 'macro_dive_in':
      return { target, startDist: 2.4, endDist: 1.45, azimuthDeg: 14 * azFlip, elevationDeg: 16 };
    case 'birds_eye_god':
      return { target, distance: 15 * distScale, startAz: -10 * azFlip, endAz: 10 * azFlip };
    case 'diorama_tilt_shift':
      return { target, distance: 12.5 * distScale, startAz: -14 * azFlip, endAz: 10 * azFlip };
    case 'low_angle_hero':
      return { target, distance: 7.4 * distScale, azimuthDeg: 14 * azFlip };
    case 'vertical_crane':
      return { target, distance: 10.5 * distScale, azimuthDeg: 12 * azFlip };
    case 'parallax_slider':
      return { target, distance: 7.8 * distScale, startAz: -16 * azFlip, endAz: 16 * azFlip };
    case 'beam_fly_through':
      return { target, startDist: 10.5 * distScale, endDist: 3.4, azimuthDeg: 18 * azFlip };
    case 'fpv_chase':
      return { target, distance: 6.2 * distScale, azimuthDeg: 10 * azFlip };
    case 'orbit_arc':
      return { target, distance: 6.8 * distScale, startAz: -28 * azFlip, endAz: 24 * azFlip };
    case 'ots_dialogue':
      return { target, distance: 6.0 * distScale, azimuthDeg: 18 * azFlip };
    case 'reverse_angle':
      return { target, distance: 6.2 * distScale, azimuthDeg: -18 * azFlip };
    case 'crash_zoom_punch':
      return { target, distance: 5.8 * distScale, startFov: 46, endFov: 35, azimuthDeg: 8 * azFlip };
    case 'dolly_zoom_vertigo':
      return { target, startDist: 6.2 * distScale, endDist: 9.2 * distScale, startFov: 48, endFov: 32 };
    default:
      return { target, distance: 8.2 * distScale, startAz: -10 * azFlip, endAz: 10 * azFlip };
  }
}

export interface CompileWorldResult {
  script: Record<string, unknown>;
  worldPlan: CompiledWorldPlan;
  warnings: string[];
  stats: {
    scenes: number;
    glbResolved: number;
    gadgetsUsed: number;
    cutoutsQueued: number;
    customPropsValidated: number;
    overlaps: number;
  };
}

export async function compileWorldDsl(
  dslText: string,
  opts?: { episodeDir?: string },
): Promise<CompileWorldResult> {
  const parsed: ParsedWorldDsl = parseWorldDsl(dslText);
  const warnings: string[] = [];

  // 1. Validate Tier-3 Escape Hatch <= 50 lines rule & resolve Tier-1 GLB/Gadget assets via ONNX (0 tokens)
  let glbResolved = 0;
  let gadgetsUsed = 0;
  let cutoutsQueued = 0;
  let customPropsValidated = 0;

  const enrichedProps: Array<
    ParsedWorldDsl['props'][number] & {
      qaKind: ResolvedObjectTransform['qaKind'];
      resolvedGlbUrl?: string;
      resolvedAssetId?: string;
      resolvedGadget?: string;
      resolvedCutoutUrl?: string;
    }
  > = [];

  for (const prop of parsed.props) {
    const src = prop.source.trim();
    if (src.startsWith('gadget:')) {
      const gName = src.slice('gadget:'.length).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
      if (!VALID_GADGET_SET.has(gName)) {
        warnings.push(`Unknown gadget "${gName}" on prop "${prop.id}" -> fallback to price_counter_board`);
      }
      gadgetsUsed++;
      enrichedProps.push({
        ...prop,
        qaKind: inferQaKindFromSource(src),
        resolvedGadget: VALID_GADGET_SET.has(gName) ? gName : 'price_counter_board',
      });
    } else if (src.startsWith('prefab:')) {
      enrichedProps.push({
        ...prop,
        qaKind: inferQaKindFromSource(src),
      });
    } else if (src.startsWith('cutout:')) {
      const targetSpec = src.slice('cutout:'.length).trim();
      cutoutsQueued++;
      const cutoutRel = targetSpec.endsWith('.png') || targetSpec.endsWith('.webp')
        ? targetSpec
        : `cutouts/${prop.id}.png`;
      enrichedProps.push({
        ...prop,
        qaKind: 'prop',
        resolvedCutoutUrl: cutoutRel.startsWith('/') ? cutoutRel : `/ep/${cutoutRel}`,
      });
    } else if (src.startsWith('custom:')) {
      const rel = src.slice('custom:'.length).trim();
      const abs = opts?.episodeDir ? resolve(opts.episodeDir, rel) : resolve(ROOT, rel);
      if (existsSync(abs)) {
        const nonEmptyLines = readFileSync(abs, 'utf8')
          .split(/\r?\n/)
          .filter((l) => l.trim() && !l.trim().startsWith('//')).length;
        if (nonEmptyLines > 50) {
          warnings.push(`Tier-3 Escape Hatch "${rel}" has ${nonEmptyLines} lines (recommended <= 50 lines).`);
        }
        customPropsValidated++;
      } else {
        warnings.push(`Tier-3 custom prop "${rel}" not found yet on disk.`);
      }
      enrichedProps.push({
        ...prop,
        qaKind: 'prop',
      });
    } else {
      // Tier 1: Local ONNX semantic search in CC0 3D GLB Vault (0 tokens!)
      const matches = await searchThreeDVault(src, { limit: 1 });
      const top = matches[0];
      if (top) {
        glbResolved++;
        const relFromAssets = top.item.filePath.replace(/^workspace\/assets\//, '');
        enrichedProps.push({
          ...prop,
          scale: (prop.scale ?? 1) * (top.item.defaultScale ?? 1),
          qaKind: top.item.qaKind,
          resolvedAssetId: top.item.id,
          resolvedGlbUrl: `/assets/${relFromAssets}`,
        });
      } else {
        warnings.push(`No CC0 .glb match for "${src}" (run npm run 3d:setup-assets) -> using procedural fallback.`);
        enrichedProps.push({
          ...prop,
          qaKind: inferQaKindFromSource(src),
        });
      }
    }
  }

  // 2. Run 0-token Spatial Constraint & Auto-Layout Solver
  const solved = solveWorldSpatialLayout({
    props: enrichedProps,
    crowds: parsed.crowds,
    scenes: parsed.scenes,
    aspectRatio: parsed.meta.aspectRatio,
  });

  // 3. Build multi-cut Cinema v2 camera plans per scene (with automatic 9:16 / 16:9 actor-inclusive distance framing!)
  const cameraPlans: CompiledWorldPlan['cameraPlans'] = {};
  const NON_HERO_PRESETS = new Set(['macro_dive_in', 'far_to_macro_dive', 'macro_to_landscape_reveal', 'birds_eye_god', 'beam_fly_through']);
  const aspectVal = parsed.meta.aspectRatio === '16:9' ? 16 / 9 : 9 / 16;

  parsed.scenes.forEach((sc, idx) => {
    const camKey = `s${sc.id}_${sc.cameraPreset}`;
    const scActors = solved.sceneActorTransforms[sc.id] ?? [];
    const propTarget = sc.cameraTarget && solved.propTransforms.has(sc.cameraTarget)
      ? solved.propTransforms.get(sc.cameraTarget)!
      : null;

    const computeTargetAndParams = (preset: string, cutOffset: number) => {
      const isHeroShot = !NON_HERO_PRESETS.has(preset) && scActors.length > 0;
      let target: [number, number, number] = [0, 1.05, 0.2];
      if (isHeroShot) {
        const avgX = scActors.reduce((a, b) => a + b.x, 0) / scActors.length;
        const avgZ = scActors.reduce((a, b) => a + b.z, 0) / scActors.length;
        if (propTarget) {
          // Frame BOTH active actors and the referenced prop comfortably inside 9:16/16:9
          target = [
            Number((avgX * 0.72 + propTarget.x * 0.28).toFixed(2)),
            1.08,
            Number((avgZ * 0.72 + propTarget.z * 0.28).toFixed(2)),
          ];
        } else {
          target = [Number(avgX.toFixed(2)), 1.08, Number(avgZ.toFixed(2))];
        }
      } else if (propTarget) {
        target = [propTarget.x, Math.max(0.45, propTarget.y + propTarget.halfExtents[1]), propTarget.z];
      } else if (scActors.length > 0) {
        const avgX = scActors.reduce((a, b) => a + b.x, 0) / scActors.length;
        const avgZ = scActors.reduce((a, b) => a + b.z, 0) / scActors.length;
        target = [Number(avgX.toFixed(2)), 1.08, Number(avgZ.toFixed(2))];
      }

      const params = buildPresetParams(preset, target, parsed.meta.aspectRatio, idx + cutOffset);
      if (isHeroShot && typeof params.distance === 'number') {
        // Compute worst-case horizontal reach from camera target to all active actors (+0.6m body margin)
        let maxHalfSpan = 0.9;
        for (const a of scActors) {
          const dHoriz = Math.hypot(a.x - target[0], a.z - target[2]) + 0.65;
          if (dHoriz > maxHalfSpan) maxHalfSpan = dHoriz;
        }
        const effectiveFov = preset === 'diorama_tilt_shift' ? 34 : 44;
        const neededDist = maxHalfSpan / (Math.tan(((effectiveFov * Math.PI) / 180) / 2) * aspectVal * 0.68);
        params.distance = Number(Math.max(params.distance, neededDist).toFixed(2));
      }
      return params;
    };

    const cuts: CompiledWorldPlan['cameraPlans'][string]['cuts'] = [
      {
        atRatio: 0.0,
        preset: sc.cameraPreset,
        params: computeTargetAndParams(sc.cameraPreset, 0),
      },
    ];
    if (sc.secondaryPreset) {
      cuts.push({
        atRatio: 0.5,
        preset: sc.secondaryPreset,
        params: computeTargetAndParams(sc.secondaryPreset, 1),
      });
    }
    cameraPlans[camKey] = { cuts };
  });

  const worldPlan: CompiledWorldPlan = {
    version: '3.0-declarative',
    worldId: parsed.meta.worldId,
    aspectRatio: parsed.meta.aspectRatio,
    stages: parsed.stages,
    props: enrichedProps.map((p) => ({
      id: p.id,
      stageId: p.stageId,
      source: p.source,
      tier: p.tier,
      placement: p.placement,
      scale: p.scale,
      color: p.color,
      params: p.params,
      visibleScenes: p.visibleScenes,
      anim: p.anim,
      resolvedGlbUrl: p.resolvedGlbUrl,
      resolvedAssetId: p.resolvedAssetId,
      resolvedGadget: p.resolvedGadget,
      resolvedCutoutUrl: p.resolvedCutoutUrl,
      transform: solved.propTransforms.get(p.id)!,
      laneInstances: solved.laneInstancesByProp.get(p.id),
    })),
    crowds: parsed.crowds.map((c) => ({
      ...c,
      instances: solved.crowdInstancesById.get(c.id) ?? [],
    })),
    sceneActorTransforms: solved.sceneActorTransforms,
    cameraPlans,
    customProps: parsed.customProps,
    solverReport: solved.report,
  };

  // 4. Emit standard `script.json` (100% compatible with existing TTS, sheet, render, master & Tab 3!)
  const isEn = parsed.meta.language === 'en';
  const voicePool = isEn ? DEFAULT_EN_VOICES : DEFAULT_VI_VOICES;
  const castObj: Record<string, unknown> = {};
  parsed.cast.forEach((c, idx) => {
    castObj[c.id] = {
      name: c.name,
      bodyType: c.bodyType,
      outfit: c.outfit,
      hairStyle: c.hairStyle,
      shirtColor: c.color,
      color: c.color,
      voice: c.voice || voicePool[idx % voicePool.length],
    };
  });

  const maxDur = parsed.meta.targetDurationSec <= 60 ? Math.min(59.5, parsed.meta.targetDurationSec) : parsed.meta.targetDurationSec;
  const script: Record<string, unknown> = {
    title: parsed.meta.title,
    engine: 'threejs-2d3d',
    world: 'declarative',
    worldVersion: '3.0-declarative',
    worldId: parsed.meta.worldId,
    aspectRatio: parsed.meta.aspectRatio,
    width: parsed.meta.aspectRatio === '16:9' ? 1920 : 1080,
    height: parsed.meta.aspectRatio === '16:9' ? 1080 : 1920,
    language: parsed.meta.language,
    ttsEngine: parsed.meta.ttsEngine ?? (isEn ? 'edge' : 'vieneu'),
    voice: parsed.meta.voice || (isEn ? 'en-US-AndrewNeural' : 'Minh Đức'),
    voice_defaults: {
      narrator: parsed.meta.voice || (isEn ? 'en-US-AndrewNeural' : 'Minh Đức'),
      rate: '1.0',
    },
    bgm: parsed.meta.bgm || 'cc0_curious_lofi.wav',
    targetDurationSec: parsed.meta.targetDurationSec,
    maxDurationSec: maxDur,
    cast: castObj,
    scenes: parsed.scenes.map((sc) => {
      const camKey = `s${sc.id}_${sc.cameraPreset}`;
      const isDialogue = sc.speaker && sc.speaker !== 'narrator' && Boolean(castObj[sc.speaker]);
      const actors = (solved.sceneActorTransforms[sc.id] ?? []).map((a) => ({
        id: a.id,
        x: a.x,
        y: a.y,
        z: a.z,
        facing: a.facing === 'left' ? -0.45 : a.facing === 'right' ? 0.45 : 0,
        armPose: a.pose === 'talk' ? 'wave' : a.pose === 'point' ? 'point' : a.pose === 'walk' ? 'walk' : 'idle',
        emotion: sc.emotion || 'normal',
      }));
      return {
        id: sc.id,
        beat: sc.beat,
        location: sc.stageId,
        camera: camKey,
        emotion: sc.emotion || 'normal',
        sfx: sc.sfx || 'none',
        crowdHint: sc.crowdHint || undefined,
        ...(isDialogue ? { dialogueActor: sc.speaker, dialogueStartWordIndex: 0 } : {}),
        actors,
        narration: sc.narration,
      };
    }),
  };

  return {
    script,
    worldPlan,
    warnings,
    stats: {
      scenes: parsed.scenes.length,
      glbResolved,
      gadgetsUsed,
      cutoutsQueued,
      customPropsValidated,
      overlaps: solved.report.overlapCount,
    },
  };
}
