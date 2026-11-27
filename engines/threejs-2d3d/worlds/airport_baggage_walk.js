import * as THREE from '/three/three.module.js';
import { applySplineCameraTrack } from '/camera_rig.js';
import { createCharacterRig } from '/characters.js';
import { addCyl, addOutlinedBox } from '/props.js';
import { createCrispBadge } from '/prefabs.js';

const WORLD_CAMERA_TRACKS = {
  // Shot 1: Arrivals hall (empty carousel + staggered crowd across full width) -> smooth pan to 3D 6x scale model
  baggage_hall_chaos: {
    pos: [
      [-0.1, 2.55, 11.75],
      [0.15, 2.45, 11.55],
      [0.65, 2.38, 11.45],
      [0.75, 2.32, 11.4],
    ],
    look: [
      [0.05, 1.22, 0.4],
      [0.2, 1.22, 0.5],
      [0.55, 1.24, 0.9],
      [0.65, 1.24, 1.0],
    ],
    fov: [50, 50, 50, 50],
  },

  // Shot 2: Glass ops room overlooking runway -> push onto Hung slamming & calm Khanh across low ops table
  ops_room_confrontation: {
    pos: [
      [0.0, 1.95, 7.65],
      [-0.08, 1.84, 7.15],
      [-0.12, 1.78, 6.95],
    ],
    look: [
      [0.0, 1.18, 0.1],
      [-0.08, 1.2, 0.15],
      [-0.12, 1.22, 0.2],
    ],
    fov: [49, 49, 49],
  },

  // Shot 3: Warm amber night terminal -> crew placing yellow safety barriers & opening long corridor gate
  night_terminal_reroute: {
    pos: [
      [0.0, 2.45, 9.75],
      [0.05, 2.3, 9.35],
      [0.08, 2.22, 9.15],
    ],
    look: [
      [0.0, 1.15, 0.3],
      [0.05, 1.15, 0.35],
      [0.08, 1.15, 0.4],
    ],
    fov: [49, 48, 48],
  },

  // Shot 4: Sunlit glass skybridge tracking Vy walking left->right past windows with taxiing planes
  skybridge_walkway: {
    pos: [
      [-1.15, 2.15, 9.45],
      [-0.2, 2.1, 9.25],
      [0.8, 2.08, 9.35],
    ],
    look: [
      [-1.1, 1.25, 0.3],
      [-0.2, 1.25, 0.1],
      [0.75, 1.25, 0.0],
    ],
    fov: [49, 49, 49],
  },

  // Shot 5: Arrivals hall payoff -> packed rotating carousel overflowing with colorful suitcases
  carousel_arrival: {
    pos: [
      [-0.35, 2.45, 9.65],
      [0.0, 2.35, 9.3],
      [0.25, 2.25, 9.15],
    ],
    look: [
      [-0.1, 1.15, 0.35],
      [0.0, 1.15, 0.35],
      [0.15, 1.15, 0.35],
    ],
    fov: [49, 48, 48],
  },

  // Shot 6: Visual split-screen comparison (Red 1+7 empty wait vs Emerald 7+1 scenic walk)
  time_comparison_split: {
    pos: [
      [-0.15, 2.38, 11.45],
      [-0.15, 2.28, 11.25],
      [-0.15, 2.32, 11.4],
    ],
    look: [
      [-0.15, 1.25, 0.0],
      [-0.15, 1.25, 0.0],
      [-0.15, 1.25, 0.0],
    ],
    fov: [51, 51, 51],
  },

  // Shot 7: Everyday analogy split (Left crowded checkout queue vs Right colorful supermarket aisle)
  checkout_vs_aisle: {
    pos: [
      [-0.05, 2.38, 11.5],
      [0.08, 2.28, 11.4],
      [0.15, 2.32, 11.5],
    ],
    look: [
      [0.0, 1.2, 0.2],
      [0.08, 1.2, 0.2],
      [0.15, 1.2, 0.2],
    ],
    fov: [51, 51, 51],
  },

  // Shot 8: Bustling happy arrivals hall finale -> all 4 heroes cleanly framed inside 9:16 margins + empty 0-complaints box + takeoff plane
  finale_happy_hall: {
    pos: [
      [0.0, 2.38, 12.65],
      [0.0, 2.58, 12.85],
      [0.0, 2.88, 13.05],
    ],
    look: [
      [0.0, 1.28, 0.5],
      [0.0, 1.32, 0.4],
      [0.0, 1.35, 0.2],
    ],
    fov: [52, 52, 52],
  },
};

function makeTileTexture(base = '#e2e8f0', line = '#cbd5e1', accent = '#f1f5f9') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillRect(128, 128, 128, 128);
  ctx.strokeStyle = line;
  ctx.lineWidth = 4;
  ctx.strokeRect(0, 0, 128, 128);
  ctx.strokeRect(128, 0, 128, 128);
  ctx.strokeRect(0, 128, 128, 128);
  ctx.strokeRect(128, 128, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(12, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRunwayTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#475569';
  for (let i = 0; i < 256; i += 64) {
    ctx.fillRect(0, i, 256, 2);
  }
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(36, 120, 64, 14);
  ctx.fillRect(156, 120, 64, 14);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Build detailed 3D commercial passenger jetliner (tagged qaKind='vehicle') */
function createAirliner({ airlineColor = '#0284c7', scale = 1 } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'vehicle';
  g.name = 'airliner';

  // Sleek white fuselage
  const body = addCyl(g, 0.42, 0.36, 3.6, 16, '#f8fafc', 0, 0.78, 0);
  body.rotation.z = -Math.PI / 2;

  // Nose cone + cockpit windows
  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 14, 12),
    new THREE.MeshLambertMaterial({ color: '#f8fafc' })
  );
  nose.scale.set(1.55, 0.96, 0.96);
  nose.position.set(1.82, 0.76, 0);
  g.add(nose);
  addOutlinedBox(g, 0.38, 0.16, 0.46, '#0f172a', 1.78, 0.88, 0, true);

  // Airline stripe along fuselage
  addOutlinedBox(g, 3.1, 0.1, 0.85, airlineColor, -0.05, 0.74, 0);

  // Swept main wings + tail stabilizers + painted tail fin
  addOutlinedBox(g, 0.92, 0.08, 3.9, '#cbd5e1', 0.1, 0.64, 0);
  addOutlinedBox(g, 0.62, 0.92, 0.09, airlineColor, -1.62, 1.32, 0);
  addOutlinedBox(g, 0.46, 0.07, 1.48, '#94a3b8', -1.62, 0.86, 0);

  // Twin turbofan engines under wings
  for (const ez of [-1.05, 1.05]) {
    const pod = addCyl(g, 0.19, 0.17, 0.76, 12, '#64748b', 0.32, 0.46, ez);
    pod.rotation.z = -Math.PI / 2;
    const intake = addCyl(g, 0.16, 0.16, 0.06, 12, airlineColor, 0.7, 0.46, ez);
    intake.rotation.z = -Math.PI / 2;
  }

  // Landing gear wheels touching y=0
  for (const [wx, wz] of [[1.35, 0], [-0.25, -0.58], [-0.25, 0.58]]) {
    addCyl(g, 0.04, 0.04, 0.45, 6, '#334155', wx, 0.35, wz);
    const tire = addCyl(g, 0.13, 0.13, 0.09, 10, '#0f172a', wx, 0.13, wz);
    tire.rotation.x = Math.PI / 2;
  }

  g.scale.setScalar(scale);
  return g;
}

