// What the raid's buildings stand on, as it looks (sflandraid.js has where: land.footings): a laid floor of slabs with a
// straight, slightly broken edge that follows the building's own foot, worn and stained, with the map's own ground drifted
// over that edge; and the dark at the foot of every building, gun and larger thing, where its walls keep the sky's light off the
// ground. All of it is made here, from the shape of each: nothing is read from a file but the colour of the map's ground.
// Only a page that draws has any.
import * as THREE from 'three';
import { boltLights, lighting, programSources } from '../model.js';
import { noise } from './sfland.js';
import { shadeMaterial } from './sflandshadow.js';
import { cornerOf, footprint, onFloor, ROUND, SLAB, THICK } from './sflandslab.js';
import { BANK, bareFrom, DEEP, FINE, LIP, muchAt, overAt, PAD, randoms, riseAt, topAt, WALK } from './sflandfloorwork.js';
import { lieOf, smallsOf, work } from './sflandtex.js';
import { WORK } from './sflandtexwork.js';

const REACH = 26, // how far from a gun's foot the ground is darker
  LET_IN = 0.55, // a gun's plates lie in the ground all round: how much of it is up against them at least (muchAt)
  DOTS = 1300; // a floor's picture is no wider than this
const BOX = [6, 8, 6.5], // a gun's power box: along the cables, across them and up
  SOCKET = 2.4; // and how high its cables go in
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v),
  smooth = v => ((v = clamp(v, 0, 1)), v * v * (3 - 2 * v));

// The pictures are made off the page's thread (sflandfloorwork.js), or here where that cannot be.
const done = async (what, job) => (await work(what, job)) || WORK[what](job);
// (a floor and a foot as they can be sent there. `vehicle`: one that hovers, with what of it touches the ground)
const flat = S => ({ nx: S.nx, ny: S.ny, ox: S.ox, oy: S.oy, round: S.round, on: Uint8Array.from({ length: S.nx * S.ny }, (_, k) => +S.is(k % S.nx, (k / S.nx) | 0)) }),
  bare = ({ low, all, w, h, x0, y0, per, touching }, vehicle = false) => ({ low, all, w, h, x0, y0, per, touch: vehicle ? touching(2) : null });

// A round corner, from one of its edges to the other: how far along each from the corner.
const ARC = Array.from({ length: 9 }, (_, i) => (i / 8) * (Math.PI / 2)).map(t => [ROUND * (1 - Math.sin(t)), ROUND * (1 - Math.cos(t))]);

