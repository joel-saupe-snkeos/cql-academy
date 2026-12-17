// CQL Academy: hash router and views.
import { store, ready } from './store.js';
import { course, lessonText, allLessons, cards, glossary, cheatsheet, resources } from './content.js';
import { render, inline, searchSections, stripInline, codeBlock } from './md.js';
import { esc } from './highlight.js';
import { mountQuiz, questionHtml, wireQuestion } from './quiz.js';
import { renderLab } from './lab.js';

const $ = (sel, root = document) => root.querySelector(sel);
const view = $('#view');
const titleEl = $('#title');
const backBtn = $('#back');
const actionsEl = $('#actions');
const appbar = $('#appbar');
const bar = $('#progressbar');
const sheet = $('#sheet');

const inFrame = (() => { try { return window.self !== window.top; } catch { return true; } })();
const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let installPrompt = null;

const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
const spinner = '<div class="spinner" role="progressbar" aria-label="Loading"></div>';

// ------------------------------------------------------------------ chrome helpers

let cleanups = [];
const onCleanup = (fn) => cleanups.push(fn);
let navCount = 0;

function chrome({ title = 'CQL Academy', tab = null, back = null, actions = '' } = {}) {
  titleEl.textContent = title;
  backBtn.hidden = !back;
  backBtn.dataset.fallback = back || '';
  actionsEl.innerHTML = actions;
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.tab === tab));
}

backBtn.addEventListener('click', () => {
  if (navCount > 1) history.back();
  else location.hash = backBtn.dataset.fallback || '#/';
});

let toastTimer = null;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

function openSheet(html, onClick) {
  sheet.innerHTML = `<div class="sheet-panel" role="dialog" aria-modal="true"><div class="sheet-grip"></div>${html}</div>`;
  sheet.hidden = false;
  sheet.onclick = (e) => {
    if (e.target === sheet) closeSheet();
    else onClick?.(e);
  };
}
function closeSheet() {
  sheet.hidden = true;
  sheet.innerHTML = '';
}

function ring(pct, size = 64, stroke = 7, color = '#fff', track = 'rgba(255,255,255,.25)') {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return `<div class="ring" style="width:${size}px;height:${size}px"><svg viewBox="0 0 ${size} ${size}" style="width:${size}px;height:${size}px">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${stroke}"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}"/></svg><div class="ring-label">${pct}%</div></div>`;
}

function scrollToId(id) {
  const el = id && document.getElementById(id);
  if (el) el.scrollIntoView({ block: 'start' });
}

function tocSheet(headings) {
  const html =
    `<h3>Contents</h3><nav class="toc">` +
    headings.map((h) => `<a href="#" data-target="${h.id}" class="${h.level === 3 ? 'sub' : ''}">${esc(h.text)}</a>`).join('') +
    `</nav>`;
  openSheet(html, (e) => {
    const a = e.target.closest('[data-target]');
    if (!a) return;
    e.preventDefault();
    closeSheet();
    scrollToId(a.dataset.target);
  });
}

const ICON_TOC = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h10M4 18h13" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>';
const ICON_SEARCH = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 20l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

// ------------------------------------------------------------------ global events

document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'reveal') {
    const ans = btn.parentElement.querySelector('.reveal-answer');
    ans.hidden = false;
    btn.remove();
  } else if (action === 'wrap') {
    btn.closest('.codeblock').classList.toggle('wrap');
  } else if (action === 'copy') {
    const text = btn.closest('.codeblock').querySelector('pre').innerText;
    let ok = false;
    try {
      await navigator.clipboard.writeText(text);
      ok = true;
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { ok = document.execCommand('copy'); } catch {}
      ta.remove();
    }
    toast(ok ? 'Copied' : 'Copy not allowed here');
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !sheet.hidden) closeSheet();
});

window.addEventListener('scroll', () => appbar.classList.toggle('scrolled', window.scrollY > 4), { passive: true });

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  document.querySelectorAll('[data-install-slot]').forEach((el) => (el.innerHTML = installHtml()));
});

function installHtml() {
  if (isStandalone()) return '<span class="chip good">Installed ✓</span>';
  if (inFrame) return '<span class="muted small">Not available inside an embedded view. Open the hosted app to install it.</span>';
  if (installPrompt) return '<button type="button" class="btn small primary" data-install>Install app</button>';
  if (isIOS) return '<span class="muted small">In Safari tap <b>Share</b> → <b>Add to Home Screen</b>.</span>';
  return '<span class="muted small">Use your browser menu → <b>Install app</b> / <b>Add to Home screen</b>.</span>';
}

document.addEventListener('click', async (e) => {
  if (!e.target.closest('[data-install]') || !installPrompt) return;
  installPrompt.prompt();
  const choice = await installPrompt.userChoice.catch(() => null);
  installPrompt = null;
  if (choice?.outcome === 'accepted') toast('Installed 🎉');
  document.querySelectorAll('[data-install-slot]').forEach((el) => (el.innerHTML = installHtml()));
});

// ------------------------------------------------------------------ views: Learn

