import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { applyDirectedCamera } from '/camera_director.js';
import { createCharacterRig } from '/characters.js';
import { createLandscapeBackdrop } from '/landscape_backdrop.js';
import { createAtmosphericParticles, enableShadowsRecursive } from '/lighting_rig.js';
import {
  createAsphaltPBR,
  createBrickPBR,
  createBrushedMetalPBR,
  createPavementPBR,
} from '/pbr_textures.js';
import { createCrispBadge, createLushTree, createStreetLamp } from '/prefabs.js';
import { addCyl, addOutlinedBox } from '/props.js';

/**
 * Calm, Cinema-Grade Steadicam Choreography (`cinematography-director` Skill):
 * Zero gratuitous camera shake, zero dizzy horizon roll, and unhurried glide speeds —
 * alternating smoothly across MACRO (1.15m) <-> HERO (7-9m) <-> DIORAMA (12m) <-> LANDSCAPE (19.5m).
 */
const WORLD_CAMERA_PLANS = {
  // Shot 1: Narration ("A sleek black car mirror melts in daylight as Mark yells...")
  // Cut 1 = Steady gentle macro push-in (1.65m -> 1.28m) onto melting mirror & amber drips (0 shake, 0 roll!)
  // Cut 2 = Clean cut to calm hero medium push-in on Mark & smoking car (0 shake, 0 roll!)
  sunlit_london_curb: {
    cuts: [
      {
        atRatio: 0.0,
        preset: 'macro_dive_in',
        params: {
          target: [0.95, 0.42, 0.72],
          startDist: 1.68,
          endDist: 1.32,
          azimuthDeg: -14,
          elevationDeg: 15,
          rollDeg: 0,
        },
      },
      {
        atRatio: 0.46,
        shotIntent: 'hero_framing',
        pos: [
          [-1.35, 1.38, 8.25],
          [-0.9, 1.42, 7.95],
          [-0.45, 1.46, 7.75],
        ],
        look: [
          [-0.08, 1.12, 1.2],
          [0.02, 1.1, 1.1],
          [0.08, 1.1, 1.0],
        ],
        fov: [48, 46, 45],
        rollDeg: 0,
        easing: 'sineInOut',
        handheld: 0,
        focusPoint: [-0.35, 1.15, 1.8],
        dof: { bokehScale: 1.85, range: 5.5 },
      },
    ],
  },

  // Shot 2: Narration ("A crowd watches chef Maya fry an egg on stone...")
  // Cut 1 = Calm Fern-Style Elevated Diorama Tilt-Shift (gentle 1.8m drift, NOT a 6m whip!)
  // Cut 2 = Gentle forward glide onto Maya, sizzling pan & 117°C gauge (same left-to-right flow, 0 whiplash!)
  sidewalk_fry_spot: {
    cuts: [
      {
        atRatio: 0.0,
        shotIntent: 'hero_framing',
        pos: [
          [-1.65, 5.25, 10.65],
          [-0.55, 5.1, 10.5],
          [0.55, 4.98, 10.55],
        ],
        look: [
          [-0.08, 0.95, 0.72],
          [0.0, 0.95, 0.68],
          [0.06, 0.95, 0.7],
        ],
        fov: [42, 41, 41],
        rollDeg: 0,
        easing: 'sineInOut',
        handheld: 0,
        focusPoint: [0.0, 0.85, 0.9],
        dof: { bokehScale: 2.45, range: 5.4 },
      },
      {
        atRatio: 0.5,
        shotIntent: 'hero_framing',
        pos: [
          [-1.05, 1.48, 9.25],
          [-0.35, 1.45, 8.95],
          [0.35, 1.44, 8.75],
        ],
        look: [
          [-0.05, 1.2, 0.95],
          [0.0, 1.2, 0.9],
          [0.04, 1.22, 0.85],
        ],
        fov: [48, 47, 46],
        rollDeg: 0,
        easing: 'sineInOut',
        handheld: 0,
        focusPoint: [-0.2, 0.85, 1.6],
        dof: { bokehScale: 1.95, range: 5.2 },
      },
    ],
  },

  // Shot 3: Narration ("Designer Claire points up: 'That curved glass tower...'")
  // Cut 1 = Smooth, unhurried Worm's-Eye Vertical Tilt up the 37F curved skyscraper (0 roll)
  // Cut 2 = Calm 3/4 Elevated Frame showing concave tower, Claire & Mark (0 roll)
  tower_plaza_tilt: {
    cuts: [
      {
        atRatio: 0.0,
        shotIntent: 'hero_framing',
        pos: [
          [-1.35, 0.78, 8.85],
          [-0.75, 0.95, 8.8],
          [-0.25, 1.15, 8.85],
        ],
        look: [
          [0.12, 1.55, 0.3],
          [0.05, 2.25, -0.5],
          [0.0, 2.95, -1.1],
        ],
        fov: [54, 56, 58],
        rollDeg: 0,
        easing: 'sineInOut',
        handheld: 0,
        focusPoint: [0.0, 2.2, 0.5],
        dof: { bokehScale: 1.4, range: 8.0 },
      },
      {
        atRatio: 0.54,
        shotIntent: 'hero_framing',
        pos: [
          [2.15, 2.85, 9.45],
          [1.55, 2.65, 9.4],
          [0.95, 2.48, 9.45],
        ],
        look: [
          [-0.08, 2.2, -0.5],
          [-0.04, 2.15, -0.6],
          [0.0, 2.1, -0.65],
        ],
        fov: [53, 52, 52],
        rollDeg: 0,
        easing: 'sineInOut',
        handheld: 0,
        focusPoint: [0.0, 2.0, -0.4],
        dof: { bokehScale: 1.5, range: 8.0 },
      },
    ],
  },

  // Shot 4: Narration ("Blazing noon sunbeams bounce off the glass wall into one scorching sidewalk death ray.")
  // Cut 1 = Silky Steadicam Far-to-Macro Dive (15.5m -> 1.45m, 0 roll, 0 shake) tracing beams down to sizzling pan
  // Cut 2 = Steady gentle optical push-in on 117°C thermometer, Claire & Maya (0 roll, 0 shake!)
  optics_beam_beamline: {
    cuts: [
      {
        atRatio: 0.0,
        preset: 'far_to_macro_dive',
        params: {
          startTarget: [0.0, 2.8, -1.2],
          target: [-0.48, 0.22, 1.12],
          startDist: 15.5,
          endDist: 1.42,
          startAz: -18,
          endAz: 2,
          startEl: 30,
          endEl: 20,
          startFov: 50,
          endFov: 42,
          rollDeg: 0,
        },
      },
      {
        atRatio: 0.54,
        shotIntent: 'hero_framing',
        pos: [
          [1.05, 1.68, 9.55],
          [0.7, 1.56, 8.95],
          [0.35, 1.46, 8.45],
        ],
        look: [
          [-0.05, 1.45, 0.2],
          [-0.02, 1.42, 0.3],
          [0.0, 1.4, 0.35],
        ],
        fov: [47, 50, 53],
        rollDeg: 0,
        easing: 'sineInOut',
        handheld: 0,
        focusPoint: [-0.15, 1.25, 1.25],
        dof: { bokehScale: 2.0, range: 5.5 },
      },
    ],
  },

  // Shot 5: Narration ("Steel sunshades scatter the glare, cooling the street as Maya sighs: 'Hey, my pan froze!'")
  // Cut 1 = Calm Macro Insert (1.32m -> 1.1m) on frost crystals freezing the skillet (0 shake, 0 roll)
  // Cut 2 = Majestic Steadicam Macro-to-Landscape Pullback (1.15m -> 19.5m, sineInOut, 0 roll) revealing shaded street & skyline!
  louvers_cool_finale: {
    cuts: [
      {
        atRatio: 0.0,
        preset: 'macro_dive_in',
        params: {
          target: [-0.48, 0.16, 1.12],
          startDist: 1.32,
          endDist: 1.08,
          azimuthDeg: -5,
          elevationDeg: 21,
          rollDeg: 0,
        },
      },
      {
        atRatio: 0.38,
        preset: 'macro_to_landscape_reveal',
        params: {
          target: [-0.48, 0.25, 1.12],
          endTarget: [0.0, 1.35, -1.2],
          startDist: 1.15,
          endDist: 19.5,
          startAz: -4,
          endAz: 6,
          startEl: 19,
          endEl: 19,
          startFov: 44,
          endFov: 52,
          rollDeg: 0,
        },
      },
    ],
  },
};

function isObjectVisible(obj) {
  let cur = obj;
  while (cur) {
    if (cur.visible === false) return false;
    cur = cur.parent;
  }
  return true;
}

