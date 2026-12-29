// Shapes for Coruscant's models, and the .alo file they go into. Units; x along, y out towards the open, z up. Every face takes
// its picture from a row of the sheet (paint.mjs), at its real size.
import { LONG, PAD, PER, ROWS, S } from './paint.mjs';

export class Shape {
  constructor(name) {
    this.name = name;
    this.far = 0; // 1: as it is from far off, without its small parts; 2: from further
    this.parts = { ...Object.fromEntries([...DRESSED, 'bplant'].map(k => [k, { v: [], idx: [] }])), ...Object.fromEntries(['clad', 'top'].flatMap(k => HOUSES.map((_, i) => [k + i, { v: [], idx: [] }]))), city: { v: [], idx: [] }, sign: { v: [], idx: [] }, lit: { v: [], idx: [] }, haze: { v: [], idx: [] }, sky: { v: [], idx: [] }, skyday: { v: [], idx: [] }, skynight: { v: [], idx: [] }, net: { v: [], idx: [] }, skin: { v: [], idx: [] }, skinw: { v: [], idx: [] }, deck: { v: [], idx: [] }, roof: { v: [], idx: [] }, road: { v: [], idx: [] }, signs: { v: [], idx: [] }, shop: { v: [], idx: [] }, sign2: { v: [], idx: [] }, town: { v: [], idx: [] }, stone: { v: [], idx: [] }, iron: { v: [], idx: [] }, towns: { v: [], idx: [] }, light: { v: [], idx: [] }, paint: { v: [], idx: [] } };
  }
  // What `make` adds stays whole however far off (a needle against the sky).
  whole(make) {
    const far = this.far;
    this.far = 0;
    make();
    this.far = far;
  }
  get tris() {
    return Object.values(this.parts).reduce((s, p) => s + p.idx.length, 0) / 3;
  }
  // Four corners, seen from the front: top left, then round by the foot. `uv`: for each, in dots of its picture from 0 to 1.
  quad(c, uv, part = 'city') {
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
      x3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      unit = v => {
        const l = Math.hypot(...v) || 1;
        return v.map(a => a / l);
      },
      n = unit(x3(sub(c[2], c[0]), sub(c[3], c[1]))),
      g = sub(c[2], c[1]),
      t = unit(Math.hypot(...g) > 1e-6 ? g : sub(c[3], c[0])),
      b = unit(x3(n, t)).map(v => -v),
      { v, idx } = this.parts[part],
      at = v.length;
    c.forEach((p, i) => v.push([p, n, uv[i], t, b]));
    if (Math.hypot(...sub(c[0], c[1])) + Math.hypot(...sub(c[1], c[2])) > 1e-6) idx.push(at, at + 1, at + 2);
    idx.push(at, at + 2, at + 3);
  }
  // The same with a row of the sheet: from `u` along; `f0`, `f1` the part of the row's height at its top and foot.
  wall(c, row, u = 0, f0 = 0, f1 = 1) {
    const r = ROWS[row],
      l0 = Math.hypot(c[3][0] - c[0][0], c[3][1] - c[0][1], c[3][2] - c[0][2]),
      l1 = Math.hypot(c[2][0] - c[1][0], c[2][1] - c[1][1], c[2][2] - c[1][2]),
      l = Math.max(l0, l1),
      y = f => (r.y + PAD + f * (r.high - 2 * PAD)) / S,
      LONG = 160 / (r.k || 1),
      a = (l - l0) / 2,
      b = (l - l1) / 2;
    this.quad(c, [[(u + a) / LONG, y(f0)], [(u + b) / LONG, y(f1)], [(u + b + l1) / LONG, y(f1)], [(u + a + l0) / LONG, y(f0)]]);
  }
  // An upright face from (x0, y0) to (x1, y1), left to right as it is seen, from `z1` down to `z0`; cut into heights of the row
  // where it is higher than that.
  face(x0, y0, x1, y1, z0, z1, row, u = 0) {
    const h = ROWS[row].units;
    for (let z = z1, k = 0; z > z0 + 0.01; z -= h, k++) {
      const f = Math.max(z0, z - h);
      this.wall([[x0, y0, z], [x0, y0, f], [x1, y1, f], [x1, y1, z]], row, u + 37 * k, 0, (z - f) / h);
    }
  }
  // A level face, seen from above (or below), its picture along x.
  flat(x0, y0, x1, y1, z, row, u = 0, below = false) {
    const h = ROWS[row].units;
    for (let y = y1, k = 0; y > y0 + 0.01; y -= h, k++) {
      const f = Math.max(y0, y - h);
      this.wall(below ? [[x0, f, z], [x0, y, z], [x1, y, z], [x1, f, z]] : [[x0, y, z], [x0, f, z], [x1, f, z], [x1, y, z]], row, u + 53 * k, 0, (y - f) / h);
    }
  }
  // A block. `rows`: { side, top, under }, null for a face that is never seen; `skip`: letters of sides to leave out (n: +y, s, e: +x, w).
  box(x0, y0, z0, x1, y1, z1, { side = 'plate', front = side, top = 'roof', under = null, u = 0, skip = '' } = {}) {
    if (this.far) {
      const d = [x1 - x0, y1 - y0, z1 - z0].sort((a, b) => b - a);
      if (d[0] < [0, 9, 20][this.far] || d[1] < [0, 2.4, 9][this.far]) return;
    }
    if (!skip.includes('n')) this.face(x1, y1, x0, y1, z0, z1, front, u);
    if (!skip.includes('s')) this.face(x0, y0, x1, y0, z0, z1, side, u + 11);
    if (!skip.includes('e')) this.face(x1, y0, x1, y1, z0, z1, side, u + 23);
    if (!skip.includes('w')) this.face(x0, y1, x0, y0, z0, z1, side, u + 31);
    if (top) this.flat(x0, y0, x1, y1, z1, top, u + 5);
    if (under) this.flat(x0, y0, x1, y1, z0, under, u + 7, true);
  }
  // A round (or many-sided) body about (x, y): `rings` of [z, radius], from below up.
  turned(x, y, rings, sides, row, u = 0, cap = 'roof', squash = 1) {
    if (this.far && sides < 16) {
      if (Math.max(...rings.map(r => r[1])) < [0, 4, 12][this.far]) return;
      sides = Math.min(sides, 8);
    }
    const at = (k, [z, r]) => [x + Math.cos((k / sides) * 2 * Math.PI) * r, y + Math.sin((k / sides) * 2 * Math.PI) * r * squash, z];
    for (let i = 0; i + 1 < rings.length; i++)
      for (let k = 0; k < sides; k++) {
        const [a, b] = [rings[i], rings[i + 1]],
          row2 = Array.isArray(row) ? row[i % row.length] : row,
          h = Math.hypot(b[0] - a[0], b[1] - a[1]),
          w = (2 * Math.PI * Math.max(a[1], b[1])) / sides;
        this.wall([at(k, b), at(k, a), at(k + 1, a), at(k + 1, b)], row2, u + k * w, 0, Math.min(1, h / ROWS[row2].units));
      }
    if (cap) {
      const e = rings.at(-1);
      for (let k = 1; k + 1 < sides; k += 2) {
        const c = [at(0, e), at(k, e), at(k + 1, e), at(Math.min(sides, k + 2), e)],
          r = ROWS[cap],
          uv = c.map(p => [(p[0] + u) / LONG, (r.y + PAD + Math.min(1, Math.abs(((p[1] - y + e[1]) / Math.max(20, 2 * e[1])))) * (r.high - 2 * PAD)) / S]);
        this.quad(c, uv);
      }
    }
  }
  // A pipe through the points of `way`.
  pipe(way, r, sides = 6, row = 'edge', u = 0) {
    if (this.far) {
      if (r < 1.4 || this.far > 1) return;
      sides = 4;
    }
    const sub = (a, b) => a.map((v, i) => v - b[i]),
      x3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      unit = v => {
        const l = Math.hypot(...v) || 1;
        return v.map(a => a / l);
      };
    const rings = way.map((p, i) => {
      const d = unit(sub(way[Math.min(way.length - 1, i + 1)], way[Math.max(0, i - 1)])),
        a = unit(x3(d, Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0])),
        b = x3(d, a);
      return [...Array(sides + 1).keys()].map(k => {
        const t = (k / sides) * 2 * Math.PI;
        return p.map((v, q) => v + (a[q] * Math.cos(t) + b[q] * Math.sin(t)) * r);
      });
    });
    for (let i = 0; i + 1 < rings.length; i++) {
      const l = Math.hypot(...sub(way[i + 1], way[i]));
      for (let k = 0; k < sides; k++) {
        const c = [rings[i][k + 1], rings[i][k], rings[i + 1][k], rings[i + 1][k + 1]],
          w = ROWS[row],
          y = f => (w.y + PAD + f * (w.high - 2 * PAD)) / S;
        this.quad(c, [[u / LONG, y((k + 1) / sides)], [u / LONG, y(k / sides)], [(u + l) / LONG, y(k / sides)], [(u + l) / LONG, y((k + 1) / sides)]]);
      }
      u += l;
    }
  }
  // A plate that shines by itself: `k` a sign of the second sheet, or a plain colour 'c0' to 'c7'.
  light(c, k) {
    if (this.far > 1 || (this.far && typeof k === 'string')) return;
    const s = 1 / 512;
    let [a, b, d, e] = typeof k === 'string' ? [20 * s, (386 + 16 * +k.slice(1)) * s, 480 * s, (398 + 16 * +k.slice(1)) * s] : [(k % 4) / 4 + s, Math.floor(k / 4) / 4 + s, ((k % 4) + 1) / 4 - s, (Math.floor(k / 4) + 1) / 4 - s];
    this.quad(c, [[a, b], [a, e], [d, e], [d, b]], 'sign');
  }
  // `n` floors of windows from (x0, y0) to (x1, y1), from `top` down; `at(k)`: the rows of its band and its windows, and where they start.
  floors(x0, y0, x1, y1, top, n, at) {
    const rows = [...Array(n).keys()].map(at);
    if (this.far) return this.face(x0, y0, x1, y1, top - n * 5.6, top, 'far', rows[0]?.[2] || 0);
    rows.forEach(([band, win, a, b], k) => {
      const z = top - k * 5.6;
      this.face(x0, y0, x1, y1, z - 1.9, z, band, a);
      this.face(x0, y0, x1, y1, z - 5.6, z - 1.9, win, b);
    });
  }
  // Another shape's faces, moved, and turned by quarters.
  add(o, dx, dy, dz, turn = 0) {
    const c = [1, 0, -1, 0][turn & 3],
      s = [0, 1, 0, -1][turn & 3],
      go = v => [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
    for (const k in o.parts) {
      const at = this.parts[k].v.length;
      for (const [p, n, uv, t, b, ...tone] of o.parts[k].v) {
        const q = go(p);
        this.parts[k].v.push([[q[0] + dx, q[1] + dy, q[2] + dz], go(n), uv, go(t), go(b), ...tone]);
      }
      this.parts[k].idx.push(...o.parts[k].idx.map(i => i + at));
    }
  }
}

