// The cabins built from the kit (sfcockpitkit.js), one for each cockpit id that has been rebuilt; the other ids still have
// theirs in sfcockpitview.js and sfcockpitthemes.js. A cabin says what it is made of, how its screens look and glow, and
// `build(k)` puts it together. Every part is there for something: its label or its place says what.
//
// To make one: starfighter-mods.md, section 12.

import { bare, paint, plate, soft } from './sfcockpitkit.js';

const HALF = Math.PI / 2;

// ---------------------------------------------------------------- parts that more than one craft has

// A flat wall a b c d, its corners in order round it, facing `to`.
function wall(k, pts, s, to = [0, -0.15, 0], o = {}) {
  const [a, b, c] = pts,
    n = [0, 1, 2].map(i => {
      const j = (i + 1) % 3,
        l = (i + 2) % 3;
      return (b[j] - a[j]) * (c[l] - a[l]) - (b[l] - a[l]) * (c[j] - a[j]);
    });
  const f = n[0] * (to[0] - a[0]) + n[1] * (to[1] - a[1]) + n[2] * (to[2] - a[2]);
  const q = f < 0 ? [pts[0], pts[3], pts[2], pts[1]] : pts;
  k.face(...q, s, o);
}
// A pane the same way, seen from inside.
const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
function pane(k, ...pts) {
  k.pane(...pts);
}

// A stick: its boot on the floor, and a grip with a trigger, a hat and a button (`make` draws the grip, at the top of the
// shaft). It turns about its foot as the pilot steers.
function stick(k, at, tall, s, make, lean = -0.12) {
  k.at(...at, () => {
    k.at(0, 0.006, 0, () => k.box(0.15, 0.014, 0.15, s.plate, 0.003));
    for (const x of [-0.062, 0.062]) for (const z of [-0.062, 0.062]) k.at(x, 0.013, z, -HALF, 0, 0, () => k.bolt(0.005, s.bolt));
    // a boot of folded rubber
    const folds = [];
    for (let i = 0; i <= 8; i++) folds.push([0.052 - i * 0.0042 + (i % 2 ? 0.006 : -0.003), 0.012 + i * 0.011]);
    folds.push([0.013, 0.104]);
    k.lathe(folds, s.rubber, { seg: 20, sharp: 0.2 });
    k.mover('stick', [0, 0.012, 0], () =>
      k.at(0, 0, 0, lean, 0, 0, () => {
        k.at(0, tall / 2 + 0.03, 0, () => k.cyl(0.0115, 0.0105, tall - 0.06, s.shaft, 14));
        k.at(0, 0.115, 0, () => k.torus(0.0125, 0.003, s.bolt, { seg: 14, tube: 6 }));
        k.at(0, tall, 0, () => make(k));
      })
    );
  });
}
// A pistol grip: finger ridges, a head with a hat switch and two buttons, a trigger under it.
function grip(k, s) {
  k.lathe([[0.014, -0.07], [0.021, -0.066], [0.022, -0.045], [0.0195, -0.036], [0.0225, -0.026], [0.0195, -0.015], [0.0225, -0.004], [0.0195, 0.008], [0.0225, 0.019], [0.021, 0.034], [0.012, 0.04]], s.grip, { seg: 16, sharp: 0.1 });
  k.at(0, 0.052, -0.006, -0.32, 0, 0, () => {
    k.box(0.05, 0.034, 0.054, s.head, 0.008);
    k.at(0, 0.017, -0.006, -HALF, 0, 0, () => k.knob(0.0085, 0.01, s.rubber));
    k.at(-0.015, 0.018, 0.013, -HALF, 0, 0, () => k.lamp(0.01, 0.01, 0.006, 0xb3201a, 'panel', { round: true, level: 0.25, body: s.shaft }));
    k.at(0, 0, 0.027, () => k.box(0.034, 0.02, 0.003, s.shaft, 0.001));
    k.both(e => k.at(e * 0.013, 0, 0.0288, () => k.bolt(0.0025, s.bolt)));
  });
  k.at(0, 0.03, -0.03, 0.35, 0, 0, () => k.box(0.012, 0.034, 0.012, s.trigger, 0.004));
  k.at(0, -0.071, 0, () => k.cyl(0.024, 0.024, 0.006, s.shaft, 16));
}
// A pedal each side, in its rails, worn where boots rest.
function pedals(k, x, y, z, s) {
  k.both(e =>
    k.mover(e > 0 ? 'pedalR' : 'pedalL', [e * x, y - 0.08, z], () =>
      k.at(e * x, y, z, -0.5, 0, 0, () => {
        k.box(0.105, 0.15, 0.014, s.tread, 0.004);
        k.at(0, -0.078, 0.014, () => k.box(0.105, 0.012, 0.04, s.shaft, 0.004));
        k.both(q => k.at(q * 0.056, 0, 0.006, () => k.box(0.007, 0.15, 0.026, s.shaft, 0.002)));
        k.at(0, 0, -0.03, HALF, 0, 0, () => k.cyl(0.011, 0.011, 0.05, s.shaft, 10));
      })
    )
  );
  k.both(e => k.at(e * x, y - 0.1, z + 0.02, () => k.box(0.03, 0.02, 0.3, s.plate, 0.003)));
}
// A lever in a slotted gate: `mover` names what moves it.
function lever(k, at, mover, s, { long = 0.1, knob = null, wide = 0.05, deep = 0.15, legend = null } = {}) {
  k.at(...at, () => {
    k.at(0, 0.004, 0, () => k.box(wide, 0.01, deep, s.plate, 0.003));
    k.at(0, 0.0095, 0, () => k.box(0.012, 0.002, deep - 0.025, s.dark, 0.0004));
    if (legend) legend(k);
    k.mover(mover, [0, -0.03, 0], () => {
      k.at(0, long / 2, 0, () => k.box(0.009, long, 0.016, s.shaft, 0.003));
      k.at(0, long, 0, () => (knob ? knob(k) : k.ball(0.019, s.grip)));
    });
  });
}
// A seat with a bolstered back, a ribbed head rest and its harness hanging ready.
function seat(k, s, { y = -0.6, back = 0.36, wide = 0.42, head = 0.02, ribs = 5, belt = true, fit = null } = {}) {
  // pan and its frame
  k.at(0, y, back - 0.24, 0.06, 0, 0, () => {
    k.at(0, -0.055, 0, () => k.box(wide + 0.04, 0.05, 0.5, s.frame, 0.01));
    k.at(0, 0, 0.02, () => k.pad(wide - 0.08, 0.09, 0.42, s.leather, 0.3));
    k.at(0, 0.004, -0.2, () => k.pad(wide - 0.08, 0.085, 0.1, s.leather, 0.6));
    k.both(e => k.at(e * (wide / 2 - 0.02), 0.022, 0.03, () => k.pad(0.07, 0.11, 0.42, s.leather, 0.5)));
  });
  k.at(0, y + 0.3, back, -0.12, 0, 0, () => {
    k.at(0, -0.02, 0.055, () => k.box(wide + 0.05, 0.66, 0.05, s.frame, 0.012));
    const rib = 0.52 / ribs;
    for (let i = 0; i < ribs; i++) k.at(0, -0.24 + rib * (i + 0.5), 0.004, () => k.pad(wide - 0.12, rib * 1.02, 0.075, s.leather, 0.5));
    k.both(e => k.at(e * (wide / 2 - 0.035), 0, -0.01, 0, -e * 0.25, 0, () => k.pad(0.085, 0.53, 0.105, s.leather, 0.45)));
    // head rest, on two posts
    k.both(e => k.at(e * 0.05, 0.31, 0.045, () => k.cyl(0.008, 0.008, 0.12, s.shaft, 10)));
    k.at(0, 0.3 + head + 0.06, 0.028, () => {
      for (let i = 0; i < 3; i++) k.at(0, -0.045 + i * 0.045, 0, () => k.pad(0.2, 0.047, 0.07, s.leather, 0.6));
      k.at(0, 0, 0.04, () => k.box(0.21, 0.15, 0.02, s.frame, 0.006));
      k.both(e => k.at(e * 0.115, 0, -0.012, 0, -e * 0.5, 0, () => k.pad(0.05, 0.13, 0.075, s.leather, 0.6)));
    });
    if (belt)
      k.both(e => {
        k.strap([[e * 0.075, 0.27, 0.02], [e * 0.08, 0.2, -0.052], [e * 0.088, 0.02, -0.062], [e * 0.1, -0.16, -0.058], [e * 0.13, -0.27, -0.09]], 0.042, s.web, [0, 0, -1]);
        k.at(e * 0.092, -0.03, -0.0665, 0, Math.PI, 0, () => k.box(0.052, 0.03, 0.006, s.bolt, 0.002));
      });
    fit?.(k);
  });
}

// The live screens, each in its own deep bezel: `bays` [x, y, z, turned, which].
function screens(k, s, bays, { t = 0.0055, deep = 0.026, bolts = true } = {}) {
  for (const [x, y, z, ry, bay] of bays)
    k.at(x, y, z, -0.11, ry, 0, () => {
      k.screen(bay);
      const w = bay === 1 ? 0.1545 : 0.1438,
        h = 0.1178;
      for (const e of [-1, 1]) {
        k.at(e * (w / 2 + t / 2 - 0.001), 0, 0.004, () => k.box(t, h + t * 2, deep, s.shell, 0.0022));
        k.at(0, e * (h / 2 + t / 2 - 0.001), 0.004, () => k.box(w, t, deep, s.shell, 0.0022));
        if (bolts) for (const q of [-1, 1]) k.at(e * (w / 2 + 0.0018), q * (h / 2 + 0.0018), 0.004 + deep / 2, () => k.bolt(0.0026, s.steel));
      }
    });
}
// A closed ring of beam about a line along z.
function hoop(k, x, y, z, r, n, w, h, s, { turn = 0, to = null } = {}) {
  const p = [];
  for (let i = 0; i < n; i++) p.push([x + Math.cos((i / n) * Math.PI * 2 + turn) * r, y + Math.sin((i / n) * Math.PI * 2 + turn) * r, z]);
  k.beam(p, w, h, s, { closed: true, to: to || [x, y, z], r: Math.min(w, h) * 0.22 });
  return p;
}

// A smooth skin over `rings` of points (each the same number, in order round it), facing out, or in with `inside`.
function loft(k, rings, s, { closed = true, inside = false, skip = null, edge = 0 } = {}) {
  const n = rings[0].length,
    mid = rings.map(r => r.reduce((a, p) => a.map((v, q) => v + p[q] / n), [0, 0, 0])),
    sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const nor = rings.map((r, j) =>
    r.map((p, i) => {
      const a = r[closed ? (i + n - 1) % n : Math.max(0, i - 1)],
        b = r[closed ? (i + 1) % n : Math.min(n - 1, i + 1)],
        c = rings[Math.max(0, j - 1)][i],
        d = rings[Math.min(rings.length - 1, j + 1)][i];
      let v = cross(sub(b, a), sub(d, c));
      const l = Math.hypot(...v) || 1,
        out = sub(p, mid[j]),
        f = (v[0] * out[0] + v[1] * out[1] + v[2] * out[2] < 0) !== inside ? -1 : 1;
      return v.map(x => (x * f) / l);
    })
  );
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      if (skip?.(j, i)) continue;
      const q = (i + 1) % n,
        P = [rings[j][i], rings[j][q], rings[j + 1][q], rings[j + 1][i]],
        M = [nor[j][i], nor[j][q], nor[j + 1][q], nor[j + 1][i]],
        g = cross(sub(P[1], P[0]), sub(P[3], P[0]));
      if (g[0] * M[0][0] + g[1] * M[0][1] + g[2] * M[0][2] < 0) P.reverse(), M.reverse();
      k.face(...P, s, { n: M, cell: 0.12, edge });
    }
}

// The panels' printing: `p` is the sheet's pen, in centimetres.
const INK = '#cfccbf';
// A field of square keys, `rows` by `cols`, some of them lit. `colors`: a letter each, '.' for a dark one.
function keys(p, x, y, size, gap, rows, colors, { lit = 0.55 } = {}) {
  rows.forEach((r, j) =>
    [...r].forEach((c, i) => {
      const at = [x + i * (size + gap), y + (rows.length - 1 - j) * (size + gap)];
      if (c === ' ') return;
      p.key(...at, size, size, c === '.' ? '#3a3c40' : colors[c], { lit: c === '.' ? 0 : lit });
    })
  );
}
// A row of breakers: black buttons with a white collar, one of them pulled in every so many.
function breakers(p, x, y, n, step, labels, ink = INK) {
  for (let i = 0; i < n; i++) {
    const a = x + i * step;
    p.round(a, y, 0.42, { color: '#77797c', high: 0.2, rough: 0.4, metal: 0.7 });
    p.round(a, y, 0.3, { color: '#141415', high: 1.1, rough: 0.5 });
    p.text(labels[i % labels.length], a, y - 0.78, 0.26, ink);
  }
}
// The slot of a bar (Kit.bar goes in it), with marks beside it.
function gauge(p, x, y, w, h, label, ink = INK) {
  p.rect(x - 0.12, y - 0.12, w + 0.24, h + 0.24, { color: '#08090a', high: -0.6, rough: 0.6, r: 0.08 });
  for (let i = 0; i <= 4; i++) p.line([[x + w + 0.2, y + (i * h) / 4], [x + w + (i % 2 ? 0.35 : 0.5), y + (i * h) / 4]], 0.05, { color: ink, high: 0, rough: 0.6 });
  if (label) p.text(label, x + w / 2, y - 0.5, 0.3, ink);
}
// A slot for a data card, with the card in it.
function cards(p, x, y, w, label, color = '#b9862a', ink = INK) {
  p.rect(x, y, w, 0.55, { color: '#050505', high: -1.8, rough: 0.8, r: 0.06 });
  p.rect(x + 0.2, y + 0.12, w - 0.4, 0.3, { color, high: 0.6, rough: 0.5 });
  p.text(label, x + w / 2, y + 0.95, 0.3, ink);
}

// ---------------------------------------------------------------- the X-wing

// T-65: a narrow tub let into the root of a long nose, dark grey and hard used. Its canopy is a few flat panes in thick
// frames; the targeting computer swings in on an arm; fields of square keys in white, red and green stand either side; a
// lever closes the S-foils; the astromech's dome looks in from behind.
const X = {
  shell: paint(0x4a4e53, 0.55),
  frame: paint(0x4e5256, 0.52),
  tub: paint(0x3a3e43, 0.6),
  dark: paint(0x1d1f22, 0.62),
  trim: paint(0x7a2a20, 0.5),
  steel: bare(0x9a9c9e, 0.36),
  gun: bare(0x54575b, 0.42),
  plate: bare(0x6c6f72, 0.5),
  floor: plate(0x6a6d70),
  leather: soft(0x3a2c22, 0.5),
  roll: soft(0x1b1b1c, 0.7),
  rubber: soft(0x131314, 0.75),
  web: soft(0xa79c80, 0.85),
  hull: paint(0xa9a8a2, 0.62),
  red: paint(0x74241b, 0.6)
};
const X_KIT = { plate: X.plate, bolt: X.steel, rubber: X.rubber, shaft: X.gun, grip: X.rubber, head: X.dark, trigger: X.trim, tread: X.floor, frame: X.gun, leather: X.leather, web: X.web, dark: X.dark };
const PANEL = '#33373c',
  KEYS = { w: '#e8e2cc', r: '#d23a26', g: '#3fae58', a: '#e09a2c', b: '#5fa8d8' };

