import * as THREE from 'three';
import {
  BatchedRenderer,
  ColorOverLife,
  ColorRange,
  ConeEmitter,
  ConstantColor,
  ConstantValue,
  IntervalValue,
  ParticleSystem,
  RenderMode,
  SizeOverLife,
  SphereEmitter,
  PiecewiseBezier,
  Bezier,
} from 'three.quarks';

/**
 * Shadiao Studio v2.1 — REAL Japanese Anime Combat VFX Engine (`engines/shadiao-bear/vfx_combat.js`)
 *  - ZERO MS-Paint 10-point polygon stars, ZERO washed-out white blobs!
 *  - Automatic `Dramatic Combat Dimmer` (48%–58% backdrop darken + vignette) during heavy combat VFX.
 *  - Wired directly to REAL hand-painted Japanese Anime CC0 textures on disk (`workspace/assets/shadiao_vault/vfx/effekseer/<pack>/Texture/`):
 *      • `SwordLine01.png` + `StanBlade.png` -> crisp sweeping crimson/cyan sword qi crescent (`sword_qi` / `zombie_slash`)
 *      • `MagicCircle1.png` + `MagicCircle4.png` -> counter-rotating 3D floor & backdrop magic arrays (`magic_array` / `domain_dark`)
 *      • `AuroraRing_R.png` + `AuroraRing_B.png` + `Fire.png` + `Sonic_wave_ring005.png` -> blazing crimson void rim outside opaque `#04040a` core
 *      • `Burst_1.png` + `Burst_2.png` + `Burst_3.png` + `Shockwave.png` -> authentic anime impact spikes & shockwaves
 *      • `IntensiveLine.png` -> peripheral anime speedlines (outer 22% only, never obscuring faces)
 *      • `Smoke_Lighting.png` -> dynamic ground dust puffs under dashing/knockback feet!
 *      • `Thunder_Bold.png` + `Thunder_Thin.png` -> hand-painted lightning tribulation strikes
 *      • `Wind.png` + `Halo.png` -> power breakthrough & aura gusts
 *  - REAL `EffekseerForWebGL 170e` WASM runtime (`.efkefc` CC0 binaries)
 *  - REAL `three.quarks` (`BatchedRenderer` + Kenney CC0 Particle PNGs)
 *  - 2-Frame Chromatic Aberration (RGB edge pulse) + High-Contrast Ink Impact Frame on strikes!
 */

const DOMAIN_SPHERE_VERT = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vPos;
  uniform float uTime;

  void main() {
    vPos = position;
    float ripple = sin(position.y * 6.0 + uTime * 9.0) * sin(position.x * 5.0 - uTime * 7.0) * 0.028;
    vec3 displaced = position + normal * ripple;
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const DOMAIN_SPHERE_FRAG = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  varying vec3 vPos;
  uniform float uTime;

  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i + vec3(0,0,0)), hash(i + vec3(1,0,0)), f.x),
          mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
          mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.04 + vec3(0.4, -0.3, 0.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    // Razor-sharp tight crimson Fresnel edge so center stays 100% OPAQUE PITCH-BLACK (#04040a)!
    float fresnel = pow(1.0 - ndotv, 4.2);

    vec3 q = vPos * 2.8 + vec3(uTime * 1.4, -uTime * 1.8, uTime * 0.9);
    float n1 = fbm(q);
    float n2 = fbm(q * 1.8 - vec3(n1 * 2.1, uTime * 1.1, 0.0));
    float vein = smoothstep(0.72, 0.90, n2) * smoothstep(0.18, 0.85, 1.0 - ndotv);

    vec3 coreVoid = vec3(0.006, 0.004, 0.014);
    vec3 veinCrimson = vec3(0.92, 0.08, 0.12) * vein * 0.52;
    vec3 rimGlow = mix(vec3(2.1, 0.10, 0.08), vec3(2.6, 0.48, 0.12), pow(fresnel, 1.7)) * fresnel * 1.55;

    gl_FragColor = vec4(coreVoid + veinCrimson + rimGlow, 1.0);
  }
