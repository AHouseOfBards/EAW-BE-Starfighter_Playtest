// The parts the cabins are put together from (sfcabinsrebel.js and the files beside it), on top of the kit's shapes: seats,
// sticks and levers, panels laid out from what is on them, the tub, cables, frames. How to use them: starfighter-mods.md,
// section 12.

import { ACROSS, TOLD, bare, paint, plate, signFits, soft, textWide } from './sfcockpitkit.js';

export const HALF = Math.PI / 2;
const SCREW = bare(0x6a6f75, 0.32);

// ---------------------------------------------------------------- parts that more than one craft has

// A flat wall a b c d, its corners in order round it, facing `to`.
export function wall(k, pts, s, to = [0, -0.15, 0], o = {}) {
  const [a, b, c] = pts,
    n = [0, 1, 2].map(i => {
      const j = (i + 1) % 3,
        l = (i + 2) % 3;
      return (b[j] - a[j]) * (c[l] - a[l]) - (b[l] - a[l]) * (c[j] - a[j]);
    });
  const f = n[0] * (to[0] - a[0]) + n[1] * (to[1] - a[1]) + n[2] * (to[2] - a[2]);
  const q = f < 0 ? [pts[0], pts[3], pts[2], pts[1]] : pts;
  k.plate(...q, s, o);
}
// A pane the same way, seen from inside.
export const lerp = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export function pane(k, ...pts) {
  k.pane(...pts);
}

// A stick: its boot on the floor, and a grip with a trigger, a hat and a button (`make` draws the grip, at the top of the
// shaft). It turns about its foot as the pilot steers.
export function stick(k, at, tall, s, make, lean = -0.12) {
  k.at(...at, () => {
    k.at(0, 0.006, 0, () => k.box(0.15, 0.014, 0.15, s.plate, 0.003));
    for (const x of [-0.062, 0.062]) for (const z of [-0.062, 0.062]) k.at(x, 0.013, z, -HALF, 0, 0, () => k.bolt(0.005, s.bolt));
    // a boot of folded rubber, that leans as the stick does; its skirt reaches down into the plate, so that no edge lifts
    const folds = [[0.047, -0.02]];
    for (let i = 0; i <= 8; i++) folds.push([0.052 - i * 0.0042 + (i % 2 ? 0.006 : -0.003), i * 0.011]);
    folds.push([0.013, 0.092]);
    k.mover('stick', [0, 0.012, 0], () =>
      k.at(0, 0, 0, lean, 0, 0, () => {
        k.lathe(folds, s.rubber, { seg: 20, sharp: 0.2 });
        k.at(0, tall / 2 + 0.03, 0, () => k.cyl(0.0115, 0.0105, tall - 0.06, s.shaft, 14));
        k.at(0, 0.115, 0, () => k.torus(0.0125, 0.003, s.bolt, { seg: 14, tube: 6 }));
        k.at(0, tall, 0, () => make(k));
      })
    );
  });
}
// A pistol grip: finger ridges, a head with a hat switch and two buttons, a trigger under it.
export function grip(k, s) {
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
export function pedals(k, x, y, z, s) {
  k.both(e =>
    k.mover(e > 0 ? 'pedalR' : 'pedalL', [e * x, y - 0.08, z], () =>
      k.at(e * x, y, z, -0.5, 0, 0, () => {
        k.box(0.105, 0.15, 0.014, s.tread, 0.004);
        k.at(0, -0.078, 0.014, () => k.box(0.105, 0.012, 0.04, s.shaft, 0.004));
        k.both(q => k.at(q * 0.056, 0, 0.006, () => k.box(0.007, 0.15, 0.026, s.shaft, 0.002)));
        k.at(0, 0, -0.03, HALF, 0, 0, () => k.cyl(0.011, 0.011, 0.05, s.shaft, 10));
        // (its foot, down on the rail)
        k.at(0, -0.082, -0.004, 0.5, 0, 0, () => k.box(0.026, 0.07, 0.022, s.shaft, 0.003));
      })
    )
  );
  // (the rails stand on the floor)
  k.both(e => k.at(e * x, y - 0.112, z + 0.02, () => k.box(0.03, 0.044, 0.3, s.plate, 0.003)));
}
// A lever in a slotted gate: `mover` names what moves it; `swing`, how much of the full way it goes (where a panel
// stands close), and `back`, how far behind the middle of its slot it stands.
export function lever(k, at, mover, s, { long = 0.1, knob = null, wide = 0.05, deep = 0.15, legend = null, swing = 1, back = 0 } = {}) {
  k.at(...at, () => {
    k.at(0, 0.004, 0, () => k.box(wide, 0.01, deep, s.plate, 0.003));
    k.at(0, 0.0095, 0, () => k.box(0.012, 0.002, deep - 0.025, s.dark, 0.0004));
    if (legend) legend(k);
    k.mover(mover, [0, -0.03, back], () => {
      k.at(0, long / 2, back, () => k.box(0.009, long, 0.016, s.shaft, 0.003));
      k.at(0, long, back, () => (knob ? knob(k) : k.ball(0.019, s.grip)));
    }, false, swing);
  });
}
// A seat with a bolstered back, a ribbed head rest and its harness hanging ready.
export function seat(k, s, { y = -0.6, back = 0.36, wide = 0.42, head = 0.02, ribs = 5, belt = true, fit = null, foot = null } = {}) {
  // (what it stands on, where no tub is round it: a pillar on a plate)
  if (foot !== null) {
    k.at(0, (y - 0.07 + foot) / 2, back - 0.22, () => k.box(wide * 0.55, y - 0.07 - foot, 0.3, s.frame, 0.012));
    k.at(0, foot + 0.012, back - 0.22, () => k.box(wide * 0.8, 0.024, 0.42, s.frame, 0.006));
  }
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
export function screens(k, s, bays, { t = 0.0055, deep = 0.026, out = 0.004, bolts = true, m = s.shell } = {}) {
  for (const [x, y, z, ry, bay] of bays)
    k.at(x, y, z, -0.11, ry, 0, () => {
      k.screen(bay);
      const w = bay === 1 ? 0.1545 : 0.1438,
        h = 0.1178;
      for (const e of [-1, 1]) {
        k.at(e * (w / 2 + t / 2 - 0.001), 0, out, () => k.box(t, h + t * 2, deep, m, 0.0022));
        k.at(0, e * (h / 2 + t / 2 - 0.001), out, () => k.box(w, t, deep, m, 0.0022));
        if (bolts) for (const q of [-1, 1]) k.at(e * (w / 2 + 0.0018), q * (h / 2 + 0.0018), out + deep / 2, () => k.bolt(0.0026, s.steel));
      }
    });
}
// A closed ring of beam about a line along z.
export function hoop(k, x, y, z, r, n, w, h, s, { turn = 0, to = null } = {}) {
  const p = [];
  for (let i = 0; i < n; i++) p.push([x + Math.cos((i / n) * Math.PI * 2 + turn) * r, y + Math.sin((i / n) * Math.PI * 2 + turn) * r, z]);
  k.beam(p, w, h, s, { closed: true, to: to || [x, y, z], r: Math.min(w, h) * 0.22 });
  return p;
}

// A smooth skin over `rings` of points (each the same number, in order round it), facing out, or in with `inside`.
export function loft(k, rings, s, { closed = true, inside = false, skip = null, edge = 0, face = false } = {}) {
  // (`face`: it is seen from in front, along z: its picture is laid on from there, so that it does not pinch in the middle)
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
  // (one picture lies over all of it: a piece cut anew for each face shows as patches. Round a large ring it goes a whole number
  // of times, and so meets itself)
  const far = (a, b) => Math.hypot(...sub(a, b)) * ACROSS,
    o = [k.rnd(), k.rnd()],
    m = closed ? n : n - 1,
    about = rings.reduce((a, r) => { for (let i = 0; i < m; i++) a += far(r[i], r[(i + 1) % n]) / rings.length; return a; }, 0),
    turn = (closed && about > 0.7 ? Math.round(about) : about) / m,
    V = [o[1]];
  for (let j = 1; j < rings.length; j++) V.push(V[j - 1] + rings[j].reduce((a, p, i) => a + far(p, rings[j - 1][i]) / n, 0));
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      if (skip?.(j, i)) continue;
      const q = (i + 1) % n,
        P = [rings[j][i], rings[j][q], rings[j + 1][q], rings[j + 1][i]],
        M = [nor[j][i], nor[j][q], nor[j + 1][q], nor[j + 1][i]],
        uv = face ? P.map(p => [o[0] + p[0] * ACROSS, o[1] + p[1] * ACROSS]) : [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [o[0] + a * turn, V[b]]),
        dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      if (dot(cross(sub(P[2], P[0]), sub(P[3], P[1])), M[0]) < 0) P.reverse(), M.reverse(), uv.reverse();
      // (one with a corner pushed in is cut the other way, or half of it would face backwards)
      if (dot(cross(sub(P[1], P[0]), sub(P[2], P[0])), cross(sub(P[2], P[0]), sub(P[3], P[0]))) < 0) P.push(P.shift()), M.push(M.shift()), uv.push(uv.shift());
      k.face(...P, s, { n: M, uv, cell: 0.12, edge });
    }
}

// Something grown or cast to look grown: a limb along `path`, as thick at each of its points as `rad` says. `flat`: how deep it
// is for its width (its flat side to `to`); `rough`: how uneven, a share of its thickness; `close`: its ends are rounded off ('roll': and meant
// to be seen: padding, a grip).
export function limb(k, path, rad, m, { seg = 10, steps = 6, flat = 1, rough = 0, to = [0, 0, 0], close = true } = {}) {
  const n = path.length - 1,
    get = (l, i) => l[Math.max(0, Math.min(n, i))],
    cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t),
    P = [];
  for (let i = 0; i < n; i++)
    for (let q = 0; q < steps + (i === n - 1 ? 1 : 0); q++) {
      const t = q / steps,
        [a, b, c, d] = [-1, 0, 1, 2].map(j => get(path, i + j));
      P.push([b.map((_, u) => cr(a[u], b[u], c[u], d[u], t)), cr(get(rad, i - 1), rad[i], rad[i + 1], get(rad, i + 2), t)]);
    }
  if (close) {
    const cap = (p, q, r) => (flat < 0.5 ? [[0.02, 0.4], [0.6, 0.25]] : [[0.02, 0.75], [0.42, 0.68], [0.76, 0.48], [0.94, 0.24]]).map(([w, f]) => [p.map((v, u) => v + ((v - q[u]) / (Math.hypot(...p.map((x, j) => x - q[j])) || 1)) * r * f), r * w]);
    P.unshift(...cap(P[0][0], P[1][0], P[0][1]));
    P.push(...cap(P[P.length - 1][0], P[P.length - 2][0], P[P.length - 1][1]).reverse());
  }
  const unit = v => v.map(x => x / (Math.hypot(...v) || 1)),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const rings = P.map(([p, r], i) => {
    const t = unit(P[Math.min(P.length - 1, i + 1)][0].map((v, u) => v - P[Math.max(0, i - 1)][0][u])),
      side = unit(cross(t, to.map((v, u) => v - p[u]))),
      face = cross(side, t);
    return Array.from({ length: seg }, (_, j) => {
      const a = (j / seg) * Math.PI * 2,
        q = r * (1 + (k.rnd() - 0.5) * rough);
      return p.map((v, u) => v + side[u] * Math.cos(a) * q + face[u] * Math.sin(a) * q * flat);
    });
  });
  k.one(() => {
    const from = k.out.count;
    loft(k, rings, m);
    for (const i of [0, P.length - 1]) k.end(close === 'roll' ? 'roll' : 'limb', rings[i], P[i][0], P[i ? i - 1 : 1][0], from, close ? (i ? rad[n] : rad[0]) * 0.56 : 0);
  });
}

// A line of light along `path` (left to right, as the pilot sees it), `h` high, lit by the lamp `name`.
export function strip(k, path, h, hex, { name = 'panel', level = 1.2, body = null, d = 0.004 } = {}) {
  if (path.length < 3) {
    const up = ([x, y, z], q) => [x, y + q * h, z];
    k.on([up(path[0], -0.5), up(path[1], -0.5), up(path[1], 0.5), up(path[0], 0.5)], (kit, W) => k.lamp(W, h, d, hex, name, { level, body }));
    return;
  }
  k.ribbon(smooth(path, 4), h, d, hex, name, level);
}

// The same line with `n` steps from each place to the next, bent through them all.
export function smooth(path, n = 4) {
  const get = i => path[Math.max(0, Math.min(path.length - 1, i))],
    out = [];
  for (let i = 0; i < path.length - 1; i++)
    for (let q = 0; q < n; q++) {
      const t = q / n,
        [a, b, c, e] = [-1, 0, 1, 2].map(j => get(i + j));
      out.push(b.map((_, u) => 0.5 * (2 * b[u] + (c[u] - a[u]) * t + (2 * a[u] - 5 * b[u] + 4 * c[u] - e[u]) * t * t + (3 * b[u] - a[u] - 3 * c[u] + e[u]) * t * t * t)));
    }
  return [...out, path[path.length - 1]];
}

