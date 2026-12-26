// The air over a planet (sfland.js), for the pilot at this machine: haze and thin cloud that stream past, vapour off the
// wingtips in hard turns, dives and boost, craft that fall and burn when shot down, and the wind that smoke and the view
// go with. In space there is none of it. To be seen and heard only: the battle, its craft and their aim know nothing of it.
import * as THREE from 'three';
import { hullPoints } from './sflandhit.js';
import { sfCraftFlight, starfighterCapabilities } from './sfdefs.js';
import { BAND } from './sfherolight.js';
import { CELL } from './sffxcells.js';

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v),
  smooth = (a, b, v) => {
    const k = clamp((v - a) / (b - a));
    return k * k * (3 - 2 * k);
  };

// The wind over the land at `time`: the way it blows (x, y, length 1), its speed (units a second) and how much of a gust
// is going through (0 to 1). A clear day's light breeze.
export function breeze(land, time) {
  const to = land.windTo || 0,
    s = Math.sin(time * 0.42) + 0.6 * Math.sin(time * 1.03 + 1) + 0.35 * Math.sin(time * 1.9 + 2),
    gust = smooth(0, 1, (s + 0.5) / 1.9);
  return { x: Math.cos(to), y: Math.sin(to), speed: 9 * (0.8 + 0.6 * gust), gust };
}
// How much of a storm a wind of `speed` is, 0 to 1: a clear day's is none.
export const stormOf = speed => clamp((speed - 14) / 90);

// How fast craft `u` flies for what it can do: 1 at its top speed, more in a boost.
export const paceOf = u => (u.speed || 0) / Math.max(1, (u.maxSpeed || 1) * sfCraftFlight(u.type).pace);

// How loud the wind is about craft `u`, 0 to 1: by its speed, more so in a dive, a boost and a gust.
export function windLoud(u, boost = 0, wind = null) {
  const fast = clamp(paceOf(u), 0, 1.6),
    dive = clamp(-Math.sin(u.pitch || 0) * 1.4);
  return clamp(0.34 * fast * fast + 0.4 * dive * fast + 0.22 * boost + (wind ? 0.2 * stormOf(wind.speed) * (0.4 + 0.6 * wind.gust) : 0));
}

// How hard the pilot skims the ground or what stands on it, 0 to 1: how near it is under the craft and to its sides, by
// how fast they fly. Only what is very near counts, or a raid's usual low flight would never be quiet.
const LOW = { reach: 62, from: 0.55, full: 1.25 };
export function skimLand(land, u) {
  const fast = clamp((paceOf(u) - LOW.from) / (LOW.full - LOW.from));
  if (!fast) return 0;
  const { x, y } = u,
    z = u.z || 0,
    R = LOW.reach;
  if (!land.near(x, y, z, R)) return 0;
  const s = Math.sin(u.heading),
    c = Math.cos(u.heading);
  let near = 1;
  for (const [a, up] of [[0, -1], [1, 0], [-1, 0], [0.7, -0.7], [-0.7, -0.7], [0, 1]]) {
    const t = land.hit(x, y, z, x - s * a * R, y + c * a * R, z + up * R);
    if (t >= 0 && t < near) near = t;
  }
  const close = 1 - near;
  return close * close * (3 - 2 * close) * fast;
}

// A wreck's fall: gravity (units a second, each second), how the air slows it, and how long it may take at most.
export const FALL = { g: 62, drag: 0.16, most: 9 };
// Moves the wreck at `h` (x, y, z) with speed `v` (vx, vy, vz) on by `dt`. True once it has met the ground, or something
// on it: it lies where they met.
export function fall(land, h, v, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.04)),
    d = dt / n,
    slow = Math.exp(-FALL.drag * d);
  for (let i = 0; i < n; i++) {
    v.vx *= slow;
    v.vy *= slow;
    v.vz = v.vz * slow - FALL.g * d;
    const x = h.x + v.vx * d,
      y = h.y + v.vy * d,
      z = h.z + v.vz * d,
      t = land.hit(h.x, h.y, h.z, x, y, z);
    if (t >= 0) {
      h.x += (x - h.x) * t;
      h.y += (y - h.y) * t;
      h.z += (z - h.z) * t;
      return true;
    }
    h.x = x;
    h.y = y;
    h.z = z;
    const g = land.surfaceAt(x, y);
    if (z <= g) {
      h.z = g;
      return true;
    }
  }
  return false;
}

