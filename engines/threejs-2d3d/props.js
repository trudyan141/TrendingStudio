import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/**
 * Cinema-grade beveled box helper (replaces legacy hard 1px EdgesGeometry wireframes
 * with specular-catching RoundedBoxGeometry + PBR MeshStandardMaterial + real shadows).
 */
export function addOutlinedBox(parent, w, h, d, colorOrMat, x, y, z, emissive = false, opts = {}) {
  const mat =
    typeof colorOrMat === 'string'
      ? emissive
        ? new THREE.MeshStandardMaterial({
            color: colorOrMat,
            emissive: colorOrMat,
            emissiveIntensity: opts.emissiveIntensity ?? 1.45,
            roughness: 0.3,
            metalness: 0.05,
            toneMapped: false,
          })
        : new THREE.MeshStandardMaterial({
            color: colorOrMat,
            roughness: opts.roughness ?? 0.68,
            metalness: opts.metalness ?? 0.08,
          })
      : colorOrMat;

  const minDim = Math.min(w, h, d);
  const useBevel = opts.bevel !== false && minDim >= 0.03;
  const radius = useBevel ? Math.min(opts.radius ?? 0.035, minDim * 0.24) : 0;
  const geo = useBevel
    ? new RoundedBoxGeometry(w, h, d, 2, radius)
    : new THREE.BoxGeometry(w, h, d);

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.castShadow ?? !emissive;
  mesh.receiveShadow = opts.receiveShadow ?? !emissive;
  parent.add(mesh);
  return mesh;
}

export function addCyl(parent, rt, rb, h, segs, color, x, y, z, opts = {}) {
  const geo = new THREE.CylinderGeometry(rt, rb, h, Math.max(segs, 14));
  const mat =
    typeof color === 'string'
      ? new THREE.MeshStandardMaterial({
          color,
          roughness: opts.roughness ?? 0.55,
          metalness: opts.metalness ?? 0.18,
        })
      : color;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = opts.receiveShadow ?? true;
  parent.add(mesh);
  return mesh;
}

