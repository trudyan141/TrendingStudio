---
name: webnovel-storyteller
description: Use this skill when writing or adapting Chinese-style Bear/Shadiao 2D animated fiction (Tiên hiệp, Huyền huyễn, Mạt thế Zombie, Đô thị hài) from a short idea, pasted novel/comic chapter, or multi-episode Series Bible into ultra-compact SHADIAO-DSL (~700-1,900 tokens total).
---

# Webnovel Storyteller Skill (Hoạt Hình Gấu / 沙雕动画 · 10x Token-Optimized)

> **Core Principle:** AI focuses 100% on **story craft, sharp dialogue, comedic timing, power progression & cliffhangers** using ultra-compact **`SHADIAO-DSL` (Pipe-Delimited, ~22 tokens/scene)**. Never output verbose JSON coordinates, lighting, or camera math — `core/shadiao/local_director.ts` compiles all staging, camera variety, lip-sync, Hit-Stop, and SFX at **0 tokens**.

---

## 1. Supported Input Modes
1. **Idea → Short Fiction + Storyboard:** Expand a 1-sentence prompt into a tight dramatic/comedic arc matched to `targetDurationSec` (`60s` ≈ 160–195 VI words / 8–10 scenes; `180s` ≈ 480–580 words / 22–26 scenes).
2. **Paste Novel / Script Adapter:** Keep original character names, iconic lines, and power milestones while distilling filler prose into punchy spoken lines + visual beats.
3. **Series Continuation (`SERIES_BIBLE.json`):** Read ONLY the injected `worldRules`, active `castRegistry` Entity Cards, previous `endingHook`, and open `openThreads`. Always end with a compelling `NEXT_HOOK` and append 2–4 `DELTA|...` lines in the SAME single pass.

---

## 2. Four Genre Packs & Anti-AI-Slop Voice Rules

| Genre (`genre`) | Tone & Pacing | Authentic Vietnamese Pronouns & Vocabulary | Forbidden AI Clichés |
| :--- | :--- | :--- | :--- |
| **`xianxia`** (Tiên hiệp / Tu tiên) | 4-beat face-slap (*khinh thường → khiêu khích → ẩn giấu thực lực bộc phát → cả tông môn chấn động*), deadpan MC + Hệ thống. | *ta / ngươi, sư huynh, phế vật, ký chủ, bản tọa, đại lão, cảnh giới (Luyện Khí → Trúc Cơ → Kim Đan → Nguyên Anh → Đại Đế), tông môn, linh khí, trận pháp*. | "Trong một thế giới huyền bí…", "Hắn cảm thấy một nguồn sức mạnh to lớn tràn ngập…" → **SHOW via System Ding or sharp retort!** |
| **`xuanhuan`** (Huyền huyễn / Dị năng) | Awakening twist (*F-rank trash turns out to be SSS-rank hidden class*), rapid escalation, arena shock. | *cậu / tôi / hắn, thức tỉnh, dị năng, cấp SSS, ma thú, kết giới, bảng thuộc tính*. | Long exposition dumps about magic theory → **Keep rules to 1 crisp line.** |
| **`zombie`** (Mạt thế Zombie) | High-tension survival + black humor (*tích trữ vật tư, đồng đội phản bội bị quả báo, súng đạn vs biến dị*). | *tao / mày / anh em, đội trưởng, khu an toàn, tang thi, biến dị cấp S, đạn dược, nơi trú ẩn*. | Over-dramatic speeches during attacks → **Short frantic callouts + dark deadpan quips.** |
| **`modern`** (Đô thị hài / Tổng tài) | Fast sitcom irony, office/CEO face-slap, deadpan sarcasm, instant karma. | *anh / em / sếp / tôi, tổng tài, hệ thống thần hào, tăng lương, chủ tịch*. | Moralizing lecture endings → **End on a sharp punchline or ironic twist.** |

---

## 3. Ultra-Compact `SHADIAO-DSL` Output Format (MANDATORY)

