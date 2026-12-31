// What is hidden behind the walls of a city's streets (public/js/game/sflandseen.js): from a place that is known only the boxes it
// names are drawn, at once when the eye comes into it; from any other all are; a file for another city is not used.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cityStamp, stampOf } from './seen-stamp.mjs';
const THREE = await import('../public/vendor/three/build/three.module.js');
const { CityCrowd } = await import('../public/js/game/sflandcrowd.js');
const { Seen, signOf } = await import('../public/js/game/sflandseen.js');

const make = more => {
  const geo = new THREE.BoxGeometry(20, 20, 20),
    group = new THREE.Group(),
    at = [];
  for (let x = -5; x < 5; x++) for (let y = -5; y < 5; y++) for (const z of [-90, 30]) at.push([x * 200 + 100, y * 200 + 100, z]);
  if (more) at.push([100, 100, 40]);
  const g = geo.clone();
  for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(new Float32Array(at.length * 4), 4));
  const o = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial(), at.length);
  at.forEach((p, i) => (o.setMatrixAt(i, new THREE.Matrix4().makeTranslation(...p)), (g.attributes.instanceTint.array[i * 4] = i + 1)));
  group.add(o);
  group.userData.tiles = [{ x: 0, y: 0, wide: 2000, far: 9000, meshes: [o] }];
  return { crowd: new CityCrowd({ water: null }, [group], 200, true, null, 120), at };
};
const { crowd, at } = make();
assert.equal(crowd.blocks.length, 200, 'boxes over one another are two');

// The file, as it is described there: cells of 400 by 400 by 100 from (-400, -400, -100); from the first every box with x over 0 is seen.
const fileFor = blocks => {
  const out = [],
    put = v => {
      for (; v > 127; v >>>= 7) out.push((v & 127) | 128);
      out.push(v);
    },
    on = blocks.map((b, i) => (b.x > 0 ? i : -1)).filter(i => i >= 0);
  for (let c = 0; c < 8; c++) {
    put(c ? 0 : on.length);
    if (!c) on.forEach((b, i) => put(b - (i ? on[i - 1] : -1)));
  }
  const head = new DataView(new ArrayBuffer(44 + blocks.length * 6));
  [0x31454553, signOf(blocks), 400, 100, -400, -400, -100, 2, 2, 2, blocks.length].forEach((v, i) => head.setUint32(i * 4, v >>> 0, true));
  blocks.forEach((b, i) => b.box.forEach((v, q) => head.setInt16(44 + i * 6 + q * 2, v, true)));
  return Uint8Array.from([...new Uint8Array(head.buffer), ...out]);
};
const file = fileFor(crowd.blocks),
  cam = new THREE.PerspectiveCamera(120, 2.4, 1, 20000),
  drawn = (x, y, z, dx = 0) => {
    cam.position.set(x, y, z);
    cam.up.set(0, 1, 0);
    cam.lookAt(x + dx, y, z - 1000);
    crowd.frame(cam);
    const k = crowd.kinds[0];
    return new Set(k.mesh.visible ? Array.from({ length: k.mesh.count }, (_, i) => k.tints.array[i * 4] - 1) : []);
  };
assert.equal(Seen.of(file, make(true).crowd.blocks), null, 'made for another city');
assert.equal(Seen.of(new Uint8Array(10), crowd.blocks), null);
const all = drawn(-5, -5, -5);
assert(all.size > 20 && [...all].some(i => at[i][0] < 0) && [...all].some(i => at[i][0] > 0));
crowd.known = Seen.of(file, crowd.blocks);
assert(crowd.known);
const some = drawn(-5, -5, -5);
assert(some.size > 5 && [...some].every(i => at[i][0] > 0), 'what is hidden is left out');
assert.deepEqual([...some].sort(), [...all].filter(i => at[i][0] > 0).sort(), 'and nothing else');
// (one unit on, in another cell, of which nothing is known)
assert([...drawn(1, -5, -5)].some(i => at[i][0] < 0), 'all is there again at once');
assert([...drawn(-5, -5, -5)].every(i => at[i][0] > 0));
assert([...drawn(-5, -5, 5000)].some(i => at[i][0] < 0), 'from outside all is drawn');
// The list that goes with the game is for the city that goes with it, not for an older one: after each build of the city it is made anew.
const listed = new URL('../public/coruscant/SF_CO_SEEN.BIN', import.meta.url);
if (fs.existsSync(listed))
  assert.deepEqual(stampOf(fs.readFileSync(listed)), cityStamp(), 'SF_CO_SEEN.BIN is older than the city: make it anew (tools/seen-stamp.mjs), or all of the city is drawn');
console.log('land seen ok');