/** Procedural Canvas Textures for realistic cartoon-3D surfaces */
export function makeWoodTexture(base = '#9a6b42', grain = '#7c502b') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = grain;
  ctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 32) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y);
    ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.06)';
    ctx.fillRect((y * 3) % 180, y + 6, 80, 12);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeBrickTexture(brick = '#b4533c', mortar = '#e7dccb') {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = mortar;
  ctx.fillRect(0, 0, 256, 256);
  const bh = 32;
  const bw = 64;
  for (let row = 0; row < 8; row++) {
    const offset = row % 2 === 0 ? 0 : bw / 2;
    for (let col = -1; col < 5; col++) {
      ctx.fillStyle = row % 3 === 0 ? '#a84a34' : brick;
      ctx.fillRect(col * bw + offset + 3, row * bh + 3, bw - 6, bh - 6);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeSidewalkTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 4;
  for (let i = 0; i <= 256; i += 64) {
    ctx.strokeRect(i, 0, 64, 256);
    ctx.strokeRect(0, i, 256, 64);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCashBillTexture() {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 80;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#4ade80';
  ctx.fillRect(0, 0, 160, 80);
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 148, 68);
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(62, 0, 36, 80); // Cash strap band
  ctx.fillStyle = '#14532d';
  ctx.font = 'bold 26px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('500K', 80, 48);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Recognizable Dual-Antenna WiFi Router with glowing signal arcs & speed badge */
export function createDetailedWifiRouter(scale = 1) {
  const g = new THREE.Group();
  // Base body
  addOutlinedBox(g, 0.9, 0.16, 0.55, '#f8fafc', 0, 0.08, 0);
  // Front LED bar
  addOutlinedBox(g, 0.78, 0.06, 0.04, '#1e293b', 0, 0.08, 0.27);
  const led1 = addOutlinedBox(g, 0.09, 0.04, 0.05, '#22c55e', -0.24, 0.08, 0.28, true);
  const led2 = addOutlinedBox(g, 0.09, 0.04, 0.05, '#ef4444', -0.06, 0.08, 0.28, true);
  const led3 = addOutlinedBox(g, 0.09, 0.04, 0.05, '#ef4444', 0.12, 0.08, 0.28, true);

  // Two angled black antennas
  for (const ax of [-0.3, 0.3]) {
    const ant = addOutlinedBox(g, 0.06, 0.48, 0.06, '#1e293b', ax, 0.34, -0.15);
    ant.rotation.z = ax < 0 ? 0.14 : -0.14;
  }

  // Glowing WiFi wave sign panel hovering cleanly right above antennas
  const waveCanvas = document.createElement('canvas');
  waveCanvas.width = 256;
  waveCanvas.height = 192;
  const wCtx = waveCanvas.getContext('2d');
  const wTex = new THREE.CanvasTexture(waveCanvas);
  const wavePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.72),
    new THREE.MeshBasicMaterial({ map: wTex, transparent: true })
  );
  wavePlane.position.set(0, 0.88, 0);
  g.add(wavePlane);

  function updateRouter(t, isSlow = true) {
    const blinkOn = Math.sin(t * 10) > 0;
    led1.material.color.set(isSlow ? '#ef4444' : '#22c55e');
    led2.material.color.set(isSlow ? (blinkOn ? '#ef4444' : '#450a0a') : '#22c55e');
    led3.material.color.set(isSlow ? '#450a0a' : '#22c55e');

    wCtx.clearRect(0, 0, 256, 192);
    // Draw 3 WiFi arcs
    const color = isSlow ? '#ef4444' : '#22c55e';
    const activeArcs = isSlow ? 1 : 3;
    for (let i = 0; i < 3; i++) {
      wCtx.strokeStyle = i < activeArcs ? color : 'rgba(148,163,184,0.35)';
      wCtx.lineWidth = 14;
      wCtx.lineCap = 'round';
      wCtx.beginPath();
      wCtx.arc(128, 125, 28 + i * 26, Math.PI * 1.25, Math.PI * 1.75);
      wCtx.stroke();
    }
    wCtx.fillStyle = color;
    wCtx.beginPath();
    wCtx.arc(128, 125, 11, 0, Math.PI * 2);
    wCtx.fill();

    // Label pill
    wCtx.fillStyle = '#0f172a';
    wCtx.beginPath();
    wCtx.roundRect(28, 140, 200, 44, 14);
    wCtx.fill();
    wCtx.strokeStyle = color;
    wCtx.lineWidth = 4;
    wCtx.stroke();
    wCtx.fillStyle = '#ffffff';
    wCtx.font = 'bold 26px sans-serif';
    wCtx.textAlign = 'center';
    wCtx.fillText(isSlow ? '0.5 Mbps 🐢' : '500 Mbps ⚡', 128, 170);
    wTex.needsUpdate = true;
  }

  g.scale.setScalar(scale);
  return { group: g, updateRouter };
}

/** Detailed 3D Chair + Table + Laptop + Iced Tea Glass (+ optional Cake Slice) */
export function createCafeTableSet(withCake = false, withClock = false) {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ map: makeWoodTexture('#854d27', '#5c3317') });

  // Round Table
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.07, 24), woodMat);
  top.position.set(0, 0.82, 0);
  g.add(top);
  addCyl(g, 0.06, 0.08, 0.82, 10, '#1e293b', 0, 0.41, 0);
  addCyl(g, 0.34, 0.34, 0.04, 16, '#1e293b', 0, 0.02, 0);

  // 4 Wooden Chairs around the table (compact footprint + N/E/S/W rotated cleanly so adjacent tables never intersect!)
  const chairAngles = [Math.PI * 0.18, Math.PI * 0.82, Math.PI * 1.18, Math.PI * 1.82];
  for (const ang of chairAngles) {
    const cg = new THREE.Group();
    const r = 0.74;
    cg.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
    cg.rotation.y = -ang + Math.PI / 2;
    // Seat cushion at y=0.45
    addOutlinedBox(cg, 0.36, 0.055, 0.36, '#b45309', 0, 0.45, 0);
    // 4 chair legs down to y=0
    for (const [lx, lz] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) {
      addOutlinedBox(cg, 0.045, 0.45, 0.045, '#451a03', lx, 0.225, lz);
    }
    // Backrest
    addOutlinedBox(cg, 0.36, 0.42, 0.045, '#92400e', 0, 0.69, -0.15);
    g.add(cg);
  }

  // Detailed Laptop placed cleanly to right & low-profile tilted so seated middle character faces stay 100% visible!
  const laptopGroup = new THREE.Group();
  laptopGroup.position.set(0.26, 0.86, 0.06);
  laptopGroup.rotation.y = -0.35;
  addOutlinedBox(laptopGroup, 0.34, 0.022, 0.22, '#475569', 0, 0.011, 0);
  const kbCanvas = document.createElement('canvas');
  kbCanvas.width = 128;
  kbCanvas.height = 96;
  const kbCtx = kbCanvas.getContext('2d');
  kbCtx.fillStyle = '#cbd5e1';
  kbCtx.fillRect(0, 0, 128, 96);
  kbCtx.fillStyle = '#1e293b';
  for (let r = 0; r < 4; r++) for (let c = 0; c < 10; c++) kbCtx.fillRect(8 + c * 11, 8 + r * 14, 9, 10);
  kbCtx.fillStyle = '#94a3b8';
  kbCtx.fillRect(42, 70, 44, 20);
  const kbPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.18),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(kbCanvas) })
  );
  kbPlane.rotation.x = -Math.PI / 2;
  kbPlane.position.y = 0.024;
  laptopGroup.add(kbPlane);

  const screenGroup = new THREE.Group();
  screenGroup.position.set(0, 0.022, -0.1);
  screenGroup.rotation.x = -0.78; // Opened flatter so upper camera sees full seated faces
  addOutlinedBox(screenGroup, 0.34, 0.17, 0.018, '#334155', 0, 0.085, 0);
  const scr = new THREE.Mesh(
    new THREE.PlaneGeometry(0.3, 0.13),
    new THREE.MeshBasicMaterial({ color: withCake ? '#4ade80' : '#38bdf8' })
  );
  scr.position.set(0, 0.085, 0.012);
  screenGroup.add(scr);
  laptopGroup.add(screenGroup);
  g.add(laptopGroup);

  // Detailed Iced-Tea Glass placed cleanly on the far left of the table
  const glassGroup = new THREE.Group();
  glassGroup.position.set(-0.34, 0.855, 0.14);
  // Coaster
  addCyl(glassGroup, 0.12, 0.12, 0.02, 16, '#78350f', 0, 0.01, 0);
  // Outer glass cylinder
  const glassMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.068, 0.28, 16),
    new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.45 })
  );
  glassMesh.position.y = 0.16;
  glassGroup.add(glassMesh);
  // Golden tea liquid inside
  addCyl(glassGroup, 0.074, 0.06, 0.2, 14, '#f59e0b', 0, 0.12, 0);
  // Ice cubes floating
  addOutlinedBox(glassGroup, 0.055, 0.055, 0.055, '#f0f9ff', -0.02, 0.22, 0.01);
  addOutlinedBox(glassGroup, 0.05, 0.05, 0.05, '#e0f2fe', 0.025, 0.2, -0.02);
  // Striped Straw
  const straw = addOutlinedBox(glassGroup, 0.022, 0.34, 0.022, '#ef4444', 0.02, 0.24, 0);
  straw.rotation.z = -0.22;
  g.add(glassGroup);

  if (withCake) {
    const cakeGrp = new THREE.Group();
    cakeGrp.position.set(0.22, 0.855, -0.22);
    addCyl(cakeGrp, 0.15, 0.12, 0.03, 16, '#ffffff', 0, 0.015, 0);
    addOutlinedBox(cakeGrp, 0.14, 0.08, 0.14, '#fbcfe8', 0, 0.07, 0);
    addOutlinedBox(cakeGrp, 0.14, 0.035, 0.14, '#f43f5e', 0, 0.125, 0);
    addCyl(cakeGrp, 0.025, 0.025, 0.03, 8, '#dc2626', 0, 0.16, 0);
    g.add(cakeGrp);
  }

  return g;
}

