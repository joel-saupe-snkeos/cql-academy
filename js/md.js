// Minimal Markdown renderer for lesson content. Supported syntax is documented in content/FORMAT.md.
// Everything is HTML-escaped; only the constructs below produce markup.
import { esc, highlight } from './highlight.js';

const FENCE = /^```\s*([\w-]*)\s*(.*)$/;
const HEADING = /^(#{1,4})\s+(.*)$/;
const ITEM = /^\s*(?:([-*])|(\d+)[.)])\s+(.*)$/;
const TABLE_SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
const CALLOUT_TYPES = { NOTE: ['note', 'ℹ️', 'Note'], TIP: ['tip', '💡', 'Tip'], WARNING: ['warning', '⚠️', 'Watch out'], KEY: ['key', '🔑', 'Key concept'] };

export const slugify = (s) =>
  stripInline(s)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'section';

/** Strip inline Markdown to plain text (for slugs, search and the table of contents). */
export function stripInline(s) {
  return String(s)
    .replace(/`+([^`]*)`+/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/\\\|/g, '|');
}

function safeUrl(url) {
  const u = url.trim();
  if (/^(https?:|mailto:|#)/i.test(u)) return u;
  return null;
}

/** Render inline Markdown (code, bold, italic, links) to HTML. */
export function inline(src) {
  const slots = [];
  let s = String(src).replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (m, ticks, body) => {
    slots.push(`<code>${esc(body.replace(/^ (.*) $/, '$1'))}</code>`);
    return `\u0000${slots.length - 1}\u0000`;
  });
  s = esc(s);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, text, url) => {
    const raw = url.replace(/&amp;/g, '&');
    const href = safeUrl(raw);
    if (!href) return text;
    const external = /^https?:/i.test(href);
    return `<a href="${esc(href)}"${external ? ' target="_blank" rel="noopener"' : ''}>${text}</a>`;
  });
  s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^\w*])\*(?=[^\s*])([^*\n]*?[^\s*])\*(?!\*)/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (m, n) => slots[Number(n)]);
  return s;
}

function codeBlock(code, lang, caption) {
  const label = lang || 'text';
  return (
    `<div class="codeblock" data-lang="${esc(label)}"><div class="codeblock-head"><span class="lang">${esc(label)}</span>` +
    `<span class="caption">${esc(caption || '')}</span>` +
    `<button type="button" data-action="wrap" aria-label="Toggle line wrap">Wrap</button>` +
    `<button type="button" data-action="copy">Copy</button></div>` +
    `<pre><code>${highlight(code, lang)}</code></pre></div>`
  );
}
export { codeBlock };

function splitRow(line) {
  let l = line.trim();
  if (l.startsWith('|')) l = l.slice(1);
  if (l.endsWith('|') && !l.endsWith('\\|')) l = l.slice(0, -1);
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (c === '\\' && l[i + 1] === '|') { cur += '|'; i++; continue; }
    if (c === '`') inCode = !inCode;
    if (c === '|' && !inCode) { cells.push(cur.trim()); cur = ''; continue; }
    cur += c;
  }
  cells.push(cur.trim());
  return cells;
}

/** Parse a ```quiz block into questions. */
export function parseQuiz(lines) {
  const qs = [];
  let q = null;
  for (const raw of lines) {
    if (/^Q:\s*/.test(raw)) {
      q = { q: raw.replace(/^Q:\s*/, ''), code: [], options: [], explain: [] };
      qs.push(q);
      continue;
    }
    if (!q) continue;
    const opt = raw.match(/^\s*[-*]\s*\[( |x|X)\]\s*(.*)$/);
    if (opt) { q.options.push({ text: opt[2], correct: opt[1].toLowerCase() === 'x' }); continue; }
    if (/^\s*>/.test(raw)) { q.explain.push(raw.replace(/^\s*>\s?/, '')); continue; }
    if (!raw.trim()) continue;
    if (!q.options.length && /^ {2}/.test(raw)) { q.code.push(raw.slice(2)); continue; }
    if (!q.options.length) q.q += ' ' + raw.trim();
  }
  return qs
    .filter((x) => x.options.length >= 2)
    .map((x) => ({ q: x.q.trim(), code: x.code.join('\n').replace(/\s+$/, ''), options: x.options, explain: x.explain.join('\n').trim() }));
}

/**
 * Render Markdown to HTML.
 * Returns { html, headings: [{ level, text, id }], quizzes: [parsed quiz] }.
 * Quiz blocks become <div class="quiz-mount" data-quiz="n"> placeholders the caller fills in.
 */