function lessonItem(l) {
  const st = store.get();
  const done = !!st.completed[l.id];
  const q = st.quiz[l.id];
  return `<a class="lesson-item ${done ? 'done' : ''}" href="#/lesson/${l.id}">
    <div class="lesson-num">${done ? '✓' : l.number}</div>
    <div class="grow"><h3>${esc(l.title)}</h3><p>${esc(l.summary)}</p>
      <div class="lesson-meta"><span class="chip">⏱ ${l.minutes} min</span>${q ? `<span class="chip ${q.best === q.total ? 'good' : 'accent'}">Quiz ${q.best}/${q.total}</span>` : ''}</div>
    </div></a>`;
}

async function viewHome() {
  chrome({ tab: 'learn', actions: `<a class="icon-btn" href="#/reference" aria-label="Search">${ICON_SEARCH}</a>` });
  const c = await course();
  const st = store.get();
  const total = c._flat.length;
  const doneCount = c._flat.filter((l) => st.completed[l.id]).length;
  const pct = Math.round((doneCount / total) * 100);
  const last = st.last && c._byId.get(st.last);
  const next = last && !st.completed[last.id] ? last : c._flat.find((l) => !st.completed[l.id]);
  const resume = next && (st.scroll[next.id] || 0) > 0.05 && !st.completed[next.id];
  const streak = store.streak();
  const showInstall = !inFrame && /^https?:$/.test(location.protocol) && !isStandalone() && !st.settings.hideInstall;

  view.innerHTML = `
    <section class="hero">
      <div class="hero-code" aria-hidden="true">define "Numerator":\n  exists [Observation: "HbA1c"] O\n    where O.effective during\n      "Measurement Period"</div>
      <h1>CQL Academy</h1>
      <p>Learn FHIR Clinical Quality Language, from your first <code style="background:rgba(255,255,255,.18);color:#fff;border-radius:6px;padding:0 4px">define</code> to production measures.</p>
      <div class="hero-row">
        ${ring(pct)}
        <div class="grow">
          <div style="font-weight:700">${doneCount} of ${total} lessons</div>
          <div style="opacity:.85;font-size:14px">${streak ? `🔥 ${plural(streak, 'day')} streak` : 'Start a streak today'}</div>
        </div>
      </div>
      ${next ? `<a class="btn primary block" style="margin-top:16px" href="#/lesson/${next.id}${resume ? '?resume=1' : ''}">${doneCount ? (resume ? 'Resume' : 'Continue') : 'Start'}: ${esc(next.title)} →</a>` : `<a class="btn primary block" style="margin-top:16px" href="#/exam">🎓 All done! Take the final exam →</a>`}
    </section>
    ${showInstall ? `<div class="card row" style="margin-top:12px"><div class="grow"><b>Take it offline</b><div class="small muted">Install CQL Academy to your home screen.</div><div data-install-slot style="margin-top:6px">${installHtml()}</div></div><button type="button" class="icon-btn" data-hide-install aria-label="Dismiss">✕</button></div>` : ''}
    ${c.tracks
      .map((t) => {
        const d = t.lessons.filter((l) => st.completed[l.id]).length;
        return `<div class="track-${t.id}">
          <div class="section-title"><span>${esc(t.title)}</span><span>${d}/${t.lessons.length}</span></div>
          <p class="muted small" style="margin:-4px 0 12px">${esc(t.subtitle)}</p>
          <div class="lesson-list">${c._flat.filter((l) => l.track.id === t.id).map(lessonItem).join('')}</div>
        </div>`;
      })
      .join('')}
    <div class="section-title"><span>Practice</span></div>
    <div class="tile-grid">
      <a class="tile" href="#/cards"><span class="tile-icon">🃏</span><h3>Flashcards</h3><p>Spaced repetition for syntax and semantics.</p></a>
      <a class="tile" href="#/lab"><span class="tile-icon">⏱️</span><h3>Timing Lab</h3><p>Play with interval operators.</p></a>
    </div>`;
  view.querySelector('[data-hide-install]')?.addEventListener('click', (e) => {
    store.setting('hideInstall', true);
    e.target.closest('.card').remove();
  });
}

