import { buildLayouts, drawZone } from './floors.js';
export const WORLD = 1200;
const TOP = WORLD + 70;
// Tower geometry (world px). Floors are 20 px tall above a 50 px lobby.
const LOBBY = 50;
const FH = 20;
const NFLOORS = Math.round((TOP - LOBBY) / FH);
const SHAFT_W = 26;
// Floor with a small "BUY THE DIP / SHORT THE VIX" poster on the wall (mid-tower).
const SIGN_FLOOR = 24;

// Tiny bitmap fonts so signs stay crisp on the low-res canvas.
const PIXEL_FONT = {
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  I: ['111', '010', '010', '010', '010', '010', '111'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  1: ['010', '110', '010', '010', '111'],
  5: ['111', '100', '111', '001', '111'],
  8: ['111', '101', '111', '101', '111'],
};

// 3x3 micro font for very small labels (food cart).
const MICRO_FONT = {
  H: ['101', '111', '101'],
  A: ['010', '111', '101'],
  L: ['100', '100', '111'],
};

function pixelTextWidth(text, font = PIXEL_FONT) {
  return [...text].reduce((w, ch) => w + font[ch][0].length + 1, -1);
}

// Draws text with whole-pixel rectangles; (x, y) is the top-left corner.
function drawPixelText(c, text, x, y, color, font = PIXEL_FONT) {
  c.fillStyle = color;
  let cx = Math.round(x);
  const cy = Math.round(y);
  for (const ch of text) {
    const rows = font[ch];
    rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) if (row[rx] === '1') c.fillRect(cx + rx, cy + ry, 1, 1);
    });
    cx += rows[0].length + 1;
  }
}
const CAR_W = 20;
const CAR_H = 19;
// Rooftop arrival: the cabin overshoots the roof by ARRIVE_OVER px, holds, then levels.
const ARRIVE_OVER = 9;
const ARRIVE_HOLD = 1;
const ARRIVE_SETTLE = 0.55;

export const SKINS = ['#ffdbb4', '#e8b48a', '#c68642', '#8d5524', '#5c3a21', '#3b2417'];

const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
function mix(c1, c2, t) {
  const a = hex(c1), b = hex(c2);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}

const PAL = {
  day:    { skyTop: '#5b9bd5', skyBot: '#dbe7f4', far: '#93a8c1', mid: '#627892', near: '#334458', tower: '#161b24', glass: '#28384d', winOff: '#3d516b', winOn: '#fef08a' },
  sunset: { skyTop: '#2e296e', skyBot: '#f59356', far: '#99769e', mid: '#685375', near: '#322b40', tower: '#151421', glass: '#2b2840', winOff: '#484261', winOn: '#fde68a' },
  night:  { skyTop: '#080c15', skyBot: '#1b263b', far: '#1c2536', mid: '#131a27', near: '#0c111b', tower: '#0f131c', glass: '#1a2333', winOff: '#1f293b', winOn: '#fde047' },
};

// Blend an 'rgb(r,g,b)' string (as returned by colorAt) with a hex color.
function mixRgb(rgb, hexCol, t) {
  const a = rgb.match(/\d+/g).map(Number);
  const b = hex(hexCol);
  return `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], t))).join(',')})`;
}

function colorAt(key, alt) {
  const k = 0.55;
  if (alt <= k) return mix(PAL.day[key], PAL.sunset[key], smooth(0, k, alt));
  return mix(PAL.sunset[key], PAL.night[key], smooth(k, 1, alt));
}

