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

export function getVisibleSampleRange(samples, minY, maxY) {
  let startIdx = samples.length - 1;
  let endIdx = 0;
  for (let i = 0; i < samples.length; i++) {
    const sy = samples[i].y;
    if (sy >= minY - 240 && sy <= maxY + 240) {
      if (i < startIdx) startIdx = i;
      if (i > endIdx) endIdx = i;
    }
  }
  return {
    startIdx: Math.max(0, startIdx - 3),
    endIdx: Math.min(samples.length - 1, endIdx + 3),
  };
}

export function drawRiverEnvironment(ctx, level, startIdx, endIdx, minY, maxY, timeSec) {
  const { samples, theme } = level;
  if (endIdx <= startIdx) return;

  const drawChannelStrip = (widthOffset, fillStyle) => {
    ctx.fillStyle = fillStyle;
    ctx.beginPath();
    for (let i = startIdx; i <= endIdx; i++) {
      const s = samples[i];
      const lx = s.x - s.nx * (s.halfWidth + widthOffset);
      const ly = s.y - s.ny * (s.halfWidth + widthOffset);
      if (i === startIdx) ctx.moveTo(lx, ly);
      else ctx.lineTo(lx, ly);
    }
    for (let i = endIdx; i >= startIdx; i--) {
      const s = samples[i];
      const rx = s.x + s.nx * (s.halfWidth + widthOffset);
      const ry = s.y + s.ny * (s.halfWidth + widthOffset);
      ctx.lineTo(rx, ry);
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

  // Subtle shoreline foam border marking clear playable river boundaries
  drawShorelineFoamEdge(ctx, samples, startIdx, endIdx, timeSec);

  // Animated flowing water streaks
  ctx.save();
  ctx.strokeStyle = theme.foamColor;
  ctx.lineCap = 'round';
  for (let lane = -2; lane <= 2; lane++) {
    const laneFactor = lane * 0.27;
    ctx.lineWidth = lane === 0 ? 2.4 : 1.5;
    for (let i = startIdx; i < endIdx - 1; i += 2) {
      const phase = (((i * 0.4 + lane * 1.7 - timeSec * 4.2) % 4) + 4) % 4;
      if (phase < 1.35) {
        const s0 = samples[i];
        const s1 = samples[i + 1];
        const off0 = s0.halfWidth * laneFactor;
        const off1 = s1.halfWidth * laneFactor;
        ctx.globalAlpha = 0.22 + (1 - Math.abs(laneFactor)) * 0.24;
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

  // Reusable Current Zones with subtle blue directional indicators
  drawCurrentZones(ctx, level.currentZones, minY, maxY, timeSec);

  // Start & Finish banners
  drawRiverBanner(ctx, samples[4], 'START', '#10b981');
  drawRiverBanner(ctx, level.finishSample, 'FINISH', '#f59e0b');
}

function drawShorelineFoamEdge(ctx, samples, startIdx, endIdx, timeSec) {
  ctx.save();
  ctx.strokeStyle = 'rgba(224, 247, 255, 0.28)';
  ctx.lineWidth = 2;
  const wave = Math.sin(timeSec * 2.5) * 1.6;

  for (let side = -1; side <= 1; side += 2) {
    ctx.beginPath();
    for (let i = startIdx; i <= endIdx; i++) {
      const s = samples[i];
      const offset = s.halfWidth - 3 + wave * side;
      const x = s.x + s.nx * side * offset;
      const y = s.y + s.ny * side * offset;
      if (i === startIdx) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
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

function drawCurrentZones(ctx, currentZones, minY, maxY, timeSec) {
  if (!currentZones) return;
  for (let i = 0; i < currentZones.length; i++) {
    const zone = currentZones[i];
    if (zone.y < minY - 120 || zone.y > maxY + 120) continue;

    ctx.save();
    ctx.translate(zone.x, zone.y);
    ctx.rotate(zone.angle);

    const halfL = zone.length * 0.5;
    const halfW = zone.width * 0.5;

    // Subtle blue current zone ribbon
    const grad = ctx.createLinearGradient(-halfL, 0, halfL, 0);
    grad.addColorStop(0, 'rgba(56, 189, 248, 0.04)');
    grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.24)');
    grad.addColorStop(1, 'rgba(56, 189, 248, 0.04)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.roundRect(-halfL, -halfW, zone.length, zone.width, 18);
    ctx.fill();

    // Subtle blue outer boundary trace
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.26)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Animated downstream blue directional chevrons
    const phase = (timeSec * 2.3) % 1;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let c = -1; c <= 1; c++) {
      const offset = ((c + phase + 1.5) % 3 - 1.5) * (zone.length * 0.25);
      const alpha = Math.max(0.18, 0.72 - Math.abs(offset) / halfL);
      ctx.strokeStyle = `rgba(186, 230, 253, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(offset - 8, -13);
      ctx.lineTo(offset + 7, 0);
      ctx.lineTo(offset - 8, 13);
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawRiverBanner(ctx, sample, label, color) {
  if (!sample) return;
  ctx.save();
  const lx = sample.x - sample.nx * sample.halfWidth;
  const ly = sample.y - sample.ny * sample.halfWidth;
  const rx = sample.x + sample.nx * sample.halfWidth;
  const ry = sample.y + sample.ny * sample.halfWidth;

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
  ctx.fillStyle = 'rgba(7, 25, 33, 0.88)';
  ctx.beginPath();
  ctx.roundRect(-46, -13, 92, 26, 6);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 13px Outfit, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

function drawBannerBuoy(ctx, x, y, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#ffffff';
  ctx.stroke();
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
