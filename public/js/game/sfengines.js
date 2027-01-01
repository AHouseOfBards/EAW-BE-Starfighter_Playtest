// Where a starfighter's engines are, read from its model: the points the Starfighter modes draw a craft's engine
// plumes and afterburner flares at (render.js, through engineNozzlesForUnit in sfdefs.js). Points are in the
// craft's own frame before its scale: x forward, y to its left, z up (as Unit.localOf).
//
// A model's engines are the first of these it has, leaving out effects the game's files do not have:
// 1. Engine particle proxies (named for an engine, or "pe_"), placed as the original game places their particles.
//    An effect hung on a bone whose parent carries a small mesh (the base game's hidden "engines" card) is emitted
//    from that mesh's corners, so each corner is an engine. Any other is one engine at its bone. A proxy on a bone
//    hidden at rest belongs to the S-foils-closed pose (the X-wing's second engine card).
// 2. A hidden mesh named for the engines: its corners.
// 3. Glow meshes (additive, shown). Both mods light their engines this way and have no engine proxies. Each
//    separate piece of glow is an engine, and pieces that touch are one. In a mesh not named for the engines
//    ("Lights", "LM", "hull"), glow facing forward or to the side is a running light, and a piece larger than a third
//    of the craft is a lit panel or sail, so neither counts (mergePieces).
// A model with none of these gives no points; the caller then uses its craft class's pattern, set on the back of the
// hull (rearOf).

import { NOZZLES_AT } from './sfnozzles.js';

const MAX_EMITTER_VERTS = 96;
// One of more vertices than this is engines only if they gather at a few places (Age of Legends's XJ3 has four small discs
// in one mesh, its Shadow Droid a cone whose rim is one engine).
const PLAIN_EMITTER_VERTS = 64;
const MOST_GATHERED = 8;
const ENGINE_NAME = /engine|thrust|exhaust/i;
// Engine effects whose names do not say so in full: IG-2000's, the only effect its model has, and "P_Eng_XG1" and the like.
const OTHER_ENGINE_EFFECTS = /^p_ig2000(\.alo)?$|(^|_)eng(_|\d|$)/i;
// Whether a model's effect of this name is the glow of an engine.
export const engineEffect = name => ENGINE_NAME.test(name) || /^pe_/i.test(name) || OTHER_ENGINE_EFFECTS.test(name);
// Engine effects that fill a bar along the x of their bone, not one place (Slave I's): [half its length, y, z].
const BAR_EFFECTS = { p_slaveenginebar: [4.25, 0.25, 0.25] };
const BAR_POINTS = 5;
const NOT_GLOW = /muzzle|flash|shield|blast|collision|damage/i;

// Rest-pose bone matrices of ALO model data, 3x4 row-major.
function boneMatrices(data) {
  const out = [];
  const world = i => {
    if (out[i]) return out[i];
    const b = data.bones[i],
      m = b.matrix || [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
    if (b.parent < 0 || b.parent === i) return (out[i] = m);
    const p = world(b.parent),
      r = new Array(12);
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 3; col++) r[row * 4 + col] = p[row * 4] * m[col] + p[row * 4 + 1] * m[4 + col] + p[row * 4 + 2] * m[8 + col];
      r[row * 4 + 3] = p[row * 4] * m[3] + p[row * 4 + 1] * m[7] + p[row * 4 + 2] * m[11] + p[row * 4 + 3];
    }
    return (out[i] = r);
  };
  for (let i = 0; i < data.bones.length; i++) world(i);
  return out;
}

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

// A model point in the craft's frame: forward is the model's -y, left its +x.
const toCraft = (m, x, y, z) => ({
  x: -(m[4] * x + m[5] * y + m[6] * z + m[7]),
  y: m[0] * x + m[1] * y + m[2] * z + m[3],
  z: m[8] * x + m[9] * y + m[10] * z + m[11]
});

// Which bones each vertex of geometry `g` follows as they move, or null. Such vertices lie in the model's own frame at rest, not in
// their bone's (model.js draws them so).
const skinOf = g => (g.boneMap && /RSkin|B4I4/.test(g.format || '') && g.vertices.skinIndex) || null;

// Every vertex of `mesh` in the craft's frame, with its normal, and its triangles.
function meshVerts(mesh, W) {
  const out = [];
  for (const sub of mesh.subs) {
    const g = sub.geometry;
    if (!g?.vertices?.pos || !g.nVerts) continue;
    const P = g.vertices.pos,
      N = g.vertices.nrm,
      S = skinOf(g),
      base = out.length;
    for (let i = 0; i < g.nVerts; i++) {
      const bone = S ? g.boneMap[S[i * 4]] : mesh.bone,
        m = S ? IDENTITY : W[bone] || IDENTITY;
      const p = toCraft(m, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
      p.bone = W[bone] ? bone : -1;
      if (N) {
        const nx = N[i * 3],
          ny = N[i * 3 + 1],
          nz = N[i * 3 + 2];
        p.nx = -(m[4] * nx + m[5] * ny + m[6] * nz);
        p.ny = m[0] * nx + m[1] * ny + m[2] * nz;
        p.nz = m[8] * nx + m[9] * ny + m[10] * nz;
      }
      out.push(p);
    }
    const I = g.indices;
    if (I) for (let t = 0; t + 2 < I.length; t += 3) (out.tris ||= []).push(base + I[t], base + I[t + 1], base + I[t + 2]);
  }
  return out;
}

// The distinct points of a list, closer than `tol` taken as one.
function distinct(points, tol) {
  const out = [];
  for (const p of points) if (!out.some(q => Math.abs(q.x - p.x) <= tol && Math.abs(q.y - p.y) <= tol && Math.abs(q.z - p.z) <= tol)) out.push({ ...p });
  return out;
}

// The connected pieces of a mesh's triangles, each with its centre, extent and mean normal.
function pieces(verts) {
  const n = verts.length,
    parent = new Int32Array(n).map((_, i) => i);
  const find = i => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const T = verts.tris || [];
  for (let t = 0; t < T.length; t += 3) {
    const a = find(T[t]);
    parent[find(T[t + 1])] = a;
    parent[find(T[t + 2])] = a;
  }
  const by = new Map();
  for (let i = 0; i < n; i++) {
    const v = verts[i],
      k = find(i);
    let p = by.get(k);
    if (!p) by.set(k, (p = { n: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, verts: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }));
    p.n++;
    p.verts.push(v);
    p.x += v.x;
    p.y += v.y;
    p.z += v.z;
    p.nx += v.nx || 0;
    p.ny += v.ny || 0;
    p.nz += v.nz || 0;
    [v.x, v.y, v.z].forEach((c, j) => {
      p.min[j] = Math.min(p.min[j], c);
      p.max[j] = Math.max(p.max[j], c);
    });
  }
  return [...by.values()].map(p => ({
    n: p.n,
    bone: p.verts[0].bone,
    verts: p.verts,
    x: p.x / p.n,
    y: p.y / p.n,
    z: p.z / p.n,
    nx: p.nx / p.n,
    ny: p.ny / p.n,
    nz: p.nz / p.n,
    min: p.min,
    max: p.max,
    size: Math.max(p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2])
  }));
}

