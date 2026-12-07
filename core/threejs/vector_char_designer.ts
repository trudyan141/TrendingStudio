/**
 * Gemini Web Vector Character & CHAR_PART_SPEC Designer (0 AGY tok)
 *
 * Uses Gemini Web Free to design distinctive, high-contrast `vector_pro` stick-figure / bean
 * characters (demo_05 / 06 / 07 rig) and author reusable `CHAR_PART_SPEC` vector parts
 * (hair, hat, facial_hair without occluding lip-sync mouth, outfit, held_item) saved directly
 * into `workspace/assets/3d_char_vault/`.
 *
 * Also supports Vietnamese edit instructions from Casting Deck (Mốc 3) and immediately
 * regenerates `bang_nhan_vat.png` so the sheet matches 100% of the 3D render.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { getGeminiWebStatus, sendToGeminiWeb } from '../llm/gemini_web.js';
import {
  BUILTIN_FACIAL_HAIR,
  BUILTIN_HAIR_STYLES,
  BUILTIN_HATS,
  BUILTIN_HELD_ITEMS,
  BUILTIN_OUTFITS,
  loadAllCustomCharParts,
  saveCharPartToVault,
} from './character_vault.js';
import type { CharPartSpec, CompiledWorldPlan } from './types.js';
type CharPartShape = CharPartSpec['shapes'][number];

const ROOT = resolve('.');

export interface VectorCharDesignResult {
  ok: boolean;
  summaryVi: string;
  updatedCastIds: string[];
  savedParts: string[];
  sheetPath: string;
  usedGeminiWeb: boolean;
  error?: string;
}

function extractJsonBlock<T>(raw: string): T | null {
  const cleaned = raw.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(cleaned);
  const candidate = fenced ? fenced[1].trim() : cleaned;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
  try {
    return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as T;
  } catch {
    return null;
  }
}

function sanitizePartId(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);
}

function isValidSlot(slot: unknown): slot is CharPartSpec['slot'] {
  return (
    slot === 'hair' ||
    slot === 'hat' ||
    slot === 'facial_hair' ||
    slot === 'outfit' ||
    slot === 'held_item' ||
    slot === 'species'
  );
}

function sanitizeShapes(shapes: unknown): CharPartShape[] {
  if (!Array.isArray(shapes)) return [];
  const out: CharPartShape[] = [];
  for (const s of shapes) {
    if (!s || typeof s !== 'object') continue;
    const obj = s as Record<string, unknown>;
    const t = String(obj.type || '');
    if (!['path', 'circle', 'ellipse', 'rect', 'polygon', 'line'].includes(t)) continue;
    out.push({
      type: t as CharPartShape['type'],
      layer: obj.layer === 'back' ? 'back' : 'front',
      fill: typeof obj.fill === 'string' ? obj.fill : undefined,
      stroke: typeof obj.stroke === 'string' ? obj.stroke : '#111827',
      lineWidth: typeof obj.lineWidth === 'number' && Number.isFinite(obj.lineWidth) ? obj.lineWidth : 5,
      d: typeof obj.d === 'string' ? obj.d : undefined,
      x: typeof obj.x === 'number' ? obj.x : undefined,
      y: typeof obj.y === 'number' ? obj.y : undefined,
      r: typeof obj.r === 'number' ? obj.r : undefined,
      rx: typeof obj.rx === 'number' ? obj.rx : undefined,
      ry: typeof obj.ry === 'number' ? obj.ry : undefined,
      w: typeof obj.w === 'number' ? obj.w : undefined,
      h: typeof obj.h === 'number' ? obj.h : undefined,
      x1: typeof obj.x1 === 'number' ? obj.x1 : undefined,
      y1: typeof obj.y1 === 'number' ? obj.y1 : undefined,
      x2: typeof obj.x2 === 'number' ? obj.x2 : undefined,
      y2: typeof obj.y2 === 'number' ? obj.y2 : undefined,
      points: Array.isArray(obj.points) ? (obj.points as Array<[number, number]>) : undefined,
    });
  }
  return out;
}

/** Regenerate `bang_nhan_vat.png` directly from `script.json` + `world_plan.json` (`customCharParts`). */
export function regenerateCharacterSheet(epDir: string): { ok: boolean; sheetPath: string; error?: string } {
  const scriptPath = join(epDir, 'script.json');
  const outPng = join(epDir, 'bang_nhan_vat.png');
  if (!existsSync(scriptPath)) {
    return { ok: false, sheetPath: outPng, error: 'Chưa có script.json' };
  }
  const res = spawnSync(
    resolve(ROOT, 'scripts/env_node.sh'),
    ['npm', 'run', 'sheet', '--', '--script', scriptPath, '--out', outPng],
    {
      cwd: ROOT,
      encoding: 'utf8',
      timeout: 60_000,
    },
  );
  if (res.status !== 0 || !existsSync(outPng)) {
    return {
      ok: false,
      sheetPath: outPng,
      error: (res.stderr || res.stdout || 'generate_sheet thất bại').slice(-260),
    };
  }
  return { ok: true, sheetPath: outPng };
}

