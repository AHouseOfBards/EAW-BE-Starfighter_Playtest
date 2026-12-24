// What the raid's buildings stand on, as it looks (sflandraid.js has where: land.footings): a laid floor of slabs with a
// straight, slightly broken edge that follows the building's own foot, worn and stained, with the marks of what drives in
// and out; and the dark at the foot of every building, gun and larger thing, where its walls keep the sky's light off the
// ground. All of it is made here, from the shape of each: nothing is read from a file but the colour of the map's ground.
// Only a page that draws has any.
import * as THREE from 'three';
import { boltLights, lighting, programSources } from '../model.js';
import { loadTextureCanvas } from '../dds.js';

const SLAB = 26, // a slab's side (units; an X-wing is 18 long)
  ROOM = 15, // how far past the building's foot there is floor at least
  THICK = 1.5, // how high the floor stands over the ground
  DEEP = 9, // and how far its sides go down
  REACH = 26, // how far from a floor's edge or a gun's foot the ground is darker
  LOW = 7, // what is no higher than this over the ground is its foot
  DOTS = 1300, // a floor's picture is no wider than this
  LIP = 8; // the rows of it for its sides
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

function randoms(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth noise from -1 to 1 off a table, which repeats every 256 of it.
const TABLE = new Float32Array(65536);
{
  const r = randoms(77);
  for (let i = 0; i < 65536; i++) TABLE[i] = r() * 2 - 1;
}
function rough(x, y) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    fx = x - ix,
    fy = y - iy,
    u = fx * fx * (3 - 2 * fx),
    v = fy * fy * (3 - 2 * fy),
    a = (iy & 255) << 8,
    b = ((iy + 1) & 255) << 8,
    c = ix & 255,
    d = (ix + 1) & 255;
  return (TABLE[a + c] * (1 - u) + TABLE[a + d] * u) * (1 - v) + (TABLE[b + c] * (1 - u) + TABLE[b + d] * u) * v;
}

// A field of numbers `w` by `h`, spread out by `r` dots each way, three times over (nearly a bell curve).
function spread(F, w, h, r) {
  let a = Float32Array.from(F),
    b = new Float32Array(F.length);
  r = Math.max(1, Math.round(r / 1.7));
  const line = (from, to, at, step, n) => {
    let s = 0;
    for (let i = -r; i <= r; i++) s += i >= 0 && i < n ? from[at + i * step] : 0;
    for (let i = 0; i < n; i++) {
      to[at + i * step] = s / (2 * r + 1);
      s += (i + r + 1 < n ? from[at + (i + r + 1) * step] : 0) - (i - r >= 0 ? from[at + (i - r) * step] : 0);
    }
  };
  for (let k = 0; k < 3; k++) {
    for (let y = 0; y < h; y++) line(a, b, y * w, 1, w);
    for (let x = 0; x < w; x++) line(b, a, x, w, h);
  }
  return a;
}

