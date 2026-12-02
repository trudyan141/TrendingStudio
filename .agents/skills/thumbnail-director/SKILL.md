---
name: thumbnail-director
description: Viral multi-platform Thumbnail Strategist & High-CTR Packaging Skill for YouTube (16:9), YouTube Shorts (9:16), TikTok (9:16 + 3:4 grid), Instagram Reels, Facebook, and Bilibili. Ultra-low-token (~200 tok) pipe DSL + 0-token Local CTR Linter + 8 proven archetypes.
---

# Thumbnail Director Skill (`TrendingStudio`)

## 1. Core CTR Psychology (MrBeast / Paddy Galloway Framework)
- **3-Second Glance Test:** Viewer decides in `< 1s` at `168px` mobile width. Zero clutter.
- **3-Element Rule:** Maximum 3 focal elements: (1) Expressive face/hero subject (`40–60%` frame), (2) Visual proof/contrast object, (3) Punchy caption hook (`2–4 words MAX`).
- **Curiosity Gap (NEVER repeat the video title):** Title explains context; thumbnail caption creates an emotional or numeric gap (`1 BỮA = 1 THÁNG LƯƠNG?!`, `BÍ MẬT ĐẰNG SAU?`, `SỰ THẬT GÂY SỐC`).
- **3 Independent A/B/C Bets:** Always diversify 3 distinct psychological angles:
  - **Bet A (Shock / Stat Contrast):** Bold number or extreme contrast.
  - **Bet B (Curiosity / Mystery):** Open question or hidden detail.
  - **Bet C (Emotion / Story / Authority):** Human stakes, verdict, or cinematic drama.

## 2. 8 Proven Viral Archetypes
1. `depth` — **Text Behind Subject (3D Depth):** Foreground cutout overlays massive display text behind subject.
2. `shock` — **Shock Number / Stat Pop:** Giant yellow/red number + stark vignette + tilted badge.
3. `cinema` — **Cinematic Poster:** Teal-orange/noir grade, dramatic bottom scrim, bold movie-recap title + rating pill.
4. `arrow` — **Mystery Red Arrow / Circle:** Highlighted focal detail with crisp red arrow/circle + `?` tension.
5. `before_after` — **Before / After Split:** Cold-vs-warm split screen contrast.
6. `vs` — **VS Face-Off:** Diagonal tension divider + glowing `VS` badge.
7. `proof` — **Reaction + Proof Card:** Large close-up subject + tilted white-bordered proof badge.
8. `clean` — **Clean Vertical / Mobile Hook:** Bold framed headline strictly inside the central `3:4` grid safe box.

## 3. Multi-Platform Dimensions & Safe Zones (2025–2026)
- **YouTube Long-Form (`youtube_16x9`):** `1280×720` (`16:9`, `<2MB` JPG). Avoid bottom-right `210×75px` duration badge + bottom `24px` progress bar.
- **YouTube Shorts (`shorts_9x16`):** `1080×1920` (`9:16`). Safe center: top `>=220px`, bottom `<=1440px`, right `<=930px`.
- **TikTok Cover (`tiktok_9x16`):** `1080×1920` (`9:16`). **Mandatory central `3:4` profile grid box** (`y: 240..1680`), plus avoid top `180px`, bottom `420px`, right `140px`.
- **Instagram Reels (`reels_9x16`):** `1080×1920` (`9:16`). Central `3:4` profile grid box + avoid bottom `500px`, right `140px`.
- **Facebook Video (`facebook_16x9`):** `1280×720` (`16:9`). Avoid bottom-right duration pill.
- **Facebook Reels (`facebook_9x16`):** `1080×1920` (`9:16`). Keep critical content inside central `1080×1350px` (avoid bottom `300px`, right `140px`).
- **Bilibili Cover (`bilibili_16x10` / `bilibili_4x3`):** `1146×717` (`16:10`) or `1200×900` (`4:3`). Keep core face & text inside centered `16:9` inner frame + `5%` edge margin + avoid bottom-right duration pill.

## 4. Vietnamese Typography, Multi-Language & Prompt-First AI Rules
- **Multi-Language Support (`vi | en | zh | ja | ko | es`):** Output all titles, hooks, captions, and image prompts in the user's selected target language independently of the source clip's audio language.
- **Clip Story Grid (`clip_story_grid.jpg` / `contact_01.jpg` / `frames_4x4.jpg`):** When generating an AI thumbnail, pass the full-video merged contact sheet as Image 1 so the model sees the real subjects, settings, and narrative arc, and instruct it to compose ONE fresh, subtitle-free high-CTR thumbnail scene.
- **2 Text Modes (`ai_text` vs `leave_space`):** Support both AI-rendered bold text (short 2–4 word quoted hook with high contrast) AND clean negative space (~35% left/upper third) for 100% accurate Local Canvas Vietnamese typography (`Anton`, `Oswald`, `Barlow Condensed ExtraBold`).
- **Non-Destructive Versioning (`versions/v1..vN`):** Never overwrite an existing AI thumbnail when iterating; conversational edits always branch from the active version (`parentId`) into a new version file (`versions.json`).
- **Typography Safety:** Always leave generous `line-height` (`1.12–1.18`) and top padding so stacked Vietnamese diacritics (`Ấ, Ề, Ố, Ứ, Ặ`) never clip, with `>= 7:1` WCAG contrast.
- **Active Gemini 3.x Model Stack:** Read model dynamically from `readTrendSettings().geminiVisionModel` (default `gemini-3.5-flash-lite`; image generation/edit `gemini-3.1-flash-image`, free `Gemini Web` full-size, or `Antigravity` `image-generator`). Never default to obsolete `gemini-2.5-*`.
