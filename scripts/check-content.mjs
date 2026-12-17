// Validates course content against content/FORMAT.md: node scripts/check-content.mjs
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { render, parseQuiz } from '../js/md.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(path.join(root, p), 'utf8');
const course = JSON.parse(read('content/course.json'));
const ids = new Set(course.tracks.flatMap((t) => t.lessons.map((l) => l.id)));
let errors = 0;
const err = (where, msg) => { errors++; console.log(`✗ ${where}: ${msg}`); };

function checkLinks(where, text) {
  for (const m of text.matchAll(/\]\(#\/([^)\s]*)\)/g)) {
    const target = m[1].split('?')[0];
    const lesson = target.match(/^lesson\/([\w-]+)$/);
    if (lesson && !ids.has(lesson[1])) err(where, `link to unknown lesson ${lesson[1]}`);
    else if (!lesson && !['lab', 'cards', 'cheatsheet', 'glossary', 'resources', 'exam', 'drills', 'practice', 'reference', 'progress', ''].includes(target)) err(where, `unknown internal link #/${target}`);
  }
}

const rows = [];
for (const t of course.tracks) {
  for (const l of t.lessons) {
    const file = `content/lessons/${l.id}.md`;
    if (!existsSync(path.join(root, file))) { err(l.id, 'missing file'); continue; }
    const text = read(file);
    const lines = text.split('\n');

    // Fences
    const fenceLines = lines.map((x, i) => [x, i]).filter(([x]) => /^```/.test(x.trim()));
    if (fenceLines.length % 2) err(l.id, 'unbalanced code fences');
    const blocks = [];
    for (let i = 0; i + 1 < fenceLines.length; i += 2) {
      const [open, a] = fenceLines[i];
      const [close, b] = fenceLines[i + 1];
      if (close.trim() !== '```') err(l.id, `line ${b + 1}: expected closing fence, got "${close.trim()}" (nested fence?)`);
      const lang = open.trim().slice(3).trim().split(/\s+/)[0] || '';
      blocks.push({ lang, body: lines.slice(a + 1, b), start: a, end: b });
    }
    const quizzes = blocks.filter((b) => b.lang === 'quiz');
    if (quizzes.length !== 1) err(l.id, `expected exactly 1 quiz block, found ${quizzes.length}`);
    if (quizzes.length && lines.slice(quizzes[quizzes.length - 1].end + 1).some((x) => x.trim())) err(l.id, 'content after the quiz block');
    for (const b of blocks.filter((x) => x.lang === 'reveal')) {
      if (!b.body.some((x) => x.trim() === '---')) err(l.id, `reveal at line ${b.start + 1} has no --- separator`);
    }
    for (const b of blocks) if (!['cql', 'json', 'xml', 'text', 'bash', 'quiz', 'reveal', 'http', ''].includes(b.lang)) err(l.id, `unknown fence language "${b.lang}" at line ${b.start + 1}`);

    // Quiz questions
    let qCount = 0;
    for (const qb of quizzes) {
      const qs = parseQuiz(qb.body);
      const rawQs = qb.body.filter((x) => /^Q:/.test(x)).length;
      if (qs.length !== rawQs) err(l.id, `quiz has ${rawQs} Q: lines but ${qs.length} parsed questions`);
      qs.forEach((q, i) => {
        const correct = q.options.filter((o) => o.correct).length;
        if (correct !== 1) err(l.id, `quiz Q${i + 1} has ${correct} correct options`);
        if (q.options.length < 3) err(l.id, `quiz Q${i + 1} has only ${q.options.length} options`);
        if (!q.explain) err(l.id, `quiz Q${i + 1} has no explanation`);
      });
      qCount += qs.length;
    }

    // Tables and callouts outside fences
    const inFence = new Set();
    for (const b of blocks) for (let i = b.start; i <= b.end; i++) inFence.add(i);
    lines.forEach((x, i) => {
      if (inFence.has(i)) return;
      if (/^\s*\|/.test(x) && !/^\s*\|/.test(lines[i - 1] || '') && !/^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || '')) err(l.id, `line ${i + 1}: table without separator row`);
      const c = x.match(/^\s*>\s*\[!(\w+)\]/);
      if (c && !['NOTE', 'TIP', 'WARNING', 'KEY'].includes(c[1].toUpperCase())) err(l.id, `line ${i + 1}: unknown callout type ${c[1]}`);
      if (/^# /.test(x)) err(l.id, `line ${i + 1}: top-level # heading (title comes from course.json)`);
    });

    checkLinks(l.id, text);
    const doc = render(text);
    if (!doc.headings.some((h) => /key takeaways/i.test(h.text))) err(l.id, 'no "Key takeaways" section');
    const reveals = blocks.filter((b) => b.lang === 'reveal').length;
    if (reveals < 2) err(l.id, `only ${reveals} reveal block(s)`);
    const words = text.replace(/```[\s\S]*?```/g, ' ').split(/\s+/).filter(Boolean).length;
    rows.push({ id: l.id, words, sections: doc.headings.filter((h) => h.level === 2).length, reveals, quiz: qCount, code: blocks.filter((b) => b.lang === 'cql').length });
  }
}

// Cards, glossary, other docs
for (const p of course.cards || []) {
  const f = `content/${p}`;
  if (!existsSync(path.join(root, f))) { err(p, 'missing card file'); continue; }
  try {
    const cards = JSON.parse(read(f));
    cards.forEach((c, i) => {
      if (!c.q || !c.a) err(p, `card ${i} missing q/a`);
      if (!ids.has(c.lesson)) err(p, `card ${i} unknown lesson ${c.lesson}`);
    });
    rows.push({ id: p, words: cards.length, sections: '', reveals: '', quiz: '', code: '' });
  } catch (e) { err(p, `invalid JSON: ${e.message}`); }
}
try {
  const g = JSON.parse(read('content/glossary.json'));
  g.forEach((x, i) => { if (!x.term || !x.def) err('glossary', `entry ${i} incomplete`); if (x.lesson && !ids.has(x.lesson)) err('glossary', `${x.term}: unknown lesson ${x.lesson}`); });
} catch (e) { err('glossary', e.message); }
for (const f of ['content/cheatsheet.md', 'content/resources.md']) { checkLinks(f, read(f)); render(read(f)); }

console.table(rows);
console.log(errors ? `\n${errors} problem(s) found.` : '\nAll content checks passed.');
process.exit(errors ? 1 : 0);
