import * as THREE from '/three/three.module.js';
import { applySplineCameraTrack } from '/camera_rig.js';
import { createCharacterRig } from '/characters.js';
import { addCyl, addOutlinedBox, makeAsphaltTexture, makeBrickTexture, makeSidewalkTexture, makeWoodTexture } from '/props.js';
import {
  createCrispBadge,
  createDetailedBuilding,
  createLushTree,
  createStreetLamp,
  createStyledCar,
  createTrafficLightPole,
} from '/prefabs.js';

const WORLD_CAMERA_TRACKS = {
  // Shot 1 (0-9.5s): High aerial town flyover -> swoop onto demolition crane -> frame BOTH -50% gauge & An cleanly on SW sidewalk
  hook_flyover_to_gauge: {
    pos: [
      [-8.5, 12.2, 16.5],
      [-2.8, 3.8, 7.6],
      [-2.3, 2.05, 7.2],
      [-3.8, 2.1, 9.3],
    ],
    look: [
      [0.0, 1.0, 0.0],
      [-0.4, 1.4, 0.4],
      [-1.5, 1.35, 1.8],
      [-3.75, 1.25, 3.2],
    ],
    fov: [50, 45, 43, 45],
  },

  // Shot 2 (9.5-16.5s): Unobstructed low chase beside Bác Hùng -> swoop high over all 4 bidirectional jammed lanes!
  gridlock_fourway_crane: {
    pos: [
      [-4.85, 2.1, 6.7],
      [-2.5, 4.4, 8.2],
      [4.6, 8.6, 10.6],
    ],
    look: [
      [-2.4, 1.1, 2.1],
      [0.0, 0.8, 0.0],
      [0.0, 0.45, 0.0],
    ],
    fov: [45, 48, 50],
  },

  // Shot 3 (16.5-23s): Clean Town Hall 2-shot (both Mayor & An) -> whip push tight onto slamming Mayor & miniature crash
  mayor_slam_push: {
    pos: [
      [0.0, 1.92, 6.65],
      [-0.25, 1.78, 5.45],
      [-0.78, 1.65, 4.2],
    ],
    look: [
      [0.0, 1.18, -0.1],
      [-0.25, 1.2, -0.05],
      [-0.55, 1.25, -0.05],
    ],
    fov: [46, 43, 38],
  },

  // Shot 4 (23-37.5s): Unbroken 3-beat continuous flow centered on intersection -> walkers + cars on bare asphalt -> sky high
  continuous_removal_and_flow: {
    pos: [
      [-3.6, 2.3, 6.7],
      [-2.8, 4.2, 7.9],
      [-4.3, 3.9, 8.7],
      [2.4, 5.0, 8.3],
      [4.2, 7.8, 9.0],
    ],
    look: [
      [-0.5, 1.5, 0.5],
      [0.0, 0.75, 0.0],
      [0.0, 0.75, 0.0],
      [0.0, 0.65, 0.0],
      [0.0, 0.5, 0.0],
    ],
    fov: [45, 46, 47, 46, 50],
  },

  // Shot 5 (37.5-53.5s): An -> Zone A elevated angle (floor tunnel-vision beam, ZERO blocking slab!) -> Zone B vector eyes + arc
  xray_dual_mechanism: {
    pos: [
      [-3.15, 2.0, 6.75],
      [-5.0, 2.8, 6.7],
      [-5.0, 2.75, 6.75],
      [4.4, 2.55, 6.65],
      [5.2, 2.35, 6.55],
    ],
    look: [
      [-3.15, 1.25, 3.15],
      [-4.85, 0.95, 0.35],
      [-4.85, 0.95, 0.35],
      [5.2, 1.15, 0.4],
      [5.2, 1.25, 0.4],
    ],
    fov: [44, 45, 45, 45, 45],
  },

  // Shot 6 (53.5-65s): Open colonnade hallway walk-past -> pull back over intersection -> grand aerial finale!
  hallway_out_to_sky: {
    pos: [
      [6.0, 2.05, 8.95],
      [6.0, 2.15, 8.55],
      [0.0, 4.6, 10.6],
      [4.6, 11.4, 15.6],
    ],
    look: [
      [6.0, 1.2, 4.6],
      [6.0, 1.25, 4.5],
      [0.0, 1.0, 1.2],
      [0.0, 0.75, 0.0],
    ],
    fov: [46, 45, 47, 51],
  },
};

