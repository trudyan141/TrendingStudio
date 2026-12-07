/**
 * Full 360° Parametric Architectural Set Builder (`engines/threejs-2d3d/architectural_set_builder.js`)
 *
 * Renders ANY `SetKitBlueprint` JSON (all 12 built-in starter kits + any AI-generated & saved custom kits)
 * into a 4-layer cinema-grade 3D environment:
 *  - Layer 0: True PBR floor (wood, brick, tile, marble, cobblestone, asphalt+road markings, turf, metal+grid)
 *  - Layer 1: Full 360° Indoor Enclosure (4 walls + ceiling + wainscoting + framed windows + volumetric god-rays + fixtures)
 *             OR Complete Outdoor Street / Plaza / Nature + Windowed Skyline + 3D Clouds
 *  - Layer 2: Mural / Storefront Signage Slots (AI-painted PNG or crisp dynamic Canvas signboard) + optional 360° AI Panorama Dome
 *  - Layer 3: Perimeter Architectural Dressing (CC0 `.glb` vault models with rich procedural fallbacks)
 */
import * as THREE from 'three';
import { GroundedSkybox } from 'three/addons/objects/GroundedSkybox.js';
import { createLandscapeBackdrop, createStylizedClouds } from '/landscape_backdrop.js';
import {
  createAsphaltPBR,
  createBrickPBR,
  createBrushedMetalPBR,
  createCobblestonePBR,
  createMarblePBR,
  createPavementPBR,
  createTilePBR,
  createTurfPBR,
  createWoodPBR,
} from '/pbr_textures.js';
import {
  createDetailedBuilding,
  createLushTree,
  createStreetLamp,
  createStyledCar,
} from '/prefabs.js';
import { addCyl, addOutlinedBox } from '/props.js';

const texLoader = new THREE.TextureLoader();

export function buildRichFloorMaterial(floorSpec = {}) {
  const kind = floorSpec.material || 'pavement';
  const color = floorSpec.color;
  const roughness = floorSpec.roughness;
  const metalness = floorSpec.reflectivity !== undefined ? floorSpec.reflectivity * 0.55 : undefined;

  switch (kind) {
    case 'asphalt':
      return new THREE.MeshStandardMaterial({
        ...createAsphaltPBR({ repeat: [12, 12] }),
        roughness: roughness ?? 0.85,
        metalness: metalness ?? 0.08,
      });
    case 'brick':
      return new THREE.MeshStandardMaterial({
        ...createBrickPBR({ brick: color || '#9a4d3a', repeat: [10, 10] }),
        roughness: roughness ?? 0.84,
      });
    case 'wood':
      return new THREE.MeshStandardMaterial({
        ...createWoodPBR({ repeat: [8, 8] }),
        color: color ? new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.42) : undefined,
        roughness: roughness ?? 0.64,
        metalness: metalness ?? 0.04,
      });
    case 'metal':
      return new THREE.MeshStandardMaterial({
        ...createBrushedMetalPBR({ base: color || '#1e293b', repeat: [8, 8] }),
        roughness: roughness ?? 0.3,
        metalness: metalness ?? 0.58,
      });
    case 'turf':
      return new THREE.MeshStandardMaterial({
        ...createTurfPBR({ base: color || '#3a7d44', repeat: [12, 12] }),
        roughness: roughness ?? 0.9,
        metalness: 0.02,
      });
    case 'tile':
      return new THREE.MeshStandardMaterial({
        ...createTilePBR({ base: color || '#cbd5e1', repeat: [10, 10] }),
        roughness: roughness ?? 0.32,
        metalness: metalness ?? 0.16,
      });
    case 'cobblestone':
      return new THREE.MeshStandardMaterial({
        ...createCobblestonePBR({ base: color || '#8d8378', repeat: [10, 10] }),
        roughness: roughness ?? 0.86,
        metalness: 0.04,
      });
    case 'marble':
      return new THREE.MeshStandardMaterial({
        ...createMarblePBR({ base: color || '#e8eef5', repeat: [8, 8] }),
        roughness: roughness ?? 0.24,
        metalness: metalness ?? 0.12,
      });
    default:
      return new THREE.MeshStandardMaterial({
        ...createPavementPBR({ repeat: [12, 12] }),
        roughness: roughness ?? 0.84,
      });
  }
}

