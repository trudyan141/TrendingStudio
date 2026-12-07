**English** | [Tiếng Việt](README.vi.md)

# TrendingStudio — Multi-Platform Trend Radar & Agentic AI Video Studio

> A modular **Hybrid AI Video Studio** compatible with **Antigravity**, **Claude Code**, and **Tauri v2 Desktop (macOS / Windows / Linux)** for discovering viral trends across platforms, decoding their winning DNA at minimal token cost, and producing original `9:16` (`1080x1920`) or `16:9` (`1920x1080`) videos (8s–1200s / 20 min) in **English (`en`)** or **Vietnamese (`vi`)** with **`-14 LUFS` broadcast audio mastering** and **Blind Director QA**.

---

## Architecture Overview

```mermaid
flowchart LR
    TR["Trend Radar (0-Token)\nYouTube, TikTok, Bilibili, Douyin,\nReddit, Google Trends, Weibo, Zhihu"] --> INSP["0-Token Local Extract\nyt-dlp + faster-whisper + 4x4 Grid"]
    INSP --> DNA["channel-analyst (Flash)\nDecode VIRAL_DNA + 3 New Topics"]
    DNA --> AG["Audio Gate (0-Video)\nVieNeu-TTS (VI) / Edge Neural (EN)"]

    AG --> E1["2D-in-3D Animation\nThree.js + Playwright ($0 API)"]
    AG --> E2["Motion Graphics & Data\nHTML/CSS/SVG/Canvas ($0 API)"]
    AG --> E3["AI Cinema Video\nGoogle Flow Credit / Veo 3.1 / Kling"]

    E1 --> QA["Stills QA & Blind Director\nBox3/Raycast/DOM + director-qa"]
    E2 --> QA
    E3 --> QA

    QA --> L3["Mastering & Remux\n-30 LUFS Ducked BGM + SFX -> -14 LUFS MP4"]
    AG -. "Live SSE Telemetry" .-> MON["Tab 4 & /monitor\nAnimated SVG Graph + Token HUD"]
```

### Core Highlights
- **0-Token Multi-Platform Trend Radar & Dynamic Format Registry:**
  - Scans **Priority** (`YouTube Shorts` via `youtubei.js` 0-key + channel Outlier Score, `Bilibili`, `TikTok` Creative Center, `Douyin` Hotboard + optional Docker connector) and **Extended** sources (`Reddit`, `Google Trends`, `Weibo`, `Zhihu`, plus direct URL inspection for Reels/X).
  - Scores **Views, VPH, Outlier Score, Engagement Rate, Hot Score**, **2-layer AI + Studio Readiness** (auto-matching both built-in engines and any custom formats you save into `workspace/formats/registry.json`), and **YouTube YPP / TikTok monetization safety**.
  - **Backup & Restore:** Export/Import your discovered custom video format library (`trendingstudio-formats-backup.json`).
- **Production Engines & Dedicated Studios:**
  1. **2D-in-3D Animation (`engines/threejs-2d3d/` v5.8):** Procedural 2D/3D characters in declarative `WORLD-DSL` scenes with **19 Storytelling Styles (`S0` + `A1–A9` + `B1–B9`)**, `state_plate_25d` compositor, Frozen DNA, Organic Whiteboard, Voxel/Pixel stages, multi-voice dialogue, and Chaptered DSL up to **1200s (20 min)** (`$0` API cost).
  2. **Shadiao Bear / 2D-in-2.5D (`engines/shadiao-bear/` v3.0):** Story-thread 2D-in-2.5D comic & animated fiction (`SHADIAO-DSL`) with 1-Thread Gemini Web paint, Neck-Pivot rig, Sakuga VFX, and lip-sync up to **1200s** (`$0` API cost).
  3. **Motion Graphics & Data (`engines/hyperframes-remotion/` v2.0):** Declarative `MOTION-DSL` templates & themes for finance, charts, comparisons, and news explainers up to **1200s** (`$0` API cost).
  4. **AI Cinema Video (`engines/ai-video/`):** Google Flow Credit (`$0` API default), Veo 3.1 API, Kling API, or Mock with multi-shot consistency anchors (`ai.anchors`, `chain_last_frame`, `first_last_frame`) and ASS karaoke captions.
  5. **Localized Dub (`v3.0`) & Movie Recap (`v2.0`):** Diarized translation/dubbing (`dub:render`) and film commentary storyboard/clip matching (`recap:render`).
