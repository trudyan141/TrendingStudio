import type {
  SeriesDeltaOp,
  ShadiaoAction,
  ShadiaoAspectRatio,
  ShadiaoBackgroundSpec,
  ShadiaoCamera25D,
  ShadiaoCharacterSpec,
  ShadiaoCrowdMode,
  ShadiaoEmotion,
  ShadiaoFaceStyle,
  ShadiaoGenre,
  ShadiaoHudDirective,
  ShadiaoVfxCode,
  ShadiaoVoiceRole,
  ShadiaoWorldRules,
} from './types.js';

export interface ParsedDslScene {
  sceneTag: string;
  bgId: string;
  speakerId: string;
  targetId?: string;
  emotion: ShadiaoEmotion;
  bearFlip: boolean;
  action: ShadiaoAction;
  vfx: ShadiaoVfxCode[];
  hud: ShadiaoHudDirective[];
  crowd: ShadiaoCrowdMode;
  cameraOverride?: ShadiaoCamera25D;
  narration: string;
  isOutroCta: boolean;
}

export interface ParsedAssetDecision {
  id: string;
  decision: 'reuse' | 'create_new';
  assetId?: string;
  reason: string;
}

export interface ParsedShadiaoDsl {
  title: string;
  genre: ShadiaoGenre;
  aspectRatio: ShadiaoAspectRatio;
  faceStyle: ShadiaoFaceStyle;
  targetDurationSec: number;
  worldRules?: ShadiaoWorldRules;
  characters: ShadiaoCharacterSpec[];
  backgrounds: ShadiaoBackgroundSpec[];
  scenes: ParsedDslScene[];
  deltas: SeriesDeltaOp[];
  assetDecisions: ParsedAssetDecision[];
  rawDsl: string;
}

const VALID_GENRES = new Set<ShadiaoGenre>(['xianxia', 'xuanhuan', 'zombie', 'modern']);
const VALID_ASPECTS = new Set<ShadiaoAspectRatio>(['9:16', '16:9', '9:16-letterbox']);
const VALID_FACES = new Set<ShadiaoFaceStyle>(['hybrid_flip', 'full_bear', 'full_chibi', 'stickman']);
const VALID_EMOTIONS = new Set<ShadiaoEmotion>([
  'deadpan',
  'smug',
  'shock',
  'angry',
  'sweat',
  'cry',
  'laugh',
  'fear',
  'cool',
]);
const VALID_ACTIONS = new Set<ShadiaoAction>([
  'idle',
  'walk',
  'run_dash',
  'cross_arms',
  'point_mock',
  'kneel',
  'sweat_freeze',
  'back_talk',
  'float_hover',
  'drink_tea',
  'charge',
  'slash',
  'cast',
  'beam',
  'shoot',
  'claw',
  'dodge_blink',
  'hit',
  'breakthrough',
]);
const VALID_VFX = new Set<ShadiaoVfxCode>([
  'sword_qi',
  'ten_thousand_swords',
  'domain_dark',
  'magic_array',
  'energy_clash',
  'lightning_tribulation',
  'aura_gold',
  'aura_dark',
  'afterimage',
  'gun_burst',
  'sniper_lock',
  'explosion',
  'zombie_slash',
  'acid_cloud',
  'speedlines',
  'impact_bw',
  'comic_burst',
  'sweat_drop',
  'question_marks',
  'anger_vein',
  'crow_flyby',
  'system_ding',
  'weapon_summon',
]);

const VALID_CAMERAS = new Set<ShadiaoCamera25D>([
  'establishing_wide',
  'medium_two_shot',
  'closeup_speaker',
  'crash_zoom',
  'crash_zoom_punch',
  'ots_back',
  'whip_pan',
  'impact_shake',
  'dolly_push',
  'arena_duel_wide',
  'low_angle_hero',
  'dutch_tension',
  'high_overwatch',
]);