export function createNakedStreetWorld(scene, keyLight) {
  const root = new THREE.Group();
  scene.add(root);

  const sidewalkMat = new THREE.MeshLambertMaterial({ map: makeSidewalkTexture() });
  const woodMat = new THREE.MeshLambertMaterial({ map: makeWoodTexture('#7c5338', '#4d3221') });

  // Clean 1-divider asphalt textures (so road arms have ONLY one single centered yellow dashed line!)
  function makeCleanRoadArmMat(isNS) {
    const rc = document.createElement('canvas');
    rc.width = 256;
    rc.height = 256;
    const rCtx = rc.getContext('2d');
    rCtx.fillStyle = '#2d3748';
    rCtx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 360; i++) {
      rCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
      rCtx.fillRect((i * 53) % 256, (i * 97) % 256, 3, 3);
    }
    rCtx.fillStyle = '#facc15';
    if (isNS) {
      // Single centered vertical dashed yellow line (x=124..132)
      rCtx.fillRect(124, 24, 8, 86);
      rCtx.fillRect(124, 152, 8, 86);
    } else {
      // Single centered horizontal dashed yellow line (y=124..132)
      rCtx.fillRect(24, 124, 86, 8);
      rCtx.fillRect(152, 124, 86, 8);
    }
    const rTex = new THREE.CanvasTexture(rc);
    rTex.wrapS = rTex.wrapT = THREE.RepeatWrapping;
    rTex.repeat.set(isNS ? 1 : 6, isNS ? 6 : 1);
    rTex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshLambertMaterial({ map: rTex });
  }
  const ewRoadMat = makeCleanRoadArmMat(false);
  const nsRoadMat = makeCleanRoadArmMat(true);
  void makeAsphaltTexture;
  void makeBrickTexture;

  // Pure asphalt texture without yellow lines for center intersection junction
  const centerCanvas = document.createElement('canvas');
  centerCanvas.width = 256;
  centerCanvas.height = 256;
  const cCtx = centerCanvas.getContext('2d');
  cCtx.fillStyle = '#2d3748';
  cCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.08)';
    cCtx.fillRect((i * 53) % 256, (i * 97) % 256, 3, 3);
  }
  const centerTex = new THREE.CanvasTexture(centerCanvas);
  centerTex.wrapS = centerTex.wrapT = THREE.RepeatWrapping;
  centerTex.repeat.set(3, 3);
  centerTex.colorSpace = THREE.SRGBColorSpace;
  const bareAsphaltMat = new THREE.MeshLambertMaterial({ map: centerTex });

  // =========================================================
  // 1. SUNLIT TOWN WORLD + CLEAN ASPHALT INTERSECTION
  // =========================================================
  const townGroup = new THREE.Group();
  root.add(townGroup);

  const grass = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshLambertMaterial({ color: '#4ade80' }));
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.02;
  townGroup.add(grass);

  // Rolling lush distant hills + sky clouds
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const hill = new THREE.Mesh(
      new THREE.SphereGeometry(7.2, 14, 10),
      new THREE.MeshLambertMaterial({ color: i % 2 === 0 ? '#22c55e' : '#16a34a' })
    );
    hill.scale.set(1.6, 0.48, 1.25);
    hill.position.set(Math.cos(ang) * 28, -0.3, Math.sin(ang) * 28);
    townGroup.add(hill);
  }

  for (const [cx, cy, cz] of [[-9, 10.5, -18], [5, 11.5, -20], [0, 9.5, -15], [12, 10.0, -14]]) {
    for (const ox of [-0.95, 0, 0.95]) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(ox === 0 ? 1.05 : 0.72, 10, 10),
        new THREE.MeshBasicMaterial({ color: '#ffffff' })
      );
      puff.position.set(cx + ox, cy, cz);
      townGroup.add(puff);
    }
  }

  // Asphalt Crossroad Arms (strictly width = 5.4, i.e. -2.7..+2.7; center square is PURE dark asphalt!)
  const roadCenter = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), bareAsphaltMat);
  roadCenter.rotation.x = -Math.PI / 2;
  roadCenter.position.y = 0.008;
  townGroup.add(roadCenter);

  // 4 outer asphalt arms extending cleanly away from the center square (|x| > 2.75 or |z| > 2.75)
  for (const dir of [-1, 1]) {
    const ewArm = new THREE.Mesh(new THREE.PlaneGeometry(24, 5.4), ewRoadMat);
    ewArm.rotation.x = -Math.PI / 2;
    ewArm.position.set(dir * 14.7, 0.006, 0);
    townGroup.add(ewArm);

    const nsArm = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 24), nsRoadMat);
    nsArm.rotation.x = -Math.PI / 2;
    nsArm.position.set(0, 0.006, dir * 14.7);
    townGroup.add(nsArm);
  }

  // White Zebra Crosswalk Stripes & Stop Bars (shown BEFORE demolition; 100% GONE after -> bare asphalt!)
  const markingsGroup = new THREE.Group();
  for (const dir of [-1, 1]) {
    // Stop bar
    addOutlinedBox(markingsGroup, 0.14, 0.015, 5.0, '#f8fafc', dir * 4.35, 0.016, 0);
    addOutlinedBox(markingsGroup, 5.0, 0.015, 0.14, '#f8fafc', 0, 0.016, dir * 4.35);
    for (let s = -2.0; s <= 2.0; s += 0.8) {
      addOutlinedBox(markingsGroup, 1.15, 0.014, 0.34, '#f8fafc', dir * 3.45, 0.015, s);
      addOutlinedBox(markingsGroup, 0.34, 0.014, 1.15, '#f8fafc', s, 0.015, dir * 3.45);
    }
  }
  townGroup.add(markingsGroup);

  // Raised Beveled Corner Sidewalks + Houses + Safe Perimeter Trees/Lamps (ZERO obstacles in south foreground z=3.2..9.5!)
  const cornerSpecs = [
    { px: -8.6, pz: -8.6, bx: -9.2, bz: -9.2, tx: -6.4, tz: -6.5, lx: -3.05, lz: -6.4, lr: 0, wall: '#fef3c7', roof: '#b45309', awning: '#dc2626', clock: true, brick: true },
    { px: 8.6, pz: -8.6, bx: 9.2, bz: -9.2, tx: 6.4, tz: -6.5, lx: 3.05, lz: -6.4, lr: Math.PI, wall: '#e0f2fe', roof: '#0369a1', awning: '#0284c7', clock: false, brick: false },
    { px: -8.6, pz: 8.6, bx: -9.2, bz: 9.2, tx: -7.6, tz: 6.9, lx: -8.0, lz: 3.1, lr: -Math.PI / 2, wall: '#ffedd5', roof: '#c2410c', awning: '#ea580c', clock: false, brick: true },
    { px: 8.6, pz: 8.6, bx: 9.5, bz: 9.2, tx: 10.3, tz: 6.4, lx: 9.2, lz: 3.1, lr: Math.PI / 2, wall: '#f1f5f9', roof: '#475569', awning: '#0d9488', clock: false, brick: false },
  ];
  for (const c of cornerSpecs) {
    addOutlinedBox(townGroup, 11.7, 0.12, 11.7, sidewalkMat, c.px, 0.06, c.pz);

    const bldg = createDetailedBuilding({
      w: 4.3,
      h: c.clock ? 4.4 : 3.6,
      d: 3.9,
      wallColor: c.wall,
      roofColor: c.roof,
      awningColor: c.awning,
      useBrick: c.brick,
      hasClockTower: c.clock,
    });
    bldg.position.set(c.bx, 0.12, c.bz);
    townGroup.add(bldg);

    const tree = createLushTree(1.0);
    tree.position.set(c.tx, 0.12, c.tz);
    townGroup.add(tree);

    const lamp = createStreetLamp();
    lamp.position.set(c.lx, 0.12, c.lz);
    lamp.rotation.y = c.lr;
    townGroup.add(lamp);
  }

  // Extended avenue townhouses for wide aerial drone shots
  for (const [hx, hz, col, roof] of [
    [-14.5, -5.8, '#fbcfe8', '#be185d'],
    [14.5, -5.8, '#ddd6fe', '#6d28d9'],
    [-5.8, -14.8, '#fde68a', '#b45309'],
    [5.8, -14.8, '#a7f3d0', '#047857'],
  ]) {
    const h = createDetailedBuilding({ w: 3.8, h: 3.2, d: 3.4, wallColor: col, roofColor: roof });
    h.position.set(hx, 0, hz);
    townGroup.add(h);
  }

  // Standing 4-corner Traffic Lights (on in past / pre-demolition)
  const cornerLightsGroup = new THREE.Group();
  for (const [px, pz, rot] of [
    [3.05, 3.05, Math.PI],
    [-3.05, -3.05, 0],
    [-3.05, 3.05, Math.PI / 2],
    [3.05, -3.05, -Math.PI / 2],
  ]) {
    const tl = createTrafficLightPole('red');
    tl.position.set(px, 0.12, pz);
    tl.rotation.y = rot;
    cornerLightsGroup.add(tl);
  }
  townGroup.add(cornerLightsGroup);

  // Yellow Mobile Demolition Crane + Hoisted Disconnected Pole (Shot 1a & Shot 4a)
  const craneGroup = new THREE.Group();
  craneGroup.userData.qaKind = 'vehicle';
  addOutlinedBox(craneGroup, 2.3, 0.9, 1.35, '#f59e0b', 1.6, 0.62, -1.6);
  addOutlinedBox(craneGroup, 0.8, 0.72, 1.22, '#fbbf24', 0.55, 1.0, -1.6);
  addOutlinedBox(craneGroup, 0.12, 0.45, 1.0, '#bae6fd', 0.16, 1.05, -1.6); // Cab windshield
  for (const wx of [0.85, 2.25]) {
    for (const wz of [-0.9, -2.3]) {
      const cw = addCyl(craneGroup, 0.3, 0.3, 0.18, 12, '#0f172a', wx, 0.3, wz);
      cw.rotation.x = Math.PI / 2;
    }
  }
  const craneArm = addOutlinedBox(craneGroup, 0.24, 3.8, 0.24, '#facc15', 0.55, 2.55, -0.75);
  craneArm.rotation.z = 0.52;
  const cable = addCyl(craneGroup, 0.025, 0.025, 1.8, 6, '#1e293b', -0.35, 3.1, -0.4);
  void cable;
  const liftedPole = createTrafficLightPole('yellow');
  liftedPole.scale.set(0.75, 0.75, 0.75);
  liftedPole.rotation.z = 0.2;
  craneGroup.add(liftedPole);
  townGroup.add(craneGroup);

  // =========================================================
  // 2. 24-CAR BIDIRECTIONAL TRAFFIC POOL (STRICTLY ON ASPHALT!)
  // =========================================================
  const carsGroup = new THREE.Group();
  const palette = ['#ef4444', '#0284c7', '#22c55e', '#f97316', '#a855f7', '#eab308', '#ec4899', '#14b8a6'];
  const cars = Array.from({ length: 24 }, (_, i) => {
    const c = createStyledCar(palette[i % palette.length], i % 4 === 1);
    carsGroup.add(c);
    return c;
  });

  // Pulsing red horn shock rings floating visibly above gridlocked cars
  const hornRings = Array.from({ length: 8 }, () => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.32, 0.05, 8, 18),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.92 })
    );
    ring.rotation.x = Math.PI / 2;
    carsGroup.add(ring);
    return ring;
  });
  townGroup.add(carsGroup);

  function updateTraffic(mode, t, p, liveActors = []) {
    hornRings.forEach((r) => (r.visible = false));

    if (mode === 'gridlock') {
      // 24 tightly jammed cars covering BOTH inbound & outbound lanes across ALL 4 road arms!
      const spots = [
        // West arm (+X Eastbound z=+1.35 AND -X Westbound z=-1.35)
        [-4.9, 1.35, 0], [-6.8, 1.35, 0], [-8.7, 1.35, 0],
        [-5.2, -1.35, Math.PI], [-7.1, -1.35, Math.PI], [-9.0, -1.35, Math.PI],
        // East arm (-X Westbound z=-1.35 AND +X Eastbound z=+1.35)
        [4.9, -1.35, Math.PI], [6.8, -1.35, Math.PI], [8.7, -1.35, Math.PI],
        [5.2, 1.35, 0], [7.1, 1.35, 0], [9.0, 1.35, 0],
        // North arm (+Z Southbound x=-1.35 AND -Z Northbound x=+1.35)
        [-1.35, -4.9, -Math.PI / 2], [-1.35, -6.8, -Math.PI / 2], [-1.35, -8.7, -Math.PI / 2],
        [1.35, -5.2, Math.PI / 2], [1.35, -7.1, Math.PI / 2], [1.35, -9.0, Math.PI / 2],
        // South arm (-Z Northbound x=+1.35 AND +Z Southbound x=-1.35)
        [1.35, 4.9, Math.PI / 2], [1.35, 6.8, Math.PI / 2], [1.35, 8.7, Math.PI / 2],
        [-1.35, 5.2, -Math.PI / 2], [-1.35, 7.1, -Math.PI / 2], [-1.35, 9.0, -Math.PI / 2],
      ];
      cars.forEach((car, i) => {
        const sp = spots[i];
        car.visible = true;
        car.position.set(sp[0] + Math.sin(t * 20 + i) * 0.02, 0.01, sp[1]);
        car.rotation.y = sp[2];
      });
      // Place horn shockwaves on prominent intersection-facing cars across all 4 arms
      const hornIdx = [0, 3, 6, 9, 12, 15, 18, 21];
      hornRings.forEach((ring, ri) => {
        const sp = spots[hornIdx[ri]];
        const pulse = (t * 2.4 + ri * 0.25) % 1;
        ring.visible = true;
        ring.position.set(sp[0], 1.15 + pulse * 0.65, sp[1]);
        ring.scale.setScalar(0.75 + pulse * 1.15);
      });
    } else if (mode === 'tense_approach') {
      // Cars visibly slow down smoothly to brake BEFORE touching intersection pedestrians (x <= -3.05, z <= -3.05)
      cars.forEach((c, i) => (c.visible = i < 2));
      const ease = 1 - Math.pow(1 - Math.min(1, p), 2);
      const x0 = -5.2 + ease * 2.15; // ends safely at x=-3.05 (front bumper -2.30)
      cars[0].position.set(x0, 0.01, 1.35);
      cars[0].rotation.y = 0;
      const z1 = -5.2 + ease * 2.15; // ends safely at z=-3.05 (front bumper -2.30)
      cars[1].position.set(-1.35, 0.01, z1);
      cars[1].rotation.y = -Math.PI / 2;
    } else if (mode === 'smooth_2way') {
      // Mathematically collision-proof 2-WAY alternating waves:
      // 28m loop, 2 cars per lane (14m gap!), NS shifted by exact half-period (7.0m) -> minimum 1.40m diagonal clearance at all crossings!
      const speed = 2.6;
      const nearPedestrians = (cx, cz) =>
        liveActors.some((a) => Math.abs(cx - a.x) < 1.55 && Math.abs(cz - a.z) < 1.55);

      cars.forEach((car, i) => {
        if (i >= 8) {
          car.visible = false;
          return;
        }
        const lane = i % 4;
        const slot = Math.floor(i / 4); // 0 or 1 -> 14.0m apart per lane
        const phaseOffset = lane >= 2 ? 7.0 : 0.0;
        const loopPos = ((t * speed + slot * 14.0 + phaseOffset) % 28.0) - 14.0;
        let cx = 0;
        let cz = 0;
        let rotY = 0;
        if (lane === 0) {
          cx = loopPos;
          cz = 1.35;
          rotY = 0;
        } else if (lane === 1) {
          cx = -loopPos;
          cz = -1.35;
          rotY = Math.PI;
        } else if (lane === 2) {
          cx = -1.35;
          cz = loopPos;
          rotY = -Math.PI / 2;
        } else {
          cx = 1.35;
          cz = -loopPos;
          rotY = Math.PI / 2;
        }
        // Safety guard: never overlap a pedestrian if one ever steps onto the asphalt lane
        car.visible = !nearPedestrians(cx, cz);
        car.position.set(cx, 0.01, cz);
        car.rotation.y = rotY;
      });
    } else {
      cars.forEach((c) => (c.visible = false));
    }
  }

  // =========================================================
  // 3. STORYTELLING PROPS (MINIMAL TEXT, VISUAL-FIRST 3D!)
  // =========================================================

  // Shot 1b: Roadside Visual Crash Gauge cleanly mounted on SW sidewalk beside Engineer An (100% vector icons, ZERO emoji!)
  const gaugeGroup = new THREE.Group();
  gaugeGroup.position.set(-4.45, 0.12, 3.15);
  gaugeGroup.rotation.y = 0.16;
  gaugeGroup.scale.setScalar(0.8);
  addOutlinedBox(gaugeGroup, 1.9, 2.05, 0.14, '#f8fafc', 0, 1.25, 0);
  const badgeDrop = createCrispBadge(
    1.72,
    0.48,
    '#0f172a',
    '#fbbf24',
    [{ text: '-50%', x: 0.36, y: 0.54, color: '#4ade80', font: '900 138px sans-serif' }],
    (ctx, w, h) => {
      // Vector downward trend arrow on right side
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 20;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(w * 0.62, h * 0.28);
      ctx.lineTo(w * 0.72, h * 0.52);
      ctx.lineTo(w * 0.79, h * 0.42);
      ctx.lineTo(w * 0.88, h * 0.72);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(w * 0.80, h * 0.72);
      ctx.lineTo(w * 0.88, h * 0.72);
      ctx.lineTo(w * 0.89, h * 0.52);
      ctx.stroke();
    }
  );
  badgeDrop.position.set(0, 1.98, 0.08);
  gaugeGroup.add(badgeDrop);

  const rBarGeo = new THREE.BoxGeometry(0.45, 1, 0.16);
  rBarGeo.translate(0, 0.5, 0);
  const rBar = new THREE.Mesh(rBarGeo, new THREE.MeshBasicMaterial({ color: '#ef4444' }));
  rBar.position.set(-0.42, 0.38, 0.08);
  rBar.scale.y = 1.25;
  gaugeGroup.add(rBar);

  const gBarGeo = new THREE.BoxGeometry(0.45, 1, 0.16);
  gBarGeo.translate(0, 0.5, 0);
  const gBar = new THREE.Mesh(gBarGeo, new THREE.MeshBasicMaterial({ color: '#22c55e' }));
  gBar.position.set(0.42, 0.38, 0.08);
  gaugeGroup.add(gBar);

  // Vector X alert badge & green checkmark badge
  const iconRed = createCrispBadge(0.46, 0.28, '#fee2e2', '#ef4444', [], (ctx, w, h) => {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.34, h * 0.28);
    ctx.lineTo(w * 0.66, h * 0.72);
    ctx.moveTo(w * 0.66, h * 0.28);
    ctx.lineTo(w * 0.34, h * 0.72);
    ctx.stroke();
  });
  iconRed.position.set(-0.42, 0.22, 0.1);
  gaugeGroup.add(iconRed);

  const iconGreen = createCrispBadge(0.46, 0.28, '#ecfdf5', '#16a34a', [], (ctx, w, h) => {
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.3, h * 0.52);
    ctx.lineTo(w * 0.45, h * 0.72);
    ctx.lineTo(w * 0.72, h * 0.28);
    ctx.stroke();
  });
  iconGreen.position.set(0.42, 0.22, 0.1);
  gaugeGroup.add(iconGreen);
  townGroup.add(gaugeGroup);

  // Shot 3: Town Hall Strategy Room (Warm cream plaster office wall so characters pop!)
  const townHallGroup = new THREE.Group();
  const hallFloor = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), woodMat);
  hallFloor.rotation.x = -Math.PI / 2;
  townHallGroup.add(hallFloor);
  addOutlinedBox(townHallGroup, 16, 8, 0.3, '#f1f5f9', 0, 4, -3.4);
  addOutlinedBox(townHallGroup, 16, 1.35, 0.34, '#334155', 0, 0.68, -3.38);
  addOutlinedBox(townHallGroup, 3.2, 2.3, 0.1, '#bae6fd', 0, 2.65, -3.22, true);
  addOutlinedBox(townHallGroup, 0.12, 2.3, 0.16, '#475569', 0, 2.65, -3.2);
  addOutlinedBox(townHallGroup, 1.7, 0.85, 1.15, '#78350f', 0, 0.425, -0.2);
  addOutlinedBox(townHallGroup, 1.85, 0.1, 1.3, '#fde68a', 0, 0.88, -0.2);
  // Tabletop 3D map diorama + two toy colliding cars right on the table!
  addOutlinedBox(townHallGroup, 1.1, 0.04, 0.9, '#64748b', 0, 0.95, -0.2);
  addOutlinedBox(townHallGroup, 0.2, 0.06, 0.85, '#1e293b', 0, 0.97, -0.2);
  addOutlinedBox(townHallGroup, 0.85, 0.06, 0.2, '#1e293b', 0, 0.97, -0.2);
  const miniCarA = createStyledCar('#ef4444', false);
  miniCarA.scale.setScalar(0.22);
  miniCarA.position.set(-0.22, 0.99, -0.2);
  townHallGroup.add(miniCarA);
  const miniCarB = createStyledCar('#38bdf8', true);
  miniCarB.scale.setScalar(0.22);
  miniCarB.rotation.y = Math.PI / 2;
  miniCarB.position.set(0.08, 0.99, -0.35);
  townHallGroup.add(miniCarB);
  root.add(townHallGroup);

  // Shot 5: Dual X-Ray Mechanism Zones cleanly along East-West Road (Zone A at x=-5.2, Zone B at x=+5.2!)
  // Zone A (x=-5.2): Green Light + Speeding Taxi + FLOOR-PROJECTED Tunnel-Vision Beams (ZERO huge floating slabs!)
  const zoneAGroup = new THREE.Group();
  zoneAGroup.position.set(-5.2, 0, -0.2);
  const greenPole = createTrafficLightPole('green');
  greenPole.scale.setScalar(0.76);
  greenPole.position.set(0.85, 0, -1.55);
  zoneAGroup.add(greenPole);
  const speedTaxi = createStyledCar('#0284c7', true);
  speedTaxi.position.set(-0.2, 0.01, 0.1);
  zoneAGroup.add(speedTaxi);

  // Ground-projected narrow green tunnel beam + glowing red hazard blindspot wedges on asphalt (y=0.025)
  const tunnelBeam = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 0.95),
    new THREE.MeshBasicMaterial({ color: '#4ade80', transparent: true, opacity: 0.45, side: THREE.DoubleSide })
  );
  tunnelBeam.rotation.x = -Math.PI / 2;
  tunnelBeam.position.set(1.65, 0.024, 0.1);
  zoneAGroup.add(tunnelBeam);

  for (const bz of [-0.72, 0.92]) {
    const blindBand = new THREE.Mesh(
      new THREE.PlaneGeometry(2.8, 0.55),
      new THREE.MeshBasicMaterial({ color: '#ef4444', transparent: true, opacity: 0.25, side: THREE.DoubleSide })
    );
    blindBand.rotation.x = -Math.PI / 2;
    blindBand.position.set(1.3, 0.022, bz);
    zoneAGroup.add(blindBand);
  }
  // Low sleek speed streaks right behind bumper + vector forward arrow chevron beside green light
  for (const sy of [0.22, 0.38, 0.54]) {
    addOutlinedBox(zoneAGroup, 1.05, 0.04, 0.04, '#22c55e', -1.5, sy, 0.1, true);
  }
  const tunnelArrow = createCrispBadge(0.9, 0.45, '#052e16', '#22c55e', [], (ctx, w, h) => {
    ctx.strokeStyle = '#4ade80';
    ctx.lineWidth = 28;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const ox of [0.28, 0.5, 0.72]) {
      ctx.beginPath();
      ctx.moveTo(w * (ox - 0.09), h * 0.28);
      ctx.lineTo(w * ox, h * 0.5);
      ctx.lineTo(w * (ox - 0.09), h * 0.72);
      ctx.stroke();
    }
  });
  tunnelArrow.position.set(0.3, 1.35, 0.65);
  zoneAGroup.add(tunnelArrow);
  townGroup.add(zoneAGroup);

  // Zone B (x=+5.2): Naked-street polite Taxi (parked neatly back at z=-0.35 so actors z=0.85 stand well clear!) + Eye-Contact Arc
  const zoneBGroup = new THREE.Group();
  zoneBGroup.position.set(5.2, 0, -0.2);
  const politeTaxi = createStyledCar('#0284c7', true);
  politeTaxi.position.set(-0.95, 0.01, -0.35);
  zoneBGroup.add(politeTaxi);
  const eyeDots = Array.from({ length: 9 }, (_, i) => {
    const d = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 10, 10),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#4ade80' : '#facc15' })
    );
    zoneBGroup.add(d);
    return d;
  });

  const eyeIconBadge = createCrispBadge(1.18, 0.56, '#ecfdf5', '#16a34a', [], (ctx, w, h) => {
    const drawCartoonEye = (cx, cy, lookDir) => {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.ellipse(cx, cy, 84, 54, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(cx + lookDir * 24, cy, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(cx + lookDir * 26, cy, 12, 0, Math.PI * 2);
      ctx.fill();
    };
    drawCartoonEye(w * 0.22, h * 0.5, 1);
    drawCartoonEye(w * 0.78, h * 0.5, -1);

    // Bidirectional green arrow between eyes
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.36, h * 0.5);
    ctx.lineTo(w * 0.64, h * 0.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(w * 0.41, h * 0.36);
    ctx.lineTo(w * 0.34, h * 0.5);
    ctx.lineTo(w * 0.41, h * 0.64);
    ctx.moveTo(w * 0.59, h * 0.36);
    ctx.lineTo(w * 0.66, h * 0.5);
    ctx.lineTo(w * 0.59, h * 0.64);
    ctx.stroke();
  });
  eyeIconBadge.position.set(0.0, 2.25, 0.85);
  zoneBGroup.add(eyeIconBadge);
  townGroup.add(zoneBGroup);

  // Shot 6a: Warm Stone Arcade Hallway Colonnade (2 heroes + 6 staggered commuters = 8 walkers for crowded hallway!)
  const colonnadeGroup = new THREE.Group();
  colonnadeGroup.position.set(6.0, 0.12, 4.5);
  addOutlinedBox(colonnadeGroup, 5.8, 0.06, 2.7, '#fef3c7', 0, 0.03, 0);
  addOutlinedBox(colonnadeGroup, 5.6, 2.5, 0.14, '#e2e8f0', 0, 1.3, -1.15);
  addOutlinedBox(colonnadeGroup, 2.8, 1.4, 0.16, '#bae6fd', 0, 1.45, -1.12, true);
  for (const px of [-2.4, 2.4]) {
    addOutlinedBox(colonnadeGroup, 0.34, 2.6, 0.34, '#cbd5e1', px, 1.33, -0.95);
  }
  addOutlinedBox(colonnadeGroup, 5.6, 0.28, 2.4, '#cbd5e1', 0, 2.75, -0.15);

  const hallwayCrowdSpecs = [
    { x0: -2.0, z: -0.82, dir: 1, speed: 0.95, spec: { bodyType: 'tall', color: '#f97316', outfit: 'hoodie', hairStyle: 'spiky', hairColor: '#1e293b' } },
    { x0: 1.9, z: -0.62, dir: -1, speed: 1.1, spec: { bodyType: 'short', color: '#0ea5e9', outfit: 'sweater', hairStyle: 'bob_clip', hairColor: '#451a03', hasEarrings: true } },
    { x0: -0.8, z: -0.05, dir: 1, speed: 0.85, spec: { bodyType: 'chubby', color: '#10b981', outfit: 'uniform', hairStyle: 'bald_tufts', hairColor: '#cbd5e1', hasGlasses: true } },
    { x0: 0.9, z: 0.18, dir: -1, speed: 1.05, spec: { bodyType: 'slim', color: '#ec4899', outfit: 'cardigan', hairStyle: 'side_part', hairColor: '#1e1b4b' } },
    { x0: -1.5, z: 0.84, dir: 1, speed: 0.9, spec: { bodyType: 'normal', color: '#f59e0b', outfit: 'hoodie', hasCap: true, capColor: '#1d4ed8' } },
    { x0: 1.4, z: 1.04, dir: -1, speed: 1.15, spec: { bodyType: 'tall', color: '#6366f1', outfit: 'suit_tie', hairStyle: 'side_part', hairColor: '#0f172a', hasGlasses: true } },
  ];
  const hallwayCrowdRigs = hallwayCrowdSpecs.map((item) => {
    const rig = createCharacterRig(colonnadeGroup, item.spec);
    rig.mesh.scale.setScalar(0.92);
    return { ...item, rig };
  });
  townGroup.add(colonnadeGroup);

  return {
    update(t, activeScene, p, liveActors = []) {
      const loc = activeScene.location;
      const isTownHall = loc === 'town_hall';

      // Mood-driven sunlit vs rush-hour amber sky
      if (isTownHall) {
        scene.background.set('#334155');
        scene.fog.color.set('#334155');
        keyLight.intensity = 1.3;
      } else if (loc === 'gridlock_past') {
        scene.background.set('#fdba74');
        scene.fog.color.set('#fdba74');
        keyLight.intensity = 1.35;
      } else {
        scene.background.set('#38bdf8');
        scene.fog.color.set('#7dd3fc');
        keyLight.intensity = 1.52;
      }

      townGroup.visible = !isTownHall;
      townHallGroup.visible = isTownHall;

      // Timeline era toggles inside ONE connected town!
      const isDemolishedInHook = loc === 'hook_demolition' && p >= 0.45;
      const showMarkings =
        loc === 'gridlock_past' ||
        (loc === 'hook_demolition' && p < 0.45) ||
        (loc === 'bare_crosswalk_flow' && p < 0.32);

      markingsGroup.visible = showMarkings;
      cornerLightsGroup.visible = loc === 'gridlock_past' || (loc === 'hook_demolition' && p < 0.42);
      craneGroup.visible = (loc === 'hook_demolition' && p < 0.55) || (loc === 'bare_crosswalk_flow' && p < 0.36);
      gaugeGroup.visible = loc === 'hook_demolition' && p >= 0.42;
      zoneAGroup.visible = loc === 'xray_mechanism' && p >= 0.16;
      zoneBGroup.visible = loc === 'xray_mechanism' && p >= 0.45;
      colonnadeGroup.visible = loc === 'hallway_to_finale' && p < 0.45;

      if (craneGroup.visible) {
        const lift = loc === 'bare_crosswalk_flow' ? Math.min(1, p / 0.35) : p * 1.4;
        liftedPole.position.set(-0.35, 0.25 + lift * 1.3, -0.4);
      }

      if (gaugeGroup.visible) {
        const drop = Math.min(1, Math.max(0, (p - 0.45) * 2.5));
        gBar.scale.y = 1.25 - 0.62 * drop;
      }

      // Dynamic Vehicles strictly on asphalt + zero overlap with cars or pedestrians
      if (loc === 'gridlock_past') {
        updateTraffic('gridlock', t, p, liveActors);
      } else if (loc === 'bare_crosswalk_flow' && p >= 0.32 && p < 0.68) {
        updateTraffic('tense_approach', t, (p - 0.32) / 0.36, liveActors);
      } else if (isDemolishedInHook || (loc === 'bare_crosswalk_flow' && p >= 0.68) || loc === 'hallway_to_finale') {
        updateTraffic('smooth_2way', t, p, liveActors);
      } else {
        updateTraffic('none', t, p, liveActors);
      }

      if (loc === 'xray_mechanism') {
        eyeDots.forEach((dot, idx) => {
          const frac = ((idx / eyeDots.length) + t * 0.45) % 1;
          dot.position.set(-0.92 + frac * 1.84, 1.48 + Math.sin(frac * Math.PI) * 0.28, 1.05);
        });
      }

      if (colonnadeGroup.visible) {
        hallwayCrowdRigs.forEach((walker, idx) => {
          const rawX = walker.x0 + t * walker.speed * walker.dir;
          const wrappedX = ((((rawX + 2.35) % 4.7) + 4.7) % 4.7) - 2.35;
          walker.rig.setVisible(true);
          walker.rig.setPosition(wrappedX, 0.06, walker.z);
          walker.rig.draw({
            emotion: 'happy',
            mouthState: null,
            blink: Math.floor(t * 10 + idx * 7) % 34 === 0,
            bobY: Math.sin(t * 8.5 + idx) * 4.0,
            armPose: 'walk',
            armPhase: Math.sin(t * 9.5 + idx),
            facing: walker.dir,
          });
        });
      }
    },

    applyCamera(camType, p, t, camera) {
      const track = WORLD_CAMERA_TRACKS[camType] || WORLD_CAMERA_TRACKS.hallway_out_to_sky;
      applySplineCameraTrack(track, p, t, camera);
    },
  };
}
