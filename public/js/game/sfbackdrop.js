// The battle beyond a Fleet Battle's own: two great fleets fighting far outside the map, only to be seen. It is worked out
// on each page alone, from the map's name and its own random numbers, as a function of battle time: every pilot sees the
// same one, nothing is sent, and the battle itself (its ships, shots and random numbers) knows nothing of it. It makes no
// sound, and cannot be reached, aimed at or hit.

// How far it keeps from the map: past the furthest a craft can fly out (sfflight.js), with room for a ship and its drift.
const KEEP_OUT = 6000;
// How far past that it reaches out, and how far up and down. (What is right over or under the map is at least OVER away.)
const REACH = 30000,
  HEIGHT = 15000,
  OVER = 13000;
const SPOTS = 11, // where the fighting is thickest
  SHIPS = 640,
  CRAFT = 2400,
  FIGHT_RANGE = 8000, // how far apart two ships that fire on each other may be
  BOLT_SPEED = 2600,
  BOLT_LENGTH = 420,
  BOLT_WIDTH = 16;

const TAU = Math.PI * 2,
  SIZES = [500, 900, 1600, 2600];

export function seedOf(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}
function randomFrom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// A number from 0 to 1 for thing `a`'s turn `b`: the same whenever it is asked for.
function chance(a, b, c = 0) {
  let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(c + 1, 2147483629);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

// The fleets for a map from `min` to `max`: `lengths` are each side's ships' lengths to pick from (units, shortest first), `floors` the planets
// and moons under the battle ({ x, y, r, top }), which no ship is put in.
export function layBackdrop(seed, min, max, { lengths = [SIZES, SIZES], floors = [], ships = SHIPS, craft = CRAFT } = {}) {
  const random = randomFrom(seed),
    cx = (min.x + max.x) / 2,
    cy = (min.y + max.y) / 2,
    hx = (max.x - min.x) / 2 + KEEP_OUT,
    hy = (max.y - min.y) / 2 + KEEP_OUT,
    bell = () => random() + random() + random() - 1.5;
  const clear = (x, y, z) =>
    (Math.abs(x - cx) > hx || Math.abs(y - cy) > hy || Math.abs(z) > OVER) && !floors.some(f => z < f.top + 3000 && (x - f.x) ** 2 + (y - f.y) ** 2 < (f.r + 2000) ** 2);
  // A place anywhere in it (or in direction `a`), thinner further out.
  const anywhere = (a = random() * TAU) => {
    const out = REACH * random() ** 1.6,
      dx = Math.cos(a),
      dy = Math.sin(a),
      edge = Math.min(hx / Math.max(1e-6, Math.abs(dx)), hy / Math.max(1e-6, Math.abs(dy)));
    return { x: cx + dx * (edge + out), y: cy + dy * (edge + out), z: bell() * HEIGHT };
  };
  const spots = [];
  for (let tries = 0; spots.length < SPOTS && tries < 400; tries++) {
    // (one in each direction, so that no side of the map looks out on empty space)
    const p = anywhere(((spots.length + random()) / SPOTS) * TAU);
    if (clear(p.x, p.y, p.z) && spots.every(s => Math.hypot(s.x - p.x, s.y - p.y, s.z - p.z) > 7000)) spots.push({ ...p, wide: 3000 + 5000 * random(), turn: random() * TAU, busy: 35 + 50 * random() });
  }
  const list = [];
  for (let tries = 0; list.length < ships && tries < ships * 20; tries++) {
    const spot = spots.length && random() < 0.72 ? Math.floor(random() * spots.length) : -1,
      s = spots[spot];
    const p = s ? { x: s.x + bell() * s.wide * 1.6, y: s.y + bell() * s.wide * 1.6, z: s.z + bell() * s.wide * 0.9 } : anywhere();
    if (!clear(p.x, p.y, p.z)) continue;
    // the two sides meet at a spot, each thicker on its own side of it, and are mixed elsewhere
    const across = s ? ((p.x - s.x) * Math.cos(s.turn) + (p.y - s.y) * Math.sin(s.turn)) / s.wide : 0,
      side = random() < 0.5 + Math.max(-0.4, Math.min(0.4, across * 0.6)) ? 1 : 0,
      // (most ships are the smaller ones)
      sizes = lengths[side].length ? lengths[side] : SIZES,
      kind = Math.floor(sizes.length * random() ** 1.5),
      length = sizes[kind],
      heading = random() * TAU,
      climb = (random() - 0.5) * 0.25;
    if (list.some(o => Math.abs(o.x - p.x) < 4000 && Math.hypot(o.x - p.x, o.y - p.y, o.z - p.z) < (o.length + length) * 0.7)) continue;
    list.push({
      ...p,
      spot,
      side,
      kind,
      length,
      dx: Math.cos(heading) * Math.cos(climb),
      dy: Math.sin(heading) * Math.cos(climb),
      dz: Math.sin(climb),
      // it goes on and comes about so slowly that no turn is seen: `far` either way
      far: 500 + 900 * random(),
      slow: 0.008 + 0.008 * random(),
      phase: random() * TAU,
      foe: -1,
      every: 3 + 6 * random()
    });
  }
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    let near = FIGHT_RANGE;
    for (let j = 0; j < list.length; j++) {
      const b = list[j];
      if (b.side === a.side) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) * (0.75 + 0.5 * chance(i, j));
      if (d < near) {
        near = d;
        a.foe = j;
      }
    }
  }
  // Squadrons, each round a ship.
  const squads = [];
  for (let n = 0; n < craft && list.length; ) {
    const size = 5 + Math.floor(random() * 8);
    squads.push({ ship: Math.floor(random() * list.length), size, r: 500 + 1800 * random(), tilt: (random() - 0.5) * 1.6, turn: random() * TAU, rate: (random() < 0.5 ? -1 : 1) * (0.05 + 0.09 * random()), phase: random() * TAU });
    n += size;
  }
  return { spots, ships: list, squads };
}