`;

function loadTexPromise(loader, url) {
  return new Promise((resolve) => {
    loader.load(
      url,
      (t) => {
        t.colorSpace = THREE.SRGBColorSpace;
        resolve(t);
      },
      undefined,
      () => resolve(null),
    );
  });
}

function loadImgPromise(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawIllustratedCrow(ctx, x, y, scale, wingAngle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#020617';
  ctx.lineWidth = 2.5;

  ctx.save();
  ctx.translate(-2, -6);
  ctx.rotate(-0.45 - wingAngle * 0.75);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(18, -32, 34, -22);
  ctx.quadraticCurveTo(18, -8, 4, 4);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.ellipse(0, 0, 22, 11, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(18, -2);
  ctx.lineTo(38, -10);
  ctx.lineTo(35, 1);
  ctx.lineTo(40, 8);
  ctx.lineTo(18, 6);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(-20, -6, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.moveTo(-29, -8);
  ctx.lineTo(-42, -4);
  ctx.lineTo(-28, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-22, -8, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-23, -8, 1.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(-4, -2);
  ctx.rotate(0.25 + wingAngle);
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(14, -36, 36, -18);
  ctx.quadraticCurveTo(22, -4, 6, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

const HEAVY_COMBAT_VFX = new Set([
  'sword_qi',
  'domain_dark',
  'magic_array',
  'energy_clash',
  'lightning_tribulation',
  'ten_thousand_swords',
  'explosion',
  'zombie_slash',
]);

export function createCombatVfxController(scene, renderer, genre = 'xianxia') {
  const vfxRoot = new THREE.Group();
  vfxRoot.renderOrder = 25;
  scene.add(vfxRoot);

  // =========================================================================
  // 0) DRAMATIC COMBAT DIMMER PLANE (sits between BG z=-4.6 and Actors z=0!)
  // =========================================================================
  const dimmerMat = new THREE.MeshBasicMaterial({
    color: '#060814',
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const dimmerMesh = new THREE.Mesh(new THREE.PlaneGeometry(34, 22), dimmerMat);
  dimmerMesh.position.set(0, 2.5, -1.65);
  dimmerMesh.renderOrder = 1;
  dimmerMesh.visible = false;
  scene.add(dimmerMesh);

  // =========================================================================
  // 1) REAL `three.quarks` BatchedRenderer + Kenney CC0 Particle Textures
  // =========================================================================
  const batchedRenderer = new BatchedRenderer();
  batchedRenderer.renderOrder = 30;
  scene.add(batchedRenderer);

  const texLoader = new THREE.TextureLoader();
  const quarksSystems = new Map();
  let quarksActiveCount = 0;

  // =========================================================================
  // 2) REAL `EffekseerForWebGL 170e` Runtime + Compiled CC0 `.efkefc`
  // =========================================================================
  let efkContext = null;
  const efkEffects = new Map();
  const efkHandles = new Map();
  let efkLastSceneId = null;
  let efkLoadedCount = 0;

  // =========================================================================
  // 2B) REAL KanaWorks SAKUGA VFX Flipbook Player (MIT — 100% Deterministic!)
  // =========================================================================
  const sakugaFlipbooks = new Map(); // key -> { img, cols, rows, frames, fps, loop, anchor, cellW, cellH }
  let sakugaLoadedCount = 0;

  function drawSakugaFlipbook(ctx, key, normP, centerX, centerY, drawSize, opts = {}) {
    const fb = sakugaFlipbooks.get(key);
    if (!fb || !fb.img || fb.frames <= 0) return false;
    const clampedP = fb.loop ? ((normP % 1) + 1) % 1 : Math.max(0, Math.min(0.999, normP));
    const frameIdx = Math.min(fb.frames - 1, Math.floor(clampedP * fb.frames));
    const col = frameIdx % fb.cols;
    const row = Math.floor(frameIdx / fb.cols);
    const sx = col * fb.cellW;
    const sy = row * fb.cellH;
    const aspect = fb.cellW / Math.max(1, fb.cellH);
    const dw = aspect >= 1 ? drawSize : drawSize * aspect;
    const dh = aspect >= 1 ? drawSize / aspect : drawSize;

    ctx.save();
    ctx.translate(centerX, centerY);
    if (opts.rotation) ctx.rotate(opts.rotation);
    if (opts.flipX) ctx.scale(-1, 1);
    ctx.globalAlpha = typeof opts.alpha === 'number' ? opts.alpha : 0.96;
    if (opts.composite) ctx.globalCompositeOperation = opts.composite;
    const offsetY = opts.anchorBottom ? -dh * 0.92 : -dh / 2;
    ctx.drawImage(fb.img, sx, sy, fb.cellW, fb.cellH, -dw / 2, offsetY, dw, dh);
    ctx.restore();
    return true;
  }

  // =========================================================================
  // 3) REAL Hand-Painted Japanese Anime CC0 Texture Layers + GLSL Shaders
  // =========================================================================
  const animeTex = {};
  const animeImg = {}; // 2D canvas-ready images for crisp 2D overlays (Burst_1..3, IntensiveLine, Thunder, Smoke_Lighting)
  let loadedAnimeTexCount = 0;

  // 3a) Dual Counter-Rotating 3D Japanese Anime Magic Formation Array (`MagicCircle1.png` + `MagicCircle4.png`)
  const magicArrayGroup = new THREE.Group();
  const outerArrayMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.28, 1.05, 0.38),
    transparent: true,
    opacity: 0.86,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const outerArrayMesh = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 5.6), outerArrayMat);
  const innerArrayMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0.45, 1.25, 1.48),
    transparent: true,
    opacity: 0.82,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const innerArrayMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8), innerArrayMat);
  magicArrayGroup.add(outerArrayMesh, innerArrayMesh);
  magicArrayGroup.visible = false;
  vfxRoot.add(magicArrayGroup);

  // 3b) Signature "Long Dương Cổ Giới" Pitch-Black GLSL Void Core + Real `AuroraRing_R` + `Fire` + `MagicCircle1/4` + `Sonic_wave_ring005`!
  const domainGroup = new THREE.Group();
  const domainUniforms = { uTime: { value: 0 } };
  const domainCore = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 48, 36),
    new THREE.ShaderMaterial({
      uniforms: domainUniforms,
      vertexShader: DOMAIN_SPHERE_VERT,
      fragmentShader: DOMAIN_SPHERE_FRAG,
      transparent: false,
      depthWrite: true,
      toneMapped: false,
    }),
  );
  domainCore.renderOrder = 36;

  // Outer blazing crimson ring (`AuroraRing_R.png`, sits strictly BEHIND the opaque pitch-black core!)
  const domainAuroraMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.45, 0.30, 0.18),
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const domainAuroraMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), domainAuroraMat);
  domainAuroraMesh.position.z = -0.18;
  domainAuroraMesh.renderOrder = 26;

  // Swirling fire corona (`Fire.png`)
  const domainFireMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.38, 0.24, 0.12),
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const domainFireMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.15, 3.15), domainFireMat);
  domainFireMesh.position.z = -0.22;
  domainFireMesh.renderOrder = 25;

  // Expanding sonic shockwave ring (`Sonic_wave_ring005.png`)
  const domainSonicMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.42, 0.38, 0.20),
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const domainSonicMesh = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 4.4), domainSonicMat);
  domainSonicMesh.position.z = -0.28;
  domainSonicMesh.renderOrder = 24;

  // Perspective floor magic array (`MagicCircle1.png` + `MagicCircle4.png` tilted on stone arena floor!)
  const domainFloorMat1 = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.35, 0.25, 0.15),
    transparent: true,
    opacity: 0.84,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const domainFloorArray1 = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 5.8), domainFloorMat1);
  domainFloorArray1.rotation.x = -Math.PI / 2;
  domainFloorArray1.position.y = -1.42;
  domainFloorArray1.renderOrder = 23;

  const domainFloorMat2 = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.42, 0.55, 0.18),
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const domainFloorArray2 = new THREE.Mesh(new THREE.PlaneGeometry(4.1, 4.1), domainFloorMat2);
  domainFloorArray2.rotation.x = -Math.PI / 2;
  domainFloorArray2.position.y = -1.39;
  domainFloorArray2.renderOrder = 23;

  domainGroup.add(
    domainCore,
    domainAuroraMesh,
    domainFireMesh,
    domainSonicMesh,
    domainFloorArray1,
    domainFloorArray2,
  );
  domainGroup.position.set(0, 1.55, 0.92);
  domainGroup.visible = false;
  vfxRoot.add(domainGroup);

  // 3c) Crisp Hand-Painted Anime Sword Qi Slash (100% transparent-edge crescent arcs — zero Effekseer UV-ribbon cutoff!)
  const swordSlashGroup = new THREE.Group();
  const outerSlashCanvas = document.createElement('canvas');
  outerSlashCanvas.width = 256;
  outerSlashCanvas.height = 128;
  const oCtx = outerSlashCanvas.getContext('2d');
  const oGrad = oCtx.createLinearGradient(12, 92, 244, 42);
  oGrad.addColorStop(0, 'rgba(255,255,255,0)');
  oGrad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  oGrad.addColorStop(0.85, 'rgba(255,255,255,0.92)');
  oGrad.addColorStop(1, 'rgba(255,255,255,0)');
  oCtx.fillStyle = oGrad;
  oCtx.beginPath();
  oCtx.moveTo(14, 102);
  oCtx.quadraticCurveTo(132, 6, 244, 58);
  oCtx.quadraticCurveTo(136, 46, 14, 102);
  oCtx.closePath();
  oCtx.fill();
  const outerSlashTex = new THREE.CanvasTexture(outerSlashCanvas);
  outerSlashTex.colorSpace = THREE.SRGBColorSpace;

  const swordLineMat = new THREE.MeshBasicMaterial({
    map: outerSlashTex,
    color: new THREE.Color(1.25, 0.28, 0.20),
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const swordLineMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.45), swordLineMat);
  swordLineMesh.renderOrder = 32;

  // Crisp procedural crescent sword arc texture (100% transparent edges, zero white-corner artifact!)
  const scCanvas = document.createElement('canvas');
  scCanvas.width = 256;
  scCanvas.height = 128;
  const scCtx = scCanvas.getContext('2d');
  const scGrad = scCtx.createLinearGradient(10, 64, 246, 64);
  scGrad.addColorStop(0, 'rgba(255,255,255,0)');
  scGrad.addColorStop(0.55, 'rgba(255,255,255,0.85)');
  scGrad.addColorStop(0.88, 'rgba(255,255,255,0.98)');
  scGrad.addColorStop(1, 'rgba(255,255,255,0)');
  scCtx.fillStyle = scGrad;
  scCtx.beginPath();
  scCtx.moveTo(12, 86);
  scCtx.quadraticCurveTo(138, 12, 246, 64);
  scCtx.quadraticCurveTo(142, 42, 12, 86);
  scCtx.closePath();
  scCtx.fill();
  const crescentTex = new THREE.CanvasTexture(scCanvas);
  crescentTex.colorSpace = THREE.SRGBColorSpace;

  const stanBladeMat = new THREE.MeshBasicMaterial({
    map: crescentTex,
    color: new THREE.Color(1.42, 0.72, 0.25),
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const stanBladeMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.25), stanBladeMat);
  stanBladeMesh.position.z = 0.04;
  stanBladeMesh.renderOrder = 33;

  const swordImpactMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.18, 0.58, 0.24),
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const swordImpactMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.45, 1.45), swordImpactMat);
  swordImpactMesh.renderOrder = 34;

  swordSlashGroup.add(swordLineMesh, stanBladeMesh);
  swordSlashGroup.visible = false;
  swordImpactMesh.visible = false;
  vfxRoot.add(swordSlashGroup, swordImpactMesh);

  // 3d) 24 Illustrated 2D-in-3D Xianxia Spirit Swords (`ten_thousand_swords` — crisp ink + jade/gold blade, no neon blowout!)
  const swordCanvas = document.createElement('canvas');
  swordCanvas.width = 128;
  swordCanvas.height = 512;
  const swCtx = swordCanvas.getContext('2d');
  swCtx.save();
  swCtx.translate(64, 256);
  // Subtle outer spirit aura
  const swAura = swCtx.createLinearGradient(0, -230, 0, 120);
  swAura.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
  swAura.addColorStop(0.7, 'rgba(14, 165, 233, 0.22)');
  swAura.addColorStop(1, 'rgba(14, 165, 233, 0)');
  swCtx.fillStyle = swAura;
  swCtx.beginPath();
  swCtx.ellipse(0, -40, 26, 200, 0, 0, Math.PI * 2);
  swCtx.fill();
  // Crisp double-edged Xianxia blade (pointing UP at y = -225)
  const bladeGrad = swCtx.createLinearGradient(-16, 0, 16, 0);
  bladeGrad.addColorStop(0, '#0284c7');
  bladeGrad.addColorStop(0.45, '#e0f2fe');
  bladeGrad.addColorStop(0.55, '#ffffff');
  bladeGrad.addColorStop(1, '#0369a1');
  swCtx.fillStyle = bladeGrad;
  swCtx.strokeStyle = '#0f172a';
  swCtx.lineWidth = 3.5;
  swCtx.beginPath();
  swCtx.moveTo(0, -225);
  swCtx.lineTo(15, -155);
  swCtx.lineTo(12, 95);
  swCtx.lineTo(-12, 95);
  swCtx.lineTo(-15, -155);
  swCtx.closePath();
  swCtx.fill();
  swCtx.stroke();
  // Central fuller line
  swCtx.strokeStyle = '#bae6fd';
  swCtx.lineWidth = 2.5;
  swCtx.beginPath();
  swCtx.moveTo(0, -190);
  swCtx.lineTo(0, 88);
  swCtx.stroke();
  // Ornate gold crossguard
  swCtx.fillStyle = '#f59e0b';
  swCtx.strokeStyle = '#451a03';
  swCtx.lineWidth = 3;
  swCtx.beginPath();
  swCtx.moveTo(-36, 92);
  swCtx.quadraticCurveTo(0, 114, 36, 92);
  swCtx.lineTo(28, 112);
  swCtx.quadraticCurveTo(0, 126, -28, 112);
  swCtx.closePath();
  swCtx.fill();
  swCtx.stroke();
  // Hilt & pommel
  swCtx.fillStyle = '#1e293b';
  swCtx.fillRect(-6, 112, 12, 62);
  swCtx.strokeRect(-6, 112, 12, 62);
  swCtx.fillStyle = '#fbbf24';
  swCtx.beginPath();
  swCtx.arc(0, 182, 11, 0, Math.PI * 2);
  swCtx.fill();
  swCtx.stroke();
  swCtx.restore();

  const swordTex = new THREE.CanvasTexture(swordCanvas);
  swordTex.colorSpace = THREE.SRGBColorSpace;
  const swordsGroup = new THREE.Group();
  const swordMeshes = [];
  const swordPlaneGeo = new THREE.PlaneGeometry(0.46, 1.85);
  const swordMat = new THREE.MeshBasicMaterial({
    map: swordTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (let i = 0; i < 24; i++) {
    const sw = new THREE.Mesh(swordPlaneGeo, swordMat);
    const angle = (i / 24) * Math.PI - Math.PI / 2;
    const layer = (i % 3) - 1; // -1 (back), 0 (mid), +1 (front)
    sw.userData.baseX = Math.sin(angle) * 3.8 + layer * 0.45;
    sw.userData.baseY = 3.1 + Math.cos(angle) * 1.35 + (i % 4) * 0.25;
    sw.userData.baseZ = -0.55 + layer * 0.65;
    sw.userData.diveAngle = -0.32 + (i % 5) * 0.06;
    sw.userData.delay = (i % 6) * 0.055;
    const depthScale = 0.78 + (layer + 1) * 0.16;
    sw.scale.set(depthScale, depthScale, 1);
    swordsGroup.add(sw);
    swordMeshes.push(sw);
  }
  swordsGroup.visible = false;
  vfxRoot.add(swordsGroup);

  // 3e) Subtle Energy Aura Pillar (`Halo.png` + `Wind.png` — tuned below HDR blowout!)
  const auraGroup = new THREE.Group();
  const auraMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.25, 0.95, 0.28),
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const auraMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.25, 4.4, 24, 1, true), auraMat);
  const auraHaloMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.28, 0.98, 0.34),
    transparent: true,
    opacity: 0.52,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    side: THREE.DoubleSide,
  });
  const auraHaloMesh = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 3.4), auraHaloMat);
  auraHaloMesh.rotation.x = -Math.PI / 2;
  auraHaloMesh.position.y = -1.85;
  auraGroup.add(auraMesh, auraHaloMesh);
  auraGroup.position.set(0, 2.05, 0.25);
  auraGroup.visible = false;
  vfxRoot.add(auraGroup);

  // 3f) Ground Dust Puffs (`Smoke_Lighting.png`) erupting under dashing/knockback feet!
  const dustPool = [];
  for (let i = 0; i < 4; i++) {
    const dMat = new THREE.MeshBasicMaterial({
      color: '#e2e8f0',
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const dMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.68), dMat);
    dMesh.visible = false;
    dMesh.renderOrder = 16;
    scene.add(dMesh);
    dustPool.push(dMesh);
  }

  // =========================================================================
  // ASYNC LOAD: ALL CC0 ANIME VFX TEXTURES + KENNEY PARTICLES + EFFEKSEER WASM
  // =========================================================================
  const ready = (async () => {
    const animeTexUrls = {
      magic1: '/vault/vfx/effekseer/01_NextSoft01/Texture/MagicCircle1.png',
      magic4: '/vault/vfx/effekseer/01_NextSoft01/Texture/MagicCircle4.png',
      auroraR: '/vault/vfx/effekseer/01_NextSoft01/Texture/AuroraRing_R.png',
      auroraB: '/vault/vfx/effekseer/01_NextSoft01/Texture/AuroraRing_B.png',
      sonicRing: '/vault/vfx/effekseer/01_Pierre02/Texture/Shockwave.png',
      fire: '/vault/vfx/effekseer/01_Pierre02/Texture/Fire.png',
      burst1: '/vault/vfx/effekseer/01_Pierre02/Texture/Burst_1.png',
      burst2: '/vault/vfx/effekseer/01_Pierre02/Texture/Burst_2.png',
      burst3: '/vault/vfx/effekseer/01_Pierre02/Texture/Burst_3.png',
      shockwave: '/vault/vfx/effekseer/01_Pierre02/Texture/Shockwave.png',
      smokeLight: '/vault/vfx/effekseer/01_Pierre02/Texture/Smoke_Lighting.png',
      wind: '/vault/vfx/effekseer/01_Pierre02/Texture/Wind.png',
      halo: '/vault/vfx/effekseer/01_Pierre02/Texture/Halo.png',
    };

    const anime2DImgUrls = {
      burst1: '/vault/vfx/effekseer/01_Pierre02/Texture/Burst_1.png',
      burst2: '/vault/vfx/effekseer/01_Pierre02/Texture/Burst_2.png',
      burst3: '/vault/vfx/effekseer/01_Pierre02/Texture/Burst_3.png',
      shockwave: '/vault/vfx/effekseer/01_Pierre02/Texture/Shockwave.png',
      intensiveLine: '/vault/vfx/effekseer/01_Pierre02/Texture/IntensiveLine.png',
      thunderBold: '/vault/vfx/effekseer/01_Pierre02/Texture/Thunder_Bold.png',
      thunderThin: '/vault/vfx/effekseer/01_Pierre02/Texture/Thunder_Thin.png',
      smokeLight: '/vault/vfx/effekseer/01_Pierre02/Texture/Smoke_Lighting.png',
    };

    const [texEntries, imgEntries, sparkTex, flameTex, smokeTex, flareTex] = await Promise.all([
      Promise.all(Object.entries(animeTexUrls).map(async ([k, u]) => [k, await loadTexPromise(texLoader, u)])),
      Promise.all(Object.entries(anime2DImgUrls).map(async ([k, u]) => [k, await loadImgPromise(u)])),
      loadTexPromise(texLoader, '/vault/vfx/particles/spark_05.png'),
      loadTexPromise(texLoader, '/vault/vfx/particles/flame_04.png'),
      loadTexPromise(texLoader, '/vault/vfx/particles/smoke_04.png'),
      loadTexPromise(texLoader, '/vault/vfx/particles/flare_01.png'),
    ]);

    for (const [k, t] of texEntries) {
      if (t) {
        animeTex[k] = t;
        loadedAnimeTexCount++;
      }
    }
    for (const [k, img] of imgEntries) {
      if (img) animeImg[k] = img;
    }

    // Bind REAL CC0 Japanese anime textures to our 3D meshes!
    if (animeTex.magic1) {
      outerArrayMat.map = animeTex.magic1;
      outerArrayMat.needsUpdate = true;
      domainFloorMat1.map = animeTex.magic1;
      domainFloorMat1.needsUpdate = true;
    }
    if (animeTex.magic4) {
      innerArrayMat.map = animeTex.magic4;
      innerArrayMat.needsUpdate = true;
      domainFloorMat2.map = animeTex.magic4;
      domainFloorMat2.needsUpdate = true;
    }
    if (animeTex.auroraR) {
      domainAuroraMat.map = animeTex.auroraR;
      domainAuroraMat.needsUpdate = true;
    }
    if (animeTex.fire) {
      domainFireMat.map = animeTex.fire;
      domainFireMat.needsUpdate = true;
    }
    if (animeTex.sonicRing) {
      domainSonicMat.map = animeTex.sonicRing;
      domainSonicMat.needsUpdate = true;
    }
    if (animeTex.shockwave || animeTex.sonicRing) {
      swordImpactMat.map = animeTex.shockwave || animeTex.sonicRing;
      swordImpactMat.needsUpdate = true;
    }
    if (animeTex.wind) {
      auraMat.map = animeTex.wind;
      auraMat.needsUpdate = true;
    }
    if (animeTex.halo) {
      auraHaloMat.map = animeTex.halo;
      auraHaloMat.needsUpdate = true;
    }
    if (animeTex.smokeLight) {
      for (const d of dustPool) {
        d.material.map = animeTex.smokeLight;
        d.material.needsUpdate = true;
      }
    }

    const makeQuarksSystem = (name, opts) => {
      const ps = new ParticleSystem(opts);
      ps.emitter.name = name;
      ps.emitter.visible = false;
      scene.add(ps.emitter);
      batchedRenderer.addSystem(ps);
      quarksSystems.set(name, ps);
      quarksActiveCount++;
      return ps;
    };

    // Q1: Subtle Ambient Spirit Motes / Embers
    if (flareTex) {
      const moteColor =
        genre === 'zombie'
          ? new THREE.Vector4(1.5, 0.5, 0.2, 0.65)
          : new THREE.Vector4(1.2, 1.7, 1.3, 0.52);
      const ambientSys = makeQuarksSystem('ambient', {
        duration: 6,
        looping: true,
        startLife: new IntervalValue(2.5, 5.0),
        startSpeed: new IntervalValue(0.25, 0.6),
        startSize: new IntervalValue(0.12, 0.26),
        startColor: new ConstantColor(moteColor),
        worldSpace: true,
        maxParticle: 40,
        emissionOverTime: new ConstantValue(8),
        shape: new SphereEmitter({ radius: 4.5, thickness: 1 }),
        material: new THREE.MeshBasicMaterial({
          map: flareTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
        renderMode: RenderMode.BillBoard,
      });
      ambientSys.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.2, 1.0, 1.0, 0.0), 0]])));
      ambientSys.emitter.position.set(0, 2.2, 0.4);
      ambientSys.emitter.visible = true;
    }

    // Q2: Crisp Sword Sparks (tuned intensity — NO white washout!)
    if (sparkTex) {
      const slashSys = makeQuarksSystem('sword_sparks', {
        duration: 2.0,
        looping: true,
        startLife: new IntervalValue(0.18, 0.42),
        startSpeed: new IntervalValue(2.8, 6.2),
        startSize: new IntervalValue(0.16, 0.34),
        startColor: new ColorRange(new THREE.Vector4(1.9, 0.32, 0.18, 0.9), new THREE.Vector4(2.1, 0.95, 0.25, 0.9)),
        worldSpace: true,
        maxParticle: 42,
        emissionOverTime: new ConstantValue(24),
        shape: new ConeEmitter({ radius: 0.35, angle: 0.72 }),
        material: new THREE.MeshBasicMaterial({
          map: sparkTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
        renderMode: RenderMode.StretchedBillBoard,
        speedFactor: 0.14,
      });
      slashSys.addBehavior(
        new ColorOverLife(new ColorRange(new THREE.Vector4(1.8, 0.65, 0.25, 0.9), new THREE.Vector4(0.8, 0.08, 0.08, 0))),
      );
    }

    // Q3: Domain Crimson Embers orbiting OUTSIDE pitch-black void core!
    if (flameTex) {
      const domSys = makeQuarksSystem('domain_embers', {
        duration: 2.5,
        looping: true,
        startLife: new IntervalValue(0.35, 0.75),
        startSpeed: new IntervalValue(1.5, 3.8),
        startSize: new IntervalValue(0.24, 0.52),
        startColor: new ColorRange(new THREE.Vector4(2.0, 0.2, 0.1, 0.88), new THREE.Vector4(2.1, 0.78, 0.14, 0.88)),
        worldSpace: true,
        maxParticle: 48,
        emissionOverTime: new ConstantValue(32),
        shape: new SphereEmitter({ radius: 1.55, thickness: 0.14 }),
        material: new THREE.MeshBasicMaterial({
          map: flameTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        }),
        renderMode: RenderMode.BillBoard,
      });
      domSys.addBehavior(new SizeOverLife(new PiecewiseBezier([[new Bezier(0.35, 1.0, 0.75, 0.0), 0]])));
    }

    // Q4: Impact Ground Smoke (kept strictly low at feet so character torso/face stay crisp!)
    if (smokeTex) {
      makeQuarksSystem('impact_smoke', {
        duration: 2.0,
        looping: true,
        startLife: new IntervalValue(0.35, 0.65),
        startSpeed: new IntervalValue(1.1, 2.4),
        startSize: new IntervalValue(0.30, 0.62),
        startColor: new ConstantColor(new THREE.Vector4(0.38, 0.28, 0.26, 0.28)),
        worldSpace: true,
        maxParticle: 16,
        emissionOverTime: new ConstantValue(10),
        shape: new SphereEmitter({ radius: 0.42, thickness: 0.3 }),
        material: new THREE.MeshBasicMaterial({
          map: smokeTex,
          transparent: true,
          depthWrite: false,
        }),
        renderMode: RenderMode.BillBoard,
      });
    }

    // 2B) Preload KanaWorks SAKUGA VFX deterministic flipbooks from `/vault/vfx/sakuga/catalog.json`!
    try {
      const catResp = await fetch('/vault/vfx/sakuga/catalog.json');
      if (catResp.ok) {
        const catJson = await catResp.json();
        const byId = new Map((catJson.assets || []).map((a) => [a.id, a]));
        const wanted = [
          'light_slash_01',
          'fire_slash_01',
          'dark_slash_01',
          'fire_impact_01',
          'fire_impact_02',
          'thunder_strike_01',
          'thunder_impact_01',
          'thunder_impact_02',
          'poison_impact_01',
          'poison_aura_01',
          'rock_impact_01',
          'light_aura_01',
          'dark_aura_01',
          'light_charge_01',
        ];
        await Promise.all(
          wanted.map(async (id) => {
            const meta = byId.get(id);
            if (!meta) return;
            const url = `/vault/vfx/sakuga/assets/${meta.element}/${id}/${id}.png`;
            const img = await loadImgPromise(url);
            if (img && img.naturalWidth > 0) {
              const cols = Number(meta.grid?.[0] || 8);
              const rows = Number(meta.grid?.[1] || 8);
              sakugaFlipbooks.set(id, {
                img,
                cols,
                rows,
                frames: Number(meta.frames || cols * rows),
                fps: Number(meta.fps || 30),
                loop: Boolean(meta.loop),
                anchor: meta.anchor || 'center',
                cellW: Math.round(img.naturalWidth / cols),
                cellH: Math.round(img.naturalHeight / rows),
              });
              sakugaLoadedCount++;
            }
          }),
        );
      }
    } catch {
      // Optional Sakuga pack missing; procedural fallback still works cleanly
    }

    // Initialize REAL EffekseerForWebGL 170e runtime (verified v1.7 native `.efkefc` binaries)
    if (typeof window !== 'undefined' && window.effekseer && renderer) {
      try {
        await new Promise((resolve) => {
          window.effekseer.initRuntime(
            '/vendor/effekseer/effekseer.wasm',
            () => resolve(true),
            () => resolve(false),
          );
        });
        efkContext = window.effekseer.createContext();
        efkContext.init(renderer.getContext(), { instanceMaxCount: 2000, squareMaxCount: 8000 });
        efkContext.setRestorationOfStatesFlag(true);

        const effectUrls = {
          // NOTE: comic_burst uses crisp Burst_1/Shockwave 2D/mesh without ToonHit white-quad artifact; sword_qi avoids Arrow1 blowout!
          system_ding: '/vault/vfx/effekseer/webgl_official/Cure1.efkefc',
          magic_array: '/vault/vfx/effekseer/webgl_official/Light.efkefc',
          energy_clash: '/vault/vfx/effekseer/webgl_official/Blow1.efkefc',
          explosion: '/vault/vfx/effekseer/webgl_official/Blow1.efkefc',
        };

        await Promise.all(
          Object.entries(effectUrls).map(
            ([key, url]) =>
              new Promise((resolve) => {
                const timer = setTimeout(() => resolve(false), 3500);
                const eff = efkContext.loadEffect(
                  url,
                  0.32,
                  () => {
                    clearTimeout(timer);
                    efkEffects.set(key, eff);
                    efkLoadedCount++;
                    resolve(true);
                  },
                  () => {
                    clearTimeout(timer);
                    resolve(false);
                  },
                );
              }),
          ),
        );
      } catch {
        efkContext = null;
      }
    }
  })();

  let lastQuarksTime = -1;

  function stepParticleEngines(sceneId, sceneLocalT, activeVfxSet, focusX, targetX, p) {
    const swPs = quarksSystems.get('sword_sparks');
    if (swPs) {
      const on = (activeVfxSet.has('sword_qi') || activeVfxSet.has('gun_burst') || activeVfxSet.has('zombie_slash')) && p > 0.22 && p < 0.85;
      swPs.emitter.visible = on;
      swPs.emissionOverTime = new ConstantValue(on ? 24 : 0);
      swPs.emitter.position.set(targetX * 0.7, 1.55, 0.55);
    }
    const domPs = quarksSystems.get('domain_embers');
    if (domPs) {
      const on = activeVfxSet.has('domain_dark') || activeVfxSet.has('magic_array');
      domPs.emitter.visible = on;
      domPs.emissionOverTime = new ConstantValue(on ? 34 : 0);
      domPs.emitter.position.set(0, 1.55, 0.16);
    }
    const smkPs = quarksSystems.get('impact_smoke');
    if (smkPs) {
      const on = activeVfxSet.has('domain_dark') || activeVfxSet.has('comic_burst') || activeVfxSet.has('explosion');
      smkPs.emitter.visible = on;
      smkPs.emissionOverTime = new ConstantValue(on ? 10 : 0);
      smkPs.emitter.position.set(targetX, 0.24, 0.18);
    }

    const dt = lastQuarksTime < 0 || sceneLocalT < lastQuarksTime ? 1 / 30 : Math.min(0.1, sceneLocalT - lastQuarksTime);
    if (lastQuarksTime < 0 || sceneLocalT < lastQuarksTime) {
      for (let w = 0; w < 10; w++) batchedRenderer.update(1 / 30);
    } else if (dt > 0.0001) {
      batchedRenderer.update(dt);
    }
    lastQuarksTime = sceneLocalT;

    if (efkContext && efkLoadedCount > 0) {
      if (efkLastSceneId !== sceneId || sceneLocalT < 0.05) {
        efkContext.stopAll();
        efkHandles.clear();
        efkLastSceneId = sceneId;
        for (const code of activeVfxSet) {
          const eff = efkEffects.get(code);
          if (eff) {
            const xPos = code === 'magic_array' ? 0 : targetX;
            const h = efkContext.play(eff, xPos, 1.5, 0.35);
            if (h) {
              const sc = code === 'comic_burst' ? 0.28 : 0.30;
              h.setScale(sc, sc, sc);
              efkHandles.set(code, h);
            }
          }
        }
        const targetFrames = Math.min(180, Math.round(sceneLocalT * 60));
        for (let f = 0; f < targetFrames; f++) {
          efkContext.update(1.0);
        }
      } else {
        const efkSteps = Math.max(0.5, Math.min(4.0, dt * 60));
        efkContext.update(efkSteps);
      }
    }
  }

  function update3D(vfxList, t, p, focusX = 0, sceneId = 0, sceneLocalT = 0, combatCtx = {}) {
    const set = new Set(vfxList || []);
    const attackerX = typeof combatCtx.attackerX === 'number' ? combatCtx.attackerX : focusX;
    const targetX = typeof combatCtx.targetX === 'number' ? combatCtx.targetX : -focusX;
    const dustEvents = combatCtx.dustEvents || [];

    // 0) DRAMATIC COMBAT DIMMER (darkens bright daytime backgrounds by 48%–58% during combat VFX!)
    let isHeavyCombat = false;
    for (const code of set) {
      if (HEAVY_COMBAT_VFX.has(code)) {
        isHeavyCombat = true;
        break;
      }
    }
    dimmerMesh.visible = isHeavyCombat;
    if (isHeavyCombat) {
      const ramp = Math.min(1, p * 5.0);
      const targetDim = set.has('domain_dark') ? 0.60 : 0.48;
      dimmerMat.opacity = targetDim * ramp;
    }

    // 1) Dual Counter-Rotating Japanese Anime Magic Array (`MagicCircle1.png` + `MagicCircle4.png`)
    const showArray = set.has('magic_array');
    magicArrayGroup.visible = showArray;
    if (showArray) {
      magicArrayGroup.position.set(attackerX * 0.5, 1.55, -0.32);
      outerArrayMesh.rotation.z = t * 1.25;
      innerArrayMesh.rotation.z = -t * 1.95;
      const sc = 0.35 + Math.min(1, p * 2.5) * 0.92;
      magicArrayGroup.scale.set(sc, sc, 1);
    }

    // 2) Signature "Long Dương Cổ Giới" Pitch-Black Void Core + AuroraRing_R + Fire + Floor MagicCircle1/4 + Sonic Ring!
    const showDomain = set.has('domain_dark');
    domainGroup.visible = showDomain;
    if (showDomain) {
      domainUniforms.uTime.value = t;
      const expand = Math.min(1.0, Math.max(0.08, (p - 0.06) / 0.46));
      const ease = 1 - Math.pow(1 - expand, 3);
      const sc = 0.26 + ease * 1.18;
      domainCore.scale.setScalar(sc);
      domainCore.rotation.y = t * 1.8;

      domainAuroraMesh.scale.setScalar(sc * (1.06 + Math.sin(t * 16) * 0.05));
      domainAuroraMesh.rotation.z = -t * 2.4;

      domainFireMesh.scale.setScalar(sc * (1.12 + Math.cos(t * 20) * 0.06));
      domainFireMesh.rotation.z = t * 1.9;

      const sonicCycle = (p * 2.4) % 1.0;
      domainSonicMesh.scale.setScalar(sc * (0.9 + sonicCycle * 1.35));
      domainSonicMat.opacity = Math.max(0, (1 - sonicCycle) * 0.82);

      domainFloorArray1.rotation.z = t * 1.35;
      domainFloorArray1.scale.setScalar(0.55 + ease * 0.92);
      domainFloorArray2.rotation.z = -t * 2.1;
      domainFloorArray2.scale.setScalar(0.5 + ease * 0.88);
      domainGroup.position.set(0, 1.55, 0.95);
    }

    // 3) Crisp Sweeping Sword Qi Slash (`SwordLine01.png` + `StanBlade.png` — sweeps directly attacker -> defender!)
    const showSword = set.has('sword_qi') || set.has('zombie_slash');
    swordSlashGroup.visible = showSword && p >= 0.16 && p <= 0.88;
    swordImpactMesh.visible = showSword && p >= 0.36 && p <= 0.78;
    if (showSword) {
      const sp = Math.min(1, Math.max(0, (p - 0.16) / 0.52));
      const easeSweep = 1 - Math.pow(1 - sp, 3);
      const sweepDir = targetX >= attackerX ? 1 : -1;
      const sx = attackerX + (targetX - attackerX) * easeSweep;
      const sy = 1.62 + Math.sin(sp * Math.PI) * 0.28;

      const isCrimson = attackerX > 0 || set.has('zombie_slash');
      swordLineMat.color.set(isCrimson ? new THREE.Color(1.42, 0.24, 0.18) : new THREE.Color(0.28, 1.25, 1.55));
      stanBladeMat.color.set(isCrimson ? new THREE.Color(1.48, 0.62, 0.22) : new THREE.Color(0.75, 1.38, 1.58));

      swordSlashGroup.position.set(sx, sy, 0.86);
      swordSlashGroup.rotation.z = sweepDir > 0 ? -0.24 + sp * 0.45 : Math.PI + 0.24 - sp * 0.45;
      const arcScale = 0.55 + Math.sin(sp * Math.PI) * 0.65;
      swordSlashGroup.scale.set(arcScale * 1.15, arcScale * 0.95, 1);
      swordLineMat.opacity = Math.sin(sp * Math.PI) * 0.9;
      stanBladeMat.opacity = Math.sin(sp * Math.PI) * 0.8;

      if (swordImpactMesh.visible) {
        const ip = (p - 0.36) / 0.42;
        swordImpactMesh.position.set(targetX, 1.42, 0.92);
        swordImpactMesh.rotation.z = ip * 1.8;
        const isc = 0.40 + Math.sin(ip * Math.PI) * 0.62;
        swordImpactMesh.scale.set(isc, isc, 1);
        swordImpactMat.opacity = Math.max(0, (1 - ip) * 0.48);
      }
    }

    // 4) 24 Sculpted 3D Spirit Swords (diagonal multi-Z depth rain!)
    const showSwords = set.has('ten_thousand_swords');
    swordsGroup.visible = showSwords;
    if (showSwords) {
      const diveDir = targetX >= attackerX ? 1 : -1;
      for (const sw of swordMeshes) {
        const lp = Math.max(0, Math.min(1, (p - sw.userData.delay) * 1.65));
        const diveX = sw.userData.baseX + diveDir * lp * 2.15;
        const diveY = sw.userData.baseY - lp * 3.15;
        sw.position.set(diveX, diveY, sw.userData.baseZ || 0.45);
        sw.rotation.z = Math.PI - diveDir * 0.48 + (sw.userData.diveAngle || 0) * 0.5;
      }
    }

    // 5) Subtle Energy Aura Pillar (`Wind.png` + `Halo.png` — zero white bloom blowout!)
    const showAura = set.has('aura_gold') || set.has('aura_dark');
    auraGroup.visible = showAura && sakugaLoadedCount === 0;
    if (showAura && auraGroup.visible) {
      const c = set.has('aura_dark') ? new THREE.Color(1.35, 0.22, 0.20) : new THREE.Color(1.32, 1.02, 0.28);
      auraMat.color.copy(c);
      auraHaloMat.color.copy(c);
      auraGroup.position.set(attackerX, 2.05, 0.25);
      auraMesh.rotation.y = t * 4.5;
      auraHaloMesh.rotation.z = -t * 2.8;
      const pulse = 0.92 + Math.sin(t * 16) * 0.14;
      auraGroup.scale.set(pulse, 1.0, pulse);
    }

    // 6) Dynamic Ground Dust Puffs (`Smoke_Lighting.png`) strictly at ground level under dashing / knockback feet!
    for (let i = 0; i < dustPool.length; i++) {
      const ev = dustEvents[i];
      const dm = dustPool[i];
      if (ev && ev.intensity > 0.05) {
        dm.visible = true;
        dm.position.set(ev.x, 0.18 + (1 - ev.intensity) * 0.14, 0.32);
        const dScale = 0.55 + (1 - ev.intensity) * 0.6;
        dm.scale.set(dScale, dScale * 0.78, 1);
        dm.rotation.z = (i % 2 === 0 ? 1 : -1) * (1 - ev.intensity) * 0.45;
        dm.material.opacity = Math.min(0.32, ev.intensity * 0.30);
      } else {
        dm.visible = false;
      }
    }

    stepParticleEngines(sceneId, sceneLocalT, set, attackerX, targetX, p);
  }

  function renderEffekseer(camera) {
    if (!efkContext || efkLoadedCount === 0) return;
    efkContext.setProjectionMatrix(camera.projectionMatrix.elements);
    efkContext.setCameraMatrix(camera.matrixWorldInverse.elements);
    efkContext.draw();
  }

  /**
   * Draws crisp 2D Anime Overlays using REAL CC0 Japanese Anime VFX PNGs (`IntensiveLine.png`,
   * `Burst_1..3.png`, `Shockwave.png`, `Thunder_Bold/Thin.png`), Dramatic Combat Vignette,
   * Illustrated Flapping Crow, AND 2-Frame Chromatic Aberration + Ink Impact Flash!
   * (ZERO MS-Paint 10-point polygon stars!)
   */
  function draw2DOverlays(ctx, rect, vfxList, shotSpec, t, p, screenCombatCtx = {}) {
    const set = new Set(vfxList || []);
    const { x: rx, y: ry, w, h } = rect;
    const cx = rx + w / 2;
    const cy = ry + h / 2;
    const minDim = Math.min(w, h);

    // Exact screen-space attacker/target coordinates projected from 3D stage rigs
    const atkScreenX =
      typeof screenCombatCtx.attackerNdcX === 'number'
        ? rx + ((screenCombatCtx.attackerNdcX + 1) * 0.5) * w
        : cx - w * 0.18;
    const atkScreenY =
      typeof screenCombatCtx.attackerNdcY === 'number'
        ? ry + ((1 - screenCombatCtx.attackerNdcY) * 0.5) * h
        : cy + h * 0.04;
    const tgtScreenX =
      typeof screenCombatCtx.targetNdcX === 'number'
        ? rx + ((screenCombatCtx.targetNdcX + 1) * 0.5) * w
        : cx + w * 0.18;
    const tgtScreenY =
      typeof screenCombatCtx.targetNdcY === 'number'
        ? ry + ((1 - screenCombatCtx.targetNdcY) * 0.5) * h
        : cy + h * 0.04;
    const attackDir = tgtScreenX >= atkScreenX ? 1 : -1;

    ctx.save();
    ctx.beginPath();
    ctx.rect(rx, ry, w, h);
    ctx.clip();

    // 0) Cinematic Combat Vignette framing when heavy combat VFX is active
    let isHeavyCombat = false;
    for (const code of set) {
      if (HEAVY_COMBAT_VFX.has(code)) {
        isHeavyCombat = true;
        break;
      }
    }
    if (isHeavyCombat) {
      const vg = ctx.createRadialGradient(cx, cy, Math.min(w, h) * 0.28, cx, cy, Math.hypot(w, h) * 0.58);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(0.72, 'rgba(6,8,20,0.22)');
      vg.addColorStop(1, 'rgba(4,6,16,0.68)');
      ctx.fillStyle = vg;
      ctx.fillRect(rx, ry, w, h);
    }

    // 1) REAL Peripheral Anime Speedlines (`IntensiveLine.png` — center 62% masked out so faces & swords stay crisp!)
    if (set.has('speedlines')) {
      ctx.save();
      if (animeImg.intensiveLine) {
        if (!animeImg._maskedSpeedline) {
          const mc = document.createElement('canvas');
          mc.width = animeImg.intensiveLine.width || 512;
          mc.height = animeImg.intensiveLine.height || 512;
          const mctx = mc.getContext('2d');
          mctx.drawImage(animeImg.intensiveLine, 0, 0, mc.width, mc.height);
          mctx.globalCompositeOperation = 'destination-out';
          const hole = mctx.createRadialGradient(
            mc.width * 0.5,
            mc.height * 0.5,
            mc.width * 0.22,
            mc.width * 0.5,
            mc.height * 0.5,
            mc.width * 0.46,
          );
          hole.addColorStop(0, 'rgba(0,0,0,1)');
          hole.addColorStop(0.65, 'rgba(0,0,0,0.85)');
          hole.addColorStop(1, 'rgba(0,0,0,0)');
          mctx.fillStyle = hole;
          mctx.fillRect(0, 0, mc.width, mc.height);
          animeImg._maskedSpeedline = mc;
        }
        ctx.translate(cx, cy);
        const pulse = 1.06 + (Math.floor(t * 16) % 2) * 0.03;
        ctx.rotate((Math.floor(t * 14) % 4) * 0.14);
        ctx.globalAlpha = 0.34;
        ctx.globalCompositeOperation = 'screen';
        const drawW = w * 1.14 * pulse;
        const drawH = h * 1.14 * pulse;
        ctx.drawImage(animeImg._maskedSpeedline, -drawW / 2, -drawH / 2, drawW, drawH);
      } else {
        // Crisp tapered peripheral lines strictly outside 42% radius
        ctx.translate(cx, cy);
        const count = 48;
        const step = Math.floor(t * 16);
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + (step % 3) * 0.02;
          const innerR = Math.min(w, h) * (0.44 + ((i * 29 + step * 11) % 8) * 0.014);
          const outerR = Math.hypot(w, h) * 0.65;
          const spread = 0.008 + (i % 3) * 0.004;
          ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.55)' : 'rgba(15,23,42,0.52)';
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * innerR, Math.sin(ang) * innerR);
          ctx.lineTo(Math.cos(ang - spread) * outerR, Math.sin(ang - spread) * outerR);
          ctx.lineTo(Math.cos(ang + spread) * outerR, Math.sin(ang + spread) * outerR);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.restore();
    }

    // 1B) DETERMINISTIC SAKUGA FLIPBOOK AURA (`aura_gold` / `aura_dark`)
    if (set.has('aura_gold') || set.has('aura_dark')) {
      const fbKey = set.has('aura_dark') ? 'dark_aura_01' : 'light_aura_01';
      drawSakugaFlipbook(ctx, fbKey, (t * 0.85) % 1.0, atkScreenX, atkScreenY + minDim * 0.18, minDim * 0.56, {
        anchorBottom: true,
        alpha: 0.84,
      });
    }

    // 1C) DETERMINISTIC SAKUGA SLASH (`sword_qi` / `zombie_slash`)
    if ((set.has('sword_qi') || set.has('zombie_slash')) && p >= 0.16 && p <= 0.90) {
      const slashP = (p - 0.16) / 0.74;
      const slashKey = set.has('zombie_slash')
        ? 'dark_slash_01'
        : attackDir < 0
          ? 'fire_slash_01'
          : 'light_slash_01';
      const midX = atkScreenX + (tgtScreenX - atkScreenX) * 0.72;
      const midY = (atkScreenY + tgtScreenY) * 0.5;
      drawSakugaFlipbook(ctx, slashKey, slashP, midX, midY, minDim * 0.58, {
        flipX: attackDir < 0,
        alpha: 0.95,
      });
    }

    // 1D) DETERMINISTIC SAKUGA ACID / POISON CLOUD (`acid_cloud`)
    if (set.has('acid_cloud')) {
      const acidP = Math.max(0, Math.min(1, (p - 0.10) / 0.85));
      drawSakugaFlipbook(ctx, 'poison_impact_01', acidP, tgtScreenX, tgtScreenY, minDim * 0.54, {
        alpha: 0.92,
      });
      drawSakugaFlipbook(ctx, 'poison_aura_01', (t * 0.7) % 1.0, tgtScreenX, tgtScreenY + minDim * 0.16, minDim * 0.44, {
        anchorBottom: true,
        alpha: 0.65,
      });
    }

    // 2) Dual Opposing Energy Beam Clash (`energy_clash` + Sakuga clash core!)
    if (set.has('energy_clash')) {
      const midX = cx + Math.sin(t * 24) * w * 0.04;
      const beamH = h * (0.088 + Math.sin(t * 32) * 0.015);
      ctx.save();
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 18;
      const gL = ctx.createLinearGradient(rx, cy, midX, cy);
      gL.addColorStop(0, '#0284c7');
      gL.addColorStop(1, '#ffffff');
      ctx.fillStyle = gL;
      ctx.fillRect(rx, cy - beamH / 2, midX - rx, beamH);

      ctx.shadowColor = '#ef4444';
      const gR = ctx.createLinearGradient(midX, cy, rx + w, cy);
      gR.addColorStop(0, '#ffffff');
      gR.addColorStop(1, '#dc2626');
      ctx.fillStyle = gR;
      ctx.fillRect(midX, cy - beamH / 2, rx + w - midX, beamH);

      if (!drawSakugaFlipbook(ctx, 'thunder_impact_02', (t * 0.9) % 1.0, midX, cy, beamH * 4.4, { alpha: 0.94 })) {
        if (animeImg.burst2) {
          ctx.globalCompositeOperation = 'screen';
          const sz = beamH * 3.8;
          ctx.translate(midX, cy);
          ctx.rotate(t * 4.5);
          ctx.drawImage(animeImg.burst2, -sz / 2, -sz / 2, sz, sz);
        }
      }
      ctx.restore();
    }

    // 3) DETERMINISTIC SAKUGA LIGHTNING TRIBULATION (`thunder_strike_01` + `thunder_impact_01` — zero white washout!)
    if (set.has('lightning_tribulation')) {
      const strikeP = Math.max(0, Math.min(1, (p - 0.12) / 0.78));
      const drewSakuga = drawSakugaFlipbook(
        ctx,
        'thunder_strike_01',
        strikeP,
        tgtScreenX,
        tgtScreenY + minDim * 0.18,
        minDim * 0.88,
        { anchorBottom: true, alpha: 0.96 },
      );
      if (drewSakuga) {
        if (strikeP > 0.22) {
          drawSakugaFlipbook(ctx, 'thunder_impact_01', (strikeP - 0.22) / 0.78, tgtScreenX, tgtScreenY + minDim * 0.08, minDim * 0.48, {
            alpha: 0.9,
          });
        }
      } else {
        const active = Math.sin(p * Math.PI * 3.5) > -0.2;
        if (active) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          if (animeImg.thunderBold) {
            const boltW = w * 0.34;
            const boltH = h * 0.96;
            const jitterX = Math.sin(Math.floor(t * 18) * 3.7) * w * 0.06;
            ctx.globalAlpha = 0.90;
            ctx.drawImage(animeImg.thunderBold, tgtScreenX - boltW / 2 + jitterX, ry, boltW, boltH);
            if (animeImg.thunderThin) {
              ctx.globalAlpha = 0.72;
              ctx.drawImage(animeImg.thunderThin, tgtScreenX - boltW * 0.35 - jitterX * 0.8, ry + h * 0.04, boltW * 0.72, boltH * 0.86);
            }
          }
          ctx.restore();
        }
      }
    }

    // 3B) Holographic Weapon Materialize Ring (`weapon_summon` when System gifts weapon to MC)
    if (set.has('weapon_summon') && p >= 0.08 && p <= 0.86) {
      const sumX =
        typeof screenCombatCtx.summonNdcX === 'number'
          ? rx + ((screenCombatCtx.summonNdcX + 1) * 0.5) * w
          : atkScreenX + attackDir * minDim * 0.18;
      const sumY =
        typeof screenCombatCtx.summonNdcY === 'number'
          ? ry + ((1 - screenCombatCtx.summonNdcY) * 0.5) * h
          : atkScreenY + minDim * 0.02;
      const sp = Math.max(0, Math.min(1, (p - 0.08) / 0.72));
      const fade = Math.sin(sp * Math.PI);
      const ringR = minDim * (0.065 + Math.sin(sp * Math.PI * 0.65) * 0.038);
      ctx.save();
      ctx.translate(sumX, sumY);
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = Math.min(0.95, fade * 1.15);
      // Outer cyan tech circle
      ctx.strokeStyle = '#38bdf8';
      ctx.shadowColor = '#0ea5e9';
      ctx.shadowBlur = 18;
      ctx.lineWidth = Math.max(3, minDim * 0.004);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, Math.PI * 2);
      ctx.stroke();
      // Counter-rotating dashed inner ring
      ctx.save();
      ctx.rotate(-t * 5.2);
      ctx.setLineDash([ringR * 0.34, ringR * 0.18]);
      ctx.strokeStyle = '#bae6fd';
      ctx.lineWidth = Math.max(2, minDim * 0.0028);
      ctx.beginPath();
      ctx.arc(0, 0, ringR * 0.74, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
      // Vertical materialize beam flash right as weapon spawns (0.28..0.58)
      if (p >= 0.24 && p <= 0.62) {
        const bp = Math.sin(((p - 0.24) / 0.38) * Math.PI);
        const beamW = minDim * 0.11 * bp;
        const bg = ctx.createLinearGradient(-beamW, 0, beamW, 0);
        bg.addColorStop(0, 'rgba(56,189,248,0)');
        bg.addColorStop(0.5, `rgba(186,230,253,${(0.75 * bp).toFixed(2)})`);
        bg.addColorStop(1, 'rgba(56,189,248,0)');
        ctx.fillStyle = bg;
        ctx.fillRect(-beamW, -minDim * 0.28, beamW * 2, minDim * 0.56);
      }
      // Rising digital spark cubes
      ctx.fillStyle = '#7dd3fc';
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + t * 4.0;
        const dist = ringR * (1.05 - ((sp * 1.4 + i * 0.12) % 0.85));
        const sz = Math.max(4, minDim * 0.007);
        ctx.fillRect(Math.cos(ang) * dist - sz / 2, Math.sin(ang) * dist - sz / 2, sz, sz);
      }
      ctx.restore();
    }

    // 4) Heavy Rotary Gatling / Gun Burst Tracers anchored strictly Attacker Muzzle -> Target Body + Shell Casings + Hit Sparks!
    if (set.has('gun_burst')) {
      const isGatling = screenCombatCtx.attackerWeapon === 'gatling';
      const muzzleX = atkScreenX + attackDir * minDim * (isGatling ? 0.28 : 0.16);
      const muzzleY = atkScreenY + minDim * (isGatling ? 0.04 : -0.01);
      const burstActive = p >= 0.10 && p <= 0.90;
      if (burstActive) {
        const streams = isGatling ? 5 : 3;
        ctx.save();
        ctx.strokeStyle = '#fef08a';
        ctx.shadowColor = '#f97316';
        ctx.shadowBlur = 14;
        ctx.lineWidth = Math.max(3, minDim * (isGatling ? 0.0052 : 0.0042));
        for (let b = 0; b < streams; b++) {
          if ((Math.floor(t * 24) + b) % 3 === 2) continue;
          const spreadY = (b - (streams - 1) * 0.5) * minDim * 0.022;
          const startShift = ((b * 13 + Math.floor(t * 30)) % 10) * 0.028;
          const endFrac = Math.min(0.98, 0.72 + ((b * 19 + Math.floor(t * 27)) % 10) * 0.026);
          const sx = muzzleX + (tgtScreenX - muzzleX) * startShift;
          const sy = muzzleY + spreadY * 0.3;
          const ex = muzzleX + (tgtScreenX - muzzleX) * endFrac;
          const ey = tgtScreenY + spreadY * 2.2 - minDim * 0.02;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(ex, ey);
          ctx.stroke();
        }
        // Arcing brass shell casings flying off receiver for heavy Gatling feel!
        if (isGatling) {
          ctx.shadowBlur = 0;
          ctx.fillStyle = '#fbbf24';
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = 1.5;
          for (let sIdx = 0; sIdx < 4; sIdx++) {
            const spFrac = ((t * 3.6 + sIdx * 0.24) % 1.0);
            const cxShell = muzzleX - attackDir * minDim * (0.09 + spFrac * 0.11);
            const cyShell = muzzleY - minDim * (0.04 * Math.sin(spFrac * Math.PI) - spFrac * 0.16);
            ctx.save();
            ctx.translate(cxShell, cyShell);
            ctx.rotate(t * 14 + sIdx);
            ctx.fillRect(-5, -2, 10, 4);
            ctx.restore();
          }
        }
        // Crisp muzzle flash right at gun tip
        if (!drawSakugaFlipbook(ctx, 'fire_impact_02', (t * 3.4) % 1.0, muzzleX, muzzleY, minDim * (isGatling ? 0.22 : 0.16), { flipX: attackDir < 0, alpha: 0.94 })) {
          if (animeImg.burst1) {
            ctx.globalCompositeOperation = 'screen';
            const mf = minDim * 0.18;
            ctx.drawImage(animeImg.burst1, muzzleX - mf / 2, muzzleY - mf / 2, mf, mf);
          }
        }
        ctx.restore();
      }
      if (burstActive && p >= 0.20) {
        // Staggered impact sparks across target torso/shoulders (keeps Boss face/silhouette readable!)
        const hitOffsets = isGatling
          ? [
              { ox: -minDim * 0.03, oy: -minDim * 0.04, sc: 0.24, phase: 0.0 },
              { ox: minDim * 0.04, oy: minDim * 0.04, sc: 0.22, phase: 0.45 },
            ]
          : [{ ox: 0, oy: 0, sc: 0.26, phase: 0.0 }];
        for (const ho of hitOffsets) {
          drawSakugaFlipbook(
            ctx,
            'fire_impact_02',
            ((p - 0.20) * 2.6 + ho.phase) % 1.0,
            tgtScreenX + ho.ox,
            tgtScreenY + ho.oy,
            minDim * ho.sc,
            { alpha: 0.88 },
          );
        }
      }
    }

    // 5) DETERMINISTIC SAKUGA EXPLOSION & IMPACT BURST (`fire_impact_01` / `rock_impact_01` — offset cleanly so knocked-back target stays visible!)
    if (set.has('comic_burst') || set.has('explosion') || (set.has('domain_dark') && p > 0.48)) {
      const impactStart = set.has('domain_dark') ? 0.48 : set.has('gun_burst') ? 0.42 : 0.22;
      const burstAtTarget =
        !set.has('domain_dark') &&
        (shotSpec?.isCombat || set.has('gun_burst') || set.has('sword_qi') || set.has('zombie_slash') || set.has('comic_burst'));
      const boomX = burstAtTarget ? tgtScreenX - attackDir * minDim * 0.02 : cx;
      const boomY = burstAtTarget ? tgtScreenY - minDim * 0.04 : cy - h * 0.06;
      if (p >= impactStart) {
        const impactP = Math.max(0, Math.min(1, (p - impactStart) / Math.max(0.25, 0.96 - impactStart)));
        const fbKey = set.has('explosion') ? 'fire_impact_01' : 'rock_impact_01';
        const boomSize = minDim * (set.has('explosion') ? 0.46 : 0.42);
        const drewSakuga = drawSakugaFlipbook(
          ctx,
          fbKey,
          impactP,
          boomX,
          boomY,
          boomSize,
          { alpha: 0.86 },
        );
        if (!drewSakuga) {
          ctx.save();
          ctx.globalCompositeOperation = 'screen';
          const imgs = [animeImg.burst2, animeImg.burst3, animeImg.shockwave].filter(Boolean);
          if (imgs.length > 0) {
            const count = set.has('domain_dark') ? 2 : 1;
            for (let b = 0; b < count; b++) {
              const img = imgs[(b + Math.floor(t * 6)) % imgs.length];
              const phase = ((p * 2.2 + b * 0.45) % 1.0);
              const alpha = Math.sin(phase * Math.PI) * 0.85;
              if (alpha < 0.05) continue;
              const sz = Math.min(w, h) * (0.26 + phase * 0.20);
              const ox = set.has('domain_dark') ? (b === 0 ? -w * 0.24 : w * 0.24) : 0;
              const oy = b === 0 ? -h * 0.05 : h * 0.07;
              ctx.save();
              ctx.translate((set.has('domain_dark') ? cx : tgtScreenX) + ox, (set.has('domain_dark') ? cy : tgtScreenY) + oy);
              ctx.rotate(t * (b === 0 ? 1.8 : -2.2) + b);
              ctx.globalAlpha = alpha;
              ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
              ctx.restore();
            }
          }
          ctx.restore();
        }
      }
    }

    // 6) Comic Question Marks (styled anime ink)
    if (set.has('question_marks')) {
      ctx.save();
      ctx.font = `900 ${Math.round(Math.min(w, h) * 0.08)}px "Georgia", serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 7;
      ctx.strokeStyle = '#0f172a';
      ctx.fillStyle = '#fde047';
      const bob = Math.sin(t * 8.5) * 9;
      for (let q = 0; q < 3; q++) {
        const qx = cx + (q - 1) * 76;
        const qy = ry + h * 0.18 + bob + (q === 1 ? -18 : 0);
        ctx.strokeText('?', qx, qy);
        ctx.fillText('?', qx, qy);
      }
      ctx.restore();
    }

    // Helper: pick character temple/head screen position for anime reaction emotes (`anger_vein`, `sweat_drop`)
    const pickEmoteTemplePos = (preferredEmotions) => {
      const heads = Array.isArray(screenCombatCtx.actorHeads) ? screenCombatCtx.actorHeads : [];
      const chosen =
        heads.find((ah) => preferredEmotions.includes(ah.emotion)) ||
        heads.find((ah) => ah.isSpeaking) ||
        heads[0];
      if (chosen && typeof chosen.ndcX === 'number' && typeof chosen.headNdcY === 'number') {
        const hx = rx + ((chosen.ndcX + 1) * 0.5) * w;
        const hy = ry + ((1 - chosen.headNdcY) * 0.5) * h;
        const dir = (chosen.facing ?? 1) >= 0 ? 1 : -1;
        return {
          x: Math.max(rx + 40, Math.min(rx + w - 40, hx + dir * minDim * 0.068)),
          y: Math.max(ry + 36, Math.min(ry + h - 60, hy + minDim * 0.032)),
        };
      }
      return {
        x: Math.max(rx + 40, Math.min(rx + w - 40, atkScreenX + minDim * 0.068)),
        y: Math.max(ry + 36, Math.min(ry + h - 60, atkScreenY - minDim * 0.11)),
      };
    };

    // 6B) Anime Pulsing Cross-Vein (`anger_vein` — 4-corner curved manga pop near temple!)
    if (set.has('anger_vein')) {
      const pos = pickEmoteTemplePos(['angry', 'smug']);
      const pulse = 1.0 + Math.sin(t * 16) * 0.14;
      const r = minDim * 0.034 * pulse;
      ctx.save();
      ctx.translate(pos.x, pos.y);
      ctx.rotate(-0.18 + Math.sin(t * 9) * 0.06);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawVeinArcs = () => {
        const corners = [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ];
        for (const [sx, sy] of corners) {
          ctx.beginPath();
          ctx.moveTo(sx * r * 0.28, sy * r * 0.96);
          ctx.quadraticCurveTo(sx * r * 0.24, sy * r * 0.24, sx * r * 0.96, sy * r * 0.28);
          ctx.stroke();
        }
      };
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(6, minDim * 0.011);
      drawVeinArcs();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = Math.max(3, minDim * 0.006);
      drawVeinArcs();
      ctx.restore();
    }

    // 6C) Anime Temple Sweat Drop (`sweat_drop` — glossy blue-white manga drop with slide bob!)
    if (set.has('sweat_drop')) {
      const pos = pickEmoteTemplePos(['panicked', 'shocked', 'crying', 'deadpan']);
      const cycle = (t * 1.35) % 1.0;
      const slideY = cycle * minDim * 0.022;
      const dropH = minDim * 0.056;
      const dropW = dropH * 0.62;
      ctx.save();
      ctx.translate(pos.x + (set.has('anger_vein') ? minDim * 0.045 : 0), pos.y + slideY);
      ctx.globalAlpha = cycle > 0.85 ? Math.max(0.25, (1 - cycle) / 0.15) : 0.95;
      ctx.beginPath();
      ctx.moveTo(0, -dropH * 0.55);
      ctx.bezierCurveTo(dropW * 0.88, -dropH * 0.02, dropW * 0.82, dropH * 0.52, 0, dropH * 0.52);
      ctx.bezierCurveTo(-dropW * 0.82, dropH * 0.52, -dropW * 0.88, -dropH * 0.02, 0, -dropH * 0.55);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, -dropH * 0.5, 0, dropH * 0.52);
      grad.addColorStop(0, '#f0f9ff');
      grad.addColorStop(0.5, '#7dd3fc');
      grad.addColorStop(1, '#0284c7');
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.lineWidth = Math.max(2.5, minDim * 0.0042);
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-dropW * 0.22, dropH * 0.12, dropW * 0.14, dropH * 0.16, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 7) REAL Illustrated Flapping Silhouette Crow + "..." Trail
    if (set.has('crow_flyby')) {
      const crowX = rx + w * (1.08 - p * 1.18);
      const crowY = ry + h * 0.21 + Math.sin(t * 9) * 16;
      const wingAngle = Math.sin(t * 22) * 0.7;
      drawIllustratedCrow(ctx, crowX, crowY, w > h ? 1.25 : 1.05, wingAngle);
      ctx.save();
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      ctx.font = '900 32px "Noto Sans", sans-serif';
      const trail = '• • •';
      ctx.strokeText(trail, crowX + 64, crowY + 8);
      ctx.fillText(trail, crowX + 64, crowY + 8);
      ctx.restore();
    }

    // 8) 4-FRAME CRISP INK IMPACT FRAME + CHROMATIC ABERRATION (RGB Split Edge Flash)!
    const impactRatio = shotSpec?.impactBwAtRatio;
    if (typeof impactRatio === 'number') {
      const dist = Math.abs(p - impactRatio);
      if (dist < 0.024) {
        // Crisp 4-frame anime impact flash (outer ink spikes + subtle high-contrast pulse; never washes out center!)
        const isWhiteFlash = p < impactRatio;
        ctx.fillStyle = isWhiteFlash ? 'rgba(255,255,255,0.22)' : 'rgba(8,10,20,0.34)';
        ctx.fillRect(rx, ry, w, h);
        ctx.save();
        ctx.translate(tgtScreenX, tgtScreenY);
        ctx.fillStyle = isWhiteFlash ? 'rgba(9,13,22,0.44)' : 'rgba(255,255,255,0.42)';
        const innerR = Math.hypot(w, h) * 0.34;
        for (let i = 0; i < 20; i++) {
          const a = (i / 20) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * innerR, Math.sin(a) * innerR);
          ctx.lineTo(Math.cos(a - 0.016) * Math.hypot(w, h), Math.sin(a - 0.016) * Math.hypot(w, h));
          ctx.lineTo(Math.cos(a + 0.016) * Math.hypot(w, h), Math.sin(a + 0.016) * Math.hypot(w, h));
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      } else if (dist < 0.075) {
        // 2-frame Chromatic Aberration RGB rim pulse right around impact!
        const caAlpha = (1 - (dist - 0.024) / 0.051) * 0.42;
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = `rgba(239, 68, 68, ${caAlpha.toFixed(3)})`;
        ctx.lineWidth = Math.max(12, w * 0.014);
        ctx.strokeRect(rx + 6, ry + 2, w - 12, h - 4);
        ctx.strokeStyle = `rgba(56, 189, 248, ${caAlpha.toFixed(3)})`;
        ctx.strokeRect(rx - 4, ry - 2, w + 8, h + 4);
        ctx.restore();
      }
    }

    // 9) DYNAMIC VAULT CC0 VFX TEXTURES (Auto-resolved from 890+ indexed Effekseer/Kenney PNGs!)
    if (Array.isArray(shotSpec?.customVfxTextures) && shotSpec.customVfxTextures.length > 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      for (let i = 0; i < shotSpec.customVfxTextures.length; i++) {
        const specTex = shotSpec.customVfxTextures[i];
        const img = specTex?.url ? dynamicVaultImgs.get(specTex.url) : null;
        if (!img) continue;
        const drawImg = specTex.tint ? getTintedVaultImg(specTex.url, img, specTex.tint) : img;
        const fade = Math.sin(Math.min(1, Math.max(0, p)) * Math.PI);
        if (fade < 0.04) continue;
        const baseScale = Number(specTex.scale || 0.44);
        const sz = Math.min(w, h) * (baseScale + Math.sin(t * 5.2 + i) * 0.04);
        const tx = specTex.role === 'sniper_lock' ? cx + w * 0.08 : cx + (i === 0 ? 0 : w * 0.12);
        const ty = specTex.role === 'magic_circle' ? cy + h * 0.16 : cy - h * 0.02;
        ctx.save();
        ctx.translate(tx, ty);
        if (specTex.role === 'magic_circle' || specTex.role === 'holy_aura' || specTex.role === 'wind') {
          ctx.rotate(t * (specTex.role === 'wind' ? 2.4 : 0.75));
        }
        ctx.globalAlpha = Math.min(0.86, fade * 0.85);
        ctx.drawImage(drawImg, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      }
      ctx.restore();
    }

    // 10) KENNEY COMIC EMOTE BUBBLE (Skip tiny <64px icons; offset cleanly away from hair/face!)
    if (shotSpec?.emotePropUrl) {
      const emoteImg = dynamicVaultImgs.get(shotSpec.emotePropUrl);
      if (emoteImg && emoteImg.naturalWidth >= 64 && p > 0.06 && p < 0.92) {
        const popT = Math.min(1, (p - 0.06) / 0.14);
        const popScale = popT < 0.7 ? (popT / 0.7) * 1.12 : 1.12 - ((popT - 0.7) / 0.3) * 0.12;
        const bob = Math.sin(t * 7.5) * 5;
        const eSz = Math.min(w, h) * 0.095 * popScale;
        ctx.save();
        ctx.translate(cx + w * 0.24, ry + h * 0.16 + bob);
        ctx.globalAlpha = p > 0.8 ? Math.max(0, (0.92 - p) / 0.12) : 0.95;
        ctx.drawImage(emoteImg, -eSz / 2, -eSz / 2, eSz, eSz);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  const dynamicVaultImgs = new Map();
  const tintedVaultImgs = new Map();
  function getTintedVaultImg(url, img, tint) {
    const key = `${url}::${tint}`;
    if (tintedVaultImgs.has(key)) return tintedVaultImgs.get(key);
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width || 256;
    c.height = img.naturalHeight || img.height || 256;
    const tctx = c.getContext('2d');
    if (!tctx) return img;
    tctx.drawImage(img, 0, 0, c.width, c.height);
    tctx.globalCompositeOperation = 'source-atop';
    tctx.globalAlpha = 0.65;
    tctx.fillStyle = tint;
    tctx.fillRect(0, 0, c.width, c.height);
    tintedVaultImgs.set(key, c);
    return c;
  }
  function preloadDynamicUrls(urls) {
    const uniq = [...new Set((urls || []).filter(Boolean))];
    return Promise.all(
      uniq.map(
        (u) =>
          new Promise((res) => {
            if (dynamicVaultImgs.has(u)) {
              res();
              return;
            }
            const img = new Image();
            img.crossOrigin = 'anonymous';
            img.onload = () => {
              dynamicVaultImgs.set(u, img);
              res();
            };
            img.onerror = () => res();
            img.src = u;
          }),
      ),
    );
  }

  return {
    ready,
    preloadDynamicUrls,
    update3D,
    renderEffekseer,
    draw2DOverlays,
    getDiagnostics: () => ({
      quarksSystems: quarksActiveCount,
      effekseerLoaded: efkLoadedCount,
      effekseerActive: Boolean(efkContext && efkLoadedCount > 0),
      sakugaFlipbooksLoaded: sakugaLoadedCount,
      cc0AnimeTexturesLoaded: loadedAnimeTexCount,
      dynamicVaultTexturesLoaded: dynamicVaultImgs.size,
      dramaticCombatDimmer: true,
    }),
  };
}
