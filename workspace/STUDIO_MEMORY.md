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
- **0-Token Multi-Platform Trend Scan & Single Video Inspection:**
  `./scripts/env_node.sh npm run trends:scan -- --platforms youtube,bilibili,reddit,google_trends --limit 10`
  `./scripts/env_node.sh npm run trends:inspect -- --url "<video_url>"`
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
- **World Contract:** `engines/threejs-2d3d/worlds/<world>.js` exports `createWorld(scene, keyLight)` -> `{ update(t, activeScene, p, liveActors), applyCamera(camType, p, t, camera) }`. Toggle per-shot groups via `stage.visible = activeScene.location === ...`.
- **Valid `characters.js` Enums:** `bodyType`: `tall|chubby|slim|short|normal`; `outfit`: `suit_tie|polo_lanyard|uniform|apron|bomber|sweater|safety_vest|hoodie|cardigan`; `hairStyle`: `none|bob_clip|inventor_tufts|side_part|spiky|bun|curly_crop`. Keep extras in distinct outfits and off hero X lanes; grandstand crowds (`"khán đài"`) go on elevated bleachers (`y >= 0.65`) behind heroes.
- **0-Token `qaKind` Tags:** Tag solids with `userData.qaKind = 'furniture' | 'vehicle' | 'prop'`. Keep actors grounded (`y >= 0`) and inside `9:16` safe margins (`|ndcX| <= 0.82`).
- **Vocal-First Audio Targets (YPP Safe):** Default narrator `Minh Đức` (`1.0x`), distinct VieNeu/Edge voice per `dialogueActor`. Pre-normalized speech `-14.5 LUFS`, BGM `-30 LUFS` sidechain-ducked, final master `-14.0 LUFS` (`TP <= -1.0 dBTP`).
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
- **Trend Radar & Dynamic Format Registry (`core/trends/`, `core/formats/`):** **ACTIVE** — 0-token multi-platform scan (`YouTube Shorts`, `Bilibili`, `TikTok`, `Douyin`, `Reddit`, `Google Trends`, `Weibo`, `Zhihu` + URL inspector), Hot/Outlier/AI/YPP scoring, dynamic format auto-tagging (`workspace/formats/registry.json` + Export/Import Backup), and `trend-scout` skill.
- **Tauri v2 Desktop App (`desktop-tauri/`):** **ACTIVE & BUILT** — Rust `1.100.1` installed; macOS app bundle compiled & verified at `desktop-tauri/src-tauri/target/release/bundle/macos/TrendingStudio.app` (`npm run desktop:dev` / `npm run desktop:build`).
- **Recent Change Log:**
  - `2026-11-28`: Added **On-Demand Topic Summary via Direct Gemini Flash REST API** (`GET/POST /api/trends/topic-summary`, `summarizeTopicViaGemini` in `core/trends/radar.ts`, persistent `workspace/trends/topic_summary_cache.json`): fetches article text (or enables Gemini Google Search grounding for blocked search URLs like Douyin/Weibo), summarizes into the active UI language (`VI` / `EN`) with 3 key points + 1 suggested viral video angle (`Dùng góc này cho Bước 3`), zero Antigravity Agent tokens.
  - `2026-11-28`: Switched optional `👁️ Duyệt chuẩn 16 clip` (`POST /api/trends/vision-audit` in `core/trends/radar.ts` & `studio/server.ts`) from Antigravity Agent (`~125K tokens`) to **Direct Gemini Flash REST API** (`~1.5K–1.8K tokens` per 16-clip `4×4` grid, returning exact `usageMetadata` token receipt, auto-updating `vision_cache.json`); added `Gemini API Key` (with `https://aistudio.google.com/apikey` link) + `Gemini Vision Model` selector (default `gemini-3.5-flash-lite`, plus `gemini-3.8-flash`, `gemini-3.6-flash`, `gemini-3.1-flash-lite`, `gemini-2.5-flash-lite`, `gemini-2.5-flash` + `https://aistudio.google.com/docs/models` link) to `Cài đặt nguồn`.
  - `2026-11-28`: Kept both primary Step-3 buttons always visible side-by-side (`Tạo video mới (Studio sẵn có) →` and `✨ Giao Antigravity code Engine mới`), highlighting the recommended action in orange while allowing one-click override anytime; tucked `+ Lưu thành Dạng Video Mới` under `Tuỳ chọn nâng cao`.
  - `2026-11-28`: Added **0-Token Auto-Translation following UI Language (`VI` / `EN`)** (`POST /api/trends/translate` in `studio/server.ts` with persistent `workspace/trends/translation_cache.json` + automatic Inspector header & Topic Preview translation box in `studio/trends.js` & `studio/styles.css`) so Chinese/Burmese/English/Japanese/Korean trends translate immediately into Vietnamese or English depending on the active UI language.
  - `2026-11-28`: Shipped **Option 3 Hybrid Vision Classifier + Persistent Cache**: upgraded `core/trends/visual_classifier.py` to run **Local Quantized CLIP ViT-B/32 ONNX (`85MB`, `20ms/img`, 0 tokens)** + precomputed 6-class prompt embeddings (`core/trends/models/clip_text_embeds.npz`) separating `ai_3d_pixar`, `anime_donghua`, `faceless_2d_graphic`, `faceless_visual`, and `human_talking_head` across all languages (fixed Burmese TikTok 3D Pixar Fruit Boy from false `10% Người thật quay` → `74% Video AI điện ảnh`); added persistent `workspace/trends/vision_cache.json` so cached clips are never re-analyzed; added opt-in `👁️ Duyệt chuẩn 16 clip (Flash · Tuỳ chọn)` button + `POST /api/trends/vision-audit` (`4×4` grid, ~1.8K tokens only when clicked).
  - `2026-11-28`: Fixed TikTok inline preview (now plays direct TikWM `previewVideoUrl` MP4 via `<video controls>` instead of blank-white TikTok iframe), upgraded Topic Radar preview card to display full topic title + real description/news summary, and simplified Step 3 into **1 Smart Auto-Routed Primary Button** (`Tạo video mới (<Format>) →` when Studio supports the style, or `✨ Giao Antigravity code Engine mới →` when it's a brand-new format; secondary options tucked into collapsible `Tuỳ chọn nâng cao`).
  - `2026-11-28`: Upgraded CGI/3D/Anime vs Real-Human classification in `core/trends/scorer.ts` & `studio/trends.js` (`CGI_ANIME_SIGNALS` + `COPYRIGHT_IP_SIGNALS` + `visualTag` — 3D Donghua/Game PV characters like `《凡人修仙传》` & `《爱的缄默法则》首曝PV` are now tagged `🎭 3D / Anime (IP)` instead of false `👤 Người thật quay`, while indie AI/3D films get boosted); added plain-Vietnamese/English hover tooltips (`attachActionTooltip`) to Step-3 action buttons including `✨ Code Engine mới (Antigravity)` and `+ Lưu thành Dạng Video Mới`.
  - `2026-11-28`: Expanded Trend Radar from 8 to **14/14 Live 0-Key Platforms** (+2 URL-Inspector platforms = 16 total): split **`YouTube Shorts`** (`<= 180s`) and dedicated Tier-1 **`YouTube Dài` (`youtube_long`, 3–60 min explainers/documentaries, no >5m penalty)**, upgraded **`Facebook / Reels`** (0-Key Viral Radar + optional Apify Reels Scraper + `yt-dlp` URL Inspector), and added **`Hacker News`**, **`Toutiao`**, **`Baidu`**, **`V2EX`** (DailyHotApi/NewsNow 0-Key JSON adapters).
  - `2026-11-28`: Added **Inline Video Preview Player** (`buildInlineVideoPreview` in `studio/trends.js`, `studio/styles.css`, `videoUrl` in `core/trends/radar.ts`) right below the Inspector metrics grid: plays local `source.mp4` if extracted, or embeds YouTube (`youtube-nocookie`), Bilibili (`player.bilibili.com`), and TikTok (`tiktok.com/embed/v2`) directly in-app (auto 9:16 vs 16:9, collapsible `<details>`).
  - `2026-11-28`: Added interactive per-row floating tooltips (`#trend-row-tip` in `studio/trends.js` + `studio/styles.css`) on every `~AI XX%` and Monetization (`🟢/🟡/🔴`) badge explaining exact green/gray/red color thresholds and per-video CV/scoring reasons on hover/focus; enforced `Cache-Control: no-store` on `.html/.js/.css` in `studio/server.ts` so UI updates appear immediately on reload.
  - `2026-11-28`: Added **0-Token Computer Vision Thumbnail Classifier** (`core/trends/visual_classifier.py` + 227KB OpenCV Zoo `core/trends/models/yunet.onnx` + Sobel 2D-flatness analyzer) wired into `radar.ts` & `scorer.ts`: automatically separates `human_talking_head` / `human_on_camera` (`👤 Người thật quay`, capped `<= 36%`) from `faceless_2d_graphic` (`🎨 Hoạt hình 2D`, boosted `+28` + auto-matched to Studio formats) and removed ambiguous `'ai'` topic keyword; fixed Google Trends RSS links (`extended.ts` now extracts `<ht:news_item_url>` / `trends.google.com/trends/explore?q=...` — 0 RSS URLs) and strict 11-char YouTube ID validation.
  - `2026-11-28`: Audited & fixed 6 trend-search accuracy bugs: (1) `youtube.ts` compact age parser (`"10y ago"`, `"4d ago"`, `"3mo ago"` no longer fall back to `48h` / `"2 ngày"`), (2) `youtube.ts` Vietnamese view-count parser (`128.387 lượt xem`, `1,4 Tr`, `98 N`), (3) `youtube.ts` enforced `upload_date: 'week'` (fallback `'month'`) + `publishedAfter` (14d) + VPH ranking & `ytsearchdate` without hardcoded `36h` dates, (4) `radar.ts` now replaces refreshed platforms' old cached items instead of keeping stale videos forever, (5) `tiktok.ts` / `douyin.ts` use real timestamps (`createTime`, `event_time`) instead of hardcoded `24h`, (6) `scorer.ts` defaults unknown dates to `720h` (30d) + adds staleness penalty (`>30d` `-12`, `>1y` `-25`) so old videos never fake `Hot 94`.
  - `2026-11-28`: Fixed `AI 85%` false positives in `core/trends/scorer.ts` (Unicode word-boundary signal matching so `'ai'` never matches `captain`/`pain`, conservative 0-token baselines `38` TikTok / `46` other, `<15s` ultra-short clip penalty `-20`, expanded real-life/selfie `LOW_AI_SIGNALS`, stricter `isNewFormatCandidate` & YPP thresholds, and automatic DNA Vision override from `dna_cache/<id>.json` in `radar.ts` + `~AI` / `✓ AI` UI indicator); fixed `.trend-table` `AI & Studio` / `Kiếm tiền` header overlap (`.trend-table thead th > button` + sticky first column header).
  - `2026-11-28`: Optimized `inspect_single_video.py` (prefer fast-decoding `avc1`, 120s hook/pacing cap, `fps=4` scene-cut pass, `-vn` audio extract, `180s` timeout) eliminating 120s timeouts on long AV1 videos; upgraded Tab 1–3 UI with guided Next-Step banners, persistent status pills (`⚪/⏳/✅/❌`), collapsible `<details>` inspection/DNA/CLI reports, and Tab 2/3 action receipts.
  - `2026-11-28`: Added unified real-time loading spinners, global sticky `#studio-activity-bar`, inline progress bars (`studio/progress.js`), XHR upload `%`, and `/api/progress` backend stage streaming across all 4 tabs (`inspect_single_video.py`, `radar.ts`, `registry.ts`, `trends.js`, `app.js`, `agent_graph.js`, `server.ts`); also fixed Step 1 extract button disabling on Topic Radar items.
  - `2026-11-28`: Upgraded Trend Radar to **8/8 0-Key live sources** (`TikWM` public feed for TikTok, `Arctic Shift` + optional free Reddit OAuth for Reddit, `api.zhihu.com` for Zhihu, `youtube.ts` `yt-dlp` fallback on empty Innertube results), expanded `Cài đặt nguồn` modal (`Reddit Client ID/Secret`, `YouTube API Key`, `Douyin/TikTok Docker URL`, `Apify Token`), and made red `0`-result badges clickable to view error details & open settings.
  - `2026-11-28`: Added accessible VI/EN metric tooltips & toggletips (`Views`, `VPH`, `Outlier`, `Engage`, `Hot`, `AI Fit`, `Studio Readiness`, `Monetization`) to Trend Radar table headers and Inspector cards using `popover="hint"` + `interestfor` + CSS Anchor Positioning (`studio/trends.js`, `studio/index.html`, `studio/styles.css`, `studio/i18n.js`).
  - `2026-11-28`: Installed Rust `1.100.1` (`rustup`), built Tauri v2 `TrendingStudio.app` cleanly, added `$HOME/.cargo/bin` to `scripts/env_node.sh`, and wired `✨ Code Engine mới (Antigravity)` button in Tab 1 (`studio/trends.js`, `studio/server.ts`).
  - `2026-11-28`: Upgraded workspace & renamed repo to **`TrendingStudio`** (`trudyan141/TrendingStudio`): shipped **Multi-Platform 0-Token Trend Radar** (`core/trends/` + `core/analyze/inspect_single_video.py`), **Dynamic Format Registry** (`core/formats/registry.ts` with Export/Import Backup + 0-token dynamic auto-tagging), **4-Tab Studio UI overhaul** (Tab 1 `Săn Trend & Phân tích`, merged Tab 2 `Tạo tập mới & Kiểu video`, 5-Step Guided Stepper Tab 3 `Quản lý & Render`, Tab 4 `Agent & Token Live` with new `CLI Trend Radar` `cli-trend` node), removed all `Phase 1/2/3` UI/prompt labels, added `trend-scout` skill, and scaffolded **Tauri v2 Desktop App (`desktop-tauri/`)**.
  - `2026-11-28`: Upgraded Live Agent Delegation Graph (`studio/telemetry.ts`, `agent_graph.js`) with 4 universal tool nodes, `ConversationService/GetConversation` `runState` probing, and cache-miss breakdown.
  - `2026-11-28`: Added Full EN / VI Studio UI i18n (`studio/i18n.js`), showcase thumbnails, `README.md` + `README.vi.md`, and shipped `demo_07` (EN 30s `solar_death_ray`).
