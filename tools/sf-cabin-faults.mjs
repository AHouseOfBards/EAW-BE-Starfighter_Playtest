// What is wrong with a cabin as it is put together (public/js/game/sfcockpitcabins.js), found by looking from the pilot's
// eye along rays, for tools/test-sf-cabins.mjs. By itself it lists the faults: node tools/sf-cabin-faults.mjs [cabin ...]
import { Kit } from '../public/js/game/sfcockpitkit.js';
import { Solid, seat } from '../public/js/game/sfcabinfit.js';
import { LAMP } from '../public/js/game/sfcockpitlook.js';
import { CABINS } from '../public/js/game/sfcockpitcabins.js';

// The game's view (sfcockpitview.js, PIT_FOV): half its height, a metre ahead. The minimap (sfhud.js) lies in its lower left.
const HALF = Math.tan((24.5 * Math.PI) / 180),
  VH = (HALF * 2) / 100,
  MAP = { x: 22.4 * VH, y: 22 * VH },
  ASPECTS = [16 / 9, 3440 / 1440];
// Warnings that are said in one place only.
const NAMES = Object.fromEntries(Object.entries(LAMP).map(([n, i]) => [i, n])),
  ONCE = new Set(['lock', 'warn', 'heat', 'gunsLocked']);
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

const KINDS = ['box', 'lathe', 'cyl', 'ball', 'torus', 'tube', 'beam', 'prism', 'pad', 'strap', 'card', 'panel', 'lamp', 'sign', 'bar', 'bolt', 'toggle', 'knob', 'grab', 'ribbon', 'face'];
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
  constructor(seed, print) {
    super(seed, print);
    this.parts = []; // { shape, from, to, kind, at }
    this.walls = [];
    this.legends = []; // { text, quad, lamp }
    this.deep = 0;
    this.stops = []; // where each beam ends: { id, p, on, rim }
    this.beams = []; // { id, P, w, h, to, closed, off }
    this.cases = []; // what a panel is mounted in: { id, at, m, w, h, d, stands }, `m` from the cabin into it, `stands` back
  }
  group(kind, fn, size = []) {
    if (this.deep) return fn();
    this.deep++;
    const shape = this.out,
      from = shape.idx.length,
      part = { shape, from, kind, at: where(), id: this.parts.length, adrift: this.adrift, m: this.m.clone(), size };
    this.parts.push(part);
    this.now = part;
    fn();
    part.to = shape.idx.length;
    this.deep--;
  }
  one(fn) {
    this.group('one', () => fn(this));
  }
  end(kind, ...a) {
    super.end(kind, ...a);
    if (this.ends.length) this.ends[this.ends.length - 1].part ||= this.now;
  }
}
// (a sheet of wall by itself: where its rim runs)
for (const n of KINDS)
  Watched.prototype[n] = function (...a) {
    if (n === 'face' && !this.deep && !this.hull) {
      const e = this.m.elements;
      this.walls.push({ id: this.parts.length, at: where(), rim: a.slice(0, 4).map(p => mul(e, ...p)) });
      this.set.push({ shape: this.out, i: this.out.idx.length, quad: this.walls[this.walls.length - 1].rim });
    }
    let r;
    this.group(n, () => (r = Kit.prototype[n].apply(this, a)), a);
    return r;
  };
