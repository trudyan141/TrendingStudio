# `TrendingStudio` Studio Memory (`<= 1.5K` tok — Auto-Read Every Chat)

> Compact cross-session state. Full history in `workspace/STUDIO_MEMORY_ARCHIVE.md`.

## 1. Episode Registry (Anti-Repetition — Never Repeat Hook/Palette Back-to-Back)
| Ep | Topic | Engine / World | Shots/Cast | Hook | Palette | Audio |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `demo_01..02` | Naked Street | `2d3d:naked_street` | 6/5 | Paradox city sign | Park green / asphalt | Edge VI |
| `demo_03` | WWII Bomber | `2d3d:survivor_bomber` | 12/5 | Red-dot myth | Hangar / sunny airfield | Edge VI |
| `demo_04` | Houston Airport | `2d3d:airport_baggage_walk` | 8/4 | Stat-contrast crowd | Sky-blue glass & steel | Edge VI |
| `audio_test_01` | Michelin Stars | *(audio-only)* | 6/2 | Diner question | — | VieNeu + `curious_lofi` |
| `demo_05` | Rat Bounty | `2d3d:rat_bounty_town` | 7/3 | Sunset bakery panic | Warm brick / coral dusk | VieNeu + `upbeat_bounce` |
| `demo_06` | Golf Dimples | `2d3d:dimple_golf_lab` | 9/4 | Hammer denting ball | Dawn turf / indigo lab | VieNeu + `curious_lofi` |
| `auto_01` | 2% Fee Trap | `motion:emerald_wealth` | 8/0 | Reverse stat (`40%`) | Emerald / gold / mint | VieNeu + `story_marimba` |
| `ai_01` | 14 Wolves | `ai:cinematic_doc` | 8/0 | Aerial canyon paradox | Slate-ochre -> sunrise | VieNeu + `cinematic_ambient` |
| `ai_02` | Fresnel Lens | `ai:noir_thriller` | 5/1 | Tiny flame 40km storm | Stormy teal / amber | VieNeu + `curious_lofi` |
| `demo_07` | $2B Death Ray *(EN)* | `2d3d:solar_death_ray` | 5/3+8 | Melting car mirror | London brick / amber | Edge EN + `pizzicato` |
| `shadiao_01/_v2` | Phế Vật Điểm Danh | `shadiao:xianxia` *(16:9+lb)* | 9/3+c | 10yr System check-in | Lotus pavilion -> Crimson | VieNeu + 9 SFX (`-14 LUFS`) |
| `shadiao_02` | Ép Quỳ Đại Đế | `shadiao:xianxia` *(16:9 Web)* | 8/3+c | Kneel threat -> tea | Stone arena -> Purple-gold | VieNeu + 8 SFX (`-14 LUFS`) |
| `shadiao_07` | Kho Súng Vô Hạn *(Zombie)* | `shadiao:zombie` *(16:9)* | 11/4+h | Gate betrayal -> bait | Crimson dusk gate -> Storm city | VieNeu + 11 SFX (`-14 LUFS`) |
| `shadiao_showcase_01` | Showcase Động Hoạt Hìn | `shadiao:zombie` *(16:9)* | 5/4 | Mày ở ngoài cản tang thi đ | zombie | VieNeu + `cc0_cinematic_ambient` |
| `shadiao_showcase_02` | Bị Đẩy Ra Cổng, Tôi Rú | `shadiao:zombie` *(16:9)* | 6/4 | Cổng thép khóa rồi, Trần P | zombie | VieNeu + `cc0_cinematic_ambient` |
| `shadiao_08` | Tận Thế Băng Hà *(Trọng Sinh)* | `shadiao:modern` *(16:9)* | 10/4 | Bạn gái cướp mì -> chết cóng | Băng xanh -> Ấm vàng -> Bão tuyết | VieNeu + `curious_lofi` (`-14.0 LUFS`) |
| `demo_10` | Jack và Cây Đậu Thần | `threejs-2d3d` | 8/4 | Bạn có dám đổi tài sản quý | custom | VieNeu + `cc0_curious_lofi` |
| `demo_12` | Bẫy Phí Phạt & Hiệu Ứn | `threejs-2d3d` | 8/3 | Muốn phụ huynh đón con đún | custom | VieNeu + `cc0_curious_lofi` |
| `demo_13` | Vì sao thiết kế quen t | `threejs-2d3d` | 8/3 | Vì sao một thiết kế bất ti | custom | VieNeu + `cc0_curious_lofi` |
| `demo_14` | Bí Kíp Hỏi Đường Của B | `threejs-2d3d` | 9/3 | Hôm nay mình kể cho bạn ng | custom | VieNeu + `cc0_curious_lofi` |

## 2. Core CLI Commands (Prefix `./scripts/env_node.sh`)
- **Trends / Dub / Recap:** `npm run trends:scan`, `trends:inspect -- --url <u..>`, `dub:render`, `recap:resolve-clips`, `recap:render`
- **Audio Gate (0 video tok):** `npm run audio:preview -- --script workspace/output/<ep>/script.json` | `remux -- --dir <ep> [--check-only]` | `bgm:fetch -- --query "<mood>"`
- **3D (`threejs-2d3d` v3):** `npm run 3d:setup-assets`, `3d:compile -- --dsl <ep>/world.dsl`, `sheet`, `render:2d3d -- --timeline <ep>/timeline.json --stills-only|--workers 3`, `master -- --dir <ep>`
- **2D Motion (`hyperframes-remotion` v2):** `npm run motion:compile -- --dsl <ep>/motion.dsl`, `test:motion`, `render:motion -- --timeline <ep>/timeline.json --stills-only|--workers 3`
- **AI Video (`ai-video`):** `npm run test:ai`, `ai:anchors -- --timeline <ep>/timeline.json`, `render:ai -- --dry-run|--stills-only`
- **Shadiao Bear (`shadiao-bear` v2.3):** `npm run shadiao:setup-assets`, `shadiao:compile`, `shadiao:paint -- --provider gemini_web`, `render:shadiao`, `shadiao:compile-series`
- **Studio / Guards:** `npm run setup` (1-click 3D+Shadiao CC0 vaults), `studio`, `desktop:dev|build`, `check:parity`, `test:queue`, `verify:v3-plan`, `qa:gate`

