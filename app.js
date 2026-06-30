const ALL_BELLS = [9, 13, 18, 26, 35, 44, 53, 62, 70];

const MOVEMENTS = [
  {
    name: 'GOBLET SQUAT',
    unlock: 0,
    step: 1,
    blurb: 'Foundation — posterior chain, brace, full body. Start here.',
    guide: {
      start: {
        label: 'Standing Position',
        image: 'images/guides/goblet-squat-start.svg',
        cues: [
          'Stand with feet slightly wider than shoulder width.',
          'Hold the bell at chest height, elbows tucked in.',
          'Keep your back straight and core braced.',
        ],
      },
      finish: {
        label: 'Bottom Position',
        image: 'images/guides/goblet-squat-finish.svg',
        cues: [
          'Push your hips back and lower your body.',
          'Sit between your heels, elbows inside your knees.',
          'Keep your chest up and look straight ahead.',
          'Drive through your heels to stand back up.',
        ],
      },
    },
  },
  {
    name: 'SQUAT CLEAN & PRESS',
    unlock: 300,
    step: 2,
    blurb: 'Squat, clean to chest, press overhead. The advance.',
    guide: {
      start: {
        label: 'Floor Position',
        image: 'images/guides/squat-clean-press-start.svg',
        cues: [
          'Stand over the bell with feet shoulder-width apart.',
          'Hinge at the hips and grip the handle with both hands.',
          'Keep your back flat and chest up.',
        ],
      },
      finish: {
        label: 'Overhead Lockout',
        image: 'images/guides/squat-clean-press-finish.svg',
        cues: [
          'Squat down, clean the bell to your chest, and stand.',
          'Press the bell straight overhead to lockout.',
          'Keep your core tight and biceps by your ears.',
          'Lower with control and repeat.',
        ],
      },
    },
  },
  {
    name: 'TWO HAND SWING',
    unlock: 600,
    step: 3,
    blurb: 'Hinge power when the chain is ready.',
    guide: {
      start: {
        label: 'Hinge Position',
        image: 'images/guides/two-hand-swing-start.svg',
        cues: [
          'Stand with feet slightly wider than shoulder width.',
          'Hinge at the hips, back flat, knees slightly bent.',
          'Grip the bell with both hands, arms loose.',
        ],
      },
      finish: {
        label: 'Top of Swing',
        image: 'images/guides/two-hand-swing-finish.svg',
        cues: [
          'Snap your hips forward to drive the bell up.',
          'Bell reaches chest height — arms stay straight.',
          'Squeeze glutes at the top, core braced.',
          'Let the bell fall back and hinge to repeat.',
        ],
      },
    },
  },
];

const MOVEMENT_ALIASES = {
  'TWO HAND OVERHEAD PRESS': 'SQUAT CLEAN & PRESS',
};

const store = {
  sessions: [],
  ownedBells: [],
  selectedBell: 0,
  selectedMovement: 'GOBLET SQUAT',
  isRunning: false,
  elapsedSeconds: 0,
  savedElapsed: 0,
  savedScore: 0,
  dropdownOpen: false,
  showPostSession: false,
  timerId: null,
  wakeLock: null,
};

function score(weight, seconds, movementCount = 1) {
  if (!seconds || seconds <= 0) return 0;
  return Math.floor((weight * 300 * movementCount) / seconds);
}

function cumulativeScore() {
  return store.sessions.reduce((sum, s) => sum + sessionScore(s), 0);
}

function normalizeMovement(name) {
  return MOVEMENT_ALIASES[name] || name;
}

function nextUnlock() {
  const total = cumulativeScore();
  return MOVEMENTS.find((m) => m.unlock > total) || null;
}

function ensureValidMovement() {
  store.selectedMovement = normalizeMovement(store.selectedMovement);
  const unlocked = unlockedMovements();
  if (!unlocked.some((m) => m.name === store.selectedMovement)) {
    store.selectedMovement = unlocked[0]?.name || 'GOBLET SQUAT';
  }
}

function sessionScore(session) {
  return score(session.weightLbs, session.timeSeconds);
}

function load() {
  try {
    const bells = localStorage.getItem('30ft_ownedBells');
    if (bells) store.ownedBells = bells.split(',').map(Number).filter(Boolean);
    const raw = localStorage.getItem('30ft_sessions');
    if (raw) {
      store.sessions = JSON.parse(raw).map((s) => ({
        ...s,
        movement: normalizeMovement(s.movement),
      }));
    }
  } catch (e) {
    console.error(e);
  }
  ensureValidMovement();
}

