/**
 * 25 Parametric 3D Cinema Gadgets (`engines/threejs-2d3d/gadgets.js`)
 * Zero-token reusable, PBR-shaded, shadow-casting, deterministic `update(t, p, state)` 3D story gadgets
 * for Three.js Cinema Engine v3 (`WORLD-DSL`).
 *
 * All 25 gadgets follow Cinema v2.1 PBR standards:
 * - MeshStandardMaterial / MeshPhysicalMaterial (NO MeshLambertMaterial, NO 1px wireframes)
 * - Grounded at y = 0, tagged with userData.qaKind, deterministic animations from (t, p, state)
 */
import * as THREE from 'three';
import { addCyl, addOutlinedBox } from '/props.js';
import { createCrispBadge } from '/prefabs.js';

export const GADGET_NAMES = [
  // Group 1: Measurement & Data (6)
  'thermometer_gauge',
  'analog_clock',
  'pie_clock_3d',
  'bar_chart_3d',
  'price_counter_board',
  'speedometer_dial',
  // Group 2: Physics & Effects (7)
  'energy_beam',
  'airflow_streamlines',
  'heat_shimmer_curls',
  'impact_crater_patch',
  'explosion_burst_3d',
  'spotlight_cone',
  'water_ripple_pool',
  // Group 3: Story & Business Props (7)
  'coin_stack_pile',
  'gold_bar_stack',
  'magnifying_glass',
  'blueprint_table',
  'traffic_barrier',
  'floating_arrow_3d',
  'warning_sign_post',
  // Group 4: Landscape & Crowd Structures (5)
  'stadium_bleachers',
  'conveyor_belt',
  'wooden_crate_stack',
  'glass_display_case',
  'lab_wind_tunnel',
];

function makeCanvasTexture(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, canvas: c, ctx };
}

function pbr(color, roughness = 0.55, metalness = 0.12, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

function emissiveMat(color, intensity = 2.4) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 0.25,
    metalness: 0.1,
    toneMapped: false,
  });
}

function glassMat(color = '#bae6fd', opacity = 0.32) {
  return new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.08,
    metalness: 0.05,
    transmission: 0.6,
    transparent: true,
    opacity,
    clearcoat: 1.0,
  });
}

function finalizeGadget(group, qaKind = 'prop', updateFn = null) {
  group.userData.qaKind = qaKind;
  group.traverse((child) => {
    if (child.isMesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  group.userData.updateGadget = updateFn || (() => {});
  return group;
}

// ============================================================================
// GROUP 1: MEASUREMENT & DATA (6)
// ============================================================================

function createThermometerGauge(params = {}) {
  const g = new THREE.Group();
  const minVal = Number(params.min ?? 20);
  const maxVal = Number(params.max ?? 120);
  const targetVal = Number(params.value ?? 95);
  const unit = String(params.unit ?? '°C');

  // Heavy base + steel casing
  addOutlinedBox(g, 0.9, 0.14, 0.42, '#334155', 0, 0.07, 0);
  addOutlinedBox(g, 0.58, 2.15, 0.18, '#e2e8f0', 0, 1.2, 0);
  // Glass tube + bulb
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), emissiveMat('#ef4444', 2.2));
  bulb.position.set(0, 0.36, 0.08);
  g.add(bulb);
  const tubeShell = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.55, 14), glassMat('#ffffff', 0.35));
  tubeShell.position.set(0, 1.26, 0.08);
  g.add(tubeShell);
  // Dynamic mercury bar
  const mercury = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.4, 12), emissiveMat('#ef4444', 2.5));
  mercury.position.set(0, 0.52, 0.08);
  g.add(mercury);

  // Digital readout plaque
  const { tex, ctx, canvas } = makeCanvasTexture(512, 220, (c, w, h) => {
    c.fillStyle = '#0f172a';
    c.fillRect(0, 0, w, h);
  });
  const readout = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.32), new THREE.MeshBasicMaterial({ map: tex }));
  readout.position.set(0, 2.02, 0.11);
  g.add(readout);

  let lastDrawn = -999;
  const drawVal = (val) => {
    const r = Math.round(val);
    if (r === lastDrawn) return;
    lastDrawn = r;
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = r >= 75 ? '#ef4444' : '#38bdf8';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);
    ctx.fillStyle = r >= 75 ? '#fca5a5' : '#e0f2fe';
    ctx.font = '900 112px "Avenir Next", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${r}${unit}`, canvas.width / 2, canvas.height / 2 + 4);
    tex.needsUpdate = true;
  };
  drawVal(targetVal);

  return finalizeGadget(g, 'prop', (_t, p, state) => {
    const goal = Number(state?.value ?? targetVal);
    const cur = minVal + (goal - minVal) * Math.min(1, 0.25 + p * 0.75);
    const frac = Math.max(0.08, Math.min(1, (cur - minVal) / Math.max(1, maxVal - minVal)));
    mercury.scale.y = frac;
    mercury.position.y = 0.48 + frac * 0.7;
    drawVal(cur);
  });
}

