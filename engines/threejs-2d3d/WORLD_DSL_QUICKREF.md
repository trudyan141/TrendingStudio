# Three.js Cinema Engine v5.7 — `WORLD-DSL` Quick Reference (`19 Storytelling Styles · 8s–1200s · 100% $0 Local`)

> **Golden Rule:** Emit compact pipe-delimited `WORLD-DSL` v5.7 (duration `8s–1200s`; `>180s` uses Chaptered DSL on 1 Gemini Web thread) and compile at **0 tokens** via `npm run 3d:compile -- --dsl <ep>/world.dsl`. All **19 Storytelling Styles** (`S0` + `A1–A9` + `B1–B9`, defined in `core/threejs/story_styles.ts` and `.agents/skills/storytelling-style-director/SKILL.md`) run **100% at $0 Local + Gemini Web Free**.

## 1. 3-Tier Universal Stage (`set:<id>`, `set:new:<id>`, or `set:ai_panorama:<EN setting>`)
- **12 Starter 360° Kits** (use ONLY when semantically matched!):
  - *Indoor Enclosed (6):* `cafe_interior`, `science_lab`, `modern_office`, `airport_terminal`, `workshop_attic`, `studio_cyclorama`
  - *Outdoor Complete (6):* `vibrant_high_street`, `european_old_town`, `suburban_park_avenue`, `industrial_port_airfield`, `night_neon_district`, `nature_valley_cliff`
- **360° GroundedSkybox AI Panorama (`set:ai_panorama:<EN setting>`):** For ANY setting outside the 12 kits (rural countryside, cornfield, dirt road, desert, ancient village, ocean, space...), **NEVER force into `vibrant_high_street`** — use `set:ai_panorama:<EN description>` (painted `$0` via Gemini Web 1-Thread + Three.js `GroundedSkybox` + shadow-catching PBR floor).
- **AI Autonomous Creation:** Or use `set:new:<new_id>` on `STAGE` + one `SET_KIT_SPEC|{...json...}` line.

## 2. Expressive B6+ Character DNA & Auto-Promote `ai_25d` Species
- Always emit **`LOOK_BRIEF|<era, setting, palette & silhouette direction>`** right after `META|`. NEVER repeat default host name `"Minh Đức"` unless explicitly requested.
- **`vector_pro` *(DEFAULT)*:** Native rigs for `human`, `cat`, `dog`, `rat`, `cow`, `bird`, `ogre`, `robot` + distinct face archetypes (`head=`, `eyes=`, `brows=`, `ink=`) + 1–2 story-specific `CHAR_PART_SPEC` lines.
- **Auto-Promote `ai_25d` for Any Other Species:** Any species outside native `vector_pro` (`goat`, `dinosaur`, `shark`, `alien`, `horse`, `dragon`...) is **NEVER coerced to `human`** — compiler auto-promotes that cast member to an `ai_25d` standee painted `$0` via Gemini Web using `visual=` + `LOOK_BRIEF`.

## 3. 4-Class Physical Props, Multi-Voice Lip-Sync & Word-Timed `CUTAWAY|`
- **4-Class Prop Bounds (`LayoutGPT` meters):**
  1. `ENVIRONMENT` (road, path, field, river, landscape): **FORBIDDEN as vertical 90° cutout** — routed to `GroundedSkybox` or flat `GROUND_DECAL` (`y = 0.02`).
  2. `HANDHELD / SMALL` (`size=small`, `0.45m–0.65m`): map, phone, letter, book, badge, key, cup.
  3. `PROP / MEDIUM` (`size=medium`, `1.10m–1.55m`): signpost, fence, desk, motorbike, clock, board.
  4. `STRUCTURE / LARGE` (`size=large`, `1.85m–2.60m`): car, truck, tree, gate, stall — auto-placed `z <= 0.4` (never blocking foreground).
