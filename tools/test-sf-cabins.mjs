// The cabins made from the kit (sfcockpitcabins.js), put together here as the page's worker does it, and how the page asks
// for them (sfcockpitlink.js). A few cabins are looked at at a time. node tools/test-sf-cabins.mjs
import assert from 'node:assert/strict';
import { availableParallelism } from 'node:os';
import { fileURLToPath } from 'node:url';
import { Worker as Thread, isMainThread, parentPort } from 'node:worker_threads';

// (this first: it gives the panels a canvas to be drawn on)
const { faultsOf, watched } = await import('./sf-cabin-faults.mjs');
const { CABINS, PAINTED, cabinFor } = await import('../public/js/game/sfcockpitcabins.js');
const { finishCabin, makeCabin } = await import('../public/js/game/sfcockpitmake.js');
const { geometryOf } = await import('../public/js/game/sfcockpitkit.js');
const { SCOPES } = await import('../public/js/game/sfcockpitscopes.js');

// Cabins whose cockpit (its colors and its targeting computer) comes with the mod that flies it.
const AWAITED = ['gen_mandalorian', 'vong_skipper', 'vong_chamber', 'sekotan'];
const MOST = 150000; // triangles of one cabin: what the slowest card we test with still draws in under a millisecond

// How far off a shape is in every direction from the seat: six pictures of N by N, near first (0: nothing there).
const N = 96,
  FACES = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]];
function around(shape) {
  const g = geometryOf(shape),
    p = g.attributes.position,
    index = g.index.array,
    out = FACES.map(() => new Float32Array(N * N));
  for (let t = 0; t < index.length; t += 3) {
    const v = [0, 1, 2].map(j => [p.getX(index[t + j]), p.getY(index[t + j]), p.getZ(index[t + j])]);
    FACES.forEach(([a, b, c, side], f) => {
      // (all of it behind this picture, or off one edge of it)
      if (v.every(q => q[c] * side <= 1e-3) || v.every(q => q[a] > q[c] * side) || v.every(q => -q[a] > q[c] * side) || v.every(q => q[b] > q[c] * side) || v.every(q => -q[b] > q[c] * side)) return;
      const cut = [];
      for (let i = 0; i < 3; i++) {
        const [u, w] = [v[i], v[(i + 1) % 3]].map(q => [q[a], q[b], q[c] * side]);
        if (u[2] > 1e-3) cut.push(u);
        if (u[2] > 1e-3 !== w[2] > 1e-3) {
          const at = (1e-3 - u[2]) / (w[2] - u[2]);
          cut.push(u.map((n, k) => n + (w[k] - n) * at));
        }
      }
      const q = cut.map(([x, y, z]) => [((x / z + 1) * N) / 2, ((y / z + 1) * N) / 2, 1 / z]);
      for (let i = 1; i < q.length - 1; i++) fill(out[f], q[0], q[i], q[i + 1]);
    });
  }
  return out;
}
function fill(to, a, b, c) {
  const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  if (!area) return;
  const span = k => [Math.max(0, Math.ceil(Math.min(a[k], b[k], c[k]) - 0.5)), Math.min(N - 1, Math.floor(Math.max(a[k], b[k], c[k]) - 0.5))],
    [x0, x1] = span(0),
    [y0, y1] = span(1);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const u = x + 0.5,
        w = y + 0.5,
        B = ((u - a[0]) * (c[1] - a[1]) - (w - a[1]) * (c[0] - a[0])) / area,
        C = ((b[0] - a[0]) * (w - a[1]) - (b[1] - a[1]) * (u - a[0])) / area;
      if (B < 0 || C < 0 || B + C > 1) continue;
      const near = a[2] + (b[2] - a[2]) * B + (c[2] - a[2]) * C;
      if (near > to[y * N + x]) to[y * N + x] = near;
    }
  }
}

// One cabin: what is wrong with it.
function look(id) {
  const def = CABINS[id],
    bad = [];
  assert(SCOPES[def.of || id] || AWAITED.includes(def.of || id), `${id}: its targeting computer has no picture`);
  // (put together once for both: what is wrong with it is looked for first, as the last touches change it)
  const k = watched(id);
  for (const f of faultsOf(id, k)) bad.push(`${id} [${f.rule}] ${f.what}`);
  const { made } = finishCabin(id, k), // (throws when its panels do not fit on their sheet)
    shapes = [made.inside, made.outside, ...made.moving.map(m => m.shape)];
  let n = 0;
  for (const s of [...shapes, made.glass]) {
    n += s.index.length / 3;
    assert(s.position.every(v => Number.isFinite(v)), `${id}: a point that is nowhere`);
    assert(s.index.every(i => i < s.position.length / 3), `${id}: a face without its corner`);
  }
  assert(n < MOST, `${id}: ${n} triangles`);
  assert.equal(made.screens.length, 3, `${id}: its three screens`);
  assert(made.scopes.length, `${id}: no targeting computer`);
  // and nothing of the craft outside comes in through the floor or a wall
  if (made.outside.index.length) {
    const wall = around(made.inside),
      hull = around(made.outside);
    let inside = 0;
    hull.forEach((h, f) => h.forEach((near, i) => (inside += wall[f][i] && 1 / wall[f][i] - 1 / near > 0.01)));
    if (inside > 12) bad.push(`${id}: its hull comes into the cabin (${inside} places)`);
  }
  assert(made.glass.index.length, `${id}: no window`);
  // (glass that faces no way at all is drawn pure white)
  const { normal } = made.glass;
  for (let i = 0; i < normal.length; i += 3) assert(normal[i] || normal[i + 1] || normal[i + 2], `${id}: a corner of its glass that faces nowhere`);
  assert(made.mask.some(v => v > 0), `${id}: no light comes in`);
  return bad;
}