function createAnalogClock(params = {}) {
  const g = new THREE.Group();
  const radius = Number(params.radius ?? 0.65);
  const speed = Number(params.speed ?? 1.2);
  addCyl(g, radius * 0.55, radius * 0.72, 0.12, 20, '#334155', 0, 0.06, 0);
  addCyl(g, 0.07, 0.09, radius * 1.1, 12, '#475569', 0, radius * 0.6, -0.05);

  const bezel = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.16, 28), pbr('#1e293b', 0.35, 0.75));
  bezel.rotation.x = Math.PI / 2;
  bezel.position.set(0, radius + 0.6, 0);
  g.add(bezel);

  const { tex } = makeCanvasTexture(512, 512, (ctx, w, h) => {
    const cx = w / 2;
    const cy = h / 2;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(cx, cy, 240, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 10;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 188, cy + Math.sin(a) * 188);
      ctx.lineTo(cx + Math.cos(a) * 222, cy + Math.sin(a) * 222);
      ctx.stroke();
    }
  });
  const face = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.9, 28), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 }));
  face.position.set(0, radius + 0.6, 0.085);
  g.add(face);

  const hourPivot = new THREE.Group();
  hourPivot.position.set(0, radius + 0.6, 0.1);
  const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.05, radius * 0.48, 0.03), pbr('#0f172a', 0.4, 0.5));
  hourHand.position.y = radius * 0.2;
  hourPivot.add(hourHand);
  g.add(hourPivot);

  const minPivot = new THREE.Group();
  minPivot.position.set(0, radius + 0.6, 0.12);
  const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.035, radius * 0.72, 0.025), emissiveMat('#ef4444', 1.6));
  minHand.position.y = radius * 0.32;
  minPivot.add(minHand);
  g.add(minPivot);

  return finalizeGadget(g, 'prop', (t) => {
    minPivot.rotation.z = -t * speed * 1.4;
    hourPivot.rotation.z = -t * speed * 0.12;
  });
}

function createPieClock3D(params = {}) {
  const g = new THREE.Group();
  const radius = Number(params.radius ?? 0.78);
  const ratio = Number(params.ratio ?? 0.68);
  const colorA = String(params.colorA ?? '#ef4444');
  const colorB = String(params.colorB ?? '#10b981');

  addOutlinedBox(g, 0.7, 0.12, 0.5, '#1e293b', 0, 0.06, 0);
  const frame = new THREE.Mesh(new THREE.CylinderGeometry(radius + 0.07, radius + 0.07, 0.14, 32), pbr('#334155', 0.4, 0.6));
  frame.rotation.x = Math.PI / 2;
  frame.position.set(0, radius + 0.25, 0);
  g.add(frame);

  const sliceA = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 0.17, 32, 1, false, 0, Math.PI * 2 * ratio),
    pbr(colorA, 0.42, 0.15),
  );
  sliceA.rotation.x = Math.PI / 2;
  sliceA.position.set(0, radius + 0.25, 0.01);
  g.add(sliceA);

  const sliceB = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 0.17, 32, 1, false, Math.PI * 2 * ratio, Math.PI * 2 * (1 - ratio)),
    pbr(colorB, 0.42, 0.15),
  );
  sliceB.rotation.x = Math.PI / 2;
  sliceB.position.set(0, radius + 0.25, 0.01);
  g.add(sliceB);

  return finalizeGadget(g, 'prop', (t) => {
    sliceA.rotation.y = Math.sin(t * 0.9) * 0.08;
    sliceB.rotation.y = Math.sin(t * 0.9) * 0.08;
  });
}

