/**
 * 2D Canoe Player Entity, Controls, Paddle Timing Mechanic, and Canvas 2D Sprite Renderer.
 */

export function createPlayer(startSample) {
  return {
    x: startSample.x,
    y: startSample.y,
    vx: 0,
    vy: 0,
    angle: startSample.angle,
    angularVel: 0,
    speed: 0,
    length: 56,
    width: 22,
    radius: 15,

    hull: 100,
    maxHull: 100,
    power: 100,
    maxPower: 100,

    // Paddle timing rhythm (0..1 cycle; sweet spot is 0.35..0.65)
    timingPhase: 0,
    timingCombo: 0,

    strokePhase: 0,
    strokeCooldown: 0,
    boostTimer: 0,
    hitFlash: 0,
    invulnTimer: 0,
    stretch: 1,

    sampleIndex: 4,
    progress: startSample.progress,
    score: 0,
    checkpointsCleared: 0,
    finished: false,
    capsized: false,
  };
}

export function isTimingSweetSpot(player) {
  return player.timingPhase >= 0.34 && player.timingPhase <= 0.66;
}

export function updatePlayerControls(player, input, dt, sound, particles, onTimingBoost) {
  if (player.finished || player.capsized) return;

  if (player.strokeCooldown > 0) player.strokeCooldown = Math.max(0, player.strokeCooldown - dt);
  if (player.boostTimer > 0) player.boostTimer = Math.max(0, player.boostTimer - dt);
  if (player.hitFlash > 0) player.hitFlash = Math.max(0, player.hitFlash - dt);
  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  player.stretch += (1 - player.stretch) * (1 - Math.exp(-10 * dt));

  // Advance paddle rhythm timing indicator
  player.timingPhase = (player.timingPhase + dt * 1.25) % 1;

  // Steering (A/Left, D/Right)
  const steer = (input.held.right ? 1 : 0) - (input.held.left ? 1 : 0);
  const speedScale = Math.max(0.65, Math.min(1.25, 0.65 + (player.speed / 350) * 0.55));
  player.angularVel += steer * 9.2 * speedScale * dt;
  player.angularVel *= Math.exp(-6.2 * dt);
  player.angle += player.angularVel * dt;

  const fwdX = Math.cos(player.angle);
  const fwdY = Math.sin(player.angle);

  // Power paddle (SPACE): burst surge when power meter has charge
  const powerActive = input.held.power && player.power > 5;
  if (input.justPressed.power && player.power >= 20) {
    const sweet = isTimingSweetSpot(player);
    const impulse = sweet ? 125 : 80;
    player.vx += fwdX * impulse;
    player.vy += fwdY * impulse;
    player.power = Math.max(0, player.power - 22);
    player.boostTimer = Math.max(player.boostTimer, sweet ? 0.9 : 0.45);
    player.stretch = 1.14;
    if (sweet) {
      player.timingCombo += 1;
      player.score += 25 * Math.min(4, player.timingCombo);
      if (onTimingBoost) onTimingBoost(player.timingCombo);
    } else {
      player.timingCombo = 0;
    }
    if (sound) sound.playPaddle(true);
    if (particles) {
      particles.emitSplash(player.x - fwdX * 16, player.y - fwdY * 16, 8, '#67e8f9');
    }
  }

  if (powerActive) {
    player.power = Math.max(0, player.power - 28 * dt);
    player.vx += fwdX * 320 * dt;
    player.vy += fwdY * 320 * dt;
  } else {
    player.power = Math.min(player.maxPower, player.power + 16 * dt);
  }

  // Forward paddle (W / Up)
  if (input.held.paddle || powerActive) {
    const thrust = powerActive ? 240 : 215;
    player.vx += fwdX * thrust * dt;
    player.vy += fwdY * thrust * dt;
    player.strokePhase += dt * (powerActive ? 15 : 10.5);

    if (player.strokeCooldown <= 0) {
      player.strokeCooldown = powerActive ? 0.24 : 0.34;
      if (sound) sound.playPaddle(powerActive);
      if (particles) {
        particles.emitWake(player.x - fwdX * 14, player.y - fwdY * 14, -fwdX * 85, -fwdY * 85);
      }
    }
  }

  // Rhythmic W tap timing bonus
  if (input.justPressed.paddle && player.strokeCooldown <= 0.18) {
    const sweet = isTimingSweetSpot(player);
    player.vx += fwdX * (sweet ? 54 : 30);
    player.vy += fwdY * (sweet ? 54 : 30);
    player.stretch = 1.08;
    if (sweet) {
      player.score += 15;
    }
  }
}

