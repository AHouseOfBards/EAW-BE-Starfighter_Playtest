// How the buildings and guns of a raid's base look from close by, in every game and on every map: the models a side has are
// drawn with worn paint, seams between their plates, grime and rain streaks, and the map's own ground on them: earth and
// moss, sand or snow, up their foot and on what faces the sky. It goes by the model's own pictures and by where they take the
// owner's colour, so a mod's buildings have it with nothing said about them. Looks only: what is hit is the model as it was.
import * as THREE from 'three';
import { factionColor } from '../gamedata.js';
import { depthMaterial, programSources } from '../model.js';

const HIGH = [5, 26], // how far up a foot the ground is on it, at least and at most (units),
  SHARE = 0.2, // and as a share of the building's height
  OWN = -1e6; // for wornFoot.x: from the model's own foot

// The land game's own way to light a model (model.js FRAG), with this between its picture and its light. DETAIL is the
// asteroids' way to have a place on the model itself: what they do with it is left out.
// (gpu/programs-sf.js has its twin, sfWorn: change both together)
const WORN = `
uniform vec3 wornSoil;
uniform vec3 wornFoot; // the height of the ground (none: the model's own foot), how far up it is on the walls, how tall all is (and how wet, as half a fraction)
// colorization.a: 1 where the side leaves its plates bare (a dark trim, and rgb is its mark), and 2 for a gun, 4 for a building that shows it
float wornShine;
vec3 worn(vec4 base) {
  vec3 q = vObjPos * detailScale, N = normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0);
  float close = 1.0 - smoothstep(250.0, 900.0, distance(cameraPosition, vWorldPos)), wall = 1.0 - abs(N.z);
  float big = dNoise(q * 0.043), mid = dNoise(q * 0.17 + 5.0), grit = mix(0.5, 0.6 * dNoise(q.yzx * 0.83 + q * 0.4 + 11.0) + 0.4 * dNoise(q * 2.3 - q.zxy * 0.9), close);
  float fine = (1.0 - smoothstep(90.0, 260.0, distance(cameraPosition, vWorldPos))) * (dNoise(q * 5.3 + q.yzx * 1.7) - 0.5);
  float tall = floor(wornFoot.z), wet = fract(wornFoot.z) * 2.0;
  float high = wornFoot.x < -1e5 ? q.z : vWorldPos.z - wornFoot.x, share = high / tall;
  float kind = floor(colorization.a * 0.5), bare = colorization.a - 2.0 * kind;
  vec3 c = base.rgb;
  float l = dot(c, vec3(0.3, 0.59, 0.11));
  // no plate is as clean and bright as its picture
  c = mix(c, vec3(l) * vec3(1.0, 0.985, 0.95), 0.25) * mix(1.0, 0.66, smoothstep(0.3, 0.85, l));
  #ifdef COLORIZE
  // the owner's colour, on bare plates only over the upper half: faded, off in flakes, and gone from the middle of what is all of it
  float shown = kind > 1.5 ? smoothstep(0.5, 0.54, share) : 0.0;
  vec3 coat = mix(colorization.rgb, vec3(0.3, 0.3, 0.32), bare * (1.0 - shown));
  float pl = dot(coat, vec3(0.3, 0.59, 0.11)), inner = smoothstep(0.6, 0.97, textureLod(map, vUv, 5.0).a);
  vec3 old = mix(vec3(pl), coat, 0.68 + 0.12 * shown) * (0.72 + 0.2 * shown) + 0.05;
  float left = 1.0 - smoothstep(-0.13, 0.13, big * 0.4 + mid * 0.25 + grit * 0.35 + fine * 0.2 - mix(0.72, 0.42 + 0.22 * shown, inner));
  c *= mix(vec3(1.0), mix(vec3(0.8, 0.79, 0.77), old, left), base.a);
  #endif
  // seams, a run of plates to a side, each a little off its neighbours' tone
  // (along each face as it lies, or they would run aslant over a leaning one)
  vec3 G = normalize(cross(dFdx(q), dFdy(q)) + 1e-9);
  vec2 p = abs(G.z) > 0.8 ? q.xy : vec2(dot(q.xy, normalize(vec2(-G.y, G.x) + 1e-6)), q.z);
  float along = floor(p.x / 13.0);
  p /= vec2(13.0, 9.0);
  p.x += 0.37 * floor(p.y);
  vec2 e = min(fract(p), 1.0 - fract(p)) * vec2(13.0, 9.0);
  float gap = min(e.x, e.y);
  c *= 1.0 + close * (0.14 * dHash(vec3(floor(p), 3.0)) - 0.07) - close * 0.34 * (1.0 - smoothstep(0.05, 0.22, gap));
  // and a small bolt in each corner of them, seen from near by only
  float bolt = length(e - 0.75);
  c *= 1.0 + (1.0 - smoothstep(110.0, 330.0, distance(cameraPosition, vWorldPos))) * (0.1 * (1.0 - smoothstep(0.1, 0.16, bolt)) - 0.3 * smoothstep(0.1, 0.16, bolt) * (1.0 - smoothstep(0.18, 0.28, bolt)));
  // a gun has its side's mark as a band of plates round its drum, a few of them bare, and a groove round its foot
  if (kind > 0.5 && kind < 1.5) {
    float bar = smoothstep(0.36, 0.37, share) * (1.0 - smoothstep(0.51, 0.52, share)) * smoothstep(0.3, 0.5, wall) * step(0.2, dHash(vec3(along, floor(atan(N.y, N.x) * 2.0), 7.0)));
    bar *= 1.0 - smoothstep(-0.1, 0.1, big * 0.35 + grit * 0.45 + mid * 0.2 + fine * 0.2 - 0.66);
    vec3 mark = mix(vec3(dot(colorization.rgb, vec3(0.3, 0.59, 0.11))), colorization.rgb, 0.8) * 1.15 + 0.05;
    c = mix(c, (0.25 + 0.75 * dot(c, vec3(0.3, 0.59, 0.11)) * 2.0) * mark, 0.85 * bar);
    c *= 1.0 - 0.45 * smoothstep(0.085, 0.09, share) * (1.0 - smoothstep(0.105, 0.11, share));
  }
  // grime, in the hollows of its noise and down the walls
  float run = dNoise(vec3(q.xy * 0.42, q.z * 0.035));
  c *= (0.84 + 0.3 * mix(big, mid, 0.5)) * (0.94 + 0.12 * grit + 0.16 * fine);
  c *= mix(vec3(1.0), vec3(0.66, 0.62, 0.56), wall * smoothstep(0.48, 0.8, run) * 0.75);
  // the ground: thick at the foot and thinner up it, uneven, and lying on what is flat
  float white = smoothstep(0.5, 0.72, min(wornSoil.r, min(wornSoil.g, wornSoil.b))); // (snow lies on all that is flat)
  float up = high / wornFoot.y, flat1 = smoothstep(0.55, 0.92, N.z);
  float foot = 1.0 - smoothstep(0.0, 0.35 + 0.95 * mix(mid, run, 0.4), up);
  // (what lies flat down there is trodden clean in places)
  foot *= mix(1.0, smoothstep(0.4, 0.62, 0.55 * big + 0.45 * mid), flat1 * (1.0 - white));
  float lies = flat1 * mix(0.45 * smoothstep(0.42, 0.75, mix(big, mid, 0.45)), smoothstep(0.16, 0.42, mix(big, mid, 0.35)), white);
  float dirt = max(foot * (0.72 + 0.28 * grit), lies);
  c = mix(c, wornSoil * (0.86 + 0.28 * grit + 0.2 * fine), dirt);
  wornShine = (1.0 - 0.8 * dirt) * (0.55 + 0.9 * wet);
  return c * (1.0 - 0.22 * wet);
}
`;
const swap = (text, from, to) => {
  if (!text.includes(from)) throw Error('sflandworn: the model shader has changed');
  return text.replace(from, () => to);
};
let frag = null;
const wornFrag = () => {
  if (frag) return frag;
  const F = programSources.FRAG,
    from = F.indexOf('  #ifdef DETAIL\n  {'),
    to = F.indexOf('  #endif\n', from);
  frag = F.slice(0, from) + '  gloss *= wornShine;\n' + F.slice(to + 10);
  frag = swap(frag, '  #ifdef DETAIL\n  gn = n;\n  #endif\n', '');
  frag = swap(frag, '#ifdef COLORIZE\n  albedo = mix(albedo, albedo * colorization.rgb, base.a);\n#endif\n', '  albedo = worn(base);\n');
  return (frag = swap(frag, 'void main() {', WORN + 'void main() {'));
};