const at = { x: 0, y: 0, z: 0 },
  to = { x: 0, y: 0, z: 0 };
export function shipAt(s, t, out) {
  const k = s.far * Math.sin(t * s.slow + s.phase);
  out.x = s.x + s.dx * k;
  out.y = s.y + s.dy * k;
  out.z = s.z + s.dz * k;
  return out;
}

export class SfBackdrop {
  // `glows` and `bolts`: the batches it draws with (render.js SpriteBatch and BoltBatch). `tints`: each side's gun colour.
  constructor(laid, glows, bolts, tints) {
    this.laid = laid;
    this.glows = glows;
    this.bolts = bolts;
    this.tints = tints;
  }

  // Draws it as it is at battle time `t` (seconds).
  frame(t) {
    const { ships, squads, spots } = this.laid,
      glows = this.glows,
      bolts = this.bolts;
    glows.begin();
    bolts.begin();
    for (let i = 0; i < ships.length; i++) {
      const s = ships[i],
        len = s.length;
      shipAt(s, t, at);
      const x = at.x,
        y = at.y,
        z = at.z,
        back = len * 0.5,
        tint = s.side ? ENGINE_WARM : ENGINE_COOL;
      glows.add(x - s.dx * back, y - s.dy * back, z - s.dz * back, len * 0.03, tint[0], tint[1], tint[2], 0.9);
      if (s.foe >= 0) this.fire(i, s, t, x, y, z, spots[s.spot]);
    }
    for (let i = 0; i < squads.length; i++) {
      const q = squads[i];
      shipAt(ships[q.ship], t, at);
      const a = q.phase + q.rate * t,
        cosTurn = Math.cos(q.turn),
        sinTurn = Math.sin(q.turn);
      for (let k = 0; k < q.size; k++) {
        const b = a - Math.sign(q.rate) * (k * 70) / q.r,
          u = Math.cos(b) * q.r,
          v = Math.sin(b) * q.r * 0.6,
          w = Math.sin(b + 1) * q.r * q.tilt * 0.5 + ((k % 3) - 1) * 45;
        glows.add(at.x + u * cosTurn - v * sinTurn, at.y + u * sinTurn + v * cosTurn, at.z + w, 26, 0.75, 0.85, 1, 0.55);
      }
    }
    for (let i = 0; i < spots.length; i++) this.blast(i, t);
    glows.end();
    bolts.end();
  }

