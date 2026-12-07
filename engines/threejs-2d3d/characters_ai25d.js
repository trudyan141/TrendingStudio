/**
 * AI 2.5D Illustrated Paper-Cut Standee Character Rig (`engines/threejs-2d3d/characters_ai25d.js`)
 *
 * Renders AI-painted transparent 2D characters (with crisp white paper-cut sticker outline)
 * inside 3D Three.js cinema worlds with:
 *   - Real-time animated squash-and-stretch walk/talk bounce + subtle rhythmic lean
 *   - Dynamic lip-sync mouth indicator & emotion tint / reaction shake
 *   - 3D Emote pop-up badges (`exclaim`, `question`, `sweat`, `bulb`, `anger`, `heart`)
 *   - Thick 2.5D paper-cardboard backing + soft ground contact shadow + real 3D sun shadows
 *   - Zero-failure fallback to Vector 2D Pro (`createCharacterRig`) if sprite PNG isn't painted yet!
 */
import * as THREE from '/three/three.module.js';
import { createCharacterRig, drawEmoteBadge } from '/characters.js';

async function loadHtmlImage(url, retries = 3) {
  let lastErr = null;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.crossOrigin = 'anonymous';
        el.onload = () => resolve(el);
        el.onerror = (err) => reject(err);
        const sep = url.includes('?') ? '&' : '?';
        el.src = attempt === 0 ? url : `${url}${sep}_r=${attempt}`;
      });
      return img;
    } catch (err) {
      lastErr = err;
      if (attempt + 1 < retries) {
        await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
      }
    }
  }
  throw lastErr || new Error(`Failed to load sprite: ${url}`);
}

/**
 * Attempts to build an AI 2.5D Paper-Cut Standee Rig from `spec.spriteUrl`.
 * Automatically falls back to `createCharacterRig` (Vector 2D Pro + species!) if unavailable.
 */
