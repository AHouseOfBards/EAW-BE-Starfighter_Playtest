// The light that glowing plants throw on the ground about them, for the land maps that have such plants (`glow` in
// sfland.js AIR): a soft patch laid over the ground under each clump, in the colour of its lights, added to what is there; a
// glow in the air about its lights; and mist in the hollows of such a land (`mist`), which stands lit before what is behind.
import * as THREE from 'three';
import { lighting } from '../model.js';
import { layGlow } from './sflandroof.js';

const CLUMP = 110, // plants within this square share one patch
  SIZE = 215, // how far a patch reaches from its middle
  TILE = 1600,
  AIR = 0.5, // the share of a patch's light that is seen in the air
  FAR = [1500, 3200]; // it fades between these, as the haze takes it

// The colour of a model's own lights (its additive parts), or null.
export function lightOf(model) {
  const parts = (model?.meshes || []).flatMap(m => m.subs || []).filter(s => /additive/i.test(s.material?.shader || '') && Math.max(...(s.material.params?.Color || [0]).slice(0, 3)) > 0.2);
  if (!parts.length) return null;
  const c = [0, 1, 2].map(i => parts.reduce((n, s) => n + s.material.params.Color[i], 0) / parts.length),
    most = Math.max(...c);
  // (its picture is deeper in colour than the number says)
  return c.map(v => (v / most) ** 1.15);
}

// How high over its foot a model's own lights are, in its own size.
export function lightTop(model) {
  let sum = 0,
    n = 0;
  for (const s of (model?.meshes || []).flatMap(m => m.subs || []).filter(s => /additive/i.test(s.material?.shader || ''))) {
    const p = s.geometry?.vertices?.pos || [];
    for (let i = 2; i < p.length; i += 3, n++) sum += p[i];
  }
  return n ? sum / n : 0;
}

// (gpu/programs-sf.js has its twin: change both together)
const VERT = `
  attribute vec4 haloAt, haloTint; uniform float time, mist; uniform vec2 fogRange; varying vec2 vP, vQ; varying vec4 vTint;
  void main() {
    vec3 to = cameraPosition - haloAt.xyz; float far = length(to), r = haloAt.w;
    vec3 side = normalize(vec3(-to.y, to.x, 0.0001)), up = mix(normalize(cross(to, side)), vec3(0.0, 0.0, 1.0), mist);
    float clear = fogRange.y > 0.0 ? clamp((fogRange.y - far) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
    float show = clear * smoothstep(r * mix(0.5, 0.7, mist), r * mix(1.5, 2.4, mist), far);
    vec3 p = haloAt.xyz + (side * position.x + up * position.y * mix(1.0, 0.26, mist)) * r;
    vP = position.xy; vTint = vec4(haloTint.rgb * show, haloTint.a); vQ = vec2(dot(p, side) / 130.0 + time * 0.05, p.z / 34.0 + haloTint.a * 40.0);
    gl_Position = show > 0.004 ? projectionMatrix * viewMatrix * vec4(p, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  }`,
  FRAG = `
  uniform float time, mist; varying vec2 vP, vQ; varying vec4 vTint;
  float dot4(vec2 c) { vec3 q = fract(vec3(c.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float rise(vec2 p) { vec2 i = floor(p), f = p - i, u = f * f * (3.0 - 2.0 * f); return mix(mix(dot4(i), dot4(i + vec2(1.0, 0.0)), u.x), mix(dot4(i + vec2(0.0, 1.0)), dot4(i + vec2(1.0, 1.0)), u.x), u.y); }
  void main() {
    float k = max(0.0, 1.0 - dot(vP, vP)), a = mix(k * k * k, k * k, mist), wisp = 0.6 * rise(vQ) + 0.4 * rise(vQ * 2.7 + time * 0.09);
    a *= mix(1.0, smoothstep(0.2, 0.8, wisp), mist);
    gl_FragColor = vec4(vTint.rgb * a, 1.0);
  }`;
// `list`: [{ x, y, z, r, color }], each a soft light that faces the view; `mist`: long flat wisps.
function halos(list, mist, time) {
  const g = new THREE.InstancedBufferGeometry(),
    at = new Float32Array(list.length * 4),
    tint = new Float32Array(list.length * 4);
  list.forEach((c, i) => {
    at.set([c.x, c.y, c.z, c.r], i * 4);
    tint.set([...c.color, (i * 0.618) % 1], i * 4);
  });
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('haloAt', new THREE.InstancedBufferAttribute(at, 4));
  g.setAttribute('haloTint', new THREE.InstancedBufferAttribute(tint, 4));
  g.instanceCount = list.length;
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({ name: 'sfHalo', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { time, mist: { value: mist ? 1 : 0 }, fogRange: lighting.fogRange } })
  );
  m.frustumCulled = false;
  m.matrixAutoUpdate = false;
  m.renderOrder = 2;
  return m;
}
// Where mist lies: in what is lower than the land about it.
function hollows(land, color) {
  const out = [],
    STEP = 430;
  for (let y = -land.halfY, n = 0; y < land.halfY; y += STEP)
    for (let x = -land.halfX; x < land.halfX; x += STEP, n++) {
      const X = x + STEP * ((n * 0.618) % 1),
        Y = y + STEP * ((n * 0.382) % 1),
        z = land.surfaceAt(X, Y);
      let mean = 0;
      for (let k = 0; k < 8; k++) mean += land.surfaceAt(X + 380 * Math.cos((k * Math.PI) / 4), Y + 380 * Math.sin((k * Math.PI) / 4)) / 8;
      const low = Math.min(1, (mean - z + 12) / 50);
      if (low > 0.1) out.push({ x: X, y: Y, z: z + 26, r: 250 + 170 * ((n * 0.27) % 1), color: color.map(v => v * low) });
    }
  return out;
}

