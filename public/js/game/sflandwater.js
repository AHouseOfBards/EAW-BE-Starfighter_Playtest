// The water of a Starfighter battle over a land map (sflandview.js), flown low over and seen from close by: it mirrors
// strongly across its surface and hardly straight down, where its bed shows and goes dark with depth; the sun glitters on
// it; small ripples run over its waves; and what it mirrors is drawn at the screen's own size every frame, craft too. The
// sheet itself, and the map's colours and waves for it, are the land game's (terrain.js buildWater). Lava, ice, and water
// a mod draws with its own effect stay as they are.
import * as THREE from 'three';
import { loadTexture } from '../dds.js';
import { lighting } from '../model.js';
import { SF_PREFS } from './sfprefs.js';
import { weatherOnWater } from './sfweatherview.js';

// How far from the eye, and how high over the water, a craft is mirrored (units).
const CRAFT_FAR = 1500,
  CRAFT_HIGH = 500;
// How much more of the mirror's picture is drawn than the water lies in, to each side and up and down (shares of it).
const RIM = [0.08, 0.14];
// How rough the water is, how much its smallest waves lean: on a still day, and how much more in the hardest weather.
const ROUGH = [0.05, 0.07];
const STILL = 2;
// How deep it is where it is all there: its edge fades out over this, and no more of it.
const EDGE = 5;

