import * as THREE from '/three/three.module.js';
import { applySplineCameraTrack } from '/camera_rig.js';
import { createCharacterRig } from '/characters.js';
import { addCyl, addOutlinedBox, makeWoodTexture } from '/props.js';
import { createCrispBadge, createLushTree } from '/prefabs.js';

const WORLD_CAMERA_TRACKS = {
  // Shot 1 (0-9s): Airbase runway flyover -> center on bullet-scarred wings cleanly -> push to blueprint diagram & Minh
  hook_hangar: {
    pos: [
      [-6.8, 10.6, 15.0],
      [-0.1, 3.85, 10.6],
      [2.65, 2.45, 10.0],
      [2.9, 2.05, 10.0],
    ],
    look: [
      [0.0, 1.0, 0.2],
      [0.05, 1.05, 0.5],
      [2.75, 1.2, 3.0],
      [2.9, 1.25, 3.0],
    ],
    fov: [50, 48, 46, 46],
  },

  // Shot 2 (9-18s): Crowded workshop wide 2-shot -> whip-push onto shouting Hai & Minh cleanly behind table!
  workshop_debate: {
    pos: [
      [0.0, 2.05, 7.25],
      [-0.15, 1.88, 6.25],
      [-0.25, 1.76, 5.65],
    ],
    look: [
      [0.0, 1.22, -0.3],
      [-0.15, 1.22, -0.35],
      [-0.22, 1.22, -0.4],
    ],
    fov: [47, 45, 43],
  },

  // Shot 3 (17-23s): Night Hangar gentle orbit keeping both Tung & Minh well inside safe horizontal margins (|ndcX| <= 0.8)
  night_hangar: {
    pos: [
      [1.15, 2.65, 9.25],
      [0.0, 2.7, 9.35],
      [-1.15, 2.6, 9.25],
    ],
    look: [
      [0.0, 1.1, 0.8],
      [0.0, 1.1, 0.8],
      [0.0, 1.1, 0.8],
    ],
    fov: [48, 48, 48],
  },

  // Shot 4 (23-29s): Amber Dawn Runway lineup & armored fleet safely inside margins
  dawn_runway: {
    pos: [
      [-0.15, 2.4, 10.25],
      [0.0, 2.45, 9.95],
      [0.45, 2.95, 10.25],
    ],
    look: [
      [-0.15, 1.15, 1.8],
      [0.0, 1.15, 1.6],
      [0.2, 1.05, 0.8],
    ],
    fov: [48, 48, 48],
  },

  // Shot 5 (29-37s): Grounded Minh gestures skyward -> 3/4 Elevated Sky view showing tilted flak-scarred wings returning!
  xray_wing_returns: {
    pos: [
      [-3.1, 2.1, 8.3],
      [-1.0, 5.85, 9.9],
      [0.4, 5.65, 10.3],
    ],
    look: [
      [-3.1, 1.25, 3.25],
      [0.0, 4.15, 0.0],
      [0.6, 3.85, 0.0],
    ],
    fov: [46, 48, 48],
  },

  // Shot 6 (37-43s): 3/4 Cutaway to Ocean Horizon -> Engine-hit plane trails charcoal smoke into ocean waves!
  xray_engine_drops: {
    pos: [
      [2.1, 4.45, 10.1],
      [3.5, 3.85, 10.0],
      [4.4, 3.35, 10.1],
    ],
    look: [
      [2.8, 2.6, 0.0],
      [3.8, 1.9, 0.0],
      [4.4, 1.25, 0.0],
    ],
    fov: [48, 48, 48],
  },

  // Shot 7 (43-50s): Open wide framing holding An/Minh + bandaged warriors left & fallen red-X shields right cleanly inside margins
  battlefield_analogy: {
    pos: [
      [0.0, 2.55, 10.65],
      [0.25, 2.6, 10.6],
      [0.5, 2.65, 10.6],
    ],
    look: [
      [0.1, 1.05, 0.4],
      [0.25, 1.0, 0.3],
      [0.45, 0.95, 0.2],
    ],
    fov: [50, 50, 50],
  },

  // Shot 8 (50-54s): Elevated 3/4 view over sea horizon & clouds cleanly framing all 5 unclipped stepped V-echelon planes!
  squadron_flak: {
    pos: [
      [1.2, 8.35, 11.4],
      [0.5, 8.2, 11.4],
      [-0.3, 8.05, 11.3],
    ],
    look: [
      [0.0, 5.75, -2.5],
      [0.0, 5.75, -2.6],
      [0.0, 5.75, -2.6],
    ],
    fov: [52, 52, 52],
  },

  // Shot 9 (54-59s): Sunlit Airbase Celebration Finale -> pull sky-high over 6 planes & 11 cheering crew!
  finale_return: {
    pos: [
      [0.15, 2.85, 11.5],
      [0.0, 5.8, 12.8],
      [-4.2, 11.2, 16.5],
    ],
    look: [
      [0.15, 1.2, 2.5],
      [0.0, 1.0, 0.2],
      [0.0, 0.6, -0.6],
    ],
    fov: [49, 50, 52],
  },
};