const X = new THREE.Vector3(1, 0, 0),
  Y = new THREE.Vector3(0, 1, 0),
  Z = new THREE.Vector3(0, 0, 1),
  _q = new THREE.Quaternion();
// A craft shot down over the land falls in place of spinning off along `path` (render.js deathClone): it keeps its way,
// its nose drops with it, it rolls over slowly and burns until it meets the ground.
export function startFall(air, path, at, vx, vy, vz) {
  const v = { vx, vy, vz },
    w = air.falling(at, path.size),
    roll = (path.roll < 0 || (!path.roll && Math.random() < 0.5) ? -1 : 1) * (1.6 + 2.2 * Math.random());
  path.fall = {
    most: FALL.most,
    // Moves its model `holder`; false once it is down.
    step(holder, dt) {
      if (w.down || fall(air.land, holder.position, v, dt)) return !(w.down = true);
      const k = 1 - Math.exp(-dt * 2.2),
        flat = Math.hypot(v.vx, v.vy);
      path.heading += turnOf(flat > 1 ? Math.atan2(v.vy, v.vx) : path.heading, path.heading) * k;
      path.pitch += (Math.atan2(v.vz, flat) - path.pitch) * k;
      path.roll += roll * dt;
      holder.quaternion.setFromAxisAngle(Z, path.heading + Math.PI / 2).multiply(_q.setFromAxisAngle(X, -path.pitch)).multiply(_q.setFromAxisAngle(Y, path.roll));
      return true;
    }
  };
}

// Places that stand still in the air while the craft flies by: in a box `box` across round the view, that repeats.
const spread = (n, seed) => {
  const a = new Float32Array(n * 4);
  for (let i = 0, s = seed; i < a.length; i++) {
    s = (s * 48271) % 2147483647;
    a[i] = s / 2147483647;
  }
  return a;
};
const WISPS = { n: 44, box: 1500, near: 110, far: 700, size: 34, thick: 0.13, at: spread(44, 7717) },
  STREAMS = { n: 110, box: 460, near: 20, far: 215, thick: 0.34, at: spread(110, 90281) };
// (over the ground there is dust instead: sfflightfx.js, sflandkick.js)
const ABOVE = 26;
// Vapour off the wingtips: how long it hangs (s), how often a new piece begins, how far off it is drawn, and on how many
// craft at once.
const VAPOUR = { life: 0.7, every: 0.045, far: 1500, most: 14, turn: 0.58 };
// Its puffs: `per` to each piece of its way, of `size` at first and `grown` more by the end (of the wreck's), gone by turns
// between `first` and all of its life.
const SMOKE = { life: 2.6, every: 0.07, per: 4, size: 0.32, grown: 1.1, first: 0.45, grey: 0.17 };
// A steady number from 0 to 1 for two whole ones.
const odd = (i, j) => {
  let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + 97) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

// A craft's two wingtips from the points `P` of its hull: its widest point on one side, and just across from it on the
// other (an X-wing has two tips a side, and vapour off the top one here and the bottom one there looks wrong). One wider
// on one side than on the other has its widest point on each.
export const tipsOf = P => {
  let a = P[0],
    b = P[0];
  for (const p of P) {
    if (p[0] < a[0]) a = p;
    if (p[0] > b[0]) b = p;
  }
  return Math.abs(a[0] + b[0]) < 0.05 * (b[0] - a[0]) ? [a, [-a[0], a[1], a[2]]] : [a, b];
};
const placed = (m, p) => ({ x: m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], y: m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], z: m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14] });
const turnOf = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

