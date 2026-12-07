import * as THREE from 'three';
import { createNoise2D } from 'simplex-noise';

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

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

// Deterministic 2D Simplex noise so parallel worker renders stay 100% frame-identical
const noise2D = createNoise2D(mulberry32(90210));

export const EASINGS = {
  linear: (t) => clamp01(t),
  sineInOut: (t) => -(Math.cos(Math.PI * clamp01(t)) - 1) / 2,
  cubicInOut: (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  },
  quadOut: (t) => 1 - (1 - clamp01(t)) * (1 - clamp01(t)),
  quadInOut: (t) => {
    const x = clamp01(t);
    return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  },
  expoOut: (t) => {
    const x = clamp01(t);
    return x === 1 ? 1 : 1 - Math.pow(2, -10 * x);
  },
  expoInOut: (t) => {
    const x = clamp01(t);
    if (x === 0) return 0;
    if (x === 1) return 1;
    return x < 0.5 ? Math.pow(2, 20 * x - 10) / 2 : (2 - Math.pow(2, -20 * x + 10)) / 2;
  },
  backOut: (t) => {
    const x = clamp01(t);
    const c1 = 1.45;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  },
  // Fast start, lingering slow-mo middle, accelerating exit (viral kinetic ramp)
  speedRamp: (t) => {
    const x = clamp01(t);
    return clamp01(x + Math.sin(x * Math.PI * 2) * 0.14);
  },
};

