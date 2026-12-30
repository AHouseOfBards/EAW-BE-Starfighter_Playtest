// The light a craft is in over a land map. The ground, the trees and the stones know the shade of a wood and of a street; a
// craft took the open sky's light wherever it flew, and lay there white as if pasted on. Each craft near the view is asked how
// much of the sky it has over it, which way down a street or under the crowns, and how much of the sun gets to it; the
// shaders of the models (model.js, gpu/programs.js: placeShade) light it by that, mirrored sky and highlight too. Within a
// craft the shadow map still says which of its sides lies in the sun.
import * as THREE from 'three';
import { lighting } from '../model.js';
import { ROOF } from './sflandroof.js';
import { UP, shut } from './sfsun.js';

const NEAR = 2600, // how far from the view craft are asked for (units)
  MAPPED = 900, // how far from it the shadow map is sure to reach
  ASKED = 3, // craft asked each frame, of all near but the pilot's own: one line of sight each
  PACE = 5, // how fast the light follows (a second): a craft goes from sun to shade in about half a second
  LEAST = 0.3; // the least of the sky's light any craft gets: it must still be seen
// What clouds leave of the sun's light and of the sky's: under rain a hull is grey, in snow and sand the air itself is bright.
const CLOUDED = { rain: [0.5, 0.8] },
  PALE = [0.75, 0.95];
// What tells the shaders that a tint is this.
export const MARK = -3;
const _at = new THREE.Vector3(),
  smooth = (a, b, v) => {
    const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

// How much of the sky is seen from the ground at (x, y) in a wood (sflandroof.js), 0 to 1; 1 where there is none.
export function underTrees(x, y) {
  const d = ROOF.roof.value.image,
    k = ROOF.deep.value.w;
  if (!(k > 0)) return 1;
  const at = v => Math.min(d.width - 1, Math.max(0, Math.floor((v * k + 0.5) * d.width)));
  return d.data[(at(y) * d.width + at(x)) * 4] / 255;
}

// What of the sun, of the sky and of the highlight gets to a place `h` over the ground at (x, y): `open`, the share of the lines
// up that meet nothing; `rayed`, whether one to the sun does; `storm`: the weather, if clouds hide the sun; `mapped`: the shadow map is there.
export function lightAt(x, y, h, open, rayed, storm, mapped, to = []) {
  const deep = ROOF.deep.value.y,
    sun = lighting.sunDir.value,
    low = Math.max(sun.z, 0.3),
    crowns = 1 + (Math.min(1, 0.34 + 0.8 * underTrees(x, y)) * (1 - smooth(30, 300, h)) + smooth(30, 300, h) - 1) * deep,
    sky = Math.max(LEAST, crowns * (0.2 + 0.8 * open)),
    through = 1 + (Math.max(0.02, underTrees(x + (sun.x / low) * 60, y + (sun.y / low) * 60)) ** ((1.4 * Math.max(0, 1 - h / 320)) / low) - 1) * deep;
  to[1] = sky;
  if (storm) {
    // (the light comes through the clouds from all over the sky, and mirrors no sun)
    const [sun, air] = CLOUDED[storm] || PALE;
    to[0] = sun * sky;
    to[1] = Math.max(LEAST, air * sky);
    to[2] = 0.18 * sky;
  } else {
    // (the shadow map holds the trunks and what stands about, but not all of the crowns: some sun still gets in where it lies)
    to[0] = mapped ? 0.22 + 0.78 * through : rayed * through;
    // (a highlight is of the sun and the bright sky round it: with little sky it is faint)
    to[2] = to[0] * (0.25 + 0.75 * sky);
  }
  return to;
}

// Each frame, over all craft that are drawn: `begin`, then `of` for each.
export class CraftShade {
  constructor() {
    this.known = new WeakMap(); // each craft: { open: the lines up, rayed, k: the next to ask, now: [sun, sky, highlight] }
    this.turn = 0;
  }
  begin(world, dt, eye) {
    this.world = world;
    this.dt = dt;
    this.eye = eye;
    this.storm = world.sfLand.weather ? world.sfLand.weather.kind || 'rain' : '';
    const [sun, air] = this.storm ? CLOUDED[this.storm] || PALE : [1, 1];
    this.afar = this.storm ? (this.dull ||= new THREE.Vector4()).set(sun, air, 0.18, MARK) : null;
    const near = (this.near ||= []);
    near.length = 0;
    for (const u of world.units) if (u.isFighter && !u.dead && u.id !== world.possessedEntityId && this.far2(u) < NEAR * NEAR) near.push(u);
    this.asked = new Set();
    for (let i = 0; i < Math.min(ASKED, near.length); i++) this.asked.add(near[this.turn++ % near.length]);
    if (this.turn > 1e6) this.turn = 0;
  }
  // Whether `u` has just been asked about for the first time (once).
  isNew(u) {
    const s = this.known.get(u),
      fresh = !!s && !s.old;
    if (fresh) s.old = true;
    return fresh;
  }
  far2(u) {
    return (u.x - this.eye.x) ** 2 + (u.y - this.eye.y) ** 2 + ((u.z || 0) - this.eye.z) ** 2;
  }
  ask(u, s, k) {
    _at.set(u.x, u.y, u.z || 0);
    if (k < UP.length) s.open[k] = shut(this.world, _at, UP[k]) ? 0 : 1;
    else s.rayed = shut(this.world, _at, lighting.sunDir.value) ? 0 : 1;
  }
  // The light `u` is in, as a tint for its hull ([sun, sky, highlight, MARK]), or null where the open sun is all there is.
  of(u) {
    const d2 = this.far2(u);
    if (d2 > NEAR * NEAR) return this.afar;
    let s = this.known.get(u);
    const first = !s;
    if (first) {
      this.known.set(u, (s = { open: UP.map(() => 1), rayed: 1, k: 0, now: [1, 1, 1], tint: new THREE.Vector4(1, 1, 1, MARK) }));
      for (let k = 0; k <= UP.length; k++) this.ask(u, s, k);
    } else if (u.id === this.world.possessedEntityId || this.asked.has(u)) {
      this.ask(u, s, s.k);
      s.k = (s.k + 1) % (UP.length + 1);
    }
    const open = s.open.reduce((a, b) => a + b, 0) / UP.length,
      h = Math.max(0, (u.z || 0) - this.world.sfLand.surfaceAt(u.x, u.y)),
      to = lightAt(u.x, u.y, h, open, s.rayed, this.storm, lighting.shadowOn.value > 0.5 && d2 < MAPPED * MAPPED, (this.to ||= [])),
      k = first ? 1 : 1 - Math.exp(-PACE * this.dt);
    for (let i = 0; i < 3; i++) s.now[i] += (to[i] - s.now[i]) * k;
    s.tint.set(s.now[0], s.now[1], s.now[2], MARK);
    return s.tint;
  }
}
