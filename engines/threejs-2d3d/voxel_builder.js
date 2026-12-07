/**
 * True 3D Voxel Sandbox Builder & Blocky Character Rig (`engines/threejs-2d3d/voxel_builder.js`)
 * Powers Style `A9 · Voxel Sandbox` at 100% $0 Local (Three.js InstancedMesh, 360° camera).
 */
import * as THREE from 'three';

function hash2d(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Builds a rich 3D Voxel Sandbox stage using InstancedMesh for high-FPS offline rendering.
 */
export function buildVoxelStage(stageSpec = {}, styleConfig = {}) {
  const root = new THREE.Group();
  root.name = `voxel_stage_${stageSpec.id || 'main'}`;

  const blockGeo = new THREE.BoxGeometry(1, 1, 1);
  const grassPositions = [];
  const dirtPositions = [];
  const stonePositions = [];
  const woodPositions = [];
  const leafPositions = [];
  const glowPositions = [];
  const cloudPositions = [];

  // 1. Voxel terrain grid (24x24 blocks, flat hero clearing in center [-4..4, -3..4])
  const half = 12;
  for (let gx = -half; gx <= half; gx++) {
    for (let gz = -half; gz <= half; gz++) {
      const distCenter = Math.hypot(gx, gz);
      const isClearing = Math.abs(gx) <= 4 && gz >= -3 && gz <= 4;
      const hNoise = hash2d(gx * 0.7, gz * 0.7);
      const hillH = isClearing ? 0 : distCenter > 8 ? (hNoise > 0.55 ? 2 : hNoise > 0.25 ? 1 : 0) : hNoise > 0.78 ? 1 : 0;

      // Ground top block (y = -0.5 so top face sits cleanly at y = 0.0!)
      const isPath = Math.abs(gx) <= 1 && gz >= -3 && gz <= 6;
      if (isPath) {
        stonePositions.push([gx, -0.5, gz]);
      } else {
        grassPositions.push([gx, hillH - 0.5, gz]);
        for (let y = 0; y < hillH; y++) {
          dirtPositions.push([gx, y - 0.5, gz]);
        }
      }

      // Perimeter voxel trees (kept out of hero clearing and camera corridor)
      if (!isClearing && gz < 2 && distCenter >= 5.5 && distCenter <= 10.5 && hash2d(gx + 19, gz - 7) > 0.91) {
        const baseY = hillH;
        const trunkH = 3 + (hash2d(gx, gz) > 0.5 ? 1 : 0);
        for (let ty = 0; ty < trunkH; ty++) {
          woodPositions.push([gx, baseY + ty + 0.5, gz]);
        }
        // Leaf canopy
        for (let lx = -1; lx <= 1; lx++) {
          for (let lz = -1; lz <= 1; lz++) {
            for (let ly = 0; ly <= 1; ly++) {
              if (ly === 1 && Math.abs(lx) === 1 && Math.abs(lz) === 1) continue;
              leafPositions.push([gx + lx, baseY + trunkH + ly + 0.5, gz + lz]);
            }
          }
        }
        leafPositions.push([gx, baseY + trunkH + 2.5, gz]);
      }

      // Glowing voxel lantern / mushroom accents around clearing edge
      if (!isClearing && Math.abs(gx) >= 3 && Math.abs(gx) <= 6 && gz >= -4 && gz <= 2 && hash2d(gx - 31, gz + 17) > 0.94) {
        woodPositions.push([gx, hillH + 0.5, gz]);
        glowPositions.push([gx, hillH + 1.5, gz]);
      }
    }
  }

  // 2. Floating voxel clouds high in the sky
  const cloudCenters = [
    [-7, 10, -8],
    [5, 11, -10],
    [0, 12, -13],
    [9, 9.5, -5],
  ];
  for (const [cx, cy, cz] of cloudCenters) {
    for (let dx = -2; dx <= 2; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        if (Math.abs(dx) === 2 && Math.abs(dz) === 1) continue;
        cloudPositions.push([cx + dx, cy, cz + dz]);
      }
    }
  }

  const makeInstanced = (positions, mat, castShadow = true, receiveShadow = true) => {
    if (!positions.length) return null;
    const mesh = new THREE.InstancedMesh(blockGeo, mat, positions.length);
    const dummy = new THREE.Object3D();
    positions.forEach(([x, y, z], i) => {
      dummy.position.set(x, y, z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    return mesh;
  };

  const accentHex = styleConfig.accentHex || '#22c55e';
  const grassMat = new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.85, metalness: 0.02 });
  const dirtMat = new THREE.MeshStandardMaterial({ color: '#785032', roughness: 0.92 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', roughness: 0.88 });
  const woodMat = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.82 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: '#fef08a',
    emissive: new THREE.Color('#f59e0b'),
    emissiveIntensity: 2.2,
    toneMapped: false,
    roughness: 0.3,
  });
  const cloudMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.95 });

  const add = (m, name) => {
    if (m) {
      m.name = name;
      root.add(m);
    }
  };
  add(makeInstanced(grassPositions, grassMat, false, true), 'voxel_grass');
  add(makeInstanced(dirtPositions, dirtMat, true, true), 'voxel_dirt');
  add(makeInstanced(stonePositions, stoneMat, false, true), 'voxel_path');
  add(makeInstanced(woodPositions, woodMat, true, true), 'voxel_wood');
  add(makeInstanced(leafPositions, leafMat, true, true), 'voxel_leaves');
  add(makeInstanced(glowPositions, glowMat, false, false), 'voxel_lanterns');
  const cloudsMesh = makeInstanced(cloudPositions, cloudMat, false, false);
  add(cloudsMesh, 'voxel_clouds');

  root.userData.updateVoxel = (t) => {
    if (cloudsMesh) {
      cloudsMesh.position.x = Math.sin(t * 0.12) * 1.6;
    }
  };

  return root;
}

