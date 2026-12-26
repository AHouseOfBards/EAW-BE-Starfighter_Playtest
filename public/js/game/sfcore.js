// The place on a big ship or a station that stands for the whole of it: what a raid's last target is marked at, and
// what a pilot's lock on it points to. The middle of its box is no good for that: a ring of a station has nothing there. So
// it is a place on the hull as it is seen, as near the middle as there is one with a good deal of plating round it and a clear way in.
import { meshHitNormal, solidOf } from './collmesh.js';
import { placeOnUnit } from './sim.js';

// How many places on the hull are looked at, and from how many sides each is tested for a way in.
const PLACES = 300,
  SIDES = 20;
// How far round a place its plating is counted, as a share of the hull's reach; and the share of the sides that has to
// be open.
const ROUND = 0.12,
  OPEN = 0.3;
// (world units off the surface)
const LIFT = 6;

// Of the triangles `T` (nine numbers each): { p, n } the place and the way out from it, in the model's own space, with
// what it was chosen by (`far` from the middle as a share of the reach, `mass` round it and share of sides `open`). Null
// for a model with nothing to see.
export function corePlace(mesh) {
  const T = mesh.T,
    count = T.length / 9;
  const sum = new Float64Array(count);
  let area = 0;
  const sizeOf = i => {
    const e = [0, 1, 2].map(k => T[i + 3 + k] - T[i + k]),
      f = [0, 1, 2].map(k => T[i + 6 + k] - T[i + k]);
    return [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
  };
  for (let t = 0; t < count; t++) {
    area += Math.hypot(...sizeOf(t * 9)) / 2;
    sum[t] = area;
  }
  if (!(area > 0)) return null;
  // Places spread evenly over its plating.
  const list = [];
  let t = 0;
  for (let s = 0; s < PLACES; s++) {
    const at = ((s + 0.5) / PLACES) * area;
    while (t < count - 1 && sum[t] < at) t++;
    // (where on the triangle: the same places every time, on every page)
    let a = (s * 0.7548776662) % 1,
      b = (s * 0.5698402909) % 1;
    if (a + b > 1) (a = 1 - a), (b = 1 - b);
    const i = t * 9,
      p = [0, 1, 2].map(k => T[i + k] + (T[i + 3 + k] - T[i + k]) * a + (T[i + 6 + k] - T[i + k]) * b);
    list.push({ p, i, far: 0 });
  }
  // (its middle is that of its plating, and its reach where nearly all of that ends: a stray piece far off moves neither)
  const mid = [0, 1, 2].map(k => list.reduce((n, q) => n + q.p[k], 0) / PLACES);
  for (const q of list) q.far = Math.hypot(q.p[0] - mid[0], q.p[1] - mid[1], q.p[2] - mid[2]);
  const reach = list.map(q => q.far).sort((a, b) => a - b)[Math.floor(PLACES * 0.95)],
    round = reach * ROUND;
  for (const q of list) q.far /= reach;
  // (each stands for as much plating as the others: how much lies near one is how many of them do)
  const full = (Math.PI * round * round * PLACES) / area;
  for (const q of list) {
    let n = 0;
    for (const o of list) if (Math.hypot(o.p[0] - q.p[0], o.p[1] - q.p[1], o.p[2] - q.p[2]) < round) n++;
    q.mass = Math.min(1, n / Math.max(1, full));
    q.score = q.far + 0.5 * (1 - q.mass);
  }
  list.sort((a, b) => a.score - b.score);
  let best = null;
  for (const q of list) {
    // (the test only takes from a place's standing: those after this one cannot be better)
    if (best && q.score >= best.score) break;
    const n = sizeOf(q.i),
      len = Math.hypot(...n) || 1;
    // The sides it can be flown at from, over both faces of the plating (a model's may face either way).
    let open = 0,
      out = 0;
    for (let k = 0; k < SIDES; k++) {
      const z = 1 - (2 * k + 1) / SIDES,
        r = Math.sqrt(1 - z * z),
        a = k * 2.399963,
        d = [Math.cos(a) * r, Math.sin(a) * r, z],
        face = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / len;
      if (Math.abs(face) < 0.15) continue;
      const from = q.p.map((v, j) => v + d[j] * reach * 3),
        go = d.map(v => -v * reach * 3);
      const met = meshHitNormal(mesh, ...from, ...go);
      if (met < 0 || met > 0.995) {
        open++;
        out += Math.sign(face);
      }
    }
    q.open = open / SIDES;
    q.n = n.map(v => (v / len) * (out < 0 ? -1 : 1));
    q.score += q.open >= OPEN ? 0.3 * (1 - q.open) : 1;
    if (!best || q.score < best.score) best = q;
  }
  return best;
}

// The same for unit `u`, in its own space (ahead, left, up), found once as the battle is set up: it takes tens of
// milliseconds. It is kept on the ship as `sfCore`, which joined pages are sent. Null where there is no model.
export function coreAt(u) {
  const mesh = solidOf(u.rawModel),
    c = mesh?.T?.length ? corePlace(mesh) : null;
  if (!c) return null;
  // (the model's own space has y aft and x left)
  const [x, y, z] = c.p.map((v, j) => Math.round((v * (u.scale || 1) + c.n[j] * LIFT) * 10) / 10);
  return [-y, x, z];
}

// Where that is in the battle now (in `out`), or the ship's middle.
export function coreOf(u, out = { x: 0, y: 0, z: 0 }) {
  if (u.sfCore) return placeOnUnit(u, u.sfCore[0], u.sfCore[1], u.sfCore[2], out);
  out.x = u.x;
  out.y = u.y;
  out.z = u.z || 0;
  return out;
}
