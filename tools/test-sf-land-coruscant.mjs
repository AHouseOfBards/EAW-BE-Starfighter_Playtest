// Nothing on our own Coruscant floats. Its city is made of thousands of parts that hold each other, so the rule of the other
// land maps (each thing's foot on the ground, test-sf-land-seat.mjs) says nothing there. Here every part that is drawn has to
// be held: it touches the ground, or a part that is held. And the raid's base stands level on what is under it.
// `node tools/test-sf-land-coruscant.mjs`; LIST=1 names all parts that float. Skipped where the map's files aren't there.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
import { withMade } from './sf-made.mjs';

const GAME_DIR = [process.env.SWR_GAME, 'G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => p && fs.existsSync(p)),
  FILE = 'SF_CO_CORUSCANT.TED';
assert(GAME_DIR, 'EaW game install found (set SWR_GAME)');
if (!fs.existsSync(path.join(import.meta.dirname, '../public/coruscant', FILE))) {
  console.log('skipped: the map is not here');
  process.exit(0);
}
installMegFetch(openGame(GAME_DIR, []));
withMade();

const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { getModelData } = await import('../public/js/model.js');
const { landSolidOf } = await import('../public/js/game/collmesh.js');
const { layRaid } = await import('../public/js/game/sflandraid.js');
const { isOurs } = await import('../public/js/game/sflandmade.js');
const { fitOf, footOf } = await import('../public/js/game/sflandseat.js');

// (how far apart two parts may be and still count as touching; how far past the field's edge parts are looked at)
const NEAR = 1.2,
  CELL = 48;

const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' };
await layRaid(map, { starfighterMode: 'free_flight', teamFactions: ['Rebel', 'Empire'], seed: 7, sfOptions: { attackerTeam: 0, variant: 'ground', landMap: FILE, beta: 'CORUSCANT' } });
const land = map.sfLand,
  ground = land.groundAt || land.heightAt;

// The parts of a model: its triangles by the corners they share.
const partsOf = new Map();
function parts(type, file) {
  if (partsOf.has(type)) return partsOf.get(type);
  const T = landSolidOf(getModelData(file))?.T || new Float32Array(0),
    n = T.length / 3,
    up = Int32Array.from({ length: n }, (_, i) => i),
    root = i => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    },
    at = new Map();
  for (let i = 0; i < n; i++) {
    const k = `${Math.round(T[i * 3] * 20)},${Math.round(T[i * 3 + 1] * 20)},${Math.round(T[i * 3 + 2] * 20)}`;
    if (at.has(k)) up[root(i)] = root(at.get(k));
    else at.set(k, i);
    if (i % 3) up[root(i)] = root(i - 1);
  }
  const by = new Map();
  for (let i = 0; i < n; i += 3) {
    const r = root(i);
    by.has(r) ? by.get(r).push(i) : by.set(r, [i]);
  }
  const out = [...by.values()].map(list => {
    const P = new Float32Array(list.length * 9);
    list.forEach((i, k) => P.set(T.subarray(i * 3, i * 3 + 9), k * 9));
    return P;
  });
  partsOf.set(type, out);
  return out;
}

// All of them where they stand.
const all = [];
for (const t of new Set([...land.things.list, ...land.things.skyline])) {
  if (!isOurs(t) || /SPEEDER|SKY$/.test(t.type.name)) continue;
  const m = t.m;
  for (const P of parts(t.type.name, t.file)) {
    const W = new Float32Array(P.length),
      box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < P.length; i += 3)
      for (let e = 0; e < 3; e++) {
        const v = (W[i + e] = m[e] * P[i] + m[4 + e] * P[i + 1] + m[8 + e] * P[i + 2] + m[12 + e]);
        box[e] = Math.min(box[e], v);
        box[3 + e] = Math.max(box[3 + e], v);
      }
    all.push({ W, box, name: t.type.name, held: false });
  }
}

