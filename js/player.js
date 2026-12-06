/**
 * 2D Canoe Player Entity, Animation State Machine, Controls,
 * Rotation-Aware Collision Dimensions, and Reusable Canvas 2D Player Renderer.
 */

export const AnimState = {
  IDLE: 'idle',
  PADDLE_LEFT: 'paddle_left',
  PADDLE_RIGHT: 'paddle_right',
  PADDLE_FORWARD: 'paddle_forward',
  POWER_PADDLE: 'power_paddle',
};

export const MOVEMENT_CONFIG = {
  forwardAccel: 255,
  maxSpeed: 340,
  boostAccel: 220,
  boostImpulse: 95,
  boostMaxSpeed: 430,
  boostDuration: 0.75,
  boostCooldown: 2.0,
  waterDragLongitudinal: 1.18,
  waterDragLateral: 5.9,
  baseTurnAccel: 8.4,
  angularDamping: 6.6,
  minTurnEffectiveness: 0.52,
  maxTurnEffectiveness: 1.25,
};

export const TIMING_CONFIG = {
  cycleDuration: 1.3,
  perfectWidth: 0.2,
  goodWidth: 0.48,
  perfectImpulse: 108,
  goodImpulse: 58,
  poorImpulse: 0,
  perfectAccelMult: 1.48,
  goodAccelMult: 1.22,
  poorAccelMult: 0.75,
  perfectDuration: 0.45,
  goodDuration: 0.36,
  poorDuration: 0.26,
  perfectScore: 60,
  goodScore: 25,
  poorScore: 0,
  feedbackDuration: 0.75,
};

export function computeTimingPhase(clockSec) {
  const dur = TIMING_CONFIG.cycleDuration;
  const norm = ((clockSec % dur) + dur) % dur / dur;
  return norm <= 0.5 ? norm * 2 : 2 - norm * 2;
}

export function evaluateTimingZone(phase) {
  const dist = Math.abs(phase - 0.5);
  if (dist <= TIMING_CONFIG.perfectWidth * 0.5) return 'perfect';
  if (dist <= TIMING_CONFIG.goodWidth * 0.5) return 'good';
  return 'poor';
}

export function computeTimingAccuracyPct(strokes) {
  if (!strokes) return null;
  const total = (strokes.perfect || 0) + (strokes.good || 0) + (strokes.poor || 0);
  if (total <= 0) return null;
  return Math.round((((strokes.perfect || 0) + (strokes.good || 0) * 0.65) / total) * 100);
}

export function createPlayer(startSample) {
  const initialClock = 0.08;
  return {
    x: startSample.x,
    y: startSample.y,
    vx: 0,
    vy: 0,
    angle: startSample.angle,
    angularVel: 0,
    speed: 0,

    // Exact 2D top-down proportions & rotation-aware collision capsule
    length: 58,
    width: 22,
    radius: 10.5,
    hullEndOffset: 18.5,
    hullEndRadius: 6.8,

    hull: 100,
    maxHull: 100,
    power: 100,
    maxPower: 100,

    // Phase 06 continuous timing cycle & stroke feedback state
    timingClock: initialClock,
    timingPhase: computeTimingPhase(initialClock),
    timingZone: '',
    timingFeedback: '',
    timingFeedbackTimer: 0,
    timingFeedbackSeq: 0,
    timingStreak: 0,
    bestStreak: 0,
    timingStrokes: { perfect: 0, good: 0, poor: 0 },
    strokeBonusTimer: 0,
    strokeAccelMult: 1,
    strokeAnimTimer: 0,

    // Animation state & rocking/stroke parameters
    animState: AnimState.IDLE,
    paddleSide: 1,
    strokePhase: 0,
    strokeCooldown: 0,
    rockAngle: 0,
    boostTimer: 0,
    boostCooldown: 0,
    hitFlash: 0,
    invulnTimer: 0,
    stretch: 1,

    sampleIndex: 4,
    progress: startSample.progress,
    currentCondition: 'none',
    inWhirlpool: false,
    whirlpoolFxTimer: 0,
    score: 0,
    checkpointsCleared: 0,
    finished: false,
    capsized: false,
  };
}