export function render(src, ctx = { headings: [], quizzes: [], ids: new Map() }) {
  const lines = String(src).replace(/\r\n?/g, '\n').split('\n');
  let html = '';
  let i = 0;

  const isBlockStart = (l, next) =>
    FENCE.test(l) || HEADING.test(l) || /^\s*>/.test(l) || ITEM.test(l) || (/^\s*\|/.test(l) && next !== undefined && TABLE_SEP.test(next));

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    // Fenced blocks
    const f = line.match(FENCE);
    if (f) {
      const lang = f[1].toLowerCase();
      const info = f[2].trim();
      const body = [];
      i++;
      while (i < lines.length && lines[i].trim() !== '```') body.push(lines[i++]);
      i++; // closing fence
      if (lang === 'quiz') {
        ctx.quizzes.push(parseQuiz(body));
        html += `<div class="quiz-mount" data-quiz="${ctx.quizzes.length - 1}"></div>`;
      } else if (lang === 'reveal') {
        const sep = body.findIndex((l) => l.trim() === '---');
        const code = (sep >= 0 ? body.slice(0, sep) : []).join('\n').replace(/^\n+|\s+$/g, '');
        const answer = (sep >= 0 ? body.slice(sep + 1) : body).join('\n');
        const inner = render(answer, { headings: [], quizzes: [], ids: ctx.ids }).html;
        html +=
          `<div class="reveal"><div class="reveal-title">🧠 ${inline(info || 'Predict the result')}</div>` +
          (code ? codeBlock(code, 'cql', '') : '') +
          `<button type="button" class="btn small reveal-btn" data-action="reveal">Show answer</button>` +
          `<div class="reveal-answer prose" hidden>${inner}</div></div>`;
      } else {
        html += codeBlock(body.join('\n').replace(/\s+$/, ''), lang, info);
      }
      continue;
    }

    // Headings
    const h = line.match(HEADING);
    if (h) {
      const level = Math.max(2, Math.min(3, h[1].length === 1 ? 2 : h[1].length));
      const text = h[2].trim();
      let id = slugify(text);
      const n = ctx.ids.get(id) || 0;
      ctx.ids.set(id, n + 1);
      if (n) id = `${id}-${n + 1}`;
      ctx.headings.push({ level, text: stripInline(text), id });
      html += `<h${level} id="${id}">${inline(text)}</h${level}>`;
      i++;
      continue;
    }

    // Callouts / blockquotes
    if (/^\s*>/.test(line)) {
      const body = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ''));
      const m = (body[0] || '').match(/^\[!(\w+)\]\s*(.*)$/);
      const type = m && CALLOUT_TYPES[m[1].toUpperCase()] ? CALLOUT_TYPES[m[1].toUpperCase()] : CALLOUT_TYPES.NOTE;
      const title = m ? m[2].trim() || type[2] : '';
      const inner = render((m ? body.slice(1) : body).join('\n'), { headings: [], quizzes: [], ids: ctx.ids }).html;
      html += `<div class="callout ${type[0]}">${title ? `<div class="callout-title"><span aria-hidden="true">${type[1]}</span>${inline(title)}</div>` : ''}${inner}</div>`;
      continue;
    }

    // Tables
    if (/^\s*\|/.test(line) && TABLE_SEP.test(lines[i + 1] || '')) {
      const head = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(splitRow(lines[i++]));
      html +=
        `<div class="table-wrap"><table><thead><tr>${head.map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>` +
        rows.map((r) => `<tr>${head.map((_, k) => `<td>${inline(r[k] ?? '')}</td>`).join('')}</tr>`).join('') +
        `</tbody></table></div>`;
      continue;
    }

    // Lists
    const it = line.match(ITEM);
    if (it) {
      const ordered = !it[1];
      const start = ordered ? Number(it[2]) : 1;
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        const m = l.match(ITEM);
        if (m && !ordered === !!m[1]) { items.push(m[3]); i++; continue; }
        if (m) break; // switched list type
        if (l.trim() && /^\s{2,}/.test(l) && items.length) { items[items.length - 1] += ' ' + l.trim(); i++; continue; }
        if (!l.trim()) {
          // Loose list: a blank line followed by another item of the same kind continues the list.
          let j = i;
          while (j < lines.length && !lines[j].trim()) j++;
          const nm = (lines[j] || '').match(ITEM);
          if (nm && !ordered === !!nm[1]) { i = j; continue; }
        }
        break;
      }
      const tag = ordered ? 'ol' : 'ul';
      html += `<${tag}${ordered && start !== 1 ? ` start="${start}"` : ''}>${items.map((x) => `<li>${inline(x)}</li>`).join('')}</${tag}>`;
      continue;
    }

    // Paragraph
    const para = [line.trim()];
    i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i], lines[i + 1])) para.push(lines[i++].trim());
    html += `<p>${inline(para.join(' '))}</p>`;
  }

  return { html, headings: ctx.headings, quizzes: ctx.quizzes };
}

/** Split a lesson into plain-text sections for full-text search. */
export function searchSections(src) {
  const out = [];
  let cur = { heading: '', id: '', text: [] };
  const ids = new Map();
  let inFence = false;
  for (const line of String(src).split('\n')) {
    if (/^```/.test(line)) { inFence = !inFence; continue; }
    const h = !inFence && line.match(HEADING);
    if (h) {
      out.push(cur);
      let id = slugify(h[2]);
      const n = ids.get(id) || 0;
      ids.set(id, n + 1);
      if (n) id = `${id}-${n + 1}`;
      cur = { heading: stripInline(h[2]), id, text: [] };
      continue;
    }
    if (!inFence && TABLE_SEP.test(line)) continue;
    const row = !inFence && /^\s*\|/.test(line) ? splitRow(line).join(' · ') : line;
    const t = stripInline(row.replace(/^\s*>\s?(\[!\w+\])?/, '').replace(/^\s*[-*]\s*(\[[ x]\])?\s*/, '').replace(/^Q:\s*/, ''));
    if (t.trim()) cur.text.push(t.trim());
  }
  out.push(cur);
  return out.filter((s) => s.text.length || s.heading).map((s) => ({ heading: s.heading, id: s.id, text: s.text.join(' ') }));
}