export async function createSmartCharacterRig(scene, spec = {}) {
  const wantsAi = spec.characterStyle !== 'vector_pro' && Boolean(spec.spriteUrl);
  if (!wantsAi) {
    return createCharacterRig(scene, spec);
  }

  let img = null;
  try {
    img = await loadHtmlImage(spec.spriteUrl);
  } catch {
    return createCharacterRig(scene, spec);
  }

  // Load optional `.rig.json` extracted at 0-token by `sprite_processor.py paper-cut --rig-meta`
  let rigMeta = null;
  const rigUrl = spec.rigMetaUrl || (spec.spriteUrl ? spec.spriteUrl.replace(/\.png(\?.*)?$/i, '.rig.json') : null);
  if (rigUrl) {
    try {
      const r = await fetch(rigUrl);
      if (r.ok) rigMeta = await r.json();
    } catch {
      rigMeta = null;
    }
  }

  const W = 512;
  const H = 640;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;

  const bodyType = spec.bodyType || 'normal';
  const species = spec.species || 'human';
  const isQuadruped = ['cow', 'horse', 'dog', 'cat', 'rat', 'bird', 'animal'].includes(species);
  const baseHeight =
    species === 'ogre' || species === 'dragon'
      ? 2.52
      : species === 'cow' || species === 'horse'
        ? 1.62
        : species === 'cat' || species === 'rat' || species === 'dog' || species === 'bird'
          ? 1.38
          : bodyType === 'tall'
            ? 2.15
            : bodyType === 'short'
              ? 1.65
              : 1.94;
  const aspect = img.naturalHeight > 0 ? img.naturalWidth / img.naturalHeight : 0.78;
  const planeH = baseHeight * 1.16; // headroom for emote badge & bounce
  const planeW = Math.max(1.35, Math.min(2.5, planeH * (W / H)));

  const group = new THREE.Group();
  group.name = `ai25d_${spec.name || 'actor'}`;

  const planeGeo = new THREE.PlaneGeometry(planeW, planeH);
  planeGeo.translate(0, planeH / 2, 0);

  const frontMat = new THREE.MeshStandardMaterial({
    map: tex,
    emissive: '#ffffff',
    emissiveMap: tex,
    emissiveIntensity: 0.14,
    roughness: 0.85,
    metalness: 0.0,
    envMapIntensity: 0.28,
    fog: false,
    transparent: false,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
  });
  const frontMesh = new THREE.Mesh(planeGeo, frontMat);
  frontMesh.position.z = 0.016;
  frontMesh.castShadow = true;
  frontMesh.receiveShadow = true;
  group.add(frontMesh);

  // Subtle thick paper-cut cardboard backing behind standee for authentic 2.5D miniature depth
  const backMat = new THREE.MeshStandardMaterial({
    map: tex,
    color: '#f8fafc',
    roughness: 0.92,
    metalness: 0.0,
    transparent: false,
    alphaTest: 0.35,
    side: THREE.DoubleSide,
  });
  const backMesh = new THREE.Mesh(planeGeo, backMat);
  backMesh.position.z = -0.016;
  backMesh.scale.set(1.015, 1.01, 1);
  backMesh.castShadow = true;
  group.add(backMesh);

  scene.add(group);

  // Soft radial contact shadow under feet
  const shC = document.createElement('canvas');
  shC.width = 128;
  shC.height = 128;
  const shCtx = shC.getContext('2d');
  const shG = shCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  shG.addColorStop(0, 'rgba(2, 6, 23, 0.45)');
  shG.addColorStop(0.6, 'rgba(2, 6, 23, 0.18)');
  shG.addColorStop(1, 'rgba(2, 6, 23, 0)');
  shCtx.fillStyle = shG;
  shCtx.fillRect(0, 0, 128, 128);
  const shTex = new THREE.CanvasTexture(shC);

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.18, 1.18),
    new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.014;
  scene.add(shadow);

  let lastKey = '';

  function draw(state = {}) {
    const t = Number(state.t || 0);
    // Quantize time to ~15fps cartoon cadence (crisp anime/cartoon step motion without blurry micro-jitter)
    const qT = Math.round(t * 15) / 15;
    const pose = String(state.armPose || 'idle').toLowerCase();
    const emotion = String(state.emotion || 'normal').toLowerCase();
    const isTalking = state.mouthState !== null && state.mouthState !== undefined && state.mouthState > 0;
    const mouthShape = state.mouthShape || (state.mouthState === 2 ? 'A' : state.mouthState === 3 ? 'O' : state.mouthState === 1 ? 'E' : 'M');
    const blink = Boolean(state.blink);
    const key = `${emotion}|${state.mouthState || 0}|${mouthShape}|${blink ? 1 : 0}|${pose}|${qT}|${state.facing || 0}|${state.emote || ''}`;
    if (key === lastKey) return;
    lastKey = key;

    ctx.clearRect(0, 0, W, H);

    // Compute sprite draw rectangle anchored strictly at feet y = H - 14 (headroom for jump/float/emotes)
    const availH = H * 0.78;
    const drawH = availH;
    const drawW = Math.min(W * 0.88, drawH * aspect);
    const finalH = drawW / Math.max(0.25, aspect);

    // Volume-preserving squash & stretch + expressive pose kinematics
    let sx = 1.0;
    let sy = 1.0;
    let tilt = 0;
    let liftY = 0;
    let shiftX = 0;

    // 1. Living Idle Breathing (every character breathes even when still!)
    const breath = Math.sin(qT * 2.8);
    sx = 1 - breath * 0.014;
    sy = 1 + breath * 0.018;
    tilt = Math.sin(qT * 1.6) * 0.016;

    // 2. Pose-driven kinematics (walk, jump, float, cast, talk, laugh, point, wave, celebrate, think)
    if (pose === 'walk') {
      const step = Math.sin(qT * 8.2);
      const hop = Math.abs(step);
      liftY = hop * 20;
      sx = 1 + (0.5 - hop) * 0.065;
      sy = 1 - (0.5 - hop) * 0.055;
      tilt = step * 0.075;
    } else if (pose === 'jump' || pose === 'celebrate') {
      const cyc = Math.abs(Math.sin(qT * 4.8));
      liftY = Math.pow(cyc, 0.72) * 44;
      sx = cyc < 0.25 ? 1.08 : 0.94;
      sy = cyc < 0.25 ? 0.92 : 1.07;
      tilt = Math.sin(qT * 4.8) * 0.065;
    } else if (pose === 'float' || pose === 'cast') {
      liftY = 20 + Math.sin(qT * 3.1) * 14;
      tilt = Math.sin(qT * 2.1) * 0.05;
      sx = 1 + Math.sin(qT * 3.1) * 0.02;
      sy = 1 - Math.sin(qT * 3.1) * 0.02;
    } else if (pose === 'laugh') {
      const ch = Math.abs(Math.sin(qT * 10.5));
      liftY = ch * 14;
      sx = 1 + ch * 0.05;
      sy = 1 - ch * 0.04;
      tilt = -0.045 + Math.sin(qT * 10.5) * 0.04;
    } else if (pose === 'point' || pose === 'wave' || pose === 'explain' || pose === 'talk') {
      const gest = Math.sin(qT * 5.6);
      liftY = Math.abs(gest) * 6;
      tilt = gest * 0.045;
      sx = 1 + Math.abs(gest) * 0.024;
      sy = 1 - Math.abs(gest) * 0.018;
    } else if (pose === 'think' || pose === 'confused') {
      tilt = 0.065 + Math.sin(qT * 1.8) * 0.02;
    }

    // 3. Syllable-synced talking bounce (stacks naturally with pose!)
    if (isTalking) {
      const openBoost = mouthShape === 'A' ? 0.045 : mouthShape === 'O' ? 0.032 : 0.02;
      sx += openBoost * 0.85;
      sy -= openBoost * 0.65;
      liftY += openBoost * 110;
      tilt += Math.sin(qT * 7.2) * 0.028;
    }

    // 4. Emotion modifiers (shock, angry, happy, curious, amazed, confused)
    if (emotion === 'shock' || emotion === 'amazed') {
      const jit = Math.sin(qT * 24) * 3.5;
      shiftX += jit;
      sx *= 1.04;
      sy *= 0.96;
    } else if (emotion === 'angry') {
      const throb = Math.abs(Math.sin(qT * 12));
      sx *= 1 + throb * 0.045;
      sy *= 1 - throb * 0.035;
      tilt += 0.055;
    } else if (emotion === 'curious' || emotion === 'confused') {
      tilt += 0.045;
    } else if (emotion === 'happy') {
      liftY += Math.abs(Math.sin(qT * 5.2)) * 7;
    }

    const flipX = (state.facing || 0) < -0.2 ? -1 : 1;

    // Optional mystic aura glow behind floating/casting characters
    if (pose === 'float' || pose === 'cast') {
      ctx.save();
      const auraGrad = ctx.createRadialGradient(W / 2, H - 14 - liftY - finalH * 0.5, 24, W / 2, H - 14 - liftY - finalH * 0.5, drawW * 0.62);
      auraGrad.addColorStop(0, 'rgba(139, 92, 246, 0.32)');
      auraGrad.addColorStop(0.6, 'rgba(56, 189, 248, 0.14)');
      auraGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = auraGrad;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(W / 2 + shiftX, H - 14 - liftY);
    ctx.rotate(tilt);
    ctx.scale(sx * flipX, sy);
    ctx.drawImage(img, -drawW / 2, -finalH, drawW, finalH);

    // 5. Natural Eye Blinking (anchored to `rigMeta.faceBox`, skipped for non-human quadrupeds)
    if (blink && !isQuadruped && rigMeta?.faceBox && rigMeta.faceBox.w > 0.12 && rigMeta.faceBox.h > 0.1) {
      const fb = rigMeta.faceBox;
      const eyeY = -finalH + (fb.y + fb.h * 0.44) * finalH;
      const faceCenterX = (fb.x + fb.w * 0.5 - 0.5) * drawW;
      const eyeSpread = fb.w * drawW * 0.22;
      const lidR = Math.max(7, fb.w * drawW * 0.14);
      const skinFill = rigMeta.skinColor || '#fde2c8';
      ctx.save();
      for (const side of [-1, 1]) {
        const ex = faceCenterX + side * eyeSpread;
        ctx.fillStyle = skinFill;
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, lidR * 1.05, lidR * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, eyeY + lidR * 0.08, lidR * 0.75, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Preston Blair 5-Viseme Lip-Sync anchored to `rigMeta.mouthAnchor` with skin-matched cover patch
    if (isTalking) {
      const mNormX = rigMeta?.mouthAnchor?.x ?? 0.5;
      const mNormY = rigMeta?.mouthAnchor?.y ?? (species === 'human' ? 0.27 : 0.36);
      const mouthX = (mNormX - 0.5) * drawW;
      const mouthY = -finalH + mNormY * finalH;
      const skipMouthPatch = Boolean(rigMeta?.hasBeard || isQuadruped);

      if (!skipMouthPatch) {
        const skinCover = rigMeta?.mouthSkinColor || rigMeta?.skinColor || '#fde2c8';
        // Softly cover the static neutral mouth line before drawing the animated viseme
        ctx.fillStyle = skinCover;
        ctx.beginPath();
        ctx.ellipse(mouthX, mouthY, 19, 12, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 3.2;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';

        if (mouthShape === 'M') {
          // Closed consonant lip line (M / B / P)
          ctx.beginPath();
          ctx.moveTo(mouthX - 10, mouthY);
          ctx.quadraticCurveTo(mouthX, mouthY + 2.5, mouthX + 10, mouthY);
          ctx.stroke();
        } else if (mouthShape === 'O') {
          // Rounded vowel (O / Ô / Ơ / U / Ư)
          ctx.fillStyle = '#7f1d1d';
          ctx.beginPath();
          ctx.ellipse(mouthX, mouthY + 1, 9.5, 11.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (mouthShape === 'E') {
          // Wide happy/smile vowel (E / Ê / I) with crisp upper teeth bar
          ctx.fillStyle = '#7f1d1d';
          ctx.beginPath();
          ctx.ellipse(mouthX, mouthY + 1, 14.5, 7.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(mouthX - 10, mouthY - 5, 20, 4.5);
          ctx.beginPath();
          ctx.ellipse(mouthX, mouthY + 1, 14.5, 7.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else if (mouthShape === 'A') {
          // Wide open vowel (A / Ă / Â) with tongue highlight
          ctx.fillStyle = '#7f1d1d';
          ctx.beginPath();
          ctx.ellipse(mouthX, mouthY + 2, 14, 12.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.ellipse(mouthX, mouthY + 9, 8.5, 4.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(mouthX - 9, mouthY - 8.5, 18, 4.5);
          ctx.beginPath();
          ctx.ellipse(mouthX, mouthY + 2, 14, 12.5, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          // Mid consonant / schwa
          ctx.fillStyle = '#7f1d1d';
          ctx.beginPath();
          ctx.ellipse(mouthX, mouthY + 1, 11, 7.5, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // Expressive comic speech waves beside head (works for ALL characters including animals & bearded!)
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      const waveCount = mouthShape === 'A' ? 3 : mouthShape === 'O' || mouthShape === 'E' ? 2 : 1;
      for (let i = 0; i < waveCount; i++) {
        ctx.beginPath();
        ctx.arc(drawW * 0.36, mouthY - 8, 12 + i * 10, -0.5, 0.5);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 7. Expressive Comic Emote Badge & Sparkle VFX above head
    const rawEmote = state.emote && state.emote !== 'none' ? String(state.emote).toLowerCase() : '';
    const emote =
      rawEmote === 'exclaim' || rawEmote === 'amazed' || rawEmote === 'shock'
        ? 'exclaim'
        : rawEmote === 'question' || rawEmote === 'confused' || rawEmote === 'think'
          ? 'question'
          : rawEmote === 'anger' || rawEmote === 'angry'
            ? 'anger'
            : rawEmote === 'sweat'
              ? 'sweat'
              : rawEmote === 'bulb' || rawEmote === 'explain'
                ? 'bulb'
                : rawEmote === 'heart' || rawEmote === 'celebrate' || rawEmote === 'laugh'
                  ? 'heart'
                  : emotion === 'shock' || emotion === 'amazed'
                    ? 'exclaim'
                    : emotion === 'angry'
                      ? 'anger'
                      : emotion === 'confused'
                        ? 'question'
                        : null;
    if (emote) {
      drawEmoteBadge(ctx, emote, W * 0.76, H * 0.13 - liftY * 0.25, Math.sin(qT * 6));
    }

    // Animated floating sparkles for happy/celebrate/cast/float
    if (pose === 'celebrate' || pose === 'float' || pose === 'cast' || emotion === 'happy') {
      ctx.save();
      ctx.fillStyle = pose === 'float' || pose === 'cast' ? '#38bdf8' : '#fde047';
      for (let i = 0; i < 3; i++) {
        const ang = qT * 2.5 + i * 2.1;
        const sxp = W * 0.5 + Math.cos(ang) * (drawW * 0.44);
        const syp = H * 0.28 + Math.sin(ang * 1.4) * 48 - liftY * 0.4;
        const r = 5 + (i % 2) * 3;
        ctx.beginPath();
        ctx.moveTo(sxp, syp - r);
        ctx.lineTo(sxp + r * 0.35, syp - r * 0.35);
        ctx.lineTo(sxp + r, syp);
        ctx.lineTo(sxp + r * 0.35, syp + r * 0.35);
        ctx.lineTo(sxp, syp + r);
        ctx.lineTo(sxp - r * 0.35, syp + r * 0.35);
        ctx.lineTo(sxp - r, syp);
        ctx.lineTo(sxp - r * 0.35, syp - r * 0.35);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    tex.needsUpdate = true;
  }

  function setPosition(x, y, z) {
    group.position.set(x, y, z);
    shadow.position.set(x, y + 0.015, z);
  }

  function setVisible(v) {
    group.visible = v;
    shadow.visible = v;
  }

  return { mesh: group, shadow, draw, setPosition, setVisible, isAi25d: true };
}

export { createSmartCharacterRig as createAi25dCharacterRig };
