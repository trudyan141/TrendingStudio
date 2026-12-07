import { parseShadiaoDsl, type ParsedShadiaoDsl, type ParsedDslScene } from './dsl_parser.js';
import type {
  ShadiaoAction,
  ShadiaoAspectRatio,
  ShadiaoBackgroundSpec,
  ShadiaoCamera25D,
  ShadiaoCharacterSpec,
  ShadiaoConfig,
  ShadiaoFaceStyle,
  ShadiaoGenre,
  ShadiaoShotActorState,
  ShadiaoShotSpec,
  ShadiaoVfxCode,
  ShadiaoVoiceRole,
} from './types.js';

const GENRE_CHAR_PALETTES: Record<ShadiaoGenre, Array<NonNullable<ShadiaoCharacterSpec['palette']>>> = {
  xianxia: [
    { primary: '#1e3a5f', secondary: '#e2e8f0', accent: '#38bdf8', hair: '#f1f5f9', skin: '#fff5eb' },
    { primary: '#292524', secondary: '#991b1b', accent: '#f59e0b', hair: '#18181b', skin: '#fde6d2' },
    { primary: '#312e81', secondary: '#f43f5e', accent: '#fb7185', hair: '#f8fafc', skin: '#fff1f2' },
    { primary: '#065f46', secondary: '#ecfdf5', accent: '#fbbf24', hair: '#27272a', skin: '#ffedd5' },
    { primary: '#581c87', secondary: '#f3e8ff', accent: '#c084fc', hair: '#1e1b4b', skin: '#fef3c7' },
  ],
  xuanhuan: [
    { primary: '#1e1b4b', secondary: '#38bdf8', accent: '#a855f7', hair: '#e2e8f0', skin: '#fff5eb' },
    { primary: '#450a0a', secondary: '#f97316', accent: '#facc15', hair: '#1c1917', skin: '#fde6d2' },
    { primary: '#0f172a', secondary: '#14b8a6', accent: '#22d3ee', hair: '#0f172a', skin: '#ffedd5' },
  ],
  zombie: [
    { primary: '#3f3f46', secondary: '#71717a', accent: '#f59e0b', hair: '#18181b', skin: '#fde6d2' },
    { primary: '#14532d', secondary: '#365314', accent: '#84cc16', hair: '#27272a', skin: '#d9f99d' },
    { primary: '#7f1d1d', secondary: '#1f2937', accent: '#ef4444', hair: '#09090b', skin: '#fecaca' },
  ],
  modern: [
    { primary: '#1e293b', secondary: '#f8fafc', accent: '#ef4444', hair: '#0f172a', skin: '#fff5eb' },
    { primary: '#0369a1', secondary: '#e0f2fe', accent: '#fbbf24', hair: '#292524', skin: '#fde6d2' },
    { primary: '#be185d', secondary: '#fce7f3', accent: '#f472b6', hair: '#3b0764', skin: '#fff1f2' },
  ],
};

const GENRE_BG_PALETTES: Record<ShadiaoGenre, NonNullable<ShadiaoBackgroundSpec['palette']>> = {
  xianxia: { skyTop: '#334155', skyBottom: '#cbd5e1', ground: '#94a3b8', accent: '#22c55e' },
  xuanhuan: { skyTop: '#1e1b4b', skyBottom: '#4c1d95', ground: '#312e81', accent: '#a855f7' },
  zombie: { skyTop: '#1c1917', skyBottom: '#57534e', ground: '#292524', accent: '#84cc16' },
  modern: { skyTop: '#0284c7', skyBottom: '#bae6fd', ground: '#475569', accent: '#f59e0b' },
};

const VOICE_ROLE_TO_VIENEU: Record<ShadiaoVoiceRole, string> = {
  narrator: 'Minh Đức',
  mc_witty: 'Hải Đăng',
  villain_arrogant: 'Thái Sơn',
  elder_reverb: 'Thiền Tâm Đức',
  system_robot: 'Ngọc Huyền',
  girl_cute: 'Trúc Ly',
  crowd_gossip: 'Adam bựa',
};

