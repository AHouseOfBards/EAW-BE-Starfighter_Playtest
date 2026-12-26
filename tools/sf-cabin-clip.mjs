// Which parts of a cabin (public/js/game/sfcockpitcabins.js) cut into each other, for tools/test-sf-cabins.mjs. By itself it
// lists them, the worst first: node tools/sf-cabin-clip.mjs [--all] [cabin ...]
//
// Much of a cabin is let into something on purpose: a knob in its panel, a post in the sill, a wall's foot in the floor. So
// each pair of parts is measured, and what counts is what he can see from his seat.
import { Watched, CABINS, Solid, seat } from './sf-cabin-faults.mjs';

export const LIMIT = {
  flat: 0.00003, // two faces this near each other fight over which is seen, metres
  spot: 0.00002, // and how much of the view that takes up before it shows, steradians
  sweep: 0.003, // how deep a stick, lever or pedal may go into anything on its way
  seated: 0.01, // and how much deeper into what it is let into already: a lever in its slot, a boot in its plate
  hid: 0.03, // how much of a panel, a sign or a lamp may be behind what cuts through its edge
  open: 0.00004, // a gap he sees space through, steradians
  near: 0.12 // the view's near plane in a cockpit (chaseview.js)
};
// How far each control moves about its pivot (updateCabin, sfcockpitview.js): turns about x and z, and slides along z.
const TURN = {
  stick: [[0.2, 0], [-0.2, 0], [0, 0.24], [0, -0.24], [0.2, 0.24], [0.2, -0.24], [-0.2, 0.24], [-0.2, -0.24]].map(([x, z]) => ({ x, z })),
  throttle: [0.5, 0.25, 0, -0.25, -0.5].map(x => ({ x })),
  foils: [0.45, 0.2, 0, -0.2, -0.45].map(x => ({ x })),
  pedalL: [-0.045, 0.045].map(s => ({ s })),
  pedalR: [-0.045, 0.045].map(s => ({ s }))
};
// How far the cabin sways about his head (update, sfcockpitview.js), with the rumble of a boost.
const SWAY = { x: 0.028, y: 0.023, z: [-0.058, 0.05] };

const cm = v => (v * 100).toFixed(1),
  spot = p => `${p[0] < 0 ? 'left' : 'right'} ${cm(Math.abs(p[0]))} up ${cm(p[1])} ahead ${cm(-p[2])}`,
  sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// A cabin put together as in the game, with what is where.
export function lay(id) {
  const def = CABINS[id],
    k = new Watched(def.seed, def.print);
  def.build(k);
  if (!def.look?.grown) seat(k);
  const parts = k.parts.filter(p => p.to > p.from),
    moves = new Map(k.moving.map(m => [m.shape, m]));
  // (what the last touch added is a part of its own)
  return { id, def, k, parts, moves, name: p => (p < 0 ? 'nothing' : `${k.parts[p].kind} (${k.parts[p].at})`) };
}
// Every triangle a line from `p` to `q` goes through: fn(part, how far along, 1 if it goes in and -1 if out).
function pierce(s, p, q, fn) {
  const d = sub(q, p),
    inv = d.map(x => 1 / (x || 1e-15)),
    v = s.v,
    stack = [0];
  while (stack.length) {
    const b = s.nodes[stack.pop()];
    let a = 0,
      z = 1;
    for (let i = 0; i < 3; i++) {
      const u = (b[i] - p[i]) * inv[i],
        w = (b[i + 3] - p[i]) * inv[i];
      a = Math.max(a, Math.min(u, w));
      z = Math.min(z, Math.max(u, w));
    }
    if (a > z + 1e-9) continue;
    if (b[8] >= 0) {
      stack.push(b[8], b[9]);
      continue;
    }
    for (let i = b[6]; i < b[7]; i++) {
      const t = s.order[i],
        o = t * 9,
        e = [v[o + 3] - v[o], v[o + 4] - v[o + 1], v[o + 5] - v[o + 2]],
        f = [v[o + 6] - v[o], v[o + 7] - v[o + 1], v[o + 8] - v[o + 2]],
        h = cross(d, f),
        det = dot(e, h);
      if (Math.abs(det) < 1e-16) continue;
      const g = [p[0] - v[o], p[1] - v[o + 1], p[2] - v[o + 2]],
        u = dot(g, h) / det;
      if (u < 0 || u > 1) continue;
      const c = cross(g, e),
        w = dot(d, c) / det;
      if (w < 0 || u + w > 1) continue;
      const at = dot(f, c) / det;
      if (at > 0 && at <= 1) fn(s.part[t], at, det > 0 ? 1 : -1, t);
    }
  }
}
// Each edge of a part once.
function edges(part) {
  const { idx, pos } = part.shape,
    seen = new Set(),
    out = [];
  const at = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]],
    key = p => p.map(v => Math.round(v * 2e4)).join();
  for (let i = part.from; i < part.to; i += 3)
    for (const [u, v] of [[0, 1], [1, 2], [2, 0]]) {
      const [a, b] = [at(idx[i + u]), at(idx[i + v])],
        [m, n] = [key(a), key(b)],
        e = m < n ? `${m}|${n}` : `${n}|${m}`;
      if (m === n || seen.has(e)) continue;
      seen.add(e);
      out.push([a, b]);
    }
  return out;
}

