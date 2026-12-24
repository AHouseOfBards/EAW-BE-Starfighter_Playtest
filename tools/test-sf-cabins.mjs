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
const { SCOPES } = await import('../public/js/game/sfcockpitscopes.js');

// Cabins whose cockpit (its colors and its targeting computer) comes with the mod that flies it.
const AWAITED = ['gen_mandalorian', 'vong_skipper', 'vong_chamber', 'sekotan'];
const MOST = 150000; // triangles of one cabin: what the slowest card we test with still draws in under a millisecond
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
  assert(made.glass.index.length, `${id}: no window`);
  assert(made.mask.some(v => v > 0), `${id}: no light comes in`);
}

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
