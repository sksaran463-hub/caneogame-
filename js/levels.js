/**
 * Level Registry & Compiler for Canoe Challenge.
 * Strictly TWO playable levels:
 * - Level 1: RIVER TRAINING (Beginner · Static obstacles · Basic water currents)
 * - Level 2: RAPID CHALLENGE (Medium · Dynamic hazards · Dual objectives; unlocked after Level 1)
 */

import { buildRiverSamples } from './river.js';

const LEVEL2_UNLOCK_KEY = 'canoe_challenge_level2_unlocked';
const BEST_TIME_PREFIX = 'canoe_challenge_best_time_';
const BEST_SCORE_PREFIX = 'canoe_challenge_best_score_';

function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function createRockPoly(radius, rng) {
  const count = 7 + Math.floor(rng() * 3);
  const pts = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = radius * (0.76 + rng() * 0.32);
    pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
  }
  return pts;
}

export const LEVELS = [
  {
    id: 0,
    code: 'LEVEL 1',
    name: 'RIVER TRAINING',
    difficulty: 'Beginner',
    summary: 'Static obstacles and basic water currents.',
    distanceMeters: 1800,
    timeLimitSec: 0,
    requiredCheckpoints: 0,
    checkpointCount: 0,
    currentZoneCount: 5,
    rockCount: 19,
    logCount: 0,
    whirlpoolCount: 0,
    seed: 104729,
    theme: {
      waterDeep: '#0c5273',
      waterMid: '#15749c',
      waterShallow: '#2596be',
      foamColor: 'rgba(224, 247, 255, 0.56)',
      highlightColor: 'rgba(186, 230, 253, 0.24)',
      bankPrimary: '#1d4d35',
      bankGrassPatch: '#255c40',
      bankShore: '#7c8f79',
      bankEdge: '#a2b39c',
      treePrimary: '#14532d',
      treeSecondary: '#166534',
      treeHighlight: '#22c55e',
      bushColor: '#2d6a4f',
      rockBase: '#64748b',
      rockHighlight: '#94a3b8',
      rockShadow: '#334155',
      rockOutline: '#1e293b',
      rockAccent: '#4d7c0f',
    },
    // Varying widths: wide open sections (410) and narrow passages (265)
    waypoints: [
      { x: 0, y: 0, width: 390, current: 110 },
      { x: 150, y: 1100, width: 410, current: 118 },
      { x: 410, y: 2250, width: 295, current: 132 },
      { x: 210, y: 3400, width: 270, current: 142 },
      { x: -240, y: 4550, width: 395, current: 128 },
      { x: -430, y: 5700, width: 280, current: 148 },
      { x: -110, y: 6850, width: 415, current: 135 },
      { x: 330, y: 8000, width: 275, current: 150 },
      { x: 170, y: 9150, width: 365, current: 135 },
      { x: 0, y: 10300, width: 400, current: 125 },
    ],
  },
  {
    id: 1,
    code: 'LEVEL 2',
    name: 'RAPID CHALLENGE',
    difficulty: 'Medium',
    summary: 'Dynamic hazards and dual objectives: beat the 75s clock and clear 5 of 6 checkpoints.',
    distanceMeters: 2200,
    timeLimitSec: 75,
    requiredCheckpoints: 5,
    checkpointCount: 6,
    currentZoneCount: 6,
    rockCount: 28,
    logCount: 11,
    whirlpoolCount: 5,
    seed: 219437,
    theme: {
      waterDeep: '#094366',
      waterMid: '#10648f',
      waterShallow: '#1d8ab5',
      foamColor: 'rgba(232, 250, 255, 0.62)',
      highlightColor: 'rgba(186, 230, 253, 0.26)',
      bankPrimary: '#204b31',
      bankGrassPatch: '#295e3d',
      bankShore: '#838c73',
      bankEdge: '#a9b196',
      treePrimary: '#15512b',
      treeSecondary: '#1c6b39',
      treeHighlight: '#4ade80',
      bushColor: '#3f6212',
      rockBase: '#57534e',
      rockHighlight: '#78716c',
      rockShadow: '#292524',
      rockOutline: '#1c1917',
      rockAccent: '#65a30d',
    },
    waypoints: [
      { x: 0, y: 0, width: 375, current: 135 },
      { x: -240, y: 1150, width: 345, current: 150 },
      { x: -560, y: 2300, width: 255, current: 170 },
      { x: -140, y: 3450, width: 380, current: 162 },
      { x: 460, y: 4600, width: 265, current: 185 },
      { x: 700, y: 5750, width: 250, current: 190 },
      { x: 220, y: 6900, width: 390, current: 170 },
      { x: -380, y: 8050, width: 260, current: 188 },
      { x: -560, y: 9200, width: 285, current: 192 },
      { x: -80, y: 10350, width: 375, current: 178 },
      { x: 340, y: 11500, width: 310, current: 175 },
      { x: 40, y: 12650, width: 385, current: 155 },
    ],
  },
];

