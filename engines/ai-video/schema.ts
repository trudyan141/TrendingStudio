export const AI_PROVIDERS = ['google-flow', 'veo-api', 'kling-api', 'mock'] as const;
export type AiProviderId = (typeof AI_PROVIDERS)[number];

export const GOOGLE_FLOW_TIERS = ['veo3_fast', 'veo3_quality', 'veo3_lite'] as const;
export type GoogleFlowTier = (typeof GOOGLE_FLOW_TIERS)[number];

export const GOOGLE_FLOW_PLANS = ['pro', 'ultra', 'free'] as const;
export type GoogleFlowPlan = (typeof GOOGLE_FLOW_PLANS)[number];

export const VEO_API_MODELS = [
  'veo-3.1-fast-generate-preview',
  'veo-3.1-generate-preview',
  'veo-2.0-generate-001',
] as const;

export const KLING_API_MODELS = ['kling-v2-5-turbo', 'kling-v2-1', 'kling-v3'] as const;

export const AI_ASPECT_RATIOS = ['9:16', '16:9', '1:1'] as const;
export type AiAspectRatio = (typeof AI_ASPECT_RATIOS)[number];

export const AI_SUBTITLE_STYLES = ['karaoke_gold', 'clean_pill', 'none'] as const;
export type AiSubtitleStyle = (typeof AI_SUBTITLE_STYLES)[number];

export const AI_CONTINUITY_MODES = [
  'ingredients',
  'chain_last_frame',
  'first_last_frame',
  'extend',
  'independent',
] as const;
export type AiContinuityMode = (typeof AI_CONTINUITY_MODES)[number];

export const AI_ANCHOR_TYPES = ['character', 'environment', 'prop', 'style'] as const;
export type AiAnchorType = (typeof AI_ANCHOR_TYPES)[number];

export interface AiAnchorAsset {
  id: string;
  type: AiAnchorType;
  name: string;
  description: string;
  imagePrompt: string;
  imagePath?: string;
}

export const AI_VISUAL_STYLE_IDS = [
  'cinematic_doc',
  'pixar_3d',
  'noir_thriller',
  'cyber_future',
  'minimal_macro',
] as const;
export type AiVisualStyleId = (typeof AI_VISUAL_STYLE_IDS)[number];

export const AI_VISUAL_STYLES: Record<AiVisualStyleId, { label: string; prompt: string }> = {
  cinematic_doc: {
    label: 'Tài liệu điện ảnh (35mm)',
    prompt:
      'Photorealistic documentary cinematography, subtle natural film grain, shallow depth of field, atmospheric volumetric lighting, rich contrast, full-bleed borderless edge-to-edge frame',
  },
  pixar_3d: {
    label: 'Hoạt hình 3D cao cấp',
    prompt:
      'Stylized high-end 3D animated film look, expressive lighting, tactile materials, clean silhouette, vibrant cinema color grading',
  },
  noir_thriller: {
    label: 'Tối bí ẩn / Noir',
    prompt:
      'Moody neo-noir cinematography, dramatic chiaroscuro shadows, rain-slicked reflections, amber and teal highlights, suspenseful framing',
  },
  cyber_future: {
    label: 'Tương lai / Neon Sci-Fi',
    prompt:
      'Futuristic sci-fi cinema aesthetic, sleek glass and metallic textures, cyan and warm gold rim lights, anamorphic lens flare',
  },
  minimal_macro: {
    label: 'Cận cảnh tối giản / Studio',
    prompt:
      'Clean studio macro cinematography, ultra-sharp foreground subject, soft neutral backdrop, controlled rim light, smooth slow camera push',
  },
};

export const GOOGLE_FLOW_URL = 'https://labs.google/fx/tools/flow';

export interface AiVideoConfig {
  provider?: AiProviderId;
  model?: string;
  flowPlan?: GoogleFlowPlan;
  stylePreset?: AiVisualStyleId | string;
  styleBible?: string;
  worldContext?: string;
  negativePrompt?: string;
  aspectRatio?: AiAspectRatio;
  clipDurationSec?: number;
  subtitleStyle?: AiSubtitleStyle;
  keepClipAudio?: boolean;
  defaultContinuityMode?: AiContinuityMode;
  anchors?: AiAnchorAsset[];
}

export interface AiShotSpec {
  prompt: string;
  camera?: string;
  mood?: string;
  negativePrompt?: string;
  continuityMode?: AiContinuityMode;
  referenceIds?: string[];
  referenceImages?: string[];
  firstFrame?: string;
  lastFrame?: string;
  transitionFromPrevious?: string;
  clipPath?: string;
  durationSec?: number;
  trimStartSec?: number;
}

