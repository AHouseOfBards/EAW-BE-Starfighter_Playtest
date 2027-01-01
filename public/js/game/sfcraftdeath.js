// How a starfighter dies in the Starfighter modes: a short hard flash, fire that keeps the way the craft had and cools to
// dark smoke, sparks, and the craft's own hull in pieces that fly on, burning. One shot to bits goes at once, one that
// spins off or falls (render.js deathClone) burns until it does. Over a planet what is left falls, and a craft that meets
// the ground, water or snow throws that up (sflandkick.js), and burns there for a while where it can. Drawing only: the battle knows nothing of it.
import * as THREE from 'three';
import { breakModel } from './hullbreak.js';
import { sootMaterial } from './sfsystems.js';
import { CELL } from './sffxcells.js';
import { SF_PREFS } from './sfprefs.js';
import { starfighterProfileForType } from './sfdefs.js';

// How long the fire and the smoke of one last (s), and the most deaths and broken craft at once. In space all of it keeps the
// speed the craft had (in SLOW.space, what is lost of it each second); in air the fire is soon left behind.
export const DEATH = { flash: 0.15, fire: 0.6, smoke: 2.6, wreck: 6.5, most: 40, broken: 9, far: 1500, pieces: 3.4 };
const SLOW = { space: 0.12, air: 2.2, ground: 9 };
const STEAM = [0.62, 0.64, 0.66];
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
// Whether a craft of `type` goes with torpedoes on board.
export const deathBomber = type => type._sfArch === 'bomber' || /^(ywing|bwing|tiebomber)$/.test(starfighterProfileForType(type).id);
// (`model`: its model's file, for an ace whose craft is named after its pilot)
export const deathKind = (name, model = '') => KINDS.find(([re]) => re.test(name || '') || re.test(model))?.[1] || 'fuel';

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
    for (const p of P) {
      p.group.removeFromParent();
      scorch(p.group, p.r);
    }
  }
  broken.set(key, P);
  if (broken.size > BROKEN_KEPT) {
    const [old, gone] = broken.entries().next().value;
    broken.delete(old);
    for (const p of gone) p.group.traverse(o => o.isMesh && o.geometry.dispose());
  }
  return P;
}
// Lays soot over piece `group`, `r` across from its middle: in patches, thickest toward where the craft broke.
function scorch(group, r) {
  const at = [],
    dark = [],
    index = [],
    v = new THREE.Vector3(),
    middle = group.position.clone().negate();
  if (middle.lengthSq() > 1e-6) middle.normalize();
  for (const o of group.children) {
    const g = o.geometry,
      P = g?.attributes?.position,
      m = o.material;
    if (!P || o.userData.inside || !g.index || m.transparent || m.userData?.additive || m.defines?.SKINNED) continue;
    const first = new Map();
    for (const i of g.index.array) {
      let k = first.get(i);
      if (k === undefined) {
        first.set(i, (k = dark.length));
        v.fromBufferAttribute(P, i).applyMatrix4(o.matrix);
        at.push(v.x, v.y, v.z);
        const near = v.dot(middle) / r, // (1 at the break, -1 at the far end)
          patch = grain(Math.round((v.x / r) * 3), Math.round((v.y / r) * 3) + 7 * Math.round((v.z / r) * 3), 5);
        dark.push(min(0.93, max(0.12, 0.42 + 0.5 * near + 0.55 * (patch - 0.5))));
      }
      index.push(k);
    }
  }
  if (!index.length) return;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(at), 3));
  g.setAttribute('soot', new THREE.BufferAttribute(new Float32Array(dark), 1));
  g.setIndex(index);
  const soot = new THREE.Mesh(g, (sootPaint ||= sootMaterial({ value: 1 })));
  soot.userData.inside = true;
  soot.renderOrder = 1;
  group.add(soot);
}
let sootPaint = null;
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
  _seat = new THREE.Vector3(),
  _axis = new THREE.Vector3();