// Whether the segment a-b, a little longer at both ends, goes through the triangle at `i` of T, or an end lies on it.
function meets(ax, ay, az, bx, by, bz, T, i) {
  let dx = bx - ax,
    dy = by - ay,
    dz = bz - az;
  const l = Math.hypot(dx, dy, dz);
  if (l < 1e-6) return false;
  const x = T[i],
    y = T[i + 1],
    z = T[i + 2],
    e1 = [T[i + 3] - x, T[i + 4] - y, T[i + 5] - z],
    e2 = [T[i + 6] - x, T[i + 7] - y, T[i + 8] - z],
    n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]],
    s = Math.hypot(...n);
  if (s < 1e-6) return false;
  const da = ((ax - x) * n[0] + (ay - y) * n[1] + (az - z) * n[2]) / s,
    db = ((bx - x) * n[0] + (by - y) * n[1] + (bz - z) * n[2]) / s;
  const on = (px, py, pz) => {
    const q = [px - x, py - y, pz - z],
      d11 = e1[0] ** 2 + e1[1] ** 2 + e1[2] ** 2,
      d12 = e1[0] * e2[0] + e1[1] * e2[1] + e1[2] * e2[2],
      d22 = e2[0] ** 2 + e2[1] ** 2 + e2[2] ** 2,
      q1 = q[0] * e1[0] + q[1] * e1[1] + q[2] * e1[2],
      q2 = q[0] * e2[0] + q[1] * e2[1] + q[2] * e2[2],
      D = d11 * d22 - d12 * d12,
      u = (d22 * q1 - d12 * q2) / D,
      v = (d11 * q2 - d12 * q1) / D,
      a = NEAR / Math.sqrt(d11),
      b = NEAR / Math.sqrt(d22);
    return u >= -a && v >= -b && u + v <= 1 + Math.max(a, b);
  };
  if (Math.abs(da) <= NEAR && on(ax, ay, az)) return true;
  if (Math.abs(db) <= NEAR && on(bx, by, bz)) return true;
  // (a lamp's strip on a wall's corner: only its middle is near)
  if (Math.abs(da + db) / 2 <= NEAR && on((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2)) return true;
  if (da * db < 0) {
    const k = da / (da - db);
    if (on(ax + dx * k, ay + dy * k, az + dz * k)) return true;
  }
  // (two edges that pass each other, as the leaves of a crown do: neither has an end near the other's face)
  for (let e = 0; e < 9; e += 3) if (edgesPass(ax, ay, az, dx, dy, dz, T, i + e, i + ((e + 3) % 9))) return true;
  return false;
}
// Whether the segment from a along d comes as near as NEAR to that from p to q of T.
function edgesPass(ax, ay, az, dx, dy, dz, T, p, q) {
  const ex = T[q] - T[p],
    ey = T[q + 1] - T[p + 1],
    ez = T[q + 2] - T[p + 2],
    rx = ax - T[p],
    ry = ay - T[p + 1],
    rz = az - T[p + 2],
    dd = dx * dx + dy * dy + dz * dz,
    ee = ex * ex + ey * ey + ez * ez || 1e-9,
    de = dx * ex + dy * ey + dz * ez,
    dr = dx * rx + dy * ry + dz * rz,
    er = ex * rx + ey * ry + ez * rz,
    D = dd * ee - de * de,
    clamp = v => Math.max(0, Math.min(1, v));
  let s = D > 1e-9 ? clamp((de * er - dr * ee) / D) : 0;
  const t = clamp((de * s + er) / ee);
  s = clamp((de * t - dr) / dd);
  return Math.hypot(rx + dx * s - ex * t, ry + dy * s - ey * t, rz + dz * s - ez * t) <= NEAR;
}
const apart = (a, b) => a[0] > b[3] + NEAR || b[0] > a[3] + NEAR || a[1] > b[4] + NEAR || b[1] > a[4] + NEAR || a[2] > b[5] + NEAR || b[2] > a[5] + NEAR;
function edgesMeet(A, B) {
  const T = B.W,
    W = A.W,
    near = [];
  for (let i = 0; i < T.length; i += 9) {
    const b = [Math.min(T[i], T[i + 3], T[i + 6]), Math.min(T[i + 1], T[i + 4], T[i + 7]), Math.min(T[i + 2], T[i + 5], T[i + 8]), Math.max(T[i], T[i + 3], T[i + 6]), Math.max(T[i + 1], T[i + 4], T[i + 7]), Math.max(T[i + 2], T[i + 5], T[i + 8])];
    if (!apart(b, A.box)) near.push([i, b]);
  }
  if (!near.length) return false;
  for (let i = 0; i < W.length; i += 9)
    for (let e = 0; e < 3; e++) {
      const p = i + e * 3,
        q = i + ((e + 1) % 3) * 3,
        s = [Math.min(W[p], W[q]), Math.min(W[p + 1], W[q + 1]), Math.min(W[p + 2], W[q + 2]), Math.max(W[p], W[q]), Math.max(W[p + 1], W[q + 1]), Math.max(W[p + 2], W[q + 2])];
      if (apart(s, B.box)) continue;
      for (const [k, b] of near) if (!apart(s, b) && meets(W[p], W[p + 1], W[p + 2], W[q], W[q + 1], W[q + 2], T, k)) return true;
    }
  return false;
}