// The floor's mesh in the building's own axes, and the outline it ended up with (for its picture's edge). `plates`: a smooth
// one with round corners and no chips; its edge's lines go into `rim`, [[x, y], [x, y]] each.
function slabMesh(s, rnd, uv, plates = false, rim = null) {
  const pos = [],
    nor = [],
    tex = [],
    idx = [];
  const add = (x, y, z, n, lip) => {
    pos.push(x, y, z);
    nor.push(...n);
    tex.push(...(lip ? uv(null, ...lip) : uv(x, y)));
    return pos.length / 3 - 1;
  };
  const side = (a, b) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
      own = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0],
      // (a chip is too small for faces of its own: lit as the edge it is in, or one of them is a dark block there; and all
      // of it is worn round, so it has light from above on the side away from the sun as well)
      flat = Math.max(Math.abs(own[0]), Math.abs(own[1])) < 0.86 ? own : own.map(Math.round),
      n = plates ? own : [flat[0] * 0.8, flat[1] * 0.8, 0.6],
      at = p => (Math.abs(n[0]) > 0.7 ? p[1] - s.oy : p[0] - s.ox),
      q = [add(a[0], a[1], THICK, n, [at(a), 0]), add(b[0], b[1], THICK, n, [at(b), 0]), add(b[0], b[1], THICK - DEEP, n, [at(b), DEEP]), add(a[0], a[1], THICK - DEEP, n, [at(a), DEEP])];
    idx.push(q[0], q[3], q[2], q[0], q[2], q[1]);
    if (rim) rim.push([a, b]);
  };
  for (let j = 0; j < s.ny; j++)
    for (let i = 0; i < s.nx; i++) {
      if (!s.is(i, j)) continue;
      const x = s.ox + i * SLAB,
        y = s.oy + j * SLAB,
        open = [!s.is(i, j - 1), !s.is(i + 1, j), !s.is(i, j + 1), !s.is(i - 1, j)],
        C = [
          [x, y],
          [x + SLAB, y],
          [x + SLAB, y + SLAB],
          [x, y + SLAB]
        ],
        In = [
          [0, 1],
          [-1, 0],
          [0, -1],
          [1, 0]
        ],
        ring = []; // the slab's outline: [x, y, whether the way on from there is the floor's own edge]
      for (let k = 0; k < 4; k++) {
        const a = C[k],
          b = C[(k + 1) % 4],
          before = open[(k + 3) % 4],
          dx = (b[0] - a[0]) / SLAB,
          dy = (b[1] - a[1]) / SLAB,
          // (a corner of the floor is broken off now and then)
          cut = plates ? 0 : open[k] && before && rnd() < 0.8 ? 2 + 5 * rnd() ** 1.6 : 0;
        if (plates) {
          const q = C[(k + 3) % 4];
          // (round the corner from the edge before to this one)
          if (open[k] && before) for (const [e, d] of ARC) ring.push([a[0] + ((q[0] - a[0]) / SLAB) * e + dx * d, a[1] + ((q[1] - a[1]) / SLAB) * e + dy * d, true]);
          else ring.push([a[0], a[1], open[k]]);
          continue;
        }
        if (cut) {
          const q = C[(k + 3) % 4],
            ex = (q[0] - a[0]) / SLAB,
            ey = (q[1] - a[1]) / SLAB,
            c2 = cut * (0.6 + 0.8 * rnd());
          ring.push([a[0] + ex * c2, a[1] + ey * c2, true], [a[0] + (dx * cut + ex * c2) * 0.4, a[1] + (dy * cut + ey * c2) * 0.4, true], [a[0] + dx * cut, a[1] + dy * cut, open[k]]);
        } else ring.push([a[0], a[1], open[k]]);
        if (!open[k]) continue;
        // (and its edge is chipped)
        const from = cut ? cut + 1 : 0;
        const chip = rnd() < 0.12 ? 5 + rnd() * 14 : -9;
        for (let d = 3; d < SLAB - 2; d += 2 + rnd() * 2.6) {
          if (d < from) continue;
          const deep = Math.abs(d - chip) < 1.6 ? 0.5 + 0.5 * rnd() : 0.08 * rnd();
          ring.push([a[0] + dx * d + In[k][0] * deep, a[1] + dy * d + In[k][1] * deep, true]);
        }
      }
      const mid = add(x + SLAB / 2, y + SLAB / 2, THICK, [0, 0, 1]),
        first = pos.length / 3;
      for (const p of ring) add(p[0], p[1], THICK, [0, 0, 1]);
      for (let k = 0; k < ring.length; k++) idx.push(mid, first + k, first + ((k + 1) % ring.length));
      for (let k = 0; k < ring.length; k++) {
        if (!ring[k][2]) continue;
        side(ring[k], ring[(k + 1) % ring.length]);
      }
    }
  // (and round again where two arms of it meet)
  for (let j = 0; j < (plates ? s.ny : 0); j++)
    for (let i = 0; i < s.nx; i++)
      for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        if (cornerOf(s, i, j, a, b) >= 0) continue;
        const x = s.ox + (i + (a > 0 ? 1 : 0)) * SLAB,
          y = s.oy + (j + (b > 0 ? 1 : 0)) * SLAB,
          ring = ARC.map(([e, d]) => [x - a * e, y - b * d]);
        if (a * b < 0) ring.reverse();
        const mid = add(x, y, THICK, [0, 0, 1]),
          first = pos.length / 3;
        for (const p of ring) add(p[0], p[1], THICK, [0, 0, 1]);
        for (let k = 0; k + 1 < ring.length; k++) idx.push(mid, first + k, first + k + 1), side(ring[k], ring[k + 1]);
      }
  const g = new THREE.BufferGeometry(),
    n = pos.length / 3,
    f32 = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k);
  g.setAttribute('position', f32(pos, 3));
  g.setAttribute('normal', f32(nor, 3));
  g.setAttribute('uv', f32(tex, 2));
  g.setAttribute('tangent', f32(Array.from({ length: n }, () => [1, 0, 0]).flat(), 3));
  g.setAttribute('binormal', f32(Array.from({ length: n }, () => [0, 1, 0]).flat(), 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  g.computeBoundingBox();
  return g;
}

export function pictureFrom(data, w, h) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.colorSpace = THREE.NoColorSpace;
  t.needsUpdate = true;
  return t;
}

// The land game's own way to light a model, with pictures made here.
export function lit(map, normalMap) {
  const v = value => ({ value }),
    m = new THREE.ShaderMaterial({
      vertexShader: programSources.VERT,
      fragmentShader: programSources.FRAG,
      defines: { BUMP: 1 },
      uniforms: {}
    });
  m.uniforms = {
    ...lighting,
    ...boltLights,
    map: v(map),
    normalMap: v(normalMap),
    colorization: v(new THREE.Vector4(1, 1, 1, 1)),
    emissive: v(new THREE.Color(0, 0, 0)),
    diffuse: v(new THREE.Color(1, 1, 1)),
    specular: v(new THREE.Color(0.5, 0.5, 0.5)),
    shininess: v(32),
    opacity: v(1),
    tint: v(new THREE.Vector4(1, 1, 1, 0)),
    alphaRef: v(-1),
    glow: v(1),
    ghost: v(0),
    dissolve: v(0),
    uvScroll: v(new THREE.Vector2())
  };
  m.userData.depthOk = true;
  return m;
}