// Pieces of glow that touch (their boxes meet, give or take 0.4% of the craft) are one engine: a nozzle's rim and
// disc, or the two sides of one card. Engine meshes on different bones are different engines, as they move apart (the
// Remake X-wing's four, one on the end of each S-foil, overlap at rest); each of those is at the middle of its glow. The engine is at the middle of them across the craft, at their back face.
// Unless it is in a mesh named for the engines, glow that faces anywhere but back is a light, not an engine. A closed
// shape of glow faces every way, so it counts.
function mergePieces(list, craft, hull) {
  const gap = craft * 0.004,
    parent = list.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const apart = new Set();
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      if (![0, 1, 2].every(k => list[i].min[k] <= list[j].max[k] + gap && list[j].min[k] <= list[i].max[k] + gap)) continue;
      if (list[i].named && list[j].named && list[i].bone !== list[j].bone) apart.add(list[i]).add(list[j]);
      else parent[find(j)] = find(i);
    }
  const groups = new Map();
  list.forEach((p, i) => {
    const k = find(i);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(p);
  });
  const out = [];
  out.whole = []; // (each piece as the one nozzle it is, with its size: nozzlesIn)
  for (const g of groups.values()) {
    const n = g.reduce((t, p) => t + p.n, 0),
      mean = key => g.reduce((t, p) => t + p[key] * p.n, 0) / n,
      nx = mean('nx'),
      side = Math.hypot(mean('ny'), mean('nz'));
    if (!g.some(p => p.named) && Math.hypot(nx, side) >= 0.3 && !(nx <= -0.3 && -nx >= side)) continue;
    const bone = g.reduce((a, p) => (p.n > a.n ? p : a)).bone;
    const lo = k => Math.min(...g.map(p => p.min[k])),
      hi = k => Math.max(...g.map(p => p.max[k])),
      wide = hi(1) - lo(1),
      tall = hi(2) - lo(2),
      long = Math.max(wide, tall),
      ratio = long / Math.max(Math.min(wide, tall), long * 0.02);
    out.whole.push({ x: lo(0), y: (lo(1) + hi(1)) / 2, z: (lo(2) + hi(2)) / 2, wide, tall, deep: hi(0) - lo(0), bone, named: g.some(p => p.named), back: nx <= -0.5 });
    if (!(ratio >= (long >= craft * 0.25 ? 4.5 : 6))) {
      // (glow that sticks out behind the hull, as a card kept apart from another on its own bone does, is the engine's
      // flame: the engine is at its middle)
      const y = mean('y'),
        z = mean('z'),
        out_ = g.some(p => apart.has(p)) || (hull && lo(0) < rearOf(hull, y, z) - craft * 0.06);
      out.push({ x: out_ ? (lo(0) + hi(0)) / 2 : lo(0), y, z, bone });
      continue;
    }
    // A bar of glow, six or more times as long as it is deep (the Millennium Falcon's), or four and a half when it is
    // a quarter as long as the craft (Slave I's in Thrawn's Revenge), is a row of engines along it, each at the back of the bar there (the bar may curve).
    const along = wide >= tall ? 'y' : 'z',
      from = along === 'y' ? lo(1) : lo(2),
      verts = g.flatMap(p => p.verts).sort((a, b) => a[along] - b[along]),
      count = Math.min(BAR_POINTS, Math.round(ratio));
    for (let i = 0; i < count; i++) {
      const at = from + ((i + 0.5) / count) * long,
        point = { x: backAlong(verts, along, at), y: (lo(1) + hi(1)) / 2, z: (lo(2) + hi(2)) / 2, bone };
      point[along] = at;
      out.push(point);
    }
  }
  return out;
}

// The back of a bar at `at` along it, between its rearmost vertices either side. `verts` are in order along it.
function backAlong(verts, along, at) {
  const tol = 1e-3 * (verts[verts.length - 1][along] - verts[0][along]);
  const back = v => verts.reduce((x, q) => (Math.abs(q[along] - v[along]) <= tol ? Math.min(x, q.x) : x), v.x);
  let i = verts.findIndex(v => v[along] >= at);
  if (i < 0) i = verts.length - 1;
  const b = verts[i],
    a = verts[Math.max(0, i - 1)],
    span = b[along] - a[along];
  return span > 0 ? back(a) + ((back(b) - back(a)) * (at - a[along])) / span : back(b);
}

// Whether `mesh` is only the shape a craft is hit by. (Awakening of the Rebellion's MC30 has that mark on
// all of its hull, and Republic at War's light cruiser on all but a few bits.)
const marked = new WeakMap();
function unseen(data, mesh) {
  if (!mesh.collision) return false;
  if (!marked.has(data)) {
    const verts = [0, 0];
    for (const m of data.meshes) if (!m.hidden && !additive(m)) verts[m.collision ? 1 : 0] += m.subs.reduce((t, q) => t + (q.geometry?.nVerts || 0), 0);
    marked.set(data, verts[0] > verts[1] * 0.1);
  }
  return marked.get(data);
}

const additive = mesh => mesh.subs.some(s => /additive/i.test(s.material?.shader || ''));

// The craft's extent and the points of its hull (its shown, solid meshes; at most a few thousand of them), for
// finding the back of the hull (rearOf).
const HULL_POINTS = 4000;
function hullOf(data, W) {
  let pts = [];
  for (const mesh of data.meshes) {
    if (mesh.hidden || unseen(data, mesh) || additive(mesh) || NOT_GLOW.test(mesh.name)) continue;
    for (const v of meshVerts(mesh, W)) pts.push(v);
  }
  if (!pts.length) return null;
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  for (const p of pts)
    [p.x, p.y, p.z].forEach((c, j) => {
      min[j] = Math.min(min[j], c);
      max[j] = Math.max(max[j], c);
    });
  const step = Math.ceil(pts.length / HULL_POINTS);
  if (step > 1) pts = pts.filter((_, i) => i % step === 0);
  return { min, max, pts, size: Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]), memo: new Map() };
}