function buildWallMaterial(wallMaterial, wallColor) {
  const col = wallColor || '#475569';
  switch (wallMaterial) {
    case 'brick':
      return new THREE.MeshStandardMaterial({
        ...createBrickPBR({ brick: col, repeat: [6, 3] }),
        roughness: 0.85,
      });
    case 'wood_panel':
      return new THREE.MeshStandardMaterial({
        ...createWoodPBR({ repeat: [5, 2] }),
        color: new THREE.Color(col).lerp(new THREE.Color('#ffffff'), 0.35),
        roughness: 0.72,
      });
    case 'steel_panel':
      return new THREE.MeshStandardMaterial({
        ...createBrushedMetalPBR({ base: col, repeat: [4, 2] }),
        roughness: 0.38,
        metalness: 0.56,
      });
    case 'stone':
      return new THREE.MeshStandardMaterial({
        ...createCobblestonePBR({ base: col, repeat: [5, 3] }),
        roughness: 0.88,
      });
    case 'glass_curtain':
      return new THREE.MeshPhysicalMaterial({
        color: col,
        roughness: 0.16,
        metalness: 0.45,
        clearcoat: 0.7,
      });
    default:
      return new THREE.MeshStandardMaterial({
        color: col,
        roughness: 0.78,
        metalness: 0.06,
      });
  }
}

