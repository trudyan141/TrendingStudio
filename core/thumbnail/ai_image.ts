import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { generateImageViaGeminiWeb } from '../llm/gemini_web.js';
import { readTrendSettings } from '../trends/radar.js';
import { addThumbnailVersion, listThumbnailVersions, versionsDirFor } from './store.js';
import {
  getPlatformPreset,
  THUMBNAIL_LANGUAGES,
  type ThumbnailArchetypeId,
  type ThumbnailColorPresetId,
  type ThumbnailLanguage,
  type ThumbnailPlatformId,
  type ThumbnailTextMode,
  type ThumbnailVersionItem,
} from './types.js';

export type RemasterProvider = 'gemini_web' | 'gemini_api' | 'antigravity';
export type RemasterStyleMode = 'clean_cinematic' | 'dramatic_emotion' | 'outpaint_vertical' | 'outpaint_landscape';

export interface ThumbnailAiPromptInput {
  platformId: ThumbnailPlatformId;
  customWidth?: number;
  customHeight?: number;
  language: ThumbnailLanguage;
  videoTitle: string;
  contentSummary: string;
  visualConcept?: string;
  caption?: string;
  badge?: string;
  textMode: ThumbnailTextMode;
  archetype: ThumbnailArchetypeId;
  colorPreset: ThumbnailColorPresetId;
  customNotes?: string;
  hasClipGrid?: boolean;
  hasHeroFrame?: boolean;
  hasExtraRef?: boolean;
}

export interface ThumbnailVersionActionResult {
  ok: boolean;
  version?: ThumbnailVersionItem;
  versions?: ThumbnailVersionItem[];
  provider: RemasterProvider;
  model: string;
  promptUsed: string;
  referencePaths?: string[];
  antigravityDispatched?: boolean;
  antigravityConversationId?: string | null;
  antigravityReason?: string;
  outputTargetPath?: string;
  tokensUsed?: number;
  needsPaidBilling?: boolean;
  error?: string;
}

const ARCHETYPE_ART_DIRECTION: Record<ThumbnailArchetypeId, string> = {
  depth: '3D layered depth composition: separate the real main subject sharply in front of their authentic video environment with subtle background depth blur and punchy rim lighting.',
  shock: 'High-impact viral reaction/stat composition: intense dynamic close-up/medium framing of the real clip subject(s) reacting to the key object or moment inside their authentic setting, with high-contrast lighting.',
  cinema: 'Cinematic movie-poster composition framing the real clip subject(s) and iconic prop in their authentic environment with rich contrast, subtle vignette, and crisp depth of field.',
  arrow: 'Mystery-reveal composition spotlighting the key real object or detail from the video inside the authentic scene, drawing immediate viewer curiosity.',
  before_after: 'Split-screen contrast composition comparing two real moments or states from the clip (e.g., muted left side vs vivid dramatic right side).',
  vs: 'Dynamic face-off split composition contrasting two real subjects, locations, or choices shown in the video.',
  proof: 'Authentic close-up focal composition pairing the real clip presenter/character beside the actual real-world prop, dish, screen, or proof object from the video.',
  clean: 'Minimalist modern composition keeping the real hero subject and iconic prop centered inside the safe zone with bold contrast and clean negative space.',
};

const COLOR_MOOD_DESC: Record<ThumbnailColorPresetId, string> = {
  yellow: 'electric yellow (#FFE600) & deep obsidian contrast accents',
  red: 'urgent crimson red (#FF2A2A) & bright white dramatic accents',
  cyan: 'neon cyan (#22F0FF) & deep midnight blue tech accents',
  white: 'clean crisp white & sleek charcoal minimalist accents',
  lime: 'vibrant neon lime (#A3FF12) & dark slate high-energy accents',
  gold: 'warm cinematic gold (#F59E0B) & deep navy luxury accents',
};

