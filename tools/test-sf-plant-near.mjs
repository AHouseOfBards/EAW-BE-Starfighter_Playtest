// The nearest edge of a tree's wood, as sflandplant.js finds it through boxes, is the one that looking at every edge
// finds, to the last bit and also where two are as near: a leaf is lit by where it hangs. node tools/test-sf-plant-near.mjs
import { edgesOf } from '../public/js/game/sflandplant.js';

function slow(wood, x, y, z, best) {
  let at = null;
  for (let k = 0; k < wood.length; k += 6) {
    const ex = wood[k + 3] - wood[k],
      ey = wood[k + 4] - wood[k + 1],
      ez = wood[k + 5] - wood[k + 2],
      s = Math.max(0, Math.min(1, ((x - wood[k]) * ex + (y - wood[k + 1]) * ey + (z - wood[k + 2]) * ez) / (ex * ex + ey * ey + ez * ez || 1))),
      p = [wood[k] + ex * s, wood[k + 1] + ey * s, wood[k + 2] + ez * s],
      d = (p[0] - x) ** 2 + (p[1] - y) ** 2 + (p[2] - z) ** 2;
    if (d < best) [best, at] = [d, p];
  }
  return at && [best, at];
}

let seed = 7,
  bad = 0,
  asked = 0;
const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (let tree = 0; tree < 24; tree++) {
  // (every third on a coarse grid, where many are as near as each other)
  const grid = tree % 3 === 0,
    v = w => (grid ? Math.round(r() * 8) * 5 : Math.fround((r() - 0.5) * w)),
    wood = [];
  for (let i = 0, n = [1, 5, 40, 900][tree % 4]; i < n; i++) {
    const a = [v(60), v(60), v(300)];
    wood.push(...a, ...a.map(q => (grid ? q + Math.round(r() * 2) * 5 : Math.fround(q + (r() - 0.5) * 20))));
  }
  const near = edgesOf(wood);
  for (let i = 0; i < 400; i++) {
    const p = [v(120), v(120), v(320)],
      best = i % 4 ? Infinity : r() * 200;
    asked++;
    if (JSON.stringify(near(...p, best)) !== JSON.stringify(slow(wood, ...p, best))) bad++;
  }
}
console.log(bad ? `FAIL: ${bad} of ${asked} differ` : `ok: ${asked} points, the same edge as by looking at all`);
process.exit(bad ? 1 : 0);
