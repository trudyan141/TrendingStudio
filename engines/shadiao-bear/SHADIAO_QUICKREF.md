# `shadiao-bear` Engine Quick Reference (v2.3 — Sakuga Flipbook VFX, Hybrid Skill Flow & Series)

> **Golden Rule:** NEVER write custom Three.js world code per episode. Output ultra-compact **SHADIAO-DSL** (`story.dsl`, ~22 tokens/scene) and compile at 0 tokens via `core/shadiao/local_director.ts`.

## 1. Engine Capabilities (v2.3)
- **Hybrid 1-Shot Writer + Local 0-Token Pipeline (Production Freeze):**
  1. **Antigravity (`Flash` 1–2 turns):** Reads ONLY `workspace/output/<ep>/WRITER_PACK.md` -> writes `workspace/output/<ep>/story.dsl` (default `full_chibi` clean AI faces + lip-sync; `EN:` English visual descriptions + `TARGET:<charId>` combat staging). **DO NOT** read `.ts/.js/.py` files or edit engine code during episode creation.
  2. **Local Queue (0 AGY tokens):** Compiles `story.dsl` -> `script.json` (`shadiao:compile`), runs Audio Gate (`audio:preview`), paints missing assets via **Gemini Web Free** (`shadiao:paint --provider gemini_web`), renders `--stills-only`, runs 0-token + Gemini Web/Flash-Lite Blind QA, renders MP4 (`--workers 3`), masters `-14 LUFS`, and updates `STUDIO_MEMORY.md`.
- **Articulated 2D Rig + Weapon Prop Layer (`paper_doll_rig.js` + `motion_curves.js`):** Auto neck-split (`head.png` + `body.png`) with exact shader-matched `kneel` offset, anatomical eye-chin `mouthAnchor` lip-sync, translucent hologram `uHologram` scanlines for shoulder-staged `system` spirits, 6-barrel rotary Gatling + `weapon_summon` materialize effect, visceral boss `hit` knockback + whole-body `uHitFlash` + `defeatFade`, and `beardGuard`.
- **Deterministic Sakuga Flipbook VFX (`vfx_combat.js`):** 90 MIT hand-animated KanaWorks Sakuga flipbook sprite sheets (`workspace/assets/shadiao_vault/vfx/sakuga/`) played deterministically (`frameIdx = floor(localP * totalFrames)`) for `sword_qi`, `zombie_slash`, `explosion`, `lightning_tribulation`, `acid_cloud`, `gun_burst`, `weapon_summon`, `comic_burst`, `aura_gold`, `aura_dark`, `energy_clash` — zero bloom washout, zero multi-worker flicker.
- **2.5D Cinema Camera & Dynamic HUD (`camera_25d.js` + `shadiao_hud.js`):** Supports `low_angle_hero`, `dutch_tension`, `high_overwatch`, `crash_zoom_punch`, `dolly_push`, `arena_duel_wide`, `establishing_wide`, `medium_two_shot`, `ots_back`, `whip_pan`, `impact_shake` (`|CAM:<mode>|`), System+MC duo framing lock, wide actor-head avoidance, automatic indoor crowd suppression, and 0-token QA checks.

