// The wood round a craft that has flown out past the battle's edge. The trees there are pictures, and further out whole stands
// of them are one (sffarwoods.js, sflandfarsow.js), which hold from far off only. So what is near the eye is drawn again as
// it goes along: each stand near it tree by tree, and the nearest trees as models. Every tree stands where its picture is and
// takes its place dot by dot, so nothing is seen to change. Only for what is seen, as all of the far woods.
import * as THREE from 'three';
import { treesOf } from './sflandfarsow.js';
import { SWAPS } from './sflandplant.js';

// How far the eye goes before both are gathered anew (units).
const STEP = 120;
// No more trees of one kind than this are drawn as models, and no more of stands as pictures of their own.
const MOST = 420,
  MOST_TREES = 6900;
const CELL = 800;

// Things by their place on the ground: `near(x, y, r, each)` goes over those no further from (x, y) than about `r`.
export function placed(list) {
  const cells = new Map(),
    keyOf = (i, j) => i * 4096 + j;
  for (const o of list) {
    const key = keyOf(Math.floor(o.x / CELL), Math.floor(o.y / CELL));
    if (!cells.has(key)) cells.set(key, []);
    cells.get(key).push(o);
  }
  return (x, y, r, each) => {
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++)
      for (let j = Math.floor((y - r) / CELL); j <= Math.floor((y + r) / CELL); j++) for (const o of cells.get(keyOf(i, j)) || []) if ((o.x - x) ** 2 + (o.y - y) ** 2 < r * r) each(o);
  };
}

// The trees of the stand `s` (sflandfarsow.js sowFar), as far trees that stand one by one: each on the ground under it.
// `shapes`: treesOf() of each shape of stand, `kinds` those of the trees.
export function standing(s, shapes, kinds, land) {
  const c = Math.cos(s.turn) * s.size,
    n = Math.sin(s.turn) * s.size;
  return shapes[s.layer - kinds.length].map(t => {
    const x = s.x + t.x * c - t.y * n,
      y = s.y + t.x * n + t.y * c;
    return { x, y, z: land.heightAt(x, y) - 2, turn: s.turn + t.turn, size: s.size * t.size, own: s.own, layer: kinds.indexOf(t.kind), stand: [s.x - x, s.y - y] };
  });
}

// `sown`: what sowFar gave; `kinds`: the kinds of tree, whose `tiles` have their models (sflandview.js propsOf); `picture(tree)`:
// the 16 numbers a far tree is drawn from; `card`, `material`: what with; `beside`, `far`: how near models and trees of stands are.
export class WoodAlong {
  constructor(land, kinds, sown, { picture, card, material, beside, far }) {
    this.root = new THREE.Group();
    this.root.name = 'SfWoodAlong';
    this.kinds = kinds;
    this.beside = beside;
    this.far = far;
    this.picture = picture;
    const stands = sown.filter(s => s.layer >= kinds.length),
      shapes = Array.from({ length: Math.max(0, ...stands.map(s => s.layer + 1 - kinds.length)) }, (_, one) => treesOf(kinds, one));
    this.stands = placed(stands);
    this.singles = placed(sown.filter(s => s.layer < kinds.length));
    this.treesOf = s => (s.trees ??= standing(s, shapes, kinds, land));
    this.trees = new THREE.InstancedMesh(card, material, MOST_TREES);
    this.models = kinds.map(kind => modelsOf(kind));
    for (const o of [this.trees, ...this.models.flatMap(m => m.meshes)]) {
      o.frustumCulled = o.matrixAutoUpdate = o.visible = false;
      o.count = 0;
      this.root.add(o);
    }
    this.trees.renderOrder = -0.92;
    this.at = null;
  }
  frame(eye) {
    if (this.at && Math.hypot(this.at.x - eye.x, this.at.y - eye.y) < STEP) return;
    this.at = { x: eye.x, y: eye.y };
    const near = [],
      put = [],
      models = this.beside * 1.2 * TALLER[1] + STEP + 20;
    this.stands(eye.x, eye.y, this.far + STEP + 20, s => near.push(...this.treesOf(s)));
    const off = t => (t.x - eye.x) ** 2 + (t.y - eye.y) ** 2,
      sorted = near.map(t => [off(t), t]).sort((a, b) => a[0] - b[0]);
    const { array } = this.trees.instanceMatrix;
    this.trees.count = Math.min(MOST_TREES, sorted.length);
    for (let i = 0; i < this.trees.count; i++) array.set(this.picture(sorted[i][1]), i * 16);
    this.trees.visible = this.trees.count > 0;
    this.trees.instanceMatrix.needsUpdate = true;
    for (const [d, t] of sorted) {
      if (d > models * models) break;
      put.push([d, t]);
    }
    this.singles(eye.x, eye.y, models, t => put.push([off(t), t]));
    put.sort((a, b) => a[0] - b[0]);
    for (const m of this.models) m.n = 0;
    // (none that is a picture until the eye has gone on so far: they took the places of nearer ones, whose pictures then came in with
    // nothing behind them)
    for (const [d, t] of put) {
      const until = untilOf(t, this.beside, this.kinds[t.layer].tall);
      if (Math.sqrt(d) < until + STEP + 20) this.models[t.layer].put(t, until);
    }
    for (const m of this.models)
      for (const o of m.meshes) {
        o.count = m.n;
        o.visible = m.n > 0;
        o.renderOrder = -0.95;
        if (m.n) o.instanceMatrix.needsUpdate = o.geometry.attributes.own.needsUpdate = o.geometry.attributes.seen.needsUpdate = true;
      }
  }
  dispose() {
    for (const o of this.root.children) o.dispose();
    for (const m of this.models) for (const o of m.meshes) o.geometry.dispose();
  }
}
// From how far off the tree `t` is its picture: each at its own distance, and one that is taller (its kind is `tall`) from further
// off, or it filled a third of the view as a blurred picture.
const TALLER = [380, 1.5];
export const untilOf = (t, beside, tall) => beside * Math.max(1, Math.min(TALLER[1], (tall * t.size) / TALLER[0])) * (1 + 0.2 * Math.abs((t.x * 0.7549 + t.y * 0.5698) % 1));

// The models of the trees of a kind that are near the eye: the parts one of its tiles has, with places of their own.
function modelsOf(kind) {
  const from = kind.tiles.find(t => t.meshes?.length)?.meshes || [],
    place = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 16), 16),
    own = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4),
    seen = new THREE.InstancedBufferAttribute(new Float32Array(MOST), 1),
    meshes = from.map(o => {
      const g = new THREE.BufferGeometry();
      for (const k in o.geometry.attributes) g.setAttribute(k, o.geometry.attributes[k]);
      g.setIndex(o.geometry.index);
      g.setAttribute('own', own);
      g.setAttribute('seen', seen);
      g.boundingBox = o.geometry.boundingBox;
      const im = new THREE.InstancedMesh(g, o.material, MOST);
      im.instanceMatrix = place;
      im.userData.plant = true;
      return im;
    });
  return {
    meshes,
    n: 0,
    put({ x, y, z, turn, size, own: color }, until) {
      if (this.n >= MOST) return;
      const c = Math.cos(turn) * size,
        s = Math.sin(turn) * size;
      place.array.set([c, s, 0, 0, -s, c, 0, 0, 0, 0, size, 0, x, y, z, 1], this.n * 16);
      own.array.set(color, this.n * 4);
      seen.array[this.n++] = until + 4 * SWAPS;
    }
  };
}
