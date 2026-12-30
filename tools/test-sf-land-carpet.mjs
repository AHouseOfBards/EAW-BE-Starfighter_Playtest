// The short grass about the eye over a land map (sfcarpet.js), without the game: the same by the place alone, only on grass,
// never past the room it has, and kept up with as the eye goes on.
import assert from 'node:assert/strict';
import { REACH, landCarpet, sowSquare, tuftShape } from '../public/js/game/sfcarpet.js';
import { KINDS, MAPS, groundLookOf } from '../public/js/game/sfgroundlooks.js';

// ---- the numbers of each kind of land
assert.deepEqual(groundLookOf('X.TED', 'Volcanic'), {}, 'a kind without a row has nothing');
assert.equal(groundLookOf('X.TED', 'Temperate').Grass, KINDS.TEMPERATE.Grass);
for (const row of [...Object.values(KINDS), ...Object.values(MAPS)])
  for (const [name, v] of Object.entries(row)) assert.ok([v].flat(2).every(n => Number.isFinite(n) && n >= 0), name);

// ---- one square
const { blade, bow } = tuftShape();
assert.equal(blade.length / 4, bow.length / 2);
const make = () => ({ at: new Float32Array(400 * 4), color: new Float32Array(400 * 4), up: new Float32Array(400 * 2) }),
  how = { thick: 1, tint: [1, 1, 1], heightAt: (x, y) => x * 0.1, normalAt: (x, y, n) => Object.assign(n, { x: -0.0995, y: 0, z: 0.995 }), colorAt: () => [0.3, 0.4, 0.2, 1], isGrass: (x, y, ownX) => ownX > 48 },
  a = make(),
  b = make(),
  n = sowSquare(a, 100, 200, 0, 0, how);
assert.equal(sowSquare(b, 100, 200, 0, 0, how), n);
assert.deepEqual(a, b, 'the same every time');
assert.ok(n > 60 && n < 130, `on the half that is grass: ${n}`);
assert.ok(a.at.subarray(0, 400).every(v => v === 0) && a.at.subarray(1200).every(v => v === 0), 'only in its own room');
for (let k = 100; k < 100 + n; k++) {
  const [x, y, z, w] = a.at.subarray(k * 4, k * 4 + 4);
  assert.ok(x > 48 && x < 96.01 && y >= 0 && y < 96.01 && Math.abs(z - x * 0.1) < 1e-4, 'on the ground, in its square');
  assert.ok(w % 1 > 0 && w < 1000);
}

// ---- all of it, as the eye goes on
const land = {
    opts: {}, water: null, heightAt: () => 0, normalAt: how.normalAt, deckAt: () => 0, grid: { cellAt: () => 0 },
    source: { terrain: { layers: [{ texture: 'W_Temperate_Grass03.tga' }], layerIndex: [0] } }
  },
  under = Object.assign(() => [0.3, 0.4, 0.2, 1], { colors: [[0.3, 0.4, 0.2]] }),
  mesh = landCarpet(land, { Grass: 1, Grass_High: 5 }, under),
  { at } = mesh.geometry.attributes,
  count = eye => {
    let k = 0;
    for (let i = 0; i < at.count; i++) if (at.array[i * 4 + 3] && Math.hypot(at.array[i * 4] - eye.x, at.array[i * 4 + 1] - eye.y) < REACH) k++;
    return k;
  },
  eye = { x: 0, y: 0, z: 40 };
mesh.userData.frame(eye);
const whole = count(eye);
assert.ok(whole > 5000, `${whole} tufts`);
for (let f = 0; f < 600; f++) {
  eye.x += 5; // (300 units a second)
  mesh.userData.frame(eye);
}
assert.ok(Math.abs(count(eye) - whole) < whole * 0.04, `it keeps up: ${count(eye)} of ${whole}`);
assert.ok(at.updateRanges.length <= 1);
eye.z = 3000;
mesh.userData.frame(eye);
assert.equal(mesh.visible, false, 'not drawn from high above');
assert.equal(landCarpet(land, {}, under), null, 'off without its number');
assert.equal(landCarpet({ ...land, city: true }, { Grass: 1 }, under), null);
console.log('ok: grass about the eye', whole);
