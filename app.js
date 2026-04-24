// ── Constants ──────────────────────────────────────────────────────────────

const STABILITY_DELAY = 1500;
const COUNTDOWN_START = 3;
const WINNER_DISPLAY_DURATION = 2500;
const CIRCLE_SIZE = 120;

const PHASE = {
  IDLE:        'IDLE',
  GATHERING:   'GATHERING',
  STABILIZING: 'STABILIZING',
  COUNTDOWN:   'COUNTDOWN',
  WINNER:      'WINNER',
};

// ── State ──────────────────────────────────────────────────────────────────

const state = {
  phase: PHASE.IDLE,
  touches: new Map(),       // touch.identifier → { el, x, y }
  stabilityTimer: null,
  countdownTimer: null,
  countdownValue: COUNTDOWN_START,
  winnerResetTimer: null,
};

// ── DOM refs ───────────────────────────────────────────────────────────────

const stage              = document.getElementById('stage');
const hintIdle           = document.getElementById('hint-idle');
const hintOne            = document.getElementById('hint-one');
const stabilizingEl      = document.getElementById('stabilizing-indicator');
const countdownEl        = document.getElementById('countdown');
const countdownNumEl     = document.getElementById('countdown-number');

// ── Overlap check ─────────────────────────────────────────────────────────

function wouldOverlap(x, y) {
  for (const [, info] of state.touches) {
    if (Math.hypot(x - info.x, y - info.y) < CIRCLE_SIZE) return true;
  }
  return false;
}

// ── Colors ─────────────────────────────────────────────────────────────────

function colorForId(id) {
  const hue = ((id % 5) / 5) * 360;
  return `oklch(85% 0.11 ${hue})`;
}

// ── Circle elements ────────────────────────────────────────────────────────

function createCircle(id, x, y) {
  const color = colorForId(id);
  const el = document.createElement('div');
  el.className = 'touch-circle entering';
  el.style.left = x + 'px';
  el.style.top  = y + 'px';
  el.style.background = color;
  el.style.setProperty('--circle-color', color);
  el.addEventListener('animationend', () => el.classList.remove('entering'), { once: true });
  stage.appendChild(el);
  return el;
}

function dismissLoser(el) {
  el.classList.add('loser');
  el.addEventListener('transitionend', () => el.remove(), { once: true });
}

// ── UI visibility ──────────────────────────────────────────────────────────

function updateUI() {
  hintIdle.style.display      = 'none';
  hintOne.style.display       = 'none';
  stabilizingEl.style.display = 'none';
  countdownEl.style.display   = 'none';

  switch (state.phase) {
    case PHASE.IDLE:
      hintIdle.style.display = '';
      break;
    case PHASE.GATHERING:
      if (state.touches.size === 1) hintOne.style.display = '';
      break;
    case PHASE.STABILIZING:
      stabilizingEl.style.display = '';
      break;
    case PHASE.COUNTDOWN:
      countdownEl.style.display = '';
      break;
    case PHASE.WINNER:
      break;
  }
}

function transitionTo(phase) {
  state.phase = phase;
  updateUI();
}

// ── Timers ─────────────────────────────────────────────────────────────────

function clearStabilityTimer() {
  if (state.stabilityTimer !== null) {
    clearTimeout(state.stabilityTimer);
    state.stabilityTimer = null;
  }
}

function startStabilityTimer() {
  clearStabilityTimer();
  state.stabilityTimer = setTimeout(() => {
    if (state.touches.size >= 2) {
      transitionTo(PHASE.COUNTDOWN);
      startCountdown();
    }
  }, STABILITY_DELAY);
}

function clearCountdown() {
  if (state.countdownTimer !== null) {
    clearInterval(state.countdownTimer);
    state.countdownTimer = null;
  }
}

// ── Countdown ──────────────────────────────────────────────────────────────

function tickCountdown() {
  countdownNumEl.textContent = state.countdownValue;
  countdownNumEl.classList.remove('ticking');
  void countdownNumEl.offsetWidth;  // force reflow to restart animation
  countdownNumEl.classList.add('ticking');
}

function startCountdown() {
  state.countdownValue = COUNTDOWN_START;
  tickCountdown();
  state.countdownTimer = setInterval(() => {
    state.countdownValue--;
    if (state.countdownValue <= 0) {
      clearCountdown();
      revealWinner();
    } else {
      tickCountdown();
    }
  }, 1000);
}