function xwing(k) {
  // ---- the canopy: sill, posts and roof rails, each a thick frame with a gasket along the glass
  // The windscreen is one long raked pane, from the foot of the nose to the hoop over the pilot's head, so its two posts
  // open out as they climb. Behind the hoop the roof is solid. A side window runs to a point in front, with one post
  // under the hoop and a short window aft of it.
  const S = [[0.36, -0.14, -1.1], [0.51, -0.075, -0.05], [0.49, -0.03, 0.46]], // sill: front corner, middle, back
    R = [[0.35, 0.37, 0.05], [0.29, 0.335, 0.46]], // the hoop's top corner, and the roof's back one
    sillX = z => S[0][0] + ((S[1][0] - S[0][0]) * (z - S[0][2])) / (S[1][2] - S[0][2]);
  const sd = (p, e) => [p[0] * e, p[1], p[2]];
  const frame = (pts, w = 0.034, h = 0.05) => {
    k.beam(pts, w, h, X.frame, { to: [0, 0.05, -0.1], r: 0.006 });
    k.beam(pts, w * 0.42, 0.006, X.gun, { to: [0, 0.05, -0.1], r: 0.002, off: h / 2 + 0.001 });
  };
  k.both(e => {
    frame([sd(S[0], e), sd(R[0], e)], 0.027, 0.038);
    frame([sd(S[1], e), sd(R[0], e)], 0.03);
    frame([sd(S[2], e), sd(R[1], e)], 0.05, 0.06);
    frame([sd(R[0], e), sd(R[1], e)], 0.036);
    k.beam(S.map(p => sd(p, e)), 0.05, 0.05, X.frame, { to: [0, 0.3, 0], r: 0.008 });
    // where a post stands on the sill, its foot is bolted through a shoe
    k.at(e * (S[1][0] - 0.012), S[1][1] + 0.018, S[1][2] + 0.004, 0, 0, e * 0.36, () => {
      k.at(0, 0.008, 0, () => k.box(0.044, 0.054, 0.072, X.shell, 0.006));
      for (const q of [-1, 1]) k.at(-e * 0.0225, 0.014, q * 0.02, 0, -e * HALF, 0, () => k.bolt(0.0045, X.steel));
    });
    // bolts up the posts and along the roof
    const on = (a, b, n, off = 0.031) => {
      const at = [a, b].map(p => {
          const d = [-p[0] * e, 0.05 - p[1], -0.1 - p[2]],
            l = Math.hypot(...d);
          return [p[0] * e + (d[0] / l) * off, p[1] + (d[1] / l) * off, p[2] + (d[2] / l) * off];
        }),
        m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
      k.bolts(...at, n, 0.0042, X.steel, [-m[0] * e, 0.05 - m[1], -0.1 - m[2]]);
    };
    on(lerp(S[0], R[0], 0.08), lerp(S[0], R[0], 0.94), 9, 0.0235);
    on(lerp(R[0], R[1], 0.12), lerp(R[0], R[1], 0.88), 4);
    on(lerp(S[1], R[0], 0.2), lerp(S[1], R[0], 0.92), 5, 0.03);
    // a hand rail on the roof frame, to climb out by
    k.at(e * 0.272, 0.335, 0.26, 0, HALF * e, 0, () => k.at(0, 0, 0, 0.9, 0, 0, () => k.grab(0.17, 0.032, 0.0065, X.steel, X.gun)));
    pane(k, sd(S[0], e), sd(S[1], e), sd(R[0], e), sd(R[0], e));
    pane(k, sd(S[1], e), sd(S[2], e), sd(R[1], e), sd(R[0], e));
  });
  frame([sd(S[0], -1), S[0]], 0.036, 0.04);
  frame([sd(R[0], -1), R[0]], 0.034);
  pane(k, sd(S[0], -1), S[0], R[0], sd(R[0], -1));
  // the roof behind the hoop, quilted, with the duct that keeps the pilot's visor clear
  wall(k, [sd(R[0], -1), R[0], R[1], sd(R[1], -1)], X.tub, [0, 0, 0.1]);
  for (const x of [-0.17, 0, 0.17]) k.at(x, 0.345, 0.255, -0.085, 0, 0, () => k.pad(0.155, 0.022, 0.3, X.leather, 0.3));
  k.tube([[0.255, 0.322, 0.43], [0.255, 0.33, 0.2], [0.24, 0.322, 0.09], [0.21, 0.29, 0.03]], 0.0125, X.rubber, { ribs: 110 });
  k.at(0.205, 0.283, 0.018, 0.75, 0, 0, () => k.cyl(0.013, 0.02, 0.024, X.gun, 14));
  // the catch that lets the canopy go, overhead, striped
  k.at(0, 0.333, 0.05, HALF, 0, 0, () => {
    k.panel(0.15, 0.05, p => p.face('#2a2c2f').hazard(0.2, 0.2, 14.6, 0.9).hazard(0.2, 3.9, 14.6, 0.9).text('CANOPY RELEASE', 7.5, 2.5, 0.95, '#e8c24a').corners(0.5, 0.18), X.gun);
    k.at(0, -0.048, 0.01, () => k.grab(0.1, 0.03, 0.006, X.trim, X.gun));
  });
  // a lamp to read by, on the hoop, on its bent neck
  k.at(-0.42, -0.022, 0.45, () => {
    k.tube([[0.2, 0.365, -0.41], [0.2, 0.33, -0.385], [0.19, 0.315, -0.36]], 0.005, X.gun);
    k.at(0.188, 0.31, -0.352, 0.7, 0, 0, () => {
      k.lathe([[0.016, -0.02], [0.016, 0.006], [0.008, 0.018], [0, 0.018]], X.dark, { seg: 14 });
      k.at(0, -0.018, 0, HALF, 0, 0, () => k.lamp(0.024, 0.024, 0.003, 0xffb070, 'panel', { round: true, level: 0.8 }));
    });
  });

  // ---- the dash: a padded brow, three hooded screens, and a face of switches
  const lip = [-0.0715, -0.505];
  k.beam([[-0.43, lip[0] - 0.013, -0.53], [-0.25, lip[0] - 0.008, lip[1] - 0.012], [0.25, lip[0] - 0.008, lip[1] - 0.012], [0.43, lip[0] - 0.013, -0.53]], 0.032, 0.015, X.roll, { to: [0, 2, -0.5], r: 0.005 });
  wall(k, [[-0.43, lip[0] - 0.006, -0.53], [0.43, lip[0] - 0.006, -0.53], [0.35, -0.162, -1.1], [-0.35, -0.162, -1.1]], X.roll, [0, 1, 0]);
  // the face behind the screens
  wall(k, [[-0.27, -0.09, -0.565], [0.27, -0.09, -0.565], [0.27, -0.3, -0.545], [-0.27, -0.3, -0.545]], X.dark);
  screens(k, X, [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]]);
  // under them, the row the pilot's fingers find without looking
  k.at(0, -0.2505, -0.525, -0.42, 0, 0, () => {
    k.panel(0.5, 0.046, p => {
      p.face(PANEL).worn(12, 2, 3).worn(38, 2, 3).corners(0.5, 0.2);
      const names = ['PWR', 'NAV', 'IFF', 'COMM', 'ENG 1', 'ENG 2', 'ENG 3', 'ENG 4', 'LASER', 'S-FOIL', 'TORP', 'SHLD'];
      names.forEach((n, i) => p.text(n, 3.2 + i * 3.95, 0.75, 0.42, INK));
      for (const i of [3, 7]) p.line([[3.2 + i * 3.95 + 1.97, 0.5], [3.2 + i * 3.95 + 1.97, 4.1]], 0.06, { color: INK, high: 0, rough: 0.6 });
    }, X.gun);
    for (let i = 0; i < 12; i++) k.at((3.2 + i * 3.95 - 25) / 100, 0.005, 0.004, () => (i === 9 || i === 10 ? guarded(k, i === 10) : k.toggle(X.steel, i !== 1)));
  });
  wall(k, [[-0.26, -0.27, -0.515], [0.26, -0.27, -0.515], [0.26, -0.33, -0.56], [-0.26, -0.33, -0.56]], X.tub);

  // ---- a cheek each side of the screens, turned to the pilot
  // left: shields and power; its lamps are the craft's
  k.at(-0.335, -0.178, -0.475, -0.12, 0.62, 0, () => {
    k.box(0.166, 0.178, 0.03, X.shell, 0.006);
    k.at(0, 0, 0.0165, () => {
      k.panel(0.15, 0.162, p => {
        p.face(PANEL).worn(5, 5, 4).corners(0.45, 0.2);
        keys(p, 0.95, 5.9, 1.15, 0.3, ['wrw.wg', 'w.wwrg', 'rw.wwg', 'gwrw.a'], KEYS);
        p.seam([[0.6, 5.2], [14.4, 5.2]]);
        p.text('DEFLECTOR', 4.2, 4.6, 0.42);
        p.text('FORE', 1.7, 0.7, 0.36).text('EVEN', 4.2, 0.7, 0.36).text('AFT', 6.7, 0.7, 0.36);
        gauge(p, 10.2, 5.9, 0.8, 8.4, '');
        gauge(p, 12.6, 5.9, 0.8, 8.4, '');
        p.text('AUX SYSTEMS', 11.8, 3.6, 0.42);
        breakers(p, 9.7, 2.3, 4, 1.45, ['HTR', 'FAN', 'LTS', 'REC']);
        p.seam([[0.6, 12], [9.2, 12]]);
        p.text('SHD', 10.6, 14.9, 0.42).text('THR', 13, 14.9, 0.42);
        p.text('REACTOR', 11.8, 4.6, 0.42);
      }, X.gun);
      k.at(0.031, 0.02, 0.0042, () => k.bar(0.008, 0.084, 0x46b6ff, 'shield'));
      k.at(0.055, 0.02, 0.0042, () => k.bar(0.008, 0.084, 0xf0a030, 'thrust'));
      k.at(-0.033, -0.052, 0.004, () => k.knob(0.011, 0.012, X.dark, X.web));
      k.at(-0.001, 0.066, 0.004, () => k.sign('SHIELD', 0.03, 0.013, 0x49b8ff, 'shield', { size: 0.62 }));
      k.at(-0.001, 0.05, 0.004, () => k.sign('LOW', 0.03, 0.011, 0xff5030, 'shieldLow', { size: 0.62 }));
      k.at(-0.037, 0.066, 0.004, () => k.sign('POWER', 0.028, 0.013, 0x74e08a, 'power', { size: 0.62 }));
      k.at(-0.037, 0.05, 0.004, () => k.sign('ION', 0.028, 0.011, 0x8fd0ff, 'ion', { size: 0.62 }));
    });
  });
  // right: weapons: a lamp for each torpedo aboard, the lock, and who has locked on to the craft
  k.at(0.335, -0.178, -0.475, -0.12, -0.62, 0, () => {
    k.box(0.166, 0.178, 0.03, X.shell, 0.006);
    k.at(0, 0, 0.0165, () => {
      k.panel(0.15, 0.162, p => {
        p.face(PANEL).worn(9, 5, 4).corners(0.45, 0.2);
        p.text('PROTON TORPEDOES', 7.5, 15, 0.5);
        p.seam([[0.6, 9.3], [14.4, 9.3]]);
        p.rect(1.2, 9.9, 12.6, 4.3, { color: '#17181a', high: -0.4, rough: 0.6, r: 0.2 });
        keys(p, 6.0, 0.9, 1.1, 0.28, ['wwrwwg', 'rww.gw', 'w.wrww', 'gwwwaw'], KEYS);
        p.text('LASERS', 2.9, 5.6, 0.42);
        p.text('1', 1.6, 0.8, 0.36).text('2', 2.9, 0.8, 0.36).text('4', 4.2, 0.8, 0.36);
      }, X.gun);
      for (let i = 0; i < 6; i++) k.at(-0.05 + (i % 3) * 0.05 * 0.82 + 0.009, 0.05 - Math.floor(i / 3) * 0.02, 0.003, () => k.lamp(0.03, 0.011, 0.005, 0xffa62e, 'arm' + (i + 1), { level: 1.3, body: X.dark }));
      k.at(-0.046, -0.054, 0.004, () => k.knob(0.0105, 0.012, X.dark, X.web));
      k.at(-0.058, 0.0035, 0.004, () => k.sign('LOCK', 0.026, 0.013, 0xff4a30, 'lock', { size: 0.62 }));
      k.at(-0.029, 0.0035, 0.004, () => k.sign('HEAT', 0.026, 0.013, 0xffa030, 'heat', { size: 0.62 }));
      k.at(0.004, 0.0035, 0.004, () => k.sign('GUNS OUT', 0.034, 0.013, 0xff4a30, 'gunsLocked', { size: 0.52 }));
      k.at(0.046, 0.0035, 0.004, () => k.sign('MISSILE', 0.036, 0.013, 0xff2a1c, 'warn', { size: 0.62 }));
    });
  });
  // the gap between cheek and sill: the frame's knee, and the cable that feeds each panel
  k.both(e => {
    wall(k, [[e * 0.26, -0.1, -0.58], [e * 0.425, -0.09, -0.66], [e * 0.485, -0.37, -0.62], [e * 0.255, -0.37, -0.58]], X.tub);
    k.tube([[e * 0.385, -0.24, -0.47], [e * 0.42, -0.27, -0.46], [e * 0.445, -0.25, -0.5], [e * 0.432, -0.17, -0.55]], 0.007, X.rubber, { ribs: 90 });
    k.tube([[e * 0.375, -0.25, -0.47], [e * 0.41, -0.285, -0.44], [e * 0.452, -0.275, -0.47], [e * 0.44, -0.18, -0.51]], 0.0045, X.trim);
    k.at(e * 0.436, -0.165, -0.552, () => k.box(0.03, 0.03, 0.03, X.gun, 0.004));
  });

  // ---- the targeting computer, on an arm from the left sill
  k.at(-0.286, -0.03, -0.5, -0.06, 0.48, 0, () => {
    k.scopeScreen(0.097);
    const h = 0.054;
    k.at(0, 0, -0.034, () => k.box(0.112, 0.112, 0.06, X.shell, 0.007, { no: '+z' }));
    for (const e of [-1, 1]) {
      k.at(e * 0.0525, 0, 0.004, () => k.box(0.009, 0.114, 0.024, X.shell, 0.0025));
      k.at(0, e * 0.0525, 0.004, () => k.box(0.098, 0.009, 0.024, X.shell, 0.0025));
      // the grips it is pulled in by
      k.at(e * 0.064, 0, -0.012, 0, (e * HALF), HALF, () => k.grab(0.07, 0.014, 0.0045, X.steel, X.gun));
    }
    k.at(0, h + 0.006, 0.012, () => k.box(0.118, 0.006, 0.05, X.dark, 0.002));
    k.at(0.035, -0.0525, 0.0165, () => k.lamp(0.008, 0.0035, 0.002, 0xff5a30, 'target', { level: 2 }));
    k.both(e => k.both(q => k.at(e * 0.0525, q * 0.0525, 0.0165, () => k.bolt(0.0028, X.steel))));
    k.at(0, 0, -0.075, HALF, 0, 0, () => k.cyl(0.02, 0.016, 0.03, X.gun, 14));
  });
  const elbow = [-0.43, -0.075, -0.53];
  k.tube([[-0.245, -0.028, -0.578], elbow], 0.0085, X.steel, { straight: true });
  k.at(...elbow, () => k.ball(0.0165, X.gun, { seg: 16 }));
  k.tube([elbow, [-0.452, -0.085, -0.4]], 0.0105, X.gun, { straight: true });
  k.at(-0.452, -0.088, -0.392, () => {
    k.box(0.036, 0.034, 0.06, X.gun, 0.005);
    k.at(0, 0.02, 0, () => k.cyl(0.012, 0.012, 0.014, X.steel, 6));
  });
  k.tube([[-0.25, -0.04, -0.575], [-0.32, -0.085, -0.56], [-0.415, -0.09, -0.54], [-0.447, -0.105, -0.42]], 0.0042, X.rubber);

  // ---- the tub: walls, consoles, floor, and the well for the feet
  k.both(e => {
    // the wall under the sill, padded where an elbow rests
    wall(k, [[e * 0.425, -0.09, -0.66], [e * 0.518, -0.07, -0.04], [e * 0.51, -0.32, -0.04], [e * 0.485, -0.33, -0.62]], X.tub);
    wall(k, [[e * 0.518, -0.07, -0.04], [e * 0.505, -0.03, 0.5], [e * 0.49, -0.32, 0.5], [e * 0.51, -0.32, -0.04]], X.tub);
    k.at(e * 0.505, -0.185, 0.13, 0, 0, e * 0.03, () => {
      k.box(0.014, 0.1, 0.42, X.gun, 0.004);
      k.at(-e * 0.018, 0.004, 0, () => k.pad(0.03, 0.072, 0.39, X.leather, 0.3));
      for (const z of [-0.2, 0.2]) k.both(q => k.at(-e * 0.0075, q * 0.043, z, 0, -e * HALF, 0, () => k.bolt(0.004, X.steel)));
    });
    // the hull's ribs, and the loom that runs behind them to the guns
    for (const z of [-0.45, -0.17]) k.beam([[e * (sillX(z) + 0.002), -0.115, z], [e * 0.488, -0.315, z]], 0.03, 0.018, X.frame, { to: [0, -0.2, z], r: 0.004 });
    k.tube([[e * 0.445, -0.235, -0.6], [e * 0.462, -0.24, -0.45], [e * 0.488, -0.245, -0.17], [e * 0.495, -0.25, -0.06], [e * 0.5, -0.3, 0.02]], 0.008, X.rubber, { ribs: 90 });
    k.tube([[e * 0.445, -0.257, -0.6], [e * 0.462, -0.262, -0.45], [e * 0.488, -0.267, -0.17], [e * 0.495, -0.272, -0.06], [e * 0.5, -0.31, 0.01]], 0.0055, X.trim);
    for (const z of [-0.45, -0.31, -0.17]) k.at(e * (0.462 + (z + 0.45) * 0.093 - 0.006), -0.248, z, 0, 0, e * 0.05, () => k.box(0.012, 0.05, 0.02, X.gun, 0.003));
    // the way in to the fuses, low on the console's side
    k.at(e * 0.247, -0.55, -0.12, 0, -e * HALF, 0, () =>
      k.panel(0.4, 0.26, p => {
        p.face('#3a3f45').worn(20, 13, 8, 12).corners(0.9, 0.35);
        p.text(e < 0 ? 'FUSES 1-24' : 'DROID RELAY', 10, 23, 1.2).vent(23, 4, 13, 18, 11).seam([[20.5, 1], [20.5, 25]]);
        p.hazard(2, 2, 16, 1.1);
        for (const y of [8, 13, 18]) p.round(4, y, 0.8, { color: '#8d9094', high: 0.2, rough: 0.35, metal: 1 }).line([[3.5, y], [4.5, y]], 0.18, { color: '#1a1b1c', high: -0.3 });
      }, X.gun, { dots: 12 })
    );
    k.bolts([e * (sillX(-0.52) + 0.004), -0.135, -0.52], [e * (sillX(-0.17) + 0.007), -0.12, -0.17], 5, 0.005, X.steel, [-e, 0, 0.1]);
    // console: its top, its edge, its side
    wall(k, [[e * 0.265, -0.33, -0.56], [e * 0.265, -0.31, 0.42], [e * 0.56, -0.3, 0.42], [e * 0.54, -0.32, -0.6]], X.shell, [0, 0.4, 0]);
    k.beam([[e * 0.262, -0.332, -0.56], [e * 0.262, -0.312, 0.42]], 0.022, 0.022, X.frame, { to: [0, 0, 0], r: 0.006 });
    wall(k, [[e * 0.262, -0.33, -0.56], [e * 0.262, -0.32, 0.42], [e * 0.24, -0.83, 0.42], [e * 0.24, -0.83, -0.56]], X.tub, [0, -0.5, 0]);
    for (const z of [-0.42, -0.1]) k.beam([[e * 0.262, -0.34, z], [e * 0.24, -0.82, z]], 0.034, 0.014, X.tub, { to: [0, -0.5, z], r: 0.004 });
    // pipes along its foot: coolant and air, clamped
    k.tube([[e * 0.222, -0.77, 0.42], [e * 0.222, -0.77, -0.6], [e * 0.2, -0.76, -1.0]], 0.013, X.plate);
    k.tube([[e * 0.228, -0.73, 0.42], [e * 0.228, -0.73, -0.55], [e * 0.21, -0.7, -1.0]], 0.0085, X.trim);
    for (const z of [0.1, -0.25, -0.55]) k.at(e * 0.228, -0.752, z, () => k.box(0.04, 0.075, 0.018, X.gun, 0.003));
    // the foot well
    wall(k, [[e * 0.266, -0.32, -0.55], [e * 0.2, -0.36, -1.12], [e * 0.2, -0.83, -1.12], [e * 0.244, -0.835, -0.55]], X.dark, [0, -0.6, -0.7]);
  });
  wall(k, [[-0.25, -0.33, -0.56], [0.25, -0.33, -0.56], [0.2, -0.36, -1.12], [-0.2, -0.36, -1.12]], X.dark, [0, -0.6, -0.7]);
  wall(k, [[-0.2, -0.36, -1.12], [0.2, -0.36, -1.12], [0.2, -0.82, -1.12], [-0.2, -0.82, -1.12]], X.dark, [0, -0.6, -0.7]);
  wall(k, [[-0.28, -0.825, 0.49], [0.28, -0.825, 0.49], [0.25, -0.82, -1.13], [-0.25, -0.82, -1.13]], X.floor, [0, 0, 0]);
  for (const z of [-0.35, -0.75]) k.bolts([-0.19, -0.826, z], [0.19, -0.826, z], 4, 0.006, X.steel, [0, 1, 0]);
  pedals(k, 0.105, -0.7, -0.93, X_KIT);

  // ---- stick, throttle, S-foils
  stick(k, [0, -0.825, -0.34], 0.43, X_KIT, () => grip(k, X_KIT));
  // left console: throttles for the four engines, trim, breakers, the comms set
  k.at(-0.375, -0.318, -0.31, -HALF - 0.02, 0, 0, () =>
    k.panel(0.19, 0.4, p => {
      p.face(PANEL).worn(9, 18, 6, 26).corners(0.6, 0.24);
      p.text('THROTTLE', 4.1, 21.6, 0.7).text('FULL', 7.6, 34.6, 0.5, INK, { align: 'left' }).text('IDLE', 7.6, 23.6, 0.5, INK, { align: 'left' });
      for (let i = 0; i <= 5; i++) p.line([[6.6, 23.6 + i * 2.2], [7.2, 23.6 + i * 2.2]], 0.08, { color: INK, high: 0, rough: 0.6 });
      p.seam([[10.4, 20.6], [10.4, 39]]).seam([[0.8, 20.4], [18.2, 20.4]]).seam([[0.8, 9.6], [18.2, 9.6]]);
      p.text('ENGINE', 14.4, 38.2, 0.55);
      for (let i = 0; i < 4; i++) p.dial(12.6 + (i % 2) * 3.6, 35 - Math.floor(i / 2) * 4.3, 1.35, { at: 0.55 + i * 0.04, label: '' + (i + 1) });
      keys(p, 11.2, 21.6, 1.3, 0.35, ['wwrg', 'w.wg', 'aw.w'], KEYS);
      p.text('COMMS', 3.6, 19.2, 0.6);
      p.vent(1.2, 11, 5.6, 7, 9);
      p.text('CHANNEL', 10.2, 19.2, 0.5).text('VOL', 15.2, 19.2, 0.5);
      p.round(10.2, 15.6, 2.3, { color: '#26282b', high: 0, rough: 0.6 });
      for (let i = 0; i < 9; i++) p.text('' + (i + 1), 10.2 + Math.cos(2.5 - i * 0.55) * 1.95, 15.6 + Math.sin(2.5 - i * 0.55) * 1.95, 0.4);
      cards(p, 9.2, 11, 7.4, 'FLIGHT PLAN');
      p.text('CIRCUIT BREAKERS', 9.5, 8.9, 0.5);
      breakers(p, 2.2, 7.1, 9, 1.85, ['L1', 'L2', 'E1', 'E2', 'SHD', 'NAV', 'COM', 'DRD', 'AIR']);
      breakers(p, 2.2, 4.4, 9, 1.85, ['L3', 'L4', 'E3', 'E4', 'TGT', 'IFF', 'LTS', 'S-F', 'EJC']);
      p.text('PULL TO CUT', 9.5, 1.9, 0.36);
    }, X.gun, { dots: 27 })
  );
  k.at(-0.368, -0.3145, -0.266, -HALF, 0, 0, () => k.at(0, 0, 0.004, () => k.knob(0.013, 0.014, X.dark, X.web)));
  k.at(-0.318, -0.3145, -0.266, -HALF, 0, 0, () => k.at(0, 0, 0.004, () => k.knob(0.009, 0.013, X.dark, X.web)));
  lever(k, [-0.43, -0.312, -0.4], 'throttle', X_KIT, {
    long: 0.095,
    wide: 0.055,
    deep: 0.15,
    knob: () => {
      k.at(0, 0.006, 0, 0, 0, HALF, () => k.cyl(0.0165, 0.0165, 0.082, X.rubber, 16, 0.004));
      k.both(e => k.at(e * 0.044, 0.006, 0, 0, 0, HALF, () => k.cyl(0.0185, 0.0185, 0.007, X.gun, 16)));
      k.at(0.02, 0.021, 0.006, -0.9, 0, 0, () => k.lamp(0.011, 0.009, 0.004, 0xb3201a, 'boost', { level: 2 }));
    }
  });
  // right console: S-foils, the astromech's link, air and life support, the torpedo safeties
  k.at(0.375, -0.318, -0.31, -HALF - 0.02, 0, 0, () =>
    k.panel(0.19, 0.4, p => {
      p.face(PANEL).worn(9, 24, 6, 26).corners(0.6, 0.24);
      p.text('S-FOILS', 14.2, 38.4, 0.7).text('OPEN', 11.4, 35.2, 0.5, INK, { align: 'right' }).text('SHUT', 11.4, 24.8, 0.5, INK, { align: 'right' });
      p.seam([[8.2, 20.6], [8.2, 39]]).seam([[0.8, 20.4], [18.2, 20.4]]).seam([[0.8, 9.6], [18.2, 9.6]]);
      p.text('ASTROMECH', 4.4, 38.2, 0.55);
      p.rect(0.9, 30.6, 6.8, 6.4, { color: '#0a0b0c', high: -0.7, rough: 0.35, r: 0.2 });
      p.marks(1.3, 35.4, 0.62, 9, '#7fd0ff', { seed: 4, lit: 0.8 }).marks(1.3, 34.2, 0.62, 7, '#7fd0ff', { seed: 9, lit: 0.6 }).marks(1.3, 33, 0.62, 10, '#7fd0ff', { seed: 2, lit: 0.6 }).marks(1.3, 31.6, 0.62, 5, '#ffb84a', { seed: 7, lit: 0.8 });
      keys(p, 1.2, 21.6, 1.25, 0.35, ['bwwb', 'w.wr', 'wgww', 'bw.w'], KEYS);
      p.text('LIFE SUPPORT', 5.4, 19.2, 0.55);
      p.dial(3.4, 14.8, 2.1, { at: 0.72, red: 2, label: 'AIR' }).dial(8.6, 14.8, 2.1, { at: 0.45, label: 'TEMP' });
      p.text('MASK', 14.8, 19.2, 0.55);
      p.round(14.8, 14.8, 2.2, { color: '#66686b', high: 0.4, rough: 0.35, metal: 0.8 }).round(14.8, 14.8, 1.5, { color: '#0a0a0b', high: -1.4, rough: 0.8 });
      p.text('TORPEDO SAFETIES', 9.5, 8.9, 0.5);
      p.hazard(1.2, 0.9, 16.6, 0.8);
      ['TUBE A', 'TUBE B', 'JETTISON'].forEach((t, i) => p.text(t, 3.6 + i * 5.7, 2.5, 0.42));
    }, X.gun, { dots: 27 })
  );
  for (let i = 0; i < 3; i++) k.at(0.28 + (3.6 + i * 5.7) / 100, -0.3135, -0.31 + 0.2 - 0.054, -HALF, 0, 0, () => guarded(k, i === 2));
  k.at(0.28 + 0.044, -0.313, -0.31 + 0.2 - 0.295, -HALF, 0, 0, () => k.at(0, 0, 0.003, () => k.lamp(0.052, 0.007, 0.004, 0x8fd8ff, 'droid', { level: 1.2, body: X.dark })));
  lever(k, [0.423, -0.312, -0.41], 'foils', X_KIT, {
    long: 0.1,
    wide: 0.045,
    deep: 0.14,
    knob: () => {
      k.at(0, 0.008, 0, () => k.box(0.05, 0.03, 0.02, X.trim, 0.005));
      k.at(0, 0.008, 0.0105, () => k.sign('S-F', 0.03, 0.014, 0xd8d2c0, 'panel', { size: 0.8, level: 0.3 }));
    }
  });
  k.at(0.337 + 0.03, -0.311, -0.45, -HALF, 0, 0, () => k.sign('OPEN', 0.026, 0.012, 0x66e07c, 'open', { size: 0.62 }));
  k.at(0.337 + 0.03, -0.311, -0.375, -HALF, 0, 0, () => k.sign('SHUT', 0.026, 0.012, 0xffb040, 'shut', { size: 0.62 }));
  // the mask's hose, plugged in to the console, hung ready on the wall
  k.tube([[0.428, -0.305, -0.258], [0.43, -0.25, -0.25], [0.455, -0.2, -0.16], [0.462, -0.18, 0.0], [0.45, -0.22, 0.16], [0.4, -0.26, 0.27]], 0.0135, X.rubber, { ribs: 115 });
  k.at(0.428, -0.303, -0.258, () => k.cyl(0.021, 0.018, 0.018, X.steel, 14));
  // aft consoles: a map case and a case of tools, strapped down
  k.at(-0.385, -0.27, 0.16, 0, 0, 0, () => {
    k.box(0.17, 0.075, 0.26, X.tub, 0.008);
    k.at(0, 0.0385, 0, -HALF, 0, 0, () => k.panel(0.15, 0.24, p => p.face('#3f4337').corners(0.5, 0.2).seam([[1, 12], [14, 12]]).text('CHARTS', 7.5, 18, 1.1, '#c9c3a6').text('SURVIVAL KIT', 7.5, 6.6, 1.05, '#c9c3a6').hazard(1.2, 1, 12.6, 0.7), X.gun, { dots: 16 }));
    k.both(e => k.at(e * 0.05, 0.02, -0.133, () => k.box(0.02, 0.034, 0.008, X.steel, 0.002)));
  });
  k.at(0.4, -0.285, 0.2, 0, 0, 0, () => {
    k.box(0.15, 0.045, 0.2, X.tub, 0.006);
    k.at(0, 0.024, 0, -HALF, 0, 0, () => k.panel(0.13, 0.18, p => p.face(PANEL).vent(1.5, 2, 10, 11, 10).text('CABIN AIR', 6.5, 15.4, 0.9).corners(0.5, 0.2), X.gun, { dots: 16 }));
  });
  // tallies the pilot has painted under the left sill
  k.at(-(sillX(-0.31) + 0.0055), -0.17, -0.31, 0, HALF - 0.145, 0, () => {
    const R = k.sheet.region(17, 4, p => {
      p.face('#3b3f44', { rough: 0.6 });
      for (let i = 0; i < 7; i++) {
        const x = 1.5 + i * 2.2;
        for (const e of [-1, 1]) p.poly([[x + e * 0.72, 3], [x + e * 0.6, 2], [x + e * 0.72, 1], [x + e * 0.84, 2]], { color: '#d8d2c2', high: 0, rough: 0.6, alpha: 0.85 });
        p.round(x, 2, 0.34, { color: '#d8d2c2', high: 0, rough: 0.6, alpha: 0.85 }).line([[x - 0.7, 2], [x + 0.7, 2]], 0.12, { color: '#d8d2c2', high: 0, rough: 0.6, alpha: 0.85 });
      }
    });
    k.box(0.176, 0.046, 0.004, X.tub, 0.0015);
    k.card(R, 0.17, 0.04, { z: 0.0028 });
  });

  // ---- behind: the seat, its rails, the bulkhead and the astromech's window
  seat(k, X_KIT, { y: -0.63, back: 0.38, wide: 0.44 });
  // the handles that fire the seat
  k.both(e => k.at(e * 0.115, -0.585, -0.125, 0, 0, 0, () => k.tube([[-0.028, 0, 0], [-0.03, 0.045, -0.012], [0, 0.062, -0.018], [0.03, 0.045, -0.012], [0.028, 0, 0]], 0.0065, HAZ)));
  wall(k, [[-0.56, -0.01, 0.485], [0.56, -0.01, 0.485], [0.56, -0.83, 0.485], [-0.56, -0.83, 0.485]], X.tub);
  wall(k, [[-0.5, -0.04, 0.5], [-0.34, 0.13, 0.5], [0.34, 0.13, 0.5], [0.5, -0.04, 0.5]], X.tub);
  k.beam([[-0.49, -0.03, 0.485], [-0.33, 0.115, 0.485], [0.33, 0.115, 0.485], [0.49, -0.03, 0.485]], 0.03, 0.03, X.frame, { to: [0, 0, 0], r: 0.006 });
  frame([sd(R[1], -1), R[1]], 0.05, 0.06);
  pane(k, [-0.34, 0.11, 0.49], [0.34, 0.11, 0.49], [0.29, 0.335, 0.47], [-0.29, 0.335, 0.47]);
  wall(k, [[-0.33, 0.115, 0.49], [-0.28, 0.345, 0.47], [-0.49, -0.03, 0.47], [-0.49, -0.03, 0.47]], X.tub);
  wall(k, [[0.33, 0.115, 0.49], [0.28, 0.345, 0.47], [0.49, -0.03, 0.47], [0.49, -0.03, 0.47]], X.tub);
  k.both(e => k.beam([[e * 0.335, 0.11, 0.488], [e * 0.285, 0.33, 0.468]], 0.03, 0.02, X.frame, { to: [0, 0.2, 0], r: 0.004 }));
  // on the bulkhead: a fire bottle and the pilot's air
  k.at(-0.37, -0.17, 0.44, () => {
    k.cyl(0.036, 0.036, 0.19, paint(0x55170f, 0.45), 18, 0.012);
    k.at(0, 0.108, 0, () => k.cyl(0.012, 0.014, 0.03, X.steel, 12));
    for (const y of [-0.05, 0.05]) k.at(0, y, 0, () => k.torus(0.0375, 0.0035, X.gun, { seg: 20, tube: 6 }));
  });
  k.at(0.37, -0.17, 0.44, () => {
    k.cyl(0.04, 0.04, 0.22, X.plate, 18, 0.014);
    for (const y of [-0.06, 0.06]) k.at(0, y, 0, () => k.torus(0.0415, 0.0035, X.gun, { seg: 20, tube: 6 }));
  });
  k.tube([[0.37, -0.05, 0.44], [0.36, -0.02, 0.42], [0.29, -0.06, 0.42], [0.25, -0.2, 0.42]], 0.007, X.rubber);

  // ---- outside: the nose, the S-foils with their engines and guns, and the droid
  k.outer(() => {
    // the nose: a long wedge, six sided, falling away to the sensor's cap six metres on; a stripe runs down it
    const ring = (z, w, t, b, k = 0.55) => [[-w * k, t, z], [w * k, t, z], [w, t - (t - b) * 0.45, z], [w * 0.7, b, z], [-w * 0.7, b, z], [-w, t - (t - b) * 0.45, z]];
    const rings = [ring(-1.12, 0.52, -0.165, -1.15, 0.72), ring(-3.4, 0.43, -0.345, -1.15, 0.6), ring(-3.46, 0.42, -0.353, -1.13, 0.6), ring(-5.3, 0.33, -0.505, -1.1), ring(-5.38, 0.34, -0.5, -1.12), ring(-6.9, 0.17, -0.74, -0.95), ring(-7.05, 0.1, -0.78, -0.9)];
    for (let i = 0; i < rings.length - 1; i++)
      for (let j = 0; j < 6; j++) {
        const q = (j + 1) % 6,
          mid = (rings[i][0][2] + rings[i + 1][0][2]) / 2;
        const pts = [rings[i][j], rings[i][q], rings[i + 1][q], rings[i + 1][j]];
        const c = pts.reduce((a, p) => [a[0] + p[0] / 4, a[1] + p[1] / 4, a[2] + p[2] / 4], [0, 0, 0]);
        wall(k, pts, i === 1 || i === 3 ? X.gun : i > 4 ? X.shell : X.hull, [c[0] * 9, (c[1] + 0.7) * 9 - 0.7, mid], { cell: 0.2 });
      }
    const top = (z0, y0, w0, z1, y1, w1) => wall(k, [[-w0, y0, z0], [w0, y0, z0], [w1, y1, z1], [-w1, y1, z1]], X.red, [0, 9, z1], { cell: 0.2 });
    top(-1.15, -0.1645, 0.09, -3.36, -0.339, 0.075);
    top(-3.5, -0.353, 0.073, -5.26, -0.4985, 0.055);
    k.both(e => k.at(e * 0.2, -0.29, -2.75, -0.079, 0, 0, () => k.box(0.07, 0.012, 0.34, X.shell, 0.004)));
    // the flanks the canopy sits in, falling outwards to the hull's widest line
    const over = [[0.4, -0.155, -1.12], [0.55, -0.095, -0.05], [0.54, -0.055, 0.5], [0.52, -0.05, 4.2]],
      wide = [[0.52, -0.608, -1.12], [0.82, -0.7, -0.05], [0.88, -0.72, 0.9], [0.86, -0.72, 4.2]];
    k.both(e => {
      for (let i = 0; i < 3; i++) wall(k, [over[i], over[i + 1], wide[i + 1], wide[i]].map(p => sd(p, e)), X.hull, [e * 9, 3, 0], { cell: 0.25 });
    });
    wall(k, [[-0.54, -0.055, 0.5], [0.54, -0.055, 0.5], [0.52, -0.05, 4.2], [-0.52, -0.05, 4.2]], X.hull, [0, 9, 1], { cell: 0.25 });
    for (const z of [1.5, 2.3, 3.1]) k.both(e => k.at(e * 0.27, -0.04, z, () => k.box(0.2, 0.05, 0.6, X.shell, 0.012)));
    // the droid in its socket
    k.at(0, 0.0, 0.86, () => {
      k.cyl(0.25, 0.25, 0.14, X.plate, 28);
      k.at(0, 0.07, 0, () => {
        k.lathe([[0.222, 0], [0.222, 0.05], [0.215, 0.08], [0.197, 0.13], [0.165, 0.18], [0.115, 0.22], [0.055, 0.242], [0, 0.248]], bare(0xc9ccd0, 0.3), { seg: 32, sharp: -1 });
        k.torus(0.223, 0.006, DROID, { seg: 32, tube: 6 });
        k.at(0, 0.045, 0, () => k.torus(0.223, 0.004, DROID, { seg: 32, tube: 6 }));
        // its eye, a panel each side, and the small lamps by them
        k.at(0, 0.125, -0.196, 0, Math.PI, 0, () => {
          k.box(0.1, 0.085, 0.05, DROID, 0.008);
          k.at(0, 0.004, 0.025, HALF, 0, 0, () => k.cyl(0.03, 0.026, 0.02, bare(0x26282b, 0.2), 18));
        });
        for (const a of [-0.75, 0.75, 1.6, -1.6]) k.at(Math.sin(a) * 0.206, 0.1, -Math.cos(a) * 0.206, 0.28, Math.PI - a, 0, () => k.box(0.07, 0.055, 0.012, DROID, 0.004));
        k.at(0.075, 0.16, -0.17, -0.6, Math.PI - 0.4, 0, () => k.cyl(0.012, 0.012, 0.02, bare(0x7a2018, 0.3), 12));
      });
    });
  });
  // Each pair of wings turns as one about the middle of the hull, as the S-foils open and shut: up on one side, down on
  // the other. They are made level, shut, and CockpitView turns them. All of it stands where it does on the craft: an
  // engine at the root of each, its intake just behind the pilot, and a gun along the tip, five metres out.
  for (const [name, pair] of [['foilA', 1], ['foilB', -1]])
    k.outer(() =>
      k.mover(name, [0, -0.8, 0], () =>
        k.both(e => {
          const up = pair * e;
          k.at(0, -0.8 + up * 0.09, 0, () => {
            // (a slab: its plan drawn flat, then laid down)
            const plan = [[e * 0.7, 4.1], [e * 5.1, 3.75], [e * 5.1, 1.75], [e * 0.7, 1.75]];
            const s = e > 0 ? plan.slice() : plan.slice().reverse();
            k.at(0, 0.07, 0, -HALF, 0, 0, () => k.prism(s.map(p => [p[0], -p[1]]), 0.14, X.hull, 0.02, { back: true }));
            k.at(e * 3, up * 0.0725, 2.75, () => k.box(0.32, 0.012, 1.7, X.red, 0.003));
            k.at(e * 3.9, up * 0.0725, 2.75, () => k.box(0.12, 0.01, 1.6, X.shell, 0.003));
            for (const x of [2.1, 4.5]) k.at(e * x, up * 0.0725, 2.6, () => k.box(0.5, 0.02, 0.5, X.shell, 0.005));
            // engine: the intake's lip and its dark throat, then the narrower can behind
            k.at(e * 1.3, up * 0.42, 1.08, HALF, 0, 0, () => {
              k.lathe([[0.31, 2.9], [0.33, 1.65], [0.42, 1.6], [0.47, 1.5], [0.48, 0.12], [0.46, 0.02], [0.41, 0], [0.38, 0.05], [0.37, 0.3], [0.12, 0.34], [0.09, 0.2], [0, 0.17]], X.hull, { seg: 28 });
              k.at(0, 0.42, 0, () => k.torus(0.482, 0.012, X.shell, { seg: 28, tube: 6 }));
              for (let i = 0; i < 9; i++) k.at(0, 0.27, 0, 0, (i * Math.PI) / 4.5, 0, () => k.at(0.24, 0, 0, () => k.box(0.24, 0.02, 0.035, X.gun, 0.003)));
            });
            // gun, bolted along the tip: breech, barrel, and the dish at its mouth
            k.at(e * 5.15, up * 0.06, 0, -HALF, 0, 0, () => {
              k.lathe([[0, -4], [0.1, -3.98], [0.15, -3.7], [0.15, -1.9], [0.1, -1.75], [0.085, -1.7], [0.062, 0.4], [0.05, 0.46], [0.045, 2.5], [0.1, 2.54], [0.1, 2.58], [0.035, 2.64], [0.03, 4.25], [0, 4.27]], X.shell, { seg: 14 });
              k.at(0, -1.2, 0, () => k.cyl(0.095, 0.095, 0.3, X.red, 14));
              for (const a of [0.785, 2.356, 3.927, 5.498]) k.at(0, 2.6, 0, 0, a, 0, () => k.at(0.1, 0.05, 0, 0, 0, -0.6, () => k.box(0.16, 0.012, 0.03, X.gun, 0.003)));
            });
          });
        })
      , true)
    );
}
const HAZ = paint(0xc79a1e, 0.5),
  DROID = paint(0x274a86, 0.45);