/** Procedural radial thermal hotspot glow disc texture */
function makeHotspotGlowTexture(hot = true) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 124);
  if (hot) {
    g.addColorStop(0, 'rgba(255, 250, 200, 0.98)');
    g.addColorStop(0.32, 'rgba(251, 146, 60, 0.85)');
    g.addColorStop(0.68, 'rgba(239, 68, 68, 0.32)');
    g.addColorStop(1, 'rgba(239, 68, 68, 0)');
  } else {
    g.addColorStop(0, 'rgba(224, 242, 254, 0.94)');
    g.addColorStop(0.45, 'rgba(125, 211, 252, 0.65)');
    g.addColorStop(0.8, 'rgba(56, 189, 248, 0.22)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Iconic British red telephone booth with clearcoat enamel & beveled glazing */
function createLondonPhoneBox() {
  const g = new THREE.Group();
  g.userData.qaKind = 'prop';
  g.name = 'london_phone_box';

  const redEnamel = new THREE.MeshPhysicalMaterial({
    color: '#c81e1e',
    roughness: 0.24,
    metalness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd',
    roughness: 0.08,
    metalness: 0.15,
    clearcoat: 1.0,
    emissive: '#38bdf8',
    emissiveIntensity: 0.18,
  });

  addOutlinedBox(g, 0.74, 0.09, 0.74, '#334155', 0, 0.045, 0, false, { roughness: 0.75, metalness: 0.2 });
  addOutlinedBox(g, 0.62, 1.92, 0.62, redEnamel, 0, 1.02, 0);
  addOutlinedBox(g, 0.5, 1.36, 0.64, glassMat, 0, 1.12, 0);
  for (const wy of [0.76, 1.12, 1.48]) {
    addOutlinedBox(g, 0.54, 0.038, 0.66, redEnamel, 0, wy, 0);
  }
  addOutlinedBox(g, 0.038, 1.4, 0.66, redEnamel, 0, 1.12, 0);

  const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.34, 0.2, 20), redEnamel);
  dome.position.set(0, 2.07, 0);
  dome.castShadow = true;
  dome.receiveShadow = true;
  g.add(dome);

  const label = createCrispBadge(0.56, 0.18, '#f8fafc', '#991b1b', [
    { text: 'TELEPHONE', x: 0.5, y: 0.54, color: '#991b1b', font: '900 130px sans-serif' },
  ]);
  label.position.set(0, 1.93, 0.33);
  g.add(label);
  return g;
}

/**
 * Cinema-grade obsidian-black luxury sports car (clearcoat automotive paint,
 * brushed alloy wheels, HDR bloom LED lights, persistent melted mirror & char continuity).
 */
function createLuxurySportsCar({
  mirrorDamage = 'melting',
  scale = 1.0,
  name = 'black_sports_car',
} = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'vehicle';
  g.name = name;

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: '#0b1220',
    metalness: 0.62,
    roughness: 0.16,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#1e3a5f',
    metalness: 0.32,
    roughness: 0.06,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const carbonMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.35,
    roughness: 0.45,
  });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#e2e8f0',
    metalness: 0.9,
    roughness: 0.18,
  });
  const tireMat = new THREE.MeshStandardMaterial({
    color: '#090d16',
    metalness: 0.05,
    roughness: 0.88,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: '#fef3c7',
    emissiveIntensity: 2.6,
    roughness: 0.1,
    toneMapped: false,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#fecaca',
    emissive: '#ef4444',
    emissiveIntensity: 2.8,
    roughness: 0.15,
    toneMapped: false,
  });

  // Ground contact shadow pad right beneath chassis for deep grounded presence
  const shC = document.createElement('canvas');
  shC.width = 128;
  shC.height = 128;
  const shCtx = shC.getContext('2d');
  const shG = shCtx.createRadialGradient(64, 64, 10, 64, 64, 60);
  shG.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  shG.addColorStop(0.65, 'rgba(2, 6, 23, 0.32)');
  shG.addColorStop(1, 'rgba(2, 6, 23, 0)');
  shCtx.fillStyle = shG;
  shCtx.fillRect(0, 0, 128, 128);
  const carContactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.35, 1.32),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shC), transparent: true, depthWrite: false })
  );
  carContactShadow.rotation.x = -Math.PI / 2;
  carContactShadow.position.set(0, 0.012, 0);
  g.add(carContactShadow);

  // Lower aero splitter + sculpted beveled coupe body
  addOutlinedBox(g, 2.0, 0.065, 0.94, carbonMat, 0, 0.11, 0, false, { radius: 0.02 });
  addOutlinedBox(g, 1.92, 0.25, 0.88, paintMat, 0, 0.25, 0, false, { radius: 0.055 });

  // Sculpted front hood wedge (+X front)
  const hood = new THREE.Mesh(new RoundedBoxGeometry(0.64, 0.13, 0.82, 2, 0.03), paintMat);
  hood.position.set(0.6, 0.35, 0);
  hood.rotation.z = -0.14;
  hood.castShadow = true;
  hood.receiveShadow = true;
  g.add(hood);

  // Sleek low coupe greenhouse cabin & raked windshield
  addOutlinedBox(g, 0.78, 0.24, 0.7, paintMat, -0.12, 0.49, 0, false, { radius: 0.05 });
  const windshield = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.24, 0.66, 2, 0.025), glassMat);
  windshield.position.set(0.3, 0.46, 0);
  windshield.rotation.z = -0.78;
  windshield.castShadow = true;
  g.add(windshield);
  addOutlinedBox(g, 0.66, 0.16, 0.72, glassMat, -0.14, 0.48, 0, false, { radius: 0.025 });

  // Carbon rear wing spoiler
  addOutlinedBox(g, 0.08, 0.1, 0.62, carbonMat, -0.84, 0.41, 0, false, { radius: 0.015 });
  addOutlinedBox(g, 0.22, 0.04, 0.88, carbonMat, -0.88, 0.48, 0, false, { radius: 0.015 });

  // HDR Bloom Headlights & Taillights
  for (const lz of [-0.28, 0.28]) {
    addOutlinedBox(g, 0.055, 0.068, 0.19, headlightMat, 0.95, 0.27, lz, true, { radius: 0.015 });
    addOutlinedBox(g, 0.055, 0.065, 0.21, taillightMat, -0.95, 0.27, lz, true, { radius: 0.015 });
  }

  // Wide sports tires + gleaming silver turbine alloy rims
  for (const wx of [-0.56, 0.56]) {
    for (const wz of [-0.43, 0.43]) {
      const tire = addCyl(g, 0.175, 0.175, 0.125, 22, tireMat, wx, 0.175, wz);
      tire.rotation.x = Math.PI / 2;
      const rim = addCyl(g, 0.11, 0.11, 0.138, 18, alloyMat, wx, 0.175, wz);
      rim.rotation.x = Math.PI / 2;
    }
  }

  // Intact far side mirror (+Z)
  addOutlinedBox(g, 0.12, 0.08, 0.11, paintMat, 0.24, 0.44, 0.46, false, { radius: 0.02 });

  let meltMirrorGroup = null;
  let emberMat = null;
  let scorchEmberMesh = null;
  const dripBeads = [];

  if (mirrorDamage !== 'intact') {
    meltMirrorGroup = new THREE.Group();
    meltMirrorGroup.position.set(0.24, 0.42, -0.44);
    meltMirrorGroup.rotation.set(0.68, 0, -0.34);
    addOutlinedBox(meltMirrorGroup, 0.15, 0.08, 0.13, carbonMat, 0, 0, -0.05, false, { radius: 0.02 });

    emberMat = new THREE.MeshStandardMaterial({
      color: mirrorDamage === 'charred_cooled' ? '#334155' : '#ffedd5',
      emissive: mirrorDamage === 'charred_cooled' ? '#000000' : '#f97316',
      emissiveIntensity: mirrorDamage === 'charred_cooled' ? 0 : 3.2,
      roughness: 0.35,
      toneMapped: false,
    });
    const emberRim = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.048, 0.11, 2, 0.015), emberMat);
    emberRim.position.set(0, -0.04, -0.05);
    meltMirrorGroup.add(emberRim);
    g.add(meltMirrorGroup);

    // Permanent dark charred soot blister streak along door panel below mirror
    const scCanvas = document.createElement('canvas');
    scCanvas.width = 128;
    scCanvas.height = 128;
    const scCtx = scCanvas.getContext('2d');
    const sg = scCtx.createRadialGradient(64, 48, 8, 64, 64, 58);
    sg.addColorStop(0, 'rgba(10, 15, 26, 0.98)');
    sg.addColorStop(0.5, 'rgba(42, 52, 68, 0.85)');
    sg.addColorStop(1, 'rgba(15, 23, 42, 0)');
    scCtx.fillStyle = sg;
    scCtx.fillRect(0, 0, 128, 128);
    const scTex = new THREE.CanvasTexture(scCanvas);
    scTex.colorSpace = THREE.SRGBColorSpace;
    const scorchChar = new THREE.Mesh(
      new THREE.PlaneGeometry(0.48, 0.32),
      new THREE.MeshBasicMaterial({ map: scTex, transparent: true })
    );
    scorchChar.position.set(0.18, 0.27, -0.448);
    scorchChar.rotation.y = Math.PI;
    g.add(scorchChar);

    // Glowing HDR amber ember core over the dark char
    const emCanvas = document.createElement('canvas');
    emCanvas.width = 128;
    emCanvas.height = 128;
    const emCtx = emCanvas.getContext('2d');
    const eg = emCtx.createRadialGradient(64, 46, 4, 64, 52, 48);
    eg.addColorStop(0, 'rgba(255, 220, 140, 0.96)');
    eg.addColorStop(0.42, 'rgba(249, 115, 22, 0.72)');
    eg.addColorStop(1, 'rgba(194, 65, 12, 0)');
    emCtx.fillStyle = eg;
    emCtx.fillRect(0, 0, 128, 128);
    const emTex = new THREE.CanvasTexture(emCanvas);
    emTex.colorSpace = THREE.SRGBColorSpace;
    scorchEmberMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42, 0.28),
      new THREE.MeshBasicMaterial({
        map: emTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        opacity: mirrorDamage === 'melting' ? 1.0 : mirrorDamage === 'charred_hot' ? 0.68 : 0.0,
      })
    );
    scorchEmberMesh.position.set(0.18, 0.28, -0.452);
    scorchEmberMesh.rotation.y = Math.PI;
    g.add(scorchEmberMesh);

    // Molten / hardened plastic drips clinging below the warped mirror
    for (let i = 0; i < 4; i++) {
      const isHotDrop = i === 0 && mirrorDamage !== 'charred_cooled';
      const dropMat = new THREE.MeshStandardMaterial({
        color: isHotDrop ? '#ffedd5' : '#0f172a',
        emissive: isHotDrop ? '#f97316' : '#000000',
        emissiveIntensity: isHotDrop ? 3.2 : 0,
        roughness: 0.25,
        toneMapped: !isHotDrop,
      });
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.03 - i * 0.003, 14, 12), dropMat);
      drop.scale.set(0.85, 1.5, 0.85);
      drop.position.set(0.24 + (i % 2 === 0 ? -0.02 : 0.025), 0.35 - i * 0.065, -0.49);
      g.add(drop);
      dripBeads.push({ mesh: drop, mat: dropMat, phase: i * 0.24 });
    }
  } else {
    addOutlinedBox(g, 0.12, 0.08, 0.11, paintMat, 0.24, 0.44, -0.46, false, { radius: 0.02 });
  }

  g.scale.setScalar(scale);
  return { group: g, meltMirrorGroup, dripBeads, emberMat, scorchEmberMesh };
}

