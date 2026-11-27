# `makeVideoTrending` Studio Memory (Read Once Per New Chat)

> **Purpose:** Gives any fresh chat complete production context in `< 2K` tokens so you never need a 300K chat. **Auto-read on every new task** (video, phase, or bug fix) and **always update before finishing** any video, phase addition, or bug fix.

---

## 1. Episode Registry (Anti-Repetition Check Before Scripting)
Never repeat the previous episode's hook motif, shot/cast count, or color palette back-to-back.

| Episode | Topic | World ID | Shots / Cast | Hook Motif | Lighting & Color Palette | Audio / BGM |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `demo_01..02` | Crossing / Naked Street | `naked_street` | 6 / 5 | Paradox city sign | Bright green park / asphalt street | Edge TTS (`vi-VN`) |
| `demo_03` | WWII Survivorship Bomber | `survivor_bomber` | 12 / 5 | Counter-intuitive red-dot myth | Military hangar / sunny airfield sky | Edge TTS (`vi-VN`) |
| `demo_04` | Houston Airport 6x Walk | `airport_baggage_walk` | 8 / 4 | Stat-contrast crowd hook | Cool sky-blue glass & steel | Edge TTS (`vi-VN`) |
| `audio_test_01` | Michelin Tire Stars | *(audio-only)* | 6 / 2 | Cold-open diner question | — | VieNeu + `cc0_curious_lofi.wav` |
| `demo_05` | Rat Bounty / Cobra Effect | `rat_bounty_town` | 7 / 3 | Sunset bakery panic cold-open | Warm brick sunset / amber cellar / coral dusk | VieNeu (`Minh Đức` + 3 chars) + `cc0_upbeat_bounce.wav` |
| `demo_06` | Golf Ball Dimples Paradox | `dimple_golf_lab` | 9 / 4 | Paradox hammer denting smooth ball | Dawn emerald turf / indigo-violet wind tunnel (cyan & coral flow) / floodlit green | VieNeu (`Minh Đức` + 4 chars) + `cc0_curious_lofi.wav` |
| `auto_01` | 2% Fee Trap (40% Wealth Lost) | `motion:emerald_wealth` | 8 / 0 *(Phase 2)* | Reverse compound stat hook (`40%`) | Deep emerald wealth / warm gold `#eab308` & mint `#34d399` / coral `#f97316` | VieNeu (`Hải Đăng`) + `cc0_story_marimba.wav` |
| `ai_01` | 14 Wolves Reshaped Rivers | `ai:cinematic_doc` | 8 / 0 *(Phase 3)* | Scale-paradox aerial canyon mystery | Slate-ochre canyon -> frosty pine dawn -> emerald forest & alpine sunrise | VieNeu (`Ngọc Huyền`) + `cc0_cinematic_ambient.wav` |
| `ai_02` | Fresnel Lighthouse Lens (30s Continuity) | `ai:noir_thriller` | 5 / 1 *(Phase 3)* | Tiny flame 40km storm paradox | Stormy teal dusk vs warm amber oil lamp & crystal Fresnel prism (`@LanternRoom`, `@KeeperAn`, `@FresnelLens`) | VieNeu (`Thiền Tâm Đức`) + `cc0_curious_lofi.wav` |
| `demo_07` | $2B Concave Skyscraper Death Ray *(EN 30s)* | `solar_death_ray` | 5 / 3 *(+8 crowd)* | Melting car mirror cold-open | Midday London brick & amber glare -> cyan-steel concave tower -> brushed-aluminum louver shade (`22°C`) | Edge (`en-US` 4 voices) + `cc0_ov_pizzicato_intrigue.mp3` |

---

## 2. 1-Click Commands (Always Run Through `./scripts/env_node.sh`)
- **Pre-Render Audio Gate (0 video tokens — validate + VieNeu TTS + `<59.5s` Shorts check + mix `-14 LUFS`):**
  `./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json`
