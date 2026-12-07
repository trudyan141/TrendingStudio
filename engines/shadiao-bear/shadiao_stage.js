import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { applyCamera25D } from './camera_25d.js';
import { evaluateActorMotion } from './motion_curves.js';
import { createPaperDollRig } from './paper_doll_rig.js';
import { createCombatVfxController } from './vfx_combat.js';
import { drawShadiaoHud, drawShadiaoSubtitles, drawSpectatorCrowd } from './shadiao_hud.js';

/**
 * Shadiao Studio v2.1 — 4-Layer 2.5D Parallax Cinema Stage (`engines/shadiao-bear/shadiao_stage.js`)
 *  - REAL 30fps `audioEnvelope[]` RMS Lip-Sync (4 distinct visemes, strict narrator suppression!)
 *  - Articulated Neck-Pivot Head + 4-Phase Physics (`motion_curves.js`, 2B `anime_cinematic` default!)
 *  - REAL Japanese Anime CC0 Combat VFX (`SwordLine01`, `MagicCircle1/4`, `AuroraRing_R`, `Burst_1..3`,
 *    `Sonic_wave_ring005`, `IntensiveLine`, `Smoke_Lighting`, `Dramatic Combat Dimmer`, `Effekseer`, `three.quarks`)
 *  - Smart Foreground Framing (`fgMesh` auto-hides during close-ups/duels so pillars never block faces!)
 *  - 0-Token Auto Sub-Cut + Continuous Cinematic Drift (`camera_25d.js`)
 */

function hasOpaqueCenterOcclusion(tex) {
  try {
    const img = tex?.image;
    if (!img || !img.width || !img.height) return false;
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 36;
    const ctx = c.getContext('2d');
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, 64, 36);
    const data = ctx.getImageData(20, 8, 24, 20).data; // Central ~35% stage window
    let opaque = 0;
    const total = 24 * 20;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 40) opaque++;
    }
    return opaque / total > 0.08;
  } catch {
    return false;
  }
}

function loadTextureAsync(loader, url) {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        resolve(tex);
      },
      undefined,
      () => resolve(null),
    );
  });
}