function saveSessions() {
  localStorage.setItem('30ft_sessions', JSON.stringify(store.sessions));
}

function saveBells() {
  localStorage.setItem('30ft_ownedBells', store.ownedBells.join(','));
  localStorage.setItem('30ft_onboarding', '1');
}

function hasOnboarding() {
  return localStorage.getItem('30ft_onboarding') === '1' && store.ownedBells.length > 0;
}

function unlockedMovements() {
  const total = cumulativeScore();
  return MOVEMENTS.filter((m) => total >= m.unlock);
}

function formatElapsed(seconds) {
  if (!seconds) return '—:——';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatDate(d) {
  return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatTime(d) {
  return d.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function kettlebellHTML(weight, dim) {
  return `
    <div class="kb-icon${dim ? ' dim' : ''}">
      <img src="images/kettlebell.svg" alt="" aria-hidden="true" />
      <div class="kb-weight">
        <span class="num">${weight}</span>
        <span class="unit">LB</span>
      </div>
    </div>`;
}

async function requestWakeLock() {
  try {
    if ('wakeLock' in navigator) {
      store.wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch (e) {}
}

function releaseWakeLock() {
  if (store.wakeLock) {
    store.wakeLock.release().catch(() => {});
    store.wakeLock = null;
  }
}

function startTimer() {
  store.elapsedSeconds = 0;
  store.savedElapsed = 0;
  store.savedScore = 0;
  store.showPostSession = false;
  store.isRunning = true;
  store.dropdownOpen = false;
  requestWakeLock();
  store.timerId = setInterval(() => {
    store.elapsedSeconds += 1;
    renderWorkout();
  }, 1000);
  renderWorkout();
}

function stopTimer() {
  store.isRunning = false;
  clearInterval(store.timerId);
  store.timerId = null;
  releaseWakeLock();
  if (store.elapsedSeconds <= 0) {
    renderWorkout();
    return;
  }
  store.savedElapsed = store.elapsedSeconds;
  store.savedScore = score(store.selectedBell, store.elapsedSeconds);
  const unlocked = unlockedMovements();
  if (unlocked.length > 1) {
    store.showPostSession = true;
  } else {
    saveSession();
  }
  renderWorkout();
}

function saveSession() {
  store.sessions.unshift({
    id: crypto.randomUUID(),
    date: new Date().toISOString(),
    movement: store.selectedMovement,
    weightLbs: store.selectedBell,
    timeSeconds: store.savedElapsed,
  });
  saveSessions();
  store.elapsedSeconds = 0;
  store.showPostSession = false;
  renderAll();
}

function deleteSession(id) {
  store.sessions = store.sessions.filter((s) => s.id !== id);
  saveSessions();
  renderHistory();
  renderSettings();
  renderWorkout();
}

function toggleOwnedBell(weight) {
  const set = new Set(store.ownedBells);
  if (set.has(weight)) {
    if (set.size > 1) set.delete(weight);
  } else {
    set.add(weight);
  }
  store.ownedBells = [...set].sort((a, b) => a - b);
  saveBells();
  if (!store.ownedBells.includes(store.selectedBell)) {
    store.selectedBell = store.ownedBells[0] || 0;
  }
  renderSettings();
  renderWorkout();
}

function renderOnboarding() {
  const el = document.getElementById('onboarding');
  const selected = new Set(
    store.ownedBells.length ? store.ownedBells : []
  );

  el.innerHTML = `
    <div class="page-header">
      <p class="eyebrow">30 FOR TIME</p>
      <h1>CHOOSE YOUR<br />KETTLEBELLS</h1>
    </div>
    <p class="subtitle">Select the bells you own. You can update this anytime in settings.</p>
    <div class="bell-grid" id="onboardGrid">
      ${ALL_BELLS.map((w) => `
        <button type="button" class="bell-grid-btn${selected.has(w) ? ' selected' : ''}" data-weight="${w}">
          ${kettlebellHTML(w, !selected.has(w))}
          <span class="label">${w} LB</span>
        </button>`).join('')}
    </div>
    <button type="button" class="done-btn ${selected.size ? 'ready' : 'disabled'}" id="onboardDone" ${selected.size ? '' : 'disabled'}>
      ${selected.size ? 'DONE' : 'SELECT A BELL'}
    </button>`;

  const pending = new Set(selected);
  el.querySelector('#onboardGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-weight]');
    if (!btn) return;
    const w = Number(btn.dataset.weight);
    if (pending.has(w)) pending.delete(w);
    else pending.add(w);
    store.ownedBells = [...pending].sort((a, b) => a - b);
    renderOnboarding();
  });

  el.querySelector('#onboardDone')?.addEventListener('click', () => {
    if (!store.ownedBells.length) return;
    saveBells();
    store.selectedBell = store.ownedBells[0];
    el.classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    initTabs();
    initSettingsActions();
    renderAll();
  });
}

function renderWorkout() {
  if (!store.selectedBell && store.ownedBells.length) {
    store.selectedBell = store.ownedBells[0];
  }

  const live = score(store.selectedBell, store.elapsedSeconds);
  const displayScore = store.isRunning ? live : store.savedScore;
  const displaySeconds = store.isRunning ? store.elapsedSeconds : store.savedElapsed;
  const unlocked = unlockedMovements();
  const total = cumulativeScore();
  const next = nextUnlock();
  const scoreStr = displayScore > 0 && displayScore < 1000 ? String(displayScore) : '—';

  document.getElementById('workoutScreen').innerHTML = `
    <div class="page-header">
      <p class="eyebrow">30 FOR TIME</p>
      <h1>WORKOUT</h1>
    </div>

    ${next ? `
    <div class="progress-card">
      <p class="progress-label">NEXT UNLOCK · ${next.name}</p>
      <div class="progress-bar"><div class="progress-fill" style="width:${Math.min(100, (total / next.unlock) * 100)}%"></div></div>
      <p class="progress-meta">${total} / ${next.unlock} cumulative 30FT score</p>
    </div>` : `
    <div class="progress-card complete">
      <p class="progress-label">ALL MOVEMENTS UNLOCKED</p>
      <p class="progress-meta">30 reps for time — any move</p>
    </div>`}

    <p class="section-label">SELECT BELL</p>
    <div class="bell-row">
      ${store.ownedBells.map((w) => `
        <button type="button" class="bell-btn${store.selectedBell === w ? ' selected' : ''}" data-bell="${w}">
          ${kettlebellHTML(w, store.selectedBell !== w)}
          <span class="label">${w} LB</span>
        </button>`).join('')}
    </div>

    <p class="section-label">PREVIEW</p>
    <div class="preview-card">
      <div class="card-date">
        <span class="day">${formatDate(new Date())}</span>
        <span class="time">${formatTime(new Date())}</span>
      </div>
      <div class="card-main">
        ${kettlebellHTML(store.selectedBell, false)}
        <button type="button" class="movement-picker" id="toggleMovement">
          <span>${store.selectedMovement}</span>
          <span class="chev">${store.dropdownOpen ? '▲' : '▼'}</span>
        </button>
        <div class="score-block">
          <div class="score-label">30FT SCORE</div>
          <div class="score-value${displayScore > 0 ? '' : ' dim'}">${scoreStr}</div>
        </div>
      </div>
      ${store.dropdownOpen ? `
        <div class="movement-menu">
          ${MOVEMENTS.map((m) => {
            const isUnlocked = total >= m.unlock;
            const isSelected = store.selectedMovement === m.name;
            if (!isUnlocked) {
              return `
            <div class="movement-row locked">
              <span>${m.name}</span>
              <span class="unlock-hint">${m.unlock} score</span>
            </div>`;
            }
            return `
            <button type="button" class="${isSelected ? 'selected' : ''}" data-movement="${m.name}">
              ${m.name}
              ${isSelected ? '<span class="dot"></span>' : ''}
            </button>`;
          }).join('')}
        </div>` : ''}
      <div class="elapsed-row">
        <span class="elapsed-label">ELAPSED TIME</span>
        <span class="elapsed-value${displaySeconds > 0 ? '' : ' dim'}">${formatElapsed(displaySeconds)}</span>
      </div>
    </div>

    <button type="button" class="action-btn ${store.isRunning ? 'stop' : 'start'}" id="toggleTimer">
      ${store.isRunning ? 'STOP' : 'START'}
    </button>

    ${store.showPostSession && unlocked.length > 1 ? `
      <div class="post-panel">
        <p class="section-label">MOVEMENTS COMPLETED</p>
        <div class="count-row" id="movementCounts">
          ${unlocked.map((_, i) => {
            const n = i + 1;
            return `<button type="button" data-count="${n}" class="${n === 1 ? 'selected' : ''}">${n}</button>`;
          }).join('')}
        </div>
        <p class="section-label">DO ANOTHER ROUND?</p>
        <div class="round-row">
          <button type="button" class="yes" id="anotherYes">YES</button>
          <button type="button" class="no" id="anotherNo">NO</button>
        </div>
      </div>` : ''}
  `;

  document.getElementById('workoutScreen').querySelector('[data-bell]')?.closest('.bell-row')
    ?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-bell]');
      if (!btn || store.isRunning) return;
      store.selectedBell = Number(btn.dataset.bell);
      renderWorkout();
    });

  document.getElementById('toggleMovement')?.addEventListener('click', () => {
    if (store.isRunning) return;
    store.dropdownOpen = !store.dropdownOpen;
    renderWorkout();
  });

  document.getElementById('workoutScreen').querySelectorAll('[data-movement]').forEach((btn) => {
    btn.addEventListener('click', () => {
      store.selectedMovement = btn.dataset.movement;
      store.dropdownOpen = false;
      renderWorkout();
    });
  });

  document.getElementById('toggleTimer')?.addEventListener('click', () => {
    store.isRunning ? stopTimer() : startTimer();
  });

  document.getElementById('movementCounts')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-count]');
    if (!btn) return;
    saveSession();
  });

  document.getElementById('anotherYes')?.addEventListener('click', () => {
    store.showPostSession = false;
    startTimer();
  });

  document.getElementById('anotherNo')?.addEventListener('click', () => {
    store.showPostSession = false;
    renderWorkout();
  });
}

