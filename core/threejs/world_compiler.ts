/**
 * 0-Token Declarative 3D World Compiler v4 (`core/threejs/world_compiler.ts`)
 *
 * Compiles compact `WORLD-DSL` (v3 & v4) into:
 *   1. Standard `script.json` (100% compatible with audio:preview, sheet, render:2d3d, master & Tab 3!)
 *   2. Rich `world_plan.json` (`4.0-declarative`):
 *      - Resolves Full 360° Architectural Set Kits (12 built-in + AI Self-Growing Set Kit Registry!)
 *      - Auto-registers & saves any `set:new:<id>` + `SET_KIT_SPEC` through the Studio Parity Guard
 *      - Resolves 1,172 CC0 `.glb` models with calibrated `realBounds` via Local ONNX (0 tokens)
 *      - Builds Mốc 3 `assetSlots` (AI 2.5D Paper-Cut Hero Cast + Tier-2 Cutouts + AI Murals + Panoramas)
 *      - Synthesizes **Auto Multi-Cut (>=2 cuts/scene)** + **Line-of-Sight Occlusion-Free** +
 *        **Indoor Room-Bounds Clamped** + **Golden-Ratio Hero Framing (28%–52% height)** camera plans
 *        optimized for BOTH `9:16` AND `16:9`!
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { resolveVisualStyleProfile } from '../llm/visual_style_prompts.js';
import {
  DEFAULT_AI25D_ART_DIRECTION,
  DEFAULT_AI25D_CUTOUT_DIRECTION,
  getCharVaultEntry,
  loadAllCustomCharParts,
  sanitizeVaultId,
  saveCharPartToVault,
  searchCharVault,
} from './character_vault.js';
import { parseWorldDsl } from './dsl_parser.js';
import {
  findBestMatchingSetKit,
  findBestMatchingSetKitWithScore,
  getSetKitById,
  registerAndSaveNewSetKit,
  resolveSetKitDressingGlbs,
  sanitizeKitId,
} from './set_kit_store.js';
import { getStoryStyle, normalizeStoryModeId, type StoryModeId, type StoryStyleId } from './story_styles.js';
import { solveWorldSpatialLayout } from './spatial_solver.js';
import type {
  CameraShotSize,
  CharacterBrowStyle,
  CharacterEyeStyle,
  CharacterHeadShape,
  CompiledWorldPlan,
  DirectorBoardSceneRow,
  DirectorProposalBoard,
  ParsedWorldDsl,
  PropPhysicalClass,
  ResolvedObjectTransform,
  SetFloorMaterial,
  SetKitBlueprint,
  SpeechSegmentSpec,
  ThreeDAssetSlot,
  WorldDslCastMember,
  WorldDslCutaway,
} from './types.js';
import { MIN_GLB_CONFIDENCE, searchThreeDVault } from './vault_store.js';

const ROOT = resolve('.');
const DEG2RAD = Math.PI / 180;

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

// Gender-aware character voice pools (narrator uses Minh Đức / en-US-AndrewNeural so cast voices stay distinct!)
const VI_MALE_VOICES = ['Hải Đăng', 'Thái Sơn', 'Adam bựa', 'Quang Sơn', 'Thiền Tâm Đức'];
const VI_FEMALE_VOICES = ['Ngọc Huyền', 'Trúc Ly', 'Thùy Dung', 'Ngọc Trân'];
const EN_MALE_VOICES = ['en-US-BrianNeural', 'en-US-GuyNeural', 'en-GB-RyanNeural'];
const EN_FEMALE_VOICES = ['en-US-EmmaNeural', 'en-US-AriaNeural', 'en-US-AvaNeural', 'en-GB-SoniaNeural'];

/** Species with true native procedural rigs in `engines/threejs-2d3d/characters.js` (`vector_pro`). */
export const VECTOR_PRO_NATIVE_SPECIES = new Set([
  'human',
  'cat',
  'dog',
  'rat',
  'cow',
  'bird',
  'ogre',
  'robot',
]);

/**
 * Infers gender ('male' | 'female') from cast metadata so male characters never receive female voices by round-robin.
 */
export function inferCastGender(c: Pick<WorldDslCastMember, 'id' | 'name' | 'outfit' | 'hairStyle' | 'facialHair' | 'visualEn'>): 'male' | 'female' {
  const hay = `${c.id} ${c.name} ${c.outfit} ${c.hairStyle} ${c.facialHair || ''} ${c.visualEn || ''}`.toLowerCase();
  if (c.facialHair && c.facialHair !== 'none') return 'male';
  if (/\b(dress|twin_tails|ponytail|bob_clip|bun|wavy_long|long_straight)\b/.test(`${c.outfit} ${c.hairStyle}`)) {
    if (!/\b(anh|ông|bác|chú|cậu|thầy|nam|man|boy|father|dad|king|prince|sir|mr)\b/.test(hay)) {
      return 'female';
    }
  }
  if (/(?:^|\s)(chị|cô|bà|mẹ|em gái|nữ|công chúa|hoàng hậu|lady|woman|girl|female|mom|mother|queen|princess|miss|mrs|ms|aunt|sister|nurse|waitress)\b/i.test(hay)) {
    return 'female';
  }
  if (/(?:^|\s)(anh|ông|bác|chú|cậu|thầy|nam|bố|cha|vua|hoàng tử|man|boy|male|dad|father|king|prince|sir|mr|uncle|brother|farmer|driver|boss|ceo|chief|guard)\b/i.test(hay)) {
    return 'male';
  }
  return 'male';
}

/**
 * 4-Class Universal Physical Classification for Props (`LayoutGPT` meter bounds):
 *   1. ENVIRONMENT -> forbidden as vertical 90° cutout; routed to GroundedSkybox / groundMaterial / GROUND_DECAL (y=0.02)
 *   2. HANDHELD    -> 0.45m–0.65m
 *   3. PROP        -> 1.10m–1.55m
 *   4. STRUCTURE   -> 1.85m–2.60m (auto-constrained to mid/background z <= 0.4)
 */
export function classifyPropPhysicalClass(
  source: string,
  propId: string,
  sizeHint?: 'small' | 'medium' | 'large',
  scale = 1,
): { propClass: PropPhysicalClass; targetHeight: number; groundDecal: boolean } {
  const hay = `${propId} ${source}`.toLowerCase();
  const s = Math.max(0.4, Math.min(2.2, Number.isFinite(scale) ? scale : 1));
  const clamp = (v: number, lo: number, hi: number) => Number(Math.max(lo, Math.min(hi, v)).toFixed(2));

  const isSignOrFixture = /\b(sign|signpost|lamp|light|pole|barrier|cone|map|diagram|chart|board|poster)\b/i.test(hay);
  const isEnv =
    !isSignOrFixture &&
    (/\b(dirt\s+path|country\s+path|desert\s+path|forest\s+path|winding\s+.*path|pathway|footpath|trail|dirt\s+road|country\s+road|asphalt\s+road|paved\s+road|highway|crossroad|intersection|cornfield|corn\s+field|rice\s+field|wheat\s+field|flower\s+field|grass\s+field|meadow|river|stream|creek|lake|pond|ocean|landscape|scenery|horizon|skyline|terrain|ground\s+patch|puddle|mud\s+patch)\b/i.test(
      hay,
    ) ||
      (/(?:^|[_-])(road|path|trail|shortcut|street|field|cornfield|river|lake|meadow|landscape|terrain)(?:$|[_-])/.test(
        propId.toLowerCase(),
      ) &&
        source.toLowerCase().startsWith('cutout:')));

  if (isEnv) {
    return { propClass: 'ENVIRONMENT', targetHeight: 0.04, groundDecal: true };
  }

  const isHandheld =
    sizeHint === 'small' ||
    /\b(map|paper\s+map|folded\s+map|phone|smartphone|mobile|paper|letter|note|book|notebook|diary|badge|id\s+card|trophy|medal|key|keys|coin|wallet|money|cash|bill|ticket|card|cup|mug|glass|bottle|pen|pencil|watch|ring|envelope|brochure|receipt|document|scroll|compass|magnifying|flashlight|remote|calculator|apple|bread|coffee|tea\s+cup)\b/i.test(
      hay,
    );
  if (isHandheld) {
    return { propClass: 'HANDHELD', targetHeight: clamp(0.55 * s, 0.45, 0.65), groundDecal: false };
  }

  const isStructure =
    sizeHint === 'large' ||
    /\b(car|truck|pickup|van|bus|taxi|tractor|train|locomotive|airplane|plane|helicopter|boat|ship|yacht|tree|oak|pine|palm|banyan|gate|arch|archway|house|cabin|barn|hut|cottage|building|tower|wall|bridge|statue|monument|billboard|stall|booth|kiosk|windmill|lighthouse|tent|shed|tractor|excavator|crane)\b/i.test(
      hay,
    );
  if (isStructure) {
    return { propClass: 'STRUCTURE', targetHeight: clamp(2.15 * s, 1.85, 2.6), groundDecal: false };
  }

  return { propClass: 'PROP', targetHeight: clamp(1.32 * s, 1.1, 1.55), groundDecal: false };
}

/**
 * Splits a scene's narration into multi-speaker segments (`narrator` vs direct cast dialogue).
 * Supports:
 *  1. Explicit inline DSL tags: `[narrator]: ... [c_driver]: ...`
 *  2. Quoted direct speech with speaker attribution: `Anh Hùng hỏi: "Bác ơi..." Rồi anh đi tiếp.`
 *  3. Unquoted Vietnamese colon attribution when a known cast name precedes `:` (e.g. `Bác Sáu chỉ tay: Nếu đi đường thẳng...`)
 */