function getEase(name) {
  return typeof name === 'function' ? name : EASINGS[name] || EASINGS.cubicInOut;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function sampleSpline(points, u) {
  const vectors = points.map((pt) =>
    Array.isArray(pt) ? new THREE.Vector3(pt[0], pt[1], pt[2]) : new THREE.Vector3(pt.x, pt.y, pt.z)
  );
  if (vectors.length === 0) return new THREE.Vector3(0, 1.8, 8);
  if (vectors.length === 1) return vectors[0].clone();
  if (vectors.length === 2) return vectors[0].clone().lerp(vectors[1], clamp01(u));
  const curve = new THREE.CatmullRomCurve3(vectors, false, 'catmullrom', 0.45);
  return curve.getPoint(clamp01(u));
}

function sampleScalar(values, u, easeFn = EASINGS.cubicInOut) {
  if (typeof values === 'number') return values;
  if (!Array.isArray(values) || values.length === 0) return 45;
  if (values.length === 1) return values[0];
  const scaled = clamp01(u) * (values.length - 1);
  const idx = Math.min(values.length - 2, Math.floor(scaled));
  const local = easeFn(scaled - idx);
  return values[idx] + (values[idx + 1] - values[idx]) * local;
}

/**
 * Computes a 3D camera position around `target` using cinematographic polar coordinates.
 * azimuthDeg: 0 = front (+Z), +90 = right (+X), -90 = left (-X), 180 = rear (-Z).
 * elevationDeg: 0 = level, +45 = high diorama, -10 = worm's-eye.
 */
export function computePolarCameraPos(target, { azimuthDeg = 0, elevationDeg = 12, distance = 6 } = {}) {
  const tx = Array.isArray(target) ? target[0] : target.x;
  const ty = Array.isArray(target) ? target[1] : target.y;
  const tz = Array.isArray(target) ? target[2] : target.z;
  const az = THREE.MathUtils.degToRad(azimuthDeg);
  const el = THREE.MathUtils.degToRad(elevationDeg);
  const cosEl = Math.cos(el);
  return [
    tx + Math.sin(az) * cosEl * distance,
    Math.max(0.2, ty + Math.sin(el) * distance),
    tz + Math.cos(az) * cosEl * distance,
  ];
}

/**
 * Logarithmic / Exponential Dolly ("Powers of Ten" smooth scale math):
 * d(u) = d0 * (d1 / d0)^u
 * Ensures visually constant perceived zoom speed from 0.8m macro to 40m landscape!
 */
export function evaluateLogDolly(cfg, u) {
  const startTarget = cfg.startTarget || cfg.target || [0, 1.0, 0];
  const endTarget = cfg.endTarget || cfg.target || startTarget;
  const tx = lerp(startTarget[0], endTarget[0], u);
  const ty = lerp(startTarget[1], endTarget[1], u);
  const tz = lerp(startTarget[2], endTarget[2], u);

  const d0 = Math.max(0.35, cfg.startDist ?? 20);
  const d1 = Math.max(0.35, cfg.endDist ?? 1.5);
  const dist = d0 * Math.pow(d1 / d0, u);

  const az = lerp(cfg.startAz ?? 0, cfg.endAz ?? cfg.startAz ?? 0, u);
  const el = lerp(cfg.startEl ?? 15, cfg.endEl ?? cfg.startEl ?? 15, u);
  const posArr = computePolarCameraPos([tx, ty, tz], { azimuthDeg: az, elevationDeg: el, distance: dist });

  return {
    pos: new THREE.Vector3(posArr[0], posArr[1], posArr[2]),
    look: new THREE.Vector3(tx, ty, tz),
    dist,
  };
}

/**
 * 18 Composable Cinematographic Shot Archetypes (Cinemachine + Hollywood Scale Grammar
 * + Zack D. Films + Fern 9:16 vertical cinematography).
 *
 * Each preset declares a default `shotIntent`:
 * - 'hero_framing': Keep active actors cleanly framed inside 9:16 margins.
 * - 'macro_insert': Extreme close-up on an object/detail; offscreen actors are intentional.
 * - 'prop_focus': Prop/action-led shot; offscreen background actors are intentional.
 * - 'landscape_reveal': Expansive pullback/establishing scale shot showing horizon & city/nature.
 */
export const SHOT_PRESETS = {
  // 1. True Far-to-Macro Logarithmic Dive (smooth Steadicam funnel, 0° level horizon)
  far_to_macro_dive({
    target = [0, 0.5, 0],
    startTarget = null,
    startDist = 15.5,
    endDist = 1.45,
    startAz = -22,
    endAz = -6,
    startEl = 34,
    endEl = 18,
    startFov = 48,
    endFov = 38,
    rollDeg = 0,
  } = {}) {
    return {
      shotIntent: 'prop_focus',
      logDolly: {
        startTarget: startTarget || [target[0], target[1] + 1.8, target[2] - 0.8],
        endTarget: target,
        startDist,
        endDist,
        startAz,
        endAz,
        startEl,
        endEl,
      },
      fov: [startFov, endFov],
      rollDeg,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 2.1, dynamicRangeFactor: 0.6 },
    };
  },

  // 2. True Macro-to-Landscape Exponential Pullback Reveal (silky Steadicam crane, 0° level horizon)
  macro_to_landscape_reveal({
    target = [0, 0.6, 0],
    endTarget = null,
    startDist = 1.25,
    endDist = 19.5,
    startAz = 8,
    endAz = -6,
    startEl = 16,
    endEl = 22,
    startFov = 42,
    endFov = 52,
    rollDeg = 0,
  } = {}) {
    return {
      shotIntent: 'landscape_reveal',
      logDolly: {
        startTarget: target,
        endTarget: endTarget || [target[0], target[1] + 1.6, target[2] - 1.5],
        startDist,
        endDist,
        startAz,
        endAz,
        startEl,
        endEl,
      },
      fov: [startFov, endFov],
      rollDeg,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 1.9, dynamicRangeFactor: 0.72 },
    };
  },

  // 3. Macro Insert Gentle Push-In (ECU_PROP: 1.8m-3.0m locked on Hero Prop)
  macro_dive_in({ target = [0, 0.6, 0], azimuthDeg = -22, elevationDeg = 20, startDist = 2.8, endDist = 1.95, rollDeg = 0 } = {}) {
    return {
      shotIntent: 'macro_insert',
      logDolly: {
        target,
        startDist,
        endDist,
        startAz: azimuthDeg - 5,
        endAz: azimuthDeg + 3,
        startEl: elevationDeg + 3,
        endEl: elevationDeg,
      },
      fov: [42, 37],
      rollDeg,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 2.5, dynamicRangeFactor: 0.48 },
    };
  },

  // 3b. Prop Close-Up Orbit (ECU_PROP: 1.8m-3.0m dramatic tabletop orbit around Hero Prop)
  prop_closeup_orbit({ target = [0, 0.6, 0], startAz = -28, endAz = 24, elevationDeg = 22, distance = 2.35 } = {}) {
    const midAz = (startAz + endAz) * 0.5;
    return {
      shotIntent: 'macro_insert',
      pos: [
        computePolarCameraPos(target, { azimuthDeg: startAz, elevationDeg: elevationDeg + 2, distance: distance * 1.06 }),
        computePolarCameraPos(target, { azimuthDeg: midAz, elevationDeg, distance: distance * 0.95 }),
        computePolarCameraPos(target, { azimuthDeg: endAz, elevationDeg: Math.max(12, elevationDeg - 2), distance }),
      ],
      look: [target, target, target],
      fov: [41, 38, 39],
      rollDeg: 0,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 2.6, dynamicRangeFactor: 0.46 },
    };
  },

  // 3c. Intimate Single-Speaker Close-Up (SINGLE_CU: 2.9m-4.0m framing dialogueActor face/chest)
  speaker_closeup({ target = [0, 1.28, 0], azimuthDeg = 18, elevationDeg = 6, distance = 3.3 } = {}) {
    return {
      shotIntent: 'hero_framing',
      pos: [
        computePolarCameraPos(target, { azimuthDeg, elevationDeg, distance: distance * 1.06 }),
        computePolarCameraPos(target, { azimuthDeg: azimuthDeg * 0.7, elevationDeg: Math.max(3, elevationDeg - 1), distance: distance * 0.92 }),
      ],
      look: [target, [target[0], target[1] + 0.04, target[2]]],
      fov: [40, 37],
      rollDeg: 0,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 2.35, range: 2.8 },
    };
  },

  // 4. Fern-Style Miniature Diorama Tilt-Shift Panorama (calm slow drift, 0° horizon)
  diorama_tilt_shift({ target = [0, 1.0, 0], startAz = -18, endAz = 10, elevationDeg = 36, distance = 11.8 } = {}) {
    const midAz = (startAz + endAz) * 0.5;
    return {
      shotIntent: 'hero_framing',
      pos: [
        computePolarCameraPos(target, { azimuthDeg: startAz, elevationDeg, distance }),
        computePolarCameraPos(target, { azimuthDeg: midAz, elevationDeg: elevationDeg - 1.5, distance: distance * 0.97 }),
        computePolarCameraPos(target, { azimuthDeg: endAz, elevationDeg: elevationDeg - 1, distance }),
      ],
      look: [target, target, target],
      fov: [38, 37, 38],
      rollDeg: 0,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 2.5, range: 4.8 },
    };
  },

  // 5. Dramatic Low-Angle Hero Tilt (LOW_HERO: 3.8m-5.2m with true 12°-18° upward tilt!)
  low_angle_hero({ target = [0, 1.38, 0], azimuthDeg = null, startAz = null, endAz = null, distance = 4.4, startY = 0.45, endY = 0.95 } = {}) {
    const sAz = startAz ?? (azimuthDeg !== null ? azimuthDeg - 8 : -16);
    const eAz = endAz ?? (azimuthDeg !== null ? azimuthDeg + 8 : 10);
    const p0 = computePolarCameraPos(target, { azimuthDeg: sAz, elevationDeg: 0, distance });
    const p2 = computePolarCameraPos(target, { azimuthDeg: eAz, elevationDeg: 4, distance: distance * 0.96 });
    p0[1] = startY;
    p2[1] = endY;
    return {
      shotIntent: 'hero_framing',
      pos: [p0, [(p0[0] + p2[0]) * 0.5, (startY + endY) * 0.5, (p0[2] + p2[2]) * 0.52], p2],
      look: [
        [target[0], Math.max(1.25, target[1]), target[2]],
        [target[0], target[1] + 0.08, target[2]],
        [target[0], target[1] + 0.18, target[2]],
      ],
      fov: [46, 48, 49],
      rollDeg: 0,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 1.65, range: 5.2 },
    };
  },

  // 6. God's-Eye / Top-Down Bird's-Eye Sweep
  birds_eye_god({ target = [0, 0.5, 0], startAz = -12, endAz = 12, elevationDeg = 64, distance = 13.5 } = {}) {
    return {
      shotIntent: 'landscape_reveal',
      pos: [
        computePolarCameraPos(target, { azimuthDeg: startAz, elevationDeg, distance }),
        computePolarCameraPos(target, { azimuthDeg: (startAz + endAz) * 0.5, elevationDeg: elevationDeg + 2, distance: distance * 0.96 }),
        computePolarCameraPos(target, { azimuthDeg: endAz, elevationDeg, distance }),
      ],
      look: [target, target, target],
      fov: [44, 43, 44],
      rollDeg: 0,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 1.75, range: 6.5 },
    };
  },

  // 7. Hitchcock Dolly-Zoom (controlled Vertigo Effect, 0° horizon so it feels cinematic, not nauseating)
  dolly_zoom_vertigo({ target = [0, 1.2, 0], azimuthDeg = -10, elevationDeg = 10, startDist = 9.2, endDist = 6.8, startFov = 42, endFov = 54, rollDeg = 0 } = {}) {
    return {
      shotIntent: 'hero_framing',
      logDolly: { target, startDist, endDist, startAz: azimuthDeg, endAz: azimuthDeg * 0.6, startEl: elevationDeg, endEl: elevationDeg - 1 },
      fov: [startFov, endFov],
      rollDeg,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 2.0, range: 4.5 },
    };
  },

  // 8. Kinetic Whip-Pan Snap between Subject A & Subject B (level horizon)
  whip_pan_snap({ fromPos, toPos, fromLook, toLook, fov = [44, 41], rollPeak = 0 } = {}) {
    const midPos = [(fromPos[0] + toPos[0]) * 0.5, (fromPos[1] + toPos[1]) * 0.5, (fromPos[2] + toPos[2]) * 0.5];
    const midLook = [(fromLook[0] + toLook[0]) * 0.5, (fromLook[1] + toLook[1]) * 0.5, (fromLook[2] + toLook[2]) * 0.5];
    return {
      shotIntent: 'prop_focus',
      pos: [fromPos, midPos, toPos],
      look: [fromLook, midLook, toLook],
      fov: Array.isArray(fov) ? fov : [fov, fov],
      rollDeg: [0, rollPeak, 0],
      easing: 'cubicInOut',
      handheld: 0,
      dof: { bokehScale: 1.7, range: 4.8 },
    };
  },

  // 9. True Over-The-Shoulder Dialogue Two-Shot (TRUE_OTS: 3.4m-4.8m, 28°-45° diagonal angle!)
  ots_dialogue({ target = null, distance = 4.1, azimuthDeg = 34, elevationDeg = 9, speaker = null, shoulder = null, sideOffset = -0.82, backDist = 2.4 } = {}) {
    if (speaker && shoulder) {
      const sp = speaker;
      const sh = shoulder;
      const dx = sp[0] - sh[0];
      const dz = sp[2] - sh[2];
      const sep = Math.hypot(dx, dz);
      if (sep > 0.25) {
        const dir = new THREE.Vector3(dx, 0, dz).normalize();
        const right = new THREE.Vector3(-dir.z, 0, dir.x);
        // Ensure camera sits on the front-facing (+Z) side of the 2D standees so faces are NEVER viewed edge-on!
        const candA = new THREE.Vector3(sh[0], sh[1] + 0.22, sh[2])
          .addScaledVector(dir, -backDist)
          .addScaledVector(right, sideOffset);
        const candB = new THREE.Vector3(sh[0], sh[1] + 0.22, sh[2])
          .addScaledVector(dir, -backDist)
          .addScaledVector(right, -sideOffset);
        const base = candA.z >= candB.z ? candA : candB;
        const usedSide = candA.z >= candB.z ? sideOffset : -sideOffset;
        // Blend slightly toward front +Z so 2D standee speaker stays nicely legible at 30°-42°
        if (base.z < sp[2] + 1.4) {
          base.z = sp[2] + Math.max(2.6, distance * 0.78);
        }
        const end = base.clone().addScaledVector(dir, 0.35).addScaledVector(right, usedSide * -0.12);
        return {
          shotIntent: 'prop_focus',
          pos: [[base.x, Math.max(1.15, base.y), base.z], [end.x, Math.max(1.12, end.y - 0.04), end.z]],
          look: [sp, sp],
          fov: [40, 38],
          rollDeg: 0,
          easing: 'sineInOut',
          handheld: 0,
          dof: { bokehScale: 2.25, range: 3.1 },
        };
      }
    }
    const tgt = target || speaker || [0, 1.25, 0];
    return {
      shotIntent: 'hero_framing',
      pos: [
        computePolarCameraPos(tgt, { azimuthDeg, elevationDeg, distance }),
        computePolarCameraPos(tgt, { azimuthDeg: azimuthDeg - Math.sign(azimuthDeg || 1) * 6, elevationDeg: elevationDeg + 0.8, distance: distance * 0.93 }),
      ],
      look: [tgt, tgt],
      fov: [41, 39],
      rollDeg: 0,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 2.0, range: 3.8 },
    };
  },

  // 10. True Reverse 3/4 Counter-Angle (flips OTS axis to the opposite actor!)
  reverse_angle({ target = [0, 1.26, 0], azimuthDeg = -36, elevationDeg = 10, distance = 4.0, speaker = null, shoulder = null, sideOffset = 0.82, backDist = 2.35 } = {}) {
    if (speaker && shoulder) {
      return SHOT_PRESETS.ots_dialogue({ target, distance, azimuthDeg, elevationDeg, speaker, shoulder, sideOffset, backDist });
    }
    return {
      shotIntent: 'hero_framing',
      pos: [
        computePolarCameraPos(target, { azimuthDeg, elevationDeg, distance }),
        computePolarCameraPos(target, { azimuthDeg: azimuthDeg - Math.sign(azimuthDeg || 1) * 6, elevationDeg: elevationDeg + 1.0, distance: distance * 0.93 }),
      ],
      look: [target, target],
      fov: [41, 39],
      rollDeg: 0,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 2.0, range: 3.8 },
    };
  },

  // 11. Smooth Spherical Orbit Arc (level horizon, slow luxurious sweep)
  orbit_arc({ target = [0, 1.1, 0], startAz = -24, endAz = 24, elevationDeg = 15, distance = 7.2, bankDeg = 0 } = {}) {
    const midAz = (startAz + endAz) * 0.5;
    return {
      shotIntent: 'prop_focus',
      pos: [
        computePolarCameraPos(target, { azimuthDeg: startAz, elevationDeg, distance }),
        computePolarCameraPos(target, { azimuthDeg: midAz, elevationDeg: elevationDeg - 1.5, distance: distance * 0.96 }),
        computePolarCameraPos(target, { azimuthDeg: endAz, elevationDeg: elevationDeg + 1, distance }),
      ],
      look: [target, target, target],
      fov: [44, 42, 44],
      rollDeg: [-bankDeg, 0, bankDeg],
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 1.9, range: 4.8 },
    };
  },

  // 12. FPV Chase / Continuous Fly-Through (gentle banking only; honors target/distance/azimuthDeg fallback!)
  fpv_chase({ target = null, distance = 5.8, azimuthDeg = 10, path = null, lookPath = null, bankDeg = 2.5 } = {}) {
    if (target && !path) {
      const p0 = computePolarCameraPos(target, { azimuthDeg: azimuthDeg - 8, elevationDeg: 18, distance: distance * 1.12 });
      const p1 = computePolarCameraPos(target, { azimuthDeg, elevationDeg: 11, distance: distance * 0.9 });
      return {
        shotIntent: 'hero_framing',
        pos: [p0, p1],
        look: [target, target],
        fov: [48, 44],
        rollDeg: [-bankDeg * 0.5, 0],
        easing: 'sineInOut',
        handheld: 0,
        dof: { bokehScale: 1.6, range: 5.0 },
      };
    }
    return {
      shotIntent: 'prop_focus',
      pos: path || [[0, 5, 10], [0, 1.6, 2.5]],
      look: lookPath || [[0, 1.2, 0], [0, 0.4, 0]],
      fov: [54, 50],
      rollDeg: [-bankDeg, bankDeg * 0.4, 0],
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 1.6, range: 4.5 },
    };
  },

  // 13. Beam / Projectile Fly-Through (honors target/startDist/endDist/azimuthDeg fallback!)
  beam_fly_through({ target = null, startDist = 7.2, endDist = 4.4, azimuthDeg = 12, startPt = null, endPt = null, lookTarget = null, bankDeg = 2.0 } = {}) {
    if (target && !startPt && !endPt) {
      const p0 = computePolarCameraPos(target, { azimuthDeg: azimuthDeg + 10, elevationDeg: 22, distance: startDist });
      const p2 = computePolarCameraPos(target, { azimuthDeg, elevationDeg: 12, distance: endDist });
      return {
        shotIntent: 'hero_framing',
        pos: [p0, p2],
        look: [target, target],
        fov: [48, 43],
        rollDeg: [-bankDeg * 0.5, 0],
        easing: 'sineInOut',
        handheld: 0,
        dof: { bokehScale: 1.8, dynamicRangeFactor: 0.65 },
      };
    }
    const sPt = startPt || [-4, 8, 8];
    const ePt = endPt || [-0.5, 0.8, 1.6];
    const lTgt = lookTarget || [-0.5, 0.2, 1.1];
    const midPt = [
      lerp(sPt[0], ePt[0], 0.55) - 0.5,
      lerp(sPt[1], ePt[1], 0.55) + 0.4,
      lerp(sPt[2], ePt[2], 0.55) + 0.5,
    ];
    return {
      shotIntent: 'prop_focus',
      pos: [sPt, midPt, ePt],
      look: [lTgt, lTgt, lTgt],
      fov: [52, 48, 44],
      rollDeg: [-bankDeg, -bankDeg * 0.3, 0],
      easing: 'quadOut',
      handheld: 0,
      dof: { bokehScale: 1.95, dynamicRangeFactor: 0.6 },
    };
  },

  // 14. Crash Zoom Punchline (SINGLE_CU: aggressive push into speaker face!)
  crash_zoom_punch({ target = [0, 1.3, 0], azimuthDeg = 14, elevationDeg = 6, distance = 3.6, startDist = null, endDist = null, startFov = 46, endFov = 35 } = {}) {
    const d0 = startDist ?? Math.min(4.6, distance * 1.15);
    const d1 = endDist ?? Math.max(2.6, distance * 0.78);
    return {
      shotIntent: 'prop_focus',
      pos: [
        computePolarCameraPos(target, { azimuthDeg, elevationDeg, distance: d0 }),
        computePolarCameraPos(target, { azimuthDeg: azimuthDeg * 0.5, elevationDeg: Math.max(3, elevationDeg - 1), distance: d1 }),
      ],
      look: [target, [target[0], target[1] + 0.05, target[2]]],
      fov: [startFov, endFov],
      rollDeg: 0,
      easing: 'expoOut',
      handheld: 0,
      dof: { bokehScale: 2.35, range: 2.8 },
    };
  },

  // 15. Dutch Horizon Tension Creep (subtle max 3.5° tilt — intentional psychological tension)
  dutch_tension({ target = [0, 1.2, 0], azimuthDeg = -16, elevationDeg = 9, distance = 6.8, rollDeg = 3.5 } = {}) {
    return {
      shotIntent: 'hero_framing',
      pos: [
        computePolarCameraPos(target, { azimuthDeg, elevationDeg, distance }),
        computePolarCameraPos(target, { azimuthDeg: azimuthDeg + 6, elevationDeg: elevationDeg - 1, distance: distance * 0.9 }),
      ],
      look: [target, target],
      fov: [46, 42],
      rollDeg: [rollDeg * 0.5, rollDeg],
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 2.0, range: 4.0 },
    };
  },

  // 16. Vertical 9:16 Pedestal Crane Sweep (honors target when targetBottom/targetTop omitted!)
  vertical_crane({ target = null, targetBottom = null, targetTop = null, azimuthDeg = -12, distance = 7.4, startY = 0.85, endY = 2.6 } = {}) {
    const tBot = targetBottom || (target ? [target[0], Math.max(0.85, target[1] - 0.15), target[2]] : [0, 0.9, 0]);
    const tTop = targetTop || (target ? [target[0], target[1] + 0.45, target[2]] : [0, 3.2, -0.8]);
    const p0 = computePolarCameraPos(tBot, { azimuthDeg, elevationDeg: 6, distance });
    const p2 = computePolarCameraPos(tTop, { azimuthDeg: azimuthDeg + 8, elevationDeg: 18, distance: distance * 1.04 });
    p0[1] = startY;
    p2[1] = endY;
    return {
      shotIntent: 'hero_framing',
      pos: [p0, [(p0[0] + p2[0]) * 0.5, (startY + endY) * 0.52, (p0[2] + p2[2]) * 0.5], p2],
      look: [
        tBot,
        [(tBot[0] + tTop[0]) * 0.5, (tBot[1] + tTop[1]) * 0.5, (tBot[2] + tTop[2]) * 0.5],
        tTop,
      ],
      fov: [46, 48, 50],
      rollDeg: 0,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 1.5, range: 7.0 },
    };
  },

  // 17. Lateral Foreground-Parallax Slider (supports both polar target/distance/startAz/endAz AND explicit rail coords!)
  parallax_slider({ target = [0, 1.1, 0], distance = null, startAz = null, endAz = null, elevationDeg = 12, y = 1.45, z = 7.6, fromX = -1.8, toX = 1.8, fov = 44 } = {}) {
    if (distance !== null || startAz !== null || endAz !== null) {
      const d = distance ?? 6.2;
      const sAz = startAz ?? -12;
      const eAz = endAz ?? 12;
      const midAz = (sAz + eAz) * 0.5;
      return {
        shotIntent: 'hero_framing',
        pos: [
          computePolarCameraPos(target, { azimuthDeg: sAz, elevationDeg, distance: d }),
          computePolarCameraPos(target, { azimuthDeg: midAz, elevationDeg: elevationDeg + 0.5, distance: d * 0.97 }),
          computePolarCameraPos(target, { azimuthDeg: eAz, elevationDeg, distance: d }),
        ],
        look: [target, target, target],
        fov: [fov, fov - 1, fov],
        rollDeg: 0,
        easing: 'sineInOut',
        handheld: 0,
        dof: { bokehScale: 1.75, range: 5.5 },
      };
    }
    return {
      shotIntent: 'hero_framing',
      pos: [[fromX, y, z], [0, y + 0.04, z - 0.15], [toX, y, z]],
      look: [target, target, target],
      fov: [fov, fov - 1, fov],
      rollDeg: 0,
      easing: 'sineInOut',
      handheld: 0,
      dof: { bokehScale: 1.9, range: 5.0 },
    };
  },

  // 18. Gentle Documentary Breathing (subtle horizontal/vertical float ONLY — zero horizon roll!)
  handheld_doc({ target = [0, 1.25, 0], azimuthDeg = 14, elevationDeg = 10, distance = 6.8 } = {}) {
    return {
      shotIntent: 'hero_framing',
      pos: [
        computePolarCameraPos(target, { azimuthDeg, elevationDeg, distance }),
        computePolarCameraPos(target, { azimuthDeg: azimuthDeg - 5, elevationDeg: elevationDeg + 1, distance: distance * 0.94 }),
      ],
      look: [target, target],
      fov: [43, 41],
      rollDeg: 0,
      easing: 'sineInOut',
      handheld: 0.18,
      dof: { bokehScale: 1.85, range: 4.8 },
    };
  },
};

