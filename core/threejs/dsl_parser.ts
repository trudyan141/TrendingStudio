/**
 * Ultra-Compact Pipe-Delimited WORLD-DSL v4 Parser & Surgical Patcher (`core/threejs/dsl_parser.ts`)
 *
 * Backward-compatible with WORLD-DSL v3 + full Cinema Engine v4 extensions:
 *   META|<Title>|<world_id>|<vi|en>|<9:16|16:9>|<durSec>|[bgm=...]|[voice=...]|[style=ai_25d|vector_pro]|[art=...]
 *   STAGE|<stageId>|<mood>|<set:kit_id | set:new:kit_id | legacyBackdrop>|<groundMat>|[particles=#hex]|[muralTitle=...]|[muralPrompt=...]|[skyPrompt=...]
 *   SET_KIT_SPEC|<Single-line JSON SetKitBlueprint for any `set:new:<kit_id>` stage>
 *   SPLIT|<stageId>|<leftTitle>|<rightTitle>|[leftSub=...]|[rightSub=...]|[leftColor=#hex]|[rightColor=#hex]
 *   CAST|<id>|<name>|<bodyType>|<outfit>|<hairStyle>|<hexColor>|[species=human|cat|dog|rat|robot|bird|object]|[visual=...]|[voice=...]
 *   PROP|<id>|<stageId>|<glb query | gadget:name | prefab:name | cutout:prompt | custom:rel.js>|<placement>|[scale=1]|[color=#hex]|[params=k:v,k2:v2]|[scenes=1,2]
 *   CROWD|<id>|<stageId>|<count>|<placement>|[style=commuters|spectators|workers|panic|bleachers]
 *   CALLOUT|<sceneId>|<text>|[style=alert|info|success|gold|neon]|[sub=...]|[target=propId]
 *   S1|<stageId>|<beat>|<camPreset[+cut2Preset][@target]>|<speaker|narrator>|<emotion>|<sfx>|<actorSpec;...>|Spoken line
 *
 * Actor Blocking & Emote mini-DSL:
 *   hero@GROUND(-1.2,0.8)->GROUND(0.1,0.6):walk->talk:front:emote=exclaim
 */
import { normalizeStoryModeId, normalizeStoryStyleId } from './story_styles.js';
import {
  BUILTIN_HAIR_STYLES,
  BUILTIN_OUTFITS,
  BUILTIN_SPECIES,
} from './character_vault.js';
import type {
  CastSpecies,
  CharacterBrowStyle,
  CharacterEyeStyle,
  CharacterHeadShape,
  CharPartSpec,
  CharacterStyleMode,
  ParsedWorldDsl,
  SetFloorMaterial,
  SetKitBlueprint,
  SpatialPlacementSpec,
  WorldDslCallout,
  WorldDslCastMember,
  WorldDslCrowd,
  WorldDslCutaway,
  WorldDslMeta,
  WorldDslProp,
  WorldDslScene,
  WorldDslSceneActor,
  WorldDslStage,
} from './types.js';

const VALID_BODY = new Set<WorldDslCastMember['bodyType']>(['tall', 'chubby', 'slim', 'short', 'normal']);
const VALID_HEAD_SHAPES = new Set<CharacterHeadShape>(['round_classic', 'bean_tall', 'square_jaw', 'pear_chubby', 'asymmetric_meme']);
const VALID_EYE_STYLES = new Set<CharacterEyeStyle>(['dot_classic', 'heavy_lid_smug', 'wide_curious', 'sharp_focused', 'tired_deadpan', 'expressive_oval']);
const VALID_BROW_STYLES = new Set<CharacterBrowStyle>(['normal', 'asymmetric_meme', 'thick_stern', 'arched_curious', 'flat_deadpan']);
const VALID_OUTFIT = new Set<string>(BUILTIN_OUTFITS);
const VALID_HAIR = new Set<string>(BUILTIN_HAIR_STYLES);
const VALID_SPECIES = new Set<CastSpecies>(BUILTIN_SPECIES);
const VALID_BACKDROP = new Set<WorldDslStage['backdrop']>([
  'london_city', 'alpine_valley', 'suburban_town', 'industrial_airfield', 'coastal_cliff', 'indoor', 'none',
]);
const VALID_GROUND = new Set<SetFloorMaterial>([
  'asphalt', 'pavement', 'brick', 'wood', 'turf', 'metal', 'tile', 'cobblestone', 'marble',
]);

function stripQuotes(s: string): string {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    return t.slice(1, -1).trim();
  }
  return t;
}

function parseKvTokens(tokens: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of tokens) {
    const t = raw.trim();
    const eq = t.indexOf('=');
    if (eq > 0) {
      out[t.slice(0, eq).trim().toLowerCase()] = stripQuotes(t.slice(eq + 1));
    }
  }
  return out;
}