/**
 * Towering 37-story curved concave glass skyscraper (20 Fenchurch St "Walkie-Talkie")
 * with high-reflection physical curtain-wall glazing, dark anodized steel mullions,
 * and brushed aluminum sunshade louvers.
 */
function createConcaveSkyscraper({ withLouvers = false, totalHeight = 9.8, name = 'concave_tower' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'building';
  g.name = name;

  const arcRadius = 5.4;
  const centerZ = 1.65;
  const bayCount = 9;
  const angleSpan = 0.96;
  const floorBands = 12;
  const bandH = totalHeight / floorBands;

  const glassMatA = new THREE.MeshPhysicalMaterial({
    color: '#0369a1',
    metalness: 0.68,
    roughness: 0.09,
    clearcoat: 1.0,
    clearcoatRoughness: 0.04,
  });
  const glassMatB = new THREE.MeshPhysicalMaterial({
    color: '#0ea5e9',
    metalness: 0.58,
    roughness: 0.11,
    clearcoat: 1.0,
    clearcoatRoughness: 0.05,
  });
  const glintMat = new THREE.MeshBasicMaterial({
    color: '#fef3c7',
    transparent: true,
    opacity: 0.35,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: '#1e293b',
    metalness: 0.78,
    roughness: 0.32,
  });
  const brushedPbr = createBrushedMetalPBR({ base: '#d8e1ec', repeat: [2, 1] });
  const louverMat = new THREE.MeshStandardMaterial({
    ...brushedPbr,
    metalness: 0.85,
    roughness: 0.28,
  });

  const louverBlades = [];
  const glintStrips = [];

  // Architectural stone & glass lobby plinth
  addOutlinedBox(g, 5.4, 0.88, 2.3, '#1e293b', 0, 0.44, -4.1, false, { roughness: 0.55, metalness: 0.25 });

  for (let b = 0; b < bayCount; b++) {
    const u = b / (bayCount - 1) - 0.5;
    const theta = u * angleSpan;
    const bayWidth = (arcRadius * angleSpan) / bayCount + 0.04;

    for (let f = 0; f < floorBands; f++) {
      const y = (f + 0.5) * bandH + 0.3;
      const heightRatio = f / (floorBands - 1);
      const flare = 0.88 + heightRatio * 0.24;
      const rNow = arcRadius - heightRatio * 0.42;
      const bx = Math.sin(theta) * rNow * flare;
      const bz = centerZ - Math.cos(theta) * rNow;

      const panelGroup = new THREE.Group();
      panelGroup.position.set(bx, y, bz);
      panelGroup.rotation.y = -theta;
      panelGroup.rotation.x = 0.065;

      const gMat = (b + f) % 2 === 0 ? glassMatA : glassMatB;
      const glass = new THREE.Mesh(new RoundedBoxGeometry(bayWidth * flare, bandH * 0.86, 0.34, 1, 0.015), gMat);
      glass.castShadow = true;
      glass.receiveShadow = true;
      panelGroup.add(glass);

      const spandrel = new THREE.Mesh(new THREE.BoxGeometry(bayWidth * flare + 0.05, bandH * 0.14, 0.42), steelMat);
      spandrel.position.y = -bandH * 0.44;
      spandrel.castShadow = true;
      panelGroup.add(spandrel);

      // Vertical architectural steel mullion fin
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.05, bandH, 0.42), steelMat);
      mullion.position.x = bayWidth * flare * 0.5;
      panelGroup.add(mullion);

      if ((b + f) % 3 === 0) {
        const strip = new THREE.Mesh(
          new THREE.PlaneGeometry(bayWidth * flare * 0.72, bandH * 0.65),
          glintMat.clone()
        );
        strip.position.set(0, 0, 0.19);
        panelGroup.add(strip);
        glintStrips.push(strip);
      }

      if (withLouvers && f >= 1) {
        const louverPivot = new THREE.Group();
        louverPivot.position.set(0, 0.12, 0.26);
        const blade = new THREE.Mesh(new RoundedBoxGeometry(bayWidth * flare + 0.02, 0.055, 0.35, 1, 0.012), louverMat);
        blade.castShadow = true;
        blade.receiveShadow = true;
        louverPivot.add(blade);

        const lowerPivot = new THREE.Group();
        lowerPivot.position.set(0, -0.18, 0.26);
        const blade2 = new THREE.Mesh(new RoundedBoxGeometry(bayWidth * flare + 0.02, 0.055, 0.35, 1, 0.012), louverMat);
        blade2.castShadow = true;
        blade2.receiveShadow = true;
        lowerPivot.add(blade2);

        panelGroup.add(louverPivot);
        panelGroup.add(lowerPivot);
        louverBlades.push(louverPivot, lowerPivot);
      }

      g.add(panelGroup);
    }
  }

  // Sculpted Sky-Garden curved roof crown with glowing atrium strip
  const crownY = totalHeight + 0.48;
  addOutlinedBox(g, 5.5, 0.34, 1.4, steelMat, 0, crownY, -3.55);
  addOutlinedBox(g, 4.95, 0.24, 0.92, '#7dd3fc', 0, crownY + 0.26, -3.45, true, { emissiveIntensity: 1.45 });

  return { group: g, louverBlades, glintStrips };
}

/** Dynamic 3D Mercury Thermometer Gauge with PBR housing & HDR glowing mercury stem */
function createThermometerGauge({ x = 0, z = -0.55, scale = 1.0, name = 'thermometer' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'prop';
  g.name = name;
  g.position.set(x, 0, z);

  addOutlinedBox(g, 0.54, 0.18, 0.46, '#1e293b', 0, 0.09, 0, false, { roughness: 0.45, metalness: 0.5 });
  addOutlinedBox(g, 0.46, 1.98, 0.16, '#f1f5f9', 0, 1.15, 0, false, { roughness: 0.35, metalness: 0.15 });

  const scaleCanvas = document.createElement('canvas');
  scaleCanvas.width = 256;
  scaleCanvas.height = 512;
  const sCtx = scaleCanvas.getContext('2d');
  sCtx.fillStyle = '#f8fafc';
  sCtx.fillRect(0, 0, 256, 512);
  sCtx.strokeStyle = '#334155';
  sCtx.lineWidth = 5;
  for (let y = 70; y <= 410; y += 34) {
    sCtx.beginPath();
    sCtx.moveTo(42, y);
    sCtx.lineTo(80, y);
    sCtx.moveTo(176, y);
    sCtx.lineTo(214, y);
    sCtx.stroke();
  }
  sCtx.fillStyle = '#dc2626';
  sCtx.font = '900 32px sans-serif';
  sCtx.textAlign = 'left';
  sCtx.fillText('120°', 178, 82);
  sCtx.fillStyle = '#0284c7';
  sCtx.fillText('20°', 178, 396);
  const scaleTex = new THREE.CanvasTexture(scaleCanvas);
  scaleTex.colorSpace = THREE.SRGBColorSpace;
  scaleTex.anisotropy = 8;
  const scalePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 1.75),
    new THREE.MeshBasicMaterial({ map: scaleTex })
  );
  scalePlane.position.set(0, 1.15, 0.088);
  g.add(scalePlane);

  const bulbMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 1.8,
    roughness: 0.15,
    toneMapped: false,
  });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 16), bulbMat);
  bulb.position.set(0, 0.44, 0.11);
  g.add(bulb);

  const mercuryMat = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#ef4444',
    emissiveIntensity: 1.6,
    roughness: 0.2,
    toneMapped: false,
  });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 14), mercuryMat);
  stem.position.set(0, 0.52, 0.11);
  g.add(stem);

  const hdrCanvas = document.createElement('canvas');
  hdrCanvas.width = 512;
  hdrCanvas.height = 192;
  const hCtx = hdrCanvas.getContext('2d');
  const hTex = new THREE.CanvasTexture(hdrCanvas);
  hTex.colorSpace = THREE.SRGBColorSpace;
  hTex.anisotropy = 8;
  const hdrPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.36),
    new THREE.MeshBasicMaterial({ map: hTex, transparent: true })
  );
  hdrPlane.position.set(0, 2.34, 0.05);
  g.add(hdrPlane);

  let lastKey = '';
  function setTemperature(tempC, labelPrefix = '') {
    const rounded = Math.round(tempC);
    const hot = rounded >= 50;
    const key = `${rounded}|${labelPrefix}`;
    const ratio = Math.min(1, Math.max(0.12, (tempC - 5) / 120));
    const stemH = 0.25 + ratio * 1.15;
    stem.scale.y = stemH;
    stem.position.y = 0.46 + stemH / 2;

    const col = hot ? (rounded >= 90 ? '#ef4444' : '#f97316') : '#38bdf8';
    bulbMat.color.set(col);
    bulbMat.emissive.set(col);
    mercuryMat.color.set(col);
    mercuryMat.emissive.set(col);

    if (key === lastKey) return;
    lastKey = key;

    hCtx.clearRect(0, 0, 512, 192);
    hCtx.fillStyle = hot ? '#450a0a' : '#082f49';
    hCtx.beginPath();
    hCtx.roundRect(8, 8, 496, 176, 26);
    hCtx.fill();
    hCtx.strokeStyle = hot ? '#fb923c' : '#38bdf8';
    hCtx.lineWidth = 12;
    hCtx.stroke();

    hCtx.textAlign = 'center';
    hCtx.textBaseline = 'middle';
    if (labelPrefix) {
      hCtx.fillStyle = hot ? '#fed7aa' : '#bae6fd';
      hCtx.font = '800 40px "Avenir Next", "SF Pro Display", sans-serif';
      hCtx.fillText(labelPrefix, 256, 56);
      hCtx.fillStyle = '#ffffff';
      hCtx.font = '900 72px "Avenir Next", "SF Pro Display", sans-serif';
      hCtx.fillText(`${rounded}°C`, 256, 130);
    } else {
      hCtx.fillStyle = '#ffffff';
      hCtx.font = '900 88px "Avenir Next", "SF Pro Display", sans-serif';
      hCtx.fillText(`${rounded}°C`, 256, 98);
    }
    hTex.needsUpdate = true;
  }

  g.scale.setScalar(scale);
  return { group: g, setTemperature };
}