// A floor for footprint `f` in the colours `stone` and `soil`. `look`: a side's own (sflandbase.js OWN's `floor`), smooth
// plates of its colour and not poured concrete; the lines of its edge then go into `rim`.
async function floorOf({ f, S: s }, stone, soil, seed, look = null, rim = null, drift = null, vehicle = false) {
  const rnd = randoms(seed),
    wide = s.nx * SLAB,
    long = s.ny * SLAB,
    per = Math.min(3, DOTS / Math.max(wide, long)),
    W = Math.ceil(wide * per),
    H = Math.ceil(long * per),
    tall = H + LIP,
    geo = slabMesh(s, rnd, (x, y, d) => (x === null ? [(y * per) / W, (H + PAD + ((LIP - PAD - 1) * d) / DEEP) / tall] : [((x - s.ox) * per) / W, ((y - s.oy) * per) / tall]), !!look, rim),
    made = await done('floor', { f: bare(f, vehicle), S: flat(s), W, H, per, tall, state: rnd.state(), stone, soil, seed, look: look && { color: look.color }, drift });
  // (a side longer than the picture is wide goes on in it from its end back)
  const picture = data => {
    const t = pictureFrom(data, W, tall);
    t.wrapS = THREE.MirroredRepeatWrapping;
    return t;
  };
  return new THREE.Mesh(geo, lit(picture(made.data), picture(made.bump)));
}