- **4-Tab Studio UI + Tauri v2 Desktop App (`desktop-tauri/`):**
  - **Tab 1 (`Trend Radar & DNA`):** Multi-platform filters, sortable table, pagination, 0-token local extract, Flash DNA decoding, Save New Format, and 1-click remix.
  - **Tab 2 (`Create & Formats`):** Unified format library + live 9:16 preview monitor + Auto A–Z / Manual brief builder.
  - **Tab 3 (`Manage & Render`):** Guided 5-step visual Stepper with clear next-step highlighting and collapsed advanced options (`remux`, `dry-run`).
  - **Tab 4 (`Agent & Token Live`):** Animated SVG graph showing `CLI Trend Radar` (`cli-trend`, 0-token), `channel-analyst` (`Flash`), subagents, cache-miss spikes, and replay.
  - **Tauri v2 Desktop Wrapper (`desktop-tauri/`):** 1-click desktop app for macOS / Windows / Linux with Always-on-Top HUD pin, System Tray, and auto-managed backend.

---

## Installation & Setup

### 1. Prerequisites
- **macOS**, **Windows**, or **Linux**
- **Node.js `>= 20`** (`./scripts/env_node.sh` locks native `arm64` Node on Apple Silicon)
- **Python `3.11+`** (for `yt-dlp`, `faster-whisper`, and optional local VieNeu-TTS)
- **Google Chrome** or **Microsoft Edge** (for headless `playwright-core` rendering)

### 2. Install Node & Python Dependencies
```bash
git clone https://github.com/trudyan141/TrendingStudio.git
cd TrendingStudio
./scripts/env_node.sh npm install

python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip yt-dlp faster-whisper numpy
```

*(Optional — for local Vietnamese VieNeu-TTS)*:
```bash
python3.11 -m venv .venv-vieneu
source .venv-vieneu/bin/activate
pip install vieneu faster-whisper soundfile
```

### 3. Download External CC0 Assets & Runtimes *(Required on Fresh Clone)*
Heavy 3D `.glb` models, Effekseer WebGL runtimes, CC0 VFX packs, and local ONNX search indexes (~365 MB total) are **excluded from Git** to keep the repository lightweight. Download and index them automatically in one command:
```bash
./scripts/env_node.sh npm run setup
```
Or install vaults individually:
```bash
# 1,170+ CC0 3D low-poly .glb models + ONNX index -> workspace/assets/3d_vault/
./scripts/env_node.sh npm run 3d:setup-assets

# EffekseerForWebGL + CC0 VFX/Particles/Sakuga + AnimeFace cascade + ONNX index -> workspace/assets/shadiao_vault/
./scripts/env_node.sh npm run shadiao:setup-assets
```
*(Optional)* Generate custom Shadiao characters/backgrounds on demand:
```bash
./scripts/env_node.sh npm run shadiao:paint -- --provider gemini_web
```

### 4. Run Studio Web UI or Tauri v2 Desktop App
```bash
# Web Workbench at http://127.0.0.1:3333
./scripts/env_node.sh npm run studio

# Tauri v2 Desktop App (requires Rust via rustup)
./scripts/env_node.sh npm --prefix desktop-tauri install
./scripts/env_node.sh npm run desktop:dev
```

---

## CLI Quick Reference

