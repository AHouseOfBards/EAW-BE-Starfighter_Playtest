// Where a starfighter's engines are, read from its model: the points the Starfighter modes draw a craft's engine
// plumes and afterburner flares at (render.js, through engineNozzlesForUnit in starfighterdefs.js). Points are in the
// craft's own frame before its scale: x forward, y to its left, z up (as Unit.localOf).
//
// A model's engines are the first of these it has:
// 1. Engine particle proxies (named for an engine, or "pe_"), placed as the original game places their particles.
//    An effect hung on a bone whose parent carries a small mesh (the base game's hidden "engines" card) is emitted
//    from that mesh's corners, so each corner is an engine. Any other is one engine at its bone. A proxy on a bone
//    hidden at rest belongs to the S-foils-closed pose (the X-wing's second engine card).
// 2. A hidden mesh named for the engines: its corners.
// 3. Glow meshes (additive, shown). Both mods light their engines this way and have no engine proxies. Each
//    separate piece of glow is an engine, and pieces that overlap are one. In a mesh not named for the engines
//    ("Lights", "LM", "hull"), a piece facing forward or to the side is a running light, and one larger than a third
//    of the craft is a lit panel or sail, so neither counts.
// A model with none of these gives no points; the caller then uses its craft class's pattern, set on the back of the
// hull (rearOf).

const MAX_EMITTER_VERTS = 64;
const ENGINE_NAME = /engine|thrust|exhaust/i;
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

// Every vertex of `mesh` in the craft's frame, with its normal, and its triangles. A skinned vertex follows its bone.
function meshVerts(mesh, W) {
  const out = [];
  for (const sub of mesh.subs) {
    const g = sub.geometry;
    if (!g?.vertices?.pos || !g.nVerts) continue;
    const P = g.vertices.pos,
      N = g.vertices.nrm,
      S = g.vertices.skinIndex && g.boneMap ? g.vertices.skinIndex : null,
      base = out.length;
    for (let i = 0; i < g.nVerts; i++) {
      const m = (S ? W[g.boneMap[S[i * 4]]] : W[mesh.bone]) || IDENTITY;
      const p = toCraft(m, P[i * 3], P[i * 3 + 1], P[i * 3 + 2]);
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
    if (!p) by.set(k, (p = { n: 0, x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0, min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] }));
    p.n++;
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

// Pieces that overlap (centres within half the larger one's size) are one engine. Its point is the middle of its
// pieces across the craft, at their back face.
function mergePieces(list) {
  const parent = list.map((_, i) => i);
  const find = i => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i],
        b = list[j];
      if (Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) <= 0.5 * Math.max(a.size, b.size, 1e-6)) parent[find(j)] = find(i);
    }
  const groups = new Map();
  list.forEach((p, i) => {
    const k = find(i),
      g = groups.get(k) || { n: 0, y: 0, z: 0, back: Infinity, min: [Infinity, Infinity], max: [-Infinity, -Infinity] };
    g.n += p.n;
    g.y += p.y * p.n;
    g.z += p.z * p.n;
    g.back = Math.min(g.back, p.min[0]);
    for (const j of [0, 1]) {
      g.min[j] = Math.min(g.min[j], p.min[j + 1]);
      g.max[j] = Math.max(g.max[j], p.max[j + 1]);
    }
    groups.set(k, g);
  });
  const out = [];
  for (const g of groups.values()) {
    const y = g.y / g.n,
      z = g.z / g.n,
      wide = g.max[0] - g.min[0],
      tall = g.max[1] - g.min[1],
      long = Math.max(wide, tall),
      ratio = long / Math.max(Math.min(wide, tall), long * 0.02),
      n = ratio >= 6 ? Math.min(5, Math.round(ratio / 2)) : 1;
    if (n < 2) out.push({ x: g.back, y, z });
    // a bar of glow six or more times longer than it is deep (the Millennium Falcon's) is a row of engines along it
    else
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5;
        out.push({ x: g.back, y: wide >= tall ? y + t * wide : y, z: wide >= tall ? z : z + t * tall });
      }
  }
  return out;
}

