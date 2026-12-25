// What the raid's buildings stand on, as it looks (sflandraid.js has where: land.footings): a laid floor of slabs with a
// straight, slightly broken edge that follows the building's own foot, worn and stained, with the marks of what drives in
// and out; and the dark at the foot of every building, gun and larger thing, where its walls keep the sky's light off the
// ground. All of it is made here, from the shape of each: nothing is read from a file but the colour of the map's ground.
// Only a page that draws has any.
import * as THREE from 'three';
import { boltLights, lighting, programSources } from '../model.js';
import { cornerOf, footprint, ROUND, SLAB, THICK } from './sflandslab.js';
import { DEEP, LIP, PAD, WALK, randoms } from './sflandfloorwork.js';
import { smallsOf, work } from './sflandtex.js';
import { WORK } from './sflandtexwork.js';

const REACH = 26, // how far from a gun's foot the ground is darker
  DOTS = 1300; // a floor's picture is no wider than this
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// The pictures are made off the page's thread (sflandfloorwork.js), or here where that cannot be.
const done = async (what, job) => (await work(what, job)) || WORK[what](job);
// (a floor and a foot as they can be sent there)
const flat = S => ({ nx: S.nx, ny: S.ny, ox: S.ox, oy: S.oy, round: S.round, on: Uint8Array.from({ length: S.nx * S.ny }, (_, k) => +S.is(k % S.nx, (k / S.nx) | 0)) }),
  bare = ({ low, all, w, h, x0, y0, per }) => ({ low, all, w, h, x0, y0, per });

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
      n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0],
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
          cut = plates ? 0 : open[k] && before && rnd() < 0.5 ? 1.5 + 2.5 * rnd() : 0;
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

function pictureFrom(data, w, h) {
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
function lit(map, normalMap) {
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
async function floorOf({ f, S: s }, stone, soil, seed, look = null, rim = null) {
  const rnd = randoms(seed),
    wide = s.nx * SLAB,
    long = s.ny * SLAB,
    per = Math.min(3, DOTS / Math.max(wide, long)),
    W = Math.ceil(wide * per),
    H = Math.ceil(long * per),
    tall = H + LIP,
    geo = slabMesh(s, rnd, (x, y, d) => (x === null ? [((y * per) / W) % 1, (H + PAD + ((LIP - PAD - 1) * d) / DEEP) / tall] : [((x - s.ox) * per) / W, ((y - s.oy) * per) / tall]), !!look, rim),
    made = await done('floor', { f: bare(f), S: flat(s), W, H, per, tall, state: rnd.state(), stone, soil, seed, look: look && { color: look.color } });
  return new THREE.Mesh(geo, lit(pictureFrom(made.data, W, tall), pictureFrom(made.bump, W, tall)));
}

// The dark on the ground about something, `dark` of 0 to 1 over a field: a picture that takes light off what is under it.
const shadeMaterial = map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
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
  const m = new THREE.Mesh(g, shadeMaterial(pictureFrom(all, W, H)));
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

// Cables on the ground from the guns to what stands by them.
function cablesOf(land, seed) {
  const rnd = randoms(seed),
    parts = [];
  for (const o of land.stores || []) {
    if (!o.from) continue;
    for (let k = 0; k < 2; k++) {
      const [x, y] = o.from,
        l = Math.hypot(o.x - x, o.y - y),
        sx = -(o.y - y) / l,
        sy = (o.x - x) / l,
        bow = (rnd() - 0.5) * 34,
        turn = 1 + rnd() * 2,
        at = Array.from({ length: 14 }, (_, i) => {
          const t = i / 13,
            off = Math.sin(t * Math.PI) * bow + Math.sin(t * 6.28 * turn) * 3.5 + (k - 0.5) * 3,
            X = x + (o.x - x) * t + sx * off,
            Y = y + (o.y - y) * t + sy * off;
          return new THREE.Vector3(X, Y, land.heightAt(X, Y) + 0.5);
        });
      parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), 40, 0.75, 6));
    }
  }
  if (!parts.length) return null;
  const pos = [],
    nor = [],
    idx = [];
  for (const g of parts) {
    const n = pos.length / 3;
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    for (const i of g.index.array) idx.push(i + n);
  }
  return meshOf(pos, nor, idx, [34, 33, 32, 255], [128, 128, 255, 70]);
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

// Everything of it for `land`, to go in its scene.
export async function layFloors(land) {
  const root = new THREE.Group(),
    sheets = [],
    rims = [];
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
      ground = about.length ? [0, 1, 2].map(k => about.reduce((a, q) => a + q[k], 0) / about.length) : dirt,
      // (as green as the least green of it: what makes earth of grass makes earth purple)
      green = clamp((Math.min(...(about.length ? about : [ground]).map(q => q[1] / Math.max(0.02, q[0], q[2]))) - 1) * 6, 0, 1),
      bright = (ground[0] + ground[1] + ground[2]) / Math.max(0.05, dirt[0] + dirt[1] + dirt[2]),
      worn = ground.map((v, k) => 0.74 * (v + (dirt[k] * bright - v) * (0.15 + 0.7 * green))),
      tint = worn.map((v, k) => clamp(v / Math.max(0.02, ground[k]), 0.42, 1)),
      earth = ground.map((v, k) => v * tint[k]),
      made = land.city || B?.made(land.grid.cellAt(m[12], m[13]));
    if (o.slab) {
      const { f, S } = o.slab,
        seed = 1000 + n * 7919,
        rim = [],
        soon = floorOf(o.slab, stone, earth, seed, o.look, rim);
      floors.push(
        soon.then(mesh => {
          mesh.matrixAutoUpdate = false;
          mesh.matrix.set(c, -s, 0, m[12], s, c, 0, m[13], 0, 0, 1, z, 0, 0, 0, 1);
          mesh.userData.floor = true;
          return mesh;
        })
      );
      const out = p => [m[12] + p[0] * c - p[1] * s, m[13] + p[0] * s + p[1] * c];
      if (o.look?.light) for (const [a, b] of rim) rims.push([...out(a), ...out(b), z + THICK, o.look.light]);
      // (the ground by its edge is darker, right against it)
      const w = S.nx * SLAB + 2 * WALK,
        h = S.ny * SLAB + 2 * WALK;
      later(shadeSheet(land, null, m[12], m[13], c, s, S.ox - WALK, S.oy - WALK, w, h, 0.4), done('about', { f: bare(f), S: flat(S), seed, n, tracks: !o.look, tint }));
      continue;
    }
    const f = footprint(shape, scale, Math.max(shape.box[2] * scale, o.sunk || 0), made ? REACH + 8 : 46, 1);
    if (f) later(shadeSheet(land, null, m[12], m[13], c, s, f.x0, f.y0, f.w, f.h, 0.5), done('foot', { f: bare(f), wide: made ? 0 : 20, n, tint }));
  }
  await Promise.all(pictures);
  for (const mesh of await Promise.all(floors)) root.add(mesh);
  const cables = cablesOf(land, land.seed || 1);
  if (cables) root.add(cables);
  if (rims.length) root.add(rimsOf(rims));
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
