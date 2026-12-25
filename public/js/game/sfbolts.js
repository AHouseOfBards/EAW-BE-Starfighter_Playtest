// The laser, turbolaser and ion shots of ships and craft in the Starfighter modes, where a game has no model of its own for
// them (the base game's are a flat dart or a speck from the RTS, made to be seen from far above). A laser has a white-hot middle in its
// colour, a soft light about it, and a tail that thins out behind, so its way and its speed can be read in a still. An ion
// shot is a pale ball with a trail that beats and breaks up. Only the drawing: hits go by the shots themselves.
import * as THREE from 'three';

// (by a shot's width in the game's data, W: `wide` its half width drawn, light and all; `long` its length)
const DART = { wide: 0.4, long: 6 }, // a turbolaser or ion cannon
  BEAM = { wide: 0.95, long: 12 }; // a laser cannon
const STREAK = 0.035; // and as much longer as it flies in this time (s)
// A shot model's bright core less than this many units from its middle to its edge is a thread that no pilot can see: Thrawn's Revenge
// and Fall of the Republic draw their fighters' lasers 0.3 wide, where other mods' are 1.4 and more.
const THREAD = 0.4;
export function threadBolt(type, look) {
  return (type._sfThread ??= look.core.length > 0 && /LASER/i.test(type.name) && Math.min(...look.core.map(p => p.half)) * type._shotModel.scale < THREAD);
}
// (such a shot has no size in its data, and the engine's own for one is far wider than the base game's fighter bolts)
export const THREAD_WIDE = 0.25,
  THREAD_LONG = 0.45;
// The muzzle flashes those two mods give a fighter's gun as well as a turbolaser: light over many lengths of a fighter.
export const SHIP_FLASH = /_(GROUND|TURBO)FLASH/i;

export const ION = [0.2, 0.5, 1];

// How shot `W` wide and `L` long is drawn: [half width, length], `flown` units from its gun at `speed` (its tail never
// reaches back past the gun).
export function boltShape(W, L, dart, speed, flown, out) {
  const k = dart ? DART : BEAM;
  out[0] = W * k.wide;
  out[1] = Math.min(Math.max(L, W * k.long) + speed * STREAK, L / 2 + Math.max(0, flown));
  return out;
}

// Seen from its front or back end a shot is a round light: it only fades toward its tail over two half widths or more.
// A trail's piece (vTint.a below 0) has no white heat and no taper, and its light runs from all of it at its front to
// -vTint.a of it at its back. The third of it at either end fades out, over the piece next to it (ShipBolts.trail).
// (its WebGPU twin is sfBolt in gpu/programs-sf.js: change both together)
const VERT = `attribute vec4 boltAt; attribute vec4 boltWay; attribute vec4 boltTint;
  varying vec3 vP; varying vec4 vTint; varying float vDim;
  void main() {
    vec3 A = (viewMatrix * vec4(boltAt.xyz, 1.0)).xyz, w = (viewMatrix * vec4(boltWay.xyz, 0.0)).xyz, B = A - w * boltWay.w;
    vec3 eye = normalize(A), side = cross(w, eye); float sl = length(side);
    side = sl > 1e-4 ? side / sl : vec3(1.0, 0.0, 0.0);
    vec3 up = cross(eye, side); if (dot(up, w) < 0.0) up = -up;
    float s = max(boltAt.w, -A.z * 0.0014), n = boltWay.w * abs(dot(w, up)) / s;
    vDim = 0.35 + 0.65 * boltAt.w / s; vTint = boltTint;
    vP = vec3(position.x, mix(-1.0, n + 1.0, position.y), n);
    gl_Position = projectionMatrix * vec4(mix(A + up * s, B - up * s, position.y) + side * position.x * s, 1.0); }`;
const FRAG = `varying vec3 vP; varying vec4 vTint; varying float vDim;
  void main() {
    float k = clamp(vP.y / max(vP.z, vTint.a < 0.0 ? 1e-3 : 2.0), 0.0, 1.0), past = vP.y < 0.0 ? vP.y : max(0.0, vP.y - vP.z);
    float ion = step(1.0, vTint.a), beat = 0.5 + 0.5 * sin(vP.y * 2.3 + vTint.a * 6.2832);
    float trail = step(vTint.a, -0.001), r = mix(mix(1.0, 0.55, k * k) * mix(1.0, 0.5 + 0.4 * beat, ion * smoothstep(0.0, 0.2, k)), 1.0, trail);
    float d = length(vec2(vP.x, past)) / r, q = max(0.0, 1.0 - d * d);
    float core = (1.0 - trail) * exp(-d * d * 30.0) * mix(1.0, 0.2 + 0.5 * beat, ion * smoothstep(0.0, 0.2, k)), body = exp(-d * d * 9.0) * step(d, 1.0);
    float fade = mix(1.0 - 0.92 * smoothstep(0.4, 1.0, k), mix(1.0, -vTint.a, k) * min(1.0, 3.0 * min(k, 1.0 - k)), trail);
    vec3 c = vTint.rgb * (body * 1.15 + q * q * 0.2) + mix(vec3(1.0, 0.98, 0.94), vec3(0.5, 0.75, 1.0) * 0.8, ion) * core;
    gl_FragColor = vec4(c * fade * vDim * step(d, 1.0), 1.0); }`;