// The foot of `shape` (collmesh.js) at `scale` seen from above: `low`, the parts of it at the ground and what they shut in,
// and `all`, everything there is over it, as fields of 0 and 1 with `per` dots a unit and `edge` units to spare all round.
function footprint(shape, scale, floor, edge, per) {
  const { T } = shape;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  const tris = [];
  for (let i = 0; i < T.length; i += 9) {
    const t = [];
    for (let k = 0; k < 9; k++) t.push(T[i + k] * scale);
    const foot = Math.min(t[2], t[5], t[8]) < floor + LOW;
    // (a sheet that lies flat on the ground stands on nothing and shades nothing)
    if (Math.max(t[2], t[5], t[8]) < floor + 2) continue;
    tris.push([t, foot]);
    if (!foot) continue;
    for (let k = 0; k < 9; k += 3) {
      x0 = Math.min(x0, t[k]);
      x1 = Math.max(x1, t[k]);
      y0 = Math.min(y0, t[k + 1]);
      y1 = Math.max(y1, t[k + 1]);
    }
  }
  if (!(x1 > x0)) return null;
  x0 -= edge;
  y0 -= edge;
  x1 += edge;
  y1 += edge;
  const w = Math.ceil((x1 - x0) * per),
    h = Math.ceil((y1 - y0) * per),
    low = new Uint8Array(w * h),
    all = new Uint8Array(w * h);
  const dot = (F, x, y) => {
    const i = Math.round(x),
      j = Math.round(y);
    if (i >= 0 && j >= 0 && i < w && j < h) F[j * w + i] = 1;
  };
  const fill = (F, p) => {
    // (its edges too: a wall seen from above is a line)
    for (let k = 0; k < 3; k++) {
      const [ax, ay] = p[k],
        [bx, by] = p[(k + 1) % 3],
        n = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))));
      if (n > 4 * (w + h)) return;
      for (let i = 0; i <= n; i++) dot(F, ax + ((bx - ax) * i) / n, ay + ((by - ay) * i) / n);
    }
    const lo = Math.max(0, Math.ceil(Math.min(p[0][1], p[1][1], p[2][1]))),
      hi = Math.min(h - 1, Math.floor(Math.max(p[0][1], p[1][1], p[2][1])));
    for (let y = lo; y <= hi; y++) {
      let a = Infinity,
        b = -Infinity;
      for (let k = 0; k < 3; k++) {
        const [ax, ay] = p[k],
          [bx, by] = p[(k + 1) % 3];
        if (ay === by || y < Math.min(ay, by) || y > Math.max(ay, by)) continue;
        const x = ax + ((bx - ax) * (y - ay)) / (by - ay);
        a = Math.min(a, x);
        b = Math.max(b, x);
      }
      for (let x = Math.max(0, Math.ceil(a)); x <= Math.min(w - 1, Math.floor(b)); x++) F[y * w + x] = 1;
    }
  };
  for (const [t, foot] of tris) {
    const p = [0, 3, 6].map(k => [(t[k] - x0) * per, (t[k + 1] - y0) * per]);
    fill(all, p);
    // (of a tall wall only what is near the ground counts, which is the same line; of a wide slope only its lower end)
    if (foot && Math.max(t[2], t[5], t[8]) < floor + LOW * 4) fill(low, p);
    else if (foot) {
      const cut = [];
      for (let k = 0; k < 3; k++) {
        const a = t.slice(k * 3, k * 3 + 3),
          b = t.slice(((k + 1) % 3) * 3, ((k + 1) % 3) * 3 + 3),
          top = floor + LOW;
        if (a[2] <= top) cut.push(a);
        if (a[2] <= top !== b[2] <= top) {
          const q = (top - a[2]) / (b[2] - a[2]);
          cut.push([a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]);
        }
      }
      const c = cut.map(q => [(q[0] - x0) * per, (q[1] - y0) * per]);
      for (let k = 1; k + 1 < c.length; k++) fill(low, [c[0], c[k], c[k + 1]]);
    }
  }
  // what the walls shut in is part of it
  const out = new Uint8Array(w * h),
    todo = [];
  const open = i => {
    if (!low[i] && !out[i]) (out[i] = 1), todo.push(i);
  };
  for (let x = 0; x < w; x++) open(x), open((h - 1) * w + x);
  for (let y = 0; y < h; y++) open(y * w), open(y * w + w - 1);
  while (todo.length) {
    const i = todo.pop(),
      x = i % w;
    if (x > 0) open(i - 1);
    if (x < w - 1) open(i + 1);
    if (i >= w) open(i - w);
    if (i < w * (h - 1)) open(i + w);
  }
  for (let i = 0; i < w * h; i++) if (!out[i]) low[i] = 1;
  return { low, all, w, h, x0, y0, per };
}