/** Cast-iron skillet + glossy sunny-side-up fried egg + HDR glowing thermal pavement disc */
function createSkilletAndEgg({ x = 0.0, z = 1.05, name = 'sidewalk_skillet' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'prop';
  g.name = name;
  g.position.set(x, 0, z);

  const hotMat = new THREE.MeshBasicMaterial({
    map: makeHotspotGlowTexture(true),
    transparent: true,
    opacity: 0.95,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const coolMat = new THREE.MeshBasicMaterial({
    map: makeHotspotGlowTexture(false),
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const glowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.55), hotMat);
  glowDisc.rotation.x = -Math.PI / 2;
  glowDisc.position.set(0, 0.018, 0);
  g.add(glowDisc);

  const panMat = new THREE.MeshStandardMaterial({ color: '#1b2230', metalness: 0.72, roughness: 0.42 });
  const panBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.07, 28), panMat);
  panBase.position.set(0, 0.055, 0);
  panBase.castShadow = true;
  panBase.receiveShadow = true;
  g.add(panBase);

  const panRim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.036, 12, 28), panMat);
  panRim.rotation.x = Math.PI / 2;
  panRim.position.set(0, 0.09, 0);
  panRim.castShadow = true;
  g.add(panRim);

  const handle = addOutlinedBox(g, 0.44, 0.045, 0.09, panMat, 0.56, 0.085, 0, false, { radius: 0.015 });
  handle.rotation.z = 0.14;

  const whiteMat = new THREE.MeshPhysicalMaterial({ color: '#f8fafc', roughness: 0.28, clearcoat: 0.55 });
  const eggWhite = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.025, 24), whiteMat);
  eggWhite.scale.set(1.12, 1, 0.92);
  eggWhite.position.set(-0.02, 0.095, 0.02);
  eggWhite.receiveShadow = true;
  g.add(eggWhite);

  const yolkMat = new THREE.MeshPhysicalMaterial({ color: '#facc15', roughness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.06 });
  const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.095, 20, 16), yolkMat);
  yolk.scale.set(1, 0.58, 1);
  yolk.position.set(-0.02, 0.12, 0.02);
  yolk.castShadow = true;
  g.add(yolk);

  const frostGroup = new THREE.Group();
  frostGroup.visible = false;
  const frostMat = new THREE.MeshPhysicalMaterial({
    color: '#e0f2fe',
    emissive: '#38bdf8',
    emissiveIntensity: 0.6,
    roughness: 0.14,
    clearcoat: 1.0,
    transparent: true,
    opacity: 0.88,
  });
  const frostRing = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.042, 12, 28), frostMat);
  frostRing.rotation.x = Math.PI / 2;
  frostRing.position.set(0, 0.1, 0);
  frostGroup.add(frostRing);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), frostMat);
    crystal.position.set(Math.cos(a) * 0.29, 0.13, Math.sin(a) * 0.27);
    crystal.rotation.y = a;
    frostGroup.add(crystal);
  }
  g.add(frostGroup);

  // Soft radial steam/chill wisps (replaces chunky hard spheres)
  const wispC = document.createElement('canvas');
  wispC.width = 64;
  wispC.height = 64;
  const wCtx = wispC.getContext('2d');
  const wg = wCtx.createRadialGradient(32, 32, 2, 32, 32, 30);
  wg.addColorStop(0, 'rgba(255,255,255,0.9)');
  wg.addColorStop(0.5, 'rgba(255,255,255,0.4)');
  wg.addColorStop(1, 'rgba(255,255,255,0)');
  wCtx.fillStyle = wg;
  wCtx.fillRect(0, 0, 64, 64);
  const wispTex = new THREE.CanvasTexture(wispC);

  const puffs = [];
  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: wispTex,
        color: '#ffffff',
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
      })
    );
    puff.position.set((i - 2.5) * 0.08, 0.2 + i * 0.08, (i % 2 === 0 ? 1 : -1) * 0.05);
    g.add(puff);
    puffs.push({ mesh: puff, offset: i * 0.18 });
  }

  function updateSkillet(t, { mode = 'hot', frozen = false } = {}) {
    const effectiveMode = frozen ? 'frozen' : mode;
    const isFrozen = effectiveMode === 'frozen';
    const isHot = effectiveMode === 'hot';

    glowDisc.material = isFrozen ? coolMat : hotMat;
    glowDisc.material.opacity = isHot ? 0.95 : isFrozen ? 0.85 : 0.3;
    const pulse = isHot ? 1 + Math.sin(t * 5.2) * 0.06 : 1.0;
    glowDisc.scale.set(pulse, pulse, 1);

    panMat.color.set(isFrozen ? '#334155' : '#1b2230');
    whiteMat.color.set(isFrozen ? '#dbeafe' : '#f8fafc');
    yolkMat.color.set(isFrozen ? '#93c5fd' : '#facc15');
    frostGroup.visible = isFrozen;

    puffs.forEach((pf, idx) => {
      pf.mesh.visible = isHot || isFrozen;
      if (!pf.mesh.visible) return;
      const cycle = (t * (isFrozen ? 0.55 : 1.15) + pf.offset) % 1;
      pf.mesh.position.y = 0.16 + cycle * 0.68;
      pf.mesh.position.x = Math.sin(t * 3 + idx * 1.4) * 0.08 + (idx - 2.5) * 0.06;
      const sc = 0.14 + cycle * 0.26;
      pf.mesh.scale.set(sc, sc, 1);
      pf.mesh.material.color.set(isFrozen ? '#bae6fd' : '#fff7ed');
      pf.mesh.material.opacity = (1 - cycle) * (isFrozen ? 0.48 : 0.62);
    });
  }

  return { group: g, updateSkillet };
}

/** Crowd safety barrier for Shot 2 (qaKind = 'furniture') */
function createCrowdBarrier(width = 4.6, z = -0.35, name = 'crowd_barrier') {
  const g = new THREE.Group();
  g.userData.qaKind = 'furniture';
  g.name = name;
  g.position.set(0, 0, z);

  const postMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.72, roughness: 0.34 });
  const railMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', metalness: 0.35, roughness: 0.38 });

  const postXs = [-width / 2, -width / 4, 0, width / 4, width / 2];
  for (const px of postXs) {
    addCyl(g, 0.045, 0.055, 0.72, 14, postMat, px, 0.36, 0);
    addCyl(g, 0.075, 0.075, 0.04, 14, railMat, px, 0.72, 0);
  }
  addOutlinedBox(g, width, 0.065, 0.048, railMat, 0, 0.64, 0, false, { radius: 0.015 });
  addOutlinedBox(g, width, 0.045, 0.042, postMat, 0, 0.36, 0, false, { radius: 0.012 });
  return g;
}

