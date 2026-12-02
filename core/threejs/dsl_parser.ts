/**
 * Ultra-Compact Pipe-Delimited WORLD-DSL Parser & Surgical Patcher (`core/threejs/dsl_parser.ts`)
 *
 * Replaces 1,200–1,766-line Three.js `worlds/*.js` files (~15,000 output tokens) with a
 * 35–70 line declarative blueprint (~600–1,000 output tokens — 15x–25x token reduction!).
 *
 * Format:
 *   META|<Title>|<world_id>|<vi|en>|<9:16|16:9>|<durSec>|[bgm=<file>]|[voice=<name>]
 *   STAGE|<stageId>|<mood>|<backdrop>|<groundMat>|[particles=<hex>]
 *   CAST|<id>|<name>|<bodyType>|<outfit>|<hairStyle>|<hexColor>|[voice=<name>]
 *   PROP|<id>|<stageId>|<source: glb_query | gadget:name | prefab:name | cutout:prompt | custom:rel.js>|<placement>|[scale=1]|[color=#hex]|[params=k:v,k2:v2]|[anim=...]
 *   CROWD|<id>|<stageId>|<count>|<placement>|[style=commuters|spectators|workers|panic|bleachers]
 *   S1|<stageId>|<beat>|<camPreset[+cut2Preset]>|<speaker|narrator>|<emotion>|<sfx>|<actorSpec;actorSpec2>|<Spoken narration>
 *
 * Placement mini-DSL (0-token Spatial Solver constraints):
 *   GROUND(x,z) | AT(x,y,z) | ON_TOP(targetId) | BEHIND(targetId,dist) | IN_FRONT(targetId,dist)
 *   LEFT_OF(targetId,dist) | RIGHT_OF(targetId,dist) | LANE_FLOW(axis,lanePos,count,dir) | CROWD_ARC(targetId,radius,spreadDeg)
 */
import type {
  ParsedWorldDsl,
  SpatialPlacementSpec,
  WorldDslCastMember,
  WorldDslCrowd,
  WorldDslMeta,
  WorldDslProp,
  WorldDslScene,
  WorldDslSceneActor,
  WorldDslStage,
} from './types.js';

const VALID_BODY = new Set<WorldDslCastMember['bodyType']>(['tall', 'chubby', 'slim', 'short', 'normal']);
const VALID_OUTFIT = new Set<WorldDslCastMember['outfit']>([
  'suit_tie', 'polo_lanyard', 'uniform', 'apron', 'bomber', 'sweater', 'safety_vest', 'hoodie', 'cardigan',
]);
const VALID_HAIR = new Set<WorldDslCastMember['hairStyle']>([
  'none', 'bob_clip', 'inventor_tufts', 'side_part', 'spiky', 'bun', 'curly_crop',
]);
const VALID_BACKDROP = new Set<WorldDslStage['backdrop']>([
  'london_city', 'alpine_valley', 'suburban_town', 'industrial_airfield', 'coastal_cliff', 'indoor', 'none',
]);
const VALID_GROUND = new Set<WorldDslStage['groundMaterial']>([
  'asphalt', 'pavement', 'brick', 'wood', 'turf', 'metal', 'tile',
]);

