import type { CompiledShadiaoScript } from './local_director.js';
import type { SeriesBible, ShadiaoGenre, ShadiaoWorldRules } from './types.js';

export interface ConsistencyIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  sceneId?: number;
}

const CULTIVATION_VFX = new Set([
  'sword_qi',
  'ten_thousand_swords',
  'domain_dark',
  'magic_array',
  'energy_clash',
  'lightning_tribulation',
  'aura_dark',
]);
const FIREARM_ZOMBIE_VFX = new Set(['gun_burst', 'sniper_lock', 'zombie_slash', 'acid_cloud']);

const CULTIVATION_RE =
  /tu\s*tiên|tu\s*vi|linh\s*khí|tông\s*môn|đan\s*điền|kiếm\s*khí|trúc\s*cơ|cảnh\s*giới|tiên\s*giới|kim\s*đan|nguyên\s*anh|độ\s*kiếp|pháp\s*bảo|pháp\s*thuật|ma\s*pháp|dị\s*năng|chưởng\s*lực|trận\s*pháp|cultivat|immortal|sect\b|spiritual\s*power|magic\s*(?:spell|array|circle|power|aura)/i;
const FIREARM_RE =
  /súng|đại\s*liên|gatling|bắn\s*tỉa|sniper|đạn\s*dược|tang\s*thi|zombie|tận\s*thế|rifle|shotgun|gun|firearm|bullet/i;
const APOCALYPSE_RE =
  /tận\s*thế|băng\s*hà|zombie|tang\s*thi|sinh\s*tồn|tủ\s*đông|kho\s*lạnh|trú\s*ẩn|apocalypse|ice\s*age|blizzard|freezer|shelter|survivor|outbreak/i;
const MODERN_RE =
  /chung\s*cư|căn\s*hộ|siêu\s*thị|văn\s*phòng|công\s*ty|chủ\s*tịch|tổng\s*tài|nhân\s*viên|điện\s*thoại|xe\s*hơi|trường\s*học|thập\s*niên|năm\s*(?:80|90)|19(?:8|9)\d|lập\s*trình|khởi\s*nghiệp|claudecode|apartment|office|supermarket|modern|elevator|ceo|90s/i;

export function inferGenreFromTopicText(text: string): ShadiaoGenre | null {
  if (CULTIVATION_RE.test(text)) return null;
  if (APOCALYPSE_RE.test(text)) return 'zombie';
  if (MODERN_RE.test(text)) return 'modern';
  return null;
}

