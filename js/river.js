/**
 * 2D River Environment Module.
 * Generates smooth Catmull-Rom river splines, locates canoes relative to banks,
 * and draws layered 2D water, flowing current lines, shoreline rocks, and trees.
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

export function drawRiverEnvironment(ctx, level, startIdx, endIdx, timeSec) {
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

  drawChannelStrip(26, theme.bankEdge);
  drawChannelStrip(10, theme.bankShore);
  drawChannelStrip(0, theme.waterShallow);
  drawChannelStrip(-22, theme.waterMid);
  drawChannelStrip(-62, theme.waterDeep);

  // Animated 2D flowing current streaks
  ctx.save();
  ctx.strokeStyle = theme.foamColor;
  ctx.lineCap = 'round';
  for (let lane = -2; lane <= 2; lane++) {
    const laneFactor = lane * 0.27;
    ctx.lineWidth = lane === 0 ? 2.4 : 1.5;
    for (let i = startIdx; i < endIdx - 1; i += 2) {
      const phase = ((i * 0.4 + lane * 1.7 - timeSec * 4.2) % 4 + 4) % 4;
      if (phase < 1.35) {
        const s0 = samples[i];
        const s1 = samples[i + 1];
        const off0 = s0.halfWidth * laneFactor;
        const off1 = s1.halfWidth * laneFactor;
        ctx.globalAlpha = 0.24 + (1 - Math.abs(laneFactor)) * 0.25;
        ctx.beginPath();
        ctx.moveTo(s0.x + s0.nx * off0, s0.y + s0.ny * off0);
        ctx.lineTo(s1.x + s1.nx * off1, s1.y + s1.ny * off1);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Start & Finish banners
  drawRiverBanner(ctx, samples[4], 'START', '#10b981');
  drawRiverBanner(ctx, level.finishSample, 'FINISH', '#f59e0b');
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

  [
    { x: lx, y: ly },
    { x: rx, y: ry },
  ].forEach((pt) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  });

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

export function drawShorelineProps(ctx, props, theme, minX, maxX, minY, maxY) {
  for (let i = 0; i < props.length; i++) {
    const p = props[i];
    if (p.y < minY || p.y > maxY || p.x < minX || p.x > maxX) continue;
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.kind === 'tree') {
      ctx.fillStyle = 'rgba(0, 0, 0, 0.26)';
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
