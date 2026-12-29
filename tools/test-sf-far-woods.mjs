// The far woods of a land battle: a tree's pictures show it as it is, from all round and from above, whatever the light; what
// is sown past the edge stands on the ground, off the water and out to the haze; both renderers draw the same.
import assert from 'node:assert/strict';
import { decodeDXT } from '../public/js/ddsdecode.js';
import { DOTS, SHEET, VIEWS, bakeTree, reachOf } from '../public/js/game/farbake.js';
import { FAR_SOW, sowFar, standOf } from '../public/js/game/sflandfarsow.js';

// ---- a tree of a trunk and one ball of leaves, red on its +x side
const quad = (at, w, h) => [-w, -w, h[0], w, -w, h[0], w, w, h[1], -w, w, h[1]].map((v, i) => v + at[i % 3]);
const box = (at, r, low, high) => {
  const place = [],
    normal = [],
    index = [];
  for (const [x, y] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
    const n = place.length / 3;
    for (const [s, z] of [[-1, low], [1, low], [1, high], [-1, high]]) {
      place.push(at[0] + x * r - y * s * r, at[1] + y * r + x * s * r, z);
      normal.push(x, y, 0);
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const n = place.length / 3;
  place.push(...quad([at[0], at[1], 0], r, [high, high]));
  for (let i = 0; i < 4; i++) normal.push(0, 0, 1);
  index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  return { place: Float32Array.from(place), normal: Float32Array.from(normal), uv: new Float32Array((place.length / 3) * 2), shade: new Float32Array(place.length / 3).fill(0.5), index: Uint32Array.from(index) };
};
const tree = [
    { ...box([0, 0], 4, 0, 60), leaf: false, cut: 0, color: [0.6, 0.6, 0.6], picture: null },
    { ...box([0, 0], 30, 50, 110), leaf: true, cut: 0, color: [0.4, 1.6, 0.4], picture: null }
  ],
  baked = bakeTree({ parts: tree }),
  first = baked.mips[0],
  px = decodeDXT(first.data, first.width, first.height, 3 + 2),
  ways = decodeDXT(baked.mips[DOTS.copies].data, SHEET.wide / 2, SHEET.high / 2, 5);
assert.equal(baked.mips.length, 2 * DOTS.copies - 1);
assert.deepEqual([first.width, first.height, baked.box.low, Math.round(baked.box.high)], [SHEET.wide, SHEET.high, 0, 110]);
// (what is at `up` units over its foot, `aside` of its middle, in view `turn`, `tilt`)
const at = (turn, tilt, aside, up, sheet = px, k = 1) => {
  const [low, high] = reachOf(baked.box, tilt),
    x = Math.floor((turn + aside / baked.box.wide / 2 + 0.5) * DOTS.wide * k),
    y = Math.floor((VIEWS.tilts - 1 - tilt + 1 - (up - low) / (high - low)) * DOTS.high * k),
    i = (y * SHEET.wide * k + x) * 4;
  return [...sheet.subarray(i, i + 4)];
};
for (let turn = 0; turn < VIEWS.turns; turn++) {
  const crown = at(turn, 0, 0, 80),
    trunk = at(turn, 0, 0, 25);
  assert.ok(crown[3] > 200 && crown[1] > crown[0] * 2, `its crown is green from side ${turn}: ${crown}`);
  assert.ok(trunk[3] > 200 && Math.abs(trunk[1] - trunk[0]) < 24, `and its trunk grey: ${trunk}`);
  assert.ok(at(turn, 0, 20, 25)[3] < 60, 'nothing beside the trunk');
}
const front = at(0, 0, 0, 80, ways, 0.5),
  behind = at(4, 0, 0, 80, ways, 0.5),
  above = at(0, 3, 0, 110 * Math.cos((74 * Math.PI) / 180), ways, 0.5);
assert.ok(front[0] > 220 && behind[0] < 35, `each side faces its own way: ${front} ${behind}`);
assert.ok(above[2] > 220, `from above its top is seen: ${above}`);
assert.ok(front[3] > 160 && at(0, 0, 0, 25, ways, 0.5)[3] < 100, 'leaves are told from wood');
// (as much of it in every copy)
const share = m => {
    const all = decodeDXT(m.data, m.width, m.height, 5);
    let n = 0;
    for (let i = 3; i < all.length; i += 4) if (all[i] > 127) n++;
    return n / (all.length / 4);
  },
  whole = share(first);
for (const m of baked.mips.slice(1, 4)) assert.ok(Math.abs(share(m) - whole) < 0.12 * whole, `${m.width} wide it is as thick: ${share(m)} of ${whole}`);

// ---- what is sown past the edge
const land = (extra = {}) => ({
    halfX: 3000,
    halfY: 2000,
    water: null,
    made: { wood: true },
    beyond: { regionAt: () => ({ kind: 'plain' }) },
    isBeyond: (x, y) => Math.abs(x) > 3000 || Math.abs(y) > 2000,
    heightAt: x => (x > 6000 ? -100 : 0.01 * x),
    ...extra
  }),
  kinds = [{ many: 100, parts: tree, tiles: [{ at: [] }] }, { many: 4, parts: tree, tiles: [{ at: [] }] }],
  stands = standOf(kinds, land()),
  sown = sowFar(land({ water: 0 }), kinds, stands.length, 9000);
assert.equal(stands.length, FAR_SOW.kinds);
assert.equal(stands[0].length, FAR_SOW.trees * tree.length, 'a stand is of whole trees');
assert.ok(sown.every(o => o.z < 90 && o.x < 6000 && o.x > 0), 'none in the water');
const dry = sowFar(land(), kinds, stands.length, 9000),
  singles = dry.filter(o => o.layer < kinds.length),
  past = o => Math.max(Math.abs(o.x) - 3000, Math.abs(o.y) - 2000);
assert.ok(singles.every(o => past(o) > 0 && past(o) <= FAR_SOW.single) && singles.length > 5000, `single trees near by: ${singles.length}`);
assert.ok(dry.some(o => past(o) > 8600), 'and stands to the haze');
assert.ok(dry.length < 60000, `no more than can be drawn: ${dry.length}`);
assert.deepEqual(sowFar(land(), kinds, stands.length, 9000), dry, 'the same every time');
assert.ok(sowFar(land({ made: null }), kinds, stands.length, 9000).length < dry.length / 20, 'open country stays open');

console.log('far woods ok');
