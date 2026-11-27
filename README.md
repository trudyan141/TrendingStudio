**English** | [Tiếng Việt](README.vi.md)

# makeVideoTrending — Agentic AI Video Production Studio

> A modular **3-Layer Hybrid AI Video Studio** compatible with both **Antigravity** and **Claude Code** for producing vertical `9:16` (`1080x1920`) YouTube Shorts, TikToks, and Reels in **English (`en`)** or **Vietnamese (`vi`)** — featuring **3 render engines**, **broadcast `-14 LUFS` audio mastering**, **Blind Director QA**, and a **Local Studio Web UI with Live Agent Delegation Graph & Token Telemetry**.

---

## Architecture Overview (Option C Hybrid)

```mermaid
flowchart LR
    U["Brief / Topic\n(Studio UI or Agent Chat)"] --> L1["Layer 1: Analysis & Script\n(yt-dlp + faster-whisper + validate_script)"]
    L1 --> AG["Audio Gate (0-Video)\nVieNeu-TTS (VI) / Edge Neural (EN)\nWord-level timestamps"]

    AG --> P1["Phase 1: 2D-in-3D\nThree.js + Playwright ($0 API)"]
    AG --> P2["Phase 2: Motion Graphics\nHTML/CSS/SVG/Canvas ($0 API)"]
    AG --> P3["Phase 3: AI Cinema\nGoogle Flow Credit / Veo 3.1 / Kling"]

    P1 --> QA["Stills QA & Blind Director\nBox3/Raycast/DOM + director-qa"]
    P2 --> QA
    P3 --> QA

    QA --> L3["Layer 3: Mastering & Remux\n-30 LUFS Ducked BGM + SFX -> -14 LUFS MP4"]
    AG -. "Live SSE Telemetry" .-> MON["Studio Tab 4 & /monitor\nAnimated SVG Graph + Token HUD"]
```

### Core Highlights
- **3 Pluggable Video Engines:** Switch seamlessly between **Phase 1 (2D Characters in 3D Worlds)**, **Phase 2 (Data Motion Graphics)**, and **Phase 3 (AI Cinema with Multi-Shot Continuity)** while sharing one validation, TTS, mastering, and QA pipeline.
- **Bilingual Audio & Word-Synced Captions (`VI` / `EN`):**
  - **Vietnamese (`vi`):** Local Apache-2.0 **VieNeu-TTS** (25 North/Central/South preset voices + `faster-whisper` alignment + multi-character `dialogueActor` splitting) or Edge TTS fallback.
  - **English (`en`):** 8 Microsoft Edge Neural voices (`en-US-AndrewNeural`, `en-US-EmmaNeural`, `en-US-GuyNeural`, `en-US-AriaNeural`, `en-GB-RyanNeural`, etc.) with native word-boundary timestamps and dual-voice dialogue splitting.
- **Broadcast Audio Mastering:** Pre-normalizes speech to `-14.5 LUFS`, mixes CC0 BGM normalized to `-30 LUFS` with vocal-pocket EQ and sidechain ducking + cut/beat SFX, and masters `final.mp4` to **`-14.0 LUFS`** (`true peak <= -1.0 dBTP`).
- **0-Token Geometry & Blind Director QA (`Option B+`):** Runs deterministic `Box3`/Frustum/Raycast/DOM checks (`qa_metrics.json`) + `stills_qa.jpg` before full MP4 rendering, gated by `qa:gate` and an isolated read-only `director-qa` reviewer.
- **Bilingual Studio Web Workbench (`VI / EN`):** Live Phase 2 preview, **Auto A–Z** & Manual brief builder, Openverse CC0 BGM finder, Google Flow prompt/clip workbench, plus **Live Animated Agent Graph & Real-Time Token Telemetry**.

---

## The 3 Video Production Phases

### Phase 1 — 2D Characters in Procedural 3D Worlds (`engines/threejs-2d3d/`)

Ideal for conversational storytelling, behavioral psychology, historical paradoxes, and multi-character skits (`$0` API render cost).

![Phase 1 2D-in-3D Showcase](docs/assets/phase1_2d3d.jpg)

- **Tech Stack:** Procedural 2D bean-torso character rigs with variable ink weight & lip-sync (`characters.js`), reusable 3D environment props (`prefabs.js`, `props.js`), continuous Catmull-Rom/panning camera rig (`camera_rig.js`), and headless Chromium WebGL batch capture piped to FFmpeg (`render.ts`).
- **Built-in Safeguards:** 0-token `Box3` collision/penetration checks, camera raycast occlusion checks, crowd parity validation, and `bang_nhan_vat.png` character cast sheets.
- **Sample Output:** `demo_01`–`demo_07` (including 30s English episode `demo_07`).

