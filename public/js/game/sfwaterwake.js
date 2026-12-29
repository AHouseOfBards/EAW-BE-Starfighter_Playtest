// What a craft low over water throws up and leaves behind it: sheets of water off both sides that are flung up, out and back,
// curve over and come down as drops, denser behind the engines; a low, thin mist that hangs a while; and on the water itself
// a pale line on each side and a churned patch between them. Each is one
// strip along the way it flew, so there are no gaps in it. One batch for all craft; its WebGPU twin is waterWake. (sflandkick.js follows the craft.)
import * as THREE from 'three';

const MOST = { craft: 10, pieces: 7000 };
const LIFE = { spray: 1.8, mist: 2.8, foam: 3.4 }; // seconds
const EVERY = { own: 4, other: 8, foam: 3 }; // units of its way between two points of a strip; the foam and the mist take one in three of them
const BREAK = 90; // a jump of so many units begins a new strip
const AGAIN = 16384; // units of the way after which the pattern begins again, which cuts across the strip
const COMES = 30; // units of the way in which a strip grows to its full thickness
const ENDS = 12; // units before its newest end in which it thins to nothing, or that end is a straight cut
const PAUSE = 0.1; // seconds without a word of the craft in which its strip still goes on
const DRAG = 1.9; // how soon the wind of the craft lets go of the spray, a second
// The sheets on each side: how far beside the middle and behind the craft they begin (in its sizes), how fast they go aside and up, how thick they are.
const SHEETS = [
  { beside: 0.6, back: 0, out: 42, up: 52, thick: 0.9 },
  { beside: 0.38, back: 0.2, out: 22, up: 62, thick: 1 },
  { beside: 0.14, back: 0.4, out: 8, up: 55, thick: 1.1 },
  { beside: 0.45, back: 0, out: 52, up: 27, thick: 0.7 }
];
const LEAN = { own: -0.35, other: 0.35 }; // how far behind it that begins, for the height: the pilot sees their own from close behind, so it begins ahead
const BEHIND = { share: 0.42, most: 90 }; // how fast the spray falls behind the craft: a share of its speed, and units a second at most
const FOAM = { beside: 0.5, out: 9, wide: 1.7, more: 1.7, thick: 0.6 }; // the pale lines: they spread aside, slower and slower
const PATCH = { wide: 0.55, more: 3.5, thick: 0.34 };
// The mist: low walls that lean outward and drift, how high they are, and never so thick as to hide what is behind them.
const MIST = [
  { beside: 0.75, out: 13, high: 16, thick: 0.3 },
  { beside: 0.15, out: 7, high: 13, thick: 0.26 }
];

const clamp = value => Math.max(0, Math.min(1, value));
const chance = at => {
  const value = Math.sin(at * 127.1) * 43758.5453;
  return value - Math.floor(value);
};
// (rises and falls slowly along the way, 0 to 1)
const swell = at => {
  const first = Math.floor(at),
    share = at - first;
  return chance(first) + (chance(first + 1) - chance(first)) * share * share * (3 - 2 * share);
};

