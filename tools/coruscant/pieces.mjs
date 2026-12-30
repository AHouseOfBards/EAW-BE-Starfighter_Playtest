// The pieces Coruscant is built from. Roof height is z 0; a floor is 5.6 units, a rail 1.9, a door 3.9 (1.68 units are a metre).
import { rand } from './paint.mjs';
import { Shape } from './shape.mjs';

const FLOOR = 5.6,
  BAND = 1.9;
export const STREET = 26; // between two blocks of the low city
export const DEEP = -432; // the foot of every canyon wall
const tools = seed => {
  const r = rand(seed);
  return { r, any: (a, b) => a + (b - a) * r(), of: list => list[Math.floor(r() * list.length)], whole: (a, b) => a + Math.floor((b - a + 1) * r()) };
};

// One face of a building, `w` wide about x 0, looking to +y. `strips`: [width, kind, how far out] from left to right (their
// widths fill `w`); `cuts`: the heights where it steps, from the top down, and `steps`: how much further out each part is.
// What is behind y `back` is never seen. Gives back where its strips are, for what hangs on them.
function facade(s, t, { w, strips, cuts, steps, back = -30, lit = 1 }) {
  const { any, of, r, whole } = t,
    total = strips.reduce((a, e) => a + e[0], 0),
    at = [];
  let x = -w / 2;
  for (const [wide, kind, out] of strips) {
    const l = (wide * w) / total;
    at.push({ x0: x, x1: x + l, kind, out });
    x += l;
  }
  const spots = [];
  for (let c = 0; c + 1 < cuts.length; c++) {
    const [z1, z0] = [cuts[c], cuts[c + 1]],
      deep = k => (k < 0 || k >= at.length ? back : at[k].out + steps[c] - (at[k].kind === 'slot' ? 6 : 0));
    at.forEach((o, k) => {
      const { x0, x1, kind } = o,
        d = deep(k),
        u = Math.floor(any(0, 40)) * 4;
      // (its sides, as far as it stands out before the next)
      if (deep(k + 1) < d - 0.01) s.face(x1, deep(k + 1), x1, d, z0, z1, 'plate', any(0, 100));
      if (deep(k - 1) < d - 0.01) s.face(x0, d, x0, deep(k - 1), z0, z1, 'plate', any(0, 100));
      const front = (za, zb, row, y = d, uu = u) => s.face(x1, y, x0, y, za, zb, row, uu);
      if (kind === 'win' || kind === 'hall') {
        const style = whole(0, 3),
          IN = 0.8,
          n = Math.floor((z1 - z0) / FLOOR);
        let z = z1;
        const rest = z1 - z0 - n * FLOOR;
        if (rest > 0.05) front(z - rest, z, 'band');
        z -= rest;
        if (s.far) front(z0, z, 'far');
        for (let f = 0; f < n; f++, z -= FLOOR) {
          if (kind === 'hall' && f + 1 < n) {
            if (!s.far) front(z - 2 * FLOOR + 9.2, z, 'band');
            const uu = 8 * whole(0, 19);
            if (!s.far) front(z - 2 * FLOOR, z - 2 * FLOOR + 9.2, 'hall', d, uu);
            f++;
            z -= FLOOR;
            continue;
          }
          const v = r() * lit,
            much = v < 0.45 ? 0 : v < 0.8 ? 4 : 8,
            a = z - BAND,
            b = z - FLOOR,
            row = r() < 0.035 ? 'louvre' : 'win' + (style + much),
            uu = [4, 5, 3.2, 2][style] * whole(0, 30);
          if (s.far) continue;
          front(a, z, f % 6 === 5 ? 'sill' : 'band', d, uu);
          if (row === 'louvre') {
            front(b, a, 'louvre', d, uu);
            continue;
          }
          s.wall([[x1, d - IN, a], [x1, d - IN, b], [x0, d - IN, b], [x0, d - IN, a]], row, uu);
          // (the band's foot, the sill, and the ends)
          s.wall([[x1, d, a], [x1, d - IN, a], [x0, d - IN, a], [x0, d, a]], 'under', uu, 0, 0.12);
          s.wall([[x1, d - IN, b], [x1, d, b], [x0, d, b], [x0, d - IN, b]], 'edge', uu, 0, 0.6);
          s.wall([[x1, d, a], [x1, d, b], [x1, d - IN, b], [x1, d - IN, a]], 'edge', 0, 0, 1);
          s.wall([[x0, d - IN, a], [x0, d - IN, b], [x0, d, b], [x0, d, a]], 'edge', 0, 0, 1);
        }
        spots.push({ x0, x1, z0, z1, d, kind, c, k, n });
      } else if (kind === 'slot') {
        front(z0, z1, 'tech');
        // (pipes that run up it, and a line of light)
        const m = Math.max(1, Math.floor((x1 - x0) / 4));
        for (let q = 0; q < m; q++) if (r() < 0.75) s.pipe([[x0 + 2 + q * 4 + any(-0.5, 0.5), d + 1.6, z0], [x0 + 2 + q * 4, d + 1.6, z1]], any(0.5, 1.2), 6, 'edge', any(0, 100));
        if (r() < 0.6) s.wall([[x1 - 0.6, d + 0.2, z1], [x1 - 0.6, d + 0.2, z0], [x1 - 1.3, d + 0.2, z0], [x1 - 1.3, d + 0.2, z1]], 'edge');
        const X = (x0 + x1) / 2;
        if (r() < 0.55) up(s, X - 0.45, d + 2.8, 0.9, z0 + 6, z1 - 6);
        spots.push({ x0, x1, z0, z1, d, kind, c, k });
      } else {
        front(z0, z1, kind);
        spots.push({ x0, x1, z0, z1, d, kind, c, k });
      }
    });
    // the ledge between two parts: it covers the step
    if (c) {
      const out = Math.max(...at.map((_, k) => deep(k))) + 1.6,
        h = c % 2 ? 1.1 : 1.9;
      s.box(-w / 2 - 0.4, back, z1 - h, w / 2 + 0.4, out, z1 + 0.25, { side: 'edge', front: r() < 0.35 ? 'lamps' : 'edge', top: 'roof', under: 'under', skip: 's', u: any(0, 80) });
    }
  }
  return spots;
}
// A line of light up a wall: on a bar of its own, so its two sides are dark.
function up(s, x, y, w, z0, z1) {
  s.box(x - 0.3, y - 1, z0 - 0.4, x + w + 0.3, y, z1 + 0.4, { side: 'edge', top: 'edge', under: 'edge', skip: 's' });
  const r = 'line',
    n = Math.max(1, Math.round((z1 - z0) / 60));
  for (let k = 0; k < n; k++) {
    const [a, b] = [z1 - ((z1 - z0) * k) / n, z1 - ((z1 - z0) * (k + 1)) / n];
    // (its picture runs along the line)
    s.turnedWall([[x + w, y + 0.05, a], [x + w, y + 0.05, b], [x, y + 0.05, b], [x, y + 0.05, a]], r, 13 * k);
  }
}
// (a wall whose row runs down it)
Shape.prototype.turnedWall = function (c, row, u = 0) {
  const o = [c[3], c[0], c[1], c[2]];
  this.wall(o, row, u);
};