// The way a triangle of a solid faces.
function normal({ v }, t) {
  const o = t * 9,
    n = cross([v[o + 3] - v[o], v[o + 4] - v[o + 1], v[o + 5] - v[o + 2]], [v[o + 6] - v[o], v[o + 7] - v[o + 1], v[o + 8] - v[o + 2]]),
    l = Math.hypot(...n) || 1;
  return n.map(c => c / l);
}

// 1. Every pair of parts that cut into each other: { a, b, at: [places], seen, deep, through }.
// `signs`: only what cuts into something with writing or a light on it, which is quicker.
const SIGNS = { test: p => /^(panel|card|sign|lamp|bar)$/.test(p.kind) || plate(p) },
  // (a flat plate, by itself as good as a panel)
  plate = p => p.kind === 'box' && p.size[2] < 0.015 && Math.min(p.size[0], p.size[1]) > 0.06;
export function cuts(c, signs = false) {
  const { k, parts } = c,
    inner = parts.filter(p => p.shape !== k.glass && p.shape !== k.outside),
    all = new Solid(inner),
    some = signs ? new Solid(inner.filter(p => SIGNS.test(p))) : all,
    eye = new Solid(parts.filter(p => p.shape !== k.glass)),
    pairs = new Map();
  for (const p of inner) {
    const s = SIGNS.test(p) ? all : some;
    for (const [a, b] of edges(p)) {
      const on = new Map();
      pierce(s, a, b, (o, t, way, tr) => {
        if (o === p.id) return;
        on.set(o, [...(on.get(o) || []), [t, way, tr]]);
      });
      const l = Math.hypot(...sub(b, a));
      for (const [o, hits] of on) {
        const id = p.id < o ? `${p.id} ${o}` : `${o} ${p.id}`;
        let q = pairs.get(id);
        if (!q) pairs.set(id, (q = { a: Math.min(p.id, o), b: Math.max(p.id, o), at: [], deep: 0 }));
        hits.sort((x, y) => x[0] - y[0]);
        for (const [t, , tr] of hits) q.at.push({ p: a.map((v, i) => v + (b[i] - v) * t), of: o, n: normal(s, tr) });
        // (an edge that goes in and comes out again)
        for (let i = 1; i < hits.length; i++) if (hits[i][1] !== hits[i - 1][1]) q.deep = Math.max(q.deep, (hits[i][0] - hits[i - 1][0]) * l);
      }
    }
  }
  for (const q of pairs.values()) {
    q.seen = q.at.filter(({ p }) => eye.before(p, 0.0012) < 0);
    // (one goes right through the other, and he sees it on both sides)
    q.through = q.seen.some((u, i) => q.seen.slice(i + 1).some(w => w.of === u.of && dot(u.n, w.n) < -0.5));
    // (or through the edge of what has writing or a light on it)
    for (const [me, by] of [[q.a, q.b], [q.b, q.a]]) {
      const A = k.parts[me];
      if (!SIGNS.test(A) || A.at === k.parts[by].at || (plate(A) && !/^(face|one|box)$/.test(k.parts[by].kind))) continue;
      const [w, h] = A.kind === 'sign' ? A.size.slice(1) : A.size,
        inv = A.m.clone().invert().elements,
        rim = q.seen.filter(({ p: [x, y, z] }) => {
          const u = inv[0] * x + inv[4] * y + inv[8] * z + inv[12],
            v = inv[1] * x + inv[5] * y + inv[9] * z + inv[13],
            d = inv[2] * x + inv[6] * y + inv[10] * z + inv[14];
          return d > -0.001 && (Math.abs(u) > w / 2 - 0.003 || Math.abs(v) > h / 2 - 0.003);
        });
      if (rim.length < 2) continue;
      // (how much of it that hides, right before its face: a panel set on a box has all of itself to show)
      const m = A.m.elements,
        N = 40,
        up = plate(A) ? A.size[2] / 2 + 0.001 : 0.003;
      let hid = 0;
      for (let i = 0; i < N * N; i++) {
        const u = (((i % N) + 0.5) / N - 0.5) * w,
          v = ((Math.floor(i / N) + 0.5) / N - 0.5) * h,
          p = [0, 1, 2].map(j => m[j] * u + m[4 + j] * v + m[8 + j] * up + m[12 + j]);
        if (eye.before(p, 0.001) === by && Math.hypot(...p) - eye.at < 0.04) hid++;
      }
      hid /= N * N;
      if (hid > 0.004) (q.edge = me), (q.hid = hid);
    }
  }
  return [...pairs.values()];
}

