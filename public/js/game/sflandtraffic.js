// The flying traffic of a map of our own (sflandmade.js `lanes`): speeders one behind the other along straight lanes, one
// way, at a steady speed. Where each is comes from the battle's own clock alone, so every page and the battle's own thread
// have it at the same place and nothing is sent. They are solid: a craft that meets one crashes as into a building.
import { rand } from './sflandmade.js';

// How large each kind of speeder is: half its length, width and height (as tools/coruscant makes them).
const SIZE = [
  [6.4, 2.8, 1.6],
  [13, 3.6, 3],
  [8.6, 3.4, 1.8]
];

const WIDE = 22; // (how far from the middle of a lane AI pilots keep)

// `lanes`: { along: 'x' or 'y', at: its place across, z, from, to, way: 1 or -1, speed (units a second), gap }.
export function trafficOf(lanes) {
  const all = lanes.map((l, q) => {
    const r = rand(977 + q * 31),
      n = Math.floor((l.to - l.from) / l.gap),
      cars = [...Array(n).keys()].map(k => ({ at: k * l.gap + (r() - 0.5) * l.gap * 0.5, off: (r() - 0.5) * 5, up: (r() - 0.5) * 6, kind: r() < 0.5 ? 0 : r() < 0.35 ? 1 : 2 }));
    return { ...l, cars, long: n * l.gap };
  });
  const T = {
    lanes: all,
    now: 0,
    // Where car `k` of lane `l` is along it at the battle's time `t`.
    place: (l, k, t) => {
      const s = (((l.cars[k].at + l.speed * t) % l.long) + l.long) % l.long;
      return l.way > 0 ? l.from + s : l.from + l.long - s;
    },
    // How far along a step from (ax, ay, az) to (bx, by, bz) one is met (0 to 1), or -1; the way its side faces there in `o`.
    hit: (ax, ay, az, bx, by, bz, o = null) => {
      let best = -1;
      for (const l of all) {
        const x = l.along === 'x',
          [p0, p1, c0, c1] = x ? [ax, bx, ay, by] : [ay, by, ax, bx];
        if (Math.min(c0, c1) > l.at + 8 || Math.max(c0, c1) < l.at - 8 || Math.min(az, bz) > l.z + 8 || Math.max(az, bz) < l.z - 8) continue;
        near(l, Math.min(p0, p1) - 14, Math.max(p0, p1) + 14, k => {
          const c = l.cars[k],
            size = SIZE[c.kind],
            mid = [T.place(l, k, T.now), l.at + c.off, l.z + c.up],
            a = [p0, c0, az],
            d = [p1 - p0, c1 - c0, bz - az];
          let t0 = 0,
            t1 = 1,
            side = -1;
          for (let i = 0; i < 3 && t0 <= t1; i++) {
            const e = a[i] - mid[i];
            if (Math.abs(d[i]) < 1e-9) {
              if (Math.abs(e) > size[i]) t1 = -1;
              continue;
            }
            const u = (-size[i] - e) / d[i],
              v = (size[i] - e) / d[i];
            if (Math.min(u, v) > t0) [t0, side] = [Math.min(u, v), i];
            t1 = Math.min(t1, Math.max(u, v));
          }
          if (t0 > t1 || (best >= 0 && t0 >= best)) return;
          best = t0;
          if (!o) return;
          const n = [0, 0, 0];
          if (side < 0) n[2] = 1;
          else n[side] = d[side] > 0 ? -1 : 1;
          [o.x, o.y, o.z] = x ? n : [n[1], n[0], n[2]];
        });
      }
      return best;
    },
    // The same for a whole lane, as a pipe that AI pilots keep out of: they fly over or under its traffic, not between two of
    // it. One that is in it already is not held there.
    lane: (ax, ay, az, bx, by, bz, o = null) => {
      let best = -1;
      for (const l of all) {
        const x = l.along === 'x',
          e = (x ? ay : ax) - l.at,
          h = az - l.z,
          c = e * e + h * h - WIDE * WIDE;
        if (c <= 0) continue;
        const de = x ? by - ay : bx - ax,
          dh = bz - az,
          a = de * de + dh * dh,
          b = e * de + h * dh,
          q = b * b - a * c;
        if (b >= 0 || q < 0) continue;
        const t = (-b - Math.sqrt(q)) / a;
        if (t > 1 || (best >= 0 && t >= best)) continue;
        best = t;
        if (!o) continue;
        const n = (e + de * t) / WIDE;
        [o.x, o.y, o.z] = [x ? 0 : n, x ? n : 0, (h + dh * t) / WIDE];
      }
      return best;
    },
    // Whether any may be within `room` of (x, y, z).
    near: (x, y, z, room) => all.some(l => Math.abs((l.along === 'x' ? y : x) - l.at) < room + 8 && Math.abs(z - l.z) < room + 8)
  };
  // `each(k)` for the cars of lane `l` between `lo` and `hi` along it.
  const near = (l, lo, hi, each) => {
    const s0 = l.way > 0 ? lo - l.from : l.from + l.long - hi,
      s1 = l.way > 0 ? hi - l.from : l.from + l.long - lo,
      n = l.cars.length;
    for (let i = Math.floor((s0 - l.speed * T.now) / l.gap) - 1; i <= Math.ceil((s1 - l.speed * T.now) / l.gap) + 1; i++) {
      const k = ((i % n) + n) % n,
        p = T.place(l, k, T.now);
      if (p >= lo && p <= hi) each(k);
    }
  };
  T.within = near;
  return T;
}