/** Build detailed WW2 twin-engine propeller bomber with realistic dark-metal bullet craters, wing patches & riveted engine/nose steel armor */
function createBomberPlane({ withBullets = true, withArmor = false, withPatches = false } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'vehicle';

  // Fuselage nose (+X = +1.7) to tail (-1.65)
  const body = addCyl(g, 0.38, 0.24, 3.1, 14, '#cbd5e1', 0, 0.68, 0);
  body.rotation.z = -Math.PI / 2;

  const nose = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 12, 10),
    new THREE.MeshLambertMaterial({ color: '#94a3b8' })
  );
  nose.scale.set(1.2, 1, 1);
  nose.position.set(1.5, 0.68, 0);
  g.add(nose);

  // Glass cockpit canopy
  addOutlinedBox(g, 0.68, 0.28, 0.44, '#7dd3fc', 0.85, 0.98, 0, true);

  // Broad wings (z = -2.15 .. +2.15) + vertical tail fin + horizontal stabilizers
  addOutlinedBox(g, 1.1, 0.1, 4.3, '#94a3b8', 0.15, 0.72, 0);
  addOutlinedBox(g, 0.52, 0.68, 0.1, '#3f6212', -1.42, 1.04, 0);
  addOutlinedBox(g, 0.48, 0.08, 1.45, '#64748b', -1.42, 0.76, 0);

  // Twin engine nacelles + spinning 3-blade propellers
  const props = [];
  for (const ez of [-1.05, 1.05]) {
    const nac = addCyl(g, 0.2, 0.18, 0.88, 10, '#475569', 0.58, 0.72, ez);
    nac.rotation.z = -Math.PI / 2;
    const spinner = addCyl(g, 0.06, 0.14, 0.22, 8, '#334155', 1.08, 0.72, ez);
    spinner.rotation.z = -Math.PI / 2;

    const hub = new THREE.Group();
    hub.position.set(1.16, 0.72, ez);
    for (let b = 0; b < 3; b++) {
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.03, 0.58, 0.09),
        new THREE.MeshBasicMaterial({ color: '#1e293b' })
      );
      blade.rotation.x = (b * Math.PI) / 3;
      hub.add(blade);
    }
    g.add(hub);
    props.push(hub);
  }

  // Landing gear struts + rubber wheels (wheels touch y=0!)
  const gearGroup = new THREE.Group();
  for (const [wx, wz] of [[0.55, -0.78], [0.55, 0.78], [-1.3, 0]]) {
    const r = wx > 0 ? 0.2 : 0.12;
    addCyl(gearGroup, 0.04, 0.04, 0.68 - r, 6, '#334155', wx, (0.68 + r) / 2, wz);
    const tire = addCyl(gearGroup, r, r, 0.1, 12, '#0f172a', wx, r, wz);
    tire.rotation.x = Math.PI / 2;
  }
  g.add(gearGroup);

  // Realistic clustered small-caliber flak punctures (varied organic sizes 0.042..0.072m, dark soot + bright torn aluminum rim + black void)
  const bulletGroup = new THREE.Group();
  bulletGroup.visible = withBullets;
  const sootMat = new THREE.MeshBasicMaterial({ color: '#334155' });
  const rimMat = new THREE.MeshBasicMaterial({ color: '#e2e8f0' });
  const coreMat = new THREE.MeshBasicMaterial({ color: '#020617' });
  const holeSpots = [
    [0.28, 0.774, -1.62, 0.62], [0.12, 0.774, -1.78, 0.52], [0.42, 0.774, -1.44, 0.58], [-0.14, 0.774, -1.58, 0.65], [-0.04, 0.774, -1.92, 0.48], [0.19, 0.774, -1.35, 0.54],
    [0.32, 0.774, 1.54, 0.64], [0.08, 0.774, 1.84, 0.50], [-0.14, 0.774, 1.52, 0.66], [0.44, 0.774, 1.88, 0.46], [0.18, 0.774, 1.38, 0.55], [-0.05, 0.774, 1.72, 0.58],
    [-0.22, 0.774, -0.62, 0.54], [-0.12, 0.774, 0.65, 0.56], [-1.42, 1.14, 0.055, 0.52], [-1.36, 0.94, -0.055, 0.52],
  ];
  for (const [bx, by, bz, sc] of holeSpots) {
    const crater = new THREE.Group();
    const soot = new THREE.Mesh(new THREE.CylinderGeometry(0.115 * sc, 0.115 * sc, 0.012, 10), sootMat);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.082 * sc, 0.082 * sc, 0.018, 8), rimMat);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.052 * sc, 0.052 * sc, 0.025, 8), coreMat);
    crater.add(soot, rim, core);
    if (Math.abs(bx + 1.4) < 0.15 && Math.abs(bz) < 0.1) crater.rotation.x = Math.PI / 2;
    crater.position.set(bx, by, bz);
    bulletGroup.add(crater);
  }
  g.add(bulletGroup);

  // Prominent thin riveted wing repair patches ("hai cánh chi chít vết vá mỏng") — brushed warm zinc-bronze tone so patches pop unmistakably from dawn -> 0:48 -> finale!
  const patchGroup = new THREE.Group();
  patchGroup.visible = withPatches;
  for (const [px, pz, pw, pd, ang] of [
    [0.18, -1.68, 0.42, 0.36, 0.18],
    [-0.08, -1.46, 0.32, 0.3, -0.22],
    [0.24, 1.66, 0.44, 0.34, -0.15],
    [-0.1, 1.46, 0.32, 0.32, 0.2],
    [0.05, -0.72, 0.34, 0.28, 0.1],
    [0.02, 0.68, 0.34, 0.28, -0.12],
    [0.32, 1.92, 0.28, 0.24, 0.08],
  ]) {
    const pMesh = addOutlinedBox(patchGroup, pw, 0.028, pd, '#cbd5e1', px, 0.779, pz);
    addOutlinedBox(patchGroup, pw * 0.76, 0.032, pd * 0.76, '#92400e', px, 0.781, pz);
    pMesh.rotation.y = ang;
  }
  g.add(patchGroup);

  // Realistic heavy riveted gunmetal-steel armor plates bolted strictly onto NOSE, COCKPIT & TWIN ENGINES
  const armorGroup = new THREE.Group();
  armorGroup.visible = withArmor;
  addOutlinedBox(armorGroup, 0.64, 0.36, 0.56, '#475569', 1.38, 0.76, 0);
  addOutlinedBox(armorGroup, 0.58, 0.12, 0.58, '#94a3b8', 1.38, 0.94, 0); // Riveted beveled cap
  addOutlinedBox(armorGroup, 0.58, 0.32, 0.52, '#334155', 0.85, 0.78, 0);
  for (const ez of [-1.05, 1.05]) {
    addOutlinedBox(armorGroup, 0.74, 0.44, 0.46, '#475569', 0.55, 0.72, ez);
    addOutlinedBox(armorGroup, 0.66, 0.08, 0.48, '#94a3b8', 0.55, 0.95, ez);
  }
  g.add(armorGroup);

  return { group: g, props, bulletGroup, patchGroup, armorGroup, gearGroup };
}

