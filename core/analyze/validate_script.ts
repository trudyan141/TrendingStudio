import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  AI_ANCHOR_TYPES,
  AI_CONTINUITY_MODES,
  AI_PROVIDERS,
  type AiAnchorAsset,
} from '../../engines/ai-video/schema.js';
import { MOTION_TEMPLATES, MOTION_THEMES } from '../../engines/hyperframes-remotion/schema.js';

function getFlag(name: string): string | undefined {
  const idx = process.argv.indexOf(name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

interface Actor {
  id: string;
  x: number;
  y?: number;
  z: number;
  armPose?: string;
}

interface VisualSpec {
  template?: string;
  headline?: string;
  bars?: unknown[];
  points?: unknown[];
  slices?: unknown[];
  steps?: unknown[];
  bullets?: unknown[];
  left?: unknown;
  right?: unknown;
}

interface Script {
  title: string;
  language?: string;
  engine?: 'threejs-2d3d' | 'hyperframes-remotion' | 'ai-video' | 'shadiao-bear';
  ttsEngine?: 'edge' | 'vieneu';
  targetDurationSec?: number;
  maxDurationSec?: number;
  world?: string;
  motion?: { theme?: string; customModule?: string };
  ai?: {
    provider?: string;
    model?: string;
    flowPlan?: string;
    stylePreset?: string;
    defaultContinuityMode?: string;
    anchors?: AiAnchorAsset[];
  };
  cast?: Record<string, unknown>;
  scenes: Array<{
    id: number;
    narration: string;
    dialogueActor?: string;
    dialogueStartWordIndex?: number;
    actors?: Actor[];
    cues?: Array<{ atRatio: number; actors?: Actor[] }>;
    visual?: VisualSpec;
    aiShot?: {
      prompt?: string;
      camera?: string;
      mood?: string;
      continuityMode?: string;
      referenceIds?: string[];
      referenceImages?: string[];
      firstFrame?: string;
      lastFrame?: string;
    };
  }>;
}

const scriptPath = resolve(getFlag('--script') ?? 'workspace/output/demo_02/script.json');
const script = JSON.parse(readFileSync(scriptPath, 'utf8')) as Script;

const errors: string[] = [];
const warnings: string[] = [];

const engine = script.engine ?? 'threejs-2d3d';
const language = (script.language ?? 'vi').trim().toLowerCase();
const isEnglish = language.startsWith('en');
const ttsEngine = isEnglish ? 'edge' : (script.ttsEngine ?? 'edge');
const wordsPerSec = isEnglish ? 2.75 : ttsEngine === 'vieneu' ? 3.45 : 4.25;

const words = script.scenes.flatMap((s) => s.narration.trim().split(/\s+/).filter(Boolean));
const estDurationSec = words.length / wordsPerSec;

const targetDurationSec = Number(script.targetDurationSec ?? 60);
const maxDurationSec = Number(
  script.maxDurationSec ?? (targetDurationSec <= 60 ? Math.min(59.5, targetDurationSec) : targetDurationSec)
);
const minWords = Math.max(8, Math.round(targetDurationSec * wordsPerSec * (ttsEngine === 'vieneu' ? 0.65 : 0.72)));
const maxWords = Math.round(maxDurationSec * wordsPerSec * 1.02);

if (words.length < minWords || words.length > maxWords) {
  warnings.push(
    `Word count ${words.length} outside optimal ${ttsEngine} ${targetDurationSec}s range (${minWords}-${maxWords} words)`
  );
}
if (estDurationSec > maxDurationSec) {
  warnings.push(
    `Estimated duration ${estDurationSec.toFixed(1)}s at ${ttsEngine} (~${wordsPerSec} wps) risks exceeding the ${maxDurationSec}s gate`
  );
}

const avgSecPerShot = estDurationSec / Math.max(1, script.scenes.length);
const minAllowedShots = targetDurationSec <= 25 ? 2 : 4;
if (script.scenes.length < minAllowedShots || avgSecPerShot < 2.2) {
  warnings.push(
    `Shot count ${script.scenes.length} (avg ${avgSecPerShot.toFixed(1)}s/shot) looks unbalanced; adapt shot count naturally to story shifts`
  );
}

for (const s of script.scenes) {
  const sWords = s.narration.trim().split(/\s+/).filter(Boolean);
  if (s.dialogueActor) {
    if (!script.cast?.[s.dialogueActor]) errors.push(`Shot ${s.id}: unknown dialogueActor ${s.dialogueActor}`);
    if ((s.dialogueStartWordIndex ?? 0) >= sWords.length) {
      errors.push(`Shot ${s.id}: dialogueStartWordIndex ${s.dialogueStartWordIndex} >= word count ${sWords.length}`);
    }
  }
  const actorLists = [s.actors ?? [], ...(s.cues?.map((c) => c.actors ?? []) ?? [])];
  for (const list of actorLists) {
    for (const a of list) {
      if (script.cast && !script.cast[a.id]) errors.push(`Shot ${s.id}: unknown actor ${a.id}`);
      if ((a.y ?? 0) < 0) errors.push(`Shot ${s.id}: actor ${a.id} negative ground y=${a.y}`);
    }
  }
  if (engine === 'hyperframes-remotion') {
    if (script.motion?.theme && !(MOTION_THEMES as readonly string[]).includes(script.motion.theme)) {
      errors.push(`Unknown motion.theme "${script.motion.theme}"`);
    }
    if (!s.visual || !s.visual.template) {
      errors.push(`Shot ${s.id}: hyperframes-remotion requires visual.template`);
    } else if (!(MOTION_TEMPLATES as readonly string[]).includes(s.visual.template)) {
      errors.push(`Shot ${s.id}: unknown visual.template "${s.visual.template}"`);
    } else {
      const tpl = s.visual.template;
      if (tpl === 'bar_chart' && (!Array.isArray(s.visual.bars) || s.visual.bars.length < 2)) {
        errors.push(`Shot ${s.id}: bar_chart requires visual.bars with >= 2 items`);
      }
      if (tpl === 'line_chart' && (!Array.isArray(s.visual.points) || s.visual.points.length < 2)) {
        errors.push(`Shot ${s.id}: line_chart requires visual.points with >= 2 points`);
      }
      if (tpl === 'pie_donut' && (!Array.isArray(s.visual.slices) || s.visual.slices.length < 2)) {
        errors.push(`Shot ${s.id}: pie_donut requires visual.slices with >= 2 slices`);
      }
      if (tpl === 'timeline_steps' && (!Array.isArray(s.visual.steps) || s.visual.steps.length < 2)) {
        errors.push(`Shot ${s.id}: timeline_steps requires visual.steps with >= 2 steps`);
      }
      if (tpl === 'comparison_split' && (!s.visual.left || !s.visual.right)) {
        errors.push(`Shot ${s.id}: comparison_split requires both visual.left and visual.right`);
      }
      if ((s.visual.headline ?? '').length > 110) {
        warnings.push(`Shot ${s.id}: visual.headline length (${s.visual.headline?.length}) > 110 chars — keep slides crisp`);
      }
    }
  } else if (engine === 'ai-video') {
    if (script.ai?.provider && !(AI_PROVIDERS as readonly string[]).includes(script.ai.provider)) {
      errors.push(`Unknown ai.provider "${script.ai.provider}"`);
    }
    if (
      script.ai?.defaultContinuityMode &&
      !(AI_CONTINUITY_MODES as readonly string[]).includes(script.ai.defaultContinuityMode)
    ) {
      errors.push(`Unknown ai.defaultContinuityMode "${script.ai.defaultContinuityMode}"`);
    }
    const aiPrompt = s.aiShot?.prompt?.trim() ?? '';
    if (!aiPrompt) {
      errors.push(`Shot ${s.id}: ai-video requires aiShot.prompt`);
    } else {
      if (aiPrompt.length < 15) {
        errors.push(`Shot ${s.id}: aiShot.prompt too short (${aiPrompt.length} chars, min 15)`);
      }
      if (/[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(aiPrompt)) {
        warnings.push(
          `Shot ${s.id}: aiShot.prompt contains Vietnamese diacritics — English prompts produce higher quality in Google Flow / Veo / Kling`
        );
      }
    }

    if (
      s.aiShot?.continuityMode &&
      !(AI_CONTINUITY_MODES as readonly string[]).includes(s.aiShot.continuityMode)
    ) {
      errors.push(`Shot ${s.id}: unknown aiShot.continuityMode "${s.aiShot.continuityMode}"`);
    }
    const anchorIds = new Set((script.ai?.anchors ?? []).map((a) => a.id?.trim()).filter(Boolean));
    for (const refId of s.aiShot?.referenceIds ?? []) {
      if (!anchorIds.has(refId.trim())) {
        errors.push(`Shot ${s.id}: unknown aiShot.referenceId "${refId}" (missing in ai.anchors)`);
      }
    }
    const totalRefs = (s.aiShot?.referenceIds?.length ?? 0) + (s.aiShot?.referenceImages?.length ?? 0);
    if (totalRefs > 3) {
      errors.push(`Shot ${s.id}: ${totalRefs} reference images exceed Veo 3.1 limit of 3`);
    }
    if (s.aiShot?.continuityMode === 'ingredients' && s.aiShot?.lastFrame?.trim()) {
      errors.push(
        `Shot ${s.id}: continuityMode "ingredients" cannot be combined with lastFrame (Veo 3.1 REST mutual exclusion)`
      );
    }
  } else {
    const crowdRegex =
      /(đông\s*đúc|đám\s*đông|chật\s*kín|đông\s*nghịt|hàng\s*chục|nhiều\s*người|crowded|crowd|packed|dozens|hundreds|busy\s+hall|traffic\s+jam|many\s+people)/i;
    if (crowdRegex.test(s.narration)) {
      const maxActorsInBeat = Math.max(
        s.actors?.length ?? 0,
        ...(s.cues?.map((c) => c.actors?.length ?? 0) ?? [0])
      );
      const shadiaoCrowd = (s as { shadiaoShot?: { crowd?: string } }).shadiaoShot?.crowd;
      const hasCrowdFlag = Boolean((s as { crowdHint?: boolean }).crowdHint) || Boolean(shadiaoCrowd && shadiaoCrowd !== 'none');
      if (maxActorsInBeat < 5 && !hasCrowdFlag) {
        warnings.push(
          `Shot ${s.id}: narration implies a crowd ("${s.narration.match(crowdRegex)?.[0]}") with only ${maxActorsInBeat} actors — ensure world renders extra background crowd or set "crowdHint": true`
        );
      }
    }
  }
}

if (engine === 'ai-video') {
  const seenAnchors = new Set<string>();
  for (const a of script.ai?.anchors ?? []) {
    const id = a.id?.trim();
    if (!id) {
      errors.push('ai.anchors entry missing non-empty id');
      continue;
    }
    if (seenAnchors.has(id)) errors.push(`Duplicate ai.anchors id "${id}"`);
    seenAnchors.add(id);
    if (a.type && !(AI_ANCHOR_TYPES as readonly string[]).includes(a.type)) {
      errors.push(`Anchor "${id}": invalid type "${a.type}"`);
    }
    if (!a.name?.trim()) errors.push(`Anchor "${id}": missing name`);
    if (!a.description?.trim()) errors.push(`Anchor "${id}": missing description`);
    if (!a.imagePrompt?.trim()) errors.push(`Anchor "${id}": missing imagePrompt`);
  }

  const hasAnyContinuity =
    (script.ai?.anchors?.length ?? 0) > 0 ||
    script.scenes.some(
      (s) =>
        s.aiShot?.continuityMode === 'chain_last_frame' ||
        s.aiShot?.continuityMode === 'first_last_frame' ||
        s.aiShot?.continuityMode === 'extend' ||
        (s.aiShot?.referenceImages?.length ?? 0) > 0 ||
        Boolean(s.aiShot?.firstFrame?.trim())
    );
  if (script.scenes.length >= 4 && !hasAnyContinuity) {
    warnings.push(
      'NO_CONTINUITY_ANCHORS: 4+ AI shots without ai.anchors or chain_last_frame/first_last_frame risk disconnected visuals across cuts'
    );
  }
}

console.log(
  JSON.stringify({
    ok: errors.length === 0,
    engine,
    language: script.language ?? 'vi',
    ttsEngine,
    shots: script.scenes.length,
    totalWords: words.length,
    targetDurationSec,
    maxDurationSec,
    estDurationSec: Number(estDurationSec.toFixed(1)),
    errors,
    warnings,
  })
);
if (errors.length > 0) process.exit(1);