- **Character Sheet (`bang_nhan_vat.png`):**
  `./scripts/env_node.sh npm run sheet -- --script workspace/output/<ep>/script.json`
- **0-Token Geometry Preflight + Stills QA (`stills_qa.jpg` + `qa_metrics.json`):**
  `./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --stills-only`
- **QA Gate Tracking (`qa_state.json`):**
  `./scripts/env_node.sh npm run qa:gate -- --action init|record --dir workspace/output/<ep> ...`
- **Full 3D Render + Vocal-First Master (`final.mp4` + `qa_grid.jpg`):**
  `./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --workers 3 && ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>`
- **Phase 2 Motion Graphics QA & Render (`npm run test:motion` & `render:motion`):**
  `./scripts/env_node.sh npm run test:motion`
  `./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --stills-only`
  `./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --workers 3 && ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>`
- **Phase 3 AI Video (`npm run test:ai`, `ai:anchors` & `render:ai` — Google Flow Credit / Veo 3.1 / Kling / Mock):**
  `./scripts/env_node.sh npm run test:ai`
  `./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --dry-run`
  `./scripts/env_node.sh npm run ai:anchors -- --timeline workspace/output/<ep>/timeline.json [--extract-chain]`
  `./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --stills-only`
  `./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json [--confirm-paid | --provider mock | --allow-placeholder] && ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>`
- **Local Studio Web UI (`http://127.0.0.1:3333` — live Phase 2 preview, Auto A–Z / Manual brief builder, CC0 BGM finder, 0-token runner, Tab 4 Live Agent Graph & Token HUD + `/monitor` pop-out):**
  `./scripts/env_node.sh npm run studio`
- **Tìm & Tải nhạc nền CC0 mới (Openverse -> `workspace/assets/bgm/cc0_ov_*.mp3` + `CREDITS.json`):**
  `./scripts/env_node.sh npm run bgm:fetch -- --query "<mood tiếng Anh>" [--search-only]`
- **Audio-Only Adjustment / Remux Check (NO 3D re-render when `video_raw.mp4` already exists):**
  `./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep> [--check-only] [--bgm <track>] [--bgm-lufs -30]`

---

## 3. 3D & Audio Golden Cheat Sheet
- **World Contract:** `engines/threejs-2d3d/worlds/<world>.js` exports `createWorld(scene, keyLight)` -> `{ update(t, activeScene, p, liveActors), applyCamera(camType, p, t, camera) }`. Toggle per-shot groups cleanly via `stage.visible = activeScene.location === ...`.
- **Valid `characters.js` Enums:** `bodyType`: `tall|chubby|slim|short|normal`; `outfit`: `suit_tie|polo_lanyard|uniform|apron|bomber|sweater|safety_vest|hoodie|cardigan`; `hairStyle`: `none|bob_clip|inventor_tufts|side_part|spiky|bun|curly_crop`. Keep background extras in distinct outfits (never clone hero outfits) and off hero walking X lanes; for grandstand/stadium crowds (`"khán đài"`), place `10–12` extras on elevated tiered bleachers (`y >= 0.65`) behind heroes so foreground characters/trees never hide them.
- **0-Token `qaKind` Tags:** Tag solids with `userData.qaKind = 'furniture' | 'vehicle' | 'prop'`. Keep all actors grounded (`y >= 0`) and inside `9:16` safe margins (`halfW = dist * tan(fov/2) * 0.5625`, `|ndcX| <= 0.82`).
- **Vocal-First Audio Targets (YouTube YPP Safe):**
  - Default narrator: `Minh Đức` (`1.0x`), distinct VieNeu preset per `dialogueActor` (`Trúc Ly`, `Adam bựa`, `Thái Sơn`, `Hải Đăng`, `Ngọc Huyền`...). Keep Shorts `<= 59.5s`.
  - Pre-normalized speech: **`-14.5 LUFS`** (+85Hz highpass, +2.2dB @ 2.8kHz) · BGM (`workspace/assets/bgm/`, user YouTube Audio Library MP3s prioritized over `cc0_*.wav`): **`-30 LUFS`** (`lowpass 4.2kHz`, `-4.5dB @ 2.2kHz`, sidechain ducked) · Final master: **`-14.0 LUFS`**, True Peak **`<= -1.0 dBTP`**.