/** Realistic Analog Wall Clock whose hands animate from 08:00 -> 19:00 */
export function createWallClock() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 1.05),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true })
  );

  function updateClock(p) {
    ctx.clearRect(0, 0, 256, 256);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.arc(128, 128, 112, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Hour markers
    for (let h = 0; h < 12; h++) {
      const a = (h / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = h % 3 === 0 ? 6 : 3;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84);
      ctx.lineTo(128 + Math.cos(a) * 98, 128 + Math.sin(a) * 98);
      ctx.stroke();
    }

    // Hour hand sweeping 8 AM -> 7 PM (11 hours)
    const hourVal = 8 + p * 11;
    const hAng = (hourVal / 12) * Math.PI * 2 - Math.PI / 2;
    const mAng = (hourVal * Math.PI * 2) - Math.PI / 2;

    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.cos(hAng) * 56, 128 + Math.sin(hAng) * 56);
    ctx.stroke();

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(128, 128);
    ctx.lineTo(128 + Math.cos(mAng) * 82, 128 + Math.sin(mAng) * 82);
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(128, 128, 9, 0, Math.PI * 2);
    ctx.fill();
    tex.needsUpdate = true;
  }

  return { mesh, updateClock };
}

/** Open Glass-Front Cafe Storefront (street, sidewalk, transparent windows, interior tables & router!) */
export function createOpenGlassStorefront() {
  const g = new THREE.Group();
  const brickMat = new THREE.MeshLambertMaterial({ map: makeBrickTexture() });
  const sideMat = new THREE.MeshLambertMaterial({ map: makeSidewalkTexture() });
  const cashMat = new THREE.MeshLambertMaterial({ map: makeCashBillTexture() });

  // Outdoor sidewalk & street
  const sidewalk = new THREE.Mesh(new THREE.PlaneGeometry(24, 10), sideMat);
  sidewalk.rotation.x = -Math.PI / 2;
  sidewalk.position.set(0, 0.005, 1.5);
  g.add(sidewalk);

  // Interior glowing warm back wall behind glass (visible through open storefront!)
  addOutlinedBox(g, 7.6, 5.0, 0.2, '#fef3c7', 0, 2.5, -3.4);
  // Warm interior pendant lamps visible inside
  for (const lx of [-1.2, 0.6]) {
    addCyl(g, 0.02, 0.02, 1.6, 6, '#1e293b', lx, 4.0, -2.5);
    const bulb = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.3, 12), new THREE.MeshBasicMaterial({ color: '#fbbf24' }));
    bulb.position.set(lx, 3.1, -2.5);
    g.add(bulb);
  }
  // Interior table visible through glass
  addCyl(g, 0.45, 0.45, 0.06, 12, '#78350f', -0.9, 0.8, -2.5);
  addCyl(g, 0.06, 0.08, 0.8, 8, '#1e293b', -0.9, 0.4, -2.5);

  // Brick pilasters framing open glass storefront
  addOutlinedBox(g, 1.2, 5.2, 0.45, brickMat, -2.9, 2.6, -1.6);
  addOutlinedBox(g, 1.2, 5.2, 0.45, brickMat, 2.9, 2.6, -1.6);
  addOutlinedBox(g, 7.2, 1.6, 0.45, brickMat, 0, 4.4, -1.6);

  // Transparent blue glass storefront panes + open wooden door frame
  const glassMat = new THREE.MeshBasicMaterial({ color: '#bae6fd', transparent: true, opacity: 0.24 });
  const winPane = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 2.8), glassMat);
  winPane.position.set(-1.15, 1.6, -1.55);
  g.add(winPane);
  // Glass diagonal reflection streak
  const streak = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 2.4),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 })
  );
  streak.position.set(-1.4, 1.65, -1.53);
  streak.rotation.z = -0.35;
  g.add(streak);

  // Door frame (open entrance on right side!)
  addOutlinedBox(g, 0.1, 2.9, 0.2, '#451a03', 0.1, 1.45, -1.55);
  addOutlinedBox(g, 0.1, 2.9, 0.2, '#451a03', 2.2, 1.45, -1.55);

  // Red-and-white striped canopy awning above glass
  for (let i = -3; i <= 3; i++) {
    const stripe = addOutlinedBox(g, 0.68, 0.28, 0.9, i % 2 === 0 ? '#dc2626' : '#ffffff', i * 0.68, 3.2, -1.15);
    stripe.rotation.x = 0.28;
  }

  // Potted plants outside door
  for (const px of [-2.45, 2.45]) {
    addCyl(g, 0.24, 0.18, 0.36, 10, '#b45309', px, 0.18, -1.0);
    const bush = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 10), new THREE.MeshLambertMaterial({ color: '#16a34a' }));
    bush.position.set(px, 0.56, -1.0);
    g.add(bush);
  }

  // Hero WiFi Router mounted on shelf right beside entrance so Anh Minh points directly at it!
  addOutlinedBox(g, 1.0, 0.1, 0.65, '#78350f', 0.85, 1.32, -0.55);
  addOutlinedBox(g, 0.12, 1.32, 0.12, '#451a03', 0.85, 0.66, -0.55);
  const router = createDetailedWifiRouter(0.95);
  router.group.position.set(0.85, 1.38, -0.55);
  g.add(router.group);

  // Unused cashMat suppressor
  void cashMat;

  return { group: g, updateRouter: router.updateRouter };
}

