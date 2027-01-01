// The shapes the Starfighter modes draw fire, smoke and blasts with. One soft round dot for everything reads as lamps
// stuck on a hull; these are ragged flames, billowing smoke, fireballs with dark folds, scorches, sparks and shards, all
// painted at load (no picture files) on one sheet of 4 by 4 cells, and drawn as one batch for smoke and one for fire.
//
// The sheet's red is how hot (or how lit) a point of the shape is, its green how thick it is there.
import * as THREE from 'three';
import { ShipBolts } from './sfbolts.js';
import { CELL } from './sffxcells.js';
import { cos, exp, len, sin } from './sfquickmath.js';
import { SF_PREFS } from './sfprefs.js';
import { CraftDeaths } from './sfcraftdeath.js';

const SIDE = 192, // a cell's side, in texture pixels
  SHEET = SIDE * 4,
  ROWS = 5;

// A number from 0 to 1, always the same for the same three whole numbers.
const grain = (x, y, s) => {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
function noise(x, y, s) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j,
    a = u * u * (3 - 2 * u),
    b = v * v * (3 - 2 * v),
    p = grain(i, j, s) * (1 - a) + grain(i + 1, j, s) * a,
    q = grain(i, j + 1, s) * (1 - a) + grain(i + 1, j + 1, s) * a;
  return p * (1 - b) + q * b;
}
function cloud(x, y, s, n = 4) {
  let sum = 0,
    k = 0.5;
  for (let o = 0; o < n; o++, x *= 2.03, y *= 2.03, k *= 0.5) sum += noise(x, y, s + o) * k;
  return sum / (1 - 0.5 ** n);
}
const unit = v => Math.max(0, Math.min(1, v)),
  step = (a, b, v) => {
    const k = unit((v - a) / (b - a));
    return k * k * (3 - 2 * k);
  };

// How hot and how thick cell `c` is at (x, y), both from -1 to 1 with y up.
export function paint(c, x, y, out = [0, 0]) {
  const r = len(x, y),
    s = c * 37 + 5;
  if (c < 4) {
    // smoke: heaped billows, lit from above
    const bx = x + (cloud(x * 2 + 9, y * 2, s) - 0.5) * 0.7,
      by = y + (cloud(x * 2, y * 2 + 9, s) - 0.5) * 0.7,
      lump = cloud(bx * 2.6 + 20, by * 2.6 + 20, s + 9);
    out[1] = step(0, 0.55, 1 - r - (1 - lump) * 0.55) * (0.55 + 0.45 * lump) * step(1, 0.75, r);
    out[0] = unit(0.25 + 0.55 * lump + 0.25 * y);
  } else if (c < 8) {
    // a tongue of flame: broad at its foot, torn and thin at its tip
    const up = (y + 1) / 2,
      sway = (cloud(up * 2.2 + 3, 7, s) - 0.5) * 0.9 * up,
      wide = 0.52 * Math.min(1, up * 5 + 0.35) * (1 - up) ** 0.75 + 0.02,
      torn = cloud(x * 3.2 + 11, y * 2.4 - 5, s + 3),
      in1 = 1 - Math.abs(x - sway) / wide;
    out[1] = step(0, 0.7, in1 + (torn - 0.55) * (0.5 + 1.5 * up)) * step(0, 0.3, up - 0.35 * Math.abs(x - sway)) * step(1, 0.8, up);
    out[0] = unit(out[1] * (1.15 - 0.9 * up) * (0.6 + 0.6 * torn));
  } else if (c < 12) {
    // a fireball: bright folds with darker, cooler ones between them, and a torn edge
    const bx = x + (cloud(x * 2.4 + 5, y * 2.4, s) - 0.5) * 0.8,
      by = y + (cloud(x * 2.4, y * 2.4 + 5, s) - 0.5) * 0.8,
      fold = 1 - Math.abs(2 * cloud(bx * 2.4 + 30, by * 2.4 + 30, s + 7) - 1);
    out[1] = step(0, 0.4, 1 - r - 0.5 * cloud(x * 3 + 40, y * 3, s + 2)) * step(1, 0.8, r);
    out[0] = unit((fold ** 3 * 1.25 + 0.12) * (1.1 - 0.7 * r));
  } else if (c === CELL.spark) {
    out[1] = step(1, 0, Math.abs(x) * 5) * step(1, 0.2, Math.abs(y));
    out[0] = out[1];
  } else if (c === CELL.shard) {
    // a torn plate
    let far = -1;
    for (const [nx, ny, d] of [[1, 0.2, 0.45], [0.5, 1, 0.6], [-0.7, 0.8, 0.5], [-1, -0.15, 0.4], [-0.35, -1, 0.75], [0.8, -0.7, 0.55]]) far = Math.max(far, (x * nx + y * ny) / len(nx, ny) - d);
    out[1] = step(0, -0.05, far + 0.12 * (noise(x * 5 + 9, y * 5 + 9, s + 1) - 0.5));
    out[0] = 0.25 + 0.5 * noise(x * 4 + 9, y * 4 + 9, s);
  } else if (c === CELL.scorch) {
    out[1] = step(0, 0.6, 1 - r - 0.55 * cloud(x * 3 + 3, y * 3 + 3, s)) * step(1, 0.8, r);
    out[0] = 0.15;
  } else if (c === CELL.spray || c === CELL.spray + 1) {
    // water thrown up from the foot of the cell: threads of it that fan out, and break into drops toward their tips
    const up = (y + 1) / 2,
      fan = Math.atan2(x, y + 2.6) * 3.1,
      far = len(x, y + 2.6) / 3.6,
      thread = cloud(fan * 9 + 30, far * 1.7 + 4, s, 3),
      drops = noise(fan * 44 + 60, far * 40, s + 5) * noise(fan * 17 + 20, far * 12, s + 8),
      reach = 0.45 + 0.5 * cloud(fan * 3 + 12, 2, s + 2),
      in1 = step(1, 0.2, Math.abs(fan) / 1.05) * step(0, 0.3, up + 0.25 * (thread - 0.5)) * step(1.05, 0.55, up / (reach + 0.1));
    const sheet = step(0.42, 0.75, thread) * step(0.95, 0.2, up),
      fleck = step(0.3, 0.55, drops) * step(0.05, 0.4, up);
    out[1] = in1 * Math.max(sheet * 0.85, fleck);
    out[0] = unit(0.5 + 0.5 * thread + 0.3 * fleck);
  } else if (c >= CELL.mist && c < CELL.mist + 2) {
    // its mist: torn wisps with light between them
    const bx = x + (cloud(x * 1.8 + 9, y * 1.8, s) - 0.5) * 0.6,
      by = y + (cloud(x * 1.8, y * 1.8 + 9, s) - 0.5) * 0.6,
      wisp = cloud(bx * 2.6 + 30, by * 2.6 + 30, s + 7),
      fine = cloud(x * 11 + 50, y * 11 + 50, s + 3, 3);
    out[1] = step(0.3, 0.75, wisp) * (0.35 + 0.65 * step(0.3, 0.7, fine)) * step(0, 0.75, 1 - r - 0.35 * cloud(x * 3 + 40, y * 3, s + 2)) * step(1, 0.75, r);
    out[0] = unit(0.55 + 0.45 * wisp + 0.15 * y);
  } else {
    // a blast's thin front
    // (torn, and not quite round: a perfect circle looks like a mark on the lens)
    const w = Math.abs(r - 0.6 - 0.3 * cloud(x * 1.6 + 7, y * 1.6 + 7, s + 4));
    out[1] = step(0.16, 0, w) * step(0.3, 0.72, cloud(x * 2.6 + 5, y * 2.6 + 5, s)) * step(1, 0.9, r);
    out[0] = out[1];
  }
  // (nothing of any at its edge: drawn small or turned, a cell shows a little of the ones beside it, and the bright foot of a
  // flame stood at the end of a puff of smoke as a thin line)
  out[1] *= step(1, 0.9, Math.max(Math.abs(x), Math.abs(y)));
  return out;
}

