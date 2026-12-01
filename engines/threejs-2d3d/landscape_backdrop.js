import * as THREE from 'three';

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
 * Reusable 3-Layer 180m Landscape & Horizon Backdrop Generator for Macro-to-Landscape
 * & Far-to-Macro scale arcs so wide/aerial pullbacks NEVER expose empty ground edges!
 *
 * Presets: 'london_city' | 'alpine_valley' | 'suburban_town' | 'industrial_airfield' | 'coastal_cliff'
 */
export function createLandscapeBackdrop(
  parent,
  { preset = 'london_city', cool = false, seed = 707 } = {}
) {
  const g = new THREE.Group();
  g.name = `landscape_${preset}`;
  const rand = mulberry32(seed);

  // Layer 0: Seamless 220m extended horizon ground plane (slightly below main street y=-0.04)
  const groundColors = {
    london_city: cool ? '#7b8794' : '#9c9286',
    alpine_valley: '#3f6e45',
    suburban_town: '#57874f',
    industrial_airfield: '#64748b',
    coastal_cliff: '#1d4e6e',
  };
  const farGround = new THREE.Mesh(
    new THREE.PlaneGeometry(240, 240),
    new THREE.MeshStandardMaterial({
      color: groundColors[preset] || '#8a857e',
      roughness: 0.94,
      metalness: 0.02,
    })
  );
  farGround.rotation.x = -Math.PI / 2;
  farGround.position.set(0, -0.04, -20);
  farGround.receiveShadow = true;
  g.add(farGround);

  if (preset === 'london_city' || preset === 'suburban_town') {
    const isCity = preset === 'london_city';
    const midColors = isCity
      ? ['#944b3c', '#7c4b3c', '#b49f89', '#64748b', '#475569']
      : ['#d9c7b0', '#c29270', '#8ea885', '#94a3b8'];
    const farColors = isCity
      ? cool
        ? ['#64748b', '#475569', '#334155', '#52667a']
        : ['#78716c', '#57534e', '#475569', '#64748b']
      : ['#64748b', '#52667a', '#6b8272'];

    const glassTowerMat = new THREE.MeshPhysicalMaterial({
      color: cool ? '#3b82f6' : '#0ea5e9',
      metalness: 0.72,
      roughness: 0.14,
      clearcoat: 0.8,
    });

    // Layer 1: Midground urban blocks & avenues (ring r = 13m..38m, clear of central hero corridor)
    for (let i = 0; i < 34; i++) {
      const ang = (i / 34) * Math.PI * 2 + (rand() - 0.5) * 0.12;
      // Leave camera approach corridor (+Z narrow wedge) lower so pullbacks never collide with blocks
      const isFrontCorridor = Math.cos(ang) > 0.55 && Math.abs(Math.sin(ang)) < 0.52;
      const dist = isFrontCorridor ? 34 + rand() * 16 : 15 + rand() * 20;
      const bx = Math.sin(ang) * dist;
      const bz = -2 + Math.cos(ang) * dist;
      // Keep center behind skyscraper clean for direct sightline to main tower
      if (bz < -2 && bz > -14 && Math.abs(bx) < 6.2) continue;

      const bw = 2.8 + rand() * 4.2;
      const bd = 2.8 + rand() * 4.0;
      const bh = isFrontCorridor ? 2.4 + rand() * 2.5 : (isCity ? 4.2 + rand() * 7.5 : 2.8 + rand() * 3.5);
      const col = midColors[Math.floor(rand() * midColors.length)];
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(bw, bh, bd),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.86, metalness: 0.08 })
      );
      mesh.position.set(bx, bh / 2 - 0.03, bz);
      mesh.rotation.y = (rand() - 0.5) * 0.2;
      mesh.castShadow = dist < 24;
      mesh.receiveShadow = true;
      g.add(mesh);

      // Roof cornice cap
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(bw + 0.15, 0.22, bd + 0.15),
        new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6, metalness: 0.25 })
      );
      roof.position.set(bx, bh + 0.08, bz);
      roof.rotation.y = mesh.rotation.y;
      g.add(roof);
    }

    // Layer 2: Distant Iconic Skyline Silhouettes (z = -24..-85m, full 240° panorama behind street!)
    const skylineCount = isCity ? 36 : 18;
    for (let i = 0; i < skylineCount; i++) {
      const spread = (i / (skylineCount - 1) - 0.5) * 2.55; // wide back & side panorama
      const dist = 36 + rand() * 52;
      const bx = Math.sin(spread) * dist;
      const bz = -6 - Math.cos(spread) * dist;
      const bw = 3.6 + rand() * 5.8;
      const bd = 3.6 + rand() * 5.8;
      const isSpire = isCity && rand() > 0.72;
      const bh = isSpire ? 16 + rand() * 18 : isCity ? 8 + rand() * 14 : 4 + rand() * 6;
      const mat = isSpire
        ? glassTowerMat
        : new THREE.MeshStandardMaterial({
            color: farColors[Math.floor(rand() * farColors.length)],
            roughness: 0.78,
            metalness: 0.22,
          });
      const tower = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), mat);
      tower.position.set(bx, bh / 2 - 0.03, bz);
      g.add(tower);

      // Iconic London Shard / Gherkin-style tapered spire silhouette on select distant towers
      if (isSpire && rand() > 0.45) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(bw * 0.46, bh * 0.45, 6), glassTowerMat);
        cone.position.set(bx, bh + bh * 0.22, bz);
        g.add(cone);
      }
    }

    // Distant lush park tree clusters scattered along horizon avenues
    const treeMat = new THREE.MeshStandardMaterial({ color: '#2b6a41', roughness: 0.88 });
    for (let i = 0; i < 24; i++) {
      const ang = (i / 24) * Math.PI * 2;
      const dist = 16 + rand() * 22;
      const tx = Math.sin(ang) * dist;
      const tz = Math.cos(ang) * dist;
      if (tz > 4 && Math.abs(tx) < 7.5) continue;
      if (tz < 2 && tz > -12 && Math.abs(tx) < 5.5) continue;
      const r = 1.2 + rand() * 1.4;
      const canopy = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), treeMat);
      canopy.position.set(tx, r * 0.9, tz);
      g.add(canopy);
    }
  } else {
    // Organic rolling hills / distant mountain ridges for alpine_valley, coastal_cliff, industrial_airfield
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

  parent.add(g);
  return g;
}
