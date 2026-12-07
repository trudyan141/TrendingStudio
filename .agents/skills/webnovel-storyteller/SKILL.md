---
name: webnovel-storyteller
description: Use this skill when writing or adapting Chinese-style Bear/Shadiao 2D animated fiction (Đô thị, Niên đại, Tu tiên, Huyền huyễn, Mạt thế, Xuyên không, Series chuyển map) from a short idea, pasted novel/comic chapter, or multi-episode Series Bible into ultra-compact SHADIAO-DSL.
---

# Webnovel Storyteller Skill (Hoạt Hình Gấu / 沙雕动画 · Story-Driven & Anti-AI-Voice)

> **Core Principle:** Never force a rigid genre template over the actual story! Every background, outfit, prop, and VFX MUST strictly obey the story's own `# WORLD_SETTING` & `# POWER_SYSTEM` (supporting pure modern, pure xianxia, survival, OR deliberate cross-genre / map-shift arcs like *"xuyên về tu tiên mang súng"* or *"Ep 100 phi thăng sang tinh cầu tu tiên"*).
> Write in ultra-compact **`SHADIAO-DSL` (Pipe-Delimited)** after locking your `# WORLD_SETTING` and `# STORY_SPINE` header comments. `core/shadiao/local_director.ts` compiles staging, camera choreography, lip-sync, Hit-Stop, and SFX at **0 tokens**.

---

## 1. Story-Driven World Contract (Mandatory Header Comments)

Before `META|`, ALWAYS write 4 `#` comment lines (ignored cleanly by `dsl_parser.ts`) to lock logic and prevent hallucinated props/VFX:

```text
# WORLD_SETTING: <Exact era, location, tech/social rules — e.g. "Văn phòng công nghệ năm 1995, máy 486 RAM 4MB, đĩa mềm 1.44MB">
# POWER_SYSTEM: <What power/advantage exists — e.g. "realistic_tech_ai" | "cultivation_qi" | "modern_firearms" | "hybrid:xianxia+modern_firearms">
# VISUAL_ALLOW: <Only VFX/props justified by this plot — e.g. "system_ding,speedlines,impact_bw,comic_burst,anger_vein,sweat_drop,question_marks,crow_flyby">
# VISUAL_BAN: <Everything illogical for this plot — e.g. "magic_array,energy_clash,sword_qi,domain_dark,ten_thousand_swords,lightning_tribulation,cultivation_robes">
```

- **Pure Modern / Retro 80s–90s / Office:** Use `realistic_tech_ai` or `none_comedy`. **NEVER** emit `magic_array`, `energy_clash`, `sword_qi`, `domain_dark`, `HUD:REALM` unless the plot explicitly involves magic/cultivation!
- **Special Cross-Genre / Map-Shift Stories:** If the prompt or Series event explicitly introduces cross-genre elements (*"mang Gatling xuyên về tu tiên"*, *"Đại Đế quay về đô thị"*, *"bước qua cổng không gian sang tinh cầu tu tiên"*), declare `hybrid:...` in `# POWER_SYSTEM`, justify it in `# STORY_SPINE`, and emit `DELTA|WORLD_SHIFT|...` for series continuity.

---

## 2. Chinese Webnovel Craft (`网文 / 爽文` + `去AI味` Anti-AI-Voice)

### A. The 5-Point Story Spine (`# STORY_SPINE:` — No Disjointed Filler!)
1. **Hook (0–6s):** Open mid-crisis with a **real, tangible stake** (unpaid salary, stolen project, contract deadline, life-or-death gate betrayal). Never start with *"Ngày xửa ngày xưa..."*.
2. **Escalation & Dilemma (压抑 / Thế bí):** Let the antagonist press an unfair advantage or technical/practical trap. MC MUST NOT win effortlessly on scene 3!
3. **Information / Power Gap (`信息差 · 降维打击`):** Solve the bottleneck using logic true to the setting (e.g., in 1995: compressing C/Assembly to fit 1.44MB floppy & fixing a fatal memory leak — NOT waving magic circles!). If an AI/System appears, give it witty banter or complaints about the era's limits.
4. **Third-Party Verification (`红花需绿叶配`):** Never let MC brag alone. Have the **antagonist, client, expert, or crowd** test/witness the result and collapse in shock.
5. **Payoff & Hook (`装逼打脸` + `钩子`):** Antagonist pays a real price (loses client, kneels/begs, fires themselves); MC delivers a crisp deadpan punchline (plus an open hook if serialized).

