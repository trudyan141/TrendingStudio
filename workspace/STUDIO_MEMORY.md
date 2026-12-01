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
- **QA Gate Tracking:**
  `./scripts/env_node.sh npm run qa:gate -- --action init|record --dir workspace/output/<ep> ...`

---

## 3. 3D, Audio & Trend DNA Golden Cheat Sheet
- **World Contract (Cinema v2 — see `engines/threejs-2d3d/CINEMA_V2_QUICKREF.md`):** `engines/threejs-2d3d/worlds/<world>.js` exports `createWorld(scene, keyLight, cinemaContext)` -> `{ update(t, activeScene, p, liveActors), applyCamera(camType, p, t, camera, pipeline) }`. Use `/lighting_rig.js` (`applyMood`, `enableShadowsRecursive`), `/pbr_textures.js`, `/camera_director.js` (`applyDirectedCamera` multi-cut + 14 `SHOT_PRESETS`). **Multi-Mode Parity:** Register/update any engine upgrade or new format once in `core/llm/engine_contracts.ts` so `Antigravity`, `Hybrid`, `Gemini Web`, and future backends stay 100% in sync.
- **Valid `characters.js` Enums:** `bodyType`: `tall|chubby|slim|short|normal`; `outfit`: `suit_tie|polo_lanyard|uniform|apron|bomber|sweater|safety_vest|hoodie|cardigan`; `hairStyle`: `none|bob_clip|inventor_tufts|side_part|spiky|bun|curly_crop`. Keep extras in distinct outfits and off hero X lanes; grandstand crowds (`"khán đài"`) go on elevated bleachers (`y >= 0.65`) behind heroes.
- **0-Token `qaKind` Tags:** Tag solids with `userData.qaKind = 'furniture' | 'vehicle' | 'prop'`. Keep actors grounded (`y >= 0`) and inside `9:16` safe margins (`|ndcX| <= 0.82`).
- **Vocal-First Audio Targets (YPP Safe):** Default narrator `Minh Đức` (`1.0x`), distinct VieNeu/Edge voice per `dialogueActor` (25 VieNeu Apache-2.0 voices, Custom Morph/Clone, Gemini 3.8 TTS fallback, 6 `ffmpeg` Voice FX, YPP audit). Pre-normalized speech `-14.5 LUFS`, BGM `-30 LUFS` sidechain-ducked, final master `-14.0 LUFS` (`TP <= -1.0 dBTP`).
- **Trend DNA Token Rule:** Always run `trends:scan` & `trends:inspect` at `0 tokens` first; pass ONLY `inspection.json` + `frames_4x4.jpg` + `STUDIO_MEMORY.md` to `channel-analyst` (`Model: "flash"`), caching output in `workspace/trends/dna_cache/<id>.json`.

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
- **Movie Recap & Dub/Localizer (`core/recap/`, `core/dub/`):** **ACTIVE** — `recap:render` + `dub:render` (Demucs-MLX vocals-first + `faster-whisper large-v3-turbo` + native macOS Apple Vision OCR burned-in subtitle fusion & auto-band + 2-Pass visual-context translation with ASR repair, Glossary, `literalMeaning`, and AI QA audit).
- **3-Mode AI Execution (`core/llm/orchestrator.ts`):** **ACTIVE** — `Antigravity` | `Hybrid` | `Gemini Web` (+ Google Flow Playwright auto-sync).
- **Recent Change Log** *(Keep `< 2K` tokens: tối đa 6 dòng mới nhất, mỗi thay đổi 1–2 dòng; log cũ lưu tại `workspace/STUDIO_MEMORY_ARCHIVE.md`)*:
  - `2026-12-01`: Fixed **YouTube Shorts 0-Result Bug & Reddit Video `🎬 CLIP` Missing Inline Player (`core/trends/providers/{youtube.ts,extended.ts}`, `studio/trends.js`)**: omitted `upload_date`/`prioritize` on `type: 'shorts'` Innertube queries (which returned 0 items when combined), dropped `prioritize: 'popularity'` on `<3m` short video slots, added `LockupView` + `ShortsLockupView` `accessibility_text`/vertical-thumb parsing and `sp=EgQQARgB` `yt-dlp` fallback; extracted `previewVideoUrl` (`reddit_video.fallback_url` / `v.redd.it` `CMAF_360.mp4` + `DASH_360.mp4` fallback + `streamable.com` embed) and added dedicated `🎬 CLIP` fallback card in `buildInlineVideoPreview`.
  - `2026-12-01`: Fixed **Gemini Web Dub Translate Reload Loop & Infinite Loading (`core/llm/{gemini_web.ts,gemini_web_selectors.ts,orchestrator.ts}`, `studio/{server.ts,dub.js}`)**: tightened `STOP_BUTTON_SELECTORS`, added `model-response` action-bar & JSON/idle completion fallbacks (stops hanging when Chrome finishes), switched multi-batch dubbing to balanced `<=65`-line chunks with `followUp: true` (1 single chat, zero reloads), made QA opt-in on-demand, and converted `/api/dub/translate` + `/api/dub/qa` to async `opId` polling.
  - `2026-12-01`: Fixed **Bilibili/TikTok `yt-dlp` `[Errno 54] Connection reset by peer` (`core/analyze/inspect_single_video.py`, `core/recap/recap_store.ts`)**: added `--force-ipv4`, `--retries 4`, `--retry-sleep 2`, `--socket-timeout 25`, automatic `--impersonate chrome` (via `curl_cffi`) for Bilibili/TikTok/Douyin URLs, and transient reset retry wrapper.
  - `2026-12-01`: Fixed **YouTube Shorts `yt-dlp` Fallback Error (`core/trends/providers/youtube.ts`)**: replaced removed `ytsearchdate<N>:` scheme with `ytsearch<N>:` (unsupported in `yt-dlp 2026.11.23` where only `YoutubeSearchIE` exists) and switched default short fallback query to `#shorts` so `yt-dlp` fallback returns real Shorts instead of long tutorials.
  - `2026-12-01`: Upgraded **Dub/Localizer Accuracy & Non-Native Verification QA (`core/analyze/{extract_dub.py,macos_ocr.swift}`, `core/dub/dub_store.ts`, `core/llm/orchestrator.ts`, `engines/postprocess/dub_pipeline.ts`, `.agents/skills/video-localizer/SKILL.md`, `studio/{server.ts,dub.js,styles.css}`)**: Demucs vocals-first + `faster-whisper large-v3-turbo` + word-timestamp splitting + 0-token native macOS Apple Vision OCR burned-in subtitle verification & auto-detected `band`, chunked 2-Pass visual-context translation (`frames_4x4.jpg` + ASR homophone repair + Glossary + per-line `literalMeaning`), `POST /api/dub/qa` AI audit/auto-fix, and UI QA/Glossary/Risk-filter diagnostics.
  - `2026-12-01`: Added **1-Click Voice Sample Play Button (`▶` / `⏹`) Across All Voice Selectors (`studio/voice_preview.js`, `studio/{index.html,styles.css,app.js,dub.js,recap.js,server.ts}`)**: shared singleton audio player + client URL cache calling `POST /api/tts/preview` wired into Tab 2 (`#f-voice`), Tab 3 Episode Inline Editor, Dub/Localizer (`SPEAKER_*`), and Movie Recap (`voiceSel`).
