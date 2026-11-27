---
name: viral-video-cloner
description: >-
  Use this skill when the user wants to analyze a reference TikTok/YouTube Shorts channel,
  extract its visual style and script formula, generate Vietnamese or English voiceovers with
  word-level timestamps, render 2D-in-3D or motion-graphics vertical (9:16) videos, or run
  audio mastering (-14 LUFS) and visual QA.
---

# Viral Video Cloner (Option C Hybrid Pipeline)

## Directory Map
- `core/tts/` — Pluggable TTS adapters: local Apache-2.0 **VieNeu-TTS** (`vieneu-tts.ts`, 25 preset voices + `faster-whisper` word alignment, YouTube-safe) and Microsoft Edge TTS (`edge-tts.ts`), both with SHA-256 caching.
- `workspace/assets/` — Clean YouTube Audio Library / CC0 BGM loops (`bgm/`) and transition/beat SFX (`sfx/`).
- `engines/threejs-2d3d/` — Phase 1: 2D stick-figure / procedural characters in 3D Three.js scenes.
- `engines/hyperframes-remotion/` — Phase 2: Motion graphics, explainers, finance & news compositions.
- `engines/ai-video/` — Phase 3: AI cinema video (`google-flow` credits workbench, `veo-api`, `kling-api`, `mock`), SHA-256 clip cache, `--dry-run` cost gate, and ASS karaoke subtitles.
- `engines/postprocess/` — Shared TTS + multi-voice dialogue splitting (`tts_pipeline.ts`), `-30 LUFS` ducked BGM + SFX mixing & `-14 LUFS` mastering (`master.ts`), and QA grids.
- `workspace/references/<channel>/` — Downloaded reference clips (`1080x1920`), transcripts, and `STYLE_SPEC.md` / `SCRIPT_FORMULA.md` / `ASSET_SPEC.json`.
- `workspace/output/<project>/` — Generated voiceovers, scene renders, QA grids, and `final.mp4`.