async function viewLesson(m, params, token) {
  const c = await course();
  const l = c._byId.get(m[1]);
  if (!l) return notFound();
  let headings = [];
  chrome({ title: l.track.title, tab: 'learn', back: '#/', actions: `<button type="button" class="icon-btn" data-toc aria-label="Contents">${ICON_TOC}</button>` });
  actionsEl.querySelector('[data-toc]').addEventListener('click', () => tocSheet(headings));
  view.innerHTML = spinner;
  let text;
  try {
    text = await lessonText(l.id);
  } catch {
    view.innerHTML = `<div class="empty">This lesson couldn't be loaded. Check your connection and try again.</div>`;
    return;
  }
  if (token !== navToken) return;

  const doc = render(text);
  headings = doc.headings.filter((h) => h.level === 2);
  view.classList.add(`track-${l.track.id}`);
  const st = store.get();

  const foot = () => {
    const done = store.isDone(l.id);
    const nextLink = l.next
      ? `<a class="btn ${done ? 'primary' : ''} block" href="#/lesson/${l.next.id}">Next: ${esc(l.next.title)} →</a>`
      : `<a class="btn ${done ? 'primary' : ''} block" href="#/exam">🎓 Take the final exam →</a>`;
    return (
      (done
        ? `<div class="card row"><span style="font-size:22px">✅</span><div class="grow"><b>Lesson complete</b></div><button type="button" class="btn small ghost" data-undo>Undo</button></div>`
        : `<button type="button" class="btn primary block" data-complete>Mark lesson complete ✓</button>`) +
      nextLink +
      `<div class="pager">${l.prev ? `<a href="#/lesson/${l.prev.id}"><span class="muted">← Previous</span>${esc(l.prev.title)}</a>` : '<span></span>'}<a href="#/" class="next"><span class="muted">Course</span>All lessons</a></div>`
    );
  };

  view.innerHTML = `
    <header class="lesson-head">
      <div class="kicker">${esc(l.track.title)} · Lesson ${l.number} of ${l.track.lessons.length}</div>
      <h1>${esc(l.title)}</h1>
      <div class="lesson-meta"><span class="chip">⏱ ${l.minutes} min read</span>${headings.length ? `<button type="button" class="chip" data-toc2 style="border:0;cursor:pointer">☰ ${plural(headings.length, 'section')}</button>` : ''}</div>
    </header>
    <article class="prose">${doc.html}</article>
    <div class="lesson-foot" data-foot>${foot()}</div>`;

  view.querySelector('[data-toc2]')?.addEventListener('click', () => tocSheet(headings));

  const wireFoot = () => {
    const f = view.querySelector('[data-foot]');
    f.innerHTML = foot();
    f.querySelector('[data-complete]')?.addEventListener('click', () => {
      store.complete(l.id);
      toast('Lesson complete ✓');
      wireFoot();
    });
    f.querySelector('[data-undo]')?.addEventListener('click', () => {
      store.uncomplete(l.id);
      wireFoot();
    });
  };
  wireFoot();

  view.querySelectorAll('.quiz-mount').forEach((el) =>
    mountQuiz(el, doc.quizzes[Number(el.dataset.quiz)], {
      best: st.quiz[l.id],
      onDone: (score, total) => {
        store.saveQuiz(l.id, score, total);
        if (!store.isDone(l.id) && score / total >= 0.5) {
          store.complete(l.id);
          toast('Lesson complete ✓');
          wireFoot();
        }
      },
    }),
  );

  store.setLast(l.id);
  store.touch();

  // Position: a section link, a resume, or the top.
  if (params.get('s')) requestAnimationFrame(() => scrollToId(params.get('s')));
  else if (params.get('resume')) {
    const pct = st.scroll[l.id] || 0;
    requestAnimationFrame(() => window.scrollTo(0, pct * (document.documentElement.scrollHeight - innerHeight)));
  }

  // Reading progress, title swap, and hiding the tab bar while scrolling down.
  const h1 = view.querySelector('.lesson-head h1');
  let lastY = window.scrollY;
  let saveTimer = null;
  const onScroll = () => {
    const max = document.documentElement.scrollHeight - innerHeight;
    const pct = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    bar.style.width = `${pct * 100}%`;
    titleEl.textContent = window.scrollY > h1.offsetTop + h1.offsetHeight ? l.title : l.track.title;
    const y = window.scrollY;
    if (Math.abs(y - lastY) > 8) {
      document.body.classList.toggle('immersive', y > lastY && y > 200 && pct < 0.98);
      lastY = y;
    }
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => store.setScroll(l.id, pct), 400);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  onCleanup(() => {
    window.removeEventListener('scroll', onScroll);
    clearTimeout(saveTimer);
    bar.style.width = '0';
    document.body.classList.remove('immersive');
  });
}

// ------------------------------------------------------------------ views: Practice

async function viewPractice() {
  chrome({ title: 'Practice', tab: 'practice' });
  const [all, c] = await Promise.all([cards(), course()]);
  const now = Date.now();
  const due = all.filter((k) => store.card(k.id).due <= now).length;
  const exams = store.get().exams;
  const best = exams.length ? Math.max(...exams.map((x) => Math.round((x.score / x.total) * 100))) : null;
  view.innerHTML = `
    <h1 class="page-title">Practice</h1>
    <p class="page-sub">Quiz yourself on what you've read. Recall sticks better than re-reading.</p>
    <div class="tile-grid">
      <a class="tile" href="#/cards"><span class="tile-icon">🃏</span><h3>Flashcards</h3><p>${all.length} cards · <b>${due}</b> due now</p></a>
      <a class="tile" href="#/drills"><span class="tile-icon">🧠</span><h3>Predict the Result</h3><p>"What does this return?" questions from every lesson.</p></a>
      <a class="tile" href="#/lab"><span class="tile-icon">⏱️</span><h3>Timing Lab</h3><p>Drag intervals, see every operator.</p></a>
      <a class="tile" href="#/exam"><span class="tile-icon">🎓</span><h3>Exam Mode</h3><p>${best === null ? 'Mixed questions from every lesson.' : `Best score: <b>${best}%</b>`}</p></a>
    </div>
    <div class="section-title"><span>Quiz by lesson</span></div>
    <div class="stack">${c._flat
      .map((l) => {
        const q = store.get().quiz[l.id];
        return `<a class="search-hit row" href="#/lesson/${l.id}?s=key-takeaways"><div class="grow"><div class="where">${esc(l.track.title)} · ${l.number}</div><div class="what">${esc(l.title)}</div></div>${q ? `<span class="chip ${q.best === q.total ? 'good' : 'accent'}">${q.best}/${q.total}</span>` : '<span class="chip">Not taken</span>'}</a>`;
      })
      .join('')}</div>`;
}

