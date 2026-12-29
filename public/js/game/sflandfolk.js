// People on a land map of our own: some stand about, some walk to and fro. They are only looked at: no shot and no craft
// meets them, no pilot knows of them, and the battle never asks for them. Where they are comes from the battle's clock
// alone, so nothing is sent. All of them are one draw: each is a few stretched copies of one rounded piece
// (tools/coruscant/folk.mjs). Where they stand comes with the map (SF_CO_FOLK.JSON).
import * as THREE from 'three';
import { loadModel } from '../model.js';
import { fetchText } from '../vfs.js';
import { rand } from './sflandmade.js';

export const REACH = 1150, // (from here on none is drawn; they are four dots high there, and have sunk away over the last FADE units)
  PLAIN = 260, // (from here on each is made of three pieces: it is under twenty dots high)
  FADE = 160,
  PARTS = 9; // (the most pieces one is made of)
const SPEED = 2.1, // (units a second: 1.25 m)
  REST = 5, // (how long one stops at either end of the way, and turns round)
  STEP = 0.76; // (two steps, in parts of one's height)

const COATS = [
    [0.2, 0.22, 0.27],
    [0.34, 0.27, 0.2],
    [0.42, 0.4, 0.36],
    [0.17, 0.25, 0.24],
    [0.36, 0.16, 0.13],
    [0.46, 0.35, 0.16],
    [0.24, 0.19, 0.3],
    [0.13, 0.13, 0.14],
    [0.3, 0.36, 0.42]
  ],
  SKINS = [
    [0.62, 0.44, 0.33],
    [0.4, 0.26, 0.18],
    [0.29, 0.19, 0.14],
    [0.7, 0.52, 0.42],
    [0.36, 0.44, 0.42]
  ],
  HAIRS = [
    [0.11, 0.1, 0.1],
    [0.2, 0.13, 0.08],
    [0.45, 0.43, 0.4],
    [0.3, 0.1, 0.07]
  ];

// The people of `places`: { stand: [x, y, z, way they look] each, walk: [from, to, z] each }.
export function folkOf(places) {
  const r = rand(4711),
    any = a => a[Math.floor(r() * a.length)],
    one = own => {
      const coat = any(COATS),
        long = r() < 0.45;
      return {
        ...own,
        tall: 2.65 + r() * 0.55,
        wide: 0.84 + r() * 0.18,
        coat,
        legs: r() < 0.5 ? [0.12, 0.12, 0.14] : any(COATS),
        skin: any(SKINS),
        hair: any(HAIRS),
        long,
        hood: r() < 0.25,
        bag: r() < 0.35 ? any(COATS) : null,
        fold: r() < 0.4,
        at: r() * 100
      };
    };
  return [
    ...places.stand.map(([x, y, z, a]) => one({ x, y, z, a })),
    ...places.walk.map(([p, q, z]) => one({ p, q, z, d: Math.hypot(q[0] - p[0], q[1] - p[1]), a: Math.atan2(q[1] - p[1], q[0] - p[0]) }))
  ];
}

const smooth = t => t * t * (3 - 2 * t);
// Where `f` is at the battle's time `t`, into `o`: x, y, z, a (the way it looks) and step (how far it has walked; `go`: 0 to 1, whether it walks).
export function placeOf(f, t, o) {
  o.z = f.z;
  o.step = o.go = 0;
  if (!f.p) {
    // (now and then one shifts a little)
    o.x = f.x;
    o.y = f.y;
    o.a = f.a + 0.16 * Math.sin((t + f.at) * 0.31) * Math.sin((t + f.at) * 0.17);
    return o;
  }
  const v = SPEED * (0.86 + 0.28 * ((f.at * 0.37) % 1)),
    walk = f.d / v,
    all = 2 * (walk + REST),
    s = (((t + f.at * 7) % all) + all) % all,
    back = s >= all / 2,
    u = back ? s - all / 2 : s,
    // (the first and last steps are slower)
    k = Math.min(1, u / walk),
    e = Math.min(0.2, 1.2 / walk),
    way = k < e ? (k * k) / (2 * e) : k > 1 - e ? 1 - e - ((1 - k) * (1 - k)) / (2 * e) : k - e / 2,
    w = way / (1 - e),
    at = back ? 1 - w : w;
  o.x = f.p[0] + (f.q[0] - f.p[0]) * at;
  o.y = f.p[1] + (f.q[1] - f.p[1]) * at;
  o.a = f.a + (back ? Math.PI : 0) + Math.PI * smooth(Math.max(0, Math.min(1, (u - walk - 2) / 1.8)));
  o.step = w * f.d;
  o.go = Math.min(1, k / e, (1 - k) / e);
  return o;
}

const _at = {},
  _body = new THREE.Matrix4(),
  _part = new THREE.Matrix4(),
  _turn = new THREE.Quaternion(),
  _x = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _across = new THREE.Vector3(0, 1, 0);

