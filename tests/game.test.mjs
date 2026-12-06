import assert from 'node:assert/strict';
import test from 'node:test';

import {
  TIMING_CONFIG,
  computeTimingAccuracyPct,
  computeTimingPhase,
  createPlayer,
  evaluateTimingZone,
} from '../js/player.js';
import { buildRiverSamples, clampSampleIndex, locateOnRiver } from '../js/river.js';
import { LEVELS, buildLevel, isLevelUnlocked, saveLevelRecord, unlockLevel2 } from '../js/levels.js';
import { formatTime } from '../js/ui.js';
import { computeCameraZoom, hasCrossedFinishLine } from '../main.js';

test('computeTimingPhase oscillates smoothly between 0 and 1', () => {
  const half = TIMING_CONFIG.cycleDuration * 0.5;
  assert.equal(computeTimingPhase(0), 0);
  assert.ok(Math.abs(computeTimingPhase(half) - 1) < 1e-9);
  assert.ok(Math.abs(computeTimingPhase(TIMING_CONFIG.cycleDuration) - 0) < 1e-9);
});

test('evaluateTimingZone classifies perfect, good, and poor strokes', () => {
  assert.equal(evaluateTimingZone(0.5), 'perfect');
  assert.equal(evaluateTimingZone(0.32), 'good');
  assert.equal(evaluateTimingZone(0.05), 'poor');
  assert.equal(evaluateTimingZone(0.95), 'poor');
});

test('computeTimingAccuracyPct handles empty and mixed stroke sets', () => {
  assert.equal(computeTimingAccuracyPct({ perfect: 0, good: 0, poor: 0 }), null);
  assert.equal(computeTimingAccuracyPct({ perfect: 4, good: 0, poor: 0 }), 100);
  assert.equal(computeTimingAccuracyPct({ perfect: 2, good: 2, poor: 0 }), 83);
});

test('buildRiverSamples and locateOnRiver return valid normalized river coordinates', () => {
  const { samples, totalLength } = buildRiverSamples(LEVELS[0].waypoints, 12);
  assert.ok(samples.length > 50);
  assert.ok(totalLength > 9000);
  assert.equal(samples[0].progress, 0);
  assert.ok(Math.abs(samples[samples.length - 1].progress - 1) < 1e-9);

  const mid = samples[Math.floor(samples.length * 0.5)];
  const loc = locateOnRiver(samples, mid.x + mid.nx * 25, mid.y + mid.ny * 25, 20);
  assert.ok(Math.abs(loc.lateral - 25) < 5);
  assert.equal(clampSampleIndex(samples, -10), 0);
  assert.equal(clampSampleIndex(samples, 99999), samples.length - 1);
});

test('buildLevel produces deterministic layouts for both levels', () => {
  const l1 = buildLevel(0);
  assert.equal(l1.checkpoints.length, 0);
  assert.equal(l1.logs.length, 0);
  assert.equal(l1.whirlpools.length, 0);
  assert.ok(l1.rocks.length > 10);

  const l2 = buildLevel(1);
  assert.equal(l2.checkpoints.length, 6);
  assert.equal(l2.logs.length, 11);
  assert.equal(l2.whirlpools.length, 5);
});

test('level unlock and record persistence fallback work without localStorage', () => {
  assert.equal(isLevelUnlocked(0), true);
  unlockLevel2();
  assert.equal(isLevelUnlocked(1), true);

  const rec1 = saveLevelRecord(0, 48.25, 1650, 86);
  assert.equal(rec1.bestTime, 48.25);
  assert.equal(rec1.bestScore, 1650);
  assert.equal(rec1.bestAccuracy, 86);

  const rec2 = saveLevelRecord(0, 52.0, 1400, 72);
  assert.equal(rec2.isNewBestTime, false);
  assert.equal(rec2.isNewBestScore, false);
  assert.equal(rec2.bestAccuracy, 86);
});

test('hasCrossedFinishLine, formatTime, and computeCameraZoom behave accurately', () => {
  const l1 = buildLevel(0);
  const p = createPlayer(l1.samples[4]);
  assert.equal(hasCrossedFinishLine(p, l1), false);

  const fin = l1.finishSample;
  p.sampleIndex = l1.samples.length - 8;
  p.x = fin.x + fin.tx * 20;
  p.y = fin.y + fin.ty * 20;
  p.angle = fin.angle;
  assert.equal(hasCrossedFinishLine(p, l1), true);

  assert.equal(formatTime(65.43), '01:05.4');
  assert.equal(formatTime(-3), '00:00.0');
  assert.ok(computeCameraZoom(1280, 720) > 0.8);
});