function rng(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

function hash(a, b, c) {
  let n = (a * 374761393 + b * 668265263 + c * 2147483647) >>> 0;
  n = (((n ^ (n >>> 13)) >>> 0) * 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function genLayer(seed, width, minW, maxW, minH, maxH, tanks) {
  const r = rng(seed);
  const out = [];
  let x = -10;
  while (x < width + 10) {
    const w = Math.floor(minW + r() * (maxW - minW));
    const h = Math.floor(minH + r() * (maxH - minH));
    out.push({ x, w, h, spire: r() < 0.18, tank: tanks && r() < 0.4, seed: Math.floor(r() * 1e6) });
    x += w + Math.floor(r() * 4);
  }
  return out;
}

const COAT_COLORS = [
  '#1e293b', '#0f172a', '#334155', '#475569', '#b45309',
  '#dc2626', '#0284c7', '#1d4ed8', '#047857', '#6d28d9', '#be185d', '#d97706',
];
const SEDAN_COLORS = ['#e2e8f0', '#1e293b', '#b91c1c', '#1d4ed8', '#475569', '#0f766e'];
const PANT_COLORS = ['#0f172a', '#1e293b', '#334155', '#1e3a5f', '#27272a'];

export class Scene {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.alt = 0;
    this.target = 0;
    this.t = 0;
    this.look = { skin: 3, hair: 1 };
    this.heli = null;
    this.roofArrived = false;
    this.visited = new Set();
    this.hereFloor = -1;
    this.glow = new Map();
    this.carts = [];
    this.pedestrians = [];
    this.resize(canvas.width, canvas.height);
  }

  resize(w, h) {
    this.W = w;
    this.H = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = true;

    this.TW = Math.max(110, Math.min(196, Math.round((w * 0.42) / 2) * 2));
    this.tx = Math.round(w / 2 - this.TW / 2);
    this.shaftX = Math.round(this.tx + this.TW / 2 - SHAFT_W / 2);
    this.zones = [
      { x: this.tx + 3, w: this.shaftX - 1 - (this.tx + 3) },
      { x: this.shaftX + SHAFT_W + 1, w: this.tx + this.TW - 3 - (this.shaftX + SHAFT_W + 1) },
    ];
    this.layouts = buildLayouts(NFLOORS, Math.min(this.zones[0].w, this.zones[1].w));
    this.groundY = Math.round(h - 28);
    // Screen Y of the cabin floor once it has left the street (centered vertically).
    this.cabY = Math.round(h * 0.5);
    // Camera height at alt = 1: the cabin floor lands exactly on the roof.
    this.camRoof = TOP + 5 - this.groundY + this.cabY;
    // Skyline layers with real building heights (world px, the main tower is ~1270).
    // `par` is the perspective scale: farther layers look smaller and move less,
    // so from the street the neighbours tower over you and from the top they sit below.
    this.layers = [
      { key: 'far',  par: 0.14, wins: 'dots', blds: genLayer(11, w, 16, 32, 420, 1000, false) },
      { key: 'mid',  par: 0.32, wins: 'full', blds: genLayer(23, w, 24, 46, 320, 900, false) },
      { key: 'near', par: 0.6,  wins: 'full', blds: genLayer(37, w, 28, 52, 180, 700, true) },
    ];
    const area = (w * h) / (480 * 270);
    this.stars = Array.from({ length: Math.round(75 * area) }, (_, i) => ({
      x: hash(i, 1, 7) * w,
      y: hash(i, 2, 7) * h * 0.56,
      r: hash(i, 3, 7) < 0.18 ? 1.5 : 0.9,
    }));
    this.clouds = Array.from({ length: Math.max(4, Math.round(5 * (w / 480))) }, (_, i) => ({
      x: hash(i, 4, 9) * w,
      y: h * 0.08 + hash(i, 5, 9) * h * 0.30,
      w: 36 + hash(i, 6, 9) * 36,
    }));

    this.carts = [
      { x: this.tx - 54, accent: '#f59e0b', trim: '#dc2626' },
      { x: this.tx + this.TW + 34, accent: '#fbbf24', trim: '#ea580c' },
    ];

    // Two-lane traffic, mostly yellow cabs. Same speed within a lane so cars never overlap.
    this.traffic = [];
    const span = w + 140;
    [{ lane: 0, dir: -1, speed: 16 }, { lane: 1, dir: 1, speed: 22 }].forEach((L, li) => {
      let pos = hash(li, 21, 5) * 40;
      let i = 0;
      while (pos < span - 30) {
        const r = hash(i, 22 + li, 5);
        const kind = r < 0.74 ? 'taxi' : r < 0.9 ? 'sedan' : 'van';
        const len = kind === 'van' ? 30 : 25;
        this.traffic.push({
          ...L,
          offset: pos,
          kind,
          len,
          body: SEDAN_COLORS[Math.floor(hash(i, 23 + li, 5) * SEDAN_COLORS.length)],
        });
        pos += len + 70 + hash(i, 24 + li, 5) * 90;
        i++;
      }
      this.trafficSpan = span;
    });

    const count = Math.max(14, Math.round(16 * (w / 480)));
    const pspan = w + 60;
    this.pedestrians = Array.from({ length: count }, (_, i) => ({
      speed: 9 + hash(i, 11, 3) * 8,
      dir: i % 2 === 0 ? 1 : -1,
      offset: (i / count) * pspan + hash(i, 12, 3) * 18,
      skin: SKINS[i % SKINS.length],
      coat: COAT_COLORS[i % COAT_COLORS.length],
      pants: PANT_COLORS[i % PANT_COLORS.length],
      phase: hash(i, 13, 3) * Math.PI * 2,
      depth: (i % 3) * 1.3,
      briefcase: hash(i, 14, 3) < 0.45,
      longHair: hash(i, 15, 3) < 0.45,
    }));
  }

  reset() {
    this.alt = 0;
    this.target = 0;
    this.heli = null;
    this.roofArrived = false;
    this.arrive = null;
    this.visited = new Set();
    this.hereFloor = -1;
    this.glow = new Map();
  }
  setTarget(v) { this.target = clamp(v); }
  setLook(look) { this.look = { ...look }; }
  setRoofArrived(v) {
    this.roofArrived = !!v;
    if (!this.roofArrived) this.arrive = null;
    else if (!this.arrive) this.arrive = { phase: 'climb', t: 0, off: 0 };
  }

  get onRoof() { return !!this.arrive && this.arrive.phase === 'done'; }
  get moving() { return Math.abs(this.target - this.alt) > 0.003; }
  get camY() { return this.alt * this.camRoof + (this.arrive ? this.arrive.off : 0); }
  startHeli() { this.heli = { t: 0 }; }
  get heliDone() { return !!this.heli && this.heli.t >= 1; }

  // World y of the cabin floor for a given altitude (once it has left the street).
  // Includes the first part of the climb, where the cabin leaves the lobby on screen.
  cabinWorld(alt) {
    return alt * this.camRoof + smooth(0, 0.14, alt) * (this.groundY - this.cabY);
  }

  // Make the elevator stop exactly level with a floor (or stay in the lobby).
  snapTarget(v) {
    if (v <= 0 || v >= 0.999 || this.arrive) return v;
    const wf = this.cabinWorld(v);
    if (wf < LOBBY / 2) return 0;
    const k = Math.max(0, Math.min(NFLOORS - 1, Math.round((wf - LOBBY) / FH)));
    const goal = LOBBY + k * FH;
    // cabinWorld is increasing: bisect for the altitude that lands on the floor.
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      if (this.cabinWorld(mid) < goal) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  }

  update(dt) {
    this.t += dt;
    const d = this.snapTarget(this.target) - this.alt;
    if (Math.abs(d) > 0.0002) {
      const step = Math.max(Math.abs(d) * Math.min(1, dt * 1.6), 0.02 * dt);
      this.alt += Math.sign(d) * Math.min(Math.abs(d), step);
    }
    // Lights fade on for the floor the elevator is passing, then back off.
    for (const [k, v] of this.glow) {
      const nv = v - dt * 1.4;
      if (nv <= 0) this.glow.delete(k);
      else this.glow.set(k, nv);
    }
    if (this.alt > 0) {
      const pk = Math.floor((this.cabinWorld(this.alt) + (this.arrive ? this.arrive.off : 0) - LOBBY + 2) / FH);
      if (pk >= 0 && pk < NFLOORS) this.glow.set(pk, Math.min(1, (this.glow.get(pk) || 0) + dt * 6 + 0.1));
    }
    this.hereFloor = -1;
    if (Math.abs(d) < 0.0006 && this.alt > 0 && !this.arrive) {
      const wf = this.cabinWorld(this.alt);
      const k = Math.round((wf - LOBBY) / FH);
      if (k >= 0 && k < NFLOORS && Math.abs(wf - (LOBBY + k * FH)) < 1.2) {
        this.visited.add(k);
        this.hereFloor = k;
      }
    }
    if (this.heli) this.heli.t = Math.min(1, this.heli.t + dt / 7);
    this.updateArrival(dt);
  }

  updateArrival(dt) {
    const a = this.arrive;
    if (!a) return;
    if (a.phase === 'climb') {
      this.target = 1;
      // Overshoot grows as the cabin nears the top, so it rises straight past roof level.
      const near = smooth(0.96, 1, this.alt);
      a.off = ARRIVE_OVER * near;
      if (1 - this.alt < 0.6 / this.camRoof) {
        this.alt = 1;
        a.off = ARRIVE_OVER;
        a.phase = 'hold';
        a.t = 0;
      }
    } else if (a.phase === 'hold') {
      a.t += dt;
      if (a.t >= ARRIVE_HOLD) {
        a.phase = 'settle';
        a.t = 0;
      }
    } else if (a.phase === 'settle') {
      a.t += dt;
      const k = Math.min(1, a.t / ARRIVE_SETTLE);
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      a.off = ARRIVE_OVER * (1 - e);
      if (k >= 1) {
        a.off = 0;
        a.phase = 'done';
      }
    }
  }

  // Perspective projection for a background layer: eye level is the cabin,
  // a building of world height wy at scale `par` (1 = main tower plane).
  layerY(wy, par) {
    const eye = this.camY + this.groundY - this.cabY;
    return Math.round(this.cabY + (eye - wy) * par);
  }

  sy(wy, par = 1) {
    return Math.round(this.groundY - (wy - this.camY * par));
  }

  draw() {
    const c = this.ctx;
    const alt = this.alt;
    this.drawSky(c, alt);
    this.drawSkyObjects(c, alt);
    this.drawLayer(c, this.layers[0], alt);
    this.drawLayer(c, this.layers[1], alt);
    this.drawLayer(c, this.layers[2], alt);
    this.drawStreet(c, alt);
    this.drawTower(c, alt);
    this.drawLobbyEntrance(c, alt);
    this.drawHalalCarts(c, alt);
    this.drawPedestrians(c);
    this.drawRoof(c, alt);
    this.drawCabin(c);
    if (this.heli) this.drawHeli(c);
  }

  drawSky(c, alt) {
    const g = c.createLinearGradient(0, 0, 0, this.H);
    g.addColorStop(0, colorAt('skyTop', alt));
    g.addColorStop(1, colorAt('skyBot', alt));
    c.fillStyle = g;
    c.fillRect(0, 0, this.W, this.H);
  }

  drawSkyObjects(c, alt) {
    const { W, H } = this;
    const night = smooth(0.62, 0.95, alt);
    if (night > 0) {
      for (let i = 0; i < this.stars.length; i++) {
        const s = this.stars[i];
        c.globalAlpha = night * (0.45 + 0.55 * Math.sin(this.t * 2 + i));
        c.fillStyle = '#f8fafc';
        c.beginPath();
        c.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        c.fill();
      }
      c.globalAlpha = night;
      const mx = Math.round(W * 0.18);
      const my = Math.round(H * 0.18 + (1 - night) * H * 0.08);
      const glow = c.createRadialGradient(mx, my, 4, mx, my, 28);
      glow.addColorStop(0, 'rgba(248, 250, 252, 0.28)');
      glow.addColorStop(1, 'rgba(248, 250, 252, 0)');
      c.fillStyle = glow;
      c.beginPath();
      c.arc(mx, my, 28, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#f8fafc';
      c.beginPath();
      c.arc(mx, my, 8, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = '#cbd5e1';
      c.beginPath();
      c.arc(mx + 2.5, my - 1, 1.6, 0, Math.PI * 2);
      c.arc(mx - 2, my + 2.5, 1.2, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }

    const day = 1 - smooth(0.05, 0.62, alt);
    if (day > 0) {
      const sx = Math.round(W * 0.82);
      const sy = Math.round(H * 0.20 + smooth(0.1, 0.6, alt) * H * 0.42);
      const sunGlow = c.createRadialGradient(sx, sy, 6, sx, sy, 34);
      sunGlow.addColorStop(0, `rgba(254, 240, 138, ${day * 0.55})`);
      sunGlow.addColorStop(1, 'rgba(254, 240, 138, 0)');
      c.fillStyle = sunGlow;
      c.beginPath();
      c.arc(sx, sy, 34, 0, Math.PI * 2);
      c.fill();

      c.globalAlpha = day;
      c.fillStyle = '#fef08a';
      c.beginPath();
      c.arc(sx, sy, 12, 0, Math.PI * 2);
      c.fill();
      c.globalAlpha = 1;
    }

    const cl = (1 - smooth(0.35, 0.8, alt)) * 0.35;
    if (cl > 0) {
      c.globalAlpha = cl;
      c.fillStyle = '#f8fafc';
      for (const k of this.clouds) {
        const x = ((k.x + this.t * 4) % (W + 100)) - 50;
        const y = k.y - this.camY * 0.05;
        c.beginPath();
        c.roundRect(x, y, k.w, 8, 4);
        c.roundRect(x + k.w * 0.16, y - 5, k.w * 0.55, 8, 4);
        c.fill();
      }
      c.globalAlpha = 1;
    }
  }

  litProb(alt) { return 0.06 + smooth(0.4, 1, alt) * 0.72; }

  drawLayer(c, layer, alt) {
    const H = this.H;
    const base = colorAt(layer.key, alt);
    const on = colorAt('winOn', alt);
    const off = colorAt('winOff', alt);
    const lit = this.litProb(alt);
    for (const b of layer.blds) {
      const top = this.layerY(b.h, layer.par);
      if (top >= H) continue;
      c.fillStyle = base;
      c.beginPath();
      c.roundRect(b.x, top, b.w, H - top + 4, [2, 2, 0, 0]);
      c.fill();

      if (b.spire) {
        c.fillStyle = base;
        c.fillRect(b.x + Math.floor(b.w / 2), top - 11, 1.5, 11);
      }
      if (b.tank) {
        c.fillStyle = base;
        c.beginPath();
        c.roundRect(b.x + 4, top - 8, 9, 8, 1.5);
        c.fill();
      }

      if (layer.wins === 'full') {
        for (let col = 0, x = b.x + 3; x < b.x + b.w - 4; col++, x += 6) {
          for (let row = 0, y = top + 5; y < H - 2; row++, y += 7) {
            if (y < -6) continue;
            const isOn = hash(b.seed, col, row) < lit;
            c.fillStyle = isOn ? on : off;
            c.globalAlpha = isOn ? 0.85 : 0.45;
            c.fillRect(x, y, 2.5, 3.5);
          }
        }
        c.globalAlpha = 1;
      } else if (lit > 0.25) {
        c.fillStyle = on;
        c.globalAlpha = 0.55;
        for (let col = 0, x = b.x + 2; x < b.x + b.w - 2; col++, x += 4) {
          for (let row = 0, y = top + 4; y < Math.min(H, top + 90); row++, y += 6) {
            if (hash(b.seed, col, row) < lit * 0.6) c.fillRect(x, y, 1.5, 1.5);
          }
        }
        c.globalAlpha = 1;
      }
    }
  }

  drawStreet(c, alt) {
    const { W, H } = this;
    const gy = this.sy(0, 1);
    if (gy >= H + 10) return;

    const walkH = 12;
    c.fillStyle = mix('#cbd5e1', '#334155', smooth(0.3, 0.9, alt));
    c.fillRect(0, gy - 2, W, walkH);

    c.strokeStyle = 'rgba(15, 23, 42, 0.18)';
    c.lineWidth = 0.8;
    for (let x = 0; x < W; x += 14) {
      c.beginPath();
      c.moveTo(x, gy - 2);
      c.lineTo(x, gy + walkH - 2);
      c.stroke();
    }

    c.fillStyle = 'rgba(255, 255, 255, 0.22)';
    c.fillRect(0, gy + walkH - 3, W, 1.2);

    const roadY = gy + walkH - 2;
    if (roadY < H) {
      c.fillStyle = mix('#334155', '#090d16', smooth(0.2, 0.85, alt));
      c.fillRect(0, roadY, W, H - roadY);

      c.fillStyle = 'rgba(248, 250, 252, 0.35)';
      for (let x = 12; x < W; x += 28) {
        c.fillRect(x, roadY + 7, 14, 1.5);
      }

      // far lane first, then near lane on top
      for (const v of this.traffic) {
        const travel = (v.offset + this.t * v.speed) % this.trafficSpan;
        const x = v.dir > 0 ? travel - 70 : W + 70 - travel - v.len;
        const y = v.lane === 0 ? roadY - 1 : roadY + 6;
        if (x > W + 4 || x + v.len < -4) continue;
        this.drawVehicle(c, x, y, v, alt);
      }
    }

    const lampPositions = [this.tx - 78, this.tx + this.TW + 78];
    const glowAlpha = 0.2 + smooth(0.35, 0.9, alt) * 0.65;
    for (const lx of lampPositions) {
      if (lx < 4 || lx > W - 4) continue;
      c.fillStyle = '#1e293b';
      c.fillRect(lx - 1, gy - 26, 2, 26);
      c.beginPath();
      c.roundRect(lx - 2.5, gy - 4, 5, 4, 1);
      c.fill();

      const lg = c.createRadialGradient(lx, gy - 27, 1, lx, gy - 27, 14);
      lg.addColorStop(0, `rgba(254, 240, 138, ${glowAlpha})`);
      lg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      c.fillStyle = lg;
      c.beginPath();
      c.arc(lx, gy - 27, 14, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#fef08a';
      c.beginPath();
      c.arc(lx, gy - 27, 2.2, 0, Math.PI * 2);
      c.fill();
    }
  }

  drawVehicle(c, x, y, v, alt) {
    c.save();
    // Art is drawn facing right; mirror for the left-bound lane.
    if (v.dir < 0) {
      c.translate(x + v.len, 0);
      c.scale(-1, 1);
      x = 0;
    }
    const night = smooth(0.4, 0.9, alt);
    const L = v.len;

    c.fillStyle = 'rgba(0, 0, 0, 0.35)';
    c.beginPath();
    c.roundRect(x + 1, y + 7.5, L - 1, 2.5, 1.2);
    c.fill();

    if (v.kind === 'van') {
      c.fillStyle = v.body;
      c.beginPath();
      c.roundRect(x, y - 1, L - 6, 9, 1.5);
      c.roundRect(x + L - 8, y + 2, 8, 6, 1.8);
      c.fill();
      c.fillStyle = '#1e293b';
      c.fillRect(x + L - 6.5, y + 3, 4, 2.2);
      c.fillStyle = 'rgba(255, 255, 255, 0.18)';
      c.fillRect(x + 2, y + 2.5, L - 11, 1);
    } else {
      const body = v.kind === 'taxi' ? '#facc15' : v.body;
      c.fillStyle = body;
      c.beginPath();
      c.roundRect(x, y + 3, L, 5, 1.8);
      c.roundRect(x + 5, y, 13, 4, 2);
      c.fill();

      c.fillStyle = '#1e293b';
      c.fillRect(x + 6.5, y + 1, 4.5, 2.2);
      c.fillRect(x + 12, y + 1, 4.5, 2.2);

      if (v.kind === 'taxi') {
        // checker stripe + roof light
        for (let i = 0; i < 9; i++) {
          c.fillStyle = i % 2 ? '#111827' : '#fde68a';
          c.fillRect(x + 4 + i * 1.8, y + 5.2, 1.8, 0.9);
        }
        c.fillStyle = night > 0.3 ? '#fffbeb' : '#fef9c3';
        c.fillRect(x + 10, y - 1.4, 3.4, 1.4);
        if (night > 0.3) {
          c.fillStyle = `rgba(254, 240, 138, ${0.35 * night})`;
          c.fillRect(x + 8.5, y - 2.6, 6.4, 3.2);
        }
      } else {
        c.fillStyle = 'rgba(255, 255, 255, 0.18)';
        c.fillRect(x + 2, y + 3.6, L - 4, 0.8);
      }
    }

    // headlight / taillight
    c.fillStyle = '#fef08a';
    c.fillRect(x + L - 1, y + 4.5, 1.5, 1.5);
    c.fillStyle = '#ef4444';
    c.fillRect(x - 0.5, y + 4.5, 1.2, 1.4);
    if (night > 0.2) {
      const g = c.createLinearGradient(x + L, 0, x + L + 16, 0);
      g.addColorStop(0, `rgba(254, 240, 138, ${0.4 * night})`);
      g.addColorStop(1, 'rgba(254, 240, 138, 0)');
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(x + L, y + 4.5);
      c.lineTo(x + L + 16, y + 2.5);
      c.lineTo(x + L + 16, y + 8.5);
      c.lineTo(x + L, y + 6);
      c.fill();
    }

    c.fillStyle = '#0f172a';
    c.beginPath();
    c.arc(x + 5.5, y + 8, 2, 0, Math.PI * 2);
    c.arc(x + L - 5.5, y + 8, 2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#64748b';
    c.fillRect(x + 5, y + 7.5, 1, 1);
    c.fillRect(x + L - 6, y + 7.5, 1, 1);
    c.restore();
  }

  drawHalalCarts(c, alt) {
    const gy = this.sy(0, 1);
    if (gy >= this.H + 10 || gy < -30) return;

    const cartW = 20;
    const cartH = 9;
    const canopyH = 5;

    for (let idx = 0; idx < this.carts.length; idx++) {
      const cart = this.carts[idx];
      const cx = Math.round(cart.x);
      if (cx < -24 || cx > this.W + 24) continue;

      const baseY = gy - 2;
      const bodyY = baseY - cartH - 2;

      c.fillStyle = 'rgba(0, 0, 0, 0.28)';
      c.beginPath();
      c.roundRect(cx + 1, baseY - 1, cartW, 2.5, 1);
      c.fill();

      c.fillStyle = '#1e293b';
      c.beginPath();
      c.arc(cx + 4, baseY - 1.5, 2, 0, Math.PI * 2);
      c.arc(cx + cartW - 4, baseY - 1.5, 2, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#cbd5e1';
      c.beginPath();
      c.roundRect(cx, bodyY, cartW, cartH, 1.5);
      c.fill();

      const by = Math.round(bodyY);
      c.fillStyle = '#1e293b';
      c.fillRect(cx + 2, by + 1, cartW - 4, 3);
      c.fillStyle = 'rgba(254, 240, 138, 0.55)';
      c.fillRect(cx + 3, by + 1.5, cartW - 6, 2);

      // trim band with a crisp pixel-font label
      c.fillStyle = cart.trim;
      c.fillRect(cx, by + 4, cartW, 5);
      drawPixelText(c, 'HALAL', cx + Math.floor((cartW - pixelTextWidth('HALAL', MICRO_FONT)) / 2), by + 5, '#ffffff', MICRO_FONT);

      const awnY = bodyY - canopyH;
      c.fillStyle = cart.accent;
      c.beginPath();
      c.roundRect(cx - 1, awnY, cartW + 2, canopyH, [2, 2, 0, 0]);
      c.fill();

      c.fillStyle = cart.trim;
      for (let sx = cx; sx < cx + cartW - 1; sx += 4) {
        c.fillRect(sx, awnY, 2, canopyH);
      }

      for (let p = 0; p < 3; p++) {
        const cycle = (this.t * 0.45 + idx * 0.5 + p * 0.33) % 1;
        const px = cx + 6 + p * 4 + Math.sin(this.t * 2.5 + p) * 1.4;
        const py = awnY - 2 - cycle * 11;
        const alpha = (1 - cycle) * (0.28 - smooth(0.5, 1, alt) * 0.08);
        if (alpha > 0.02) {
          c.fillStyle = `rgba(248, 250, 252, ${alpha})`;
          c.beginPath();
          c.arc(px, py, 1.6 + cycle * 1.8, 0, Math.PI * 2);
          c.fill();
        }
      }
    }
  }

  drawPedestrians(c) {
    const gy = this.sy(0, 1);
    if (gy >= this.H + 10 || gy < -30) return;

    const span = this.W + 60;
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      const raw = (p.offset + this.t * p.speed * p.dir) % span;
      const x = (raw < 0 ? raw + span : raw) - 30;
      const stride = Math.sin(this.t * (0.65 * p.speed) + p.phase);
      const bob = Math.abs(stride) * 1.05;
      const groundLine = gy - 2 + p.depth;
      const baseY = groundLine - bob;

      c.fillStyle = 'rgba(0, 0, 0, 0.22)';
      c.beginPath();
      c.ellipse(x, groundLine + 0.8, 3.1, 1.0, 0, 0, Math.PI * 2);
      c.fill();

      c.strokeStyle = p.pants;
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(x - 0.8, baseY - 4.5);
      c.lineTo(x - 0.8 + stride * 2.2, baseY);
      c.moveTo(x + 0.8, baseY - 4.5);
      c.lineTo(x + 0.8 - stride * 2.2, baseY);
      c.stroke();

      if (p.longHair) {
        c.fillStyle = '#1e1b18';
        c.beginPath();
        c.roundRect(x - 2.4, baseY - 12.2, 4.8, 4.5, 2);
        c.fill();
      }

      c.fillStyle = p.coat;
      c.beginPath();
      c.roundRect(x - 2.3, baseY - 9.2, 4.6, 5, 1.5);
      c.fill();

      if (p.briefcase) {
        c.fillStyle = '#451a03';
        c.beginPath();
        c.roundRect(x + p.dir * 2.1 - 1.4, baseY - 5.2, 2.8, 2.1, 0.6);
        c.fill();
      }

      c.fillStyle = p.skin;
      c.beginPath();
      c.arc(x, baseY - 11.4, 2.1, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#1e1b18';
      c.beginPath();
      c.arc(x, baseY - 11.8, 2.15, Math.PI, Math.PI * 2);
      c.fill();
    }
  }

  drawTower(c, alt) {
    const { tx, TW, H } = this;
    const top = this.sy(TOP);
    const bot = this.sy(LOBBY - 2);
    if (bot <= 0 || top >= H) return;

    const frameCol = colorAt('tower', alt);
    const night = smooth(0.45, 0.95, alt);
    const glassTop = mixRgb(colorAt('glass', alt), '#93c5fd', 0.22 * (1 - night));
    const glassBot = mixRgb(colorAt('glass', alt), '#0b1220', 0.35);

    c.fillStyle = frameCol;
    c.beginPath();
    c.roundRect(tx, Math.max(-6, top), TW, Math.min(H + 6, bot) - Math.max(-6, top), [4, 4, 0, 0]);
    c.fill();

    const base = this.camY + this.groundY;
    const k0 = Math.max(0, Math.floor((base - H - LOBBY) / FH) - 1);
    const k1 = Math.min(NFLOORS - 1, Math.ceil((base - LOBBY) / FH) + 1);

    for (let k = k0; k <= k1; k++) {
      const fy = this.sy(LOBBY + k * FH);
      const ceil = this.sy(LOBBY + (k + 1) * FH - 2);
      if (fy < -2 || ceil > H + 2) continue;
      const here = this.hereFloor === k;
      const visited = this.visited.has(k);

      // Rooms show only where the elevator stops (kept) or passes (fading);
      // everywhere else the facade is opaque glass.
      const show = here || visited ? 1 : (this.glow.get(k) || 0);
      this.zones.forEach((z, side) => {
        const h = fy - ceil;
        if (show > 0.02) {
          drawZone(c, this.layouts[k][side], z.x, z.w, fy, ceil, true, here || visited, SKINS, this.t);
          if (k === SIGN_FLOOR && side === 0) this.drawDipPoster(c, z, ceil);
          if (here) {
            c.fillStyle = 'rgba(254, 240, 138, 0.12)';
            c.fillRect(z.x, ceil, z.w, h);
          }
        }
        if (show < 0.98) {
          c.globalAlpha = 1 - show;
          const g = c.createLinearGradient(0, ceil, 0, fy);
          g.addColorStop(0, glassTop);
          g.addColorStop(1, glassBot);
          c.fillStyle = g;
          c.fillRect(z.x, ceil, z.w, h);
          // soft sky reflection
          const rx = z.x + hash(k, side, 97) * z.w;
          c.fillStyle = `rgba(255, 255, 255, ${0.08 - 0.05 * night})`;
          c.beginPath();
          c.moveTo(rx, fy);
          c.lineTo(rx + 6, fy);
          c.lineTo(rx + 14, ceil);
          c.lineTo(rx + 8, ceil);
          c.fill();
          c.globalAlpha = 1;
        }
        c.fillStyle = frameCol;
        for (let mx = z.x + 26; mx < z.x + z.w - 4; mx += 26) c.fillRect(mx, ceil, 1.2, h);
      });

      // slab above this floor
      c.fillStyle = frameCol;
      c.fillRect(tx, ceil - 2, TW, 2);
      c.fillStyle = 'rgba(255, 255, 255, 0.10)';
      c.fillRect(tx, ceil - 2, TW, 0.6);
    }

    this.drawShaft(c, alt, Math.max(-2, top), Math.min(H + 2, bot), k0, k1, frameCol);

    c.fillStyle = 'rgba(255, 255, 255, 0.10)';
    c.fillRect(tx, Math.max(0, top), 1.5, Math.min(H, bot) - Math.max(0, top));
    c.fillStyle = 'rgba(0, 0, 0, 0.35)';
    c.fillRect(tx + TW - 2, Math.max(0, top), 2, Math.min(H, bot) - Math.max(0, top));
  }

  // Small wall poster, a little joke for traders.
  drawDipPoster(c, zone, ceil) {
    const w = 31;
    const h = 11;
    const x = Math.round(zone.x + zone.w - w - 5);
    const y = Math.round(ceil + 2);
    c.fillStyle = 'rgba(0, 0, 0, 0.25)';
    c.fillRect(x + 1, y + 1, w, h);
    c.fillStyle = '#1f2937';
    c.fillRect(x, y, w, h);
    c.fillStyle = '#fffbeb';
    c.fillRect(x + 1, y + 1, w - 2, h - 2);
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '800 4px Inter, system-ui, sans-serif';
    c.fillStyle = '#15803d';
    c.fillText('BUY THE DIP', x + w / 2, y + 3.6);
    c.fillStyle = '#b91c1c';
    c.fillText('SHORT THE VIX', x + w / 2, y + 7.8);
    c.textBaseline = 'alphabetic';
  }

  drawShaft(c, alt, y0, y1, k0, k1, frameCol) {
    const x = this.shaftX;
    c.fillStyle = '#0b1220';
    c.fillRect(x, y0, SHAFT_W, y1 - y0);
    c.fillStyle = '#1e293b';
    c.fillRect(x + 4, y0, SHAFT_W - 8, y1 - y0);
    c.fillStyle = '#475569';
    c.fillRect(x + 2, y0, 1, y1 - y0);
    c.fillRect(x + SHAFT_W - 3, y0, 1, y1 - y0);
    for (let k = k0; k <= k1; k++) {
      const fy = this.sy(LOBBY + k * FH);
      const ceil = this.sy(LOBBY + (k + 1) * FH - 2);
      if (fy < -2 || ceil > this.H + 2) continue;
      // landing sill + floor indicator
      c.fillStyle = '#334155';
      c.fillRect(x, fy - 0.8, SHAFT_W, 0.8);
      c.fillStyle = this.visited.has(k) ? '#4ade80' : '#334155';
      c.fillRect(x + SHAFT_W / 2 - 1, ceil + 1, 2, 1);
    }
    // glass front of the shaft
    c.fillStyle = 'rgba(148, 197, 255, 0.07)';
    c.fillRect(x, y0, SHAFT_W, y1 - y0);
    c.fillStyle = frameCol;
    c.fillRect(x - 1, y0, 1.5, y1 - y0);
    c.fillRect(x + SHAFT_W - 0.5, y0, 1.5, y1 - y0);
    c.fillStyle = 'rgba(255, 255, 255, 0.12)';
    c.fillRect(x + 5, y0, 0.8, y1 - y0);
  }

  drawLobbyEntrance(c, alt) {
    const { H, tx, TW } = this;
    const gy = this.sy(0);
    const lobbyTop = this.sy(LOBBY - 2);
    if (lobbyTop >= H || gy <= 0) return;

    const frameCol = colorAt('tower', alt);
    c.fillStyle = frameCol;
    c.fillRect(tx, lobbyTop, TW, gy - lobbyTop);

    const lobbyGrad = c.createLinearGradient(0, lobbyTop, 0, gy);
    lobbyGrad.addColorStop(0, '#334155');
    lobbyGrad.addColorStop(0.55, '#475569');
    lobbyGrad.addColorStop(1, '#785a32');
    c.fillStyle = lobbyGrad;
    c.fillRect(tx + 4, lobbyTop + 4, TW - 8, gy - lobbyTop - 4);

    // sign band (pixel font so the name stays sharp)
    const signY = Math.round(lobbyTop + 6);
    const signH = 11;
    c.fillStyle = '#0f172a';
    c.beginPath();
    c.roundRect(tx + 7, signY, TW - 14, signH, 2);
    c.fill();
    c.strokeStyle = '#94a3b8';
    c.lineWidth = 1;
    c.stroke();
    drawPixelText(c, 'UPTICK', tx + TW / 2 - pixelTextWidth('UPTICK') / 2, signY + 2, '#f8fafc');

    const bandY = signY + signH + 2;
    c.fillStyle = frameCol;
    c.fillRect(tx + 4, bandY, TW - 8, 1.6);

    // pendant lights
    const nl = Math.max(3, Math.round(TW / 26));
    for (let i = 0; i < nl; i++) {
      const lx = tx + (TW / nl) * (i + 0.5);
      if (Math.abs(lx - (this.shaftX + SHAFT_W / 2)) < SHAFT_W / 2 + 4) continue;
      c.strokeStyle = 'rgba(15, 23, 42, 0.7)';
      c.lineWidth = 0.8;
      c.beginPath();
      c.moveTo(lx, bandY + 1.6);
      c.lineTo(lx, bandY + 5);
      c.stroke();
      const pg = c.createRadialGradient(lx, bandY + 6, 0.5, lx, bandY + 6, 6);
      pg.addColorStop(0, 'rgba(254, 240, 138, 0.95)');
      pg.addColorStop(1, 'rgba(254, 240, 138, 0)');
      c.fillStyle = pg;
      c.beginPath();
      c.arc(lx, bandY + 6, 6, 0, Math.PI * 2);
      c.fill();
    }

    // elevator alcove down to the street
    this.drawShaft(c, alt, bandY + 1.6, gy, 1, 0, frameCol);

    // glass doors on both sides of the elevator
    const doorW = 18;
    const doorH = 18;
    const doorY = gy - doorH;
    const leftDoor = Math.round((tx + this.shaftX) / 2 - doorW / 2);
    const rightDoor = Math.round((this.shaftX + SHAFT_W + tx + TW) / 2 - doorW / 2);
    for (const dx of [leftDoor, rightDoor]) {
      c.fillStyle = 'rgba(226, 232, 240, 0.25)';
      c.beginPath();
      c.roundRect(dx, doorY, doorW, doorH, [3, 3, 0, 0]);
      c.fill();
      c.strokeStyle = '#cbd5e1';
      c.lineWidth = 1.2;
      c.beginPath();
      c.roundRect(dx, doorY, doorW, doorH, [3, 3, 0, 0]);
      c.moveTo(dx + doorW / 2, doorY);
      c.lineTo(dx + doorW / 2, gy);
      c.stroke();
      c.strokeStyle = 'rgba(248, 250, 252, 0.75)';
      c.lineWidth = 0.9;
      c.beginPath();
      c.moveTo(dx + 2, doorY + doorH * 0.55);
      c.lineTo(dx + doorW - 2, doorY + doorH * 0.55);
      c.stroke();
    }

    const numW = pixelTextWidth('1585');
    const numX = leftDoor - numW - 3 > tx + 5 ? leftDoor - numW - 3 : leftDoor + doorW / 2 - numW / 2;
    drawPixelText(c, '1585', numX, Math.round(gy - 13), '#e2e8f0');
  }

  drawRoof(c, alt) {
    const { H, tx } = this;
    const y = this.sy(TOP);
    if (y > H + 20 || y < -40) return;

    c.fillStyle = colorAt('tower', alt);
    c.beginPath();
    c.roundRect(tx - 6, y - 5, this.TW + 12, 6, 2);
    c.fill();

    c.fillStyle = 'rgba(255, 255, 255, 0.22)';
    c.fillRect(tx - 6, y - 5, this.TW + 12, 1.2);

    c.fillStyle = '#fbbf24';
    const hx = tx + Math.round(this.TW * 0.74) - 6;
    c.fillRect(hx, y - 13, 1.8, 8);
    c.fillRect(hx + 10, y - 13, 1.8, 8);
    c.fillRect(hx, y - 9.8, 11.8, 1.8);

    c.fillStyle = colorAt('tower', alt);
    c.fillRect(tx + 10, y - 34, 1.8, 29);
    if (Math.floor(this.t * 1.5) % 2 === 0) {
      const bg = c.createRadialGradient(tx + 10.9, y - 35.5, 0.5, tx + 10.9, y - 35.5, 7);
      bg.addColorStop(0, 'rgba(244, 63, 94, 0.95)');
      bg.addColorStop(1, 'rgba(244, 63, 94, 0)');
      c.fillStyle = bg;
      c.beginPath();
      c.arc(tx + 10.9, y - 35.5, 7, 0, Math.PI * 2);
      c.fill();

      c.fillStyle = '#f43f5e';
      c.beginPath();
      c.arc(tx + 10.9, y - 35.5, 2, 0, Math.PI * 2);
      c.fill();
    }
  }

  skinColor() { return SKINS[this.look.skin] || SKINS[0]; }

  drawCharacter(c, x, y) {
    const cx = x + 5;
    const skin = this.skinColor();
    const hair = '#1e1b18';
    const suit = '#111827';
    const suitShadow = '#090d16';
    const shirt = '#f8fafc';
    const briefcase = '#090d16';

    // Cheveux longs (à l'arrière)
    if (this.look.hair === 1) {
      c.fillStyle = hair;
      c.beginPath();
      c.roundRect(cx - 4.2, y + 1.5, 8.4, 7.5, 3.5);
      c.fill();
    }

    // Pantalon de costume noir
    c.fillStyle = suit;
    c.beginPath();
    c.roundRect(cx - 2.6, y + 10, 2.1, 4.5, 0.8);
    c.roundRect(cx + 0.5, y + 10, 2.1, 4.5, 0.8);
    c.fill();

    // Chaussures de ville noires
    c.fillStyle = suitShadow;
    c.beginPath();
    c.roundRect(cx - 3.1, y + 13.6, 2.7, 1.7, 0.7);
    c.roundRect(cx + 0.4, y + 13.6, 2.7, 1.7, 0.7);
    c.fill();

    // Veste de costume noire + chemise blanche au centre
    c.fillStyle = suit;
    c.beginPath();
    c.roundRect(cx - 3.7, y + 6.2, 7.4, 4.6, 1.6);
    c.fill();

    c.fillStyle = shirt;
    c.beginPath();
    c.moveTo(cx - 1.1, y + 6.4);
    c.lineTo(cx + 1.1, y + 6.4);
    c.lineTo(cx, y + 9.2);
    c.closePath();
    c.fill();

    // Bras gauche & bras droit tenant la mallette
    c.fillStyle = suit;
    c.beginPath();
    c.roundRect(cx - 4.8, y + 6.6, 1.5, 3.6, 0.7);
    c.roundRect(cx + 3.3, y + 6.6, 1.5, 3.6, 0.7);
    c.fill();

    c.fillStyle = skin;
    c.beginPath();
    c.arc(cx - 4.05, y + 10.4, 0.95, 0, Math.PI * 2);
    c.arc(cx + 4.05, y + 10.4, 0.95, 0, Math.PI * 2);
    c.fill();

    // Mallette noire vue de tranche (étroite en largeur, haute comme une mallette de profil)
    const bx = cx + 3.2;
    const by = y + 11.1;
    c.strokeStyle = '#334155';
    c.lineWidth = 0.85;
    c.beginPath();
    c.moveTo(bx + 0.85, by);
    c.lineTo(bx + 0.85, by - 1.1);
    c.stroke();

    c.fillStyle = briefcase;
    c.beginPath();
    c.roundRect(bx, by, 1.7, 4.3, 0.55);
    c.fill();

    c.fillStyle = 'rgba(148, 163, 184, 0.25)';
    c.fillRect(bx + 0.35, by + 0.6, 0.35, 3.1);

    // Tête + cheveux + yeux
    c.fillStyle = skin;
    c.beginPath();
    c.arc(cx, y + 3.6, 3.1, 0, Math.PI * 2);
    c.fill();

    c.fillStyle = hair;
    c.beginPath();
    c.arc(cx, y + 3.1, 3.2, Math.PI * 0.95, Math.PI * 2.05);
    c.fill();

    c.fillStyle = '#0f172a';
    c.beginPath();
    c.arc(cx - 1.1, y + 3.8, 0.65, 0, Math.PI * 2);
    c.arc(cx + 1.1, y + 3.8, 0.65, 0, Math.PI * 2);
    c.fill();
  }

  get carX() { return this.shaftX + (SHAFT_W - CAR_W) / 2; }

  drawCabin(c) {
    const x = this.carX;
    const climbLift = smooth(0, 0.14, this.alt) * (this.groundY - this.cabY);
    const onRoof = this.onRoof;
    const heliTakesHer = this.heli && this.heli.t > 0.4;
    const floorY = onRoof ? this.sy(TOP) - 5 : this.groundY - climbLift;

    this.drawCar(c, x, floorY, !onRoof && !heliTakesHer);
    if (onRoof && !heliTakesHer) {
      this.drawCharacter(c, x + CAR_W + 3, floorY - 15.3);
    }
  }

  drawCar(c, x, floorY, withChar) {
    const y = floorY - CAR_H;
    const g = c.createLinearGradient(0, y, 0, floorY);
    g.addColorStop(0, '#fff7d6');
    g.addColorStop(1, '#f5d78e');
    c.fillStyle = g;
    c.fillRect(x, y, CAR_W, CAR_H);
    c.fillStyle = 'rgba(120, 80, 20, 0.18)';
    c.fillRect(x + 1, y + 2, CAR_W - 2, 0.5);
    c.fillRect(x + CAR_W / 2 - 0.25, y + 2.5, 0.5, CAR_H - 3);
    c.fillStyle = '#a8a29e';
    c.fillRect(x + 1, floorY - 7, CAR_W - 2, 0.7);

    if (withChar) this.drawCharacter(c, x + CAR_W / 2 - 5, floorY - 16);

    // glass front + reflection
    c.fillStyle = 'rgba(186, 230, 253, 0.16)';
    c.fillRect(x, y, CAR_W, CAR_H);
    c.fillStyle = 'rgba(255, 255, 255, 0.28)';
    c.beginPath();
    c.moveTo(x + 2, floorY);
    c.lineTo(x + 4, floorY);
    c.lineTo(x + 9, y);
    c.lineTo(x + 7, y);
    c.fill();

    c.strokeStyle = '#cbd5e1';
    c.lineWidth = 1;
    c.strokeRect(x + 0.5, y + 0.5, CAR_W - 1, CAR_H - 1);

    // header with floor indicator, and sill
    c.fillStyle = '#94a3b8';
    c.fillRect(x - 1, y - 3, CAR_W + 2, 3);
    c.fillStyle = '#0f172a';
    c.fillRect(x + CAR_W / 2 - 3, y - 2.4, 6, 1.8);
    c.fillStyle = this.moving ? '#fbbf24' : '#4ade80';
    c.fillRect(x + CAR_W / 2 - 1.6, y - 2, 3.2, 1);
    c.fillStyle = '#94a3b8';
    c.fillRect(x - 1, floorY, CAR_W + 2, 1.4);
  }

  drawHeli(c) {
    const t = this.heli.t;
    const roofY = this.sy(TOP);
    const hx = this.carX + CAR_W + 8;
    let x, y;
    if (t < 0.35) { const k = t / 0.35; x = lerp(this.W + 60, hx, 1 - Math.pow(1 - k, 3)); y = roofY - 50; }
    else if (t < 0.5) { x = hx; y = roofY - 50 + Math.sin(this.t * 6) * 1; }
    else { const k = (t - 0.5) / 0.5; x = lerp(hx, -80, k * k); y = lerp(roofY - 50, roofY - 150, k); }

    c.fillStyle = '#e11d48';
    c.beginPath();
    c.roundRect(x + 14, y + 3.5, 22, 3.5, 1.75);
    c.fill();

    c.fillStyle = '#be123c';
    c.beginPath();
    c.roundRect(x + 33, y - 1.5, 3.5, 8, 1.5);
    c.fill();

    c.fillStyle = '#f43f5e';
    c.beginPath();
    c.roundRect(x - 16, y, 32, 12, 5);
    c.fill();

    c.fillStyle = 'rgba(186, 230, 253, 0.85)';
    c.beginPath();
    c.roundRect(x - 13, y + 2, 12, 6, 3);
    c.fill();

    c.strokeStyle = '#334155';
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(x - 14, y + 15.5);
    c.lineTo(x + 14, y + 15.5);
    c.moveTo(x - 7, y + 12);
    c.lineTo(x - 7, y + 15.5);
    c.moveTo(x + 7, y + 12);
    c.lineTo(x + 7, y + 15.5);
    c.stroke();

    c.fillStyle = '#334155';
    c.fillRect(x - 0.75, y - 3.5, 1.5, 3.5);
    const w = 22 + Math.sin(this.t * 36) * 16;
    c.strokeStyle = 'rgba(248, 250, 252, 0.8)';
    c.lineWidth = 1.6;
    c.beginPath();
    c.moveTo(x - w, y - 4);
    c.lineTo(x + w, y - 4);
    c.stroke();

    if (t > 0.5) this.drawCharacter(c, x - 6, y - 4);
  }
}