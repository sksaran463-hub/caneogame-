/**
 * Canoe Challenge — Main Bootstrap & Single requestAnimationFrame Game Loop
 * Pure 2D HTML5 Canvas + Vanilla JavaScript.
 */

import { SoundManager } from './assets/sound.js';
import { buildLevel, saveLevelRecord, unlockLevel2 } from './js/levels.js';
import { drawObstaclesAndHazards, updateDynamicHazards } from './js/obstacles.js';
import { createParticlePool, stepPhysics } from './js/physics.js';
import { createPlayer, drawPlayerCanoe, updatePlayerControls } from './js/player.js';
import { drawRiverEnvironment, drawShorelineProps, getVisibleSampleRange } from './js/river.js';
import { UIController } from './js/ui.js';

const State = {
  MAIN_MENU: 'MAIN_MENU',
  LEVEL_SELECT: 'LEVEL_SELECT',
  HOW_TO_PLAY: 'HOW_TO_PLAY',
  PLAYING: 'PLAYING',
  PAUSED: 'PAUSED',
  WIN: 'WIN',
  LOSE: 'LOSE',
};

function createInputController() {
  const held = { left: false, right: false, paddle: false, power: false };
  const justPressed = { paddle: false, power: false, pause: false };
  const rawDown = new Set();
  const touchDown = { left: false, right: false, paddle: false, power: false };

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
  });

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
    },
    consumeFrame() {
      justPressed.paddle = false;
      justPressed.power = false;
      justPressed.pause = false;
    },
  };
}