// (gpu/programs-sf.js has their twins for WebGPU: change both together)
const VERT = `
  attribute float depth;
  uniform mat4 mirror;
  varying vec3 vWorld; varying vec4 vMirror; varying float vDepth;
  void main() { vWorld = position; vDepth = depth; vMirror = mirror * vec4(position, 1.0); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const COMMON = `
  uniform vec3 fogTint; uniform vec2 fogRange; uniform float shore;
  varying vec3 vWorld; varying vec4 vMirror; varying float vDepth;
  float cover() {
    float haze = fogRange.y > 0.0 ? clamp((fogRange.y - distance(cameraPosition, vWorld)) / max(1.0, fogRange.y - fogRange.x), 0.0, 1.0) : 1.0;
    return smoothstep(0.0, 1.0, vDepth * ${(1 / EDGE).toFixed(3)}) * haze;
  }
  // (straight down hardly anything, and nearly all of it at a flat angle, less where it is rough: its waves turn their sides to
  // the eye, which mirror less than a sheet seen as low)
  float mirrored(float c, float rough) { return 0.02 + 0.98 * pow(1.0 - c, 5.0 - 11.0 * rough) / (1.0 + 22.7 * pow(rough, 1.5)); }
  float deep() { return 1.0 - exp(-max(vDepth, 0.0) * shore * 1.3); }`;
// what is under it: tinted, and darker the deeper it is
const BED = `
  uniform vec3 tint; uniform float rough;
  ${COMMON}
  void main() {
    float a = cover(), c = clamp(normalize(cameraPosition - vWorld).z, 0.0, 1.0);
    gl_FragColor = vec4(mix(vec3(1.0), mix(vec3(1.0), tint, 0.4 + 0.6 * deep()) * (1.0 - 0.93 * deep()) * (1.0 - mirrored(c, rough)), a), 1.0);
  }`;
// (weather: weatherOnWater's two numbers. storm, made of them: how much rain, snow and dust falls on it, 0 to 1 each, and how
// much rougher the wind makes it. dull: how much of what it mirrors is lost in the grey of the air. laps: whether waves break on
// its shore: not where STILL was added to how rough it is, as WebGPU's block has no room for one more number)
const TOP = `
  uniform sampler2D bump, glass, own; uniform vec3 sheen, body, sunDir, sunColor; uniform vec4 wave; uniform vec2 seen, weather; uniform mat4 mirror; uniform float time; uniform vec3 ambient, fillColor;
  vec4 storm; float dull, laps;
  ${COMMON}
  float some(vec2 p) { return fract(sin(dot(mod(p, 289.0), vec2(12.9898, 78.233))) * 43758.5453); }
  // What falls on it, near the eye: the slope of the rings drops make (x, y), and the light on such a ring, on a drop's
  // splash or on a flake before it melts (z). (Under an even grey sky the slope alone does not show, and the side of a ring far from the eye is the brighter. toward: the way to the eye.)
  vec3 falls(vec2 p, vec2 toward) {
    vec3 all = vec3(0.0);
    for (float i = 0.0; i < 3.0; i += 1.0) {
      vec2 q = p / (mix(1.8, 2.6, step(0.001, storm.y)) + 1.2 * i) + i * 17.3, cell = floor(q);
      float clock = time * mix(1.5, 0.6, step(0.001, storm.y)) + some(cell + i * 31.0) * 40.0, life = fract(clock), turn = mod(floor(clock), 97.0);
      vec2 to = q - cell - 0.32 - 0.36 * vec2(some(cell + turn), some(cell.yx + turn + 53.0));
      float r = length(to), k = (r - life * 0.29) / 0.03;
      all.xy -= to / max(r, 0.001) * k * exp(-k * k) * 2.3 * (1.0 - life) * storm.x;
      all.z += storm.x * ((1.0 - smoothstep(0.0, 0.2, life)) * (1.0 - smoothstep(0.015, 0.06, r)) + 0.8 * (1.0 - life) * (1.0 - life) * exp(-k * k) * (0.6 - 0.4 * dot(to, toward) / max(r, 0.001))) + storm.y * (1.0 - life) * (1.0 - smoothstep(0.02, 0.05, r));
    }
    return all;
  }
  vec2 slide(vec4 r, float aside) { return vec2((vWorld.x * cos(r.y) + vWorld.y * sin(r.y)) / r.x + r.z * cos(r.w + aside) * time, vWorld.y * cos(r.y) / r.x + r.z * sin(r.w + aside) * time); }
  // What it mirrors where it leans by lean, as light from about as far off as the water is. A lean towards the eye or away moves
  // that far more than one to the side does, so ripples draw things out up and down. (Past the picture's edge it is read
  // back inwards: its last dots would be drawn out into streaks.)
  vec3 mirrorAt(vec3 eye, vec2 lean, float reach) {
    vec3 way = reflect(-eye, normalize(vec3(lean, 1.0)));
    way.z = abs(way.z);
    vec4 p = vMirror + mirror * vec4((way - vec3(-eye.xy, eye.z)) * reach, 0.0);
    vec2 low = vec2(floor(seen.x / 4096.0), mod(seen.x, 4096.0)) / 2048.0, high = vec2(floor(seen.y / 4096.0), mod(seen.y, 4096.0)) / 2048.0;
    return texture2D(glass, high - abs(high - low - abs(p.xy / max(p.w, 0.01) - low))).rgb;
  }
  void main() {
    laps = step(weather.y, 1.5);
    storm = vec4(vec3(lessThan(abs(floor(weather.x) - vec3(0.0, 1.0, 2.0)), vec3(0.5))) * fract(weather.x), weather.y - 2.0 * (1.0 - laps));
    dull = dot(storm.xyz, vec3(0.38, 0.55, 0.55));
    vec3 eye = cameraPosition - vWorld; float far = length(eye); eye /= far;
    vec4 fine = vec4(wave.x * 0.21, wave.y + 0.9, wave.z * 2.3, wave.w + 0.5);
    vec2 d = (texture2D(bump, slide(wave, -0.7853982)).xy - 0.5) * 2.0 + (texture2D(bump, slide(wave, 0.7853982)).xy - 0.5) * 2.0;
    vec2 f = (texture2D(bump, slide(fine, -1.1)).xy - 0.5) * 2.0 + (texture2D(bump, slide(fine, 0.8)).xy - 0.5) * 2.0;
    float small = 1.0 / (1.0 + far * far / 810000.0), close = 1.0 - smoothstep(70.0, 230.0, far), rough = ${ROUGH[0]} + ${ROUGH[1]} * storm.w;
    f *= (1.0 + 1.3 * storm.w) * small;
    vec3 hit = close > 0.0 && storm.x + storm.y > 0.0 ? falls(vWorld.xy, eye.xy / max(length(eye.xy), 0.001)) * close : vec3(0.0);
    vec3 n = normalize(vec3(d * (0.09 + 0.05 * storm.w) + f * 0.13 + hit.xy * 0.3, 1.0));
    float F = mirrored(clamp(dot(n, eye), 0.0, 1.0), rough);
    // (what is too small to see there blurs it, up and down: the more the further off, and the rougher it is)
    vec2 lean = (d * 0.35 + f * 0.65) * rough + hit.xy * 0.2, along = eye.xy / max(length(eye.xy), 0.001) * rough * (1.4 - small);
    float reach = 60.0 + 0.6 * far;
    vec3 r = mirrorAt(eye, lean, reach) * 0.3 + (mirrorAt(eye, lean + along * 0.5, reach) + mirrorAt(eye, lean - along * 0.5, reach)) * 0.22 + (mirrorAt(eye, lean + along, reach) + mirrorAt(eye, lean - along, reach)) * 0.13;
    float h = max(dot(n, normalize(eye + sunDir)), 0.0);
    // (the sun is not on the water where a hill it mirrors stands before it)
    float open = smoothstep(0.12, 0.45, dot(r, vec3(0.333)));
    vec3 glare = sunColor * (pow(h, 900.0) * 2.2 + pow(h, 120.0) * 0.16) * open * (1.0 - 0.8 * dull);
    r = mix(r, fogTint * 0.8, dull) * (1.0 - 0.3 * storm.y);
    // (thin foam where it laps at the land, broken up, coming and going: how far out by how flat its shore is)
    float side = vDepth / clamp(length(vec2(dFdx(vDepth), dFdy(vDepth))) / max(length(vec2(length(dFdx(vWorld)), length(dFdy(vWorld)))), 0.0001), 0.1, 0.8);
    float lump = texture2D(bump, vWorld.xy / 130.0).x, froth = texture2D(bump, vWorld.xy / 23.0 + vec2(time * 0.011, -time * 0.008)).x + 0.5 * texture2D(bump, vWorld.yx / 9.0 - vec2(time * 0.017, time * 0.012)).y;
    float lap = side - 4.0 - (lump - 0.5) * 22.0 - 3.0 * sin(time * 0.55 + lump * 14.0);
    float white = smoothstep(-3.5, 0.5, lap) * (1.0 - smoothstep(0.5, 7.0, lap)) * smoothstep(0.7, 0.92, froth) * (1.0 - smoothstep(700.0, 2400.0, far)) * laps;
    vec3 deepest = mix(body * texture2D(own, slide(vec4(wave.x * 6.0, wave.yzw), 0.0)).rgb * (1.0 - 0.35 * storm.y), fogTint * 0.4, 0.6 * storm.z) * deep();
    // (dust lies on it in drifts)
    vec3 lies = fogTint * 0.1 * storm.z * smoothstep(0.15, 0.95, lump);
    gl_FragColor = vec4(((ambient + fillColor + sunColor * 0.6) * (0.4 * white + 0.55 * hit.z) + r * sheen * F + deepest * (1.0 - F) + lies + glare) * cover(), 1.0);
  }`;

// The scene mirrored in the water at height `level`, for a camera over it.
class Mirror {
  constructor(level) {
    this.level = level;
    // (with a depth picture of its own, or WebGPU draws it with its depth turned about, which leaves out the near plane laid
    // along the water below: the lake's bed was mirrored too, in dark bands and slivers)
    this.target = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true, depthTexture: new THREE.DepthTexture(4, 4) });
    this.target.texture.minFilter = this.target.texture.magFilter = THREE.LinearFilter;
    this.target.texture.colorSpace = THREE.NoColorSpace;
    this.eye = new THREE.PerspectiveCamera();
    this.matrix = new THREE.Matrix4();
    // The part of the picture that is drawn: its low corner and its high one, each as one number, x * 4096 + y in 2048ths of the
    // picture. (Four numbers do not fit into the water's block for WebGPU.)
    this.seen = new THREE.Vector2(0, 2048 * 4097);
  }

  // `sheets`: the boxes of the water in sight. Only that part of the picture is drawn which they look into.
  draw(renderer, camera, half, skyFar, sheets, draw) {
    const { eye, level, target } = this,
      p = eye.projectionMatrix;
    renderer.getDrawingBufferSize(_size);
    // (its ripples blur what it mirrors: finer than this was not seen)
    const share = half ? 0.5 : 0.7,
      w = Math.max(4, Math.round(_size.x * share)),
      h = Math.max(4, Math.round(_size.y * share));
    if (target.width !== w || target.height !== h) target.setSize(w, h);
    // the camera's place, way and up, turned over in the water
    _at.setFromMatrixPosition(camera.matrixWorld);
    _look.set(0, 0, -1).transformDirection(camera.matrixWorld).add(_at);
    eye.up.set(0, 1, 0).transformDirection(camera.matrixWorld);
    eye.up.z *= -1;
    eye.position.set(_at.x, _at.y, 2 * level - _at.z);
    eye.lookAt(_look.x, _look.y, 2 * level - _look.z);
    eye.far = camera.far;
    eye.updateMatrixWorld();
    wider(p.copy(camera.projectionMatrix), half);
    // (the sky's dome can stand further off than the camera sees)
    const sky = (eye.userData.plain ??= new THREE.Matrix4()).copy(p),
      s = sky.elements,
      far = Math.max(camera.far, skyFar + _at.length()),
      close = s[14] / (s[10] - 1);
    s[10] = -(far + close) / (far - close);
    s[14] = (-2 * far * close) / (far - close);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(p).multiply(eye.matrixWorldInverse);
    // (its near plane laid along the water, so nothing under it is drawn)
    _plane.setFromNormalAndCoplanarPoint(_up, _at.set(0, 0, level)).applyMatrix4(eye.matrixWorldInverse);
    const e = p.elements;
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    _q.set((Math.sign(_clip.x) + e[8]) / e[0], (Math.sign(_clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    _clip.multiplyScalar(2 / _clip.dot(_q));
    e[2] = _clip.x;
    e[6] = _clip.y;
    // (no lower than the water)
    e[10] = _clip.z + 1 + 0.00002;
    e[14] = _clip.w;
    const part = this.partOf(sheets, w, h);
    // (half a dot inside it, or what lies beside it runs in)
    const [x, y] = [w, h].map((n, c) => Math.ceil(((part[c] + 0.5) / n) * 2048)),
      [right, top] = [w, h].map((n, c) => Math.floor(((part[c] + part[c + 2] - 0.5) / n) * 2048));
    this.seen.set(x * 4096 + y, right * 4096 + top);
    crop(p, part, w, h);
    crop(sky, part, w, h);
    target.viewport.set(...part);
    eye.projectionMatrixInverse.copy(p).invert();
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    renderer.state.buffers.depth.setMask(true);
    renderer.clear();
    draw(eye);
    renderer.setRenderTarget(was);
  }

  // Which dots of the mirror's `w` by `h` the water within `sheets` takes its colours from: [x, y, wide, high].
  partOf(sheets, w, h) {
    const e = this.matrix.elements,
      lo = [1, 1],
      hi = [0, 0];
    for (const b of sheets) {
      // (its four corners as the mirror has them, cut off where they come too near the eye)
      const at = [
        [b.min.x, b.min.y],
        [b.max.x, b.min.y],
        [b.max.x, b.max.y],
        [b.min.x, b.max.y]
      ].map(([x, y]) => [0, 1, 3].map(k => e[k] * x + e[k + 4] * y + e[k + 8] * this.level + e[k + 12]));
      at.forEach((a, i) => {
        const q = at[(i + 1) % 4],
          ends = a[2] > 1 ? [a] : [];
        if (a[2] > 1 !== q[2] > 1) {
          const k = (1 - a[2]) / (q[2] - a[2]);
          ends.push(a.map((v, c) => v + (q[c] - v) * k));
        }
        for (const v of ends)
          for (let c = 0; c < 2; c++) {
            lo[c] = Math.min(lo[c], v[c] / v[2]);
            hi[c] = Math.max(hi[c], v[c] / v[2]);
          }
      });
    }
    // (and a little more, as its waves bend what it shows)
    const [x0, y0] = [w, h].map((n, c) => Math.max(0, Math.floor((lo[c] - RIM[c]) * n))),
      [x1, y1] = [w, h].map((n, c) => Math.min(n, Math.ceil((hi[c] + RIM[c]) * n)));
    return [x0, y0, Math.max(4, x1 - x0), Math.max(4, y1 - y0)];
  }
}

// Makes projection `p` see a little more on every side, which waves at the picture's edge mirror. With `half` of its frames
// drawn, more: a view that turns has gone on by the next one.
function wider(p, half) {
  for (let k = 0; k < 4; k++) for (let c = 0; c < 2; c++) p.elements[k * 4 + c] /= half ? 1.18 : 1.06;
  return p;
}

// Makes projection `p` that of its part [x, y, wide, high] of `w` by `h` dots.
function crop(p, [x, y, wide, high], w, h) {
  const e = p.elements,
    cut = [
      [w / wide, (w - 2 * x - wide) / wide],
      [h / high, (h - 2 * y - high) / high]
    ];
  for (let k = 0; k < 4; k++) cut.forEach(([much, off], c) => (e[k * 4 + c] = e[k * 4 + c] * much + e[k * 4 + 3] * off));
}

const _size = new THREE.Vector2(),
  _at = new THREE.Vector3(),
  _look = new THREE.Vector3(),
  _up = new THREE.Vector3(0, 0, 1),
  _plane = new THREE.Plane(),
  _clip = new THREE.Vector4(),
  _q = new THREE.Vector4(),
  _pv = new THREE.Matrix4(),
  _frustum = new THREE.Frustum();

// The water sheet cut into pieces, so what is out of sight is neither drawn nor mirrored for.
const PIECE = 2400;
function pieces(geo) {
  const P = geo.attributes.position.array,
    D = geo.attributes.depth.array,
    by = new Map();
  for (let i = 0; i < D.length; i += 6) {
    const key = `${Math.floor(P[i * 3] / PIECE)}|${Math.floor(P[i * 3 + 1] / PIECE)}`;
    let q = by.get(key);
    if (!q) by.set(key, (q = []));
    q.push(i);
  }
  return [...by.values()].map(q => {
    const pos = new Float32Array(q.length * 18),
      depth = new Float32Array(q.length * 6);
    q.forEach((i, k) => {
      pos.set(P.subarray(i * 3, i * 3 + 18), k * 18);
      depth.set(D.subarray(i, i + 6), k * 6);
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return g;
  });
}

const WAVES = 'W_WaterBump00.tga',
  BLUE = 'w_water_fallback_blue.tga';
// The picture of the waves for a map that names `textures` for its water. (Where the first is none, all its water was as flat as
// a mirror, and its foam an unbroken line along the shore: a made map can name pictures no game has.)
export const wavesOf = textures => (/bump/i.test(textures[0]) ? textures[0].replace(/(\.\w+)?$/, m => m || '.tga') : WAVES);
// The picture `name`, or `spare` once it shows that the game has none of that name.
export const pictureOr = (name, spare) => {
  const u = { value: loadTexture(name) };
  u.value.userData.ready?.then(t => { if (t.userData.missing) u.value = loadTexture(spare); });
  return u;
};

// Our water in place of `sheet` (terrain.js buildWater's, laid over the battle's ground), or `sheet` itself where it is
// not plain water. `units(eye)`: the battle's craft now that it can mirror for a camera at `eye`. `clock()`: the battle's
// time for the weather (weatherTime).
export function landWater(sheet, land, units, clock) {
  const plain = sheet?.children.find(o => o.material?.uniforms?.over && o.material.uniforms.ripple);
  if (!plain) {
    // (ice has its own mirror, which the land game calls without the sky's reach)
    const own = sheet?.userData.mirror;
    if (own) sheet.userData.mirror = (renderer, camera, skyFar, draw) => own(renderer, camera, draw);
    return sheet;
  }
  const U = plain.material.uniforms,
    tint = new THREE.Vector3(...land.source.terrain.water.tint),
    // (many maps name the picture of the waves there, whose colours are slopes and no colour of water)
    named = land.source.terrain.water.textures[1],
    own = named && !/bump/i.test(named) ? named : BLUE,
    mirror = new Mirror(land.water),
    time = { value: 0 },
    light = lighting.ambient.value.clone().add(lighting.fillColor.value),
    sun = lighting.sunColor.value,
    lit = new THREE.Vector3(light.r + sun.r * 0.4, light.g + sun.g * 0.4, light.b + sun.b * 0.4),
    still = land.made?.brook ? STILL : 0,
    // (nothing at the very edge, whatever the map asks for: it would end in a line)
    shared = { time, mirror: { value: mirror.matrix }, shore: { value: U.shore.value.x }, fogTint: lighting.fogTint, fogRange: lighting.fogRange },
    make = (name, fragmentShader, uniforms, blendSrc, blendDst) =>
      new THREE.ShaderMaterial({ name, vertexShader: VERT, fragmentShader, uniforms: { ...shared, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc, blendDst }),
    bed = make('sfWaterBed', BED, { tint: { value: tint }, rough: { value: ROUGH[0] } }, THREE.ZeroFactor, THREE.SrcColorFactor),
    top = make(
      'sfWaterTop',
      TOP,
      {
        bump: pictureOr(wavesOf(land.source.terrain.water.textures), WAVES),
        // (the map's own picture of its water, for its colour)
        own: pictureOr(/\.\w+$/.test(own) ? own : own + '.tga', BLUE),
        glass: { value: mirror.target.texture },
        // (what it mirrors keeps its own colours, but for a little of the water's)
        sheen: { value: tint.clone().lerp(new THREE.Vector3(1, 1, 1), 0.65) },
        // (its own colour, deep down, as the light has it: water takes red away first)
        body: { value: tint.clone().multiply(lit).multiply(new THREE.Vector3(0.52, 0.86, 1.03)) },
        sunDir: lighting.sunDir,
        sunColor: lighting.sunColor,
        wave: U.ripple,
        seen: { value: mirror.seen },
        // (a lake of our own maps lies still in its wood: nothing breaks on its shore)
        weather: { value: new THREE.Vector2(0, still) },
        ambient: lighting.ambient,
        fillColor: lighting.fillColor
      },
      THREE.OneFactor,
      THREE.OneFactor
    ),
    group = new THREE.Group();
  for (const g of pieces(plain.geometry))
    [bed, top].forEach((m, k) => {
      const o = new THREE.Mesh(g, m);
      o.renderOrder = 1 + k * 0.1;
      o.matrixAutoUpdate = false;
      group.add(o);
    });
  sheet.traverse(o => o.geometry?.dispose());
  let turn = 0;
  group.userData.tick = dt => {
    time.value = (time.value + dt) % 36000;
    if (land.weather) {
      const { value } = top.uniforms.weather;
      weatherOnWater(land, clock(), value);
      bed.uniforms.rough.value = ROUGH[0] + ROUGH[1] * value.y;
      value.y += still;
    }
  };
  // `draw(eye, craft)`: draws the scene, and those craft, for the mirrored camera
  group.userData.mirror = (renderer, camera, skyFar, draw) => {
    if (camera.matrixWorld.elements[14] <= land.water) return;
    _frustum.setFromProjectionMatrix(wider(_pv.copy(camera.projectionMatrix), !(SF_PREFS.water > 0)).multiply(camera.matrixWorldInverse));
    const sheets = [...new Set(group.children.map(o => o.geometry.boundingBox))].filter(b => _frustum.intersectsBox(b));
    if (!sheets.length) {
      turn = 0;
      return;
    }
    const full = SF_PREFS.water > 0;
    if (!full && turn++ & 1) return;
    const e = camera.matrixWorld.elements,
      craft = full ? units({ x: e[12], y: e[13] }).filter(u => u.isFighter && !u.dead && u.obj && u.z < land.water + CRAFT_HIGH && Math.hypot(u.x - e[12], u.y - e[13]) < CRAFT_FAR) : [];
    group.visible = false;
    mirror.draw(renderer, camera, !full, skyFar, sheets, eye => draw(eye, craft));
    group.visible = true;
  };
  group.userData.dispose = () => mirror.target.dispose();
  return group;
}
