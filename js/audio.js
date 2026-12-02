let ctx;
let muted = false;

// ---------------------------------------------------------------------------
// New York street ambience (100 % Web Audio API)
//   streetBus → lowpass (distance) → compressor → destination
//   - rumble   : brown-noise traffic bed (warm, low)
//   - air      : soft pink-noise city air
//   - events   : car pass-bys (panned, doppler), horns, distant sirens, bus air brakes
// ---------------------------------------------------------------------------
// Overall street loudness, kept below the game's UI sounds.
const STREET_VOLUME = 0.3;
// During a run the street drops into the background (fewer, far-away horns).
const IN_RUN_VOLUME = 0.22;
let inRun = false;
let streetStarted = false;
let streetBus = null;
let streetTone = null;
let reverbSend = null;
let noiseBufs = {};
let streetTimer = null;
let sirenActive = false;
let lastSiren = 0;
let lastBrake = 0;

// Wind at altitude
let windStarted = false;
let windGain = null;
let windFilter = null;

let currentAlt = 0;
let gustTimer = null;
let lastWaveSample = 0;
let gustGainMult = 1;

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function init() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (ctx.state === 'suspended') {
    ctx.resume();
  }

  ensureStreet();
  ensureWindSynth();
  applyMuteState();
}

function createNoiseBuffer(seconds, mode = 'white') {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);

  if (mode === 'white') {
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  if (mode === 'brown') {
    let last = 0;
    for (let i = 0; i < len; i++) {
      last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
      data[i] = last * 3.5;
    }
    return buf;
  }

  if (mode === 'pink') {
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    return buf;
  }

  // 'soft' : gentle noise for the altitude wind
  let b0 = 0, b1 = 0, b2 = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    b0 = 0.996 * b0 + white * 0.032;
    b1 = 0.982 * b1 + white * 0.038;
    b2 = 0.945 * b2 + white * 0.052;
    data[i] = (b0 + b1 + b2 + white * 0.05) * 0.34;
  }
  return buf;
}

function noise(mode, seconds = 6) {
  if (!noiseBufs[mode]) noiseBufs[mode] = createNoiseBuffer(seconds, mode);
  return noiseBufs[mode];
}

function loopNoise(mode) {
  const src = ctx.createBufferSource();
  src.buffer = noise(mode);
  src.loop = true;
  return src;
}

// Short synthetic "street canyon" reverb: decaying stereo noise.
function makeImpulse(seconds = 1.6) {
  const len = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      // early slap-back from buildings + diffuse tail
      const slap = i > ctx.sampleRate * 0.045 && i < ctx.sampleRate * 0.06 ? 0.6 : 0;
      d[i] = (Math.random() * 2 - 1) * (Math.pow(1 - t, 3.2) * 0.5 + slap * Math.random());
    }
  }
  return buf;
}

function makePanner(pan = 0) {
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    return p;
  }
  return ctx.createGain(); // very old Safari: mono fallback
}

function ensureStreet() {
  if (!ctx || streetStarted) return;
  streetStarted = true;

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -24;
  comp.knee.value = 12;
  comp.ratio.value = 5;
  comp.attack.value = 0.004;
  comp.release.value = 0.25;
  comp.connect(ctx.destination);

  // Distance filter: wide open in the street, muffled high up.
  streetTone = ctx.createBiquadFilter();
  streetTone.type = 'lowpass';
  streetTone.frequency.value = 7000;
  streetTone.Q.value = 0.5;
  streetTone.connect(comp);

  streetBus = ctx.createGain();
  streetBus.gain.value = 0.0001;
  streetBus.connect(streetTone);

  const verb = ctx.createConvolver();
  verb.buffer = makeImpulse();
  const verbOut = ctx.createGain();
  verbOut.gain.value = 0.5;
  verb.connect(verbOut);
  verbOut.connect(streetBus);
  reverbSend = verb;

  // Traffic rumble: warm, low, slowly breathing.
  const rumble = loopNoise('brown');
  const rLp = ctx.createBiquadFilter();
  rLp.type = 'lowpass';
  rLp.frequency.value = 260;
  const rGain = ctx.createGain();
  rGain.gain.value = 0.08;
  const rLfo = ctx.createOscillator();
  rLfo.frequency.value = 0.07;
  const rLfoG = ctx.createGain();
  rLfoG.gain.value = 0.022;
  rLfo.connect(rLfoG);
  rLfoG.connect(rGain.gain);
  rumble.connect(rLp);
  rLp.connect(rGain);
  rGain.connect(streetBus);

  // City air: very soft, no hiss.
  const air = loopNoise('pink');
  const aLp = ctx.createBiquadFilter();
  aLp.type = 'lowpass';
  aLp.frequency.value = 900;
  const aHp = ctx.createBiquadFilter();
  aHp.type = 'highpass';
  aHp.frequency.value = 120;
  const aGain = ctx.createGain();
  aGain.gain.value = 0.035;
  air.connect(aHp);
  aHp.connect(aLp);
  aLp.connect(aGain);
  aGain.connect(streetBus);

  rumble.start();
  air.start(0, rand(0, 4));
  rLfo.start();

  scheduleStreetEvents();
}