function safeZoneGuidance(platformId: ThumbnailPlatformId): string {
  if (platformId === 'youtube_16x9' || platformId === 'facebook_16x9') {
    return 'Keep the bottom-right corner uncluttered (platform duration badge sits there).';
  }
  if (platformId === 'tiktok_9x16' || platformId === 'reels_9x16') {
    return 'Frame the main subject and any text strictly inside the central 3:4 profile crop box, keeping the bottom 25% and right 14% edge clear of UI overlays.';
  }
  if (platformId === 'shorts_9x16' || platformId === 'facebook_9x16') {
    return 'Keep the focal subject and text centered in the middle 60% vertical safe zone, clear of top bar, bottom caption area, and right-edge action icons.';
  }
  return 'Keep the main subject and focal elements well-centered inside the central 85% safe zone.';
}

function quoteForPrompt(text: string): string {
  return `"${text.replace(/["“”]/g, "'").trim()}"`;
}

/**
 * Builds a complete, structured Nano Banana 2 / Gemini natural-language CTR prompt
 * combining: video summary, title, Information Split text mode, declared image roles,
 * color/style art direction, and platform safe-zone rules.
 */
export function buildFullThumbnailPrompt(input: ThumbnailAiPromptInput): string {
  const preset = getPlatformPreset(input.platformId, input.customWidth, input.customHeight);
  const langObj = THUMBNAIL_LANGUAGES.find((l) => l.id === input.language) ?? THUMBNAIL_LANGUAGES[0];
  const aspectLabel = preset.aspect === 'custom' ? `${preset.width}x${preset.height}` : preset.aspect;
  const orientationWord =
    preset.orientation === 'portrait' ? 'vertical' : preset.orientation === 'square' ? 'square' : 'horizontal';

  const sections: string[] = [];

  sections.push(
    `Create ONE ultra-clickable ${orientationWord} ${aspectLabel} (${preset.width}x${preset.height}) viral thumbnail image for ${preset.label}.` +
      (input.videoTitle.trim()
        ? ` Video title (${langObj.englishName}): ${quoteForPrompt(input.videoTitle)}. Create strong visual curiosity and emotional stakes without copying the full title verbatim.`
        : ''),
  );

  if (input.contentSummary.trim()) {
    sections.push(`Video story & real context: ${input.contentSummary.trim().slice(0, 900)}`);
  }

  if (input.visualConcept?.trim()) {
    sections.push(`Core scene concept to depict: ${input.visualConcept.trim()}`);
  } else {
    sections.push(
      `Core scene concept: Capture the single most dramatic, appetizing/intriguing hero moment directly from the video context and reference frames.`,
    );
  }

  // Strict Visual Grounding in Attached Clip References
  const imageRoles: string[] = [];
  let idx = 1;
  if (input.hasClipGrid) {
    imageRoles.push(
      `- Image ${idx} (Clip Storyboard Grid): Shows real scenes, people/characters, outfits, key objects/dishes, visual style, and locations across the video. Output ONE single clean full-bleed hero frame (NEVER output a multi-panel grid), and completely remove all burned-in subtitles, timestamps, and corner watermarks.`,
    );
    idx++;
  }
  if (input.hasHeroFrame) {
    imageRoles.push(
      `- Image ${idx} (High-Res Clip Hero Frame): Direct frame from the video showing authentic real-world appearance. Preserve the exact likeness, facial features, hair, clothing colors, visual medium (real-life / 2D / 3D / cinema), and authentic props/setting shown here while upgrading framing, lighting, expression energy, and sharpness.`,
    );
    idx++;
  }
  if (input.hasExtraRef) {
    imageRoles.push(
      `- Image ${idx} (Extra User Reference): Specific character/logo/object provided by the user to feature accurately.`,
    );
  }
  if (imageRoles.length > 0) {
    sections.push(
      [
        'Attached reference images & STRICT CLIP FIDELITY RULES (MANDATORY):',
        ...imageRoles,
        '- DO NOT invent unrelated generic studio stock models, random strangers, or wrong objects. Base the character(s), their face/hair/clothing, the hero object/dish/vehicle, AND the recognizable background environment directly on the attached video images above.',
        '- Keep the authentic video setting recognizable behind the subject (using natural depth-of-field bokeh and rich contrast so subjects and text pop) instead of replacing the real world with a generic plain black void.',
      ].join('\n'),
    );
  }

  // Typography / Hook Text Mode — never omit hook text when textMode === 'ai_text'
  const cap = (input.caption || '').trim();
  const badge = (input.badge || '').trim();
  if (input.textMode === 'ai_text') {
    if (cap) {
      sections.push(
        `MANDATORY HOOK TEXT (${langObj.englishName}): Render the EXACT short hook headline ${quoteForPrompt(cap)} prominently on the thumbnail, spelled 100% accurately with proper ${langObj.englishName} diacritics/characters. Use HUGE ultra-bold impact sans-serif typography, bright contrasting fill (matching palette) with thick black outline and drop shadow so it is effortlessly readable at 168px mobile width (max 2 lines, never covering the hero face or bottom-right corner).` +
          (badge ? ` Also add a small tilted high-contrast pill badge reading ${quoteForPrompt(badge)}.` : ''),
      );
    } else {
      sections.push(
        `MANDATORY HOOK TEXT (${langObj.englishName}): YOU MUST design and render a punchy 2-to-4-word UPPERCASE curiosity-gap hook headline in ${langObj.englishName} on the thumbnail (derived from the video stakes — do NOT repeat the full title verbatim; verify exact ${langObj.englishName} spelling & diacritics). Style it in HUGE ultra-bold heavy sans-serif typography with a thick black outline and drop shadow so it is unmistakably readable at 168px mobile width.` +
          (badge ? ` Also add a small tilted high-contrast pill badge reading ${quoteForPrompt(badge)}.` : ''),
      );
    }
  } else if (input.textMode === 'leave_space') {
    const spaceSide = preset.orientation === 'portrait' ? 'upper third' : 'left or upper third';
    sections.push(
      `Text space: Keep ~35% of the ${spaceSide} slightly darker/less busy with clean bokeh/gradient so a headline can be overlaid cleanly afterward, while keeping the authentic video setting recognizable elsewhere. Do NOT bake any text, subtitles, or watermarks into the image.`,
    );
  } else {
    sections.push(
      `Pure visual mode (no text): Let the authentic video characters, props, and dramatic moment speak cleanly with ZERO lettering, subtitles, captions, or watermarks.`,
    );
  }

  sections.push(
    `Art direction & colors: ${ARCHETYPE_ART_DIRECTION[input.archetype]} Accent palette: ${COLOR_MOOD_DESC[input.colorPreset]}. Crisp studio-grade contrast, sharp eyes/hero prop focus, vibrant color separation, and zero compression artifacts.`,
  );

  sections.push(
    `CTR & Safe-Zone standards: Clear hero focal hierarchy (40-60% of frame) readable in under 1 second at 168px phone-feed width; ${safeZoneGuidance(input.platformId)}`,
  );

  if (input.customNotes?.trim()) {
    sections.push(`Additional user instructions: ${input.customNotes.trim().slice(0, 260)}`);
  }

  return sections.join('\n\n');
}