// 2. What he sees along a line, all round: two faces in one place, the craft's hull where no pane is, nothing at all.
export function looks(c, n = 260000) {
  const { k, parts, name } = c,
    s = new Solid(parts.filter(p => p.shape !== k.glass)),
    panes = new Solid([{ shape: k.glass, from: 0, to: k.glass.idx.length, id: 0 }]),
    hull = new Set(parts.filter(p => p.shape === k.outside || k.moving.some(m => m.hull && m.shape === p.shape)).map(p => p.id)),
    flat = new Map(),
    open = [],
    bare = new Map(),
    past = new Map(),
    even = new Set(),
    each = (4 * Math.PI) / n;
  const colour = t => {
    const p = tri[t];
    return p;
  };
  // (which triangle of which shape, for its colour)
  const tri = [];
  for (const p of parts.filter(q => q.shape !== k.glass)) for (let i = p.from; i < p.to; i += 3) tri.push([p.shape, p.shape.idx[i]]);
  const looksLike = t => {
    const [sh, v] = colour(t);
    return [...sh.tint.slice(v * 4, v * 4 + 3), sh.look[v * 4], sh.look[v * 4 + 1], sh.look[v * 4 + 2]];
  };
  const facing = t => normal(s, t);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * i + 1) / n,
      a = i * 2.399963229728653,
      r = Math.sqrt(1 - y * y),
      d = [Math.cos(a) * r, y, Math.sin(a) * r];
    if (Math.abs(Math.atan2(d[0], -d[2])) > 2.55) continue;
    const far = d.map(v => v * 40),
      hits = [];
    pierce(s, [0, 0, 0], far, (o, t, way, tr) => hits.push([t * 40, o, way, tr]));
    hits.sort((x, z) => x[0] - z[0]);
    let pane = 1e9;
    pierce(panes, [0, 0, 0], far, (o, t) => (pane = Math.min(pane, t * 40)));
    // (a face is seen from its front only: det < 0 there)
    const front = hits.filter(h => h[2] > 0);
    if (!front.length) {
      // (between two triangles that share a corner there is nothing to see: a hair to the side it is shut)
      const shut = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [-1, -1, -1]].some(o => s.cast(0, 0, 0, d.map((v, j) => v + o[j] * 0.0003), 0.01, 40, -1, null) >= 0);
      if (pane === 1e9 && !shut) open.push(d);
      continue;
    }
    const [f, g] = front;
    if (hull.has(f[1])) {
      if (pane > f[0]) bare.set(f[1], [...(bare.get(f[1]) || []), d.map(v => v * f[0])]);
      continue;
    }
    if (pane < f[0] - 0.02) past.set(f[1], [...(past.get(f[1]) || []), d.map(v => v * f[0])]);
    // (the same way round, and not only along the line where one goes into the other)
    if (g && g[0] - f[0] < LIMIT.flat && g[1] !== f[1] && dot(facing(f[3]), facing(g[3])) > 0.97) {
      const [p, q] = [looksLike(f[3]), looksLike(g[3])];
      if (p.some((v, j) => Math.abs(v - q[j]) > 0.02)) {
        const id = f[1] < g[1] ? `${f[1]} ${g[1]}` : `${g[1]} ${f[1]}`;
        const at = d.map(v => v * f[0]);
        at.gap = g[0] - f[0];
        flat.set(id, [...(flat.get(id) || []), at]);
        if (dot(facing(f[3]), facing(g[3])) > 0.9998) even.add(id);
      }
    }
  }
  const list = m => [...m].map(([id, at]) => ({ who: String(id).split(' ').map(q => name(+q)), even: even.has(id), at, much: at.length * each })).sort((a, b) => b.much - a.much);
  return { flat: list(flat), open, bare: list(bare), past: list(past), each };
}

