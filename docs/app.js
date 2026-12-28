/* Тазовое дно — Тренажёр Кегеля. Всё работает офлайн, данные только в localStorage. */
(function () {
  'use strict';

  var LS_KEY = 'kegel-trainer-v1';
  var DEFAULT_SETTINGS = {
    program: 'p4', dow: 0, tempo: 'обычный', sound: true, vibe: true, dark: null, week: 1
  };
  var TEMPO = { 'обычный': 1, 'медленный': 1.3, 'быстрый': 0.8 };
  var DOW_FULL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];

  var state = load();
  var timer = null;
  var audioCtx = null;

  /* ---------- Хранилище ---------- */
  function load() {
    var s = { settings: Object.assign({}, DEFAULT_SETTINGS), days: {}, dates: {}, history: [] };
    try {
      var raw = localStorage.getItem(LS_KEY);
      if (raw) {
        var p = JSON.parse(raw);
        if (p && typeof p === 'object') {
          s.settings = Object.assign({}, DEFAULT_SETTINGS, p.settings || {});
          s.days = p.days || {};
          s.dates = p.dates || {};
          s.history = Array.isArray(p.history) ? p.history : [];
        }
      }
    } catch (e) { /* повреждённые данные — начинаем с нуля */ }
    return s;
  }
  function save() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(state)); } catch (e) { }
  }
  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function parseKey(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }

  /* ---------- Утилиты DOM ---------- */
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]; }); }

  /* ---------- Навигация ---------- */
  function showView(name) {
    document.querySelectorAll('.view').forEach(function (v) { v.classList.toggle('active', v.id === 'view-' + name); });
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('active', t.dataset.view === name); });
    window.scrollTo(0, 0);
    if (name === 'progress') renderProgress();
    if (name === 'program') renderProgram();
  }
  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () { showView(t.dataset.view); });
  });

  /* ---------- Настройки / тема ---------- */
  function applyTheme() {
    var dark = state.settings.dark;
    if (dark === null || dark === undefined) {
      dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    $('setDark').checked = !!dark;
  }
  $('themeBtn').addEventListener('click', function () {
    var cur = document.documentElement.getAttribute('data-theme') === 'dark';
    state.settings.dark = !cur; save(); applyTheme();
  });

  /* ---------- Программа ---------- */
  function prog() { return PROGRAMS[state.settings.program] || PROGRAMS.p4; }
  function weekIndex() {
    var w = Math.min(Math.max(1, state.settings.week || 1), prog().weeks.length);
    return w - 1;
  }
  function dayKey(weekNo, dow) { return 'w' + weekNo + '-' + dow; }
  function isDone(weekNo, dow) { return !!state.days[dayKey(weekNo, dow)]; }

  function renderProgram() {
    var p = prog();
    document.querySelectorAll('#progSeg .seg-btn').forEach(function (b) {
      b.classList.toggle('active', b.dataset.prog === state.settings.program);
    });
    $('progNote').textContent = p.subtitle + '. ' +
      'Сессии: 4 полных, 2 лёгких и день отдыха в неделю. Переходите к следующей неделе, когда последнее повторение остаётся таким же уверенным, как первое.';

    var wi = weekIndex(), week = p.weeks[wi];
    $('weekLabel').textContent = 'Неделя ' + week.week;
    $('weekTitle').textContent = week.title;

    var list = $('dayList'); list.innerHTML = '';
    week.days.forEach(function (day) {
      var done = isDone(week.week, day.dow);
      var box = el('div', 'day' + (done ? ' done' : ''));
      var reps = 0, sec = 0;
      day.items.forEach(function (it) {
        var base = ex(it.ex);
        var hold = it.hold || base.hold, rel = it.relax || base.relax, sq = it.squeeze != null ? it.squeeze : base.squeeze;
        reps += it.sets * it.reps;
        sec += it.sets * it.reps * (sq + hold + rel);
      });
      var head = el('div', 'day-head');
      head.appendChild(el('div', 'day-dow', DOW_FULL[day.dow]));
      var btn = el('button', 'small-btn', done ? '✓ Выполнено' : 'Начать');
      btn.style.maxWidth = '150px';
      btn.addEventListener('click', function () { startDay(week.week, day); });
      head.appendChild(btn);
      box.appendChild(head);
      box.appendChild(el('div', 'day-sum', day.label + ' · упражнений: ' + day.items.length + ' · повторений: ' + reps + ' · ≈ ' + Math.round(sec / 60) + ' мин'));
      day.items.forEach(function (it) {
        var b = ex(it.ex);
        var line = el('div', 'item-line');
        var phases = (it.squeeze ? 'сжатие ' + it.squeeze + ' с' : '') +
          (it.hold ? ' · удержание ' + it.hold + ' с' : '') +
          (it.relax ? ' · расслабление ' + it.relax + ' с' : '');
        line.innerHTML = '<b>' + esc(b.name) + '</b> — ' + it.sets + ' × ' + it.reps + '<br><span class="muted small">' + esc(phases) + (it.note ? ' · ' + esc(it.note) : '') + '</span>';
        box.appendChild(line);
      });
      list.appendChild(box);
    });
    updateStats();
  }

  document.querySelectorAll('#progSeg .seg-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      state.settings.program = b.dataset.prog;
      state.settings.week = 1;
      save(); renderProgram();
    });
  });
  $('weekPrev').addEventListener('click', function () {
    state.settings.week = Math.max(1, weekIndex() + 1 - 1);
    save(); renderProgram();
  });
  $('weekNext').addEventListener('click', function () {
    state.settings.week = Math.min(prog().weeks.length, weekIndex() + 1 + 1);
    save(); renderProgram();
  });

  /* ---------- Статистика ---------- */
  function totalSessions() {
    var p = prog(), n = 0;
    p.weeks.forEach(function (w) { w.days.forEach(function (d) { if (d.kind !== 2) n++; }); });
    return n;
  }
  function doneSessions() {
    var p = prog(), n = 0;
    p.weeks.forEach(function (w) { w.days.forEach(function (d) { if (d.kind !== 2 && isDone(w.week, d.dow)) n++; }); });
    return n;
  }
  function streak() {
    var n = 0, d = new Date();
    for (var i = 0; i < 400; i++) {
      if (state.dates[todayKey(d)]) { n++; d.setDate(d.getDate() - 1); }
      else if (i === 0) { d.setDate(d.getDate() - 1); }
      else break;
    }
    return n;
  }
  function updateStats() {
    var pct = totalSessions() ? Math.round(doneSessions() / totalSessions() * 100) : 0;
    $('progPct').textContent = pct + '%';
    $('progStreak').textContent = streak();
    $('progTotal').textContent = state.history.length;
  }

  /* ---------- Каталог ---------- */
  var catLevel = 'все';
  document.querySelectorAll('#levelSeg .seg-btn').forEach(function (b) {
    b.addEventListener('click', function () {
      catLevel = b.dataset.level;
      document.querySelectorAll('#levelSeg .seg-btn').forEach(function (x) { x.classList.toggle('active', x === b); });
      renderCatalog();
    });
  });
  function renderCatalog() {
    var box = $('catList'); box.innerHTML = '';
    EXERCISES.filter(function (e) { return catLevel === 'все' || e.level === catLevel; }).forEach(function (e) {
      var c = el('div', 'ex-card');
      if (e.img) {
        var fig = el('figure', 'ex-fig');
        var im = document.createElement('img');
        im.src = e.img; im.alt = e.name; im.loading = 'lazy';
        im.addEventListener('click', function () { showImg(e); });
        fig.appendChild(im);
        fig.appendChild(el('figcaption', 'ex-figcap', 'Как выполнять: ' + esc(e.name)));
        c.appendChild(fig);
      }
      var top = el('div', 'ex-top');
      top.appendChild(el('div', '', '<b>' + esc(e.name) + '</b>'));
      top.appendChild(el('span', 'badge', e.level));
      c.appendChild(top);
      c.appendChild(el('div', 'ex-meta', 'Мышца: ' + esc(e.muscle) + ' · положение: ' + esc(e.position)));
      var ph = [];
      if (e.squeeze) ph.push('сжатие ' + e.squeeze + ' с');
      if (e.hold) ph.push('удержание ' + e.hold + ' с');
      if (e.relax) ph.push('расслабление ' + e.relax + ' с');
      c.appendChild(el('div', 'ex-meta', 'Фазы: ' + ph.join(' · ') + ' · ' + e.sets + ' × ' + e.reps));
      c.appendChild(el('div', 'ex-desc', esc(e.desc)));
      c.appendChild(el('div', 'ex-sub', '<b>Дыхание:</b> ' + esc(e.breath)));
      c.appendChild(el('div', 'ex-sub', '<b>Частые ошибки:</b>'));
      var ul = el('ul', 'tips');
      e.mistakes.forEach(function (m) { ul.appendChild(el('li', '', esc(m))); });
      c.appendChild(ul);
      c.appendChild(el('div', 'ex-sub', '<b>Подсказки:</b>'));
      var ul2 = el('ul', 'tips');
      (e.tips || []).forEach(function (m) { ul2.appendChild(el('li', '', esc(m))); });
      c.appendChild(ul2);
      var b = el('button', 'small-btn primary', 'Запустить таймер');
      b.style.marginTop = '10px';
      b.addEventListener('click', function () {
        startFreeExercise(e);
      });
      c.appendChild(b);
      box.appendChild(c);
    });
  }

  /* ---------- Просмотр фото упражнения ---------- */
  function showImg(e) {
    var ov = el('div', 'lightbox');
    var im = document.createElement('img');
    im.src = e.img; im.alt = e.name;
    var cap = el('div', 'lightbox-cap', '<b>' + esc(e.name) + '</b><br>' + esc(e.position) + '<br>' + esc(e.desc));
    var cl = el('button', 'lightbox-close', '✕');
    ov.appendChild(im); ov.appendChild(cap); ov.appendChild(cl);
    document.body.appendChild(ov);
    function close() { ov.remove(); document.removeEventListener('keydown', onKey); }
    function onKey(ev) { if (ev.key === 'Escape') close(); }
    cl.addEventListener('click', close);
    ov.addEventListener('click', function (ev) { if (ev.target === ov) close(); });
    document.addEventListener('keydown', onKey);
  }

  /* ---------- Свободный запуск ---------- */
  function renderQuick() {
    var box = $('quickList'); box.innerHTML = '';
    EXERCISES.forEach(function (e) {
      var b = el('button', 'quick');
      var thumb = e.img ? '<img class="quick-thumb" src="' + e.img + '" alt="">' : '';
      b.innerHTML = thumb + '<span>' + esc(e.name) + '<small>' + esc(e.level) + ' · ' + (e.squeeze ? 'сжатие ' + e.squeeze + ' с' : '') + (e.hold ? ' · ' + e.hold + ' с' : '') + ' · ' + e.sets + ' × ' + e.reps + '</small></span><span>▶</span>';
      b.addEventListener('click', function () { startFreeExercise(e); });
      box.appendChild(b);
    });
  }

  /* ---------- Таймер ---------- */
  function tempoFactor() { return TEMPO[state.settings.tempo] || 1; }

  function buildSteps(items, label) {
    var steps = [];
    var tf = tempoFactor();
    items.forEach(function (it, idx) {
      var b = ex(it.ex);
      var sq = it.squeeze != null ? it.squeeze : b.squeeze;
      var hd = it.hold != null ? it.hold : b.hold;
      var rl = it.relax != null ? it.relax : b.relax;
      for (var s = 1; s <= it.sets; s++) {
        for (var r = 1; r <= it.reps; r++) {
          if (sq > 0) steps.push({ phase: 'Сжатие', sec: Math.max(1, Math.round(sq * tf)), ex: b.name, exId: b.id, set: s, sets: it.sets, rep: r, reps: it.reps });
          if (hd > 0) steps.push({ phase: 'Удержание', sec: Math.max(1, Math.round(hd * tf)), ex: b.name, exId: b.id, set: s, sets: it.sets, rep: r, reps: it.reps });
          if (rl > 0) steps.push({ phase: 'Расслабление', sec: Math.max(1, Math.round(rl * tf)), ex: b.name, exId: b.id, set: s, sets: it.sets, rep: r, reps: it.reps });
        }
        if (s < it.sets) steps.push({ phase: 'Перерыв между подходами', sec: 15, ex: b.name, exId: b.id, set: s + 1, sets: it.sets, rep: 0, reps: it.reps });
      }
      if (idx < items.length - 1) {
        var nb = ex(items[idx + 1].ex);
        steps.push({ phase: 'Переход', sec: 4, ex: nb.name, exId: nb.id, set: 0, sets: 0, rep: 0, reps: 0 });
      }
    });
    return steps;
  }

  function startDay(weekNo, day) {
    var items = day.items.map(function (it) {
      return { ex: it.ex, sets: it.sets, reps: it.reps, squeeze: it.squeeze, hold: it.hold, relax: it.relax };
    });
    startTimer(buildSteps(items), 'Неделя ' + weekNo + ' · ' + DOW_FULL[day.dow], function () {
      state.days[dayKey(weekNo, day.dow)] = todayKey();
      state.dates[todayKey()] = true;
      state.history.unshift({ date: todayKey(), program: state.settings.program, week: weekNo, dow: day.dow, type: 'program' });
      if (state.history.length > 500) state.history.pop();
      save();
      renderProgram();
      updateStats();
    });
    showView('timer');
  }

  function startFreeExercise(e) {
    var items = [{ ex: e.id, sets: e.sets, reps: e.reps, squeeze: e.squeeze, hold: e.hold, relax: e.relax }];
    startTimer(buildSteps(items), e.name, function () {
      state.dates[todayKey()] = true;
      state.history.unshift({ date: todayKey(), program: state.settings.program, type: 'free', ex: e.id });
      if (state.history.length > 500) state.history.pop();
      save(); updateStats();
    });
    showView('timer');
  }

  function startTimer(steps, title, onDone) {
    if (!steps.length) return;
    stopTimer(true);
    timer = {
      steps: steps, i: 0, left: steps[0].sec, total: steps[0].sec,
      paused: false, running: false, title: title, onDone: onDone, endAt: 0
    };
    $('timerEx').textContent = title;
    $('timerPhase').textContent = 'Готово. Нажмите «Старт».';
    $('timerCount').textContent = steps[0].sec;
    $('timerRep').textContent = '';
    $('timerTotal').textContent = 'шагов: ' + steps.length;
    updateTimerBar(0);
    renderTimerStep();
    $('timerPhase').textContent = 'Готово. Нажмите «Старт».';
    $('timerRep').textContent = '';
  }

  function startRunning() {
    if (!timer || timer.running) return;
    timer.running = true; timer.paused = false;
    timer.endAt = Date.now() + timer.left * 1000;
    renderTimerStep();
    if (timer._iv) clearInterval(timer._iv);
    timer._iv = setInterval(tick, 200);
  }
  function pauseTimer() {
    if (!timer || !timer.running) return;
    timer.running = false; timer.paused = true;
    if (timer._iv) clearInterval(timer._iv);
    $('timerPhase').textContent = 'Пауза';
    $('timerStart').textContent = 'Продолжить';
  }
  function stopTimer(silent) {
    if (timer && timer._iv) clearInterval(timer._iv);
    var t = timer; timer = null;
    if (!silent && t) {
      $('timerPhase').textContent = 'Остановлено';
      $('timerStart').textContent = 'Старт';
    }
  }
  function tick() {
    if (!timer || !timer.running) return;
    var left = Math.max(0, Math.round((timer.endAt - Date.now()) / 1000));
    if (left !== timer.left) {
      timer.left = left;
      $('timerCount').textContent = left;
      updateTimerBar(1 - left / timer.total);
    }
    if (left <= 0) nextStep();
  }
  function nextStep() {
    if (!timer) return;
    timer.i++;
    if (timer.i >= timer.steps.length) {
      var done = timer.onDone; stopTimer(true);
      $('timerPhase').textContent = 'Тренировка завершена!';
      $('timerCount').textContent = '✓';
      $('timerStart').textContent = 'Старт';
      updateTimerBar(1);
      beep(880, 0.5); beep(1180, 0.5);
      if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
      if (done) done();
      return;
    }
    var s = timer.steps[timer.i];
    timer.left = s.sec; timer.total = s.sec;
    timer.endAt = Date.now() + s.sec * 1000;
    renderTimerStep();
    updateTimerBar(0);
    beep(660, 0.12);
    if (navigator.vibrate && state.settings.vibe) navigator.vibrate(40);
  }
  function renderTimerStep() {
    if (!timer) return;
    var s = timer.steps[timer.i];
    $('timerEx').textContent = timer.title + ' — ' + s.ex;
    var ti = $('timerImg');
    if (ti) {
      var e2 = s.exId ? ex(s.exId) : null;
      if (e2 && e2.img) { ti.src = e2.img; ti.style.display = 'block'; }
      else { ti.removeAttribute('src'); ti.style.display = 'none'; }
    }
    $('timerPhase').textContent = s.phase;
    $('timerCount').textContent = s.sec;
    if (s.reps) $('timerRep').textContent = 'подход ' + s.set + '/' + s.sets + ' · повтор ' + s.rep + '/' + s.reps;
    else $('timerRep').textContent = '';
    $('timerStart').textContent = 'Старт';
  }
  function updateTimerBar(f) {
    if (!timer) { $('timerBar').style.width = '0%'; return; }
    $('timerBar').style.width = Math.max(0, Math.min(100, f * 100)) + '%';
  }

  $('timerStart').addEventListener('click', function () {
    if (!timer) { showView('program'); return; }
    startRunning();
  });
  $('timerPause').addEventListener('click', pauseTimer);
  $('timerNext').addEventListener('click', function () { if (timer) nextStep(); });
  $('timerStop').addEventListener('click', function () {
    stopTimer(false);
    $('timerCount').textContent = '--';
    $('timerRep').textContent = '';
    updateTimerBar(0);
  });

  function beep(freq, dur) {
    if (!state.settings.sound) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = freq; o.type = 'sine';
      g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.25, audioCtx.currentTime + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(); o.stop(audioCtx.currentTime + dur + 0.05);
    } catch (e) { }
  }

  /* ---------- Прогресс ---------- */
  function renderProgress() {
    var done = 0, dates = 0;
    Object.keys(state.days).forEach(function (k) { if (state.days[k]) done++; });
    Object.keys(state.dates).forEach(function (k) { if (state.dates[k]) dates++; });
    $('pgDone').textContent = done;
    $('pgStreak').textContent = streak();
    var pct = totalSessions() ? Math.round(doneSessions() / totalSessions() * 100) : 0;
    $('pgPct').textContent = pct + '%';

    var grid = $('grid'); grid.innerHTML = '';
    ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].forEach(function (d) {
      grid.appendChild(el('div', 'cell head', d));
    });
    var today = new Date();
    var start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 55);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    for (var i = 0; i < 56; i++) {
      var d = new Date(start.getTime() + i * 86400000);
      var k = todayKey(d);
      var cell = el('div', 'cell' + (state.dates[k] ? ' done' : ''), String(d.getDate()));
      if (d > today) cell.style.opacity = '.4';
      grid.appendChild(cell);
    }
    $('gridNote').textContent = 'Последние 8 недель. Цветная клетка — день, когда была отмечена тренировка. Сетка показывает календарные дни, отметки ведутся по дням недели программы.';

    var h = $('histList'); h.innerHTML = '';
    if (!state.history.length) h.appendChild(el('div', 'muted small', 'Записей пока нет.'));
    state.history.slice(0, 60).forEach(function (r) {
      var row = el('div', 'hist-row');
      var label = r.type === 'program' ? ('Программа: неделя ' + r.week + ', ' + DOW_FULL[r.dow]) : ('Свободно: ' + (ex(r.ex) ? ex(r.ex).name : r.ex));
      row.innerHTML = '<span>' + esc(r.date) + '</span><span class="muted">' + esc(label) + '</span>';
      h.appendChild(row);
    });
  }

  /* ---------- Экспорт / импорт ---------- */
  $('expBtn').addEventListener('click', function () {
    var payload = { app: 'kegel-trainer', version: 1, exportedAt: new Date().toISOString(), settings: state.settings, days: state.days, dates: state.dates, history: state.history };
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = 'kegel-progress-' + todayKey() + '.json';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  });
  $('impBtn').addEventListener('click', function () { $('impFile').click(); });
  $('impFile').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var p = JSON.parse(r.result);
        if (!p || typeof p !== 'object') throw new Error('bad');
        if (p.settings) state.settings = Object.assign({}, DEFAULT_SETTINGS, p.settings);
        if (p.days) state.days = p.days;
        if (p.dates) state.dates = p.dates;
        if (Array.isArray(p.history)) state.history = p.history;
        save(); applyTheme(); renderAll();
        alert('Данные импортированы.');
      } catch (err) {
        alert('Не удалось прочитать файл: ожидается JSON с данными прогресса.');
      }
    };
    r.readAsText(f);
    e.target.value = '';
  });

  /* ---------- Сброс ---------- */
  $('resetBtn').addEventListener('click', function () {
    if (!confirm('Сбросить весь прогресс и отметки? Действие необратимо.')) return;
    if (!confirm('Точно сбросить? Рекомендуем сначала сохранить копию (кнопка «Экспорт JSON»).')) return;
    state.days = {}; state.dates = {}; state.history = [];
    save(); renderAll();
  });

  /* ---------- Настройки (форма) ---------- */
  var dowSel = $('setDow');
  DOW_FULL.forEach(function (d, i) {
    var o = document.createElement('option'); o.value = String(i); o.textContent = d; dowSel.appendChild(o);
  });
  function syncSettings() {
    $('setProg').value = state.settings.program;
    dowSel.value = String(state.settings.dow);
    $('setTempo').value = state.settings.tempo;
    $('setSound').checked = !!state.settings.sound;
    $('setVibe').checked = !!state.settings.vibe;
    $('setDark').checked = document.documentElement.getAttribute('data-theme') === 'dark';
  }
  $('setProg').addEventListener('change', function (e) { state.settings.program = e.target.value; state.settings.week = 1; save(); renderProgram(); });
  dowSel.addEventListener('change', function (e) { state.settings.dow = +e.target.value; save(); });
  $('setTempo').addEventListener('change', function (e) { state.settings.tempo = e.target.value; save(); });
  $('setSound').addEventListener('change', function (e) { state.settings.sound = e.target.checked; save(); if (e.target.checked) beep(700, 0.15); });
  $('setVibe').addEventListener('change', function (e) { state.settings.vibe = e.target.checked; save(); if (e.target.checked && navigator.vibrate) navigator.vibrate(40); });
  $('setDark').addEventListener('change', function (e) { state.settings.dark = e.target.checked; save(); applyTheme(); });

  /* ---------- Справка ---------- */
  var HELP = [
    ['Что тренирует этот тренажёр', '<p>Мышцы тазового дна — «гамбар» из мышц, которые удерживают органы малого таза. Программа построена на двух типах работы: <b>длинные удержания</b> (выносливость) и <b>быстрые сокращения</b> (реакция на нагрузку).</p>'],
    ['Техника сжатия', '<ul><li>Представьте, что сдерживаете мочеиспускание или сдерживаете газы — без натуживания вниз.</li><li>Сжимайте мягко и «подтягивайте вверх и внутрь».</li><li>Ягодицы, бёдра и пресс остаются расслабленными.</li><li>Не задерживайте дыхание: выдох на усилие.</li><li>После каждого сжатия — полное расслабление. Расслабление часть повторения.</li></ul>'],
    ['Дыхание', '<ul><li>Вдох 4 с — живот наполняется.</li><li>Выдох 6 с — живот мягко опускается, на выдохе можно сжимать.</li><li>Если трудно считать — считайте вслух.</li></ul>'],
    ['Положение тела', '<p>Первые недели — лёжа на спине, затем сидя, затем стоя. Чем выше положение, тем больше работает тазовое дно.</p>'],
    ['Когда упражнения делать не стоит', '<ul><li>При острой боли в области таза.</li><li>Если болезненна интимная жизнь или введение.</li><li>Если после упражнений появляется боль, жжение или ухудшение симптомов.</li><li>При беременности — только с разрешения врача.</li><li>После родов — сначала консультация специалиста по восстановлению тазового дна.</li></ul>'],
    ['Частые ошибки', '<ul><li>Сжимать ягодицы и бёдра вместо тазового дна.</li><li>Задерживать дыхание.</li><li>Толкать вниз вместо подъёма вверх.</li><li>Не отпускать мышцы до конца — отдых так же важен, как сжатие.</li><li>Проверять упражнение, останавливая мочеиспускание: это разовая проверка, а не тренировка.</li><li>Слишком быстро переходить к сложным упражнениям.</li></ul>'],
    ['Как заниматься', '<ul><li>4 полных сессии в неделю, 2 лёгких и 1 день отдыха.</li><li>Одна сессия занимает 5–12 минут.</li><li>Прогресс: переходите к следующей неделе, когда последнее повторение остаётся чистым и уверенным.</li><li>Пропуск дня — нормально. Пропуск четырёх дней подряд — повторите неделю.</li></ul>'],
    ['Про счётчик прогресса', '<p>Отметка «Начать» завершает день, когда тренировка пройдена полностью. Прогресс хранится только на этом телефоне. Для переноса на другой телефон используйте «Экспорт JSON» и «Импорт JSON».</p>']
  ];
  function renderHelp() {
    var box = $('helpBody'); box.innerHTML = '';
    HELP.forEach(function (h) {
      box.appendChild(el('h3', '', esc(h[0])));
      var d = el('div', 'ex-desc', h[1]);
      box.appendChild(d);
    });
  }

  /* ---------- Инициализация ---------- */
  function renderAll() {
    applyTheme(); syncSettings(); renderProgram(); renderCatalog(); renderQuick(); renderProgress(); renderHelp(); updateStats();
  }
  document.addEventListener('DOMContentLoaded', function () { renderAll(); });
  if (document.readyState !== 'loading') renderAll();

  $('verLine').textContent = 'Тазовое дно — Тренажёр Кегеля · офлайн-версия 1.0';

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('sw.js').catch(function () { });
    });
  }
})();
