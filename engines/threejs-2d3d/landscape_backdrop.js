import * as THREE from 'three';
import { createWindowedFacadeTexture } from '/pbr_textures.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Stylized 3D layered cloud clusters floating high in outdoor skies.
 */
export function createStylizedClouds(parent, { count = 12, seed = 404, tint = '#ffffff' } = {}) {
  const g = new THREE.Group();
  g.name = 'stylized_clouds_3d';
  const rand = mulberry32(seed);
  const mat = new THREE.MeshStandardMaterial({
    color: tint,
    roughness: 0.92,
    metalness: 0.0,
    emissive: new THREE.Color(tint),
    emissiveIntensity: 0.12,
  });

  for (let i = 0; i < count; i++) {
    const cloud = new THREE.Group();
    const puffs = 3 + Math.floor(rand() * 3);
    for (let p = 0; p < puffs; p++) {
      const r = 1.6 + rand() * 1.9;
      const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat);
      puff.position.set((p - (puffs - 1) / 2) * 1.8, (rand() - 0.5) * 0.7, (rand() - 0.5) * 1.2);
      puff.scale.set(1.25, 0.72, 0.95);
      cloud.add(puff);
    }
    const ang = (i / count) * Math.PI * 1.8 - Math.PI * 0.9;
    const dist = 34 + rand() * 44;
    cloud.position.set(Math.sin(ang) * dist, 15 + rand() * 14, -10 - Math.cos(ang) * dist);
    g.add(cloud);
  }
  parent.add(g);
  return g;
}

/**
 * Reusable 3-Layer 180m Landscape & Horizon Backdrop Generator (v4 Windowed Facades + 3D Clouds)
 * Presets: 'london_city' | 'alpine_valley' | 'suburban_town' | 'industrial_airfield'
 *          | 'coastal_cliff' | 'night_megacity'
 */
