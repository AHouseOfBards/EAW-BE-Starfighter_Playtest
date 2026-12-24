// What is wrong with a cabin as it is put together (public/js/game/sfcockpitcabins.js), found by looking from the pilot's
// eye along rays, for tools/test-sf-cabins.mjs. By itself it lists the faults: node tools/sf-cabin-faults.mjs [cabin ...]
import { Kit } from '../public/js/game/sfcockpitkit.js';
import { CABINS } from '../public/js/game/sfcockpitcabins.js';

// The game's view (sfcockpitview.js, PIT_FOV): half its height, a metre ahead. The minimap (sfhud.js) lies in its lower left.
const HALF = Math.tan((24.5 * Math.PI) / 180),
  VH = (HALF * 2) / 100,
  MAP = { x: 22.4 * VH, y: 22 * VH },
  ASPECTS = [16 / 9, 3440 / 1440];
// How far apart two parts may be and still hold each other, metres.
const TOUCH = 0.004;
Error.stackTraceLimit = 30;

// A canvas that takes every call and draws nothing, so the panels' own code runs; a number that is none is a mistake.
globalThis.OffscreenCanvas = class {
  constructor(width, height) {
    const pen = new Proxy(
      {},
      {
        get: (t, k) => (k in t ? t[k] : k === 'getImageData' ? undefined : k === 'measureText' ? () => ({ width: 10 }) : (...a) => {
          for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`not a number given to ${String(k)}`);
          return { addColorStop() {} };
        }),
        set: (t, k, v) => ((t[k] = v), true)
      }
    );
    Object.assign(this, { width, height, getContext: () => pen });
  }
};

// ---------------------------------------------------------------- how it is put together, part by part

const KINDS = ['box', 'lathe', 'cyl', 'ball', 'torus', 'tube', 'beam', 'prism', 'pad', 'strap', 'card', 'panel', 'lamp', 'sign', 'bar', 'bolt', 'toggle', 'knob', 'grab', 'face'];
const mul = (e, x, y, z) => [e[0] * x + e[4] * y + e[8] * z + e[12], e[1] * x + e[5] * y + e[9] * z + e[13], e[2] * x + e[6] * y + e[10] * z + e[14]];
// (the cabin's line, and which shared part made it)
const where = () => {
  const l = new Error().stack.split('\n').slice(2),
    i = l.findIndex(s => /sfcabins\w+\.js/.test(s)),
    [, f, n] = /sfcabins(\w+)\.js:(\d+)/.exec(l[i] || '') || [],
    by = l.slice(0, i < 0 ? l.length : i).map(s => /at (\w+) .*sfcabinparts/.exec(s)?.[1]).filter(s => s && !/^(one|onePilot|frame)$/.test(s));
  return `${by.length ? `${by[by.length - 1]} ` : ''}${f ? `${f}.js:${n}` : 'shared'}`;
};
class Watched extends Kit {
  constructor(seed) {
    super(seed);
    this.parts = []; // { shape, from, to, kind, at }
    this.ends = [];
    this.sheets = [];
    this.legends = []; // { text, quad, lamp }
    this.deep = 0;
  }
  group(kind, fn) {
    if (this.deep) return fn();
    this.deep++;
    const shape = this.out,
      from = shape.idx.length,
      part = { shape, from, kind, at: where(), id: this.parts.length };
    this.parts.push(part);
    this.now = part;
    fn();
    part.to = shape.idx.length;
    this.deep--;
  }
  one(fn) {
    this.group('one', () => fn(this));
  }
  end(kind, rim, mid, from) {
    const e = this.m.elements,
      m = mul(e, ...mid),
      f = mul(e, ...from),
      l = Math.hypot(...m.map((v, i) => v - f[i])) || 1;
    this.ends.push({ kind, part: this.now, hull: this.hull, rim: rim.map(p => mul(e, ...p)), mid: m, on: m.map((v, i) => (v - f[i]) / l) });
  }
}
// (a sheet of wall by itself: where its rim runs)
for (const n of KINDS)
  Watched.prototype[n] = function (...a) {
    if (n === 'face' && !this.deep && !this.hull) {
      const e = this.m.elements;
      this.sheets.push({ id: this.parts.length, at: where(), rim: a.slice(0, 4).map(p => mul(e, ...p)) });
    }
    let r;
    this.group(n, () => (r = Kit.prototype[n].apply(this, a)));
    return r;
  };
