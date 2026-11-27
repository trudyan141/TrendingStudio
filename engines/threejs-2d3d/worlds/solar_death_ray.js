import * as THREE from '/three/three.module.js';
import { applySplineCameraTrack } from '/camera_rig.js';
import { createCharacterRig } from '/characters.js';
import {
  addCyl,
  addOutlinedBox,
  makeAsphaltTexture,
  makeBrickTexture,
} from '/props.js';
import { createCrispBadge, createLushTree, createStreetLamp } from '/prefabs.js';

const WORLD_CAMERA_TRACKS = {
  // Shot 1: Closer push-in onto Mark & visibly melting black sports car side mirror, then subtle pullback reveal
  sunlit_london_curb: {
    pos: [
      [-0.22, 1.68, 8.25],
      [-0.14, 1.45, 7.45],
      [0.08, 1.56, 8.15],
    ],
    look: [
      [-0.18, 1.02, 0.6],
      [-0.1, 0.9, 0.55],
      [0.06, 0.98, 0.5],
    ],
    fov: [47, 46, 48],
  },

  // Shot 2: Smooth lateral crane glide across 8-person crowd, sizzling skillet & charred car curb
  sidewalk_fry_spot: {
    pos: [
      [-1.45, 2.35, 10.65],
      [-0.1, 2.15, 10.25],
      [1.25, 2.25, 10.45],
    ],
    look: [
      [-0.25, 1.32, 0.15],
      [0.0, 1.28, 0.2],
      [0.22, 1.28, 0.2],
    ],
    fov: [50, 49, 50],
  },

  // Shot 3: Low-left diagonal upward tilt sweeping dynamically up the curved concave tower
  tower_plaza_tilt: {
    pos: [
      [-1.35, 1.18, 8.45],
      [-0.4, 1.32, 8.75],
      [0.35, 1.48, 9.05],
    ],
    look: [
      [0.32, 1.72, -0.3],
      [0.15, 2.38, -0.8],
      [0.0, 2.95, -1.15],
    ],
    fov: [52, 55, 57],
  },

  // Shot 4: Oblique 3/4 left street/beamline push-in showing concave depth & converging rays onto pan + car
  optics_beam_beamline: {
    pos: [
      [-2.45, 2.75, 9.95],
      [-1.45, 2.25, 9.25],
      [-0.55, 1.92, 8.75],
    ],
    look: [
      [0.18, 1.62, -0.35],
      [0.1, 1.38, 0.05],
      [0.02, 1.25, 0.25],
    ],
    fov: [53, 52, 52],
  },

  // Shot 5: Opposite 3/4 right elevated pullback revealing louvers closing, 22°C shade, scarred car & frozen pan
  louvers_cool_finale: {
    pos: [
      [1.75, 2.05, 9.15],
      [1.05, 2.38, 9.65],
      [0.35, 2.68, 10.25],
    ],
    look: [
      [-0.18, 1.38, 0.15],
      [-0.08, 1.62, -0.2],
      [0.0, 1.88, -0.45],
    ],
    fov: [51, 52, 54],
  },
};

const inkMat = new THREE.LineBasicMaterial({ color: '#0f172a' });

function isObjectVisible(obj) {
  let cur = obj;
  while (cur) {
    if (cur.visible === false) return false;
    cur = cur.parent;
  }
  return true;
}

/** Procedural Yorkstone London pavement texture */
function makeLondonPavementTexture(cool = false) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = cool ? '#cbd5e1' : '#e7e5e4';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = cool ? '#94a3b8' : '#a8a29e';
  ctx.lineWidth = 4;
  for (let y = 0; y < 256; y += 64) {
    const offset = (y / 64) % 2 === 0 ? 0 : 32;
    for (let x = -32; x < 256; x += 64) {
      ctx.fillStyle = (x + y) % 128 === 0 ? (cool ? '#dbeafe' : '#f5f5f4') : cool ? '#cbd5e1' : '#e7e5e4';
      ctx.fillRect(x + offset + 2, y + 2, 60, 60);
      ctx.strokeRect(x + offset, y, 64, 64);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural radial thermal hotspot glow disc texture */
function makeHotspotGlowTexture(hot = true) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(128, 128, 12, 128, 128, 122);
  if (hot) {
    g.addColorStop(0, 'rgba(254, 240, 138, 0.96)');
    g.addColorStop(0.38, 'rgba(251, 146, 60, 0.86)');
    g.addColorStop(0.72, 'rgba(239, 68, 68, 0.36)');
    g.addColorStop(1, 'rgba(239, 68, 68, 0)');
  } else {
    g.addColorStop(0, 'rgba(224, 242, 254, 0.92)');
    g.addColorStop(0.45, 'rgba(147, 197, 253, 0.7)');
    g.addColorStop(0.8, 'rgba(56, 189, 248, 0.28)');
    g.addColorStop(1, 'rgba(56, 189, 248, 0)');
  }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Iconic British red telephone booth (strictly English 'TELEPHONE' header) */
function createLondonPhoneBox() {
  const g = new THREE.Group();
  g.userData.qaKind = 'prop';
  g.name = 'london_phone_box';

  addOutlinedBox(g, 0.72, 0.08, 0.72, '#475569', 0, 0.04, 0);
  addOutlinedBox(g, 0.62, 1.92, 0.62, '#dc2626', 0, 1.02, 0);
  addOutlinedBox(g, 0.5, 1.38, 0.64, '#bae6fd', 0, 1.12, 0);
  // Crisp mullion bars
  for (const wy of [0.76, 1.12, 1.48]) {
    addOutlinedBox(g, 0.52, 0.04, 0.66, '#dc2626', 0, wy, 0);
  }
  addOutlinedBox(g, 0.04, 1.4, 0.66, '#dc2626', 0, 1.12, 0);
  // Domed top + crown sign
  const dome = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.18, 12),
    new THREE.MeshLambertMaterial({ color: '#b91c1c' })
  );
  dome.position.set(0, 2.06, 0);
  g.add(dome);
  const label = createCrispBadge(0.56, 0.18, '#f8fafc', '#991b1b', [
    { text: 'TELEPHONE', x: 0.5, y: 0.54, color: '#991b1b', font: '900 130px sans-serif' },
  ]);
  label.position.set(0, 1.93, 0.33);
  g.add(label);
  return g;
}

/**
 * Sleek obsidian-black luxury sports car (qaKind = 'vehicle').
 * Supports persistent mirror/door thermal damage across all shots:
 * 'melting' (Shot 1), 'charred_hot' (Shots 2-4), 'charred_cooled' (Shot 5).
 */
