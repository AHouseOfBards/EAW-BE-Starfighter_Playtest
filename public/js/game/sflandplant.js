// The trees and bushes of a battle over a land map, as they are for eyes that go past them close by. The game's own have
// some hundred triangles each: a trunk with a few cards of leaves about it, lit as flat boards, that never move. Here, from
// each model's own parts and pictures,
//   more of its cards of leaves stand about it, turned and set between those it has, none reaching further out than they do
//     (`plantOf`): its trunk, its height and what is solid of it (sflandthings.js) are as they were;
//   its leaves are lit as one round crown, darker within and light through against the sun, each plant a little of its own
//     colour (`plantLook`);
//   it sways in the wind, more the higher up, and bends from craft that go by low and from blasts (`Sway`): all of that is
//     worked out where it is drawn, for grass (sflandtufts.js) as well. Nothing here is more than looks.
import * as THREE from 'three';
import { gfx } from '../gfx.js';
import { lighting } from '../model.js';
import { dotsOf } from './sflandsky.js';
import { SHADE_GLSL } from './sfclouds.js';
import { hazeSun } from './sflandtex.js';
import { ROOF, ROOF_GLSL } from './sflandroof.js';
import { landWind } from './sfweather.js';

const TURN = 2.399963; // (the golden angle: no two near each other look the same way)
// As many triangles as a plant is filled up to, how many more of each card there may be, and
// how many leaves deep a tree's crown is at most.
const FULL = 760,
  MORE = 3,
  THICK = 2.3;
// How far a leaf's picture is let in at its edges (a share of the whole picture).
const EDGE = 0.008;
// One of more triangles than this (a whole clump of trees in one model) has only half its leaves far off, and in the water
// and the shadow map: hundreds of them stand in a wood.
export const HEAVY = 1400;
// From how far off those, and the ones added, are drawn less and less, and from where on not at all.
export const THIN = [800, 2100];
// From here on (units) a low plant is drawn with every FEWERth of its leaves, each as much larger: it is a dozen dots high there, and
// there are thousands in view.
export const SMALL = 1300;
const FEWER = 3;

// ---- the wind, and what bends them

const PUSHES = 12;
// How low a craft goes by for plants to feel it (units over them), and how far off that is still drawn.
const NEAR = { high: 150, far: 900, gap: 34, life: 2.2 };
export const SWAY = {
  // the way the wind blows, how hard, and the time
  wind: { value: new THREE.Vector4(1, 0, 0.3, 0) },
  // where something pushes: x, y, how hard (less than nothing: they swing back), how wide
  push: { value: Array.from({ length: PUSHES }, () => new THREE.Vector4(0, 0, 0, 1)) },
  // the craft that is watched from outside, and how far round it no leaf may hide it (0: none is watched)
  watch: { value: new THREE.Vector4(0, 0, 0, 0) }
};
// (gpu/programs-sf.js has the same: change both together) How far something at `h` over its foot at `at` is moved; `loose`:
// how easily it bends, `give`: how much it gives way to a push.
export const SWAY_GLSL = `
  uniform vec4 wind; uniform vec4 push[${PUSHES}];
  vec3 swayed(vec2 at, float h, float phase, float loose, float give) {
    float a = dot(at, wind.xy), t = wind.w;
    float gust = 0.6 + 0.4 * sin(a * 0.011 - t * 1.25) + 0.22 * sin(a * 0.036 - t * 2.7 + at.x * 0.013);
    float far = (0.035 * h + 0.00042 * h * h) * wind.z * loose;
    vec2 to = wind.xy * gust * far + vec2(-wind.y, wind.x) * far * 0.3 * sin(t * 1.9 + phase * 6.3 + a * 0.02);
    float low = min(h, 13.0), down = 0.0;
    for (int i = 0; i < ${PUSHES}; i++) {
      vec4 p = push[i];
      // (the strongest come first, and most often there are none: every corner of every leaf went through all of them)
      if (p.z == 0.0) break;
      vec2 d = at - p.xy;
      float r = length(d), f = p.z * give * max(0.0, 1.0 - r / p.w);
      f *= 0.75 + 0.35 * sin(t * 21.0 + phase * 9.0);
      to += d / max(r, 1.0) * f * low;
      down += abs(f) * low;
    }
    float l = length(to), most = max(h * 0.85, 0.001);
    to *= most / (most + l);
    return vec3(to, -min(h * 0.75, down * 0.45 + dot(to, to) / (2.0 * max(h, 1.0))));
  }`;

export class Sway {
  constructor(land) {
    this.land = land;
    this.list = [];
    this.gone = new Map();
    this.wind = 0;
  }
  // Something pushes at (x, y), as hard as `much` (1: flat on the ground), over `wide`.
  at(x, y, much, wide) {
    if (this.list.length > 80) this.list.shift();
    this.list.push({ x, y, much, wide, age: 0 });
  }
  frame(world, dt, eye) {
    const land = this.land,
      W = landWind(land, world.time),
      hard = Math.min(1.9, 0.12 + W.speed / 42),
      wind = SWAY.wind.value;
    this.wind += (hard - this.wind) * Math.min(1, dt * 1.5);
    wind.set(W.x, W.y, this.wind, world.time % 5026.548);
    for (const u of world.units) {
      if (!u.isFighter || u.dead || !((u.speed || 0) > 20) || (u.hyper && !u.hyper.shown)) continue;
      if (Math.hypot(u.x - eye.x, u.y - eye.y) > NEAR.far) continue;
      const over = (u.z || 0) - land.surfaceAt(u.x, u.y),
        up = Math.max(0, Math.min(1, 1 - over / NEAR.high));
      if (!up) continue;
      const owed = (this.gone.get(u) ?? NEAR.gap) + u.speed * dt;
      this.gone.set(u, owed % NEAR.gap);
      if (owed < NEAR.gap) continue;
      const size = Math.max(0.7, Math.min(1.7, (u.visualRadius || 12) / 14)),
        own = u.id === world.possessedEntityId ? 1.2 : 1;
      this.at(u.x, u.y, Math.min(1, up * up * size * own * (0.45 + Math.min(0.6, u.speed / 400))), 34 + 26 * size);
    }
    // the strongest and nearest of them; each swings back and forth a little as it dies down
    const now = [];
    let n = 0;
    for (const p of this.list) {
      p.age += dt;
      if (p.age > NEAR.life) continue;
      this.list[n++] = p;
      const s = p.much * Math.min(1, p.age * 9) * Math.exp(-p.age * 2) * Math.cos(p.age * 4.2);
      now.push([Math.abs(s) / (1 + Math.hypot(p.x - eye.x, p.y - eye.y) / 250), p, s]);
    }
    this.list.length = n;
    now.sort((a, b) => b[0] - a[0]);
    SWAY.push.value.forEach((v, i) => (now[i] ? v.set(now[i][1].x, now[i][1].y, now[i][2], now[i][1].wide * (0.7 + now[i][1].age * 0.5)) : v.set(0, 0, 0, 1)));
  }
}