Watched.prototype.lamp = function (w, h, d, hex, name = 'panel', o = {}) {
  if (!this.hull) this.mark('', name, w, h, d);
  this.group('lamp', () => Kit.prototype.lamp.call(this, w, h, d, hex, name, o));
};
Watched.prototype.bar = function (w, h, hex, name, o) {
  this.mark('', name, w, h, 0.0005);
  this.group('bar', () => Kit.prototype.bar.call(this, w, h, hex, name, o));
};
Watched.prototype.mark = function (text, lamp, w, h, z) {
  const e = this.m.elements;
  this.legends.push({ text, lamp, at: where(), quad: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => mul(e, (x * w) / 2, (y * h) / 2, z)) });
};
Watched.prototype.card = function (R, w, h, o = {}) {
  const e = this.m.elements,
    z = (o.z || 0) + 0.0002;
  for (const [text, x, y, tw, th] of R.texts || []) {
    const at = (a, b) => mul(e, ((x + a * tw) / R.w - 0.5) * w, ((y + b * th) / R.h - 0.5) * h, z);
    this.legends.push({ text, lamp: o.part ? 'sign' : null, at: where(), quad: [at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5)] });
  }
  this.group('card', () => Kit.prototype.card.call(this, R, w, h, o));
};
// (a sheet that keeps the words written on it)
const LETTER = 0.66; // how wide a letter is for its height
const Sheet = new Kit().sheet.constructor,
  region = Sheet.prototype.region;
Sheet.prototype.region = function (w, h, draw, dots) {
  const texts = [],
    R = region.call(this, w, h, p => {
      const text = p.text;
      p.text = function (s, x, y, size, color, o = {}) {
        const tw = String(s).length * size * LETTER * (o.wide || 1),
          a = o.align === 'left' ? tw / 2 : o.align === 'right' ? -tw / 2 : 0;
        if (String(s).trim()) texts.push([String(s), x + a, y, tw, size]);
        return text.call(this, s, x, y, size, color, o);
      };
      // (dials and keys too: a row of them is there whole or not at all)
      const { dial, key } = p;
      p.dial = function (x, y, r, o) {
        texts.push(['a dial', x, y, r * 2.2, r * 2.2]);
        return dial.call(this, x, y, r, { ...o, label: '' });
      };
      p.key = function (x, y, w, h, ...o) {
        texts.push(['a key', x + w / 2, y + h / 2, w, h]);
        return key.call(this, x, y, w, h, ...o);
      };
      draw(p);
    }, dots);
  R.texts = texts;
  return R;
};

// ---------------------------------------------------------------- triangles in boxes in boxes

