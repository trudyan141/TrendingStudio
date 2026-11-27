# Background Music (BGM) Assets

All audio here is safe for commercial / monetized YouTube Shorts:

1. **YouTube Audio Library tracks (Highest Priority):**
   - Download any track from **YouTube Studio → Audio Library** (`*.mp3` / `*.wav`) and drop it into this folder (e.g. `yt_upbeat_story.mp3`).
   - When `--bgm auto` (default) is used in `npm run master`, user-dropped tracks (files NOT starting with `cc0_`) are prioritized automatically, or pass `--bgm workspace/assets/bgm/<file>.mp3`.
2. **Built-in CC0 1.0 Public Domain Loops (`cc0_*.wav`):**
   - `cc0_story_marimba.wav` — Warm storytelling marimba + upright bass (`112 BPM`)
   - `cc0_curious_lofi.wav` — Chill curious lo-fi electric piano (`94 BPM`)
   - `cc0_upbeat_bounce.wav` — Playful upbeat xylophone bounce (`120 BPM`)
   - `cc0_cinematic_ambient.wav` — Warm felt-piano + cello ambient documentary (`80 BPM`)

Loudness spec enforced automatically by `engines/postprocess/master.ts`:
- Voiceover stem pre-normalized to **`-14.5 LUFS`** with gentle vocal clarity EQ (`highpass=85Hz`, `+2.2dB @ 2.8kHz`).
- BGM stem normalized independently to **`-30.0 LUFS`** (`--bgm-lufs -30`, `~15.5 dB` under speech) with vocal-pocket EQ carve and `sidechaincompress` ducking under voiceover.
- Final video / master audio mix normalized to **`-14.0 LUFS`** (`true peak <= -1.0 dBTP`).