export function createLandscapeBackdrop(
  parent,
  { preset = 'london_city', cool = false, seed = 707, clouds = true } = {}
) {
  const g = new THREE.Group();
  g.name = `landscape_${preset}`;
  const rand = mulberry32(seed);
  const isNight = preset === 'night_megacity';

  // Layer 0: Seamless 240m extended horizon ground plane (slightly below main street y=-0.04)
  const groundColors = {
    london_city: cool ? '#7b8794' : '#9c9286',
    alpine_valley: '#3f6e45',
    suburban_town: '#4f7f48',
    industrial_airfield: '#64748b',
    coastal_cliff: '#1d4e6e',
    night_megacity: '#0f172a',
  };
  const farGround = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({
      color: groundColors[preset] || '#8a857e',
      roughness: isNight ? 0.45 : 0.94,
      metalness: isNight ? 0.3 : 0.02,
    })
  );
  farGround.rotation.x = -Math.PI / 2;
  farGround.position.set(0, -0.04, -20);
  farGround.receiveShadow = true;
  g.add(farGround);

  if (preset === 'london_city' || preset === 'suburban_town' || preset === 'night_megacity') {
    const isCity = preset === 'london_city' || preset === 'night_megacity';
    const midColors = isNight
      ? ['#1e293b', '#0f172a', '#263449', '#312e81']
      : isCity
        ? ['#944b3c', '#7c4b3c', '#b49f89', '#64748b', '#475569']
        : ['#d9c7b0', '#c29270', '#8ea885', '#94a3b8'];

    const facadeMats = midColors.map((col, idx) => {
      const tex = createWindowedFacadeTexture({
        wallColor: col,
        night: isNight,
        cols: isCity ? 6 : 4,
        rows: isCity ? 10 : 5,
        seed: seed + idx * 31,
      });
      return new THREE.MeshStandardMaterial({
        map: tex.map,
        emissiveMap: tex.emissiveMap,
        emissive: new THREE.Color(isNight ? '#ffffff' : '#fde68a'),
        emissiveIntensity: isNight ? 1.5 : 0.25,
        roughness: 0.78,
        metalness: isNight ? 0.3 : 0.1,
      });
    });

    const glassTowerMat = new THREE.MeshPhysicalMaterial({
      color: isNight ? '#0ea5e9' : cool ? '#3b82f6' : '#0ea5e9',
      metalness: 0.72,
      roughness: 0.14,
      clearcoat: 0.8,
    });

    const roofMat = new THREE.MeshStandardMaterial({
      color: '#1e293b',
      roughness: 0.6,
      metalness: 0.25,
    });

    // Layer 1: Midground windowed urban blocks (ring r = 16m..38m, clear of central hero corridor)
    for (let i = 0; i < 34; i++) {
      const ang = (i / 34) * Math.PI * 2 + (rand() - 0.5) * 0.12;
      const isFrontCorridor = Math.cos(ang) > 0.55 && Math.abs(Math.sin(ang)) < 0.52;
      const dist = isFrontCorridor ? 34 + rand() * 16 : 16 + rand() * 20;
      const bx = Math.sin(ang) * dist;
      const bz = -2 + Math.cos(ang) * dist;
      if (bz < -2 && bz > -14 && Math.abs(bx) < 6.4) continue;

      const bw = 2.8 + rand() * 4.2;
      const bd = 2.8 + rand() * 4.0;
      const bh = isFrontCorridor ? 2.4 + rand() * 2.5 : (isCity ? 5.0 + rand() * 8.5 : 3.2 + rand() * 3.8);
      const mat = facadeMats[Math.floor(rand() * facadeMats.length)];
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      mesh.position.set(bx, bh / 2 - 0.03, bz);
      mesh.rotation.y = (rand() - 0.5) * 0.18;
      mesh.castShadow = dist < 24;
      mesh.receiveShadow = true;
      g.add(mesh);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(bw + 0.18, 0.24, bd + 0.18), roofMat);
      roof.position.set(bx, bh + 0.08, bz);
      roof.rotation.y = mesh.rotation.y;
      g.add(roof);
    }

    // Layer 2: Distant Iconic Windowed Skyline Silhouettes (z = -24..-85m)
    const skylineCount = isCity ? 36 : 20;
    for (let i = 0; i < skylineCount; i++) {
      const spread = (i / (skylineCount - 1) - 0.5) * 2.55;
      const dist = 36 + rand() * 52;
      const bx = Math.sin(spread) * dist;
      const bz = -6 - Math.cos(spread) * dist;
      const bw = 3.6 + rand() * 5.8;
      const bd = 3.6 + rand() * 5.8;
      const isSpire = isCity && rand() > 0.72;
      const bh = isSpire ? 16 + rand() * 18 : isCity ? 8 + rand() * 14 : 4 + rand() * 6;
      const mat = isSpire ? glassTowerMat : facadeMats[i % facadeMats.length];
      const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      tower.position.set(bx, bh / 2 - 0.03, bz);
      g.add(tower);

      if (isSpire && rand() > 0.45) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(bw * 0.46, bh * 0.45, 6), glassTowerMat);
        cone.position.set(bx, bh + bh * 0.22, bz);
        g.add(cone);
      }
    }

    // Distant multi-puff lush park trees (trunk + layered crowns)
    if (!isNight) {
      const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c3a21', roughness: 0.9 });
      const leafColors = ['#2b6a41', '#357a4a', '#235736'];
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const dist = 16 + rand() * 22;
        const tx = Math.sin(ang) * dist;
        const tz = Math.cos(ang) * dist;
        if (tz > 4 && Math.abs(tx) < 7.5) continue;
        if (tz < 2 && tz > -12 && Math.abs(tx) < 5.8) continue;
        const r = 1.0 + rand() * 1.1;
        const tGroup = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, r * 1.4, 7), trunkMat);
        trunk.position.y = r * 0.7;
        tGroup.add(trunk);
        const leafMat = new THREE.MeshStandardMaterial({
          color: leafColors[i % leafColors.length],
          roughness: 0.88,
        });
        const crown1 = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), leafMat);
        crown1.position.y = r * 1.55;
        tGroup.add(crown1);
        const crown2 = new THREE.Mesh(new THREE.DodecahedronGeometry(r * 0.72, 1), leafMat);
        crown2.position.set(r * 0.4, r * 1.95, 0);
        tGroup.add(crown2);
        tGroup.position.set(tx, 0, tz);
        g.add(tGroup);
      }
    }
  } else {
    const ridgeColors =
      preset === 'alpine_valley'
        ? ['#2d5a3b', '#365568', '#64748b']
        : preset === 'coastal_cliff'
          ? ['#475569', '#64748b', '#334155']
          : ['#475569', '#52606d', '#3e4c59'];
    for (let i = 0; i < 28; i++) {
      const spread = (i / 27 - 0.5) * 3.2;
      const dist = 34 + rand() * 56;
      const mx = Math.sin(spread) * dist;
      const mz = -8 - Math.cos(spread) * dist;
      const radius = 8 + rand() * 14;
      const height = (preset === 'alpine_valley' ? 14 : 7) + rand() * 16;
      const peak = new THREE.Mesh(
        new THREE.ConeGeometry(radius, height, 7),
        new THREE.MeshStandardMaterial({
          color: ridgeColors[Math.floor(rand() * ridgeColors.length)],
          roughness: 0.92,
          flatShading: true,
        })
      );
      peak.position.set(mx, height * 0.46, mz);
      peak.rotation.y = rand() * Math.PI;
      g.add(peak);
    }
  }

  if (clouds && !isNight) {
    createStylizedClouds(g, { count: 12, seed: seed + 99 });
  }

  parent.add(g);
  return g;
}