// Puts the pieces of `f` at the time `t` into `m` (matrices) and `tint` from piece `n` on, sunk by `size` (0 to 1); gives how many there are then.
export function pose(f, t, size, m, tint, n, plain = false) {
  const o = placeOf(f, t, _at),
    H = f.tall,
    W = H * f.wide,
    swing = Math.sin((o.step / (STEP * H)) * 2 * Math.PI) * o.go,
    c = Math.cos(o.a),
    s = Math.sin(o.a);
  // (forward x, left y)
  _body.set(c, -s, 0, o.x, s, c, 0, o.y, 0, 0, size, o.z, 0, 0, 0, 1);
  // A piece from height z0, `h` high (below 0: downwards, its narrow end last), leaning `lean` forward from there.
  const put = (color, x, y, z0, h, dx, dy, lean = 0) => {
    _part.compose(
      _x.set(x * H, y * W, z0 * H),
      _turn.setFromAxisAngle(_across, h < 0 ? Math.PI + lean : lean),
      _s.set(dx * W, dy * W, Math.abs(h) * H)
    );
    _part.premultiply(_body).toArray(m, n * 16);
    // (below 0: it takes the light in this colour, material.js objectTint)
    tint[n * 4] = color[0] * 1.5;
    tint[n * 4 + 1] = color[1] * 1.5;
    tint[n * 4 + 2] = color[2] * 1.5;
    tint[n * 4 + 3] = -1;
    n++;
  };
  const bob = 0.012 * Math.abs(swing);
  // (from afar three pieces will do)
  if (plain) {
    put(f.legs, 0, 0, 0.5, -0.5, 0.13, 0.2);
    put(f.coat, 0, 0, 0.845, f.long ? -0.6 : -0.42, 0.2, 0.3);
    put(f.hood ? f.coat : f.skin, 0, 0, 0.84, 0.17, 0.14, 0.13);
    return n;
  }
  for (const e of [1, -1]) put(f.legs, 0, 0.055 * e, 0.5 - bob, -(0.5 - bob), 0.115, 0.105, -0.42 * swing * e);
  put(f.coat, 0, 0, f.long ? 0.22 : 0.42, f.long ? 0.42 : 0.2, f.long ? 0.22 : 0.18, f.long ? 0.27 : 0.23);
  put(f.coat, 0, 0, 0.845 - bob, -0.33, 0.175, 0.27); // (the chest: wide at the shoulders)
  for (const e of [1, -1]) {
    // (arms swing against the legs; of those who stand some hold theirs before them)
    const bent = f.fold && !f.p ? 0.5 : 0;
    put(f.coat, 0.01, 0.142 * e, 0.815 - bob, bent ? -0.3 : -0.37, 0.085, 0.085, bent ? -bent : 0.4 * swing * e - 0.06);
  }
  put(f.skin, 0.012, 0, 0.845 - bob, 0.155, 0.125, 0.115);
  if (f.hood) put(f.coat, -0.014, 0, 0.83 - bob, 0.185, 0.15, 0.15);
  else put(f.hair, -0.016, 0, 0.905 - bob, 0.105, 0.128, 0.128);
  if (f.bag) put(f.bag, -0.09, 0.02, 0.56, 0.22, 0.13, 0.22);
  return n;
}

// Draws them round the eye. Null where the map has none.
export async function folkView() {
  const text = await fetchText('SF_CO_FOLK.JSON').catch(() => null),
    inst = text && (await loadModel('SF_CO_FOLK0.ALO').catch(() => null));
  let part = null;
  inst?.root.traverse(o => o.isMesh && (part ||= o));
  if (!part) return null;
  const folk = folkOf(JSON.parse(text)),
    most = folk.length * PARTS,
    g = part.geometry.clone(),
    tint = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4);
  g.setAttribute('instanceTint', tint);
  const root = new THREE.InstancedMesh(g, part.material, most);
  root.frustumCulled = false;
  root.visible = false;
  let shown = null;
  return {
    root,
    folk,
    frame(time, dt, eye) {
      // (as the speeders, sflandview.js trafficView: drawn, they glide)
      shown = shown === null || Math.abs(time - shown) > 0.3 ? time : shown + dt + (time - shown) * Math.min(1, dt * 3);
      let n = 0;
      for (const f of folk) {
        const [x, y] = f.p ? [(f.p[0] + f.q[0]) / 2, (f.p[1] + f.q[1]) / 2] : [f.x, f.y];
        if (Math.abs(x - eye.x) > REACH + 200 || Math.abs(y - eye.y) > REACH + 200) continue;
        const o = placeOf(f, shown, _at),
          d = Math.hypot(o.x - eye.x, o.y - eye.y, o.z - eye.z);
        if (d < REACH) n = pose(f, shown, Math.min(1, (REACH - d) / FADE), root.instanceMatrix.array, tint.array, n, d > PLAIN);
      }
      root.visible = n > 0;
      root.count = n;
      if (n) root.instanceMatrix.needsUpdate = tint.needsUpdate = true;
    }
  };
}
