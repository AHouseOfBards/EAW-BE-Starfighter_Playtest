// The sky of a battle over a land map, and the colour of the haze its far ground goes to. A map's sky is a dome with a
// small picture of its colours and, over that, a small picture of clouds laid many times round it: made for a camera that
// looks down. Seen from a cockpit the clouds were white patches with hard edges, burnt out where the two pictures added up,
// and the sky met the far ground in a line, as the haze had a colour of its own. Here
//   the colours are the map's own picture's, turned so that its warm side is where the sun is;
//   the clouds have the map's own colours, amount and drift, their large shapes from its picture and the rest from numbers,
//   lie flat over the land, and are lit from the sun's side;
//   the sun is where the map's light comes from;
//   the haze is the sky's own colour low down, warmer toward the sun: the ground (sflandtex.js) and the grass
//   (sflandtufts.js) go to the same.
// A sky that is one whole painted picture (many mods') is left as it is, but for the haze at its foot.
import * as THREE from 'three';
import { lighting, loadModel } from '../model.js';
import { loadALO } from '../alo.js';
import { loadDDS, loadTexture } from '../dds.js';
import { decodeDXT } from '../ddsdecode.js';
import { landModelOf } from './sfland.js';
import { hazeSun, work } from './sflandtex.js';
import { SF_PREFS } from './sfprefs.js';

const DEG = Math.PI / 180;
const clamp = THREE.MathUtils.clamp;
const PUFFS = 512; // (dots to a side of the clouds' shapes)