async function viewCards(m, params) {
  const deck = params.get('deck') || 'due';
  chrome({ title: 'Flashcards', tab: 'practice', back: '#/practice' });
  const all = await cards();
  const c = await course();
  const now = Date.now();
  const pool = all.filter((k) =>
    deck === 'due' ? store.card(k.id).due <= now : deck === 'all' ? true : k.track === deck,
  );
  // Due deck: lowest boxes first (new and failed cards), then shuffle within the session.
  let queue = deck === 'due' ? shuffle(pool).sort((a, b) => store.card(a.id).box - store.card(b.id).box).slice(0, 25) : shuffle(pool);
  let flipped = false;
  let reviewed = 0;

  const boxes = () => {
    const counts = [0, 0, 0, 0, 0, 0];
    for (const k of all) counts[store.card(k.id).box]++;
    return `<div class="boxes">${['New', 'Box 1', 'Box 2', 'Box 3', 'Box 4', 'Mastered']
      .map((label, i) => (i === 0 ? '' : `<div><b>${i === 1 ? counts[0] + counts[1] : counts[i]}</b>${i === 1 ? 'Learning' : i === 5 ? 'Mastered' : label}</div>`))
      .join('')}</div>`;
  };

  const seg = `<div class="seg" role="tablist">${[['due', 'Due'], ['all', 'All'], ['crash', 'Crash'], ['deep', 'Deep']]
    .map(([k, label]) => `<button type="button" class="${k === deck ? 'on' : ''}" data-deck="${k}">${label}</button>`)
    .join('')}</div>`;

  const draw = () => {
    const card = queue[0];
    if (!card) {
      view.innerHTML = `${seg}${boxes()}<div class="empty"><div style="font-size:48px">🎉</div><h2>${reviewed ? `Reviewed ${plural(reviewed, 'card')}` : 'Nothing due'}</h2><p>${deck === 'due' ? 'All caught up. Come back tomorrow, or study the whole deck now.' : 'Deck finished.'}</p><a class="btn primary" href="#/cards?deck=all">Study all cards</a></div>`;
      return;
    }
    flipped = false;
    const l = c._byId.get(card.lesson);
    view.innerHTML = `
      ${seg}
      ${boxes()}
      <div class="row muted small" style="margin-top:8px"><span class="grow">${plural(queue.length, 'card')} left</span>${l ? `<a href="#/lesson/${l.id}">${esc(l.title)}</a>` : ''}</div>
      <div class="fc-wrap"><div class="fc" data-card tabindex="0" role="button" aria-label="Flip card">
        <div class="fc-face fc-front"><span class="fc-label">Question</span><div class="fc-text">${inline(card.q)}</div><span class="fc-hint">Tap to flip</span></div>
        <div class="fc-face fc-back"><span class="fc-label">Answer</span><div class="fc-text">${inline(card.a)}</div></div>
      </div></div>
      <div class="fc-actions" data-grade hidden>
        <button type="button" class="btn again" data-g="0">↺ Again</button>
        <button type="button" class="btn good" data-g="1">✓ Got it</button>
      </div>
      <button type="button" class="btn block" data-flip>Show answer</button>`;
    // Size the card to fit the longer face.
    const fc = view.querySelector('[data-card]');
    const h = Math.max(...[...fc.querySelectorAll('.fc-face')].map((f) => f.scrollHeight), 280);
    fc.style.minHeight = `${h}px`;
  };

  const flip = () => {
    const fc = view.querySelector('[data-card]');
    if (!fc) return;
    flipped = !flipped;
    fc.classList.toggle('flipped', flipped);
    view.querySelector('[data-grade]').hidden = false;
    view.querySelector('[data-flip]')?.remove();
  };
  const grade = (good) => {
    const card = queue.shift();
    store.gradeCard(card.id, good);
    reviewed++;
    if (!good) queue.splice(Math.min(queue.length, 3), 0, card); // see it again soon
    if (navigator.vibrate) navigator.vibrate(8);
    draw();
  };

  view.onclick = (e) => {
    const d = e.target.closest('[data-deck]');
    if (d) { location.hash = `#/cards?deck=${d.dataset.deck}`; return; }
    if (e.target.closest('a')) return;
    if (e.target.closest('[data-card]') || e.target.closest('[data-flip]')) { flip(); return; }
    const g = e.target.closest('[data-g]');
    if (g) grade(g.dataset.g === '1');
  };
  const onKey = (e) => {
    if (e.target.closest('input')) return;
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); flip(); }
    else if (flipped && (e.key === '1' || e.key === 'ArrowLeft')) grade(false);
    else if (flipped && (e.key === '2' || e.key === 'ArrowRight')) grade(true);
  };
  document.addEventListener('keydown', onKey);
  onCleanup(() => { document.removeEventListener('keydown', onKey); view.onclick = null; });
  draw();
}