- **Multi-Voice & Strict Lip-Sync:** Separate `narrator` from character dialogue (`castId`, attributed quotes `Name: "..."`, or `[narrator]: ... [castId]: ...`). During `narrator` words, actors on stage **NEVER move mouths**; during `castId` words, ONLY that actor moves mouth (with audio-envelope silence clamp).
- **Word-Timed Narrator Cutaway:** Use `CUTAWAY|S<n>|<startRatio>-<endRatio>|illustration:<EN prompt>|caption=<short>` to show 2D diagrams/explanations during `narrator` segments, cutting cleanly back to 3D when a character speaks.
- **5 True Shot Sizes & Safe `S1` Camera:** Opening narrator scene `S1` with actors establishes with `WIDE_DIORAMA`/`LOW_HERO` first (never `macro_dive_in` at `0:00`); `ECU_PROP` capped `<= 35%`; `TRUE_OTS` runs LOS occlusion avoidance; `moveTo` checks swept AABB collisions.

## 4. WORLD-DSL v5.7 Line Grammar (8s–1200s + 19 Styles + Story Mode + Host Lock)
```text
META|<Title>|<world_id>|<vi|en>|<9:16|16:9>|<8..1200>|bgm=<file>|style=<vector_pro|ai_25d|ai_stickman>|storyStyle=<S0|A1..A9|B1..B9>|storyMode=<auto|paradox_twist|step_explainer|emotional_story|satire_comedy|horror_survival|history_chronicle>|host=<optionalVaultId>|art=<style>
LOOK_BRIEF|<Era, setting, color mood & cast silhouette direction>
STAGE|<stageId>|<mood>|set:<kitId | ai_panorama:<EN 360 setting> | new:id>|<groundMat>|particles=#hex|muralTitle=<Sign>|muralPrompt=<EN art prompt>
SET_KIT_SPEC|{"id":"...","name":"...","kind":"indoor_enclosed|outdoor_street|...","architecture":{...},"perimeterDressing":[...],"skyAndHorizon":{...}}
CHAR_PART_SPEC|{"id":"...","slot":"hair|hat|facial_hair|outfit|held_item|species","tags":["..."],"shapes":[{"type":"circle|rect|polygon|path","..."}]}
CAST|<id>|<Name>|<bodyType>|<outfit>|<hairStyle>|<#hex>|head=<...>|eyes=<...>|brows=<...>|species=<human|cow|goat|dinosaur|...>|hat=<...>|beard=<...>|held=<...>|asset=<new:id|vault:id>|tags=<a,b>|visual=<EN 2D cartoon description>
PROP|<id>|<stageId>|<cutout:prompt | gadget:name | exact glb query | vault:id>|<PLACEMENT>|size=<small|medium|large>|scale=1|color=#hex|scenes=<1,2>|title=<...>|value=<...>
CROWD|<id>|<stageId>|<6..14>|<CROWD_ARC(targetId,3.4,110)>|style=<commuters|spectators|workers|panic|bleachers>
SPLIT|<stageId>|<Left A>|<Right B>|leftSub=<...>|rightSub=<...>|leftColor=#ef4444|rightColor=#10b981
CUTAWAY|S<sceneNum>|<startRatio>-<endRatio>|illustration:<EN 2D editorial illustration prompt>|caption=<Optional label>
CALLOUT|<sceneNum>|<2-4 WORD PUNCHLINE>|subtitle=<...>|style=<alert|info|success|gold|neon>|target=<propId>
S1|<stageId>|<beat>|<cam1+cam2@heroPropId>|<narrator|castId>|<emotion>|<sfx>|<actor@GROUND(-0.9,0.9)->GROUND(-0.2,0.9):walk->talk:right:emote=exclaim>|Spoken line
```

## 5. Script-Aware Vision QA & Strict `local_metrics` Gate
Vision QA receives full narration + `director_board` Hero Props and enforces `CRITICAL: CONTENT_VISUAL_MISMATCH`. If Vision QA falls back to `local_metrics`, any remaining `OCCLUDED_ACTOR` or `CLIPPED_EDGE` forces `verdict: "FAIL"` and triggers 0-token `autoFixWorldDslFromMetrics` (zero fake-PASS).