export function splitMultiSpeakerNarration(
  narration: string,
  defaultSpeaker: string,
  cast: Array<Pick<WorldDslCastMember, 'id' | 'name'>>,
): SpeechSegmentSpec[] {
  const raw = String(narration || '').trim();
  if (!raw) return [];

  const castIds = new Set(cast.map((c) => c.id));
  const findCastByMention = (textBefore: string): string | null => {
    const low = textBefore.toLowerCase();
    let bestId: string | null = null;
    let bestPos = -1;
    for (const c of cast) {
      const nameLow = c.name.toLowerCase().trim();
      const idLow = c.id.toLowerCase();
      const p1 = nameLow.length >= 2 ? low.lastIndexOf(nameLow) : -1;
      const p2 = low.lastIndexOf(idLow);
      const pos = Math.max(p1, p2);
      if (pos > bestPos) {
        bestPos = pos;
        bestId = c.id;
      }
    }
    return bestId;
  };

  // Mode 1: Explicit `[speakerId]: text` segments
  const tagRe = /\[([a-z0-9_]+)\]\s*:\s*/gi;
  const tagMatches = Array.from(raw.matchAll(tagRe));
  if (tagMatches.length > 0) {
    const segs: SpeechSegmentSpec[] = [];
    const prefix = raw.slice(0, tagMatches[0].index).trim();
    if (prefix) segs.push({ speakerId: 'narrator', text: prefix });
    for (let i = 0; i < tagMatches.length; i++) {
      const m = tagMatches[i];
      const spRaw = m[1].toLowerCase();
      const spId = spRaw === 'narrator' || castIds.has(spRaw) ? spRaw : defaultSpeaker || 'narrator';
      const start = (m.index ?? 0) + m[0].length;
      const end = i + 1 < tagMatches.length ? (tagMatches[i + 1].index ?? raw.length) : raw.length;
      const chunk = raw.slice(start, end).trim();
      if (chunk) segs.push({ speakerId: spId, text: chunk });
    }
    if (segs.length > 0) return segs;
  }

  // Mode 2: Quoted direct speech `"..."` or `“...”`
  const quoteRe = /["“]([^"”]+)["”]/g;
  const quoteMatches = Array.from(raw.matchAll(quoteRe));
  if (quoteMatches.length > 0) {
    const segs: SpeechSegmentSpec[] = [];
    let cursor = 0;
    for (const qm of quoteMatches) {
      const qStart = qm.index ?? 0;
      const before = raw.slice(cursor, qStart).trim();
      if (before) {
        segs.push({ speakerId: 'narrator', text: before });
      }
      const spoken = (qm[1] || '').trim();
      if (spoken) {
        const attributed =
          findCastByMention(before || raw.slice(0, qStart)) ||
          (defaultSpeaker && defaultSpeaker !== 'narrator' && castIds.has(defaultSpeaker) ? defaultSpeaker : null);
        segs.push({
          speakerId: attributed || defaultSpeaker || 'narrator',
          text: spoken,
        });
      }
      cursor = qStart + qm[0].length;
    }
    const tail = raw.slice(cursor).trim();
    if (tail) {
      segs.push({ speakerId: 'narrator', text: tail });
    }
    if (segs.length > 0) return segs;
  }

  // Mode 3: Unquoted colon-attributed direct speech (e.g., `Bác Sáu chỉ tay: Nếu đi đường thẳng...`)
  const colonIdx = raw.indexOf(':');
  if (colonIdx > 2 && colonIdx < raw.length - 4) {
    const lead = raw.slice(0, colonIdx + 1).trim();
    const body = raw.slice(colonIdx + 1).trim();
    const mentioned = findCastByMention(lead);
    const hasSpeechVerb =
      /\b(nói|hỏi|đáp|bảo|cười|hét|thì thầm|chỉ tay|giải thích|kể|nhắc|than|kêu|trả lời|said|asked|replied|replied|shouted|whispered|pointed|explained|answered)\b/i.test(
        lead,
      );
    if (mentioned && (hasSpeechVerb || defaultSpeaker === mentioned)) {
      // Check if a narrator follow-up sentence starts after a sentence-ending punctuation mentioning another actor
      const sentences = body.split(/(?<=[.!?…])\s+/).filter(Boolean);
      const dialogueSentences: string[] = [];
      const trailingNarrator: string[] = [];
      let switchedToNarrator = false;
      for (let si = 0; si < sentences.length; si++) {
        const sent = sentences[si];
        const otherCast = findCastByMention(sent);
        if (si > 0 && otherCast && otherCast !== mentioned) {
          switchedToNarrator = true;
        }
        if (switchedToNarrator) trailingNarrator.push(sent);
        else dialogueSentences.push(sent);
      }
      const segs: SpeechSegmentSpec[] = [
        { speakerId: 'narrator', text: lead },
        { speakerId: mentioned, text: dialogueSentences.join(' ').trim() },
      ];
      if (trailingNarrator.length > 0) {
        segs.push({ speakerId: 'narrator', text: trailingNarrator.join(' ').trim() });
      }
      return segs.filter((s) => s.text.length > 0);
    }
  }

  // Fallback: single speaker for the whole scene
  const cleanSpeaker = defaultSpeaker && (defaultSpeaker === 'narrator' || castIds.has(defaultSpeaker)) ? defaultSpeaker : 'narrator';
  return [{ speakerId: cleanSpeaker, text: raw }];
}

/**
 * 0-Token Storyboard Continuity Linter (`MovieAgent`):
 * Cross-checks each scene's narration against its staged actors, visible props, SPLIT panels, and CUTAWAYs.
 */
export function lintWorldStoryboardContinuity(
  parsed: ParsedWorldDsl,
  enrichedProps: Array<ParsedWorldDsl['props'][number] & { resolvedGlbUrl?: string; resolvedCutoutUrl?: string; resolvedGadget?: string }>,
): Map<number, string[]> {
  const byScene = new Map<number, string[]>();
  const stageById = new Map(parsed.stages.map((s) => [s.id, s]));

  for (const sc of parsed.scenes) {
    const warns: string[] = [];
    const narrLow = (sc.narration || '').toLowerCase();
    const actorIds = new Set(sc.actors.map((a) => a.id));
    const sceneCutaways = (parsed.cutaways || []).filter((cw) => cw.sceneId === sc.id);
    const visibleProps = enrichedProps.filter(
      (p) => p.stageId === sc.stageId && (!p.visibleScenes || p.visibleScenes.includes(sc.id)),
    );
    const stage = stageById.get(sc.stageId);

    // 1. Cast entity parity: every cast member named in narration should appear on stage (unless covered by CUTAWAY)
    for (const c of parsed.cast) {
      const nameLow = c.name.toLowerCase().trim();
      if (nameLow.length >= 2 && narrLow.includes(nameLow) && !actorIds.has(c.id) && sceneCutaways.length === 0) {
        warns.push(
          `[Continuity Linter] S${sc.id} nhắc tên "${c.name}" (${c.id}) trong lời dẫn nhưng thiếu actor "${c.id}" trên sân khấu.`,
        );
      }
    }

    // 2. Comparison parity: if narration compares 2 options / routes, recommend SPLIT or CUTAWAY
    const isComparison =
      /\b(còn\s+rẽ|nếu\s+đi\s+.+còn\s+|cách\s+1.+cách\s+2|so\s+sánh|trái\s+ngược|option\s+a.+option\s+b|versus|\bvs\b)\b/i.test(
        narrLow,
      );
    if (isComparison && !stage?.splitCompare && sceneCutaways.length === 0) {
      warns.push(
        `[Continuity Linter] S${sc.id} so sánh 2 lựa chọn/nguyên lý nhưng thiếu SPLIT| hoặc CUTAWAY| minh họa.`,
      );
    }

    // 3. Vehicle parity: if narration mentions motorbike/car/truck/boat/train, check for matching prop or cutaway
    const vehicleMatch = narrLow.match(/\b(xe máy|xe tải|ô tô|xe hơi|xe đạp|nổ máy|vặn ga|motorbike|motorcycle|truck|car|boat|train|airplane)\b/i);
    if (vehicleMatch && sceneCutaways.length === 0) {
      const hasVehicleProp = visibleProps.some((p) =>
        /\b(car|truck|van|bus|taxi|bike|motorbike|motorcycle|scooter|vehicle|boat|train|plane)\b/i.test(`${p.id} ${p.source}`),
      );
      if (!hasVehicleProp) {
        warns.push(
          `[Continuity Linter] S${sc.id} nhắc "${vehicleMatch[0]}" nhưng không có PROP phương tiện hiển thị hoặc CUTAWAY minh họa.`,
        );
      }
    }

    if (warns.length > 0) byScene.set(sc.id, warns);
  }
  return byScene;
}

/**
 * Builds a virtual 360° GroundedSkybox SetKit when a stage does not match any of the 12 Starter Set Kits.
 * Prevents forcing rural/desert/ocean/space/ancient scenes into `vibrant_high_street`!
 */
export function buildAiPanoramaSetKit(stage: ParsedWorldDsl['stages'][number], lookBrief?: string): SetKitBlueprint {
  const hint = `${stage.id} ${stage.setKit || ''} ${stage.skyPrompt || ''} ${stage.mood} ${lookBrief || ''}`.toLowerCase();
  let floorMat: SetFloorMaterial = stage.groundMaterial || 'turf';
  let floorColor = stage.groundColor;
  if (/desert|sand|sa mạc|cát|egypt|pyramids/.test(hint)) {
    floorMat = 'pavement';
    floorColor = floorColor || '#d4a373';
  } else if (/dirt|country|rural|farm|village|corn|làng|quê|đồng|ruộng|đường đất/.test(hint)) {
    floorMat = 'turf';
    floorColor = floorColor || '#5c8a47';
  } else if (/snow|ice|arctic|băng|tuyết/.test(hint)) {
    floorMat = 'marble';
    floorColor = floorColor || '#e2e8f0';
  } else if (/stone|castle|ancient|temple|cổ đại|đền|lâu đài/.test(hint)) {
    floorMat = 'cobblestone';
    floorColor = floorColor || '#8d8378';
  } else if (/space|mars|moon|planet|vũ trụ|sao hỏa/.test(hint)) {
    floorMat = 'pavement';
    floorColor = floorColor || '#7c3f2c';
  }

  const panoDesc =
    stage.skyPrompt ||
    (lookBrief ? `${lookBrief} — ${stage.id.replace(/_/g, ' ')}` : stage.id.replace(/_/g, ' '));

  return {
    id: `ai_panorama_${sanitizeKitId(stage.id)}`,
    name: `AI 360° Panorama (${stage.id})`,
    kind: 'outdoor_nature',
    source: 'ai_generated',
    tags: ['ai_panorama', 'grounded_skybox', stage.id],
    description: `Universal 360° GroundedSkybox AI Panorama stage: ${panoDesc}`,
    defaultMood: stage.mood || 'crisp_daylight',
    architecture: {
      wallMaterial: 'plaster',
      wallColor: '#64748b',
      accentColor: '#38bdf8',
      ceilingType: 'flat',
      lightingFixtures: { type: 'lanterns', color: '#fde68a', count: 0 },
      floor: {
        material: floorMat,
        color: floorColor,
        roughness: 0.9,
      },
      muralSlots: [],
    },
    perimeterDressing: [],
    skyAndHorizon: {
      backdropStyle: 'none',
      clouds: false,
      particles: stage.particles,
      aiPanoramaPrompt: panoDesc,
      useGroundedSkybox: true,
    },
  };
}

function inferQaKindFromSource(source: string): ResolvedObjectTransform['qaKind'] {
  const s = source.toLowerCase();
  if (s.startsWith('gadget:stadium_bleachers') || s.startsWith('gadget:lab_wind_tunnel')) return 'building';
  if (s.startsWith('gadget:blueprint_table') || s.startsWith('gadget:conveyor_belt') || s.startsWith('gadget:glass_display_case')) return 'furniture';
  if (s.startsWith('gadget:warning_sign_post') || s.startsWith('prefab:lamp') || s.startsWith('prefab:traffic_light')) return 'pole';
  if (s.startsWith('prefab:car') || /\b(car|truck|taxi|bus|van|ambulance|police|vehicle|sedan)\b/.test(s)) return 'vehicle';
  if (s.startsWith('prefab:building') || /building|house|tower|skyscraper|factory|shop/.test(s)) return 'building';
  if (s.startsWith('prefab:tree') || /tree|bush|pine|oak|palm/.test(s)) return 'tree';
  if (/table|desk|chair|sofa|couch|bed|cabinet|counter|bench/.test(s)) return 'furniture';
  return 'prop';
}

/**
 * Classifies any camera preset into one of 5 true cinematic Shot Sizes (v5.5).
 */
export function getPresetShotSize(preset: string): CameraShotSize {
  switch (preset) {
    case 'macro_dive_in':
    case 'prop_closeup_orbit':
      return 'ECU_PROP';
    case 'crash_zoom_punch':
    case 'speaker_closeup':
    case 'dolly_zoom_vertigo':
      return 'SINGLE_CU';
    case 'ots_dialogue':
    case 'reverse_angle':
      return 'TRUE_OTS';
    case 'low_angle_hero':
    case 'vertical_crane':
      return 'LOW_HERO';
    default:
      return 'WIDE_DIORAMA';
  }
}

/**
 * Picks a contrasting 2nd camera cut (NEVER same Shot Size group!) so every scene has
 * true cinematic Shot-Size Contrast (ECU -> CU, OTS -> Reverse, Wide -> Punch, etc.).
 */
function pickComplementaryCutPreset(
  primary: string,
  beat: string,
  ctx: { hasPropTarget: boolean; actorCount: number; emotion?: string },
): string {
  const isTwist = beat === 'twist' || ctx.emotion === 'shock' || ctx.emotion === 'angry';
  switch (primary) {
    case 'macro_dive_in':
    case 'prop_closeup_orbit':
      return ctx.actorCount > 0 ? (isTwist ? 'crash_zoom_punch' : 'speaker_closeup') : 'diorama_tilt_shift';
    case 'speaker_closeup':
      return ctx.hasPropTarget ? 'prop_closeup_orbit' : ctx.actorCount >= 2 ? 'ots_dialogue' : 'low_angle_hero';
    case 'ots_dialogue':
      return ctx.actorCount >= 2 ? 'reverse_angle' : 'speaker_closeup';
    case 'reverse_angle':
      return isTwist ? 'crash_zoom_punch' : ctx.hasPropTarget ? 'macro_dive_in' : 'diorama_tilt_shift';
    case 'crash_zoom_punch':
      return ctx.hasPropTarget ? 'prop_closeup_orbit' : 'diorama_tilt_shift';
    case 'dolly_zoom_vertigo':
      return 'low_angle_hero';
    case 'low_angle_hero':
    case 'vertical_crane':
      return ctx.hasPropTarget ? 'macro_dive_in' : isTwist ? 'crash_zoom_punch' : 'speaker_closeup';
    case 'diorama_tilt_shift':
    case 'far_to_macro_dive':
    case 'macro_to_landscape_reveal':
    case 'parallax_slider':
    case 'orbit_arc':
    case 'birds_eye_god':
    case 'beam_fly_through':
    case 'fpv_chase':
      if (isTwist && ctx.actorCount > 0) return 'crash_zoom_punch';
      if (ctx.hasPropTarget) return 'macro_dive_in';
      if (ctx.actorCount >= 2) return 'ots_dialogue';
      return 'speaker_closeup';
    default:
      return isTwist ? 'crash_zoom_punch' : 'speaker_closeup';
  }
}

