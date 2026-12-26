// How much what stands on a land map may shine under a Starfighter battle. The models' own highlight is meant for a camera
// high overhead: seen along the ground toward the sun it went on top of stone that was nearly white already, and a paved
// yard lay there as one white sheet with no joints. Here each material's highlight is held to what its picture, as light as
// this map's sun makes it, leaves room for: pale stone gets next to none, dark metal and glass keep theirs. A picture that
// the light alone would burn out is lit less, by as much as that. It goes by the files' own pictures, so by no names, and
// the models' materials, which the land game shares, are as they were once the battle is over.
import * as THREE from 'three';
import { lighting } from '../model.js';
import { dotsOf } from './sflandsky.js';

// The lightest part of a picture is lit to `lit` at most; the highlight goes on to `most`, or adds `least` where there is no
// room left.
const LIT = 1,
  MOST = 1.03,
  LEAST = 0.06;
const facts = new Map(),
  first = new WeakMap(), // (a uniform: its value in the model)
  owner = new WeakMap(); // (a uniform: the battle that has it)

// What nine tenths of picture `name` are below: { rgb, a, r (its red alone) }; null if it cannot be read.
function factsOf(name) {
  const key = name.toUpperCase();
  if (!facts.has(key))
    facts.set(
      key,
      dotsOf(name).then(
        p => {
          if (!p) return null;
          const n = p.px.length >> 2,
            step = Math.max(1, Math.floor(n / 16384)),
            at = k => {
              const many = new Uint32Array(256);
              for (let i = 0; i < n; i += step) many[p.px[i * 4 + k]]++;
              let v = 0;
              for (let left = Math.floor(Math.ceil(n / step) * 0.9) - many[0]; left >= 0; left -= many[v]) v++;
              return v / 255;
            };
          return { rgb: [0, 1, 2].map(at), a: at(3), r: at(0) };
        },
        () => null
      )
    );
  return facts.get(key);
}
const named = u => (u?.value?.isTexture && !u.value.userData?.missing && u.value.name) || null;

// The most light any side of a thing gets here, per colour.
function mostLight() {
  const L = lighting,
    sun = L.sunDir.value,
    way = [sun, new THREE.Vector3(0, 0, 1)];
  return ['r', 'g', 'b'].map(c =>
    Math.max(
      ...way.map(
        n => L.ambient.value[c] + L.fillColor.value[c] * Math.max(0, n.dot(L.fillDir.value)) + L.sunColor.value[c] * Math.max(0, n.dot(sun))
      )
    )
  );
}

export class LandShine {
  constructor() {
    this.mine = new Map();
  }
  // Holds the materials of all under `root`.
  async hold(root) {
    const all = new Set();
    root.traverse(o => {
      const m = o.material;
      if (
        o.isMesh &&
        m?.uniforms?.specular?.value?.isColor &&
        m.uniforms.diffuse?.value?.isColor &&
        !m.defines?.UNLIT &&
        !m.defines?.ADDITIVE
      )
        all.add(m);
    });
    await Promise.all([...all].map(m => this.one(m).catch(() => {})));
  }
  async one({ uniforms: U, defines: D = {} }) {
    await U.map?.value?.userData?.ready;
    const name = named(U.map);
    if (!name || this.mine.has(U.specular)) return;
    this.mine.set(U.specular, U.diffuse);
    const picture = (await factsOf(name)) || { rgb: [0.75, 0.75, 0.75], a: 0.6 },
      of = async u => (await u?.value?.userData?.ready, named(u) && (await factsOf(named(u)))),
      // (which of its pictures says where it shines: as model.js has it)
      gloss = D.GLOSSMAP ? ((await of(U.glossMap))?.r ?? 0.6) : D.GLOSS ? picture.a : D.BUMP ? ((await of(U.normalMap))?.a ?? 0.6) : 0.25;
    if (this.over) return;
    for (const u of [U.specular, U.diffuse]) {
      if (!first.has(u)) first.set(u, u.value.clone());
      owner.set(u, this);
    }
    const light = mostLight(),
      own = first.get(U.diffuse).toArray(),
      lit = Math.max(...picture.rgb.map((v, k) => v * own[k] * light[k])),
      // (no more than this: its sides in the shade go darker with it)
      less = Math.max(0.78, Math.min(1, LIT / Math.max(lit, 0.01))),
      S = lighting.sunSpecular.value,
      shine = first.get(U.specular).toArray(),
      peak = Math.max(...['r', 'g', 'b'].map((c, k) => shine[k] * S[c])) * gloss,
      room = Math.max(LEAST, MOST - lit * less);
    U.diffuse.value.copy(first.get(U.diffuse)).multiplyScalar(less);
    U.specular.value.copy(first.get(U.specular)).multiplyScalar(Math.min(1, room / Math.max(peak, 0.001)));
  }
  free() {
    this.over = true;
    for (const pair of this.mine)
      for (const u of pair)
        if (owner.get(u) === this) {
          u.value.copy(first.get(u));
          owner.delete(u);
        }
    this.mine.clear();
  }
}
