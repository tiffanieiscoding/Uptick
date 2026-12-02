// Title screen helpers: pixel-art logo (SVG) and the scrolling market ticker.

const GLYPHS = {
  U: ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  I: ['111', '010', '010', '010', '010', '010', '111'],
  C: ['01111', '10000', '10000', '10000', '10000', '10000', '01111'],
  K: ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  '^': ['0001000', '0011100', '0111110', '1111111', '0011100', '0011100', '0011100'],
};

function glyphPath(rows, ox) {
  let d = '';
  rows.forEach((row, y) => {
    [...row].forEach((bit, x) => {
      if (bit === '1') d += `M${ox + x} ${y}h1v1h-1z`;
    });
  });
  return d;
}

export function logoSVG() {
  const word = 'UPTICK';
  let x = 0;
  const parts = [];
  [...word].forEach((ch, i) => {
    const rows = GLYPHS[ch];
    parts.push({ d: glyphPath(rows, x), i, cls: 'lt' });
    x += rows[0].length + 1;
  });
  x += 1;
  parts.push({ d: glyphPath(GLYPHS['^'], x), i: word.length, cls: 'lt arrow' });
  x += GLYPHS['^'][0].length;

  const W = x + 1;
  const H = 8;
  const groups = parts
    .map((p) => `<g class="${p.cls}" style="--i:${p.i}">
        <path d="${p.d}" transform="translate(0 1)" fill="#3b1d06"/>
        <path d="${p.d}" fill="${p.cls.includes('arrow') ? 'url(#upArrow)' : 'url(#upGold)'}"/>
        <path d="${p.d}" fill="url(#upShine)"/>
      </g>`)
    .join('');

  return `<svg class="title-logo" viewBox="-0.5 -0.5 ${W + 0.5} ${H + 0.5}" shape-rendering="crispEdges" role="img" aria-label="Uptick">
    <defs>
      <linearGradient id="upGold" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fde68a"/>
        <stop offset="0.5" stop-color="#f5b942"/>
        <stop offset="1" stop-color="#d97706"/>
      </linearGradient>
      <linearGradient id="upArrow" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#bbf7d0"/>
        <stop offset="0.5" stop-color="#4ade80"/>
        <stop offset="1" stop-color="#16a34a"/>
      </linearGradient>
      <linearGradient id="upShine" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#fff" stop-opacity="0.45"/>
        <stop offset="0.16" stop-color="#fff" stop-opacity="0.45"/>
        <stop offset="0.16" stop-color="#fff" stop-opacity="0"/>
      </linearGradient>
    </defs>
    ${groups}
  </svg>`;
}

const TICKERS = [
  'S&P 500', 'NASDAQ', 'DOW', 'CAC 40', 'GOLD', 'OIL', 'EUR/USD',
  'BITCOIN', '10Y YIELD', 'NIKKEI', 'FTSE 100', 'SILVER', 'DAX',
];

export function tickerHTML() {
  const items = TICKERS.map((name) => {
    const up = Math.random() < 0.62;
    const pct = (Math.random() * 2.4 + 0.05).toFixed(2);
    return `<span class="tk ${up ? 'up' : 'down'}"><b>${name}</b> ${up ? '▲' : '▼'} ${pct}%</span>`;
  }).join('');
  // Duplicated so the loop is seamless.
  return `<div class="ticker" aria-hidden="true"><div class="ticker-track">${items}${items}</div></div>`;
}