/** Small baggage tug cart for exterior tarmac realism */
function createTarmacTug() {
  const g = new THREE.Group();
  g.userData.qaKind = 'vehicle';
  g.name = 'tarmac_tug';
  addOutlinedBox(g, 1.15, 0.42, 0.72, '#facc15', 0, 0.34, 0);
  addOutlinedBox(g, 0.58, 0.44, 0.66, '#e2e8f0', 0.14, 0.72, 0);
  for (const wx of [-0.36, 0.36]) {
    for (const wz of [-0.38, 0.38]) {
      const w = addCyl(g, 0.14, 0.14, 0.08, 10, '#0f172a', wx, 0.14, wz);
      w.rotation.x = Math.PI / 2;
    }
  }
  return g;
}

/** 3D rolling suitcase prop */
function createSuitcase(color = '#e11d48', scale = 1) {
  const g = new THREE.Group();
  addOutlinedBox(g, 0.42, 0.52, 0.24, color, 0, 0.3, 0);
  addOutlinedBox(g, 0.36, 0.06, 0.26, '#0f172a', 0, 0.3, 0);
  addOutlinedBox(g, 0.16, 0.24, 0.04, '#64748b', 0, 0.64, -0.06);
  for (const wx of [-0.14, 0.14]) {
    const wheel = addCyl(g, 0.045, 0.045, 0.05, 8, '#0f172a', wx, 0.045, 0);
    wheel.rotation.x = Math.PI / 2;
  }
  g.scale.setScalar(scale);
  return g;
}

/** Oval airport baggage claim carousel with animated belt slats, rubber-flap chute, and optional packed suitcases */
function createBaggageCarousel({ packed = false, name = 'baggage_carousel' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'furniture';
  g.name = name;

  // Base metallic apron + dark conveyor oval track (footprint x: [-2.05, 2.05], z: [-1.05, 1.05])
  addOutlinedBox(g, 3.8, 0.46, 1.85, '#94a3b8', 0, 0.23, 0);
  addOutlinedBox(g, 4.05, 0.12, 2.05, '#1e293b', 0, 0.52, 0);
  // Center raised island divider
  addOutlinedBox(g, 2.35, 0.26, 0.62, '#475569', 0, 0.68, 0);

  // Rubber-flap entry chute at back (-Z)
  addOutlinedBox(g, 1.05, 1.15, 0.62, '#334155', 0, 0.62, -1.12);
  for (let fi = -2; fi <= 2; fi++) {
    addOutlinedBox(g, 0.15, 0.62, 0.04, '#0f172a', fi * 0.17, 0.82, -0.8);
  }

  // Animated belt marker slats along the oval
  const beltMarkers = [];
  for (let i = 0; i < 16; i++) {
    const marker = addOutlinedBox(g, 0.14, 0.03, 0.36, '#475569', 0, 0.59, 0);
    beltMarkers.push({ mesh: marker, phase: i / 16 });
  }

  // Suitcases gliding around oval if packed
  const bagColors = ['#e11d48', '#0284c7', '#eab308', '#16a34a', '#9333ea', '#f97316'];
  const bags = [];
  if (packed) {
    for (let i = 0; i < 12; i++) {
      const bag = createSuitcase(bagColors[i % bagColors.length], 0.86);
      bag.rotation.x = Math.PI / 2;
      g.add(bag);
      bags.push({ mesh: bag, phase: i / 12 });
    }
  }

  function sampleOval(u) {
    const ang = ((u % 1) + 1) % 1 * Math.PI * 2;
    const rx = 1.62;
    const rz = 0.68;
    return {
      x: Math.cos(ang) * rx,
      z: Math.sin(ang) * rz,
      rotY: -ang,
    };
  }

  function update(t) {
    const speed = 0.075;
    for (const m of beltMarkers) {
      const pos = sampleOval(m.phase + t * speed);
      m.mesh.position.set(pos.x, 0.59, pos.z);
      m.mesh.rotation.y = pos.rotY;
    }
    for (const b of bags) {
      const pos = sampleOval(b.phase + t * speed);
      b.mesh.position.set(pos.x, 0.68, pos.z);
      b.mesh.rotation.y = pos.rotY;
    }
  }

  return { group: g, update };
}

/** Shared modern airport terminal interior shell (tiled floor, roof trusses, glass window curtain wall) */
function createTerminalShell(parent, { width = 26, backZ = -5.4, night = false } = {}) {
  const floorMat = new THREE.MeshLambertMaterial({
    map: makeTileTexture(night ? '#334155' : '#e2e8f0', night ? '#1e293b' : '#cbd5e1', night ? '#3f4d63' : '#f1f5f9'),
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 24), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -0.005, 1.0);
  parent.add(floor);

  // Exterior tarmac apron beyond window wall
  const tarmac = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 26),
    new THREE.MeshLambertMaterial({ map: makeRunwayTexture() })
  );
  tarmac.rotation.x = -Math.PI / 2;
  tarmac.position.set(0, -0.02, backZ - 12.5);
  parent.add(tarmac);

  // Low knee wall + transparent curtain-wall glass (opacity < 0.35 so never blocks raycast/sightlines)
  addOutlinedBox(parent, width, 0.55, 0.28, night ? '#1e293b' : '#94a3b8', 0, 0.275, backZ);
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(width, 4.8),
    new THREE.MeshBasicMaterial({
      color: night ? '#1e3a8a' : '#bae6fd',
      transparent: true,
      opacity: night ? 0.22 : 0.26,
      side: THREE.DoubleSide,
    })
  );
  glass.position.set(0, 2.95, backZ);
  parent.add(glass);

  // Window mullions placed cleanly along backZ
  for (let mx = -10; mx <= 10; mx += 4) {
    addOutlinedBox(parent, 0.14, 5.1, 0.18, '#475569', mx, 2.8, backZ);
  }
  // Overhead steel ceiling beam & warm/cool terminal lights (high at y=5.4)
  addOutlinedBox(parent, width, 0.36, 0.45, '#334155', 0, 5.45, backZ);
  for (const lz of [-2.8, 0.5]) {
    addOutlinedBox(parent, width, 0.2, 0.26, '#475569', 0, 5.4, lz);
    for (let lx = -6; lx <= 6; lx += 3) {
      addOutlinedBox(parent, 0.9, 0.08, 0.18, night ? '#fde68a' : '#ffffff', lx, 5.28, lz, true);
    }
  }
}

