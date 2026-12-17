// Interactive multiple-choice quiz used at the end of lessons and in exam mode.
import { inline, render, codeBlock } from './md.js';

const LETTERS = 'ABCDEF';

export function questionHtml(q, num, total) {
  return (
    `<div class="q-num">Question ${num}${total ? ` of ${total}` : ''}</div>` +
    `<div class="q-text">${inline(q.q)}</div>` +
    (q.code ? codeBlock(q.code, 'cql', '') : '') +
    `<div class="q-opts">${q.options
      .map((o, i) => `<button type="button" class="q-opt" data-i="${i}"><span class="q-mark">${LETTERS[i]}</span><span>${inline(o.text)}</span></button>`)
      .join('')}</div><div class="q-explain-slot"></div>`
  );
}

/** Wire answer buttons inside `card`. Calls onAnswer(correct) once. */
export function wireQuestion(card, q, onAnswer) {
  card.querySelectorAll('.q-opt').forEach((btn) =>
    btn.addEventListener('click', () => {
      const pick = Number(btn.dataset.i);
      const ok = !!q.options[pick].correct;
      card.querySelectorAll('.q-opt').forEach((b, i) => {
        b.disabled = true;
        if (q.options[i].correct) {
          b.classList.add('correct');
          b.querySelector('.q-mark').textContent = '✓';
        } else if (i === pick) {
          b.classList.add('wrong');
          b.querySelector('.q-mark').textContent = '✕';
        }
      });
      const slot = card.querySelector('.q-explain-slot');
      slot.innerHTML = `<div class="q-explain prose"><p><strong>${ok ? '✅ Correct.' : '❌ Not quite.'}</strong></p>${q.explain ? render(q.explain).html : ''}</div>`;
      if (navigator.vibrate) navigator.vibrate(ok ? 10 : [20, 40, 20]);
      onAnswer(ok, pick);
    }),
  );
}

/** Mount a full quiz (all questions visible) into `el`. */
export function mountQuiz(el, questions, { title = 'Check your understanding', best = null, onDone } = {}) {
  if (!questions || !questions.length) return;
  let answered = 0;
  let correct = 0;
  const draw = () => {
    answered = 0;
    correct = 0;
    el.innerHTML =
      `<section class="quiz"><div class="quiz-head"><h2>📝 ${title}</h2>` +
      (best ? `<span class="chip good">Best ${best.best}/${best.total}</span>` : '') +
      `</div>` +
      questions.map((q, i) => `<div class="q-card" data-q="${i}">${questionHtml(q, i + 1, questions.length)}</div>`).join('') +
      `<div class="quiz-result"></div></section>`;
    el.querySelectorAll('.q-card').forEach((card) => {
      const q = questions[Number(card.dataset.q)];
      wireQuestion(card, q, (ok) => {
        answered++;
        if (ok) correct++;
        if (answered === questions.length) finish();
      });
    });
  };
  const finish = () => {
    const pct = Math.round((correct / questions.length) * 100);
    const msg = pct === 100 ? 'Perfect score.' : pct >= 80 ? 'Nice.' : pct >= 50 ? 'Getting there. Review and retry.' : 'Worth another read.';
    const res = el.querySelector('.quiz-result');
    res.innerHTML = `<div class="card q-result"><div class="big">${correct}/${questions.length}</div><p>${msg}</p><button type="button" class="btn small" data-retry>Retry quiz</button></div>`;
    res.querySelector('[data-retry]').addEventListener('click', () => {
      draw();
      el.querySelector('.quiz').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    onDone?.(correct, questions.length);
  };
  draw();
}