function createLuxurySportsCar({
  mirrorDamage = 'melting',
  scale = 1.0,
  name = 'black_sports_car',
} = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'vehicle';
  g.name = name;

  const paintMat = new THREE.MeshPhongMaterial({
    color: '#0f172a',
    specular: '#94a3b8',
    shininess: 115,
  });
  const glassMat = new THREE.MeshPhongMaterial({
    color: '#38bdf8',
    specular: '#ffffff',
    shininess: 140,
  });
  const carbonMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });

  // Low aggressive splitter + main aerodynamic body
  addOutlinedBox(g, 1.98, 0.07, 0.92, carbonMat, 0, 0.11, 0);
  addOutlinedBox(g, 1.9, 0.25, 0.86, paintMat, 0, 0.25, 0);

  // Sculpted front hood wedge (+X front)
  const hood = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.14, 0.82), paintMat);
  hood.position.set(0.6, 0.35, 0);
  hood.rotation.z = -0.14;
  hood.add(new THREE.LineSegments(new THREE.EdgesGeometry(hood.geometry), inkMat));
  g.add(hood);

  // Sleek low coupe greenhouse cabin & sloped windshield
  addOutlinedBox(g, 0.78, 0.24, 0.7, paintMat, -0.12, 0.49, 0);
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.66), glassMat);
  windshield.position.set(0.3, 0.46, 0);
  windshield.rotation.z = -0.78;
  windshield.add(new THREE.LineSegments(new THREE.EdgesGeometry(windshield.geometry), inkMat));
  g.add(windshield);
  addOutlinedBox(g, 0.66, 0.16, 0.72, glassMat, -0.14, 0.48, 0);

  // Rear sports spoiler wing (-X rear)
  addOutlinedBox(g, 0.08, 0.1, 0.62, carbonMat, -0.84, 0.41, 0);
  addOutlinedBox(g, 0.22, 0.04, 0.86, carbonMat, -0.88, 0.48, 0);

  // LED headlights (+X) & crimson taillights (-X)
  for (const lz of [-0.28, 0.28]) {
    addOutlinedBox(g, 0.05, 0.07, 0.18, '#fef9c3', 0.95, 0.27, lz, true);
    addOutlinedBox(g, 0.05, 0.07, 0.2, '#ef4444', -0.95, 0.27, lz, true);
  }

  // Wide sports tires + silver turbine alloy rims
  for (const wx of [-0.56, 0.56]) {
    for (const wz of [-0.43, 0.43]) {
      const tire = addCyl(g, 0.17, 0.17, 0.12, 16, '#020617', wx, 0.17, wz);
      tire.rotation.x = Math.PI / 2;
      const rim = addCyl(g, 0.105, 0.105, 0.132, 12, '#cbd5e1', wx, 0.17, wz);
      rim.rotation.x = Math.PI / 2;
    }
  }

  // Intact right/far side mirror (+Z)
  addOutlinedBox(g, 0.12, 0.08, 0.11, paintMat, 0.24, 0.44, 0.46);

  let meltMirrorGroup = null;
  let emberMat = null;
  let scorchEmberMesh = null;
  const dripBeads = [];

  if (mirrorDamage !== 'intact') {
    // Camera-facing left side mirror (-Z) permanently warped/drooped with blister damage
    meltMirrorGroup = new THREE.Group();
    meltMirrorGroup.position.set(0.24, 0.42, -0.44);
    meltMirrorGroup.rotation.set(0.68, 0, -0.34);
    addOutlinedBox(meltMirrorGroup, 0.15, 0.08, 0.13, '#1e293b', 0, 0, -0.05);
    emberMat = new THREE.MeshBasicMaterial({
      color: mirrorDamage === 'charred_cooled' ? '#334155' : '#f97316',
    });
    const emberRim = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.045, 0.11), emberMat);
    emberRim.position.set(0, -0.04, -0.05);
    meltMirrorGroup.add(emberRim);
    g.add(meltMirrorGroup);

    // Permanent dark charred soot blister streak along door panel below mirror
    const scCanvas = document.createElement('canvas');
    scCanvas.width = 128;
    scCanvas.height = 128;
    const scCtx = scCanvas.getContext('2d');
    const sg = scCtx.createRadialGradient(64, 48, 8, 64, 64, 58);
    sg.addColorStop(0, 'rgba(15, 23, 42, 0.96)');
    sg.addColorStop(0.48, 'rgba(51, 65, 85, 0.84)');
    sg.addColorStop(1, 'rgba(15, 23, 42, 0)');
    scCtx.fillStyle = sg;
    scCtx.fillRect(0, 0, 128, 128);
    const scTex = new THREE.CanvasTexture(scCanvas);
    scTex.colorSpace = THREE.SRGBColorSpace;
    const scorchChar = new THREE.Mesh(
      new THREE.PlaneGeometry(0.46, 0.3),
      new THREE.MeshBasicMaterial({ map: scTex, transparent: true })
    );
    scorchChar.position.set(0.18, 0.27, -0.442);
    scorchChar.rotation.y = Math.PI;
    g.add(scorchChar);

    // Glowing amber ember core over the dark char (fades cleanly to 0 when cooled in Shot 5)
    const emCanvas = document.createElement('canvas');
    emCanvas.width = 128;
    emCanvas.height = 128;
    const emCtx = emCanvas.getContext('2d');
    const eg = emCtx.createRadialGradient(64, 46, 4, 64, 52, 48);
    eg.addColorStop(0, 'rgba(251, 146, 60, 0.92)');
    eg.addColorStop(0.45, 'rgba(194, 65, 12, 0.62)');
    eg.addColorStop(1, 'rgba(194, 65, 12, 0)');
    emCtx.fillStyle = eg;
    emCtx.fillRect(0, 0, 128, 128);
    const emTex = new THREE.CanvasTexture(emCanvas);
    emTex.colorSpace = THREE.SRGBColorSpace;
    scorchEmberMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(0.4, 0.26),
      new THREE.MeshBasicMaterial({
        map: emTex,
        transparent: true,
        opacity: mirrorDamage === 'melting' ? 0.95 : mirrorDamage === 'charred_hot' ? 0.65 : 0.0,
      })
    );
    scorchEmberMesh.position.set(0.18, 0.28, -0.446);
    scorchEmberMesh.rotation.y = Math.PI;
    g.add(scorchEmberMesh);

    // Molten / hardened plastic drips clinging below the warped mirror
    for (let i = 0; i < 4; i++) {
      const dropMat = new THREE.MeshBasicMaterial({
        color: i === 0 && mirrorDamage !== 'charred_cooled' ? '#f97316' : '#0f172a',
      });
      const drop = new THREE.Mesh(new THREE.SphereGeometry(0.028 - i * 0.003, 10, 10), dropMat);
      drop.scale.set(0.85, 1.48, 0.85);
      drop.position.set(0.24 + (i % 2 === 0 ? -0.02 : 0.025), 0.35 - i * 0.065, -0.49);
      g.add(drop);
      dripBeads.push({ mesh: drop, mat: dropMat, phase: i * 0.24 });
    }
  } else {
    addOutlinedBox(g, 0.12, 0.08, 0.11, paintMat, 0.24, 0.44, -0.46);
  }

  g.scale.setScalar(scale);
  return { group: g, meltMirrorGroup, dripBeads, emberMat, scorchEmberMesh };
}

