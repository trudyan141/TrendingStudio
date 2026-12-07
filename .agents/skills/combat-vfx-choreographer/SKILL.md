---
name: combat-vfx-choreographer
description: Use this skill when choreographing 2D-in-2.5D Shadiao/Bear camera & VFX pacing (both Fantasy/Action combat AND Modern/Tech/Comedy reaction drama) compiled at 0 tokens by engines/shadiao-bear/vfx_combat.js.
---

# Scene Cinematography & VFX Choreographer Skill (Hoạt Hình Gấu / 沙雕动画)

> **Core Principle:** NEVER force magic circles or energy beams into a realistic/modern scene unless `# POWER_SYSTEM` explicitly justifies them! Match VFX and camera rhythm strictly to the episode's `# WORLD_SETTING` and `# VISUAL_ALLOW`.

---

## 1. Choose Choreography Mode Based on `# POWER_SYSTEM`

### Mode A — Realistic / Modern / Office / Tech / Sitcom Drama (`realistic_tech_ai`, `none_comedy`)
Create high tension and comedic punch **WITHOUT fantasy spells or energy beams**, using **Camera + Timing + Anime/Tech Reaction Overlays**:
1. **Pressure (`Setup`):** `dutch_tension` + `point_mock` / `cross_arms` + `anger_vein` (arrogant rival mocks or sets a trap).
2. **Clever Execution (`Reveal`):** `dolly_push` or `ots_back` (`back_talk`) + `float_hover:system_ding` + `speedlines` + `HUD:SYS:<real technical/business metric>`.
3. **Shock & Punchline (`Payoff`):** `crash_zoom_punch` or `whip_pan` + `sweat_freeze:impact_bw` (2-frame B&W shock freeze!) + `sweat_drop` / `question_marks` / `crow_flyby` + `CROWD:gossip` or `CROWD:cheer`.
- **Forbidden in Mode A (unless `hybrid` story justifies it):** `magic_array`, `energy_clash`, `sword_qi`, `ten_thousand_swords`, `domain_dark`, `lightning_tribulation`, `aura_dark`, `zombie_slash`, `acid_cloud`, `HUD:REALM`, `HUD:SKILL`.

### Mode B — Fantasy / Cultivation / Apocalypse / Hybrid Combat (`cultivation_qi`, `xuanhuan`, `zombie_survival`, `hybrid:...`)
Execute the **3-Phase Combat Rhythm** (only when an actual fight or supernatural showdown happens):
1. **Phase 1 — Provoke & Charge (`Setup`):** Rival mocks (`point_mock`) or fighter gathers aura (`charge:aura_gold` / `charge:aura_dark`), camera `crash_zoom` / `low_angle_hero`.
2. **Phase 2 — Release & Hit-Stop Impact (`Climax`):** Trigger genre-matched signature VFX (`cast:domain_dark`, `slash:sword_qi`, `cast:ten_thousand_swords`, `beam:energy_clash`, `shoot:gun_burst`, `claw:zombie_slash`). Compiler injects 2-frame B&W Impact Flash + 0.08s Hit-Stop + Impact Shake + SFX.
3. **Phase 3 — Knockback & Witness Shock (`Payoff`):** Target flies back (`hit:knockback` or `kneel`) with `comic_burst`, while witnesses react (`CROWD:gossip` in arenas, NEVER in zombie hordes).

---

## 2. Canonical Action & VFX Dictionary

### A. Character Actions (`action`)
- **Drama / Comedy / Tech / Everyday:** `idle`, `walk`, `run_dash`, `cross_arms`, `point_mock`, `kneel`, `sweat_freeze`, `back_talk` *(over-the-shoulder reveal)*, `float_hover` *(AI hologram / immortal)*, `drink_tea`, `hit` *(slap/knockback)*.
- **Combat / Supernatural / Tactical:** `charge`, `slash`, `cast`, `beam`, `shoot`, `claw`, `dodge_blink` *(afterimage dash)*, `breakthrough` *(cultivation/level-up burst)*.

### B. VFX Codes (`vfx` — Combine at most 2 per scene!)
- **Anime Comedy & Tech Overlays (Safe in ALL Worlds):**
  - `system_ding` — Glowing cyan sci-fi/terminal frame flash (AI/System/notifications).
  - `speedlines` — Radial anime action/focus lines around screen perimeter.
  - `impact_bw` — 2-frame B&W manga shock/impact flash + Hit-Stop freeze.
  - `comic_burst` — Comic shockwave pop spikes (slap, shock, physical gag).
  - `sweat_drop` — Oversized anime sweat drop sliding down temple.
  - `question_marks` — Floating `? ? ?` above stunned/confused character.
  - `anger_vein` — Throbbing red anime anger cross-vein on forehead.
  - `crow_flyby` — Deadpan black crow flying across during awkward silence.
- **Modern / Tactical / Apocalypse (`zombie`, `modern_firearms`, or `hybrid`):**
  - `gun_burst`, `sniper_lock`, `explosion`, `weapon_summon`, `zombie_slash`, `acid_cloud`.
- **Cultivation / Magic (`xianxia`, `xuanhuan`, or `hybrid`):**
  - `sword_qi`, `ten_thousand_swords`, `domain_dark`, `magic_array`, `energy_clash`, `lightning_tribulation`, `aura_gold`, `aura_dark`, `afterimage`.

---

## 3. Anti-Clutter & Framing Rules
- Never stack more than **2 VFX** on the same scene; keep faces unobstructed until the shock/impact beat.
- Never repeat the exact same `CAM:` angle in two consecutive dramatic turns; use `ots_back`, `dutch_tension`, `dolly_push`, `whip_pan`, `crash_zoom_punch` to keep non-combat scenes cinematic.
- On `9:16` vertical framing, keep duelists within `|x| <= 1.85`; on `16:9`, spread to `x = -2.4` and `x = +2.4`.