const VERT = `
  varying vec2 vUv; varying vec3 vDir;
  void main() { vUv = uv; vDir = (modelMatrix * vec4(position, 1.0)).xyz - cameraPosition; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
// (gpu/programs-sf.js has its twin: change both together)
const FRAG = `
  uniform sampler2D map, cover, puffs; uniform vec4 look, range, over; uniform vec3 bright, dye, fogTint, hazeSun, sunDir, sunColor; uniform vec2 depths; uniform vec4 deepHaze;
  varying vec2 vUv; varying vec3 vDir;
  // How thick the clouds are at q, whose steps from dot to dot are gx and gy: their heaps, and what is finer.
  float heaps(vec2 q, vec2 gx, vec2 gy) {
    vec4 b = textureGrad(cover, q * 0.16 + over.xy, gx * 0.16, gy * 0.16);
    float big = clamp((mix(dot(b.rgb, vec3(0.3, 0.59, 0.11)), b.a, range.z) - range.x) * range.y, 0.0, 1.0);
    return big * 0.5 + textureGrad(puffs, q * 0.21 + over.xy * 1.3 + vec2(0.3, 0.0), gx * 0.21, gy * 0.21).r * 0.5 + range.w;
  }
  float wisps(vec2 q, vec2 gx, vec2 gy) {
    return (textureGrad(puffs, q * 0.7 + over.xy * 4.4, gx * 0.7, gy * 0.7).g - 0.5) * 0.24 + (textureGrad(puffs, q.yx * 1.9 + over.yx * 11.9, gx.yx * 1.9, gy.yx * 1.9).r - 0.5) * 0.1;
  }
  void main() {
    vec3 d = normalize(vDir); float z = max(d.z, 0.0);
    vec2 p = d.xy / (z + 0.09), gx = dFdx(p), gy = dFdy(p), mx = dFdx(vUv), my = dFdy(vUv);
    float side = clamp(dot(d.xy, sunDir.xy) / max(length(d.xy) * length(sunDir.xy), 0.0001), 0.0, 1.0);
    vec3 col = fogTint + hazeSun * side * side * side;
    // (half of what is drawn is behind the ground: nothing but haze there)
    if (d.z > 0.0) {
    col = textureGrad(map, vUv, mx, my).rgb * (look.x < 0.5 ? 0.95 : 1.0);
    float toSun = clamp(dot(d, sunDir), 0.0, 1.0), power = look.y, warmth = toSun * toSun * toSun * toSun * toSun;
    vec3 warm = sunColor / max(max(sunColor.r, max(sunColor.g, sunColor.b)), 0.01);
    if (look.x < 1.5) col += warm * power * (warmth * 0.1 + pow(toSun, 60.0) * 0.22 + smoothstep(0.99965, 0.99985, toSun) * 1.2);
    if (look.x < 0.5) {
      float h = heaps(p, gx, gy), s = h + wisps(p, gx, gy), t = heaps(p + sunDir.xy / max(length(sunDir.xy), 0.01) * 0.22, gx, gy), thick = smoothstep(0.6, 1.1, s);
      float lit = clamp(0.85 + (h - t) * 2.2 + (s - h) * 0.8 - thick * 0.5, 0.0, 1.0);
      vec3 cloud = bright * mix(vec3(0.66, 0.7, 0.77), vec3(1.0), lit) + warm * warmth * 0.14 * (1.0 - thick) * power;
      vec3 made = mix(col, cloud, smoothstep(0.42, 0.86, s) * smoothstep(0.02, 0.36, z) * 0.8);
      // (a sun low in pale haze under a warm sky: as the game has it, its clouds only finer)
      if (look.w > 0.0) {
        vec4 c = textureGrad(cover, vec2(vUv.x * look.z + over.z, vUv.y * look.z), mx * look.z, my * look.z);
        vec3 game = textureGrad(map, vUv, mx, my).rgb + c.rgb * c.a * 0.35;
        made = mix(made, game * (1.0 + (s - h) * 0.4 * smoothstep(0.05, 0.4, z)) + warm * pow(toSun, 60.0) * 0.12 * power, look.w);
      }
      col = made;
    } else if (look.x < 1.5) {
      vec4 c = textureGrad(cover, vUv * look.z, mx * look.z, my * look.z);
      // (stars go in a sky that is light, and low down: over orange dust they were grain on the picture)
      float dark = look.w > 0.5 ? (1.0 - smoothstep(0.08, 0.4, dot(col, vec3(0.3, 0.59, 0.11)))) * smoothstep(0.04, 0.35, z) : 1.0;
      col += c.rgb * c.a * look.w * dark;
    }
    col *= dye;
    // (nothing burns out. The haze stays as the ground has it: where it is white the far ground ended in a line under the sky)
    float low = look.x < 0.5 ? look.w : 0.0;
    col = mix(col, 1.0 - 0.2 * exp(4.0 - col * 5.0), step(0.8, col) * (1.0 - low));
    col = mix(col, fogTint + hazeSun * side * side * side, mix(exp(-max(0.0, z - 0.04) * 6.5) * (1.0 - smoothstep(0.25, 0.5, z)), 1.0 - smoothstep(-0.02, 0.2, z), low));
    }
    // (from the bottom of a deep city the sky low down, at the end of a street, is lost in the haze of its depths. No higher
    // than the walls there stand in it: over their tops it would lie as a dark bar)
    col = mix(col, deepHaze.rgb, deepHaze.a * smoothstep(0.4, 0.8, (depths.x - cameraPosition.z) * depths.y) * (1.0 - smoothstep(0.03, 0.15, d.z)));
    // (a grain too fine to see, where the colours change so slowly that they showed in steps)
    col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    gl_FragColor = vec4(col, 1.0);
  }`;

// ---- what a picture is like

const lum = (r, g, b) => 0.3 * r + 0.59 * g + 0.11 * b;
// The picture in file `name` as { px, w, h }, 0 to 255, no larger than it need be to be measured; null if it cannot be read.
export async function dotsOf(name) {
  const dds = name ? await loadDDS(name, true).catch(() => null) : null,
    mips = (dds?.mipmaps || []).filter(m => m.data?.length);
  if (!mips.length) return null;
  const m = mips.find(q => q.width <= 256) || mips[mips.length - 1],
    kind = !dds.compressed ? 0 : { [THREE.RGBA_S3TC_DXT1_Format]: 1, [THREE.RGBA_S3TC_DXT3_Format]: 3, [THREE.RGBA_S3TC_DXT5_Format]: 5 }[dds.format];
  if (kind === undefined) return null;
  return { px: kind ? decodeDXT(m.data, m.width, m.height, kind) : m.data, w: m.width, h: m.height };
}
// How the clouds of picture `c` lie: from where on there is some (`lo`), over how much more it is all cloud, whether its
// alpha says so or how light it is, and the colour they have in the light. Stars are no clouds.
function cloudsOf({ px }) {
  const n = px.length >> 2,
    light = new Float32Array(n);
  let sum = 0,
    all = 0,
    sq = 0;
  for (let i = 0; i < n; i++) {
    const a = px[i * 4 + 3] / 255;
    light[i] = lum(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) / 255;
    sum += a;
    sq += a * a;
    all += light[i];
  }
  const cut = Math.sqrt(Math.max(0, sq / n - (sum / n) ** 2)) > 0.05,
    v = cut ? Float32Array.from(light, (_, i) => px[i * 4 + 3] / 255) : light,
    s = v.slice().sort(),
    at = k => s[Math.min(n - 1, Math.floor(n * k))],
    lo = at(0.04),
    top = [0, 0, 0];
  let m = 0;
  for (let i = 0; i < n; i++)
    if (v[i] >= at(0.8)) {
      m++;
      for (let k = 0; k < 3; k++) top[k] += px[i * 4 + k] / 255;
    }
  return { stars: all / n < 0.08 && at(0.9) < 0.12 && s[n - 1] > 0.5, cut, lo, more: Math.max(0.02, at(0.97) - lo), top: top.map(x => x / m) };
}
// The colours picture `p` has on dome `geo`, as it is turned by `m`, between `lo` and `hi` of up (low down, or as said):
// [{ r, g, b, way (which way that is) }].
function rimOf(p, geo, m, lo = -0.02, hi = 0.16) {
  const at = geo.attributes.position,
    uv = geo.attributes.uv,
    v = new THREE.Vector3(),
    out = [];
  if (!uv) return out;
  for (let i = 0; i < at.count; i++) {
    v.fromBufferAttribute(at, i).applyMatrix4(m);
    const up = v.z / (v.length() || 1);
    if (up < lo || up > hi) continue;
    const wrap = (x, n) => Math.min(n - 1, Math.floor((x - Math.floor(x)) * n)),
      o = (wrap(uv.getY(i), p.h) * p.w + wrap(uv.getX(i), p.w)) * 4;
    out.push({ r: p.px[o] / 255, g: p.px[o + 1] / 255, b: p.px[o + 2] / 255, way: Math.atan2(v.y, v.x) });
  }
  return out;
}
function overOf(p, geo, m) {
  const all = rimOf(p, geo, m, 0.35, 1.01);
  return all.length ? ['r', 'g', 'b'].map(k => all.reduce((s, q) => s + q[k], 0) / all.length) : null;
}
const middle = list => list.sort((a, b) => a - b)[list.length >> 1];

let shapes = null;
// The clouds' shapes, made once: heaps in its red, finer wisps in its green.
function puffs() {
  shapes ||= work('sky', { n: PUFFS });
  return shapes.then(made => {
    const tex = new THREE.DataTexture(made?.data || new Uint8Array(4).fill(128), made ? PUFFS : 1, made ? PUFFS : 1, THREE.RGBAFormat);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
  });
}

// Puts the sky of `map` behind the renderer's scene and gives the haze its colour. `ticks` takes what moves in it.
// Returns { ready (once its clouds are there), above (its colour overhead), free }.
// `cloudy`: how cloudy the battle is, 0 to 1 (sfclouds.js cloudiness).
// `given`: { haze, warm }, for a map that says itself what its haze is and what more of it there is toward the sun.
export async function landSky(renderer, map, ticks, given = null, cloudy = 0.5) {
  const env = map.environment,
    dye = env?.dye || [1, 1, 1],
    own = env?.dye && lighting.fogTint.value.clone(),
    mine = [];
  let ready = null,
    above = lighting.fogTint.value.toArray();
  hazeSun.value.setRGB(0, 0, 0);
  lighting.hazeWarm.value.setRGB(0, 0, 0);
  for (const type of env?.landSkies || []) {
    const file = landModelOf(type, map),
      inst = await loadModel(file).catch(() => null);
    if (!inst) continue;
    inst.root.scale.setScalar(type.num('Scale_Factor', 1));
    const [ax, az] = env.skyAngles?.[type.name.toUpperCase()] || [0, 0];
    inst.root.quaternion.setFromEuler(new THREE.Euler(ax * DEG, 0, az * DEG, 'ZYX')).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
    inst.root.updateMatrixWorld(true);
    const data = await loadALO(file).catch(() => null),
      // (some mods' are drawn as a starfield, which the land's haze would hide)
      domes = new Map((data?.meshes || []).filter(m => /skydome|starfield/i.test(m.subs[0]?.material.shader || '')).map(m => [m.name.toUpperCase(), { ...m.subs[0].material.params, made: /skydome/i.test(m.subs[0].material.shader) }]));
    const parts = [];
    for (const [name, node] of inst.meshByName) node.traverse(o => o.isMesh && parts.push([o, domes.get(name)]));
    const main = parts.find(([, p]) => p?.made) || parts.find(([, p]) => p);
    let clouds = null,
      dusk = 0;
    if (main) {
      const [dome, params] = main,
        [picture, cover] = await Promise.all([dotsOf(params.BaseTexture), params.made ? dotsOf(params.CloudTexture) : null]);
      clouds = cover && cloudsOf(cover);
      if (picture) above = overOf(picture, dome.geometry, dome.matrixWorld) || above;
      if (picture) dusk = hazeOf(rimOf(picture, dome.geometry, dome.matrixWorld), inst.root, params.made);
      // (a map with a `dye`, sfland.js AIR: its sky has other colours than its picture, and its haze is as it is said there)
      if (own) {
        above = above.map((v, k) => v * dye[k]);
        lighting.fogTint.value.copy(own);
        hazeSun.value.setRGB(0, 0, 0);
      }
    }
    const heaps = clouds && !clouds.stars;
    for (const [o, params] of parts) {
      if (params) {
        o.material = skyOf(params, clouds, heaps, dusk, ticks, dye, cloudy);
        const { puffs: slot } = o.material.uniforms;
        if (heaps && params.made) ready = puffs().then(tex => mine.push((slot.value = tex)));
        mine.push(o.material);
      } else {
        const src = o.material;
        o.material = src.clone();
        if (src.uniforms?.map) o.material.uniforms.map.value = src.uniforms.map.value;
        o.material.depthTest = o.material.depthWrite = false;
        // (the sun is drawn where the light comes from)
        if (main?.[1].made && /sun/i.test(o.name + o.parent?.name)) o.visible = false;
      }
      o.frustumCulled = false;
      o.updateWorldMatrix(true, false);
      if (o.geometry) {
        o.geometry.computeBoundingSphere();
        const b = o.geometry.boundingSphere;
        renderer.skyFar = Math.max(renderer.skyFar || 0, (b.center.clone().applyMatrix4(o.matrixWorld).length() + b.radius * o.matrixWorld.getMaxScaleOnAxis()) * 1.05);
      }
    }
    if (given) {
      lighting.fogTint.value.setRGB(...given.haze);
      hazeSun.value.setRGB(...given.warm);
      lighting.hazeWarm.value.setRGB(...given.warm);
    }
    renderer.bgScene.add(inst.root);
    renderer.skydomes.push(inst);
    break;
  }
  return { ready, above, free: () => mine.forEach(x => x.dispose()) };
}

// What is lighter than 0.9 glows (post.js BRIGHT), all of it at once: haze that came to that light on its way to the sun had
// a white block with a hard edge in it. It stays under this.
const GLOWS = 0.88,
  lit = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
// The haze: the sky's colour low down (`rim`) with some of the map's own fog's in it, and what is warmer toward the sun. A
// made sky (`made`) is turned by `root` so that its warm side is there. Returns how far it is dusk (0 to 1).
function hazeOf(rim, root, made) {
  if (rim.length < 8) return 0;
  const own = lighting.fogTint.value,
    sun = lighting.sunDir.value,
    c = new THREE.Color(...['r', 'g', 'b'].map(k => middle(rim.map(q => q[k])))),
    // (by night the map's own fog has nearly all its colour: the sky's picture is hardly more than black)
    day = THREE.MathUtils.smoothstep(lum(c.r, c.g, c.b), 0.04, 0.2),
    // (a map whose fog is blue under a sky of another colour keeps most of it: its far hills were lost in white)
    blue = clamp((own.b - own.r) * 9, 0, 1) * clamp((own.b - own.r - c.b + c.r) * 9, 0, 1),
    // (how far the sun is low in pale haze under a warm sky: that haze is the light there)
    dusk = made ? day * THREE.MathUtils.smoothstep(c.r - c.b - own.r + own.b, 0.1, 0.25) * THREE.MathUtils.smoothstep(lum(own.r, own.g, own.b), 0.5, 0.7) : 0,
    share = clamp(0.55 + (lum(c.r, c.g, c.b) - lum(own.r, own.g, own.b)) * 1.5, 0.45, 0.85) * (0.15 + 0.85 * day) * (1 - 0.9 * blue) * (1 - dusk);
  let x = 0,
    y = 0;
  for (const q of rim) {
    x += ((q.r - q.b) * Math.cos(q.way)) / rim.length;
    y += ((q.r - q.b) * Math.sin(q.way)) / rim.length;
  }
  if (made && Math.hypot(x, y) > 0.03) root.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.atan2(sun.y, sun.x) - Math.atan2(y, x)));
  root.updateMatrixWorld(true);
  own.lerp(c, share);
  // (what is far off is paler than the sky over it, and bluer: but not under a sky of dust)
  if (made) {
    const l = lum(own.r, own.g, own.b);
    own.lerp(new THREE.Color(l * 0.98, l, l * 1.06), 0.35 * day * (1 - dusk) * clamp(1 - (own.r - own.b) * 3, 0, 1));
  }
  // (white haze is no white hole in the picture)
  own.multiplyScalar(Math.min(1, 0.93 / Math.max(own.r, own.g, own.b, 0.01), GLOWS / Math.max(lit(own.r, own.g, own.b), 0.01)));
  if (!made) return 0;
  const hot = rim.sort((a, b) => b.r - b.b - a.r + a.b).slice(0, Math.max(1, rim.length >> 3)),
    S = lighting.sunColor.value,
    most = Math.max(S.r, S.g, S.b, 0.01),
    low = 1 - sun.z * 0.7;
  const more = ['r', 'g', 'b'].map(k => (clamp(hot.reduce((v, q) => v + q[k], 0) / hot.length - own[k], -0.3, 0.3) * 0.7 + (0.08 * powerOf(own) * S[k]) / most) * low * (1 - 0.9 * blue) * (1 - dusk)),
    past = Math.max(0, lit(own.r, own.g, own.b) + lit(...more) - GLOWS);
  // (warmer toward the sun, but no lighter than that there either)
  hazeSun.value.setRGB(...more.map(v => v - past));
  return dusk;
}
// (how much the sun shows in a sky as light as that)
const powerOf = c => clamp(lum(c.r, c.g, c.b) * 1.3, 0.06, 1);

function skyOf(params, clouds, heaps, dusk, ticks, dye, cloudy) {
  const V = (...v) => new THREE.Vector4(...v),
    tint = lighting.fogTint.value,
    over = V(0, 0, 0, 0),
    rate = params.CloudScrollRate ?? 0;
  const kind = !params.made ? 2 : heaps ? 0 : 1;
  const m = new THREE.ShaderMaterial({
    name: 'sfSky',
    vertexShader: VERT,
    fragmentShader: FRAG,
    depthTest: false,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      map: { value: loadTexture(params.BaseTexture || '') },
      cover: { value: loadTexture((params.made && params.CloudTexture) || params.BaseTexture || '') },
      puffs: { value: loadTexture('') },
      look: { value: V(kind, powerOf(tint), params.CloudScale ?? 1, kind === 0 ? dusk : clouds?.stars ? 0.8 : 0.35) },
      range: { value: clouds ? V(clouds.lo, 1 / clouds.more, clouds.cut ? 1 : 0, clouds.cut ? 0.14 : 0.13) : V(0, 1, 0, 0) },
      over: { value: over },
      bright: { value: new THREE.Color(...['r', 'g', 'b'].map((k, i) => Math.min(0.9, tint[k] * 0.86 + (clouds?.top[i] || 0) * 0.3))) },
      dye: { value: new THREE.Color(...dye) },
      hazeSun,
      sunDir: lighting.sunDir,
      sunColor: lighting.sunColor,
      fogTint: lighting.fogTint,
      depths: lighting.depths,
      deepHaze: lighting.deepHaze
    }
  });
  // (on a nearly clear day the map's own are few as well, and off they are gone)
  const { range } = m.uniforms,
    some = range.value.w - 0.3 * Math.max(0, 1 - 2 * cloudy);
  ticks.push(dt => {
    if (kind === 0) range.value.w = SF_PREFS.clouds ? some : -4;
    // (each layer of them goes round once in a while: they come back to where they were with no jump)
    over.x = (over.x + dt * rate * 0.4) % 1000;
    over.y = (over.y + dt * rate * 0.17) % 1000;
    over.z = (over.z + dt * rate * (params.CloudScale ?? 1)) % 1;
  });
  return m;
}
