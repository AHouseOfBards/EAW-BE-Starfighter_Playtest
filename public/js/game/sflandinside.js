// The tunnels of a map of our own have walls, a floor and a ceiling of their own (citysurface.js: cityInside), and no sun:
// it cannot get in there, whatever the shadow map has room for. Nothing of that is in the map's files. The corners of what
// lies within one of its tunnels (`ways` of the map, sflandmade.js) are told so once, when the piece is loaded: how far along
// it a corner is, how far to the side (-1 to 1) and how high (0 the floor, 1 the ceiling) take the place of its tone, and
// less than nothing that of its fourth number: the tunnel's height and, behind the point, how far apart its lamps are / 128
// (and RIB more: a rib).
// (Its lamps are found in the pieces themselves, and `along` counts from one of them: lampsInside.)
import * as THREE from 'three';
import { waysOf } from './sflandways.js';

const SLACK = 7, // so far outside its measures a wall may stand
  ENDS = 4; // (the wall round a mouth is the street's)

// (the sheets that light a wall or the air by a lamp: a tunnel's own light has no need of them, and they ended in a hard edge
// right across it, which looked like sun through its roof)
const SHEET = 1000; // (square units: the glow of a single lamp is smaller)

const inside = new WeakMap();

const RIB = 512; // (so much more in the fourth number of a rib's corners)

const GAPS = [64, 40], // how far apart its lamps are: on every other rib, or in a row along the wall
  LAMP_UP = 0.8; // (a lamp lower down is some door's)

// The tunnels of `land`: { line, w, h, x0, y0, x1, y1, along: how far along each point of the line is }.
function tunnelsOf(land) {
  let list = inside.get(land);
  if (list) return list;
  list = (land.opts?.ways?.length ? waysOf(land) : [])
    .filter(W => !W.wide)
    .map(W => {
      const xs = W.line.map(q => q[0]),
        ys = W.line.map(q => q[1]),
        r = W.w / 2 + SLACK,
        along = [0];
      for (let i = 1; i < W.line.length; i++) along.push(along[i - 1] + Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]));
      return { line: W.line, w: W.w, h: W.h, lamps: [], parts: [], x0: Math.min(...xs) - r, x1: Math.max(...xs) + r, y0: Math.min(...ys) - r, y1: Math.max(...ys) + r, along };
    });
  inside.set(land, list);
  return list;
}

// Where [x, y, z] is in the tunnel W: [along, aside, up], or null outside.
function placeIn(W, x, y, z, ends = ENDS) {
  if (x < W.x0 || x > W.x1 || y < W.y0 || y > W.y1) return null;
  let near = Infinity,
    at = null;
  for (let i = 1; i < W.line.length; i++) {
    const a = W.line[i - 1],
      b = W.line[i],
      dx = b[0] - a[0],
      dy = b[1] - a[1],
      l = Math.hypot(dx, dy) || 1,
      k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (l * l))),
      d = Math.hypot(a[0] + dx * k - x, a[1] + dy * k - y);
    if (d >= near) continue;
    near = d;
    at = [W.along[i - 1] + l * k, (((x - a[0]) * dy - (y - a[1]) * dx) / l / W.w) * 2, (z - (a[2] + (b[2] - a[2]) * k)) / W.h + 0.5];
  }
  const slack = SLACK / W.h;
  return near <= W.w / 2 + SLACK && at[2] > -slack && at[2] < 1 + slack && at[0] >= ends && at[0] <= W.along.at(-1) - ends ? at : null;
}

