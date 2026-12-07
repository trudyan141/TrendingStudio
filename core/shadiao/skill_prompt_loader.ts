import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ShadiaoGenre } from './types.js';

const ROOT = resolve('.');
const WEBNOVEL_SKILL_PATH = resolve(ROOT, '.agents/skills/webnovel-storyteller/SKILL.md');
const COMBAT_VFX_SKILL_PATH = resolve(ROOT, '.agents/skills/combat-vfx-choreographer/SKILL.md');

interface CachedSkillExcerpts {
  webnovelRaw: string;
  combatRaw: string;
}

let cachedSkills: CachedSkillExcerpts | null = null;

function readSkillFile(absPath: string): string {
  try {
    if (!existsSync(absPath)) return '';
    return readFileSync(absPath, 'utf8')
      .replace(/^---[\s\S]*?---\s*/m, '')
      .trim();
  } catch {
    return '';
  }
}

function loadSkillsRaw(): CachedSkillExcerpts {
  if (cachedSkills) return cachedSkills;
  cachedSkills = {
    webnovelRaw: readSkillFile(WEBNOVEL_SKILL_PATH),
    combatRaw: readSkillFile(COMBAT_VFX_SKILL_PATH),
  };
  return cachedSkills;
}

function extractSection(md: string, headingRegex: RegExp, maxChars = 1500): string {
  if (!md) return '';
  const m = md.match(headingRegex);
  if (!m || m.index === undefined) return '';
  const start = m.index;
  const rest = md.slice(start + m[0].length);
  const nextHeading = rest.search(/\n##\s+/);
  const body = (nextHeading >= 0 ? md.slice(start, start + m[0].length + nextHeading) : md.slice(start)).trim();
  return body.length > maxChars ? `${body.slice(0, maxChars).trim()}…` : body;
}

/**
 * Returns categorized SHADIAO-DSL Actions/VFX/HUD guidance so prompts NEVER push
 * cultivation spells into realistic modern plots, while still supporting deliberate
 * cross-genre or map-shift stories declared in `# WORLD_SETTING` / `# POWER_SYSTEM`.
 */
export function buildStoryDrivenTokenPalette(genreHint?: string): string[] {
  const norm = typeof genreHint === 'string' ? genreHint.trim().toLowerCase() : '';
  const isPureHint = norm === 'modern' || norm === 'zombie' || norm === 'xuanhuan' || norm === 'xianxia';
  return [
    `• Actions (Drama/Comedy/Tech): idle, walk, run_dash, cross_arms, point_mock, kneel, sweat_freeze, back_talk, float_hover (AI/Hologram/Immortal), drink_tea, hit`,
    `• Actions (Combat/Supernatural — ONLY if justified by story plot): charge, slash, cast, beam, shoot, claw, dodge_blink, breakthrough`,
    `• VFX (Universal Anime/Tech/Comedy — safe in ALL stories): system_ding, speedlines, impact_bw, comic_burst, sweat_drop, question_marks, anger_vein, crow_flyby`,
    `• VFX (Firearms/Tactical/Apocalypse — ONLY if plot involves guns/monsters/survival): gun_burst, sniper_lock, explosion, weapon_summon, zombie_slash, acid_cloud`,
    `• VFX (Cultivation/Magic — ONLY if plot involves cultivation/magic/cross-genre powers, NEVER in pure realistic modern!): sword_qi, ten_thousand_swords, domain_dark, magic_array, energy_clash, lightning_tribulation, aura_gold, aura_dark, afterimage`,
    `• CAM (vary every 1–2 cuts): establishing_wide | medium_two_shot | dolly_push | low_angle_hero | dutch_tension | high_overwatch | crash_zoom_punch | whip_pan | ots_back | impact_shake`,
    `• HUD (proper Vietnamese diacritics, <=6 words): HUD:SYS:<text> | HUD:NAME:<name> | HUD:PIP:<charId> (use HUD:REALM / HUD:SKILL ONLY when story has cultivation/magic/combat skills!)`,
    isPureHint
      ? `• Content-First Rule (hint="${norm}"): Let the ACTUAL Topic/Series plot govern setting, outfits, props & VFX. Cross-genre/map-shifts (e.g. guns in xianxia, cultivator returning to modern city) are ALLOWED ONLY when explicitly declared in # WORLD_SETTING & # POWER_SYSTEM!`
      : `• Content-First Rule (AUTO): Derive META genre, CHAR outfits, BG era, and VFX 100% from Topic/Series plot. Declare # WORLD_SETTING, # POWER_SYSTEM, # VISUAL_ALLOW, # VISUAL_BAN, and # STORY_SPINE before META|.`,
  ];
}

/**
 * Single Source of Truth Skill Loader for `shadiao-bear`.
 * Reads `.agents/skills/webnovel-storyteller/SKILL.md` and
 * `.agents/skills/combat-vfx-choreographer/SKILL.md` so Antigravity and Gemini Web
 * share identical story-driven world rules, Chinese webnovel craft, and cinematography.
 */
export function buildShadiaoSkillPromptBlock(genre?: ShadiaoGenre | string): string {
  const { webnovelRaw, combatRaw } = loadSkillsRaw();
  const blocks: string[] = [];

  const worldContract = extractSection(webnovelRaw, /##\s*1\.\s*Story-Driven World Contract[^\n]*/i, 1400);
  const craftRules = extractSection(webnovelRaw, /##\s*2\.\s*Chinese Webnovel Craft[^\n]*/i, 1900);
  if (worldContract) blocks.push(worldContract);
  if (craftRules) blocks.push(craftRules);

  const cineModes = extractSection(combatRaw, /##\s*1\.\s*Choose Choreography Mode[^\n]*/i, 1600);
  const antiClutter = extractSection(combatRaw, /##\s*3\.\s*Anti-Clutter[^\n]*/i, 600);
  if (cineModes) blocks.push(cineModes);
  if (antiClutter) blocks.push(antiClutter);

  const normGenre = typeof genre === 'string' && genre.trim() ? genre.trim().toLowerCase() : 'auto';
  const genreGuidance =
    normGenre === 'auto'
      ? 'CONTENT-DRIVEN MODE (AUTO): Decide META genre (`modern | zombie | xuanhuan | xianxia`) and visual rules strictly from the actual story/series plot. If a Series shifts maps/worlds (e.g. Earth -> Cultivation Planet), emit `DELTA|WORLD_SHIFT|<new_map>|<new_power_system>|<reason>`.'
      : `CONTENT-DRIVEN MODE (Starting Hint: ${normGenre}): Respect the story plot above rigid labels — keep visuals 100% coherent with # WORLD_SETTING & # POWER_SYSTEM, and ONLY introduce cross-genre props/VFX when the plot explicitly introduces them (e.g. guns carried into cultivation, cultivator returning to modern city).`;

  blocks.push(
    [
      '## Mandatory Stage, Continuity & Anti-AI-Voice Rules',
      `- ${genreGuidance}`,
      '- Write `# WORLD_SETTING`, `# POWER_SYSTEM`, `# VISUAL_ALLOW`, `# VISUAL_BAN`, and `# STORY_SPINE` header comments BEFORE `META|`.',
      '- Spoken Vietnamese MUST follow Anti-AI-Voice (`去AI味`): natural short spoken lines, direct causal link between scene N and N+1, distinct voice per character, 3rd-party shock/verification (`红花需绿叶配`).',
      '- ALWAYS append `|EN:<pure English visual description>` at the end of EVERY `CHAR|` and `BG|` line (matching exact era/world in # WORLD_SETTING, ZERO Vietnamese words).',
      '- Whenever >= 3 characters exist and a scene targets someone (`slash`, `shoot`, `cast`, `beam`, `claw`, `point_mock`), include `|TARGET:<defender_char_id>|`.',
      '- Keep HUD text in proper Vietnamese with diacritics and <= 6 words.',
    ].join('\n'),
  );

  return blocks.filter(Boolean).join('\n\n');
}