---

## 4. Token-Saving Model & Session Rules
1. **1 Video / 1 Phase = 1 Fresh Chat** (or `/compact` between tasks): keeps startup context `~10K–20K` instead of `~300K`.
2. **Pick Mode & Model by Task (Never Switch Models Mid-Chat):**
   - **Code Phase 2 / Phase 3 Engine (`Orchestrator`):** Use `Orchestrator` (`Neon High` / Plan+Execute) in 1 dedicated fresh chat per Phase.
   - **Produce New Video (Phase 1 / 2 / 3):** Turn OFF `Orchestrator`; pick a single `High` model (`Hydrogen High` / `Opus` / `Pro`) so prompt cache stays unbroken while `script-architect`/`scene-builder`/`director-qa` inherit `High` and `pipeline-runner` stays `flash_lite`.
   - **Audio / BGM / SFX / `remux` / Minor Tweaks:** Pick a single `Flash` / `Medium` model (no `Orchestrator`).
3. **Never Re-render Blindly:** Always clear **Audio Gate** (`audio:preview`) before visual/AI render. After audio edits on an existing video, run `remux --check-only` first to inspect per-scene drift before deciding whether to `remux` (3s) or re-render.

---

## 5. Multi-Phase Engine Contract (Phase 2 & Phase 3 Token-Safe Blueprint)
New engines reuse Layer 1 (`validate` + `script.json`) and Layer 3 (`audio:preview`, `master`, `remux`, `qa:gate`) without reading old world files:
- **Shared I/O Contract:** `script.json` (`"engine"`, `"language": "vi" | "en"`, `"ttsEngine": "vieneu" | "edge"`, `"targetDurationSec"`/`"maxDurationSec"` 15–300s default `60`/`59.5`, `"bgm"`, `"scenes"`) -> `npm run audio:preview` auto-selects VieNeu (`vi`) or Edge Neural (`en`) + dual-voice `dialogueActor` split and emits `timeline.json` + `voiceover.mp3`. Each engine reads `timeline.json`, supports `--stills-only` (`stills_qa.jpg` + `qa_metrics.json`), renders `video_raw.mp4` (`1080x1920`, `30fps`), and writes `timeline.rendered.json` so `master.ts` and `remux.ts` work with 0 changes.
- **Phase 2 (`engines/hyperframes-remotion/`):** Expose `npm run render:motion` + `npm run test:motion`. Renders deterministic HTML/CSS/SVG/Canvas frames via `playwright-core` + CDP screenshots + `ffmpeg-static` (`stage.html`, `easing.js`, `themes.js`, `templates.js`, optional `/compositions/*.js` via `motion.customModule`), supporting **8 built-in templates** (`hook_stat`, `bar_chart`, `line_chart`, `comparison_split`, `timeline_steps`, `news_card`, `pie_donut`, `takeaway_cta`, plus `custom`), **5 broadcast themes** (`editorial_dark`, `clean_finance`, `cyber_terminal`, `newsroom_crimson`, `emerald_wealth`), and 0-token DOM QA (`EMPTY_STAGE`, `OUT_OF_SAFE_BOUNDS`, `SUBTITLE_CONTENT_OVERLAP`, `TEXT_OVERFLOW`, `ELEMENT_OVERLAP`). Always run `--stills-only` before full MP4.
- **Phase 3 (`engines/ai-video/`):** Expose `npm run render:ai`, `npm run ai:anchors`, and `npm run test:ai`. Supports **Multi-Shot Continuity** via `ai.anchors` (up to 3 Master Visual Anchors for **Ingredients to Video** / Veo 3.1 `referenceImages` with `referenceType: "asset"`, forced `8s`), `ai.worldContext`, `chain_last_frame` (`anchors/chain_from_scene_XX.jpg` via `extractLastFrame`), `first_last_frame` (`image` + `lastFrame` / Kling `image_tail`, mutually exclusive with `referenceImages`), and `extend`. Supports 4 providers: **`google-flow`** (default, `$0` API cost — exports Step 0 Master Anchors + per-shot mode/tags in `flow_pack.json` / `flow_prompts.md`, plus anchor upload & chain-frame extraction in Studio UI Tab 3), **`veo-api`** (Gemini `predictLongRunning`), **`kling-api`** (HS256 JWT), and **`mock`** (0-cost FFmpeg test clips). Enforces `--dry-run` cost/credit gate (`exit 3`/`4`), anchor-aware SHA-256 clip cache, `--stills-only` storyboard + continuity QA, ASS karaoke subtitles, and `timeline.rendered.json`.