// 3. What a control goes into on its way that it does not touch at rest, or goes deeper into: { who, what, deep, at, pose }.
export function sweeps(c) {
  const { k, parts, name } = c,
    out = new Map(),
    still = parts.filter(p => p.shape !== k.glass && p.shape !== k.outside && !k.moving.some(m => m.shape === p.shape)),
    s = new Solid(still);
  const turned = (m, { x = 0, z = 0, s: slide = 0 }, swing = m.swing) => {
    // (Euler XYZ, as the view turns them)
    const [cx, sx, cz, sz] = [Math.cos(x * swing), Math.sin(x * swing), Math.cos(z * swing), Math.sin(z * swing)];
    return p => {
      const q = sub(p, m.pivot),
        u = [q[0] * cz - q[1] * sz, q[0] * sz + q[1] * cz, q[2]];
      return [u[0] + m.pivot[0], u[1] * cx - u[2] * sx + m.pivot[1], u[1] * sx + u[2] * cx + m.pivot[2] + slide];
    };
  };
  const into = (m, pose, solid) => {
    const by = new Map(),
      go = turned(m, pose);
    for (const p of parts.filter(q => q.shape === m.shape))
      for (const [a, b] of edges(p)) {
        const [u, v] = [go(a), go(b)];
        const on = new Map(),
          l = Math.hypot(...sub(v, u));
        pierce(solid, u, v, (o, t, way) => on.set(o, [...(on.get(o) || []), [t, way]]));
        for (const [o, hits] of on) {
          hits.sort((x, y) => x[0] - y[0]);
          // (how much of the edge is in it: up to where it comes out, or to its end)
          let deep = 0;
          hits.forEach(([t, way], i) => {
            if (way > 0) deep += ((hits[i + 1]?.[0] ?? 1) - t) * l;
            else if (!i) deep += t * l;
          });
          const key = `${p.id} ${o}`,
            was = by.get(key);
          if (!was || was.deep < deep) by.set(key, { who: p.id, what: o, deep, at: u.map((c, i) => c + (v[i] - c) * hits[0][0]) });
        }
      }
    return by;
  };
  for (const m of k.moving) {
    if (m.hull || !TURN[m.name]) continue;
    const rest = into(m, {}, s);
    for (const pose of TURN[m.name])
      for (const [key, hit] of into(m, pose, s)) {
        const more = hit.deep - (rest.get(key)?.deep || 0);
        if (more < (rest.has(key) ? LIMIT.seated : LIMIT.sweep)) continue;
        if (k.parts[hit.who].at === k.parts[hit.what].at && k.parts[hit.what].kind !== 'lathe') continue; // (a lever in its own slot)
        const id = `${m.name}: ${name(hit.who)} into ${name(hit.what)}`;
        if (!out.has(id) || out.get(id).more < more) out.set(id, { id, who: hit.who, what: hit.what, more, new: !rest.has(key), at: hit.at, pose });
      }
  }
  return [...out.values()].sort((a, b) => b.more - a.more);
}

// 4. What comes so near his eye, as the cabin sways, that the view's near plane cuts it.
export function closest(c) {
  const { k, parts, name } = c,
    by = new Map();
  for (const p of parts) {
    if (p.shape === k.glass) continue;
    let best = 1e9,
      at = null;
    for (let i = p.from; i < p.to; i++) {
      const j = p.shape.idx[i] * 3,
        v = [p.shape.pos[j], p.shape.pos[j + 1], p.shape.pos[j + 2]],
        l = Math.hypot(Math.max(0, Math.abs(v[0]) - SWAY.x), Math.max(0, Math.abs(v[1]) - SWAY.y), v[2] < 0 ? Math.max(0, -v[2] - SWAY.z[1]) : Math.max(0, v[2] + SWAY.z[0]));
      if (l < best) (best = l), (at = v);
    }
    if (best < LIMIT.near * 1.8) by.set(p.id, { who: name(p.id), l: best, at });
  }
  return [...by.values()].sort((a, b) => a.l - b.l);
}