// The dark on the ground about something, `dark` of 0 to 1 over a field: a picture that takes light off what is under it.
// `parts`, each a sheet with its picture ({ map, pos, uv, idx }), as one mesh with all the pictures side by side on one: one
// call to draw them all.
function sheetOf(parts, name) {
  const root = new THREE.Group();
  root.name = name;
  if (!parts.length) return root;
  const maps = [...new Set(parts.map(q => q.map))].sort((a, b) => b.h - a.h),
    at = new Map(),
    W = Math.max(1024, 2 ** Math.ceil(Math.log2(Math.max(Math.sqrt(maps.reduce((n, m) => n + (m.w + 4) * (m.h + 4), 0)), ...maps.map(m => m.w + 4)))));
  let x = 0,
    y = 0,
    row = 0;
  for (const m of maps) {
    if (x + m.w + 4 > W) (x = 0), (y += row), (row = 0);
    at.set(m, [x + 2, y + 2]);
    x += m.w + 4;
    row = Math.max(row, m.h + 4);
  }
  const H = y + row,
    all = new Uint8Array(W * H * 4),
    pos = [],
    uv = [],
    idx = [];
  for (const m of maps) for (let j = 0; j < m.h; j++) all.set(m.data.subarray(j * m.w * 4, (j + 1) * m.w * 4), ((at.get(m)[1] + j) * W + at.get(m)[0]) * 4);
  for (const q of parts) {
    const n = pos.length / 3,
      [ax, ay] = at.get(q.map);
    for (const v of q.pos) pos.push(v);
    for (let i = 0; i < q.uv.length; i += 2) uv.push((ax + q.uv[i] * q.map.w) / W, (ay + q.uv[i + 1] * q.map.h) / H);
    for (const i of q.idx) idx.push(i + n);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, shadeMaterial(pictureFrom(all, W, H), { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.material.userData.shade = true;
  m.matrixAutoUpdate = false;
  m.renderOrder = 1;
  root.add(m);
  return root;
}
// The same laid over the ground of `land` about (x, y), which looks along `c`, `s`: from (x0, y0), `w` by `h` units.
function shadeSheet(land, map, x, y, c, s, x0, y0, w, h, lift) {
  const nx = clamp(Math.ceil(w / 24), 2, 24),
    ny = clamp(Math.ceil(h / 24), 2, 24),
    pos = [],
    uv = [],
    idx = [];
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const u = x0 + (w * i) / nx,
        v = y0 + (h * j) / ny,
        X = x + c * u - s * v,
        Y = y + s * u + c * v;
      pos.push(X, Y, land.heightAt(X, Y) + lift);
      uv.push(i / nx, j / ny);
      if (i < nx && j < ny) {
        const a = j * (nx + 1) + i;
        idx.push(a, a + 1, a + nx + 2, a, a + nx + 2, a + nx + 1);
      }
    }
  return { map, pos, uv, idx };
}

// The mean colour of ground layer `l`, as it is lit.
async function colourOf(l) {
  const px = l?.texture && (await smallsOf(l.texture))?.plain16;
  if (!px) return null;
  const sum = [0, 0, 0];
  for (let i = 0; i < 1024; i += 4) for (let c = 0; c < 3; c++) sum[c] += px[i + c] / 255 / 256;
  return sum.map((v, c) => clamp(v * (l.diffuse?.[c] ?? 1), 0.02, 0.95));
}

// Cables on the ground from the guns to a box of their power by what stands about them, a group for each gun
// (`userData.gun`: its place), over a gun's floor and what is banked up against that (`banked`: how high those are over the
// ground at a place, a function for each floor).
function cablesOf(land, seed, banked) {
  const rnd = randoms(seed),
    upAt = (x, y) => banked.reduce((n, f) => Math.max(n, f(x, y)), 0),
    // (at the edge of a floor it is as high as the floor a little before it, so it goes round that and not through it)
    top = (x, y) => land.heightAt(x, y) + [0, 1, 2, 3, 4].reduce((n, k) => Math.max(n, k ? upAt(x + (k < 3 ? 3 - 2 * k : 0) * 1.6, y + (k > 2 ? 7 - 2 * k : 0) * 1.6) : upAt(x, y)), 0),
    [deep, wide, high] = BOX,
    out = [];
  for (const o of land.stores || []) {
    if (!o.from) continue;
    const [x, y] = o.from,
      gap = Math.hypot(o.x - x, o.y - y),
      cx = (o.x - x) / gap,
      cy = (o.y - y) / gap,
      room = Math.hypot(deep, wide) / 2 + 1,
      // (the box stands before what is there, clear of all of it)
      clear = l => land.stores.every(q => Math.hypot(q.x - x - cx * l, q.y - y - cy * l) > q.r + room);
    let l = gap - o.r - room;
    while (l > gap * 0.4 && !clear(l)) l -= 2;
    const ex = x + cx * l,
      ey = y + cy * l,
      foot = land.heightAt(ex, ey) + upAt(ex, ey),
      end = l - deep / 2 - 0.9,
      cables = [];
    let under = null;
    for (let k = 0; k < 2; k++) {
      const bow = (rnd() - 0.5) * 34,
        turn = 1 + rnd() * 2,
        n = Math.max(14, Math.ceil(l / 2.5)),
        at = Array.from({ length: n }, (_, i) => {
          const t = i / (n - 1),
            left = (1 - t) * end,
            // (straight into its socket)
            off = (Math.sin(t * Math.PI) * bow + Math.sin(t * 6.28 * turn) * 3.5) * smooth(left / 26) + (k - 0.5) * 3.4,
            X = x + cx * end * t - cy * off,
            Y = y + cy * end * t + cx * off,
            // (up from the ground into its socket)
            rise = 1 - smooth((left - 1) / 11);
          return new THREE.Vector3(X, Y, top(X, Y) * (1 - rise) + (foot + SOCKET) * rise + 0.5 * (1 - rise));
        });
      // (the second lies over the first where they cross)
      if (under) for (const p of at) p.z += 1.6 * smooth(1.5 - Math.min(...under.slice(1).map((b, i) => offLine(p, under[i], b))) / 2);
      under = at;
      cables.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), Math.max(40, n * 2), 0.75, 6));
    }
    // `g`, made with x along the cables and z up, at the box's place
    const put = (g, ahead, across, up) => g.translate(ahead, across, up).rotateZ(Math.atan2(cy, cx)).translate(ex, ey, foot),
      block = (d, w, h, up, ahead = 0, across = 0) => put(new THREE.BoxGeometry(d, h, w).rotateX(Math.PI / 2), ahead, across, up + h / 2),
      dark = [
        ...cables,
        // its foot, its lid in two steps, its feet's rails and the slats of its sides
        block(deep + 1.4, wide + 1.4, 3.6, -3),
        block(deep + 0.7, wide + 0.7, 0.5, high),
        block(deep - 1, wide - 1, 0.45, high + 0.5),
        ...[-1, 1].flatMap(v => [0, 1, 2, 3].map(i => block(deep * 0.56, 0.3, 0.42, 2.2 + i * 0.95, 0, (v * wide) / 2))),
        // where the cables go in
        ...[-1, 1].map(v => put(new THREE.CylinderGeometry(1.15, 1.3, 1.1, 12).rotateZ(Math.PI / 2), -deep / 2 - 0.45, v * 1.7, SOCKET)),
        // and a handle on its lid
        block(0.35, 2.6, 0.3, high + 1.3),
        ...[-1, 1].map(v => block(0.35, 0.35, 0.5, high + 0.9, 0, v * 1.15))
      ],
      all = new THREE.Group();
    const lamp = joined([block(0.25, 1.1, 0.5, high - 1.3, -deep / 2 - 0.1)], [255, 176, 72, 255], 0);
    lamp.material.uniforms.emissive.value.setScalar(0.6);
    all.add(joined(dark, [34, 33, 32, 255], 70), joined([block(deep, wide, high, 0)], null, 45), lamp);
    all.userData.gun = o.from;
    out.push(all);
  }
  return out;
}
// The paint of such a box, a side of it: darker and dirtier to the ground, worn along its edges, a seam round its door.
function boxPaint() {
  const n = 64,
    px = new Uint8Array(n * n * 4),
    rnd = randoms(7),
    streak = Array.from({ length: n }, () => rnd());
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const edge = Math.min(x, y, n - 1 - x, n - 1 - y),
        door = Math.min(Math.abs(x - 8), Math.abs(x - 55), Math.abs(y - 9), Math.abs(y - 56)) === 0 && edge >= 8,
        low = 1 - y / n,
        k = (door ? 0.5 : edge < 2 && rnd() < 0.65 ? 1.35 : 1) * (1 - 0.35 * low * low - 0.16 * streak[x] * low) * (0.93 + 0.14 * rnd());
      [104, 106, 98].forEach((v, c) => (px[(y * n + x) * 4 + c] = clamp(v * k + [16, 9, 0][c] * low * low, 0, 255)));
      px[(y * n + x) * 4 + 3] = 255;
    }
  return [px, n];
}
// How far `p` is from the line between `a` and `b`, seen from above.
function offLine(p, a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    t = clamp(((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}
// Shapes in the world's own places as one mesh, of one colour and gloss (or without a colour in a box's paint).
function joined(parts, color, gloss) {
  const pos = [],
    nor = [],
    uv = [],
    idx = [];
  for (const g of parts) {
    const n = pos.length / 3;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    uv.push(...g.attributes.uv.array);
    for (const i of g.index.array) idx.push(i + n);
  }
  const m = meshOf(pos, nor, idx, color || [104, 106, 98, 255], [128, 128, 255, gloss]);
  if (!color) {
    const [px, n] = boxPaint();
    m.geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    m.material.uniforms.map.value = pictureFrom(px, n, n);
  }
  return m;
}

// A mesh in the world's own places, of one colour and gloss all over.
function meshOf(pos, nor, idx, color, bump) {
  const g = new THREE.BufferGeometry(),
    n = pos.length / 3,
    one = (v, k) => new THREE.BufferAttribute(new Float32Array(n * k).map((_, i) => v[i % k]), k);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nor), 3));
  g.setAttribute('uv', one([0.5, 0.5], 2));
  g.setAttribute('tangent', one([1, 0, 0], 3));
  g.setAttribute('binormal', one([0, 1, 0], 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, lit(pictureFrom(new Uint8Array(color), 1, 1), pictureFrom(new Uint8Array(bump), 1, 1)));
  m.matrixAutoUpdate = false;
  return m;
}

// The light along the edges of floors that have one (`lines`: [ax, ay, bx, by, z, color] in the world, z the floor's top).
function rimsOf(lines) {
  const pos = [],
    nor = [],
    idx = [];
  for (const [ax, ay, bx, by, z] of lines) {
    const l = Math.hypot(bx - ax, by - ay) || 1,
      nx = (by - ay) / l,
      ny = -(bx - ax) / l,
      n = pos.length / 3;
    for (const [x, y, h] of [[ax, ay, 1.3], [bx, by, 1.3], [bx, by, 1.7], [ax, ay, 1.7]]) pos.push(x + nx * 0.12, y + ny * 0.12, z - h), nor.push(nx, ny, 0);
    idx.push(n, n + 2, n + 1, n, n + 3, n + 2);
  }
  const m = meshOf(pos, nor, idx, [...lines[0][5].map(v => v * 255), 255], [128, 128, 255, 0]);
  m.material.uniforms.emissive.value.setScalar(0.3);
  return m;
}

// The map's ground drifted against floor `S` (its building at (`x`, `y`), looking along `c`, `s`) and in places over its edge:
// a low bank of it, high here and gone there, drawn as the ground itself is (`ground`: its material, and each texture's
// slot: sflandview.js groundMesh), so that no line shows where one ends. `sheet`: what will have how dark it is about the
// floor (`dark`, a dot a unit with WALK to spare round it). `bareAt`: how much of it lies open at a place. What it adds goes on
// to `to`. Returns how high it is over the ground at a place in the floor's axes, and `rise`, all of that as a field.
function bankOf(land, S, x, y, c, s, sheet, bareAt, to, plates = false, least = 0) {
  const { axisX, axisY, nx, ny, cellAt } = land.grid,
    wide = S.nx * SLAB + 2 * BANK,
    w = Math.ceil(wide / FINE),
    h = Math.ceil((S.ny * SLAB + 2 * BANK) / FINE),
    row = w + 1,
    high = new Float32Array(row * (h + 1)),
    rise = new Float32Array(row * (h + 1)), // (over the ground there)
    base = land.heightAt(x, y),
    at = [],
    lines = [];
  // (the floor's edges, each a slab long, from which how far a place is off it)
  for (let j = 0; j < S.ny; j++)
    for (let i = 0; i < S.nx; i++) {
      if (!S.is(i, j)) continue;
      const u = S.ox + i * SLAB,
        v = S.oy + j * SLAB;
      if (!S.is(i, j - 1)) lines.push([u, v, u + SLAB, v]);
      if (!S.is(i, j + 1)) lines.push([u, v + SLAB, u + SLAB, v + SLAB]);
      if (!S.is(i - 1, j)) lines.push([u, v, u, v + SLAB]);
      if (!S.is(i + 1, j)) lines.push([u + SLAB, v, u + SLAB, v + SLAB]);
    }
  for (let j = 0; j <= h; j++)
    for (let i = 0; i <= w; i++) {
      const u = S.ox - BANK + i * FINE,
        v = S.oy - BANK + j * FINE,
        X = x + c * u - s * v,
        Y = y + s * u + c * v;
      let d = BANK * BANK;
      for (const [a, b, e, f] of lines) {
        const p = u < a ? a - u : u > e ? u - e : 0,
          q = v < b ? b - v : v > f ? v - f : 0;
        if (p * p + q * q < d) d = p * p + q * q;
      }
      d = Math.sqrt(d);
      const on = onFloor(S, u, v),
        bare = bareAt(X, Y),
        much = Math.max(least * bare, muchAt(X, Y, bare)),
        run = 10 + (BANK - 14) * much,
        k = clamp(1 - d / run, 0, 1),
        ground = land.heightAt(X, Y);
      // (down to under the ground at its outer end, and under the floor at its inner one)
      high[j * row + i] = on ? overAt(d, much, bare, plates) : topAt(much, bare, plates) * k * k * (3 - 2 * k) - 0.5 * (1 - k);
      // (it lies on the floor's own level by the floor, which is flat where the ground may not be, and on the ground further out)
      const z = on ? base : ground + (base - ground) * k * k * (3 - 2 * k);
      rise[j * row + i] = z + high[j * row + i] - ground;
      at.push([X, Y, u, v, on, z]);
    }
  const gx = X => clamp(find(axisX, nx, X), 0, nx - 2),
    gy = Y => clamp(find(axisY, ny, Y), 0, ny - 2),
    seat = (i, j) => {
      const X = axisX[i],
        Y = axisY[j];
      return cellAt(X + 26 * noise(X / 90, Y / 90), Y + 26 * noise(X / 90 + 40, Y / 90));
    };
  // (how the ground slopes at a point of its own grid, as it is lit: sflandview.js)
  const slopes = new Map(),
    slopeAt = (i, j) => {
      const key = j * nx + i;
      if (!slopes.has(key)) {
        const [i0, i1, j0, j1] = [Math.max(0, i - 1), Math.min(nx - 1, i + 1), Math.max(0, j - 1), Math.min(ny - 1, j + 1)];
        slopes.set(key, [-(land.heightAt(axisX[i1], axisY[j]) - land.heightAt(axisX[i0], axisY[j])) / (axisX[i1] - axisX[i0]), -(land.heightAt(axisX[i], axisY[j1]) - land.heightAt(axisX[i], axisY[j0])) / (axisY[j1] - axisY[j0])]);
      }
      return slopes.get(key);
    };
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const q = [j * row + i, j * row + i + 1, (j + 1) * row + i, (j + 1) * row + i + 1];
      // (nothing where all of it is under the ground, or under the floor)
      if (q.every(k => high[k] < (at[k][4] ? THICK - 0.35 : -0.05))) continue;
      const X = (at[q[0]][0] + at[q[3]][0]) / 2,
        Y = (at[q[0]][1] + at[q[3]][1]) / 2,
        a = gx(X),
        b = gy(Y),
        cells = [seat(a, b), seat(a + 1, b), seat(a, b + 1), seat(a + 1, b + 1)],
        lie = [slopeAt(a, b), slopeAt(a + 1, b), slopeAt(a, b + 1), slopeAt(a + 1, b + 1)],
        n = to.pos.length / 3;
      for (const k of q) {
        const [px, py, u, v, , z] = at[k],
          fx = clamp((px - axisX[a]) / (axisX[a + 1] - axisX[a]), 0, 1),
          fy = clamp((py - axisY[b]) / (axisY[b + 1] - axisY[b]), 0, 1),
          i0 = k % row,
          j0 = (k / row) | 0,
          // (it slopes as the ground does and, but for its thin outer end, as it rises over that: lit so, its end shows no line)
          full = clamp(rise[k] / 1.6, 0, 1) / (2 * FINE),
          du = (rise[j0 * row + Math.max(0, i0 - 1)] - rise[j0 * row + Math.min(w, i0 + 1)]) * full,
          dv = (rise[Math.max(0, j0 - 1) * row + i0] - rise[Math.min(h, j0 + 1) * row + i0]) * full,
          [tx, ty] = [0, 1].map(o => (lie[0][o] * (1 - fx) + lie[1][o] * fx) * (1 - fy) + (lie[2][o] * (1 - fx) + lie[3][o] * fx) * fy + (o ? s * du + c * dv : c * du - s * dv)),
          l = Math.hypot(tx, ty, 1);
        to.pos.push(px, py, z + high[k]);
        to.nor.push(tx / l, ty / l, 1 / l);
        to.cor.push(fx, fy);
        to.dark.push(Math.floor(v - S.oy + WALK) * (S.nx * SLAB + 2 * WALK) + Math.floor(u - S.ox + WALK));
      }
      to.quads.push({ cells, at: b * nx + a, sheet });
      to.idx.push(n, n + 1, n + 3, n, n + 3, n + 2);
    }
  const over = (u, v) => riseAt(rise, S, u, v);
  over.rise = rise;
  return over;
}
// Which step of `axis` (its first `n` numbers, rising) `v` is in.
function find(axis, n, v) {
  let a = 0,
    b = n - 1;
  while (b - a > 1) {
    const m = (a + b) >> 1;
    if (axis[m] <= v) a = m;
    else b = m;
  }
  return a;
}
// `ground`: { material, slot, open }, the last how light each point of the ground's grid is by the lie of the land.
function banksMesh(land, to, { material, slot, open }) {
  const t = land.source.terrain,
    { axisX, axisY, nx } = land.grid,
    g = new THREE.BufferGeometry(),
    lay = new Float32Array(to.quads.length * 16),
    shd = new Float32Array(to.quads.length * 16),
    lies = new Map(),
    lieAt = k => {
      if (!lies.has(k)) lies.set(k, lieOf(axisX[k % nx], axisY[(k / nx) | 0]));
      return lies.get(k);
    };
  to.quads.forEach(({ cells, at, sheet }, n) => {
    const any = cells.find(k => slot.has(t.layerIndex[k])),
      L = cells.map(k => slot.get(t.layerIndex[slot.has(t.layerIndex[k]) ? k : any]) ?? 0),
      // (what sflandview.js groundMesh gives those four points)
      P = [at, at + 1, at + nx, at + nx + 1].map((k, i) => [Math.min(1, t.shade[cells[i]] / 254) * open[k], ...lieAt(k)]);
    for (let v = n * 4; v < n * 4 + 4; v++) {
      const fx = to.cor[v * 2],
        fy = to.cor[v * 2 + 1];
      lay.set(L, v * 4);
      for (let o = 0; o < 4; o++) shd[v * 4 + o] = (P[0][o] * (1 - fx) + P[1][o] * fx) * (1 - fy) + (P[2][o] * (1 - fx) + P[3][o] * fx) * fy;
      shd[v * 4] *= 1 - (sheet.map.dark[to.dark[v]] ?? 0);
    }
  });
  for (const [name, list, k] of [['position', to.pos, 3], ['normal', to.nor, 3], ['layers', lay, 4], ['corner', to.cor, 2], ['shade', shd, 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), k));
  g.setIndex(to.idx);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, material);
  m.name = 'SfLandBanks';
  m.matrixAutoUpdate = false;
  return m;
}