/**
 * Towering 37-story curved concave glass skyscraper inspired by 20 Fenchurch St ("Walkie-Talkie").
 * Curves horizontally into a giant concave parabolic reflector AND flares gently outward toward top stories.
 */
function createConcaveSkyscraper({ withLouvers = false, totalHeight = 9.8, name = 'concave_tower' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'building';
  g.name = name;

  const arcRadius = 5.4;
  const centerZ = 1.65; // Pivot center in front (+Z) so arc bows inward toward -Z (concave mirror!)
  const bayCount = 9;
  const angleSpan = 0.96;
  const floorBands = 12;
  const bandH = totalHeight / floorBands;

  const glassMatA = new THREE.MeshPhongMaterial({
    color: '#0284c7',
    specular: '#ffffff',
    shininess: 135,
  });
  const glassMatB = new THREE.MeshPhongMaterial({
    color: '#38bdf8',
    specular: '#e0f2fe',
    shininess: 145,
  });
  const glintMat = new THREE.MeshBasicMaterial({
    color: '#bae6fd',
    transparent: true,
    opacity: 0.42,
  });
  const steelMat = new THREE.MeshLambertMaterial({ color: '#1e293b' });
  const louverMat = new THREE.MeshPhongMaterial({
    color: '#cbd5e1',
    specular: '#ffffff',
    shininess: 90,
  });

  const louverBlades = [];
  const glintStrips = [];

  // Structural base lobby plinth
  addOutlinedBox(g, 5.2, 0.85, 2.2, '#334155', 0, 0.425, -4.1);

  for (let b = 0; b < bayCount; b++) {
    const u = b / (bayCount - 1) - 0.5; // -0.5 .. +0.5
    const theta = u * angleSpan;
    const bayWidth = (arcRadius * angleSpan) / bayCount + 0.04;

    for (let f = 0; f < floorBands; f++) {
      const y = (f + 0.5) * bandH + 0.3;
      const heightRatio = f / (floorBands - 1);
      // Iconic Walkie-Talkie flare: upper stories widen slightly & lean gently forward
      const flare = 0.88 + heightRatio * 0.24;
      const rNow = arcRadius - heightRatio * 0.42;
      const bx = Math.sin(theta) * rNow * flare;
      const bz = centerZ - Math.cos(theta) * rNow;

      const panelGroup = new THREE.Group();
      panelGroup.position.set(bx, y, bz);
      panelGroup.rotation.y = -theta; // Normal points inward toward the focal street!
      panelGroup.rotation.x = 0.065; // Slight downward pitch focusing sun onto pavement!

      // Reflective glass bay + vertical steel mullions
      const gMat = (b + f) % 2 === 0 ? glassMatA : glassMatB;
      const glass = new THREE.Mesh(new THREE.BoxGeometry(bayWidth * flare, bandH * 0.86, 0.34), gMat);
      glass.add(new THREE.LineSegments(new THREE.EdgesGeometry(glass.geometry), inkMat));
      panelGroup.add(glass);

      // Horizontal floor slab spandrel divider
      const spandrel = new THREE.Mesh(
        new THREE.BoxGeometry(bayWidth * flare + 0.04, bandH * 0.14, 0.4),
        steelMat
      );
      spandrel.position.y = -bandH * 0.44;
      panelGroup.add(spandrel);

      // Specular diagonal daylight reflection strip across glass
      if ((b + f) % 3 === 0) {
        const strip = new THREE.Mesh(
          new THREE.PlaneGeometry(bayWidth * flare * 0.72, bandH * 0.65),
          glintMat.clone()
        );
        strip.position.set(0, 0, 0.18);
        panelGroup.add(strip);
        glintStrips.push(strip);
      }

      // Optional horizontal brushed-aluminum sunshade louvers (Shot 5)
      if (withLouvers && f >= 1) {
        const louverPivot = new THREE.Group();
        louverPivot.position.set(0, 0.12, 0.26);
        const blade = new THREE.Mesh(
          new THREE.BoxGeometry(bayWidth * flare + 0.02, 0.055, 0.34),
          louverMat
        );
        blade.add(new THREE.LineSegments(new THREE.EdgesGeometry(blade.geometry), inkMat));
        louverPivot.add(blade);

        const lowerPivot = new THREE.Group();
        lowerPivot.position.set(0, -0.18, 0.26);
        const blade2 = new THREE.Mesh(
          new THREE.BoxGeometry(bayWidth * flare + 0.02, 0.055, 0.34),
          louverMat
        );
        blade2.add(new THREE.LineSegments(new THREE.EdgesGeometry(blade2.geometry), inkMat));
        lowerPivot.add(blade2);

        panelGroup.add(louverPivot);
        panelGroup.add(lowerPivot);
        louverBlades.push(louverPivot, lowerPivot);
      }

      g.add(panelGroup);
    }
  }

  // Sculpted Sky-Garden curved roof crown
  const crownY = totalHeight + 0.48;
  addOutlinedBox(g, 5.45, 0.32, 1.35, '#0f172a', 0, crownY, -3.55);
  addOutlinedBox(g, 4.9, 0.24, 0.9, '#38bdf8', 0, crownY + 0.26, -3.45, true);

  return { group: g, louverBlades, glintStrips };
}

/** Dynamic 3D Mercury Thermometer Gauge with CanvasTexture scale & live readout */
function createThermometerGauge({ x = 0, z = -0.55, scale = 1.0, name = 'thermometer' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'prop';
  g.name = name;
  g.position.set(x, 0, z);

  // Heavy base plinth
  addOutlinedBox(g, 0.52, 0.18, 0.44, '#1e293b', 0, 0.09, 0);
  // Housing backboard
  addOutlinedBox(g, 0.44, 1.98, 0.16, '#f8fafc', 0, 1.15, 0);

  // Thermometer scale markings on left & right of tube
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
  const scalePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.4, 1.75),
    new THREE.MeshBasicMaterial({ map: scaleTex })
  );
  scalePlane.position.set(0, 1.15, 0.085);
  g.add(scalePlane);

  // Bulb & animated mercury stem
  const bulbMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), bulbMat);
  bulb.position.set(0, 0.44, 0.11);
  g.add(bulb);

  const mercuryMat = new THREE.MeshBasicMaterial({ color: '#ef4444' });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.0, 12), mercuryMat);
  stem.position.set(0, 0.52, 0.11);
  g.add(stem);

  // Digital temperature header badge atop thermometer
  const hdrCanvas = document.createElement('canvas');
  hdrCanvas.width = 512;
  hdrCanvas.height = 192;
  const hCtx = hdrCanvas.getContext('2d');
  const hTex = new THREE.CanvasTexture(hdrCanvas);
  hTex.colorSpace = THREE.SRGBColorSpace;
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

    const col = hot ? (rounded >= 90 ? '#ef4444' : '#f97316') : '#0ea5e9';
    bulbMat.color.set(col);
    mercuryMat.color.set(col);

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

