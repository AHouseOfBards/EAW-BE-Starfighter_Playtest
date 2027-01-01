// The pictures of a land map's trees, bushes and grass, for eyes that go past close by. The files are small, their edges
// have the colour that was left under what is cut away (a white or dark fringe), and their smaller copies lose the plant
// bit by bit (twigs that flicker). Each is made anew in a worker (sflandtexwork.js leafOf) and used by copies of the
// models' materials, so the land game keeps its own.
import { brookLook } from './sflandbrook.js';
import * as THREE from 'three';
import { loadDDS } from '../dds.js';
import { gfx } from '../gfx.js';
import { forWork, work } from './sflandtex.js';
import { crownLook, sprigPicture } from './sfcrown.js';
import { plantLook } from './sflandplant.js';

// The largest a plant's picture is made, and the largest a file may be to be made anew.
const LEAF = { most: 1024, widest: 2048 };

export class Leaves {
  // (`rough`: how deep the relief of what is solid of them is, from their pictures: our own maps'; `green`: what the leaves
  // of its crowns come nearer to: plantsprig.js nearer)
  constructor(rough = 0, green = null) {
    this.rough = rough;
    this.green = green;
    this.pictures = new Map();
    this.materials = new Map();
    this.looks = new Map();
    this.made = [];
    this.jobs = [];
  }

  // A picture for `map` (a loaded texture), as a material's uniform: `map` itself until the new one is there. `cut`: the
  // alpha it is cut out at, 0 for one that is not.
  picture(map, cut) {
    const key = map.uuid + '|' + cut;
    let u = this.pictures.get(key);
    if (!u) {
      this.pictures.set(key, (u = { value: map }));
      if (!(gfx.texMip | 0)) this.jobs.push(this.make(u, map, cut).catch(e => console.warn('plant picture:', e.message)));
    }
    return u;
  }

  async make(u, map, cut) {
    await map.userData?.ready;
    if (!map.name || map.userData?.missing) return;
    const job = forWork(await loadDDS(map.name, true)),
      top = job?.mips[0];
    if (!top || top.width % 4 || top.height % 4 || Math.max(top.width, top.height) > LEAF.widest) return;
    // (a large one that is not cut out is well as it is)
    if (!cut && Math.max(top.width, top.height) >= LEAF.most) return;
    const made = await work('leaf', { kind: job.kind, mips: [top], cut, most: LEAF.most });
    if (!made) return;
    const [{ width, height }] = made.mips,
      tex = new THREE.CompressedTexture(made.mips, width, height, THREE.RGBA_S3TC_DXT5_Format);
    tex.name = map.name;
    tex.wrapS = map.wrapS;
    tex.wrapT = map.wrapT;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    // (more is not seen on something this ragged, and cost as much as all the rest here)
    tex.anisotropy = 2;
    tex.colorSpace = THREE.NoColorSpace;
    tex.needsUpdate = true;
    this.made.push(tex);
    u.value = tex;
  }

  // The material a plant's model is drawn with: `material` with a picture of its own.
  of(material) {
    if (!material?.isShaderMaterial || !material.uniforms.map?.value?.isTexture) return material;
    let m = this.materials.get(material);
    if (!m) {
      const cut = material.transparent ? Math.max(0, material.uniforms.alphaRef?.value ?? 0) : 0;
      if (material.transparent && !cut) m = material;
      else {
        m = material.clone();
        // (lit as the model's own is, always)
        m.uniforms = { ...material.uniforms, map: this.picture(material.uniforms.map.value, cut) };
        m.userData = material.userData;
      }
      this.materials.set(material, m);
    }
    return m;
  }

  // What a part of a plant (sflandplant.js plantOf) is drawn with, its model's own material being `material`.
  look(material, cut, gain, tree) {
    const key = material.uuid + tree;
    if (!this.looks.has(key)) this.looks.set(key, plantLook(material, this.picture(material.uniforms.map.value, cut), cut, gain, tree, this.rough));
    return this.looks.get(key);
  }

  // What the running water of our own maps is drawn with (sflandbrook.js).
  brook(material, kind) {
    const key = material.uuid + kind;
    if (!this.looks.has(key)) this.looks.set(key, brookLook(material, kind));
    return this.looks.get(key);
  }

  // What the leaves of a crown (sfcrown.js) are drawn with, its model's own material being `material`.
  crown(material, half) {
    const map = material.uniforms.map.value,
      key = map.uuid + '|crown';
    if (!this.pictures.has(key)) {
      const u = { value: map };
      this.pictures.set(key, u);
      this.jobs.push(sprigPicture(map, u, this.made, gfx.texMip | 0 ? 512 : 1024, this.green).catch(e => console.warn('crown picture:', e.message)));
    }
    const look = `${key}|${half.toFixed(1)}`;
    if (!this.looks.has(look)) this.looks.set(look, crownLook(this.pictures.get(key), half));
    return this.looks.get(look);
  }

  // Once every picture is made.
  async ready() {
    await Promise.all(this.jobs);
  }

  free() {
    for (const t of this.made) t.dispose();
    for (const m of this.looks.values()) m.dispose();
    for (const [from, m] of this.materials) if (m !== from) m.dispose();
  }
}