const rail = (s, x0, y0, x1, y1, z, h = 1.9, t = 0.3) => {
  // a low wall round three sides of something that stands out: its front and its two ends
  s.box(x0, y1 - t, z, x1, y1, z + h, { side: 'sill', top: 'edge' });
  s.box(x0, y0, z, x0 + t, y1 - t, z + h, { side: 'sill', top: 'edge', skip: 'ns' });
  s.box(x1 - t, y0, z, x1, y1 - t, z + h, { side: 'sill', top: 'edge', skip: 'ns' });
};
function balcony(s, t, x0, x1, d, z, out) {
  s.box(x0, d - 1, z - 0.7, x1, d + out, z, { side: 'edge', top: 'roof', under: 'under', skip: 's', u: t.any(0, 90) });
  rail(s, x0, d, x1, d + out, z);
  s.wall([[x1, d + 0.12, z + 5.2], [x1, d + 0.12, z], [x0, d + 0.12, z], [x0, d + 0.12, z + 5.2]], 'door', 16 * t.whole(0, 9) + 3, 0.19, 1);
}
// A landing deck: `w` wide, `l` out; its door, lamps along its edge, two braces under it.
function deck(s, t, x, d, z, w, l) {
  const [x0, x1] = [x - w / 2, x + w / 2];
  s.box(x0, d - 2, z - 2.4, x1, d + l, z, { side: 'edge', front: 'lamps', top: 'roof', under: 'under', skip: 's' });
  s.box(x0 + 3, d - 2, z - 4.6, x1 - 3, d + l - 5, z - 2.4, { side: 'under', top: null, under: 'under', skip: 's' });
  for (const a of [x0 + 5, x1 - 5]) s.pipe([[a, d - 1.5, z - l * 0.75], [a, d + l * 0.72, z - 4]], 0.9, 6);
  for (const [a, b] of [[x0, x0 + 0.5], [x1 - 0.5, x1]]) s.box(a, d, z, b, d + l * 0.55, z + 1.9, { side: 'sill', top: 'edge', skip: 's' });
  // (painted edges, by lamps)
  for (const a of [x0 + 1.2, x1 - 2]) s.light([[a, d + l - 1, z + 0.12], [a, d + l * 0.6, z + 0.12], [a + 0.8, d + l * 0.6, z + 0.12], [a + 0.8, d + l - 1, z + 0.12]], 'c0');
  const g = Math.min(w - 4, 28);
  s.box(x - g / 2, d - 1, z, x + g / 2, d + 1.4, z + 7.6, { side: 'edge', front: 'plate', top: 'roof', skip: 's' });
  s.wall([[x + g / 2 - 1, d + 1.5, z + 6.4], [x + g / 2 - 1, d + 1.5, z], [x - g / 2 + 1, d + 1.5, z], [x - g / 2 + 1, d + 1.5, z + 6.4]], 'door', 16 * t.whole(0, 9) + 3);
  s.box(x - g / 2, d + 1.4, z + 6.7, x + g / 2, d + 4.4, z + 7.6, { side: 'edge', top: 'roof', under: 'under', skip: 's' });
  // (a few crates by the door)
  for (let k = 0; k < 4; k++) {
    const a = x + (t.r() < 0.5 ? -1 : 1) * t.any(g / 2 + 1, w / 2 - 4),
      b = d + t.any(2, 7),
      q = t.any(1.4, 2.6);
    s.box(a, b, z, a + q * 1.3, b + q, z + q, { side: 'field', top: 'plate', u: t.any(0, 99) });
  }
}
function machines(s, t, x0, y0, x1, y1, z, n) {
  const { any, r } = t;
  for (let k = 0; k < n; k++) {
    const w = any(3, Math.min(14, (x1 - x0) / 2)),
      l = any(3, Math.min(14, (y1 - y0) / 2)),
      x = any(x0, x1 - w),
      y = any(y0, y1 - l),
      h = any(1.6, 7),
      e = r();
    if (e < 0.6) {
      s.box(x, y, z, x + w, y + l, z + h, { side: r() < 0.5 ? 'field' : 'louvre', top: 'roof', u: any(0, 99) });
      if (r() < 0.4) s.turned(x + w / 2, y + l / 2, [[z + h, Math.min(w, l) * 0.34], [z + h + 1.2, Math.min(w, l) * 0.34]], 10, 'edge', any(0, 99), 'louvre');
    } else if (e < 0.8) {
      const q = Math.min(w, l) * 0.4;
      s.turned(x + w / 2, y + l / 2, [[z, q], [z + h * 0.8, q], [z + h, q * 0.6]], 10, 'plate', any(0, 99));
    } else if (e < 0.92) s.pipe([[x, y, z], [x, y, z + 1.6], [Math.min(x1, x + any(10, 40)), y, z + 1.6], [Math.min(x1, x + any(10, 40)), y, z]], any(0.3, 0.9), 6);
    else s.pipe([[x, y, z], [x, y, z + any(9, 24)]], 0.22, 4);
  }
}