// Each point's place in its bone's rest frame (`local`, model axes), so it can follow the bone as the model animates
// (livePoints). A point on no bone, or on a bone that flattens it, keeps only its rest place.
function boneLocal(points, W) {
  for (const p of points) {
    const m = p.bone >= 0 ? W[p.bone] : null;
    if (!m) continue;
    const [a, b, c, , d, e, f, , g, h, i] = m,
      A = e * i - f * h,
      B = f * g - d * i,
      C = d * h - e * g,
      det = a * A + b * B + c * C;
    if (Math.abs(det) < 1e-9) continue;
    // (the model point: forward is the model's -y, left its +x; see toCraft)
    const x = p.y - m[3],
      y = -p.x - m[7],
      z = p.z - m[11];
    p.local = [
      (A * x + (c * h - b * i) * y + (b * f - c * e) * z) / det,
      (B * x + (a * i - c * g) * y + (c * d - a * f) * z) / det,
      (C * x + (b * g - a * h) * y + (a * e - b * d) * z) / det
    ];
  }
  return points;
}

// `points` (a set's `open`) where model instance `inst` has them now, in the craft's frame: each point with a bone
// follows that bone's current pose up to the model's root (the S-foils as they open and close); the others stay put.
export function livePoints(points, inst) {
  const bones = inst?.bones;
  if (!bones?.length) return points;
  return points.map(p => {
    let o = p.local && bones[p.bone];
    if (!o) return p;
    let [x, y, z] = p.local;
    for (; o && o !== inst.root; o = o.parent) {
      const s = o.scale,
        q = o.quaternion,
        t = o.position;
      x *= s.x;
      y *= s.y;
      z *= s.z;
      // (rotate by q: v + 2w(u x v) + 2u x (u x v))
      const cx = q.y * z - q.z * y,
        cy = q.z * x - q.x * z,
        cz = q.x * y - q.y * x;
      const rx = x + 2 * (q.w * cx + q.y * cz - q.z * cy),
        ry = y + 2 * (q.w * cy + q.z * cx - q.x * cz),
        rz = z + 2 * (q.w * cz + q.x * cy - q.y * cx);
      x = rx + t.x;
      y = ry + t.y;
      z = rz + t.z;
    }
    return { x: -y, y: x, z };
  });
}

function enginesOf(data) {
  const W = boneMatrices(data),
    hull = hullOf(data, W),
    size = hull ? hull.size : 1,
    tol = size * 0.02;
  const shownBone = i => {
    for (let b = i; b >= 0; b = data.bones[b].parent === b ? -1 : data.bones[b].parent) if (data.bones[b].visible === false) return false;
    return true;
  };
  const sets = [];
  const add = (open, closed, source) => {
    if (open.length) sets.push({ open, closed: closed?.length ? pairUp(open, closed) : null, source });
  };
  // 1. Engine particle proxies.
  const open = [],
    closed = [];
  for (const px of data.proxies) {
    if (px.hidden || !engineEffect(px.name) || !data.bones[px.bone]) continue;
    const bone = data.bones[px.bone],
      emitter = data.meshes.find(
        m =>
          (m.bone === px.bone || (m.bone === bone.parent && data.bones[bone.parent]?.parent >= 0)) &&
          !unseen(data, m) &&
          !NOT_GLOW.test(m.name) &&
          (m.hidden || ENGINE_NAME.test(m.name)) &&
          m.subs.reduce((n, s) => n + (s.geometry?.nVerts || 0), 0) <= MAX_EMITTER_VERTS
      );
    const bar = BAR_EFFECTS[px.name.toLowerCase().replace('.alo', '')];
    const verts = emitter && meshVerts(emitter, W),
      corners = verts && distinct(verts, tol);
    const pts = corners && (verts.length <= PLAIN_EMITTER_VERTS || corners.length <= MOST_GATHERED)
      ? corners
      : bar
        ? Array.from({ length: BAR_POINTS }, (_, i) => toCraft(W[px.bone], bar[0] * ((2 * i + 1) / BAR_POINTS - 1), bar[1], bar[2]))
        : [toCraft(W[px.bone], 0, 0, 0)];
    for (const p of pts) p.effect = px.name;
    (shownBone(px.bone) ? open : closed).push(...pts);
  }
  add(distinct(open, tol), distinct(closed, tol), 'proxy');
  // 2. A hidden engine mesh.
  const card = data.meshes.find(m => m.hidden && ENGINE_NAME.test(m.name) && !/01$/.test(m.name));
  if (card) {
    const pts = distinct(meshVerts(card, W), tol),
      shut = data.meshes.find(m => m.hidden && m !== card && ENGINE_NAME.test(m.name) && /01$/.test(m.name));
    add(pts, shut && distinct(meshVerts(shut, W), tol), 'card');
  }
  // 3. Glow meshes.
  const glow = [];
  for (const mesh of data.meshes) {
    if (mesh.hidden || !additive(mesh) || NOT_GLOW.test(mesh.name)) continue;
    const named = ENGINE_NAME.test(mesh.name);
    for (const p of pieces(meshVerts(mesh, W))) {
      if (!named && (p.size > size / 3 || (Math.abs(p.nx) < 0.25 && Math.hypot(p.ny, p.nz) > 0.6))) continue;
      p.named = named;
      glow.push(p);
    }
  }
  const lit = mergePieces(glow, size, hull);
  add(boneLocal(lit, W), null, 'glow');
  return { sets, hull, lit: boneLocal(lit.whole, W) };
}

const cache = new WeakMap();

// What ALO model `data` says of its engines (cached): { sets, hull }, `sets` one { open, closed, source } for each
// source above that it has, in order. `open` are the engine points with the S-foils open (or the only points),
// `closed` the same engines with them closed, in the same order, or null. A point from a particle proxy names its
// effect (`effect`): a game's files may not have it, so the original draws nothing there (the base game's B-wing
// names "pe_bwing_yellow"). A set with no effects left gives way to the next (Thrawn's Revenge's BTL-S1 Y-wing).
export function craftEngines(data) {
  if (!data?.meshes) return null;
  let e = cache.get(data);
  if (!e) {
    e = enginesOf(data);
    cache.set(data, e);
  }
  return e;
}

