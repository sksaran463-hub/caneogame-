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
    boostCount: 4,
    rockCount: 24,
    logCount: 0,
    whirlpoolCount: 0,
    seed: 104729,
    theme: {
      waterDeep: '#0c4a5e',
      waterMid: '#136b7e',
      waterShallow: '#218b98',
      foamColor: 'rgba(232, 252, 255, 0.55)',
      bankPrimary: '#1f4e37',
      bankShore: '#6b7f6e',
      bankEdge: '#94a396',
      treePrimary: '#14532d',
      treeSecondary: '#166534',
      treeHighlight: '#22c55e',
      rockBase: '#64748b',
      rockHighlight: '#94a3b8',
      rockShadow: '#334155',
      rockOutline: '#1e293b',
      rockAccent: '#4d7c0f',
    },
    waypoints: [
      { x: 0, y: 0, width: 360, current: 110 },
      { x: 140, y: 1100, width: 350, current: 120 },
      { x: 400, y: 2250, width: 340, current: 130 },
      { x: 220, y: 3400, width: 340, current: 135 },
      { x: -220, y: 4550, width: 345, current: 135 },
      { x: -420, y: 5700, width: 335, current: 145 },
      { x: -120, y: 6850, width: 350, current: 140 },
      { x: 320, y: 8000, width: 340, current: 145 },
      { x: 180, y: 9150, width: 355, current: 135 },
      { x: 0, y: 10300, width: 375, current: 125 },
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
    boostCount: 5,
    rockCount: 28,
    logCount: 11,
    whirlpoolCount: 5,
    seed: 219437,
    theme: {
      waterDeep: '#0a3b58',
      waterMid: '#0e5879',
      waterShallow: '#1b7f9e',
      foamColor: 'rgba(240, 253, 255, 0.62)',
      bankPrimary: '#3f3b21',
      bankShore: '#78684b',
      bankEdge: '#a89674',
      treePrimary: '#713f12',
      treeSecondary: '#854d0e',
      treeHighlight: '#ca8a04',
      rockBase: '#57534e',
      rockHighlight: '#78716c',
      rockShadow: '#292524',
      rockOutline: '#1c1917',
      rockAccent: '#65a30d',
    },
    waypoints: [
      { x: 0, y: 0, width: 340, current: 135 },
      { x: -240, y: 1150, width: 325, current: 150 },
      { x: -560, y: 2300, width: 310, current: 165 },
      { x: -140, y: 3450, width: 315, current: 170 },
      { x: 460, y: 4600, width: 300, current: 180 },
      { x: 700, y: 5750, width: 295, current: 185 },
      { x: 220, y: 6900, width: 315, current: 175 },
      { x: -380, y: 8050, width: 300, current: 185 },
      { x: -560, y: 9200, width: 300, current: 190 },
      { x: -80, y: 10350, width: 315, current: 180 },
      { x: 340, y: 11500, width: 325, current: 175 },
      { x: 40, y: 12650, width: 350, current: 155 },
    ],
  },
];

export function isLevelUnlocked(levelId) {
  if (levelId === 0) return true;
  try {
    return localStorage.getItem(LEVEL2_UNLOCK_KEY) === '1';
  } catch {
    return false;
  }
}

export function unlockLevel2() {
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

  const boosts = [];
  for (let b = 0; b < def.boostCount; b++) {
    const t = 0.1 + (b / Math.max(1, def.boostCount)) * 0.78;
    const idx = Math.min(samples.length - 3, Math.floor(t * samples.length));
    const s = samples[idx];
    const offset = (rng() * 2 - 1) * (s.halfWidth * 0.42);
    boosts.push({
      x: s.x + s.nx * offset,
      y: s.y + s.ny * offset,
      angle: s.angle,
      length: 130,
      width: 44,
    });
  }

  const rocks = [];
  for (let r = 0; r < def.rockCount; r++) {
    const idx = safeStart + Math.floor(rng() * (safeEnd - safeStart));
    const s = samples[idx];
    const radius = 16 + rng() * 14;
    const side = rng() < 0.5 ? -1 : 1;
    const offset = side * (18 + rng() * Math.max(20, s.halfWidth - radius - 28));
    const x = s.x + s.nx * offset;
    const y = s.y + s.ny * offset;

    if (checkpoints.some((cp) => Math.hypot(cp.cx - x, cp.cy - y) < 105)) continue;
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

  const logs = [];
  for (let l = 0; l < def.logCount; l++) {
    const idx = safeStart + Math.floor(rng() * (safeEnd - safeStart));
    const s = samples[idx];
    const lateral = (rng() * 2 - 1) * (s.halfWidth * 0.45);
    logs.push({
      sampleIndex: idx,
      baseLateral: lateral,
      x: s.x + s.nx * lateral,
      y: s.y + s.ny * lateral,
      angle: s.angle,
      length: 62 + rng() * 22,
      radius: 9,
      driftPhase: rng() * Math.PI * 2,
      driftAmp: 20 + rng() * 20,
      seed: rng() * 10,
    });
  }

  const whirlpools = [];
  for (let w = 0; w < def.whirlpoolCount; w++) {
    const t = 0.16 + (w / Math.max(1, def.whirlpoolCount)) * 0.7;
    const idx = Math.min(safeEnd, Math.floor(t * samples.length));
    const s = samples[idx];
    const offset = (rng() * 2 - 1) * (s.halfWidth * 0.4);
    whirlpools.push({
      x: s.x + s.nx * offset,
      y: s.y + s.ny * offset,
      radius: 56 + rng() * 12,
      strength: 180,
      clockwise: rng() > 0.5,
    });
  }

  const bankProps = [];
  for (let i = 0; i < samples.length; i += 2) {
    const s = samples[i];
    [-1, 1].forEach((side) => {
      if (rng() < 0.72) {
        const distOut = s.halfWidth + 28 + rng() * 110;
        bankProps.push({
          x: s.x + s.nx * side * distOut,
          y: s.y + s.ny * side * distOut,
          radius: 16 + rng() * 18,
          kind: rng() > 0.22 ? 'tree' : 'boulder',
        });
      }
    });
  }

  return {
    ...def,
    samples,
    totalLength,
    checkpoints,
    boosts,
    rocks,
    logs,
    whirlpools,
    bankProps,
    finishSample: samples[samples.length - 8],
  };
}