// ---- a building in the canyon's wall: its face at about y 0, its roof at `top`
export function front(seed, w, top, plan, far = 0) {
  const s = Object.assign(new Shape('front'), { far }),
    t = tools(seed),
    { any, of, r, whole } = t,
    PLANS = {
      columns: () => {
        const n = Math.max(2, Math.round(w / 30)),
          a = [[5, 'ribs', 3]];
        for (let k = 0; k < n; k++) a.push([22, 'win', 0], [5, 'ribs', 3]);
        return a;
      },
      shaft: () => [[8, 'plate', 2], [26, 'win', 0], [5, 'plate', 2], [10, 'slot', 0], [5, 'plate', 2], [26, 'win', 0], [8, 'plate', 2]],
      heavy: () => [[14, 'plate', 5], [12, 'win', 0], [20, 'field', 3], [12, 'win', 0], [9, 'slot', 1], [22, 'plate', 5]],
      stairs: () => [[24, 'win', 6], [6, 'ribs', 8], [24, 'win', 1], [8, 'slot', 1], [18, 'field', 4], [22, 'win', 2]],
      halls: () => [[10, 'plate', 4], [20, 'hall', 0], [6, 'plate', 4], [20, 'hall', 0], [6, 'plate', 4], [20, 'win', 1], [10, 'plate', 4]]
    };
  const strips = PLANS[plan]();
  if (r() < 0.5) strips.reverse();
  const cuts = [top],
    steps = [any(-6, -2)];
  while (cuts.at(-1) > DEEP + 60) {
    // (works, one floor or two high, set back between the parts)
    const z = cuts.at(-1) - FLOOR * whole(8, 19);
    cuts.push(Math.max(DEEP, z));
    steps.push(steps.at(-1) + of([-1.5, 0, 1.5, 3, 4]));
  }
  cuts[cuts.length - 1] = DEEP;
  const spots = facade(s, t, { w, strips, cuts, steps, back: -34, lit: any(0.75, 1.1) }),
    lead = steps[0];
  // its roof, a low wall round that, and what stands on it
  s.box(-w / 2, -34, top - 0.6, w / 2, lead - 3, top, { side: 'plate', top: 'roof', u: any(0, 99) });
  {
    // (its back, over the low city, has floors too, between two piers and round one)
    const style = whole(0, 3),
      k0 = Math.ceil((top + 136) / FLOOR);
    s.floors(-w / 2, -34, w / 2, -34, top, k0, k => [k % 7 === 6 ? 'sill' : 'band', k % 7 === 6 ? 'louvre' : 'win' + (style + 4 * whole(0, 2)), whole(0, 90), whole(0, 30) * 4]);
    for (const x of [-w / 2 + 4, any(-w / 5, w / 5), w / 2 - 4]) s.box(x - 4, -37, top - k0 * FLOOR, x + 4, -34, top + 3, { side: 'plate', front: 'plate', top: 'edge', skip: 'n', u: any(0, 99) });
  }
  const rim = Math.max(...strips.map(e => e[2])) + lead + 0.5;
  s.box(-w / 2, rim - 2.5, top - 1, w / 2, rim, top + 2.4, { side: 'band', top: 'edge', under: 'under' });
  s.box(-w / 2, -34, top, -w / 2 + 1, rim - 2.5, top + 2, { side: 'band', top: 'edge' });
  s.box(w / 2 - 1, -34, top, w / 2, rim - 2.5, top + 2, { side: 'band', top: 'edge' });
  s.flat(-w / 2, lead - 3, w / 2, rim - 2.5, top - 0.1, 'roof', any(0, 99));
  if (r() < 0.75) {
    const a = any(-w / 2 + 4, -4),
      b = any(8, w / 2 - 4),
      h = FLOOR * whole(2, 4);
    s.box(a, -31, top, b, -9, top + h, { side: 'win' + whole(4, 7), front: 'field', top: 'roof', u: any(0, 99) });
    machines(s, t, a + 1, -30, b - 1, -10, top + h, 5);
    if (r() < 0.6) s.pipe([[b - 3, -20, top + h], [b - 3, -20, top + h + any(18, 46)]], 0.35, 5);
  }
  machines(s, t, -w / 2 + 2, -32, w / 2 - 14, lead - 5, top, 7);
  // balconies, decks, pipes, boxes at the windows, signs
  const free = spots.filter(o => o.z1 < top - 5);
  for (const o of spots) {
    if (o.kind !== 'win') {
      if (/plate|field|ribs/.test(o.kind) && o.x1 - o.x0 > 6 && r() < 0.6) {
        o.piped = true;
        const n = whole(1, 3),
          z1 = o.z1 - any(4, 12),
          z0 = Math.max(o.z0 + 5, z1 - any(30, 90));
        for (let k = 0; k < n && z1 - z0 > 12; k++) {
          const x = o.x0 + 1.6 + (k + any(0, 0.4)) * 2.6,
            q = any(0.35, 0.95),
            y = o.d + q + 0.5;
          if (x > o.x1 - 1.4) break;
          s.pipe([[x, o.d - 1, z1], [x, y, z1 - 1], [x, y, z0 + 1], [x, o.d - 1, z0]], q, 6, 'edge', any(0, 99));
          for (let z = z1 - 6; z > z0 + 4; z -= 13) s.box(x - q - 0.25, o.d - 0.2, z, x + q + 0.25, y + q + 0.2, z + 0.7, { side: 'sill', top: 'edge', under: 'under', skip: 's' });
        }
      }
      continue;
    }
    const width = o.x1 - o.x0,
      base = o.z1 - (o.z1 - o.z0 - o.n * FLOOR);
    for (let f = 1; f < o.n; f++) {
      const z = base - (f + 1) * FLOOR;
      if (r() < 0.085) balcony(s, t, o.x0 + 0.8, o.x1 - 0.8, o.d, z, any(3.2, 5.5));
      else
        for (let k = 0; k < 2; k++)
          if (r() < 0.12) {
            const x = any(o.x0 + 1, o.x1 - 3);
            s.box(x, o.d - 0.9, z + 0.2, x + 1.7, o.d + 0.9, z + 1.4, { side: 'louvre', top: 'edge', under: 'edge', skip: 's', u: any(0, 90) });
          }
    }
  }
  const wide = free.filter(o => o.kind === 'win' && o.x1 - o.x0 > 17 && o.z1 > -330);
  for (let k = 0; k < (w > 90 ? 2 : 1) && wide.length; k++) {
    const o = wide.splice(whole(0, wide.length - 1), 1)[0];
    deck(s, t, (o.x0 + o.x1) / 2, o.d, o.z1 - FLOOR * Math.floor(any(2, o.n - 1)) - (o.z1 - o.z0 - o.n * FLOOR), any(26, 38), any(24, 34));
  }
  for (const o of free) {
    if (!/plate|field|ribs/.test(o.kind) || o.piped || o.x1 - o.x0 < 4.5 || r() > 0.55 || o.z1 - o.z0 < 44) continue;
    const h = any(16, 30),
      l = h * 0.32,
      x = (o.x0 + o.x1) / 2,
      z = o.z1 - any(6, 14),
      k = whole(0, 11);
    // (it hangs out from the wall, to be read from along the canyon; or lies on it)
    if (r() < 0.6) {
      s.box(x - 0.5, o.d + 1.5, z - h, x + 0.5, o.d + 1.5 + l, z, { side: 'edge', top: 'edge', under: 'edge' });
      for (const q of [z - 2, z - h + 2]) s.box(x - 0.3, o.d - 0.5, q - 0.3, x + 0.3, o.d + 1.5, q + 0.3, { side: 'edge', top: 'edge', under: 'edge', skip: 'ns' });
      s.light([[x + 0.55, o.d + 1.9, z - 0.4], [x + 0.55, o.d + 1.9, z - h + 0.4], [x + 0.55, o.d + 1.1 + l, z - h + 0.4], [x + 0.55, o.d + 1.1 + l, z - 0.4]], k);
      s.light([[x - 0.55, o.d + 1.1 + l, z - 0.4], [x - 0.55, o.d + 1.1 + l, z - h + 0.4], [x - 0.55, o.d + 1.9, z - h + 0.4], [x - 0.55, o.d + 1.9, z - 0.4]], k);
    } else {
      const a = Math.min(l, o.x1 - o.x0 - 1) / 2;
      s.box(x - a - 0.4, o.d - 0.5, z - h - 0.4, x + a + 0.4, o.d + 1, z + 0.4, { side: 'edge', top: 'edge', under: 'edge', skip: 's' });
      s.light([[x + a, o.d + 1.05, z], [x + a, o.d + 1.05, z - h], [x - a, o.d + 1.05, z - h], [x - a, o.d + 1.05, z]], k);
    }
  }
  return s;
}

