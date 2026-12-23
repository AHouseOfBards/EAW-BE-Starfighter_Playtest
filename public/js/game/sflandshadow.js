// The shadows craft throw on the ground in a battle over a land map: a soft outline of the craft from above, laid over the
// ground where the sun puts it. It tells a pilot how high they are, so it is darkest and sharpest close to the ground
// and gone at FADE above it. One piece of geometry for each kind of craft, made again every frame.
import * as THREE from 'three';

const FADE = 420, // how high above the ground a craft's shadow is gone (units)
  FAR = 2600, // how far from the view shadows are drawn
  DARK = 0.62,
  AHEAD = 2.2,
  CUT = 5, // each shadow is laid over the ground in CUT by CUT pieces
  SIDE = 128, // its picture's size, with room round it for its soft edge
  ROOM = 1.3;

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
    // (a low sun would throw it out of a pilot's sight)
    this.dx = -sun.x / Math.max(0.6, sun.z);
    this.dy = -sun.y / Math.max(0.6, sun.z);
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
        new THREE.MeshBasicMaterial({ map: art.tex, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor })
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
        dark = DARK * near ** 1.5 * (1 - far * far),
        pos = k.mesh.geometry.attributes.position.array,
        col = k.mesh.geometry.attributes.color.array,
        // (its edge spreads as it climbs)
        r = k.reach * (1 + 0.5 * (1 - near));
      // (right under it, the pilot's own is below their view: theirs falls ahead of them, further the higher they are)
      const own = u.id === world.possessedEntityId,
        dx = own ? Math.cos(u.heading) * AHEAD : this.dx,
        dy = own ? Math.sin(u.heading) * AHEAD : this.dy;
      let o = k.n++ * (CUT + 1) ** 2 * 3;
      for (let j = 0; j <= CUT; j++)
        for (let i = 0; i <= CUT; i++, o += 3) {
          _p.set((i / CUT - 0.5) * 2 * r, (j / CUT - 0.5) * 2 * r, 0).applyMatrix4(u.obj.matrixWorld);
          // down the sun's way to the ground (twice, as the ground there is not as high as the ground here)
          let sx = _p.x,
            sy = _p.y;
          for (let q = 0; q < 2; q++) {
            const h = Math.max(0, _p.z - L.surfaceAt(sx, sy));
            sx = _p.x + dx * h;
            sy = _p.y + dy * h;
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