// The worn twin of a model's material `was`, with `own` for uniforms, or null for one that has light of its own, or is
// drawn in a way only its mod knows.
function wornOf(was, own) {
  // (where the mod draws it with a shader of its own, the land game's way is still what throws its shadow)
  const m = was.userData.modEffect ? depthMaterial(was) : was;
  if (
    !m?.defines ||
    m.defines.UNLIT ||
    m.defines.ALPHA ||
    m.defines.DETAIL ||
    m.defines.NATIVE_MESH_GLOSS_EMISSIVE ||
    m.vertexShader !== programSources.VERT
  )
    return null;
  const { REFLECT: _, ...defines } = m.defines,
    out = new THREE.ShaderMaterial({
      name: 'sfWorn',
      vertexShader: programSources.VERT,
      fragmentShader: wornFrag(),
      defines: { ...defines, DETAIL: 1 },
      side: was.side
    });
  // (shared, so that what the renderer sets on the one is on the other)
  out.uniforms = { ...m.uniforms, ...own };
  out.userData = { ...was.userData, modEffect: undefined, depthOk: true };
  return out;
}

// The colour the game has for side `faction`, or null.
export const sideColor = faction => {
  const c = factionColor(faction);
  return c ? new THREE.Color().setStyle(c, THREE.LinearSRGBColorSpace) : null;
};