// A small round lamp on a mast's top, in a cage of its own.
function lampOf(s, x, y, z) {
  const N = 8,
    at = (k, r, h) => [x + r * Math.cos((k * 2 * Math.PI) / N), y + r * Math.sin((k * 2 * Math.PI) / N), z + h];
  s.turned(x, y, [[z - 0.35, 0.4], [z - 0.35, 0.72], [z, 0.72]], N, 'edge', 0, 'edge');
  for (const [h0, r0, h1, r1] of [[0, 0.5, 0.75, 0.52], [0.75, 0.52, 1.15, 0.3]]) for (let k = 0; k < N; k++) s.light([at(k, r1, h1), at(k, r0, h0), at(k + 1, r0, h0), at(k + 1, r1, h1)], 'c2');
  s.turned(x, y, [[z + 1.15, 0.4], [z + 1.3, 0.4]], N, 'edge', 0, 'edge');
}
// A row of lamps along a street, from (x0, y0) to (x1, y1), each `l` long.
function lane(s, x0, y0, x1, y1, z, colour, l = 3, gap = 11) {
  const d = Math.hypot(x1 - x0, y1 - y0),
    n = Math.floor(d / gap),
    [a, b] = [(x1 - x0) / d, (y1 - y0) / d];
  for (let k = 0; k < n; k++) {
    const [x, y] = [x0 + a * (k + 0.5) * gap, y0 + b * (k + 0.5) * gap],
      p = (u, v) => [x + a * u - b * v, y + b * u + a * v, z];
    s.light([p(-l / 2, 0.4), p(-l / 2, -0.4), p(l / 2, -0.4), p(l / 2, 0.4)], colour);
  }
}
// A block's sides, `H` from its middle, its flat roof at 0; they go on under the street.
function block(s, t, H) {
  const { any, whole } = t;
  for (const [x0, y0, x1, y1] of [[H, H, -H, H], [-H, -H, H, -H], [H, -H, H, H], [-H, H, -H, -H]]) {
    const style = whole(0, 3);
    s.floors(x0, y0, x1, y1, 0, 21, () => ['band', 'win' + (style + 4 * whole(0, 2)), whole(0, 90), whole(0, 30) * 4]);
  }
  s.flat(-H, -H, H, H, 0, 'roof', any(0, 99));
}
// The streets round `n` by `n` blocks, half of the outer ones' width: all lie at one height, whatever their blocks' is.
export function street(H, n, far = 0) {
  const s = Object.assign(new Shape('street'), { far }),
    E = H + STREET / 2;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const [a, b] = [i, j].map(v => (v - (n - 1) / 2) * 2 * E);
    for (const [x0, y0, x1, y1, u] of [[-E, H, E, E, 3], [-E, -E, E, -H, 48], [-E, -H, -H, H, 17], [H, -H, E, H, 71]]) s.flat(a + x0, b + y0, a + x1, b + y1, 0, 'roof', u + 29 * i + 61 * j);
    for (const q of [-1, 1]) {
      lane(s, a - H, b + q * (H + 5), a + H, b + q * (H + 5), 0.3, 'c0');
      lane(s, a + q * (H + 5), b - H, a + q * (H + 5), b + H, 0.3, 'c5');
    }
  }
  return s;
}

// ---- a block of the low city, `W` by `W`, seen from above: its roof at about 0, its sides down to -90
export function roofs(seed, W = 200, far = 0) {
  const s = Object.assign(new Shape('roofs'), { far }),
    t = tools(seed),
    { any, r, whole } = t,
    H = W / 2;
  block(s, t, H);
  const lot = (x0, y0, x1, y1, z, d) => {
    const w = x1 - x0,
      l = y1 - y0;
    if (Math.max(w, l) > [70, 34, 16][d]) {
      const c = any(0.36, 0.64);
      if (w >= l) return lot(x0, y0, x0 + w * c, y1, z, d), lot(x0 + w * c, y0, x1, y1, z, d);
      return lot(x0, y0, x1, y0 + l * c, z, d), lot(x0, y0 + l * c, x1, y1, z, d);
    }
    const g = [2.2, 1.2, 0.7][d],
      [a, b, c, e] = [x0 + g, y0 + g, x1 - g, y1 - g];
    if (c - a < 3 || e - b < 3 || r() < [0.06, 0.2, 0.4][d]) return;
    if (s.far && d > 2 - s.far) return;
    const u = r(),
      h = d === 0 ? (u < 0.62 ? any(3, 9) : u < 0.9 ? any(10, 20) : any(22, 38)) : d === 1 ? any(2, 9) : any(1, 4.5);
    if (d && u > 0.9 && Math.min(c - a, e - b) > 8) {
      // (a round tank or a dome)
      const q = Math.min(c - a, e - b) * 0.46;
      s.turned((a + c) / 2, (b + e) / 2, [[z, q], [z + q * 0.5, q], [z + q * 0.85, q * 0.8], [z + q * 1.1, q * 0.42], [z + q * 1.17, 0.1]], 14, ['band', 'plate', 'plate', 'plate'], any(0, 99), null);
      return;
    }
    const n = Math.round(h / FLOOR),
      high = d < 2 && h > 9 ? n * FLOOR : h;
    if (d < 2 && h > 9) {
      const style = 'win' + (whole(0, 3) + 4 * whole(0, 2));
      for (const [p, q, m, o] of [[c, e, a, e], [a, b, c, b], [c, b, c, e], [a, e, a, b]]) s.floors(p, q, m, o, z + high, n, () => ['band', style, any(0, 90), whole(0, 30) * 4]);
      s.flat(a, b, c, e, z + high, 'roof', any(0, 99));
    } else s.box(a, b, z, c, e, z + h, { side: d === 2 ? 'louvre' : r() < 0.5 ? 'field' : 'plate', top: 'roof', u: any(0, 99) });
    if (d < 2) {
      // (a rim, then what stands on it)
      if (d === 0) for (const [p, q, m, o] of [[a, b, c, b + 0.8], [a, e - 0.8, c, e], [a, b + 0.8, a + 0.8, e - 0.8], [c - 0.8, b + 0.8, c, e - 0.8]]) s.box(p, q, z + high, m, o, z + high + 1.5, { side: 'sill', top: 'edge' });
      lot(a + 1.5, b + 1.5, c - 1.5, e - 1.5, z + high, d + 1);
    }
  };
  lot(-H, -H, H, H, 0, 0);
  // pipes over the roofs, masts
  for (let k = 0; k < 9; k++) {
    const z = any(4, 13),
      y = any(-H + 6, H - 6),
      a = any(-H + 4, 0),
      b = any(10, H - 4),
      q = any(0.5, 1.5),
      way = r() < 0.5;
    const p = (u, v, h) => (way ? [u, v, h] : [v, u, h]);
    s.pipe([p(a, y, 0), p(a, y, z), p(b, y, z), p(b, y, 0)], q, 6, 'edge', any(0, 99));
  }
  for (let k = 0; k < 5; k++) {
    const x = any(-H + 8, H - 8),
      y = any(-H + 8, H - 8),
      z = any(30, 70);
    s.box(x - 1.4, y - 1.4, 0, x + 1.4, y + 1.4, z * 0.45, { side: 'edge', top: 'edge' });
    s.pipe([[x, y, z * 0.45], [x, y, z]], 0.4, 5);
    lampOf(s, x, y, z);
  }
  return s;
}

