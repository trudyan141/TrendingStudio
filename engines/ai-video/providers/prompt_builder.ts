import {
  AI_VISUAL_STYLES,
  resolveShotContinuityMode,
  type AiAnchorAsset,
  type AiShotSpec,
  type AiVisualStyleId,
  type ResolvedAiConfig,
} from '../schema.js';

function cleanSentence(text: string): string {
  return text.trim().replace(/[.\s]+$/, '');
}

function selectShotAnchors(cfg: ResolvedAiConfig, shot: AiShotSpec, mode: string): AiAnchorAsset[] {
  if (!cfg.anchors.length) return [];
  if (shot.referenceIds?.length) {
    const byId = new Map(cfg.anchors.map((a) => [a.id, a]));
    return shot.referenceIds
      .map((id) => byId.get(id.trim()))
      .filter((a): a is AiAnchorAsset => Boolean(a))
      .slice(0, 3);
  }
  if (mode === 'ingredients') {
    return cfg.anchors.slice(0, 3);
  }
  return [];
}

/**
 * Assemble a clean, self-contained English generation prompt for Google Flow / Veo / Kling
 * combining continuity anchors/transitions, shot prompt, camera direction, lighting mood,
 * global style bible, and 9:16 full-bleed safety rules.
 */
export function buildFullShotPrompt(
  cfg: ResolvedAiConfig,
  shot: AiShotSpec,
  _narration?: string,
  opts?: { sceneIndex?: number; prevBeat?: string }
): string {
  const sceneIndex = opts?.sceneIndex ?? 0;
  const mode = resolveShotContinuityMode(cfg, shot, sceneIndex);
  const parts: string[] = [];

  if (shot.transitionFromPrevious?.trim()) {
    parts.push(`Continuity: ${cleanSentence(shot.transitionFromPrevious)}.`);
  } else if (mode === 'chain_last_frame' && sceneIndex > 0) {
    parts.push(
      'Continuity: Continuing seamlessly from the exact end frame of the previous shot, preserving lighting, geography, and subject appearance.'
    );
  }

  parts.push(`${cleanSentence(shot.prompt)}.`);

  const matchedAnchors = selectShotAnchors(cfg, shot, mode);
  if (matchedAnchors.length > 0) {
    const names = matchedAnchors.map((a) => `@${a.name.replace(/\s+/g, '')}`);
    const descs = matchedAnchors
      .map((a) => (a.description ? `${a.name} (${cleanSentence(a.description)})` : a.name))
      .join('; ');
    parts.push(`Consistent assets (${names.join(', ')}): ${descs}.`);
  }

  if (cfg.worldContext) {
    parts.push(`Setting continuity: ${cleanSentence(cfg.worldContext)}.`);
  }

  if (shot.camera?.trim()) {
    parts.push(`Camera: ${cleanSentence(shot.camera)}.`);
  }
  if (shot.mood?.trim()) {
    parts.push(`Lighting/Mood: ${cleanSentence(shot.mood)}.`);
  }

  const preset = AI_VISUAL_STYLES[cfg.stylePreset as AiVisualStyleId];
  if (preset?.prompt) {
    parts.push(`${cleanSentence(preset.prompt)}.`);
  }
  if (cfg.styleBible) {
    parts.push(`${cleanSentence(cfg.styleBible)}.`);
  }

  parts.push(
    `Vertical ${cfg.aspectRatio} portrait composition, subject centered in safe frame, cinematic motion, full-bleed borderless frame, no on-screen text, no subtitles, no watermarks.`
  );

  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

export function buildNegativePrompt(cfg: ResolvedAiConfig, shot: AiShotSpec): string {
  const base = cfg.negativePrompt.trim();
  const extra = shot.negativePrompt?.trim();
  if (!extra) return base;
  return `${base}, ${extra}`;
}