function createBarChart3D(params = {}) {
  const g = new THREE.Group();
  const rawVals = params.values;
  const values = Array.isArray(rawVals)
    ? rawVals.map(Number)
    : typeof rawVals === 'string'
      ? rawVals.split(/[/;]/).map(Number).filter(Number.isFinite)
      : [0.45, 0.82, 1.25, 1.75];
  const safeVals = values.length > 0 ? values : [0.45, 0.82, 1.25, 1.75];
  const colors = Array.isArray(params.colors) ? params.colors : ['#64748b', '#38bdf8', '#f59e0b', '#10b981'];
  const title = String(params.title || params.label || '').trim();
  const width = Math.max(1.8, safeVals.length * 0.56 + 0.45);
  addOutlinedBox(g, width, 0.14, 0.85, '#1e293b', 0, 0.07, 0);
  addOutlinedBox(g, width, 1.95, 0.08, '#0f172a', 0, 1.05, -0.36);

  if (title) {
    const header = createCrispBadge(width * 0.88, 0.36, '#0f172a', '#38bdf8', [
      { text: title.slice(0, 26), y: 0.54, color: '#f8fafc', font: '900 76px sans-serif' },
    ]);
    header.position.set(0, 2.24, -0.3);
    g.add(header);
  }

  const bars = safeVals.map((v, i) => {
    const h = Math.max(0.2, Math.min(2.1, v));
    const bx = -((safeVals.length - 1) * 0.52) / 2 + i * 0.52;
    const mat = pbr(colors[i % colors.length], 0.35, 0.22);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.34, h, 0.34), mat);
    bar.position.set(bx, 0.14 + h / 2, 0.04);
    g.add(bar);
    return { bar, h };
  });

  return finalizeGadget(g, 'prop', (_t, p) => {
    const ease = 1 - Math.pow(1 - Math.min(1, p * 1.45), 3);
    for (const { bar, h } of bars) {
      const s = Math.max(0.06, ease);
      bar.scale.y = s;
      bar.position.y = 0.14 + (h * s) / 2;
    }
  });
}

function createPriceCounterBoard(params = {}) {
  const g = new THREE.Group();
  const title = String(params.title ?? params.label ?? 'STATUS').replace(/_/g, ' ');
  const display = String(params.display ?? params.value ?? params.subtitle ?? 'LIVE').replace(/_/g, ' ');
  const accent = String(params.accent ?? params.color ?? '#f59e0b');
  addOutlinedBox(g, 1.75, 0.12, 0.48, '#334155', 0, 0.06, 0);
  addCyl(g, 0.055, 0.065, 0.95, 10, '#475569', -0.62, 0.54, 0);
  addCyl(g, 0.055, 0.065, 0.95, 10, '#475569', 0.62, 0.54, 0);
  addOutlinedBox(g, 1.72, 0.86, 0.12, '#0f172a', 0, 1.18, 0);

  const dispFontSize = display.length > 14 ? 76 : display.length > 8 ? 96 : 122;
  const titleFontSize = title.length > 18 ? 54 : 68;
  const badge = createCrispBadge(1.6, 0.74, '#0f172a', accent, [
    { text: title.slice(0, 26), y: 0.3, color: '#cbd5e1', font: `700 ${titleFontSize}px sans-serif` },
    { text: display.slice(0, 22), y: 0.68, color: accent, font: `900 ${dispFontSize}px sans-serif` },
  ]);
  badge.position.set(0, 1.18, 0.075);
  g.add(badge);

  return finalizeGadget(g, 'prop', (t) => {
    badge.position.y = 1.18 + Math.sin(t * 2.2) * 0.015;
  });
}

function createSpeedometerDial(params = {}) {
  const g = new THREE.Group();
  const targetRatio = Number(params.ratio ?? 0.82);
  addOutlinedBox(g, 1.2, 0.14, 0.46, '#1e293b', 0, 0.07, 0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.07, 14, 28, Math.PI), pbr('#475569', 0.35, 0.78));
  rim.position.set(0, 0.32, 0);
  g.add(rim);

  const backPlate = new THREE.Mesh(new THREE.CircleGeometry(0.66, 28, 0, Math.PI), pbr('#0f172a', 0.6, 0.1));
  backPlate.position.set(0, 0.32, -0.02);
  g.add(backPlate);

  const needlePivot = new THREE.Group();
  needlePivot.position.set(0, 0.32, 0.05);
  const needle = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.56, 0.03), emissiveMat('#ef4444', 2.4));
  needle.position.y = 0.25;
  needlePivot.add(needle);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.08, 14), pbr('#e2e8f0', 0.25, 0.8));
  hub.rotation.x = Math.PI / 2;
  needlePivot.add(hub);
  g.add(needlePivot);

  return finalizeGadget(g, 'prop', (t, p) => {
    const frac = Math.min(1, p * 1.2) * targetRatio;
    needlePivot.rotation.z = Math.PI * 0.45 - frac * Math.PI * 0.9 + Math.sin(t * 8) * 0.025;
  });
}

