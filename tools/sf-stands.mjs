// What a thing on a city's land map stands on besides the ground: another building. `standsOn(list)` gives, for a thing `t` of
// `list` (land.things.list or .skyline, each with its `shape`), a function of a place and how high the foot is there: the top
// of what is under it, by the triangles of the other's hull. Only one whose own foot is lower counts, never the thing itself.
import { footAt, overEdge } from '../public/js/game/sflandcity.js';
import { footOf } from '../public/js/game/sflandseat.js';

const CELL = 200,
  N = 24;

// The triangles of a hull by where they lie seen from above, in N by N squares of its box.
const plans = new WeakMap();
function planOf(shape) {
  let p = plans.get(shape);
  if (p) return p;
  const { T, box } = shape,
    at = [],
    step = [0, 1].map(e => (box[e + 3] - box[e]) / N || 1),
    cell = (e, v) => Math.max(0, Math.min(N - 1, Math.floor((v - box[e]) / step[e])));
  for (let i = 0; i < T.length; i += 9) {
    const X = [T[i], T[i + 3], T[i + 6]],
      Y = [T[i + 1], T[i + 4], T[i + 7]];
    for (let a = cell(0, Math.min(...X)); a <= cell(0, Math.max(...X)); a++) for (let b = cell(1, Math.min(...Y)); b <= cell(1, Math.max(...Y)); b++) (at[b * N + a] ||= []).push(i);
  }
  plans.set(shape, (p = { at, cell, box }));
  return p;
}

// (how high its foot is, but for a stem or a pipe that goes on down)
const lowest = t => {
  const { at } = footOf(t.shape),
    all = [];
  for (let i = 0; i < at.length; i += 3) all.push(t.m[2] * at[i] + t.m[6] * at[i + 1] + t.m[10] * at[i + 2] + t.m[14]);
  return all.sort((a, b) => a - b)[all.length >> 2];
};

// (one laid on its side, as a pool's kerbs are: the same hull as it lies, or itself if it stands upright)
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function lying(t) {
  const m = t.m;
  if (Math.abs(m[10]) > 0.9 * Math.hypot(m[2], m[6], m[10])) return t;
  const T = t.shape.T,
    W = new Float32Array(T.length),
    box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let i = 0; i < T.length; i += 3)
    for (let e = 0; e < 3; e++) {
      const v = (W[i + e] = m[e] * T[i] + m[4 + e] * T[i + 1] + m[8 + e] * T[i + 2] + m[12 + e]);
      box[e] = Math.min(box[e], v);
      box[3 + e] = Math.max(box[3 + e], v);
    }
  return { m: ONE, shape: { T: W, box } };
}

export function standsOn(list) {
  const laid = new Map(),
    as = t => laid.get(t) ?? (laid.set(t, lying(t)), laid.get(t));
  const cells = new Map(),
    lows = new Map(),
    low = t => lows.get(t) ?? (lows.set(t, lowest(t)), lows.get(t));
  for (const t of list) {
    if (!t.shape || !footOf(t.shape).at.length) continue;
    const b = t.shape.box,
      r = Math.hypot(Math.max(-b[0], b[3]), Math.max(-b[1], b[4])) * Math.max(Math.hypot(t.m[0], t.m[1]), Math.hypot(t.m[4], t.m[5]));
    for (let i = Math.floor((t.x - r) / CELL); i <= Math.floor((t.x + r) / CELL); i++)
      for (let j = Math.floor((t.y - r) / CELL); j <= Math.floor((t.y + r) / CELL); j++) {
        const k = i * 65536 + j;
        cells.has(k) ? cells.get(k).push(t) : cells.set(k, [t]);
      }
  }
  return t => (x, y, z) => {
    let top = -Infinity;
    for (const o of cells.get(Math.floor(x / CELL) * 65536 + Math.floor(y / CELL)) || []) {
      if (o === t || low(o) > low(t) - 0.5) continue;
      const { m, shape } = as(o),
        d = m[0] * m[5] - m[1] * m[4],
        u = (m[5] * (x - m[12]) - m[4] * (y - m[13])) / d,
        v = (m[0] * (y - m[13]) - m[1] * (x - m[12])) / d,
        { at, cell, box } = planOf(shape),
        T = shape.T;
      if (u < box[0] || u > box[3] || v < box[1] || v > box[4]) continue;
      for (const i of at[cell(1, v) * N + cell(0, u)] || []) {
        const [ax, ay, az, bx, by, bz, cx, cy, cz] = T.subarray(i, i + 9),
          e = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (Math.abs(e) < 1e-9) continue;
        const p = ((by - cy) * (u - cx) + (cx - bx) * (v - cy)) / e,
          q = ((cy - ay) * (u - cx) + (ax - cx) * (v - cy)) / e;
        if (p < -0.001 || q < -0.001 || p + q > 1.001) continue;
        top = Math.max(top, m[10] * (p * az + q * bz + (1 - p - q) * cz) + m[14]);
      }
    }
    return Math.min(top, z);
  };
}

// How far the foot of `t` hangs over what is under it at the worst place, `ground` or another building (`on`: standsOn's for
// it), and whether any of it is on a building. What is within REACH of a roof it stands on is held by that: a slit between two
// houses back to back, or a corner that comes a little out over an edge. And no foot is flatter than it is made.
const REACH = 16;
export function hangsBy(t, ground, on, reach = REACH) {
  const { at, flat } = footOf(t.shape),
    m = t.m;
  let gap = -Infinity,
    held = false;
  for (let i = 0; i < at.length; i += 3) {
    const [a, b, c] = at.subarray(i, i + 3),
      x = m[0] * a + m[4] * b + m[8] * c + m[12],
      y = m[1] * a + m[5] * b + m[9] * c + m[13],
      z = m[2] * a + m[6] * b + m[10] * c + m[14],
      g = ground(x, y);
    let o = z - g > 0.5 ? on(x, y, z) : -Infinity;
    if (z - Math.max(g, o) > 1)
      for (let k = 3; k <= reach; k += 2) for (let e = 0; e < 12; e++) o = Math.max(o, on(x + k * Math.cos((e * Math.PI) / 6), y + k * Math.sin((e * Math.PI) / 6), z));
    if (o > g) held = true;
    gap = Math.max(gap, z - Math.max(g, o) - (o > g ? flat * Math.abs(m[10]) : 0));
  }
  return { gap, held };
}

// What is wrong with a thing built out over an edge (`held: 'edge'`), or null: some of its foot is in the ground, and all of
// it where the ground under it is highest.
export function offEdge(t, ground) {
  const air = overEdge(t.shape, t.m, ground);
  return air < 1 ? null : `hangs ${air.toFixed(1)} over the ground on its high side`;
}

// (`held: 'flat'`, a bed whose rim is under a bank: no part of it over the ground, and it may lie deep on one side)

// The same for one that goes across from roof to roof (`held: 'span'`): some of its foot is on another building or in one.
export function offSpan(t, ground, on) {
  const foot = footAt(t.shape, t.m),
    held = (x, y, z) => z - Math.max(ground(x, y), on(x, y, z)) < 1;
  // (between its corners too)
  return foot.some(p => foot.some(q => [0, 0.1, 0.2, 0.3, 0.4, 0.5].some(k => held(...p.map((v, e) => v + (q[e] - v) * k))))) ? null : 'is held by nothing';
}