function parseWorldHeaderComments(dslText: string): ShadiaoWorldRules {
  const rules: ShadiaoWorldRules = {};
  for (const raw of dslText.split(/\r?\n/)) {
    const t = raw.trim();
    if (!t.startsWith('#')) continue;
    const m = t.match(/^#\s*(WORLD_SETTING|POWER_SYSTEM|VISUAL_ALLOW|VISUAL_BAN|STORY_SPINE)\s*:\s*(.+)$/i);
    if (!m) continue;
    const key = m[1].toUpperCase();
    const val = m[2].trim();
    if (key === 'WORLD_SETTING') rules.worldSetting = val;
    else if (key === 'POWER_SYSTEM') rules.powerSystem = val;
    else if (key === 'STORY_SPINE') rules.storySpine = val;
    else if (key === 'VISUAL_ALLOW') rules.visualAllow = val.split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
    else if (key === 'VISUAL_BAN') rules.visualBan = val.split(/[,\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  }
  return rules;
}

/**
 * Computes which VFX codes are illogical for THIS specific story based on its
 * `WORLD_RULES` (`# POWER_SYSTEM`, `# VISUAL_ALLOW`, `# VISUAL_BAN`), `genre`, and actual narrative text.
 * Supports deliberate cross-genre / map-shift arcs without rigid genre locks!
 */
export function resolveDisallowedVfxForStory(opts: {
  genre: ShadiaoGenre;
  worldRules?: ShadiaoWorldRules;
  storyText: string;
}): Set<string> {
  const { genre, worldRules, storyText } = opts;
  const allow = new Set((worldRules?.visualAllow ?? []).map((s) => s.toLowerCase()));
  const ban = new Set((worldRules?.visualBan ?? []).map((s) => s.toLowerCase()));
  const power = (worldRules?.powerSystem ?? '').toLowerCase();
  const setting = (worldRules?.worldSetting ?? '').toLowerCase();
  const isExplicitHybrid = /hybrid|cross|world_shift/i.test(`${power} ${setting}`);
  const hasCultivationJustification =
    genre === 'xianxia' ||
    genre === 'xuanhuan' ||
    /cultivat|magic|xianxia|xuanhuan|qi|supernatural/i.test(power) ||
    CULTIVATION_RE.test(`${setting}\n${storyText}`);
  const hasFirearmJustification =
    genre === 'zombie' ||
    /firearm|gun|zombie|military|tactical/i.test(power) ||
    FIREARM_RE.test(`${setting}\n${storyText}`);
  const isHybrid = isExplicitHybrid || (hasCultivationJustification && hasFirearmJustification);

  const disallowed = new Set<string>(ban);

  // Realistic modern/tech plots without cultivation justification must not hallucinate spells/beams
  if ((genre === 'modern' || /realistic_tech|none_comedy/i.test(power)) && !hasCultivationJustification && !isHybrid) {
    for (const v of CULTIVATION_VFX) {
      if (!allow.has(v)) disallowed.add(v);
    }
    if (/realistic_tech|none_comedy/i.test(power) && !allow.has('aura_gold')) {
      disallowed.add('aura_gold');
    }
    for (const v of ['zombie_slash', 'acid_cloud']) {
      if (!allow.has(v) && !hasFirearmJustification) disallowed.add(v);
    }
  }

  if (genre === 'zombie' && !hasCultivationJustification && !isHybrid) {
    for (const v of [...CULTIVATION_VFX, 'aura_gold']) {
      if (!allow.has(v)) disallowed.add(v);
    }
  }

  if (genre === 'xianxia' && !hasFirearmJustification && !isHybrid) {
    for (const v of FIREARM_ZOMBIE_VFX) {
      if (!allow.has(v)) disallowed.add(v);
    }
  }

  // Explicit VISUAL_ALLOW always overrides default bans
  for (const okCode of allow) disallowed.delete(okCode);
  return disallowed;
}

function remapDisallowedVfx(vfxCode: string, powerSystem = ''): string | null {
  if (vfxCode === 'magic_array') return /tech|ai|system/i.test(powerSystem) ? 'system_ding' : 'speedlines';
  if (vfxCode === 'energy_clash' || vfxCode === 'sword_qi' || vfxCode === 'ten_thousand_swords' || vfxCode === 'domain_dark') {
    return 'comic_burst';
  }
  if (vfxCode === 'lightning_tribulation' || vfxCode === 'aura_dark' || vfxCode === 'aura_gold') return 'speedlines';
  if (vfxCode === 'zombie_slash' || vfxCode === 'acid_cloud' || vfxCode === 'gun_burst' || vfxCode === 'sniper_lock') {
    return 'impact_bw';
  }
  return null;
}

/**
 * 0-Token Pre-Paint Semantic Auto-Repair on raw `story.dsl`:
 *  1) Fixes accidental `xuanhuan`/`xianxia` META when story is realistic modern/zombie without WORLD_SHIFT/cultivation
 *  2) Remaps out-of-context VFX & combat actions that violate the story's own `WORLD_RULES`
 *  3) Auto-fills missing `TARGET:<char_id>` when >=3 chars exist and dialogue names a character
 *  4) Auto-fills missing `EN:` prompt fallback on `CHAR|` or `BG|` lines
 *  5) Strips `CROWD:gossip` on `zombie` genre
 */
export function autoRepairShadiaoDslText(
  dslText: string,
  topicHint?: string,
  forcedGenre?: ShadiaoGenre,
): { repairedText: string; fixes: string[] } {
  const fixes: string[] = [];
  const lines = dslText.replace(/\r\n/g, '\n').split('\n');
  const worldRules = parseWorldHeaderComments(dslText);
  const declaredChars: Array<{ id: string; name: string }> = [];

  let metaGenre: string = '';
  let hasWorldShift = false;
  const narrativeChunks: string[] = [];
  for (const raw of lines) {
    const t = raw.trim();
    if (!t || t.startsWith('#')) continue;
    const cols = t.split('|').map((c) => c.trim());
    if (cols[0] === 'META' && cols[2]) {
      metaGenre = cols[2].toLowerCase();
    } else if (cols[0] === 'DELTA' && cols[1]?.toUpperCase() === 'WORLD_SHIFT') {
      hasWorldShift = true;
    } else if (cols[0] === 'CHAR' && cols[1]) {
      const enIdx = cols.findIndex((c, idx) => idx >= 5 && /^EN:/i.test(c));
      const beforeEn = enIdx >= 0 ? cols.slice(0, enIdx) : cols;
      const lastCol = beforeEn[beforeEn.length - 1] ?? cols[1];
      const name =
        lastCol &&
        !/^(full_chibi|hybrid_flip|full_bear|stickman|mc_witty|villain_arrogant|elder_reverb|system_robot|girl_cute|crowd_gossip)$/i.test(
          lastCol,
        )
          ? lastCol
          : cols[1];
      declaredChars.push({ id: cols[1], name });
    } else if (/^(S\d+|OUTRO)$/i.test(cols[0])) {
      narrativeChunks.push(cols[cols.length - 1] ?? '');
    }
  }

  const combinedContext = `${topicHint ?? ''}\n${worldRules.worldSetting ?? ''}\n${narrativeChunks.join('\n')}`;
  const inferred = inferGenreFromTopicText(combinedContext);
  let targetGenre: ShadiaoGenre | null = forcedGenre ?? null;
  const isHybridPower = /hybrid|cultivat|xianxia|xuanhuan/i.test(worldRules.powerSystem ?? '');
  if (!targetGenre && !hasWorldShift && !isHybridPower && (metaGenre === 'xuanhuan' || metaGenre === 'xianxia') && inferred) {
    targetGenre = inferred;
    fixes.push(`AUTO_FIX_GENRE: "${metaGenre}" -> "${targetGenre}" (nội dung thuộc bối cảnh ${targetGenre}, không có yếu tố tu tiên)`);
  } else if (forcedGenre && metaGenre && metaGenre !== forcedGenre) {
    fixes.push(`AUTO_FIX_GENRE: "${metaGenre}" -> "${forcedGenre}" (khóa theo thể loại đã chọn)`);
  }

  const finalGenre = ((targetGenre ?? metaGenre) || 'modern') as ShadiaoGenre;
  const disallowedVfx = resolveDisallowedVfxForStory({
    genre: finalGenre,
    worldRules,
    storyText: combinedContext,
  });
  const isPureRealisticModern =
    finalGenre === 'modern' &&
    !/hybrid|cultivat|magic/i.test(worldRules.powerSystem ?? '') &&
    !CULTIVATION_RE.test(combinedContext);

  let changed = false;

  const outLines = lines.map((raw) => {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('#')) return raw;
    const cols = trimmed.split('|').map((c) => c.trim());
    const tag = cols[0];

    if (tag === 'META' && targetGenre && cols[2] !== targetGenre) {
      cols[2] = targetGenre;
      changed = true;
      return cols.join('|');
    }

    if (tag === 'CHAR') {
      if (targetGenre && cols[4] && ['xianxia', 'xuanhuan', 'zombie', 'modern'].includes(cols[4]) && cols[4] !== targetGenre) {
        cols[4] = targetGenre;
        changed = true;
      }
      if (!cols.some((c) => /^EN:/i.test(c))) {
        const gender = cols[2] || 'person';
        const age = cols[3] || 'young';
        const gLabel = cols[4] || finalGenre;
        const fallbackEn = `EN:2D shadiao comic ${age} ${gender} character in ${gLabel} outfit, clean bold black outlines, white skin, expressive face`;
        cols.push(fallbackEn);
        fixes.push(`AUTO_FIX_EN: Thêm mô tả EN mặc định cho CHAR "${cols[1]}"`);
        changed = true;
      }
      return cols.join('|');
    }

    if (tag === 'BG') {
      if (targetGenre && cols[2] && ['xianxia', 'xuanhuan', 'zombie', 'modern'].includes(cols[2]) && cols[2] !== targetGenre) {
        cols[2] = targetGenre;
        changed = true;
      }
      if (!cols.some((c) => /^EN:/i.test(c))) {
        const tod = cols.find((c) => /^(day|dusk|night|storm)$/i.test(c)) || 'day';
        const gLabel = cols[2] || finalGenre;
        cols.push(
          `EN:2D anime painted ${gLabel} interior/street background at ${tod}, clean flat comic shading, no people, empty center floor`,
        );
        fixes.push(`AUTO_FIX_EN: Thêm mô tả EN mặc định cho BG "${cols[1]}"`);
        changed = true;
      }
      return cols.join('|');
    }

    if (/^(S\d+|HOOK|CLIMAX|TWIST|OUTRO)$/i.test(tag)) {
      let lineCols = [...cols];

      // Remap out-of-context VFX & actions when they violate this story's own WORLD_RULES
      if (lineCols[4] && disallowedVfx.size > 0) {
        const [actRaw, vfxRaw] = lineCols[4].split(':');
        let act = (actRaw || 'idle').trim().toLowerCase();
        if (isPureRealisticModern && ['charge', 'cast', 'beam', 'breakthrough'].includes(act)) {
          const prevAct = act;
          act = act === 'cast' || act === 'beam' ? 'point_mock' : 'idle';
          fixes.push(`AUTO_FIX_CONTEXT_ACTION: Cảnh "${tag}" đổi action "${prevAct}" -> "${act}" cho hợp bối cảnh hiện đại`);
          changed = true;
        }
        if (vfxRaw) {
          const nextVfx: string[] = [];
          for (const token of vfxRaw.split(/[+,]/)) {
            const code = token.trim().toLowerCase();
            if (!code) continue;
            if (disallowedVfx.has(code)) {
              const replacement = remapDisallowedVfx(code, worldRules.powerSystem);
              if (replacement && !nextVfx.includes(replacement)) nextVfx.push(replacement);
              fixes.push(
                `AUTO_FIX_CONTEXT_VFX: Cảnh "${tag}" gỡ VFX "${code}"${replacement ? ` -> "${replacement}"` : ''} (không khớp cốt truyện)`,
              );
              changed = true;
            } else if (!nextVfx.includes(code)) {
              nextVfx.push(code);
            }
          }
          lineCols[4] = nextVfx.length > 0 ? `${act}:${nextVfx.slice(0, 2).join('+')}` : act;
        } else {
          lineCols[4] = act;
        }
      }

      if (isPureRealisticModern) {
        lineCols = lineCols.map((c) => {
          if (/^HUD:REALM:/i.test(c)) {
            fixes.push(`AUTO_FIX_HUD: Cảnh "${tag}" đổi HUD:REALM -> HUD:NAME cho hợp phim hiện đại`);
            changed = true;
            return c.replace(/^HUD:REALM:/i, 'HUD:NAME:');
          }
          if (/^HUD:SKILL:/i.test(c)) {
            fixes.push(`AUTO_FIX_HUD: Cảnh "${tag}" đổi HUD:SKILL -> HUD:SYS cho hợp phim hiện đại`);
            changed = true;
            return c.replace(/^HUD:SKILL:/i, 'HUD:SYS:');
          }
          return c;
        });
      }

      if (finalGenre === 'zombie' && lineCols.some((c) => /^CROWD:gossip/i.test(c))) {
        lineCols = lineCols.filter((c) => !/^CROWD:gossip/i.test(c));
        fixes.push(`AUTO_FIX_CROWD: Gỡ CROWD:gossip trong cảnh zombie "${tag}"`);
        changed = true;
      }
      if (declaredChars.length >= 3 && !lineCols.some((c) => /^TARGET:/i.test(c)) && lineCols.length >= 6) {
        const speaker = lineCols[2] || 'narrator';
        const narration = lineCols[lineCols.length - 1] || '';
        const lowerNarr = narration.toLowerCase();
        const mentioned = declaredChars.find(
          (ch) =>
            ch.id !== speaker &&
            (new RegExp(`\\b${ch.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(narration) ||
              (ch.name && ch.name.length >= 2 && lowerNarr.includes(ch.name.toLowerCase()))),
        );
        if (mentioned) {
          lineCols.splice(lineCols.length - 1, 0, `TARGET:${mentioned.id}`);
          fixes.push(`AUTO_FIX_TARGET: Cảnh "${tag}" tự gắn TARGET:${mentioned.id}`);
          changed = true;
        }
      }
      return lineCols.join('|');
    }

    return raw;
  });

  return {
    repairedText: changed ? outLines.join('\n') : dslText,
    fixes,
  };
}

/**
 * 0-Token Consistency Linter:
 * Checks compiled script.json against its own WORLD_RULES and SERIES_BIBLE.json before rendering:
 *  - Dead character revival detection (unless flashback)
 *  - Story-vs-VFX mismatch detection (respecting deliberate cross-genre / WORLD_SHIFT stories!)
 *  - Missing speaker/background bindings & EN prompts
 *  - Word count / duration pacing sanity
 */
export function lintShadiaoScript(
  script: CompiledShadiaoScript,
  bible?: SeriesBible | null,
): { ok: boolean; issues: ConsistencyIssue[] } {
  const issues: ConsistencyIssue[] = [];
  const genre = script.shadiao.genre;

  if (!script.scenes.length) {
    issues.push({ severity: 'error', code: 'EMPTY_SCENES', message: 'Kịch bản chưa có cảnh nào.' });
    return { ok: false, issues };
  }

  // 1. Check dead character revival against Series Bible
  if (bible) {
    for (const s of script.scenes) {
      const isFlashback = /hồi ức|quá khứ|trước kia|flashback/i.test(s.narration);
      if (isFlashback) continue;
      for (const a of s.shadiaoShot?.actors ?? []) {
        const entry = bible.castRegistry[a.id];
        if (entry?.status === 'dead') {
          issues.push({
            severity: 'error',
            code: 'DEAD_CHARACTER_REVIVED',
            sceneId: s.id,
            message: `Cảnh ${s.id}: Nhân vật "${entry.name}" (${a.id}) đã chết ở tập trước nhưng xuất hiện lại (không phải hồi ức).`,
          });
        }
      }
    }
  }

  const allStoryText = [
    script.title,
    ...script.scenes.map((s) => s.narration),
    ...Object.values(script.shadiao.backgrounds).map((b) => `${b.description} ${b.visualEn ?? ''}`),
  ].join('\n');

  // 2. Check missing character / background references + story-driven disallowed VFX
  const disallowed = resolveDisallowedVfxForStory({
    genre,
    worldRules: script.shadiao.worldRules,
    storyText: allStoryText,
  });

  for (const s of script.scenes) {
    if (s.speaker !== 'narrator' && !script.shadiao.characters[s.speaker]) {
      issues.push({
        severity: 'error',
        code: 'UNKNOWN_SPEAKER',
        sceneId: s.id,
        message: `Cảnh ${s.id}: Speaker "${s.speaker}" chưa được khai báo trong danh sách nhân vật.`,
      });
    }
    if (s.shadiaoShot?.bgId && !script.shadiao.backgrounds[s.shadiaoShot.bgId]) {
      issues.push({
        severity: 'error',
        code: 'UNKNOWN_BG',
        sceneId: s.id,
        message: `Cảnh ${s.id}: Bối cảnh "${s.shadiaoShot.bgId}" chưa được khai báo.`,
      });
    }
    for (const v of s.shadiaoShot?.vfx ?? []) {
      if (disallowed.has(v)) {
        issues.push({
          severity: 'error',
          code: 'STORY_VFX_MISMATCH',
          sceneId: s.id,
          message: `Cảnh ${s.id}: VFX "${v}" không khớp bối cảnh/luật thế giới của câu chuyện (chỉ dùng nếu cốt truyện có giải thích cross-genre rõ ràng).`,
        });
      }
    }
  }

  // 2.5 Check missing English visual prompts
  for (const [cid, ch] of Object.entries(script.shadiao.characters)) {
    if (!ch.visualEn || !ch.visualEn.trim()) {
      issues.push({
        severity: 'warning',
        code: 'MISSING_EN_CHAR',
        message: `Nhân vật "${cid}" thiếu mô tả EN: (có nguy cơ AI vẽ sai).`,
      });
    }
  }
  for (const [bid, bg] of Object.entries(script.shadiao.backgrounds)) {
    if (!bg.visualEn || !bg.visualEn.trim()) {
      issues.push({
        severity: 'warning',
        code: 'MISSING_EN_BG',
        message: `Bối cảnh "${bid}" thiếu mô tả EN: (có nguy cơ AI vẽ sai).`,
      });
    }
  }

  // 3. Check total spoken words vs target duration
  const totalWords = script.scenes.reduce((acc, s) => acc + s.narration.trim().split(/\s+/).filter(Boolean).length, 0);
  const estSec = totalWords / (script.ttsEngine === 'vieneu' ? 3.35 : 4.1);
  if (estSec > script.maxDurationSec * 1.15) {
    issues.push({
      severity: 'warning',
      code: 'DURATION_OVER_BUDGET',
      message: `Ước lượng thời lượng ~${estSec.toFixed(1)}s (${totalWords} từ) vượt mục tiêu ${script.targetDurationSec}s.`,
    });
  }

  return { ok: !issues.some((i) => i.severity === 'error'), issues };
}