/**
 * Evaluates a Cinema Camera Plan (supporting multi-cut sub-beats, 18 shot presets,
 * Logarithmic/Exponential Dolly scale arcs, speed-ramping, Dutch roll,
 * Squirrel Eiserloh 6D Trauma Shake, Shot-Intent flags, and dynamic Rack Focus).
 */
export function applyDirectedCamera(plan, p, t, camera, pipeline = null) {
  const shotP = clamp01(p);

  let seg = plan;
  let localP = shotP;
  if (Array.isArray(plan.cuts) && plan.cuts.length > 0) {
    let idx = 0;
    for (let i = 0; i < plan.cuts.length; i++) {
      if (shotP >= (plan.cuts[i].atRatio ?? 0)) idx = i;
    }
    seg = plan.cuts[idx];
    const startR = seg.atRatio ?? 0;
    const endR = idx + 1 < plan.cuts.length ? (plan.cuts[idx + 1].atRatio ?? 1) : 1;
    localP = clamp01((shotP - startR) / Math.max(0.02, endR - startR));
  }

  if (seg.preset && SHOT_PRESETS[seg.preset]) {
    const built = SHOT_PRESETS[seg.preset](seg.params || seg);
    seg = { ...built, ...seg };
  }

  const easeFn = getEase(seg.easing || 'cubicInOut');
  const u = easeFn(localP);

  let pos;
  let look;
  if (seg.logDolly) {
    const evaluated = evaluateLogDolly(seg.logDolly, u);
    pos = evaluated.pos;
    look = evaluated.look;
  } else {
    pos = sampleSpline(seg.pos || [[0, 1.8, 8]], u);
    look = sampleSpline(seg.look || [[0, 1.2, 0]], u);
  }

  const fov = sampleScalar(seg.fov ?? 45, localP, easeFn);
  const rollDeg = sampleScalar(seg.rollDeg ?? 0, localP, easeFn);
  const shotIntent = seg.shotIntent || plan.shotIntent || 'hero_framing';

  // Steadicam / Gimbal default: `handheld = 0` (smooth, zero nausea!). Only explicit `handheld > 0` adds gentle float with zero horizon roll.
  const rawDist = pos.distanceTo(look);
  const distScale = Math.min(1.0, Math.max(0.2, rawDist / 7.5));
  const hh = (seg.handheld ?? 0) * distScale;
  const breathX = hh > 0 ? noise2D(t * 0.42, 1.3) * 0.032 * hh : 0;
  const breathY = hh > 0 ? noise2D(t * 0.36, 7.1) * 0.022 * hh : 0;

  // Squirrel Eiserloh GDC Impact Trauma Shake (`shake = trauma^2`) — crisp short physical thud ONLY when `impacts` are explicitly set
  let trauma = 0;
  const impacts = [...(plan.impacts || []), ...(seg.impacts || [])];
  for (const imp of impacts) {
    const dt = shotP - (imp.atRatio ?? 0);
    if (dt >= 0) {
      const decay = imp.decay ?? 6.5; // Fast 0.25s-0.4s crisp impact decay (no prolonged shaky-cam!)
      const rem = Math.max(0, (imp.trauma ?? 0.5) - dt * decay);
      trauma = Math.min(1, trauma + rem);
    }
  }
  const shake = trauma * trauma;
  const shakeFreq = 22;
  const shX = shake > 0 ? shake * noise2D(t * shakeFreq, 21.3) * 0.09 * distScale : 0;
  const shY = shake > 0 ? shake * noise2D(t * shakeFreq, 33.7) * 0.08 * distScale : 0;
  const shZ = shake > 0 ? shake * noise2D(t * shakeFreq, 45.1) * 0.04 * distScale : 0;
  const shPitch = shake > 0 ? shake * noise2D(t * shakeFreq, 59.9) * 0.012 : 0;
  const shYaw = shake > 0 ? shake * noise2D(t * shakeFreq, 73.4) * 0.012 : 0;

  camera.position.set(pos.x + breathX + shX, Math.max(0.18, pos.y + breathY + shY), pos.z + shZ);
  if (Math.abs(camera.fov - fov) > 0.04) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  camera.up.set(0, 1, 0);
  camera.lookAt(look.x, look.y, look.z);

  const totalRoll = THREE.MathUtils.degToRad(rollDeg);
  if (Math.abs(totalRoll) > 1e-4) camera.rotateZ(totalRoll);
  if (Math.abs(shPitch) > 1e-4) camera.rotateX(shPitch);
  if (Math.abs(shYaw) > 1e-4) camera.rotateY(shYaw);

  // Dynamic Rack-Focus scaled naturally across 0.8m macro -> 35m landscape
  const focusPt = seg.focusPoint
    ? new THREE.Vector3(seg.focusPoint[0], seg.focusPoint[1], seg.focusPoint[2])
    : look;
  const focusDistance = camera.position.distanceTo(focusPt);
  const dofCfg = seg.dof || {};
  const dynamicFactor = dofCfg.dynamicRangeFactor ?? 0.65;
  const focusRange = dofCfg.range ?? Math.max(0.85, focusDistance * dynamicFactor);
  const bokehScale = dofCfg.bokehScale ?? 1.75;

  if (pipeline && typeof pipeline.setFocus === 'function') {
    pipeline.setFocus(focusDistance, { range: focusRange, bokehScale });
  }

  const rel = camera.position.clone().sub(look);
  const horiz = Math.hypot(rel.x, rel.z);
  const azimuthDeg = THREE.MathUtils.radToDeg(Math.atan2(rel.x, rel.z));
  const elevationDeg = THREE.MathUtils.radToDeg(Math.atan2(rel.y, Math.max(0.001, horiz)));

  return {
    shotIntent,
    look: [look.x, look.y, look.z],
    focusDistance,
    focusRange,
    bokehScale,
    rollDeg,
    azimuthDeg,
    elevationDeg,
    distance: rel.length(),
    fov,
  };
}