function extractReveals(text) {
  const out = [];
  const re = /```reveal[^\n]*\n([\s\S]*?)\n```/g;
  let m;
  while ((m = re.exec(text))) {
    const title = (m[0].match(/^```reveal\s*(.*)$/m) || [])[1] || '';
    const body = m[1].split('\n');
    const sep = body.findIndex((l) => l.trim() === '---');
    if (sep <= 0) continue;
    const code = body.slice(0, sep).join('\n').trim();
    if (!code) continue;
    out.push({ title: title.trim(), code, answer: body.slice(sep + 1).join('\n') });
  }
  return out;
}

async function viewDrills() {
  chrome({ title: 'Predict the Result', tab: 'practice', back: '#/practice' });
  view.innerHTML = spinner;
  const lessons = await allLessons();
  const pool = [];
  for (const { lesson, text } of lessons) for (const r of extractReveals(text)) pool.push({ ...r, lesson });
  let queue = shuffle(pool);
  let n = 0;
  const draw = () => {
    if (!queue.length) queue = shuffle(pool);
    const d = queue.shift();
    n++;
    view.innerHTML = `
      <h1 class="page-title">Predict the Result</h1>
      <p class="page-sub">Work out the answer, then reveal it. ${pool.length} drills from across the course.</p>
      <div class="reveal" style="border-style:solid">
        <div class="reveal-title">🧠 ${inline(d.title || 'Predict the result')} <span class="grow"></span><span class="chip">#${n}</span></div>
        ${codeBlock(d.code, 'cql', '')}
        <button type="button" class="btn small reveal-btn" data-action="reveal">Show answer</button>
        <div class="reveal-answer prose" hidden>${render(d.answer).html}<p class="small muted">From <a href="#/lesson/${d.lesson.id}">${esc(d.lesson.title)}</a></p></div>
      </div>
      <button type="button" class="btn primary block" data-next>Next drill →</button>`;
    view.querySelector('[data-next]').addEventListener('click', () => { draw(); window.scrollTo(0, 0); });
  };
  if (!pool.length) view.innerHTML = '<div class="empty">No drills yet.</div>';
  else draw();
}

async function viewLab() {
  chrome({ title: 'Timing Lab', tab: 'practice', back: '#/practice' });
  renderLab(view);
}

async function viewExam() {
  chrome({ title: 'Exam Mode', tab: 'practice', back: '#/practice' });
  let scope = 'all';
  let size = 15;

  const setup = () => {
    const exams = store.get().exams.slice().reverse();
    view.innerHTML = `
      <h1 class="page-title">Exam Mode</h1>
      <p class="page-sub">Random questions from all the lesson quizzes, one at a time.</p>
      <div class="card stack">
        <div><div class="small muted" style="margin-bottom:6px;font-weight:650">Scope</div>
          <div class="seg" data-seg="scope">${[['all', 'Everything'], ['crash', 'Crash Course'], ['deep', 'Deep Dives']].map(([k, t]) => `<button type="button" data-v="${k}" class="${k === scope ? 'on' : ''}">${t}</button>`).join('')}</div></div>
        <div><div class="small muted" style="margin-bottom:6px;font-weight:650">Questions</div>
          <div class="seg" data-seg="size">${[10, 15, 25, 40].map((k) => `<button type="button" data-v="${k}" class="${k === size ? 'on' : ''}">${k}</button>`).join('')}</div></div>
        <button type="button" class="btn primary block" data-start>Start exam</button>
      </div>
      ${exams.length ? `<div class="section-title"><span>History</span></div><div class="card">${exams.slice(0, 10).map((x) => `<div class="setting"><span>${new Date(x.at).toLocaleDateString()} · ${esc(x.scope)}</span><b>${x.score}/${x.total} (${Math.round((x.score / x.total) * 100)}%)</b></div>`).join('')}</div>` : ''}`;
    view.querySelectorAll('[data-seg] button').forEach((b) =>
      b.addEventListener('click', () => {
        const segName = b.closest('[data-seg]').dataset.seg;
        if (segName === 'scope') scope = b.dataset.v;
        else size = Number(b.dataset.v);
        setup();
      }),
    );
    view.querySelector('[data-start]').addEventListener('click', start);
  };

  const start = async () => {
    view.innerHTML = spinner;
    const lessons = await allLessons();
    const pool = [];
    for (const { lesson, text } of lessons) {
      if (scope !== 'all' && lesson.track.id !== scope) continue;
      for (const quiz of render(text).quizzes) for (const q of quiz) pool.push({ ...q, lesson });
    }
    const qs = shuffle(pool).slice(0, size);
    if (!qs.length) { view.innerHTML = '<div class="empty">No questions available yet.</div>'; return; }
    let i = 0;
    let score = 0;
    const missed = [];
    const next = () => {
      if (i >= qs.length) return results();
      const q = qs[i];
      view.innerHTML = `
        <div class="exam-progress"><span>${i + 1}/${qs.length}</span><div class="bar"><i style="width:${(i / qs.length) * 100}%"></i></div><span>✓ ${score}</span></div>
        <div class="q-card">${questionHtml(q, i + 1, qs.length)}</div>
        <div class="small muted" style="margin-bottom:12px">From <a href="#/lesson/${q.lesson.id}">${esc(q.lesson.title)}</a></div>
        <button type="button" class="btn primary block" data-next hidden>${i + 1 === qs.length ? 'See results' : 'Next question →'}</button>`;
      wireQuestion(view.querySelector('.q-card'), q, (ok, pick) => {
        if (ok) score++;
        else missed.push({ q, pick });
        view.querySelector('[data-next]').hidden = false;
      });
      view.querySelector('[data-next]').addEventListener('click', () => { i++; next(); window.scrollTo(0, 0); });
    };
    const results = () => {
      const pct = Math.round((score / qs.length) * 100);
      store.saveExam(score, qs.length, scope === 'all' ? 'Everything' : scope === 'crash' ? 'Crash Course' : 'Deep Dives');
      view.innerHTML = `
        <div class="card q-result" style="margin-top:12px">${ring(pct, 96, 9, 'var(--accent)', 'var(--bg-sunk)').replace('ring-label', 'ring-label" style="font-size:20px')}
          <div class="big" style="margin-top:8px">${score}/${qs.length}</div>
          <p>${pct >= 90 ? 'Excellent.' : pct >= 75 ? 'Solid, with a few gaps to close.' : pct >= 50 ? 'Decent base. Review the misses below.' : 'Worth revisiting the lessons below.'}</p>
          <div class="row" style="justify-content:center"><button type="button" class="btn primary" data-again>New exam</button><a class="btn" href="#/practice">Done</a></div>
        </div>
        ${missed.length ? `<div class="section-title"><span>Review your misses</span></div><div class="card">${missed
          .map(({ q }) => `<div class="review-item"><div class="q">${inline(q.q)}</div>${q.code ? codeBlock(q.code, 'cql', '') : ''}<div>✅ ${inline(q.options.find((o) => o.correct)?.text || '')}</div>${q.explain ? `<div class="small muted prose" style="margin-top:4px">${render(q.explain).html}</div>` : ''}<a class="small" href="#/lesson/${q.lesson.id}">Review: ${esc(q.lesson.title)} →</a></div>`)
          .join('')}</div>` : ''}`;
      view.querySelector('[data-again]').addEventListener('click', setup);
      window.scrollTo(0, 0);
    };
    next();
  };
  setup();
}

// ------------------------------------------------------------------ views: Reference

let searchIndex = null;
async function buildIndex() {
  if (searchIndex) return searchIndex;
  const [lessons, gl, cs] = await Promise.all([allLessons(), glossary().catch(() => []), cheatsheet().catch(() => '')]);
  const idx = [];
  for (const { lesson, text } of lessons) {
    for (const s of searchSections(text)) {
      idx.push({
        title: s.heading || lesson.title,
        where: `${lesson.track.title} · ${lesson.title}`,
        text: s.text,
        href: `#/lesson/${lesson.id}${s.id ? `?s=${s.id}` : ''}`,
      });
    }
  }
  for (const g of gl) idx.push({ title: g.term, where: 'Glossary', text: stripInline(g.def), href: `#/glossary?q=${encodeURIComponent(g.term)}`, boost: 3 });
  for (const s of searchSections(cs)) if (s.heading) idx.push({ title: s.heading, where: 'Cheat sheet', text: s.text, href: `#/cheatsheet?s=${s.id}`, boost: 1 });
  searchIndex = idx.map((e) => ({ ...e, lt: e.title.toLowerCase(), lx: e.text.toLowerCase() }));
  return searchIndex;
}

