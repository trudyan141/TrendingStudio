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
- **Active Engines:** `threejs-2d3d` (v2+v3), `hyperframes-remotion` (v2), `shadiao-bear` (v2.3 Sakuga), `ai-video` (Flow/Veo/Kling), `dub` v3, `recap` v2, `trends` Radar, `desktop-tauri` built.
- `2026-12-03`: **Shadiao Systemic Visual + Camera Cinema Upgrade & Fresh 1-Shot Benchmark (`~65K` total ctx vs `16.36M`)** shipped: OpenCV eye-chin `mouthAnchor` + wide D-mouth lip-sync (`sprite_processor.py` + `shadiao_faces.js` + 8 Vault chars updated), `kneel` shader/head-height/leg sync (`paper_doll_rig.js`, `motion_curves.js`), translucent shoulder-floating `uHologram` System Spirit + duo camera framing, rotary 6-barrel Gatling + `weapon_summon` materialize + crisp brief `uHitFlash` & Boss knockdown/collapse, `dutch_tension`/`low_angle_hero`/`high_overwatch`/`crash_zoom_punch` 2.5D cameras, non-attack `walk` explosion guard (`local_director.ts`), and cartoon-safe `blindQaViaGeminiWeb` (`shadiao_showcase_02` 24.4s `-14.0 LUFS`).
- `2026-12-03`: **Hybrid 1-Shot + 0-AGY Queue** shipped: `writer_pack.ts` (`WRITER_PACK.md` ~1.1K tok), `hybrid_writer_local` queue (`external_watch` + Gemini Web QA), `model:'flash'` Bridge, `full_chibi` default, fixed Img2Img cloning (`paint_runner`), zombie crowd removal.
- `2026-12-03`: **2D/3D v3 Token Overhaul (Phases 0→2, 20–35× savings)** shipped: compressed `STUDIO_MEMORY` (`<=1.5K`), **1,172 CC0 `.glb` 3D Vault + Local ONNX**, **25 Parametric Gadgets**, `WORLD-DSL` + `MOTION-DSL` + 0-tok QA gates.
