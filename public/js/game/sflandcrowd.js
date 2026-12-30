// A city's buildings and what stands in its streets, drawn by kind: one draw for all the pieces of a kind that can be seen
// (or mirrored in its canals), gathered anew as the view moves on. By tiles (sflandview.js propsOf), its hundred kinds and
// more made over a thousand draws a picture, and as many again for the mirror. Trees, plants and glass stay in their tiles.
import * as THREE from 'three';

// How far the view moves (units) and turns (cosine) before they are gathered again, and how much wider than the view
// they are gathered for (degrees), so that none is missing meanwhile.
const STEP = 60,
  TURN = Math.cos((2.5 * Math.PI) / 180),
  WIDER = 14;
// Those closer than this are drawn first: they hide most of the rest.
const CLOSE = 900;
// They are looked at by blocks of the map this wide, not one by one: there are seventy thousand.
const BLOCK = 800;

const _m = new THREE.Matrix4(),
  _pv = new THREE.Matrix4(),
  _ball = new THREE.Sphere(),
  _look = new THREE.Vector3(),
  _frustum = new THREE.Frustum();

// Puts the pieces of each of `kinds` ({ m: their matrices, ball: the sphere round each, tint }) in order by the block they
// are in, as k.parts: block, first and how many, one after the other. Gives the blocks, each with the sphere round it.
export function blocksOf(kinds, wide = BLOCK) {
  const blocks = [],
    at = new Map();
  for (const k of kinds) {
    const { ball } = k,
      n = ball.length / 4,
      of = new Int32Array(n),
      order = Array.from({ length: n }, (_, i) => i);
    for (let i = 0; i < n; i++) {
      const x = Math.floor(ball[i * 4] / wide),
        y = Math.floor(ball[i * 4 + 1] / wide),
        key = x * 65536 + y;
      let b = at.get(key);
      if (b === undefined) {
        at.set(key, (b = blocks.length));
        blocks.push({ x: (x + 0.5) * wide, y: (y + 0.5) * wide, z: 0, r: 0, lo: Infinity, hi: -Infinity, out: 0, on: false, d: 0 });
      }
      const o = blocks[b],
        r = ball[i * 4 + 3];
      o.lo = Math.min(o.lo, ball[i * 4 + 2] - r);
      o.hi = Math.max(o.hi, ball[i * 4 + 2] + r);
      o.out = Math.max(o.out, Math.hypot(ball[i * 4] - o.x, ball[i * 4 + 1] - o.y) + r);
      of[i] = b;
    }
    order.sort((a, b) => of[a] - of[b]);
    const m = new Float32Array(n * 16),
      balls = new Float32Array(n * 4),
      tint = k.tint && new Float32Array(n * 4),
      parts = [];
    order.forEach((i, j) => {
      for (let q = 0; q < 16; q++) m[j * 16 + q] = k.m[i * 16 + q];
      for (let q = 0; q < 4; q++) balls[j * 4 + q] = ball[i * 4 + q];
      if (tint) for (let q = 0; q < 4; q++) tint[j * 4 + q] = k.tint[i * 4 + q];
      if (parts.length && parts.at(-3) === of[i]) parts[parts.length - 1]++;
      else parts.push(of[i], j, 1);
    });
    k.m = m;
    k.ball = balls;
    k.tint = tint;
    k.parts = Int32Array.from(parts);
  }
  for (const b of blocks) {
    b.z = (b.lo + b.hi) / 2;
    b.r = Math.hypot(b.out, (b.hi - b.lo) / 2);
  }
  return blocks;
}

