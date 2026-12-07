---
name: storytelling-style-director
description: Director Skill for TrendingStudio's 19 2D/3D Storytelling Styles (S0 + A1-A9 + B1-B9), 7 independent Story Modes, and Channel Host Lock — 100% $0 Local + Code + Gemini Web Free (ZERO paid video APIs).
---

# Storytelling Style Director (`S0` + `A1–A9` + `B1–B9`)

> **Zero-Cost Guarantee:** All 19 styles run **100% at \$0** using local Three.js / Canvas2D renderers + Gemini Web Free 1-Thread Paint (`gemini_web`). NEVER route any of these 19 styles to Veo or paid video-generation credits.

## 1. Single Source of Truth

All style metadata, Narrative Bibles, Art Direction Locks, Stage/Post-FX configs, Caption presets, and Starter prompts live in:
- `core/threejs/story_styles.ts`

Never hardcode style prompts or colors elsewhere. Always pass `storyStyle=<id>` (and optional `storyMode=<mode>`, `host=<vaultId>`) in `WORLD-DSL` `META|` or `STUDIO_BRIEF.json`.

## 2. The 19 Styles Overview

### Featured Default
- **`S0` · 3D Diorama Explainer (Original):** Native TrendingStudio v5.6 3D PBR diorama sets (12 Set Kits, 1,172 GLB, GroundedSkybox 360°, 25 3D gadgets) + 2D Vector/Paper-Cut cast.

### Group A — Thế giới & Điện ảnh (`A1–A9`)
- **`A1` · Classic Black & White:** Pure `#050505` flat stage, white-ink stickman + 1–2 selective glowing accent metaphors (iron cage, battery, spark). Best for philosophy & psychology.
- **`A2` · Modern Pop:** Signature red-beanie / yellow-shirt host (supports **Channel Host Lock**), white studio grid + cyan glass UI cards. Best for AI/tech & self-growth.
- **`A3` · Prehistoric Cave:** Warm earthy cave & campfire panoramas, rough-ink cavemen in fur tunics. Best for workplace satire & dark-comedy fables.
- **`A4` · Cozy Storytelling:** Golden-hour cafes, quiet stations, warm lamps, slow camera drift, empathetic narration (no forced twists).
- **`A5` · Historical Cartoon:** Bold-ink round-head characters in period-accurate historical worlds (Edo, Egypt, Rome, Vietnam).
- **`A6` · Amber Noir:** Midnight navy `#090d16` shadows + glowing amber `#f59e0b` streetlamps, orange hoodie, slow noir cinema angles.
- **`A7` · Rubber Hose Animation (Tier 2):** 1930s Cuphead/Fleischer style with procedural **curved Bezier elastic limbs**, stepped 12fps bounce cadence, and **Sepia + Film Grain** post-FX.
- **`A8` · Studio Ghibli (Tier 2):** Multi-layer **Gouache Parallax** painted \$0 on Gemini Web + drifting clouds, swaying foliage & floating petal/sunbeam particles.
- **`A9` · Voxel Sandbox (Tier 2):** True 3D **Three.js `InstancedMesh` Voxel World** (`voxel_builder.js`) + blocky square-head voxel character rig with full 360° camera.

### Group B — Đồ họa & Giải thích 2D (`B1–B9`)
- **`B1` · Minimal Line Art:** Clean ivory paper `#faf8f5` flat stage, crisp hand-drawn line art, bold headings & color-pop props.
- **`B2` · Colorful Hand-Drawn:** Pastel watercolor/crayon look on cream paper, poetic `CUTAWAY|` metaphors & ivory caption cards.
- **`B3` · Retro TV:** Dark CRT screen + real-time **CRT Scanlines + Phosphor Bloom + Vignette** shader for eerie 3AM science & mysteries.
- **`B4` · Survival Thriller:** Stark **Chiaroscuro** contrast, tense close-ups, looming shadows & crimson alert callouts.
- **`B5` · Avatar Explainer:** Warm textured paper + **Pinned Channel Host Lock** (saved in Vault) + bold Black–Red poster typography.
- **`B6` · Meme Story Animation:** Upgrades built-in B6+ Stickman DNA into rapid-cut meme storytelling with crash zooms & deadpan faces.
- **`B7` · Pixel Theater (Tier 3):** Dedicated low-res Canvas2D renderer (`pixel_stage.js`, `320×180` / `180×320` integer nearest-neighbor 6× scale) + Vietnamese pixel RPG dialogue box.
- **`B8` · Greek Mythology:** Golden-lit Parthenon/Olympus panoramas, laurel-crowned toga cast & gilded serif captions.
- **`B9` · Whiteboard Animation (Tier 3):** Dedicated single-pen progressive stroke renderer (`whiteboard_stage.js`) + live diagram drag-and-align synced to TTS word timestamps.

## 3. Independent Story Modes (`storyMode`)

Users can freely mix any visual style (`S0`, `A1–A9`, `B1–B9`) with any narrative structure:
1. `auto` — Style's native default
2. `paradox_twist` — Hook paradox -> assumption -> twist -> proof -> payoff
3. `step_explainer` — Question -> numbered visual steps -> takeaway
4. `emotional_story` — Quiet observation -> everyday reflection -> warm resolution
5. `satire_comedy` — Absurd irony -> comedic escalation -> punchline
6. `horror_survival` — Unsettling premise / survival rules -> tension -> chilling twist
7. `history_chronicle` — Era hook -> period context -> turning point -> modern echo

## 4. Long-Form Duration Discipline (8s – 1200s / 20 min)

- Scale scene count dynamically with `targetDurationSec` (never hardcode `6–10 scenes`).
- For videos `> 180s` (3–20 min), use **Chaptered DSL Generation** on the same Gemini Web thread (`followUp: true`) so `STAGE` and `CAST` stay 100% consistent without output truncation.
- Auto-enable `--resume` on renders `> 120s` and offer 30s Hook Audio Preview (`audio:preview -- --hook-preview`) before full synthesis.
