/* Stretch Break: reminders, routines, a guided player and a streak counter.
 * Plain JavaScript, no build step. Settings and history live in localStorage.
 */
(() => {
  'use strict';
  const { AREAS, STRETCHES, SETUPS, byId, duration } = window.Library;
  const $ = (id) => document.getElementById(id);
  const MIN = 60000;

  // ---------- Saved settings and state ----------
  const DEFAULTS = {
    setup: 'pc', areas: Object.keys(AREAS), length: 'standard',
    interval: 45, goal: 3,
    postureOn: false, postureEvery: 20, eyesOn: false, eyesEvery: 20,
    hoursOn: false, hoursFrom: '09:00', hoursTo: '23:00',
    sound: true, voice: false,
  };
  const STATE0 = { next: {}, pausedUntil: 0, rotation: {}, routine: [], history: {}, best: 0, total: 0 };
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

  // ---------- Rendering: home ----------
  function renderSetups() {
    $('setups').innerHTML = Object.entries(SETUPS).map(([k, s]) =>
      `<button class="setup${k === settings.setup ? ' active' : ''}" data-setup="${k}"><strong>${s.name}</strong><span>${s.blurb}</span></button>`).join('');
    $('areas').innerHTML = Object.entries(AREAS).map(([k, name]) =>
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
      const goodFor = Object.entries(SETUPS).filter(([, v]) => v.order.includes(s.id)).map(([, v]) => v.name).join(', ');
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
    let at = fromMs + every * MIN;
    if (!inHours(at)) at = nextWindowStart(at) + every * MIN;
    state.next[kind] = at; saveState();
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
    if (paused() || pending || playerOpen()) return;
    const due = ['stretch', 'eyes', 'posture'].find((k) => state.next[k] && now >= state.next[k]);
    if (!due) return;
    if (!inHours(now)) { schedule(due); return; }
    schedule(due); // the next one is already lined up, even if this one gets ignored
    // A stretch break covers the smaller reminders, so push them back.
    if (due === 'stretch') { if (state.next.eyes) schedule('eyes'); if (state.next.posture) schedule('posture'); }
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
  function snooze(min) {
    closeNudge();
    state.next.stretch = Date.now() + min * MIN; saveState();
    toast(`Snoozed until ${clock(state.next.stretch)}`);
    renderTimers();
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
      requireInteraction: kind === 'stretch', data: { kind },
      actions: kind === 'stretch' ? [{ action: 'start', title: 'Start' }, { action: 'snooze', title: 'Snooze 10 min' }] : [],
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
    $('otherTimers').innerHTML = bits.map((b) => `<span>${b}</span>`).join('');
  }

  // ---------- Guided player ----------
  const P = { steps: [], i: 0, phase: 'ready', left: 0, total: 0, last: 0, paused: false, counts: false, raf: 0, phaseStart: 0 };
  const playerOpen = () => !$('player').classList.contains('hidden');
  const C = 2 * Math.PI * 52;

  function startPlayer(ids, counts) {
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
    $('pStep').textContent = n > 1 ? `Stretch ${idx} of ${n}` : 'Single stretch';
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
    chime();
    if (P.counts) {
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
    $('player').classList.add('hidden');
    document.body.style.overflow = '';
    cancelAnimationFrame(P.raf);
    if ('speechSynthesis' in window) speechSynthesis.cancel();
  }

  // ---------- Events ----------
  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('active', x === b));
    document.querySelectorAll('.view').forEach((v) => v.classList.toggle('active', v.id === b.dataset.tab));
  }));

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
    if (playerOpen()) {
      if (e.key === 'Escape') closePlayer();
      else if (e.key === ' ' && $('pDone').classList.contains('hidden') && e.target.tagName !== 'BUTTON') { e.preventDefault(); setPaused(!P.paused); }
      else if (e.key === 'ArrowRight') $('pNext').click();
      else if (e.key === 'ArrowLeft') $('pPrev').click();
    } else if (pending && e.key === 'Escape') {
      if (pending === 'stretch') snooze(10); else closeNudge();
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

  function renderAll() { renderSetups(); renderRoutine(); renderStreak(); renderTimers(); renderNotifButton(); }

  // ---------- Start ----------
  // Reminders that fell due while the page was closed start fresh instead of all firing at once.
  for (const k of Object.keys(KINDS)) {
    const at = state.next[k];
    if (!at || at < Date.now() || at - Date.now() > KINDS[k]() * MIN * 4) schedule(k);
  }
  bindSettings();
  renderAll();
  renderLibrary();
  setInterval(() => { check(); renderTimers(); }, 1000);
  setInterval(() => renderStreak(), 60000); // roll over at midnight

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