/** Animated Doubling Revenue Chart + Multiplying Cash Stacks (Beat 2 & Beat 14) */
export function createDoublingRevenueGroup() {
  const g = new THREE.Group();
  const cashMat = new THREE.MeshLambertMaterial({ map: makeCashBillTexture() });

  // Wooden counter desk centered cleanly
  addOutlinedBox(g, 2.5, 0.85, 1.0, '#78350f', 0.1, 0.425, -0.45);
  addOutlinedBox(g, 2.7, 0.1, 1.15, '#fde68a', 0.1, 0.88, -0.45);

  // Chart whiteboard with crisp header directly inside board
  addOutlinedBox(g, 2.5, 2.0, 0.14, '#ffffff', 0.1, 2.25, -1.25);
  const titleCanvas = document.createElement('canvas');
  titleCanvas.width = 512;
  titleCanvas.height = 96;
  const tCtx = titleCanvas.getContext('2d');
  tCtx.fillStyle = '#0f172a';
  tCtx.fillRect(0, 0, 512, 96);
  tCtx.fillStyle = '#4ade80';
  tCtx.font = '900 44px sans-serif';
  tCtx.textAlign = 'center';
  tCtx.fillText('DOANH THU: x2 📈', 256, 62);
  const titlePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.3, 0.42),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(titleCanvas) })
  );
  titlePlane.position.set(0.1, 2.95, -1.16);
  g.add(titlePlane);

  const bars = [];
  const colors = ['#94a3b8', '#38bdf8', '#22c55e', '#16a34a'];
  const heights = [0.42, 0.65, 1.05, 1.45];
  for (let i = 0; i < 4; i++) {
    const geo = new THREE.BoxGeometry(0.36, 1, 0.16);
    geo.translate(0, 0.5, 0);
    const bar = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: colors[i], roughness: 0.45, metalness: 0.1 }));
    bar.position.set(-0.65 + i * 0.5, 1.32, -1.14);
    bar.castShadow = true;
    bar.receiveShadow = true;
    g.add(bar);
    bars.push({ mesh: bar, targetH: heights[i] });
  }

  // Multiplying Green Cash Bundles on counter (1 stack -> 8 stacks!)
  const cashStacks = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const stack = addOutlinedBox(g, 0.44, 0.14, 0.24, cashMat, -0.65 + col * 0.5, 1.0 + row * 0.15, -0.35);
      cashStacks.push(stack);
    }
  }

  function updateRevenue(p) {
    bars.forEach((b, idx) => {
      const t = Math.min(1, Math.max(0.15, p * 1.4 - idx * 0.12));
      b.mesh.scale.y = b.targetH * t;
    });
    const visibleCount = Math.max(1, Math.min(cashStacks.length, Math.ceil(p * cashStacks.length)));
    cashStacks.forEach((s, idx) => {
      s.visible = idx < visibleCount;
    });
  }

  return { group: g, updateRevenue };
}