// ---- a bridge over the canyon, along y; its ends are `half` from the middle, well inside the walls
export function bridge(seed, half, far = 0) {
  const s = Object.assign(new Shape('bridge'), { far }),
    t = tools(seed),
    W = 15,
    IN = 8;
  // the deck, a walk with a rail on each side, a lit gallery between
  s.tint = [1.3, 1.2, 1.05];
  s.box(-W, -half, -3.4, W, half, 0, { side: 'band', top: 'roof', under: 'under', skip: 'ns' });
  for (const q of [-1, 1]) {
    const x = q > 0 ? W - 0.5 : -W;
    s.box(x, -half, 0, x + 0.5, half, 1.9, { side: 'sill', top: 'edge', skip: 'ns' });
    for (let y = -half + 12; y < half; y += 24) {
      s.box(q * (W - 0.9) - 0.25, y - 0.25, 0, q * (W - 0.9) + 0.25, y + 0.25, 5, { side: 'edge', top: 'edge' });
      s.light([[q * (W - 0.9) + 0.7, y - 0.7, 5.05], [q * (W - 0.9) - 0.7, y - 0.7, 5.05], [q * (W - 0.9) - 0.7, y + 0.7, 5.05], [q * (W - 0.9) + 0.7, y + 0.7, 5.05]].reverse(), 'c5');
      s.box(q * (W - 0.9) - 0.7, y - 0.7, 5.06, q * (W - 0.9) + 0.7, y + 0.7, 5.5, { side: 'edge', top: 'edge' });
    }
  }
  s.box(-IN, -half, 0, IN, half, 11.2, { side: 'plate', top: 'roof', skip: 'nsew' });
  for (const q of [-1, 1]) {
    const c = (z1, z0, x) => (q > 0 ? [[x, -half, z1], [x, -half, z0], [x, half, z0], [x, half, z1]] : [[-x, half, z1], [-x, half, z0], [-x, -half, z0], [-x, -half, z1]]);
    s.wall(c(11.2, 9.2, IN), 'band', 4);
    s.wall(c(9.2, 0, IN), 'hall', q * 8);
    for (let y = -half + 20; y < half; y += 40) s.box(q > 0 ? IN : -IN - 1.4, y - 1.2, 0, q > 0 ? IN + 1.4 : -IN, y + 1.2, 12.4, { side: 'edge', top: 'edge', skip: q > 0 ? 'w' : 'e' });
  }
  s.box(-IN - 1.6, -half, 11.2, IN + 1.6, half, 12, { side: 'edge', top: 'roof', under: 'under', skip: 'ns' });
  machines(s, t, -6, -half + 30, 6, half - 30, 12, 12);
  // two arched girders under it, with posts up to the deck and struts across
  const arch = y => -7 - 52 * (y / half) ** 2,
    N = s.far ? 10 : 22;
  for (const x of [-11, 11])
    for (let k = 0; k < N; k++) {
      const [a, b] = [-half + (2 * half * k) / N, -half + (2 * half * (k + 1)) / N],
        [p, q] = [arch(a), arch(b)],
        T = 5.5,
        f = (x1, way, row) => s.wall(way > 0 ? [[x1, a, p], [x1, a, p - T], [x1, b, q - T], [x1, b, q]] : [[x1, b, q], [x1, b, q - T], [x1, a, p - T], [x1, a, p]], row, a + 400, 0, 0.55);
      f(x + 1.6, 1, 'plate');
      f(x - 1.6, -1, 'plate');
      s.wall([[x - 1.6, b, q], [x - 1.6, a, p], [x + 1.6, a, p], [x + 1.6, b, q]], 'edge', a + 400);
      s.wall([[x - 1.6, a, p - T], [x - 1.6, b, q - T], [x + 1.6, b, q - T], [x + 1.6, a, p - T]], 'under', a + 400);
      if (k && q < -9) s.box(x - 0.9, a - 0.9, p - 1, x + 0.9, a + 0.9, -3.4, { side: 'edge', top: null });
      if (k % 2 && x < 0) s.box(x, a - 0.6, p - T / 2 - 0.6, 11, a + 0.6, p - T / 2 + 0.6, { side: 'edge', top: 'edge', under: 'edge', skip: 'ew' });
    }
  // (each end of them stands on a block that comes out of the wall)
  for (const q of [-1, 1]) {
    const [a, b] = [q * half, q * (half - 46)].sort((u, v) => u - v),
      z = arch(half - 46);
    s.box(-15.5, a, z - 13, 15.5, b, z + 2.5, { side: 'plate', front: 'plate', top: 'roof', under: 'under', u: 40 + q });
    s.box(-13, q > 0 ? a + 8 : a, z - 24, 13, q > 0 ? b : b - 8, z - 13, { side: 'plate', front: 'plate', top: null, under: 'under', u: 70 + q });
  }
  // (red lamps along its foot, to be seen from under it)
  for (let k = 1; k < N; k += 3) {
    const y = -half + (2 * half * k) / N,
      z = arch(y) - 5.7;
    for (const x of [-11, 11]) s.light([[x - 0.8, y - 0.8, z], [x - 0.8, y + 0.8, z], [x + 0.8, y + 0.8, z], [x + 0.8, y - 0.8, z]], 'c2');
  }
  return s;
}