function parseParamsString(raw?: string): Record<string, unknown> {
  if (!raw) return {};
  const out: Record<string, unknown> = {};
  for (const pair of raw.split(',')) {
    const idx = pair.indexOf(':');
    if (idx <= 0) continue;
    const k = pair.slice(0, idx).trim();
    const v = stripQuotes(pair.slice(idx + 1));
    if (/^-?\d+(\.\d+)?$/.test(v)) out[k] = Number(v);
    else if (v === 'true') out[k] = true;
    else if (v === 'false') out[k] = false;
    else out[k] = v;
  }
  return out;
}

export function parsePlacementSpec(raw: string): SpatialPlacementSpec {
  const s = (raw || 'GROUND').trim();
  const m = s.match(/^([A-Z_]+)\s*(?:\(([^)]*)\))?$/i);
  if (!m) return { kind: 'GROUND' };
  const kind = m[1].toUpperCase() as SpatialPlacementSpec['kind'];
  const args = (m[2] ?? '')
    .split(',')
    .map((a) => a.trim())
    .filter(Boolean);

  const num = (v?: string): number | undefined => {
    if (v === undefined) return undefined;
    const n = Number(v);
    return Number.isFinite(n) ? n : undefined;
  };

  switch (kind) {
    case 'AT':
      return { kind: 'AT', x: num(args[0]) ?? 0, y: num(args[1]) ?? 0, z: num(args[2]) ?? 0, rotYDeg: num(args[3]) };
    case 'GROUND':
      return { kind: 'GROUND', x: num(args[0]), z: num(args[1]), rotYDeg: num(args[2]) };
    case 'ON_TOP':
      return { kind: 'ON_TOP', targetId: args[0], x: num(args[1]), z: num(args[2]), rotYDeg: num(args[3]) };
    case 'BEHIND':
    case 'IN_FRONT':
    case 'LEFT_OF':
    case 'RIGHT_OF':
      return { kind, targetId: args[0], distance: num(args[1]) ?? 0.65, rotYDeg: num(args[2]) };
    case 'LANE_FLOW':
      return {
        kind: 'LANE_FLOW',
        axis: args[0]?.toLowerCase() === 'z' ? 'z' : 'x',
        lanePos: num(args[1]) ?? 2.6,
        count: num(args[2]) ?? 3,
        direction: num(args[3]) === -1 ? -1 : 1,
        speed: num(args[4]) ?? 1.8,
      };
    case 'CROWD_ARC':
      return {
        kind: 'CROWD_ARC',
        targetId: args[0] && !/^-?\d/.test(args[0]) ? args[0] : undefined,
        radius: num(args[0] && /^-?\d/.test(args[0]) ? args[0] : args[1]) ?? 3.6,
        arcSpreadDeg: num(args[2]) ?? 110,
      };
    default:
      return { kind: 'GROUND' };
  }
}

function parseActorList(raw: string): WorldDslSceneActor[] {
  const s = (raw || '').trim();
  if (!s || s.toLowerCase() === 'none' || s === '-') return [];
  const out: WorldDslSceneActor[] = [];
  for (const part of s.split(';')) {
    const clean = part.trim();
    if (!clean) continue;
    // Supports:
    //   hero@GROUND(-0.9,0.8):talk:front
    //   hero@GROUND(-1.3,0.9)->GROUND(0.1,0.6):walk->talk:front:emote=exclaim
    const segments = clean.split(':').map((x) => x.trim());
    const left = segments[0] || '';
    const poseRaw = segments[1] || 'idle';
    let facingRaw = 'front';
    let emoteRaw: WorldDslSceneActor['emote'] = 'none';

    for (const seg of segments.slice(2)) {
      if (seg.toLowerCase().startsWith('emote=')) {
        emoteRaw = seg.slice(6).trim().toLowerCase() as WorldDslSceneActor['emote'];
      } else if (['front', 'left', 'right', 'back'].includes(seg.toLowerCase())) {
        facingRaw = seg.toLowerCase();
      }
    }

    const atIdx = left.indexOf('@');
    const id = (atIdx > 0 ? left.slice(0, atIdx) : left).trim();
    let placement: SpatialPlacementSpec = { kind: 'GROUND' };
    let moveTo: SpatialPlacementSpec | undefined;

    if (atIdx > 0) {
      const placeStr = left.slice(atIdx + 1).trim();
      const arrowIdx = placeStr.indexOf('->');
      if (arrowIdx > 0) {
        placement = parsePlacementSpec(placeStr.slice(0, arrowIdx));
        moveTo = parsePlacementSpec(placeStr.slice(arrowIdx + 2));
      } else {
        placement = parsePlacementSpec(placeStr);
      }
    }

    const poseParts = poseRaw.split('->').map((x) => x.trim());
    const pose = (poseParts[0] || 'idle') as WorldDslSceneActor['pose'];
    const moveEndPose = poseParts[1] ? (poseParts[1] as WorldDslSceneActor['pose']) : undefined;
    const facing = facingRaw as WorldDslSceneActor['facing'];
    if (id) {
      out.push({
        id,
        placement,
        moveTo,
        pose,
        moveEndPose,
        facing,
        emote: emoteRaw !== 'none' ? emoteRaw : undefined,
      });
    }
  }
  return out;
}

