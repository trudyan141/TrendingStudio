---
name: cinematography-director
description: Use this skill when planning shot lists, dynamic camera choreography, scale transitions (Far-to-Macro, Macro-to-Landscape), lens optics, or multi-cut cinematography for BOTH Three.js 2D-in-3D (`threejs-2d3d`) and AI Video (`ai-video`: Google Flow / Veo 3.1 / Kling) across all AI execution modes.
---

# Cinematography Director Skill (`cinematography-director`)

> **Core Philosophy — Content Drives the Lens (NEVER Force One Gimmick):**
> Camera movement is visual storytelling psychology, NOT decorative motion. Read what changes emotionally or informationally in each narration beat FIRST, then choose the **exact shot archetype and scale tier** that serves that specific beat. Never spam `far_to_macro_dive` or `macro_to_landscape_reveal` on every shot — save extreme scale transitions for moments that genuinely demand mystery, discovery, or grand payoff, and use dialogue/comedy/parallax/diorama angles everywhere else!

---

## 1. Content-to-Camera-Arc Decision Matrix (Select Intelligently per Beat)

| Beat Content / Story Function | Best Camera Archetype(s) | Scale Tier | Why It Works Psychologically | When NOT to Use |
| :--- | :--- | :--- | :--- | :--- |
| **Mystery Object Hook / Hidden Clue / Twist Origin** *(e.g. melting mirror, tiny crack, odd coin)* | `macro_to_landscape_reveal` *(1.0m → 24m)* or `macro_dive_in` | `MACRO → WIDE` | Sparks instant 2-second curiosity on a strange object, then shocks by revealing its real-world context. | Don't use if the hook is a fast dialogue joke or crowd comparison. |
| **Finding the Cause / Geographic Funnel / Mechanism Reveal** *(e.g. skyscraper → hot pan, town → single house)* | `far_to_macro_dive` *(24m → 1.3m)* | `LANDSCAPE → MACRO` | Visual funnel: *"Out of this entire city/system, THIS single point is the culprit!"* | Don't use if we are already tight inside a small room. |
| **Grand Finale / Butterfly Effect / Systemic Payoff** *(e.g. whole city cooled, 2x boom, mountain river)* | `macro_to_landscape_reveal` *(1.3m → 28m)* or `birds_eye_god` | `MACRO → LANDSCAPE` | Emotional awe & resolution — leaves the viewer admiring the full world transformed. | Don't use if the ending is a quiet character punchline. |
| **Crowds, Urban Economics, Traffic, Queues, Comparisons** | `diorama_tilt_shift` *(38°–52° high, tele FOV 34°)* or `parallax_slider` | `MEDIUM-HIGH` | Fern-style miniature diorama makes crowds, lanes, and spatial layouts crystal clear at a glance. | Avoid for intimate 1-on-1 arguments. |
| **Monumental Buildings, Giants, Threats, Authority** | `low_angle_hero` *(y=0.4m tilting up)* or `vertical_crane` | `LOW → HIGH` | Maximizes vertical **9:16** headroom; makes skyscrapers, planes, or bosses feel towering. | Don't use on flat floor objects like coins or skillets. |
| **Physical Trajectory / Light Beams / Projectiles / Flow** | `beam_fly_through` or `fpv_chase` *(banking roll)* | `DYNAMIC TRACK` | Zero drop-off — viewer rides along the energy/airflow/projectile straight to impact. | Avoid if nothing is traveling through space. |
| **Shocking Stat, Plot Twist, Sudden Realization** | `dolly_zoom_vertigo` + `dutch_tension` *(±6° roll)* | `MEDIUM` | Background warps behind the subject (Hitchcock Vertigo), viscerally signaling psychological shock. | Use max 1–2 times per episode so impact stays special. |
| **2-Person Banter, Sarcasm, Punchline Reaction** | `ots_dialogue` → `whip_pan_snap` → `crash_zoom_punch` | `CLOSE / MEDIUM` | Snappy comedic rhythm; `crash_zoom_punch` (`backOut`) nails the spoken punchline. | Don't drift far away into landscape during dialogue! |
| **3D Artifact Inspection / Physics Demo** *(golf dimples, lens prism)* | `orbit_arc` *(±48° spherical sweep)* | `CLOSE / MEDIUM` | Proves 3D volume and surface detail smoothly without hard cuts. | Avoid if back of 2D background needs hiding. |

---

## 2. Subject Focus & `shotIntent` Rule (Objects Are Heroes Too!)