/** Cast-iron skillet + sizzling sunny-side-up fried egg + glowing thermal pavement disc */
function createSkilletAndEgg({ x = 0.0, z = 1.05, name = 'sidewalk_skillet' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'prop';
  g.name = name;
  g.position.set(x, 0, z);

  // Hotspot stone glow disc underneath skillet
  const hotMat = new THREE.MeshBasicMaterial({
    map: makeHotspotGlowTexture(true),
    transparent: true,
    opacity: 0.9,
  });
  const coolMat = new THREE.MeshBasicMaterial({
    map: makeHotspotGlowTexture(false),
    transparent: true,
    opacity: 0.85,
  });
  const glowDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), hotMat);
  glowDisc.rotation.x = -Math.PI / 2;
  glowDisc.position.set(0, 0.015, 0);
  g.add(glowDisc);

  // Cast-iron skillet resting low on stone (y ~ 0.06)
  const panMat = new THREE.MeshPhongMaterial({ color: '#1e293b', specular: '#64748b', shininess: 48 });
  const panBase = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.36, 0.07, 24), panMat);
  panBase.position.set(0, 0.055, 0);
  g.add(panBase);
  const panRim = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.035, 10, 24), panMat);
  panRim.rotation.x = Math.PI / 2;
  panRim.position.set(0, 0.09, 0);
  g.add(panRim);
  // Skillet handle pointing sideways (+X)
  const handle = addOutlinedBox(g, 0.44, 0.045, 0.09, '#1e293b', 0.56, 0.085, 0);
  handle.rotation.z = 0.14;

  // Fried egg white + sunny yolk
  const whiteMat = new THREE.MeshLambertMaterial({ color: '#f8fafc' });
  const eggWhite = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.025, 20), whiteMat);
  eggWhite.scale.set(1.12, 1, 0.92);
  eggWhite.position.set(-0.02, 0.095, 0.02);
  g.add(eggWhite);

  const yolkMat = new THREE.MeshPhongMaterial({ color: '#facc15', specular: '#ffffff', shininess: 90 });
  const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.095, 16, 12), yolkMat);
  yolk.scale.set(1, 0.58, 1);
  yolk.position.set(-0.02, 0.12, 0.02);
  g.add(yolk);

  // Frost rim + ice crystals for Shot 5 cooling payoff
  const frostGroup = new THREE.Group();
  frostGroup.visible = false;
  const frostRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.41, 0.042, 10, 24),
    new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.85 })
  );
  frostRing.rotation.x = Math.PI / 2;
  frostRing.position.set(0, 0.1, 0);
  frostGroup.add(frostRing);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const crystal = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.055, 0),
      new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.88 })
    );
    crystal.position.set(Math.cos(a) * 0.29, 0.13, Math.sin(a) * 0.27);
    crystal.rotation.y = a;
    frostGroup.add(crystal);
  }
  g.add(frostGroup);

  // Rising steam / chill puffs
  const puffs = [];
  for (let i = 0; i < 5; i++) {
    const puff = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55 })
    );
    puff.position.set((i - 2) * 0.09, 0.18 + i * 0.08, (i % 2 === 0 ? 1 : -1) * 0.05);
    g.add(puff);
    puffs.push({ mesh: puff, offset: i * 0.2 });
  }

  function updateSkillet(t, { mode = 'hot', frozen = false } = {}) {
    const effectiveMode = frozen ? 'frozen' : mode;
    const isFrozen = effectiveMode === 'frozen';
    const isHot = effectiveMode === 'hot';

    glowDisc.material = isFrozen ? coolMat : hotMat;
    glowDisc.material.opacity = isHot ? 0.92 : isFrozen ? 0.85 : 0.32;
    const pulse = isHot ? 1 + Math.sin(t * 5.2) * 0.06 : 1.0;
    glowDisc.scale.set(pulse, pulse, 1);

    panMat.color.set(isFrozen ? '#334155' : '#1e293b');
    whiteMat.color.set(isFrozen ? '#dbeafe' : '#f8fafc');
    yolkMat.color.set(isFrozen ? '#93c5fd' : '#facc15');
    frostGroup.visible = isFrozen;

    puffs.forEach((pf, idx) => {
      pf.mesh.visible = isHot || isFrozen;
      if (!pf.mesh.visible) return;
      const cycle = (t * (isFrozen ? 0.55 : 1.15) + pf.offset) % 1;
      pf.mesh.position.y = 0.16 + cycle * 0.62;
      pf.mesh.position.x = Math.sin(t * 3 + idx * 1.4) * 0.08 + (idx - 2) * 0.07;
      pf.mesh.scale.setScalar(0.75 + cycle * 0.9);
      pf.mesh.material.color.set(isFrozen ? '#bae6fd' : '#ffffff');
      pf.mesh.material.opacity = (1 - cycle) * (isFrozen ? 0.45 : 0.62);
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

  const postXs = [-width / 2, -width / 4, 0, width / 4, width / 2];
  for (const px of postXs) {
    addCyl(g, 0.045, 0.055, 0.72, 10, '#1e293b', px, 0.36, 0);
    addCyl(g, 0.075, 0.075, 0.04, 10, '#f59e0b', px, 0.72, 0);
  }
  addOutlinedBox(g, width, 0.065, 0.045, '#f59e0b', 0, 0.64, 0);
  addOutlinedBox(g, width, 0.045, 0.04, '#1e293b', 0, 0.36, 0);
  return g;
}

/** Animated shimmering rising heat curl ribbons for Shot 1 & Shot 4 */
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
      new THREE.TubeGeometry(curve, 16, 0.022, 6, false),
      new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.52 })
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