const additive = mesh => mesh.subs.some(s => /additive/i.test(s.material?.shader || ''));

// The craft's extent and the points of its hull (its shown, solid meshes; at most a few thousand of them), for
// finding the back of the hull (rearOf).
const HULL_POINTS = 4000;
function hullOf(data, W) {
  let pts = [];
  for (const mesh of data.meshes) {
    if (mesh.hidden || mesh.collision || additive(mesh) || NOT_GLOW.test(mesh.name)) continue;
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

function enginesOf(data) {
  const W = boneMatrices(data),
    hull = hullOf(data, W),
    size = hull ? hull.size : 1,
    tol = size * 0.01;
  const shownBone = i => {
    for (let b = i; b >= 0; b = data.bones[b].parent === b ? -1 : data.bones[b].parent) if (data.bones[b].visible === false) return false;
    return true;
  };
  // 1. Engine particle proxies.
  const open = [],
    closed = [];
  for (const px of data.proxies) {
    if (px.hidden || !(ENGINE_NAME.test(px.name) || /^pe_/i.test(px.name)) || !data.bones[px.bone]) continue;
    const bone = data.bones[px.bone],
      emitter = data.meshes.find(
        m =>
          (m.bone === px.bone || (m.bone === bone.parent && data.bones[bone.parent]?.parent >= 0)) &&
          !m.collision &&
          !NOT_GLOW.test(m.name) &&
          (m.hidden || ENGINE_NAME.test(m.name)) &&
          m.subs.reduce((n, s) => n + (s.geometry?.nVerts || 0), 0) <= MAX_EMITTER_VERTS
      );
    const pts = emitter ? distinct(meshVerts(emitter, W), tol) : [toCraft(W[px.bone], 0, 0, 0)];
    for (const p of pts) p.effect = px.name;
    (shownBone(px.bone) ? open : closed).push(...pts);
  }
  if (open.length) return { open: distinct(open, tol), closed: closed.length ? distinct(closed, tol) : null, source: 'proxy', hull };
  // 2. A hidden engine mesh.
  const card = data.meshes.find(m => m.hidden && ENGINE_NAME.test(m.name) && !/01$/.test(m.name));
  if (card) {
    const pts = distinct(meshVerts(card, W), tol),
      shut = data.meshes.find(m => m.hidden && m !== card && ENGINE_NAME.test(m.name) && /01$/.test(m.name));
    if (pts.length) return { open: pts, closed: shut ? distinct(meshVerts(shut, W), tol) : null, source: 'card', hull };
  }
  // 3. Glow meshes.
  const glow = [];
  for (const mesh of data.meshes) {
    if (mesh.hidden || !additive(mesh) || NOT_GLOW.test(mesh.name)) continue;
    const named = ENGINE_NAME.test(mesh.name);
    for (const p of pieces(meshVerts(mesh, W))) {
      if (!named) {
        const sideways = Math.hypot(p.ny, p.nz),
          blob = Math.hypot(p.nx, sideways) < 0.3;
        if (p.size > size / 3 || !(blob || (p.nx <= -0.3 && -p.nx >= sideways))) continue;
      }
      glow.push(p);
    }
  }
  if (glow.length) return { open: mergePieces(glow), closed: null, source: 'glow', hull };
  return { open: [], closed: null, source: '', hull };
}

const cache = new WeakMap();

// The engines of ALO model `data` (cached): { open, closed, source, hull }. `open` are the engine points with the
// S-foils open (or the only set), `closed` the same engines with them closed, in the same order, or null. A point
// from a particle proxy names its effect (`effect`), so a caller can leave out one the game's files do not have (the
// base game's B-wing names a "pe_bwing_yellow" that does not exist, so the original draws nothing there).
export function craftEngines(data) {
  if (!data?.meshes) return null;
  let e = cache.get(data);
  if (!e) {
    e = enginesOf(data);
    if (e.closed) e.closed = pairUp(e.open, e.closed);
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