// ============================================================================
// GROUP 2: PHYSICS & EFFECTS (7)
// ============================================================================

function createEnergyBeam(params = {}) {
  const g = new THREE.Group();
  const length = Number(params.length ?? 6.5);
  const color = String(params.color ?? '#fbbf24');
  const tiltDeg = Number(params.tiltDeg ?? -35);

  const beamGroup = new THREE.Group();
  beamGroup.position.set(0, 0.2, 0);
  beamGroup.rotation.z = THREE.MathUtils.degToRad(tiltDeg);

  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.26, length, 16), emissiveMat(color, 3.0));
  core.position.y = length / 2;
  beamGroup.add(core);

  const halo = new THREE.Mesh(
    new THREE.CylinderGeometry(0.2, 0.52, length, 16, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
  );
  halo.position.y = length / 2;
  beamGroup.add(halo);
  g.add(beamGroup);

  const hotspot = new THREE.Mesh(new THREE.CircleGeometry(0.58, 24), emissiveMat(color, 2.6));
  hotspot.rotation.x = -Math.PI / 2;
  hotspot.position.y = 0.02;
  g.add(hotspot);

  return finalizeGadget(g, 'prop', (t) => {
    const pulse = 0.92 + Math.sin(t * 7.0) * 0.1;
    core.scale.set(pulse, 1, pulse);
    hotspot.scale.setScalar(0.95 + Math.sin(t * 5.0) * 0.08);
  });
}

function createAirflowStreamlines(params = {}) {
  const g = new THREE.Group();
  const color = String(params.color ?? '#38bdf8');
  const lines = [];
  for (let i = 0; i < 6; i++) {
    const yOff = 0.45 + i * 0.24;
    const zOff = ((i % 3) - 1) * 0.35;
    const pts = [];
    for (let s = 0; s <= 20; s++) {
      const u = s / 20;
      const x = -2.4 + u * 4.8;
      const bump = Math.exp(-Math.pow((u - 0.5) * 4.5, 2)) * (i < 3 ? -0.35 : 0.35);
      pts.push(new THREE.Vector3(x, yOff + bump, zOff));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 32, 0.028, 8, false), emissiveMat(color, 2.2));
    g.add(tube);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), emissiveMat('#e0f2fe', 2.8));
    g.add(bead);
    lines.push({ curve, bead, offset: i * 0.17 });
  }
  return finalizeGadget(g, 'prop', (t) => {
    for (const l of lines) {
      const u = (t * 0.55 + l.offset) % 1;
      l.bead.position.copy(l.curve.getPointAt(u));
    }
  });
}

function createHeatShimmerCurls(params = {}) {
  const g = new THREE.Group();
  const color = String(params.color ?? '#fb923c');
  const ribbons = [];
  for (let i = 0; i < 5; i++) {
    const pts = [];
    const ang = (i / 5) * Math.PI * 2;
    const rx = Math.cos(ang) * 0.28;
    const rz = Math.sin(ang) * 0.28;
    for (let s = 0; s <= 14; s++) {
      const u = s / 14;
      pts.push(new THREE.Vector3(rx + Math.sin(u * 9 + i) * 0.09, 0.1 + u * 1.4, rz + Math.cos(u * 8 + i) * 0.09));
    }
    const mesh = new THREE.Mesh(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 22, 0.024, 6, false),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    g.add(mesh);
    ribbons.push(mesh);
  }
  return finalizeGadget(g, 'prop', (t) => {
    ribbons.forEach((m, idx) => {
      m.position.y = ((t * 0.6 + idx * 0.2) % 0.55);
      m.rotation.y = t * 0.8 + idx;
    });
  });
}

function createImpactCraterPatch(params = {}) {
  const g = new THREE.Group();
  const radius = Number(params.radius ?? 0.72);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.08, 10, 24), pbr('#475569', 0.88, 0.25));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.04;
  g.add(ring);

  const scorch = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.92, 24), pbr('#1e293b', 0.95, 0.1));
  scorch.rotation.x = -Math.PI / 2;
  scorch.position.y = 0.025;
  g.add(scorch);

  // Metallic aluminum riveted repair plate + charcoal craters
  addOutlinedBox(g, radius * 0.75, 0.04, radius * 0.55, '#94a3b8', radius * 0.18, 0.05, 0.08);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const debris = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08 + (i % 3) * 0.03, 0), pbr('#334155', 0.85, 0.2));
    debris.position.set(Math.cos(a) * radius * 0.78, 0.06, Math.sin(a) * radius * 0.78);
    g.add(debris);
  }
  return finalizeGadget(g, 'prop');
}