// By day a shot's light, added to a sky that is all but white already, only makes it white. So over a land map each shot's
// place is first tinted to its own color (its WebGPU twin is sfBoltShade), and its light then shows. The tint is wider than
// the light and thins out as it does, so it has no edge, and it goes sooner with distance: a far shot is never a dark dash.
// Nothing of this is drawn in space.
const SHADE_WIDE = 1.7; // (times the shot's own half width)
const SHADE_FRAG = `varying vec3 vP; varying vec4 vTint; varying float vDim;
  void main() {
    float k = clamp(vP.y / max(vP.z, 2.0), 0.0, 1.0), past = vP.y < 0.0 ? vP.y : max(0.0, vP.y - vP.z);
    float d = length(vec2(vP.x, past)) / mix(1.0, 0.55, k * k), q = max(0.0, 1.0 - d * d), near = (vDim - 0.35) / 0.65;
    float a = exp(-d * d * 7.0) * q * q * (1.0 - smoothstep(0.25, 1.0, k)) * near * near * 0.92;
    vec3 c = vTint.rgb / max(max(vTint.r, vTint.g), max(vTint.b, 1e-3));
    gl_FragColor = vec4(1.0 - a * (1.0 - c * c), 1.0); }`;

const ATTRS = ['boltAt', 'boltWay', 'boltTint'];
export class ShipBolts {
  // `shade`: the dimming under the shots instead of the shots (SHADE_FRAG)
  constructor(max, shade = false) {
    this.max = max;
    this.wide = shade ? SHADE_WIDE : 1;
    this.count = 0;
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3));
    geo.setIndex([0, 1, 2, 0, 2, 3]);
    this.arrays = ATTRS.map(() => new Float32Array(max * 4));
    this.attrs = ATTRS.map((name, k) => {
      const a = new THREE.InstancedBufferAttribute(this.arrays[k], 4).setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      return a;
    });
    this.mesh = new THREE.Mesh(
      geo,
      new THREE.ShaderMaterial({
        name: shade ? 'sfBoltShade' : 'sfBolt',
        vertexShader: VERT,
        fragmentShader: shade ? SHADE_FRAG : FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.CustomBlending,
        blendSrc: shade ? THREE.ZeroFactor : THREE.OneFactor,
        blendDst: shade ? THREE.SrcColorFactor : THREE.OneFactor,
        ...(shade && { blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })
      })
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = shade ? 1.9 : 6; // (over the water, under shot models)
    this.mesh.visible = false;
  }
  begin() {
    this.count = 0;
  }
  // A shot with its front at (x, y, z), flying along (dx, dy, dz); `ion` is null for a laser, else how far its beat has got.
  add(x, y, z, dx, dy, dz, wide, long, c, ion = null) {
    if (this.count >= this.max) return;
    const i = this.count++ * 4,
      [P, W, T] = this.arrays;
    P[i] = x;
    P[i + 1] = y;
    P[i + 2] = z;
    P[i + 3] = wide * this.wide;
    W[i] = dx;
    W[i + 1] = dy;
    W[i + 2] = dz;
    W[i + 3] = long;
    T[i] = c[0];
    T[i + 1] = c[1];
    T[i + 2] = c[2];
    T[i + 3] = ion === null ? 0 : 1 + (ion % 1);
  }
  // A piece of what a shot leaves behind (sfshotstyles.js trail): its front, its way back being against (dx, dy, dz), and
  // how much of its light is left at its back. It is drawn a quarter longer at either end, where it and the next one add
  // up to the light of one: pieces that only met would show a line at every joint.
  trail(x, y, z, dx, dy, dz, wide, long, c, left) {
    if (this.count >= this.max) return;
    const over = long / 4;
    this.add(x + dx * over, y + dy * over, z + dz * over, dx, dy, dz, wide, long * 1.5, c);
    this.arrays[2][this.count * 4 - 1] = -Math.max(0.002, left);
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