function renderHistory() {
  const list = document.getElementById('historyList');
  if (!store.sessions.length) {
    list.innerHTML = '<p class="history-empty">No sessions yet.<br />Complete a workout to see your history.</p>';
    return;
  }

  list.innerHTML = store.sessions.map((s, i) => {
    const d = new Date(s.date);
    const sc = sessionScore(s);
    return `
      <li class="history-card${i === 0 ? ' latest' : ''}">
        <div class="card-date">
          <span class="day">${formatDate(d)}</span>
          <span class="time">${formatTime(d)}</span>
        </div>
        <div class="card-main">
          ${kettlebellHTML(s.weightLbs, i !== 0)}
          <span style="font-size:15px;font-weight:700;letter-spacing:0.06em;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis">${s.movement}</span>
          <div class="score-block">
            <div class="score-label">30FT SCORE</div>
            <div class="score-value">${sc}</div>
          </div>
        </div>
        <div class="elapsed-row">
          <span class="elapsed-label">ELAPSED TIME</span>
          <span class="elapsed-value">${formatElapsed(s.timeSeconds)}</span>
        </div>
        <button type="button" style="margin-top:12px;font-size:12px;color:#ff6464;letter-spacing:0.1em" data-delete="${s.id}">DELETE</button>
      </li>`;
  }).join('');

  list.querySelectorAll('[data-delete]').forEach((btn) => {
    btn.addEventListener('click', () => deleteSession(btn.dataset.delete));
  });
}

