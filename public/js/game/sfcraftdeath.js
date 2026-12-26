// How a starfighter dies in the Starfighter modes: a short hard flash, fire that keeps the way the craft had and cools to
// dark smoke, sparks, and the craft's own hull in pieces that fly on, burning. One shot to bits goes at once, one that
// spins off or falls (render.js deathClone) burns until it does. Over a planet what is left falls, and a craft that meets
// the ground, water or snow throws that up (sflandkick.js). Drawing only: the battle knows nothing of it.
import * as THREE from 'three';
import { breakModel } from './hullbreak.js';
import { CELL } from './sffxcells.js';
import { SF_PREFS } from './sfprefs.js';

// How long the fire and the smoke of one last (s), and the most deaths and broken craft at once. In space all of it keeps the
// speed the craft had (in SLOW.space, what is lost of it each second); in air the fire is soon left behind.
export const DEATH = { flash: 0.09, fire: 0.6, smoke: 2.6, most: 40, broken: 9, far: 1500, pieces: 3.4 };
const SLOW = { space: 0.12, air: 2.2, ground: 9 };
const TAU = Math.PI * 2,
  { exp, sin, cos, min, max, sqrt } = Math,
  step = (a, b, v) => {
    const k = min(1, max(0, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
  },
  mix = (a, b, k) => a + (b - a) * k,
  // (the same number each frame for piece `i`, use `k`, of the death `s`)
  grain = (i, k, s) => {
    const v = sin(i * 127.1 + k * 311.7 + (s % 9973) * 0.7919) * 43758.5453;
    return v - Math.floor(v);
  };

// What burns, by whose craft it is: `hot` the fire as it breaks out, `cool` as it dies, `smoke` its smoke, and how many
// sparks and how much smoke there is of it.
const LOOKS = {
  // fuel and metal
  fuel: { flash: [1.5, 1.35, 1.1], hot: [1, 0.62, 0.24], cool: [0.62, 0.13, 0.025], smoke: [0.17, 0.155, 0.145], sparks: 16, thick: 1 },
  // (a TIE: next to no fuel or air on board, so it is over sooner)
  tie: { flash: [1.6, 1.5, 1.35], hot: [1, 0.7, 0.36], cool: [0.6, 0.15, 0.03], smoke: [0.12, 0.12, 0.125], sparks: 22, thick: 0.7 },
  // (droid craft: their power cells arc)
  droid: { flash: [1.25, 1.4, 1.6], hot: [1, 0.62, 0.3], cool: [0.55, 0.13, 0.04], smoke: [0.13, 0.13, 0.14], sparks: 26, arcs: [0.45, 0.7, 1.3], thick: 0.8 },
  // (living coral: embers and thick dark smoke, no metal's sparks)
  coral: { flash: [1.3, 0.85, 0.5], hot: [0.95, 0.36, 0.12], cool: [0.42, 0.05, 0.03], smoke: [0.15, 0.115, 0.1], sparks: 7, thick: 1.25 },
  // (Covenant: plasma)
  plasma: { flash: [1.3, 1.3, 1.8], hot: [0.5, 0.55, 1.15], cool: [0.34, 0.08, 0.5], smoke: [0.14, 0.12, 0.18], sparks: 18, arcs: [0.5, 0.75, 1.5], thick: 0.7 }
};
const KINDS = [
  [/VONG|CORALSKIPPER|SEKOTAN|YORIK|YUUZHAN/i, 'coral'],
  [/^COV|COVENANT|BANSHEE|SERAPH|PHANTOM_COV|SPIRIT_COV|TARASQUE|GIGAS/i, 'plasma'],
  [/VULTURE|TRI_?-?(FIGHTER|DROID)|DROID|HYENA|SCARAB|NANTEX/i, 'droid'],
  [/(^|_)TIE|TIE_|INTERCEPTOR4/i, 'tie']
];
export const deathKind = name => KINDS.find(([re]) => re.test(name || ''))?.[1] || 'fuel';

// The hull of each kind of craft in pieces, broken once and kept: its wings off its body, and the body in two.
const broken = new Map();
const BROKEN_KEPT = 48;
function piecesOf(key, make) {
  let P = broken.get(key);
  if (P) {
    broken.delete(key);
    broken.set(key, P);
    return P;
  }
  const at = new THREE.Group(),
    holder = make();
  P = [];
  if (holder) {
    at.add(holder);
    // (a model is drawn with x across it and y along it; its wings begin about a third of the way out)
    const first = breakModel(holder, 3, at, Math.random, { axis: 0, at: [0.35, 0.65] }) || [];
    let body = null;
    for (const p of first) if (!body || Math.abs(p.group.position.x) < Math.abs(body.group.position.x)) body = p;
    for (const p of first) for (const q of (p === body && breakModel(p.group, 2, at, Math.random, { axis: 1, at: [0.45] })) || [p]) P.push(q);
    // (scraps are not seen: a glow of its engine, a sliver)
    const most = P.reduce((m, p) => max(m, p.r), 0);
    P = P.filter(p => p.r > 0.14 * most).slice(0, 5);
    for (const p of P) p.group.removeFromParent();
  }
  broken.set(key, P);
  if (broken.size > BROKEN_KEPT) {
    const [old, gone] = broken.entries().next().value;
    broken.delete(old);
    for (const p of gone) p.group.traverse(o => o.isMesh && o.geometry.dispose());
  }
  return P;
}
// (copies share the pieces' shapes and paint)
function copyOf(group) {
  const to = group.clone(true),
    A = [],
    B = [];
  group.traverse(o => A.push(o));
  to.traverse(o => B.push(o));
  A.forEach((o, i) => (B[i].onBeforeRender = o.onBeforeRender));
  return to;
}

const _q = new THREE.Quaternion(),
  _turn = new THREE.Quaternion(),
  _at = new THREE.Vector3(),
  _axis = new THREE.Vector3();

export class CraftDeaths {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.wrecks = 0; // (how many of them have pieces of their craft about)
  }

  // A craft of `kind` and `size` goes at (x, y, z), moving at `v` ([x, y, z] a second). `pieces`: what makes its model, as
  // { key, holder() }, placed in the world as it was. `load`: how many torpedoes it still has. `hit`: only what sets it
  // spinning or falling. `ground`: { surfaceAt, kind } where it met the land.
  start(x, y, z, v, size, { kind = 'fuel', pieces = null, load = 0, hit = false, ground = null, eye = null } = {}) {
    if (this.list.length >= DEATH.most) this.end(this.list.shift());
    const d = { x, y, z, v, size: hit ? size * 0.55 : size, look: LOOKS[kind] || LOOKS.fuel, age: 0, seed: (Math.random() * 1e6) | 0, hit, load: min(load, 6), ground, parts: null, dark: SF_PREFS.flash };
    d.life = hit ? 1.5 : DEATH.smoke * (0.85 + 0.3 * Math.random());
    if (pieces && !hit && this.wrecks < DEATH.broken && (!eye || Math.hypot(x - eye.x, y - eye.y, z - eye.z) < DEATH.far)) this.breakUp(d, pieces);
    this.list.push(d);
    return d;
  }

  breakUp(d, { key, holder }) {
    const P = piecesOf(key, () => {
      const h = holder();
      if (h) h.position.set(0, 0, 0), h.quaternion.identity(), (d.scaled = h.scale.x);
      return h;
    });
    if (!P.length) return;
    const from = holder.at; // ({ position, quaternion }: where the craft was)
    d.parts = P.map((p, i) => {
      const group = copyOf(p.group);
      group.quaternion.premultiply(from.quaternion);
      group.position.applyQuaternion(from.quaternion);
      const out = group.position.clone(),
        l = out.length() || 1;
      group.position.add(from.position);
      this.scene.add(group);
      // (away from its middle, and never two alike)
      out.multiplyScalar(1 / l).add(_at.set(grain(i, 41, d.seed) - 0.5, grain(i, 42, d.seed) - 0.5, grain(i, 43, d.seed) - 0.5));
      const push = d.size * (0.7 + 1.5 * grain(i, 44, d.seed)) * (d.ground ? 0.8 : 1),
        keep = 0.94 + 0.12 * grain(i, 45, d.seed);
      return {
        group,
        r: p.r,
        v: [d.v[0] * keep + out.x * push, d.v[1] * keep + out.y * push, d.v[2] * keep + out.z * push + (d.ground ? push * 0.7 : 0)],
        axis: new THREE.Vector3(grain(i, 46, d.seed) - 0.5, grain(i, 47, d.seed) - 0.5, grain(i, 48, d.seed) - 0.5).normalize(),
        rate: (2 + 6 * grain(i, 49, d.seed)) * (grain(i, 50, d.seed) < 0.5 ? -1 : 1),
        // (each burns out in a last small burst of its own, so none is there one moment and gone the next)
        life: DEATH.pieces * (0.45 + 0.55 * grain(i, 51, d.seed)),
        trail: [],
        next: 0,
        i
      };
    });
    this.wrecks++;
  }

  end(d) {
    if (!d.parts) return;
    for (const p of d.parts) p.group.removeFromParent();
    d.parts = null;
    this.wrecks--;
  }
  clear() {
    for (const d of this.list) this.end(d);
    this.list.length = 0;
  }

  // Moves and draws them all into `fx` (sffx.js): its fire and smoke, and `air` over a planet.
  draw(fx, dt, eye, px) {
    let n = 0;
    for (const d of this.list) {
      d.age += dt;
      if (d.age >= d.life && !d.parts) continue;
      this.list[n++] = d;
      const far = Math.hypot(d.x - eye.x, d.y - eye.y, d.z - eye.z),
        wide = d.size / max(1, far * px);
      if (d.age < d.life && wide > 0.8) this.burst(fx, d, wide, eye);
      if (d.parts) this.fly(fx, d, dt, eye);
    }
    this.list.length = n;
  }

  burst(fx, d, wide, eye) {
    const { x, y, z, v, size, look, seed, age, load, hit } = d,
      { fire, smoke } = fx,
      { air } = fx,
      near = wide > 9,
      many = hit ? 5 : near ? 13 : wide > 3 ? 7 : 4,
      // how far what burns has come along the craft's way, as the thin air (or none: it only spreads) takes its speed
      slow = d.ground ? SLOW.ground : air ? SLOW.air : SLOW.space,
      went = (1 - exp(-slow * age)) / slow,
      wx = air ? air.wind.x * air.wind.speed * age * 0.8 : 0,
      wy = air ? air.wind.y * air.wind.speed * age * 0.8 : 0,
      up = air ? size * 0.16 * age : 0,
      cx = x + v[0] * went + wx,
      cy = y + v[1] * went + wy,
      cz = z + v[2] * went + up,
      // (what is right before the eye thins out: a pilot flies through one and sees out of it at once)
      seen = (px1, py1, pz1, s) => min(1, max(0, Math.hypot(px1 - eye.x, py1 - eye.y, pz1 - eye.z) / (s * 1.6) - 0.55));
    if (age < DEATH.flash) {
      const k = (1 - age / DEATH.flash) * d.dark * seen(x, y, z, size),
        [r, g, b] = look.flash;
      fire.add(cx, cy, cz, size * (hit ? 0.7 : 0.95), r, g, b, k, CELL.ball + (seed & 3), seed);
      fire.add(cx, cy, cz, size * 0.42, r * 1.5, g * 1.5, b * 1.5, k, CELL.ball + ((seed + 1) & 3), seed + 2);
    }
    // its torpedoes go a moment later, one after another
    for (let i = 0; i < load && !hit; i++) {
      const q = age - 0.07 - 0.06 * i;
      if (q < 0 || q > 0.16) continue;
      const k = (1 - q / 0.16) * d.dark,
        a = grain(i, 61, seed) * TAU,
        s = size * (0.75 + 0.35 * grain(i, 62, seed)),
        tx = cx + cos(a) * size * 0.5,
        ty = cy + sin(a) * size * 0.5,
        tz = cz + (grain(i, 63, seed) - 0.5) * size * 0.6;
      fire.add(tx, ty, tz, s, 1.3, 1.2, 1.15, k * seen(tx, ty, tz, s), CELL.ball + (i & 3), i * 2);
    }
    const grown = 1 + 0.12 * load,
      swell = 1 - exp(-age * 7);
    for (let i = 0; i < many; i++) {
      const a = grain(i, 1, seed) * TAU,
        u = grain(i, 2, seed) * 2 - 1,
        w = sqrt(1 - u * u),
        // (drawn out along the way it had: those that keep more of its speed run ahead)
        lead = went * (grain(i, 3, seed) - 0.5) * (air ? 0.7 : 0.16),
        far = size * grown * (0.12 + 0.72 * grain(i, 4, seed)) * (swell + 0.1 * age),
        px1 = cx + v[0] * lead + cos(a) * w * far,
        py1 = cy + v[1] * lead + sin(a) * w * far,
        low = cz + v[2] * lead + u * far,
        pz1 = d.ground ? max(low, z + Math.abs(u) * far * 0.9) : low,
        own = 0.65 + 0.75 * grain(i, 5, seed),
        q = age / (DEATH.fire * own * (hit ? 0.7 : 1)),
        t = min(1, age / (d.life * (0.55 + 0.45 * grain(i, 6, seed)))),
        s = size * grown * (0.2 + 0.26 * grain(i, 7, seed)) * (0.4 + 0.6 * swell + 0.75 * t),
        spin = grain(i, 8, seed) * TAU + (grain(i, 9, seed) - 0.5) * 1.6 * age,
        clear = seen(px1, py1, pz1, s);
      if (clear <= 0) continue;
      // smoke: in it from the start, seen as the fire in it dies; lit by it while it lasts
      const lit = exp(-age * 4.5),
        [sr, sg, sb] = look.smoke,
        thick = look.thick * 0.95 * step(0.08, 0.42, q) * (1 - step(0.3, 1, t)) * clear;
      if (thick > 0.01) smoke.add(px1, py1, pz1, s * 1.2, sr + 0.5 * lit * look.hot[0], sg + 0.34 * lit * look.hot[1], sb + 0.2 * lit * look.hot[2], thick, CELL.smoke + ((i + seed) & 3), spin, 1, 0.9);
      const burn = q < 1 ? (1 - step(0.3, 0.9, q)) * min(1, age * 30) * clear : 0;
      if (burn > 0.01) {
        const k = min(1, q * 1.25);
        fire.add(px1, py1, pz1, s * (1 - 0.25 * q), mix(look.hot[0], look.cool[0], k), mix(look.hot[1], look.cool[1], k), mix(look.hot[2], look.cool[2], k), burn, CELL.ball + ((i + seed) & 3), spin, 1, 0.82);
      }
    }
    if (!near) return;
    const sparks = hit ? look.sparks >> 1 : look.sparks;
    for (let i = 0; i < sparks; i++) {
      const life = 0.35 + 0.9 * grain(i, 11, seed),
        q = age / life;
      if (q >= 1) continue;
      const a = grain(i, 12, seed) * TAU,
        u = grain(i, 13, seed) * 2 - 1,
        w = sqrt(1 - u * u),
        fast = size * (1.4 + 4.2 * grain(i, 14, seed) ** 2),
        vx = v[0] * 0.95 + cos(a) * w * fast,
        vy = v[1] * 0.95 + sin(a) * w * fast,
        vz = v[2] * 0.95 * (d.ground ? 0 : 1) + (d.ground ? Math.abs(u) : u) * fast - (air ? air.pull * age * 0.5 : 0),
        go = (1 - exp(-1.3 * age)) / 1.3,
        l = Math.hypot(vx, vy, vz) || 1,
        px1 = x + vx * go,
        py1 = y + vy * go,
        pz1 = z + vz * go;
      if (air && pz1 < air.land.surfaceAt(px1, py1)) continue;
      const [r, g, b] = look.arcs && i % 3 === 0 ? look.arcs : [1, 0.66, 0.3];
      fire.add(px1, py1, pz1, size * 0.016 * (0.7 + 0.8 * grain(i, 15, seed)), r, g, b, 1.5 * (1 - q) * seen(px1, py1, pz1, size * 0.1), CELL.spark, 0, 3 + 8 * (1 - q), 0, 1, vx / l, vy / l, vz / l);
    }
  }

  // The pieces of its hull: each on its own way, turning over, with fire at its broken side that dies to a thread of smoke.
  fly(fx, d, dt, eye) {
    const { fire, smoke, air } = fx,
      { look, seed } = d;
    let left = 0;
    for (const p of d.parts) {
      const g = p.group;
      if (p.gone !== undefined) {
        // (its last burst)
        p.gone += dt;
        if (p.gone > 0.5) continue;
        left++;
        const { x, y, z } = g.position,
          s = p.r * (0.8 + 1.4 * p.gone),
          clear = min(1, max(0, Math.hypot(x - eye.x, y - eye.y, z - eye.z) / (s * 2) - 0.6)),
          k = p.gone / 0.5;
        if (!p.wet) fire.add(x, y, z, s, mix(look.hot[0], look.cool[0], k), mix(look.hot[1], look.cool[1], k), mix(look.hot[2], look.cool[2], k), 1.1 * (1 - k) ** 1.5 * clear, CELL.ball + (p.i & 3), p.i * 2 + k, 1, 0.8);
        continue;
      }
      left++;
      if (air) p.v[2] -= air.pull * dt;
      const { position: h } = g;
      h.x += p.v[0] * dt;
      h.y += p.v[1] * dt;
      h.z += p.v[2] * dt;
      _turn.setFromAxisAngle(p.axis, p.rate * dt);
      g.quaternion.premultiply(_turn);
      const down = air && h.z <= air.land.surfaceAt(h.x, h.y) + p.r * 0.3;
      if (d.age > p.life || down) {
        p.gone = 0;
        g.removeFromParent();
        if (down) this.landed?.(h.x, h.y, h.z, p.r);
        continue;
      }
      p.next -= dt;
      if (p.next <= 0) {
        p.next = 0.035;
        p.trail.push([h.x, h.y, h.z, d.age]);
        if (p.trail.length > 26) p.trail.shift();
      }
      const hot = exp(-d.age * 1.5),
        clear = min(1, max(0, Math.hypot(h.x - eye.x, h.y - eye.y, h.z - eye.z) / (p.r * 3) - 0.6));
      if (hot > 0.05) fire.add(h.x, h.y, h.z, p.r * (0.55 + 0.25 * grain(Math.floor(d.age * 20), p.i, seed)), look.hot[0], look.hot[1] * (0.4 + 0.6 * hot), look.hot[2] * hot, 0.75 * hot * clear, CELL.ball + ((p.i + Math.floor(d.age * 9)) & 3), p.i + d.age * 3, 1, 0.5);
      p.trail.forEach(([x, y, z, t], j) => {
        const age = d.age - t,
          k = age / 0.95;
        if (k >= 1) return;
        const s = p.r * (0.16 + 0.3 * grain(j + p.i * 7, 71, seed) + 0.35 * k),
          near = min(1, max(0, Math.hypot(x - eye.x, y - eye.y, z - eye.z) / (s * 3) - 0.6)),
          a = (1 - k) * near;
        if (k < 0.3) fire.add(x, y, z, s, look.hot[0], look.hot[1] * 0.75, look.hot[2] * 0.6, 0.8 * (1 - k / 0.3) * hot * near, CELL.ball + (j & 3), j, 1, 0.4);
        smoke.add(x, y, z, s * 1.15, look.smoke[0] * 1.15, look.smoke[1] * 1.15, look.smoke[2] * 1.15, 0.5 * a * look.thick, CELL.smoke + (j & 3), j * 1.7 + k, 1, 0.9);
      });
    }
    if (!left) this.end(d);
  }
}
