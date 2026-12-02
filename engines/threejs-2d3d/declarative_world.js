/**
 * Declarative Three.js Cinema Engine v3 Runtime (`engines/threejs-2d3d/declarative_world.js`)
 * Renders any compiled `world_plan.json` (from `WORLD-DSL`) with 0 per-episode JS codegen:
 *   - Tier 1: Real CC0 `.glb` models via `GLTFLoader` (auto-grounded at y=0, normalized shadows)
 *             + 25 Parametric 3D Gadgets (`/gadgets.js`) + Legacy Prefabs (`/prefabs.js`)
 *   - Tier 2: 2.5D AI Sprite Cutouts (`/ep/cutouts/*.png` transparent textured standees with shadow)
 *   - Tier 3: Optional Escape Hatch `<50-line` custom prop ESM modules (`/ep/<module>.js`)
 *   - PBR ground textures, 180m `createLandscapeBackdrop`, `lightingRig.applyMood`, atmospheric particles,
 *     phase-separated `LANE_FLOW` traffic, staggered crowd pools, and multi-cut `applyDirectedCamera`!
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { applyDirectedCamera } from '/camera_director.js';
import { createCharacterRig } from '/characters.js';
import { createParametricGadget } from '/gadgets.js';
import { createLandscapeBackdrop } from '/landscape_backdrop.js';
import { createAtmosphericParticles, enableShadowsRecursive } from '/lighting_rig.js';
import {
  createAsphaltPBR,
  createBrickPBR,
  createBrushedMetalPBR,
  createPavementPBR,
  createWoodPBR,
} from '/pbr_textures.js';
import {
  createDetailedBuilding,
  createLushTree,
  createStreetLamp,
  createStyledCar,
  createTrafficLightPole,
} from '/prefabs.js';
import { addOutlinedBox } from '/props.js';

const gltfLoader = new GLTFLoader();
const glbCache = new Map();
const textureLoader = new THREE.TextureLoader();

async function loadGlbCloned(url) {
  let base = glbCache.get(url);
  if (!base) {
    const gltf = await gltfLoader.loadAsync(url);
    base = gltf.scene;
    glbCache.set(url, base);
  }
  const clone = base.clone(true);
  // Auto-ground bottom of bounding box cleanly to y = 0 & normalize PBR roughness
  const box = new THREE.Box3().setFromObject(clone);
  if (!box.isEmpty()) {
    const center = box.getCenter(new THREE.Vector3());
    clone.position.x -= center.x;
    clone.position.z -= center.z;
    clone.position.y -= box.min.y;
  }
  const wrapper = new THREE.Group();
  wrapper.add(clone);
  wrapper.traverse((obj) => {
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      if (obj.material && obj.material.isMeshStandardMaterial) {
        obj.material.envMapIntensity = 0.85;
      }
    }
  });
  return wrapper;
}

function buildGroundMaterial(kind, colorOverride) {
  switch (kind) {
    case 'asphalt':
      return new THREE.MeshStandardMaterial({ ...createAsphaltPBR({ repeat: [10, 10] }), roughness: 0.88 });
    case 'brick':
      return new THREE.MeshStandardMaterial({ ...createBrickPBR({ repeat: [10, 10] }), roughness: 0.84 });
    case 'wood':
      return new THREE.MeshStandardMaterial({ ...createWoodPBR({ repeat: [8, 8] }), roughness: 0.72 });
    case 'metal':
      return new THREE.MeshStandardMaterial({ ...createBrushedMetalPBR({ repeat: [8, 8] }), roughness: 0.4, metalness: 0.72 });
    case 'turf':
      return new THREE.MeshStandardMaterial({ color: colorOverride || '#2e7d32', roughness: 0.92, metalness: 0.02 });
    case 'tile':
      return new THREE.MeshStandardMaterial({ color: colorOverride || '#cbd5e1', roughness: 0.45, metalness: 0.12 });
    default:
      return new THREE.MeshStandardMaterial({ ...createPavementPBR({ repeat: [12, 12] }), roughness: 0.85 });
  }
}

function buildPrefabFallback(source, color) {
  const s = source.replace(/^prefab:/, '').toLowerCase();
  if (s.includes('car') || s.includes('taxi')) return createStyledCar(color || '#ef4444', s.includes('taxi'));
  if (s.includes('building') || s.includes('house')) return createDetailedBuilding({ wallColor: color || '#fef3c7' });
  if (s.includes('tree')) return createLushTree(1.0);
  if (s.includes('lamp')) return createStreetLamp();
  if (s.includes('traffic')) return createTrafficLightPole('green');
  const g = new THREE.Group();
  addOutlinedBox(g, 0.9, 0.9, 0.9, color || '#64748b', 0, 0.45, 0);
  return g;
}

async function buildCutoutBillboard(url, scale = 1.0) {
  const g = new THREE.Group();
  g.userData.qaKind = 'prop';
  try {
    const tex = await textureLoader.loadAsync(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    const aspect = tex.image && tex.image.height ? tex.image.width / tex.image.height : 1.0;
    const h = 1.65 * scale;
    const w = h * aspect;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({
        map: tex,
        transparent: true,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.6,
      }),
    );
    mesh.position.y = h / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    g.add(mesh);
    // Subtle ground contact pedestal shadow
    const base = new THREE.Mesh(
      new THREE.CircleGeometry(Math.max(0.35, w * 0.36), 20),
      new THREE.MeshBasicMaterial({ color: '#0f172a', transparent: true, opacity: 0.28 }),
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.015;
    g.add(base);
  } catch {
    // Graceful placeholder card if cutout image wasn't painted yet
    addOutlinedBox(g, 0.9 * scale, 1.1 * scale, 0.14, '#38bdf8', 0, 0.55 * scale, 0);
  }
  return g;
}

export async function createDeclarativeWorld(scene, keyLight, cinemaContext, worldPlan) {
  const lightingRig = cinemaContext?.lightingRig ?? null;
  const pipeline = cinemaContext?.pipeline ?? null;
  if (lightingRig) lightingRig.setShadowBounds(16, 0, 0);

  const root = new THREE.Group();
  root.name = `declarative_${worldPlan.worldId || 'world'}`;
  scene.add(root);

  const stageGroups = new Map();
  const stageMetaById = new Map();
  const animatedGadgets = [];
  const laneTracks = [];
  const customUpdaters = [];
  const crowdRigsByStage = new Map();
  const propSceneVisibility = [];

  // 1. Build each stage (ground, backdrop, particles)
  for (const st of worldPlan.stages || []) {
    const g = new THREE.Group();
    g.name = `stage_${st.id}`;
    g.visible = false;
    root.add(g);
    stageGroups.set(st.id, g);
    stageMetaById.set(st.id, st);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(64, 64),
      buildGroundMaterial(st.groundMaterial, st.groundColor),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    g.add(floor);

    if (st.backdrop === 'indoor') {
      const wall = new THREE.Mesh(
        new THREE.BoxGeometry(26, 9, 0.4),
        new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.82 }),
      );
      wall.position.set(0, 4.5, -5.8);
      wall.receiveShadow = true;
      g.add(wall);
    } else if (st.backdrop && st.backdrop !== 'none') {
      createLandscapeBackdrop(g, { preset: st.backdrop });
    }

    if (st.particles) {
      const pts = createAtmosphericParticles({ count: 70, color: st.particles, area: [12, 6, 10] });
      g.add(pts);
    }
  }

  // 2. Build all resolved props (Tier 1 GLB / Gadget / Prefab, Tier 2 Cutout, Tier 3 Escape Hatch)
  for (const prop of worldPlan.props || []) {
    const stageGroup = stageGroups.get(prop.stageId) || stageGroups.values().next().value;
    if (!stageGroup) continue;
    const tf = prop.transform;

    const buildOneInstance = async () => {
      let obj = null;
      if (prop.tier === 3 && prop.source.startsWith('custom:')) {
        const rel = prop.source.slice('custom:'.length).trim();
        try {
          const mod = await import(`/ep/${rel.replace(/^\/+/, '')}`);
          const fn = mod.createProp || mod.default;
          if (typeof fn === 'function') {
            const built = fn(THREE, prop.params || {});
            obj = built?.group || built;
            if (typeof built?.update === 'function') customUpdaters.push({ stageId: prop.stageId, update: built.update });
          }
        } catch (err) {
          console.warn(`[declarative_world] Tier-3 custom prop "${rel}" load failed:`, err);
        }
      } else if (prop.tier === 2 && prop.resolvedCutoutUrl) {
        obj = await buildCutoutBillboard(prop.resolvedCutoutUrl, prop.scale ?? 1);
      } else if (prop.resolvedGadget) {
        obj = createParametricGadget(prop.resolvedGadget, { ...(prop.params || {}), color: prop.color });
        if (typeof obj.userData?.updateGadget === 'function') {
          animatedGadgets.push({ stageId: prop.stageId, id: prop.id, fn: obj.userData.updateGadget });
        }
      } else if (prop.resolvedGlbUrl) {
        try {
          obj = await loadGlbCloned(prop.resolvedGlbUrl);
        } catch (err) {
          console.warn(`[declarative_world] GLB load failed (${prop.resolvedGlbUrl}), using fallback:`, err);
        }
      }

      if (!obj) {
        obj = buildPrefabFallback(prop.source, prop.color);
      }
      obj.name = prop.id;
      obj.userData.qaKind = tf.qaKind;
      return obj;
    };

    if (Array.isArray(prop.laneInstances) && prop.laneInstances.length > 0) {
      const axis = prop.placement?.axis === 'z' ? 'z' : 'x';
      const dir = prop.placement?.direction === -1 ? -1 : 1;
      const speed = Number(prop.placement?.speed ?? 1.8);
      for (let i = 0; i < prop.laneInstances.length; i++) {
        const inst = prop.laneInstances[i];
        const mesh = await buildOneInstance();
        mesh.scale.setScalar(tf.scale || 1);
        mesh.position.set(inst.x, inst.y, inst.z);
        mesh.rotation.y = inst.rotY;
        stageGroup.add(mesh);
        laneTracks.push({ stageId: prop.stageId, mesh, axis, dir, speed, phase: inst.phase, lanePos: axis === 'x' ? inst.z : inst.x });
      }
    } else {
      const mesh = await buildOneInstance();
      if (!prop.resolvedCutoutUrl) mesh.scale.setScalar(tf.scale || 1);
      mesh.position.set(tf.x, tf.y, tf.z);
      mesh.rotation.y = tf.rotY;
      stageGroup.add(mesh);
      if (Array.isArray(prop.visibleScenes) && prop.visibleScenes.length > 0) {
        propSceneVisibility.push({ mesh, scenes: new Set(prop.visibleScenes) });
      }
    }
  }

  // 3. Build deterministic crowd pools using /characters.js
  for (const crowd of worldPlan.crowds || []) {
    const stageGroup = stageGroups.get(crowd.stageId);
    if (!stageGroup) continue;
    const list = crowdRigsByStage.get(crowd.stageId) || [];
    for (let i = 0; i < (crowd.instances || []).length; i++) {
      const inst = crowd.instances[i];
      const rig = createCharacterRig(stageGroup, {
        name: `extra_${i}`,
        bodyType: i % 3 === 0 ? 'tall' : i % 3 === 1 ? 'slim' : 'normal',
        outfit: inst.outfit,
        hairStyle: inst.hairStyle,
        shirtColor: inst.color,
        color: inst.color,
      });
      rig.setPosition(inst.x, inst.y, inst.z);
      rig.setVisible(true);
      rig.draw({ emotion: crowd.style === 'panic' ? 'shock' : 'normal', armPose: 'idle', facing: 0 });
      list.push({ rig, inst, style: crowd.style, idx: i });
    }
    crowdRigsByStage.set(crowd.stageId, list);
  }

  enableShadowsRecursive(root, { cast: true, receive: true });
  void keyLight;

  const cameraPlans = worldPlan.cameraPlans || {};

  return {
    update(t, activeScene, p, liveActors) {
      const activeStageId = activeScene?.location || worldPlan.stages?.[0]?.id;
      for (const [sid, grp] of stageGroups.entries()) {
        grp.visible = sid === activeStageId;
      }
      const stMeta = stageMetaById.get(activeStageId);
      if (stMeta && lightingRig) {
        lightingRig.applyMood(stMeta.mood || 'crisp_daylight', null, 0, pipeline);
      }
      for (const pv of propSceneVisibility) {
        pv.mesh.visible = pv.scenes.has(activeScene?.id);
      }
      for (const g of animatedGadgets) {
        if (g.stageId === activeStageId) {
          g.fn(t, p, activeScene?.propStates?.[g.id] || {});
        }
      }
      for (const tr of laneTracks) {
        if (tr.stageId !== activeStageId) continue;
        const span = 18;
        const u = ((t * (tr.speed / span) * tr.dir + tr.phase) % 1 + 1) % 1;
        const pos = -span / 2 + u * span;
        if (tr.axis === 'x') tr.mesh.position.set(pos, 0, tr.lanePos);
        else tr.mesh.position.set(tr.lanePos, 0, pos);
      }
      for (const cu of customUpdaters) {
        if (cu.stageId === activeStageId) cu.update(t, activeScene, p, liveActors);
      }
      const cList = crowdRigsByStage.get(activeStageId) || [];
      for (const c of cList) {
        c.rig.draw({
          emotion: c.style === 'panic' ? 'shock' : 'normal',
          bobY: Math.sin(t * 2.6 + c.idx) * 1.8,
          armPose: c.style === 'panic' ? 'wave' : 'idle',
          facing: 0,
        });
      }
    },
    applyCamera(camType, p, t, camera, activePipeline = pipeline) {
      const plan = cameraPlans[camType] || Object.values(cameraPlans)[0] || {
        cuts: [{ atRatio: 0, preset: 'diorama_tilt_shift', params: { target: [0, 1.0, 0], distance: 11 } }],
      };
      // Face crowd billboards toward live camera
      for (const cList of crowdRigsByStage.values()) {
        for (const c of cList) {
          c.rig.mesh.lookAt(camera.position.x, c.rig.mesh.position.y, camera.position.z);
        }
      }
      return applyDirectedCamera(plan, p, t, camera, activePipeline);
    },
  };
}
