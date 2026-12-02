# Three.js Cinema Engine v3 — `WORLD-DSL` Quick Reference (`<= 1K` tok)

> **Golden Rule:** NEVER write 1,200-line `worlds/*.js` files per episode. Output **35–70 lines of pipe-delimited `WORLD-DSL`** (`~700–1,100` tokens) and compile at **0 tokens** via `npm run 3d:compile -- --dsl <ep>/world.dsl`. Legacy `worlds/*.js` v2 worlds remain 100% supported.

## 1. Hybrid 3-Tier Prop System (0-Token Resolution)
1. **Tier 1A — CC0 3D `.glb` Vault (`1,172` models via Local ONNX, 0 tok):** Write any plain English/Vietnamese prop query (e.g. `sedan taxi`, `skyscraper office`, `pine tree`, `wooden desk`, `ambulance`, `factory chimney`, `golf flag`, `coffee cup`).
2. **Tier 1B — 25 Parametric 3D Gadgets (`gadget:<name>`, 0 tok):**
   - *Data (6):* `thermometer_gauge`, `analog_clock`, `pie_clock_3d`, `bar_chart_3d`, `price_counter_board`, `speedometer_dial`
   - *Physics (7):* `energy_beam`, `airflow_streamlines`, `heat_shimmer_curls`, `impact_crater_patch`, `explosion_burst_3d`, `spotlight_cone`, `water_ripple_pool`
   - *Story (7):* `coin_stack_pile`, `gold_bar_stack`, `magnifying_glass`, `blueprint_table`, `traffic_barrier`, `floating_arrow_3d`, `warning_sign_post`
   - *Crowd/Stage (5):* `stadium_bleachers`, `conveyor_belt`, `wooden_crate_stack`, `glass_display_case`, `lab_wind_tunnel`
3. **Tier 2 — 2.5D AI Sprite Cutout (`cutout:<prompt>`, \$0 Gemini Web Free):** For unique story objects not in the `.glb` Vault or 25 gadgets.
4. **Tier 3 — Escape Hatch (`custom:<rel.js>`, `<= 50` lines JS):** ONLY when a unique 3D mechanical animation cannot be built with Tiers 1–2.

## 2. WORLD-DSL Line Grammar (1 Record Per Line)
```text
META|<Title>|<world_id>|<vi|en>|<9:16|16:9>|<durSec>|bgm=<file>|voice=<narrator>
STAGE|<stageId>|<mood>|<backdrop>|<groundMat>|particles=<#hex>
CAST|<id>|<Name>|<tall|chubby|slim|short|normal>|<suit_tie|polo_lanyard|uniform|apron|bomber|sweater|safety_vest|hoodie|cardigan>|<none|bob_clip|inventor_tufts|side_part|spiky|bun|curly_crop>|<#hex>|voice=<preset>
PROP|<id>|<stageId>|<glb query | gadget:name | prefab:name | cutout:prompt | custom:rel.js>|<PLACEMENT>|scale=1|color=#hex|params=k:v
CROWD|<id>|<stageId>|<6..24>|<CROWD_ARC(targetId,radius,spreadDeg)>|style=<commuters|spectators|workers|panic|bleachers>
S1|<stageId>|<beat>|<camPreset[+cut2Preset][@targetPropId]>|<narrator|castId>|<emotion>|<sfx>|<actorId@PLACEMENT:pose:facing;...>|Spoken line
```

## 3. Allowed Enums & 0-Token Spatial Constraints
- **Moods:** `crisp_daylight`, `london_heatwave`, `cool_shade_relief`, `golden_hour`, `cyber_lab`, `noir_rain`, `cozy_cafe`, `studio_miniature`
- **Backdrops:** `london_city`, `alpine_valley`, `suburban_town`, `industrial_airfield`, `coastal_cliff`, `indoor`, `none`
- **Grounds:** `asphalt`, `pavement`, `brick`, `wood`, `turf`, `metal`, `tile`
- **Placements (auto-grounded `y>=0`, auto-collision-free Box3):** `GROUND(x,z)`, `AT(x,y,z)`, `ON_TOP(targetId)`, `BEHIND(targetId,dist)`, `IN_FRONT(targetId,dist)`, `LEFT_OF(targetId,dist)`, `RIGHT_OF(targetId,dist)`, `LANE_FLOW(x|z,lanePos,count,1|-1)`, `CROWD_ARC(targetId,radius,spreadDeg)`
- **Camera Presets (match beat intent, vary scale tiers):** `far_to_macro_dive`, `macro_to_landscape_reveal`, `macro_dive_in`, `birds_eye_god`, `diorama_tilt_shift`, `low_angle_hero`, `vertical_crane`, `parallax_slider`, `beam_fly_through`, `fpv_chase`, `orbit_arc`, `ots_dialogue`, `reverse_angle`, `crash_zoom_punch`, `dolly_zoom_vertigo`

## 4. Surgical Blind QA Patching (Never Rewrite Whole File!)
When Blind QA fails, return ONLY the **2–5 changed DSL lines** (same key e.g. `S4|...`, `PROP|car1|...`, or `DEL|PROP|pole1`).