### B. Anti-AI-Voice Dialogue Rules (`去AI味`)
- **Short, Spoken Vietnamese:** Max 1–2 natural clauses per line. Sound like real people arguing, mocking, or reacting — NEVER sound like a report or Wikipedia summary.
- **Show Don't Tell:** Replace *"Hắn cảm thấy vô cùng tức giận và bất ngờ"* with sharp dialogue + reaction VFX (`anger_vein`, `sweat_drop`, `impact_bw`, `crow_flyby`).
- **Causal Chain Between Every Scene:** Scene `N+1` MUST directly answer, escalate, or counter the exact action/challenge from Scene `N`.
- **Distinct Character Voices:** Give each character a speech habit (arrogant boss uses buzzwords/threats, deadpan MC uses short ironic retorts, System/AI uses blunt numbers + dry sarcasm).
- **Avoid Poison Tropes (`防毒点`):** No childish bets (*"tao ăn bàn phím"* with zero real stakes), no sudden moral lectures at the end, no unexplained teleporting between locations without bridging the move.

---

## 3. Supported Input Modes & Duration Budgets

- **Standalone Shorts (`9:16` vertical, `60s`):** 170–200 VI words across 8–10 scenes (<= 24 words/scene).
- **Standalone Full Short (`16:9` default, `90s`):** 255–305 VI words across 11–14 scenes — ideal room for 5-point build-up + twist + payoff.
- **Serialized Episode (`120s–180s`):** 350–560 VI words across 15–24 scenes. Read `SERIES_BIBLE` (`activeWorld`, `castRegistry`, `openThreads`, `lastEpOutcome`, `endingHook`). End with `DELTA|EP_SUMMARY|...`, `DELTA|NEXT_HOOK|...`, and any `DELTA|WORLD_SHIFT|...`, `DELTA|ITEM_ADD|...`, `DELTA|RELATION|...`, `DELTA|THREAD_ADD/CLOSE|...`.

---

## 4. Ultra-Compact `SHADIAO-DSL` Output Format

```text
# WORLD_SETTING: ...
# POWER_SYSTEM: ...
# VISUAL_ALLOW: ...
# VISUAL_BAN: ...
# STORY_SPINE: Hook -> Escalation -> Solution -> Verification -> Payoff
META|<Title>|<xianxia|xuanhuan|zombie|modern>|<9:16|16:9|9:16-letterbox>|<full_chibi|hybrid_flip|full_bear>|<targetSec>
CHAR|<id>|<male|female|neutral>|<child|young|middle|elder>|<era_or_genre>|<mô tả TV ngắn>|<voiceRole>|<faceStyle>|<Tên>|EN:<pure English visual description matching WORLD_SETTING>
BG|<bg_id>|<era_or_genre>|<mô tả TV ngắn>|<day|dusk|night|storm>|[VARIANT_OF:<base_bg_id>]|EN:<pure English interior/location, NO people>
ASSET_DECISION|<id>|<REUSE:<exact_vault_id>|CREATE_NEW>|<lý do ngắn>
S1|<bg_id>|<narrator|char_id>|<emotion[!]>|<action[:vfx1+vfx2]>|[TARGET:<char_id>]|[CAM:<camera_mode>]|[HUD:...]|[CROWD:...]|<Lời thoại sắc gọn>
OUTRO|<bg_id>|narrator|<emotion>|<action>|<Câu CTA ngắn>
DELTA|EP_SUMMARY|<Tóm tắt kết cục & cao trào tập này để tập sau nối mạch>
DELTA|NEXT_HOOK|<Câu móc mở cho tập tiếp theo>
```

### Compact Field Reference
- **`voiceRole`:** `narrator` | `mc_witty` | `villain_arrogant` | `elder_reverb` | `system_robot` | `girl_cute` | `crowd_gossip`
- **`emotion`:** `deadpan` | `smug` | `shock` | `angry` | `sweat` | `cry` | `laugh` | `fear` | `cool` *(append `!` ONLY on `hybrid_flip` comedy punchlines)*
- **`CAM:` choreography (vary every 1–2 cuts!):** `establishing_wide` | `medium_two_shot` | `dolly_push` | `low_angle_hero` | `dutch_tension` | `high_overwatch` | `crash_zoom_punch` | `whip_pan` | `ots_back` (`back_talk`) | `impact_shake`
- **`HUD:`** `HUD:SYS:<text>` | `HUD:NAME:<name>` | `HUD:SKILL:<skill>` *(Fantasy/Action ONLY)* | `HUD:REALM:<realm>` *(Cultivation/Leveling ONLY)* | `HUD:PIP:<charId>`
- **`CROWD:`** `gossip` *(never in zombie survival)* | `panic` | `cheer` | `none`.
