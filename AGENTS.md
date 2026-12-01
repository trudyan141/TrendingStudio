# Workspace Rules — `TrendingStudio` (Option C Hybrid)

0. **Mandatory Cross-Session Memory (`workspace/STUDIO_MEMORY.md`) — NEVER SKIP:**
   - **Auto-Read on Task Start:** On the VERY FIRST turn of ANY new chat or task — creating a video, scanning viral trends, building/updating a format/engine, adding features, or fixing a bug — **automatically read `workspace/STUDIO_MEMORY.md`** before planning or editing, WITHOUT waiting for the user to remind you.
   - **Mandatory Write-Back Before Completion:** Whenever you create/finish a video, fix a bug, change CLI/workflows, or add/modify a format/engine, **always update `workspace/STUDIO_MEMORY.md`** (Episode Registry, Format Status & Change Log, Commands, or Golden Cheat Sheet) before delivering your final response so every fresh chat inherits complete, accurate state (`< 2K` tokens).

This workspace implements a 3-layer modular AI video production pipeline compatible with both **Antigravity** and **Claude Code**:

1. **Layer 1 — Trend Radar, Reference Analysis & Scripting (`.agents/skills/` & `core/`):**
   - Scan multi-platform trends at **0 tokens** (`npm run trends:scan`, `core/trends/`) across priority (`YouTube Shorts`, `TikTok`, `Bilibili`, `Douyin`) and extended sources (`Reddit`, `Google Trends`, `Weibo`, `Zhihu`, plus URL inspection for Reels/X).
   - Download & extract single viral videos (`npm run trends:inspect` / `core/analyze/inspect_single_video.py`) or reference channels (`yt-dlp` + `faster-whisper` + single `4x4` contact sheet) at 0 tokens before passing compact files to `channel-analyst` (`Model: "flash"`) to emit `VIRAL_DNA.json` or `STYLE_SPEC.md`/`SCRIPT_FORMULA.md`.
   - Save reusable discovered formats into `workspace/formats/registry.json` (`core/formats/registry.ts`) with `matchSignals` + Export/Import Backup so future trend scans auto-tag matching formats at 0 tokens.
2. **Layer 2 — Pluggable Render Engines (`engines/`):**
   - **Hoạt hình 2D trong cảnh 3D (`engines/threejs-2d3d/`):** Procedural 2D characters in 3D scenes with continuous camera drift (0 API cost).
   - **Đồ họa chuyển động & Số liệu (`engines/hyperframes-remotion/`):** Motion graphics, charts, explainers, finance/news templates (0 API cost).
   - **Video AI điện ảnh (`engines/ai-video/`):** Google Flow Credit / Veo 3.1 / Kling AI generation connectors with mandatory cost confirmation gate & multi-shot continuity anchors.
   - **Tauri v2 Desktop Wrapper (`desktop-tauri/`):** Lightweight macOS / Windows / Linux desktop app wrapping `studio/server.ts` with 1-click boot, Always-on-Top monitor HUD, and System Tray.
3. **Layer 3 — Audio, Subtitles & QA (`core/tts/` & `engines/postprocess/`):**
   - Prefer local Apache-2.0 **VieNeu-TTS** (`core/tts/vieneu-tts.ts` via `--engine vieneu`, 25 North/Central/South preset voices + `faster-whisper` word alignment + multi-voice `dialogueActor` split, SHA-256 cached) for commercial/YouTube-safe voiceovers; keep `core/tts/edge-tts.ts` as fast fallback.
   - Mix clean YouTube Audio Library or CC0 BGM (`workspace/assets/bgm/`) normalized independently to **`-30 LUFS`** (`~15.5 dB` below voiceover pre-normalized to `-14.5 LUFS`) with vocal-pocket EQ and sidechain ducking + transition/beat SFX (`workspace/assets/sfx/`), then normalize final master audio to **`-14 LUFS`** (`true peak <= -1.0 dBTP`) via `ffmpeg`.
   - Always generate a `4x4` contact-sheet QA grid and inspect rendered frames before delivering `final.mp4`.
4. **Visual-Narration & Physics Integrity Rules (Mandatory Before Rendering):**
   - **Episode Variety & Anti-Repetition (YouTube YPP Safe):** Diversify pacing, hook motifs, background color palettes, mood lighting, and camera choreography across consecutive episodes — never repeat the same hook formula, color scheme, or fixed camera rhythm two videos in a row.
   - **Crowd / Quantity Parity:** Whenever narration describes a crowd or quantity (*"hành lang đông đúc"*, *"cả thị trấn"*, *"hàng loạt"*, *"tăng gấp đôi"*), render a realistic crowd (`6–10+` staggered figures or exact object multiples) — never 2 isolated people.
   - **Zero-Collision Traffic & Walkers:** Moving cars, planes, and pedestrians must use phase-separated lanes or active yielding so vehicles never clip through each other or pedestrians across all frames.
   - **Visual-First Staging:** Prefer animated 3D objects and crisp `CanvasTexture` vector graphics (`prefabs.js`) over text walls or system Unicode emoji glyphs; keep camera sightlines clear of poles/trees and anchor feet at `y >= 0`.
   - **Content-Driven Shot & Cast Sizing (Never Fixed Cut or Character Count):** Let each story's natural time jumps, location shifts, and actual roles dictate BOTH how many shots (`scenes`, e.g., 5–14) and how many named hero characters (`cast`, e.g., 2–6+) a video uses — never hardcode `6` or `12` cuts or `5` characters.
   - **Object & Character Continuity:** Visual traits established earlier (e.g. wing bullet holes, thin metal patches, armor plates, props, outfits) MUST persist faithfully across all subsequent shots until the story ends. Use realistic metallic/charcoal textures for damage rather than bright polka-dots.
   - **Video AI điện ảnh Multi-Shot Continuity (`ai-video`):** NEVER generate 4+ disconnected Text-to-Video clips. Always define `ai.anchors` (`1–3` Master Anchors for character/environment/prop via Nano Banana 2 / Image mode) + `ai.worldContext`, and assign `aiShot.continuityMode` (`ingredients`, `chain_last_frame`, `first_last_frame`, or `extend`) per cut; extract end-frames with `npm run ai:anchors -- --timeline <timeline.json> --extract-chain`.
