// The picture of a city a raid is fought over (sflandcity.js), for the cards and lists of maps: the game's own is of the
// campaign's map, whose streets are not the ones flown down here. Drawn from its plan as it lies in the battle, seen from straight above.
import { loadMap } from '../ted.js';
import { cityOf, cityPlan, pick } from './sflandcity.js';

const SIZE = 256,
  FINE = 2; // (points to a side of each of the picture's)
const LOT = 105; // about how wide one building is
const kept = new Map();

export function cityPicture(file) {
  if (!kept.has(file)) kept.set(file, draw(file).catch(() => null));
  return kept.get(file);
}

async function draw(file) {
  const O = cityOf(file),
    map = O && (await loadMap(file));
  if (!map) return null;
  const { playMin: a, playMax: b } = map,
    P = cityPlan(map, O, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2),
    N = SIZE * FINE,
    at = v => ((v + 0.5) / N - 0.5) * 2 * O.half,
    kind = new Uint8Array(N * N), // 0 a street, 1 a building, 2 water
    tall = new Float32Array(N * N),
    light = new Float32Array(N * N);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = at(i),
        y = -at(j),
        k = j * N + i,
        is = P.kindAt(x, y);
      kind[k] = is === 'block' ? 1 : is === 'water' ? 2 : 0;
      if (kind[k] !== 1) continue;
      const ix = Math.floor(x / LOT),
        iy = Math.floor(y / LOT),
        high = O.centres.reduce((m, [cx, cy, r, h]) => Math.max(m, h * Math.max(0, 1 - Math.hypot(x - cx, y - cy) / r)), 0),
        // (its roof, and a smaller one on that)
        inner = Math.abs(x / LOT - ix - 0.5) < 0.27 && Math.abs(y / LOT - iy - 0.5) < 0.27;
      tall[k] = 40 + 60 * pick(ix, iy, 1) + 420 * high * pick(ix, iy, 2) + (inner ? 30 : 0);
      light[k] = 0.72 + 0.34 * pick(ix, iy, 3) + (inner ? 0.12 : 0);
    }
  // (what stands higher toward the sun, up and to the left, throws a shadow)
  const unit = (2 * O.half) / N,
    dark = k => {
      for (let s = 1; s < 9; s++) if (kind[k - s * (N + 1)] === 1 && tall[k - s * (N + 1)] - tall[k] > s * unit * 1.5) return 0.55;
      return 1;
    };
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIZE;
  const g = cv.getContext('2d'),
    img = g.createImageData(SIZE, SIZE),
    COLOURS = [
      [122, 116, 108],
      [186, 176, 152],
      [92, 70, 56]
    ];
  for (let j = 0; j < SIZE; j++)
    for (let i = 0; i < SIZE; i++) {
      const sum = [0, 0, 0];
      for (let q = 0; q < FINE * FINE; q++) {
        const k = (j * FINE + Math.floor(q / FINE)) * N + i * FINE + (q % FINE),
          l = (kind[k] === 1 ? light[k] : 1) * dark(k);
        COLOURS[kind[k]].forEach((c, n) => (sum[n] += (c * l) / (FINE * FINE)));
      }
      img.data.set([...sum, 255], (j * SIZE + i) * 4);
    }
  g.putImageData(img, 0, 0);
  return cv;
}
