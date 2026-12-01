# Three.js Cinema Engine v2 — Quick Reference (`engines/threejs-2d3d/`)

> **Single Source of Truth** for all AI execution modes (`Antigravity`, `Hybrid`, `Gemini Web`, and future backends). Follow this contract strictly so every generated world renders with Apple M1 Metal GPU PBR, `PCFSoftShadowMap`, `N8AO`, Mipmap `Bloom`, Rack-Focus `DepthOfField`, `AgX`, and multi-cut `CameraDirector v2`.

## 1. Exact Root-Relative Imports (Browser ESM ImportMap)
```js
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { applyDirectedCamera, SHOT_PRESETS, computePolarCameraPos } from '/camera_director.js';
import { createAtmosphericParticles, enableShadowsRecursive, MOOD_PRESETS } from '/lighting_rig.js';
import { createLandscapeBackdrop } from '/landscape_backdrop.js';
import { createAsphaltPBR, createBrickPBR, createBrushedMetalPBR, createPavementPBR, createWoodPBR } from '/pbr_textures.js';
import { createCrispBadge, createDetailedBuilding, createLushTree, createStreetLamp, createStyledCar, createTrafficLightPole } from '/prefabs.js';
import { addCyl, addOutlinedBox } from '/props.js';
import { createCharacterRig } from '/characters.js';
```
*(NEVER use relative `../prefabs.js` — `scene.html` serves all modules from `/...` and resolves `'three'` via importmap!)*

## 2. World Factory Contract (V2)
```js
export function createWorld(scene, keyLight, cinemaContext = null) {
  const lightingRig = cinemaContext?.lightingRig ?? null;
  const pipeline = cinemaContext?.pipeline ?? null;
  if (lightingRig) lightingRig.setShadowBounds(13, 0, 0);

  const root = new THREE.Group();
  scene.add(root);
  // Build per-location stages, PBR materials, lights, particles...
  enableShadowsRecursive(root, { cast: true, receive: true });

  return {
    update(t, activeScene, p, liveActors) {
      // Toggle stage.visible by activeScene.location
      // Apply mood: lightingRig?.applyMood('golden_hour', null, 0, pipeline);
    },
    applyCamera(camType, p, t, camera, activePipeline = pipeline) {
      const plan = WORLD_CAMERA_PLANS[camType] || Object.values(WORLD_CAMERA_PLANS)[0];
      applyDirectedCamera(plan, p, t, camera, activePipeline);
    },
  };
}
```

## 3. Lighting & Mood Presets (`lighting_rig.js`)
Call `lightingRig?.applyMood(moodA, moodBOrNull, blend01, pipeline)` inside `update()`:
- `crisp_daylight` — bright blue Rayleigh sky, sharp diagonal sun shadows
- `london_heatwave` — warm golden glare, high contrast, amber rim light
- `cool_shade_relief` — cool slate-blue sky & crisp architectural shade
- `golden_hour` — low dramatic sunset sun (`14°` elevation), long shadows, warm orange rim
- `cyber_lab` — deep navy tech backdrop, cyan key + magenta rim + strong bloom
- `noir_rain` — moody dark blue street, amber rim highlights, high contrast
- `cozy_cafe` — warm tungsten indoor ambience, amber bounce
- `studio_miniature` — clean daylight tabletop diorama look

## 4. Cinema PBR Materials (`pbr_textures.js` & `props.js`)
- **FORBIDDEN:** `MeshLambertMaterial`, `EdgesGeometry` hard 1px black box wireframes, flat solid-color skies when outdoor.
- **USE:**
  - `addOutlinedBox(...)` / `addCyl(...)` (auto-uses beveled `RoundedBoxGeometry` + `MeshStandardMaterial` + shadows).
  - `createBrickPBR({ brick, mortar, repeat })`, `createPavementPBR({ cool, repeat })`, `createAsphaltPBR({ repeat, wet })`, `createWoodPBR({ base, grain, repeat })`, `createBrushedMetalPBR({ base, repeat })` — spread directly into `new THREE.MeshStandardMaterial({ ...pbr, roughness: 0.82 })`.
  - Glossy vehicles / glass / metal: `new THREE.MeshPhysicalMaterial({ color, metalness: 0.6, roughness: 0.14, clearcoat: 1.0, clearcoatRoughness: 0.05 })`.
  - Selective HDR Bloom (only blooms when luminance > `1.28`!): set `emissive`, `emissiveIntensity: 2.2..3.4`, `toneMapped: false` on lamps, headlights, embers, beams, neon.
  - Add `createAtmosphericParticles({ count: 80, color: '#fde68a', area: [10, 6, 8] })` for living depth.

