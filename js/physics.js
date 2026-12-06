/**
 * 2D Hydrodynamic Physics, Collision Detection, and Pooled Water Particles.
 */

import { MOVEMENT_CONFIG } from './player.js';
import { locateOnRiver, projectPointToRiverBank } from './river.js';

const bankProjScratch = { lateral: 0, nx: 1, ny: 0, halfWidth: 120, angle: 0 };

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
      particles.emitSplash(player.x, player.y, 7, '#67e8f9');
      if (callbacks.onWhirlpoolEnter) callbacks.onWhirlpoolEnter(maxWhirlpoolPull);
    }
    player.whirlpoolFxTimer = (player.whirlpoolFxTimer || 0) - dt;
    if (player.whirlpoolFxTimer <= 0) {
      player.whirlpoolFxTimer = 0.11;
      particles.emitWake(player.x, player.y, -player.vx * 0.35, -player.vy * 0.35);
    }
  } else {
    player.inWhirlpool = false;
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
        particles.emitSplash(cp.cx, cp.cy, 6, '#fde68a');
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
        const vn = player.vx * hitNx + player.vy * hitNy;
        if (vn < 0) {
          const restitution = vn < -40 ? 0.22 : 0.02;
          player.vx -= (1 + restitution) * vn * hitNx;
          player.vy -= (1 + restitution) * vn * hitNy;

          const tx = -hitNy;
          const ty = hitNx;
          const vt = player.vx * tx + player.vy * ty;
          if (!rockResponded) {
            if (vn < -35) {
              // Mild tangential friction only on real impact, preserving smooth slide
              player.vx -= vt * 0.08 * tx;
              player.vy -= vt * 0.08 * ty;
            }
            const torqueCross = fwdX * hitNy - fwdY * hitNx;
            if (hitP !== 0) {
              const yawDir =
                Math.abs(torqueCross) > 0.02
                  ? torqueCross
                  : (subLoc.sample.nx * tx + subLoc.sample.ny * ty >= 0 ? -1 : 1) * 0.12;
              player.angularVel += hitP * yawDir * Math.min(2.6, Math.max(Math.abs(vn), 42) * 0.016);
            }
            if (Math.abs(vt) < 55) {
              const glanceSign =
                Math.abs(vt) > 4
                  ? Math.sign(vt)
                  : Math.abs(torqueCross) > 0.02
                    ? -Math.sign(torqueCross)
                    : subLoc.sample.nx * tx + subLoc.sample.ny * ty >= 0
                      ? 1
                      : -1;
              const glanceImpulse = 48 - Math.abs(vt) * 0.5;
              player.vx += tx * glanceSign * glanceImpulse;
              player.vy += ty * glanceSign * glanceImpulse;
            }
            if (player.invulnTimer <= 0 && Math.abs(vn) > 42) {
              const dmg = Math.round(Math.min(18, Math.max(6, Math.abs(vn) * 0.062)));
              applyHullDamage(player, dmg, 0.6, sound, particles, callbacks.onImpact);
            } else if (Math.abs(vn) > 45) {
              sound.playHit(0.42);
              particles.emitSplash(player.x - hitNx * 10, player.y - hitNy * 10, 5, '#e0f2fe');
            }
            rockResponded = true;
          }
        }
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
        const vn = player.vx * hitNx + player.vy * hitNy;
        if (vn < 0) {
          const restitution = vn < -40 ? 0.2 : 0.02;
          player.vx -= (1 + restitution) * vn * hitNx;
          player.vy -= (1 + restitution) * vn * hitNy;
          if (!logResponded) {
            const tx = -hitNy;
            const ty = hitNx;
            const vt = player.vx * tx + player.vy * ty;
            if (vn < -35) {
              player.vx -= vt * 0.08 * tx;
              player.vy -= vt * 0.08 * ty;
            }
            const torqueCross = fwdX * hitNy - fwdY * hitNx;
            if (hitP !== 0) {
              player.angularVel += hitP * torqueCross * Math.min(2.2, Math.max(Math.abs(vn), 32) * 0.012);
            }
            if (Math.abs(vt) < 42) {
              const glanceSign = Math.abs(vt) > 4 ? Math.sign(vt) : torqueCross !== 0 ? -Math.sign(torqueCross) : 1;
              player.vx += tx * glanceSign * (36 - Math.abs(vt) * 0.4);
              player.vy += ty * glanceSign * (36 - Math.abs(vt) * 0.4);
            }
            if (player.invulnTimer <= 0 && Math.abs(vn) > 40) {
              const logDmg = Math.round(Math.min(13, Math.max(8, Math.abs(vn) * 0.048)));
              applyHullDamage(player, logDmg, 0.45, sound, particles, callbacks.onImpact);
            } else if (Math.abs(vn) > 45) {
              sound.playHit(0.45);
              particles.emitSplash(player.x - hitNx * 10, player.y - hitNy * 10, 6, '#e0f2fe');
            }
            logResponded = true;
          }
        }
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
            applyHullDamage(player, 5, 0.22, sound, particles, callbacks.onImpact);
          } else if (outVel > 60) {
            sound.playHit(0.35);
            particles.emitSplash(player.x + bankOutNx * 8, player.y + bankOutNy * 8, 4, '#e0f2fe');
          }
          bankResponded = true;
        }
      }
    }
  }

  player.speed = Math.hypot(player.vx, player.vy);
}

function applyHullDamage(player, dmg, shakeStrength, sound, particles, onImpact) {
  player.hull = Math.max(0, player.hull - dmg);
  player.hitFlash = 0.16;
  player.invulnTimer = 0.54;
  player.stretch = 0.86;
  sound.playHit(1);
  particles.emitSplash(player.x, player.y, 14, '#f8fafc');
  if (onImpact) onImpact(dmg, shakeStrength);
  if (player.hull <= 0) {
    player.capsized = true;
  }
}
