/**
 * 2D Hydrodynamic Physics, Collision Detection, and Pooled Water Particles.
 */

import { MOVEMENT_CONFIG } from './player.js';
import { locateOnRiver, projectPointToRiverBank } from './river.js';

const bankProjScratch = { lateral: 0, nx: 1, ny: 0, halfWidth: 120, angle: 0 };

export function createParticlePool(capacity = 320) {
  const pool = new Array(capacity);
  for (let i = 0; i < capacity; i++) {
    pool[i] = {
      active: false,
      kind: 'bubble',
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      grow: 3.5,
      life: 0,
      maxLife: 0.5,
      color: '#e0f2fe',
    };
  }
  let cursor = 0;

  const spawn = (kind, x, y, vx, vy, size, grow, life, color) => {
    const p = pool[cursor];
    cursor = (cursor + 1) % capacity;
    p.active = true;
    p.kind = kind;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.grow = grow;
    p.life = life;
    p.maxLife = life;
    p.color = color;
  };

  return {
    clear() {
      for (let i = 0; i < capacity; i++) pool[i].active = false;
    },
    emitWake(x, y, vx, vy, color = 'rgba(224, 247, 250, 0.72)') {
      spawn(
        'bubble',
        x + (Math.random() - 0.5) * 6,
        y + (Math.random() - 0.5) * 6,
        vx * 0.14 + (Math.random() - 0.5) * 20,
        vy * 0.14 + (Math.random() - 0.5) * 20,
        3.0 + Math.random() * 2,
        4.0,
        0.46,
        color
      );
    },
    emitSplash(x, y, count = 12, color = '#e0f2fe') {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 45 + Math.random() * 135;
        const kind = i % 3 === 0 ? 'bubble' : 'droplet';
        spawn(
          kind,
          x + Math.cos(a) * 3,
          y + Math.sin(a) * 3,
          Math.cos(a) * spd,
          Math.sin(a) * spd,
          kind === 'droplet' ? 2.2 + Math.random() * 1.8 : 2.8 + Math.random() * 2.5,
          kind === 'droplet' ? -1.4 : 3.2,
          0.38 + Math.random() * 0.1,
          color
        );
      }
    },
    emitRipple(x, y, color = 'rgba(224, 247, 250, 0.8)', size = 8, life = 0.42) {
      spawn('ring', x, y, 0, 0, size, 36, life, color);
    },
    emitSpark(x, y, count = 8, color = '#fde68a') {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 55 + Math.random() * 110;
        spawn(
          'spark',
          x,
          y,
          Math.cos(a) * spd,
          Math.sin(a) * spd,
          2.2 + Math.random() * 1.6,
          -2.4,
          0.34 + Math.random() * 0.12,
          color
        );
      }
    },
    update(dt) {
      for (let i = 0; i < capacity; i++) {
        const p = pool[i];
        if (!p.active) continue;
        p.life -= dt;
        if (p.life <= 0) {
          p.active = false;
          continue;
        }
        const damp = Math.exp(-3.2 * dt);
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.size = Math.max(0.6, p.size + p.grow * dt);
      }
    },
    draw(ctx, minX = -Infinity, maxX = Infinity, minY = -Infinity, maxY = Infinity) {
      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < capacity; i++) {
        const p = pool[i];
        if (!p.active) continue;
        if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) continue;
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        if (p.kind === 'ring') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.8 * alpha + 0.6;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.stroke();
        } else if (p.kind === 'droplet') {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * 0.85;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.032, p.y - p.vy * 0.032);
          ctx.stroke();
        } else {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    },
  };
}

function pointToSegmentDistSq(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const apx = px - ax;
  const apy = py - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq <= 0.0001) return apx * apx + apy * apy;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby) / lenSq));
  const dx = px - (ax + abx * t);
  const dy = py - (ay + aby * t);
  return dx * dx + dy * dy;
}

function smoothZoneEdge(t, edge) {
  if (t <= 1 - edge) return 1;
  const k = Math.max(0, Math.min(1, (1 - t) / edge));
  return k * k * (3 - 2 * k);
}