/** Reusable London street base (Yorkstone sidewalk + asphalt curb + wing brick shopfronts) */
function createLondonStreetBackdrop(
  parent,
  { cool = false, includeRoad = true, openCenter = true, shopSpreadX = 3.55 } = {}
) {
  const paveMat = new THREE.MeshLambertMaterial({ map: makeLondonPavementTexture(cool) });
  const asphaltMat = new THREE.MeshLambertMaterial({ map: makeAsphaltTexture() });

  const sidewalk = new THREE.Mesh(new THREE.PlaneGeometry(42, 42), paveMat);
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, -0.005, 0);
  parent.add(sidewalk);

  if (includeRoad) {
    // Dark London street asphalt strip along the right/back curb
    const road = new THREE.Mesh(new THREE.PlaneGeometry(42, 4.4), asphaltMat);
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.002, -0.45);
    parent.add(road);

    // Double yellow London parking curb line
    const curb = addOutlinedBox(parent, 32, 0.07, 0.18, cool ? '#94a3b8' : '#cbd5e1', 0, 0.035, 1.72);
    curb.userData.qaKind = 'prop';
    addOutlinedBox(parent, 24, 0.015, 0.05, '#facc15', 0, 0.012, 1.54);
    addOutlinedBox(parent, 24, 0.015, 0.05, '#facc15', 0, 0.012, 1.44);
  }

  // Left & Right historic London brick townhouses/shops (always clear of center sightline!)
  const brickMatL = new THREE.MeshLambertMaterial({ map: makeBrickTexture('#b4533c', '#f5f5f4') });
  const brickMatR = new THREE.MeshLambertMaterial({ map: makeBrickTexture('#9a3412', '#e7dccb') });

  const leftBldg = new THREE.Group();
  leftBldg.userData.qaKind = 'building';
  leftBldg.name = 'london_left_shop';
  leftBldg.position.set(-shopSpreadX, 0, -2.55);
  addOutlinedBox(leftBldg, 2.7, 4.6, 2.5, brickMatL, 0, 2.3, 0);
  addOutlinedBox(leftBldg, 2.8, 0.24, 2.6, '#1e293b', 0, 4.72, 0);
  addOutlinedBox(leftBldg, 2.2, 1.15, 0.14, '#0f172a', 0, 0.72, 1.24);
  addOutlinedBox(leftBldg, 1.85, 0.88, 0.16, '#fef08a', 0, 0.72, 1.26, true);
  const leftSign = createCrispBadge(1.25, 0.36, '#1e293b', '#f59e0b', [
    { text: 'BAKERY', x: 0.5, y: 0.53, color: '#fef3c7', font: '900 135px sans-serif' },
  ]);
  leftSign.position.set(0.42, 1.6, 1.3);
  leftBldg.add(leftSign);
  for (const wy of [2.55, 3.68]) {
    for (const wx of [-0.62, 0.62]) {
      addOutlinedBox(leftBldg, 0.58, 0.72, 0.08, '#f8fafc', wx, wy, 1.25);
      addOutlinedBox(leftBldg, 0.46, 0.6, 0.1, cool ? '#bae6fd' : '#fef08a', wx, wy, 1.26, true);
    }
  }
  parent.add(leftBldg);

  const rightBldg = new THREE.Group();
  rightBldg.userData.qaKind = 'building';
  rightBldg.name = 'london_right_shop';
  rightBldg.position.set(shopSpreadX, 0, -2.55);
  addOutlinedBox(rightBldg, 2.7, 4.4, 2.5, brickMatR, 0, 2.2, 0);
  addOutlinedBox(rightBldg, 2.8, 0.24, 2.6, '#334155', 0, 4.52, 0);
  addOutlinedBox(rightBldg, 2.2, 1.15, 0.14, '#064e3b', 0, 0.72, 1.24);
  addOutlinedBox(rightBldg, 1.85, 0.88, 0.16, '#bae6fd', 0, 0.72, 1.26, true);
  const rightSign = createCrispBadge(1.25, 0.36, '#064e3b', '#fbbf24', [
    { text: 'BOOKS', x: 0.5, y: 0.53, color: '#fef3c7', font: '900 135px sans-serif' },
  ]);
  rightSign.position.set(-0.42, 1.6, 1.3);
  rightBldg.add(rightSign);
  for (const wy of [2.5, 3.6]) {
    for (const wx of [-0.62, 0.62]) {
      addOutlinedBox(rightBldg, 0.58, 0.72, 0.08, '#f8fafc', wx, wy, 1.25);
      addOutlinedBox(rightBldg, 0.46, 0.6, 0.1, cool ? '#bae6fd' : '#fde68a', wx, wy, 1.26, true);
    }
  }
  parent.add(rightBldg);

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
    [-4.6, -5.2, 1.12],
    [4.6, -5.2, 1.12],
  ]) {
    const tree = createLushTree(sc);
    tree.position.set(tx, 0, tz);
    parent.add(tree);
  }

  if (!openCenter) {
    // Background low terrace row behind Shot 1 / Shot 2
    const midBg = new THREE.Group();
    midBg.userData.qaKind = 'building';
    midBg.name = 'london_mid_facade';
    midBg.position.set(0, 0, -3.55);
    addOutlinedBox(midBg, 4.9, 5.2, 1.4, brickMatL, 0, 2.6, 0);
    addOutlinedBox(midBg, 5.1, 0.28, 1.5, '#1e293b', 0, 5.32, 0);
    for (const wx of [-1.45, -0.48, 0.48, 1.45]) {
      for (const wy of [2.1, 3.4, 4.45]) {
        addOutlinedBox(midBg, 0.56, 0.72, 0.08, '#f8fafc', wx, wy, 0.71);
        addOutlinedBox(midBg, 0.44, 0.6, 0.1, '#7dd3fc', wx, wy, 0.72, true);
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

export function createWorld(scene, keyLight) {
  const root = new THREE.Group();
  scene.add(root);

  const crowdRegistry = [];

  // Shared street positions for 100% spatial & damage continuity across Shots 1–5
  const CAR_POS = { x: 1.16, z: 0.18, ry: Math.PI + 0.46, scale: 1.0 };
  const PAN_POS = { x: -0.48, z: 1.12 };

  // =========================================================
  // SHOT 1: SUNLIT LONDON CURB (MELTING SPORTS CAR MIRROR)
  // =========================================================
  const stage1 = new THREE.Group();
  root.add(stage1);
  createLondonStreetBackdrop(stage1, { cool: false, includeRoad: true, openCenter: false, shopSpreadX: 3.65 });

  // Parked black luxury sports car clear of Mark (-1.1..-0.9, 2.45..2.35)
  const s1Car = createLuxurySportsCar({ mirrorDamage: 'melting', scale: CAR_POS.scale, name: 's1_melting_car' });
  s1Car.group.position.set(CAR_POS.x, 0, CAR_POS.z);
  s1Car.group.rotation.y = CAR_POS.ry;
  stage1.add(s1Car.group);

  // Shimmering amber heat ring on tarmac directly under melting mirror
  const s1HeatRing = new THREE.Mesh(
    new THREE.PlaneGeometry(1.38, 1.38),
    new THREE.MeshBasicMaterial({ map: makeHotspotGlowTexture(true), transparent: true, opacity: 0.9 })
  );
  s1HeatRing.rotation.x = -Math.PI / 2;
  s1HeatRing.position.set(CAR_POS.x - 0.02, 0.02, CAR_POS.z + 0.56);
  stage1.add(s1HeatRing);

  const s1HeatCurls = createHeatCurls(stage1, CAR_POS.x, CAR_POS.z + 0.6, 4);

  // Crisp English hook badge (never blocking car or Mark)
  const s1Badge = createCrispBadge(2.15, 0.68, '#450a0a', '#fb923c', [
    { text: 'MELTING CAR!', x: 0.5, y: 0.52, color: '#fef08a', font: '900 108px sans-serif' },
  ]);
  s1Badge.position.set(0.32, 2.28, -0.35);
  stage1.add(s1Badge);

  // =========================================================
  // SHOT 2: SIDEWALK FRY SPOT + 8 ONLOOKERS + SCARRED CAR (crowdHint: true)
  // =========================================================
  const stage2 = new THREE.Group();
  root.add(stage2);
  createLondonStreetBackdrop(stage2, { cool: false, includeRoad: true, openCenter: false, shopSpreadX: 3.75 });

  // Persistent damaged black sports car on right curb with charred drooped mirror
  const s2Car = createLuxurySportsCar({ mirrorDamage: 'charred_hot', scale: CAR_POS.scale, name: 's2_damaged_car' });
  s2Car.group.position.set(CAR_POS.x, 0, CAR_POS.z);
  s2Car.group.rotation.y = CAR_POS.ry;
  stage2.add(s2Car.group);

  // Sizzling cast-iron skillet & fried egg right on stone hotspot (x: -0.48, z: 1.12)
  const s2Skillet = createSkilletAndEgg({ x: PAN_POS.x, z: PAN_POS.z, name: 's2_hot_skillet' });
  stage2.add(s2Skillet.group);

  // Sleek mercury thermometer placed cleanly left of Maya so center crowd window stays 100% open
  const s2Therm = createThermometerGauge({ x: -1.46, z: 0.35, scale: 0.84, name: 's2_thermometer' });
  s2Therm.setTemperature(117, 'HOT ZONE');
  stage2.add(s2Therm.group);

  // Crowd safety barrier cleanly behind parked car & foreground skillet
  stage2.add(createCrowdBarrier(4.4, -0.68, 's2_crowd_barrier'));

  // 8 staggered background onlookers behind barrier (z: -1.54..-0.94, y: 0.0, |x| <= 1.56)
  // Distinct non-hero outfits (never cloning bomber/apron/cardigan)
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
  // SHOT 3: TOWER PLAZA TILT (37-STORY CONCAVE GLASS SKYSCRAPER + CONTINUITY CAR/PAN)
  // =========================================================
  const stage3 = new THREE.Group();
  root.add(stage3);
  createLondonStreetBackdrop(stage3, { cool: false, includeRoad: true, openCenter: true, shopSpreadX: 3.95 });

  // Persistent damaged car & resting skillet in Shot 3 street plaza
  const s3Car = createLuxurySportsCar({ mirrorDamage: 'charred_hot', scale: CAR_POS.scale, name: 's3_damaged_car' });
  s3Car.group.position.set(CAR_POS.x, 0, CAR_POS.z);
  s3Car.group.rotation.y = CAR_POS.ry;
  stage3.add(s3Car.group);

  const s3Skillet = createSkilletAndEgg({ x: PAN_POS.x, z: PAN_POS.z, name: 's3_resting_skillet' });
  stage3.add(s3Skillet.group);

  // Monumental 37-story curved concave glass skyscraper centered cleanly behind plaza!
  const s3Tower = createConcaveSkyscraper({ withLouvers: false, totalHeight: 8.3, name: 's3_concave_tower' });
  s3Tower.group.position.set(0, 0, -1.65);
  stage3.add(s3Tower.group);

  // Subtle curved concave reflection guide arc hugging tower base
  const s3MirrorRim = new THREE.Mesh(
    new THREE.TorusGeometry(4.6, 0.045, 8, 36, 0.95),
    new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.72 })
  );
  s3MirrorRim.rotation.x = Math.PI / 2;
  s3MirrorRim.rotation.z = -Math.PI / 2 - 0.475;
  s3MirrorRim.position.set(0, 0.14, 0.0);
  stage3.add(s3MirrorRim);

  // Bright shimmering golden-white sunlit reflection streaks sweeping across the curved glass bays
  const s3GlareStreaks = [];
  for (let i = 0; i < 6; i++) {
    const theta = -0.38 + i * 0.152;
    const bx = Math.sin(theta) * 4.88;
    const bz = -Math.cos(theta) * 4.88;
    const glareMat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? '#fef9c3' : '#fde047',
      transparent: true,
      opacity: 0.58,
    });
    const glareBar = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 4.9), glareMat);
    glareBar.position.set(bx, 4.45 + (i % 2) * 0.3, bz);
    glareBar.rotation.y = -theta;
    glareBar.rotation.z = 0.16;
    stage3.add(glareBar);
    s3GlareStreaks.push({ mesh: glareBar, mat: glareMat, baseY: glareBar.position.y, idx: i });
  }

  // Optical callout badge lifted high beside the sunlit glare (reads as optical callout, not lobby sign)
  const s3Badge = createCrispBadge(2.55, 0.66, '#0f172a', '#fde047', [
    { text: '37F CONCAVE MIRROR', x: 0.5, y: 0.52, color: '#fef08a', font: '900 84px sans-serif' },
  ]);
  s3Badge.position.set(0.48, 4.78, -1.65);
  stage3.add(s3Badge);
  // Crisp golden callout pointer dot & arm connecting badge to the shimmering curved glass
  const s3CalloutDot = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 12, 10),
    new THREE.MeshBasicMaterial({ color: '#fde047' })
  );
  s3CalloutDot.position.set(-1.05, 4.25, -4.76);
  stage3.add(s3CalloutDot);
  const s3CalloutArm = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.LineCurve3(new THREE.Vector3(-0.38, 4.62, -1.75), new THREE.Vector3(-1.05, 4.25, -4.76)),
      4,
      0.025,
      6,
      false
    ),
    new THREE.MeshBasicMaterial({ color: '#fde047' })
  );
  stage3.add(s3CalloutArm);

  // =========================================================
  // SHOT 4: OPTICS BEAM CUTAWAY (BLAZING SUNBEAMS -> PAN HOTSPOT + DAMAGED CAR)
  // =========================================================
  const stage4 = new THREE.Group();
  root.add(stage4);
  createLondonStreetBackdrop(stage4, { cool: false, includeRoad: true, openCenter: true, shopSpreadX: 4.05 });

  // Persistent damaged black car sitting beside the 117°C hotspot
  const s4Car = createLuxurySportsCar({ mirrorDamage: 'charred_hot', scale: CAR_POS.scale, name: 's4_damaged_car' });
  s4Car.group.position.set(CAR_POS.x, 0, CAR_POS.z);
  s4Car.group.rotation.y = CAR_POS.ry;
  stage4.add(s4Car.group);

  // Maya's sizzling pan sitting directly under the converging 117°C solar death-ray hotspot!
  const s4Skillet = createSkilletAndEgg({ x: PAN_POS.x, z: PAN_POS.z, name: 's4_hotspot_skillet' });
  stage4.add(s4Skillet.group);

  const s4Tower = createConcaveSkyscraper({ withLouvers: false, totalHeight: 8.2, name: 's4_concave_tower' });
  s4Tower.group.position.set(0, 0, -1.65);
  stage4.add(s4Tower.group);

  // Blazing sun orb + outer halo high upper-left
  const s4Sun = new THREE.Group();
  s4Sun.position.set(-2.35, 6.25, -0.2);
  s4Sun.add(new THREE.Mesh(new THREE.SphereGeometry(0.54, 18, 16), new THREE.MeshBasicMaterial({ color: '#fef08a' })));
  s4Sun.add(
    new THREE.Mesh(
      new THREE.SphereGeometry(0.82, 18, 16),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.35 })
    )
  );
  stage4.add(s4Sun);

  // 5 Parallel incoming sunbeams -> bounce off 5 curved concave glass targets -> converge straight onto Maya's pan hotspot!
  const focalTarget = new THREE.Vector3(PAN_POS.x, 0.1, PAN_POS.z);
  const s4BeamTargets = [
    new THREE.Vector3(-2.05, 4.2, -3.02),
    new THREE.Vector3(-1.02, 4.55, -3.46),
    new THREE.Vector3(0.0, 4.75, -3.68),
    new THREE.Vector3(1.02, 4.55, -3.46),
    new THREE.Vector3(2.05, 4.2, -3.02),
  ];

  const s4Photons = [];
  for (let i = 0; i < s4BeamTargets.length; i++) {
    const hitPt = s4BeamTargets[i];
    // Parallel diagonal incoming sunbeam vector from upper-left sky
    const srcPt = new THREE.Vector3(hitPt.x - 1.35, hitPt.y + 2.25, hitPt.z + 1.65);

    const incCurve = new THREE.LineCurve3(srcPt, hitPt);
    const incMesh = new THREE.Mesh(
      new THREE.TubeGeometry(incCurve, 8, 0.06, 8, false),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.44 })
    );
    stage4.add(incMesh);

    const refCurve = new THREE.LineCurve3(hitPt, focalTarget);
    const refMesh = new THREE.Mesh(
      new THREE.TubeGeometry(refCurve, 12, 0.082, 8, false),
      new THREE.MeshBasicMaterial({ color: '#fb923c', transparent: true, opacity: 0.44 })
    );
    stage4.add(refMesh);

    // Translucent photon pulses sliding along incoming -> reflected path
    for (let k = 0; k < 2; k++) {
      const pBead = new THREE.Mesh(
        new THREE.SphereGeometry(0.11, 10, 10),
        new THREE.MeshBasicMaterial({ color: '#fef9c3', transparent: true, opacity: 0.46 })
      );
      stage4.add(pBead);
      s4Photons.push({ mesh: pBead, src: srcPt, hit: hitPt, dst: focalTarget, offset: i * 0.14 + k * 0.5 });
    }
  }

  // Intense glowing pavement hotspot framing Maya's skillet
  const s4Hotspot = new THREE.Mesh(
    new THREE.PlaneGeometry(1.85, 1.85),
    new THREE.MeshBasicMaterial({ map: makeHotspotGlowTexture(true), transparent: true, opacity: 0.94 })
  );
  s4Hotspot.rotation.x = -Math.PI / 2;
  s4Hotspot.position.set(PAN_POS.x, 0.02, PAN_POS.z);
  stage4.add(s4Hotspot);

  const s4TargetRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.62, 0.035, 10, 32),
    new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 0.85 })
  );
  s4TargetRing.rotation.x = Math.PI / 2;
  s4TargetRing.position.set(PAN_POS.x, 0.04, PAN_POS.z);
  stage4.add(s4TargetRing);

  const s4HeatCurls = createHeatCurls(stage4, PAN_POS.x, PAN_POS.z, 4);

  // Rising animated mercury thermometer right behind hotspot (clear of Claire & Maya)
  const s4Therm = createThermometerGauge({ x: -0.18, z: -0.45, scale: 0.86, name: 's4_thermometer' });
  stage4.add(s4Therm.group);

  const s4Badge = createCrispBadge(2.65, 0.72, '#450a0a', '#fde047', [
    { text: 'SOLAR DEATH RAY', x: 0.5, y: 0.52, color: '#fef08a', font: '900 94px sans-serif' },
  ]);
  s4Badge.position.set(0, 3.65, -1.1);
  stage4.add(s4Badge);

  // =========================================================
  // SHOT 5: LOUVERS COOL FINALE (SHADING FIX + 22°C + COOLED SCARRED CAR + FROZEN PAN)
  // =========================================================
  const stage5 = new THREE.Group();
  root.add(stage5);
  createLondonStreetBackdrop(stage5, { cool: true, includeRoad: true, openCenter: true, shopSpreadX: 4.05 });

  // Same concave skyscraper now fitted with animated brushed-aluminum sunshade louvers
  const s5Tower = createConcaveSkyscraper({ withLouvers: true, totalHeight: 8.2, name: 's5_louvered_tower' });
  s5Tower.group.position.set(0, 0, -1.65);
  stage5.add(s5Tower.group);

  // Fading residual beams + gentle scattered blue-white light rays
  const s5ResidualBeams = [];
  const s5ScatteredRays = [];
  for (let i = 0; i < s4BeamTargets.length; i++) {
    const hitPt = s4BeamTargets[i];
    const refMat = new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.35 });
    const refMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.LineCurve3(hitPt, focalTarget), 10, 0.06, 8, false),
      refMat
    );
    stage5.add(refMesh);
    s5ResidualBeams.push(refMat);

    // Scattered soft rays bouncing gently outward/upward once louvers snap shut
    const scatterEnd = new THREE.Vector3(hitPt.x * 1.45, hitPt.y + 1.5, hitPt.z + 2.2);
    const scMat = new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.0 });
    const scMesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.LineCurve3(hitPt, scatterEnd), 8, 0.04, 6, false),
      scMat
    );
    stage5.add(scMesh);
    s5ScatteredRays.push(scMat);
  }

  // Cooling plaza ring at Maya's pan hotspot
  const s5CoolDiscMat = new THREE.MeshBasicMaterial({
    map: makeHotspotGlowTexture(false),
    transparent: true,
    opacity: 0.78,
  });
  const s5CoolDisc = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), s5CoolDiscMat);
  s5CoolDisc.rotation.x = -Math.PI / 2;
  s5CoolDisc.position.set(PAN_POS.x, 0.02, PAN_POS.z);
  stage5.add(s5CoolDisc);

  // Mark's scarred black sports car (same warped mirror + dark blister char, cooling from embers to dark char)
  const s5Car = createLuxurySportsCar({ mirrorDamage: 'charred_hot', scale: CAR_POS.scale, name: 's5_scarred_car' });
  s5Car.group.position.set(CAR_POS.x, 0, CAR_POS.z);
  s5Car.group.rotation.y = CAR_POS.ry;
  stage5.add(s5Car.group);

  // Maya's skillet low on sidewalk at consistent (PAN_POS) turning frost-blue!
  const s5Skillet = createSkilletAndEgg({ x: PAN_POS.x, z: PAN_POS.z, name: 's5_chilled_skillet' });
  s5Skillet.group.scale.setScalar(1.1);
  stage5.add(s5Skillet.group);

  // Cooling thermometer cleanly off-center in open gap between Claire (-1.05) and Mark (0.0) across right-to-left sweep
  const s5Therm = createThermometerGauge({ x: -1.18, z: -0.15, scale: 0.86, name: 's5_thermometer' });
  stage5.add(s5Therm.group);

  const s5Badge = createCrispBadge(2.48, 0.72, '#0c4a6e', '#38bdf8', [
    { text: '22°C SHADE FIX', x: 0.5, y: 0.52, color: '#e0f2fe', font: '900 100px sans-serif' },
  ]);
  s5Badge.position.set(0, 3.52, -1.2);
  stage5.add(s5Badge);

  // Reusable colors for smooth Shot 5 cooling transition
  const warmBg = new THREE.Color('#fde68a');
  const coolBg = new THREE.Color('#dbeafe');
  const warmFog = new THREE.Color('#fef3c7');
  const coolFog = new THREE.Color('#e0f2fe');
  const warmLight = new THREE.Color('#fde68a');
  const coolLight = new THREE.Color('#e0f2fe');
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

      // Mood & lighting transitions across the 5 shots
      if (loc === 'sunlit_london_curb') {
        scene.background.set('#fde68a');
        scene.fog.color.set('#fef3c7');
        scene.fog.density = 0.014;
        keyLight.color.set('#fff7ed');
        keyLight.intensity = 1.62;
      } else if (loc === 'sidewalk_fry_spot') {
        scene.background.set('#fed7aa');
        scene.fog.color.set('#fef3c7');
        scene.fog.density = 0.013;
        keyLight.color.set('#ffedd5');
        keyLight.intensity = 1.65;
      } else if (loc === 'tower_plaza_tilt') {
        scene.background.set('#38bdf8');
        scene.fog.color.set('#bae6fd');
        scene.fog.density = 0.01;
        keyLight.color.set('#fffbeb');
        keyLight.intensity = 1.68;
      } else if (loc === 'optics_beam_beamline') {
        scene.background.set('#7dd3fc');
        scene.fog.color.set('#bae6fd');
        scene.fog.density = 0.011;
        keyLight.color.set('#fef9c3');
        keyLight.intensity = 1.72;
      } else {
        // Shot 5: smooth glare-to-cool-shade transition as louvers snap shut
        const coolU = Math.min(1, p / 0.55);
        scene.background.copy(warmBg).lerp(coolBg, coolU);
        scene.fog.color.copy(warmFog).lerp(coolFog, coolU);
        scene.fog.density = 0.012;
        keyLight.color.copy(warmLight).lerp(coolLight, coolU);
        keyLight.intensity = 1.68 - coolU * 0.36;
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
        s1HeatCurls.update(t);
      }

      if (stage2.visible) {
        s2Skillet.updateSkillet(t, { mode: 'hot' });
        s2Therm.setTemperature(117, 'HOT ZONE');
        animateOnlookers(s2Crowd, t, p >= 0.65 ? 'shock' : 'normal', p >= 0.65 ? 'shock_up' : 'idle');
      }

      if (stage3.visible) {
        s3Skillet.updateSkillet(t, { mode: 'resting' });
        s3Tower.glintStrips.forEach((strip, idx) => {
          strip.material.opacity = 0.28 + 0.28 * Math.sin(t * 2.4 + idx * 0.55);
        });
        s3GlareStreaks.forEach((gl) => {
          const wave = Math.sin(p * Math.PI * 2.2 - gl.idx * 0.65);
          gl.mat.opacity = 0.34 + 0.38 * Math.max(0, wave);
          gl.mesh.position.y = gl.baseY + Math.sin(t * 2.0 + gl.idx) * 0.14;
        });
      }

      if (stage4.visible) {
        s4Skillet.updateSkillet(t, { mode: 'hot' });
        s4Sun.scale.setScalar(1 + Math.sin(t * 4.2) * 0.04);
        s4Tower.glintStrips.forEach((strip, idx) => {
          strip.material.opacity = 0.32 + 0.28 * Math.sin(t * 3.0 + idx * 0.4);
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
        // Louver slats snap closed smoothly across all curved glass bays
        s5Tower.louverBlades.forEach((blade) => {
          blade.rotation.x = 0.08 + louverU * 0.92;
        });
        s5Tower.glintStrips.forEach((strip) => {
          strip.material.opacity = 0.42 * (1 - louverU * 0.78);
        });
        // Focused death ray beams fade out as louvers scatter light
        s5ResidualBeams.forEach((mat) => {
          mat.opacity = 0.34 * Math.max(0, 1 - p / 0.45);
        });
        s5ScatteredRays.forEach((mat, i) => {
          mat.opacity = louverU * (0.24 + 0.08 * Math.sin(t * 3.0 + i));
        });
        // Persistent charred mirror embers cool to dark soot/char as shade takes over
        if (s5Car.emberMat) {
          s5Car.emberMat.color.copy(emberOrange).lerp(emberChar, louverU);
        }
        if (s5Car.scorchEmberMesh) {
          s5Car.scorchEmberMesh.material.opacity = 0.65 * (1 - louverU);
        }
        if (s5Car.dripBeads.length > 0) {
          s5Car.dripBeads[0].mat.color.copy(emberOrange).lerp(dripDark, louverU);
        }
        s5CoolDiscMat.opacity = 0.25 + louverU * 0.58;
        const tempNow = 117 - Math.min(1, p / 0.58) * 95;
        s5Therm.setTemperature(tempNow, tempNow <= 35 ? 'SHADE' : 'COOLING');
        s5Skillet.updateSkillet(t, { mode: p >= 0.42 ? 'frozen' : 'hot' });
      }
    },

    applyCamera(camType, p, t, camera) {
      const track = WORLD_CAMERA_TRACKS[camType] || WORLD_CAMERA_TRACKS.sunlit_london_curb;
      applySplineCameraTrack(track, p, t, camera);
      for (const c of crowdRegistry) {
        if (isObjectVisible(c.rig.mesh)) {
          c.rig.mesh.lookAt(camera.position.x, c.rig.mesh.position.y, camera.position.z);
        }
      }
    },
  };
}