// Tells the corners of model `inst`, which stands once, by the matrix `m`, which of them lie in a tunnel of `land`.
// `rib`: whether it is one of its ribs, which have a look of their own (RIB).
export function markInside(land, inst, m, rib = false) {
  const ways = tunnelsOf(land);
  if (!ways.length) return 0;
  const p = new THREE.Vector3(),
    M = new THREE.Matrix4(),
    to = new THREE.Matrix4().fromArray(m);
  let marked = 0;
  inst.root.updateMatrixWorld(true);
  inst.root.traverse(o => {
    const mat = [].concat(o.material || [])[0];
    // (a rib's foot is of a kind that has no tone, and two kinds of rib may share it)
    if (rib && o.isMesh && mat?.defines?.CITY && !mat.defines.USE_VCOLOR && !Array.isArray(o.material)) {
      o.material = mat.clone();
      o.material.uniforms = { ...mat.uniforms };
      o.material.defines = { ...mat.defines, USE_VCOLOR: 1 };
      const g = (o.geometry = o.geometry.clone());
      g.userData = {};
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 4).fill(1), 4));
    }
    const g = o.geometry,
      color = g?.attributes.color,
      sheet = !!mat?.defines?.ADDITIVE;
    if (!o.isMesh || g.userData.inside || !(sheet ? g.index : color && mat?.defines?.CITY)) return;
    g.userData.inside = true;
    M.multiplyMatrices(to, o.matrixWorld);
    if (!g.boundingBox) g.computeBoundingBox();
    const box = g.boundingBox.clone().applyMatrix4(M),
      here = ways.filter(W => box.max.x > W.x0 && box.min.x < W.x1 && box.max.y > W.y0 && box.min.y < W.y1);
    if (!here.length) return;
    const pos = g.attributes.position,
      n = pos.count,
      at = new Array(n).fill(null);
    if (sheet) {
      const t = g.index.array,
        keep = [],
        q = new THREE.Vector3();
      for (let i = 0; i + 2 < t.length; i += 3) {
        q.set(0, 0, 0);
        const at = [0, 1, 2].map(k => new THREE.Vector3().fromBufferAttribute(pos, t[i + k]).applyMatrix4(M));
        for (const a of at) q.addScaledVector(a, 1 / 3);
        const wide = at[1].sub(at[0]).cross(at[2].sub(at[0])).length() / 2 > SHEET;
        if (!wide || !here.some(W => placeIn(W, q.x, q.y, q.z, 0))) keep.push(t[i], t[i + 1], t[i + 2]);
      }
      g.setIndex(keep);
      return;
    }
    let any = false;
    const whose = new Array(n).fill(null),
      burns = new Array(n).fill(null);
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(M);
      for (const W of here)
        if ((at[i] = placeIn(W, p.x, p.y, p.z))) {
          whose[i] = W;
          break;
        }
      // (a lamp stays one)
      if (color.getW(i) > 1.5) burns[i] = at[i];
      any ||= !!at[i];
      if (burns[i]) at[i] = null;
    }
    const t = g.index?.array,
      count = t ? t.length : n,
      v = i => (t ? t[i] : i);
    for (let i = 0; i + 2 < count; i += 3) {
      const [a, b, c] = [v(i), v(i + 1), v(i + 2)].map(k => burns[k]);
      if (!a || !b || !c || a[2] < LAMP_UP) continue;
      if (rib) ways.ribs = true;
      else whose[v(i)].lamps.push((a[0] + b[0] + c[0]) / 3);
    }
    if (!any) return;
    // a face lies in it whole or not at all
    for (let again = true; again; ) {
      again = false;
      for (let i = 0; i + 2 < count; i += 3) {
        const [a, b, c] = [v(i), v(i + 1), v(i + 2)],
          k = !!at[a] + !!at[b] + !!at[c];
        if (k && k < 3) (at[a] = at[b] = at[c] = null), (again = true);
      }
    }
    const to4 = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      if (at[i]) to4.set([at[i][0], at[i][1], at[i][2], -Math.round(whose[i].h) - (rib ? RIB : 0)], i * 4), marked++;
      // (its lamps burn by day too: 3)
      else to4.set([color.getX(i), color.getY(i), color.getZ(i), burns[i]?.[2] > LAMP_UP ? 3 : color.getW(i)], i * 4);
    }
    const tone = new THREE.BufferAttribute(to4, 4);
    g.setAttribute('color', tone);
    for (const W of here) W.parts.push([tone, Uint32Array.from(at.keys()).filter(i => at[i] && whose[i] === W)]);
  });
  return marked;
}

// Once all pieces are loaded: how far apart the lamps of each tunnel of `land` are, and its corners counted from one of them.
export function lampsInside(land) {
  for (const W of tunnelsOf(land)) {
    // (ribs stand every 32 from its very end on, and every other one has lamps)
    let best = [0, GAPS[0], 0];
    for (const gap of tunnelsOf(land).ribs ? [] : GAPS) {
      let x = 0,
        y = 0;
      for (const a of W.lamps) (x += Math.cos((a / gap) * 2 * Math.PI)), (y += Math.sin((a / gap) * 2 * Math.PI));
      const sure = Math.hypot(x, y) / (W.lamps.length || 1);
      if (sure > best[0] + 0.05) best = [sure, gap, (Math.atan2(y, x) / 2 / Math.PI) * gap];
    }
    const [, gap, from] = best;
    for (const [tone, list] of W.parts) {
      for (const i of list) {
        tone.setX(i, tone.getX(i) - from);
        tone.setW(i, tone.getW(i) - gap / 128);
      }
      tone.needsUpdate = true;
    }
    W.parts = [];
  }
}

// The files of `things` that stand in the tunnels of `land` and nowhere else (their ribs): file -> where the first one stands.
export function onlyInside(land, things) {
  const ways = tunnelsOf(land),
    out = new Map();
  if (!ways.length) return out;
  for (const o of things) {
    if (out.get(o.file) === null || !/^SF_CO_KIT/i.test(o.file)) continue;
    const z = o.m[14];
    if (!ways.some(W => placeIn(W, o.m[12], o.m[13], z) || placeIn(W, o.m[12], o.m[13], z + W.h / 2))) out.set(o.file, null);
    else if (!out.has(o.file)) out.set(o.file, o.m);
  }
  for (const [k, m] of out) if (!m) out.delete(k);
  return out;
}