const FIELDS = ['from', 'to', 'fromThrow', 'toThrow', 'look', 'fromTurn', 'toTurn'];
// from and to: where a piece begins and ends on the water, and how long ago that was thrown up. fromThrow and toThrow: for a
// sheet how fast it goes aside (x and y) and up, for mist aside and its height, for foam the way across it and half its width;
// and how thick it is there. look: how far along the way the ends are, 1 for foam and 2 for mist, and a number of its own. fromTurn and toTurn: how much the place
// on the water (x and y), its age and the speed upwards change there with each unit of the way.
const VERTEX = `attribute vec4 from; attribute vec4 to; attribute vec4 fromThrow; attribute vec4 toThrow; attribute vec4 look; attribute vec4 fromTurn; attribute vec4 toTurn;
  uniform vec4 own; uniform vec4 sun; varying vec4 vPlace; varying vec4 vLook; varying vec3 vFace; varying vec4 vAway;
  float aside(float t) { return (1.0 - exp(-1.5 * t)) / 1.5; }
  void main() {
    float x = position.x, y = position.y;
    vec4 at = mix(from, to, x), thrown = mix(fromThrow, toThrow, x);
    float t = at.w, z = 0.45, c = y * 2.0 - 1.0, wet = 1.0, above = 0.0;
    // (how the sheet runs on along the way, taken from its neighbours too, or each piece would shine as a pane of its own)
    vec4 turn = mix(fromTurn, toTurn, x);
    vec2 ahead = turn.xy / max(length(turn.xy), 1e-3), back = vec2(0.0);
    vec2 off = thrown.xy * thrown.z * c;
    above = thrown.z * c;
    if (look.z > 1.5) {
      z = thrown.z * y * (0.35 + 0.65 * (1.0 - exp(-1.6 * t)));
      above = z;
      off = thrown.xy * (0.4 + y) * aside(t);
    } else if (look.z < 0.5) {
      z = thrown.z * y * t - 31.0 * t * t;
      above = z;
      wet = smoothstep(0.0, 0.3, t);
      z = max(z, 0.2);
      // (the higher it is flung, the more the wind of the craft leaves it behind)
      back = -ahead * 34.0 * y * y;
      off = thrown.xy * (pow(y, 1.6) + 0.1) * aside(t) + back * aside(t);
    }
    vec3 p = vec3(at.xy + off, at.z + z), away = p - cameraPosition;
    float far = length(away);
    wet *= smoothstep(3.0, 18.0, far);
    // (which way the sheet faces here: it curves over, so each height has its own)
    vec3 rises = vec3((thrown.xy * 1.6 * pow(max(y, 0.02), 0.6) + back * 2.0 / max(y, 0.02)) * aside(t), thrown.z * t) + vec3(0.0, 0.0, 1e-3);
    vec3 along = vec3(turn.xy + thrown.xy * (pow(y, 1.6) + 0.1) * exp(-1.5 * t) * turn.z, turn.w * y * t + (thrown.z * y - 62.0 * t) * turn.z);
    vec3 face = cross(along, rises);
    vFace = face / max(length(face), 1e-6);
    vAway = vec4(away, above);
    if (own.w > 0.0) {
      vec3 line = own.xyz - cameraPosition;
      float k = dot(away, line) / max(dot(line, line), 1e-3);
      wet *= 1.0 - 0.88 * smoothstep(0.0, 0.25, k) * (1.0 - smoothstep(0.85, 1.3, k)) * (1.0 - smoothstep(0.0, 9.0, length(away - line * k) - own.w * k * 0.5));
    }
    vPlace = vec4(mix(look.x, look.y, x), y, t, thrown.w * wet);
    vLook = vec4(look.z, look.w, sun.w * pow(max(dot(away / max(far, 1e-3), sun.xyz), 0.0), 5.0), 1.0 - smoothstep(120.0, 700.0, far));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`;