function buildPresetParams(
  preset: string,
  target: [number, number, number],
  aspectRatio: '9:16' | '16:9',
  sceneIndex: number,
  isIndoor: boolean,
  otsCoords?: { speaker: [number, number, number]; shoulder: [number, number, number] } | null,
): Record<string, unknown> {
  // 5 True Shot-Size Archetypes tuned natively for 9:16 vertical AND 16:9 widescreen!
  const is169 = aspectRatio === '16:9';
  const azFlip = sceneIndex % 2 === 0 ? 1 : -1;
  const maxWide = isIndoor ? 7.2 : 12.0;
  const clamp = (d: number, lo: number, hi: number) => Number(Math.min(hi, Math.max(lo, d)).toFixed(2));

  switch (preset) {
    // 1. ECU_PROP (1.8m–3.0m locked on Hero Prop)
    case 'macro_dive_in':
      return {
        target,
        startDist: clamp(is169 ? 2.6 : 2.9, 1.8, 3.0),
        endDist: clamp(is169 ? 1.85 : 2.05, 1.8, 2.7),
        azimuthDeg: 24 * azFlip,
        elevationDeg: 21,
      };
    case 'prop_closeup_orbit':
      return {
        target,
        distance: clamp(is169 ? 2.15 : 2.45, 1.8, 3.0),
        startAz: -28 * azFlip,
        endAz: 24 * azFlip,
        elevationDeg: 22,
      };

    // 2. SINGLE_CU (2.9m–4.0m framing dialogueActor head/chest)
    case 'speaker_closeup':
      return {
        target,
        distance: clamp(is169 ? 3.05 : 3.35, 2.9, 4.0),
        azimuthDeg: 20 * azFlip,
        elevationDeg: 7,
      };
    case 'crash_zoom_punch':
      return {
        target,
        distance: clamp(is169 ? 3.2 : 3.55, 2.9, 4.0),
        startDist: clamp(is169 ? 3.8 : 4.1, 3.1, 4.4),
        endDist: clamp(is169 ? 2.7 : 2.95, 2.6, 3.5),
        startFov: 46,
        endFov: 35,
        azimuthDeg: 16 * azFlip,
        elevationDeg: 6,
      };
    case 'dolly_zoom_vertigo':
      return {
        target,
        startDist: clamp(3.2, 2.9, 4.0),
        endDist: clamp(4.0, 3.3, 4.5),
        azimuthDeg: 18 * azFlip,
        elevationDeg: 7,
        startFov: 48,
        endFov: 37,
      };

    // 3. TRUE_OTS (3.4m–4.8m, 28°–45° diagonal angle with real speaker & shoulder coords!)
    case 'ots_dialogue':
      return {
        target,
        distance: clamp(is169 ? 3.7 : 4.15, 3.4, 4.8),
        azimuthDeg: 34 * azFlip,
        elevationDeg: 9,
        ...(otsCoords ? { speaker: otsCoords.speaker, shoulder: otsCoords.shoulder, sideOffset: -0.82 * azFlip, backDist: 2.35 } : {}),
      };
    case 'reverse_angle':
      return {
        target,
        distance: clamp(is169 ? 3.6 : 4.0, 3.4, 4.8),
        azimuthDeg: -36 * azFlip,
        elevationDeg: 10,
        ...(otsCoords ? { speaker: otsCoords.speaker, shoulder: otsCoords.shoulder, sideOffset: 0.82 * azFlip, backDist: 2.3 } : {}),
      };

    // 4. LOW_HERO (3.8m–5.2m with true 12°–18° upward tilt!)
    case 'low_angle_hero':
      return {
        target,
        distance: clamp(is169 ? 4.1 : 4.55, 3.8, 5.2),
        azimuthDeg: 18 * azFlip,
        startY: 0.45,
        endY: 0.92,
      };
    case 'vertical_crane':
      return {
        target,
        distance: clamp(is169 ? 4.3 : 4.9, 3.8, 5.2),
        azimuthDeg: 14 * azFlip,
        startY: 0.55,
        endY: isIndoor ? 2.15 : 2.65,
      };

    // 5. WIDE_DIORAMA (5.8m–9.2m establishing / scale / diorama)
    case 'far_to_macro_dive':
      return {
        target,
        startDist: clamp(isIndoor ? 6.8 : 9.2, 5.8, maxWide),
        endDist: clamp(2.8, 2.2, 3.8),
        startAz: 18 * azFlip,
        endAz: 6 * azFlip,
        startEl: isIndoor ? 19 : 28,
        endEl: 13,
      };
    case 'macro_to_landscape_reveal':
      return {
        target,
        endTarget: [target[0] * 0.5, 1.25, Math.min(0.2, target[2] - 0.5)],
        startDist: clamp(2.9, 2.2, 3.6),
        endDist: clamp(isIndoor ? 6.6 : 9.2, 5.8, maxWide),
        startAz: 8 * azFlip,
        endAz: -10 * azFlip,
        startEl: 13,
        endEl: isIndoor ? 18 : 26,
      };
    case 'diorama_tilt_shift':
      return {
        target,
        distance: clamp(isIndoor ? 6.4 : 8.4, 5.8, maxWide),
        elevationDeg: isIndoor ? 21 : 34,
        startAz: -16 * azFlip,
        endAz: 12 * azFlip,
      };
    case 'birds_eye_god':
      return {
        target,
        distance: clamp(isIndoor ? 6.4 : 9.0, 5.8, maxWide),
        startAz: -14 * azFlip,
        endAz: 14 * azFlip,
      };
    case 'parallax_slider':
      return {
        target,
        distance: clamp(isIndoor ? 6.0 : 7.4, 5.8, maxWide),
        startAz: -16 * azFlip,
        endAz: 16 * azFlip,
        elevationDeg: isIndoor ? 14 : 18,
      };
    case 'orbit_arc':
      return {
        target,
        distance: clamp(isIndoor ? 6.1 : 7.6, 5.8, maxWide),
        startAz: -22 * azFlip,
        endAz: 20 * azFlip,
        elevationDeg: isIndoor ? 15 : 19,
      };
    case 'beam_fly_through':
      return {
        target,
        startDist: clamp(isIndoor ? 6.6 : 8.2, 5.8, maxWide),
        endDist: clamp(3.8, 3.0, 4.6),
        azimuthDeg: 14 * azFlip,
      };
    case 'fpv_chase':
      return {
        target,
        distance: clamp(isIndoor ? 5.9 : 7.0, 5.8, maxWide),
        azimuthDeg: 14 * azFlip,
      };
    default:
      return {
        target,
        distance: clamp(isIndoor ? 6.2 : 7.8, 5.8, maxWide),
        startAz: -14 * azFlip,
        endAz: 14 * azFlip,
      };
  }
}

/**
 * 2D segment-to-AABB intersection test on XZ + height check to detect if a tall prop
 * blocks the camera's sightline to an actor's face (`y ~ 1.35m`).
 */
function propBlocksSightline(
  camX: number,
  camZ: number,
  actorX: number,
  actorZ: number,
  prop: ResolvedObjectTransform,
): boolean {
  const propTop = prop.y + prop.halfExtents[1] * 2;
  if (propTop < 0.95) return false; // low table/box doesn't block actor face
  // Sample 5 points along segment (camera -> actor) skipping endpoints
  for (const u of [0.22, 0.38, 0.54, 0.7, 0.84]) {
    const px = camX + (actorX - camX) * u;
    const pz = camZ + (actorZ - camZ) * u;
    if (
      px >= prop.x - prop.halfExtents[0] - 0.15 &&
      px <= prop.x + prop.halfExtents[0] + 0.15 &&
      pz >= prop.z - prop.halfExtents[2] - 0.15 &&
      pz <= prop.z + prop.halfExtents[2] + 0.15
    ) {
      return true;
    }
  }
  return false;
}

export interface CompileWorldResult {
  script: Record<string, unknown>;
  worldPlan: CompiledWorldPlan;
  directorBoard: DirectorProposalBoard;
  warnings: string[];
  stats: {
    scenes: number;
    glbResolved: number;
    gadgetsUsed: number;
    cutoutsQueued: number;
    autoPromotedCutouts: number;
    customPropsValidated: number;
    overlaps: number;
    setKitsResolved: number;
    newSetKitsSaved: string[];
    assetSlotsQueued: number;
  };
}

