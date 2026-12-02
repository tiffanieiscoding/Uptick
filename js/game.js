import { scoreDate, scoreNumber, scoreName } from './scoring.js';
import * as audio from './audio.js';
import { Scene, SKINS } from './scene.js';
import { logoSVG, tickerHTML } from './title.js';
import { Practice } from './practice.js';

const ROUNDS = 7;
const ROOFTOP_AVG = 0.88;
const PERFECT = 0.97;
// Highest altitude reachable without a perfect run: keeps the cabin inside the tower, below the roof.
const MAX_NON_PERFECT = 0.92;
const FLOORS = 60;
const TIME_LIMIT = 15;
const BONUS_WINDOW = 2;
const BONUS = 0.1;
const BONUS_MIN = 0.5;
const PLAN = ['mcq', 'date', 'mcq', 'number', 'name', 'mcq', 'date'];
const HINT = 'M = mute · F = fullscreen · Enter = confirm / next · Esc = menu';
const LABEL = {
  mcq: 'MULTIPLE CHOICE',
  date: 'PLACE THE YEAR',
  number: 'ESTIMATE',
  name: 'NAME IT',
};

const TYPE_CODE = { mcq: 'A/B', date: 'YR', number: '≈', name: 'Aa' };

function verdict(score) {
  if (score >= PERFECT) return { txt: 'PERFECT', cls: 'good' };
  if (score >= 0.75) return { txt: 'GREAT', cls: 'good' };
  if (score > 0.25) return { txt: 'CLOSE', cls: 'mid' };
  if (score > 0) return { txt: 'PARTIAL', cls: 'mid' };
  return { txt: 'MISS', cls: 'bad' };
}

function difficultyDots(level) {
  const n = level <= 2 ? 1 : level <= 5 ? 2 : 3;
  return [0, 1, 2].map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
}

const $ = (id) => document.getElementById(id);

function shuffle(arr) {
  const r = [...arr];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = r[i];
    r[i] = r[j];
    r[j] = tmp;
  }
  return r;
}

function fmt(n) {
  return String(Math.round(n * 100) / 100);
}

function fmtBig(n) {
  if (Math.abs(n) >= 1000) return n.toLocaleString('en-US');
  return fmt(n);
}

export class Game {
  constructor(questions, practiceData) {
    this.all = questions;
    this.practice = new Practice(this, questions, practiceData || { themes: [] });
    this.canvas = $('scene');
    this.scene = new Scene(this.canvas);
    this.state = 'title';
    this.look = this.loadLook();
    this.account = this.loadAccount();
    this.runId = 0;
    this.lastPopSpot = -1;
    this.scene.setLook(this.look);
    this.fit();
    $('quitBtn').addEventListener('click', () => this.requestQuit());

    window.addEventListener('resize', () => this.fit());
    window.addEventListener('keydown', (e) => this.onKey(e));
    $('nextBtn').addEventListener('click', () => this.advance());

    this.last = performance.now();
    requestAnimationFrame((t) => this.loop(t));
    this.showTitle();
  }

  loadLook() {
    try {
      const raw = localStorage.getItem('uptick-look');
      const v = raw ? JSON.parse(raw) : null;
      if (v && SKINS[v.skin]) return v;
    } catch (e) {
      // ignore storage errors
    }
    return { skin: 3, hair: 1 };
  }

  saveLook() {
    try {
      localStorage.setItem('uptick-look', JSON.stringify(this.look));
    } catch (e) {
      // ignore storage errors
    }
  }

  loadAccount() {
    try {
      const raw = localStorage.getItem('uptick-account');
      const v = raw ? JSON.parse(raw) : null;
      if (v && typeof v === 'object') {
        return {
          name: typeof v.name === 'string' && v.name.trim() ? v.name.trim() : 'Trader',
          bestFloor: Number(v.bestFloor) || 0,
          gamesPlayed: Number(v.gamesPlayed) || 0,
          streak: Number(v.streak) || 0,
        };
      }
    } catch (e) {
      // ignore storage errors
    }
    return { name: 'Trader', bestFloor: 0, gamesPlayed: 0, streak: 0 };
  }

  saveAccount() {
    try {
      localStorage.setItem('uptick-account', JSON.stringify(this.account));
    } catch (e) {
      // ignore storage errors
    }
  }

  escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  fit() {
    const S = Math.max(1, Math.round(window.innerHeight / 270));
    const w = Math.ceil(window.innerWidth / S);
    const h = Math.ceil(window.innerHeight / S);
    this.canvas.width = w;
    this.canvas.height = h;
    this.canvas.style.width = w * S + 'px';
    this.canvas.style.height = h * S + 'px';
    this.scene.resize(w, h);
  }

  toggleFullscreen() {
    const d = document;
    const el = d.documentElement;
    if (d.fullscreenElement || d.webkitFullscreenElement) {
      (d.exitFullscreen || d.webkitExitFullscreen).call(d);
    } else {
      (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
    }
  }

  loop(now) {
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.scene.update(dt);
    this.scene.draw();
    audio.setAltitudeAmbience(this.scene.alt);
    if (this.state === 'asking') this.tickTimer();
    $('hudFloor').textContent = `${Math.round(this.scene.alt * FLOORS)}/${FLOORS}`;
    $('hudAlt').style.width = `${Math.round(this.scene.alt * 100)}%`;
    this.tickScore(dt);
    requestAnimationFrame((t) => this.loop(t));
  }

  tickScore(dt) {
    const target = this.scoreTarget || 0;
    if (this.scoreShown === undefined) this.scoreShown = 0;
    if (this.scoreShown === target) return;
    const d = target - this.scoreShown;
    const step = Math.max(1, Math.abs(d) * Math.min(1, dt * 6));
    this.scoreShown = Math.abs(d) <= step ? target : this.scoreShown + Math.sign(d) * step;
    $('hudScore').textContent = Math.round(this.scoreShown);
  }

  renderHud() {
    const scores = this.scores || [];
    const pips = [];
    for (let i = 0; i < ROUNDS; i++) {
      let cls = 'pip';
      if (i < scores.length) cls += ' ' + (scores[i] >= PERFECT ? 'perfect' : verdict(scores[i]).cls);
      else if (i === this.round && this.state === 'asking') cls += ' now';
      if (i === ROUNDS - 1) cls += ' last';
      pips.push(`<i class="${cls}"></i>`);
    }
    $('hudPips').innerHTML = pips.join('');

    this.scoreTarget = Math.round(this.total() * 100);
    const hs = $('hudScore');
    if (this.scoreTarget > (this.scoreShown || 0)) {
      hs.classList.remove('bump');
      void hs.offsetWidth;
      hs.classList.add('bump');
    }

    const st = $('hudStreak');
    if (this.streak >= 2) {
      st.hidden = false;
      st.textContent = `STREAK ×${this.streak}`;
    } else {
      st.hidden = true;
    }
  }

  showTitle() {
    this.runId++;
    audio.setRunActive(false);
    this.state = 'title';
    document.body.classList.add('on-title');
    document.body.classList.remove('in-practice');
    this.resetQuit();
    $('quitBtn').hidden = true;
    this.scene.reset();
    this.scene.setRoofArrived(false);
    $('qwrap').hidden = true;
    $('timer').hidden = true;
    $('hudRound').textContent = 'UPTICK';

    const today = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
    const { bestFloor, gamesPlayed } = this.account;

    $('overlay').innerHTML = `
      ${tickerHTML()}
      <div class="title-screen">
        <div class="title-badge"><span class="live-dot"></span>DAILY CLIMB &middot; ${today}</div>
        ${logoSVG()}
        <p class="title-tag">7 questions. 60 floors. <span>One rooftop.</span></p>

        <button class="title-cta" id="startBtn" type="button">
          <span class="cta-play" aria-hidden="true"></span>
          <span class="cta-label">PLAY TODAY</span>
        </button>
        <div class="press-enter">PRESS ENTER</div>
        <button class="practice-cta" id="practiceBtn" type="button">
          <span class="pc-icon" aria-hidden="true">?</span>
          <span class="pc-text"><b>PRACTICE</b><small>Multiple choice by theme &middot; no timer</small></span>
          <span class="chev" aria-hidden="true">&#8250;</span>
        </button>

        <div class="profile">
          <canvas id="avatar" class="avatar" width="48" height="54" aria-hidden="true"></canvas>
          <div class="profile-text">
            <span id="profileName" class="profile-name">${this.escapeHtml(this.account.name)}</span>
            <span class="profile-stats">Best ${bestFloor}/${FLOORS} &middot; ${gamesPlayed} run${gamesPlayed === 1 ? '' : 's'}</span>
          </div>
          <button id="customizeToggle" class="link-btn" type="button" aria-expanded="false" aria-controls="customize">
            Customize <span class="chev" aria-hidden="true">&#8250;</span>
          </button>
        </div>

        <div id="customize" class="customize" inert>
          <div class="customize-inner">
            <label class="c-row">
              <span class="c-lbl">Name</span>
              <input id="nameInput" class="c-input" type="text" maxlength="20" spellcheck="false"
                value="${this.escapeHtml(this.account.name)}" placeholder="Your handle">
            </label>
            <div class="c-row">
              <span class="c-lbl">Skin</span>
              <div id="skinRow" class="skin-row"></div>
            </div>
            <div class="c-row">
              <span class="c-lbl">Hair</span>
              <div class="seg">
                <button type="button" data-hair="0">Short</button>
                <button type="button" data-hair="1">Long</button>
              </div>
            </div>
          </div>
        </div>
      </div>`;

    this.bindTitle();
  }

  requestQuit() {
    if (this.state === 'title') return;
    if (this.state === 'practice') return this.practice.back();
    if (this.state === 'end' || this.quitArmed) {
      audio.sfx.click();
      this.showTitle();
      return;
    }
    this.quitArmed = true;
    const btn = $('quitBtn');
    btn.classList.add('armed');
    btn.querySelector('.q-label').textContent = 'Leave run?';
    clearTimeout(this.quitTimer);
    this.quitTimer = setTimeout(() => this.resetQuit(), 2800);
  }

  resetQuit() {
    this.quitArmed = false;
    clearTimeout(this.quitTimer);
    const btn = $('quitBtn');
    btn.classList.remove('armed');
    btn.querySelector('.q-label').textContent = 'Menu';
  }

  refreshLook() {
    this.scene.setLook(this.look);
    this.saveLook();
    document.querySelectorAll('#customize .sw').forEach((b, i) => {
      b.classList.toggle('on', i === this.look.skin);
      b.setAttribute('aria-pressed', String(i === this.look.skin));
    });
    document.querySelectorAll('#customize [data-hair]').forEach((b) => {
      const on = Number(b.dataset.hair) === this.look.hair;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
    });
    this.drawAvatar();
  }

  drawAvatar() {
    const cv = $('avatar');
    if (!cv) return;
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    c.setTransform(cv.width / 16, 0, 0, cv.width / 16, 0, 0);
    this.scene.drawCharacter(c, 3, 0.5);
  }

  bindTitle() {
    const ov = $('overlay');
    ov.querySelector('#startBtn').addEventListener('click', () => this.start());
    ov.querySelector('#practiceBtn').addEventListener('click', () => {
      audio.init();
      audio.sfx.click();
      this.practice.open();
    });

    const toggle = ov.querySelector('#customizeToggle');
    const panel = ov.querySelector('#customize');
    toggle.addEventListener('click', () => {
      const open = !panel.classList.contains('open');
      panel.classList.toggle('open', open);
      panel.inert = !open;
      toggle.setAttribute('aria-expanded', String(open));
      audio.init();
      audio.sfx.click();
    });

    const skins = ov.querySelector('#skinRow');
    SKINS.forEach((col, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sw';
      b.style.background = col;
      b.setAttribute('aria-label', 'Skin tone ' + (i + 1));
      b.addEventListener('click', () => {
        this.look.skin = i;
        this.refreshLook();
        audio.init();
        audio.sfx.click();
      });
      skins.appendChild(b);
    });

    ov.querySelectorAll('[data-hair]').forEach((b) => {
      b.addEventListener('click', () => {
        this.look.hair = Number(b.dataset.hair);
        this.refreshLook();
        audio.init();
        audio.sfx.click();
      });
    });

    const input = ov.querySelector('#nameInput');
    const applyName = () => {
      this.account.name = (input.value || '').trim() || 'Trader';
      input.value = this.account.name;
      this.saveAccount();
      ov.querySelector('#profileName').textContent = this.account.name;
    };
    input.addEventListener('change', applyName);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        e.stopPropagation();
        applyName();
        input.blur();
      }
    });

    this.refreshLook();
  }

  start() {
    audio.init();
    document.body.classList.remove('on-title');
    this.runId++;
    this.resetQuit();
    $('quitBtn').hidden = false;
    audio.setRunActive(true);
    this.scores = [];
    this.bonuses = [];
    this.used = new Set();
    this.round = 0;
    this.streak = 0;
    this.scoreShown = 0;
    this.scoreTarget = 0;
    $('hudScore').textContent = '0';
    this.scene.reset();
    this.scene.setRoofArrived(false);
    $('overlay').innerHTML = '';
    this.nextRound();
  }

  // Pick a question of the round's type near the round's difficulty, avoiding
  // questions seen in recent runs (remembered in localStorage).
  pick(type, r) {
    const pool = this.all.filter((q) => q.type === type && !this.used.has(q.id));
    const list = pool.length ? pool : this.all.filter((q) => !this.used.has(q.id));
    const seen = this.loadSeen();
    const q = list
      .map((q) => ({
        q,
        k: Math.abs((q.level || 1) - (r + 1)) + Math.random() * 2.2 + (seen.has(q.id) ? 4 : 0),
      }))
      .sort((a, b) => a.k - b.k)[0].q;
    this.rememberSeen(q.id);
    return q;
  }

  loadSeen() {
    try {
      return new Set(JSON.parse(localStorage.getItem('uptick.seenQuestions') || '[]'));
    } catch {
      return new Set();
    }
  }

  rememberSeen(id) {
    try {
      const list = JSON.parse(localStorage.getItem('uptick.seenQuestions') || '[]').filter((x) => x !== id);
      list.push(id);
      // Keep roughly the last 20 runs' worth of questions.
      localStorage.setItem('uptick.seenQuestions', JSON.stringify(list.slice(-140)));
    } catch {
      /* storage unavailable: no memory between runs */
    }
  }

  nextRound() {
    if (this.round >= ROUNDS) return this.finish();
    const q = this.pick(PLAN[this.round], this.round);
    this.used.add(q.id);
    this.q = q;
    this.tries = 0;
    this.state = 'asking';
    audio.sfx.round(this.round);

    $('hudRound').textContent = `ROUND ${this.round + 1}/${ROUNDS}`;
    $('qMeta').innerHTML = `
      <span class="qtype t-${q.type}"><b>${TYPE_CODE[q.type]}</b>${LABEL[q.type]}</span>
      <span class="qdiff" title="Difficulty">${difficultyDots(q.level || 1)}</span>
      <span class="qround">${this.round + 1 === ROUNDS ? 'FINAL ROUND' : `ROUND ${this.round + 1}/${ROUNDS}`}</span>`;
    const card = $('qcard');
    card.dataset.type = q.type;
    card.classList.remove('enter');
    void card.offsetWidth;
    card.classList.add('enter');
    $('qText').textContent = q.q;
    $('tryMsg').innerHTML = '';
    $('feedback').innerHTML = '';
    $('nextBtn').hidden = true;
    $('timeline').hidden = true;

    $('qwrap').hidden = false;
    $('qwrap').classList.remove('dock');
    $('askView').hidden = false;
    $('resultView').hidden = true;

    this.opts = null;
    this.inp = null;
    this.guess = null;
    this.lastTick = null;

    const timer = $('timer');
    timer.hidden = false;
    timer.className = 'fast';
    timer.style.setProperty('--bonus-w', (BONUS_WINDOW / TIME_LIMIT) * 100 + '%');
    $('timerBonus').textContent = `FAST +${Math.round(BONUS * 100)}`;
    $('timerBar').style.width = '100%';
    $('timerNum').textContent = TIME_LIMIT;

    if (q.type === 'mcq') this.renderMcq(q);
    else this.renderInput(q);
    this.renderHud();

    this.qStart = performance.now();
  }

  renderMcq(q) {
    const box = $('answer');
    box.innerHTML = '';
    this.opts = shuffle(q.options).map((text, i) => {
      const b = document.createElement('button');
      b.className = 'opt';
      b.innerHTML = `<span class="k">${i + 1}</span><span></span>`;
      b.lastChild.textContent = text;
      b.addEventListener('click', () => this.pickOpt(i));
      box.appendChild(b);
      return { text, el: b };
    });
  }

  pickOpt(i) {
    if (this.state !== 'asking') return;
    const o = this.opts[i];
    if (o.el.disabled) return;
    if (o.text === this.q.answer) {
      o.el.classList.add('right');
      this.reveal(this.tries === 0 ? 1 : 0.5, this.tries === 0 ? 'Correct.' : 'Correct on the second try.');
    } else if (this.tries === 0) {
      this.tries = 1;
      o.el.classList.add('wrong');
      o.el.disabled = true;
      audio.sfx.wrong();
      $('tryMsg').innerHTML = '<span class="bad">Not quite.</span> One more try for half points.';
    } else {
      o.el.classList.add('wrong');
      this.opts.find((x) => x.text === this.q.answer).el.classList.add('right');
      this.reveal(0, 'Missed.');
    }
  }

  renderInput(q) {
    const box = $('answer');
    const ph = q.type === 'date' ? 'Type a year' : q.type === 'number' ? 'Type a number' : 'Type a name';
    box.innerHTML = `<div class="field"><input id="inp" autocomplete="off" spellcheck="false" placeholder="${ph}"><button id="lock">Lock in</button></div>`;
    this.inp = $('inp');
    this.inp.focus();
    $('lock').addEventListener('click', () => this.submit());
    if (q.type !== 'name') this.buildTimeline(q);
    this.inp.addEventListener('input', () => {
      audio.sfx.type();
      this.previewGuess();
    });
  }

  pos(v) {
    const [a, b] = this.q.range;
    const x = this.q.type === 'number'
      ? (Math.log(v) - Math.log(a)) / (Math.log(b) - Math.log(a))
      : (v - a) / (b - a);
    return Math.max(0, Math.min(1, x)) * 100;
  }

  buildTimeline(q) {
    const tl = $('timeline');
    tl.hidden = false;
    const [a, b] = q.range;
    let ticks = q.ticks || [];
    if (q.type === 'number') {
      ticks = [];
      for (let v = Math.pow(10, Math.ceil(Math.log10(a))); v <= b; v *= 10) {
        ticks.push({ v, l: fmtBig(v) });
      }
    }
    const f = q.type === 'number' ? fmtBig : fmt;
    const all = [{ v: a, l: f(a), end: true }, ...ticks, { v: b, l: f(b), end: true }];
    tl.innerHTML =
      '<div class="axis"></div>' +
      all.map((t) => `<div class="tick${t.end ? '' : ' top'}" style="left:${this.pos(t.v)}%"><span>${t.l}</span></div>`).join('') +
      '<div class="gap"></div><div class="mk truth"><span></span></div><div class="mk guess" hidden><span></span></div>';
  }

  parse(raw) {
    const s = String(raw).trim().replace(',', '.');
    if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
    return Number(s);
  }

  previewGuess() {
    if (this.q.type === 'name') return;
    const v = this.parse(this.inp.value);
    const g = $('timeline').querySelector('.guess');
    if (v === null || (this.q.type === 'number' && v <= 0)) {
      g.hidden = true;
      return;
    }
    g.hidden = false;
    g.style.left = this.pos(v) + '%';
    g.firstChild.textContent = fmt(v);
  }

  submit() {
    if (this.state !== 'asking') return;
    const q = this.q;
    if (q.type === 'name') {
      if (!this.inp.value.trim()) return this.shake();
      const s = scoreName(this.inp.value, q.accepted);
      return this.reveal(s, s ? 'Correct.' : `It was ${q.display}.`);
    }
    const v = this.parse(this.inp.value);
    if (v === null || (q.type === 'number' && v <= 0)) return this.shake();
    this.guess = v;
    if (q.type === 'date') {
      const s = scoreDate(v, q.answer, q.precise, q.tol);
      const e = Math.abs(v - q.answer);
      this.reveal(s, e === 0 ? 'Exactly right.' : `Off by ${e} year${e > 1 ? 's' : ''}.`);
    } else {
      const s = scoreNumber(v, q.answer, q.precise, q.tolFactor);
      const ratio = Math.max(v / q.answer, q.answer / v);
      this.reveal(s, ratio < 1.05 ? 'Almost spot on.' : `Off by a factor of ${Math.round(ratio * 10) / 10}.`);
    }
  }

  shake() {
    this.inp.classList.remove('shake');
    void this.inp.offsetWidth;
    this.inp.classList.add('shake');
  }

  total() {
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    return sum(this.scores) + sum(this.bonuses);
  }

  tickTimer() {
    const el = (performance.now() - this.qStart) / 1000;
    const left = Math.max(0, TIME_LIMIT - el);
    $('timerBar').style.width = (left / TIME_LIMIT) * 100 + '%';
    $('timerNum').textContent = Math.ceil(left);
    const t = $('timer');
    t.classList.toggle('fast', el < BONUS_WINDOW);
    t.classList.toggle('low', left <= 5);
    t.classList.toggle('crit', left <= 3);
    const sec = Math.ceil(left);
    if (left <= 3 && left > 0 && sec !== this.lastTick) {
      this.lastTick = sec;
      audio.sfx.tick();
    }
    if (left <= 0) this.timeUp();
  }

  timeUp() {
    if (this.state !== 'asking') return;
    const q = this.q;
    if (q.type === 'mcq') {
      this.opts.find((o) => o.text === q.answer).el.classList.add('right');
      return this.reveal(0, "Time's up.");
    }
    if (this.inp && this.inp.value.trim()) this.submit();
    if (this.state !== 'asking') return;
    this.reveal(0, q.type === 'name' ? `Time's up. It was ${q.display}.` : "Time's up.");
  }

  spawnScorePop(points) {
    if (!points || points <= 0) return;

    // Spots on the left / right flanks of the central tower.
    const spots = [
      { x: 28, y: 28, rot: -6 },
      { x: 72, y: 28, rot: 6 },
      { x: 26, y: 42, rot: -4 },
      { x: 74, y: 42, rot: 4 },
      { x: 30, y: 54, rot: -5 },
      { x: 70, y: 54, rot: 5 },
    ];
    let idx = Math.floor(Math.random() * spots.length);
    if (idx === this.lastPopSpot) idx = (idx + 1) % spots.length;
    this.lastPopSpot = idx;
    const spot = spots[idx];

    // Cycle through the palette so consecutive pops never share a color.
    const POP_COLORS = ['gold', 'green', 'pink', 'cyan', 'violet', 'orange'];
    this.popColor = ((this.popColor ?? Math.floor(Math.random() * POP_COLORS.length)) + 1) % POP_COLORS.length;
    const tier = POP_COLORS[this.popColor];
    const pop = document.createElement('div');
    pop.className = `score-pop ${tier}`;
    pop.style.left = `${spot.x + (Math.random() - 0.5) * 3}%`;
    pop.style.top = `${spot.y + (Math.random() - 0.5) * 4}%`;
    pop.style.setProperty('--rot', `${spot.rot}deg`);

    const sparks = Array.from({ length: 10 }, (_, i) => {
      const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.5;
      const dist = 60 + Math.random() * 45;
      return `<i style="--dx:${Math.round(Math.cos(ang) * dist)}px;--dy:${Math.round(Math.sin(ang) * dist)}px;--d:${Math.round(Math.random() * 60)}ms"></i>`;
    }).join('');

    pop.innerHTML = `<span class="sp-sparks">${sparks}</span><span class="sp-num">+${points}</span>`;
    document.body.appendChild(pop);
    pop.querySelector('.sp-num').addEventListener('animationend', () => pop.remove(), { once: true });
  }

  isPerfectRun() {
    return this.scores.length >= ROUNDS && this.scores.every((s) => s >= PERFECT);
  }

  // Altitude after the current round. The rooftop (1) is only reachable on the
  // last round with a perfect run; otherwise the climb is capped per round.
  computeAltitude() {
    const isLastRound = this.round + 1 >= ROUNDS;
    if (isLastRound && this.isPerfectRun()) return 1;
    const rawAlt = this.total() / (ROUNDS * ROOFTOP_AVG);
    const roundCap = ((this.round + 1) / ROUNDS) * MAX_NON_PERFECT;
    return Math.max(0, Math.min(roundCap, rawAlt * MAX_NON_PERFECT));
  }

  reveal(score, msg) {
    this.state = 'reveal';
    const q = this.q;
    const elapsed = (performance.now() - this.qStart) / 1000;
    const bonus = score >= BONUS_MIN && elapsed <= BONUS_WINDOW ? BONUS : 0;
    this.scores.push(score);
    this.bonuses.push(bonus);
    $('timer').classList.remove('fast');

    const totalPts = Math.round((score + bonus) * 100);
    if (totalPts > 0) this.spawnScorePop(totalPts);

    if (this.inp) this.inp.disabled = true;
    const lock = $('lock');
    if (lock) lock.disabled = true;
    if (this.opts) this.opts.forEach((o) => { o.el.disabled = true; });

    if (q.type === 'date' || q.type === 'number') {
      const tl = $('timeline');
      const t = tl.querySelector('.truth');
      const gap = tl.querySelector('.gap');
      t.firstChild.textContent = fmt(q.answer);
      setTimeout(() => {
        t.style.left = this.pos(q.answer) + '%';
        t.classList.add('show');
        if (typeof this.guess === 'number') {
          const a = this.pos(this.guess);
          const b = this.pos(q.answer);
          gap.style.left = Math.min(a, b) + '%';
          gap.style.width = Math.abs(a - b) + '%';
          gap.classList.add('show');
        }
        audio.sfx.reveal();
      }, 300);
    }

    if (score >= 0.6) {
      audio.sfx.correct(this.streak);
      this.streak++;
    } else if (score > 0) {
      audio.sfx.partial(this.streak);
      this.streak = 0;
    } else {
      audio.sfx.wrong();
      this.streak = 0;
    }
    if (bonus) setTimeout(() => audio.sfx.bonus(), 160);

    const pts = Math.round(score * 100);
    const v = verdict(score);
    const bonusTxt = bonus ? `<span class="bonus">⚡ +${Math.round(bonus * 100)} speed · ${elapsed.toFixed(1)}s</span>` : '';
    const ansTxt = q.type === 'mcq' && score < 1 ? '<div class="ans"></div>' : '';
    $('feedback').innerHTML = `
      <div class="fb-head">
        <span class="stamp ${v.cls}">${v.txt}</span>
        <span class="pts ${v.cls}">+${pts}</span>
        ${bonusTxt}
      </div>
      <div class="fb-msg">${msg}</div>
      ${ansTxt}
      <div class="fact"><b>DID YOU KNOW</b><span></span></div>`;
    if (ansTxt) $('feedback').querySelector('.ans').textContent = `Answer: ${q.answer}`;
    const factEl = $('feedback').querySelector('.fact');
    factEl.querySelector('span').textContent = q.fact || '';
    factEl.hidden = !q.fact;
    this.renderHud();

    $('askView').hidden = true;
    $('resultView').hidden = false;
    $('qwrap').classList.add('dock');

    const isLastRound = this.round + 1 >= ROUNDS;
    this.scene.setTarget(this.computeAltitude());
    this.scene.setRoofArrived(isLastRound && this.isPerfectRun());

    const nb = $('nextBtn');
    nb.textContent = isLastRound ? 'See the view ›' : 'Next ›';
    setTimeout(() => {
      if (this.state === 'reveal') nb.hidden = false;
    }, 700);
  }

  advance() {
    if (this.state !== 'reveal' || $('nextBtn').hidden) return;
    audio.sfx.click();
    this.round++;
    this.nextRound();
  }

  finish() {
    this.state = 'end';
    $('timer').hidden = true;
    $('qwrap').hidden = true;
    const sum = this.total();
    this.round = ROUNDS - 1;
    const alt = this.computeAltitude();
    const perfect = this.isPerfectRun();
    const floorReached = Math.round(alt * FLOORS);

    this.account.gamesPlayed += 1;
    this.newBest = floorReached > this.account.bestFloor && floorReached > 0;
    if (floorReached > this.account.bestFloor) {
      this.account.bestFloor = floorReached;
    }
    this.saveAccount();

    this.scene.setTarget(alt);
    this.scene.setRoofArrived(perfect);

    let wait = 2600;
    if (perfect) {
      wait = 9000;
      audio.sfx.heli();
      const run = this.runId;
      setTimeout(() => { if (this.runId === run) this.scene.startHeli(); }, 2600);
    }
    const run = this.runId;
    setTimeout(() => { if (this.runId === run) this.showEnd(alt, sum, perfect); }, wait);
  }

  showEnd(alt, sum, perfect) {
    if (this.state !== 'end') return;
    const base = this.scores.reduce((a, b) => a + b, 0);
    const bonusSum = this.bonuses.reduce((a, b) => a + b, 0);
    const title = perfect ? 'Perfect. Helicopter out.'
      : alt >= 0.85 ? 'First stars'
      : alt >= 0.6 ? 'Sunset'
      : alt >= 0.35 ? 'Golden hour'
      : 'Still daylight';
    const rows = this.scores
      .map((sc, i) => {
        const type = PLAN[i];
        const v = verdict(sc);
        const b = this.bonuses[i] ? `<em>+${Math.round(this.bonuses[i] * 100)}</em>` : '';
        return `<div class="rr">
          <span class="qtype t-${type} mini"><b>${TYPE_CODE[type]}</b></span>
          <span class="rr-label">${LABEL[type].toLowerCase()}</span>
          <span class="rr-bar"><i class="${v.cls}" style="width:${Math.round(sc * 100)}%"></i></span>
          <span class="rr-pts">${Math.round(sc * 100)}${b}</span>
        </div>`;
      })
      .join('');
    const floor = Math.round(alt * FLOORS);
    const hits = this.scores.filter((x) => x >= 0.75).length;
    $('overlay').innerHTML = `
      <div class="card end-card${perfect ? ' perfect' : ''}">
        <div class="end-kicker">RUN COMPLETE &middot; ${this.escapeHtml(this.account.name)}</div>
        <h1 class="logo">${title}</h1>
        <div class="end-floor">
          <span class="ef-num">${floor}</span>
          <span class="ef-of">/${FLOORS}<br>FLOOR</span>
          ${this.newBest ? '<span class="new-best">NEW BEST</span>' : ''}
        </div>
        <div class="end-stats">
          <div><span>SCORE</span><strong>${Math.round(sum * 100)}</strong></div>
          <div><span>ACCURACY</span><strong>${Math.round((base / ROUNDS) * 100)}%</strong></div>
          <div><span>HITS</span><strong>${hits}/${ROUNDS}</strong></div>
          <div><span>SPEED</span><strong>+${Math.round(bonusSum * 100)}</strong></div>
        </div>
        <div class="res">${rows}</div>
        <button class="title-cta" id="againBtn" type="button"><span class="cta-play" aria-hidden="true"></span><span>PLAY AGAIN</span></button>
        <button id="viewBtn" class="ghost-btn" type="button">Admire the view</button>
      </div>`;
    $('againBtn').addEventListener('click', () => this.start());
    $('viewBtn').addEventListener('click', () => {
      $('overlay').innerHTML = '<button class="title-cta view-again" id="againBtn" type="button"><span class="cta-play" aria-hidden="true"></span><span>PLAY AGAIN</span></button>';
      $('againBtn').addEventListener('click', () => this.start());
    });
  }

  onKey(e) {
    if (e.key === 'm' || e.key === 'M') {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
      audio.init();
      $('hint').textContent = audio.toggleMute() ? 'Sound off (M)' : HINT;
      return;
    }
    if ((e.key === 'f' || e.key === 'F') && !(document.activeElement && document.activeElement.tagName === 'INPUT')) {
      return this.toggleFullscreen();
    }
    if (e.key === 'Escape') {
      if (document.activeElement && document.activeElement.tagName === 'INPUT') {
        document.activeElement.blur();
        return;
      }
      return this.requestQuit();
    }
    audio.init();
    if (this.state === 'practice') return this.practice.onKey(e);
    if (this.state === 'title' && e.key === 'Enter' && !(document.activeElement && document.activeElement.tagName === 'INPUT')) {
      return this.start();
    }
    if (this.state === 'end' && e.key === 'Enter' && $('againBtn')) return this.start();
    if (this.state === 'asking') {
      if (this.q.type === 'mcq' && /^[1-4]$/.test(e.key)) return this.pickOpt(Number(e.key) - 1);
      if (this.q.type !== 'mcq' && e.key === 'Enter') return this.submit();
    }
    if (this.state === 'reveal' && (e.key === 'Enter' || e.key === ' ')) {
      e.preventDefault();
      this.advance();
    }
  }
}