export function extractWorldDslFromText(rawText: string): string {
  const text = String(rawText ?? '').trim();
  const fenced = text.match(/```(?:text|dsl|world|txt)?\s*\n([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : text;
  const lines = candidate
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('//'));
  const startIdx = lines.findIndex((l) => /^META\|/i.test(l));
  if (startIdx === -1) {
    throw new Error('Không tìm thấy dòng META| trong WORLD-DSL.');
  }
  return lines.slice(startIdx).join('\n');
}

export function parseWorldDsl(dslText: string): ParsedWorldDsl {
  const lines = dslText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith('//'));

  let meta: WorldDslMeta = {
    title: 'Untitled 3D Episode',
    worldId: 'declarative_world',
    language: 'vi',
    aspectRatio: '9:16',
    targetDurationSec: 45,
    ttsEngine: 'vieneu',
    characterStyle: 'vector_pro',
  };
  const stages: WorldDslStage[] = [];
  const cast: WorldDslCastMember[] = [];
  const props: WorldDslProp[] = [];
  const crowds: WorldDslCrowd[] = [];
  const scenes: WorldDslScene[] = [];
  const callouts: WorldDslCallout[] = [];
  const cutaways: WorldDslCutaway[] = [];
  const newSetKits: Array<Partial<SetKitBlueprint> & { id: string }> = [];
  const newCharParts: CharPartSpec[] = [];
  const customProps: Array<{ id: string; modulePath: string }> = [];

  for (const line of lines) {
    // Handle SET_KIT_SPEC|<JSON> BEFORE splitting on `|` (JSON may contain pipes in text)
    if (/^SET_KIT_SPEC\|/i.test(line)) {
      const jsonStr = line.slice(line.indexOf('|') + 1).trim();
      try {
        const spec = JSON.parse(jsonStr) as Partial<SetKitBlueprint> & { id?: string };
        if (spec && typeof spec === 'object') {
          const kitId = String(spec.id || spec.name || `custom_kit_${newSetKits.length + 1}`)
            .toLowerCase()
            .replace(/[^a-z0-9_]+/g, '_');
          newSetKits.push({ ...spec, id: kitId });
        }
      } catch {
        // Ignore malformed inline spec gracefully
      }
      continue;
    }

    // Handle CHAR_PART_SPEC|<JSON> for Self-Growing Vector 2D Pro v5 Character Parts
    if (/^CHAR_PART_SPEC\|/i.test(line)) {
      const jsonStr = line.slice(line.indexOf('|') + 1).trim();
      try {
        const spec = JSON.parse(jsonStr) as Partial<CharPartSpec>;
        if (spec && typeof spec === 'object' && spec.id && spec.slot && Array.isArray(spec.shapes)) {
          newCharParts.push({
            id: String(spec.id).toLowerCase().replace(/[^a-z0-9_]+/g, '_'),
            slot: spec.slot,
            name: spec.name,
            tags: Array.isArray(spec.tags) ? spec.tags.map(String) : [],
            shapes: spec.shapes,
          });
        }
      } catch {
        // Ignore malformed inline part spec gracefully
      }
      continue;
    }

    const cols = line.split('|').map((c) => c.trim());
    const tag = cols[0]?.toUpperCase() ?? '';

    if (tag === 'LOOK_BRIEF') {
      meta.lookBrief = cols.slice(1).join(' | ').trim();
    } else if (tag === 'META') {
      const kv = parseKvTokens(cols.slice(1));
      const langRaw = (kv.lang || kv.language || cols[3] || 'vi').toLowerCase();
      const lang: 'vi' | 'en' = langRaw.startsWith('en') ? 'en' : 'vi';
      const aspectRaw = kv.aspect || kv.aspectratio || cols[4] || '9:16';
      const aspectRatio: '9:16' | '16:9' = aspectRaw === '16:9' ? '16:9' : '9:16';
      const dur = Number(kv.dur || kv.duration || cols[5] || 45);
      const styleRaw = (kv.style || kv.characterstyle || 'vector_pro').toLowerCase();
      const characterStyle: CharacterStyleMode =
        styleRaw === 'ai_25d'
          ? 'ai_25d'
          : styleRaw === 'ai_stickman' || styleRaw === 'stickman'
            ? 'ai_stickman'
            : 'vector_pro';
      const storyStyleRaw = kv.storystyle || kv.story || undefined;
      const storyModeRaw = kv.storymode || kv.mode || undefined;
      const hostVaultRaw = kv.host || kv.hostvault || kv.hostvaultid || undefined;
      meta = {
        title: kv.title || cols[1] || meta.title,
        worldId: (kv.world || kv.worldid || cols[2] || 'declarative_world').toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        language: lang,
        aspectRatio,
        targetDurationSec: Number.isFinite(dur) && dur >= 8 && dur <= 1200 ? Math.round(dur) : 45,
        bgm: kv.bgm || undefined,
        voice: kv.voice || undefined,
        ttsEngine: lang === 'en' ? 'edge' : 'vieneu',
        characterStyle,
        artStyle: kv.art || kv.artstyle || undefined,
        storyStyle: storyStyleRaw ? normalizeStoryStyleId(storyStyleRaw) : undefined,
        storyMode: storyModeRaw ? normalizeStoryModeId(storyModeRaw) : undefined,
        hostVaultId: hostVaultRaw ? hostVaultRaw.replace(/^vault:/i, '').trim() : undefined,
        lookBrief: kv.lookbrief || kv.era || meta.lookBrief,
      };
    } else if (tag === 'STAGE') {
      const kv = parseKvTokens(cols.slice(3));
      const id = (cols[1] || `stage_${stages.length + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const mood = cols[2] || 'crisp_daylight';
      const col3 = (cols[3] || 'suburban_town').trim();
      let setKit: string | undefined = kv.set || kv.setkit || undefined;
      let skyPrompt: string | undefined = kv.skyprompt || kv.panorama || undefined;
      let rawBd = col3.toLowerCase() as WorldDslStage['backdrop'];
      if (col3.toLowerCase().startsWith('set:')) {
        const rawSetVal = col3.slice(4).trim();
        if (rawSetVal.toLowerCase().startsWith('ai_panorama:')) {
          setKit = 'ai_panorama';
          const inlineSky = rawSetVal.slice('ai_panorama:'.length).trim();
          if (inlineSky && !skyPrompt) skyPrompt = inlineSky;
        } else {
          setKit = rawSetVal;
        }
        rawBd = 'suburban_town';
      }
      const rawGr = (cols[4] && !cols[4].includes('=') ? cols[4] : kv.ground || 'pavement').toLowerCase() as SetFloorMaterial;
      stages.push({
        id,
        mood,
        backdrop: VALID_BACKDROP.has(rawBd) ? rawBd : 'suburban_town',
        groundMaterial: VALID_GROUND.has(rawGr) ? rawGr : 'pavement',
        groundColor: kv.color,
        particles: kv.particles,
        setKit,
        muralTitle: kv.muraltitle || kv.sign || undefined,
        muralPrompt: kv.muralprompt || kv.mural || undefined,
        skyPrompt,
      });
    } else if (tag === 'SPLIT') {
      const stageId = (cols[1] || stages[0]?.id || 'main').toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const leftTitle = stripQuotes(cols[2] || 'OPTION A');
      const rightTitle = stripQuotes(cols[3] || 'OPTION B');
      const kv = parseKvTokens(cols.slice(4));
      const st = stages.find((s) => s.id === stageId);
      if (st) {
        st.splitCompare = {
          leftTitle,
          rightTitle,
          leftSubtitle: kv.leftsub || kv.lsub || undefined,
          rightSubtitle: kv.rightsub || kv.rsub || undefined,
          leftColor: kv.leftcolor || '#ef4444',
          rightColor: kv.rightcolor || '#10b981',
        };
      }
    } else if (tag === 'CUTAWAY') {
      // CUTAWAY|S<n>|<startRatio>-<endRatio>|illustration:<EN prompt>|[caption=...]
      const sceneId = Number(String(cols[1] || '1').replace(/^s/i, ''));
      const rangeStr = (cols[2] || '0.0-0.55').trim();
      const rangeParts = rangeStr.split('-').map((x) => Number(x.trim()));
      const startRatio = Number.isFinite(rangeParts[0]) ? Math.max(0, Math.min(0.95, rangeParts[0])) : 0.0;
      const endRatio = Number.isFinite(rangeParts[1]) ? Math.max(startRatio + 0.05, Math.min(1.0, rangeParts[1])) : Math.min(1.0, startRatio + 0.5);
      const rawPromptCol = stripQuotes(cols[3] || '');
      const prompt = rawPromptCol.replace(/^illustration:/i, '').trim();
      const kv = parseKvTokens(cols.slice(4));
      if (prompt && Number.isFinite(sceneId)) {
        cutaways.push({
          id: `cw_s${sceneId}_${cutaways.length + 1}`,
          sceneId,
          startRatio: Number(startRatio.toFixed(3)),
          endRatio: Number(endRatio.toFixed(3)),
          prompt,
          caption: kv.caption || kv.label || undefined,
        });
      }
    } else if (tag === 'CALLOUT') {
      const sceneId = Number(String(cols[1] || '1').replace(/^s/i, ''));
      const text = stripQuotes(cols[2] || '');
      const kv = parseKvTokens(cols.slice(3));
      if (text && Number.isFinite(sceneId)) {
        callouts.push({
          sceneId,
          text,
          subtitle: kv.sub || kv.subtitle || undefined,
          style: (kv.style as WorldDslCallout['style']) || 'alert',
          targetId: kv.target || undefined,
        });
      }
    } else if (tag === 'CAST') {
      const kv = parseKvTokens(cols.slice(5));
      const id = (cols[1] || `char_${cast.length + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const name = cols[2] || id;
      const bodyRaw = (cols[3] || 'normal').toLowerCase() as WorldDslCastMember['bodyType'];
      const outfitRaw = (cols[4] || 'hoodie').toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const hairRaw = (cols[5] && !cols[5].includes('=') ? cols[5] : kv.hair || 'side_part')
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_');
      const color = cols[6] && cols[6].startsWith('#') ? cols[6] : kv.color || '#3b82f6';
      const spRaw = (kv.species || '').toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
      // Preserve ANY explicit custom species (e.g. goat, dinosaur, shark, alien) — NEVER coerce to 'human'!
      let species: CastSpecies = spRaw ? (VALID_SPECIES.has(spRaw as CastSpecies) ? (spRaw as CastSpecies) : spRaw) : 'human';
      if (species === 'human' && !spRaw) {
        const hay = `${id} ${name} ${kv.visual || ''}`.toLowerCase();
        if (/\b(cow|bò|bo sua|bò sữa|calf|bull|ox|trâu)\b/.test(hay)) species = 'cow';
        else if (/\b(goat|dê|de trang|billy goat)\b/.test(hay)) species = 'goat';
        else if (/\b(horse|ngựa|ngua|pony|donkey|lừa)\b/.test(hay)) species = 'horse';
        else if (/\b(dinosaur|khủng long|t-rex|trex)\b/.test(hay)) species = 'dinosaur';
        else if (/\b(shark|cá mập|whale|cá voi|octopus|bạch tuộc)\b/.test(hay)) species = 'shark';
        else if (/\b(elephant|voi|bear|gấu|fox|cáo|rabbit|thỏ|monkey|khỉ|turtle|rùa|sheep|cừu|pig|lợn|heo)\b/.test(hay)) {
          const m = hay.match(/\b(elephant|bear|fox|rabbit|monkey|turtle|sheep|pig)\b/);
          species = m ? m[1] : 'animal';
        }
        else if (/\b(alien|người ngoài hành tinh|extraterrestrial)\b/.test(hay)) species = 'alien';
        else if (/\b(ogre|giant|khổng lồ|khong lo|troll|orc|quái vật)\b/.test(hay)) species = 'ogre';
        else if (/\b(dragon|rồng|rong)\b/.test(hay)) species = 'dragon';
        else if (/\b(cat|mèo|meo|kitten)\b/.test(hay)) species = 'cat';
        else if (/\b(rat|mouse|chuột|chuot)\b/.test(hay)) species = 'rat';
        else if (/\b(dog|chó|cho|puppy|wolf|sói)\b/.test(hay)) species = 'dog';
        else if (/\b(robot|android|bot|cyborg)\b/.test(hay)) species = 'robot';
        else if (/\b(bird|chim|owl|eagle|goose|ngỗng|gà|chicken|duck|vịt)\b/.test(hay)) species = 'bird';
      }
      const tags = kv.tags
        ? kv.tags.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean)
        : undefined;
      const rawHead = (kv.head || kv.headshape || '').toLowerCase() as CharacterHeadShape;
      const rawEyes = (kv.eyes || kv.eyestyle || '').toLowerCase() as CharacterEyeStyle;
      const rawBrows = (kv.brows || kv.browstyle || '').toLowerCase() as CharacterBrowStyle;
      const rawInk = (kv.ink || kv.inkstyle || '').toLowerCase();
      cast.push({
        id,
        name,
        bodyType: VALID_BODY.has(bodyRaw) ? bodyRaw : 'normal',
        outfit: VALID_OUTFIT.has(outfitRaw) || outfitRaw.length > 0 ? outfitRaw : 'hoodie',
        hairStyle: VALID_HAIR.has(hairRaw) || hairRaw.length > 0 ? hairRaw : 'side_part',
        hairColor: kv.haircolor || undefined,
        hat: kv.hat || undefined,
        facialHair: kv.beard || kv.facialhair || kv.facial || undefined,
        heldItem: kv.held || kv.helditem || kv.item || undefined,
        color,
        voice: kv.voice,
        accessory: kv.accessory,
        species,
        ...(VALID_HEAD_SHAPES.has(rawHead) ? { headShape: rawHead } : {}),
        ...(VALID_EYE_STYLES.has(rawEyes) ? { eyeStyle: rawEyes } : {}),
        ...(VALID_BROW_STYLES.has(rawBrows) ? { browStyle: rawBrows } : {}),
        ...(rawInk === 'bold_meme' || rawInk === 'clean' ? { inkStyle: rawInk } : {}),
        visualEn: kv.visual || kv.prompt || undefined,
        characterStyle: (kv.style === 'vector_pro' || kv.style === 'ai_25d' || kv.style === 'ai_stickman' ? kv.style : undefined) as CharacterStyleMode | undefined,
        assetRef: kv.asset || undefined,
        tags,
      });
    } else if (tag === 'PROP') {
      const id = (cols[1] || `prop_${props.length + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const stageId = (cols[2] || stages[0]?.id || 'main').toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const source = stripQuotes(cols[3] || 'box');
      const placement = parsePlacementSpec(cols[4] || 'GROUND');
      const kv = parseKvTokens(cols.slice(5));
      const tier: 1 | 2 | 3 = source.startsWith('custom:')
        ? 3
        : source.startsWith('cutout:') || source.startsWith('vault:')
          ? 2
          : 1;
      if (tier === 3) {
        customProps.push({ id, modulePath: source.slice('custom:'.length).trim() });
      }
      const visibleScenes = kv.scenes
        ? kv.scenes.split(',').map(Number).filter(Number.isFinite)
        : undefined;
      const mergedParams = parseParamsString(kv.params);
      // Allow shorthand `label=...`, `title=...`, `display=...`, `value=...`, `sub=...` directly on PROP lines!
      for (const directKey of ['label', 'title', 'display', 'value', 'subtitle', 'sub']) {
        if (kv[directKey] !== undefined && mergedParams[directKey] === undefined) {
          mergedParams[directKey] = kv[directKey];
        }
      }
      const rawSize = (kv.size || '').toLowerCase();
      const sizeHint: 'small' | 'medium' | 'large' | undefined =
        rawSize === 'small' || rawSize === 'medium' || rawSize === 'large' ? rawSize : undefined;
      props.push({
        id,
        stageId,
        source,
        tier,
        placement,
        scale: kv.scale ? Number(kv.scale) : 1,
        ...(sizeHint ? { sizeHint } : {}),
        color: kv.color,
        params: mergedParams,
        visibleScenes,
        anim: kv.anim,
      });
    } else if (tag === 'CROWD') {
      const id = (cols[1] || `crowd_${crowds.length + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const stageId = (cols[2] || stages[0]?.id || 'main').toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const count = Math.max(6, Math.min(24, Number(cols[3]) || 8));
      const placement = parsePlacementSpec(cols[4] || 'CROWD_ARC(3.6)');
      const kv = parseKvTokens(cols.slice(5));
      crowds.push({
        id,
        stageId,
        count,
        placement,
        style: (kv.style as WorldDslCrowd['style']) || 'commuters',
      });
    } else if (/^S\d+$/i.test(tag)) {
      const id = Number(tag.slice(1));
      const stageId = (cols[1] || stages[0]?.id || 'main').toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const beat = cols[2] || 'setup';
      const camSpec = cols[3] || 'diorama_tilt_shift';
      const [camPart, targetPart] = camSpec.split('@').map((x) => x.trim());
      const [cameraPreset, secondaryPreset] = camPart.split('+').map((x) => x.trim());
      const speaker = cols[4] || 'narrator';
      const emotion = cols[5] || 'normal';
      const sfx = cols[6] || 'none';
      const actorsRaw = cols[7] || '';
      const narration = cols.slice(8).join(' | ').trim();
      const crowdHint = /đông đúc|cả thị trấn|hàng loạt|cả sân bay|khán đài|cả thành phố|crowded|crowd|dozens|hundreds/i.test(
        narration,
      );
      scenes.push({
        id: Number.isFinite(id) ? id : scenes.length + 1,
        stageId,
        beat,
        cameraPreset: cameraPreset || 'diorama_tilt_shift',
        secondaryPreset: secondaryPreset || undefined,
        cameraTarget: targetPart || undefined,
        speaker,
        emotion,
        sfx,
        actors: parseActorList(actorsRaw),
        crowdHint,
        narration,
      });
    }
  }

  if (stages.length === 0) {
    stages.push({
      id: 'main',
      mood: 'crisp_daylight',
      backdrop: 'suburban_town',
      groundMaterial: 'pavement',
      setKit: 'vibrant_high_street',
    });
  }

  return {
    meta,
    stages,
    cast,
    props,
    crowds,
    scenes,
    callouts,
    cutaways,
    newSetKits,
    newCharParts,
    customProps,
    rawLines: lines,
  };
}

/**
 * Applies surgical 2–5 line Blind QA patches directly onto an existing WORLD-DSL file
 * without rewriting the whole episode.
 */
export function applyWorldDslPatches(originalDsl: string, patchLines: string[]): {
  patchedDsl: string;
  appliedCount: number;
} {
  const lines = originalDsl.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let appliedCount = 0;

  const recordKey = (line: string): string => {
    if (/^SET_KIT_SPEC\|/i.test(line)) {
      try {
        const obj = JSON.parse(line.slice(line.indexOf('|') + 1)) as { id?: string };
        return `SET_KIT_SPEC|${(obj.id || '').toLowerCase()}`;
      } catch {
        return 'SET_KIT_SPEC|unknown';
      }
    }
    const cols = line.split('|').map((c) => c.trim());
    const tag = cols[0]?.toUpperCase() ?? '';
    if (tag === 'META' || /^S\d+$/.test(tag)) return tag;
    return `${tag}|${(cols[1] ?? '').toLowerCase()}`;
  };

  for (const rawPatch of patchLines) {
    const p = rawPatch.trim();
    if (!p || p.startsWith('#')) continue;
    if (/^DEL\|/i.test(p)) {
      const targetKey = p.slice(4).trim().toUpperCase();
      const idx = lines.findIndex((l) => recordKey(l).toUpperCase() === targetKey);
      if (idx !== -1) {
        lines.splice(idx, 1);
        appliedCount++;
      }
      continue;
    }
    const key = recordKey(p);
    const idx = lines.findIndex((l) => recordKey(l).toUpperCase() === key.toUpperCase());
    if (idx !== -1) {
      // Preserve original narration column on S<n> patches if QA returned [KEEP] or omitted it
      if (/^S\d+$/i.test(key)) {
        const origCols = lines[idx].split('|');
        const patchCols = p.split('|');
        const origNarration = origCols.slice(8).join('|').trim();
        const patchNarration = patchCols.slice(8).join('|').trim();
        if (origNarration && (!patchNarration || /^\[?KEEP\]?$/i.test(patchNarration))) {
          while (patchCols.length < 8) patchCols.push(origCols[patchCols.length] ?? '');
          lines[idx] = [...patchCols.slice(0, 8), origNarration].join('|');
        } else {
          lines[idx] = p;
        }
      } else {
        lines[idx] = p;
      }
      appliedCount++;
    } else {
      lines.push(p);
      appliedCount++;
    }
  }

  return { patchedDsl: lines.join('\n') + '\n', appliedCount };
}

export interface QaMetricIssueLike {
  shot?: number;
  type?: string;
  detail?: string;
}

/**
 * Deterministic 0-token geometry auto-fixer for WORLD-DSL based on `qa_metrics.json`.
 * Fixes OCCLUDED_ACTOR, ACTOR_FURNITURE_PENETRATION, CLIPPED_EDGE, CLIPPED_TOP,
 * SUBTITLE_FACE_OVERLAP, and ACTOR_PENETRATION before/between Vision QA rounds.
 */
export function autoFixWorldDslFromMetrics(
  originalDsl: string,
  issues: QaMetricIssueLike[],
  passIndex = 1,
): {
  patchedDsl: string;
  appliedCount: number;
  fixedShots: number[];
} {
  if (!Array.isArray(issues) || issues.length === 0) {
    return { patchedDsl: originalDsl, appliedCount: 0, fixedShots: [] };
  }

  const shotIssues = new Map<
    number,
    {
      types: Set<string>;
      clippedActors: Set<string>;
      furnitureActors: Set<string>;
      occludedActors: Set<string>;
      subtitleActors: Set<string>;
      archOccluded: boolean;
      overlapPairs: Array<[string, string]>;
    }
  >();

  for (const raw of issues) {
    const shot = Number(raw.shot ?? 0);
    if (!Number.isFinite(shot) || shot <= 0) continue;
    const type = String(raw.type ?? '').toUpperCase();
    const detail = String(raw.detail ?? '');
    if (!shotIssues.has(shot)) {
      shotIssues.set(shot, {
        types: new Set(),
        clippedActors: new Set(),
        furnitureActors: new Set(),
        occludedActors: new Set(),
        subtitleActors: new Set(),
        archOccluded: false,
        overlapPairs: [],
      });
    }
    const entry = shotIssues.get(shot)!;
    entry.types.add(type);
    const actorMatch = /actor\s+"([^"]+)"/i.exec(detail);
    const actorId = actorMatch?.[1];
    if (actorId) {
      if (type === 'CLIPPED_EDGE' || type === 'CLIPPED_TOP') entry.clippedActors.add(actorId);
      if (type === 'ACTOR_FURNITURE_PENETRATION' || type === 'ACTOR_VEHICLE_PENETRATION') {
        entry.furnitureActors.add(actorId);
      }
      if (type === 'OCCLUDED_ACTOR') {
        entry.occludedActors.add(actorId);
        if (/arch_ceiling|arch_.*wall|arch_neon|arch_ceiling_beam|d=0\.[0-8]\dm/i.test(detail)) {
          entry.archOccluded = true;
        }
      }
      if (type === 'SUBTITLE_FACE_OVERLAP') entry.subtitleActors.add(actorId);
    }
    if (type === 'ACTOR_PENETRATION') {
      const m2 = /Actors\s+"([^"]+)"\s+and\s+"([^"]+)"/i.exec(detail);
      if (m2) entry.overlapPairs.push([m2[1], m2[2]]);
    }
  }

  const lines = originalDsl.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let appliedCount = 0;
  const fixedShots: number[] = [];

  const adjustGroundCoords = (
    actorSpec: string,
    fn: (x: number, z: number) => [number, number],
  ): string =>
    actorSpec.replace(/GROUND\(\s*([+-]?\d*\.?\d+)\s*,\s*([+-]?\d*\.?\d+)\s*\)/gi, (_, xs, zs) => {
      const x = Number(xs);
      const z = Number(zs);
      if (!Number.isFinite(x) || !Number.isFinite(z)) return _;
      const [nx, nz] = fn(x, z);
      return `GROUND(${Number(nx.toFixed(2))},${Number(nz.toFixed(2))})`;
    });

  // Escalation ladder of indoor-safe eye-level/mid-angle camera pairs (NEVER forces high-elevation diorama_tilt_shift!)
  const safeCamLadder = [
    'parallax_slider+orbit_arc',
    'orbit_arc+parallax_slider',
    'parallax_slider+low_angle_hero',
    'low_angle_hero+orbit_arc',
  ];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const sm = /^S(\d+)\|/i.exec(line);
    if (!sm) continue;
    const shotNum = Number(sm[1]);
    const info = shotIssues.get(shotNum);
    if (!info) continue;

    const cols = line.split('|');
    if (cols.length < 9) continue;
    const origLine = line;

    // 1. Fix camera preset & off-center @targetProp with escalation ladder
    let cam = (cols[3] || 'parallax_slider+orbit_arc').trim();
    const needsCleanWideCam =
      info.types.has('OCCLUDED_ACTOR') ||
      info.types.has('SUBTITLE_FACE_OVERLAP') ||
      info.types.has('CLIPPED_EDGE') ||
      info.types.has('CLIPPED_TOP');

    if (needsCleanWideCam) {
      // Strip @targetProp so camera centers cleanly on the actor staging group instead of an off-center prop
      cam = cam.replace(/@[a-zA-Z0-9_.-]+/g, '');
      const riskyCamRe = /\b(diorama_tilt_shift|birds_eye_god|vertical_crane|ots_dialogue|reverse_angle|beam_fly_through|crash_zoom_punch|macro_dive_in|far_to_macro_dive|fpv_chase|dolly_zoom_vertigo)\b/gi;
      const ladderIdx = (shotNum + Math.max(0, passIndex - 1)) % safeCamLadder.length;
      const nextSafePair = safeCamLadder[ladderIdx];
      if (
        riskyCamRe.test(cam) ||
        info.archOccluded ||
        info.types.has('OCCLUDED_ACTOR') ||
        info.types.has('SUBTITLE_FACE_OVERLAP') ||
        passIndex >= 2
      ) {
        cam = cam === nextSafePair ? safeCamLadder[(ladderIdx + 1) % safeCamLadder.length] : nextSafePair;
      }
      cols[3] = cam;
    }

    // 2. Fix actor staging coordinates in column 7 (escalates cleanly across passes)
    const actorsCol = (cols[7] || '').trim();
    if (actorsCol) {
      const actorEntries = actorsCol.split(';').map((s) => s.trim()).filter(Boolean);
      const minFrontZ = passIndex >= 3 ? 1.85 : passIndex === 2 ? 1.65 : 1.45;
      const maxEdgeX = passIndex >= 2 ? 0.62 : 0.75;
      const updatedEntries = actorEntries.map((entry, actorIdx) => {
        const atIdx = entry.indexOf('@');
        if (atIdx <= 0) return entry;
        const actorId = entry.slice(0, atIdx).trim();
        let next = entry;

        // Push actor forward to clear furniture/table penetration or blocking props
        if (info.furnitureActors.has(actorId) || info.occludedActors.has(actorId)) {
          next = adjustGroundCoords(next, (x, z) => {
            const nz = Math.max(z, minFrontZ);
            const spreadSign = x === 0 ? (actorIdx % 2 === 0 ? -1 : 1) : x < 0 ? -1 : 1;
            const nx = Math.abs(x) < 0.35 ? spreadSign * 0.55 : x;
            return [nx, nz];
          });
        }

        // Pull edge-clipped actors closer to horizontal center so they stay inside 9:16 safe margins
        if (info.clippedActors.has(actorId)) {
          next = adjustGroundCoords(next, (x, z) => {
            const nx = Math.max(-maxEdgeX, Math.min(maxEdgeX, x * 0.65));
            const nz = Math.min(z, 1.35);
            return [nx, nz];
          });
        }

        return next;
      });

      if (info.overlapPairs.length > 0) {
        for (const [aId, bId] of info.overlapPairs) {
          for (let k = 0; k < updatedEntries.length; k++) {
            if (updatedEntries[k].startsWith(`${aId}@`)) {
              updatedEntries[k] = adjustGroundCoords(updatedEntries[k], (x, z) => [Math.min(-0.55, x - 0.35), z]);
            } else if (updatedEntries[k].startsWith(`${bId}@`)) {
              updatedEntries[k] = adjustGroundCoords(updatedEntries[k], (x, z) => [Math.max(0.55, x + 0.35), z]);
            }
          }
        }
      }

      cols[7] = updatedEntries.join(';');
    }

    const nextLine = cols.join('|');
    if (nextLine !== origLine) {
      lines[i] = nextLine;
      appliedCount++;
      fixedShots.push(shotNum);
    }
  }

  return {
    patchedDsl: lines.join('\n') + '\n',
    appliedCount,
    fixedShots,
  };
}