let memoryLevel2Unlocked = false;

export function isLevelUnlocked(levelId) {
  if (levelId === 0) return true;
  if (memoryLevel2Unlocked) return true;
  try {
    return localStorage.getItem(LEVEL2_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function unlockLevel2() {
  memoryLevel2Unlocked = true;
  try {
    localStorage.setItem(LEVEL2_UNLOCK_KEY, '1');
  } catch {
    // Ignore storage failures
  }
}

export function getBestTime(levelId) {
  try {
    const val = parseFloat(localStorage.getItem(`${BEST_TIME_PREFIX}${levelId}`) || '');
    return Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

export function getBestScore(levelId) {
  try {
    const val = parseInt(localStorage.getItem(`${BEST_SCORE_PREFIX}${levelId}`) || '', 10);
    return Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

export function saveLevelRecord(levelId, timeSec, score) {
  const prevTime = getBestTime(levelId);
  if (prevTime === null || timeSec < prevTime) {
    try {
      localStorage.setItem(`${BEST_TIME_PREFIX}${levelId}`, timeSec.toFixed(2));
    } catch {
      // Ignore
    }
  }
  const prevScore = getBestScore(levelId);
  if (prevScore === null || score > prevScore) {
    try {
      localStorage.setItem(`${BEST_SCORE_PREFIX}${levelId}`, String(Math.round(score)));
    } catch {
      // Ignore
    }
  }
}

export function buildLevel(levelIndex) {
  const def = LEVELS[levelIndex] || LEVELS[0];
  const rng = createRng(def.seed);
  const { samples, totalLength } = buildRiverSamples(def.waypoints, 24);

  const safeStart = Math.floor(samples.length * 0.08);
  const safeEnd = Math.floor(samples.length * 0.93);

  const checkpoints = [];
  for (let c = 0; c < def.checkpointCount; c++) {
    const t = 0.14 + (c / Math.max(1, def.checkpointCount - 1)) * 0.74;
    const idx = Math.min(samples.length - 3, Math.floor(t * samples.length));
    const s = samples[idx];
    const halfSpan = 44;
    const maxOffset = Math.max(20, s.halfWidth - halfSpan - 24);
    const offset = (rng() * 2 - 1) * maxOffset;
    const cx = s.x + s.nx * offset;
    const cy = s.y + s.ny * offset;

    checkpoints.push({
      id: c,
      sampleIndex: idx,
      cx,
      cy,
      left: { x: cx - s.nx * halfSpan, y: cy - s.ny * halfSpan },
      right: { x: cx + s.nx * halfSpan, y: cy + s.ny * halfSpan },
      cleared: false,
      missed: false,
    });
  }

  // Reusable Current Zones: position, direction, force strength, zone size
  const currentZones = [];
  const level2Pattern = [
    { t: 0.11, angleOffset: 0, lateralFrac: 0.0, force: 165, length: 220, width: 78 },
    { t: 0.25, angleOffset: 0.92, lateralFrac: -0.18, force: 150, length: 195, width: 82 },
    { t: 0.40, angleOffset: 0, lateralFrac: 0.12, force: 185, length: 230, width: 74 },
    { t: 0.55, angleOffset: Math.PI - 0.18, lateralFrac: 0.34, force: 225, length: 190, width: 74 },
    { t: 0.71, angleOffset: -0.95, lateralFrac: 0.18, force: 155, length: 200, width: 82 },
    { t: 0.86, angleOffset: 0, lateralFrac: -0.06, force: 195, length: 235, width: 80 },
  ];

  for (let z = 0; z < def.currentZoneCount; z++) {
    if (def.id === 0) {
      // Level 1 (River Training): gentle, easy-to-read downstream training currents
      const t = 0.12 + (z / Math.max(1, def.currentZoneCount)) * 0.76;
      const idx = Math.min(samples.length - 3, Math.floor(t * samples.length));
      const s = samples[idx];
      const offset = (rng() * 2 - 1) * (s.halfWidth * 0.28);
      const bendTrim = z === 2 ? 0.16 : z === 4 ? -0.14 : 0;
      const zoneAngle = s.angle + bendTrim;
      currentZones.push({
        id: z,
        sampleIndex: idx,
        x: s.x + s.nx * offset,
        y: s.y + s.ny * offset,
        dirX: Math.cos(zoneAngle),
        dirY: Math.sin(zoneAngle),
        angle: zoneAngle,
        force: 125 + z * 8,
        length: 215,
        width: 80,
      });
    } else {
      // Level 2 (Rapid Challenge): strong downstream chutes, cross-currents, and side counter-current
      const spec = level2Pattern[z % level2Pattern.length];
      const idx = Math.min(samples.length - 3, Math.floor(spec.t * samples.length));
      const s = samples[idx];
      const offset = spec.lateralFrac * s.halfWidth;
      const zoneAngle = s.angle + spec.angleOffset;
      currentZones.push({
        id: z,
        sampleIndex: idx,
        x: s.x + s.nx * offset,
        y: s.y + s.ny * offset,
        dirX: Math.cos(zoneAngle),
        dirY: Math.sin(zoneAngle),
        angle: zoneAngle,
        force: spec.force,
        length: spec.length,
        width: spec.width,
      });
    }
  }

  // Playable river boulder obstacles
  const rocks = [];
  if (def.id === 0) {
    // Level 1 — RIVER TRAINING progressive 5-section layout:
    // Section A (t=0.00..0.14): Calm starting pool — zero obstacles
    // Section B (t=0.14..0.36): Basic Navigation — wide alternating rocks
    // Section C (t=0.36..0.74): Current Training — rocks framing boost lanes
    // Section D (t=0.74..0.88): Narrow Passage — controlled slalom clearance
    // Section E (t=0.88..1.00): Finish Area — clear unobstructed approach
    const level1RockLayout = [
      // Section B: Basic Navigation (5 rocks/boulders)
      { t: 0.16, latFrac: -0.42, radius: 20, section: 'B' },
      { t: 0.20, latFrac: 0.44, radius: 23, section: 'B' },
      { t: 0.24, latFrac: -0.52, radius: 18, section: 'B' },
      { t: 0.31, latFrac: 0.48, radius: 19, section: 'B' },
      { t: 0.35, latFrac: -0.45, radius: 21, section: 'B' },

      // Section C: Current Training (9 rocks/boulders framing CZ2, CZ3, CZ4)
      { t: 0.39, latFrac: -0.48, radius: 24, section: 'C' },
      { t: 0.43, latFrac: -0.58, radius: 18, section: 'C' },
      { t: 0.43, latFrac: 0.62, radius: 22, section: 'C' },
      { t: 0.49, latFrac: -0.28, radius: 22, section: 'C' },
      { t: 0.55, latFrac: 0.52, radius: 22, section: 'C' },
      { t: 0.61, latFrac: -0.62, radius: 17, section: 'C' },
      { t: 0.61, latFrac: 0.34, radius: 21, section: 'C' },
      { t: 0.66, latFrac: -0.18, radius: 26, section: 'C' },
      { t: 0.66, latFrac: 0.66, radius: 18, section: 'C' },
      { t: 0.71, latFrac: -0.52, radius: 24, section: 'C' },

      // Section D: Narrow Passage (4 staggered rocks maintaining >=140px lane)
      { t: 0.76, latFrac: -0.54, radius: 19, section: 'D' },
      { t: 0.79, latFrac: 0.46, radius: 20, section: 'D' },
      { t: 0.83, latFrac: -0.44, radius: 20, section: 'D' },
      { t: 0.87, latFrac: 0.36, radius: 19, section: 'D' },
    ];

    for (let r = 0; r < level1RockLayout.length; r++) {
      const spec = level1RockLayout[r];
      const idx = Math.min(samples.length - 12, Math.max(28, Math.floor(spec.t * samples.length)));
      const s = samples[idx];
      const maxOffset = Math.max(12, s.halfWidth - spec.radius - 16);
      const offset = Math.max(-maxOffset, Math.min(maxOffset, spec.latFrac * s.halfWidth));
      const x = s.x + s.nx * offset;
      const y = s.y + s.ny * offset;

      if (rocks.some((other) => Math.hypot(other.x - x, other.y - y) < other.radius + spec.radius + 42)) continue;
      if (
        currentZones.some((cz) => {
          const dx = x - cz.x;
          const dy = y - cz.y;
          const along = Math.abs(dx * cz.dirX + dy * cz.dirY);
          const across = Math.abs(-dx * cz.dirY + dy * cz.dirX);
          return along < cz.length * 0.5 + spec.radius + 8 && across < cz.width * 0.5 + spec.radius + 10;
        })
      ) {
        continue;
      }

      rocks.push({
        x,
        y,
        radius: spec.radius,
        section: spec.section,
        rotation: rng() * Math.PI * 2,
        seed: rng() * 10,
        hasMoss: rng() > 0.3,
        points: createRockPoly(spec.radius, rng),
      });
    }
  } else {
    for (let r = 0; r < def.rockCount; r++) {
      const idx = safeStart + Math.floor(rng() * (safeEnd - safeStart));
      const s = samples[idx];
      const radius = 15 + rng() * 14;
      const side = rng() < 0.5 ? -1 : 1;
      const offset = side * (22 + rng() * Math.max(16, s.halfWidth - radius - 28));
      const x = s.x + s.nx * offset;
      const y = s.y + s.ny * offset;

      if (checkpoints.some((cp) => Math.hypot(cp.cx - x, cp.cy - y) < 105)) continue;
      if (currentZones.some((cz) => Math.hypot(cz.x - x, cz.y - y) < 95)) continue;
      if (rocks.some((other) => Math.hypot(other.x - x, other.y - y) < other.radius + radius + 36)) continue;

      rocks.push({
        x,
        y,
        radius,
        rotation: rng() * Math.PI * 2,
        seed: rng() * 10,
        hasMoss: rng() > 0.35,
        points: createRockPoly(radius, rng),
      });
    }
  }

  // Drifting logs (Level 2)
  const logs = [];
  for (let l = 0; l < def.logCount; l++) {
    const idx = safeStart + Math.floor(rng() * (safeEnd - safeStart));
    const s = samples[idx];
    const lateral = (rng() * 2 - 1) * (s.halfWidth * 0.42);
    logs.push({
      sampleIndex: idx,
      baseLateral: lateral,
      x: s.x + s.nx * lateral,
      y: s.y + s.ny * lateral,
      angle: s.angle,
      length: 60 + rng() * 22,
      radius: 9,
      driftPhase: rng() * Math.PI * 2,
      driftAmp: 18 + rng() * 18,
      seed: rng() * 10,
    });
  }

  // Whirlpools (Level 2)
  const whirlpools = [];
  for (let w = 0; w < def.whirlpoolCount; w++) {
    const t = 0.16 + (w / Math.max(1, def.whirlpoolCount)) * 0.7;
    const idx = Math.min(safeEnd, Math.floor(t * samples.length));
    const s = samples[idx];
    const offset = (rng() * 2 - 1) * (s.halfWidth * 0.38);
    whirlpools.push({
      x: s.x + s.nx * offset,
      y: s.y + s.ny * offset,
      radius: 54 + rng() * 12,
      strength: 180,
      clockwise: rng() > 0.5,
    });
  }

  // Pre-generated water ripples & specular highlights (zero per-frame allocations)
  const waterDetails = [];
  for (let i = 2; i < samples.length - 2; i += 2) {
    const s = samples[i];
    const lateral = (rng() * 2 - 1) * (s.halfWidth * 0.72);
    waterDetails.push({
      x: s.x + s.nx * lateral,
      y: s.y + s.ny * lateral,
      angle: s.angle,
      tx: s.tx,
      ty: s.ty,
      kind: rng() > 0.45 ? 'ripple' : 'highlight',
      size: 10 + rng() * 14,
      phase: rng() * Math.PI * 2,
    });
  }

  // Pre-generated shoreline rocks, vegetation, trees, and grass patches
  const bankProps = [];
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    [-1, 1].forEach((side) => {
      // Natural shoreline rocks along river edges
      if (rng() < 0.42) {
        const edgeDist = s.halfWidth + 4 + rng() * 14;
        bankProps.push({
          x: s.x + s.nx * side * edgeDist,
          y: s.y + s.ny * side * edgeDist,
          radius: 6 + rng() * 8,
          kind: 'edgeRock',
        });
      }

      // Grassy vegetation & reeds near shoreline
      if (rng() < 0.35) {
        const bushDist = s.halfWidth + 16 + rng() * 26;
        bankProps.push({
          x: s.x + s.nx * side * bushDist,
          y: s.y + s.ny * side * bushDist,
          radius: 9 + rng() * 8,
          kind: 'bush',
        });
      }

      // Trees & deeper bank boulders every 2nd station
      if (i % 2 === 0 && rng() < 0.78) {
        const distOut = s.halfWidth + 34 + rng() * 125;
        bankProps.push({
          x: s.x + s.nx * side * distOut,
          y: s.y + s.ny * side * distOut,
          radius: 17 + rng() * 18,
          kind: rng() > 0.18 ? 'tree' : 'boulder',
        });
      }
    });
  }

  return {
    ...def,
    samples,
    totalLength,
    checkpoints,
    currentZones,
    rocks,
    logs,
    whirlpools,
    waterDetails,
    bankProps,
    finishSample: samples[samples.length - 8],
  };
}