function streetLevel() {
  // 1 in the street, fading out as the cabin climbs.
  return Math.pow(Math.max(0, 1 - currentAlt / 0.55), 1.4);
}

function streetCanPlay() {
  return ctx && !muted && ctx.state === 'running' && !document.hidden;
}

function scheduleStreetEvents() {
  clearTimeout(streetTimer);
  streetTimer = setTimeout(() => {
    if (streetCanPlay()) {
      const lvl = streetLevel();
      const now = ctx.currentTime;
      if (inRun) {
        // Background only: some traffic, a rare muffled horn, no sirens or brakes.
        if (lvl > 0.02 && Math.random() < 0.3) carPass();
        if (Math.random() < 0.025) hornEvent(true);
      } else if (lvl > 0.02) {
        if (Math.random() < 0.5) carPass();
        if (Math.random() < 0.12) hornEvent();
        if (!sirenActive && now - lastSiren > 35 && Math.random() < 0.05) siren();
        if (now - lastBrake > 18 && Math.random() < 0.04) airBrake();
      } else if (Math.random() < 0.12) {
        // From high up the city is a faint, far-away murmur of horns.
        hornEvent(true);
      }
    }
    scheduleStreetEvents();
  }, rand(700, 1600));
}

function envGain(peak, t0, attack, hold, release) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + attack);
  g.gain.setValueAtTime(peak, t0 + attack + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + hold + release);
  return g;
}

// A car or taxi driving by: tyre/air swoosh + engine hum, panned across, with doppler.
function carPass() {
  const t0 = ctx.currentTime + 0.02;
  const truck = Math.random() < 0.18;
  const dur = truck ? rand(3.2, 4.6) : rand(2, 3.4);
  const mid = t0 + dur * rand(0.42, 0.55);
  const end = t0 + dur;
  const dir = Math.random() < 0.5 ? -1 : 1;
  const peak = (truck ? 0.16 : 0.11) * rand(0.6, 1);

  const pan = makePanner(-0.85 * dir);
  if (pan.pan) {
    pan.pan.setValueAtTime(-0.85 * dir, t0);
    pan.pan.linearRampToValueAtTime(0.85 * dir, end);
  }
  pan.connect(streetBus);

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t0);
  env.gain.exponentialRampToValueAtTime(peak, mid);
  env.gain.exponentialRampToValueAtTime(0.0001, end);
  env.connect(pan);

  // swoosh
  const n = loopNoise('pink');
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 0.7;
  bp.frequency.setValueAtTime(320, t0);
  bp.frequency.exponentialRampToValueAtTime(truck ? 620 : 950, mid);
  bp.frequency.exponentialRampToValueAtTime(280, end);
  n.connect(bp);
  bp.connect(env);
  n.start(t0, rand(0, 5));
  n.stop(end + 0.05);

  // engine with doppler shift
  const f = truck ? rand(42, 55) : rand(58, 88);
  const eng = ctx.createOscillator();
  eng.type = 'sawtooth';
  eng.frequency.setValueAtTime(f * 1.07, t0);
  eng.frequency.linearRampToValueAtTime(f * 1.04, mid - 0.15);
  eng.frequency.linearRampToValueAtTime(f * 0.93, mid + 0.25);
  const eLp = ctx.createBiquadFilter();
  eLp.type = 'lowpass';
  eLp.frequency.value = truck ? 180 : 240;
  const eG = ctx.createGain();
  eG.gain.value = truck ? 0.9 : 0.55;
  eng.connect(eLp);
  eLp.connect(eG);
  eG.connect(env);
  eng.start(t0);
  eng.stop(end + 0.05);
}

// Car horn: two detuned square voices (classic dual-tone horn), filtered by distance.
const HORNS = [
  [370, 466], [415, 523], [349, 440], [311, 392], [440, 554], [392, 494],
];