/**
 * Builds a surgical conversational edit prompt applied to an existing thumbnail version (Image 1),
 * optionally accompanied by the clip storyboard/hero frame (Image 2/3) so edits can pull authentic characters & setting from the video.
 */
export function buildConversationalEditPrompt(params: {
  editInstruction: string;
  platformId: ThumbnailPlatformId;
  customWidth?: number;
  customHeight?: number;
  language: ThumbnailLanguage;
  videoTitle?: string;
  contentSummary?: string;
  caption?: string;
  hasClipGrid?: boolean;
  hasHeroFrame?: boolean;
}): string {
  const preset = getPlatformPreset(params.platformId, params.customWidth, params.customHeight);
  const langObj = THUMBNAIL_LANGUAGES.find((l) => l.id === params.language) ?? THUMBNAIL_LANGUAGES[0];
  const aspectLabel = preset.aspect === 'custom' ? `${preset.width}x${preset.height}` : preset.aspect;

  const refLines = ['- Image 1: The current thumbnail version to modify.'];
  let idx = 2;
  if (params.hasClipGrid) {
    refLines.push(
      `- Image ${idx}: Full video storyboard grid showing the real clip subjects, outfits, objects, visual style, and authentic locations. Whenever restoring real people/characters or scene authenticity, match Image ${idx} closely and ignore any small burned-in subtitles.`,
    );
    idx++;
  }
  if (params.hasHeroFrame) {
    refLines.push(
      `- Image ${idx}: High-resolution key frame from the actual video showing exact real-world character/object details.`,
    );
  }

  return [
    `Edit Image 1 into an upgraded ${aspectLabel} (${preset.width}x${preset.height}) viral thumbnail following this exact request from the creator:\n"${params.editInstruction.trim()}"`,
    `Reference images in order:\n${refLines.join('\n')}`,
    `Language for any hook text rendered: ${langObj.englishName} (100% accurate spelling & diacritics, huge bold outline readable at 168px).` +
      (params.caption?.trim() ? ` Active short hook text reference: ${quoteForPrompt(params.caption)}.` : ''),
    params.videoTitle?.trim() ? `Video title: ${quoteForPrompt(params.videoTitle)}` : '',
    params.contentSummary?.trim() ? `Video story context: ${params.contentSummary.trim().slice(0, 420)}` : '',
    `Rules: Preserve what works in Image 1 unless asked to change it, and whenever asked to match the clip, pull real faces/characters/clothing/props/setting directly from Image 2/3 rather than inventing generic stock people. Keep surfaces free of tiny subtitles or watermarks. ${safeZoneGuidance(params.platformId)}`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function callNanoBanana2ApiMulti(params: {
  prompt: string;
  referencePaths: string[];
  outputPath: string;
  aspect: string;
}): Promise<{ model: string; tokensUsed: number }> {
  const settings = readTrendSettings();
  const apiKey = (settings.geminiApiKey || process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new Error('Chưa cấu hình Gemini API Key trong Cài đặt.');
  }

  const models = ['gemini-3.1-flash-image', 'gemini-3.1-flash-image-preview'];
  const imageParts = params.referencePaths
    .filter((p) => existsSync(p))
    .slice(0, 4)
    .map((p) => ({
      inline_data: {
        mime_type: p.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg',
        data: readFileSync(p).toString('base64'),
      },
    }));

  const validAspect = ['16:9', '9:16', '4:3', '3:4', '1:1', '16:10', '21:9'].includes(params.aspect)
    ? params.aspect === '16:10'
      ? '16:9'
      : params.aspect
    : '16:9';

  let lastErr = '';
  let sawBillingOrQuota = false;

  for (const model of models) {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [{ text: params.prompt }, ...imageParts],
          },
        ],
        generationConfig: {
          responseModalities: ['IMAGE'],
          imageConfig: { aspectRatio: validAspect },
        },
      }),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      lastErr = `${model} HTTP ${res.status}: ${errText.slice(0, 220)}`;
      if (res.status === 429 || res.status === 403 || /billing|free.?tier|quota|limit:\s*0|paid/i.test(errText)) {
        sawBillingOrQuota = true;
      }
      if (res.status === 404) continue;
      break;
    }

    const json = (await res.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ inlineData?: { data?: string }; inline_data?: { data?: string } }>;
        };
      }>;
      usageMetadata?: { totalTokenCount?: number };
    };

    const parts = json.candidates?.[0]?.content?.parts ?? [];
    const imgPart = parts.find((p) => p.inlineData?.data || p.inline_data?.data);
    const outB64 = imgPart?.inlineData?.data || imgPart?.inline_data?.data;
    if (outB64) {
      mkdirSync(join(params.outputPath, '..'), { recursive: true });
      writeFileSync(params.outputPath, Buffer.from(outB64, 'base64'));
      return { model, tokensUsed: json.usageMetadata?.totalTokenCount ?? 1800 };
    }
    lastErr = `${model} không trả về dữ liệu ảnh.`;
  }

  const err = new Error(lastErr || 'Nano Banana 2 API thất bại.') as Error & { needsPaidBilling?: boolean };
  if (sawBillingOrQuota) err.needsPaidBilling = true;
  throw err;
}

