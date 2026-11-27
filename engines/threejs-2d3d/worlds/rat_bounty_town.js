import * as THREE from '/three/three.module.js';
import { applySplineCameraTrack } from '/camera_rig.js';
import { createCharacterRig } from '/characters.js';
import { addCyl, addOutlinedBox, makeBrickTexture, makeWoodTexture } from '/props.js';
import {
  createCrispBadge,
  createDetailedBuilding,
  createLushTree,
  createStreetLamp,
} from '/prefabs.js';

const WORLD_CAMERA_TRACKS = {
  // Shot 1: Warm sunset bakery chaos -> subtle pan right at ~0.62 revealing Mayor Bao with shiny gold coin
  bakery_rat_chaos: {
    pos: [
      [-0.38, 2.38, 10.65],
      [-0.25, 2.34, 10.55],
      [0.08, 2.28, 10.45],
      [0.12, 2.26, 10.45],
    ],
    look: [
      [-0.28, 1.32, 0.55],
      [-0.18, 1.32, 0.55],
      [0.02, 1.34, 0.55],
      [0.05, 1.34, 0.55],
    ],
    fov: [50, 50, 49, 49],
  },

  // Shot 2: Sunlit morning town square -> Bao on timber podium with crisp [RAT = COIN] board & cheering crowd
  town_square_bounty: {
    pos: [
      [-0.22, 2.55, 11.45],
      [0.0, 2.46, 11.15],
      [0.18, 2.4, 10.95],
    ],
    look: [
      [-0.08, 1.36, 0.25],
      [0.0, 1.38, 0.25],
      [0.06, 1.4, 0.25],
    ],
    fov: [50, 49, 49],
  },

  // Shot 3: Daytime alley rat hunt -> townsfolk herding last rats into woven catch-baskets
  alley_rat_hunt: {
    pos: [
      [-0.28, 2.48, 10.75],
      [0.0, 2.38, 10.45],
      [0.24, 2.3, 10.25],
    ],
    look: [
      [-0.1, 1.26, 0.35],
      [0.0, 1.26, 0.35],
      [0.08, 1.26, 0.35],
    ],
    fov: [49, 48, 48],
  },

  // Shot 4: Cozy lantern-lit cellar -> tracking Ti sneaking left->right toward stacked chubby-rat cages
  secret_rat_farm: {
    pos: [
      [-0.55, 2.08, 8.95],
      [-0.15, 2.02, 8.65],
      [0.22, 1.98, 8.45],
    ],
    look: [
      [-0.38, 1.26, 0.25],
      [-0.02, 1.26, 0.2],
      [0.18, 1.26, 0.2],
    ],
    fov: [48, 47, 46],
  },

  // Shot 5: Escalation payout queue -> townsfolk with rat sacks, gold coin mountain, visibly empty treasury chest
  coin_line_explosion: {
    pos: [
      [-0.2, 2.52, 11.55],
      [0.02, 2.42, 11.25],
      [0.2, 2.36, 11.05],
    ],
    look: [
      [-0.05, 1.32, 0.3],
      [0.05, 1.32, 0.3],
      [0.12, 1.32, 0.3],
    ],
    fov: [50, 50, 49],
  },

  // Shot 6: Coral-amber climax -> Red X stamps bounty sign, then cages burst open with 20 surging rats
  bounty_canceled_release: {
    pos: [
      [-0.12, 2.48, 11.15],
      [0.0, 2.36, 10.75],
      [0.1, 2.52, 11.35],
    ],
    look: [
      [-0.04, 1.36, 0.3],
      [0.0, 1.32, 0.35],
      [0.04, 1.36, 0.3],
    ],
    fov: [50, 49, 50],
  },

  // Shot 7: Split-tone town+tech finale -> 10x rat town hall vs BUG = $$$ monitor + all 3 heroes & crowd
  everyday_kpi_finale: {
    pos: [
      [0.0, 2.48, 12.15],
      [0.0, 2.58, 12.35],
      [0.0, 2.72, 12.55],
    ],
    look: [
      [0.0, 1.35, 0.2],
      [0.0, 1.38, 0.15],
      [0.0, 1.4, 0.1],
    ],
    fov: [52, 52, 52],
  },
};

function makeCobblestoneTexture(base = '#9ca3af', mortar = '#6b7280', alt = '#a8a29e') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, 256, 256);
  const rows = 8;
  const cols = 6;
  const rw = 256 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (rw * 0.5);
    for (let col = -1; col <= cols; col++) {
      ctx.fillStyle = (r + col) % 3 === 0 ? alt : base;
      ctx.beginPath();
      ctx.roundRect(col * rw + off + 3, r * rh + 3, rw - 6, rh - 6, 8);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(9, 8);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Cute expressive 3D cartoon Rat (bean/oval gray-brown body, round pink ears,
 * shiny dark eyes, pink nose, and long curved pink tail — NO floating emoji).
 */
function createRat({ chubby = false, scale = 1, furColor = '#78716c' } = {}) {
  const g = new THREE.Group();
  const furMat = new THREE.MeshLambertMaterial({ color: furColor });
  const pinkMat = new THREE.MeshLambertMaterial({ color: '#f9a8d4' });
  const noseMat = new THREE.MeshLambertMaterial({ color: '#f472b6' });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });

  // Plump oval body resting cleanly on ground (feet at y = 0)
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), furMat);
  body.scale.set(chubby ? 1.5 : 1.32, chubby ? 1.15 : 0.88, chubby ? 1.28 : 0.9);
  body.position.set(0, chubby ? 0.145 : 0.115, 0);
  g.add(body);

  // Cute tapered head + pink snout
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), furMat);
  head.scale.set(1.22, 0.95, 0.96);
  head.position.set(chubby ? 0.165 : 0.145, chubby ? 0.175 : 0.135, 0);
  g.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), noseMat);
  nose.position.set(chubby ? 0.275 : 0.252, chubby ? 0.168 : 0.132, 0);
  g.add(nose);

  // Round pink ears + shiny dark eyes
  for (const side of [-1, 1]) {
    const earOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.018, 12), furMat);
    earOuter.rotation.z = Math.PI / 2 - 0.25;
    earOuter.rotation.y = side * 0.35;
    earOuter.position.set(chubby ? 0.115 : 0.105, chubby ? 0.255 : 0.215, side * 0.068);
    g.add(earOuter);

    const earInner = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.021, 12), pinkMat);
    earInner.rotation.copy(earOuter.rotation);
    earInner.position.copy(earOuter.position);
    earInner.position.x += 0.004;
    g.add(earInner);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
    eye.position.set(chubby ? 0.215 : 0.195, chubby ? 0.198 : 0.158, side * 0.052);
    g.add(eye);
  }

  // Four tiny pink feet anchored at y >= 0
  for (const [fx, fz] of [[0.09, -0.065], [0.09, 0.065], [-0.09, -0.07], [-0.09, 0.07]]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), pinkMat);
    foot.scale.set(1.4, 0.55, 0.9);
    foot.position.set(fx, 0.014, fz);
    g.add(foot);
  }

  // Long curved pink tail
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.15, chubby ? 0.11 : 0.09, 0),
    new THREE.Vector3(-0.26, 0.09, 0.05),
    new THREE.Vector3(-0.36, 0.14, -0.04),
    new THREE.Vector3(-0.44, 0.2, 0.03),
  ]);
  const tailGeo = new THREE.TubeGeometry(tailCurve, 12, 0.014, 6, false);
  const tail = new THREE.Mesh(tailGeo, pinkMat);
  g.add(tail);

  g.scale.setScalar(scale);
  return g;
}

