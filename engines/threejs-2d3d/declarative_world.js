/**
 * Declarative Three.js Cinema Engine v4 Runtime (`engines/threejs-2d3d/declarative_world.js`)
 * Renders any compiled `world_plan.json` (v3 & v4) with 0 per-episode JS codegen:
 *   - Full 360° Architectural Set Kits via `/architectural_set_builder.js` (12 built-in + AI-saved!)
 *   - Tier 1: Real CC0 `.glb` models via `GLTFLoader` + 25 Parametric Gadgets (dynamic text!)
 *   - Tier 2: Mini-Diorama Paper-Cut 2.5D AI Sprite Cutouts (`/ep/cutouts/*.png` with paper rim + contact shadow)
 *   - Tier 3: Optional Escape Hatch `<50-line` custom prop ESM modules (`/ep/<module>.js`)
 *   - Diegetic 3D `CALLOUT` floating signs per scene + `SPLIT` A-vs-B comparison backdrop wall
 *   - Vector 2D Pro crowd pools + Multi-Cut LOS/Room-Bounds `applyDirectedCamera`!
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildArchitecturalSet, buildRichFloorMaterial } from '/architectural_set_builder.js';
import { applyDirectedCamera } from '/camera_director.js';
import { createCharacterRig, registerCustomCharParts } from '/characters.js';
import { createParametricGadget } from '/gadgets.js';
import { createLandscapeBackdrop } from '/landscape_backdrop.js';
import { createAtmosphericParticles, enableShadowsRecursive } from '/lighting_rig.js';
import {
  createDetailedBuilding,
  createLushTree,
  createStreetLamp,
  createStyledCar,
  createTrafficLightPole,
} from '/prefabs.js';
import { addOutlinedBox } from '/props.js';
import { buildVoxelStage } from '/voxel_builder.js';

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

/**
 * Mini-Diorama Paper-Cut 2.5D Cutout Standee OR Flat Ground Decal (`LayoutGPT` 4-class bounds).
 * - `groundDecal === true` (ENVIRONMENT): lays flat at y=0.02, NEVER stands upright 90°.
 * - Otherwise uses `opts.targetHeight` (HANDHELD 0.45–0.65m, PROP 1.10–1.55m, STRUCTURE 1.85–2.60m).
 */
async function buildCutoutBillboard(url, scale = 1.0, opts = {}) {
  const g = new THREE.Group();
  const isGroundDecal = Boolean(opts.groundDecal || opts.propClass === 'ENVIRONMENT');
  g.userData.qaKind = isGroundDecal ? 'ground_decal' : 'prop';
  try {
    const tex = await textureLoader.loadAsync(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    const aspect = tex.image && tex.image.height ? tex.image.width / tex.image.height : 1.0;

    if (isGroundDecal) {
      const decalSize = Math.max(1.4, Math.min(4.2, 2.4 * scale));
      const decalW = decalSize * Math.max(0.65, Math.min(1.6, aspect));
      const decal = new THREE.Mesh(
        new THREE.PlaneGeometry(decalW, decalSize),
        new THREE.MeshStandardMaterial({
          map: tex,
          transparent: true,
          alphaTest: 0.2,
          roughness: 0.92,
          metalness: 0.02,
          depthWrite: false,
        }),
      );
      decal.rotation.x = -Math.PI / 2;
      decal.position.set(0, 0.02, 0);
      decal.receiveShadow = true;
      g.add(decal);
      return g;
    }

    const h =
      typeof opts.targetHeight === 'number' && Number.isFinite(opts.targetHeight) && opts.targetHeight > 0
        ? opts.targetHeight
        : 1.32 * scale;
    const w = h * aspect;

    // Front artwork face
    const front = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshStandardMaterial({
        map: tex,
        transparent: false,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.62,
        emissive: new THREE.Color('#ffffff'),
        emissiveMap: tex,
        emissiveIntensity: 0.12,
      }),
    );
    front.position.set(0, h / 2, 0.016);
    front.castShadow = true;
    front.receiveShadow = true;
    g.add(front);

    // Paper-cut white backing card for tactile 2.5D thickness
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 1.025, h * 1.025),
      new THREE.MeshStandardMaterial({
        map: tex,
        color: new THREE.Color('#f8fafc'),
        transparent: false,
        alphaTest: 0.35,
        side: THREE.DoubleSide,
        roughness: 0.9,
      }),
    );
    back.position.set(0, h / 2, -0.016);
    back.castShadow = true;
    g.add(back);

    // Radial soft ground contact shadow
    const base = new THREE.Mesh(
      new THREE.CircleGeometry(Math.max(0.22, w * 0.38), 24),
      new THREE.MeshBasicMaterial({ color: '#020617', transparent: true, opacity: 0.32, depthWrite: false }),
    );
    base.rotation.x = -Math.PI / 2;
    base.position.y = 0.016;
    g.add(base);
  } catch {
    const fh = typeof opts.targetHeight === 'number' && opts.targetHeight > 0 ? opts.targetHeight : 1.1 * scale;
    addOutlinedBox(g, fh * 0.8, fh, 0.14, '#38bdf8', 0, fh / 2, 0);
  }
  return g;
}

