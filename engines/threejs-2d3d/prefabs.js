import * as THREE from 'three';
import { addCyl, addOutlinedBox, makeBrickTexture } from '/props.js';

/**
 * Clean high-DPI rounded architectural plaque / minimal numeric badge.
 * Only for compact diegetic icons/numbers (avoid walls of text).
 */
export function createCrispBadge(width, height, bg, border, lines = [], customDraw = null) {
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = Math.round((1024 * height) / width);
  const ctx = c.getContext('2d');
  const r = 34;

  ctx.clearRect(0, 0, c.width, c.height);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(10, 10, c.width - 20, c.height - 20, r);
  ctx.fill();

  ctx.strokeStyle = border;
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.roundRect(10, 10, c.width - 20, c.height - 20, r);
  ctx.stroke();

  if (typeof customDraw === 'function') {
    customDraw(ctx, c.width, c.height);
  }

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const line of lines) {
    ctx.fillStyle = line.color;
    ctx.font = line.font.replace('sans-serif', '"Avenir Next", "SF Pro Display", "Segoe UI", sans-serif');
    ctx.fillText(line.text, line.x != null ? line.x * c.width : c.width / 2, line.y * c.height);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return new THREE.Mesh(
    new THREE.PlaneGeometry(width, height),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );
}

/**
 * Stylized multi-part car with sloped hood/windshield, wheel rims, bumpers & glowing lights.
 */
export function createStyledCar(color = '#ef4444', isTaxi = false) {
  const g = new THREE.Group();
  g.userData.qaKind = 'vehicle';

  // Lower chassis + silver front/rear bumpers
  addOutlinedBox(g, 1.48, 0.28, 0.8, color, 0, 0.25, 0);
  addOutlinedBox(g, 0.08, 0.12, 0.82, '#cbd5e1', 0.76, 0.18, 0);
  addOutlinedBox(g, 0.08, 0.12, 0.82, '#cbd5e1', -0.76, 0.18, 0);

  // Sculpted upper cabin + sloped windshield wedge
  addOutlinedBox(g, 0.72, 0.28, 0.68, isTaxi ? '#fef08a' : color, -0.08, 0.53, 0);
  const cabinGeo = new THREE.CylinderGeometry(0.32, 0.44, 0.66, 4);
  const cabinMat = new THREE.MeshLambertMaterial({ color: '#bae6fd' });
  const glassBand = addOutlinedBox(g, 0.75, 0.18, 0.64, '#bae6fd', -0.07, 0.51, 0);
  void cabinGeo;
  void cabinMat;
  void glassBand;

  // Front windshield glass slope
  const hoodSlope = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.26, 0.64),
    new THREE.MeshPhysicalMaterial({ color: '#bae6fd', roughness: 0.08, metalness: 0.1, clearcoat: 1.0 })
  );
  hoodSlope.position.set(0.28, 0.46, 0);
  hoodSlope.rotation.z = -0.58;
  hoodSlope.castShadow = true;
  g.add(hoodSlope);

  // Side mirrors + Taxi roof sign
  for (const sz of [-0.42, 0.42]) {
    addOutlinedBox(g, 0.1, 0.07, 0.08, color, 0.22, 0.42, sz);
  }
  if (isTaxi) {
    addOutlinedBox(g, 0.26, 0.11, 0.34, '#facc15', -0.08, 0.73, 0, true);
  }

  // Tires + crisp silver hubcap rims
  for (const wx of [-0.46, 0.46]) {
    for (const wz of [-0.41, 0.41]) {
      const tire = addCyl(g, 0.17, 0.17, 0.11, 14, '#0f172a', wx, 0.17, wz);
      tire.rotation.x = Math.PI / 2;
      const rim = addCyl(g, 0.09, 0.09, 0.125, 10, '#e2e8f0', wx, 0.17, wz);
      rim.rotation.x = Math.PI / 2;
    }
  }

  // Headlights + Brake lights
  for (const lz of [-0.25, 0.25]) {
    addOutlinedBox(g, 0.05, 0.1, 0.15, '#fef9c3', 0.75, 0.27, lz, true);
    addOutlinedBox(g, 0.05, 0.1, 0.15, '#ef4444', -0.75, 0.27, lz, true);
  }
  return g;
}

/**
 * Multi-story detailed townhouse with pitched roof, glowing framed windows, front door & awning.
 */