// Orders `closed` to match `open` engine by engine (nearest first); null when the counts differ.
function pairUp(open, closed) {
  if (closed.length !== open.length) return null;
  const left = closed.slice();
  return open.map(o => {
    let best = 0;
    for (let i = 1; i < left.length; i++) if (Math.hypot(left[i].y - o.y, left[i].z - o.z) < Math.hypot(left[best].y - o.y, left[best].z - o.z)) best = i;
    return left.splice(best, 1)[0];
  });
}

// The back of the hull at (y, z) across the craft, in the same frame: the rearmost hull point near that line, looking
// further out where the hull has none close; the back of the whole craft where it has none at all.
export function rearOf(hull, y, z) {
  if (!hull) return 0;
  const key = Math.round((y / hull.size) * 200) + ',' + Math.round((z / hull.size) * 200);
  let v = hull.memo.get(key);
  if (v === undefined) {
    v = hull.min[0];
    for (let r = hull.size * 0.06, k = 0; k < 4; k++, r *= 2) {
      let best = Infinity;
      for (const p of hull.pts) if (p.x < best && Math.hypot(p.y - y, p.z - z) <= r) best = p.x;
      if (Number.isFinite(best)) {
        v = best;
        break;
      }
    }
    hull.memo.set(key, v);
  }
  return v;
}

// ---- the size and shape of each nozzle

// The hull seen from straight behind: for each cell of a grid across it, how far back its rearmost surface lies.
const VIEW = 448;
export function fromBehind(data) {
  const W = boneMatrices(data),
    all = [];
  let y0 = Infinity,
    y1 = -Infinity,
    z0 = Infinity,
    z1 = -Infinity;
  for (const mesh of data.meshes) {
    if (mesh.hidden || unseen(data, mesh) || additive(mesh) || NOT_GLOW.test(mesh.name)) continue;
    const V = meshVerts(mesh, W);
    if (!V.tris) continue;
    all.push(V);
    for (const p of V) {
      y0 = Math.min(y0, p.y);
      y1 = Math.max(y1, p.y);
      z0 = Math.min(z0, p.z);
      z1 = Math.max(z1, p.z);
    }
  }
  if (!all.length) return null;
  const cell = Math.max(y1 - y0, z1 - z0, 1e-6) / VIEW,
    nx = Math.ceil((y1 - y0) / cell) + 1,
    ny = Math.ceil((z1 - z0) / cell) + 1,
    back = new Float32Array(nx * ny).fill(Infinity);
  for (const V of all)
    for (let t = 0, T = V.tris; t < T.length; t += 3) {
      const a = V[T[t]],
        b = V[T[t + 1]],
        c = V[T[t + 2]],
        ay = (a.y - y0) / cell,
        az = (a.z - z0) / cell,
        by = (b.y - y0) / cell,
        bz = (b.z - z0) / cell,
        cy = (c.y - y0) / cell,
        cz = (c.z - z0) / cell,
        area = (by - ay) * (cz - az) - (cy - ay) * (bz - az);
      if (Math.abs(area) < 1e-9) continue;
      const i1 = Math.floor(Math.max(ay, by, cy)),
        j1 = Math.floor(Math.max(az, bz, cz));
      for (let j = Math.max(0, Math.ceil(Math.min(az, bz, cz))); j <= j1; j++)
        for (let i = Math.max(0, Math.ceil(Math.min(ay, by, cy))); i <= i1; i++) {
          const u = ((by - i) * (cz - j) - (cy - i) * (bz - j)) / area,
            v = ((cy - i) * (az - j) - (ay - i) * (cz - j)) / area,
            w = 1 - u - v;
          if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
          const x = u * a.x + v * b.x + w * c.x,
            k = j * nx + i;
          if (x < back[k]) back[k] = x;
        }
    }
  return { y0, z0, cell, nx, ny, back, at: (y, z) => {
    const i = Math.round((y - y0) / cell),
      j = Math.round((z - z0) / cell);
    return i < 0 || j < 0 || i >= nx || j >= ny ? Infinity : back[j * nx + i];
  } };
}

// The engine's mouth in the hull at (y, z), seen from behind: out from there to where the surface breaks off, on every side,
// be it a bell's lip or the end of the hull. { y, z, wide, tall, floor }, or null where that is no round or oblong shape within
// `most` across (the smooth back of a TIE's ball has no edge that is an engine's).
const WAYS = 24,
  COS = Array.from({ length: WAYS }, (_, k) => Math.cos((k / WAYS) * 2 * Math.PI)),
  SIN = Array.from({ length: WAYS }, (_, k) => Math.sin((k / WAYS) * 2 * Math.PI));
function openingAt(view, y, z, size, most) {
  const step = Math.max(size * 0.005, view.cell * 1.5),
    reach = new Float64Array(WAYS),
    from = { y, z };
  let floor = Infinity;
  for (let round = 0; round < 5; round++) {
    floor = view.at(y, z);
    if (!Number.isFinite(floor)) return null;
    let my = 0,
      mz = 0;
    for (let k = 0; k < WAYS; k++) {
      let r = 0,
        last = floor;
      for (let d = view.cell; d <= most; d += view.cell) {
        const x = view.at(y + COS[k] * d, z + SIN[k] * d);
        if (!(Math.abs(x - last) <= step)) {
          r = d - view.cell / 2;
          break;
        }
        last = x;
      }
      if (!r) return null;
      reach[k] = r;
      my += COS[k] * r;
      mz += SIN[k] * r;
    }
    // (its middle is where the ways to its edge balance)
    y += my / WAYS;
    z += mz / WAYS;
    if (Math.hypot(y - from.y, z - from.z) > most) return null;
  }
  const mean = reach.reduce((n, r) => n + r, 0) / WAYS,
    odd = Math.sqrt(reach.reduce((n, r) => n + (r - mean) ** 2, 0) / WAYS) / mean;
  if (odd < 0.2) return mean * 2 <= most ? { y, z, wide: mean * 2, tall: mean * 2, floor } : null;
  const wide = reach[0] + reach[WAYS / 2],
    tall = reach[WAYS / 4] + reach[(WAYS / 4) * 3],
    // (an oblong's corners are where its sides say)
    at = k => Math.min(wide / 2 / Math.max(Math.abs(COS[k]), 1e-6), tall / 2 / Math.max(Math.abs(SIN[k]), 1e-6));
  return Math.max(wide, tall) <= most * 1.5 && Math.max(wide / tall, tall / wide) > 1.3 && reach.every((r, k) => Math.abs(r - at(k)) < 0.35 * at(k)) ? { y, z, wide, tall, floor } : null;
}

