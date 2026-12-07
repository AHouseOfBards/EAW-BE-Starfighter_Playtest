// The battle beyond a Fleet Battle's own (public/js/game/sfbackdrop.js): the same for everyone on a map, clear of the map and its
// planets, spread out, and drawn within its batches.
import assert from 'node:assert/strict';
import { layBackdrop, seedOf, shipAt, SfBackdrop } from '../public/js/game/sfbackdrop.js';

const min = { x: -19600, y: -19600 },
  max = { x: 19600, y: 19600 },
  floors = [{ x: 0, y: 45000, r: 14000, top: 2000 }],
  lay = name => layBackdrop(seedOf(name), min, max, { floors });
const a = lay('one');
assert.deepEqual(a, lay('one'), 'the same map gives the same battle');
assert.notDeepEqual(a.ships[0], lay('two').ships[0]);
assert.ok(a.ships.length > 600, `${a.ships.length} ships`);

const p = { x: 0, y: 0, z: 0 };
for (const s of a.ships)
  for (const t of [0, 100, 400, 900, 1500]) {
    shipAt(s, t, p);
    const out = Math.max(Math.abs(p.x), Math.abs(p.y)) - 19600;
    assert.ok(out > 1400 + s.length || Math.abs(p.z) > 10000, 'a ship is past the furthest a pilot can fly');
    assert.ok(p.z > 2000 || Math.hypot(p.x, p.y - 45000) > 14000, 'and in no planet');
  }
for (let q = 0; q < 8; q++) {
  const n = a.ships.filter(s => Math.floor(((Math.atan2(s.y, s.x) + Math.PI) / (Math.PI * 2)) * 8) % 8 === q).length;
  assert.ok(n > 20, `${n} ships to one side of the map`);
}
const share = f => a.ships.filter(f).length / a.ships.length;
assert.ok(Math.abs(share(s => s.side) - 0.5) < 0.15, 'the sides are about even');
for (let q = 0; q < 4; q++) assert.ok(share(s => Math.floor((Math.atan2(s.dy, s.dx) + Math.PI) / (Math.PI / 2)) === q) > 0.15, 'ships face every way');
assert.ok(share(s => s.z > 2000) > 0.2 && share(s => s.z < -2000) > 0.1, 'and are above and below');
assert.ok(share(s => s.foe >= 0) > 0.6, 'most have an enemy in range');

// Drawn over a quarter of an hour: every number is sound, it stays within its batches, and there is always some firing.
let glows = 0,
  bolts = 0,
  most = [0, 0],
  least = Infinity;
const sound = v => v.forEach(n => assert.ok(Number.isFinite(n)));
const b = new SfBackdrop(a, { begin: () => (glows = 0), add: (...v) => (sound(v), glows++), end() {} }, { begin: () => (bolts = 0), add: (...v) => (sound(v), bolts++), end() {} }, [[1, 0, 0], [0, 1, 0]]);
let ms = 0,
  frames = 0;
for (let t = 0; t < 900; t += 3.7) {
  const from = performance.now();
  b.frame(t);
  ms += performance.now() - from;
  frames++;
  most = [Math.max(most[0], glows), Math.max(most[1], bolts)];
  if (t > 20) least = Math.min(least, bolts);
}
assert.ok(most[0] < 6000 && most[1] < 3000, `at most ${most}`);
assert.ok(least > 50, `at least ${least} bolts`);
console.log(`sf backdrop ok: ${a.ships.length} ships, ${a.spots.length} hot spots, up to ${most[0]} glows, ${least}-${most[1]} bolts, ${(ms / frames).toFixed(2)} ms a frame here`);