export function updatePlayerControls(player, input, dt, sound, particles, callbacks = {}) {
  const onPowerBoost = typeof callbacks === 'function' ? callbacks : callbacks.onPowerBoost;
  const onStreak = typeof callbacks === 'function' ? null : callbacks.onStreak;
  const onPowerReady = typeof callbacks === 'function' ? null : callbacks.onPowerReady;
  if (player.finished || player.capsized) {
    player.animState = AnimState.IDLE;
    return;
  }

  // Advance continuous timing meter cycle using delta time
  player.timingClock += dt;
  player.timingPhase = computeTimingPhase(player.timingClock);

  if (player.timingFeedbackTimer > 0) {
    player.timingFeedbackTimer = Math.max(0, player.timingFeedbackTimer - dt);
  }
  if (player.strokeBonusTimer > 0) {
    player.strokeBonusTimer = Math.max(0, player.strokeBonusTimer - dt);
    if (player.strokeBonusTimer === 0) {
      player.strokeAccelMult = 1;
    }
  }
  if (player.strokeAnimTimer > 0) {
    player.strokeAnimTimer = Math.max(0, player.strokeAnimTimer - dt);
  }

  const prevCooldown = player.boostCooldown;
  if (player.strokeCooldown > 0) player.strokeCooldown = Math.max(0, player.strokeCooldown - dt);
  if (player.boostTimer > 0) player.boostTimer = Math.max(0, player.boostTimer - dt);
  if (player.boostCooldown > 0) player.boostCooldown = Math.max(0, player.boostCooldown - dt);
  if (prevCooldown > 0 && player.boostCooldown === 0) {
    if (sound && sound.playPowerReady) sound.playPowerReady();
    if (onPowerReady) onPowerReady();
  }
  if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  player.stretch += (1 - player.stretch) * (1 - Math.exp(-10 * dt));

  const fwdX = Math.cos(player.angle);
  const fwdY = Math.sin(player.angle);

  // Speed-dependent steering: slower at rest, responsive at cruising speed, slightly steadier at top speed
  const speedNorm = Math.min(1.2, player.speed / MOVEMENT_CONFIG.maxSpeed);
  const turnEffectiveness =
    MOVEMENT_CONFIG.minTurnEffectiveness +
    (MOVEMENT_CONFIG.maxTurnEffectiveness - MOVEMENT_CONFIG.minTurnEffectiveness) *
      Math.min(1, speedNorm * 1.15);

  const steer = (input.held.right ? 1 : 0) - (input.held.left ? 1 : 0);
  player.angularVel += steer * MOVEMENT_CONFIG.baseTurnAccel * turnEffectiveness * dt;
  player.angularVel *= Math.exp(-MOVEMENT_CONFIG.angularDamping * dt);
  player.angle += player.angularVel * dt;

  // Subtle hull rocking from turning torque
  const targetRock = steer * (0.1 + speedNorm * 0.06);
  player.rockAngle += (targetRock - player.rockAngle) * (1 - Math.exp(-8 * dt));

  // Power paddle (SPACE): temporary boost with cooldown to prevent unlimited boosting
  if ((input.justPressed.power || input.held.power) && player.boostCooldown <= 0 && player.boostTimer <= 0) {
    player.boostTimer = MOVEMENT_CONFIG.boostDuration;
    player.boostCooldown = MOVEMENT_CONFIG.boostCooldown;
    player.vx += fwdX * MOVEMENT_CONFIG.boostImpulse;
    player.vy += fwdY * MOVEMENT_CONFIG.boostImpulse;
    player.stretch = 1.13;
    player.boostTrailTimer = 0;
    if (sound) sound.playPaddle('power');
    if (particles) {
      particles.emitSplash(player.x - fwdX * 16, player.y - fwdY * 16, 10, '#67e8f9');
      if (particles.emitSpark) particles.emitSpark(player.x - fwdX * 18, player.y - fwdY * 18, 8, '#fde68a');
      if (particles.emitRipple) particles.emitRipple(player.x - fwdX * 12, player.y - fwdY * 12, 'rgba(103, 232, 249, 0.85)', 10, 0.44);
    }
    if (onPowerBoost) onPowerBoost();
  }

  const isBoosting = player.boostTimer > 0;
  if (isBoosting) {
    player.vx += fwdX * MOVEMENT_CONFIG.boostAccel * dt;
    player.vy += fwdY * MOVEMENT_CONFIG.boostAccel * dt;
    player.boostTrailTimer = (player.boostTrailTimer || 0) - dt;
    if (particles && player.boostTrailTimer <= 0) {
      player.boostTrailTimer = 0.065;
      particles.emitWake(player.x - fwdX * 22, player.y - fwdY * 22, -fwdX * 120, -fwdY * 120, 'rgba(103, 232, 249, 0.82)');
      if (particles.emitSpark) particles.emitSpark(player.x - fwdX * 22, player.y - fwdY * 22, 1, '#fde68a');
    }
  }

  if (particles && (player.speed > 275 || isBoosting)) {
    player.bowSprayTimer = (player.bowSprayTimer || 0) - dt;
    if (player.bowSprayTimer <= 0) {
      player.bowSprayTimer = isBoosting ? 0.05 : 0.09;
      const rightX = -fwdY;
      const rightY = fwdX;
      const bowX = player.x + fwdX * 25;
      const bowY = player.y + fwdY * 25;
      particles.emitWake(
        bowX + rightX * 5,
        bowY + rightY * 5,
        rightX * 36 - fwdX * 28,
        rightY * 36 - fwdY * 28,
        'rgba(224, 247, 255, 0.72)'
      );
      particles.emitWake(
        bowX - rightX * 5,
        bowY - rightY * 5,
        -rightX * 36 - fwdX * 28,
        -rightY * 36 - fwdY * 28,
        'rgba(224, 247, 255, 0.72)'
      );
    }
  }

  // Reflect boost availability/cooldown cleanly on HUD power meter
  player.power =
    player.boostCooldown > 0
      ? Math.max(0, Math.min(100, (1 - player.boostCooldown / MOVEMENT_CONFIG.boostCooldown) * 100))
      : 100;

  // Timed forward stroke evaluation: exactly once per press of W / UP (holding does not repeat)
  if (input.justPressed.paddle) {
    const zone = evaluateTimingZone(player.timingPhase);
    player.timingZone = zone;
    player.timingFeedbackTimer = TIMING_CONFIG.feedbackDuration;
    player.timingFeedbackSeq += 1;
    player.strokeAnimTimer = 0.24;

    if (zone === 'perfect') {
      player.timingStreak += 1;
      player.bestStreak = Math.max(player.bestStreak || 0, player.timingStreak);
      player.timingFeedback = player.timingStreak >= 3 ? `PERFECT! x${player.timingStreak}` : 'PERFECT!';
      player.timingStrokes.perfect += 1;
      player.vx += fwdX * TIMING_CONFIG.perfectImpulse;
      player.vy += fwdY * TIMING_CONFIG.perfectImpulse;
      player.strokeAccelMult = TIMING_CONFIG.perfectAccelMult;
      player.strokeBonusTimer = TIMING_CONFIG.perfectDuration;
      const streakBonus = player.timingStreak >= 3 ? Math.min(50, (player.timingStreak - 2) * 10) : 0;
      player.score += TIMING_CONFIG.perfectScore + streakBonus;
      player.stretch = Math.max(player.stretch, 1.08);
      player.strokeCooldown = 0.24;
      if (sound) sound.playPaddle('perfect');
      if (onStreak && (player.timingStreak === 3 || player.timingStreak === 5 || (player.timingStreak >= 10 && player.timingStreak % 5 === 0))) {
        if (sound && sound.playStreak) sound.playStreak(player.timingStreak);
        onStreak(player.timingStreak, streakBonus);
      }
      if (particles) {
        particles.emitSplash(player.x - fwdX * 16, player.y - fwdY * 16, 7, '#34d399');
        if (particles.emitSpark) particles.emitSpark(player.x - fwdX * 16, player.y - fwdY * 16, 6, '#fde68a');
        if (particles.emitRipple) particles.emitRipple(player.x - fwdX * 14, player.y - fwdY * 14, 'rgba(52, 211, 153, 0.85)', 8, 0.38);
      }
    } else if (zone === 'good') {
      player.timingFeedback = 'GOOD!';
      player.timingStreak += 1;
      player.bestStreak = Math.max(player.bestStreak || 0, player.timingStreak);
      player.timingStrokes.good += 1;
      player.vx += fwdX * TIMING_CONFIG.goodImpulse;
      player.vy += fwdY * TIMING_CONFIG.goodImpulse;
      player.strokeAccelMult = TIMING_CONFIG.goodAccelMult;
      player.strokeBonusTimer = TIMING_CONFIG.goodDuration;
      player.score += TIMING_CONFIG.goodScore;
      player.stretch = Math.max(player.stretch, 1.04);
      player.strokeCooldown = 0.28;
      if (sound) sound.playPaddle('good');
      if (particles) {
        particles.emitSplash(player.x - fwdX * 16, player.y - fwdY * 16, 4, '#bae6fd');
        particles.emitWake(player.x - fwdX * 18, player.y - fwdY * 18, -fwdX * 95, -fwdY * 95);
      }
    } else {
      player.timingFeedback = 'MISS!';
      player.timingStreak = 0;
      player.timingStrokes.poor += 1;
      player.strokeAccelMult = TIMING_CONFIG.poorAccelMult;
      player.strokeBonusTimer = TIMING_CONFIG.poorDuration;
      player.strokeCooldown = 0.34;
      if (sound) sound.playPaddle('poor');
      if (particles) {
        if (particles.emitRipple) particles.emitRipple(player.x - fwdX * 14, player.y - fwdY * 14, 'rgba(248, 113, 113, 0.45)', 5, 0.3);
        particles.emitWake(player.x - fwdX * 18, player.y - fwdY * 18, -fwdX * 55, -fwdY * 55);
      }
    }
  }

  // Continuous forward paddle (W / Up) scaled by active stroke timing window
  const activePaddle = input.held.paddle || player.strokeAnimTimer > 0;
  if (input.held.paddle) {
    const accelMult = player.strokeBonusTimer > 0 ? player.strokeAccelMult : 1;
    player.vx += fwdX * MOVEMENT_CONFIG.forwardAccel * accelMult * dt;
    player.vy += fwdY * MOVEMENT_CONFIG.forwardAccel * accelMult * dt;
  }

  // Connect movement states to Phase 04 PlayerRenderer animations
  if (isBoosting) {
    player.animState = AnimState.POWER_PADDLE;
    player.strokePhase += dt * 15;
    player.paddleSide = Math.sin(player.strokePhase * 0.5) >= 0 ? 1 : -1;
  } else if (activePaddle) {
    player.animState = AnimState.PADDLE_FORWARD;
    const strokeSpeed = player.strokeBonusTimer > 0 && player.timingZone === 'perfect' ? 13.5 : 10.5;
    player.strokePhase += dt * strokeSpeed;
    player.paddleSide = steer !== 0 ? steer : Math.sin(player.strokePhase * 0.5) >= 0 ? 1 : -1;
  } else if (steer < 0) {
    player.animState = AnimState.PADDLE_LEFT;
    player.strokePhase += dt * 8.5;
    player.paddleSide = -1;
  } else if (steer > 0) {
    player.animState = AnimState.PADDLE_RIGHT;
    player.strokePhase += dt * 8.5;
    player.paddleSide = 1;
  } else {
    player.animState = AnimState.IDLE;
    player.strokePhase += (Math.round(player.strokePhase / Math.PI) * Math.PI - player.strokePhase) * Math.min(1, dt * 4);
  }

  if (input.held.paddle || isBoosting) {
    if (player.strokeCooldown <= 0) {
      player.strokeCooldown = isBoosting ? 0.24 : 0.36;
      if (sound && !isBoosting) sound.playPaddle('stroke');
      if (particles) {
        particles.emitWake(player.x - fwdX * 18, player.y - fwdY * 18, -fwdX * 85, -fwdY * 85);
      }
    }
  } else if (steer !== 0 && player.strokeCooldown <= 0) {
    player.strokeCooldown = 0.42;
    if (particles) {
      particles.emitWake(player.x - fwdX * 16, player.y - fwdY * 16, -fwdX * 50, -fwdY * 50);
    }
  }
}

