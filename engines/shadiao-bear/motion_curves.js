/**
 * Shadiao Studio v2.1 — 4-Phase Anime Physics & Motion Choreography (`engines/shadiao-bear/motion_curves.js`)
 *  - General, 100% data-driven motion curves for ALL Shadiao videos & genres (xianxia, xuanhuan, zombie, modern).
 *  - Supports two selectable motion styles:
 *      • 'anime_cinematic' (2B Default): serious/cool donghua motion — crisp easeOutExpo lunges,
 *        subtle natural neck-pivot head nod/tilt (±5°–8°), gravity-driven parabolic knockback + slide on hit,
 *        zero goofy bouncing.
 *      • 'comedy_bouncy': classic Chinese 沙雕动画 bouncy squash-and-stretch (±12° head bob, reaction hops).
 */

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(a, b, x) {
  const t = clamp01((x - a) / Math.max(0.0001, b - a));
  return t * t * (3 - 2 * t);
}

function easeOutExpo(t) {
  return t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t));
}

function easeOutCubic(t) {
  const u = 1 - clamp01(t);
  return 1 - u * u * u;
}

function easeInOutQuad(t) {
  const x = clamp01(t);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

/**
 * Evaluates full articulated actor transform + secondary motion for the current frame.
 */
export function evaluateActorMotion({
  action = 'idle',
  p = 0,
  t = 0,
  startX = 0,
  endX = 0,
  startY = 0,
  endY = 0,
  startZ = 0,
  endZ = 0,
  facing = 1,
  speakAmp = 0,
  motionStyle = 'anime_cinematic',
  role = 'mc',
  emotion = 'deadpan',
}) {
  const isBouncy = motionStyle === 'comedy_bouncy';
  const dir = facing >= 0 ? 1 : -1;

  let x = startX + (endX - startX) * easeInOutQuad(p);
  let y = startY + (endY - startY) * easeInOutQuad(p);
  let z = startZ + (endZ - startZ) * easeInOutQuad(p);
  let scaleX = 1.0;
  let scaleY = 1.0;
  let bodyTilt = 0.0; // radians around Z (feet pivot!)
  let headTilt = 0.0; // radians around neckPivot
  let headNodY = 0.0; // world units vertical nod at neck
  let afterimageAlpha = 0.0;
  let dustActive = false;
  let dustX = x;
  let dustIntensity = 0.0;

  // Base subtle organic breathing + speaking head articulation (neckPivot)
  const breathe = Math.sin(t * 3.1) * (isBouncy ? 0.024 : 0.014);
  scaleY *= 1 + breathe;
  scaleX *= 1 - breathe * 0.4;

  // Speaking head articulation driven by REAL 30fps audioEnvelope RMS (`speakAmp` 0..1)!
  if (speakAmp > 0.04) {
    if (isBouncy) {
      // Expressive Shadiao comedy cadence
      headTilt += Math.sin(t * 9.5) * 0.19 * speakAmp; // ~±11°
      headNodY += Math.sin(t * 17.0) * 0.032 * speakAmp;
      const bounce = Math.abs(Math.sin(t * 11.0)) * 0.075 * speakAmp;
      scaleY *= 1 + bounce;
      scaleX *= 1 - bounce * 0.55;
      if ((emotion === 'shock' || emotion === 'angry') && speakAmp > 0.65) {
        y += Math.abs(Math.sin(t * 14.0)) * 0.11;
      }
    } else {
      // 2B anime_cinematic: crisp, natural, serious donghua head nod/tilt (±5°–8°)
      headTilt += Math.sin(t * 6.8) * 0.115 * speakAmp; // ~±6.6°
      headNodY += -Math.abs(Math.sin(t * 11.5)) * 0.018 * speakAmp;
      // Subtle assertive chest emphasis on loud syllables only
      const accent = Math.max(0, speakAmp - 0.35) * 0.025;
      scaleY *= 1 + accent;
      scaleX *= 1 - accent * 0.35;
    }
  } else {
    // Calm idle listening micro-tilt so non-speaking characters feel alive, not frozen statues
    headTilt += Math.sin(t * 1.9 + startX) * 0.028;
  }

  // =========================================================================
  // 4-PHASE ACTION CHOREOGRAPHY CURVES
  // =========================================================================
  if (action === 'slash' || action === 'run_dash' || action === 'claw' || action === 'dodge_blink') {
    // Phase 1 (0..0.18): Anticipation crouch & weight pull-back
    if (p < 0.18) {
      const u = p / 0.18;
      const crouch = Math.sin(u * Math.PI * 0.5);
      x = startX - dir * 0.22 * crouch;
      scaleY *= 1 - 0.11 * crouch;
      scaleX *= 1 + 0.10 * crouch;
      bodyTilt = -dir * 0.09 * crouch;
    } else if (p < 0.46) {
      // Phase 2 (0.18..0.46): Explosive easeOutExpo dash + forward slash lean + afterimages + dust!
      const u = (p - 0.18) / 0.28;
      const dash = easeOutExpo(u);
      const fromX = startX - dir * 0.22;
      const targetX = Math.abs(endX - startX) > 0.15 ? endX : startX + dir * 1.15;
      x = fromX + (targetX - fromX) * dash;
      y = startY + Math.sin(u * Math.PI) * 0.18;
      scaleX *= 1 + (1 - dash) * 0.14;
      scaleY *= 1 - (1 - dash) * 0.07;
      bodyTilt = -dir * (0.18 * (1 - u * 0.35)); // lean into the dash direction!
      afterimageAlpha = clamp01(1.15 - u * 0.9);
      if (u < 0.55) {
        dustActive = true;
        dustX = startX;
        dustIntensity = 1.0 - u * 1.4;
      }
    } else {
      // Phase 3-4 (0.46..1.0): Crisp landing cushion & combat follow-through settle
      const u = (p - 0.46) / 0.54;
      const targetX = Math.abs(endX - startX) > 0.15 ? endX : startX + dir * 1.15;
      x = targetX + dir * 0.08 * easeOutCubic(u);
      const settleBounce = Math.sin(u * Math.PI) * Math.exp(-u * 4.5) * 0.08;
      scaleY *= 1 - settleBounce;
      scaleX *= 1 + settleBounce * 0.6;
      bodyTilt = -dir * 0.11 * (1 - easeOutCubic(u));
      afterimageAlpha = Math.max(0, 0.28 * (1 - u * 3));
    }
  } else if (action === 'shoot') {
    // Grounded braced firing stance with crisp rhythmic recoil kickback!
    const brace = smoothstep(0.0, 0.14, p);
    const burst = p >= 0.14 && p <= 0.90 ? Math.max(0, Math.sin(t * 38)) : 0;
    x = startX + (endX - startX) * easeOutCubic(p) - dir * (0.04 * brace + 0.055 * burst);
    y = startY;
    scaleX *= 1 - 0.035 * burst;
    scaleY *= 1 + 0.025 * burst;
    bodyTilt = -dir * (0.03 * brace);
    headTilt = -dir * 0.03 * brace;
    if (burst > 0.75) {
      dustActive = true;
      dustX = x - dir * 0.25;
      dustIntensity = 0.42;
    }
  } else if (action === 'hit') {
    // VISCERAL ANIME IMPACT KNOCKBACK + AIRBORNE LAUNCH + DEFEAT COLLAPSE!
    const knockDist = Math.abs(endX - startX) > 0.2 ? endX - startX : -dir * 1.45;
    const isHeavyKnock = Math.abs(knockDist) >= 0.72;
    const hitStart = 0.08;
    const skidEnd = 0.64;
    if (p < hitStart) {
      // Initial sharp impact crunch & high-frequency stagger vibration
      const u = p / hitStart;
      x = startX + Math.sin(t * 86) * 0.11;
      y = startY + 0.05 * u;
      scaleX *= 1 - 0.15 * u;
      scaleY *= 1 + 0.11 * u;
      bodyTilt = dir * 0.08 * u;
      headTilt = dir * 0.18 * u;
    } else if (p < skidEnd) {
      // Explosive backward launch / skid with violent recoil rattle under bullet storm
      const u = (p - hitStart) / (skidEnd - hitStart);
      const easeX = easeOutExpo(u);
      const rattle = Math.sin(t * 72) * (isHeavyKnock ? 0.085 : 0.045);
      x = startX + knockDist * 0.86 * easeX + rattle;
      y = startY + Math.sin(u * Math.PI) * (isHeavyKnock ? 0.26 : 0.09);
      const kbSign = knockDist >= 0 ? -1 : 1;
      bodyTilt = kbSign * (0.28 + 0.34 * easeOutCubic(u));
      headTilt = kbSign * (0.26 + 0.16 * u);
      scaleX *= 1.08 - 0.06 * u;
      scaleY *= 0.88 + 0.04 * u;
      afterimageAlpha = clamp01(0.76 * (1 - u * 0.8));
      dustActive = true;
      dustX = x;
      dustIntensity = clamp01(1.0 - u * 0.65);
    } else {
      // Heavy knockdown slump / blasted collapse at impact end
      const u = (p - skidEnd) / (1 - skidEnd);
      const settle = easeOutCubic(u);
      x = startX + knockDist * (0.86 + 0.14 * settle);
      y = startY + (isHeavyKnock ? (1 - settle) * 0.06 : 0);
      const kbSign = knockDist >= 0 ? -1 : 1;
      bodyTilt = kbSign * (isHeavyKnock ? 0.62 + 0.16 * settle : 0.26 * (1 - settle * 0.6));
      headTilt = kbSign * (isHeavyKnock ? 0.42 : 0.18);
      scaleY *= isHeavyKnock ? 0.84 - 0.18 * settle : 0.90 + 0.04 * settle;
      scaleX *= isHeavyKnock ? 1.06 + 0.08 * settle : 1.04 - 0.03 * settle;
      dustActive = u < 0.65;
      dustX = x;
      dustIntensity = clamp01(0.65 - u);
    }
  } else if (action === 'cast' || action === 'beam' || action === 'breakthrough' || action === 'charge') {
    // Dramatic qi-channeling rise + subtle power hover
    const lift = smoothstep(0.06, 0.32, p);
    const hover = Math.sin(t * 5.2) * 0.045;
    y = startY + lift * (action === 'breakthrough' ? 0.36 : 0.18) + hover;
    scaleY *= 1 + lift * 0.035;
    scaleX *= 1 - lift * 0.02;
    bodyTilt = -dir * 0.05 * lift;
    if (p < 0.35) {
      dustActive = true;
      dustX = x;
      dustIntensity = 0.75 * (1 - p / 0.35);
    }
  } else if (action === 'point_mock') {
    // Assertive forward lean when pointing & mocking (0.12s snap-in then controlled stance)
    const snap = smoothstep(0.0, 0.18, p);
    x = startX + (endX - startX) * easeOutCubic(p) + dir * 0.14 * snap;
    bodyTilt = -dir * 0.06 * snap;
  } else if (action === 'walk') {
    const stride = Math.abs(Math.sin(t * 10.5));
    y = startY + stride * 0.08;
    bodyTilt = Math.sin(t * 10.5) * 0.04;
  } else if (action === 'kneel') {
    const drop = smoothstep(0.0, 0.28, p);
    // Grounded submissive crouch + clear forward bow keeping boots/knees cleanly readable above floor!
    y = startY + 0.02 * drop;
    x = startX + Math.sin(t * 36) * 0.018 * drop;
    scaleY *= 1 - 0.14 * drop;
    scaleX *= 1 + 0.06 * drop;
    bodyTilt = dir * 0.16 * drop;
    headTilt = dir * 0.14 * drop;
  } else if (action === 'float_hover' || role === 'system') {
    y = startY + 0.06 + Math.sin(t * 3.8) * 0.065;
    bodyTilt = Math.sin(t * 2.1) * 0.04;
  } else if (action === 'sweat_freeze') {
    x = startX + Math.sin(t * 42) * 0.02;
    scaleY *= 0.97;
  }

  return {
    x,
    y,
    z,
    scaleX,
    scaleY,
    bodyTilt,
    headTilt,
    headNodY,
    afterimageAlpha,
    dustActive,
    dustX,
    dustIntensity: clamp01(dustIntensity),
  };
}