// How large an engine is that nothing in the model tells the size of, as a share of its craft.
const PLAIN_SIZE = 0.04;
const LARGE = 0.18; // (and the most a mouth in the hull is taken for one engine's)
const SLOT = 1.8; // (wider or taller than this many times the other way: a slot)
// A ship's lights that are engines: of those that face straight back in its after half, the ones at least this share of the
// ship, and of the largest of them.
const SHIP_LIGHT = { of: 0.008, ofMost: 0.3 };

// The nozzles of model data `data` in its own units and the craft's frame: { x, y, z, wide, tall, slot, from, points }. `points`
// are the engine points they stand for (indices of the list given, for a craft: engineNozzlesForUnit); `from` says what
// gave the size: 'glow' a piece of its engines' glow, 'hull' the opening in its hull, 'halo' a
// card of glow larger than the engine, 'row' a row of points, 'effect' its engine effect
// (`effectSize(name)`, in the model's units), or 'share'.
export function nozzlesFor(data, points, effectSize = null, ship = false, model = '') {
  const e = craftEngines(data);
  if (!e || !points.length) return [];
  const listed = !ship && listedNozzles(data, model);
  if (listed) {
    // (each engine point goes with the nozzle nearest to it)
    points.forEach((p, i) => listed.reduce((a, n) => (Math.hypot(n.y - p.y, n.z - p.z) < Math.hypot(a.y - p.y, a.z - p.z) ? n : a)).points.push(i));
    return listed;
  }
  const size = e.hull?.size || 1,
    view = (e.view ??= fromBehind(data)),
    across = view ? Math.max(view.nx, view.ny) * view.cell : size,
    left = points.map((p, i) => ({ ...p, i })),
    out = [];
  const add = (from, wide, tall, at, list) => {
    const most = size / 2;
    wide = Math.min(wide, most);
    tall = Math.min(tall, most);
    out.push({ ...at, wide, tall, slot: Math.max(wide / tall, tall / wide) > SLOT, from, points: list.map(p => p.i) });
  };
  const take = keep => {
    const got = left.filter(keep);
    for (const p of got) left.splice(left.indexOf(p), 1);
    return got;
  };
  // 1. glow: all the points in one piece of it are one nozzle
  const tol = size * 0.012;
  for (const g of [...e.lit].sort((a, b) => a.wide * a.tall - b.wide * b.tall)) {
    if (g.wide < size * 0.004 || g.tall < size * 0.004) continue;
    const got = take(p => Math.abs(p.y - g.y) <= g.wide / 2 + tol && Math.abs(p.z - g.z) <= g.tall / 2 + tol && Math.abs(p.x - g.x) < size * 0.12);
    if (!got.length) continue;
    const halo = haloOver(view, g, size, across, true);
    if (!halo) add('glow', g.wide, g.tall, { x: g.x, y: g.y, z: g.z }, got);
    // (each of the mouths under a halo stands for the points nearest to it, or for them all)
    else for (const h of halo) add(h.from, h.wide, h.tall, h, got.filter(p => halo.every(q => Math.hypot(q.y - p.y, q.z - p.z) >= Math.hypot(h.y - p.y, h.z - p.z))));
  }
  // (a row of points close together is one long slot: the Millennium Falcon's)
  for (const p of ship ? [] : [...left]) {
    if (!left.includes(p)) continue;
    const row = left.filter(q => Math.abs(q.z - p.z) < tol && Math.abs(q.x - p.x) < size * 0.15).sort((a, b) => a.y - b.y),
      gap = Math.max(...row.map((q, i) => (i ? q.y - row[i - 1].y : 0)));
    if (row.length < 5 || gap > size * 0.1) continue;
    const y0 = row[0].y - gap / 2,
      y1 = row[row.length - 1].y + gap / 2;
    add('row', y1 - y0, Math.min(gap, size * PLAIN_SIZE), { x: row.reduce((t, q) => t + q.x, 0) / row.length, y: (y0 + y1) / 2, z: p.z }, take(q => row.includes(q)));
  }
  while (left.length) {
    const p = left[0],
      near = Math.min(...points.map((q, i) => (i === p.i ? Infinity : Math.hypot(q.y - p.y, q.z - p.z) < size * 0.005 ? Infinity : Math.hypot(q.y - p.y, q.z - p.z)))),
      hole = view && openingAt(view, p.y, p.z, size, across * 0.4);
    // 2. the hull: points within one mouth are one nozzle
    if (hole && hole.wide > size * 0.008 && hole.tall > size * 0.008 && Math.abs(hole.floor - p.x) < size * 0.25) {
      const inside = q => Math.abs(q.y - hole.y) <= hole.wide * 0.5 + tol && Math.abs(q.z - hole.z) <= hole.tall * 0.5 + tol && Math.abs(q.x - p.x) < size * 0.1;
      // (two engines in the middle of one round back, as a TIE's, are not that whole back; the corners of a card on its rim are)
      const held = points.filter(inside),
        apart = held.some(q => Math.hypot(q.y - p.y, q.z - p.z) > tol) && held.every(q => Math.hypot(q.y - hole.y, q.z - hole.z) < Math.min(hole.wide, hole.tall) * 0.3);
      if (inside(p) && !apart && Math.min(hole.wide, hole.tall) < size * LARGE) {
        const got = take(inside);
        add('hull', hole.wide, hole.tall, { x: Math.min(hole.floor, ...got.map(q => q.x)), y: hole.y, z: hole.z }, got);
        continue;
      }
    }
    left.shift();
    const own = p.effect && effectSize?.(p.effect),
      wide = Math.min(own || size * PLAIN_SIZE, near);
    add(own ? 'effect' : 'share', wide, wide, { x: p.x, y: p.y, z: p.z }, [p]);
  }
  matched(out, size);
  // (and those nearly as large as one another are the same engine, seen past more or less of its cowl)
  for (const n of out) {
    if (n.from !== 'hull' || n.slot) continue;
    const alike = out.filter(q => q.from === 'hull' && !q.slot && q.wide > n.wide * 0.7 && q.wide < n.wide * 1.45);
    n.like = alike.reduce((t, q) => t + q.wide, 0) / alike.length;
  }
  for (const n of out)
    if (n.like) {
      n.wide = n.tall = n.like;
      delete n.like;
    }
  return out;
}

