/**
 * 2D Static Obstacles, Dynamic Hazards, Boost Currents, and Slalom Checkpoints.
 */

export function updateDynamicHazards(level, timeSec, dt = 0) {
  for (let i = 0; i < level.logs.length; i++) {
    const log = level.logs[i];
    const s = level.samples[log.sampleIndex];
    const currentScale = 0.85 + Math.min(0.45, Math.max(0, (s.current - 130) / 140));
    const freq = 0.92 * currentScale;
    const phase = timeSec * freq + log.driftPhase;
    const maxLat = Math.max(12, s.halfWidth - log.length * 0.36 - log.radius - 8);
    const rawLat = log.baseLateral + Math.sin(phase) * log.driftAmp;
    const lat = Math.max(-maxLat, Math.min(maxLat, rawLat));

    // Gentle longitudinal surge in the current paired with smooth lateral drift
    const surge = Math.cos(phase * 1.4) * (8 * currentScale);
    log.x = s.x + s.nx * lat + s.tx * surge;
    log.y = s.y + s.ny * lat + s.ty * surge;

    // Natural floating yaw coupling into drift direction & water turbulence
    const driftSlope = Math.cos(phase) * 0.24;
    const rockSway = Math.sin(timeSec * 0.85 + log.seed) * 0.16;
    log.angle = s.angle + driftSlope + rockSway;
  }

  if (dt > 0 && level.checkpoints) {
    for (let i = 0; i < level.checkpoints.length; i++) {
      const cp = level.checkpoints[i];
      if (cp._flashTimer > 0) {
        cp._flashTimer = Math.max(0, cp._flashTimer - dt);
      }
    }
  }
}

export function drawObstaclesAndHazards(ctx, level, minY, maxY, timeSec) {
  const theme = level.theme;

  // Dynamic hazard: Whirlpool eddies
  for (let i = 0; i < level.whirlpools.length; i++) {
    const w = level.whirlpools[i];
    if (w.y < minY || w.y > maxY) continue;
    drawWhirlpool(ctx, w, timeSec);
  }

  // Checkpoints (Level 2 dual objective)
  for (let i = 0; i < level.checkpoints.length; i++) {
    const cp = level.checkpoints[i];
    if (cp.cy < minY || cp.cy > maxY) continue;
    drawCheckpointGate(ctx, cp, timeSec);
  }

  // Static obstacles: River boulders
  for (let i = 0; i < level.rocks.length; i++) {
    const rock = level.rocks[i];
    if (rock.y < minY || rock.y > maxY) continue;
    drawRock(ctx, rock, theme, timeSec);
  }

  // Dynamic hazard: Drifting logs
  for (let i = 0; i < level.logs.length; i++) {
    const log = level.logs[i];
    if (log.y < minY || log.y > maxY) continue;
    drawLog(ctx, log, timeSec);
  }
}