function buildAntigravityTaskPrompt(params: {
  episodeId: string;
  prompt: string;
  referencePaths: string[];
  outputTargetAbs: string;
  isEdit: boolean;
  baseVersionId?: string | null;
}): string {
  const refList = params.referencePaths.length
    ? params.referencePaths.map((p, i) => `  - Image ${i + 1}: \`${p}\``).join('\n')
    : '  - (Không đính kèm ảnh tham chiếu — tạo thuần từ brief)';
  return [
    `[TrendingStudio · AI Thumbnail ${params.isEdit ? `Edit (${params.baseVersionId || 'prev'})` : 'Generate'}]`,
    `Hãy dùng subagent \`image-generator\` (và đọc skill \`.agents/skills/thumbnail-director/SKILL.md\`) để ${params.isEdit ? 'chỉnh sửa' : 'tạo'} 1 ảnh thumbnail viral cho tập \`${params.episodeId}\`.`,
    ``,
    `1) Ảnh tham chiếu đầu vào (theo đúng thứ tự Image 1..N):`,
    refList,
    ``,
    `2) Yêu cầu thiết kế / Prompt đầy đủ:`,
    `"""`,
    params.prompt,
    `"""`,
    ``,
    `3) Lưu ảnh kết quả trực tiếp vào đúng đường dẫn:`,
    `\`${params.outputTargetAbs}\``,
    `Sau khi lưu xong file, báo lại ngắn gọn cho người dùng để bấm "↻ Quét ảnh từ Antigravity" trong Thumbnail Studio.`,
  ].join('\n');
}