// ---- the file
const chunk = (type, ...parts) => {
    const box = Array.isArray(parts[0]),
      body = Buffer.concat(box ? parts[0] : parts),
      h = Buffer.alloc(8);
    h.writeUInt32LE(type, 0);
    h.writeUInt32LE((body.length | (box ? 0x80000000 : 0)) >>> 0, 4);
    return Buffer.concat([h, body]);
  },
  mini = (t, b) => Buffer.concat([Buffer.from([t, b.length]), b]),
  text = s => Buffer.from(s + '\0', 'latin1'),
  f32 = (...v) => Buffer.from(new Float32Array(v).buffer),
  u32 = (...v) => Buffer.from(new Uint32Array(v).buffer);
export { chunk, mini, text, f32, u32 };

const four = (k, x) => chunk(0x10106, mini(1, text(k)), mini(2, f32(...x))),
  picture = (k, n) => chunk(0x10105, mini(1, text(k)), mini(2, text(n)));
// one of the sheets with its relief and its lights
const sheet = (name, glow, tint) => [
  chunk(0x10101, text('MeshBumpSpecGlowCity.fx')),
  four('Emissive', [...glow, 1]),
  four('Diffuse', [...tint, 1]),
  four('Specular', [1, 1, 1, 1]),
  picture('BaseTexture', name + '.dds'),
  picture('NormalTexture', name + '_B.dds'),
  picture('SpecularTexture', name + '_S.dds')
];
const skyOf = name => [chunk(0x10101, text('Skydome.fx')), four('Emissive', [1, 1, 1, 1]), four('Diffuse', [0, 0, 0, 1]), picture('BaseTexture', name), picture('CloudTexture', 'SF_CO_NONE.dds')];
// the pictures of the houses and towers (buildings/paint.py) and of what stands about them: the tone of a face, and how warm its windows are (over 1.5: it
// shines in that colour itself), go with its corners
const DRESSED = ['bprop', 'bhull', 'bdeck', 'blane', 'bshaft', 'bsign', 'bleaf'];
const COOL = [0.52, 0.74, 0.84];
// the coats a house can have: a warm pale stone, a cool grey, a tan, a dark bronze; and the light in its windows
export const HOUSES = [
  [[1.04, 0.98, 0.88], [0.92, 0.69, 0.45]],
  [[0.76, 0.82, 0.9], [0.8, 0.75, 0.65]],
  [[0.86, 0.79, 0.7], [0.92, 0.64, 0.38]],
  [[0.52, 0.49, 0.47], [0.86, 0.72, 0.52]]
];
const MATERIALS = {
  ...Object.fromEntries(DRESSED.map(k => [k, () => sheet('SF_CO_' + k.toUpperCase(), [1, 0.68, 0.36], [1, 1, 1])])),
  // (leaves, with holes; the light runs round the whole crown: their directions are those of the crown)
  bplant: () => [
    chunk(0x10101, text('Tree.fx')),
    four('Emissive', [0, 0, 0, 1]),
    four('Diffuse', [1, 1, 1, 1]),
    four('Specular', [0, 0, 0, 1]),
    picture('BaseTexture', 'SF_CO_BPLANT.dds')
  ],
  // (walls by use, and roof covering, in each of the coats)
  ...Object.fromEntries(HOUSES.flatMap(([tone, lit], i) => [['clad' + i, () => sheet('SF_CO_CLAD', lit, tone)], ['top' + i, () => sheet('SF_CO_TOP', lit, tone.map(v => v * 0.8 + 0.12))]])),
  city: (glow, tint) => [
    chunk(0x10101, text('MeshBumpSpecGlowColorize.fx')),
    four('Emissive', [...glow, 1]),
    four('Diffuse', [...tint, 1]),
    four('Specular', [1, 1, 1, 1]),
    picture('BaseTexture', 'SF_CO_WALL.dds'),
    picture('NormalTexture', 'SF_CO_WALL_B.dds'),
    picture('SpecularTexture', 'SF_CO_WALL_S.dds')
  ],
  sign: () => [chunk(0x10101, text('MeshGloss.fx')), four('Emissive', [0.62, 0.62, 0.62, 1]), four('Diffuse', [0, 0, 0, 1]), four('Specular', [0, 0, 0, 1]), picture('BaseTexture', 'SF_CO_SIGN.dds')],
  sky: () => skyOf('SF_CO_SKY.dds'),
  skyday: () => skyOf('SF_CO_SKYDAY.dds'),
  skynight: () => skyOf('SF_CO_SKYNIGHT.dds'),
  // the metal of the walls, its windows cool or warm; the decks; the signs
  skin: (_, tint) => sheet('SF_CO_METAL', COOL, tint),
  skinw: (_, tint) => sheet('SF_CO_METAL', WARM, [tint[0] * 1.1, tint[1], tint[2] * 0.9]),
  // dark iron, and pale stone; and stone for whole walls
  iron: (_, tint) => sheet('SF_CO_METAL', [1.1, 0.82, 0.54], [tint[0] * 0.72, tint[1] * 0.73, tint[2] * 0.76]),
  stone: (_, tint) => sheet('SF_CO_STONE', [1.1, 0.88, 0.64], tint.map(v => v * 1.25)),
  towns: (_, tint) => sheet('SF_CO_TOWNS', [1.1, 0.88, 0.64], tint.map(v => v * 1.25)),
  town: (_, tint) => sheet('SF_CO_TOWN', [1.02, 0.84, 0.6], tint),
  // the glow round a sign or a line of light, and what it lights beside it. (Named so, a part is never solid.)
  light: () => [chunk(0x10101, text('MeshAdditive.fx')), four('Emissive', [0, 0, 0, 1]), four('Diffuse', [1, 1, 1, 1]), four('Specular', [0, 0, 0, 1]), picture('BaseTexture', 'SF_CO_GLOW.dds')],
  // the light a lamp throws on what is behind it (it multiplies that, game/citylamps.js), and the lit air before it
  lit: () => [chunk(0x10101, text('MeshAdditive.fx')), four('Emissive', [0, 0, 0, 1]), four('Diffuse', [1, 1, 1, 1]), four('Specular', [0, 0, 0, 1]), picture('BaseTexture', 'SF_CO_LIT.dds')],
  haze: () => [chunk(0x10101, text('MeshAdditive.fx')), four('Emissive', [0, 0, 0, 1]), four('Diffuse', [1, 1, 1, 1]), four('Specular', [0, 0, 0, 1]), picture('BaseTexture', 'SF_CO_HAZE.dds')],
  paint: (_, tint) => sheet('SF_CO_PAINT', COOL, tint),
  deck: (_, tint) => sheet('SF_CO_DECK', COOL, tint),
  // (a street: its place along and across is its picture, citysurface.js)
  road: (_, tint) => [chunk(0x10101, text('MeshBumpSpecGlowCityRoad.fx')), ...sheet('SF_CO_ROAD', [0, 0, 0], tint).slice(1)],
  roof: (_, tint) => sheet('SF_CO_ROOF', [1.1, 0.82, 0.52], tint),
  signs: () => [chunk(0x10101, text('MeshGloss.fx')), four('Emissive', [1, 1, 1, 1]), four('Diffuse', [0, 0, 0, 1]), four('Specular', [0, 0, 0, 1]), picture('BaseTexture', 'SF_CO_SIGNS.dds')],
  shop: () => [chunk(0x10101, text('MeshGloss.fx')), four('Emissive', [1, 1, 1, 1]), four('Diffuse', [0, 0, 0, 1]), four('Specular', [0, 0, 0, 1]), picture('BaseTexture', 'SF_CO_SIGNSHOP.dds')],
  sign2: () => [chunk(0x10101, text('MeshGloss.fx')), four('Emissive', [1, 1, 1, 1]), four('Diffuse', [0, 0, 0, 1]), four('Specular', [0, 0, 0, 1]), picture('BaseTexture', 'SF_CO_SIGN2.dds')],
  // (a mesh one sees through)
  net: () => [chunk(0x10101, text('MeshAlpha.fx')), four('Emissive', [0.12, 0.12, 0.12, 1]), four('Diffuse', [1, 1, 1, 1]), four('Specular', [0, 0, 0, 1]), picture('BaseTexture', 'SF_CO_NET.dds')]
};
export const WARM = [1.1, 0.83, 0.56];
// The bytes of `shape` as a model; `glow`: the colour of its lit windows, `tint`: of its stone.
export function aloOf(shape, glow = shape.glow || WARM, tint = shape.tint || [1, 1, 1]) {
  const meshes = [];
  for (const [part, { v, idx }] of Object.entries(shape.parts)) {
    // (one part of a file counts its points in 16 bits)
    for (let from = 0; from < idx.length; ) {
      const map = new Map(),
        out = [];
      while (from < idx.length && map.size < 65500) {
        for (let k = 0; k < 3; k++) {
          const i = idx[from + k];
          if (!map.has(i)) map.set(i, map.size);
          out.push(map.get(i));
        }
        from += 3;
      }
      const data = new Float32Array(map.size * 32),
        lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (const [i, k] of map) {
        const [p, n, uv, t, b, tone] = v[i],
          o = k * 32;
        data.set(p, o);
        data.set(n, o + 3);
        data.set(uv, o + 6);
        data.set(t, o + 14);
        data.set(b, o + 17);
        data.set(tone || [1, 1, 1, 1], o + 20);
        for (let a = 0; a < 3; a++) {
          lo[a] = Math.min(lo[a], p[a]);
          hi[a] = Math.max(hi[a], p[a]);
        }
      }
      const info = Buffer.alloc(128);
      info.writeUInt32LE(1, 0);
      [...lo, ...hi].forEach((x, a) => info.writeFloatLE(x, 4 + a * 4));
      const count = Buffer.alloc(128);
      count.writeUInt32LE(map.size, 0);
      count.writeUInt32LE(out.length / 3, 4);
      meshes.push(
        chunk(0x400, [
          chunk(0x401, text(`${part}_${meshes.length}`)),
          chunk(0x402, info),
          chunk(0x10100, MATERIALS[part](glow, (/^(town|roof)/.test(part) && shape.tone) || tint)),
          chunk(0x10000, [chunk(0x10001, count), chunk(0x10002, text(DRESSED.includes(part) ? 'alD3dVertNU2C' : 'alD3dVertNU2')), chunk(0x10005, Buffer.from(data.buffer)), chunk(0x10004, Buffer.from(new Uint16Array(out).buffer))])
        ])
      );
    }
  }
  const top = Buffer.alloc(128);
  top.writeUInt32LE(1, 0);
  return Buffer.concat([
    chunk(0x200, [chunk(0x201, top), chunk(0x202, [chunk(0x203, text('Root')), chunk(0x205, Buffer.from(new Int32Array([-1, 1]).buffer), f32(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0))])]),
    ...meshes,
    chunk(0x600, [chunk(0x601, mini(1, u32(meshes.length)), mini(4, u32(0))), ...meshes.map((_, i) => chunk(0x602, mini(2, u32(i)), mini(3, u32(0))))])
  ]);
}
