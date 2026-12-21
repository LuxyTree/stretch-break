/* Stretch Break: reminders, routines, a guided player and a streak counter.
 * Plain JavaScript, no build step. Settings and history live in localStorage.
 */
(() => {
  'use strict';
  const { AREAS, STRETCHES, SETUPS, WALK, WALK_ROUTINES, byId, duration } = window.Library;
  const $ = (id) => document.getElementById(id);
  const MIN = 60000;

  // ---------- Saved settings and state ----------
  const DEFAULTS = {
    setup: 'pc', areas: Object.keys(AREAS), length: 'standard',
    interval: 45, goal: 3,
    postureOn: false, postureEvery: 20, eyesOn: false, eyesEvery: 20,
    hoursOn: false, hoursFrom: '09:00', hoursTo: '23:00',
    sound: true, voice: false,
    // Walking
    stepGoal: 5000, walkMph: 2.5, walkLen: 20, stepIn: 26,
    walkMode: 'spread', walkEvery: 120, walkBy: '21:00',
    warmup: true, cooldown: true, walkCounts: true, midCue: true,
  };
  const STATE0 = { next: {}, pausedUntil: 0, rotation: {}, routine: [], history: {}, best: 0, total: 0, steps: {}, stepBest: 0, alt: false };
  const settings = { ...DEFAULTS, ...load('stretchbreak.settings') };
  const state = { ...STATE0, ...load('stretchbreak.state') };

  function load(key) { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } }
  function saveSettings() { try { localStorage.setItem('stretchbreak.settings', JSON.stringify(settings)); } catch { /* ignore */ } }
  function saveState() { try { localStorage.setItem('stretchbreak.state', JSON.stringify(state)); } catch { /* ignore */ } }

  const LENGTHS = { quick: 3, standard: 5, long: 8 };
  const ZOOM = { upper: '35 22 130 125', hands: '50 38 100 80', head: '72 35 56 50' };

  // ---------- Small helpers ----------
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const clock = (ms) => new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  function fmt(ms) {
    const s = Math.max(0, Math.ceil(ms / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
  }
  const num = (n) => Math.round(n).toLocaleString();
  function secs(n) { return n >= 60 ? `${Math.round(n / 6) / 10} min` : `${n} s`; }
  function figureSVG(s, which = 'pose', extraClass = '') {
    const def = s.type === 'hold' ? s[which] : s.frames[which === 'rest' ? 0 : Math.min(1, s.frames.length - 1)];
    const p = Figure.resolve(def);
    return `<svg class="z-${s.zoom || 'full'} ${extraClass}" viewBox="${ZOOM[s.zoom] || '0 0 200 200'}" aria-hidden="true">${Figure.render(p)}</svg>`;
  }
  let toastTimer;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 2600);
  }

  // ---------- Sound and voice ----------
  let audio;
  function ac() {
    if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch { return null; } }
    if (audio.state === 'suspended') audio.resume();
    return audio;
  }
  document.addEventListener('pointerdown', () => ac(), { once: true });
  function tone(freq, start, len, vol = 0.12) {
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = 'sine'; o.frequency.value = freq;
    const t = a.currentTime + start;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + len + 0.05);
  }
  const chime = () => { if (settings.sound) { tone(659, 0, 0.9); tone(880, 0.18, 1.1); } };
  const tick = () => { if (settings.sound) tone(1046, 0, 0.12, 0.06); };
  const go = () => { if (settings.sound) tone(784, 0, 0.35, 0.1); };
  function say(text) {
    if (!settings.voice || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text); u.rate = 1; u.pitch = 1; speechSynthesis.speak(u);
  }

  // ---------- Routine ----------
  function pool() {
    const order = SETUPS[settings.setup].order;
    const list = order.filter((id) => settings.areas.includes(byId[id].area));
    return list.length ? list : order;
  }
  function buildRoutine() {
    const list = pool();
    const n = Math.min(LENGTHS[settings.length], list.length);
    const start = (state.rotation[settings.setup] || 0) % list.length;
    state.routine = Array.from({ length: n }, (_, i) => list[(start + i) % list.length]);
    saveState();
  }
  function advanceRotation(by) {
    state.rotation[settings.setup] = ((state.rotation[settings.setup] || 0) + by) % 10000;
  }
  function routineSeconds(ids) { return ids.reduce((t, id) => t + duration(byId[id]) + 4, 0); }
  function currentRoutine() {
    if (!state.routine.length || state.routine.some((id) => !byId[id])) buildRoutine();
    return state.routine;
  }

  // ---------- Streak ----------
  function stats() {
    const goal = settings.goal;
    const today = state.history[dayKey()] || 0;
    let streak = 0;
    const d = new Date();
    if (today < goal) d.setDate(d.getDate() - 1); // today still counts as "in progress"
    while ((state.history[dayKey(d)] || 0) >= goal) { streak++; d.setDate(d.getDate() - 1); }
    if (today >= goal && streak > state.best) { state.best = streak; saveState(); }
    return { goal, today, streak, best: Math.max(state.best, streak) };
  }
  function recordBreak() {
    const k = dayKey();
    state.history[k] = (state.history[k] || 0) + 1;
    state.total++;
    // Keep about a year of history.
    const keys = Object.keys(state.history).sort();
    while (keys.length > 400) delete state.history[keys.shift()];
    saveState();
  }

  // ---------- Steps and walking plan ----------
  const stepDay = (k = dayKey()) => state.steps[k] || { s: 0, n: 0, m: 0 };
  function addSteps(n, walkMinutes = 0) {
    const k = dayKey(), d = { ...stepDay(k) };
    d.s = Math.max(0, Math.round(d.s + n));
    if (walkMinutes) { d.n++; d.m += walkMinutes; }
    state.steps[k] = d;
    const keys = Object.keys(state.steps).sort();
    while (keys.length > 400) delete state.steps[keys.shift()];
    saveState();
  }
  function setSteps(n) { const k = dayKey(); state.steps[k] = { ...stepDay(k), s: Math.max(0, Math.round(n)) }; saveState(); }
  const walkPlan = (done = stepDay().s) =>
    Walk.plan({ goal: settings.stepGoal, done, mph: settings.walkMph, stepIn: settings.stepIn, len: settings.walkLen });
  // Length of the next session: the usual length, or shorter when that's all it takes to hit the goal.
  function nextSessionMin(p = walkPlan()) {
    if (p.reached) return settings.walkLen;
    return Math.min(settings.walkLen, Math.max(5, Math.ceil(p.minutesLeft)));
  }
  function stepStats() {
    const goal = settings.stepGoal, today = stepDay().s;
    let streak = 0;
    const d = new Date();
    if (today < goal) d.setDate(d.getDate() - 1);
    while (stepDay(dayKey(d)).s >= goal) { streak++; d.setDate(d.getDate() - 1); }
    if (today >= goal && streak > state.stepBest) { state.stepBest = streak; saveState(); }
    return { goal, today, streak, best: Math.max(state.stepBest, streak) };
  }
  // Today (or the day of `ms`) at a "HH:MM" time.
  function at(time, ms = Date.now()) {
    const d = new Date(ms), m = minutesOf(time);
    d.setHours(Math.floor(m / 60), m % 60, 0, 0);
    return d.getTime();
  }
  const dayStart = () => (settings.hoursOn ? settings.hoursFrom : '09:00');
  // "Spread" mode: space the walking that's left evenly between `from` and the finish-by time,
  // so the last session ends right around then. Recalculated after every walk.
  function spreadNext(from, done) {
    const p = walkPlan(done);
    if (p.reached) return 0;
    const end = at(settings.walkBy, from);
    const busy = p.minutesLeft * MIN;
    if (end - from < 10 * MIN) return 0; // past the finish time
    if (end - from - busy < 0) return from + 10 * MIN; // running behind: walk soon
    return from + Math.max(10 * MIN, (end - from - busy) / p.sessions);
  }
  function walkNextAt(from) {
    if (settings.walkMode === 'every') {
      let t = from + settings.walkEvery * MIN;
      if (!inHours(t)) t = nextWindowStart(t) + 30 * MIN;
      return t;
    }
    const t = spreadNext(from, stepDay().s);
    if (t) return t;
    // Done for today (or out of time): first walk tomorrow, planned from a fresh count.
    const d = new Date(from); d.setDate(d.getDate() + 1);
    const start = at(dayStart(), d.getTime());
    return spreadNext(start, 0) || start + 60 * MIN;
  }

  // ---------- Rendering: home ----------
  function renderSetups() {
    $('setups').innerHTML = Object.entries(SETUPS).map(([k, s]) =>
      `<button class="setup${k === settings.setup ? ' active' : ''}" data-setup="${k}"><strong>${s.name}</strong><span>${s.blurb}</span></button>`).join('');
    $('areas').innerHTML = Object.entries(AREAS).filter(([k]) => Object.values(SETUPS).some((v) => v.order.some((id) => byId[id].area === k))).map(([k, name]) =>
      `<button class="chip${settings.areas.includes(k) ? ' on' : ''}" data-area="${k}">${name}</button>`).join('');
    document.querySelectorAll('#lengths button').forEach((b) => b.classList.toggle('on', b.dataset.len === settings.length));
  }
  function renderRoutine() {
    const ids = currentRoutine();
    $('routinePreview').innerHTML = ids.map((id) => {
      const s = byId[id];
      return `<div class="mini" data-try="${id}" title="Try ${s.name}">${figureSVG(s)}${s.name}<small>${secs(duration(s))}${s.sides ? ', both sides' : ''}</small></div>`;
    }).join('');
    $('routineTime').textContent = `· about ${Math.max(1, Math.round(routineSeconds(ids) / 60))} min`;
  }
  function renderStreak() {
    const s = stats();
    $('streakDays').textContent = s.streak;
    document.querySelector('.flame').classList.toggle('lit', s.streak > 0 || s.today >= s.goal);
    $('todayLine').textContent = s.today >= s.goal
      ? `Goal reached: ${s.today} break${s.today === 1 ? '' : 's'} today`
      : `${s.today} of ${s.goal} breaks today`;
    $('goalFill').style.width = `${Math.min(100, (s.today / s.goal) * 100)}%`;
    $('bestLine').textContent = `Best streak: ${s.best} day${s.best === 1 ? '' : 's'} · ${state.total} breaks in total`;
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const c = state.history[dayKey(d)] || 0;
      const pct = Math.min(100, (c / s.goal) * 100);
      days.push(`<div class="day${c >= s.goal ? ' met' : ''}${i === 0 ? ' today' : ''}" title="${c} break${c === 1 ? '' : 's'}"><i><b style="height:${pct}%"></b></i>${d.toLocaleDateString([], { weekday: 'narrow' })}</div>`);
    }
    $('week').innerHTML = days.join('');
  }

  // ---------- Rendering: library ----------
  let libArea = 'all';
  function renderLibrary() {
    $('libFilter').innerHTML = [['all', 'All'], ...Object.entries(AREAS)].map(([k, n]) =>
      `<button class="chip${k === libArea ? ' on' : ''}" data-lib="${k}">${n}</button>`).join('');
    const list = STRETCHES.filter((s) => libArea === 'all' || s.area === libArea);
    $('lib').innerHTML = list.map((s) => {
      const goodFor = [...Object.entries(SETUPS).filter(([, v]) => v.order.includes(s.id)).map(([, v]) => v.name),
        ...(WALK_ROUTINES.warmup.includes(s.id) ? ['walk warm-up'] : []),
        ...(WALK_ROUTINES.cooldown.long.includes(s.id) ? ['walk cool-down'] : [])].join(', ');
      return `<div class="item">${figureSVG(s)}<h3>${s.name}</h3>
        <div class="meta">${AREAS[s.area]} · ${secs(s.seconds)}${s.sides ? ' each side' : ''}</div>
        <p>${s.cues[0]}${goodFor ? `<br><br>Good for: ${goodFor}` : ''}</p>
        <button class="btn" data-try="${s.id}">Try it</button></div>`;
    }).join('');
  }

  // ---------- Reminder engine ----------
  const KINDS = {
    stretch: () => settings.interval,
    posture: () => (settings.postureOn ? settings.postureEvery : 0),
    eyes: () => (settings.eyesOn ? settings.eyesEvery : 0),
    // Spread mode isn't a fixed interval; 1440 just marks it as on.
    walk: () => (['spread', 'every'].includes(settings.walkMode) && !walkPlan().reached
      ? (settings.walkMode === 'every' ? settings.walkEvery : 1440) : 0),
  };
  function minutesOf(t) { const [h, m] = t.split(':').map(Number); return h * 60 + m; }
  function inHours(ms) {
    if (!settings.hoursOn) return true;
    const d = new Date(ms), now = d.getHours() * 60 + d.getMinutes();
    const a = minutesOf(settings.hoursFrom), b = minutesOf(settings.hoursTo);
    return a <= b ? now >= a && now < b : now >= a || now < b;
  }
  function nextWindowStart(ms) {
    const d = new Date(ms);
    const a = minutesOf(settings.hoursFrom);
    d.setHours(Math.floor(a / 60), a % 60, 0, 0);
    if (d.getTime() <= ms) d.setDate(d.getDate() + 1);
    return d.getTime();
  }
  function schedule(kind, fromMs = Date.now()) {
    const every = KINDS[kind]();
    if (!every) { delete state.next[kind]; saveState(); return; }
    if (kind === 'walk') { state.next.walk = walkNextAt(fromMs); saveState(); return; }
    let t = fromMs + every * MIN;
    if (!inHours(t)) t = nextWindowStart(t) + every * MIN;
    state.next[kind] = t; saveState();
  }
  function resetAll() { for (const k of Object.keys(KINDS)) schedule(k); }
  const paused = () => state.pausedUntil > Date.now();

  let pending = null; // which popup is open
  function check() {
    const now = Date.now();
    if (state.pausedUntil && !paused()) { state.pausedUntil = 0; resetAll(); toast('Reminders are back on'); }
    for (const k of Object.keys(KINDS)) {
      if (KINDS[k]() && !state.next[k]) schedule(k);
      if (!KINDS[k]() && state.next[k]) { delete state.next[k]; saveState(); }
    }
    if (paused() || pending || playerOpen() || walkerOpen()) return;
    const due = ['walk', 'stretch', 'eyes', 'posture'].find((k) => state.next[k] && now >= state.next[k]);
    if (!due) return;
    if (!inHours(now)) { schedule(due); return; }
    if (due !== 'walk') schedule(due); // the next one is already lined up, even if this one gets ignored
    // A stretch break or walk covers the smaller reminders, so push them back.
    if (due === 'stretch' || due === 'walk') { if (state.next.eyes) schedule('eyes'); if (state.next.posture) schedule('posture'); }
    // "Alternate" mode: every other stretch reminder becomes a walk until the step goal is hit.
    if (due === 'stretch' && settings.walkMode === 'alternate' && !walkPlan().reached) {
      state.alt = !state.alt; saveState();
      if (state.alt) { fire('walk'); return; }
    }
    if (due === 'walk') state.next.walk = now + 365 * 24 * 60 * MIN; // rescheduled when the walk ends or is skipped
    fire(due);
  }

  function fire(kind) {
    pending = kind;
    chime();
    flashTitle(true);
    const ids = currentRoutine();
    let title, body;
    if (kind === 'stretch') {
      const first = byId[ids[0]];
      title = 'Time to stretch';
      body = `${Math.max(1, Math.round(routineSeconds(ids) / 60))} min ${SETUPS[settings.setup].name} break: ${first.name}${ids.length > 1 ? ` + ${ids.length - 1} more` : ''}.`;
      showNudge(first, title, body, [
        ['Start', 'primary', () => { closeNudge(); startPlayer(ids, true); }],
        ['Snooze 5 min', '', () => snooze(5)],
        ['Snooze 10 min', '', () => snooze(10)],
        ['Skip', 'ghost', () => { closeNudge(); toast('Skipped. Next one at ' + clock(state.next.stretch)); }],
      ]);
    } else if (kind === 'walk') {
      const p = walkPlan(), len = nextSessionMin(p);
      title = 'Walk break';
      body = `${len} min at ${settings.walkMph} mph, about ${num(Walk.stepsPerMin(settings.walkMph, settings.stepIn) * len)} steps. ` +
        `${num(p.left)} steps to go${p.sessions > 1 ? ` (${p.sessions} sessions)` : ''}.` +
        (settings.warmup ? ' Starts with a 1-minute warm-up.' : '');
      showNudge(WALK, title, body, [
        ['Start walk', 'primary', () => { closeNudge(); startWalk(); }],
        ['Snooze 10 min', '', () => snooze(10, 'walk')],
        ['Skip', 'ghost', () => { closeNudge(); skipWalk(); }],
      ]);
    } else if (kind === 'posture') {
      title = 'Posture check';
      body = 'Hips back in the chair, feet flat, shoulders down, chin tucked a little, screen at eye level.';
      showNudge(byId['posture-reset'], title, body, [['Done', 'primary', closeNudge]], 25);
    } else {
      title = 'Eye break';
      body = 'Look at something at least 20 feet (6 m) away for 20 seconds.';
      showNudge(byId['eye-20'], title, body, [
        ['Start 20s', 'primary', startEyeTimer],
        ['Skip', 'ghost', closeNudge],
      ]);
    }
    notify(kind, title, body);
  }
  function snooze(min, kind = 'stretch') {
    closeNudge();
    // In alternate mode the walk sits in the stretch slot, so snooze that and make the next one a walk again.
    if (kind === 'walk' && settings.walkMode === 'alternate') { kind = 'stretch'; state.alt = false; }
    state.next[kind] = Date.now() + min * MIN; saveState();
    toast(`Snoozed until ${clock(state.next[kind])}`);
    renderTimers();
  }
  function skipWalk() {
    if (state.next.walk) schedule('walk');
    toast(state.next.walk ? `Skipped. Next walk around ${clock(state.next.walk)}` : 'Skipped');
    renderAll();
  }

  // ---------- Popup ----------
  let nudgeTimer;
  function showNudge(s, title, body, buttons, autoClose = 0, countdown = false) {
    $('nudgeFig').innerHTML = figureSVG(s);
    $('nudgeTitle').textContent = title;
    $('nudgeText').textContent = body;
    const box = $('nudgeBtns'); box.innerHTML = '';
    for (const [label, cls, fn] of buttons) {
      const b = document.createElement('button');
      b.className = `btn ${cls}`; b.textContent = label; b.onclick = fn; box.appendChild(b);
    }
    $('nudge').classList.remove('hidden');
    box.firstChild.focus();
    clearInterval(nudgeTimer);
    if (autoClose) runNudgeTimer(autoClose, countdown);
  }
  // Eye break waits for the user to press Start, then counts down 20 seconds.
  function startEyeTimer() {
    $('nudgeText').textContent = 'Keep looking far away. The popup closes by itself.';
    const box = $('nudgeBtns'); box.innerHTML = '';
    const b = document.createElement('button');
    b.className = 'btn primary'; b.textContent = 'Done'; b.onclick = closeNudge;
    box.appendChild(b); b.focus();
    clearInterval(nudgeTimer);
    flashTitle(false);
    runNudgeTimer(20, true);
  }
  function runNudgeTimer(seconds, countdown) {
    const end = Date.now() + seconds * 1000;
    const first = $('nudgeBtns').firstChild, label = first.textContent;
    if (countdown) first.textContent = `${label} (${seconds})`;
    nudgeTimer = setInterval(() => {
      const left = Math.ceil((end - Date.now()) / 1000);
      if (countdown) first.textContent = left > 0 ? `${label} (${left})` : label;
      if (left <= 0) { clearInterval(nudgeTimer); if (countdown) go(); closeNudge(); }
    }, 250);
  }
  function closeNudge() {
    clearInterval(nudgeTimer);
    $('nudge').classList.add('hidden');
    if (pending) clearNotification(pending);
    pending = null;
    flashTitle(false);
  }

  let titleTimer;
  function flashTitle(on) {
    clearInterval(titleTimer);
    document.title = 'Stretch Break';
    if (!on) return;
    let alt = false;
    titleTimer = setInterval(() => { alt = !alt; document.title = alt ? '⏰ Time to stretch!' : 'Stretch Break'; }, 1000);
  }

  // ---------- Desktop notifications ----------
  const canNotify = () => 'Notification' in window;
  async function notify(kind, title, body) {
    if (!canNotify() || Notification.permission !== 'granted') return;
    if (document.visibilityState === 'visible' && document.hasFocus()) return; // the popup is enough
    const opts = {
      body, tag: `sb-${kind}`, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', renotify: true,
      requireInteraction: kind === 'stretch' || kind === 'walk', data: { kind },
      actions: kind === 'stretch' || kind === 'walk' ? [{ action: 'start', title: 'Start' }, { action: 'snooze', title: 'Snooze 10 min' }] : [],
    };
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      if (reg) { await reg.showNotification(title, opts); return; }
    } catch { /* fall back below */ }
    try {
      const n = new Notification(title, { body, tag: opts.tag, icon: opts.icon });
      n.onclick = () => { window.focus(); n.close(); handleAction(kind, 'open'); };
    } catch { /* ignore */ }
  }
  async function clearNotification(kind) {
    try {
      const reg = await navigator.serviceWorker?.getRegistration();
      const list = reg ? await reg.getNotifications({ tag: `sb-${kind}` }) : [];
      list.forEach((n) => n.close());
    } catch { /* ignore */ }
  }
  function handleAction(kind, action) {
    window.focus();
    if (kind === 'stretch' && action === 'start') { closeNudge(); startPlayer(currentRoutine(), true); }
    else if (kind === 'stretch' && action === 'snooze') snooze(10);
    else if (kind === 'walk' && action === 'start') { closeNudge(); startWalk(); }
    else if (kind === 'walk' && action === 'snooze') snooze(10, 'walk');
  }
  navigator.serviceWorker?.addEventListener('message', (e) => {
    if (e.data && e.data.type === 'notification') handleAction(e.data.kind, e.data.action);
  });
  function renderNotifButton() {
    const b = $('notifBtn');
    if (!canNotify()) { b.textContent = 'Notifications not supported here'; b.disabled = true; return; }
    const p = Notification.permission;
    b.textContent = p === 'granted' ? 'Desktop notifications are on ✓' : p === 'denied' ? 'Notifications blocked in browser settings' : 'Turn on desktop notifications';
    b.disabled = p !== 'default';
  }

  // ---------- Timers on the home screen ----------
  function renderTimers() {
    const now = Date.now();
    if (paused()) {
      $('countdown').textContent = 'Paused';
      $('nextSub').textContent = `Reminders resume at ${clock(state.pausedUntil)}`;
    } else if (state.next.stretch) {
      $('countdown').textContent = fmt(state.next.stretch - now);
      const outside = settings.hoursOn && !inHours(now) ? ' · outside your reminder hours' : '';
      $('nextSub').textContent = `at ${clock(state.next.stretch)} · every ${settings.interval} min${outside}`;
    }
    $('resume').classList.toggle('hidden', !paused());
    document.querySelectorAll('[data-pause]').forEach((b) => b.classList.toggle('hidden', paused()));
    const bits = [];
    if (!paused() && state.next.posture) bits.push(`Posture check in <b>${fmt(state.next.posture - now)}</b>`);
    if (!paused() && state.next.eyes) bits.push(`Eye break in <b>${fmt(state.next.eyes - now)}</b>`);
    const walkSoon = !paused() && state.next.walk && state.next.walk - now < 24 * 60 * MIN;
    if (walkSoon) bits.push(`Walk in <b>${fmt(state.next.walk - now)}</b>`);
    $('otherTimers').innerHTML = bits.map((b) => `<span>${b}</span>`).join('');
    let w = '';
    if (paused()) w = 'Reminders are paused';
    else if (walkSoon) w = `Next walk at <b>${clock(state.next.walk)}</b> · in ${fmt(state.next.walk - now)}`;
    else if (settings.walkMode === 'alternate' && !walkPlan().reached) w = `Your ${state.alt ? 'next stretch reminder is a stretch, the one after is a walk' : 'next stretch reminder will be a walk'}`;
    $('wNext').innerHTML = w ? `<span>${w}</span>` : '';
  }

  // ---------- Guided player ----------
  const P = { steps: [], i: 0, phase: 'ready', left: 0, total: 0, last: 0, paused: false, counts: false, raf: 0, phaseStart: 0 };
  const playerOpen = () => !$('player').classList.contains('hidden');
  const C = 2 * Math.PI * 52;

  // opts.kind: 'warmup' (goes straight into the walk) or 'cooldown' (after a walk). opts.label names the steps.
  function startPlayer(ids, counts, opts = {}) {
    P.opts = opts;
    $('pClose').textContent = opts.kind === 'warmup' ? 'Skip warm-up' : 'End';
    P.steps = [];
    for (const id of ids) {
      const s = byId[id];
      if (s.sides) { P.steps.push({ s, side: 1 }); P.steps.push({ s, side: 2 }); } else P.steps.push({ s, side: 0 });
    }
    P.counts = counts; P.ids = ids;
    $('pDone').classList.add('hidden');
    $('player').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    flashTitle(false);
    setPaused(false);
    goStep(0);
    cancelAnimationFrame(P.raf);
    P.last = performance.now();
    P.raf = requestAnimationFrame(loop);
  }
  function goStep(i) {
    P.i = Math.max(0, Math.min(i, P.steps.length - 1));
    const st = P.steps[P.i], s = st.s;
    P.phase = 'ready';
    P.total = P.left = st.side === 2 ? 3 : P.i === 0 ? 5 : 4;
    P.phaseStart = 0;
    P.lastWhole = Math.ceil(P.left);
    const n = P.ids.length, idx = P.ids.indexOf(s.id) + 1;
    const label = (P.opts && P.opts.label) || 'Stretch';
    $('pStep').textContent = n > 1 ? `${label} ${idx} of ${n}` : `Single ${label.toLowerCase()}`;
    $('pName').textContent = s.name;
    $('pCues').innerHTML = s.cues.map((c) => `<li>${c}</li>`).join('');
    const side = $('pSide');
    side.classList.toggle('hidden', !st.side);
    side.textContent = st.side === 1 ? 'Side 1 of 2' : 'Now the other side';
    const fig = $('pFig');
    fig.setAttribute('viewBox', ZOOM[s.zoom] || '0 0 200 200');
    fig.setAttribute('class', `z-${s.zoom || 'full'}`);
    const nxt = P.steps.slice(P.i + 1).find((x) => x.s !== s);
    $('pUpNext').textContent = nxt ? `Up next: ${nxt.s.name}` : 'Last one!';
    $('pPrev').disabled = P.i === 0;
    say(st.side === 2 ? 'Switch sides' : s.name);
    tick();
  }
  function setPaused(v) {
    P.paused = v;
    $('pPause').textContent = v ? 'Resume' : 'Pause';
  }
  const ease = (t) => (t < 0 ? 0 : t > 1 ? 1 : t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  function poseAt(st, phase, elapsed, total) {
    const s = st.s;
    let p;
    if (s.type === 'hold') {
      const rest = Figure.resolve(s.rest), pose = Figure.resolve(s.pose);
      if (phase === 'ready') p = rest;
      else {
        const inT = ease(elapsed / 1.6), outT = ease((elapsed - (total - 1.2)) / 1.2);
        p = Figure.blend(rest, pose, inT * (1 - outT));
      }
    } else {
      const frames = s.frames.map(Figure.resolve);
      if (phase === 'ready') p = frames[0];
      else {
        const pos = elapsed / s.beat;
        const k = Math.floor(pos) % frames.length;
        // Move during the first 60% of each beat, then hold briefly.
        p = Figure.blend(frames[k], frames[(k + 1) % frames.length], ease(Math.min(1, (pos % 1) / 0.6)));
      }
    }
    return st.side === 2 ? Figure.mirror(p) : p;
  }

  function loop(t) {
    const dt = Math.min(0.25, (t - P.last) / 1000);
    P.last = t;
    if (!P.paused && $('pDone').classList.contains('hidden')) {
      P.left -= dt; P.phaseStart += dt;
      const whole = Math.ceil(P.left);
      if (P.phase === 'go' && whole !== P.lastWhole && whole <= 3 && whole > 0) tick();
      P.lastWhole = whole;
      if (P.left <= 0) {
        if (P.phase === 'ready') {
          P.phase = 'go'; P.total = P.left = P.steps[P.i].s.seconds; P.phaseStart = 0; P.lastWhole = Math.ceil(P.left); go();
        } else if (P.i < P.steps.length - 1) goStep(P.i + 1);
        else { finish(); }
      }
    }
    const st = P.steps[P.i];
    if (st) {
      $('pFig').innerHTML = Figure.render(poseAt(st, P.phase, P.phaseStart, P.total));
      $('pTime').textContent = Math.max(0, Math.ceil(P.left));
      $('pPhase').textContent = P.paused ? 'Paused' : P.phase === 'ready' ? (st.side === 2 ? 'Switch sides' : 'Get ready') : st.s.type === 'reps' ? 'Keep going' : 'Hold';
      const ring = $('pRing');
      ring.classList.toggle('ready', P.phase === 'ready');
      ring.style.strokeDashoffset = String(C * (1 - Math.max(0, P.left) / P.total));
    }
    if (playerOpen()) P.raf = requestAnimationFrame(loop);
  }

  function finish() {
    if (P.opts.kind === 'warmup') { closePlayer(); return; } // closing a warm-up opens the walk
    chime();
    if (P.opts.kind === 'cooldown') {
      const st = stepStats();
      let t = `${num(st.today)} of ${num(st.goal)} steps today.`;
      if (settings.walkCounts) {
        recordBreak(); schedule('stretch');
        t += ` Counted as a stretch break. Next stretch at ${clock(state.next.stretch)}.`;
      }
      $('pDoneText').textContent = t;
      say('Nice work');
    } else if (P.counts) {
      recordBreak();
      advanceRotation(P.ids.length);
      buildRoutine();
      schedule('stretch');
      const s = stats();
      $('pDoneText').textContent = `${s.today} of ${s.goal} breaks today${s.streak ? ` · ${s.streak} day streak 🔥` : ''}. Next break at ${clock(state.next.stretch)}.`;
      say('Nice work');
    } else {
      $('pDoneText').textContent = 'Want a full break? Hit "Start a break now" on the home screen.';
    }
    $('pDone').classList.remove('hidden');
    $('pDoneBtn').focus();
    renderAll();
  }
  function closePlayer() {
    const skipToWalk = P.opts && P.opts.kind === 'warmup' && playerOpen();
    $('player').classList.add('hidden');
    document.body.style.overflow = '';
    cancelAnimationFrame(P.raf);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    if (skipToWalk) { P.opts = {}; openWalker(); }
  }

  // ---------- Walk session ----------
  const W = { timer: 0, raf: 0, wake: null };
  const walkerOpen = () => !$('walker').classList.contains('hidden');

  function startWalk() {
    if (walkerOpen() || playerOpen()) return;
    if (settings.warmup) startPlayer(WALK_ROUTINES.warmup, false, { kind: 'warmup', label: 'Warm-up' });
    else openWalker();
  }
  function openWalker() {
    const p = walkPlan();
    Object.assign(W, {
      target: nextSessionMin(p), elapsed: 0, steps: 0, last: Date.now(), paused: false, stopped: false,
      credited: false, halfCued: false, goalCued: p.reached, startDay: stepDay().s,
      no: stepDay().n + 1, of: stepDay().n + Math.max(1, p.sessions),
    });
    $('wkTitle').textContent = p.reached ? `Bonus walk · goal already reached` : `Walk ${W.no} of ${W.of} today`;
    $('wkHead').textContent = 'Walking';
    $('wkNote').textContent = 'Match the speed here to your treadmill. Change it any time and the step count follows.';
    $('wkDone').classList.add('hidden');
    $('walker').classList.remove('hidden');
    document.body.style.overflow = 'hidden';
    setWalkPaused(false);
    flashTitle(false);
    go(); say(`Walk for ${W.target} minutes at ${settings.walkMph} miles per hour`);
    keepAwake(true);
    clearInterval(W.timer); W.timer = setInterval(walkTick, 250);
    cancelAnimationFrame(W.raf); W.raf = requestAnimationFrame(walkDraw);
    walkTick();
  }
  async function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator && !W.wake) { W.wake = await navigator.wakeLock.request('screen'); W.wake.addEventListener('release', () => { W.wake = null; }); }
      if (!on && W.wake) { await W.wake.release(); W.wake = null; }
    } catch { /* not supported or not allowed: fine */ }
  }
  function setWalkPaused(v) { W.paused = v; $('wkPause').textContent = v ? 'Resume' : 'Pause'; }
  const walkSpm = () => Walk.stepsPerMin(settings.walkMph, settings.stepIn);

  function walkTick() {
    const now = Date.now(), dt = now - W.last;
    W.last = now;
    if (!W.paused && !W.stopped) {
      W.elapsed += dt;
      W.steps += (dt / MIN) * walkSpm();
    }
    const left = W.target * MIN - W.elapsed;
    const total = W.startDay + W.steps;
    $('wkTime').textContent = fmt(left);
    $('wkTimeSub').textContent = W.paused ? 'Paused' : `left of ${W.target} min`;
    $('wkSessFill').style.width = `${Math.min(100, (W.elapsed / (W.target * MIN)) * 100)}%`;
    $('wkSteps').textContent = num(W.steps);
    $('wkToday').textContent = num(total);
    $('wkTodaySub').textContent = `of ${num(settings.stepGoal)} today`;
    $('wkFill').style.width = `${Math.min(100, (total / settings.stepGoal) * 100)}%`;
    $('wkSpeed').textContent = settings.walkMph.toFixed(1);
    $('wkSpm').textContent = `≈ ${Math.round(walkSpm())} steps/min`;
    if (W.stopped) return;
    if (!W.halfCued && settings.midCue && W.elapsed >= (W.target * MIN) / 2 && W.target >= 8) {
      W.halfCued = true; tick();
      $('wkNote').textContent = 'Halfway! Keep one hand on the rail, roll your shoulders back 5 times and tuck your chin a few times.';
      say('Halfway. Roll your shoulders back and tuck your chin.');
    }
    if (!W.goalCued && total >= settings.stepGoal) {
      W.goalCued = true; chime(); $('wkHead').textContent = 'Step goal reached! 🎉'; say('Step goal reached');
    }
    if (left <= 0) walkDone(true);
  }
  function walkDraw(t) {
    const sec = t / 1000;
    let pose;
    if (W.paused || W.stopped) pose = Figure.resolve({ base: 'sideStand', lu: 60, lf: 80, lh: 85, ru: 58, rf: 78, rh: 85 });
    else {
      const frames = WALK.frames.map(Figure.resolve);
      const pos = (W.elapsed / 1000) * (walkSpm() / 60); // one frame per step
      const k = Math.floor(pos) % 2;
      pose = Figure.blend(frames[k], frames[(k + 1) % 2], ease(pos % 1));
      pose.py += Math.abs(Math.sin(pos * Math.PI)) * -2; // a little bounce each step
    }
    const off = W.paused || W.stopped ? 0 : -((sec * settings.walkMph * 12) % 14);
    $('wkFig').innerHTML = treadmill(off) + Figure.render(pose);
    if (walkerOpen()) W.raf = requestAnimationFrame(walkDraw);
  }
  function treadmill(off) {
    return `<g class="treadmill"><rect x="26" y="166" width="142" height="9" rx="4.5" class="deck"/>` +
      `<line x1="31" y1="166.5" x2="163" y2="166.5" class="belt" stroke-dasharray="6 8" stroke-dashoffset="${off.toFixed(1)}"/>` +
      `<line x1="163" y1="168" x2="150" y2="96" class="post"/><line x1="150" y1="96" x2="128" y2="100" class="post"/>` +
      `<rect x="142" y="86" width="20" height="11" rx="3" class="console"/></g>`;
  }
  // The session time is up (auto) or the Finish button was pressed: show the summary.
  function walkDone(auto) {
    W.stopped = true;
    chime();
    if (auto) say('Walk complete');
    const steps = Math.round(W.steps), mins = Math.max(1, Math.round(W.elapsed / MIN));
    const total = W.startDay + steps;
    const after = walkPlan(total);
    $('wkDoneEmoji').textContent = after.reached ? '🎉' : '👟';
    $('wkDoneHead').textContent = after.reached ? 'Step goal reached!' : auto ? 'Session complete' : 'Walk done';
    let t = `${num(steps)} steps in ${mins} min. ${num(total)} of ${num(settings.stepGoal)} today.`;
    if (!after.reached) {
      const len = Math.min(settings.walkLen, Math.max(5, Math.ceil(after.minutesLeft)));
      t += ` ${num(after.left)} to go: ${after.sessions === 1 ? `one ${len}-minute walk` : `${after.sessions} more sessions`}.`;
    }
    $('wkDoneText').textContent = t;
    const box = $('wkDoneBtns'); box.innerHTML = '';
    const add = (label, cls, fn) => { const b = document.createElement('button'); b.className = `btn ${cls}`; b.textContent = label; b.onclick = fn; box.appendChild(b); return b; };
    const first = settings.cooldown
      ? add(`Cool down (${Math.round(routineSeconds(cooldownIds()) / 60)} min)`, 'primary big', () => { endWalk(); startPlayer(cooldownIds(), false, { kind: 'cooldown', label: 'Cool-down' }); })
      : add('Done', 'primary big', () => endWalk());
    add('Keep walking +5 min', '', () => { W.target += 5; W.stopped = false; W.last = Date.now(); $('wkDone').classList.add('hidden'); });
    if (settings.cooldown) add('Skip cool-down', 'ghost', () => endWalk());
    $('wkDone').classList.remove('hidden');
    first.focus();
    notify('walkdone', $('wkDoneHead').textContent, t);
  }
  const cooldownIds = () => WALK_ROUTINES.cooldown[settings.length] || WALK_ROUTINES.cooldown.standard;
  // Log the steps, close the walk screen and restart the sitting timers (you just got up).
  function endWalk() {
    if (!W.credited) {
      W.credited = true;
      const mins = W.elapsed / MIN;
      if (W.steps >= 1) addSteps(W.steps, mins >= 1 ? Math.round(mins) : 0);
      if (mins >= 1) {
        schedule('stretch');
        if (state.next.eyes) schedule('eyes');
        if (state.next.posture) schedule('posture');
      }
      if (KINDS.walk()) schedule('walk'); else delete state.next.walk;
      saveState();
      if (W.steps >= 1) toast(`Logged ${num(W.steps)} steps`);
    }
    clearInterval(W.timer);
    cancelAnimationFrame(W.raf);
    keepAwake(false);
    $('walker').classList.add('hidden');
    document.body.style.overflow = '';
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    renderAll();
  }

  // ---------- Rendering: walk ----------
  function renderWalk() {
    const p = walkPlan(), st = stepStats(), spm = Walk.stepsPerMin(settings.walkMph, settings.stepIn);
    const pct = `${Math.min(100, (st.today / st.goal) * 100)}%`;
    for (const [a, b, c] of [['hSteps', 'hGoal', 'hFill'], ['wSteps', 'wGoal', 'wFill']]) {
      $(a).textContent = num(st.today); $(b).textContent = num(st.goal); $(c).style.width = pct;
    }
    const len = nextSessionMin(p);
    $('hStepLine').textContent = p.reached ? 'Step goal reached today 🎉'
      : `${num(p.left)} to go · ${p.sessions === 1 ? `one ${len}-min walk` : `${p.sessions} walks of ${settings.walkLen} min`} at ${settings.walkMph} mph`;
    $('wLeftLine').textContent = p.reached ? `Goal reached! ${num(st.today - st.goal)} bonus steps.`
      : `${num(p.left)} steps to go. Next walk: ${len} min at ${settings.walkMph} mph.`;
    const dayInfo = stepDay();
    $('wTodayLine').textContent = dayInfo.n ? `${dayInfo.n} walk${dayInfo.n === 1 ? '' : 's'} today, ${dayInfo.m} min on your feet` : 'No walks yet today';
    $('wStreak').textContent = st.streak;
    document.querySelector('.shoe').classList.toggle('lit', st.streak > 0 || st.today >= st.goal);
    $('wBest').textContent = `Best: ${st.best} day${st.best === 1 ? '' : 's'} at ${num(st.goal)}+ steps`;
    const days = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(); d.setDate(d.getDate() - i);
      const c = stepDay(dayKey(d)).s;
      days.push(`<div class="day${c >= st.goal ? ' met' : ''}${i === 0 ? ' today' : ''}" title="${num(c)} steps"><i><b style="height:${Math.min(100, (c / st.goal) * 100)}%"></b></i>${d.toLocaleDateString([], { weekday: 'narrow' })}</div>`);
    }
    $('wWeek').innerHTML = days.join('');

    // Plan tiles
    const tiles = [
      [num(p.left), 'steps left'],
      [Math.round(spm), 'steps per minute'],
      [num(p.perSession), `steps per ${settings.walkLen}-min walk`],
      [p.sessions, `session${p.sessions === 1 ? '' : 's'} left`],
      [`${Math.ceil(p.minutesLeft)} min`, 'walking left'],
    ];
    $('wTiles').innerHTML = tiles.map(([v, l]) => `<div class="tile"><b>${v}</b><span>${l}</span></div>`).join('');
    let text;
    if (p.reached) text = 'Goal reached for today. Anything more is a bonus.';
    else {
      text = `At ${settings.walkMph} mph with a ${settings.stepIn}-inch step you take about ${Math.round(spm)} steps a minute, so a ${settings.walkLen}-minute walk is about ${num(p.perSession)} steps. `;
      if (p.sessions === 1) text += `One ${len}-minute walk finishes it.`;
      else if (p.lastMin && p.fullSessions < p.sessions) text += `That's ${p.fullSessions} full session${p.fullSessions === 1 ? '' : 's'} plus one ${p.lastMin}-minute walk. Or split it evenly: ${p.sessions} walks of ${p.evenMin} minutes.`;
      else text += `That's exactly ${p.sessions} sessions.`;
    }
    $('wPlanText').textContent = text;
    $('wLenLbl').textContent = settings.walkLen;
    $('wSpeeds').innerHTML = p.reached ? '<span class="dim">Nothing left to walk today.</span>' : p.speeds.map((x) =>
      `<button class="speed${x.jog ? ' jog' : ''}${x.sessions === p.sessions ? ' on' : ''}" data-mph="${x.mph}" ${x.jog ? 'disabled' : ''}>` +
      `<b>${x.mph} mph</b><span>${x.sessions} session${x.sessions === 1 ? '' : 's'}${x.jog ? ' · that\'s a jog' : ''}</span></button>`).join('');
    renderTimeline();
  }

  // A forecast of today's reminders: walks and stretch breaks, in order, as the app will run them.
  function renderTimeline() {
    const now = Date.now();
    const items = [];
    const end = Math.max(at(settings.walkBy), settings.hoursOn ? at(settings.hoursTo) : 0, now + 3 * 60 * MIN);
    const routineMin = Math.max(1, Math.round(routineSeconds(currentRoutine()) / 60));
    const coolMin = settings.cooldown ? Math.max(1, Math.round(routineSeconds(cooldownIds()) / 60)) : 0;
    const spm = Walk.stepsPerMin(settings.walkMph, settings.stepIn);
    let done = stepDay().s, alt = state.alt;
    let tS = paused() ? state.pausedUntil + settings.interval * MIN : state.next.stretch || now + settings.interval * MIN;
    let tW = Infinity;
    if (['spread', 'every'].includes(settings.walkMode) && done < settings.stepGoal) {
      tW = state.next.walk && state.next.walk - now < 24 * 60 * MIN ? state.next.walk : walkNextAt(now);
      if (paused()) tW = Math.max(tW, state.pausedUntil);
    }
    let guard = 0;
    while (items.length < 14 && guard++ < 60) {
      let isWalk, t;
      if (settings.walkMode === 'alternate') {
        t = tS;
        isWalk = done < settings.stepGoal && !alt;
      } else { isWalk = tW <= tS; t = isWalk ? tW : tS; }
      if (t > end || !Number.isFinite(t)) break;
      if (!inHours(t)) { if (isWalk) tW = nextWindowStart(t) + 30 * MIN; else tS = nextWindowStart(t) + settings.interval * MIN; continue; }
      if (isWalk) {
        const left = Math.max(0, settings.stepGoal - done);
        const len = Math.min(settings.walkLen, Math.max(5, Math.ceil(left / spm)));
        const steps = Math.round(spm * len);
        done += steps;
        const parts = [settings.warmup && 'warm-up', `${len} min at ${settings.walkMph} mph`, settings.cooldown && 'cool-down'].filter(Boolean).join(' → ');
        items.push({ t, cls: 'walk', title: done >= settings.stepGoal ? 'Walk · goal reached 🎉' : 'Walk', sub: `${parts} · +${num(steps)} → ${num(Math.min(done, 999999))} steps` });
        const tEnd = t + (len + (settings.warmup ? 1 : 0) + coolMin) * MIN;
        tS = tEnd + settings.interval * MIN; // getting up resets the stretch timer
        if (settings.walkMode === 'alternate') alt = true;
        else if (done >= settings.stepGoal) tW = Infinity;
        else if (settings.walkMode === 'every') tW = tEnd + settings.walkEvery * MIN;
        else tW = spreadNext(tEnd, done) || Infinity;
      } else {
        items.push({ t, cls: 'stretch', title: 'Stretch break', sub: `${routineMin} min · ${SETUPS[settings.setup].name}` });
        tS = t + (settings.interval + routineMin) * MIN;
        if (settings.walkMode === 'alternate') alt = false;
      }
    }
    const info = stepDay();
    const head = info.n ? `<li class="past"><time>Earlier</time><div><b>${info.n} walk${info.n === 1 ? '' : 's'} done</b><span>${info.m} min · ${num(info.s)} steps so far</span></div></li>` : '';
    $('wTimeline').innerHTML = head + (items.map((x) =>
      `<li class="${x.cls}"><time>${clock(x.t)}</time><div><b>${x.title}</b><span>${x.sub}</span></div></li>`).join('') ||
      '<li class="past"><time></time><div><b>Nothing else planned today</b></div></li>');
    const left = Math.max(0, settings.stepGoal - done);
    $('wTimelineNote').textContent = settings.walkMode === 'off'
      ? 'Walk reminders are off. Start a walk whenever you like and the stretch timer restarts after it.'
      : left > 0 && done > stepDay().s
        ? `At this pace you'd end the day about ${num(left)} steps short. Try a longer session, a faster speed, or a later finish time.`
        : 'Updates after every walk. Pausing reminders or changing settings reshuffles it.';
  }

  // ---------- Events ----------
  function showTab(name) {
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x.dataset.tab === name));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === name));
    if (name === 'walk') renderWalk();
    window.scrollTo(0, 0);
  }
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.tab)));
  document.querySelectorAll('[data-gotab]').forEach((b) => b.addEventListener('click', () => showTab(b.dataset.gotab)));

  // Walk controls
  $('hWalk').addEventListener('click', startWalk);
  $('wStart').addEventListener('click', startWalk);
  function stepsChanged() { if (KINDS.walk()) schedule('walk'); renderAll(); }
  document.querySelectorAll('[data-addsteps]').forEach((b) => b.addEventListener('click', () => {
    addSteps(Number(b.dataset.addsteps)); stepsChanged(); toast(`Added ${num(Number(b.dataset.addsteps))} steps`);
  }));
  $('wFixToggle').addEventListener('click', () => { $('wFix').classList.toggle('hidden'); $('wFixInput').focus(); });
  const fixVal = () => { const v = Math.round(Number($('wFixInput').value)); return Number.isFinite(v) && v >= 0 && $('wFixInput').value !== '' ? v : null; };
  $('wFixAdd').addEventListener('click', () => { const v = fixVal(); if (v == null) return; addSteps(v); $('wFixInput').value = ''; stepsChanged(); toast(`Added ${num(v)} steps`); });
  $('wFixSet').addEventListener('click', () => { const v = fixVal(); if (v == null) return; setSteps(v); $('wFixInput').value = ''; stepsChanged(); toast(`Today is now ${num(v)} steps`); });
  $('wSpeeds').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mph]'); if (!b || b.disabled) return;
    settings.walkMph = Number(b.dataset.mph); saveSettings(); $('walkMph').value = settings.walkMph; stepsChanged();
    toast(`Speed set to ${settings.walkMph} mph`);
  });
  $('wkPause').addEventListener('click', () => setWalkPaused(!W.paused));
  $('wkFinish').addEventListener('click', () => walkDone(false));
  $('wkClose').addEventListener('click', () => endWalk());
  const nudgeSpeed = (d) => {
    settings.walkMph = Math.round(Math.max(0.5, Math.min(8, settings.walkMph + d)) * 10) / 10;
    saveSettings(); $('walkMph').value = settings.walkMph; walkTick();
  };
  $('wkSlower').addEventListener('click', () => nudgeSpeed(-0.1));
  $('wkFaster').addEventListener('click', () => nudgeSpeed(0.1));

  $('setups').addEventListener('click', (e) => {
    const b = e.target.closest('[data-setup]'); if (!b) return;
    settings.setup = b.dataset.setup; saveSettings(); buildRoutine(); renderSetups(); renderRoutine();
  });
  $('areas').addEventListener('click', (e) => {
    const b = e.target.closest('[data-area]'); if (!b) return;
    const a = b.dataset.area;
    settings.areas = settings.areas.includes(a) ? settings.areas.filter((x) => x !== a) : [...settings.areas, a];
    if (!settings.areas.length) { settings.areas = [a]; toast('Keep at least one area on'); }
    saveSettings(); buildRoutine(); renderSetups(); renderRoutine();
  });
  $('lengths').addEventListener('click', (e) => {
    const b = e.target.closest('[data-len]'); if (!b) return;
    settings.length = b.dataset.len; saveSettings(); buildRoutine(); renderSetups(); renderRoutine();
  });
  $('shuffle').addEventListener('click', () => {
    state.rotation[settings.setup] = Math.floor(Math.random() * 1000); buildRoutine(); renderRoutine();
  });
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-try]'); if (!t) return;
    startPlayer([t.dataset.try], false);
  });
  $('startNow').addEventListener('click', () => startPlayer(currentRoutine(), true));
  document.querySelectorAll('[data-pause]').forEach((b) => b.addEventListener('click', () => {
    const v = b.dataset.pause;
    if (v === 'tomorrow') {
      const d = new Date(); d.setDate(d.getDate() + 1);
      const a = minutesOf(settings.hoursOn ? settings.hoursFrom : '08:00');
      d.setHours(Math.floor(a / 60), a % 60, 0, 0);
      state.pausedUntil = d.getTime();
    } else state.pausedUntil = Date.now() + Number(v) * MIN;
    saveState(); renderTimers(); toast(`Paused until ${clock(state.pausedUntil)}`);
  }));
  $('resume').addEventListener('click', () => { state.pausedUntil = 0; resetAll(); renderTimers(); toast('Reminders are back on'); });

  $('libFilter').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lib]'); if (!b) return;
    libArea = b.dataset.lib; renderLibrary();
  });

  // Player controls
  $('pPause').addEventListener('click', () => setPaused(!P.paused));
  $('pNext').addEventListener('click', () => { if (P.i < P.steps.length - 1) goStep(P.i + 1); else finish(); });
  $('pPrev').addEventListener('click', () => {
    // Back to the start of this stretch, or to the previous stretch if already at its start.
    const cur = P.steps[P.i].s;
    let j = P.i; while (j > 0 && P.steps[j - 1].s === cur) j--;
    if (j === P.i || (P.phase === 'ready' && P.steps[P.i].side !== 2)) { j = Math.max(0, j - 1); while (j > 0 && P.steps[j - 1].s === P.steps[j].s) j--; }
    goStep(j);
  });
  $('pClose').addEventListener('click', closePlayer);
  $('pDoneBtn').addEventListener('click', closePlayer);
  document.addEventListener('keydown', (e) => {
    if (walkerOpen()) {
      if (!$('wkDone').classList.contains('hidden')) return;
      if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); setWalkPaused(!W.paused); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); nudgeSpeed(0.1); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); nudgeSpeed(-0.1); }
      return;
    }
    if (playerOpen()) {
      if (e.key === 'Escape') closePlayer();
      else if (e.key === ' ' && $('pDone').classList.contains('hidden') && e.target.tagName !== 'BUTTON') { e.preventDefault(); setPaused(!P.paused); }
      else if (e.key === 'ArrowRight') $('pNext').click();
      else if (e.key === 'ArrowLeft') $('pPrev').click();
    } else if (pending && e.key === 'Escape') {
      if (pending === 'stretch') snooze(10); else if (pending === 'walk') snooze(10, 'walk'); else closeNudge();
    }
  });

  // Settings
  function bindSettings() {
    const iv = $('interval'), ivc = $('intervalCustom');
    const preset = [...iv.options].some((o) => o.value === String(settings.interval));
    iv.value = preset ? String(settings.interval) : 'custom';
    ivc.value = settings.interval; ivc.classList.toggle('hidden', preset);
    iv.onchange = () => {
      if (iv.value === 'custom') { ivc.classList.remove('hidden'); ivc.focus(); return; }
      ivc.classList.add('hidden'); settings.interval = Number(iv.value); saveSettings(); schedule('stretch'); renderTimers();
    };
    ivc.onchange = () => {
      const v = Math.max(5, Math.min(480, Math.round(Number(ivc.value) || 45)));
      ivc.value = v; settings.interval = v; saveSettings(); schedule('stretch'); renderTimers();
    };
    const sel = { goal: 'goal', postureEvery: 'postureEvery', eyesEvery: 'eyesEvery' };
    for (const [id, key] of Object.entries(sel)) {
      $(id).value = String(settings[key]);
      $(id).onchange = () => {
        settings[key] = Number($(id).value); saveSettings();
        if (key === 'postureEvery') schedule('posture');
        if (key === 'eyesEvery') schedule('eyes');
        renderAll();
      };
    }
    const checks = { postureOn: 'posture', eyesOn: 'eyes', hoursOn: null, sound: null, voice: null };
    for (const [id, kind] of Object.entries(checks)) {
      $(id).checked = !!settings[id];
      $(id).onchange = () => {
        settings[id] = $(id).checked; saveSettings();
        if (kind) schedule(kind);
        if (id === 'hoursOn') resetAll();
        renderTimers();
      };
    }
    for (const id of ['hoursFrom', 'hoursTo']) {
      $(id).value = settings[id];
      $(id).onchange = () => { if ($(id).value) { settings[id] = $(id).value; saveSettings(); resetAll(); renderTimers(); } };
    }
  }
  function bindWalkSettings() {
    const nums = { stepGoal: [500, 100000, 0], walkMph: [0.5, 8, 1], walkLen: [5, 120, 0], stepIn: [15, 45, 1] };
    for (const [id, [lo, hi, dp]] of Object.entries(nums)) {
      $(id).value = settings[id];
      $(id).onchange = () => {
        let v = Number($(id).value);
        if (!Number.isFinite(v) || $(id).value === '') v = DEFAULTS[id];
        v = Math.max(lo, Math.min(hi, v)); v = Math.round(v * 10 ** dp) / 10 ** dp;
        $(id).value = v; settings[id] = v; saveSettings(); stepsChanged();
      };
    }
    const modeUI = () => {
      const m = settings.walkMode;
      $('walkEveryRow').classList.toggle('hidden', m !== 'every');
      $('walkByRow').classList.toggle('hidden', m !== 'spread');
      $('walkModeNote').textContent = {
        spread: 'Spaces the walking you have left evenly between now and your finish time, so the last walk ends right about then. It recalculates after every walk and whenever you add steps.',
        alternate: `Every other stretch reminder (every ${settings.interval} min) becomes a walk until you hit your goal. After a walk the stretch timer starts over.`,
        every: 'Walk reminders on their own timer. After a walk the stretch timer starts over, since you just got up.',
        off: 'No walk reminders. Start a walk from Home or here whenever you like.',
      }[m];
    };
    $('walkMode').value = settings.walkMode;
    $('walkMode').onchange = () => { settings.walkMode = $('walkMode').value; state.alt = false; saveSettings(); modeUI(); schedule('walk'); renderAll(); };
    $('walkEvery').value = String(settings.walkEvery);
    $('walkEvery').onchange = () => { settings.walkEvery = Number($('walkEvery').value); saveSettings(); schedule('walk'); renderAll(); };
    $('walkBy').value = settings.walkBy;
    $('walkBy').onchange = () => { if ($('walkBy').value) { settings.walkBy = $('walkBy').value; saveSettings(); schedule('walk'); renderAll(); } };
    for (const id of ['warmup', 'cooldown', 'walkCounts', 'midCue']) {
      $(id).checked = !!settings[id];
      $(id).onchange = () => { settings[id] = $(id).checked; saveSettings(); renderAll(); };
    }
    modeUI();
    $('calBtn').onclick = () => {
      const steps = Number($('calSteps').value), mins = Number($('calMin').value);
      if (!(steps > 0 && mins > 0)) { toast('Enter the steps your tracker counted and how many minutes you walked'); return; }
      const len = Math.round(Walk.stepLengthFrom(settings.walkMph, mins, steps) * 10) / 10;
      if (len < 15 || len > 45) { toast(`That works out to a ${len}-inch step, which looks off. Check the numbers and the speed.`); return; }
      settings.stepIn = len; $('stepIn').value = len; saveSettings(); stepsChanged();
      $('calSteps').value = ''; $('calMin').value = '';
      toast(`Step length set to ${len} in (${Math.round(Walk.stepsPerMin(settings.walkMph, len))} steps/min at ${settings.walkMph} mph)`);
    };
  }
  $('notifBtn').addEventListener('click', async () => {
    if (!canNotify()) return;
    try { await Notification.requestPermission(); } catch { /* ignore */ }
    renderNotifButton();
    if (Notification.permission === 'granted') toast('Notifications are on');
  });
  $('testBtn').addEventListener('click', () => {
    toast('Test reminder in 5 seconds. Switch to another window to see the notification.');
    setTimeout(() => { if (!pending && !playerOpen()) fire('stretch'); }, 5000);
  });
  $('resetStats').addEventListener('click', () => {
    if (!confirm('Reset your streak and break history? This cannot be undone.')) return;
    state.history = {}; state.best = 0; state.total = 0; saveState(); renderStreak(); toast('History cleared');
  });
  document.addEventListener('visibilitychange', () => { check(); renderTimers(); });

  function renderAll() { renderSetups(); renderRoutine(); renderStreak(); renderWalk(); renderTimers(); renderNotifButton(); }

  // ---------- Start ----------
  // Reminders that fell due while the page was closed start fresh instead of all firing at once.
  for (const k of Object.keys(KINDS)) {
    const at = state.next[k];
    if (!at || at < Date.now() || at - Date.now() > KINDS[k]() * MIN * 4) schedule(k);
  }
  bindSettings();
  bindWalkSettings();
  renderAll();
  renderLibrary();
  setInterval(() => { check(); renderTimers(); }, 1000);
  setInterval(() => { renderStreak(); renderWalk(); }, 60000); // roll over at midnight, refresh the plan

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