// A limb that closes on itself, round the places of `pts`: its two ends lie in each other.
export function ring(k, pts, r, m, o = {}) {
  limb(k, [pts[pts.length - 1], ...pts, pts[0], pts[1]], [r * 0.3, ...pts.map(() => r), r, r * 0.3], m, { ...o, close: false });
}
// An outline with its corners rounded off, `r` from each corner, `n` steps round it.
export function rounded(pts, r, n = 4) {
  const out = [];
  pts.forEach((p, i) => {
    const near = q => {
        const l = Math.hypot(...q.map((v, u) => v - p[u]));
        return lerp(p, q, Math.min(0.48, r / l));
      },
      a = near(pts[(i + pts.length - 1) % pts.length]),
      b = near(pts[(i + 1) % pts.length]);
    for (let j = 0; j <= n; j++) out.push(lerp(lerp(a, p, j / n), lerp(p, b, j / n), j / n));
  });
  return out;
}
// A window with round corners let into a wall: `quad` where the wall is open, `r` its corners; the wall is made good in them
// with `fill`, and a thick frame, its gasket and its bolts go round.
export function port(k, s, quad, r, { w = 0.05, h = 0.05, m = s.frame, fill = m, to = [0, 0.05, -0.1], bolts = 0.075, n = 4, glass = true, gasket = true, in: inset = 0.3 } = {}) {
  const line = rounded(quad, r, n),
    mid = quad[0].map((_, i) => quad.reduce((a, p) => a + p[i] / quad.length, 0)),
    // (the frame stands a little inside the opening, over the edge of the wall)
    ring = line.map(p => {
      const l = Math.hypot(...p.map((v, i) => v - mid[i]));
      return lerp(p, mid, (w * inset) / l);
    });
  quad.forEach((p, i) => {
    for (let j = 0; j < n; j++) wall(k, [p, line[i * (n + 1) + j], line[i * (n + 1) + j + 1], line[i * (n + 1) + j + 1]], fill, to);
  });
  framed(k, s, ring, { w, h, m, to, closed: true, bolts, even: true, gasket, r: 0.012 });
  if (glass) pane(k, ...line);
}
// A bead of weld along `path`: a ripple for every stop of the rod, and not quite straight.
export function weld(k, path, m, r = 0.005) {
  const ends = k.ends.length;
  for (let q = 0; q < path.length - 1; q++) {
    const [a, b] = [path[q], path[q + 1]],
      n = Math.max(2, Math.round(Math.hypot(...a.map((v, i) => v - b[i])) / 0.022)),
      wave = i => (i && i < n ? (k.rnd() - 0.5) * r * 0.4 : 0);
    k.tube(Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n).map(v => v + wave(i))), r, m, { seg: 7, ribs: 0.9 / r });
  }
  k.ends.length = ends;
}

// A shell with no corner in it, closed behind: `rows` front to back, [z, half its width, its top, its bottom, how square it is
// (2: an ellipse, more: squarer)], `n` points round. What `glass(j, i)` says is a pane instead of a wall, and the front ring
// is one whole pane. Returns the rings, for what is laid along them.
export function shell(k, rows, m, { n = 24, glass = null, front = true, x = 0 } = {}) {
  const R = rows.map(([z, w, t, b, p = 2.5]) =>
    Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) / n) * Math.PI * 2,
        c = Math.cos(a),
        s = Math.sin(a);
      return [x + w * Math.sign(c) * Math.abs(c) ** (2 / p), (t + b) / 2 + ((t - b) / 2) * Math.sign(s) * Math.abs(s) ** (2 / p), z];
    })
  );
  loft(k, R, m, { inside: true, skip: glass });
  if (glass) for (let j = 0; j < R.length - 1; j++) for (let i = 0; i < n; i++) if (glass(j, i)) pane(k, R[j][i], R[j][(i + 1) % n], R[j + 1][(i + 1) % n], R[j + 1][i]);
  if (front) pane(k, ...R[0]);
  const e = R[R.length - 1],
    c = e.reduce((a, p) => a.map((v, q) => v + p[q] / n), [0, 0, 0]);
  for (let i = 0; i < n; i++) wall(k, [e[i], e[(i + 1) % n], c, c], m, [c[0], c[1], c[2] - 1]);
  return R;
}

// A canopy blown in one piece. `rows`, front to back, are its cross-sections: { x, y, z } where it stands on the sill, `top` its
// crown, `lean` how far back the crown lies, `p` how square it is. `foot` is where it meets the nose: { y, z }. `arches`:
// [row, thickness, material] for each hoop that is there; from row `solid` on it is hull (`skin`) and no glass. Returns the sill.
export function bubble(k, rows, m, { n = 5, foot = null, r = 0.013, sill = 0.024, arches = [], spine = null, solid = 99, skin = m, to = [0, 0.05, -0.1] } = {}) {
  const arcs = rows.map(({ x, y, z, top, lean = 0, p = 2 }) => Array.from({ length: n + 1 }, (_, i) => {
      const a = (i / n) * HALF;
      return [x * Math.max(0, Math.cos(a)) ** (2 / p), y + (top - y) * Math.sin(a) ** (2 / p), z + lean * Math.sin(a) ** (2 / p)];
    })),
    side = (e, p) => [e * p[0], p[1], p[2]],
    whole = l => [...l, ...l.slice(0, -1).reverse().map(p => side(-1, p))],
    put = (j, ...q) => {
      // (at the crown two corners are one)
      if (j >= solid) wall(k, q, skin, to);
      else pane(k, ...q);
    };
  if (foot) {
    const f = arcs[0].map((_, i) => { const a = (i / n) * HALF; return lerp(arcs[0][0], [0, foot.y, foot.z], Math.sin(a)).map((v, u) => (u ? v : arcs[0][0][0] * Math.cos(a))); });
    f[n][0] = 0;
    for (const e of [1, -1]) for (let i = 0; i < n; i++) pane(k, ...(i ? [f[i], f[i + 1], arcs[0][i + 1], arcs[0][i]] : [f[1], arcs[0][1], arcs[0][0], arcs[0][0]]).map(p => side(e, p)));
    // (as thick as the sill where it leaves it)
    limb(k, whole(f), whole(f).map((_, i) => { const q = Math.min(i, 2 * n - i); return q > 1 ? r * 1.1 : q ? r * 1.1 + (sill - r) * 0.35 : sill; }), m, { flat: 1.1, seg: 10, steps: 3, to });
  }
  // (its back a hair behind the tub's, or in one plane they would flicker: the hull goes on to it)
  const back = arcs[arcs.length - 1].map(p => [p[0], p[1], p[2] + 0.005]),
    skins = [...arcs.slice(0, -1), back];
  for (const e of [1, -1]) for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) put(j, ...[skins[j][i], skins[j + 1][i], skins[j + 1][i + 1], skins[j][i + 1]].map(p => side(e, p)));
  for (const e of [1, -1]) for (let i = 0; i < n; i++) wall(k, [back[i], back[i + 1], [0, back[i + 1][1], back[0][2]], [0, back[i][1], back[0][2]]].map(p => side(e, p)), skin, to);
  for (const [j, w = r, mm = m, flat = 1.4] of arches) {
    // (each foot stands on the sill's middle, a little wider than the hoop: it must not come out under it)
    const f = Math.max(w * 1.1, Math.min(w * 1.7, (sill * 1.3) / flat)),
      a = arcs[j].slice();
    a[0] = lerp(a[0], a[1], Math.min(0.4, (f * 0.62) / Math.hypot(...a[1].map((v, u) => v - a[0][u]))));
    limb(k, whole(a), whole(a).map((_, i) => (i === 0 || i === 2 * n ? f : w * (i === n ? 1.15 : 1))), mm, { flat, seg: 12, to });
    // (and is held there by a cast block round the sill, four screws to a side)
    const near = [j ? arcs[j - 1][0] : foot && lerp(arcs[0][0], [0, foot.y, foot.z], 0.3), arcs[j + 1]?.[0]].filter(Boolean),
      o = arcs[j][0],
      half = Math.max(w * 1.7, sill * 1.4),
      ends = near.map(q => lerp(o, q, half / Math.hypot(...q.map((v, u) => v - o[u]))));
    if (ends.length < 2) ends.push(o.map((v, u) => 2 * v - ends[0][u]));
    k.both(e => {
      const O = side(e, o),
        unit = v => v.map(c => c / (Math.hypot(...v) || 1)),
        less = (v, d) => v.map((c, u) => c - d[u] * v.reduce((q, w, i) => q + w * d[i], 0)),
        cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]],
        along = unit(side(e, ends[1]).map((c, u) => c - side(e, ends[0])[u])),
        up = unit(less(side(e, arcs[j][1]).map((c, u) => c - O[u]), along)),
        into = cross(along, up),
        x = into[0] * O[0] + into[1] * O[1] + into[2] * O[2] < 0 ? along : along.map(c => -c),
        L = Math.max(w * 2 + 0.046, sill * 2.6),
        T = sill * 2.5,
        D = Math.max(w * flat * 2.6, sill * 2.5) + 0.016, // (deeper than the hoop, which goes in at its top)
        at = (p, q) => O.map((c, u) => c + x[u] * p * L + up[u] * (q * T + sill * 0.12));
      k.on([at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5)], () => {
        k.box(L, T, D, m, Math.min(L, T, D) * 0.09);
        for (const p of [-1, 1]) for (const q of [-1, 1]) k.at(p * (L / 2 - 0.0125), q * (T / 2 - 0.0125), D / 2, () => k.bolt(0.0036, SCREW));
      });
    });
  }
  if (spine) limb(k, arcs.slice(spine[0], spine[1] + 1).map(a => a[n]), Array(spine[1] - spine[0] + 1).fill(spine[2] || r), spine[3] || m, { flat: 1.4, seg: 12, to });
  k.both(e => limb(k, arcs.map(a => side(e, a[0])), arcs.map(() => sill), m, { flat: 1.1, seg: 12, to: [0, -0.1, 0] }));
  return arcs.map(a => a[0]);
}

// The panels' printing: `p` is the sheet's pen, in centimetres.
export const INK = '#cfccbf';
// A field of square keys, `rows` by `cols`, some of them lit. `colors`: a letter each, '.' for a dark one.
export function keys(p, x, y, size, gap, rows, colors, { lit = 0.55 } = {}) {
  rows.forEach((r, j) =>
    [...r].forEach((c, i) => {
      const at = [x + i * (size + gap), y + (rows.length - 1 - j) * (size + gap)];
      if (c === ' ') return;
      p.key(...at, size, size, c === '.' ? '#3a3c40' : colors[c], { lit: c === '.' ? 0 : lit });
    })
  );
}
// A row of breakers: black buttons with a white collar, one of them pulled in every so many.
export function breakers(p, x, y, n, step, labels, ink = INK, read = 0) {
  for (let i = 0; i < n; i++) {
    const a = x + i * step;
    p.round(a, y, 0.42, { color: '#77797c', high: 0.2, rough: 0.4, metal: 0.7 });
    p.round(a, y, 0.3, { color: '#141415', high: 1.1, rough: 0.5 });
    // (as large as fits between two of them; a bare number or letter would tell him nothing and is left off)
    const t = labels[i % labels.length];
    if (!/^(\d*|[A-Z])$/.test(t)) p.text(t, a, y - 0.84, Math.min(Math.max(0.38, Math.min(read, 0.54)), (step - 0.2) / (textWide(p.s.words[t] ?? t, p.s.script) || 1)), ink);
  }
}
// The slot of a bar (Kit.bar goes in it), with marks beside it.
export function gauge(p, x, y, w, h, label, ink = INK) {
  p.rect(x - 0.12, y - 0.12, w + 0.24, h + 0.24, { color: '#08090a', high: -0.6, rough: 0.6, r: 0.08 });
  for (let i = 0; i <= 4; i++) p.line([[x + w + 0.2, y + (i * h) / 4], [x + w + (i % 2 ? 0.35 : 0.5), y + (i * h) / 4]], 0.05, { color: ink, high: 0, rough: 0.6 });
  if (label) p.text(label, x + w / 2, y - 0.5, 0.3, ink);
}
// A slot for a data card, with the card in it.
export function cards(p, x, y, w, label, color = '#b9862a', ink = INK) {
  p.rect(x, y, w, 0.55, { color: '#050505', high: -1.8, rough: 0.8, r: 0.06 });
  p.rect(x + 0.2, y + 0.12, w - 0.4, 0.3, { color, high: 0.6, rough: 0.5 });
  if (label) p.text(label, x + w / 2, y + 0.95, Math.min(0.5, w / textWide(p.s.words[label] ?? label, p.s.script)), ink);
}

