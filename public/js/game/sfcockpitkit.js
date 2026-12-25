// The parts our cockpits are put together from (the cabins: sfcockpitcabins.js; what they are made of and lit by:
// sfcockpitlook.js). A Kit gathers every part of a cabin into a few shapes, each one draw: what stands still, what is
// outside the glass, each part that moves, and the glass. A place is in the cabin's frame: x to the right, y up, z back, in
// metres, with the pilot's eye at 0, 0, 0.

import * as THREE from '../../vendor/three/build/three.module.js';
import { drawLetters, lettersWide } from './sfletters.js';
import { LAMP, METAL, PAINT, SHEET, SOFT, TREAD, random, reliefOf } from './sfcockpitlook.js';

// A surface is 0.3 m across (sfcockpitlook.js).
export const ACROSS = 1 / 0.3;
// The sheet of a cabin's panels: its size in dots, and dots to a centimetre.
export const SHEET_W = 2048,
  SHEET_H = 3072, // (at most: it is cut off where its panels end)
  DOTS = 32;

// A skin: which surface, its color (as light gives it back, 0 to 1), how much of a metal, how rough.
// How tall the letters of a lit legend can be on a pane `w` centimetres wide.
export const signFits = (text, w, script = '') => (w * 0.92 - 0.2) / Math.max(textWide(text, script), 0.86);
// How long a line of print is for letters one high, in our letters or in a script (sfletters.js).
export const textWide = (text, script = '') => (script ? lettersWide(text, script) : [...String(text)].reduce((n, c) => n + (/[I.,:!' -]/.test(c) ? 0.42 : /[MW]/.test(c) ? 1.27 : /[EFLSTPJZ0-9]/.test(c) ? 0.9 : 1.03), 0));
// The lamps that say what a pilot must know at once: their words stay in our letters. The rest of a cabin's print is in its
// makers' (starfighter-languages.md).
export const TOLD = new Set(['lock', 'warn', 'heat', 'gunsLocked', 'shield', 'shieldLow', 'hull', 'fire', 'power', 'ion', 'open', 'shut', 'boost', 'alt', 'arm1']);
export const skin = (of, color, metal, rough) => ({ of, c: color, metal, rough });
const rgb = hex => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map(v => (v / 255) ** 2.2);
export const paint = (hex, rough = 0.52) => skin(PAINT, rgb(hex), 0, rough);
export const bare = (hex, rough = 0.36) => skin(METAL, rgb(hex), 1, rough);
export const soft = (hex, rough = 0.62) => skin(SOFT, rgb(hex), 0, rough);
export const plate = (hex, rough = 0.6) => skin(TREAD, rgb(hex), 0.55, rough);

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = V3(),
  _b = V3(),
  _n = V3(),
  _m = new THREE.Matrix4(),
  _e = new THREE.Euler();

class Shape {
  constructor() {
    this.pos = [];
    this.nor = [];
    this.uv = [];
    this.tint = [];
    this.look = [];
    this.part = [];
    this.idx = [];
  }
  get count() {
    return this.pos.length / 3;
  }
}

export class Kit {
  // (`print`, from sfcabinwords.js: the `script` it is written in, what its craft calls things, and what its readouts say)
  constructor(seed = 1, { script = 'aurebesh', words = {}, lines = {} } = {}) {
    this.inside = new Shape();
    this.outside = new Shape();
    this.glass = new Shape();
    this.paneAt = []; // where each pane starts in it
    this.blown = 0.766; // panes nearer to one plane than this (the cosine between them) are one piece of glass
    this.moving = []; // { name, shape, pivot }
    this.out = this.inside;
    this.hull = 0;
    this.m = new THREE.Matrix4();
    this.stack = [];
    this.windows = [];
    this.seed = seed;
    this.rnd = random(seed);
    this.sheet = new Sheet();
    Object.assign(this.sheet, { script, words, lines });
    this.scopes = [];
    this.screens = [];
    // for the last touch (sfcabinfit.js): what was placed as one, where posts and cables stop, and what is known by its place
    this.units = [];
    this.ends = [];
    this.sheets = [];
    this.set = [];
  }

  // Everything `fn` makes is placed at x, y, z, turned rx, ry, rz.
  at(x, y, z, rx, ry, rz, fn) {
    if (typeof rx === 'function') (fn = rx), (rx = ry = rz = 0);
    this.stack.push(this.m.clone());
    _m.makeRotationFromEuler(_e.set(rx, ry, rz, 'YXZ')).setPosition(x, y, z);
    this.m.multiply(_m);
    this.unit(fn);
    this.m = this.stack.pop();
    return this;
  }
  // On a wall: `quad` its corners in order from the lower left as the pilot sees it. z is out of the wall, x along its foot.
  // `fn(kit, width, height)`.
  on(quad, fn) {
    const [a, b, c, d] = quad.map(p => V3(...p)),
      x = b.clone().add(c).sub(a).sub(d),
      y = c.clone().add(d).sub(a).sub(b),
      w = x.length() / 2,
      h = y.length() / 2,
      z = x.clone().cross(y).normalize();
    x.normalize();
    this.stack.push(this.m.clone());
    this.m.multiply(new THREE.Matrix4().makeBasis(x, z.clone().cross(x), z).setPosition(a.add(b).add(c).add(d).multiplyScalar(0.25)));
    this.unit(k => fn(k, w, h));
    this.m = this.stack.pop();
    return this;
  }
  // What was placed together. (One with a screen, a window or a moving part in it stays where it was put.)
  unit(fn) {
    const o = this.out,
      n = () => this.screens.length + this.scopes.length + this.moving.length + this.windows.length,
      had = n(),
      u = { shape: o, v0: o.count, i0: o.idx.length };
    fn(this);
    Object.assign(u, { v1: o.count, i1: o.idx.length, fixed: n() !== had || this.hull > 0 || !!this.adrift });
    this.units.push(u);
  }
  // Both sides: `fn(side)` with side 1 to the right, -1 to the left.
  both(fn) {
    fn(1);
    fn(-1);
  }
  // Outside the glass: lit by the whole sky, not through the windows.
  outer(fn) {
    const was = this.out;
    this.out = this.outside;
    this.hull = 1;
    fn(this);
    this.out = was;
    this.hull = 0;
  }
  // A part that moves: made where it is at rest, and turned about `pivot` later (CockpitView).
  mover(name, pivot, fn, hull = false) {
    const was = this.out,
      h = this.hull,
      shape = new Shape(),
      p = V3(...pivot).applyMatrix4(this.m);
    this.out = shape;
    this.hull = hull ? 1 : 0;
    fn(this);
    this.moving.push({ name, shape, pivot: p.toArray(), hull, face: V3(0, 0, 1).transformDirection(this.m).toArray() });
    this.out = was;
    this.hull = h;
  }

  // What `fn` makes is one part (tools/sf-cabin-faults.mjs asks).
  one(fn) {
    this.unit(fn);
  }
  // Where a post, beam, cable or strap stops: the points round its end, its middle, the point before it, the first of its
  // corners, and how long its rounded end is.
  end(kind, rim, mid, from, v0, back = 0) {
    const e = this.m.elements,
      on = ([x, y, z]) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]],
      [m, f] = [on(mid), on(from)],
      l = Math.hypot(m[0] - f[0], m[1] - f[1], m[2] - f[2]) || 1;
    this.ends.push({ kind, shape: this.out, hull: this.hull, rim: rim.map(on), mid: m, on: m.map((v, i) => (v - f[i]) / l), v0, v1: this.out.count, back });
  }

  // A flat sheet of wall by itself, with its four corners.
  plate(a, b, c, d, s, o) {
    const e = this.m.elements,
      w = { shape: this.out, rim: [a, b, c, d].map(([x, y, z]) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]]), v0: this.out.count };
    this.face(a, b, c, d, s, o);
    w.v1 = this.out.count;
    this.sheets.push(w);
  }

  // ---- corners and faces
  v(x, y, z, nx, ny, nz, u, w, s, edge = 0, part = 0, level = 1) {
    const o = this.out,
      e = this.m.elements;
    o.pos.push(e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]);
    _n.set(e[0] * nx + e[4] * ny + e[8] * nz, e[1] * nx + e[5] * ny + e[9] * nz, e[2] * nx + e[6] * ny + e[10] * nz).normalize();
    o.nor.push(_n.x, _n.y, _n.z);
    o.uv.push(u, w);
    o.tint.push(s.c[0], s.c[1], s.c[2], 1);
    o.look.push(s.of, s.metal, s.rough, edge);
    o.part.push(this.hull ? -1 : part, level);
    return o.count - 1;
  }
  tri(a, b, c) {
    this.out.idx.push(a, b, c);
  }

  // A flat face a b c d (seen with its corners running to the left), cut into pieces no larger than `cell` so shade can
  // gather in its corners. `n`: a normal for each corner, where the face is part of a round one.
  face(a, b, c, d, s, { edge = 0, n = null, cell = 0.07, uv = null, part = 0, level = 1, off = null } = {}) {
    const N = n ? null : _n.copy(_a.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(_b.set(d[0] - a[0], d[1] - a[1], d[2] - a[2])));
    if (N && N.lengthSq() < 1e-14) N.copy(_a.set(c[0] - b[0], c[1] - b[1], c[2] - b[2]).cross(_b.set(d[0] - b[0], d[1] - b[1], d[2] - b[2])));
    const nn = n || Array(4).fill(N.normalize().toArray());
    const len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]),
      w = Math.max(len(a, b), len(d, c)),
      h = Math.max(len(b, c), len(a, d));
    const nu = Math.max(1, Math.min(24, Math.ceil(w / cell))),
      nv = Math.max(1, Math.min(24, Math.ceil(h / cell)));
    const o = off || [this.rnd(), this.rnd()],
      uvs = uv || [[o[0], o[1]], [o[0] + w * ACROSS, o[1]], [o[0] + w * ACROSS, o[1] + h * ACROSS], [o[0], o[1] + h * ACROSS]];
    const at = (P, i, j) => {
      const k = i / nu,
        l = j / nv,
        r = [];
      for (let q = 0; q < P[0].length; q++) r.push((P[0][q] * (1 - k) + P[1][q] * k) * (1 - l) + (P[3][q] * (1 - k) + P[2][q] * k) * l);
      return r;
    };
    const P = [a, b, c, d],
      first = this.out.count;
    // (a painted cut edge wears at its two ridges, as wide on a large part as on a small one: it knows how far across it a
    // place is, from 1 to 3, and half its width in metres where a lamp has its level)
    const cut = edge === 1 && s.of === PAINT;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) this.v(...at(P, i, j), ...at(nn, i, j), ...at(uvs, i, j), s, cut ? 1 + (2 * j) / nv : edge, part, cut ? h / 2 : level);
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        const q = first + j * (nu + 1) + i;
        this.tri(q, q + 1, q + nu + 2);
        this.tri(q, q + nu + 2, q + nu + 1);
      }
  }

  // ---- solids
  // A block w by h by d about the middle, its edges cut at `r`, which is where its paint wears. `taper`: how much smaller its top is.
  box(w, h, d, s, r = 0.004, { taper = 0, skew = 0, no = '' } = {}) {
    const X = w / 2,
      Y = h / 2,
      Z = d / 2;
    r = Math.min(r, X * 0.8, Y * 0.8, Z * 0.8);
    const k = y => 1 - taper * (y / h + 0.5);
    const P = (x, y, z) => [x * k(y), y, z * k(y) + skew * (y / h + 0.5)];
    const F = [
      ['+x', [1, 0, 0], (u, v) => P(X, v * (Y - r), -u * (Z - r))],
      ['-x', [-1, 0, 0], (u, v) => P(-X, v * (Y - r), u * (Z - r))],
      ['+y', [0, 1, 0], (u, v) => P(u * (X - r), Y, -v * (Z - r))],
      ['-y', [0, -1, 0], (u, v) => P(u * (X - r), -Y, v * (Z - r))],
      ['+z', [0, 0, 1], (u, v) => P(u * (X - r), v * (Y - r), Z)],
      ['-z', [0, 0, -1], (u, v) => P(-u * (X - r), v * (Y - r), -Z)]
    ];
    for (const [name, , f] of F) if (!no.includes(name)) this.face(f(-1, -1), f(1, -1), f(1, 1), f(-1, 1), s);
    if (r < 0.0004) return;
    // the cut edges, with the normals of the faces beside them, so they round off in the light
    const inn = [X - r, Y - r, Z - r],
      full = [X, Y, Z];
    for (let ax = 0; ax < 3; ax++) {
      const b = (ax + 1) % 3,
        c = (ax + 2) % 3;
      for (const sb of [-1, 1])
        for (const sc of [-1, 1]) {
          const pt = (sa, onB) => {
            const p = [0, 0, 0];
            p[ax] = sa * inn[ax];
            p[b] = sb * (onB ? full[b] : inn[b]);
            p[c] = sc * (onB ? inn[c] : full[c]);
            return P(...p);
          };
          const nb = [0, 0, 0],
            nc = [0, 0, 0];
          nb[b] = sb;
          nc[c] = sc;
          const q = [pt(-1, true), pt(1, true), pt(1, false), pt(-1, false)],
            n = [nb, nb, nc, nc];
          if (sb * sc > 0) q.reverse(), n.reverse();
          this.face(...q, s, { edge: 1, n, cell: 0.3 });
        }
    }
    const worn = Math.min(1, 0.007 / r); // (a large corner is not rubbed bare all over)
    for (const sx of [-1, 1])
      for (const sy of [-1, 1])
        for (const sz of [-1, 1]) {
          const a = this.v(...P(sx * full[0], sy * inn[1], sz * inn[2]), sx, 0, 0, 0, 0, s, worn),
            b = this.v(...P(sx * inn[0], sy * full[1], sz * inn[2]), 0, sy, 0, 0.02, 0, s, worn),
            c = this.v(...P(sx * inn[0], sy * inn[1], sz * full[2]), 0, 0, sz, 0, 0.02, s, worn);
          sx * sy * sz > 0 ? this.tri(a, b, c) : this.tri(a, c, b);
        }
  }

  // Turned on a lathe about the y axis: `pts` [radius, y] from the bottom up. A sharp corner stays sharp, and wears.
  lathe(pts, s, { seg = 20, arc = [0, Math.PI * 2], sharp = 0.5, part = 0, level = 1 } = {}) {
    const dirs = pts.slice(1).map((p, i) => {
      const l = Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]) || 1;
      return [(p[1] - pts[i][1]) / l, -(p[0] - pts[i][0]) / l, l];
    });
    const o = [this.rnd(), this.rnd()];
    let along = 0;
    for (let i = 0; i < dirs.length; i++) {
      const smooth = (j, own) => {
        const other = dirs[j];
        if (!other || own[0] * other[0] + own[1] * other[1] < sharp) return own;
        const l = Math.hypot(own[0] + other[0], own[1] + other[1]);
        return [(own[0] + other[0]) / l, (own[1] + other[1]) / l];
      };
      const n0 = smooth(i - 1, dirs[i]),
        n1 = smooth(i + 1, dirs[i]),
        r = Math.max(pts[i][0], pts[i + 1][0]),
        first = this.out.count,
        e = dirs[i][2] < 0.006 ? 1 : 0;
      for (let k = 0; k <= seg; k++) {
        const a = arc[0] + ((arc[1] - arc[0]) * k) / seg,
          c = Math.cos(a),
          q = Math.sin(a),
          u = o[0] + (a * r * ACROSS);
        this.v(pts[i][0] * c, pts[i][1], -pts[i][0] * q, n0[0] * c, n0[1], -n0[0] * q, u, o[1] + along * ACROSS, s, e, part, level);
        this.v(pts[i + 1][0] * c, pts[i + 1][1], -pts[i + 1][0] * q, n1[0] * c, n1[1], -n1[0] * q, u, o[1] + (along + dirs[i][2]) * ACROSS, s, e, part, level);
      }
      along += dirs[i][2];
      for (let k = 0; k < seg; k++) {
        const q = first + k * 2;
        this.tri(q, q + 2, q + 3);
        this.tri(q, q + 3, q + 1);
      }
    }
  }
  // A round bar up the y axis, r0 at the bottom, r1 at the top, its rims cut.
  cyl(r0, r1, h, s, seg = 18, c = 0.0025, opt = {}) {
    c = Math.min(c, r0 * 0.5, r1 * 0.5, h * 0.4);
    this.lathe([[0, -h / 2], [r0 - c, -h / 2], [r0, -h / 2 + c], [r1, h / 2 - c], [r1 - c, h / 2], [0, h / 2]], s, { seg, sharp: 0.8, ...opt });
  }
  ball(r, s, { seg = 18, cut = 1, part = 0, level = 1 } = {}) {
    const p = [];
    for (let i = 0; i <= 10; i++) {
      const a = -Math.PI / 2 + (i / 10) * Math.PI * cut;
      p.push([Math.max(0, Math.cos(a) * r), Math.sin(a) * r]);
    }
    this.lathe(p, s, { seg, sharp: -1, part, level });
  }
  // A ring lying across the y axis.
  torus(R, r, s, { seg = 28, tube = 8, arc = [0, Math.PI * 2], part = 0 } = {}) {
    const p = [];
    for (let i = 0; i <= tube; i++) {
      const a = (i / tube) * Math.PI * 2;
      p.push([R + Math.cos(a) * r, Math.sin(a) * r]);
    }
    this.lathe(p, s, { seg, sharp: -1, arc, part });
  }

  // A cable, hose or bar along `pts` (smoothed through them unless `straight`), r thick. `ribs`: rings along it, a metre's worth.
  tube(pts, r, s, { seg = 8, steps = 0, ribs = 0, straight = false, flat = 1, edge = 0 } = {}) {
    const P = pts.map(p => V3(...p)),
      curve = straight ? null : new THREE.CatmullRomCurve3(P, false, 'centripetal');
    const length = P.slice(1).reduce((l, p, i) => l + p.distanceTo(P[i]), 0);
    const n = straight ? P.length - 1 : steps || Math.max(6, ribs ? Math.ceil(length * ribs * 4) : Math.ceil(length / 0.025));
    const at = [],
      prev = V3(0, 1, 0);
    for (let i = 0; i <= n; i++) {
      const p = straight ? P[i].clone() : curve.getPoint(i / n),
        t = straight ? P[Math.min(i + 1, n)].clone().sub(P[Math.max(i - 1, 0)]).normalize() : curve.getTangent(i / n);
      if (!i && Math.abs(t.y) > 0.9) prev.set(0, 0, 1);
      const x = prev.clone().cross(t).normalize(),
        y = t.clone().cross(x).normalize();
      prev.copy(y);
      at.push([p, x, y]);
    }
    const first = this.out.count,
      o = this.rnd();
    let along = 0;
    at.forEach(([p, x, y], i) => {
      if (i) along += p.distanceTo(at[i - 1][0]);
      const R = r * (ribs ? 1 + 0.1 * Math.cos((i * Math.PI) / 2) : 1);
      for (let k = 0; k <= seg; k++) {
        const a = (k / seg) * Math.PI * 2,
          c = Math.cos(a),
          q = Math.sin(a) * flat;
        this.v(p.x + (x.x * c + y.x * q) * R, p.y + (x.y * c + y.y * q) * R, p.z + (x.z * c + y.z * q) * R, x.x * c + (y.x * q) / flat, x.y * c + (y.y * q) / flat, x.z * c + (y.z * q) / flat, o + a * r * ACROSS, along * ACROSS, s, edge);
      }
    });
    for (let i = 0; i < n; i++)
      for (let k = 0; k < seg; k++) {
        const q = first + i * (seg + 1) + k;
        this.tri(q, q + 1, q + seg + 2);
        this.tri(q, q + seg + 2, q + seg + 1);
      }
    // its ends, closed
    const ends = [];
    for (const [i, turn] of [[0, 1], [n, 0]]) {
      const [p, x, y] = at[i],
        rim = [0, 1, 2, 3, 4, 5, 6, 7].map(j => p.clone().addScaledVector(x, Math.cos((j * Math.PI) / 4) * r).addScaledVector(y, Math.sin((j * Math.PI) / 4) * flat * r).toArray());
      const t = x.clone().cross(y).multiplyScalar(turn ? -1 : 1),
        m = this.v(p.x, p.y, p.z, t.x, t.y, t.z, 0, 0, s);
      ends.push(['tube', rim, p.toArray(), at[i ? n - 1 : 1][0].toArray(), first]);
      for (let k = 0; k < seg; k++) {
        const q = [k, k + 1].map(j => {
          const a = (j / seg) * Math.PI * 2,
            c = Math.cos(a),
            z = Math.sin(a) * flat;
          return this.v(p.x + (x.x * c + y.x * z) * r, p.y + (x.y * c + y.y * z) * r, p.z + (x.z * c + y.z * z) * r, t.x, t.y, t.z, c * r * ACROSS, z * r * ACROSS, s);
        });
        turn ? this.tri(m, q[1], q[0]) : this.tri(m, q[0], q[1]);
      }
    }
    for (const e of ends) this.end(...e);
  }

  // A beam along `pts` with corners mitred: `w` across, `h` deep (deep points at `to`, the middle of the cabin), its long edges cut.
  beam(pts, w, h, s, { closed = false, to = [0, 0, 0], r = 0.004, caps = true, off: rise = 0 } = {}) {
    const P = pts.map(p => V3(...p)),
      n = P.length,
      T = V3(...to);
    const pr = [];
    const c = Math.min(r, w * 0.3, h * 0.3),
      W = w / 2,
      H = h / 2;
    // the outline, corner by corner with the normal of the side it starts
    pr.push([-W + c, -H, 0, -1], [W - c, -H, 0, -1], [W, -H + c, 1, 0], [W, H - c, 1, 0], [W - c, H, 0, 1], [-W + c, H, 0, 1], [-W, H - c, -1, 0], [-W, -H + c, -1, 0]);
    // (`off`: moved that far towards `to`, for a strip along another beam)
    for (const q of pr) q[1] += rise;
    const rings = P.map((p, i) => {
      const a = closed ? P[(i + n - 1) % n] : P[Math.max(0, i - 1)],
        b = closed ? P[(i + 1) % n] : P[Math.min(n - 1, i + 1)];
      const d0 = p.clone().sub(a),
        d1 = b.clone().sub(p);
      if (d0.lengthSq() < 1e-12) d0.copy(d1);
      if (d1.lengthSq() < 1e-12) d1.copy(d0);
      d0.normalize();
      d1.normalize();
      const t = d0.clone().add(d1).normalize(),
        y = T.clone().sub(p);
      y.addScaledVector(t, -y.dot(t)).normalize();
      const x = t.clone().cross(y).normalize(),
        // (the mitre widens the beam in the plane it bends in)
        bend = d1.clone().sub(d0),
        k = 1 / Math.max(0.5, t.dot(d1));
      if (bend.lengthSq() > 1e-8) bend.normalize();
      return { p, x, y, bend, k };
    });
    const pt = (R, [u, v]) => {
      const q = V3(0, 0, 0).addScaledVector(R.x, u).addScaledVector(R.y, v),
        along = q.dot(R.bend);
      return q.addScaledVector(R.bend, along * (R.k - 1)).add(R.p).toArray();
    };
    const nm = (R, x, y) => V3(0, 0, 0).addScaledVector(R.x, x).addScaledVector(R.y, y).toArray();
    const off = [this.rnd(), this.rnd()],
      from = this.out.count,
      ends = [];
    let along = 0;
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const A = rings[i],
        B = rings[(i + 1) % n],
        len = A.p.distanceTo(B.p);
      for (let k = 0; k < 8; k++) {
        const a = pr[k],
          b = pr[(k + 1) % 8],
          edge = k % 2 ? 1 : 0,
          na = [a[2], a[3]],
          nb = edge ? [b[2], b[3]] : na;
        const u0 = off[0] + k * 0.31,
          u1 = u0 + Math.hypot(a[0] - b[0], a[1] - b[1]) * ACROSS,
          v0 = off[1] + along * ACROSS,
          v1 = v0 + len * ACROSS;
        this.face(pt(A, a), pt(B, a), pt(B, b), pt(A, b), s, { edge, n: [nm(A, ...na), nm(B, ...na), nm(B, ...nb), nm(A, ...nb)], uv: [[u0, v0], [u0, v1], [u1, v1], [u1, v0]] });
      }
      along += len;
    }
    if (!closed && caps)
      for (const [R, sgn] of [[rings[0], -1], [rings[n - 1], 1]]) {
        const t = R.x.clone().cross(R.y).multiplyScalar(-1),
          d = t.multiplyScalar(-sgn);
        ends.push(['beam', pr.map(p => pt(R, p)), pt(R, [0, rise]), pt(sgn < 0 ? rings[1] : rings[n - 2], [0, rise]), from]);
        const c0 = this.v(...pt(R, [0, rise]), -d.x, -d.y, -d.z, 0, 0, s),
          q = pr.map(p => this.v(...pt(R, p), -d.x, -d.y, -d.z, p[0] * ACROSS, p[1] * ACROSS, s));
        for (let k = 0; k < 8; k++) sgn < 0 ? this.tri(c0, q[k], q[(k + 1) % 8]) : this.tri(c0, q[(k + 1) % 8], q[k]);
      }
    for (const e of ends) this.end(...e);
  }

  // A flat shape cut from plate: `pts` [x, y] running to the left, `d` thick, its front at z 0 and its rim cut. `holes`:
  // more of the same. `back`: whether it has one.
  prism(pts, d, s, r = 0.004, { holes = [], back = false, uv = null } = {}) {
    const inset = (list, by) => {
      const n = list.length;
      return list.map((p, i) => {
        const a = list[(i + n - 1) % n],
          b = list[(i + 1) % n];
        const e0 = [p[0] - a[0], p[1] - a[1]],
          e1 = [b[0] - p[0], b[1] - p[1]],
          l0 = Math.hypot(...e0) || 1,
          l1 = Math.hypot(...e1) || 1;
        const n0 = [-e0[1] / l0, e0[0] / l0],
          n1 = [-e1[1] / l1, e1[0] / l1],
          k = by / Math.max(0.35, 1 + n0[0] * n1[0] + n0[1] * n1[1]);
        return [p[0] + (n0[0] + n1[0]) * k, p[1] + (n0[1] + n1[1]) * k];
      });
    };
    const loops = [pts, ...holes.map(h => h.slice().reverse())],
      top = loops.map(l => inset(l, r));
    const flat = l => l.map(p => new THREE.Vector2(p[0], p[1]));
    const all = top.flat(),
      faces = THREE.ShapeUtils.triangulateShape(flat(top[0]), top.slice(1).map(flat)),
      o = [this.rnd(), this.rnd()];
    for (const [z, nz] of back ? [[0, 1], [-d, -1]] : [[0, 1]]) {
      const first = this.out.count;
      for (const p of all) this.v(p[0], p[1], z, 0, 0, nz, ...(uv ? uv(p[0], p[1]) : [o[0] + p[0] * ACROSS, o[1] + p[1] * ACROSS]), s);
      for (const [a, b, c] of faces) {
        const A = all[a],
          B = all[b],
          C = all[c],
          left = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) > 0;
        left === nz > 0 ? this.tri(first + a, first + b, first + c) : this.tri(first + a, first + c, first + b);
      }
    }
    const S = uv ? { ...s, of: PAINT } : s;
    loops.forEach((l, k) => {
      const n = l.length;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n,
          a = l[i],
          b = l[j],
          x = b[0] - a[0],
          y = b[1] - a[1],
          q = Math.hypot(x, y) || 1,
          out = [y / q, -x / q, 0];
        this.face([a[0], a[1], -r], [b[0], b[1], -r], [...top[k][j], 0], [...top[k][i], 0], S, { edge: 1, n: [out, out, [0, 0, 1], [0, 0, 1]], cell: 0.3 });
        if (d > r) this.face([a[0], a[1], -d], [b[0], b[1], -d], [b[0], b[1], -r], [a[0], a[1], -r], S, { n: [out, out, out, out] });
      }
    });
  }

  // Padding: a block w by h by d with every side swelling, for seats, rests and rolls.
  pad(w, h, d, s, puff = 0.35, N = 9) {
    const F = [[0, 1, 2, 1], [0, 1, 2, -1], [1, 2, 0, 1], [1, 2, 0, -1], [2, 0, 1, 1], [2, 0, 1, -1]],
      size = [w / 2, h / 2, d / 2],
      pw = 2 + (1 - puff) * 6;
    for (const [a, b, c, sg] of F) {
      const first = this.out.count,
        o = [this.rnd(), this.rnd()],
        // (how far along the skin each row is, so that its picture is not drawn out where the pad rounds off)
        along = [a, b].map(e => {
          const at = [0];
          let was = null;
          for (let i = 0; i <= N; i++) {
            const t = (i / N) * 2 - 1,
              l = (Math.abs(t) ** pw + 1) ** (1 / pw),
              now = [(t / l) * size[e], size[c] / l];
            if (was) at.push(at[i - 1] + Math.hypot(now[0] - was[0], now[1] - was[1]));
            was = now;
          }
          return at.map(x => x - at[N] / 2);
        });
      for (let j = 0; j <= N; j++)
        for (let i = 0; i <= N; i++) {
          const u = (i / N) * 2 - 1,
            v = ((j / N) * 2 - 1) * sg,
            p = [0, 0, 0];
          p[a] = u;
          p[b] = v;
          p[c] = sg;
          const l = (Math.abs(p[0]) ** pw + Math.abs(p[1]) ** pw + Math.abs(p[2]) ** pw) ** (1 / pw),
            q = p.map(x => x / l),
            n = q.map((x, k) => (Math.sign(x) * Math.abs(x) ** (pw - 1)) / size[k]);
          this.v(q[0] * size[0], q[1] * size[1], q[2] * size[2], ...n, o[0] + along[0][i] * ACROSS, o[1] + along[1][j] * sg * ACROSS, s, 0.25);
        }
      for (let j = 0; j < N; j++)
        for (let i = 0; i < N; i++) {
          const q = first + j * (N + 1) + i;
          this.tri(q, q + 1, q + N + 2);
          this.tri(q, q + N + 2, q + N + 1);
        }
    }
  }

  // ---- what the sheet has drawn on it
  // A flat piece of the sheet, w by h, facing z, at the middle.
  card(region, w, h, { z = 0, part = 0, level = 1, tint = null } = {}) {
    const s = tint ? { ...SHEETED, c: tint } : SHEETED,
      [u0, v0, u1, v1] = region.uv;
    this.face([-w / 2, -h / 2, z], [w / 2, -h / 2, z], [w / 2, h / 2, z], [-w / 2, h / 2, z], s, { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], part, level });
  }
  // A panel: a plate w by h (metres) let into what it is on, its face painted by `draw` (Sheet's pen, in centimetres).
  panel(w, h, draw, rim, { d = 0.006, r = 0.0025, dots = DOTS } = {}) {
    const R = this.sheet.region(w * 100, h * 100, draw, dots);
    this.box(w + 0.006, h + 0.006, d, rim, r, { no: '-z' });
    this.card(R, w - 0.002, h - 0.002, { z: d / 2 + 0.0008 });
    return R;
  }
  // A lamp or a lit key: a small block whose face shines in `color` as the lamp `name` does. `level`: how bright.
  lamp(w, h, d, hex, name = 'panel', { round = false, level = 1.6, body = null } = {}) {
    const s = { of: SHEET, c: rgb(hex).map(v => v + 0.02), metal: 0, rough: 0.3 },
      part = LAMP[name],
      [u, v] = this.sheet.white;
    if (body) round ? this.at(0, 0, d * 0.2, Math.PI / 2, 0, 0, () => this.cyl(w * 0.64, w * 0.6, d * 0.9, body, w > 0.018 ? 26 : 14, 0.0012)) : this.box(w + 0.004, h + 0.004, d, body, 0.0012);
    if (round) {
      const first = this.out.count,
        n = w > 0.018 ? 24 : 12;
      for (let j = 0; j <= 3; j++)
        for (let i = 0; i <= n; i++) {
          const a = (i / n) * Math.PI * 2,
            b = (j / 3) * Math.PI * 0.5,
            r = Math.cos(b);
          this.v(Math.cos(a) * r * w * 0.5, Math.sin(a) * r * w * 0.5, (body ? d * 0.6 : 0.0003) + Math.sin(b) * w * 0.28, Math.cos(a) * r, Math.sin(a) * r, Math.sin(b), u, v, s, 0, part, level);
        }
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < n; i++) {
          const q = first + j * (n + 1) + i;
          this.tri(q, q + 1, q + n + 2);
          this.tri(q, q + n + 2, q + n + 1);
        }
      return;
    }
    const X = w / 2,
      Y = h / 2,
      z0 = d / 2 - 0.0005,
      z = d / 2 + 0.0016,
      c = 0.0012,
      uv = [[u, v], [u, v], [u, v], [u, v]],
      o = { uv, part, level, cell: 1 };
    this.face([-X + c, -Y + c, z], [X - c, -Y + c, z], [X - c, Y - c, z], [-X + c, Y - c, z], s, o);
    this.face([-X, -Y, z0], [X, -Y, z0], [X - c, -Y + c, z], [-X + c, -Y + c, z], s, o);
    this.face([X, -Y, z0], [X, Y, z0], [X - c, Y - c, z], [X - c, -Y + c, z], s, o);
    this.face([X, Y, z0], [-X, Y, z0], [-X + c, Y - c, z], [X - c, Y - c, z], s, o);
    this.face([-X, Y, z0], [-X, -Y, z0], [-X + c, -Y + c, z], [-X + c, Y - c, z], s, o);
  }

  // One of the three live screens (0 sensors, 1 target, 2 the craft's own state), `size` times its usual size, facing z.
  screen(bay, size = 1) {
    this.screens.push({ bay, size, m: this.m.clone() });
  }
  // A line of light, `h` wide, bent along `path` in one piece and turned to the pilot all the way.
  ribbon(path, h, d, hex, name = 'panel', level = 1.2) {
    const s = { of: SHEET, c: rgb(hex).map(v => v + 0.02), metal: 0, rough: 0.3 },
      [u, v] = this.sheet.white,
      first = this.out.count;
    path.forEach((p, i) => {
      const t = V3(...path[Math.min(path.length - 1, i + 1)]).sub(_b.set(...path[Math.max(0, i - 1)])).normalize(),
        n = V3(...p).negate().addScaledVector(t, V3(...p).dot(t)).normalize(),
        up = n.clone().cross(t).multiplyScalar(h / 2);
      for (const [q, f] of [[-1, 0], [-0.7, 1], [0.7, 1], [1, 0]]) this.v(p[0] + up.x * q + n.x * d * f, p[1] + up.y * q + n.y * d * f, p[2] + up.z * q + n.z * d * f, n.x, n.y, n.z, u, v, s, 0, LAMP[name], level);
    });
    for (let i = 0; i < path.length - 1; i++) for (let q = 0; q < 3; q++) {
      const a = first + i * 4 + q;
      this.tri(a, a + 4, a + 5);
      this.tri(a, a + 5, a + 1);
    }
  }
  // The targeting computer's screen, or with `pair` the second one some craft have (sfcockpitscopes.js).
  scopeScreen(size, round = false, pair = false) {
    this.scopes.push({ size, round, pair, m: this.m.clone() });
  }
  // A lit legend: letters on a pane that lights as the lamp `name` does, and is dull while it is out.
  sign(text, w, h, hex, name, { ink = '#d3cfc2', size = 0, level = 4 } = {}) {
    // (its pane is dark glass that only shines from behind; the letters are cut in it, and shine faintly whatever it does: pale on the dark
    // pane while it is out, dark on the bright one while it is lit)
    const css = '#' + [16, 8, 0].map(q => Math.round(((hex >> q) & 255) * 0.47).toString(16).padStart(2, '0')).join(''),
      R = this.sheet.region(w * 100, h * 100, p => {
        p.rect(0, 0, p.w, p.h, { color: css, high: 0, rough: 0.3, lit: 0.9 });
        if (!text) return;
        const script = TOLD.has(name) ? '' : p.s.script,
          t = p.s.words[text] ?? text;
        p.text(t, p.w / 2, p.h / 2, Math.min(size || p.h * 0.5, signFits(t, p.w, script)), ink, { lit: 0.1, script });
      });
    this.box(w + 0.005, h + 0.005, 0.005, DARK, 0.0015, { no: '-z' });
    this.card(R, w, h, { z: 0.0032, part: LAMP[name], level });
  }

  // A bar of `n` lit pieces, w by h, filled from the bottom as far as the level `name` goes.
  bar(w, h, hex, name, { n = 12, level = 3.4 } = {}) {
    const css = '#' + hex.toString(16).padStart(6, '0'),
      R = this.sheet.region(w * 100, h * 100, p => {
        p.rect(0, 0, p.w, p.h, { color: '#0a0b0c', high: -0.5, rough: 0.5 });
        for (let i = 0; i < n; i++) p.rect(0.04, (i * p.h) / n + 0.05, p.w - 0.08, p.h / n - 0.1, { color: css, high: -0.2, rough: 0.25, lit: 0.9 });
      }),
      [u0, v0, u1, v1] = R.uv;
    for (let i = 0; i < n; i++) {
      const a = i / n,
        b = (i + 1) / n,
        v = k => v0 + (v1 - v0) * k;
      this.face([-w / 2, (a - 0.5) * h, 0], [w / 2, (a - 0.5) * h, 0], [w / 2, (b - 0.5) * h, 0], [-w / 2, (b - 0.5) * h, 0], { ...SHEETED, c: [0.26, 0.26, 0.26] }, { uv: [[u0, v(a)], [u1, v(a)], [u1, v(b)], [u0, v(b)]], part: LAMP[name], level, edge: (i + 0.5) / n });
    }
  }

  // ---- small parts
  // A bolt with a cut across it, its head facing z.
  bolt(r, s, turn = this.rnd() * 3) {
    this.at(0, 0, 0, 0, 0, turn, () => {
      this.at(0, 0, r * 0.25, Math.PI / 2, 0, 0, () => this.lathe([[r, -r * 0.8], [r, r * 0.12], [r * 0.72, r * 0.3], [0, r * 0.3]], s, { seg: 6, sharp: 0.9 }));
    });
  }
  // Bolts from a to b, n of them, their heads to `face` (a direction).
  bolts(a, b, n, r, s, face) {
    const q = new THREE.Quaternion().setFromUnitVectors(V3(0, 0, 1), V3(...face).normalize());
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) : 0.5;
      this.stack.push(this.m.clone());
      _m.compose(V3(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k), q, V3(1, 1, 1));
      this.m.multiply(_m);
      this.bolt(r, s);
      this.m = this.stack.pop();
    }
  }
  // A lever switch in its collar, thrown up or down, facing z.
  toggle(s, up = true, long = 0.016) {
    this.at(0, 0, 0.002, Math.PI / 2, 0, 0, () => this.lathe([[0.0062, -0.002], [0.0062, 0.0012], [0.0048, 0.0026], [0.003, 0.0026]], s, { seg: 10 }));
    this.at(0, 0, 0.003, up ? Math.PI / 2 - 0.45 : Math.PI / 2 + 0.3, 0, 0, () => this.lathe([[0.0017, 0], [0.0026, long * 0.75], [0.003, long * 0.9], [0.0018, long], [0, long]], s, { seg: 8, sharp: 0 }));
  }
  // A knob to turn, facing z, with a mark on its rim.
  knob(r, h, s, mark = null) {
    this.at(0, 0, h / 2, Math.PI / 2, 0, 0, () => this.lathe([[r * 1.12, -h / 2], [r * 1.12, -h * 0.3], [r, -h * 0.25], [r * 0.92, h * 0.4], [r * 0.8, h / 2], [0, h / 2]], s, { seg: 14 }));
    if (mark) this.at(0, r * 0.45, h + 0.0006, () => this.box(r * 0.16, r * 0.8, 0.0012, mark, 0.0003));
  }
  // A bar to hold on to, `l` long between its feet, standing `h` off along z.
  grab(l, h, r, s, foot = s) {
    this.tube([[-l / 2, 0, 0], [-l / 2, 0, h * 0.7], [-l / 2 + h * 0.35, 0, h], [0, 0, h], [l / 2 - h * 0.35, 0, h], [l / 2, 0, h * 0.7], [l / 2, 0, 0]], r, s, { steps: 22, seg: r > 0.0085 ? 14 : 8 });
    for (const e of [-1, 1]) this.at((e * l) / 2, 0, 0.002, () => this.box(r * 4.4, r * 4.4, 0.005, foot, 0.0015));
  }
  // Webbing along `pts`, `w` wide, lying with its face to `up`.
  strap(pts, w, s, up = [0, 0, 1], thick = 0.0028) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => V3(...p)), false, 'centripetal'),
      n = Math.max(6, Math.ceil(c.getLength() / 0.02)),
      U = V3(...up),
      rows = [];
    for (let i = 0; i <= n; i++) {
      const p = c.getPoint(i / n),
        t = c.getTangent(i / n),
        x = t.clone().cross(U).normalize(),
        y = x.clone().cross(t).normalize();
      rows.push([p, x, y]);
    }
    const from = this.out.count;
    let along = 0;
    const o = this.rnd();
    for (let i = 0; i < n; i++) {
      const [p, x, y] = rows[i],
        [q, x1, y1] = rows[i + 1],
        l = p.distanceTo(q);
      const at = (P, X, Y, e, h) => P.clone().addScaledVector(X, (e * w) / 2).addScaledVector(Y, h).toArray();
      const v0 = along * ACROSS * 2.2,
        v1 = (along + l) * ACROSS * 2.2;
      const N = [y, y, y1, y1].map(v => v.toArray());
      this.face(at(p, x, y, -1, thick), at(p, x, y, 1, thick), at(q, x1, y1, 1, thick), at(q, x1, y1, -1, thick), s, { n: N, uv: [[o, v0], [o + w * ACROSS * 2.2, v0], [o + w * ACROSS * 2.2, v1], [o, v1]], cell: 1 });
      for (const e of [-1, 1]) {
        const a = at(p, x, y, e, 0),
          b = at(q, x1, y1, e, 0),
          cc = at(q, x1, y1, e, thick),
          d = at(p, x, y, e, thick);
        e > 0 ? this.face(a, b, cc, d, s, { cell: 1, edge: 1 }) : this.face(d, cc, b, a, s, { cell: 1, edge: 1 });
      }
      along += l;
    }
    for (const i of [0, n]) this.end('strap', [-0.5, -0.2, 0.2, 0.5].map(q => rows[i][0].clone().addScaledVector(rows[i][1], q * w).toArray()), rows[i][0].toArray(), rows[i ? n - 1 : 1][0].toArray(), from);
  }

  // ---- windows
  // A pane, its corners in order round it: light comes in through it, and it has glass.
  pane(...pts) {
    const at = pts.map(p => V3(...p).applyMatrix4(this.m).toArray());
    this.windows.push(at);
    const was = this.out;
    this.out = this.glass;
    const s = { of: 0, c: [1, 1, 1], metal: 0, rough: 0.1 },
      A = V3(...pts[0]),
      n = V3(...pts[1]).sub(A).cross(V3(...pts[2]).sub(A)).normalize();
    const u = Math.abs(n.y) > 0.6 ? p => [p[0], p[2]] : Math.abs(n.x) > 0.6 ? p => [p[2], p[1]] : p => [p[0], p[1]];
    const first = this.out.count;
    for (const p of pts) this.v(...p, n.x, n.y, n.z, u(p)[0] * 1.6, u(p)[1] * 1.6, s);
    for (let i = 1; i < pts.length - 1; i++) this.tri(first, first + i, first + i + 1);
    this.out = was;
    this.paneAt.push(first);
  }

  // ---- finishing
  // Glass blown in one piece has no edge where two of its panes meet: they share what the light falls on, and the wiped marks
  // run on over the joint. (Panes at more than 40 degrees are two pieces, with a bar between them, unless the cabin says otherwise: `blown`.)
  smoothGlass() {
    const { pos, nor, uv, count } = this.glass,
      from = [...this.paneAt, count],
      at = new Map(),
      face = [],
      names = []; // (its corners, by where they are)
    for (let f = 0; f < from.length - 1; f++) {
      const o = from[f] * 3,
        n = nor.slice(o, o + 3),
        s = n[0] * pos[o] + n[1] * pos[o + 1] + n[2] * pos[o + 2] > 0 ? -1 : 1; // (all of them towards the pilot)
      face.push(n.map(v => v * s));
      names.push([]);
      for (let v = from[f]; v < from[f + 1]; v++) {
        const key = [0, 1, 2].map(i => Math.round(pos[v * 3 + i] * 2000)).join();
        if (!at.has(key)) at.set(key, new Set());
        at.get(key).add(f);
        names[f].push(key);
      }
    }
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    face.forEach((n, f) => {
      const next = names[f].map(key => [...at.get(key)].filter(g => dot(face[g], n) > this.blown)),
        joined = next.some(l => l.length > 1);
      next.forEach((l, i) => {
        const v = from[f] + i,
          sum = [0, 1, 2].map(j => l.reduce((q, g) => q + face[g][j], 0)),
          d = Math.hypot(...sum) || 1,
          [x, y, z] = pos.slice(v * 3, v * 3 + 3),
          r = Math.hypot(x, y, z); // (laid out as seen from below: no seam and no kink but straight under him)
        for (let j = 0; j < 3; j++) nor[v * 3 + j] = sum[j] / d;
        if (joined) (uv[v * 2] = (x / (r + y)) * 1.3), (uv[v * 2 + 1] = (z / (r + y)) * 1.3);
      });
    });
  }
  // Which way the pilot sees a part of the cabin, a degree at a time (sfpanels.js): across from -180, up from -90.
  panels() {
    const out = new Uint8Array(361 * 181),
      p = this.inside.pos,
      idx = this.inside.idx,
      D = 180 / Math.PI;
    for (let t = 0; t < idx.length; t += 3) {
      const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
      const near = Math.max(0.1, Math.hypot(p[a], p[a + 1], p[a + 2])),
        l = Math.max(Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]), Math.hypot(p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2])),
        n = Math.max(1, Math.min(40, Math.ceil((l / near) * D * 1.4)));
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) {
          const u = i / n,
            v = j / n,
            x = p[a] + (p[b] - p[a]) * u + (p[c] - p[a]) * v,
            y = p[a + 1] + (p[b + 1] - p[a + 1]) * u + (p[c + 1] - p[a + 1]) * v,
            z = p[a + 2] + (p[b + 2] - p[a + 2]) * u + (p[c + 2] - p[a + 2]) * v;
          out[(Math.round(Math.asin(y / (Math.hypot(x, y, z) || 1)) * D) + 90) * 361 + Math.round(Math.atan2(x, -z) * D) + 180] = 1;
        }
    }
    // (the live screens are drawn apart from the cabin, over openings in its boards: sfcockpitview.js buildCabin)
    const q = new THREE.Vector3();
    for (const { m, size } of this.screens) {
      const w = 0.16 * size,
        h = 0.118 * size;
      for (let i = 0; i <= 40; i++)
        for (let j = 0; j <= 40; j++) {
          q.set((i / 40 - 0.5) * w, (j / 40 - 0.5) * h, 0).applyMatrix4(m);
          out[(Math.round(Math.asin(q.y / (q.length() || 1)) * D) + 90) * 361 + Math.round(Math.atan2(q.x, -q.z) * D) + 180] = 1;
        }
    }
    return out;
  }

  // Shade in the corners: how much of the room about each point is free, from a map of where the parts are.
  shade() {
    const N = 112,
      size = 2.3,
      c = size / N,
      solid = new Uint8Array(N * N * N),
      at = v => Math.floor((v + size / 2) / c);
    const put = (x, y, z) => {
      const i = at(x),
        j = at(y),
        k = at(z);
      if (i >= 0 && j >= 0 && k >= 0 && i < N && j < N && k < N) solid[(k * N + j) * N + i] = 1;
    };
    const shapes = [this.inside, ...this.moving.filter(m => !m.hull).map(m => m.shape)];
    for (const s of [this.inside])
      for (let t = 0; t < s.idx.length; t += 3) {
        const [a, b, d] = [s.idx[t] * 3, s.idx[t + 1] * 3, s.idx[t + 2] * 3],
          p = s.pos;
        const l = Math.max(Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]), Math.hypot(p[d] - p[a], p[d + 1] - p[a + 1], p[d + 2] - p[a + 2])),
          n = Math.min(60, Math.ceil(l / (c * 0.8)));
        for (let i = 0; i <= n; i++)
          for (let j = 0; j <= n - i; j++) {
            const u = i / (n || 1),
              v = j / (n || 1);
            put(p[a] + (p[b] - p[a]) * u + (p[d] - p[a]) * v, p[a + 1] + (p[b + 1] - p[a + 1]) * u + (p[d + 1] - p[a + 1]) * v, p[a + 2] + (p[b + 2] - p[a + 2]) * u + (p[d + 2] - p[a + 2]) * v);
          }
      }
    const dirs = [];
    for (let i = 0; i < 14; i++) {
      const y = 1 - (2 * i + 1) / 14,
        a = i * 2.39996,
        r = Math.sqrt(1 - y * y);
      dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    }
    // (and a finer one, for what lies close over an edge: nothing rubs its paint off under a lip)
    const M = 460,
      e = size / M,
      close = new Uint8Array((M * M * M) >> 3),
      cell = v => Math.floor((v + size / 2) / e);
    for (let t = 0, s = this.inside, p = s.pos; t < s.idx.length; t += 3) {
      const [a, b, d] = [s.idx[t] * 3, s.idx[t + 1] * 3, s.idx[t + 2] * 3];
      const l = Math.max(Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]), Math.hypot(p[d] - p[a], p[d + 1] - p[a + 1], p[d + 2] - p[a + 2]), Math.hypot(p[d] - p[b], p[d + 1] - p[b + 1], p[d + 2] - p[b + 2])),
        n = Math.min(250, Math.ceil(l / (e * 0.9))) || 1;
      const [ux, uy, uz] = [0, 1, 2].map(q => (p[b + q] - p[a + q]) / n),
        [wx, wy, wz] = [0, 1, 2].map(q => (p[d + q] - p[a + q]) / n);
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n - i; j++) {
          const x = cell(p[a] + ux * i + wx * j),
            y = cell(p[a + 1] + uy * i + wy * j),
            z = cell(p[a + 2] + uz * i + wz * j);
          if (x < 0 || y < 0 || z < 0 || x >= M || y >= M || z >= M) continue;
          const at = (z * M + y) * M + x;
          close[at >> 3] |= 1 << (at & 7);
        }
    }
    const covered = (x, y, z, nx, ny, nz) => {
      for (let q = 0.009; q < 0.025; q += 0.004) {
        const [i, j, k] = [cell(x + nx * q), cell(y + ny * q), cell(z + nz * q)];
        if (i < 0 || j < 0 || k < 0 || i >= M || j >= M || k >= M) return false;
        const at = (k * M + j) * M + i;
        if (close[at >> 3] & (1 << (at & 7))) return true;
      }
      return false;
    };
    const seen = new Map();
    for (const s of shapes)
      for (let v = 0; v < s.count; v++) {
        const o = v * 3,
          nx = s.nor[o],
          ny = s.nor[o + 1],
          nz = s.nor[o + 2],
          x = s.pos[o],
          y = s.pos[o + 1],
          z = s.pos[o + 2];
        const key = ((((Math.round(x * 250) * 73856093) ^ (Math.round(y * 250) * 19349663) ^ (Math.round(z * 250) * 83492791)) >>> 0) * 64 + (Math.round(nx * 1.5) + 2) * 16 + (Math.round(ny * 1.5) + 2) * 4 + Math.round(nz * 1.5) + 2) | 0;
        let k = seen.get(key);
        if (k === undefined) {
          let free = 0,
            all = 0;
          for (const d of dirs) {
            const f = d[0] * nx + d[1] * ny + d[2] * nz;
            if (f < 0.1) continue;
            all += f;
            let open = 1;
            for (let q = 1; q <= 9; q++) {
              const l = c * (1.2 + q * 1.15),
                i = at(x + nx * c * 0.9 + d[0] * l),
                j = at(y + ny * c * 0.9 + d[1] * l),
                h = at(z + nz * c * 0.9 + d[2] * l);
              if (i < 0 || j < 0 || h < 0 || i >= N || j >= N || h >= N) break;
              if (solid[(h * N + j) * N + i]) {
                open = (q - 1) / 10;
                break;
              }
            }
            free += f * open;
          }
          k = all ? 0.22 + 0.78 * Math.min(1, (free / all) * 1.25) : 1;
          seen.set(key, k);
        }
        if (s === this.inside && s.look[v * 4] === PAINT && s.look[v * 4 + 3] >= 1 && k > 0.4 && covered(x, y, z, nx, ny, nz)) k = 0.4;
        s.tint[v * 4 + 3] = k;
      }
  }
}
const DARK = paint(0x1c1d1f, 0.6);
const SHEETED = { of: SHEET, c: [1, 1, 1], metal: 0, rough: 0.5 };