5. **Blind Director QA Loop & Guardrails (Option B+ Protocol):**
   - Always render `--stills-only` first (`stills_qa.jpg` + `qa_metrics.json` 0-token Box3/Frustum/Raycast checks) before full MP4 rendering.
   - Invoke the isolated `director-qa` subagent (`.agents/agents/director-qa.md`, read-only blind review passing ONLY `stills_qa.jpg`, `script.json`, and `qa_metrics.json` — never code reasoning).
   - Track rounds deterministically via `npm run qa:gate` (`qa_state.json`): `maxRounds = 2` (or `3` if scenes >= 9). Enforce `CRITICAL + MAJOR` in Rounds 1–2; waive non-blocking aesthetic `MAJOR` issues at Round 3 if `CRITICAL == 0`. Halt immediately if a `CRITICAL` issue repeats across 2 rounds (`Circuit Breaker`).
   - **Self-Upgrade & Final Audit Receipt:** When a systemic error pattern is caught, upgrade `prefabs.js`, `AGENTS.md`, or `validate_script.ts` so future videos never repeat it, and always include a transparent **QA Audit Report** (bugs caught/fixed + any remaining aesthetic notes) alongside `final.mp4`.
6. **5-Agent Studio Routing (`core/agents/team_routing.json` & `.agents/agents/`):**
   - `Coordinator` (main agent) routes tasks through 5 specialized subagents via minimal File Contracts (never forwarding bulky chat history):
     - `channel-analyst` (`Model: "flash"` / Claude `sonnet` + `medium`) -> `STYLE_SPEC.md`, `SCRIPT_FORMULA.md`
     - `script-architect` (`Model: "inherit"` / Claude `opus` + `medium`) -> `CONTENT_PROPOSAL.md`, `script.json`
     - `scene-builder` (`Model: "inherit"` / Claude `sonnet` + `high`) -> `worlds/*.js`, `stills_qa.jpg`, `qa_metrics.json`
     - `director-qa` (`Model: "inherit"` / Claude `opus` + `high`, `Read-Only`) -> JSON verdict (`max 3 issues`)
     - `pipeline-runner` (`Model: "flash_lite"` / Claude `haiku` + `low`) -> `final.mp4`, `qa_grid.jpg`, audio LUFS receipt
7. **Token & Session Efficiency Rules (Mandatory Across Episodes):**
   - **1 Video / 1 Phase = 1 Fresh Chat** *(or run `/compact` between tasks)*: At the start of any new chat/task (video, phase, or bug fix), automatically read `workspace/STUDIO_MEMORY.md` (`<2K` tokens) to inherit all prior episode anti-repetition history, Phase status, bug fixes, 3D/audio golden rules, and CLI workflows without loading old scripts/worlds. Always update `workspace/STUDIO_MEMORY.md` whenever an episode, Phase, feature, or bug fix lands.
   - **Task-Matched Model Selection:** Pick a **High** tier model (`Hydrogen/Neon High` or `Opus`) for new story design / 3D world creation / Blind QA; use **Flash / Medium** when tweaking existing audio/voice/BGM/SFX, running `remux`, adjusting minor coordinates, or driving renders.
   - **Always Lock Native `arm64` Node:** Prefix all CLI commands with `./scripts/env_node.sh` so zsh subshells never fail with `npm not found` or slip into Rosetta `x64` Node.
   - **Audio Gate 0-Video Before 3D Render:** Run `./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json` first and confirm `shortsSafe: true` (`<= 59.5s`) + clear speech BEFORE building/rendering full 3D video.
   - **Smart Drift-Aware Remux (`npm run remux`):** For audio tweaks after `video_raw.mp4` exists, run `./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep> --check-only` first. If `SAFE_REMUX` (`totalDelta <= 0.5s`, `maxSceneDrift <= 0.5s`) or minor drift acceptable to the user, run `npm run remux` (3 seconds, 0 3D re-render) and report exact drifted scenes + `rerenderCommand` so the user decides.
8. **Multi-Mode Execution Parity & Extensible Engine Contracts (Mandatory On Every Engine/Format Change):**
   - `TrendingStudio` supports multiple AI execution modes (`antigravity`, `hybrid`, `gemini_web`, plus future backends like Claude Code / Local MLX / Direct API).
   - **Single Source of Truth (`core/llm/engine_contracts.ts`):** Whenever you upgrade an existing video engine (e.g., Three.js Cinema v2) OR add a brand-new video format/engine, you MUST update or register its contract in `core/llm/engine_contracts.ts` (version, `quickRefPath`, `supportFiles`, `preferredReferenceWorlds`, `hybridTarget`, `promptRules`, `codeContractLines`, `visionQaChecklist`) AND its concise `*_QUICKREF.md` (`< 2K` tokens) so **ALL execution modes** (`Antigravity`, `Hybrid`, `Gemini Web`, and any future backend) automatically stay 100% synchronized with zero prompt drift.
   - Never hardcode engine-specific prompt rules or reference files separately inside `studio/server.ts` or `orchestrator.ts` — always read from `getEngineContract(engineId)` / `resolveExecutionRoute(mode, engineId)`.
