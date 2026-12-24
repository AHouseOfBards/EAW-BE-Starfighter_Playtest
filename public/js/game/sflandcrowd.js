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
const CLOSE = 700;

const _m = new THREE.Matrix4(),
  _pv = new THREE.Matrix4(),
  _ball = new THREE.Sphere(),
  _look = new THREE.Vector3(),
  _frustum = new THREE.Frustum();

export class CityCrowd {
  // `groups`: propsOf's, whose plain solid pieces are taken over from them.
  constructor(land, groups) {
    this.level = land.water;
    this.root = new THREE.Group();
    this.wide = new THREE.PerspectiveCamera();
    this.at = new THREE.Vector3();
    this.way = new THREE.Vector3();
    this.fov = 0;
    const kinds = new Map();
    for (const group of groups)
      for (const t of group.userData.tiles)
        t.meshes = t.meshes.filter(o => {
          const m = o.material,
            from = o.geometry;
          if (o.userData.tuft || o.userData.leaves || m.transparent || Object.values(from.attributes).some(a => a.isInstancedBufferAttribute && a !== from.attributes.instanceTint)) return true;
          // (a tile was drawn a little further than its middle's reach)
          const far = t.tower || t.near !== undefined ? t.far : t.far + t.wide * 0.35,
            key = [group.id, t.near ?? '', far, m.id].join('|'),
            by = kinds.get(from.attributes.position) || kinds.set(from.attributes.position, new Map()).get(from.attributes.position);
          let k = by.get(key);
          if (!k) by.set(key, (k = { from, material: m, near: t.near ?? 0, far, m: [], tint: [], ball: [] }));
          if (!from.boundingSphere) from.computeBoundingSphere();
          for (let i = 0; i < o.count; i++) {
            o.getMatrixAt(i, _m);
            _ball.copy(from.boundingSphere).applyMatrix4(_m);
            k.m.push(..._m.elements);
            k.ball.push(_ball.center.x, _ball.center.y, _ball.center.z, _ball.radius);
          }
          k.tint.push(...from.attributes.instanceTint.array);
          group.remove(o);
          return false;
        });
    this.kinds = [...kinds.values()].flatMap(by => [...by.values()]);
    for (const k of this.kinds) {
      const n = k.ball.length / 4,
        g = new THREE.BufferGeometry();
      for (const a in k.from.attributes) g.setAttribute(a, k.from.attributes[a]);
      g.setIndex(k.from.index);
      g.setAttribute('instanceTint', (k.tints = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4)));
      k.m = Float32Array.from(k.m);
      k.tint = Float32Array.from(k.tint);
      k.ball = Float32Array.from(k.ball);
      k.mesh = new THREE.InstancedMesh(g, k.material, n);
      k.mesh.frustumCulled = k.mesh.matrixAutoUpdate = k.mesh.visible = false;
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
    for (const k of this.kinds) {
      const { ball, m, tint } = k,
        to = k.mesh.instanceMatrix.array,
        tints = k.tints.array;
      let n = 0;
      for (const close of [true, false])
        for (let i = 0; i < ball.length; i += 4) {
          const x = ball[i],
            y = ball[i + 1],
            z = ball[i + 2],
            r = ball[i + 3] + STEP,
            d = Math.hypot(x - at.x, y - at.y);
          if (d < CLOSE !== close || d < k.near || d >= k.far) continue;
          if (!sees(x, y, z, r) && (level === null || !sees(x, y, 2 * level - z, r))) continue;
          for (let q = 0, a = i * 4, b = n * 16; q < 16; q++) to[b + q] = m[a + q];
          for (let q = 0; q < 4; q++) tints[n * 4 + q] = tint[i + q];
          n++;
        }
      k.mesh.count = n;
      k.mesh.visible = n > 0;
      k.mesh.instanceMatrix.needsUpdate = k.tints.needsUpdate = true;
    }
  }
}
