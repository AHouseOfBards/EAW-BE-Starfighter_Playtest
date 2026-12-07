// The battle beyond a Fleet Battle's own: two great fleets fighting far outside the map, only to be seen. It is worked out
// on each page alone, from the map's name and its own random numbers, as a function of battle time: every pilot sees the
// same one, nothing is sent, and the battle itself (its ships, shots and random numbers) knows nothing of it. It makes no
// sound, and cannot be reached, aimed at or hit.

// How far it keeps from the map: past the furthest a craft can fly out (sfflight.js), with room for a ship and its drift.
const KEEP_OUT = 6000;
// How far past that the fleets reach.
const REACH = 30000;
const SHIPS = 640,
  CRAFT = 2400,
  FIGHT_RANGE = 6000, // how far apart two ships that fire on each other may be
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

// The fleets for a map from `min` to `max`: one great melee all round it, in a shallow layer at the battle's own height, every
// ship level. It is made of many fights at close range, thickest near the map. In each, large ships of both sides run
// alongside or past each other and fire their broadsides, with smaller ones about them. Fights near one another lie much the
// same way. `lengths` are each side's ships' lengths to pick from (units, shortest first), `floors` the planets and moons
// under the battle ({ x, y, r, top }), which no ship is put in.
export function layBackdrop(seed, min, max, { lengths = [SIZES, SIZES], floors = [], ships = SHIPS, craft = CRAFT } = {}) {
  const random = randomFrom(seed),
    cx = (min.x + max.x) / 2,
    cy = (min.y + max.y) / 2,
    hx = (max.x - min.x) / 2 + KEEP_OUT,
    hy = (max.y - min.y) / 2 + KEEP_OUT,
    around = () => random() + random() - 1,
    sizesOf = side => (lengths[side].length ? lengths[side] : SIZES),
    bend = [random() * TAU, random() * TAU, random() * TAU];
  const clear = (x, y, z) => (Math.abs(x - cx) > hx || Math.abs(y - cy) > hy) && !floors.some(f => z < f.top + 800 && (x - f.x) ** 2 + (y - f.y) ** 2 < (f.r + 1500) ** 2);
  const lie = (x, y) => bend[0] + 1.1 * Math.sin(x / 11000 + bend[1]) + 1.1 * Math.sin(y / 9000 + bend[2]);
  const list = [],
    spots = [];
  for (let tries = 0; list.length < ships && tries < 6000; tries++) {
    const a = random() * TAU,
      out = REACH * random() ** 1.5,
      edge = Math.min(hx / Math.max(1e-6, Math.abs(Math.cos(a))), hy / Math.max(1e-6, Math.abs(Math.sin(a)))),
      x = cx + Math.cos(a) * (edge + 1500 + out),
      y = cy + Math.sin(a) * (edge + 1500 + out),
      z = 500 + (1500 + 0.06 * out) * around(),
      room = 4600 + 0.06 * out;
    if (!clear(x, y, z) || spots.some(s => (s.x - x) ** 2 + (s.y - y) ** 2 < room * room)) continue;
    const spot = spots.length,
      way = lie(x, y) + 0.5 * around(),
      dx = Math.cos(way),
      dy = Math.sin(way),
      // the two sides pass each other, or run the same way
      turned = random() < 0.6 ? Math.PI : 0,
      near = random() < 0.5 ? 1 : -1,
      // (each ship goes on and comes back along its own way, so slowly that no turn is seen)
      slow = 0.008 + 0.006 * random(),
      phase = random() * TAU,
      far = 300 + 700 * random();
    // A ship `along` the way they lie and `aside` from the middle, on its own side of it.
    const put = (side, along, aside, up, from, to) => {
      const sizes = sizesOf(side),
        kind = Math.min(sizes.length - 1, Math.floor(sizes.length * (from + (to - from) * random()))),
        length = sizes[kind],
        b = (side ? near : -near) * aside,
        heading = way + (side ? turned : 0) + 0.16 * around(),
        s = { x: x + dx * along - dy * b, y: y + dy * along + dx * b, z: z + up };
      if (!clear(s.x, s.y, s.z) || list.some(o => Math.abs(o.x - s.x) < 3000 && Math.hypot(o.x - s.x, o.y - s.y, (o.z - s.z) * 2) < (o.length + length) * 0.42)) return;
      list.push({ ...s, spot, side, kind, length, dx: Math.cos(heading), dy: Math.sin(heading), dz: 0, far, slow, phase, foe: -1, every: 3 + 5 * random(), burns: random() < 0.16 ? 1 + Math.floor(3 * random()) : 0 });
    };
    for (const side of [0, 1]) {
      const large = random() < 0.35 ? 2 : 1;
      for (let k = 0; k < large; k++) put(side, 1100 * around() + k * 2700, 750 + 500 * random(), 500 * around(), 0.6, 1);
      for (let k = 2 + Math.floor(2 * random()); k > 0; k--) put(side, 3000 * around(), 900 + 1800 * random(), 900 * around(), 0.3, 0.8);
      for (let k = 1 + Math.floor(2 * random()); k > 0; k--) put(side, 3400 * around(), 300 + 2400 * random(), 1100 * around(), 0, 0.35);
    }
    spots.push({ x, y, z, busy: 35 + 50 * random(), turn: random() * TAU });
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
  // Squadrons, each round a ship: most at the front.
  const squads = [],
    fighting = list.map((s, i) => i).filter(i => list[i].foe >= 0);
  for (let n = 0; n < craft && list.length; ) {
    const size = 5 + Math.floor(random() * 8),
      ship = fighting.length && random() < 0.8 ? fighting[Math.floor(random() * fighting.length)] : Math.floor(random() * list.length);
    squads.push({ ship, size, r: 500 + 1800 * random(), tilt: (random() - 0.5) * 0.9, turn: random() * TAU, rate: (random() < 0.5 ? -1 : 1) * (0.05 + 0.09 * random()), phase: random() * TAU });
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
      // fires along its hull
      for (let k = 0; k < s.burns; k++) {
        const on = (chance(i, k, 40) - 0.5) * len * 0.7,
          flicker = 0.75 + 0.25 * Math.sin(t * (5 + 4 * chance(i, k, 41)) + i);
        glows.add(x + s.dx * on, y + s.dy * on, z + len * 0.03, len * (0.035 + 0.04 * chance(i, k, 42)) * flicker, 1, 0.5, 0.16, 0.9 * flicker);
      }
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
    const every = 14 + 18 * chance(i, 0, 5),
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
