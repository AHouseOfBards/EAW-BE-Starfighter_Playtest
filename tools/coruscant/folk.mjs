// One part of a figure, of which people are put together (public/js/game/sflandfolk.js): a rounded piece one unit high and
// wide, a little narrower at the top, in pale paint. Each part is stretched, turned and coloured where it is drawn.
import { Shape } from './shape.mjs';

const RINGS = [
    [0, 0.36],
    [0.07, 0.47],
    [0.3, 0.5],
    [0.72, 0.45],
    [0.94, 0.37],
    [1, 0.22]
  ],
  SIDES = 8,
  PALE = [0.375 + 0.05, 0.9]; // (the pale coat in the picture of paints)

export function figure() {
  const s = new Shape('folk'),
    P = s.parts.paint,
    corner = (i, k) => {
      const [z, r] = RINGS[i],
        [lo, hi] = [RINGS[Math.max(0, i - 1)], RINGS[Math.min(RINGS.length - 1, i + 1)]],
        a = (k / SIDES) * 2 * Math.PI,
        [c, d] = [Math.cos(a), Math.sin(a)],
        // (its normal goes with the curve, so that eight sides look round)
        up = (lo[1] - hi[1]) / Math.max(0.01, hi[0] - lo[0]),
        l = Math.hypot(1, up),
        n = [c / l, d / l, up / l],
        t = [-d, c, 0];
      return [[c * r, d * r, z], n, PALE, t, [0, 0, 1]];
    };
  for (let i = 0; i < RINGS.length; i++) for (let k = 0; k < SIDES; k++) P.v.push(corner(i, k));
  for (let i = 0; i + 1 < RINGS.length; i++)
    for (let k = 0; k < SIDES; k++) {
      const [a, b] = [i * SIDES + k, i * SIDES + ((k + 1) % SIDES)];
      P.idx.push(a, b, b + SIDES, a, b + SIDES, a + SIDES);
    }
  for (const [i, up] of [
    [0, -1],
    [RINGS.length - 1, 1]
  ]) {
    const at = P.v.length;
    for (let k = 0; k < SIDES; k++) P.v.push([corner(i, k)[0], [0, 0, up], PALE, [1, 0, 0], [0, up, 0]]);
    for (let k = 1; k + 1 < SIDES; k++) up > 0 ? P.idx.push(at, at + k, at + k + 1) : P.idx.push(at, at + k + 1, at + k);
  }
  return s;
}