function buildEmergencyFallbackBackdrop(bgSpec) {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 900;
  const ctx = c.getContext('2d');
  const pal = bgSpec?.palette || { skyTop: '#64748b', skyBottom: '#e2e8f0', ground: '#78350f' };
  const sky = ctx.createLinearGradient(0, 0, 0, 620);
  sky.addColorStop(0, pal.skyTop);
  sky.addColorStop(1, pal.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1600, 900);
  ctx.fillStyle = pal.ground;
  ctx.fillRect(0, 620, 1600, 280);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createShadiaoStageEngine({ glCanvas, hudCanvas, timeline }) {
  const shadiao = timeline.shadiao || {};
  const aspectRatio = shadiao.aspectRatio || '16:9';
  const motionStyle = shadiao.motionStyle || 'anime_cinematic';
  const fullW = timeline.width || (aspectRatio === '16:9' ? 1920 : 1080);
  const fullH = timeline.height || (aspectRatio === '16:9' ? 1080 : 1920);

  const stageRect =
    aspectRatio === '9:16-letterbox'
      ? { x: 0, y: Math.round((fullH - Math.round((fullW * 9) / 16)) / 2), w: fullW, h: Math.round((fullW * 9) / 16) }
      : { x: 0, y: 0, w: fullW, h: fullH };

  glCanvas.width = stageRect.w;
  glCanvas.height = stageRect.h;
  hudCanvas.width = fullW;
  hudCanvas.height = fullH;

  const hudCtx = hudCanvas.getContext('2d');

  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: true,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: true,
  });
  renderer.setSize(stageRect.w, stageRect.h, false);
  renderer.setClearColor('#020617', 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.02;

  const scene = new THREE.Scene();
  const stageAspect = stageRect.w / stageRect.h;
  const isWide = stageAspect > 1.2;
  const camera = new THREE.PerspectiveCamera(40, stageAspect, 0.1, 100);
  camera.position.set(0, 1.68, isWide ? 6.35 : 8.7);
  camera.lookAt(0, 1.56, 0);

  const composer = new EffectComposer(renderer);
  composer.setSize(stageRect.w, stageRect.h);
  const renderPass = new RenderPass(scene, camera);
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(stageRect.w, stageRect.h),
    0.22,
    0.25,
    1.38, // strictly HDR-only threshold (zero daytime cloud/VFX washout!)
  );
  const outputPass = new OutputPass();
  composer.addPass(renderPass);
  composer.addPass(bloomPass);
  composer.addPass(outputPass);

  // =========================================================================
  // 4-LAYER 2.5D PARALLAX STAGE MESHES
  // =========================================================================
  const texLoader = new THREE.TextureLoader();
  const bgLayerMap = new Map();
  const bgSpecs = shadiao.backgrounds || {};

  const bgPlaneW = isWide ? 25.0 : 18.0;
  const bgPlaneH = isWide ? bgPlaneW * (9 / 16) : bgPlaneW * 1.45;
  const bgMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const bgMesh = new THREE.Mesh(new THREE.PlaneGeometry(bgPlaneW, bgPlaneH), bgMat);
  bgMesh.position.set(0, isWide ? 2.55 : 3.4, -4.6);
  bgMesh.renderOrder = 0;
  scene.add(bgMesh);

  const midPropMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    depthWrite: false,
  });
  const midPropMesh = new THREE.Mesh(new THREE.PlaneGeometry(2.15, 1.58), midPropMat);
  midPropMesh.position.set(isWide ? 0.05 : 0.0, 0.72, 0.34);
  midPropMesh.visible = false;
  midPropMesh.renderOrder = 14;
  scene.add(midPropMesh);

  // 2.5D Midground Crowd / Zombie Horde Layer (z = -1.35 behind hero duelists, ahead of bgMesh)
  const hordeCanvas = document.createElement('canvas');
  hordeCanvas.width = 1024;
  hordeCanvas.height = 512;
  const hordeCtx = hordeCanvas.getContext('2d');
  const hordeTex = new THREE.CanvasTexture(hordeCanvas);
  hordeTex.colorSpace = THREE.SRGBColorSpace;
  const hordeMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(isWide ? 10.6 : 6.6, isWide ? 4.4 : 3.6),
    new THREE.MeshBasicMaterial({ map: hordeTex, transparent: true, depthWrite: false }),
  );
  hordeMesh.position.set(0, isWide ? 1.72 : 1.85, -2.15);
  hordeMesh.visible = false;
  hordeMesh.renderOrder = 3;
  scene.add(hordeMesh);

  const fgPlaneW = isWide ? 8.3 : 6.4;
  const fgPlaneH = fgPlaneW * (9 / 16);
  const fgMat = new THREE.MeshBasicMaterial({
    color: '#ffffff',
    transparent: true,
    depthWrite: false,
  });
  const fgMesh = new THREE.Mesh(new THREE.PlaneGeometry(fgPlaneW, fgPlaneH), fgMat);
  fgMesh.position.set(0, 1.72, 1.65);
  fgMesh.visible = false;
  fgMesh.renderOrder = 20;
  scene.add(fgMesh);

  // Instantiate Articulated Multi-Pose Rigs for all characters
  const rigs = new Map();
  const charSpecs = shadiao.characters || {};
  const globalFaceStyle = shadiao.faceStyle || 'full_chibi';
  for (const [charId, charSpec] of Object.entries(charSpecs)) {
    const rig = createPaperDollRig(scene, charSpec, globalFaceStyle);
    rig.setVisible(false);
    rigs.set(charId, rig);
  }

  // Instantiate REAL Japanese Anime CC0 Combat VFX Controller
  const vfxCtrl = createCombatVfxController(scene, renderer, shadiao.genre || 'xianxia');

  const ready = (async () => {
    const bgLoads = Object.entries(bgSpecs).map(async ([bgId, spec]) => {
      const [bgTex, fgTex, propTex] = await Promise.all([
        loadTextureAsync(texLoader, spec.imageUrl),
        loadTextureAsync(texLoader, spec.foregroundImageUrl),
        loadTextureAsync(texLoader, spec.midPropImageUrl),
      ]);
      const safeFgTex = fgTex && !hasOpaqueCenterOcclusion(fgTex) ? fgTex : null;
      bgLayerMap.set(bgId, {
        bgTex: bgTex || buildEmergencyFallbackBackdrop(spec),
        fgTex: safeFgTex,
        propTex,
        ambientTint:
          spec.ambientTint ||
          (/pavilion|dinh|truc|bamboo/i.test(`${bgId} ${spec.description}`) ? '#fef9ee' : '#f4f8ff'),
        hasRealBg: Boolean(bgTex),
      });
    });

    const dynUrls = [];
    for (const sc of timeline.scenes || []) {
      const sh = sc.shadiaoShot;
      if (!sh) continue;
      if (Array.isArray(sh.customVfxTextures)) {
        for (const tx of sh.customVfxTextures) {
          if (tx?.url) dynUrls.push(tx.url);
        }
      }
      if (sh.emotePropUrl) dynUrls.push(sh.emotePropUrl);
    }

    await Promise.all([
      ...bgLoads,
      ...Array.from(rigs.values()).map((r) => r.ready),
      vfxCtrl.ready,
      vfxCtrl.preloadDynamicUrls ? vfxCtrl.preloadDynamicUrls(dynUrls) : Promise.resolve(),
    ]);
  })();

  const audioEnvelope = Array.isArray(timeline.audioEnvelope) ? timeline.audioEnvelope : null;
  const audioEnvelopeFps = Number(timeline.audioEnvelopeFps || 30);

  function findActiveScene(t) {
    for (const s of timeline.scenes) {
      if (t >= s.startSec && t < s.endSec) return s;
    }
    return timeline.scenes[timeline.scenes.length - 1];
  }

  function findActiveSubtitle(t) {
    for (const ch of timeline.subtitleChunks || []) {
      if (t >= ch.start && t <= ch.end) return ch.text;
    }
    return '';
  }

  function isSpeakingWord(t, sceneObj) {
    for (const w of sceneObj.words || []) {
      if (t >= w.start && t <= w.end) return true;
    }
    return false;
  }

  /**
   * Samples REAL 30fps RMS audio amplitude (0..1) from voiceover.mp3 for true syllable-accurate Lip-Sync!
   */
  function sampleSpeechAmplitude(t, activeScene) {
    if (audioEnvelope && audioEnvelope.length > 0) {
      const idx = Math.max(0, Math.min(audioEnvelope.length - 1, Math.floor(t * audioEnvelopeFps)));
      return Number(audioEnvelope[idx] || 0);
    }
    if (!isSpeakingWord(t, activeScene)) return 0;
    // Fallback deterministic syllable wave if audioEnvelope was absent on an older timeline.json
    return 0.35 + Math.abs(Math.sin(t * 17.5)) * 0.55;
  }

  function amplitudeToMouthViseme(amp) {
    if (amp < 0.08) return 0;
    if (amp < 0.34) return 1;
    if (amp < 0.68) return 2;
    return 3;
  }

  function renderAtTime(t) {
    const activeScene = findActiveScene(t);
    const dur = Math.max(0.05, activeScene.endSec - activeScene.startSec);
    const rawP = Math.max(0, Math.min(1, (t - activeScene.startSec) / dur));
    const shot = activeScene.shadiaoShot || {
      bgId: Object.keys(bgSpecs)[0] || 'arena',
      camera: 'medium_two_shot',
      crowd: 'none',
      vfx: [],
      hud: [],
      actors: [],
    };

    // Hit-stop freeze window (3 frames at impact!)
    let p = rawP;
    const hitStop = shot.hitStopAtRatio;
    if (typeof hitStop === 'number' && rawP > hitStop && rawP < hitStop + 0.045) {
      p = hitStop;
    }

    // 1) Swap 4-Layer Scene Bundle (smart fgMesh hiding during close-ups & heavy duels!)
    const layers = bgLayerMap.get(shot.bgId) || bgLayerMap.values().next().value;
    if (layers) {
      if (bgMat.map !== layers.bgTex) {
        bgMat.map = layers.bgTex;
        bgMat.needsUpdate = true;
      }
      const allowFg =
        shot.camera === 'establishing_wide' ||
        shot.camera === 'medium_two_shot' ||
        shot.camera === 'ots_back' ||
        shot.camera === 'whip_pan' ||
        shot.camera === 'dolly_push';
      if (layers.fgTex && allowFg && !shot.isCombat) {
        fgMat.map = layers.fgTex;
        fgMat.needsUpdate = true;
        fgMesh.visible = true;
      } else {
        fgMesh.visible = false;
      }
      if (layers.propTex && !shot.isCombat) {
        midPropMat.map = layers.propTex;
        midPropMat.needsUpdate = true;
        midPropMesh.visible = true;
      } else {
        midPropMesh.visible = false;
      }
    }

    // 2) Update all active Articulated Characters with 4-Phase Physics + REAL Audio-Envelope Lip-Sync!
    for (const rig of rigs.values()) rig.setVisible(false);

    const speechAmp = sampleSpeechAmplitude(t, activeScene);
    const speechViseme = amplitudeToMouthViseme(speechAmp);
    const blink = (t * 0.72) % 3.6 > 3.47;

    let speakerX = 0;
    let speakerY = 1.65;
    let attackerX = 0;
    let targetX = 0;
    let hasAttacker = false;
    let hasTarget = false;
    let minX = 99;
    let maxX = -99;
    let hasSystemActor = false;
    let summonWorldX = null;
    let summonWorldY = 1.32;
    let atkWeapon = '';
    const dustEvents = [];
    const activeActors = shot.actors || [];

    // Strict narrator lip-sync suppression: ONLY actual speaking character moves mouth!
    const spokenActorId = activeScene.dialogueActor || (activeScene.speaker !== 'narrator' ? activeScene.speaker : null);
    let systemCompanionMode = false;
    for (const a of activeActors) {
      if ((charSpecs[a.id]?.role || '') === 'system') systemCompanionMode = true;
    }
    let sysCount = 0;
    let sysSumX = 0;

    for (const a of activeActors) {
      const rig = rigs.get(a.id);
      if (!rig) continue;
      rig.setVisible(true);

      const xScale = isWide ? 1.06 : 0.72;
      const startX = (a.x || 0) * xScale;
      const endX = (typeof a.toX === 'number' ? a.toX : a.x || 0) * xScale;
      const startY = a.y || 0;
      const endY = typeof a.toY === 'number' ? a.toY : startY;
      const startZ = a.z || 0;
      const endZ = typeof a.toZ === 'number' ? a.toZ : startZ;

      const isThisSpeaker = Boolean(spokenActorId && spokenActorId === a.id);
      const actorSpeakAmp = isThisSpeaker ? speechAmp : 0;
      const actorViseme = isThisSpeaker ? speechViseme : 0;
      const charSpec = charSpecs[a.id] || {};
      if (charSpec.role === 'system') hasSystemActor = true;

      const m = evaluateActorMotion({
        action: a.action || 'idle',
        p,
        t,
        startX,
        endX,
        startY,
        endY,
        startZ,
        endZ,
        facing: a.facing ?? 1,
        speakAmp: actorSpeakAmp,
        motionStyle,
        role: charSpec.role || 'mc',
        emotion: a.emotion || 'deadpan',
      });

      minX = Math.min(minX, m.x);
      maxX = Math.max(maxX, m.x);
      if (systemCompanionMode) {
        sysSumX += m.x;
        sysCount += 1;
      }

      if (a.weaponSummon) {
        summonWorldX = m.x + (a.facing ?? 1) * 0.92;
        summonWorldY = m.y + 1.04;
      }

      if (isThisSpeaker && !systemCompanionMode) {
        speakerX = m.x;
        speakerY = m.y + 1.65;
      } else if (!spokenActorId && a === activeActors[0]) {
        // Narrator scene: still focus camera gracefully on primary actor without moving their mouth!
        speakerX = m.x;
        speakerY = m.y + 1.65;
      }

      if (a.action === 'slash' || a.action === 'cast' || a.action === 'beam' || a.action === 'shoot' || a.action === 'claw') {
        attackerX = m.x;
        hasAttacker = true;
        atkWeapon = a.weapon || '';
      } else if (a.action === 'hit') {
        targetX = m.x;
        hasTarget = true;
      }

      if (m.dustActive && m.dustIntensity > 0.05) {
        dustEvents.push({ x: m.dustX, intensity: m.dustIntensity });
      }

      const baseScale = a.scale || 1.0;
      rig.setTransform(m.x, m.y, m.z, baseScale * m.scaleX, baseScale * m.scaleY);
      rig.update({
        t,
        p,
        facing: a.facing ?? 1,
        emotion: a.emotion || 'deadpan',
        facePreset: a.facePreset || '',
        bearFlip: Boolean(a.bearFlip),
        action: a.action || 'idle',
        backView: Boolean(a.backView),
        weapon: a.weapon || '',
        weaponSummon: Boolean(a.weaponSummon),
        defeatFade: Boolean(a.defeatFade),
        mouthState: actorViseme,
        isSpeaking: isThisSpeaker,
        speakAmp: actorSpeakAmp,
        bodyTilt: m.bodyTilt,
        headTilt: m.headTilt,
        headNodY: m.headNodY,
        afterimageAlpha: m.afterimageAlpha,
        blink,
        variant: activeScene.id || 0,
        ambientTint: layers?.ambientTint || '#ffffff',
      });
    }

    if (systemCompanionMode && sysCount > 0) {
      speakerX = sysSumX / sysCount;
      speakerY = 1.62;
    }

    if (minX > maxX) {
      minX = -1;
      maxX = 1;
    }

    // 3) Dedicated 2.5D Cinema Camera Controller (with Continuous Drift + Auto Sub-Cut!)
    const camResult = applyCamera25D({
      camera,
      camMode: shot.camera || 'medium_two_shot',
      p,
      t,
      sceneDurSec: dur,
      stageAspect,
      speakerX,
      speakerY,
      actorBounds: { minX, maxX, count: activeActors.length, hasSystem: hasSystemActor },
      shakeStrength: shot.shakeStrength || 0,
      hitStopAtRatio: shot.hitStopAtRatio,
      isOutro: Boolean(shot.isOutroCta),
    });

    // 4) Update 2.5D Distant Zombie Horde Layer ONLY on outdoor panic scenes (NEVER draw gossip audience heads in zombie!)
    const activeBgSpec = bgSpecs[shot.bgId] || {};
    const isIndoorBg = /indoor|room|bunker|pavilion|hall|office|shelter|hầm|phòng|điện|lầu|trà/i.test(
      `${shot.bgId || ''} ${activeBgSpec.description || ''}`,
    );
    const activeCrowd = isIndoorBg || (shadiao.genre === 'zombie' && shot.crowd === 'gossip') ? 'none' : shot.crowd;
    if (shadiao.genre === 'zombie' && activeCrowd === 'panic') {
      hordeMesh.visible = true;
      hordeCtx.clearRect(0, 0, hordeCanvas.width, hordeCanvas.height);
      const isPanicHorde = true;
      const hasExplosion = Array.isArray(shot.vfx) && shot.vfx.includes('explosion');
      const blastP = hasExplosion && p > 0.42 ? Math.min(1, (p - 0.42) / 0.52) : 0;
      const hordeAlpha = Math.max(0, 1 - blastP * 1.15);
      if (hordeAlpha > 0.03) {
        hordeCtx.save();
        hordeCtx.globalAlpha = hordeAlpha;
        const specs = [
          { x: 0.14, s: 0.62 }, { x: 0.27, s: 0.68 }, { x: 0.42, s: 0.58 }, { x: 0.58, s: 0.66 },
          { x: 0.73, s: 0.70 }, { x: 0.86, s: 0.64 },
        ];
        specs.forEach((sp, idx) => {
          const scatterX = blastP * (sp.x >= 0.5 ? 1 : -1) * (130 + idx * 24);
          const scatterY = -blastP * (95 + (idx % 3) * 45);
          const cx = sp.x * hordeCanvas.width + Math.sin(t * 5.2 + idx * 1.7) * 5 + scatterX;
          const cy = hordeCanvas.height * 0.78 - Math.abs(Math.sin(t * 4.8 + idx)) * 6 + scatterY;
          const figH = 150 * sp.s;
          const tilt = (idx % 2 === 0 ? -0.14 : 0.11) + blastP * (idx % 2 === 0 ? -0.9 : 0.9);
          hordeCtx.save();
          hordeCtx.translate(cx, cy);
          hordeCtx.rotate(tilt);

          // Atmospheric anime silhouette gradient (blends into dusk/storm horizon, NO thick neon outline!)
          const bodyG = hordeCtx.createLinearGradient(0, -figH, 0, 0);
          if (isPanicHorde) {
            bodyG.addColorStop(0, 'rgba(26, 38, 30, 0.90)');
            bodyG.addColorStop(1, 'rgba(12, 18, 22, 0.55)');
          } else {
            bodyG.addColorStop(0, 'rgba(30, 41, 59, 0.86)');
            bodyG.addColorStop(1, 'rgba(15, 23, 42, 0.48)');
          }
          hordeCtx.fillStyle = bodyG;

          // Tapered anime torso + hunched shoulders + tattered hem
          const sw = figH * 0.20;
          hordeCtx.beginPath();
          hordeCtx.moveTo(-sw * 1.15, -figH * 0.54);
          hordeCtx.quadraticCurveTo(0, -figH * 0.66, sw * 1.15, -figH * 0.54);
          hordeCtx.lineTo(sw * 0.92, -figH * 0.12);
          hordeCtx.lineTo(sw * 0.52, 0);
          hordeCtx.lineTo(sw * 0.12, -figH * 0.22);
          hordeCtx.lineTo(-sw * 0.12, -figH * 0.22);
          hordeCtx.lineTo(-sw * 0.52, 0);
          hordeCtx.lineTo(-sw * 0.92, -figH * 0.12);
          hordeCtx.closePath();
          hordeCtx.fill();

          // Silhouette arms (outstretched crooked zombie reach vs tactical rifle guard)
          if (isPanicHorde) {
            hordeCtx.beginPath();
            hordeCtx.moveTo(-sw * 0.9, -figH * 0.52);
            hordeCtx.lineTo(-figH * 0.42, -figH * 0.64);
            hordeCtx.lineTo(-figH * 0.44, -figH * 0.56);
            hordeCtx.lineTo(-sw * 0.8, -figH * 0.40);
            hordeCtx.closePath();
            hordeCtx.fill();
          }

          // Head + ragged hair/helmet silhouette
          const headR = figH * 0.155;
          hordeCtx.beginPath();
          hordeCtx.arc(0, -figH * 0.77, headR, 0, Math.PI * 2);
          hordeCtx.fill();

          if (isPanicHorde) {
            // Spiky ragged hair tuft + subtle eerie pinpoint eyes
            hordeCtx.beginPath();
            hordeCtx.moveTo(-headR * 0.8, -figH * 0.86);
            hordeCtx.lineTo(-headR * 0.3, -figH * 0.99);
            hordeCtx.lineTo(headR * 0.1, -figH * 0.91);
            hordeCtx.lineTo(headR * 0.55, -figH * 0.98);
            hordeCtx.lineTo(headR * 0.8, -figH * 0.84);
            hordeCtx.closePath();
            hordeCtx.fill();

            hordeCtx.fillStyle = idx % 2 === 0 ? 'rgba(163, 230, 53, 0.88)' : 'rgba(232, 121, 249, 0.88)';
            hordeCtx.beginPath();
            hordeCtx.arc(-headR * 0.32, -figH * 0.78, 3.0, 0, Math.PI * 2);
            hordeCtx.arc(headR * 0.28, -figH * 0.78, 3.0, 0, Math.PI * 2);
            hordeCtx.fill();
          } else {
            // Tactical helmet cap + shoulder rifle silhouette for shelter squadmates
            hordeCtx.beginPath();
            hordeCtx.arc(0, -figH * 0.81, headR * 1.12, Math.PI, 0);
            hordeCtx.fill();
          }
          hordeCtx.restore();
        });
        hordeCtx.restore();
      }
      hordeTex.needsUpdate = true;
    } else {
      hordeMesh.visible = false;
    }

    // 5) Update 3D VFX with exact Attacker -> Target trajectory & Ground Dust Puffs!
    const sceneLocalT = Math.max(0, t - activeScene.startSec);
    vfxCtrl.update3D(shot.vfx, t, p, speakerX, activeScene.id || 0, sceneLocalT, {
      attackerX: hasAttacker ? attackerX : speakerX,
      targetX: hasTarget ? targetX : hasAttacker ? -attackerX : -speakerX,
      dustEvents,
    });

    // 5) Render via Selective HDR Bloom EffectComposer + Effekseer WebGL overlay
    renderer.setViewport(0, 0, stageRect.w, stageRect.h);
    renderer.setScissorTest(false);
    composer.render();
    vfxCtrl.renderEffekseer(camera);

    // Compute screen-space actor bounds BEFORE HUD & 2D VFX so System Hologram / VFX align cleanly!
    const visibleActorBounds = [];
    const actorHeads = [];
    const projVec = new THREE.Vector3();
    const projHead = new THREE.Vector3();
    const projAtk = new THREE.Vector3(hasAttacker ? attackerX : speakerX, 1.55, 0.25).project(camera);
    const projTgt = new THREE.Vector3(hasTarget ? targetX : hasAttacker ? -attackerX : -speakerX, 1.55, 0.25).project(camera);
    const projSummon =
      summonWorldX !== null ? new THREE.Vector3(summonWorldX, summonWorldY, 0.25).project(camera) : null;
    for (const a of activeActors) {
      const rig = rigs.get(a.id);
      if (!rig || !rig.mesh.visible) continue;
      const charScaleY = Math.max(0.5, Number(rig.mesh.scale?.y || a.scale || 1));
      projVec.copy(rig.mesh.position).add(new THREE.Vector3(0, 1.55 * charScaleY, 0)).project(camera);
      projHead.copy(rig.mesh.position).add(new THREE.Vector3(0, 2.75 * charScaleY, 0)).project(camera);
      const spec = charSpecs[a.id] || {};
      const ndcX = Number(projVec.x.toFixed(3));
      const headNdcY = Number(projHead.y.toFixed(3));
      visibleActorBounds.push({
        id: a.id,
        y: Number(rig.mesh.position.y.toFixed(3)),
        ndcX,
        ndcY: Number(projVec.y.toFixed(3)),
        headNdcY,
        faceBoxY: typeof spec.faceBox?.y === 'number' ? Number(spec.faceBox.y.toFixed(3)) : null,
        actionFaceBoxY: typeof spec.actionFaceBox?.y === 'number' ? Number(spec.actionFaceBox.y.toFixed(3)) : null,
        bitmapReady: rig.isBitmapReady(),
        articulatedNeck: rig.hasArticulatedNeck(),
        poses: rig.hasMultiPose(),
      });
      actorHeads.push({
        id: a.id,
        emotion: a.emotion || 'deadpan',
        isSpeaking: Boolean(spokenActorId && a.id === spokenActorId),
        facing: a.facing ?? 1,
        ndcX,
        headNdcY,
      });
    }
    const screenCombatCtx = {
      attackerNdcX: projAtk.x,
      attackerNdcY: projAtk.y,
      targetNdcX: projTgt.x,
      targetNdcY: projTgt.y,
      attackerWeapon: atkWeapon,
      summonNdcX: projSummon ? projSummon.x : undefined,
      summonNdcY: projSummon ? projSummon.y : undefined,
      actorHeads,
    };

    // 6) Composite 2D Anime Overlays, Spectator Crowd, Calligraphy HUD, PiP Medallion & Clean Subtitles!
    hudCtx.clearRect(0, 0, fullW, fullH);
    if (aspectRatio === '9:16-letterbox') {
      hudCtx.fillStyle = '#020617';
      hudCtx.fillRect(0, 0, fullW, stageRect.y);
      hudCtx.fillRect(0, stageRect.y + stageRect.h, fullW, fullH - (stageRect.y + stageRect.h));
      hudCtx.fillStyle = 'rgba(234, 179, 8, 0.55)';
      hudCtx.fillRect(0, stageRect.y - 2, fullW, 2);
      hudCtx.fillRect(0, stageRect.y + stageRect.h, fullW, 2);
    }

    vfxCtrl.draw2DOverlays(hudCtx, stageRect, shot.vfx, shot, t, p, screenCombatCtx);
    drawSpectatorCrowd(hudCtx, stageRect, activeCrowd, t, shadiao.genre || 'xianxia');
    const hudMeta = drawShadiaoHud(hudCtx, stageRect, shot.hud, t, p, rigs, visibleActorBounds, shadiao.genre || 'xianxia');
    drawShadiaoSubtitles(
      hudCtx,
      fullW,
      fullH,
      stageRect,
      aspectRatio,
      findActiveSubtitle(t),
      timeline.title,
      Boolean(activeCrowd && activeCrowd !== 'none'),
    );

    return {
      sceneId: activeScene.id,
      camera: camResult.effectiveMode || shot.camera,
      actors: visibleActorBounds,
      hudOverlapHead: Boolean(hudMeta?.hudOverlapHead),
    };
  }

  function getDiagnostics() {
    const vfxDiag = vfxCtrl.getDiagnostics();
    const charsBitmap = Array.from(rigs.values()).filter((r) => r.isBitmapReady()).length;
    const charsNeck = Array.from(rigs.values()).filter((r) => r.hasArticulatedNeck()).length;
    const bgsReal = Array.from(bgLayerMap.values()).filter((b) => b.hasRealBg).length;
    const fgReal = Array.from(bgLayerMap.values()).filter((b) => Boolean(b.fgTex)).length;
    const propReal = Array.from(bgLayerMap.values()).filter((b) => Boolean(b.propTex)).length;
    return {
      version: '2.3-sakuga-vfx',
      motionStyle,
      audioEnvelopeReady: Boolean(audioEnvelope && audioEnvelope.length > 0),
      unrealBloomPass: true,
      camera25D: true,
      zDepthLayers: 4,
      quarksParticleSystems: vfxDiag.quarksSystems,
      effekseerLoadedEffects: vfxDiag.effekseerLoaded,
      effekseerActive: vfxDiag.effekseerActive,
      sakugaFlipbooksLoaded: vfxDiag.sakugaFlipbooksLoaded,
      cc0AnimeTexturesLoaded: vfxDiag.cc0AnimeTexturesLoaded,
      dramaticCombatDimmer: vfxDiag.dramaticCombatDimmer,
      realCharacterBitmaps: `${charsBitmap}/${rigs.size}`,
      articulatedNeckRigs: `${charsNeck}/${rigs.size}`,
      realBackgrounds: `${bgsReal}/${bgLayerMap.size}`,
      foregroundParallaxOverlays: fgReal,
      midLayerProps: propReal,
    };
  }

  return { renderAtTime, ready, getDiagnostics, fullW, fullH, stageRect };
}