/** Woven bread/catch basket (qaKind = 'furniture') */
function createWovenBasket({ withBread = false, width = 0.52, height = 0.36, name = 'basket' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'furniture';
  g.name = name;

  const r = width * 0.5;
  addCyl(g, r * 1.05, r * 0.82, height, 14, '#d97706', 0, height / 2, 0);
  addCyl(g, r * 1.1, r * 1.06, 0.06, 14, '#92400e', 0, height + 0.02, 0);
  addCyl(g, r * 0.92, r * 0.92, 0.04, 12, '#78350f', 0, height - 0.02, 0);

  if (withBread) {
    for (let i = 0; i < 3; i++) {
      const loaf = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.07, 0.22, 6, 8),
        new THREE.MeshLambertMaterial({ color: i === 1 ? '#f59e0b' : '#eab308' })
      );
      loaf.rotation.z = 0.65 + i * 0.15;
      loaf.rotation.y = i * 0.7;
      loaf.position.set(-0.08 + i * 0.08, height + 0.09, (i - 1) * 0.05);
      g.add(loaf);
    }
  }
  return g;
}

/** Draw crisp stylized cartoon rat icon onto a 2D canvas context */
function drawVectorRatIcon(ctx, cx, cy, size, fill = '#64748b') {
  ctx.save();
  ctx.translate(cx, cy);
  const s = size / 100;
  ctx.scale(s, s);

  // Curved pink tail
  ctx.strokeStyle = '#f472b6';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-36, 14);
  ctx.bezierCurveTo(-68, 22, -74, -18, -50, -28);
  ctx.stroke();

  // Body
  ctx.fillStyle = fill;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.ellipse(-2, 10, 38, 25, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.beginPath();
  ctx.ellipse(30, 4, 22, 16, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Round pink ear
  ctx.fillStyle = '#f9a8d4';
  ctx.beginPath();
  ctx.arc(18, -14, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eye & pink nose
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(36, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f472b6';
  ctx.beginPath();
  ctx.arc(52, 7, 5.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/** Draw crisp shiny gold coin icon onto a 2D canvas context */
function drawVectorGoldCoin(ctx, cx, cy, r) {
  ctx.save();
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#92400e';
  ctx.font = `900 ${Math.round(r * 1.1)}px "Avenir Next", "SF Pro Display", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('1', cx, cy + 3);
  ctx.restore();
}

/** Create vector [RAT ICON = GOLD COIN] signboard */
function createRatCoinBoard(width = 2.1, height = 0.92) {
  return createCrispBadge(width, height, '#fef3c7', '#92400e', [
    { text: '=', x: 0.5, y: 0.52, color: '#78350f', font: '900 170px sans-serif' },
  ], (ctx, w, h) => {
    drawVectorRatIcon(ctx, w * 0.27, h * 0.52, h * 0.62, '#64748b');
    drawVectorGoldCoin(ctx, w * 0.73, h * 0.5, h * 0.31);
  });
}

/** Wooden slatted breeding/release cage with optional hinged front doors & rats inside */
function createWoodenCage({ width = 1.12, height = 0.76, depth = 0.68, openable = false, name = 'wood_cage' } = {}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'furniture';
  g.name = name;

  const woodDark = '#78350f';
  const woodMid = '#92400e';
  // Bottom & top frames
  addOutlinedBox(g, width, 0.06, depth, woodDark, 0, 0.03, 0);
  addOutlinedBox(g, width, 0.06, depth, woodDark, 0, height - 0.03, 0);
  // Corner posts
  for (const px of [-width / 2 + 0.04, width / 2 - 0.04]) {
    for (const pz of [-depth / 2 + 0.04, depth / 2 - 0.04]) {
      addOutlinedBox(g, 0.07, height, 0.07, woodDark, px, height / 2, pz);
    }
  }
  // Back wall slats
  addOutlinedBox(g, width - 0.08, height - 0.1, 0.04, woodMid, 0, height / 2, -depth / 2 + 0.03);
  // Side slats
  for (const sx of [-width / 2 + 0.03, width / 2 - 0.03]) {
    for (let bar = -1; bar <= 1; bar++) {
      addOutlinedBox(g, 0.03, height - 0.1, 0.04, woodMid, sx, height / 2, bar * (depth * 0.22));
    }
  }

  let leftDoor = null;
  let rightDoor = null;
  const doorW = (width - 0.14) / 2;
  if (openable) {
    leftDoor = new THREE.Group();
    leftDoor.position.set(-width / 2 + 0.06, 0, depth / 2 - 0.03);
    addOutlinedBox(leftDoor, doorW, 0.05, 0.04, '#b45309', doorW / 2, 0.1, 0);
    addOutlinedBox(leftDoor, doorW, 0.05, 0.04, '#b45309', doorW / 2, height - 0.1, 0);
    for (let bi = 0; bi < 3; bi++) {
      addOutlinedBox(leftDoor, 0.035, height - 0.14, 0.035, '#d97706', 0.08 + bi * (doorW * 0.34), height / 2, 0);
    }
    g.add(leftDoor);

    rightDoor = new THREE.Group();
    rightDoor.position.set(width / 2 - 0.06, 0, depth / 2 - 0.03);
    addOutlinedBox(rightDoor, doorW, 0.05, 0.04, '#b45309', -doorW / 2, 0.1, 0);
    addOutlinedBox(rightDoor, doorW, 0.05, 0.04, '#b45309', -doorW / 2, height - 0.1, 0);
    for (let bi = 0; bi < 3; bi++) {
      addOutlinedBox(rightDoor, 0.035, height - 0.14, 0.035, '#d97706', -0.08 - bi * (doorW * 0.34), height / 2, 0);
    }
    g.add(rightDoor);
  } else {
    // Fixed front cage bars with open visibility between slats
    const count = 6;
    for (let bi = 0; bi < count; bi++) {
      const bx = -width * 0.38 + (bi / (count - 1)) * (width * 0.76);
      addOutlinedBox(g, 0.032, height - 0.12, 0.032, '#b45309', bx, height / 2, depth / 2 - 0.03);
    }
  }

  return { group: g, leftDoor, rightDoor };
}

/** Burlap grain/rat sack */
function createBurlapSack(color = '#d6b37c', scale = 1) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8),
    new THREE.MeshLambertMaterial({ color })
  );
  body.scale.set(1.0, 1.32, 0.9);
  body.position.set(0, 0.22, 0);
  g.add(body);
  addCyl(g, 0.08, 0.11, 0.09, 8, '#a16207', 0, 0.43, 0);
  g.scale.setScalar(scale);
  return g;
}

/** Create crowd pool (NEVER reusing hero outfits: apron, hoodie+cap, or brown suit_tie) */
function createCrowdPool(parent, registry, specs) {
  return specs.map((item) => {
    const rig = createCharacterRig(parent, item.spec);
    rig.mesh.scale.setScalar(item.scale ?? 0.9);
    rig.setPosition(item.x, item.y ?? 0.0, item.z);
    if (item.carrySack) {
      const sack = createBurlapSack('#c29b61', 0.78);
      sack.position.set(item.dir >= 0 ? 0.34 : -0.34, 0.25, 0.06);
      rig.mesh.add(sack);
    }
    if (item.carryCage) {
      const miniCage = createWoodenCage({ width: 0.42, height: 0.32, depth: 0.3, name: 'hand_rat_cage' });
      miniCage.group.userData.qaKind = undefined; // small held prop, not floor furniture
      const insideRat = createRat({ scale: 0.55 });
      insideRat.position.set(0, 0.05, 0);
      miniCage.group.add(insideRat);
      miniCage.group.position.set(item.dir >= 0 ? 0.36 : -0.36, 0.38, 0.08);
      rig.mesh.add(miniCage.group);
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

function addTownBackdrop(parent, { square = false } = {}) {
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(36, 30),
    new THREE.MeshLambertMaterial({
      map: square
        ? makeCobblestoneTexture('#d6d3d1', '#78716c', '#e7e5e4')
        : makeCobblestoneTexture('#a8a29e', '#57534e', '#9ca3af'),
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, -0.005, 1.0);
  parent.add(ground);

  const townHall = createDetailedBuilding({
    w: 4.8,
    h: 3.7,
    d: 3.4,
    wallColor: '#fef3c7',
    roofColor: '#b45309',
    awningColor: '#0f766e',
    hasClockTower: true,
  });
  townHall.position.set(0, 0, -5.8);
  parent.add(townHall);

  const leftHouse = createDetailedBuilding({
    w: 3.8,
    h: 3.5,
    d: 3.4,
    wallColor: '#b4533c',
    roofColor: '#7c2d12',
    awningColor: '#d97706',
    useBrick: true,
  });
  leftHouse.position.set(-4.8, 0, -4.6);
  parent.add(leftHouse);

  const rightHouse = createDetailedBuilding({
    w: 3.8,
    h: 3.6,
    d: 3.4,
    wallColor: '#fde68a',
    roofColor: '#9a3412',
    awningColor: '#dc2626',
  });
  rightHouse.position.set(4.8, 0, -4.6);
  parent.add(rightHouse);

  for (const [tx, tz, sc] of [[-2.7, -4.2, 0.92], [2.7, -4.2, 0.95]]) {
    const tree = createLushTree(sc);
    tree.position.set(tx, 0, tz);
    parent.add(tree);
  }
  for (const [lx, lz] of [[-2.4, -2.5], [2.4, -2.5]]) {
    const lamp = createStreetLamp();
    lamp.position.set(lx, 0, lz);
    if (lx > 0) lamp.rotation.y = Math.PI;
    parent.add(lamp);
  }
}

export function createWorld(scene, keyLight) {
  const root = new THREE.Group();
  scene.add(root);

  const crowdRegistry = [];

  // =========================================================
  // SHOT 1: BAKERY RAT CHAOS (WARM SUNSET BRICK BAKERY + RATS + CROWD)
  // =========================================================
  const stage1 = new THREE.Group();
  root.add(stage1);

  const s1Floor = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 28),
    new THREE.MeshLambertMaterial({ map: makeCobblestoneTexture('#a8a29e', '#57534e', '#b8b2aa') })
  );
  s1Floor.rotation.x = -Math.PI / 2;
  s1Floor.position.set(0, -0.005, 1.0);
  stage1.add(s1Floor);

  // Warm terracotta brick bakery storefront behind Chi & Bao
  const bakery = createDetailedBuilding({
    w: 5.2,
    h: 3.8,
    d: 3.6,
    wallColor: '#c2410c',
    roofColor: '#7c2d12',
    awningColor: '#dc2626',
    useBrick: true,
  });
  bakery.position.set(-0.4, 0, -3.9);
  stage1.add(bakery);

  // Striped red-and-cream awning accent & crisp bakery bread emblem
  for (let ai = -2; ai <= 2; ai++) {
    addOutlinedBox(stage1, 0.38, 0.2, 0.56, ai % 2 === 0 ? '#dc2626' : '#fef3c7', -0.4 + ai * 0.4, 1.48, -1.85);
  }
  const bakerySign = createCrispBadge(1.85, 0.7, '#fef3c7', '#92400e', [
    { text: 'TIỆM BÁNH', x: 0.56, y: 0.52, color: '#7c2d12', font: '900 104px sans-serif' },
  ], (ctx, w, h) => {
    // Crisp croissant/bread silhouette icon on left
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(w * 0.16, h * 0.52, w * 0.08, h * 0.24, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  });
  bakerySign.position.set(-0.4, 2.42, -2.02);
  stage1.add(bakerySign);

  const s1SideLeft = createDetailedBuilding({ w: 3.6, h: 3.4, d: 3.4, wallColor: '#fde68a', roofColor: '#9a3412', awningColor: '#0f766e' });
  s1SideLeft.position.set(-5.0, 0, -3.7);
  stage1.add(s1SideLeft);
  const s1SideRight = createDetailedBuilding({ w: 3.6, h: 3.6, d: 3.4, wallColor: '#fed7aa', roofColor: '#9a3412', awningColor: '#b45309' });
  s1SideRight.position.set(4.5, 0, -3.7);
  stage1.add(s1SideRight);

  const s1Lamp = createStreetLamp();
  s1Lamp.position.set(2.35, 0, -1.8);
  s1Lamp.rotation.y = Math.PI;
  stage1.add(s1Lamp);
  const s1Tree = createLushTree(0.95);
  s1Tree.position.set(2.85, 0, -3.6);
  stage1.add(s1Tree);

  // Bread baskets in front of bakery porch (z = 0.55..0.85, >= 1.5m clear of Chi at z=2.35)
  const s1Baskets = [
    createWovenBasket({ withBread: true, name: 'bakery_basket_1' }),
    createWovenBasket({ withBread: true, name: 'bakery_basket_2' }),
    createWovenBasket({ withBread: true, name: 'bakery_basket_3' }),
  ];
  s1Baskets[0].position.set(-1.7, 0, 0.55);
  s1Baskets[1].position.set(-0.95, 0, 0.72);
  s1Baskets[2].position.set(-0.15, 0, 0.55);
  s1Baskets.forEach((b) => stage1.add(b));

  // Shiny round gold coin badge held cleanly beside Bao at p >= 0.60 (transparent card so zero square box!)
  const baoCoinReveal = createCrispBadge(0.46, 0.46, 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', [], (ctx, w, h) => {
    drawVectorGoldCoin(ctx, w * 0.5, h * 0.5, h * 0.42);
  });
  baoCoinReveal.position.set(0.4, 0.94, 2.55);
  baoCoinReveal.visible = false;
  stage1.add(baoCoinReveal);

  // 10 animated street rats scurrying across cobblestones
  const s1Rats = [];
  for (let i = 0; i < 10; i++) {
    const rat = createRat({ chubby: false, scale: 0.88 + (i % 3) * 0.08 });
    stage1.add(rat);
    s1Rats.push({
      mesh: rat,
      baseX: -2.0 + (i % 5) * 0.88,
      baseZ: 0.95 + Math.floor(i / 5) * 0.65,
      speed: 1.5 + (i % 4) * 0.45,
      dir: i % 2 === 0 ? 1 : -1,
      phase: i * 0.9,
    });
  }

  // 7 staggered townsfolk reacting to rats (unique outfits distinct from heroes, clear of Chi & Bao)
  const s1Crowd = createCrowdPool(stage1, crowdRegistry, [
    { x: -1.85, z: -0.55, dir: 1, spec: { bodyType: 'normal', color: '#475569', outfit: 'sweater', hairStyle: 'side_part' } },
    { x: -1.78, z: 1.32, dir: 1, spec: { bodyType: 'slim', color: '#6366f1', outfit: 'cardigan', hairStyle: 'bob_clip' } },
    { x: -0.45, z: -0.35, dir: 1, spec: { bodyType: 'tall', color: '#0369a1', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x: 0.25, z: 1.15, dir: -1, spec: { bodyType: 'chubby', color: '#9333ea', outfit: 'sweater', hairStyle: 'curly_crop' } },
    { x: 1.25, z: -0.65, dir: -1, spec: { bodyType: 'short', color: '#be123c', outfit: 'cardigan', hairStyle: 'bob' } },
    { x: 1.65, z: 1.25, dir: -1, spec: { bodyType: 'normal', color: '#15803d', outfit: 'bomber', hasCap: true, capColor: '#1e293b' } },
    { x: 0.15, z: -0.95, dir: 1, spec: { bodyType: 'normal', color: '#0284c7', outfit: 'uniform', hairStyle: 'side_part' } },
  ]);

  // =========================================================
  // SHOT 2: TOWN SQUARE BOUNTY (TIMBER PODIUM + [RAT = COIN] + CROWD)
  // =========================================================
  const stage2 = new THREE.Group();
  root.add(stage2);
  addTownBackdrop(stage2, { square: true });

  // Timber speaking podium right IN FRONT of Bao (z=2.66, depth=0.38 -> min.z=2.47, >0.15m clear of Bao at z=2.25!)
  const podium = new THREE.Group();
  podium.userData.qaKind = 'furniture';
  podium.name = 'town_podium';
  podium.position.set(0.0, 0.0, 2.66);
  addOutlinedBox(podium, 1.02, 0.16, 0.44, '#78350f', 0, 0.08, 0);
  addOutlinedBox(podium, 0.84, 0.68, 0.36, '#92400e', 0, 0.5, 0);
  addOutlinedBox(podium, 0.94, 0.08, 0.42, '#b45309', 0, 0.86, 0);
  stage2.add(podium);

  // Crisp vector [RAT ICON = GOLD COIN] notice board mounted clearly above Bao's head
  const s2SignPost = addCyl(stage2, 0.05, 0.06, 2.2, 8, '#78350f', 0, 1.1, -0.35);
  void s2SignPost;
  const s2BountyBoard = createRatCoinBoard(2.25, 0.96);
  s2BountyBoard.position.set(0, 2.68, -0.3);
  stage2.add(s2BountyBoard);

  // 8 cheering townsfolk staggered behind & beside heroes
  const s2Crowd = createCrowdPool(stage2, crowdRegistry, [
    { x: -1.95, z: 0.25, dir: 1, spec: { bodyType: 'normal', color: '#334155', outfit: 'sweater', hairStyle: 'side_part' } },
    { x: -1.55, z: -0.95, dir: 1, spec: { bodyType: 'slim', color: '#4f46e5', outfit: 'cardigan', hairStyle: 'bob_clip' } },
    { x: -0.78, z: -1.05, dir: 1, spec: { bodyType: 'tall', color: '#0284c7', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x: -0.65, z: 0.55, dir: 1, spec: { bodyType: 'short', color: '#b91c1c', outfit: 'sweater', hairStyle: 'curly_crop' } },
    { x: 0.65, z: 0.55, dir: -1, spec: { bodyType: 'normal', color: '#15803d', outfit: 'bomber', hasCap: true, capColor: '#1e293b' } },
    { x: 0.82, z: -1.05, dir: -1, spec: { bodyType: 'chubby', color: '#9333ea', outfit: 'cardigan', hairStyle: 'bob' } },
    { x: 1.58, z: -0.9, dir: -1, spec: { bodyType: 'normal', color: '#0e7490', outfit: 'uniform', hairStyle: 'side_part' } },
    { x: 1.92, z: 0.35, dir: -1, spec: { bodyType: 'slim', color: '#be123c', outfit: 'sweater', hairStyle: 'curly_crop' } },
  ]);

  // =========================================================
  // SHOT 3: ALLEY RAT HUNT (WOVEN CATCH-BASKETS + STREET CLEARS AS p -> 1)
  // =========================================================
  const stage3 = new THREE.Group();
  root.add(stage3);
  addTownBackdrop(stage3, { square: false });

  // Woven catch-baskets on alley cobblestones (z=0.55..0.85, well clear of Chi z=2.45 & Bao z=2.3)
  const s3Baskets = [
    createWovenBasket({ withBread: false, width: 0.56, height: 0.42, name: 'catch_basket_1' }),
    createWovenBasket({ withBread: false, width: 0.56, height: 0.42, name: 'catch_basket_2' }),
    createWovenBasket({ withBread: false, width: 0.56, height: 0.42, name: 'catch_basket_3' }),
  ];
  s3Baskets[0].position.set(-1.35, 0, 0.72);
  s3Baskets[1].position.set(-0.05, 0, 0.52);
  s3Baskets[2].position.set(1.25, 0, 0.75);
  s3Baskets.forEach((b) => stage3.add(b));

  // Last 3 wild street rats fleeing into baskets so street clears cleanly by p = 0.7
  const s3Rats = [
    { mesh: createRat({ chubby: false, scale: 0.92 }), startX: -1.65, startZ: 1.7, target: s3Baskets[0].position },
    { mesh: createRat({ chubby: false, scale: 0.88 }), startX: 0.25, startZ: 1.65, target: s3Baskets[1].position },
    { mesh: createRat({ chubby: false, scale: 0.94 }), startX: 0.95, startZ: 1.45, target: s3Baskets[2].position },
  ];
  s3Rats.forEach((r) => stage3.add(r.mesh));

  // Clean street badge appearing once alley is rat-free (p >= 0.72)
  const s3CleanBadge = createCrispBadge(1.45, 0.62, '#ecfdf5', '#16a34a', [
    { text: '0 CHUỘT', x: 0.58, y: 0.52, color: '#15803d', font: '900 105px sans-serif' },
  ], (ctx, w, h) => {
    ctx.strokeStyle = '#16a34a';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.1, h * 0.52);
    ctx.lineTo(w * 0.17, h * 0.68);
    ctx.lineTo(w * 0.28, h * 0.32);
    ctx.stroke();
  });
  s3CleanBadge.position.set(0, 2.55, -0.4);
  s3CleanBadge.visible = false;
  stage3.add(s3CleanBadge);

  // 7 townsfolk chasing & celebrating
  const s3Crowd = createCrowdPool(stage3, crowdRegistry, [
    { x: -1.85, z: 0.05, dir: 1, spec: { bodyType: 'normal', color: '#475569', outfit: 'sweater', hairStyle: 'side_part' } },
    { x: -1.1, z: -0.75, dir: 1, spec: { bodyType: 'slim', color: '#6366f1', outfit: 'cardigan', hairStyle: 'bob_clip' } },
    { x: -0.45, z: 1.15, dir: -1, spec: { bodyType: 'tall', color: '#0284c7', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x: 0.35, z: -0.55, dir: 1, spec: { bodyType: 'chubby', color: '#9333ea', outfit: 'sweater', hairStyle: 'curly_crop' } },
    { x: 0.85, z: 1.1, dir: -1, spec: { bodyType: 'short', color: '#be123c', outfit: 'cardigan', hairStyle: 'bob' } },
    { x: 1.72, z: 0.15, dir: -1, spec: { bodyType: 'normal', color: '#15803d', outfit: 'bomber', hasCap: true, capColor: '#1e293b' } },
    { x: 1.55, z: -0.95, dir: -1, spec: { bodyType: 'normal', color: '#0369a1', outfit: 'uniform', hairStyle: 'side_part' } },
  ]);

  // =========================================================
  // SHOT 4: SECRET RAT FARM (WARM LANTERN BARN CELLAR + 18 CHUBBY RATS)
  // =========================================================
  const stage4 = new THREE.Group();
  root.add(stage4);

  const barnFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 22),
    new THREE.MeshLambertMaterial({ map: makeWoodTexture('#6b3614', '#451a03') })
  );
  barnFloor.rotation.x = -Math.PI / 2;
  barnFloor.position.set(0, -0.005, 0.5);
  stage4.add(barnFloor);

  // Cozy warm-oak wooden barn cellar walls & timber support beams
  const barnWoodMat = new THREE.MeshLambertMaterial({ map: makeWoodTexture('#7c3f18', '#4a230b') });
  addOutlinedBox(stage4, 14, 5.2, 0.3, barnWoodMat, 0, 2.6, -2.1);
  addOutlinedBox(stage4, 0.3, 5.2, 10, barnWoodMat, -4.4, 2.6, 1.0);
  addOutlinedBox(stage4, 0.3, 5.2, 10, barnWoodMat, 4.4, 2.6, 1.0);
  for (const bx of [-3.2, -1.1, 1.1, 3.2]) {
    addOutlinedBox(stage4, 0.24, 5.2, 0.24, '#5c2d10', bx, 2.6, -1.85);
  }
  addOutlinedBox(stage4, 14, 0.28, 0.35, '#5c2d10', 0, 3.35, -0.4);

  // Warm hanging amber lanterns (open glowing glass core with thin dark top/bottom caps!)
  for (const [lx, lz] of [[-1.35, 0.6], [1.35, 0.6], [0, -0.8]]) {
    addCyl(stage4, 0.02, 0.02, 0.9, 6, '#1c1917', lx, 3.35, lz);
    addOutlinedBox(stage4, 0.32, 0.06, 0.32, '#451a03', lx, 2.9, lz);
    addOutlinedBox(stage4, 0.24, 0.3, 0.24, '#fef08a', lx, 2.72, lz, true);
    addOutlinedBox(stage4, 0.32, 0.06, 0.32, '#451a03', lx, 2.54, lz);
  }

  // Stacked wooden breeding cages (2 columns x 3 tiers = 6 cages) at z=0.05 (2.3m behind Ti at z=2.35!)
  const s4FarmRats = [];
  const cageCols = [-0.95, 0.95];
  const cageTiers = [0.0, 0.82, 1.64];
  cageCols.forEach((cx, ci) => {
    cageTiers.forEach((cy, tiIdx) => {
      const cage = createWoodenCage({ width: 1.48, height: 0.76, depth: 0.74, openable: false, name: `farm_cage_${ci}_${tiIdx}` });
      cage.group.position.set(cx, cy, 0.05);
      stage4.add(cage.group);

      // 3 fat chubby rats inside each cage = 18 chubby rats!
      for (let ri = 0; ri < 3; ri++) {
        const rx = -0.42 + ri * 0.42;
        const rat = createRat({
          chubby: true,
          scale: 1.04 + ((ri + ci) % 2) * 0.14,
          furColor: ri % 2 === 0 ? '#a8a29e' : '#9ca3af',
        });
        rat.position.set(cx + rx, cy + 0.06, 0.08 + ((ri % 2) - 0.5) * 0.12);
        rat.rotation.y = (ri % 2 === 0 ? 0.35 : Math.PI - 0.35);
        stage4.add(rat);
        s4FarmRats.push({
          mesh: rat,
          baseY: cy + 0.06,
          baseRot: rat.rotation.y,
          phase: ci * 2.1 + tiIdx * 1.4 + ri * 0.8,
        });
      }
    });
  });

  // Grain sacks & golden grain bucket placed cleanly at x=0.95, z=1.15 (inside frame & 1.2m clear of Ti!)
  const grainProps = new THREE.Group();
  grainProps.userData.qaKind = 'furniture';
  grainProps.name = 'grain_sacks_and_bucket';
  grainProps.position.set(0.95, 0, 1.15);
  grainProps.add(createBurlapSack('#d6b37c', 1.12));
  const sack2 = createBurlapSack('#c29b61', 0.92);
  sack2.position.set(-0.32, 0, 0.12);
  grainProps.add(sack2);
  // Wooden grain bucket filled with golden grain
  addCyl(grainProps, 0.21, 0.16, 0.34, 12, '#92400e', 0.38, 0.17, 0.14);
  addCyl(grainProps, 0.18, 0.18, 0.06, 12, '#facc15', 0.38, 0.33, 0.14);
  stage4.add(grainProps);

  // 2 extra plump rats nibbling beside grain sacks
  for (let gi = 0; gi < 2; gi++) {
    const rat = createRat({ chubby: true, scale: 1.16, furColor: '#a8a29e' });
    rat.position.set(0.18 + gi * 0.34, 0, 1.32);
    rat.rotation.y = 0.2;
    stage4.add(rat);
    s4FarmRats.push({ mesh: rat, baseY: 0, baseRot: 0.2, phase: gi * 1.7 });
  }

  // =========================================================
  // SHOT 5: COIN LINE EXPLOSION (PAYOUT QUEUE + GOLD STACKS + EMPTY CHEST)
  // =========================================================
  const stage5 = new THREE.Group();
  root.add(stage5);
  addTownBackdrop(stage5, { square: true });

  // Payout table (x=-0.05, z=1.25, clear of Ti at (-1.15, 2.55) & Bao at (0.95, 2.25))
  const payoutTable = new THREE.Group();
  payoutTable.userData.qaKind = 'furniture';
  payoutTable.name = 'payout_table';
  payoutTable.position.set(-0.05, 0, 1.25);
  addOutlinedBox(payoutTable, 1.55, 0.78, 0.74, '#78350f', 0, 0.39, 0);
  addOutlinedBox(payoutTable, 1.65, 0.08, 0.82, '#b45309', 0, 0.8, 0);
  // Glittering gold coin cylinder stacks on right half of table
  const coinStacks = [
    [0.12, 0.38], [0.34, 0.52], [0.54, 0.32], [0.24, 0.46], [0.46, 0.44],
  ];
  coinStacks.forEach(([cx, ch], idx) => {
    const coinCol = addCyl(payoutTable, 0.085, 0.085, ch, 14, '#facc15', cx, 0.84 + ch / 2, (idx % 2 === 0 ? 0.1 : -0.1));
    void coinCol;
  });
  // Burlap rat sacks piled on left half of table
  const tableSack = createBurlapSack('#c29b61', 0.82);
  tableSack.position.set(-0.46, 0.84, 0.02);
  payoutTable.add(tableSack);
  stage5.add(payoutTable);

  // Open visibly EMPTY dark-wood treasury chest beside Bao (x=1.55, z=1.58, clear of Bao at (0.95, 2.25))
  const emptyChest = new THREE.Group();
  emptyChest.userData.qaKind = 'furniture';
  emptyChest.name = 'empty_treasury_chest';
  emptyChest.position.set(1.55, 0, 1.58);
  emptyChest.rotation.y = -0.35;
  // Hollow chest box (4 walls + dark recessed floor so empty interior reads clearly!)
  addOutlinedBox(emptyChest, 0.76, 0.08, 0.52, '#451a03', 0, 0.04, 0);
  addOutlinedBox(emptyChest, 0.76, 0.42, 0.06, '#451a03', 0, 0.25, -0.23);
  addOutlinedBox(emptyChest, 0.76, 0.32, 0.06, '#451a03', 0, 0.2, 0.23);
  addOutlinedBox(emptyChest, 0.06, 0.42, 0.52, '#451a03', -0.35, 0.25, 0);
  addOutlinedBox(emptyChest, 0.06, 0.42, 0.52, '#451a03', 0.35, 0.25, 0);
  // Dark empty interior floor plate + gold rim trim
  addOutlinedBox(emptyChest, 0.62, 0.03, 0.38, '#1c1917', 0, 0.09, 0);
  addOutlinedBox(emptyChest, 0.78, 0.06, 0.07, '#ca8a04', 0, 0.36, 0.23);
  // Open hinged chest lid tilted back
  const chestLid = new THREE.Group();
  chestLid.position.set(0, 0.46, -0.23);
  chestLid.rotation.x = -1.75;
  addOutlinedBox(chestLid, 0.76, 0.14, 0.52, '#78350f', 0, 0.07, 0.23);
  addOutlinedBox(chestLid, 0.78, 0.05, 0.54, '#ca8a04', 0, 0.14, 0.23);
  emptyChest.add(chestLid);
  stage5.add(emptyChest);

  const emptyBadge = createCrispBadge(0.95, 0.48, '#fef2f2', '#dc2626', [
    { text: '0 VÀNG', x: 0.5, y: 0.52, color: '#b91c1c', font: '900 112px sans-serif' },
  ]);
  emptyBadge.position.set(1.55, 1.38, 1.45);
  stage5.add(emptyBadge);

  // 8 staggered townsfolk queued holding brown rat sacks & cages
  const s5Crowd = createCrowdPool(stage5, crowdRegistry, [
    { x: -1.85, z: 1.45, dir: 1, carrySack: true, spec: { bodyType: 'normal', color: '#475569', outfit: 'sweater', hairStyle: 'side_part' } },
    { x: -1.65, z: 0.45, dir: 1, carryCage: true, spec: { bodyType: 'slim', color: '#6366f1', outfit: 'cardigan', hairStyle: 'bob_clip' } },
    { x: -1.25, z: -0.45, dir: 1, carrySack: true, spec: { bodyType: 'tall', color: '#0369a1', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x: -0.65, z: -0.85, dir: 1, carryCage: true, spec: { bodyType: 'chubby', color: '#9333ea', outfit: 'sweater', hairStyle: 'curly_crop' } },
    { x: 0.05, z: -1.05, dir: -1, carrySack: true, spec: { bodyType: 'short', color: '#be123c', outfit: 'cardigan', hairStyle: 'bob' } },
    { x: 0.75, z: -0.95, dir: -1, carryCage: true, spec: { bodyType: 'normal', color: '#15803d', outfit: 'bomber', hasCap: true, capColor: '#1e293b' } },
    { x: 1.45, z: -0.55, dir: -1, carrySack: true, spec: { bodyType: 'normal', color: '#0e7490', outfit: 'uniform', hairStyle: 'side_part' } },
    { x: -2.15, z: -0.95, dir: 1, carryCage: true, spec: { bodyType: 'slim', color: '#0284c7', outfit: 'sweater', hairStyle: 'curly_crop' } },
  ]);

  // =========================================================
  // SHOT 6: BOUNTY CANCELED & 20-RAT RELEASE (CORAL-AMBER CLIMAX)
  // =========================================================
  const stage6 = new THREE.Group();
  root.add(stage6);
  addTownBackdrop(stage6, { square: true });

  addCyl(stage6, 0.05, 0.06, 2.2, 8, '#78350f', 0, 1.1, -0.4);
  const s6BountyBoard = createRatCoinBoard(2.25, 0.96);
  s6BountyBoard.position.set(0, 2.68, -0.35);
  stage6.add(s6BountyBoard);

  // Giant red X cancellation stamp overlay on [RAT = COIN] sign
  const s6CancelX = createCrispBadge(2.35, 1.05, 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', [], (ctx, w, h) => {
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 42;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.22, h * 0.16);
    ctx.lineTo(w * 0.78, h * 0.84);
    ctx.moveTo(w * 0.78, h * 0.16);
    ctx.lineTo(w * 0.22, h * 0.84);
    ctx.stroke();
  });
  s6CancelX.position.set(0, 2.68, -0.31);
  stage6.add(s6CancelX);

  // 3 openable wooden cages at z=0.68 (clear of Ti z=2.45 & Bao z=2.3)
  const s6Cages = [-1.15, 0.0, 1.15].map((cx, ci) => {
    const c = createWoodenCage({ width: 0.96, height: 0.72, depth: 0.62, openable: true, name: `release_cage_${ci}` });
    c.group.position.set(cx, 0, 0.68);
    stage6.add(c.group);
    return c;
  });

  // 20 animated 3D rats surging out when cage doors swing open at p >= 0.45
  const s6Rats = [];
  for (let i = 0; i < 20; i++) {
    const cageIdx = i % 3;
    const cx = [-1.15, 0.0, 1.15][cageIdx];
    const rat = createRat({
      chubby: i % 3 === 0,
      scale: 0.86 + (i % 4) * 0.08,
      furColor: i % 2 === 0 ? '#78716c' : '#64748b',
    });
    stage6.add(rat);
    s6Rats.push({
      mesh: rat,
      startX: cx + ((i % 5) - 2) * 0.14,
      startZ: 0.62 + (i % 2) * 0.12,
      endX: -2.0 + (i / 19) * 4.0 + Math.sin(i * 1.7) * 0.25,
      endZ: 1.55 + (i % 4) * 0.38,
      phase: i * 0.65,
    });
  }

  // 7 angry townsfolk (clear of center signpost pole at x=0)
  const s6Crowd = createCrowdPool(stage6, crowdRegistry, [
    { x: -1.85, z: -0.35, dir: 1, spec: { bodyType: 'normal', color: '#475569', outfit: 'sweater', hairStyle: 'side_part' } },
    { x: -1.25, z: -0.95, dir: 1, spec: { bodyType: 'slim', color: '#6366f1', outfit: 'cardigan', hairStyle: 'bob_clip' } },
    { x: -0.48, z: -0.85, dir: 1, spec: { bodyType: 'tall', color: '#0369a1', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x: 0.48, z: -0.85, dir: -1, spec: { bodyType: 'chubby', color: '#9333ea', outfit: 'sweater', hairStyle: 'curly_crop' } },
    { x: 1.25, z: -0.95, dir: -1, spec: { bodyType: 'short', color: '#be123c', outfit: 'cardigan', hairStyle: 'bob' } },
    { x: 1.85, z: -0.35, dir: -1, spec: { bodyType: 'normal', color: '#15803d', outfit: 'bomber', hasCap: true, capColor: '#1e293b' } },
    { x: -0.85, z: -1.3, dir: 1, spec: { bodyType: 'normal', color: '#0e7490', outfit: 'uniform', hairStyle: 'side_part' } },
  ]);

  // =========================================================
  // SHOT 7: EVERYDAY KPI FINALE (SPLIT TOWN 10x VS TECH BUG = $$$)
  // =========================================================
  const stage7 = new THREE.Group();
  root.add(stage7);

  const s7Floor = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 24),
    new THREE.MeshLambertMaterial({ map: makeCobblestoneTexture('#e2e8f0', '#cbd5e1', '#f1f5f9') })
  );
  s7Floor.rotation.x = -Math.PI / 2;
  s7Floor.position.set(0, -0.005, 0.5);
  stage7.add(s7Floor);

  // Split backdrop wall: Left warm terracotta-coral / Right cool emerald-slate
  addOutlinedBox(stage7, 7.6, 5.8, 0.26, '#fee2e2', -3.85, 2.9, -3.4);
  addOutlinedBox(stage7, 7.6, 5.8, 0.26, '#ecfdf5', 3.85, 2.9, -3.4);
  addOutlinedBox(stage7, 0.16, 5.8, 0.32, '#0f172a', 0.0, 2.9, -3.35);

  // Left floor zone highlight + miniature Town Hall + 10x rat swarm
  addOutlinedBox(stage7, 2.9, 0.015, 3.8, '#fecaca', -1.55, 0.005, 0.25);
  const miniHall = createDetailedBuilding({
    w: 2.3,
    h: 1.75,
    d: 1.7,
    wallColor: '#fef3c7',
    roofColor: '#b45309',
    awningColor: '#dc2626',
    hasClockTower: false,
  });
  miniHall.scale.setScalar(0.56);
  miniHall.position.set(-1.55, 0, -0.85);
  stage7.add(miniHall);

  const s7LeftRats = [];
  for (let i = 0; i < 8; i++) {
    const rat = createRat({ chubby: i % 2 === 0, scale: 0.85 });
    const rx = -2.15 + (i % 4) * 0.42;
    const rz = 0.05 + Math.floor(i / 4) * 0.48;
    rat.position.set(rx, 0, rz);
    stage7.add(rat);
    s7LeftRats.push({ mesh: rat, baseX: rx, baseZ: rz, phase: i * 0.8 });
  }

  const badge10x = createCrispBadge(1.65, 0.84, '#fef2f2', '#dc2626', [
    { text: '10x', x: 0.68, y: 0.52, color: '#b91c1c', font: '900 185px sans-serif' },
  ], (ctx, w, h) => {
    drawVectorRatIcon(ctx, w * 0.26, h * 0.54, h * 0.62, '#64748b');
  });
  badge10x.position.set(-1.55, 3.05, -2.55);
  stage7.add(badge10x);

  // Right floor zone + crisp 3D monitor prop with vector BUG = $$$ counter
  addOutlinedBox(stage7, 2.9, 0.015, 3.8, '#bbf7d0', 1.55, 0.005, 0.25);
  const monitorKiosk = new THREE.Group();
  monitorKiosk.userData.qaKind = 'furniture';
  monitorKiosk.name = 'kpi_bug_monitor';
  monitorKiosk.position.set(1.55, 0, -0.55);
  addOutlinedBox(monitorKiosk, 1.45, 0.72, 0.68, '#334155', 0, 0.36, 0);
  addOutlinedBox(monitorKiosk, 1.52, 0.06, 0.74, '#10b981', 0, 0.75, 0);
  // Monitor neck & crisp dark bezel
  addOutlinedBox(monitorKiosk, 0.24, 0.34, 0.14, '#1e293b', 0, 0.94, -0.08);
  addOutlinedBox(monitorKiosk, 1.72, 1.06, 0.12, '#0f172a', 0, 1.55, -0.05);
  const monitorScreen = createCrispBadge(1.56, 0.9, '#022c22', '#34d399', [
    { text: 'BUG = $$$', x: 0.58, y: 0.52, color: '#6ee7b7', font: '900 120px sans-serif' },
  ], (ctx, w, h) => {
    // Minimal vector bug glyph on left of screen
    ctx.fillStyle = '#f87171';
    ctx.strokeStyle = '#fecaca';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.ellipse(w * 0.16, h * 0.52, w * 0.055, h * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (const ly of [0.38, 0.52, 0.66]) {
      ctx.beginPath();
      ctx.moveTo(w * 0.08, h * ly);
      ctx.lineTo(w * 0.24, h * ly);
      ctx.stroke();
    }
  });
  monitorScreen.position.set(0, 1.55, 0.02);
  monitorKiosk.add(monitorScreen);
  stage7.add(monitorKiosk);

  const badgeBugHeader = createCrispBadge(1.85, 0.84, '#ecfdf5', '#16a34a', [
    { text: 'BUG = $$$', x: 0.5, y: 0.52, color: '#15803d', font: '900 132px sans-serif' },
  ]);
  badgeBugHeader.position.set(1.55, 3.05, -2.55);
  stage7.add(badgeBugHeader);

  // 6 background townsfolk safely staggered in clear lanes (unobstructed monitor, town hall, and Bao's head)
  const s7Crowd = createCrowdPool(stage7, crowdRegistry, [
    { x: -2.05, z: 1.25, dir: 1, spec: { bodyType: 'normal', color: '#475569', outfit: 'sweater', hairStyle: 'side_part' } },
    { x: -0.58, z: 1.15, dir: 1, spec: { bodyType: 'slim', color: '#6366f1', outfit: 'cardigan', hairStyle: 'bob_clip' } },
    { x: -0.52, z: -1.75, dir: 1, spec: { bodyType: 'tall', color: '#0369a1', outfit: 'polo_lanyard', hairStyle: 'spiky' } },
    { x: 0.52, z: -1.75, dir: -1, spec: { bodyType: 'chubby', color: '#9333ea', outfit: 'sweater', hairStyle: 'curly_crop' } },
    { x: 0.58, z: 1.15, dir: -1, spec: { bodyType: 'short', color: '#be123c', outfit: 'cardigan', hairStyle: 'bob' } },
    { x: 2.05, z: 1.25, dir: -1, spec: { bodyType: 'normal', color: '#15803d', outfit: 'bomber', hasCap: true, capColor: '#1e293b' } },
  ]);

  function animateCrowd(list, t, emotion, armPose) {
    list.forEach((c, idx) => {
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
    update(t, activeScene, p, liveActors = []) {
      const loc = activeScene.location;

      stage1.visible = loc === 'bakery_rat_chaos';
      stage2.visible = loc === 'town_square_bounty';
      stage3.visible = loc === 'alley_rat_hunt';
      stage4.visible = loc === 'secret_rat_farm';
      stage5.visible = loc === 'coin_line_explosion';
      stage6.visible = loc === 'bounty_canceled_release';
      stage7.visible = loc === 'everyday_kpi_finale';

      // Palette & mood lighting per shot
      if (loc === 'bakery_rat_chaos') {
        scene.background.set('#fb923c');
        scene.fog.color.set('#fdba74');
        keyLight.color.set('#ffedd5');
        keyLight.intensity = 1.52;
      } else if (loc === 'secret_rat_farm') {
        scene.background.set('#1c1917');
        scene.fog.color.set('#1c1917');
        keyLight.color.set('#fde68a');
        keyLight.intensity = 1.75;
      } else if (loc === 'bounty_canceled_release') {
        scene.background.set('#fb7185');
        scene.fog.color.set('#fda4af');
        keyLight.color.set('#fed7aa');
        keyLight.intensity = 1.55;
      } else if (loc === 'everyday_kpi_finale') {
        scene.background.set('#f1f5f9');
        scene.fog.color.set('#e2e8f0');
        keyLight.color.set('#ffffff');
        keyLight.intensity = 1.4;
      } else {
        scene.background.set('#7dd3fc');
        scene.fog.color.set('#e0f2fe');
        keyLight.color.set('#fffbeb');
        keyLight.intensity = 1.48;
      }

      if (stage1.visible) {
        s1Rats.forEach((r) => {
          const stride = Math.sin(t * r.speed + r.phase);
          r.mesh.position.set(r.baseX + stride * 0.55, Math.abs(Math.sin(t * 9 + r.phase)) * 0.04, r.baseZ + Math.cos(t * 2 + r.phase) * 0.14);
          r.mesh.rotation.y = Math.cos(t * r.speed + r.phase) >= 0 ? 0 : Math.PI;
        });
        const baoLive = liveActors.find((a) => a.id === 'bao');
        if (baoLive && p >= 0.6) {
          baoCoinReveal.visible = true;
          baoCoinReveal.position.set(baoLive.x - 0.42, 0.96 + Math.sin(t * 4) * 0.04, baoLive.z + 0.12);
          const pop = Math.min(1, (p - 0.6) / 0.12);
          baoCoinReveal.scale.setScalar(pop);
        } else {
          baoCoinReveal.visible = false;
        }
        animateCrowd(s1Crowd, t, 'worried', 'shock_up');
      }

      if (stage2.visible) {
        animateCrowd(s2Crowd, t, 'happy', 'gesture');
      }

      if (stage3.visible) {
        // Last 3 rats scurry into catch-baskets during p=0..0.68, leaving street clear by p=0.72+
        const huntU = Math.min(1, p / 0.68);
        s3Rats.forEach((r, idx) => {
          r.mesh.visible = p < 0.72;
          if (r.mesh.visible) {
            const x = r.startX + (r.target.x - r.startX) * huntU;
            const z = r.startZ + (r.target.z - r.startZ) * huntU;
            const hop = Math.sin(huntU * Math.PI) * 0.42 + Math.abs(Math.sin(t * 11 + idx)) * 0.04;
            r.mesh.position.set(x, hop, z);
            r.mesh.rotation.y = Math.atan2(-(r.target.z - r.startZ), r.target.x - r.startX);
          }
        });
        s3CleanBadge.visible = p >= 0.72;
        animateCrowd(s3Crowd, t, 'happy', p < 0.68 ? 'walk' : 'gesture');
      }

      if (stage4.visible) {
        s4FarmRats.forEach((r) => {
          r.mesh.position.y = r.baseY + Math.abs(Math.sin(t * 5 + r.phase)) * 0.025;
          r.mesh.rotation.y = r.baseRot + Math.sin(t * 2.5 + r.phase) * 0.25;
        });
      }

      if (stage5.visible) {
        animateCrowd(s5Crowd, t, 'happy', 'idle');
      }

      if (stage6.visible) {
        const released = p >= 0.45;
        s6CancelX.visible = true;
        const stampScale = Math.min(1, p / 0.18);
        s6CancelX.scale.setScalar(0.85 + 0.15 * stampScale);

        const doorAngle = released ? Math.min(1.65, (p - 0.45) * 8.5) : 0;
        s6Cages.forEach((c) => {
          c.leftDoor.rotation.y = -doorAngle;
          c.rightDoor.rotation.y = doorAngle;
        });

        const surgeU = released ? Math.min(1, (p - 0.45) / 0.5) : 0;
        s6Rats.forEach((r, idx) => {
          if (!released) {
            r.mesh.position.set(r.startX + Math.sin(t * 6 + r.phase) * 0.04, 0.06, r.startZ);
            r.mesh.rotation.y = Math.sin(t * 4 + r.phase) * 0.4;
          } else {
            const x = r.startX + (r.endX - r.startX) * surgeU + Math.sin(t * 7 + r.phase) * 0.08;
            const z = r.startZ + (r.endZ - r.startZ) * surgeU;
            const hop = Math.abs(Math.sin(t * 10 + idx)) * 0.06;
            r.mesh.position.set(x, hop, z);
            r.mesh.rotation.y = Math.atan2(-(r.endZ - r.startZ), r.endX - r.startX);
          }
        });

        animateCrowd(s6Crowd, t, 'angry', released ? 'shock_up' : 'gesture');
      }

      if (stage7.visible) {
        s7LeftRats.forEach((r) => {
          r.mesh.position.set(r.baseX + Math.sin(t * 3.5 + r.phase) * 0.14, Math.abs(Math.sin(t * 8 + r.phase)) * 0.025, r.baseZ);
          r.mesh.rotation.y = Math.cos(t * 3.5 + r.phase) >= 0 ? 0 : Math.PI;
        });
        animateCrowd(s7Crowd, t, 'worried', 'idle');
      }
    },

    applyCamera(camType, p, t, camera) {
      const track = WORLD_CAMERA_TRACKS[camType] || WORLD_CAMERA_TRACKS.bakery_rat_chaos;
      applySplineCameraTrack(track, p, t, camera);
      for (const c of crowdRegistry) {
        if (isObjectVisible(c.rig.mesh)) {
          c.rig.mesh.lookAt(camera.position.x, c.rig.mesh.position.y, camera.position.z);
        }
      }
    },
  };
}