function parseKvTokens(tokens: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const raw of tokens) {
    const t = raw.trim();
    const eq = t.indexOf('=');
    if (eq > 0) {
      out[t.slice(0, eq).trim().toLowerCase()] = t.slice(eq + 1).trim();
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
    const v = pair.slice(idx + 1).trim();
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
    // Format: hero@GROUND(-0.9,0.8):talk:front  OR  hero@BEHIND(desk,0.6):point  OR  hero:talk
    const [left, poseRaw, facingRaw] = clean.split(':').map((x) => x.trim());
    const atIdx = left.indexOf('@');
    const id = (atIdx > 0 ? left.slice(0, atIdx) : left).trim();
    const placement = atIdx > 0 ? parsePlacementSpec(left.slice(atIdx + 1)) : { kind: 'GROUND' as const };
    const pose = (poseRaw || 'idle') as WorldDslSceneActor['pose'];
    const facing = (['front', 'left', 'right', 'back'].includes(facingRaw || '') ? facingRaw : 'front') as WorldDslSceneActor['facing'];
    if (id) out.push({ id, placement, pose, facing });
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
  };
  const stages: WorldDslStage[] = [];
  const cast: WorldDslCastMember[] = [];
  const props: WorldDslProp[] = [];
  const crowds: WorldDslCrowd[] = [];
  const scenes: WorldDslScene[] = [];
  const customProps: Array<{ id: string; modulePath: string }> = [];

  for (const line of lines) {
    const cols = line.split('|').map((c) => c.trim());
    const tag = cols[0]?.toUpperCase() ?? '';

    if (tag === 'META') {
      const kv = parseKvTokens(cols.slice(1));
      const langRaw = (kv.lang || kv.language || cols[3] || 'vi').toLowerCase();
      const lang: 'vi' | 'en' = langRaw.startsWith('en') ? 'en' : 'vi';
      const aspectRaw = kv.aspect || kv.aspectratio || cols[4] || '9:16';
      const aspectRatio: '9:16' | '16:9' = aspectRaw === '16:9' ? '16:9' : '9:16';
      const dur = Number(kv.dur || kv.duration || cols[5] || 45);
      meta = {
        title: kv.title || cols[1] || meta.title,
        worldId: (kv.world || kv.worldid || cols[2] || 'declarative_world').toLowerCase().replace(/[^a-z0-9_]/g, '_'),
        language: lang,
        aspectRatio,
        targetDurationSec: Number.isFinite(dur) && dur >= 10 && dur <= 300 ? Math.round(dur) : 45,
        bgm: kv.bgm || undefined,
        voice: kv.voice || undefined,
        ttsEngine: lang === 'en' ? 'edge' : 'vieneu',
      };
    } else if (tag === 'STAGE') {
      const kv = parseKvTokens(cols.slice(4));
      const id = (cols[1] || `stage_${stages.length + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const mood = cols[2] || 'crisp_daylight';
      const rawBd = (cols[3] || 'suburban_town').toLowerCase() as WorldDslStage['backdrop'];
      const rawGr = (cols[4] && !cols[4].includes('=') ? cols[4] : kv.ground || 'pavement').toLowerCase() as WorldDslStage['groundMaterial'];
      stages.push({
        id,
        mood,
        backdrop: VALID_BACKDROP.has(rawBd) ? rawBd : 'suburban_town',
        groundMaterial: VALID_GROUND.has(rawGr) ? rawGr : 'pavement',
        groundColor: kv.color,
        particles: kv.particles,
      });
    } else if (tag === 'CAST') {
      const kv = parseKvTokens(cols.slice(6));
      const id = (cols[1] || `char_${cast.length + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const name = cols[2] || id;
      const bodyRaw = (cols[3] || 'normal').toLowerCase() as WorldDslCastMember['bodyType'];
      const outfitRaw = (cols[4] || 'hoodie').toLowerCase() as WorldDslCastMember['outfit'];
      const hairRaw = (cols[5] || 'side_part').toLowerCase() as WorldDslCastMember['hairStyle'];
      const color = cols[6] && cols[6].startsWith('#') ? cols[6] : kv.color || '#3b82f6';
      cast.push({
        id,
        name,
        bodyType: VALID_BODY.has(bodyRaw) ? bodyRaw : 'normal',
        outfit: VALID_OUTFIT.has(outfitRaw) ? outfitRaw : 'hoodie',
        hairStyle: VALID_HAIR.has(hairRaw) ? hairRaw : 'side_part',
        color,
        voice: kv.voice,
        accessory: kv.accessory,
      });
    } else if (tag === 'PROP') {
      const id = (cols[1] || `prop_${props.length + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const stageId = (cols[2] || stages[0]?.id || 'main').toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const source = cols[3] || 'box';
      const placement = parsePlacementSpec(cols[4] || 'GROUND');
      const kv = parseKvTokens(cols.slice(5));
      const tier: 1 | 2 | 3 = source.startsWith('custom:')
        ? 3
        : source.startsWith('cutout:')
          ? 2
          : 1;
      if (tier === 3) {
        customProps.push({ id, modulePath: source.slice('custom:'.length).trim() });
      }
      const visibleScenes = kv.scenes
        ? kv.scenes.split(',').map(Number).filter(Number.isFinite)
        : undefined;
      props.push({
        id,
        stageId,
        source,
        tier,
        placement,
        scale: kv.scale ? Number(kv.scale) : 1,
        color: kv.color,
        params: parseParamsString(kv.params),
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
      // camSpec supports `presetA+presetB@targetId` or `presetA@targetId`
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
    });
  }

  return {
    meta,
    stages,
    cast,
    props,
    crowds,
    scenes,
    customProps,
    rawLines: lines,
  };
}

/**
 * Applies surgical 2–5 line Blind QA patches directly onto an existing WORLD-DSL file
 * without EVER rewriting the whole episode!
 * Each patch line replaces the matching record key (e.g. `S3|...`, `PROP|car_1|...`, `STAGE|street|...`, `CROWD|c1|...`)
 * or appends if new. Prefix with `DEL|<key>` to remove a line.
 */
export function applyWorldDslPatches(originalDsl: string, patchLines: string[]): {
  patchedDsl: string;
  appliedCount: number;
} {
  const lines = originalDsl.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let appliedCount = 0;

  const recordKey = (line: string): string => {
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
      lines[idx] = p;
      appliedCount++;
    } else {
      lines.push(p);
      appliedCount++;
    }
  }

  return { patchedDsl: lines.join('\n') + '\n', appliedCount };
}
