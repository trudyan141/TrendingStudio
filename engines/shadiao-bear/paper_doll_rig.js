import * as THREE from 'three';
import { drawAiLipSyncMouth, drawBearMemeFace, drawChibiAnimeFace, shouldUseBearFace } from './shadiao_faces.js';

/**
 * Shadiao Studio v2.1 — Articulated Neck-Pivot + GLSL Soft-Mesh Multi-Pose 2.5D Rig (`engines/shadiao-bear/paper_doll_rig.js`)
 *  - ARTICULATED HEAD + BODY LAYERS:
 *      • When `headImageUrl` & `bodyImageUrl` exist (auto-cut by `sprite_processor.py` at 0 tokens!),
 *        `front` pose renders `bodyMesh` (feet pinned at y=0) + `headGroup` rotating around a real `neckPivot`!
 *      • Head nods/tilts organically (±5°–8° in 2B anime_cinematic, ±12° in comedy_bouncy) driven by REAL 30fps `audioEnvelope`.
 *  - FULL ACTION-POSE LIP-SYNC & BEAR FACE:
 *      • Uses `actionFaceBox` + `actionBangsMaskUrl` so characters KEEP lip-syncing & expressing emotions
 *        even during `point_mock`, `slash`, `cast`, `charge`, `shoot`! (Fixes v2.0 action freeze bug!)
 *  - 4-PHASE PHYSICS & 3-GHOST AFTERIMAGE TRAILS:
 *      • Applies `bodyTilt`, `scaleX`/`scaleY` squash-and-stretch, parabolic knockback, and directional afterimages!
 *  - Exports `getPortraitCanvas()` for Circular PiP Reaction Medallions!
 */

const SOFT_MESH_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSpeakAmp;
  uniform float uWalkPhase;
  uniform float uWindAmp;
  uniform float uRecoil;
  uniform float uHoverY;
  uniform float uKneel;
  uniform float uFacing;
  uniform float uPinBottom;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec3 pos = position;

    // Flip horizontally when facing left
    pos.x *= uFacing;

    // Pin feet strictly at bottom when uPinBottom > 0.5
    float pin = mix(1.0, smoothstep(0.06, 0.22, uv.y), uPinBottom);

    // 1) Subtle hair strands & hanfu robe hem flowing gently in wind (outer horizontal UV bands!)
    float edgeMask = smoothstep(0.16, 0.44, abs(uv.x - 0.5)) * smoothstep(0.10, 0.32, uv.y);
    float windWave = sin(uTime * 4.2 - uv.y * 5.2 + uv.x * 3.1) * uWindAmp * edgeMask;
    pos.x += windWave;

    // 2) Walk swagger / combat lunge shear (feet always stay strictly grounded at y=0, never lift soles off ground!)
    float walkBounce = abs(sin(uWalkPhase)) * 0.018 * pin * step(0.001, abs(uWalkPhase)) * uPinBottom;
    float walkSway = sin(uWalkPhase) * 0.032 * pin * step(0.001, abs(uWalkPhase));
    pos.x += walkSway + uRecoil * pin * uv.y * 0.22;
    pos.y = pos.y * mix(1.0, 0.64, uKneel * uPinBottom) + walkBounce + uHoverY;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const SOFT_MESH_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uTime;
  uniform vec3 uAmbientTint;
  uniform float uTintMix;
  uniform float uOpacity;
  uniform vec3 uRimColor;
  uniform float uRimStrength;
  uniform float uHologram;
  uniform float uHitFlash;
  varying vec2 vUv;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.06) discard;

    vec3 col = mix(tex.rgb, tex.rgb * uAmbientTint, uTintMix);

    if (uHologram > 0.5) {
      float scan = 0.82 + 0.18 * sin(vUv.y * 190.0 - uTime * 14.0);
      col = mix(col, col * vec3(0.68, 0.96, 1.24) + vec3(0.05, 0.34, 0.54), 0.38) * scan;
    }

    if (uRimStrength > 0.01) {
      float edge = smoothstep(0.24, 0.50, abs(vUv.x - 0.5));
      col += uRimColor * edge * uRimStrength;
    }

    if (uHitFlash > 0.01) {
      // Tint crimson-gold-white hit flash softly so character anatomy/armor always stays clearly readable!
      col = mix(col, vec3(1.0, 0.72, 0.56), clamp(uHitFlash, 0.0, 0.52));
    }

    gl_FragColor = vec4(col, tex.a * uOpacity);
  }