export async function dispatchAntigravityThumbnailTask(params: {
  episodeId: string;
  title: string;
  taskPrompt: string;
}): Promise<{ dispatched: boolean; conversationId: string | null; reason?: string }> {
  const addr = process.env.ANTIGRAVITY_LS_ADDRESS;
  const token = process.env.ANTIGRAVITY_CSRF_TOKEN;
  if (!addr || !token) {
    return {
      dispatched: false,
      conversationId: null,
      reason: 'Studio chưa kết nối Antigravity Bridge — hãy bấm "📋 Copy Prompt" dán sang Antigravity Chat hoặc mở Studio từ Terminal của Antigravity.',
    };
  }
  try {
    const body: Record<string, unknown> = {
      title: params.title,
      model: 'pro',
      tags: ['studio-thumbnail'],
      prompt: [{ text: params.taskPrompt }],
    };
    if (process.env.ANTIGRAVITY_PROJECT_ID) body.projectId = process.env.ANTIGRAVITY_PROJECT_ID;
    const r = await fetch(`http://${addr}/product.v1.ConversationService/CreateConversation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Connect-Protocol-Version': '1',
        'x-antigravity-csrf-token': token,
      },
      body: JSON.stringify(body),
    });
    const text = await r.text();
    if (!r.ok) {
      return {
        dispatched: false,
        conversationId: null,
        reason: `Antigravity HTTP ${r.status}: ${text.slice(0, 180)}`,
      };
    }
    const data = JSON.parse(text) as { conversation?: { id?: string } };
    return { dispatched: true, conversationId: data.conversation?.id ?? null };
  } catch (err) {
    return { dispatched: false, conversationId: null, reason: (err as Error).message };
  }
}

/**
 * Unified Generate / Conversational Edit executor creating a new non-destructive Version (v1, v2, v3...).
 */
export async function executeThumbnailAiVersion(params: {
  episodeId: string;
  episodeDir: string;
  provider: RemasterProvider;
  prompt: string;
  referencePaths: string[];
  platformId: ThumbnailPlatformId;
  customWidth?: number;
  customHeight?: number;
  language: ThumbnailLanguage;
  textMode: ThumbnailTextMode;
  caption: string;
  title: string;
  archetype: ThumbnailArchetypeId;
  parentId?: string | null;
  editInstruction?: string;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<ThumbnailVersionActionResult> {
  const preset = getPlatformPreset(params.platformId, params.customWidth, params.customHeight);
  const vDir = versionsDirFor(params.episodeDir);
  const existing = listThumbnailVersions(params.episodeId, params.episodeDir);
  const nextNum = existing.reduce((mx, v) => Math.max(mx, v.versionNum || 0), 0) + 1;
  const stamp = Date.now().toString(36);
  const ext = params.provider === 'gemini_web' ? 'png' : 'png';
  const relFile = `versions/v${nextNum}_${stamp}.${ext}`;
  const absOut = resolve(params.episodeDir, 'thumbnails', relFile);
  const refs = params.referencePaths.map((p) => resolve(p)).filter((p) => existsSync(p));

  if (params.provider === 'antigravity') {
    const taskPrompt = buildAntigravityTaskPrompt({
      episodeId: params.episodeId,
      prompt: params.prompt,
      referencePaths: refs,
      outputTargetAbs: absOut,
      isEdit: Boolean(params.parentId),
      baseVersionId: params.parentId,
    });
    const dispatch = await dispatchAntigravityThumbnailTask({
      episodeId: params.episodeId,
      title: `Thumbnail ${params.episodeId} (${params.parentId ? `Edit ${params.parentId}` : 'v' + nextNum})`,
      taskPrompt,
    });
    return {
      ok: true,
      provider: 'antigravity',
      model: 'antigravity-image-generator',
      promptUsed: taskPrompt,
      referencePaths: refs,
      outputTargetPath: absOut,
      antigravityDispatched: dispatch.dispatched,
      antigravityConversationId: dispatch.conversationId,
      antigravityReason: dispatch.reason,
      versions: existing,
    };
  }

  if (params.provider === 'gemini_api') {
    try {
      params.onProgress?.(25, 'Đang gửi Prompt & ảnh tham chiếu tới Nano Banana 2 API…');
      const apiRes = await callNanoBanana2ApiMulti({
        prompt: params.prompt,
        referencePaths: refs,
        outputPath: absOut,
        aspect: preset.aspect,
      });
      const ver = addThumbnailVersion(params.episodeId, params.episodeDir, {
        parentId: params.parentId ?? null,
        kind: params.parentId ? 'ai_edit' : 'generate',
        file: relFile,
        promptUsed: params.prompt,
        editInstruction: params.editInstruction,
        provider: 'gemini_api',
        model: apiRes.model,
        platformId: params.platformId,
        width: preset.width,
        height: preset.height,
        language: params.language,
        textMode: params.textMode,
        caption: params.caption,
        title: params.title,
        archetype: params.archetype,
        isStarred: false,
      });
      return {
        ok: true,
        version: ver,
        versions: listThumbnailVersions(params.episodeId, params.episodeDir),
        provider: 'gemini_api',
        model: apiRes.model,
        promptUsed: params.prompt,
        tokensUsed: apiRes.tokensUsed,
      };
    } catch (err) {
      const e = err as Error & { needsPaidBilling?: boolean };
      return {
        ok: false,
        provider: 'gemini_api',
        model: 'gemini-3.1-flash-image',
        promptUsed: params.prompt,
        needsPaidBilling: Boolean(e.needsPaidBilling),
        error: e.needsPaidBilling
          ? 'Gemini API Free Key không hỗ trợ tạo ảnh (Google yêu cầu Paid Billing cho gemini-3.1-flash-image). Hãy chuyển sang "🌐 Gemini Web (Miễn phí $0)" hoặc "⚡ Antigravity"!'
          : e.message,
      };
    }
  }

  // Default: Gemini Web ($0, Full-Size 2K+ download + verified Quill prompt injection)
  try {
    await generateImageViaGeminiWeb({
      prompt: params.prompt,
      referenceImagePaths: refs,
      outputPath: absOut,
      onProgress: params.onProgress,
    });
    const ver = addThumbnailVersion(params.episodeId, params.episodeDir, {
      parentId: params.parentId ?? null,
      kind: params.parentId ? 'ai_edit' : 'generate',
      file: relFile,
      promptUsed: params.prompt,
      editInstruction: params.editInstruction,
      provider: 'gemini_web',
      model: 'gemini-web-nb2',
      platformId: params.platformId,
      width: preset.width,
      height: preset.height,
      language: params.language,
      textMode: params.textMode,
      caption: params.caption,
      title: params.title,
      archetype: params.archetype,
      isStarred: false,
    });
    return {
      ok: true,
      version: ver,
      versions: listThumbnailVersions(params.episodeId, params.episodeDir),
      provider: 'gemini_web',
      model: 'gemini-web-nb2',
      promptUsed: params.prompt,
      tokensUsed: 0,
    };
  } catch (err) {
    return {
      ok: false,
      provider: 'gemini_web',
      model: 'gemini-web-nb2',
      promptUsed: params.prompt,
      error: (err as Error).message,
    };
  }
}

// Backwards-compatible wrapper for legacy /remaster callers
export interface ThumbnailRemasterResult {
  ok: boolean;
  file?: string;
  url?: string;
  provider: RemasterProvider;
  model: string;
  cached?: boolean;
  tokensUsed?: number;
  needsPaidBilling?: boolean;
  error?: string;
}

export async function remasterThumbnailWithNanoBanana(params: {
  episodeId: string;
  episodeDir: string;
  sourceImagePath: string;
  platformId: ThumbnailPlatformId;
  customWidth?: number;
  customHeight?: number;
  provider: RemasterProvider;
  styleMode?: RemasterStyleMode;
  customPrompt?: string;
  forceRefresh?: boolean;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<ThumbnailRemasterResult> {
  const prompt = buildFullThumbnailPrompt({
    platformId: params.platformId,
    customWidth: params.customWidth,
    customHeight: params.customHeight,
    language: 'vi',
    videoTitle: params.episodeId,
    contentSummary: params.customPrompt || '',
    textMode: 'leave_space',
    archetype: 'cinema',
    colorPreset: 'yellow',
    customNotes: params.customPrompt,
    hasHeroFrame: existsSync(params.sourceImagePath),
  });
  const res = await executeThumbnailAiVersion({
    episodeId: params.episodeId,
    episodeDir: params.episodeDir,
    provider: params.provider,
    prompt,
    referencePaths: existsSync(params.sourceImagePath) ? [params.sourceImagePath] : [],
    platformId: params.platformId,
    customWidth: params.customWidth,
    customHeight: params.customHeight,
    language: 'vi',
    textMode: 'leave_space',
    caption: '',
    title: params.episodeId,
    archetype: 'cinema',
    onProgress: params.onProgress,
  });
  return {
    ok: res.ok,
    file: res.version?.file,
    url: res.version?.url,
    provider: res.provider,
    model: res.model,
    tokensUsed: res.tokensUsed,
    needsPaidBilling: res.needsPaidBilling,
    error: res.error,
  };
}
