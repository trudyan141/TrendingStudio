import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const MOOD_PRESETS = {
  crisp_daylight: {
    sky: { turbidity: 2.6, rayleigh: 2.2, mieCoefficient: 0.003, mieDirectionalG: 0.78, elevation: 28, azimuth: 52 },
    fogColor: '#9ec8e8',
    fogDensity: 0.0045,
    keyColor: '#fff4de',
    keyIntensity: 2.55,
    hemiSky: '#7ec0f5',
    hemiGround: '#4a3d33',
    hemiIntensity: 0.48,
    rimColor: '#93c5fd',
    rimIntensity: 0.75,
    fillColor: '#bfdbfe',
    fillIntensity: 0.24,
    envIntensity: 0.52,
    exposure: 0.92,
    bloomIntensity: 0.42,
    saturation: 0.14,
    contrast: 0.13,
  },
  london_heatwave: {
    sky: { turbidity: 3.8, rayleigh: 2.4, mieCoefficient: 0.0045, mieDirectionalG: 0.82, elevation: 24, azimuth: 46 },
    fogColor: '#e9c396',
    fogDensity: 0.0055,
    keyColor: '#ffd294',
    keyIntensity: 2.85,
    hemiSky: '#fcd9a8',
    hemiGround: '#4a3222',
    hemiIntensity: 0.44,
    rimColor: '#ff8c38',
    rimIntensity: 0.95,
    fillColor: '#90b8e8',
    fillIntensity: 0.22,
    envIntensity: 0.56,
    exposure: 0.9,
    bloomIntensity: 0.52,
    saturation: 0.17,
    contrast: 0.15,
  },
  cool_shade_relief: {
    sky: { turbidity: 2.0, rayleigh: 2.5, mieCoefficient: 0.002, mieDirectionalG: 0.76, elevation: 34, azimuth: 68 },
    fogColor: '#a6cde8',
    fogDensity: 0.0045,
    keyColor: '#e2f2ff',
    keyIntensity: 2.1,
    hemiSky: '#8ccdf8',
    hemiGround: '#334155',
    hemiIntensity: 0.56,
    rimColor: '#38bdf8',
    rimIntensity: 0.85,
    fillColor: '#cbd5e1',
    fillIntensity: 0.28,
    envIntensity: 0.54,
    exposure: 0.92,
    bloomIntensity: 0.38,
    saturation: 0.12,
    contrast: 0.12,
  },
  golden_hour: {
    sky: { turbidity: 5.0, rayleigh: 2.8, mieCoefficient: 0.006, mieDirectionalG: 0.86, elevation: 14, azimuth: 42 },
    fogColor: '#e8a872',
    fogDensity: 0.0065,
    keyColor: '#ffb060',
    keyIntensity: 2.75,
    hemiSky: '#f8c896',
    hemiGround: '#3b2636',
    hemiIntensity: 0.42,
    rimColor: '#ff6d38',
    rimIntensity: 1.15,
    fillColor: '#7a98cc',
    fillIntensity: 0.25,
    envIntensity: 0.5,
    exposure: 0.9,
    bloomIntensity: 0.55,
    saturation: 0.18,
    contrast: 0.16,
  },
  cyber_lab: {
    sky: null,
    background: '#081024',
    fogColor: '#0c1836',
    fogDensity: 0.022,
    keyColor: '#7dd3fc',
    keyIntensity: 2.2,
    hemiSky: '#38bdf8',
    hemiGround: '#1e1b4b',
    hemiIntensity: 0.75,
    rimColor: '#f472b6',
    rimIntensity: 1.4,
    fillColor: '#818cf8',
    fillIntensity: 0.6,
    envIntensity: 0.7,
    exposure: 1.05,
    bloomIntensity: 0.85,
    saturation: 0.14,
    contrast: 0.12,
  },
  noir_rain: {
    sky: null,
    background: '#0b1322',
    fogColor: '#132036',
    fogDensity: 0.024,
    keyColor: '#c7d9f0',
    keyIntensity: 1.9,
    hemiSky: '#475569',
    hemiGround: '#1e293b',
    hemiIntensity: 0.6,
    rimColor: '#fbbf24',
    rimIntensity: 1.3,
    fillColor: '#38bdf8',
    fillIntensity: 0.4,
    envIntensity: 0.65,
    exposure: 0.98,
    bloomIntensity: 0.78,
    saturation: -0.05,
    contrast: 0.15,
  },
  cozy_cafe: {
    sky: null,
    background: '#1c1917',
    fogColor: '#29211d',
    fogDensity: 0.018,
    keyColor: '#ffdfb3',
    keyIntensity: 2.4,
    hemiSky: '#fde68a',
    hemiGround: '#442b1d',
    hemiIntensity: 0.85,
    rimColor: '#fb923c',
    rimIntensity: 1.0,
    fillColor: '#93c5fd',
    fillIntensity: 0.35,
    envIntensity: 0.8,
    exposure: 1.02,
    bloomIntensity: 0.55,
    saturation: 0.1,
    contrast: 0.08,
  },
  studio_miniature: {
    sky: null,
    background: '#dbeafe',
    fogColor: '#dbeafe',
    fogDensity: 0.008,
    keyColor: '#fffaf0',
    keyIntensity: 2.6,
    hemiSky: '#ffffff',
    hemiGround: '#94a3b8',
    hemiIntensity: 1.0,
    rimColor: '#fef08a',
    rimIntensity: 0.9,
    fillColor: '#e0f2fe',
    fillIntensity: 0.6,
    envIntensity: 1.0,
    exposure: 1.0,
    bloomIntensity: 0.4,
    saturation: 0.08,
    contrast: 0.06,
  },
};

