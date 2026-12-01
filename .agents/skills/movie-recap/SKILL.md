---
name: movie-recap
description: Use this skill when creating a Movie Review, Movie Recap, or Film Commentary storyboard (`workspace/recap/<id>/recap_project.json`) from an extracted `timeline_fusion.json` and contact sheets, with selectable target duration, style + commentary blend, Audio Ownership (narration vs original dialogue), and optional character name aliasing for copyright safety.
---

# Movie Review & Recap Director Skill (`TrendingStudio`)

## When to Use
- When the user triggers **Sub-tab 3 (`🍿 Review & Tóm tắt phim`)** in Antigravity mode, or asks to write/refine a movie recap or film review script for an extracted video in `workspace/recap/<recap_id>/`.

## Input Files (Zero-Token Contract)
1. `workspace/recap/<recap_id>/timeline_fusion.json` — full-length scene cuts (`sceneCuts`), timestamped `segments` (ASR), and `chapters`.
2. `workspace/recap/<recap_id>/recap_project.json` — active `config` (`targetDurationSec`, `style`, `commentaryRatio`, `audioOwnership`, `removeOriginalMusic`, `maxContinuousClipSec`, `aliasCharacters`, `targetLang`).
3. `workspace/recap/<recap_id>/contact_01.jpg` *(and `contact_02.jpg` if present)* — 4x4 visual contact sheets spanning the video.

## Mandatory Production Rules
1. **Exact Duration & Word Budget:**
   - Vietnamese: `~175 words/min` (`narrationSec ≈ targetDurationSec * (audioOwnership ? 0.82 : 0.96)`).
   - English: `~160 words/min`.
   - Never exceed `±12%` of the word budget.
2. **Opening Title & Hook (`0–5s`) — Make Premise Immediately Clear:**
   - Use `translatedTitle` (when available) as the core premise for `hookTitle` (6–14 crisp words displayed as the Opening Title Banner at `0–4.5s`) AND Beat #1's opening narration.
   - Viewers MUST know within the first 3–5 seconds **what the video/story is about and what the central question/conflict is** — never start with vague side details or *"Xin chào các bạn"*.
3. **Direct Storytelling & Substance Commentary (NO Meta-Video Filler):**
   - NEVER write meta-commentary explaining how the source video was scripted, edited, or filmed (BANNED: *"kịch bản khéo léo lồng ghép..."*, *"chiêu giữ chân khán giả của ê-kíp..."*, *"biên tập viên nghiên cứu..."*, *"góc quay flycam / cú lia máy / cảnh quay cận..."*, *"chèn tư liệu cũ / đồ họa tối giản..."*, *"từ vlog thành phim tài liệu..."*).
   - Speak directly about **what happens, what characters do/feel/risk, and sharp commentary on the events, logic, value, or irony inside the story** (save any brief overall verdict for the final 1–2 beats).
4. **Auto-Cut Sponsored Ads & Product Placements:**
   - Automatically detect any **sponsored ad reads, brand integrations, product showcases, promo codes, or unrelated car/app/merch pitches** inside the transcript/chapters and **OMIT those timestamp ranges completely** from `beats[]` and `characterAliases[]`.
   - NEVER include ad clips or narrate *"đến phút thứ ba, mục đích quảng bá sản phẩm bắt đầu lộ diện..."* (only cover a product if the entire video's main subject is reviewing that product).
5. **Style & Blend Ratio (`commentaryRatio`):**
   - `story_recap`: 3-act dramatic hook → escalating tension → twist/payoff.
   - `review_critique`: weave strengths, flaws, character logic, and value judgments directly into the story, and assign a `ratingScore` (e.g., `"8.4/10"`).
   - `funny_roast`: witty, sarcastic commentary on plot holes and character logic.
   - `deep_analysis`: symbolism, psychology, foreshadowing, and human stakes (highest Fair Use / YPP safety).
   - Respect `commentaryRatio` (`0–100%`): when `>= 50%`, weave original commentary about the events/characters/stakes into almost every beat (never about video editing).
6. **Audio Ownership (`audioOwnership: true`):**
   - Mix `78–85%` `narration` beats with `15–22%` punchy `original_dialogue` or `action_sound` beats (`2–4s` each).
   - For `original_dialogue` beats, put the translated actor quote in `originalQuote` and leave `narrationText` empty.
7. **Copyright & Micro-Cut Guard:**
   - Snap `[clipStart, clipEnd]` near real `sceneCuts`, keep `(clipEnd - clipStart) <= maxContinuousClipSec` (default `4.0s`) whenever possible.
   - **Character Aliasing (`aliasCharacters: true`):** Detect EVERY original character/movie/franchise name and replace it consistently with a fun, safe nickname (e.g. `"Anh Hùng"`, `"Tiểu Mỹ"`, `"Lão Hắc"`). Populate `characterAliases: [{ original, alias, role }]` and NEVER mention the original trademarked names in `hookTitle` or `beats[].narrationText`. (Do NOT alias skipped sponsor brand names.)

## Output Contract
Update ONLY `title`, `hookTitle`, `ratingScore`, `characterAliases`, and `beats[]` inside `workspace/recap/<recap_id>/recap_project.json`, preserving all other fields.