/**
 * Diegetic 3D Floating Callout Sign (like `MELTING CAR!` / `NO STOVE: 117°C` of demo_07).
 */
function buildCalloutBadge3D(callout) {
  const styles = {
    alert: { bg: '#7f1d1d', border: '#ef4444', fg: '#fef2f2', sub: '#fca5a5' },
    info: { bg: '#0f172a', border: '#38bdf8', fg: '#f0f9ff', sub: '#7dd3fc' },
    success: { bg: '#064e3b', border: '#10b981', fg: '#ecfdf5', sub: '#6ee7b7' },
    gold: { bg: '#451a03', border: '#f59e0b', fg: '#fef3c7', sub: '#fcd34d' },
    neon: { bg: '#1e1b4b', border: '#a855f7', fg: '#f5f3ff', sub: '#d8b4fe' },
  };
  const pal = styles[callout.style || 'alert'] || styles.alert;
  const c = document.createElement('canvas');
  c.width = 896;
  c.height = callout.subtitle ? 260 : 196;
  const ctx = c.getContext('2d');

  ctx.fillStyle = pal.bg;
  ctx.beginPath();
  ctx.roundRect(10, 10, c.width - 20, c.height - 20, 26);
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = pal.border;
  ctx.stroke();

  const text = String(callout.text || '').toUpperCase();
  const fs = text.length > 22 ? 50 : text.length > 14 ? 62 : 76;
  ctx.fillStyle = pal.fg;
  ctx.font = `900 ${fs}px "Avenir Next", "Arial Black", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 30), c.width / 2, callout.subtitle ? c.height * 0.4 : c.height * 0.52);

  if (callout.subtitle) {
    ctx.fillStyle = pal.sub;
    ctx.font = '700 38px "Avenir Next", sans-serif';
    ctx.fillText(String(callout.subtitle).slice(0, 38), c.width / 2, c.height * 0.75);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const w = 2.45;
  const h = w * (c.height / c.width);
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide }),
  );
  mesh.visible = false;
  return mesh;
}

/**
 * Split-Screen A vs B Comparison Backdrop Wall (like demo_04 & demo_05 payoff scenes!).
 */
function buildSplitCompareWall(split) {
  const g = new THREE.Group();
  const makeSide = (title, sub, accentHex, xOffset) => {
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 480;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, 0, c.width, 28);
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 10;
    ctx.strokeRect(12, 12, c.width - 24, c.height - 24);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '900 58px "Avenir Next", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(title || '').toUpperCase().slice(0, 18), c.width / 2, sub ? 185 : 240);
    if (sub) {
      ctx.fillStyle = accentHex;
      ctx.font = '800 44px "Avenir Next", sans-serif';
      ctx.fillText(String(sub).slice(0, 24), c.width / 2, 305);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.4),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4, emissive: new THREE.Color('#ffffff'), emissiveMap: tex, emissiveIntensity: 0.18 }),
    );
    panel.position.set(xOffset, 2.45, -3.4);
    g.add(panel);
  };

  makeSide(split.leftTitle, split.leftSubtitle, split.leftColor || '#ef4444', -1.85);
  makeSide(split.rightTitle, split.rightSubtitle, split.rightColor || '#10b981', 1.85);

  // Crisp vertical divider pillar
  const divider = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 4.2, 0.25),
    new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.3, emissive: new THREE.Color('#f8fafc'), emissiveIntensity: 0.4 }),
  );
  divider.position.set(0, 2.1, -3.35);
  g.add(divider);
  return g;
}

export async function createDeclarativeWorld(scene, keyLight, cinemaContext, worldPlan) {
  if (worldPlan?.customCharParts) {
    registerCustomCharParts(worldPlan.customCharParts);
  }
  const lightingRig = cinemaContext?.lightingRig ?? null;
  const pipeline = cinemaContext?.pipeline ?? null;
  if (lightingRig) lightingRig.setShadowBounds(16, 0, 0);

  const root = new THREE.Group();
  root.name = `declarative_${worldPlan.worldId || 'world'}`;
  scene.add(root);

  const stageGroups = new Map();
  const stageMetaById = new Map();
  const stageRoomBoundsById = new Map();
  const animatedGadgets = [];
  const laneTracks = [];
  const customUpdaters = [];
  const crowdRigsByStage = new Map();
  const propSceneVisibility = [];
  const calloutItems = [];

  const styleConfig = worldPlan.styleConfig || null;
  const rendererMode = styleConfig?.rendererMode || '3d_pbr';
  const voxelStages = [];
  const ghibliParallaxLayers = [];

  // Helper to build subtle paper/studio/dark flat stage texture for Flat Stage styles (A1, B1, B2, B3, B5)
  const buildFlatStageTexture = (bgHex, paperTexture = 'none') => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 512;
    const ctx = c.getContext('2d');
    ctx.fillStyle = bgHex || '#faf8f5';
    ctx.fillRect(0, 0, 512, 512);
    if (paperTexture === 'ivory' || paperTexture === 'warm_grain') {
      for (let i = 0; i < 4200; i++) {
        const x = (i * 197) % 512;
        const y = (i * 353) % 512;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(120, 95, 65, 0.045)' : 'rgba(255, 255, 255, 0.06)';
        ctx.fillRect(x, y, 2, 2);
      }
    } else if (paperTexture === 'grid_studio') {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
      ctx.lineWidth = 1;
      for (let p = 0; p < 512; p += 32) {
        ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, 512); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(512, p); ctx.stroke();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    return tex;
  };

  // 1. Build each stage using Voxel 3D / Flat Stage / Full 360° Architectural Set Kits
  for (const st of worldPlan.stages || []) {
    const g = new THREE.Group();
    g.name = `stage_${st.id}`;
    g.visible = false;
    root.add(g);
    stageGroups.set(st.id, g);
    stageMetaById.set(st.id, st);

    const kit = st.resolvedSetKitId && worldPlan.setKits ? worldPlan.setKits[st.resolvedSetKitId] : null;
    if (rendererMode === 'voxel_3d') {
      const vStage = buildVoxelStage(st, styleConfig || {});
      g.add(vStage);
      voxelStages.push(vStage);
      scene.background = new THREE.Color(styleConfig?.bgHex || '#7dd3fc');
      scene.fog = new THREE.FogExp2(styleConfig?.bgHex || '#7dd3fc', 0.012);
    } else if (rendererMode === 'flat_stage') {
      const flatTex = buildFlatStageTexture(styleConfig?.bgHex || '#faf8f5', styleConfig?.paperTexture || 'none');
      const flatMat = new THREE.MeshBasicMaterial({ map: flatTex });
      const flatFloor = new THREE.Mesh(new THREE.PlaneGeometry(48, 48), flatMat);
      flatFloor.rotation.x = -Math.PI / 2;
      g.add(flatFloor);
      const flatWall = new THREE.Mesh(new THREE.PlaneGeometry(48, 28), flatMat);
      flatWall.position.set(0, 12, -8);
      g.add(flatWall);
      scene.background = new THREE.Color(styleConfig?.bgHex || '#faf8f5');
      scene.fog = null;
    } else {
      if (kit?.roomBounds) {
        stageRoomBoundsById.set(st.id, kit.roomBounds);
      }
      if (kit) {
        await buildArchitecturalSet(g, kit, st, { loadGlbCloned });
      } else {
        const floor = new THREE.Mesh(
          new THREE.PlaneGeometry(64, 64),
          buildRichFloorMaterial({ material: st.groundMaterial, color: st.groundColor }),
        );
        floor.rotation.x = -Math.PI / 2;
        floor.receiveShadow = true;
        g.add(floor);
        if (st.backdrop && st.backdrop !== 'none' && st.backdrop !== 'indoor') {
          createLandscapeBackdrop(g, { preset: st.backdrop });
        }
      }
    }

    // A8 Studio Ghibli Multi-Layer Gouache Parallax Clouds & Floating Petals (100% $0 Local)
    if (styleConfig?.postFx?.ghibliParallax) {
      const cloudGroup = new THREE.Group();
      const cloudMat = new THREE.MeshBasicMaterial({ color: '#fffbeb', transparent: true, opacity: 0.88 });
      for (const [cx, cy, cz, r] of [[-5.5, 5.2, -10, 1.3], [3.8, 6.0, -12, 1.6], [0.5, 4.8, -14, 1.9], [-2.0, 6.4, -15, 1.4]]) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 14), cloudMat);
        puff.scale.set(1.6, 0.72, 0.5);
        puff.position.set(cx, cy, cz);
        cloudGroup.add(puff);
      }
      g.add(cloudGroup);
      ghibliParallaxLayers.push(cloudGroup);
      const petals = createAtmosphericParticles({ count: 95, color: '#fda4af', area: [14, 7, 10] });
      g.add(petals?.points || petals);
    }

    if (st.splitCompare) {
      g.add(buildSplitCompareWall(st.splitCompare));
    }

    const ptColor = st.particles || kit?.skyAndHorizon?.particles || (styleConfig?.particlesPreset === 'embers' ? '#f97316' : styleConfig?.particlesPreset === 'amber_rain' ? '#f59e0b' : null);
    if (ptColor) {
      const pts = createAtmosphericParticles({ count: 70, color: ptColor, area: [12, 6, 10] });
      g.add(pts?.points || pts);
    }
  }

  // Apply style-specific Post-FX color grade once on pipeline
  if (pipeline && styleConfig?.postFx) {
    const pf = styleConfig.postFx;
    pipeline.setGrade({
      bloomIntensity: pf.bloomIntensity ?? null,
      bloomThreshold: pf.bloomThreshold ?? null,
      saturation: pf.saturation ?? null,
      contrast: pf.contrast ?? null,
      brightness: pf.brightness ?? null,
      vignetteDarkness: pf.vignetteDarkness ?? null,
      aoIntensity: pf.aoIntensity ?? null,
    });
  }

  // 2. Build all resolved props (Tier 1 GLB / Gadget / Prefab, Tier 2 Paper-Cut Cutout, Tier 3 Escape Hatch)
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
        obj = await buildCutoutBillboard(prop.resolvedCutoutUrl, prop.scale ?? 1, {
          propClass: prop.propClass,
          targetHeight: prop.targetHeight,
          groundDecal: prop.groundDecal,
        });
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

  // 3. Build Diegetic 3D Floating Callout Signs per Scene (FrontSide only so text NEVER mirrors backwards!)
  for (const co of worldPlan.callouts || []) {
    const mesh = buildCalloutBadge3D(co);
    mesh.material.side = THREE.FrontSide;
    const [cx, cy, cz] = co.position || [0, 2.55, -0.4];
    mesh.position.set(cx, cy, cz);
    root.add(mesh);
    calloutItems.push({ sceneId: co.sceneId, mesh, baseY: cy });
  }

  // 4. Build deterministic crowd pools using Vector 2D Pro `/characters.js`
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
        characterStyle: 'vector_pro',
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
  let currentStageId = worldPlan.stages?.[0]?.id;

  return {
    update(t, activeScene, p, liveActors) {
      const activeStageId = activeScene?.location || worldPlan.stages?.[0]?.id;
      currentStageId = activeStageId;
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
      for (const ci of calloutItems) {
        const show = ci.sceneId === activeScene?.id;
        ci.mesh.visible = show;
        if (show) {
          const pop = Math.min(1, p * 4.5);
          const s = 0.72 + 0.28 * (1 - Math.pow(1 - pop, 3));
          ci.mesh.scale.setScalar(s);
          ci.mesh.position.y = ci.baseY + Math.sin(t * 2.6) * 0.05;
        }
      }
      for (const g of animatedGadgets) {
        if (g.stageId === activeStageId) {
          g.fn(t, p, activeScene?.propStates?.[g.id] || {});
        }
      }
      for (const tr of laneTracks) {
        if (tr.stageId !== activeStageId) continue;
        const span = 22;
        const u = ((t * (tr.speed / span) * tr.dir + tr.phase) % 1 + 1) % 1;
        const pos = -span / 2 + u * span;
        if (tr.axis === 'x') tr.mesh.position.set(pos, 0, tr.lanePos);
        else tr.mesh.position.set(tr.lanePos, 0, pos);
      }
      for (const vs of voxelStages) {
        if (typeof vs.userData?.updateVoxel === 'function') vs.userData.updateVoxel(t);
      }
      for (const gl of ghibliParallaxLayers) {
        gl.position.x = Math.sin(t * 0.14) * 1.4;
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
        cuts: [{ atRatio: 0, preset: 'diorama_tilt_shift', params: { target: [0, 1.0, 0], distance: 8 } }],
      };
      // Apply camera transform FIRST so frame-0 lookAt for crowds & 3D callouts faces the true camera position!
      const camRes = applyDirectedCamera(plan, p, t, camera, activePipeline);

      // Spring-Arm Indoor Room-Bounds Safety Clamp: guarantees camera NEVER clips above ceiling or outside walls!
      const rb = stageRoomBoundsById.get(currentStageId);
      if (rb) {
        const minX = -(rb.halfWidth - 0.55);
        const maxX = rb.halfWidth - 0.55;
        const minY = 0.45;
        const maxY = Math.max(2.2, rb.height - 0.65);
        const minZ = rb.minZ + 0.55;
        const maxZ = rb.maxZ - 0.55;
        const cx = Math.max(minX, Math.min(maxX, camera.position.x));
        const cy = Math.max(minY, Math.min(maxY, camera.position.y));
        const cz = Math.max(minZ, Math.min(maxZ, camera.position.z));
        if (cx !== camera.position.x || cy !== camera.position.y || cz !== camera.position.z) {
          camera.position.set(cx, cy, cz);
          const lk = Array.isArray(camRes?.look) ? camRes.look : [0, 1.1, 0];
          camera.lookAt(lk[0] ?? 0, lk[1] ?? 1.1, lk[2] ?? 0);
          camera.updateMatrixWorld();
        }
      }
      for (const cList of crowdRigsByStage.values()) {
        for (const c of cList) {
          c.rig.mesh.lookAt(camera.position.x, c.rig.mesh.position.y, camera.position.z);
        }
      }
      for (const ci of calloutItems) {
        if (ci.mesh.visible) {
          ci.mesh.lookAt(camera.position.x, ci.mesh.position.y, camera.position.z);
        }
      }
      return camRes;
    },
  };
}
