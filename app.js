const EQUIPMENT = {
  kettlebell: {
    label: 'KETTLEBELL',
    labelPlural: 'KETTLEBELLS',
    selectLabel: 'SELECT BELL',
    weights: [9, 13, 18, 26, 35, 44, 53, 62, 70],
    icon: 'images/kettlebell.svg',
    movements: [
      {
        name: 'GOBLET SQUAT',
        unlock: 0,
        step: 1,
        blurb: 'Foundation — posterior chain, brace, full body. Start here.',
      },
      {
        name: 'SQUAT CLEAN & PRESS',
        unlock: 300,
        step: 2,
        blurb: 'Squat, clean to chest, press overhead. The advance.',
      },
      {
        name: 'TWO HAND SWING',
        unlock: 600,
        step: 3,
        blurb: 'Hinge power when the chain is ready.',
      },
    ],
  },
  dumbbell: {
    label: 'DUMBBELL',
    labelPlural: 'DUMBBELLS',
    selectLabel: 'SELECT WEIGHT',
    weights: [5, 10, 15, 20, 25, 30, 35, 40, 45, 50],
    icon: 'images/dumbbell.svg',
    movements: [
      {
        name: 'GOBLET SQUAT',
        unlock: 0,
        step: 1,
        blurb: 'Hold one dumbbell at your chest. Legs, glutes, core — the foundation.',
      },
      {
        name: 'SQUAT & PRESS',
        unlock: 300,
        step: 2,
        blurb: 'Dumbbells at shoulders, squat, press overhead. Full-body compound work.',
      },
      {
        name: 'BENT OVER ROW',
        unlock: 600,
        step: 3,
        blurb: 'Hinge at the hips, pull to your ribs. Back and posterior chain.',
      },
    ],
  },
};

const MOVEMENT_ALIASES = {
  'TWO HAND OVERHEAD PRESS': 'SQUAT CLEAN & PRESS',
};

const store = {
  equipment: 'kettlebell',
  ownedWeights: { kettlebell: [], dumbbell: [] },
  selectedWeight: 0,
  selectedMovement: 'GOBLET SQUAT',
  sessions: [],
  isRunning: false,
  elapsedSeconds: 0,
  savedElapsed: 0,
  savedScore: 0,
  dropdownOpen: false,
  showPostSession: false,
  timerId: null,
  wakeLock: null,
};

function currentEquipment() {
  return EQUIPMENT[store.equipment];
}

function allWeights() {
  return currentEquipment().weights;
}

function ownedWeights() {
  return store.ownedWeights[store.equipment];
}

function movements() {
  return currentEquipment().movements;
}

function sessionEquipment(session) {
  return session.equipment || 'kettlebell';
}

function score(weight, seconds, movementCount = 1) {
  if (!seconds || seconds <= 0) return 0;
  return Math.floor((weight * 300 * movementCount) / seconds);
}

function cumulativeScore(equipment = store.equipment) {
  return store.sessions
    .filter((s) => sessionEquipment(s) === equipment)
    .reduce((sum, s) => sum + sessionScore(s), 0);
}

function normalizeMovement(name, equipment = store.equipment) {
  const normalized = MOVEMENT_ALIASES[name] || name;
  const names = EQUIPMENT[equipment].movements.map((m) => m.name);
  if (names.includes(normalized)) return normalized;
  if (equipment === 'dumbbell' && normalized === 'SQUAT CLEAN & PRESS') return 'SQUAT & PRESS';
  if (equipment === 'dumbbell' && normalized === 'TWO HAND SWING') return 'BENT OVER ROW';
  return normalized;
}

function nextUnlock() {
  const total = cumulativeScore();
  return movements().find((m) => m.unlock > total) || null;
}

function ensureValidMovement() {
  store.selectedMovement = normalizeMovement(store.selectedMovement);
  const unlocked = unlockedMovements();
  if (!unlocked.some((m) => m.name === store.selectedMovement)) {
    store.selectedMovement = unlocked[0]?.name || movements()[0].name;
  }
}

function sessionScore(session) {
  return score(session.weightLbs, session.timeSeconds);
}