// How much darker each dot is for what stands by it: strongest right at the foot and in corners, less far out under what
// hangs over.
function shadeOf(f) {
  const near = spread(f.low, f.w, f.h, 3.2 * f.per),
    wide = spread(f.low, f.w, f.h, 13 * f.per),
    over = spread(f.all, f.w, f.h, 5 * f.per),
    out = new Float32Array(near.length);
  for (let i = 0; i < out.length; i++) out[i] = 1 - (1 - 0.62 * Math.min(1, near[i] * 1.25)) * (1 - 0.42 * wide[i]) * (1 - 0.34 * over[i]);
  return out;
}

const FIELD = [
  [0, 0],
  [1, 0],
  [0, 1],
  [1, 1]
];
// Which slabs a floor for footprint `f` has: a grid of them over it, no hole or notch a slab wide left in its outline.
function slabsOf(f) {
  // (it was poured in fields of two by two: its outline has no smaller step)
  const nx = 2 * Math.ceil(f.w / f.per / SLAB / 2) + 2,
    ny = 2 * Math.ceil(f.h / f.per / SLAB / 2) + 2,
    ox = f.x0 + (f.w / f.per - nx * SLAB) / 2,
    oy = f.y0 + (f.h / f.per - ny * SLAB) / 2;
  let on = new Uint8Array(nx * ny);
  for (let y = 0; y < f.h; y += 2)
    for (let x = 0; x < f.w; x += 2) {
      if (!f.low[y * f.w + x]) continue;
      const u = f.x0 + x / f.per - ox,
        v = f.y0 + y / f.per - oy;
      for (let j = Math.floor((v - ROOM) / SLAB); j <= Math.floor((v + ROOM) / SLAB); j++) for (let i = Math.floor((u - ROOM) / SLAB); i <= Math.floor((u + ROOM) / SLAB); i++) if (i >= 0 && j >= 0 && i < nx && j < ny) for (const [a, b] of FIELD) on[(j - (j % 2) + b) * nx + i - (i % 2) + a] = 1;
    }
  const is = (i, j) => i >= 0 && j >= 0 && i < nx && j < ny && !!on[j * nx + i];
  for (let more = true; more; ) {
    more = false;
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        if (is(i, j)) continue;
        const n = is(i - 1, j) + is(i + 1, j) + is(i, j - 1) + is(i, j + 1);
        if (n > 2 || (is(i - 1, j) && is(i + 1, j)) || (is(i, j - 1) && is(i, j + 1))) (on[j * nx + i] = 1), (more = true);
      }
  }
  return { nx, ny, ox, oy, is };
}

// The floor's mesh in the building's own axes, and the outline it ended up with (for its picture's edge).
function slabMesh(s, rnd, uv) {
  const pos = [],
    nor = [],
    tex = [],
    idx = [];
  const add = (x, y, z, n, lip) => {
    pos.push(x, y, z);
    nor.push(...n);
    tex.push(...(lip ? uv(null, lip) : uv(x, y)));
    return pos.length / 3 - 1;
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
          cut = open[k] && before && rnd() < 0.5 ? 2 + 5 * rnd() : 0;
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
        const chip = rnd() < 0.2 ? 5 + rnd() * 14 : -9;
        for (let d = 3; d < SLAB - 2; d += 2 + rnd() * 2.6) {
          if (d < from) continue;
          const deep = Math.abs(d - chip) < 1.9 ? 0.9 + 1.3 * rnd() : 0.22 * rnd();
          ring.push([a[0] + dx * d + In[k][0] * deep, a[1] + dy * d + In[k][1] * deep, true]);
        }
      }
      const mid = add(x + SLAB / 2, y + SLAB / 2, THICK, [0, 0, 1]),
        first = pos.length / 3;
      for (const p of ring) add(p[0], p[1], THICK, [0, 0, 1]);
      for (let k = 0; k < ring.length; k++) idx.push(mid, first + k, first + ((k + 1) % ring.length));
      for (let k = 0; k < ring.length; k++) {
        if (!ring[k][2]) continue;
        const a = ring[k],
          b = ring[(k + 1) % ring.length],
          l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1,
          n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l, 0],
          q = [add(a[0], a[1], THICK, n, 1), add(b[0], b[1], THICK, n, 1), add(b[0], b[1], -DEEP, n, 2), add(a[0], a[1], -DEEP, n, 2)];
        idx.push(q[0], q[3], q[2], q[0], q[2], q[1]);
      }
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