// ---- towers
// A square one that steps in as it rises, with a round shaft at each corner and lines of light up its sides.
export function slab(seed, high, W, far = 0) {
  const s = Object.assign(new Shape('slab'), { far }),
    t = tools(seed),
    { any, whole } = t,
    cuts = [high, high - FLOOR * 14, high - FLOOR * 40, high - FLOOR * 72, Math.round(high * 0.3 / FLOOR) * FLOOR, 60, -20],
    steps = [-W * 0.2, -W * 0.13, -W * 0.09, -W * 0.05, 0, 6];
  // (from far off: plain sides with a pier up each)
  if (far)
    for (let c = 0; c + 1 < cuts.length; c++) {
      const h = W / 2 + Math.min(0, steps[c]) * 0.8,
        [z0, z1] = [cuts[c + 1], cuts[c]];
      for (const [x0, y0, x1, y1] of [[h, h, -h, h], [-h, -h, h, -h], [h, -h, h, h], [-h, h, -h, -h]]) s.face(x0, y0, x1, y1, z0, z1, 'far', c * 41);
      s.flat(-h, -h, h, h, z1, 'roof', c * 9);
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const p = (v, r) => [a * (h + r) - b * v, b * (h + r) + a * v];
        for (let z = z1; z > z0 + 0.1; z -= 40) for (const [u, r, v, o] of [[10, 3, -10, 3], [10, 0, 10, 3], [-10, 3, -10, 0]]) {
          const [k, l] = [p(u, r), p(v, o)],
            f = Math.max(z0, z - 40);
          s.wall([[...k, z], [...k, f], [...l, f], [...l, z]], 'plate', 7);
        }
      }
    }
  for (let q = 0; q < 4 && !far; q++) {
    const f = Object.assign(new Shape('face'), { far }),
      side = q % 2;
    facade(f, t, {
      w: W,
      strips: side ? [[12, 'plate', 2], [14, 'win', 0], [6, 'ribs', 3], [16, 'win', 1], [6, 'ribs', 3], [14, 'win', 0], [12, 'plate', 2]] : [[10, 'plate', 2], [22, 'win', 0], [5, 'ribs', 4], [9, 'slot', 5], [5, 'ribs', 4], [22, 'win', 0], [10, 'plate', 2]],
      cuts,
      steps,
      back: -W * 0.45,
      lit: 1.05
    });
    // (the faces of a part that is further in are narrower: what stands past its corner is cut by the next face's own)
    s.add(f, ...[[0, W / 2], [-W / 2, 0], [0, -W / 2], [W / 2, 0]][q], 0, q);
  }
  const r0 = W * 0.13;
  [[1, 1, 0.86], [-1, 1, 0.7], [-1, -1, 0.8], [1, -1, 0.62]].forEach(([a, b, k]) => {
    const c = W / 2 - 2,
      top = high * k,
      rings = [[-20, r0 + 5], [60, r0 + 5], [60, r0]];
    for (let z = 60 + FLOOR * 9; z < top; z += FLOOR * 9) rings.push([z, r0]);
    rings.push([top, r0], [top + r0 * 0.8, r0 * 0.86], [top + r0 * 1.4, r0 * 0.55], [top + r0 * 1.65, 0.2]);
    for (let i = 0; i + 1 < rings.length; i++) {
      const [p, n] = [rings[i], rings[i + 1]];
      if (n[0] - p[0] > 20 && s.far) for (let z = p[0]; z < n[0] - 0.1; z += 28) s.turned(a * c, b * c, [[z, p[1]], [Math.min(n[0], z + 28), p[1]]], 8, 'far', i * 13, null);
      else if (n[0] - p[0] > 20) {
        // (floors of narrow windows between ribs)
        for (let z = p[0], f = 0; z < n[0] - 0.1; z += FLOOR, f++) s.turned(a * c, b * c, [[z, r0 + (p[1] - r0)], [Math.min(n[0], z + 3.7), p[1]]], 10, 'win' + [3, 7, 3, 11][(f + i) % 4], any(0, 90), null), s.turned(a * c, b * c, [[z + 3.7, p[1]], [Math.min(n[0], z + FLOOR), p[1]]], 10, 'band', any(0, 90), null);
      } else s.turned(a * c, b * c, [p, n], 10, n[0] > top ? 'plate' : 'roof', any(0, 90), null);
    }
  });
  block(s, t, 100);
  // its crown: smaller blocks, a mast with red lamps
  const k = W * 0.3;
  s.box(-k, -k, high - 4, k, k, high + 26, { side: 'field', front: 'field', top: 'roof', u: 3 });
  s.box(-k * 0.6, -k * 0.7, high + 26, k * 0.6, k * 0.5, high + 52, { side: 'ribs', top: 'roof', u: 9 });
  machines(s, t, -k, -k, k, k * 0.9, high + 26, 7);
  s.flat(-W * 0.32, -W * 0.32, W * 0.32, W * 0.32, high, 'roof', 40);
  s.whole(() => s.pipe([[0, 0, high + 52], [0, 0, high + 96]], 1.5, 8));
  s.whole(() => s.pipe([[0, 0, high + 96], [0, 0, high + 128]], 0.6, 6));
  for (const z of [high + 70, high + 96, high + 127]) for (let q = 0; q < 4; q++) {
    const e = [[1, 0], [0, 1], [-1, 0], [0, -1]][q],
      o = [-e[1], e[0]],
      p = (u, zz) => [e[0] * 1.8 + o[0] * u, e[1] * 1.8 + o[1] * u, zz];
    s.light([p(-1, z + 1.6), p(-1, z), p(1, z), p(1, z + 1.6)], 'c2');
  }
  return s;
}
// A round one like a shell: ribs up its sides that meet at the point.
export function bullet(seed, high, R, far = 0) {
  const s = Object.assign(new Shape('bullet'), { far }),
    t = tools(seed),
    { any, whole } = t,
    N = 24,
    prof = z => {
      const k = Math.max(0, (z / high - 0.42) / 0.58);
      return R * Math.sqrt(Math.max(0.0004, 1 - k ** 2.2)) * (0.94 + 0.06 * Math.min(1, z / 200));
    };
  block(s, t, 100);
  machines(s, t, -96, -96, 96, -R - 16, 0, 8);
  machines(s, t, -96, R + 16, 96, 96, 0, 8);
  s.turned(0, 0, [[-20, R + 14], [34, R + 14], [40, R + 10], [40, prof(40)]], N, ['plate', 'edge', 'roof'], 0, null);
  if (s.far) for (let z = 40; z < high - 24; z += 28) s.turned(0, 0, [[z, prof(z)], [Math.min(high - 24, z + 28), prof(Math.min(high - 24, z + 28))]], N, 'far', z, null);
  else for (let z = 40, f = 0; z < high - 24; z += FLOOR, f++) {
    const style = [0, 2, 1, 3][Math.floor(f / 13) % 4],
      a = [z, prof(z)],
      b = [z + 3.7, prof(z + 3.7)],
      c = [z + FLOOR, prof(z + FLOOR)];
    if (f % 13 === 12) s.turned(0, 0, [[z, a[1]], [z, a[1] + 2], [z + 2.4, a[1] + 2], [z + 2.4, prof(z + 2.4)], c], N, ['under', 'lamps', 'edge', 'louvre'], any(0, 90), null);
    else {
      s.turned(0, 0, [a, b], N, 'win' + (style + 4 * whole(0, 2)), any(0, 90), null);
      s.turned(0, 0, [b, c], N, 'band', any(0, 90), null);
    }
  }
  s.turned(0, 0, [[high - 24, prof(high - 24)], [high, prof(high - 0.5)], [high + 14, 2], [high + 60, 0.5]], N, ['plate', 'edge', 'edge'], 0, null);
  // the ribs: eight, each a bent box
  for (let q = 0; q < 8; q++) {
    const a = ((q + 0.5) / 8) * 2 * Math.PI,
      [c, e] = [Math.cos(a), Math.sin(a)],
      p = (r, u, z) => [c * r - e * u, e * r + c * u, z],
      out = z => prof(z) + 5 + 9 * Math.max(0, 1 - z / 260) ** 2,
      T = 2.6,
      n = s.far ? 9 : 26;
    for (let k = 0; k < n; k++) {
      const [z0, z1] = [-20 + ((high + 6) * k) / n, -20 + ((high + 6) * (k + 1)) / n],
        [r0, r1] = [out(Math.max(0, z0)), out(Math.max(0, z1))],
        [i0, i1] = [prof(Math.max(0, z0)) - 6, prof(Math.max(0, z1)) - 6].map(v => Math.max(0, v));
      s.wall([p(r1, -T, z1), p(r0, -T, z0), p(r0, T, z0), p(r1, T, z1)], 'ribs', 10 * q, 0, 1);
      s.wall([p(r1, T, z1), p(r0, T, z0), p(i0, T, z0), p(i1, T, z1)], 'plate', 7 * k);
      s.wall([p(i1, -T, z1), p(i0, -T, z0), p(r0, -T, z0), p(r1, -T, z1)], 'plate', 7 * k + 40);
    }
  }
  for (const z of [high + 58])
    for (let q = 0; q < 4; q++) {
      const e = [[1, 0], [0, 1], [-1, 0], [0, -1]][q],
        o = [-e[1], e[0]],
        p = (u, zz) => [e[0] * 1.4 + o[0] * u, e[1] * 1.4 + o[1] * u, zz];
      s.light([p(-1.2, z + 2), p(-1.2, z), p(1.2, z), p(1.2, z + 2)], 'c2');
    }
  return s;
}