function search(idx, q) {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  const hits = [];
  for (const e of idx) {
    let score = e.boost || 0;
    let all = true;
    for (const t of terms) {
      const inT = e.lt.includes(t);
      const inX = e.lx.includes(t);
      if (!inT && !inX) { all = false; break; }
      score += (inT ? 6 : 0) + (inX ? Math.min(4, e.lx.split(t).length - 1) : 0);
    }
    if (all) hits.push({ e, score });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 40).map((h) => h.e);
}

function snippet(text, terms) {
  const lx = text.toLowerCase();
  let at = -1;
  for (const t of terms) { at = lx.indexOf(t); if (at >= 0) break; }
  const start = Math.max(0, at - 50);
  let s = (start > 0 ? '…' : '') + text.slice(start, start + 150) + (start + 150 < text.length ? '…' : '');
  s = esc(s);
  for (const t of terms) s = s.replace(new RegExp(esc(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), (x) => `<mark>${x}</mark>`);
  return s;
}

async function viewReference(m, params) {
  chrome({ title: 'Reference', tab: 'reference' });
  view.innerHTML = `
    <h1 class="page-title">Reference</h1>
    <input type="search" placeholder="Search lessons, glossary, cheat sheet…" aria-label="Search" data-q autocomplete="off" enterkeyhint="search">
    <div data-results class="stack" style="margin-top:12px"></div>
    <div data-tiles>
      <div class="section-title"><span>Quick reference</span></div>
      <div class="tile-grid">
        <a class="tile" href="#/cheatsheet"><span class="tile-icon">📄</span><h3>Cheat Sheet</h3><p>Syntax and operators on one page.</p></a>
        <a class="tile" href="#/glossary"><span class="tile-icon">📚</span><h3>Glossary</h3><p>ELM, QI-Core, value sets and more.</p></a>
        <a class="tile" href="#/resources"><span class="tile-icon">🔗</span><h3>Resources</h3><p>Specs, IGs, tools and where to go next.</p></a>
        <a class="tile" href="#/lab"><span class="tile-icon">⏱️</span><h3>Timing Lab</h3><p>Interval operators, visualized.</p></a>
      </div>
    </div>`;
  const input = view.querySelector('[data-q]');
  const out = view.querySelector('[data-results]');
  const tiles = view.querySelector('[data-tiles]');
  let timer = null;
  const run = async () => {
    const q = input.value.trim();
    history.replaceState(null, '', q ? `#/reference?q=${encodeURIComponent(q)}` : '#/reference');
    if (!q) { out.innerHTML = ''; tiles.hidden = false; return; }
    tiles.hidden = true;
    if (!searchIndex) out.innerHTML = spinner;
    const idx = await buildIndex();
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = search(idx, q);
    out.innerHTML = hits.length
      ? hits.map((h) => `<a class="search-hit" href="${h.href}"><div class="where">${esc(h.where)}</div><div class="what">${esc(h.title)}</div><div class="snip">${snippet(h.text, terms)}</div></a>`).join('')
      : `<div class="empty">No results for “${esc(q)}”.</div>`;
  };
  input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 140); });
  if (params.get('q')) { input.value = params.get('q'); run(); }
  else if (!('ontouchstart' in window)) input.focus();
}