let sheetMade = null;
// (one picture for every batch)
const sheet = () => (sheetMade ||= paintSheet());
function paintSheet() {
  const data = new Uint8Array(SHEET * SIDE * ROWS * 4),
    p = [0, 0];
  for (let c = 0; c < 4 * ROWS; c++)
    for (let j = 0; j < SIDE; j++)
      for (let i = 0; i < SIDE; i++) {
        paint(c, ((i + 0.5) / SIDE) * 2 - 1, ((j + 0.5) / SIDE) * 2 - 1, p);
        const o = ((Math.floor(c / 4) * SIDE + j) * SHEET + (c % 4) * SIDE + i) * 4;
        data[o] = p[0] * 255;
        data[o + 1] = p[1] * 255;
        data[o + 3] = 255;
      }
  const t = new THREE.DataTexture(data, SHEET, SIDE * ROWS, THREE.RGBAFormat);
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// (its WebGPU twin is sfFx in gpu/programs-sf.js: change both together)
const VERT = `attribute vec4 fxAt; attribute vec4 fxTint; attribute vec4 fxShape; attribute vec4 fxAxis;
  varying vec2 vUv; varying vec4 vTint; varying float vSolid;
  void main() {
    vUv = (vec2(mod(fxShape.y, 4.0), floor(fxShape.y / 4.0)) + position.xy * 0.49 + 0.5) * vec2(0.25, 0.2);
    vTint = fxTint; vSolid = fxShape.w;
    vec2 q = position.xy * fxAt.w * vec2(1.0, fxShape.z);
    float c = cos(fxShape.x), s = sin(fxShape.x);
    vec4 mv = viewMatrix * vec4(fxAt.xyz, 1.0);
    if (fxAxis.w > 1.5 && fxAxis.w < 2.5) {
      vec3 n = fxAxis.xyz, e = normalize(abs(n.z) > 0.98 ? vec3(1.0, 0.0, 0.0) : vec3(-n.y, n.x, 0.0)), f = cross(n, e);
      mv = viewMatrix * vec4(fxAt.xyz + e * (q.x * c - q.y * s) + f * (q.x * s + q.y * c), 1.0);
    } else {
      vec2 up = vec2(-s, c); float tall = 1.0;
      if (fxAxis.w > 0.5 && fxAxis.w < 1.5) { vec2 a = (viewMatrix * vec4(fxAxis.xyz, 0.0)).xy; float l = length(a); if (l > 0.05) up = a / l; tall = max(l, 0.4); }
      mv.xy += vec2(up.y, -up.x) * q.x + up * q.y * tall;
    }
    gl_Position = projectionMatrix * mv;
    if (fxAxis.w > 2.5) { mv.z = min(mv.z + fxAt.w, mv.z * 0.2); vec4 near = projectionMatrix * mv; gl_Position.z = near.z / near.w * gl_Position.w; } }`;
const FRAG = `uniform sampler2D map; varying vec2 vUv; varying vec4 vTint; varying float vSolid;
  void main() {
    vec4 t = texture2D(map, vUv);
    float a = clamp(t.g * vTint.a, 0.0, 1.0), hot = clamp((0.88 - vSolid) * 20.0, 0.0, 1.0) * step(0.0, vSolid) * t.r * t.r * t.r;
    vec3 c = vTint.rgb * (0.3 + 0.9 * t.r) + vec3(1.0, 0.72, 0.36) * hot;
    gl_FragColor = vec4(c * a, a * max(0.0, vSolid)); }`;

const ATTRS = ['fxAt', 'fxTint', 'fxShape', 'fxAxis'];
export class FxBatch {
  constructor(max, texture, order) {
    this.max = max;
    this.count = 0;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.arrays = ATTRS.map(() => new Float32Array(max * 4));
    this.attrs = ATTRS.map((name, k) => {
      const a = new THREE.InstancedBufferAttribute(this.arrays[k], 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    });
    const mat = new THREE.ShaderMaterial({
      name: 'sfFx',
      uniforms: { map: { value: texture } },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
      // (the picture's own alpha is left as it was)
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor
    });
    this.mesh = new THREE.Mesh(geo, mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = order;
    this.mesh.visible = false;
  }
  begin() {
    this.count = 0;
  }
  // Shape `cell` at (x, y, z), `size` its half width, `tall` times as long as wide, turned `spin`. `solid` 0 only adds
  // light, 1 hides what is behind it (from 0.88 up it has no white heat of its own; below 0 it only adds light, and has none either). (ax, ay, az): with `how` 1 its long side lies along that way, with 2 it lies flat on
  // a surface that faces that way. With `how` 3 it stands before any surface nearer to it than its size, as the middle of a
  // ball there would: a flat picture is cut off in a straight line where a wall runs through it.
  add(x, y, z, size, r, g, b, a, cell, spin = 0, tall = 1, solid = 0, how = 0, ax = 0, ay = 0, az = 0) {
    if (this.count >= this.max) return;
    const i = this.count++ * 4,
      [P, T, S, A] = this.arrays;
    P[i] = x;
    P[i + 1] = y;
    P[i + 2] = z;
    P[i + 3] = size;
    T[i] = r;
    T[i + 1] = g;
    T[i + 2] = b;
    T[i + 3] = a;
    S[i] = spin;
    S[i + 1] = cell;
    S[i + 2] = tall;
    S[i + 3] = solid;
    A[i] = ax;
    A[i + 1] = ay;
    A[i + 2] = az;
    A[i + 3] = how;
  }
  end() {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    if (!this.count) return;
    for (const a of this.attrs) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * 4);
      a.needsUpdate = true;
    }
  }
}

const TAU = Math.PI * 2,
  PX = 0.00075, // a pixel, about this many units per unit of distance
  BLASTS = 40, // the most blasts drawn at once
  STRIKES = 160, // and the most strikes
  BURSTS = 60, // the most torpedo bursts,
  SCARS = 90, // and the most scorches they leave,
  SCAR_SECS = 45, // each for this long, fading over the last of it
  SCAR_HOT = 5, // and glowing for this long at first,
  SCAR_RIM = 14, // its rim for this long
  GRAZES = 96, // and the most hits on the shields of craft
  GRAZE_FAR = 1500, // which are not drawn from further off than this
  GRAZE_LIFE = 0.28;
const STRIKE = { hull: 13, shield: 10 }; // how large a strike is (units, for a shot drawn at the game's own size)
const FLAK = { size: 92, life: 3.2, most: 90, view: 0.16 }; // a heavy gun's burst among a raid: its size, how long its smoke hangs, and the most at once, and the most of its distance from the eye it is wide
// The most of its distance from the eye a strike is wide: a big ship's shot on the pilot's own craft bursts right before
// the camera, and must not hide the battle. A strike on a hull far off is as large as its shot makes it.
const strikeCap = far => far * (0.12 + 0.13 * step(150, 900, far));
const mix = (a, b, k) => a + (b - a) * k;

// The fire and smoke of the explosions in the battle beyond (sfbackdrop.js `booms`), which is drawn on a layer of its own.
export class FarBlasts {
  constructor(scene, layer) {
    const map = sheet();
    this.smoke = new FxBatch(1200, map, 4.6);
    this.fire = new FxBatch(1200, map, 5.1);
    this.meshes = [this.smoke.mesh, this.fire.mesh];
    for (const m of this.meshes) {
      m.layers.set(layer);
      scene.add(m);
    }
  }
  draw(booms, eye) {
    this.smoke.begin();
    this.fire.begin();
    for (const b of booms) {
      const px = b.size / Math.max(1, len(b.x - eye.x, b.y - eye.y, b.z - eye.z) * PX);
      if (px > 0.7) SfFx.prototype.drawBlast.call(this, b, px);
    }
    this.smoke.end();
    this.fire.end();
  }
  dispose(scene) {
    for (const m of this.meshes) {
      scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
    }
  }
}

// The smoke and the fire of the frame, and the blasts under way.
export class SfFx {
  constructor(scene, glow) {
    this.glow = glow; // (the engine's round glows, for the light about a large fire)
    this.on = false; // whether a Starfighter battle is on show
    const map = sheet();
    // (smoke under fire: a flame shows through the smoke of the one before it)
    this.smoke = new FxBatch(5000, map, 4.6);
    this.fire = new FxBatch(6000, map, 5.1);
    this.bolts = new ShipBolts(4000);
    // (what a mod's torpedoes and missiles leave behind, sfshotstyles.js: apart, or a volley of them would crowd out the shots)
    this.trails = new ShipBolts(5000);
    this.bolts.fx = this; // (how a mod's shots reach the bursts below: sfshotstyles.js)
    scene.add(this.smoke.mesh, this.fire.mesh, this.trails.mesh, this.bolts.mesh);
    this.shade = null; // (what dims the sky behind the shots over a land map: sfbolts.js)
    this.scene = scene;
    this.deaths = new CraftDeaths(scene);
    this.blasts = [];
    this.strikes = [];
    this.flaks = [];
    this.bursts = [];
    this.scars = [];
    this.grazes = []; // (kept and used again, the oldest first)
    this.grazeAt = 0;
  }
  // `air` is the air of the planet the battle is over (sfair.js), or null in space.
  begin(land = false, air = null) {
    this.on = true;
    this.air = air;
    if (land && !this.shade) this.scene.add((this.shade = new ShipBolts(4000, true)).mesh);
    this.dims = land ? this.shade : null;
    this.clear();
  }
  clear() {
    this.smoke.begin();
    this.fire.begin();
    this.bolts.begin();
    this.trails.begin();
    this.shade?.begin();
  }
  // A blast `size` across at (x, y, z): a flash, a ball of fire that swells fast, slows and cools to smoke, sparks, and
  // for a `big` one plates thrown clear and a thin front running out ahead.
  blast(x, y, z, size, big = false) {
    if (this.blasts.length >= BLASTS) this.blasts.shift();
    this.blasts.push({ x, y, z, size, big, age: 0, seed: (Math.random() * 1e6) | 0, life: (big ? 3.4 : 1.7) * (0.85 + Math.random() * 0.3) * Math.min(1.5, 0.7 + size / 300) });
  }
  drawBlasts(dt, eye) {
    this.deaths.draw(this, dt, eye, PX);
    let n = 0;
    for (const b of this.blasts) {
      b.age += dt;
      if (b.age >= b.life) continue;
      this.blasts[n++] = b;
      const px = b.size / Math.max(1, len(b.x - eye.x, b.y - eye.y, b.z - eye.z) * PX);
      if (px > 1) this.drawBlast(b, px);
    }
    this.blasts.length = n;
    n = 0;
    for (const b of this.strikes) {
      b.age += dt;
      if (b.age >= b.life) continue;
      this.strikes[n++] = b;
      const px = b.size / Math.max(1, len(b.x - eye.x, b.y - eye.y, b.z - eye.z) * PX);
      if (px > 1) this.drawStrike(b, px, eye);
    }
    this.strikes.length = n;
    n = 0;
    for (const s of this.scars) {
      s.age += dt;
      const e = s.u.obj?.matrix?.elements;
      if (s.age >= SCAR_SECS || s.u.dead || !e) continue;
      this.scars[n++] = s;
      this.drawScar(s, e, eye);
    }
    this.scars.length = n;
    n = 0;
    for (const b of this.bursts) {
      b.age += dt;
      if (b.age >= b.look.burst.secs) continue;
      this.bursts[n++] = b;
      const px = b.look.burst.size / Math.max(1, Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z) * PX);
      if (px > 1) this.drawBurst(b, px, eye);
    }
    this.bursts.length = n;
    for (const b of this.grazes) if (b.u) this.drawGraze(b, dt, eye);
    n = 0;
    for (const b of this.flaks) {
      b.age += dt;
      if (b.age >= FLAK.life) continue;
      this.flaks[n++] = b;
      if (b.age > 0) this.drawFlak(b, eye);
    }
    this.flaks.length = n;
  }
  // A heavy gun's shot going off among the raiders at (x, y, z), `wait` seconds from now (sfbarrage.js).
  flak(x, y, z, wait) {
    if (this.flaks.length >= FLAK.most) this.flaks.shift();
    this.flaks.push({ x, y, z, age: -wait, size: FLAK.size * (0.8 + Math.random() * 0.5), seed: (Math.random() * 1e6) | 0 });
  }
  // A hard flash, and a grey ragged puff that swells at once, hangs and thins out.
  drawFlak(b, eye) {
    const { x, y, z, seed, age } = b,
      far = len(x - eye.x, y - eye.y, z - eye.z),
      size = Math.min(b.size, far * FLAK.view),
      px = size / Math.max(1, far * PX);
    if (px < 1) return;
    const { fire, smoke } = this,
      near = Math.min(1, Math.max(0, far / b.size - 0.6)), // (no wall of smoke before a pilot who flies through it)
      t = age / FLAK.life,
      spin = grain(1, 1, seed) * TAU,
      out = 1 - exp(-age * 9),
      hot = 1 - step(0.08, 0.75, age),
      thick = 0.8 * step(0.03, 0.12, age) * (1 - step(0.35, 1, t)) * near,
      n = px > 10 ? 7 : 3;
    if (age < 0.12) fire.add(x, y, z, size * 1.4, 1.3, 1, 0.65, (1 - age / 0.12) * near, CELL.ball + (seed & 3), spin);
    for (let i = 0; i < n; i++) {
      const a = grain(i, 2, seed) * TAU,
        u = grain(i, 3, seed) * 2 - 1,
        w = Math.sqrt(1 - u * u),
        r = size * 0.42 * grain(i, 4, seed) * out,
        s = size * (0.4 + 0.3 * grain(i, 5, seed)) * (0.5 + 0.5 * out + 0.35 * t),
        dark = 0.2 + 0.18 * grain(i, 6, seed) + 0.25 * hot, // (lit by its own fire, then grey enough to be seen on black space)
        qx = x + cos(a) * w * r,
        qy = y + sin(a) * w * r,
        qz = z + u * r;
      if (thick > 0.01) smoke.add(qx, qy, qz, s, dark * 1.1, dark, dark * 0.95, thick, CELL.smoke + ((i + seed) & 3), spin + i, 1, 0.9);
      if (hot > 0.01) fire.add(qx, qy, qz, s * 0.7, 1, 0.45, 0.14, 0.8 * hot * near, CELL.ball + ((i + seed) & 3), spin + i * 2, 1, 0.8);
    }
    if (px < 8 || age > 0.5) return;
    for (let i = 0; i < 8; i++) {
      const a = grain(i, 7, seed) * TAU,
        u = grain(i, 8, seed) * 2 - 1,
        w = Math.sqrt(1 - u * u),
        dx = cos(a) * w,
        dy = sin(a) * w,
        r = size * (0.7 + 0.9 * grain(i, 9, seed)) * out;
      fire.add(x + dx * r, y + dy * r, z + u * r, size * 0.022, 1, 0.65, 0.3, 1.3 * (1 - age / 0.5) * near, CELL.spark, 0, 6, 0, 1, dx, dy, u);
    }
  }
  // A craft's torpedo landing at (x, y, z), as its mod's hit says (sffactions.js hitFlashes `burst`: its `size` and
  // `secs`, its `color` hot and `cool` as it dies): the brightest thing in view for a moment, then a splash that runs
  // out over the hull. `on` is the hull it hit: the unit, the place and the way the hull faces there in the model's space
  // (sfshotstyles.js hullAt); null leaves no scorch.
  burst(x, y, z, look, on) {
    if (this.bursts.length >= BURSTS) this.bursts.shift();
    const e = on?.u.obj?.matrix?.elements,
      seed = (Math.random() * 1e6) | 0;
    let n = null;
    if (e) {
      n = [0, 1, 2].map(i => e[i] * on.n[0] + e[4 + i] * on.n[1] + e[8 + i] * on.n[2]);
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      n = n.map(v => v / l);
      if (this.scars.length >= SCARS) this.scars.shift();
      this.scars.push({ u: on.u, at: on.at, n: on.n, look, age: 0, seed });
    }
    this.bursts.push({ x, y, z, look, n, age: 0, seed });
  }
  drawBurst(b, px, eye) {
    const { seed, age, look, n } = b,
      { secs, cool } = look.burst,
      c = look.color,
      t = age / secs,
      off = Math.hypot(eye.x - b.x, eye.y - b.y, eye.z - b.z),
      // (never so wide, seen from near it, that it blinds the pilot)
      size = Math.min(look.burst.size, off * 0.3),
      far = Math.max(size, off),
      near = (size * 0.35) / far,
      x = b.x + (eye.x - b.x) * near,
      y = b.y + (eye.y - b.y) * near,
      z = b.z + (eye.z - b.z) * near,
      out = 1 - Math.exp(-age * 6),
      spin = grain(1, 1, seed) * TAU,
      { fire, smoke } = this;
    // the light it throws on the hull about it, and the flash
    const lit = (1 - t) ** 3;
    if (lit > 0.01) fire.add(x, y, z, size * 1.7, c[0], c[1], c[2], 0.13 * lit, CELL.ball + (seed & 3), spin, 1, -1);
    // its front, running out over the hull
    if (px > 5 && t < 0.6) {
      const r = size * (0.3 + 1.15 * out),
        a = 0.38 * (1 - t / 0.6) ** 1.5;
      if (n) fire.add(b.x + n[0] * size * 0.12, b.y + n[1] * size * 0.12, b.z + n[2] * size * 0.12, r, c[0], c[1], c[2], a, CELL.ring, spin, 1, -1, 2, n[0], n[1], n[2]);
      else fire.add(x, y, z, r, c[0], c[1], c[2], a * 0.6, CELL.ring, spin, 1, -1);
    }
    // the splash: thrown out along the hull, not into it
    const flung = (i, k) => {
      const a = grain(i, k, seed) * TAU,
        u = grain(i, k + 1, seed) * 2 - 1,
        w = Math.sqrt(1 - u * u);
      let dx = Math.cos(a) * w,
        dy = Math.sin(a) * w,
        dz = u;
      if (n) {
        const d = dx * n[0] + dy * n[1] + dz * n[2],
          lift = d < 0 ? -2 * d : 0;
        dx += n[0] * lift;
        dy += n[1] * lift;
        dz += n[2] * lift;
      }
      return [dx, dy, dz];
    };
    // Its fire, from the edge inwards: the outer puffs are thrown furthest, are smaller and cool first, so that there is a
    // bright heart, the shot's own color round it, then a dark rim that turns to smoke.
    const puffs = px > 12 ? 15 : px > 4 ? 7 : 3,
      heart = look.burst.heart || c.map(v => mix(v, 1, 0.6));
    for (let i = 0; i < puffs; i++) {
      const [dx, dy, dz] = flung(i, 2),
        edge = 1 - (i + 0.8 * grain(i, 4, seed)) / puffs,
        go = size * (0.06 + 0.64 * edge) * out,
        q = Math.min(1, t * (0.75 + 0.7 * grain(i, 5, seed))),
        s = size * (0.17 + 0.27 * grain(i, 6, seed) + 0.12 * (1 - edge)) * (0.6 + 0.8 * out),
        tall = 0.72 + 0.6 * grain(i, 12, seed),
        turn = grain(i, 13, seed) * TAU,
        burn = (1 - step(0.1, 0.75, q)) * Math.min(1, age * 25);
      if (px > 6) {
        const thick = 0.6 * step(0.05 + 0.3 * (1 - edge), 0.45, q) * (1 - step(0.5, 1, q));
        if (thick > 0.01) smoke.add(x + dx * go * 1.25, y + dy * go * 1.25, z + dz * go * 1.25, s * 1.3, 0.12 + 0.12 * cool[0], 0.11 + 0.1 * cool[1], 0.12 + 0.12 * cool[2], thick, CELL.smoke + (i & 3), turn, tall, 0.9, 3);
      }
      if (burn <= 0.01) continue;
      // (each hides what is behind it, so that the folds of the fire show: added up, they are a white blot)
      const k = q * 2.2 + 0.85 * edge + 0.4 * (grain(i, 11, seed) - 0.5),
        tone = j => (k < 0.55 ? mix(heart[j], c[j], Math.max(0, k) / 0.55) : k < 1.35 ? mix(c[j], cool[j], (k - 0.55) / 0.8) : cool[j] * mix(1, 0.35, Math.min(1, (k - 1.35) / 0.8)));
      fire.add(x + dx * go, y + dy * go, z + dz * go, s, tone(0), tone(1), tone(2), burn * 0.92, CELL.ball + ((i + seed) & 3), turn, tall, 0.9, 3);
    }
    // its hot heart, over them: small, and gone at once
    if (age < 0.22) {
      const k = 1 - age / 0.22,
        w = v => 0.4 + 0.6 * v;
      fire.add(x, y, z, size * (0.5 + 0.35 * (1 - k)), c[0], c[1], c[2], 0.55 * k, CELL.ball + ((seed + 1) & 3), spin + 1, 1, -1, 3);
      fire.add(x, y, z, size * (0.16 + 0.14 * k), w(c[0]), w(c[1]), w(c[2]), k, CELL.ball + ((seed + 2) & 3), spin + 2, 1, -1, 3);
      fire.add(x, y, z, size * 0.13 * (0.5 + 0.5 * k), 1, 1, 1, k * k, CELL.ball + ((seed + 3) & 3), spin + 3, 1, -1, 3);
    }
    if (px < 8) return;
    for (let i = 0; i < 16; i++) {
      const q = age / (secs * (0.35 + 0.5 * grain(i, 7, seed)));
      if (q >= 1) continue;
      const [dx, dy, dz] = flung(i, 8),
        go = size * (0.7 + 2 * grain(i, 10, seed)) * (1 - Math.exp(-age * 4)),
        w = i & 1 ? 1 : 0.45;
      fire.add(x + dx * go, y + dy * go, z + dz * go, size * 0.026, mix(c[0], 1, 1 - w), mix(c[1], 1, 1 - w), mix(c[2], 1, 1 - w), 1.5 * (1 - q), CELL.spark, 0, 2 + 7 * (1 - q), -1, 1, dx, dy, dz);
    }
  }
  // The scorch one leaves on its hull, hot at first.
  drawScar(s, e, eye) {
    const { at, n, look, age, seed, u } = s,
      { size, cool } = look.burst,
      x = e[0] * at[0] + e[4] * at[1] + e[8] * at[2] + e[12],
      y = e[1] * at[0] + e[5] * at[1] + e[9] * at[2] + e[13],
      z = e[2] * at[0] + e[6] * at[1] + e[10] * at[2] + e[14],
      px = size / Math.max(1, Math.hypot(x - eye.x, y - eye.y, z - eye.z) * PX);
    if (px < 4 || u.hyper) return;
    let nx = e[0] * n[0] + e[4] * n[1] + e[8] * n[2],
      ny = e[1] * n[0] + e[5] * n[1] + e[9] * n[2],
      nz = e[2] * n[0] + e[6] * n[1] + e[10] * n[2];
    const l = Math.hypot(nx, ny, nz) || 1,
      off = Math.max(0.6, size * 0.02),
      left = Math.min(1, (SCAR_SECS - age) / 10);
    nx /= l;
    ny /= l;
    nz /= l;
    this.smoke.add(x + nx * off, y + ny * off, z + nz * off, size * 0.34, 0.03, 0.028, 0.03, 0.92 * left, CELL.scorch, seed, 1, 1, 2, nx, ny, nz);
    // (its torn rim glows on after the middle, so that it shows on a dark hull as well)
    if (age < SCAR_RIM) {
      const k = (1 - age / SCAR_RIM) ** 1.6;
      this.fire.add(x + nx * off * 1.3, y + ny * off * 1.3, z + nz * off * 1.3, size * 0.27, 1, 0.2 + 0.35 * k, 0.05 + 0.15 * k * k, 0.85 * k, CELL.ring, seed, 1, -1, 2, nx, ny, nz);
    }
    if (age < SCAR_HOT) {
      const k = (1 - age / SCAR_HOT) ** 2;
      this.fire.add(x + nx * off * 1.5, y + ny * off * 1.5, z + nz * off * 1.5, size * 0.13, mix(cool[0], look.color[0], k), mix(cool[1], look.color[1], k), mix(cool[2], look.color[2], k), 0.9 * k, CELL.ball + (seed & 3), seed, 1, -1, 2, nx, ny, nz);
    }
  }
  // A shot on the shield of craft `u` at (x, y, z).
  graze(x, y, z, u) {
    const b = (this.grazes[this.grazeAt] ||= { u: null, x: 0, y: 0, z: 0, age: 0, seed: 0 });
    this.grazeAt = (this.grazeAt + 1) % GRAZES;
    // (a craft is hit within a ball about it, wider than its hull: the splash lies close to the hull)
    const dx = x - u.x,
      dy = y - u.y,
      dz = z - (u.z || 0),
      k = Math.min(1, ((u.visualRadius || u.hitRadius || 8) * 0.6) / (len(dx, dy, dz) || 1));
    b.u = u;
    b.x = dx * k;
    b.y = dy * k;
    b.z = dz * k;
    b.age = 0;
    b.seed = (Math.random() * 1e6) | 0;
  }
  drawGraze(b, dt, eye) {
    const { u, seed } = b,
      t = (b.age += dt) / GRAZE_LIFE;
    if (t >= 1 || u.dead) return (b.u = null);
    const x = u.x + b.x,
      y = u.y + b.y,
      z = (u.z || 0) + b.z,
      far = len(x - eye.x, y - eye.y, z - eye.z);
    if (far > GRAZE_FAR) return;
    const { fire } = this,
      size = Math.min(7, Math.max(3, (u.visualRadius || u.hitRadius || 8) * 0.34)),
      near = Math.min(1, Math.max(0, far / 14 - 0.5)), // (not in the face of the pilot it hits)
      out = 1 - (1 - t) ** 3,
      spin = grain(1, 1, seed) * TAU;
    // light that spreads over the shield and tears as it goes, and a point of white where the shot landed
    fire.add(x, y, z, size * (0.35 + 0.75 * out), 0.2, 0.46, 1, 0.75 * (1 - t) ** 1.4 * near, CELL.ball + (seed & 3), spin, 1, -1);
    if (t < 0.4) fire.add(x, y, z, size * 0.32, 0.75, 0.9, 1.2, (1 - t / 0.4) * near, CELL.ball + ((seed + 1) & 3), spin + 2);
    if (far > 350) return;
    for (let i = 0; i < 3; i++) {
      const a = grain(i, 2, seed) * TAU,
        w = grain(i, 3, seed) * 2 - 1,
        q = Math.sqrt(1 - w * w),
        dx = cos(a) * q,
        dy = sin(a) * q,
        run = size * (0.4 + 1.3 * grain(i, 4, seed)) * out;
      fire.add(x + dx * run, y + dy * run, z + w * run, size * 0.035, 0.5, 0.8, 1.2, 1.2 * (1 - t) * near, CELL.spark, 0, 2 + 4 * (1 - t), 0, 1, dx, dy, w);
    }
  }
  // A big ship's shot landing at (x, y, z), `heavy` times the game's own size: on the hull a flash, a burst of fire and
  // sparks; on the shield a flat blue splash that spreads over it.
  strike(x, y, z, heavy, shield) {
    if (this.strikes.length >= STRIKES) this.strikes.shift();
    this.strikes.push({ x, y, z, shield, size: heavy * (shield ? STRIKE.shield : STRIKE.hull), age: 0, seed: (Math.random() * 1e6) | 0, life: shield ? 0.45 : 0.9 });
  }
  drawStrike(b, px, eye) {
    // (a little toward the eye, or the hull it lies on would hide half of it)
    const { seed, age, life } = b,
      far = len(eye.x - b.x, eye.y - b.y, eye.z - b.z),
      size = Math.min(b.size, strikeCap(far)),
      near = (size * 0.8) / Math.max(size, far),
      x = b.x + (eye.x - b.x) * near,
      y = b.y + (eye.y - b.y) * near,
      z = b.z + (eye.z - b.z) * near,
      { fire, smoke } = this,
      t = age / life,
      spin = grain(1, 1, seed) * TAU;
    if (b.shield) {
      const out = 1 - (1 - t) ** 3;
      if (age < 0.1) fire.add(x, y, z, size * 0.5, 0.8, 0.95, 1.2, 1 - age / 0.1, CELL.ball + (seed & 3), spin);
      fire.add(x, y, z, size * (0.4 + 0.8 * out), 0.22, 0.5, 1, 0.65 * (1 - t) ** 1.5, CELL.ball + ((seed + 1) & 3), spin, 1, -1);
      if (px > 5) fire.add(x, y, z, size * (0.4 + 1.1 * out), 0.2, 0.5, 1, 0.45 * (1 - t), CELL.ring, spin, 1, -1);
      return;
    }
    if (age < 0.09) fire.add(x, y, z, size * 0.9, 1.5, 1.25, 0.9, 1 - age / 0.09, CELL.ball + (seed & 3), spin);
    const puffs = px > 8 ? 5 : 2;
    for (let i = 0; i < puffs; i++) {
      const a = grain(i, 2, seed) * TAU,
        u = grain(i, 3, seed) * 2 - 1,
        w = Math.sqrt(1 - u * u),
        out = size * (0.15 + 0.6 * grain(i, 4, seed)) * (1 - exp(-age * 7)),
        s = size * (0.3 + 0.25 * grain(i, 5, seed)) * (0.6 + 0.7 * t),
        burn = (1 - step(0.15, 0.55, t)) * Math.min(1, age * 25),
        px1 = x + cos(a) * w * out,
        py1 = y + sin(a) * w * out,
        pz1 = z + u * out;
      const thick = 0.7 * step(0.1, 0.35, t) * (1 - step(0.4, 1, t));
      if (thick > 0.01 && px > 4) smoke.add(px1, py1, pz1, s * 1.3, 0.3, 0.25, 0.21, thick, CELL.smoke + (i & 3), spin + i, 1, 0.9);
      if (burn > 0.01) fire.add(px1, py1, pz1, s, 0.95, mix(0.5, 0.2, t * 1.6), mix(0.17, 0.04, t * 1.6), burn, CELL.ball + ((i + seed) & 3), spin + i * 2, 1, 0.8);
    }
    if (px < 8) return;
    for (let i = 0; i < 7; i++) {
      const q = age / (life * (0.4 + 0.5 * grain(i, 6, seed)));
      if (q >= 1) continue;
      const a = grain(i, 7, seed) * TAU,
        u = grain(i, 8, seed) * 2 - 1,
        w = Math.sqrt(1 - u * u),
        dx = cos(a) * w,
        dy = sin(a) * w,
        reach = size * (0.8 + 1.6 * grain(i, 9, seed)),
        far = reach * (1 - exp(-age * 5));
      if (this.air) this.dropped(x + dx * far, y + dy * far, z + u * far, dx, dy, u, reach * 5 * exp(-age * 5), age, size * 0.03, 1.4 * (1 - q), 2 + 5 * (1 - q));
      else fire.add(x + dx * far, y + dy * far, z + u * far, size * 0.03, 1, 0.6, 0.25, 1.4 * (1 - q), CELL.spark, 0, 2 + 5 * (1 - q), 0, 1, dx, dy, u);
    }
  }
  // A spark over a planet, `age` seconds old, thrown from its blast along (dx, dy, dz) and now going at `speed` that way: it falls
  // in an arc and goes out on the ground. (x, y, z) is where it would be in space.
  dropped(x, y, z, dx, dy, dz, speed, age, size, a, tall) {
    const { pull, land } = this.air,
      down = pull * age,
      at = z - (down * age) / 2;
    if (at < land.surfaceAt(x, y)) return;
    const vx = dx * speed,
      vy = dy * speed,
      vz = dz * speed - down,
      l = Math.sqrt(vx * vx + vy * vy + vz * vz) || 1;
    this.fire.add(x, y, at, size, 1, 0.6, 0.25, a, CELL.spark, 0, tall, 0, 1, vx / l, vy / l, vz / l);
  }
  drawBlast(b, px) {
    const { x, y, z, size, seed, age, life, big } = b,
      { fire, smoke } = this,
      t = age / life,
      swell = 1 - exp(-age * 4.5),
      near = px > 14,
      // (over a planet its smoke rises and goes with the wind)
      air = this.air,
      blowX = air ? air.wind.x * air.wind.speed * age * 0.8 : 0,
      blowY = air ? air.wind.y * air.wind.speed * age * 0.8 : 0,
      rise = air ? size * 0.12 * age : 0,
      // (a great blast is many small balls of fire, not a few stretched ones)
      great = near && size > 220,
      fine = great ? 0.62 : 1,
      puffs = great ? 32 : near ? (big ? 14 : 9) : 4;
    // the flash
    if (age < 0.16) {
      const k = (1 - age / 0.16) * SF_PREFS.flash;
      fire.add(x, y, z, size * (0.9 + 0.7 * (age / 0.16)), 1, 0.85, 0.6, 1.2 * k, CELL.ball + (seed & 3), seed);
      fire.add(x, y, z, size * 0.5, 2, 1.8, 1.5, k, CELL.ball + ((seed + 1) & 3), seed + 2);
    }
    for (let i = 0; i < puffs; i++) {
      const a = grain(i, 1, seed) * TAU,
        u = grain(i, 2, seed) * 2 - 1,
        w = Math.sqrt(1 - u * u),
        far = size * (0.25 + (great ? 1 : 0.85) * grain(i, 3, seed)) * swell,
        px1 = x + cos(a) * w * far + blowX,
        py1 = y + sin(a) * w * far + blowY,
        pz1 = z + u * far + rise,
        // (each folds over at its own pace, and some burn out sooner)
        q = Math.min(1, t * (0.8 + 0.9 * grain(i, 4, seed))),
        s = size * fine * (0.3 + 0.3 * grain(i, 5, seed)) * (0.45 + 0.75 * swell + 0.35 * t),
        spin = grain(i, 6, seed) * TAU + (grain(i, 7, seed) - 0.5) * 1.2 * age,
        burn = (1 - step(0.18, 0.62, q)) * Math.min(1, age * 14);
      // smoke: comes up as the fire dies, brown at first, then grey
      const thick = step(0.08, 0.35, q) * (1 - step(0.5, 1, q));
      if (thick > 0.01) smoke.add(px1, py1, pz1, s * 1.25, mix(0.42, 0.26, q), mix(0.24, 0.24, q), mix(0.13, 0.23, q), thick, CELL.smoke + (i & 3), spin, 1, 0.9);
      if (burn > 0.01) fire.add(px1, py1, pz1, s, 0.95, mix(0.5, 0.17, q * 1.5), mix(0.16, 0.03, q * 1.5), burn, CELL.ball + ((i + seed) & 3), spin, 1, 0.8);
    }
    if (!near) return;
    // sparks, long while they are fast
    const sparks = big ? 22 : 10;
    for (let i = 0; i < sparks; i++) {
      const q = age / (life * (0.25 + 0.45 * grain(i, 11, seed)));
      if (q >= 1) continue;
      const a = grain(i, 12, seed) * TAU,
        u = grain(i, 13, seed) * 2 - 1,
        w = Math.sqrt(1 - u * u),
        dx = cos(a) * w,
        dy = sin(a) * w,
        reach = size * (1 + 1.8 * grain(i, 14, seed)),
        far = reach * (1 - exp(-age * 2.4));
      if (air) {
        this.dropped(x + dx * far, y + dy * far, z + u * far, dx, dy, u, reach * 2.4 * exp(-age * 2.4), age, size * 0.02, 1.4 * (1 - q), 2 + 7 * (1 - q));
        continue;
      }
      fire.add(x + dx * far, y + dy * far, z + u * far, size * 0.02, 1, 0.6, 0.25, 1.4 * (1 - q), CELL.spark, 0, 2 + 7 * (1 - q), 0, 1, dx, dy, u);
    }
    if (!big) return;
    // plates, tumbling, that catch the fire's light
    for (let i = 0; i < 12; i++) {
      const a = grain(i, 21, seed) * TAU,
        u = grain(i, 22, seed) * 1.6 - 0.8,
        w = Math.sqrt(1 - u * u),
        far = size * (0.5 + 1.7 * grain(i, 23, seed)) * (1 - exp(-age * 1.1)),
        lit = 0.14 + 0.5 * exp(-age * 2.5),
        px1 = x + cos(a) * w * far,
        py1 = y + sin(a) * w * far,
        // (over a planet they fall, and lie where they land)
        pz1 = air ? Math.max(z + u * far - (air.pull * age * age) / 2, air.land.surfaceAt(px1, py1) + 0.4) : z + u * far;
      smoke.add(px1, py1, pz1, size * (0.02 + 0.045 * grain(i, 24, seed)), lit, lit * 0.8, lit * 0.65, 1 - step(0.75, 1, t), CELL.shard, a + age * (grain(i, 25, seed) - 0.5) * 7, 0.35 + 0.65 * Math.abs(cos(age * 3 + i)), 1);
    }
    if (age < 0.7 && size > 150) fire.add(x, y, z, size * (0.5 + 3 * (1 - (1 - age / 0.7) ** 2)), 0.6, 0.5, 0.42, 0.13 * (1 - age / 0.7) ** 2, CELL.ring, seed);
  }
  end() {
    this.smoke.end();
    this.fire.end();
    this.bolts.end();
    this.trails.end();
    this.shade?.end();
  }
}