function createCanvasMuralMesh(slot, titleOverride) {
  const [w, h] = slot.size || [3.8, 1.5];
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({
    color: slot.frameColor || '#1e293b',
    roughness: 0.45,
    metalness: 0.25,
  });
  const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.1), frameMat);
  group.add(frame);

  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = Math.max(256, Math.round(1024 * (h / w)));
  const ctx = canvas.getContext('2d');
  const bg = slot.bgColor || '#0f172a';
  const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
  grad.addColorStop(0, bg);
  grad.addColorStop(1, '#1e293b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = slot.frameColor || '#f59e0b';
  ctx.lineWidth = 12;
  ctx.strokeRect(16, 16, canvas.width - 32, canvas.height - 32);

  const title = (titleOverride || slot.defaultTitle || slot.label || 'STUDIO STAGE').toUpperCase();
  const sub = slot.defaultSubtitle || '';

  ctx.fillStyle = slot.textColor || '#fef3c7';
  const fontSize = title.length > 22 ? 56 : 70;
  ctx.font = `900 ${fontSize}px "Avenir Next", "Helvetica Neue", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title.slice(0, 32), canvas.width / 2, sub ? canvas.height * 0.42 : canvas.height * 0.5);

  if (sub) {
    ctx.fillStyle = '#93c5fd';
    ctx.font = '700 38px "Avenir Next", "Helvetica Neue", sans-serif';
    ctx.fillText(sub.slice(0, 42), canvas.width / 2, canvas.height * 0.72);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.42,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: tex,
      emissiveIntensity: slot.emissive ? 0.55 : 0.2,
    }),
  );
  face.position.z = 0.056;
  group.add(face);
  return group;
}

async function createMuralSlotMesh(slot, aiImageUrl, titleOverride) {
  const [w, h] = slot.size || [3.8, 1.5];
  if (aiImageUrl) {
    try {
      const tex = await texLoader.loadAsync(aiImageUrl);
      tex.colorSpace = THREE.SRGBColorSpace;
      const g = new THREE.Group();
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.18, h + 0.18, 0.1),
        new THREE.MeshStandardMaterial({ color: slot.frameColor || '#1e293b', roughness: 0.45, metalness: 0.2 }),
      );
      g.add(frame);
      const face = new THREE.Mesh(
        new THREE.PlaneGeometry(w, h),
        new THREE.MeshStandardMaterial({
          map: tex,
          roughness: 0.48,
          emissive: new THREE.Color('#ffffff'),
          emissiveMap: tex,
          emissiveIntensity: slot.emissive ? 0.4 : 0.15,
        }),
      );
      face.position.z = 0.056;
      g.add(face);
      return g;
    } catch {
      // Fall back to canvas signboard
    }
  }
  return createCanvasMuralMesh(slot, titleOverride);
}

function buildDressingFallbackFromQuery(item) {
  const q = String(item.query || '').toLowerCase();
  const g = new THREE.Group();
  if (/building|house|shop|tower|factory|store|apartment|skyscraper/.test(q)) {
    return createDetailedBuilding({ wallColor: item.color || '#d9c7b0', width: 3.4, height: 5.2, depth: 3.0 });
  }
  if (/tree|pine|oak|bush|forest|palm/.test(q)) return createLushTree(1.0);
  if (/lamp|light|pole/.test(q)) return createStreetLamp();
  if (/car|taxi|van|truck|sedan/.test(q)) return createStyledCar(item.color || '#ef4444', false);
  if (/counter|bar|espresso|kiosk/.test(q)) {
    addOutlinedBox(g, 2.2, 1.05, 0.9, item.color || '#78350f', 0, 0.525, 0);
    addOutlinedBox(g, 2.35, 0.1, 1.02, '#fde68a', 0, 1.08, 0);
    return g;
  }
  if (/shelf|bookcase|cabinet|locker|rack/.test(q)) {
    addOutlinedBox(g, 1.8, 2.2, 0.45, item.color || '#5c3a21', 0, 1.1, 0);
    for (let sy = 0.5; sy <= 1.8; sy += 0.6) {
      addOutlinedBox(g, 1.65, 0.08, 0.48, '#a16207', 0, sy, 0.03);
    }
    return g;
  }
  if (/table|desk/.test(q)) {
    addOutlinedBox(g, 1.4, 0.09, 0.9, item.color || '#78350f', 0, 0.78, 0);
    for (const lx of [-0.58, 0.58]) {
      for (const lz of [-0.36, 0.36]) {
        addOutlinedBox(g, 0.09, 0.76, 0.09, '#3e2723', lx, 0.38, lz);
      }
    }
    return g;
  }
  if (/bench|sofa|chair|seat/.test(q)) {
    addOutlinedBox(g, 1.8, 0.1, 0.55, item.color || '#7c4a2d', 0, 0.48, 0);
    addOutlinedBox(g, 1.8, 0.48, 0.09, item.color || '#7c4a2d', 0, 0.74, -0.24);
    addOutlinedBox(g, 0.1, 0.46, 0.48, '#1e293b', -0.75, 0.23, 0);
    addOutlinedBox(g, 0.1, 0.46, 0.48, '#1e293b', 0.75, 0.23, 0);
    return g;
  }
  if (/plant|flower|pot/.test(q)) {
    addCyl(g, 0.26, 0.2, 0.45, 10, '#9a3412', 0, 0.225, 0);
    const bush = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.46, 1),
      new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.85 }),
    );
    bush.position.y = 0.78;
    g.add(bush);
    return g;
  }
  if (/column|pillar|pipe/.test(q)) {
    addCyl(g, 0.28, 0.32, 4.8, 12, item.color || '#475569', 0, 2.4, 0);
    return g;
  }
  if (/screen|monitor|computer|hologram/.test(q)) {
    addOutlinedBox(g, 1.6, 2.2, 0.25, '#0f172a', 0, 1.1, 0);
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.38, 1.5),
      new THREE.MeshStandardMaterial({
        color: item.color || '#0ea5e9',
        emissive: new THREE.Color(item.color || '#0ea5e9'),
        emissiveIntensity: 1.4,
        roughness: 0.2,
      }),
    );
    glow.position.set(0, 1.28, 0.135);
    g.add(glow);
    return g;
  }
  addOutlinedBox(g, 0.9, 0.9, 0.9, item.color || '#92400e', 0, 0.45, 0);
  return g;
}

/**
 * Full 360° enclosed 4-wall + ceiling architectural room with wainscoting, framed glowing windows,
 * volumetric light shafts, and glowing ceiling fixtures (ZERO black void exposure!).
 */
function buildIndoorEnclosure(parent, kit) {
  const rb = kit.roomBounds || { halfWidth: 7.5, height: 5.4, minZ: -6.5, maxZ: 9.5 };
  const W = rb.halfWidth * 2;
  const D = rb.maxZ - rb.minZ;
  const centerZ = (rb.minZ + rb.maxZ) / 2;
  const H = rb.height;
  const arch = kit.architecture || {};

  const wallMat = buildWallMaterial(arch.wallMaterial, arch.wallColor);
  const trimMat = new THREE.MeshStandardMaterial({
    color: arch.trimColor || '#1e293b',
    roughness: 0.5,
    metalness: 0.22,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: arch.accentColor || '#334155',
    roughness: 0.62,
  });
  const ceilMat = new THREE.MeshStandardMaterial({
    color: arch.trimColor || '#1e293b',
    roughness: 0.84,
  });

  // 4 Enclosed Walls
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, H, 0.35), wallMat);
  backWall.position.set(0, H / 2, rb.minZ);
  backWall.receiveShadow = true;
  parent.add(backWall);

  const frontWall = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, H, 0.35), wallMat);
  frontWall.position.set(0, H / 2, rb.maxZ);
  frontWall.name = 'arch_front_wall';
  frontWall.userData.qaKind = 'architecture';
  frontWall.receiveShadow = true;
  parent.add(frontWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, H, D + 0.6), wallMat);
  leftWall.name = 'arch_left_wall';
  leftWall.userData.qaKind = 'architecture';
  leftWall.position.set(-rb.halfWidth, H / 2, centerZ);
  leftWall.receiveShadow = true;
  parent.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.35, H, D + 0.6), wallMat);
  rightWall.name = 'arch_right_wall';
  rightWall.userData.qaKind = 'architecture';
  rightWall.position.set(rb.halfWidth, H / 2, centerZ);
  rightWall.receiveShadow = true;
  parent.add(rightWall);

  // Full Ceiling
  const ceiling = new THREE.Mesh(new THREE.BoxGeometry(W + 0.6, 0.3, D + 0.6), ceilMat);
  ceiling.name = 'arch_ceiling';
  ceiling.userData.qaKind = 'architecture';
  ceiling.position.set(0, H, centerZ);
  parent.add(ceiling);

  // Wainscoting & Crown Molding Trim
  if (arch.wainscoting !== false) {
    const baseBack = new THREE.Mesh(new THREE.BoxGeometry(W, 1.05, 0.42), accentMat);
    baseBack.position.set(0, 0.525, rb.minZ + 0.06);
    parent.add(baseBack);

    const railBack = new THREE.Mesh(new THREE.BoxGeometry(W, 0.1, 0.46), trimMat);
    railBack.position.set(0, 1.08, rb.minZ + 0.08);
    parent.add(railBack);

    for (const sx of [-1, 1]) {
      const sideBase = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.05, D), accentMat);
      sideBase.position.set(sx * (rb.halfWidth - 0.06), 0.525, centerZ);
      parent.add(sideBase);
    }
  }

  // Ceiling Architectural Beams / Neon Grid / Skylight Ribs
  if (arch.ceilingType === 'beams' || arch.ceilingType === 'coffered' || arch.ceilingType === 'industrial_pipes') {
    for (let z = rb.minZ + 1.5; z <= rb.maxZ - 1.5; z += 2.6) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(W, 0.24, 0.24), trimMat);
      beam.name = 'arch_ceiling_beam';
      beam.userData.qaKind = 'architecture';
      beam.position.set(0, H - 0.2, z);
      parent.add(beam);
    }
  } else if (arch.ceilingType === 'neon_grid') {
    const neonCol = arch.accentColor || '#38bdf8';
    const neonMat = new THREE.MeshStandardMaterial({
      color: neonCol,
      emissive: new THREE.Color(neonCol),
      emissiveIntensity: 2.2,
      toneMapped: false,
    });
    for (let x = -rb.halfWidth + 2; x <= rb.halfWidth - 2; x += 3.2) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, D * 0.85), neonMat);
      strip.name = 'arch_neon_strip';
      strip.userData.qaKind = 'architecture';
      strip.position.set(x, H - 0.18, centerZ);
      parent.add(strip);
    }
  }

  // Framed Glowing Windows + Subtle Volumetric God-Ray Light Shafts
  if (arch.windows && arch.windows.count > 0) {
    const winCount = Math.min(4, arch.windows.count);
    const viewCol = arch.windows.glowColor || '#bae6fd';
    const winGlassMat = new THREE.MeshStandardMaterial({
      color: viewCol,
      emissive: new THREE.Color(viewCol),
      emissiveIntensity: 1.35,
      roughness: 0.12,
    });
    for (let i = 0; i < winCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const wz = rb.minZ + 3.0 + Math.floor(i / 2) * 4.0;
      const wGroup = new THREE.Group();
      const winH = arch.windows.style === 'floor_to_ceiling' ? H * 0.72 : 2.1;
      const winW = 1.85;
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.16, winH + 0.18, winW + 0.18), trimMat);
      const pane = new THREE.Mesh(new THREE.BoxGeometry(0.2, winH, winW), winGlassMat);
      const barV = new THREE.Mesh(new THREE.BoxGeometry(0.22, winH, 0.06), trimMat);
      const barH = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, winW), trimMat);
      wGroup.add(frame, pane, barV, barH);
      wGroup.position.set(side * (rb.halfWidth - 0.14), arch.windows.style === 'floor_to_ceiling' ? H * 0.44 : 2.65, wz);
      parent.add(wGroup);

      if (arch.windows.godRays) {
        const rayMat = new THREE.MeshBasicMaterial({
          color: viewCol,
          transparent: true,
          opacity: 0.08,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
        });
        const ray = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5.2), rayMat);
        ray.position.set(side * (rb.halfWidth - 1.6), 2.1, wz);
        ray.rotation.z = side * 0.55;
        ray.rotation.y = side * 0.35;
        parent.add(ray);
      }
    }
  }

  // Hanging / Ceiling Lighting Fixtures (HDR Emissive bulbs for Cinema Bloom)
  const lf = arch.lightingFixtures;
  if (lf && lf.count > 0) {
    const count = Math.min(5, Math.max(2, lf.count));
    const bulbMat = new THREE.MeshStandardMaterial({
      color: lf.color || '#fde68a',
      emissive: new THREE.Color(lf.color || '#fde68a'),
      emissiveIntensity: Math.max(1.8, Math.min(3.2, lf.intensity || 2.4)),
      toneMapped: false,
    });
    for (let i = 0; i < count; i++) {
      const fx = ((i / (count - 1)) - 0.5) * (W * 0.62);
      const fz = rb.minZ + 3.2 + (i % 2) * 2.2;
      const fixGroup = new THREE.Group();
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.05, 6), trimMat);
      cord.position.y = H - 0.52;
      fixGroup.add(cord);
      if (lf.type === 'led_tube' || lf.type === 'neon_strip') {
        const tube = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 0.14), bulbMat);
        tube.position.y = H - 1.05;
        fixGroup.add(tube);
      } else {
        const shade = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.24, 12, 1, true), trimMat);
        shade.position.y = H - 1.0;
        fixGroup.add(shade);
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bulbMat);
        bulb.position.y = H - 1.12;
        fixGroup.add(bulb);
      }
      fixGroup.position.set(fx, 0, fz);
      parent.add(fixGroup);
    }
  }
}

/**
 * Main entry point: builds a full 4-layer 360° Studio Stage from `SetKitBlueprint`.
 */
export async function buildArchitecturalSet(parent, kit, stageMeta, { loadGlbCloned }) {
  const setGroup = new THREE.Group();
  setGroup.name = `setkit_${kit.id}`;
  parent.add(setGroup);

  const isIndoor = kit.kind === 'indoor_enclosed' || kit.kind === 'studio_cyclorama';
  const floorSpec = kit.architecture?.floor || { material: stageMeta?.groundMaterial || 'pavement' };

  // 1. True PBR Floor + optional road markings / studio tech grid
  const floorSize = isIndoor ? 32 : 76;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(floorSize, floorSize),
    buildRichFloorMaterial(floorSpec),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  setGroup.add(floor);

  if (floorSpec.roadMarkings) {
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 4.4),
      new THREE.MeshStandardMaterial({ ...createAsphaltPBR({ repeat: [14, 2] }), roughness: 0.84 }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0.012, 3.8);
    road.receiveShadow = true;
    setGroup.add(road);

    const dashMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    for (let dx = -24; dx <= 24; dx += 3.2) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.14), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(dx, 0.02, 3.8);
      setGroup.add(dash);
    }
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(60, 0.14, 0.24),
      new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.85 }),
    );
    curb.position.set(0, 0.07, 1.55);
    curb.receiveShadow = true;
    setGroup.add(curb);
  }

  if (kit.kind === 'studio_cyclorama' || floorSpec.material === 'metal') {
    const gridCol = kit.architecture?.accentColor || '#38bdf8';
    const grid = new THREE.GridHelper(24, 24, gridCol, '#1e293b');
    grid.position.y = 0.015;
    const mats = Array.isArray(grid.material) ? grid.material : [grid.material];
    mats.forEach((m) => { m.transparent = true; m.opacity = 0.34; });
    setGroup.add(grid);
  }

  // 2. Indoor 360° Enclosure OR Outdoor Windowed Horizon + Clouds
  if (isIndoor) {
    buildIndoorEnclosure(setGroup, kit);
  } else {
    const bd = kit.skyAndHorizon?.backdropStyle || 'london_city';
    if (bd && bd !== 'none' && bd !== 'indoor') {
      createLandscapeBackdrop(setGroup, {
        preset: bd,
        clouds: kit.skyAndHorizon?.clouds !== false,
      });
    } else if (kit.skyAndHorizon?.clouds) {
      createStylizedClouds(setGroup, { count: 10 });
    }
  }

  // 3. Optional 360° AI Painted Sky / GroundedSkybox Equirectangular Panorama
  const panoUrl = kit.skyAndHorizon?.resolvedPanoramaUrl || stageMeta?.resolvedPanoramaUrl;
  const useGrounded = Boolean(kit.skyAndHorizon?.useGroundedSkybox || String(kit.id || '').startsWith('ai_panorama'));
  if (panoUrl) {
    try {
      const panoTex = await texLoader.loadAsync(panoUrl);
      panoTex.colorSpace = THREE.SRGBColorSpace;
      if (useGrounded && !isIndoor) {
        panoTex.mapping = THREE.EquirectangularReflectionMapping;
        const skybox = new GroundedSkybox(panoTex, 15, 65);
        skybox.name = 'grounded_skybox_360';
        skybox.position.y = 14.95;
        setGroup.add(skybox);
        // Add a soft shadow-catching plane blended over the GroundedSkybox ground
        const shadowCatcher = new THREE.Mesh(
          new THREE.PlaneGeometry(42, 42),
          new THREE.ShadowMaterial({ opacity: 0.34 }),
        );
        shadowCatcher.rotation.x = -Math.PI / 2;
        shadowCatcher.position.y = 0.012;
        shadowCatcher.receiveShadow = true;
        setGroup.add(shadowCatcher);
        // Tone down opaque procedural floor into a subtle matching mat so GroundedSkybox terrain blends cleanly
        if (floor.material) {
          floor.material.transparent = true;
          floor.material.opacity = 0.32;
        }
      } else {
        const dome = new THREE.Mesh(
          new THREE.CylinderGeometry(isIndoor ? 11.5 : 44, isIndoor ? 11.5 : 44, isIndoor ? 8 : 26, 32, 1, true),
          new THREE.MeshBasicMaterial({ map: panoTex, side: THREE.BackSide }),
        );
        dome.position.y = isIndoor ? 3.6 : 10;
        setGroup.add(dome);
      }
    } catch {
      // Optional panorama file absent
    }
  }

  // 4. Mount Mural / Storefront Signage Slots
  // Outdoor nature kits suppress floating murals by default unless explicitly requested via STAGE muralTitle/muralPrompt.
  // Any outdoor mural that IS rendered gets 2 grounded wooden/iron support posts anchored down to y = 0!
  const slots = kit.architecture?.muralSlots || [];
  const hasExplicitStageMural = Boolean(stageMeta?.muralTitle || stageMeta?.muralPrompt);
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    if (kit.kind === 'outdoor_nature' && !hasExplicitStageMural && !slot.resolvedMuralUrl) {
      continue;
    }
    const titleOverride = i === 0 && stageMeta?.muralTitle ? stageMeta.muralTitle : undefined;
    const mural = await createMuralSlotMesh(slot, slot.resolvedMuralUrl, titleOverride);
    const [mx, my, mz] = slot.position || [0, 2.8, -4.5];
    const [mw, mh] = slot.size || [3.6, 1.25];
    if (!isIndoor && my > mh * 0.5 + 0.15) {
      // Attach 2 grounded support posts from the bottom of the outdoor signboard straight down to y = 0
      const postHeight = my - mh * 0.5 + 0.08;
      const postMat = new THREE.MeshStandardMaterial({
        color: slot.frameColor || '#3e2723',
        roughness: 0.72,
        metalness: 0.25,
      });
      const baseMat = new THREE.MeshStandardMaterial({
        color: '#334155',
        roughness: 0.8,
        metalness: 0.35,
      });
      for (const sx of [-1, 1]) {
        const px = sx * (mw * 0.42);
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.08, postHeight, 10), postMat);
        post.position.set(px, -mh * 0.5 - postHeight * 0.5 + 0.04, 0);
        post.castShadow = true;
        post.receiveShadow = true;
        mural.add(post);

        const footing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.24), baseMat);
        footing.position.set(px, -my + 0.07, 0);
        footing.receiveShadow = true;
        mural.add(footing);
      }
    }
    mural.position.set(mx, my, mz);
    mural.rotation.y = ((slot.rotYDeg ?? 0) * Math.PI) / 180;
    setGroup.add(mural);
  }

  // 5. Perimeter Architectural Dressing (CC0 .glb vault models + procedural fallbacks)
  for (const item of kit.perimeterDressing || []) {
    let mesh = null;
    if (item.resolvedGlbUrl && typeof loadGlbCloned === 'function') {
      try {
        mesh = await loadGlbCloned(item.resolvedGlbUrl);
      } catch {
        mesh = null;
      }
    }
    if (!mesh) {
      mesh = buildDressingFallbackFromQuery(item);
    }
    mesh.name = `dressing_${item.id}`;
    mesh.scale.setScalar(item.scale ?? 1.0);
    const [ox, oy, oz] = item.offset || [0, 0, -5];
    mesh.position.set(ox, oy ?? 0, oz);
    mesh.rotation.y = ((item.rotYDeg ?? 0) * Math.PI) / 180;
    setGroup.add(mesh);
  }

  return setGroup;
}