/** Create crowd rigs and register them for automatic camera-facing lookAt */
function createCrowdPool(parent, registry, specs, defaultY = 0.0) {
  return specs.map((item) => {
    const rig = createCharacterRig(parent, item.spec);
    rig.mesh.scale.setScalar(item.scale ?? 0.92);
    rig.setPosition(item.x, item.y ?? defaultY, item.z);
    if (item.hasSuitcase) {
      const bag = createSuitcase(item.bagColor || '#0284c7', 0.82);
      bag.position.set(item.dir >= 0 ? -0.44 : 0.44, 0, 0.06);
      rig.mesh.add(bag);
    }
    rig.setVisible(true);
    const entry = { ...item, rig };
    registry.push(entry);
    return entry;
  });
}

function isObjectVisible(obj) {
  let cur = obj;
  while (cur) {
    if (cur.visible === false) return false;
    cur = cur.parent;
  }
  return true;
}

/** Build crisp vector pie-clock + proportional timeline bar card (e.g. 1+7 red wait vs 7+1 green walk) */
function createPieClock(accentColor, sectorRatio, labelText, bgColor = '#ffffff', walkFirst = false) {
  return createCrispBadge(1.85, 1.68, bgColor, accentColor, [], (ctx, w, h) => {
    const cx = w * 0.5;
    const cy = h * 0.38;
    const r = h * 0.25;

    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Pie slice starting from 12 o'clock (-PI/2)
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * sectorRatio);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();

    // Clock hands
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx, cy - r * 0.65);
    ctx.moveTo(cx, cy);
    const endAng = -Math.PI / 2 + Math.PI * 2 * sectorRatio;
    ctx.lineTo(cx + Math.cos(endAng) * r * 0.75, cy + Math.sin(endAng) * r * 0.75);
    ctx.stroke();

    // Proportional 1+7 vs 7+1 visual timeline bar
    const barX = w * 0.14;
    const barW = w * 0.72;
    const barY = h * 0.71;
    const barH = h * 0.11;
    if (walkFirst) {
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(barX, barY, barW * 0.875, barH);
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(barX + barW * 0.875, barY, barW * 0.125, barH);
    } else {
      ctx.fillStyle = '#64748b';
      ctx.fillRect(barX, barY, barW * 0.125, barH);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(barX + barW * 0.125, barY, barW * 0.875, barH);
    }
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 8;
    ctx.strokeRect(barX, barY, barW, barH);

    ctx.fillStyle = accentColor;
    ctx.font = '900 112px "Avenir Next", "SF Pro Display", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, cx, h * 0.91);
  });
}

