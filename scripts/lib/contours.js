// SOURCE — you own this file. Edit freely, by hand or by agent.
//
// scripts/lib/contours.js
//
// PURE. The art on the share card (scripts/render-og-card.js): the contour lines of a made-up
// hillside, as SVG. The hillside falls to the lower left and has a few hills on it, so long
// lines run the height of the drawing and bend around the hills. Marching squares traces each
// line. Every fifth line is an index contour, drawn a step stronger, as on a survey map.
//
// The lines carry two classes, `line` and `index`, and no colour: the card's stylesheet draws
// them in the stone neutrals. The drawing is seeded (mulberry32, as the contour art on the
// site's project tiles in js/modules/thoughts.js), so the same seed always gives the same
// lines. The card seeds it with the owner's name.

// A small seeded random number generator (mulberry32).
export function seeded(text) {
  let h = 1779033703 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A height field: `count` seeded hills (Gaussian; one in four is a hollow), placed in the
// part of the drawing that `xs` and `ys` name as fractions of its size, and a ripple of three
// harmonics so that no line is a perfect curve.
function hills(rand, count, xs, ys, W, H) {
  const bumps = Array.from({ length: count }, () => ({
    x: W * (xs[0] + rand() * (xs[1] - xs[0])),
    y: H * (ys[0] + rand() * (ys[1] - ys[0])),
    s: 90 + rand() * 150,
    h: (rand() < 0.25 ? -0.6 : 1) * (0.5 + rand() * 0.5),
  }));
  const waves = Array.from({ length: 3 }, () => ({
    fx: ((1 + rand() * 2) / W) * Math.PI * 2,
    fy: ((1 + rand() * 2) / H) * Math.PI * 2,
    p: rand() * 6.3,
  }));
  return (x, y) =>
    bumps.reduce((s, b) => s + b.h * Math.exp(-((x - b.x) ** 2 + (y - b.y) ** 2) / (2 * b.s * b.s)), 0) +
    0.06 * waves.reduce((s, w) => s + Math.sin(x * w.fx + w.p) * Math.cos(y * w.fy + w.p), 0);
}

// The isolines of f at n levels spread evenly over its range, traced by marching squares on a
// grid of `cell` px. Each level is one path of short segments; round caps join them into a
// smooth line.
function isolines(f, n, W, H, cell = 6) {
  const nx = Math.ceil(W / cell) + 1;
  const ny = Math.ceil(H / cell) + 1;
  const g = new Float64Array(nx * ny);
  let lo = Infinity;
  let hi = -Infinity;
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const v = f(i * cell, j * cell);
      g[j * nx + i] = v;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
  }
  const pt = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`;
  const paths = [];
  for (let k = 0; k < n; k++) {
    const level = lo + ((k + 0.5) / n) * (hi - lo);
    const at = (v1, v2) => (level - v1) / (v2 - v1);
    let d = '';
    for (let j = 0; j < ny - 1; j++) {
      for (let i = 0; i < nx - 1; i++) {
        // The corners of the cell: a top left, b top right, c bottom right, e bottom left.
        const a = g[j * nx + i];
        const b = g[j * nx + i + 1];
        const c = g[(j + 1) * nx + i + 1];
        const e = g[(j + 1) * nx + i];
        const x0 = i * cell;
        const y0 = j * cell;
        const cut = [];
        if (a < level !== b < level) cut.push([x0 + at(a, b) * cell, y0]);
        if (b < level !== c < level) cut.push([x0 + cell, y0 + at(b, c) * cell]);
        if (e < level !== c < level) cut.push([x0 + at(e, c) * cell, y0 + cell]);
        if (a < level !== e < level) cut.push([x0, y0 + at(a, e) * cell]);
        if (cut.length === 2) {
          d += `M${pt(cut[0])}L${pt(cut[1])}`;
        } else if (cut.length === 4) {
          // A saddle: the value at the centre says which corners the line cuts off.
          const centreSideOfA = ((a + b + c + e) / 4 < level) === a < level;
          d += centreSideOfA
            ? `M${pt(cut[0])}L${pt(cut[1])}M${pt(cut[2])}L${pt(cut[3])}`
            : `M${pt(cut[0])}L${pt(cut[3])}M${pt(cut[1])}L${pt(cut[2])}`;
        }
      }
    }
    if (d) paths.push(`<path class="${k % 5 === 4 ? 'index' : 'line'}" d="${d}"/>`);
  }
  return paths.join('');
}

// The slope: a hillside that falls to the lower left, at a seeded angle, with four hills on
// the right of it. 30 lines.
export function slopeSvg(seed, { width = 1200, height = 630 } = {}) {
  const rand = seeded(seed);
  const h = hills(rand, 4, [0.45, 1.0], [0, 1], width, height);
  const angle = -0.35 - rand() * 0.2;
  const f = (x, y) => ((x * Math.cos(angle) + y * Math.sin(angle)) / width) * 2.2 + 0.45 * h(x, y);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}">${isolines(f, 30, width, height)}</svg>`;
}
