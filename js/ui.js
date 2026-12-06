/**
 * 2D UI & Screen State Controller for Canoe Challenge.
 * Manages Main Menu, Level Selection (2 levels with lock state), How to Play,
 * Playing HUD, Pause Modal, and Win/Lose Outcome Modal.
 */

import { LEVELS, getBestScore, getBestTime, isLevelUnlocked } from './levels.js';
import { TIMING_CONFIG } from './player.js';

export function formatTime(seconds) {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe * 10) % 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export class UIController {
  constructor(handlers) {
    this.handlers = handlers;
    this._cache = {};
    this._calloutTimer = 0;

    // Screen containers
    this.elMainMenu = document.getElementById('screen-main-menu');
    this.elLevelSelect = document.getElementById('screen-level-select');
    this.elHowToPlay = document.getElementById('screen-how-to-play');
    this.elHud = document.getElementById('hud-overlay');
    this.elPauseModal = document.getElementById('modal-pause');
    this.elOutcomeModal = document.getElementById('modal-outcome');

    // Main menu buttons
    this.btnPlay = document.getElementById('btn-menu-play');
    this.btnLevels = document.getElementById('btn-menu-levels');
    this.btnHowTo = document.getElementById('btn-menu-howto');
    this.btnMenuSound = document.getElementById('btn-menu-sound');

    // Submenu buttons
    this.btnLevelsBack = document.getElementById('btn-levels-back');
    this.btnHowToBack = document.getElementById('btn-howto-back');
    this.btnStartLevel1 = document.getElementById('btn-start-level-1');
    this.btnStartLevel2 = document.getElementById('btn-start-level-2');

    // Level 2 lock/unlock elements
    this.elLevel2Card = document.getElementById('level-card-2');
    this.elLevel2Status = document.getElementById('level-2-status');
    this.elLevel1Record = document.getElementById('level-1-record');
    this.elLevel2Record = document.getElementById('level-2-record');

    // HUD elements
    this.elHudLevel = document.getElementById('hud-level');
    this.elHudScore = document.getElementById('hud-score');
    this.elHudTimer = document.getElementById('hud-timer');
    this.elHudTimerLabel = document.getElementById('hud-timer-label');
    this.elHudDistance = document.getElementById('hud-distance');
    this.elHudObjSep = document.getElementById('hud-obj-sep');
    this.elHudObjectives = document.getElementById('hud-objectives');
    this.elHudObjLabel = document.getElementById('hud-obj-label');
    this.elHudObjValue = document.getElementById('hud-obj-value');
    this.elHudSpeed = document.getElementById('hud-speed');
    this.elHudHullText = document.getElementById('hud-hull-text');
    this.elHudHullFill = document.getElementById('hud-hull-fill');
    this.elHudPowerFill = document.getElementById('hud-power-fill');
    this.elHudGoodZone = document.getElementById('hud-goodzone');
    this.elHudSweetSpot = document.getElementById('hud-sweetspot');
    this.elHudTimingCursor = document.getElementById('hud-timing-cursor');
    this.elHudTimingResult = document.getElementById('hud-timing-result');
    this.elHudTimingAccuracy = document.getElementById('hud-timing-accuracy');
    this.elHudCallout = document.getElementById('hud-callout');
    this.btnHudMute = document.getElementById('btn-hud-mute');
    this.btnHudPause = document.getElementById('btn-hud-pause');
    this.iconSoundOn = document.getElementById('icon-sound-on');
    this.iconSoundOff = document.getElementById('icon-sound-off');

    // Pause modal buttons
    this.btnResume = document.getElementById('btn-pause-resume');
    this.btnPauseRestart = document.getElementById('btn-pause-restart');
    this.btnPauseMenu = document.getElementById('btn-pause-menu');

    // Outcome modal elements
    this.elOutcomeKicker = document.getElementById('outcome-kicker');
    this.elOutcomeTitle = document.getElementById('outcome-title');
    this.elOutcomeDesc = document.getElementById('outcome-desc');
    this.elOutcomeObjectives = document.getElementById('outcome-objectives');
    this.elOutcomeObjFinish = document.getElementById('outcome-obj-finish');
    this.elOutcomeObjGates = document.getElementById('outcome-obj-gates');
    this.elOutcomeScore = document.getElementById('outcome-score');
    this.elOutcomeTime = document.getElementById('outcome-time');
    this.elOutcomeBest = document.getElementById('outcome-best');
    this.btnOutcomeContinue = document.getElementById('btn-outcome-continue');
    this.btnOutcomeRetry = document.getElementById('btn-outcome-retry');
    this.btnOutcomeNext = document.getElementById('btn-outcome-next');
    this.btnOutcomeMenu = document.getElementById('btn-outcome-menu');

    this._bindOnce();
    this._syncTimingZones();
    this.refreshLevelSelect();
  }

  _syncTimingZones() {
    if (this.elHudGoodZone) {
      const gw = TIMING_CONFIG.goodWidth * 100;
      this.elHudGoodZone.style.left = `${(50 - gw * 0.5).toFixed(1)}%`;
      this.elHudGoodZone.style.width = `${gw.toFixed(1)}%`;
    }
    if (this.elHudSweetSpot) {
      const pw = TIMING_CONFIG.perfectWidth * 100;
      this.elHudSweetSpot.style.left = `${(50 - pw * 0.5).toFixed(1)}%`;
      this.elHudSweetSpot.style.width = `${pw.toFixed(1)}%`;
    }
  }

  _bindOnce() {
    this.btnPlay.addEventListener('click', () => this.handlers.onPlayLevel(0));
    this.btnLevels.addEventListener('click', () => this.handlers.onOpenLevelSelect());
    this.btnHowTo.addEventListener('click', () => this.handlers.onOpenHowToPlay());
    this.btnMenuSound.addEventListener('click', () => this.handlers.onToggleSound());

    this.btnLevelsBack.addEventListener('click', () => this.handlers.onBackToMenu());
    this.btnHowToBack.addEventListener('click', () => this.handlers.onBackToMenu());

    this.btnStartLevel1.addEventListener('click', () => this.handlers.onPlayLevel(0));
    this.btnStartLevel2.addEventListener('click', () => {
      if (isLevelUnlocked(1)) {
        this.handlers.onPlayLevel(1);
      }
    });

    this.btnHudMute.addEventListener('click', () => this.handlers.onToggleSound());
    this.btnHudPause.addEventListener('click', () => this.handlers.onPause());

    this.btnResume.addEventListener('click', () => this.handlers.onResume());
    this.btnPauseRestart.addEventListener('click', () => this.handlers.onRestart());
    this.btnPauseMenu.addEventListener('click', () => this.handlers.onBackToMenu());

    if (this.btnOutcomeContinue) {
      this.btnOutcomeContinue.addEventListener('click', () => {
        if (this.handlers.onContinueIncomplete) this.handlers.onContinueIncomplete();
      });
    }
    this.btnOutcomeRetry.addEventListener('click', () => this.handlers.onRestart());
    this.btnOutcomeNext.addEventListener('click', () => this.handlers.onPlayLevel(1));
    this.btnOutcomeMenu.addEventListener('click', () => this.handlers.onBackToMenu());
  }

  syncSound(muted) {
    this.btnMenuSound.textContent = muted ? 'Sound: OFF' : 'Sound: ON';
    this.iconSoundOn.classList.toggle('is-hidden', muted);
    this.iconSoundOff.classList.toggle('is-hidden', !muted);
  }

  refreshLevelSelect() {
    const l2Unlocked = isLevelUnlocked(1);

    this.elLevel2Card.classList.toggle('is-locked', !l2Unlocked);
    this.btnStartLevel2.disabled = !l2Unlocked;
    this.btnStartLevel2.textContent = l2Unlocked ? 'Play Level 2' : 'Locked';
    this.elLevel2Status.textContent = l2Unlocked
      ? 'Unlocked · Ready to Race'
      : 'Locked · Complete Level 1 to Unlock';

    const t1 = getBestTime(0);
    const s1 = getBestScore(0);
    this.elLevel1Record.textContent =
      t1 !== null ? `Best: ${formatTime(t1)} · ${s1 ?? 0} pts` : 'Not completed yet';

    const t2 = getBestTime(1);
    const s2 = getBestScore(1);
    this.elLevel2Record.textContent =
      t2 !== null ? `Best: ${formatTime(t2)} · ${s2 ?? 0} pts` : l2Unlocked ? 'Ready for first run' : 'Complete Level 1 first';
  }

  hideAllOverlays() {
    this.elMainMenu.classList.add('is-hidden');
    this.elLevelSelect.classList.add('is-hidden');
    this.elHowToPlay.classList.add('is-hidden');
    this.elHud.classList.add('is-hidden');
    this.elPauseModal.classList.add('is-hidden');
    this.elOutcomeModal.classList.add('is-hidden');
  }

  showMainMenu() {
    this.hideAllOverlays();
    this.elMainMenu.classList.remove('is-hidden');
  }

  showLevelSelect() {
    this.refreshLevelSelect();
    this.hideAllOverlays();
    this.elLevelSelect.classList.remove('is-hidden');
  }

  showHowToPlay() {
    this.hideAllOverlays();
    this.elHowToPlay.classList.remove('is-hidden');
  }

  showPlaying(level) {
    this.hideAllOverlays();
    this.elHud.classList.remove('is-hidden');
    this.elHudLevel.textContent = `${level.code} · ${level.name}`;
    this.elHudTimerLabel.textContent = level.timeLimitSec > 0 ? 'Time Left' : 'Time';
    this.elHudTimer.classList.remove('is-warn');
    this.elHudHullFill.classList.remove('is-warn', 'is-critical');
    const hasCp = level.requiredCheckpoints > 0;
    if (this.elHudObjSep) this.elHudObjSep.classList.toggle('is-hidden', !hasCp);
    this.elHudObjectives.classList.toggle('is-hidden', !hasCp);
    this.elHudObjectives.classList.remove('is-complete');
    if (hasCp) {
      if (this.elHudObjLabel) this.elHudObjLabel.textContent = 'Checkpoints';
      if (this.elHudObjValue) this.elHudObjValue.textContent = `0/${level.requiredCheckpoints}`;
    }
    if (this.elHudTimingResult) this.elHudTimingResult.classList.add('is-hidden');
    if (this.elHudTimingCursor) this.elHudTimingCursor.classList.remove('is-perfect', 'is-good', 'is-poor');
    if (this.elHudTimingAccuracy) this.elHudTimingAccuracy.textContent = '—';
    this._cache = {
      accuracy: '—',
      timingFeedbackVisible: false,
      timingSeq: 0,
    };
    this.clearCallout();
  }

  showPause() {
    this.elPauseModal.classList.remove('is-hidden');
  }

  hidePause() {
    this.elPauseModal.classList.add('is-hidden');
  }

  showOutcome({
    won,
    incomplete = false,
    canContinue = false,
    finishReached = false,
    level,
    elapsedSec,
    score,
    checkpointsCleared,
    reason,
  }) {
    this.elPauseModal.classList.add('is-hidden');
    this.elOutcomeModal.classList.remove('is-hidden');
    this.elOutcomeKicker.classList.toggle('is-warn', Boolean(incomplete));

    if (won) {
      this.elOutcomeKicker.textContent = `${level.code} · Victory`;
      this.elOutcomeTitle.textContent =
        level.requiredCheckpoints > 0 ? 'Dual Objectives Complete!' : 'Finish Line Reached!';
      this.elOutcomeDesc.textContent =
        level.id === 0
          ? 'River Training complete. Level 2 (Rapid Challenge) is now unlocked!'
          : `Finish line crossed with all ${checkpointsCleared}/${level.requiredCheckpoints} checkpoints collected!`;
    } else if (incomplete) {
      const rem = Math.max(0, level.requiredCheckpoints - checkpointsCleared);
      this.elOutcomeKicker.textContent = `${level.code} · Objective Incomplete`;
      this.elOutcomeTitle.textContent = 'Checkpoints Remaining!';
      this.elOutcomeDesc.textContent =
        reason ||
        `You reached the finish line, but ${rem} ${rem === 1 ? 'checkpoint remains' : 'checkpoints remain'} (${checkpointsCleared}/${level.requiredCheckpoints} collected).`;
    } else {
      this.elOutcomeKicker.textContent = `${level.code} · Run Ended`;
      this.elOutcomeTitle.textContent = 'Challenge Failed';
      this.elOutcomeDesc.textContent = reason;
    }

    if (this.elOutcomeObjectives) {
      const hasCp = level.requiredCheckpoints > 0;
      this.elOutcomeObjectives.classList.toggle('is-hidden', !hasCp);
      if (hasCp) {
        const finDone = Boolean(won || finishReached);
        const cpDone = checkpointsCleared >= level.requiredCheckpoints;
        const rem = Math.max(0, level.requiredCheckpoints - checkpointsCleared);
        this.elOutcomeObjFinish.textContent = finDone ? 'Finish Line: Reached ✓' : 'Finish Line: Pending';
        this.elOutcomeObjFinish.classList.toggle('is-done', finDone);
        this.elOutcomeObjGates.textContent = cpDone
          ? `Checkpoints: ${checkpointsCleared}/${level.requiredCheckpoints} ✓`
          : `Checkpoints: ${checkpointsCleared}/${level.requiredCheckpoints} (${rem} left)`;
        this.elOutcomeObjGates.classList.toggle('is-done', cpDone);
      }
    }

    this.elOutcomeScore.textContent = String(Math.round(score));
    this.elOutcomeTime.textContent = formatTime(elapsedSec);
    const best = getBestTime(level.id);
    this.elOutcomeBest.textContent = best !== null ? formatTime(best) : '—';

    const showContinue = Boolean(incomplete && canContinue);
    if (this.btnOutcomeContinue) {
      this.btnOutcomeContinue.classList.toggle('is-hidden', !showContinue);
      if (showContinue) {
        const rem = Math.max(0, level.requiredCheckpoints - checkpointsCleared);
        this.btnOutcomeContinue.textContent = `Continue (${rem} Left)`;
      }
    }
    this.btnOutcomeRetry.classList.toggle('btn-primary', !showContinue);
    this.btnOutcomeRetry.classList.toggle('btn-secondary', showContinue);

    const showNext = won && level.id === 0 && isLevelUnlocked(1);
    this.btnOutcomeNext.classList.toggle('is-hidden', !showNext);
    this.btnOutcomeRetry.textContent = won ? 'Play Again' : incomplete ? 'Restart Level' : 'Try Again';
  }

  showCallout(text, duration = 1.2, tone = '') {
    this.elHudCallout.textContent = text;
    this.elHudCallout.classList.remove('is-hidden', 'is-boost', 'is-against', 'is-cross');
    if (tone) this.elHudCallout.classList.add(`is-${tone}`);
    this.elHudCallout.dataset.tone = tone;
    this._calloutTimer = duration;
  }

  clearCallout() {
    this._calloutTimer = 0;
    this.elHudCallout.classList.add('is-hidden');
    this.elHudCallout.classList.remove('is-boost', 'is-against', 'is-cross');
    this.elHudCallout.dataset.tone = '';
  }

  updateHud({ level, player, elapsedSec, dt }) {
    if (this._calloutTimer > 0) {
      this._calloutTimer -= dt;
      if (this._calloutTimer <= 0) {
        this.elHudCallout.classList.add('is-hidden');
      }
    }

    const scoreStr = String(Math.round(player.score));
    if (this._cache.score !== scoreStr) {
      this._cache.score = scoreStr;
      this.elHudScore.textContent = scoreStr;
    }

    const displayTime = level.timeLimitSec > 0 ? Math.max(0, level.timeLimitSec - elapsedSec) : elapsedSec;
    const timeStr = formatTime(displayTime);
    if (this._cache.time !== timeStr) {
      this._cache.time = timeStr;
      this.elHudTimer.textContent = timeStr;
      this.elHudTimer.classList.toggle('is-warn', level.timeLimitSec > 0 && displayTime <= 15);
    }

    const dist = Math.round(Math.max(0, Math.min(1, player.progress)) * level.distanceMeters);
    const distStr = `${dist} / ${level.distanceMeters} m`;
    if (this._cache.dist !== distStr) {
      this._cache.dist = distStr;
      this.elHudDistance.textContent = distStr;
    }

    if (level.requiredCheckpoints > 0) {
      const req = level.requiredCheckpoints;
      const cleared = player.checkpointsCleared;
      const done = cleared >= req;
      const objStr = done ? `${cleared}/${req} ✓` : `${cleared}/${req}`;
      const labelStr = done ? 'Finish!' : 'Checkpoints';
      if (this._cache.obj !== objStr) {
        this._cache.obj = objStr;
        if (this.elHudObjValue) this.elHudObjValue.textContent = objStr;
        else this.elHudObjectives.textContent = `Checkpoints ${objStr}`;
        if (this.elHudObjLabel) this.elHudObjLabel.textContent = labelStr;
        this.elHudObjectives.classList.toggle('is-complete', done);
      }
    }

    const knots = Math.round(player.speed * 0.062);
    const speedStr = `${knots} kt`;
    if (this._cache.speed !== speedStr) {
      this._cache.speed = speedStr;
      this.elHudSpeed.textContent = speedStr;
    }

    const hullInt = Math.round(player.hull);
    const hullText = `${hullInt}%`;
    if (this._cache.hull !== hullText) {
      this._cache.hull = hullText;
      this.elHudHullText.textContent = hullText;
      this.elHudHullFill.style.width = `${hullInt}%`;
      this.elHudHullFill.classList.toggle('is-warn', hullInt <= 60 && hullInt > 30);
      this.elHudHullFill.classList.toggle('is-critical', hullInt <= 30);
    }

    const pwrInt = Math.round(player.power);
    if (this._cache.pwr !== pwrInt) {
      this._cache.pwr = pwrInt;
      this.elHudPowerFill.style.width = `${pwrInt}%`;
    }

    this.elHudTimingCursor.style.left = `${(player.timingPhase * 100).toFixed(1)}%`;

    const showFeedback = player.timingFeedbackTimer > 0 && Boolean(player.timingFeedback);
    if (showFeedback) {
      if (this._cache.timingSeq !== player.timingFeedbackSeq || !this._cache.timingFeedbackVisible) {
        this._cache.timingSeq = player.timingFeedbackSeq;
        this._cache.timingFeedbackVisible = true;
        this.elHudTimingResult.textContent = player.timingFeedback;
        this.elHudTimingResult.classList.remove('is-hidden', 'is-perfect', 'is-good', 'is-poor');
        this.elHudTimingResult.classList.add(`is-${player.timingZone}`);
        this.elHudTimingCursor.classList.remove('is-perfect', 'is-good', 'is-poor');
        this.elHudTimingCursor.classList.add(`is-${player.timingZone}`);
      }
    } else if (this._cache.timingFeedbackVisible) {
      this._cache.timingFeedbackVisible = false;
      this.elHudTimingResult.classList.add('is-hidden');
      this.elHudTimingCursor.classList.remove('is-perfect', 'is-good', 'is-poor');
    }

    if (player.timingStrokes) {
      const total =
        player.timingStrokes.perfect + player.timingStrokes.good + player.timingStrokes.poor;
      const accStr =
        total > 0
          ? `${Math.round(((player.timingStrokes.perfect + player.timingStrokes.good * 0.65) / total) * 100)}%`
          : '—';
      if (this._cache.accuracy !== accStr) {
        this._cache.accuracy = accStr;
        this.elHudTimingAccuracy.textContent = accStr;
      }
    }
  }
}