function createExplosionBurst3D(params = {}) {
  const g = new THREE.Group();
  const color = String(params.color ?? '#f97316');
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 1), emissiveMat('#fef08a', 3.1));
  core.position.y = 0.65;
  g.add(core);
  const spikes = [];
  for (let i = 0; i < 10; i++) {
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.78, 6), emissiveMat(color, 2.5));
    const phi = Math.acos(1 - (2 * (i + 0.5)) / 10);
    const theta = Math.PI * (1 + Math.sqrt(5)) * i;
    spike.position.set(Math.sin(phi) * Math.cos(theta) * 0.35, 0.65 + Math.cos(phi) * 0.35, Math.sin(phi) * Math.sin(theta) * 0.35);
    spike.lookAt(spike.position.clone().multiplyScalar(2));
    spike.rotateX(Math.PI / 2);
    g.add(spike);
    spikes.push(spike);
  }
  return finalizeGadget(g, 'prop', (t, p) => {
    const s = 0.65 + Math.sin(Math.min(1, p * 1.3) * Math.PI) * 0.65 + Math.sin(t * 14) * 0.05;
    g.scale.setScalar(Math.max(0.35, s));
  });
}

function createSpotlightCone(params = {}) {
  const g = new THREE.Group();
  const color = String(params.color ?? '#fef08a');
  const height = Number(params.height ?? 3.8);
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 0.32, 14), pbr('#1e293b', 0.35, 0.8));
  lamp.position.y = height;
  g.add(lamp);
  const cone = new THREE.Mesh(
    new THREE.ConeGeometry(1.35, height, 24, 1, true),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false }),
  );
  cone.position.y = height / 2;
  g.add(cone);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(1.3, 24), emissiveMat(color, 1.5));
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.02;
  g.add(pool);
  return finalizeGadget(g, 'prop', (t) => {
    cone.rotation.y = t * 0.3;
  });
}

function createWaterRipplePool(params = {}) {
  const g = new THREE.Group();
  const radius = Number(params.radius ?? 1.55);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.14, 10, 32), pbr('#94a3b8', 0.78, 0.08));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.1;
  g.add(rim);

  const water = new THREE.Mesh(
    new THREE.CircleGeometry(radius - 0.06, 32),
    new THREE.MeshPhysicalMaterial({ color: '#0ea5e9', roughness: 0.1, metalness: 0.1, clearcoat: 1.0, transparent: true, opacity: 0.82 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.08;
  g.add(water);

  const rings = [0.3, 0.65, 1.0].map((r) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r - 0.025, r + 0.025, 28),
      new THREE.MeshBasicMaterial({ color: '#e0f2fe', transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.105;
    g.add(ring);
    return ring;
  });

  return finalizeGadget(g, 'prop', (t) => {
    rings.forEach((ring, i) => {
      const phase = ((t * 0.45 + i * 0.33) % 1);
      ring.scale.setScalar(0.2 + phase * 1.15);
      ring.material.opacity = (1 - phase) * 0.65;
    });
  });
}

// ============================================================================
// GROUP 3: STORY & BUSINESS PROPS (7)
// ============================================================================

function createCoinStackPile(params = {}) {
  const g = new THREE.Group();
  const stacks = Number(params.stacks ?? 5);
  const gold = pbr('#f59e0b', 0.24, 0.88);
  for (let s = 0; s < stacks; s++) {
    const ang = (s / stacks) * Math.PI * 2;
    const rad = s === 0 ? 0 : 0.34;
    const coins = 4 + ((s * 3) % 7);
    for (let c = 0; c < coins; c++) {
      const coin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.045, 16), gold);
      coin.position.set(Math.cos(ang) * rad, 0.025 + c * 0.048, Math.sin(ang) * rad);
      g.add(coin);
    }
  }
  return finalizeGadget(g, 'prop', (t) => {
    g.rotation.y = Math.sin(t * 0.7) * 0.12;
  });
}