const FRAGMENT = `uniform vec3 tint; varying vec4 vPlace; varying vec4 vLook; varying vec3 vFace; varying vec4 vAway;
  float hash(vec2 p) { vec2 q = fract(p * vec2(0.1031, 0.1137)); q += dot(q, q.yx + 33.33); return fract((q.x + q.y) * q.x); }
  float wisp(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
  // (across the way of the spray, or the squares of the pattern stand upright in it)
  float turned(vec2 p) { return wisp(vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8)); }
  // round drops, each of its own size and in its own place, without an edge: right by the view one would show as a square
  float drop(vec2 p) {
    vec2 i = floor(p); float k = hash(i + vec2(31.0, 7.0)), l = hash(i + vec2(5.0, 53.0)), size = 0.1 + 0.14 * k;
    return (1.0 - smoothstep(0.0, size, length(p - i - 0.5 - (vec2(k, l * 1.8 - 0.8) - 0.5) * 0.56))) * smoothstep(0.45, 0.6, l); }
  void main() {
    float a = vPlace.x, y = vPlace.y, t = vPlace.z, seed = vLook.y, thick, light = 1.0;
    if (vLook.x > 1.5) {
      // mist: soft and even, gone before anything could hide in it
      float old = t / 2.8, soft = turned(vec2(a * 0.05 + seed, y * 1.3 - t * 0.15)) * 0.6 + turned(vec2(a * 0.13 + t * 0.2, y * 2.6 + seed)) * 0.4;
      thick = smoothstep(0.22, 0.75, soft) * smoothstep(0.0, 0.25, y) * (1.0 - y) * (1.0 - y * y) * 1.6 * smoothstep(0.1, 0.7, t) * (1.0 - old) * smoothstep(10.0, 50.0, length(vAway.xyz));
      thick *= smoothstep(0.03, 0.3, abs(dot(vFace, vAway.xyz)) / max(length(vFace) * length(vAway.xyz), 1e-4));
      light = 0.96 + vLook.z;
    } else if (vLook.x < 0.5) {
      // (its lumps are as long as they are high, and each is drawn out along the way it flies)
      float old = t / 1.8, s = a + (turned(vec2(a * 0.09, y * 2.0 + seed)) - 0.5) * 12.0 * y, high = y * 26.0;
      float top = wisp(vec2(s * 0.13, seed + 7.0)) * 0.42 + 0.56, h = y / top;
      float torn = turned(vec2(s * 0.16 + seed, high * 0.15)) * 0.5 + turned(vec2(s * 0.41, high * 0.36 + seed)) * 0.3 + turned(vec2(s * 1.05 + seed, high * 0.8)) * 0.2;
      // (a sheet at first; it tears as it goes, and comes down as drops)
      float need = 0.16 + 0.3 * h + 0.34 * old;
      float sheet = smoothstep(need, need + 0.34, torn) * (1.0 - 0.4 * h);
      float drops = (drop(vec2(s * 0.95 + seed, high * 0.8)) + 0.7 * drop(vec2(s * 1.9, high * 1.55 + seed))) * smoothstep(need - 0.26, need + 0.06, torn) * vLook.w * (0.3 + 0.7 * smoothstep(12.0, 60.0, length(vAway.xyz)));
      float mist = (0.16 + 0.2 * turned(vec2(s * 0.12, h * 1.4 + t))) * (1.0 - h) * (1.0 - 0.5 * old);
      thick = (0.72 * sheet + 0.75 * drops + max(mist, 0.0)) * (1.0 - smoothstep(0.8, 1.0, h)) * (1.0 - old * old * old) * smoothstep(0.0, 0.16, y);
      // (seen from its edge all of a sheet would lie in one bright line)
      thick *= smoothstep(0.06, 0.5, abs(dot(vFace, vAway.xyz)) / max(length(vFace) * length(vAway.xyz), 1e-4));
      // (no line where it goes into the water, and none where it passes through the view)
      thick *= smoothstep(0.0, 2.5, vAway.w) * smoothstep(4.0, 22.0, length(vAway.xyz));
      light = 0.92 + 0.12 * torn + 0.1 * drops + vLook.z * (1.0 - 0.6 * sheet);
    } else {
      // (units across it are used, so that its lumps are as wide as they are long; stretched, they lay across it as bars)
      float old = t / 3.4, over = vAway.w, c = min(1.0, abs(y * 2.0 - 1.0) * (0.6 + 1.1 * turned(vec2(a * 0.08 - seed, y * 1.5 + seed))));
      float torn = turned(vec2(a * 0.11 + seed, over * 0.13)) * 0.45 + turned(vec2(a * 0.29, over * 0.33 - seed)) * 0.33 + turned(vec2(a * 0.7 + seed, over * 0.95)) * 0.22;
      float need = 0.12 + 0.4 * old + 0.5 * c;
      // (white and closed where it was just churned, which leaves nothing there to mirror the craft)
      thick = smoothstep(need, need + 0.36, torn) * (1.0 - c * c) * (1.0 - old) * smoothstep(0.0, 0.1, t) * (1.0 + 0.9 * exp(-2.2 * t));
    }
    gl_FragColor = vec4(tint * light, clamp(thick * vPlace.w, 0.0, 0.78)); }`;

