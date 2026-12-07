/**
 * 1-Thread Story Bible Asset Painter v5 for Three.js Cinema Engine (`core/threejs/asset_painter.ts`)
 *
 * - Resolves `.venv/bin/python3` first (with OpenCV + NumPy) instead of bare system `python3`.
 * - Locks AI 2.5D style to 2D Stick-Figure / Cartoon Bean DNA on solid neon chroma green `#00FF00`.
 * - Runs `sprite_processor.py paper-cut --rig-meta` + strict Alpha Quality Verification Gate
 *   (4 corners transparent + valid opaque ratio + tight crop).
 * - NEVER copies opaque raw images into `cast/` or `cutouts/` on cutout failure (marks `failed` so
 *   Three.js cleanly falls back to Vector 2D Pro v5 instead of rendering white billboards!).
 * - Auto-saves alpha-verified AI standees & cutouts into `workspace/assets/3d_char_vault/`.
 * - Emits unified `casting_deck.json` (`slots[]` + `characters`/`props`/`backgrounds`) for Studio Tab 3 & Queue Mốc 3.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { generateImageViaGeminiWeb, sendToGeminiWeb } from '../llm/gemini_web.js';
import {
  DEFAULT_AI25D_ART_DIRECTION,
  getCharVaultAbsPath,
  getCharVaultEntry,
  incrementVaultUsage,
  sanitizeVaultId,
  saveImageAssetToVault,
} from './character_vault.js';
import type { CastSpecies, CompiledWorldPlan, ThreeDAssetSlot } from './types.js';

const ROOT = resolve('.');
const SPRITE_PROC = resolve(ROOT, 'core/shadiao/sprite_processor.py');

export function resolvePythonBin(): string {
  const venvPy = resolve(ROOT, '.venv/bin/python3');
  if (existsSync(venvPy)) return venvPy;
  return 'python3';
}

export interface PaperCutResult {
  ok: boolean;
  alphaOk: boolean;
  cornersTransparent?: boolean;
  opaqueRatio?: number;
  width?: number;
  height?: number;
  rigMetaPath?: string;
  error?: string;
}

export function verifyPngAlphaQuality(pngPath: string): PaperCutResult {
  if (!existsSync(pngPath)) {
    return { ok: false, alphaOk: false, error: `File not found: ${pngPath}` };
  }
  const py = resolvePythonBin();
  const res = spawnSync(py, [SPRITE_PROC, 'check-alpha', '--in', pngPath], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 30_000,
  });
  if (res.status !== 0) {
    return {
      ok: false,
      alphaOk: false,
      error: (res.stderr || res.stdout || `check-alpha exited ${res.status}`).trim().slice(0, 400),
    };
  }
  try {
    const data = JSON.parse((res.stdout || '').trim().split('\n').pop() || '{}') as Record<string, unknown>;
    return {
      ok: true,
      alphaOk: Boolean(data.alphaOk),
      cornersTransparent: Boolean(data.cornersTransparent),
      opaqueRatio: typeof data.opaqueRatio === 'number' ? data.opaqueRatio : undefined,
      width: typeof data.width === 'number' ? data.width : undefined,
      height: typeof data.height === 'number' ? data.height : undefined,
      error: typeof data.error === 'string' ? data.error : undefined,
    };
  } catch (err) {
    return { ok: false, alphaOk: false, error: `Invalid JSON from check-alpha: ${(err as Error).message}` };
  }
}

export function runPaperCutProcessor(
  rawImgPath: string,
  outPngPath: string,
  opts?: { outlinePx?: number; extractRigMeta?: boolean },
): PaperCutResult {
  mkdirSync(dirname(outPngPath), { recursive: true });
  const py = resolvePythonBin();
  const args = [
    SPRITE_PROC,
    'paper-cut',
    '--in',
    rawImgPath,
    '--out',
    outPngPath,
    '--outline-px',
    String(opts?.outlinePx ?? 4),
  ];
  if (opts?.extractRigMeta) {
    args.push('--rig-meta');
  }
  const res = spawnSync(py, args, { cwd: ROOT, encoding: 'utf8', timeout: 90_000 });
  if (res.status !== 0 || !existsSync(outPngPath)) {
    const errMsg = [res.stderr, res.stdout].filter(Boolean).join('\n').trim().slice(0, 500);
    console.warn(`[3d-asset-painter] paper-cut failed (py=${py}, status=${res.status}): ${errMsg}`);
    return { ok: false, alphaOk: false, error: errMsg || `paper-cut exited ${res.status}` };
  }

  try {
    const lastLine = (res.stdout || '').trim().split('\n').pop() || '{}';
    const data = JSON.parse(lastLine) as Record<string, unknown>;
    const alphaOk = Boolean(data.alphaOk);
    if (!alphaOk) {
      console.warn(
        `[3d-asset-painter] Alpha Guard rejected ${outPngPath}: cornersTransparent=${String(data.cornersTransparent)}, opaqueRatio=${String(data.opaqueRatio)}`,
      );
      try {
        unlinkSync(outPngPath);
      } catch {
        // ignore
      }
      return {
        ok: false,
        alphaOk: false,
        cornersTransparent: Boolean(data.cornersTransparent),
        opaqueRatio: typeof data.opaqueRatio === 'number' ? data.opaqueRatio : undefined,
        error: `Alpha Guard failed (cornersTransparent=${String(data.cornersTransparent)}, opaqueRatio=${String(data.opaqueRatio)})`,
      };
    }
    return {
      ok: true,
      alphaOk: true,
      cornersTransparent: Boolean(data.cornersTransparent),
      opaqueRatio: typeof data.opaqueRatio === 'number' ? data.opaqueRatio : undefined,
      width: typeof data.width === 'number' ? data.width : undefined,
      height: typeof data.height === 'number' ? data.height : undefined,
      rigMetaPath: typeof data.rigMetaPath === 'string' ? data.rigMetaPath : undefined,
    };
  } catch (err) {
    const verify = verifyPngAlphaQuality(outPngPath);
    if (!verify.alphaOk) {
      try {
        unlinkSync(outPngPath);
      } catch {
        // ignore
      }
    }
    return { ...verify, error: verify.error || (err as Error).message };
  }
}

/**
 * 0-Token Local Alpha Repair: scans `cast/*.png` & `cutouts/*.png` in an episode directory,
 * detects any opaque/missing-alpha PNGs, and re-runs `.venv/bin/python3 sprite_processor.py paper-cut`
 * from `.raw_paint/` (or from the existing PNG itself). Removes irreparable opaque billboards!
 */