// ---- a plant's shape

// Its triangles in lots that share corners.
function lotsOf(idx, n) {
  const up = Int32Array.from({ length: n }, (_, i) => i),
    top = i => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    };
  for (let i = 0; i + 2 < idx.length; i += 3) up[top(idx[i + 1])] = up[top(idx[i + 2])] = top(idx[i]);
  const lots = new Map();
  for (let i = 0; i + 2 < idx.length; i += 3) {
    const k = top(idx[i]);
    if (!lots.has(k)) lots.set(k, []);
    lots.get(k).push(idx[i], idx[i + 1], idx[i + 2]);
  }
  return [...lots.values()];
}

// Many pictures of leaves are nearly black, as they were lit from all round: how much lighter they are to be drawn, and how
// light they are then (0 to 1).
function gainOf(dots) {
  if (!dots) return [1, 0];
  let s = 0,
    n = 0;
  for (let i = 0; i < dots.px.length; i += 4)
    if (dots.px[i + 3] > 128) {
      s += 0.3 * dots.px[i] + 0.59 * dots.px[i + 1] + 0.11 * dots.px[i + 2];
      n++;
    }
  const mean = s / Math.max(1, n) / 255,
    gain = n ? Math.min(1.35, Math.max(1, 0.22 / Math.max(0.004, mean))) : 1;
  return [gain, mean * gain];
}

// The alpha a part of a plant is cut out at, 0 for one that is solid. (Every one with holes in its picture is cut out,
// those the land game blends too, which have no number for it: drawn solid they were flat boards. Nor is it always known
// yet: it is read from the effect's file, which may come later than the model.)
export const cutOf = material => (material.transparent ? Math.max(material.uniforms.alphaRef?.value ?? 0, 0) || CUT : 0);
const CUT = 0.35;

// The light our own trees have worked out in their files, in what is a corner's colour elsewhere: [x, y, z, w], of what comes
// from the way d the share w + d·(x, y, z) gets there through the rest of the tree and of its wood. Null in a model with none.
function bakedOf(color, turn) {
  if (!color || color.itemSize < 4 || !color.array.some(q => q !== 1)) return null;
  const out = new Float32Array(color.count * 4),
    v = new THREE.Vector3();
  for (let i = 0; i < color.count; i++) {
    v.fromBufferAttribute(color, i).applyMatrix3(turn).toArray(out, i * 4);
    out[i * 4 + 3] = color.getW(i);
  }
  return out;
}
// (how light it lies under an even sky: more of that is over it than under it)
const openAt = (B, i) => Math.min(1, 0.12 + 0.95 * Math.max(0, B[i * 4 + 3] + 0.45 * B[i * 4 + 2]));

// (`points`: with where its leaves are, [x, y, z, how much] in a row, for sfcrown.js)
// The model's parts, `meshes`, as they stand in it: { P, N, U, idx, cut, picture, material, leaf (is it leaves) }.
export async function piecesOf(meshes, points = false) {
  const out = [],
    v = new THREE.Vector3(),
    seen = new Set();
  for (const o of meshes) {
    const g = o.geometry,
      n = g.attributes.position.count,
      map = o.material.uniforms?.map?.value,
      cut = cutOf(o.material),
      idx = g.index ? [...g.index.array] : Array.from({ length: n }, (_, i) => i),
      P = new Float32Array(n * 3),
      N = new Float32Array(n * 3),
      nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    const box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(o.matrixWorld).toArray(P, i * 3);
      for (let k = 0; k < 3; k++) {
        box[k] = Math.min(box[k], P[i * 3 + k]);
        box[k + 3] = Math.max(box[k + 3], P[i * 3 + k]);
      }
      if (g.attributes.normal) v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(nm).normalize().toArray(N, i * 3);
      else N[i * 3 + 2] = 1;
    }
    const B = bakedOf(g.attributes.color, nm);
    // (the backs of leaves, which some mods have as a model of their own: here a leaf is seen from both sides)
    const like = [map?.name || map?.uuid, idx.length, ...box.map(q => q.toFixed(1))].join('|');
    if (cut && seen.has(like)) continue;
    seen.add(like);
    const dots = cut && map?.name ? await dotsOf(map.name) : null,
      U = g.attributes.uv?.array;
    // how much of a lot is clear in its picture: bark has none, leaves have
    const clear = lot => {
      if (!dots || !U) return cut ? 1 : 0;
      let c = 0,
        all = 0;
      for (let i = 0; i < lot.length; i += 3)
        for (const [a, b] of [
          [0.33, 0.33],
          [0.1, 0.1],
          [0.8, 0.1],
          [0.1, 0.8],
          [0.45, 0.1],
          [0.1, 0.45],
          [0.45, 0.45]
        ]) {
          const at = k => U[lot[i] * 2 + k] * (1 - a - b) + U[lot[i + 1] * 2 + k] * a + U[lot[i + 2] * 2 + k] * b,
            x = at(0) - Math.floor(at(0)),
            y = at(1) - Math.floor(at(1));
          all++;
          if (dots.px[(Math.min(dots.h - 1, Math.floor(y * dots.h)) * dots.w + Math.min(dots.w - 1, Math.floor(x * dots.w))) * 4 + 3] < 110) c++;
        }
      return c / all;
    };
    const lots = lotsOf(idx, n)
      .map(lot => ({ lot, clear: clear(lot) }))
      .map(l => ({ ...l, leaf: l.clear > 0.1 }));
    out.push({ P, N, B, points: points && dots && U ? leafPoints(lots, P, U, dots) : [], U: U || new Float32Array(n * 2), cut, gain: gainOf(dots)[0], light: gainOf(dots)[1], material: o.material, lots });
  }
  return out;
}