function drawRock(ctx, rock, theme, timeSec) {
  ctx.save();
  ctx.translate(rock.x, rock.y);

  // Subtle upstream bow-wave & downstream eddy wake showing river flow around the boulder
  const pulse = 1 + Math.sin(timeSec * 4.2 + rock.seed) * 0.06;
  ctx.fillStyle = 'rgba(224, 247, 255, 0.34)';
  ctx.beginPath();
  ctx.arc(-1.5, 1.5, rock.radius * 1.24 * pulse, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(236, 254, 255, 0.56)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, -1, rock.radius * 1.18, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  // Submerged dark water rim + offset drop shadow for clear depth separation
  ctx.fillStyle = 'rgba(4, 24, 38, 0.38)';
  ctx.beginPath();
  ctx.arc(0, 1, rock.radius * 1.07, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = 'rgba(3, 18, 25, 0.36)';
  ctx.beginPath();
  ctx.arc(3.5, 4.5, rock.radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(rock.rotation);
  const pts = rock.points;
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
    else ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(-rock.radius * 0.28, -rock.radius * 0.28, 2, 0, 0, rock.radius * 1.1);
  grad.addColorStop(0, theme.rockHighlight);
  grad.addColorStop(0.62, theme.rockBase);
  grad.addColorStop(1, theme.rockShadow);
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = 2.2;
  ctx.strokeStyle = theme.rockOutline;
  ctx.stroke();

  // Crisp sunlit facet rim so boulders read clearly at high speed
  ctx.strokeStyle = 'rgba(241, 245, 249, 0.34)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(-rock.radius * 0.12, -rock.radius * 0.12, rock.radius * 0.68, Math.PI * 1.05, Math.PI * 1.75);
  ctx.stroke();

  if (rock.hasMoss) {
    ctx.fillStyle = theme.rockAccent;
    ctx.beginPath();
    ctx.ellipse(-rock.radius * 0.16, -rock.radius * 0.14, rock.radius * 0.4, rock.radius * 0.26, 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLog(ctx, log, timeSec) {
  ctx.save();
  ctx.translate(log.x, log.y);
  ctx.rotate(log.angle);

  const halfL = log.length * 0.5;
  const halfW = log.radius;
  const shimmer = Math.sin(timeSec * 3.8 + log.seed) * 1.4;

  // Floating bow-ripple & downstream foam wisps around drifting timber
  ctx.strokeStyle = 'rgba(224, 247, 250, 0.44)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-halfL - 4, -halfW - 3 - shimmer * 0.3, log.length + 8, log.radius * 2 + 6, halfW + 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(240, 252, 255, 0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-halfL - 10, -halfW * 0.65);
  ctx.lineTo(-halfL - 3, -halfW * 0.25);
  ctx.moveTo(-halfL - 12, halfW * 0.65);
  ctx.lineTo(-halfL - 3, halfW * 0.25);
  ctx.stroke();

  ctx.fillStyle = 'rgba(4, 15, 22, 0.34)';
  ctx.beginPath();
  ctx.roundRect(-halfL + 3, -halfW + 4, log.length, log.radius * 2, halfW);
  ctx.fill();

  const bark = ctx.createLinearGradient(0, -halfW, 0, halfW);
  bark.addColorStop(0, '#78350f');
  bark.addColorStop(0.5, '#92400e');
  bark.addColorStop(1, '#451a03');
  ctx.fillStyle = bark;
  ctx.beginPath();
  ctx.roundRect(-halfL, -halfW, log.length, log.radius * 2, halfW);
  ctx.fill();

  ctx.strokeStyle = '#291003';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.ellipse(halfL - 3, 0, 3, halfW * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWhirlpool(ctx, eddy, timeSec) {
  ctx.save();
  ctx.translate(eddy.x, eddy.y);

  const dir = eddy.clockwise ? 1 : -1;
  const active = eddy._activeFactor || 0;

  // Subtle dark vortex basin + outer pull-boundary eddy ring (pulses brighter when pulling canoe)
  ctx.fillStyle = active > 0.02 ? 'rgba(6, 36, 56, 0.34)' : 'rgba(4, 24, 38, 0.24)';
  ctx.beginPath();
  ctx.arc(0, 0, eddy.radius * 0.94, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(timeSec * (2.5 + active * 0.7) * dir);

  ctx.strokeStyle = active > 0.02 ? 'rgba(125, 211, 252, 0.85)' : 'rgba(103, 232, 249, 0.48)';
  ctx.lineWidth = 2 + active * 1.1;
  ctx.setLineDash([9, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, eddy.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Concentric circular foam rings communicating vortex pull
  ctx.strokeStyle = active > 0.02 ? 'rgba(240, 252, 255, 0.56)' : 'rgba(224, 247, 255, 0.34)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, eddy.radius * 0.72, 0.2, Math.PI * 1.45);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, eddy.radius * 0.48, Math.PI * 0.7, Math.PI * 1.9);
  ctx.stroke();

  for (let arm = 0; arm < 3; arm++) {
    ctx.save();
    ctx.rotate((arm * Math.PI * 2) / 3);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.74)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let t = 0.15; t <= 1; t += 0.08) {
      const r = t * eddy.radius * 0.86;
      const a = t * 2.6 * dir;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (t <= 0.2) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Circulating outer and mid-vortex foam droplets along each spiral arm
    const dropR = eddy.radius * 0.78;
    const dropA = 2.1 * dir;
    ctx.fillStyle = 'rgba(240, 252, 255, 0.84)';
    ctx.beginPath();
    ctx.arc(Math.cos(dropA) * dropR, Math.sin(dropA) * dropR, 2.4, 0, Math.PI * 2);
    ctx.fill();

    const innerR = eddy.radius * 0.45;
    const innerA = 1.15 * dir;
    ctx.fillStyle = 'rgba(186, 230, 253, 0.78)';
    ctx.beginPath();
    ctx.arc(Math.cos(innerA) * innerR, Math.sin(innerA) * innerR, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(2, 18, 30, 0.84)';
  ctx.beginPath();
  ctx.arc(0, 0, eddy.radius * 0.23, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = active > 0.02 ? 'rgba(186, 230, 253, 0.9)' : 'rgba(125, 211, 252, 0.6)';
  ctx.lineWidth = 1.4 + active * 0.6;
  ctx.stroke();
  ctx.restore();
}

function drawCheckpointGate(ctx, cp, timeSec) {
  ctx.save();
  const flash = cp._flashTimer || 0;

  if (!cp.cleared) {
    const pulse = 0.16 + Math.sin(timeSec * 5 + cp.id) * 0.06;
    ctx.strokeStyle = `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 14;
    ctx.beginPath();
    ctx.moveTo(cp.left.x, cp.left.y);
    ctx.lineTo(cp.right.x, cp.right.y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(251, 191, 36, 0.82)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.moveTo(cp.left.x, cp.left.y);
    ctx.lineTo(cp.right.x, cp.right.y);
    ctx.stroke();
    ctx.setLineDash([]);
  } else {
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.88)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(cp.left.x, cp.left.y);
    ctx.lineTo(cp.right.x, cp.right.y);
    ctx.stroke();

    if (flash > 0) {
      const progress = 1 - flash / 0.85;
      const ringRadius = 18 + progress * 34;
      ctx.strokeStyle = `rgba(110, 231, 183, ${(flash * 0.95).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cp.cx, cp.cy, ringRadius, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawCheckpointBuoy(ctx, cp.left, cp.cleared, timeSec);
  drawCheckpointBuoy(ctx, cp.right, cp.cleared, timeSec);

  // Compact centered gate badge so collection state (number vs check) reads clearly
  ctx.fillStyle = cp.cleared ? 'rgba(6, 78, 59, 0.9)' : 'rgba(15, 23, 42, 0.82)';
  ctx.strokeStyle = cp.cleared ? '#34d399' : '#fbbf24';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cp.cx, cp.cy, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = cp.cleared ? '#6ee7b7' : '#fef3c7';
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cp.cleared ? '✓' : String(cp.id + 1), cp.cx, cp.cy + 0.5);

  ctx.restore();
}

function drawCheckpointBuoy(ctx, pt, cleared, timeSec) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.arc(pt.x + 2, pt.y + 3, 9, 0, Math.PI * 2);
  ctx.fill();

  if (!cleared) {
    const waveR = 11 + Math.sin(timeSec * 4.2) * 1.6;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, waveR, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.fillStyle = cleared ? '#10b981' : '#f59e0b';
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}

export function drawNextCheckpointGuide(ctx, player, level, timeSec) {
  if (!level.checkpoints || level.checkpoints.length === 0) return;
  let target = null;
  let bestDistSq = Infinity;
  for (let i = 0; i < level.checkpoints.length; i++) {
    const cp = level.checkpoints[i];
    if (cp.cleared) continue;
    const dx = cp.cx - player.x;
    const dy = cp.cy - player.y;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      target = cp;
    }
  }
  if (!target || bestDistSq < 92 * 92) return;

  const angle = Math.atan2(target.cy - player.y, target.cx - player.x);
  const pulse = 44 + Math.sin(timeSec * 5.2) * 3;
  const gx = player.x + Math.cos(angle) * pulse;
  const gy = player.y + Math.sin(angle) * pulse;

  ctx.save();
  ctx.translate(gx, gy);
  ctx.rotate(angle);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = '#fbbf24';
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(8, 0);
  ctx.lineTo(-5, -5.5);
  ctx.lineTo(-2.5, 0);
  ctx.lineTo(-5, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}