export class CityCrowd {
  // `groups`: propsOf's, whose plain solid pieces are taken over from them (`wide`: by blocks of
  // that width; `light`: those that only add light too;
  // `seen`(block, eye): whether a block may be seen at all).
  constructor(land, groups, wide = BLOCK, light = false, seen = null) {
    this.seen = seen;
    this.level = land.water;
    this.root = new THREE.Group();
    this.wide = new THREE.PerspectiveCamera();
    this.at = new THREE.Vector3();
    this.way = new THREE.Vector3();
    this.fov = 0;
    const kinds = new Map();
    for (const group of groups) {
      const taken = new Set();
      for (const t of group.userData.tiles)
        t.meshes = t.meshes.filter(o => {
          const m = o.material,
            from = o.geometry;
          if (
            o.userData.tuft ||
            o.userData.leaves ||
            (m.transparent && !light) ||
            Object.values(from.attributes).some(a => a.isInstancedBufferAttribute && a !== from.attributes.instanceTint)
          )
            return true;
          // (a tile was drawn when any of it was near enough: as far as that, all of them)
          const more = t.wide * 0.7,
            near = t.near === undefined ? 0 : t.near + more,
            far = t.far + more,
            key = [group.id, near, far, m.id].join('|'),
            by = kinds.get(from.attributes.position) || kinds.set(from.attributes.position, new Map()).get(from.attributes.position);
          let k = by.get(key);
          if (!k) by.set(key, (k = { from, material: m, near, far, order: o.renderOrder, m: [], tint: [], ball: [] }));
          if (!from.boundingSphere) from.computeBoundingSphere();
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, _m);
            _ball.copy(from.boundingSphere).applyMatrix4(_m);
            k.m.push(..._m.elements);
            k.ball.push(_ball.center.x, _ball.center.y, _ball.center.z, _ball.radius);
          }
          k.tint.push(...from.attributes.instanceTint.array);
          taken.add(o);
          return false;
        });
      // (all at once: one by one, each time the whole list was looked through)
      group.children = group.children.filter(o => !taken.has(o));
      for (const o of taken) o.parent = null;
    }
    this.kinds = [...kinds.values()].flatMap(by => [...by.values()]);
    this.blocks = blocksOf(this.kinds, wide);
    for (const k of this.kinds) {
      const n = k.ball.length / 4,
        g = new THREE.BufferGeometry();
      for (const a in k.from.attributes) g.setAttribute(a, k.from.attributes[a]);
      g.setIndex(k.from.index);
      g.setAttribute('instanceTint', (k.tints = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)));
      k.mesh = new THREE.InstancedMesh(g, k.material, n);
      k.mesh.frustumCulled = k.mesh.matrixAutoUpdate = k.mesh.visible = false;
      k.mesh.renderOrder = k.order;
      this.root.add(k.mesh);
    }
  }

  frame(camera) {
    const { at, way, wide, level } = this;
    camera.updateMatrixWorld();
    _look.set(0, 0, -1).transformDirection(camera.matrixWorld);
    // (rolled about the way it looks, a wide picture sees other corners: its right side counts as well)
    const e = camera.matrixWorld.elements,
      right = (this.right ||= new THREE.Vector3());
    if (camera.fov < this.fov + 1 && camera.fov > this.fov - 8 && this.aspect === camera.aspect && at.distanceTo(_ball.center.setFromMatrixPosition(camera.matrixWorld)) < STEP && _look.dot(way) > TURN && right.x * e[0] + right.y * e[1] + right.z * e[2] > TURN) return;
    at.setFromMatrixPosition(camera.matrixWorld);
    way.copy(_look);
    right.set(e[0], e[1], e[2]);
    this.fov = camera.fov;
    this.aspect = camera.aspect;
    wide.fov = Math.min(150, camera.fov + WIDER);
    wide.aspect = camera.aspect;
    wide.near = camera.near;
    wide.far = camera.far;
    wide.updateProjectionMatrix();
    _frustum.setFromProjectionMatrix(_pv.multiplyMatrices(wide.projectionMatrix, camera.matrixWorldInverse));
    const { planes } = _frustum,
      // (all but its near and far ends: how far off each kind is drawn is its own)
      sides = planes.slice(0, 4),
      sees = (x, y, z, r) => {
        for (const { normal: n, constant: c } of sides) if (n.x * x + n.y * y + n.z * z + c < -r) return false;
        return true;
      };
    for (const b of this.blocks) {
      b.d = Math.hypot(b.x - at.x, b.y - at.y);
      b.on =
        (!this.seen || this.seen(b, at)) &&
        (sees(b.x, b.y, b.z, b.r + STEP) || (level !== null && sees(b.x, b.y, 2 * level - b.z, b.r + STEP)));
    }
    for (const k of this.kinds) {
      const { parts, m, tint, near, far } = k,
        to = k.mesh.instanceMatrix.array,
        tints = k.tints.array;
      let n = 0;
      for (const close of [true, false])
        for (let i = 0; i < parts.length; i += 3) {
          const b = this.blocks[parts[i]];
          if (!b.on || b.d < CLOSE !== close || b.d < near || b.d >= far) continue;
          const from = parts[i + 1],
            many = parts[i + 2];
          to.set(m.subarray(from * 16, (from + many) * 16), n * 16);
          tints.set(tint.subarray(from * 4, (from + many) * 4), n * 4);
          n += many;
        }
      if (!n && !k.mesh.visible) continue;
      k.mesh.count = n;
      k.mesh.visible = n > 0;
      k.mesh.instanceMatrix.needsUpdate = k.tints.needsUpdate = true;
    }
  }
}