export class CraftDeaths {
  constructor(scene) {
    this.scene = scene;
    this.list = [];
    this.burning = []; // (craft that spin off, on fire until they go)
    this.wrecks = 0; // (how many of them have pieces of their craft about)
  }

  // A craft of `kind` and `size` goes at (x, y, z), moving at `v` ([x, y, z] a second). `pieces`: what makes its model, as
  // { key, holder() }, placed in the world as it was. `load`: how many torpedoes it still has. `hit`: only what sets it
  // spinning or falling. `ground`: { wet } where it met the land.
  start(x, y, z, v, size, { kind = 'fuel', pieces = null, load = 0, hit = false, ground = null, eye = null } = {}) {
    if (this.list.length >= DEATH.most) this.end(this.list.shift());
    if (ground) v = [v[0], v[1], 0]; // (it cannot go on down, and never leaps up)
    const d = { x, y, z, v, size: hit ? size * 0.55 : size, look: LOOKS[kind] || LOOKS.fuel, age: 0, seed: (Math.random() * 1e6) | 0, hit, load: min(load, 6), ground, parts: null, dark: SF_PREFS.flash };
    d.puffs = hit ? 1.5 : DEATH.smoke * (0.85 + 0.3 * Math.random()) * (ground ? 1.3 : 1);
    d.life = ground && !ground.wet ? DEATH.wreck : d.puffs;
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
      from.light?.(group);
      group.quaternion.premultiply(from.quaternion);
      group.position.applyQuaternion(from.quaternion);
      const out = group.position.clone(),
        l = out.length() || 1;
      group.position.add(from.position);
      this.scene.add(group);
      // (away from its middle, and never two alike)
      out.multiplyScalar(1 / l).add(_at.set(grain(i, 41, d.seed) - 0.5, grain(i, 42, d.seed) - 0.5, grain(i, 43, d.seed) - 0.5));
      const push = d.size * (0.7 + 1.5 * grain(i, 44, d.seed)) * (d.ground ? 0.7 : 1),
        keep = 0.94 + 0.12 * grain(i, 45, d.seed);
      return {
        group,
        r: p.r,
        v: [d.v[0] * keep + out.x * push, d.v[1] * keep + out.y * push, d.v[2] * keep + out.z * push + (d.ground ? push * 0.35 : 0)],
        axis: new THREE.Vector3(grain(i, 46, d.seed) - 0.5, grain(i, 47, d.seed) - 0.5, grain(i, 48, d.seed) - 0.5).normalize(),
        rate: (2 + 6 * grain(i, 49, d.seed)) * (grain(i, 50, d.seed) < 0.5 ? -1 : 1),
        // (each burns out in a last small burst of its own, so none is there one moment and gone the next)
        life: DEATH.pieces * (0.45 + 0.55 * grain(i, 51, d.seed)) + (d.ground ? 4 : 0),
        hops: 0,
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
    this.burning.length = 0;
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
    this.burning = this.burning.filter(b => this.burn(fx, b, dt, eye));
  }

  // A craft that spins off burns: `holder`, its model, leaves fire and smoke along its way for as long as it is in the scene.
  // `seat` is where on it the fire sits, in its own frame. (Over a planet more smoke, that hangs longer, is sfair.js's.)
  follow(holder, size, kind = 'fuel', seat = [0, 0, 0]) {
    if (this.burning.length >= 24) this.burning.shift();
    this.burning.push({ holder, seat, size, look: LOOKS[kind] || LOOKS.fuel, age: 0, next: 0, trail: [], was: null, seed: (Math.random() * 1e6) | 0 });
  }
  burn(fx, b, dt, eye) {
    const { fire } = fx,
      { look, size, seed, trail } = b,
      gone = !b.holder.parent,
      h = _seat.fromArray(b.seat).applyQuaternion(b.holder.quaternion).add(b.holder.position);
    b.age += dt;
    const clear = (x, y, z, s) => min(1, max(0, Math.hypot(x - eye.x, y - eye.y, z - eye.z) / (s * 3) - 0.6));
    if (!gone) {
      const to = [h.x, h.y, h.z],
        was = b.was || to,
        go = Math.hypot(to[0] - was[0], to[1] - was[1], to[2] - was[2]),
        gap = size * 0.12;
      for (b.next += go; b.next >= gap; b.next -= gap) {
        const k = min(1, (b.next - gap) / max(go, 1e-3));
        trail.push([mix(to[0], was[0], k), mix(to[1], was[1], k), mix(to[2], was[2], k), b.age - k * dt, trail.n = (trail.n || 0) + 1]);
        if (trail.length > 130) trail.shift();
      }
      b.was = to;
      // the fire on it, that flares and dies back, all of it at its seat and a little behind
      for (let i = 0; i < 4; i++) {
        const beat = Math.floor(b.age * 11 + i * 0.37),
          // (a model's nose is at -y)
          at = _at.set(0.12 * (grain(i, 91, seed) - 0.5), 0.13 * i - 0.1, 0.1 * grain(i, 93, seed)).multiplyScalar(size).applyQuaternion(b.holder.quaternion),
          s = size * (0.1 + 0.03 * i + 0.1 * grain(beat, 94 + i, seed));
        fire.add(h.x + at.x, h.y + at.y, h.z + at.z, s, look.hot[0], look.hot[1], look.hot[2], 0.9 * clear(h.x, h.y, h.z, s), CELL.ball + ((beat + i) & 3), beat * 1.3, 1, 0.6);
      }
    }
    const left = this.torn(fx, look, trail, b.age, 1.3, size, eye, seed);
    return !gone || left > 0;
  }
  // The fire and smoke behind what burns: puffs at `trail` ([x, y, z, when, its number]), gone `life` seconds after, as it is
  // `now`, of something `size` across; `burns` 1 to 0 as its fire dies. Thick here and thin there, no two alike, the fire torn
  // off soon and the smoke left behind: an even band is a rope, and even gaps are beads. Returns how many are left.
  torn({ fire, smoke }, look, trail, now, life, size, eye, seed, burns = 1) {
    let left = 0;
    for (const [x, y, z, t, key] of trail) {
      const k = (now - t) / life;
      if (k >= 1) continue;
      left++;
      const lump = Math.floor(key / 5),
        thick = mix(grain(lump, 98, seed), grain(lump + 1, 98, seed), (key % 5) / 5),
        own = grain(key, 95, seed),
        s = size * (0.07 + 0.2 * thick * own + (0.12 + 0.34 * own) * k),
        near = min(1, max(0, Math.hypot(x - eye.x, y - eye.y, z - eye.z) / (s * 3) - 0.6)),
        off = size * (0.12 + 0.55 * k),
        dx = (grain(key, 96, seed) - 0.5) * off,
        dy = (grain(key, 99, seed) - 0.5) * off,
        dz = (grain(key, 97, seed) - 0.5) * off,
        hot = (0.08 + 0.3 * thick * (0.35 + 0.65 * own)) * burns;
      if (k < hot) {
        const c = k / hot;
        fire.add(x + dx, y + dy, z + dz, s * 1.15, mix(look.hot[0], look.cool[0], c), mix(look.hot[1], look.cool[1], c), mix(look.hot[2], look.cool[2], c), 0.95 * (1 - c * c) * near, CELL.ball + (key & 3), key * 1.7, 1 + 0.5 * own, 0.55);
      }
      if (own < 0.3) continue;
      smoke.add(x + dx, y + dy, z + dz, s * 1.5, look.smoke[0] * 1.5, look.smoke[1] * 1.5, look.smoke[2] * 1.5, (0.25 + 0.55 * thick) * (1 - k) * min(1, k * 7) * near * look.thick, CELL.smoke + (key & 3), key * 1.7 + k * (own - 0.5) * 3, 1, 0.9);
    }
    return left;
  }

  burst(fx, d, wide, eye) {
    const { x, y, z, v, size, look, seed, age, load, hit } = d,
      { fire, smoke } = fx,
      { air } = fx,
      near = wide > 9,
      // (on water its fire is drowned at once, and what goes up from there is mostly steam)
      wet = !!d.ground?.wet,
      many = hit ? 6 : near ? 26 : wide > 3 ? 10 : 5,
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
    // (a kill far off is a spark of light among many: its flash is larger there and a little longer, so that it is seen)
    const afar = min(1, max(0, (45 - wide) / 35)),
      flash = DEATH.flash * (1 + 1.2 * afar),
      large = 1 + 0.8 * afar;
    if (age < flash) {
      const k = (1 - (age / flash) ** 2) * d.dark * seen(x, y, z, size),
        [r, g, b] = look.flash;
      // (three pictures, each turned its own way and a little off the middle: one alone shows where it is straight)
      for (let i = 0; i < 3; i++) {
        const a = (i + grain(i, 21, seed)) * 2.1,
          off = size * 0.16 * (hit ? 0.5 : 1);
        fire.add(cx + cos(a) * off, cy + sin(a) * off, cz + (grain(i, 22, seed) - 0.5) * off * 2, large * size * (hit ? 0.7 : 1.3) * (0.8 + 0.3 * grain(i, 23, seed)), r * 0.8, g * 0.72, b * 0.62, k * 0.42, CELL.ball + ((seed + i) & 3), seed + i * 2.3);
      }
      fire.add(cx, cy, cz, large * size * (hit ? 0.42 : 0.62), r * 1.5, g * 1.5, b * 1.5, k, CELL.ball + ((seed + 1) & 3), seed + 2);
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
    const grown = (1 + 0.12 * load) * (1 + 0.5 * afar),
      swell = 1 - exp(-age * 7);
    for (let i = 0; i < many; i++) {
      const a = grain(i, 1, seed) * TAU,
        u = grain(i, 2, seed) * 2 - 1,
        w = sqrt(1 - u * u),
        // (drawn out along the way it had: those that keep more of its speed run ahead)
        lead = went * (grain(i, 3, seed) - 0.5) * (air ? 0.7 : 0.16),
        // (the first of them are its hot heart, close together; the rest burst out of it, smaller the farther they get)
        heart = i < many * 0.4,
        out = heart ? 0.3 * grain(i, 4, seed) : 0.3 + 0.75 * grain(i, 4, seed),
        far = size * grown * out * (swell + 0.12 * age),
        px1 = cx + v[0] * lead + cos(a) * w * far,
        py1 = cy + v[1] * lead + sin(a) * w * far,
        low = cz + v[2] * lead + u * far,
        pz1 = d.ground ? max(low, z + Math.abs(u) * far * 0.9) + (wet ? size * (0.5 + 0.9 * grain(i, 10, seed)) * age : 0) : low,
        own = (heart ? 0.95 : 0.6) + 0.6 * grain(i, 5, seed),
        q = age / (DEATH.fire * own * (hit ? 0.7 : wet ? 0.5 : 1)),
        t = min(1, age / (d.puffs * (0.55 + 0.45 * grain(i, 6, seed)))),
        s = size * grown * (heart ? 0.42 + 0.2 * grain(i, 7, seed) : (0.36 + 0.16 * grain(i, 7, seed)) * (1.15 - 0.6 * out)) * (0.35 + 0.65 * swell + 0.75 * t),
        spin = grain(i, 8, seed) * TAU + (grain(i, 9, seed) - 0.5) * 1.6 * age,
        clear = seen(px1, py1, pz1, s);
      if (clear <= 0) continue;
      // smoke: in it from the start, seen as the fire in it dies; lit by it while it lasts
      const lit = exp(-age * 4.5),
        [sr, sg, sb] = wet ? look.smoke.map((c, k) => mix(c, STEAM[k], 0.35 + 0.6 * grain(i, 16, seed))) : look.smoke,
        thick = look.thick * (wet ? 0.55 : 0.95) * step(0.08, 0.42, q) * (1 - step(0.3, 1, t)) * clear;
      if (thick > 0.01) smoke.add(px1, py1, pz1, s * 1.2, sr + 0.5 * lit * look.hot[0], sg + 0.34 * lit * look.hot[1], sb + 0.2 * lit * look.hot[2], thick, CELL.smoke + ((i + seed) & 3), spin, 1, 0.9);
      const burn = q < 1 ? (1 - step(0.3, 0.9, q)) * min(1, age * 30) * clear : 0;
      if (burn > 0.01) {
        const k = min(1, q * 1.25),
          white = heart ? 0.55 * (1 - step(0, 0.4, q)) : 0.2 * (1 - step(0, 0.25, q)); // (all but white as it breaks out)
        fire.add(px1, py1, pz1, s * (1 - 0.25 * q), mix(look.hot[0], look.cool[0], k) + white, mix(look.hot[1], look.cool[1], k) + white, mix(look.hot[2], look.cool[2], k) + white, burn, CELL.ball + ((i + seed) & 3), spin, 1, 0.82);
      }
    }
    if (d.ground && !d.ground.wet && wide > 3) this.smoulder(fx, x + v[0] * went, y + v[1] * went, z, size * 0.85, age, d.life, seed, look, eye);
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

  // What burns on the ground at (x, y, z), `size` across, `age` seconds in and for `life`: low flames that die, and a
  // column of smoke that leans with the wind.
  smoulder(fx, x, y, z, size, age, life, seed, look, eye) {
    const { fire, smoke, air } = fx,
      clear = min(1, max(0, Math.hypot(x - eye.x, y - eye.y, z - eye.z) / (size * 3) - 0.5)),
      kept = 1 - step(0.45, 0.8, age / life);
    // (near the ground the wind is weaker, however hard it blows)
    const blow = air ? min(air.wind.speed, 26) * 0.45 : 0;
    if (kept > 0)
      for (let i = 0; i < 6; i++) {
        const y1 = (age * (1.1 + 0.7 * grain(i, 81, seed)) + grain(i, 82, seed)) % 1,
          a = grain(i, 83, seed) * TAU,
          far = size * 0.55 * grain(i, 84, seed),
          s = size * (0.34 + 0.22 * grain(i, 85, seed)) * (1 - 0.55 * y1) * (0.5 + 0.5 * kept);
        fire.add(x + cos(a) * far * (1 - 0.5 * y1), y + sin(a) * far * (1 - 0.5 * y1), z + s * 0.25 + size * 0.75 * y1, s, mix(look.hot[0], look.cool[0], y1), mix(look.hot[1], look.cool[1], y1), mix(look.hot[2], look.cool[2], y1), 0.95 * kept * sin(y1 * Math.PI) ** 0.6 * clear, CELL.ball + ((i + seed) & 3), a + y1, 1, 0.75);
      }
    for (let i = 0; i < 14; i++) {
      const loop = age * 0.38 + i / 14,
        y1 = loop % 1,
        born = age - y1 / 0.38; // (none is there before the crash, none is born once the fire is out)
      if (born < 0 || born > life - 2.7) continue;
      const key = i + 14 * Math.floor(loop),
        t = y1 / 0.38,
        s = size * (0.5 + 1.5 * y1) * (0.8 + 0.4 * grain(key, 86, seed));
      smoke.add(x + (air ? air.wind.x * blow * t : 0) + (grain(key, 87, seed) - 0.5) * size * 0.5, y + (air ? air.wind.y * blow * t : 0) + (grain(key, 88, seed) - 0.5) * size * 0.5, z + size * (0.5 + 4 * y1), s, look.smoke[0], look.smoke[1], look.smoke[2], 0.9 * sqrt(look.thick) * min(1, y1 * 6) * (1 - y1) ** 0.8 * clear, CELL.smoke + (key & 3), key * 1.7 + y1, 1, 0.9);
    }
  }

  // The pieces of its hull: each on its own way, turning over, with fire at its broken side that dies to a thread of smoke.
  fly(fx, d, dt, eye) {
    const { fire, air } = fx,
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
        if (!p.quiet) fire.add(x, y, z, s, mix(look.hot[0], look.cool[0], k), mix(look.hot[1], look.cool[1], k), mix(look.hot[2], look.cool[2], k), 1.1 * (1 - k) ** 1.5 * clear, CELL.ball + (p.i & 3), p.i * 2 + k, 1, 0.8);
        continue;
      }
      left++;
      if (p.rest !== undefined) {
        // (it lies there and burns, and at the end the ground closes over it)
        p.rest += dt;
        const over = p.rest - p.lies;
        if (over > 1) (p.gone = 1), g.removeFromParent();
        else if (over > 0) g.position.z -= p.r * 1.3 * dt;
        this.smoulder(fx, g.position.x, g.position.y, p.floor + p.r * 0.2, p.r * 0.8, p.rest, p.lies + 1, seed + p.i, look, eye);
        continue;
      }
      if (air) p.v[2] -= air.pull * dt;
      const { position: h } = g;
      h.x += p.v[0] * dt;
      h.y += p.v[1] * dt;
      h.z += p.v[2] * dt;
      _turn.setFromAxisAngle(p.axis, p.rate * dt);
      g.quaternion.premultiply(_turn);
      const floor = air ? air.land.surfaceAt(h.x, h.y) : -Infinity,
        down = h.z <= floor + p.r * 0.3;
      if (down) {
        // it skips along the ground and comes to lie, or goes under
        const wet = this.kick?.at(h.x, h.y).kind === 'water',
          fast = Math.hypot(...p.v);
        if (p.hops < 2) this.kick?.burst(h.x, h.y, p.r * (p.hops ? 0.6 : 1.1), 0.7);
        h.z = floor + p.r * 0.3;
        if (wet) {
          p.quiet = true;
          p.gone = 1;
          g.removeFromParent();
        } else if (++p.hops > 3 || fast < p.r * 2.5) {
          p.rest = 0;
          p.floor = floor;
          p.lies = 2.6 + 2.2 * grain(p.i, 52, seed);
        } else {
          p.v = [p.v[0] * 0.6, p.v[1] * 0.6, Math.abs(p.v[2]) * 0.34];
          p.rate *= 0.65;
        }
        continue;
      }
      if (d.age > p.life) {
        p.gone = 0;
        g.removeFromParent();
        continue;
      }
      // (its trail is laid by the way it goes, so that at any speed it is whole; the small pieces leave none)
      const go = Math.hypot(...p.v),
        trails = p.r > d.size * 0.24,
        gap = p.r * 0.26;
      if (trails)
        for (p.next += go * dt; p.next >= gap; p.next -= gap) {
          const back = (p.next - gap) / max(go, 1);
          p.trail.push([h.x - p.v[0] * back, h.y - p.v[1] * back, h.z - p.v[2] * back, d.age - back, (p.laid = (p.laid || 0) + 1)]);
          if (p.trail.length > 70) p.trail.shift();
        }
      const hot = exp(-d.age * 1.5),
        clear = min(1, max(0, Math.hypot(h.x - eye.x, h.y - eye.y, h.z - eye.z) / (p.r * 3) - 0.6));
      if (hot > 0.05) fire.add(h.x, h.y, h.z, p.r * (0.55 + 0.25 * grain(Math.floor(d.age * 20), p.i, seed)), look.hot[0], look.hot[1] * (0.4 + 0.6 * hot), look.hot[2] * hot, 0.75 * hot * clear, CELL.ball + ((p.i + Math.floor(d.age * 9)) & 3), p.i + d.age * 3, 1, 0.5);
      if (trails) this.torn(fx, look, p.trail, d.age, min(0.9, (68 * gap) / max(go, 1)), p.r * 1.5, eye, seed + p.i, hot);
    }
    if (!left) this.end(d);
  }
}