// Makes each nozzle of `list` and the one across from it as large as one another: as the one the model tells more of, or the
// smaller.
function matched(list, size) {
  for (const n of list) {
    // (the nearest to its mirrored place)
    let twin = null,
      best = size * 0.03;
    for (const q of list) {
      const d = Math.max(Math.abs(q.y + n.y), Math.abs(q.z - n.z));
      if (q !== n && d < best) [twin, best] = [q, d];
    }
    if (!twin) continue;
    const less = SURE.indexOf(n.from) - SURE.indexOf(twin.from),
      [from, to] = less > 0 || (!less && n.wide * n.tall > twin.wide * twin.tall) ? [twin, n] : [n, twin];
    Object.assign(to, { wide: from.wide, tall: from.tall, slot: from.slot, from: from.from });
  }
  return list;
}

// Nozzles `list` as their light is drawn: each as far back as the hull that is seen in its mouth, which would hide it, and a
// craft's long slot that follows a curved hull (the Millennium Falcon's) in pieces side by side, each at its own place.
export function onHull(data, list, craft) {
  const e = craftEngines(data),
    view = e && (e.view ??= fromBehind(data));
  if (!view) return list;
  const back = n => {
    const seen = [];
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++) {
        const x = i * j && Math.abs(i * j) > 2 ? Infinity : view.at(n.y + i * 0.2 * n.wide, n.z + j * 0.2 * n.tall);
        if (Number.isFinite(x)) seen.push(x);
      }
    seen.sort((a, b) => a - b);
    // (a strut or a gun across it may stand before it, and it never leaves its mouth by much)
    return seen.length ? Math.max(Math.min(n.x, seen[Math.floor(seen.length * 0.1)]), n.x - Math.min(n.wide, n.tall) * 0.6) : n.x;
  };
  return list.flatMap(n => {
    const at = k => view.at(n.y + k * n.wide * 0.45, n.z),
      bend = Math.max(at(-1), at(1)) - at(0),
      pieces = Math.min(9, Math.floor((n.wide / (2 * n.tall) - 1) / 0.9) + 1);
    if (!craft || !n.slot || n.wide < n.tall || !(bend > n.tall * 0.4) || !Number.isFinite(bend) || pieces < 2) return [{ ...n, x: back(n) }];
    const wide = n.wide / (1 + 0.9 * (pieces - 1)); // (their soft ends lie over one another)
    return Array.from({ length: pieces }, (_, i) => {
      const y = n.y + (i - (pieces - 1) / 2) * wide * 0.9,
        x = view.at(y, n.z),
        slope = (view.at(y + wide * 0.4, n.z) - view.at(y - wide * 0.4, n.z)) / (wide * 0.8);
      // (`lean`: how far back its far side lies for each unit across, so that it lies along the hull)
      return { ...n, x: Number.isFinite(x) ? x : n.x, y, wide, lean: Math.abs(slope) < 1.2 ? -slope : 0, points: [], piece: true };
    });
  });
}

// What told a nozzle's size, the surest first.
const SURE = ['glow', 'hull', 'halo', 'row', 'effect', 'share'];

// A piece of glow is often a soft card much larger than the engine it lies on, or one over several of them (the Awakening of
// the Rebellion X-wing's, over all four). Then these are the mouths in the hull under it; where it hides none, one half as
// large as it. Null for a piece that is the size of its engine.
const HALO = 0.12; // (a piece larger than this much of the craft may be one)
function haloOver(view, g, size, across, craft = false) {
  const long = Math.max(g.wide, g.tall),
    short = Math.min(g.wide, g.tall);
  if (!view || long < across * HALO) return null;
  // (glow that fills its mouth, or lies in the middle of a larger one, is the engine's own)
  const hole = openingAt(view, g.y, g.z, size, across * 0.4);
  if (hole && Math.hypot(hole.y - g.y, hole.z - g.z) < short * 0.25 && Math.min(hole.wide, hole.tall) > short * 0.8) return null;
  const under = mouths(view, size, g, craft).filter(h => h.wide < long * 0.8 && h.wide > short * 0.12);
  if (under.length) return under;
  // (a craft's own strip of light, named as its engine: all of it burns)
  if (craft && g.named && long / short > SLOT && long > across * 0.45) return [{ ...g, from: 'glow' }];
  if (long / short > SLOT) return long > across * 0.45 ? [{ ...g, wide: g.wide * 0.6, tall: g.tall * 0.6, from: 'halo' }] : null;
  return [{ x: g.x, y: g.y, z: g.z, wide: g.wide / 2, tall: g.tall / 2, from: 'halo' }];
}

// The nozzles of `model` that are listed by hand (sfnozzles.js), each at the back of the hull there, or null.
function listedNozzles(data, model) {
  const e = craftEngines(data),
    rows = NOZZLES_AT[`${model.toLowerCase().replace(/\.alo$/, '')} ${(e.hull?.size || 1).toFixed(1)}`];
  if (!rows) return null;
  const view = (e.view ??= fromBehind(data));
  return rows.flatMap(([y, z, wide, tall = wide, alone, x = null]) => {
    const back = view.at(y, z),
      n = { x: x ?? (Number.isFinite(back) ? back : rearOf(e.hull, y, z)), y, z, wide, tall, slot: Math.max(wide / tall, tall / wide) > SLOT, from: 'list' };
    return (y && !alone ? [y, -y] : [y]).map(y => ({ ...n, y, points: [] }));
  });
}

