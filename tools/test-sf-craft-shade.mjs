// A craft over a land map is lit by where it is: under trees, in a street and in the shade it gets less of the sun, of the sky
// and of the highlight, softly as it flies from one to the other; over the roofs it has all of it. Needs no game files.
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { lighting } = await import('../public/js/model.js');
const { ROOF } = await import('../public/js/game/sflandroof.js');
const { CraftShade, MARK, lightAt, underTrees } = await import('../public/js/game/sfcraftshade.js');

lighting.sunDir.value.set(0.5, 0, 0.8).normalize();
lighting.shadowOn.value = 1;

// With no wood on the map the open sky is all there is.
assert.equal(underTrees(100, 100), 1);
assert.deepEqual(lightAt(0, 0, 50, 1, 1, '', true), [1, 1, 1]);
assert.deepEqual(lightAt(0, 0, 50, 1, 1, '', false), [1, 1, 1]);
// a deep street: less sky, a fainter highlight; its sun is the shadow map's to say, or a line's where that does not reach
const street = lightAt(0, 0, 50, 0.2, 0, '', true),
  far = lightAt(0, 0, 50, 0.2, 0, '', false);
assert(street[1] < 0.5 && street[2] < 0.7 && street[0] === 1, `street ${street}`);
assert(far[0] === 0 && far[2] === 0, `street, past the shadow map ${far}`);
// rain: next to no highlight and no sun, even over the roofs; snow and sand are paler
const wet = lightAt(0, 0, 500, 1, 1, 'rain', true),
  snow = lightAt(0, 0, 500, 1, 1, 'snow', true);
assert(wet[2] < 0.25 && wet[0] < 0.6 && wet[1] < 0.9, `rain ${wet}`);
assert(snow[2] < 0.25 && snow[0] > wet[0] && snow[1] > wet[1], `snow ${snow}`);

// a wood: dark west of the middle, open east of it (512 units to a side)
const n = 64,
  dots = new Uint8Array(n * n * 4);
for (let i = 0; i < n * n; i++) dots[i * 4] = i % n < n / 2 ? 0 : 255;
ROOF.roof.value = new THREE.DataTexture(dots, n, n);
ROOF.deep.value.set(0, 1, 0, 1 / 512);
const under = lightAt(-150, 0, 20, 1, 1, '', false),
  over = lightAt(-150, 0, 400, 1, 1, '', false),
  glade = lightAt(150, 0, 20, 1, 1, '', false),
  near = lightAt(-150, 0, 20, 1, 1, '', true),
  lawn = lightAt(150, 0, 20, 1, 1, '', true);
// (near by too, where the shadow map does not hold the crowns)
assert(near[0] > 0.2 && near[0] < 0.35 && near[2] < 0.3 && lawn[0] > 0.99, `by the shadow map ${near} ${lawn}`);
assert(under[0] < 0.2 && under[1] < 0.45, `under the crowns ${under}`);
assert(over.every(v => v > 0.99), `over them ${over}`);
assert(glade.every(v => v > 0.99), `in a glade ${glade}`);

// a craft that flies from the glade in under the trees: it goes over softly, and one far off is let be
const land = { ceiling: 1000, weather: null, surfaceAt: () => 0, hit: () => -1 },
  u = { id: 1, isFighter: true, x: 150, y: 0, z: 20 },
  world = { sfLand: land, units: [u], possessedEntityId: 1 },
  S = new CraftShade(),
  frame = () => (S.begin(world, 1 / 60, { x: 0, y: 0, z: 40 }), S.of(u));
assert.equal(frame().w, MARK);
assert.equal(S.isNew(u), true);
assert.equal(S.isNew(u), false);
let was = frame().y;
assert(was > 0.99);
u.x = -150;
for (let i = 0; i < 120; i++) {
  const now = frame().y;
  assert(now <= was + 1e-9 && was - now < 0.08, `a step of ${was - now} in one frame`);
  was = now;
}
assert(was < 0.45, `two seconds later it is in the shade: ${was}`);
u.x = 9000;
assert.deepEqual(frame().toArray(), [1, 1, 1, MARK]);
// (in rain a craft far off has the light it would have near by over the roofs: nothing jumps as it comes closer)
land.weather = { kind: 'rain' };
assert.deepEqual(frame().toArray(), [...wet, MARK]);

// One that still arrives is seen by then, and is lit like the others: its light does not jump as it is let go.
land.weather = null;
const late = { id: 2, isFighter: true, hyper: { f: 10 }, x: -150, y: 0, z: 20 };
world.units.push(late);
S.begin(world, 1 / 60, { x: 0, y: 0, z: 40 });
assert(S.of(late).y < 0.45);
// (and it is drawn so: the last step of the way in and the first one after it have the same tint; a jump keeps its own)
{
  const { hullTint } = await import('../public/js/game/instances.js'),
    lit = { haze: { color: S.of(late).clone() } },
    on = [...hullTint({ ...lit, hyper: { f: 149, fly: 260, dark: 0 }, hyperGlow: [0.6, 0.7, 0.86, 0] })],
    off = [...hullTint({ ...lit, hyper: null })];
  assert.deepEqual(on, off);
  assert.equal(on[3], MARK);
  assert.deepEqual(hullTint({ ...lit, hyper: { f: 20 }, hyperGlow: [0.5, 0.5, 0.5, 0.4] }), [0.5, 0.5, 0.5, 0.4]);
  assert.deepEqual(hullTint({ hyper: { f: 20, dark: 0.3 } }), [0, 0, 0, 0.3]);
  assert.deepEqual(hullTint({}), [0, 0, 0, 0]);
}
assert(/craftShade && u\.isFighter\) this\.shadeCraft/.test((await import('node:fs')).readFileSync(new URL('../public/js/game/render.js', import.meta.url), 'utf8')));

// In full sun the light on a hull levels off below what burns white, evenly, and what is under it is let be.
const level = p => (p > 0.7 ? 0.7 + 0.35 * (1 - Math.exp((0.7 - p) * 2)) : p);
for (let p = 0, was = -1; p < 4; p += 0.01) {
  assert(level(p) > was && level(p) <= 1.05 && level(p) <= p + 1e-9);
  was = level(p);
}
// The three shaders of a hull all know the mark.
const { readFileSync } = await import('node:fs');
for (const f of ['model.js', 'gpu/programs.js', 'd3d9/material.js']) assert(/t\.a < -2\.5/.test(readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8')), f);
console.log('sf craft shade: ok');
