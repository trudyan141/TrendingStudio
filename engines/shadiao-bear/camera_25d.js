/**
 * Shadiao Studio v2.1 — Dedicated 2.5D Cinema Camera Controller (`engines/shadiao-bear/camera_25d.js`)
 *  - Drives true multi-layer Z-depth parallax across all 4 stage layers:
 *      Z = -4.6 (Far Painted BG) | Z = -0.45..+1.05 (Depth Actors) | Z = +0.34 (Mid Props) | Z = +1.65 (FG Pillars/Curtains)
 *  - Continuous Cinematic Drift on `crash_zoom` (NEVER freezes static after punch-in!)
 *  - 0-Token Auto Sub-Cut for long scenes (> 4.5s) transitioning smoothly at p = 0.56
 *  - True Depth Over-The-Shoulder (`ots_back`) & balanced `medium_two_shot` (zero character edge-slicing!)
 */

function smoothstep(t) {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function resolveEffectiveCamMode(camMode, p, sceneDurSec, hasTwoActors, hasSystem = false, isOutro = false) {
  if (isOutro) return camMode === 'closeup_speaker' || camMode === 'crash_zoom' || camMode === 'crash_zoom_punch' ? 'medium_two_shot' : camMode;
  // 0-Token Auto Sub-Cut: scenes (> 3.2s) get a clean cinematic cut/reframing at ~54% progress!
  if (sceneDurSec > 3.2 && p >= 0.54) {
    // NEVER kick MC off-screen with solo closeup when System Fairy is paired beside MC!
    if (hasSystem) {
      return camMode === 'dolly_push' ? 'low_angle_hero' : 'dolly_push';
    }
    if (camMode === 'establishing_wide') return 'medium_two_shot';
    if (camMode === 'medium_two_shot') return hasTwoActors ? 'closeup_speaker' : 'dolly_push';
    if (camMode === 'dolly_push') return hasTwoActors ? 'closeup_speaker' : 'low_angle_hero';
    if (camMode === 'ots_back') return 'dolly_push';
    if (camMode === 'whip_pan') return 'medium_two_shot';
    if (camMode === 'crash_zoom' || camMode === 'crash_zoom_punch') return 'dolly_push';
    if (camMode === 'closeup_speaker') return 'medium_two_shot';
    if (camMode === 'impact_shake') return hasTwoActors ? 'low_angle_hero' : 'arena_duel_wide';
    if (camMode === 'arena_duel_wide') return 'low_angle_hero';
    if (camMode === 'low_angle_hero') return 'dolly_push';
    if (camMode === 'dutch_tension') return hasTwoActors ? 'crash_zoom_punch' : 'dolly_push';
    if (camMode === 'high_overwatch') return 'dolly_push';
  }
  return camMode;
}

export function applyCamera25D({
  camera,
  camMode,
  p,
  t,
  sceneDurSec = 3.5,
  stageAspect,
  speakerX = 0,
  speakerY = 1.65,
  actorBounds = { minX: -1.5, maxX: 1.5, count: 1, hasSystem: false },
  shakeStrength = 0,
  hitStopAtRatio = null,
  isOutro = false,
}) {
  const isWide = stageAspect > 1.2; // 16:9 or 9:16-letterbox
  const hasTwo = (actorBounds?.count || 0) >= 2;
  const hasSystem = Boolean(actorBounds?.hasSystem);
  const effectiveMode = resolveEffectiveCamMode(camMode, p, sceneDurSec, hasTwo, hasSystem, isOutro);
  const subCutTriggered = effectiveMode !== camMode;
  const localP = subCutTriggered ? (p - 0.54) / 0.46 : sceneDurSec > 3.2 ? Math.min(1, p / 0.54) : p;
  const sp = smoothstep(localP);

  // Base framing tuned so actors stay completely inside safe margins (0% cut-off faces!)
  const baseZ = isWide ? 6.45 : 8.75;
  const baseY = isWide ? 1.68 : 1.72;
  const lookBaseY = isWide ? 1.56 : 1.52;

  let camX = 0;
  let camY = baseY;
  let camZ = baseZ;
  let lookX = 0;
  let lookY = lookBaseY;
  let roll = 0;

  if (effectiveMode === 'establishing_wide') {
    camX = lerp(isWide ? -0.56 : -0.22, isWide ? 0.42 : 0.16, sp);
    camY = lerp(baseY + 0.34, baseY + 0.04, sp);
    camZ = lerp(baseZ + 1.45, baseZ + 0.18, sp);
    lookX = camX * 0.45;
    lookY = lookBaseY + 0.08;
  } else if (effectiveMode === 'ots_back') {
    // TRUE DEPTH OTS: back-view actor stands close (z=+1.05), rival deeper (z=-0.45)
    const side = speakerX >= 0 ? -1 : 1;
    camX = lerp(side * (isWide ? 0.64 : 0.26), side * (isWide ? 0.20 : 0.08), sp);
    camY = lerp(baseY + 0.14, baseY + 0.04, sp);
    camZ = lerp(baseZ + 0.65, baseZ - 0.08, sp);
    lookX = lerp(speakerX * 0.08, speakerX * 0.26, sp);
    lookY = lookBaseY + 0.06;
  } else if (effectiveMode === 'closeup_speaker') {
    // True solo speaker bust close-up: tight enough so non-speaker rival is cleanly off-frame (never half-sliced!)
    const span = actorBounds ? Math.abs(actorBounds.maxX - actorBounds.minX) : 0;
    const canIsolate = !hasTwo || span >= (isWide ? 3.2 : 1.3);
    if (canIsolate) {
      const targetX = speakerX * (isWide ? 0.94 : 1.18);
      camX = lerp(targetX * 0.72, targetX, sp);
      camY = lerp(baseY + 0.06, Math.max(1.68, speakerY + 0.10), sp);
      camZ = isWide ? lerp(baseZ - 1.35, baseZ - 1.95, sp) : lerp(baseZ - 2.65, baseZ - 3.35, sp);
      lookX = lerp(targetX * 0.85, speakerX * (isWide ? 0.98 : 1.08), sp);
      lookY = lerp(lookBaseY + 0.08, Math.max(1.64, speakerY + 0.08), sp);
    } else {
      const midX = (actorBounds.minX + actorBounds.maxX) * 0.5;
      camX = lerp(midX * 0.3, speakerX * 0.35, sp);
      camY = lerp(baseY + 0.06, baseY + 0.12, sp);
      camZ = lerp(baseZ + 0.15, baseZ - 0.38, sp);
      lookX = camX * 0.65;
      lookY = lookBaseY + 0.06;
    }
  } else if (effectiveMode === 'crash_zoom' || effectiveMode === 'crash_zoom_punch') {
    // Fast anime punch-in keeping headNdcY <= 0.90 (never clip hair/crown!) + clean framing
    const zoomCurve = Math.min(1, localP * 3.1);
    const ez = 1 - Math.pow(1 - zoomCurve, 3);
    const driftP = Math.max(0, (localP - 0.32) / 0.68);
    const span = actorBounds ? Math.abs(actorBounds.maxX - actorBounds.minX) : 0;
    const canIsolate = !hasSystem && (!hasTwo || span >= (isWide ? 3.2 : 1.3));
    if (canIsolate) {
      const targetX = speakerX * (isWide ? 0.90 : 1.12);
      camX = lerp(speakerX * 0.25, targetX, ez) + (speakerX >= 0 ? 0.08 : -0.08) * driftP;
      camY = lerp(baseY, Math.max(baseY + 0.14, speakerY + 0.06), ez) + Math.cos(t * 2.0) * 0.02 * driftP;
      const zoomEnd = isWide ? baseZ - 1.18 : baseZ - 2.35;
      camZ = lerp(baseZ + 0.35, zoomEnd, ez) - driftP * 0.24;
      lookX = lerp(speakerX * 0.3, speakerX * (isWide ? 0.94 : 1.02), ez);
      lookY = lerp(lookBaseY, Math.max(lookBaseY + 0.14, speakerY + 0.08), ez);
    } else {
      const midX = (actorBounds.minX + actorBounds.maxX) * 0.5;
      camX = lerp(midX * 0.2, midX * 0.42 + speakerX * 0.14, ez);
      camY = lerp(baseY - 0.10, baseY + 0.06, ez);
      camZ = lerp(baseZ + 0.55, baseZ - 0.42, ez) - driftP * 0.22;
      lookX = camX * 0.76;
      lookY = lerp(lookBaseY, lookBaseY + 0.12, ez);
    }
    roll = Math.sin(localP * Math.PI) * 0.015 * (speakerX >= 0 ? -1 : 1);
  } else if (effectiveMode === 'low_angle_hero') {
    // Heroic slightly-low angle keeping 2.5D ground plane & feet firmly planted on background floor!
    const midX = hasTwo && !hasSystem ? (actorBounds.minX + actorBounds.maxX) * 0.35 : speakerX * 0.72;
    const targetZ = hasTwo ? baseZ - 0.65 : baseZ - 1.35;
    camX = lerp(midX * 0.65 - (speakerX >= 0 ? 0.22 : -0.22), midX * 0.85, sp);
    camY = lerp(baseY - 0.36, baseY - 0.28, sp);
    camZ = lerp(baseZ + 0.12, targetZ, sp);
    lookX = lerp(midX * 0.7, midX * 0.9, sp);
    lookY = lookBaseY + 0.06;
  } else if (effectiveMode === 'dutch_tension') {
    // Dramatic diagonal tension tilt (~5.4° -> 3.9°) + slow creeping push-in on betrayal/ambush beats!
    const midX = (actorBounds.minX + actorBounds.maxX) * 0.5;
    const dir = speakerX >= 0 ? -1 : 1;
    camX = lerp(midX * 0.3 - dir * 0.32, speakerX * 0.55, sp);
    camY = lerp(baseY - 0.25, baseY + 0.08, sp);
    camZ = lerp(baseZ + 0.25, baseZ - 0.68, sp);
    lookX = lerp(midX * 0.35, speakerX * 0.62, sp);
    lookY = lookBaseY + 0.06;
    roll = dir * lerp(0.095, 0.068, sp);
  } else if (effectiveMode === 'high_overwatch') {
    // High crane tactical angle looking gently down across ruined streets, gates, or swarming zombie hordes!
    const midX = (actorBounds.minX + actorBounds.maxX) * 0.5;
    camX = lerp(midX - (isWide ? 0.45 : 0.16), midX + (isWide ? 0.45 : 0.16), sp);
    camY = lerp(baseY + 1.15, baseY + 0.78, sp);
    camZ = lerp(baseZ + 1.05, baseZ + 0.42, sp);
    lookX = midX * 0.65;
    lookY = lookBaseY - 0.26;
  } else if (effectiveMode === 'whip_pan') {
    const whipCurve = Math.min(1, localP * 2.2);
    const ez = 1 - Math.pow(1 - whipCurve, 3);
    const span = isWide ? 0.78 : 0.32;
    const targetSide = speakerX >= 0 ? 1 : -1;
    camX = lerp(-targetSide * span, speakerX * 0.45, ez) + targetSide * 0.12 * (localP - 0.45);
    camY = baseY + Math.sin(whipCurve * Math.PI) * 0.12;
    camZ = lerp(baseZ + 0.32, baseZ - 0.38, sp);
    lookX = camX * 0.62;
    lookY = lookBaseY;
  } else if (effectiveMode === 'arena_duel_wide') {
    // Epic wide combat frame: pulls back cleanly so Domain Sphere & both fighters fit with room!
    camX = lerp(isWide ? -0.32 : -0.10, isWide ? 0.32 : 0.10, sp);
    camY = lerp(baseY + 0.18, baseY + 0.02, sp);
    camZ = lerp(baseZ + 0.45, baseZ + 1.15, sp);
    lookX = camX * 0.3;
    lookY = lookBaseY + 0.06;
  } else if (effectiveMode === 'impact_shake') {
    // Centered between BOTH fighters with strong dynamic push-in so neither clips edges during lunges & knockbacks
    const midX = (actorBounds.minX + actorBounds.maxX) * 0.5;
    camX = lerp(midX * 0.15 - (isWide ? 0.18 : 0.06), midX * 0.32 + (isWide ? 0.18 : 0.06), sp);
    camY = lerp(baseY + 0.08, baseY + 0.02, sp);
    camZ = lerp(baseZ + 0.68, baseZ - 0.12, sp);
    lookX = camX * 0.55;
    lookY = lookBaseY + 0.05;
  } else if (effectiveMode === 'dolly_push') {
    // Smooth cinematic dolly push-in keeping ALL active characters & System Fairy + Hologram tightly framed!
    const midX = hasTwo ? (actorBounds.minX + actorBounds.maxX) * 0.5 : speakerX;
    const span = actorBounds ? Math.abs(actorBounds.maxX - actorBounds.minX) : 0;
    const tightDuo = hasSystem || (hasTwo && span <= 2.4);
    const minSafeZ = hasTwo && span > 3.2 ? baseZ + 0.15 : tightDuo ? baseZ - 1.15 : hasTwo ? baseZ - 0.35 : baseZ - 0.85;
    const targetTrackX = tightDuo ? midX * 0.78 : hasTwo ? midX * 0.25 : speakerX * 0.38;
    camX = lerp(midX * 0.36 - (isWide ? 0.12 : 0.04), targetTrackX, sp);
    camY = lerp(baseY + 0.12, tightDuo ? baseY - 0.04 : baseY + 0.04, sp);
    camZ = lerp(baseZ + 0.45, minSafeZ, sp);
    lookX = lerp(midX * 0.38, tightDuo ? midX * 0.82 : hasTwo ? midX * 0.25 : speakerX * 0.42, sp);
    lookY = lookBaseY + 0.05;
  } else {
    // Balanced 'medium_two_shot': keeps BOTH actors + tea table + System Hologram 100% inside frame with continuous drift!
    const midX = (actorBounds.minX + actorBounds.maxX) * 0.5;
    const panDir = speakerX >= 0 ? 1 : -1;
    const focusWeight = hasSystem ? 0.65 : 0.28;
    camX = lerp(midX * (hasSystem ? 0.55 : 0.2) - panDir * (isWide ? 0.22 : 0.08), midX * focusWeight + panDir * (isWide ? 0.22 : 0.08), sp);
    camY = lerp(baseY + 0.05, baseY - 0.02, sp);
    camZ = lerp(baseZ + (isWide ? 0.28 : 0.42), baseZ - (hasSystem ? 0.55 : isWide ? 0.25 : 0.12), sp);
    lookX = hasSystem ? midX * 0.72 : camX * 0.45;
    lookY = lookBaseY;
  }

  // Deterministic Damped Camera Shake synced to impact / hitStop
  if (shakeStrength > 0) {
    let shakeEnv = 0.55;
    if (typeof hitStopAtRatio === 'number') {
      const dist = p - hitStopAtRatio;
      shakeEnv = dist >= -0.02 ? Math.exp(-Math.max(0, dist) * 5.5) : 0.25;
    }
    const amp = shakeStrength * shakeEnv;
    camX += Math.sin(t * 71.3) * amp * 0.26;
    camY += Math.cos(t * 89.7) * amp * 0.20;
    roll += Math.sin(t * 53.1) * amp * 0.032;
  }

  camera.position.set(camX, camY, camZ);
  camera.lookAt(lookX, lookY, 0);
  camera.rotation.z += roll;

  return { camX, camY, camZ, lookX, lookY, effectiveMode };
}