// Where the leaves of `lots` are by what is not clear in their picture: [x, y, z, how much leaf] in a row.
function leafPoints(lots, P, U, dots) {
  const out = [],
    N = 10;
  for (const { lot, leaf } of lots) {
    if (!leaf) continue;
    for (let i = 0; i < lot.length; i += 3) {
      const [a, b, c] = [lot[i], lot[i + 1], lot[i + 2]],
        e = [0, 1, 2].map(k => P[b * 3 + k] - P[a * 3 + k]),
        f = [0, 1, 2].map(k => P[c * 3 + k] - P[a * 3 + k]),
        size = Math.hypot(e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]) / 2 / 55;
      for (let q = 0; q < N; q++)
        for (let r = 0; r < N - q; r++) {
          const s = (q + 0.33) / N,
            t = (r + 0.33) / N,
            [x, y] = [0, 1].map(k => U[a * 2 + k] * (1 - s - t) + U[b * 2 + k] * s + U[c * 2 + k] * t).map(v => v - Math.floor(v));
          if (dots.px[(Math.min(dots.h - 1, Math.floor(y * dots.h)) * dots.w + Math.min(dots.w - 1, Math.floor(x * dots.w))) * 4 + 3] < 90) continue;
          out.push(P[a * 3] + e[0] * s + f[0] * t, P[a * 3 + 1] + e[1] * s + f[1] * t, P[a * 3 + 2] + e[2] * s + f[2] * t, size);
        }
    }
  }
  return out;
}

// Puts a plainer form of the low plant `o` (plantOf) after it in its list of corners, for far off: a few of its leaves, larger. Its own
// first, then those added to it: { from, own, all } (how many corners each has), or null where it has few leaves as it is.
function fewer(o) {
  const from = o.idx.length,
    grow = Math.sqrt(FEWER),
    of = goes => {
      let n = 0;
      for (const l of o.lots) {
        if (l.goes !== goes || (l.leaf && n++ % FEWER)) continue;
        const list = o.idx.slice(l.at, l.at + l.many);
        if (!l.leaf) {
          o.idx.push(...list);
          continue;
        }
        const corners = [...new Set(list)],
          mid = [0, 1, 2].map(k => corners.reduce((s, i) => s + o.pos[i * 3 + k], 0) / corners.length),
          now = new Map();
        for (const i of corners) {
          now.set(i, o.pos.length / 3);
          for (let k = 0; k < 3; k++) o.pos.push(mid[k] + (o.pos[i * 3 + k] - mid[k]) * grow);
          for (const [list, n] of [
            [o.nrm, 3],
            [o.uv, 2],
            [o.leaf, 4],
            [o.light, 4]
          ])
            for (let k = 0; k < n; k++) list.push(list[i * n + k]);
        }
        o.idx.push(...list.map(i => now.get(i)));
      }
      return o.idx.length - from;
    };
  if (o.lots.filter(l => l.leaf && !l.goes).length < FEWER * 3) return null;
  const own = of(false);
  return { from, own, all: of(true) };
}

// How many leaves deep `leaves` are, seen from two sides, where there are any.
function thickOf(leaves) {
  let deep = 0,
    size = 0;
  for (const { p, corners } of leaves) for (const i of corners) size = Math.max(size, Math.abs(p.P[i * 3]), Math.abs(p.P[i * 3 + 1]), Math.abs(p.P[i * 3 + 2]));
  const cell = (2.01 * size) / 40;
  for (const side of [0, 1]) {
    const seen = new Map();
    for (const { p, l } of leaves)
      for (let k = 0; k < l.lot.length; k += 3) {
        const [a, b, c] = [0, 1, 2].map(q => [p.P[l.lot[k + q] * 3 + side], p.P[l.lot[k + q] * 3 + 2]]),
          area = (Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2) * (1 - l.clear);
        for (let u = 0; u < 6; u++)
          for (let v = 0; v < 6 - u; v++) {
            const e = (u + 0.33) / 6,
              f = (v + 0.33) / 6,
              at = Math.floor((a[0] + (b[0] - a[0]) * e + (c[0] - a[0]) * f + size) / cell) * 64 + Math.floor((a[1] + (b[1] - a[1]) * e + (c[1] - a[1]) * f + size) / cell);
            seen.set(at, (seen.get(at) || 0) + area / 21);
          }
      }
    for (const v of seen.values()) deep += v / Math.max(1, seen.size) / (cell * cell) / 2;
  }
  return deep;
}

// Finds the point of the edges `wood` ([from, to] of each in a row) next to a point, if it is nearer than `best` (squared):
// [how far (squared), the point], else null. The edges lie in boxes in boxes, so few of them are looked at: a tree of
// ours has thousands of leaves and of edges, and to hold every one against every other took half of a map's loading.
export function edgesOf(wood) {
  const W = Float64Array.from(wood),
    ids = Array.from({ length: W.length / 6 }, (_, i) => i * 6);
  const boxOf = list => {
    const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (const k of list)
      for (let a = 0; a < 6; a++) {
        if (W[k + a] < b[a % 3]) b[a % 3] = W[k + a];
        if (W[k + a] > b[(a % 3) + 3]) b[(a % 3) + 3] = W[k + a];
      }
    return b;
  };
  const make = list => {
    const b = boxOf(list);
    if (list.length <= 6) return { b, list };
    const a = [0, 1, 2].reduce((m, c) => (b[c + 3] - b[c] > b[m + 3] - b[m] ? c : m), 0);
    list.sort((i, j) => W[i + a] + W[i + a + 3] - W[j + a] - W[j + a + 3] || i - j);
    return { b, one: make(list.slice(0, list.length >> 1)), two: make(list.slice(list.length >> 1)) };
  };
  const top = make(ids),
    off = (b, x, y, z) => Math.max(b[0] - x, 0, x - b[3]) ** 2 + Math.max(b[1] - y, 0, y - b[4]) ** 2 + Math.max(b[2] - z, 0, z - b[5]) ** 2;
  return (x, y, z, best) => {
    let first = -1,
      px = 0,
      py = 0,
      pz = 0;
    // (of two as near, the first in the row: what is drawn must not hang on how they were sorted. The hair more is for
    // what is lost in reckoning a box's distance and an edge's in two ways)
    const look = n => {
      if (!n.list) {
        const d = off(n.one.b, x, y, z),
          e = off(n.two.b, x, y, z);
        for (const [m, far] of d <= e ? [[n.one, d], [n.two, e]] : [[n.two, e], [n.one, d]]) if (far <= best * 1.000001) look(m);
        return;
      }
      for (const k of n.list) {
        const ex = W[k + 3] - W[k],
          ey = W[k + 4] - W[k + 1],
          ez = W[k + 5] - W[k + 2],
          s = Math.max(0, Math.min(1, ((x - W[k]) * ex + (y - W[k + 1]) * ey + (z - W[k + 2]) * ez) / (ex * ex + ey * ey + ez * ez || 1))),
          ax = W[k] + ex * s,
          ay = W[k + 1] + ey * s,
          az = W[k + 2] + ez * s,
          d = (ax - x) ** 2 + (ay - y) ** 2 + (az - z) ** 2;
        if (d < best || (d === best && first >= 0 && k < first)) {
          best = d;
          first = k;
          px = ax;
          py = ay;
          pz = az;
        }
      }
    };
    look(top);
    return first < 0 ? null : [best, [px, py, pz]];
  };
}