export class LandAir {
  // `tint` is the colour of the haze (red, green, blue).
  constructor(renderer, world, land, tint) {
    Object.assign(this, { renderer, world, land, tint });
    this.now = 0;
    this.off = { x: 0, y: 0 }; // (how far the wind has carried the air)
    this.wind = breeze(land, 0);
    this.pull = FALL.g; // (what sparks and plates fall by: sffx.js)
    this.trails = new Map(); // craft -> its vapour
    this.falls = new Set(); // wrecks on their way down, and craft that trail smoke
    this.hurt = new Map(); // craft -> its smoke, one of those
  }
  // Each frame. `boost` is how much the pilot's craft `lead` is boosting.
  step(dt, lead, eye) {
    const { world, land, wind } = this;
    Object.assign(wind, breeze(land, world.time + (world.sfAhead || 0)));
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    this.now += dt;
    this.off.x += wind.x * wind.speed * dt;
    this.off.y += wind.y * wind.speed * dt;
    this.lead = lead && !lead.dead && !lead.hyper ? lead : null;
    const near = [];
    for (const u of world.units) {
      if (!u.isFighter || u.dead || u.hyper || !u.obj?.visible) continue;
      const d = (u.x - eye.x) ** 2 + (u.y - eye.y) ** 2 + ((u.z || 0) - eye.z) ** 2;
      if (d < VAPOUR.far * VAPOUR.far) near.push({ u, d });
    }
    if (near.length > VAPOUR.most) near.sort((a, b) => a.d - b.d).length = VAPOUR.most;
    for (const { u } of near) this.vapour(u, dt);
    for (const [u, T] of this.trails) {
      while (T.P.length && this.now - T.P[0].t > VAPOUR.life) T.P.shift();
      if (!T.P.length && this.now - T.seen > 1) this.trails.delete(u);
    }
    for (const [u, w] of this.hurt)
      if (this.now - w.seen > 0.15) {
        w.down = true;
        this.hurt.delete(u);
      }
    for (const w of this.falls) {
      const l = w.P[w.P.length - 1];
      if (!w.down && (!l || this.now - l.t > SMOKE.every)) w.P.push({ x: w.h.x, y: w.h.y, z: w.h.z, t: this.now, i: w.i++ });
      while (w.P.length && this.now - w.P[0].t > (w.life || SMOKE.life)) w.P.shift();
      if (w.down && !w.P.length) this.falls.delete(w);
    }
  }
  // How much vapour craft `u` draws now (0 to 1), and the piece that begins there.
  vapour(u, dt) {
    let T = this.trails.get(u);
    if (!T) this.trails.set(u, (T = { P: [], tips: tipsOf(hullPoints(u).points), k: 0, turn: 0, h: u.heading, p: u.pitch || 0 }));
    const rate = Math.hypot(turnOf(u.heading, T.h) * Math.cos(u.pitch || 0), (u.pitch || 0) - T.p) / dt / starfighterCapabilities(u).profile.yawRate,
      pace = paceOf(u),
      boost = u === this.lead ? this.renderer.chase?.boosting || 0 : 0;
    T.h = u.heading;
    T.p = u.pitch || 0;
    T.seen = this.now;
    T.turn += (clamp(rate, 0, 1.5) - T.turn) * (1 - Math.exp(-dt / 0.12));
    const want = clamp(Math.max(smooth(VAPOUR.turn, 1, T.turn) * smooth(0.35, 0.8, pace), 0.8 * smooth(0.45, 0.9, -Math.sin(u.pitch || 0)) * smooth(0.7, 1.1, pace), 0.55 * boost));
    T.k += (want - T.k) * (1 - Math.exp(-dt / (want > T.k ? 0.1 : 0.25)));
    const l = T.P[T.P.length - 1];
    if ((T.k > 0.03 || (l && l.k > 0)) && (!l || this.now - l.t >= VAPOUR.every)) T.P.push({ t: this.now, k: T.k > 0.03 ? T.k : 0, at: T.tips.map(p => placed(u.obj.matrix.elements, p)) });
  }
  // A wreck begins to fall: `h` is its place (moved by fall()), `size` how large it is.
  falling(h, size) {
    const w = { h, size: clamp(size * 0.35, 4, 16), P: [], down: false, seed: Math.random() * 100, i: (Math.random() * 1e6) | 0 };
    this.falls.add(w);
    return w;
  }
  // Craft `u` trails smoke from `at` this frame, `thick` 0 to 1 (sfflightfx.js HurtCraft).
  smoking(u, at, size, thick) {
    let w = this.hurt.get(u);
    if (!w) this.hurt.set(u, (w = Object.assign(this.falling({ ...at }, size), { bare: true, life: 1.7, size: size * 1.5 })));
    Object.assign(w.h, at);
    w.seen = this.now;
    w.thick = thick;
  }
  // The bands of vapour (sfherolight.js), drawn with the Heroes'.
  bands(light) {
    const { now, tint } = this,
      white = tint.map(v => 0.35 + 0.65 * v);
    for (const [u, T] of this.trails) {
      const n = T.P.length;
      if (!n) continue;
      const r = clamp(u.visualRadius || 8, 5, 24),
        going = T.P[n - 1].k > 0 && !u.dead && u.obj;
      for (let j = 0; j < 2; j++) {
        const P = T.P.map(q => ({ x: q.at[j].x, y: q.at[j].y, z: q.at[j].z, t: q.t, k: q.k }));
        if (going) P.push({ ...placed(u.obj.matrix.elements, T.tips[j]), t: now, k: T.k });
        if (P.length < 2) continue;
        const of = q => P[Math.round(q * (P.length - 1))],
          age = q => clamp((now - of(q).t) / VAPOUR.life);
        light.band(P, q => r * (0.03 + 0.05 * age(q)), q => 0.5 * of(q).k * (1 - age(q)) ** 1.4 * clamp(q * 6), white, BAND.vapour, now, r * 0.8);
      }
    }
  }
  // The smoke of `w`, a wreck or a hurt craft (`bare`: no fire of its own here): puffs all along its way, no two alike in size, turn, or how long they hang, thick here and thin
  // there, so that it tears into rags as it ages. (One even band of it is a caterpillar across the sky.)
  smoke(w, fx, eye) {
    const { now, wind } = this,
      life = w.life || SMOKE.life,
      whole = 0.95 * (w.thick ?? 1),
      n = w.P.length;
    for (let i = 0; i < n; i++) {
      const p = w.P[i],
        q = w.P[i + 1] || (w.down ? null : { ...w.h, t: now });
      if (!q) break;
      const far = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z);
      if (w.size < far * 0.001) continue;
      const g = p.i / 5,
        f = smooth(0, 1, g % 1),
        thick = 0.3 + 0.7 * (odd(Math.floor(g), 9) * (1 - f) + odd(Math.floor(g) + 1, 9) * f);
      for (let j = 0; j < SMOKE.per; j++) {
        const h = (j + odd(p.i, j)) / SMOKE.per,
          secs = now - p.t - (q.t - p.t) * h,
          own = SMOKE.first + (1 - SMOKE.first) * odd(p.i, j + 10),
          age = secs / life;
        if (secs < 0 || age >= own) continue;
        const size = w.size * (SMOKE.size + SMOKE.grown * age ** 0.6) * (0.55 + 0.9 * odd(p.i, j + 20)),
          off = w.size * (0.2 + 1.5 * age),
          at = (k, a, b) => a + (b - a) * h + (odd(p.i, j + k) - 0.5) * off,
          x = at(30, p.x, q.x) + wind.x * wind.speed * secs * 0.7,
          y = at(40, p.y, q.y) + wind.y * wind.speed * secs * 0.7,
          z = at(50, p.z, q.z) + 4 * secs,
          near = clamp(Math.hypot(x - eye.x, y - eye.y, z - eye.z) / (size * 1.4) - 0.5),
          grey = SMOKE.grey * (0.7 + 0.8 * odd(p.i, j + 60)),
          warm = Math.max(0, 1 - secs * 5) * 0.5;
        fx.smoke.add(x, y, z, size, grey + warm, grey * 0.96 + warm * 0.4, grey * 0.96 + warm * 0.12, whole * thick * (1 - age / own) ** 1.1 * near, CELL.smoke + ((p.i + j) & 3), (odd(p.i, j + 70) + age * (odd(p.i, j + 80) - 0.5)) * 6.3, 1, 0.92);
      }
    }
  }
  // Haze and cloud in the air round the view `eye`, and the fire of falling wrecks. Strongest to the sides: nothing lies
  // over the way ahead, where the pilot aims.
  draw(fx, eye) {
    const { lead, land, off, now } = this;
    for (const w of this.falls) {
      this.smoke(w, fx, eye);
      if (w.down || w.bare) continue;
      const f = 0.75 + 0.25 * Math.sin(now * 31 + w.seed) * Math.sin(now * 19);
      fx.fire.add(w.h.x, w.h.y, w.h.z, w.size * 0.9 * f, 1, 0.45, 0.13, 0.9, CELL.ball + ((now * 14) & 3), now * 3 + w.seed, 1, 0.5);
      const l = w.P[w.P.length - 1];
      if (l) fx.fire.add((w.h.x + l.x) / 2, (w.h.y + l.y) / 2, (w.h.z + l.z) / 2, w.size * 0.7, 1, 0.36, 0.08, 0.6 * f, CELL.ball + ((now * 14 + 2) & 3), w.seed, 1, 0.5);
    }
    if (!lead || !this.renderer.chase?.on) return;
    const pace = clamp(paceOf(lead), 0, 1.6),
      boost = this.renderer.chase.boosting || 0,
      go = clamp(0.25 + 0.6 * pace + 0.5 * boost, 0, 1.4),
      cp = Math.cos(lead.pitch || 0),
      wx = Math.cos(lead.heading) * cp,
      wy = Math.sin(lead.heading) * cp,
      wz = Math.sin(lead.pitch || 0),
      [r, g, b] = this.tint;
    const each = (S, k, long, put) => {
      const B = S.box,
        half = B / 2;
      for (let i = 0; i < S.n; i++) {
        const j = i * 4,
          at = S.at,
          x = ((((at[j] * B + off.x - eye.x) % B) + B) % B) - half,
          y = ((((at[j + 1] * B + off.y - eye.y) % B) + B) % B) - half,
          z = ((((at[j + 2] * B - eye.z) % B) + B) % B) - half,
          d = Math.sqrt(x * x + y * y + z * z);
        if (d < S.near || d > S.far) continue;
        const ahead = (x * wx + y * wy + z * wz) / d,
          up = eye.z + z - land.surfaceAt(eye.x + x, eye.y + y),
          a = k * smooth(S.near, S.near * 1.8, d) * (1 - smooth(S.far * 0.6, S.far, d)) * (1 - smooth(0.93, 0.985, ahead)) * smooth(ABOVE, ABOVE * 3, up);
        if (a > 0.004) put(eye.x + x, eye.y + y, eye.z + z, at[j + 3], a, i, long);
      }
    };
    // (thick on the way down through the clouds: sflandview.js)
    const down = this.cloud || 0;
    each(WISPS, WISPS.thick * (0.55 + 0.45 * go + 3 * down), 1.2 + 1.5 * pace + 1.2 * boost + 3 * down, (x, y, z, own, a, i, long) =>
      fx.smoke.add(x, y, z, WISPS.size * (0.6 + 0.9 * own), r, g, b, a * (0.5 + 0.5 * own), CELL.smoke + (i & 3), 0, long, 0.9, 1, wx, wy, wz));
    const thin = STREAMS.thick * smooth(0.45, 1.1, pace) * (0.4 + 0.6 * boost);
    if (thin > 0.01)
      each(STREAMS, thin, 7 + 9 * pace + 12 * boost, (x, y, z, own, a, i, long) =>
        fx.smoke.add(x, y, z, 0.35 + 0.3 * own, r, g, b, a * (0.4 + 0.6 * own), CELL.spark, 0, long, 0.9, 1, wx, wy, wz));
  }
}
