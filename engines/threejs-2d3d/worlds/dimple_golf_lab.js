import * as THREE from '/three/three.module.js';
import { applySplineCameraTrack } from '/camera_rig.js';
import { createCharacterRig } from '/characters.js';
import { addCyl, addOutlinedBox, makeWoodTexture } from '/props.js';
import { createCrispBadge, createLushTree } from '/prefabs.js';

const WORLD_CAMERA_TRACKS = {
  // Shot 1: Dawn tee paradox -> tight push toward hammer striking smooth ball into 336 dimples
  dawn_tee_challenge: {
    pos: [
      [-0.32, 2.24, 9.85],
      [-0.12, 2.18, 9.55],
      [0.08, 2.12, 9.35],
    ],
    look: [
      [-0.12, 1.32, 0.8],
      [0.02, 1.32, 0.85],
      [0.14, 1.34, 0.9],
    ],
    fov: [49, 48, 47],
  },

  // Shot 2: Fairway comparison tee with elevated packed 3-tier grandstand behind barrier
  fairway_comparison_tee: {
    pos: [
      [-0.25, 2.52, 11.45],
      [0.0, 2.46, 11.2],
      [0.24, 2.42, 11.05],
    ],
    look: [
      [-0.08, 1.56, 0.2],
      [0.0, 1.58, 0.2],
      [0.08, 1.58, 0.2],
    ],
    fov: [51, 50, 49],
  },

  // Shot 3: Sweeping down-fairway perspective tracking 110m coral drop vs 250m cyan flight
  fairway_distance_flags: {
    pos: [
      [-0.18, 2.52, 10.85],
      [0.0, 2.42, 10.5],
      [0.16, 2.65, 10.2],
    ],
    look: [
      [-0.04, 1.35, 0.1],
      [0.02, 1.38, -0.35],
      [0.08, 1.42, -0.75],
    ],
    fov: [50, 49, 48],
  },

  // Shot 4: Warm tungsten clubmaker workshop -> pan across scratched vintage ball & Minh
  clubmaker_workshop: {
    pos: [
      [-0.36, 2.26, 10.2],
      [-0.05, 2.2, 9.95],
      [0.26, 2.16, 9.8],
    ],
    look: [
      [-0.12, 1.3, 0.7],
      [0.04, 1.3, 0.75],
      [0.14, 1.32, 0.75],
    ],
    fov: [49, 48, 47],
  },

  // Shot 5: Entering deep indigo wind tunnel with Vy & walking Minh
  aero_tunnel_entrance: {
    pos: [
      [0.28, 2.4, 10.75],
      [0.05, 2.32, 10.4],
      [-0.16, 2.28, 10.15],
    ],
    look: [
      [0.1, 1.36, 0.3],
      [0.0, 1.38, 0.25],
      [-0.06, 1.38, 0.2],
    ],
    fov: [50, 49, 48],
  },

  // Shot 6: Smooth ball wind tunnel -> tracking detached coral turbulent wake
  wind_tunnel_smooth: {
    pos: [
      [-0.24, 2.34, 10.55],
      [0.02, 2.28, 10.25],
      [0.28, 2.25, 10.05],
    ],
    look: [
      [-0.08, 1.42, 0.45],
      [0.05, 1.44, 0.45],
      [0.16, 1.46, 0.45],
    ],
    fov: [49, 48, 47],
  },

  // Shot 7: Dimpled ball wind tunnel -> smooth laminar cyan hug push-in
  wind_tunnel_dimpled: {
    pos: [
      [0.24, 2.32, 10.45],
      [0.0, 2.26, 10.15],
      [-0.22, 2.22, 9.95],
    ],
    look: [
      [0.08, 1.44, 0.45],
      [0.0, 1.44, 0.45],
      [-0.06, 1.44, 0.45],
    ],
    fov: [49, 48, 47],
  },

  // Shot 8: Precision dimple press & airfoil lift diagram
  press_dimple_lab: {
    pos: [
      [-0.26, 2.34, 10.4],
      [0.02, 2.28, 10.15],
      [0.28, 2.24, 9.95],
    ],
    look: [
      [-0.1, 1.38, 0.55],
      [0.04, 1.38, 0.55],
      [0.16, 1.4, 0.55],
    ],
    fov: [49, 48, 47],
  },

  // Shot 9: Floodlit championship green finale -> widening reveal for all 4 heroes & packed grandstand
  floodlit_green_finale: {
    pos: [
      [-0.18, 2.54, 11.55],
      [0.0, 2.62, 11.9],
      [0.14, 2.74, 12.25],
    ],
    look: [
      [-0.06, 1.58, 0.15],
      [0.0, 1.6, 0.1],
      [0.02, 1.62, 0.05],
    ],
    fov: [51, 52, 53],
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

/** Procedural striped golf fairway turf texture (cool emerald-mint or rich night green) */
function makeTurfTexture(light = '#10b981', dark = '#059669', line = 'rgba(255,255,255,0.10)') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = line;
  ctx.lineWidth = 3;
  for (let y = 16; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 10);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural indigo-slate lab grid floor texture */
function makeLabGridTexture(bg = '#1e1b4b', grid = '#312e81', accent = '#22d3ee') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = grid;
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    ctx.strokeRect(i, 0, 64, 256);
    ctx.strokeRect(0, i, 256, 64);
  }
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.25;
  ctx.fillRect(0, 124, 256, 8);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates realistic golf-ball color & bump textures:
 * - smooth: crisp glossy ivory urethane with subtle equator seam
 * - dimpled: 336 staggered concave shaded craters (ivory/slate shading, NEVER bright polka dots!)
 * - scuffed: vintage off-white ball with dark charcoal/metallic scratches & gouges
 */
function makeGolfBallTextures({ dimpled = false, scuffed = false } = {}) {
  const w = 512;
  const h = 256;
  const colCanvas = document.createElement('canvas');
  colCanvas.width = w;
  colCanvas.height = h;
  const ctx = colCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext('2d');

  ctx.fillStyle = scuffed ? '#e7e5e4' : '#f8fafc';
  ctx.fillRect(0, 0, w, h);

  bCtx.fillStyle = '#c8c8c8';
  bCtx.fillRect(0, 0, w, h);

  if (dimpled) {
    const rows = 14;
    for (let r = 1; r < rows; r++) {
      const v = r / rows;
      const y = v * h;
      const latFactor = Math.max(0.28, Math.sin(v * Math.PI));
      const cols = Math.max(6, Math.round(28 * latFactor));
      const offset = (r % 2) * (w / cols / 2);
      const rx = (w / cols) * 0.34;
      const ry = (h / rows) * 0.36;

      for (let c = 0; c < cols; c++) {
        const x = (c / cols) * w + offset;
        for (const wx of [x, x - w, x + w]) {
          if (wx < -rx * 2 || wx > w + rx * 2) continue;
          // Realistic concave shaded crater (upper-left soft slate shadow, lower-right bright rim)
          const grad = ctx.createRadialGradient(
            wx - rx * 0.28,
            y - ry * 0.28,
            rx * 0.08,
            wx,
            y,
            Math.max(rx, ry)
          );
          grad.addColorStop(0, '#94a3b8');
          grad.addColorStop(0.62, '#cbd5e1');
          grad.addColorStop(0.92, '#e2e8f0');
          grad.addColorStop(1, '#ffffff');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(wx, y, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(100,116,139,0.45)';
          ctx.lineWidth = 1.4;
          ctx.stroke();

          // Matching bump crater
          const bGrad = bCtx.createRadialGradient(wx, y, 0, wx, y, Math.max(rx, ry));
          bGrad.addColorStop(0, '#303030');
          bGrad.addColorStop(0.75, '#787878');
          bGrad.addColorStop(1, '#e8e8e8');
          bCtx.fillStyle = bGrad;
          bCtx.beginPath();
          bCtx.ellipse(wx, y, rx, ry, 0, 0, Math.PI * 2);
          bCtx.fill();
        }
      }
    }
  } else {
    // Subtle equator seam on smooth ball
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();
  }

  if (scuffed) {
    // Realistic dark charcoal & metallic gouges / surface scratches (never colorful dots)
    const scratches = [
      [100, 72, 168, 102],
      [112, 108, 178, 82],
      [215, 92, 290, 128],
      [226, 134, 302, 106],
      [246, 152, 318, 174],
      [184, 164, 248, 186],
      [352, 92, 422, 124],
      [64, 142, 118, 164],
    ];
    ctx.lineCap = 'round';
    for (const [x1, y1, x2, y2] of scratches) {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 6.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(x1 + 2, y1 + 6);
      ctx.lineTo(x2 + 2, y2 + 6);
      ctx.stroke();

      bCtx.strokeStyle = '#151515';
      bCtx.lineWidth = 6;
      bCtx.beginPath();
      bCtx.moveTo(x1, y1);
      bCtx.lineTo(x2, y2);
      bCtx.stroke();
    }
    // Subtle worn dark smudges along nicks
    for (const [sx, sy] of [[140, 92], [260, 124], [280, 162], [384, 108], [216, 176]]) {
      const sg = ctx.createRadialGradient(sx, sy, 2, sx, sy, 26);
      sg.addColorStop(0, 'rgba(30,41,59,0.52)');
      sg.addColorStop(1, 'rgba(30,41,59,0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.arc(sx, sy, 26, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const map = new THREE.CanvasTexture(colCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { map, bumpMap };
}

/** Builds a detailed 3D golf ball with realistic bump-mapped dimples or smooth finish */
function createGolfBall({
  dimpled = false,
  scuffed = false,
  radius = 0.36,
  rimColor = null,
  name = 'golf_ball',
} = {}) {
  const g = new THREE.Group();
  g.name = name;
  const { map, bumpMap } = makeGolfBallTextures({ dimpled, scuffed });
  const mat = new THREE.MeshPhongMaterial({
    map,
    bumpMap,
    bumpScale: dimpled ? 0.045 : scuffed ? 0.025 : 0.0,
    specular: dimpled ? '#cbd5e1' : '#ffffff',
    shininess: dimpled ? 48 : scuffed ? 22 : 110,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 32, 24), mat);
  g.add(sphere);

  if (rimColor) {
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 1.14, 0.022, 10, 36),
      new THREE.MeshBasicMaterial({ color: rimColor, transparent: true, opacity: 0.72 })
    );
    g.add(halo);
  }
  return g;
}

/** Builds a 3D craftsman brass-and-steel hammer */
function createBrassHammer({ scale = 1, name = 'brass_hammer' } = {}) {
  const g = new THREE.Group();
  g.name = name;
  const woodMat = new THREE.MeshLambertMaterial({ map: makeWoodTexture('#92400e', '#5c2d0c') });
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.85, 10), woodMat);
  handle.position.set(0, 0.42, 0);
  g.add(handle);

  // Brass & steel hammer head at top of handle
  addOutlinedBox(g, 0.42, 0.16, 0.16, '#d97706', 0.04, 0.86, 0);
  addOutlinedBox(g, 0.08, 0.19, 0.19, '#cbd5e1', -0.18, 0.86, 0);
  addOutlinedBox(g, 0.09, 0.18, 0.18, '#94a3b8', 0.26, 0.86, 0);
  g.scale.setScalar(scale);
  return g;
}

/** Builds an exhibition tee pedestal holding a hero golf ball (qaKind = 'furniture') */
function createTeePedestal({ x = 0, z = 1.0, height = 0.82, radius = 0.36, name = 'tee_pedestal' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'furniture';
  g.name = name;
  g.position.set(x, 0, z);

  // Turf mat disc + stepped wooden plinth + tall white golf tee
  addCyl(g, 0.46, 0.5, 0.07, 18, '#065f46', 0, 0.035, 0);
  addCyl(g, 0.24, 0.3, 0.28, 14, '#78350f', 0, 0.21, 0);
  addCyl(g, 0.045, 0.028, Math.max(0.25, height - 0.35), 12, '#f8fafc', 0, 0.35 + (height - 0.35) / 2, 0);
  addCyl(g, 0.16, 0.05, 0.09, 14, '#f8fafc', 0, height, 0);

  return { group: g, ballY: height + radius * 0.88 };
}

/** Builds a tall fairway distance flagpole with crisp CanvasTexture pennant (qaKind = 'pole') */
function createDistanceFlag({ label = '110m', color = '#fb7185', height = 2.45, name = 'flag' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'pole';
  g.name = name;

  addCyl(g, 0.14, 0.14, 0.04, 14, '#ffffff', 0, 0.02, 0);
  addCyl(g, 0.032, 0.038, height, 10, '#f8fafc', 0, height / 2, 0);
  const finial = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 10, 10),
    new THREE.MeshBasicMaterial({ color })
  );
  finial.position.set(0, height + 0.04, 0);
  g.add(finial);

  const pennant = createCrispBadge(0.98, 0.52, color, '#0f172a', [
    { text: label, x: 0.5, y: 0.53, color: '#0f172a', font: '900 225px sans-serif' },
  ]);
  pennant.position.set(0.51, height - 0.28, 0.01);
  g.add(pennant);
  return g;
}

/** Builds a wooden post & braided rope gallery barrier (qaKind = 'furniture') */
function createFairwayBarrier(width = 5.2, z = -0.35, name = 'fairway_barrier') {
  const g = new THREE.Group();
  g.userData.qaKind = 'furniture';
  g.name = name;
  g.position.set(0, 0, z);

  const postXs = [-width / 2, -width / 4, 0, width / 4, width / 2];
  for (const px of postXs) {
    addCyl(g, 0.055, 0.07, 0.78, 8, '#78350f', px, 0.39, 0);
    addCyl(g, 0.075, 0.075, 0.07, 8, '#d97706', px, 0.8, 0);
  }
  for (let i = 0; i < postXs.length - 1; i++) {
    const x1 = postXs[i];
    const x2 = postXs[i + 1];
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x1, 0.68, 0),
      new THREE.Vector3((x1 + x2) / 2, 0.56, 0.02),
      new THREE.Vector3(x2, 0.68, 0),
    ]);
    const rope = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 12, 0.026, 6, false),
      new THREE.MeshLambertMaterial({ color: '#fef3c7' })
    );
    g.add(rope);
  }
  return g;
}

