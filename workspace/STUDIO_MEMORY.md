# `TrendingStudio` Studio Memory (Read Once Per New Chat)

> **Purpose:** Gives any fresh chat complete production context in `< 2K` tokens so you never need a 300K chat. **Auto-read on every new task** (video, trend scan, format build, or bug fix) and **always update before finishing**.

---

## 1. Episode Registry (Anti-Repetition Check Before Scripting)
Never repeat the previous episode's hook motif, shot/cast count, or color palette back-to-back.

| Episode | Topic | World / Format | Shots / Cast | Hook Motif | Lighting & Color Palette | Audio / BGM |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| `demo_01..02` | Crossing / Naked Street | `naked_street` *(2D-in-3D)* | 6 / 5 | Paradox city sign | Bright green park / asphalt street | Edge TTS (`vi-VN`) |
| `demo_03` | WWII Survivorship Bomber | `survivor_bomber` *(2D-in-3D)* | 12 / 5 | Counter-intuitive red-dot myth | Military hangar / sunny airfield sky | Edge TTS (`vi-VN`) |
| `demo_04` | Houston Airport 6x Walk | `airport_baggage_walk` *(2D-in-3D)* | 8 / 4 | Stat-contrast crowd hook | Cool sky-blue glass & steel | Edge TTS (`vi-VN`) |
| `audio_test_01` | Michelin Tire Stars | *(audio-only)* | 6 / 2 | Cold-open diner question | — | VieNeu + `cc0_curious_lofi.wav` |
| `demo_05` | Rat Bounty / Cobra Effect | `rat_bounty_town` *(2D-in-3D)* | 7 / 3 | Sunset bakery panic cold-open | Warm brick sunset / amber cellar / coral dusk | VieNeu (`Minh Đức` + 3 chars) + `cc0_upbeat_bounce.wav` |
| `demo_06` | Golf Ball Dimples Paradox | `dimple_golf_lab` *(2D-in-3D)* | 9 / 4 | Paradox hammer denting smooth ball | Dawn emerald turf / indigo-violet wind tunnel / floodlit green | VieNeu (`Minh Đức` + 4 chars) + `cc0_curious_lofi.wav` |
| `auto_01` | 2% Fee Trap (40% Wealth Lost) | `motion:emerald_wealth` *(Motion Data)* | 8 / 0 | Reverse compound stat hook (`40%`) | Deep emerald wealth / gold `#eab308` & mint `#34d399` | VieNeu (`Hải Đăng`) + `cc0_story_marimba.wav` |
| `ai_01` | 14 Wolves Reshaped Rivers | `ai:cinematic_doc` *(AI Cinema)* | 8 / 0 | Scale-paradox aerial canyon mystery | Slate-ochre canyon -> frosty pine dawn -> alpine sunrise | VieNeu (`Ngọc Huyền`) + `cc0_cinematic_ambient.wav` |
| `ai_02` | Fresnel Lighthouse Lens (30s Continuity) | `ai:noir_thriller` *(AI Cinema)* | 5 / 1 | Tiny flame 40km storm paradox | Stormy teal dusk vs warm amber oil lamp & crystal prism | VieNeu (`Thiền Tâm Đức`) + `cc0_curious_lofi.wav` |
| `demo_07` | $2B Concave Skyscraper Death Ray *(EN 30s)* | `solar_death_ray` *(2D-in-3D)* | 5 / 3 *(+8 crowd)* | Melting car mirror cold-open | Midday London brick & amber glare -> brushed louver shade | Edge (`en-US` 4 voices) + `cc0_ov_pizzicato_intrigue.mp3` |

---