function honk(t0, len, voice, pan, dist) {
  const out = envGain(0.075 * dist, t0, 0.012, Math.max(0.01, len - 0.05), 0.06);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900 + 2100 * dist;
  lp.Q.value = 0.9;
  const body = ctx.createBiquadFilter();
  body.type = 'peaking';
  body.frequency.value = 1400;
  body.gain.value = 4;
  const p = makePanner(pan);

  voice.forEach((f, i) => {
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(f * 0.985, t0);
    o.frequency.linearRampToValueAtTime(f, t0 + 0.03);
    o.detune.value = i ? 6 : -4;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    o.connect(g);
    g.connect(lp);
    o.start(t0);
    o.stop(t0 + len + 0.1);
  });

  lp.connect(body);
  body.connect(out);
  out.connect(p);
  p.connect(streetBus);

  const send = ctx.createGain();
  send.gain.value = 0.35 + (1 - dist) * 0.4;
  out.connect(send);
  send.connect(reverbSend);
}

function hornEvent(far = false) {
  const t = ctx.currentTime + 0.03;
  const voice = pick(HORNS).map((f) => f * rand(0.97, 1.03));
  const pan = rand(-0.8, 0.8);
  const dist = far ? rand(0.15, 0.3) : rand(0.35, 1);
  const pattern = far ? 'single' : pick(['single', 'single', 'double', 'double', 'long', 'triple', 'lean']);

  if (pattern === 'single') honk(t, rand(0.18, 0.38), voice, pan, dist);
  else if (pattern === 'double') {
    honk(t, 0.12, voice, pan, dist);
    honk(t + 0.2, rand(0.18, 0.3), voice, pan, dist);
  } else if (pattern === 'triple') {
    for (let i = 0; i < 3; i++) honk(t + i * 0.16, 0.1, voice, pan, dist);
  } else if (pattern === 'long') {
    honk(t, rand(0.7, 1.2), voice, pan, dist * 0.85);
  } else {
    // someone leaning on the horn
    honk(t, 0.2, voice, pan, dist);
    honk(t + 0.32, rand(1.2, 1.8), voice, pan, dist * 0.8);
  }

  // New York reply: another driver answers.
  if (!far && Math.random() < 0.2) {
    const v2 = pick(HORNS).map((f) => f * rand(0.97, 1.03));
    honk(t + rand(0.45, 1.1), rand(0.15, 0.4), v2, rand(-0.8, 0.8), rand(0.3, 0.8));
  }
}

// Distant emergency siren (wail), slowly drifting across.
function siren() {
  sirenActive = true;
  lastSiren = ctx.currentTime;
  const t0 = ctx.currentTime + 0.05;
  const dur = rand(9, 13);
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.value = 980;
  const lfo = ctx.createOscillator();
  lfo.frequency.value = rand(0.28, 0.4);
  const depth = ctx.createGain();
  depth.gain.value = 330;
  lfo.connect(depth);
  depth.connect(o.frequency);
  // slight doppler drop as it passes
  o.detune.setValueAtTime(40, t0);
  o.detune.linearRampToValueAtTime(-60, t0 + dur);

  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1700;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.022, t0 + dur * 0.4);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  const startPan = rand(-0.9, 0.9);
  const p = makePanner(startPan);
  if (p.pan) p.pan.linearRampToValueAtTime(-startPan * 0.6, t0 + dur);

  o.connect(lp);
  lp.connect(g);
  g.connect(p);
  p.connect(streetBus);
  const send = ctx.createGain();
  send.gain.value = 0.9;
  g.connect(send);
  send.connect(reverbSend);

  o.start(t0);
  lfo.start(t0);
  o.stop(t0 + dur + 0.1);
  lfo.stop(t0 + dur + 0.1);
  o.onended = () => { sirenActive = false; };
}

// Bus air brake "pssshh".
function airBrake() {
  lastBrake = ctx.currentTime;
  const t0 = ctx.currentTime + 0.02;
  const n = loopNoise('white');
  const hp = ctx.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 2200;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(7000, t0);
  lp.frequency.exponentialRampToValueAtTime(3000, t0 + 0.9);
  const g = envGain(0.03, t0, 0.015, 0.08, 0.85);
  const p = makePanner(rand(-0.6, 0.6));
  n.connect(hp);
  hp.connect(lp);
  lp.connect(g);
  g.connect(p);
  p.connect(streetBus);
  n.start(t0, rand(0, 4));
  n.stop(t0 + 1.1);
}

function ensureWindSynth() {
  if (!ctx || windStarted) return;
  windStarted = true;

  const src = ctx.createBufferSource();
  src.buffer = createNoiseBuffer(5, 'soft');
  src.loop = true;

  windFilter = ctx.createBiquadFilter();
  windFilter.type = 'lowpass';
  windFilter.frequency.value = 190;
  windFilter.Q.value = 0.75;

  windGain = ctx.createGain();
  windGain.gain.value = 0.0001;

  src.connect(windFilter);
  windFilter.connect(windGain);
  windGain.connect(ctx.destination);
  src.start();

  scheduleGustFrequency();
}