// A slender one: round, narrower with each part, to a long needle; four fins at its foot.
export function spire(seed, high, R, far = 0) {
  const s = Object.assign(new Shape('spire'), { far }),
    t = tools(seed),
    { any, whole } = t,
    N = far > 1 ? 16 : 20;
  block(s, t, 100);
  machines(s, t, -96, -96, 96, -R * 2.2, 0, 7);
  machines(s, t, -96, R * 2.2, 96, 96, 0, 7);
  // [part of the height it goes to, how wide it is]
  const parts = [[0.09, 1.5], [0.42, 1], [0.66, 0.8], [0.84, 0.58], [1, 0.36]];
  let from = -10;
  parts.forEach(([to, wide], c) => {
    const z1 = Math.round((high * to) / FLOOR) * FLOOR,
      q = R * wide,
      next = parts[c + 1] ? R * parts[c + 1][1] : R * 0.1;
    if (s.far) for (let z = from; z < z1 - 0.1; z += 28) s.turned(0, 0, [[z, q], [Math.min(z1, z + 28), q]], N, 'far', z + c * 31, null);
    else {
      const style = [2, 3, 1, 3, 2][c];
      for (let z = from, f = 0; z < z1 - 0.1; z += FLOOR, f++) {
        const top = Math.min(z1, z + FLOOR),
          mid = Math.min(z1, z + 3.7);
        s.turned(0, 0, [[z, q], [mid, q]], N, 'win' + (style + 4 * whole(0, 2)), any(0, 90), null);
        if (top > mid) s.turned(0, 0, [[mid, q], [top, q]], N, 'band', any(0, 90), null);
      }
    }
    // (a collar, and a shoulder up to the next part)
    s.turned(0, 0, [[z1, q], [z1, q + 1.8], [z1 + 3, q + 1.8], [z1 + 3 + (q - next) * 1.5, next]], N, ['under', 'lamps', 'plate'], c * 23, null);
    from = z1 + 3 + (q - next) * 1.5;
    // (ribs up it, cut by the collars)
    if (c < 4 && s.far < 2) for (let k = 0; k < 8; k++) {
      const a = ((k + 0.5) / 8) * 2 * Math.PI,
        [x, y] = [Math.cos(a) * (q + 0.3), Math.sin(a) * (q + 0.3)];
      s.pipe([[x, y, c ? Math.round((high * parts[c - 1][0]) / FLOOR) * FLOOR + 3 + (R * parts[c - 1][1] - q) * 1.5 : -10], [x, y, z1 + 0.5]], 1.5, 6, 'edge', k * 19);
    }
  });
  s.whole(() => s.turned(0, 0, [[from, R * 0.1], [from + high * 0.17, 0.35]], 6, 'edge', 0, null));
  // the fins
  const F = high * 0.3;
  for (let q = 0; q < 4; q++) {
    const [c, e] = [[1, 0], [0, 1], [-1, 0], [0, -1]][q],
      p = (r, u, z) => [c * r - e * u, e * r + c * u, z],
      n = s.far ? 3 : 9,
      out = z => R * (1 + 1.25 * Math.max(0, 1 - z / F) ** 1.7);
    for (let k = 0; k < n; k++) {
      const [z0, z1] = [(F * k) / n - 4, (F * (k + 1)) / n - 4],
        [r0, r1] = [out(Math.max(0, z0)), out(Math.max(0, z1))],
        W = 3.2;
      s.wall([p(r1, -W, z1), p(r0, -W, z0), p(r0, W, z0), p(r1, W, z1)], 'plate', 13 * k + 7 * q);
      s.wall([p(r1, W, z1), p(r0, W, z0), p(R * 0.9, W, z0), p(R * 0.9, W, z1)], 'plate', 17 * k);
      s.wall([p(R * 0.9, -W, z1), p(R * 0.9, -W, z0), p(r0, -W, z0), p(r1, -W, z1)], 'plate', 17 * k + 50);
    }
  }
  for (const z of [from + 4, from + high * 0.17]) for (let q = 0; q < 4; q++) {
    const e = [[1, 0], [0, 1], [-1, 0], [0, -1]][q],
      o = [-e[1], e[0]],
      p = (u, zz) => [e[0] * 1.2 + o[0] * u, e[1] * 1.2 + o[1] * u, zz];
    s.light([p(-1.2, z + 2), p(-1.2, z), p(1.2, z), p(1.2, z + 2)], 'c2');
  }
  return s;
}