`;

function loadImagePromise(url) {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function hexToRgb(hex, fallback = [255, 240, 227]) {
  const clean = String(hex || '').replace('#', '');
  if (clean.length !== 6) return fallback;
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function isActionPose(action) {
  return (
    action === 'slash' ||
    action === 'cast' ||
    action === 'beam' ||
    action === 'shoot' ||
    action === 'claw' ||
    action === 'point_mock' ||
    action === 'charge' ||
    action === 'breakthrough' ||
    action === 'run_dash'
  );
}

function drawEmergencyFallback(ctx, spec, state, globalFaceStyle) {
  const pal = spec.palette || { primary: '#1e3a5f', secondary: '#e2e8f0', accent: '#38bdf8', hair: '#f1f5f9', skin: '#fff1e6' };
  ctx.save();
  ctx.translate(512, 1230);
  ctx.fillStyle = pal.primary;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.roundRect(-150, -520, 300, 460, 48);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = pal.skin || '#fff1e6';
  ctx.beginPath();
  ctx.ellipse(0, -720, 175, 165, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.save();
  ctx.translate(0, -710);
  ctx.scale(2.4, 2.4);
  if (shouldUseBearFace(globalFaceStyle, spec.faceStyle, spec.role, state.bearFlip, state.emotion)) {
    drawBearMemeFace(ctx, { emotion: state.emotion, mouthState: state.mouthState, blink: state.blink, variant: state.variant });
  } else {
    drawChibiAnimeFace(ctx, { emotion: state.emotion, mouthState: state.mouthState, blink: state.blink, irisColor: pal.accent });
  }
  ctx.restore();
  ctx.restore();
}

function drawFaceExpressionOnCanvas(ctx, canvasW, canvasH, { fb, mouthAnchor, bangsImg, useBear, state, skinHex, mouthSkinHex, hasPrebakedOpenMouth, genre, hasBeard, isMonster, isAction }) {
  const fCx = (fb.x + fb.w * 0.5) * canvasW;
  const fCy = (fb.y + fb.h * 0.52) * canvasH;
  const fRadiusX = fb.w * canvasW * 0.44;
  const fRadiusY = fb.h * canvasH * 0.47;
  const [sr, sg, sb] = hexToRgb(skinHex);

  // Never stamp human Bear Meme stickers on monsters/non-human bosses or squashed/tilted action poses
  const allowBearOverlay = Boolean(useBear && !isMonster && !(isAction && fb.h < 0.165));

  if (allowBearOverlay) {
    // Seamless multi-stop feathered skin patch covering forehead-to-chin under bangs without hard oval edges
    const patchGrad = ctx.createRadialGradient(
      fCx,
      fCy,
      Math.min(fRadiusX, fRadiusY) * 0.44,
      fCx,
      fCy,
      Math.max(fRadiusX, fRadiusY) * 1.06,
    );
    patchGrad.addColorStop(0, `rgba(${sr},${sg},${sb},0.98)`);
    patchGrad.addColorStop(0.60, `rgba(${sr},${sg},${sb},0.94)`);
    patchGrad.addColorStop(0.84, `rgba(${sr},${sg},${sb},0.52)`);
    patchGrad.addColorStop(1, `rgba(${sr},${sg},${sb},0.0)`);
    ctx.fillStyle = patchGrad;
    ctx.beginPath();
    ctx.ellipse(fCx, fCy, fRadiusX * 1.02, fRadiusY * 0.98, 0, 0, Math.PI * 2);
    ctx.fill();

    // HD Inked Bear Meme Face fitted cleanly inside faceBox
    ctx.save();
    ctx.translate(fCx, fCy + fRadiusY * 0.04);
    const faceScale = Math.min(fRadiusX / 50, fRadiusY / 45);
    ctx.scale(faceScale, faceScale);
    drawBearMemeFace(ctx, {
      emotion: state.emotion,
      mouthState: state.mouthState,
      blink: state.blink,
      variant: state.variant || 0,
      facePreset: state.facePreset || '',
      genre: genre || 'xianxia',
      action: state.action || 'idle',
    });
    ctx.restore();

    // Composite real original anime bangs back on top (Hair-Over-Face Masking!)
    if (bangsImg) {
      ctx.drawImage(bangsImg, 0, 0, canvasW, canvasH);
    }
  } else if ((state.mouthState >= 1 || state.isSpeaking || hasPrebakedOpenMouth) && !hasBeard && !isMonster) {
    // Precision anatomical mouthAnchor lock + clamped scale + chin-ring mouthSkinHex!
    const mouthCx = (mouthAnchor?.x ?? fb.x + fb.w * 0.5) * canvasW;
    const mouthCy = (mouthAnchor?.y ?? fb.y + fb.h * 0.72) * canvasH;
    const mouthScale = Math.max(0.65, Math.min(1.25, (fb.w * canvasW) / 170));
    ctx.save();
    ctx.translate(mouthCx, mouthCy);
    ctx.scale(mouthScale, mouthScale);
    drawAiLipSyncMouth(ctx, {
      mouthState: state.mouthState,
      emotion: state.emotion,
      skinColor: mouthSkinHex || skinHex,
      mouthY: 0,
      isSpeaking: Boolean(state.isSpeaking),
      forceNeutralCover: Boolean(hasPrebakedOpenMouth && !state.isSpeaking && !state.mouthState),
    });
    ctx.restore();
  }
}

function createWeaponPropTextures() {
  // 1) Crisp anime Xianxia Spirit Sword (hilt anchored at bottom-center)
  const swC = document.createElement('canvas');
  swC.width = 128;
  swC.height = 384;
  const sc = swC.getContext('2d');
  sc.save();
  sc.translate(64, 320);
  // Subtle glow aura
  const glow = sc.createLinearGradient(0, -300, 0, -20);
  glow.addColorStop(0, 'rgba(56, 189, 248, 0.42)');
  glow.addColorStop(1, 'rgba(56, 189, 248, 0)');
  sc.fillStyle = glow;
  sc.beginPath();
  sc.ellipse(0, -155, 24, 145, 0, 0, Math.PI * 2);
  sc.fill();
  // Blade
  const bg = sc.createLinearGradient(-14, 0, 14, 0);
  bg.addColorStop(0, '#0284c7');
  bg.addColorStop(0.5, '#f0f9ff');
  bg.addColorStop(1, '#0369a1');
  sc.fillStyle = bg;
  sc.strokeStyle = '#0f172a';
  sc.lineWidth = 4;
  sc.beginPath();
  sc.moveTo(0, -296);
  sc.lineTo(14, -242);
  sc.lineTo(11, -36);
  sc.lineTo(-11, -36);
  sc.lineTo(-14, -242);
  sc.closePath();
  sc.fill();
  sc.stroke();
  // Crossguard & hilt
  sc.fillStyle = '#f59e0b';
  sc.beginPath();
  sc.moveTo(-34, -40);
  sc.quadraticCurveTo(0, -22, 34, -40);
  sc.lineTo(26, -24);
  sc.quadraticCurveTo(0, -12, -26, -24);
  sc.closePath();
  sc.fill();
  sc.stroke();
  sc.fillStyle = '#1e293b';
  sc.fillRect(-6, -24, 12, 46);
  sc.strokeRect(-6, -24, 12, 46);
  sc.fillStyle = '#fbbf24';
  sc.beginPath();
  sc.arc(0, 26, 9, 0, Math.PI * 2);
  sc.fill();
  sc.stroke();
  sc.restore();
  const swordTex = new THREE.CanvasTexture(swC);
  swordTex.colorSpace = THREE.SRGBColorSpace;

  // 2) Weathered Post-Apocalyptic Tactical Rifle / Heavy Gatling (facing right +X)
  const gC = document.createElement('canvas');
  gC.width = 384;
  gC.height = 160;
  const gc = gC.getContext('2d');
  gc.save();
  gc.translate(44, 78);
  gc.strokeStyle = '#090d16';
  gc.lineWidth = 5;
  // Stock & receiver
  gc.fillStyle = '#334155';
  gc.beginPath();
  gc.roundRect(0, -18, 175, 40, 8);
  gc.fill();
  gc.stroke();
  // Tactical rail + optic scope
  gc.fillStyle = '#1e293b';
  gc.fillRect(46, -36, 78, 18);
  gc.strokeRect(46, -36, 78, 18);
  gc.fillStyle = '#38bdf8';
  gc.fillRect(116, -32, 8, 10);
  // Multi-barrel / heavy shroud
  gc.fillStyle = '#475569';
  gc.fillRect(175, -14, 125, 10);
  gc.strokeRect(175, -14, 125, 10);
  gc.fillRect(175, 0, 125, 10);
  gc.strokeRect(175, 0, 125, 10);
  // Barrel clamp + muzzle brake
  gc.fillStyle = '#0f172a';
  gc.fillRect(284, -18, 28, 32);
  gc.strokeRect(284, -18, 28, 32);
  // Curved ammo magazine & grip
  gc.fillStyle = '#1e293b';
  gc.beginPath();
  gc.moveTo(108, 22);
  gc.lineTo(136, 22);
  gc.lineTo(148, 66);
  gc.lineTo(118, 66);
  gc.closePath();
  gc.fill();
  gc.stroke();
  gc.fillStyle = '#475569';
  gc.fillRect(46, 22, 22, 36);
  gc.strokeRect(46, 22, 22, 36);
  gc.restore();
  const gunTex = new THREE.CanvasTexture(gC);
  gunTex.colorSpace = THREE.SRGBColorSpace;

  // 3) Crackling Spell / Qi Energy Orb
  const oC = document.createElement('canvas');
  oC.width = 192;
  oC.height = 192;
  const oc = oC.getContext('2d');
  const og = oc.createRadialGradient(96, 96, 8, 96, 96, 88);
  og.addColorStop(0, 'rgba(255,255,255,0.96)');
  og.addColorStop(0.32, 'rgba(56,189,248,0.88)');
  og.addColorStop(0.68, 'rgba(14,165,233,0.34)');
  og.addColorStop(1, 'rgba(14,165,233,0)');
  oc.fillStyle = og;
  oc.fillRect(0, 0, 192, 192);
  oc.strokeStyle = 'rgba(224,242,254,0.85)';
  oc.lineWidth = 4;
  oc.beginPath();
  oc.arc(96, 96, 54, 0, Math.PI * 2);
  oc.stroke();
  const orbTex = new THREE.CanvasTexture(oC);
  orbTex.colorSpace = THREE.SRGBColorSpace;

  // 4) Heavy 6-Barrel Rotary Gatling Minigun (anime silhouette with top chainsaw grip, brass belt & glowing cyan coils!)
  const mC = document.createElement('canvas');
  mC.width = 480;
  mC.height = 220;
  const mc = mC.getContext('2d');
  mc.save();
  mc.translate(46, 112);
  mc.strokeStyle = '#090d16';
  mc.lineWidth = 5;
  mc.lineJoin = 'round';
  // Top carry bar / chainsaw handle
  mc.fillStyle = '#334155';
  mc.beginPath();
  mc.moveTo(46, -24);
  mc.lineTo(62, -62);
  mc.lineTo(182, -62);
  mc.lineTo(196, -22);
  mc.lineTo(176, -22);
  mc.lineTo(166, -46);
  mc.lineTo(76, -46);
  mc.lineTo(66, -24);
  mc.closePath();
  mc.fill();
  mc.stroke();
  // Golden ammo drum + brass bullet belt
  mc.fillStyle = '#1e293b';
  mc.beginPath();
  mc.roundRect(14, 24, 98, 66, 12);
  mc.fill();
  mc.stroke();
  mc.fillStyle = '#f59e0b';
  for (let i = 0; i < 6; i++) {
    mc.fillRect(108 + i * 11, 32 + (i % 2) * 3, 8, 22);
    mc.strokeRect(108 + i * 11, 32 + (i % 2) * 3, 8, 22);
  }
  // Main armored receiver housing
  const recGrad = mc.createLinearGradient(0, -32, 0, 32);
  recGrad.addColorStop(0, '#64748b');
  recGrad.addColorStop(0.45, '#334155');
  recGrad.addColorStop(1, '#1e293b');
  mc.fillStyle = recGrad;
  mc.beginPath();
  mc.roundRect(0, -30, 198, 62, 12);
  mc.fill();
  mc.stroke();
  // Cyan system infinity-ammo core strips on receiver
  mc.fillStyle = '#38bdf8';
  mc.fillRect(28, -14, 136, 10);
  mc.fillStyle = '#bae6fd';
  mc.fillRect(36, -11, 118, 4);
  // 6 Distinct Metallic Rotary Barrels stacked in 3D cylinder perspective
  const barrelOffsets = [-22, -13, -4, 5, 14, 23];
  for (let b = 0; b < barrelOffsets.length; b++) {
    const by = barrelOffsets[b];
    const bGrad = mc.createLinearGradient(198, by - 4, 198, by + 4);
    bGrad.addColorStop(0, b % 2 === 0 ? '#cbd5e1' : '#94a3b8');
    bGrad.addColorStop(0.55, '#475569');
    bGrad.addColorStop(1, '#1e293b');
    mc.fillStyle = bGrad;
    mc.fillRect(194, by - 4, 196, 7);
    mc.strokeStyle = '#090d16';
    mc.lineWidth = 2.6;
    mc.strokeRect(194, by - 4, 196, 7);
  }
  // Mid barrel clamp + front rotary shroud collar with heated muzzle rim
  mc.lineWidth = 4.5;
  mc.fillStyle = '#1e293b';
  mc.fillRect(256, -28, 22, 58);
  mc.strokeRect(256, -28, 22, 58);
  mc.fillStyle = '#475569';
  mc.fillRect(346, -29, 32, 60);
  mc.strokeRect(346, -29, 32, 60);
  // Subtle heated orange tips at barrel ends
  mc.fillStyle = '#fb923c';
  mc.fillRect(384, -24, 10, 50);
  mc.strokeRect(384, -24, 10, 50);
  mc.restore();
  const gatlingTex = new THREE.CanvasTexture(mC);
  gatlingTex.colorSpace = THREE.SRGBColorSpace;

  return { swordTex, gunTex, gatlingTex, orbTex };
}

let sharedWeaponTextures = null;

/**
 * Creates a High-Res (1024x1280) Articulated Neck-Pivot + GLSL Soft-Mesh Multi-Pose 2.5D Character Rig.
 */
export function createPaperDollRig(scene, spec = {}, globalFaceStyle = 'hybrid_flip') {
  const rootGroup = new THREE.Group();
  rootGroup.renderOrder = 10;
  scene.add(rootGroup);

  const hScale = Number(
    spec.heightScale || (spec.role === 'system' || spec.age === 'child' ? 0.72 : spec.role === 'antagonist' ? 1.08 : 1.0),
  );
  const planeW = 2.48 * hScale;
  const planeH = 3.1 * hScale;
  const neckPivotNormY = Number(spec.neckPivotY || 0.41); // 0..1 from TOP of canvas
  const neckWorldY = (1.0 - neckPivotNormY) * planeH;

  // Main unified / body canvas (1024x1280)
  const bodyCanvas = document.createElement('canvas');
  bodyCanvas.width = 1024;
  bodyCanvas.height = 1280;
  const bodyCtx = bodyCanvas.getContext('2d');
  const bodyTex = new THREE.CanvasTexture(bodyCanvas);
  bodyTex.colorSpace = THREE.SRGBColorSpace;
  bodyTex.anisotropy = 8;

  // Articulated head canvas (1024x1280, shares coordinate system with headGroup shifted to neckPivot!)
  const headCanvas = document.createElement('canvas');
  headCanvas.width = 1024;
  headCanvas.height = 1280;
  const headCtx = headCanvas.getContext('2d');
  const headTex = new THREE.CanvasTexture(headCanvas);
  headTex.colorSpace = THREE.SRGBColorSpace;
  headTex.anisotropy = 8;

  const makeUniforms = (tex, pinBottom) => ({
    uMap: { value: tex },
    uTime: { value: 0 },
    uSpeakAmp: { value: 0 },
    uWalkPhase: { value: 0 },
    uWindAmp: { value: 0.032 },
    uRecoil: { value: 0 },
    uHoverY: { value: 0 },
    uKneel: { value: 0 },
    uFacing: { value: 1 },
    uPinBottom: { value: pinBottom },
    uAmbientTint: { value: new THREE.Color('#fffdf8') },
    uTintMix: { value: 0.14 },
    uOpacity: { value: 1.0 },
    uRimColor: { value: new THREE.Color('#38bdf8') },
    uRimStrength: { value: 0.0 },
    uHologram: { value: 0.0 },
    uHitFlash: { value: 0.0 },
  });

  const bodyGeo = new THREE.PlaneGeometry(planeW, planeH, 16, 24);
  bodyGeo.translate(0, planeH / 2 - 0.025 * hScale, 0); // Plant boots firmly into ground shadow y = 0!
  const bodyUniforms = makeUniforms(bodyTex, 1.0);
  const bodyMat = new THREE.ShaderMaterial({
    uniforms: bodyUniforms,
    vertexShader: SOFT_MESH_VERT,
    fragmentShader: SOFT_MESH_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.renderOrder = 10;
  rootGroup.add(bodyMesh);

  // Articulated Head Group anchored strictly at real `neckPivot` (world Y = neckWorldY)!
  const headGroup = new THREE.Group();
  headGroup.position.set(0, neckWorldY, 0.018);
  const headGeo = new THREE.PlaneGeometry(planeW, planeH, 12, 16);
  // Shift geometry so the neck pivot pixel sits right at local origin (0, 0, 0) of headGroup!
  headGeo.translate(0, planeH / 2 - neckWorldY, 0);
  const headUniforms = makeUniforms(headTex, 0.0);
  const headMat = new THREE.ShaderMaterial({
    uniforms: headUniforms,
    vertexShader: SOFT_MESH_VERT,
    fragmentShader: SOFT_MESH_FRAG,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headMesh.renderOrder = 11;
  headGroup.add(headMesh);
  headGroup.visible = false;
  rootGroup.add(headGroup);

  // Separate Articulated Weapon Prop Group (Spirit Sword / Tactical Rifle / Energy Orb) attached at hand anchor!
  if (!sharedWeaponTextures) {
    sharedWeaponTextures = createWeaponPropTextures();
  }
  const weaponGroup = new THREE.Group();
  weaponGroup.renderOrder = 13;
  const swordGeo = new THREE.PlaneGeometry(0.46 * hScale, 1.38 * hScale);
  swordGeo.translate(0, 0.52 * hScale, 0); // Pivot right at hilt!
  const swordPropMesh = new THREE.Mesh(
    swordGeo,
    new THREE.MeshBasicMaterial({ map: sharedWeaponTextures.swordTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  swordPropMesh.renderOrder = 13;
  swordPropMesh.visible = false;

  const gunGeo = new THREE.PlaneGeometry(1.18 * hScale, 0.50 * hScale);
  gunGeo.translate(0.32 * hScale, 0, 0); // Pivot at shoulder/grip!
  const gunPropMesh = new THREE.Mesh(
    gunGeo,
    new THREE.MeshBasicMaterial({ map: sharedWeaponTextures.gunTex, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  gunPropMesh.renderOrder = 13;
  gunPropMesh.visible = false;

  const gatlingGeo = new THREE.PlaneGeometry(1.62 * hScale, 0.76 * hScale);
  gatlingGeo.translate(0.46 * hScale, 0, 0); // Forward-extended rotary barrels!
  const gatlingMat = new THREE.MeshBasicMaterial({
    map: sharedWeaponTextures.gatlingTex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const gatlingPropMesh = new THREE.Mesh(gatlingGeo, gatlingMat);
  gatlingPropMesh.renderOrder = 14;
  gatlingPropMesh.visible = false;

  const orbPropMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.58 * hScale, 0.58 * hScale),
    new THREE.MeshBasicMaterial({
      map: sharedWeaponTextures.orbTex,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  orbPropMesh.renderOrder = 14;
  orbPropMesh.visible = false;

  weaponGroup.add(swordPropMesh, gunPropMesh, gatlingPropMesh, orbPropMesh);
  weaponGroup.visible = false;
  rootGroup.add(weaponGroup);

  // 3 Afterimage Ghost Trails for high-speed combat dashes, slashes & knockback!
  const ghosts = [];
  for (let i = 0; i < 3; i++) {
    const gMat = new THREE.MeshBasicMaterial({
      map: bodyTex,
      transparent: true,
      opacity: 0.0,
      color: i === 0 ? '#38bdf8' : i === 1 ? '#f43f5e' : '#a855f7',
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const gMesh = new THREE.Mesh(bodyGeo, gMat);
    gMesh.visible = false;
    gMesh.renderOrder = 8;
    scene.add(gMesh);
    ghosts.push(gMesh);
  }

  // Soft ground contact shadow grounded strictly at y = 0.012
  const shC = document.createElement('canvas');
  shC.width = 128;
  shC.height = 128;
  const shCtx = shC.getContext('2d');
  const shG = shCtx.createRadialGradient(64, 64, 8, 64, 64, 58);
  shG.addColorStop(0, 'rgba(15, 23, 42, 0.42)');
  shG.addColorStop(0.62, 'rgba(15, 23, 42, 0.16)');
  shG.addColorStop(1, 'rgba(15, 23, 42, 0)');
  shCtx.fillStyle = shG;
  shCtx.fillRect(0, 0, 128, 128);
  const shTex = new THREE.CanvasTexture(shC);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55 * hScale, 0.48 * hScale),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.012;
  shadow.renderOrder = 2;
  scene.add(shadow);

  let frontImg = null;
  let headImg = null;
  let bodyImg = null;
  let actionImg = null;
  let backImg = null;
  let bangsImg = null;
  let actionBangsImg = null;

  const ready = Promise.all([
    loadImagePromise(spec.imageUrl),
    loadImagePromise(spec.headImageUrl),
    loadImagePromise(spec.bodyImageUrl),
    loadImagePromise(spec.actionImageUrl),
    loadImagePromise(spec.backImageUrl),
    loadImagePromise(spec.bangsMaskUrl),
    loadImagePromise(spec.actionBangsMaskUrl),
  ]).then(([f, hd, bd, a, b, bangs, aBangs]) => {
    frontImg = f;
    headImg = hd;
    bodyImg = bd;
    actionImg = a;
    backImg = b;
    bangsImg = bangs;
    actionBangsImg = aBangs;
  });

  let lastDrawSig = '';

  function redrawSpriteCanvas(state) {
    const isMonster =
      spec.role === 'monster' ||
      /\b(tang thi|zombie|quái vật|mutant|overlord|boss)\b/i.test(`${spec.name || ''} ${spec.description || ''}`);
    const useBear = shouldUseBearFace(globalFaceStyle, spec.faceStyle, spec.role, state.bearFlip, state.emotion, { isMonster });
    // When holding an external 6-barrel Gatling prop, use clean `front` hands-empty pose so painted action rifle never double-overlaps!
    const forceFrontForGatling = state.weapon === 'gatling' && !state.backView;
    const activePose = state.backView && backImg ? 'back' : !forceFrontForGatling && isActionPose(state.action) && actionImg ? 'action' : 'front';
    const articulatedFront = activePose === 'front' && Boolean(headImg && bodyImg);
    const sig = `${activePose}|${articulatedFront ? 1 : 0}|${useBear ? 1 : 0}|${state.emotion}|${state.facePreset || ''}|${state.mouthState}|${state.isSpeaking ? 1 : 0}|${state.blink ? 1 : 0}|${state.variant || 0}|${Boolean(frontImg)}`;
    if (sig === lastDrawSig) return;
    lastDrawSig = sig;

    const skinHex = spec.skinColor || spec.palette?.skin || '#fff0e3';
    const frontMouthSkinHex = spec.mouthSkinColor || skinHex;
    const explicitBeard =
      spec.age === 'elder' ||
      /\b(râu|beard|trưởng lão|lão giả|elder)\b/i.test(`${spec.name || ''} ${spec.description || ''}`);
    const hasBeard = Boolean(explicitBeard || (spec.hasBeard && spec.age !== 'child' && spec.age !== 'young' && spec.gender !== 'female'));

    if (articulatedFront) {
      // ARTICULATED FRONT MODE: bodyMesh shows lower body, headGroup shows independently rotating head + expression!
      headGroup.visible = true;
      bodyCtx.clearRect(0, 0, bodyCanvas.width, bodyCanvas.height);
      bodyCtx.drawImage(bodyImg, 0, 0, bodyCanvas.width, bodyCanvas.height);
      bodyTex.needsUpdate = true;

      headCtx.clearRect(0, 0, headCanvas.width, headCanvas.height);
      headCtx.drawImage(headImg, 0, 0, headCanvas.width, headCanvas.height);
      drawFaceExpressionOnCanvas(headCtx, headCanvas.width, headCanvas.height, {
        fb: spec.faceBox || { x: 0.35, y: 0.18, w: 0.24, h: 0.21 },
        mouthAnchor: spec.mouthAnchor,
        bangsImg,
        useBear,
        state,
        skinHex,
        mouthSkinHex: frontMouthSkinHex,
        hasPrebakedOpenMouth: Boolean(spec.hasPrebakedOpenMouth),
        genre: spec.genre || 'xianxia',
        hasBeard,
        isMonster,
        isAction: false,
      });
      headTex.needsUpdate = true;
      return;
    }

    // UNIFIED MODE (`action`, `back`, or legacy single-layer `front`)
    headGroup.visible = false;
    bodyCtx.clearRect(0, 0, bodyCanvas.width, bodyCanvas.height);

    const imgToDraw = activePose === 'back' ? backImg : activePose === 'action' ? actionImg : frontImg;
    if (!imgToDraw) {
      drawEmergencyFallback(bodyCtx, spec, state, globalFaceStyle);
      bodyTex.needsUpdate = true;
      return;
    }

    bodyCtx.drawImage(imgToDraw, 0, 0, bodyCanvas.width, bodyCanvas.height);

    // Draw Face Lip-Sync / Bear Expression on `front` & `action` poses
    if (activePose !== 'back') {
      const fb =
        activePose === 'action' && spec.actionFaceBox
          ? spec.actionFaceBox
          : spec.faceBox || { x: 0.35, y: 0.18, w: 0.24, h: 0.21 };
      const mouthAnchor =
        activePose === 'action' && spec.actionMouthAnchor ? spec.actionMouthAnchor : spec.mouthAnchor;
      const useBangs = activePose === 'action' ? actionBangsImg || bangsImg : bangsImg;
      const activeSkinHex =
        activePose === 'action' && spec.actionSkinColor ? spec.actionSkinColor : skinHex;
      const activeMouthSkinHex =
        activePose === 'action'
          ? (spec.actionMouthSkinColor || spec.actionSkinColor || frontMouthSkinHex)
          : frontMouthSkinHex;
      drawFaceExpressionOnCanvas(bodyCtx, bodyCanvas.width, bodyCanvas.height, {
        fb,
        mouthAnchor,
        bangsImg: useBangs,
        useBear,
        state,
        skinHex: activeSkinHex,
        mouthSkinHex: activeMouthSkinHex,
        hasPrebakedOpenMouth: Boolean(spec.hasPrebakedOpenMouth),
        genre: spec.genre || 'xianxia',
        hasBeard,
        isMonster,
        isAction: activePose === 'action',
      });
    }

    bodyTex.needsUpdate = true;
  }

  function applySharedUniforms(u, state, t, action) {
    u.uTime.value = t;
    u.uSpeakAmp.value = state.speakAmp ?? (state.mouthState > 0 ? 1.0 : 0.0);
    u.uWalkPhase.value = action === 'walk' || action === 'run_dash' ? t * 13.0 : 0.0;
    u.uWindAmp.value = action === 'cast' || action === 'slash' || action === 'breakthrough' ? 0.068 : 0.026;
    u.uRecoil.value = action === 'hit' ? -0.45 : action === 'run_dash' || action === 'slash' ? 0.28 : 0.0;
    u.uHoverY.value = 0.0; // Handled cleanly by motion_curves.js!
    u.uKneel.value = action === 'kneel' ? 1.0 : 0.0;
    u.uFacing.value = (state.facing || 1) < 0 ? -1.0 : 1.0;

    if (spec.role === 'system') {
      // Crisp "Only-MC-Sees-It" Neon-Cyan Hologram Fairy Projection (readable over both bright and dark skies!)
      u.uHologram.value = 1.0;
      u.uOpacity.value = 0.90 + Math.sin(t * 4.5) * 0.05;
      u.uRimColor.value.set('#22d3ee');
      u.uRimStrength.value = 0.92;
      u.uHitFlash.value = 0.0;
    } else if (action === 'hit') {
      u.uHologram.value = 0.0;
      const pVal = typeof state.p === 'number' ? state.p : 0;
      // Crisp brief 2-frame impact spikes (never locks entire sprite into solid white blob!)
      const burstPulse = pVal < 0.68 ? Math.max(0, Math.sin(t * 46)) * 0.28 : 0.0;
      const impactPeak = pVal < 0.06 ? 0.45 : Math.abs(pVal - 0.42) < 0.035 ? 0.48 : burstPulse;
      u.uHitFlash.value = impactPeak;
      u.uRimColor.value.set(pVal < 0.18 ? '#ffffff' : '#f97316');
      u.uRimStrength.value = pVal < 0.65 ? 0.72 : Math.max(0, 0.45 * (1 - pVal));
      if (state.defeatFade && pVal > 0.70) {
        u.uOpacity.value = Math.max(0.0, 1.0 - (pVal - 0.70) / 0.28);
      } else {
        u.uOpacity.value = 1.0;
      }
    } else if (action === 'cast' || action === 'breakthrough' || action === 'slash' || action === 'shoot') {
      u.uHologram.value = 0.0;
      u.uOpacity.value = 1.0;
      u.uHitFlash.value = 0.0;
      u.uRimColor.value.set(spec.role === 'antagonist' ? '#ef4444' : '#38bdf8');
      u.uRimStrength.value = 0.34;
    } else {
      u.uHologram.value = 0.0;
      u.uOpacity.value = 1.0;
      u.uHitFlash.value = 0.0;
      u.uRimStrength.value = 0.0;
    }

    if (state.ambientTint) {
      u.uAmbientTint.value.set(state.ambientTint);
    }
  }

  function update(state) {
    redrawSpriteCanvas(state);

    const t = state.t || 0;
    const action = state.action || 'idle';
    applySharedUniforms(bodyUniforms, state, t, action);
    applySharedUniforms(headUniforms, state, t, action);

    // Match vertex shader kneel compression (`mix(1.0, 0.64, 1.0) = 0.64`) so head stays locked at neck while torso drops cleanly!
    const facingSign = (state.facing || 1) < 0 ? -1 : 1;
    const kneelScaleY = 1.0 - 0.36 * (action === 'kneel' ? 1.0 : 0.0);
    const headBaseY = neckWorldY * kneelScaleY;
    headGroup.rotation.z = (state.headTilt || 0) * facingSign;
    headGroup.position.set(0, headBaseY + (state.headNodY || 0), 0.018);

    // Apply whole-body physics tilt & squash-stretch from motion_curves.js
    rootGroup.rotation.z = state.bodyTilt || 0;

    // Update Separate Articulated Weapon Prop Group (6-Barrel Gatling / Rifle / Sword / Spell Orb + Summon Materialize!)
    const isMonsterOrSys = spec.role === 'system' || action === 'claw' || state.backView;
    const pVal = typeof state.p === 'number' ? state.p : 0;
    const weaponType = state.weapon || '';
    const isSummonVisible = Boolean(state.weaponSummon && pVal >= 0.30);
    const showGatling = !isMonsterOrSys && weaponType === 'gatling' && (action === 'shoot' || Boolean(state.weaponSummon) || action === 'idle' || action === 'walk' || action === 'cross_arms');
    const showGun = !isMonsterOrSys && !showGatling && (action === 'shoot' || (weaponType === 'rifle' && (Boolean(state.weaponSummon) || action === 'idle')));
    const showSword = !isMonsterOrSys && (action === 'slash' || (weaponType === 'sword' && isSummonVisible)) && spec.genre !== 'zombie';
    const showOrb = !isMonsterOrSys && (action === 'cast' || action === 'beam' || action === 'breakthrough');

    const summonAlpha = state.weaponSummon ? Math.max(0, Math.min(1, (pVal - 0.30) / 0.32)) : 1.0;
    const summonScale = state.weaponSummon
      ? pVal < 0.30
        ? 0.001
        : pVal < 0.68
          ? 0.25 + Math.min(1, (pVal - 0.30) / 0.38) * 0.82
          : 1.0 + Math.sin((pVal - 0.68) * Math.PI) * 0.05
      : 1.0;

    weaponGroup.visible = (showGatling || showGun || showSword || showOrb) && (!state.weaponSummon || pVal >= 0.30);
    swordPropMesh.visible = showSword;
    gunPropMesh.visible = showGun;
    gatlingPropMesh.visible = showGatling;
    orbPropMesh.visible = showOrb;
    gatlingMat.opacity = summonAlpha;

    if (weaponGroup.visible) {
      weaponGroup.scale.set(facingSign * summonScale, summonScale, 1);
      if (showGatling) {
        const isFiring = action === 'shoot' && pVal >= 0.12 && pVal <= 0.92;
        const recoil = isFiring ? Math.max(0, Math.sin(t * 42)) * 0.095 : 0;
        const barrelSpinShimmer = isFiring ? Math.sin(t * 58) * 0.022 : Math.sin(t * 3.5) * 0.015;
        weaponGroup.position.set(
          facingSign * (0.24 - recoil) * hScale,
          (state.weaponSummon ? 1.32 : 1.18) * hScale + barrelSpinShimmer,
          0.14,
        );
        gatlingPropMesh.rotation.z = recoil * 0.28 + (action === 'cross_arms' ? 0.35 : -0.04);
      } else if (showSword) {
        // Real 140° anticipation -> slash follow-through swing arc!
        const swingP = Math.max(0, Math.min(1, (pVal - 0.12) / 0.42));
        const easeSwing = 1 - Math.pow(1 - swingP, 3);
        const angle = pVal < 0.12 ? 1.15 : 1.15 - easeSwing * 2.45;
        weaponGroup.position.set(facingSign * 0.44 * hScale, 1.32 * hScale, 0.08);
        swordPropMesh.rotation.z = angle;
      } else if (showGun) {
        // Rhythmic recoil kickback synchronized with firing bursts!
        const recoil = action === 'shoot' && pVal >= 0.14 && pVal <= 0.90 ? Math.max(0, Math.sin(t * 38)) * 0.11 : 0;
        weaponGroup.position.set(facingSign * (0.28 - recoil) * hScale, 1.30 * hScale, 0.12);
        gunPropMesh.rotation.z = recoil * 0.45;
      } else if (showOrb) {
        const pulse = 0.88 + Math.sin(t * 16) * 0.18;
        weaponGroup.position.set(facingSign * 0.56 * hScale, 1.52 * hScale + Math.sin(t * 7) * 0.06, 0.10);
        orbPropMesh.scale.set(pulse, pulse, 1);
        orbPropMesh.rotation.z = t * 4.5;
      }
    }

    // 3-Ghost Afterimage Trails driven by motion_curves.js afterimageAlpha!
    const ghostAlpha = state.afterimageAlpha || 0;
    const showGhosts = ghostAlpha > 0.04 && rootGroup.visible;
    for (let i = 0; i < ghosts.length; i++) {
      ghosts[i].visible = showGhosts;
      if (showGhosts) {
        const dir = (state.facing || 1) >= 0 ? -1 : 1;
        const trailStep = action === 'hit' ? -dir : dir;
        ghosts[i].position.set(
          rootGroup.position.x + trailStep * (0.24 + i * 0.24),
          rootGroup.position.y + (action === 'hit' ? i * 0.06 : 0),
          rootGroup.position.z - 0.05 * (i + 1),
        );
        ghosts[i].rotation.z = rootGroup.rotation.z * (1 - i * 0.15);
        ghosts[i].scale.set(rootGroup.scale.x * bodyUniforms.uFacing.value, rootGroup.scale.y, 1);
        ghosts[i].material.opacity = Math.max(0, ghostAlpha * (0.36 - i * 0.1));
      }
    }
  }

  function setTransform(x, y, z, scaleX = 1, scaleY = scaleX) {
    rootGroup.position.set(x, y, z);
    rootGroup.scale.set(scaleX, scaleY, 1);
    // Keep contact shadow anchored firmly on ground plane (shrinks softly as actor flies higher during knockback!)
    const airborneFade = Math.max(0.35, 1.0 - Math.max(0, y) * 0.48);
    shadow.position.set(x, 0.012, z);
    shadow.scale.set(scaleX * airborneFade, scaleX * airborneFade, 1);
  }

  function setVisible(v) {
    rootGroup.visible = v;
    shadow.visible = v && spec.role !== 'system';
    if (!v) {
      for (const g of ghosts) g.visible = false;
    }
  }

  return {
    mesh: rootGroup,
    shadow,
    ready,
    update,
    setTransform,
    setVisible,
    getPortraitCanvas: () => frontImg || bodyCanvas,
    getFaceBox: () => spec.faceBox || { x: 0.32, y: 0.12, w: 0.36, h: 0.30 },
    isBitmapReady: () => Boolean(frontImg),
    hasArticulatedNeck: () => Boolean(headImg && bodyImg),
    hasMultiPose: () => ({
      front: Boolean(frontImg),
      headBodySplit: Boolean(headImg && bodyImg),
      action: Boolean(actionImg),
      actionFaceTracked: Boolean(spec.actionFaceBox),
      back: Boolean(backImg),
      bangs: Boolean(bangsImg),
    }),
  };
}
