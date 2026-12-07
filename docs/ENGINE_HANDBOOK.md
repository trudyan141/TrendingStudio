# TrendingStudio Engine & Developer Handbook

Tài liệu tham chiếu chi tiết cho kiến trúc 3 tầng, Blind QA, Subagent Routing và Engine/UI Parity (đã tách từ `AGENTS.md` để giảm overhead prompt ở mọi phiên tạo video).

1. **Layer 1 — Trend Radar, Reference Analysis & Scripting (`.agents/skills/` & `core/`):**
   - Scan multi-platform trends at **0 tokens** (`npm run trends:scan`, `core/trends/`) across priority (`YouTube Shorts`, `TikTok`, `Bilibili`, `Douyin`) and extended sources (`Reddit`, `Google Trends`, `Weibo`, `Zhihu`, plus URL inspection for Reels/X).
   - Download & extract single viral videos (`npm run trends:inspect` / `core/analyze/inspect_single_video.py`) or reference channels (`yt-dlp` + `faster-whisper` + single `4x4` contact sheet) at 0 tokens before passing compact files to `channel-analyst` (`Model: "flash"`) to emit `VIRAL_DNA.json` or `STYLE_SPEC.md`/`SCRIPT_FORMULA.md`.
   - Save reusable discovered formats into `workspace/formats/registry.json` (`core/formats/registry.ts`) with `matchSignals` + Export/Import Backup.

2. **Layer 2 — Pluggable Render Engines (`engines/`):**
   - `engines/threejs-2d3d/`: Procedural 2D characters in 3D scenes with continuous camera drift (0 API cost).
   - `engines/hyperframes-remotion/`: Motion graphics, charts, explainers, finance/news templates (0 API cost).
   - `engines/shadiao-bear/`: Hoạt hình Gấu / Truyện 2D-in-2.5D với 1-Thread Story Bible Gemini Web paint, Neck-Pivot, Sakuga VFX & lip-sync.
   - `engines/ai-video/`: Google Flow Credit / Veo 3.1 / Kling AI generation connectors with cost confirmation & multi-shot continuity (`ai.anchors` + `continuityMode`: `ingredients`, `chain_last_frame`, `first_last_frame`, `extend`, plus `npm run ai:anchors -- --timeline <timeline.json> --extract-chain`).
   - `desktop-tauri/`: Lightweight macOS / Windows / Linux Tauri v2 wrapper around `studio/server.ts`.

3. **Layer 3 — Audio, Subtitles & QA (`core/tts/` & `engines/postprocess/`):**
   - Prefer local Apache-2.0 **VieNeu-TTS** (`core/tts/vieneu-tts.ts`, 25 voices + `faster-whisper` word alignment + multi-voice `dialogueActor` split, SHA-256 cached); `core/tts/edge-tts.ts` as fast fallback.
   - Mix clean YouTube Audio Library / CC0 BGM (`workspace/assets/bgm/`) normalized to `-30 LUFS` (vocal-pocket EQ + sidechain ducking under `-14.5 LUFS` voice) + SFX (`workspace/assets/sfx/`), master final audio to `-14 LUFS` (`true peak <= -1.0 dBTP`) via `ffmpeg`.

4. **Visual-Narration, Blind QA & Routing:**
   - Episode Variety & Anti-Repetition (YouTube YPP Safe); Crowd / Quantity Parity (6–10+ staggered figures); Zero-Collision Traffic & Walkers; Visual-First Staging; Content-Driven Shot & Cast Sizing; Object & Character Continuity.
   - Option B+ Blind QA (`qa:gate`): `maxRounds = 2` (or `3` if scenes >= 9), enforce CRITICAL + MAJOR, Circuit Breaker if CRITICAL repeats across 2 rounds.
   - Subagent Routing (`core/agents/team_routing.json` & `.agents/agents/`): `channel-analyst` (`flash`), `script-architect` (`opus`), `scene-builder` (`sonnet`), `director-qa` (`opus` Read-Only), `pipeline-runner` (`flash_lite`). Note: for `shadiao-bear` episode creation, 1-Turn inline Flash (`WRITER_PACK_COMPACT`) replaces multi-agent/multi-turn loops.

5. **Multi-Mode Execution Parity & Tab 3 Manage/Edit Parity (`core/llm/engine_contracts.ts`):**
   - Single Source of Truth in `core/llm/engine_contracts.ts`: register `version`, `quickRefPath`, `supportFiles`, `promptRules`, `codeContractLines`, `visionQaChecklist`, `manageEditor` (`configFields`, `sceneFields`, `forkEndpoint`, `storageRoot`), and run `./scripts/env_node.sh npm run check:parity` + `npx tsc --noEmit` on every engine/format change.
   - Standalone studios (`dedicated_module` like `localized-dub`, `movie-recap`) share 1 mountable UI module between Tab 1/2 Create and Tab 3 Manage; `script.json` engines use schema-driven `studio/episode_editor.js`; old MP4s stay untouched via `_v2`/`--new-version`.