---

## 6. Phase Implementation Status & Change Log (Auto-Update on Fixes / Phases)
- **Phase 1 (`engines/threejs-2d3d/`):** **ACTIVE** — 7 episodes/demos shipped (`demo_01..07`, bilingual VI + EN). VieNeu-TTS / Edge Neural + word-level timestamps + `-30 LUFS` ducked BGM + `-14 LUFS` master + `Option B+` Blind Director QA + `remux --check-only` operational.
- **Phase 2 (`engines/hyperframes-remotion/`):** **ACTIVE** — Deterministic HTML/CSS/SVG/Canvas motion graphics engine (`npm run render:motion`, `npm run test:motion`) with 8 templates, 5 themes, kinetic word-highlighted subtitles, and 0-token DOM QA. Verified via `test:motion` (8 templates × 5 themes, 0 issues), smoke test `motion_test_01`, and flagship Auto A–Z Shorts `auto_01` (`45.24s`, `emerald_wealth`, `-14.0 LUFS`, Blind QA Round 1 PASS).
- **Phase 3 (`engines/ai-video/`):** **ACTIVE** — AI Video engine (`npm run render:ai`, `npm run test:ai`) with **Google Flow Credit** default workflow (`flow_pack.json`, `flow_prompts.md`, Studio UI Tab 1/2/3 workbench + `~/Downloads` 1-click import & upload), Veo 3.1 API (`predictLongRunning`), Kling AI API (HS256 JWT), Mock provider, `--dry-run` cost/credit gate, SHA-256 clip cache, ASS karaoke subtitles, and `--stills-only` storyboard QA. Verified via `test:ai` (9 checks passed, smoke episode `ai_test_01` `14.07s`, `-13.9 LUFS`, `SAFE_REMUX`) and headless Chromium Studio UI check (0 errors).
- **Recent Fixes & Rule Updates:**
  - `2026-11-28`: Upgraded **Live Agent Delegation Graph (`studio/telemetry.ts`, `studio/agent_graph.js`, `studio/server.ts`, `studio/styles.css`)** to animate **ALL tasks** (4 universal tool nodes `Plan ↔ Execute`, `Code & Files`, `Terminal & Git`, `Web Search` alongside 6 subagents & 3 CLI nodes), added live `ConversationService/GetConversation` `runState` probing, glowing edges + 3-orb energy packets + Live Activity Strip + zero-stutter DOM patching, and automatic cache-miss root-cause breakdown (`modelSwitch` / `ttlExpired` / `prefixInvalidated`).
  - `2026-11-28`: Added **Full EN / VI Studio Web UI i18n (`studio/i18n.js`, `VI | EN` switch)**, generated Phase 1–3 & Studio UI showcase thumbnails (`docs/assets/`), wrote `README.md` (English) + `README.vi.md` (Vietnamese), hardened `.gitignore`, and pushed to GitHub (`trudyan141/makeVideoTrending`).
  - `2026-11-28`: Shipped `demo_07` (*"Why a $2 Billion Glass Skyscraper Melted a Parked Car"*, Phase 1 `threejs-2d3d` `solar_death_ray`, strict English `language: "en"` `ttsEngine: "edge"`, `28.92s` / `868 frames`, `73` words across `5` shots + `3` heroes + `8`-person crowd, Edge Neural `Andrew`/`Guy`/`Aria`/`Emma`, newly fetched Openverse CC0 BGM `cc0_ov_pizzicato_intrigue.mp3`, `-14.0 LUFS` / `-2.8 dBFS`); upgraded `engines/threejs-2d3d/characters.js` with `point_up` (arm routed outside wide hair silhouettes like `bob_clip`) and `lookUp` white-sclera upward pupil gaze.
  - `2026-11-28`: Added **Bilingual VI / EN Support across all 3 Phases** (`core/tts/edge-tts.ts` 8 EN voices, `tts_pipeline.ts` auto EN Edge Neural + dual-voice `dialogueActor` split, `audio_preview.ts` auto-engine by `language`, `validate_script.ts` 2.75 wps EN budget + EN crowd keywords, Studio UI Tab 1/2 language & Auto A–Z duration selector + auto-jump to Tab 4 `Agent & Token Live` on launch).
  - `2026-11-28`: Added **Live Agent Delegation Graph & Real-Time Token Telemetry** to Studio Web UI (`studio/telemetry.ts`, `studio/agent_graph.js`, `studio/server.ts`, `studio/index.html`, `studio/styles.css`, `studio/app.js`): tails Antigravity parent + spawned subagent `transcript.jsonl` files by `byteOffset` + Studio 0-token CLI jobs via SSE (`/api/telemetry/stream`), renders animated Pure SVG delegation graph + Topbar live mini-badge + Tab 4 (`Agent & Token Live`) + `/monitor` pop-out window + History Replay & Audit selector (`tsc --noEmit` + Playwright Chromium verified, 0 errors).
  - `2026-11-27`: Shipped `ai_02` (*"Bí Mật Thấu Kính Hải Đăng — 1 Ngọn Nến Chiếu Xa 40 Cây Số"*, `32.7s`, `noir_thriller` `9:16`, VieNeu `Thiền Tâm Đức`, `cc0_curious_lofi.wav`, `-14.0 LUFS` / `-1.5 dBFS`): first Phase 3 Continuity Showcase combining 3 Master Anchors (`@LanternRoom`, `@KeeperAn`, `@FresnelLens` via Nano Banana 2), `Ingredients` (Scenes 1, 3, 5), and `chain_last_frame` (`Frames to Video` for Scenes 2, 4 via `npm run ai:anchors -- --extract-chain`); `0` QA issues, zero film borders.
  - `2026-11-27`: Upgraded Phase 3 (`engines/ai-video/`) + Studio UI Tab 3 with **Multi-Shot Visual & Story Continuity**: added `ai.anchors` (`ingredients`, max 3 `referenceImages` / `@Tags`), `chain_last_frame` (`anchors.ts` + `npm run ai:anchors -- --extract-chain`), `first_last_frame` (mutually exclusive with `referenceImages` per Veo 3.1 REST spec), `extend`, anchor-aware SHA-256 caching, `NO_CONTINUITY_ANCHORS` validator warning, Step 0 Master Anchors in `flow_prompts.md`, and Studio UI Tab 3 anchor uploader + chain-frame extractor (`testsPassed: 13`, `tsc --noEmit` clean).
  - `2026-11-27`: Shipped `ai_01` (first full Phase 3 Auto A–Z Shorts via Google Flow Credit + Browser Subagent: *"14 Con Sói Làm Đổi Hướng Cả Dòng Sông"*, `39.37s`, `cinematic_doc` `9:16`, VieNeu `Ngọc Huyền`, `cc0_cinematic_ambient.wav`, `-14.0 LUFS` / `-2.7 dBFS`, 8/8 clips `720p` Veo 3.1 Fast); upgraded `engines/ai-video/schema.ts` (`full-bleed borderless edge-to-edge frame` + negative `film border, sprocket holes, film strip`) after catching analog film borders on Scenes 5–6 in `stills_qa.jpg`. Verified `test:ai` (9 checks PASS).
  - `2026-11-27`: Generated `ai_01` (*"14 Con Sói Làm Đổi Hướng Cả Dòng Sông"*, Phase 3 `google-flow` `veo3_fast`, 8 shots, VieNeu `Ngọc Huyền`, `39.36s`, `-14.3 LUFS`) through Audio Gate, `--dry-run`, and `--stills-only` (`160 credits` Pro / `80` Ultra, `0` QA issues); added `cc0_cinematic_ambient.wav` (80 BPM felt-piano & cello) to `generate_cc0_audio.py`.
  - `2026-11-27`: Shipped Phase 3 (`engines/ai-video/`) + full Studio UI integration (`studio/` Tab 1, Tab 2, Tab 3 Google Flow Credit workbench, cost confirmation `<dialog>`, `<progress>` clip tracker); verified `test:motion` (8×5 = 0 issues), `test:ai` (9 checks PASS), `tsc --noEmit`, and Studio UI on port `3399`.
  - `2026-11-27`: Shipped `auto_01` (first full Phase 2 Auto A–Z Shorts: *"Cái Bẫy Phí 2% — Kẻ Trộm Ăn Mất 40% Tài Sản"*, `45.24s`, `emerald_wealth`, VieNeu `Hải Đăng`, `cc0_story_marimba.wav`, `-14.0 LUFS` / `-1.0 dBFS`, Blind QA Round 1 PASS); noted `cdn.freesound.org` HTTP 403 on `bgm:fetch` preview downloads.
  - `2026-11-27`: Added **Auto A–Z mode** (`mode: "auto"`, user picks `engine` + topic -> Antigravity auto-chooses duration/style/voice/BGM) to Studio UI + safe CC0 Openverse BGM fetcher (`core/audio/bgm_fetch.ts` -> `npm run bgm:fetch`, `/api/bgm/search`, `/api/bgm/download` + `CREDITS.json`).
  - `2026-11-27`: Added configurable video duration (`15–300s` presets + custom input) across Studio UI (`Tab 1` & `Tab 2`), `STUDIO_BRIEF.json`, `validate_script.ts`, `tts_pipeline.ts`, and `audio_preview.ts` (preserving `<= 59.5s` for default 60s Shorts while unlocking 90s/120s/180s/300s videos).
  - `2026-11-27`: Shipped Local Studio Web Workbench (`studio/server.ts`, `index.html`, `styles.css`, `app.js` -> `npm run studio` on `127.0.0.1:3333`), `workspace/STUDIO_BRIEF.json` + Antigravity 2.0 `ConversationService` bridge, and installed `anthropics/skills` `frontend-design` skill (`.agents/skills/frontend-design/`).
  - `2026-11-27`: Shipped Phase 2 (`engines/hyperframes-remotion/`): `schema.ts`, `easing.js`, `themes.js`, `templates.js`, `stage.html`, `render.ts`, `verify_templates.ts`, plus `validate_script.ts` & `tts_pipeline.ts` Phase 2 schema support; verified `motion_test_01` end-to-end.
  - `2026-11-27`: Shipped `demo_06` (`dimple_golf_lab`); added elevated tiered bleacher guidance for grandstand crowds in Section 3.
  - `2026-11-27`: Enforced mandatory auto-read & auto-update of `workspace/STUDIO_MEMORY.md` across `AGENTS.md` and `viral-video-cloner/SKILL.md` for all new videos, phases, and bug fixes.