// A switch under a red cover, which has to be lifted: `up` when it has been.
function guarded(k, down = true) {
  k.box(0.018, 0.026, 0.004, X.dark, 0.0012);
  if (down) {
    k.at(0, 0.001, 0.008, () => k.box(0.014, 0.022, 0.013, X.trim, 0.003));
    k.at(0, 0.001, 0.0147, () => k.box(0.003, 0.018, 0.0016, X.dark, 0.0004));
  } else {
    k.toggle(X.steel, true);
    k.at(0, 0.013, 0.014, -0.25, 0, 0, () => k.box(0.014, 0.003, 0.024, X.trim, 0.001));
  }
}

// ---------------------------------------------------------------- the TIE Fighter

// TIE/ln: the inside of a ball, bare plate bolted to ribs, near black, lit by red slots and little else. All of the view is
// one round window on eight spokes. No shields, no seat to fire, no air but the suit's: hoses instead. It is steered with
// a yoke of two grips. It is as every other one is: numbers, no names, nothing of the pilot's own.
const T = {
  shell: paint(0x3b3f44, 0.52),
  frame: paint(0x565b61, 0.5),
  dark: paint(0x17181a, 0.55),
  tub: paint(0x303338, 0.56),
  steel: bare(0x8f9296, 0.32),
  gun: bare(0x46494d, 0.4),
  floor: plate(0x4a4d51),
  leather: soft(0x141415, 0.42),
  rubber: soft(0x0e0e0f, 0.7),
  web: soft(0x3a3b3d, 0.8),
  red: paint(0x7c1a14, 0.5),
  hull: paint(0x74797f, 0.6),
  cell: paint(0x15171b, 0.35)
};
const T_KIT = { plate: T.gun, bolt: T.steel, rubber: T.rubber, shaft: T.gun, grip: T.rubber, head: T.dark, trigger: T.red, tread: T.floor, frame: T.gun, leather: T.leather, web: T.web, dark: T.dark };
const T_PANEL = '#1e2023',
  T_INK = '#b9bcc0',
  T_KEYS = { r: '#ff3a22', w: '#d9dde2', g: '#3fd07a', b: '#4aa0ff' };