// The plant whose drawn parts are `meshes` (placed as in its model): [{ geo, material (its model's own), cut }], one for
// each of its materials, with how much lighter its leaves are drawn (`gain`) and how many
// of its corners are the model's own (`own`), first of all. `tree`: a tree, else a bush.
// `own`: just as it is, with no leaves added or left out.
const ALL = [0, 0, 0, 1];
export async function plantOf(meshes, tree, own = false) {
  const parts = await piecesOf(meshes),
    leaves = [],
    wood = [];
  let low = Infinity,
    high = -Infinity;
  for (const p of parts)
    for (const l of p.lots) {
      const corners = [...new Set(l.lot)];
      for (const i of corners) {
        low = Math.min(low, p.P[i * 3 + 2]);
        high = Math.max(high, p.P[i * 3 + 2]);
      }
      if (l.leaf) leaves.push({ p, l, corners });
      else
        for (let i = 0; i < l.lot.length; i += 3)
          for (const [a, b] of [
            [0, 1],
            [1, 2],
            [2, 0]
          ])
            if (l.lot[i + a] < l.lot[i + b] || b === 0) wood.push(...[l.lot[i + a], l.lot[i + b]].flatMap(c => [p.P[c * 3], p.P[c * 3 + 1], p.P[c * 3 + 2]]));
    }
  if (!parts.length) return [];
  const tall = Math.max(1, high - low);
  let mx = 0,
    my = 0,
    m = 0,
    under = Infinity,
    over = -Infinity;
  for (const { p, corners } of leaves)
    for (const i of corners) {
      mx += p.P[i * 3];
      my += p.P[i * 3 + 1];
      m++;
      under = Math.min(under, p.P[i * 3 + 2]);
      over = Math.max(over, p.P[i * 3 + 2]);
    }
  if (m) {
    mx /= m;
    my /= m;
  }
  // where each hangs on its trunk, how far out it reaches from there, and how high
  // (`wood`: the edges of its trunk and branches, which may be long: a stalk of bamboo has corners at its ends only)
  const nearest = tree && wood.length ? edgesOf(wood) : null;
  for (const q of leaves) {
    const { p, corners } = q;
    let best = Infinity;
    q.at = [mx, my, corners.reduce((s, i) => s + p.P[i * 3 + 2], 0) / corners.length];
    if (tree && wood.length)
      for (const i of corners) {
        const near = nearest(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2], best);
        if (near) [best, q.at] = near;
      }
    // (one that hangs free of its trunk is not turned about it: it would float)
    q.free = tree && wood.length > 0 && Math.sqrt(best);
    q.out = Math.max(...corners.map(i => Math.hypot(p.P[i * 3] - q.at[0], p.P[i * 3 + 1] - q.at[1])), 0.01);
    const zs = corners.map(i => p.P[i * 3 + 2]);
    q.low = Math.max(...zs) - Math.min(...zs);
    q.flat = q.low < q.out * 0.7;
  }
  // (the widest its crown is about each trunk: what is near that is out in the light)
  const wide = Math.max(1, ...leaves.map(q => q.out)),
    tris = leaves.reduce((s, q) => s + q.l.lot.length / 3, 0),
    trunks = Math.max(1, Math.min(4, Math.round((Math.max(...leaves.map(q => Math.hypot(q.at[0] - mx, q.at[1] - my)), 0) / wide) * 2))),
    // (one whose crown hides what is behind it already gets fewer, or it is a solid shape)
    thin = Math.max(0, Math.floor(THICK / Math.max(0.01, thickOf(leaves)) - 0.5)),
    boughs = tree && leaves.filter(q => q.flat).length > leaves.length * 0.6,
    more = !tris || own ? 0 : Math.min(boughs ? 1 : MORE, [0, 1][gfx.shader | 0] ?? MORE, tree ? thin : MORE, Math.max(0, Math.floor((FULL * trunks) / tris - 0.5)));
  const out = parts.map(p => ({ p, pos: [], nrm: [], uv: [], leaf: [], light: [], idx: [], lots: [] }));
  // Puts lot `q` into the shape, `f` moving each of its corners.
  // `leaf`: it is one, and its picture is let in a little at its edges: what lies past them in the file (the other side of
  // it, or a strip of bark) came through there as a row of dots in the air.
  // `goes`: whether it is one of those that are not there far off.
  const put = (o, p, lot, f, leaf = false, goes = false) => {
    if (!tree) o.lots.push({ at: o.idx.length, many: lot.length, leaf, goes });
    const now = new Map(),
      mid = [0, 0],
      by = [1, 1];
    if (leaf)
      for (const a of [0, 1]) {
        let lo = Infinity,
          hi = -Infinity;
        for (const i of lot) {
          lo = Math.min(lo, p.U[i * 2 + a]);
          hi = Math.max(hi, p.U[i * 2 + a]);
        }
        mid[a] = (lo + hi) / 2;
        if (hi > lo) by[a] = 1 - Math.min(0.1, (2 * EDGE) / (hi - lo));
      }
    for (const i of lot) {
      if (!now.has(i)) {
        now.set(i, o.pos.length / 3);
        f(i);
        o.uv.push(...[0, 1].map(a => mid[a] + (p.U[i * 2 + a] - mid[a]) * by[a]));
      }
      o.idx.push(now.get(i));
    }
  };
  parts.forEach((p, k) => {
    for (const { lot, leaf } of p.lots)
      if (!leaf)
        put(out[k], p, lot, i => {
          out[k].pos.push(p.P[i * 3], p.P[i * 3 + 1], p.P[i * 3 + 2]);
          out[k].nrm.push(p.N[i * 3], p.N[i * 3 + 1], p.N[i * 3 + 2]);
          const B = own && p.B;
          out[k].leaf.push(0, B ? openAt(B, i) : 1, 0, 0);
          out[k].light.push(...(B ? B.subarray(i * 4, i * 4 + 4) : ALL));
        });
  });
  const mid = (under + over) / 2,
    half = Math.max(1, (over - under) / 2);
  // (all of its own first, so a tree far off is drawn without the rest)
  const spare = j => !own && tris > HEAVY && j % 2 > 0;
  leaves.forEach((q, j) => spare(j) || leafOf(q, j, 0));
  for (const o of out) o.own = o.idx.length;
  leaves.forEach((q, j) => spare(j) && leafOf(q, j, 0, true));
  for (let c = 1; c <= more; c++) leaves.forEach((q, j) => leafOf(q, j, c));
  // (`goes`: it is not there far off)
  function leafOf(q, j, c, goes = c > 0) {
    if (c && q.free > Math.max(1.5, wide * 0.12)) return;
    const { p, l } = q,
      o = out[parts.indexOf(p)];
    // the next of the same trunk's higher up: those between grow as far out as lies between
    let gap = Infinity;
    if (c && tree && q.flat)
      for (const r of leaves) {
        const d = r.at[2] - q.at[2];
        if (r.flat && d > tall * 0.03 && d < gap && Math.hypot(r.at[0] - q.at[0], r.at[1] - q.at[1]) < wide * 0.4) gap = d;
      }
    const s = c / (more + 1),
      between = c && gap < tall * 0.4,
      turn = c ? c * TURN + j * 0.7 : 0,
      size = !c ? 1 : between ? 0.93 - 0.06 * c : 1 - 0.13 * c,
      // (close over the bough it is of: set evenly between two of them they filled a fir up to a green ball)
      lift = between ? gap * 0.14 * c : 0,
      tip = c ? Math.sin(j * 5.1 + c * 2.3) * 0.12 : 0,
      cos = Math.cos(turn) * size,
      sin = Math.sin(turn) * size,
      // (a bush's sheets lie nearly flat, for eyes high over them: those added stand up out of it, askew, so it is a heap)
      rise = !tree && c && q.low < q.out * 0.75 ? [0, 0.8, 1.15, 0.5][c] : 0,
      ux = Math.cos(turn * 1.7 + 0.5),
      uy = Math.sin(turn * 1.7 + 0.5),
      phase = (j * 0.618034 + c * 0.37) % 1;
    put(o, p, l.lot, i => {
      const dx = p.P[i * 3] - q.at[0],
        dy = p.P[i * 3 + 1] - q.at[1],
        h = (p.P[i * 3 + 2] - q.at[2]) * (tree ? size : 1),
        across = (dy * cos + dx * sin) * ux - (dx * cos - dy * sin) * uy,
        back = across * (Math.cos(rise) - 1) - h * Math.sin(rise),
        x = dx * cos - dy * sin - uy * back,
        y = dx * sin + dy * cos + ux * back,
        r = Math.hypot(x, y),
        // (none lower than its foot)
        z = rise ? q.at[2] + h * Math.cos(rise) + (across + q.out * 0.25) * Math.sin(rise) : Math.max(low, q.at[2] + lift + h + tip * r),
        up = Math.max(-1, Math.min(1, (z - mid) / half));
      o.pos.push(q.at[0] + x, q.at[1] + y, z);
      // (round, as the whole crown is)
      const nx = (x + q.at[0] - (tree ? q.at[0] : mx)) / wide,
        ny = (y + q.at[1] - (tree ? q.at[1] : my)) / wide,
        nz = 0.35 + 0.55 * up,
        L = Math.hypot(nx, ny, nz) || 1;
      const B = own && p.B;
      // (one of ours has its boughs' own ways, and its own light)
      if (B) o.nrm.push(p.N[i * 3], p.N[i * 3 + 1], p.N[i * 3 + 2]);
      else o.nrm.push(nx / L, ny / L, nz / L);
      o.light.push(...(B ? B.subarray(i * 4, i * 4 + 4) : ALL));
      // (a fir's boughs are told apart by the dark between them: each is light at its tips and dark at its trunk)
      const tier = tree && q.flat,
        outer = tier ? Math.min(1, r / q.out) ** 1.5 : Math.min(1, r / (wide * Math.max(0.35, 1 - 0.6 * Math.max(0, up))));
      if (B) o.leaf.push(Math.min(1, r / q.out), openAt(B, i) * (0.92 + 0.16 * phase), phase, 1);
      else o.leaf.push(Math.min(1, r / q.out), Math.min(1, (tier ? 0.44 + 0.66 * outer : 0.7 + 0.3 * outer) * (0.88 + 0.12 * up) * (0.84 + 0.32 * phase)), phase + (goes ? 2 : 0), 1);
    }, true, goes);
  }
  for (const o of out) o.far = tree ? null : fewer(o);
  return out
    .filter(o => o.idx.length)
    .map(o => {
      const geo = new THREE.BufferGeometry(),
        f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
      geo.setAttribute('position', f(o.pos, 3));
      geo.setAttribute('normal', f(o.nrm, 3));
      geo.setAttribute('uv', f(o.uv, 2));
      geo.setAttribute('leaf', f(o.leaf, 4));
      geo.setAttribute('light', f(o.light, 4));
      geo.setIndex(o.pos.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(o.idx), 1) : new THREE.BufferAttribute(new Uint16Array(o.idx), 1));
      geo.computeBoundingBox();
      return { geo, material: o.p.material, cut: o.p.cut, gain: o.p.gain, light: o.p.cut ? o.p.light : 0, own: o.own, far: o.far };
    });
}