## Standard 8-Step Workflow
0. **Auto-Load Studio Memory (`workspace/STUDIO_MEMORY.md`):** Automatically read `workspace/STUDIO_MEMORY.md` at the start of every task (new video, phase build, or bug fix) — never wait for the user to ask.
1. **Collect Samples:** Download 10–20 top vertical videos (`1080x1920`) from the target channel using `yt-dlp`.
2. **Deconstruct DNA:** Transcribe with `whisper-cpp` and sample frames with `ffmpeg` to produce `STYLE_SPEC.md`, `SCRIPT_FORMULA.md`, and `ASSET_SPEC.json`.
3. **Script & Storyboard Gate:** Draft the Vietnamese (or English) script matching the formula (`~175–205` Vietnamese words for VieNeu-TTS `1.0x` `<= 59.5s` Shorts, or `~240–270` for fast Edge TTS) and wait for user approval before heavy rendering.
4. **Character Sheet Gate (`bang_nhan_vat.png`):** Run `npm run sheet -- --script <script.json>` to generate the cast sheet (bean torso, variable ink weight, 3D shading, 6 expressions per character) and inspect/approve cast design before 3D rendering.
5. **Audio Gate 0-Video (`audio:preview`):** Run `./scripts/env_node.sh npm run audio:preview -- --script <script.json>` to validate the script, synthesize multi-voice **VieNeu-TTS** + `faster-whisper` timestamps, confirm `shortsSafe: true` (`<= 59.5s`), and master a vocal-first preview (`audio_mastered.mp3`) BEFORE heavy 3D rendering.
6. **Render Scenes:** Route to the active Phase engine (`./scripts/env_node.sh npm run render:2d3d ...` for Phase 1, `render:motion` for Phase 2, `render:ai --dry-run` -> Step 0 Master Anchors (`ai.anchors`, Nano Banana 2 `9:16`) -> `ai:anchors --extract-chain` -> `--stills-only` -> `render:ai` for Phase 3).
   - **Phase 3 Multi-Shot Continuity Rule:** Never generate 4+ independent T2V clips. Pair `ai.anchors` (`Ingredients to Video`, max 3 `@Assets`) with `chain_last_frame` (`Frames to Video` from previous scene's end frame via `npm run ai:anchors -- --extract-chain`), `first_last_frame`, or Google Flow `Scene Builder → Extend`.
7. **Audio Mastering & Remux:** Run `./scripts/env_node.sh npm run master -- --dir <outDir>` to mix `-30 LUFS` sidechain-ducked BGM + cut/beat SFX under `-14.5 LUFS` pre-normalized voiceover, normalizing the final master to **`-14.0 LUFS`** (`TP <= -1.0 dBTP`). For later audio-only edits, run `./scripts/env_node.sh npm run remux -- --dir <outDir> [--check-only]` instead of re-rendering 3D unless drift warrants re-render.
8. **Visual QA & Cross-Chat Memory:** Export `qa_grid.jpg` (`4x4`), inspect rendered frames via `read_file` before delivering `final.mp4`, and **always update `workspace/STUDIO_MEMORY.md`** (append 1 row for any finished episode, and log any bug fixes, workflow upgrades, or Phase/engine changes) so the next fresh chat starts with zero missing context.

## Strict Production Safeguards (Learned from QA)
- **Crowd & Quantity Parity ("Nói sao dựng vậy"):** If the script states *"đông đúc"*, *"đám đông"*, *"nhiều khách"*, or a concrete count (`30 chỗ`, `10 chiếc`), spawn enough visible background walkers/props (`>= 6–10` characters or matching multiples) instead of 1–2 placeholders.
- **Zero-Collision Movement:** Every moving vehicle/walker track must guarantee positive clearance (`car-car` & `car-pedestrian`) across all timestamps (verify deterministically before MP4 render).
- **Content-Driven Pacing & Cast (Never Fixed Shot or Character Count):** Choose the exact number of cuts/shots (`scenes`) and named hero characters (`cast`, e.g., `2–6+` real story roles — never hardcode `5` characters) based organically on what each story actually needs (with `6–10+` background crowd figures when scenes imply crowds).
- **Object & Character Continuity:** Keep props, modifications, armor, damage marks (realistic charcoal/silver metallic craters, never toy polka-dots), and attire consistent from shot 1 to the final shot.
- **Content Approval Gate:** Always share the script narrative + visual beat breakdown for user review before building scenes or rendering MP4.
- **Episode Variety & Anti-Repetition (YouTube YPP Safe):** Diversify hook style (cold-open dialogue / paradox number / everyday mystery / visual reversal), pacing, background color palette, lighting mood, and camera angles across consecutive episodes — never repeat the same hook template or color scheme back-to-back.
- **Blind Director QA Loop (`Option B+`):** Before rendering full MP4 (`./scripts/env_node.sh npm run render:2d3d -- --timeline ... --workers 3`), run `--stills-only` (`stills_qa.jpg` + 0-token `qa_metrics.json`), record rounds via `npm run qa:gate` (`maxRounds = 2` default or `3` for `>= 9` shots), and review via isolated `director-qa` (`.agents/agents/director-qa.md`, zero world-code context). Rounds 1–2 enforce technical (`CRITICAL`) + aesthetic (`MAJOR`) quality; Round 3 waives residual `MAJOR` polish if `CRITICAL == 0`. Upgrade shared helpers/rules on systemic bugs and attach a **Final QA Audit Report** when delivering `final.mp4`.
- **5-Agent Studio Orchestration:** Follow `core/agents/team_routing.json` (`channel-analyst`, `script-architect`, `scene-builder`, `director-qa`, `pipeline-runner`) passing explicit `Model` tiers (`inherit` / `flash` / `flash_lite`) per role in Antigravity and YAML `model` + `effort` frontmatter in Claude Code.