function normalizeId(raw: string, fallback: string): string {
  const clean = raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || fallback;
}

function parseGenre(v: string | undefined, fallback: ShadiaoGenre): ShadiaoGenre {
  const clean = (v ?? '').trim().toLowerCase() as ShadiaoGenre;
  return VALID_GENRES.has(clean) ? clean : fallback;
}

function parseAspect(v: string | undefined, fallback: ShadiaoAspectRatio): ShadiaoAspectRatio {
  const clean = (v ?? '').trim().toLowerCase() as ShadiaoAspectRatio;
  return VALID_ASPECTS.has(clean) ? clean : fallback;
}

function parseFaceStyle(v: string | undefined, fallback: ShadiaoFaceStyle): ShadiaoFaceStyle {
  const clean = (v ?? '').trim().toLowerCase() as ShadiaoFaceStyle;
  return VALID_FACES.has(clean) ? clean : fallback;
}

function parseEmotion(raw: string | undefined): { emotion: ShadiaoEmotion; bearFlip: boolean } {
  const trimmed = (raw ?? 'deadpan').trim().toLowerCase();
  const bearFlip = trimmed.endsWith('!');
  const base = trimmed.replace(/!+$/, '');
  const map: Record<string, ShadiaoEmotion> = {
    normal: 'deadpan',
    calm: 'deadpan',
    happy: 'laugh',
    worried: 'sweat',
    scared: 'fear',
    surprised: 'shock',
    shocked: 'shock',
    furious: 'angry',
    mad: 'angry',
    cold: 'cool',
  };
  const resolved = (VALID_EMOTIONS.has(base as ShadiaoEmotion) ? base : map[base] ?? 'deadpan') as ShadiaoEmotion;
  return { emotion: resolved, bearFlip };
}

function parseActionAndVfx(raw: string | undefined): { action: ShadiaoAction; vfx: ShadiaoVfxCode[] } {
  const txt = (raw ?? 'idle').trim().toLowerCase();
  if (!txt) return { action: 'idle', vfx: [] };
  const [actRaw, vfxRaw] = txt.split(':');
  const action = VALID_ACTIONS.has(actRaw as ShadiaoAction) ? (actRaw as ShadiaoAction) : 'idle';
  const vfx: ShadiaoVfxCode[] = [];
  if (vfxRaw) {
    for (const token of vfxRaw.split(/[+,]/)) {
      const t = token.trim() as ShadiaoVfxCode;
      if (VALID_VFX.has(t)) vfx.push(t);
    }
  }
  return { action, vfx };
}

function parseHudDirective(raw: string): ShadiaoHudDirective | null {
  const body = raw.replace(/^HUD:/i, '').trim();
  if (!body) return null;
  if (/^SYS:/i.test(body)) {
    return { type: 'system_ding', text: body.slice(4).trim(), accentColor: '#38bdf8' };
  }
  if (/^NAME:/i.test(body)) {
    return { type: 'name_tag', text: body.slice(5).trim(), accentColor: '#f59e0b' };
  }
  if (/^SKILL:/i.test(body)) {
    return { type: 'skill_banner', text: body.slice(6).trim(), accentColor: '#ef4444' };
  }
  if (/^REALM:/i.test(body)) {
    return { type: 'realm_badge', text: body.slice(6).trim(), accentColor: '#eab308' };
  }
  if (/^PIP:/i.test(body)) {
    const actorId = normalizeId(body.slice(4), 'mc');
    return { type: 'pip_reaction', text: '', actorId };
  }
  return { type: 'skill_banner', text: body, accentColor: '#ef4444' };
}

function parseCrowd(raw: string): ShadiaoCrowdMode {
  const val = raw.replace(/^CROWD:/i, '').trim().toLowerCase();
  if (val === 'gossip' || val === 'panic' || val === 'cheer') return val;
  return 'none';
}