// ---- the bottom of the canyon: roofs and lanes far down, pipes and cables across it. `L` along, `half` to each wall
export function depths(seed, L, half, far = 0) {
  const s = Object.assign(new Shape('depths'), { far }),
    t = tools(seed),
    { any, r, whole } = t,
    Z = DEEP;
  s.flat(-L / 2, -half - 40, L / 2, half + 40, Z, 'roof', any(0, 99));
  let x = -L / 2;
  while (x < L / 2 - 8) {
    const w = Math.min(L / 2 - x, any(26, 60));
    for (const [y0, y1] of [[-half - 20, -58 - any(0, 24)], [-30, 30], [58 + any(0, 24), half + 20]]) {
      if (r() < 0.12) continue;
      const h = FLOOR * whole(3, 13);
      for (const [a, b, c, e] of [[x + w - 3, y1, x + 3, y1], [x + 3, y0, x + w - 3, y0], [x + w - 3, y0, x + w - 3, y1], [x + 3, y1, x + 3, y0]]) s.floors(a, b, c, e, Z + h, Math.round(h / FLOOR), () => ['band', 'win' + (4 + whole(0, 7)), any(0, 90), whole(0, 30) * 4]);
      s.flat(x + 3, y0, x + w - 3, y1, Z + h, 'roof', any(0, 99));
      machines(s, t, x + 5, y0 + 3, x + w - 6, y1 - 3, Z + h, 4);
    }
    x += w;
  }
  // (two lanes of lamps between them)
  for (const y of [-44, 44]) for (const q of [-9, 9]) lane(s, -L / 2, y + q, L / 2, y + q, Z + 0.4, q * y > 0 ? 'c0' : 'c5', 5, 12.5);
  // pipes and walks across it, no two alike
  for (let k = 0; k < 3; k++) {
    const a = any(-L / 2 + 14, L / 2 - 14),
      b = Math.max(-L / 2 + 6, Math.min(L / 2 - 6, a + any(-26, 26))),
      z = Z + any(60, 210),
      q = any(1.2, 4.6);
    const way = [[a, -half - 14, z], [(a + b) / 2, 0, z + any(-9, 9)], [b, half + 14, z + any(-12, 12)]];
    s.pipe(way, q, q > 2 ? 14 : 8, 'pipe', any(0, 90));
    // (a collar where two lengths of it meet)
    for (let i = 0; i < 2; i++) for (let k = 0.08; k < 1; k += 0.14) {
      const p = v => way[i].map((c, n) => c + (way[i + 1][n] - c) * v);
      s.pipe([p(k), p(k + 0.0095)], q * 1.14 + 0.2, q > 2 ? 14 : 8, 'edge', 9 * k);
    }
  }
  return s;
}

// ---- speeders, their noses to +x
export function speeder(kind) {
  const s = new Shape('speeder'),
    P = [
      // [x, half its width, foot, top] from tail to nose
      [[-6, 2.2, -0.8, 0.7], [-4.6, 2.8, -1.1, 1.1], [0.5, 2.6, -1.1, 1.2], [4.2, 2, -0.8, 0.5], [6.4, 1, -0.4, 0.1]],
      [[-13, 3.2, -2.4, 2.6], [-12, 3.6, -2.7, 3], [8, 3.6, -2.7, 3], [11.4, 3, -2.2, 1.6], [13, 2, -1.4, 0.2]],
      [[-8.4, 1.4, -0.5, 0.8], [-6, 3.4, -0.9, 1.3], [-1, 2.4, -1, 1.5], [4, 1.5, -0.8, 0.9], [8.6, 0.5, -0.4, 0.2]]
    ][kind];
  const ring = ([x, w, a, b]) => [[x, w, (a + b) / 2], [x, w * 0.72, b], [x, -w * 0.72, b], [x, -w, (a + b) / 2], [x, -w * 0.7, a], [x, w * 0.7, a]];
  for (let i = 0; i + 1 < P.length; i++) {
    const [a, b] = [ring(P[i]), ring(P[i + 1])];
    for (let k = 0; k < 6; k++) {
      const n = (k + 1) % 6;
      s.wall([b[k], a[k], a[n], b[n]].reverse(), k === 4 ? 'under' : kind === 1 && (k === 0 || k === 5 || k === 2 || k === 3) && i === 1 ? 'win9' : 'edge', 9 * k + kind * 21, 0, 0.9);
    }
  }
  const cap = (o, front) => {
    const c = ring(o);
    for (const q of [[0, 1, 2, 3], [0, 3, 4, 5]]) s.wall(front ? q.map(i => c[i]).reverse() : q.map(i => c[i]), 'edge', 3);
  };
  cap(P[0], false);
  cap(P.at(-1), true);
  // (what is over its seats; lamps at both ends: white before, red and blue behind)
  if (kind !== 1) s.box(-2.2, -1.5, 1, 2.2, 1.5, 2.1, { side: 'win9', top: 'under', u: 5 });
  const [t, n] = [P[0], P.at(-1)],
    lamp = (x, y, z, w, h, c, way) => s.light(way > 0 ? [[x, y - w, z + h], [x, y - w, z - h], [x, y + w, z - h], [x, y + w, z + h]] : [[x, y + w, z + h], [x, y + w, z - h], [x, y - w, z - h], [x, y - w, z + h]], c);
  for (const q of [-1, 1]) {
    lamp(t[0] - 0.05, q * t[1] * 0.55, (t[2] + t[3]) / 2 + 0.2, t[1] * 0.3, 0.3, 'c2', -1);
    lamp(n[0] + 0.05, q * n[1] * 0.55, (n[2] + n[3]) / 2, n[1] * 0.32, 0.22, 'c7', 1);
  }
  lamp(t[0] - 0.06, 0, (t[2] + t[3]) / 2 - 0.45, t[1] * 0.55, 0.28, 'c6', -1);
  return s;
}