// Marks on the floor as a field, 1 where it is clean: the tracks from the building's front (its -y) out over the edge,
// others across, oil, and cracks.
function marksOf(f, W, H, per, ox, oy, rnd) {
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, W, H);
  g.scale(per, per);
  g.translate(-ox, -oy);
  const x0 = f.x0,
    x1 = f.x0 + f.w / f.per,
    y0 = f.y0,
    y1 = f.y0 + f.h / f.per,
    cx = (x0 + x1) / 2,
    cy = (y0 + y1) / 2;
  g.lineCap = 'butt';
  const track = (points, dark) => {
    for (const side of [-7, 7])
      for (const [wide, k] of [
        [5.4, 0.5],
        [3.8, 0.6]
      ]) {
        g.strokeStyle = `rgba(0,0,0,${dark * k})`;
        g.lineWidth = wide;
        g.beginPath();
        points.forEach(([x, y], i) => {
          const [px, py] = points[Math.max(0, i - 1)],
            [qx, qy] = points[Math.min(points.length - 1, i + 1)],
            l = Math.hypot(qx - px, qy - py) || 1,
            a = x - ((qy - py) / l) * side,
            b = y + ((qx - px) / l) * side;
          i ? g.lineTo(a, b) : g.moveTo(a, b);
        });
        g.stroke();
      }
  };
  const curve = (ax, ay, bx, by, cx2, cy2) => Array.from({ length: 25 }, (_, i) => i / 24).map(t => [(1 - t) ** 2 * ax + 2 * t * (1 - t) * bx + t * t * cx2, (1 - t) ** 2 * ay + 2 * t * (1 - t) * by + t * t * cy2]);
  for (let i = 0; i < 4; i++) {
    const at = cx + (rnd() - 0.5) * (x1 - x0) * 0.3,
      to = at + (rnd() - 0.5) * 90;
    track(curve(at, cy, at, y0 + 30, to, y0 - 60), 0.3 + 0.16 * rnd());
  }
  for (const s of [-1, 1]) track(curve(cx + (rnd() - 0.5) * 50, y0 + 14, cx + s * (x1 - x0) * 0.42, y0 + 8, cx + s * ((x1 - x0) / 2 - 14), cy + (rnd() - 0.2) * 60), 0.26);
  // oil, in the lee of the walls and where things stop
  for (let i = 0; i < 26; i++) {
    const x = x0 + rnd() * (x1 - x0),
      y = y0 + rnd() * (y1 - y0),
      r = 1.5 + 7 * rnd() ** 2;
    for (let k = 0; k < 5; k++) {
      g.fillStyle = `rgba(0,0,0,${0.05 + 0.07 * rnd()})`;
      g.beginPath();
      g.ellipse(x + (rnd() - 0.5) * r, y + (rnd() - 0.5) * r, r * (0.4 + 0.6 * rnd()), r * (0.3 + 0.5 * rnd()), rnd() * 3, 0, 7);
      g.fill();
    }
  }
  for (let i = 0; i < 15; i++) {
    let x = x0 + rnd() * (x1 - x0),
      y = y0 + rnd() * (y1 - y0),
      a = rnd() * 6.3;
    g.strokeStyle = 'rgba(0,0,0,0.5)';
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(x, y);
    for (let k = 0; k < 6 + rnd() * 9; k++) {
      a += (rnd() - 0.5) * 1.3;
      x += Math.cos(a) * 3.2;
      y += Math.sin(a) * 3.2;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  const px = g.getImageData(0, 0, W, H).data,
    out = new Float32Array(W * H);
  for (let i = 0; i < out.length; i++) out[i] = px[i * 4] / 255;
  return out;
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

// A floor for footprint `f` in the colours `stone` and `soil`: { mesh, x0, y0, w, h, per, mask } (the last its outline).
function floorOf(f, stone, soil, seed) {
  const rnd = randoms(seed),
    s = slabsOf(f),
    wide = s.nx * SLAB,
    long = s.ny * SLAB,
    per = Math.min(3, DOTS / Math.max(wide, long)),
    W = Math.ceil(wide * per),
    H = Math.ceil(long * per),
    tall = H + LIP,
    geo = slabMesh(s, rnd, (x, y) => (x === null ? [0.5, (H + (y === 1 ? LIP * 0.45 : LIP * 0.8)) / tall] : [((x - s.ox) * per) / W, ((y - s.oy) * per) / tall])),
    marks = marksOf(f, W, H, per, s.ox, s.oy, rnd),
    shade = shadeOf(f),
    data = new Uint8Array(W * tall * 4),
    high = new Float32Array(W * H),
    // (how far a dot is from the floor's own edge, near enough: by which of the slabs about its own there are)
    edgeAt = (i, j, u, v) => {
      let d = 99;
      if (!s.is(i - 1, j)) d = Math.min(d, u);
      if (!s.is(i + 1, j)) d = Math.min(d, SLAB - u);
      if (!s.is(i, j - 1)) d = Math.min(d, v);
      if (!s.is(i, j + 1)) d = Math.min(d, SLAB - v);
      return d;
    };
  const tone = new Float32Array(s.nx * s.ny).map(() => 1 + (rnd() - 0.5) * 0.17 - (rnd() < 0.08 ? 0.13 : 0));
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        X = x / per,
        Y = y / per,
        i = Math.min(s.nx - 1, Math.floor(X / SLAB)),
        j = Math.min(s.ny - 1, Math.floor(Y / SLAB)),
        u = X - i * SLAB,
        v = Y - j * SLAB,
        joint = Math.min(u, v, SLAB - u, SLAB - v),
        edge = s.is(i, j) ? edgeAt(i, j, u, v) : 0,
        blot = rough(X / 46 + 9, Y / 46),
        mottle = rough(X / 9, Y / 9 + 31),
        grain = rough(X * 2.3, Y * 2.3) + 0.6 * rough(x * 0.77, y * 0.77),
        grit = rough(X * 0.55 + 70, Y * 0.55);
      let k = tone[j * s.nx + i] * (1 + 0.1 * blot + 0.07 * mottle + 0.06 * grain + 0.05 * grit);
      // rain runs dirt into the joints, and their edges are chipped
      const gap = 0.42 + 0.3 * Math.max(0, grit),
        lines = joint < gap ? 0.42 : joint < 2.6 ? 0.88 + 0.045 * joint : 1;
      k *= lines * (1 - (1 - marks[p]) * (0.75 + 0.5 * mottle));
      // soil trodden and blown in over its edge, and into the joints there
      const dust = clamp((9 + 9 * rough(X / 13, Y / 13 + 5) + 3 * grit - edge) / 9, 0, 1) * 0.72 + (joint < gap + 0.5 ? 0.25 : 0) + clamp(blot * 1.4 + mottle * 0.5 - 0.55, 0, 0.35);
      const fx = Math.floor((X + s.ox - f.x0) * f.per),
        fy = Math.floor((Y + s.oy - f.y0) * f.per),
        dark = fx >= 0 && fy >= 0 && fx < f.w && fy < f.h ? shade[fy * f.w + fx] : 0,
        q = p * 4,
        d = Math.min(0.85, dust);
      for (let c = 0; c < 3; c++) data[q + c] = clamp((stone[c] * k * (1 - d) + soil[c] * (0.92 + 0.16 * mottle + 0.1 * grain) * d) * (1 - dark) * 255, 0, 255);
      data[q + 3] = 255;
      high[p] = (joint < gap ? -0.55 : joint < 1 ? -0.12 : 0) + 0.1 * grain + 0.12 * grit;
    }
  for (let y = H; y < tall; y++)
    for (let x = 0; x < W; x++) {
      const q = (y * W + x) * 4,
        k = y - H < LIP * 0.6 ? 0.5 : 0.16;
      for (let c = 0; c < 3; c++) data[q + c] = stone[c] * k * 255;
      data[q + 3] = 255;
    }
  const bump = new Uint8Array(W * tall * 4);
  for (let y = 0; y < tall; y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        q = p * 4,
        on = x > 0 && y > 0 && x < W - 1 && y < H - 1,
        dx = on ? (high[p - 1] - high[p + 1]) * per * 0.42 : 0,
        dy = on ? (high[p - W] - high[p + W]) * per * 0.42 : 0,
        l = Math.hypot(dx, dy, 1);
      bump[q] = 128 + (127 * dx) / l;
      bump[q + 1] = 128 + (127 * dy) / l;
      bump[q + 2] = 128 + 127 / l;
      bump[q + 3] = 38;
    }
  return { s, mesh: new THREE.Mesh(geo, lit(pictureFrom(data, W, tall), pictureFrom(bump, W, tall))) };
}

// The dark on the ground about something, `dark` of 0 to 1 over a field: a picture that takes light off what is under it.
const shadeMaterial = map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
function shadePicture(dark, w, h) {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // (nothing at its own border, whatever is there)
    const x = i % w,
      y = (i / w) | 0,
      e = Math.min(x, y, w - 1 - x, h - 1 - y) / (0.06 * Math.min(w, h)),
      v = clamp(dark[i] * Math.min(1, e), 0, 1) * 255;
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  return pictureFrom(data, w, h);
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
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  const m = new THREE.Mesh(g, shadeMaterial(map));
  m.matrixAutoUpdate = false;
  m.renderOrder = 1;
  return m;
}

// The mean colour of ground layer `l`, as it is lit.
async function colourOf(l) {
  const cv = l?.texture && (await loadTextureCanvas(l.texture).catch(() => null));
  if (!cv?.width) return null;
  const small = document.createElement('canvas');
  small.width = small.height = 16;
  const g = small.getContext('2d', { willReadFrequently: true });
  g.drawImage(cv, 0, 0, 16, 16);
  const px = g.getImageData(0, 0, 16, 16).data,
    sum = [0, 0, 0];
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
  const m = new THREE.Mesh(g, lit(pictureFrom(new Uint8Array([34, 33, 32, 255]), 1, 1), pictureFrom(new Uint8Array([128, 128, 255, 70]), 1, 1)));
  m.matrixAutoUpdate = false;
  return m;
}

// Everything of it for `land`, to go in its scene.
export async function layFloors(land) {
  const root = new THREE.Group();
  root.name = 'SfLandFloors';
  const t = land.source.terrain,
    B = land.beyond,
    layer = cell => t.layers[t.layerIndex[cell]],
    [floor, soil] = B?.floors ? await Promise.all([colourOf(layer(B.floors.floor)), colourOf(layer(B.floors.worn))]) : [];
  const dirt = soil || [0.34, 0.3, 0.25],
    own = floor || [0.42, 0.42, 0.41],
    grey = own[0] * 0.3 + own[1] * 0.5 + own[2] * 0.2,
    // (concrete, with some of the map's own colour in it, never as dark as rock nor as bright as snow)
    level = clamp(grey, 0.34, 0.5),
    stone = own.map(v => level * (0.6 + (0.4 * v) / Math.max(0.05, grey)));
  let n = 0;
  for (const o of land.footings || []) {
    const { m, shape } = o,
      scale = Math.hypot(m[0], m[1]),
      c = m[0] / scale,
      s = m[1] / scale,
      z = land.heightAt(m[12], m[13]),
      foot = o.sunk || 0,
      base = shape.box[2] * scale > foot ? shape.box[2] * scale : foot;
    n++;
    const slab = o.kind === 'floor' && !land.city && !B?.made(land.grid.cellAt(m[12], m[13]));
    const f = footprint(shape, scale, base, slab ? 40 : REACH + 8, 1);
    if (!f) continue;
    if (slab) {
      const { mesh, s: S } = floorOf(f, stone, dirt, 1000 + n * 7919);
      mesh.matrixAutoUpdate = false;
      mesh.matrix.set(c, -s, 0, m[12], s, c, 0, m[13], 0, 0, 1, z, 0, 0, 0, 1);
      mesh.userData.floor = true;
      root.add(mesh);
      // (the ground by its edge is darker, right against it)
      const w = S.nx * SLAB + 2 * REACH,
        h = S.ny * SLAB + 2 * REACH,
        F = new Float32Array(w * h);
      for (let j = 0; j < S.ny * SLAB; j++) for (let i = 0; i < S.nx * SLAB; i++) if (S.is(Math.floor(i / SLAB), Math.floor(j / SLAB))) F[(j + REACH) * w + i + REACH] = 1;
      const near = spread(F, w, h, 2.6),
        far = spread(F, w, h, 9),
        // (and none under the floor: from far off the depths of the two are one, and the floor would be black with it)
        D = near.map((v, i) => (F[i] && v > 0.8 ? 0 : 1 - (1 - 0.72 * v) * (1 - 0.34 * far[i])));
      root.add(shadeSheet(land, shadePicture(D, w, h), m[12], m[13], c, s, S.ox - REACH, S.oy - REACH, w, h, 0.4));
    } else root.add(shadeSheet(land, shadePicture(shadeOf(f), f.w, f.h), m[12], m[13], c, s, f.x0, f.y0, f.w, f.h, 0.5));
  }
  const cables = cablesOf(land, land.seed || 1);
  if (cables) root.add(cables);
  return root;
}

// The dark at the foot of the map's own larger things (`list`: land.things.list), one picture for each kind of them.
export function shadeThings(land, list, wanted) {
  const root = new THREE.Group(),
    kinds = new Map();
  root.name = 'SfLandFeet';
  for (const o of list) {
    if (!o.shape || o.far || !wanted(o)) continue;
    if (!kinds.has(o.shape)) kinds.set(o.shape, []);
    kinds.get(o.shape).push(o);
  }
  const quad = new THREE.PlaneGeometry(1, 1);
  for (const [shape, all] of kinds) {
    const b = shape.box,
      size = Math.max(b[3] - b[0], b[4] - b[1]) * all[0].scale;
    if (!(size > 6)) continue;
    const per = Math.min(1.5, 200 / (size + 40)),
      f = footprint(shape, all[0].scale, 0, clamp(size * 0.3, 7, 20), per);
    if (!f) continue;
    const im = new THREE.InstancedMesh(quad, shadeMaterial(shadePicture(shadeOf(f), f.w, f.h)), all.length),
      q = new THREE.Matrix4(),
      w = f.w / per,
      h = f.h / per;
    all.forEach((o, i) => {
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
      q.set(ux * w * r, -uy * h * r, 0, x, uy * w * r, ux * h * r, 0, y, up(ux, uy) * w * r, up(-uy, ux) * h * r, 1, land.heightAt(x, y) + 0.6, 0, 0, 0, 1);
      im.setMatrixAt(i, q);
    });
    im.computeBoundingSphere();
    im.matrixAutoUpdate = false;
    im.renderOrder = 1;
    root.add(im);
  }
  return root;
}