## 5. Content-Aware Cinematography (`camera_director.js` + `landscape_backdrop.js`)
- **Choose Camera by Beat Meaning (NEVER spam 1 gimmick!):** Match each beat's narrative intent to the best shot preset & scale tier (`MACRO 0.9–2.5m` ↔ `HERO 4–9m` ↔ `DIORAMA 11–18m` ↔ `LANDSCAPE 22–38m`). Never repeat identical camera angles/distances back-to-back.
- **3-Layer Horizon (`createLandscapeBackdrop(parent, { preset: 'london_city'|'alpine_valley'|'suburban_town'|'industrial_airfield'|'coastal_cliff', cool })`):** Add to outdoor stages so wide aerial/pullback shots reveal rich 180m skylines/hills with zero empty void edges!
- **Anti-Nausea Steadicam Rules (MANDATORY):** Default `handheld: 0` and `rollDeg: 0` (keep horizon level!). **NEVER** add `impacts[]` shake to dialogue, yelling, or normal transitions — reserve crisp short `impacts` (`decay: 6.5`) strictly for true physical crashes/slams/explosions. Keep pans gentle (`1.2–2.5m` drift with `sineInOut`) so the viewer never gets dizzy.
- **Multi-Cut & Logarithmic Scale-Arc Plan Schema** (use 2 calm cuts on shots `>= 4s` when narrative benefits):
```js
const WORLD_CAMERA_PLANS = {
  // Example A: Smooth Steadicam Macro-to-Landscape Pullback OR Far-to-Macro Dive
  scale_arc_shot: {
    cuts: [
      {
        atRatio: 0.0,
        preset: 'macro_dive_in', // shotIntent: 'macro_insert' — objects can be sole hero without actors!
        params: { target: [1.1, 0.45, 0.2], startDist: 1.75, endDist: 1.25, azimuthDeg: -14 },
      },
      {
        atRatio: 0.48,
        preset: 'macro_to_landscape_reveal', // logDolly 1.25m -> 19.5m smooth sineInOut, 0° roll, 0 shake!
        params: { target: [0, 0.8, 0.2], endTarget: [0, 1.4, -1.2], startDist: 1.25, endDist: 19.5, startAz: 6, endAz: -6, startEl: 16, endEl: 20 },
      },
    ],
  },
  // Example B: Dialogue / Crowd / Action Beat (calm Steadicam glide, 0 shake)
  dialogue_beat: {
    cuts: [
      { atRatio: 0.0, preset: 'diorama_tilt_shift', params: { target: [0, 1.0, 0.5], startAz: -12, endAz: 8, distance: 12.0 } },
      { atRatio: 0.52, preset: 'crash_zoom_punch', params: { target: [-0.7, 1.3, 2.2], startFov: 46, endFov: 34 } },
    ],
  },
};
```
- **18 Built-in `SHOT_PRESETS`:**
  - *Scale Transitions:* `far_to_macro_dive` *(24m→1.3m cause/funnel)*, `macro_to_landscape_reveal` *(1.1m→26m awe/recontextualize)*, `macro_dive_in` *(1.0–2.5m clue)*, `birds_eye_god` *(top-down)*
  - *Diorama & Architecture:* `diorama_tilt_shift` *(crowds/economics)*, `low_angle_hero`, `vertical_crane` *(tall structures)*, `parallax_slider`
  - *Kinetic & Trajectory:* `beam_fly_through`, `fpv_chase`, `orbit_arc`, `whip_pan_snap`
  - *Drama & Comedy Dialogue:* `ots_dialogue`, `reverse_angle`, `crash_zoom_punch`, `dolly_zoom_vertigo`, `dutch_tension`, `handheld_doc`
- **`shotIntent` & Safe Margins:** Presets automatically set `shotIntent` (`hero_framing` | `macro_insert` | `prop_focus` | `landscape_reveal`). When narration is about a prop/clue/landscape (`macro_insert`/`prop_focus`/`landscape_reveal`), actors may intentionally sit outside frame; for `hero_framing`, keep active actors grounded (`y >= 0`) inside `|ndcX| <= 0.85`.
