// Office floor interiors for the cut-away tower: layouts + pixel furniture.
// Each floor has two zones (left / right of the elevator shaft), each with a theme.

function hash(a, b, c) {
  let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export const THEMES = {
  office:  { wall: '#dbe3ec', floor: '#64748b', items: ['desk', 'desk', 'plant', 'desk', 'cabinet', 'plantTall', 'desk'] },
  cowork:  { wall: '#efe3d3', floor: '#a16207', items: ['bench', 'plantTall', 'bench', 'plant'] },
  lounge:  { wall: '#d4e6da', floor: '#92400e', items: ['sofa', 'plantTall', 'armchair', 'plant', 'sofa'] },
  meeting: { wall: '#dfe6f3', floor: '#475569', items: ['meetTable', 'plant', 'meetTable'] },
  cafe:    { wall: '#f1e2cf', floor: '#b45309', items: ['counter', 'stool', 'stool', 'plant', 'fridge', 'stool'] },
  library: { wall: '#e8dcc8', floor: '#7c2d12', items: ['shelf', 'armchair', 'plantTall', 'shelf', 'shelf'] },
  boardroom: { wall: '#e9e4dc', floor: '#3f3f46', items: [] },
};

// Which spaces you find at a given height: canteens and coworking at the bottom,
// offices in the middle, big boardrooms near the top.
function themeFor(k, nFloors, side) {
  const h = k / (nFloors - 1);
  const r = hash(k, side, 3);
  if (h < 0.3) return r < 0.55 ? 'cowork' : r < 0.9 ? 'cafe' : 'lounge';
  if (h < 0.7) return r < 0.4 ? 'office' : r < 0.6 ? 'cowork' : r < 0.75 ? 'lounge' : r < 0.9 ? 'library' : 'meeting';
  if (h < 0.75) return r < 0.6 ? 'meeting' : 'office';
  return r < 0.85 ? 'boardroom' : 'lounge';
}

const WIDTH = {
  desk: 14, plant: 5, plantTall: 6, cabinet: 6, bench: 26, sofa: 17, armchair: 8,
  meetTable: 22, counter: 17, stool: 4, fridge: 6, shelf: 10,
};

const WALL_DECOR = {
  boardroom: 'screen',
  office: 'art', cowork: 'pendants', lounge: 'art', meeting: 'whiteboard', cafe: 'menu', library: 'clock',
};

const SOFA_COLORS = ['#0f766e', '#7c3aed', '#be123c', '#1d4ed8', '#c2410c'];
const BOOK_COLORS = ['#dc2626', '#2563eb', '#16a34a', '#ca8a04', '#7c3aed', '#0891b2', '#f8fafc'];
const COATS = ['#1e293b', '#334155', '#b45309', '#dc2626', '#0284c7', '#047857', '#6d28d9', '#be185d'];

// Build a deterministic layout for every floor and side.
export function buildLayouts(nFloors, zoneW) {
  const floors = [];
  for (let k = 0; k < nFloors; k++) {
    const sides = [0, 1].map((side) => {
      const theme = themeFor(k, nFloors, side);
      const def = THEMES[theme];
      const items = [];
      if (theme === 'boardroom') {
        items.push({ type: 'plantTall', x: 2, seed: hash(k, side, 11) });
        items.push({ type: 'boardTable', x: 10, w: zoneW - 20, seed: hash(k, side, 12) });
        items.push({ type: 'plantTall', x: zoneW - 8, seed: hash(k, side, 13) });
      }
      let x = 3 + Math.floor(hash(k, side, 4) * 4);
      let i = 0;
      while (def.items.length && i < 12) {
        const type = def.items[(i + Math.floor(hash(k, side, 5) * def.items.length)) % def.items.length];
        const w = WIDTH[type];
        if (x + w > zoneW - 2) {
          // try to squeeze a plant in the remaining gap
          if (x + 5 <= zoneW - 2) items.push({ type: 'plant', x, seed: hash(k, side, 90 + i) });
          break;
        }
        items.push({ type, x, seed: hash(k, side, 10 + i) });
        x += w + 2 + Math.floor(hash(k, side, 30 + i) * 4);
        i++;
      }
      const decorX = 4 + Math.floor(hash(k, side, 6) * Math.max(1, zoneW - 24));
      const people = [];
      const nPeople = 1 + Math.floor(hash(k, side, 7) * 3);
      for (let p = 0; p < nPeople; p++) {
        people.push({
          x: 4 + hash(k, side, 40 + p) * (zoneW - 10),
          skin: Math.floor(hash(k, side, 50 + p) * 6),
          coat: COATS[Math.floor(hash(k, side, 60 + p) * COATS.length)],
          phase: hash(k, side, 70 + p) * Math.PI * 2,
          longHair: hash(k, side, 80 + p) < 0.45,
        });
      }
      return { theme, items, decorX, people, accent: SOFA_COLORS[Math.floor(hash(k, side, 8) * SOFA_COLORS.length)] };
    });
    floors.push(sides);
  }
  return floors;
}

const R = (c, x, y, w, h, col) => {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
};

function plant(c, x, fy, tall) {
  if (tall) {
    R(c, x + 1.5, fy - 4, 3, 4, '#78716c');
    R(c, x + 2.6, fy - 8, 0.8, 4, '#3f6212');
    c.fillStyle = '#15803d';
    c.beginPath();
    c.arc(x + 3, fy - 10, 2.6, 0, Math.PI * 2);
    c.arc(x + 1.4, fy - 8.6, 1.8, 0, Math.PI * 2);
    c.arc(x + 4.7, fy - 8.4, 1.8, 0, Math.PI * 2);
    c.fill();
    R(c, x + 2.2, fy - 11.6, 1.2, 1, '#4ade80');
    R(c, x + 4.2, fy - 9.4, 1, 0.9, '#4ade80');
  } else {
    R(c, x + 1, fy - 3.5, 3, 3.5, '#b45309');
    R(c, x + 0.6, fy - 3.8, 3.8, 0.8, '#92400e');
    c.fillStyle = '#16a34a';
    c.beginPath();
    c.arc(x + 2.5, fy - 5.6, 2, 0, Math.PI * 2);
    c.arc(x + 1.1, fy - 6.4, 1.3, 0, Math.PI * 2);
    c.arc(x + 3.9, fy - 6.6, 1.3, 0, Math.PI * 2);
    c.fill();
    R(c, x + 2.2, fy - 7.4, 1, 0.9, '#4ade80');
  }
}

function drawItem(c, it, x, fy, lit, accent, t) {
  const screen = lit ? '#7dd3fc' : '#334155';
  switch (it.type) {
    case 'desk': {
      // chair
      R(c, x, fy - 4.2, 3.4, 1, '#334155');
      R(c, x - 0.2, fy - 8, 1, 4.6, '#334155');
      R(c, x + 1.3, fy - 3.2, 0.8, 3.2, '#1e293b');
      // desk
      R(c, x + 4, fy - 6, 10, 1.2, '#8b5e34');
      R(c, x + 4.6, fy - 4.8, 0.9, 4.8, '#6b4423');
      R(c, x + 12.4, fy - 4.8, 0.9, 4.8, '#6b4423');
      // monitor
      R(c, x + 7, fy - 10.6, 6, 4, '#1f2937');
      R(c, x + 7.6, fy - 10, 4.8, 2.8, screen);
      R(c, x + 9.6, fy - 6.6, 0.8, 0.6, '#1f2937');
      if (lit && it.seed > 0.5) R(c, x + 8, fy - 9.4, 2.6, 0.5, '#e0f2fe');
      // mug
      R(c, x + 5, fy - 7, 1.2, 1, it.seed > 0.3 ? '#f8fafc' : '#ef4444');
      break;
    }
    case 'plant': plant(c, x, fy, false); break;
    case 'plantTall': plant(c, x, fy, true); break;
    case 'cabinet':
      R(c, x, fy - 8, 6, 8, '#94a3b8');
      R(c, x + 0.6, fy - 5.4, 4.8, 0.5, '#64748b');
      R(c, x + 0.6, fy - 2.8, 4.8, 0.5, '#64748b');
      R(c, x + 2.5, fy - 7, 1, 0.6, '#475569');
      R(c, x + 1, fy - 9.6, 3, 1.6, it.seed > 0.5 ? '#fde68a' : '#fca5a5');
      break;
    case 'bench':
      R(c, x, fy - 6, 26, 1.2, '#f5f5f4');
      R(c, x + 1, fy - 4.8, 0.9, 4.8, '#a8a29e');
      R(c, x + 24, fy - 4.8, 0.9, 4.8, '#a8a29e');
      for (let i = 0; i < 3; i++) {
        const lx = x + 3 + i * 8;
        R(c, lx, fy - 6.6, 4, 0.6, '#cbd5e1');
        R(c, lx + 0.3, fy - 9.4, 3.4, 2.8, '#94a3b8');
        R(c, lx + 0.7, fy - 9, 2.6, 2, screen);
        R(c, lx + 0.5, fy - 3.4, 3, 1, '#f59e0b');
        R(c, lx + 1.6, fy - 2.4, 0.8, 2.4, '#78716c');
      }
      break;
    case 'sofa':
      R(c, x, fy - 7.5, 17, 3.2, shade(accent, -0.25));
      R(c, x, fy - 4.6, 17, 3, accent);
      R(c, x - 0.5, fy - 6, 2, 4.6, shade(accent, -0.35));
      R(c, x + 15.5, fy - 6, 2, 4.6, shade(accent, -0.35));
      R(c, x + 8.2, fy - 4.4, 0.5, 2.6, shade(accent, -0.3));
      R(c, x + 3, fy - 7, 3, 2.4, '#fde68a');
      R(c, x + 1, fy - 1.6, 0.8, 1.6, '#292524');
      R(c, x + 15.2, fy - 1.6, 0.8, 1.6, '#292524');
      break;
    case 'armchair':
      R(c, x, fy - 8, 8, 3.4, shade(accent, -0.2));
      R(c, x, fy - 4.8, 8, 3, accent);
      R(c, x - 0.4, fy - 6, 1.6, 4.4, shade(accent, -0.35));
      R(c, x + 6.8, fy - 6, 1.6, 4.4, shade(accent, -0.35));
      R(c, x + 1, fy - 1.8, 0.8, 1.8, '#292524');
      R(c, x + 6.2, fy - 1.8, 0.8, 1.8, '#292524');
      break;
    case 'meetTable':
      for (let i = 0; i < 4; i++) {
        R(c, x + 2 + i * 5.2, fy - 9, 2.4, 4.2, '#1e293b');
        R(c, x + 2.6 + i * 5.2, fy - 4.8, 1.2, 4.8, '#334155');
      }
      R(c, x, fy - 6.2, 22, 1.6, '#57534e');
      R(c, x + 2, fy - 4.6, 1, 4.6, '#44403c');
      R(c, x + 19, fy - 4.6, 1, 4.6, '#44403c');
      R(c, x + 9, fy - 6.8, 3, 0.6, '#f8fafc');
      break;
    case 'counter':
      R(c, x, fy - 7, 17, 7, '#78350f');
      R(c, x - 0.5, fy - 7.6, 18, 1, '#e7e5e4');
      R(c, x + 1, fy - 5.4, 15, 0.5, '#92400e');
      R(c, x + 2, fy - 11.4, 4.4, 3.8, '#111827');
      R(c, x + 3, fy - 10.4, 1.2, 1, lit ? '#ef4444' : '#7f1d1d');
      R(c, x + 3.4, fy - 8.4, 1.4, 0.8, '#f8fafc');
      R(c, x + 9, fy - 8.6, 1.3, 1, '#f8fafc');
      R(c, x + 11, fy - 8.6, 1.3, 1, '#fca5a5');
      R(c, x + 13, fy - 9.4, 2, 1.8, '#d97706');
      break;
    case 'stool':
      R(c, x, fy - 5.2, 4, 1.1, '#ef4444');
      R(c, x + 1.6, fy - 4.1, 0.8, 4.1, '#57534e');
      R(c, x + 0.6, fy - 0.6, 2.8, 0.6, '#57534e');
      break;
    case 'fridge':
      R(c, x, fy - 13, 6, 13, '#e2e8f0');
      R(c, x, fy - 8.6, 6, 0.5, '#94a3b8');
      R(c, x + 4.6, fy - 12, 0.6, 2.4, '#64748b');
      R(c, x + 4.6, fy - 7.6, 0.6, 3, '#64748b');
      break;
    case 'shelf': {
      R(c, x, fy - 15, 10, 15, '#78350f');
      for (let row = 0; row < 3; row++) {
        const ry = fy - 14 + row * 4.6;
        R(c, x + 0.8, ry, 8.4, 3.6, '#3b1d0b');
        let bx = x + 1;
        let n = 0;
        while (bx < x + 8.6) {
          const bw = 0.8 + ((it.seed * 97 + row * 13 + n * 7) % 1) * 0.9;
          const bh = 2.4 + ((it.seed * 53 + n * 11 + row) % 1) * 1.1;
          R(c, bx, ry + 3.6 - bh, bw, bh, BOOK_COLORS[Math.floor((it.seed * 31 + row * 3 + n) % BOOK_COLORS.length)]);
          bx += bw + 0.25;
          n++;
        }
      }
      break;
    }
    case 'boardTable': {
      const w = it.w;
      const n = Math.max(2, Math.floor((w - 6) / 6));
      for (let i = 0; i < n; i++) {
        const cx = x + 3 + i * ((w - 6) / (n - 1 || 1)) - 1.4;
        R(c, cx, fy - 9.2, 2.8, 4.6, '#18181b');
        R(c, cx + 0.9, fy - 4.6, 1, 4.6, '#27272a');
      }
      R(c, x, fy - 6.4, w, 1.8, '#44403c');
      R(c, x, fy - 6.4, w, 0.5, '#78716c');
      R(c, x + 3, fy - 4.6, 1.2, 4.6, '#292524');
      R(c, x + w - 4.2, fy - 4.6, 1.2, 4.6, '#292524');
      for (let px = x + 5; px < x + w - 5; px += 9) R(c, px, fy - 7, 2.4, 0.6, '#f8fafc');
      R(c, x + w / 2 - 1.5, fy - 7.6, 3, 1.2, '#a8a29e');
      break;
    }
    default:
      break;
  }
}

function drawDecor(c, kind, x, fy, ceil, lit, zoneW, x0) {
  switch (kind) {
    case 'art':
      R(c, x, fy - 14, 11, 6.5, '#1f2937');
      R(c, x + 0.8, fy - 13.2, 9.4, 4.9, '#fef3c7');
      R(c, x + 1.6, fy - 12, 3.6, 3.2, '#f97316');
      R(c, x + 5.6, fy - 11, 3.4, 2.2, '#0ea5e9');
      R(c, x + 4, fy - 12.8, 2, 1.4, '#a855f7');
      break;
    case 'whiteboard':
      R(c, x, fy - 15, 17, 7.6, '#94a3b8');
      R(c, x + 0.6, fy - 14.4, 15.8, 6.4, '#f8fafc');
      R(c, x + 2, fy - 13, 6, 0.6, '#2563eb');
      R(c, x + 2, fy - 11.6, 9, 0.6, '#64748b');
      R(c, x + 2, fy - 10.2, 4, 0.6, '#dc2626');
      R(c, x + 11, fy - 13, 0.6, 3.6, '#16a34a');
      R(c, x + 11, fy - 9.9, 4, 0.6, '#16a34a');
      R(c, x + 12.4, fy - 12, 0.8, 2.1, '#16a34a');
      R(c, x + 13.8, fy - 11.2, 0.8, 1.3, '#16a34a');
      break;
    case 'menu':
      R(c, x, fy - 15, 12, 6, '#1c1917');
      R(c, x + 1.4, fy - 13.8, 5, 0.5, '#fbbf24');
      R(c, x + 1.4, fy - 12.4, 8, 0.5, '#e7e5e4');
      R(c, x + 1.4, fy - 11.2, 6.5, 0.5, '#e7e5e4');
      break;
    case 'clock':
      c.fillStyle = '#f8fafc';
      c.beginPath();
      c.arc(x + 3, fy - 12.5, 2.6, 0, Math.PI * 2);
      c.fill();
      R(c, x + 2.8, fy - 14.2, 0.5, 1.8, '#111827');
      R(c, x + 2.9, fy - 12.7, 1.6, 0.5, '#111827');
      break;
    case 'screen': {
      const sx = x0 + zoneW / 2 - 9;
      R(c, sx, fy - 16, 18, 8.5, '#0f172a');
      R(c, sx + 0.8, fy - 15.2, 16.4, 6.9, lit ? '#0b2537' : '#111827');
      if (lit) {
        c.strokeStyle = '#4ade80';
        c.lineWidth = 0.7;
        c.beginPath();
        c.moveTo(sx + 2, fy - 9.6);
        c.lineTo(sx + 6, fy - 11);
        c.lineTo(sx + 9, fy - 10.2);
        c.lineTo(sx + 12.5, fy - 13);
        c.lineTo(sx + 15.5, fy - 14);
        c.stroke();
      }
      break;
    }
    case 'pendants':
      for (let px = x0 + 8; px < x0 + zoneW - 4; px += 14) {
        R(c, px, ceil, 0.5, 3, '#1f2937');
        c.fillStyle = '#1f2937';
        c.beginPath();
        c.moveTo(px - 2, ceil + 5);
        c.lineTo(px + 2.5, ceil + 5);
        c.lineTo(px + 0.25, ceil + 2.8);
        c.fill();
        if (lit) R(c, px - 1, ceil + 5, 2.5, 0.8, '#fef08a');
      }
      break;
    default:
      break;
  }
}

function person(c, p, x, fy, skins, t) {
  const sway = Math.sin(t * 1.6 + p.phase) * 0.35;
  R(c, x + 0.4, fy - 4, 0.9, 4, '#1e293b');
  R(c, x + 1.9, fy - 4, 0.9, 4, '#1e293b');
  R(c, x, fy - 8.4, 3.2, 4.6, p.coat);
  c.fillStyle = skins[p.skin] || skins[0];
  c.beginPath();
  c.arc(x + 1.6 + sway, fy - 9.8, 1.5, 0, Math.PI * 2);
  c.fill();
  R(c, x + 0.2 + sway, fy - 11.4, 2.8, 0.9, '#1e1b18');
  if (p.longHair) R(c, x + 0.1 + sway, fy - 10.6, 0.8, 2.4, '#1e1b18');
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(v + (amt < 0 ? v * amt : (255 - v) * amt))));
  const r = f((n >> 16) & 255);
  const g = f((n >> 8) & 255);
  const b = f(n & 255);
  return `rgb(${r},${g},${b})`;
}

// Draw one zone of one floor. fy = screen y of the floor surface, ceil = screen y of the ceiling.
export function drawZone(c, zone, x0, w, fy, ceil, lit, occupied, skins, t) {
  const theme = THEMES[zone.theme];
  c.save();
  c.beginPath();
  c.rect(x0, ceil, w, fy - ceil);
  c.clip();

  R(c, x0, ceil, w, fy - ceil, theme.wall);
  R(c, x0, ceil, w, 1, 'rgba(0,0,0,0.12)');
  R(c, x0, fy - 1.4, w, 1.4, theme.floor);
  // ceiling light strips
  for (let lx = x0 + 6; lx < x0 + w - 6; lx += 18) {
    R(c, lx, ceil + 1, 7, 0.8, lit ? '#fffbeb' : '#94a3b8');
  }

  drawDecor(c, WALL_DECOR[zone.theme], x0 + zone.decorX, fy, ceil, lit, w, x0);
  for (const it of zone.items) drawItem(c, it, x0 + it.x, fy - 1.4, lit, zone.accent, t);
  if (occupied) {
    for (const p of zone.people) person(c, p, x0 + p.x, fy - 1.4, skins, t);
  }
  c.restore();
}