// ── Winner ─────────────────────────────────────────────────────────────────

function revealWinner() {
  transitionTo(PHASE.WINNER);

  const ids = [...state.touches.keys()];
  const winnerId = ids[Math.floor(Math.random() * ids.length)];

  for (const [id, info] of state.touches) {
    if (id === winnerId) {
      info.el.classList.add('winner');
    } else {
      dismissLoser(info.el);
    }
  }

  state.winnerResetTimer = setTimeout(resetToIdle, WINNER_DISPLAY_DURATION);
}

function resetToIdle() {
  clearStabilityTimer();
  clearCountdown();
  if (state.winnerResetTimer !== null) {
    clearTimeout(state.winnerResetTimer);
    state.winnerResetTimer = null;
  }
  for (const [, info] of state.touches) {
    info.el.remove();
  }
  state.touches.clear();
  transitionTo(PHASE.IDLE);
}

// ── Touch logic ────────────────────────────────────────────────────────────

function handleTouchChange() {
  const count = state.touches.size;

  if (state.phase === PHASE.COUNTDOWN) {
    clearCountdown();
  }

  if (count === 0) {
    clearStabilityTimer();
    transitionTo(PHASE.IDLE);
  } else if (count === 1) {
    clearStabilityTimer();
    transitionTo(PHASE.GATHERING);
  } else {
    startStabilityTimer();
    transitionTo(PHASE.STABILIZING);
  }
}

// ── Touch events ───────────────────────────────────────────────────────────

function onTouchStart(e) {
  e.preventDefault();
  if (state.phase === PHASE.WINNER) return;

  for (const touch of e.changedTouches) {
    if (wouldOverlap(touch.clientX, touch.clientY)) continue;
    const el = createCircle(touch.identifier, touch.clientX, touch.clientY);
    state.touches.set(touch.identifier, { el, x: touch.clientX, y: touch.clientY });
  }
  handleTouchChange();
}

function onTouchEnd(e) {
  e.preventDefault();
  if (state.phase === PHASE.WINNER) return;

  for (const touch of e.changedTouches) {
    const info = state.touches.get(touch.identifier);
    if (info) {
      info.el.remove();
      state.touches.delete(touch.identifier);
    }
  }
  handleTouchChange();
}

function onTouchMove(e) {
  e.preventDefault();
  for (const touch of e.changedTouches) {
    const info = state.touches.get(touch.identifier);
    if (info) {
      info.x = touch.clientX;
      info.y = touch.clientY;
      info.el.style.left = touch.clientX + 'px';
      info.el.style.top  = touch.clientY + 'px';
    }
  }
}

function onTouchCancel(e) {
  onTouchEnd(e);
}

// ── Mouse simulation (desktop testing) ────────────────────────────────────

let mouseIdCounter = 1000;  // offset from real touch identifiers

function onMouseDown(e) {
  if (e.button !== 0) return;
  if (state.phase === PHASE.WINNER) return;

  // Click on an existing circle = remove it
  const circleEl = e.target.closest('.touch-circle');
  if (circleEl) {
    for (const [id, info] of state.touches) {
      if (info.el === circleEl) {
        info.el.remove();
        state.touches.delete(id);
        break;
      }
    }
    handleTouchChange();
    return;
  }

  if (wouldOverlap(e.clientX, e.clientY)) return;
  const id = mouseIdCounter++;
  const el = createCircle(id, e.clientX, e.clientY);
  state.touches.set(id, { el, x: e.clientX, y: e.clientY });
  handleTouchChange();
}

// ── Init ───────────────────────────────────────────────────────────────────

function wireControls() {
  stage.addEventListener('touchstart',  onTouchStart,  { passive: false });
  stage.addEventListener('touchend',    onTouchEnd,    { passive: false });
  stage.addEventListener('touchmove',   onTouchMove,   { passive: false });
  stage.addEventListener('touchcancel', onTouchCancel, { passive: false });
  stage.addEventListener('mousedown',   onMouseDown);
}

function init() {
  wireControls();
  transitionTo(PHASE.IDLE);
}

init();

// Reset if browser restores the page from bfcache mid-animation
window.addEventListener('pageshow', (e) => {
  if (e.persisted) resetToIdle();
});

// ── Service Worker ─────────────────────────────────────────────────────────

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(err => {
      console.warn('SW registration failed:', err);
    });
  });
}