export class WaterWake {
  constructor(scene) {
    this.scene = scene;
    this.now = 0;
    this.count = 0;
    this.strips = new Map(); // by craft
    const geometry = (this.geometry = new THREE.InstancedBufferGeometry()),
      rows = 8,
      corners = [],
      index = [];
    for (let row = 0; row < rows; row++) {
      corners.push(0, row / (rows - 1), 0, 1, row / (rows - 1), 0);
      const first = row * 2;
      if (row < rows - 1) index.push(first, first + 1, first + 3, first, first + 3, first + 2);
    }
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(corners), 3));
    geometry.setIndex(index);
    this.fields = FIELDS.map(name => {
      const field = new THREE.InstancedBufferAttribute(new Float32Array(MOST.pieces * 4), 4).setUsage(THREE.DynamicDrawUsage);
      geometry.setAttribute(name, field);
      return field;
    });
    geometry.instanceCount = 0;
    this.tint = new THREE.Color(1, 1, 1);
    this.own = new THREE.Vector4(0, 0, 0, 0);
    this.sun = new THREE.Vector4(0, 0, 1, 0);
    const uniforms = { tint: { value: this.tint }, own: { value: this.own }, sun: { value: this.sun } };
    this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({ name: 'waterWake', uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    scene.add(this.mesh);
  }

  // A craft low over water now. at: { x, y, z } with the water's height as z; high: how far above it the craft is; lean: how
  // far its left wing is up, -1 to 1; share: how much it throws up.
  follow(unit, at, { heading, speed, high, lean, share, size, isOwn }) {
    let strip = this.strips.get(unit);
    if (!strip) {
      if (this.strips.size >= MOST.craft) return;
      this.strips.set(unit, (strip = { points: [], number: 0, way: 0, begins: 0, seed: (unit.id || 0) % 97 }));
    }
    const last = strip.last;
    if (last) {
      const moved = Math.hypot(at.x - last.x, at.y - last.y);
      if (moved > BREAK) {
        strip.points.push({ ...last, isEnd: true });
        strip.begins = strip.way + moved;
      }
      strip.way += moved;
    }
    const { way, begins, seed } = strip,
      point = { ...at, cos: Math.cos(heading), sin: Math.sin(heading), speed, high, lead: isOwn ? LEAN.own : LEAN.other, lean, share, full: clamp((way - begins) / COMES), size, way, time: this.now, isEnd: false, tall: 0.72 + 0.5 * swell(way * 0.045 + seed) };
    strip.last = point;
    strip.seen = this.now;
    const before = strip.points.at(-1);
    if (!before || before.isEnd || way - before.way >= (isOwn ? EVERY.own : EVERY.other)) strip.points.push({ ...point, number: strip.number++ });
  }

  // Whether `unit` is seen from behind over water it has just churned white: that mirrors nothing, where its broken image
  // showed as a brown smudge in its wake. (Once so, until it is well clear of that, or the image would come and go.)
  hides(unit, eye) {
    const strip = this.strips.get(unit),
      last = strip?.last;
    if (!last || this.now - strip.seen > PAUSE) return false;
    const x = last.x - eye.x,
      y = last.y - eye.y,
      straight = (x * last.cos + y * last.sin) / (Math.hypot(x, y) || 1);
    return (strip.isHidden = last.share > (strip.isHidden ? 0.25 : 0.4) && straight > (strip.isHidden ? 0.8 : 0.88));
  }

  step(seconds) {
    this.count = 0;
    this.now += seconds;
    for (const [unit, strip] of this.strips) {
      const { points } = strip;
      while (points.length && this.now - points[0].time > LIFE.foam) points.shift();
      if (!points.length) {
        this.strips.delete(unit);
        continue;
      }
      // (up to where the craft is now, while it is low)
      const isGoing = this.now - strip.seen < Math.max(seconds * 1.5, PAUSE) && !points.at(-1).isEnd,
        known = isGoing ? [...points, { ...strip.last, number: 0 }] : points,
        end = known.at(-1).way,
        all = known.map(point => ({ ...point, full: point.full * clamp((end - point.way) / ENDS) })),
        fewer = all.filter(({ number, isEnd, way }) => isEnd || way === end || number % EVERY.foam === 0),
        young = all.filter(point => this.now - point.time < LIFE.spray),
        misty = fewer.filter(point => this.now - point.time < LIFE.mist);
      for (const side of [-1, 1]) {
        for (const sheet of SHEETS) this.strip(young, point => this.thrown(point, sheet, side), 0, strip.seed + side * 3 + sheet.out);
        for (const mist of MIST) this.strip(misty, point => this.mist(point, mist, side), 2, strip.seed + side * 7 + mist.out);
        this.strip(fewer, point => this.foam(point, side), 1, strip.seed + side * 5);
      }
      this.strip(fewer, point => this.foam(point, 0), 1, strip.seed);
    }
    this.finish();
  }

  // One point of a sheet: where its foot is, how old it is and how it was thrown.
  thrown({ x, y, z, cos, sin, speed, high, lead, lean, share, full, size, time, tall, way }, sheet, side) {
    const age = this.now - time,
      onward = ((speed - Math.min(speed * BEHIND.share, BEHIND.most)) * (1 - Math.exp(-DRAG * age))) / DRAG - size * sheet.back - high * lead,
      beside = side * size * (sheet.beside + 0.3 * (swell(way * 0.08 + sheet.up + side * 7) - 0.5)),
      // (more off the wing that is down)
      part = clamp(1 - 0.8 * lean * side) * share * full,
      strong = 0.55 + 0.45 * share;
    return {
      at: [x + cos * onward - sin * beside, y + sin * onward + cos * beside, z, age],
      thrown: [-sin * side * sheet.out * strong, cos * side * sheet.out * strong, sheet.up * tall * strong, sheet.thick * part]
    };
  }

  mist({ x, y, z, cos, sin, speed, high, lead, share, full, size, time, tall }, { beside, out, high: rises, thick }, side) {
    const age = this.now - time,
      onward = (Math.min(speed * 0.3, 60) * (1 - Math.exp(-DRAG * age))) / DRAG - size * 0.8 - high * lead,
      aside = side * size * beside;
    return { at: [x + cos * onward - sin * aside, y + sin * onward + cos * aside, z, age], thrown: [-sin * side * out, cos * side * out, rises * tall, thick * share * full] };
  }

  // side 0: the patch in the middle
  foam({ x, y, z, cos, sin, high, lead, share, full, size, time, tall, way }, side) {
    const age = this.now - time,
      { wide, more, thick } = side ? FOAM : PATCH,
      beside = side * (size * FOAM.beside + (FOAM.out * (1 - Math.exp(-0.7 * age))) / 0.7 + (swell(way * 0.11 + side * 9) - 0.5) * 3 + (swell(way * 0.031 + side * 4) - 0.5) * 5 * clamp(age)),
      back = size * 0.3 + high * lead;
    return { at: [x - cos * back - sin * beside, y - sin * back + cos * beside, z, age], thrown: [-sin, cos, ((side ? wide : size * wide) + more * age) * (1.6 * tall - 0.5), thick * share * full] };
  }

  strip(points, place, kind, seed) {
    const [froms, tos, fromThrows, toThrows, looks, fromTurns, toTurns] = this.fields;
    const all = points.map(point => ({ ...place(point), point })),
      turn = i => {
        const before = all[i - 1] && !all[i - 1].point.isEnd ? all[i - 1] : all[i],
          after = all[i + 1] && !all[i].point.isEnd ? all[i + 1] : all[i],
          long = Math.max(after.point.way - before.point.way, 0.01);
        return [
          (after.at[0] - before.at[0]) / long,
          (after.at[1] - before.at[1]) / long,
          (after.at[3] - before.at[3]) / long,
          (after.thrown[2] - before.thrown[2]) / long
        ];
      };
    for (let next = 1; next < all.length; next++) {
      const before = all[next - 1],
        now = all[next];
      if (before.point.isEnd || this.count >= MOST.pieces || (before.thrown[3] <= 0.01 && now.thrown[3] <= 0.01)) continue;
      const i = this.count++,
        start = before.point.way % AGAIN;
      froms.setXYZW(i, ...before.at);
      tos.setXYZW(i, ...now.at);
      fromThrows.setXYZW(i, ...before.thrown);
      toThrows.setXYZW(i, ...now.thrown);
      looks.setXYZW(i, start, start + now.point.way - before.point.way, kind, seed);
      fromTurns.setXYZW(i, ...turn(next - 1));
      toTurns.setXYZW(i, ...turn(next));
    }
  }

  finish() {
    this.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    for (const field of this.count ? this.fields : []) {
      field.clearUpdateRanges();
      field.addUpdateRange(0, this.count * 4);
      field.needsUpdate = true;
    }
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.mesh.material.dispose();
  }
}