// What a plant's `seen` has more of where it takes turns with a plainer one: once this, and the plainer one twice. Four times
// this besides where a picture of it takes its place at the end of what is said there (sffarwoods.js).
export const SWAPS = 100000;
// From how far to how far off that is: over a quarter of the way, or a craft at speed sees them all change at once. (From 616
// to 640 it was seen on every flight.) A giant fills the
// view from further off, so it changes further off too, as much further as LATER says: `seen` has ten times SWAPS more.
export const SWAP = [900, 1200];
export const LATER = 1.5;
// How tall a giant is, and from where to where a tree `tall` high turns into its plainer one.
const GIANT = 400;
export const swapAt = tall => SWAP.map(v => v * (tall > GIANT ? LATER : 1));

// ---- how it is drawn (gpu/programs-sf.js has its twin for WebGPU: change both together)

// From where on, as a share of how far it is drawn, a plant goes.
export const FADES = 0.82;
// Where a picture takes a tree's place it has come by this share of that way, and only then does the tree go behind it: with
// both going at once the country behind was seen through them.
export const COMES = 0.93;
// What goes, goes a tuft of leaves at a time, in tufts that hold still on the tree: dots of the screen were seen as dots. They
// are longer than wide, as leaves hang.
// 0 to 1 at each place, about as much of each. (gpu/plantlight.js has its twin)
export const TUFTS = `float tufts(vec3 p) {
    vec3 q = p * vec3(1.25, 1.25, 0.5) + 1.4 * sin(p.yzx * 0.6 + vec3(0.0, 2.1, 4.2)), s = sin(q + 0.6 * q.zxy);
    return clamp(smoothstep(-2.3, 2.3, s.x + s.y + s.z), 0.002, 0.998);
  }`;
