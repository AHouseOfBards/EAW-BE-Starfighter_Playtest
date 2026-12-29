// How deep in cloud a craft is, worked out on the page once a frame for the pilot's own: the sun on its hull and in its
// cabin, and the glare of its disc, go as far as it is hidden (sflandview.js). Only for what is seen.
import { COVER_TILE, FREE, SOLID } from './sflandtexwork.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
  smooth = (a, b, v) => {
    const k = clamp((v - a) / (b - a));
    return k * k * (3 - 2 * k);
  },
  // (dots each way of the map, and to a slice of the block)
  dot = (at, n) => Math.floor((at - Math.floor(at)) * n) % n;

// How much cloud there is at (x, y, z), 0 to 1: the large heaps of the shader (sfclouds.js MARCH), without the finer ones.
// `C`: { solid, cover, side, heap, drift, own }: the two pictures, dots across the map, and the shader's settings.
export function cloudHere({ solid, cover, side, heap, drift, own }, x, y, z) {
  const X = x + drift.x,
    Y = y + drift.y,
    Z = z + drift.z,
    u = X + 22 * Math.sin(z / 150 + Y / 390),
    v = Y + 22 * Math.sin(z / 190 + X / 430),
    at = (a, b) => (dot(b / COVER_TILE, side) * side + dot(a / COVER_TILE, side)) * 4,
    o = at(u, v),
    foot = z - own.x - (cover[o + 1] / 255) * own.y - 45 * Math.sin(X / 170 + 1.3 * Math.sin(Y / 230)),
    tall = own.z + (cover[o + 2] / 255) * own.w,
    push = clamp(tall * 0.65 - 60, 0, 540),
    high = foot / tall;
  let c = clamp((cover[o] / 255 - 0.03) * 1.12);
  if (high < 0 || high > 1.7 || (c <= 0 && (cover[o + 3] / 255) * FREE > 0.85 * push)) return 0;
  const slice = dot(Z / heap, SOLID.n),
    cell = SOLID.wide / SOLID.across,
    s = ((Math.floor(slice / SOLID.across) * cell + 1 + dot(Y / heap, SOLID.n)) * SOLID.wide + (slice % SOLID.across) * cell + 1 + dot(X / heap, SOLID.n)) * 4,
    n = solid[s] / 255,
    a = n - 0.6,
    b = 0.6 * a * Math.cos(z / 260) + 0.4 * (solid[s + 1] / 255 - 0.6);
  if (push > 40) c = clamp((cover[at(u + a * push, v + b * push)] / 255 - 0.03) * 1.12);
  const d = 1.25 * c ** 0.65 - high - 0.1 - 0.3 * (1 - smooth(0, 0.25, c)) - 0.16 * (1 - smooth(0, 0.3, high));
  return smooth(0, 0.24, Math.min(d, foot / 85) + (n - 0.62) * 0.62 * clamp(720 / tall, 0.4, 1.3));
}

const AHEAD = [-90, 0, 90], // (units along its way: it is in cloud when what lies round it is)
  SUNWARD = [[40, 80], [120, 90], [240, 140], [400, 200]]; // how far off towards the sun, and for how much of the way that stands

// How much of the sun is left for craft `u` in cloud `C` as thick as `thick` a unit, `sun` the way to it: 1 outside. A craft in
// the shadow of a cloud, but not in it, sees the land lit: nothing is taken there.
export function sunIn(C, thick, u, sun) {
  const z = u.z || 0,
    cx = Math.cos(u.heading || 0),
    cy = Math.sin(u.heading || 0),
    round = AHEAD.reduce((n, d) => n + cloudHere(C, u.x + cx * d, u.y + cy * d, z), 0) / AHEAD.length;
  if (!round) return 1;
  const through = SUNWARD.reduce((n, [d, long]) => n + long * cloudHere(C, u.x + sun.x * d, u.y + sun.y * d, z + sun.z * d), 0);
  return 1 - (1 - Math.exp(-240 * thick * round)) * (1 - Math.exp(-thick * through));
}
