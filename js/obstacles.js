/**
 * 2D Static Obstacles, Dynamic Hazards, Boost Currents, and Slalom Checkpoints.
 */

export function updateDynamicHazards(level, timeSec) {
  for (let i = 0; i < level.logs.length; i++) {
    const log = level.logs[i];
    const s = level.samples[log.sampleIndex];
    const lat = log.baseLateral + Math.sin(timeSec * 1.15 + log.driftPhase) * log.driftAmp;
    log.x = s.x + s.nx * lat;
    log.y = s.y + s.ny * lat;
    log.angle = s.angle + Math.sin(timeSec * 0.9 + log.driftPhase) * 0.35;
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
  const shimmer = Math.sin(timeSec * 3.8 + log.seed) * 1.3;

  ctx.strokeStyle = 'rgba(224, 247, 250, 0.4)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-halfL - 4, -halfW - 3 - shimmer * 0.3, log.length + 8, log.radius * 2 + 6, halfW + 2);
  ctx.stroke();

  ctx.fillStyle = 'rgba(4, 15, 22, 0.32)';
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

  // Subtle dark vortex basin + outer pull-boundary eddy ring
  ctx.fillStyle = 'rgba(4, 24, 38, 0.24)';
  ctx.beginPath();
  ctx.arc(0, 0, eddy.radius * 0.94, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(timeSec * 2.5 * dir);

  ctx.strokeStyle = 'rgba(103, 232, 249, 0.48)';
  ctx.lineWidth = 2;
  ctx.setLineDash([9, 8]);
  ctx.beginPath();
  ctx.arc(0, 0, eddy.radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Concentric circular foam rings communicating vortex pull
  ctx.strokeStyle = 'rgba(224, 247, 255, 0.34)';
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
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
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

    // Small foam droplet orbiting along the outer spiral arm
    const dropR = eddy.radius * 0.78;
    const dropA = 2.1 * dir;
    ctx.fillStyle = 'rgba(240, 252, 255, 0.8)';
    ctx.beginPath();
    ctx.arc(Math.cos(dropA) * dropR, Math.sin(dropA) * dropR, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = 'rgba(2, 18, 30, 0.84)';
  ctx.beginPath();
  ctx.arc(0, 0, eddy.radius * 0.23, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(125, 211, 252, 0.6)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function drawCheckpointGate(ctx, cp, timeSec) {
  ctx.save();
  ctx.strokeStyle = cp.cleared ? 'rgba(16, 185, 129, 0.85)' : 'rgba(251, 191, 36, 0.7)';
  ctx.lineWidth = cp.cleared ? 3 : 2;
  ctx.setLineDash([7, 7]);
  ctx.beginPath();
  ctx.moveTo(cp.left.x, cp.left.y);
  ctx.lineTo(cp.right.x, cp.right.y);
  ctx.stroke();
  ctx.setLineDash([]);

  if (!cp.cleared) {
    const pulse = 0.14 + Math.sin(timeSec * 5) * 0.05;
    ctx.strokeStyle = `rgba(251, 191, 36, ${pulse.toFixed(2)})`;
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(cp.left.x, cp.left.y);
    ctx.lineTo(cp.right.x, cp.right.y);
    ctx.stroke();
  }

  drawCheckpointBuoy(ctx, cp.left, cp.cleared);
  drawCheckpointBuoy(ctx, cp.right, cp.cleared);
  ctx.restore();
}

function drawCheckpointBuoy(ctx, pt, cleared) {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  ctx.beginPath();
  ctx.arc(pt.x + 2, pt.y + 3, 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = cleared ? '#10b981' : '#f59e0b';
  ctx.beginPath();
  ctx.arc(pt.x, pt.y, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}