const VERT = `
  attribute vec4 leaf; attribute vec4 light; attribute vec4 own; attribute float seen;
  uniform vec4 look; uniform vec3 sunDir;
  varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorld; varying vec4 vLeaf; varying vec4 vOwn; varying float vSwap; varying float vLit; varying vec3 vLamp;
  uniform sampler2D glow; uniform vec4 deep, reach;
  ${SWAY_GLSL}
  void main() {
    vec3 at = (instanceMatrix * vec4(position, 1.0)).xyz, foot = instanceMatrix[3].xyz;
    // (one of two that take turns: near by this one, past that a plainer one. How far it is gone: under 0 for the plainer)
    float turns = floor(seen / ${SWAPS}.0), until = seen - turns * ${SWAPS}.0, off = distance(cameraPosition, foot.xyz), late = step(9.5, turns), swap = smoothstep(${SWAP[0]}.0, ${SWAP[1]}.0, off / mix(1.0, ${LATER.toFixed(1)}, late));
    turns -= 10.0 * late;
    // (one that a picture takes the place of at its end goes dot by dot: sffarwoods.js)
    float ends = step(3.5, turns), gone = until > 0.0 ? smoothstep(${FADES} * until, until, off) : 0.0; turns -= 4.0 * ends;
    vSwap = turns < 0.5 ? 0.0 : turns < 1.5 ? swap : swap - 1.0;
    if (ends > 0.5 && gone > 0.0) vSwap = smoothstep(${COMES} * until, until, off);
    // (far off it is let down into the ground, and gone before its tile is)
    float k = 1.0 - gone * (1.0 - ends);
    if (abs(vSwap) > 0.999) k = 0.0;
    // (one that is not there, or that stands out of view in a tile that is in it, is let go at once: half the corners of a wood)
    float size = length(instanceMatrix[0].xyz), round = reach.y * size * 1.15 + 12.0;
    vec4 mid = projectionMatrix * viewMatrix * vec4(foot + instanceMatrix[2].xyz * reach.x, 1.0);
    if (k <= 0.0 || reach.y > 0.0 && (mid.w < -round || abs(mid.x) > mid.w + round * length(vec2(1.0, projectionMatrix[0][0])) || abs(mid.y) > mid.w + round * length(vec2(1.0, projectionMatrix[1][1])))) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
    at = mix(foot, at, k);
    // (its wood grows out from its middle as its leaves come before the picture: whole at once, it stood there as a bare dark tree)
    if (look.x <= 0.0 && ends > 0.5 && vSwap > 0.0) at.xy = mix(foot.xy, at.xy, 1.0 - smoothstep(0.15, 0.7, vSwap));
    float h = max(0.0, at.z - foot.z), turn = fract(leaf.z), phase = turn + own.x;
    at += swayed(mix(foot.xy, at.xy, look.z), h, own.x, look.y, look.z * (0.2 + 0.8 * leaf.x * leaf.w));
    // (its leaves on their own, up and down)
    at.z += leaf.x * leaf.w * (0.25 + 0.75 * wind.z) * min(size, 2.0) * 0.55 * sin(wind.w * (2.3 + turn) + phase * 6.283);
    vUv = uv; vWorld = at; vLeaf = leaf;
    // (and what a lamp near its foot throws up on it)
    vLamp = deep.y > 0.0 ? textureLod(glow, at.xy * deep.w + 0.5, 0.0).rgb * exp(-h / 34.0) : vec3(0.0);
    // (how much of the sun its own crown and the wood about it let through)
    vLit = clamp(1.3 * (light.w + dot(mat3(instanceMatrix) * light.xyz, sunDir) / size), 0.0, 1.0);
    // (leaf by leaf, each at its own distance)
    vLeaf.z = leaf.z < 1.5 ? 0.0 : smoothstep(0.78 * turn, 0.78 * turn + 0.22, clamp((distance(cameraPosition, foot) - ${THIN[0]}.0) / ${THIN[1] - THIN[0]}.0, 0.0, 1.0)); vNormal = normalize(mat3(instanceMatrix) * normal); vOwn = vec4(own.yzw, h);
    gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
  }`;
// The light a plant is in, for all that draws one (sffarwoods.js has the far ones). SUNLIT: whether the sun gets to a place;
// PLANT_LIGHT: from its picture `t`, its way `n`, the look at it `v` and how far off it is (`far`) to what is seen of it, by
// vLeaf (y: how light it lies in its crown, w: is it leaf), vOwn (its own colour, and how high over its foot) and `look`.
export const SUNLIT = `float sunlit(vec3 wp, float h) {
    if (shadowOn < 0.5) return 1.0;
    float least = max(shadowOn - 1.0, 0.0), past = mix(least, 1.0, inWood(wp, h, sunDir)); vec3 p = (shadowMatrix * vec4(wp, 1.0)).xyz;
    if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return past;
    vec2 e = min(p.xy, 1.0 - p.xy);
    return mix(past, mix(past, 1.0, thrown(wp.xy)) * mix(least, 1.0, texture(shadowMap, vec3(p.xy, p.z - 0.0022))), smoothstep(0.0, 0.05, min(e.x, e.y)));
  }`;