export function createDetailedBuilding({
  w = 4.2,
  h = 3.8,
  d = 3.8,
  wallColor = '#fef3c7',
  roofColor = '#b45309',
  awningColor = '#dc2626',
  useBrick = false,
  hasClockTower = false,
}) {
  const g = new THREE.Group();
  g.userData.qaKind = 'building';
  const mat = useBrick ? new THREE.MeshLambertMaterial({ map: makeBrickTexture(wallColor, '#f1f5f9') }) : wallColor;

  // Main facade + stone plinth base
  addOutlinedBox(g, w, h, d, mat, 0, h / 2, 0);
  addOutlinedBox(g, w + 0.12, 0.35, d + 0.12, '#64748b', 0, 0.175, 0);

  // Pitched triangular gable roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-w / 2 - 0.25, 0);
  roofShape.lineTo(0, 1.35);
  roofShape.lineTo(w / 2 + 0.25, 0);
  roofShape.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofShape, { depth: d + 0.4, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2 });
  roofGeo.translate(0, h, -(d + 0.4) / 2);
  const roofMesh = new THREE.Mesh(roofGeo, new THREE.MeshStandardMaterial({ color: roofColor, roughness: 0.72, metalness: 0.06 }));
  roofMesh.castShadow = true;
  roofMesh.receiveShadow = true;
  g.add(roofMesh);

  // Chimney
  addOutlinedBox(g, 0.48, 0.9, 0.48, '#78350f', w * 0.26, h + 1.1, -0.3);

  // Glowing framed windows on front (+Z & -Z)
  for (const fz of [d / 2 + 0.03, -d / 2 - 0.03]) {
    for (const wx of [-w * 0.26, w * 0.26]) {
      for (const wy of [h * 0.42, h * 0.76]) {
        addOutlinedBox(g, 0.76, 0.82, 0.06, '#334155', wx, wy, fz);
        addOutlinedBox(g, 0.62, 0.68, 0.075, '#fef08a', wx, wy, fz, true);
        addOutlinedBox(g, 0.84, 0.08, 0.12, '#cbd5e1', wx, wy - 0.43, fz);
      }
    }
  }

  // Front wooden door + striped awning on +Z
  addOutlinedBox(g, 0.86, 1.35, 0.08, '#78350f', 0, 0.68, d / 2 + 0.03);
  addOutlinedBox(g, 1.8, 0.22, 0.55, awningColor, 0, 1.62, d / 2 + 0.25);

  if (hasClockTower) {
    addOutlinedBox(g, 1.5, 1.9, 1.5, '#fef3c7', 0, h + 1.8, 0);
    addOutlinedBox(g, 1.75, 0.25, 1.75, '#991b1b', 0, h + 2.85, 0);
    const dial = addCyl(g, 0.42, 0.42, 0.12, 16, '#ffffff', 0, h + 1.9, 0.76);
    dial.rotation.x = Math.PI / 2;
  }

  return g;
}

/**
 * Multi-layered organic stylized tree (flared trunk + clustered shaded foliage spheres).
 */
export function createLushTree(scale = 1) {
  const g = new THREE.Group();
  g.userData.qaKind = 'tree';
  addCyl(g, 0.14, 0.24, 1.48, 12, '#6b3e26', 0, 0.74, 0, { roughness: 0.9, metalness: 0.0 });
  const clusters = [
    [0, 1.98, 0, 0.8, '#2d7a47'],
    [-0.46, 1.74, 0.22, 0.58, '#1e5f36'],
    [0.46, 1.78, -0.16, 0.6, '#369155'],
    [0.06, 2.42, 0.1, 0.55, '#4eb068'],
    [-0.22, 2.15, -0.34, 0.48, '#256c3d'],
  ];
  for (const [cx, cy, cz, r, col] of clusters) {
    const sph = new THREE.Mesh(
      new THREE.IcosahedronGeometry(r, 2),
      new THREE.MeshStandardMaterial({ color: col, roughness: 0.82, metalness: 0.02 })
    );
    sph.position.set(cx, cy, cz);
    sph.scale.set(1.04, 0.92, 1.0);
    sph.castShadow = true;
    sph.receiveShadow = true;
    g.add(sph);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Curved classic streetlamp with HDR glowing warm lantern bulb */
export function createStreetLamp() {
  const g = new THREE.Group();
  g.userData.qaKind = 'pole';
  const ironMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.38, metalness: 0.78 });
  addCyl(g, 0.11, 0.15, 0.35, 12, ironMat, 0, 0.175, 0);
  addCyl(g, 0.055, 0.085, 3.2, 12, ironMat, 0, 1.6, 0);
  addOutlinedBox(g, 0.62, 0.075, 0.075, ironMat, 0.28, 3.16, 0);
  addCyl(g, 0.16, 0.22, 0.12, 12, ironMat, 0.55, 3.18, 0);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.145, 16, 14),
    new THREE.MeshStandardMaterial({
      color: '#fff7d6',
      emissive: '#fbbf24',
      emissiveIntensity: 2.2,
      roughness: 0.2,
      toneMapped: false,
    })
  );
  bulb.position.set(0.55, 3.0, 0);
  g.add(bulb);
  return g;
}

export function createTrafficLightPole(activeColor = 'red') {
  const g = new THREE.Group();
  g.userData.qaKind = 'pole';
  addCyl(g, 0.08, 0.1, 3.6, 8, '#1e293b', 0, 1.8, 0);
  addOutlinedBox(g, 1.38, 0.12, 0.12, '#1e293b', 0.64, 3.5, 0);
  addOutlinedBox(g, 0.34, 0.84, 0.28, '#0f172a', 1.15, 3.1, 0);
  const specs = [
    { y: 3.35, on: activeColor === 'red', col: '#ef4444', dim: '#450a0a' },
    { y: 3.1, on: activeColor === 'yellow', col: '#facc15', dim: '#422006' },
    { y: 2.85, on: activeColor === 'green', col: '#22c55e', dim: '#052e16' },
  ];
  for (const s of specs) {
    const m = new THREE.Mesh(
      new THREE.SphereGeometry(0.105, 10, 10),
      new THREE.MeshBasicMaterial({ color: s.on ? s.col : s.dim })
    );
    m.position.set(1.15, s.y, 0.15);
    g.add(m);
    const back = m.clone();
    back.position.z = -0.15;
    g.add(back);
  }
  return g;
}