class Solid {
  // `parts`: which shapes, and which part each triangle belongs to
  constructor(parts) {
    const n = parts.reduce((a, p) => a + (p.to - p.from) / 3, 0);
    this.v = new Float64Array(n * 9);
    this.part = new Int32Array(n);
    let t = 0;
    for (const p of parts)
      for (let i = p.from; i < p.to; i += 3, t++) {
        for (let c = 0; c < 3; c++) for (let q = 0; q < 3; q++) this.v[t * 9 + c * 3 + q] = p.shape.pos[p.shape.idx[i + c] * 3 + q];
        this.part[t] = p.id;
      }
    this.order = Uint32Array.from({ length: n }, (_, i) => i);
    this.nodes = []; // [min x3, max x3, from, to, left, right]
    this.mid = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) this.mid[i * 3 + q] = (this.v[i * 9 + q] + this.v[i * 9 + 3 + q] + this.v[i * 9 + 6 + q]) / 3;
    this.split(0, n);
  }
  split(from, to) {
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9, from, to, -1, -1],
      id = this.nodes.push(b) - 1;
    for (let i = from; i < to; i++) {
      const t = this.order[i] * 9;
      for (let c = 0; c < 9; c++) {
        const x = this.v[t + c],
          q = c % 3;
        if (x < b[q]) b[q] = x;
        if (x > b[q + 3]) b[q + 3] = x;
      }
    }
    if (to - from <= 6) return id;
    const s = [0, 1, 2].map(q => b[q + 3] - b[q]),
      ax = s.indexOf(Math.max(...s)),
      cut = (b[ax] + b[ax + 3]) / 2,
      o = this.order;
    let i = from,
      j = to - 1;
    while (i <= j) {
      if (this.mid[o[i] * 3 + ax] < cut) i++;
      else ([o[i], o[j]] = [o[j], o[i]]), j--;
    }
    if (i === from || i === to) {
      o.subarray(from, to).sort((p, q) => this.mid[p * 3 + ax] - this.mid[q * 3 + ax]);
      i = (from + to) >> 1;
    }
    b[8] = this.split(from, i);
    b[9] = this.split(i, to);
    return id;
  }
  // What the eye meets first towards `p`, before it: the part's id, or -1.
  before(p, short = 0.0006, not = -1) {
    const l = Math.hypot(...p),
      d = p.map(x => x / l),
      inv = d.map(x => 1 / (x || 1e-12)),
      stack = [0],
      v = this.v;
    let best = l - short,
      hit = -1;
    while (stack.length) {
      const b = this.nodes[stack.pop()];
      let a = 0,
        z = best;
      for (let q = 0; q < 3; q++) {
        const s = b[q] * inv[q],
          e = b[q + 3] * inv[q];
        a = Math.max(a, Math.min(s, e));
        z = Math.min(z, Math.max(s, e));
      }
      if (a > z + 1e-9) continue;
      if (b[8] >= 0) {
        stack.push(b[8], b[9]);
        continue;
      }
      for (let i = b[6]; i < b[7]; i++) {
        const t = this.order[i],
          o = t * 9;
        if (this.part[t] === not) continue;
        const ax = v[o], ay = v[o + 1], az = v[o + 2],
          ex = v[o + 3] - ax, ey = v[o + 4] - ay, ez = v[o + 5] - az,
          fx = v[o + 6] - ax, fy = v[o + 7] - ay, fz = v[o + 8] - az,
          px = d[1] * fz - d[2] * fy, py = d[2] * fx - d[0] * fz, pz = d[0] * fy - d[1] * fx,
          det = ex * px + ey * py + ez * pz;
        if (Math.abs(det) < 1e-14) continue;
        const u = -(ax * px + ay * py + az * pz) / det;
        if (u < -1e-6 || u > 1.000001) continue;
        const qx = -(ay * ez - az * ey), qy = -(az * ex - ax * ez), qz = -(ax * ey - ay * ex),
          w = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
        if (w < -1e-6 || u + w > 1.000001) continue;
        const k = (fx * qx + fy * qy + fz * qz) / det;
        if (k > 0.01 && k < best) (best = k), (hit = this.part[t]);
      }
    }
    return hit;
  }
  // The first part no further than `far` from `p` for which `ok(part)`, or -1.
  near(p, far, ok) {
    const stack = [0],
      f2 = far * far;
    while (stack.length) {
      const b = this.nodes[stack.pop()];
      let g = 0;
      for (let q = 0; q < 3; q++) {
        const e = p[q] < b[q] ? b[q] - p[q] : p[q] > b[q + 3] ? p[q] - b[q + 3] : 0;
        g += e * e;
      }
      if (g > f2) continue;
      if (b[8] >= 0) {
        stack.push(b[8], b[9]);
        continue;
      }
      for (let i = b[6]; i < b[7]; i++) {
        const t = this.order[i];
        if (ok(this.part[t]) && apart(p, this.v, t * 9) < f2) return this.part[t];
      }
    }
    return -1;
  }
}
// How far `p` is from a triangle, squared.
function apart([x, y, z], v, o) {
  const ab = [v[o + 3] - v[o], v[o + 4] - v[o + 1], v[o + 5] - v[o + 2]],
    ac = [v[o + 6] - v[o], v[o + 7] - v[o + 1], v[o + 8] - v[o + 2]],
    ap = [x - v[o], y - v[o + 1], z - v[o + 2]],
    dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
    d1 = dot(ab, ap), d2 = dot(ac, ap), aa = dot(ab, ab), bb = dot(ac, ac), c = dot(ab, ac),
    det = aa * bb - c * c;
  let s = det > 1e-18 ? (bb * d1 - c * d2) / det : -1,
    t = det > 1e-18 ? (aa * d2 - c * d1) / det : -1;
  if (s < 0 || t < 0 || s + t > 1) {
    // on its rim: the nearest of the three sides
    let best = 1e9;
    const cl = q => Math.max(0, Math.min(1, q || 0)),
      at = (a, b) => {
        const r = [ap[0] - ab[0] * a - ac[0] * b, ap[1] - ab[1] * a - ac[1] * b, ap[2] - ab[2] * a - ac[2] * b];
        best = Math.min(best, dot(r, r));
      };
    at(cl(d1 / aa), 0);
    at(0, cl(d2 / bb));
    const k = cl((d2 - d1 + aa - c) / (aa + bb - 2 * c));
    at(1 - k, k);
    return best;
  }
  const r = [ap[0] - ab[0] * s - ac[0] * t, ap[1] - ab[1] * s - ac[1] * t, ap[2] - ab[2] * s - ac[2] * t];
  return dot(r, r);
}