export function repairEpisodeBrokenAlphaAssets(epDir: string): {
  checked: number;
  repaired: number;
  removedBroken: number;
  details: string[];
} {
  const planPath = join(epDir, 'world_plan.json');
  const details: string[] = [];
  let checked = 0;
  let repaired = 0;
  let removedBroken = 0;

  if (!existsSync(planPath)) return { checked, repaired, removedBroken, details };
  const plan = JSON.parse(readFileSync(planPath, 'utf8')) as CompiledWorldPlan;
  const slots = Array.isArray(plan.assetSlots) ? plan.assetSlots : [];
  const rawDir = join(epDir, '.raw_paint');

  for (const slot of slots) {
    if (!slot.paperCutOutline) continue;
    const absOut = join(epDir, slot.relPath);
    if (!existsSync(absOut)) continue;
    checked++;
    const check = verifyPngAlphaQuality(absOut);
    if (check.alphaOk) {
      slot.alphaOk = true;
      slot.alphaError = undefined;
      continue;
    }

    const rawCandidate = join(rawDir, `${slot.slotKey.replace(/[^a-z0-9_]/gi, '_')}.png`);
    const srcForCut = existsSync(rawCandidate) ? rawCandidate : absOut;
    const tempOut = `${absOut}.repaired.png`;
    const cut = runPaperCutProcessor(srcForCut, tempOut, {
      outlinePx: 4,
      extractRigMeta: slot.slotType === 'cast',
    });
    if (cut.ok && cut.alphaOk && existsSync(tempOut)) {
      copyFileSync(tempOut, absOut);
      try {
        unlinkSync(tempOut);
      } catch {
        // ignore
      }
      if (cut.rigMetaPath && existsSync(cut.rigMetaPath)) {
        const finalRig = absOut.replace(/\.png$/i, '.rig.json');
        copyFileSync(cut.rigMetaPath, finalRig);
        try {
          unlinkSync(cut.rigMetaPath);
        } catch {
          // ignore
        }
        slot.rigMetaPath = slot.relPath.replace(/\.png$/i, '.rig.json');
      }
      slot.status = 'painted';
      slot.alphaOk = true;
      slot.alphaError = undefined;
      repaired++;
      details.push(`Repaired alpha for ${slot.slotKey}`);
    } else {
      try {
        unlinkSync(absOut);
      } catch {
        // ignore
      }
      try {
        if (existsSync(tempOut)) unlinkSync(tempOut);
      } catch {
        // ignore
      }
      slot.status = 'failed';
      slot.alphaOk = false;
      slot.alphaError = cut.error || 'Alpha repair failed';
      removedBroken++;
      details.push(`Removed broken opaque asset ${slot.slotKey} (fallback to Vector 2D Pro)`);
    }
  }

  writeFileSync(planPath, JSON.stringify(plan, null, 2));
  syncPlanAssetsToScriptAndDeck(epDir, plan);
  return { checked, repaired, removedBroken, details };
}

