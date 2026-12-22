// Halo's jump (ours), for a source with `slipspace` (sffactions.js): in place of a streak of light, a round rupture of
// blue-green light opens across the ship's way and the ship comes out through it, or goes in. sfhyperfx.js calls these
// in place of its own drawing. As there, the simulation moves the ship and everything here follows from the jump's own
// frame, so every page draws the same one, from the sprite and beam batches render.js already has.
import { HYPER } from './sim.js';
import { SF_SOURCES, sfSource } from './sffactions.js';

export const slipspace = () => SF_SOURCES[sfSource()]?.slipspace || null;

const clamp01 = x => (x < 0 ? 0 : x > 1 ? 1 : x);
const hash = k => {
  const s = Math.sin(k * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
// How far a ship still has to go at frame f of its jump in (and has gone, played backwards, in its jump out).
const left = f => {
  const i = Math.min(HYPER.frames - 1, Math.max(0, Math.floor(f)));
  return HYPER.far - (HYPER.gone[i] + (HYPER.gone[i + 1] - HYPER.gone[i]) * (f - i));
};
// A ship is wholly out of the rupture, or begins to go in, by this frame; a short one, as soon as it is seen.
const OUT_BY = 105,
  SMALL_AT = 41;

// The jump's rupture: how far from the jump's end it stands, how wide it is, and the frame a ship is clear of it.
function ruptureOf(h, k) {
  if (h.slip) return h.slip;
  const back = Math.max(k.L * 1.03 + left(OUT_BY), left(SMALL_AT) - k.L);
  let clear = HYPER.show;
  while (clear < OUT_BY && left(clear) > back - k.L * 1.03) clear++;
  return (h.slip = { back, clear, r: k.W * 1.35 + k.L * 0.12, seed: hash(h.tx + h.ty * 3.7) * 100 });
}

// Ruptures whose ship has gone in: they close by themselves.
const closing = [];
let world = null,
  clock = 0;
export function beginSlip(w, dt) {
  if (w !== world) {
    world = w;
    closing.length = 0;
  }
  clock += dt;
  for (let i = closing.length - 1; i >= 0; i--) if ((closing[i].age += dt) > 0.7) closing.splice(i, 1);
}
export function endSlip(sp, bolts, lit) {
  for (const c of closing) draw(c, (1 - c.age / 0.7) ** 1.5, 1 + 0.6 * Math.max(0, 1 - c.age * 5), sp, bolts, lit);
}

// One ship's jump, once a frame. `stretch(k, anchor)` draws the hull at k of its length, the bow (1) or stern (-1) held.
export function drawSlip(u, k, sp, bolts, lit, stretch, glow) {
  const h = u.hyper,
    R = ruptureOf(h, k),
    fx = Math.cos(h.h),
    fy = Math.sin(h.h),
    way = h.out ? 1 : -1,
    at = { x: h.tx + fx * R.back * way, y: h.ty + fy * R.back * way, z: u.z || 0, fx, fy, r: R.r, w: k.w, seed: R.seed, age: 0 },
    // (the pilot's own craft is not drawn flattened: its camera is on it)
    own = u.id === u.world?.possessedEntityId,
    // how much of the hull is on this side of the rupture
    out = (R.back + k.L - left(h.f)) / (2 * k.L),
    part = clamp01(out);
  if (h.shown || h.out) {
    if (!own) stretch(Math.max(0.02, part), h.out ? -1 : 1);
    glow(0.75 * (1 - part) ** 0.7);
  }
  // opens a moment before the ship reaches it, flares as it passes, and closes behind it
  let open, power;
  if (h.out) {
    open = clamp01((R.clear + 34 - h.f) / 24);
    power = 1 + 0.5 * (1 - part);
    if (h.f <= HYPER.show + 3 && !h.slipGone) {
      h.slipGone = true;
      closing.push(at);
      return;
    }
    if (h.slipGone) return;
  } else {
    open = clamp01((h.f - 18) / 14) * (1 - clamp01((h.f - R.clear - 6) / 28));
    power = 1 + 0.6 * Math.max(0, 1 - Math.abs(h.f - HYPER.show - 3) / 8);
  }
  if (open > 0.01) draw(at, open, power, sp, bolts, lit);
}

// The rupture: a disc of light across the ship's way, `open` of its width, with a ragged rim that boils and throws arcs.
function draw(q, open, power, sp, bolts, lit) {
  const [cr, cg, cb] = slipspace(),
    small = q.w < 0.25,
    r = q.r * Math.sqrt(open) * (small ? 1.6 : 1),
    a = Math.min(1, open * 1.4) * power;
  const put = (d, turn, size, R, G, B, A) => {
    const s = Math.cos(turn) * d;
    sp.add(q.x - q.fy * s, q.y + q.fx * s, q.z + Math.sin(turn) * d, size, R, G, B, A);
  };
  put(0, 0, r * 1.1, 0.75, 1, 1, 0.6 * a);
  const rings = small ? [[0.6, 6, 0.7]] : [[0.4, 8, 0.62], [0.74, 15, 0.5]];
  for (const [d, n, size] of rings)
    for (let i = 0; i < n; i++) {
      const wob = 0.8 + 0.2 * Math.sin(clock * 5 + i * 2.1 + q.seed);
      put(r * d, (i / n) * Math.PI * 2 + clock * 0.5 + q.seed, r * size, cr + 0.15, cg, cb, 0.34 * a * wob);
    }
  const rim = small ? 9 : 30;
  for (let i = 0; i < rim; i++) {
    const boil = Math.sin(clock * (4 + 3 * hash(i + q.seed)) + i * 1.7);
    put(r * (1 + 0.07 * boil), (i / rim) * Math.PI * 2 - clock * 0.3, r * (small ? 0.5 : 0.36) * (1 + 0.35 * boil), cr * 0.7, cg * 0.85, cb, 0.6 * a);
  }
  // arcs of lightning off the rim, each new every few frames
  const beat = Math.floor(clock * 14);
  for (let i = 0; i < (small ? 1 : 5); i++) {
    if (hash(beat * 7 + i + q.seed) < 0.35) continue;
    let turn = hash(beat * 3 + i * 11 + q.seed) * Math.PI * 2,
      d = r * 0.95,
      px, py, pz;
    for (let j = 0; j < 4; j++) {
      const s = Math.cos(turn) * d,
        x = q.x - q.fy * s,
        y = q.y + q.fx * s,
        z = q.z + Math.sin(turn) * d;
      if (j) bolts.add(px, py, pz, x, y, z, r * 0.03, cr * a, cg * a, cb * a);
      px = x;
      py = y;
      pz = z;
      d += r * (0.06 + 0.12 * hash(beat + i * 5 + j));
      turn += (hash(beat * 2 + i * 3 + j * 17) - 0.5) * 0.4;
    }
  }
  if (lit) lit.add(q.x, q.y, q.z, Math.max(400, r * 3), cr, cg, cb, 2.2 * a);
}