// Lit slots in broken rows, as on the fleet's consoles.
export function slots(p, x, y, w, rows, seed, color = '#ff2f1c') {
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

// ---------------------------------------------------------------- the materials of one maker

// What a craft is made of. `c` has the colors: shell (panels and housings), frame, tub, dark, floor, leather, trim, hull,
// and `face` (its panels), `ink` (their print), `keys` (a letter each). `lit`: the colors of its lamps, by what they mean:
// `on` (all is well with a weapon), `bad`, `good`, `cool` (shields and power).
const LIT = { on: 0xffa62e, bad: 0xff3a22, good: 0x66e07c, cool: 0x46b6ff };
// The same cabin in other paint: `build` with the colors in `c` in place of its own (a squadron's or a pilot's own craft).
let painted = null;
export const inPaint = (c, build) => k => {
  painted = c;
  try {
    build(k);
  } finally {
    painted = null;
  }
};
export function materials(c) {
  c = { ...c, ...painted };
  const m = {
    shell: paint(c.shell, c.gloss ?? 0.52),
    frame: paint(c.frame, c.gloss ?? 0.5),
    tub: paint(c.tub, 0.6),
    dark: paint(c.dark ?? 0x17181a, 0.6),
    trim: paint(c.trim ?? 0x7a2a20, 0.5),
    hull: paint(c.hull ?? 0x9a9a96, 0.6),
    mark: paint(c.mark ?? 0x74241b, 0.6),
    steel: bare(c.steel ?? 0x9a9c9e, 0.34),
    gun: bare(c.gun ?? 0x50545a, 0.42),
    floor: plate(c.floor ?? 0x5c6066),
    leather: soft(c.leather ?? 0x2a2624, 0.55),
    roll: soft(c.roll ?? 0x17181a, 0.72),
    rubber: soft(0x111112, 0.74),
    web: soft(c.web ?? 0x8f866c, 0.85),
    face: c.face ?? '#30343a',
    ink: c.ink ?? INK,
    keys: { w: '#e4e0d2', r: '#d23a26', g: '#3fae58', a: '#e09a2c', b: '#5fa8d8', ...c.keys },
    lit: { ...LIT, ...c.lit }
  };
  return Object.assign(m, { plate: m.gun, bolt: m.steel, shaft: m.gun, grip: m.rubber, head: m.dark, trigger: m.trim, tread: m.floor });
}
const css = hex => '#' + hex.toString(16).padStart(6, '0');
// A word on a panel, in the letters of the craft's makers, or in ours (`own`) if it is one he needs in the fight.
// (`s.big`: how much larger the words are on a board that hangs far from him. `s.read`: the size a small word needs there to be
// read, board() finds it; `room`: how wide it may get for that)
function say(s, p, text, x, y, size, ink = s.ink, { room = 0, own = false, ...o } = {}) {
  text = p.s.words[text] ?? text;
  if (!text) return;
  const script = own ? '' : p.s.script;
  size *= s.big || 1;
  if (script && room) {
    // (its signs are read by their corners: nearly half as large again as ours)
    const wide = textWide(text, script);
    size = Math.min(Math.max(size, Math.min(s.read * 1.45, 0.74 * Math.min(s.big || 1, 1.4))), (room - Math.min(0.75, room * 0.17)) / wide); // (the gap keeps it from its neighbour)
    // (no room for a word is no word: the mark it stood by says enough)
    if (size < 0.2) return;
  } else if (room && s.read > size) size = Math.max(size, Math.min(s.read, 0.54 * Math.min(s.big || 1, 1.4), (room - 0.2) / (text.length * 0.92)));
  p.text(text, x, y, size, ink, { lit: 0.5, script, ...o }); // (lit from behind, so it reads in the dark)
}

// What a small screen says: `lines` in the place x, y, W by H, one thing after another, as large as they all fit (`read`: the
// size ours need there to be read).
export function tell(p, lines = [], x, y, W, H, read, ink) {
  const script = p.s.script,
    most = Math.min(0.95, read * 1.6);
  let size = most,
    all = lines,
    rows = [];
  while (all.length) {
    rows = all.flatMap(l => broken(l, W / size, script));
    if ((rows.length * 1.55 - 0.55) * size <= H && rows.every(l => textWide(l, script) * size <= W)) break;
    // (rather one thing less than letters too small to read)
    if (size > read * 1.15 || all.length < 2) size *= 0.95;
    else (all = all.slice(0, -1)), (size = most);
  }
  // (spread over the pane, and in the middle of it)
  const step = Math.min(2.1, Math.max(1.55, (H / size + 0.3) / (rows.length || 1))),
    top = y + H / 2 + ((rows.length - 1) * step * size) / 2;
  rows.forEach((l, i) => p.text(l, x, top - i * step * size, size, ink, { lit: 0.75, align: 'left', script }));
}
// A line of print broken where it must be to fit `most` (for letters one high).
function broken(text, most, script) {
  const out = [];
  for (const word of text.split(' ')) {
    const l = out.length ? `${out[out.length - 1]} ${word}` : word;
    if (out.length && textWide(l, script) <= most) out[out.length - 1] = l;
    else out.push(word);
  }
  return out;
}

// ---------------------------------------------------------------- a panel put together from what is on it

// Of a panel `w` by `h` that he sees from the seat (metres, its middle placed by the matrix `e`): how much of its foot is
// under the view's lower edge, and what the minimap leaves of it on a screen of 16:9: right of `side`, and above `top`. In
// centimetres, from its lower left.
const VIEW = Math.tan((24.5 * Math.PI) / 180), // (half the view's height: PIT_FOV, sfcockpitview.js)
  MINIMAP = 0.215; // (its size, a share of the view's height: #minimap, sfhud.js)
function inView(e, w, h) {
  const at = (u, v) => {
      const [x, y, z] = [0, 1, 2].map(i => e[i] * (u - w / 2) + e[i + 4] * (v - h / 2) + e[i + 12]);
      return [x / -z, y / -z];
    },
    M = MINIMAP * 2 * VIEW,
    first = (n, ok) => {
      let q = 0;
      while (q < n && !ok(q)) q += 0.001;
      return q;
    };
  const low = first(h, v => at(0, v)[1] > -VIEW + 0.007 && at(w, v)[1] > -VIEW + 0.007),
    side = first(w, u => at(u, low)[0] > -VIEW * (16 / 9) + M + 0.004),
    // (and on one of 21:9, where it lies further out)
    wide = first(w, u => at(u, low)[0] > -VIEW * (43 / 18) + M + 0.004),
    top = first(h, v => at(side, v)[1] > -VIEW + M + 0.004 && at(0, v)[1] > -VIEW + M + 0.004);
  const mid = at(w / 2, h / 2),
    crown = at(w / 2, h);
  // (one that is not ahead of him, or all but out of sight, stays as it was)
  if (e[14] > -0.2 || e[10] < 0.4 || Math.abs(mid[0]) > VIEW * 2.4 || crown[1] < -VIEW || crown[1] > 0.3) return { low: 0, side: 0, top: 0, wide: 0 };
  return { low: low > h * 0.7 ? 0 : low * 100, side: side > w * 0.95 ? w * 80 : side * 100, top: Math.min(top, h * 0.92) * 100, wide: wide > w * 0.62 ? 0 : wide * 100 };
}
// What stands under the minimap in a cabin whose list has nothing for there: what is set once before the flight.
const SPARE = [
  [[4, [[3, 'keys', 'COMM CODE', ['wwww', 'wwwr', 'wwwg']], [2, 'knob', 'VOLUME']]], [2.6, [[1, 'toggles', [['RADIO', 1], ['GUARD', 0], ['RELAY', 1], ['TEST', 0]]]]]],
  [[4, [[1, 'knob', 'PANEL LIGHT'], [1, 'knob', 'FLOOD LIGHT']]], [2.6, [[1, 'breakers', '', ['1', '2', '3', '4']]]]],
  [[4, [[1, 'dials', 'CABIN AIR', [['PRESS', 0.62], ['O2', 0.7]]], [1, 'knob', 'AIR FLOW']]], [2.6, [[1, 'toggles', [['WARM', 1], ['FAN', 1], ['DUMP', 0]]]]]],
  [[4, [[2, 'knob', 'FUEL'], [3, 'dials', 'TANKS', [['1', 0.72], ['2', 0.68]]]]], [2.6, [[1, 'toggles', [['PUMP 1', 1], ['PUMP 2', 1], ['CROSS', 0]]]]]],
  [[4, [[2, 'knob', 'COURSE SET'], [3, 'keys', 'NAV CODE', ['wwwwr', 'wwwwg', 'wwwww']]]], [2.6, [[1, 'card', 'CHART']]]]
];
// A panel's rows laid out again so that nothing he must read lies under the minimap: his lights along the top, the bars down
// the side by the screens, and in the corner under it what he only sets.
function clear(s, rows, w, h, low, side, top, wide, seed, pad = 0.35, edge = 'blank') {
  const cells = rows.flatMap(([share, l]) => l.map(c => ({ share, c }))),
    of = (...kinds) => cells.filter(({ c }) => kinds.includes(c[1])).map(({ c }) => c),
    signs = of('signs', 'studs'),
    bars = of('bars'),
    arms = s.load === 'none' ? [] : of('arms'),
    rest = cells.filter(({ c }) => !['signs', 'studs', 'bars', 'arms', 'blank'].includes(c[1]));
  if (!signs.length && !bars.length && !arms.length) return rows;
  const W = w * 100,
    H = h * 100 - pad, // (from the edge its rows start at)
    corner = [1, 'rows', rest.length ? rest.map(({ share, c }) => [share, [c]]) : SPARE[seed % SPARE.length]],
    column = [...bars.map(c => [bars.length > 1 ? c[2].length : 2, [c]]), ...arms.map(c => [2, [[1, 'arms', c[2], { ...c[3], cols: 2 }]]])],
    lights = signs.flatMap(c => c[2]),
    // (none of that half under it either)
    beside = all => (wide > 0.5 ? [[wide, edge], [all - wide, ...corner.slice(1)]] : [[all, ...corner.slice(1)]]),
    one = [];
  // (all of it is under the minimap but its top: there go the lights and the arms. What the bars say, the screen beside it says too)
  if (side > W * 0.7) {
    const strip = [];
    if (lights.length) strip.push([lights.length * (arms.length ? 1.7 : 1), signs[0][1], lights, lights.length]);
    for (const c of arms) strip.push([1.9, 'text', racked(s, c[2]), 0.46], [4, 'arms', '', { ...c[3], cols: 6 }]);
    return [...(strip.length ? [[H - top, strip]] : []), [top - low, beside(W)]];
  }
  if (lights.length) one.push([H - top, [[1, signs[0][1], lights, lights.length > 4 ? Math.ceil(lights.length / 2) : lights.length]]]);
  one.push([(lights.length ? top : H) - low, column.length ? [...(side - wide > W * 0.25 ? beside(side) : [[Math.max(side, 1), ...corner.slice(1)]]), [W - side, 'rows', column]] : beside(W)]);
  return one;
}

// A panel `w` by `h` metres, facing +z, laid out in rows from the top: `rows` is [[share of the height, cells], ...], each
// cell [share of the width, kind, ...what it needs]. The kinds are below; each stands for one thing a pilot does.
// Printing goes on the sheet, and what is raised or moves is set on it. What he must read keeps clear of the view's lower edge
// and of the minimap by itself. `foot`: a row of cells for the part under the view's lower edge, which he sees only when he
// turns or looks down; `edge`: what kind stands beside the rows where the minimap lies on a wide screen.
export function board(k, s, w, h, rows, { dots = 24, rim = s.gun, pad = 0.35, body = 0, shape = null, screws = true, foot = null, edge = 'blank', brow = 0 } = {}) {
  s.load = k.load;
  let see = inView(k.m.elements, w, h);
  // (nine points high on a screen of 1440 lines, however far it is and however slanted he sees it)
  const e = k.m.elements,
    far = Math.hypot(e[12], e[13], e[14]);
  s = { ...s, read: (0.57 * far) / Math.max(0.5, Math.abs(e[12] * e[8] + e[13] * e[9] + e[14] * e[10]) / (far * Math.hypot(e[8], e[9], e[10]) || 1)) };
  // (how far past what stands up on it his eye is carried, up the panel or down it: under 0 it hides what is printed below it)
  s.past = (e[12] * e[4] + e[13] * e[5] + e[14] * e[6]) / Math.max(0.05, -(e[12] * e[8] + e[13] * e[9] + e[14] * e[10]));
  // (over the minimap there is room for one row of lights: a panel that sits too low for it is set higher)
  const short = see.side > w * 25 && rows.some(r => r[1].some(c => c[1] === 'signs' || c[1] === 'arms')) ? 2.35 - (h * 100 - see.top) : 0;
  if (short > 0) {
    k.m.elements[13] += short / 100;
    see = inView(k.m.elements, w, h);
  }
  const low = Math.max(pad, see.low);
  // (what the strip over the screens says is not said again on a panel ahead)
  const told = k.said && k.m.elements[14] < -0.2 ? unsaid(rows, k.said) : rows;
  if (told.length) rows = told;
  if (see.side > w * 25) rows = clear(s, rows, w, h, low, see.side, see.top, see.wide, k.seed, pad, edge);
  if (body) k.at(0, 0, -body / 2 - 0.002, () => (shape ? shape(body) : k.box(w + 0.016, h + 0.016, body, s.shell, Math.min(0.007, body / 4))));
  const W = w * 100,
    H = h * 100,
    sum = rows.reduce((a, r) => a + r[0], 0),
    put = [];
  k.panel(w, h, p => {
    p.face(s.face).worn(W * 0.6, H * 0.4, Math.min(W, H) * 0.25);
    if (screws) p.corners(Math.min(0.4, W * 0.05), 0.16);
    let top = H - pad - brow;
    rows.forEach((r, j) => {
      const rh = (r[0] / sum) * (H - pad - brow - low),
        cells = r[1],
        all = cells.reduce((a, c) => a + c[0], 0);
      let x = pad;
      if (j) p.seam([[pad, top], [W - pad, top]], 0.05);
      cells.forEach((c, i) => {
        const cw = (c[0] / all) * (W - pad * 2);
        if (i && cells[i - 1][1] !== 'blank') p.seam([[x, top - 0.25], [x, top - rh + 0.25]], 0.05);
        if (c[1] === 'rows') part(c[2], x, top - rh, cw, rh);
        else KINDS[c[1]](p, s, x + 0.2, top - rh + 0.18, cw - 0.4, rh - 0.36, (px, py, fn) => put.push([px, py, fn]), ...c.slice(2));
        x += cw;
      });
      top -= rh;
    });
    if (foot && low - pad > 3.6) {
      p.seam([[pad, low], [W - pad, low]], 0.05);
      part([[1, foot]], pad, pad, W - pad * 2, low - pad - 1.9);
    }
    // (a cell with rows of its own)
    function part(list, x0, y0, w0, h0) {
      const all = list.reduce((a, r) => a + r[0], 0);
      let y = y0 + h0;
      list.forEach(([share, cells], j) => {
        const rh = (share / all) * h0,
          sum = cells.reduce((a, c) => a + c[0], 0);
        let x = x0;
        if (j) p.seam([[x0 + 0.2, y], [x0 + w0 - 0.2, y]], 0.05);
        for (const c of cells) {
          const cw = (c[0] / sum) * w0;
          KINDS[c[1]](p, s, x + 0.2, y - rh + 0.18, cw - 0.4, rh - 0.36, (px, py, fn) => put.push([px, py, fn]), ...c.slice(2));
          x += cw;
        }
        y -= rh;
      });
    }
  }, rim, { dots });
  for (const [x, y, fn] of put) k.at((x - W / 2) / 100, (y - H / 2) / 100, 0.004, () => fn(k));
}
// What a craft's racks are called: by what this craft carries (`load`: missile or torpedo), since craft share a cabin.
const racked = (s, label) => {
  const m = s.load === 'missile';
  return !s.load || s.load === 'none' ? label : label === 'ORDNANCE' ? (m ? 'MISSILES' : 'TORPEDOES') : label === 'PROTON' && m ? 'CONCUSSION' : m ? label.replace('PROTON TORPEDOES', 'CONCUSSION MISSILES') : label.replace('CONCUSSION MISSILES', 'PROTON TORPEDOES');
};
// In each: `p` the pen, `s` the materials, x y w h the cell in centimetres, `set` places a part on it.
const KINDS = {
  blank() {},
  // words: what this is, or whose
  text(p, s, x, y, w, h, set, text, size = 0, ink = s.ink) {
    say(s, p, text, x + w / 2, y + h / 2, size || Math.min(h * 0.6, (w / text.length) * 1.4), ink, { room: w });
  },
  // lit bars that rise and fall: [level, color, label]
  bars(p, s, x, y, w, h, set, list) {
    const t = 0.55,
      bw = Math.min(1.1, (w / list.length) * 0.48);
    list.forEach(([name, color, label], i) => {
      const a = x + ((i + 0.5) * w) / list.length - bw / 2,
        bh = h - t - 0.25;
      gauge(p, a, y + t + 0.12, bw, bh, '', s.ink);
      say(s, p, label, a + bw / 2, y + t * 0.4, Math.min(0.4, (w / list.length) / (label.length * 0.72)), s.ink, { own: true, room: w / list.length + 0.15 });
      set(a + bw / 2, y + t + 0.12 + bh / 2, k => k.at(0, 0, 0.0004, () => k.bar(bw / 100, bh / 100, s.lit[color] ?? color, name, { n: Math.max(6, Math.round(bh * 1.4)) })));
    });
  },
  // legends that light: [label, color, lamp], `cols` across
  signs(p, s, x, y, w, h, set, list, cols = 2) {
    cols = Math.min(cols, list.length);
    const n = Math.ceil(list.length / cols),
      off = p.w - w < 1.5 ? 0.35 : 0, // (clear of the screws in the panel's corners)
      cw = (w - off * 2) / cols,
      big = Math.min(s.big || 1, 1.6), // (on a board that hangs far from him the lamps are larger too)
      ch = Math.min(h / n, 1.9 * big),
      tall = Math.max(ch - (n > 1 ? 0.6 : 0.42), Math.min(ch - 0.1, 0.85)),
      pane = Math.min(cw - 0.7, 3.6 * big),
      size = Math.min(0.66 * big, tall * 0.55, ...list.map(([label, , name]) => signFits(p.s.words[label] ?? label, pane, TOLD.has(name) ? '' : p.s.script))); // (side by side, their letters are all as tall)
    list.forEach(([label, color, name], i) => {
      const a = x + off + ((i % cols) + 0.5) * cw,
        b = y + h - (Math.floor(i / cols) + 0.5) * (h / n);
      set(a, b, k => k.sign(label, pane / 100, tall / 100, s.lit[color] ?? color, name, { size }));
    });
  },
  // a lamp for each missile or torpedo aboard; a craft that carries none has a plate over the place
  arms(p, s, x, y, w, h, set, label, { cols = 3, round = false, color = 'on' } = {}) {
    if (s.load === 'none') {
      const a = Math.min(w - 0.6, 9),
        b = Math.min(h - 0.2, 2.6);
      p.rect(x + (w - a) / 2, y + (h - b) / 2, a, b, { high: 0.3, r: 0.12 });
      for (const e of [0.35, a - 0.35]) p.screw(x + (w - a) / 2 + e, y + h / 2, 0.16);
      say(s, p, 'NO RACK FITTED', x + w / 2, y + h / 2, Math.min(0.42, a / 13), s.ink, { room: a - 1.1 });
      return;
    }
    label = racked(s, label);
    const rows = 6 / cols,
      t = label ? 0.9 : 0;
    if (label) say(s, p, label, x + w / 2, y + h - 0.4, 0.5, s.ink, { own: true });
    for (let i = 0; i < 6; i++)
      set(x + (((i % cols) + 0.5) * w) / cols, y + ((rows - 0.5 - Math.floor(i / cols)) * (h - t)) / rows, k => {
        const q = Math.min(w / cols - 0.5, 3.2),
          v = Math.min((h - t) / rows - 0.45, 1.3);
        if (round) k.lamp(Math.min(q, v) / 100, Math.min(q, v) / 100, 0.005, s.lit[color] ?? color, 'arm' + (i + 1), { round: true, level: 1.3, body: s.dark });
        else k.lamp(q / 100, v / 100, 0.005, s.lit[color] ?? color, 'arm' + (i + 1), { level: 1.3, body: s.dark });
      });
  },
  // square keys to type with: rows of letters (see `keys`)
  keys(p, s, x, y, w, h, set, label, rows, lit = 0.5) {
    const t = label ? 0.75 : 0,
      cols = rows[0].length,
      u = Math.min((w - 0.1) / cols, (h - t) / rows.length),
      size = u * 0.78;
    if (label) say(s, p, label, x + w / 2, y + h - 0.32, 0.45, s.ink, { room: w });
    keys(p, x + (w - u * cols) / 2 + (u - size) / 2, y + (h - t - u * rows.length) / 2 + (u - size) / 2, size, u - size, rows, s.keys, { lit });
  },
  // clocks: [label, where the hand stands]
  dials(p, s, x, y, w, h, set, label, list, o = {}) {
    const t = label ? 0.75 : 0,
      r = Math.min(w / list.length / 2 - 0.15, (h - t) / 2 - 0.1, 3) / 1.14;
    if (label) say(s, p, label, x + w / 2, y + h - 0.32, 0.45, s.ink, { room: w });
    list.forEach(([name, at], i) => p.dial(x + ((i + 0.5) * w) / list.length, y + (h - t) / 2, r, { at, label: name, ink: o.ink || '#e6e3da', lit: o.lit || 0 }));
  },
  // rows of breakers, pulled to cut what they feed
  breakers(p, s, x, y, w, h, set, label, names) {
    const t = label ? 0.7 : 0,
      rows = Math.ceil(names.length / Math.max(2, Math.floor(w / (names.length < 8 ? 1.5 : 1.75)))),
      n = Math.ceil(names.length / rows), // (the rows alike: no breaker alone on a row)
      step = Math.min(1.75, w / n);
    if (label) say(s, p, label, x + w / 2, y + h - 0.3, 0.42, s.ink, { room: w });
    for (let j = 0; j < rows; j++) {
      const a = names.slice(j * n, j * n + n);
      breakers(p, x + (w - (n - 1) * step) / 2, y + h - t - ((j + 0.42) * (h - t)) / rows, a.length, step, a, s.ink, s.read);
    }
  },
  // switches: [label, up]
  toggles(p, s, x, y, w, h, set, list, cols = list.length) {
    const rows = Math.ceil(list.length / cols),
      r = h / rows,
      // (the label stands clear of the longest lever that points down over it; all of a row on one line)
      far = list.some(([, up]) => up === 0) ? 1.8 : 1.32,
      top = Math.min(r * 0.4, Math.max(0.72, r - 0.24 - far)),
      d = Math.min(far, Math.max(r / 2, r - top - 0.24));
    list.forEach(([label, up], i) => {
      const a = x + (((i % cols) + 0.5) * w) / cols,
        b = y + h - Math.floor(i / cols) * r - top;
      say(s, p, label, a, b - d, 0.36, s.ink, { room: w / cols });
      set(a, b, k => k.toggle(s.steel, up !== 0));
    });
  },
  // switches under a cover: a mistake with these costs a weapon, or the craft
  guards(p, s, x, y, w, h, set, label, names) {
    label = racked(s, label);
    names = names.map(n => racked(s, n));
    if (label) say(s, p, label, x + w / 2, y + h - 0.32, 0.42, s.ink, { room: w });
    if (h > 4.8) p.hazard(x + 0.2, y, w - 0.4, 0.5);
    names.forEach((n, i) => {
      const a = x + ((i + 0.5) * w) / names.length,
        above = !label && s.past < -0.15 && h > 3.5, // (seen from high over it, its cover hides what is under it)
        b = y + h * (above ? 0.4 : h < 3.8 ? 0.62 : 0.52),
        low = h < 3.8 && y < 1 ? 0.25 : 0; // (on a board's lowest row there is room to stand clear of the cover)
      say(s, p, n, a, above ? b + 1.85 : Math.max(y + 0.1, b - 1.85) - low, 0.34, s.ink, { room: w / names.length });
      set(a, b, k => guarded(k, i % 2 === 1 || names.length === 1 || !!label || above, s)); // (a cover that stands open would hide the name over it)
    });
  },
  // a knob with its scale
  knob(p, s, x, y, w, h, set, label, marks = 9) {
    const r = Math.min(w / 2, h / 2 - 0.4, 2.2),
      a = x + w / 2,
      b = y + h / 2 + 0.3;
    for (let i = 0; i < marks; i++) {
      const q = 2.5 - (i * 5) / (marks - 1);
      p.line([[a + Math.sin(-q) * r * 0.78, b + Math.cos(q) * r * 0.78], [a + Math.sin(-q) * r * 0.98, b + Math.cos(q) * r * 0.98]], 0.07, { color: s.ink, high: 0, rough: 0.6 });
    }
    say(s, p, label, a, y + 0.3, 0.4, s.ink, { room: w });
    set(a, b, k => k.knob((r * 0.58) / 100, 0.013, s.dark, s.web));
  },
  // where voices come out
  speaker(p, s, x, y, w, h, set, label) {
    say(s, p, label, x + w / 2, y + h - 0.32, 0.45, s.ink, { room: w });
    p.vent(x + 0.2, y + 0.2, w - 0.4, h - 1.1, Math.max(4, Math.round(h * 1.1)), '#22252a');
  },
  // a slot for a data card
  card(p, s, x, y, w, h, set, label, color = '#b9862a') {
    const b = y + Math.max(0.05, h / 2 - 0.75);
    cards(p, x + 0.3, b, w - 0.6, '', color, s.ink);
    say(s, p, label, x + w / 2, Math.min(b + 1.2, y + h - 0.2), 0.5, s.ink, { room: w });
  },
  // a small readout: what it says of this craft (`lines`, sfcabinwords.js), one thing to a line, as large as they all fit
  readout(p, s, x, y, w, h, set, label, color = 'cool', seed = 3, name = null) {
    const t = label ? 0.75 : 0;
    if (label) say(s, p, label, x + w / 2, y + h - 0.32, 0.45, s.ink, { room: w });
    p.rect(x + 0.1, y + 0.1, w - 0.2, h - t - 0.2, { color: '#08090b', high: -0.6, rough: 0.3, r: 0.15 });
    tell(p, p.s.lines[label || seed], x + 0.4, y + 0.25, w - 0.8, h - t - 0.5, s.read, css(s.lit[color] ?? color));
    if (name) set(x + w - 0.6, y + h - t - 0.55, k => k.lamp(0.006, 0.004, 0.003, s.lit[color] ?? color, name, { level: 1.4, body: s.dark }));
  },
  // louvres: cabin air, or heat let out of what is behind
  vent(p, s, x, y, w, h, set, label = '') {
    if (label) say(s, p, label, x + w / 2, y + h - 0.32, 0.45, s.ink, { room: w });
    p.vent(x + 0.1, y + 0.1, w - 0.2, h - (label ? 0.95 : 0.2), Math.max(4, Math.round(h * 0.75)), '#202327');
  },
  // a socket a hose or a lead plugs into
  socket(p, s, x, y, w, h, set, label, n = 1) {
    say(s, p, label, x + w / 2, y + h - 0.32, 0.42, s.ink, { room: w });
    const r = Math.min(w / n / 2 - 0.2, h / 2 - 0.55, 2);
    for (let i = 0; i < n; i++) {
      const a = x + ((i + 0.5) * w) / n,
        b = y + h / 2 - 0.3;
      p.round(a, b, r, { color: '#6d7076', high: 0.4, rough: 0.35, metal: 0.8 }).round(a, b, r * 0.66, { color: '#08090a', high: -1.3, rough: 0.8 });
      for (let q = 0; q < 4; q++) p.round(a + Math.cos(q * HALF + 0.4) * r * 0.3, b + Math.sin(q * HALF + 0.4) * r * 0.3, r * 0.1, { color: '#b8a25a', high: -0.6, rough: 0.3, metal: 1 });
    }
  },
  // round studs that light
  studs(p, s, x, y, w, h, set, list) {
    list.forEach(([label, color, name], i) => {
      const a = x + ((i + 0.5) * w) / list.length,
        r = Math.min(w / list.length - 0.5, h - 1.2, 1.5);
      // (its word close under it, however high the cell is)
      say(s, p, label, a, Math.max(y + 0.25, y + h / 2 - r / 2 - 0.6), 0.36, s.ink, { room: w / list.length, own: TOLD.has(name) });
      set(a, y + h / 2 + 0.25, k => k.lamp(r / 100, r / 100, 0.006, s.lit[color] ?? color, name, { round: true, level: 1.2, body: s.gun }));
    });
  },
  // a lever in its gate: 'throttle' or 'foils' (with a knob of the craft's own); `at` its scale's ends
  lever(p, s, x, y, w, h, set, label, mover, ends, knob, o = {}) {
    const a = x + w * (o.side ?? 0.36),
      b = y + (h - 0.8) / 2;
    say(s, p, label, x + w / 2, y + h - 0.35, 0.55);
    const t = a + (o.wide || 0.05) * 50 + 0.35;
    for (let i = 0; i <= 6; i++) p.line([[t, y + 0.8 + ((h - 2.4) * i) / 6], [t + (i % 3 ? 0.4 : 0.7), y + 0.8 + ((h - 2.4) * i) / 6]], 0.08, { color: s.ink, high: 0, rough: 0.6 });
    const room = Math.min(2.6, x + w - t - 0.75);
    ends.forEach((l, i) => say(s, p, l, t + 0.75 + room / 2, i ? y + 0.8 : y + h - 1.7, 0.42, s.ink, { room }));
    set(a, b, k => k.at(0, 0, -0.001, HALF, 0, 0, () => lever(k, [0, 0, 0], mover, s, { long: o.long || 0.09, wide: o.wide || 0.05, swing: o.swing, back: o.back, deep: Math.min(0.17, (h - 0.9) / 100), knob: () => knob(k) })));
  },
  // stripes: keep off
  hazard(p, s, x, y, w, h) {
    p.hazard(x + 0.1, y + h / 2 - 0.35, w - 0.2, 0.7);
  },
  // a handle to pull the unit out by, or to hold on to
  grab(p, s, x, y, w, h, set, upright = false) {
    set(x + w / 2, y + h / 2, k => k.at(0, 0, 0, 0, 0, upright ? HALF : 0, () => k.grab(((upright ? h : w) - 1.6) / 100, 0.024, 0.0055, s.steel, s.gun)));
  }
};
// A switch under a red cover, which has to be lifted: `down` while it has not been.
export function guarded(k, down = true, s = null) {
  const dark = s?.dark || GUARD.dark,
    trim = s?.trim || GUARD.trim;
  k.box(0.018, 0.026, 0.004, dark, 0.0012);
  if (down) {
    k.at(0, 0.001, 0.008, () => k.box(0.014, 0.022, 0.013, trim, 0.003));
    k.at(0, 0.001, 0.0147, () => k.box(0.003, 0.018, 0.0016, dark, 0.0004));
  } else {
    k.toggle(s?.steel || GUARD.steel, true);
    k.at(0, 0.013, 0.014, -0.25, 0, 0, () => k.box(0.014, 0.003, 0.024, trim, 0.001));
  }
}
const GUARD = { dark: paint(0x1d1f22, 0.62), trim: paint(0x7a2a20, 0.5), steel: bare(0x9a9c9e, 0.36) };

// The knobs a throttle or a lever can have.
export const KNOBS = {
  // a bar across, for a whole hand
  bar: s => k => {
    k.at(0, 0.006, 0, 0, 0, HALF, () => k.cyl(0.0165, 0.0165, 0.078, s.rubber, 16, 0.004));
    k.both(e => k.at(e * 0.042, 0.006, 0, 0, 0, HALF, () => k.cyl(0.0185, 0.0185, 0.007, s.gun, 16)));
    k.at(0.02, 0.021, 0.006, -0.9, 0, 0, () => k.lamp(0.011, 0.009, 0.004, s.lit.bad, 'boost', { level: 2 }));
  },
  // a block with a thumb switch
  block: s => k => {
    k.at(0, 0.01, 0, 0.1, 0, 0, () => k.box(0.056, 0.042, 0.062, s.dark, 0.013));
    k.at(0.02, 0.029, 0.018, -0.6, 0, 0, () => k.knob(0.008, 0.008, s.rubber));
    k.at(-0.01, 0.0325, 0.01, -HALF + 0.1, 0, 0, () => k.lamp(0.016, 0.008, 0.004, s.lit.cool, 'boost', { level: 1.8 }));
  },
  // a ball
  // (rubber with two grooves for the fingers on a turned collar; the craft's colour only on the cap)
  ball: s => k => {
    k.lathe([[0.0085, -0.026], [0.0125, -0.024], [0.0125, -0.017], [0.0105, -0.0155], [0.0145, -0.0135]], s.steel || s.gun, { seg: 20, sharp: 0.7 });
    k.lathe([[0.0145, -0.0145], [0.0195, -0.009], [0.0222, -0.002], [0.0205, -0.0002], [0.0205, 0.001], [0.0226, 0.0026], [0.0222, 0.0084], [0.0202, 0.0098], [0.0202, 0.011], [0.021, 0.0126], [0.0188, 0.0172]], s.rubber, { seg: 26, sharp: 0.35 });
    k.lathe([[0.0188, 0.0168], [0.0176, 0.0196], [0.0128, 0.0224], [0.0075, 0.0232]], s.trim, { seg: 26, sharp: 0.5 });
    k.at(0, 0.0232, 0, -HALF, 0, 0, () => k.lamp(0.01, 0.01, 0.004, s.lit.on, 'boost', { round: true, level: 1.6, body: s.gun }));
  },
  // two levers side by side, an engine each
  twin: s => k =>
    k.both(e => {
      k.at(e * 0.013, 0.004, 0, 0, 0, HALF, () => k.cyl(0.017, 0.017, 0.02, e > 0 ? s.dark : s.trim, 18, 0.004));
      k.at(e * 0.013, 0.02, 0.006, -0.9, 0, 0, () => k.lamp(0.009, 0.007, 0.003, s.lit.on, 'boost', { level: 1.8 }));
    }),
  // a tee, striped, for something that must not be moved by chance
  tee: s => k => {
    k.at(0, 0.008, 0, () => k.box(0.05, 0.028, 0.02, s.trim, 0.005));
    k.at(0, 0.008, 0.011, () => k.box(0.036, 0.004, 0.002, s.web, 0.0008));
  }
};

// ---------------------------------------------------------------- the tub

// The side of the cabin at `z`, on the sill's line `sill` (points of the right side, front to back).
export const along = (sill, z) => {
  for (let i = 0; i < sill.length - 1; i++) if (z <= sill[i + 1][2] || i === sill.length - 2) return lerp(sill[i], sill[i + 1], (z - sill[i][2]) / (sill[i + 1][2] - sill[i][2]));
};
// Walls under the sill, the consoles' tops with a rounded lip, the floor between and the well for the feet. `lean`: how far
// a wall moves out on its way down; `inner`: half the width between the consoles; `cy`: how low their tops are.
export function tub(k, s, { sill, inner = 0.265, cy = -0.325, fy = -0.83, zf = -0.58, zb = 0.49, well = -1.12, foot = 0.2, lean = 0, lip = s.frame, top = s.shell, side = s.tub, wall: skin = s.tub, floor = s.floor, dash = -0.1, knee = 0 }) {
  const Z = [zf, ...sill.map(p => p[2]).filter(z => z > zf + 0.02 && z < zb - 0.02), zb];
  k.both(e => {
    const at = z => along(sill, z),
      low = z => [e * (at(z)[0] + lean), cy - 0.004, z];
    for (let i = 0; i < Z.length - 1; i++) {
      const [a, b] = [Z[i], Z[i + 1]].map(at);
      wall(k, [[e * a[0], a[1], Z[i]], [e * b[0], b[1], Z[i + 1]], low(Z[i + 1]), low(Z[i])], skin, [0, -0.2, 0]);
      wall(k, [[e * inner, cy, Z[i]], [e * inner, cy, Z[i + 1]], [e * (at(Z[i + 1])[0] + lean + 0.03), cy, Z[i + 1]], [e * (at(Z[i])[0] + lean + 0.03), cy, Z[i]]], top, [0, 9, 0]);
    }
    // the knee, from the dash round to the side (`knee`: how far under the sill its top meets it)
    const f = at(zf);
    wall(k, [[e * inner, dash, zf - 0.005], [e * f[0], f[1] - knee, zf], [e * (f[0] + lean + 0.02), cy - 0.05, zf], [e * inner, cy - 0.05, zf - 0.005]], skin, [0, -0.2, 0.4]);
    k.beam([[e * (inner - 0.003), cy - 0.004, zf], [e * (inner - 0.003), cy - 0.004, zb]], 0.022, 0.022, lip, { to: [0, 0, 0], r: 0.007 });
    wall(k, [[e * (inner - 0.003), cy - 0.005, zf], [e * (inner - 0.003), cy - 0.005, zb], [e * (inner - 0.022), fy, zb], [e * (inner - 0.022), fy, zf]], side, [0, -0.6, 0]);
    wall(k, [[e * inner, cy, zf], [e * foot, cy - 0.04, well], [e * foot, fy, well], [e * (inner - 0.021), fy, zf]], s.dark, [0, -0.6, -0.7]);
  });
  wall(k, [[-inner, cy - 0.005, zf], [inner, cy - 0.005, zf], [foot, cy - 0.04, well], [-foot, cy - 0.04, well]], s.dark, [0, -0.6, -0.7]);
  wall(k, [[-foot, cy - 0.04, well], [foot, cy - 0.04, well], [foot, fy, well], [-foot, fy, well]], s.dark, [0, -0.6, -0.7]);
  wall(k, [[-inner - 0.04, fy + 0.002, zb], [inner + 0.04, fy + 0.002, zb], [inner + 0.04, fy + 0.002, zf], [-inner - 0.04, fy + 0.002, zf]], floor, [0, 0, 0]);
  wall(k, [[-inner - 0.04, fy + 0.002, zf], [inner + 0.04, fy + 0.002, zf], [foot + 0.05, fy + 0.002, well], [-foot - 0.05, fy + 0.002, well]], floor, [0, 0, 0]);
  // (behind the dash, so that no slit beside it is open to the outside)
  wall(k, [[-inner - 0.02, dash - 0.006, zf - 0.006], [inner + 0.02, dash - 0.006, zf - 0.006], [inner + 0.02, cy - 0.03, zf - 0.006], [-inner - 0.02, cy - 0.03, zf - 0.006]], s.dark);
}
// The hull's ribs under the sill at each of `zs`.
export function ribs(k, s, { sill, cy = -0.325, lean = 0, zs, w = 0.03, d = 0.018, m = s.frame, sides = 0 }) {
  k.both(e => {
    if (sides && e !== sides) return;
    for (const z of zs) {
      const a = along(sill, z);
      k.beam([[e * (a[0] - 0.002), a[1] - 0.004, z], [e * (a[0] + lean - 0.002), cy, z]], w, d, m, { to: [0, -0.2, z], r: 0.004 });
    }
  });
}
// An arm rest on its tray, screwed to the wall.
export function armRest(k, s, x, y, z, l, { h = 0.074, e = Math.sign(x), m = s.leather } = {}) {
  k.at(x, y, z, () => {
    k.box(0.014, h + 0.026, l, s.gun, 0.004);
    k.at(-e * 0.019, 0.003, 0, () => k.pad(0.031, h, l - 0.026, m, 0.3));
    for (const q of [-1, 1]) k.both(j => k.at(-e * 0.0075, j * (h / 2 + 0.006), q * (l / 2 - 0.012), 0, -e * HALF, 0, () => k.bolt(0.0038, s.steel)));
  });
}
// Cables side by side along `path`, in clamps: `list` [thickness, material, ribbed], `clamps` where on the path (0 to 1).
export function loom(k, s, path, list, clamps = [0.3, 0.7], { down = [0, -1, 0], to = [0, 0, 0] } = {}) {
  let d = 0;
  const tall = list.reduce((a, q) => a + q[0] * 2.3, 0);
  for (const [r, m, ribbed] of list) {
    const o = d + r - tall / 2;
    k.tube(path.map(p => p.map((v, i) => v + down[i] * o)), r, m, { ...(ribbed ? { ribs: 95 } : {}), ...(r > 0.0085 ? { seg: 14 } : {}) });
    d += r * 2.3;
  }
  const n = path.length - 1;
  for (const t of clamps) {
    const i = Math.min(n - 1, Math.floor(t * n)),
      p = lerp(path[i], path[i + 1], t * n - i),
      dir = path[i + 1].map((v, q) => v - path[i][q]);
    k.at(...p, 0, Math.atan2(-dir[0], -dir[2]), 0, () => k.box(list[0][0] * 2 + 0.012, tall + 0.014, 0.02, s.gun, 0.003));
  }
  void to;
}
// A bottle in its straps: air, or what puts out a fire.
export function bottle(k, s, x, y, z, m, { r = 0.038, h = 0.2, lie = false } = {}) {
  k.at(x, y, z, 0, 0, lie ? HALF : 0, () => {
    k.cyl(r, r, h, m, 20, r * 0.33);
    k.at(0, h / 2 + 0.01, 0, () => k.cyl(r * 0.32, r * 0.38, 0.03, s.steel, 12));
    for (const q of [-0.28, 0.28]) k.at(0, q * h, 0, () => k.torus(r + 0.0015, 0.0035, s.gun, { seg: 22, tube: 6 }));
  });
}
// A frame along `pts` with a strip of gasket down the middle of its inner face, and a bolt every so often. `even`: the
// bolts keep one distance all the way round a ring of many short pieces, all along its outer edge.
export function framed(k, s, pts, o) {
  k.one(() => frame(k, s, pts, o));
}
function frame(k, s, pts, { w = 0.034, h = 0.045, m = s.frame, to = [0, 0.05, -0.1], bolts = 0.055, even = false, closed = false, gasket = true, r = 0.006 } = {}) {
  // (a slim bar that has bolts keeps enough of a flat for them)
  if (bolts) r = Math.min(r, w * 0.15);
  k.beam(pts, w, h, m, { to, r, closed });
  if (gasket) k.beam(pts, w * 0.4, 0.005, s.rubber, { to, r: 0.0018, off: h / 2 + 0.001, closed });
  if (!bolts) return;
  // Each bolt lies flat on the beam's inner face, half way between the gasket and the edge. The face turns from corner to
  // corner as the beam does (`beam`): towards `to`, and always square to the way the beam goes.
  const n = closed ? pts.length : pts.length - 1,
    sub = (p, q) => p.map((v, u) => v - q[u]),
    unit = v => { const g = Math.hypot(...v) || 1; return v.map(c => c / g); },
    square = (v, d) => { const g = v[0] * d[0] + v[1] * d[1] + v[2] * d[2]; return unit(v.map((c, u) => c - d[u] * g)); },
    way = i => unit(sub(pts[(i + 1) % pts.length], pts[i])),
    turn = i => {
      const before = i || closed ? way((i + pts.length - 1) % pts.length) : way(0),
        after = i < pts.length - 1 || closed ? way(i % pts.length) : before;
      return square(sub(to, pts[i]), unit(before.map((v, u) => v + after[u])));
    },
    head = even ? 0.0052 : Math.min(0.0038, w * 0.125),
    mid = pts[0].map((_, u) => pts.reduce((g, p) => g + p[u] / pts.length, 0));
  let next = bolts / 2;
  for (let i = 0; i < n; i++) {
    const a = pts[i],
      j1 = (i + 1) % pts.length,
      b = pts[j1],
      l = Math.hypot(...sub(b, a)),
      c = even ? Math.max(0, Math.ceil((l - next) / bolts)) : Math.max(1, Math.round(l / bolts)),
      dir = way(i),
      [y0, y1] = [turn(i), turn(j1)];
    for (let j = 0; j < c; j++) {
      const t = even ? (next + j * bolts) / l : (j + 0.5) / c,
        y = square(lerp(y0, y1, t), dir),
        side = [dir[1] * y[2] - dir[2] * y[1], dir[2] * y[0] - dir[0] * y[2], dir[0] * y[1] - dir[1] * y[0]],
        p = lerp(a, b, t),
        lane = even ? Math.sign(p.reduce((g, v, u) => g + (v - mid[u]) * side[u], 0)) : j % 2 ? 1 : -1,
        q = p.map((v, u) => v + y[u] * (h / 2 + 0.0004) + side[u] * w * 0.335 * lane);
      k.bolts(q, q, 1, head, s.steel, y);
    }
    if (even) next += c * bolts - l;
  }
}
// The brow of the dash: a padded roll over the screens, and the deck from it to the foot of the windscreen `far`
// ([half its width, y, z]).
export function brow(k, s, { half = 0.43, lip = -0.0715, z = -0.505, back = 0.025, far, m = s.roll, deck = s.roll, thick = 0.032 }) {
  k.beam([[-half, lip - 0.013, z - back], [-half * 0.58, lip - 0.008, z - 0.012], [half * 0.58, lip - 0.008, z - 0.012], [half, lip - 0.013, z - back]], thick, 0.015, m, { to: [0, 2, z], r: 0.005 });
  if (far) wall(k, [[-half, lip - 0.006, z - back], [half, lip - 0.006, z - back], [far[0], far[1], far[2]], [-far[0], far[1], far[2]]], deck, [0, 1, 0]);
}
// How high a row of switches `h` tall may stand at most (not over `y`), so that the view's lower edge cuts none of them: he sees
// them when he looks down.
export function under(y, z, tilt, h) {
  const c = Math.cos(tilt),
    s = Math.sin(tilt);
  for (const [u, v] of [[h / 2 + 0.003, 0.004], [0.02, 0.027]]) y = Math.min(y, (z + s * u + c * v) * (VIEW + 0.004) - (c * u - s * v));
  return y;
}
// The face of the dash behind three screens, and the row of switches under them.
export function dashFace(k, s, { w = 0.27, y = -0.09, z = -0.565, low = -0.3, row = null, rowW = 0.5, rowY = -0.2555 } = {}) {
  rowY = under(rowY, -0.499, -0.42, 0.046);
  wall(k, [[-w, y, z], [w, y, z], [w, low, z + 0.02], [-w, low, z + 0.02]], s.dark);
  // (the row under them stands forward, as low as the view from the seat ends: he looks down to it)
  if (row) k.at(0, rowY, -0.499, -0.42, 0, 0, () => board(k, s, rowW, 0.046, [[1, row]], { pad: 0.2, dots: 32, body: 0.02 }));
  const W = w + 0.005,
    A = [W, rowY - 0.02, -0.502],
    B = [W, low - 0.03, -0.56],
    back = ([x, , r], y) => [x, y, Math.min(r, z) - 0.02],
    m = ([x, ...r]) => [-x, ...r];
  // (a shelf with a front, two ends and an underside)
  wall(k, [m(A), A, B, m(B)], s.tub);
  wall(k, [m(A), A, back(A, A[1]), m(back(A, A[1]))], s.tub, [0, 9, 0]);
  wall(k, [m(B), B, back(B, B[1]), m(back(B, B[1]))], s.dark, [0, -9, 0]);
  k.both(e => wall(k, [A, B, back(B, B[1]), back(A, A[1])].map(p => (e > 0 ? p : m(p))), s.tub, [e * 9, -0.3, -0.5]));
}
// The targeting computer's housing, square or round, facing the pilot from `x`; `arm`: the points of what holds it.
export function sight(k, s, { x = -0.286, y = -0.03, z = -0.5, round = false, m = s.shell, trim = s.dark, grips = false, arm = null, armR = 0.0085 } = {}) {
  const e = Math.sign(x);
  // (all of its screen is over the padding before it)
  if (k.lip) y = Math.max(y, (k.lip(Math.abs(x)) + 0.0095) * -(z - 0.012) + 0.05);
  // (what holds it starts in the socket at its back)
  if (arm) arm = [[x + e * Math.sin(0.48) * 0.07, y - 0.004, z - Math.cos(0.48) * 0.07], ...arm.slice(1)];
  k.at(x, y, z, -0.06, -e * 0.48, 0, () => {
    if (round) {
      k.scopeScreen(0.098, true);
      k.at(0, 0, -0.026, HALF, 0, 0, () => k.lathe([[0, -0.034], [0.03, -0.034], [0.05, -0.012], [0.057, -0.006], [0.057, 0.036], [0.053, 0.04], [0.049, 0.04], [0.049, 0.026]], m, { seg: 64, sharp: 0.8 }));
      for (let i = 0; i < 8; i++) k.at(Math.cos((i + 0.5) * (HALF / 2)) * 0.053, Math.sin((i + 0.5) * (HALF / 2)) * 0.053, 0.0142, () => k.bolt(0.0024, s.steel));
      k.at(0, 0.058, -0.01, () => k.box(0.05, 0.006, 0.044, trim, 0.002));
    } else {
      k.scopeScreen(0.097);
      k.at(0, 0, -0.03, () => k.box(0.114, 0.114, 0.054, m, 0.009, { no: '+z' }));
      for (const q of [-1, 1]) {
        k.at(q * 0.0528, 0, 0.003, () => k.box(0.0085, 0.114, 0.02, trim, 0.0025));
        k.at(0, q * 0.0528, 0.003, () => k.box(0.098, 0.0085, 0.02, trim, 0.0025));
      }
      k.at(0, 0.059, 0.008, () => k.box(0.118, 0.005, 0.042, trim, 0.0018));
      k.both(q => k.both(j => k.at(q * 0.0528, j * 0.0528, 0.0132, () => k.bolt(0.0026, s.steel))));
    }
    if (grips) k.both(q => k.at(q * 0.0575, 0, -0.012, 0, q * HALF, HALF, () => k.grab(0.07, 0.014, 0.0045, s.steel, s.gun)));
    k.at(0, 0, -0.07, HALF, 0, 0, () => k.cyl(0.02, 0.016, 0.03, s.gun, 14));
  });
  if (arm) {
    k.tube(arm, armR, s.steel, { straight: true });
    for (const p of arm.slice(1, -1)) k.at(...p, () => k.ball(armR * 1.9, s.gun, { seg: 14 }));
    const p = arm[arm.length - 1];
    k.at(...p, () => k.box(0.034, 0.032, 0.05, s.gun, 0.005));
  }
}
const EJECT = paint(0x2a2b2d, 0.55);
// Handles that fire the seat, striped, by the thighs.
export function eject(k, x = 0.115, y = -0.585, z = -0.125, m = paint(0xc79a1e, 0.5)) {
  k.both(e => k.at(e * x, y, z, () => {
    k.tube([[-0.028, 0, 0], [-0.03, 0.045, -0.012], [0, 0.062, -0.018], [0.03, 0.045, -0.012], [0.028, 0, 0]], 0.0065, m);
    // (their box, on the front of the seat's frame)
    k.at(0, -0.043, 0.004, () => k.box(0.078, 0.094, 0.024, EJECT, 0.003));
  }));
}
// The plate the three screens are set in, `outline` round them ([x, y]; no closer than 9 mm to a screen), a bolt on each
// long side.
export function casting(k, s, outline, { m = s.shell, z = -0.52, deep = 0.05, holes = true, r = 0.0035 } = {}) {
  const hole = (x0, x1) => [[x0, -0.2225], [x1, -0.2225], [x1, -0.0965], [x0, -0.0965]];
  k.at(0, 0, z, () => {
    // (the bars between the screens are a centimetre wide: with their edges rounded any more, two holes would meet)
    k.prism(outline, deep, m, Math.min(r, 0.004), { holes: holes ? [hole(-0.2425, -0.0885), hole(-0.0795, 0.0795), hole(0.0885, 0.2425)] : [] });
    outline.forEach(([x, y], i) => {
      const [a, b] = outline[(i + 1) % outline.length];
      if (Math.hypot(a - x, b - y) > 0.06) k.at((x + a) / 2 * 0.965, (y + b) / 2 + (y + b < -0.3 ? 0.011 : Math.abs(x + a) < 0.1 ? -0.0048 : -0.009), 0.0005, () => k.bolt(Math.abs(x + a) < 0.1 && y + b > -0.3 ? 0.003 : 0.0042, s.steel));
    });
  });
}
// The warnings that must be seen without looking down, in a strip on the front of the hood, over the screens, in view from
// every seat: a lock, a missile coming, guns too hot. `list` as a board's signs; `split`: half of them to each side; `step`
// from one to the next.
export const WARNINGS = [['LOCK', 'bad', 'lock'], ['MISSILE', 'bad', 'warn'], ['HEAT', 'on', 'heat']];
export function caution(k, s, list = WARNINGS, { x = 0, y = -0.0825, z = -0.486, w = 0.044, h = 0.0115, split = 0, step = w + 0.003, m = s.dark } = {}) {
  // (and nowhere else: board)
  k.said = [...(k.said || []), ...list.map(q => q[2])];
  const n = list.length,
    // (its place is the front of the hood: clear of the screens under it, whose tops he sees 10.6 degrees down)
    low = 0.1885 * (-z - 0.0065) - h / 2 - 0.0024,
    at = i => (split ? (i < n / 2 ? -split - (n / 2 - i - 0.5) * step : split + (i - n / 2 + 0.5) * step) : x + (i - (n - 1) / 2) * step);
  list.forEach(([label, color, name], i) => k.at(at(i), Math.max(y, -low), z, -0.1, 0, 0, () => {
    k.at(0, 0, -0.012, () => k.box(w + 0.004, h + 0.004, 0.036, m, 0.002));
    k.at(0, 0, 0.0065, () => k.sign(label, w, h, (s.lit || LIT)[color] ?? color, name, { size: 0.68 }));
  }));
}
// The wall behind the seat, `half` wide from the floor up to `y`, and what may be hung on it.
export function bulkhead(k, s, { half = 0.56, y = -0.01, fy = -0.83, z = 0.485, m = s.tub } = {}) {
  wall(k, [[-half, y, z], [half, y, z], [half, fy, z], [-half, fy, z]], m);
}
// Skin outside, between two lines of points, turned to face away from `from`.
export function skin(k, a, b, m, from, o = { cell: 0.25 }) {
  for (let i = 0; i < a.length - 1; i++) {
    const c = [0, 1, 2].map(q => (a[i][q] + a[i + 1][q] + b[i][q] + b[i + 1][q]) / 4),
      f = typeof from === 'function' ? from(c) : from;
    wall(k, [a[i], a[i + 1], b[i + 1], b[i]], m, c.map((v, q) => v + (v - f[q]) * 9), o);
  }
}
// A long body outside, such as a nose: `rows` [z, half width, top, bottom, how much of it is flat on top].
export function nose(k, rows, m, pick = null) {
  const ring = ([z, w, t, b, q = 0.55]) => [[-w * q, t, z], [w * q, t, z], [w, t - (t - b) * 0.45, z], [w * 0.7, b, z], [-w * 0.7, b, z], [-w, t - (t - b) * 0.45, z]];
  const R = rows.map(ring);
  for (let i = 0; i < R.length - 1; i++)
    for (let j = 0; j < 6; j++) {
      const q = (j + 1) % 6,
        pts = [R[i][j], R[i][q], R[i + 1][q], R[i + 1][j]],
        c = [0, 1, 2].map(u => pts.reduce((a, p) => a + p[u] / 4, 0)),
        y = (rows[i][2] + rows[i][3]) / 2;
      wall(k, pts, pick?.(i, j) || m, [c[0] * 9, (c[1] - y) * 9 + y, c[2]], { cell: 0.2 });
    }
}
// A round pod, engine or barrel lying along z, its front at `z`: `pts` [radius, how far back].
export function pod(k, x, y, z, pts, m, seg = 24) {
  k.at(x, y, z, HALF, 0, 0, () => k.lathe(pts, m, { seg }));
}
// A flat plate of any outline, laid level: `plan` [x, z] in order round it.
export function slab(k, plan, y, thick, m) {
  const area = plan.reduce((a, p, i) => a + p[0] * plan[(i + 1) % plan.length][1] - plan[(i + 1) % plan.length][0] * p[1], 0),
    s = (area < 0 ? plan : plan.slice().reverse()).map(p => [p[0], -p[1]]);
  // (its wear in two or three great patches: at a hand's size, repeated over a whole wing, it would show as a chequer)
  const [lo, hi] = [Math.min, Math.max].map(f => [0, 1].map(i => f(...s.map(p => p[i])))),
    f = Math.min(ACROSS, 2.3 / Math.max(hi[0] - lo[0], hi[1] - lo[1]));
  k.at(0, y + thick / 2, 0, -HALF, 0, 0, () => k.prism(s, thick, m, 0.012, { back: true, uv: (u, v) => [(u * 0.94 + v * 0.34) * f, (v * 0.94 - u * 0.34) * f] }));
}

// ---------------------------------------------------------------- a canopy, and a cabin for one

// The cast corner that bars end in at `p`: a block `r` across, square to the one that goes to `along` and to `to`.
export function corner(k, p, along, to, r, m) {
  const unit = v => v.map(x => x / (Math.hypot(...v) || 1)),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    z = unit(to.map((v, i) => v - p[i])),
    y = unit(cross(z, unit(along.map((v, i) => v - p[i])))),
    x = cross(y, z),
    at = (a, b) => p.map((v, i) => v + (x[i] * a + y[i] * b) * r);
  k.on([at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5)], () => k.box(r, r, r, m, r * 0.2));
}