/** Add a dense crew/crowd pool with automatic visibility & walk cycling */
function createCrowdPool(parent, specs, defaultY = 0.02) {
  return specs.map((item) => {
    const rig = createCharacterRig(parent, item.spec);
    rig.mesh.scale.setScalar(item.scale ?? 0.94);
    rig.setPosition(item.x, item.y ?? defaultY, item.z);
    rig.setVisible(false);
    return { ...item, rig };
  });
}

export function createWorld(scene, keyLight) {
  const root = new THREE.Group();
  scene.add(root);
  const woodMat = new THREE.MeshLambertMaterial({ map: makeWoodTexture('#7c5338', '#4d3221') });

  // =========================================================
  // 1. AIRBASE TARMAC & HANGAR (SHOTS 1, 3 & 6)
  // =========================================================
  const airbaseGroup = new THREE.Group();
  root.add(airbaseGroup);

  const grass = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshLambertMaterial({ color: '#4ade80' }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.02;
  airbaseGroup.add(grass);

  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(7.2, 12, 10),
      new THREE.MeshLambertMaterial({ color: i % 2 === 0 ? '#22c55e' : '#16a34a' })
    );
    hill.scale.set(1.7, 0.45, 1.25);
    hill.position.set(Math.cos(ang) * 30, -0.35, Math.sin(ang) * 30);
    airbaseGroup.add(hill);
  }

  // Concrete Runway + Front Tarmac Apron
  const tarmacMat = new THREE.MeshLambertMaterial({ color: '#334155' });
  const runway = new THREE.Mesh(new THREE.PlaneGeometry(58, 7.5), tarmacMat);
  runway.rotation.x = -Math.PI / 2;
  runway.position.set(0, 0.006, 0.2);
  airbaseGroup.add(runway);
  for (let x = -22; x <= 22; x += 3.5) {
    addOutlinedBox(airbaseGroup, 1.6, 0.012, 0.18, '#f8fafc', x, 0.012, 0.2);
  }
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(34, 6.2), new THREE.MeshLambertMaterial({ color: '#475569' }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(0, 0.005, 5.2);
  airbaseGroup.add(apron);

  // Open Background Arch Hangar Bay (set back at z=-6.2 so it never blocks overhead cameras!)
  addOutlinedBox(airbaseGroup, 11.5, 4.2, 0.35, '#64748b', 0, 2.1, -7.8);
  for (const hx of [-5.5, 5.5]) {
    addOutlinedBox(airbaseGroup, 0.45, 4.2, 5.2, '#475569', hx, 2.1, -5.2);
  }
  addOutlinedBox(airbaseGroup, 11.8, 0.4, 5.4, '#334155', 0, 4.35, -5.2);

  // Control tower & distant perimeter trees far away from foreground cameras
  addOutlinedBox(airbaseGroup, 2.4, 4.8, 2.4, '#e2e8f0', -10.5, 2.4, -7.8);
  addOutlinedBox(airbaseGroup, 2.8, 1.0, 2.8, '#38bdf8', -10.5, 5.2, -7.8, true);
  addOutlinedBox(airbaseGroup, 3.0, 0.22, 3.0, '#1e293b', -10.5, 5.8, -7.8);
  for (const [tx, tz] of [[-12.5, -4.5], [12.8, -4.5], [-13.5, 7.5], [14.2, 7.2]]) {
    const tr = createLushTree(1.0);
    tr.position.set(tx, 0, tz);
    airbaseGroup.add(tr);
  }

  // Hero Bomber (0.2, 0.02, -0.4) + 5 widely spaced fleet bombers (total 6 planes for "cả phi đội"!)
  const heroBomber = createBomberPlane({ withBullets: true, withArmor: false });
  heroBomber.group.position.set(0.2, 0.02, -0.4);
  airbaseGroup.add(heroBomber.group);

  const fleetCoords = [
    [-7.4, -4.2, 0.12],
    [7.6, -4.2, -0.14],
    [-11.8, 2.2, 0.2],
    [11.8, 2.2, -0.18],
    [13.5, -4.8, -0.1],
  ];
  const fleetPlanes = fleetCoords.map(([fx, fz, rot], idx) => {
    const pl = createBomberPlane({ withBullets: idx < 4, withArmor: false, withPatches: false });
    pl.group.position.set(fx, 0.02, fz);
    pl.group.rotation.y = rot;
    airbaseGroup.add(pl.group);
    return pl;
  });

  // Shot 1b Vector Blueprint Diagram Board cleanly positioned behind front-standing Minh (z=2.65 vs Minh z=3.35)
  const diagramBoard = new THREE.Group();
  diagramBoard.position.set(2.25, 0.02, 2.65);
  addOutlinedBox(diagramBoard, 1.56, 2.0, 0.12, '#0f172a', 0, 1.15, 0);
  const blueprintBadge = createCrispBadge(1.42, 1.72, '#0c4a6e', '#38bdf8', [], (ctx, w, h) => {
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.roundRect(w * 0.44, h * 0.18, w * 0.12, h * 0.62, 36);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(w * 0.12, h * 0.36, w * 0.76, h * 0.14, 24);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(w * 0.32, h * 0.7, w * 0.36, h * 0.08, 14);
    ctx.fill();
    ctx.stroke();

    // Realistic dark bullet craters with crisp amber/crimson marker outlines ONLY on wings & tail
    for (const [bx, by] of [
      [0.2, 0.42], [0.27, 0.45], [0.34, 0.4], [0.66, 0.41], [0.74, 0.46], [0.81, 0.42],
      [0.39, 0.74], [0.61, 0.74],
    ]) {
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(w * bx, h * by, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Glowing cyan/green armor shield pads on CLEAN NOSE & ENGINES
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#ecfdf5';
    ctx.lineWidth = 8;
    for (const [ax, ay, aw, ah] of [
      [0.43, 0.18, 0.14, 0.13],
      [0.36, 0.32, 0.09, 0.13],
      [0.55, 0.32, 0.09, 0.13],
    ]) {
      ctx.beginPath();
      ctx.roundRect(w * ax, h * ay, w * aw, h * ah, 12);
      ctx.fill();
      ctx.stroke();
    }
  });
  blueprintBadge.position.set(0, 1.18, 0.08);
  diagramBoard.add(blueprintBadge);
  airbaseGroup.add(diagramBoard);

  // Night Hangar amber spot lamps & spark dots positioned visibly on armor engine mounts
  const nightSparksGroup = new THREE.Group();
  const sparkDots = [];
  for (const [sx, sy, sz] of [[1.65, 1.1, -0.4], [0.8, 1.15, 0.65], [0.8, 1.15, -1.45]]) {
    const sp = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#fde047' })
    );
    sp.position.set(sx, sy, sz);
    nightSparksGroup.add(sp);
    sparkDots.push(sp);
  }
  airbaseGroup.add(nightSparksGroup);

  // Airbase Background Mechanics / Celebration Crowd Pool (6 extra crew members!)
  const airbaseCrowd = createCrowdPool(
    airbaseGroup,
    [
      { x: -3.2, z: 0.4, dir: 1, spec: { bodyType: 'normal', color: '#475569', outfit: 'apron', hasCap: true, capColor: '#1e293b' } },
      { x: 2.2, z: 1.5, dir: -1, spec: { bodyType: 'tall', color: '#64748b', outfit: 'uniform', hasBackwardCap: true, capColor: '#dc2626' } },
      { x: -1.6, z: -2.7, dir: 1, spec: { bodyType: 'slim', color: '#0ea5e9', outfit: 'hoodie', hairStyle: 'spiky', hairColor: '#0f172a' } },
      { x: 1.7, z: -2.6, dir: -1, spec: { bodyType: 'chubby', color: '#ca8a04', outfit: 'apron', hasCap: true, capColor: '#3f6212' } },
      { x: -4.8, z: -2.5, dir: 1, spec: { bodyType: 'short', color: '#0f766e', outfit: 'sweater', hairStyle: 'bob_clip', hairColor: '#3f2e21' } },
      { x: 3.1, z: -2.2, dir: -1, spec: { bodyType: 'normal', color: '#ea580c', outfit: 'safety_vest', hasHardHat: true, capColor: '#facc15' } },
    ],
    0.02
  );

  // =========================================================
  // 2. CROWDED DRAFTING WORKSHOP (SHOT 2)
  // =========================================================
  const workshopGroup = new THREE.Group();
  root.add(workshopGroup);

  const wFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), woodMat);
  wFloor.rotation.x = -Math.PI / 2;
  workshopGroup.add(wFloor);
  addOutlinedBox(workshopGroup, 16, 8, 0.3, '#f5f0e1', 0, 4, -3.5);
  addOutlinedBox(workshopGroup, 16, 1.35, 0.34, '#334155', 0, 0.68, -3.48);
  addOutlinedBox(workshopGroup, 3.6, 2.2, 0.1, '#bae6fd', 0, 2.75, -3.32, true);
  addOutlinedBox(workshopGroup, 0.12, 2.2, 0.16, '#475569', 0, 2.75, -3.3);
  // Drafting table placed cleanly forward at z=+0.25 with qaKind='furniture' so Hai & Minh stand safely behind at z=-0.82!
  const deskGroup = new THREE.Group();
  deskGroup.userData.qaKind = 'furniture';
  addOutlinedBox(deskGroup, 2.0, 0.85, 0.95, '#78350f', 0, 0.425, 0.25);
  addOutlinedBox(deskGroup, 2.15, 0.1, 1.05, '#fde68a', 0, 0.88, 0.25);
  workshopGroup.add(deskGroup);
  // Tabletop miniature plane model + bullet craters (tag as tabletop prop)
  const miniBomber = createBomberPlane({ withBullets: true, withArmor: false });
  miniBomber.group.userData.qaKind = 'prop';
  miniBomber.group.scale.setScalar(0.28);
  miniBomber.group.position.set(0, 0.94, 0.25);
  workshopGroup.add(miniBomber.group);

  // 6 whispering background mechanics behind drafting table ("Cả xưởng máy bay náo loạn")
  const workshopCrowd = createCrowdPool(
    workshopGroup,
    [
      { x: -1.75, z: -1.85, dir: 1, spec: { bodyType: 'normal', color: '#475569', outfit: 'apron', hasCap: true, capColor: '#b91c1c' } },
      { x: -0.95, z: -2.25, dir: 1, spec: { bodyType: 'tall', color: '#0369a1', outfit: 'uniform', hairStyle: 'side_part', hairColor: '#0f172a' } },
      { x: -0.15, z: -1.8, dir: 1, spec: { bodyType: 'short', color: '#d97706', outfit: 'sweater', hairStyle: 'spiky', hairColor: '#1e293b' } },
      { x: 0.72, z: -2.2, dir: -1, spec: { bodyType: 'chubby', color: '#3f6212', outfit: 'uniform', hasGlasses: true, hairStyle: 'bald_tufts', hairColor: '#cbd5e1' } },
      { x: 1.55, z: -1.82, dir: -1, spec: { bodyType: 'slim', color: '#64748b', outfit: 'apron', hasBackwardCap: true, capColor: '#0284c7' } },
      { x: 2.25, z: -2.15, dir: -1, spec: { bodyType: 'normal', color: '#78350f', outfit: 'bomber', hasAviatorGoggles: true } },
    ],
    0.0
  );

  // =========================================================
  // 3. SPLIT X-RAY SKY & OCEAN CUTAWAY (SHOT 4)
  // =========================================================
  const xraySkyGroup = new THREE.Group();
  root.add(xraySkyGroup);

  const seaPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 16),
    new THREE.MeshLambertMaterial({ color: '#0369a1' })
  );
  seaPlane.rotation.x = -Math.PI / 2;
  seaPlane.position.set(4.5, 0.0, 0.0);
  xraySkyGroup.add(seaPlane);

  // Ocean splash foam rings & destination airfield runway wrapped cleanly inside landGroup
  const landGroup = new THREE.Group();
  const landRunway = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 16),
    new THREE.MeshLambertMaterial({ color: '#4ade80' })
  );
  landRunway.rotation.x = -Math.PI / 2;
  landRunway.position.set(1.5, 0.01, 0.0);
  landGroup.add(landRunway);
  addOutlinedBox(landGroup, 14, 0.04, 3.2, '#334155', 2.0, 0.02, 0.0);
  xraySkyGroup.add(landGroup);

  const splashRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.65, 0.08, 8, 20),
    new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.9 })
  );
  splashRing.rotation.x = Math.PI / 2;
  splashRing.position.set(5.4, 0.06, 0.0);
  xraySkyGroup.add(splashRing);

  // Crisp dark flak smoke & amber-white burst puffs (not giant flat orange stickers!)
  const wingFlakBursts = Array.from({ length: 4 }, () => {
    const fg = new THREE.Group();
    const smoke = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#334155', transparent: true, opacity: 0.85 })
    );
    const flash = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.095, 0),
      new THREE.MeshBasicMaterial({ color: '#fde047' })
    );
    fg.add(smoke, flash);
    xraySkyGroup.add(fg);
    return fg;
  });

  const skyClouds = [];
  for (const [cx, cy, cz] of [[-2.5, 5.8, -3.5], [0.8, 5.2, -3.2], [4.2, 4.9, -3.4]]) {
    for (const ox of [-0.65, 0, 0.65]) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(ox === 0 ? 0.72 : 0.5, 10, 10),
        new THREE.MeshBasicMaterial({ color: '#ffffff' })
      );
      puff.position.set(cx + ox, cy, cz);
      xraySkyGroup.add(puff);
      skyClouds.push(puff);
    }
  }

  const wingHitPlane = createBomberPlane({ withBullets: true, withArmor: false });
  wingHitPlane.gearGroup.visible = false;
  wingHitPlane.group.scale.setScalar(0.75);
  xraySkyGroup.add(wingHitPlane.group);

  const engineHitPlane = createBomberPlane({ withBullets: false, withArmor: false });
  engineHitPlane.gearGroup.visible = false;
  engineHitPlane.group.scale.setScalar(0.75);
  // Prominent engine fire cone + dark scorched nacelle ring facing 3/4 camera
  const engineScorch = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#1e293b' })
  );
  engineScorch.position.set(0.68, 0.72, 1.02);
  const engineFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.75, 8),
    new THREE.MeshBasicMaterial({ color: '#f97316' })
  );
  engineFlame.rotation.z = Math.PI / 2;
  engineFlame.position.set(0.32, 0.74, 1.02);
  const cockpitSpark = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.18, 0),
    new THREE.MeshBasicMaterial({ color: '#fde047' })
  );
  cockpitSpark.position.set(0.85, 0.85, 0.85);
  engineHitPlane.group.add(engineScorch, engineFlame, cockpitSpark);
  xraySkyGroup.add(engineHitPlane.group);

  // Continuous expanding dark charcoal smoke plume directly anchored from burning engine
  const smokeTrail = Array.from({ length: 10 }, (_, idx) => {
    const s = new THREE.Mesh(
      new THREE.SphereGeometry(0.18 + idx * 0.025, 10, 8),
      new THREE.MeshBasicMaterial({ color: idx % 2 === 0 ? '#334155' : '#475569', transparent: true, opacity: 0.88 })
    );
    xraySkyGroup.add(s);
    return s;
  });

  // =========================================================
  // 4. BATTLEFIELD ANALOGY MEADOW (SHOT 5: BANDAGES VS SHIELDS)
  // =========================================================
  const analogyGroup = new THREE.Group();
  root.add(analogyGroup);

  const meadowFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.MeshLambertMaterial({ color: '#4ade80' })
  );
  meadowFloor.rotation.x = -Math.PI / 2;
  meadowFloor.position.y = -0.02;
  analogyGroup.add(meadowFloor);

  // Place trees ONLY on far outer flanks (never sprouting directly behind Minh's head!)
  for (const [tx, tz] of [[-6.2, -5.8], [6.4, -5.8]]) {
    const tTree = createLushTree(1.0);
    tTree.position.set(tx, 0, tz);
    analogyGroup.add(tTree);
  }

  // Left/Center: 5 surviving bandaged soldiers neatly spaced | Right open meadow: 4 fallen crimson-X shields (ZERO overlap!)
  const analogyCrowd = createCrowdPool(
    analogyGroup,
    [
      { x: -1.95, z: -0.25, dir: 1, spec: { bodyType: 'tall', color: '#475569', outfit: 'bomber', hasCap: true, capColor: '#334155' } },
      { x: -1.25, z: 0.35, dir: 1, spec: { bodyType: 'normal', color: '#64748b', outfit: 'uniform', hairStyle: 'spiky', hairColor: '#1e293b' } },
      { x: -0.45, z: -0.35, dir: 1, spec: { bodyType: 'chubby', color: '#0f766e', outfit: 'sweater', hasBackwardCap: true, capColor: '#b91c1c' } },
      { x: 0.25, z: 0.3, dir: -1, spec: { bodyType: 'slim', color: '#3f6212', outfit: 'uniform', hasAviatorGoggles: true } },
      { x: 0.65, z: -0.45, dir: -1, spec: { bodyType: 'short', color: '#0369a1', outfit: 'hoodie', hairStyle: 'bob_clip', hairColor: '#3f2e21' } },
    ],
    0.0
  );

  // Compact white-red sleeve bandage wraps cleanly tucked at lower chest/arm level (y=0.45, zero face blocking!)
  for (const w of analogyCrowd) {
    const band = addOutlinedBox(w.rig.mesh, 0.16, 0.14, 0.04, '#ffffff', 0.24, 0.45, 0.03, true);
    addOutlinedBox(band, 0.05, 0.09, 0.05, '#ef4444', 0, 0, 0.01, true);
  }

  // Right clearing (x = +1.3..+2.45): 4 Fallen Metal Shields with Crimson X resting peacefully on open green lawn
  for (const [sx, sz, rot] of [[1.35, 0.65, -0.18], [1.9, 0.05, 0.2], [2.35, 0.72, -0.12], [2.45, -0.45, 0.1]]) {
    const shieldBadge = createCrispBadge(0.66, 0.84, '#94a3b8', '#475569', [], (ctx, bw, bh) => {
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 44;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(bw * 0.26, bh * 0.26);
      ctx.lineTo(bw * 0.74, bh * 0.74);
      ctx.moveTo(bw * 0.74, bh * 0.26);
      ctx.lineTo(bw * 0.26, bh * 0.74);
      ctx.stroke();
    });
    shieldBadge.rotation.x = -0.78;
    shieldBadge.rotation.z = rot;
    shieldBadge.position.set(sx, 0.28, sz);
    analogyGroup.add(shieldBadge);
  }

  // =========================================================
  // 5. SKY SQUADRON V-FORMATION & SPARKING FLAK (SHOT 8)
  // =========================================================
  const squadronGroup = new THREE.Group();
  root.add(squadronGroup);

  // Rich sunlit ocean & distant green coast below squadron + layered drifting clouds (no featureless void!)
  const sqOcean = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 90),
    new THREE.MeshLambertMaterial({ color: '#0284c7' })
  );
  sqOcean.rotation.x = -Math.PI / 2;
  sqOcean.position.set(0, -1.5, -18);
  squadronGroup.add(sqOcean);
  const sqCoast = new THREE.Mesh(
    new THREE.PlaneGeometry(55, 24),
    new THREE.MeshLambertMaterial({ color: '#22c55e' })
  );
  sqCoast.rotation.x = -Math.PI / 2;
  sqCoast.position.set(-14, -1.42, -26);
  squadronGroup.add(sqCoast);

  const sqClouds = [];
  for (const [cx, cy, cz] of [[-5.5, 4.4, -10], [4.8, 4.8, -11], [0.0, 3.8, -14], [-3.2, 8.2, -13], [3.6, 8.4, -12]]) {
    const cg = new THREE.Group();
    cg.position.set(cx, cy, cz);
    for (const ox of [-0.75, 0, 0.75]) {
      const pf = new THREE.Mesh(
        new THREE.SphereGeometry(ox === 0 ? 0.85 : 0.58, 10, 10),
        new THREE.MeshBasicMaterial({ color: '#ffffff' })
      );
      pf.position.x = ox;
      cg.add(pf);
    }
    squadronGroup.add(cg);
    sqClouds.push({ cg, x0: cx });
  }

  // 5 clearly separated stepped-V bombers (zero mashed center silhouettes, zero cropped edge wingmen!)
  const skySquadronOffsets = [
    [0.0, 5.45, 0.4],
    [-1.85, 6.65, -3.2],
    [1.95, 6.25, -2.8],
    [-1.4, 7.8, -7.2],
    [1.65, 7.6, -6.8],
  ];
  const skySquadron = skySquadronOffsets.map(([sx, sy, sz]) => {
    const sp = createBomberPlane({ withBullets: true, withArmor: true, withPatches: true });
    sp.gearGroup.visible = false;
    sp.group.scale.setScalar(0.68);
    sp.group.position.set(sx, sy, sz);
    squadronGroup.add(sp.group);
    return { base: [sx, sy, sz], plane: sp };
  });

  // Dynamic charcoal flak clouds with orange starburst flash cores bouncing safely off armored engines
  const ricochetSparks = Array.from({ length: 6 }, () => {
    const fg = new THREE.Group();
    const smoke = new THREE.Mesh(
      new THREE.SphereGeometry(0.16, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#334155', transparent: true, opacity: 0.85 })
    );
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
      new THREE.MeshBasicMaterial({ color: '#fb923c' })
    );
    fg.add(smoke, core);
    squadronGroup.add(fg);
    return fg;
  });

  return {
    update(t, activeScene, p) {
      const loc = activeScene.location;
      const showAirbase =
        loc === 'hook_hangar' ||
        loc === 'night_hangar' ||
        loc === 'dawn_runway' ||
        (loc === 'xray_wing_returns' && p < 0.25) ||
        loc === 'finale_return';
      const showWorkshop = loc === 'workshop_debate';
      const showXrayWing = loc === 'xray_wing_returns' && p >= 0.2;
      const showXrayEngine = loc === 'xray_engine_drops';
      const showXraySky = showXrayWing || showXrayEngine;
      const showAnalogy = loc === 'battlefield_analogy';
      const showSquadron = loc === 'squadron_flak';

      airbaseGroup.visible = showAirbase;
      workshopGroup.visible = showWorkshop;
      xraySkyGroup.visible = showXraySky;
      analogyGroup.visible = showAnalogy;
      squadronGroup.visible = showSquadron;

      // Spin propellers on ground idle planes cleanly
      const allPlanes = [heroBomber, ...fleetPlanes];
      allPlanes.forEach((pl, pi) => {
        pl.props.forEach((pr) => (pr.rotation.x = t * 5.0 + pi));
      });

      // Mood-driven lighting across timeline eras
      if (loc === 'workshop_debate') {
        scene.background.set('#334155');
        scene.fog.color.set('#334155');
        keyLight.intensity = 1.35;
      } else if (loc === 'night_hangar') {
        scene.background.set('#0f172a');
        scene.fog.color.set('#0f172a');
        keyLight.intensity = 0.95;
      } else if (loc === 'dawn_runway') {
        scene.background.set('#fdba74');
        scene.fog.color.set('#fdba74');
        keyLight.intensity = 1.45;
      } else {
        scene.background.set('#38bdf8');
        scene.fog.color.set('#7dd3fc');
        keyLight.intensity = 1.52;
      }

      // Strict chronological continuity:
      // Shot 1: Returning bomber has ONLY wing bullet craters (ZERO armor yet! Blueprint board shows planned armor!)
      // Shot 3: Night hangar installs gunmetal nose/engine armor + thin aluminum wing patches for the VERY FIRST TIME!
      // Shots 4, 8, 9: Keep BOTH gunmetal engine/nose armor AND wing craters + thin aluminum patches!
      if (loc === 'hook_hangar') {
        heroBomber.bulletGroup.visible = true;
        heroBomber.patchGroup.visible = false;
        heroBomber.armorGroup.visible = false;
        heroBomber.armorGroup.position.y = 0;
        fleetPlanes.forEach((fp, i) => {
          fp.bulletGroup.visible = i < 4;
          fp.patchGroup.visible = false;
          fp.armorGroup.visible = false;
        });
        diagramBoard.visible = p >= 0.56;
        nightSparksGroup.visible = false;
      } else if (loc === 'night_hangar') {
        heroBomber.bulletGroup.visible = true;
        heroBomber.patchGroup.visible = p >= 0.35;
        heroBomber.armorGroup.visible = p >= 0.12;
        heroBomber.armorGroup.position.y = p < 0.72 ? Math.max(0, (0.72 - p) * 1.4) : 0;
        fleetPlanes.forEach((fp, i) => {
          fp.bulletGroup.visible = i < 4;
          fp.patchGroup.visible = p >= 0.45;
          fp.armorGroup.visible = p >= 0.25;
        });
        diagramBoard.visible = false;
        nightSparksGroup.visible = true;
        sparkDots.forEach((sd, i) => (sd.visible = Math.sin(t * 24 + i * 2) > 0));
      } else if (loc === 'dawn_runway' || loc === 'finale_return') {
        heroBomber.bulletGroup.visible = true;
        heroBomber.patchGroup.visible = true;
        heroBomber.armorGroup.visible = true;
        heroBomber.armorGroup.position.y = 0;
        fleetPlanes.forEach((fp) => {
          fp.bulletGroup.visible = true;
          fp.patchGroup.visible = true;
          fp.armorGroup.visible = true;
        });
        diagramBoard.visible = false;
        nightSparksGroup.visible = false;
      } else {
        heroBomber.bulletGroup.visible = true;
        heroBomber.patchGroup.visible = false;
        heroBomber.armorGroup.visible = false;
        heroBomber.armorGroup.position.y = 0;
        diagramBoard.visible = false;
        nightSparksGroup.visible = false;
      }

      // Airbase Crew Visibility (Crowd Parity!)
      if (showAirbase) {
        airbaseCrowd.forEach((c, idx) => {
          c.rig.setVisible(true);
          c.rig.draw({
            emotion: loc === 'finale_return' ? 'happy' : 'normal',
            mouthState: null,
            blink: Math.floor(t * 10 + idx * 5) % 32 === 0,
            bobY: Math.sin(t * 4.5 + idx) * 2.2,
            armPose: loc === 'finale_return' ? 'gesture' : idx % 2 === 0 ? 'gesture' : 'idle',
            armPhase: Math.sin(t * 6 + idx),
            facing: c.dir,
          });
        });
      }

      // Workshop Background Crowd (Shot 2)
      if (showWorkshop) {
        workshopCrowd.forEach((c, idx) => {
          c.rig.setVisible(true);
          c.rig.draw({
            emotion: 'worried',
            mouthState: null,
            blink: Math.floor(t * 10 + idx * 7) % 34 === 0,
            bobY: Math.sin(t * 5 + idx) * 2.5,
            armPose: idx % 2 === 0 ? 'gesture' : 'shock_up',
            armPhase: Math.sin(t * 8 + idx),
            facing: c.dir,
          });
        });
      }

      // Shot 5 & Shot 6 X-Ray Sky Split Animation (tilted 3/4 toward camera so realistic dark bullet holes & engine strike pop!)
      if (showXraySky) {
        wingHitPlane.group.visible = showXrayWing;
        engineHitPlane.group.visible = showXrayEngine;
        landGroup.visible = showXrayWing;
        seaPlane.visible = showXrayEngine;
        splashRing.visible = false;
        smokeTrail.forEach((sm) => (sm.visible = false));
        wingFlakBursts.forEach((f) => (f.visible = false));

        if (showXrayWing) {
          const flyP = Math.max(0, (p - 0.2) / 0.8);
          const wx = -2.2 + Math.min(1, flyP) * 4.8;
          const wy = 4.6 - Math.max(0, flyP - 0.45) * 1.9;
          wingHitPlane.group.position.set(wx, wy, 0);
          // Bank top wing face slightly toward camera (+0.48 rad) so red wing bullet holes shine clearly!
          wingHitPlane.group.rotation.set(0.48 + Math.sin(t * 7) * 0.1, 0, -Math.max(0, flyP - 0.45) * 0.16);
          wingHitPlane.props.forEach((pr) => (pr.rotation.x = t * 14));
          wingFlakBursts.forEach((fb, fi) => {
            fb.visible = ((Math.floor(t * 6) + fi) % 2) === 0;
            fb.position.set(wx - 0.15 + (fi % 2) * 0.42, wy + 0.38, fi < 2 ? 1.15 : -1.05);
          });
        }

        if (showXrayEngine) {
          const fallP = Math.min(1, p);
          const ex = 1.8 + fallP * 3.8;
          const ey = Math.max(-0.15, 3.8 - fallP * fallP * 4.1);
          engineHitPlane.group.position.set(ex, ey, 0);
          engineHitPlane.group.rotation.set(0.35, 0, -fallP * 0.65);
          engineHitPlane.props.forEach((pr) => (pr.rotation.x = t * 4));
          splashRing.visible = ey <= 0.45;
          splashRing.scale.setScalar(0.6 + fallP * 1.4);
          // Continuous dark smoke plume anchored right at burning engine nacelle (x=ex+0.3, y=ey+0.55)
          smokeTrail.forEach((sm, idx) => {
            const delay = idx * 0.045;
            const sp = Math.max(0, fallP - delay);
            sm.visible = sp > 0.02 && sp < 0.98;
            const sx = 1.8 + sp * 3.8 + 0.25;
            const sy = Math.max(0.2, 3.8 - sp * sp * 4.1 + 0.52);
            sm.position.set(sx - idx * 0.1, sy + idx * 0.08, 0.45);
          });
        }
      }

      // Shot 7 Battlefield Warriors Crowd (Bandaged Arms left vs Fallen Red-X Shields right)
      if (showAnalogy) {
        analogyCrowd.forEach((c, idx) => {
          c.rig.setVisible(true);
          c.rig.draw({
            emotion: 'normal',
            mouthState: null,
            blink: Math.floor(t * 10 + idx * 9) % 30 === 0,
            bobY: Math.sin(t * 3.5 + idx) * 2.0,
            armPose: 'gesture',
            armPhase: Math.sin(t * 5 + idx),
            facing: c.dir,
          });
        });
      }

      // Shot 8 Sky Squadron + Clouds Drift + Charcoal/Orange Flak Deflections off Armored Engine Shields
      if (showSquadron) {
        sqClouds.forEach((cl, ci) => {
          cl.cg.position.x = ((cl.x0 - t * (1.2 + (ci % 2) * 0.4) + 12) % 24) - 12;
        });
        skySquadron.forEach((item, idx) => {
          const [bx, by, bz] = item.base;
          item.plane.group.position.set(bx, by + Math.sin(t * 3 + idx) * 0.14, bz);
          item.plane.group.rotation.x = 0.42;
          item.plane.props.forEach((pr) => (pr.rotation.x = t * 18 + idx));
        });
        ricochetSparks.forEach((sp, i) => {
          const cycle = (t * 2.4 + i * 0.22) % 1;
          sp.position.set(0.65 + cycle * 1.4, 5.75 + (cycle < 0.35 ? -0.35 * (0.35 - cycle) : (cycle - 0.35) * 1.5), 0.4 + ((i % 3) - 1) * 0.72);
        });
      }
    },

    applyCamera(camType, p, t, camera) {
      const track = WORLD_CAMERA_TRACKS[camType] || WORLD_CAMERA_TRACKS.finale_return;
      applySplineCameraTrack(track, p, t, camera);
    },
  };
}