async function viewDoc(loader, title, params) {
  let headings = [];
  chrome({ title, tab: 'reference', back: '#/reference', actions: `<button type="button" class="icon-btn" data-toc aria-label="Contents">${ICON_TOC}</button>` });
  actionsEl.querySelector('[data-toc]').addEventListener('click', () => tocSheet(headings));
  view.innerHTML = spinner;
  const text = await loader().catch(() => null);
  if (text === null) { view.innerHTML = '<div class="empty">Couldn’t load this page.</div>'; return; }
  const doc = render(text);
  headings = doc.headings.filter((h) => h.level === 2);
  view.innerHTML = `<h1 class="page-title">${esc(title)}</h1><article class="prose">${doc.html}</article>`;
  if (params.get('s')) requestAnimationFrame(() => scrollToId(params.get('s')));
}

const viewCheatsheet = (m, params) => viewDoc(cheatsheet, 'Cheat Sheet', params);
const viewResources = (m, params) => viewDoc(resources, 'Resources', params);

async function viewGlossary(m, params) {
  chrome({ title: 'Glossary', tab: 'reference', back: '#/reference' });
  const [gl, c] = await Promise.all([glossary().catch(() => []), course()]);
  const terms = gl.slice().sort((a, b) => a.term.localeCompare(b.term, undefined, { sensitivity: 'base' }));
  view.innerHTML = `
    <h1 class="page-title">Glossary</h1>
    <input type="search" placeholder="Filter ${terms.length} terms…" data-f aria-label="Filter terms" autocomplete="off">
    <div data-list style="margin-top:8px"></div>`;
  const list = view.querySelector('[data-list]');
  const input = view.querySelector('[data-f]');
  const draw = () => {
    const f = input.value.trim().toLowerCase();
    const shown = terms.filter((t) => !f || t.term.toLowerCase().includes(f) || t.def.toLowerCase().includes(f));
    list.innerHTML = shown.length
      ? shown
          .map((t) => {
            const l = t.lesson && c._byId.get(t.lesson);
            return `<div class="gloss-item"><h3>${esc(t.term)}</h3><p>${inline(t.def)}</p>${l ? `<a class="small" href="#/lesson/${l.id}">Learn more: ${esc(l.title)} →</a>` : ''}</div>`;
          })
          .join('')
      : '<div class="empty">No matching terms.</div>';
  };
  input.addEventListener('input', draw);
  if (params.get('q')) input.value = params.get('q');
  draw();
}

// ------------------------------------------------------------------ views: Progress & settings

function applyTheme(theme) {
  const root = document.documentElement;
  if (theme === 'system') delete root.dataset.theme;
  else root.dataset.theme = theme;
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((m) => {
    const dark = m.media.includes('dark');
    m.content = theme === 'system' ? (dark ? '#0b1020' : '#f6f7fb') : theme === 'dark' ? '#0b1020' : '#f6f7fb';
  });
}