## 3. Golden Rules & Active Model Stack
- **Contracts (`core/llm/engine_contracts.ts`):** Single Source of Truth for `Antigravity` | `Hybrid` | `Gemini Web` + Tab 3 Edit parity (`check:parity`).
- **3D & 2D DSL-First:** Prefer declarative `WORLD-DSL` (`engines/threejs-2d3d/WORLD_DSL_QUICKREF.md`) & `MOTION-DSL` (`MOTION_DSL_QUICKREF.md`) + `SHADIAO-DSL` (`SHADIAO_QUICKREF.md`); legacy `worlds/*.js` v2 stays 100% compatible.
- **Audio (YPP Safe):** Speech `-14.5 LUFS`, BGM `-30 LUFS` ducked, Master `-14.0 LUFS` (`TP <= -1.0 dBTP`). Narrator default `Minh Đức` (`1.0x`).
- **QA & Model Tiering (Rule 11):** Pack QA frames with `scripts/pack_qa_sheet.py` (`1280px, q=72`) -> Blind QA via `director-qa` on **`Model: "flash"`** (or Gemini Web **`followUp: false`** fresh chat). `pipeline-runner` uses `flash_lite`.
- **Gemini 3.x Stack (NEVER default `gemini-2.5-*`):** Read `readTrendSettings().geminiVisionModel`: default **`gemini-3.5-flash-lite`** (`3.8-flash` -> `3.6-flash` -> `3.1-flash-lite`); Image: **`gemini-3.1-flash-image`** (Gemini Web Free first); TTS: `gemini-3.8-flash-tts`.

## 4. Engine Status & Recent Changes (Max 4 Lines; Archive Older)
- **Active Engines:** `threejs-2d3d` (**v5.8** 19 Storytelling Styles `S0`+`A1–A9`+`B1–B9` + Frozen DNA + Full-Bleed `state_plate_25d` Compositor + Organic Whiteboard + 7 Story Modes + Host Lock + 8s–1200s Chaptered DSL), `hyperframes-remotion` (v2, 1200s), `shadiao-bear` (**v3.0**, 1200s), `ai-video` (Flow/Veo/Kling), `dub` v3, `recap` v2, `trends` Radar, `desktop-tauri`.
- `2026-12-07`: **Storytelling Styles Quality Upgrade v5.8 (`state_plate_25d` + Frozen DNA + 19 High-Craft Animated Previews):** Created `core/threejs/story_style_dna.ts` (verbatim `characterDnaAnchor`, `environmentSpec`, `negativeConstraints`, `motionGrammar`, `previewShowcasePrompt` for all 19 styles) & upgraded `core/threejs/story_styles.ts`; built `engines/threejs-2d3d/state_plate_stage.js` (Three Golden Laws: 4-frame `pose_dissolve`, overscan Ken Burns/shake, live CRT/Sepia/Noir/Ghibli/Chiaroscuro VFX) wired into `scene.html`, `world_compiler.ts` (auto State A/B plate slots), and `asset_painter.ts`; upgraded `whiteboard_stage.js` with organic Rough/Freehand-style felt-tip strokes; replaced all 19 crude canvas `.webp` previews (`S0, A3-A7, B6, B8` painted 2K via Gemini Web Free $0; `A1, A2, A8, A9, B1-B5, B7, B9` upgraded via MIT animated showcases while Gemini 503 clears — re-run `scripts/generate_style_previews.ts` anytime to repaint remaining 11 with original 2K plates). Verified `tsc` = 0 & `check:parity` = 28/28.
- `2026-12-07`: **Duration Upgrade (1200s / 20 min) & 19 Storytelling Styles (`S0` + `A1–A9` + `B1–B9`, 100% $0 Local):** Expanded duration cap to 1200s across UI/contracts/parsers/orchestrator with shared preset+tooltip+custom (s/m) picker, auto aspect ratio, Chaptered DSL >180s, default `--resume` >120s, smart stills QA, fixed `shortsSafe`, and 30s Hook Audio Preview. Built `core/threejs/story_styles.ts` SSOT, `storytelling-style-director` skill, `#story-style-picker` (S0 banner + Tab A/B + 19 animated WebP previews), Voxel 3D (`voxel_builder.js`), Pixel 320×180 (`pixel_stage.js`), Whiteboard Single-Pen (`whiteboard_stage.js`), Flat/CRT/Noir/RubberHose/Ghibli renderers. Verified `tsc`, `check:parity` (28/28), and multi-group renders.
- `2026-12-07`: **Pipeline `threejs-2d3d` v5.6 Universal Upgrade (6 Fix Groups + 4 Enhancements):** Multi-speaker `speechSegments`, strict narrator lip-sync + silence clamp, word-timed `CUTAWAY|`, 4-class props & `GROUND_DECAL`, swept AABB, `GroundedSkybox` 360°, `ai_25d` species auto-promote, strict `local_metrics` FAIL gate.
- `2026-12-07`: **Pipeline 2D-in-3D v5.5 + 5-Layer QA Self-Healing:** `MIN_GLB_CONFIDENCE` + Head-Noun guard, Script-Aware Vision QA, 5-Shot Camera Solver, indoor ceiling/Spring-Arm clamps, monotonic rollback guard.