/** Detailed Espresso Machine + Glass Pastry Case + Server Tech Rack + Asphalt */
export function createDetailedCounterProps() {
  const g = new THREE.Group();
  // Glass pastry display case (left) with cakes inside
  const caseFrame = addOutlinedBox(g, 1.05, 0.68, 0.6, '#94a3b8', -1.25, 1.6, -1.2);
  caseFrame.material = new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.35 });
  addOutlinedBox(g, 1.05, 0.05, 0.6, '#475569', -1.25, 1.28, -1.2);
  addOutlinedBox(g, 1.05, 0.05, 0.6, '#475569', -1.25, 1.6, -1.2);
  // Colorful cakes inside case
  addOutlinedBox(g, 0.2, 0.15, 0.2, '#fb7185', -1.48, 1.38, -1.2);
  addOutlinedBox(g, 0.2, 0.15, 0.2, '#fbbf24', -1.2, 1.38, -1.2);
  addOutlinedBox(g, 0.2, 0.15, 0.2, '#a78bfa', -1.0, 1.7, -1.2);
  addOutlinedBox(g, 0.2, 0.15, 0.2, '#34d399', -1.4, 1.7, -1.2);

  // Detailed Chrome Espresso Machine (right) with portafilters, steam wand, gauges & cups on top
  const ex = 1.22;
  addOutlinedBox(g, 0.88, 0.66, 0.56, '#cbd5e1', ex, 1.6, -1.2); // Chrome chassis
  addOutlinedBox(g, 0.9, 0.06, 0.58, '#475569', ex, 1.96, -1.2); // Top cup warmer tray
  addOutlinedBox(g, 0.78, 0.1, 0.42, '#334155', ex, 1.32, -1.0); // Black stainless drip tray
  // Top stacked ceramic cups
  addCyl(g, 0.065, 0.055, 0.11, 10, '#ffffff', ex - 0.2, 2.04, -1.2);
  addCyl(g, 0.065, 0.055, 0.11, 10, '#ffffff', ex + 0.02, 2.04, -1.2);
  // Dark control faceplate with red/green power switches & dual pressure gauges
  const panelCanvas = document.createElement('canvas');
  panelCanvas.width = 256;
  panelCanvas.height = 96;
  const pCtx = panelCanvas.getContext('2d');
  pCtx.fillStyle = '#0f172a';
  pCtx.fillRect(0, 0, 256, 96);
  pCtx.fillStyle = '#ef4444';
  pCtx.fillRect(18, 30, 22, 34);
  pCtx.fillStyle = '#22c55e';
  pCtx.fillRect(50, 30, 22, 34);
  // Pressure gauge
  pCtx.fillStyle = '#f8fafc';
  pCtx.beginPath(); pCtx.arc(128, 48, 24, 0, Math.PI * 2); pCtx.fill();
  pCtx.strokeStyle = '#dc2626'; pCtx.lineWidth = 4;
  pCtx.beginPath(); pCtx.moveTo(128, 48); pCtx.lineTo(142, 34); pCtx.stroke();
  pCtx.fillStyle = '#f8fafc';
  pCtx.beginPath(); pCtx.arc(198, 48, 24, 0, Math.PI * 2); pCtx.fill();
  pCtx.strokeStyle = '#16a34a'; pCtx.lineWidth = 4;
  pCtx.beginPath(); pCtx.moveTo(198, 48); pCtx.lineTo(212, 36); pCtx.stroke();
  const ctrlMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.76, 0.24),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(panelCanvas) })
  );
  ctrlMesh.position.set(ex, 1.76, -0.91);
  g.add(ctrlMesh);
  // Dual brass groupheads + protruding portafilter handles + espresso cups underneath
  for (const gx of [ex - 0.16, ex + 0.16]) {
    addCyl(g, 0.08, 0.08, 0.08, 10, '#334155', gx, 1.59, -0.94);
    addOutlinedBox(g, 0.05, 0.04, 0.22, '#1e293b', gx, 1.56, -0.82); // Handle
    addCyl(g, 0.07, 0.055, 0.12, 10, '#ffffff', gx, 1.43, -0.94); // White cup
  }
  // Silver steam wand on left
  const wand = addCyl(g, 0.015, 0.012, 0.24, 6, '#94a3b8', ex - 0.34, 1.52, -0.94);
  wand.rotation.z = 0.25;
  return g;
}

export function createTexturedServerRack() {
  const g = new THREE.Group();
  addOutlinedBox(g, 1.2, 2.0, 0.8, '#1e293b', 0, 1.0, 0);
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = 256;
  frontCanvas.height = 420;
  const ctx = frontCanvas.getContext('2d');
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 256, 420);
  for (let row = 0; row < 6; row++) {
    const y = 20 + row * 64;
    ctx.fillStyle = '#334155';
    ctx.fillRect(16, y, 224, 50);
    // Vents
    ctx.fillStyle = '#020617';
    for (let vx = 26; vx < 150; vx += 14) ctx.fillRect(vx, y + 12, 8, 26);
    // Status LEDs
    ctx.fillStyle = row === 0 ? '#ef4444' : '#22c55e';
    ctx.beginPath();
    ctx.arc(190, y + 25, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(216, y + 25, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  const panel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.06, 1.85),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(frontCanvas) })
  );
  panel.position.set(0, 1.0, 0.41);
  g.add(panel);
  return g;
}

export function makeAsphaltTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#334155';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(120, 16, 16, 80);
  ctx.fillRect(120, 140, 16, 80);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Cozy Stylized 3D Scooter / Motorbike for "Như Giữ Xe" Metaphor */
function createScooterMesh(bodyColor = '#dc2626') {
  const g = new THREE.Group();
  // Front & rear tires + rims
  for (const wx of [-0.48, 0.48]) {
    const tire = addCyl(g, 0.22, 0.22, 0.14, 14, '#0f172a', wx, 0.22, 0);
    tire.rotation.x = Math.PI / 2;
    const rim = addCyl(g, 0.11, 0.11, 0.16, 10, '#cbd5e1', wx, 0.22, 0);
    rim.rotation.x = Math.PI / 2;
  }
  // Body chassis + floorboard + seat
  addOutlinedBox(g, 0.95, 0.24, 0.34, bodyColor, -0.05, 0.42, 0);
  addOutlinedBox(g, 0.56, 0.12, 0.32, '#1e293b', -0.22, 0.58, 0); // Black seat
  // Front stem + handlebar + glowing round headlight
  addOutlinedBox(g, 0.18, 0.65, 0.28, bodyColor, 0.38, 0.68, 0);
  addOutlinedBox(g, 0.12, 0.1, 0.56, '#334155', 0.38, 1.0, 0);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 10),
    new THREE.MeshBasicMaterial({ color: '#fef08a' })
  );
  lamp.position.set(0.48, 0.85, 0);
  g.add(lamp);
  return g;
}

