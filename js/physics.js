/**
 * 2D Hydrodynamic Physics, Collision Detection, and Pooled Water Particles.
 */

import { MOVEMENT_CONFIG } from './player.js';
import { locateOnRiver } from './river.js';

export function createParticlePool(capacity = 260) {
  const pool = new Array(capacity);
  for (let i = 0; i < capacity; i++) {
    pool[i] = { active: false, x: 0, y: 0, vx: 0, vy: 0, size: 3, life: 0, maxLife: 0.5, color: '#e0f2fe' };
  }
  let cursor = 0;

  const spawn = (x, y, vx, vy, size, life, color) => {
    const p = pool[cursor];
    cursor = (cursor + 1) % capacity;
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = vx;
    p.vy = vy;
    p.size = size;
    p.life = life;
    p.maxLife = life;
    p.color = color;
  };

  return {
    clear() {
      for (let i = 0; i < capacity; i++) pool[i].active = false;
    },
    emitWake(x, y, vx, vy) {
      spawn(
        x + (Math.random() - 0.5) * 6,
        y + (Math.random() - 0.5) * 6,
        vx * 0.14 + (Math.random() - 0.5) * 20,
        vy * 0.14 + (Math.random() - 0.5) * 20,
        3.2 + Math.random() * 2,
        0.48,
        'rgba(224, 247, 250, 0.72)'
      );
    },
    emitSplash(x, y, count = 12, color = '#e0f2fe') {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 40 + Math.random() * 130;
        spawn(x, y, Math.cos(a) * spd, Math.sin(a) * spd, 3 + Math.random() * 3, 0.42, color);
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
        p.size += 3.5 * dt;
      }
    },
    draw(ctx) {
      for (let i = 0; i < capacity; i++) {
        const p = pool[i];
        if (!p.active) continue;
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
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
          }
        }
      }
    }
  }

  // Non-repeating HUD feedback when entering/switching/leaving meaningful current condition
  if (domZone && maxZoneWeight >= 0.28) {
    const align = fwdX * domZone.dirX + fwdY * domZone.dirY;
    const nextCond = align >= 0.72 ? 'boost' : align <= -0.72 ? 'against' : 'cross';
    if (player.currentCondition !== nextCond) {
      player.currentCondition = nextCond;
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

  // Dynamic hazard: Whirlpool eddies
  for (let i = 0; i < level.whirlpools.length; i++) {
    const eddy = level.whirlpools[i];
    const dx = eddy.x - player.x;
    const dy = eddy.y - player.y;
    const dist = Math.hypot(dx, dy);
    if (dist < eddy.radius && dist > 2) {
      const f = 1 - dist / eddy.radius;
      const nx = dx / dist;
      const ny = dy / dist;
      const tx = eddy.clockwise ? -ny : ny;
      const ty = eddy.clockwise ? nx : -nx;
      player.vx += (nx * 90 + tx * eddy.strength) * f * dt;
      player.vy += (ny * 90 + ty * eddy.strength) * f * dt;
      player.angularVel += (eddy.clockwise ? 1 : -1) * 2.0 * f * dt;
    }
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

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  // Slalom Checkpoints (Level 2 dual objective)
  for (let i = 0; i < level.checkpoints.length; i++) {
    const cp = level.checkpoints[i];
    if (cp.cleared || cp.missed) continue;
    if (player.sampleIndex > cp.sampleIndex + 12) {
      cp.missed = true;
      continue;
    }
    const dSq = pointToSegmentDistSq(player.x, player.y, cp.left.x, cp.left.y, cp.right.x, cp.right.y);
    if (dSq < 26 * 26) {
      cp.cleared = true;
      player.checkpointsCleared += 1;
      player.score += 150;
      player.power = Math.min(player.maxPower, player.power + 30);
      sound.playCheckpoint();
      particles.emitSplash(cp.cx, cp.cy, 14, '#34d399');
      if (callbacks.onCheckpoint) callbacks.onCheckpoint(player.checkpointsCleared, level.checkpoints.length);
    }
  }

  // Rotation-aware River Bank containment (checks bow, mid, and stern along hull axis)
  const hullEndOff = player.hullEndOffset || 16;
  const hullEndRad = player.hullEndRadius || 7.5;
  for (let p = -1; p <= 1; p++) {
    const px = player.x + fwdX * (p * hullEndOff);
    const py = player.y + fwdY * (p * hullEndOff);
    const ptRad = p === 0 ? player.radius : hullEndRad;
    const ptLat = (px - loc.sample.x) * loc.sample.nx + (py - loc.sample.y) * loc.sample.ny;
    const maxPtLat = loc.sample.halfWidth - ptRad;
    if (Math.abs(ptLat) > maxPtLat) {
      const sign = Math.sign(ptLat);
      const excess = Math.abs(ptLat) - maxPtLat;
      player.x -= loc.sample.nx * sign * excess;
      player.y -= loc.sample.ny * sign * excess;

      const outVel = player.vx * (loc.sample.nx * sign) + player.vy * (loc.sample.ny * sign);
      if (outVel > 0) {
        player.vx -= loc.sample.nx * sign * outVel * 1.2;
        player.vy -= loc.sample.ny * sign * outVel * 1.2;
        player.vx *= 0.88;
        player.vy *= 0.88;
        if (outVel > 95 && player.invulnTimer <= 0) {
          applyHullDamage(player, 6, 0.25, sound, particles, callbacks.onImpact);
        }
      }
    }
  }

  // Static obstacles: Boulders (tested against rotation-aware hull points)
  for (let i = 0; i < level.rocks.length; i++) {
    const rock = level.rocks[i];
    const quickDist = rock.radius + hullEndOff + player.radius;
    const qdx = player.x - rock.x;
    const qdy = player.y - rock.y;
    if (qdx * qdx + qdy * qdy > quickDist * quickDist) continue;

    for (let p = -1; p <= 1; p++) {
      const hx = player.x + fwdX * (p * hullEndOff);
      const hy = player.y + fwdY * (p * hullEndOff);
      const hRad = p === 0 ? player.radius : hullEndRad;
      const dx = hx - rock.x;
      const dy = hy - rock.y;
      const minDist = rock.radius + hRad;
      const dSq = dx * dx + dy * dy;
      if (dSq < minDist * minDist && dSq > 0.001) {
        const dist = Math.sqrt(dSq);
        const nx = dx / dist;
        const ny = dy / dist;
        player.x += nx * (minDist - dist);
        player.y += ny * (minDist - dist);

        const vn = player.vx * nx + player.vy * ny;
        if (vn < 0) {
          player.vx -= 1.45 * vn * nx;
          player.vy -= 1.45 * vn * ny;
          player.vx *= 0.72;
          player.vy *= 0.72;
          if (player.invulnTimer <= 0) {
            const dmg = Math.round(Math.min(24, Math.max(10, Math.abs(vn) * 0.08)));
            applyHullDamage(player, dmg, 0.65, sound, particles, callbacks.onImpact);
          }
        }
        break;
      }
    }
  }

  // Dynamic hazards: Drifting logs (tested against rotation-aware hull points)
  for (let i = 0; i < level.logs.length; i++) {
    const log = level.logs[i];
    const quickDist = log.length * 0.5 + hullEndOff + player.radius;
    const qdx = player.x - log.x;
    const qdy = player.y - log.y;
    if (qdx * qdx + qdy * qdy > quickDist * quickDist) continue;

    const cos = Math.cos(log.angle);
    const sin = Math.sin(log.angle);
    const span = log.length * 0.36;

    for (let p = -1; p <= 1; p++) {
      const hx = player.x + fwdX * (p * hullEndOff);
      const hy = player.y + fwdY * (p * hullEndOff);
      const hRad = p === 0 ? player.radius : hullEndRad;
      const proj = Math.max(-span, Math.min(span, (hx - log.x) * cos + (hy - log.y) * sin));
      const cx = log.x + cos * proj;
      const cy = log.y + sin * proj;
      const dx = hx - cx;
      const dy = hy - cy;
      const minDist = log.radius + hRad;
      const dSq = dx * dx + dy * dy;
      if (dSq < minDist * minDist && dSq > 0.001) {
        const dist = Math.sqrt(dSq);
        const nx = dx / dist;
        const ny = dy / dist;
        player.x += nx * (minDist - dist);
        player.y += ny * (minDist - dist);

        const vn = player.vx * nx + player.vy * ny;
        if (vn < 0) {
          player.vx -= 1.35 * vn * nx;
          player.vy -= 1.35 * vn * ny;
          player.vx *= 0.78;
          player.vy *= 0.78;
          if (player.invulnTimer <= 0) {
            applyHullDamage(player, 12, 0.45, sound, particles, callbacks.onImpact);
          }
        }
        break;
      }
    }
  }
}

function applyHullDamage(player, dmg, shakeStrength, sound, particles, onImpact) {
  player.hull = Math.max(0, player.hull - dmg);
  player.hitFlash = 0.16;
  player.invulnTimer = 0.42;
  player.stretch = 0.86;
  sound.playHit();
  particles.emitSplash(player.x, player.y, 14, '#f8fafc');
  if (onImpact) onImpact(dmg, shakeStrength);
  if (player.hull <= 0) {
    player.capsized = true;
  }
}
