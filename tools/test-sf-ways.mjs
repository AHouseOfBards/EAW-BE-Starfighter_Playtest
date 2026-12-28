// Land maps of our own (public/SFMAPS, sfremake.js) and the ways under their trees (sfways.js): each map's files are there
// under the names they are asked for by, what stands on it is on it, and a craft of any speed flies each of its ways from end
// to end both ways, in it and off its trunks, after another, into every fork the other takes, over and under its bridges, and
// with another after it. No game files are needed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PUBLIC = path.join(import.meta.dirname, '../public/'),
  { Ways, alongWay } = await import('../public/js/game/sfways.js');
const { parseTED } = await import('../public/js/ted.js');
import { tableOf, writeFile } from '../public/js/game/madelist.js';
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)),
  far = (w, x, y) => {
    let m = Infinity;
    for (let i = 1; i < w.n; i++) {
      const dx = w.X[i] - w.X[i - 1],
        dy = w.Y[i] - w.Y[i - 1],
        t = Math.max(0, Math.min(1, ((x - w.X[i - 1]) * dx + (y - w.Y[i - 1]) * dy) / (dx * dx + dy * dy)));
      m = Math.min(m, Math.hypot(x - w.X[i - 1] - t * dx, y - w.Y[i - 1] - t * dy));
    }
    return m;
  };
const craft = (id, w, s, speed) => {
  const i = w.S.findIndex(d => d >= s);
  return { id, x: w.X[i], y: w.Y[i], z: 42, heading: Math.atan2(w.Y[i + 1] - w.Y[i], w.X[i + 1] - w.X[i]), speed, top: speed, yaw: 1.1, skill: { turnSkill: 1, wayGap: 190, runWeave: 0.5 } };
};
// One step of a craft that turns as sharply as it can toward where it is told to fly.
function fly(c, o, most, dt) {
  const turn = Math.max(-c.yaw * dt, Math.min(c.yaw * dt, wrap(Math.atan2(o.gy - c.y, o.gx - c.x) - c.heading))),
    want = Math.min(most || Infinity, c.top, Math.max(o.want, 0) || c.top);
  c.heading += turn;
  c.speed += Math.max(-80 * dt, Math.min(60 * dt, want - c.speed));
  c.x += Math.cos(c.heading) * c.speed * dt;
  c.y += Math.sin(c.heading) * c.speed * dt;
  c.z += Math.max(-60 * dt, Math.min(60 * dt, o.gz - c.z));
}