// (the places about one that are looked at for what the ground is there)
const AROUND = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [2, 2],
  [-2, 2],
  [2, -2],
  [-2, -2]
];
// Everything of it for `land`, to go in its scene. `ground`: a promise of the map's own ground (banksMesh), which may come
// while this goes on.
export async function layFloors(land, ground = null) {
  const root = new THREE.Group(),
    sheets = [],
    rims = [],
    banked = [],
    banks = { pos: [], nor: [], cor: [], dark: [], quads: [], idx: [] };
  const t = land.source.terrain,
    B = land.beyond,
    layer = cell => t.layers[t.layerIndex[cell]],
    [floor, soil] = B?.floors ? await Promise.all([colourOf(B.floors.floor), colourOf(B.floors.worn)]) : [];
  const dirt = soil || [0.34, 0.3, 0.25],
    own = floor || [0.42, 0.42, 0.41],
    grey = own[0] * 0.3 + own[1] * 0.5 + own[2] * 0.2,
    // (concrete, with some of the map's own colour in it, never as dark as rock nor as bright as snow)
    level = clamp(grey, 0.34, 0.5),
    stone = own.map(v => level * (0.6 + (0.4 * v) / Math.max(0.05, grey))),
    seen = new Map(),
    colourAt = (x, y) => {
      const l = layer(land.grid.cellAt(x, y));
      if (!seen.has(l)) seen.set(l, colourOf(l));
      return seen.get(l);
    };
  // how much of the ground at (x, y) is not concrete the map has there
  const bares = new Map(),
    mades = new Map(),
    madeAt = (i, j) => {
      const key = i * 65536 + j;
      if (!mades.has(key)) mades.set(key, B?.made(land.grid.cellAt(i * 8, j * 8)) ? 0 : 1 / AROUND.length);
      return mades.get(key);
    },
    bareIn = (i, j) => {
      const key = i * 65536 + j;
      if (!bares.has(key)) {
        let k = 0;
        for (const [a, b] of AROUND) k += madeAt(i + a, j + b);
        bares.set(key, k);
      }
      return bares.get(key);
    },
    bareAt = (x, y) => bareIn(Math.round(x / 8), Math.round(y / 8));
  // (each picture is waited for at the end: many are made at once)
  const floors = [],
    pictures = [],
    later = (sheet, picture) => (sheets.push(sheet), pictures.push(picture.then(map => (sheet.map = map))));
  let n = 0;
  for (const o of land.footings || []) {
    const { m, shape } = o,
      scale = Math.hypot(m[0], m[1]),
      c = m[0] / scale,
      s = m[1] / scale,
      z = land.heightAt(m[12], m[13]);
    n++;
    // the ground about it, and what feet and tracks make of it: the same colour, darker, and its grass gone to earth
    const r = Math.max(o.hu, o.hv) + 45,
      about = (await Promise.all([0, 1, 2, 3, 4, 5, 6, 7].map(k => colourAt(o.x + r * Math.cos(k * 0.785), o.y + r * Math.sin(k * 0.785))))).filter(Boolean),
      soils = about.length ? [0, 1, 2].map(k => about.reduce((a, q) => a + q[k], 0) / about.length) : dirt,
      // (as green as the least green of it: what makes earth of grass makes earth purple)
      green = clamp((Math.min(...(about.length ? about : [soils]).map(q => q[1] / Math.max(0.02, q[0], q[2]))) - 1) * 6, 0, 1),
      bright = (soils[0] + soils[1] + soils[2]) / Math.max(0.05, dirt[0] + dirt[1] + dirt[2]),
      worn = soils.map((v, k) => 0.74 * (v + (dirt[k] * bright - v) * (0.15 + 0.7 * green))),
      tint = worn.map((v, k) => clamp(v / Math.max(0.02, soils[k]), 0.42, 1)),
      earth = soils.map((v, k) => v * tint[k]),
      open = land.city ? 0 : [0, 1, 2, 3, 4, 5, 6, 7].reduce((a, k) => a + bareAt(o.x + 0.8 * r * Math.cos(k * 0.785), o.y + 0.8 * r * Math.sin(k * 0.785)) / 8, 0),
      made = open < 0.5;
    // (the building on it has the same on its walls: sflanddress.js)
    // (and for all that stands about the base: land.soil)
    o.earth = made ? stone.map((v, k) => (v + dirt[k]) * 0.36) : soils.map((v, k) => (v + earth[k]) / 2);
    (land.soil ||= { value: new THREE.Color() }).value.setRGB(...o.earth);
    if (o.slab) {
      const { f, S } = o.slab,
        seed = 1000 + n * 7919,
        rim = [],
        bank = ground && open > 0,
        w = S.nx * SLAB + 2 * WALK,
        h = S.ny * SLAB + 2 * WALK,
        pose = { x: m[12], y: m[13], c, s },
        // (how open the ground is about it, as a field that can be sent)
        field = bank && bareFrom(pose, S.ox - WALK, S.oy - WALK, w, h, bareIn);
      floors.push(
        floorOf(o.slab, stone, bank && !made ? soils.map((v, k) => (v + earth[k]) / 2) : earth, seed, o.look, rim, bank ? { ...field, plates: !!o.look } : null, o.kind === 'worn').then(mesh => {
          mesh.matrixAutoUpdate = false;
          mesh.matrix.set(c, -s, 0, m[12], s, c, 0, m[13], 0, 0, 1, z, 0, 0, 0, 1);
          mesh.userData.floor = true;
          return mesh;
        })
      );
      const out = p => [m[12] + p[0] * c - p[1] * s, m[13] + p[0] * s + p[1] * c];
      if (o.look?.light) for (const [a, b] of rim) rims.push([...out(a), ...out(b), z + THICK, o.look.light]);
      // (the ground by its edge is darker, right against it)
      const sheet = shadeSheet(land, null, m[12], m[13], c, s, S.ox - WALK, S.oy - WALK, w, h, 0.4),
        over = bank && bankOf(land, S, m[12], m[13], c, s, sheet, bareAt, banks, !!o.look, o.look && o.kind === 'worn' ? LET_IN : 0);
      banked.push((x, y) => {
        const u = (x - m[12]) * c + (y - m[13]) * s,
          v = (y - m[13]) * c - (x - m[12]) * s;
        return Math.max(over ? over(u, v) : 0, onFloor(S, u, v) ? z + THICK - land.heightAt(x, y) : 0);
      });
      later(sheet, done('about', { f: bare(f), S: flat(S), seed, n, tracks: !(o.look || made), trodden: !made, tint, bares: field, rise: over ? over.rise : null }));
      continue;
    }
    const f = footprint(shape, scale, Math.max(shape.box[2] * scale, o.sunk || 0), made ? REACH + 8 : 46, 1);
    if (f) later(shadeSheet(land, null, m[12], m[13], c, s, f.x0, f.y0, f.w, f.h, 0.5), done('foot', { f: bare(f), wide: made ? 0 : 20, n, tint }));
  }
  await Promise.all(pictures);
  for (const mesh of await Promise.all(floors)) root.add(mesh);
  const cables = cablesOf(land, land.seed || 1, banked);
  if (cables.length) root.add(...cables);
  land.cables = cables;
  if (rims.length) root.add(rimsOf(rims));
  if (banks.idx.length) root.add(banksMesh(land, banks, await ground));
  root.add(sheetOf(sheets, 'SfLandShade'));
  root.name = 'SfLandFloors';
  return root;
}

