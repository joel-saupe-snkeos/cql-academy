// Timing Lab: drag two Date intervals and see which CQL interval operators are true.
// Intervals are day-precision Dates in January 2025. Open boundaries are normalized with
// successor/predecessor (CQL's Start/End semantics), so [3, 10) behaves like [3, 9].
import { highlightCql } from './highlight.js';

const DAYS = 31;
const fmt = (d) => `@2025-01-${String(d).padStart(2, '0')}`;
const nice = (d) => `Jan ${d}`;

const PRESETS = [
  ['before', [2, 8, 1, 1], [13, 22, 1, 1]],
  ['meets', [3, 10, 1, 1], [11, 22, 1, 1]],
  ['open edge', [3, 10, 1, 0], [10, 22, 1, 1]],
  ['overlaps', [3, 14, 1, 1], [9, 24, 1, 1]],
  ['starts', [6, 12, 1, 1], [6, 24, 1, 1]],
  ['during', [10, 16, 1, 1], [5, 24, 1, 1]],
  ['ends', [14, 24, 1, 1], [5, 24, 1, 1]],
  ['includes', [3, 28, 1, 1], [9, 17, 1, 1]],
  ['equal', [6, 18, 1, 1], [6, 18, 1, 1]],
];

export function renderLab(el) {
  const st = {
    A: { s: 3, e: 14, lc: true, hc: true },
    B: { s: 9, e: 24, lc: true, hc: true },
    n: 3,
  };

  el.innerHTML = `
    <h1 class="page-title">Timing Lab</h1>
    <p class="page-sub">Move the intervals and watch which CQL operators are true. Tap <b>[</b> / <b>(</b> to switch a boundary between closed and open.</p>
    <div class="preset-row">${PRESETS.map((p, i) => `<button type="button" class="btn small" data-preset="${i}">${p[0]}</button>`).join('')}</div>
    <div class="card lab-timeline">
      <div class="lab-track a"><span class="lab-label" style="color:var(--accent)">A</span><div class="lab-cells" data-cells="A"></div></div>
      <div class="lab-track b"><span class="lab-label" style="color:var(--accent-2)">B</span><div class="lab-cells" data-cells="B"></div></div>
      <div class="lab-axis">${[1, 5, 10, 15, 20, 25, 31].map((d) => `<span style="left:${((d - 0.5) / DAYS) * 100}%">${d}</span>`).join('')}</div>
    </div>
    ${['A', 'B'].map((k) => `
      <div class="card lab-ctrl ${k.toLowerCase()}">
        <div class="row">
          <b style="color:var(--${k === 'A' ? 'accent' : 'accent-2'})">Interval ${k}</b>
          <span class="grow"></span>
          <button type="button" class="bound-btn" data-bound="${k}.lc" aria-label="Toggle ${k} start boundary"></button>
          <button type="button" class="bound-btn" data-bound="${k}.hc" aria-label="Toggle ${k} end boundary"></button>
        </div>
        <label>Start <span data-out="${k}.s"></span></label>
        <input type="range" min="1" max="${DAYS}" step="1" data-range="${k}.s" aria-label="${k} start">
        <label>End <span data-out="${k}.e"></span></label>
        <input type="range" min="1" max="${DAYS}" step="1" data-range="${k}.e" aria-label="${k} end">
        <div class="lab-literal" data-literal="${k}"></div>
      </div>`).join('')}
    <div class="section-title"><span>Interval relationships</span></div>
    <div class="lab-results" data-results="rel"></div>
    <div class="section-title"><span>Boundary comparisons</span></div>
    <div class="lab-results" data-results="bound"></div>
    <div class="section-title"><span>Within</span>
      <span class="row" style="text-transform:none;letter-spacing:0">
        <button type="button" class="bound-btn" data-n="-1" aria-label="Fewer days">−</button>
        <b data-nout></b>
        <button type="button" class="bound-btn" data-n="1" aria-label="More days">+</button>
      </span>
    </div>
    <div class="lab-results" data-results="within"></div>
    <p class="muted small" style="margin-top:16px">Day-precision Date intervals. Results use the normalized start and end points, like CQL's <code>start of</code> / <code>end of</code>. Learn the theory in <a href="#/lesson/dd-03">Interval Algebra</a>.</p>
  `;

  const cellsA = el.querySelector('[data-cells="A"]');
  const cellsB = el.querySelector('[data-cells="B"]');
  for (const c of [cellsA, cellsB]) c.innerHTML = Array.from({ length: DAYS }, () => '<span></span>').join('');

  const norm = (iv) => ({ s: iv.lc ? iv.s : iv.s + 1, e: iv.hc ? iv.e : iv.e - 1 });
  const literal = (iv) => `Interval${iv.lc ? '[' : '('}${fmt(iv.s)}, ${fmt(iv.e)}${iv.hc ? ']' : ')'}`;

  function row(code, value, why) {
    const v = value === null ? 'null' : String(value);
    const cls = value === true ? 't' : '';
    const chip = value === true ? 'good' : value === null ? 'violet' : '';
    return `<div class="lab-res ${cls}"><div class="grow"><code>${highlightCql(code)}</code><span class="why">${why}</span></div><span class="chip ${chip} val">${v}</span></div>`;
  }

  function update() {
    for (const k of ['A', 'B']) {
      const iv = st[k];
      el.querySelector(`[data-range="${k}.s"]`).value = iv.s;
      el.querySelector(`[data-range="${k}.e"]`).value = iv.e;
      el.querySelector(`[data-out="${k}.s"]`).textContent = nice(iv.s);
      el.querySelector(`[data-out="${k}.e"]`).textContent = nice(iv.e);
      el.querySelector(`[data-bound="${k}.lc"]`).textContent = iv.lc ? '[' : '(';
      el.querySelector(`[data-bound="${k}.hc"]`).textContent = iv.hc ? ']' : ')';
      el.querySelector(`[data-literal="${k}"]`).innerHTML = highlightCql(literal(iv));
      const n = norm(iv);
      const cells = (k === 'A' ? cellsA : cellsB).children;
      for (let d = 1; d <= DAYS; d++) cells[d - 1].className = d >= n.s && d <= n.e ? 'on' : '';
    }
    el.querySelector('[data-nout]').textContent = `${st.n} day${st.n === 1 ? '' : 's'}`;

    const a = norm(st.A);
    const b = norm(st.B);
    const invalid = a.s > a.e || b.s > b.e;
    const R = (sel, html) => { el.querySelector(`[data-results="${sel}"]`).innerHTML = html; };
    if (invalid) {
      const msg = `<div class="callout warning"><div class="callout-title">⚠️ Invalid interval</div><p>After normalizing open boundaries, an interval's start is after its end. CQL raises a run-time error for an interval like this.</p></div>`;
      R('rel', msg); R('bound', ''); R('within', '');
      return;
    }
    const overlaps = a.s <= b.e && a.e >= b.s;
    const equal = a.s === b.s && a.e === b.e;
    const includes = a.s <= b.s && a.e >= b.e;
    const during = a.s >= b.s && a.e <= b.e;
    const S = (x) => nice(x);
    R('rel', [
      row('A before B', a.e < b.s, `end of A (${S(a.e)}) < start of B (${S(b.s)})`),
      row('A after B', a.s > b.e, `start of A (${S(a.s)}) > end of B (${S(b.e)})`),
      row('A meets B', a.e + 1 === b.s || a.s === b.e + 1, 'A ends the day before B starts, or starts the day after B ends'),
      row('A meets before B', a.e + 1 === b.s, `successor of end of A (${S(a.e + 1)}) = start of B (${S(b.s)})`),
      row('A meets after B', a.s === b.e + 1, `start of A (${S(a.s)}) = successor of end of B (${S(b.e + 1)})`),
      row('A overlaps B', overlaps, 'they share at least one day'),
      row('A overlaps before B', overlaps && a.s < b.s, 'overlaps, and A starts before B'),
      row('A overlaps after B', overlaps && a.e > b.e, 'overlaps, and A ends after B'),
      row('A starts B', a.s === b.s && a.e <= b.e, 'same start, and A ends on or before B ends'),
      row('A ends B', a.e === b.e && a.s >= b.s, 'same end, and A starts on or after B starts'),
      row('A includes B', includes, 'A starts on/before B and ends on/after B'),
      row('A properly includes B', includes && !equal, 'includes B and is not the same interval'),
      row('A during B', during, 'synonym for "included in": A lies within B'),
      row('A properly included in B', during && !equal, 'during B and not the same interval'),
      row('A = B', equal, 'same start and end points'),
    ].join(''));
    R('bound', [
      row('A starts before start of B', a.s < b.s, `${S(a.s)} < ${S(b.s)}`),
      row('A starts on or after start of B', a.s >= b.s, `${S(a.s)} ≥ ${S(b.s)}`),
      row('A ends before end of B', a.e < b.e, `${S(a.e)} < ${S(b.e)}`),
      row('A ends after start of B', a.e > b.s, `${S(a.e)} > ${S(b.s)}`),
      row('A starts before end of B', a.s < b.e, `${S(a.s)} < ${S(b.e)}`),
      row('A starts same day as start of B', a.s === b.s, `${S(a.s)} = ${S(b.s)}`),
    ].join(''));
    const n = st.n;
    R('within', [
      row(`A starts within ${n} days of start of B`, Math.abs(a.s - b.s) <= n, `start of A in [${S(b.s - n)}, ${S(b.s + n)}]`),
      row(`A ends within ${n} days of end of B`, Math.abs(a.e - b.e) <= n, `end of A in [${S(b.e - n)}, ${S(b.e + n)}]`),
      row(`A starts within ${n} days of end of B`, Math.abs(a.s - b.e) <= n, `start of A in [${S(b.e - n)}, ${S(b.e + n)}]`),
    ].join(''));
  }

  el.addEventListener('input', (e) => {
    const r = e.target.dataset.range;
    if (!r) return;
    const [k, f] = r.split('.');
    const v = Number(e.target.value);
    st[k][f] = v;
    if (f === 's' && st[k].e < v) st[k].e = v;
    if (f === 'e' && st[k].s > v) st[k].s = v;
    update();
  });
  el.addEventListener('click', (e) => {
    const t = e.target.closest('button');
    if (!t) return;
    if (t.dataset.bound) {
      const [k, f] = t.dataset.bound.split('.');
      st[k][f] = !st[k][f];
    } else if (t.dataset.preset) {
      const [, A, B] = PRESETS[Number(t.dataset.preset)];
      st.A = { s: A[0], e: A[1], lc: !!A[2], hc: !!A[3] };
      st.B = { s: B[0], e: B[1], lc: !!B[2], hc: !!B[3] };
    } else if (t.dataset.n) {
      st.n = Math.max(0, Math.min(14, st.n + Number(t.dataset.n)));
    } else return;
    update();
  });
  update();
}