---

### Phase 2 — Motion Graphics & Data Explainers (`engines/hyperframes-remotion/`)

Ideal for finance, economics, macro news, SaaS/tech explainers, and kinetic typography (`$0` API render cost).

![Phase 2 Motion Graphics Showcase](docs/assets/phase2_motion.jpg)

- **8 Built-in Templates:** `hook_stat`, `bar_chart`, `line_chart`, `comparison_split`, `timeline_steps`, `news_card`, `pie_donut`, `takeaway_cta` (plus custom `/compositions/*.js` via `motion.customModule`).
- **5 Broadcast Themes:** `editorial_dark`, `clean_finance`, `cyber_terminal`, `newsroom_crimson`, `emerald_wealth`.
- **0-Token DOM QA:** Automatically checks for `EMPTY_STAGE`, `OUT_OF_SAFE_BOUNDS`, `SUBTITLE_CONTENT_OVERLAP`, `TEXT_OVERFLOW`, and `ELEMENT_OVERLAP` during `--stills-only`.
- **Live Preview:** Scrub and preview every template & theme in real time inside Studio Web UI Tab 1.

---

### Phase 3 — AI Cinema Video (`engines/ai-video/`)

Ideal for atmospheric documentaries, sci-fi/history stories, and photorealistic vertical cinema with strict cost guardrails and multi-shot visual continuity.

![Phase 3 AI Cinema Showcase](docs/assets/phase3_ai.jpg)

- **4 Providers:**
  - **`google-flow` (Default — `$0` API cost):** Exports `flow_pack.json` and `flow_prompts.md` (including Step 0 Master Visual Anchors) for Google Flow (`Veo 3.1 Fast / Quality / Lite`), with 1-click `~/Downloads` import, drag-and-drop upload, and automatic chain-frame extraction in Studio UI Tab 3.
  - **`veo-api`:** Direct Gemini `predictLongRunning` Veo 3.1 API (`GEMINI_API_KEY`).
  - **`kling-api`:** Kling AI REST API with HS256 JWT (`KLING_ACCESS_KEY` / `KLING_SECRET_KEY`).
  - **`mock`:** `$0` local FFmpeg placeholder generator for testing pacing, audio, and ASS subtitles.
- **Multi-Shot Continuity:** Supports up to 3 Master Visual Anchors (`ai.anchors` / `@Tags` for `Ingredients to Video`), `chain_last_frame` (automatically extracts the last frame of the prior clip via `npm run ai:anchors -- --extract-chain`), `first_last_frame`, and `extend`.
- **Cost & Cache Guardrails:** Mandatory `--dry-run` USD/credit estimation gate + anchor-aware SHA-256 clip caching (`workspace/.cache/ai-video/`) + ASS karaoke/pill subtitles (`subtitles.ts`).

---

## Local Studio Web UI & Live Agent Telemetry

Start the local web workbench at `http://127.0.0.1:3333` with **`./scripts/env_node.sh npm run studio`**. Use the **`VI | EN`** switch in the top bar at any time to toggle the entire interface between English and Vietnamese.

![Studio Web UI English](docs/assets/studio_ui_en.png)

### Live Agent Delegation Graph & Token Telemetry (Tab 4 & `/monitor`)

Monitor Antigravity's `Coordinator`, spawned subagents (`channel-analyst`, `script-architect`, `scene-builder`, `director-qa`, `pipeline-runner`, `browser`), and `0-Token` CLI stages in real time by tailing local `transcript.jsonl` files via Server-Sent Events (`0` extra AI tokens).

![Studio Live Agent Graph and Token HUD](docs/assets/studio_agent_graph_en.png)

- **Animated Pure SVG Graph:** Shows active delegation packets flowing along Bezier paths, return flows, QA revision loops, and per-node token counters.
- **Real-Time Token HUD:** Separates **Uncached Input**, **Cache Read**, **Output**, **Cache Hit %**, estimated USD, and flags **`>50K` cache-miss spikes** in red.
- **History Replay & Pop-out Window:** Replay past sessions step-by-step (`Replay Flow`), filter operations by clicking any node, or click **`Pop-out ↗`** (`/monitor`) to keep a compact telemetry window pinned next to your IDE.

---

## Installation & Setup

### 1. Prerequisites
- **macOS (Apple Silicon recommended)** or Linux
- **Node.js `>= 20`** (`arm64` via `nvm` recommended; the wrapper `./scripts/env_node.sh` locks native `arm64` Node automatically)
- **Python `3.11+`** (for `yt-dlp`, `faster-whisper`, and optional local VieNeu-TTS)
- **Google Chrome** or **Microsoft Edge** (used by `playwright-core` for Phase 1 & Phase 2 rendering)