// Lit slots in broken rows, as on the fleet's consoles.
function slots(p, x, y, w, rows, seed, color = '#ff2f1c') {
  let q = seed;
  const r = () => ((q = (q * 16807) % 2147483647) & 0xffff) / 0xffff;
  for (let j = 0; j < rows; j++) {
    let a = x;
    while (a < x + w - 0.3) {
      const l = Math.min(x + w - a, [0.4, 0.8, 1.5, 2.3][(r() * 4) | 0]),
        on = r() > 0.35;
      p.rect(a, y + j * 0.72, l, 0.34, { color: on ? color : '#3a1512', high: -0.4, rough: 0.3, lit: on ? 0.9 : 0, r: 0.08 });
      a += l + 0.22;
    }
  }
}

function tieFighter(k) {
  // ---- the ball: rings of flat plate, sixteen round it, on ribs. In the roof over the pilot are the hatch's four slits.
  const N = 16,
    ring = [[-0.93, 0.725, 0.04], [-0.7, 0.86, 0.02], [-0.28, 0.98, 0], [0.2, 0.98, 0], [0.52, 0.82, 0], [0.7, 0.56, 0]];
  const at = (j, i) => {
    const [z, r, y] = ring[j],
      a = ((i + 0.5) / N) * Math.PI * 2;
    return [Math.cos(a) * r, y + Math.sin(a) * r, z];
  };
  const mixed = (a, b, t) => a.map((v, q) => v + (b[q] - v) * t);
  const window = (j, i) => j === 2 && [1, 2, 4, 5].includes(i);
  for (let j = 0; j < ring.length - 1; j++)
    for (let i = 0; i < N; i++) {
      const c = [at(j, i), at(j, (i + 1) % N), at(j + 1, (i + 1) % N), at(j + 1, i)];
      if (!window(j, i)) {
        wall(k, c, (i + j) % 3 ? T.shell : T.tub, [0, 0, (ring[j][0] + ring[j + 1][0]) / 2]);
        continue;
      }
      // a window: the plate cut to a smaller four-sided hole, with a lip round it
      const m = c.reduce((a, p) => a.map((v, q) => v + p[q] / 4), [0, 0, 0]),
        h = c.map(p => mixed(m, p, 0.76));
      for (let q = 0; q < 4; q++) wall(k, [c[q], c[(q + 1) % 4], h[(q + 1) % 4], h[q]], T.shell, [0, 0, 0]);
      k.beam(h, 0.02, 0.03, T.frame, { closed: true, to: [0, 0, 0], r: 0.004 });
      for (const p of h.map((p, q) => mixed(p, h[(q + 1) % 4], 0.5))) k.bolts(mixed(p, m, -0.12), p, 1, 0.006, T.steel, [-m[0], -m[1], -m[2]]);
      pane(k, ...h);
    }
  // ribs: round it, and along it
  for (const j of [1, 2, 3, 4]) hoop(k, 0, ring[j][2], ring[j][0], ring[j][1] - 0.008, N, 0.03, 0.028, T.frame, { turn: Math.PI / N, to: [0, 0, ring[j][0]] });
  for (let i = 0; i < N; i += 2) {
    const line = [];
    for (let j = 0; j < ring.length; j++) line.push(mixed(at(j, i), [0, 0, ring[j][0]], 0.012));
    k.beam(line, 0.026, 0.024, T.frame, { to: [0, 0, -0.05], r: 0.005 });
  }
  for (const j of [1, 2, 3])
    for (let i = 0; i < N; i++) {
      const a = mixed(at(j, i), at(j, (i + 1) % N), 0.5);
      k.bolts(mixed(a, [0, 0, ring[j][0]], 0.028), a, 1, 0.0055, T.steel, [-a[0], -a[1], 0]);
    }

  // ---- the window: a heavy round frame bolted all round, a thin wheel of spokes inside it
  const cy = 0.04,
    R = 0.68,
    Z = -0.93,
    r = R * 0.47;
  hoop(k, 0, cy, Z + 0.01, R + 0.03, 48, 0.05, 0.06, T.frame);
  hoop(k, 0, cy, Z + 0.043, R + 0.014, 48, 0.018, 0.016, T.gun);
  for (let i = 0; i < 24; i++) {
    const a = ((i + 0.5) / 24) * Math.PI * 2;
    k.at(Math.cos(a) * (R + 0.04), cy + Math.sin(a) * (R + 0.04), Z + 0.0355, () => k.bolt(0.0065, T.steel));
  }
  hoop(k, 0, cy, Z, r, 8, 0.016, 0.018, T.gun);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2,
      d = r => [Math.cos(a) * r, cy + Math.sin(a) * r, Z];
    k.beam([d(r + 0.002), d(R + 0.01)], 0.013, 0.018, T.gun, { to: [0, cy, 0], r: 0.0025 });
    k.at(...d(R - 0.014), 0, 0, a, () => k.box(0.036, 0.034, 0.026, T.frame, 0.005));
    k.at(Math.cos(a) * r, cy + Math.sin(a) * r, Z + 0.0095, () => k.bolt(0.005, T.steel));
  }
  const glass = [];
  for (let i = 0; i < 32; i++) glass.push([Math.cos((i / 32) * Math.PI * 2) * (R + 0.01), cy + Math.sin((i / 32) * Math.PI * 2) * (R + 0.01), Z - 0.01]);
  pane(k, ...glass);

  // ---- the console under it: one casting with its corners cut, the screens sunk in it
  const lip = -0.0715;
  k.at(0, 0, -0.52, () => {
    const o = [[-0.29, -0.3], [0.29, -0.3], [0.3, -0.14], [0.255, lip - 0.004], [-0.255, lip - 0.004], [-0.3, -0.14]];
    const hole = (x0, x1) => [[x0, -0.2225], [x1, -0.2225], [x1, -0.0965], [x0, -0.0965]];
    k.prism(o, 0.05, T.shell, 0.0035, { holes: [hole(-0.2415, -0.0915), hole(-0.0815, 0.0815), hole(0.0915, 0.2415)] });
    for (const [x, y] of [[-0.272, -0.15], [0.272, -0.15], [-0.247, -0.087], [0.247, -0.087], [-0.0865, -0.087], [0.0865, -0.087], [-0.272, -0.282], [0.272, -0.282]]) k.at(x, y, 0.0005, () => k.bolt(0.0042, T.steel));
  });
  screens(k, { ...T, shell: T.dark }, [[-0.1665, -0.1625, -0.536, 0.04, 0], [0, -0.1625, -0.538, 0, 1], [0.1665, -0.1625, -0.536, -0.04, 2]], { t: 0.004, deep: 0.012, bolts: false });
  wall(k, [[-0.255, lip - 0.005, -0.523], [0.255, lip - 0.005, -0.523], [0.52, -0.15, -0.93], [-0.52, -0.15, -0.93]], T.dark, [0, 1, 0]);
  k.both(e => wall(k, [[e * 0.255, lip - 0.005, -0.523], [e * 0.3, -0.14, -0.523], [e * 0.6, -0.3, -0.9], [e * 0.52, -0.15, -0.93]], T.dark, [e * 3, 1, 0]));
  // a rail along its brow, with the craft's number
  k.at(0, -0.252, -0.5185, () => {
    k.panel(0.5, 0.042, p => {
      p.face(T_PANEL).corners(0.4, 0.17);
      ['ION L', 'ION R', 'SOLAR', 'LASER', 'TRACK', 'COMMS'].forEach((n, i) => p.text(n, 6.6 + i * 6.05 + (i > 2 ? 6.6 : 0), 0.75, 0.42, T_INK));
      p.marks(23, 2.2, 0.8, 5, '#ff5a3c', { seed: 31, lit: 0.8 });
      p.text('TIE/LN', 24.9, 1.1, 0.7, T_INK);
      slots(p, 0.95, 1.1, 3, 4, 77);
      slots(p, 46, 1.1, 3, 4, 93);
    }, T.gun);
    for (let i = 0; i < 6; i++) k.at((6.6 + i * 6.05 + (i > 2 ? 6.6 : 0) - 25) / 100, 0.006, 0.004, () => k.toggle(T.steel, true));
  });

  // ---- a wing of controls each side, bent round to the pilot
  k.both(e =>
    k.at(e * 0.385, -0.205, -0.485, -0.3, -e * 0.62, 0, () => {
      const S = [[-0.095, -0.1], [0.095, -0.1], [0.095, 0.045], [0.045, 0.095], [-0.095, 0.095]].map(([x, y]) => [x * e, y]);
      k.prism(e > 0 ? S : S.reverse(), 0.04, T.shell, 0.005);
      for (const [x, y] of [[-0.085, 0.085], [0.04, 0.085], [0.085, 0.042], [0.085, -0.09], [-0.085, -0.09]]) k.at(x * e, y, 0.0005, () => k.bolt(0.0042, T.steel));
      k.at(-e * 0.022, 0.026, 0.003, () =>
        k.panel(0.118, 0.105, p => {
          p.face(T_PANEL).corners(0.35, 0.15);
          if (e < 0) {
            p.text('POWER', 2.9, 9.8, 0.42, T_INK).text('HULL', 6.95, 9.8, 0.38, T_INK).text('DRIVE', 9.4, 9.8, 0.38, T_INK);
            slots(p, 0.8, 5.2, 4.4, 5, 1234);
            gauge(p, 6.6, 5.2, 0.7, 3.8, '', T_INK);
            gauge(p, 8.9, 5.2, 0.7, 3.8, '', T_INK);
            p.seam([[0.5, 4.5], [11.3, 4.5]]);
            keys(p, 0.8, 0.7, 0.95, 0.24, ['w.', '.r', 'ww'], T_KEYS, { lit: 0.45 });
            p.text('ALARMS', 8.2, 0.55, 0.38, T_INK);
          } else {
            p.text('ORDNANCE', 5.9, 9.8, 0.42, T_INK);
            p.seam([[0.5, 5.4], [11.3, 5.4]]);
            keys(p, 1, 0.7, 0.95, 0.24, ['ww.w', '.w.r', 'w.ww'], T_KEYS, { lit: 0.45 });
            slots(p, 6.6, 1, 4.3, 5, 4321);
          }
        }, T.gun)
      );
      if (e < 0) {
        k.at(0.0325, 0.0445, 0.0072, () => k.bar(0.007, 0.038, 0xff4a2a, 'hullLeft', { n: 10 }));
        k.at(0.0555, 0.0445, 0.0072, () => k.bar(0.007, 0.038, 0xff4a2a, 'thrust', { n: 10 }));
        k.at(0.045, -0.002, 0.006, () => k.sign('LOW', 0.032, 0.012, 0xff3a22, 'hull', { size: 0.6 }));
        k.at(0.045, -0.018, 0.006, () => k.sign('FIRE', 0.032, 0.012, 0xff3a22, 'fire', { size: 0.6 }));
        k.at(0.012 - 0.0, -0.002, 0.006, () => k.sign('ION', 0.026, 0.012, 0x8fd0ff, 'ion', { size: 0.6 }));
        k.at(0.012, -0.018, 0.006, () => k.sign('PWR', 0.026, 0.012, 0xe8ecf0, 'power', { size: 0.6, level: 2.4 }));
      } else {
        for (let i = 0; i < 6; i++) k.at(-0.022 + (i % 3) * 0.034 - 0.034, 0.057 - Math.floor(i / 3) * 0.018, 0.0065, () => k.lamp(0.026, 0.009, 0.004, 0xff3a22, 'arm' + (i + 1), { level: 1.5, body: T.dark }));
        k.at(0.012, 0.0165, 0.006, () => k.sign('LOCK', 0.03, 0.0105, 0xff3a22, 'lock', { size: 0.55 }));
        k.at(-0.022, 0.0165, 0.006, () => k.sign('HEAT', 0.03, 0.0105, 0xffa030, 'heat', { size: 0.55 }));
        k.at(-0.056, 0.0165, 0.006, () => k.sign('MISSILE', 0.03, 0.0105, 0xff2a1c, 'warn', { size: 0.55 }));
      }
      // under it a pad of round studs and a crank for the vent
      k.at(-e * 0.03, -0.066, 0.002, () => {
        for (let i = 0; i < 4; i++) k.at((i - 1.5) * 0.022, 0, 0, () => k.lamp(0.011, 0.011, 0.006, i % 2 ? 0xe8ecf0 : 0xff3a22, i === 1 ? 'target' : i === 2 ? 'comms' : 'panel', { round: true, level: 1, body: T.gun }));
      });
      k.at(e * 0.062, -0.062, 0, () => k.knob(0.014, 0.016, T.dark, T.web));
      k.at(e * 0.074, 0.005, 0.001, () => k.at(0, 0, 0, 0, 0, HALF, () => k.grab(0.06, 0.022, 0.0055, T.steel, T.gun)));
    })
  );

  // ---- the sight: a round screen on a stalk, right of the window
  k.at(0.286, -0.03, -0.5, -0.06, -0.48, 0, () => {
    k.scopeScreen(0.098, true);
    k.at(0, 0, -0.026, HALF, 0, 0, () => k.lathe([[0, -0.034], [0.03, -0.034], [0.05, -0.012], [0.057, -0.006], [0.057, 0.036], [0.053, 0.04], [0.049, 0.04], [0.049, 0.026]], T.shell, { seg: 36, sharp: 0.8 }));
    for (let i = 0; i < 8; i++) k.at(Math.cos((i + 0.5) * (HALF / 2)) * 0.053, Math.sin((i + 0.5) * (HALF / 2)) * 0.053, 0.0142, () => k.bolt(0.0024, T.steel));
    k.at(0.0, 0.058, -0.01, () => k.box(0.05, 0.006, 0.044, T.dark, 0.002));
    k.at(0, -0.06, -0.015, 0, 0, 0, () => k.cyl(0.014, 0.012, 0.02, T.steel, 12));
  });
  k.tube([[0.292, -0.09, -0.515], [0.296, -0.13, -0.525], [0.3, -0.2, -0.54]], 0.01, T.steel);
  k.tube([[0.3, -0.05, -0.545], [0.325, -0.1, -0.57], [0.33, -0.2, -0.56]], 0.0045, T.rubber);

  // ---- pipes and cables, clamped to the ribs: power from the wings, coolant round the window
  k.both(e => {
    const round = (r, a0, a1, z, n = 9) => Array.from({ length: n }, (_, i) => [e * Math.cos(a0 + ((a1 - a0) * i) / (n - 1)) * r, 0.02 + Math.sin(a0 + ((a1 - a0) * i) / (n - 1)) * r, z]);
    k.tube(round(0.765, -0.45, 1.3, -0.83), 0.0125, T.gun, { steps: 24 });
    k.tube(round(0.795, -0.45, 1.3, -0.795), 0.009, T.red, { steps: 24 });
    k.tube(round(0.82, -0.4, 1.1, -0.75), 0.0135, T.rubber, { ribs: 95 });
    for (const a of [-0.2, 0.2, 0.6, 1.0]) k.at(e * Math.cos(a) * 0.79, 0.02 + Math.sin(a) * 0.79, -0.795, 0, 0, e > 0 ? a : Math.PI - a, () => k.at(0, 0, 0, 0, 0.7 * 1, 0, () => k.box(0.088, 0.02, 0.034, T.gun, 0.004)));
    // the junction they come from, with its red telltales
    k.at(e * 0.76, -0.3, -0.53, 0.25, -e * 1.0, 0, () => {
      k.box(0.15, 0.11, 0.07, T.tub, 0.007);
      k.at(0, 0, 0.0355, () =>
        k.panel(0.13, 0.09, p => {
          p.face(T_PANEL).corners(0.35, 0.15).text(e < 0 ? 'SOLAR FEED L' : 'SOLAR FEED R', 6.5, 8, 0.5, T_INK);
          slots(p, 1, 4.2, 6, 4, e < 0 ? 55 : 66);
          p.dial(10, 5.4, 1.5, { at: 0.66, ink: '#e0e2e4' });
          breakers(p, 1.6, 2.1, 6, 1.95, ['A', 'B', 'C', 'D', 'E', 'F'], T_INK);
        }, T.gun)
      );
    });
  });
  // a panel over the window: cabin lights, the hatch
  // where a wing's pylon meets the ball: a bolted flange, the bus bars that bring its power in, and the drum they feed
  k.both(e => {
    k.at(e * 0.95, 0.06, -0.04, 0, 0, e * HALF, () => {
      k.lathe([[0.335, -0.01], [0.335, 0.018], [0.323, 0.03], [0.255, 0.03], [0.243, 0.018], [0.243, -0.01]], T.frame, { seg: 36 });
      k.cyl(0.245, 0.245, 0.012, T.tub, 36);
      for (let i = 0; i < 16; i++) k.at(Math.cos((i + 0.5) * HALF / 4) * 0.289, 0.03, Math.sin((i + 0.5) * HALF / 4) * 0.289, -HALF, 0, 0, () => k.bolt(0.0085, T.steel));
      for (let i = 0; i < 4; i++) k.at(0, 0.008, 0, 0, i * HALF + HALF / 2, 0, () => k.at(0.17, 0, 0, () => k.box(0.12, 0.022, 0.03, T.frame, 0.005)));
    });
    k.at(e * 0.935, 0.06, -0.04, 0, -e * HALF, 0, () => {
      k.box(0.2, 0.2, 0.03, T.shell, 0.012);
      k.at(0, 0.0, 0.0155, () =>
        k.panel(0.17, 0.17, p => {
          p.face(T_PANEL).corners(0.6, 0.24).text(e < 0 ? 'PYLON L' : 'PYLON R', 8.5, 15, 0.9, T_INK).text('LIVE - DO NOT OPEN IN FLIGHT', 8.5, 1.4, 0.42, T_INK);
          p.dial(4.8, 11, 2.2, { at: 0.62, label: 'VOLTS', ink: '#e0e2e4' }).dial(12.2, 11, 2.2, { at: 0.48, label: 'TEMP', ink: '#e0e2e4' });
          slots(p, 1.6, 3, 13.8, 7, e < 0 ? 141 : 242);
        }, T.gun, { dots: 22 })
      );
    });
    // the bus bars forward, each in its clamps
    [[0.14, T.red], [0.06, T.gun], [-0.02, T.red]].forEach(([y, c]) =>
      k.beam([[e * 0.92, y, -0.36], [e * 0.893, y, -0.45], [e * 0.815, y - 0.01, -0.66], [e * 0.775, y - 0.015, -0.76]], 0.034, 0.012, c, { to: [0, y, -0.4], r: 0.003 })
    );
    for (const [x, z, a] of [[0.897, -0.42, 0.3], [0.822, -0.63, 0.38]]) k.at(e * x, 0.06, z, 0, -e * (HALF - a), 0, () => {
      k.box(0.035, 0.24, 0.036, T.gun, 0.005);
      for (const y of [-0.105, 0.105]) k.at(0, y, 0.018, () => k.bolt(0.005, T.steel));
    });
    // the bench behind the consoles, and the cells on it that carry the craft through a shadow
    wall(k, [[e * 0.53, -0.43, -0.42], [e * 0.86, -0.43, -0.42], [e * 0.91, -0.43, 0.32], [e * 0.53, -0.43, 0.32]], T.shell, [0, 9, 0]);
    wall(k, [[e * 0.53, -0.43, -0.42], [e * 0.53, -0.7, -0.42], [e * 0.53, -0.7, 0.32], [e * 0.53, -0.43, 0.32]], T.tub, [0, -0.5, 0]);
    wall(k, [[e * 0.53, -0.43, -0.42], [e * 0.86, -0.43, -0.42], [e * 0.7, -0.72, -0.42], [e * 0.53, -0.72, -0.42]], T.tub, [0, 0, -9]);
    for (const z of [-0.33, -0.19, 0.0, 0.14]) {
      k.at(e * 0.72, -0.37, z, 0, 0, HALF, () => {
        k.cyl(0.058, 0.058, 0.27, T.gun, 20, 0.012);
        for (const y of [-0.09, 0.09]) k.at(0, y, 0, () => k.torus(0.0595, 0.005, T.frame, { seg: 22, tube: 6 }));
      });
      k.at(e * 0.72, -0.309, z, -HALF, 0, 0, () => k.lamp(0.05, 0.007, 0.004, 0xff3a22, 'power', { level: 1.1, body: T.dark }));
      k.tube([[e * 0.86, -0.36, z], [e * 0.9, -0.3, z], [e * 0.935, -0.2, z * 0.7 - 0.02]], 0.009, T.rubber, { ribs: 90 });
    }
  });
  // the hatch overhead: two dogs that hold it, each with its lever, and the shaft that turns both
  k.beam([[-0.3, 0.862, -0.33], [0.3, 0.862, -0.33]], 0.05, 0.05, T.frame, { to: [0, 0, -0.33], r: 0.008 });
  k.tube([[-0.36, 0.83, -0.375], [0.36, 0.83, -0.375]], 0.011, T.steel, { straight: true });
  k.both(e => {
    k.at(e * 0.2, 0.822, -0.38, 0.35, 0, 0, () => {
      k.box(0.09, 0.06, 0.09, T.gun, 0.008);
      for (const x of [-0.03, 0.03]) k.at(x, -0.031, 0.025, HALF, 0, 0, () => k.bolt(0.005, T.steel));
      k.at(0, -0.03, -0.01, 0.5, 0, 0, () => {
        k.at(0, -0.035, 0, () => k.box(0.018, 0.08, 0.012, T.steel, 0.003));
        k.at(0, -0.08, 0, 0, 0, HALF, () => k.cyl(0.011, 0.011, 0.06, T.red, 14));
      });
    });
    k.tube([[e * 0.33, 0.6, -0.76], [e * 0.36, 0.72, -0.62], [e * 0.38, 0.8, -0.45], [e * 0.38, 0.86, -0.25], [e * 0.37, 0.87, 0.1]], 0.014, T.rubber, { ribs: 90 });
  });
  k.at(0, 0.7, -0.66, 0.95, 0, 0, () => {
    k.box(0.34, 0.1, 0.05, T.shell, 0.007);
    k.at(0, 0, 0.0255, () => {
      k.panel(0.32, 0.084, p => {
        p.face(T_PANEL).corners(0.4, 0.17);
        slots(p, 1, 4.4, 8, 4, 818);
        slots(p, 23, 4.4, 8, 4, 919);
        p.text('CABIN', 5, 1, 0.5, T_INK).text('HATCH SEAL', 16, 1, 0.5, T_INK).text('BEACON', 27, 1, 0.5, T_INK);
        p.hazard(11, 7.1, 10, 0.6, '#a81d14', '#141416');
      }, T.gun);
      for (const x of [-0.13, -0.11, -0.09, 0.09, 0.11, 0.13]) k.at(x, -0.018, 0.003, () => k.toggle(T.steel, x !== 0.11));
      k.at(0, 0.004, 0.003, () => k.grab(0.08, 0.026, 0.0055, T.red, T.gun));
    });
  });

  // ---- floor, pedals, yoke
  wall(k, [[-0.5, -0.7, -0.58], [0.5, -0.7, -0.58], [0.7, -0.7, -0.05], [-0.7, -0.7, -0.05]], T.floor, [0, 0, 0]);
  wall(k, [[-0.7, -0.7, -0.05], [0.7, -0.7, -0.05], [0.6, -0.7, 0.5], [-0.6, -0.7, 0.5]], T.floor, [0, 0, 0]);
  k.beam([[-0.5, -0.69, -0.575], [0.5, -0.69, -0.575]], 0.04, 0.03, T.frame, { to: [0, 0, -0.5] });
  wall(k, [[-0.29, -0.29, -0.55], [0.29, -0.29, -0.55], [0.24, -0.72, -0.66], [-0.24, -0.72, -0.66]], T.tub, [0, -0.4, 0]);
  for (const x of [-0.15, 0, 0.15]) k.beam([[x, -0.29, -0.545], [x * 0.85, -0.7, -0.65]], 0.03, 0.02, T.frame, { to: [0, -0.4, 0] });
  k.at(0, -0.4, -0.558, 0.25, 0, 0, () => k.at(0.075, 0, 0, () => k.panel(0.1, 0.1, p => p.face(T_PANEL).vent(1, 1, 8, 8, 9).corners(0.4, 0.15), T.gun)));
  pedals(k, 0.13, -0.56, -0.5, T_KIT);
  k.at(0, -0.7, -0.33, () => {
    k.at(0, 0.02, 0, () => k.box(0.16, 0.04, 0.16, T.gun, 0.008));
    k.lathe([[0.058, 0.04], [0.05, 0.052], [0.055, 0.062], [0.045, 0.074], [0.05, 0.084], [0.038, 0.098], [0.026, 0.104]], T.rubber, { seg: 22, sharp: 0.2 });
    k.mover('stick', [0, 0.04, 0], () => {
      k.tube([[0, 0.05, 0], [0, 0.2, -0.012], [0, 0.31, 0.005]], 0.019, T.gun, { seg: 14 });
      k.at(0, 0.325, 0.008, -0.35, 0, 0, () => {
        k.box(0.12, 0.05, 0.045, T.shell, 0.009);
        k.at(0, 0.0, 0.0235, () => k.panel(0.07, 0.03, p => (p.face(T_PANEL), slots(p, 0.6, 0.6, 5.8, 3, 303)), T.gun));
        k.both(e => {
          k.tube([[e * 0.055, 0, 0], [e * 0.1, 0.006, 0], [e * 0.13, 0.03, 0.004]], 0.0125, T.gun, { seg: 12 });
          k.at(e * 0.135, 0.055, 0.006, 0, 0, -e * 0.18, () => {
            k.lathe([[0.012, -0.055], [0.019, -0.05], [0.02, -0.03], [0.0178, -0.02], [0.0205, -0.008], [0.0178, 0.004], [0.0205, 0.016], [0.019, 0.034], [0.012, 0.04]], T.rubber, { seg: 14, sharp: 0.1 });
            k.at(0, 0.045, 0, () => k.cyl(0.0205, 0.018, 0.014, T.dark, 14));
            k.at(0, 0.053, 0.002, -HALF, 0, 0, () => k.lamp(0.013, 0.013, 0.006, 0xff2a18, 'panel', { round: true, level: 0.9 }));
            k.at(0, 0.02, -0.024, 0.3, 0, 0, () => k.box(0.01, 0.028, 0.012, T.red, 0.003));
          });
        });
      });
    });
  });
  // side consoles, low: throttle to the left, comms to the right
  k.both(e => {
    k.at(e * 0.45, -0.44, -0.08, 0, 0, 0, () => {
      k.box(0.19, 0.05, 0.42, T.shell, 0.008);
      k.at(0, -0.14, 0, () => k.box(0.15, 0.24, 0.36, T.tub, 0.006));
      k.at(0, 0.0255, 0, -HALF, 0, 0, () =>
        k.panel(0.17, 0.39, p => {
          p.face(T_PANEL).corners(0.5, 0.2).worn(8, 26, 6, 18);
          if (e < 0) {
            p.text('THRUST', 4.4, 22.4, 0.7, T_INK).seam([[8.4, 21.5], [8.4, 38]]).seam([[0.6, 21.2], [16.4, 21.2]]);
            for (let i = 0; i <= 5; i++) p.line([[6.9, 24.8 + i * 2.2], [7.5, 24.8 + i * 2.2]], 0.08, { color: T_INK, high: 0, rough: 0.6 });
            p.text('ION DRIVE', 12.6, 37, 0.55, T_INK).dial(10.8, 34, 1.5, { at: 0.6, label: 'L' }).dial(14.5, 34, 1.5, { at: 0.63, label: 'R' });
            slots(p, 9.2, 24, 6.8, 9, 505);
            breakers(p, 1.8, 18.9, 8, 1.9, ['L1', 'L2', 'D1', 'D2', 'TRK', 'COM', 'LTS', 'HTR'], T_INK);
            p.vent(1.6, 2, 13.8, 13, 14, '#2e3135');
          } else {
            p.text('COMMS', 8.5, 37, 0.6, T_INK);
            p.vent(1.4, 30, 6, 6, 7, '#2e3135');
            keys(p, 8.8, 30, 1.3, 0.35, ['w.wr', 'ww.w', '.www', 'w.w.'], T_KEYS, { lit: 0.45 });
            p.seam([[0.6, 28.6], [16.4, 28.6]]).text('SUIT AIR', 4.6, 27.4, 0.55, T_INK).text('SUIT POWER', 12.4, 27.4, 0.55, T_INK);
            p.dial(4.6, 19, 2, { at: 0.8, red: 2, label: 'AIR' }).dial(12.4, 19, 2, { at: 0.7, label: 'VOLTS' });
            cards(p, 2, 13, 13, 'ORDERS', '#8c1a14', T_INK);
            slots(p, 1.4, 2, 14.2, 13, 606);
          }
        }, T.gun, { dots: 26 })
      );
    });
  });
  lever(k, [-0.495, -0.411, -0.185], 'throttle', T_KIT, {
    long: 0.085,
    wide: 0.05,
    deep: 0.13,
    knob: () => {
      k.at(0, 0.004, 0, () => k.box(0.05, 0.026, 0.034, T.dark, 0.007));
      k.at(0, 0.0175, 0, -HALF, 0, 0, () => k.lamp(0.03, 0.007, 0.003, 0xff3a22, 'boost', { level: 2 }));
    }
  });
  // the suit's hoses, coupled in
  for (const [x, c] of [[0.412, T.rubber], [0.49, T.rubber]]) {
    k.at(x, -0.402, -0.045, () => k.cyl(0.02, 0.017, 0.028, T.steel, 14));
    k.tube([[x, -0.4, -0.045], [x + 0.005, -0.34, -0.03], [x + 0.03, -0.3, 0.06], [x + 0.02, -0.33, 0.2], [x - 0.08, -0.42, 0.3]], 0.0145, c, { ribs: 105 });
  }
  seat(k, T_KIT, { y: -0.53, back: 0.36, wide: 0.44, ribs: 4, head: 0.05 });
  // behind: a round hatch in a flat wall, and its wheel
  k.at(0, 0, 0.6, 0, Math.PI, 0, () => {
    k.at(0, 0, 0, () => wall(k, [[-0.76, -0.76, 0], [0.76, -0.76, 0], [0.76, 0.76, 0], [-0.76, 0.76, 0]], T.tub, [0, 0, 9]));
    hoop(k, 0, 0.05, 0.02, 0.34, 24, 0.05, 0.04, T.frame);
    k.at(0, 0.2, 0.03, HALF, 0, 0, () => k.torus(0.08, 0.009, T.steel, { seg: 24 }));
  });

  // ---- outside: the pylons and the two great panels, black cells in a frame of six spokes
  k.outer(() =>
    k.both(e => {
      k.at(e * 1.75, 0, 0, 0, 0, HALF, () => k.cyl(0.42, 0.42, 1.2, T.hull, 8, 0.02));
      k.at(e * 2.75, 0, 0, 0, 0, HALF, () => k.cyl(0.3, 0.3, 0.9, T.hull, 8, 0.02));
      const H = [[-2.42, 4.4], [-3.55, 0], [-2.42, -4.4], [2.42, -4.4], [3.55, 0], [2.42, 4.4]].map(([z, y]) => [e * 3.2, y, z]);
      for (let i = 0; i < 6; i++) {
        const a = H[i],
          b = H[(i + 1) % 6],
          m = [e * 3.2, 0, 0];
        // (each cell in strips, a hair apart, so they catch the light by turns)
        for (let q = 0; q < 6; q++) wall(k, [mixed(m, a, 0.14 + q * 0.143), mixed(m, b, 0.14 + q * 0.143), mixed(m, b, 0.14 + (q + 0.93) * 0.143), mixed(m, a, 0.14 + (q + 0.93) * 0.143)].map(p => [p[0] + e * 0.02 * (q % 2), p[1], p[2]]), T.cell, [0, 0, 0.1], { cell: 0.4 });
        wall(k, [m, a, b, b].map(p => [p[0] + e * 0.03, p[1], p[2]]), T.dark, [0, 0, 0.1], { cell: 1 });
        k.beam([a, b], 0.16, 0.1, T.hull, { to: [0, 0, 0] });
        k.beam([m, a], 0.14, 0.12, T.hull, { to: [0, 0.01, 0] });
      }
      k.at(e * 3.13, 0, 0, 0, 0, HALF, () => k.cyl(0.7, 0.7, 0.14, T.hull, 6, 0.02));
      // the chin guns
      k.at(e * 0.36, -0.97, -1.05, -HALF, 0, 0, () => k.lathe([[0, -0.2], [0.04, -0.2], [0.04, 0], [0.02, 0.02], [0.018, 0.2], [0, 0.2]], T.gun, { seg: 12 }));
    })
  );
}

