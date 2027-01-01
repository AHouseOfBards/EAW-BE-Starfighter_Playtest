// The shadows of a battle over a land map. The map's own sun (lighting.sunDir) throws all of them, at its true angle:
// SunShadows draws what the sun sees of the ground, its trees and rocks, the base and every craft into the shadow map the
// land game's materials read, round where the pilot looks. With shadows turned off in the graphics settings a pilot still
// needs their craft's to tell how high they are: LandShadows lays a soft outline of each craft on the ground, along the
// same sun.
import { stays } from './sfstays.js';
import * as THREE from 'three';
import { depthMaterial, lighting } from '../model.js';
import { gfx, shadowSize } from '../gfx.js';
import { blocksOf } from './sflandcrowd.js';
import { cutOf } from './sflandplant.js';

const FADE = 420, // how high above the ground a craft's shadow is gone (units)
  FAR = 2600, // how far from the view shadows are drawn
  DARK = 0.62,
  CUT = 5, // each shadow is laid over the ground in CUT by CUT pieces
  SIDE = 128, // its picture's size, with room round it for its soft edge
  ROOM = 1.3;

// What takes light off the ground under it, by the picture `map` (white: all of it), less and less into the haze, as the
// ground itself goes. (its WebGPU twin is sfShade in gpu/programs-sf.js: change both together)
export const shadeMaterial = (map, more) =>
  new THREE.ShaderMaterial({
    name: 'sfShade',
    uniforms: { map: { value: map }, fogRange: lighting.fogRange },
    vertexShader: `
  varying vec2 vUv; varying vec3 vCol, vAt;
  void main() {
    vUv = uv; vCol = vec3(1.0);
    #ifdef USE_COLOR
      vCol = color;
    #endif
    vAt = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
  uniform sampler2D map; uniform vec2 fogRange;
  varying vec2 vUv; varying vec3 vCol, vAt;
  void main() {
    float h = fogRange.y > 0.0 ? clamp((fogRange.y - distance(cameraPosition, vAt)) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
    gl_FragColor = vec4(texture2D(map, vUv).rgb * vCol * h * h, 1.0); }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendSrc: THREE.ZeroFactor,
    blendDst: THREE.OneMinusSrcColorFactor,
    ...more
  });

// The outline of `u`'s model from above as a picture (white on black), and how much of its own space that shows.
function outlineOf(u) {
  const inv = new THREE.Matrix4().copy(u.obj.matrixWorld).invert(),
    m = new THREE.Matrix4(),
    tris = [];
  let reach = 1;
  u.obj.traverse(o => {
    if (!o.isMesh || !o.geometry?.attributes.position || Array.isArray(o.material) || o.material.transparent || o.visible === false) return;
    m.multiplyMatrices(inv, o.matrixWorld);
    const p = o.geometry.attributes.position,
      ix = o.geometry.index,
      n = ix ? ix.count : p.count,
      v = new THREE.Vector3(),
      at = [];
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m);
      at.push([v.x, v.y]);
    }
    for (let i = 0; i + 2 < n; i += 3) {
      const t = [0, 1, 2].map(k => at[ix ? ix.getX(i + k) : i + k]);
      tris.push(t);
      for (const q of t) reach = Math.max(reach, Math.abs(q[0]), Math.abs(q[1]));
    }
  });
  if (!tris.length) return null;
  reach *= ROOM;
  const cv = document.createElement('canvas');
  cv.width = cv.height = SIDE;
  const g = cv.getContext('2d'),
    X = v => (v / reach / 2 + 0.5) * SIDE;
  g.fillStyle = '#000';
  g.fillRect(0, 0, SIDE, SIDE);
  g.filter = 'blur(2px)';
  g.fillStyle = '#fff';
  g.beginPath();
  for (const [a, b, c] of tris) {
    // (all the same way round, or two over each other would leave a hole)
    const cw = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0 ? [a, b, c] : [a, c, b];
    g.moveTo(X(cw[0][0]), X(cw[0][1]));
    g.lineTo(X(cw[1][0]), X(cw[1][1]));
    g.lineTo(X(cw[2][0]), X(cw[2][1]));
  }
  g.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.flipY = false;
  return { tex, reach };
}

const _p = new THREE.Vector3();
export class LandShadows {
  constructor(land, sun) {
    this.land = land;
    this.dx = -sun.x / Math.max(0.1, sun.z);
    this.dy = -sun.y / Math.max(0.1, sun.z);
    this.kinds = new Map();
    this.root = new THREE.Group();
    this.root.name = 'SfLandShadows';
  }

  kindOf(u) {
    const key = u.type.name;
    let k = this.kinds.get(key);
    if (k !== undefined) return k;
    const art = outlineOf(u);
    if (!art) k = null;
    else {
      const most = 64,
        per = (CUT + 1) ** 2,
        g = new THREE.BufferGeometry(),
        idx = [];
      for (let s = 0; s < most; s++)
        for (let j = 0; j < CUT; j++)
          for (let i = 0; i < CUT; i++) {
            const a = s * per + j * (CUT + 1) + i;
            idx.push(a, a + 1, a + CUT + 2, a, a + CUT + 2, a + CUT + 1);
          }
      const attr = n => new THREE.BufferAttribute(new Float32Array(most * per * n), n).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute('position', attr(3));
      g.setAttribute('color', attr(3));
      const uv = attr(2);
      for (let s = 0, o = 0; s < most; s++) for (let j = 0; j <= CUT; j++) for (let i = 0; i <= CUT; i++) uv.array.set([i / CUT, j / CUT], 2 * o++);
      g.setAttribute('uv', uv);
      g.setIndex(idx);
      const mesh = new THREE.Mesh(
        g,
        // (what is under it keeps all but the picture's share of its light)
        shadeMaterial(art.tex, { vertexColors: true })
      );
      mesh.frustumCulled = false;
      mesh.matrixAutoUpdate = false;
      mesh.renderOrder = 1;
      this.root.add(mesh);
      k = { mesh, reach: art.reach, n: 0, most };
    }
    this.kinds.set(key, k);
    return k;
  }

  frame(world, eye) {
    for (const k of this.kinds.values()) if (k) k.n = 0;
    const L = this.land;
    for (const u of world.units) {
      if (!u.isFighter || u.dead || !u.obj || u.obj.visible === false || (u.hyper && !u.hyper.shown)) continue;
      // (where it is drawn, which is between two steps of the battle)
      const e = u.obj.matrixWorld.elements,
        x = e[12],
        y = e[13],
        z = e[14],
        up = z - L.surfaceAt(x, y);
      if (up > FADE || up < -20 || (x - eye.x) ** 2 + (y - eye.y) ** 2 > FAR * FAR) continue;
      const k = this.kindOf(u);
      if (!k || k.n >= k.most) continue;
      const near = 1 - Math.max(0, up) / FADE,
        far = Math.hypot(x - eye.x, y - eye.y) / FAR,
        dark = DARK * (L.shade ? 2 - 2 * L.shade : 1) * near ** 1.5 * (1 - far * far),
        pos = k.mesh.geometry.attributes.position.array,
        col = k.mesh.geometry.attributes.color.array,
        // (its edge spreads as it climbs)
        r = k.reach * (1 + 0.5 * (1 - near));
      let o = k.n++ * (CUT + 1) ** 2 * 3;
      for (let j = 0; j <= CUT; j++)
        for (let i = 0; i <= CUT; i++, o += 3) {
          _p.set((i / CUT - 0.5) * 2 * r, (j / CUT - 0.5) * 2 * r, 0).applyMatrix4(u.obj.matrixWorld);
          // down the sun's way to the ground (twice, as the ground there is not as high as the ground here)
          let sx = _p.x,
            sy = _p.y;
          for (let q = 0; q < 2; q++) {
            const h = Math.max(0, _p.z - L.surfaceAt(sx, sy));
            sx = _p.x + this.dx * h;
            sy = _p.y + this.dy * h;
          }
          pos[o] = sx;
          pos[o + 1] = sy;
          pos[o + 2] = L.surfaceAt(sx, sy) + 1.4;
          col[o] = col[o + 1] = col[o + 2] = dark;
        }
    }
    for (const k of this.kinds.values()) {
      if (!k) continue;
      k.mesh.visible = k.n > 0;
      if (!k.n) continue;
      k.mesh.geometry.setDrawRange(0, k.n * CUT * CUT * 6);
      k.mesh.geometry.attributes.position.needsUpdate = k.mesh.geometry.attributes.color.needsUpdate = true;
    }
  }
}

// How far to each side the shadow map reaches, by its size in dots, and how far ahead of the view its middle is (a share
// of that): a dot is about a unit at the best setting, an eighteenth of an X-wing.
const HALF = { 512: 700, 1024: 1100, 2048: 1600, 4096: 2200 },
  MIDDLE = 0.6;
// Things lower than this throw none worth drawing.
const LOW = 12;
// The ground and all that stands on it are drawn into a map of their own, that stays while the view moves less than AWAY of
// `half` from its middle; the next one is drawn beside it, a part in each of STEPS frames. A view this far off (LOST) has
// jumped, and gets its own at once.
const AWAY = 0.06,
  STEPS = 6,
  LOST = 0.45;

// Lays the shadow map `still` as it is into the one drawn now. (its WebGPU twin is sfShadeCopy in gpu/programs-sf.js, which
// reads it as the pass's shadow map: change both together)
const copyMaterial = still =>
  new THREE.ShaderMaterial({
    name: 'sfShadeCopy',
    uniforms: { still },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
  uniform highp sampler2D still;
  void main() { gl_FragDepth = texelFetch(still, ivec2(gl_FragCoord.xy), 0).r; gl_FragColor = vec4(1.0); }`,
    depthFunc: THREE.AlwaysDepth,
    colorWrite: false,
    side: THREE.DoubleSide
  });