## 2. 1-Click Commands (Always Run Through `./scripts/env_node.sh`)
- **0-Token Multi-Platform Trend Scan, Single Video Inspection, Dub/Sub & Movie Recap:**
  `./scripts/env_node.sh npm run trends:scan -- --platforms youtube,bilibili,reddit,google_trends --limit 10`
  `./scripts/env_node.sh npm run trends:inspect -- --url "<video_url>"`
  `./scripts/env_node.sh npm run dub:render -- --project workspace/dub/<dub_id>/dub_project.json [--check-only]`
  `./scripts/env_node.sh npm run recap:resolve-clips -- --project workspace/recap/<recap_id>/recap_project.json`
  `./scripts/env_node.sh npm run recap:render -- --project workspace/recap/<recap_id>/recap_project.json`
- **Pre-Render Audio Gate (0 video tokens — validate + VieNeu/Edge TTS + `<59.5s` Shorts check + `-14 LUFS`):**
  `./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json`
- **Hoạt hình 2D trong cảnh 3D (`threejs-2d3d`):**
  `./scripts/env_node.sh npm run sheet -- --script workspace/output/<ep>/script.json`
  `./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --stills-only`
  `./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --workers 3 && ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>`
- **Đồ họa chuyển động & Số liệu (`hyperframes-remotion`):**
  `./scripts/env_node.sh npm run test:motion`
  `./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --stills-only`
  `./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --workers 3 && ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>`
- **Video AI điện ảnh (`ai-video` — Google Flow Credit / Veo 3.1 / Kling / Mock):**
  `./scripts/env_node.sh npm run test:ai`
  `./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --dry-run`
  `./scripts/env_node.sh npm run ai:anchors -- --timeline workspace/output/<ep>/timeline.json [--extract-chain]`
  `./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --stills-only`
  `./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json [--confirm-paid | --provider mock | --allow-placeholder] && ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>`
- **Studio Web UI & Tauri v2 Desktop App (`http://127.0.0.1:3333` — 4 Tabs: Săn Trend & DNA, Tạo tập & Kiểu video, Stepper Quản lý & Render, Agent & Token Live):**
  `./scripts/env_node.sh npm run studio`
  `./scripts/env_node.sh npm run desktop:dev` *(or `desktop:build` once Rust `rustup` is installed)*
- **Tìm & Tải nhạc nền CC0 mới / Fast Audio Remux:**
  `./scripts/env_node.sh npm run bgm:fetch -- --query "<mood tiếng Anh>" [--search-only]`
  `./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep> [--check-only] [--bgm <track>] [--bgm-lufs -30]`
- **QA Gate Tracking & Tab 3 Engine Parity Guard:**
  `./scripts/env_node.sh npm run qa:gate -- --action init|record --dir workspace/output/<ep> ...`
  `./scripts/env_node.sh npm run check:parity` *(0-token check: enforces every engine/format has Tab 3 Edit + non-destructive `_v2` fork)*

---

