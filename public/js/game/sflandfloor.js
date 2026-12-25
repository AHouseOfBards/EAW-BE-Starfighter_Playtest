// What the raid's buildings stand on, as it looks (sflandraid.js has where: land.footings): a laid floor of slabs with a
// straight, slightly broken edge that follows the building's own foot, worn and stained, with the map's own ground drifted
// over that edge; and the dark at the foot of every building, gun and larger thing, where its walls keep the sky's light off the
// ground. All of it is made here, from the shape of each: nothing is read from a file but the colour of the map's ground.
// Only a page that draws has any.
import * as THREE from 'three';
import { boltLights, lighting, programSources } from '../model.js';
import { loadTextureCanvas } from '../dds.js';
import { noise } from './sfland.js';
import { cornerOf, footprint, onFloor, ROUND, SLAB, slabUnder, THICK } from './sflandslab.js';

const DEEP = 8, // how far a floor's sides go down (units), from its top
  REACH = 26, // how far from a gun's foot the ground is darker
  WALK = 84, // and how far from a floor it is trodden
  DOTS = 1300, // a floor's picture is no wider than this
  PAD = 4,
  LIP = 28; // the rows of it for its sides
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
export function rough(x, y) {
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


// How much darker each dot is for what stands by it: strongest right at the foot and in corners, less far out under what
// hangs over.
// (`vehicle`: one that hovers lets light in under it, so only what of it touches the ground counts as its foot)
function shadeOf(f, vehicle = false) {
  const many = F => F.reduce((n, v) => n + v, 0),
    touch = vehicle && f.touching(2),
    low = touch && many(touch) < 0.5 * many(f.low) ? touch : f.low;
  const near = spread(low, f.w, f.h, 3.2 * f.per),
    wide = spread(low, f.w, f.h, 13 * f.per),
    over = spread(f.all, f.w, f.h, 5 * f.per),
    out = new Float32Array(near.length);
  for (let i = 0; i < out.length; i++) out[i] = 1 - (1 - 0.62 * Math.min(1, near[i] * 1.25)) * (1 - 0.42 * wide[i]) * (1 - 0.34 * over[i]);
  return out;
}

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

// Marks on the floor as a field, 1 where it is clean: oil, and cracks.
// `soil`: for the ground outside instead, the ways trodden off it from the building's front (its -y), wide and soft.
function marksOf(f, W, H, per, ox, oy, rnd, soil = false) {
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
    for (const side of [-7, 7, 0])
      for (const [wide, k] of side
        ? [[7, 0.5], [4, 0.7]]
        : [[34, 0.3], [24, 0.35]]) {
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
  for (let i = 0; i < 4 && soil; i++) {
    const at = cx + (rnd() - 0.5) * (x1 - x0) * 0.3,
      to = at + (rnd() - 0.5) * 90;
    track(curve(at, cy, at, y0 + 30, to, y0 - 60), 2 * (0.3 + 0.16 * rnd()));
  }
  // oil, in the lee of the walls and where things stop
  for (let i = 0; i < 26 && !soil; i++) {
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
  for (let i = 0; i < 15 && !soil; i++) {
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

// The metal of a floor of `plates` at (x, y) from its middle: rings about the building, cut into long curved plates, each a
// little lighter or darker than the next. In `out`: how light, how far from its seam (units), and which way its sheen is.
function plateAt(x, y, seed, out) {
  const r = Math.hypot(x, y) + 9 * Math.sin(3 * Math.atan2(y, x) + seed),
    ring = Math.floor(r / 46),
    n = Math.max(3, Math.round(ring * 1.5) + 2),
    turn = (Math.atan2(y, x) / (2 * Math.PI) + 1 + ((ring * 0.37 + seed * 0.013) % 1)) * n,
    part = Math.floor(turn) % n,
    t = r / 46 - ring,
    u = turn - Math.floor(turn),
    id = TABLE[(ring * 131 + part * 17 + (seed & 1023)) & 65535];
  out.seam = Math.min(t * 46, (1 - t) * 46, (Math.min(u, 1 - u) * 2 * Math.PI * Math.max(8, r)) / n);
  out.k = 1 + 0.11 * id + 0.1 * (t - 0.5);
  out.blue = 0.5 + 0.5 * id;
  return out;
}

// A floor for footprint `f` in the colours `stone` and `soil`. `look`: a side's own (sflandbase.js OWN's `floor`), smooth
// plates of its colour and not poured concrete; the lines of its edge then go into `rim`.
function floorOf({ f, S: s }, stone, soil, seed, look = null, rim = null, drift = null, vehicle = false) {
  const rnd = randoms(seed),
    wide = s.nx * SLAB,
    long = s.ny * SLAB,
    per = Math.min(3, DOTS / Math.max(wide, long)),
    W = Math.ceil(wide * per),
    H = Math.ceil(long * per),
    tall = H + LIP,
    geo = slabMesh(s, rnd, (x, y, d) => (x === null ? [(y * per) / W, (H + PAD + ((LIP - PAD - 1) * d) / DEEP) / tall] : [((x - s.ox) * per) / W, ((y - s.oy) * per) / tall]), !!look, rim),
    marks = look ? null : marksOf(f, W, H, per, s.ox, s.oy, rnd),
    shade = shadeOf(f, vehicle),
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
  // How it was poured: by this floor's own way of it, and in larger fields where vehicles come and go, along its front.
  const way = Math.floor(rnd() * 4),
    apron = f.y0 - s.oy + 40 + 2 * SLAB,
    tones = new Map(),
    // (now and then one was broken out and poured anew, lighter; or has sunk full of oil)
    toneOf = id => {
      if (!tones.has(id)) {
        const r = rnd();
        tones.set(id, { k: (1 + (rnd() - 0.5) * 0.15) * (r < 0.07 ? 1.24 : r > 0.93 ? 0.8 : 1), warm: r < 0.07 ? 0 : (rnd() - 0.5) * 0.07, fresh: r < 0.07 });
      }
      return tones.get(id);
    },
    big = new Uint8Array(s.nx * s.ny).map(() => (rnd() < 0.42 ? 1 : 0)),
    B = 2 * SLAB;
  const pour = { u: 0, v: 0, w: SLAB, h: SLAB, id: 0 };
  const pourAt = (X, Y) => {
    let w = SLAB,
      h = SLAB,
      off = 0;
    const I = Math.floor(X / B),
      J = Math.floor(Y / B),
      row = Math.floor(Y / SLAB);
    if (Y < Math.floor(apron / B) * B) w = h = B;
    else if (way === 0) off = row % 2 ? SLAB / 2 : 0;
    else if (way === 1) (w = B), (off = row % 2 ? SLAB : 0);
    else if (way === 2 && big[(J * s.nx + I) % big.length]) w = h = B;
    else if (way === 3) (w = 1.5 * SLAB), (h = B), (off = J % 2 ? 0.75 * SLAB : 0);
    const i = Math.floor((X + off) / w),
      j = Math.floor(Y / h);
    pour.u = X + off - i * w;
    pour.v = Y - j * h;
    pour.w = w;
    pour.h = h;
    pour.id = (i + 1) * 4096 + j * 4 + (w > SLAB ? 1 : 0) + (h > SLAB ? 2 : 0);
    return pour;
  };
  // (`inner`: 0.5 at the floor's edge, 1 well inside; `line`: half as wide as a seam, never less than a dot)
  const plate = {},
    line = Math.max(0.5, 1.1 / per),
    inner = look ? spread(shapeOf(s, 0), wide, long, 6) : null,
    shadeAt = (X, Y) => {
      const fx = Math.floor((X + s.ox - f.x0) * f.per),
        fy = Math.floor((Y + s.oy - f.y0) * f.per);
      return fx >= 0 && fy >= 0 && fx < f.w && fy < f.h ? shade[fy * f.w + fx] : 0;
    };
  for (let y = 0; y < (look ? H : 0); y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        X = x / per,
        Y = y / per,
        P = plateAt(X - wide / 2, Y - long / 2, seed, plate),
        blot = rough(X / 60 + 9, Y / 60),
        k = P.k * (1 + 0.07 * blot + 0.02 * rough(X * 1.7, Y * 1.7)) * (1 - 0.42 * clamp(1.5 - P.seam / line, 0, 1)),
        // (a little of the ground blown in over its edge)
        d = clamp(0.8 + 0.5 * rough(X / 13, Y / 13 + 5) - 1.3 * inner[Math.floor(Y) * wide + Math.floor(X)], 0, 1) * 0.5,
        dark = shadeAt(X, Y),
        q = p * 4;
      for (let c = 0; c < 3; c++) data[q + c] = clamp((look.color[c] * k * (1 + (c === 2 ? 0.12 : c ? 0.02 : -0.08) * (P.blue - 0.5)) * (1 - d) + soil[c] * d) * (1 - dark) * 255, 0, 255);
      data[q + 3] = 255;
      high[p] = -0.4 * clamp(1.5 - P.seam / line, 0, 1);
    }
  for (let y = 0; y < (look ? 0 : H); y++)
    for (let x = 0; x < W; x++) {
      const p = y * W + x,
        X = x / per,
        Y = y / per,
        i = Math.min(s.nx - 1, Math.floor(X / SLAB)),
        j = Math.min(s.ny - 1, Math.floor(Y / SLAB)),
        u = X - i * SLAB,
        v = Y - j * SLAB,
        P = pourAt(X, Y),
        joint = Math.min(P.u, P.v, P.w - P.u, P.h - P.v),
        T = toneOf(P.id),
        edge = s.is(i, j) ? edgeAt(i, j, u, v) : 0,
        blot = rough(X / 46 + 9, Y / 46),
        mottle = rough(X / 9, Y / 9 + 31),
        grain = rough(X * 2.3, Y * 2.3) + 0.6 * rough(x * 0.77, y * 0.77),
        grit = rough(X * 0.55 + 70, Y * 0.55);
      let k = T.k * (1 + 0.1 * blot + 0.07 * mottle + 0.06 * grain + 0.05 * grit);
      // rain runs dirt into the joints, and their edges are chipped
      const gap = 0.42 + 0.3 * Math.max(0, grit),
        lines = joint < gap ? 0.42 : joint < 2.6 ? 0.88 + 0.045 * joint : 1;
      k *= lines * (1 - (1 - marks[p]) * (0.75 + 0.5 * mottle) * (T.fresh ? 0.4 : 1));
      // soil trodden and blown in over its edge, and into the joints there
      // (and thin all along where the ground is banked over it: `drift`, how far in that comes)
      const over = drift && edge < 34 ? drift(s.ox + X, s.oy + Y) : 0,
        thin = drift ? 0.85 * clamp((over + 8 + 5 * mottle - edge) / 9, 0, 1) : 0;
      const dust = thin + clamp((9 + 9 * rough(X / 13, Y / 13 + 5) + 3 * grit - edge) / 9, 0, 1) * 0.72 + (joint < gap + 0.5 ? 0.25 : 0) + clamp(blot * 1.4 + mottle * 0.5 - 0.55, 0, 0.35);
      const dark = shadeAt(X, Y),
        q = p * 4,
        d = Math.min(0.92, dust);
      for (let c = 0; c < 3; c++) data[q + c] = clamp((stone[c] * k * (1 + T.warm * (1 - c)) * (1 - d) + soil[c] * (0.92 + 0.16 * mottle + 0.1 * grain) * d) * (1 - dark) * 255, 0, 255);
      data[q + 3] = 255;
      high[p] = (joint < gap ? -0.55 : joint < 1 ? -0.12 : 0) + 0.1 * grain + 0.12 * grit;
    }
  // its sides: the raw face of the pour, worn at the top, wet and dirty towards the soil
  for (let y = H; y < tall; y++)
    for (let x = 0; x < W; x++) {
      const q = (y * W + x) * 4,
        d = (Math.max(0, y - H - PAD) * DEEP) / (LIP - PAD - 1),
        run = rough(x / per / 2.4 + 3, d * 0.35),
        k = (d < 0.35 ? 1.02 : 0.8 - 0.05 * d) * (1 + 0.16 * run + 0.1 * rough(x / per, d * 2)) * (Math.abs(d - 1.5) < 0.16 ? 0.8 : 1),
        e = clamp((d - 1.2 + 0.9 * run) / 2.6, 0, 0.8);
      for (let c = 0; c < 3; c++) data[q + c] = clamp((look ? look.color[c] * (d < 0.35 ? 1.3 : 0.72) * (1 - 0.4 * e) + soil[c] * 0.24 * e : stone[c] * k * (1 - e) + soil[c] * 0.6 * e) * 255, 0, 255);
      data[q + 3] = 255;
    }
  // (a side longer than the picture is wide goes on in it from its end back)
  const picture = data => {
    const t = pictureFrom(data, W, tall);
    t.wrapS = THREE.MirroredRepeatWrapping;
    return t;
  };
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
      bump[q + 3] = look ? 120 : 38; // (its gloss)
    }
  return new THREE.Mesh(geo, lit(picture(data), picture(bump)));
}

// The dark on the ground about something, `dark` of 0 to 1 over a field: a picture that takes light off what is under it.
const shadeMaterial = map => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
// (`trod`, 0 to 1 over the same field, colours it too: how much of each colour it leaves where it is 1, in `tint`)
function shadePicture(dark, w, h, trod = null, tint = null) {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    // (nothing at its own border, whatever is there)
    const x = i % w,
      y = (i / w) | 0,
      e = Math.min(1, Math.min(x, y, w - 1 - x, h - 1 - y) / (0.06 * Math.min(w, h)));
    for (let c = 0; c < 3; c++) data[i * 4 + c] = clamp((1 - (1 - dark[i]) * (trod ? 1 - trod[i] * (1 - tint[c]) : 1)) * e, 0, 1) * 255;
    data[i * 4 + 3] = 255;
  }
  return { data, w, h };
}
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
// Where the ground about a field `F` (1 where something stands) is trodden, 0 to 1: close to it, unevenly, and along the
// ways `tracks` that lead off it.
function troddenBy(F, w, h, wide, tracks, seed) {
  const near = spread(F, w, h, wide),
    far = tracks && spread(F, w, h, WALK * 0.8),
    out = new Float32Array(w * h);
  for (let i = 0; i < out.length; i++) {
    const x = (i % w) + seed * 31,
      y = ((i / w) | 0) + seed * 17,
      n = rough(x / 31, y / 31) + 0.55 * rough(x / 11, y / 11) + 0.25 * rough(x / 3.7, y / 3.7);
    let t = clamp(near[i] * 3 - 0.45 + 0.5 * n, 0, 1);
    if (tracks) t = Math.max(t, Math.min(1, 1.7 * (1 - tracks[i])) * clamp(far[i] * 4 - 0.12, 0, 1) * clamp(1 + 0.45 * n, 0.35, 1));
    out[i] = t;
  }
  return out;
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

// Cables on the ground from the guns to what stands by them, over a gun's floor and what is banked up against that (`banked`:
// how high those are over the ground at a place, a function for each floor).
function cablesOf(land, seed, banked) {
  const rnd = randoms(seed),
    parts = [],
    upAt = (x, y) => banked.reduce((n, f) => Math.max(n, f(x, y)), 0),
    // (at the edge of a floor it is as high as the floor a little before it, so it goes round that and not through it)
    top = (x, y) => land.heightAt(x, y) + [0, 1, 2, 3, 4].reduce((n, k) => Math.max(n, k ? upAt(x + (k < 3 ? 3 - 2 * k : 0) * 1.6, y + (k > 2 ? 7 - 2 * k : 0) * 1.6) : upAt(x, y)), 0);
  for (const o of land.stores || []) {
    if (!o.from) continue;
    for (let k = 0; k < 2; k++) {
      const [x, y] = o.from,
        l = Math.hypot(o.x - x, o.y - y),
        sx = -(o.y - y) / l,
        sy = (o.x - x) / l,
        bow = (rnd() - 0.5) * 34,
        turn = 1 + rnd() * 2,
        n = Math.max(14, Math.ceil(l / 2.5)),
        at = Array.from({ length: n }, (_, i) => {
          const t = i / (n - 1),
            off = Math.sin(t * Math.PI) * bow + Math.sin(t * 6.28 * turn) * 3.5 + (k - 0.5) * 3,
            X = x + (o.x - x) * t + sx * off,
            Y = y + (o.y - y) * t + sy * off;
          return new THREE.Vector3(X, Y, top(X, Y) + 0.5);
        });
      parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at), Math.max(40, n * 2), 0.75, 6));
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

// The floor of slabs `S` seen from above, a dot a unit and `room` units to spare all round: 1 where it is.
function shapeOf(S, room) {
  const w = S.nx * SLAB + 2 * room,
    F = new Float32Array(w * (S.ny * SLAB + 2 * room));
  for (let j = 0; j < S.ny * SLAB; j++) for (let i = 0; i < S.nx * SLAB; i++) if (onFloor(S, S.ox + i + 0.5, S.oy + j + 0.5)) F[(j + room) * w + i + room] = 1;
  return F;
}

const BANK = 34, // how far out it runs at most,
  OVER = 20, // and in over the floor
  FINE = 2;
// How much of the map's ground is banked up against a floor's edge at (X, Y), 0 to 1, in long drifts and small ones, and how
// high that stands there: well over the floor or well under its top, never just at it, where its edge would be all teeth.
// `bare`: how much of it lies open there, 0 on the map's own concrete. `plates`: it is lower against those, and never over
// them: their edge is smooth, and lit.
const muchAt = (X, Y, bare) => bare * clamp(0.5 + 0.7 * rough(X / 52, Y / 52 + 3) + 0.2 * rough(X / 21 + 7, Y / 21), 0, 1),
  topAt = (much, bare, plates) => {
    const low = THICK * bare * (0.3 + 0.8 * Math.min(much, 0.44)),
      over = clamp((much - 0.44) / 0.12, 0, 1);
    return plates ? Math.min(low + much, THICK - 0.45) : low + (THICK + 0.5 + 0.7 * much - low) * over * over * (3 - 2 * over);
  };
// (how high it is `d` in from the floor's edge: further in the more of it there is, from nothing, so a drift has no steps)
function overAt(d, much, bare, plates) {
  const top = topAt(much, bare, plates),
    k = clamp(1 - d / (3 + (OVER - 3) * clamp((much - 0.44) / 0.5, 0, 1)), 0, 1);
  return top * k * k * (3 - 2 * k) + (THICK - 0.8) * (1 - k) * Math.min(1, top / THICK) - 0.05;
}
// How far in over the floor it lies at (X, Y); far out where none is.
function reachAt(X, Y, bare, plates) {
  if (bare < 0.3) return -OVER;
  const much = muchAt(X, Y, bare);
  let d = 0;
  while (d < OVER && overAt(d, much, bare, plates) > THICK) d += 1;
  return d;
}
// The map's ground drifted against floor `S` (its building at (`x`, `y`), looking along `c`, `s`) and in places over its edge:
// a low bank of it, high here and gone there, drawn as the ground itself is (`ground`: its material, and each texture's
// slot: sflandview.js groundMesh), so that no line shows where one ends. `dim`: how light what lies about it is, a dot a unit
// with `room` to spare round the floor. `bareAt`: how much of it lies open at a place. What it adds goes on to `to`.
// Returns how high it is over the ground at a place in the floor's axes.
function bankOf(land, S, x, y, c, s, dim, room, slot, bareAt, to, plates = false) {
  const { axisX, axisY, nx, ny, cellAt } = land.grid,
    t = land.source.terrain,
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
      let d = BANK;
      for (const [a, b, e, f] of lines) d = Math.min(d, Math.hypot(u - clamp(u, a, e), v - clamp(v, b, f)));
      const on = onFloor(S, u, v),
        bare = bareAt(X, Y),
        much = muchAt(X, Y, bare),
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
        any = cells.find(k => slot.has(t.layerIndex[k])),
        L = cells.map(k => slot.get(t.layerIndex[slot.has(t.layerIndex[k]) ? k : any]) ?? 0),
        shades = cells.map(k => Math.min(1, t.shade[k] / 254)),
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
          l = Math.hypot(tx, ty, 1),
          m = Math.floor(v - S.oy + room) * (S.nx * SLAB + 2 * room) + Math.floor(u - S.ox + room);
        to.pos.push(px, py, z + high[k]);
        to.nor.push(tx / l, ty / l, 1 / l);
        to.lay.push(...L);
        to.cor.push(fx, fy);
        to.shd.push(((shades[0] * (1 - fx) + shades[1] * fx) * (1 - fy) + (shades[2] * (1 - fx) + shades[3] * fx) * fy) * (dim[m] ?? 1));
      }
      to.idx.push(n, n + 1, n + 3, n, n + 3, n + 2);
    }
  return (u, v) => {
    const a = (u - S.ox + BANK) / FINE,
      b = (v - S.oy + BANK) / FINE,
      i = Math.floor(a),
      j = Math.floor(b);
    if (i < 0 || j < 0 || i >= w || j >= h) return -1;
    const q = j * row + i;
    return (rise[q] * (1 - a + i) + rise[q + 1] * (a - i)) * (1 - b + j) + (rise[q + row] * (1 - a + i) + rise[q + row + 1] * (a - i)) * (b - j);
  };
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
function banksMesh(to, material) {
  const g = new THREE.BufferGeometry();
  for (const [name, list, k] of [['position', to.pos, 3], ['normal', to.nor, 3], ['layers', to.lay, 4], ['corner', to.cor, 2], ['shade', to.shd, 1]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(list), k));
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
// Everything of it for `land`, to go in its scene. `ground`: the map's own ground, its material and its textures' slots.
export async function layFloors(land, ground = null) {
  const root = new THREE.Group(),
    sheets = [],
    rims = [],
    banked = [],
    banks = { pos: [], nor: [], lay: [], cor: [], shd: [], idx: [] };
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
    bareAt = (x, y) => {
      const i = Math.round(x / 8),
        j = Math.round(y / 8),
        key = i * 65536 + j;
      if (!bares.has(key)) {
        let k = 0;
        for (const [a, b] of AROUND) k += B?.made(land.grid.cellAt((i + a) * 8, (j + b) * 8)) ? 0 : 1 / AROUND.length;
        bares.set(key, k);
      }
      return bares.get(key);
    };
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
    if (o.slab) {
      const { f, S } = o.slab,
        seed = 1000 + n * 7919,
        rim = [],
        bank = ground && open > 0,
        bareBy = (u, v) => bareAt(m[12] + c * u - s * v, m[13] + s * u + c * v),
        mesh = floorOf(o.slab, stone, bank && !made ? soils.map((v, k) => (v + earth[k]) / 2) : earth, seed, o.look, rim, bank ? (u, v) => reachAt(m[12] + c * u - s * v, m[13] + s * u + c * v, bareBy(u, v), !!o.look) : null, o.kind === 'worn');
      mesh.matrixAutoUpdate = false;
      mesh.matrix.set(c, -s, 0, m[12], s, c, 0, m[13], 0, 0, 1, z, 0, 0, 0, 1);
      mesh.userData.floor = true;
      root.add(mesh);
      const out = p => [m[12] + p[0] * c - p[1] * s, m[13] + p[0] * s + p[1] * c];
      if (o.look?.light) for (const [a, b] of rim) rims.push([...out(a), ...out(b), z + THICK, o.look.light]);
      // (the ground by its edge is darker, right against it)
      const w = S.nx * SLAB + 2 * WALK,
        h = S.ny * SLAB + 2 * WALK,
        F = shapeOf(S, WALK);
      const near = spread(F, w, h, 2.6),
        far = spread(F, w, h, 9),
        // (none of either under the floor itself: from far off the depths of the two are one, and it would be drawn over it)
        under = i => F[i] && near[i] > 0.8,
        // (less of it where the ground is banked up against it, which has none of the floor's own shadow)
        bare = near.map((v, i) => (bank && (v > 0.02 || far[i] > 0.02) ? bareBy(S.ox - WALK + (i % w) + 0.5, S.oy - WALK + ((i / w) | 0) + 0.5) : 0)),
        D = near.map((v, i) => (under(i) ? 0 : 1 - (1 - (0.72 - 0.42 * bare[i]) * v) * (1 - (0.34 - 0.14 * bare[i]) * far[i]))),
        tracks = o.look || made ? null : marksOf(f, w, h, 1, S.ox - WALK, S.oy - WALK, randoms(seed), true);
      const trod = made ? null : troddenBy(F, w, h, 26, tracks, n);
      const over = bank && bankOf(land, S, m[12], m[13], c, s, D.map(v => 1 - v), WALK, ground.slot, bareAt, banks, !!o.look);
      banked.push((x, y) => {
        const u = (x - m[12]) * c + (y - m[13]) * s,
          v = (y - m[13]) * c - (x - m[12]) * s;
        return Math.max(over ? over(u, v) : 0, onFloor(S, u, v) ? z + THICK - land.heightAt(x, y) : 0);
      });
      // (what lies on the ground has its own share of that: drawn over it as well, a dark line would run round its outer end)
      // (nor has anyone trodden it since it blew there)
      const lies = over && D.map((_, i) => clamp(over(S.ox - WALK + (i % w) + 0.5, S.oy - WALK + ((i / w) | 0) + 0.5) / 0.2 + 0.5, 0, 1)),
        about = lies && spread(lies, w, h, 10),
        clear = D.map((v, i) => (under(i) ? 0 : lies ? 1 - lies[i] : 1));
      sheets.push(shadeSheet(land, shadePicture(D.map((v, i) => v * clear[i]), w, h, trod?.map((v, i) => v * clear[i] * (about ? clamp(1 - 2.4 * about[i], 0, 1) : 1)), tint), m[12], m[13], c, s, S.ox - WALK, S.oy - WALK, w, h, 0.4));
      continue;
    }
    const f = footprint(shape, scale, Math.max(shape.box[2] * scale, o.sunk || 0), made ? REACH + 8 : 46, 1);
    if (f) sheets.push(shadeSheet(land, shadePicture(shadeOf(f), f.w, f.h, made ? null : troddenBy(f.low, f.w, f.h, 20, null, n), tint), m[12], m[13], c, s, f.x0, f.y0, f.w, f.h, 0.5));
  }
  const cables = cablesOf(land, land.seed || 1, banked);
  if (cables) root.add(cables);
  if (rims.length) root.add(rimsOf(rims));
  if (banks.idx.length) root.add(banksMesh(banks, ground.material));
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
export function shadeThings(land, list, wanted) {
  const sheets = [],
    kinds = new Map();
  for (const o of list) {
    if (!o.shape || o.far || !wanted(o)) continue;
    if (!kinds.has(o.shape)) kinds.set(o.shape, []);
    kinds.get(o.shape).push(o);
  }
  for (const [shape, all] of kinds) {
    const b = shape.box,
      size = Math.max(b[3] - b[0], b[4] - b[1]) * all[0].scale;
    if (!(size > 6)) continue;
    const per = Math.min(1.5, 200 / (size + 40)),
      f = footprint(shape, all[0].scale, 0, clamp(size * 0.3, 7, 20), per);
    if (!f) continue;
    const map = shadePicture(shadeOf(f), f.w, f.h, troddenBy(f.low, f.w, f.h, 12 * per, null, kinds.size), [0.84, 0.8, 0.74]),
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
      sheets.push({ map, pos, uv: [0, 0, 1, 0, 1, 1, 0, 1], idx: [0, 1, 2, 0, 2, 3] });
    });
  }
  return sheetOf(sheets, 'SfLandFeet');
}