/**
 * Reusable Canvas 2D top-down wooden canoe sprite renderer.
 * Zero per-frame object allocations; supports all animation states and screen DPR.
 */
export class PlayerRenderer {
  draw(ctx, canoe, timeSec) {
    const halfLen = canoe.length * 0.5;
    const halfBeam = canoe.width * 0.5;
    const speedRatio = Math.min(1.35, canoe.speed / 340);

    const isIdle = canoe.animState === AnimState.IDLE;
    const isPower = canoe.animState === AnimState.POWER_PADDLE || canoe.boostTimer > 0;
    const idleBob = isIdle ? Math.sin(timeSec * 2.4) * 0.025 : 0;
    const rockWave = Math.sin(timeSec * (isIdle ? 2.1 : 6.5)) * (isIdle ? 0.02 : 0.035);
    const totalRock = (canoe.rockAngle || 0) + rockWave;

    const stretch = (canoe.stretch || 1) + idleBob;
    const squash = (1 / Math.max(0.78, stretch)) * (1 - Math.abs(totalRock) * 0.22);

    ctx.save();
    ctx.translate(canoe.x, canoe.y);
    ctx.rotate(canoe.angle);

    // 1. Water wake behind and along the bow (in canoe local space before hull rock)
    this._drawWaterWake(ctx, halfLen, halfBeam, speedRatio, isPower, timeSec);

    ctx.scale(stretch, squash);
    ctx.translate(0, totalRock * 8);

    // 2. Natural water drop shadow
    ctx.save();
    ctx.translate(-3.5, 5.5);
    ctx.fillStyle = 'rgba(2, 16, 24, 0.34)';
    this._traceHull(ctx, halfLen, halfBeam);
    ctx.fill();
    ctx.restore();

    // 3. Outer wooden cedar hull
    const hullGrad = ctx.createLinearGradient(0, -halfBeam, 0, halfBeam);
    hullGrad.addColorStop(0, '#92400e');
    hullGrad.addColorStop(0.28, '#d97706');
    hullGrad.addColorStop(0.5, '#f59e0b');
    hullGrad.addColorStop(0.72, '#d97706');
    hullGrad.addColorStop(1, '#78350f');

    ctx.fillStyle = canoe.hitFlash > 0 ? '#ffffff' : hullGrad;
    this._traceHull(ctx, halfLen, halfBeam);
    ctx.fill();

    // Gunwale trim (subtle critical-hull warning pulse when <= 30%)
    const isCritHull = canoe.hull > 0 && canoe.hull <= 30 && canoe.hitFlash <= 0;
    const critPulse = isCritHull ? 0.5 + Math.sin(timeSec * 10) * 0.35 : 0;
    ctx.lineWidth = isCritHull ? 2.6 : 2;
    ctx.strokeStyle =
      canoe.hitFlash > 0
        ? '#fecaca'
        : isCritHull
          ? `rgba(248, 113, 113, ${critPulse.toFixed(2)})`
          : '#fde68a';
    ctx.stroke();

    // Outer dark waterline edge
    ctx.lineWidth = 1;
    ctx.strokeStyle = '#291003';
    ctx.stroke();

    // 4. Recessed wooden interior & floor planking
    ctx.fillStyle = canoe.hitFlash > 0 ? '#fee2e2' : '#451a03';
    this._traceHull(ctx, halfLen * 0.78, halfBeam * 0.68);
    ctx.fill();

    // Subtle interior wood plank lines
    if (canoe.hitFlash <= 0) {
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(-halfLen * 0.56, -2.5);
      ctx.lineTo(halfLen * 0.56, -2.5);
      ctx.moveTo(-halfLen * 0.56, 2.5);
      ctx.lineTo(halfLen * 0.56, 2.5);
      ctx.stroke();
    }

    // 5. Bow & stern deck caps + slatted wooden seats + center yoke
    ctx.fillStyle = '#b45309';
    ctx.beginPath();
    ctx.moveTo(halfLen * 0.94, 0);
    ctx.lineTo(halfLen * 0.68, -halfBeam * 0.44);
    ctx.lineTo(halfLen * 0.68, halfBeam * 0.44);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-halfLen * 0.94, 0);
    ctx.lineTo(-halfLen * 0.68, -halfBeam * 0.44);
    ctx.lineTo(-halfLen * 0.68, halfBeam * 0.44);
    ctx.closePath();
    ctx.fill();