// Every part of the model under `root` in that finish. `soil`: { value: the colour of the ground it stands on }, `z`:
// how high that is, `tall`: how high the building is over it, `scale`: how large its model is made, `wet`: 0 to 1, `scheme`:
// the colour its side paints its buildings in the game's own story (null: the player's), `mark`: the side's own colour, for one
// that paints them none, `kind`: 1 for a gun, 2 for a building, that show it.
export function wearOut(root, { soil, z, tall, scale = 1, wet = 0, scheme = null, mark = null, kind = 0 }) {
  if (!root) return;
  const own = {
      wornSoil: soil,
      wornFoot: {
        value: new THREE.Vector3(z, Math.min(HIGH[1], Math.max(HIGH[0], tall * SHARE)), Math.max(1, Math.floor(tall)) + wet * 0.499)
      },
      detailScale: { value: scale }
    },
    // (white is no paint at all: the plates are bare, with a dark trim)
    bare = !!scheme && Math.min(scheme.r, scheme.g, scheme.b) > 0.9,
    p = (bare && mark) || scheme,
    twins = new Map();
  if (p) own.colorization = { value: new THREE.Vector4(p.r, p.g, p.b, (bare ? 1 : 0) + 2 * kind) };
  root.traverse(o => {
    const m = o.material;
    if (!m?.uniforms?.map || m.name === 'sfWorn' || m.userData.additive) return;
    if (!twins.has(m)) twins.set(m, wornOf(m, own));
    if (twins.get(m)) o.material = twins.get(m);
  });
}

// The twin of `material` for pieces of `type` that stand about a raid's base (sflandview.js draws them all at once), or the
// material itself. `soil` as above: one for all of them.
export function wornPiece(material, type, { soil, tall, wet = 0, scheme = null, mark = null }) {
  const m = material;
  if (!m?.uniforms?.map || m.userData.additive) return m;
  const scale = type.num('Scale_Factor', 1),
    bare = !!scheme && Math.min(scheme.r, scheme.g, scheme.b) > 0.9,
    p = (bare && mark) || scheme,
    own = {
      wornSoil: soil,
      wornFoot: {
        value: new THREE.Vector3(OWN, Math.min(HIGH[1], Math.max(HIGH[0] * 0.5, tall * SHARE)), Math.max(1, Math.floor(tall)) + wet * 0.499)
      },
      detailScale: { value: scale }
    };
  if (p) own.colorization = { value: new THREE.Vector4(p.r, p.g, p.b, bare ? 1 : 0) };
  return wornOf(m, own) || m;
}