function lerp(a, b, t) {
  return a + (b - a) * t;
}

const _cA = new THREE.Color();
const _cB = new THREE.Color();
function lerpColor(hexA, hexB, t, target) {
  _cA.set(hexA);
  _cB.set(hexB);
  return target.copy(_cA).lerp(_cB, t);
}

/**
 * Sets up 3-point cinema lighting, PCFSoftShadowMap sun shadows, PMREM IBL environment,
 * and Preetham physical atmospheric Sky shader.
 */
export function createCinemaLightingRig(renderer, scene, existingKeyLight = null) {
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  // Build crisp studio+sky IBL environment via PMREMGenerator (0 external files needed)
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.88;
  roomEnv.dispose();
  pmrem.dispose();

  // Physical Rayleigh/Mie Sky dome
  const sky = new Sky();
  sky.scale.setScalar(240);
  sky.visible = false;
  scene.add(sky);

  // Remove any legacy lights so the 3-point cinema rig owns scene illumination cleanly
  const keyLight = existingKeyLight || new THREE.DirectionalLight('#fff5e4', 2.8);
  if (!keyLight.parent) scene.add(keyLight);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 48;
  const d = 13.5;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d;
  keyLight.shadow.camera.bottom = -d;
  keyLight.shadow.bias = -0.00035;
  keyLight.shadow.normalBias = 0.025;
  keyLight.shadow.radius = 2.4;
  keyLight.position.set(11, 16, 10);

  const hemiLight = new THREE.HemisphereLight('#b7ddff', '#6b5e52', 0.9);
  scene.add(hemiLight);

  const rimLight = new THREE.DirectionalLight('#ff9e44', 1.1);
  rimLight.position.set(-10, 8, -11);
  scene.add(rimLight);

  const fillLight = new THREE.DirectionalLight('#c4dcf8', 0.5);
  fillLight.position.set(-9, 6, 9);
  scene.add(fillLight);

  const sunVec = new THREE.Vector3();

  function setShadowBounds(halfSize = 13.5, targetX = 0, targetZ = 0) {
    keyLight.shadow.camera.left = -halfSize;
    keyLight.shadow.camera.right = halfSize;
    keyLight.shadow.camera.top = halfSize;
    keyLight.shadow.camera.bottom = -halfSize;
    keyLight.shadow.camera.updateProjectionMatrix();
    keyLight.target.position.set(targetX, 0, targetZ);
    if (!keyLight.target.parent) scene.add(keyLight.target);
    keyLight.target.updateMatrixWorld();
  }

  function applyMood(moodName, nextMoodName = null, blend = 0, pipeline = null) {
    const a = typeof moodName === 'string' ? MOOD_PRESETS[moodName] || MOOD_PRESETS.crisp_daylight : moodName;
    const b =
      nextMoodName && blend > 0
        ? typeof nextMoodName === 'string'
          ? MOOD_PRESETS[nextMoodName] || a
          : nextMoodName
        : a;
    const u = Math.min(1, Math.max(0, blend));

    if (a.sky && b.sky) {
      sky.visible = true;
      const uniforms = sky.material.uniforms;
      uniforms.turbidity.value = lerp(a.sky.turbidity, b.sky.turbidity, u);
      uniforms.rayleigh.value = lerp(a.sky.rayleigh, b.sky.rayleigh, u);
      uniforms.mieCoefficient.value = lerp(a.sky.mieCoefficient, b.sky.mieCoefficient, u);
      uniforms.mieDirectionalG.value = lerp(a.sky.mieDirectionalG, b.sky.mieDirectionalG, u);

      const elev = lerp(a.sky.elevation, b.sky.elevation, u);
      const azim = lerp(a.sky.azimuth, b.sky.azimuth, u);
      const phi = THREE.MathUtils.degToRad(90 - elev);
      const theta = THREE.MathUtils.degToRad(azim);
      sunVec.setFromSphericalCoords(1, phi, theta);
      uniforms.sunPosition.value.copy(sunVec);

      // Cross-raking side sun light for dramatic long diagonal shadows sculpting buildings, cars & street!
      keyLight.position.set(sunVec.x * 22, Math.max(8, sunVec.y * 24), Math.abs(sunVec.z) * 14 + 5);
      // Keep scene.background as a valid THREE.Color (Sky dome renders over it) so legacy/AI worlds calling scene.background.set() never crash!
      if (!scene.background || !scene.background.isColor) scene.background = new THREE.Color();
      lerpColor(a.fogColor, b.fogColor, u, scene.background);
    } else {
      sky.visible = false;
      const bgA = a.background || a.fogColor || '#1e293b';
      const bgB = b.background || b.fogColor || bgA;
      if (!scene.background || !scene.background.isColor) scene.background = new THREE.Color();
      lerpColor(bgA, bgB, u, scene.background);
      keyLight.position.set(10, 15, 10);
    }

    if (!scene.fog || !scene.fog.isFogExp2) {
      scene.fog = new THREE.FogExp2('#c9e2f5', 0.012);
    }
    lerpColor(a.fogColor, b.fogColor, u, scene.fog.color);
    scene.fog.density = lerp(a.fogDensity, b.fogDensity, u);

    lerpColor(a.keyColor, b.keyColor, u, keyLight.color);
    keyLight.intensity = lerp(a.keyIntensity, b.keyIntensity, u);

    lerpColor(a.hemiSky, b.hemiSky, u, hemiLight.color);
    lerpColor(a.hemiGround, b.hemiGround, u, hemiLight.groundColor);
    hemiLight.intensity = lerp(a.hemiIntensity, b.hemiIntensity, u);

    lerpColor(a.rimColor, b.rimColor, u, rimLight.color);
    rimLight.intensity = lerp(a.rimIntensity, b.rimIntensity, u);

    lerpColor(a.fillColor, b.fillColor, u, fillLight.color);
    fillLight.intensity = lerp(a.fillIntensity, b.fillIntensity, u);

    scene.environmentIntensity = lerp(a.envIntensity ?? 0.85, b.envIntensity ?? 0.85, u);
    renderer.toneMappingExposure = lerp(a.exposure ?? 1.0, b.exposure ?? 1.0, u);

    if (pipeline && typeof pipeline.setGrade === 'function') {
      pipeline.setGrade({
        bloomIntensity: lerp(a.bloomIntensity ?? 0.5, b.bloomIntensity ?? 0.5, u),
        saturation: lerp(a.saturation ?? 0.08, b.saturation ?? 0.08, u),
        contrast: lerp(a.contrast ?? 0.06, b.contrast ?? 0.06, u),
      });
    }
  }

  return {
    sky,
    keyLight,
    hemiLight,
    rimLight,
    fillLight,
    applyMood,
    setShadowBounds,
  };
}

