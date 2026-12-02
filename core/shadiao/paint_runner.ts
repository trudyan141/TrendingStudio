import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import {
  applyCastingDeckToScript,
  buildBackgroundImagePrompt,
  buildCharacterImagePrompt,
  buildForegroundOverlayPrompt,
  buildMidPropPrompt,
  resolveEpisodeAssetsAsync,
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
  const skipOverlays = Boolean(opts.skipOverlays);

  const script = JSON.parse(readFileSync(scriptPath, 'utf8')) as CompiledShadiaoScript;
  let deck = await resolveEpisodeAssetsAsync(script, { episodeId });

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
  const bgSlots = deck.slots.filter((s) => s.slotType === 'background');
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

    const pct = Math.min(90, Math.round((processed / totalSlots) * 85));
    opts.onProgress?.(pct, `Đang vẽ nhân vật ${ch.name} (${slot.slotKey})…`);
    console.log(
      `  🖌️  Painting 3-Pose Sheet for ${slot.slotKey} (${ch.name})...${styleAnchorPath ? ' [Style-Locked]' : ' [Setting Style Anchor]'}`,
    );

    const res = await generateShadiaoAsset({
      episodeId,
      slotType: 'character',
      slotId: ch.id,
      label: ch.name,
      genre: ch.genre,
      gender: ch.gender,
      age: ch.age,
      role: ch.role,
      prompt: buildCharacterImagePrompt(ch),
      // Do NOT pass another character's PNG via Img2Img styleReferencePath (causes Gemini Web to clone Character #1's face/outfit onto female/system/boss characters!).
      sheetMode: 'three_pose',
      provider,
      saveToVault: true,
      tags: [ch.genre, ch.id, ch.name, ch.gender, ch.age, ch.role ?? 'character'],
    });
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
      `     ✨ Done: front=${res.imagePath} | action=${res.actionImagePath ?? 'none'} | back=${res.backImagePath ?? 'none'} | bangs=${res.bangsMaskPath ? 'YES' : 'NO'} | skin=${res.skinColor}`,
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
      opts.onProgress?.(pct, `Đang vẽ bối cảnh ${bg.name} (${slot.slotKey})…`);
      console.log(`  🏞️  Painting 16:9 Background for ${slot.slotKey} (${bg.name})...`);
      const bgRes = await generateShadiaoAsset({
        episodeId,
        slotType: 'background',
        slotId: bg.id,
        label: bg.name,
        genre: bg.genre,
        prompt: buildBackgroundImagePrompt(bg),
        provider,
        saveToVault: false,
        tags: [bg.genre, bg.id, bg.name],
      });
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
