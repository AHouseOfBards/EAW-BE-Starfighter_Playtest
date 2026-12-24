// The light that glowing plants throw on the ground about them, for the land maps that have such plants (`glow` in
// sfland.js AIR): a soft patch laid over the ground under each clump, in the colour of its lights, added to what is there.
import * as THREE from 'three';
import { footOf } from './sflandseat.js';

const CLUMP = 110, // plants within this square share one patch
  SIZE = 150, // how far a patch reaches from its middle
  TILE = 1600,
  SHADE = 0.75, // how dark the ground is among the stems of a tall plant
  FAR = [1500, 3200]; // it fades between these, as the haze takes it

// The colour of a model's own lights (its additive parts), or null.
export function lightOf(model) {
  const parts = (model?.meshes || []).flatMap(m => m.subs || []).filter(s => /additive/i.test(s.material?.shader || '') && Math.max(...(s.material.params?.Color || [0]).slice(0, 3)) > 0.2);
  if (!parts.length) return null;
  const c = [0, 1, 2].map(i => parts.reduce((n, s) => n + s.material.params.Color[i], 0) / parts.length),
    most = Math.max(...c);
  // (its picture is deeper in colour than the number says)
  return c.map(v => (v / most) ** 1.6);
}

// A round spot, bright in its middle; `dark`: a shade instead.
function spot(dark = 0) {
  const S = 64,
    px = new Uint8Array(S * S * 4);
  for (let j = 0, o = 0; j < S; j++)
    for (let i = 0; i < S; i++, o += 4) {
      const r = Math.min(1, Math.hypot(i + 0.5 - S / 2, j + 0.5 - S / 2) / (S / 2 - 1)),
        v = 255 * (1 - r) ** 2 * (1 + 2 * r);
      px.set(dark ? [0, 0, 0, v * dark] : [v, v, v, 255], o);
    }
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// `list`, [{ x, y, r, color }], as pieces of the ground itself: laid over it, they would cut a line across every stem.
function onGround(land, list) {
  const { axisX, axisY, nx, h } = land.grid,
    // the first of an axis's lines past `v`
    past = (A, v) => {
      let lo = 0,
        hi = A.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (A[mid] > v) hi = mid;
        else lo = mid + 1;
      }
      return lo;
    },
    pos = [],
    col = [],
    uv = [],
    idx = [];
  for (const { x, y, r, color } of list) {
    const i0 = Math.max(0, past(axisX, x - r) - 1),
      i1 = past(axisX, x + r),
      j0 = Math.max(0, past(axisY, y - r) - 1),
      j1 = past(axisY, y + r),
      wide = i1 - i0 + 1;
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const o = pos.length / 3;
        pos.push(axisX[i], axisY[j], Math.max(h[j * nx + i], land.water ?? -Infinity));
        col.push(...color);
        uv.push(((axisX[i] - x) / r + 1) / 2, ((axisY[j] - y) / r + 1) / 2);
        if (i < i1 && j < j1) idx.push(o, o + 1, o + wide + 1, o, o + wide + 1, o + wide);
      }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

// `lights`: [{ x, y, color, strength }]; `power`: how bright a patch is in its middle.
export function landGlow(land, lights, power = 0.3) {
  const clumps = new Map();
  for (const l of lights) {
    const key = `${Math.floor(l.x / CLUMP)}|${Math.floor(l.y / CLUMP)}`,
      c = clumps.get(key) || clumps.set(key, { x: 0, y: 0, n: 0, color: [0, 0, 0] }).get(key);
    c.x += l.x * l.strength;
    c.y += l.y * l.strength;
    c.n += l.strength;
    for (let i = 0; i < 3; i++) c.color[i] += l.color[i] * l.strength;
  }
  const root = new THREE.Group(),
    map = spot(),
    all = [];
  root.name = 'SfLandGlow';
  for (const c of clumps.values()) {
    c.x /= c.n;
    c.y /= c.n;
    // (a thicker clump is brighter, but never twice)
    const k = power * Math.min(1.6, 0.45 + 0.3 * Math.sqrt(c.n));
    c.r = SIZE * Math.min(1.35, 0.8 + 0.1 * c.n);
    c.color = c.color.map(v => (v / c.n) * k);
  }
  const lay = (list, material, order) => {
    const tiles = new Map();
    for (const c of list) {
      const key = `${Math.floor(c.x / TILE)}|${Math.floor(c.y / TILE)}`;
      if (!tiles.has(key)) tiles.set(key, []);
      tiles.get(key).push(c);
    }
    for (const [key, group] of tiles) {
      const m = new THREE.Mesh(onGround(land, group), material());
      m.matrixAutoUpdate = false;
      m.renderOrder = order;
      root.add(m);
      const [i, j] = key.split('|').map(Number);
      all.push({ m, x: (i + 0.5) * TILE, y: (j + 0.5) * TILE });
    }
  };
  const look = { map, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 };
  lay([...clumps.values()], () => new THREE.MeshBasicMaterial({ ...look, vertexColors: true, blending: THREE.AdditiveBlending }), 1);
  // (and the shade between the stems of the tall ones, or they would seem to stand over the light)
  const shade = spot(SHADE);
  lay(
    land.things.list.filter(t => land.opts.sunk?.test(t.type.name + t.file) && t.shape && footOf(t.shape).box).map(({ m, shape, scale }) => {
      const { box: [[x0, x1], [y0, y1]] } = footOf(shape),
        x = (x0 + x1) / 2,
        y = (y0 + y1) / 2;
      return { x: m[0] * x + m[4] * y + m[12], y: m[1] * x + m[5] * y + m[13], r: Math.hypot(x1 - x0, y1 - y0) * scale * 0.62, color: [1, 1, 1] };
    }),
    () => new THREE.MeshBasicMaterial({ ...look, map: shade }),
    2
  );
  root.userData.frame = eye => {
    for (const { m, x, y } of all) {
      const k = (Math.max(0, Math.hypot(x - eye.x, y - eye.y) - TILE * 0.35) - FAR[0]) / (FAR[1] - FAR[0]);
      m.visible = k < 1;
      if (!m.visible) continue;
      if (m.material.map === shade) m.material.opacity = 1 - Math.max(0, k);
      else m.material.color.setScalar(1 - Math.max(0, k));
    }
  };
  root.userData.dispose = () => {
    map.dispose();
    shade.dispose();
    for (const { m } of all) {
      m.geometry.dispose();
      m.material.dispose();
    }
  };
  return root;
}
