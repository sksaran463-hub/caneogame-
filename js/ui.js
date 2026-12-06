/**
 * 2D UI & Screen State Controller for Canoe Challenge.
 * Manages Main Menu, Level Selection (2 levels with lock state), How to Play,
 * Playing HUD, Pause Modal, and Win/Lose Outcome Modal.
 */

import { LEVELS, getBestAccuracy, getBestScore, getBestTime, isLevelUnlocked } from './levels.js';
import { TIMING_CONFIG, computeTimingAccuracyPct } from './player.js';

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
    this.elDamageVignette = document.getElementById('damage-vignette');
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
    this.elHudProgressFill = document.getElementById('hud-progress-fill');
    this.elHudObjSep = document.getElementById('hud-obj-sep');
    this.elHudObjectives = document.getElementById('hud-objectives');
    this.elHudObjLabel = document.getElementById('hud-obj-label');
    this.elHudObjValue = document.getElementById('hud-obj-value');
    this.elHudSpeed = document.getElementById('hud-speed');
    this.elHudCurrentValue = document.getElementById('hud-current-value');
    this.elHudHullText = document.getElementById('hud-hull-text');
    this.elHudHullFill = document.getElementById('hud-hull-fill');
    this.elHudPowerText = document.getElementById('hud-power-text');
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
    this.elOutcomeBestBadge = document.getElementById('outcome-best-badge');
    this.elOutcomeTitle = document.getElementById('outcome-title');
    this.elOutcomeDesc = document.getElementById('outcome-desc');
    this.elOutcomeObjectives = document.getElementById('outcome-objectives');
    this.elOutcomeObjFinish = document.getElementById('outcome-obj-finish');
    this.elOutcomeObjGates = document.getElementById('outcome-obj-gates');
    this.elOutcomeScore = document.getElementById('outcome-score');
    this.elOutcomeTime = document.getElementById('outcome-time');
    this.elOutcomeHull = document.getElementById('outcome-hull');
    this.elOutcomeBest = document.getElementById('outcome-best');
    this.elOutcomeBestScore = document.getElementById('outcome-best-score');
    this.elOutcomeStrokePerfect = document.getElementById('outcome-stroke-perfect');
    this.elOutcomeStrokeGood = document.getElementById('outcome-stroke-good');
    this.elOutcomeStrokePoor = document.getElementById('outcome-stroke-poor');
    this.elOutcomeStrokeAcc = document.getElementById('outcome-stroke-acc');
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
    this.btnMenuSound.setAttribute('aria-pressed', String(!muted));
    this.btnHudMute.setAttribute('aria-pressed', String(!muted));
    this.iconSoundOn.classList.toggle('is-hidden', muted);
    this.iconSoundOff.classList.toggle('is-hidden', !muted);
  }

  refreshLevelSelect() {
    const l2Unlocked = isLevelUnlocked(1);

    this.elLevel2Card.classList.toggle('is-locked', !l2Unlocked);
    this.btnStartLevel2.disabled = !l2Unlocked;
    this.btnStartLevel2.textContent = l2Unlocked ? 'Play Level 2' : 'Locked';
    this.elLevel2Status.classList.toggle('is-unlocked', l2Unlocked);
    this.elLevel2Status.textContent = l2Unlocked
      ? 'Unlocked · Ready to Race'
      : 'Locked · Complete Level 1 to Unlock';

    const t1 = getBestTime(0);
    const s1 = getBestScore(0);
    const a1 = getBestAccuracy(0);
    this.elLevel1Record.textContent =
      t1 !== null
        ? `Best: ${formatTime(t1)} · ${s1 ?? 0} pts${a1 !== null ? ` · ${a1}% acc` : ''}`
        : 'Not completed yet';

    const t2 = getBestTime(1);
    const s2 = getBestScore(1);
    const a2 = getBestAccuracy(1);
    this.elLevel2Record.textContent =
      t2 !== null
        ? `Best: ${formatTime(t2)} · ${s2 ?? 0} pts${a2 !== null ? ` · ${a2}% acc` : ''}`
        : l2Unlocked
          ? 'Ready for first run'
          : 'Complete Level 1 first';
  }

  hideAllOverlays() {
    this.elMainMenu.classList.add('is-hidden');
    this.elLevelSelect.classList.add('is-hidden');
    this.elHowToPlay.classList.add('is-hidden');
    this.elHud.classList.add('is-hidden');
    this.elPauseModal.classList.add('is-hidden');
    this.elOutcomeModal.classList.add('is-hidden');
    if (this.elDamageVignette) {
      this.elDamageVignette.classList.remove('is-impact', 'is-low-hull');
    }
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
    this.elHudTimer.classList.remove('is-warn', 'is-critical');
    this.elHudHullFill.classList.remove('is-warn', 'is-critical');
    if (this.elHudProgressFill) this.elHudProgressFill.style.width = '0%';
    if (this.elHudCurrentValue) {
      this.elHudCurrentValue.textContent = 'Steady';
      this.elHudCurrentValue.classList.remove('is-boost', 'is-cross', 'is-against', 'is-whirlpool');
    }
    if (this.elHudPowerText) {
      this.elHudPowerText.textContent = 'READY';
      this.elHudPowerText.classList.add('is-ready');
      this.elHudPowerText.classList.remove('is-boosting');
    }
    if (this.elHudPowerFill) {
      this.elHudPowerFill.style.width = '100%';
      this.elHudPowerFill.classList.add('is-ready');
      this.elHudPowerFill.classList.remove('is-boosting');
    }
    const hasCp = level.requiredCheckpoints > 0;
    if (this.elHudObjSep) this.elHudObjSep.classList.toggle('is-hidden', !hasCp);
    this.elHudObjectives.classList.toggle('is-hidden', !hasCp);
    this.elHudObjectives.classList.remove('is-complete', 'is-pulse');
    if (hasCp) {
      if (this.elHudObjLabel) this.elHudObjLabel.textContent = 'Checkpoints';
      if (this.elHudObjValue) this.elHudObjValue.textContent = `0/${level.requiredCheckpoints}`;
    }
    if (this.elHudTimingResult) this.elHudTimingResult.classList.add('is-hidden');
    if (this.elHudTimingCursor) this.elHudTimingCursor.classList.remove('is-perfect', 'is-good', 'is-poor');
    if (this.elHudTimingAccuracy) this.elHudTimingAccuracy.textContent = '—';
    this._objPulseTimer = 0;
    this._cache = {
      accuracy: '—',
      timingFeedbackVisible: false,
      timingSeq: 0,
      waterState: 'none',
      powerState: 'ready',
      pwr: 100,
      pct: -1,
    };
    this.clearCallout();
  }

  pulseObjectives() {
    this._objPulseTimer = 0.45;
    if (this.elHudObjectives) {
      this.elHudObjectives.classList.add('is-pulse');
    }
  }

  showPause() {
    this.elPauseModal.classList.remove('is-hidden');
    if (this.btnResume) this.btnResume.focus({ preventScroll: true });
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
    hull = 100,
    checkpointsCleared = 0,
    isNewBestTime = false,
    isNewBestScore = false,
    timingStrokes = null,
    reason = '',
  }) {
    this.elPauseModal.classList.add('is-hidden');
    this.elOutcomeModal.classList.remove('is-hidden');
    this.elOutcomeKicker.classList.toggle('is-warn', Boolean(incomplete));
    this.elOutcomeKicker.classList.toggle('is-lose', !won && !incomplete);

    if (this.elOutcomeBestBadge) {
      const showNewBest = Boolean(won && (isNewBestTime || isNewBestScore));
      this.elOutcomeBestBadge.classList.toggle('is-hidden', !showNewBest);
      if (showNewBest) {
        this.elOutcomeBestBadge.textContent =
          isNewBestTime && isNewBestScore ? 'New Best Time & Score!' : isNewBestTime ? 'New Best Time!' : 'New Best Score!';
      }
    }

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

    const hullInt = Math.max(0, Math.round(hull));
    if (this.elOutcomeHull) {
      this.elOutcomeHull.textContent = `${hullInt}%`;
      this.elOutcomeHull.classList.toggle('is-good', hullInt > 60);
      this.elOutcomeHull.classList.toggle('is-warn', hullInt <= 60 && hullInt > 30);
      this.elOutcomeHull.classList.toggle('is-critical', hullInt <= 30);
    }

    const bestTime = getBestTime(level.id);
    this.elOutcomeBest.textContent = bestTime !== null ? formatTime(bestTime) : '—';
    if (this.elOutcomeBestScore) {
      const bestScore = getBestScore(level.id);
      this.elOutcomeBestScore.textContent = bestScore !== null ? `${bestScore} pts` : '—';
    }

    if (this.elOutcomeStrokePerfect && timingStrokes) {
      this.elOutcomeStrokePerfect.textContent = String(timingStrokes.perfect || 0);
      this.elOutcomeStrokeGood.textContent = String(timingStrokes.good || 0);
      this.elOutcomeStrokePoor.textContent = String(timingStrokes.poor || 0);
      const accPct = computeTimingAccuracyPct(timingStrokes);
      this.elOutcomeStrokeAcc.textContent = accPct !== null ? `${accPct}%` : '—';
    }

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

    const focusTarget = showContinue ? this.btnOutcomeContinue : this.btnOutcomeRetry;
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  }

  showCallout(text, duration = 1.2, tone = '') {
    this.elHudCallout.textContent = text;
    this.elHudCallout.classList.remove('is-hidden', 'is-boost', 'is-against', 'is-cross', 'is-checkpoint');
    if (tone) this.elHudCallout.classList.add(`is-${tone}`);
    this.elHudCallout.dataset.tone = tone;
    this._calloutTimer = duration;
  }

  clearCallout() {
    this._calloutTimer = 0;
    this.elHudCallout.classList.add('is-hidden');
    this.elHudCallout.classList.remove('is-boost', 'is-against', 'is-cross', 'is-checkpoint');
    this.elHudCallout.dataset.tone = '';
  }

  updateHud({ level, player, elapsedSec, dt }) {
    if (this._calloutTimer > 0) {
      this._calloutTimer -= dt;
      if (this._calloutTimer <= 0) {
        this.elHudCallout.classList.add('is-hidden');
      }
    }

    if (this._objPulseTimer > 0) {
      this._objPulseTimer -= dt;
      if (this._objPulseTimer <= 0 && this.elHudObjectives) {
        this.elHudObjectives.classList.remove('is-pulse');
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
      this.elHudTimer.classList.toggle('is-warn', level.timeLimitSec > 0 && displayTime <= 15 && displayTime > 7);
      this.elHudTimer.classList.toggle('is-critical', level.timeLimitSec > 0 && displayTime <= 7);
    }

    const clampedProg = Math.max(0, Math.min(1, player.progress));
    const dist = Math.round(clampedProg * level.distanceMeters);
    const pct = Math.round(clampedProg * 100);
    const distStr = `${dist} / ${level.distanceMeters} m · ${pct}%`;
    if (this._cache.dist !== distStr) {
      this._cache.dist = distStr;
      this.elHudDistance.textContent = distStr;
    }
    if (this.elHudProgressFill && this._cache.pct !== pct) {
      this._cache.pct = pct;
      this.elHudProgressFill.style.width = `${pct}%`;
    }

    if (level.requiredCheckpoints > 0) {
      const req = level.requiredCheckpoints;
      const cleared = player.checkpointsCleared;
      const done = cleared >= req;
      const objStr = done ? `${cleared}/${req} ✓` : `${cleared}/${req}`;
      const labelStr = done ? 'Reach Finish!' : 'Checkpoints';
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

    const waterState = player.inWhirlpool ? 'whirlpool' : player.currentCondition || 'none';
    if (this.elHudCurrentValue && this._cache.waterState !== waterState) {
      this._cache.waterState = waterState;
      this.elHudCurrentValue.classList.remove('is-boost', 'is-cross', 'is-against', 'is-whirlpool');
      if (waterState === 'whirlpool') {
        this.elHudCurrentValue.textContent = 'Whirlpool!';
        this.elHudCurrentValue.classList.add('is-whirlpool');
      } else if (waterState === 'boost') {
        this.elHudCurrentValue.textContent = 'Boost ↑';
        this.elHudCurrentValue.classList.add('is-boost');
      } else if (waterState === 'cross') {
        this.elHudCurrentValue.textContent = 'Cross ↔';
        this.elHudCurrentValue.classList.add('is-cross');
      } else if (waterState === 'against') {
        this.elHudCurrentValue.textContent = 'Against ↓';
        this.elHudCurrentValue.classList.add('is-against');
      } else {
        this.elHudCurrentValue.textContent = 'Steady';
      }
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

    if (this.elDamageVignette) {
      const impactOn = player.hitFlash > 0;
      const lowHullOn = hullInt > 0 && hullInt <= 30;
      if (this._cache.impactOn !== impactOn) {
        this._cache.impactOn = impactOn;
        this.elDamageVignette.classList.toggle('is-impact', impactOn);
      }
      if (this._cache.lowHullOn !== lowHullOn) {
        this._cache.lowHullOn = lowHullOn;
        this.elDamageVignette.classList.toggle('is-low-hull', lowHullOn);
      }
    }

    const pwrInt = Math.round(player.power);
    const isBoosting = player.boostTimer > 0;
    const powerState = isBoosting ? 'boosting' : pwrInt >= 100 ? 'ready' : 'charging';
    if (this._cache.pwr !== pwrInt || this._cache.powerState !== powerState) {
      this._cache.pwr = pwrInt;
      this._cache.powerState = powerState;
      this.elHudPowerFill.style.width = `${isBoosting ? 100 : pwrInt}%`;
      this.elHudPowerFill.classList.toggle('is-ready', powerState === 'ready');
      this.elHudPowerFill.classList.toggle('is-boosting', powerState === 'boosting');
      if (this.elHudPowerText) {
        this.elHudPowerText.textContent =
          powerState === 'boosting' ? 'BOOST!' : powerState === 'ready' ? 'READY' : `${pwrInt}%`;
        this.elHudPowerText.classList.toggle('is-ready', powerState === 'ready');
        this.elHudPowerText.classList.toggle('is-boosting', powerState === 'boosting');
      }
    }

    const cursorLeft = `${(player.timingPhase * 100).toFixed(1)}%`;
    if (this._cache.cursorLeft !== cursorLeft) {
      this._cache.cursorLeft = cursorLeft;
      this.elHudTimingCursor.style.left = cursorLeft;
    }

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
      const accPct = computeTimingAccuracyPct(player.timingStrokes);
      const baseAcc = accPct !== null ? `${accPct}%` : '—';
      const accStr = player.timingStreak >= 2 ? `${baseAcc} · x${player.timingStreak}` : baseAcc;
      if (this._cache.accuracy !== accStr) {
        this._cache.accuracy = accStr;
        this.elHudTimingAccuracy.textContent = accStr;
      }
    }
  }
}