// ---------------------------------------------------------------- the faults

// Ends that are meant to be free, each with its reason: [cabin, where it is made, why].
export const FREE = [];

const cm = v => (v * 100).toFixed(1),
  spot = p => `${p[0] < 0 ? 'left' : 'right'} ${cm(Math.abs(p[0]))} up ${cm(p[1])} ahead ${cm(-p[2])}`;
// Where he can look to: as far round as his neck goes, and what the widest screen shows beyond it.
const inSight = p => Math.abs(Math.atan2(p[0], -p[2])) < 2.55;
const grid = (q, n, m) => {
  const out = [];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      const u = (i + 0.5) / n,
        v = (j + 0.5) / m;
      out.push([0, 1, 2].map(c => (q[0][c] * (1 - u) + q[1][c] * u) * (1 - v) + (q[3][c] * (1 - u) + q[2][c] * u) * v));
    }
  return out;
};

// Every fault of the cabin `id`: { rule, what, at }.
export function faultsOf(id) {
  const def = CABINS[id],
    k = new Watched(def.seed);
  def.build(k);
  const bad = [],
    say = (rule, what, at) => bad.push({ rule, what, at }),
    inner = k.parts.filter(p => p.to > p.from && p.shape !== k.outside && p.shape !== k.glass),
    hulls = new Set(k.moving.filter(m => m.hull).map(m => m.shape)),
    seenBy = new Solid(k.parts.filter(p => p.to > p.from && p.shape !== k.glass)),
    name = p => (p < 0 ? 'nothing' : `${k.parts[p].kind} (${k.parts[p].at})`);

  // 1. nothing stands before a live screen, not even a line: a point every 1.2 mm up it, for what is thin and lies across
  for (const s of [...k.screens, ...k.scopes]) {
    const [w, h] = s.bay === undefined ? [s.size * (s.round ? 0.7 : 1), s.size * (s.round ? 0.7 : 1)] : [(s.bay === 1 ? 0.1545 : 0.1438) * s.size, 0.1178 * s.size],
      e = s.m.elements,
      over = new Map();
    // (its frame may lap a millimetre over its rim)
    const W = w / 2 - 0.0016,
      H = h / 2 - 0.0016;
    let all = 0;
    for (let y = -H; y <= H; y += 0.0012)
      for (let x = -W; x <= W + 1e-9; x += W / 20) {
        all++;
        const hit = seenBy.before(mul(e, x, y, 0), 0.0004);
        if (hit >= 0) over.set(name(hit), [...(over.get(name(hit)) || []), y]);
      }
    for (const [what, ys] of over) say('screen', `${s.bay === undefined ? 'the targeting computer' : `screen ${s.bay}`}: ${((ys.length / all) * 100).toFixed(1)}% behind ${what}, ${cm(Math.min(...ys) + h / 2)} to ${cm(Math.max(...ys) + h / 2)} cm up it`, what);
  }

  // 2. a legend or lamp is seen whole, 3. none is cut by the view's lower edge, 4. none is under the minimap
  const cut = new Map(),
    under = new Map(),
    hidden = new Map();
  const put = (m, l) => m.set(l.at, [...new Set([...(m.get(l.at) || []), l.text || `lamp ${l.lamp}`])]);
  for (const l of k.legends) {
    const mid = l.quad.reduce((a, p) => a.map((v, i) => v + p[i] / 4), [0, 0, 0]);
    if (!inSight(mid)) continue;
    // (facing away from him: on the far side of something)
    const [a, b, , d] = l.quad,
      u = b.map((v, i) => v - a[i]),
      w = d.map((v, i) => v - a[i]),
      n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    if (n[0] * mid[0] + n[1] * mid[1] + n[2] * mid[2] > 0) continue;
    const pts = grid(l.quad, 7, 4),
      shut = pts.filter(p => seenBy.before(p, l.lamp && !l.text ? 0.004 : 0.0009) >= 0).length;
    if (shut > pts.length * 0.12 && l.text !== 'a key') put(hidden, { ...l, text: `${l.text || l.lamp} ${Math.round((shut / pts.length) * 100)}%` });
    if (shut === pts.length || mid[2] > -0.05) continue;
    const at = l.quad.map(p => [p[0] / -p[2], p[1] / -p[2]]),
      lo = Math.min(...at.map(p => p[1])),
      hi = Math.max(...at.map(p => p[1])),
      side = Math.min(...at.map(p => p[0]));
    if (Math.abs(side) > ASPECTS[1] * HALF) continue;
    if (lo < -HALF + 0.004 && hi > -HALF - 0.004) put(cut, l);
    if (l.lamp && hi > -HALF)
      for (const A of ASPECTS) {
        const x = mid[0] / -mid[2] + A * HALF,
          y = mid[1] / -mid[2] + HALF;
        if (x > 0 && x < MAP.x && y < MAP.y && y > 0) {
          put(under, l);
          break;
        }
      }
  }
  for (const [at, l] of hidden) say('hidden', `not seen whole: ${l.join(', ')}`, at);
  for (const [at, l] of cut) say('edge', `cut by the view's lower edge: ${l.join(', ')}`, at);
  for (const [at, l] of under) say('minimap', `under the minimap: ${l.join(', ')}`, at);

  // 5. where a post, beam, cable or strap stops, it stops in or at something
  const free = new Map();
  for (const e of k.ends) {
    if (!inSight(e.mid)) continue;
    // a little further on he still sees nothing but air, or what lies behind it: it is not let into anything
    const rim = e.rim.flatMap((p, i) => [0, 1 / 3, 2 / 3].map(t => p.map((v, q) => v + (e.rim[(i + 1) % e.rim.length][q] - v) * t))),
      loose = rim.filter(p => seenBy.before(p.map((v, i) => v + e.on[i] * 0.0025 + (v - e.mid[i]) * 0.02), 0.0004) < 0);
    if (loose.length < rim.length / 8) continue;
    const at = `${e.kind} ${e.part.at}`;
    free.set(at, [...(free.get(at) || []), spot(e.mid)]);
  }
  for (const [at, l] of free) if (!FREE.some(([i, w]) => (i === id || i === '*') && at.includes(w))) say('end', `${at} stops in mid-air: ${l.join('; ')}`, at);

  // 6. a sheet of wall ends at something: no bare rim longer than 4 cm
  const bare = new Map();
  for (const { id: own, at, rim } of k.sheets) {
    let long = 0,
      p0 = null;
    rim.forEach((a, i) => {
      const b = rim[(i + 1) % 4],
        l = Math.hypot(...a.map((v, q) => v - b[q])),
        n = Math.ceil(l / 0.01);
      for (let j = 0; j < n; j++) {
        const p = a.map((v, q) => v + ((b[q] - v) * (j + 0.5)) / n);
        if (!inSight(p) || seenBy.before(p, 0.0006, own) >= 0 || seenBy.near(p, TOUCH, o => o !== own) >= 0) continue;
        long += l / n;
        p0 ||= p;
      }
    });
    if (long > 0.04) bare.set(at, [...(bare.get(at) || []), `${cm(long)} cm from ${spot(p0)}`]);
  }
  for (const [at, l] of bare) say('rim', `the sheet ${at} has a bare rim: ${l.join('; ')}`, at);

  // 7. every part hangs on the rest
  const solid = new Solid(inner),
    first = inner.reduce((a, p) => (p.to - p.from > a.to - a.from ? p : a)),
    beside = new Map(inner.map(p => [p.id, new Set()])),
    points = new Map();
  for (const p of inner) {
    const { pos, idx } = p.shape,
      by = beside.get(p.id),
      far = [];
    for (let i = p.from; i < p.to; i += 3) {
      const [a, b, c] = [0, 1, 2].map(j => [0, 1, 2].map(q => pos[idx[i + j] * 3 + q])),
        l = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]), Math.hypot(b[0] - c[0], b[1] - c[1], b[2] - c[2])),
        n = Math.max(1, Math.min(12, Math.ceil(l / 0.007)));
      for (let u = 0; u <= n; u++) for (let w = 0; w <= n - u; w++) far.push([a[0] + ((b[0] - a[0]) * u + (c[0] - a[0]) * w) / n, a[1] + ((b[1] - a[1]) * u + (c[1] - a[1]) * w) / n, a[2] + ((b[2] - a[2]) * u + (c[2] - a[2]) * w) / n]);
    }
    points.set(p.id, far);
    const step = Math.max(1, Math.floor(far.length / 1500));
    // (each part it is found to touch is let be from then on)
    for (let i = 0; i < far.length; i += step)
      for (let o; (o = solid.near(far[i], TOUCH, q => q !== p.id && !by.has(q))) >= 0; ) {
        by.add(o);
        beside.get(o).add(p.id);
      }
  }
  const reach = from => {
    const l = [from];
    seen.add(from);
    for (let i = 0; i < l.length; i++) for (const o of beside.get(l[i])) if (!seen.has(o)) seen.add(o), l.push(o);
    return l;
  };
  const seen = new Set();
  reach(first.id);
  for (const p of inner) {
    if (seen.has(p.id) || hulls.has(p.shape)) continue;
    const l = reach(p.id).map(i => k.parts[i]),
      c = points.get(p.id)[0];
    if (inSight(c) && l.some(q => points.get(q.id).some((v, i) => i % 7 === 0 && seenBy.before(v, 0.002) < 0))) say('loose', `${l.length} part${l.length > 1 ? 's' : ''} held by nothing: ${[...new Set(l.map(q => `${q.kind} ${q.at}`))].slice(0, 4).join(', ')} at ${spot(c)}`, p.at);
  }
  return bad;
}

if (process.argv[1]?.endsWith('sf-cabin-faults.mjs')) {
  const ids = process.argv.slice(2).filter(a => CABINS[a]);
  let n = 0;
  for (const id of ids.length ? ids : Object.keys(CABINS)) {
    const l = faultsOf(id);
    n += l.length;
    console.log(`\n${id}: ${l.length}`);
    for (const f of l) console.log(`  [${f.rule}] ${f.what}`);
  }
  console.log(`\n${n} faults`);
}