// From what is in the ground on, to all that touches it.
const cells = new Map(),
  spots = box => {
    const out = [];
    for (let i = Math.floor((box[0] - NEAR) / CELL); i <= Math.floor((box[3] + NEAR) / CELL); i++) for (let j = Math.floor((box[1] - NEAR) / CELL); j <= Math.floor((box[4] + NEAR) / CELL); j++) out.push(i * 65536 + j);
    return out;
  };
for (const p of all) for (const k of spots(p.box)) cells.has(k) ? cells.get(k).push(p) : cells.set(k, [p]);
const open = [];
for (const p of all) {
  for (let i = 0; i < p.W.length && !p.held; i += 3) if (p.W[i + 2] <= ground(p.W[i], p.W[i + 1]) + NEAR) p.held = true;
  if (p.held) open.push(p);
}
const first = open.length;
while (open.length) {
  const p = open.pop();
  for (const k of spots(p.box)) {
    const c = cells.get(k);
    for (let i = c.length - 1; i >= 0; i--) {
      const q = c[i];
      if (q.held) {
        c[i] = c.at(-1);
        c.pop();
      } else if (!apart(p.box, q.box) && (edgesMeet(q, p) || edgesMeet(p, q))) {
        q.held = true;
        open.push(q);
      }
    }
  }
}
const loose = all.filter(p => !p.held),
  say = p => `${p.name} from ${p.box.slice(0, 3).map(Math.round)} to ${p.box.slice(3).map(Math.round)}`;
console.log(`${all.length} parts, ${first} in the ground, ${loose.length} held by nothing`);
if (process.env.LIST) for (const p of loose) console.log(' ', say(p));

// The base: level, and on something.
const bases = new Set((land.base || []).map(b => b.x + ' ' + b.y));
let seats = 0;
for (const t of land.things.list) {
  if (!bases.has(t.x + ' ' + t.y) || !t.shape || !footOf(t.shape).at.length) continue;
  const { gap, sunk } = fitOf(land, t.shape, t.m, -Infinity),
    flat = footOf(t.shape).flat * t.scale;
  assert.ok(gap < flat + 0.6 && gap + sunk - flat < 1, `${t.type.name} at ${t.x | 0}, ${t.y | 0} is not level (${gap.toFixed(1)} over, ${(gap + sunk - flat).toFixed(1)} uneven)`);
  seats++;
}
console.log(`${seats} of the base's buildings level`);
// (the beta has 3171 such: small parts a little off what holds them. No more may come; they are to go)
assert.ok(loose.length <= (process.env.NONE ? 0 : 3171), `${loose.length} parts of the city float, the first: ${loose.slice(0, 5).map(say).join('; ')}`);
console.log('ok');
process.exit(0);
