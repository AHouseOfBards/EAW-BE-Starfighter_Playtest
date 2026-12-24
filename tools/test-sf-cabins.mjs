// The cabins made from the kit (sfcockpitcabins.js), put together here as the page's worker does it, and how the page asks
// for them (sfcockpitlink.js). node tools/test-sf-cabins.mjs
import assert from 'node:assert/strict';

// A canvas that takes every call and draws nothing, so the panels' own code runs; a number that is none is a mistake.
const pen = () =>
  new Proxy(
    {},
    {
      get: (t, k) => (k in t ? t[k] : k === 'getImageData' ? undefined : k === 'measureText' ? () => ({ width: 10 }) : (...a) => {
        for (const v of a) if (typeof v === 'number') assert(Number.isFinite(v), `not a number given to ${String(k)}`);
        return { addColorStop() {} };
      }),
      set: (t, k, v) => ((t[k] = v), true)
    }
  );
globalThis.OffscreenCanvas = class {
  constructor(w, h) {
    Object.assign(this, { width: w, height: h, pen: pen() });
  }
  getContext() {
    return this.pen;
  }
};

const { CABINS } = await import('../public/js/game/sfcockpitcabins.js');
const { makeCabin } = await import('../public/js/game/sfcockpitmake.js');
const THREE = await import('../public/vendor/three/build/three.module.js');
const { geometryOf } = await import('../public/js/game/sfcockpitkit.js');
const { SCOPES } = await import('../public/js/game/sfcockpitscopes.js');

// Cabins whose cockpit (its colors and its targeting computer) comes with the mod that flies it.
const AWAITED = ['gen_mandalorian', 'vong_skipper', 'vong_chamber', 'sekotan'];
const bad = [];
const MOST = 150000; // triangles of one cabin: what the slowest card we test with still draws in under a millisecond
const cabin = new THREE.Mesh(undefined, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })),
  ray = new THREE.Raycaster();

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

for (const id of Object.keys(CABINS)) {
  const def = CABINS[id];
  assert(SCOPES[def.of || id] || AWAITED.includes(id), `${id}: its targeting computer has no picture`);
  const { made } = makeCabin(id), // (throws when its panels do not fit on their sheet)
    shapes = [made.inside, made.outside, ...made.moving.map(m => m.shape)];
  let n = 0;
  for (const s of [...shapes, made.glass]) {
    n += s.index.length / 3;
    for (const v of s.position) assert(Number.isFinite(v), `${id}: a point that is nowhere`);
    for (const i of s.index) assert(i < s.position.length / 3, `${id}: a face without its corner`);
  }
  assert(n < MOST, `${id}: ${n} triangles`);
  assert.equal(made.screens.length, 3, `${id}: its three screens`);
  assert(made.scopes.length, `${id}: no targeting computer`);
  // the pilot sees each screen, with nothing of the cabin in front of it
  cabin.geometry = geometryOf(made.inside);
  for (const s of [...made.screens, ...made.scopes]) {
    const at = new THREE.Matrix4().fromArray(s.m.elements || s.m),
      [w, h] = s.bay === undefined ? [s.size, s.size] : [0.15, 0.126];
    let seen = 0;
    for (const x of [-0.3, -0.1, 0.1, 0.3]) for (const y of [-0.3, -0.1, 0.1, 0.3]) {
      const p = new THREE.Vector3(x * w, y * h, 0).applyMatrix4(at);
      ray.far = p.length() - 0.0012;
      ray.ray.direction.copy(p).normalize();
      if (!ray.intersectObject(cabin).length) seen++;
    }
    assert(seen > 14, `${id}: ${s.bay === undefined ? 'its targeting computer' : `screen ${s.bay}`} is covered (${seen} of 16 places show)`);
  }
  // and nothing of the craft outside comes in through the floor or a wall
  if (made.outside.index.length) {
    const wall = around(made.inside),
      hull = around(made.outside);
    let inside = 0;
    hull.forEach((h, f) => h.forEach((near, i) => (inside += wall[f][i] && 1 / wall[f][i] - 1 / near > 0.01)));
    if (inside > 12) bad.push(`${id}: its hull comes into the cabin (${inside} places)`);
  }
  assert(made.glass.index.length, `${id}: no window`);
  assert(made.mask.some(v => v > 0), `${id}: no light comes in`);
}
assert.deepEqual(bad, []);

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
console.log(`cabins ok: ${Object.keys(CABINS).length}`);
process.exit(0);
