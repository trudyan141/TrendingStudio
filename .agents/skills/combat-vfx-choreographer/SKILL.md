---
name: combat-vfx-choreographer
description: Use this skill when choreographing 2D-in-2.5D Shadiao/Bear anime combat scenes (sword qi, magic arrays, energy beams, lightning tribulation, gunfire, zombie attacks, hit-stop, impact frames, speedlines) using ultra-compact VFX codes compiled at 0 tokens by engines/shadiao-bear/vfx_combat.js.
---

# Combat VFX Choreographer Skill (Hoạt Hình Gấu / 沙雕动画)

> **Core Principle:** In Chinese Shadiao Donghua (like `@凡十三` & `良郭秀才`), exciting combat does NOT require 24fps frame-by-frame hand animation. Impact comes from **3-Phase Timing + Hit-Stop (2–3 frozen frames) + B&W Impact Frame + Selective HDR Bloom + Effekseer/Particle VFX + Snappy Camera Shake + Layered SFX**.
> Emit ONLY the short `action:vfx` token in `SHADIAO-DSL` — `core/shadiao/local_director.ts` and `engines/shadiao-bear/vfx_combat.js` expand all timing, physics, hit-stop, and audio automatically at **0 tokens**.

---

## 1. The 3-Phase Combat Rhythm (Mandatory For Any Fight)
1. **Phase 1 — Provoke & Charge (`Setup`, 1 scene):** Antagonist mocks (`point_mock` / `cross_arms`) or MC gathers aura (`charge:aura_gold` / `charge:aura_dark`), camera pulls tight (`crash_zoom`).
2. **Phase 2 — Release & Hit-Stop Impact (`Climax`, 1–2 scenes):** Execute signature VFX (`cast:domain_dark`, `slash:sword_qi`, `cast:ten_thousand_swords`, `beam:energy_clash`, `shoot:gun_burst`). Local compiler automatically injects:
   - `HUD:SKILL:<Chiêu Thức>` flaming vertical calligraphy banner,
   - **2-frame B&W Impact Flash + 0.08s Hit-Stop** at contact moment (`p = 0.42`),
   - **Radial Speedlines** + short decaying **Camera Impact Shake**,
   - **Genre-matched Combat SFX** (`sword_slash`, `domain_boom`, `lightning_strike`, `gun_burst`).
3. **Phase 3 — Knockback & Spectator Shock (`Payoff`, 1 scene):** Target flies backward (`hit:knockback` or `kneel`) with comic yellow impact bursts (`comic_burst`), while foreground spectator silhouettes (`CROWD:gossip`) pop `shock!` bear faces!

---

## 2. Canonical Action & VFX Code Dictionary (25+ Built-in Primitives)

### A. Character Actions (`action`)
- **Dialogue / Comedy:** `idle`, `walk`, `run_dash`, `cross_arms`, `point_mock`, `kneel`, `sweat_freeze`, `back_talk` *(seen from behind)*, `float_hover` *(for System Fairy / Immortal)*, `drink_tea`.
- **Combat:** `charge`, `slash`, `cast`, `beam`, `shoot`, `claw`, `dodge_blink` *(afterimage teleport)*, `hit` *(knockback tumble)*, `breakthrough` *(levitating aura burst)*.

### B. VFX Codes (`vfx` — Powered by Effekseer CC0 + `three.quarks` + Deterministic GLSL)
- **Tiên Hiệp / Huyền Huyễn (`xianxia`, `xuanhuan`):**
  - `sword_qi` — Glowing cyan/gold crescent sword-wave slash + trailing sparks.
  - `ten_thousand_swords` — Sky-filling floating glowing spirit swords (`Vạn Kiếm Quy Tông`) raining down.
  - `domain_dark` — Expanding black-crimson void sphere + rotating rune ring + comic yellow edge bursts (signature `@凡十三` *"Long Dương Cổ Giới"* style).
  - `magic_array` — 3D rotating Bagua / Arcane geometric formation ring on ground/sky with HDR bloom.
  - `energy_clash` — Dual opposing kamehameha/palm qi beams colliding with central shockwave sphere.
  - `lightning_tribulation` — Jagged purple-cyan heavenly thunderbolt striking from dark clouds + screen flash.
  - `aura_gold` / `aura_dark` — Rising golden immortal flame or crimson-black demonic qi pillars.
  - `afterimage` — 4 ghost velocity clones trailing behind a teleporting/dashing character.
- **Mạt Thế Zombie / Hiện Đại (`zombie`, `modern`):**
  - `gun_burst` — Rapid muzzle flash + glowing bullet tracers + ejecting brass casings.
  - `sniper_lock` — Red tactical crosshair lock-on overlay + shockwave shot.
  - `explosion` — Fireball burst + expanding shockwave ring + rising dark smoke plume.
  - `zombie_slash` — Triple crimson claw tear marks across screen + dark splatter particles.
  - `acid_cloud` — Toxic neon-green bubbling mist & droplets.
- **Anime / Shadiao Comedy Overlays (Works in ALL Genres):**
  - `speedlines` — High-contrast anime radial action lines around screen perimeter.
  - `impact_bw` — 2-frame inverted B&W manga impact flash + Hit-Stop freeze.
  - `comic_burst` — Yellow comic pop spikes pulsing around off-screen beatdown/black sphere.
  - `sweat_drop` — Oversized anime blue sweat drop sliding down temple.
  - `question_marks` — Floating `? ? ?` icons popping above confused head.
  - `anger_vein` — Throbbing red anime cross-vein on forehead.
  - `crow_flyby` — Deadpan black crow flying across with `"Quạ... Quạ..."` dots when awkward.
  - `system_ding` — Glowing translucent cyan sci-fi grid flash when System activates.

---

## 3. Anti-Clutter Framing Rules for 2.5D Combat
- Never stack more than **2 heavy VFX** simultaneously on the same beat; keep hero faces clear of particle centerlines until the impact flash.
- Reserve `impact_bw` and camera shake strictly for real strikes/explosions — keep calm dialogue shots smooth with subtle parallax drift.
- On `9:16` vertical framing, stage duels diagonally or left-vs-right within `|x| <= 1.85` (or use rapid shot/reverse-shot closeups); on `16:9` horizontal framing, spread duelists to `x = -2.4` and `x = +2.4` for wide sweeping beams and sword waves.