// What nozzle `n`'s own light in the model is painted with: { tex, uv }, the picture's name and places on it (u, v, u, v ...),
// or null where the model has no glow there. For its color (sfenginelight.js).
export function glowPaint(data, n) {
  const W = boneMatrices(data),
    size = craftEngines(data)?.hull?.size || 1,
    tol = size * 0.01;
  let best = null;
  for (const mesh of data.meshes) {
    if (mesh.hidden || unseen(data, mesh) || !additive(mesh) || NOT_GLOW.test(mesh.name)) continue;
    for (const sub of mesh.subs) {
      const g = sub.geometry,
        tex = Object.entries(sub.material?.params || {}).find(([k, v]) => typeof v === 'string' && v && /base|texture/i.test(k) && !/normal|bump/i.test(k))?.[1];
      if (!tex || !g?.vertices?.uv || !g.indices || !g.nVerts) continue;
      const P = g.vertices.pos,
        T = g.vertices.uv,
        m = skinOf(g) ? IDENTITY : W[mesh.bone] || IDENTITY,
        inside = i => {
          const p = toCraft(m, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
          return Math.abs(p.y - n.y) < n.wide / 2 + tol && Math.abs(p.z - n.z) < n.tall / 2 + tol && Math.abs(p.x - n.x) < size * 0.12;
        },
        uv = [];
      for (let t = 0; t + 2 < g.indices.length && uv.length < 400; t += 3) {
        const c = [g.indices[t], g.indices[t + 1], g.indices[t + 2]];
        if (!c.some(inside)) continue;
        const u = (T[c[0] * 2] + T[c[1] * 2] + T[c[2] * 2]) / 3,
          v = (T[c[0] * 2 + 1] + T[c[1] * 2 + 1] + T[c[2] * 2 + 1]) / 3;
        uv.push(u, v);
        for (const i of c) uv.push((u + T[i * 2]) / 2, (v + T[i * 2 + 1]) / 2);
      }
      if (uv.length && (!best || uv.length > best.uv.length || (ENGINE_NAME.test(mesh.name) && !best.named))) best = { tex, uv, named: ENGINE_NAME.test(mesh.name) };
    }
  }
  return best;
}

// The parts of a model that are its engines' own light by their picture, whatever they are called: such a picture is on them,
// and nearly all of each lies in a mouth of `nozzles`. (The same pictures are used for hangars and for a droid's eyes.)
const ENGINE_PICTURE = /engine|thrust|exhaust/i;
export function glowsIn(data, nozzles) {
  const W = boneMatrices(data),
    reach = (craftEngines(data)?.hull?.size || 1) * 0.06,
    found = [];
  for (const mesh of data.meshes) {
    if (mesh.hidden || unseen(data, mesh) || !mesh.subs.length || !mesh.subs.every(s => /additive/i.test(s.material?.shader || '') && ENGINE_PICTURE.test(s.material.params?.BaseTexture || ''))) continue;
    const verts = meshVerts(mesh, W),
      inMouth = verts.filter(p => nozzles.some(n => Math.abs(p.y - n.y) < n.wide * 0.65 && Math.abs(p.z - n.z) < n.tall * 0.65 && Math.abs(p.x - n.x) < reach));
    if (verts.length && inMouth.length > verts.length * 0.9) found.push(mesh.name);
  }
  return found;
}

// The nozzles of a ship's model, as nozzlesFor gives them.
export function shipNozzles(data, effectSize = null, model = '') {
  const e = craftEngines(data);
  if (!e?.hull) return [];
  if (e.ship) return e.ship;
  const listed = listedNozzles(data, model);
  if (listed) return (e.ship = listed);
  const size = e.hull.size,
    middle = (e.hull.min[0] + e.hull.max[0]) / 2,
    lit = e.lit.filter(g => g.x < middle),
    named = lit.filter(g => g.named && Math.min(g.wide, g.tall) > size * 0.004),
    effects = [...(e.sets.find(s => s.source === 'proxy')?.open || e.sets.find(s => s.source === 'card')?.open || [])].filter(p => p.x < middle);
  const view = (e.view ??= fromBehind(data));
  let glow = named;
  if (!named.length && !effects.length) {
    // (what the hull hides from behind is no engine, nor are rows of windows where there are round lights)
    const seen = lit.filter(g => g.back && Math.min(g.wide, g.tall) > size * SHIP_LIGHT.of && view && !(view.at(g.y, g.z) < g.x - size * 0.04)),
      round = seen.filter(g => Math.max(g.wide / g.tall, g.tall / g.wide) < 1.35),
      backs = round.length > 1 ? round : seen,
      most = Math.max(0, ...backs.map(g => g.wide * g.tall));
    glow = backs.filter(g => g.wide * g.tall > most * SHIP_LIGHT.ofMost ** 2);
  }
  // (of a ring of light and the disc in it, the ring)
  glow = glow.filter(g => !glow.some(q => q !== g && Math.hypot(q.y - g.y, q.z - g.z) < q.wide * 0.25 && q.wide * q.tall > g.wide * g.tall));
  const across = view ? Math.max(view.nx, view.ny) * view.cell : size,
    under = [];
  glow = glow.filter(g => {
    const halo = haloOver(view, g, size, across);
    if (halo) for (const h of halo) if (!under.some(q => Math.hypot(q.y - h.y, q.z - h.z) < (q.wide + h.wide) * 0.35)) under.push({ x: h.x, y: h.y, z: h.z, wide: h.wide, tall: h.tall, slot: false, from: h.from, points: [] });
    return !halo;
  });
  glow = glow.filter(g => !under.some(h => Math.hypot(g.y - h.y, g.z - h.z) < h.wide * 0.6));
  const out = glow.map(g => ({ x: g.x, y: g.y, z: g.z, wide: g.wide, tall: g.tall, slot: Math.max(g.wide / g.tall, g.tall / g.wide) > SLOT, from: 'glow', points: [] }));
  out.push(...under.filter(h => !out.some(n => Math.hypot(n.y - h.y, n.z - h.z) < (n.wide + h.wide) * 0.35)));
  const bare = effects.filter(p => !out.some(n => Math.abs(p.y - n.y) < n.wide * 0.6 && Math.abs(p.z - n.z) < n.tall * 0.6));
  out.push(...nozzlesFor(data, bare, effectSize, true));
  // (nothing of its engines but their shape)
  if (!out.length && view) out.push(...mouths(view, size));
  if (view) for (const n of out.filter(n => n.from === 'hull' && !n.slot)) out.push(...sameAgain(view, n, out, size));
  // (and one that has a like opening across from it has a match there)
  if (view)
    for (const n of [...out]) {
      if (Math.abs(n.y) < n.wide * 0.4 || out.some(q => q !== n && Math.hypot(q.y + n.y, q.z - n.z) < Math.max(q.wide, n.wide) * 0.6)) continue;
      if (Math.abs(view.at(-n.y, n.z) - view.at(n.y, n.z)) < size * 0.01) out.push({ ...n, y: -n.y });
    }
  // (a model that shows nothing at all: one at the back of its hull)
  if (!out.length) out.push({ x: rearOf(e.hull, 0, 0), y: 0, z: 0, wide: size * PLAIN_SIZE, tall: size * PLAIN_SIZE, slot: false, from: 'share', points: [] });
  // (twice, as one of three on a side can take another's size)
  return (e.ship = matched(matched(out, size), size));
}

// The engines of a ship that has no light or effect at any: the round mouths in its back that have another across from them, or
// lie on its middle, and are no further ahead than the rest. With `box` (a piece of glow), only those inside it.
function mouths(view, size, box = null, craft = false) {
  const across = Math.max(view.nx, view.ny) * view.cell,
    in_ = h => !box || (Math.abs(h.y - box.y) < box.wide / 2 && Math.abs(h.z - box.z) < box.tall / 2),
    y0 = Math.max(view.y0, box ? box.y - box.wide / 2 : -Infinity),
    z0 = Math.max(view.z0, box ? box.z - box.tall / 2 : -Infinity),
    y1 = Math.min(view.y0 + view.nx * view.cell, box ? box.y + box.wide / 2 : Infinity),
    z1 = Math.min(view.z0 + view.ny * view.cell, box ? box.z + box.tall / 2 : Infinity),
    step = across * 0.02,
    found = [];
  for (let z = z0; z < z1; z += step)
    for (let y = y0; y < y1; y += step) {
      const hole = openingAt(view, y, z, size, across * 0.24);
      if (!hole || !in_(hole) || hole.wide !== hole.tall || hole.wide < across * (box ? 0.025 : 0.04) || found.some(q => Math.hypot(q.y - hole.y, q.z - hole.z) < (q.wide + hole.wide) * 0.35)) continue;
      found.push(hole);
    }
  // (a card over one engine)
  const alone = box && found.filter(h => Math.hypot(h.y - box.y, h.z - box.z) < h.wide * 0.25);
  if (alone?.length === 1 && alone[0].wide > Math.max(box.wide, box.tall) * 0.33 && found.every(h => h === alone[0] || h.wide < alone[0].wide * 0.6)) return alone.map(mouth);
  // (and one over several: those that come in pairs)
  let twin = found.filter(h => Math.abs(h.y) < h.wide * 0.3 || found.some(q => q !== h && Math.abs(q.y + h.y) < h.wide * 0.3 && Math.abs(q.z - h.z) < h.wide * 0.3 && Math.abs(q.wide - h.wide) < h.wide * 0.2));
  if (box && !twin.length) twin = found;
  // (the end of a fighter's body between them is no engine)
  if (craft && twin.some(h => Math.abs(h.y) > h.wide * 0.3)) twin = twin.filter(h => Math.abs(h.y) > h.wide * 0.3);
  const most = Math.max(0, ...twin.map(h => h.wide)),
    pick = twin.filter(h => h.wide > most * 0.5),
    back = Math.min(...pick.map(h => h.floor));
  return pick.filter(h => h.floor < back + size * 0.2).map(mouth);
}
const mouth = h => ({ x: h.floor, y: h.y, z: h.z, wide: h.wide, tall: h.tall, slot: false, from: 'hull', points: [] });

// The mouths in the hull like that of nozzle `n`, as wide and as far back, that none of `known` is: a model's effects and
// cards often leave some of a row of engines out.
function sameAgain(view, n, known, size) {
  const out = [],
    r = n.wide / 2,
    y1 = view.y0 + view.nx * view.cell,
    z1 = view.z0 + view.ny * view.cell;
  if (r < view.cell * 3) return out;
  for (let z = view.z0; z < z1; z += r * 0.8)
    for (let y = view.y0; y < y1; y += r * 0.8) {
      if (!(Math.abs(view.at(y, z) - n.x) < size * 0.03)) continue;
      const hole = openingAt(view, y, z, size, n.wide * 1.5);
      if (!hole || Math.abs(hole.floor - n.x) > size * 0.015 || Math.abs(hole.wide - n.wide) > n.wide * 0.15 || Math.abs(hole.tall - n.tall) > n.tall * 0.15) continue;
      if ([...known, ...out].some(q => Math.hypot(q.y - hole.y, q.z - hole.z) < (Math.max(q.wide, q.tall) + n.wide) * 0.35)) continue;
      out.push({ x: hole.floor, y: hole.y, z: hole.z, wide: n.wide, tall: n.tall, slot: false, from: 'hull', points: [] });
    }
  return out;
}

// The bar of light at the back of a hull that has it painted on (no glow of its own that could be dimmed): the large faces
// there that look back, where all of nozzles `N` lie. { mesh, pos, index } in the frame of the mesh named, or null.
export function paintedBar(data, N) {
  const W = boneMatrices(data),
    size = craftEngines(data)?.hull?.size || 1,
    y0 = Math.min(...N.map(n => n.y - n.wide / 2)) - size * 0.03,
    y1 = Math.max(...N.map(n => n.y + n.wide / 2)) + size * 0.03,
    tall = Math.max(...N.map(n => n.tall)) / 2 + size * 0.015,
    high = N.reduce((t, n) => t + n.z, 0) / N.length;
  let best = null;
  for (const mesh of data.meshes) {
    if (mesh.hidden || unseen(data, mesh) || additive(mesh)) continue;
    const pos = [];
    let wide = 0;
    for (const { geometry: g } of mesh.subs) {
      if (!g?.indices || !g.nVerts || g.vertices.skinIndex) continue;
      const P = g.vertices.pos;
      for (let t = 0; t + 2 < g.indices.length; t += 3) {
        const at = [0, 1, 2].map(i => g.indices[t + i] * 3),
          c = at.map(i => toCraft(W[mesh.bone] || IDENTITY, P[i], P[i + 1], P[i + 2]));
        if (!c.every(p => p.y > y0 && p.y < y1 && Math.abs(p.z - high) < tall && p.x < 0)) continue;
        const [a, b, d] = c,
          nx = (b.y - a.y) * (d.z - a.z) - (b.z - a.z) * (d.y - a.y),
          ny = (b.z - a.z) * (d.x - a.x) - (b.x - a.x) * (d.z - a.z),
          nz = (b.x - a.x) * (d.y - a.y) - (b.y - a.y) * (d.x - a.x),
          area = Math.hypot(nx, ny, nz) / 2;
        // (at the very back, and none of the small parts round it)
        if (area < (size * 0.025) ** 2 || Math.abs(nx) < area || !N.some(n => Math.abs(n.y - (a.y + b.y + d.y) / 3) < n.wide / 2 + size * 0.03 && Math.abs(n.x - (a.x + b.x + d.x) / 3) < size * 0.08)) continue;
        for (const i of at) pos.push(P[i], P[i + 1], P[i + 2]);
        wide += area;
      }
    }
    if (pos.length && (!best || wide > best.wide)) best = { mesh: mesh.name.toUpperCase(), pos, wide };
  }
  return best;
}