function formPanelHTML(phase, panel) {
  return `
    <div class="form-panel">
      <div class="form-panel-header">
        <span class="form-phase">${phase}</span>
        <span class="form-position">${panel.label}</span>
      </div>
      <div class="form-panel-visual">
        <img src="${panel.image}" alt="${phase} — ${panel.label}" loading="lazy" />
      </div>
      <ul class="form-panel-cues">
        ${panel.cues.map((c) => `<li>${c}</li>`).join('')}
      </ul>
    </div>`;
}

function movementGuideHTML(movement, isUnlocked) {
  if (!movement.guide) return '';
  return `
    <div class="form-guide${isUnlocked ? '' : ' locked'}">
      <p class="form-guide-title">${movement.name}</p>
      <div class="form-guide-grid">
        ${formPanelHTML('START', movement.guide.start)}
        ${formPanelHTML('FINISH', movement.guide.finish)}
      </div>
    </div>`;
}

function renderGuide() {
  const total = cumulativeScore();
  document.getElementById('guideContent').innerHTML = `
    <div class="guide-block">
      <p class="section-label">WHAT IS 30FT</p>
      <p class="guide-text">Pick a bell. Do <strong>30 reps for time</strong>. One score tells you if you're getting stronger — heavier or faster, the number goes up.</p>
      <p class="guide-formula">Score = (weight × 300) ÷ seconds</p>
    </div>
    <div class="guide-block">
      <p class="section-label">THE PROGRESSION</p>
      <p class="guide-text">Build the rep first. Unlock the next move when your cumulative score shows you've put in the work.</p>
      ${MOVEMENTS.map((m) => {
        const isUnlocked = total >= m.unlock;
        return `
        <div class="guide-step${isUnlocked ? ' unlocked' : ''}">
          <div class="guide-step-head">
            <span class="guide-step-num">${m.step}</span>
            <span class="guide-step-name">${m.name}</span>
            ${m.unlock ? `<span class="guide-step-score">${isUnlocked ? 'UNLOCKED' : `${m.unlock} score`}</span>` : '<span class="guide-step-score">START</span>'}
          </div>
          <p class="guide-step-blurb">${m.blurb}</p>
        </div>`;
      }).join('')}
    </div>
    <div class="guide-block">
      <p class="section-label">WHY GOBLET SQUAT FIRST</p>
      <p class="guide-text">One bell, a lot of muscles — especially the <strong>posterior chain</strong>, where most people are weak. Legs, glutes, back, core. That's the point of kettlebells.</p>
    </div>
    <div class="guide-block">
      <p class="section-label">THE ADVANCE</p>
      <p class="guide-text"><strong>Squat clean &amp; press</strong> — squat down, clean the bell to your chest, stand, press overhead. Same bell. Slow and controlled. Then do it 30 times for time.</p>
    </div>
    <div class="guide-block">
      <p class="section-label">ONE RULE</p>
      <p class="guide-text">Change one thing per session — more weight, a new move, or chasing time. Not all three.</p>
    </div>
    <div class="guide-block">
      <p class="section-label">FORM GUIDES</p>
      <p class="guide-text">Each move has a start and finish position. Match these before you chase reps or time.</p>
      ${MOVEMENTS.map((m) => movementGuideHTML(m, total >= m.unlock)).join('')}
    </div>`;
}