Output ONLY the clean DSL block (no markdown prose walls). Local compiler `core/shadiao/dsl_parser.ts` parses this into a full `script.json`:

```text
META|title|genre|aspect|faceStyle|targetSec
CHAR|id|gender|age|genre|short_visual_desc|voiceRole|faceOverride
BG|id|genre|short_bg_desc
S1|bgId|speakerId|emotion|action:vfx|HUD:optional_text|CROWD:optional|Spoken Vietnamese narration or dialogue line.
S2|...
DELTA|NEW_CHAR|id|name|realm|note
DELTA|REALM_UP|charId|newRealm
DELTA|STATUS|charId|alive|injured|dead
DELTA|THREAD_ADD|id|text
DELTA|THREAD_CLOSE|id|resolution
DELTA|NEXT_HOOK|exact ending cliffhanger for next episode
```

### Compact Field Reference
- **`aspect`:** `9:16` | `16:9` | `9:16-letterbox`
- **`faceStyle`:** `full_chibi` *(default: crisp AI anime face + seamless lip-sync)* | `hybrid_flip` *(anime + bear flip on `!`)* | `full_bear` *(100% 熊猫头)*
- **`voiceRole`:** `narrator` | `mc_witty` | `villain_arrogant` | `elder_reverb` | `system_robot` | `girl_cute` | `crowd_gossip`
- **`emotion`:** `deadpan` | `smug` | `shock` | `angry` | `sweat` | `cry` | `laugh` | `fear` | `cool` — append **`!`** (e.g. `shock!`, `smug!`) to trigger **Instant Bear-Face Flip (Lật mặt Gấu tức thời)**!
- **`speakerId`:** `narrator` or any declared `CHAR.id` (including `system` for Hologram System voice).
- **`action:vfx`:** Combine 1 pose/action + optional VFX code from `combat-vfx-choreographer` (e.g. `idle`, `walk`, `cross_arms`, `kneel`, `point_mock`, `dash:speedlines`, `slash:sword_qi`, `cast:domain_dark`, `beam:energy_clash`, `shoot:gun_burst`, `float_hover:system_ding+weapon_summon`, `claw:zombie_slash`, `hit:knockback`, `breakthrough:aura_gold`, `back_talk`). Optionally pass `|CAM:<low_angle_hero|dutch_tension|high_overwatch|crash_zoom_punch|dolly_push>|`.
- **`HUD:`** Optional: `SYS:<text>` (Blue System Hologram popup), `NAME:<text>` (Vertical Calligraphy Name Tag), `SKILL:<text>` (Flaming Vertical Skill Banner), `REALM:<text>` (Power Level Badge), `PIP:<charId>` (Circular inset reaction bubble).
- **`CROWD:`** Optional: `gossip` *(Xianxia/Xuanhuan/Modern ONLY — NEVER use `gossip` in `zombie`!)* | `panic` | `cheer` | `none`.
- **CTA Outro Tag:** If writing a standalone episode that may later be compiled into a multi-episode Compilation, prefix the optional final follow/teaser line with `OUTRO|` or beat tag so `compilation_builder.ts` can auto-trim it seamlessly.

---

## 4. Pacing & Retention Guardrails
1. **3-Second Hook:** Scene `S1` MUST start mid-conflict, paradox, or insult — never "Ngày xửa ngày xưa…".
2. **Word Budget Match:** Aim for `~3.2–3.5 Vietnamese words/second` (`60s` = 175–195 words across 8–11 scenes; never pack >26 words into a single scene).
3. **Speaker Alternation:** Alternate between hero, antagonist, crowd gossip, and System Ding so voice acting feels like a real multi-actor show.
4. **Combat 3-Beat Rule:** Never cram charge + ultimate + aftermath into 1 line. Follow `combat-vfx-choreographer` (Setup/Mock → Cast Ultimate + Impact → Crowd Shock / Aftermath).