export function createWorld(scene, keyLight) {
  const root = new THREE.Group();
  scene.add(root);

  const crowdRegistry = [];

  // =========================================================
  // SHOT 1: BAGGAGE HALL CHAOS (EMPTY CAROUSEL + 3D 6X SCALE MODEL)
  // =========================================================
  const stage1 = new THREE.Group();
  root.add(stage1);
  createTerminalShell(stage1, { width: 28, backZ: -5.4 });

  const s1Plane = createAirliner({ airlineColor: '#0284c7', scale: 1.05 });
  s1Plane.position.set(1.2, 0.0, -10.2);
  s1Plane.rotation.y = -0.18;
  stage1.add(s1Plane);

  const s1Carousel = createBaggageCarousel({ packed: false, name: 's1_empty_carousel' });
  s1Carousel.group.position.set(0.0, 0.0, -0.5);
  stage1.add(s1Carousel.group);

  // Wall status icon above carousel showing empty bag symbol (safely within 9:16 margins across pan)
  const s1EmptyBoard = createCrispBadge(1.75, 0.68, '#0f172a', '#ef4444', [
    { text: '0 VALI · 8:00', y: 0.52, x: 0.62, color: '#fca5a5', font: '900 104px sans-serif' },
  ], (ctx, w, h) => {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 24;
    ctx.strokeRect(w * 0.08, h * 0.24, w * 0.16, h * 0.52);
    ctx.beginPath();
    ctx.moveTo(w * 0.06, h * 0.78);
    ctx.lineTo(w * 0.26, h * 0.22);
    ctx.stroke();
  });
  s1EmptyBoard.position.set(0.25, 2.75, -2.85);
  stage1.add(s1EmptyBoard);

  // 3D Airport Terminal Scale Model beside Khanh (x=1.55, z=1.45) so visible & uncropped in all shots
  const scaleModelGroup = new THREE.Group();
  scaleModelGroup.userData.qaKind = 'furniture';
  scaleModelGroup.name = 'terminal_scale_model';
  scaleModelGroup.position.set(1.55, 0.0, 1.45);
  addOutlinedBox(scaleModelGroup, 1.35, 0.68, 0.85, '#f8fafc', 0, 0.34, 0);
  addOutlinedBox(scaleModelGroup, 1.44, 0.06, 0.92, '#0284c7', 0, 0.71, 0);
  // Miniature terminal hall + far extended concourse + glowing cyan route line
  addOutlinedBox(scaleModelGroup, 0.34, 0.18, 0.34, '#94a3b8', -0.44, 0.83, 0.0);
  addOutlinedBox(scaleModelGroup, 0.24, 0.14, 0.3, '#38bdf8', 0.48, 0.81, -0.08);
  addOutlinedBox(scaleModelGroup, 0.88, 0.04, 0.11, '#22d3ee', 0.02, 0.77, -0.04, true);
  const miniModelJet = createAirliner({ airlineColor: '#e11d48', scale: 0.11 });
  miniModelJet.name = 'mini_model_jet';
  miniModelJet.position.set(0.52, 0.75, -0.26);
  scaleModelGroup.add(miniModelJet);
  stage1.add(scaleModelGroup);

  const badge6x = createCrispBadge(0.96, 0.52, '#ecfeff', '#0284c7', [
    { text: '6x', y: 0.52, x: 0.32, color: '#0369a1', font: '900 185px sans-serif' },
  ], (ctx, w, h) => {
    ctx.strokeStyle = '#0284c7';
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.54, h * 0.5);
    ctx.lineTo(w * 0.86, h * 0.5);
    ctx.lineTo(w * 0.74, h * 0.28);
    ctx.moveTo(w * 0.86, h * 0.5);
    ctx.lineTo(w * 0.74, h * 0.72);
    ctx.stroke();
  });
  badge6x.position.set(1.45, 1.95, 1.45);
  stage1.add(badge6x);

  // 8 staggered waiting passengers distributed across left, center, AND right so hall stays crowded across pan
  const s1Crowd = createCrowdPool(stage1, crowdRegistry, [
    { x: -1.65, z: 1.05, dir: 1, spec: { bodyType: 'normal', color: '#475569', outfit: 'sweater', hairStyle: 'side_part' } },
    { x: -1.35, z: -2.05, dir: 1, spec: { bodyType: 'slim', color: '#0d9488', outfit: 'hoodie', hairStyle: 'bob_clip' } },
    { x: -0.45, z: -2.25, dir: 1, spec: { bodyType: 'chubby', color: '#0f766e', outfit: 'sweater', hairStyle: 'curly_crop' } },
    { x: 0.55, z: -2.15, dir: -1, spec: { bodyType: 'tall', color: '#1d4ed8', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x: 1.45, z: -1.95, dir: -1, spec: { bodyType: 'short', color: '#b45309', outfit: 'sweater', hairStyle: 'bun' } },
    { x: 2.35, z: -0.65, dir: -1, spec: { bodyType: 'normal', color: '#4338ca', outfit: 'suit_tie', hairStyle: 'side_part' } },
    { x: 1.95, z: -2.1, dir: -1, spec: { bodyType: 'normal', color: '#0369a1', outfit: 'hoodie', hasCap: true, capColor: '#0284c7' } },
    { x: 2.65, z: 0.45, dir: -1, spec: { bodyType: 'slim', color: '#7c3aed', outfit: 'bomber', hairStyle: 'spiky' } },
  ]);

  // =========================================================
  // SHOT 2: OPS ROOM CONFRONTATION (GLASS RUNWAY VIEW + LOW TABLE)
  // =========================================================
  const stage2 = new THREE.Group();
  root.add(stage2);
  createTerminalShell(stage2, { width: 22, backZ: -4.2 });

  const s2PlaneA = createAirliner({ airlineColor: '#0284c7', scale: 0.92 });
  s2PlaneA.name = 's2_plane_a';
  s2PlaneA.position.set(-2.4, 0, -8.4);
  stage2.add(s2PlaneA);
  const s2PlaneB = createAirliner({ airlineColor: '#dc2626', scale: 0.88 });
  s2PlaneB.name = 's2_plane_b';
  s2PlaneB.position.set(2.6, 0, -14.2);
  s2PlaneB.rotation.y = Math.PI;
  stage2.add(s2PlaneB);

  // Sleek low ops table cleanly centered between hung (x=-0.85, z=0.65) and khanh (x=+0.75, z=0.65)
  // Width 0.78m (x: [-0.44, +0.34]) leaves >=0.21m clear margin past the 0.15m QA buffer!
  const opsTable = new THREE.Group();
  opsTable.userData.qaKind = 'furniture';
  opsTable.name = 'ops_table';
  opsTable.position.set(-0.05, 0.0, 0.65);
  addOutlinedBox(opsTable, 0.74, 0.66, 0.72, '#334155', 0, 0.33, 0);
  addOutlinedBox(opsTable, 0.78, 0.06, 0.76, '#e2e8f0', 0, 0.68, 0);
  // Miniature terminal map on top of table
  addOutlinedBox(opsTable, 0.56, 0.04, 0.48, '#0f172a', 0, 0.73, 0);
  addOutlinedBox(opsTable, 0.42, 0.03, 0.06, '#38bdf8', 0, 0.755, 0, true);
  stage2.add(opsTable);

  // Ops room wall display board behind characters
  const opsBoard = createCrispBadge(2.6, 1.08, '#0f172a', '#38bdf8', [
    { text: 'HOUSTON OPS', y: 0.28, color: '#38bdf8', font: '900 92px sans-serif' },
  ], (ctx, w, h) => {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.moveTo(w * 0.14, h * 0.68);
    ctx.lineTo(w * 0.42, h * 0.68);
    ctx.stroke();
    ctx.strokeStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(w * 0.48, h * 0.68);
    ctx.lineTo(w * 0.88, h * 0.68);
    ctx.stroke();
  });
  opsBoard.position.set(0, 2.35, -3.1);
  stage2.add(opsBoard);

  // =========================================================
  // SHOT 3: NIGHT TERMINAL REROUTE (YELLOW BARRIERS + GLOWING CORRIDOR)
  // =========================================================
  const stage3 = new THREE.Group();
  root.add(stage3);
  createTerminalShell(stage3, { width: 26, backZ: -5.4, night: true });

  // Left shortcut archway blocked by 3 yellow safety barriers (qaKind='furniture', z=0.35, clear of tuan/khanh at z=2.35..2.45)
  addOutlinedBox(stage3, 0.25, 2.8, 0.35, '#475569', -2.85, 1.4, -0.5);
  addOutlinedBox(stage3, 0.25, 2.8, 0.35, '#475569', -0.45, 1.4, -0.5);
  addOutlinedBox(stage3, 2.65, 0.35, 0.38, '#334155', -1.65, 2.75, -0.5);

  for (let bi = 0; bi < 3; bi++) {
    const barrier = new THREE.Group();
    barrier.userData.qaKind = 'furniture';
    barrier.name = `safety_barrier_${bi}`;
    barrier.position.set(-2.35 + bi * 0.72, 0.0, 0.35);
    addOutlinedBox(barrier, 0.62, 0.12, 0.18, '#1e293b', 0, 0.06, 0);
    addOutlinedBox(barrier, 0.08, 0.78, 0.08, '#facc15', -0.22, 0.45, 0);
    addOutlinedBox(barrier, 0.08, 0.78, 0.08, '#facc15', 0.22, 0.45, 0);
    addOutlinedBox(barrier, 0.64, 0.18, 0.09, '#facc15', 0, 0.72, 0);
    addOutlinedBox(barrier, 0.18, 0.19, 0.1, '#0f172a', 0, 0.72, 0);
    stage3.add(barrier);
  }

  const blockedBadge = createCrispBadge(1.05, 0.58, '#450a0a', '#ef4444', [], (ctx, w, h) => {
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 34;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h * 0.24);
    ctx.lineTo(w * 0.66, h * 0.76);
    ctx.moveTo(w * 0.66, h * 0.24);
    ctx.lineTo(w * 0.34, h * 0.76);
    ctx.stroke();
  });
  blockedBadge.position.set(-1.65, 2.15, -0.35);
  stage3.add(blockedBadge);

  // Right glowing long corridor gate sign + floor chevron strip
  const gateOpenSign = createCrispBadge(1.65, 0.75, '#052e16', '#22c55e', [
    { text: 'GATE 6x', y: 0.52, x: 0.38, color: '#86efac', font: '900 118px sans-serif' },
  ], (ctx, w, h) => {
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.68, h * 0.5);
    ctx.lineTo(w * 0.88, h * 0.5);
    ctx.lineTo(w * 0.78, h * 0.28);
    ctx.moveTo(w * 0.88, h * 0.5);
    ctx.lineTo(w * 0.78, h * 0.72);
    ctx.stroke();
  });
  gateOpenSign.position.set(1.65, 2.35, -0.65);
  stage3.add(gateOpenSign);

  const floorChevrons = [];
  for (let ci = 0; ci < 5; ci++) {
    const chev = addOutlinedBox(stage3, 0.32, 0.02, 0.42, '#22d3ee', 0.85 + ci * 0.65, 0.012, 0.35, true);
    floorChevrons.push(chev);
  }

  // 6 night crew workers in safety_vest + hardHat (crowdHint: true)
  const s3Crowd = createCrowdPool(stage3, crowdRegistry, [
    { x: -2.35, z: -1.1, dir: 1, spec: { bodyType: 'normal', color: '#ea580c', outfit: 'safety_vest', hasHardHat: true, capColor: '#facc15' } },
    { x: -1.05, z: -1.25, dir: 1, spec: { bodyType: 'tall', color: '#ea580c', outfit: 'safety_vest', hasHardHat: true, capColor: '#facc15' } },
    { x: 0.2, z: -0.95, dir: -1, spec: { bodyType: 'chubby', color: '#ea580c', outfit: 'safety_vest', hasHardHat: true, capColor: '#facc15' } },
    { x: 1.45, z: -1.15, dir: 1, spec: { bodyType: 'normal', color: '#ea580c', outfit: 'safety_vest', hasHardHat: true, capColor: '#facc15' } },
    { x: 2.35, z: 0.85, dir: -1, spec: { bodyType: 'slim', color: '#ea580c', outfit: 'safety_vest', hasHardHat: true, capColor: '#facc15' } },
    { x: -2.2, z: 1.15, dir: 1, spec: { bodyType: 'normal', color: '#ea580c', outfit: 'safety_vest', hasHardHat: true, capColor: '#facc15' } },
  ]);

  // =========================================================
  // SHOT 4: SKYBRIDGE WALKWAY (SUNLIT GLASS + TAXIING PLANES + 7 WALKERS)
  // =========================================================
  const stage4 = new THREE.Group();
  root.add(stage4);
  createTerminalShell(stage4, { width: 32, backZ: -2.1 });

  // Corridor carpet & floor guide stripes
  addOutlinedBox(stage4, 24, 0.015, 3.6, '#0284c7', 0, 0.008, 1.35);
  addOutlinedBox(stage4, 24, 0.018, 0.14, '#facc15', 0, 0.012, 0.35, true);
  addOutlinedBox(stage4, 24, 0.018, 0.14, '#facc15', 0, 0.012, 2.85, true);

  // Animated taxiing planes & tug outside the floor-to-ceiling windows (separated Z lanes!)
  const s4Plane1 = createAirliner({ airlineColor: '#0284c7', scale: 1.0 });
  s4Plane1.position.set(-4.0, 0.0, -6.8);
  stage4.add(s4Plane1);

  const s4Plane2 = createAirliner({ airlineColor: '#e11d48', scale: 0.95 });
  s4Plane2.position.set(4.5, 0.0, -11.8);
  s4Plane2.rotation.y = Math.PI;
  stage4.add(s4Plane2);

  const s4Tug = createTarmacTug();
  s4Tug.position.set(1.5, 0.0, -4.4);
  stage4.add(s4Tug);

  // 9 staggered skybridge travelers with rolling suitcases positioned deterministically with p so
  // 7+ stay visible inside the 9:16 corridor frame without ever clipping edges or overlapping behind Vy
  const s4Crowd = createCrowdPool(stage4, crowdRegistry, [
    { x0: -0.55, vx: -0.85, baseZ: -0.32, dir: -1, hasSuitcase: true, bagColor: '#e11d48', spec: { bodyType: 'tall', color: '#0369a1', outfit: 'suit_tie', hairStyle: 'side_part' } },
    { x0: 0.55, vx: -0.45, baseZ: 0.72, dir: -1, hasSuitcase: true, bagColor: '#eab308', spec: { bodyType: 'slim', color: '#9333ea', outfit: 'sweater', hairStyle: 'bob_clip' } },
    { x0: 1.95, vx: -0.70, baseZ: -0.22, dir: -1, hasSuitcase: true, bagColor: '#16a34a', spec: { bodyType: 'normal', color: '#0f766e', outfit: 'hoodie', hairStyle: 'curly_crop' } },
    { x0: -2.05, vx: -0.45, baseZ: 0.82, dir: -1, hasSuitcase: true, bagColor: '#f97316', spec: { bodyType: 'chubby', color: '#b45309', outfit: 'sweater', hairStyle: 'side_part' } },
    { x0: -2.35, vx: 1.45, baseZ: 0.68, dir: 1, hasSuitcase: true, bagColor: '#0284c7', spec: { bodyType: 'short', color: '#4338ca', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x0: -0.35, vx: 2.35, baseZ: -0.08, dir: 1, hasSuitcase: true, bagColor: '#0f172a', spec: { bodyType: 'normal', color: '#15803d', outfit: 'bomber', hasCap: true, capColor: '#1e293b' } },
    { x0: 0.35, vx: 1.75, baseZ: 0.92, dir: 1, hasSuitcase: true, bagColor: '#dc2626', spec: { bodyType: 'tall', color: '#7c3aed', outfit: 'sweater', hairStyle: 'spiky' } },
    { x0: -1.95, vx: 1.85, baseZ: -0.18, dir: 1, hasSuitcase: true, bagColor: '#0d9488', spec: { bodyType: 'normal', color: '#334155', outfit: 'hoodie', hasCap: true, capColor: '#0284c7' } },
    { x0: 1.15, vx: 1.25, baseZ: -0.28, dir: 1, hasSuitcase: true, bagColor: '#f59e0b', spec: { bodyType: 'slim', color: '#0284c7', outfit: 'polo_lanyard', hairStyle: 'side_part' } },
  ]);

  // =========================================================
  // SHOT 5: CAROUSEL ARRIVAL (PACKED CAROUSEL + HAPPY CROWD)
  // =========================================================
  const stage5 = new THREE.Group();
  root.add(stage5);
  createTerminalShell(stage5, { width: 28, backZ: -5.4 });

  const s5Plane = createAirliner({ airlineColor: '#16a34a', scale: 1.0 });
  s5Plane.position.set(-1.8, 0, -10.0);
  s5Plane.rotation.y = 0.15;
  stage5.add(s5Plane);

  const s5Carousel = createBaggageCarousel({ packed: true, name: 's5_packed_carousel' });
  s5Carousel.group.position.set(0.0, 0.0, -0.5);
  stage5.add(s5Carousel.group);

  const s5StatusBoard = createCrispBadge(2.1, 0.78, '#052e16', '#22c55e', [
    { text: '1:00 · FULL', y: 0.52, x: 0.62, color: '#86efac', font: '900 108px sans-serif' },
  ], (ctx, w, h) => {
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 26;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.1, h * 0.52);
    ctx.lineTo(w * 0.16, h * 0.68);
    ctx.lineTo(w * 0.27, h * 0.32);
    ctx.stroke();
  });
  s5StatusBoard.position.set(0.0, 2.75, -2.85);
  stage5.add(s5StatusBoard);

  const s5Crowd = createCrowdPool(stage5, crowdRegistry, [
    { x: -2.7, z: -0.35, dir: 1, hasSuitcase: true, bagColor: '#eab308', spec: { bodyType: 'normal', color: '#0284c7', outfit: 'sweater', hairStyle: 'side_part' } },
    { x: -2.4, z: 1.05, dir: 1, hasSuitcase: true, bagColor: '#e11d48', spec: { bodyType: 'slim', color: '#0d9488', outfit: 'sweater', hairStyle: 'bob_clip' } },
    { x: -1.5, z: -2.1, dir: 1, spec: { bodyType: 'chubby', color: '#0f766e', outfit: 'hoodie', hairStyle: 'curly_crop' } },
    { x: 0.05, z: -2.25, dir: -1, spec: { bodyType: 'tall', color: '#1d4ed8', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x: 1.6, z: -2.05, dir: -1, spec: { bodyType: 'short', color: '#b45309', outfit: 'sweater', hairStyle: 'bun' } },
    { x: 2.55, z: -0.3, dir: -1, hasSuitcase: true, bagColor: '#16a34a', spec: { bodyType: 'normal', color: '#4338ca', outfit: 'suit_tie', hairStyle: 'side_part' } },
    { x: 2.3, z: 1.15, dir: -1, hasSuitcase: true, bagColor: '#9333ea', spec: { bodyType: 'normal', color: '#0369a1', outfit: 'hoodie', hasCap: true, capColor: '#22c55e' } },
  ]);

  // =========================================================
  // SHOT 6: TIME COMPARISON SPLIT (RED 1+7 WAIT VS EMERALD 7+1 WALK)
  // =========================================================
  const stage6 = new THREE.Group();
  root.add(stage6);

  const s6Floor = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 22),
    new THREE.MeshLambertMaterial({ map: makeTileTexture('#e2e8f0', '#cbd5e1', '#f8fafc') })
  );
  s6Floor.rotation.x = -Math.PI / 2;
  s6Floor.position.set(0, -0.005, 0.5);
  stage6.add(s6Floor);

  // Back wall backdrop cleanly divided left (coral) / right (emerald)
  addOutlinedBox(stage6, 7.5, 5.5, 0.25, '#fee2e2', -3.8, 2.75, -2.8);
  addOutlinedBox(stage6, 7.5, 5.5, 0.25, '#dcfce7', 3.8, 2.75, -2.8);
  addOutlinedBox(stage6, 0.14, 5.5, 0.3, '#0f172a', 0.0, 2.75, -2.75);

  // Left floor zone: 1x short walk + 7x long red empty wait
  addOutlinedBox(stage6, 2.8, 0.014, 3.6, '#fecaca', -1.55, 0.004, 0.6);
  addOutlinedBox(stage6, 0.35, 0.02, 0.45, '#64748b', -2.55, 0.012, 0.35);
  addOutlinedBox(stage6, 1.95, 0.02, 0.45, '#ef4444', -1.25, 0.012, 0.35, true);

  const leftTrack = createBaggageCarousel({ packed: false, name: 'split_left_track' });
  leftTrack.group.scale.set(0.55, 0.72, 0.55);
  leftTrack.group.position.set(-1.45, 0.0, -0.75);
  stage6.add(leftTrack.group);

  const clockRed = createPieClock('#dc2626', 7 / 8, '1+7 = 8m', '#fef2f2', false);
  clockRed.position.set(-1.45, 2.72, -2.45);
  stage6.add(clockRed);

  // Right floor zone: 7x long green scenic walk + 1x quick bag pickup
  addOutlinedBox(stage6, 2.8, 0.014, 3.6, '#bbf7d0', 1.45, 0.004, 0.6);
  addOutlinedBox(stage6, 1.95, 0.02, 0.45, '#22c55e', 1.15, 0.012, 0.35, true);
  addOutlinedBox(stage6, 0.35, 0.02, 0.45, '#0284c7', 2.45, 0.012, 0.35);

  const rightTrack = createBaggageCarousel({ packed: true, name: 'split_right_track' });
  rightTrack.group.scale.set(0.55, 0.72, 0.55);
  rightTrack.group.position.set(1.4, 0.0, -0.75);
  stage6.add(rightTrack.group);

  const clockGreen = createPieClock('#16a34a', 1 / 8, '7+1 = 8m', '#f0fdf4', true);
  clockGreen.position.set(1.4, 2.72, -2.45);
  stage6.add(clockGreen);

  // =========================================================
  // SHOT 7: CHECKOUT VS AISLE ANALOGY (CROWDED QUEUE VS COLORFUL AISLE)
  // =========================================================
  const stage7 = new THREE.Group();
  root.add(stage7);

  const s7Floor = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 22),
    new THREE.MeshLambertMaterial({ map: makeTileTexture('#f1f5f9', '#cbd5e1', '#ffffff') })
  );
  s7Floor.rotation.x = -Math.PI / 2;
  s7Floor.position.set(0, -0.005, 0.5);
  stage7.add(s7Floor);

  addOutlinedBox(stage7, 15, 5.5, 0.25, '#e2e8f0', 0, 2.75, -3.2);
  addOutlinedBox(stage7, 0.14, 5.5, 0.3, '#334155', -0.05, 2.75, -3.15);

  // Left: Supermarket checkout counter (qaKind='furniture', z=-0.95) + 7 queued shoppers behind/beside
  const checkoutCounter = new THREE.Group();
  checkoutCounter.userData.qaKind = 'furniture';
  checkoutCounter.name = 'checkout_counter';
  checkoutCounter.position.set(-1.45, 0, -0.95);
  addOutlinedBox(checkoutCounter, 1.85, 0.88, 0.85, '#dc2626', 0, 0.44, 0);
  addOutlinedBox(checkoutCounter, 1.92, 0.08, 0.92, '#f8fafc', 0, 0.9, 0);
  addOutlinedBox(checkoutCounter, 0.42, 0.32, 0.34, '#1e293b', -0.55, 1.1, 0);
  addOutlinedBox(checkoutCounter, 0.32, 0.24, 0.05, '#38bdf8', -0.55, 1.38, 0, true);
  stage7.add(checkoutCounter);

  const checkoutSign = createCrispBadge(1.25, 0.65, '#fef2f2', '#dc2626', [
    { text: '5m WAIT', y: 0.52, color: '#b91c1c', font: '900 130px sans-serif' },
  ]);
  checkoutSign.position.set(-1.45, 2.65, -2.7);
  stage7.add(checkoutSign);

  const s7QueueCrowd = createCrowdPool(stage7, crowdRegistry, [
    { x: -2.05, z: -0.15, dir: 1, spec: { bodyType: 'normal', color: '#475569', outfit: 'hoodie', hairStyle: 'side_part' } },
    { x: -0.95, z: 0.05, dir: 1, spec: { bodyType: 'slim', color: '#0f766e', outfit: 'cardigan', hairStyle: 'bun' } },
    { x: -2.25, z: 0.55, dir: 1, spec: { bodyType: 'chubby', color: '#b45309', outfit: 'sweater', hairStyle: 'curly_crop' } },
    { x: -0.75, z: 0.65, dir: 1, spec: { bodyType: 'tall', color: '#4338ca', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x: -2.35, z: 1.25, dir: 1, spec: { bodyType: 'short', color: '#be123c', outfit: 'sweater', hairStyle: 'bob_clip' } },
    { x: -0.55, z: 1.35, dir: 1, spec: { bodyType: 'normal', color: '#0369a1', outfit: 'bomber', hasCap: true, capColor: '#475569' } },
    { x: -1.65, z: 1.2, dir: 1, spec: { bodyType: 'normal', color: '#64748b', outfit: 'suit_tie', hairStyle: 'side_part' } },
  ]);

  // Right: Colorful supermarket aisle shelves (qaKind='furniture', z=-0.95, well clear of Khanh at z=2.35)
  const aisleShelves = new THREE.Group();
  aisleShelves.userData.qaKind = 'furniture';
  aisleShelves.name = 'aisle_shelves';
  aisleShelves.position.set(1.55, 0, -0.95);
  addOutlinedBox(aisleShelves, 2.65, 1.95, 0.7, '#f8fafc', 0, 0.975, 0);
  const shelfColors = ['#ef4444', '#facc15', '#22c55e', '#38bdf8', '#a855f7', '#f97316'];
  for (let row = 0; row < 3; row++) {
    const sy = 0.45 + row * 0.56;
    addOutlinedBox(aisleShelves, 2.7, 0.06, 0.76, '#64748b', 0, sy - 0.16, 0);
    for (let col = 0; col < 6; col++) {
      addOutlinedBox(
        aisleShelves,
        0.28,
        0.34,
        0.24,
        shelfColors[(row * 2 + col) % shelfColors.length],
        -1.05 + col * 0.42,
        sy + 0.04,
        0.24
      );
    }
  }
  stage7.add(aisleShelves);

  const aisleSign = createCrispBadge(1.25, 0.65, '#f0fdf4', '#16a34a', [
    { text: '10m FUN', y: 0.52, color: '#15803d', font: '900 130px sans-serif' },
  ]);
  aisleSign.position.set(1.55, 2.65, -2.7);
  stage7.add(aisleSign);

  // =========================================================
  // SHOT 8: FINALE HAPPY HALL (ALL 4 HEROES + EMPTY 0-COMPLAINTS BOX)
  // =========================================================
  const stage8 = new THREE.Group();
  root.add(stage8);
  createTerminalShell(stage8, { width: 30, backZ: -5.4 });

  // Packed smooth-running carousel in background
  const s8Carousel = createBaggageCarousel({ packed: true, name: 's8_finale_carousel' });
  s8Carousel.group.position.set(0.0, 0.0, -1.25);
  stage8.add(s8Carousel.group);

  // Airplane taking off outside the glass facade!
  const s8TakeoffPlane = createAirliner({ airlineColor: '#0284c7', scale: 1.05 });
  s8TakeoffPlane.position.set(-2.5, 2.2, -12.0);
  stage8.add(s8TakeoffPlane);

  // Clear acrylic 0-Complaints Box on front-center pedestal at (0.0, 0, 2.75), well clear of Hung (-0.82) & Vy (+0.82)
  // Raised transparent box (y=0.68..1.20) + prominent emerald "0 KHIẾU NẠI" vector badge above at y=1.65 (clear of subtitles!)
  const complaintsBox = new THREE.Group();
  complaintsBox.userData.qaKind = 'furniture';
  complaintsBox.name = 'complaints_box';
  complaintsBox.position.set(0.0, 0.0, 2.75);
  // White pedestal base
  addOutlinedBox(complaintsBox, 0.6, 0.64, 0.52, '#f8fafc', 0, 0.32, 0);
  addOutlinedBox(complaintsBox, 0.66, 0.06, 0.58, '#0284c7', 0, 0.66, 0);
  // Clear acrylic transparent glass box on top (visibly completely empty inside!)
  const acrylicMat = new THREE.MeshBasicMaterial({
    color: '#e0f2fe',
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
  });
  const acrylicCube = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.48, 0.46), acrylicMat);
  acrylicCube.position.set(0, 0.94, 0);
  acrylicCube.add(new THREE.LineSegments(new THREE.EdgesGeometry(acrylicCube.geometry), new THREE.LineBasicMaterial({ color: '#0f172a' })));
  complaintsBox.add(acrylicCube);
  // Dark tray base inside box so empty interior reads clearly
  addOutlinedBox(complaintsBox, 0.5, 0.03, 0.42, '#cbd5e1', 0, 0.71, 0);
  // Slot on top lid
  addOutlinedBox(complaintsBox, 0.28, 0.03, 0.05, '#0f172a', 0, 1.19, 0);
  // Sleek post + unobstructed bold vector badge right above the empty glass box ("0" + empty envelope icon)
  addCyl(complaintsBox, 0.03, 0.03, 0.36, 8, '#0284c7', 0, 1.36, -0.18);
  const zeroBadge = createCrispBadge(1.06, 0.54, '#ecfdf5', '#16a34a', [
    { text: '0', y: 0.51, x: 0.72, color: '#15803d', font: '900 220px sans-serif' },
  ], (ctx, w, h) => {
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = 22;
    ctx.strokeRect(w * 0.12, h * 0.24, w * 0.36, h * 0.52);
    ctx.beginPath();
    ctx.moveTo(w * 0.12, h * 0.24);
    ctx.lineTo(w * 0.30, h * 0.54);
    ctx.lineTo(w * 0.48, h * 0.24);
    ctx.stroke();
  });
  zeroBadge.position.set(0, 1.72, -0.15);
  complaintsBox.add(zeroBadge);
  stage8.add(complaintsBox);

  // 7 cheerful travelers staggered around the happy arrivals hall (unique outfits distinct from all 4 heroes)
  const s8Crowd = createCrowdPool(stage8, crowdRegistry, [
    { x: -2.45, z: -0.45, dir: 1, hasSuitcase: true, bagColor: '#eab308', spec: { bodyType: 'normal', color: '#0284c7', outfit: 'sweater', hairStyle: 'side_part' } },
    { x: -2.15, z: 1.05, dir: 1, hasSuitcase: true, bagColor: '#e11d48', spec: { bodyType: 'slim', color: '#0d9488', outfit: 'hoodie', hairStyle: 'bob_clip' } },
    { x: -1.75, z: -2.65, dir: 1, spec: { bodyType: 'chubby', color: '#0f766e', outfit: 'sweater', hairStyle: 'curly_crop' } },
    { x: -0.75, z: -2.75, dir: 1, spec: { bodyType: 'tall', color: '#1d4ed8', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x: 0.85, z: -2.7, dir: -1, spec: { bodyType: 'short', color: '#b45309', outfit: 'sweater', hairStyle: 'bun' } },
    { x: 1.85, z: -2.6, dir: -1, spec: { bodyType: 'normal', color: '#4338ca', outfit: 'suit_tie', hairStyle: 'side_part' } },
    { x: 2.35, z: 0.75, dir: -1, hasSuitcase: true, bagColor: '#16a34a', spec: { bodyType: 'normal', color: '#7c3aed', outfit: 'bomber', hasCap: true, capColor: '#0284c7' } },
  ]);

  function animateCrowd(list, t, emotion, armPose, walkOffsetFn = null) {
    list.forEach((c, idx) => {
      if (walkOffsetFn) {
        const { x, z } = walkOffsetFn(c, idx, t);
        c.rig.setPosition(x, 0, z);
      }
      const walking = armPose === 'walk';
      c.rig.draw({
        emotion,
        mouthState: null,
        blink: Math.floor(t * 10 + idx * 7) % 34 === 0,
        bobY: Math.sin(t * (walking ? 8.5 : 3.2) + idx) * (walking ? 4.2 : 2.0),
        armPose,
        armPhase: Math.sin(t * (walking ? 9.0 : 5.0) + idx),
        facing: c.dir,
      });
    });
  }

  return {
    update(t, activeScene, p) {
      const loc = activeScene.location;

      stage1.visible = loc === 'baggage_hall_chaos';
      stage2.visible = loc === 'ops_room_confrontation';
      stage3.visible = loc === 'night_terminal_reroute';
      stage4.visible = loc === 'skybridge_walkway';
      stage5.visible = loc === 'carousel_arrival';
      stage6.visible = loc === 'time_comparison_split';
      stage7.visible = loc === 'checkout_vs_aisle';
      stage8.visible = loc === 'finale_happy_hall';

      // Mood-driven lighting & sky background
      if (loc === 'night_terminal_reroute') {
        scene.background.set('#0f172a');
        scene.fog.color.set('#0f172a');
        keyLight.color.set('#fde68a');
        keyLight.intensity = 1.08;
      } else if (loc === 'time_comparison_split' || loc === 'checkout_vs_aisle') {
        scene.background.set('#f1f5f9');
        scene.fog.color.set('#f1f5f9');
        keyLight.color.set('#ffffff');
        keyLight.intensity = 1.38;
      } else {
        scene.background.set('#7dd3fc');
        scene.fog.color.set('#bae6fd');
        keyLight.color.set('#fff7ed');
        keyLight.intensity = 1.45;
      }

      if (stage1.visible) {
        s1Carousel.update(t);
        s1Plane.position.x = -2.2 + p * 4.8;
        animateCrowd(s1Crowd, t, 'worried', 'idle');
      }

      if (stage2.visible) {
        s2PlaneA.position.x = -3.4 + p * 3.8;
        s2PlaneB.position.x = 3.8 - p * 3.2;
      }

      if (stage3.visible) {
        floorChevrons.forEach((ch, ci) => {
          ch.visible = ((Math.floor(t * 5) - ci) % 2) === 0;
        });
        animateCrowd(s3Crowd, t, 'normal', 'gesture');
      }

      if (stage4.visible) {
        s4Plane1.position.x = -5.5 + p * 9.5;
        s4Plane2.position.x = 5.5 - p * 9.0;
        s4Tug.position.x = -2.5 + p * 5.2;
        animateCrowd(s4Crowd, t, 'happy', 'walk', (c) => ({
          x: c.x0 + p * c.vx,
          z: c.baseZ,
        }));
      }

      if (stage5.visible) {
        s5Carousel.update(t);
        s5Plane.position.x = -3.0 + p * 4.5;
        animateCrowd(s5Crowd, t, 'happy', 'gesture');
      }

      if (stage6.visible) {
        leftTrack.update(t);
        rightTrack.update(t);
      }

      if (stage7.visible) {
        animateCrowd(s7QueueCrowd, t, 'worried', 'idle');
      }

      if (stage8.visible) {
        s8Carousel.update(t);
        s8TakeoffPlane.position.set(-4.2 + p * 8.6, 1.4 + p * 3.4, -12.0);
        s8TakeoffPlane.rotation.z = 0.16;
        animateCrowd(s8Crowd, t, 'happy', 'gesture');
      }
    },

    applyCamera(camType, p, t, camera) {
      const track = WORLD_CAMERA_TRACKS[camType] || WORLD_CAMERA_TRACKS.baggage_hall_chaos;
      applySplineCameraTrack(track, p, t, camera);
      for (const c of crowdRegistry) {
        if (isObjectVisible(c.rig.mesh)) {
          c.rig.mesh.lookAt(camera.position.x, c.rig.mesh.position.y, camera.position.z);
        }
      }
    },
  };
}