// The shoe a bar stands in where it ends on another: from the middle of that one, `p`, up the bar towards `along`, `long` far.
// `on`: that other bar, [corners, which of them, its width, its height, what it faces]; the shoe's face stands clear of its.
function shoe(k, s, p, along, to, long, wide, deep, on) {
  const unit = v => v.map(x => x / (Math.hypot(...v) || 1)),
    cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
    y = unit(along.map((v, i) => v - p[i])),
    x = unit(cross(y, unit(to.map((v, i) => v - p[i])))),
    at = (a, b) => p.map((v, i) => v + (x[i] * a * wide) / 2 + y[i] * b),
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    z = cross(x, y);
  // (a bar that bends here, or leans another way than the shoe, would come out through its face)
  let up = deep / 2;
  const [pts, u, W, H, face] = on;
  for (const w of [pts[(u + 1) % pts.length], pts[(u + pts.length - 1) % pts.length]]) {
    const d = unit(w.map((v, i) => v - pts[u][i])),
      a = unit(cross(d, unit(face.map((v, i) => v - pts[u][i])))),
      n = cross(a, d);
    for (let i = 0; i <= 8; i++) for (const t of [-1, -0.5, 0, 0.5, 1]) {
      const q = pts[u].map((v, j) => v - p[j] + d[j] * i * 0.01 + a[j] * t * (W / 2) + n[j] * (H / 2));
      if (Math.abs(dot(q, x)) < wide / 2 && dot(q, y) > 0 && dot(q, y) < long) up = Math.max(up, dot(q, z) + 0.003);
    }
  }
  up = Math.min(up, deep / 2 + 0.022);
  k.on([at(-1, 0), at(1, 0), at(1, long), at(-1, long)], () => {
    k.at(0, 0, (up - deep / 2) / 2, () => k.box(wide, long, up + deep / 2, s.frame, 0.006));
    for (const e of [-1, 1]) k.at(e * (wide / 2 - 0.009), long / 2 - 0.011, up, () => k.bolt(0.0036, s.steel));
  });
}

