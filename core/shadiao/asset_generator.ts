import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { generateImageViaGeminiWeb } from '../llm/gemini_web.js';
import { resolveVisualStyleProfile } from '../llm/visual_style_prompts.js';
import { readTrendSettings } from '../trends/radar.js';
import { buildSinglePoseCharacterPrompt } from './asset_resolver.js';
import { syncCatalogEmbeddings } from './local_embeddings.js';
import type { ShadiaoFaceBox, ShadiaoFaceStyle, ShadiaoGenre, VaultAssetItem } from './types.js';
import { readVaultCatalog, saveAssetToVault } from './vault_store.js';

const ROOT = resolve('.');
const SPRITE_PROCESSOR = resolve(ROOT, 'core/shadiao/sprite_processor.py');

export interface GenerateShadiaoAssetOptions {
  episodeId: string;
  slotType: 'character' | 'background' | 'foreground' | 'prop' | 'vfx';
  slotId: string;
  label: string;
  genre: ShadiaoGenre;
  faceStyle?: ShadiaoFaceStyle;
  gender?: 'male' | 'female' | 'neutral';
  age?: 'child' | 'young' | 'middle' | 'elder';
  role?: 'mc' | 'antagonist' | 'ally' | 'system' | 'extra';
  prompt: string;
  /** Optional existing image path to perform Img2Img Remix (variant) of the SAME character/scene. */
  referenceImagePath?: string;
  /** Optional Style-Lock reference image from Character #1 to enforce identical 2D Manhua art style across cast! */
  styleReferencePath?: string;
  /** Keep the same Gemini Web Story Bible conversation thread (`chatUrl`) so style & story stay consistent. */
  followUp?: boolean;
  chatUrl?: string;
  /** User-provided adjustment notes when regenerating a single slot in Step 3. */
  editNotes?: string;
  /** Base background ID when painting a state/weather variant of an already-painted room/location. */
  variantOfBgId?: string;
  /** For characters: 'three_pose' generates a 1x3 Front|Action|Back sheet; 'single' generates front only. */
  sheetMode?: 'three_pose' | 'single';
  provider?: 'gemini_web' | 'gemini_api';
  saveToVault?: boolean;
  tags?: string[];
}

export interface GenerateShadiaoAssetResult {
  ok: boolean;
  imagePath?: string; // workspace-relative
  headImagePath?: string;
  bodyImagePath?: string;
  neckPivotY?: number;
  actionImagePath?: string;
  backImagePath?: string;
  bangsMaskPath?: string;
  actionBangsMaskPath?: string;
  faceBox?: ShadiaoFaceBox;
  mouthAnchor?: { x: number; y: number };
  actionFaceBox?: ShadiaoFaceBox;
  actionMouthAnchor?: { x: number; y: number };
  skinColor?: string;
  mouthSkinColor?: string;
  actionSkinColor?: string;
  actionMouthSkinColor?: string;
  hasPrebakedOpenMouth?: boolean;
  hasBeard?: boolean;
  heightScale?: number;
  cutoutApplied?: boolean;
  vaultItem?: VaultAssetItem;
  providerUsed: string;
  chatUrl?: string;
  retryAfterSec?: number;
  retryAtLocal?: string;
  error?: string;
}