  // Ship i's volleys at its foe: each bolt from where it is fired to where it lands, with a flash there.
  fire(i, s, t, x, y, z, spot) {
    const foe = this.laid.ships[s.foe],
      tint = this.tints[s.side];
    shipAt(foe, t, to);
    const dx = to.x - x,
      dy = to.y - y,
      dz = to.z - z,
      d = Math.hypot(dx, dy, dz) || 1,
      flight = d / BOLT_SPEED,
      // how much of the time this part of the battle is firing: it comes and goes
      busy = spot ? 0.3 + 0.55 * (0.5 + 0.5 * Math.sin((t * TAU) / spot.busy + spot.turn)) : 0.3,
      last = Math.floor(t / s.every);
    for (let turn = last; turn >= 0 && turn * s.every > t - s.every - flight - 2; turn--) {
      if (chance(i, turn) > busy) continue;
      const from = (turn + 0.6 * chance(i, turn, 1)) * s.every,
        shots = 3 + Math.floor(4 * chance(i, turn, 2));
      for (let k = 0; k < shots; k++) {
        const age = t - from - k * 0.17;
        if (age < 0 || age > flight + 0.3) continue;
        const px = (chance(i, turn, 10 + k) - 0.5) * foe.length * 0.5,
          py = (chance(i, turn, 20 + k) - 0.5) * foe.length * 0.5,
          pz = (chance(i, turn, 30 + k) - 0.5) * foe.length * 0.15,
          ex = dx + px,
          ey = dy + py,
          ez = dz + pz;
        if (age <= flight) {
          const head = age / flight,
            tail = Math.max(0, head - BOLT_LENGTH / d);
          this.bolts.add(x + ex * tail, y + ey * tail, z + ez * tail, x + ex * head, y + ey * head, z + ez * head, BOLT_WIDTH, tint[0], tint[1], tint[2]);
        } else {
          const fade = 1 - (age - flight) / 0.3;
          this.glows.add(x + ex, y + ey, z + ez, 90 + 70 * (1 - fade), 1, 0.75, 0.45, fade);
        }
      }
    }
  }

  // The explosions of hot spot i: every so often one of its ships is hit hard.
  blast(i, t) {
    const every = 7 + 9 * chance(i, 0, 5),
      turn = Math.floor(t / every),
      age = t - (turn + 0.5 * chance(i, turn, 6)) * every,
      life = 2.6;
    if (age < 0 || age > life) return;
    const ships = this.laid.ships,
      first = Math.floor(chance(i, turn, 7) * ships.length);
    let s = null;
    for (let k = 0; k < ships.length && !s; k++) if (ships[(first + k) % ships.length].spot === i) s = ships[(first + k) % ships.length];
    if (!s) return;
    shipAt(s, t, at);
    const k = age / life,
      off = (chance(i, turn, 8) - 0.5) * s.length * 0.7,
      size = s.length * (0.25 + 0.5 * Math.sqrt(k)),
      a = (1 - k) ** 2;
    this.glows.add(at.x + s.dx * off, at.y + s.dy * off, at.z + s.dz * off, size, 1, 0.62 - 0.3 * k, 0.3 - 0.22 * k, 1.5 * a);
    if (k < 0.2) this.glows.add(at.x + s.dx * off, at.y + s.dy * off, at.z + s.dz * off, size * 0.6, 1, 0.95, 0.85, 1 - k * 5);
  }
}
const ENGINE_WARM = [1, 0.62, 0.38],
  ENGINE_COOL = [0.5, 0.75, 1];