export function stepPhysics(player, level, dt, sound, particles, callbacks) {
  const loc = locateOnRiver(level.samples, player.x, player.y, player.sampleIndex);
  player.sampleIndex = loc.index;
  player.progress = loc.sample.progress;

  const fwdX = Math.cos(player.angle);
  const fwdY = Math.sin(player.angle);
  const rightX = -fwdY;
  const rightY = fwdX;

  // Base river water current + smooth current-zone flow contribution
  let flowX = loc.sample.tx * loc.sample.current * 0.85;
  let flowY = loc.sample.ty * loc.sample.current * 0.85;

  let maxZoneWeight = 0;
  let domZone = null;
  let downstreamBoostHeadroom = 0;

  if (level.currentZones) {
    for (let i = 0; i < level.currentZones.length; i++) {
      const z = level.currentZones[i];
      const dx = player.x - z.x;
      const dy = player.y - z.y;
      const along = dx * z.dirX + dy * z.dirY;
      const across = -dx * z.dirY + dy * z.dirX;
      const u = Math.abs(along) / (z.length * 0.5);
      const v = Math.abs(across) / (z.width * 0.5);
      if (u < 1 && v < 1) {
        const weight = smoothZoneEdge(u, 0.28) * smoothZoneEdge(v, 0.25);
        if (weight > 0.001) {
          const zoneFlow = z.force * 0.82 * weight;
          flowX += z.dirX * zoneFlow;
          flowY += z.dirY * zoneFlow;

          if (weight > maxZoneWeight) {
            maxZoneWeight = weight;
            domZone = z;
          }

          const align = fwdX * z.dirX + fwdY * z.dirY;
          if (align > 0.15) {
            downstreamBoostHeadroom = Math.max(
              downstreamBoostHeadroom,
              65 * weight * Math.min(1, align)
            );
          }

          if (weight >= 0.28 && !z._rewarded) {
            z._rewarded = true;
            if (align > -0.2) {
              player.score += 50;
            }
            particles.emitSplash(player.x, player.y, 7, '#7dd3fc');
            particles.emitRipple(player.x, player.y, 'rgba(125, 211, 252, 0.7)', 10, 0.42);
          }
        }
      }
    }
  }

  // Non-repeating HUD & audio feedback when entering/switching/leaving meaningful current condition
  if (domZone && maxZoneWeight >= 0.28) {
    const align = fwdX * domZone.dirX + fwdY * domZone.dirY;
    const nextCond = align >= 0.72 ? 'boost' : align <= -0.72 ? 'against' : 'cross';
    if (player.currentCondition !== nextCond) {
      player.currentCondition = nextCond;
      if (sound && sound.playCurrentZone) sound.playCurrentZone(nextCond);
      if (callbacks.onCurrentChange) callbacks.onCurrentChange(nextCond, domZone);
    }
  } else if (maxZoneWeight < 0.14 && player.currentCondition !== 'none') {
    player.currentCondition = 'none';
    if (callbacks.onCurrentChange) callbacks.onCurrentChange('none', null);
  }

  // Frame-rate-independent hydrodynamic drag relative to total local water flow
  const relVx = player.vx - flowX;
  const relVy = player.vy - flowY;

  const fwdRel = relVx * fwdX + relVy * fwdY;
  const latRel = relVx * rightX + relVy * rightY;

  const fwdDamped = fwdRel * Math.exp(-MOVEMENT_CONFIG.waterDragLongitudinal * dt);
  const latDamped = latRel * Math.exp(-MOVEMENT_CONFIG.waterDragLateral * dt);

  // Subtle keel carving when moving forward through the water
  const carvedFwd =
    fwdDamped > 15 ? fwdDamped + Math.abs(latRel - latDamped) * 0.14 : fwdDamped;

  player.vx = flowX + fwdX * carvedFwd + rightX * latDamped;
  player.vy = flowY + fwdY * carvedFwd + rightY * latDamped;

  // Dynamic hazard: Whirlpool eddies (smooth radial pull increasing near center; escapable via paddle/boost)
  let inWhirlpool = false;
  let maxWhirlpoolPull = 0;
  for (let i = 0; i < level.whirlpools.length; i++) {
    const eddy = level.whirlpools[i];
    const dx = eddy.x - player.x;
    const dy = eddy.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < eddy.radius) {
      const norm = 1 - dist / eddy.radius;
      const pull = norm * norm * (0.45 + 0.55 * norm);
      eddy._activeFactor = Math.max(0.18, pull);
      inWhirlpool = true;
      if (pull > maxWhirlpoolPull) maxWhirlpoolPull = pull;

      if (dist > 0.5) {
        const nx = dx / dist;
        const ny = dy / dist;
        const tx = eddy.clockwise ? -ny : ny;
        const ty = eddy.clockwise ? nx : -nx;
        const radialBlend = Math.min(1, dist / 10);
        player.vx += (nx * 115 * radialBlend + tx * eddy.strength) * pull * dt;
        player.vy += (ny * 115 * radialBlend + ty * eddy.strength) * pull * dt;
      }
      player.angularVel += (eddy.clockwise ? 1 : -1) * 2.35 * pull * dt;
    } else {
      eddy._activeFactor = 0;
    }
  }

  if (inWhirlpool) {
    if (!player.inWhirlpool) {
      player.inWhirlpool = true;
      player.whirlpoolFxTimer = 0;
      particles.emitSplash(player.x, player.y, 8, '#67e8f9');
      particles.emitRipple(player.x, player.y, 'rgba(103, 232, 249, 0.85)', 12, 0.45);
      if (sound && sound.playWhirlpool) sound.playWhirlpool(true);
      if (callbacks.onWhirlpoolEnter) callbacks.onWhirlpoolEnter(maxWhirlpoolPull);
    }
    player.whirlpoolFxTimer = (player.whirlpoolFxTimer || 0) - dt;
    if (player.whirlpoolFxTimer <= 0) {
      player.whirlpoolFxTimer = 0.1;
      particles.emitWake(player.x, player.y, -player.vx * 0.35, -player.vy * 0.35, 'rgba(125, 211, 252, 0.72)');
    }
  } else if (player.inWhirlpool) {
    player.inWhirlpool = false;
    particles.emitRipple(player.x, player.y, 'rgba(167, 243, 208, 0.75)', 10, 0.36);
    if (sound && sound.playWhirlpool) sound.playWhirlpool(false);
    if (callbacks.onWhirlpoolExit) callbacks.onWhirlpoolExit();
  }

  // Clamp velocity to configurable maximum speed (with smooth boost/current headroom)
  const capSpeed =
    (player.boostTimer > 0 ? MOVEMENT_CONFIG.boostMaxSpeed : MOVEMENT_CONFIG.maxSpeed) +
    downstreamBoostHeadroom;
  const curSpeed = Math.hypot(player.vx, player.vy);
  if (curSpeed > capSpeed) {
    const s = capSpeed / curSpeed;
    player.vx *= s;
    player.vy *= s;
    player.speed = capSpeed;
  } else {
    player.speed = curSpeed;
  }

  const hullEndOff = player.hullEndOffset || 18.5;
  const hullEndRad = player.hullEndRadius || 6.8;

  // Sub-step high-speed motion so bow/stern never tunnel past narrow obstacles or banks
  const frameMove = curSpeed * dt;
  const subSteps = frameMove > 9 ? Math.min(4, Math.ceil(frameMove / 9)) : 1;
  const subDt = dt / subSteps;

  let bankResponded = false;
  let rockResponded = false;
  let logResponded = false;

  for (let step = 0; step < subSteps; step++) {
    player.x += player.vx * subDt;
    player.y += player.vy * subDt;

    // Re-locate on river spline when substepping to stay accurate on sharp bends
    const subLoc =
      step === 0 ? loc : locateOnRiver(level.samples, player.x, player.y, player.sampleIndex);
    player.sampleIndex = subLoc.index;
    player.progress = subLoc.sample.progress;

    // Slalom Checkpoints (checked per substep across bow/mid/stern so fast canoes never skip gates)
    for (let i = 0; i < level.checkpoints.length; i++) {
      const cp = level.checkpoints[i];
      if (cp.cleared) continue;

      let crossed = false;
      for (let p = -1; p <= 1; p++) {
        const hx = player.x + fwdX * (p * hullEndOff);
        const hy = player.y + fwdY * (p * hullEndOff);
        if (pointToSegmentDistSq(hx, hy, cp.left.x, cp.left.y, cp.right.x, cp.right.y) < 28 * 28) {
          crossed = true;
          break;
        }
      }

      if (crossed) {
        cp.cleared = true;
        cp.missed = false;
        cp._flashTimer = 0.85;
        player.checkpointsCleared += 1;
        player.score += 150;
        if (player.boostCooldown > 0) {
          player.boostCooldown = Math.max(
            0,
            player.boostCooldown - MOVEMENT_CONFIG.boostCooldown * 0.3
          );
        }
        player.power =
          player.boostCooldown > 0
            ? Math.max(
                0,
                Math.min(100, (1 - player.boostCooldown / MOVEMENT_CONFIG.boostCooldown) * 100)
              )
            : player.maxPower;
        sound.playCheckpoint();
        particles.emitSplash(cp.cx, cp.cy, 15, '#34d399');
        particles.emitSpark(cp.cx, cp.cy, 10, '#fde68a');
        particles.emitRipple(cp.cx, cp.cy, 'rgba(110, 231, 183, 0.9)', 14, 0.5);
        if (callbacks.onCheckpoint) {
          callbacks.onCheckpoint(
            player.checkpointsCleared,
            level.requiredCheckpoints || level.checkpoints.length,
            cp.id + 1
          );
        }
      }
    }

    // 1. Static obstacles: Boulders (multi-point rotation-aware capsule resolution)
    for (let i = 0; i < level.rocks.length; i++) {
      const rock = level.rocks[i];
      const quickDist = rock.radius + hullEndOff + player.radius + 2;
      const qdx = player.x - rock.x;
      const qdy = player.y - rock.y;
      if (qdx * qdx + qdy * qdy > quickDist * quickDist) continue;

      let deepestPen = 0;
      let hitNx = 0;
      let hitNy = 0;
      let hitP = 0;

      for (let p = -1; p <= 1; p++) {
        const hx = player.x + fwdX * (p * hullEndOff);
        const hy = player.y + fwdY * (p * hullEndOff);
        const hRad = p === 0 ? player.radius : hullEndRad;
        let dx = hx - rock.x;
        let dy = hy - rock.y;
        const minDist = rock.radius + hRad;
        let dSq = dx * dx + dy * dy;
        if (dSq < minDist * minDist) {
          if (dSq <= 0.0001) {
            dx = -fwdX || subLoc.sample.nx;
            dy = -fwdY || subLoc.sample.ny;
            dSq = dx * dx + dy * dy;
          }
          const dist = Math.sqrt(dSq);
          const pen = minDist - dist;
          const nx = dx / dist;
          const ny = dy / dist;
          player.x += nx * pen;
          player.y += ny * pen;
          if (pen > deepestPen) {
            deepestPen = pen;
            hitNx = nx;
            hitNy = ny;
            hitP = p;
          }
        }
      }

      if (deepestPen > 0) {
        rockResponded = resolveObstacleBounce(
          player,
          hitNx,
          hitNy,
          hitP,
          fwdX,
          fwdY,
          subLoc.sample,
          rockResponded,
          {
            kind: 'rock',
            restitutionHigh: 0.22,
            minGlanceSpeed: 55,
            glanceBase: 48,
            glanceFactor: 0.5,
            yawScale: 0.016,
            yawMax: 2.6,
            yawMinSpeed: 42,
            dmgThreshold: 42,
            dmgMin: 6,
            dmgMax: 18,
            dmgFactor: 0.062,
            shakeStrength: 0.6,
            splashColor: '#e0f2fe',
            rippleColor: 'rgba(248, 250, 252, 0.78)',
            rippleRadius: 9,
            rippleDuration: 0.38,
            splashCount: 12,
            minorSoundStrength: 0.42,
            useSampleFallback: true,
          },
          sound,
          particles,
          callbacks.onImpact
        );
      }
    }

    // 2. Dynamic hazards: Drifting logs (multi-point capsule vs log segment)
    for (let i = 0; i < level.logs.length; i++) {
      const log = level.logs[i];
      const quickDist = log.length * 0.5 + hullEndOff + player.radius + 2;
      const qdx = player.x - log.x;
      const qdy = player.y - log.y;
      if (qdx * qdx + qdy * qdy > quickDist * quickDist) continue;

      const cos = Math.cos(log.angle);
      const sin = Math.sin(log.angle);
      const span = log.length * 0.38;

      let deepestPen = 0;
      let hitNx = 0;
      let hitNy = 0;
      let hitP = 0;

      for (let p = -1; p <= 1; p++) {
        const hx = player.x + fwdX * (p * hullEndOff);
        const hy = player.y + fwdY * (p * hullEndOff);
        const hRad = p === 0 ? player.radius : hullEndRad;
        const proj = Math.max(-span, Math.min(span, (hx - log.x) * cos + (hy - log.y) * sin));
        const cx = log.x + cos * proj;
        const cy = log.y + sin * proj;
        let dx = hx - cx;
        let dy = hy - cy;
        const minDist = log.radius + hRad;
        let dSq = dx * dx + dy * dy;
        if (dSq < minDist * minDist) {
          if (dSq <= 0.0001) {
            dx = -sin;
            dy = cos;
            dSq = 1;
          }
          const dist = Math.sqrt(dSq);
          const pen = minDist - dist;
          const nx = dx / dist;
          const ny = dy / dist;
          player.x += nx * pen;
          player.y += ny * pen;
          if (pen > deepestPen) {
            deepestPen = pen;
            hitNx = nx;
            hitNy = ny;
            hitP = p;
          }
        }
      }

      if (deepestPen > 0) {
        logResponded = resolveObstacleBounce(
          player,
          hitNx,
          hitNy,
          hitP,
          fwdX,
          fwdY,
          subLoc.sample,
          logResponded,
          {
            kind: 'log',
            restitutionHigh: 0.2,
            minGlanceSpeed: 42,
            glanceBase: 36,
            glanceFactor: 0.4,
            yawScale: 0.012,
            yawMax: 2.2,
            yawMinSpeed: 32,
            dmgThreshold: 40,
            dmgMin: 8,
            dmgMax: 13,
            dmgFactor: 0.048,
            shakeStrength: 0.45,
            splashColor: '#fde68a',
            rippleColor: 'rgba(253, 230, 138, 0.75)',
            rippleRadius: 9,
            rippleDuration: 0.36,
            splashCount: 10,
            minorSoundStrength: 0.45,
            useSampleFallback: false,
          },
          sound,
          particles,
          callbacks.onImpact
        );
      }
    }

    // 3. Continuous Bend-Aware River Bank Containment (resolved last so canoe always stays inside river)
    let maxBankExcess = 0;
    let bankOutNx = 0;
    let bankOutNy = 0;
    let bankAngle = subLoc.sample.angle;
    let bankHitP = 0;

    for (let p = -1; p <= 1; p++) {
      const px = player.x + fwdX * (p * hullEndOff);
      const py = player.y + fwdY * (p * hullEndOff);
      const ptRad = p === 0 ? player.radius : hullEndRad;
      const proj = projectPointToRiverBank(level.samples, px, py, subLoc.index, bankProjScratch);
      const maxPtLat = proj.halfWidth - ptRad;
      if (Math.abs(proj.lateral) > maxPtLat) {
        const sign = Math.sign(proj.lateral);
        const excess = Math.abs(proj.lateral) - maxPtLat;
        player.x -= proj.nx * sign * excess;
        player.y -= proj.ny * sign * excess;
        if (excess > maxBankExcess) {
          maxBankExcess = excess;
          bankOutNx = proj.nx * sign;
          bankOutNy = proj.ny * sign;
          bankAngle = proj.angle;
          bankHitP = p;
        }
      }
    }

    if (maxBankExcess > 0) {
      const outVel = player.vx * bankOutNx + player.vy * bankOutNy;
      if (outVel > 0) {
        // Gentle bank cushion & smooth sliding along bank without destroying downstream flow
        player.vx -= bankOutNx * outVel * 1.12;
        player.vy -= bankOutNy * outVel * 1.12;
        if (!bankResponded) {
          player.vx *= 0.93;
          player.vy *= 0.93;
          // Guide bow/stern gently back parallel to channel on angled bank scrapes
          if (bankHitP !== 0) {
            const angleDiff = Math.atan2(Math.sin(bankAngle - player.angle), Math.cos(bankAngle - player.angle));
            player.angularVel += angleDiff * Math.min(2.4, outVel * 0.014);
          }
          if (outVel > 125 && player.invulnTimer <= 0) {
            particles.emitSplash(player.x + bankOutNx * 8, player.y + bankOutNy * 8, 9, '#cbd5e1');
            applyHullDamage(player, 5, 0.22, 'bank', sound, particles, callbacks.onImpact);
          } else if (outVel > 60) {
            if (sound.playCollision) sound.playCollision('bank', 0.38);
            else sound.playHit(0.35);
            particles.emitSplash(player.x + bankOutNx * 8, player.y + bankOutNy * 8, 5, '#e0f2fe');
          }
          bankResponded = true;
        }
      }
    }
  }

  player.speed = Math.hypot(player.vx, player.vy);
}