/** Animated glowing HDR rising heat-shimmer ribbons */
function createHeatCurls(parent, originX, originZ, count = 4) {
  const curls = [];
  for (let i = 0; i < count; i++) {
    const pts = [
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0.08, 0.32, 0.04),
      new THREE.Vector3(-0.08, 0.68, -0.04),
      new THREE.Vector3(0.05, 1.05, 0.02),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.02, 8, false),
      new THREE.MeshBasicMaterial({
        color: '#fb923c',
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    mesh.position.set(originX + (i - (count - 1) / 2) * 0.24, 0.08, originZ + (i % 2) * 0.14);
    parent.add(mesh);
    curls.push({ mesh, baseX: mesh.position.x, phase: i * 1.4 });
  }
  return {
    update(t) {
      for (const c of curls) {
        c.mesh.position.y = 0.06 + ((t * 0.55 + c.phase * 0.18) % 0.45);
        c.mesh.position.x = c.baseX + Math.sin(t * 4.5 + c.phase) * 0.045;
        c.mesh.rotation.y = t * 1.6 + c.phase;
      }
    },
  };
}

/**
 * Rich PBR London street backdrop:
 * Yorkstone pavement (normal+roughness), weathered asphalt, historic red brick townhouses
 * with stone cornices & recessed lit shopfronts, plus distant horizon blocks for oblique shots!
 */
function createLondonStreetBackdrop(
  parent,
  { cool = false, includeRoad = true, openCenter = true, shopSpreadX = 3.55 } = {}
) {
  const pavePbr = createPavementPBR({ cool, repeat: [11, 11] });
  const paveMat = new THREE.MeshStandardMaterial({
    ...pavePbr,
    roughness: 0.82,
    metalness: 0.04,
    normalScale: new THREE.Vector2(0.85, 0.85),
  });

  const asphaltPbr = createAsphaltPBR({ repeat: [10, 2], withLaneDash: false, wet: cool });
  const asphaltMat = new THREE.MeshStandardMaterial({
    ...asphaltPbr,
    roughness: cool ? 0.55 : 0.78,
    metalness: 0.06,
    normalScale: new THREE.Vector2(0.9, 0.9),
  });

  const sidewalk = new THREE.Mesh(new THREE.PlaneGeometry(54, 54), paveMat);
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, -0.005, 0);
  sidewalk.receiveShadow = true;
  parent.add(sidewalk);

  if (includeRoad) {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(54, 4.5), asphaltMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.002, -0.45);
    road.receiveShadow = true;
    parent.add(road);

    const curb = addOutlinedBox(parent, 38, 0.08, 0.2, cool ? '#94a3b8' : '#d6d3d1', 0, 0.04, 1.72, false, {
      roughness: 0.85,
      radius: 0.02,
    });
    curb.userData.qaKind = 'prop';
    const yellowLineMat = new THREE.MeshStandardMaterial({ color: '#eab308', roughness: 0.65 });
    addOutlinedBox(parent, 32, 0.012, 0.05, yellowLineMat, 0, 0.01, 1.54, false, { bevel: false, castShadow: false });
    addOutlinedBox(parent, 32, 0.012, 0.05, yellowLineMat, 0, 0.01, 1.44, false, { bevel: false, castShadow: false });
  }

  // Historic London red & warm terracotta PBR brick walls
  const brickLPbr = createBrickPBR({ brick: '#a84432', mortar: '#e5ddd0', repeat: [2.2, 3.2], seed: 71 });
  const brickRPbr = createBrickPBR({ brick: '#8c3523', mortar: '#ddd2c0', repeat: [2.2, 3.2], seed: 89 });
  const brickMatL = new THREE.MeshStandardMaterial({ ...brickLPbr, roughness: 0.88, metalness: 0.02, normalScale: new THREE.Vector2(1.0, 1.0) });
  const brickMatR = new THREE.MeshStandardMaterial({ ...brickRPbr, roughness: 0.88, metalness: 0.02, normalScale: new THREE.Vector2(1.0, 1.0) });
  const corniceMat = new THREE.MeshStandardMaterial({ color: '#e7e5e4', roughness: 0.75, metalness: 0.05 });
  const slateTrimMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.5, metalness: 0.35 });
  const warmWinMat = new THREE.MeshStandardMaterial({
    color: cool ? '#bae6fd' : '#fef3c7',
    emissive: cool ? '#38bdf8' : '#fbbf24',
    emissiveIntensity: cool ? 0.45 : 0.72,
    roughness: 0.12,
    metalness: 0.2,
  });
  const coolWinMat = new THREE.MeshPhysicalMaterial({
    color: '#7dd3fc',
    metalness: 0.45,
    roughness: 0.08,
    clearcoat: 1.0,
    emissive: '#0284c7',
    emissiveIntensity: 0.25,
  });

  // Left historic brick townhouse + Bakery storefront
  const leftBldg = new THREE.Group();
  leftBldg.userData.qaKind = 'building';
  leftBldg.name = 'london_left_shop';
  leftBldg.position.set(-shopSpreadX, 0, -2.55);
  addOutlinedBox(leftBldg, 2.75, 4.7, 2.6, brickMatL, 0, 2.35, 0, false, { radius: 0.04 });
  addOutlinedBox(leftBldg, 2.9, 0.26, 2.74, slateTrimMat, 0, 4.82, 0, false, { radius: 0.03 });
  addOutlinedBox(leftBldg, 2.86, 0.14, 2.7, corniceMat, 0, 1.98, 0, false, { radius: 0.02 });
  addOutlinedBox(leftBldg, 2.25, 1.2, 0.16, '#1c1917', 0, 0.72, 1.26, false, { roughness: 0.4, metalness: 0.3 });
  addOutlinedBox(leftBldg, 1.88, 0.9, 0.18, warmWinMat, 0, 0.72, 1.28, false, { castShadow: false });
  const leftSign = createCrispBadge(1.25, 0.36, '#1e293b', '#f59e0b', [
    { text: 'BAKERY', x: 0.5, y: 0.53, color: '#fef3c7', font: '900 135px sans-serif' },
  ]);
  leftSign.position.set(0.42, 1.62, 1.38);
  leftBldg.add(leftSign);
  for (const wy of [2.62, 3.74]) {
    for (const wx of [-0.62, 0.62]) {
      addOutlinedBox(leftBldg, 0.62, 0.78, 0.09, corniceMat, wx, wy, 1.28, false, { radius: 0.015 });
      addOutlinedBox(leftBldg, 0.46, 0.62, 0.11, warmWinMat, wx, wy, 1.29, false, { castShadow: false });
      addOutlinedBox(leftBldg, 0.68, 0.08, 0.16, corniceMat, wx, wy - 0.42, 1.32, false, { radius: 0.015 });
    }
  }
  parent.add(leftBldg);

  // Right historic brick townhouse + Books storefront
  const rightBldg = new THREE.Group();
  rightBldg.userData.qaKind = 'building';
  rightBldg.name = 'london_right_shop';
  rightBldg.position.set(shopSpreadX, 0, -2.55);
  addOutlinedBox(rightBldg, 2.75, 4.5, 2.6, brickMatR, 0, 2.25, 0, false, { radius: 0.04 });
  addOutlinedBox(rightBldg, 2.9, 0.26, 2.74, slateTrimMat, 0, 4.62, 0, false, { radius: 0.03 });
  addOutlinedBox(rightBldg, 2.86, 0.14, 2.7, corniceMat, 0, 1.98, 0, false, { radius: 0.02 });
  addOutlinedBox(rightBldg, 2.25, 1.2, 0.16, '#064e3b', 0, 0.72, 1.26, false, { roughness: 0.45, metalness: 0.15 });
  addOutlinedBox(rightBldg, 1.88, 0.9, 0.18, coolWinMat, 0, 0.72, 1.28, false, { castShadow: false });
  const rightSign = createCrispBadge(1.25, 0.36, '#064e3b', '#fbbf24', [
    { text: 'BOOKS', x: 0.5, y: 0.53, color: '#fef3c7', font: '900 135px sans-serif' },
  ]);
  rightSign.position.set(-0.42, 1.62, 1.38);
  rightBldg.add(rightSign);
  for (const wy of [2.56, 3.66]) {
    for (const wx of [-0.62, 0.62]) {
      addOutlinedBox(rightBldg, 0.62, 0.78, 0.09, corniceMat, wx, wy, 1.28, false, { radius: 0.015 });
      addOutlinedBox(rightBldg, 0.46, 0.62, 0.11, warmWinMat, wx, wy, 1.29, false, { castShadow: false });
      addOutlinedBox(rightBldg, 0.68, 0.08, 0.16, corniceMat, wx, wy - 0.42, 1.32, false, { radius: 0.015 });
    }
  }
  parent.add(rightBldg);

  // Extended outer London wing buildings so wide oblique & diorama angles never see void!
  const distantStoneMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.85, metalness: 0.05 });
  const distantBrickMat = new THREE.MeshStandardMaterial({ color: '#7c3f34', roughness: 0.9, metalness: 0.02 });
  for (const [bx, bz, bw, bh, bd, mat] of [
    [-7.1, -2.9, 3.4, 5.8, 3.2, distantBrickMat],
    [7.1, -2.9, 3.4, 5.4, 3.2, distantStoneMat],
    [-8.6, 2.2, 3.0, 4.6, 4.8, distantStoneMat],
    [8.6, 2.2, 3.0, 4.8, 4.8, distantBrickMat],
  ]) {
    addOutlinedBox(parent, bw, bh, bd, mat, bx, bh / 2, bz, false, { radius: 0.05 });
  }

  // Classic London phone booth & perimeter streetlamps/trees strictly clear of hero sightlines
  const phoneBox = createLondonPhoneBox();
  phoneBox.position.set(-2.28, 0, -1.35);
  phoneBox.rotation.y = 0.25;
  parent.add(phoneBox);

  for (const lx of [-2.9, 2.9]) {
    const lamp = createStreetLamp();
    lamp.position.set(lx, 0, -0.9);
    lamp.rotation.y = lx < 0 ? 0 : Math.PI;
    parent.add(lamp);
  }

  for (const [tx, tz, sc] of [
    [-4.1, -0.4, 0.98],
    [4.1, -0.4, 0.98],
    [-4.8, -5.2, 1.12],
    [4.8, -5.2, 1.12],
  ]) {
    const tree = createLushTree(sc);
    tree.position.set(tx, 0, tz);
    parent.add(tree);
  }

  if (!openCenter) {
    const midBg = new THREE.Group();
    midBg.userData.qaKind = 'building';
    midBg.name = 'london_mid_facade';
    midBg.position.set(0, 0, -3.55);
    addOutlinedBox(midBg, 5.1, 5.4, 1.5, brickMatL, 0, 2.7, 0, false, { radius: 0.04 });
    addOutlinedBox(midBg, 5.28, 0.3, 1.62, slateTrimMat, 0, 5.52, 0, false, { radius: 0.03 });
    addOutlinedBox(midBg, 5.2, 0.14, 1.58, corniceMat, 0, 1.55, 0, false, { radius: 0.02 });
    for (const wx of [-1.45, -0.48, 0.48, 1.45]) {
      for (const wy of [2.15, 3.42, 4.48]) {
        addOutlinedBox(midBg, 0.6, 0.76, 0.09, corniceMat, wx, wy, 0.74, false, { radius: 0.015 });
        addOutlinedBox(midBg, 0.44, 0.6, 0.11, coolWinMat, wx, wy, 0.75, false, { castShadow: false });
        addOutlinedBox(midBg, 0.66, 0.07, 0.15, corniceMat, wx, wy - 0.4, 0.78, false, { radius: 0.015 });
      }
    }
    parent.add(midBg);
  }
}