const root = PUBLIC + 'SFMAPS/';
// (the maps' files are made, not kept with the code: where there are none there is nothing to test)
for (const name of process.env.MAPS?.split(',') || (fs.existsSync(root) ? fs.readdirSync(root) : [])) {
  const packed = fs.existsSync(root + name + '/LIST.BIN') ? new Uint8Array(fs.readFileSync(root + name + '/LIST.BIN')) : null,
    table = packed ? tableOf(packed) : new Map(),
    files = new Set([...fs.readdirSync(root + name), ...table.keys()]);
  for (const f of files) assert.equal(f, f.toUpperCase(), name + '/' + f + ' is in capitals');
  assert(files.has('MAP.TED') && files.has('MAP.JSON'), name + ' has its map and what goes with it');
  const made = JSON.parse(table.has('MAP.JSON') ? new TextDecoder().decode(await writeFile(packed, table, 'MAP.JSON')) : fs.readFileSync(root + name + '/MAP.JSON', 'utf8'));
  // (a model named without a folder is the game's own)
  for (const t of made.types) assert(t.model.includes('/') ? files.has(t.model.split('/').pop()) : /^[\w-]+\.ALO$/.test(t.model), t.name + ' has its model');
  for (const p of Object.values(made.sites).flat()) assert(Math.abs(p[0]) < 5600 && Math.abs(p[1]) < 3885, 'a site of ' + name + ' is where the battle is');
  // the map's own ground, as the battle has it (twice the file's lengths and heights)
  const file = fs.readFileSync(root + name + '/MAP.TED'),
    G = parseTED(file.buffer.slice(file.byteOffset, file.byteOffset + file.length)).terrain,
    N = G.size,
    water = G.water?.on ? (G.water.level - made.base) * 2 : -Infinity,
    surfaceAt = (x, y) => {
      const u = Math.max(0, Math.min(N - 1.001, x / 40 + (N - 1) / 2)),
        v = Math.max(0, Math.min(N - 1.001, y / 40 + (N - 1) / 2)),
        i = u | 0,
        j = v | 0,
        g = (a, b) => G.heights[(j + b) * N + i + a] * 2 - made.base * 2;
      return Math.max(water, (g(0, 0) * (1 - u + i) + g(1, 0) * (u - i)) * (1 - v + j) + (g(0, 1) * (1 - u + i) + g(1, 1) * (u - i)) * (v - j));
    },
    land = { surfaceAt, floorAt: (x, y) => surfaceAt(x, y) + 220, hit: () => -1 },
    W = new Ways(land, made.ways);
  W.ready();
  // (how much room there is beside a craft in the way it is most in)
  // (up a cliff it is as high already as the way is a little further on)
  const beside = (w, i, z) => [-5, 0, 5].some(d => Math.abs(z - w.Z[Math.max(0, Math.min(w.n - 1, i + d))]) < 60),
    room = c => (c.z < surfaceAt(c.x, c.y) - 20 ? -1e6 : Math.max(...W.list.map(w => (beside(w, W.nearest(w, c.x, c.y).i, c.z) ? w.w / 2 - far(w, c.x, c.y) : -1e9))));
  const start = (id, w, s, dir, speed) => {
    const c = craft(id, w, dir > 0 ? s : w.S[w.n - 1] - s, speed),
      i = W.nearest(w, c.x, c.y).i;
    c.z = w.Z[i];
    if (dir < 0) c.heading = wrap(c.heading + Math.PI);
    return c;
  };
  // a course down the middle of one way, or of one and then another: gives (length) => a craft there
  const course = parts => {
    const P = parts.flatMap(([w, a, b]) => Array.from({ length: Math.abs(b - a) + 1 }, (_, k) => (b > a ? a + k : a - k)).map(i => [w.X[i], w.Y[i], w.Z[i], w]));
    const S = [0];
    for (let i = 1; i < P.length; i++) S[i] = S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
    const on = (s, speed) => {
      let i = 1;
      while (i < P.length - 1 && S[i] < s) i++;
      const [a, b] = [P[i - 1], P[i]],
        t = Math.max(0, Math.min(1, (s - S[i - 1]) / (S[i] - S[i - 1] || 1)));
      return { id: 2, x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, z: a[2] + (b[2] - a[2]) * t, heading: Math.atan2(b[1] - a[1], b[0] - a[0]), speed, way: b[3] };
    };
    return { on, long: S.at(-1) };
  };
  const follow = (what, C, w, dir, from, speed) => {
    const c = start(1, w, from, dir, speed),
      keep = {};
    let s = 230;
    for (let t = 0; s < C.long - 60; t += 1 / 30) {
      s += (0.8 * speed) / 30;
      const foe = C.on(s, 0.8 * speed),
        o = { want: speed, gx: 0, gy: 0, gz: 42 },
        most = alongWay(W, c, keep, o, foe, false, null, t);
      assert(most > 0 && o.gz < surfaceAt(o.gx, o.gy) + 200, `${what}: stays below after its target, at (${c.x | 0}, ${c.y | 0}, ${c.z | 0}), the target at (${foe.x | 0}, ${foe.y | 0}, ${foe.z | 0})`);
      fly(c, o, most, 1 / 30);
      assert(room(c) > 5, `${what}: ${room(c).toFixed(0)} of room at (${c.x | 0}, ${c.y | 0}, ${c.z | 0})`);
      assert(t < 400, what);
    }
    const foe = C.on(s, 0);
    assert(Math.hypot(foe.x - c.x, foe.y - c.y) < 700, `${what}: it is still behind its target, not ${Math.hypot(foe.x - c.x, foe.y - c.y) | 0} off`);
  };
  let forks = 0,
    taken = 0;
  for (const w of W.list)
    for (const dir of [1, -1])
      for (const speed of [90, 140, 200]) {
        const what = `${name}, ${w.name} ${dir > 0 ? 'out' : 'back'} at ${speed}`;
        follow(what, course([dir > 0 ? [w, 5, w.n - 1] : [w, w.n - 6, 0]]), w, dir, 60, speed);
        // after one that goes into another way, at every fork one can take
        for (const m of w.meets)
          for (const to of [1, -1]) {
            const before = dir > 0 ? w.S[m.i] : w.S[w.n - 1] - w.S[m.i],
              after = to > 0 ? m.way.S[m.way.n - 1] - m.way.S[m.j] : m.way.S[m.j];
            if (before < 420 || after < 700 || W.bend(w, dir, m, to) >= 1) continue;
            const a = w.S.findIndex(s => s >= (dir > 0 ? w.S[m.i] - 400 : w.S[m.i] + 400)),
              b = m.way.S.findIndex(s => s >= (to > 0 ? m.way.S[m.j] + 690 : m.way.S[m.j] - 690));
            follow(`${what}, into ${m.way.name} ${to > 0 ? 'out' : 'back'}`, course([[w, a, m.i - 2 * dir], [m.way, m.j + 2 * to, b]]), w, dir, dir > 0 ? w.S[a] - 60 : w.S[w.n - 1] - w.S[a] - 60, speed);
            forks++;
          }
        // chased, alone: down its way, and from fork to fork, until it climbs out
        for (const id of [1, 2, 3, 4]) {
          const c = start(id, w, 60, dir, speed),
            keep = {},
            been = new Set();
          for (let t = 0; t < 90; t += 1 / 30) {
            const o = { want: speed, gx: 0, gy: 0, gz: 42 },
              most = alongWay(W, c, keep, o, null, true, null, t);
            assert(most > 0, `${what}, chased: steered at (${c.x | 0}, ${c.y | 0})`);
            if (o.gz > surfaceAt(c.x, c.y) + 215 || o.gz >= c.z + 0.74 * (28 + 0.36 * c.speed)) break; // (out)
            been.add(keep.way);
            fly(c, o, most, 1 / 30);
            assert(room(c) > 5, `${what}, chased (${id}): ${room(c).toFixed(0)} of room at (${c.x | 0}, ${c.y | 0}, ${c.z | 0}), t ${t.toFixed(1)}, ${[...been].map(w => w.name)}`);
          }
          taken += been.size - 1;
        }
      }
  assert(taken > 0, 'a chased craft takes a fork now and then');
  console.log(name, forks, 'forks followed,', taken, 'taken when chased');
  console.log(name, files.size, 'files,', W.list.length, 'ways under its trees');
}
console.log('ok');
