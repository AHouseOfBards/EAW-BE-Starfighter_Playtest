// The flying traffic of a map of our own (sflandmade.js `lanes`): speeders one behind the other along lanes, one way,
// at a steady speed. Where each is comes from the battle's own clock alone, so every page and the battle's own thread
// have it at the same place and nothing is sent. They are solid: a craft that meets one crashes as into a building.
import { rand, rounded } from './sflandmade.js';

// How large each kind of speeder is: half its length, width and height (as tools/coruscant makes them).
const SIZE = [
  [6.4, 2.8, 1.6],
  [13, 3.6, 3],
  [8.6, 3.4, 1.8]
];

const WIDE = 22; // (how far from the middle of a lane AI pilots keep)

// How high a lane is at (x, y): its `z`, or between the heights its corners have of their own.
function heightOf(l, x, y) {
  if (l.p[0].length < 3) return l.z;
  let best = Infinity,
    z = 0;
  for (let i = 1; i < l.p.length; i++) {
    const [a, b] = [l.p[i - 1], l.p[i]],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      u = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy))),
      d = Math.hypot(a[0] + dx * u - x, a[1] + dy * u - y);
    if (d < best) [best, z] = [d, a[2] + (b[2] - a[2]) * u];
  }
  return z;
}

// `lanes`: { p: the corners of its line, [x, y] each, the way it flies ([x, y, z] where it climbs or sinks); r: how round they
// are; z, speed (units a second), gap; side: how far to the left of that line it keeps }.
export function trafficOf(lanes) {
  const all = lanes.map((l, q) => {
    const r = rand(977 + q * 31),
      line = rounded(l.p, l.r || 0),
      parts = [];
    let long = 0;
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]],
        d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (d < 0.01) continue;
      const z = heightOf(l, a[0], a[1]);
      parts.push({ x: a[0], y: a[1], z, rise: (heightOf(l, b[0], b[1]) - z) / d, c: (b[0] - a[0]) / d, s: (b[1] - a[1]) / d, d, from: long, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) });
      long += d;
    }
    const n = Math.floor(long / l.gap),
      gap = long / n,
      cars = [];
    // (they fly in loose groups of two to five, half as far apart as the lane's gap, with a longer one between the groups;
    // none is more than a gap or so from its even place, which `near` counts on)
    while (cars.length < n) {
      const many = Math.min(n - cars.length, 2 + Math.floor(r() * 4)),
        side = (r() - 0.5) * 7,
        up = (r() - 0.5) * 7;
      for (let i = 0; i < many; i++) cars.push({ at: (cars.length + ((many - 1) / 2 - i) * 0.5 + (r() - 0.5) * 0.16) * gap, off: (l.side || 0) + side + (r() - 0.5) * 4, up: up + (r() - 0.5) * 4, kind: r() < 0.5 ? 0 : r() < 0.35 ? 1 : 2 });
    }
    return { ...l, gap, parts, cars, long };
  });
  // The stretches of lane `l` within `room` of the box round a step.
  const by = (l, ax, ay, az, bx, by, bz, room, each) => {
    const [z0, z1] = [Math.min(az, bz) - room, Math.max(az, bz) + room];
    if (!l.p[0][2] && (z0 > l.z || z1 < l.z)) return;
    const wide = room + Math.abs(l.side || 0),
      [x0, x1, y0, y1] = [Math.min(ax, bx) - wide, Math.max(ax, bx) + wide, Math.min(ay, by) - wide, Math.max(ay, by) + wide];
    for (const p of l.parts) if (p.x0 <= x1 && p.x1 >= x0 && p.y0 <= y1 && p.y1 >= y0 && Math.min(p.z, p.z + p.rise * p.d) <= z1 && Math.max(p.z, p.z + p.rise * p.d) >= z0) each(p);
  };
  const T = {
    lanes: all,
    now: 0,
    // How far along lane `l` its car `k` is at the battle's time `t`, and in `o` where that is and which way it faces.
    place: (l, k, t, o = null) => {
      const s = (((l.cars[k].at + l.speed * t) % l.long) + l.long) % l.long;
      if (o) {
        let lo = 0,
          hi = l.parts.length - 1;
        while (lo < hi) {
          const m = (lo + hi + 1) >> 1;
          if (l.parts[m].from <= s) lo = m;
          else hi = m - 1;
        }
        const p = l.parts[lo],
          c = l.cars[k],
          u = s - p.from;
        o.x = p.x + p.c * u - p.s * c.off;
        o.y = p.y + p.s * u + p.c * c.off;
        o.z = p.z + p.rise * u + c.up;
        [o.c, o.s] = [p.c, p.s];
      }
      return s;
    },
    // How far along a step from (ax, ay, az) to (bx, by, bz) one is met (0 to 1), or -1; the way its side faces there in `o`.
    hit: (ax, ay, az, bx, by_, bz, o = null) => {
      let best = -1;
      const at = _at;
      for (const l of all) {
        by(l, ax, ay, az, bx, by_, bz, 14, p => {
          const u0 = (ax - p.x) * p.c + (ay - p.y) * p.s,
            u1 = (bx - p.x) * p.c + (by_ - p.y) * p.s;
          near(l, p.from + Math.max(-14, Math.min(u0, u1) - 14), p.from + Math.min(p.d + 14, Math.max(u0, u1) + 14), k => {
            T.place(l, k, T.now, at);
            const size = SIZE[l.cars[k].kind],
              dx = bx - ax,
              dy = by_ - ay,
              a = [(ax - at.x) * at.c + (ay - at.y) * at.s, (ay - at.y) * at.c - (ax - at.x) * at.s, az - at.z],
              d = [dx * at.c + dy * at.s, dy * at.c - dx * at.s, bz - az];
            let t0 = 0,
              t1 = 1,
              side = -1;
            for (let i = 0; i < 3 && t0 <= t1; i++) {
              if (Math.abs(d[i]) < 1e-9) {
                if (Math.abs(a[i]) > size[i]) t1 = -1;
                continue;
              }
              const u = (-size[i] - a[i]) / d[i],
                v = (size[i] - a[i]) / d[i];
              if (Math.min(u, v) > t0) [t0, side] = [Math.min(u, v), i];
              t1 = Math.min(t1, Math.max(u, v));
            }
            if (t0 > t1 || (best >= 0 && t0 >= best)) return;
            best = t0;
            if (!o) return;
            const n = side < 0 ? 1 : d[side] > 0 ? -1 : 1;
            [o.x, o.y, o.z] = side === 0 ? [at.c * n, at.s * n, 0] : side === 1 ? [-at.s * n, at.c * n, 0] : [0, 0, n];
          });
        });
      }
      return best;
    },
    // The same for a whole lane, as a pipe that AI pilots keep out of: they fly over or under its traffic, not between two of
    // it. One that is in it already is not held there.
    lane: (ax, ay, az, bx, by_, bz, o = null) => {
      let best = -1;
      for (const l of all) {
        by(l, ax, ay, az, bx, by_, bz, WIDE, p => {
          const e = (ay - p.y) * p.c - (ax - p.x) * p.s - (l.side || 0),
            h = az - p.z - p.rise * Math.max(0, Math.min(p.d, (ax - p.x) * p.c + (ay - p.y) * p.s)),
            c = e * e + h * h - WIDE * WIDE,
            de = (by_ - ay) * p.c - (bx - ax) * p.s,
            dh = bz - az,
            a = de * de + dh * dh,
            b = e * de + h * dh,
            q = b * b - a * c;
          if (c <= 0 || b >= 0 || q < 0) return;
          const t = (-b - Math.sqrt(q)) / a,
            u = (ax + (bx - ax) * t - p.x) * p.c + (ay + (by_ - ay) * t - p.y) * p.s;
          if (t > 1 || u < -WIDE / 2 || u > p.d + WIDE / 2 || (best >= 0 && t >= best)) return;
          best = t;
          if (!o) return;
          const n = (e + de * t) / WIDE;
          [o.x, o.y, o.z] = [-p.s * n, p.c * n, (h + dh * t) / WIDE];
        });
      }
      return best;
    },
    // Whether any may be within `room` of (x, y, z).
    near: (x, y, z, room) => {
      let is = false;
      for (const l of all) by(l, x, y, z, x, y, z, room + 8, p => (is ||= Math.abs((y - p.y) * p.c - (x - p.x) * p.s - (l.side || 0)) < room + 8));
      return is;
    }
  };
  // `each(k)` for the cars of lane `l` from `lo` to `hi` along it.
  const near = (l, lo, hi, each) => {
    const n = l.cars.length;
    for (let i = Math.floor((lo - l.speed * T.now) / l.gap) - 2; i <= Math.ceil((hi - l.speed * T.now) / l.gap) + 2; i++) {
      const k = ((i % n) + n) % n,
        p = T.place(l, k, T.now);
      if (p >= lo && p <= hi) each(k);
    }
  };
  T.within = near;
  return T;
}
const _at = { x: 0, y: 0, z: 0, c: 1, s: 0 };