/** Builds a spinning wind-tunnel turbine intake shroud */
function createWindTurbine(radius = 1.25) {
  const g = new THREE.Group();
  const shroud = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius * 1.08, 0.45, 24, 1, true),
    new THREE.MeshLambertMaterial({ color: '#312e81', side: THREE.DoubleSide })
  );
  shroud.rotation.z = Math.PI / 2;
  g.add(shroud);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 0.06, 10, 32),
    new THREE.MeshBasicMaterial({ color: '#22d3ee' })
  );
  rim.rotation.y = Math.PI / 2;
  rim.position.x = 0.22;
  g.add(rim);

  const rotor = new THREE.Group();
  rotor.position.x = 0.06;
  const hub = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 10),
    new THREE.MeshLambertMaterial({ color: '#0ea5e9' })
  );
  rotor.add(hub);
  for (let i = 0; i < 8; i++) {
    const bladeWrap = new THREE.Group();
    bladeWrap.rotation.x = (i / 8) * Math.PI * 2;
    const blade = addOutlinedBox(bladeWrap, 0.05, radius * 0.82, 0.22, '#67e8f9', 0, radius * 0.48, 0);
    blade.rotation.y = 0.35;
    rotor.add(bladeWrap);
  }
  g.add(rotor);
  return { group: g, rotor };
}

