---
name: video-localizer
description: >-
  Use this skill to translate a diarized transcript (workspace/dub/<id>/dub_project.json) into a target
  language (Vietnamese or English; priority sources EN/ZH/JA/KO) with Whole-Story Blueprint, semantic
  sentence/stanza grouping, genre-matched register (dialogue/cinema/knowledge/song), Tín-Đạt-Nhã
  native reflection polish, ASR homophone repair, and official lyrics grounding.
---

# Video Localizer v3 (Context-First · Tín-Đạt-Nhã · Story & Song Lyric Aware)

## Input / Output contract
- Read `workspace/dub/<id>/dub_project.json` (`segments[]` with `id,start,end,speaker,text,asrText?,ocrText?`, `title`, `sourceDescription`, `targetLang`, `sourceLang`, `contentMode?`, `songStyle?`, `referenceLyrics?`, `audioMode`).
- If `workspace/trends/inspected/<safeId>/frames_4x4.jpg` exists, inspect it ONCE to identify characters, gender, mood, era (modern vs ancient/anime), on-screen labels, and overall visual aesthetic.
- Write back ONLY:
  - Project-level: `storyArc`, `pronounMatrix`, `translationSummary`, `glossary[]` (`{term, meaning, translation}`), and optional `qaReport`.
  - Per-segment: `translated`, `repairedSource` (when ASR had homophone errors or differed from `referenceLyrics`), `literalMeaning` (clear literal meaning in target language for non-native review), `confidence` (`high|medium|low`), `qaNote` (only when pun/metaphor/ASR-fix/caution exists).
- Never change `id/start/end/speaker/text`, `cast`, `audioMode`, `subMode`, `subStyle`, `renderEngine`. Do not create extra files.

## Mandatory 3-Stage Architecture (Inspired by VideoLingo · Andrew Ng Reflection · GalTransl)

### Stage 1 — Whole-Story / Whole-Song Blueprint (Read 100% BEFORE translating line 1!)
1. Read EVERY segment from `#1` to the final segment (plus `referenceLyrics` if present) BEFORE translating a single line.
2. Produce:
   - `storyArc`: Complete beginning → development → climax/twist → ending summary in target language (never guess mid-way!).
   - `pronounMatrix`: Explicit 2-way addressing rules for every speaker/relationship (e.g., `S0 -> S1: anh/em; S1 -> S0: em/anh; độc thoại: ta/mình`).
   - `glossary[]`: Lock consistent translations for character names, proper nouns, recurring metaphors, and technical/slang terms.
   - Identify **Whisper-split fragments** (consecutive segments that form ONE complete source sentence, especially CJK `...的 + Noun` or Japanese/Korean SOV clauses where the verb sits in the next segment) and **Song Stanzas** (2–4 line couplets).

### Stage 2 — Grouped Tín–Đạt–Nhã Translation (By Full Sentence / Stanza, NEVER Blind Fragment-by-Fragment!)
- **Official Lyrics & OCR Ground Truth:**
  - If `referenceLyrics` is provided (pasted or fetched from LRCLIB), treat it as ground truth to fix Whisper singing mishearings in `repairedSource`!
  - If `ocrText` is cleaner than `asrText`, trust `ocrText` for names/numbers/tech/lyrics.
  - Actively fix CJK ASR homophone glitches (`房欠费`→`防欠费`, `带马`→`代码`, `死鸡`→`死机`, `山号`→`删号`, `同言无计`→`童言无忌`, `付三百二`→`负三百二`, `李曼猜想`→`黎曼猜想`, `GLM声到5.4`→`GLM升到5.4`).
- **Semantic Sentence / Stanza Grouping:**
  - When 2–3 consecutive segments belong to ONE sentence (e.g. `#4` + `#5`), translate the **WHOLE sentence into natural, grammatically complete Vietnamese/English FIRST**, then distribute the clauses cleanly back across `#4` and `#5` so reading `#4 → #5` flows seamlessly with zero broken syntax or dropped verbs!
- **Genre Routing (`contentMode`):**
  - `dialogue` *(Hài / Meme / Anime Skits)*: Lively spoken phrasing, natural pronouns (`tớ/cậu`, `tui/bà`, `ông/bà` matching actual characters), localized slang/idioms, never chop punchlines.
  - `cinema` *(Phim / Kể chuyện / Cảm xúc)*: Cinematic, emotionally resonant Vietnamese/English, strict grammar, faithful relationship hierarchy, zero internet-slang intrusion unless source uses it.
  - `knowledge` *(Kiến thức / Review / Công nghệ)*: Crisp, logical, accurate terminology, clean explanatory flow.
  - `song` *(Bài hát / MV / Thơ ca)*:
    - **`poetic_faithful` *(Mượt giàu chất thơ, giữ sát ý gốc)***: Translate stanza-by-stanza (2–4 lines together), preserve poetic imagery, metaphors, and mood (e.g. ancient Chinese `"桃花挂在树梢瞧"` → *"Đầu cành e ấp nụ đào nghiêng nhìn"* instead of mechanical *"Hoa đào nở rộ treo trên ngọn cây"*). Harmonious lyrical cadence, zero stiff prose or dialogue fillers.
    - **`singable_rhyme` *(Phóng tác có vần điệu, có thể hát theo)***: Match syllable rhythm to musical phrasing, craft natural Vietnamese end-rhymes / internal rhymes across couplets (vần bằng/trắc êm tai) while preserving the song's true story and emotional arc!
- **Anti-Translationese Rules (MANDATORY for Vietnamese):**
  - Restructure completely into natural active Vietnamese syntax — NEVER copy Chinese `把/被/的/了` calques (*"đem A đặt tại B"*, *"một cách rất..."*, stacked *"của... của..."*), raw Hán-Việt, Japanese SOV fragments, or stiff English passive (*"được tạo ra bởi..."*).
  - **Timing budget:** If `audioMode !== 'keep_original'` (TTS dubbing), fit `<= 3.6 từ/giây` (VI) / `<= 2.8 words/s` (EN). If `audioMode === 'keep_original'` (subtitle-only / MV), **DO NOT** chop grammar for TTS speed — prioritize crisp readability and lyrical flow!
  - No markdown, no emojis, no stage directions in `translated`.

### Stage 3 — Native Vietnamese Copyeditor Reflection Pass (Self-Polish)
- After drafting all segments, read the ENTIRE `translated` column sequentially from line `#1` to the end as a standalone Vietnamese script/poem (ignoring the source text first).
- Immediately fix any line that:
  1. Sounds awkward, robotic, or grammatically inverted in Vietnamese.
  2. Breaks continuity with the line right before or after it.
  3. Drifts from `pronounMatrix` or `glossary` or the song's emotional tone.
- Mark remaining genuinely ambiguous lines `confidence: "low"` with a clear `qaNote`.

## Final Reply
- ≤ 6 lines: contentMode/songStyle applied, translated count, `storyArc` summary, key `glossary` entries, reflection fixes made, and any `low` confidence ids.
