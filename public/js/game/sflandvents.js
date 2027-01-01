// What the works of a city of our own give off: steam from their stacks, warm mist over grilles in the floor, sparks before
// a furnace, the flame on a burning stack, and water that falls off a deck into the levels below. Where each stands comes with the map
// (SF_CO_VENTS.JSON: [x, y, z, kind] each). Drawing only, and all of it from the clock: nothing is kept between frames.
import { fetchText } from '../vfs.js';
import { CELL } from './sffxcells.js';

// Each kind: how many puffs at once, how long one lasts (s), how high it goes, how wide it is at its birth and at its end,
// how thick, how far the wind takes it, and how far off it is still drawn. `rest`: how much of the time it is still.
const KINDS = {
  steam: { n: 9, life: 3.6, up: 52, from: 2.6, to: 17, thick: 0.4, bend: 15, far: 1900, rest: 0.45 },
  low: { n: 5, life: 4.4, up: 15, from: 5, to: 14, thick: 0.2, bend: 6, far: 900, rest: 0 },
  sparks: { n: 12, life: 1.1, up: 9, from: 0.35, to: 0.2, thick: 1, bend: 2, far: 700, rest: 0.6 },
  flame: { n: 8, life: 0.8, up: 24, from: 9, to: 3, thick: 0.85, bend: 5, far: 3200, rest: 0 },
  water: { n: 16, life: 3, up: -190, from: 5, to: 15, thick: 0.34, bend: 2, far: 1700, rest: 0 }
};
const SPARK = [2, 0.8, 0.2],
  FIRE = [1.7, 0.75, 0.25],
  WIND = [0.8, 0.6],
  MOST = 1000; // puffs at once, the nearest places first

const part = v => v - Math.floor(v);
// The same number between 0 and 1 for the same place and turn on every page.
const chance = (i, k) => part(Math.sin(i * 127.1 + k * 311.7) * 43758.5453);

// How strongly place `i` blows at `time`: works let off steam in long bursts, each in its own rhythm.
export function blowing(K, i, time) {
  if (!K.rest) return 1;
  const long = 7 + 9 * chance(i, 1),
    t = part(time / long + chance(i, 2)),
    on = 1 - K.rest;
  return t > on ? 0 : Math.min(1, (t * long) / 0.5, ((on - t) * long) / 1.2);
}

// Puts what place `v` (number `i`) gives off at `time` into `smoke`, lit by `light` (r, g, b); `room`: the most puffs. Gives how many.
export function blow(smoke, v, i, time, light, dim = 1, room = Infinity) {
  const K = KINDS[v[3]];
  if (!K) return 0;
  let n = 0;
  for (let k = 0; k < K.n && n < room; k++) {
    const turns = time / K.life + k / K.n + chance(i, 3),
      a = part(turns),
      born = Math.floor(turns),
      // (a puff is as strong as its place was when it left it, so a burst ends from below)
      on = blowing(K, i, time - a * K.life) * dim;
    if (on < 0.02) continue;
    const r1 = chance(i + k * 7, born) - 0.5,
      r2 = chance(i + k * 13, born + 5) - 0.5,
      spark = v[3] === 'sparks',
      fire = v[3] === 'flame',
      wet = v[3] === 'water',
      rise = wet ? K.up * a * a : spark ? K.up * (2.4 * a - 3.6 * a * a) : K.up * (1 - (1 - a) ** 1.7),
      bend = K.bend * a * a,
      wide = spark ? 13 * a : wet ? 10 : fire ? 3 : 4 + 8 * a,
      size = K.from + (K.to - K.from) * (wet ? a : Math.sqrt(a)),
      alpha = K.thick * on * Math.min(1, a * (wet ? 14 : 9)) * (1 - a) ** (wet ? 0.7 : 1.4);
    if (alpha < 0.008) continue;
    const [r, g, b] = spark ? SPARK : fire ? FIRE : light;
    smoke.add(v[0] + r1 * wide + WIND[0] * bend, v[1] + r2 * wide + WIND[1] * bend, v[2] + rise, size, r, g, b, alpha, spark ? CELL.spark : (fire ? CELL.flame : CELL.smoke) + ((k + born) & 3), fire ? r1 * 0.5 : r1 * 6 + a * r2 * 2, wet ? 2.2 : fire ? 1.5 : 1, spark || fire ? 0 : 0.9);
    n++;
  }
  return n;
}

// Draws them round the eye. Null where the map has none. `light`: how bright white is on this land.
export async function ventView(light) {
  const text = await fetchText('SF_CO_VENTS.JSON').catch(() => null);
  if (!text) return null;
  const all = JSON.parse(text).map((v, i) => ({ v, i, d: 0 }));
  let near = [],
    next = -1;
  return {
    draw(fx, time, eye) {
      // (which are near changes slowly: looked up twice a second)
      if (time < next - 1 || time >= next) {
        next = time + 0.5;
        near = all.filter(o => (o.d = Math.hypot(o.v[0] - eye.x, o.v[1] - eye.y, o.v[2] - eye.z)) < (KINDS[o.v[3]]?.far || 0) + 150).sort((a, b) => a.d - b.d);
      }
      let room = MOST;
      for (const { v, i } of near) {
        const { far } = KINDS[v[3]],
          d = Math.hypot(v[0] - eye.x, v[1] - eye.y, v[2] - eye.z);
        if (d > far) continue;
        room -= blow(fx.smoke, v, i, time, light, Math.min(1, (far - d) / (far * 0.25)), room);
        if (room <= 0) break;
      }
    }
  };
}