function createGoldBarStack(params = {}) {
  const g = new THREE.Group();
  const gold = pbr('#eab308', 0.2, 0.92);
  const rows = Number(params.rows ?? 3);
  for (let r = 0; r < rows; r++) {
    const count = rows - r;
    for (let i = 0; i < count; i++) {
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.44, 4), gold);
      bar.rotation.z = Math.PI / 2;
      bar.rotation.y = Math.PI / 4;
      const xOff = (i - (count - 1) / 2) * 0.28;
      bar.position.set(xOff, 0.1 + r * 0.18, 0);
      g.add(bar);
    }
  }
  return finalizeGadget(g, 'prop');
}

function createMagnifyingGlass(params = {}) {
  const g = new THREE.Group();
  const scale = Number(params.scale ?? 1.0);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.06, 12, 28), pbr('#1e293b', 0.3, 0.82));
  rim.position.set(0, 1.05, 0);
  g.add(rim);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.43, 28), glassMat('#e0f2fe', 0.35));
  lens.position.set(0, 1.05, 0);
  g.add(lens);
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, 0.65, 12), pbr('#78350f', 0.6, 0.12));
  handle.position.set(0, 0.32, 0);
  g.add(handle);
  g.scale.setScalar(scale);
  return finalizeGadget(g, 'prop', (t) => {
    g.rotation.z = Math.sin(t * 1.4) * 0.12;
  });
}

function createBlueprintTable(params = {}) {
  const g = new THREE.Group();
  const w = Number(params.width ?? 2.0);
  const d = Number(params.depth ?? 1.2);
  addOutlinedBox(g, w, 0.09, d, '#92400e', 0, 0.84, 0);
  for (const lx of [-w / 2 + 0.14, w / 2 - 0.14]) {
    for (const lz of [-d / 2 + 0.14, d / 2 - 0.14]) {
      addOutlinedBox(g, 0.1, 0.82, 0.1, '#475569', lx, 0.41, lz);
    }
  }
  const { tex } = makeCanvasTexture(512, 320, (ctx, cw, ch) => {
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, cw, ch);
    ctx.strokeStyle = 'rgba(219,234,254,0.45)';
    ctx.lineWidth = 2;
    for (let x = 0; x < cw; x += 32) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, ch); ctx.stroke();
    }
    for (let y = 0; y < ch; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(cw, y); ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.strokeRect(70, 50, 370, 220);
    ctx.beginPath(); ctx.arc(255, 160, 72, 0, Math.PI * 2); ctx.stroke();
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.82, d * 0.78), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
  sheet.rotation.x = -Math.PI / 2;
  sheet.position.set(0, 0.895, 0);
  g.add(sheet);
  return finalizeGadget(g, 'furniture');
}

function createTrafficBarrier(params = {}) {
  const g = new THREE.Group();
  const width = Number(params.width ?? 2.2);
  addOutlinedBox(g, 0.14, 0.85, 0.52, '#334155', -width / 2 + 0.15, 0.425, 0);
  addOutlinedBox(g, 0.14, 0.85, 0.52, '#334155', width / 2 - 0.15, 0.425, 0);
  const { tex } = makeCanvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ef4444';
    for (let x = -128; x < w + 128; x += 96) {
      ctx.beginPath();
      ctx.moveTo(x, 0); ctx.lineTo(x + 48, 0); ctx.lineTo(x + 12, h); ctx.lineTo(x - 36, h);
      ctx.closePath(); ctx.fill();
    }
  });
  const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.34, 0.1), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 }));
  plank.position.set(0, 0.68, 0);
  g.add(plank);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 10), emissiveMat('#f59e0b', 2.4));
  beacon.position.set(0, 0.94, 0);
  g.add(beacon);
  return finalizeGadget(g, 'prop', (t) => {
    beacon.material.emissiveIntensity = 1.4 + Math.abs(Math.sin(t * 4.5)) * 1.6;
  });
}

function createFloatingArrow3D(params = {}) {
  const g = new THREE.Group();
  const color = String(params.color ?? '#22c55e');
  const dir = String(params.direction ?? 'down');
  const arrow = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.65, 14), emissiveMat(color, 2.2));
  shaft.position.y = 0.65;
  arrow.add(shaft);
  const head = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.45, 14), emissiveMat(color, 2.4));
  head.position.y = 0.15;
  head.rotation.x = Math.PI;
  arrow.add(head);
  if (dir === 'up') arrow.rotation.z = Math.PI;
  arrow.position.y = 1.25;
  g.add(arrow);
  return finalizeGadget(g, 'prop', (t) => {
    arrow.position.y = 1.25 + Math.sin(t * 3.5) * 0.18;
    arrow.rotation.y = t * 1.4;
  });
}

