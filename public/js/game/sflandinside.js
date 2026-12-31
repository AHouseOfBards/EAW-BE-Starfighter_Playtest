// The tunnels of a map of our own have walls, a floor and a ceiling of their own (citysurface.js: cityInside), and no sun:
// it cannot get in there, whatever the shadow map has room for. Nothing of that is in the map's files. The corners of what
// lies within one of its tunnels (`ways` of the map, sflandmade.js) are told so once, when the piece is loaded: how far along
// it a corner is, how far to the side (-1 to 1) and how high (0 the floor, 1 the ceiling) take the place of its tone, and
// -1 that of its fourth number.
import * as THREE from 'three';
import { waysOf } from './sflandways.js';

const SLACK = 7, // so far outside its measures a wall may stand
  ENDS = 4; // (the wall round a mouth is the street's)

const inside = new WeakMap();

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
      return { line: W.line, w: W.w, h: W.h, x0: Math.min(...xs) - r, x1: Math.max(...xs) + r, y0: Math.min(...ys) - r, y1: Math.max(...ys) + r, along };
    });
  inside.set(land, list);
  return list;
}

// Where [x, y, z] is in the tunnel W: [along, aside, up], or null outside.
function placeIn(W, x, y, z) {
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
  return near <= W.w / 2 + SLACK && at[2] > -slack && at[2] < 1 + slack && at[0] > ENDS && at[0] < W.along.at(-1) - ENDS ? at : null;
}

// Tells the corners of model `inst`, which stands once, by the matrix `m`, which of them lie in a tunnel of `land`.
export function markInside(land, inst, m) {
  const ways = tunnelsOf(land);
  if (!ways.length) return 0;
  const p = new THREE.Vector3(),
    M = new THREE.Matrix4(),
    to = new THREE.Matrix4().fromArray(m);
  let marked = 0;
  inst.root.updateMatrixWorld(true);
  inst.root.traverse(o => {
    const g = o.geometry,
      mat = [].concat(o.material || [])[0],
      color = g?.attributes.color;
    if (!o.isMesh || !color || !mat?.defines?.CITY || g.userData.inside) return;
    g.userData.inside = true;
    M.multiplyMatrices(to, o.matrixWorld);
    if (!g.boundingBox) g.computeBoundingBox();
    const box = g.boundingBox.clone().applyMatrix4(M),
      here = ways.filter(W => box.max.x > W.x0 && box.min.x < W.x1 && box.max.y > W.y0 && box.min.y < W.y1);
    if (!here.length) return;
    const pos = g.attributes.position,
      n = pos.count,
      at = new Array(n).fill(null);
    let any = false;
    for (let i = 0; i < n; i++) {
      // (a lamp stays one)
      if (color.getW(i) > 1.5) continue;
      p.fromBufferAttribute(pos, i).applyMatrix4(M);
      for (const W of here) if ((at[i] = placeIn(W, p.x, p.y, p.z))) break;
      any ||= !!at[i];
    }
    if (!any) return;
    // a face lies in it whole or not at all
    const t = g.index?.array,
      count = t ? t.length : n,
      v = i => (t ? t[i] : i);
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
      if (at[i]) to4.set([...at[i], -1], i * 4), marked++;
      else to4.set([color.getX(i), color.getY(i), color.getZ(i), color.getW(i)], i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(to4, 4));
  });
  return marked;
}