```bash
# 0-Token Multi-Platform Trend Scan & Single Video Inspection
./scripts/env_node.sh npm run trends:scan -- --platforms youtube,bilibili,reddit,google_trends --limit 10
./scripts/env_node.sh npm run trends:inspect -- --url "https://www.youtube.com/shorts/..."

# Audio Gate (0 video tokens)
./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json

# 2D-in-3D Animation (v5.8)
./scripts/env_node.sh npm run 3d:compile -- --dsl workspace/output/<ep>/world.dsl
./scripts/env_node.sh npm run sheet -- --script workspace/output/<ep>/script.json
./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --stills-only
./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --workers 3

# Shadiao Bear 2D-in-2.5D (v3.0)
./scripts/env_node.sh npm run shadiao:compile -- --dsl workspace/output/<ep>/story.dsl
./scripts/env_node.sh npm run shadiao:paint -- --provider gemini_web
./scripts/env_node.sh npm run render:shadiao -- --timeline workspace/output/<ep>/timeline.json

# Motion Graphics & Data
./scripts/env_node.sh npm run motion:compile -- --dsl workspace/output/<ep>/motion.dsl
./scripts/env_node.sh npm run test:motion
./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --stills-only
./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --workers 3

# AI Cinema Video
./scripts/env_node.sh npm run test:ai
./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --dry-run
./scripts/env_node.sh npm run ai:anchors -- --timeline workspace/output/<ep>/timeline.json --extract-chain
./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --stills-only
./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json

# Master (-14 LUFS) & Fast Audio Remux
./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>
./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep> --check-only
```

---

## Project Structure

```text
TrendingStudio/
├── AGENTS.md                     # Workspace rules & Blind QA guardrails
├── docs/ENGINE_HANDBOOK.md       # Detailed 3-layer architecture & dev checklist
├── .agents/ & .claude/           # Shared skills (storytelling-style-director, webnovel-storyteller, etc.)
├── core/
│   ├── trends/                   # 0-Token multi-platform Trend Radar, scorer & providers
│   ├── formats/registry.ts       # Dynamic Format Registry + Export/Import Backup
│   ├── llm/engine_contracts.ts   # Single Source of Truth for engines, prompts & Tab 3 parity
│   ├── threejs/                  # WORLD-DSL compiler, 19 Story Styles, Frozen DNA & Vaults
│   ├── shadiao/                  # SHADIAO-DSL compiler, Gemini Web painter & sprite processor
│   ├── queue/                    # Local render queue & scheduler
│   ├── analyze/                  # yt-dlp + faster-whisper + 4x4 grid inspector & validator
│   ├── audio/bgm_fetch.ts        # Openverse CC0 BGM search & downloader
│   ├── qa/qa_gate.ts             # Deterministic QA round & circuit-breaker tracker
│   └── tts/                      # Edge Neural TTS (EN/VI) & VieNeu-TTS (VI)
├── engines/
│   ├── threejs-2d3d/             # 2D-in-3D Animation renderer (v5.8)
│   ├── shadiao-bear/             # 2D-in-2.5D Comic/Storytelling renderer (v3.0)
│   ├── hyperframes-remotion/     # Motion Graphics & Data renderer (v2.0)
│   ├── ai-video/                 # AI Cinema Video (Google Flow / Veo 3.1 / Kling / Mock)
│   └── postprocess/              # Shared TTS timeline, audio_preview, -14 LUFS master & remux
├── studio/                       # 4-Tab Web Workbench, EN/VI i18n & Live SSE Telemetry
├── desktop-tauri/                # Tauri v2 Desktop App wrapper (macOS / Windows / Linux)
├── scripts/env_node.sh           # Native arm64 Node wrapper
└── workspace/
    ├── STUDIO_MEMORY.md          # Cross-session studio state (<2K tokens)
    ├── formats/                  # Saved custom video formats & registry.json
    └── assets/                   # CC0 BGM loops, SFX & audio generator
```