/** Continuous 3D City Neighborhood Block ("toàn bộ vùng đất / khu phố quán cà phê") for aerial crane shots */
export function createNeighborhoodBlock() {
  const g = new THREE.Group();
  const roadMat = new THREE.MeshLambertMaterial({ map: makeAsphaltTexture() });
  const sideMat = new THREE.MeshLambertMaterial({ map: makeSidewalkTexture() });

  // Broad neighborhood ground sidewalk skirt & main asphalt street out front (z = 5.5 .. 11.5)
  const plaza = new THREE.Mesh(new THREE.PlaneGeometry(42, 34), sideMat);
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, -0.01, 2.0);
  g.add(plaza);

  // Cozy warm wooden floor strictly inside the cafe interior (x: -4.4..4.4, z: -4.6..2.6)
  const cafeWoodMat = new THREE.MeshLambertMaterial({ map: makeWoodTexture('#7c5338', '#543622') });
  const cafeFloor = new THREE.Mesh(new THREE.PlaneGeometry(8.8, 7.2), cafeWoodMat);
  cafeFloor.rotation.x = -Math.PI / 2;
  cafeFloor.position.set(0, 0.002, -1.0);
  g.add(cafeFloor);

  const road = new THREE.Mesh(new THREE.PlaneGeometry(42, 4.2), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.008, 7.6);
  g.add(road);

  // Side cafe buildings & opposite pastel shops (set across road so aerial crane clears roofs)
  const buildings = [
    { x: -7.2, z: -0.5, w: 4.4, h: 4.8, d: 5.5, col: '#fef08a', roof: '#ca8a04' },
    { x: 7.4, z: -0.5, w: 4.6, h: 5.4, d: 5.5, col: '#bae6fd', roof: '#0284c7' },
    { x: -8.0, z: 16.0, w: 5.2, h: 4.6, d: 4.0, col: '#fed7aa', roof: '#ea580c' },
    { x: 0.0, z: 16.4, w: 6.2, h: 5.8, d: 4.2, col: '#e2e8f0', roof: '#475569' },
    { x: 8.2, z: 16.0, w: 5.0, h: 4.9, d: 4.0, col: '#d9f99d', roof: '#65a30d' },
  ];
  for (const b of buildings) {
    addOutlinedBox(g, b.w, b.h, b.d, b.col, b.x, b.h / 2, b.z);
    addOutlinedBox(g, b.w + 0.3, 0.35, b.d + 0.3, b.roof, b.x, b.h + 0.15, b.z);
    // Warm shop windows
    const winCol = b.z > 6 ? -b.d / 2 - 0.02 : b.d / 2 + 0.02;
    for (const wx of [-1.1, 1.1]) {
      addOutlinedBox(g, 1.1, 1.2, 0.08, '#0ea5e9', b.x + wx, 2.4, b.z + winCol);
    }
  }

  // Stylized round green street trees & streetlamps
  for (const [tx, tz] of [[-4.8, 4.2], [4.8, 4.2], [-4.5, 10.2], [4.5, 10.2], [-10.5, 4.4], [10.5, 4.4]]) {
    addCyl(g, 0.14, 0.18, 1.4, 8, '#78350f', tx, 0.7, tz);
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.82, 10, 10),
      new THREE.MeshLambertMaterial({ color: '#22c55e' })
    );
    canopy.position.set(tx, 1.95, tz);
    g.add(canopy);
  }
  for (const lx of [-5.1, 5.1]) {
    addCyl(g, 0.06, 0.08, 3.2, 8, '#334155', lx, 1.6, 5.1);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), new THREE.MeshBasicMaterial({ color: '#fde047' }));
    bulb.position.set(lx, 3.25, 5.1);
    g.add(bulb);
  }

  // Cutaway side brick walls around cafe interior so bird's-eye view sees cleanly inside without open void
  const wallMat = new THREE.MeshLambertMaterial({ map: makeBrickTexture('#7c2d12', '#451a03') });
  addOutlinedBox(g, 0.28, 3.2, 7.0, wallMat, -4.4, 1.6, -1.1);
  addOutlinedBox(g, 0.28, 3.2, 7.0, wallMat, 4.4, 1.6, -1.1);

  return g;
}

/**
 * Redesigned Beat 11 Set: Literal "Ngồi Lâu Như Giữ Xe" Metaphor
 * Shows a cafe patio table (laptop + iced tea) trapped behind an animated slamming red-white
 * parking barrier + ticking digital hourly meter (50K -> 150K) + parked scooter + red penalty ticket!
 */
