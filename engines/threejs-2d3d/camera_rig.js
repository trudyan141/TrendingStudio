import * as THREE from '/three/three.module.js';

function clamp01(x) {
  return Math.min(1, Math.max(0, x));
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

/** Smoothly sample a 3-point or N-point trajectory using Catmull-Rom splines */
function sampleSpline(points, u) {
  const vectors = points.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  if (vectors.length < 2) return vectors[0] || new THREE.Vector3();
  const curve = new THREE.CatmullRomCurve3(vectors, false, 'catmullrom', 0.45);
  return curve.getPoint(clamp01(u));
}

function sampleScalar(values, u) {
  if (!values || values.length === 0) return 45;
  if (values.length === 1) return values[0];
  const scaled = clamp01(u) * (values.length - 1);
  const idx = Math.min(values.length - 2, Math.floor(scaled));
  const local = easeInOutCubic(scaled - idx);
  return values[idx] + (values[idx + 1] - values[idx]) * local;
}

/**
 * Multi-keyframe cinematic camera choreography tailored to each narration beat.
 * Combines aerial crane swoops over the neighborhood, macro prop dive-ins,
 * lateral tracks, speaker emphasis push-ins, and dynamic FOV shifts.
 */
const CAMERA_TRACKS = {
  // Beat 1: Start high over the entire cafe street block -> swoop down onto sidewalk -> push to hero router & owner
  storefront_push: {
    pos: [
      [-4.6, 7.6, 10.6],
      [-1.4, 3.0, 7.2],
      [-0.08, 1.82, 5.85],
    ],
    look: [
      [0.0, 1.4, 0.0],
      [0.05, 1.5, -0.35],
      [0.12, 1.62, -0.55],
    ],
    fov: [52, 46, 42],
  },

  // Beat 2: Tight low angle on multiplying 500K cash -> crane up & push toward soaring "DOANH THU: x2" chart
  chart_zoom: {
    pos: [
      [-0.65, 1.25, 3.25],
      [0.85, 2.25, 5.45],
      [0.05, 1.95, 6.15],
    ],
    look: [
      [-0.1, 1.15, -0.45],
      [0.05, 1.55, -0.75],
      [0.05, 1.48, -0.6],
    ],
    fov: [40, 44, 42],
  },

  // Beat 3: Mid-high over cafe tables -> crane sky-high aerial looking down over all 30 seats -> swoop east
  floor_pan_wide: {
    pos: [
      [-1.2, 2.75, 4.1],
      [0.0, 6.2, 6.35],
      [2.45, 4.1, 5.85],
    ],
    look: [
      [-0.15, 1.1, 0.15],
      [0.0, 0.75, -0.35],
      [0.0, 0.95, -0.15],
    ],
    fov: [43, 48, 44],
  },

  // Beat 4: Start macro tight on spinning 8h->19h wall clock -> whip crane down & push onto single iced tea & glaring owner
  tea_closeup: {
    pos: [
      [-1.15, 2.55, 2.1],
      [-0.1, 2.0, 5.25],
      [0.42, 1.68, 5.25],
    ],
    look: [
      [-1.35, 2.22, -2.0],
      [0.0, 1.32, -0.2],
      [0.05, 1.25, -0.2],
    ],
    fov: [35, 44, 43],
  },

  // Beat 5: Over-the-shoulder two-shot -> lateral arc & dramatic push onto speaking Bac Ba
  two_shot_counter: {
    pos: [
      [1.45, 1.88, 5.05],
      [0.0, 1.75, 5.55],
      [-1.25, 1.62, 4.1],
    ],
    look: [
      [0.0, 1.2, 0.0],
      [-0.25, 1.2, 0.1],
      [-0.65, 1.22, 0.2],
    ],
    fov: [44, 43, 37],
  },

  // Beat 6: Low sneaky corner creep behind owner -> crane up & macro punch onto 0.5 Mbps red LED router
  router_sneak_in: {
    pos: [
      [-2.1, 1.15, 4.95],
      [-0.35, 1.8, 4.75],
      [0.45, 2.02, 3.15],
    ],
    look: [
      [0.15, 1.25, -0.35],
      [0.35, 1.55, -0.45],
      [0.58, 1.78, -0.45],
    ],
    fov: [46, 42, 36],
  },

  // Beat 7: Extreme macro inside loading phone -> pull back & pan left onto sweating worried Bin
  phone_zoom: {
    pos: [
      [0.42, 1.28, 2.15],
      [0.0, 1.55, 4.55],
      [-0.95, 1.72, 5.45],
    ],
    look: [
      [0.42, 1.24, 0.23],
      [0.0, 1.22, 0.15],
      [-0.15, 1.18, 0.18],
    ],
    fov: [36, 42, 44],
  },

  // Beat 8: Low at shocked seated crowd -> fast vertical crane & tilt connecting crowd faces to ceiling router
  shock_crowd_push: {
    pos: [
      [-1.65, 1.85, 3.85],
      [0.15, 2.95, 5.55],
      [1.25, 3.55, 6.2],
    ],
    look: [
      [0.0, 1.15, 0.05],
      [0.0, 1.45, -0.35],
      [0.0, 1.55, -0.55],
    ],
    fov: [44, 46, 45],
  },

  // Beat 9: Glide from steaming espresso groupheads across pastry display -> reveal VIP 500M poster & smug owner
  sign_reveal_pan: {
    pos: [
      [2.1, 1.9, 3.15],
      [0.35, 1.65, 4.8],
      [-0.28, 1.32, 4.55],
    ],
    look: [
      [1.0, 1.55, -1.05],
      [0.0, 1.12, -0.45],
      [-0.18, 1.08, -0.45],
    ],
    fov: [38, 43, 41],
  },

  // Beat 10: Wide crane orbit around foreground Linh & Bin with bustling cafe floor behind
  orbit_question: {
    pos: [
      [-3.1, 3.9, 5.95],
      [0.0, 1.85, 6.35],
      [3.3, 3.65, 5.75],
    ],
    look: [
      [0.0, 1.05, 1.1],
      [0.0, 1.18, 1.25],
      [0.0, 1.05, 1.1],
    ],
    fov: [47, 43, 46],
  },

  // Beat 11 (Parking Penalty Metaphor): Macro tight on slamming barrier & ticking 50K/H meter -> whip back revealing cafe patio, scooter & furious Khoa
  barrier_push: {
    pos: [
      [0.75, 1.68, 2.9],
      [-0.85, 3.15, 6.0],
      [-0.08, 1.95, 6.35],
    ],
    look: [
      [0.25, 1.2, 0.05],
      [-0.08, 1.2, -0.25],
      [-0.08, 1.28, -0.25],
    ],
    fov: [37, 46, 45],
  },

  // Beat 12 (Reward Bargain Metaphor): Macro hero close-up on Cake + VIP 500M voucher -> sweep & pull back to reveal "MÓN HỜI" board & 500 Mbps laptop + joyful customers
  happy_floor_truck: {
    pos: [
      [-0.68, 1.42, 2.55],
      [0.15, 2.05, 4.95],
      [0.35, 2.25, 6.4],
    ],
    look: [
      [-0.25, 1.1, 0.22],
      [0.0, 1.38, -0.05],
      [0.0, 1.48, -0.15],
    ],
    fov: [37, 44, 46],
  },

  // Beat 13: Fast celebratory counter track from pastry case & cash flow over to happy Linh & beaming Anh Minh
  counter_cash_pan: {
    pos: [
      [-2.1, 2.45, 5.5],
      [0.0, 1.52, 5.05],
      [1.35, 1.85, 5.45],
    ],
    look: [
      [-0.3, 1.25, -0.4],
      [0.0, 1.05, -0.15],
      [0.15, 1.12, -0.1],
    ],
    fov: [44, 42, 43],
  },

  // Beat 14: Punch tight onto stunned jaw-dropped Bac Ba -> grand crane out revealing soaring DOANH THU x2 & 8 cash stacks
  finale_boss_zoom: {
    pos: [
      [1.15, 1.58, 3.45],
      [0.4, 2.35, 5.4],
      [0.05, 3.25, 6.75],
    ],
    look: [
      [0.75, 1.28, 0.4],
      [0.1, 1.38, -0.25],
      [0.05, 1.42, -0.35],
    ],
    fov: [36, 43, 45],
  },
};

export function applySplineCameraTrack(track, p, t, camera) {
  const u = easeInOutCubic(clamp01(p));
  const pos = sampleSpline(track.pos, u);
  const look = sampleSpline(track.look, u);
  const fov = sampleScalar(track.fov, p);

  // Subtle living handheld float so no frame is dead static even near endpoints
  const swayX = Math.sin(t * 1.4) * 0.035;
  const swayY = Math.cos(t * 1.1) * 0.025;

  camera.position.set(pos.x + swayX, pos.y + swayY, pos.z);
  if (Math.abs(camera.fov - fov) > 0.05) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
  camera.lookAt(look.x, look.y, look.z);
}

export function applyCinematicCamera(camType, p, t, camera) {
  const track = CAMERA_TRACKS[camType] || CAMERA_TRACKS.finale_boss_zoom;
  applySplineCameraTrack(track, p, t, camera);
}