// ---------------------------------------------------------------- the UNSC Broadsword

// F-41: a wide bubble with one thin hoop across it, two warning boxes hung on the hoop, and a deep oval tub. The screens
// stand free on the coaming, each a separate box in its own hood, cyan; the rest is small amber lamps. Blue-grey service
// paint, stencils, stick at the right hand and throttle at the left, a clear floor between.
const U = {
  shell: paint(0x4b535d, 0.5),
  frame: paint(0x59626d, 0.45),
  dark: paint(0x1a1d21, 0.6),
  tub: paint(0x333a42, 0.58),
  steel: bare(0x969ba1, 0.34),
  gun: bare(0x4c5157, 0.42),
  floor: plate(0x565c63),
  leather: soft(0x2c3136, 0.62),
  roll: soft(0x15171a, 0.75),
  rubber: soft(0x101113, 0.7),
  web: soft(0x59604c, 0.85),
  ochre: paint(0xa9742a, 0.5),
  hull: paint(0x707a8a, 0.55),
  white: paint(0xb9bfc6, 0.6)
};
const U_KIT = { plate: U.gun, bolt: U.steel, rubber: U.rubber, shaft: U.gun, grip: U.rubber, head: U.dark, trigger: U.ochre, tread: U.floor, frame: U.gun, leather: U.leather, web: U.web, dark: U.dark };
const U_PANEL = '#262b31',
  U_INK = '#c6ccd2',
  U_KEYS = { a: '#ffab3d', w: '#dfe6ec', b: '#4cc4ff', r: '#ff4d32', g: '#54d98a' };