export function createCafeParkingPenaltySet() {
  const g = new THREE.Group();

  // Parked scooter right beside the cafe patio curb so "giữ xe" context is immediate
  const scooter = createScooterMesh('#e11d48');
  scooter.position.set(-1.12, 0, -1.35);
  scooter.rotation.y = 0.28;
  g.add(scooter);

  // Small yellow "TÍNH GIỜ 50K/H" pole sign beside scooter (pulled cleanly inside 9:16 safe margin)
  addCyl(g, 0.05, 0.05, 2.25, 8, '#334155', -1.08, 1.125, -1.95);
  const parkCanvas = document.createElement('canvas');
  parkCanvas.width = 256;
  parkCanvas.height = 160;
  const pkCtx = parkCanvas.getContext('2d');
  pkCtx.fillStyle = '#facc15';
  pkCtx.fillRect(0, 0, 256, 160);
  pkCtx.strokeStyle = '#0f172a';
  pkCtx.lineWidth = 10;
  pkCtx.strokeRect(6, 6, 244, 148);
  pkCtx.fillStyle = '#0f172a';
  pkCtx.font = '900 34px sans-serif';
  pkCtx.textAlign = 'center';
  pkCtx.fillText('TÍNH GIỜ', 128, 60);
  pkCtx.fillStyle = '#dc2626';
  pkCtx.font = '900 42px sans-serif';
  pkCtx.fillText('50K / H', 128, 120);
  const parkPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 0.66),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(parkCanvas) })
  );
  parkPlate.position.set(-1.08, 2.18, -1.89);
  g.add(parkPlate);

  // Cafe patio table with laptop & iced tea right behind the toll barrier
  const patioTable = createCafeTableSet(false);
  patioTable.position.set(-0.2, 0, -0.45);
  g.add(patioTable);

  // Orange automated Toll Meter Booth (right foreground, cleanly inside right margin)
  const bx = 0.85;
  const bz = 0.35;
  addOutlinedBox(g, 0.54, 1.55, 0.54, '#f59e0b', bx, 0.775, bz);
  addOutlinedBox(g, 0.62, 0.12, 0.62, '#1e293b', bx, 1.58, bz);
  addOutlinedBox(g, 0.16, 0.16, 0.16, '#ef4444', bx, 1.72, bz);

  // Live animated Parking Meter LED display ("01:00 -> 03:00 | PHẠT 150K!")
  const meterCanvas = document.createElement('canvas');
  meterCanvas.width = 256;
  meterCanvas.height = 256;
  const mCtx = meterCanvas.getContext('2d');
  const mTex = new THREE.CanvasTexture(meterCanvas);
  const meterMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.5),
    new THREE.MeshBasicMaterial({ map: mTex })
  );
  meterMesh.position.set(bx, 0.96, bz + 0.28);
  g.add(meterMesh);

  // Animated pivoting striped barrier arm swinging down onto the table top BELOW character faces!
  const armPivot = new THREE.Group();
  armPivot.position.set(bx - 0.15, 0.95, bz + 0.22);
  for (let i = 0; i < 6; i++) {
    addOutlinedBox(armPivot, 0.32, 0.12, 0.09, i % 2 === 0 ? '#dc2626' : '#f8fafc', -0.24 - i * 0.32, 0, 0);
  }
  g.add(armPivot);

  // Slapped-on Red Penalty Ticket floating above the cafe table when barrier slams down
  const ticketCanvas = document.createElement('canvas');
  ticketCanvas.width = 360;
  ticketCanvas.height = 170;
  const tkCtx = ticketCanvas.getContext('2d');
  tkCtx.fillStyle = '#fee2e2';
  tkCtx.fillRect(0, 0, 360, 170);
  tkCtx.strokeStyle = '#dc2626';
  tkCtx.lineWidth = 14;
  tkCtx.strokeRect(8, 8, 344, 154);
  tkCtx.fillStyle = '#dc2626';
  tkCtx.font = '900 44px sans-serif';
  tkCtx.textAlign = 'center';
  tkCtx.fillText('VÉ PHẠT! ❌', 180, 74);
  tkCtx.fillStyle = '#0f172a';
  tkCtx.font = '900 34px sans-serif';
  tkCtx.fillText('NGỒI LÂU: 50K/H', 180, 130);
  const ticketMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 0.55),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(ticketCanvas) })
  );
  ticketMesh.position.set(-0.22, 1.72, 0.15);
  ticketMesh.rotation.z = -0.1;
  g.add(ticketMesh);

  function updateParking(p) {
    // Swing barrier from open (+0.65 rad) down to horizontal (0.0 rad) during first 35% of beat
    const slam = Math.min(1, p / 0.35);
    armPivot.rotation.z = (1 - slam * slam) * -0.75;
    ticketMesh.visible = p > 0.28;
    const popScale = Math.min(1, Math.max(0.1, (p - 0.28) * 6));
    ticketMesh.scale.set(popScale, popScale, 1);

    const hours = Math.max(1, Math.min(3, Math.ceil(p * 3)));
    const fee = hours * 50;
    mCtx.fillStyle = '#0f172a';
    mCtx.fillRect(0, 0, 256, 256);
    mCtx.strokeStyle = '#ef4444';
    mCtx.lineWidth = 10;
    mCtx.strokeRect(8, 8, 240, 240);
    mCtx.fillStyle = '#facc15';
    mCtx.font = 'bold 28px sans-serif';
    mCtx.textAlign = 'center';
    mCtx.fillText('ĐỒNG HỒ GIỜ', 128, 52);
    mCtx.fillStyle = '#f8fafc';
    mCtx.font = '900 48px sans-serif';
    mCtx.fillText(`0${hours}:00 H`, 128, 122);
    mCtx.fillStyle = '#ef4444';
    mCtx.font = '900 44px sans-serif';
    mCtx.fillText(`-${fee}K!`, 128, 198);
    mTex.needsUpdate = true;
  }

  return { group: g, updateParking };
}

/**
 * Redesigned Beat 12 Set: Literal "Phần Thưởng Đi Kèm = Món Hời" Showcase
 * Hero close-up cafe table displaying giant Strawberry Cake + VIP 500M Gold Ticket,
 * animated Laptop racing from 0.5 Mbps -> 500 Mbps, and an explicit "BỘ NÃO TÍNH HỜI" deal board!
 */