function formatRetryLocalClock(secondsFromNow: number): string {
  const dt = new Date(Date.now() + Math.max(5, Math.round(secondsFromNow)) * 1000);
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function getPythonBin(): string {
  const venvPy = resolve(ROOT, '.venv/bin/python3');
  return existsSync(venvPy) ? venvPy : 'python3';
}

interface ProcessorOutput {
  poses?: { front?: string; action?: string; back?: string };
  headImagePath?: string;
  bodyImagePath?: string;
  bangsMaskPath?: string;
  actionBangsMaskPath?: string;
  rigMeta?: {
    faceBox?: ShadiaoFaceBox;
    mouthAnchor?: { x: number; y: number };
    actionFaceBox?: ShadiaoFaceBox;
    actionMouthAnchor?: { x: number; y: number };
    skinColor?: string;
    mouthSkinColor?: string;
    actionSkinColor?: string;
    actionMouthSkinColor?: string;
    hasPrebakedOpenMouth?: boolean;
    hasBeard?: boolean;
    headAnchorY?: number;
    neckPivotY?: number;
    hasBangsMask?: boolean;
  };
  outPath?: string;
}

function runSpriteProcessor(args: string[]): ProcessorOutput | null {
  if (!existsSync(SPRITE_PROCESSOR)) return null;
  const proc = spawnSync(getPythonBin(), [SPRITE_PROCESSOR, ...args], {
    encoding: 'utf8',
    timeout: 90_000,
  });
  if (proc.status !== 0) {
    console.warn(`[sprite_processor] exit ${proc.status}: ${(proc.stderr || proc.stdout).slice(0, 300)}`);
    return null;
  }
  try {
    const lines = proc.stdout.trim().split('\n');
    return JSON.parse(lines[lines.length - 1]) as ProcessorOutput;
  } catch {
    return null;
  }
}

const GEMINI_IMAGE_API_MODELS = [
  'gemini-3.1-flash-image',
  'gemini-3.1-flash-image-preview',
  'imagen-4.0-fast-generate-001',
] as const;

function parseRetryDelaySeconds(rawBody: string, retryAfterHeader: string | null): number | undefined {
  if (retryAfterHeader) {
    const num = Number(retryAfterHeader.trim());
    if (Number.isFinite(num) && num > 0) return Math.ceil(num);
  }
  const m = rawBody.match(/"retryDelay"\s*:\s*"(\d+(?:\.\d+)?)s"/i) || rawBody.match(/retry in\s+(\d+(?:\.\d+)?)\s*s/i);
  if (m) {
    const secs = Math.ceil(Number(m[1]));
    if (Number.isFinite(secs) && secs > 0) return secs;
  }
  return undefined;
}

async function generateViaGeminiImageApi(
  prompt: string,
  outAbs: string,
  refAbs?: string,
): Promise<{
  ok: boolean;
  modelUsed?: string;
  retryAfterSec?: number;
  retryAtLocal?: string;
  isFreeTierZeroLimit?: boolean;
  error?: string;
}> {
  const settings = readTrendSettings();
  const apiKey = (process.env.GEMINI_API_KEY || settings.geminiApiKey || '').trim();
  if (!apiKey) {
    return { ok: false, error: 'Chưa cấu hình GEMINI_API_KEY. Hãy chọn Gemini Web Free hoặc nhập API key.' };
  }

  const errors: string[] = [];
  let minRetrySec: number | undefined;
  let zeroLimitCount = 0;

  for (const model of GEMINI_IMAGE_API_MODELS) {
    try {
      let resp: Response;
      if (model.startsWith('imagen-')) {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:predict?key=${encodeURIComponent(apiKey)}`;
        resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            instances: [{ prompt }],
            parameters: { sampleCount: 1, aspectRatio: '16:9' },
          }),
        });
      } else {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const parts: Array<Record<string, unknown>> = [{ text: prompt }];
        if (refAbs && existsSync(refAbs)) {
          const b64 = readFileSync(refAbs).toString('base64');
          parts.push({ inlineData: { mimeType: 'image/png', data: b64 } });
        }
        resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: { responseModalities: ['IMAGE', 'TEXT'] },
          }),
        });
      }

      if (!resp.ok) {
        const fullErrText = await resp.text();
        const retrySec = parseRetryDelaySeconds(fullErrText, resp.headers.get('retry-after'));
        if (retrySec && (minRetrySec === undefined || retrySec < minRetrySec)) {
          minRetrySec = retrySec;
        }
        const isZeroLimit = /limit\s*:\s*0|free_tier.*limit|billing/i.test(fullErrText);
        if (isZeroLimit) zeroLimitCount++;
        errors.push(`${model} HTTP ${resp.status}${isZeroLimit ? ' (Free Tier limit=0)' : retrySec ? ` (retry ${retrySec}s)` : ''}`);
        continue;
      }

      if (model.startsWith('imagen-')) {
        const data = (await resp.json()) as { predictions?: Array<{ bytesBase64Encoded?: string }> };
        const imgB64 = data.predictions?.[0]?.bytesBase64Encoded;
        if (imgB64) {
          writeFileSync(outAbs, Buffer.from(imgB64, 'base64'));
          return { ok: true, modelUsed: model };
        }
        errors.push(`${model}: không trả về ảnh`);
        continue;
      }

      const data = (await resp.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ inlineData?: { data?: string } }> } }>;
      };
      const imgB64 = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData?.data;
      if (imgB64) {
        writeFileSync(outAbs, Buffer.from(imgB64, 'base64'));
        return { ok: true, modelUsed: model };
      }
      errors.push(`${model}: phản hồi không chứa ảnh`);
    } catch (err) {
      errors.push(`${model}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  const allZeroLimit = zeroLimitCount >= GEMINI_IMAGE_API_MODELS.length - 1 && !minRetrySec;
  const retryAtLocal = minRetrySec ? formatRetryLocalClock(minRetrySec) : undefined;
  const userMsg = allZeroLimit
    ? `API Key hiện tại ở gói Free (Google khóa limit=0 cho các model tạo ảnh: ${errors.join(' | ')}). Hãy ưu tiên dùng Gemini Web Free sau khi hết quá tải hoặc gắn Billing cho API Key.`
    : retryAtLocal
      ? `Các model Gemini Image API tạm hết hạn mức (${errors.join(' | ')}). Có thể thử lại sau ${minRetrySec} giây (lúc ${retryAtLocal}).`
      : `Không thể tạo ảnh qua chuỗi model API (${errors.join(' | ')}).`;

  return {
    ok: false,
    retryAfterSec: minRetrySec,
    retryAtLocal,
    isFreeTierZeroLimit: allZeroLimit,
    error: userMsg,
  };
}

function inferHeightScale(age?: string, role?: string): number {
  if (role === 'system' || age === 'child') return 0.72;
  if (role === 'antagonist') return 1.08;
  if (age === 'elder') return 1.02;
  return 1.0;
}

/**
 * Generates or Img2Img-remixes a Shadiao v2 Art-First asset:
 *  - Characters: 1-shot 3-Pose Turnaround Sheet (Front | Action | Back) -> auto-split + Apple Vision/Chroma cutout
 *    + animeface faceBox + cheek skinColor + bangsMask extraction!
 *  - Backgrounds: 16:9 Painted 2D Donghua illustration.
 *  - Foreground Overlays / Mid-Props: clean transparent alpha cutouts.
 *  - Saves permanently into Global Asset Vault + incrementally updates Local ONNX `catalog_vectors.bin`.
 */
export async function generateShadiaoAsset(opts: GenerateShadiaoAssetOptions): Promise<GenerateShadiaoAssetResult> {
  const epAssetsDir = resolve(ROOT, 'workspace/output', opts.episodeId, 'shadiao_assets');
  mkdirSync(epAssetsDir, { recursive: true });

  const ts = Date.now();
  const rawOutAbs = join(epAssetsDir, `${opts.slotType}_${opts.slotId}_${ts}_raw.png`);
  const refAbs =
    opts.referenceImagePath && !opts.referenceImagePath.includes('://')
      ? resolve(ROOT, opts.referenceImagePath)
      : undefined;
  const styleRefAbs =
    !refAbs && opts.styleReferencePath && !opts.styleReferencePath.includes('://')
      ? resolve(ROOT, opts.styleReferencePath)
      : undefined;

  const attachedRef = refAbs && existsSync(refAbs) ? refAbs : undefined;
  const editNoteClause = opts.editNotes?.trim() ? ` Requested edits/adjustments: ${opts.editNotes.trim()}.` : '';

  const styleProfile = resolveVisualStyleProfile('shadiao-bear', opts.faceStyle ?? 'full_chibi');
  let fullPrompt: string;
  if (attachedRef && opts.variantOfBgId) {
    fullPrompt = `Create an image transforming the attached reference location while keeping the EXACT SAME room layout, architectural perspective, walls, doors, windows, and furniture positions, changing ONLY the weather/time/state as described:${editNoteClause} ${opts.prompt}`;
  } else if (attachedRef && opts.editNotes?.trim()) {
    fullPrompt = `Edit and redraw the attached character/scene while strictly preserving our locked style (${styleProfile.labelEn}), applying these specific changes:${editNoteClause} ${opts.prompt}`;
  } else if (attachedRef) {
    fullPrompt = `Create an image based on the attached reference character/scene, strictly preserving our locked style (${styleProfile.labelEn}), applying these exact changes:${editNoteClause} ${opts.prompt}`;
  } else if (opts.followUp || opts.chatUrl) {
    fullPrompt = `Continuing our Story Bible and locked style (${styleProfile.labelEn}) from this conversation, create this distinct image (keep unique identity and outfit, do NOT copy another character's face):${editNoteClause} ${opts.prompt}`;
  } else if (styleRefAbs && existsSync(styleRefAbs)) {
    fullPrompt = `Create an image in our locked style (${styleProfile.labelEn}), depicting this distinct character/subject:${editNoteClause} ${opts.prompt}`;
  } else {
    fullPrompt = `Create an image:${editNoteClause} ${opts.prompt}`;
  }

  const provider = opts.provider ?? 'gemini_web';
  let providerUsed: string = provider;
  let usedChatUrl: string | undefined = opts.chatUrl;
  let usedSequentialSinglePose = false;
  let seqFrontRawAbs: string | undefined;
  let seqActionRawAbs: string | undefined;
  let seqBackRawAbs: string | undefined;

  if (provider === 'gemini_api') {
    const res = await generateViaGeminiImageApi(fullPrompt, rawOutAbs, attachedRef);
    if (!res.ok) {
      return {
        ok: false,
        providerUsed: 'gemini_api',
        retryAfterSec: res.retryAfterSec,
        retryAtLocal: res.retryAtLocal,
        error: res.error,
      };
    }
    providerUsed = res.modelUsed || 'gemini_api';
  } else {
    // Priority #1 (User Rule 11): ALWAYS try Gemini Web Free (Nano Banana 2) FIRST ($0, 0 Antigravity tokens)
    let webErr: unknown = null;
    let webOk = false;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        const promptForAttempt =
          attempt === 1
            ? fullPrompt
            : `Generate a clean 2D anime/manhua illustration (no real people, stylized cartoon art):${editNoteClause} ${opts.prompt.replace(/\b(blood|gore|loli|kill|murder|corpse)\b/gi, 'dramatic')}`;
        const webRes = await generateImageViaGeminiWeb({
          prompt: promptForAttempt,
          referenceImagePath: attachedRef,
          outputPath: rawOutAbs,
          followUp: attempt === 1 ? Boolean(opts.followUp || opts.chatUrl) : false,
          chatUrl: attempt === 1 ? usedChatUrl : undefined,
          timeoutMs: 150_000,
        });
        if (webRes.chatUrl) usedChatUrl = webRes.chatUrl;
        webOk = true;
        providerUsed = attempt === 1 ? 'gemini_web' : 'gemini_web_retry';
        break;
      } catch (err) {
        webErr = err;
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 3000));
        }
      }
    }

    // Fallback 1B: If complex 1x3 character turnaround sheet fails on Gemini Web, generate cleaner single poses sequentially (Front -> Action -> Back)!
    if (!webOk && opts.slotType === 'character' && (opts.sheetMode ?? 'three_pose') === 'three_pose') {
      const charSpec = {
        id: opts.slotId,
        name: opts.label,
        gender: opts.gender ?? 'male',
        age: opts.age ?? 'young',
        genre: opts.genre,
        role: opts.role ?? 'mc',
        description: opts.prompt,
        voiceRole: 'mc_witty' as const,
      };
      try {
        const fRaw = join(epAssetsDir, `char_${opts.slotId}_${ts}_front_raw.png`);
        const fRes = await generateImageViaGeminiWeb({
          prompt: buildSinglePoseCharacterPrompt(charSpec, 'front'),
          referenceImagePath: attachedRef,
          outputPath: fRaw,
          followUp: Boolean(usedChatUrl),
          chatUrl: usedChatUrl,
          timeoutMs: 150_000,
        });
        if (fRes.chatUrl) usedChatUrl = fRes.chatUrl;
        seqFrontRawAbs = fRaw;
        usedSequentialSinglePose = true;
        webOk = true;
        providerUsed = 'gemini_web_sequential';
        // Generate Action & Back using Front as visual lock reference (best-effort; front alone is already usable!)
        try {
          const aRaw = join(epAssetsDir, `char_${opts.slotId}_${ts}_action_raw.png`);
          await generateImageViaGeminiWeb({
            prompt: buildSinglePoseCharacterPrompt(charSpec, 'action'),
            referenceImagePath: fRaw,
            outputPath: aRaw,
            followUp: true,
            chatUrl: usedChatUrl,
            timeoutMs: 140_000,
          });
          seqActionRawAbs = aRaw;
        } catch {
          // non-fatal
        }
        try {
          const bRaw = join(epAssetsDir, `char_${opts.slotId}_${ts}_back_raw.png`);
          await generateImageViaGeminiWeb({
            prompt: buildSinglePoseCharacterPrompt(charSpec, 'back'),
            referenceImagePath: fRaw,
            outputPath: bRaw,
            followUp: true,
            chatUrl: usedChatUrl,
            timeoutMs: 140_000,
          });
          seqBackRawAbs = bRaw;
        } catch {
          // non-fatal
        }
      } catch (seqErr) {
        webErr = seqErr;
      }
    }

    if (!webOk) {
      // Priority #2: Multi-model Gemini Image API fallback chain (with exact retryAfterSec & Free Tier limit=0 reporting!)
      const settings = readTrendSettings();
      if ((process.env.GEMINI_API_KEY || settings.geminiApiKey || '').trim()) {
        const apiRes = await generateViaGeminiImageApi(fullPrompt, rawOutAbs, attachedRef);
        if (apiRes.ok) {
          providerUsed = apiRes.modelUsed ? `gemini_api_fallback:${apiRes.modelUsed}` : 'gemini_api_fallback';
        } else {
          return {
            ok: false,
            providerUsed: 'gemini_web',
            retryAfterSec: apiRes.retryAfterSec,
            retryAtLocal: apiRes.retryAtLocal,
            error: `Gemini Web thất bại (${webErr instanceof Error ? webErr.message : String(webErr)}). Fallback API: ${apiRes.error}`,
          };
        }
      } else {
        return {
          ok: false,
          providerUsed: 'gemini_web',
          error: webErr instanceof Error ? webErr.message : String(webErr),
        };
      }
    }
  }

  let cutoutApplied = false;
  let frontRel = relative(ROOT, seqFrontRawAbs || rawOutAbs).replace(/\\/g, '/');
  let headRel: string | undefined;
  let bodyRel: string | undefined;
  let neckPivotY: number | undefined;
  let actionRel: string | undefined;
  let backRel: string | undefined;
  let bangsRel: string | undefined;
  let actionBangsRel: string | undefined;
  let faceBox: ShadiaoFaceBox | undefined;
  let mouthAnchor: { x: number; y: number } | undefined;
  let actionFaceBox: ShadiaoFaceBox | undefined;
  let actionMouthAnchor: { x: number; y: number } | undefined;
  let skinColor: string | undefined;
  let mouthSkinColor: string | undefined;
  let actionSkinColor: string | undefined;
  let actionMouthSkinColor: string | undefined;
  let hasPrebakedOpenMouth: boolean | undefined;
  let hasBeard: boolean | undefined;
  let headAnchorY: number | undefined;
  const heightScale = inferHeightScale(opts.age, opts.role);

  if (opts.slotType === 'character') {
    const prefix = `char_${opts.slotId}_${ts}`;
    if (usedSequentialSinglePose && seqFrontRawAbs) {
      const fOut = runSpriteProcessor(['character', '--in', seqFrontRawAbs, '--out-dir', epAssetsDir, '--prefix', prefix, '--pose', 'front']);
      if (fOut?.poses?.front && existsSync(fOut.poses.front)) {
        cutoutApplied = true;
        frontRel = relative(ROOT, fOut.poses.front).replace(/\\/g, '/');
        if (fOut.headImagePath && existsSync(fOut.headImagePath)) headRel = relative(ROOT, fOut.headImagePath).replace(/\\/g, '/');
        if (fOut.bodyImagePath && existsSync(fOut.bodyImagePath)) bodyRel = relative(ROOT, fOut.bodyImagePath).replace(/\\/g, '/');
        if (fOut.bangsMaskPath && existsSync(fOut.bangsMaskPath)) bangsRel = relative(ROOT, fOut.bangsMaskPath).replace(/\\/g, '/');
        faceBox = fOut.rigMeta?.faceBox;
        mouthAnchor = fOut.rigMeta?.mouthAnchor;
        skinColor = fOut.rigMeta?.skinColor;
        mouthSkinColor = fOut.rigMeta?.mouthSkinColor;
        hasPrebakedOpenMouth = fOut.rigMeta?.hasPrebakedOpenMouth;
        hasBeard = fOut.rigMeta?.hasBeard;
        headAnchorY = fOut.rigMeta?.headAnchorY;
        neckPivotY = fOut.rigMeta?.neckPivotY;
      }
      if (seqActionRawAbs && existsSync(seqActionRawAbs)) {
        const aOut = runSpriteProcessor(['character', '--in', seqActionRawAbs, '--out-dir', epAssetsDir, '--prefix', prefix, '--pose', 'action']);
        if (aOut?.poses?.action && existsSync(aOut.poses.action)) {
          actionRel = relative(ROOT, aOut.poses.action).replace(/\\/g, '/');
          actionFaceBox = aOut.rigMeta?.actionFaceBox;
          actionMouthAnchor = aOut.rigMeta?.actionMouthAnchor;
          actionSkinColor = aOut.rigMeta?.actionSkinColor;
          actionMouthSkinColor = aOut.rigMeta?.actionMouthSkinColor;
          if (aOut.actionBangsMaskPath && existsSync(aOut.actionBangsMaskPath)) {
            actionBangsRel = relative(ROOT, aOut.actionBangsMaskPath).replace(/\\/g, '/');
          }
        }
      }
      if (seqBackRawAbs && existsSync(seqBackRawAbs)) {
        const bOut = runSpriteProcessor(['character', '--in', seqBackRawAbs, '--out-dir', epAssetsDir, '--prefix', prefix, '--pose', 'back']);
        if (bOut?.poses?.back && existsSync(bOut.poses.back)) {
          backRel = relative(ROOT, bOut.poses.back).replace(/\\/g, '/');
        }
      }
    } else {
      const mode = opts.sheetMode ?? 'three_pose';
      const procOut = runSpriteProcessor([
        mode === 'three_pose' ? 'split-sheet' : 'character',
        '--in',
        rawOutAbs,
        '--out-dir',
        epAssetsDir,
        '--prefix',
        prefix,
      ]);
      if (procOut?.poses?.front && existsSync(procOut.poses.front)) {
        cutoutApplied = true;
        frontRel = relative(ROOT, procOut.poses.front).replace(/\\/g, '/');
        if (procOut.headImagePath && existsSync(procOut.headImagePath)) {
          headRel = relative(ROOT, procOut.headImagePath).replace(/\\/g, '/');
        }
        if (procOut.bodyImagePath && existsSync(procOut.bodyImagePath)) {
          bodyRel = relative(ROOT, procOut.bodyImagePath).replace(/\\/g, '/');
        }
        if (procOut.poses.action && existsSync(procOut.poses.action)) {
          actionRel = relative(ROOT, procOut.poses.action).replace(/\\/g, '/');
        }
        if (procOut.poses.back && existsSync(procOut.poses.back)) {
          backRel = relative(ROOT, procOut.poses.back).replace(/\\/g, '/');
        }
        if (procOut.bangsMaskPath && existsSync(procOut.bangsMaskPath)) {
          bangsRel = relative(ROOT, procOut.bangsMaskPath).replace(/\\/g, '/');
        }
        if (procOut.actionBangsMaskPath && existsSync(procOut.actionBangsMaskPath)) {
          actionBangsRel = relative(ROOT, procOut.actionBangsMaskPath).replace(/\\/g, '/');
        }
        faceBox = procOut.rigMeta?.faceBox;
        mouthAnchor = procOut.rigMeta?.mouthAnchor;
        actionFaceBox = procOut.rigMeta?.actionFaceBox;
        actionMouthAnchor = procOut.rigMeta?.actionMouthAnchor;
        skinColor = procOut.rigMeta?.skinColor;
        mouthSkinColor = procOut.rigMeta?.mouthSkinColor;
        actionSkinColor = procOut.rigMeta?.actionSkinColor;
        actionMouthSkinColor = procOut.rigMeta?.actionMouthSkinColor;
        hasPrebakedOpenMouth = procOut.rigMeta?.hasPrebakedOpenMouth;
        hasBeard = procOut.rigMeta?.hasBeard;
        headAnchorY = procOut.rigMeta?.headAnchorY;
        neckPivotY = procOut.rigMeta?.neckPivotY;
      }
    }
  } else if (opts.slotType === 'foreground' || opts.slotType === 'prop') {
    const cleanOutAbs = join(epAssetsDir, `${opts.slotType}_${opts.slotId}_${ts}.png`);
    const procOut = runSpriteProcessor([
      'overlay',
      '--in',
      rawOutAbs,
      '--out',
      cleanOutAbs,
      '--mode',
      opts.slotType === 'foreground' ? 'foreground' : 'prop',
    ]);
    if (procOut?.outPath && existsSync(procOut.outPath)) {
      cutoutApplied = true;
      frontRel = relative(ROOT, procOut.outPath).replace(/\\/g, '/');
    }
  }

  let vaultItem: VaultAssetItem | undefined;
  if (
    opts.saveToVault &&
    (opts.slotType === 'character' || opts.slotType === 'background' || opts.slotType === 'prop' || opts.slotType === 'vfx')
  ) {
    vaultItem = saveAssetToVault({
      id:
        opts.slotType === 'vfx'
          ? `${opts.slotType}_${opts.genre}_${opts.slotId}_${ts}`
          : `${opts.slotType}_${opts.genre}_${opts.slotId}`,
      name: opts.label,
      category: opts.slotType,
      genres: [opts.genre],
      gender: opts.gender,
      age: opts.age,
      tags: opts.tags ?? [opts.genre, opts.slotId, opts.label],
      description: opts.prompt.slice(0, 280),
      source: 'ai_generated',
      sourceFilePath: frontRel,
      rigMeta:
        opts.slotType === 'character'
          ? {
              hasTransparentBg: cutoutApplied,
              hasBackView: Boolean(backRel),
              headAnchorY: headAnchorY ?? 0.27,
              neckPivotY,
              faceBox,
              mouthAnchor,
              actionFaceBox,
              actionMouthAnchor,
              skinColor,
              mouthSkinColor,
              actionSkinColor,
              actionMouthSkinColor,
              hasPrebakedOpenMouth,
              hasBeard,
              heightScale,
              headFilePath: headRel,
              bodyFilePath: bodyRel,
              actionFilePath: actionRel,
              backFilePath: backRel,
              bangsMaskPath: bangsRel,
              actionBangsMaskPath: actionBangsRel,
            }
          : undefined,
    });

    // Keep local ONNX vector index synchronized immediately so future episodes match this real artwork!
    await syncCatalogEmbeddings(readVaultCatalog().items).catch(() => {});
  }

  return {
    ok: true,
    imagePath: vaultItem?.filePath ?? frontRel,
    headImagePath: vaultItem?.rigMeta?.headFilePath ?? headRel,
    bodyImagePath: vaultItem?.rigMeta?.bodyFilePath ?? bodyRel,
    neckPivotY,
    actionImagePath: vaultItem?.rigMeta?.actionFilePath ?? actionRel,
    backImagePath: vaultItem?.rigMeta?.backFilePath ?? backRel,
    bangsMaskPath: vaultItem?.rigMeta?.bangsMaskPath ?? bangsRel,
    actionBangsMaskPath: vaultItem?.rigMeta?.actionBangsMaskPath ?? actionBangsRel,
    faceBox,
    mouthAnchor,
    actionFaceBox,
    actionMouthAnchor,
    skinColor,
    mouthSkinColor,
    actionSkinColor,
    actionMouthSkinColor,
    hasPrebakedOpenMouth,
    hasBeard,
    heightScale,
    cutoutApplied,
    vaultItem,
    providerUsed,
    chatUrl: usedChatUrl,
  };
}