> `ffmpeg-static` and `ffprobe-static` are bundled via npm, so no separate system `ffmpeg` install is required.

### 2. Install Node Dependencies
```bash
git clone https://github.com/trudyan141/makeVideoTrending.git
cd makeVideoTrending
./scripts/env_node.sh npm install
```

*(Note: If you don't use `nvm`, ensure `node >= 20` is on your `PATH`, or run `npm install` directly and adapt `scripts/env_node.sh`.)*

### 3. Install Python Tools (Reference Analysis + Word Alignment)
```bash
python3 -m venv .venv
source .venv/bin/activate
pip install --upgrade pip yt-dlp faster-whisper numpy
```

*(Optional — for local Vietnamese VieNeu-TTS voices)*:
```bash
python3.11 -m venv .venv-vieneu
source .venv-vieneu/bin/activate
pip install vieneu faster-whisper soundfile
```

### 4. Generate Built-in CC0 Audio Assets (Optional if `workspace/assets/` already present)
```bash
python3 workspace/assets/generate_cc0_audio.py
```
To fetch additional CC0 background music from Openverse:
```bash
./scripts/env_node.sh npm run bgm:fetch -- --query "curious lofi marimba"
```

### 5. Optional Environment Variables (Phase 3 Paid APIs Only)
Only needed if you use `veo-api` or `kling-api` instead of `$0` `google-flow`:
```bash
export GEMINI_API_KEY="your_gemini_api_key"
export KLING_ACCESS_KEY="your_kling_access_key"
export KLING_SECRET_KEY="your_kling_secret_key"
```

---

## How to Create Videos (Step-by-Step for All 3 Phases)

### Method A: Studio Web UI (Recommended — Fastest)

1. Start the Studio server:
   ```bash
   ./scripts/env_node.sh npm run studio
   ```
2. Open **`http://127.0.0.1:3333`** (click **`EN`** in the top-right bar for English UI).
3. In **Tab 1 (`Choose Style`)**:
   - Pick your engine (**Phase 2 Motion**, **Phase 1 2D-in-3D**, or **Phase 3 AI Video**).
   - Pick **Language (`Vietnamese (VI)` or `English (EN)`)** and **Duration (`30s`–`180s`)**.
   - Click **`Let Antigravity Auto-Create A–Z`** (for full end-to-end creation) or **`Use Config for New Episode`** (to customize voice/BGM/templates in Tab 2).
4. In **Tab 2 (`New Episode`)**, enter a topic (or leave blank in Auto A–Z so Antigravity proposes a fresh topic) and click **`Send to Antigravity`** (or copy the generated prompt into Antigravity / Claude Code).
   - When connected to Antigravity, the UI automatically jumps to **Tab 4 (`Agent & Token Live`)** so you can watch every subagent step live.
5. In **Tab 3 (`Manage & Render`)**, preview `stills_qa.jpg`, `qa_grid.jpg`, `audio_mastered.mp3`, and `final.mp4`, or trigger single pipeline stages with 1 click.

---

### Method B: CLI Pipeline per Phase

Every episode lives in `workspace/output/<ep>/` and follows the shared **Audio Gate → Visual QA → Render & Master** contract.

#### Phase 1 — 2D-in-3D (`threejs-2d3d`)
1. Create `workspace/output/<ep>/script.json` with `"engine": "threejs-2d3d"`, `"language": "en"` (or `"vi"`), `"world": "<world_id>"`, `cast`, and `scenes`, plus your world module in `engines/threejs-2d3d/worlds/<world_id>.js`.
2. Run the **Audio Gate (0-video)** first to validate word budget and generate voiceover + `timeline.json`:
   ```bash
   ./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json
   ```
3. Generate character sheet & 0-token collision/frustum Stills QA:
   ```bash
   ./scripts/env_node.sh npm run sheet -- --script workspace/output/<ep>/script.json
   ./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --stills-only
   ```
4. Inspect `stills_qa.jpg` + `qa_metrics.json` (run `qa:gate` / `director-qa`), then render full MP4 & master audio to `-14 LUFS`:
   ```bash
   ./scripts/env_node.sh npm run render:2d3d -- --timeline workspace/output/<ep>/timeline.json --workers 3
   ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>
   ```

#### Phase 2 — Motion Graphics (`hyperframes-remotion`)
1. Verify all 8 templates × 5 themes (optional sanity check):
   ```bash
   ./scripts/env_node.sh npm run test:motion
   ```
2. Create `workspace/output/<ep>/script.json` with `"engine": "hyperframes-remotion"`, `"language": "en"` (or `"vi"`), `motion.theme`, and per-scene `visual.template` data.
3. Run Audio Gate → DOM QA Stills → Full Render & Master:
   ```bash
   ./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json
   ./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --stills-only
   ./scripts/env_node.sh npm run render:motion -- --timeline workspace/output/<ep>/timeline.json --workers 3
   ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>
   ```

#### Phase 3 — AI Cinema (`ai-video`)
1. Verify AI video engine tests (optional):
   ```bash
   ./scripts/env_node.sh npm run test:ai
   ```
2. Create `workspace/output/<ep>/script.json` with `"engine": "ai-video"`, `"language": "en"` (or `"vi"`), `ai.anchors` (1–3 Master Visual Anchors), and per-shot `aiShot.prompt` + `continuityMode` (`ingredients`, `chain_last_frame`, `first_last_frame`, or `extend`).
3. Run Audio Gate & Cost/Prompt Export (`--dry-run`):
   ```bash
   ./scripts/env_node.sh npm run audio:preview -- --script workspace/output/<ep>/script.json
   ./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --dry-run
   ```
4. For **Google Flow Credit (`$0` API)**:
   - Open `flow_prompts.md` or **Studio UI Tab 3**, generate Step 0 anchor images (`@Tags`), upload them to `anchors/`, generate/import clips (and extract chain end-frames with `npm run ai:anchors -- --timeline workspace/output/<ep>/timeline.json --extract-chain`).
5. Run Storyboard QA & Final Assembly + Master (`-14 LUFS`):
   ```bash
   ./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --stills-only
   ./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json
   # Or for paid APIs (after reviewing --dry-run estimate):
   # ./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --confirm-paid
   # Or 0-cost Mock preview:
   # ./scripts/env_node.sh npm run render:ai -- --timeline workspace/output/<ep>/timeline.json --provider mock
   ./scripts/env_node.sh npm run master -- --dir workspace/output/<ep>
   ```

---

## Fast Audio Tweaks Without Re-Rendering Video (`remux`)

If you already rendered `video_raw.mp4` and want to adjust BGM track, BGM loudness, or minor voice tweaks:
```bash
./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep> --check-only
./scripts/env_node.sh npm run remux -- --dir workspace/output/<ep> --bgm cc0_curious_lofi.wav --bgm-lufs -30
```
If scene timing drift is within `<= 0.5s`, `remux` re-masters `final.mp4` in ~3 seconds with zero 3D/AI re-rendering.

---

## Multi-Agent Studio Routing (`Antigravity` & `Claude Code`)

Agent definitions live in both `.agents/agents/` and `.claude/agents/`, governed by [team_routing.json](core/agents/team_routing.json):

| Agent | Role | Responsibility |
| :--- | :--- | :--- |
| `channel-analyst` | Channel DNA Analyst | Extracts `STYLE_SPEC.md`, `SCRIPT_FORMULA.md`, `ASSET_SPEC.json` |
| `script-architect` | Script & Cast Architect | Writes `CONTENT_PROPOSAL.md` + `script.json` |
| `scene-builder` | World / Scene Engineer | Builds `worlds/*.js` / Motion / AI specs & fixes QA issues |
| `director-qa` | Blind Film Director QA | Read-only blind review of `stills_qa.jpg` + `qa_metrics.json` |
| `pipeline-runner` | Render & Master Runner | Executes render, `-14 LUFS` master & `qa_grid.jpg` check |

---

## Project Structure

```text
makeVideoTrending/
├── AGENTS.md                     # Workspace rules & Blind QA guardrails
├── .agents/ & .claude/           # Shared skills & 5-agent definitions
├── core/
│   ├── agents/team_routing.json  # Multi-agent model & effort governance
│   ├── analyze/                  # Reference downloader, analyzer & script validator
│   ├── audio/bgm_fetch.ts        # Openverse CC0 BGM search & downloader
│   ├── qa/qa_gate.ts             # Deterministic QA round & circuit-breaker tracker
│   └── tts/                      # Edge Neural TTS (EN/VI) & VieNeu-TTS (VI)
├── engines/
│   ├── threejs-2d3d/             # Phase 1: Procedural 2D-in-3D Three.js renderer
│   ├── hyperframes-remotion/     # Phase 2: 8-template × 5-theme motion graphics
│   ├── ai-video/                 # Phase 3: Google Flow / Veo 3.1 / Kling / Mock + ASS
│   └── postprocess/              # Shared TTS timeline, audio_preview, -14 LUFS master & remux
├── studio/                       # Local Web Workbench, EN/VI i18n & Live SSE Telemetry
├── scripts/env_node.sh           # Native arm64 Node wrapper
└── workspace/
    ├── STUDIO_MEMORY.md          # Cross-session studio state (<2K tokens)
    └── assets/                   # CC0 BGM loops, SFX & audio generator
```