export function syncPlanAssetsToScriptAndDeck(
  epDir: string,
  plan: CompiledWorldPlan,
  storyChatUrl?: string,
  episodeId?: string,
): void {
  const slots = Array.isArray(plan.assetSlots) ? plan.assetSlots : [];
  const epId = episodeId || epDir.split('/').pop() || plan.worldId;

  for (const slot of slots) {
    const absOut = join(epDir, slot.relPath);
    if (!existsSync(absOut)) continue;
    if (slot.status === 'pending') slot.status = 'painted';
    const webUrl = `/ep/${slot.relPath}`;

    if (slot.slotType === 'mural' && slot.stageId) {
      const st = plan.stages.find((s) => s.id === slot.stageId);
      if (st) {
        st.resolvedMuralUrl = webUrl;
        const kit = st.resolvedSetKitId && plan.setKits ? plan.setKits[st.resolvedSetKitId] : null;
        if (kit?.architecture?.muralSlots?.[0]) {
          (kit.architecture.muralSlots[0] as unknown as Record<string, unknown>).resolvedMuralUrl = webUrl;
        }
      }
    } else if (slot.slotType === 'panorama' && slot.stageId) {
      const st = plan.stages.find((s) => s.id === slot.stageId);
      if (st) {
        st.resolvedPanoramaUrl = webUrl;
        const kit = st.resolvedSetKitId && plan.setKits ? plan.setKits[st.resolvedSetKitId] : null;
        if (kit?.skyAndHorizon) {
          (kit.skyAndHorizon as unknown as Record<string, unknown>).resolvedPanoramaUrl = webUrl;
        }
      }
    } else if (slot.slotType === 'cutout') {
      const prop = (plan.props || []).find((p) => p.id === slot.refId);
      if (prop) {
        prop.resolvedCutoutUrl = webUrl;
      }
    } else if (slot.slotType === 'cutaway') {
      const cw = (plan.cutaways || []).find((c) => c.id === slot.refId);
      if (cw) {
        cw.resolvedImageUrl = webUrl;
      }
    }
  }

  writeFileSync(join(epDir, 'world_plan.json'), JSON.stringify(plan, null, 2));

  const scriptPath = join(epDir, 'script.json');
  const syncCastObject = (
    castMap: Record<string, Record<string, unknown>> | undefined,
    rootObj?: Record<string, unknown>,
  ): boolean => {
    if (!castMap) return false;
    let changed = false;
    if (rootObj && plan.characterStyle && rootObj.characterStyle !== plan.characterStyle) {
      rootObj.characterStyle = plan.characterStyle;
      changed = true;
    }
    for (const slot of slots) {
      if (slot.slotType !== 'cast' || !castMap[slot.refId]) continue;
      const absOut = join(epDir, slot.relPath);
      if (existsSync(absOut) && slot.status !== 'failed') {
        const nextUrl = `/ep/${slot.relPath}`;
        if (castMap[slot.refId].spriteUrl !== nextUrl) {
          castMap[slot.refId].spriteUrl = nextUrl;
          changed = true;
        }
        const rigRel = slot.rigMetaPath || slot.relPath.replace(/\.png$/i, '.rig.json');
        if (existsSync(join(epDir, rigRel))) {
          const nextRigUrl = `/ep/${rigRel}`;
          if (castMap[slot.refId].rigMetaUrl !== nextRigUrl) {
            castMap[slot.refId].rigMetaUrl = nextRigUrl;
            changed = true;
          }
        }
      } else if (slot.status === 'failed' && castMap[slot.refId].spriteUrl) {
        delete castMap[slot.refId].spriteUrl;
        changed = true;
      }
    }
    return changed;
  };

  if (existsSync(scriptPath)) {
    try {
      const script = JSON.parse(readFileSync(scriptPath, 'utf8')) as Record<string, unknown> & {
        cast?: Record<string, Record<string, unknown>>;
      };
      if (syncCastObject(script.cast, script)) {
        writeFileSync(scriptPath, JSON.stringify(script, null, 2));
      }
    } catch {
      // ignore
    }
  }

  // CRITICAL: Also sync `timeline.json` immediately so Step 4 (Stills QA) and Step 5 (MP4 Render)
  // ALWAYS render the painted AI 2.5D/Stickman cast sprites instead of falling back to Vector 2D Pro!
  const timelinePath = join(epDir, 'timeline.json');
  if (existsSync(timelinePath)) {
    try {
      const timeline = JSON.parse(readFileSync(timelinePath, 'utf8')) as Record<string, unknown> & {
        cast?: Record<string, Record<string, unknown>>;
      };
      if (syncCastObject(timeline.cast, timeline)) {
        writeFileSync(timelinePath, JSON.stringify(timeline, null, 2));
      }
    } catch {
      // ignore
    }
  }

  // Unified Casting Deck manifest (`slots[]` for Studio UI + legacy `characters`/`props`/`backgrounds`)
  const deck = {
    version: '5.0-threejs',
    episodeId: epId,
    engine: 'threejs-2d3d',
    characterStyle: plan.characterStyle || 'vector_pro',
    storyChatUrl,
    updatedAt: new Date().toISOString(),
    slots: slots.map((s) => {
      const absOut = join(epDir, s.relPath);
      const exists = existsSync(absOut);
      return {
        slotKey: s.slotKey,
        slotType: s.slotType,
        refId: s.refId,
        stageId: s.stageId,
        label: s.label,
        prompt: s.prompt,
        relPath: s.relPath,
        imageUrl: exists ? `/api/episodes/${encodeURIComponent(epId)}/file/${s.relPath}` : null,
        status: exists ? (s.alphaOk === false ? 'failed' : s.status || 'painted') : s.status || 'pending',
        paperCutOutline: Boolean(s.paperCutOutline),
        alphaOk: s.paperCutOutline ? (s.alphaOk ?? exists) : true,
        alphaError: s.alphaError,
        vaultId: s.vaultId,
        vaultSource: s.vaultSource,
        vaultScore: s.vaultScore,
        saveToVault: s.saveToVault !== false,
        tags: s.tags || [],
        meta: s.meta || {},
      };
    }),
    characters: slots
      .filter((s) => s.slotType === 'cast')
      .map((s) => ({
        id: s.refId,
        name: s.label,
        status: s.status,
        imagePath: s.relPath,
        prompt: s.prompt,
        alphaOk: s.alphaOk,
        vaultId: s.vaultId,
        vaultSource: s.vaultSource,
      })),
    props: slots
      .filter((s) => s.slotType === 'cutout')
      .map((s) => ({
        id: s.refId,
        name: s.label,
        stageId: s.stageId,
        status: s.status,
        imagePath: s.relPath,
        prompt: s.prompt,
        alphaOk: s.alphaOk,
        vaultId: s.vaultId,
        vaultSource: s.vaultSource,
      })),
    backgrounds: slots
      .filter((s) => s.slotType === 'mural' || s.slotType === 'panorama' || s.slotType === 'cutaway')
      .map((s) => ({
        id: s.refId,
        name: s.label,
        slotType: s.slotType,
        status: s.status,
        imagePath: s.relPath,
        prompt: s.prompt,
      })),
  };
  writeFileSync(join(epDir, 'casting_deck.json'), JSON.stringify(deck, null, 2));
}