/**
 * Soft glowing atmospheric dust motes / heat-shimmer embers floating in the 3D scene.
 */
export function createAtmosphericParticles({
  count = 90,
  color = '#fde68a',
  area = [10, 6, 8],
  origin = [0, 0.4, 0],
  size = 0.09,
  opacity = 0.55,
  speed = 0.25,
} = {}) {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const spriteTex = new THREE.CanvasTexture(c);
  spriteTex.colorSpace = THREE.SRGBColorSpace;

  const basePositions = new Float32Array(count * 3);
  const livePositions = new Float32Array(count * 3);
  const phases = new Float32Array(count);

  let s = 1337;
  const rand = () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };

  for (let i = 0; i < count; i++) {
    basePositions[i * 3] = origin[0] + (rand() - 0.5) * area[0];
    basePositions[i * 3 + 1] = origin[1] + rand() * area[1];
    basePositions[i * 3 + 2] = origin[2] + (rand() - 0.5) * area[2];
    phases[i] = rand() * Math.PI * 2;
  }
  livePositions.set(basePositions);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(livePositions, 3));

  const mat = new THREE.PointsMaterial({
    map: spriteTex,
    color,
    size,
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  function update(t, { colorHex = null, opacityOverride = null } = {}) {
    if (colorHex) mat.color.set(colorHex);
    if (opacityOverride !== null) mat.opacity = opacityOverride;
    const attr = geo.attributes.position;
    for (let i = 0; i < count; i++) {
      const ph = phases[i];
      const bx = basePositions[i * 3];
      const by = basePositions[i * 3 + 1];
      const bz = basePositions[i * 3 + 2];
      const lift = ((t * speed + ph * 0.3) % 1) * area[1];
      attr.setXYZ(
        i,
        bx + Math.sin(t * 0.9 + ph) * 0.25,
        origin[1] + ((by - origin[1] + lift) % area[1]),
        bz + Math.cos(t * 0.75 + ph) * 0.22
      );
    }
    attr.needsUpdate = true;
  }

  return { points, mat, update };
}

/**
 * Helper to recursively enable castShadow & receiveShadow on all solid meshes in a group.
 */
export function enableShadowsRecursive(root, { cast = true, receive = true } = {}) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (mat && mat.transparent && (mat.opacity ?? 1) < 0.7 && !mat.alphaTest) return;
    obj.castShadow = cast;
    obj.receiveShadow = receive;
  });
}