/**
 * Use Gemini Web (0 AGY tok) to design distinctive `vector_pro` cast appearance & custom
 * `CHAR_PART_SPEC` vector layers, save new parts to `3d_char_vault`, update `script.json` +
 * `world_plan.json`, and regenerate `bang_nhan_vat.png`.
 */
export async function designVectorCastWithGeminiWeb(opts: {
  episodeId: string;
  epDir: string;
  instruction?: string;
  castId?: string;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<VectorCharDesignResult> {
  const { episodeId, epDir, instruction, castId, onProgress } = opts;
  const scriptPath = join(epDir, 'script.json');
  const planPath = join(epDir, 'world_plan.json');
  const sheetPath = join(epDir, 'bang_nhan_vat.png');

  if (!existsSync(scriptPath)) {
    return {
      ok: false,
      summaryVi: 'Chưa tìm thấy script.json',
      updatedCastIds: [],
      savedParts: [],
      sheetPath,
      usedGeminiWeb: false,
      error: 'Missing script.json',
    };
  }

  const rawScript = JSON.parse(readFileSync(scriptPath, 'utf8')) as Record<string, unknown>;
  const castObj =
    rawScript.cast && typeof rawScript.cast === 'object' && !Array.isArray(rawScript.cast)
      ? (rawScript.cast as Record<string, Record<string, unknown>>)
      : {};
  const castEntries = Object.entries(castObj);
  if (castEntries.length === 0) {
    const sh = regenerateCharacterSheet(epDir);
    return {
      ok: sh.ok,
      summaryVi: 'Tập không có nhân vật cần thiết kế.',
      updatedCastIds: [],
      savedParts: [],
      sheetPath,
      usedGeminiWeb: false,
      error: sh.error,
    };
  }

  const existingCustomParts = loadAllCustomCharParts();
  const plan: CompiledWorldPlan | null = existsSync(planPath)
    ? (JSON.parse(readFileSync(planPath, 'utf8')) as CompiledWorldPlan)
    : null;

  if (!getGeminiWebStatus().loggedIn) {
    // Still sync all vault customCharParts into world_plan.json and build sheet cleanly at 0 tokens
    if (plan && Object.keys(existingCustomParts).length > 0) {
      plan.customCharParts = { ...(plan.customCharParts || {}), ...existingCustomParts };
      writeFileSync(planPath, JSON.stringify(plan, null, 2), 'utf8');
    }
    const sh = regenerateCharacterSheet(epDir);
    return {
      ok: sh.ok,
      summaryVi: sh.ok
        ? 'Gemini Web chưa đăng nhập — đã xuất bang_nhan_vat.png bằng thư viện Vector 2D Pro + Kho 3D hiện có.'
        : sh.error || 'Không thể xuất bang_nhan_vat.png',
      updatedCastIds: [],
      savedParts: [],
      sheetPath,
      usedGeminiWeb: false,
      error: sh.error,
    };
  }

  onProgress?.(18, '✨ Đang gửi danh sách nhân vật sang Gemini Web thiết kế ngoại hình & CHAR_PART_SPEC (0 AGY tok)…');

  const scenesSummary = (Array.isArray(rawScript.scenes) ? rawScript.scenes : [])
    .slice(0, 6)
    .map((s: Record<string, unknown>) => `S${s.id}: ${String(s.narration || '').slice(0, 120)}`)
    .join('\n');

  const targetCast = castId && castObj[castId] ? [[castId, castObj[castId]] as const] : castEntries;
  const castJson = JSON.stringify(
    targetCast.map(([id, c]) => ({
      id,
      name: c.displayName || c.name || id,
      role: c.role || '',
      bodyType: c.bodyType || 'normal',
      color: c.color || '#2563eb',
      hairColor: c.hairColor || '#1e293b',
      outfit: c.outfit || 'hoodie',
      hairStyle: c.hairStyle || 'side_part',
      hat: c.hat || 'none',
      facialHair: c.facialHair || 'none',
      heldItem: c.heldItem || 'none',
      hasGlasses: Boolean(c.hasGlasses),
      hasEarrings: Boolean(c.hasEarrings),
      species: c.species || 'human',
    })),
    null,
    2,
  );

  const existingVaultIds = Object.values(existingCustomParts)
    .slice(0, 30)
    .map((p) => `${p.slot}:${p.id}`)
    .join(', ');

  const prompt = [
    `You are a Lead 2D Character Designer for a 2D-in-3D Expressive Stick-Figure / Bean Cartoon engine (\`vector_pro\` v5.5 — B6+ meme-expressive standard, matching/exceeding demo_05/06/07).`,
    `Your job is to craft an era/topic-accurate \`lookBrief\`, assign DISTINCT face/head/eye/brow archetypes so NO two characters look like clones, AND **MANDATORILY author 1–2 story-specific reusable \`CHAR_PART_SPEC\` vector overlays** (period hats, forehead loupe, vintage suspenders, specialized held tools, signature hair) saved to \`3d_char_vault\`.`,
    ``,
    `EPISODE: "${String(rawScript.title || episodeId)}"`,
    scenesSummary ? `STORY EXCERPT:\n${scenesSummary}` : '',
    ``,
    `CURRENT CAST TO DESIGN:`,
    castJson,
    instruction?.trim()
      ? `\nUSER EDIT INSTRUCTION (HIGHEST PRIORITY — follow accurately):\n${instruction.trim()}`
      : `\nGOAL: Make every cast member unmistakably unique from head to toe — contrasting shirt hexes, DIFFERENT \`headShape\` + \`eyeStyle\` + \`browStyle\` per character, era-accurate silhouettes, NEVER default to generic "Minh Đức" cardigan clones, and ALWAYS author 1–2 custom \`CHAR_PART_SPEC\` parts tailored to this story!`,
    ``,
    `BUILT-IN CATALOGS:`,
    `- bodyType: normal, tall, short, slim, chubby`,
    `- headShape (MUST vary across cast!): round_classic, bean_tall, square_jaw, pear_chubby, asymmetric_meme`,
    `- eyeStyle (MUST vary across cast!): dot_classic, heavy_lid_smug, wide_curious, sharp_focused, tired_deadpan, expressive_oval`,
    `- browStyle: normal, asymmetric_meme, thick_stern, arched_curious, flat_deadpan`,
    `- inkStyle: bold_meme (recommended), clean`,
    `- hairStyle: ${BUILTIN_HAIR_STYLES.join(', ')}`,
    `- hat: ${BUILTIN_HATS.join(', ')}`,
    `- facialHair: ${BUILTIN_FACIAL_HAIR.join(', ')}`,
    `- outfit: ${BUILTIN_OUTFITS.join(', ')}`,
    `- heldItem: ${BUILTIN_HELD_ITEMS.join(', ')}`,
    existingVaultIds ? `- Existing custom vault parts (reusable by id): ${existingVaultIds}` : '',
    ``,
    `CHAR_PART_SPEC COORDINATE SYSTEM (MANDATORY: author 1–2 story-specific parts in \`customParts[]\`!):`,
    `- Bold cartoon ink style: \`stroke: "#111827"\`, \`lineWidth: 5.5\`, vibrant flat cel-shading fill hex.`,
    `- Head slots (\`hair\`, \`hat\`, \`facial_hair\`): centered at (0, 0), head radius rx=74, ry=70. Eyes at y=-4 (x=±24). Mouth is at (0, 32) radius 18 — CRITICAL: \`facial_hair\` MUST NEVER cover y=20..44 around x=-18..18 (keep mouth 100% clear for lip-sync!). Use \`layer: "back"\` for back hair/cape behind head, \`layer: "front"\` for bangs/hats/beard.`,
    `- Body slot (\`outfit\`): drawn inside bean torso x=-46..46, y=0..102 (top collar at y=6, waist at y=90).`,
    `- Hand slot (\`held_item\`): centered at right hand (0, 0), typical item bounds x=-32..32, y=-44..24.`,
    `- Supported shape types: \`path\` (\`d\`), \`circle\` (\`x,y,r\`), \`ellipse\` (\`x,y,rx,ry\`), \`rect\` (\`x,y,w,h\`), \`polygon\` (\`points: [[x,y],...]\`), \`line\` (\`x1,y1,x2,y2\`).`,
    `- To assign a newly authored custom part to a character, put its \`id\` into that character's \`hairStyle\`, \`hat\`, \`facialHair\`, \`outfit\`, or \`heldItem\` field!`,
    ``,
    `Return ONLY valid JSON (no markdown commentary):`,
    `{`,
    `  "lookBrief": "1 sentence describing this episode's era, color mood & cast silhouette contrast",`,
    `  "summaryVi": "1-2 câu tiếng Việt tóm tắt những thay đổi ngoại hình & bộ phận đã thiết kế",`,
    `  "castUpdates": {`,
    `    "<castId>": {`,
    `      "bodyType": "normal|tall|short|slim|chubby",`,
    `      "headShape": "round_classic|bean_tall|square_jaw|pear_chubby|asymmetric_meme",`,
    `      "eyeStyle": "dot_classic|heavy_lid_smug|wide_curious|sharp_focused|tired_deadpan|expressive_oval",`,
    `      "browStyle": "normal|asymmetric_meme|thick_stern|arched_curious|flat_deadpan",`,
    `      "inkStyle": "bold_meme",`,
    `      "color": "#hex",`,
    `      "hairColor": "#hex",`,
    `      "outfit": "<builtin_or_custom_id>",`,
    `      "hairStyle": "<builtin_or_custom_id>",`,
    `      "hat": "<none_or_builtin_or_custom_id>",`,
    `      "facialHair": "<none_or_builtin_or_custom_id>",`,
    `      "heldItem": "<none_or_builtin_or_custom_id>",`,
    `      "hasGlasses": false,`,
    `      "hasEarrings": false`,
    `    }`,
    `  },`,
    `  "customParts": [`,
    `    {`,
    `      "id": "custom_part_slug",`,
    `      "slot": "hair|hat|facial_hair|outfit|held_item",`,
    `      "name": "Readable Name",`,
    `      "tags": ["tag1", "tag2"],`,
    `      "shapes": [{ "type": "rect", "layer": "front", "x": -18, "y": -14, "w": 36, "h": 26, "fill": "#92400e", "stroke": "#111827", "lineWidth": 5.5 }]`,
    `    }`,
    `  ]`,
    `}`,
  ]
    .filter(Boolean)
    .join('\n');

  const webRes = await sendToGeminiWeb({
    prompt,
    followUp: false,
    timeoutMs: 120_000,
    onProgress: (p, m) => onProgress?.(20 + Math.round(p * 0.55), m),
  });

  const parsed = extractJsonBlock<{
    summaryVi?: string;
    castUpdates?: Record<string, Record<string, unknown>>;
    customParts?: Array<Record<string, unknown>>;
  }>(webRes.text);

  if (!parsed || !parsed.castUpdates) {
    return {
      ok: false,
      summaryVi: 'Gemini Web không trả về JSON thiết kế nhân vật hợp lệ.',
      updatedCastIds: [],
      savedParts: [],
      sheetPath,
      usedGeminiWeb: true,
      error: `Invalid JSON from Gemini Web: ${webRes.text.slice(0, 180)}`,
    };
  }

  // 1. Save any authored CHAR_PART_SPEC into 3d_char_vault
  const savedParts: string[] = [];
  if (Array.isArray(parsed.customParts)) {
    for (const rawPart of parsed.customParts) {
      const id = sanitizePartId(String(rawPart.id || ''));
      const slot = rawPart.slot;
      const shapes = sanitizeShapes(rawPart.shapes);
      if (!id || !isValidSlot(slot) || shapes.length === 0) continue;
      const spec: CharPartSpec = {
        id,
        slot,
        name: typeof rawPart.name === 'string' ? rawPart.name : id,
        tags: Array.isArray(rawPart.tags) ? rawPart.tags.map(String) : [slot, episodeId],
        shapes,
      };
      try {
        saveCharPartToVault(spec);
        savedParts.push(`${slot}:${id}`);
      } catch {
        // ignore individual save error
      }
    }
  }

  // 2. Apply castUpdates to script.json
  const updatedCastIds: string[] = [];
  const allowedStringKeys = [
    'bodyType',
    'headShape',
    'eyeStyle',
    'browStyle',
    'inkStyle',
    'color',
    'hairColor',
    'outfit',
    'hairStyle',
    'hat',
    'facialHair',
    'heldItem',
    'species',
  ] as const;

  for (const [id, patch] of Object.entries(parsed.castUpdates)) {
    if (!castObj[id] || !patch || typeof patch !== 'object') continue;
    const target = castObj[id];
    target.characterStyle = 'vector_pro';
    for (const key of allowedStringKeys) {
      if (typeof patch[key] === 'string' && patch[key].trim()) {
        const val = patch[key].trim();
        if (val === 'none' && (key === 'hat' || key === 'facialHair' || key === 'heldItem')) {
          delete target[key];
        } else {
          target[key] = val;
        }
      }
    }
    if (typeof patch.hasGlasses === 'boolean') target.hasGlasses = patch.hasGlasses;
    if (typeof patch.hasEarrings === 'boolean') target.hasEarrings = patch.hasEarrings;
    // Clear spriteUrl when explicitly designing vector_pro so 3D engine uses characters.js native rig
    delete target.spriteUrl;
    delete target.rigMetaUrl;
    updatedCastIds.push(id);
  }

  rawScript.characterStyle = 'vector_pro';
  writeFileSync(scriptPath, JSON.stringify(rawScript, null, 2), 'utf8');

  // 3. Sync all customCharParts from vault into world_plan.json
  const allCustomParts = loadAllCustomCharParts();
  if (plan) {
    plan.characterStyle = 'vector_pro';
    if (Object.keys(allCustomParts).length > 0) {
      plan.customCharParts = allCustomParts;
    }
    writeFileSync(planPath, JSON.stringify(plan, null, 2), 'utf8');
  }

  // 4. Immediately regenerate bang_nhan_vat.png
  onProgress?.(85, '🎨 Đang xuất lại bang_nhan_vat.png khớp 100% với 3D…');
  const sh = regenerateCharacterSheet(epDir);

  onProgress?.(100, 'Hoàn tất thiết kế Người Que Chi Tiết & xuất bang_nhan_vat.png!');
  return {
    ok: sh.ok,
    summaryVi:
      parsed.summaryVi ||
      `Đã thiết kế ${updatedCastIds.length} nhân vật Người Que Chi Tiết${savedParts.length ? ` + lưu ${savedParts.length} CHAR_PART_SPEC vào 3d_char_vault` : ''}.`,
    updatedCastIds,
    savedParts,
    sheetPath,
    usedGeminiWeb: true,
    error: sh.error,
  };
}