/** Builds an animated 3D airflow streamline tube + sliding tracer beads */
function createStreamlineFlow(parent, points, color, tubeRadius = 0.03, beadCount = 3) {
  const vectors = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(vectors, false, 'catmullrom', 0.45);
  const mesh = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 36, tubeRadius, 8, false),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.78 })
  );
  parent.add(mesh);

  const beads = [];
  for (let i = 0; i < beadCount; i++) {
    const bead = new THREE.Mesh(
      new THREE.SphereGeometry(tubeRadius * 1.9, 8, 8),
      new THREE.MeshBasicMaterial({ color: '#ffffff' })
    );
    parent.add(bead);
    beads.push({ mesh: bead, offset: i / beadCount });
  }

  return {
    update(t, speed = 0.65) {
      for (const b of beads) {
        const u = (t * speed + b.offset) % 1;
        b.mesh.position.copy(curve.getPointAt(u));
      }
    },
  };
}

/** Builds a clean background spectator pool (distinct casual outfits, never cloning hero attire) */
function createSpectatorPool(parent, registry, specs) {
  return specs.map((item) => {
    const rig = createCharacterRig(parent, item.spec);
    rig.mesh.scale.setScalar(item.scale ?? 0.86);
    rig.setPosition(item.x, item.y ?? 0.0, item.z);
    rig.setVisible(true);
    const entry = { ...item, rig };
    registry.push(entry);
    return entry;
  });
}

function animateSpectators(list, t, emotion, armPose) {
  list.forEach((c, idx) => {
    c.rig.draw({
      emotion,
      mouthState: null,
      blink: Math.floor(t * 10 + idx * 7) % 34 === 0,
      bobY: Math.sin(t * 3.1 + idx * 1.1) * 2.2,
      armPose,
      armPhase: Math.sin(t * 4.8 + idx),
      facing: c.dir ?? 1,
    });
  });
}