export interface ResolvedAiConfig {
  provider: AiProviderId;
  model: string;
  flowPlan: GoogleFlowPlan;
  stylePreset: AiVisualStyleId | string;
  styleBible: string;
  worldContext: string;
  negativePrompt: string;
  aspectRatio: AiAspectRatio;
  clipDurationSec: number;
  subtitleStyle: AiSubtitleStyle;
  keepClipAudio: boolean;
  defaultContinuityMode: AiContinuityMode;
  anchors: AiAnchorAsset[];
}

export function defaultModelForProvider(provider: AiProviderId): string {
  switch (provider) {
    case 'google-flow':
      return 'veo3_fast';
    case 'veo-api':
      return 'veo-3.1-fast-generate-preview';
    case 'kling-api':
      return 'kling-v2-5-turbo';
    case 'mock':
      return 'mock-v1';
  }
}

export function resolveAiConfig(ai?: AiVideoConfig, providerOverride?: AiProviderId): ResolvedAiConfig {
  const provider: AiProviderId =
    providerOverride && AI_PROVIDERS.includes(providerOverride)
      ? providerOverride
      : ai?.provider && AI_PROVIDERS.includes(ai.provider)
        ? ai.provider
        : 'google-flow';

  const useOverrideModel = providerOverride && providerOverride !== ai?.provider;
  const model = (!useOverrideModel && ai?.model?.trim()) || defaultModelForProvider(provider);

  const flowPlan: GoogleFlowPlan =
    ai?.flowPlan && GOOGLE_FLOW_PLANS.includes(ai.flowPlan) ? ai.flowPlan : 'pro';

  const aspectRatio: AiAspectRatio =
    ai?.aspectRatio && AI_ASPECT_RATIOS.includes(ai.aspectRatio) ? ai.aspectRatio : '9:16';

  const subtitleStyle: AiSubtitleStyle =
    ai?.subtitleStyle && AI_SUBTITLE_STYLES.includes(ai.subtitleStyle) ? ai.subtitleStyle : 'karaoke_gold';

  const clipDurationSec = Number(ai?.clipDurationSec ?? (provider === 'kling-api' ? 5 : 8));
  const anchors: AiAnchorAsset[] = Array.isArray(ai?.anchors)
    ? ai.anchors
        .filter((a): a is AiAnchorAsset => Boolean(a && typeof a.id === 'string' && a.id.trim()))
        .map((a) => ({
          id: a.id.trim(),
          type: AI_ANCHOR_TYPES.includes(a.type) ? a.type : 'environment',
          name: (a.name ?? a.id).trim(),
          description: (a.description ?? '').trim(),
          imagePrompt: (a.imagePrompt ?? '').trim(),
          imagePath: a.imagePath?.trim() || undefined,
        }))
    : [];

  const defaultContinuityMode: AiContinuityMode =
    ai?.defaultContinuityMode && AI_CONTINUITY_MODES.includes(ai.defaultContinuityMode)
      ? ai.defaultContinuityMode
      : anchors.length > 0
        ? 'ingredients'
        : 'independent';

  return {
    provider,
    model,
    flowPlan,
    stylePreset: ai?.stylePreset?.trim() || 'cinematic_doc',
    styleBible: ai?.styleBible?.trim() || '',
    worldContext: ai?.worldContext?.trim() || '',
    negativePrompt:
      ai?.negativePrompt?.trim() ||
      'text, watermark, subtitles, captions, logo, film border, sprocket holes, film strip, blurry, distorted hands, extra limbs',
    aspectRatio,
    clipDurationSec: Number.isFinite(clipDurationSec) && clipDurationSec > 0 ? clipDurationSec : 8,
    subtitleStyle,
    keepClipAudio: Boolean(ai?.keepClipAudio),
    defaultContinuityMode,
    anchors,
  };
}

export function resolveShotContinuityMode(
  cfg: ResolvedAiConfig,
  shot: AiShotSpec,
  sceneIndex: number
): AiContinuityMode {
  let mode: AiContinuityMode;
  if (shot.continuityMode && AI_CONTINUITY_MODES.includes(shot.continuityMode)) {
    mode = shot.continuityMode;
  } else if (shot.firstFrame?.trim() && shot.lastFrame?.trim()) {
    mode = 'first_last_frame';
  } else if ((shot.referenceIds?.length ?? 0) > 0 || (shot.referenceImages?.length ?? 0) > 0) {
    mode = 'ingredients';
  } else if (cfg.anchors.length > 0) {
    mode = cfg.defaultContinuityMode;
  } else {
    mode = cfg.defaultContinuityMode;
  }

  if (sceneIndex === 0 && (mode === 'chain_last_frame' || mode === 'extend')) {
    return cfg.anchors.length > 0 ? 'ingredients' : 'independent';
  }
  return mode;
}