## 3. 3D, Audio & Trend DNA Golden Cheat Sheet
- **World Contract (Cinema v2 — see `engines/threejs-2d3d/CINEMA_V2_QUICKREF.md`):** `engines/threejs-2d3d/worlds/<world>.js` exports `createWorld(scene, keyLight, cinemaContext)` -> `{ update(t, activeScene, p, liveActors), applyCamera(camType, p, t, camera, pipeline) }`. Use `/lighting_rig.js` (`applyMood`, `enableShadowsRecursive`), `/pbr_textures.js`, `/camera_director.js` (`applyDirectedCamera` multi-cut + 14 `SHOT_PRESETS`). **Multi-Mode Parity:** Register/update any engine upgrade or new format once in `core/llm/engine_contracts.ts` so `Antigravity`, `Hybrid`, `Gemini Web`, and future backends stay 100% in sync.
- **Valid `characters.js` Enums:** `bodyType`: `tall|chubby|slim|short|normal`; `outfit`: `suit_tie|polo_lanyard|uniform|apron|bomber|sweater|safety_vest|hoodie|cardigan`; `hairStyle`: `none|bob_clip|inventor_tufts|side_part|spiky|bun|curly_crop`. Keep extras in distinct outfits and off hero X lanes; grandstand crowds (`"khán đài"`) go on elevated bleachers (`y >= 0.65`) behind heroes.
- **0-Token `qaKind` Tags:** Tag solids with `userData.qaKind = 'furniture' | 'vehicle' | 'prop'`. Keep actors grounded (`y >= 0`) and inside `9:16` safe margins (`|ndcX| <= 0.82`).
- **Vocal-First Audio Targets (YPP Safe):** Default narrator `Minh Đức` (`1.0x`), distinct VieNeu/Edge voice per `dialogueActor` (25 VieNeu Apache-2.0 voices, Custom Morph/Clone, Gemini 3.8 TTS fallback, 6 `ffmpeg` Voice FX, YPP audit). Pre-normalized speech `-14.5 LUFS`, BGM `-30 LUFS` sidechain-ducked, final master `-14.0 LUFS` (`TP <= -1.0 dBTP`).
- **Trend DNA Token Rule:** Always run `trends:scan` & `trends:inspect` at `0 tokens` first; pass ONLY `inspection.json` + `frames_4x4.jpg` + `STUDIO_MEMORY.md` to `channel-analyst` (`Model: "flash"`), caching output in `workspace/trends/dna_cache/<id>.json`.
- **Active Gemini 3.x Model Stack (NEVER default to legacy `gemini-2.5-*`):** Read dynamically via `readTrendSettings().geminiVisionModel` (`#set-gemini-model`): **Text/Vision default `gemini-3.5-flash-lite`** (chain: `gemini-3.8-flash` | `gemini-3.6-flash` | `gemini-3.1-flash-lite`); **Nano Banana 2 Image: `gemini-3.1-flash-image`** (or free `Gemini Web` / `Google Flow`); **TTS: `gemini-3.8-flash-tts` / `gemini-3.8-flash-lite-tts`**.

---

## 4. Token-Saving Model & Session Rules
1. **1 Video / 1 Feature = 1 Fresh Chat** (or `/compact` between tasks).
2. **Pick Model by Task:** Use `High` (`Neon High` / `Opus`) for new story design, 3D world creation, or Blind QA; use `Flash` for Trend DNA decoding (`channel-analyst`), audio/BGM/remux tweaks, or minor edits; `pipeline-runner` stays `flash_lite`.
3. **Never Re-render Blindly:** Clear `audio:preview` before visual render; run `remux --check-only` after audio tweaks.

---