export function createWorld(scene, keyLight) {
  const root = new THREE.Group();
  scene.add(root);

  const spectatorRegistry = [];

  const dawnTurfMat = new THREE.MeshLambertMaterial({ map: makeTurfTexture('#34d399', '#10b981') });
  const nightTurfMat = new THREE.MeshLambertMaterial({ map: makeTurfTexture('#059669', '#065f46') });
  const workshopFloorMat = new THREE.MeshLambertMaterial({ map: makeWoodTexture('#5c3d28', '#3e2718') });
  const labFloorMat = new THREE.MeshLambertMaterial({ map: makeLabGridTexture('#1e1b4b', '#312e81', '#22d3ee') });

  function addCourseBackdrop(parent, { night = false, treeSpreadX = 0 } = {}) {
    const turf = new THREE.Mesh(new THREE.PlaneGeometry(38, 36), night ? nightTurfMat : dawnTurfMat);
    turf.rotation.x = -Math.PI / 2;
    turf.position.set(0, -0.005, -2.0);
    parent.add(turf);

    // Distant rolling fairway hills
    for (const [hx, hz, rx, ry, col] of [
      [-6.5, -10.5, 6.2, 2.2, night ? '#064e3b' : '#059669'],
      [5.8, -11.5, 6.8, 2.5, night ? '#022c22' : '#047857'],
      [0.0, -13.0, 9.0, 2.9, night ? '#065f46' : '#10b981'],
    ]) {
      const hill = new THREE.Mesh(
        new THREE.SphereGeometry(1, 16, 12),
        new THREE.MeshLambertMaterial({ color: col })
      );
      hill.scale.set(rx, ry, 2.4);
      hill.position.set(hx, 0.2, hz);
      parent.add(hill);
    }

    // Perimeter trees strictly clear of center fairway & grandstand sightlines
    for (const [tx, tz, sc] of [
      [-3.35 - treeSpreadX, -3.2, 1.05],
      [3.35 + treeSpreadX, -3.2, 1.05],
      [-4.2 - treeSpreadX, -6.5, 1.2],
      [4.2 + treeSpreadX, -6.5, 1.2],
    ]) {
      const tree = createLushTree(sc);
      tree.position.set(tx, 0, tz);
      parent.add(tree);
    }
  }

  /** Builds a multi-tier elevated tournament grandstand (qaKind = 'building') */
  function createGrandstand({ width = 5.4, night = false, name = 'grandstand' } = {}) {
    const g = new THREE.Group();
    g.userData.qaKind = 'building';
    g.name = name;

    const frameCol = night ? '#1e293b' : '#78350f';
    const deckCol = night ? '#334155' : '#b45309';
    const trimCol = night ? '#34d399' : '#d1fae5';

    // 3 ascending seating risers behind the fairway barrier (z = -0.95 .. -3.0)
    const tiers = [
      { h: 0.65, z: -1.25 },
      { h: 1.35, z: -1.9 },
      { h: 2.05, z: -2.55 },
    ];
    for (const tier of tiers) {
      addOutlinedBox(g, width, tier.h, 0.68, frameCol, 0, tier.h / 2, tier.z);
      addOutlinedBox(g, width + 0.08, 0.08, 0.72, deckCol, 0, tier.h + 0.03, tier.z);
      addOutlinedBox(g, width + 0.1, 0.06, 0.08, trimCol, 0, tier.h + 0.04, tier.z + 0.35);
    }

    // Side rails & elevated back wall with stadium trim
    for (const sx of [-width / 2 - 0.08, width / 2 + 0.08]) {
      addOutlinedBox(g, 0.14, 2.7, 2.15, frameCol, sx, 1.35, -1.9);
    }
    addOutlinedBox(g, width + 0.3, 1.45, 0.14, night ? '#0f172a' : '#065f46', 0, 2.75, -2.95);
    addOutlinedBox(g, width + 0.34, 0.1, 0.18, trimCol, 0, 3.48, -2.92, night);

    return g;
  }

  function addWindTunnelChamber(parent) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 30), labFloorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, -0.005, 0.0);
    parent.add(floor);

    // Deep indigo curved chamber back wall & illuminated cyan ribs
    addOutlinedBox(parent, 12.0, 6.4, 0.3, '#1e1b4b', 0, 3.2, -3.6);
    for (const rx of [-3.4, -1.7, 0.0, 1.7, 3.4]) {
      addOutlinedBox(parent, 0.14, 6.2, 0.24, '#312e81', rx, 3.1, -3.35);
      addOutlinedBox(parent, 0.05, 5.4, 0.06, '#22d3ee', rx, 3.0, -3.21, true);
    }
    // Horizontal observation rail
    addOutlinedBox(parent, 8.8, 0.12, 0.16, '#4c1d95', 0, 0.85, -3.25);
  }

  // =========================================================
  // SHOT 1: DAWN TEE CHALLENGE (HAMMER STAMPING DIMPLES)
  // =========================================================
  const stage1 = new THREE.Group();
  root.add(stage1);
  addCourseBackdrop(stage1, { night: false });

  // Dawn tee pedestal at (0.35, 0, 1.05) — clear of Minh at (-0.85, 0, 2.35)
  const s1Tee = createTeePedestal({ x: 0.35, z: 1.05, height: 0.86, radius: 0.42, name: 's1_tee_pedestal' });
  stage1.add(s1Tee.group);

  const s1SmoothBall = createGolfBall({ dimpled: false, radius: 0.42, name: 's1_smooth_ball' });
  s1SmoothBall.position.set(0.35, s1Tee.ballY, 1.05);
  stage1.add(s1SmoothBall);

  const s1DimpledBall = createGolfBall({ dimpled: true, radius: 0.42, rimColor: '#22d3ee', name: 's1_dimpled_ball' });
  s1DimpledBall.position.set(0.35, s1Tee.ballY, 1.05);
  s1DimpledBall.visible = false;
  stage1.add(s1DimpledBall);

  // Brass hammer pivoting from right-above down onto the ball at atRatio = 0.55
  const s1HammerPivot = new THREE.Group();
  s1HammerPivot.position.set(1.05, s1Tee.ballY + 0.52, 1.08);
  const s1Hammer = createBrassHammer({ scale: 1.05, name: 's1_hammer' });
  s1Hammer.position.set(-0.22, -0.45, 0);
  s1Hammer.rotation.z = 0.55;
  s1HammerPivot.add(s1Hammer);
  stage1.add(s1HammerPivot);

  // Impact shockwave ring when hammer strikes at p >= 0.55
  const s1ImpactRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.56, 0.03, 10, 32),
    new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.85 })
  );
  s1ImpactRing.position.set(0.35, s1Tee.ballY + 0.05, 1.12);
  s1ImpactRing.visible = false;
  stage1.add(s1ImpactRing);

  const s1Badge = createCrispBadge(2.45, 0.78, '#0f172a', '#22d3ee', [
    { text: '336 LÕM = BAY x2', x: 0.5, y: 0.52, color: '#67e8f9', font: '900 88px sans-serif' },
  ]);
  s1Badge.position.set(0.18, 2.75, -0.8);
  stage1.add(s1Badge);

  // =========================================================
  // SHOT 2: FAIRWAY COMPARISON TEE + PACKED 3-TIER GRANDSTAND (crowdHint: true)
  // =========================================================
  const stage2 = new THREE.Group();
  root.add(stage2);
  addCourseBackdrop(stage2, { night: false, treeSpreadX: 0.75 });

  // Dual comparison display bench at (0.02, 0, 1.05) — clear of Huy (-0.75, 2.35) & Minh (0.8, 2.4)
  const s2Bench = new THREE.Group();
  s2Bench.userData.qaKind = 'furniture';
  s2Bench.name = 's2_comparison_stand';
  s2Bench.position.set(0.02, 0, 1.05);
  addOutlinedBox(s2Bench, 1.65, 0.72, 0.62, '#065f46', 0, 0.36, 0);
  addOutlinedBox(s2Bench, 1.74, 0.08, 0.7, '#d1fae5', 0, 0.75, 0);
  // Two tee cups atop bench
  addCyl(s2Bench, 0.08, 0.04, 0.22, 12, '#f8fafc', -0.45, 0.9, 0);
  addCyl(s2Bench, 0.08, 0.04, 0.22, 12, '#f8fafc', 0.45, 0.9, 0);
  stage2.add(s2Bench);

  const s2SmoothBall = createGolfBall({ dimpled: false, radius: 0.28, rimColor: '#fb7185', name: 's2_smooth_ball' });
  s2SmoothBall.position.set(-0.43, 1.24, 1.05);
  stage2.add(s2SmoothBall);

  const s2DimpledBall = createGolfBall({ dimpled: true, radius: 0.28, rimColor: '#22d3ee', name: 's2_dimpled_ball' });
  s2DimpledBall.position.set(0.47, 1.24, 1.05);
  stage2.add(s2DimpledBall);

  const s2VsBadge = createCrispBadge(1.95, 0.68, '#0f172a', '#6ee7b7', [
    { text: 'TRƠN', x: 0.26, y: 0.52, color: '#fb7185', font: '900 104px sans-serif' },
    { text: 'VS', x: 0.5, y: 0.52, color: '#f8fafc', font: '900 82px sans-serif' },
    { text: 'LÕM', x: 0.74, y: 0.52, color: '#22d3ee', font: '900 104px sans-serif' },
  ]);
  s2VsBadge.position.set(0.02, 3.92, -2.55);
  stage2.add(s2VsBadge);

  // Rope barrier & elevated 3-tier grandstand populated with 12 staggered spectators
  stage2.add(createFairwayBarrier(5.4, -0.32, 's2_barrier'));
  stage2.add(createGrandstand({ width: 5.4, night: false, name: 's2_grandstand' }));
  const s2Crowd = createSpectatorPool(stage2, spectatorRegistry, [
    // Tier 1 (y = 0.68, z = -1.25)
    { x: -1.95, y: 0.68, z: -1.25, dir: 1, spec: { bodyType: 'normal', color: '#0284c7', outfit: 'hoodie', hairStyle: 'side_part' } },
    { x: -0.05, y: 0.68, z: -1.25, dir: 1, spec: { bodyType: 'short', color: '#db2777', outfit: 'apron', hairStyle: 'bun' } },
    { x: 1.9, y: 0.68, z: -1.25, dir: -1, spec: { bodyType: 'slim', color: '#16a34a', outfit: 'bomber', hairStyle: 'bob' } },
    // Tier 2 (y = 1.38, z = -1.90) — heads rise cleanly above hero shoulder line
    { x: -2.1, y: 1.38, z: -1.9, dir: 1, spec: { bodyType: 'slim', color: '#be123c', outfit: 'uniform', hairStyle: 'bob' } },
    { x: -1.05, y: 1.38, z: -1.9, dir: 1, spec: { bodyType: 'tall', color: '#ca8a04', outfit: 'bomber', hairStyle: 'spiky' } },
    { x: 0.0, y: 1.38, z: -1.9, dir: -1, spec: { bodyType: 'chubby', color: '#475569', outfit: 'suit_tie', hairStyle: 'side_part' } },
    { x: 1.08, y: 1.38, z: -1.9, dir: -1, spec: { bodyType: 'normal', color: '#0e7490', outfit: 'hoodie', hairStyle: 'curly_crop' } },
    { x: 2.1, y: 1.38, z: -1.9, dir: -1, spec: { bodyType: 'tall', color: '#9333ea', outfit: 'uniform', hairStyle: 'spiky' } },
    // Tier 3 (y = 2.08, z = -2.55)
    { x: -1.62, y: 2.08, z: -2.55, dir: 1, spec: { bodyType: 'normal', color: '#0369a1', outfit: 'suit_tie', hairStyle: 'side_part' } },
    { x: -0.54, y: 2.08, z: -2.55, dir: 1, spec: { bodyType: 'slim', color: '#e11d48', outfit: 'hoodie', hairStyle: 'bun' } },
    { x: 0.56, y: 2.08, z: -2.55, dir: -1, spec: { bodyType: 'normal', color: '#0d9488', outfit: 'bomber', hairStyle: 'curly_crop' } },
    { x: 1.62, y: 2.08, z: -2.55, dir: -1, spec: { bodyType: 'chubby', color: '#b45309', outfit: 'uniform', hairStyle: 'side_part' } },
  ]);

  // =========================================================
  // SHOT 3: FAIRWAY DISTANCE FLAGS (110m CORAL VS 250m CYAN)
  // =========================================================
  const stage3 = new THREE.Group();
  root.add(stage3);
  addCourseBackdrop(stage3, { night: false });

  // Center mowed fairway runway strip
  addOutlinedBox(stage3, 1.85, 0.02, 10.5, '#047857', 0, 0.01, -2.5);
  addOutlinedBox(stage3, 1.55, 0.025, 10.2, '#34d399', 0, 0.016, -2.5);

  const s3Flag110 = createDistanceFlag({ label: '110m', color: '#fb7185', height: 2.05, name: 's3_flag_110' });
  s3Flag110.position.set(-0.62, 0, -0.95);
  stage3.add(s3Flag110);

  const s3Flag250 = createDistanceFlag({ label: '250m', color: '#22d3ee', height: 2.55, name: 's3_flag_250' });
  s3Flag250.position.set(0.55, 0, -4.05);
  stage3.add(s3Flag250);

  // Visible ribbon flight arcs
  const s3CoralCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.36, 0.25, 1.25),
    new THREE.Vector3(-0.5, 1.38, 0.15),
    new THREE.Vector3(-0.58, 0.16, -0.85),
  ]);
  stage3.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(s3CoralCurve, 24, 0.028, 8, false),
      new THREE.MeshBasicMaterial({ color: '#fb7185', transparent: true, opacity: 0.72 })
    )
  );

  const s3CyanCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.36, 0.25, 1.25),
    new THREE.Vector3(0.45, 2.25, -1.1),
    new THREE.Vector3(0.52, 0.22, -3.9),
  ]);
  stage3.add(
    new THREE.Mesh(
      new THREE.TubeGeometry(s3CyanCurve, 32, 0.032, 8, false),
      new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.82 })
    )
  );

  const s3BallSmooth = createGolfBall({ dimpled: false, radius: 0.22, rimColor: '#fb7185', name: 's3_ball_smooth' });
  stage3.add(s3BallSmooth);

  const s3BallDimpled = createGolfBall({ dimpled: true, radius: 0.24, rimColor: '#22d3ee', name: 's3_ball_dimpled' });
  stage3.add(s3BallDimpled);

  const s3Header = createCrispBadge(2.25, 0.74, '#0f172a', '#22d3ee', [
    { text: '110m', x: 0.26, y: 0.52, color: '#fb7185', font: '900 102px sans-serif' },
    { text: 'vs', x: 0.5, y: 0.52, color: '#e2e8f0', font: 'bold 76px sans-serif' },
    { text: '250m', x: 0.74, y: 0.52, color: '#22d3ee', font: '900 102px sans-serif' },
  ]);
  s3Header.position.set(0, 3.45, -2.5);
  stage3.add(s3Header);

  // =========================================================
  // SHOT 4: CLUBMAKER WORKSHOP (WARM TUNGSTEN BENCH + SCUFFED BALL)
  // =========================================================
  const stage4 = new THREE.Group();
  root.add(stage4);

  const s4Floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 26), workshopFloorMat);
  s4Floor.rotation.x = -Math.PI / 2;
  s4Floor.position.set(0, -0.005, 0);
  stage4.add(s4Floor);

  // Warm timber & slate workshop back wall with shelf & antique golf clubs
  addOutlinedBox(stage4, 11.5, 6.2, 0.3, '#44403c', 0, 3.1, -3.2);
  addOutlinedBox(stage4, 4.6, 0.14, 0.6, '#78350f', 0, 2.15, -2.8);
  for (const lx of [-1.8, 1.8]) {
    addCyl(stage4, 0.24, 0.16, 0.22, 10, '#f59e0b', lx, 2.95, -2.7);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), new THREE.MeshBasicMaterial({ color: '#fef08a' }));
    bulb.position.set(lx, 2.82, -2.7);
    stage4.add(bulb);
  }
  // Wooden display clubs mounted diagonally on back wall
  for (let i = 0; i < 3; i++) {
    const club = new THREE.Group();
    addCyl(club, 0.025, 0.032, 1.5, 8, '#92400e', 0, 0, 0);
    addOutlinedBox(club, 0.22, 0.1, 0.09, '#94a3b8', 0.1, -0.72, 0);
    club.rotation.z = -0.35 + i * 0.16;
    club.position.set(-0.7 + i * 0.7, 2.65, -2.85);
    stage4.add(club);
  }

  // Craftsman workbench at (0.05, 0, 0.95) — clear of Tam (-0.65, 2.3) & Minh (0.85, 2.45)
  const s4Bench = new THREE.Group();
  s4Bench.userData.qaKind = 'furniture';
  s4Bench.name = 's4_workbench';
  s4Bench.position.set(0.05, 0, 0.95);
  addOutlinedBox(s4Bench, 2.25, 0.84, 0.85, '#78350f', 0, 0.42, 0);
  addOutlinedBox(s4Bench, 2.38, 0.1, 0.94, '#b45309', 0, 0.89, 0);
  // Steel anvil / dimple die block
  addOutlinedBox(s4Bench, 0.42, 0.18, 0.3, '#64748b', 0.0, 1.03, -0.15);
  // Brass holders for old scuffed ball vs new smooth ball
  addCyl(s4Bench, 0.12, 0.16, 0.12, 12, '#d97706', -0.45, 1.0, 0.12);
  addCyl(s4Bench, 0.12, 0.16, 0.12, 12, '#64748b', 0.48, 1.0, 0.12);
  stage4.add(s4Bench);

  const s4ScuffedBall = createGolfBall({
    dimpled: false,
    scuffed: true,
    radius: 0.32,
    rimColor: '#f59e0b',
    name: 's4_scuffed_ball',
  });
  s4ScuffedBall.position.set(-0.4, 1.36, 1.07);
  stage4.add(s4ScuffedBall);

  const s4NewSmoothBall = createGolfBall({
    dimpled: false,
    scuffed: false,
    radius: 0.3,
    name: 's4_new_smooth_ball',
  });
  s4NewSmoothBall.position.set(0.53, 1.34, 1.07);
  stage4.add(s4NewSmoothBall);

  const s4Hammer = createBrassHammer({ scale: 0.65, name: 's4_bench_hammer' });
  s4Hammer.rotation.z = Math.PI / 2 - 0.15;
  s4Hammer.rotation.y = 0.35;
  s4Hammer.position.set(0.08, 1.18, 0.8);
  stage4.add(s4Hammer);

  const s4Plaque = createCrispBadge(2.45, 0.72, '#1c1917', '#f59e0b', [
    { text: 'BÓNG CŨ XƯỚC > MỚI', x: 0.5, y: 0.52, color: '#fde68a', font: '900 76px sans-serif' },
  ]);
  s4Plaque.position.set(0.05, 2.58, 0.2);
  stage4.add(s4Plaque);

  // =========================================================
  // SHOT 5: AERO TUNNEL ENTRANCE (DEEP INDIGO LAB + TURBINE)
  // =========================================================
  const stage5 = new THREE.Group();
  root.add(stage5);
  addWindTunnelChamber(stage5);

  const s5Turbine = createWindTurbine(1.38);
  s5Turbine.group.position.set(0, 2.1, -1.75);
  s5Turbine.group.rotation.y = Math.PI / 2;
  stage5.add(s5Turbine.group);

  // Dual specimen glass pedestals at (0, 0, 0.98) — clear of Vy (-0.75, 2.35) & Minh (0.85->0.55, 2.4)
  const s5Stand = new THREE.Group();
  s5Stand.userData.qaKind = 'furniture';
  s5Stand.name = 's5_specimen_pedestal';
  s5Stand.position.set(0.0, 0, 0.98);
  addOutlinedBox(s5Stand, 1.48, 0.78, 0.68, '#312e81', 0, 0.39, 0);
  addOutlinedBox(s5Stand, 1.56, 0.08, 0.74, '#22d3ee', 0, 0.82, 0, true);
  addCyl(s5Stand, 0.08, 0.1, 0.24, 12, '#cbd5e1', -0.4, 0.98, 0);
  addCyl(s5Stand, 0.08, 0.1, 0.24, 12, '#cbd5e1', 0.4, 0.98, 0);
  stage5.add(s5Stand);

  const s5BallSmooth = createGolfBall({ dimpled: false, radius: 0.26, rimColor: '#fb7185', name: 's5_smooth' });
  s5BallSmooth.position.set(-0.4, 1.32, 0.98);
  stage5.add(s5BallSmooth);

  const s5BallDimpled = createGolfBall({ dimpled: true, radius: 0.26, rimColor: '#22d3ee', name: 's5_dimpled' });
  s5BallDimpled.position.set(0.4, 1.32, 0.98);
  stage5.add(s5BallDimpled);

  // Control console on far left clear of Vy
  const s5Console = new THREE.Group();
  s5Console.userData.qaKind = 'furniture';
  s5Console.name = 's5_control_console';
  s5Console.position.set(-1.62, 0, 0.72);
  addOutlinedBox(s5Console, 0.72, 1.05, 0.56, '#1e293b', 0, 0.525, 0);
  const s5Scr = createCrispBadge(0.62, 0.42, '#020617', '#22d3ee', [
    { text: 'HẦM GIÓ', x: 0.5, y: 0.52, color: '#67e8f9', font: '900 110px sans-serif' },
  ]);
  s5Scr.position.set(0, 1.28, 0.08);
  s5Console.add(s5Scr);
  stage5.add(s5Console);

  // =========================================================
  // SHOT 6: WIND TUNNEL SMOOTH BALL (CORAL DETACHED TURBULENT WAKE)
  // =========================================================
  const stage6 = new THREE.Group();
  root.add(stage6);
  addWindTunnelChamber(stage6);

  const s6Turbine = createWindTurbine(1.12);
  s6Turbine.group.position.set(-2.05, 1.88, 0.35);
  stage6.add(s6Turbine.group);

  // Test sting pedestal at (0, 0, 0.45) — completely clear of Vy (-0.85, 2.35) & Huy (0.9, 2.45)
  const s6Sting = new THREE.Group();
  s6Sting.userData.qaKind = 'furniture';
  s6Sting.name = 's6_tunnel_sting';
  s6Sting.position.set(0, 0, 0.45);
  addOutlinedBox(s6Sting, 0.78, 0.24, 0.56, '#312e81', 0, 0.12, 0);
  addCyl(s6Sting, 0.055, 0.08, 1.56, 12, '#64748b', 0, 0.9, 0);
  stage6.add(s6Sting);

  const s6Ball = createGolfBall({ dimpled: false, radius: 0.46, rimColor: '#fb7185', name: 's6_smooth_hero' });
  s6Ball.position.set(0, 1.88, 0.45);
  stage6.add(s6Ball);

  // Coral detached airflow streamlines flaring outward + big swirling wake behind smooth ball
  const s6Flows = [
    createStreamlineFlow(
      stage6,
      [
        [-1.85, 2.3, 0.45],
        [-0.7, 2.34, 0.45],
        [-0.08, 2.54, 0.45],
        [0.65, 2.92, 0.52],
        [1.45, 2.62, 0.4],
      ],
      '#fb7185',
      0.036,
      3
    ),
    createStreamlineFlow(
      stage6,
      [
        [-1.85, 1.46, 0.45],
        [-0.7, 1.42, 0.45],
        [-0.08, 1.22, 0.45],
        [0.65, 0.88, 0.52],
        [1.45, 1.15, 0.4],
      ],
      '#fb7185',
      0.036,
      3
    ),
    createStreamlineFlow(
      stage6,
      [
        [-1.85, 1.88, 0.55],
        [-0.85, 1.95, 0.58],
        [-0.12, 2.4, 0.74],
        [0.72, 2.25, 0.65],
        [1.35, 1.78, 0.42],
      ],
      '#fda4af',
      0.028,
      2
    ),
  ];

  // Turbulent coral vortex wake coils behind the smooth ball (x = 0.65..1.45)
  const s6WakeRings = [];
  for (let i = 0; i < 4; i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.26 + i * 0.08, 0.028, 8, 20),
      new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? '#fb7185' : '#f43f5e', transparent: true, opacity: 0.78 })
    );
    ring.position.set(0.7 + i * 0.23, 1.88 + (i % 2 === 0 ? 0.16 : -0.16), 0.48);
    stage6.add(ring);
    s6WakeRings.push(ring);
  }

  const s6DragBadge = createCrispBadge(2.15, 0.74, '#4c0519', '#fb7185', [
    { text: 'LỰC CẢN LỚN', x: 0.5, y: 0.52, color: '#fecdd3', font: '900 108px sans-serif' },
  ]);
  s6DragBadge.position.set(0.22, 3.22, 0.25);
  stage6.add(s6DragBadge);

  // =========================================================
  // SHOT 7: WIND TUNNEL DIMPLED BALL (CYAN LAMINAR HUG + -50% DRAG)
  // =========================================================
  const stage7 = new THREE.Group();
  root.add(stage7);
  addWindTunnelChamber(stage7);

  const s7Turbine = createWindTurbine(1.12);
  s7Turbine.group.position.set(-2.05, 1.88, 0.35);
  stage7.add(s7Turbine.group);

  const s7Sting = new THREE.Group();
  s7Sting.userData.qaKind = 'furniture';
  s7Sting.name = 's7_tunnel_sting';
  s7Sting.position.set(0, 0, 0.45);
  addOutlinedBox(s7Sting, 0.78, 0.24, 0.56, '#312e81', 0, 0.12, 0);
  addCyl(s7Sting, 0.055, 0.08, 1.56, 12, '#64748b', 0, 0.9, 0);
  stage7.add(s7Sting);

  const s7Ball = createGolfBall({ dimpled: true, radius: 0.46, rimColor: '#22d3ee', name: 's7_dimpled_hero' });
  s7Ball.position.set(0, 1.88, 0.45);
  stage7.add(s7Ball);

  // Cyan airflow hugging tightly around the rear hemisphere of the dimpled ball
  const s7Flows = [
    createStreamlineFlow(
      stage7,
      [
        [-1.85, 2.2, 0.45],
        [-0.65, 2.24, 0.45],
        [0.0, 2.4, 0.45],
        [0.48, 2.22, 0.45],
        [0.95, 2.0, 0.45],
        [1.65, 1.94, 0.45],
      ],
      '#22d3ee',
      0.036,
      3
    ),
    createStreamlineFlow(
      stage7,
      [
        [-1.85, 1.56, 0.45],
        [-0.65, 1.52, 0.45],
        [0.0, 1.35, 0.45],
        [0.48, 1.53, 0.45],
        [0.95, 1.75, 0.45],
        [1.65, 1.81, 0.45],
      ],
      '#22d3ee',
      0.036,
      3
    ),
    createStreamlineFlow(
      stage7,
      [
        [-1.85, 1.88, 0.55],
        [-0.65, 1.88, 0.68],
        [0.0, 1.88, 0.96],
        [0.52, 1.88, 0.82],
        [1.1, 1.88, 0.55],
        [1.65, 1.88, 0.46],
      ],
      '#67e8f9',
      0.03,
      3
    ),
  ];

  // Micro boundary-layer cushion rings hugging the dimples
  const s7MicroVortices = [];
  for (let i = 0; i < 6; i++) {
    const ang = -0.8 + i * 0.34;
    const micro = new THREE.Mesh(
      new THREE.TorusGeometry(0.065, 0.015, 6, 14),
      new THREE.MeshBasicMaterial({ color: '#a5f3fc' })
    );
    micro.position.set(Math.sin(ang) * 0.52, 1.88 + Math.cos(ang) * 0.52, 0.48);
    stage7.add(micro);
    s7MicroVortices.push(micro);
  }

  const s7Badge = createCrispBadge(2.2, 0.74, '#083344', '#22d3ee', [
    { text: '-50% CẢN GIÓ', x: 0.5, y: 0.52, color: '#a5f3fc', font: '900 108px sans-serif' },
  ]);
  s7Badge.position.set(0.2, 3.22, 0.25);
  stage7.add(s7Badge);

  // =========================================================
  // SHOT 8: DIMPLE PRESS & MAGNUS LIFT BOOST (WING COMPARISON)
  // =========================================================
  const stage8 = new THREE.Group();
  root.add(stage8);
  addWindTunnelChamber(stage8);

  // Dimple press machine centered cleanly between Minh (-0.75) and Tam (0.85)
  const s8Press = new THREE.Group();
  s8Press.userData.qaKind = 'furniture';
  s8Press.name = 's8_dimple_press';
  s8Press.position.set(-0.34, 0, 0.72);
  addOutlinedBox(s8Press, 0.92, 0.92, 0.68, '#334155', 0, 0.46, 0);
  addOutlinedBox(s8Press, 0.12, 1.55, 0.2, '#475569', -0.38, 1.65, 0);
  addOutlinedBox(s8Press, 0.12, 1.55, 0.2, '#475569', 0.38, 1.65, 0);
  addOutlinedBox(s8Press, 0.98, 0.22, 0.5, '#1e293b', 0, 2.48, 0);
  addCyl(s8Press, 0.16, 0.16, 0.24, 14, '#d97706', 0, 2.24, 0);
  addCyl(s8Press, 0.16, 0.2, 0.14, 14, '#d97706', 0, 1.0, 0);
  stage8.add(s8Press);

  const s8SpinBall = createGolfBall({ dimpled: true, radius: 0.36, rimColor: '#22d3ee', name: 's8_spin_ball' });
  s8SpinBall.position.set(-0.34, 1.68, 0.72);
  stage8.add(s8SpinBall);

  // Upward Magnus lift arrows above spinning ball AND above airfoil wing
  const s8LiftArrows = new THREE.Group();
  s8LiftArrows.position.set(0, 2.08, 0.82);
  for (const ax of [-0.46, -0.34, -0.22, 0.4, 0.56, 0.72]) {
    addCyl(s8LiftArrows, 0.024, 0.024, 0.36, 8, '#22d3ee', ax, 0.18, 0);
    const tip = new THREE.Mesh(
      new THREE.ConeGeometry(0.06, 0.13, 8),
      new THREE.MeshBasicMaterial({ color: '#22d3ee' })
    );
    tip.position.set(ax, 0.4, 0);
    s8LiftArrows.add(tip);
  }
  stage8.add(s8LiftArrows);

  // Airfoil Wing Comparison Stand cleanly positioned in the center-right gap
  const s8WingStand = new THREE.Group();
  s8WingStand.userData.qaKind = 'furniture';
  s8WingStand.name = 's8_airfoil_stand';
  s8WingStand.position.set(0.56, 0, 0.65);
  addOutlinedBox(s8WingStand, 1.02, 0.92, 0.58, '#312e81', 0, 0.46, 0);
  addCyl(s8WingStand, 0.05, 0.07, 0.78, 10, '#94a3b8', 0, 1.3, 0);

  // Sculpted 3D airfoil wing profile elevated cleanly above hero shoulder level
  const wingShape = new THREE.Shape();
  wingShape.moveTo(-0.48, -0.04);
  wingShape.bezierCurveTo(-0.3, 0.24, 0.14, 0.2, 0.52, -0.02);
  wingShape.bezierCurveTo(0.16, -0.08, -0.22, -0.08, -0.48, -0.04);
  const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.36, bevelEnabled: false });
  wingGeo.translate(0, 0, -0.18);
  const wingMesh = new THREE.Mesh(wingGeo, new THREE.MeshLambertMaterial({ color: '#e2e8f0' }));
  wingMesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(wingGeo), inkMat));
  wingMesh.position.set(0, 1.74, 0);
  s8WingStand.add(wingMesh);
  stage8.add(s8WingStand);

  const s8LiftBadge = createCrispBadge(2.2, 0.74, '#083344', '#22d3ee', [
    { text: 'LỰC NÂNG ↑', x: 0.5, y: 0.52, color: '#67e8f9', font: '900 116px sans-serif' },
  ]);
  s8LiftBadge.position.set(0.12, 3.02, 0.2);
  stage8.add(s8LiftBadge);

  // =========================================================
  // SHOT 9: FLOODLIT CHAMPIONSHIP GREEN FINALE + PACKED 3-TIER GRANDSTAND (crowdHint: true)
  // =========================================================
  const stage9 = new THREE.Group();
  root.add(stage9);
  addCourseBackdrop(stage9, { night: true, treeSpreadX: 0.85 });

  // Bright stadium floodlight towers in background left & right
  for (const fx of [-2.85, 2.85]) {
    const tower = new THREE.Group();
    tower.userData.qaKind = 'pole';
    tower.position.set(fx, 0, -3.25);
    addCyl(tower, 0.08, 0.12, 4.4, 8, '#334155', 0, 2.2, 0);
    addOutlinedBox(tower, 1.05, 0.36, 0.24, '#1e293b', 0, 4.35, 0);
    for (let li = -1; li <= 1; li++) {
      addOutlinedBox(tower, 0.26, 0.24, 0.28, '#f8fafc', li * 0.32, 4.35, 0.06, true);
    }
    stage9.add(tower);
  }

  // Championship 250m target pin flag on right green (clear of grandstand & all 4 actors)
  const s9Flag = createDistanceFlag({ label: '250m', color: '#22d3ee', height: 2.35, name: 's9_championship_flag' });
  s9Flag.position.set(1.72, 0, -0.45);
  stage9.add(s9Flag);

  // Scoreboard overhead plaque: 336 LÕM = 250m (cleanly above grandstand top rail)
  const s9Scoreboard = createCrispBadge(2.4, 0.74, '#022c22', '#34d399', [
    { text: '336 LÕM = 250m', x: 0.5, y: 0.52, color: '#6ee7b7', font: '900 104px sans-serif' },
  ]);
  s9Scoreboard.position.set(0, 4.02, -2.55);
  stage9.add(s9Scoreboard);

  // Continuity Callback Display Pedestal at (-1.68, 0, 0.85) — retired smooth ball + brass hammer beside winning dimpled ball!
  const s9CallbackStand = new THREE.Group();
  s9CallbackStand.userData.qaKind = 'furniture';
  s9CallbackStand.name = 's9_callback_display';
  s9CallbackStand.position.set(-1.68, 0, 0.85);
  addOutlinedBox(s9CallbackStand, 1.04, 0.74, 0.54, '#1e293b', 0, 0.37, 0);
  addOutlinedBox(s9CallbackStand, 1.1, 0.07, 0.6, '#34d399', 0, 0.77, 0);
  stage9.add(s9CallbackStand);

  const s9RetiredSmooth = createGolfBall({ dimpled: false, scuffed: true, radius: 0.17, name: 's9_retired_smooth' });
  s9RetiredSmooth.position.set(-1.98, 0.98, 0.85);
  stage9.add(s9RetiredSmooth);

  const s9CallbackHammer = createBrassHammer({ scale: 0.46, name: 's9_callback_hammer' });
  s9CallbackHammer.rotation.z = Math.PI / 2;
  s9CallbackHammer.position.set(-1.62, 0.88, 0.87);
  stage9.add(s9CallbackHammer);

  const s9WinnerDimpled = createGolfBall({ dimpled: true, radius: 0.21, rimColor: '#22d3ee', name: 's9_winner_dimpled' });
  s9WinnerDimpled.position.set(-1.34, 1.02, 0.85);
  stage9.add(s9WinnerDimpled);

  // Huy's golf driver club for the tee-off swing at atRatio: 0.0..0.38
  const s9DriverPivot = new THREE.Group();
  s9DriverPivot.position.set(-0.62, 0.86, 2.25);
  addCyl(s9DriverPivot, 0.018, 0.024, 0.95, 8, '#cbd5e1', 0, -0.45, 0);
  addOutlinedBox(s9DriverPivot, 0.2, 0.1, 0.14, '#0f172a', 0.08, -0.94, 0);
  stage9.add(s9DriverPivot);

  // Flying cyan-arc championship dimpled golf ball arcing toward 250m flag
  const s9FlightCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.5, 0.22, 1.65),
    new THREE.Vector3(0.58, 2.35, 0.45),
    new THREE.Vector3(1.68, 0.42, -0.42),
  ]);
  const s9FlightArc = new THREE.Mesh(
    new THREE.TubeGeometry(s9FlightCurve, 28, 0.03, 8, false),
    new THREE.MeshBasicMaterial({ color: '#22d3ee', transparent: true, opacity: 0.78 })
  );
  stage9.add(s9FlightArc);

  const s9FlyingBall = createGolfBall({ dimpled: true, radius: 0.2, rimColor: '#22d3ee', name: 's9_flying_ball' });
  stage9.add(s9FlyingBall);

  // Rope barrier & elevated floodlit 3-tier stadium grandstand with 12 cheering spectators
  stage9.add(createFairwayBarrier(5.6, -0.35, 's9_barrier'));
  stage9.add(createGrandstand({ width: 5.5, night: true, name: 's9_grandstand' }));
  const s9Crowd = createSpectatorPool(stage9, spectatorRegistry, [
    // Tier 1 (y = 0.68, z = -1.25)
    { x: -1.95, y: 0.68, z: -1.25, dir: 1, spec: { bodyType: 'normal', color: '#0284c7', outfit: 'hoodie', hairStyle: 'side_part' } },
    { x: -0.05, y: 0.68, z: -1.25, dir: 1, spec: { bodyType: 'short', color: '#db2777', outfit: 'apron', hairStyle: 'bun' } },
    { x: 1.9, y: 0.68, z: -1.25, dir: -1, spec: { bodyType: 'slim', color: '#16a34a', outfit: 'bomber', hairStyle: 'bob' } },
    // Tier 2 (y = 1.38, z = -1.90) — visible above heroes' shoulder line across all 3 frames
    { x: -2.15, y: 1.38, z: -1.9, dir: 1, spec: { bodyType: 'slim', color: '#be123c', outfit: 'uniform', hairStyle: 'bob' } },
    { x: -1.08, y: 1.38, z: -1.9, dir: 1, spec: { bodyType: 'tall', color: '#ca8a04', outfit: 'bomber', hairStyle: 'spiky' } },
    { x: 0.0, y: 1.38, z: -1.9, dir: -1, spec: { bodyType: 'chubby', color: '#475569', outfit: 'suit_tie', hairStyle: 'side_part' } },
    { x: 1.08, y: 1.38, z: -1.9, dir: -1, spec: { bodyType: 'normal', color: '#0e7490', outfit: 'hoodie', hairStyle: 'curly_crop' } },
    { x: 2.15, y: 1.38, z: -1.9, dir: -1, spec: { bodyType: 'tall', color: '#9333ea', outfit: 'uniform', hairStyle: 'spiky' } },
    // Tier 3 (y = 2.08, z = -2.55)
    { x: -1.65, y: 2.08, z: -2.55, dir: 1, spec: { bodyType: 'normal', color: '#0369a1', outfit: 'suit_tie', hairStyle: 'side_part' } },
    { x: -0.55, y: 2.08, z: -2.55, dir: 1, spec: { bodyType: 'slim', color: '#e11d48', outfit: 'hoodie', hairStyle: 'bun' } },
    { x: 0.55, y: 2.08, z: -2.55, dir: -1, spec: { bodyType: 'normal', color: '#0d9488', outfit: 'bomber', hairStyle: 'curly_crop' } },
    { x: 1.65, y: 2.08, z: -2.55, dir: -1, spec: { bodyType: 'chubby', color: '#b45309', outfit: 'uniform', hairStyle: 'side_part' } },
  ]);

  return {
    update(t, activeScene, p, liveActors = []) {
      const loc = activeScene.location;

      stage1.visible = loc === 'dawn_tee_challenge';
      stage2.visible = loc === 'fairway_comparison_tee';
      stage3.visible = loc === 'fairway_distance_flags';
      stage4.visible = loc === 'clubmaker_workshop';
      stage5.visible = loc === 'aero_tunnel_entrance';
      stage6.visible = loc === 'wind_tunnel_smooth';
      stage7.visible = loc === 'wind_tunnel_dimpled';
      stage8.visible = loc === 'press_dimple_lab';
      stage9.visible = loc === 'floodlit_green_finale';

      // Palette & lighting variety per shot cluster (strictly distinct from demo_05 warm brick/amber)
      if (loc === 'dawn_tee_challenge' || loc === 'fairway_comparison_tee' || loc === 'fairway_distance_flags') {
        scene.background.set('#a5b4fc');
        scene.fog.color.set('#c7d2fe');
        scene.fog.density = 0.016;
        keyLight.color.set('#e0f2fe');
        keyLight.intensity = 1.46;
      } else if (loc === 'clubmaker_workshop') {
        scene.background.set('#292524');
        scene.fog.color.set('#292524');
        scene.fog.density = 0.015;
        keyLight.color.set('#fde68a');
        keyLight.intensity = 1.65;
      } else if (
        loc === 'aero_tunnel_entrance' ||
        loc === 'wind_tunnel_smooth' ||
        loc === 'wind_tunnel_dimpled' ||
        loc === 'press_dimple_lab'
      ) {
        scene.background.set('#1e1b4b');
        scene.fog.color.set('#1e1b4b');
        scene.fog.density = 0.014;
        keyLight.color.set('#e0f2fe');
        keyLight.intensity = 1.55;
      } else {
        // floodlit_green_finale
        scene.background.set('#0f172a');
        scene.fog.color.set('#0f172a');
        scene.fog.density = 0.012;
        keyLight.color.set('#f8fafc');
        keyLight.intensity = 1.72;
      }

      if (stage1.visible) {
        const hit = p >= 0.55;
        const strikeU = Math.min(1, Math.max(0, (p - 0.32) / 0.23));
        s1HammerPivot.rotation.z = hit ? 0.12 + Math.sin(t * 14) * 0.03 : 0.72 * (1 - strikeU * strikeU);
        s1SmoothBall.visible = !hit;
        s1DimpledBall.visible = hit;
        s1DimpledBall.rotation.y = t * 0.75;
        s1ImpactRing.visible = hit;
        if (hit) {
          const ringScale = 1 + Math.min(0.65, (p - 0.55) * 2.2);
          s1ImpactRing.scale.setScalar(ringScale);
        }
      }

      if (stage2.visible) {
        s2SmoothBall.rotation.y = t * 0.6;
        s2DimpledBall.rotation.y = t * 0.6;
        animateSpectators(s2Crowd, t, 'normal', 'idle');
      }

      if (stage3.visible) {
        const uSmooth = Math.min(1, p / 0.58);
        const uDimple = Math.min(1, p / 0.78);
        s3BallSmooth.position.copy(s3CoralCurve.getPointAt(uSmooth));
        s3BallDimpled.position.copy(s3CyanCurve.getPointAt(uDimple));
        s3BallDimpled.rotation.x -= 0.18;
      }

      if (stage4.visible) {
        s4ScuffedBall.rotation.y = -Math.PI / 2 + Math.sin(t * 0.8) * 0.45;
        s4NewSmoothBall.rotation.y = -t * 0.4;
      }

      if (stage5.visible) {
        s5Turbine.rotor.rotation.x = t * 4.5;
        s5BallSmooth.rotation.y = t * 0.6;
        s5BallDimpled.rotation.y = t * 0.6;
      }

      if (stage6.visible) {
        s6Turbine.rotor.rotation.x = t * 8.5;
        s6Ball.rotation.y = t * 0.4;
        s6Flows.forEach((f) => f.update(t, 0.75));
        s6WakeRings.forEach((ring, i) => {
          ring.rotation.z = t * (3.5 + i) * (i % 2 === 0 ? 1 : -1);
          ring.rotation.x = Math.sin(t * 4 + i) * 0.45;
          ring.scale.setScalar(0.92 + Math.sin(t * 6 + i) * 0.14);
        });
      }

      if (stage7.visible) {
        s7Turbine.rotor.rotation.x = t * 8.5;
        s7Ball.rotation.x = -t * 2.4;
        s7Flows.forEach((f) => f.update(t, 0.85));
        s7MicroVortices.forEach((m, i) => {
          m.rotation.z = t * 9.5 + i;
        });
      }

      if (stage8.visible) {
        s8SpinBall.rotation.x = -t * 5.2;
        s8LiftArrows.position.y = 2.08 + Math.sin(t * 4.5) * 0.08;
      }

      if (stage9.visible) {
        const swingU = Math.min(1, p / 0.35);
        s9DriverPivot.visible = p < 0.52;
        s9DriverPivot.rotation.z = -0.9 + swingU * 1.9;
        const huyLive = liveActors.find((a) => a.id === 'huy');
        if (huyLive) {
          s9DriverPivot.position.set(huyLive.x + 0.25, 0.86, huyLive.z - 0.1);
        }

        const flightU = Math.min(1, Math.max(0, (p - 0.12) / 0.72));
        s9FlyingBall.position.copy(s9FlightCurve.getPointAt(flightU));
        s9FlyingBall.rotation.x = -t * 6;
        s9WinnerDimpled.rotation.y = t * 0.9;
        animateSpectators(s9Crowd, t, 'happy', p >= 0.4 ? 'shock_up' : 'gesture');
      }
    },

    applyCamera(camType, p, t, camera) {
      const track = WORLD_CAMERA_TRACKS[camType] || WORLD_CAMERA_TRACKS.dawn_tee_challenge;
      applySplineCameraTrack(track, p, t, camera);
      for (const c of spectatorRegistry) {
        if (isObjectVisible(c.rig.mesh)) {
          c.rig.mesh.lookAt(camera.position.x, c.rig.mesh.position.y, camera.position.z);
        }
      }
    },
  };
}