export async function compileWorldDsl(
  dslText: string,
  opts?: {
    episodeDir?: string;
    characterStyleOverride?: 'ai_25d' | 'ai_stickman' | 'vector_pro';
    storyStyleOverride?: StoryStyleId | string;
    storyModeOverride?: StoryModeId | string;
    hostVaultIdOverride?: string;
  },
): Promise<CompileWorldResult> {
  const parsed: ParsedWorldDsl = parseWorldDsl(dslText);
  const warnings: string[] = [];
  const styleSpec = getStoryStyle(opts?.storyStyleOverride ?? parsed.meta.storyStyle ?? 'S0');
  const storyStyle = styleSpec.id;
  const storyMode = normalizeStoryModeId(opts?.storyModeOverride ?? parsed.meta.storyMode ?? 'auto');
  const hostVaultId = (opts?.hostVaultIdOverride ?? parsed.meta.hostVaultId ?? '').trim() || undefined;
  const characterStyle = opts?.characterStyleOverride ?? parsed.meta.characterStyle ?? styleSpec.defaultCharacterStyle;
  if (!parsed.meta.artStyle) {
    parsed.meta.artStyle = styleSpec.artDirectionLock;
  }

  // 0a. Auto-register any newly authored CHAR_PART_SPEC into Self-Growing `3d_char_vault`
  for (const partSpec of parsed.newCharParts || []) {
    try {
      saveCharPartToVault(partSpec);
    } catch (err) {
      warnings.push(`CHAR_PART_SPEC "${partSpec.id}" save warning: ${(err as Error).message}`);
    }
  }
  const allCustomCharParts = loadAllCustomCharParts();

  // 0. Resolve & Auto-Register Architectural Set Kits (12 Built-in + Self-Growing AI Registry!)
  const newSetKitSpecById = new Map<string, Partial<SetKitBlueprint> & { id: string }>();
  for (const spec of parsed.newSetKits) {
    newSetKitSpecById.set(sanitizeKitId(spec.id), spec);
  }

  const resolvedSetKits: Record<string, SetKitBlueprint> = {};
  const roomBoundsByStage = new Map<string, SetKitBlueprint['roomBounds']>();
  const newSetKitsSaved: string[] = [];
  const compiledStages: CompiledWorldPlan['stages'] = [];

  for (const st of parsed.stages) {
    let kit: SetKitBlueprint | null = null;
    const rawSet = (st.setKit || '').trim();
    const rawSetLow = rawSet.toLowerCase();
    let autoPromotedPanorama = false;

    if (rawSetLow === 'ai_panorama' || rawSetLow.startsWith('ai_panorama:')) {
      kit = buildAiPanoramaSetKit(st, parsed.meta.lookBrief);
      if (!st.skyPrompt) {
        st.skyPrompt = kit.skyAndHorizon.aiPanoramaPrompt;
      }
      autoPromotedPanorama = true;
    } else if (rawSetLow.startsWith('new:')) {
      const wantedId = sanitizeKitId(rawSet.slice(4));
      const inlineSpec = newSetKitSpecById.get(wantedId) ?? parsed.newSetKits[0];
      const existing = getSetKitById(wantedId);
      if (existing && !inlineSpec) {
        kit = existing;
      } else {
        const res = await registerAndSaveNewSetKit(
          inlineSpec
            ? { ...inlineSpec, id: wantedId }
            : {
                id: wantedId,
                name: wantedId.replace(/_/g, ' '),
                kind: st.backdrop === 'indoor' ? 'indoor_enclosed' : 'outdoor_plaza',
                defaultMood: st.mood,
                architecture: {
                  wallMaterial: 'plaster',
                  wallColor: '#475569',
                  accentColor: '#38bdf8',
                  ceilingType: 'beams',
                  lightingFixtures: { type: 'pendant_edison', color: '#fde68a', count: 4 },
                  floor: { material: st.groundMaterial || 'pavement' },
                  muralSlots: [],
                },
              },
        );
        kit = res.kit;
        if (res.isNew) newSetKitsSaved.push(res.kit.id);
      }
    } else if (rawSet) {
      const exactKit = getSetKitById(rawSet);
      if (exactKit) {
        // Check semantic mismatch against LOOK_BRIEF (e.g. urban `vibrant_high_street` forced onto a rural/desert/ocean/space story!)
        const isUrbanKit = /vibrant_high_street|modern_office|night_neon_district|airport_terminal/.test(exactKit.id);
        const briefHint = `${st.id} ${parsed.meta.lookBrief || ''}`.toLowerCase();
        const isNonUrbanBrief =
          /\b(rural|countryside|village|farm|cornfield|rice\s+field|dirt\s+road|desert|jungle|forest|ocean|underwater|submarine|space|mars|moon|ancient|medieval|castle|nông thôn|đồng quê|làng quê|ruộng|vườn ngô|đường quê|sa mạc|rừng rậm|đáy biển|vũ trụ|cổ đại)\b/i.test(
            briefHint,
          );
        if (isUrbanKit && isNonUrbanBrief) {
          kit = buildAiPanoramaSetKit(st, parsed.meta.lookBrief);
          if (!st.skyPrompt) st.skyPrompt = kit.skyAndHorizon.aiPanoramaPrompt;
          autoPromotedPanorama = true;
          warnings.push(
            `3-Tier Universal Stage: Stage "${st.id}" mismatched urban kit "${exactKit.id}" vs LOOK_BRIEF -> auto-routed to GroundedSkybox 360° AI Panorama ($0 Gemini Web).`,
          );
        } else {
          kit = exactKit;
        }
      } else {
        const match = findBestMatchingSetKitWithScore(`${rawSet} ${st.id} ${st.mood} ${st.backdrop} ${parsed.meta.lookBrief || ''}`);
        if (match.score < 2.5) {
          kit = buildAiPanoramaSetKit(st, parsed.meta.lookBrief);
          if (!st.skyPrompt) st.skyPrompt = kit.skyAndHorizon.aiPanoramaPrompt;
          autoPromotedPanorama = true;
          warnings.push(
            `3-Tier Universal Stage: Stage "${st.id}" ("${rawSet}") had low Starter Set Kit match (${match.score}) -> auto-routed to GroundedSkybox 360° AI Panorama.`,
          );
        } else {
          kit = match.kit;
        }
      }
    } else {
      const match = findBestMatchingSetKitWithScore(`${st.id} ${st.mood} ${st.backdrop} ${st.groundMaterial} ${parsed.meta.lookBrief || ''}`);
      if (match.score < 2.5) {
        kit = buildAiPanoramaSetKit(st, parsed.meta.lookBrief);
        if (!st.skyPrompt) st.skyPrompt = kit.skyAndHorizon.aiPanoramaPrompt;
        autoPromotedPanorama = true;
      } else {
        kit = match.kit;
      }
    }

    // Resolve CC0 GLB dressing models for this Set Kit (0 tokens!)
    const resolvedKit = autoPromotedPanorama ? kit : await resolveSetKitDressingGlbs(kit);
    // Attach existing painted mural / panorama URLs if present on disk
    const muralRel = `murals/${st.id}_main.png`;
    const panoRel = `panoramas/${st.id}_sky.png`;
    const hasMuralFile = opts?.episodeDir && existsSync(resolve(opts.episodeDir, muralRel));
    const hasPanoFile = opts?.episodeDir && existsSync(resolve(opts.episodeDir, panoRel));
    if (hasMuralFile && resolvedKit.architecture.muralSlots[0]) {
      (resolvedKit.architecture.muralSlots[0] as unknown as Record<string, unknown>).resolvedMuralUrl = `/ep/${muralRel}`;
    }
    if (hasPanoFile) {
      (resolvedKit.skyAndHorizon as unknown as Record<string, unknown>).resolvedPanoramaUrl = `/ep/${panoRel}`;
    }

    resolvedSetKits[resolvedKit.id] = resolvedKit;
    if (resolvedKit.roomBounds) roomBoundsByStage.set(st.id, resolvedKit.roomBounds);

    compiledStages.push({
      ...st,
      resolvedSetKitId: resolvedKit.id,
      resolvedMuralUrl: hasMuralFile ? `/ep/${muralRel}` : undefined,
      resolvedPanoramaUrl: hasPanoFile ? `/ep/${panoRel}` : undefined,
    });
  }

  // 1. Resolve Tier 1 GLB/Gadget, Tier 2 Cutouts (including Auto-Promoted), Tier 3 Escape Hatch
  let glbResolved = 0;
  let gadgetsUsed = 0;
  let cutoutsQueued = 0;
  let autoPromotedCutouts = 0;
  let customPropsValidated = 0;
  const autoPromotedProps: Array<{ id: string; originalQuery: string; stageId: string }> = [];

  const enrichedProps: Array<
    ParsedWorldDsl['props'][number] & {
      qaKind: ResolvedObjectTransform['qaKind'];
      realBounds?: [number, number, number];
      resolvedGlbUrl?: string;
      resolvedAssetId?: string;
      resolvedGadget?: string;
      resolvedCutoutUrl?: string;
      autoPromotedFrom?: string;
    }
  > = [];

  for (const prop of parsed.props) {
    const src = prop.source.trim();
    const bareKey = src.toLowerCase().replace(/[^a-z0-9_]/g, '_');
    if (src.startsWith('gadget:') || VALID_GADGET_SET.has(bareKey)) {
      const gName = src.startsWith('gadget:')
        ? src.slice('gadget:'.length).trim().toLowerCase().replace(/[^a-z0-9_]/g, '_')
        : bareKey;
      if (!VALID_GADGET_SET.has(gName)) {
        warnings.push(`Unknown gadget "${gName}" on prop "${prop.id}" -> fallback to price_counter_board`);
      }
      gadgetsUsed++;
      enrichedProps.push({
        ...prop,
        qaKind: inferQaKindFromSource(`gadget:${gName}`),
        resolvedGadget: VALID_GADGET_SET.has(gName) ? gName : 'price_counter_board',
      });
    } else if (src.startsWith('prefab:')) {
      enrichedProps.push({
        ...prop,
        qaKind: inferQaKindFromSource(src),
      });
    } else if (src.startsWith('vault:')) {
      const vaultId = src.slice('vault:'.length).trim();
      const entry = getCharVaultEntry(vaultId, 'cutout') || getCharVaultEntry(vaultId);
      cutoutsQueued++;
      enrichedProps.push({
        ...prop,
        qaKind: 'prop',
        resolvedCutoutUrl: entry ? entry.previewUrl : `/ep/cutouts/${prop.id}.png`,
      });
    } else if (src.startsWith('cutout:')) {
      const targetSpec = src.slice('cutout:'.length).trim();
      const cls = classifyPropPhysicalClass(src, prop.id, prop.sizeHint, prop.scale ?? 1);
      if (cls.groundDecal) {
        warnings.push(
          `4-Class Prop Guard: "${prop.id}" classified as ENVIRONMENT -> converted from vertical 90° cutout to flat GROUND_DECAL (y=0.02) so it never stands upright like a cardboard wall.`,
        );
      }
      cutoutsQueued++;
      const cutoutRel = targetSpec.endsWith('.png') || targetSpec.endsWith('.webp')
        ? targetSpec
        : `cutouts/${prop.id}.png`;
      enrichedProps.push({
        ...prop,
        propClass: cls.propClass,
        targetHeight: cls.targetHeight,
        groundDecal: cls.groundDecal,
        qaKind: cls.propClass === 'STRUCTURE' ? 'prop' : 'prop',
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
      enrichedProps.push({ ...prop, qaKind: 'prop' });
    } else {
      // Strict Head-Noun + Confidence Guard (Zero Silent Prop Mismatch!):
      // Never substitute a specific story object (e.g. "vintage typewriter desk prop") with an empty `desk.glb`.
      const matches = await searchThreeDVault(src, { limit: 1, strict: true, minScore: MIN_GLB_CONFIDENCE });
      const top = matches[0];
      if (top) {
        glbResolved++;
        const relFromAssets = top.item.filePath.replace(/^workspace\/assets\//, '');
        enrichedProps.push({
          ...prop,
          scale: (prop.scale ?? 1) * (top.item.defaultScale ?? 1),
          qaKind: top.item.qaKind,
          realBounds: top.item.realBounds,
          resolvedAssetId: top.item.id,
          resolvedGlbUrl: `/assets/${relFromAssets}`,
        });
      } else {
        // Auto-Promote to Tier-2 AI Cutout (`cutout:<src>`) painted via Gemini Web Free ($0) in Mốc 3!
        const cls = classifyPropPhysicalClass(`cutout:${src}`, prop.id, prop.sizeHint, prop.scale ?? 1);
        cutoutsQueued++;
        autoPromotedCutouts++;
        const extraDetail = [prop.params?.title, prop.params?.value]
          .filter((v) => typeof v === 'string' && v.trim())
          .join(' — ');
        const cutoutPrompt = extraDetail ? `${src} (${extraDetail})` : src;
        autoPromotedProps.push({ id: prop.id, originalQuery: src, stageId: prop.stageId });
        warnings.push(
          `Auto-Promoted prop "${prop.id}" ("${src}") -> Tier-2 AI Cutout [${cls.propClass}, h=${cls.targetHeight}m${cls.groundDecal ? ', GROUND_DECAL' : ''}] (no confident CC0 .glb head-noun match >= ${MIN_GLB_CONFIDENCE}).`,
        );
        enrichedProps.push({
          ...prop,
          tier: 2,
          source: `cutout:${cutoutPrompt}`,
          propClass: cls.propClass,
          targetHeight: cls.targetHeight,
          groundDecal: cls.groundDecal,
          qaKind: 'prop',
          resolvedCutoutUrl: `/ep/cutouts/${prop.id}.png`,
          autoPromotedFrom: src,
        });
      }
    }
  }

  // 2. Run 0-token Spatial Constraint & Auto-Layout Solver (with calibrated realBounds + roomBounds)
  const solved = solveWorldSpatialLayout({
    props: enrichedProps,
    crowds: parsed.crowds,
    scenes: parsed.scenes,
    aspectRatio: parsed.meta.aspectRatio,
    roomBoundsByStage,
  });
  if (solved.warnings.length > 0) {
    warnings.push(...solved.warnings);
  }

  // 3. Build 5-Shot-Size Multi-Cut + Line-of-Sight + Room-Bounds Camera Plans (v5.5 — Zero 8.4m Lock!)
  const cameraPlans: CompiledWorldPlan['cameraPlans'] = {};
  const aspectVal = parsed.meta.aspectRatio === '16:9' ? 16 / 9 : 9 / 16;
  let occlusionAdjustedCams = 0;
  let roomClampedCams = 0;
  let prevPrimaryShotSize: CameraShotSize | null = null;
  let prevPrimaryDist = -1;

  const extractEffectiveDist = (params: Record<string, unknown>): number => {
    if (typeof params.distance === 'number') return params.distance;
    if (typeof params.startDist === 'number' && typeof params.endDist === 'number') {
      return Number(((params.startDist + params.endDist) * 0.5).toFixed(2));
    }
    return 4.5;
  };

  parsed.scenes.forEach((sc, idx) => {
    const camKey = `s${sc.id}_${sc.cameraPreset}`;
    const scActors = solved.sceneActorTransforms[sc.id] ?? [];
    const stageRoom = roomBoundsByStage.get(sc.stageId);
    const isIndoor = Boolean(stageRoom);
    const stageProps = Array.from(solved.propTransforms.values()).filter((p) => p.stageId === sc.stageId);
    const rawPropTarget = sc.cameraTarget && solved.propTransforms.has(sc.cameraTarget)
      ? solved.propTransforms.get(sc.cameraTarget)!
      : null;
    const propTarget = rawPropTarget && rawPropTarget.stageId === sc.stageId ? rawPropTarget : null;
    if (rawPropTarget && rawPropTarget.stageId !== sc.stageId) {
      warnings.push(
        `Scene S${sc.id} camera target "@${sc.cameraTarget}" belongs to stage "${rawPropTarget.stageId}", not "${sc.stageId}" -> ignored.`,
      );
    }

    const dialogueActor =
      scActors.find((a) => a.id === sc.speaker) || scActors[0] || null;
    const listenerActor =
      scActors.find((a) => dialogueActor && a.id !== dialogueActor.id) || null;

    const computeTargetAndParams = (preset: string, cutOffset: number) => {
      const shotSize = getPresetShotSize(preset);
      let target: [number, number, number] = [0, 1.08, 0.2];
      let otsCoords: { speaker: [number, number, number]; shoulder: [number, number, number] } | null = null;

      if (shotSize === 'ECU_PROP') {
        if (propTarget) {
          target = [
            Number(propTarget.x.toFixed(2)),
            Number(Math.max(0.45, propTarget.y + propTarget.halfExtents[1] * 1.15).toFixed(2)),
            Number(propTarget.z.toFixed(2)),
          ];
        } else if (stageProps.length > 0) {
          const heroP = stageProps[0];
          target = [
            Number(heroP.x.toFixed(2)),
            Number(Math.max(0.45, heroP.y + heroP.halfExtents[1] * 1.15).toFixed(2)),
            Number(heroP.z.toFixed(2)),
          ];
        } else if (dialogueActor) {
          target = [Number(dialogueActor.x.toFixed(2)), 1.25, Number(dialogueActor.z.toFixed(2))];
        }
      } else if (shotSize === 'SINGLE_CU') {
        if (dialogueActor) {
          target = [Number(dialogueActor.x.toFixed(2)), 1.28, Number(dialogueActor.z.toFixed(2))];
        } else if (propTarget) {
          target = [propTarget.x, Math.max(0.65, propTarget.y + propTarget.halfExtents[1]), propTarget.z];
        }
      } else if (shotSize === 'TRUE_OTS') {
        if (dialogueActor && listenerActor) {
          const spActor = preset === 'reverse_angle' ? listenerActor : dialogueActor;
          const shActor = preset === 'reverse_angle' ? dialogueActor : listenerActor;
          const spCoord: [number, number, number] = [Number(spActor.x.toFixed(2)), 1.28, Number(spActor.z.toFixed(2))];
          const shCoord: [number, number, number] = [Number(shActor.x.toFixed(2)), 1.22, Number(shActor.z.toFixed(2))];
          otsCoords = { speaker: spCoord, shoulder: shCoord };
          target = spCoord;
        } else if (dialogueActor) {
          target = [Number(dialogueActor.x.toFixed(2)), 1.26, Number(dialogueActor.z.toFixed(2))];
        }
      } else if (shotSize === 'LOW_HERO') {
        if (dialogueActor) {
          target = [Number(dialogueActor.x.toFixed(2)), 1.35, Number(dialogueActor.z.toFixed(2))];
        } else if (scActors.length > 0) {
          const avgX = scActors.reduce((a, b) => a + b.x, 0) / scActors.length;
          const avgZ = scActors.reduce((a, b) => a + b.z, 0) / scActors.length;
          target = [Number(avgX.toFixed(2)), 1.35, Number(avgZ.toFixed(2))];
        }
      } else {
        // WIDE_DIORAMA: frame group + hero prop
        if (scActors.length > 0) {
          const avgX = scActors.reduce((a, b) => a + b.x, 0) / scActors.length;
          const avgZ = scActors.reduce((a, b) => a + b.z, 0) / scActors.length;
          if (propTarget) {
            target = [
              Number((avgX * 0.65 + propTarget.x * 0.35).toFixed(2)),
              1.08,
              Number((avgZ * 0.65 + propTarget.z * 0.35).toFixed(2)),
            ];
          } else {
            target = [Number(avgX.toFixed(2)), 1.08, Number(avgZ.toFixed(2))];
          }
        } else if (propTarget) {
          target = [propTarget.x, Math.max(0.6, propTarget.y + propTarget.halfExtents[1]), propTarget.z];
        }
      }

      const params = buildPresetParams(preset, target, parsed.meta.aspectRatio, idx + cutOffset, isIndoor, otsCoords);

      // ONLY WIDE_DIORAMA adjusts distance for multi-actor horizontal span (never locks ECU/CU/OTS/LOW to 8.4m!)
      if (shotSize === 'WIDE_DIORAMA' && scActors.length > 0 && typeof params.distance === 'number') {
        let maxHalfSpan = 0.85;
        for (const a of scActors) {
          const dHoriz = Math.hypot(a.x - target[0], a.z - target[2]) + 0.55;
          if (dHoriz > maxHalfSpan) maxHalfSpan = dHoriz;
        }
        const effectiveFov = preset === 'diorama_tilt_shift' ? 37 : 44;
        const neededHorizDist =
          maxHalfSpan / (Math.tan((effectiveFov * DEG2RAD) / 2) * aspectVal * (parsed.meta.aspectRatio === '9:16' ? 0.58 : 0.72));
        const maxWideDist = isIndoor ? (parsed.meta.aspectRatio === '9:16' ? 7.2 : 6.6) : 9.2;
        const minWideDist = 5.8;
        params.distance = Number(
          Math.min(maxWideDist, Math.max(minWideDist, Math.max(params.distance, Math.min(maxWideDist, neededHorizDist)))).toFixed(2),
        );
      }

      // Line-of-Sight Occlusion Avoidance: shift azimuth if any tall prop blocks the focused actor (INCLUDING TRUE_OTS!)
      const focusActors =
        shotSize === 'SINGLE_CU' || shotSize === 'LOW_HERO'
          ? dialogueActor
            ? [dialogueActor]
            : []
          : shotSize === 'TRUE_OTS'
            ? [dialogueActor, listenerActor].filter((x): x is NonNullable<typeof x> => Boolean(x))
            : shotSize === 'WIDE_DIORAMA'
              ? scActors
              : [];
      if (focusActors.length > 0 && typeof params.distance === 'number') {
        const curAz = Number(params.azimuthDeg ?? params.startAz ?? 0);
        const testAzimuth = (azDeg: number) => {
          const rad = azDeg * DEG2RAD;
          const cx = target[0] + Math.sin(rad) * (params.distance as number);
          const cz = target[2] + Math.cos(rad) * (params.distance as number);
          return focusActors.some((a) => stageProps.some((pr) => propBlocksSightline(cx, cz, a.x, a.z, pr)));
        };
        if (testAzimuth(curAz)) {
          for (const delta of [22, -22, 34, -34]) {
            if (!testAzimuth(curAz + delta)) {
              if (params.azimuthDeg !== undefined) params.azimuthDeg = curAz + delta;
              if (params.startAz !== undefined) {
                params.startAz = Number(params.startAz) + delta;
                params.endAz = Number(params.endAz ?? params.startAz) + delta;
              }
              occlusionAdjustedCams++;
              break;
            }
          }
        }
      }

      // Indoor Room-Bounds Camera Clamping (X, Z, AND Y ceiling clearance):
      // guarantee camera NEVER backs out through a wall OR punches above the ceiling slab!
      if (stageRoom) {
        const maxZRoom = stageRoom.maxZ - 0.95;
        const maxHalfX = stageRoom.halfWidth - 0.95;
        const maxYRoom = Math.max(2.6, stageRoom.height - 0.85);
        const defaultElByPreset: Record<string, number> = {
          diorama_tilt_shift: 24,
          birds_eye_god: 38,
          far_to_macro_dive: 20,
          macro_to_landscape_reveal: 20,
          vertical_crane: 22,
          orbit_arc: 15,
          parallax_slider: 14,
          ots_dialogue: 9,
          reverse_angle: 10,
          crash_zoom_punch: 6,
          speaker_closeup: 7,
          low_angle_hero: 5,
          macro_dive_in: 21,
          prop_closeup_orbit: 22,
        };
        const clampDistKey = (key: string, elKey?: string) => {
          if (typeof params[key] !== 'number') return;
          const d = params[key] as number;
          const az = Number(params.azimuthDeg ?? params.startAz ?? 0) * DEG2RAD;
          const availZ = Math.max(1.8, (maxZRoom - target[2]) / Math.max(0.35, Math.cos(az)));
          const availX = Math.abs(Math.sin(az)) > 0.15 ? Math.max(1.8, (maxHalfX - Math.abs(target[0])) / Math.abs(Math.sin(az))) : 99;
          let cap = Math.min(availZ, availX);

          // Check ceiling Y clearance: target.y + d * sin(el) <= maxYRoom
          const rawEl = Number(
            (elKey && params[elKey] !== undefined ? params[elKey] : undefined) ??
              params.elevationDeg ??
              defaultElByPreset[preset] ??
              14,
          );
          if (rawEl > 5 && d > 0.5) {
            const availY = Math.max(0.8, maxYRoom - target[1]);
            const maxSin = Math.min(0.95, availY / Math.min(d, cap));
            const maxSafeElDeg = Math.floor(Math.asin(Math.max(0.12, maxSin)) / DEG2RAD);
            if (rawEl > maxSafeElDeg) {
              const clampedEl = Math.max(8, maxSafeElDeg);
              if (elKey && params[elKey] !== undefined) {
                params[elKey] = clampedEl;
              } else {
                params.elevationDeg = clampedEl;
              }
              roomClampedCams++;
            }
            const effEl = Math.min(rawEl, Math.max(8, maxSafeElDeg)) * DEG2RAD;
            if (Math.sin(effEl) > 0.1) {
              const availDistY = Math.max(1.8, availY / Math.sin(effEl));
              cap = Math.min(cap, availDistY);
            }
          }

          if (d > cap) {
            params[key] = Number(cap.toFixed(2));
            roomClampedCams++;
          }
        };
        clampDistKey('distance', 'elevationDeg');
        clampDistKey('startDist', 'startEl');
        clampDistKey('endDist', 'endEl');
      }

      return { params, shotSize };
    };

    // 2D-Safe Camera Guard: block `birds_eye_god` on scenes with 2D standee actors or cutout props
    const has2dCutoutOnStage = enrichedProps.some(
      (p) => p.stageId === sc.stageId && p.tier === 2 && (!p.visibleScenes || p.visibleScenes.includes(sc.id)),
    );
    const has2dSubjects = scActors.length > 0 || has2dCutoutOnStage;
    let safePrimaryPreset =
      sc.cameraPreset === 'birds_eye_god' && has2dSubjects ? 'diorama_tilt_shift' : sc.cameraPreset;

    // Fix 4 — Safe S1 Opening Camera on 9:16:
    // For opening narrator scene S1 with actors on stage, NEVER lock ECU_PROP (`macro_dive_in`) at 0:00 hiding the actors!
    // Establish setting & actors first with WIDE_DIORAMA / LOW_HERO, then cut to ECU_PROP for at most ~32% of the scene.
    let deferredS1EcuPreset: string | null = null;
    if (
      idx === 0 &&
      (sc.speaker === 'narrator' || !sc.speaker) &&
      scActors.length > 0 &&
      getPresetShotSize(safePrimaryPreset) === 'ECU_PROP'
    ) {
      deferredS1EcuPreset = safePrimaryPreset;
      safePrimaryPreset = isIndoor ? 'parallax_slider' : 'diorama_tilt_shift';
      warnings.push(
        `Safe S1 Camera Guard: replaced opening ECU_PROP "${deferredS1EcuPreset}" at 0:00 with "${safePrimaryPreset}" so actors & setting establish cleanly first.`,
      );
    }

    // Content-driven upgrade: if narration points directly at a Hero Prop on stage and primary was a generic wide shot,
    // elevate Cut 1 to ECU_PROP (`macro_dive_in`) so the viewer sees the exact object!
    const pointsToObject = /\b(nhìn|xem|chiếc|cái|bàn phím|máy đánh chữ|thanh gõ|laptop|biểu đồ|bảng|look at|see this|keyboard|typewriter|diagram)\b/i.test(
      sc.narration || '',
    );
    if (pointsToObject && propTarget && getPresetShotSize(safePrimaryPreset) === 'WIDE_DIORAMA' && idx > 0) {
      safePrimaryPreset = idx % 2 === 0 ? 'macro_dive_in' : 'prop_closeup_orbit';
    }

    // Anti-Monotony Guard across consecutive scenes: NEVER repeat identical Shot-Size group on back-to-back scenes!
    let cut1Res = computeTargetAndParams(safePrimaryPreset, 0);
    let cut1Dist = extractEffectiveDist(cut1Res.params);
    if (
      prevPrimaryShotSize &&
      (cut1Res.shotSize === prevPrimaryShotSize || Math.abs(cut1Dist - prevPrimaryDist) < 1.2)
    ) {
      const rotationPool: string[] = [
        ...(propTarget ? ['macro_dive_in', 'prop_closeup_orbit'] : []),
        ...(scActors.length > 0 ? ['speaker_closeup', 'low_angle_hero', 'crash_zoom_punch'] : []),
        ...(scActors.length >= 2 ? ['ots_dialogue'] : []),
        'diorama_tilt_shift',
        'parallax_slider',
      ];
      const altPreset = rotationPool.find((cand) => {
        const candSize = getPresetShotSize(cand);
        if (candSize === prevPrimaryShotSize) return false;
        const probe = computeTargetAndParams(cand, 0);
        return Math.abs(extractEffectiveDist(probe.params) - prevPrimaryDist) >= 1.2;
      });
      if (altPreset) {
        safePrimaryPreset = altPreset;
        cut1Res = computeTargetAndParams(safePrimaryPreset, 0);
        cut1Dist = extractEffectiveDist(cut1Res.params);
      }
    }

    // Cut 2 Shot-Size Contrast: NEVER repeat Cut 1's shot-size group inside the same scene!
    const rawCut2 =
      deferredS1EcuPreset ||
      sc.secondaryPreset ||
      pickComplementaryCutPreset(safePrimaryPreset, sc.beat, {
        hasPropTarget: Boolean(propTarget),
        actorCount: scActors.length,
        emotion: sc.emotion,
      });
    let safeCut2Preset = rawCut2 === 'birds_eye_god' && has2dSubjects ? 'diorama_tilt_shift' : rawCut2;
    if (getPresetShotSize(safeCut2Preset) === cut1Res.shotSize && !(safePrimaryPreset === 'ots_dialogue' && safeCut2Preset === 'reverse_angle')) {
      safeCut2Preset = pickComplementaryCutPreset(safePrimaryPreset, sc.beat, {
        hasPropTarget: Boolean(propTarget),
        actorCount: scActors.length,
        emotion: sc.emotion,
      });
    }
    const cut2Res = computeTargetAndParams(safeCut2Preset, 1);

    prevPrimaryShotSize = cut1Res.shotSize;
    prevPrimaryDist = cut1Dist;

    // Cap ECU_PROP duration to <= 32–35% when actors are on stage so characters aren't hidden for half the scene!
    let cut2AtRatio = 0.48;
    if (deferredS1EcuPreset && cut2Res.shotSize === 'ECU_PROP') {
      cut2AtRatio = 0.68; // Wide establishing first (68%), ECU_PROP punch at end (32%)
    } else if (cut1Res.shotSize === 'ECU_PROP' && scActors.length > 0) {
      cut2AtRatio = 0.34; // ECU_PROP capped at 34%, then cuts to actor/wide
    } else if (cut2Res.shotSize === 'ECU_PROP' && scActors.length > 0) {
      cut2AtRatio = 0.66; // ECU_PROP capped at 34% at tail
    }

    // Auto Multi-Cut: ALWAYS guarantee >= 2 contrasting cuts per scene (scene.html dynamically snaps cut2.atRatio to punctuation!)
    const cuts: CompiledWorldPlan['cameraPlans'][string]['cuts'] = [
      { atRatio: 0.0, preset: safePrimaryPreset, shotSize: cut1Res.shotSize, params: cut1Res.params },
      { atRatio: cut2AtRatio, preset: safeCut2Preset, shotSize: cut2Res.shotSize, params: cut2Res.params },
    ];
    cameraPlans[camKey] = { cuts };
  });

  // 4. Compute 3D Callout Positions
  const compiledCallouts: CompiledWorldPlan['callouts'] = parsed.callouts.map((c) => {
    const targetProp = c.targetId ? solved.propTransforms.get(c.targetId) : undefined;
    const scActors = solved.sceneActorTransforms[c.sceneId] ?? [];
    let pos: [number, number, number] = [0, 2.55, -0.4];
    if (targetProp) {
      pos = [targetProp.x, Number(Math.max(2.15, targetProp.y + targetProp.halfExtents[1] * 2 + 0.72).toFixed(2)), targetProp.z];
    } else if (scActors.length > 0) {
      const avgX = scActors.reduce((a, b) => a + b.x, 0) / scActors.length;
      const avgZ = scActors.reduce((a, b) => a + b.z, 0) / scActors.length;
      pos = [Number(avgX.toFixed(2)), 2.55, Number((avgZ - 0.3).toFixed(2))];
    }
    return { ...c, position: pos };
  });

  // 5. Build Mốc 3 Asset Deck (`assetSlots`) for 1-Thread Gemini Web Painting ($0, 0 AGY tok) + Vault Reuse
  const assetSlots: ThreeDAssetSlot[] = [];
  const cleanArtDir = (parsed.meta.artStyle || DEFAULT_AI25D_ART_DIRECTION)
    .replace(/\b(?:on|matching a)\s+3D diorama(?:\s+explainer video)?\b/gi, '')
    .replace(/\bcartoon characters\b/gi, 'cartoon character')
    .replace(/\s+,/g, ',')
    .replace(/,\s*,+/g, ',')
    .replace(/\s{2,}/g, ' ')
    .replace(/\.\s*$/, '')
    .trim();

  const buildCleanStandeeSubject = (rawSubject: string, needsClosedMouth: boolean): string => {
    let s = rawSubject
      // Strip duplicated art-direction tails so we don't repeat `#111827` / `flat cel-shading` twice
      .replace(/,?\s*bold thick black ink outlines\s*\(#111827\)/gi, '')
      .replace(/,?\s*(?:crisp\s+)?flat cel-shading/gi, '')
      .replace(/\b(?:on|matching a)\s+3D diorama(?:\s+explainer video)?\b/gi, '');
    if (needsClosedMouth) {
      s = s.replace(
        /\b(?:smug\s+grin|evil\s+grin|wide\s+grin|open\s+mouth|baring\s+teeth|grinning|sneering)\b/gi,
        'friendly closed-mouth expression',
      );
    }
    return s.replace(/,\s*,+/g, ',').replace(/\s{2,}/g, ' ').replace(/[.,;\s]+$/, '').trim();
  };

  const buildCleanCutoutSubject = (rawSubject: string): string =>
    rawSubject
      .replace(/,?\s*bold (?:thick )?black ink outlines?(?:\s*\(#111827\))?/gi, '')
      .replace(/,?\s*(?:crisp\s+)?flat cel-shading/gi, '')
      .replace(/\b(?:on|matching a)\s+3D diorama(?:\s+explainer video)?\b/gi, '')
      .replace(/,\s*,+/g, ',')
      .replace(/\s{2,}/g, ' ')
      .replace(/[.,;\s]+$/, '')
      .trim();

  const resolvedCastSpriteUrls = new Map<string, string>();
  const resolvedCastRigUrls = new Map<string, string>();
  const autoPromotedCastIds = new Set<string>();

  for (const c of parsed.cast) {
    const sp = (c.species || 'human').toLowerCase();
    const isUnsupportedVectorSpecies = !VECTOR_PRO_NATIVE_SPECIES.has(sp);
    let effStyle = c.characterStyle || characterStyle;
    if (effStyle === 'vector_pro' && isUnsupportedVectorSpecies) {
      effStyle = 'ai_25d';
      autoPromotedCastIds.add(c.id);
      warnings.push(
        `Auto-Promoted cast "${c.id}" (species="${sp}") from vector_pro -> ai_25d standee ($0 Gemini Web) because "${sp}" has no native vector_pro rig.`,
      );
    }
    if (effStyle === 'vector_pro') continue;
    const styleProfile = resolveVisualStyleProfile('threejs-2d3d', effStyle);
    const effectiveArtDir = effStyle === 'ai_stickman' ? styleProfile.characterStylePrompt : cleanArtDir;
    const relPath = `cast/${c.id}.png`;
    const exists = Boolean(opts?.episodeDir && existsSync(resolve(opts.episodeDir, relPath)));
    const isQuadruped = ['cow', 'horse', 'dog', 'cat', 'rat', 'goat', 'sheep', 'pig', 'deer', 'wolf', 'fox', 'bear', 'elephant', 'dinosaur', 'animal'].includes(sp);
    const poseCue = isQuadruped
      ? `full-body charming 2D cartoon ${sp} standing naturally in 3/4 front view, expressive cartoon eyes`
      : sp !== 'human'
        ? `full-body charming 2D cartoon ${sp} character in 3/4 front view, expressive cartoon eyes`
        : 'full-body standing upright front view, neutral friendly closed-mouth pose ready for lip-sync';

    const defaultDesc =
      sp !== 'human'
        ? `Expressive stylized 2D cartoon ${sp} character "${c.name}", accent color ${c.color}`
        : `Stylized 2D stick-figure / cartoon bean character "${c.name}", ${c.bodyType} build, wearing ${c.outfit.replace(/_/g, ' ')} in ${c.color}, ${c.hairStyle.replace(/_/g, ' ')} hairstyle${c.hat ? `, wearing ${c.hat.replace(/_/g, ' ')}` : ''}${c.facialHair ? `, with ${c.facialHair.replace(/_/g, ' ')}` : ''}${c.heldItem ? `, holding ${c.heldItem.replace(/_/g, ' ')}` : ''}`;

    // Pillar C2: Disable auto-reuse vault for standalone episodes!
    // Only reuse when explicit `asset=vault:<id>` is requested (e.g. recurring Series cast).
    let vaultId: string | undefined;
    let vaultSource: ThreeDAssetSlot['vaultSource'] = 'new';
    let vaultScore: number | undefined;
    let initialStatus: ThreeDAssetSlot['status'] = exists ? 'painted' : 'pending';

    const ref = (c.assetRef || '').trim();
    if (ref.toLowerCase().startsWith('vault:')) {
      const hit = getCharVaultEntry(ref.slice(6), 'standee');
      if (hit) {
        vaultId = hit.id;
        vaultSource = 'reused';
        vaultScore = 1.0;
        initialStatus = 'painted';
        resolvedCastSpriteUrls.set(c.id, hit.previewUrl);
        if (hit.rigMetaRelPath) resolvedCastRigUrls.set(c.id, `/assets/3d_char_vault/${hit.rigMetaRelPath}`);
      }
    } else if (ref.toLowerCase().startsWith('new:')) {
      vaultId = sanitizeVaultId(ref.slice(4));
      vaultSource = 'new';
    } else {
      vaultId = sanitizeVaultId(`${parsed.meta.worldId}_${c.id}`);
      vaultSource = 'new';
    }

    const lookBriefCue = parsed.meta.lookBrief ? ` Era & Silhouette Brief: ${parsed.meta.lookBrief}.` : '';
    const subjectDesc = buildCleanStandeeSubject(c.visualEn || defaultDesc, !isQuadruped);
    assetSlots.push({
      slotKey: `cast:${c.id}`,
      slotType: 'cast',
      refId: c.id,
      label: `${c.name} (${sp === 'human' ? (effStyle === 'ai_stickman' ? 'stickman B6+' : 'human character') : sp}${autoPromotedCastIds.has(c.id) ? ' · auto-ai_25d' : ''})`,
      prompt: `Generate a single 2D cartoon character illustration: ${subjectDesc}.${lookBriefCue} Style: ${effectiveArtDir}. Pose: ${poseCue}. Centered full-body on a pure solid neon chroma green (#00FF00) background, zero text, zero ground shadow.`,
      relPath,
      status: initialStatus,
      paperCutOutline: true,
      vaultId,
      vaultSource,
      vaultScore,
      saveToVault: true,
      tags: c.tags,
      meta: {
        species: sp,
        color: c.color,
        outfit: c.outfit,
        hairStyle: c.hairStyle,
        hat: c.hat,
        facialHair: c.facialHair,
        heldItem: c.heldItem,
      },
    });
  }

  for (const prop of enrichedProps) {
    if (prop.tier === 2 && prop.source.startsWith('vault:')) {
      const vId = prop.source.slice('vault:'.length).trim();
      const entry = getCharVaultEntry(vId, 'cutout') || getCharVaultEntry(vId);
      assetSlots.push({
        slotKey: `cutout:${prop.id}`,
        slotType: 'cutout',
        refId: prop.id,
        stageId: prop.stageId,
        label: `Cutout (Kho): ${entry?.name || prop.id}`,
        prompt: entry?.prompt || vId,
        relPath: `cutouts/${prop.id}.png`,
        status: entry ? 'painted' : 'pending',
        paperCutOutline: true,
        vaultId: entry?.id || sanitizeVaultId(vId),
        vaultSource: entry ? 'reused' : 'new',
        vaultScore: entry ? 1.0 : undefined,
        saveToVault: false,
      });
    } else if (prop.tier === 2 && prop.source.startsWith('cutout:')) {
      const rawPrompt = prop.source.slice('cutout:'.length).trim();
      const relPath = `cutouts/${prop.id}.png`;
      const exists = Boolean(opts?.episodeDir && existsSync(resolve(opts.episodeDir, relPath)));
      const matches = searchCharVault({ query: `${prop.id} ${rawPrompt}`, kind: 'cutout', limit: 1 });
      const suggested = matches[0] && matches[0].score >= 0.86 ? matches[0] : null;
      const cleanCutout = buildCleanCutoutSubject(rawPrompt);
      const lookCue = parsed.meta.lookBrief ? ` Setting: ${parsed.meta.lookBrief}.` : '';
      assetSlots.push({
        slotKey: `cutout:${prop.id}`,
        slotType: 'cutout',
        refId: prop.id,
        stageId: prop.stageId,
        label: prop.autoPromotedFrom ? `Cutout (Auto-Promoted): ${prop.id}` : `Cutout: ${prop.id}`,
        prompt: `Generate a single isolated 2D cartoon prop illustration: ${cleanCutout}.${lookCue} ${DEFAULT_AI25D_CUTOUT_DIRECTION}`,
        relPath,
        status: exists ? 'painted' : 'pending',
        paperCutOutline: true,
        vaultId: suggested?.entry.id,
        vaultSource: suggested ? 'suggested' : 'new',
        vaultScore: suggested?.score,
        saveToVault: true,
      });
    }
  }

  for (const st of compiledStages) {
    if (st.muralPrompt) {
      const relPath = `murals/${st.id}_main.png`;
      const exists = Boolean(opts?.episodeDir && existsSync(resolve(opts.episodeDir, relPath)));
      assetSlots.push({
        slotKey: `mural:${st.id}`,
        slotType: 'mural',
        refId: st.id,
        stageId: st.id,
        label: `Biển hiệu / Tranh tường: ${st.id}`,
        prompt: `Generate a wide 16:9 2D illustrated wall mural / signage poster: ${st.muralPrompt}. Crisp vibrant editorial artwork, rich contrast, clean composition, fills entire frame edge-to-edge.`,
        relPath,
        status: exists ? 'painted' : 'pending',
        paperCutOutline: false,
      });
    }
    if (st.skyPrompt) {
      const relPath = `panoramas/${st.id}_sky.png`;
      const exists = Boolean(opts?.episodeDir && existsSync(resolve(opts.episodeDir, relPath)));
      const kitForStage = st.resolvedSetKitId ? resolvedSetKits[st.resolvedSetKitId] : null;
      const isGrounded = Boolean(kitForStage?.skyAndHorizon?.useGroundedSkybox);
      assetSlots.push({
        slotKey: `panorama:${st.id}`,
        slotType: 'panorama',
        refId: st.id,
        stageId: st.id,
        label: isGrounded ? `360° GroundedSkybox Panorama: ${st.id}` : `Phông nền 360°: ${st.id}`,
        prompt: isGrounded
          ? `Generate a seamless 360-degree equirectangular panoramic environment illustration: ${st.skyPrompt}. Clean level horizon at vertical center, matching ground terrain at bottom half and sky at top half, stylized 2D-in-3D editorial diorama lighting, zero text, zero people in foreground.`
          : `${st.skyPrompt}. Wide panoramic stylized atmospheric backdrop painting, soft cinematic lighting, clean horizon, no characters in foreground.`,
        relPath,
        status: exists ? 'painted' : 'pending',
        paperCutOutline: false,
      });
    }
  }

  // 5a-0. Full-Bleed Overscan State-Plate Asset Slots (`state_plate_25d` — A1–A8, B1–B6, B8)
  if (styleSpec.stageConfig.rendererMode === 'state_plate_25d' && styleSpec.dna) {
    const ratioLabel = parsed.meta.aspectRatio === '9:16' ? '9:16 vertical portrait' : '16:9 widescreen';
    for (const sc of parsed.scenes || []) {
      const pad = String(sc.id).padStart(2, '0');
      const actorNames = (sc.actors || [])
        .map((a) => `${a.id} (${a.pose || 'idle'}${a.emote && a.emote !== 'none' ? `, emote=${a.emote}` : ''})`)
        .join(', ');
      const sceneContext = [sc.beat, sc.emotion ? `mood=${sc.emotion}` : '', sc.narration].filter(Boolean).join(' — ').slice(0, 260);
      for (const variant of ['a', 'b'] as const) {
        const relPath = `plates/scene_${pad}_${variant}.png`;
        const exists = Boolean(opts?.episodeDir && existsSync(resolve(opts.episodeDir, relPath)));
        const poseDirective =
          variant === 'a'
            ? 'Opening beat pose (State A): establish the scene clearly with character in initial posture/expression.'
            : 'Climax/reaction beat pose (State B): keep the EXACT same background, camera framing, and character identity, shifting ONLY the character pose/expression and focal prop reaction for a crisp 4-frame pose_dissolve!';
        assetSlots.push({
          slotKey: `state_plate:s${pad}_${variant}`,
          slotType: 'state_plate',
          refId: `scene_${pad}_${variant}`,
          stageId: sc.stageId,
          label: `State Plate S${sc.id} (${variant.toUpperCase()}) · ${styleSpec.id}`,
          prompt: [
            `Generate a complete full-bleed edge-to-edge ${ratioLabel} illustration (ZERO borders, ZERO transparent cutout, ZERO text, ZERO watermarks).`,
            `STYLE (${styleSpec.id} · ${styleSpec.nameEn}): ${styleSpec.artDirectionLock}.`,
            `FROZEN CHARACTER DNA: ${styleSpec.dna.characterDnaAnchor}`,
            `ENVIRONMENT & LIGHTING: ${styleSpec.dna.environmentSpec}`,
            `SCENE ${sc.id} STORY BEAT: ${sceneContext}${actorNames ? ` | Cast on screen: ${actorNames}` : ''}.`,
            poseDirective,
            `NEGATIVE CONSTRAINTS: ${styleSpec.dna.negativeConstraints}`,
          ].join(' '),
          relPath,
          status: exists ? 'painted' : 'pending',
          paperCutOutline: false,
        });
      }
    }
  }

  // 5a. Word-Timed Narrator Cutaway / Illustration Asset Slots (`iart-ai/b-roll-skills`)
  const compiledCutaways: WorldDslCutaway[] = (parsed.cutaways || []).map((cw) => {
    const relPath = `cutaways/${cw.id}.png`;
    const exists = Boolean(opts?.episodeDir && existsSync(resolve(opts.episodeDir, relPath)));
    const lookCue = parsed.meta.lookBrief ? ` Visual style: ${parsed.meta.lookBrief}.` : '';
    assetSlots.push({
      slotKey: `cutaway:${cw.id}`,
      slotType: 'cutaway',
      refId: cw.id,
      label: `Minh họa Narrator S${cw.sceneId}: ${cw.caption || cw.id}`,
      prompt: `Generate a clean, bold editorial 2D explainer illustration (fills entire frame edge-to-edge): ${cw.prompt}.${lookCue} Crisp flat cel-shading, bold ink outlines (#111827), high legibility, clean composition, no cluttered watermark or gibberish text.`,
      relPath,
      status: exists ? 'painted' : 'pending',
      paperCutOutline: false,
    });
    return {
      ...cw,
      resolvedImageUrl: exists ? `/ep/${relPath}` : undefined,
    };
  });

  // 5b. Auto-diversify vector_pro face archetypes (headShape, eyeStyle, browStyle) if omitted in DSL
  const HEAD_POOL: CharacterHeadShape[] = ['asymmetric_meme', 'bean_tall', 'square_jaw', 'pear_chubby', 'round_classic'];
  const EYE_POOL: CharacterEyeStyle[] = ['wide_curious', 'heavy_lid_smug', 'sharp_focused', 'tired_deadpan', 'expressive_oval', 'dot_classic'];
  const BROW_POOL: CharacterBrowStyle[] = ['asymmetric_meme', 'arched_curious', 'thick_stern', 'flat_deadpan', 'normal'];

  const castWithFaceDna = parsed.cast.map((c, idx) => ({
    ...c,
    headShape: c.headShape || HEAD_POOL[idx % HEAD_POOL.length],
    eyeStyle: c.eyeStyle || EYE_POOL[idx % EYE_POOL.length],
    browStyle: c.browStyle || BROW_POOL[idx % BROW_POOL.length],
    inkStyle: c.inkStyle || 'bold_meme',
  }));

  // 5c. Run 0-Token Storyboard Continuity Linter (`MovieAgent`) & Build Director Proposal Board
  const continuityWarningsByScene = lintWorldStoryboardContinuity(parsed, enrichedProps);
  for (const [, sceneWarns] of continuityWarningsByScene) {
    warnings.push(...sceneWarns);
  }

  const classifyPropOrigin = (p: (typeof enrichedProps)[number]): 'GLB' | 'GADGET' | 'CUTOUT' | 'AUTO_PROMOTED_CUTOUT' | 'VAULT' | 'CUSTOM' => {
    if (p.autoPromotedFrom) return 'AUTO_PROMOTED_CUTOUT';
    if (p.tier === 3) return 'CUSTOM';
    if (p.resolvedGadget) return 'GADGET';
    if (p.resolvedGlbUrl) return 'GLB';
    if (p.source.startsWith('vault:')) return 'VAULT';
    return 'CUTOUT';
  };

  const directorBoardScenes: DirectorBoardSceneRow[] = parsed.scenes.map((sc) => {
    const camKey = `s${sc.id}_${sc.cameraPreset}`;
    const plan = cameraPlans[camKey];
    const c1 = plan?.cuts[0];
    const c2 = plan?.cuts[1];
    const visibleProps = enrichedProps
      .filter((p) => p.stageId === sc.stageId && (!p.visibleScenes || p.visibleScenes.includes(sc.id)))
      .map((p) => ({
        id: p.id,
        origin: classifyPropOrigin(p),
        label: p.autoPromotedFrom || p.resolvedGadget || p.resolvedAssetId || p.source.replace(/^cutout:/, '').slice(0, 60),
      }));
    const heroProp = sc.cameraTarget
      ? enrichedProps.find((p) => p.id === sc.cameraTarget && p.stageId === sc.stageId)
      : enrichedProps.find((p) => p.stageId === sc.stageId && p.tier === 2 && (!p.visibleScenes || p.visibleScenes.includes(sc.id))) ||
        enrichedProps.find((p) => p.stageId === sc.stageId && (!p.visibleScenes || p.visibleScenes.includes(sc.id)));
    const sceneWarns: string[] = [...(continuityWarningsByScene.get(sc.id) ?? [])];
    if (!heroProp && !compiledCutaways.some((cw) => cw.sceneId === sc.id)) {
      sceneWarns.push('Không có Hero Prop hoặc Cutaway rõ ràng cho cảnh này.');
    }
    const c1Dist = c1 ? extractEffectiveDist(c1.params) : 6.0;
    const c2Dist = c2 ? extractEffectiveDist(c2.params) : 6.0;
    const c1Size: CameraShotSize = c1?.shotSize || getPresetShotSize(c1?.preset || sc.cameraPreset);
    const c2Size: CameraShotSize | undefined = c2 ? c2.shotSize || getPresetShotSize(c2.preset) : undefined;
    return {
      sceneId: sc.id,
      stageId: sc.stageId,
      beat: sc.beat,
      narration: sc.narration,
      heroPropId: heroProp?.id,
      heroPropSource: heroProp ? (heroProp.autoPromotedFrom || heroProp.source) : undefined,
      heroPropOrigin: heroProp ? classifyPropOrigin(heroProp) : 'NONE',
      visibleProps,
      cut1: { preset: c1?.preset || sc.cameraPreset, shotSize: c1Size, distance: c1Dist },
      ...(c2 && c2Size ? { cut2: { preset: c2.preset, shotSize: c2Size, distance: c2Dist, atRatio: c2.atRatio } } : {}),
      shotSizeContrast: c2Size ? `${c1Size} (${c1Dist}m) -> ${c2Size} (${c2Dist}m)` : `${c1Size} (${c1Dist}m)`,
      actors: (solved.sceneActorTransforms[sc.id] ?? []).map((a) => a.id),
      warnings: sceneWarns,
    };
  });

  const directorBoard: DirectorProposalBoard = {
    version: '5.5',
    title: parsed.meta.title,
    lookBrief: parsed.meta.lookBrief,
    characterStyle,
    castSummary: castWithFaceDna.map((c) => ({
      id: c.id,
      name: c.name,
      species: c.species || 'human',
      headShape: c.headShape,
      eyeStyle: c.eyeStyle,
      outfit: c.outfit,
      hairStyle: c.hairStyle,
      color: c.color,
      customParts: [c.hairStyle, c.hat, c.facialHair, c.outfit, c.heldItem].filter(
        (v): v is string => Boolean(v && allCustomCharParts[v]),
      ),
    })),
    autoPromotedProps,
    warnings: [...warnings],
    scenes: directorBoardScenes,
  };

  const worldPlan: CompiledWorldPlan = {
    version: '4.0-declarative',
    worldId: parsed.meta.worldId,
    aspectRatio: parsed.meta.aspectRatio,
    characterStyle,
    artStyle: parsed.meta.artStyle || styleSpec.artDirectionLock,
    storyStyle,
    storyMode,
    ...(hostVaultId ? { hostVaultId } : {}),
    styleConfig: styleSpec.stageConfig,
    captionStyle: styleSpec.captionStyle,
    stages: compiledStages,
    setKits: resolvedSetKits,
    props: enrichedProps.map((p) => ({
      id: p.id,
      stageId: p.stageId,
      source: p.source,
      tier: p.tier,
      placement: p.placement,
      scale: p.scale,
      ...(p.sizeHint ? { sizeHint: p.sizeHint } : {}),
      ...(p.propClass ? { propClass: p.propClass } : {}),
      ...(p.targetHeight !== undefined ? { targetHeight: p.targetHeight } : {}),
      ...(p.groundDecal ? { groundDecal: true } : {}),
      color: p.color,
      params: p.params,
      visibleScenes: p.visibleScenes,
      anim: p.anim,
      resolvedGlbUrl: p.resolvedGlbUrl,
      resolvedAssetId: p.resolvedAssetId,
      resolvedGadget: p.resolvedGadget,
      resolvedCutoutUrl: p.resolvedCutoutUrl,
      ...(p.autoPromotedFrom ? { autoPromotedFrom: p.autoPromotedFrom } : {}),
      transform: solved.propTransforms.get(p.id)!,
      laneInstances: solved.laneInstancesByProp.get(p.id),
    })),
    crowds: parsed.crowds.map((c) => ({
      ...c,
      instances: solved.crowdInstancesById.get(c.id) ?? [],
    })),
    callouts: compiledCallouts,
    cutaways: compiledCutaways,
    sceneActorTransforms: solved.sceneActorTransforms,
    cameraPlans,
    assetSlots,
    customCharParts: Object.keys(allCustomCharParts).length > 0 ? allCustomCharParts : undefined,
    customProps: parsed.customProps,
    directorBoard,
    solverReport: {
      ...solved.report,
      occlusionAdjustedCams,
      roomClampedCams,
      autoPromotedCutouts,
    },
  };

  // 6. Emit standard `script.json` (100% compatible with audio:preview, sheet, render:2d3d, master & Tab 3!)
  const isEn = parsed.meta.language === 'en';
  const malePool = isEn ? EN_MALE_VOICES : VI_MALE_VOICES;
  const femalePool = isEn ? EN_FEMALE_VOICES : VI_FEMALE_VOICES;
  let maleCursor = 0;
  let femaleCursor = 0;
  const castObj: Record<string, Record<string, unknown>> = {};
  const castVoiceDefaults: Record<string, string> = {};

  castWithFaceDna.forEach((c) => {
    const spriteRel = `cast/${c.id}.png`;
    const rigRel = `cast/${c.id}.rig.json`;
    const hasPaintedSprite = Boolean(opts?.episodeDir && existsSync(resolve(opts.episodeDir, spriteRel)));
    const hasRigMeta = Boolean(opts?.episodeDir && existsSync(resolve(opts.episodeDir, rigRel)));
    const spriteUrl = hasPaintedSprite ? `/ep/${spriteRel}` : resolvedCastSpriteUrls.get(c.id);
    const rigMetaUrl = hasRigMeta ? `/ep/${rigRel}` : resolvedCastRigUrls.get(c.id);
    const effStyle = autoPromotedCastIds.has(c.id) ? 'ai_25d' : (c.characterStyle || characterStyle);
    const gender = inferCastGender(c);
    const assignedVoice =
      c.voice ||
      (gender === 'female'
        ? femalePool[femaleCursor++ % femalePool.length]
        : malePool[maleCursor++ % malePool.length]);
    castVoiceDefaults[c.id] = assignedVoice;

    castObj[c.id] = {
      name: c.name,
      bodyType: c.bodyType,
      outfit: c.outfit,
      hairStyle: c.hairStyle,
      headShape: c.headShape,
      eyeStyle: c.eyeStyle,
      browStyle: c.browStyle,
      inkStyle: c.inkStyle,
      ...(c.hairColor ? { hairColor: c.hairColor } : {}),
      ...(c.hat ? { hat: c.hat } : {}),
      ...(c.facialHair ? { facialHair: c.facialHair } : {}),
      ...(c.heldItem ? { heldItem: c.heldItem } : {}),
      shirtColor: c.color,
      color: c.color,
      species: c.species || 'human',
      visualEn: c.visualEn,
      characterStyle: effStyle,
      ...(c.assetRef ? { assetRef: c.assetRef } : {}),
      ...(c.tags ? { tags: c.tags } : {}),
      ...(spriteUrl ? { spriteUrl } : {}),
      ...(rigMetaUrl ? { rigMetaUrl } : {}),
      voice: assignedVoice,
    };
  });

  const maxDur = parsed.meta.targetDurationSec <= 60 ? Math.min(59.5, parsed.meta.targetDurationSec) : parsed.meta.targetDurationSec;
  const narratorVoice = parsed.meta.voice || (isEn ? 'en-US-AndrewNeural' : 'Minh Đức');
  const script: Record<string, unknown> = {
    title: parsed.meta.title,
    engine: 'threejs-2d3d',
    world: 'declarative',
    worldVersion: '4.0-declarative',
    worldId: parsed.meta.worldId,
    characterStyle,
    artStyle: parsed.meta.artStyle || styleSpec.artDirectionLock,
    storyStyle,
    storyMode,
    ...(hostVaultId ? { hostVaultId } : {}),
    styleConfig: styleSpec.stageConfig,
    captionStyle: styleSpec.captionStyle,
    aspectRatio: parsed.meta.aspectRatio,
    width: parsed.meta.aspectRatio === '16:9' ? 1920 : 1080,
    height: parsed.meta.aspectRatio === '16:9' ? 1080 : 1920,
    language: parsed.meta.language,
    ttsEngine: parsed.meta.ttsEngine ?? (isEn ? 'edge' : 'vieneu'),
    voice: narratorVoice,
    voice_defaults: {
      narrator: narratorVoice,
      ...castVoiceDefaults,
      rate: '1.0',
    },
    bgm: parsed.meta.bgm || 'cc0_curious_lofi.wav',
    targetDurationSec: parsed.meta.targetDurationSec,
    maxDurationSec: maxDur,
    cast: castObj,
    scenes: parsed.scenes.map((sc) => {
      const camKey = `s${sc.id}_${sc.cameraPreset}`;
      const scActors = solved.sceneActorTransforms[sc.id] ?? [];
      const sceneSpeaker = sc.speaker || 'narrator';
      const speechSegments = splitMultiSpeakerNarration(sc.narration, sceneSpeaker, parsed.cast);

      // Compute first non-narrator dialogue actor & exact starting word index (NEVER hardcode 0 when narrator leads!)
      let firstDialogueActor: string | undefined;
      let dialogueStartWordIndex: number | undefined;
      let wordOffset = 0;
      for (const seg of speechSegments) {
        if (!firstDialogueActor && seg.speakerId !== 'narrator' && castObj[seg.speakerId]) {
          firstDialogueActor = seg.speakerId;
          dialogueStartWordIndex = wordOffset;
        }
        wordOffset += seg.text.trim().split(/\s+/).filter(Boolean).length;
      }

      const actors = scActors.map((a) => ({
        id: a.id,
        x: a.x,
        y: a.y,
        z: a.z,
        ...(a.toX !== undefined ? { toX: a.toX, toY: a.toY, toZ: a.toZ } : {}),
        facing: a.facing === 'left' ? -0.45 : a.facing === 'right' ? 0.45 : 0,
        armPose: a.pose || 'idle',
        ...(a.moveEndPose ? { moveEndPose: a.moveEndPose } : {}),
        ...(a.emote ? { emote: a.emote } : {}),
        emotion: sc.emotion || 'normal',
      }));
      return {
        id: sc.id,
        beat: sc.beat,
        location: sc.stageId,
        camera: camKey,
        speaker: sceneSpeaker,
        emotion: sc.emotion || 'normal',
        sfx: sc.sfx || 'none',
        crowdHint: sc.crowdHint || undefined,
        ...(firstDialogueActor ? { dialogueActor: firstDialogueActor, dialogueStartWordIndex } : {}),
        ...(speechSegments.length > 0 ? { speechSegments } : {}),
        actors,
        narration: sc.narration,
      };
    }),
  };

  return {
    script,
    worldPlan,
    directorBoard,
    warnings,
    stats: {
      scenes: parsed.scenes.length,
      glbResolved,
      gadgetsUsed,
      cutoutsQueued,
      autoPromotedCutouts,
      customPropsValidated,
      overlaps: solved.report.overlapCount,
      setKitsResolved: Object.keys(resolvedSetKits).length,
      newSetKitsSaved,
      assetSlotsQueued: assetSlots.length,
    },
  };
}
