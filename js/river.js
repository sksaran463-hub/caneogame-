/**
 * 2D River Environment Module.
 * Generates smooth Catmull-Rom river splines, locates canoes relative to banks,
 * and draws layered 2D water, ripples, highlights, current zones, and shoreline vegetation.
 */

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

export function buildRiverSamples(waypoints, subdivisions = 24) {
  const samples = [];
  const count = waypoints.length;

  for (let i = 0; i < count - 1; i++) {
    const p0 = waypoints[Math.max(0, i - 1)];
    const p1 = waypoints[i];
    const p2 = waypoints[i + 1];
    const p3 = waypoints[Math.min(count - 1, i + 2)];
    const steps = i === count - 2 ? subdivisions + 1 : subdivisions;

    for (let s = 0; s < steps; s++) {
      const t = s / subdivisions;
      samples.push({
        x: catmullRom(p0.x, p1.x, p2.x, p3.x, t),
        y: catmullRom(p0.y, p1.y, p2.y, p3.y, t),
        halfWidth: catmullRom(p0.width, p1.width, p2.width, p3.width, t) * 0.5,
        current: catmullRom(p0.current, p1.current, p2.current, p3.current, t),
      });
    }
  }

  let totalLength = 0;
  samples[0].distPx = 0;
  for (let i = 1; i < samples.length; i++) {
    totalLength += Math.hypot(samples[i].x - samples[i - 1].x, samples[i].y - samples[i - 1].y);
    samples[i].distPx = totalLength;
  }

  for (let i = 0; i < samples.length; i++) {
    const prev = samples[Math.max(0, i - 1)];
    const next = samples[Math.min(samples.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    samples[i].tx = tx;
    samples[i].ty = ty;
    samples[i].nx = -ty;
    samples[i].ny = tx;
    samples[i].angle = Math.atan2(ty, tx);
    samples[i].progress = totalLength > 0 ? samples[i].distPx / totalLength : 0;
  }

  return { samples, totalLength };
}

export function locateOnRiver(samples, x, y, hintIndex = -1) {
  let bestIdx = 0;
  let bestDistSq = Infinity;

  if (hintIndex >= 0 && hintIndex < samples.length) {
    const start = Math.max(0, hintIndex - 20);
    const end = Math.min(samples.length - 1, hintIndex + 24);
    for (let i = start; i <= end; i++) {
      const dx = x - samples[i].x;
      const dy = y - samples[i].y;
      const dSq = dx * dx + dy * dy;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    if (bestDistSq < 460 * 460) {
      const s = samples[bestIdx];
      const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
      return { index: bestIdx, sample: s, lateral };
    }
  }

  for (let i = 0; i < samples.length; i++) {
    const dx = x - samples[i].x;
    const dy = y - samples[i].y;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestIdx = i;
    }
  }

  const s = samples[bestIdx];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: bestIdx, sample: s, lateral };
}

export function projectPointToRiverBank(samples, px, py, hintIndex, out) {
  const start = Math.max(0, hintIndex - 3);
  const end = Math.min(samples.length - 2, hintIndex + 3);
  let bestDistSq = Infinity;
  let bestCx = 0;
  let bestCy = 0;
  let bestNx = 1;
  let bestNy = 0;
  let bestHalfW = 120;
  let bestAngle = 0;

  for (let i = start; i <= end; i++) {
    const a = samples[i];
    const b = samples[i + 1];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const lenSq = abx * abx + aby * aby;
    const t = lenSq > 0.0001 ? Math.max(0, Math.min(1, ((px - a.x) * abx + (py - a.y) * aby) / lenSq)) : 0;
    const cx = a.x + abx * t;
    const cy = a.y + aby * t;
    const dx = px - cx;
    const dy = py - cy;
    const dSq = dx * dx + dy * dy;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestCx = cx;
      bestCy = cy;
      const nx = a.nx + (b.nx - a.nx) * t;
      const ny = a.ny + (b.ny - a.ny) * t;
      const nLen = Math.hypot(nx, ny) || 1;
      bestNx = nx / nLen;
      bestNy = ny / nLen;
      bestHalfW = a.halfWidth + (b.halfWidth - a.halfWidth) * t;
      bestAngle = Math.atan2(-bestNx, bestNy);
    }
  }

  out.lateral = (px - bestCx) * bestNx + (py - bestCy) * bestNy;
  out.nx = bestNx;
  out.ny = bestNy;
  out.halfWidth = bestHalfW;
  out.angle = bestAngle;
  return out;
}