## 5. Engine & Format Status + Change Log (Auto-Update)
- **Hoạt hình 2D trong cảnh 3D (`engines/threejs-2d3d/`):** **ACTIVE** — 7 episodes shipped (`demo_01..07`, VI + EN).
- **Đồ họa chuyển động & Số liệu (`engines/hyperframes-remotion/`):** **ACTIVE** — 8 templates × 5 themes + 0-token DOM QA (`auto_01` shipped).
- **Video AI điện ảnh (`engines/ai-video/`):** **ACTIVE** — Google Flow Credit default + Veo 3.1 + Kling + Mock + multi-shot continuity (`ai_01..02` shipped).
- **Trend Radar & Dynamic Format Registry (`core/trends/`, `core/formats/`):** **ACTIVE** — Video-First 0-token multi-platform scan (`YouTube Shorts`, `YouTube Long >3m` all genres, `TikTok`, `Bilibili`, `Reddit Video`, optional Docker `Douyin`, plus opt-in text radar), true cursor **Load More** (`POST /api/trends/load-more`), 15+ countries + `ALL/TIER1/ASIA` + per-platform region overrides, 13 built-in + custom saved niches, 0-token Niche Explorer (YouTube Autocomplete + Icon Method scorer), Cache Stats/Clear UI, and `docker-compose.trend-api.yml`.
- **Tauri v2 Desktop App (`desktop-tauri/`):** **ACTIVE & BUILT** — Rust `1.100.1` installed; macOS app bundle compiled & verified at `desktop-tauri/src-tauri/target/release/bundle/macos/TrendingStudio.app` (`npm run desktop:dev` / `npm run desktop:build`).
- **Movie Recap & Dub/Localizer (`core/recap/`, `core/dub/`):** **ACTIVE (v2/v3)** — `recap:render` + `recap:resolve-clips` + `dub:render` (Demucs-MLX vocals-first + `faster-whisper large-v3-turbo` `word_timestamps` + Apple Vision OCR + F0 speaker split + `[MM:SS]` contact sheet + 6x-compressed `timeline_digest.txt` + 2-call Story Bible/Style Bible/Reflection Director + 0-token Local Multi-Clip Visual Matcher & Linter).
- **3-Mode AI Execution (`core/llm/orchestrator.ts`):** **ACTIVE** — `Antigravity` | `Hybrid` | `Gemini Web` (+ Google Flow Playwright auto-sync).
- **Recent Change Log** *(Keep `< 2K` tokens: tối đa 6 dòng mới nhất, mỗi thay đổi 1–2 dòng; log cũ lưu tại `workspace/STUDIO_MEMORY_ARCHIVE.md`)*:
  - `2026-12-02`: Redesigned **AI Thumbnail Studio v2 (`core/llm/{gemini_web,gemini_web_selectors}.ts`, `core/thumbnail/{types,store,director,ai_image}.ts`, `core/thumbnail/frame_miner.py`, `studio/{thumbnail,server,styles}.*`, `.agents/skills/thumbnail-director/SKILL.md`)**: fixed Quill prompt-loss bug (`fillGeminiPromptBox` + `waitForAttachmentsReady` + full-size 2K+ download hook) on Gemini Web; switched to **Prompt-First Non-Designer UX** with unified Config + Content Composer (6 languages `vi/en/zh/ja/ko/es`, full `premise`/`storyArc`/`verifiedFacts`/`characterAliases`/`narrationText` extraction + `defaultHookCaption`, `✨ AI Gợi ý Content` Title+Hook+Concept+Hashtags, `ai_text`/`leave_space`/`no_text` modes ensuring `ai_text` never drops hook text even when blank, strict Clip-Fidelity visual grounding attaching both 4×4 `clip_story_grid.jpg` + Hero Frame), **Conversational AI Edit** (`POST /thumbnail/edit` attaching clip refs + quick-fix chips), **Antigravity Bridge + Copy Bundle** (`scan-antigravity`), and non-destructive **`versions.json`** History Strip + Before/After Compare Slider + ⭐ Star guard.
  - `2026-12-02`: Added **Viral Thumbnail Studio in Tab 3 (`core/thumbnail/{types,ctr_linter,director,ai_image,store}.ts`, `core/thumbnail/frame_miner.py`, `core/llm/gemini_web.ts`, `core/subtitles/fonts.ts`, `studio/{thumbnail.js,server.ts,app.js,styles.css}`, `.agents/skills/thumbnail-director/SKILL.md`)**: 0-token Smart Frame Miner + grab-current-frame + cross-platform Subject Cutout (**Apple Vision macOS ~486ms** / **`rembg` ONNX Win-Linux** + GrabCut fallback) + OpenCV watermark/subtitle inpaint; ultra-low-token (~125 in / ~185 total tok + SHA-256 cache) 3 A/B/C Caption Bets (`gemini-3.5-flash-lite` Free/Paid API, Gemini Web, Offline); optional Nano Banana 2 Remaster/Outpaint (`gemini-3.1-flash-image` BYOK + 1-click free Gemini Web fallback, checkbox OFF by default); 8 viral archetypes, 3 new bold VI display fonts (`Anton`, `Oswald`, `Barlow Condensed ExtraBold`), 6 platforms + Custom `W×H` + Safe Zone Overlay + 0-token Live CTR Linter + Mobile `168px` & Feed Simulator + `<2MB` auto-compress & 4-platform batch export. Added Rule 10 (Gemini 3.x Model Stack Guardrail) to `AGENTS.md` & `STUDIO_MEMORY.md`.
  - `2026-12-02`: Fixed **Tab 3 New-Version (`🆕 Tạo bản mới (Phân tích lại)`) & Clone UX (`studio/{app.js,index.html,styles.css,recap.js,dub.js}`)**: added `focusEpisode()` so switching to a newly created or forked `_v2` auto-clears conflicting `epFilter` (like `status: 'rendered'`), persists UI state, and scrolls it into view; added `#ep-media-empty` placeholder card when `!vSrc` explaining remaining steps (`Step 2 AI Script → Step 3 Render`) + 2-way `⬅️ Xem lại bản cũ` / `➡️ Mở bản mới` (`makeParentJumpBtn` + `makeChildJumpBtns`) across Recap/Dub/Script banners; tracked `__closed_<id>` collapse state and removed duplicate `studio:episodes-changed` race on `onCreatedVersion`.
  - `2026-12-02`: Added **Universal Tab 3 Edit Parity & Future-Proof Engine Contract Guard (`core/llm/engine_contracts.ts`, `studio/{episode_editor.js,server.ts,app.js,index.html,styles.css}`, `scripts/check_engine_parity.ts`, `package.json`, `AGENTS.md`)**: extended `EngineContractSpec` with mandatory `manageEditor` (`dedicated_module` for Dub/Recap + schema-driven `script_studio` for 3D/Motion/AI/future engines); built `studio/episode_editor.js` (`mountEpisodeEditor`) with dynamic config/scene/cast/anchor/AI-upgrade/raw-JSON editing + non-destructive `POST /api/episodes/:id/clone` (`_v2`, `_v3`) & `POST /api/episodes/:id/ai-edit-prompt`; served `/api/overview` `engineContracts` + `worlds` + `sfxTracks` and auto-served `studio/*.js`; added `npm run check:parity` (23 assertions) + **AGENTS.md Rule 9** so future video formats & creation upgrades never miss Tab 3 editing.
  - `2026-12-02`: Upgraded **Tab 3 Manage & Render for Old Dub v3 & Movie Recap v2 Videos (`core/{dub/dub_store,recap/recap_store,recap/types,llm/orchestrator}.ts`, `engines/postprocess/dub_pipeline.ts`, `studio/{server,app,dub,recap,styles}.*`)**: embedded full Dub v3 Editor (`mountDubPanel` `manageMode` with live JASSUB/Canvas preview, 13 fonts, 9 FX, LRCLIB, Translation v3) in Tab 3; added non-destructive **`🆕 Tạo bản mới (Phân tích lại)`** & **`📋 Nhân bản sang tập mới`** (`POST /api/{dub,recap}/new-version` -> `_v2`, `_v3` sharing cached `source.mp4` with 0% impact on old versions); added smart content-based collapsible `<details>` for manual segments/storyboard/warnings/re-extract; synced `selectedVersion` across Tab 3 & embedded editors; fixed `extractRecap` config update & unrendered Dub `DELETE`.
  - `2026-12-02`: Upgraded **Movie Review & Recap Studio v2 (`core/analyze/extract_recap.py`, `core/recap/{types,recap_matcher,recap_director,recap_store}.ts`, `engines/postprocess/recap_pipeline.ts`, `studio/{server.ts,recap.js,styles.css}`, `.agents/skills/movie-recap/SKILL.md`, `package.json`)**: adaptive Demucs vocals-first (`<=20m`) + `whisper large-v3-turbo` (`word_timestamps`, `initial_prompt`) + Apple Vision OCR + F0 speaker split + `[MM:SS]` timestamped contact sheet + 6.4x-compressed `timeline_digest.txt`, token-optimized 2-call Director (4 Style Bibles, `sourceGenre`, `customAngle`, `Pro/Fast` mode, Gemini 3.x routing), 0-token Local Multi-Clip Visual Matcher & Linter (`npm run recap:resolve-clips`), TTS-first multi-clip B-roll montage + SFX + Vietnamese font subtitles & Rating Card, and Studio UI Story Bible/Ads/Re-Polish panel.