// (how much of a lamp's light on the ground a plant there gives back)
const LAMP = '2.0';
export const PLANT_LIGHT = `// (under a wood's roof, sflandroof.js: what is over it, how much of the sky it has, and the dark where it meets the ground. Mud
    // is splashed up its foot, and rain has made it darker)
    vec4 over = vec4(1.0, 0.5, 0.5, 0.0); float sky = 1.0, mist = 0.0, wet = 0.0, bushy = step(1.3, look.y);
    if (deep.y > 0.0) {
      over = skyAt(vWorld.xy); sky = skyOver(over, n, vOwn.w) * (1.0 - deep.y * mix(0.72 * exp(-vOwn.w / 5.0), 0.6 * exp(-vOwn.w / 3.0) * bushy, vLeaf.w)); mist = mistAt(over, vOwn.w, far);
      float grey0 = dot(t.rgb, vec3(0.3, 0.59, 0.11));
      t.rgb = mix(t.rgb, vec3(0.2, 0.14, 0.09) * (0.5 + 2.0 * grey0), 0.75 * (1.0 - vLeaf.w) * exp(-vOwn.w / 2.6));
      wet = deep.x * mix(0.6, 1.0, max(over.r, smoothstep(60.0, 260.0, vOwn.w)));
      t.rgb = max(mix(vec3(dot(t.rgb, vec3(0.3, 0.59, 0.11))), t.rgb, 1.0 + 0.3 * wet), 0.0) * (1.0 - wet * mix(0.26, 0.12, vLeaf.w));
    }
    // (a crown's outer leaves on the sun's side are in it, whatever hangs before them)
    float up = n.z, open = vLit * sunlit(vWorld + n * 2.0 + sunDir * 12.0 * vLeaf.w, vOwn.w), s = dot(n, sunDir);
    vec3 soft = (ambient + fillColor * max(0.0, 0.25 + 0.5 * up + 0.3125 * (1.5 * up * up - 0.5))) * mix(0.82, 1.0, open);
    // (a leaf keeps its own colour under a coloured sky)
    soft = mix(soft, vec3(dot(soft, vec3(0.3, 0.59, 0.11))) * 1.12, 0.45 * vLeaf.w);
    vec3 above = (ambient + fillColor) * sky; soft *= sky;
    float sun = mix(max(s, 0.0), max(0.0, (s + 0.4) / 1.4), vLeaf.w), through = pow(max(dot(v, sunDir), 0.0), 5.0) * vLeaf.w * 0.7;
    vec3 c = t.rgb * mix(vec3(1.0), look.w * vOwn.rgb, vLeaf.w);
    c *= emissive * 2.0 + diffuse * (soft * vLeaf.y * (1.0 - 0.45 * (1.0 - vLeaf.w) * exp(-vOwn.w * 0.25)) + sunColor * (0.09 * vLeaf.w + open * (sun * mix(1.0, vLeaf.y, 0.6) + through * vec3(1.0, 1.1, 0.55))));
    // (thin fronds let the sky's light through)
    c += t.rgb * look.w * vOwn.rgb * above * vec3(0.16, 0.18, 0.08) * (deep.y * bushy * vLeaf.w * vLeaf.y);
    // (and the shade of a cloud over it)
    c *= overcast(vWorld.xy);
    // (where the sun is not warm the sky is grey, and leaves are not as green under it: they glowed in the rain)
    float grey = 1.0 - smoothstep(0.02, 0.1, 1.0 - sunColor.b / max(sunColor.r, 0.01));
    c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), 0.36 * grey * vLeaf.w * (1.0 - 0.5 * deep.y));
    // (nor ever one loud green, and by night a colour is hardly seen)
    float most = mix(0.34, 0.44, smoothstep(0.32, 0.56, dot(fogTint, vec3(0.3, 0.59, 0.11))));
    most = mix(most, 0.5, deep.y);
    float top = max(c.r, max(c.g, c.b)), much = (top - min(c.r, min(c.g, c.b))) / max(top, 0.001);
    if (much > most) c = mix(c, mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, (most + (much - most) * 0.4) / much), vLeaf.w);
    // (a lamp's light is as warm on a leaf as it is on the ground)
    c += t.rgb * mix(vec3(1.0), look.w * vOwn.rgb, vLeaf.w) * lamp * ${LAMP};
    if (wet > 0.0) c += wetOf(n, v, above) * wet * mix(0.55 + 0.45 * smoothstep(0.1, 0.4, dot(t.rgb, vec3(1.0))), 0.4 * smoothstep(0.35, 0.8, dot(t.rgb, vec3(1.0)) * look.w), vLeaf.w);
    vec2 to = vWorld.xy - cameraPosition.xy;
    float side = clamp(dot(to, sunDir.xy) / max(length(to) * length(sunDir.xy), 0.0001), 0.0, 1.0);
    float clear = fogRange.y > 0.0 ? clamp((fogRange.y - far) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
    gl_FragColor = vec4(mix(fogTint + hazeSun * side * side * side, c, clear * (1.0 - mist)), 1.0);`;