// A point well in front of the middle of a flat outline, on the pilot's side of it.
const inward = pts => {
  const c = [0, 1, 2].map(i => pts.reduce((q, p) => q + p[i], 0) / pts.length),
    [u, v] = [1, 2].map(i => pts[i].map((q, j) => q - pts[0][j])),
    n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]],
    f = (n[0] * c[0] + n[1] * c[1] + n[2] * c[2] > 0 ? -9 : 9) / Math.hypot(...n);
  return c.map((q, i) => q + n[i] * f);
};
// A canopy from its corners: `at` { name: [x, y, z] } for the right side. A bar, a pane or a skin is a list of names; '-a'
// is the left side's `a`. One named without the left side is made on both; one with a '-' in it, or on the middle line, once.
//   bars: [names, wide, deep, { bolts, gasket, m, r, square }] (square: its sides stand straight up from its pane)   panes: names in order round it   skins: [names, material]
export function cage(k, s, at, { bars = [], panes = [], skins = [], to = [0, 0.05, -0.1], w = 0.032, h = 0.044, bolts = 0.075 }) {
  const P = (n, e) => (n[0] === '-' ? [-at[n.slice(1)][0], ...at[n.slice(1)].slice(1)] : [at[n][0] * e, at[n][1], at[n][2]]),
    sides = names => (names.some(n => n[0] === '-') || names.every(n => !at[n][0]) ? [1] : [1, -1]);
  // A bar that others end on is a little deeper than they are, so that they are let into it. Where bars only end, and none
  // goes through, a cast corner holds them.
  const run = bars.flatMap(([names, W = w, H = h, o = {}]) => sides(names).map(e => ({ pts: names.map(n => P(n, e)), W, H, o }))),
    same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 1e-6,
    corners = [];
  for (const b of run) {
    if (b.o.closed) continue;
    for (const p of [b.pts[0], b.pts[b.pts.length - 1]]) {
      const by = run.filter(q => q !== b && q.pts.some((v, i) => same(v, p) && (q.o.closed || (i && i < q.pts.length - 1))));
      for (const q of by) q.deep = Math.max(q.deep || 0, b.H + 0.01), (q.wide = Math.max(q.wide || 0, b.W * 1.1));
      if (!by.length && !corners.some(c => same(c.p, p))) corners.push({ p, all: run.filter(q => q.pts.some(v => same(v, p))) });
    }
  }
  // (a bar stops inside the one it ends on: one that went on to its middle would come out past its face)
  const ends = b => {
    if (b.o.closed) return b.pts;
    const n = b.pts.length - 1,
      l = b.pts.slice();
    for (const [i, j] of [[0, 1], [n, n - 1]]) {
      const on = run.filter(q => q !== b && q.pts.some((v, u) => same(v, b.pts[i]) && (q.o.closed || (u && u < q.pts.length - 1)))),
        d = Math.hypot(...b.pts[i].map((v, u) => v - b.pts[j][u]));
      if (on.length) l[i] = lerp(b.pts[i], b.pts[j], Math.min(0.2, (Math.min(...on.map(q => Math.max(q.W, q.wide || 0))) * 0.34) / d));
    }
    return l;
  };
  for (const b of run) b.cut = ends(b);
  for (const { cut: pts, W, H, o, deep = 0, wide = 0 } of run) framed(k, s, pts, { w: Math.max(W, wide), h: Math.max(H, deep), to: o.square ? inward(pts) : to, bolts, ...o });
  // each end in a shoe that takes its rubber too
  for (const b of run) {
    const n = b.pts.length - 1;
    if (!b.o.closed) for (const [i, j] of [[0, 1], [n, n - 1]]) {
      const [p, a] = [b.pts[i], b.pts[j]],
        on = run.filter(q => q !== b && q.pts.some((v, u) => same(v, p) && (q.o.closed || (u && u < q.pts.length - 1)))).sort((u, v) => v.W - u.W)[0];
      if (!on || b.o.shoe === false) continue;
      const u = on.pts.findIndex(v => same(v, p)),
        o = on.pts[(u + 1) % on.pts.length],
        [d, f] = [a, o].map(q => q.map((v, t) => v - p[t])),
        c = Math.abs(d.reduce((q, v, t) => q + v * f[t], 0)) / (Math.hypot(...d) * Math.hypot(...f)),
        [W, H] = [Math.max(on.W, on.wide || 0), Math.max(on.H, on.deep || 0, b.H)],
        off = (W * 0.3) / Math.hypot(...d);
      shoe(k, s, lerp(p, a, -off), a, to, W * 0.3 + (W * 0.5) / Math.max(0.6, Math.sqrt(1 - c * c)) + 0.02, Math.max(b.W, b.wide || 0) + 0.016, H + 0.014, [on.pts, u, W, Math.max(on.H, on.deep || 0), on.o.square ? inward(on.pts) : to]);
    }
  }
  for (const { p, all } of corners) {
    const q = all.reduce((a, b) => (b.W * b.H > a.W * a.H ? b : a)),
      r = Math.max(...all.map(b => Math.hypot(Math.max(b.W, b.wide || 0), Math.max(b.H, b.deep || 0)))) + 0.002,
      i = q.pts.findIndex(v => same(v, p)),
      o = q.pts[i ? i - 1 : i + 1];
    corner(k, p, o, to, r, q.o.m || s.frame);
  }
  for (const names of panes) for (const e of sides(names)) {
    const q = names.map(n => P(n, e));
    pane(k, ...(q.length === 3 ? [...q, q[2]] : q));
  }
  // (the back wall stands a hair behind the tub's, or in one plane the two would flicker: the other walls go on to it)
  const rear = new Set(skins.map(([names]) => names.map(n => P(n, 1)[2])).filter(z => z[0] > 0.4 && z.every(v => v === z[0])).map(z => z[0]));
  for (const [names, m = s.tub, o = {}] of skins) for (const e of sides(names)) {
    const q = names.map(n => P(n, e)).map(([x, y, z]) => [x, y, rear.has(z) ? z + 0.005 : z]);
    wall(k, q.length === 3 ? [...q, q[2]] : q, m, to, o);
  }
}
// The deck over the dash, out to the sill on both sides and on to the foot of the windscreen, and its padded lip. `line`:
// the lip's own shape, [x, y] from the middle to the right end (the other half is its mirror); without one it is level.
export function deck(k, s, sill, { z = -0.53, y = -0.077, m = s.roll, roll = s.roll, thick = 0.032, tall = 0.015, dip = 0.022, bulge = 0.013, line = null, rail = null, wide = 0.045, socket = null, drop = 0.018, r = 0.005 } = {}) {
  const f = sill[0],
    a = along(sill, z)[0] - 0.012,
    lip = z + 0.025;
  // (a second skin under it: no slit along its edges is open to the outside)
  wall(k, [[-a - 0.03, y - 0.06, z - 0.05], [a + 0.03, y - 0.06, z - 0.05], [f[0], f[1] - dip - 0.006, f[2]], [-f[0], f[1] - dip - 0.006, f[2]]], s.dark, [0, 1, 0]);
  wall(k, [[-f[0], f[1] - dip - 0.01, f[2]], [f[0], f[1] - dip - 0.01, f[2]], [f[0], f[1] + 0.002, f[2]], [-f[0], f[1] + 0.002, f[2]]], s.dark, [0, 0, 0]);
  // (how high it stands before the targeting computer, as he sees it: sight)
  k.lip = x => {
    // (all the way under it: from its inner edge on)
    const up = u => {
        const i = line.findIndex(([v]) => v >= u);
        return i < 0 ? line[line.length - 1][1] : i ? lerp(line[i - 1], line[i], (u - line[i - 1][0]) / (line[i][0] - line[i - 1][0] || 1))[1] : line[0][1];
      },
      h = line ? Math.max(...[-0.07, -0.056, -0.042, -0.028, -0.014, 0].map(d => up(x + d))) : y - 0.002;
    return (h + tall / 2) / -(lip + thick / 2 - bulge * (line ? 1 - x / line[line.length - 1][0] : 1));
  };
  if (line) {
    const [ex, ey] = line[line.length - 1],
      half = [...line.slice(line[0][0] ? 0 : 1).map(([u, v]) => [-u, v]).reverse(), ...line];
    // (its two ends turn down, behind the plate the screens are in)
    const tuck = e => [[e * (ex + 0.017), ey - 0.012, lip - 0.028], [e * (ex + 0.028), ey - 0.03, lip - 0.066]];
    k.beam([...tuck(-1).reverse(), ...half.map(([u, v]) => [u, v, lip - bulge * (1 - Math.abs(u) / ex)]), ...tuck(1)], thick, tall, roll, { to: [0, 2, lip], r });
    const far = ([u]) => [(u / ex) * f[0], f[1] - dip, f[2]];
    for (let i = 0; i < half.length - 1; i++) wall(k, [[half[i][0], half[i][1], z], [half[i + 1][0], half[i + 1][1], z], far(half[i + 1]), far(half[i])], m, [0, 1, 0]);
    k.both(e => {
      const low = drop - 0.018;
      wall(k, [[e * ex, ey, z], [e * (a + 0.008), along(sill, z)[1] - 0.004 - low, z], [e * f[0], f[1] - low, f[2]], [e * f[0], f[1] - dip, f[2]]], s.tub, [0, 0.1, 0]);
      // (under a frame that stands over it its edge needs no bead)
      if (low) k.sheets.pop();
      // (its edge from the hood's end out to the side: a rail that runs into the wall, `drop` under the sill)
      k.beam([[e * (rail ?? Math.max(ex + 0.004, 0.258)), Math.min(ey - 0.022, -0.116), z - 0.012], [e * (a + wide), along(sill, z)[1] - drop, z - 0.012]], 0.034, 0.03, s.tub, { to: [0, 2, z], r: 0.006 });
      // (`socket`: how far out the wall is there, where the rail goes into a block on it)
      if (socket) k.at(e * socket, lerp([Math.min(ey - 0.022, -0.116)], [along(sill, z)[1] - drop], (socket - ex) / (a + wide - ex))[0], z - 0.012, () => k.box(0.03, 0.05, 0.056, s.frame, 0.008));
    });
    return;
  }
  k.beam([[-a, y - 0.007, z], [-a * 0.58, y - 0.002, lip - bulge], [a * 0.58, y - 0.002, lip - bulge], [a, y - 0.007, z]], thick, 0.015, roll, { to: [0, 2, lip], r: 0.005 });
  // (each end in a shoe on the sill)
  k.both(e => k.at(e * (a - 0.002), y - 0.008, z + 0.002, () => k.box(0.05, 0.032, thick + 0.022, s.frame, 0.006)));
  wall(k, [[-a, y, z], [a, y, z], [f[0], f[1] - dip, f[2]], [-f[0], f[1] - dip, f[2]]], m, [0, 1, 0]);
  // (what is left between the lip and the sill)
  k.both(e => wall(k, [[e * a, y, z], [e * (a + 0.008), along(sill, z)[1] - 0.004, z], [e * f[0], f[1], f[2]], [e * f[0], f[1] - dip, f[2]]], s.tub, [0, 0.1, 0]));
}
// Panels along the consoles' tops: `list` [z of the middle, how long, rows], `x` the middle, `w` wide, turned `tilt` to the pilot.
export function shelf(k, s, x, w, y, list, { tilt = 0, dots = 22, body = 0.012 } = {}) {
  const e = Math.sign(x);
  // (`brow`: its far end is under the panels by the screens, so its printing starts nearer to him)
  for (const [z, l, rows, o = {}] of list) k.at(x, y + body / 2 + 0.004 + Math.abs(Math.sin(tilt)) * w * 0.5, z, 0, 0, e * tilt, () => k.at(0, 0, 0, -HALF, 0, 0, () => board(k, s, w, l, rows, { dots, body, brow: Math.min(2.2, Math.max(0, (l / 2 - z - 0.515) * 100)), ...o })));
}
// A panel on the wall under the sill, lying along it: `drop` its middle's height under the sill, `side` 1 or -1. `lean`: the tub's.
export function onWall(k, s, sill, side, z, drop, w, h, rows, { lean = 0.02, dots = 24, body = 0.014 } = {}) {
  const a = along(sill, z - w / 2),
    b = along(sill, z + w / 2),
    m = along(sill, z);
  k.at(side * ((a[0] + b[0]) / 2 - 0.012 + lean * 0.3 - Math.max(0, m[0] - (a[0] + b[0]) / 2) * 0.4), m[1] - drop, z, 0, -side * (HALF - Math.atan2(b[0] - a[0], w)), 0, () => k.at(0, 0, 0, -Math.atan2(lean, 0.2), 0, -side * Math.atan2(b[1] - a[1], w), () => board(k, s, w, h, rows, { dots, body })));
}
// A panel each side of the screens, turned to the pilot.
// `cut`: the outline of its housing, [x, y] about its middle, x to the outside.
export function cheek(k, s, x, y, z, w, h, rows, { turn = 0.62, tip = -0.12, body = 0.028, dots = 27, cut = null, m = s.shell, foot = null, edge = 'blank' } = {}) {
  const e = Math.sign(x),
    line = cut && (e > 0 ? cut : cut.map(([u, v]) => [-u, v]).reverse()),
    shape = line && (d => k.at(0, 0, d / 2, () => k.prism(line, d, m, 0.004)));
  k.at(x, y, z, tip, -e * turn, 0, () => board(k, s, w, h, rows, { dots, body, shape, foot: e < 0 ? foot : null, edge: e < 0 ? edge : 'blank' }));
}
// A hose from a socket up the wall to a mask on its hook.
export function mask(k, s, from, x, z, { m = s.rubber } = {}) {
  const e = Math.sign(x);
  k.tube([from, [from[0] + e * 0.005, from[1] + 0.06, from[2] + 0.01], [x, from[1] + 0.09, (from[2] + z) / 2], [x, from[1] + 0.1, z - 0.06], [x - e * 0.012, from[1] + 0.085, z]], 0.0125, m, { ribs: 115 });
  k.at(...from, () => k.cyl(0.02, 0.017, 0.018, s.steel, 14));
  k.at(x - e * 0.024, from[1] + 0.085, z + 0.03, 0.2, e * 0.5, 0, () => {
    k.pad(0.07, 0.085, 0.06, s.rubber, 0.6);
    k.at(0, -0.005, -0.03, () => k.cyl(0.016, 0.02, 0.02, s.gun, 12));
    k.strap([[-0.031, 0.012, 0.0], [-0.036, 0.05, 0.026], [0, 0.072, 0.04], [0.036, 0.05, 0.026], [0.031, 0.012, 0.0]], 0.018, s.web, [0, 9, 0.2]);
  });
}
// The catch of the canopy on the sill: a claw on its pin, and the lever that throws it.
export function latch(k, s, x, y, z, { m = s.trim } = {}) {
  const e = Math.sign(x);
  k.at(x, y, z, () => {
    k.at(e * 0.012, 0, 0, () => k.box(0.044, 0.05, 0.11, s.gun, 0.004));
    k.both(q => k.at(-e * 0.0105, -0.014, q * 0.043, 0, -e * HALF, 0, () => k.bolt(0.0045, s.steel)));
    k.at(-e * 0.014, 0.012, -0.028, 0, 0, HALF, () => k.cyl(0.013, 0.013, 0.016, s.steel, 14));
    k.beam([[-e * 0.02, 0.012, -0.028], [-e * 0.024, 0.006, 0.02], [-e * 0.036, -0.004, 0.052]], 0.013, 0.009, m, { to: [-e * 9, 0, 0], r: 0.003 });
  });
}
// A panel's rows without the lights of the lamps `said`.
export const unsaid = (rows, said) =>
  rows
    .map(([share, cells]) => [share, cells.map(c => (c[1] === 'signs' ? [c[0], 'signs', c[2].filter(q => !said.includes(q[2])), ...c.slice(3)] : c)).filter(c => c[1] !== 'signs' || c[2].length)])
    .filter(r => r[1].length);
