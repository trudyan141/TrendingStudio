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

function extractSection(md: string, headingRegex: RegExp, maxChars = 1400): string {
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
 * Single Source of Truth Skill Loader for `shadiao-bear`.
 * Reads real `.agents/skills/webnovel-storyteller/SKILL.md` and
 * `.agents/skills/combat-vfx-choreographer/SKILL.md` so BOTH Antigravity (Hybrid)
 * and Gemini Web 100% follow identical writing, combat, and visual-prompt rules.
 */
export function buildShadiaoSkillPromptBlock(genre?: ShadiaoGenre | string): string {
  const { webnovelRaw, combatRaw } = loadSkillsRaw();
  const blocks: string[] = [];

  const storyRules = extractSection(webnovelRaw, /##\s*1\.\s*4-Genre[^\n]*/i, 1200);
  const antiSlop = extractSection(webnovelRaw, /##\s*3\.\s*Anti-Slop[^\n]*/i, 900);
  if (storyRules) blocks.push(storyRules);
  if (antiSlop) blocks.push(antiSlop);

  const combatRules = extractSection(combatRaw, /##\s*1\.\s*3-Beat[^\n]*/i, 1000);
  const antiClutter = extractSection(combatRaw, /##\s*3\.\s*Anti-Clutter[^\n]*/i, 700);
  if (combatRules) blocks.push(combatRules);
  if (antiClutter) blocks.push(antiClutter);

  const genreHint =
    genre === 'zombie'
      ? 'GENRE LOCK (zombie): Post-apocalyptic tactical weapons (rifles, Gatling, grenades, crowbars, mutated claws), bunkers/ruined highways — NEVER swords, cultivator robes, or Xianxia terminology.'
      : genre === 'modern'
        ? 'GENRE LOCK (modern): Modern city/office/street outfits, comedy reactions, phones/contracts — NEVER cultivation robes or swords.'
        : genre === 'xuanhuan'
          ? 'GENRE LOCK (xuanhuan): Fantasy battle armor, magic arrays, elemental beams, monsters/beasts.'
          : 'GENRE LOCK (xianxia): Hanfu cultivation robes, spirit swords, sect arenas, ancient realms & tribulation lightning.';

  blocks.push(
    [
      '## Mandatory Stage & Asset Precision Rules (v2.3)',
      `- ${genreHint}`,
      '- ALWAYS append `|EN:<pure English visual description>` at the end of EVERY `CHAR|` and `BG|` line (hair, outfit, gear/weapon, mood in 100% clean English, ZERO Vietnamese words) so Gemini Web paints accurate genre-matched sprites.',
      '- Whenever an episode has >= 3 characters and a scene has an attack (`slash`, `shoot`, `cast`, `beam`, `claw`, `point_mock`), ALWAYS include `TARGET:<defender_char_id>` so the attacker strikes the exact intended opponent!',
      '- Use `back_talk` for at least 1–2 dramatic over-the-shoulder reveal or taunt moments.',
      '- Keep HUD text in proper Vietnamese with diacritics and <= 6 words.',
    ].join('\n'),
  );

  return blocks.filter(Boolean).join('\n\n');
}
