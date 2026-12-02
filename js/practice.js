// Practice mode: multiple-choice drills on the whole question bank, grouped by theme.
// No timer, no climb. Date, number and name questions are turned into
// multiple choice so nothing has to be typed.

import * as audio from './audio.js';

const SET_SIZE = 10;
const STORE_KEY = 'uptick.practice';

const $ = (id) => document.getElementById(id);

function esc(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// Small seeded RNG so a question always gets the same wrong options.
function seeded(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

function shuffle(arr, rnd = Math.random) {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}

function decimals(n) {
  const s = String(n);
  return s.includes('.') ? Math.min(3, s.split('.')[1].length) : 0;
}

function niceRound(v, answer) {
  const d = decimals(answer);
  if (d > 0) return Number(v.toFixed(d));
  if (v >= 100) {
    const p = Math.pow(10, Math.floor(Math.log10(v)) - 1);
    return Math.round(v / p) * p;
  }
  return Math.max(1, Math.round(v));
}

// Same number of decimals as the reference answer, thousands separators.
function fmtNum(n, ref = n) {
  const d = decimals(ref);
  return n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}

// Three wrong options. The number of options below the answer is random, so
// the right answer can land anywhere in the sorted list. minGap keeps options
// from sitting right next to each other.
function pickThree(candidates, answer, rnd, minGap = 0) {
  const below = shuffle(candidates.filter((v) => v < answer), rnd);
  const above = shuffle(candidates.filter((v) => v > answer), rnd);
  const lo = Math.max(0, 3 - above.length);
  const hi = Math.min(3, below.length);
  const nBelow = lo + Math.floor(rnd() * (hi - lo + 1));
  const picked = [];
  const fits = (v) => picked.every((x) => Math.abs(x - v) >= minGap);
  const take = (list, n) => {
    for (const v of list) {
      if (n <= 0) break;
      if (fits(v)) {
        picked.push(v);
        n--;
      }
    }
  };
  take(below, nBelow);
  take(above, 3 - picked.length);
  // Fallback if the gap rule left us short.
  shuffle(candidates, rnd).forEach((v) => {
    if (picked.length < 3 && !picked.includes(v)) picked.push(v);
  });
  return picked;
}

// Wrong options for a date question: nearby years, wider spread for older events.
function dateOptions(q) {
  const rnd = seeded(q.id);
  const [lo, hi] = q.range || [q.answer - 60, q.answer + 60];
  const steps = q.answer >= 1900 ? [2, 3, 4, 5, 6, 7, 8, 10, 12, 15] : [5, 10, 15, 20, 25, 30, 40, 50];
  const maxYear = Math.min(hi, new Date().getFullYear());
  const cands = [];
  steps.forEach((s) => {
    [q.answer - s, q.answer + s].forEach((y) => {
      if (y >= lo && y <= maxYear && !cands.includes(y)) cands.push(y);
    });
  });
  return pickThree(cands, q.answer, rnd, q.answer >= 1900 ? 2 : 5);
}

// Wrong options for a number question: the answer scaled up or down.
function numberOptions(q) {
  const rnd = seeded(q.id);
  const [lo, hi] = q.range || [0, Infinity];
  const factors = [0.1, 0.25, 0.5, 0.7, 1.5, 2, 3, 4, 10];
  const cands = [];
  factors.forEach((f) => {
    const v = niceRound(q.answer * f, q.answer);
    if (v >= lo && v <= hi && v !== q.answer && !cands.includes(v)) cands.push(v);
  });
  return pickThree(cands, q.answer, rnd);
}

export class Practice {
  constructor(game, questions, data) {
    this.game = game;
    this.byId = new Map(questions.map((q) => [q.id, q]));
    this.themes = data.themes.map((t) => ({ ...t, ids: t.ids.filter((id) => this.byId.has(id)) }));
    this.themeOf = new Map();
    this.themes.forEach((t) => t.ids.forEach((id) => this.themeOf.set(id, t)));
    this.nameOptions = data.nameOptions || {};
    this.view = 'closed';
  }

  // ---------------------------------------------------------------- progress

  loadProgress() {
    try {
      const v = JSON.parse(localStorage.getItem(STORE_KEY) || '{}');
      return v && typeof v === 'object' ? v : {};
    } catch {
      return {};
    }
  }

  saveResult(id, ok) {
    const p = this.loadProgress();
    p[id] = ok ? 1 : 0;
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(p));
    } catch {
      /* storage unavailable: progress is not kept */
    }
  }

  mastered(ids, p = this.loadProgress()) {
    return ids.filter((id) => p[id] === 1).length;
  }

  // ---------------------------------------------------------------- questions as MCQ

  toMcq(q) {
    if (q.type === 'mcq') {
      return { options: shuffle(q.options), answer: q.answer };
    }
    if (q.type === 'name') {
      const wrong = this.nameOptions[q.id] || [];
      return { options: shuffle([q.display, ...wrong]), answer: q.display };
    }
    const wrong = q.type === 'date' ? dateOptions(q) : numberOptions(q);
    const all = [q.answer, ...wrong].sort((a, b) => a - b);
    const label = (v) => (q.type === 'date' ? String(v) : fmtNum(v, q.answer));
    return { options: all.map(label), answer: label(q.answer) };
  }

  // ---------------------------------------------------------------- theme menu

  open() {
    const g = this.game;
    g.state = 'practice';
    this.view = 'menu';
    document.body.classList.add('on-title', 'in-practice');
    $('quitBtn').hidden = false;
    $('quitBtn').querySelector('.q-label').textContent = 'Menu';
    $('qwrap').hidden = true;
    $('timer').hidden = true;

    const p = this.loadProgress();
    const allIds = this.themes.flatMap((t) => t.ids);
    const totalDone = this.mastered(allIds, p);

    const card = (t, i) => {
      const done = this.mastered(t.ids, p);
      const pct = Math.round((done / t.ids.length) * 100);
      return `<button class="pt-theme" type="button" data-theme="${t.key}" style="--tc:${t.color};--i:${i}">
          <span class="pt-icon" aria-hidden="true">${esc(t.icon)}</span>
          <span class="pt-name">${esc(t.label)}</span>
          <span class="pt-count">${done}/${t.ids.length}</span>
          <span class="pt-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
        </button>`;
    };

    $('overlay').innerHTML = `
      <div class="practice-screen">
        <div class="title-badge pt-badge">PRACTICE &middot; MULTIPLE CHOICE</div>
        <h1 class="pt-title">Pick a theme</h1>
        <p class="pt-sub">Sets of ${SET_SIZE} questions, no timer. Questions you missed come back first.</p>
        <button class="pt-all" type="button" data-theme="all">
          <span>All themes mixed</span>
          <span class="pt-count">${totalDone}/${allIds.length} mastered</span>
        </button>
        <div class="pt-grid">${this.themes.map(card).join('')}</div>
        <button id="ptReset" class="ghost-btn" type="button">Reset progress</button>
      </div>`;

    $('overlay').querySelectorAll('[data-theme]').forEach((b) => {
      b.addEventListener('click', () => {
        audio.init();
        audio.sfx.click();
        this.startSet(b.dataset.theme);
      });
    });
    const reset = $('ptReset');
    reset.addEventListener('click', () => {
      if (reset.dataset.armed) {
        try {
          localStorage.removeItem(STORE_KEY);
        } catch {
          /* ignore */
        }
        audio.sfx.click();
        this.open();
        return;
      }
      reset.dataset.armed = '1';
      reset.textContent = 'Click again to erase your practice progress';
    });
  }

  // ---------------------------------------------------------------- a set of questions

  startSet(key) {
    const theme = this.themes.find((t) => t.key === key) || null;
    const ids = theme ? theme.ids : this.themes.flatMap((t) => t.ids);
    const p = this.loadProgress();
    // Missed first, then never seen, then already mastered.
    const rank = (id) => (p[id] === 0 ? 0 : p[id] === undefined ? 1 : 2);
    const ordered = shuffle(ids).sort((a, b) => rank(a) - rank(b));
    this.set = {
      key,
      theme,
      queue: ordered.slice(0, Math.min(SET_SIZE, ordered.length)),
      i: 0,
      right: 0,
      missed: [],
    };
    document.body.classList.remove('on-title');
    this.showQuestion();
  }

  showQuestion() {
    const s = this.set;
    const q = this.byId.get(s.queue[s.i]);
    const t = this.themeOf.get(q.id);
    const m = this.toMcq(q);
    this.view = 'question';
    this.cur = { q, m, done: false };

    $('overlay').innerHTML = `
      <div class="pr-card enter" style="--tc:${t.color}">
        <div class="pr-meta">
          <span class="pr-chip"><b aria-hidden="true">${esc(t.icon)}</b>${esc(t.label.toUpperCase())}</span>
          <span class="pr-count">${s.i + 1}/${s.queue.length}</span>
        </div>
        <div class="pr-progress" aria-hidden="true"><i style="width:${(s.i / s.queue.length) * 100}%"></i></div>
        <div class="pr-q"></div>
        <div class="pr-opts"></div>
        <div class="pr-fb" hidden></div>
      </div>`;
    $('overlay').querySelector('.pr-q').textContent = q.q;

    const box = $('overlay').querySelector('.pr-opts');
    this.cur.els = m.options.map((text, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'opt';
      b.innerHTML = `<span class="k">${i + 1}</span><span></span>`;
      b.lastChild.textContent = text;
      b.addEventListener('click', () => this.choose(i));
      box.appendChild(b);
      return b;
    });
  }

  choose(i) {
    const c = this.cur;
    if (!c || c.done || this.view !== 'question') return;
    c.done = true;
    const picked = c.m.options[i];
    const ok = picked === c.m.answer;
    const rightIdx = c.m.options.indexOf(c.m.answer);

    c.els.forEach((b) => { b.disabled = true; });
    c.els[rightIdx].classList.add('right');
    if (!ok) c.els[i].classList.add('wrong');

    this.saveResult(c.q.id, ok);
    if (ok) {
      this.set.right++;
      audio.sfx.correct(0);
    } else {
      this.set.missed.push(c.q.id);
      audio.sfx.wrong();
    }

    const last = this.set.i + 1 >= this.set.queue.length;
    const fb = $('overlay').querySelector('.pr-fb');
    fb.hidden = false;
    fb.innerHTML = `
      <div class="pr-verdict">
        <span class="stamp ${ok ? 'good' : 'bad'}">${ok ? 'CORRECT' : 'MISS'}</span>
        ${ok ? '' : '<span class="pr-ans"></span>'}
      </div>
      ${c.q.fact ? '<div class="pr-fact"><b>DID YOU KNOW</b><span></span></div>' : ''}
      <button class="pr-next" type="button">${last ? 'See results' : 'Next'} &rsaquo;</button>`;
    if (!ok) fb.querySelector('.pr-ans').textContent = `Answer: ${c.m.answer}`;
    if (c.q.fact) fb.querySelector('.pr-fact span').textContent = c.q.fact;
    fb.querySelector('.pr-next').addEventListener('click', () => this.next());
    $('overlay').querySelector('.pr-progress i').style.width = `${((this.set.i + 1) / this.set.queue.length) * 100}%`;
  }

  next() {
    if (this.view !== 'question' || !this.cur.done) return;
    audio.sfx.click();
    this.set.i++;
    if (this.set.i >= this.set.queue.length) return this.showSummary();
    this.showQuestion();
  }

  showSummary() {
    const s = this.set;
    this.view = 'summary';
    const n = s.queue.length;
    const pct = Math.round((s.right / n) * 100);
    const head = pct === 100 ? 'Flawless.' : pct >= 70 ? 'Solid set.' : pct >= 40 ? 'Getting there.' : 'Keep drilling.';
    const ids = s.theme ? s.theme.ids : this.themes.flatMap((t) => t.ids);
    const done = this.mastered(ids);
    const color = s.theme ? s.theme.color : 'var(--accent)';
    const missed = s.missed
      .map((id) => {
        const q = this.byId.get(id);
        const ans = q.type === 'name' ? q.display : q.type === 'number' ? fmtNum(q.answer) : q.answer;
        return `<li><span class="pm-q">${esc(q.q)}</span><span class="pm-a">${esc(ans)}</span></li>`;
      })
      .join('');

    document.body.classList.add('on-title');
    $('overlay').innerHTML = `
      <div class="card pr-summary" style="--tc:${color}">
        <div class="end-kicker">${esc(s.theme ? s.theme.label.toUpperCase() : 'ALL THEMES')} &middot; SET COMPLETE</div>
        <h1 class="logo">${head}</h1>
        <div class="end-stats pr-stats">
          <div><span>SCORE</span><strong>${s.right}/${n}</strong></div>
          <div><span>ACCURACY</span><strong>${pct}%</strong></div>
          <div><span>MASTERED</span><strong>${done}/${ids.length}</strong></div>
        </div>
        ${missed ? `<div class="pr-missed"><b>TO REVIEW</b><ul>${missed}</ul></div>` : ''}
        <button class="title-cta" id="ptAgain" type="button"><span class="cta-play" aria-hidden="true"></span><span>NEXT SET</span></button>
        <button id="ptThemes" class="ghost-btn" type="button">Back to themes</button>
      </div>`;
    $('ptAgain').addEventListener('click', () => {
      audio.sfx.click();
      this.startSet(s.key);
    });
    $('ptThemes').addEventListener('click', () => {
      audio.sfx.click();
      this.open();
    });
  }

  // ---------------------------------------------------------------- navigation

  back() {
    audio.sfx.click();
    if (this.view === 'menu') return this.close();
    this.open();
  }

  close() {
    this.view = 'closed';
    document.body.classList.remove('in-practice');
    this.game.showTitle();
  }

  onKey(e) {
    if (this.view === 'question') {
      if (!this.cur.done && /^[1-4]$/.test(e.key)) return this.choose(Number(e.key) - 1);
      if (this.cur.done && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        return this.next();
      }
    }
    if (this.view === 'summary' && e.key === 'Enter') {
      e.preventDefault();
      return this.startSet(this.set.key);
    }
  }
}