// A Shape as arrays the card takes, and those as geometry.
// Its faces are put in order from the pilot's eye outwards: the eye stays where it is, so what is hidden is never drawn.
export function packShape(s) {
  const f = a => new Float32Array(a),
    p = s.pos,
    n = s.idx.length / 3,
    far = new Float32Array(n),
    order = new Uint32Array(n);
  for (let t = 0; t < n; t++) {
    const [a, b, c] = [s.idx[t * 3] * 3, s.idx[t * 3 + 1] * 3, s.idx[t * 3 + 2] * 3];
    far[t] = Math.hypot(p[a] + p[b] + p[c], p[a + 1] + p[b + 1] + p[c + 1], p[a + 2] + p[b + 2] + p[c + 2]);
    order[t] = t;
  }
  order.sort((x, y) => far[x] - far[y]);
  const idx = s.count > 65535 ? new Uint32Array(n * 3) : new Uint16Array(n * 3);
  order.forEach((t, i) => {
    for (let k = 0; k < 3; k++) idx[i * 3 + k] = s.idx[t * 3 + k];
  });
  return { position: f(s.pos), normal: f(s.nor), uv: f(s.uv), tint: f(s.tint), look: f(s.look), part: f(s.part), index: idx };
}
const PER = { position: 3, normal: 3, uv: 2, tint: 4, look: 4, part: 2 };
export function geometryOf(packed) {
  const g = new THREE.BufferGeometry();
  for (const n in PER) g.setAttribute(n, new THREE.BufferAttribute(packed[n], PER[n]));
  g.setIndex(new THREE.BufferAttribute(packed.index, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20); // (always drawn: not worth measuring)
  return g;
}

// ---------------------------------------------------------------- the sheet

// One picture has every panel of a cabin on it: what is printed on each, how high its parts stand, how rough they are and
// what of it is lit. `region` finds room for a panel and has it drawn, with a pen that works in centimetres from the
// panel's lower left.
class Sheet {
  constructor() {
    this.top = new Uint16Array(SHEET_W >> 3).fill(2); // how far down each strip of 8 dots is taken
    this.top.fill(24, 0, 3);
    this.used = 24;
    this.white = [9 / SHEET_W, 1 - 9 / SHEET_H];
    const page = typeof document !== 'undefined' && typeof document.createElement === 'function';
    if (!page && typeof OffscreenCanvas === 'undefined') return;
    const make = () => {
      const c = page ? document.createElement('canvas') : new OffscreenCanvas(SHEET_W, SHEET_H);
      c.width = SHEET_W;
      c.height = SHEET_H;
      return c.getContext('2d', { willReadFrequently: true });
    };
    this.color = make();
    this.form = make(); // red: height; green: roughness; blue: light
    this.metal = make();
    this.color.fillStyle = '#fff';
    this.color.fillRect(0, 0, 18, 18);
    this.form.fillStyle = 'rgb(128,90,255)';
    this.form.fillRect(0, 0, SHEET_W, SHEET_H);
    this.form.fillStyle = 'rgb(128,128,0)';
    this.form.fillRect(20, 0, SHEET_W, SHEET_H);
    this.form.fillRect(0, 20, SHEET_W, SHEET_H);
  }
  // (`dots`: how fine, for a centimetre. What is only seen by looking back needs less.)
  region(w, h, draw, dots = DOTS) {
    if (!(w > 0 && h > 0)) throw new Error('a panel of no size');
    const pw = Math.ceil(w * dots),
      ph = Math.ceil(h * dots),
      n = Math.ceil((pw + 4) / 8);
    // the place where it can lie highest up
    let x = 0,
      y = 1e9;
    for (let i = 0; i + n <= this.top.length; i++) {
      let t = 0;
      for (let j = 0; j < n && t < y; j++) t = Math.max(t, this.top[i + j]);
      if (t < y) (y = t), (x = i);
    }
    this.top.fill(y + ph + 4, x, x + n);
    x = x * 8 + 2;
    this.used = Math.max(this.used, y + ph + 4);
    if (y + ph > SHEET_H) throw new Error('the cabin has more panels than its sheet has room for');
    if (this.color) draw(new Pen(this, x, y, pw, ph, w, h, dots));
    return { uv: [(x + 0.5) / SHEET_W, 1 - (y + ph - 0.5) / SHEET_H, (x + pw - 0.5) / SHEET_W, 1 - (y + 0.5) / SHEET_H], w, h };
  }
  // The two pictures, bottom row first as textures have them, and no taller (`h`) than was used.
  finish() {
    if (!this.color?.getImageData) return null;
    const H = Math.min(SHEET_H, Math.ceil(this.used / 64) * 64),
      c = this.color.getImageData(0, 0, SHEET_W, H),
      f = this.form.getImageData(0, 0, SHEET_W, H),
      m = this.metal.getImageData(0, 0, SHEET_W, H);
    if (!c?.data) return null;
    const n = SHEET_W * H,
      map = new Uint8Array(n * 4),
      h = new Float32Array(n),
      R = new Float32Array(n),
      T = new Float32Array(n);
    for (let y = 0; y < H; y++) {
      const a = y * SHEET_W,
        b = (H - 1 - y) * SHEET_W;
      for (let x = 0; x < SHEET_W; x++) {
        const i = (a + x) * 4,
          o = b + x;
        map[o * 4] = c.data[i];
        map[o * 4 + 1] = c.data[i + 1];
        map[o * 4 + 2] = c.data[i + 2];
        map[o * 4 + 3] = f.data[i + 2];
        h[o] = f.data[i] / 12;
        R[o] = f.data[i + 1] / 255;
        T[o] = m.data[i + 3] / 255;
      }
    }
    return { map, relief: reliefOf(h, SHEET_W, H, 0.3, R, T), h: H };
  }
}

// How a panel is drawn. Heights: 0 is the panel's face, 1 stands about a millimetre up, -1 as far down.
class Pen {
  constructor(sheet, x, y, pw, ph, w, h, dots) {
    this.dots = dots;
    this.s = sheet;
    this.w = w;
    this.h = h;
    this.layers = [sheet.color, sheet.form, sheet.metal];
    this.o = [x, y + ph];
    this.box = [x - 1, y - 1, pw + 2, ph + 2];
  }
  _in(fn) {
    for (const g of this.layers) {
      g.save();
      g.beginPath();
      g.rect(...this.box);
      g.clip();
      g.setTransform(this.dots, 0, 0, -this.dots, this.o[0], this.o[1]);
    }
    fn(...this.layers);
    for (const g of this.layers) g.restore();
  }
  // A shape of a color, at a height, so rough, shining `lit` (0 to 1), and of `metal`.
  _shape(path, { color = null, high = null, rough = 0.5, lit = 0, metal = 0, alpha = 1, line = 0 }) {
    this._in((c, f, m) => {
      const go = g => {
        g.beginPath();
        path(g);
        if (line) (g.lineWidth = line), (g.lineCap = g.lineJoin = 'round'), g.stroke();
        else g.fill();
      };
      c.globalAlpha = alpha;
      if (color) (c.fillStyle = c.strokeStyle = color), go(c);
      if (high !== null) {
        const v = Math.round(128 + high * 60);
        f.fillStyle = f.strokeStyle = `rgb(${v},${Math.round(rough * 255)},${Math.round(lit * 255)})`;
        go(f);
        m.globalCompositeOperation = metal ? 'source-over' : 'destination-out';
        m.fillStyle = m.strokeStyle = `rgba(255,255,255,${metal || 1})`;
        go(m);
      }
    });
  }
  // The whole panel's face.
  face(color, { rough = 0.5, metal = 0 } = {}) {
    this.rect(0, 0, this.w, this.h, { color, high: 0, rough, metal });
    return this;
  }
  rect(x, y, w, h, o) {
    this._shape(g => (o.r && g.roundRect ? g.roundRect(x, y, w, h, o.r) : g.rect(x, y, w, h)), o);
    return this;
  }
  round(x, y, r, o) {
    this._shape(g => g.arc(x, y, r, 0, Math.PI * 2), o);
    return this;
  }
  line(pts, w, o) {
    this._shape(g => pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))), { ...o, line: w });
    return this;
  }
  poly(pts, o) {
    this._shape(g => (pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))), g.closePath()), o);
    return this;
  }
  // Where two plates meet.
  seam(pts, w = 0.09) {
    return this.line(pts, w, { color: 'rgba(8,8,9,0.85)', high: -0.9, rough: 0.8 });
  }
  screw(x, y, r = 0.22, color = '#8d8f92') {
    const a = (x * 7.3 + y * 3.1) % 3;
    this.round(x, y, r * 1.25, { color: 'rgba(0,0,0,0.5)', high: -0.5, rough: 0.8 });
    this.round(x, y, r, { color, high: 0.35, rough: 0.35, metal: 0.9 });
    return this.line([[x - Math.cos(a) * r * 0.7, y - Math.sin(a) * r * 0.7], [x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7]], r * 0.3, { color: '#1b1b1c', high: -0.4, rough: 0.7 });
  }
  corners(m = 0.4, r = 0.2) {
    for (const x of [m, this.w - m]) for (const y of [m, this.h - m]) this.screw(x, y, r);
    return this;
  }
  // Letters, `size` centimetres high. `lit` ones shine through the panel.
  text(s, x, y, size, color = '#d8d6cc', { lit = 0, align = 'center', font = 'bold', family = 'Arial, Helvetica, sans-serif', turn = 0, wide = 1, script = this.s.script } = {}) {
    s = this.s.words[s] ?? s;
    if (script) return this.write(script, s, x, y, size, color, { lit, align, turn, wide });
    this._in((c, f) => {
      for (const g of [c, f]) {
        g.translate(x, y);
        g.rotate(turn);
        g.scale((size / 100) * wide * 1.38, (-size / 100) * 1.38);
        g.font = `${font} 100px ${family}`;
        g.textAlign = align;
        g.textBaseline = 'middle';
      }
      c.fillStyle = color;
      c.fillText(s, 0, 4);
      if (lit) (f.fillStyle = `rgb(128,120,${Math.round(lit * 255)})`), f.fillText(s, 0, 4);
    });
    return this;
  }
  // The same in the letters of another people (sfletters.js). A line of them is no longer than ours would be, but for a tenth.
  write(script, s, x, y, size, color, { lit = 0, align = 'center', turn = 0, wide = 1 } = {}) {
    const n = lettersWide(s, script),
      q = wide * Math.min(1, Math.max(0.8, (textWide(s) * 1.1) / Math.max(n, 0.1)));
    this._in((c, f) => {
      for (const g of lit ? [c, f] : [c]) {
        g.translate(x, y);
        g.rotate(turn);
        g.scale(size * q, size);
        g.translate(align === 'left' ? 0 : align === 'right' ? -n : -n / 2, -0.5);
        drawLetters(g, s, script, g === c ? color : `rgb(128,120,${Math.round(lit * 255)})`);
      }
    });
    return this;
  }
  // Marks that look like writing: `n` signs of an alphabet of no one's, from `seed`. `kind`: 'block' (straight strokes) or
  // 'hook' (curves and dots).
  marks(x, y, size, n, color, { seed = 1, lit = 0, kind = 'block', gap = 0.25 } = {}) {
    const r = random(seed * 977 + n),
      w = size * 0.7;
    for (let i = 0; i < n; i++) {
      const at = x + i * (w + size * gap),
        o = { color, high: 0.02, rough: 0.5, lit },
        t = size * 0.15;
      if (kind === 'hook') {
        const a = r() * 6;
        this._shape(g => g.arc(at + w / 2, y + size * 0.5, size * 0.34, a, a + 2.4 + r() * 2), { ...o, line: t });
        if (r() < 0.6) this.round(at + w * (0.2 + 0.6 * r()), y + size * (r() < 0.5 ? 0.1 : 0.95), t * 0.7, o);
        continue;
      }
      const P = [[0, 0], [w, 0], [w, size], [0, size], [0, size / 2], [w, size / 2]].map(p => [at + p[0], y + p[1]]);
      let p = (r() * 6) | 0;
      const pts = [P[p]];
      for (let k = 0; k < 3; k++) (p = (p + 1 + ((r() * 4) | 0)) % 6), pts.push(P[p]);
      this.line(pts, t, o);
    }
    return this;
  }
  // A key let into the panel, `lit` or dark, with letters on it if given.
  key(x, y, w, h, color, { lit = 0.8, label = '', ink = '#101010', size = 0.3, body = '#26282b' } = {}) {
    this.rect(x - 0.09, y - 0.09, w + 0.18, h + 0.18, { color: '#0a0a0b', high: -0.7, rough: 0.8, r: 0.08 });
    this.rect(x, y, w, h, { color: body, high: 0.7, rough: 0.45, r: 0.09 });
    this.rect(x + 0.07, y + 0.07, w - 0.14, h - 0.14, { color, high: 0.8, rough: 0.35, lit, r: 0.07 });
    if (label) this.text(label, x + w / 2, y + h / 2, size, ink);
    return this;
  }
  // A dial with a needle: `at` 0 to 1 round it.
  dial(x, y, r, { face = '#0d0e0f', ink = '#d9d5c4', at = 0.6, red = 0.85, lit = 0.35, rim = '#4b4d50', label = '', script = this.s.script } = {}) {
    label = this.s.words[label] ?? label;
    this.round(x, y, r * 1.14, { color: rim, high: 0.8, rough: 0.35, metal: 0.8 });
    this.round(x, y, r, { color: face, high: -0.4, rough: 0.2 });
    const a = k => Math.PI * (1.25 - 1.5 * k),
      p = (k, q) => [x + Math.cos(a(k)) * r * q, y + Math.sin(a(k)) * r * q];
    for (let i = 0; i <= 10; i++) this.line([p(i / 10, i % 5 ? 0.82 : 0.7), p(i / 10, 0.92)], r * 0.05, { color: i / 10 >= red ? '#d8412e' : ink, high: -0.4, rough: 0.3, lit });
    if (label) this.text(label, x, y - r * 0.47, Math.min(0.55, r * 0.32, (r * 1.02) / textWide(label, script)), ink, { lit, script }); // (between the ends of the scale)
    this.line([p(at, -0.15), p(at, 0.78)], r * 0.07, { color: '#f0702a', high: -0.2, rough: 0.4, lit: 0.6 });
    return this.round(x, y, r * 0.13, { color: '#2a2b2d', high: 0.1, rough: 0.5 });
  }
  // Slanted warning stripes.
  hazard(x, y, w, h, a = '#c99a1c', b = '#17171a') {
    this.rect(x, y, w, h, { color: a, high: 0.05, rough: 0.55 });
    const n = Math.ceil((w + h) / h) + 1;
    for (let i = 0; i < n; i += 1) {
      const u = x + i * h - h * 0.5,
        cl = v => Math.max(x, Math.min(x + w, v));
      if (u > x + w) break;
      this.poly([[cl(u), y], [cl(u + h * 0.5), y], [cl(u + h), y + h], [cl(u + h * 0.5), y + h]], { color: b, high: 0.05, rough: 0.55 });
    }
    return this;
  }
  // Slots for air: dark between raised lips.
  vent(x, y, w, h, n, color = '#3a3d41') {
    const p = h / n;
    for (let i = 0; i < n; i++) {
      this.rect(x, y + i * p + p * 0.15, w, p * 0.5, { color: '#050506', high: -1.6, rough: 0.9 });
      this.rect(x, y + i * p + p * 0.65, w, p * 0.24, { color, high: 0.5, rough: 0.45 });
    }
    return this;
  }
  // Rubbing and grease from hands: `n` faint strokes about x, y.
  worn(x, y, r, n = 14, color = 'rgba(190,190,185,0.10)') {
    const q = random(Math.round((x * 13 + y * 7 + r) * 10) + 3);
    for (let i = 0; i < n; i++) {
      const a = x + (q() - 0.5) * 2 * r,
        b = y + (q() - 0.5) * 2 * r,
        t = q() * 6.3,
        l = 0.2 + q() * r * 0.8;
      this._shape(g => (g.moveTo(a, b), g.lineTo(a + Math.cos(t) * l, b + Math.sin(t) * l)), { color, line: 0.02 + q() * 0.05 });
    }
    return this;
  }
}
