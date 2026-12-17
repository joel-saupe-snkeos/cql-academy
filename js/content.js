// Loads course content (JSON + Markdown) and memoizes it. The service worker keeps it available offline.
// The single-file build embeds every content file in <script type="application/json" id="cql-content">.
const memo = new Map();
const EMBED = (() => {
  try {
    const el = document.getElementById('cql-content');
    return el ? JSON.parse(el.textContent) : null;
  } catch {
    return null;
  }
})();

async function get(path, type = 'text') {
  if (memo.has(path)) return memo.get(path);
  if (EMBED && Object.prototype.hasOwnProperty.call(EMBED, path)) {
    const v = Promise.resolve(type === 'json' ? JSON.parse(EMBED[path]) : EMBED[path]);
    memo.set(path, v);
    return v;
  }
  const p = fetch(path, { cache: 'no-cache' })
    .then((r) => {
      if (!r.ok) throw new Error(`${path}: ${r.status}`);
      return type === 'json' ? r.json() : r.text();
    })
    .catch((e) => {
      memo.delete(path);
      throw e;
    });
  memo.set(path, p);
  return p;
}

export async function course() {
  const c = await get('content/course.json', 'json');
  if (!c._flat) {
    const flat = [];
    for (const t of c.tracks) t.lessons.forEach((l, i) => flat.push({ ...l, track: t, index: i, number: i + 1 }));
    flat.forEach((l, i) => { l.prev = flat[i - 1] || null; l.next = flat[i + 1] || null; });
    c._flat = flat;
    c._byId = new Map(flat.map((l) => [l.id, l]));
  }
  return c;
}

export const lessonText = (id) => get(`content/lessons/${id}.md`);

export async function allLessons() {
  const c = await course();
  const texts = await Promise.all(c._flat.map((l) => lessonText(l.id).catch(() => '')));
  return c._flat.map((l, i) => ({ lesson: l, text: texts[i] }));
}

const hash = (s) => {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
};

export async function cards() {
  const c = await course();
  const decks = await Promise.all((c.cards || []).map((p) => get(`content/${p}`, 'json').catch(() => [])));
  const seen = new Set();
  const out = [];
  for (const card of decks.flat()) {
    if (!card || !card.q || !card.a) continue;
    const id = hash(card.q);
    if (seen.has(id)) continue;
    seen.add(id);
    const l = c._byId.get(card.lesson);
    out.push({ ...card, id, track: l ? l.track.id : 'crash' });
  }
  return out;
}

export const glossary = () => get('content/glossary.json', 'json');
export const cheatsheet = () => get('content/cheatsheet.md');
export const resources = () => get('content/resources.md');