const FRAG = `
  uniform sampler2D map; uniform vec4 look, watch; uniform float rough; uniform vec3 diffuse, emissive, hazeSun;
  uniform vec3 sunDir, sunColor, fillColor, ambient, fogTint; uniform vec2 fogRange;
  uniform highp sampler2DShadow shadowMap; uniform mat4 shadowMatrix; uniform float shadowOn;
  varying vec2 vUv; varying vec3 vNormal; varying vec3 vWorld; varying vec4 vLeaf; varying vec4 vOwn; varying float vSwap; varying float vLit; varying vec3 vLamp;
  ${ROOF_GLSL}
  ${SHADE_GLSL}
  ${SUNLIT}
  ${TUFTS}
  void main() {
    // (the two have each other's gaps)
    // (wood and stone have no holes, and none are cut into them: they stand where the other's will. Leaving nothing out, they are
    // drawn with nothing asked dot by dot, and what they hide costs nothing)
    if (look.x > 0.0 && vSwap != 0.0) { float h = tufts(vWorld); if (vSwap > 0.0 ? h < vSwap : h >= 1.0 + vSwap) discard; }
    vec4 t = texture2D(map, vUv);
    float far = distance(cameraPosition, vWorld);
    // (from far off a dot of its picture is a mean of leaf and gaps: a little less is cut away there. Much less, and
    // crowns were solid shapes: the picture's smaller copies keep as much leaf as the first, sflandtexwork.js)
    // (and one that was added goes leaf by leaf, as does one seen along its board from close by: it was a plank)
    float turned = abs(dot(normalize(cross(dFdx(vWorld), dFdy(vWorld))), (vWorld - cameraPosition) / far)), off = smoothstep(350.0, 800.0, far);
    // (from any way off one seen from its very edge is a row of dots in the air)
    float board = vLeaf.w * (1.0 - smoothstep(mix(0.09, 0.02, off), mix(0.13, 0.05, off), turned));
    // (none hangs between the eye and the craft it follows: less and less of each leaf is left, the nearer it is to that line)
    vec3 to0 = watch.xyz - cameraPosition; float along = clamp(dot(vWorld - cameraPosition, to0) / max(dot(to0, to0), 1.0), 0.0, 1.0), wide = mix(16.0, watch.w, along);
    float hides = watch.w * vLeaf.w > 0.0 ? 1.0 - smoothstep(0.7 * wide, 1.3 * wide, distance(vWorld, cameraPosition + to0 * along)) : 0.0;
    if (t.a <= mix(look.x * (1.0 - 0.3 * smoothstep(1500.0, 3000.0, far)), 1.01, max(hides, max(vLeaf.z, board))) && look.x > 0.0) discard;
    vec3 n = normalize(vNormal), v = (vWorld - cameraPosition) / far;
    if (vLeaf.w < 0.5 && dot(n, v) > 0.0) n = -n;
    // (the furrows of its bark, dark in the picture as they are deep: the light goes over them)
    vec2 gx = dFdx(vUv), gy = dFdy(vUv);
    vec3 wx = dFdx(vWorld), wy = dFdy(vWorld);
    if (rough > 0.0 && vLeaf.w < 0.5) {
      const vec3 Y = vec3(0.3, 0.59, 0.11);
      vec3 a = cross(wy, n), b = cross(n, wx);
      float d = dot(wx, a), y0 = dot(t.rgb, Y);
      n = normalize(abs(d) * n - sign(d) * rough * ((dot(textureGrad(map, vUv + gx, gx, gy).rgb, Y) - y0) * a + (dot(textureGrad(map, vUv + gy, gx, gy).rgb, Y) - y0) * b));
      // (moss, on what faces up, about the foot, and on the side away from the sun)
      float low = exp(-vOwn.w / 34.0), away = 0.5 - 0.5 * dot(n.xy, sunDir.xy) / max(length(sunDir.xy), 0.01), patches = sin(vWorld.x * 0.19 + 2.0 * sin(vWorld.z * 0.11)) * sin(vWorld.y * 0.23 + 1.7 * sin(vWorld.z * 0.083 + vWorld.x * 0.05));
      float moss = smoothstep(0.52, 0.95, low * (0.3 + 0.52 * away) + 0.75 * smoothstep(0.2, 0.75, n.z) + 0.2 * patches + 0.9 * (y0 - 0.22));
      t.rgb = mix(t.rgb, vec3(0.17, 0.225, 0.08) * (0.45 + 2.0 * y0), 0.85 * moss);
    }
    vec3 lamp = vLamp;
    ${PLANT_LIGHT}
  }`;

// What a plant is drawn with: `from` its model's own material, `picture` the uniform that has its picture, `cut` the alpha
// that is cut out at, `gain` how much lighter its leaves are. `tree`: a tree, which bends far less than a
// bush; null: a stone, which does not.
// `rough`: how deep the relief of a solid part is (units, from its picture's black to its white).
export function plantLook(from, picture, cut, gain, tree, rough = 0) {
  const { sunDir, sunColor, fillColor, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn, cloudMap, cloudAt } = lighting,
    of = k => from.uniforms[k]?.value,
    // (a bush in the game's files is drawn as bright as its picture, whatever the light)
    unlit = !!from.defines?.UNLIT || !of('diffuse')?.isColor;
  return new THREE.ShaderMaterial({
    name: 'sfPlant',
    vertexShader: VERT,
    fragmentShader: FRAG,
    side: THREE.DoubleSide,
    uniforms: {
      map: picture,
      // (cut, how easily it bends, how much it gives way to a push, how much lighter)
      look: { value: new THREE.Vector4(cut || -1, tree === null ? 0 : tree ? 1 : 1.6, tree === null ? 0 : tree ? 0.4 : 1, gain) },
      diffuse: { value: unlit ? new THREE.Color(1, 1, 1) : of('diffuse').clone() },
      emissive: { value: unlit || !of('emissive')?.isColor ? new THREE.Color(0, 0, 0) : of('emissive').clone() },
      rough: { value: rough },
      // (how high over its foot its middle is and how far all of it reaches from there, in its own size: `reaches`)
      reach: { value: new THREE.Vector4(0, 0, 0, 0) },
      hazeSun,
      ...ROOF,
      ...SWAY,
      ...{ sunDir, sunColor, fillColor, ambient, fogTint, fogRange, shadowMap, shadowMatrix, shadowOn, cloudMap, cloudAt }
    }
  });
}
// Tells `material` how far the plant `geo` reaches. (More than one kind of plant may be drawn with it: what holds the widest.)
export function reaches(material, geo) {
  const r = material.uniforms.reach?.value,
    b = geo.boundingBox;
  if (!r || !b) return;
  const low = r.y ? Math.min(r.z, b.min.z) : b.min.z,
    high = r.y ? Math.max(r.w, b.max.z) : b.max.z,
    wide = Math.hypot(Math.max(-b.min.x, b.max.x), Math.max(-b.min.y, b.max.y)),
    was = r.y ? Math.sqrt(Math.max(0, r.y * r.y - ((r.w - r.z) / 2) ** 2)) : 0;
  r.set((low + high) / 2, Math.hypot(Math.max(wide, was), (high - low) / 2), low, high);
}
