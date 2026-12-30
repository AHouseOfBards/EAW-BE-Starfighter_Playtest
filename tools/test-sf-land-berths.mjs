// The craft that wait on the landing places of a remade land map (public/js/game/sflandberths.js): the same on every page,
// the usual shuttles of the running game and no hero's, on their deck and no larger than it. Needs no game files.
import assert from 'node:assert/strict';
import * as THREE from '../public/vendor/three/build/three.module.js';
import { Berths, berthsOf, civilOf, craftOf, kindsOf, posedBox, REACH, standOf } from '../public/js/game/sflandberths.js';

const company = craft => ({ str: tag => (tag === 'Company_Transport_Unit' ? craft : '') }),
  many = (craft, n) => Array.from({ length: n }, () => company(craft));
assert.deepEqual(
  craftOf([...many('Own_Ship', 2), ...many('Shuttle_B', 5), ...many('Shuttle_A', 9), ...many('', 20)]),
  ['Shuttle_A', 'Shuttle_B'],
  "a hero's own ship does not wait here"
);

// of their models: no great ship, none twice, and no more loaded than are wanted
const lengths = { GREAT: 340, a: 180, A: 180, B: 90, EMPTY: 0 };
assert.deepEqual(await kindsOf(['GREAT', 'a', 'A', 'EMPTY', 'B'], async f => lengths[f]), ['a', 'B']);
assert.deepEqual(await kindsOf(['EMPTY', 'A'], async f => lengths[f]), [], 'a game whose own craft shows nothing has none');
let loaded = 0;
assert.equal((await kindsOf([...'ABCDEFGH'], async () => (loaded++, 100))).length, 5);
assert.equal(loaded, 5);

const places = Array.from({ length: 200 }, (_, i) => [i * 100, 0, 12, 90, 30]),
  berths = berthsOf(places, 3);
assert.deepEqual(berths, berthsOf(places, 3), 'two pages have other craft');
assert(berths.length > 120 && berths.length < 170, `${berths.length} of 200 places are taken`);
for (const kind of [0, 1, 2]) assert(berths.filter(b => b.kind === kind).length > 20, 'every kind is seen');
assert.equal(berthsOf(places, 0).length, 0, 'a game without shuttles leaves them empty');

// the bays of a spaceport: the game's freighters by turns, none of them a warship or a wreck, and the shuttles as before
const ship = (name, file, tag = 'SpaceUnit') => ({ tag, name, str: k => (k === 'Space_Model_Name' ? file : ''), num: () => 1 });
assert.deepEqual(
  civilOf([
    ship('Merchant_Freighter', 'A.ALO'),
    ship('Merchant_Freighter_Death_Clone', 'A_D.ALO'),
    ship('Bulk_Freighter', 'b.alo', 'SpaceProp_Ship'),
    ship('Old_Freighter', 'B.ALO'),
    ship('Home_One_Type_Liner', 'C.ALO'),
    ship('Freighter_Yard', 'D.ALO', 'GroundStructure'),
    ship('Star_Destroyer', 'E.ALO')
  ]).map(s => s.file),
  ['b.alo', 'A.ALO']
);
const port = berthsOf([...places, [0, 0, 5, 90, 130, 1], [0, 300, 5, 90, 80, 1], [0, 600, 5, 90, 80, 1]], 3, 2);
assert.deepEqual(port.slice(0, -3), berths);
assert.deepEqual(
  port.slice(-3).map(b => b.kind),
  [3, 4, 3]
);
assert.equal(berthsOf([[0, 0, 5, 90, 130, 1]], 3).length, 0, 'a game without freighters leaves the bays empty');

// lengthwise along the place, whichever side of the model is the longer one
for (const [w, d] of [
  [80, 50],
  [70, 110]
]) {
  const s = standOf({ min: { x: -10, y: -20, z: -39 }, max: { x: w - 10, y: d - 20, z: 50 } }, 30);
  assert(Math.abs(Math.max(w, d) * s.size - 30) < 1e-6);
  assert.equal(s.turn !== 0, d > w);
  assert.deepEqual([s.x, s.y, s.z], [w / 2 - 10, d / 2 - 20, -39], 'its feet are on the deck and its middle over the place');
}

// its bounds are those of its pose: a wing that hangs on two bones is folded, a hidden part and a glow do not count
const part = (at, look = {}) => {
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial(look));
    mesh.geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
    return mesh;
  },
  root = new THREE.Group(),
  hull = part([0, 0, 1, 4, 2, 3]),
  wing = part([0, 0, -30]),
  hidden = part([0, 0, -90]),
  mats = new Float32Array([
    ...new THREE.Matrix4().makeTranslation(0, 0, 40).elements,
    ...new THREE.Matrix4().makeTranslation(0, 0, 38).elements
  ]);
wing.geometry.setAttribute('skinIndex', new THREE.Float32BufferAttribute([0, 1, 0, 0], 4));
wing.geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute([0.5, 0.5, 0, 0], 4));
hidden.visible = false;
root.add(hull, wing, hidden, part([0, 0, -60], { transparent: true }));
const box = posedBox({ root, skins: [{ mesh: wing, mats }] });
assert.deepEqual(
  [box.min.toArray(), box.max.toArray()],
  [
    [0, 0, 1],
    [4, 2, 9]
  ]
);

// models are made only where the eye comes, and go along with it
const row = berthsOf(places, 1),
  set = new Berths(row, () => ({}));
const fly = async x => {
  for (let i = 0; i < 40; i++) {
    set.look(
      { x, y: 0, z: 12 },
      (m, b) => (m.at = b),
      m => (m.at = null)
    );
    await null;
    await null;
  }
};
const shown = x => row.filter(b => Math.abs(b.x - x) < REACH).every(b => b.model?.at === b);
await fly(0);
const first = set.made;
assert(shown(0) && first < 25, 'those near the start have theirs, and no others');
await fly(10000);
assert(shown(10000) && row[0].model === null, 'the ones left behind are gone');
const most = set.made;
await fly(0);
await fly(10000);
assert(shown(10000) && set.made === most, 'nothing new is made for a place seen before');
const slow = new Berths(berthsOf(places, 1), () => ({}));
slow.look(
  { x: 0, y: 0, z: 12 },
  () => {},
  () => {}
);
assert.equal(slow.made, 3, 'a look makes three at most');
console.log('waiting craft ok');