// (a beam's ends are kept from its own points: some are taken off `ends`, or have no cap, because they go under another part)
{
  const beam = Watched.prototype.beam;
  Watched.prototype.beam = function (pts, w, h, s, o = {}) {
    const shape = this.out,
      from = shape.pos.length / 3,
      r = beam.call(this, pts, w, h, s, o),
      e = this.m.elements,
      P = pts.map(p => mul(e, ...p)),
      n = P.length - 1;
    if (!this.hull) this.beams.push({ id: this.parts.length - 1, P, w, h, to: mul(e, ...(o.to || [0, 0, 0])), closed: o.closed, off: o.off || 0 });
    // (a strip laid along another beam is not one that ends on it, nor is a block over a joint)
    const all = P.reduce((l, p, i) => (i ? l + Math.hypot(...p.map((v, q) => v - P[i - 1][q])) : 0), 0);
    if (o.closed || o.off || this.hull || Math.min(w, h) < 0.014 || all < w * 2.2) return r;
    for (const [i, j] of [[0, 1], [n, n - 1]]) {
      const d = P[i].map((v, q) => v - P[j][q]),
        l = Math.hypot(...d),
        on = d.map(v => v / l),
        rim = [];
      for (let v = from; v < shape.pos.length / 3; v++) {
        const f = [0, 1, 2].map(q => shape.pos[v * 3 + q]),
          g = f.map((x, q) => x - P[i][q]);
        if (Math.abs(g[0] * on[0] + g[1] * on[1] + g[2] * on[2]) < 0.0008 && Math.hypot(...g) < w + h + Math.abs(o.off || 0) && Math.hypot(...g) > 0.003) rim.push(f);
      }
      this.stops.push({ id: this.parts.length - 1, p: P[i], on, rim });
    }
    return r;
  };
  const box = Watched.prototype.box;
  Watched.prototype.box = function (w, h, d, ...a) {
    const at = where();
    if (/^(board|cheek) /.test(at) && Math.min(w, h) > 0.05) this.cases.push({ id: this.parts.length, at, m: this.m.clone().invert().elements, w, h, d, stands: this.m.clone().elements });
    return box.call(this, w, h, d, ...a);
  };
}
Watched.prototype.lamp = function (w, h, d, hex, name = 'panel', o = {}) {
  if (!this.hull) this.mark('', name, w, h, o.round ? Math.max(d, d * 0.6 + w * 0.29) : d);
  this.group('lamp', () => Kit.prototype.lamp.call(this, w, h, d, hex, name, o), [w, h]);
};
Watched.prototype.bar = function (w, h, hex, name, o) {
  this.mark('', name, w, h, 0.0005);
  this.group('bar', () => Kit.prototype.bar.call(this, w, h, hex, name, o), [w, h]);
};
Watched.prototype.mark = function (text, lamp, w, h, z) {
  const e = this.m.elements;
  this.legends.push({ text, lamp, at: where(), quad: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => mul(e, (x * w) / 2, (y * h) / 2, z)) });
  this.set.push({ shape: this.out, i: this.out.idx.length, quad: this.legends[this.legends.length - 1].quad });
};
Watched.prototype.card = function (R, w, h, o = {}) {
  const e = this.m.elements,
    z = (o.z || 0) + 0.0002;
  for (const [text, x, y, tw, th] of R.texts || []) {
    const at = (a, b) => mul(e, ((x + a * tw) / R.w - 0.5) * w, ((y + b * th) / R.h - 0.5) * h, z);
    this.legends.push({ text, lamp: o.part ? 'sign' : null, name: NAMES[o.part], at: where(), quad: [at(-0.5, -0.5), at(0.5, -0.5), at(0.5, 0.5), at(-0.5, 0.5)] });
    this.set.push({ shape: this.out, i: this.out.idx.length, quad: this.legends[this.legends.length - 1].quad });
  }
  this.group('card', () => Kit.prototype.card.call(this, R, w, h, o), [w, h]);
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
      const { marks } = p;
      p.marks = function (x, y, size, n, ...o) {
        const tw = n * size * 0.7 + (n - 1) * size * (o[1]?.gap ?? 0.25);
        texts.push([`${n} signs`, x + tw / 2, y + size / 2, tw, size]);
        return marks.call(this, x, y, size, n, ...o);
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

// ---------------------------------------------------------------- the faults

// Ends that are meant to be free, each with its reason: [cabin, where it is made, why].
export const FREE = [['*', 'beam latch', 'the lever of the catch: its end is what he takes hold of']];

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

// The box round a part, [min x3, max x3], and whether two of them are close enough for what is in them to touch.
const boxOf = p => {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let i = p.from; i < p.to; i++)
    for (let q = 0; q < 3; q++) {
      const x = p.shape.pos[p.shape.idx[i] * 3 + q];
      if (x < b[q]) b[q] = x;
      if (x > b[q + 3]) b[q + 3] = x;
    }
  return b;
};
const close = (a, b) => {
  for (let q = 0; q < 3; q++) if (a[q] > b[q + 3] + TOUCH || b[q] > a[q + 3] + TOUCH) return false;
  return true;
};
const holds = (b, p) => p[0] >= b[0] - TOUCH && p[1] >= b[1] - TOUCH && p[2] >= b[2] - TOUCH && p[0] <= b[3] + TOUCH && p[1] <= b[4] + TOUCH && p[2] <= b[5] + TOUCH;

// The cabin `id` with all its parts in place, each known by itself.
export function watched(id) {
  const def = CABINS[id],
    k = new Watched(def.seed, def.print);
  def.build(k);
  if (!def.look?.grown) seat(k);
  return k;
}

// Every fault of the cabin `id`: { rule, what, at }.
export function faultsOf(id, k = watched(id)) {
  const bad = [],
    say = (rule, what, at) => bad.push({ rule, what, at }),
    inner = k.parts.filter(p => p.to > p.from && p.shape !== k.outside && p.shape !== k.glass),
    hulls = new Set(k.moving.filter(m => m.hull).map(m => m.shape)),
    seenBy = new Solid(k.parts.filter(p => p.to > p.from && p.shape !== k.glass)),
    // (what does not move, looked for in the same tree of boxes)
    moves = new Set(k.parts.filter(p => k.moving.some(m => m.shape === p.shape)).map(p => p.id)),
    fixed = o => !moves.has(o),
    still = (p, short) => {
      const l = Math.hypot(...p);
      return seenBy.cast(0, 0, 0, p.map(x => x / l), 0.01, l - short, -1, fixed);
    },
    name = p => (p < 0 ? 'nothing' : `${k.parts[p].kind} (${k.parts[p].at})`);

  // 1. nothing stands before a live screen, not even a line: a point every 1.2 mm up it, for what is thin and lies across
  for (const s of [...k.screens, ...k.scopes]) {
    const [w, h] = s.bay === undefined ? [s.size, s.size] : [(s.bay === 1 ? 0.1545 : 0.1438) * s.size, 0.1178 * s.size],
      e = s.m.elements,
      over = new Map();
    // (its frame may lap two millimetres over its rim)
    const W = w / 2 - 0.0022,
      H = h / 2 - 0.0022;
    let all = 0;
    for (let y = -H; y <= H; y += 0.0012)
      for (let x = -W; x <= W + 1e-9; x += W / 20) {
        if (s.round && x * x + y * y > W * W) continue;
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
    // (a switch's own legend may show under its lever, and a lamp that says nothing may sit deep in its shade)
    // (a stick or a lever that stands before it moves aside, as he does; and what he sees nothing of does not look cut)
    const pts = grid(l.quad, 7, 4),
      gauge = /^(shield|hullLeft|thrust|arm1|lock|warn|heat)$/.test(l.lamp),
      // (nor is it cut by what is a hand's width nearer to him: one thing stands before another)
      over = pts.map(p => [still(p, l.lamp && !l.text ? 0.004 : 0.0009), Math.hypot(...p) - seenBy.at]).filter(([p, d]) => p >= 0 && (gauge || d < 0.08)).map(([p]) => p),
      shut = pts.filter(p => seenBy.before(p, l.lamp && !l.text ? 0.004 : 0.0009) >= 0).length;
    if (over.length > pts.length * (l.text && over.every(p => k.parts[p].kind === 'toggle') ? 0.6 : 0.15) && (over.length < pts.length || gauge) && l.text !== 'a key' && l.lamp !== 'panel') put(hidden, { ...l, text: `${l.text || l.lamp} ${process.argv.includes('--where') ? spot(l.quad[0]) + ' ' : ''}${Math.round((over.length / pts.length) * 100)}% by ${[...new Set(over.map(name))].slice(0, 2).join(' and ')}` });
    if (shut === pts.length || mid[2] > -0.05) continue;
    const at = l.quad.map(p => [p[0] / -p[2], p[1] / -p[2]]),
      lo = Math.min(...at.map(p => p[1])),
      hi = Math.max(...at.map(p => p[1])),
      side = Math.min(...at.map(p => p[0])),
      // (a line of light along a console runs out of the view as the console does)
      line = !l.text && Math.hypot(...u) > 0.2 !== Math.hypot(...w) > 0.2;
    if (Math.abs(side) > ASPECTS[1] * HALF) continue;
    if (!line && lo < -HALF + 0.004 && hi > -HALF - 0.004) put(cut, l);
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
  // (the switches under the screens too: whole, or out of sight)
  for (const p of k.parts) {
    if (!/^(toggle|knob|grab)$/.test(p.kind) || p.to <= p.from) continue;
    let lo = 9,
      hi = -9;
    for (const i of p.shape.idx.slice(p.from, p.to)) {
      const v = p.shape.pos.slice(i * 3, i * 3 + 3);
      if (v[2] < -0.42 && Math.abs(v[0]) < 0.3) (lo = Math.min(lo, v[1] / -v[2])), (hi = Math.max(hi, v[1] / -v[2]));
    }
    if (lo < -HALF && hi > -HALF + 0.002) put(cut, { at: p.at, text: `a ${p.kind}` });
  }
  // (each warning is said once in the view ahead)
  const said = new Map();
  for (const l of k.legends) {
    if (!l.text || !ONCE.has(l.name)) continue;
    const m = l.quad.reduce((a, p) => a.map((v, i) => v + p[i] / 4), [0, 0, 0]);
    if (m[2] < -0.05 && Math.abs(m[0] / m[2]) < ASPECTS[1] * HALF && m[1] / -m[2] > -HALF) said.set(l.name, [...(said.get(l.name) || []), `${l.text} (${l.at})`]);
  }
  for (const [, l] of said) if (l.length > 1) say('twice', `said twice: ${l.join(', ')}`, l[0]);
  for (const [at, l] of hidden) say('hidden', `not seen whole: ${l.join(', ')}`, at);
  for (const [at, l] of cut) say('edge', `cut by the view's lower edge: ${l.join(', ')}`, at);
  for (const [at, l] of under) say('minimap', `under the minimap: ${l.join(', ')}`, at);

  // 5. where a post, beam, cable or strap stops, it stops in or at something
  const free = new Map();
  for (const e of k.ends) {
    // (a roll of padding or a grip, its end rounded off, is all there)
    if (!inSight(e.mid) || e.kind === 'roll') continue;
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
  for (const { id: own, at, rim } of k.walls) {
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

  // 7. a cable, a rail or a line of light runs on a wall, and does not sink into it along its way
  const sunk = new Map();
  for (const p of inner) {
    if (!/^(tube|ribbon|one)$/.test(p.kind) || !/tube|ribbon|loom|strip|limb/.test(p.kind + p.at)) continue;
    const { pos, nor } = p.shape,
      seen = new Set(p.shape.idx.slice(p.from, p.to)),
      long = [];
    let all = 0,
      last = null;
    for (const i of seen) {
      const x = pos[i * 3],
        y = pos[i * 3 + 1],
        z = pos[i * 3 + 2],
        l = Math.sqrt(x * x + y * y + z * z);
      if (-(x * nor[i * 3] + y * nor[i * 3 + 1] + z * nor[i * 3 + 2]) / l < 0.8) continue;
      const v = [x, y, z];
      if (!inSight(v)) continue;
      all++;
      const hit = seenBy.before(v, 0.001, p.id);
      if (hit < 0 || !/^face$/.test(k.parts[hit].kind) || l - seenBy.at > 0.03) continue;
      long.push(v);
      last = hit;
    }
    // (an end goes into its wall: what counts is how far along it is out of sight)
    const far = long.reduce((m, v) => Math.max(m, Math.hypot(...v.map((c, q) => c - long[0][q]))), 0);
    if (far > 0.05 && long.length > all * (p.kind === 'one' ? 0.3 : 0.08)) sunk.set(p.at, [...(sunk.get(p.at) || []), `${cm(far)} cm from ${spot(long[0])} in ${name(last)}`]);
  }
  for (const [at, l] of sunk) say('sunk', `${at} sinks into the wall: ${l.join('; ')}`, at);

  // 8. a beam goes in under what it ends on, or stops at its edge: it does not run on over the other's face and stop there,
  // cut square or let into the middle of it (what stands before both does not matter: he leans, and sees past it)
  const laps = new Map(),
    beams = k.parts.map(p => /^(beam|one)$/.test(p.kind));
  for (const { id: own, p: end, on, rim } of k.stops) {
    if (!inSight(end)) continue;
    const far = new Map(),
      crossed = o => beams[o] && k.parts[o].at !== k.parts[own].at; // (rolls of padding side by side are one thing)
    for (const p of rim) {
      const over = new Map();
      let hid = -1; // what covers it nearer its end: a shoe or a corner over the joint is as it should be
      for (let d = 0; d < 0.05; d += 0.002) {
        const q = p.map((v, i) => v - on[i] * d),
          by = seenBy.before(q, 0.0012);
        if (by >= 0) {
          hid = by;
          continue;
        }
        const l = Math.hypot(...q),
          under = seenBy.cast(0, 0, 0, q.map(v => v / l), l + 0.0012, l + 0.05, own, crossed);
        if (under >= 0 && (hid < 0 || hid === under || hid === own)) over.set(under, (over.get(under) || 0) + 0.002);
      }
      const l = Math.hypot(...p);
      for (const [o, d] of over) if (seenBy.cast(0, 0, 0, p.map(v => v / l), l - 0.05, l + 0.05, own, i => i === o) >= 0) far.set(o, Math.max(far.get(o) || 0, d));
    }
    for (const [o, d] of far) if (d > 0.023) laps.set(k.parts[own].at, [...(laps.get(k.parts[own].at) || []), `${cm(d)} cm at ${spot(end)} on ${name(o)}`]);
  }
  for (const [at, l] of laps) say('lap', `the beam ${at} ends on the face of another: ${l.join('; ')}`, at);

  // nor does one sink into a wall at a slant, so that a thin wedge of it is left with a point on it (a sill the dash's top closes against is no such thing)
  const wedges = new Map(),
    boxes = new Map(k.parts.filter(p => p.to > p.from).map(p => [p.id, boxOf(p)])),
    sheets = [...boxes].filter(([id]) => k.parts[id].kind === 'face');
  for (const { id: own, P, w, h, to, closed, off } of k.beams) {
    for (let i = 0; i < (closed ? P.length : P.length - 1); i++) {
      const sub = (a, b) => a.map((v, q) => v - b[q]),
        dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
        unit = v => v.map(c => c / (Math.hypot(...v) || 1)),
        [a, b] = [P[i], P[(i + 1) % P.length]],
        len = Math.hypot(...sub(b, a)),
        t = unit(sub(b, a)),
        up = sub(to, a.map((v, q) => (v + b[q]) / 2)),
        y = unit(up.map((v, q) => v - t[q] * dot(up, t))),
        x = [t[1] * y[2] - t[2] * y[1], t[2] * y[0] - t[0] * y[2], t[0] * y[1] - t[1] * y[0]],
        lines = Math.max(4, Math.ceil(w / 0.006)),
        dx = (w * 0.9) / lines,
        step = 0.003;
      let was = null;
      for (let j = 0; j <= lines; j++) {
        const u = (j - lines / 2) * dx,
          high = h / 2 + off + 0.0004,
          at = d => [a[0] + t[0] * d + x[0] * u + y[0] * high, a[1] + t[1] * d + x[1] * u + y[1] * high, a[2] + t[2] * d + x[2] * u + y[2] * high],
          into = []; // where along this line it goes into a wall, and out of it
        let seen = null;
        // (a line with no wall close to it goes into none)
        const [f, g] = [at(0), at(len)],
          line = [0, 1, 2].map(q => Math.min(f[q], g[q]) - 0.002).concat([0, 1, 2].map(q => Math.max(f[q], g[q]) + 0.002));
        for (let d = sheets.some(([id, b]) => id !== own && close(line, b)) ? 0 : Infinity; d <= len; d += step) {
          const p = at(d),
            hit = inSight(p) ? seenBy.before(p, 0.0006, own) : own,
            now = hit < 0;
          if (seen !== null && now !== seen) {
            const q = now ? at(d - step) : p,
              by = now ? seenBy.before(q, 0.0006, own) : hit;
            if (by >= 0 && by !== own && k.parts[by].kind === 'face' && Math.hypot(...q) - (seenBy.before(q, 0.0006, own), seenBy.at) < 0.0045) into.push({ d, now, by });
          }
          seen = now;
        }
        if (was) for (const m of into) for (const n of was) if (n.now === m.now && n.by === m.by && Math.abs(n.d - m.d) > dx * 2 && Math.abs(n.d - m.d) < 0.08) {
          m.run = (n.run || 0) + Math.abs(n.d - m.d);
          if (m.run > 0.03 && !/^deck/.test(k.parts[m.by].at)) wedges.set(k.parts[own].at, `${cm(m.run)} cm at ${spot(at(m.d))} in ${name(m.by)}`);
        }
        was = into;
      }
    }
  }
  for (const [at, l] of wedges) say('wedge', `the beam ${at} sinks into a wall at a slant: ${l}`, at);

  // nor is a piece of wall let in between two others as a thin wedge: it catches the light on its own, and looks like a spike (from 18 degrees up it is a plate's corner)
  const slivers = new Map();
  for (const { id: own, at, rim } of k.walls) {
    const q = rim.filter((p, i) => !rim.slice(0, i).some(o => Math.hypot(...o.map((v, j) => v - p[j])) < 0.03));
    if (q.length !== 3) continue;
    for (let i = 0; i < 3; i++) {
      const [a, b, c] = [q[i], q[(i + 1) % 3], q[(i + 2) % 3]],
        [u, v] = [b, c].map(o => o.map((x, j) => x - a[j])),
        [m, n] = [u, v].map(o => Math.hypot(...o)),
        turn = Math.acos(u.reduce((r, x, j) => r + x * v[j], 0) / (m * n));
      if (turn > 0.32 || Math.min(m, n) < 0.05) continue;
      // (what counts is how it lies before him: a wedge as he sees it, and nothing over its point)
      const open = [0.06, 0.12, 0.2, 0.3, 0.5].filter(t => {
        const p = a.map((x, j) => x + ((u[j] + v[j]) / 2) * t);
        return inSight(p) && seenBy.before(p, 0.002, own) < 0;
      }).length;
      if (open > 1) slivers.set(at, `${cm(Math.min(m, n))} cm long, ${Math.round((turn * 180) / Math.PI)} degrees, at ${spot(a)}`);
    }
  }
  for (const [at, l] of slivers) say('sliver', `the wall ${at} has a thin wedge: ${l}`, at);

  // 9. nor does one run through the case of a panel so far forward that it cuts what is seen of it (one that lies in its back is what it hangs on)
  for (const c of k.cases) {
    const through = new Set(),
      // (only what comes near the case, as far beyond its edges as is looked at below)
      corners = [0, 1, 2, 3, 4, 5, 6, 7].map(n => mul(c.stands, (n & 1 ? 1 : -1) * (c.w / 2 + 0.03), (n & 2 ? 1 : -1) * (c.h / 2 + 0.03), (n & 4 ? 1 : -1) * (c.d / 2 + 0.02))),
      round = [Math.min, Math.max].flatMap(f => [0, 1, 2].map(q => f(...corners.map(v => v[q])))),
      stops = k.stops.filter(({ id }) => id !== c.id && boxes.has(id) && close(round, boxes.get(id)));
    for (const { id: own } of stops) {
      if (through.has(own)) continue;
      const p = k.parts[own],
        { pos, idx } = p.shape,
        out = [0, 0, 0, 0];
      let deep = 0;
      for (let i = p.from; i < p.to; i += 3)
        for (const [u, v] of [[0, 1], [1, 2], [2, 0]]) {
          const [a, b] = [idx[i + u] * 3, idx[i + v] * 3].map(o => mul(c.m, pos[o], pos[o + 1], pos[o + 2])),
            n = Math.min(60, Math.ceil(Math.hypot(...a.map((x, q) => x - b[q])) / 0.004));
          if (Math.min(a[2], b[2]) > c.d / 2 + 0.021 || Math.max(a[2], b[2]) < -c.d / 2 - 0.021) continue;
          for (let j = 0; j <= n; j++) {
            const [x, y, z] = a.map((x, q) => x + ((b[q] - x) * j) / (n || 1));
            if (Math.abs(z) > c.d / 2 + 0.02) continue;
            if (Math.abs(x) < c.w / 2 - 0.008 && Math.abs(y) < c.h / 2 - 0.008 && z > c.d / 2 - 0.009 && z < c.d / 2 + 0.002) deep++;
            if (Math.abs(y) < c.h / 2) out[0] |= x < -c.w / 2, (out[1] |= x > c.w / 2);
            if (Math.abs(x) < c.w / 2) out[2] |= y < -c.h / 2, (out[3] |= y > c.h / 2);
          }
        }
      if (deep > 3 && ((out[0] && out[1]) || (out[2] && out[3]))) through.add(own);
    }
    for (const own of through) say('through', `${name(own)} runs through the case of ${c.at}`, c.at);
    // nor does one come out through its face, across a corner of it or an edge
    for (const { id: own } of stops) {
      if (through.has(own) || k.parts[own].at.startsWith('deck')) continue;
      const p = k.parts[own],
        { pos, idx } = p.shape,
        cut = [];
      for (let i = p.from; i < p.to; i += 3)
        for (const [u, v] of [[0, 1], [1, 2], [2, 0]]) {
          const [a, b] = [idx[i + u] * 3, idx[i + v] * 3].map(o => mul(c.m, pos[o], pos[o + 1], pos[o + 2])),
            t = (c.d / 2 - a[2]) / (b[2] - a[2]);
          if (!(t >= 0 && t <= 1)) continue;
          const [x, y] = [0, 1].map(q => a[q] + (b[q] - a[q]) * t);
          if (Math.abs(x) < c.w / 2 + 0.03 && Math.abs(y) < c.h / 2 + 0.03) cut.push([x, y]);
        }
      // (how far in from the edge the line reaches along which it leaves the face; the roll of a brow may lie over a panel)
      let most = 0;
      for (const [x, y] of cut)
        for (const [X, Y] of cut)
          for (let t = 0; t <= 1; t += 0.05) {
            const up = y + (Y - y) * t;
            if (c.h / 2 - up > 0.016) most = Math.max(most, Math.min(c.w / 2 - Math.abs(x + (X - x) * t), c.h / 2 + up));
          }
      if (most > 0.007) say('cut', `${name(own)} comes out through the face of ${c.at}, ${(most * 100).toFixed(1)} cm in from its edge`, c.at);
    }
  }

  // 10. every part hangs on the rest: parts that touch are one team, and all are to be in the largest part's
  const first = inner.reduce((a, p) => (p.to - p.from > a.to - a.from ? p : a)),
    team = new Map(inner.map(p => [p.id, [p]])),
    counts = new Map(),
    // Calls `fn` with points all over the part, no more than 7 mm apart where that takes no more than twelve to a side: every
    // one, or every `nth`, and only those on triangles for which `ask(box)`. It ends when `fn` says so.
    points = (p, fn, nth = 1, ask = null) => {
      const { pos, idx } = p.shape,
        sides = counts.get(p.id) || new Uint8Array((p.to - p.from) / 3),
        v = new Array(9);
      let at = 0; // how many there were before
      for (let i = p.from, t = 0; i < p.to; i += 3, t++) {
        for (let j = 0; j < 9; j++) v[j] = pos[idx[i + ((j / 3) | 0)] * 3 + (j % 3)];
        const n = (sides[t] ||= Math.max(1, Math.min(12, Math.ceil(Math.max(Math.hypot(v[0] - v[3], v[1] - v[4], v[2] - v[5]), Math.hypot(v[0] - v[6], v[1] - v[7], v[2] - v[8]), Math.hypot(v[3] - v[6], v[4] - v[7], v[5] - v[8])) / 0.007))));
        if (ask && !ask([0, 1, 2].map(q => Math.min(v[q], v[q + 3], v[q + 6])).concat([0, 1, 2].map(q => Math.max(v[q], v[q + 3], v[q + 6]))))) {
          at += ((n + 1) * (n + 2)) / 2;
          continue;
        }
        for (let u = 0; u <= n; u++)
          for (let w = 0; w <= n - u; w++)
            if (at++ % nth === 0 && fn([v[0] + ((v[3] - v[0]) * u + (v[6] - v[0]) * w) / n, v[1] + ((v[4] - v[1]) * u + (v[7] - v[1]) * w) / n, v[2] + ((v[5] - v[2]) * u + (v[8] - v[2]) * w) / n])) return true;
      }
      counts.set(p.id, sides);
      return at;
    };
  // (some corners of each first, by which most are found to be one; then all points, but only those close to a part of another team)
  for (const few of [true, false])
    for (const p of inner) {
      const box = boxes.get(p.id),
        // (`has`: the craft's own hull, outside, holds nothing in here)
        other = o => team.has(o) && team.get(o) !== team.get(p.id);
      let by = inner.filter(o => other(o.id) && close(box, boxes.get(o.id)));
      const join = at => {
        if (!by.some(o => holds(boxes.get(o.id), at))) return false;
        for (let o; (o = seenBy.near(at, TOUCH, other)) >= 0; ) {
          const [large, small] = [team.get(p.id), team.get(o)].sort((a, b) => b.length - a.length);
          for (const q of small) large.push(q), team.set(q.id, large);
          by = by.filter(q => other(q.id));
        }
        return !by.length;
      };
      if (!by.length) continue;
      if (few) {
        const { pos, idx } = p.shape;
        for (let i = p.from, nth = Math.max(1, Math.floor((p.to - p.from) / 200)); i < p.to && by.length; i += nth) join(pos.slice(idx[i] * 3, idx[i] * 3 + 3));
      } else points(p, join, Math.max(1, Math.floor(points(p, () => false, 1, () => false) / 9000)), tri => by.some(o => close(tri, boxes.get(o.id))));
    }
  const seen = new Set([team.get(first.id)]);
  for (const p of inner) {
    const held = team.get(p.id);
    // (a picture made of light hangs on nothing)
    if (seen.has(held) || hulls.has(p.shape) || p.adrift) continue;
    seen.add(held);
    const l = held.sort((a, b) => a.id - b.id),
      { pos, idx } = p.shape,
      c = pos.slice(idx[p.from] * 3, idx[p.from] * 3 + 3);
    if (inSight(c) && l.some(q => points(q, v => seenBy.before(v, 0.002) < 0, 7) === true)) say('loose', `${l.length} part${l.length > 1 ? 's' : ''} held by nothing: ${[...new Set(l.map(q => `${q.kind} ${q.at}`))].slice(0, 4).join(', ')} at ${spot(c)}`, p.at);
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
// (for looking closer)
export { Watched, CABINS, Solid, seat };