function createWarningSignPost(params = {}) {
  const g = new THREE.Group();
  const rawLabel = String(params.label ?? params.title ?? 'NOTICE').replace(/_/g, ' ');
  const sub = String(params.subtitle ?? params.sub ?? '').replace(/_/g, ' ');
  const bg = String(params.bgColor ?? params.color ?? '#facc15');
  const isLong = rawLabel.length > 3 || Boolean(sub);
  addCyl(g, 0.055, 0.065, 2.0, 10, '#475569', 0, 1.0, 0);
  addOutlinedBox(g, 0.42, 0.08, 0.42, '#334155', 0, 0.04, 0);

  if (isLong) {
    const w = Math.min(1.85, Math.max(1.15, rawLabel.length * 0.11));
    const h = sub ? 0.72 : 0.56;
    const fSize = rawLabel.length > 16 ? 56 : rawLabel.length > 10 ? 74 : 96;
    addOutlinedBox(g, w + 0.08, h + 0.08, 0.09, '#0f172a', 0, 1.98, 0);
    const lines = sub
      ? [
          { text: rawLabel.slice(0, 24), y: 0.36, color: '#0f172a', font: `900 ${fSize}px sans-serif` },
          { text: sub.slice(0, 28), y: 0.72, color: '#7f1d1d', font: '800 56px sans-serif' },
        ]
      : [{ text: rawLabel.slice(0, 24), y: 0.54, color: '#0f172a', font: `900 ${fSize}px sans-serif` }];
    const badge = createCrispBadge(w, h, bg, '#0f172a', lines);
    badge.position.set(0, 1.98, 0.055);
    g.add(badge);
  } else {
    const badge = createCrispBadge(0.76, 0.76, bg, '#0f172a', [
      { text: rawLabel, y: 0.54, color: '#0f172a', font: '900 260px sans-serif' },
    ]);
    badge.position.set(0, 2.02, 0.07);
    g.add(badge);
  }
  return finalizeGadget(g, 'pole');
}

// ============================================================================
// GROUP 4: LANDSCAPE & CROWD STRUCTURES (5)
// ============================================================================

function createStadiumBleachers(params = {}) {
  const g = new THREE.Group();
  const width = Number(params.width ?? 6.2);
  const tiers = Number(params.tiers ?? 4);
  for (let t = 0; t < tiers; t++) {
    const h = 0.42 + t * 0.42;
    const z = -t * 0.68;
    addOutlinedBox(g, width, 0.12, 0.56, '#cbd5e1', 0, h, z);
    addOutlinedBox(g, width, h, 0.14, '#475569', 0, h / 2, z - 0.24);
  }
  addOutlinedBox(g, 0.12, tiers * 0.45 + 0.5, tiers * 0.7, '#334155', -width / 2, (tiers * 0.45) / 2, -(tiers * 0.34));
  addOutlinedBox(g, 0.12, tiers * 0.45 + 0.5, tiers * 0.7, '#334155', width / 2, (tiers * 0.45) / 2, -(tiers * 0.34));
  return finalizeGadget(g, 'building');
}

function createConveyorBelt(params = {}) {
  const g = new THREE.Group();
  const length = Number(params.length ?? 4.8);
  const width = Number(params.width ?? 1.15);
  addOutlinedBox(g, length, 0.26, width, '#334155', 0, 0.56, 0);
  for (const lx of [-length / 2 + 0.3, 0, length / 2 - 0.3]) {
    addOutlinedBox(g, 0.16, 0.45, width * 0.9, '#64748b', lx, 0.225, 0);
  }
  const belt = new THREE.Mesh(new THREE.BoxGeometry(length - 0.12, 0.05, width - 0.14), pbr('#0f172a', 0.85, 0.1));
  belt.position.y = 0.71;
  g.add(belt);
  const boxes = [];
  for (let i = 0; i < 4; i++) {
    const pkg = addOutlinedBox(g, 0.46, 0.36, 0.42, ['#b45309', '#0284c7', '#be123c', '#047857'][i], 0, 0.92, 0);
    boxes.push({ pkg, phase: i / 4 });
  }
  return finalizeGadget(g, 'furniture', (t) => {
    for (const b of boxes) {
      const u = (t * 0.18 + b.phase) % 1;
      b.pkg.position.x = -length * 0.42 + u * (length * 0.84);
    }
  });
}