// What a cabin for one mostly has, each part as the craft's own list says (null: it has none).
export function onePilot(k, s, { sill, plate = null, warn = {}, lip = {}, face = {}, bays = [[-0.163, -0.1625, -0.538, 0.13, 0], [0, -0.1625, -0.547, 0, 1], [0.163, -0.1625, -0.538, -0.13, 2]], bezel = {}, left, right, cheeks = {}, look = {}, floor = {}, rib = {}, shelves = {}, onLeft = [], onRight = [], fly = {}, feet = [0.105, -0.7, -0.93], sit = {}, back = {}, pull = true, skirts = null }) {
  deck(k, s, sill, lip);
  dashFace(k, s, face);
  screens(k, s, bays, bezel);
  if (plate) casting(k, s, plate.line, plate);
  if (warn) caution(k, s, warn.list, warn);
  const c = { x: 0.332, y: -0.172, z: -0.475, w: 0.15, h: 0.165, ...cheeks };
  if (left) cheek(k, s, -c.x, c.y, c.z, c.w, c.h, left, c);
  if (right) cheek(k, s, c.x, c.y, c.z, c.w, c.h, right, c);
  if (look) sight(k, s, look);
  tub(k, s, { sill, ...floor });
  if (rib) ribs(k, s, { sill, lean: floor.lean, cy: floor.cy, zs: [-0.45, -0.17, 0.12], ...rib });
  const h = { x: 0.36, w: 0.17, y: floor.cy ?? -0.325, tilt: 0.05, ...shelves };
  shelf(k, s, -h.x, h.w, h.y, onLeft, h);
  shelf(k, s, h.x, h.w, h.y, onRight, h);
  if (fly) stick(k, fly.at || [0, -0.825, -0.34], fly.tall || 0.43, s, fly.make || (() => grip(k, s)), fly.lean);
  if (feet) pedals(k, ...feet, s);
  if (sit) seat(k, s, { foot: floor.fy ?? -0.83, ...sit });
  if (pull) eject(k);
  if (skirts) k.both(e => skirt(k, s, e * ((floor.inner ?? 0.265) - 0.012), skirts[e < 0 ? 0 : 1], floor));
  if (back) bulkhead(k, s, { y: -0.04, z: 0.49, half: along(sill, 0.49)[0] + 0.06, ...back });
}
// A plate with a row of round holes cut to save weight, its rims rolled: `w` long by `h`, `n` holes, facing z.
export function holed(k, s, w, h, n, m = s.shell, d = 0.006) {
  const r = Math.min(h * 0.33, (w / n) * 0.36),
    c = 0.006,
    hole = i => Array.from({ length: 16 }, (_, q) => [-w / 2 + ((i + 0.5) * w) / n + Math.cos((q / 16) * Math.PI * 2) * r, Math.sin((q / 16) * Math.PI * 2) * r]);
  k.prism([[-w / 2 + c, -h / 2], [w / 2 - c, -h / 2], [w / 2, -h / 2 + c], [w / 2, h / 2 - c], [w / 2 - c, h / 2], [-w / 2 + c, h / 2], [-w / 2, h / 2 - c], [-w / 2, -h / 2 + c]], d, m, 0.002, { holes: Array.from({ length: n }, (_, i) => hole(i)), back: true });
  for (let i = 0; i < n; i++) k.at(-w / 2 + ((i + 0.5) * w) / n, 0, 0.001, HALF, 0, 0, () => k.torus(r, 0.0022, m, { seg: 20, tube: 6 }));
}
// Padding buttoned over a wall: `quad` its corners in order from the lower left as the pilot sees it, `nx` by `ny` cushions,
// a stud where four meet. `m` the cloth, `stud` null for none; `make(k, w, h)`: something else than a cushion in each place; `fine`:
// how many flats a cushion's side is rounded in.
export function quilt(k, s, quad, nx, ny, { m = s.leather, d = 0.022, gap = 0.004, puff = 0.55, stud = s.steel, out = 0.004, make = null, fine = 7 } = {}) {
  k.on(quad, (kit, W, H) => {
    const w = W / nx,
      h = H / ny;
    for (let i = 0; i < nx; i++)
      for (let j = 0; j < ny; j++) {
        k.at(-W / 2 + (i + 0.5) * w, -H / 2 + (j + 0.5) * h, out, () => (make ? make(k, w - gap, h - gap, i, j) : k.pad(w - gap, h - gap, d, m, puff, fine)));
        if (stud && i && j) k.at(-W / 2 + i * w, -H / 2 + j * h, out + d * 0.3, HALF, 0, 0, () => k.lathe([[0.0075, 0], [0.0065, 0.003], [0, 0.0045]], stud, { seg: 14 }));
      }
  });
}
// The same corners for the left side as for the right one, still in order as the pilot sees them.
export const flip = (e, quad) => (e > 0 ? quad : [quad[1], quad[0], quad[3], quad[2]].map(([x, y, z]) => [-x, y, z]));
// The plates on a console's side that are unscrewed to get at what is in it: `names` of what is behind each.
export function skirt(k, s, x, names, { cy = -0.325, fy = -0.83, zf = -0.58, zb = 0.49 } = {}) {
  const e = Math.sign(x),
    l = (zb - zf - 0.1) / names.length,
    h = cy - fy - 0.13;
  names.forEach((name, i) => {
    const vent = i % 2;
    k.at(x, (cy + fy) / 2 + 0.01, zf + 0.05 + (i + 0.5) * l, 0, -e * HALF, 0, () =>
      k.at(0, 0, 0, -0.04, 0, 0, () => {
        k.panel(l - 0.03, h, p => {
          const W = p.w,
            H = p.h;
          p.face(css(hexOf(s.shell))).worn(W / 2, H * 0.3, 8, 10).seam([[1.2, 1.2], [W - 1.2, 1.2], [W - 1.2, H - 1.2], [1.2, H - 1.2], [1.2, 1.2]], 0.14);
          for (const x of [2.6, W - 2.6]) for (const y of [2.6, H - 2.6]) p.round(x, y, 0.75, { color: '#8d9094', high: 0.2, rough: 0.35, metal: 1 }).line([[x - 0.5, y - 0.2], [x + 0.5, y + 0.2]], 0.18, { color: '#1a1b1c', high: -0.3 });
          say(s, p, name, W / 2, H - 5, 1.3, s.ink, { lit: 0 });
          if (vent) p.vent(4, 3.6, W - 8, H * 0.42, 9);
          else p.hazard(4, 4.2, W - 8, 1);
        }, s.gun, { dots: 9 });
        if (!vent) k.at(0, -0.02, 0.004, () => k.grab(0.1, 0.026, 0.0055, s.steel, s.gun));
      })
    );
  });
}
const hexOf = m => m.c.reduce((a, v) => (a << 8) | Math.round(Math.min(1, v) ** (1 / 2.2) * 215), 0);