    // Visible interior seating (front seat, center thwart, rear paddler seat)
    ctx.fillStyle = '#d6a66c';
    ctx.strokeStyle = '#291003';
    ctx.lineWidth = 1;
    ctx.fillRect(halfLen * 0.28, -halfBeam * 0.54, 5.5, halfBeam * 1.08);
    ctx.strokeRect(halfLen * 0.28, -halfBeam * 0.54, 5.5, halfBeam * 1.08);

    ctx.fillRect(-halfLen * 0.24, -halfBeam * 0.58, 6.5, halfBeam * 1.16);
    ctx.strokeRect(-halfLen * 0.24, -halfBeam * 0.58, 6.5, halfBeam * 1.16);

    // Center carrying thwart
    ctx.strokeStyle = '#e5be8a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, -halfBeam * 0.62);
    ctx.lineTo(4, halfBeam * 0.62);
    ctx.stroke();

    // 6. Two-dimensional paddle & paddler arms
    this._drawPaddleAndPaddler(ctx, canoe, halfBeam, isIdle, isPower);

    ctx.restore();
  }

  _drawWaterWake(ctx, halfLen, halfBeam, speedRatio, isPower, timeSec) {
    if (speedRatio < 0.08 && !isPower) return;

    const ripple = Math.sin(timeSec * (isPower ? 15 : 10)) * 1.8;
    const wakeLen = 14 + speedRatio * 24 + (isPower ? 12 : 0);
    const wakeAlpha = Math.min(0.75, 0.2 + speedRatio * 0.35 + (isPower ? 0.18 : 0));

    ctx.save();
    ctx.lineCap = 'round';

    // Bow V-wake lines
    ctx.strokeStyle = isPower
      ? `rgba(186, 230, 253, ${wakeAlpha.toFixed(2)})`
      : `rgba(224, 247, 250, ${wakeAlpha.toFixed(2)})`;
    ctx.lineWidth = isPower ? 2.8 : 2.1;

    ctx.beginPath();
    ctx.moveTo(halfLen - 2, 0);
    ctx.quadraticCurveTo(0, -halfBeam - 7 - speedRatio * 8 + ripple, -halfLen - wakeLen, -halfBeam - 13 * speedRatio - 5);
    ctx.moveTo(halfLen - 2, 0);
    ctx.quadraticCurveTo(0, halfBeam + 7 + speedRatio * 8 - ripple, -halfLen - wakeLen, halfBeam + 13 * speedRatio + 5);
    ctx.stroke();

    // Trailing stern ripple arcs behind canoe
    ctx.strokeStyle = isPower
      ? `rgba(253, 230, 138, ${(wakeAlpha * 0.7).toFixed(2)})`
      : `rgba(224, 247, 250, ${(wakeAlpha * 0.55).toFixed(2)})`;
    ctx.lineWidth = isPower ? 2.1 : 1.6;
    const drift = (timeSec * (isPower ? 30 : 22)) % 12;
    for (let r = 0; r < 2; r++) {
      const dist = halfLen + 8 + drift + r * 12;
      ctx.beginPath();
      ctx.arc(-dist, 0, 5 + r * 4 + speedRatio * 4, -0.75, 0.75);
      ctx.stroke();
    }

    if (isPower) {
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.moveTo(-halfLen - 2, -3);
      ctx.lineTo(-halfLen - 26 - ripple * 1.5, -6);
      ctx.moveTo(-halfLen - 2, 3);
      ctx.lineTo(-halfLen - 26 + ripple * 1.5, 6);
      ctx.stroke();
    }

    ctx.restore();
  }

  _drawPaddleAndPaddler(ctx, canoe, halfBeam, isIdle, isPower) {
    const side = canoe.paddleSide || 1;
    const strokeSin = Math.sin(canoe.strokePhase);
    const strokeAmp = isIdle ? 1.5 : isPower ? 15 : 12;
    const bladeX = isIdle ? 3 : strokeSin * strokeAmp - 1;
    const paddleOutY = isIdle ? side * (halfBeam + 3) : side * (halfBeam + 8);
    const gripTopX = isIdle ? 2 : bladeX * 0.35 + 4;
    const gripTopY = -side * 4.5;
    const gripLowX = isIdle ? 2.5 : bladeX * 0.65 + 1;
    const gripLowY = side * 4.5;

    // Subtle water dip ripple under paddle blade during stroke
    if (!isIdle && strokeSin < 0.2) {
      ctx.strokeStyle = isPower ? 'rgba(125, 211, 252, 0.65)' : 'rgba(224, 247, 250, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(bladeX - 2, paddleOutY + side * 2, 6.5 - strokeSin * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Paddler arms reaching toward paddle grips
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-2, -side * 5.2);
    ctx.lineTo(gripTopX, gripTopY);
    ctx.moveTo(-2, side * 5.2);
    ctx.lineTo(gripLowX, gripLowY);
    ctx.stroke();

    // Paddle wooden shaft
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(gripTopX + 2, gripTopY - side * 2);
    ctx.lineTo(bladeX - 2, paddleOutY);
    ctx.stroke();

    // Paddle blade
    ctx.fillStyle = isPower ? '#fbbf24' : '#d97706';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(bladeX - 3, paddleOutY + side * 2.5, 5.6, 2.5, -0.22 * side, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Paddler torso / red PFD lifejacket
    ctx.fillStyle = canoe.hitFlash > 0 ? '#fca5a5' : '#dc2626';
    ctx.beginPath();
    ctx.ellipse(-2.5, 0, 5.8, 7.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Helmet / cap facing forward (+X) so bow orientation is immediately legible
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0.5, 0, 4.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Forward helmet visor
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(3.5, 0, 2.2, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.fill();
  }

  _traceHull(ctx, halfLen, halfBeam) {
    ctx.beginPath();
    ctx.moveTo(halfLen, 0);
    ctx.bezierCurveTo(halfLen * 0.48, -halfBeam, -halfLen * 0.48, -halfBeam, -halfLen, 0);
    ctx.bezierCurveTo(-halfLen * 0.48, halfBeam, halfLen * 0.48, halfBeam, halfLen, 0);
    ctx.closePath();
  }
}

const sharedRenderer = new PlayerRenderer();

export function drawPlayerCanoe(ctx, canoe, timeSec) {
  sharedRenderer.draw(ctx, canoe, timeSec);
}