// What the materials read while none is drawn (as model.js has it at first).
function noShadow() {
  const t = new THREE.DepthTexture(1, 1);
  t.compareFunction = THREE.LessEqualCompare;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
// A target whose depth is read as a picture.
function depthTarget(size, compared) {
  const t = new THREE.WebGLRenderTarget(size, size, { depthBuffer: true });
  t.depthTexture = new THREE.DepthTexture(size, size);
  t.depthOnly = true; // (renderer.js targetOf)
  t.depthTexture.type = THREE.UnsignedIntType;
  if (compared) t.depthTexture.compareFunction = THREE.LessEqualCompare;
  t.depthTexture.magFilter = t.depthTexture.minFilter = compared ? THREE.LinearFilter : THREE.NearestFilter;
  t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter;
  return t;
}
const drop = t => {
  t?.depthTexture.dispose();
  t?.dispose();
};
const _c = new THREE.Vector3(),
  _look = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _ball = new THREE.Sphere();

export class SunShadows {
  // `ground` is the ground's pieces, `tiles` the things standing on it (sflandview.js propsOf), `more` what else throws
  // one when it is shown: { obj, x, y, z, visualRadius }.
  constructor(land, ground, tiles, more = []) {
    this.more = more;
    this.land = land;
    this.scene = new THREE.Scene();
    this.lying = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = this.lying.matrixWorldAutoUpdate = false;
    // the shadow map of what stands still that is shown, and the next one: { cam, at (its middle), target, left (what is not
    // drawn into it yet) }
    this.shown = this.next = null;
    this.was = new THREE.Vector3(Infinity, 0, 0);
    this.copied = { value: null };
    this.copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), copyMaterial(this.copied));
    this.copy.frustumCulled = this.copy.matrixAutoUpdate = false;
    this.copy.renderOrder = -1;
    this.scene.add(this.copy);
    this.depth = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
    this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.still = [];
    this.crowds = new Map(); // a city's things, by shape: one draw for all of a kind that reach the map
    this.cuts = new Map();
    this.units = new Map(); // by geometry: the parts of craft and buildings
    this.parts = new WeakMap(); // each unit's meshes that throw a shadow
    for (const m of ground.children) {
      // (the hills well past the battle's edge throw none: they are where the shadow map ends, which would cut theirs off
      // in a dark blot with straight sides)
      const { center: c, radius } = m.geometry.boundingSphere;
      if (Math.max(Math.abs(c.x) - land.halfX, Math.abs(c.y) - land.halfY) - Math.min(radius, 900) * 0.7 > 700) continue;
      this.add(new THREE.Mesh(m.geometry, this.depth), m.geometry.boundingSphere);
    }
    this.stand(tiles);
  }

  add(mesh, ball) {
    mesh.matrixAutoUpdate = false;
    mesh.frustumCulled = false;
    mesh.visible = false;
    this.lying.add(mesh);
    const g = mesh.geometry;
    this.still.push({ mesh, ball, load: ((g.index ?? g.attributes.position)?.count || 0) * (mesh.count ?? 1) + 3000 });
  }

  // `tiles` of what stands on the ground throw one too, all but those lower than `low` (`many`: each kind as one draw).
  stand(tiles, low = LOW, many = false) {
    for (const t of tiles) {
      if (t.tall < low) continue;
      for (const o of t.shade || t.meshes) {
        const m = o.material;
        // (grass would lay thin dark streaks across the ground it stands in)
        if (o.userData.tuft) continue;
        const faint = m.transparent && !m.alphaTest && m.depthWrite === false;
        if (faint && !(t.tree && t.shade && m.uniforms?.alphaRef)) continue;
        // (leaves keep their holes: only a solid one has a plain twin)
        if (many) {
          this.gather(o, depthMaterial(m) || m);
          continue;
        }
        const im = new THREE.InstancedMesh(o.geometry, faint ? this.cutOut(m) : depthMaterial(m) || m, o.count);
        im.instanceMatrix = o.instanceMatrix;
        this.add(im, o.boundingSphere);
      }
    }
  }

  // Puts the pieces of `o` with those of its kind all over the map: a city has too many kinds in too many tiles to draw
  // them tile by tile twice a frame.
  gather(o, material) {
    const from = o.geometry,
      kinds = this.crowds;
    let c = kinds.get(from.attributes.position);
    if (!c) kinds.set(from.attributes.position, (c = { from, material, m: [], ball: [], tint: null, mesh: null }));
    if (!Array.isArray(c.m)) [c.m, c.ball] = [[...c.m], [...c.ball]];
    if (!from.boundingSphere) from.computeBoundingSphere();
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, _m);
      _ball.copy(from.boundingSphere).applyMatrix4(_m);
      c.m.push(..._m.elements);
      c.ball.push(_ball.center.x, _ball.center.y, _ball.center.z, _ball.radius);
    }
    this.blocks = null;
  }

  // Those of each kind that could throw a shadow into the map `at`, as what is to be drawn into it.
  crowd(at) {
    if (!this.crowds.size) return [];
    if (!this.blocks) {
      this.blocks = blocksOf([...this.crowds.values()], 400);
      for (const c of this.crowds.values()) {
        const n = c.ball.length / 4,
          g = new THREE.BufferGeometry();
        for (const k in c.from.attributes) if (!c.from.attributes[k].isInstancedBufferAttribute) g.setAttribute(k, c.from.attributes[k]);
        g.setIndex(c.from.index);
        g.setAttribute('instanceTint', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
        if (c.mesh) this.lying.remove(c.mesh);
        c.mesh = stays(new THREE.InstancedMesh(g, c.material, n));
        c.mesh.matrixAutoUpdate = c.mesh.frustumCulled = false;
        c.drawn = new Int32Array(c.parts.length / 3).fill(-1);
        c.many = 0;
        this.lying.add(c.mesh);
      }
    }
    for (const b of this.blocks) b.on = this.whole || this.reaches(at, b.x, b.y, b.z, b.r);
    const come = [];
    for (const c of this.crowds.values()) {
      const { mesh, m, parts, drawn } = c;
      let many = 0,
        same = true,
        n = 0;
      for (let i = 0; i < parts.length; i += 3) {
        if (!this.blocks[parts[i]].on) continue;
        if (drawn[many] !== i) same = false;
        drawn[many++] = i;
        n += parts[i + 2];
      }
      mesh.count = n;
      // (the very pieces it had: nothing to copy, nor to send again)
      if (!same || many !== c.many) {
        const to = mesh.instanceMatrix.array;
        for (let q = 0, at = 0; q < many; q++) {
          const i = drawn[q];
          to.set(m.subarray(parts[i + 1] * 16, (parts[i + 1] + parts[i + 2]) * 16), at * 16);
          at += parts[i + 2];
        }
        c.many = many;
        if (n) mesh.instanceMatrix.needsUpdate = true;
      }
      if (!n) continue;
      come.push({ mesh, load: ((mesh.geometry.index ?? mesh.geometry.attributes.position)?.count || 0) * n + 3000 });
    }
    return come;
  }

  // Leaves that some mods have drawn see-through, with no edge to them, as a shadow is thrown by them: cut out.
  cutOut(m) {
    let c = this.cuts.get(m);
    if (!c) {
      c = m.clone();
      c.uniforms = { ...m.uniforms, alphaRef: { value: cutOf(m) } };
      c.userData = m.userData;
      c.depthWrite = true;
      c.side = THREE.DoubleSide;
      this.cuts.set(m, c);
    }
    return c;
  }

  dispose() {
    for (const c of this.cuts.values()) c.dispose();
    // (they share their corners with what is drawn: those stay on the card while one of them is known to it)
    for (const c of this.crowds.values()) c.mesh?.geometry.dispose();
    this.copy.geometry.dispose();
    this.copy.material.dispose();
    this.forget();
    if (this.none) lighting.shadowMap.value = this.none;
    lighting.shadowOn.value = 0;
  }

  forget() {
    for (const t of [this.target, this.shown?.target, this.next?.target]) drop(t);
    this.target = this.shown = this.next = null;
  }

  partsOf(u) {
    let list = this.parts.get(u.obj);
    if (list) return list;
    list = [];
    u.obj.traverse(o => {
      if (!o.isMesh || !o.geometry || Array.isArray(o.material) || !o.material?.uniforms?.shadowMap || o.material.transparent || o.material.depthWrite === false) return;
      if (/SHADOW|COLLISION/i.test(o.name || '')) return;
      list.push(o);
    });
    this.parts.set(u.obj, list);
    return list;
  }

  put(o) {
    let b = this.units.get(o.geometry);
    if (!b) this.units.set(o.geometry, (b = { n: 0, im: null }));
    if (!b.im || b.n === b.im.instanceMatrix.count) {
      const im = new THREE.InstancedMesh(o.geometry, this.depth, b.im ? b.n * 2 : 8);
      im.frustumCulled = false;
      im.matrixAutoUpdate = false;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (b.im) {
        im.instanceMatrix.array.set(b.im.instanceMatrix.array);
        this.scene.remove(b.im);
        b.im.dispose();
      }
      this.scene.add(im);
      b.im = im;
    }
    o.matrixWorld.toArray(b.im.instanceMatrix.array, b.n++ * 16);
  }

  // Whether something `r` across at (x, y, z) could throw a shadow into the map `m`.
  reaches(m, x, y, z, r) {
    const e = m.cam.matrixWorld.elements,
      dx = x - m.at.x,
      dy = y - m.at.y,
      dz = z - m.at.z;
    return Math.abs(dx * e[0] + dy * e[1] + dz * e[2]) < m.half + r && Math.abs(dx * e[4] + dy * e[5] + dz * e[6]) < m.half + r;
  }

  // Begins the next shadow map of what stands still, round `at`.
  begin(at, half, size, dir) {
    const m = (this.next ||= { target: depthTarget(size), cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2), at: new THREE.Vector3(), dir: new THREE.Vector3() }),
      { cam } = m,
      // (deep enough along the light for the ground across it and all that flies over it)
      deep = half * 1.42 * Math.hypot(dir.x, dir.y) + 900,
      up = deep + 700;
    m.half = half;
    m.dir.copy(dir);
    m.at.copy(at);
    m.at.z = this.land.heightAt(at.x, at.y);
    cam.left = cam.bottom = -half;
    cam.right = cam.top = half;
    cam.near = 1;
    cam.far = up + deep;
    cam.up.set(0, 0, 1);
    const place = () => {
      cam.position.copy(m.at).addScaledVector(dir, up);
      cam.lookAt(m.at);
      cam.updateMatrixWorld();
    };
    place();
    // (its middle is on a whole dot, across the light and along it, so no shadow's edge moves from one map to the next)
    const e = cam.matrixWorld.elements,
      dot = (2 * half) / size;
    for (const [k, step] of [
      [0, dot],
      [4, dot],
      [8, 64]
    ]) {
      const on = m.at.x * e[k] + m.at.y * e[k + 1] + m.at.z * e[k + 2],
        by = Math.round(on / step) * step - on;
      m.at.x += e[k] * by;
      m.at.y += e[k + 1] * by;
      m.at.z += e[k + 2] * by;
    }
    place();
    cam.updateProjectionMatrix();
    m.left = this.still.filter(({ ball }) => this.whole || this.reaches(m, ball.center.x, ball.center.y, ball.center.z, ball.radius));
    m.left.push(...this.crowd(m));
    m.part = m.left.reduce((sum, s) => sum + s.load, 0) / STEPS;
    m.fresh = true;
    return m;
  }

  // Draws a part of the next one, or all that is left of it, and shows it once it is whole.
  go(r, all) {
    const m = this.next;
    for (const s of this.still) s.mesh.visible = false;
    for (const { mesh } of this.crowds.values()) if (mesh) mesh.visible = false;
    for (let sum = 0; m.left.length && (all || sum < m.part); ) {
      const s = m.left.pop();
      s.mesh.visible = true;
      sum += s.load;
    }
    r.setRenderTarget(m.target);
    if (m.fresh) r.clear();
    m.fresh = false;
    r.render(this.lying, m.cam);
    if (m.left.length) return;
    this.next = this.shown;
    if (this.next) this.next.left = null;
    this.shown = m;
  }

  // Draws them for this frame, before the picture itself (render.js updateShadows).
  draw(renderer, world, r) {
    // (the one for ships in space is as large, and nothing over land reads it)
    const space = renderer.shadows;
    if (space) {
      renderer.shadows = null;
      lighting.shadowMap.value = this.none = noShadow();
      space.target.depthTexture.dispose();
      space.target.dispose();
    }
    this.none ||= lighting.shadowMap.value;
    if (!gfx.shadows || !world) {
      lighting.shadowOn.value = 0;
      lighting.shadowMap.value = this.none;
      return;
    }
    const size = shadowSize();
    if (this.size !== size) {
      this.forget();
      this.target = depthTarget(size, true);
      this.size = size;
    }
    const half = HALF[size] || 1600,
      dir = _s.copy(lighting.sunDir.value).normalize(),
      eye = renderer.camera,
      flat = m => Math.hypot(m.at.x - _c.x, m.at.y - _c.y);
    eye.updateMatrixWorld();
    _look.set(0, 0, -1).transformDirection(eye.matrixWorld);
    _c.set(eye.position.x + _look.x * half * MIDDLE, eye.position.y + _look.y * half * MIDDLE, 0);
    // (where it will be when the next one is whole, and on by as much as it may be off)
    const by = _look.copy(_c).sub(this.was),
      far = by.length();
    this.was.copy(_c);
    if (far > 0 && far < half * 0.1) by.multiplyScalar(Math.min(half * 0.2, far * STEPS + half * AWAY) / far);
    else by.set(0, 0, 0);
    lighting.shadowOn.value = 0;
    lighting.shadowMap.value = this.none;
    const { shown } = this,
      jumped = !shown || this.whole || flat(shown) > half * LOST;
    if (jumped) this.begin(_c, half, size, dir);
    else if (!this.next?.left && (flat(shown) > half * AWAY || shown.dir.dot(dir) < 0.999995)) this.begin(by.add(_c), half, size, dir);
    if (this.next?.left) this.go(r, jumped);
    const now = this.shown,
      { cam } = now;
    for (const b of this.units.values()) b.n = 0;
    // (the stamp the instance pass gives this frame: render.js updateShadows)
    const next = (renderer.instances?.stamp ?? 0) + 1;
    const both = [world.units, this.more];
    for (const list of both) for (const u of list) {
      if (u.dead || !u.obj || u.obj.visible === false || (u.hyper && !u.hyper.shown) || !this.reaches(now, u.x, u.y, u.z || 0, (u.visualRadius || 30) + 20)) continue;
      // (each placed for this frame here: the instance pass, which would, runs after this one)
      u.obj.updateWorldMatrix(true, true);
      if (!u.instStatic) u.instFresh = next;
      parts: for (const o of this.partsOf(u)) {
        for (let q = o; q && q !== u.obj; q = q.parent) if (!q.visible) continue parts;
        this.put(o);
      }
    }
    for (const [g, b] of this.units) {
      if (!b.n) {
        if (b.im) {
          this.scene.remove(b.im);
          b.im.dispose();
        }
        this.units.delete(g);
        continue;
      }
      b.im.count = b.n;
      b.im.instanceMatrix.needsUpdate = true;
    }
    this.copied.value = lighting.shadowMap.value = now.target.depthTexture;
    r.setRenderTarget(this.target);
    r.clear();
    r.render(this.scene, cam);
    r.setRenderTarget(null);
    lighting.shadowMatrix.value.copy(this.bias).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
    lighting.shadowMap.value = this.target.depthTexture;
    // (weather lets less sun through: fainter, with wider edges. On the ground a shadow is half of `shadowOn`.)
    const shade = this.land.shade || 0;
    lighting.shadowTexel.value = (shade ? 2 : 1) / size;
    lighting.shadowOn.value = shade ? shade * 2 : 1;
  }
}