function broadsword(k) {
  // ---- the bubble: an oval sill, the hoop, and the tail frame it closes on
  const hoopAt = a => [Math.cos(a) * 0.62, -0.115 + Math.sin(a) * 0.5, -0.63 + Math.sin(a) * 0.13],
    tailAt = a => [Math.cos(a) * 0.6, -0.03 + Math.sin(a) * 0.52, 0.42 - Math.sin(a) * 0.06],
    M = 16,
    arc = f => Array.from({ length: M + 1 }, (_, i) => f((i / M) * Math.PI));
  const H = arc(hoopAt),
    B = arc(tailAt);
  // the front of the sill, from the right foot of the hoop round to the left
  const F = arc(a => [Math.cos(a) * 0.62, -0.115 - Math.sin(a) * 0.03, -0.63 - Math.sin(a) * 0.36]);
  const side = e => [[e * 0.62, -0.115, -0.63], [e * 0.665, -0.09, -0.3], [e * 0.66, -0.06, 0.05], [e * 0.6, -0.03, 0.42]];
  k.beam(H, 0.022, 0.034, U.frame, { to: [0, -0.1, -0.5], r: 0.006 });
  k.beam(H, 0.009, 0.005, U.dark, { to: [0, -0.1, -0.5], r: 0.0015, off: 0.0185 });
  k.beam(B, 0.07, 0.05, U.shell, { to: [0, 0, 0.4], r: 0.01 });
  k.beam(B, 0.03, 0.014, U.rubber, { to: [0, 0, 0.4], r: 0.004, off: 0.03 });
  k.beam(F, 0.045, 0.04, U.shell, { to: [0, 0.6, -0.6], r: 0.008 });
  for (let i = 2; i < M - 1; i += 2) k.bolts(H[i].map((v, q) => v - [0, 0.0, -0.0155][q]), H[i], 1, 0.0042, U.steel, [0, 0, 1]);
  k.both(e => {
    k.beam(side(e), 0.055, 0.045, U.shell, { to: [0, 0.6, -0.1], r: 0.009 });
    k.beam(side(e), 0.018, 0.012, U.rubber, { to: [0, 0.6, -0.1], r: 0.003, off: 0.026 });
    k.at(e * 0.608, -0.105, -0.63, 0, 0, e * 0.15, () => {
      k.box(0.05, 0.085, 0.07, U.shell, 0.009);
      for (const z of [-0.02, 0.02]) k.at(-e * 0.0255, 0.015, z, 0, -e * HALF, 0, () => k.bolt(0.0055, U.steel));
    });
  });
  // glass: the screen ahead of the hoop, and the hood behind it
  for (let i = 0; i < M; i++) {
    const m = (a, b) => a.map((v, q) => (v + b[q]) / 2 + (q === 1 ? 0.03 : q === 2 ? -0.045 : 0)),
      c = m(F[i], H[i]),
      d = m(F[i + 1], H[i + 1]);
    pane(k, F[i], F[i + 1], d, c);
    pane(k, c, d, H[i + 1], H[i]);
    pane(k, H[i], H[i + 1], B[i + 1], B[i]);
  }
  // (between the sill's sides and the hood's lowest edge)
  k.both(e => {
    const p = side(e);
    pane(k, p[0], p[1], p[2], p[3]);
  });

  // ---- the two boxes on the hoop: warnings to the left, missiles to the right, each on a clamp
  k.both(e => {
    const a = e > 0 ? 0.8 : Math.PI - 0.8,
      p = hoopAt(a);
    k.at(p[0] - e * 0.045, p[1] - 0.052, p[2] + 0.03, 0.36, -e * 0.62, 0, () => {
      k.box(0.12, 0.05, 0.045, U.shell, 0.008);
      k.at(e * 0.036, 0.032, -0.012, 0, 0, e * 0.6, () => k.box(0.03, 0.05, 0.03, U.gun, 0.004));
      k.both(q => k.at(q * 0.0545, 0, 0.023, () => k.bolt(0.0032, U.steel)));
      k.at(0, 0, 0.0232, () => {
        k.box(0.098, 0.04, 0.004, U.dark, 0.0015);
        if (e < 0) {
          k.at(-0.025, 0.0095, 0.002, () => k.sign('MISSILE', 0.043, 0.014, 0xff3a20, 'warn', { size: 0.62 }));
          k.at(0.025, 0.0095, 0.002, () => k.sign('GUNS HOT', 0.043, 0.014, 0xffa030, 'heat', { size: 0.62 }));
          k.at(-0.025, -0.0095, 0.002, () => k.sign('HULL', 0.043, 0.014, 0xff3a20, 'hull', { size: 0.62 }));
          k.at(0.025, -0.0095, 0.002, () => k.sign('SHIELD', 0.043, 0.014, 0xffa030, 'shieldLow', { size: 0.62 }));
        } else {
          for (let i = 0; i < 6; i++) k.at(-0.036 + (i % 3) * 0.0215, 0.0095 - Math.floor(i / 3) * 0.019, 0.002, () => k.lamp(0.016, 0.012, 0.004, 0xffa030, 'arm' + (i + 1), { level: 1.4, body: U.gun }));
          k.at(0.034, 0, 0.002, () => k.sign('LOCK', 0.02, 0.028, 0xff3a20, 'lock', { size: 0.5 }));
        }
      });
    });
    // its cable, down the hoop
    k.tube([0.92, 0.7, 0.45, 0.2, 0.05].map(b => {
      const q = hoopAt(e > 0 ? b : Math.PI - b);
      return [q[0] * 0.975, q[1] - 0.004, q[2] + 0.018];
    }), 0.0042, U.rubber);
  });

  // ---- the coaming: a deck of black cloth, lower than the sill, the screens standing on it
  const deck = [[-0.6, -0.15, -0.62], [-0.3, -0.155, -0.93], [0.3, -0.155, -0.93], [0.6, -0.15, -0.62]];
  wall(k, [[-0.42, -0.235, -0.53], [0.42, -0.235, -0.53], deck[2], deck[1]], U.roll, [0, 1, 0]);
  k.both(e => wall(k, [[e * 0.42, -0.235, -0.53], [e * 0.62, -0.17, -0.42], [e * 0.6, -0.15, -0.62], [e * 0.3, -0.155, -0.93]], U.roll, [0, 1, 0]));
  k.beam([[-0.62, -0.18, -0.4], [-0.42, -0.24, -0.515], [0.42, -0.24, -0.515], [0.62, -0.18, -0.4]], 0.05, 0.03, U.roll, { to: [0, 2, 0], r: 0.01 });
  // (and the skin under the front of the sill, down to the deck)
  for (let i = 0; i < M; i++) wall(k, [F[i], F[i + 1], [F[i + 1][0], -0.36, F[i + 1][2]], [F[i][0], -0.36, F[i][2]]], U.tub, [0, -0.2, -0.4]);
  // each screen's box: a hood, a bezel with its row of keys, a stalk
  for (const [x, z, ry, bay, name] of [[-0.1745, -0.524, 0.2, 0, 'SENSORS'], [0, -0.545, 0, 1, 'TARGET'], [0.1745, -0.524, -0.2, 2, 'SHIP']])
    k.at(x, -0.159, z, -0.11, ry, 0, () => {
      const w = bay === 1 ? 0.1545 : 0.1438,
        h = 0.1178;
      k.screen(bay);
      k.at(0, -0.004, -0.031, () => k.box(w + 0.014, h + 0.02, 0.06, U.shell, 0.009, { no: '+z' }));
      for (const e of [-1, 1]) k.at(e * (w / 2 + 0.0035), 0, 0.003, () => k.box(0.0075, h + 0.012, 0.02, U.shell, 0.0025));
      k.at(0, h / 2 + 0.003, 0.012, () => k.box(w + 0.015, 0.006, 0.042, U.dark, 0.002));
      k.at(0, -h / 2 - 0.0065, 0.004, () => {
        k.panel(w + 0.008, 0.012, p => {
          p.face(U_PANEL);
          for (let i = 0; i < 6; i++) p.key(1.1 + i * 1.55, 0.32, 1.05, 0.55, i === 2 || i === 5 ? '#ffab3d' : '#30363d', { lit: i === 2 || i === 5 ? 0.6 : 0 });
          p.text(name, p.w - 2.4, 0.62, 0.42, U_INK);
        }, U.shell);
      });
      for (const e of [-1, 1]) k.at(e * (w / 2 + 0.0035), h / 2 - 0.006, 0.0132, () => k.bolt(0.0026, U.steel));
      k.at(0, -0.085, -0.045, () => k.cyl(0.018, 0.024, 0.05, U.gun, 14));
      k.tube([[0.03, -0.03, -0.06], [0.036, -0.07, -0.085], [0.02, -0.1, -0.07]], 0.005, U.rubber);
    });
  // under the coaming: the main switches
  wall(k, [[-0.42, -0.245, -0.508], [0.42, -0.245, -0.508], [0.38, -0.36, -0.55], [-0.38, -0.36, -0.55]], U.shell);
  k.at(0, -0.29, -0.521, -0.35, 0, 0, () => {
    k.panel(0.6, 0.065, p => {
      p.face(U_PANEL).corners(0.45, 0.2).worn(20, 3, 3).worn(44, 3, 3);
      ['BATT', 'APU', 'FUEL L', 'FUEL R', 'REACT', 'SHLD', 'AVION', 'DATA'].forEach((n, i) => p.text(n, 3 + i * 3.3, 1.2, 0.42, U_INK));
      p.seam([[28.4, 0.4], [28.4, 6.1]]).hazard(29.4, 5.2, 12.4, 0.6);
      p.text('MASTER ARM', 32.2, 1.2, 0.42, U_INK).text('JETTISON', 38.6, 1.2, 0.42, U_INK).seam([[42.8, 0.4], [42.8, 6.1]]);
      p.dial(46, 3.4, 1.9, { at: 0.7, label: 'PSI', lit: 0.5 }).dial(51, 3.4, 1.9, { at: 0.55, label: 'AMP', lit: 0.5 }).dial(56, 3.4, 1.9, { at: 0.35, label: 'TEMP', lit: 0.5 });
    }, U.gun);
    for (let i = 0; i < 8; i++) k.at((3 + i * 3.3 - 30) / 100, 0.004, 0.004, () => k.toggle(U.steel, i !== 1));
    k.at(0.022, 0.002, 0.004, () => guarded(k, false));
    k.at(0.086, 0.002, 0.004, () => guarded(k, true));
  });

  // ---- the sight: a square box on an arm from the right of the coaming
  k.at(0.292, -0.03, -0.5, -0.06, -0.48, 0, () => {
    k.scopeScreen(0.097);
    k.at(0, 0, -0.026, () => k.box(0.114, 0.114, 0.046, U.shell, 0.012, { no: '+z' }));
    for (const e of [-1, 1]) {
      k.at(e * 0.0528, 0, 0.002, () => k.box(0.0085, 0.114, 0.014, U.dark, 0.0025));
      k.at(0, e * 0.0528, 0.002, () => k.box(0.098, 0.0085, 0.014, U.dark, 0.0025));
      for (const q of [-0.03, 0, 0.03]) k.at(e * 0.0528, q, 0.01, () => k.box(0.005, 0.012, 0.003, U.gun, 0.001));
    }
    k.at(0, 0.0585, 0.008, () => k.box(0.116, 0.005, 0.034, U.ochre, 0.0015));
  });
  k.tube([[0.31, -0.05, -0.545], [0.33, -0.1, -0.575], [0.335, -0.18, -0.6]], 0.011, U.gun);
  k.at(0.335, -0.185, -0.6, () => k.cyl(0.026, 0.022, 0.02, U.steel, 16));
  // on the left, where the sight is on the right: the radio
  k.at(-0.33, -0.165, -0.475, -0.2, 0.55, 0, () => {
    k.box(0.12, 0.13, 0.06, U.shell, 0.009);
    k.at(0, 0, 0.0305, () => {
      k.panel(0.104, 0.112, p => {
        p.face(U_PANEL).corners(0.38, 0.17).text('COMMS', 3, 10.2, 0.5, U_INK);
        p.rect(0.9, 7, 8.6, 2.4, { color: '#041219', high: -0.6, rough: 0.25, r: 0.12 }).text('SQD CH 07', 5.2, 8.2, 0.85, '#6fdcff', { lit: 0.9, family: 'Consolas, monospace' });
        keys(p, 1.1, 1, 1.25, 0.32, ['wwa', 'www', 'www'], U_KEYS, { lit: 0.35 });
        p.text('SQD', 7.9, 5.7, 0.4, U_INK);
      }, U.gun);
      k.at(0.027, -0.016, 0.003, () => k.knob(0.0115, 0.013, U.dark, U.white));
      k.at(0.027, -0.043, 0.003, () => k.lamp(0.022, 0.008, 0.004, 0x54d98a, 'comms', { level: 1.6, body: U.dark }));
    });
  });

  // ---- the tub: padded sides, a step under the sill, consoles with a rounded lip
  k.both(e => {
    const S = side(e);
    const low = S.map(p => [p[0] * 0.965, -0.33, p[2]]);
    for (let i = 0; i < 3; i++) wall(k, [S[i], S[i + 1], low[i + 1], low[i]], U.tub, [0, -0.2, 0]);
    wall(k, [[e * 0.6, -0.13, -0.64], [e * 0.62, -0.13, -0.4], [e * 0.6, -0.34, -0.4], [e * 0.4, -0.34, -0.56]], U.tub);
    // the hull's frames, an arm rest on its tray between two of them, and the looms aft to the reactor
    for (const [z, x] of [[-0.23, 0.655], [0.0, 0.652], [0.24, 0.62]]) k.beam([[e * x, -0.1, z], [e * x * 0.965, -0.325, z]], 0.032, 0.022, U.frame, { to: [0, -0.2, z], r: 0.005 });
    for (const [z, l] of [[-0.115, 0.19], [0.12, 0.2]])
      k.at(e * 0.632, -0.175, z, 0, 0, e * 0.06, () => {
        k.box(0.016, 0.1, l, U.gun, 0.004);
        k.at(-e * 0.02, 0.003, 0, () => k.pad(0.032, 0.076, l - 0.022, U.leather, 0.3));
        for (const q of [-1, 1]) k.at(-e * 0.0085, -0.043, q * (l / 2 - 0.012), 0, -e * HALF, 0, () => k.bolt(0.0038, U.steel));
      });
    [[0.009, U.rubber, 0], [0.0065, U.ochre, 0.02], [0.0065, U.gun, 0.036]].forEach(([r, c, d]) =>
      k.tube([[e * 0.6, -0.262 - d, -0.36], [e * 0.612, -0.262 - d, -0.23], [e * 0.618, -0.264 - d, 0], [e * 0.612, -0.262 - d, 0.24], [e * 0.565, -0.25 - d, 0.45]], r, c, c === U.rubber ? { ribs: 90 } : {})
    );
    k.at(e * 0.6, -0.28, -0.365, 0, 0, 0, () => k.box(0.05, 0.075, 0.04, U.gun, 0.006));
    for (const z of [-0.12, 0.12]) k.at(e * 0.617, -0.28, z, 0, 0, e * 0.05, () => k.box(0.02, 0.066, 0.022, U.gun, 0.004));
    k.at(e * 0.616, -0.185, -0.32, 0, -e * (HALF - 0.12), 0, () =>
      k.panel(0.12, 0.1, p => {
        p.face('#39414a').corners(0.4, 0.2);
        if (e < 0) p.hazard(0.8, 7.6, 10.4, 1.3).text('EJECT', 6, 5.9, 1.3, '#e9b23c').text('CANOPY FIRST', 6, 4, 0.75, U_INK).poly([[6, 3], [4.8, 1], [7.2, 1]], { color: '#e9b23c', high: 0, rough: 0.5 });
        else p.text('UNSC', 6, 6.4, 2, '#aeb6bf').text('F-41  BROADSWORD', 6, 4.2, 0.75, U_INK).text('MISRIAH ARMORY', 6, 2.9, 0.6, U_INK).rect(2, 1.2, 8, 0.8, { color: '#a9742a', high: 0, rough: 0.6 });
      }, U.gun, { dots: 24 })
    );
    wall(k, [[e * 0.31, -0.345, -0.54], [e * 0.31, -0.335, 0.4], [e * 0.66, -0.325, 0.42], [e * 0.66, -0.335, -0.6]], U.shell, [0, 0.5, 0]);
    k.beam([[e * 0.308, -0.352, -0.55], [e * 0.308, -0.342, 0.42]], 0.035, 0.03, U.frame, { to: [0, 0, 0], r: 0.011 });
    wall(k, [[e * 0.306, -0.35, -0.55], [e * 0.306, -0.34, 0.42], [e * 0.3, -0.84, 0.42], [e * 0.3, -0.84, -0.55]], U.tub, [0, -0.6, 0]);
    for (const z of [-0.38, -0.08]) {
      k.at(e * 0.3015, -0.59, z, 0, -e * HALF, 0, () =>
        k.panel(0.24, 0.3, p => p.face('#2f353c').corners(0.8, 0.35).seam([[2, 15], [22, 15]], 0.12).text(z < -0.2 ? 'AVIONICS BAY' : 'STOWAGE', 12, 19, 1.3, '#9ba3ab').vent(4, 4, 16, 8, 7, '#434b54'), U.gun, { dots: 11 })
      );
    }
    k.tube([[e * 0.282, -0.8, 0.4], [e * 0.282, -0.8, -0.5], [e * 0.26, -0.79, -1.05]], 0.0125, U.gun);
    // the well
    wall(k, [[e * 0.31, -0.34, -0.54], [e * 0.25, -0.38, -1.12], [e * 0.25, -0.84, -1.12], [e * 0.305, -0.845, -0.54]], U.dark, [0, -0.6, -0.7]);
  });
  wall(k, [[-0.39, -0.345, -0.548], [0.39, -0.345, -0.548], [0.25, -0.38, -1.12], [-0.25, -0.38, -1.12]], U.dark, [0, -0.7, -0.7]);
  wall(k, [[-0.25, -0.38, -1.12], [0.25, -0.38, -1.12], [0.25, -0.84, -1.12], [-0.25, -0.84, -1.12]], U.dark, [0, -0.6, -0.7]);
  wall(k, [[-0.34, -0.83, 0.45], [0.34, -0.83, 0.45], [0.31, -0.825, -1.13], [-0.31, -0.825, -1.13]], U.floor, [0, 0, 0]);
  k.both(e => k.at(e * 0.125, -0.828, -0.45, () => k.box(0.1, 0.008, 0.3, U.roll, 0.003)));
  pedals(k, 0.125, -0.69, -0.88, U_KIT);
  // between the knees: a post with the reactor's readings and the gun's round counter
  k.at(0, -0.62, -0.62, -0.5, 0, 0, () => {
    k.box(0.13, 0.36, 0.08, U.shell, 0.01);
    // (its bars: the engines' power, the hull, the guns' heat)
    [['thrust', 0x4cc4ff], ['hullLeft', 0x54d98a], ['heatNow', 0xffab3d]].forEach(([n, c], i) => k.at((2.5 + i * 3 - 5.6) / 100, 0.02 + 0.017, 0.0447, () => k.bar(0.01, 0.07, c, n)));
    k.at(0, 0.02, 0.0405, () =>
      k.panel(0.112, 0.28, p => {
        p.face(U_PANEL).corners(0.45, 0.2).text('M1075  35MM', 5.6, 26.4, 0.75, U_INK);
        p.rect(1, 22.6, 9.2, 2.8, { color: '#170b02', high: -0.6, rough: 0.25, r: 0.12 }).text('FEED OK', 5.6, 24, 1.2, '#ffab3d', { lit: 0.9, family: 'Consolas, monospace' });
        p.seam([[0.6, 21.6], [10.6, 21.6]]).text('REACTOR', 5.6, 20.4, 0.75, U_INK);
        gauge(p, 2, 12.2, 1, 7, 'PWR', U_INK);
        gauge(p, 5, 12.2, 1, 7, 'HULL', U_INK);
        gauge(p, 8, 12.2, 1, 7, 'GUN', U_INK);
        p.seam([[0.6, 10.6], [10.6, 10.6]]);
        cards(p, 1.6, 7.4, 8, 'MISSION DATA', '#2c7fb0', U_INK);
        breakers(p, 1.7, 5, 5, 1.95, ['1', '2', '3', '4', '5'], U_INK);
        breakers(p, 1.7, 2.4, 5, 1.95, ['6', '7', '8', '9', '10'], U_INK);
      }, U.gun, { dots: 22 })
    );
  });

  // ---- left console: throttle, engines, flaps of the nozzles; right: the stick, countermeasures, life support
  k.at(-0.485, -0.332, -0.25, -HALF - 0.01, 0, 0, () =>
    k.panel(0.27, 0.42, p => {
      p.face(U_PANEL).corners(0.6, 0.26).worn(9, 24, 7, 26);
      p.text('THRUST', 6, 19.4, 0.8, U_INK).text('MAX', 10.6, 36.5, 0.55, U_INK, { align: 'left' }).text('IDLE', 10.6, 23.5, 0.55, U_INK, { align: 'left' });
      for (let i = 0; i <= 6; i++) p.line([[9.4, 23.5 + i * 2.17], [10.1, 23.5 + i * 2.17]], 0.08, { color: U_INK, high: 0, rough: 0.6 });
      p.seam([[14, 18.6], [14, 41]]).seam([[0.8, 18.4], [26.2, 18.4]]);
      p.text('ENGINES', 20.4, 40, 0.65, U_INK).dial(17.8, 36, 2, { at: 0.62, label: 'L', lit: 0.5 }).dial(23, 36, 2, { at: 0.6, label: 'R', lit: 0.5 });
      p.rect(15.4, 26, 10, 6.4, { color: '#041219', high: -0.6, rough: 0.25, r: 0.15 });
      for (let i = 0; i < 6; i++) p.line([[16.2, 27 + i * 0.9], [18 + ((i * 7) % 5) * 1.35, 27 + i * 0.9]], 0.3, { color: '#58ccff', high: -0.6, rough: 0.3, lit: 0.8 });
      p.text('NOZZLE', 20.4, 24.6, 0.55, U_INK);
      keys(p, 15.8, 20, 1.3, 0.4, ['wwbwb', 'bw.w.'], U_KEYS, { lit: 0.4 });
      p.text('SHIELD EMITTERS', 7, 17, 0.6, U_INK);
      for (let i = 0; i < 4; i++) gauge(p, 2.2 + i * 3, 8.6, 1, 6.6, ['FWD', 'AFT', 'L', 'R'][i], U_INK);
      p.text('LIGHTS', 20.4, 17, 0.6, U_INK);
      ['FORM', 'NAV', 'CABIN'].forEach((n, i) => p.text(n, 17 + i * 3.4, 12.2, 0.42, U_INK));
      p.seam([[0.8, 7.2], [26.2, 7.2]]);
      breakers(p, 2.4, 5.4, 12, 2.02, ['L1', 'L2', 'E1', 'E2', 'SHD', 'NAV', 'COM', 'APU', 'O2', 'GUN', 'MSL', 'HUD'], U_INK);
      breakers(p, 2.4, 2.8, 12, 2.02, ['L3', 'L4', 'E3', 'E4', 'TGT', 'IFF', 'LTS', 'HTR', 'FAN', 'CAM', 'JMR', 'EJC'], U_INK);
    }, U.gun, { dots: 22 })
  );
  for (let i = 0; i < 4; i++) k.at(-0.62 + (2.7 + i * 3) / 100, -0.3258, -0.25 + 0.21 - 0.119, -HALF - 0.01, 0, 0, () => k.bar(0.01, 0.066, 0x4cc4ff, 'shield'));
  for (let i = 0; i < 3; i++) k.at(-0.62 + (17 + i * 3.4) / 100, -0.3275, -0.25 + 0.21 - 0.146, -HALF, 0, 0, () => k.toggle(U.steel, i !== 1));
  lever(k, [-0.56, -0.326, -0.335], 'throttle', U_KIT, {
    long: 0.08,
    wide: 0.06,
    deep: 0.16,
    knob: () => {
      k.at(0.008, 0.012, 0, 0.1, 0, 0, () => k.box(0.062, 0.046, 0.07, U.dark, 0.014));
      k.at(0.028, 0.03, 0.024, -0.6, 0, 0, () => k.knob(0.008, 0.008, U.rubber));
      k.at(-0.006, 0.0355, 0.012, -HALF + 0.1, 0, 0, () => k.lamp(0.018, 0.009, 0.004, 0x4cc4ff, 'boost', { level: 1.8 }));
      k.at(0.0395, 0.014, -0.006, 0, HALF, 0, () => k.lamp(0.012, 0.012, 0.005, 0xffab3d, 'alt', { round: true, level: 1.2, body: U.gun }));
    }
  });
  k.at(0.485, -0.332, -0.25, -HALF - 0.01, 0, 0, () =>
    k.panel(0.27, 0.42, p => {
      p.face(U_PANEL).corners(0.6, 0.26).worn(20, 24, 6, 20);
      p.rect(1.2, 34, 9.4, 5.6, { color: '#041219', high: -0.6, rough: 0.25, r: 0.15 });
      p.text('NAV COMP', 5.9, 38.6, 0.7, '#6fdcff', { lit: 0.8 });
      p.line([[2, 35], [4, 36.6], [6.4, 35.8], [9.8, 37.4]], 0.14, { color: '#58ccff', high: -0.6, rough: 0.3, lit: 0.9 }).round(6.4, 35.8, 0.25, { color: '#ffab3d', high: -0.6, rough: 0.3, lit: 0.9 });
      keys(p, 1.4, 27, 1.4, 0.42, ['wwwbb', 'www.a', 'www.a'], U_KEYS, { lit: 0.35 });
      p.seam([[11.8, 18.6], [11.8, 41]]).seam([[0.8, 18.4], [26.2, 18.4]]);
      p.text('CHAFF', 3.4, 24.6, 0.5, U_INK).text('FLARE', 8.4, 24.6, 0.5, U_INK);
      p.text('LIFE SUPPORT', 6.6, 17, 0.6, U_INK).dial(4, 12.4, 2.2, { at: 0.8, red: 2, label: 'O2', lit: 0.5 }).dial(9.6, 12.4, 2.2, { at: 0.5, label: 'TEMP', lit: 0.5 });
      p.text('SUIT LINK', 20, 17, 0.6, U_INK).round(17, 12.6, 1.9, { color: '#6d7278', high: 0.4, rough: 0.35, metal: 0.8 }).round(17, 12.6, 1.3, { color: '#08090a', high: -1.2, rough: 0.8 });
      p.round(22.6, 12.6, 1.4, { color: '#6d7278', high: 0.4, rough: 0.35, metal: 0.8 }).round(22.6, 12.6, 0.9, { color: '#08090a', high: -1.2, rough: 0.8 });
      p.seam([[0.8, 8.6], [26.2, 8.6]]).vent(2, 1.6, 23, 6, 7, '#3a424a');
    }, U.gun, { dots: 22 })
  );
  for (const x of [3.4, 8.4]) k.at(0.35 + x / 100, -0.3275, -0.25 + 0.21 - 0.222, -HALF, 0, 0, () => guarded(k, x > 5));
  k.at(0.52, -0.33, -0.36, () => {
    k.at(0, 0.008, 0, () => k.box(0.1, 0.016, 0.12, U.gun, 0.004));
    k.lathe([[0.04, 0.016], [0.034, 0.026], [0.037, 0.034], [0.028, 0.044], [0.03, 0.052], [0.018, 0.06]], U.rubber, { seg: 20, sharp: 0.2 });
    k.mover('stick', [0, 0.016, 0], () => {
      k.at(0, 0.05, 0, () => k.cyl(0.011, 0.011, 0.06, U.gun, 12));
      k.at(0, 0.145, 0, -0.18, 0, 0, () => grip(k, U_KIT));
    });
  });
  k.at(0.505, -0.33, -0.16, 0, 0, 0, () => k.pad(0.12, 0.05, 0.14, U.leather, 0.45));
  k.tube([[0.52, -0.325, -0.126], [0.55, -0.29, -0.08], [0.58, -0.24, 0.02], [0.56, -0.25, 0.18], [0.46, -0.32, 0.3]], 0.0135, U.rubber, { ribs: 110 });

  // ---- the seat, its handles, and the wall behind
  seat(k, U_KIT, { y: -0.63, back: 0.37, wide: 0.46, ribs: 4, head: 0.03 });
  k.both(e => k.at(e * 0.2, -0.57, -0.02, () => k.tube([[0, 0, 0.05], [0, 0.045, 0.045], [0, 0.05, -0.01], [0, 0.01, -0.03]], 0.0085, HAZ)));
  const back = B.map(p => [p[0], p[1], 0.44]);
  for (let i = 0; i < M; i++) {
    wall(k, [[0, -0.05, 0.47], back[i], back[i + 1], back[i + 1]], U.tub, [0, 0, 0]);
    wall(k, [B[i], B[i + 1], back[i + 1], back[i]].map((p, q) => (q > 1 ? [p[0] * 0.98, p[1] * 0.98, p[2] + 0.005] : p)), U.tub, [0, 0, 0]);
  }
  wall(k, [[-0.64, -0.03, 0.44], [0.64, -0.03, 0.44], [0.64, -0.84, 0.44], [-0.64, -0.84, 0.44]], U.tub, [0, 0, 0]);
  k.both(e => {
    k.beam([[e * 0.3, -0.8, 0.42], [e * 0.3, 0.38, 0.42]], 0.05, 0.03, U.frame, { to: [0, 0, 0], r: 0.008 });
    k.at(e * 0.43, 0.02, 0.425, 0, Math.PI, 0, () => k.panel(0.18, 0.2, p => p.face('#39414a').corners(0.7, 0.3).text(e < 0 ? 'FIRE' : 'O2', 9, 15, 2, e < 0 ? '#d8452c' : '#6fb7dd').vent(3, 3, 12, 8, 7, '#434b54'), U.gun, { dots: 10 }));
    k.at(e * 0.47, -0.24, 0.39, () => {
      k.cyl(0.042, 0.042, 0.24, e < 0 ? paint(0x55170f, 0.45) : U.white, 20, 0.014);
      for (const y of [-0.07, 0.07]) k.at(0, y, 0, () => k.torus(0.0435, 0.0035, U.gun, { seg: 20, tube: 6 }));
    });
  });

  // ---- outside: a nose that falls away steeply, a back that climbs from the canopy's own rear frame, wide shoulders and
  // the wings far out behind them. Its guns and missiles hang below the sill, out of the pilot's sight.
  k.outer(() => {
    const arch = (z, w, t, b) => Array.from({ length: 21 }, (_, i) => {
      const a = (i / 20) * Math.PI;
      return [Math.cos(a) * w, b + Math.sin(a) ** 0.8 * (t - b), z];
    });
    loft(k, [arch(-0.95, 0.72, -0.19, -1.3), arch(-1.5, 0.78, -0.42, -1.4), arch(-2.6, 0.78, -0.95, -1.7), arch(-3.8, 0.55, -1.55, -2), arch(-4, 0.2, -1.8, -2)], U.hull, { closed: false });
    loft(k, [arch(0.45, 0.74, 0.55, -0.12), arch(1.1, 0.95, 0.74, -0.2), arch(2, 1.25, 1.0, -0.35), arch(3.4, 1.6, 1.45, -0.45), arch(6, 1.6, 1.5, -0.5)], U.hull, { closed: false });
    k.at(0, 0.86, 1.55, -0.26, 0, 0, () => k.box(0.5, 0.05, 0.5, U.shell, 0.015));
    k.both(e => {
      const w = (x, y, z) => [e * x, y, z];
      const over = [
        [w(0.62, -0.15, -1), w(0.95, -0.6, -1), w(1.1, -1.4, -1)],
        [w(0.7, -0.14, -0.62), w(1.15, -0.55, -0.6), w(1.45, -1.3, -0.6)],
        [w(0.72, -0.11, -0.1), w(1.3, -0.52, 0), w(1.8, -1.2, 0)],
        [w(0.74, -0.06, 0.45), w(1.5, -0.5, 0.6), w(2.1, -1.1, 0.8)],
        [w(1.22, -0.3, 2), w(2.2, -0.72, 2.1), w(3.4, -1.15, 2.4)],
        [w(1.6, -0.45, 3.4), w(3, -0.85, 3.5), w(4.5, -1.25, 3.9)],
        [w(1.6, -0.5, 6), w(3, -0.9, 6), w(4.6, -1.3, 7)]
      ];
      for (let i = 0; i < over.length - 1; i++) for (let j = 0; j < 2; j++) wall(k, [over[i][j], over[i + 1][j], over[i + 1][j + 1], over[i][j + 1]], U.hull, [e * 6, 9, over[i][0][2]], { cell: 0.25 });
      // the wing: out, then its tip swept forward
      const top = [w(4.4, -1.05, 3.9), w(7.5, -1.12, 4.2), w(9.6, -1.2, 3.4), w(9.6, -1.2, 5.1), w(6.2, -1.1, 7.9), w(4.4, -1.05, 7.9)];
      for (const [i, j, l, m] of [[0, 1, 4, 5], [1, 2, 3, 4]]) wall(k, [top[i], top[j], top[l], top[m]], U.hull, [e * 6, 9, 5], { cell: 0.4 });
      for (const [i, j] of [[0, 1], [1, 2], [2, 3]]) wall(k, [top[i], top[j], [top[j][0], top[j][1] - 0.22, top[j][2]], [top[i][0], top[i][1] - 0.22, top[i][2]]], U.shell, [e * (i === 2 ? 20 : 7), -1, -9], { cell: 0.4 });
      wall(k, [w(6.3, -1.092, 4.5), w(6.7, -1.1, 4.5), w(6.7, -1.09, 7.2), w(6.3, -1.085, 7.2)].map(p => [p[0], p[1] + 0.02, p[2]]), U.ochre, [e * 6, 9, 5], { cell: 0.4 });
      // on the shoulder: a vent for the reactor, and the lamp that marks the side
      k.at(e * 1.75, -0.58, 1.2, -0.05, 0, -e * 0.42, () => {
        k.box(0.42, 0.04, 0.7, U.shell, 0.012);
        for (let i = 0; i < 7; i++) k.at(0, 0.024, -0.26 + i * 0.086, 0.5, 0, 0, () => k.box(0.34, 0.008, 0.06, U.dark, 0.002));
      });
    });
  });
}

