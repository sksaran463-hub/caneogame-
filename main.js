/**
 * Canoe Challenge — Main Bootstrap & Single requestAnimationFrame Game Loop
 * Pure 2D HTML5 Canvas + Vanilla JavaScript.
 */

import { SoundManager } from './assets/sound.js';
import { LEVELS, buildLevel, isLevelUnlocked, saveLevelRecord, unlockLevel2 } from './js/levels.js';
import { drawNextCheckpointGuide, drawObstaclesAndHazards, updateDynamicHazards } from './js/obstacles.js';
import { createParticlePool, stepPhysics } from './js/physics.js';
import { computeTimingAccuracyPct, createPlayer, drawPlayerCanoe, updatePlayerControls } from './js/player.js';
import { clampSampleIndex, drawRiverEnvironment, drawShorelineProps, getVisibleSampleRange } from './js/river.js';
import { UIController } from './js/ui.js';

const State = {
  MAIN_MENU: 'MAIN_MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  HOW_TO_PLAY: 'HOW_TO_PLAY',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  INCOMPLETE: 'INCOMPLETE',
  WIN: 'WIN',
  LOSE: 'LOSE',
};

function createInputController(onFirstGesture) {
  const held = { left: false, right: false, paddle: false, power: false };
  const justPressed = { paddle: false, power: false, pause: false, mute: false, restart: false, confirm: false };
  const rawDown = new Set();
  const touchDown = { left: false, right: false, paddle: false, power: false };
  let gestureUnlocked = false;
  const notifyGesture = () => {
    if (!gestureUnlocked && onFirstGesture) {
      gestureUnlocked = true;
      onFirstGesture();
    }
  };

  const keyToAction = {
    KeyA: 'left',
    ArrowLeft: 'left',
    KeyD: 'right',
    ArrowRight: 'right',
    KeyW: 'paddle',
    ArrowUp: 'paddle',
    Space: 'power',
  };

  const recompute = () => {
    held.left = rawDown.has('KeyA') || rawDown.has('ArrowLeft') || touchDown.left;
    held.right = rawDown.has('KeyD') || rawDown.has('ArrowRight') || touchDown.right;
    held.paddle = rawDown.has('KeyW') || rawDown.has('ArrowUp') || touchDown.paddle;
    held.power = rawDown.has('Space') || touchDown.power;
  };

  window.addEventListener('keydown', (e) => {
    notifyGesture();
    if (['Space', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    const repeat = rawDown.has(e.code);
    rawDown.add(e.code);
    const act = keyToAction[e.code];
    if (act) {
      held[act] = true;
      if (!repeat && (act === 'paddle' || act === 'power')) {
        justPressed[act] = true;
      }
    }
    if (!repeat && e.code === 'Escape') {
      justPressed.pause = true;
    }
    if (!repeat && e.code === 'KeyM') {
      justPressed.mute = true;
    }
    if (!repeat && e.code === 'KeyR') {
      justPressed.restart = true;
    }
    if (!repeat && e.code === 'Enter') {
      const tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag !== 'BUTTON' && tag !== 'A') {
        justPressed.confirm = true;
      }
    }
  });

  window.addEventListener('pointerdown', notifyGesture, { passive: true });

  window.addEventListener('keyup', (e) => {
    rawDown.delete(e.code);
    recompute();
  });

  window.addEventListener('blur', () => {
    rawDown.clear();
    touchDown.left = false;
    touchDown.right = false;
    touchDown.paddle = false;
    touchDown.power = false;
    recompute();
  });

  [
    ['touch-left', 'left'],
    ['touch-right', 'right'],
    ['touch-paddle', 'paddle'],
    ['touch-power', 'power'],
  ].forEach(([id, act]) => {
    const el = document.getElementById(id);
    if (!el) return;
    const onDown = (e) => {
      e.preventDefault();
      notifyGesture();
      if (!touchDown[act] && (act === 'paddle' || act === 'power')) {
        justPressed[act] = true;
      }
      touchDown[act] = true;
      recompute();
    };
    const onUp = (e) => {
      e.preventDefault();
      touchDown[act] = false;
      recompute();
    };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('pointerleave', onUp);
  });

  return {
    held,
    justPressed,
    clearAll() {
      rawDown.clear();
      touchDown.left = false;
      touchDown.right = false;
      touchDown.paddle = false;
      touchDown.power = false;
      recompute();
      justPressed.paddle = false;
      justPressed.power = false;
      justPressed.pause = false;
      justPressed.mute = false;
      justPressed.restart = false;
      justPressed.confirm = false;
    },
    consumeFrame() {
      justPressed.paddle = false;
      justPressed.power = false;
      justPressed.pause = false;
      justPressed.mute = false;
      justPressed.restart = false;
      justPressed.confirm = false;
    },
  };
}

export function computeCameraZoom(viewportW, viewportH) {
  return Math.max(0.68, Math.min(1.08, Math.min(viewportW, viewportH) / 760));
}

export function hasCrossedFinishLine(player, level) {
  const finishIdx = level.samples.length - 8;
  if (player.sampleIndex > finishIdx) return true;
  if (player.sampleIndex < finishIdx) return false;
  const finishSample = level.finishSample || level.samples[finishIdx];
  const bowX = player.x + Math.cos(player.angle) * 16;
  const bowY = player.y + Math.sin(player.angle) * 16;
  const pastFinish =
    (bowX - finishSample.x) * finishSample.tx + (bowY - finishSample.y) * finishSample.ty;
  return pastFinish >= 0;
}

export function updateGameplayCamera(camera, player, level, viewportW, viewportH, dt) {
  const halfViewW = (viewportW * 0.5) / camera.zoom;
  const halfViewH = (viewportH * 0.5) / camera.zoom;

  // Smooth velocity look-ahead prevents sudden camera snaps on sharp turns or collisions
  const maxLookX = Math.min(72, halfViewW * 0.2);
  const maxLookY = Math.min(88, halfViewH * 0.22);
  const desiredLookX = Math.max(-maxLookX, Math.min(maxLookX, player.vx * 0.22));
  const desiredLookY = Math.max(-maxLookY, Math.min(maxLookY, player.vy * 0.24));
  const lookSmooth = 1 - Math.exp(-3.5 * dt);
  camera.lookX += (desiredLookX - camera.lookX) * lookSmooth;
  camera.lookY += (desiredLookY - camera.lookY) * lookSmooth;

  // Blend slightly toward local river centerline while keeping the canoe safely centered in viewport
  const idx = clampSampleIndex(level.samples, player.sampleIndex);
  const riverSample = level.samples[idx];
  const rawTargetX = (player.x + camera.lookX) * 0.84 + riverSample.x * 0.16;
  const maxOffsetX = Math.min(85, halfViewW * 0.28);
  const targetX = Math.max(player.x - maxOffsetX, Math.min(player.x + maxOffsetX, rawTargetX));

  // Clamp vertically inside extended river world without pushing canoe out of central playable band
  const firstY = level.samples[0].y - 620;
  const lastY = level.samples[level.samples.length - 1].y + 620;
  let targetY = player.y + camera.lookY;
  if (lastY - firstY > halfViewH * 2) {
    const worldMinY = firstY + halfViewH;
    const worldMaxY = lastY - halfViewH;
    const clampedWorldY = Math.max(worldMinY, Math.min(worldMaxY, targetY));
    const maxOffsetY = Math.min(100, halfViewH * 0.28);
    targetY = Math.max(player.y - maxOffsetY, Math.min(player.y + maxOffsetY, clampedWorldY));
  }

  const followSmooth = 1 - Math.exp(-7.2 * dt);
  camera.x += (targetX - camera.x) * followSmooth;
  camera.y += (targetY - camera.y) * followSmooth;

  if (camera.shake > 0) {
    camera.shake = Math.max(0, camera.shake - dt * 2.8);
  }
}

function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false });

  const sound = new SoundManager();
  const input = createInputController(() => sound.unlock());
  const particles = createParticlePool(320);

  let state = State.MAIN_MENU;
  let currentLevelIndex = 0;
  let level = buildLevel(0);
  let player = createPlayer(level.samples[4]);

  // Menu decorative canoe gliding smoothly down the animated river
  const menuCanoe = createPlayer(level.samples[6]);

  let viewportW = 0;
  let viewportH = 0;
  let dpr = 0;
  const camera = { x: menuCanoe.x, y: menuCanoe.y, lookX: 0, lookY: 0, zoom: 1, shake: 0 };

  let timeSec = 0;
  let elapsedSec = 0;
  let lowHullWarned = false;
  let lowTimeWarned = false;
  let lastFrameMs = performance.now();

  const resizeCanvas = () => {
    const nextW = window.innerWidth;
    const nextH = window.innerHeight;
    const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
    if (nextW === viewportW && nextH === viewportH && nextDpr === dpr) return;
    viewportW = nextW;
    viewportH = nextH;
    dpr = nextDpr;
    canvas.width = Math.max(1, Math.floor(viewportW * dpr));
    canvas.height = Math.max(1, Math.floor(viewportH * dpr));
    camera.zoom = computeCameraZoom(viewportW, viewportH);
  };

  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  const startLevel = (levelIdx) => {
    if (!Number.isInteger(levelIdx) || levelIdx < 0 || levelIdx >= LEVELS.length) return;
    if (levelIdx > 0 && !isLevelUnlocked(levelIdx)) return;
    sound.unlock();
    sound.setAmbient(0);
    sound.playClick();
    currentLevelIndex = levelIdx;
    level = buildLevel(levelIdx);
    updateDynamicHazards(level, 0);
    player = createPlayer(level.samples[4]);
    particles.clear();
    input.clearAll();
    elapsedSec = 0;
    lowHullWarned = false;
    lowTimeWarned = false;
    camera.x = player.x;
    camera.y = player.y;
    camera.lookX = 0;
    camera.lookY = 0;
    camera.shake = 0;
    state = State.PLAYING;
    ui.showPlaying(level);
    ui.updateHud({ level, player, elapsedSec: 0, dt: 0 });
    if (levelIdx === 0) {
      ui.showCallout('Paddle W/↑ on green · Steer A/D · Space: Power', 2.4);
    }
  };

  const pauseGameplay = (silent = false) => {
    if (state !== State.PLAYING) return;
    if (!silent) sound.playClick();
    sound.setAmbient(0);
    input.clearAll();
    state = State.PAUSED;
    ui.showPause();
  };

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      pauseGameplay(true);
    } else {
      lastFrameMs = performance.now();
    }
  });
  window.addEventListener('blur', () => pauseGameplay(true));

  const ui = new UIController({
    onPlayLevel: (idx) => startLevel(idx),
    onOpenLevelSelect: () => {
      sound.unlock();
      sound.playClick();
      state = State.LEVEL_SELECT;
      ui.showLevelSelect();
    },
    onOpenHowToPlay: () => {
      sound.unlock();
      sound.playClick();
      state = State.HOW_TO_PLAY;
      ui.showHowToPlay();
    },
    onBackToMenu: () => {
      sound.unlock();
      sound.playClick();
      sound.setAmbient(0);
      input.clearAll();
      particles.clear();
      elapsedSec = 0;
      lowHullWarned = false;
      lowTimeWarned = false;
      if (currentLevelIndex !== 0) {
        currentLevelIndex = 0;
        level = buildLevel(0);
      }
      camera.lookX = 0;
      camera.lookY = 0;
      camera.shake = 0;
      state = State.MAIN_MENU;
      ui.showMainMenu();
    },
    onToggleSound: () => {
      sound.unlock();
      const muted = sound.toggleMute();
      ui.syncSound(muted);
      if (!muted) sound.playClick();
    },
    onPause: () => pauseGameplay(false),
    onResume: () => {
      if (state !== State.PAUSED) return;
      sound.playClick();
      input.clearAll();
      lastFrameMs = performance.now();
      state = State.PLAYING;
      ui.hidePause();
    },
    onRestart: () => startLevel(currentLevelIndex),
    onContinueIncomplete: () => {
      if (state !== State.INCOMPLETE || !level) return;
      const nextCp = level.checkpoints.find((cp) => !cp.cleared);
      if (!nextCp) return;
      const timeLeft = level.timeLimitSec > 0 ? level.timeLimitSec - elapsedSec : Infinity;
      if (player.capsized || timeLeft < 4) return;

      sound.unlock();
      sound.playClick();
      const targetIdx = Math.max(4, nextCp.sampleIndex - 8);
      const s = level.samples[targetIdx];
      player.x = s.x;
      player.y = s.y;
      player.angle = s.angle;
      player.angularVel = 0;
      player.vx = s.tx * 95;
      player.vy = s.ty * 95;
      player.speed = 95;
      player.sampleIndex = targetIdx;
      player.progress = s.progress;
      player.currentCondition = 'none';
      player.inWhirlpool = false;
      player.whirlpoolFxTimer = 0;
      player.hitFlash = 0;
      player.boostTimer = 0;
      player.invulnTimer = Math.max(player.invulnTimer, 0.8);
      player.finished = false;

      particles.clear();
      input.clearAll();
      sound.setAmbient(0.25 + (player.speed / 440) * 0.75);
      camera.x = player.x;
      camera.y = player.y;
      camera.lookX = 0;
      camera.lookY = 0;
      camera.shake = 0;

      state = State.PLAYING;
      ui.showPlaying(level);
      ui.updateHud({ level, player, elapsedSec, dt: 0 });
      const rem = Math.max(1, level.requiredCheckpoints - player.checkpointsCleared);
      ui.showCallout(`Continue! Collect ${rem} remaining checkpoint${rem === 1 ? '' : 's'}`, 1.8);
    },
  });

  ui.syncSound(sound.isMuted());
  ui.showMainMenu();

  const finishLevel = (won, reason = '') => {
    if (state !== State.PLAYING) return;
    sound.setAmbient(0);
    input.clearAll();
    sound.playOutcome(won, false);

    const finalTime =
      !won && level.timeLimitSec > 0 && elapsedSec >= level.timeLimitSec
        ? level.timeLimitSec
        : elapsedSec;
    let isNewBestTime = false;
    let isNewBestScore = false;

    if (won) {
      player.finished = true;
      player.progress = 1;
      const bonus = Math.round(player.hull * 5);
      player.score += 500 + bonus;
      const record = saveLevelRecord(
        level.id,
        finalTime,
        player.score,
        computeTimingAccuracyPct(player.timingStrokes)
      );
      isNewBestTime = record.isNewBestTime;
      isNewBestScore = record.isNewBestScore;
      if (level.id === 0) {
        unlockLevel2();
      }
      particles.emitSplash(player.x, player.y, 18, '#fbbf24');
      particles.emitSplash(player.x, player.y, 14, '#34d399');
      if (particles.emitSpark) particles.emitSpark(player.x, player.y, 14, '#fef08a');
      if (particles.emitRipple) particles.emitRipple(player.x, player.y, 'rgba(251, 191, 36, 0.9)', 14, 0.65);
      state = State.WIN;
    } else {
      state = State.LOSE;
    }

    ui.updateHud({ level, player, elapsedSec: finalTime, dt: 0 });
    ui.showOutcome({
      won,
      incomplete: false,
      canContinue: false,
      finishReached: won,
      level,
      elapsedSec: finalTime,
      score: player.score,
      hull: player.hull,
      checkpointsCleared: player.checkpointsCleared,
      isNewBestTime,
      isNewBestScore,
      timingStrokes: player.timingStrokes,
      reason,
    });
  };

  const finishLevelIncomplete = () => {
    if (state !== State.PLAYING) return;
    sound.setAmbient(0);
    input.clearAll();
    sound.playOutcome(false, true);

    const rem = Math.max(1, level.requiredCheckpoints - player.checkpointsCleared);
    const timeLeft = level.timeLimitSec > 0 ? level.timeLimitSec - elapsedSec : Infinity;
    const canContinue = !player.capsized && timeLeft >= 4;
    const nounVerb = rem === 1 ? 'checkpoint remains' : 'checkpoints remain';
    const reason = canContinue
      ? `You crossed the finish line, but ${rem} ${nounVerb} (${player.checkpointsCleared}/${level.requiredCheckpoints} collected). Continue to collect the remaining checkpoints or restart!`
      : `You crossed the finish line with ${rem} checkpoint${rem === 1 ? '' : 's'} left (${player.checkpointsCleared}/${level.requiredCheckpoints}) and insufficient time to continue.`;

    state = State.INCOMPLETE;
    ui.updateHud({ level, player, elapsedSec, dt: 0 });
    ui.showOutcome({
      won: false,
      incomplete: true,
      canContinue,
      finishReached: true,
      level,
      elapsedSec,
      score: player.score,
      hull: player.hull,
      checkpointsCleared: player.checkpointsCleared,
      timingStrokes: player.timingStrokes,
      reason,
    });
  };

  const update = (dt) => {
    if (input.justPressed.mute) {
      sound.unlock();
      const muted = sound.toggleMute();
      ui.syncSound(muted);
      if (!muted) sound.playClick();
    }

    if (
      input.justPressed.restart &&
      (state === State.PLAYING ||
        state === State.PAUSED ||
        state === State.WIN ||
        state === State.LOSE ||
        state === State.INCOMPLETE)
    ) {
      startLevel(currentLevelIndex);
      return;
    }

    if (input.justPressed.confirm) {
      if (state === State.MAIN_MENU) {
        startLevel(0);
        return;
      }
      if (state === State.PAUSED) {
        sound.playClick();
        input.clearAll();
        lastFrameMs = performance.now();
        state = State.PLAYING;
        ui.hidePause();
        return;
      }
      if (state === State.WIN || state === State.LOSE) {
        startLevel(currentLevelIndex);
        return;
      }
    }

    if (state === State.PAUSED) {
      if (input.justPressed.pause) {
        sound.playClick();
        input.clearAll();
        state = State.PLAYING;
        ui.hidePause();
      }
      return;
    }

    timeSec += dt;

    // Animated 2D river & small 2D canoe illustration on menu screens
    if (state === State.MAIN_MENU || state === State.LEVEL_SELECT || state === State.HOW_TO_PLAY) {
      const idxFloat = (timeSec * 4.5) % (level.samples.length - 30);
      const i0 = Math.floor(idxFloat) + 8;
      const s = level.samples[i0];
      const sway = Math.sin(timeSec * 1.1) * 42;
      menuCanoe.x = s.x + s.nx * sway;
      menuCanoe.y = s.y + s.ny * sway;
      menuCanoe.angle = s.angle + Math.cos(timeSec * 1.1) * 0.14;
      menuCanoe.speed = 180;
      menuCanoe.animState = 'paddle_forward';
      menuCanoe.strokePhase += dt * 7;
      menuCanoe.paddleSide = Math.sin(menuCanoe.strokePhase * 0.5) >= 0 ? 1 : -1;
      if (Math.random() < dt * 7) {
        particles.emitWake(
          menuCanoe.x - Math.cos(menuCanoe.angle) * 20,
          menuCanoe.y - Math.sin(menuCanoe.angle) * 20,
          -Math.cos(menuCanoe.angle) * 60,
          -Math.sin(menuCanoe.angle) * 60
        );
      }
      particles.update(dt);
      camera.x += (s.x - camera.x) * (1 - Math.exp(-3 * dt));
      camera.y += (s.y - camera.y) * (1 - Math.exp(-3 * dt));
      return;
    }

    if (state === State.WIN || state === State.LOSE || state === State.INCOMPLETE) {
      particles.update(dt);
      return;
    }

    // Active Gameplay (State.PLAYING)
    if (input.justPressed.pause) {
      pauseGameplay(false);
      return;
    }

    elapsedSec += dt;
    updateDynamicHazards(level, elapsedSec, dt);

    updatePlayerControls(player, input, dt, sound, particles, {
      onPowerBoost: () => {
        ui.showCallout('Power Paddle!', 0.9, 'boost');
      },
      onStreak: (streak, bonus) => {
        ui.showCallout(`Timing Streak x${streak} (+${bonus} pts)!`, 1.1, 'boost');
      },
    });

    stepPhysics(player, level, dt, sound, particles, {
      onImpact: (dmg, shake) => {
        camera.shake = Math.min(1, camera.shake + shake);
        if (player.hull > 0 && player.hull <= 30 && !lowHullWarned) {
          lowHullWarned = true;
          if (sound.playWarning) sound.playWarning();
          ui.showCallout(`Hull Critical (${Math.round(player.hull)}%)!`, 1.4, 'against');
        } else if (dmg > 0) {
          ui.showCallout(`Hull Hit (-${dmg}%)`, 0.9, 'against');
        }
      },
      onCurrentChange: (condition) => {
        if (condition === 'boost') ui.showCallout('CURRENT BOOST', 1.0, 'boost');
        else if (condition === 'against') ui.showCallout('CURRENT AGAINST', 1.0, 'against');
        else if (condition === 'cross') ui.showCallout('CROSS CURRENT', 0.9, 'cross');
      },
      onWhirlpoolEnter: () => ui.showCallout('WHIRLPOOL PULL!', 1.0, 'cross'),
      onWhirlpoolExit: () => ui.showCallout('Escaped Whirlpool!', 0.85, 'checkpoint'),
      onCheckpoint: (count, total) => {
        ui.pulseObjectives();
        if (count >= total) {
          ui.showCallout(`All ${count}/${total} Checkpoints Cleared — Reach Finish!`, 1.7, 'checkpoint');
        } else {
          ui.showCallout(`Checkpoint ${count}/${total} (+150 · +30% Power)`, 1.2, 'checkpoint');
        }
      },
    });

    // Passive distance score
    player.score += (player.speed * dt) * 0.04;

    particles.update(dt);
    sound.setAmbient(0.25 + (player.speed / 440) * 0.75);

    // Smooth top-down 2D camera follow with river boundary clamping
    updateGameplayCamera(camera, player, level, viewportW, viewportH, dt);

    ui.updateHud({ level, player, elapsedSec, dt });

    // Win / Lose checks
    if (player.capsized) {
      finishLevel(false, 'Your canoe took too much hull damage and capsized.');
      return;
    }

    if (level.timeLimitSec > 0) {
      const timeLeft = level.timeLimitSec - elapsedSec;
      if (timeLeft <= 15 && timeLeft > 0 && !lowTimeWarned) {
        lowTimeWarned = true;
        if (sound.playWarning) sound.playWarning();
        ui.showCallout('15s Remaining — Sprint to Finish!', 1.5, 'against');
      }
      if (elapsedSec >= level.timeLimitSec) {
        finishLevel(false, `Time ran out before completing ${level.name}.`);
        return;
      }
    }

    if (hasCrossedFinishLine(player, level)) {
      if (level.requiredCheckpoints > 0 && player.checkpointsCleared < level.requiredCheckpoints) {
        finishLevelIncomplete();
      } else {
        finishLevel(true);
      }
    }
  };

  const render = () => {
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = level.theme.bankPrimary;
    ctx.fillRect(0, 0, viewportW, viewportH);

    const shakeMag = camera.shake * camera.shake * 7.5;
    const sx = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;
    const sy = shakeMag > 0 ? (Math.random() * 2 - 1) * shakeMag : 0;

    ctx.translate(viewportW * 0.5 + sx, viewportH * 0.5 + sy);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    const halfW = (viewportW * 0.5) / camera.zoom + 240;
    const halfH = (viewportH * 0.5) / camera.zoom + 240;
    const minX = camera.x - halfW;
    const maxX = camera.x + halfW;
    const minY = camera.y - halfH;
    const maxY = camera.y + halfH;

    const { startIdx, endIdx } = getVisibleSampleRange(level.samples, minY, maxY);
    const hazardTime =
      state === State.MAIN_MENU || state === State.LEVEL_SELECT || state === State.HOW_TO_PLAY
        ? timeSec
        : elapsedSec;
    drawRiverEnvironment(ctx, level, startIdx, endIdx, minY, maxY, timeSec);
    drawObstaclesAndHazards(ctx, level, minY, maxY, hazardTime);
    particles.draw(ctx, minX, maxX, minY, maxY);

    const activeCanoe =
      state === State.MAIN_MENU || state === State.LEVEL_SELECT || state === State.HOW_TO_PLAY
        ? menuCanoe
        : player;
    drawPlayerCanoe(ctx, activeCanoe, timeSec);
    if (state === State.PLAYING) {
      drawNextCheckpointGuide(ctx, player, level, timeSec);
    }

    drawShorelineProps(ctx, level.bankProps, level.theme, minX, maxX, minY, maxY);
    ctx.restore();

    if (state === State.PLAYING && player.boostTimer > 0) {
      const alpha = Math.min(0.42, (player.boostTimer / 0.75) * 0.42);
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.strokeStyle = `rgba(186, 230, 253, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const xOff = side > 0 ? 14 + (i * 11) % 44 : viewportW - (14 + (i * 11) % 44);
        const yBase = ((timeSec * 820 + i * 137) % (viewportH + 120)) - 60;
        ctx.beginPath();
        ctx.moveTo(xOff, yBase);
        ctx.lineTo(xOff, yBase + 46);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  // Single requestAnimationFrame game loop
  const gameLoop = (nowMs) => {
    const rawDt = (nowMs - lastFrameMs) / 1000;
    lastFrameMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.0001), 0.05);

    update(dt);
    render();
    input.consumeFrame();

    requestAnimationFrame(gameLoop);
  };

  requestAnimationFrame(gameLoop);
}

if (typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootstrap);
  } else {
    bootstrap();
  }
}