function load() {
  try {
    const equipment = localStorage.getItem('30ft_equipment');
    if (equipment === 'kettlebell' || equipment === 'dumbbell') {
      store.equipment = equipment;
    }

    const legacyBells = localStorage.getItem('30ft_ownedBells');
    const kbOwned = localStorage.getItem('30ft_owned_kettlebell');
    const dbOwned = localStorage.getItem('30ft_owned_dumbbell');

    if (kbOwned) {
      store.ownedWeights.kettlebell = kbOwned.split(',').map(Number).filter(Boolean);
    } else if (legacyBells) {
      store.ownedWeights.kettlebell = legacyBells.split(',').map(Number).filter(Boolean);
    }

    if (dbOwned) {
      store.ownedWeights.dumbbell = dbOwned.split(',').map(Number).filter(Boolean);
    }

    const raw = localStorage.getItem('30ft_sessions');
    if (raw) {
      store.sessions = JSON.parse(raw).map((s) => ({
        ...s,
        equipment: sessionEquipment(s),
        movement: normalizeMovement(s.movement, sessionEquipment(s)),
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

function saveOwnedWeights() {
  localStorage.setItem('30ft_owned_kettlebell', store.ownedWeights.kettlebell.join(','));
  localStorage.setItem('30ft_owned_dumbbell', store.ownedWeights.dumbbell.join(','));
  localStorage.setItem('30ft_onboarding', '1');
}

function saveEquipment() {
  localStorage.setItem('30ft_equipment', store.equipment);
}

function hasOnboarding() {
  const hasAnyWeights = store.ownedWeights.kettlebell.length > 0
    || store.ownedWeights.dumbbell.length > 0;
  return localStorage.getItem('30ft_onboarding') === '1' && hasAnyWeights;
}

function unlockedMovements() {
  const total = cumulativeScore();
  return movements().filter((m) => total >= m.unlock);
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

function weightIconHTML(weight, dim, equipment = store.equipment) {
  const icon = EQUIPMENT[equipment].icon;
  return `
    <div class="kb-icon${dim ? ' dim' : ''}">
      <img src="${icon}" alt="" aria-hidden="true" />
      <div class="kb-weight">
        <span class="num">${weight}</span>
        <span class="unit">LB</span>
      </div>
    </div>`;
}

function equipmentToggleHTML(active = store.equipment) {
  return `
    <button type="button" class="equip-btn${active === 'kettlebell' ? ' selected' : ''}" data-equipment="kettlebell">
      KETTLEBELL
    </button>
    <button type="button" class="equip-btn${active === 'dumbbell' ? ' selected' : ''}" data-equipment="dumbbell">
      DUMBBELL
    </button>`;
}

function bindEquipmentToggle(container, onChange) {
  container.querySelectorAll('[data-equipment]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const type = btn.dataset.equipment;
      if (type !== store.equipment) onChange(type);
    });
  });
}

function setEquipment(type) {
  if (store.isRunning || type === store.equipment) return;
  store.equipment = type;
  saveEquipment();
  store.dropdownOpen = false;
  const owned = ownedWeights();
  store.selectedWeight = owned.includes(store.selectedWeight) ? store.selectedWeight : (owned[0] || 0);
  ensureValidMovement();
  renderAll();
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
  store.savedScore = score(store.selectedWeight, store.elapsedSeconds);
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
    equipment: store.equipment,
    movement: store.selectedMovement,
    weightLbs: store.selectedWeight,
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

function toggleOwnedWeight(weight) {
  const set = new Set(ownedWeights());
  if (set.has(weight)) {
    if (set.size > 1) set.delete(weight);
  } else {
    set.add(weight);
  }
  store.ownedWeights[store.equipment] = [...set].sort((a, b) => a - b);
  saveOwnedWeights();
  if (!ownedWeights().includes(store.selectedWeight)) {
    store.selectedWeight = ownedWeights()[0] || 0;
  }
  renderSettings();
  renderWorkout();
}

function renderOnboarding() {
  const el = document.getElementById('onboarding');
  const eq = currentEquipment();
  const selected = new Set(ownedWeights().length ? ownedWeights() : []);

  el.innerHTML = `
    <div class="page-header">
      <p class="eyebrow">30 FOR TIME</p>
      <h1>CHOOSE YOUR<br />EQUIPMENT</h1>
    </div>
    <p class="subtitle">Kettlebell or dumbbell — same score, same progression. Pick what you train with.</p>
    <div class="equipment-toggle onboarding-toggle" id="onboardEquipment">
      ${equipmentToggleHTML()}
    </div>
    <p class="section-label">MY ${eq.labelPlural}</p>
    <div class="bell-grid" id="onboardGrid">
      ${allWeights().map((w) => `
        <button type="button" class="bell-grid-btn${selected.has(w) ? ' selected' : ''}" data-weight="${w}">
          ${weightIconHTML(w, !selected.has(w))}
          <span class="label">${w} LB</span>
        </button>`).join('')}
    </div>
    <button type="button" class="done-btn ${selected.size ? 'ready' : 'disabled'}" id="onboardDone" ${selected.size ? '' : 'disabled'}>
      ${selected.size ? 'DONE' : `SELECT A ${eq.label}`}
    </button>`;

  bindEquipmentToggle(el.querySelector('#onboardEquipment'), (type) => {
    store.equipment = type;
    saveEquipment();
    ensureValidMovement();
    renderOnboarding();
  });

  const pending = new Set(selected);
  el.querySelector('#onboardGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-weight]');
    if (!btn) return;
    const w = Number(btn.dataset.weight);
    if (pending.has(w)) pending.delete(w);
    else pending.add(w);
    store.ownedWeights[store.equipment] = [...pending].sort((a, b) => a - b);
    renderOnboarding();
  });

  el.querySelector('#onboardDone')?.addEventListener('click', () => {
    if (!ownedWeights().length) return;
    saveOwnedWeights();
    store.selectedWeight = ownedWeights()[0];
    el.classList.add('hidden');
    document.getElementById('app').classList.remove('hidden');
    initTabs();
    initSettingsActions();
    renderAll();
  });
}

function renderWorkout() {
  const eq = currentEquipment();
  const owned = ownedWeights();

  if (!store.selectedWeight && owned.length) {
    store.selectedWeight = owned[0];
  }

  const live = score(store.selectedWeight, store.elapsedSeconds);
  const displayScore = store.isRunning ? live : store.savedScore;
  const displaySeconds = store.isRunning ? store.elapsedSeconds : store.savedElapsed;
  const unlocked = unlockedMovements();
  const total = cumulativeScore();
  const next = nextUnlock();
  const scoreStr = displayScore > 0 && displayScore < 1000 ? String(displayScore) : '—';
  const moveList = movements();

  document.getElementById('workoutScreen').innerHTML = `
    <div class="page-header">
      <p class="eyebrow">30 FOR TIME · ${eq.label}</p>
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

    <p class="section-label">${eq.selectLabel}</p>
    ${owned.length ? `
    <div class="bell-row">
      ${owned.map((w) => `
        <button type="button" class="bell-btn${store.selectedWeight === w ? ' selected' : ''}" data-bell="${w}">
          ${weightIconHTML(w, store.selectedWeight !== w)}
          <span class="label">${w} LB</span>
        </button>`).join('')}
    </div>` : `
    <p class="workout-empty">No ${eq.labelPlural.toLowerCase()} selected. Add them in Settings.</p>`}

    <p class="section-label">PREVIEW</p>
    <div class="preview-card">
      <div class="card-date">
        <span class="day">${formatDate(new Date())}</span>
        <span class="time">${formatTime(new Date())}</span>
      </div>
      <div class="card-main">
        ${store.selectedWeight ? weightIconHTML(store.selectedWeight, false) : `<div class="kb-icon dim"><img src="${eq.icon}" alt="" aria-hidden="true" /></div>`}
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
          ${moveList.map((m) => {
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

    <button type="button" class="action-btn ${store.isRunning ? 'stop' : 'start'}" id="toggleTimer" ${!store.selectedWeight ? 'disabled' : ''}>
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
      store.selectedWeight = Number(btn.dataset.bell);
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
    if (!store.selectedWeight) return;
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
    const eq = EQUIPMENT[sessionEquipment(s)];
    return `
      <li class="history-card${i === 0 ? ' latest' : ''}">
        <div class="card-date">
          <span class="day">${formatDate(d)}</span>
          <span class="time">${formatTime(d)}</span>
          <span class="equip-tag">${eq.label}</span>
        </div>
        <div class="card-main">
          ${weightIconHTML(s.weightLbs, i !== 0, sessionEquipment(s))}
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

function guideContent() {
  const total = cumulativeScore();
  const eq = currentEquipment();
  const moveList = movements();

  if (store.equipment === 'dumbbell') {
    return `
    <div class="guide-block">
      <p class="section-label">WHAT IS 30FT</p>
      <p class="guide-text">Pick a dumbbell. Do <strong>30 reps for time</strong>. One score tells you if you're getting stronger — heavier or faster, the number goes up.</p>
      <p class="guide-formula">Score = (weight × 300) ÷ seconds</p>
    </div>
    <div class="guide-block">
      <p class="section-label">THE PROGRESSION</p>
      <p class="guide-text">Build the rep first. Unlock the next move when your cumulative score shows you've put in the work.</p>
      ${moveList.map((m) => {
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
      <p class="guide-text">One dumbbell, full-body work — legs, glutes, core, and brace. Ideal for building a base, especially when you're getting back into resistance training.</p>
    </div>
    <div class="guide-block">
      <p class="section-label">THE ADVANCE</p>
      <p class="guide-text"><strong>Squat &amp; press</strong> — dumbbells at your shoulders, squat, stand, press overhead. Same weight. Controlled reps. Then do it 30 times for time.</p>
    </div>
    <div class="guide-block">
      <p class="section-label">ONE RULE</p>
      <p class="guide-text">Change one thing per session — more weight, a new move, or chasing time. Not all three.</p>
    </div>`;
  }

  return `
    <div class="guide-block">
      <p class="section-label">WHAT IS 30FT</p>
      <p class="guide-text">Pick a bell. Do <strong>30 reps for time</strong>. One score tells you if you're getting stronger — heavier or faster, the number goes up.</p>
      <p class="guide-formula">Score = (weight × 300) ÷ seconds</p>
    </div>
    <div class="guide-block">
      <p class="section-label">THE PROGRESSION</p>
      <p class="guide-text">Build the rep first. Unlock the next move when your cumulative score shows you've put in the work.</p>
      ${moveList.map((m) => {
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
    </div>`;
}

function renderGuide() {
  document.getElementById('guideContent').innerHTML = `
    <div class="guide-block">
      <p class="section-label">EQUIPMENT</p>
      <div class="equipment-toggle guide-toggle" id="guideEquipment">
        ${equipmentToggleHTML()}
      </div>
      <p class="guide-equip-note">Guide and unlock progress follow your selected equipment.</p>
    </div>
    ${guideContent()}`;
  bindEquipmentToggle(document.getElementById('guideEquipment'), setEquipment);
}

function renderSettings() {
  const eq = currentEquipment();

  document.getElementById('equipmentToggle').innerHTML = equipmentToggleHTML();
  bindEquipmentToggle(document.getElementById('equipmentToggle'), setEquipment);

  document.getElementById('weightsLabel').textContent = `MY ${eq.labelPlural}`;

  document.getElementById('settingsGrid').innerHTML = allWeights().map((w) => `
    <button type="button" class="bell-grid-btn${ownedWeights().includes(w) ? ' selected' : ''}" data-weight="${w}">
      ${weightIconHTML(w, !ownedWeights().includes(w))}
      <span class="label">${w} LB</span>
    </button>`).join('');

  document.getElementById('settingsGrid').onclick = (e) => {
    const btn = e.target.closest('[data-weight]');
    if (btn) toggleOwnedWeight(Number(btn.dataset.weight));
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
  const owned = ownedWeights();
  if (!store.selectedWeight && owned.length) store.selectedWeight = owned[0];
  initTabs();
  initSettingsActions();
  renderAll();
  registerSW();
} else {
  document.getElementById('app').classList.add('hidden');
  renderOnboarding();
  registerSW();
}