function scheduleGustFrequency() {
  if (gustTimer) clearTimeout(gustTimer);
  const waitMs = 2000 + Math.random() * 2600;

  gustTimer = setTimeout(() => {
    if (ctx && windFilter && !muted) {
      const now = ctx.currentTime;
      const nextFreq = 140 + Math.random() * 240;
      windFilter.frequency.cancelScheduledValues(now);
      windFilter.frequency.setValueAtTime(windFilter.frequency.value, now);
      windFilter.frequency.linearRampToValueAtTime(nextFreq, now + 1.6);
    }
    scheduleGustFrequency();
  }, waitMs);
}

function updateAmbienceMix(alt) {
  currentAlt = Math.max(0, Math.min(1, alt));

  const nowSec = performance.now() / 1000;
  if (nowSec - lastWaveSample > 0.25) {
    lastWaveSample = nowSec;
    const w1 = 0.5 + 0.3 * Math.sin(nowSec * 0.42) + 0.2 * Math.sin(nowSec * 1.07 + 0.8);
    gustGainMult = 0.68 + w1 * 0.62;
  }
  if (!ctx) return;

  const silent = muted || ctx.state !== 'running';
  const lvl = streetLevel();

  if (streetBus) {
    // A faint far-away city stays audible high up.
    const focus = inRun ? IN_RUN_VOLUME : 1;
    const busVol = silent ? 0.0001 : Math.max(0.0001, STREET_VOLUME * focus * (0.07 + 0.93 * lvl));
    streetBus.gain.setTargetAtTime(busVol, ctx.currentTime, silent ? 0.06 : 0.5);
    // In a run the street is also muffled, so what remains sits far behind.
    const open = inRun ? 1600 : 7000;
    streetTone.frequency.setTargetAtTime(400 + (open - 400) * lvl, ctx.currentTime, 0.5);
  }

  if (windGain) {
    if (silent) {
      windGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
    } else {
      const heightFactor = Math.pow(Math.max(0, (currentAlt - 0.12) / 0.88), 1.5);
      const windVol = Math.max(0.0001, heightFactor * 0.09 * gustGainMult);
      windGain.gain.setTargetAtTime(windVol, ctx.currentTime, 0.28);
    }
  }
}

// true while a run is being played, false on the title screen.
export function setRunActive(v) {
  inRun = !!v;
  updateAmbienceMix(currentAlt);
}

export function setAltitudeAmbience(alt = 0) {
  updateAmbienceMix(alt);
}

export function setStreetAmbience(alt = 0) {
  updateAmbienceMix(alt);
}

function applyMuteState() {
  if (!muted && ctx && ctx.state === 'suspended') ctx.resume();
  updateAmbienceMix(currentAlt);
}

export function toggleMute() {
  muted = !muted;
  applyMuteState();
  return muted;
}

function tone(freq, type, dur, vol = 0.08, delay = 0, slideTo = null) {
  if (muted || !ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  click() { tone(520, 'triangle', 0.06, 0.07, 0, 760); },
  type() { tone(240 + Math.random() * 90, 'sine', 0.035, 0.035); },
  tick() { tone(880, 'sine', 0.045, 0.05); },
  round(r) {
    const base = 330 + r * 35;
    tone(base, 'triangle', 0.12, 0.07, 0);
    tone(base * 1.25, 'triangle', 0.14, 0.07, 0.08);
  },
  wrong() {
    tone(220, 'sawtooth', 0.18, 0.055, 0, 145);
  },
  partial() {
    tone(440, 'triangle', 0.12, 0.07, 0);
    tone(554.37, 'triangle', 0.16, 0.07, 0.08);
  },
  correct(streak = 0) {
    const boost = Math.min(streak, 6) * 24;
    tone(523.25 + boost, 'triangle', 0.12, 0.08, 0);
    tone(659.25 + boost, 'triangle', 0.12, 0.08, 0.07);
    tone(783.99 + boost, 'triangle', 0.22, 0.09, 0.14);
  },
  bonus() {
    tone(1046.5, 'sine', 0.14, 0.07, 0);
    tone(1318.5, 'sine', 0.22, 0.07, 0.07);
  },
  reveal() {
    tone(587.33, 'sine', 0.18, 0.06, 0, 880);
  },
  rooftop() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      tone(f, 'triangle', 0.25, 0.075, i * 0.11);
    });
  },
  heli() {
    for (let i = 0; i < 8; i++) {
      tone(95, 'sawtooth', 0.16, 0.045, i * 0.18, 82);
    }
  },
};