export interface PaintThreeDAssetsResult {
  ok: boolean;
  storyChatUrl?: string;
  painted: number;
  reusedFromVault: number;
  skipped: number;
  failed: number;
  slots: ThreeDAssetSlot[];
}

export async function paintThreeDAssetsOneThread(opts: {
  episodeId: string;
  epDir: string;
  forceRepaintKeys?: string[];
  saveToVault?: boolean;
  onProgress?: (pct: number, msg: string) => void;
}): Promise<PaintThreeDAssetsResult> {
  const { episodeId, epDir, onProgress } = opts;
  const forceSet = new Set(opts.forceRepaintKeys ?? []);
  const planPath = join(epDir, 'world_plan.json');
  if (!existsSync(planPath)) {
    throw new Error(`Không tìm thấy world_plan.json trong ${epDir}`);
  }

  const plan = JSON.parse(readFileSync(planPath, 'utf8')) as CompiledWorldPlan;
  const slots = Array.isArray(plan.assetSlots) ? plan.assetSlots : [];
  const rawDir = join(epDir, '.raw_paint');
  mkdirSync(rawDir, { recursive: true });

  // 0. Copy any slots explicitly marked `vaultSource === 'reused'` straight from `3d_char_vault` (0 tokens, instant!)
  let reusedFromVault = 0;
  for (const slot of slots) {
    if (forceSet.has(slot.slotKey)) continue;
    if (slot.vaultSource === 'reused' && slot.vaultId) {
      const entry = getCharVaultEntry(slot.vaultId, slot.slotType === 'cutout' ? 'cutout' : 'standee');
      if (entry) {
        const absOut = join(epDir, slot.relPath);
        mkdirSync(dirname(absOut), { recursive: true });
        copyFileSync(getCharVaultAbsPath(entry), absOut);
        if (entry.rigMetaRelPath) {
          const rigSrc = resolve(ROOT, 'workspace/assets/3d_char_vault', entry.rigMetaRelPath);
          const rigDst = absOut.replace(/\.png$/i, '.rig.json');
          if (existsSync(rigSrc)) {
            copyFileSync(rigSrc, rigDst);
            slot.rigMetaPath = slot.relPath.replace(/\.png$/i, '.rig.json');
          }
        }
        slot.status = 'painted';
        slot.alphaOk = true;
        incrementVaultUsage(entry.id);
        reusedFromVault++;
      }
    }
  }

  const toPaint = slots.filter((s) => {
    const absOut = join(epDir, s.relPath);
    if (forceSet.size > 0) return forceSet.has(s.slotKey);
    if (!existsSync(absOut)) return true;
    if (s.paperCutOutline) {
      const check = verifyPngAlphaQuality(absOut);
      if (!check.alphaOk) return true;
      s.alphaOk = true;
    }
    return false;
  });

  let storyChatUrl: string | undefined;
  let painted = 0;
  let failed = 0;
  const skipped = Math.max(0, slots.length - toPaint.length - reusedFromVault);

  // Turn 0: Prime ONE shared Story Bible chat locked to either State-Plate 2.5D full-bleed art OR 2D-in-3D chroma cutouts
  if (toPaint.length > 0) {
    const isStatePlateMode = plan.styleConfig?.rendererMode === 'state_plate_25d';
    onProgress?.(
      6,
      isStatePlateMode
        ? `Đang khởi tạo 1-Thread State-Plate Story Bible (${plan.storyStyle || 'A1'}) cho ${toPaint.length} plate…`
        : `Đang khởi tạo 1-Thread Story Bible 2D-in-3D cho ${toPaint.length} asset (${episodeId})…`,
    );
    try {
      const primePrompt = isStatePlateMode
        ? [
            `You are the Lead 2D Animation Art Director painting full-bleed overscan State Plates for episode "${plan.worldId}" (Style: ${plan.storyStyle || 'A1'}).`,
            `ART DIRECTION LOCK: ${plan.artStyle || DEFAULT_AI25D_ART_DIRECTION}`,
            `CRITICAL STATE-PLATE CONSISTENCY RULES:`,
            `1. Every plate MUST fill 100% of the frame edge-to-edge (ZERO white borders, ZERO green screen, ZERO watermarks, ZERO gibberish text).`,
            `2. Maintain 100% identical character design, line weight, head-to-body ratio, and color palette across every scene.`,
            `3. When painting State B of a scene, keep the EXACT same background composition and camera framing as State A, changing ONLY the character's pose/expression and focal prop action so a 4-frame pose_dissolve looks like real frame-by-frame animation!`,
            `Reply with "READY" only.`,
          ].join('\n')
        : [
            `You are the Lead 2D Character & Prop Artist for a 2D-in-3D Diorama animated explainer episode: "${plan.worldId}".`,
            `ART DIRECTION LOCK: ${plan.artStyle || DEFAULT_AI25D_ART_DIRECTION}`,
            `CRITICAL CONSISTENCY RULES:`,
            `1. EVERY character MUST share the exact same bold thick black ink outline (#111827), oversized expressive round 2D cartoon/stick-figure bean head, crisp flat cel-shading, and stylized proportions (NEVER photorealistic or watercolor storybook!).`,
            `2. For EVERY character standee and isolated prop cutout, draw on a 100% PURE SOLID NEON CHROMA GREEN (#00FF00) background with ZERO ground shadow, ZERO floor line, ZERO text, so white clothes/fur/beards stay 100% intact after chroma-key cutout!`,
            `3. For storefront murals / wall posters, fill the entire 16:9 frame edge-to-edge.`,
            `Reply with "READY" only.`,
          ].join('\n');
      const primeRes = await sendToGeminiWeb({
        prompt: primePrompt,
        followUp: false,
        timeoutMs: 90_000,
      });
      if (primeRes.url && primeRes.url.includes('/app/')) storyChatUrl = primeRes.url;
      // Brief pause after Turn-0 text reply before requesting the first Nano Banana 2 image
      await new Promise((r) => setTimeout(r, 3_500));
    } catch (err) {
      console.warn('[3d-asset-painter] Turn-0 prime warning (continuing):', (err as Error).message);
    }
  }

  let consecutiveFailures = 0;

  for (let i = 0; i < toPaint.length; i++) {
    const slot = toPaint[i];
    if (i > 0) {
      // Polite inter-image cooldown so Gemini Web Nano Banana 2 doesn't throttle rapid back-to-back bursts
      const cooldownMs = consecutiveFailures > 0 ? 8_000 : 4_500;
      onProgress?.(
        12 + Math.round((i / Math.max(1, toPaint.length)) * 80),
        `⏳ Nghỉ ${Math.round(cooldownMs / 1000)}s chống giới hạn tốc độ Gemini Web trước khi vẽ ảnh ${i + 1}/${toPaint.length}…`,
      );
      await new Promise((r) => setTimeout(r, cooldownMs));
    }

    const pct = 12 + Math.round(((i + 0.3) / Math.max(1, toPaint.length)) * 80);
    onProgress?.(pct, `🎨 Đang vẽ (${i + 1}/${toPaint.length}): ${slot.label} (1-Thread $0)…`);

    const absOut = join(epDir, slot.relPath);
    mkdirSync(dirname(absOut), { recursive: true });
    const rawOut = slot.paperCutOutline
      ? join(rawDir, `${slot.slotKey.replace(/[^a-z0-9_]/gi, '_')}.png`)
      : absOut;

    try {
      const imgRes = await generateImageViaGeminiWeb({
        prompt: slot.prompt,
        outputPath: rawOut,
        followUp: Boolean(storyChatUrl),
        chatUrl: storyChatUrl,
        timeoutMs: 150_000,
      });
      if (imgRes.chatUrl && !storyChatUrl) storyChatUrl = imgRes.chatUrl;

      if (slot.paperCutOutline) {
        const cut = runPaperCutProcessor(imgRes.outputPath, absOut, {
          outlinePx: 4,
          extractRigMeta: slot.slotType === 'cast',
        });
        if (!cut.ok || !cut.alphaOk) {
          // STRICT ALPHA GUARD: NEVER copy opaque raw image into cast/ or cutouts/!
          slot.status = 'failed';
          slot.alphaOk = false;
          slot.alphaError = cut.error || 'Tách nền không đạt Alpha Quality Guard';
          failed++;
          console.warn(`[3d-asset-painter] Alpha Guard rejected "${slot.slotKey}": ${slot.alphaError}`);
          continue;
        }
        slot.alphaOk = true;
        slot.alphaError = undefined;
        if (cut.rigMetaPath && existsSync(cut.rigMetaPath)) {
          slot.rigMetaPath = slot.relPath.replace(/\.png$/i, '.rig.json');
        }

        // Auto-save clean alpha-verified standee / cutout into Self-Growing `3d_char_vault`!
        const shouldSave = (opts.saveToVault ?? slot.saveToVault) !== false;
        if (shouldSave && (slot.slotType === 'cast' || slot.slotType === 'cutout')) {
          try {
            const vaultKind = slot.slotType === 'cast' ? 'standee' : 'cutout';
            const vaultId = sanitizeVaultId(slot.vaultId || `${vaultKind}_${plan.worldId}_${slot.refId}`);
            const rigAbs = slot.rigMetaPath ? join(epDir, slot.rigMetaPath) : undefined;
            const saved = saveImageAssetToVault({
              id: vaultId,
              kind: vaultKind,
              name: slot.label,
              srcPngPath: absOut,
              srcRigJsonPath: rigAbs && existsSync(rigAbs) ? rigAbs : undefined,
              tags: slot.tags,
              species: (slot.meta?.species as CastSpecies) || undefined,
              outfit: (slot.meta?.outfit as string) || undefined,
              hairStyle: (slot.meta?.hairStyle as string) || undefined,
              prompt: slot.prompt,
            });
            slot.vaultId = saved.entry.id;
            slot.vaultSource = 'new';
          } catch (vErr) {
            console.warn(`[3d-asset-painter] Vault auto-save warning for ${slot.slotKey}:`, (vErr as Error).message);
          }
        }
      } else {
        slot.alphaOk = true;
        slot.alphaError = undefined;
      }

      slot.status = 'painted';
      painted++;
      consecutiveFailures = 0;
    } catch (err) {
      slot.status = 'failed';
      slot.alphaOk = false;
      slot.alphaError = (err as Error).message;
      failed++;
      consecutiveFailures++;
      if (consecutiveFailures >= 2 && storyChatUrl) {
        // Escape a potentially poisoned/throttled Gemini Web thread so the next slot starts fresh
        console.warn('[3d-asset-painter] 2 consecutive failures in shared thread — resetting storyChatUrl for fresh thread.');
        storyChatUrl = undefined;
      }
      console.warn(`[3d-asset-painter] Failed slot "${slot.slotKey}":`, (err as Error).message);
    }
  }

  syncPlanAssetsToScriptAndDeck(epDir, plan, storyChatUrl, episodeId);

  onProgress?.(
    100,
    `Hoàn tất Mốc 3: vẽ mới ${painted}, tái dùng Kho ${reusedFromVault}, giữ sẵn ${skipped}${failed ? `, ${failed} lỗi alpha/vẽ` : ''}.`,
  );
  return {
    ok: failed === 0 || painted > 0 || reusedFromVault > 0 || skipped > 0,
    storyChatUrl,
    painted,
    reusedFromVault,
    skipped,
    failed,
    slots,
  };
}