/** Staggered crowd helper (Shot 2) */
function createOnlookerPool(parent, registry, specs) {
  return specs.map((item) => {
    const rig = createCharacterRig(parent, item.spec);
    rig.mesh.scale.setScalar(item.scale ?? 0.9);
    rig.setPosition(item.x, item.y ?? 0.0, item.z);
    rig.setVisible(true);
    const entry = { ...item, rig };
    registry.push(entry);
    return entry;
  });
}

function animateOnlookers(list, t, emotion, armPose) {
  list.forEach((c, idx) => {
    c.rig.draw({
      emotion,
      mouthState: null,
      blink: Math.floor(t * 10 + idx * 7) % 34 === 0,
      bobY: Math.sin(t * 3.0 + idx * 1.1) * 2.0,
      armPose: idx % 3 === 0 && armPose === 'shock_up' ? 'gesture' : armPose,
      armPhase: Math.sin(t * 4.5 + idx),
      facing: c.dir ?? 1,
    });
  });
}

export function createWorld(scene, keyLight, cinemaContext = null) {
  const lightingRig = cinemaContext?.lightingRig ?? null;
  const pipeline = cinemaContext?.pipeline ?? null;

  if (lightingRig) {
    lightingRig.setShadowBounds(12.5, 0, -0.4);
  }

  const root = new THREE.Group();
  scene.add(root);

  // Continuous 180m 3-layer London Skyline & Horizon Backdrop so wide pullbacks & dives never hit void!
  createLandscapeBackdrop(root, { preset: 'london_city', cool: false, seed: 2026 });

  // Floating atmospheric dust / sun-shimmer particles across the London street
  const dustParticles = createAtmosphericParticles({
    count: 95,
    color: '#fde68a',
    area: [9.5, 6.2, 8.5],
    origin: [0, 0.35, -0.5],
    size: 0.1,
    opacity: 0.55,
    speed: 0.18,
  });
  root.add(dustParticles.points);

  const crowdRegistry = [];

  const CAR_POS = { x: 1.16, z: 0.18, ry: Math.PI + 0.46, scale: 1.0 };
  const PAN_POS = { x: -0.48, z: 1.12 };

  // =========================================================
  // SHOT 1: SUNLIT LONDON CURB (MELTING SPORTS CAR MIRROR)
  // =========================================================
  const stage1 = new THREE.Group();
  root.add(stage1);
  createLondonStreetBackdrop(stage1, { cool: false, includeRoad: true, openCenter: false, shopSpreadX: 3.65 });

  const s1Car = createLuxurySportsCar({ mirrorDamage: 'melting', scale: CAR_POS.scale, name: 's1_melting_car' });
  s1Car.group.position.set(CAR_POS.x, 0, CAR_POS.z);
  s1Car.group.rotation.y = CAR_POS.ry;
  stage1.add(s1Car.group);

  const s1HeatRing = new THREE.Mesh(
    new THREE.PlaneGeometry(1.48, 1.48),
    new THREE.MeshBasicMaterial({
      map: makeHotspotGlowTexture(true),
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  s1HeatRing.rotation.x = -Math.PI / 2;
  s1HeatRing.position.set(CAR_POS.x - 0.02, 0.02, CAR_POS.z + 0.56);
  stage1.add(s1HeatRing);

  // Warm localized ember point light illuminating the asphalt & car door under melting mirror!
  const s1EmberLight = new THREE.PointLight('#fb923c', 3.4, 4.5, 1.6);
  s1EmberLight.position.set(CAR_POS.x - 0.05, 0.55, CAR_POS.z + 0.65);
  stage1.add(s1EmberLight);

  const s1HeatCurls = createHeatCurls(stage1, CAR_POS.x, CAR_POS.z + 0.6, 5);

  const s1Badge = createCrispBadge(2.15, 0.68, '#450a0a', '#fb923c', [
    { text: 'MELTING CAR!', x: 0.5, y: 0.52, color: '#fef08a', font: '900 108px sans-serif' },
  ]);
  s1Badge.position.set(0.32, 2.38, -0.35);
  stage1.add(s1Badge);

  // =========================================================
  // SHOT 2: SIDEWALK FRY SPOT + 8 ONLOOKERS + SCARRED CAR
  // =========================================================
  const stage2 = new THREE.Group();
  root.add(stage2);
  createLondonStreetBackdrop(stage2, { cool: false, includeRoad: true, openCenter: false, shopSpreadX: 3.75 });

  const s2Car = createLuxurySportsCar({ mirrorDamage: 'charred_hot', scale: CAR_POS.scale, name: 's2_damaged_car' });
  s2Car.group.position.set(CAR_POS.x, 0, CAR_POS.z);
  s2Car.group.rotation.y = CAR_POS.ry;
  stage2.add(s2Car.group);

  const s2Skillet = createSkilletAndEgg({ x: PAN_POS.x, z: PAN_POS.z, name: 's2_hot_skillet' });
  stage2.add(s2Skillet.group);

  const s2HotLight = new THREE.PointLight('#fb923c', 2.8, 4.0, 1.6);
  s2HotLight.position.set(PAN_POS.x, 0.55, PAN_POS.z);
  stage2.add(s2HotLight);

  const s2Therm = createThermometerGauge({ x: -1.46, z: 0.35, scale: 0.84, name: 's2_thermometer' });
  s2Therm.setTemperature(117, 'HOT ZONE');
  stage2.add(s2Therm.group);

  stage2.add(createCrowdBarrier(4.4, -0.68, 's2_crowd_barrier'));

  const s2Crowd = createOnlookerPool(stage2, crowdRegistry, [
    { x: -1.56, y: 0, z: -0.94, scale: 0.9, dir: 1, spec: { bodyType: 'normal', color: '#7c3aed', outfit: 'sweater', hairStyle: 'side_part', hairColor: '#1e293b' } },
    { x: -0.46, y: 0, z: -0.94, scale: 0.88, dir: 1, spec: { bodyType: 'short', color: '#0d9488', outfit: 'polo_lanyard', hairStyle: 'curly_crop', hairColor: '#451a03' } },
    { x: -0.02, y: 0, z: -0.98, scale: 0.9, dir: -1, spec: { bodyType: 'normal', color: '#ca8a04', outfit: 'safety_vest', hairStyle: 'none', hasHardHat: true, capColor: '#facc15' } },
    { x: 0.42, y: 0, z: -0.94, scale: 0.88, dir: -1, spec: { bodyType: 'slim', color: '#db2777', outfit: 'hoodie', hairStyle: 'bob_clip', hairColor: '#1e293b' } },
    { x: -0.68, y: 0, z: -1.52, scale: 0.96, dir: 1, spec: { bodyType: 'tall', color: '#1e3a8a', outfit: 'suit_tie', hairStyle: 'side_part', hairColor: '#334155' } },
    { x: -0.24, y: 0, z: -1.54, scale: 0.96, dir: 1, spec: { bodyType: 'tall', color: '#16a34a', outfit: 'hoodie', hairStyle: 'spiky', hairColor: '#0f172a' } },
    { x: 0.2, y: 0, z: -1.52, scale: 0.96, dir: -1, spec: { bodyType: 'tall', color: '#e11d48', outfit: 'sweater', hairStyle: 'bun', hairColor: '#451a03' } },
    { x: 0.68, y: 0, z: -1.48, scale: 0.94, dir: -1, spec: { bodyType: 'normal', color: '#4f46e5', outfit: 'polo_lanyard', hairStyle: 'curly_crop', hairColor: '#78350f' } },
  ]);

  const s2Badge = createCrispBadge(2.45, 0.72, '#1e293b', '#fb923c', [
    { text: 'NO STOVE: 117°C', x: 0.5, y: 0.52, color: '#fde047', font: '900 100px sans-serif' },
  ]);
  s2Badge.position.set(0.02, 2.95, -0.45);
  stage2.add(s2Badge);

  // =========================================================
  // SHOT 3: TOWER PLAZA TILT (37F CONCAVE GLASS SKYSCRAPER)
  // =========================================================
  const stage3 = new THREE.Group();
  root.add(stage3);
  createLondonStreetBackdrop(stage3, { cool: false, includeRoad: true, openCenter: true, shopSpreadX: 3.95 });

  const s3Car = createLuxurySportsCar({ mirrorDamage: 'charred_hot', scale: CAR_POS.scale, name: 's3_damaged_car' });
  s3Car.group.position.set(CAR_POS.x, 0, CAR_POS.z);
  s3Car.group.rotation.y = CAR_POS.ry;
  stage3.add(s3Car.group);

  const s3Skillet = createSkilletAndEgg({ x: PAN_POS.x, z: PAN_POS.z, name: 's3_resting_skillet' });
  stage3.add(s3Skillet.group);

  const s3Tower = createConcaveSkyscraper({ withLouvers: false, totalHeight: 8.3, name: 's3_concave_tower' });
  s3Tower.group.position.set(0, 0, -1.65);
  stage3.add(s3Tower.group);

  const s3MirrorRim = new THREE.Mesh(
    new THREE.TorusGeometry(4.6, 0.045, 10, 42, 0.95),
    new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  s3MirrorRim.rotation.x = Math.PI / 2;
  s3MirrorRim.rotation.z = -Math.PI / 2 - 0.475;
  s3MirrorRim.position.set(0, 0.14, 0.0);
  stage3.add(s3MirrorRim);

  const s3GlareStreaks = [];
  for (let i = 0; i < 6; i++) {
    const theta = -0.38 + i * 0.152;
    const bx = Math.sin(theta) * 4.88;
    const bz = -Math.cos(theta) * 4.88;
    const glareMat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? '#fffbeb' : '#fde047',
      transparent: true,
      opacity: 0.55,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const glareBar = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 5.0), glareMat);
    glareBar.position.set(bx, 4.45 + (i % 2) * 0.3, bz);
    glareBar.rotation.y = -theta;
    glareBar.rotation.z = 0.16;
    stage3.add(glareBar);
    s3GlareStreaks.push({ mesh: glareBar, mat: glareMat, baseY: glareBar.position.y, idx: i });
  }

  const s3Badge = createCrispBadge(2.55, 0.66, '#0f172a', '#fde047', [
    { text: '37F CONCAVE MIRROR', x: 0.5, y: 0.52, color: '#fef08a', font: '900 84px sans-serif' },
  ]);
  s3Badge.position.set(0.48, 4.78, -1.65);
  stage3.add(s3Badge);

  const s3CalloutDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 14, 12),
    new THREE.MeshBasicMaterial({ color: '#fde047', toneMapped: false })
  );
  s3CalloutDot.position.set(-1.05, 4.25, -4.76);
  stage3.add(s3CalloutDot);

  const s3CalloutArm = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.LineCurve3(new THREE.Vector3(-0.38, 4.62, -1.75), new THREE.Vector3(-1.05, 4.25, -4.76)),
      4,
      0.025,
      8,
      false
    ),
    new THREE.MeshBasicMaterial({ color: '#fde047', toneMapped: false })
  );
  stage3.add(s3CalloutArm);

  // =========================================================
  // SHOT 4: OPTICS BEAM CUTAWAY (VOLUMETRIC HDR SUNBEAMS!)
  // =========================================================
  const stage4 = new THREE.Group();
  root.add(stage4);
  createLondonStreetBackdrop(stage4, { cool: false, includeRoad: true, openCenter: true, shopSpreadX: 4.05 });

  const s4Car = createLuxurySportsCar({ mirrorDamage: 'charred_hot', scale: CAR_POS.scale, name: 's4_damaged_car' });
  s4Car.group.position.set(CAR_POS.x, 0, CAR_POS.z);
  s4Car.group.rotation.y = CAR_POS.ry;
  stage4.add(s4Car.group);

  const s4Skillet = createSkilletAndEgg({ x: PAN_POS.x, z: PAN_POS.z, name: 's4_hotspot_skillet' });
  stage4.add(s4Skillet.group);

  const s4Tower = createConcaveSkyscraper({ withLouvers: false, totalHeight: 8.2, name: 's4_concave_tower' });
  s4Tower.group.position.set(0, 0, -1.65);
  stage4.add(s4Tower.group);

  // HDR Solar Orb catching luminous Mipmap Bloom
  const s4Sun = new THREE.Group();
  s4Sun.position.set(-2.35, 6.35, -0.2);
  s4Sun.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.5, 22, 18),
      new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#fef08a', emissiveIntensity: 3.4, toneMapped: false })
    )
  );
  s4Sun.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.88, 22, 18),
      new THREE.MeshBasicMaterial({
        color: '#fde047',
        transparent: true,
        opacity: 0.34,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    )
  );
  stage4.add(s4Sun);

  const focalTarget = new THREE.Vector3(PAN_POS.x, 0.1, PAN_POS.z);
  const s4BeamTargets = [
    new THREE.Vector3(-2.05, 4.2, -3.02),
    new THREE.Vector3(-1.02, 4.55, -3.46),
    new THREE.Vector3(0.0, 4.75, -3.68),
    new THREE.Vector3(1.02, 4.55, -3.46),
    new THREE.Vector3(2.05, 4.2, -3.02),
  ];

  // Intense warm point light blazing right on the focal pavement spot!
  const s4FocalLight = new THREE.PointLight('#fb923c', 5.2, 6.5, 1.5);
  s4FocalLight.position.set(PAN_POS.x, 0.65, PAN_POS.z);
  stage4.add(s4FocalLight);

  const s4Photons = [];
  for (let i = 0; i < s4BeamTargets.length; i++) {
    const hitPt = s4BeamTargets[i];
    const srcPt = new THREE.Vector3(hitPt.x - 1.35, hitPt.y + 2.25, hitPt.z + 1.65);

    const incCurve = new THREE.LineCurve3(srcPt, hitPt);
    const incMesh = new THREE.Mesh(
      new THREE.TubeGeometry(incCurve, 8, 0.055, 8, false),
      new THREE.MeshBasicMaterial({
        color: '#fef08a',
        transparent: true,
        opacity: 0.55,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      })
    );
    stage4.add(incMesh);

    // Core beam + softer volumetric halo sleeve
    const refCurve = new THREE.LineCurve3(hitPt, focalTarget);
    stage4.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(refCurve, 12, 0.055, 8, false),
        new THREE.MeshBasicMaterial({
          color: '#fff7ed',
          transparent: true,
          opacity: 0.62,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        })
      )
    );
    stage4.add(
      new THREE.Mesh(
        new THREE.TubeGeometry(refCurve, 12, 0.14, 10, false),
        new THREE.MeshBasicMaterial({
          color: '#fb923c',
          transparent: true,
          opacity: 0.24,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        })
      )
    );

    for (let k = 0; k < 2; k++) {
      const pBead = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 12, 12),
        new THREE.MeshStandardMaterial({
          color: '#ffffff',
          emissive: '#fef08a',
          emissiveIntensity: 3.0,
          toneMapped: false,
        })
      );
      stage4.add(pBead);
      s4Photons.push({ mesh: pBead, src: srcPt, hit: hitPt, dst: focalTarget, offset: i * 0.14 + k * 0.5 });
    }
  }

  const s4Hotspot = new THREE.Mesh(
    new THREE.PlaneGeometry(2.1, 2.1),
    new THREE.MeshBasicMaterial({
      map: makeHotspotGlowTexture(true),
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    })
  );
  s4Hotspot.rotation.x = -Math.PI / 2;
  s4Hotspot.position.set(PAN_POS.x, 0.02, PAN_POS.z);
  stage4.add(s4Hotspot);

  const s4TargetRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.035, 12, 36),
    new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
  );
  s4TargetRing.rotation.x = Math.PI / 2;
  s4TargetRing.position.set(PAN_POS.x, 0.04, PAN_POS.z);
  stage4.add(s4TargetRing);

  const s4HeatCurls = createHeatCurls(stage4, PAN_POS.x, PAN_POS.z, 5);

  const s4Therm = createThermometerGauge({ x: -0.18, z: -0.45, scale: 0.86, name: 's4_thermometer' });
  stage4.add(s4Therm.group);

  const s4Badge = createCrispBadge(2.65, 0.72, '#450a0a', '#fde047', [
    { text: 'SOLAR DEATH RAY', x: 0.5, y: 0.52, color: '#fef08a', font: '900 94px sans-serif' },
  ]);
  s4Badge.position.set(0, 3.65, -1.1);
  stage4.add(s4Badge);

  // =========================================================
  // SHOT 5: LOUVERS COOL FINALE (SHADING FIX + 22°C + FROZEN PAN)
  // =========================================================
  const stage5 = new THREE.Group();
  root.add(stage5);
  createLondonStreetBackdrop(stage5, { cool: true, includeRoad: true, openCenter: true, shopSpreadX: 4.05 });

  const s5Tower = createConcaveSkyscraper({ withLouvers: true, totalHeight: 8.2, name: 's5_louvered_tower' });
  s5Tower.group.position.set(0, 0, -1.65);
  stage5.add(s5Tower.group);

  const s5ResidualBeams = [];
  const s5ScatteredRays = [];
  for (let i = 0; i < s4BeamTargets.length; i++) {
    const hitPt = s4BeamTargets[i];
    const refMat = new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    stage5.add(
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(hitPt, focalTarget), 10, 0.06, 8, false), refMat)
    );
    s5ResidualBeams.push(refMat);

    const scatterEnd = new THREE.Vector3(hitPt.x * 1.45, hitPt.y + 1.5, hitPt.z + 2.2);
    const scMat = new THREE.MeshBasicMaterial({
      color: '#bae6fd',
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    stage5.add(
      new THREE.Mesh(new THREE.TubeGeometry(new THREE.LineCurve3(hitPt, scatterEnd), 8, 0.042, 8, false), scMat)
    );
    s5ScatteredRays.push(scMat);
  }

  const s5CoolDiscMat = new THREE.MeshBasicMaterial({
    map: makeHotspotGlowTexture(false),
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const s5CoolDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 1.75), s5CoolDiscMat);
  s5CoolDisc.rotation.x = -Math.PI / 2;
  s5CoolDisc.position.set(PAN_POS.x, 0.02, PAN_POS.z);
  stage5.add(s5CoolDisc);

  const s5CoolLight = new THREE.PointLight('#38bdf8', 2.4, 5.0, 1.5);
  s5CoolLight.position.set(PAN_POS.x, 0.6, PAN_POS.z);
  stage5.add(s5CoolLight);

  const s5Car = createLuxurySportsCar({ mirrorDamage: 'charred_hot', scale: CAR_POS.scale, name: 's5_scarred_car' });
  s5Car.group.position.set(CAR_POS.x, 0, CAR_POS.z);
  s5Car.group.rotation.y = CAR_POS.ry;
  stage5.add(s5Car.group);

  const s5Skillet = createSkilletAndEgg({ x: PAN_POS.x, z: PAN_POS.z, name: 's5_chilled_skillet' });
  s5Skillet.group.scale.setScalar(1.1);
  stage5.add(s5Skillet.group);

  const s5Therm = createThermometerGauge({ x: -1.18, z: -0.15, scale: 0.86, name: 's5_thermometer' });
  stage5.add(s5Therm.group);

  const s5Badge = createCrispBadge(2.48, 0.72, '#0c4a6e', '#38bdf8', [
    { text: '22°C SHADE FIX', x: 0.5, y: 0.52, color: '#e0f2fe', font: '900 100px sans-serif' },
  ]);
  s5Badge.position.set(0, 3.52, -1.2);
  stage5.add(s5Badge);

  enableShadowsRecursive(root, { cast: true, receive: true });

  const emberOrange = new THREE.Color('#f97316');
  const emberChar = new THREE.Color('#334155');
  const dripDark = new THREE.Color('#0f172a');

  return {
    update(t, activeScene, p) {
      const loc = activeScene.location;

      stage1.visible = loc === 'sunlit_london_curb';
      stage2.visible = loc === 'sidewalk_fry_spot';
      stage3.visible = loc === 'tower_plaza_tilt';
      stage4.visible = loc === 'optics_beam_beamline';
      stage5.visible = loc === 'louvers_cool_finale';

      // Physical Sky + 3-Point Cinema Lighting + Color Grade Mood Transitions
      if (lightingRig) {
        if (loc === 'sunlit_london_curb' || loc === 'sidewalk_fry_spot') {
          lightingRig.applyMood('london_heatwave', null, 0, pipeline);
          dustParticles.update(t, { colorHex: '#fde68a', opacityOverride: 0.55 });
        } else if (loc === 'tower_plaza_tilt') {
          lightingRig.applyMood('crisp_daylight', 'london_heatwave', 0.35, pipeline);
          dustParticles.update(t, { colorHex: '#fef3c7', opacityOverride: 0.42 });
        } else if (loc === 'optics_beam_beamline') {
          lightingRig.applyMood('london_heatwave', 'golden_hour', 0.28, pipeline);
          dustParticles.update(t, { colorHex: '#fed7aa', opacityOverride: 0.68 });
        } else {
          const coolU = Math.min(1, p / 0.55);
          lightingRig.applyMood('london_heatwave', 'cool_shade_relief', coolU, pipeline);
          dustParticles.update(t, {
            colorHex: coolU > 0.45 ? '#bae6fd' : '#fde68a',
            opacityOverride: 0.45,
          });
        }
      }

      if (stage1.visible) {
        const droopU = Math.min(1, p / 0.62);
        if (s1Car.meltMirrorGroup) {
          s1Car.meltMirrorGroup.rotation.x = 0.25 + droopU * 0.52;
          s1Car.meltMirrorGroup.rotation.z = -0.15 - droopU * 0.24;
          s1Car.meltMirrorGroup.position.y = 0.45 - droopU * 0.045;
        }
        s1Car.dripBeads.forEach((d) => {
          const cyc = (t * 0.85 + d.phase) % 1;
          d.mesh.position.y = 0.41 - cyc * 0.32;
        });
        const pulse = 1 + Math.sin(t * 5.0) * 0.07;
        s1HeatRing.scale.set(pulse, pulse, 1);
        s1EmberLight.intensity = 3.0 + Math.sin(t * 9.0) * 0.8;
        s1HeatCurls.update(t);
      }

      if (stage2.visible) {
        s2Skillet.updateSkillet(t, { mode: 'hot' });
        s2HotLight.intensity = 2.5 + Math.sin(t * 7.5) * 0.5;
        s2Therm.setTemperature(117, 'HOT ZONE');
        animateOnlookers(s2Crowd, t, p >= 0.65 ? 'shock' : 'normal', p >= 0.65 ? 'shock_up' : 'idle');
      }

      if (stage3.visible) {
        s3Skillet.updateSkillet(t, { mode: 'resting' });
        s3Tower.glintStrips.forEach((strip, idx) => {
          strip.material.opacity = 0.24 + 0.28 * Math.sin(t * 2.4 + idx * 0.55);
        });
        s3GlareStreaks.forEach((gl) => {
          const wave = Math.sin(p * Math.PI * 2.2 - gl.idx * 0.65);
          gl.mat.opacity = 0.28 + 0.36 * Math.max(0, wave);
          gl.mesh.position.y = gl.baseY + Math.sin(t * 2.0 + gl.idx) * 0.14;
        });
      }

      if (stage4.visible) {
        s4Skillet.updateSkillet(t, { mode: 'hot' });
        s4Sun.scale.setScalar(1 + Math.sin(t * 4.2) * 0.04);
        s4FocalLight.intensity = 4.6 + Math.sin(t * 10.0) * 1.1;
        s4Tower.glintStrips.forEach((strip, idx) => {
          strip.material.opacity = 0.28 + 0.28 * Math.sin(t * 3.0 + idx * 0.4);
        });
        s4Photons.forEach((ph) => {
          const u = (t * 0.72 + ph.offset) % 1;
          if (u < 0.45) {
            ph.mesh.position.lerpVectors(ph.src, ph.hit, u / 0.45);
          } else {
            ph.mesh.position.lerpVectors(ph.hit, ph.dst, (u - 0.45) / 0.55);
          }
        });
        const hp = 1 + Math.sin(t * 6.0) * 0.08;
        s4Hotspot.scale.set(hp, hp, 1);
        s4TargetRing.scale.setScalar(0.95 + Math.sin(t * 5.5) * 0.1);
        s4HeatCurls.update(t);
        s4Therm.setTemperature(68 + Math.min(1, p / 0.72) * 49, 'CONCAVE');
      }

      if (stage5.visible) {
        const louverU = Math.min(1, p / 0.52);
        s5Tower.louverBlades.forEach((blade) => {
          blade.rotation.x = 0.08 + louverU * 0.92;
        });
        s5Tower.glintStrips.forEach((strip) => {
          strip.material.opacity = 0.38 * (1 - louverU * 0.82);
        });
        s5ResidualBeams.forEach((mat) => {
          mat.opacity = 0.42 * Math.max(0, 1 - p / 0.45);
        });
        s5ScatteredRays.forEach((mat, i) => {
          mat.opacity = louverU * (0.28 + 0.1 * Math.sin(t * 3.0 + i));
        });
        if (s5Car.emberMat) {
          s5Car.emberMat.emissive.copy(emberOrange).lerp(emberChar, louverU);
          s5Car.emberMat.emissiveIntensity = 3.2 * (1 - louverU);
        }
        if (s5Car.scorchEmberMesh) {
          s5Car.scorchEmberMesh.material.opacity = 0.68 * (1 - louverU);
        }
        if (s5Car.dripBeads.length > 0) {
          s5Car.dripBeads[0].mat.color.copy(emberOrange).lerp(dripDark, louverU);
          s5Car.dripBeads[0].mat.emissiveIntensity = 3.2 * (1 - louverU);
        }
        s5CoolDiscMat.opacity = 0.25 + louverU * 0.62;
        s5CoolLight.intensity = 0.8 + louverU * 2.4;
        const tempNow = 117 - Math.min(1, p / 0.58) * 95;
        s5Therm.setTemperature(tempNow, tempNow <= 35 ? 'SHADE' : 'COOLING');
        s5Skillet.updateSkillet(t, { mode: p >= 0.42 ? 'frozen' : 'hot' });
      }
    },

    applyCamera(camType, p, t, camera, activePipeline = pipeline) {
      const plan = WORLD_CAMERA_PLANS[camType] || WORLD_CAMERA_PLANS.sunlit_london_curb;
      const telemetry = applyDirectedCamera(plan, p, t, camera, activePipeline);
      for (const c of crowdRegistry) {
        if (isObjectVisible(c.rig.mesh)) {
          c.rig.mesh.lookAt(camera.position.x, c.rig.mesh.position.y, camera.position.z);
        }
      }
      return telemetry;
    },
  };
}