const FOUR = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5]
];
// The dark at the foot of the map's own larger things (`list`: land.things.list), one picture for each kind of them.
export async function shadeThings(land, list, wanted) {
  const sheets = [],
    pictures = [],
    kinds = new Map();
  for (const o of list) {
    if (!o.shape || o.far || !wanted(o)) continue;
    if (!kinds.has(o.shape)) kinds.set(o.shape, []);
    kinds.get(o.shape).push(o);
  }
  for (const [shape, all] of kinds) {
    const b = shape.box,
      size = Math.max(b[3] - b[0], b[4] - b[1]) * all[0].scale;
    // (what is all but flat shades nothing)
    if (!(size > 6) || b[5] * all[0].scale < 3) continue;
    const per = Math.min(1.5, 200 / (size + 40)),
      f = footprint(shape, all[0].scale, 0, clamp(size * 0.3, 7, 20), per);
    if (!f) continue;
    const mine = [],
      w = f.w / per,
      h = f.h / per;
    all.forEach(o => {
      const k = all[0].scale,
        cx = (f.x0 + w / 2) / k,
        cy = (f.y0 + h / 2) / k,
        e = o.m,
        x = e[0] * cx + e[4] * cy + e[12],
        y = e[1] * cx + e[5] * cy + e[13],
        N = land.normalAt(x, y, {}),
        a = [e[0], e[1]],
        l = Math.hypot(...a) || 1,
        ux = a[0] / l,
        uy = a[1] / l,
        r = o.scale / k;
      // (flat on the ground, along its slope)
      const up = (X, Y) => -(N.x * X + N.y * Y) / Math.max(0.3, N.z);
      const z = land.groundAt(x, y) + 0.6,
        pos = [];
      for (const [i, j] of FOUR) {
        const X = i * ux * w * r - j * uy * h * r,
          Y = i * uy * w * r + j * ux * h * r;
        pos.push(x + X, y + Y, z + up(X, Y));
      }
      mine.push({ map: null, pos, uv: [0, 0, 1, 0, 1, 1, 0, 1], idx: [0, 1, 2, 0, 2, 3] });
    });
    sheets.push(...mine);
    pictures.push(done('foot', { f: bare(f), wide: 12 * per, n: kinds.size, tint: [0.84, 0.8, 0.74] }).then(map => mine.forEach(q => (q.map = map))));
  }
  await Promise.all(pictures);
  return sheetOf(sheets, 'SfLandFeet');
}