function renderSettings() {
  document.getElementById('settingsGrid').innerHTML = ALL_BELLS.map((w) => `
    <button type="button" class="bell-grid-btn${store.ownedBells.includes(w) ? ' selected' : ''}" data-weight="${w}">
      ${kettlebellHTML(w, !store.ownedBells.includes(w))}
      <span class="label">${w} LB</span>
    </button>`).join('');

  document.getElementById('settingsGrid').onclick = (e) => {
    const btn = e.target.closest('[data-weight]');
    if (btn) toggleOwnedBell(Number(btn.dataset.weight));
  };

  document.getElementById('totalSessions').textContent = String(store.sessions.length);
  document.getElementById('cumulativeScore').textContent = String(cumulativeScore());
}

function showTab(tab) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.add('hidden'));
  document.getElementById(`${tab}Screen`).classList.remove('hidden');
  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === tab);
  });
  if (tab === 'history') renderHistory();
  if (tab === 'guide') renderGuide();
  if (tab === 'settings') renderSettings();
  if (tab === 'workout') renderWorkout();
}

function renderAll() {
  renderWorkout();
  renderHistory();
  renderGuide();
  renderSettings();
}

function initTabs() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => showTab(btn.dataset.tab));
  });
}

function initSettingsActions() {
  document.getElementById('clearSessions').addEventListener('click', () => {
    if (!store.sessions.length || !confirm('Clear all sessions?')) return;
    store.sessions = [];
    saveSessions();
    renderAll();
  });
}

function registerSW() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibility.hidden) releaseWakeLock();
  else if (store.isRunning) requestWakeLock();
});

load();

if (hasOnboarding()) {
  document.getElementById('onboarding').classList.add('hidden');
  if (!store.selectedBell) store.selectedBell = store.ownedBells[0];
  initTabs();
  initSettingsActions();
  renderAll();
  registerSW();
} else {
  document.getElementById('app').classList.add('hidden');
  renderOnboarding();
  registerSW();
}
