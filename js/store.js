// Progress and settings, persisted in localStorage. Everything stays on the device.
const KEY = 'cqlacademy:v1';

const blank = () => ({
  completed: {}, // lessonId -> ISO time
  quiz: {}, // lessonId -> { best, last, total }
  cards: {}, // cardId -> { box: 1..5, due: epoch ms }
  exams: [], // [{ at, score, total, scope }]
  days: [], // 'YYYY-MM-DD' active days
  scroll: {}, // lessonId -> 0..1
  last: null, // last lesson id
  settings: { theme: 'system', textSize: 'm' },
});

// Storage backends, best first: localStorage (hosted / PWA), window.storage (claude.ai artifacts,
// async), then memory only (sandboxes without storage: progress lasts until the page closes).
const backend = (() => {
  try {
    localStorage.setItem('__cqla', '1');
    localStorage.removeItem('__cqla');
    return 'local';
  } catch {}
  try {
    if (window.storage && typeof window.storage.get === 'function' && typeof window.storage.set === 'function') return 'artifact';
  } catch {}
  return 'memory';
})();

const merge = (s) =>
  s && typeof s === 'object' ? { ...blank(), ...s, settings: { ...blank().settings, ...(s.settings || {}) } } : blank();

let state = backend === 'local' ? (() => { try { return merge(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return blank(); } })() : blank();

/** Resolves once saved progress is loaded (immediately unless the backend is async). */
export const ready =
  backend === 'artifact'
    ? Promise.resolve()
        .then(() => window.storage.get(KEY))
        .then((r) => {
          const raw = r && (typeof r === 'string' ? r : r.value);
          if (raw) state = merge(JSON.parse(raw));
        })
        .catch(() => {})
    : Promise.resolve();

let pending = null;
function save() {
  if (backend === 'local') {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {}
  } else if (backend === 'artifact') {
    clearTimeout(pending);
    pending = setTimeout(() => {
      try { Promise.resolve(window.storage.set(KEY, JSON.stringify(state))).catch(() => {}); } catch {}
    }, 250);
  }
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const store = {
  backend,
  get: () => state,
  touch() {
    const t = today();
    if (!state.days.includes(t)) {
      state.days.push(t);
      state.days = state.days.slice(-400);
      save();
    }
  },
  complete(id) {
    if (!state.completed[id]) state.completed[id] = new Date().toISOString();
    this.touch();
    save();
  },
  uncomplete(id) {
    delete state.completed[id];
    save();
  },
  isDone: (id) => !!state.completed[id],
  saveQuiz(id, score, total) {
    const prev = state.quiz[id];
    state.quiz[id] = { best: Math.max(prev?.best ?? 0, score), last: score, total };
    this.touch();
    save();
  },
  setLast(id) {
    state.last = id;
    save();
  },
  setScroll(id, pct) {
    state.scroll[id] = Math.round(pct * 100) / 100;
    save();
  },
  card: (id) => state.cards[id] || { box: 0, due: 0 },
  gradeCard(id, good) {
    const intervals = [0, 1, 3, 7, 16, 35]; // days until due again, by box
    const c = state.cards[id] || { box: 0, due: 0 };
    const box = good ? Math.min(5, Math.max(1, c.box + 1)) : 1;
    state.cards[id] = { box, due: Date.now() + (good ? intervals[box] : 0) * 864e5 - (good ? 36e5 : 0) };
    this.touch();
    save();
  },
  saveExam(score, total, scope) {
    state.exams.push({ at: new Date().toISOString(), score, total, scope });
    state.exams = state.exams.slice(-50);
    this.touch();
    save();
  },
  setting(k, v) {
    state.settings[k] = v;
    save();
  },
  streak() {
    const set = new Set(state.days);
    let n = 0;
    const d = new Date();
    const key = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
    if (!set.has(key(d))) d.setDate(d.getDate() - 1); // today not done yet: streak still counts through yesterday
    while (set.has(key(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  },
  activeOn: (dayKey) => state.days.includes(dayKey),
  reset() {
    const settings = state.settings;
    state = blank();
    state.settings = settings;
    save();
  },
  export: () => JSON.stringify(state, null, 2),
};