function spot() {
  const S = 64,
    px = new Uint8Array(S * S * 4);
  for (let j = 0, o = 0; j < S; j++)
    for (let i = 0; i < S; i++, o += 4) {
      const r = Math.min(1, Math.hypot(i + 0.5 - S / 2, j + 0.5 - S / 2) / (S / 2 - 1)),
        v = 255 * (0.72 * (1 - r) ** 2 * (1 + 2 * r) + 0.28 * (1 - r) ** 8);
      px.set([v, v, v, 255], o);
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

// `lights`: [{ x, y, z, color, strength, air, r }]; `power`: how bright a patch is in its middle. One with `air` is far over the
// ground, or on a deck: it is only seen itself, with a small glow about it. `r`: how far it reaches, for a light that is not shared with those near it.
export function landGlow(land, lights, power = 0.3) {
  const clumps = new Map();
  for (const l of lights) {
    if (l.air) continue;
    // (one that says how far it reaches is a patch of its own: ground that glowed wider than the plants on it looked lit by nothing)
    const key = l.r ? `${l.x}|${l.y}|${l.z}` : `${Math.floor(l.x / CLUMP)}|${Math.floor(l.y / CLUMP)}`,
      c = clumps.get(key) || clumps.set(key, { x: 0, y: 0, z: 0, n: 0, own: l.r || 0, color: [0, 0, 0] }).get(key);
    c.x += l.x * l.strength;
    c.y += l.y * l.strength;
    c.z += l.z * l.strength;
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
    c.z /= c.n;
    // (a thicker clump is brighter, but never twice)
    const k = power * Math.min(1.6, 0.45 + 0.3 * Math.sqrt(c.n));
    c.r = c.own || SIZE * Math.min(1.35, 0.8 + 0.1 * c.n);
    c.color = c.color.map(v => (v / c.n) * k);
  }
  // (where many lie over each other, each is weaker: a grove was one red sheet)
  const all0 = [...clumps.values()],
    crowd = all0.map(c => all0.reduce((n, q) => n + Math.max(0, 1 - Math.hypot(q.x - c.x, q.y - c.y) / c.r) * (q.color[0] + q.color[1] + q.color[2]), 0) / Math.max(0.001, c.color[0] + c.color[1] + c.color[2]));
  all0.forEach((c, i) => (c.color = c.color.map(v => v * Math.min(1, 1.5 / crowd[i]))));
  const tiles = new Map();
  for (const c of clumps.values()) {
    const key = `${Math.floor(c.x / TILE)}|${Math.floor(c.y / TILE)}`;
    if (!tiles.has(key)) tiles.set(key, []);
    tiles.get(key).push(c);
  }
  for (const [key, group] of tiles) {
    const m = new THREE.Mesh(
      onGround(land, group),
      new THREE.MeshBasicMaterial({ map, vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })
    );
    m.matrixAutoUpdate = false;
    m.renderOrder = 1;
    root.add(m);
    const [i, j] = key.split('|').map(Number);
    all.push({ m, x: (i + 0.5) * TILE, y: (j + 0.5) * TILE });
  }
  const glowOff = layGlow([...clumps.values()]),
    time = { value: 0 },
    high = lights.filter(l => l.air).map(l => ({ x: l.x, y: l.y, z: l.z, r: 30 * l.strength, color: l.color.map(v => v * power * 1.5) })),
    air = [halos([...clumps.values()].map(c => ({ ...c, r: c.r * 0.45, color: c.color.map(v => v * AIR) })).concat(high), false, time)];
  if (land.opts.mist) air.push(halos(hollows(land, land.opts.mist), true, time));
  root.add(...air);
  root.userData.tick = dt => (time.value = (time.value + dt) % 3600);
  root.userData.frame = eye => {
    for (const { m, x, y } of all) {
      const k = (Math.max(0, Math.hypot(x - eye.x, y - eye.y) - TILE * 0.35) - FAR[0]) / (FAR[1] - FAR[0]);
      m.visible = k < 1;
      if (m.visible) m.material.color.setScalar(1 - Math.max(0, k));
    }
  };
  root.userData.dispose = () => {
    map.dispose();
    glowOff();
    for (const { m } of [...all, ...air.map(m => ({ m }))]) {
      m.geometry.dispose();
      m.material.dispose();
    }
  };
  return root;
}
