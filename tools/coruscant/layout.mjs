// Where Coruscant's pieces stand. The main canyon runs along x, 420 wide, its middle at y 0; the low city's roofs are at about 0.
import { WARM } from './shape.mjs';
import { rand } from './paint.mjs';
import { DEEP, STREET, bridge, bullet, depths, front, roofs, slab, speeder } from './pieces.mjs';

export const HALF = 210; // from the canyon's middle to its walls
const PLANS = ['columns', 'shaft', 'heavy', 'stairs', 'halls'];
// The colours of their stone, and of the light in their windows.
const TINTS = [[1.4, 1.27, 1.08], [1.02, 1.1, 1.24], [1.2, 1.14, 1.06], [1.45, 1.13, 0.9], [1.62, 1.54, 1.42]],
  GLOWS = [WARM, [1.3, 0.98, 0.62], [1.12, 1, 0.82]];
// The models: name and shape. Built once.
export const FRONTS = [
  [118, 34, 'columns'], [104, 6, 'shaft'], [92, 52, 'heavy'], [126, 18, 'stairs'], [98, 0, 'halls'],
  [84, 62, 'shaft'], [134, -8, 'columns'], [110, 28, 'heavy'], [88, 14, 'stairs'], [122, 40, 'halls']
];
// Each as it is from near by, and with `far` as it is from far off (_F) or further (_G).
export function models() {
  const out = {},
    add = (name, make, own = {}) => ['', '_F', '_G'].forEach((end, far) => (out[name + end] = Object.assign(make(far), own)));
  FRONTS.forEach(([w, top, plan], k) => add('SF_CO_FRONT' + k, far => front(101 + k * 7, w, top, plan, far), { tint: TINTS[(k * 3) % 5], glow: GLOWS[k % 3] }));
  for (let k = 0; k < 6; k++) add('SF_CO_ROOFS' + k, far => roofs(301 + k * 11, 200, far), { tint: TINTS[(k * 2) % 5], glow: GLOWS[k % 3] });
  add('SF_CO_BRIDGE0', far => bridge(401, HALF + 26, far));
  add('SF_CO_TOWER0', far => slab(501, 896, 150, far), { tint: [1.4, 1.36, 1.35] });
  add('SF_CO_TOWER1', far => bullet(502, 610, 62, far), { tint: [1.5, 1.28, 1.05], glow: GLOWS[1] });
  for (let k = 0; k < 2; k++) add('SF_CO_DEPTHS' + k, far => depths(601 + k, 200, HALF, far));
  for (let k = 0; k < 3; k++) out['SF_CO_SPEEDER' + k] = speeder(k);
  return out;
}
export { DEEP };

// The pieces of the canyon from x `from` to `to`, and the low city `wide` to each side: { file, x, y, z, turn }, turn in quarters.
export function stretch(from, to, wide, seed = 5) {
  const r = rand(seed),
    out = [],
    put = (file, x, y, z, turn = 0) => out.push({ file, x, y, z, turn });
  // the walls: never one twice within four of its place, nor over the canyon from itself
  const at = [[], []];
  for (const side of [0, 1]) {
    let x = from;
    const last = [];
    while (x < to) {
      const near = at[0].filter(e => side && Math.abs(e.x - x) < 260).map(e => e.k),
        left = FRONTS.map((_, k) => k).filter(k => !last.includes(k) && !near.includes(k)),
        k = left[Math.floor(r() * left.length)],
        w = FRONTS[k][0];
      last.push(k);
      if (last.length > 5) last.shift();
      at[side].push({ k, x: x + w / 2 });
      put('SF_CO_FRONT' + k, x + w / 2, side ? HALF : -HALF, 5.6 * Math.floor(r() * 5 - 2), side ? 2 : 0);
      x += w;
    }
  }
  // the low city behind them, but for where a tower stands
  const P = 200 + STREET;
  for (const side of [-1, 1])
    for (let j = 0; HALF + 34 + STREET / 2 + 100 + j * P < wide; j++) {
      const y = side * (HALF + 34 + STREET / 2 + 100 + j * P);
      for (let i = Math.ceil(from / P); i * P < to; i++) {
        const x = i * P;
        if (LANDMARKS.some(o => o.slot && o.x === x && o.y === y)) continue;
        put('SF_CO_ROOFS' + Math.floor(r() * 6), x, y, -4 - 5.6 * Math.floor(r() * 5), Math.floor(r() * 4));
      }
    }
  for (let x = from + 100; x < to; x += 200) put('SF_CO_DEPTHS' + (Math.floor(r() * 2)), x, 0, 0, r() < 0.5 ? 0 : 2);
  return out;
}
// What stands in the finished part alone.
export const LANDMARKS = [
  { file: 'SF_CO_BRIDGE0', x: 130, y: 0, z: -24, turn: 0 },
  { file: 'SF_CO_TOWER0', x: 0, y: 357, z: -4, turn: 0, slot: true },
  { file: 'SF_CO_TOWER1', x: -226, y: -357, z: -4, turn: 0, slot: true }
];