function createWoodenCrateStack(params = {}) {
  const g = new THREE.Group();
  const count = Number(params.count ?? 4);
  const positions = [
    [-0.45, 0.35, 0],
    [0.35, 0.35, 0.1],
    [-0.05, 0.35, -0.68],
    [-0.05, 1.05, -0.05],
  ];
  for (let i = 0; i < Math.min(count, positions.length); i++) {
    const [x, y, z] = positions[i];
    addOutlinedBox(g, 0.7, 0.7, 0.7, i % 2 === 0 ? '#a16207' : '#92400e', x, y, z);
  }
  return finalizeGadget(g, 'prop');
}

function createGlassDisplayCase(params = {}) {
  const g = new THREE.Group();
  const accent = String(params.color ?? '#f59e0b');
  addOutlinedBox(g, 1.15, 0.88, 1.15, '#1e293b', 0, 0.44, 0);
  const glassBox = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.02, 1.02), glassMat('#e0f2fe', 0.28));
  glassBox.position.y = 1.39;
  g.add(glassBox);
  const artifact = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), emissiveMat(accent, 2.2));
  artifact.position.y = 1.38;
  g.add(artifact);
  return finalizeGadget(g, 'furniture', (t) => {
    artifact.rotation.y = t * 1.6;
    artifact.position.y = 1.38 + Math.sin(t * 2.5) * 0.06;
  });
}

function createLabWindTunnel(params = {}) {
  const g = new THREE.Group();
  const length = Number(params.length ?? 4.2);
  addOutlinedBox(g, length, 0.34, 1.85, '#334155', 0, 0.17, 0);
  const chamber = new THREE.Mesh(new THREE.BoxGeometry(length * 0.64, 1.45, 1.55), glassMat('#bae6fd', 0.24));
  chamber.position.set(0, 1.06, 0);
  g.add(chamber);
  // Intake & exhaust cowls
  const intake = new THREE.Mesh(new THREE.CylinderGeometry(0.82, 0.92, 0.75, 20), pbr('#475569', 0.4, 0.72));
  intake.rotation.z = Math.PI / 2;
  intake.position.set(-length * 0.45, 1.06, 0);
  g.add(intake);
  const fanPivot = new THREE.Group();
  fanPivot.position.set(-length * 0.42, 1.06, 0);
  for (let i = 0; i < 6; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.68, 0.18), pbr('#38bdf8', 0.3, 0.7));
    blade.rotation.x = (i / 6) * Math.PI * 2;
    fanPivot.add(blade);
  }
  g.add(fanPivot);
  return finalizeGadget(g, 'building', (t) => {
    fanPivot.rotation.x = t * 9.5;
  });
}

const GADGET_FACTORIES = {
  thermometer_gauge: createThermometerGauge,
  analog_clock: createAnalogClock,
  pie_clock_3d: createPieClock3D,
  bar_chart_3d: createBarChart3D,
  price_counter_board: createPriceCounterBoard,
  speedometer_dial: createSpeedometerDial,
  energy_beam: createEnergyBeam,
  airflow_streamlines: createAirflowStreamlines,
  heat_shimmer_curls: createHeatShimmerCurls,
  impact_crater_patch: createImpactCraterPatch,
  explosion_burst_3d: createExplosionBurst3D,
  spotlight_cone: createSpotlightCone,
  water_ripple_pool: createWaterRipplePool,
  coin_stack_pile: createCoinStackPile,
  gold_bar_stack: createGoldBarStack,
  magnifying_glass: createMagnifyingGlass,
  blueprint_table: createBlueprintTable,
  traffic_barrier: createTrafficBarrier,
  floating_arrow_3d: createFloatingArrow3D,
  warning_sign_post: createWarningSignPost,
  stadium_bleachers: createStadiumBleachers,
  conveyor_belt: createConveyorBelt,
  wooden_crate_stack: createWoodenCrateStack,
  glass_display_case: createGlassDisplayCase,
  lab_wind_tunnel: createLabWindTunnel,
};

export function createParametricGadget(name, params = {}) {
  const key = String(name || '').toLowerCase().replace(/[^a-z0-9_]/g, '_');
  const factory = GADGET_FACTORIES[key];
  if (!factory) {
    throw new Error(`Unknown parametric 3D gadget: "${name}". Valid: ${GADGET_NAMES.join(', ')}`);
  }
  return factory(params);
}
