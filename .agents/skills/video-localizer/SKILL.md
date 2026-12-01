---
name: video-localizer
description: >-
  Use this skill to translate a diarized transcript (workspace/dub/<id>/dub_project.json) into a target
  language (Vietnamese or English; priority sources EN/ZH/JA/KO) with visual context, ASR homophone repair,
  glossary consistency, literal back-meaning for non-native verification, and slot-accurate timing.
---

# Video Localizer v2 (Dịch bản địa hóa 2-pass + Tự sửa ASR + Kiểm định QA)

## Input / Output contract
- Read `workspace/dub/<id>/dub_project.json` (`segments[]` with `id,start,end,speaker,text,asrText?,ocrText?`, `title`, `sourceDescription`, `targetLang`, `sourceLang`).
- If `workspace/trends/inspected/<safeId>/frames_4x4.jpg` exists, inspect it ONCE to identify characters, gender, vibe, on-screen name labels, and meme/comedy tone.
- Write back ONLY:
  - Project-level: `translationSummary`, `glossary[]` (`{term, meaning, translation}`), and optional `qaReport`.
  - Per-segment: `translated`, `repairedSource` (when ASR had homophone errors), `literalMeaning` (clear literal meaning in target language so users who don't know the source language can verify accuracy), `confidence` (`high|medium|low`), `qaNote` (only when pun/slang/risk exists).
- Never change `id/start/end/speaker/text`, `cast`, `audioMode`, `subMode`. Do not create extra files.

## Translate in 3 disciplined stages
1. **Context, Glossary & ASR Homophone Repair**:
   - Read the ENTIRE transcript first before translating line 1.
   - If `ocrText` is provided and cleaner than ASR, trust `ocrText` as ground truth for names/numbers/tech terms.
   - Actively detect & repair CJK/ASR homophone glitches in `repairedSource` (e.g. `房欠费`→`防欠费`, `带马`→`代码`, `死鸡`→`死机`, `山号`→`删号`, `同言无计`→`童言无忌`, `付三百二`→`负三百二`, `李曼猜想`→`黎曼猜想`, `准时`→`准是`).
   - Build `glossary[]` locking consistent Vietnamese/English renderings for every character nickname, AI/tech term, and recurring joke/slang.
2. **Natural Localization (Not Word-by-Word!)**:
   - Match pronouns & register to the actual speakers seen in `frames_4x4.jpg` (e.g. anime roommates → `tớ/cậu`, `bà/tui`, `chị em`; never stiff `tôi/bạn` or wrong-gender `ông`).
   - Localize idioms/internet slang naturally (`牛马` → `dân cày/trâu ngựa`, `没绷住` → `nhịn cười không nổi`, `沉没成本` → `lỡ đâm lao / lỗ rồi thì bỏ`, `删号跑路` → `xóa acc chuồn mất`).
   - **NEVER chop off the punchline or key noun** to save words — trim filler particles instead, never leave dangling half-sentences!
3. **Self-Audit & Time-fit Check**:
   - Slot = `end - start` (+ up to ~1s borrowed from next silence).
   - Vietnamese target: **≤ 3.6 từ/giây**; English target: **≤ 2.8 words/second**; `< 0.8s` segments: ≤ 3 words.
   - Numbers/units written TTS-friendly; no emoji, no markdown, no stage directions in `translated`.
   - Mark `confidence: "low"` + explain in `qaNote` if a line still feels uncertain so the user knows immediately what to double-check.

## Safety & Verification Output
- Never invent facts not in the source. Keep every segment id.
- Final reply ≤ 5 lines: translated count, key glossary items discovered, self-audit score, and any `low` confidence or overflow ids.