// ---------------------------------------------------------------- the table

// `bare`: the metal its paint wears down to, `worn`: how far it has (0: in service, 0.05: old, below 0: well kept). `glow`: the light its screens cast (where from, how fast it fades, its color),
// twice. `mfd`: its screens' own colors (CockpitView.drawMfdScreens). `turn`: how far its stick and levers go.
export const CABINS = {
  rebel_xwing: {
    seed: 65,
    mid: [0, 0.05, -0.12],
    far: 0.62,
    bare: [0.42, 0.42, 0.41],
    worn: 0.02,
    glow: [
      [[0, -0.16, -0.46, 60], [0.12, 0.095, 0.04]],
      [[0, -0.27, -0.3, 30], [0.03, 0.028, 0.022]]
    ],
    foils: 0.33,
    build: xwing
  },
  tie_standard: {
    seed: 77,
    mid: [0, 0, -0.05],
    far: 0.75,
    bare: [0.34, 0.35, 0.37],
    worn: -0.05,
    glow: [
      [[0, -0.16, -0.46, 60], [0.075, 0.08, 0.09]],
      [[0, 0.3, -0.45, 7], [0.075, 0.012, 0.008]]
    ],
    mfd: { frame: '#5b6067', bright: '#d3d8de', head: ['rgba(120, 26, 18, 0.9)', 'rgba(40, 10, 9, 0.95)'], line: 'rgba(170, 182, 196, 0.42)', grid: 'rgba(140, 150, 165, 0.3)', scan: 'rgba(170, 185, 205, 0.03)', well: 'rgba(6, 7, 9, 0.97)' },
    build: tieFighter
  },
  halo_broadsword: {
    seed: 41,
    mid: [0, 0, -0.12],
    far: 0.72,
    bare: [0.44, 0.46, 0.48],
    worn: -0.01,
    glow: [
      [[0, -0.16, -0.46, 55], [0.03, 0.105, 0.14]],
      [[0, 0.16, -0.5, 14], [0.05, 0.026, 0.008]]
    ],
    mfd: { frame: '#2f7f9e', bright: '#8fe6ff', head: ['rgba(16, 74, 98, 0.92)', 'rgba(6, 28, 40, 0.95)'], line: 'rgba(96, 200, 236, 0.45)', grid: 'rgba(76, 164, 200, 0.34)', scan: 'rgba(96, 200, 236, 0.035)', well: 'rgba(4, 12, 17, 0.97)' },
    build: broadsword
  }
};