## 2. Exact SHADIAO-DSL Syntax (100% Synced with `core/shadiao/dsl_parser.ts`)
```text
# WORLD_SETTING: <Bối cảnh thời đại/thế giới thực tế — vd: Văn phòng 1995 / Tinh cầu Tu Tiên / Xuyên không mang súng>
# POWER_SYSTEM: <realistic_tech | none_comedy | cultivation_qi | zombie_survival | hybrid:...>
# VISUAL_ALLOW: <VFX/đạo cụ khớp cốt truyện>
# VISUAL_BAN: <VFX/đạo cụ vô lý với cốt truyện này>
# STORY_SPINE: Hook -> Escalation -> Solution -> 3rd-Party Shock -> Payoff
META|<Title>|<xianxia|xuanhuan|zombie|modern>|<9:16|16:9|9:16-letterbox>|<hybrid_flip|full_bear|full_chibi|stickman>|<targetSec>
CHAR|<id>|<male|female|neutral>|<child|young|middle|elder>|<era_or_genre>|<mô tả TV ngắn>|<mc_witty|villain_arrogant|elder_reverb|system_robot|girl_cute|crowd_gossip>|<hybrid_flip|full_bear|full_chibi|stickman>|<Tên hiển thị>|EN:<pure English visual description>
BG|<bg_id>|<era_or_genre>|<mô tả bối cảnh TV ngắn>|<day|dusk|night|storm>|[VARIANT_OF:<base_bg_id>]|EN:<pure English background description>
ASSET_DECISION|<char_or_bg_id>|<REUSE:<exact_vault_id>|CREATE_NEW>|<lý do ngắn>
S1|<bg_id>|<narrator|char_id>|<emotion[!]>|<action[:vfx1+vfx2]>|[TARGET:<char_id>]|[CAM:<camera_mode>]|[HUD:...]|[CROWD:...]|<Lời thoại tiếng Việt>
OUTRO|<bg_id>|narrator|<emotion>|<action>|<Câu CTA ngắn cuối tập (luôn dùng giọng narrator, không để nhân vật nói)>
DELTA|EP_SUMMARY|<Tóm tắt đầy đủ kết cục & cao trào tập này>
DELTA|WORLD_SHIFT|<map_mới>|<power_system_mới>|<lý do chuyển map (tùy chọn khi qua map mới ở Tập 100+)>
DELTA|ITEM_ADD|<charId>|<vật phẩm/tài sản mới>
DELTA|RELATION|<charA>|<charB>|<quan hệ mới>
DELTA|ARC_PROGRESS|<tiến độ tuyến chính>
DELTA|REALM_UP|<charId>|<cảnh giới mới>
DELTA|THREAD_ADD|T1|<phục bút mở cho tập sau>
DELTA|NEXT_HOOK|<câu kết treo cho Tập N+1>
```
- **Required fields:**
  - Every `CHAR|` and `BG|` SHOULD end with `|EN:<pure English visual prompt>` (zero Vietnamese words!).
  - Every combat scene with >= 3 characters MUST include `|TARGET:<defender_char_id>|` so attacks strike the right target.
  - Default `faceStyle` is `full_chibi` (crisp AI anime eyes + chin-matched lip-sync); use `hybrid_flip` only for explicit comedy twists.
  - `HUD:` options: `HUD:SYS:<text>`, `HUD:NAME:<name>`, `HUD:SKILL:<skill>`, `HUD:REALM:<realm>`, `HUD:PIP:<charId>`.
  - `CROWD:` options: `CROWD:gossip` *(Xianxia/Modern ONLY — NEVER use in `zombie`!)*, `CROWD:panic`, `CROWD:cheer`, `CROWD:none`.

## 3. CLI Workflow (Prefix with `./scripts/env_node.sh`)
1. `npm run shadiao:setup-assets` *(1-time CC0/MIT Sakuga + Effekseer + Kenney + ONNX index)*
2. `npm run shadiao:compile -- --dsl workspace/output/<ep>/story.dsl --out workspace/output/<ep>/script.json`
3. `npm run shadiao:paint -- --dir workspace/output/<ep> --provider gemini_web` *(0 AGY tokens, paints only CREATE_NEW slots)*
4. `npm run audio:preview -- --script workspace/output/<ep>/script.json` *(generates voiceover + 30fps `audioEnvelope` + impact-synced SFX)*
5. `npm run render:shadiao -- --timeline workspace/output/<ep>/timeline.json --stills-only`
6. `npm run render:shadiao -- --timeline workspace/output/<ep>/timeline.json --workers 3 && npm run master -- --dir workspace/output/<ep>`
7. `npm run shadiao:compile-series -- --series <seriesId> --transition chapter_card`