/**
 * 3D Voxel Blocky Character Rig (compatible with scene.html rig interface).
 */
export function createVoxelCharacterRig(spec = {}) {
  const group = new THREE.Group();
  group.name = `voxel_char_${spec.id || 'hero'}`;

  const shirtColor = spec.shirtColor || spec.color || '#38bdf8';
  const skinColor = '#fde68a';
  const pantsColor = '#1e293b';
  const hairColor = spec.hairColor || '#1e1b4b';

  const makeBox = (w, h, d, color) =>
    new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0.04 }),
    );

  // Legs (pivot at hip y = 0.62)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.12, 0.62, 0);
  const leftLeg = makeBox(0.18, 0.62, 0.2, pantsColor);
  leftLeg.position.y = -0.31;
  leftLeg.castShadow = true;
  leftLegPivot.add(leftLeg);
  group.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.12, 0.62, 0);
  const rightLeg = makeBox(0.18, 0.62, 0.2, pantsColor);
  rightLeg.position.y = -0.31;
  rightLeg.castShadow = true;
  rightLegPivot.add(rightLeg);
  group.add(rightLegPivot);

  // Torso
  const torso = makeBox(0.46, 0.56, 0.26, shirtColor);
  torso.position.set(0, 0.9, 0);
  torso.castShadow = true;
  group.add(torso);

  // Arms (pivot at shoulder y = 1.14)
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.32, 1.14, 0);
  const leftArm = makeBox(0.14, 0.52, 0.16, shirtColor);
  leftArm.position.y = -0.22;
  leftArm.castShadow = true;
  leftArmPivot.add(leftArm);
  group.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.32, 1.14, 0);
  const rightArm = makeBox(0.14, 0.52, 0.16, shirtColor);
  rightArm.position.y = -0.22;
  rightArm.castShadow = true;
  rightArmPivot.add(rightArm);
  group.add(rightArmPivot);

  // Blocky Head
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.44, 0);
  const head = makeBox(0.52, 0.52, 0.52, skinColor);
  head.castShadow = true;
  headPivot.add(head);

  // Hair cap
  const hair = makeBox(0.55, 0.16, 0.55, hairColor);
  hair.position.set(0, 0.22, -0.01);
  headPivot.add(hair);

  // Pixel eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 0.03), eyeMat);
  eyeL.position.set(-0.11, 0.03, 0.265);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.11;
  headPivot.add(eyeL, eyeR);

  // Mouth block (scales vertically when talking!)
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.05, 0.03),
    new THREE.MeshBasicMaterial({ color: '#7f1d1d' }),
  );
  mouth.position.set(0, -0.12, 0.265);
  headPivot.add(mouth);
  group.add(headPivot);

  // Ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 18),
    new THREE.MeshBasicMaterial({ color: '#020617', transparent: true, opacity: 0.34, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;

  return {
    mesh: group,
    shadow,
    update({ t = 0, talking = false, walking = false, armPose = 'idle', facing = 0, mouthOpen = 0 } = {}) {
      group.rotation.y = facing || 0;
      const walkSwing = walking ? Math.sin(t * 9.5) * 0.55 : 0;
      leftLegPivot.rotation.x = walkSwing;
      rightLegPivot.rotation.x = -walkSwing;

      const bob = walking ? Math.abs(Math.sin(t * 9.5)) * 0.07 : Math.sin(t * 2.4) * 0.025;
      torso.position.y = 0.9 + bob;
      headPivot.position.y = 1.44 + bob;
      headPivot.rotation.z = Math.sin(t * 1.9) * 0.04;

      if (armPose === 'point' || armPose === 'talk' || talking) {
        rightArmPivot.rotation.x = -0.85 - Math.sin(t * 6.5) * 0.25;
        leftArmPivot.rotation.x = -walkSwing * 0.6;
      } else if (armPose === 'celebrate' || armPose === 'shock') {
        leftArmPivot.rotation.x = -2.4;
        rightArmPivot.rotation.x = -2.4;
      } else {
        leftArmPivot.rotation.x = -walkSwing * 0.8;
        rightArmPivot.rotation.x = walkSwing * 0.8;
      }

      const openAmt = talking ? Math.max(0.4, mouthOpen || (0.5 + 0.5 * Math.sin(t * 18))) : 0.15;
      mouth.scale.y = 0.4 + openAmt * 2.2;
      shadow.position.set(group.position.x, 0.015, group.position.z);
    },
  };
}