export function drawPlayerCanoe(ctx, canoe, timeSec) {
  ctx.save();
  ctx.translate(canoe.x, canoe.y);
  ctx.rotate(canoe.angle);

  const stretch = canoe.stretch || 1;
  const squash = 1 / Math.max(0.78, stretch);
  ctx.scale(stretch, squash);

  const halfLen = canoe.length * 0.5;
  const halfBeam = canoe.width * 0.5;
  const speedRatio = Math.min(1.3, canoe.speed / 340);

  // 2D bow wake ripples
  if (canoe.speed > 35) {
    const ripple = Math.sin(timeSec * 11) * 1.8;
    ctx.strokeStyle = `rgba(224, 247, 250, ${(0.25 + speedRatio * 0.25).toFixed(2)})`;
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(halfLen - 2, 0);
    ctx.quadraticCurveTo(0, -halfBeam - 9 - speedRatio * 9 + ripple, -halfLen - 16 * speedRatio, -halfBeam - 16 * speedRatio);
    ctx.moveTo(halfLen - 2, 0);
    ctx.quadraticCurveTo(0, halfBeam + 9 + speedRatio * 9 - ripple, -halfLen - 16 * speedRatio, halfBeam + 16 * speedRatio);
    ctx.stroke();
  }

  // Drop shadow
  ctx.save();
  ctx.translate(-3, 5);
  ctx.fillStyle = 'rgba(3, 15, 22, 0.34)';
  traceHull(ctx, halfLen, halfBeam);
  ctx.fill();
  ctx.restore();

  // Cedar hull
  const hullGrad = ctx.createLinearGradient(0, -halfBeam, 0, halfBeam);
  hullGrad.addColorStop(0, '#d97706');
  hullGrad.addColorStop(0.5, '#fef3c7');
  hullGrad.addColorStop(1, '#d97706');
  ctx.fillStyle = canoe.hitFlash > 0 ? '#ffffff' : hullGrad;
  traceHull(ctx, halfLen, halfBeam);
  ctx.fill();

  ctx.lineWidth = 2;
  ctx.strokeStyle = canoe.hitFlash > 0 ? '#fecaca' : '#1e293b';
  ctx.stroke();

  // Inner cockpit
  ctx.fillStyle = canoe.hitFlash > 0 ? '#fee2e2' : '#2c1810';
  traceHull(ctx, halfLen * 0.74, halfBeam * 0.64);
  ctx.fill();

  // Thwarts
  ctx.strokeStyle = '#d6a66c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(halfLen * 0.28, -halfBeam * 0.62);
  ctx.lineTo(halfLen * 0.28, halfBeam * 0.62);
  ctx.moveTo(-halfLen * 0.28, -halfBeam * 0.62);
  ctx.lineTo(-halfLen * 0.28, halfBeam * 0.62);
  ctx.stroke();

  // Animated paddle
  const strokeCycle = Math.sin(canoe.strokePhase);
  const side = Math.sin(canoe.strokePhase * 0.5) >= 0 ? 1 : -1;
  const bladeSweep = strokeCycle * 12;
  const paddleY = side * (halfBeam + 7);

  ctx.strokeStyle = '#fde68a';
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(4, -side * 3);
  ctx.lineTo(bladeSweep - 2, paddleY);
  ctx.stroke();

  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.ellipse(bladeSweep - 3, paddleY + side * 2.5, 5, 2.2, -0.2 * side, 0, Math.PI * 2);
  ctx.fill();

  // Paddler lifejacket & helmet
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.ellipse(-2, 0, 6, 6.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.arc(1, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.restore();
}

function traceHull(ctx, halfLen, halfBeam) {
  ctx.beginPath();
  ctx.moveTo(halfLen, 0);
  ctx.bezierCurveTo(halfLen * 0.45, -halfBeam, -halfLen * 0.45, -halfBeam, -halfLen, 0);
  ctx.bezierCurveTo(-halfLen * 0.45, halfBeam, halfLen * 0.45, halfBeam, halfLen, 0);
  ctx.closePath();
}