function parseVoiceRole(raw: string | undefined, gender: 'male' | 'female' | 'neutral'): ShadiaoVoiceRole {
  const v = (raw ?? '').trim().toLowerCase();
  const valid: ShadiaoVoiceRole[] = [
    'narrator',
    'mc_witty',
    'villain_arrogant',
    'elder_reverb',
    'system_robot',
    'girl_cute',
    'crowd_gossip',
  ];
  if (valid.includes(v as ShadiaoVoiceRole)) return v as ShadiaoVoiceRole;
  if (gender === 'female') return 'girl_cute';
  return 'mc_witty';
}

/**
 * Parses ultra-compact SHADIAO-DSL (Pipe-Delimited) emitted by LLM (~22 tokens/scene).
 * Tolerates markdown code fences, comments (#), and flexible optional HUD/CROWD columns.
 */
export function parseShadiaoDsl(
  rawText: string,
  defaults?: {
    title?: string;
    genre?: ShadiaoGenre;
    aspectRatio?: ShadiaoAspectRatio;
    faceStyle?: ShadiaoFaceStyle;
    targetDurationSec?: number;
  },
): ParsedShadiaoDsl {
  const cleaned = rawText
    .replace(/^```[a-zA-Z0-9_-]*\s*/gm, '')
    .replace(/^```\s*$/gm, '')
    .trim();

  let title = defaults?.title ?? 'Tập Hoạt Hình Gấu Mới';
  let genre: ShadiaoGenre = defaults?.genre ?? 'modern';
  let aspectRatio: ShadiaoAspectRatio = defaults?.aspectRatio ?? '16:9';
  let faceStyle: ShadiaoFaceStyle = defaults?.faceStyle ?? 'full_chibi';
  let targetDurationSec = defaults?.targetDurationSec ?? 90;

  const worldRules: ShadiaoWorldRules = {};
  const rawAllLines = cleaned.split(/\r?\n/).map((l) => l.trim());
  for (const rl of rawAllLines) {
    if (!rl.startsWith('#')) continue;
    const m = rl.match(/^#\s*(WORLD_SETTING|POWER_SYSTEM|VISUAL_ALLOW|VISUAL_BAN|STORY_SPINE)\s*:\s*(.+)$/i);
    if (!m) continue;
    const key = m[1].toUpperCase();
    const val = m[2].trim();
    if (key === 'WORLD_SETTING') worldRules.worldSetting = val;
    else if (key === 'POWER_SYSTEM') worldRules.powerSystem = val;
    else if (key === 'STORY_SPINE') worldRules.storySpine = val;
    else if (key === 'VISUAL_ALLOW') worldRules.visualAllow = val.split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    else if (key === 'VISUAL_BAN') worldRules.visualBan = val.split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  }

  const characters: ShadiaoCharacterSpec[] = [];
  const backgrounds: ShadiaoBackgroundSpec[] = [];
  const scenes: ParsedDslScene[] = [];
  const deltas: SeriesDeltaOp[] = [];
  const assetDecisions: ParsedAssetDecision[] = [];

  const lines = rawAllLines.filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  for (const line of lines) {
    const parts = line.split('|').map((p) => p.trim());
    const tag = parts[0]?.toUpperCase() ?? '';

    if (tag === 'META') {
      if (parts[1]) title = parts[1];
      if (parts[2]) genre = parseGenre(parts[2], genre);
      if (parts[3]) aspectRatio = parseAspect(parts[3], aspectRatio);
      if (parts[4]) faceStyle = parseFaceStyle(parts[4], faceStyle);
      if (parts[5] && Number.isFinite(Number(parts[5]))) {
        targetDurationSec = Math.max(15, Math.min(1200, Number(parts[5])));
      }
      continue;
    }

    if (tag === 'CHAR') {
      // CHAR|id|gender|age|genre|short_visual_desc|voiceRole|faceOverride|displayName|EN:<english_visual_desc>
      const id = normalizeId(parts[1] ?? `char_${characters.length + 1}`, `char_${characters.length + 1}`);
      const rawGender = (parts[2] ?? 'male').toLowerCase();
      const gender: 'male' | 'female' | 'neutral' =
        rawGender.startsWith('f') || rawGender === 'nu' ? 'female' : rawGender.startsWith('n') ? 'neutral' : 'male';
      const rawAge = (parts[3] ?? 'young').toLowerCase();
      const age: 'child' | 'young' | 'middle' | 'elder' =
        rawAge.includes('child') || rawAge.includes('loli')
          ? 'child'
          : rawAge.includes('elder') || rawAge.includes('old')
            ? 'elder'
            : rawAge.includes('mid')
              ? 'middle'
              : 'young';
      const charGenre = parseGenre(parts[4], genre);
      const description = parts[5] || 'Nhân vật hoạt hình Chibi phong cách Gấu';
      const voiceRole = parseVoiceRole(parts[6], gender);
      const faceOverride = parts[7] && !/^EN:/i.test(parts[7]) ? parseFaceStyle(parts[7], faceStyle) : undefined;
      const enSeg = parts.slice(7).find((p) => /^EN:/i.test(p));
      const visualEn = enSeg ? enSeg.replace(/^EN:/i, '').trim() : undefined;
      const rawNameSeg = parts[8] && !/^EN:/i.test(parts[8]) ? parts[8] : '';
      const displayName =
        rawNameSeg ||
        parts[1]
          ?.replace(/_/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase()) ||
        id;
      const antagonistHint = /\b(boss|villain|traitor|zombie|tang_thi|tang thi|quai_vat|quái vật|phan_dien|phản diện|phản bội|kẻ thù|ác bá|ma vương|sát thủ)\b/i.test(
        `${id} ${displayName} ${description} ${visualEn ?? ''}`,
      );
      const role: ShadiaoCharacterSpec['role'] =
        voiceRole === 'system_robot'
          ? 'system'
          : characters.length === 0
            ? 'mc'
            : voiceRole === 'villain_arrogant' || antagonistHint
              ? 'antagonist'
              : 'ally';
      const hasBeard =
        age === 'elder' || /\b(râu|beard|trưởng lão|lão giả|white beard|long beard)\b/i.test(`${displayName} ${description} ${visualEn ?? ''}`);

      characters.push({
        id,
        name: displayName,
        gender,
        age,
        genre: charGenre,
        description,
        ...(visualEn ? { visualEn } : {}),
        ...(hasBeard ? { hasBeard: true } : {}),
        voiceRole,
        faceStyle: faceOverride,
        role,
      });
      continue;
    }

    if (tag === 'BG') {
      // BG|id|genre|short_bg_desc|timeOfDay|[VARIANT_OF:<bg_id>]|EN:<english_bg_desc>
      const id = normalizeId(parts[1] ?? `bg_${backgrounds.length + 1}`, `bg_${backgrounds.length + 1}`);
      const bgGenre = parseGenre(parts[2], genre);
      const description = parts[3] || 'Bối cảnh 2.5D phong cách hoạt hình';
      const rawTime = (parts[4] ?? 'day').toLowerCase();
      const timeOfDay: ShadiaoBackgroundSpec['timeOfDay'] =
        rawTime === 'night' || rawTime === 'dusk' || rawTime === 'storm' ? rawTime : 'day';
      const variantSeg = parts.slice(4).find((p) => /^VARIANT_OF:/i.test(p));
      const variantOfBgId = variantSeg ? normalizeId(variantSeg.replace(/^VARIANT_OF:/i, ''), '') : undefined;
      const enSeg = parts.slice(4).find((p) => /^EN:/i.test(p));
      const visualEn = enSeg ? enSeg.replace(/^EN:/i, '').trim() : undefined;
      backgrounds.push({
        id,
        name: parts[1]?.replace(/_/g, ' ') || id,
        genre: bgGenre,
        description,
        ...(variantOfBgId ? { variantOfBgId } : {}),
        ...(visualEn ? { visualEn } : {}),
        timeOfDay,
      });
      continue;
    }

    if (tag === 'LOC_LINK') {
      // LOC_LINK|<variant_bg_id>|VARIANT_OF:<base_bg_id>  (or LOC_LINK|<variant_bg_id>|<base_bg_id>)
      const varId = normalizeId(parts[1] ?? '', '');
      const baseId = normalizeId((parts[2] ?? '').replace(/^VARIANT_OF:/i, ''), '');
      if (varId && baseId && varId !== baseId) {
        const bgTarget = backgrounds.find((b) => b.id === varId);
        if (bgTarget) bgTarget.variantOfBgId = baseId;
      }
      continue;
    }

    if (tag === 'ASSET_DECISION') {
      // ASSET_DECISION|<char_or_bg_id>|REUSE:<vaultAssetId> or CREATE_NEW|<reason>
      const id = normalizeId(parts[1] ?? '', '');
      const rawAct = (parts[2] ?? '').trim();
      const reason = (parts.slice(3).join(' ') || '').trim();
      if (id) {
        if (/^REUSE:/i.test(rawAct)) {
          const assetId = rawAct.slice(6).trim();
          assetDecisions.push({
            id,
            decision: assetId ? 'reuse' : 'create_new',
            assetId: assetId || undefined,
            reason: reason || (assetId ? `AI chọn tái dùng ${assetId}` : 'AI chọn tạo mới'),
          });
        } else {
          assetDecisions.push({
            id,
            decision: 'create_new',
            reason: reason || 'AI quyết định tạo hình mới phù hợp mô tả truyện',
          });
        }
      }
      continue;
    }

    if (tag === 'DELTA') {
      const op = (parts[1] ?? '').toUpperCase() as SeriesDeltaOp['op'];
      if (
        [
          'NEW_CHAR',
          'REALM_UP',
          'STATUS',
          'THREAD_ADD',
          'THREAD_CLOSE',
          'NEXT_HOOK',
          'EP_SUMMARY',
          'WORLD_SHIFT',
          'ITEM_ADD',
          'RELATION',
          'ARC_PROGRESS',
        ].includes(op)
      ) {
        deltas.push({ op, args: parts.slice(2) });
      }
      continue;
    }

    if (/^(S\d+|OUTRO)$/i.test(tag)) {
      const isOutroCta = tag === 'OUTRO';
      const bgId = normalizeId(parts[1] ?? backgrounds[0]?.id ?? 'main_stage', 'main_stage');
      const speakerId = normalizeId(parts[2] ?? 'narrator', 'narrator');
      const { emotion, bearFlip } = parseEmotion(parts[3]);
      const { action, vfx } = parseActionAndVfx(parts[4]);

      const hud: ShadiaoHudDirective[] = [];
      let crowd: ShadiaoCrowdMode = 'none';
      let targetId: string | undefined;
      let cameraOverride: ShadiaoCamera25D | undefined;
      const narrationPieces: string[] = [];

      for (let i = 5; i < parts.length; i++) {
        const seg = parts[i];
        if (!seg) continue;
        if (/^TARGET:/i.test(seg)) {
          const parsedTarget = normalizeId(seg.slice(7), '');
          if (parsedTarget) targetId = parsedTarget;
        } else if (/^CAM:/i.test(seg)) {
          const rawCam = normalizeId(seg.slice(4), '') as ShadiaoCamera25D;
          if (VALID_CAMERAS.has(rawCam)) cameraOverride = rawCam;
        } else if (/^HUD:/i.test(seg)) {
          const parsed = parseHudDirective(seg);
          if (parsed) hud.push(parsed);
        } else if (/^CROWD:/i.test(seg)) {
          crowd = parseCrowd(seg);
        } else {
          narrationPieces.push(seg);
        }
      }

      const narration = narrationPieces.join(' ').trim();
      if (!narration) continue;

      scenes.push({
        sceneTag: tag,
        bgId,
        speakerId,
        ...(targetId ? { targetId } : {}),
        emotion,
        bearFlip,
        action,
        vfx,
        hud,
        crowd,
        ...(cameraOverride ? { cameraOverride } : {}),
        narration,
        isOutroCta,
      });
    }
  }

  const hasWorldRules = Object.keys(worldRules).length > 0;
  return {
    title,
    genre,
    aspectRatio,
    faceStyle,
    targetDurationSec,
    ...(hasWorldRules ? { worldRules } : {}),
    characters,
    backgrounds,
    scenes,
    deltas,
    assetDecisions,
    rawDsl: cleaned,
  };
}

/**
 * 0-Token Local Text Distiller for Paste-Novel Mode.
 * Trims redundant prose while preserving quoted dialogue, named entities, and punchy beats
 * so LLM input tokens drop by 40-60% when adapting a 2,000-5,000 word chapter.
 */
export function distillNovelText(rawNovel: string, targetDurationSec = 60): {
  distilled: string;
  originalWords: number;
  distilledWords: number;
  savedPct: number;
} {
  const normalized = rawNovel.replace(/\r\n/g, '\n').trim();
  const originalWords = normalized.split(/\s+/).filter(Boolean).length;
  const maxBudgetWords = Math.max(180, Math.round(targetDurationSec * 5.2));

  if (originalWords <= maxBudgetWords) {
    return { distilled: normalized, originalWords, distilledWords: originalWords, savedPct: 0 };
  }

  const paragraphs = normalized
    .split(/\n+/)
    .map((p) => p.trim())
    .filter(Boolean);

  // Score paragraphs: prioritize dialogue ("..."), exclamation/question conflict, and combat keywords
  const scored = paragraphs.map((p, idx) => {
    const hasQuote = /["“”«»:]/.test(p);
    const hasConflict = /[!?]|kiếm|chưởng|trận|đánh|giết|súng|zombie|tang thi|hệ thống|đột phá|quỳ|phế vật|cảnh giới|bắn/i.test(
      p,
    );
    const isEdge = idx === 0 || idx === paragraphs.length - 1;
    const score = (hasQuote ? 3 : 0) + (hasConflict ? 2.5 : 0) + (isEdge ? 2 : 0) + Math.min(1, 40 / Math.max(10, p.length));
    return { idx, p, score, words: p.split(/\s+/).filter(Boolean).length };
  });

  scored.sort((a, b) => b.score - a.score);
  const picked: typeof scored = [];
  let accWords = 0;
  for (const item of scored) {
    if (accWords + item.words > maxBudgetWords && picked.length >= 4) continue;
    picked.push(item);
    accWords += item.words;
    if (accWords >= maxBudgetWords) break;
  }
  picked.sort((a, b) => a.idx - b.idx);
  const distilled = picked.map((x) => x.p).join('\n');
  const distilledWords = distilled.split(/\s+/).filter(Boolean).length;
  const savedPct = Math.max(0, Math.round(((originalWords - distilledWords) / Math.max(1, originalWords)) * 100));
  return { distilled, originalWords, distilledWords, savedPct };
}

/**
 * 0-Token Direct Dialogue Parser:
 * Converts ready-made scripts formatted as `Character: Line` directly into SHADIAO-DSL with ZERO LLM tokens!
 */
export function convertDialogueTextToDslZeroToken(opts: {
  title: string;
  genre: ShadiaoGenre;
  aspectRatio: ShadiaoAspectRatio;
  faceStyle: ShadiaoFaceStyle;
  targetDurationSec: number;
  text: string;
}): string {
  const lines = opts.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const charMap = new Map<string, { id: string; display: string }>();
  const parsedLines: Array<{ speakerId: string; text: string }> = [];

  for (const line of lines) {
    const m = line.match(/^([^:：]{1,28})\s*[:：]\s*(.+)$/);
    if (m) {
      const rawName = m[1].trim();
      const spoken = m[2].trim();
      const id =
        /^(narrator|dẫn chuyện|người kể|thuyết minh)$/i.test(rawName)
          ? 'narrator'
          : normalizeId(rawName, `char_${charMap.size + 1}`);
      if (id !== 'narrator' && !charMap.has(id)) {
        charMap.set(id, { id, display: rawName });
      }
      parsedLines.push({ speakerId: id, text: spoken });
    } else {
      parsedLines.push({ speakerId: 'narrator', text: line });
    }
  }

  const out: string[] = [
    `META|${opts.title}|${opts.genre}|${opts.aspectRatio}|${opts.faceStyle}|${opts.targetDurationSec}`,
  ];

  let cIdx = 0;
  for (const [, info] of charMap) {
    const isSys = /hệ thống|system/i.test(info.display);
    const isFemale = /nữ|muội|cô|em|loli|tiên nữ|chị/i.test(info.display);
    const isElder = /lão|trưởng lão|tông chủ|sư phụ/i.test(info.display);
    const role: ShadiaoVoiceRole = isSys
      ? 'system_robot'
      : isElder
        ? 'elder_reverb'
        : isFemale
          ? 'girl_cute'
          : cIdx === 0
            ? 'mc_witty'
            : 'villain_arrogant';
    const gender = isFemale ? 'female' : isSys ? 'neutral' : 'male';
    const age = isElder ? 'elder' : 'young';
    out.push(`CHAR|${info.id}|${gender}|${age}|${opts.genre}|Nhân vật ${info.display} thể loại ${opts.genre}|${role}||${info.display}`);
    cIdx++;
  }

  const defaultBgDesc =
    opts.genre === 'xianxia'
      ? 'Lôi đài tông môn cổ đại bậc thang đá'
      : opts.genre === 'zombie'
        ? 'Thành phố đổ nát mạt thế xe cộ hoang tàn'
        : opts.genre === 'xuanhuan'
          ? 'Đấu trường ma pháp huyền huyễn ánh sáng tím'
          : 'Văn phòng hiện đại cửa kính thành phố';
  out.push(`BG|main_stage|${opts.genre}|${defaultBgDesc}|day`);

  parsedLines.forEach((entry, idx) => {
    const t = entry.text.toLowerCase();
    let emotion = 'deadpan';
    let actVfx = 'idle';
    let extra = '';
    if (/đinh!|hệ thống|chúc mừng ký chủ/i.test(t)) {
      emotion = 'cool';
      actVfx = 'float_hover:system_ding';
      extra = `|HUD:SYS:${entry.text.slice(0, 48)}`;
    } else if (/trận|cổ giới|lĩnh vực/i.test(t)) {
      emotion = 'smug!';
      actVfx = 'cast:domain_dark+speedlines';
      extra = `|HUD:SKILL:${entry.text.slice(0, 26)}`;
    } else if (/kiếm|chém/i.test(t)) {
      emotion = 'angry';
      actVfx = 'slash:sword_qi+speedlines';
    } else if (/súng|bắn|nổ/i.test(t)) {
      emotion = 'angry';
      actVfx = 'shoot:gun_burst+speedlines';
    } else if (/lôi|sét|thiên kiếp/i.test(t)) {
      emotion = 'shock!';
      actVfx = 'cast:lightning_tribulation';
    } else if (/quỳ|phế vật|chết đi/i.test(t)) {
      emotion = 'smug!';
      actVfx = 'point_mock';
    } else if (/cái quỷ|không thể nào|sao có thể|\?!/i.test(t)) {
      emotion = 'shock!';
      actVfx = 'sweat_freeze:question_marks';
      extra = '|CROWD:gossip';
    }
    out.push(`S${idx + 1}|main_stage|${entry.speakerId}|${emotion}|${actVfx}${extra}|${entry.text}`);
  });

  return out.join('\n');
}
