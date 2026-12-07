import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { sendToGeminiWeb } from '../llm/gemini_web.js';
import { resolveVisualStyleProfile } from '../llm/visual_style_prompts.js';
import {
  applyCastingDeckToScript,
  buildBackgroundImagePrompt,
  buildCharacterImagePrompt,
  buildForegroundOverlayPrompt,
  buildMidPropPrompt,
  resolveEpisodeAssetsAsync,
  toCleanEnglishVisualDesc,
} from './asset_resolver.js';
import { generateShadiaoAsset } from './asset_generator.js';
import type { CompiledShadiaoScript } from './local_director.js';
import { syncCatalogEmbeddings } from './local_embeddings.js';
import type { CastingDeckManifest } from './types.js';
import { readVaultCatalog, saveAssetToVault } from './vault_store.js';

export interface PaintEpisodeAssetsOptions {
  episodeDir: string;
  provider?: 'gemini_web' | 'gemini_api';
  force?: boolean;
  onlyFilter?: string;
  /** Default true: skip AI foreground frame generation to avoid center occlusion (`center_opaque`) and save Gemini Web turns. */
  skipOverlays?: boolean;
  onProgress?: (pct: number, msg: string) => void;
}

export interface PaintEpisodeAssetsResult {
  ok: boolean;
  paintedCount: number;
  reusedCount: number;
  proceduralRemaining: number;
  failedSlots: Array<{ slotKey: string; error: string }>;
  deck: CastingDeckManifest;
  script: CompiledShadiaoScript;
}

function isSystemicPaintFailure(msg: string): boolean {
  return /chưa đăng nhập|captcha|executable doesn't exist|target page, context or browser has been closed|singleton|http 429|resource_exhausted|exceeded your current quota|service is currently unavailable|quá tải/i.test(
    msg,
  );
}

/**
 * Compact English Story Bible + Art Style Lock sent once at Turn 0 of a Gemini Web painting thread
 * so ALL subsequent character & background draws stay visually cohesive and aware of the plot!
 */
export function buildStoryBiblePrimePrompt(script: CompiledShadiaoScript): string {
  const g = script.shadiao.genre;
  const charLines = Object.values(script.shadiao.characters).map((ch) => {
    const en = toCleanEnglishVisualDesc(ch.visualEn, ch.description, `${ch.age} ${ch.gender} ${g} character`);
    return `- ${ch.id} (${ch.name}, ${ch.role ?? 'ally'}, ${ch.gender}, ${ch.age}): ${en}`;
  });
  const bgLines = Object.values(script.shadiao.backgrounds).map((bg) => {
    const en = toCleanEnglishVisualDesc(bg.visualEn, bg.description, `${g} location`);
    const link = bg.variantOfBgId ? ` [SAME PHYSICAL PLACE AS ${bg.variantOfBgId} — keep identical room/layout]` : '';
    return `- ${bg.id} (${bg.timeOfDay ?? 'day'}): ${en}${link}`;
  });
  const beatLines = script.scenes.slice(0, 12).map((sc) => {
    const bgId = sc.shadiaoShot?.bgId ?? sc.location;
    return `  ${sc.id}. [${bgId}] ${sc.speaker}: ${sc.narration.slice(0, 90)}`;
  });

  const profile = resolveVisualStyleProfile('shadiao-bear', script.shadiao.faceStyle);
  return [
    `[ART DIRECTOR STORY BIBLE — DO NOT GENERATE AN IMAGE YET, JUST REPLY "READY"]`,
    `We are producing a 2D animation episode in style: ${profile.labelEn}.`,
    `Title: ${script.title} | Genre: ${g} | Aspect: ${script.shadiao.aspectRatio} | StyleMode: ${script.shadiao.faceStyle}`,
    `LOCKED ART STYLE FOR EVERY ASSET IN THIS CONVERSATION:`,
    ...profile.storyBibleLockLines,
    `CAST ROSTER (keep every character distinct from each other, same locked art style):`,
    ...charLines,
    `LOCATIONS & CONTINUITY:`,
    ...bgLines,
    `STORY PLOT SUMMARY:`,
    ...beatLines,
    `Reply ONLY with "READY" so we can generate each character and background one-by-one in this exact thread.`,
  ].join('\n');
}