function resolveObstacleBounce(
  player,
  hitNx,
  hitNy,
  hitP,
  fwdX,
  fwdY,
  sample,
  alreadyResponded,
  cfg,
  sound,
  particles,
  onImpact
) {
  const vn = player.vx * hitNx + player.vy * hitNy;
  if (vn >= 0) return alreadyResponded;

  const restitution = vn < -40 ? cfg.restitutionHigh : 0.02;
  player.vx -= (1 + restitution) * vn * hitNx;
  player.vy -= (1 + restitution) * vn * hitNy;
  if (alreadyResponded) return true;

  const tx = -hitNy;
  const ty = hitNx;
  const vt = player.vx * tx + player.vy * ty;
  if (vn < -35) {
    player.vx -= vt * 0.08 * tx;
    player.vy -= vt * 0.08 * ty;
  }

  const torqueCross = fwdX * hitNy - fwdY * hitNx;
  if (hitP !== 0) {
    const yawDir =
      cfg.useSampleFallback && Math.abs(torqueCross) <= 0.02
        ? (sample.nx * tx + sample.ny * ty >= 0 ? -1 : 1) * 0.12
        : torqueCross;
    player.angularVel += hitP * yawDir * Math.min(cfg.yawMax, Math.max(Math.abs(vn), cfg.yawMinSpeed) * cfg.yawScale);
  }

  if (Math.abs(vt) < cfg.minGlanceSpeed) {
    let glanceSign;
    if (Math.abs(vt) > 4) {
      glanceSign = Math.sign(vt);
    } else if (cfg.useSampleFallback) {
      glanceSign =
        Math.abs(torqueCross) > 0.02
          ? -Math.sign(torqueCross)
          : sample.nx * tx + sample.ny * ty >= 0
            ? 1
            : -1;
    } else {
      glanceSign = torqueCross !== 0 ? -Math.sign(torqueCross) : 1;
    }
    const glanceImpulse = cfg.glanceBase - Math.abs(vt) * cfg.glanceFactor;
    player.vx += tx * glanceSign * glanceImpulse;
    player.vy += ty * glanceSign * glanceImpulse;
  }

  if (player.invulnTimer <= 0 && Math.abs(vn) > cfg.dmgThreshold) {
    const dmg = Math.round(Math.min(cfg.dmgMax, Math.max(cfg.dmgMin, Math.abs(vn) * cfg.dmgFactor)));
    particles.emitSplash(player.x - hitNx * 10, player.y - hitNy * 10, cfg.splashCount, cfg.splashColor);
    particles.emitRipple(
      player.x - hitNx * 8,
      player.y - hitNy * 8,
      cfg.rippleColor,
      cfg.rippleRadius,
      cfg.rippleDuration
    );
    applyHullDamage(player, dmg, cfg.shakeStrength, cfg.kind, sound, particles, onImpact);
  } else if (Math.abs(vn) > 45) {
    if (sound.playCollision) sound.playCollision(cfg.kind, cfg.minorSoundStrength);
    else sound.playHit(cfg.minorSoundStrength);
    particles.emitSplash(player.x - hitNx * 10, player.y - hitNy * 10, 6, '#e0f2fe');
  }
  return true;
}

function applyHullDamage(player, dmg, shakeStrength, kind, sound, particles, onImpact) {
  player.hull = Math.max(0, player.hull - dmg);
  player.hitFlash = 0.16;
  player.invulnTimer = 0.54;
  player.stretch = 0.86;
  if (sound.playCollision) sound.playCollision(kind, 1);
  else sound.playHit(1);
  particles.emitSplash(player.x, player.y, 12, '#f8fafc');
  if (onImpact) onImpact(dmg, shakeStrength, kind);
  if (player.hull <= 0) {
    player.capsized = true;
  }
}