const VOICE_ROLE_TO_EDGE_EN: Record<ShadiaoVoiceRole, string> = {
  narrator: 'en-US-AndrewNeural',
  mc_witty: 'en-US-BrianNeural',
  villain_arrogant: 'en-US-GuyNeural',
  elder_reverb: 'en-US-ChristopherNeural',
  system_robot: 'en-US-AriaNeural',
  girl_cute: 'en-US-JennyNeural',
  crowd_gossip: 'en-US-EricNeural',
};

const COMBAT_ACTIONS = new Set<ShadiaoAction>(['charge', 'slash', 'cast', 'beam', 'shoot', 'claw', 'hit', 'breakthrough']);
const HEAVY_VFX = new Set<ShadiaoVfxCode>([
  'sword_qi',
  'ten_thousand_swords',
  'domain_dark',
  'magic_array',
  'energy_clash',
  'lightning_tribulation',
  'gun_burst',
  'explosion',
  'zombie_slash',
]);

function pickCombatSfx(scene: ParsedDslScene): string {
  const vfxSet = new Set(scene.vfx);
  // Heavy combat VFX ALWAYS take priority over HUD:SYS: so explosions/gunfire are never muted into a ding!
  if (vfxSet.has('explosion')) return 'explosion_heavy';
  if (vfxSet.has('domain_dark')) return 'domain_boom';
  if (vfxSet.has('energy_clash')) return 'sword_clash_metal';
  if (vfxSet.has('lightning_tribulation')) return 'lightning_strike';
  if (vfxSet.has('zombie_slash') || vfxSet.has('acid_cloud') || scene.action === 'claw') return 'zombie_growl';
  if (vfxSet.has('sword_qi') || vfxSet.has('ten_thousand_swords') || scene.action === 'slash') return 'sword_slash';
  if (vfxSet.has('gun_burst') || vfxSet.has('sniper_lock') || scene.action === 'shoot') return 'gun_burst';
  if (vfxSet.has('aura_gold') || vfxSet.has('aura_dark') || scene.action === 'breakthrough') return 'power_up_aura';
  if (vfxSet.has('afterimage') || scene.action === 'dodge_blink') return 'teleport_blink';
  if (vfxSet.has('magic_array')) return 'magic_cast_chime';
  if (scene.action === 'hit' || vfxSet.has('comic_burst')) return 'impact_punch';
  if (vfxSet.has('system_ding') || scene.hud.some((h) => h.type === 'system_ding')) return 'system_ding';
  if (vfxSet.has('crow_flyby')) return 'comic_crow';
  if (scene.emotion === 'shock') return 'comic_gasp_shock';
  if (scene.bearFlip) return 'pop';
  return 'whoosh';
}

function chooseCamera(
  scene: ParsedDslScene,
  idx: number,
  prevCam: ShadiaoCamera25D | null,
  hasTwoActors: boolean,
  hasSystemActor = false,
): ShadiaoCamera25D {
  if (scene.cameraOverride) return scene.cameraOverride;
  const isHeavyCombat = scene.vfx.some((v) => HEAVY_VFX.has(v)) || COMBAT_ACTIONS.has(scene.action);
  if (idx === 0) {
    return scene.crowd === 'panic' || scene.action === 'run_dash' ? 'high_overwatch' : 'establishing_wide';
  }
  if (hasSystemActor || scene.vfx.includes('system_ding') || scene.vfx.includes('weapon_summon') || scene.hud.some((h) => h.type === 'system_ding')) {
    return prevCam === 'dolly_push' ? 'low_angle_hero' : 'dolly_push';
  }
  if (scene.action === 'back_talk') return 'ots_back';
  if (scene.action === 'kneel') {
    return prevCam === 'high_overwatch' ? 'dutch_tension' : 'high_overwatch';
  }
  if (isHeavyCombat) {
    if (scene.vfx.includes('domain_dark') || scene.vfx.includes('ten_thousand_swords')) return 'arena_duel_wide';
    const combatCycle: ShadiaoCamera25D[] = ['low_angle_hero', 'impact_shake', 'crash_zoom_punch'];
    const pick = combatCycle[idx % combatCycle.length];
    return pick === prevCam ? combatCycle[(idx + 1) % combatCycle.length] : pick;
  }
  if (scene.isOutroCta) {
    return prevCam === 'low_angle_hero' ? 'dolly_push' : 'low_angle_hero';
  }
  if (scene.bearFlip || scene.emotion === 'shock' || scene.emotion === 'angry') {
    return prevCam === 'crash_zoom_punch' ? 'dutch_tension' : 'crash_zoom_punch';
  }
  if (scene.action === 'point_mock' || scene.emotion === 'smug') {
    return prevCam === 'dutch_tension' ? 'medium_two_shot' : 'dutch_tension';
  }
  if (hasTwoActors) {
    const cycle: ShadiaoCamera25D[] = ['medium_two_shot', 'dolly_push', 'dutch_tension', 'whip_pan', 'high_overwatch'];
    const next = cycle[idx % cycle.length];
    return next === prevCam ? cycle[(idx + 1) % cycle.length] : next;
  }
  return prevCam === 'dolly_push' ? 'low_angle_hero' : 'dolly_push';
}

