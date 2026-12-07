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
for (const [i, f] of a.spots.entries()) assert.ok(a.ships.slice(f.first, f.first + f.count).every(s => s.spot === i));

const p = { x: 0, y: 0, z: 0 };
for (const s of a.ships)
  for (const t of [0, 100, 400, 900, 1500]) {
    shipAt(s, t, p);
    const out = Math.max(Math.abs(p.x), Math.abs(p.y)) - 19600;
    assert.ok(out > 1400 + s.length, 'a ship is past the furthest a pilot can fly');
    assert.ok(p.z > 2000 || Math.hypot(p.x, p.y - 45000) > 14000, 'and in no planet');
  }
const share = (f, of = a.ships) => of.filter(f).length / of.length;
for (const [n, f] of Object.entries({ left: s => s.y > 19600, right: s => s.y < -19600, ahead: s => s.x > 19600, behind: s => s.x < -19600 })) assert.ok(share(f) > 0.06, `ships ${n}: ${share(f)}`);
assert.ok(Math.abs(share(s => s.side) - 0.5) < 0.15, 'the sides are about even');
// A melee, not a scatter: level ships in a layer, in close fights that each have both sides in them, lying along one way.
for (const s of a.ships) {
  assert.ok(s.dz === 0, 'a ship is level');
  assert.ok(s.z > -6000 && s.z < 13000, `at the battle's height: ${s.z}`);
}
const fights = a.spots.map((_, i) => a.ships.filter(s => s.spot === i));
assert.ok(fights.length > 45 && share(g => g.length >= 6, fights) > 0.6, `${fights.length} fights`);
assert.ok(share(g => g.some(s => s.side) && g.some(s => !s.side), fights) > 0.9, 'both sides are in each');
for (const g of fights) for (const s of g) assert.ok(Math.abs(s.dx * g[0].dx + s.dy * g[0].dy) > 0.8, 'the ships of a fight lie along one way');
assert.ok(share(s => s.foe >= 0) > 0.9, 'nearly all have an enemy in range');
assert.ok(share(s => s.length >= 900) > 0.45, 'many are large');

// Drawn over a quarter of an hour: every number is sound, it stays within its batches, and there is always some firing.
let glows = 0,
  bolts = 0,
  smoke = 0,
  most = [0, 0, 0],
  least = Infinity;
const sound = v => v.forEach(n => assert.ok(Number.isFinite(n)));
const b = new SfBackdrop(a, { begin: () => (glows = 0), add: (...v) => (sound(v), glows++), end() {} }, { begin: () => (bolts = 0), add: (...v) => (sound(v), bolts++), end() {} }, [[1, 0, 0], [0, 1, 0]], { begin: () => (smoke = 0), add: (...v) => (sound(v), smoke++), end() {} });
let ms = 0,
  frames = 0;
for (let t = 0; t < 900; t += 3.7) {
  const from = performance.now();
  b.frame(t);
  ms += performance.now() - from;
  frames++;
  most = [Math.max(most[0], glows), Math.max(most[1], bolts), Math.max(most[2], smoke)];
  if (t > 20) least = Math.min(least, bolts);
}
assert.ok(most[0] < 6000 && most[1] < 3000 && most[2] < 4000, `at most ${most}`);
assert.ok(least > 50, `at least ${least} bolts`);
console.log(`sf backdrop ok: ${a.ships.length} ships, ${a.spots.length} hot spots, up to ${most[0]} glows, ${least}-${most[1]} bolts, ${most[2]} of smoke, ${(ms / frames).toFixed(2)} ms a frame here`);