// A craft in other paint has the same cabin with other colors, and the paint does not get into the cabin made after it.
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
function paint(id) {
  const [from] = PAINTED[id];
  const [was, now, then] = [from, id, from].map(c => makeCabin(c).made.inside);
  assert(same(was.position, now.position), id + ': the shapes are those of ' + from);
  assert(!same(was.tint, now.tint), id + ': painted like ' + from);
  assert(same(was.tint, then.tint), from + ': still has the paint of ' + id);
  assert(SCOPES[CABINS[id].of], id + ': no targeting computer');
  return [];
}

if (!isMainThread) {
  parentPort.on('message', ([what, id]) => parentPort.postMessage((what === 'look' ? look : paint)(id)));
} else {
  // (what takes longest first: a painted one is three cabins, and the grown ones stand last in the list)
  const left = [...Object.keys(PAINTED).map(id => ['paint', id]), ...Object.keys(CABINS).reverse().map(id => ['look', id])],
    bad = [];
  await Promise.all(
    Array.from({ length: Math.min(6, availableParallelism()) }, () => new Promise((done, fail) => {
      const w = new Thread(fileURLToPath(import.meta.url)),
        next = () => (left.length ? w.postMessage(left.shift()) : w.terminate().then(done));
      w.on('error', fail);
      w.on('message', lines => (bad.push(...lines), next()));
      next();
    }))
  );
  assert.deepEqual(bad.sort(), []);
  await page();
  console.log(`cabins ok: ${Object.keys(CABINS).length}`);
  process.exit(0);
}

async function page() {
  assert.deepEqual(
    [['ANAKIN_JEDI_ETA2', 'tie_interceptor'], ['OBI_WAN_JEDI_ETA2', 'tie_interceptor'], ['RAZOR_ONE', 'gen_republic'], ['ARC_170', 'gen_republic'], ['V19_FIGHTER', 'gen_republic'], ['TORRENT', 'gen_republic'], ['CLONE_Z95_FIGHTER', 'rebel_z95'], ['Z95_HEADHUNTER', 'rebel_z95']].map(c => cabinFor(...c)),
    ['actis_yellow', 'actis', 'arc_blue', 'gen_republic', 'torrent_red', 'torrent', 'z95_red', 'rebel_z95']
  );

  // --- one at a time, the last asked for next; two kept; none after the battle
  const posts = [];
  let worker;
  globalThis.Worker = class {
    constructor() {
      worker = this;
    }
    postMessage(m) {
      posts.push(m);
    }
    terminate() {}
  };
  const { cabinOf, expectCabins, forgetCabins, surfaces } = await import('../public/js/game/sfcockpitlink.js');
  const { SURFACES } = await import('../public/js/game/sfcockpitlook.js');
  const done = id => worker.onmessage({ data: { cabin: id, made: { id } } }),
    cabins = () => posts.splice(0).map(m => m.cabin),
    got = [],
    ask = id => cabinOf(id, m => got.push(m.id));
  surfaces(() => {});
  for (const m of posts.splice(0)) worker.onmessage({ data: { surface: m.surface, n: m.n, pixels: new Uint8Array(m.n * m.n * 4) } });
  assert(SURFACES.length);
  for (const id of ['a', 'b', 'c', 'd']) ask(id); // a pilot going through the Hangar
  assert.deepEqual(cabins(), ['a'], 'one is made at a time');
  done('a');
  assert.deepEqual(cabins(), ['d'], 'then the last asked for, not those gone past');
  expectCabins(['e']);
  done('d');
  assert.deepEqual(got, ['a', 'd']);
  assert.deepEqual(cabins(), ['e'], 'what is likely waits for what is wanted');
  done('e');
  ask('d');
  assert.deepEqual([cabins(), got.pop()], [[], 'd'], 'one kept is there at once');
  ask('a');
  assert.deepEqual(cabins(), ['a'], 'no more than two are kept');
  forgetCabins(); // (the battle ends while one is being made)
  done('a');
  ask('d');
  ask('a');
  assert.deepEqual(cabins(), ['d'], 'nothing is kept after the battle');
  done('d');
  assert.deepEqual(cabins(), ['a']);
  done('a');
}