// What is as it should be, and looks to the lists above as if it were not: [cabins, a part of the line, why].
const MEANT = [
  ['gen_droid', /pedal[LR]: tube .* into box/, 'the rods that work its legs run in their guides'],
  ['halo_cov_heavy', /stick: ball .* into one /, 'the ball the column turns on, half in the floor: it goes round on its own middle'],
  ['halo_longsword', /panel .* over .*panel/, 'the chart is laid on the foot of the panel'],
  ['scimitar tie_bomber', /grab .* over .*panel/, 'the handle on its plate'],
  ['tie_interceptor', /torus .* over .*lamp/, 'bands round the tubes'],
  ['rebel_ywing zann_houndstooth gen_republic ntb ntb_wedge', /lathe .* over .*lamp/, 'a button in the end of a grip, a lamp in its ring'],
  ['halo_broadsword', /sign .* over .*panel/, 'a sign let into the panel'],
  ['rebel_xwing', /tube .* over .*panel/, 'the hose lies over the lid of the case it is plugged into']
];
// What is wrong with a cabin, one line each, with how much of it there is.
export function wrong(id, { rays = 80000 } = {}) {
  const c = lay(id),
    l = looks(c, rays),
    out = [],
    say = (kind, much, text) => MEANT.some(([ids, what]) => ids.split(' ').includes(id) && what.test(text)) || out.push(`${kind} ${much}: ${text}`);
  for (const f of l.flat.filter(f => f.much > LIMIT.spot * 25)) say('two faces in one place,', (f.much * 1e4).toFixed(1), `${f.who.join(' and ')} at ${spot(f.at[f.at.length >> 1])}`);
  for (const f of l.bare) say('the hull inside the cabin,', (f.much * 1e4).toFixed(1), `${f.who} at ${spot(f.at[f.at.length >> 1])}`);
  if (l.open.length * l.each > LIMIT.open) say('a gap to the outside,', (l.open.length * l.each * 1e4).toFixed(1), `towards ${l.open.slice(0, 3).map(d => d.map(v => v.toFixed(2)).join()).join('; ')}`);
  for (const f of sweeps(c)) say('a control goes into something,', `${cm(f.more)} cm`, `${f.id} at ${spot(f.at)} ${JSON.stringify(f.pose)}`);
  for (const f of closest(c)) say('cut by the near plane,', `${cm(f.l)} cm`, `${f.who} at ${spot(f.at)}`);
  for (const q of cuts(c, true).filter(q => q.edge !== undefined && q.hid > LIMIT.hid)) say('hidden behind what cuts into it,', `${(q.hid * 100).toFixed(1)}%`, `${c.name(q.edge === q.a ? q.b : q.a)} over ${c.name(q.edge)} at ${spot(q.seen[q.seen.length >> 1].p)}`);
  return out;
}

// (what is made together, as one, is put together on purpose)
const k0 = (c, q) => c.k.parts[q.a].at !== c.k.parts[q.b].at;

if (/[\\/]sf-cabin-clip\.mjs$/.test(process.argv[1] || '')) {
  const ids = process.argv.slice(2).filter(a => CABINS[a]);
  // (without --all: only what is wrong)
  if (!process.argv.includes('--all')) for (const id of ids.length ? ids : Object.keys(CABINS)) console.log([id, ...wrong(id, { rays: 260000 })].join('\n  '));
  else for (const id of ids.length ? ids : Object.keys(CABINS)) {
    const c = lay(id);
    console.log(`\n=== ${id}`);
    const l = looks(c);
    for (const f of l.flat.filter(f => f.much > (f.even ? LIMIT.spot : 4e-4))) console.log(`  [flat] ${(f.much * 1e4).toFixed(1)}: ${f.who.join(' and ')} at ${spot(f.at[f.at.length >> 1])}`);
    for (const f of l.bare) console.log(`  [hull] ${(f.much * 1e4).toFixed(1)}: ${f.who} at ${spot(f.at[f.at.length >> 1])}`);
    for (const f of l.past.filter(f => !/^(beam|box|one|face)/.test(f.who[0]))) console.log(`  [past] ${(f.much * 1e4).toFixed(1)}: ${f.who} at ${spot(f.at[f.at.length >> 1])}`);
    if (l.open.length) console.log(`  [open] ${(l.open.length * l.each * 1e4).toFixed(1)}: ${l.open.slice(0, 5).map(d => d.map(v => v.toFixed(3)).join()).join('; ')}`);
    for (const f of sweeps(c)) console.log(`  [sweep] ${cm(f.more)} cm${f.new ? '' : ' more'}: ${f.id} at ${spot(f.at)} ${JSON.stringify(f.pose)}`);
    for (const f of closest(c)) console.log(`  [near] ${cm(f.l)} cm: ${f.who} at ${spot(f.at)}`);
    for (const q of cuts(c).filter(q => q.seen.length > 1 && k0(c, q)).sort((a, b) => b.deep - a.deep)) console.log(`  [${q.edge ? 'edge' : q.through ? 'through' : 'cut'}] ${q.edge ? `${(q.hid * 100).toFixed(1)}% hid, ` : ''}${cm(q.deep)} cm, seen ${q.seen.length}/${q.at.length}: ${c.name(q.a)} and ${c.name(q.b)} at ${spot(q.seen[q.seen.length >> 1].p)}`);
  }
}