/**
 * Shared 0-duplicate asset painter for both CLI (`npm run shadiao:paint`) and
 * in-process Gemini Web orchestration (`createEpisodeViaGeminiWeb`, sharing the live Chrome profile).
 */
export async function paintEpisodeAssets(
  opts: PaintEpisodeAssetsOptions,
): Promise<PaintEpisodeAssetsResult> {
  const epDir = resolve(opts.episodeDir);
  const episodeId = basename(epDir);
  const scriptPath = join(epDir, 'script.json');
  const deckPath = join(epDir, 'casting_deck.json');
  if (!existsSync(scriptPath)) {
    throw new Error(`script.json not found at ${scriptPath}`);
  }

  const provider = opts.provider ?? 'gemini_web';
  const force = Boolean(opts.force);
  const onlyFilter = opts.onlyFilter;
  // Default skipOverlays=true: avoid 4 extra AI _fg.png draws that risk blocking center frame!
  const skipOverlays = opts.skipOverlays ?? true;

  const existingDeck: CastingDeckManifest | null = existsSync(deckPath)
    ? (JSON.parse(readFileSync(deckPath, 'utf8')) as CastingDeckManifest)
    : null;
  const script = JSON.parse(readFileSync(scriptPath, 'utf8')) as CompiledShadiaoScript;
  let deck = await resolveEpisodeAssetsAsync(script, { episodeId });
  let storyChatUrl: string | undefined = existingDeck?.storyChatUrl;
  const prevSlotMap = new Map((existingDeck?.slots ?? []).map((s) => [s.slotKey, s]));

  let styleAnchorPath: string | undefined;
  for (const s of deck.slots) {
    if (
      s.slotType === 'character' &&
      s.selectedFilePath &&
      !s.selectedFilePath.includes('://') &&
      existsSync(resolve(s.selectedFilePath))
    ) {
      styleAnchorPath = s.selectedFilePath;
      break;
    }
  }

  const charSlots = deck.slots.filter((s) => s.slotType === 'character');
  // Sort backgrounds so base locations (!variantOfBgId) always paint BEFORE state/weather variants!
  const bgSlots = deck.slots
    .filter((s) => s.slotType === 'background')
    .sort((a, b) => (a.variantOfBgId ? 1 : 0) - (b.variantOfBgId ? 1 : 0));

  const hasAnyMissingToPaint = [...charSlots, ...bgSlots].some((slot) => {
    if (onlyFilter && slot.slotKey !== onlyFilter) return false;
    const alreadyReal = Boolean(
      slot.selectedFilePath && !slot.selectedFilePath.includes('://') && existsSync(resolve(slot.selectedFilePath)),
    );
    return !alreadyReal || force;
  });

  // Turn 0: Prime Story Bible + Art Style Lock once per episode on Gemini Web so every image shares context!
  if (provider === 'gemini_web' && hasAnyMissingToPaint && !storyChatUrl) {
    opts.onProgress?.(4, 'Đang nạp Story Bible & Khóa phong cách vào 1 luồng Gemini Web chung…');
    try {
      const primeRes = await sendToGeminiWeb({
        prompt: buildStoryBiblePrimePrompt(script),
        followUp: false,
        timeoutMs: 90_000,
      });
      if (primeRes.url && primeRes.url.includes('gemini.google.com/app/')) {
        storyChatUrl = primeRes.url;
        console.log(`  📖 [StoryChat] Primed Story Bible thread: ${storyChatUrl}`);
      }
    } catch (primeErr) {
      const msg = primeErr instanceof Error ? primeErr.message : String(primeErr);
      console.warn(`  ⚠️ [StoryChat] Turn-0 prime skipped (${msg.slice(0, 120)}); Turn 1 will establish thread.`);
      if (isSystemicPaintFailure(msg)) {
        return {
          ok: false,
          paintedCount: 0,
          reusedCount: 0,
          proceduralRemaining: deck.slots.filter((s) => s.selectedFilePath?.startsWith('procedural://')).length,
          failedSlots: [{ slotKey: 'story_prime', error: msg }],
          deck,
          script,
        };
      }
    }
  }

  const totalSlots = Math.max(1, charSlots.length + bgSlots.length);
  let processed = 0;
  let paintedCount = 0;
  let reusedCount = 0;
  let abortRemaining = false;
  const failedSlots: Array<{ slotKey: string; error: string }> = [];

  for (const slot of charSlots) {
    processed++;
    if (onlyFilter && slot.slotKey !== onlyFilter) continue;
    const ch = script.shadiao.characters[slot.id];
    if (!ch) continue;

    const alreadyReal = Boolean(
      slot.selectedFilePath &&
        !slot.selectedFilePath.includes('://') &&
        existsSync(resolve(slot.selectedFilePath)),
    );
    if (alreadyReal && !force) {
      reusedCount++;
      console.log(`  ✅ [REUSE] ${slot.slotKey} -> ${slot.selectedFilePath}`);
      if (!styleAnchorPath) styleAnchorPath = slot.selectedFilePath;
      continue;
    }

    const effFaceStyle = ch.faceStyle ?? script.shadiao.faceStyle;
    const pct = Math.min(90, Math.round((processed / totalSlots) * 85));
    opts.onProgress?.(pct, `Đang vẽ nhân vật ${ch.name} (${slot.slotKey} · ${effFaceStyle}) trong luồng Story Bible…`);
    console.log(
      `  🖌️  Painting High-Res Single Sprite for ${slot.slotKey} (${ch.name}, style=${effFaceStyle})...${storyChatUrl ? ' [StoryChat Locked]' : ' [New StoryChat]'}`,
    );

    if (provider === 'gemini_web' && paintedCount > 0) {
      await new Promise((r) => setTimeout(r, 4500));
    }

    const res = await generateShadiaoAsset({
      episodeId,
      slotType: 'character',
      slotId: ch.id,
      label: ch.name,
      genre: ch.genre,
      faceStyle: effFaceStyle,
      gender: ch.gender,
      age: ch.age,
      role: ch.role,
      prompt: buildCharacterImagePrompt(ch, { sheetMode: 'single', faceStyleOverride: effFaceStyle }),
      followUp: Boolean(storyChatUrl),
      chatUrl: storyChatUrl,
      // Single full-resolution centered portrait gives 3x higher resolution & crisp ink outlines (matching 2D/3D Image 1 quality!)
      sheetMode: 'single',
      provider,
      saveToVault: true,
      tags: [ch.genre, effFaceStyle, ch.id, ch.name, ch.gender, ch.age, ch.role ?? 'character'],
    });
    if (res.chatUrl && !storyChatUrl) storyChatUrl = res.chatUrl;
    if (!res.ok || !res.imagePath) {
      const msg = res.error || 'Unknown image generation error';
      failedSlots.push({ slotKey: slot.slotKey, error: msg });
      console.warn(`  ⚠️ Failed painting ${slot.slotKey}: ${msg}`);
      if (paintedCount === 0 && isSystemicPaintFailure(msg)) {
        console.warn('  🛑 Fail-Fast: Dừng sớm do lỗi hệ thống / hết quota ở slot đầu tiên để tránh mở Chrome hoặc gọi API 429 lặp lại.');
        abortRemaining = true;
        break;
      }
      continue;
    }

    paintedCount++;
    if (!styleAnchorPath) styleAnchorPath = res.imagePath;
    console.log(
      `     ✨ Done: front=${res.imagePath} | action=${res.actionImagePath ?? 'none'} | back=${res.backImagePath ?? 'none'} | bangs=${res.bangsMaskPath ? 'YES' : 'NO'} | skin=${res.skinColor} | mouthSkin=${res.mouthSkinColor ?? res.skinColor}`,
    );

    ch.vaultAssetId = res.vaultItem?.id ?? ch.vaultAssetId;
    ch.imagePath = res.imagePath;
    ch.headImagePath = res.headImagePath;
    ch.bodyImagePath = res.bodyImagePath;
    ch.neckPivotY = res.neckPivotY;
    ch.actionImagePath = res.actionImagePath;
    ch.backImagePath = res.backImagePath;
    ch.bangsMaskPath = res.bangsMaskPath;
    ch.actionBangsMaskPath = res.actionBangsMaskPath;
    ch.faceBox = res.faceBox;
    ch.mouthAnchor = res.mouthAnchor;
    ch.actionFaceBox = res.actionFaceBox;
    ch.actionMouthAnchor = res.actionMouthAnchor;
    ch.skinColor = res.skinColor;
    ch.mouthSkinColor = res.mouthSkinColor;
    ch.actionSkinColor = res.actionSkinColor;
    ch.actionMouthSkinColor = res.actionMouthSkinColor;
    ch.hasPrebakedOpenMouth = res.hasPrebakedOpenMouth;
    ch.heightScale = res.heightScale;
  }

  for (const slot of bgSlots) {
    if (abortRemaining) break;
    processed++;
    if (onlyFilter && slot.slotKey !== onlyFilter) continue;
    const bg = script.shadiao.backgrounds[slot.id];
    if (!bg) continue;

    const alreadyReal = Boolean(
      slot.selectedFilePath &&
        !slot.selectedFilePath.includes('://') &&
        existsSync(resolve(slot.selectedFilePath)),
    );

    let bgImagePath = slot.selectedFilePath;
    if (!alreadyReal || force) {
      const pct = Math.min(92, Math.round((processed / totalSlots) * 85));
      const baseRefPath =
        bg.variantOfBgId && script.shadiao.backgrounds[bg.variantOfBgId]?.imagePath
          ? script.shadiao.backgrounds[bg.variantOfBgId].imagePath
          : undefined;
      opts.onProgress?.(
        pct,
        `Đang vẽ bối cảnh ${bg.name}${baseRefPath ? ` (biến thể của ${bg.variantOfBgId})` : ''}…`,
      );
      console.log(
        `  🏞️  Painting 16:9 Background for ${slot.slotKey} (${bg.name})...${baseRefPath ? ` [Variant of ${bg.variantOfBgId}]` : ''}`,
      );
      if (provider === 'gemini_web' && paintedCount > 0) {
        await new Promise((r) => setTimeout(r, 4500));
      }
      const bgRes = await generateShadiaoAsset({
        episodeId,
        slotType: 'background',
        slotId: bg.id,
        label: bg.name,
        genre: bg.genre,
        faceStyle: script.shadiao.faceStyle,
        prompt: buildBackgroundImagePrompt(bg, script.shadiao.faceStyle),
        referenceImagePath: baseRefPath && !baseRefPath.includes('://') ? baseRefPath : undefined,
        variantOfBgId: bg.variantOfBgId,
        followUp: Boolean(storyChatUrl),
        chatUrl: storyChatUrl,
        provider,
        saveToVault: false,
        tags: [bg.genre, bg.id, bg.name],
      });
      if (bgRes.chatUrl && !storyChatUrl) storyChatUrl = bgRes.chatUrl;
      if (!bgRes.ok || !bgRes.imagePath) {
        const msg = bgRes.error || 'Unknown image generation error';
        failedSlots.push({ slotKey: slot.slotKey, error: msg });
        console.warn(`  ⚠️ Failed painting ${slot.slotKey}: ${msg}`);
        if (paintedCount === 0 && isSystemicPaintFailure(msg)) {
          console.warn('  🛑 Fail-Fast: Dừng sớm do lỗi hệ thống / hết quota để tránh lặp lại.');
          abortRemaining = true;
          break;
        }
        continue;
      }
      paintedCount++;
      bgImagePath = bgRes.imagePath;
      console.log(`     ✨ BG ready: ${bgImagePath}`);
    } else {
      reusedCount++;
      console.log(`  ✅ [REUSE] ${slot.slotKey} -> ${slot.selectedFilePath}`);
    }

    let fgPath = bg.foregroundImagePath;
    let propPath = bg.midPropImagePath;

    if (!skipOverlays && (!fgPath || force)) {
      console.log(`  🪵 Painting Foreground Framing Overlay (Pillars/Curtains) for ${slot.slotKey}...`);
      const fgRes = await generateShadiaoAsset({
        episodeId,
        slotType: 'foreground',
        slotId: `${bg.id}_fg`,
        label: `${bg.name} Foreground Frame`,
        genre: bg.genre,
        prompt: buildForegroundOverlayPrompt(bg),
        provider,
        saveToVault: false,
      });
      if (fgRes.ok && fgRes.imagePath) {
        fgPath = fgRes.imagePath;
        console.log(`     ✨ Foreground overlay ready: ${fgPath}`);
      } else {
        console.warn(`     ⚠️ Foreground overlay skipped: ${fgRes.error}`);
      }
    }

    const wantsTeaTable = /pavilion|dinh|truc|bamboo|tra|tea/i.test(`${bg.id} ${bg.description}`);
    if (!skipOverlays && wantsTeaTable && (!propPath || force)) {
      console.log(`  🍵 Painting Mid-Layer Prop (Ancient Stone Tea Table & Celadon Teapot) for ${slot.slotKey}...`);
      const propRes = await generateShadiaoAsset({
        episodeId,
        slotType: 'prop',
        slotId: `${bg.id}_tea_table`,
        label: 'Bàn Trà Đá Cổ Trang & Ấm Trà Ngọc',
        genre: bg.genre,
        prompt: buildMidPropPrompt(
          'ancient Chinese round stone pavilion tea table with a jade celadon teapot and two small tea cups resting on top',
          bg.genre,
        ),
        provider,
        saveToVault: true,
        tags: [bg.genre, 'tea_table', 'ban_tra', 'am_tra', 'prop'],
      });
      if (propRes.ok && propRes.imagePath) {
        propPath = propRes.imagePath;
        console.log(`     ✨ Mid-prop ready: ${propPath}`);
      }
    }

    if (bgImagePath && !bgImagePath.includes('://')) {
      const savedBg = saveAssetToVault({
        id: `bg_${bg.genre}_${bg.id}`,
        name: bg.name,
        category: 'background',
        genres: [bg.genre],
        tags: [bg.genre, bg.id, bg.name, bg.timeOfDay ?? 'day'],
        description: bg.description,
        source: 'ai_generated',
        sourceFilePath: bgImagePath,
        rigMeta: {
          foregroundFilePath: fgPath,
          midPropFilePath: propPath,
        },
      });
      bg.vaultAssetId = savedBg.id;
      bg.imagePath = savedBg.filePath;
      bg.foregroundImagePath = savedBg.rigMeta?.foregroundFilePath;
      bg.midPropImagePath = savedBg.rigMeta?.midPropFilePath;
    }
  }

  await syncCatalogEmbeddings(readVaultCatalog().items);
  deck = await resolveEpisodeAssetsAsync(script, { episodeId });
  if (storyChatUrl) deck.storyChatUrl = storyChatUrl;
  for (const sl of deck.slots) {
    const prev = prevSlotMap.get(sl.slotKey);
    if (prev?.approved) sl.approved = true;
    if (prev?.editNotes) sl.editNotes = prev.editNotes;
  }
  const updatedScript = applyCastingDeckToScript(script, deck);

  writeFileSync(scriptPath, JSON.stringify(updatedScript, null, 2), 'utf8');
  writeFileSync(deckPath, JSON.stringify(deck, null, 2), 'utf8');

  const proceduralRemaining = deck.slots.filter((s) => s.selectedFilePath?.startsWith('procedural://')).length;
  return {
    ok: failedSlots.length === 0,
    paintedCount,
    reusedCount,
    proceduralRemaining,
    failedSlots,
    deck,
    script: updatedScript,
  };
}