function detectMentionedWeapon(narration: string): 'gatling' | 'rifle' | 'sword' | undefined {
  const low = narration.toLowerCase();
  if (/\b(đại liên|sáu nòng|6 nòng|minigun|gatling|súng máy)\b/i.test(low)) return 'gatling';
  if (/\b(súng|trường|bắn tỉa|khẩu|rifle|shotgun)\b/i.test(low)) return 'rifle';
  if (/\b(kiếm|đao|thần kiếm|phi kiếm|sword)\b/i.test(low)) return 'sword';
  return undefined;
}

function defaultBgmForGenre(genre: ShadiaoGenre): string {
  if (genre === 'zombie') return 'cc0_cinematic_ambient.wav';
  if (genre === 'xuanhuan') return 'cc0_curious_lofi.wav';
  if (genre === 'modern') return 'cc0_upbeat_bounce.wav';
  return 'cc0_cinematic_ambient.wav';
}

export interface CompiledShadiaoScript {
  title: string;
  engine: 'shadiao-bear';
  language: string;
  ttsEngine: 'vieneu' | 'edge';
  targetDurationSec: number;
  maxDurationSec: number;
  bgm: string;
  voice_defaults: Record<string, string>;
  voice_fx?: Record<string, string>;
  cast: Record<string, Record<string, unknown>>;
  shadiao: ShadiaoConfig;
  scenes: Array<{
    id: number;
    beat: string;
    location: string;
    camera: string;
    speaker: string;
    dialogueActor?: string;
    dialogueStartWordIndex?: number;
    emotion: string;
    sfx: string;
    narration: string;
    actors: Array<{ id: string; x: number; y: number; z: number; facing?: number; emotion?: string; armPose?: string }>;
    shadiaoShot: ShadiaoShotSpec;
  }>;
  deltas: ParsedShadiaoDsl['deltas'];
}

/**
 * 0-Token Local Director Compiler:
 * Expands ultra-compact SHADIAO-DSL (~22 tokens/scene) into a complete, production-ready
 * script.json with non-repeating 2.5D camera choreography, Paper-Doll staging, 3-phase combat
 * hit-stop + B&W impact frames, multi-voice VieNeu casting, Voice FX, and combat SFX.
 */
