// The light that glowing plants throw on the ground about them, for the land maps that have such plants (`glow` in
// sfland.js AIR): a soft patch laid over the ground under each clump, in the colour of its lights, added to what is there.
import * as THREE from 'three';

const CLUMP = 110, // plants within this square share one patch
  SIZE = 150, // how far a patch reaches from its middle
  CUT = 10, // each lies over the ground in CUT by CUT pieces
  TILE = 1600,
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

function spot() {
  const S = 64,
    px = new Uint8Array(S * S * 4);
  for (let j = 0, o = 0; j < S; j++)
    for (let i = 0; i < S; i++, o += 4) {
      const r = Math.min(1, Math.hypot(i + 0.5 - S / 2, j + 0.5 - S / 2) / (S / 2 - 1)),
        v = 255 * (1 - r) ** 2 * (1 + 2 * r);
      px.set([v, v, v, 255], o);
    }
  const t = new THREE.DataTexture(px, S, S, THREE.RGBAFormat);
  t.minFilter = t.magFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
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
  const tiles = new Map();
  for (const c of clumps.values()) {
    c.x /= c.n;
    c.y /= c.n;
    const key = `${Math.floor(c.x / TILE)}|${Math.floor(c.y / TILE)}`;
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(c);
  }
  const root = new THREE.Group(),
    map = spot(),
    per = (CUT + 1) ** 2,
    all = [];
  root.name = 'SfLandGlow';
  for (const [key, list] of tiles) {
    const pos = new Float32Array(list.length * per * 3),
      col = new Float32Array(list.length * per * 3),
      uv = new Float32Array(list.length * per * 2),
      idx = [];
    list.forEach((c, s) => {
      // (a thicker clump is brighter, but never twice)
      const k = power * Math.min(1.6, 0.45 + 0.3 * Math.sqrt(c.n)),
        r = SIZE * Math.min(1.35, 0.8 + 0.1 * c.n);
      for (let j = 0, o = s * per; j <= CUT; j++)
        for (let i = 0; i <= CUT; i++, o++) {
          const x = c.x + (i / CUT - 0.5) * 2 * r,
            y = c.y + (j / CUT - 0.5) * 2 * r;
          pos.set([x, y, Math.max(land.heightAt(x, y), land.water ?? -Infinity) + 0.7], o * 3);
          col.set(c.color.map(v => (v / c.n) * k), o * 3);
          uv.set([i / CUT, j / CUT], o * 2);
          if (i < CUT && j < CUT) idx.push(o, o + 1, o + CUT + 2, o, o + CUT + 2, o + CUT + 1);
        }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const m = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
    );
    m.matrixAutoUpdate = false;
    m.renderOrder = 1;
    root.add(m);
    const [i, j] = key.split('|').map(Number);
    all.push({ m, x: (i + 0.5) * TILE, y: (j + 0.5) * TILE });
  }
  root.userData.frame = eye => {
    for (const { m, x, y } of all) {
      const k = (Math.max(0, Math.hypot(x - eye.x, y - eye.y) - TILE * 0.35) - FAR[0]) / (FAR[1] - FAR[0]);
      m.visible = k < 1;
      if (m.visible) m.material.color.setScalar(1 - Math.max(0, k));
    }
  };
  root.userData.dispose = () => {
    map.dispose();
    for (const { m } of all) {
      m.geometry.dispose();
      m.material.dispose();
    }
  };
  return root;
}