export function clampSampleIndex(samples, idx) {
  if (!samples || samples.length === 0) return 0;
  return Math.max(0, Math.min(samples.length - 1, idx));
}

export function getVisibleSampleRange(samples, minY, maxY) {
  let startIdx = samples.length - 1;
  let endIdx = 0;
  for (let i = 0; i < samples.length; i++) {
    const sy = samples[i].y;
    if (sy >= minY - 260 && sy <= maxY + 260) {
      if (i < startIdx) startIdx = i;
      if (i > endIdx) endIdx = i;
    }
  }
  if (endIdx < startIdx) {
    return { startIdx: 0, endIdx: Math.min(samples.length - 1, 24) };
  }
  return {
    startIdx: Math.max(0, startIdx - 3),
    endIdx: Math.min(samples.length - 1, endIdx + 3),
  };
}

export function drawRiverEnvironment(ctx, level, startIdx, endIdx, minY, maxY, timeSec) {
  const { samples, theme } = level;
  if (endIdx <= startIdx) return;

  const capDist = 700;
  const sFirst = samples[0];
  const sLast = samples[samples.length - 1];

  const drawChannelStrip = (widthOffset, fillStyle) => {
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    if (startIdx === 0) {
      const w0 = sFirst.halfWidth + widthOffset;
      ctx.moveTo(sFirst.x - sFirst.tx * capDist - sFirst.nx * w0, sFirst.y - sFirst.ty * capDist - sFirst.ny * w0);
    }
    for (let i = startIdx; i <= endIdx; i++) {
      const s = samples[i];
      const lx = s.x - s.nx * (s.halfWidth + widthOffset);
      const ly = s.y - s.ny * (s.halfWidth + widthOffset);
      if (i === startIdx && startIdx !== 0) ctx.moveTo(lx, ly);
      else ctx.lineTo(lx, ly);
    }
    if (endIdx === samples.length - 1) {
      const wN = sLast.halfWidth + widthOffset;
      ctx.lineTo(sLast.x + sLast.tx * capDist - sLast.nx * wN, sLast.y + sLast.ty * capDist - sLast.ny * wN);
      ctx.lineTo(sLast.x + sLast.tx * capDist + sLast.nx * wN, sLast.y + sLast.ty * capDist + sLast.ny * wN);
    }
    for (let i = endIdx; i >= startIdx; i--) {
      const s = samples[i];
      const rx = s.x + s.nx * (s.halfWidth + widthOffset);
      const ry = s.y + s.ny * (s.halfWidth + widthOffset);
      ctx.lineTo(rx, ry);
    }
    if (startIdx === 0) {
      const w0 = sFirst.halfWidth + widthOffset;
      ctx.lineTo(sFirst.x - sFirst.tx * capDist + sFirst.nx * w0, sFirst.y - sFirst.ty * capDist + sFirst.ny * w0);
    }
    ctx.closePath();
    ctx.fill();
  };

  // Layered green bank apron, sandy shoreline, and blue water depth gradient
  drawChannelStrip(32, theme.bankGrassPatch);
  drawChannelStrip(22, theme.bankEdge);
  drawChannelStrip(9, theme.bankShore);
  drawChannelStrip(0, theme.waterShallow);
  drawChannelStrip(-24, theme.waterMid);
  drawChannelStrip(-64, theme.waterDeep);
  if (level.isRapids && theme.waterThalweg) {
    drawChannelStrip(-92, theme.waterThalweg);
  }

  // Subtle shoreline foam border marking clear playable river boundaries
  drawShorelineFoamEdge(ctx, samples, startIdx, endIdx, timeSec, Boolean(level.isRapids));

  // Animated flowing water streaks (speed modulated by local river current & rapid profile)
  const isRapids = Boolean(level.isRapids);
  ctx.save();
  ctx.strokeStyle = theme.foamColor;
  ctx.lineCap = 'round';
  for (let lane = -2; lane <= 2; lane++) {
    const laneFactor = lane * 0.27;
    ctx.lineWidth = lane === 0 ? (isRapids ? 2.7 : 2.4) : isRapids ? 1.85 : 1.5;
    for (let i = startIdx; i < endIdx - 1; i += 2) {
      const s0 = samples[i];
      const flowSpeed = (isRapids ? 4.1 : 3.2) + (s0.current / 140) * (isRapids ? 1.85 : 1.4);
      const phase = (((i * 0.4 + lane * 1.7 - timeSec * flowSpeed) % 4) + 4) % 4;
      if (phase < (isRapids ? 1.65 : 1.35)) {
        const s1 = samples[i + 1];
        const off0 = s0.halfWidth * laneFactor;
        const off1 = s1.halfWidth * laneFactor;
        ctx.globalAlpha = (isRapids ? 0.28 : 0.22) + (1 - Math.abs(laneFactor)) * (isRapids ? 0.3 : 0.24);
        ctx.beginPath();
        ctx.moveTo(s0.x + s0.nx * off0, s0.y + s0.ny * off0);
        ctx.lineTo(s1.x + s1.nx * off1, s1.y + s1.ny * off1);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Pre-generated water ripples & subtle sunlit highlights
  drawWaterRipplesAndHighlights(ctx, level.waterDetails, theme, minY, maxY, timeSec);

  // Level 2 turbulent whitewater foam waves, eddies & whitecaps (culled, zero allocations)
  if (level.rapidDetails && level.rapidDetails.length > 0) {
    drawRapidTurbulence(ctx, level.rapidDetails, minY, maxY, timeSec);
  }

  // Reusable Current Zones with strength-scaled water streaks, ripples, and directional chevrons
  drawCurrentZones(ctx, level.currentZones, minY, maxY, timeSec);

  // Start & Finish banners (culled when far outside viewport)
  const startBanner = samples[4];
  if (startBanner && startBanner.y >= minY - 120 && startBanner.y <= maxY + 120) {
    drawRiverBanner(ctx, startBanner, 'START', '#10b981');
  }
  if (level.finishSample && level.finishSample.y >= minY - 120 && level.finishSample.y <= maxY + 120) {
    drawRiverBanner(ctx, level.finishSample, 'FINISH', '#f59e0b');
  }

  // Shoreline distance markers every 500 m
  if (level.distanceMeters >= 1000) {
    drawDistanceMarkers(ctx, samples, level.distanceMeters, minY, maxY);
  }
}

function drawShorelineFoamEdge(ctx, samples, startIdx, endIdx, timeSec, isRapids = false) {
  ctx.save();
  const wave = Math.sin(timeSec * (isRapids ? 3.8 : 2.5)) * (isRapids ? 2.2 : 1.6);
  const capDist = 700;
  const sFirst = samples[0];
  const sLast = samples[samples.length - 1];

  const traceShoreLine = (side, edgeBias) => {
    ctx.beginPath();
    if (startIdx === 0) {
      const off0 = sFirst.halfWidth + edgeBias;
      ctx.moveTo(
        sFirst.x - sFirst.tx * capDist + sFirst.nx * side * off0,
        sFirst.y - sFirst.ty * capDist + sFirst.ny * side * off0
      );
    }
    for (let i = startIdx; i <= endIdx; i++) {
      const s = samples[i];
      const offset = s.halfWidth + edgeBias;
      const x = s.x + s.nx * side * offset;
      const y = s.y + s.ny * side * offset;
      if (i === startIdx && startIdx !== 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    if (endIdx === samples.length - 1) {
      const offN = sLast.halfWidth + edgeBias;
      ctx.lineTo(
        sLast.x + sLast.tx * capDist + sLast.nx * side * offN,
        sLast.y + sLast.ty * capDist + sLast.ny * side * offN
      );
    }
    ctx.stroke();
  };

  // Crisp subtle bank-lip shadow separating playable water from shoreline
  ctx.strokeStyle = isRapids ? 'rgba(9, 24, 18, 0.42)' : 'rgba(11, 34, 24, 0.32)';
  ctx.lineWidth = isRapids ? 3.0 : 2.6;
  for (let side = -1; side <= 1; side += 2) {
    traceShoreLine(side, 1.5);
  }

  ctx.strokeStyle = isRapids ? 'rgba(240, 252, 255, 0.46)' : 'rgba(224, 247, 255, 0.34)';
  ctx.lineWidth = isRapids ? 2.5 : 2;
  for (let side = -1; side <= 1; side += 2) {
    traceShoreLine(side, -3.5 + wave * side);
  }

  if (isRapids) {
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.24)';
    ctx.lineWidth = 1.6;
    for (let side = -1; side <= 1; side += 2) {
      traceShoreLine(side, -9.5 - wave * 0.7 * side);
    }
  }
  ctx.restore();
}

function drawWaterRipplesAndHighlights(ctx, details, theme, minY, maxY, timeSec) {
  if (!details) return;
  ctx.save();
  for (let i = 0; i < details.length; i++) {
    const d = details[i];
    if (d.y < minY || d.y > maxY) continue;

    // Gentle downstream cyclic drift
    const cycle = ((timeSec * 0.45 + d.phase) % 1 + 1) % 1;
    const drift = cycle * 26;
    const px = d.x + d.tx * drift;
    const py = d.y + d.ty * drift;
    const fade = Math.sin(cycle * Math.PI);

    if (d.kind === 'ripple') {
      ctx.globalAlpha = fade * 0.34;
      ctx.strokeStyle = theme.foamColor;
      ctx.lineWidth = 1.4;
      const r = d.size * (0.45 + cycle * 0.65);
      ctx.beginPath();
      ctx.ellipse(px, py, r, r * 0.48, d.angle, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.globalAlpha = fade * 0.28;
      ctx.fillStyle = theme.highlightColor;
      ctx.beginPath();
      ctx.ellipse(px, py, d.size * 1.15, d.size * 0.26, d.angle, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawRapidTurbulence(ctx, rapidDetails, minY, maxY, timeSec) {
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < rapidDetails.length; i++) {
    const d = rapidDetails[i];
    if (d.y < minY - 60 || d.y > maxY + 60) continue;

    const cycle = ((timeSec * 0.65 * d.speedScale + d.phase) % 1 + 1) % 1;
    const drift = cycle * 36 * d.speedScale;
    const px = d.x + d.tx * drift;
    const py = d.y + d.ty * drift;
    const fade = Math.sin(cycle * Math.PI);

    if (d.kind === 'foamWave') {
      ctx.globalAlpha = fade * 0.44;
      ctx.strokeStyle = '#f0f9ff';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(px, py, d.size * 0.55, d.size * 1.1, d.angle, -0.85, 0.85);
      ctx.stroke();
    } else if (d.kind === 'turbulence') {
      ctx.globalAlpha = fade * 0.34;
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.9)';
      ctx.lineWidth = 1.6;
      const spin = timeSec * 1.9 + d.phase;
      ctx.beginPath();
      ctx.arc(px, py, d.size * 0.62, spin, spin + 2.1);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, d.size * 0.38, spin + Math.PI, spin + Math.PI + 1.8);
      ctx.stroke();
    } else {
      ctx.globalAlpha = fade * 0.38;
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.7;
      const half = d.size * 0.85;
      const dx = Math.cos(d.angle) * half;
      const dy = Math.sin(d.angle) * half;
      ctx.beginPath();
      ctx.moveTo(px - dx, py - dy);
      ctx.lineTo(px + dx, py + dy);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawCurrentZones(ctx, currentZones, minY, maxY, timeSec) {
  if (!currentZones) return;
  ctx.save();
  for (let i = 0; i < currentZones.length; i++) {
    const zone = currentZones[i];
    if (zone.y < minY - 160 || zone.y > maxY + 160) continue;

    const strengthNorm = Math.max(0.5, Math.min(1.6, zone.force / 150));
    const flowRate = 1.35 + strengthNorm * 1.45;
    const halfL = zone.length * 0.5;
    const halfW = zone.width * 0.5;

    if (zone._gradCtx !== ctx) {
      const peakAlpha = Math.min(0.36, 0.16 + strengthNorm * 0.12);
      const grad = ctx.createLinearGradient(-halfL, 0, halfL, 0);
      grad.addColorStop(0, 'rgba(56, 189, 248, 0.02)');
      grad.addColorStop(0.2, `rgba(56, 189, 248, ${(peakAlpha * 0.72).toFixed(2)})`);
      grad.addColorStop(0.5, `rgba(125, 211, 252, ${peakAlpha.toFixed(2)})`);
      grad.addColorStop(0.8, `rgba(56, 189, 248, ${(peakAlpha * 0.72).toFixed(2)})`);
      grad.addColorStop(1, 'rgba(56, 189, 248, 0.02)');
      zone._grad = grad;
      zone._gradCtx = ctx;
    }

    ctx.save();
    ctx.translate(zone.x, zone.y);
    ctx.rotate(zone.angle);

    // Feathered water current ribbon (cached per zone)
    ctx.globalAlpha = 1;
    ctx.fillStyle = zone._grad;
    ctx.beginPath();
    ctx.roundRect(-halfL, -halfW, zone.length, zone.width, halfW * 0.72);
    ctx.fill();

    // Soft dashed outer foam trace distinguishing current zone from calm water
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.26)';
    ctx.lineWidth = 1.3;
    ctx.setLineDash([10, 8]);
    ctx.lineDashOffset = -timeSec * flowRate * 16;
    ctx.stroke();
    ctx.setLineDash([]);

    // Strength-scaled animated water streaks & foam wisps inside zone
    ctx.strokeStyle = '#e0f7ff';
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.3 + strengthNorm * 0.45;
    const streakCount = 4;
    const streakLen = 18 + strengthNorm * 16;
    for (let s = 0; s < streakCount; s++) {
      const laneY = ((s + 0.5) / streakCount - 0.5) * zone.width * 0.68;
      const t = ((timeSec * flowRate * 0.58 + s * 0.27 + i * 0.19) % 1 + 1) % 1;
      const sx = -halfL * 0.8 + t * zone.length * 0.8;
      const fade = Math.sin(t * Math.PI);
      ctx.globalAlpha = fade * (0.28 + strengthNorm * 0.14);
      ctx.beginPath();
      ctx.moveTo(sx - streakLen * 0.5, laneY);
      ctx.lineTo(sx + streakLen * 0.5, laneY);
      ctx.stroke();
    }

    // Subtle animated surface ripples along current edges
    ctx.lineWidth = 1.2;
    for (let r = 0; r < 2; r++) {
      const rt = ((timeSec * flowRate * 0.4 + r * 0.5 + i * 0.31) % 1 + 1) % 1;
      const rx = -halfL * 0.65 + rt * zone.length * 0.65;
      const ry = (r === 0 ? -1 : 1) * halfW * 0.55;
      ctx.globalAlpha = Math.sin(rt * Math.PI) * 0.3;
      ctx.beginPath();
      ctx.ellipse(rx, ry, 8 + rt * 7, 3 + rt * 2, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Animated directional chevrons scaled by flow strength
    const isStrongCurrent = zone.force >= 165;
    const phase = (timeSec * flowRate) % 1;
    ctx.lineWidth = (isStrongCurrent ? 2.6 : 2.1) + strengthNorm * 0.55;
    ctx.lineJoin = 'round';
    if (isStrongCurrent) {
      ctx.strokeStyle = '#f0f9ff';
    }
    for (let c = -1; c <= 1; c++) {
      const offset = ((c + phase + 1.5) % 3 - 1.5) * (zone.length * 0.27);
      const alpha = Math.max(0.14, (0.68 + strengthNorm * 0.12) * (1 - Math.abs(offset) / halfL));
      ctx.globalAlpha = Math.min(isStrongCurrent ? 0.94 : 0.88, alpha);
      ctx.beginPath();
      ctx.moveTo(offset - 8, -12);
      ctx.lineTo(offset + 7, 0);
      ctx.lineTo(offset - 8, 12);
      ctx.stroke();
    }

    ctx.restore();
  }
  ctx.restore();
}

function drawRiverBanner(ctx, sample, label, color) {
  if (!sample) return;
  ctx.save();
  const lx = sample.x - sample.nx * sample.halfWidth;
  const ly = sample.y - sample.ny * sample.halfWidth;
  const rx = sample.x + sample.nx * sample.halfWidth;
  const ry = sample.y + sample.ny * sample.halfWidth;

  // Soft translucent approach ribbon beneath the start/finish line
  ctx.globalAlpha = 0.16;
  ctx.strokeStyle = color;
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(lx, ly);
  ctx.lineTo(rx, ry);
  ctx.stroke();
  ctx.globalAlpha = 1;

  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.setLineDash([14, 10]);
  ctx.beginPath();
  ctx.moveTo(lx, ly);
  ctx.lineTo(rx, ry);
  ctx.stroke();
  ctx.setLineDash([]);

  drawBannerBuoy(ctx, lx, ly, color);
  drawBannerBuoy(ctx, rx, ry, color);

  ctx.translate(sample.x, sample.y);
  ctx.rotate(sample.angle - Math.PI * 0.5);
  ctx.fillStyle = 'rgba(7, 25, 33, 0.92)';
  ctx.beginPath();
  ctx.roundRect(-52, -14, 104, 28, 7);
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = color;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 13px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

function drawBannerBuoy(ctx, x, y, color) {
  ctx.fillStyle = 'rgba(3, 18, 25, 0.35)';
  ctx.beginPath();
  ctx.arc(x + 2, y + 3, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 10.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
}

function drawDistanceMarkers(ctx, samples, totalMeters, minY, maxY) {
  ctx.save();
  ctx.font = '700 10px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let m = 500; m < totalMeters - 120; m += 500) {
    const targetProg = m / totalMeters;
    const idx = clampSampleIndex(samples, Math.round(targetProg * (samples.length - 1)));
    const s = samples[idx];
    if (!s || s.y < minY - 80 || s.y > maxY + 80) continue;

    const mx = s.x + s.nx * (s.halfWidth + 24);
    const my = s.y + s.ny * (s.halfWidth + 24);
    ctx.fillStyle = 'rgba(7, 25, 33, 0.86)';
    ctx.beginPath();
    ctx.roundRect(mx - 24, my - 10, 48, 20, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(148, 210, 219, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(`${m}m`, mx, my + 0.5);
  }
  ctx.restore();
}

export function drawShorelineProps(ctx, props, theme, minX, maxX, minY, maxY) {
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.y < minY || p.y > maxY || p.x < minX || p.x > maxX) continue;
    ctx.save();
    ctx.translate(p.x, p.y);

    if (p.kind === 'tree') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.beginPath();
      ctx.arc(4, 5, p.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.treePrimary;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.treeSecondary;
      ctx.beginPath();
      ctx.arc(-p.radius * 0.14, -p.radius * 0.14, p.radius * 0.72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.treeHighlight;
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.arc(-p.radius * 0.25, -p.radius * 0.25, p.radius * 0.34, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'bush') {
      ctx.fillStyle = theme.bushColor;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius, 0, Math.PI * 2);
      ctx.arc(p.radius * 0.55, p.radius * 0.2, p.radius * 0.68, 0, Math.PI * 2);
      ctx.arc(-p.radius * 0.45, p.radius * 0.25, p.radius * 0.62, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'edgeRock') {
      ctx.fillStyle = theme.rockShadow;
      ctx.beginPath();
      ctx.arc(1.5, 2, p.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.rockBase;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.92, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.rockHighlight;
      ctx.beginPath();
      ctx.arc(-p.radius * 0.24, -p.radius * 0.24, p.radius * 0.38, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'cliffRock') {
      ctx.rotate(p.angle || 0);
      ctx.fillStyle = 'rgba(4, 15, 22, 0.34)';
      ctx.beginPath();
      ctx.ellipse(2.5, 3.5, p.radius * 1.05, p.radius * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.rockShadow;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.radius, p.radius * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.rockBase;
      ctx.beginPath();
      ctx.ellipse(-p.radius * 0.08, -p.radius * 0.08, p.radius * 0.84, p.radius * 0.54, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = theme.rockHighlight;
      ctx.beginPath();
      ctx.ellipse(-p.radius * 0.22, -p.radius * 0.18, p.radius * 0.38, p.radius * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = theme.rockShadow;
      ctx.beginPath();
      ctx.arc(2, 3, p.radius * 0.74, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = theme.rockBase;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