When a narration line focuses on an **object, machine, physics phenomenon, or environment** (not a human speaking), let that object be the true hero of the frame:
- **`macro_insert`** *(1.0m – 2.2m)*: Dedicated extreme close-up on a prop/clue (melting mirror drips, sizzling egg, 117°C thermometer, coin stack). Background human actors are **allowed** to stay off-screen cleanly.
- **`prop_focus`**: Action/beam/prop-led shot where props/mechanisms dominate the center while actors may stand at edges or out of frame.
- **`landscape_reveal`**: Expansive pullback or aerial establishing shot showcasing 3D skyline, terrain, or full-city transformation.
- **`hero_framing`**: Standard dialogue/reaction shot where all active speaking/reacting actors stay inside `9:16` safe margins (`|ndcX| <= 0.85`).

---

## 3. Global Rhythm & Anti-Nausea Steadicam Rules (Short-Form 9:16 Comfort)

1. **Gimbal / Steadicam Smoothness by Default (`handheld: 0`, `rollDeg: 0`):** NEVER enable handheld wobble or tilt the horizon on normal/dialogue/architecture shots — rolling the horizon back-and-forth across cuts causes viewer motion sickness. Reserve subtle Dutch tilt (`<= 3.5°`) strictly for rare horror/shock moments.
2. **NO Gratuitous Camera Shake (`impacts[]` ONLY for True Physical Collisions):** NEVER add trauma shake to yelling, talking, sunbeams, or calm transitions! Only trigger `impacts[]` (`decay >= 6.0`, crisp `0.25s` thud) on actual explosions, crashes, heavy slams, or hammer strikes.
3. **Calm, Deliberate Velocity (No Whiplash Pans):** Keep lateral glides gentle (`1.2–2.5m` over `2.5–5s`), use smooth `sineInOut` / `quadOut` curves, and never swing hard left-to-right on Cut 1 then whip right-to-left on Cut 2. Give the viewer's eyes time to read each shot!
4. **Never Repeat Consecutive Scale Tiers:** Alternate across `MACRO (1.0–2.5m)`, `HERO/MEDIUM (5–9m)`, `HIGH DIORAMA (11–16m)`, and `LANDSCAPE (16–22m)` smoothly.
5. **Multi-Cut Beats for `>= 4s` Shots:** Split longer beats into **2 calm complementary cuts** (`atRatio: 0.0` + `0.45..0.52`) — e.g. steady `macro_insert` clue → clean cut to calm `hero_framing` reaction.
6. **Always Anchor Distance Ratios:** If a scene uses `far_to_macro_dive` or `macro_to_landscape_reveal`, pair it with `createLandscapeBackdrop(...)` so wide pullbacks reveal rich skyline/hills instead of empty void edges.

---

## 4. Dual-Engine Execution Mapping

### A. For `threejs-2d3d` (Cinema Engine v2.1 — `/camera_director.js`)
- Import `{ applyDirectedCamera, SHOT_PRESETS, computePolarCameraPos } from '/camera_director.js'` and `{ createLandscapeBackdrop } from '/landscape_backdrop.js'`.
- For extreme scale arcs (`24m ↔ 1.2m`), ALWAYS use `SHOT_PRESETS.far_to_macro_dive`, `SHOT_PRESETS.macro_to_landscape_reveal`, or `logDolly: { startDist, endDist, startAz, endAz, startEl, endEl, startTarget, endTarget }` so distance scales exponentially (`d0 * (d1/d0)^u`) with smooth perceived speed and automatic Rack-Focus DoF!

### B. For `ai-video` (Google Flow / Veo 3.1 / Kling)
Translate the exact same shot grammar into crisp English `aiShot.camera` + `aiShot.prompt` lens language:
- `far_to_macro_dive` → `"Continuous high-altitude aerial drone dive plunging smoothly from wide city skyline straight down into extreme macro close-up of [subject], 35mm-to-100mm rack focus, shallow depth of field"`
- `macro_to_landscape_reveal` → `"Extreme macro close-up of [detail], rapid smooth exponential pullback crane lifting high into expansive panoramic landscape vista, crisp golden hour shadows"`
- `diorama_tilt_shift` → `"High 45-degree tilt-shift miniature diorama angle, 85mm telephoto compression, soft top-and-bottom bokeh blur, steady lateral glide"`
- `dolly_zoom_vertigo` → `"Dramatic Hitchcock dolly-zoom vertigo push-in as background stretches outward, subtle Dutch tilt, tense chiaroscuro lighting"`
- `ots_dialogue` / `crash_zoom_punch` → `"Over-the-shoulder medium close-up snapping into punchy crash-zoom reaction on speaking character, 50mm lens, organic handheld micro-motion"`