async function viewProgress() {
  chrome({ title: 'Progress', tab: 'progress' });
  const [c, all] = await Promise.all([course(), cards()]);
  const st = store.get();
  const done = c._flat.filter((l) => st.completed[l.id]).length;
  const quizzes = Object.values(st.quiz);
  const avg = quizzes.length ? Math.round((quizzes.reduce((s, q) => s + q.best / q.total, 0) / quizzes.length) * 100) : null;
  const mastered = all.filter((k) => store.card(k.id).box >= 4).length;
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    days.push({ label: d.toLocaleDateString(undefined, { weekday: 'narrow' }), on: store.activeOn(key) });
  }
  const s = st.settings;
  const storageNote =
    store.backend === 'local' ? 'Progress is saved in this browser on this device.'
    : store.backend === 'artifact' ? 'Progress is saved with this artifact.'
    : 'This view can’t store data, so progress resets when you close it.';

  view.innerHTML = `
    <h1 class="page-title">Progress</h1>
    <div class="stats">
      <div class="stat"><b>${done}/${c._flat.length}</b><span>Lessons done</span></div>
      <div class="stat"><b>${avg === null ? '–' : `${avg}%`}</b><span>Avg best quiz</span></div>
      <div class="stat"><b>${mastered}</b><span>Cards mastered</span></div>
      <div class="stat"><b>${store.streak()}🔥</b><span>Day streak</span></div>
    </div>
    <div class="card" style="margin-top:10px"><b>This week</b><div class="week">${days.map((d) => `<div><i class="${d.on ? 'on' : ''}"></i>${d.label}</div>`).join('')}</div></div>
    ${c.tracks
      .map((t) => {
        const d = t.lessons.filter((l) => st.completed[l.id]).length;
        return `<div class="section-title"><span>${esc(t.title)}</span><span>${d}/${t.lessons.length}</span></div>
          <div class="bar" style="margin-bottom:10px"><i style="width:${(d / t.lessons.length) * 100}%"></i></div>`;
      })
      .join('')}
    <div class="section-title"><span>Settings</span></div>
    <div class="card">
      <div class="setting"><span>Theme</span><div class="seg" data-set="theme">${[['system', 'Auto'], ['light', 'Light'], ['dark', 'Dark']].map(([k, t]) => `<button type="button" data-v="${k}" class="${s.theme === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div class="setting"><span>Text size</span><div class="seg" data-set="textSize">${[['s', 'S'], ['m', 'M'], ['l', 'L'], ['xl', 'XL']].map(([k, t]) => `<button type="button" data-v="${k}" class="${s.textSize === k ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div class="setting"><span>Install</span><div data-install-slot>${installHtml()}</div></div>
      <div class="setting"><div class="grow"><div>Your data</div><div class="small muted">${storageNote}</div></div></div>
      <div class="setting"><button type="button" class="btn small" data-export>Export progress</button><button type="button" class="btn small" data-reset style="color:var(--bad)">Reset progress</button></div>
    </div>
    <p class="muted small center" style="margin-top:24px">CQL Academy · ${c._flat.length} lessons · ${all.length} flashcards<br>Not affiliated with HL7. CQL and FHIR are trademarks of HL7 International.</p>`;

  view.querySelectorAll('[data-set] button').forEach((b) =>
    b.addEventListener('click', () => {
      const k = b.closest('[data-set]').dataset.set;
      store.setting(k, b.dataset.v);
      if (k === 'theme') applyTheme(b.dataset.v);
      if (k === 'textSize') document.documentElement.dataset.text = b.dataset.v;
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
    }),
  );
  view.querySelector('[data-export]').addEventListener('click', () => {
    const blob = new Blob([store.export()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'cql-academy-progress.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  view.querySelector('[data-reset]').addEventListener('click', () => {
    if (!confirm('Reset all lesson progress, quiz scores, flashcards and exam history? Settings are kept.')) return;
    store.reset();
    toast('Progress reset');
    viewProgress();
  });
}

function notFound() {
  chrome({ title: 'Not found', back: '#/' });
  view.innerHTML = `<div class="empty"><div style="font-size:48px">🤷</div><p>That page doesn’t exist.</p><a class="btn primary" href="#/">Go home</a></div>`;
}

// ------------------------------------------------------------------ router

const routes = [
  [/^\/?$/, viewHome],
  [/^\/lesson\/([\w-]+)$/, viewLesson],
  [/^\/practice$/, viewPractice],
  [/^\/cards$/, viewCards],
  [/^\/drills$/, viewDrills],
  [/^\/lab$/, viewLab],
  [/^\/exam$/, viewExam],
  [/^\/reference$/, viewReference],
  [/^\/cheatsheet$/, viewCheatsheet],
  [/^\/glossary$/, viewGlossary],
  [/^\/resources$/, viewResources],
  [/^\/progress$/, viewProgress],
];

let navToken = 0;
async function route() {
  const token = ++navToken;
  navCount++;
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  const params = new URLSearchParams(qs || '');
  cleanups.forEach((fn) => { try { fn(); } catch {} });
  cleanups = [];
  closeSheet();
  view.className = '';
  void view.offsetWidth;
  view.classList.add('enter');
  if (!params.get('s') && !params.get('resume')) window.scrollTo(0, 0);
  for (const [re, fn] of routes) {
    const m = path.match(re);
    if (m) {
      try {
        await fn(m, params, token);
      } catch (err) {
        console.error(err);
        if (token === navToken) view.innerHTML = `<div class="empty">Something went wrong loading this page.<br><small>${esc(err.message || err)}</small></div>`;
      }
      return;
    }
  }
  notFound();
}

window.addEventListener('hashchange', route);

ready.then(() => {
  const s = store.get().settings;
  applyTheme(s.theme || 'system');
  if (s.textSize) document.documentElement.dataset.text = s.textSize;
  route();
});

// PWA bits only when running as a top-level page (not inside an artifact/iframe sandbox).
if (!inFrame && /^https?:$/.test(location.protocol)) {
  const link = document.createElement('link');
  link.rel = 'manifest';
  link.href = 'manifest.webmanifest';
  document.head.appendChild(link);
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    });
  }
}