export function createCakeRewardSet() {
  const g = new THREE.Group();
  const woodMat = new THREE.MeshLambertMaterial({ map: makeWoodTexture('#9a5b32', '#6b3e20') });

  // Showcase wooden cafe counter/table (compact 1.65m width so actors flank both sides without edge clipping)
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.1, 1.15), woodMat);
  top.position.set(0, 0.85, 0.15);
  g.add(top);
  addCyl(g, 0.07, 0.09, 0.85, 10, '#1e293b', -0.62, 0.425, 0.15);
  addCyl(g, 0.07, 0.09, 0.85, 10, '#1e293b', 0.62, 0.425, 0.15);

  // LEFT HERO PROP: Big Porcelain Plate + Layered Strawberry Cake + Golden "TẶNG WIFI 500M" Ticket
  const plateGrp = new THREE.Group();
  plateGrp.position.set(-0.36, 0.91, 0.25);
  addCyl(plateGrp, 0.34, 0.27, 0.05, 18, '#f8fafc', 0, 0.025, 0); // Plate
  addOutlinedBox(plateGrp, 0.34, 0.14, 0.3, '#fde68a', 0, 0.12, 0); // Sponge base
  addOutlinedBox(plateGrp, 0.34, 0.07, 0.3, '#fbcfe8', 0, 0.22, 0); // Strawberry cream layer
  addOutlinedBox(plateGrp, 0.34, 0.07, 0.3, '#f43f5e', 0, 0.29, 0); // Berry glaze top
  addCyl(plateGrp, 0.055, 0.055, 0.09, 10, '#be123c', 0, 0.36, 0); // Shiny cherry
  g.add(plateGrp);

  // Golden Reward Ticket standing right next to cake
  const vipTagCanvas = document.createElement('canvas');
  vipTagCanvas.width = 256;
  vipTagCanvas.height = 140;
  const vtCtx = vipTagCanvas.getContext('2d');
  vtCtx.fillStyle = '#facc15';
  vtCtx.fillRect(0, 0, 256, 140);
  vtCtx.strokeStyle = '#92400e';
  vtCtx.lineWidth = 10;
  vtCtx.strokeRect(6, 6, 244, 128);
  vtCtx.fillStyle = '#9f1239';
  vtCtx.font = 'bold 26px sans-serif';
  vtCtx.textAlign = 'center';
  vtCtx.fillText('🎁 TẶNG KÈM', 128, 50);
  vtCtx.fillStyle = '#0f172a';
  vtCtx.font = '900 38px sans-serif';
  vtCtx.fillText('WIFI 500M', 128, 105);
  const vipTag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.25),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(vipTagCanvas) })
  );
  vipTag.position.set(-0.22, 1.08, 0.52);
  vipTag.rotation.z = 0.06;
  g.add(vipTag);

  // RIGHT HERO PROP: Big Laptop with live 0.5 Mbps -> 500 Mbps Rocket Boost UI
  const laptopGrp = new THREE.Group();
  laptopGrp.position.set(0.38, 0.91, 0.16);
  laptopGrp.rotation.y = -0.22;
  addOutlinedBox(laptopGrp, 0.62, 0.04, 0.42, '#475569', 0, 0.02, 0);
  const scrCanvas = document.createElement('canvas');
  scrCanvas.width = 256;
  scrCanvas.height = 170;
  const sCtx = scrCanvas.getContext('2d');
  const sTex = new THREE.CanvasTexture(scrCanvas);
  addOutlinedBox(laptopGrp, 0.62, 0.42, 0.03, '#1e293b', 0, 0.24, -0.19);
  const scrPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.36),
    new THREE.MeshBasicMaterial({ map: sTex })
  );
  scrPlane.position.set(0, 0.24, -0.172);
  laptopGrp.add(scrPlane);
  g.add(laptopGrp);

  // CENTER HIGH VISUAL BARGAIN EQUATION BOARD ("BỘ NÃO TÍNH HỜI") hovering clearly above characters
  const eqCanvas = document.createElement('canvas');
  eqCanvas.width = 640;
  eqCanvas.height = 240;
  const eqCtx = eqCanvas.getContext('2d');
  eqCtx.fillStyle = '#ecfdf5';
  eqCtx.fillRect(0, 0, 640, 240);
  eqCtx.strokeStyle = '#16a34a';
  eqCtx.lineWidth = 14;
  eqCtx.strokeRect(8, 8, 624, 224);
  eqCtx.fillStyle = '#15803d';
  eqCtx.font = 'bold 34px sans-serif';
  eqCtx.textAlign = 'center';
  eqCtx.fillText('🧠 BỘ NÃO TÍNH TOÁN: MÓN HỜI!', 320, 56);
  eqCtx.fillStyle = '#0f172a';
  eqCtx.font = '900 42px sans-serif';
  eqCtx.fillText('🍰 1 BÁNH  +  ⚡ 500M FREE', 320, 126);
  eqCtx.fillStyle = '#047857';
  eqCtx.font = '900 36px sans-serif';
  eqCtx.fillText('➜ LÀM VIỆC PHÀ PHÀ CẢ BUỔI ✅', 320, 192);

  addOutlinedBox(g, 2.25, 0.88, 0.1, '#ffffff', 0, 2.48, -0.55);
  const eqPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.12, 0.8),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(eqCanvas) })
  );
  eqPlane.position.set(0, 2.48, -0.49);
  g.add(eqPlane);

  function updateCakeReward(p) {
    const pct = Math.min(1, Math.max(0.05, p * 1.35));
    const speed = p < 0.2 ? 0.5 : Math.round(5 + pct * 495);
    const fast = speed >= 100;
    sCtx.fillStyle = fast ? '#064e3b' : '#450a0a';
    sCtx.fillRect(0, 0, 256, 170);
    sCtx.fillStyle = fast ? '#4ade80' : '#f87171';
    sCtx.font = 'bold 24px sans-serif';
    sCtx.textAlign = 'center';
    sCtx.fillText(fast ? '⚡ WIFI VIP MỞ KHÓA!' : 'WIFI THƯỜNG...', 128, 38);
    sCtx.fillStyle = '#ffffff';
    sCtx.font = '900 46px sans-serif';
    sCtx.fillText(`${speed} Mbps`, 128, 96);
    // Bar
    sCtx.fillStyle = '#1e293b';
    sCtx.fillRect(28, 120, 200, 24);
    sCtx.fillStyle = fast ? '#22c55e' : '#ef4444';
    sCtx.fillRect(28, 120, Math.round(200 * pct), 24);
    sTex.needsUpdate = true;

    // Gentle celebratory float on golden VIP ticket
    vipTag.position.y = 1.08 + Math.sin(p * Math.PI * 3) * 0.025;
  }

  return { group: g, updateCakeReward };
}