function bootstrap() {
  const canvas = document.getElementById('game-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d', { alpha: false });

  const sound = new SoundManager();
  const input = createInputController();
  const particles = createParticlePool(240);

  let state = State.MAIN_MENU;
  let currentLevelIndex = 0;
  let level = buildLevel(0);
  let player = createPlayer(level.samples[4]);

  // Menu decorative canoe gliding smoothly down the animated river
  const menuCanoe = createPlayer(level.samples[6]);

  let viewportW = window.innerWidth;
  let viewportH = window.innerHeight;
  let dpr = 1;
  const camera = { x: menuCanoe.x, y: menuCanoe.y, zoom: 1, shake: 0 };

  let timeSec = 0;
  let elapsedSec = 0;
  let lastFrameMs = performance.now();

  const resizeCanvas = () => {
    viewportW = window.innerWidth;
    viewportH = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.floor(viewportW * dpr));
    canvas.height = Math.max(1, Math.floor(viewportH * dpr));
    camera.zoom = Math.max(0.74, Math.min(1.08, Math.min(viewportW, viewportH) / 760));
  };

  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  const startLevel = (levelIdx) => {
    sound.unlock();
    sound.playClick();
    currentLevelIndex = levelIdx;
    level = buildLevel(levelIdx);
    player = createPlayer(level.samples[4]);
    particles.clear();
    input.clearAll();
    elapsedSec = 0;
    camera.x = player.x;
    camera.y = player.y;
    camera.shake = 0;
    state = State.PLAYING;
    ui.showPlaying(level);
  };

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
      if (currentLevelIndex !== 0) {
        currentLevelIndex = 0;
        level = buildLevel(0);
      }
      state = State.MAIN_MENU;
      ui.showMainMenu();
    },
    onToggleSound: () => {
      sound.unlock();
      const muted = sound.toggleMute();
      ui.syncSound(muted);
      if (!muted) sound.playClick();
    },
    onPause: () => {
      if (state !== State.PLAYING) return;
      sound.playClick();
      sound.setAmbient(0);
      input.clearAll();
      state = State.PAUSED;
      ui.showPause();
    },
    onResume: () => {
      if (state !== State.PAUSED) return;
      sound.playClick();
      state = State.PLAYING;
      ui.hidePause();
    },
    onRestart: () => startLevel(currentLevelIndex),
  });

  ui.syncSound(sound.isMuted());
  ui.showMainMenu();

  const finishLevel = (won, reason = '') => {
    sound.setAmbient(0);
    input.clearAll();
    sound.playOutcome(won);

    if (won) {
      const bonus = Math.round(player.hull * 5);
      player.score += 500 + bonus;
      saveLevelRecord(level.id, elapsedSec, player.score);
      if (level.id === 0) {
        unlockLevel2();
      }
      state = State.WIN;
    } else {
      state = State.LOSE;
    }

    ui.showOutcome({
      won,
      level,
      elapsedSec,
      score: player.score,
      checkpointsCleared: player.checkpointsCleared,
      reason,
    });
  };

  const update = (dt) => {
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

    if (state === State.PAUSED) {
      if (input.justPressed.pause) {
        state = State.PLAYING;
        ui.hidePause();
      }
      return;
    }

    if (state === State.WIN || state === State.LOSE) {
      particles.update(dt);
      return;
    }

    // Active Gameplay (State.PLAYING)
    if (input.justPressed.pause) {
      sound.setAmbient(0);
      input.clearAll();
      state = State.PAUSED;
      ui.showPause();
      return;
    }

    elapsedSec += dt;
    updateDynamicHazards(level, timeSec);

    updatePlayerControls(player, input, dt, sound, particles, () => {
      ui.showCallout('Power Paddle!', 0.9);
    });

    stepPhysics(player, level, dt, sound, particles, {
      onImpact: (dmg, shake) => {
        camera.shake = Math.min(1, camera.shake + shake);
        if (dmg >= 10) ui.showCallout(`Hull Hit (-${dmg}%)`, 0.9);
      },
      onCurrentChange: (condition) => {
        if (condition === 'boost') ui.showCallout('CURRENT BOOST', 1.0, 'boost');
        else if (condition === 'against') ui.showCallout('CURRENT AGAINST', 1.0, 'against');
        else if (condition === 'cross') ui.showCallout('CROSS CURRENT', 0.9, 'cross');
      },
      onCheckpoint: (count, total) => ui.showCallout(`Gate Cleared (${count}/${total})`, 1.05),
    });

    // Passive distance score
    player.score += (player.speed * dt) * 0.04;

    particles.update(dt);
    sound.setAmbient(0.25 + (player.speed / 440) * 0.75);

    // Camera follow with look-ahead & decaying shake
    const targetX = player.x + Math.max(-140, Math.min(140, player.vx * 0.3));
    const targetY = player.y + Math.max(-130, Math.min(130, player.vy * 0.3));
    const smooth = 1 - Math.exp(-6.5 * dt);
    camera.x += (targetX - camera.x) * smooth;
    camera.y += (targetY - camera.y) * smooth;
    if (camera.shake > 0) {
      camera.shake = Math.max(0, camera.shake - dt * 2.5);
    }

    ui.updateHud({ level, player, elapsedSec, dt });

    // Win / Lose checks
    if (player.capsized) {
      finishLevel(false, 'Your canoe took too much hull damage and capsized.');
      return;
    }

    if (level.timeLimitSec > 0 && elapsedSec >= level.timeLimitSec) {
      finishLevel(false, `Time ran out before reaching the ${level.name} finish line.`);
      return;
    }

    const finishIdx = level.samples.length - 8;
    if (player.sampleIndex >= finishIdx) {
      if (level.requiredCheckpoints > 0 && player.checkpointsCleared < level.requiredCheckpoints) {
        finishLevel(
          false,
          `You crossed the finish line, but only cleared ${player.checkpointsCleared} of ${level.requiredCheckpoints} required checkpoints.`
        );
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

    const shakeMag = camera.shake * camera.shake * 12;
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
    drawRiverEnvironment(ctx, level, startIdx, endIdx, minY, maxY, timeSec);
    drawObstaclesAndHazards(ctx, level, minY, maxY, timeSec);
    particles.draw(ctx);

    const activeCanoe =
      state === State.MAIN_MENU || state === State.LEVEL_SELECT || state === State.HOW_TO_PLAY
        ? menuCanoe
        : player;
    drawPlayerCanoe(ctx, activeCanoe, timeSec);

    drawShorelineProps(ctx, level.bankProps, level.theme, minX, maxX, minY, maxY);
    ctx.restore();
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

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap);
} else {
  bootstrap();
}
