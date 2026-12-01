---
name: movie-recap
description: Use this skill when creating a Movie Review, Movie Recap, or Film Commentary storyboard (`workspace/recap/<id>/recap_project.json`) from an extracted `timeline_digest.txt` and timestamped `contact_01.jpg`, with Story Bible, 4 Style Writing Bibles, Copyeditor Reflection, and 0-token Local Visual Matcher + Linter.
---

# Movie Review & Recap Director Skill v2 (`TrendingStudio`)

## When to Use
- When the user triggers **Sub-tab 3 (`🍿 Review & Tóm tắt phim`)** in Antigravity mode, or asks to write/refine a movie recap or film review script for an extracted video in `workspace/recap/<recap_id>/`.

## Ultra-Lean Input Contract (6x Fewer Tokens!)
1. **`workspace/recap/<recap_id>/timeline_digest.txt`** *(READ THIS FIRST — DO NOT read bulky `timeline_fusion.json`!)* — 100% story coverage compressed into timestamped semantic blocks `B1[0-14s S0]...` with OCR homophone corrections & audio peaks.
2. **`workspace/recap/<recap_id>/contact_01.jpg`** — Single 4×4 contact sheet with `[MM:SS]` burned into every tile.
3. **`workspace/recap/<recap_id>/recap_project.json`** — Active `config` (`targetDurationSec`, `style`, `commentaryRatio`, `customAngle`, `audioOwnership`, `maxContinuousClipSec`, `aliasCharacters`, `targetLang`).

## Mandatory 3-Step Workflow (Zero Timestamp Math!)

### Step 1 — Whole-Video Story Bible + Master Narrative Script
1. Read **100%** of `timeline_digest.txt` + inspect `contact_01.jpg` BEFORE writing a single word.
2. Populate `storyBible`:
   - `sourceGenre`: `movie_drama | anime_donghua | food_travel_vlog | documentary_knowledge | tech_product | comedy_skit | general` — **NEVER call a food/travel vlog a "bộ phim" or a shop owner an "actor"!**
   - `premise`, `storyArc` (complete opening → climax → ending), `adRanges` (detect and EXCLUDE every sponsored ad/mid-roll product placement!), `verifiedFacts` (corrected proper nouns/numbers from OCR+ASR), `pronounGuide`, and `ratingBreakdown` (3 criteria when `style === 'review_critique'`).
3. Follow the exact **Style Writing Bible** matching `config.style` + prioritize `config.customAngle` (if set):
   - **`story_recap` *(🎬 Tóm tắt Kịch tính)*:** 3rd-person immersive present tense; 5s In Media Res cold open → setup → escalating conflict with 2–3 Open Loops → twist/climax + echo; alternate punchy 5–9 word tension lines with flowing narrative lines.
   - **`review_critique` *(⭐ Review & Chấm điểm)*:** Relatable Vietnamese critic (*"mình / anh em"* or *"chúng ta"*); paradox/value hook → tight 25–35% premise → 2–3 concrete pros/cons grounded in real events/choices → decisive Verdict + `ratingScore` + 3-criterion `ratingBreakdown`.
   - **`funny_roast` *(😂 Hài hước / Châm biếm)*:** Smart conversational roast (*"mình / anh em"*); instant ironic hook → deadpan setup into unexpected analogy/punchline → keep absurd self-own `original_dialogue` → callback closer. Zero cringe teen-slang.
   - **`deep_analysis` *(🧠 Phân tích Ẩn ý)*:** Thoughtful essayist (*"chúng ta"* / 3rd-person); Central Thesis hook → peel 3 layers (surface event → hidden psychology → human irony/symbolism) → circular closer.
4. **Spoken Oral Flow & Anchor Blocks:**
   - Word budget: Vietnamese `~175 WPM` (`narrationSec ≈ targetDurationSec * (audioOwnership ? 0.82 : 0.96)`), English `~160 WPM` (`±12%`).
   - Each `narration` beat can be **1–3 connected spoken sentences** (`15–45 words`) with `act` (`hook|setup|rising|twist|climax|verdict`), `delivery`, `sfxCue`, and **`anchorBlock` (or `anchorBlocks: [startB, endB]`)** — DO NOT manually calculate `clipStart`/`clipEnd`!
   - For `original_dialogue` beats (`15–22%` when `audioOwnership: true`), put translated quote in `originalQuote`, leave `narrationText` empty, and include a few exact source words in `quoteHint` so the local matcher snaps to exact `word_timestamps`.

### Step 2 — Native Vietnamese Copyeditor Self-Reflection
- Read the ENTIRE drafted `narrationText` sequence aloud as a standalone Vietnamese audio script:
  - Eliminate ALL AI-slop & meta-commentary (*"thực sự là"*, *"mang lại cảm giác"*, *"cho thấy sự"*, *"gói gọn hoàn hảo"*, *"khép lại trọn vẹn"*, *"kịch bản khéo léo"*, *"chiêu giữ chân khán giả"*, *"ê-kíp"*, *"góc quay flycam"*).
  - Smooth transitions between beats, vary sentence length, verify `verifiedFacts`, confirm zero ads leaked in, and confirm `characterAliases` consistency when `aliasCharacters: true`.

### Step 3 — Run 0-Token Local Visual Matcher & Linter
- Save `title`, `hookTitle`, `ratingScore`, `storyBible`, `characterAliases`, and `beats[]` into `workspace/recap/<recap_id>/recap_project.json`.
- Immediately run:
  `./scripts/env_node.sh npm run recap:resolve-clips -- --project workspace/recap/<recap_id>/recap_project.json`
- This 0-token local script resolves multi-clip B-roll (`clips[]`) snapped to `sceneCuts`, snaps every `original_dialogue` beat to exact `word_timestamps` (0% mid-sentence cutoff!), blocks all `adRanges`, removes flash frames, and writes `linterReport`!