export function compileShadiaoDslToScript(
  dslText: string,
  opts?: {
    language?: string;
    ttsEngine?: 'vieneu' | 'edge';
    genre?: ShadiaoGenre;
    aspectRatio?: ShadiaoAspectRatio;
    faceStyle?: ShadiaoFaceStyle;
    motionStyle?: ShadiaoConfig['motionStyle'];
    seriesId?: string;
    episodeNumber?: number;
    inputMode?: ShadiaoConfig['inputMode'];
    titleOverride?: string;
  },
): CompiledShadiaoScript {
  const parsed = parseShadiaoDsl(dslText, {
    title: opts?.titleOverride,
    genre: opts?.genre,
    aspectRatio: opts?.aspectRatio,
    faceStyle: opts?.faceStyle,
  });

  const language = (opts?.language ?? 'vi').toLowerCase();
  const isEn = language.startsWith('en');
  const ttsEngine: 'vieneu' | 'edge' = isEn ? 'edge' : (opts?.ttsEngine ?? 'vieneu');
  const voiceTable = isEn ? VOICE_ROLE_TO_EDGE_EN : VOICE_ROLE_TO_VIENEU;

  const genrePalettes = GENRE_CHAR_PALETTES[parsed.genre];
  const characters: Record<string, ShadiaoCharacterSpec> = {};
  const cast: Record<string, Record<string, unknown>> = {};
  const voice_defaults: Record<string, string> = {
    narrator: voiceTable.narrator,
  };
  const voice_fx: Record<string, string> = {};

  const decisionMap = new Map((parsed.assetDecisions ?? []).map((d) => [d.id, d]));

  parsed.characters.forEach((ch, idx) => {
    const palette = ch.palette ?? genrePalettes[idx % genrePalettes.length];
    const dec = decisionMap.get(ch.id);
    characters[ch.id] = {
      ...ch,
      palette,
      ...(dec
        ? {
            aiDecision: {
              decision: dec.decision,
              assetId: dec.assetId,
              reason: dec.reason,
              decidedBy: 'ai_llm' as const,
            },
          }
        : {}),
    };
    cast[ch.id] = {
      name: ch.name,
      gender: ch.gender,
      voiceRole: ch.voiceRole,
      faceStyle: ch.faceStyle ?? parsed.faceStyle,
      description: ch.description,
    };
    voice_defaults[ch.id] = voiceTable[ch.voiceRole] ?? voiceTable.mc_witty;
    if (ch.voiceRole === 'system_robot') voice_fx[ch.id] = 'robot';
    if (ch.voiceRole === 'elder_reverb') voice_fx[ch.id] = 'reverb';
  });

  // Ensure every speaker referenced in scenes exists in characters (except narrator)
  for (const s of parsed.scenes) {
    if (s.speakerId !== 'narrator' && !characters[s.speakerId]) {
      const isSys = s.speakerId === 'system' || s.speakerId.includes('he_thong');
      const role: ShadiaoVoiceRole = isSys ? 'system_robot' : 'mc_witty';
      const idx = Object.keys(characters).length;
      const palette = genrePalettes[idx % genrePalettes.length];
      characters[s.speakerId] = {
        id: s.speakerId,
        name: isSys ? 'Hệ Thống' : s.speakerId.replace(/_/g, ' '),
        gender: isSys ? 'neutral' : 'male',
        age: 'young',
        genre: parsed.genre,
        description: isSys ? 'Linh hồn Hệ Thống lơ lửng phát sáng xanh' : `Nhân vật ${s.speakerId}`,
        voiceRole: role,
        palette,
        role: isSys ? 'system' : 'ally',
      };
      cast[s.speakerId] = { name: characters[s.speakerId].name, voiceRole: role };
      voice_defaults[s.speakerId] = voiceTable[role];
      if (isSys) voice_fx[s.speakerId] = 'robot';
    }
  }

  const backgrounds: Record<string, ShadiaoBackgroundSpec> = {};
  const defaultBgPal = GENRE_BG_PALETTES[parsed.genre];
  for (const bg of parsed.backgrounds) {
    const dec = decisionMap.get(bg.id);
    backgrounds[bg.id] = {
      ...bg,
      palette: bg.palette ?? defaultBgPal,
      ...(dec
        ? {
            aiDecision: {
              decision: dec.decision,
              assetId: dec.assetId,
              reason: dec.reason,
              decidedBy: 'ai_llm' as const,
            },
          }
        : {}),
    };
  }
  for (const s of parsed.scenes) {
    if (!backgrounds[s.bgId]) {
      backgrounds[s.bgId] = {
        id: s.bgId,
        name: s.bgId.replace(/_/g, ' '),
        genre: parsed.genre,
        description: `Bối cảnh ${s.bgId.replace(/_/g, ' ')} thể loại ${parsed.genre}`,
        timeOfDay: 'day',
        palette: defaultBgPal,
      };
    }
  }

  const charIds = Object.keys(characters);
  const mcId = charIds.find((id) => characters[id].role === 'mc') ?? charIds[0] ?? '';
  const rivalId =
    charIds.find((id) => characters[id].role === 'antagonist') ??
    charIds.find((id) => id !== mcId && characters[id].role !== 'system') ??
    '';

  const isWide = parsed.aspectRatio === '16:9' || parsed.aspectRatio === '9:16-letterbox';
  const leftX = isWide ? -2.2 : -0.82;
  const rightX = isWide ? 2.2 : 0.82;

  const seenCharNames = new Set<string>();
  const kneelingActors = new Map<string, string>(); // actorId -> bgId continuity
  let activeMcWeapon: 'gatling' | 'rifle' | 'sword' | undefined;
  let prevCam: ShadiaoCamera25D | null = null;

  const scenes = parsed.scenes.map((s, idx) => {
    // OUTRO CTA is ALWAYS spoken by the narrator (never a story character moving their mouth!)
    const isSpeakerChar = !s.isOutroCta && s.speakerId !== 'narrator' && Boolean(characters[s.speakerId]);
    const primaryId = s.speakerId !== 'narrator' && characters[s.speakerId] ? s.speakerId : mcId;
    const explicitTargetId = s.targetId && characters[s.targetId] && s.targetId !== primaryId ? s.targetId : '';
    // If TARGET:<charId> is provided, ALWAYS stage that exact opponent; otherwise infer from narration mentions or fallback to rivalId/mcId
    const mentionedCharId =
      explicitTargetId ||
      charIds.find(
        (cid) =>
          cid !== primaryId &&
          characters[cid].role !== 'system' &&
          (s.narration.toLowerCase().includes(characters[cid].name.toLowerCase()) ||
            (cid.includes('zombie') && /tang thi|zombie|quái vật/i.test(s.narration))),
      ) ||
      '';
    const secondaryId =
      mentionedCharId ||
      (primaryId === mcId
        ? rivalId
        : primaryId === rivalId
          ? mcId
          : mcId && mcId !== primaryId
            ? mcId
            : rivalId && rivalId !== primaryId
              ? rivalId
              : '');

    const mentionedWeapon = detectMentionedWeapon(s.narration);
    if (mentionedWeapon) activeMcWeapon = mentionedWeapon;
    const isSystemPair =
      characters[primaryId]?.role === 'system' || (secondaryId ? characters[secondaryId]?.role === 'system' : false);
    const isWeaponGiftBeat =
      Boolean(mentionedWeapon) &&
      (s.vfx.includes('system_ding') ||
        s.hud.some((h) => h.type === 'system_ding') ||
        isSystemPair ||
        /\b(tặng|triệu hồi|mở khóa|ban cho|rút ra|biến ra|nhận ngay|tân thủ)\b/i.test(s.narration));

    const isSurrenderBeat =
      s.action === 'kneel' ||
      ((s.emotion === 'cry' || s.emotion === 'fear') && /\b(đầu hàng|tha mạng|quỳ|xin tha|van xin)\b/i.test(s.narration));
    const effectivePrimaryAction: ShadiaoAction = isSurrenderBeat ? 'kneel' : s.action;
    if (effectivePrimaryAction === 'kneel') {
      kneelingActors.set(primaryId, s.bgId);
    } else if (effectivePrimaryAction !== 'idle' && effectivePrimaryAction !== 'sweat_freeze') {
      kneelingActors.delete(primaryId);
    }

    const vfx = [...s.vfx];
    if (isWeaponGiftBeat && !vfx.includes('weapon_summon')) {
      vfx.push('weapon_summon');
    }
    const isOffensiveAction =
      effectivePrimaryAction === 'slash' ||
      effectivePrimaryAction === 'beam' ||
      effectivePrimaryAction === 'shoot' ||
      effectivePrimaryAction === 'claw';
    const isSpellStrike =
      (effectivePrimaryAction === 'cast' ||
        effectivePrimaryAction === 'run_dash' ||
        effectivePrimaryAction === 'dodge_blink') &&
      vfx.some((v) =>
        ['sword_qi', 'ten_thousand_swords', 'gun_burst', 'explosion', 'energy_clash', 'zombie_slash'].includes(v),
      );
    const primaryIsAttacking = isOffensiveAction || isSpellStrike;
    // Suppress orphan mid-air combat bursts on calm walk/idle dialogue lines
    if (!primaryIsAttacking && effectivePrimaryAction !== 'hit') {
      for (let vi = vfx.length - 1; vi >= 0; vi--) {
        if (vfx[vi] === 'explosion' || vfx[vi] === 'gun_burst' || vfx[vi] === 'comic_burst') {
          vfx.splice(vi, 1);
        }
      }
    }
    // Combat hit-stop / B&W impact flash only fires on genuine attack actions (never on ambient `walk:explosion`)
    const isCombat = isOffensiveAction || isSpellStrike || s.action === 'hit';
    const hud = [...s.hud];

    // Auto-inject vertical calligraphy name tag on a major character's first speaking appearance
    if (isSpeakerChar && !seenCharNames.has(s.speakerId) && characters[s.speakerId].role !== 'system') {
      seenCharNames.add(s.speakerId);
      if (!hud.some((h) => h.type === 'name_tag')) {
        hud.push({
          type: 'name_tag',
          text: characters[s.speakerId].name,
          actorId: s.speakerId,
          accentColor: '#f59e0b',
        });
      }
    }

    // Auto-upgrade combat scenes with anime speedlines + B&W impact flash + hit-stop
    let hitStopAtRatio: number | undefined;
    let impactBwAtRatio: number | undefined;
    let shakeStrength: number | undefined;
    if (primaryIsAttacking && s.vfx.some((v) => HEAVY_VFX.has(v))) {
      if (!vfx.includes('speedlines')) vfx.push('speedlines');
      hitStopAtRatio = 0.42;
      impactBwAtRatio = 0.42;
      shakeStrength = 0.24;
    } else if (s.action === 'hit') {
      if (!vfx.includes('comic_burst')) vfx.push('comic_burst');
      shakeStrength = 0.16;
    }

    // Stage actors deterministically with zero overlap, grounded feet (y >= 0), shoulder-floating System Hologram, and TRUE DEPTH OTS!
    const isOtsScene = s.action === 'back_talk';
    const maxSafeX = isWide ? 2.35 : 1.02;
    const clampSafeX = (val: number) => Math.max(-maxSafeX, Math.min(maxSafeX, Number(val.toFixed(2))));

    const primaryRole = characters[primaryId]?.role;

    const stagedActors: ShadiaoShotActorState[] = [];
    if (primaryId) {
      const primaryIsLeft = primaryId === mcId || !secondaryId;
      const dirSign = primaryIsLeft ? 1 : -1;
      const isFloating = effectivePrimaryAction === 'float_hover' || primaryRole === 'system';

      // System Sprite always floats intimately right beside MC's shoulder (translucent hologram, never across stage!)
      const mcRefX = isWide ? -1.25 : -0.45;
      const sysPosX = mcRefX + (isWide ? 1.42 : 0.72);
      const startX =
        primaryRole === 'system' && secondaryId
          ? sysPosX
          : secondaryId && characters[secondaryId]?.role === 'system'
            ? mcRefX
            : isOtsScene
              ? isWide
                ? -1.55
                : -0.68
              : secondaryId
                ? primaryIsLeft
                  ? leftX
                  : rightX
                : 0;
      const baseY = primaryRole === 'system' ? 0.68 : isFloating ? 0.26 : 0;
      const toY = primaryRole === 'system' ? 0.74 : baseY;
      const travelDx =
        primaryRole === 'system'
          ? isWide
            ? 0.08
            : 0.04
          : effectivePrimaryAction === 'run_dash' || effectivePrimaryAction === 'slash'
            ? dirSign * (isWide ? 1.05 : 0.44)
            : effectivePrimaryAction === 'hit'
              ? -dirSign * (isWide ? 0.85 : 0.36)
              : effectivePrimaryAction === 'walk'
                ? dirSign * (isWide ? 0.85 : 0.36)
                : effectivePrimaryAction === 'dodge_blink'
                  ? -dirSign * (isWide ? 0.58 : 0.24)
                  : effectivePrimaryAction === 'point_mock'
                    ? dirSign * (isWide ? 0.32 : 0.14)
                    : effectivePrimaryAction === 'float_hover'
                      ? -dirSign * (isWide ? 0.14 : 0.06)
                      : dirSign * (isWide ? 0.16 : 0.08);
      const toX = clampSafeX(startX + travelDx);
      const primaryZ = primaryRole === 'system' ? 0.24 : isOtsScene ? 1.05 : 0.35;
      const baseScale = primaryRole === 'system' ? 0.78 : characters[primaryId]?.age === 'child' ? 0.72 : 1.0;

      const primaryWeapon =
        primaryId === mcId &&
        activeMcWeapon &&
        (effectivePrimaryAction === 'shoot' ||
          isWeaponGiftBeat ||
          effectivePrimaryAction === 'idle' ||
          effectivePrimaryAction === 'walk')
          ? activeMcWeapon
          : undefined;

      stagedActors.push({
        id: primaryId,
        x: effectivePrimaryAction === 'hit' ? clampSafeX(startX * 0.78) : startX,
        y: baseY,
        z: primaryZ,
        toX,
        toY,
        toZ: primaryZ,
        facing: primaryRole === 'system' && secondaryId ? -1 : dirSign,
        scale: isOtsScene ? Number((baseScale * 1.18).toFixed(2)) : baseScale,
        emotion: s.emotion,
        bearFlip: isCombat && primaryId === mcId && !s.bearFlip ? false : s.bearFlip,
        action: effectivePrimaryAction,
        backView: isOtsScene,
        ...(primaryWeapon ? { weapon: primaryWeapon } : {}),
        ...(isWeaponGiftBeat && primaryWeapon ? { weaponSummon: true } : {}),
      });
    }

    if (secondaryId && secondaryId !== primaryId) {
      const secIsLeft = primaryId !== mcId;
      const secDirSign = secIsLeft ? 1 : -1;
      const secRole = characters[secondaryId]?.role;
      const isSysCompanion = primaryRole === 'system' || secRole === 'system';
      const mcRefX = isWide ? -1.25 : -0.45;
      const sysPosX = mcRefX + (isWide ? 1.42 : 0.72);
      const secX =
        secRole === 'system'
          ? sysPosX
          : primaryRole === 'system'
            ? mcRefX
            : isOtsScene
              ? isWide
                ? 1.35
                : 0.58
              : secIsLeft
                ? leftX
                : rightX;
      const secZ = secRole === 'system' ? 0.24 : isOtsScene ? -0.45 : 0.15;
      const isTargetHit =
        primaryIsAttacking &&
        primaryRole !== 'system' &&
        !(primaryRole === 'ally' && secondaryId === mcId);
      const secBaseScale = secRole === 'system' ? 0.76 : characters[secondaryId]?.age === 'child' ? 0.72 : 1.0;
      const secBaseY = secRole === 'system' ? 0.68 : 0;
      const secToY = secRole === 'system' ? 0.74 : secBaseY;
      const secToX = isTargetHit
        ? clampSafeX(secX - secDirSign * (isWide ? 0.95 : 0.42))
        : secRole === 'system'
          ? clampSafeX(secX + (isWide ? 0.08 : 0.04))
          : clampSafeX(secX + secDirSign * (isWide ? 0.12 : 0.05));
      const stayKneeling = kneelingActors.get(secondaryId) === s.bgId && !isTargetHit;
      const secAction: ShadiaoAction = isTargetHit
        ? 'hit'
        : secRole === 'system'
          ? 'float_hover'
          : stayKneeling
            ? 'kneel'
            : effectivePrimaryAction === 'dodge_blink' && secondaryId === mcId
              ? 'cast'
              : 'idle';
      const secEmotion = isTargetHit
        ? 'shock'
        : stayKneeling
          ? 'fear'
          : secondaryId === mcId && (primaryRole === 'system' || primaryRole === 'ally')
            ? 'cool'
            : s.action === 'point_mock'
              ? 'deadpan'
              : s.emotion === 'smug'
                ? 'sweat'
                : 'deadpan';
      const secWeapon =
        secondaryId === mcId && activeMcWeapon && (isWeaponGiftBeat || isSysCompanion) ? activeMcWeapon : undefined;
      const isMonsterTarget = /\b(tang thi|zombie|quái vật|mutant|boss|overlord|ma thú|yêu thú)\b/i.test(
        `${characters[secondaryId]?.id || ''} ${characters[secondaryId]?.name || ''} ${characters[secondaryId]?.description || ''}`,
      );

      stagedActors.push({
        id: secondaryId,
        x: isTargetHit ? clampSafeX(secX * 0.80) : secX,
        y: secBaseY,
        z: secZ,
        toX: secToX,
        toY: secToY,
        toZ: secZ,
        facing: secRole === 'system' ? -1 : primaryRole === 'system' && secondaryId === mcId ? 1 : secDirSign,
        scale: isOtsScene ? Number((secBaseScale * 0.9).toFixed(2)) : secBaseScale,
        emotion: secEmotion,
        bearFlip: isTargetHit,
        action: secAction,
        ...(secWeapon ? { weapon: secWeapon } : {}),
        ...(isWeaponGiftBeat && secWeapon ? { weaponSummon: true } : {}),
        ...(isTargetHit && isMonsterTarget ? { defeatFade: true } : {}),
      });
    }

    const cam = chooseCamera(s, idx, prevCam, stagedActors.length >= 2, isSystemPair);
    prevCam = cam;

    const beat = s.isOutroCta
      ? 'cta_outro'
      : idx === 0
        ? 'hook'
        : isCombat
          ? 'climax_combat'
          : idx === parsed.scenes.length - 1
            ? 'payoff'
            : 'story_beat';

    const shadiaoShot: ShadiaoShotSpec = {
      bgId: s.bgId,
      camera: cam,
      crowd: s.crowd,
      vfx,
      hud,
      hitStopAtRatio,
      impactBwAtRatio,
      shakeStrength,
      actors: stagedActors,
      isCombat,
      isOutroCta: s.isOutroCta,
    };

    return {
      id: idx + 1,
      beat,
      location: s.bgId,
      camera: cam,
      speaker: isSpeakerChar ? s.speakerId : 'narrator',
      emotion: s.emotion,
      sfx: pickCombatSfx(s),
      narration: s.narration,
      actors: stagedActors.map((a) => ({
        id: a.id,
        x: a.x,
        y: a.y,
        z: a.z,
        facing: a.facing,
        emotion: a.emotion,
        armPose: a.action,
      })),
      shadiaoShot,
    };
  });

  const targetDurationSec = parsed.targetDurationSec;
  const maxDurationSec = targetDurationSec <= 60 ? Math.min(59.5, targetDurationSec) : targetDurationSec + 10;

  return {
    title: parsed.title,
    engine: 'shadiao-bear',
    language,
    ttsEngine,
    targetDurationSec,
    maxDurationSec,
    bgm: defaultBgmForGenre(parsed.genre),
    voice_defaults,
    ...(Object.keys(voice_fx).length > 0 ? { voice_fx } : {}),
    cast,
    shadiao: {
      genre: parsed.genre,
      aspectRatio: parsed.aspectRatio,
      faceStyle: parsed.faceStyle,
      motionStyle: opts?.motionStyle ?? 'anime_cinematic',
      ...(parsed.worldRules ? { worldRules: parsed.worldRules } : {}),
      seriesId: opts?.seriesId,
      episodeNumber: opts?.episodeNumber,
      inputMode: opts?.inputMode ?? 'idea',
      characters,
      backgrounds,
      dslSource: parsed.rawDsl,
      castingConfirmed: false,
    },
    scenes,
    deltas: parsed.deltas,
  };
}
