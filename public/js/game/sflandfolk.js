// People on a land map of our own: some stand about, some walk to and fro, a few are droids. They are only looked at: no shot
// and no craft meets them, no pilot knows of them, and the battle never asks for them. Where they are comes from the battle's
// clock alone, so nothing is sent. Each looks like one of a few figures (KINDS), and all who look alike are one draw, plainer
// from PLAIN on. Where they stand comes with the map (SF_CO_FOLK.JSON).
import * as THREE from 'three';
import { loadModel } from '../model.js';
import { fetchText } from '../vfs.js';
import { rand } from './sflandmade.js';

export const REACH = 1150, // (from here on none is drawn; they are four dots high there, and have sunk away over the last FADE units)
  PLAIN = 200,
  FADE = 160,
  KINDS = ['FOLK0', 'FOLK1', 'FOLK2', 'FOLK3', 'FOLK4', 'FOLK5', 'FOLK6', 'FOLK7', 'FOLK8', 'FOLK9', 'DROID0', 'DROID1', 'DROID2'], // (their files: SF_CO_<kind>.ALO, and _F from afar)
  PEOPLE = 10; // (so many of them are people, the rest droids)
const SPEED = 2.1, // (units a second: 1.25 m)
  REST = 5, // (how long one stops at either end of the way, and turns round)
  STEP = 2.2, // (two steps, in units)
  DROIDS = 0.09; // (how many of all)

// The people of `places`: { stand: [x, y, z, way they look] each, walk: [from, to, z] each }.
export function folkOf(places) {
  const r = rand(4711);
  let last = 0;
  const one = own => {
    // (never the same figure twice in a row: neighbours in the list are neighbours in the street)
    let kind = r() < DROIDS ? PEOPLE + Math.floor(r() * (KINDS.length - PEOPLE)) : Math.floor(r() * PEOPLE);
    if (kind === last && kind < PEOPLE) kind = (kind + 1 + Math.floor(r() * (PEOPLE - 1))) % PEOPLE;
    last = kind;
    const light = 0.78 + r() * 0.3,
      warm = (r() - 0.5) * 0.16;
    return {
      ...own,
      kind,
      droid: kind >= PEOPLE,
      tall: 0.93 + r() * 0.13,
      tint: [light * (1 + warm), light, light * (1 - warm)],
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
  _m = new THREE.Matrix4(),
  _turn = new THREE.Quaternion(),
  _lean = new THREE.Quaternion(),
  _p = new THREE.Vector3(),
  _s = new THREE.Vector3(),
  _up = new THREE.Vector3(0, 0, 1),
  _ahead = new THREE.Vector3(1, 0, 0);

// Puts `f` at the time `t` into `m` (matrices) and `tint` at place `n`, sunk by `size` (0 to 1).
export function pose(f, t, size, m, tint, n, o = placeOf(f, t, _at)) {
  const walk = f.droid ? 0 : o.go,
    step = (o.step / STEP) * 2 * Math.PI;
  // (a step: a little higher over the leg one stands on, and over to its side; it looks along x)
  _turn.setFromAxisAngle(_up, o.a).multiply(_lean.setFromAxisAngle(_ahead, 0.035 * walk * Math.sin(step)));
  _m.compose(
    _p.set(o.x, o.y, o.z + 0.045 * walk * (1 - Math.cos(2 * step)) * 0.5 * size),
    _turn,
    _s.set(f.tall, f.tall, f.tall * size)
  ).toArray(m, n * 16);
  tint[n * 4] = f.tint[0];
  tint[n * 4 + 1] = f.tint[1];
  tint[n * 4 + 2] = f.tint[2];
  tint[n * 4 + 3] = -1; // (it takes the light in this colour, material.js objectTint)
}

// All who look alike, near or from afar: the meshes of one file, drawn together.
async function crowdOf(file, most) {
  const inst = await loadModel(file).catch(() => null),
    parts = [];
  inst?.root.traverse(o => o.isMesh && parts.push(o));
  if (!parts.length) return null;
  const tint = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4),
    at = new THREE.InstancedBufferAttribute(new Float32Array(most * 16), 16);
  return {
    n: 0,
    tint,
    at,
    meshes: parts.map(p => {
      const g = p.geometry.clone();
      g.setAttribute('instanceTint', tint);
      const mesh = new THREE.InstancedMesh(g, p.material, most);
      mesh.instanceMatrix = at;
      mesh.frustumCulled = false;
      mesh.visible = false;
      return mesh;
    })
  };
}

// Draws them round the eye. Null where the map has none.
export async function folkView() {
  const text = await fetchText('SF_CO_FOLK.JSON').catch(() => null);
  if (!text) return null;
  const folk = folkOf(JSON.parse(text)),
    crowds = await Promise.all(
      KINDS.map(async (k, i) => {
        const most = folk.filter(f => f.kind === i).length;
        if (!most) return null;
        const near = await crowdOf(`SF_CO_${k}.ALO`, most);
        return near && [near, (await crowdOf(`SF_CO_${k}_F.ALO`, most)) ?? near];
      })
    );
  if (!crowds.some(Boolean)) return null;
  const root = new THREE.Group(),
    all = [...new Set(crowds.filter(Boolean).flat())];
  root.add(...all.flatMap(c => c.meshes));
  // (the middle of where each is, and who is near enough to the place `from` that they may be drawn within NEAR of it: the
  // city has very many, and most are never near)
  const NEAR = 100,
    mid = new Float32Array(folk.flatMap(f => (f.p ? [(f.p[0] + f.q[0]) / 2, (f.p[1] + f.q[1]) / 2] : [f.x, f.y]))),
    has = folk.map(f => !!crowds[f.kind]);
  let shown = null,
    from = null,
    close = [];
  const closeTo = eye => {
    if (from && Math.abs(eye.x - from.x) < NEAR && Math.abs(eye.y - from.y) < NEAR) return;
    from = { x: eye.x, y: eye.y };
    close = [];
    const far = REACH + 200 + NEAR;
    for (let i = 0; i < has.length; i++)
      if (has[i] && Math.abs(mid[i * 2] - from.x) <= far && Math.abs(mid[i * 2 + 1] - from.y) <= far) close.push(i);
  };
  return {
    root,
    folk,
    // (`sees`: whether a ball is in the picture: who is not is not worked out)
    frame(time, dt, eye, sees = null) {
      // (as the speeders, sflandview.js trafficView: drawn, they glide)
      shown = shown === null || Math.abs(time - shown) > 0.3 ? time : shown + dt + (time - shown) * Math.min(1, dt * 3);
      for (const c of all) c.n = 0;
      closeTo(eye);
      for (const i of close) {
        if (Math.abs(mid[i * 2] - eye.x) > REACH + 200 || Math.abs(mid[i * 2 + 1] - eye.y) > REACH + 200) continue;
        const f = folk[i];
        const o = placeOf(f, shown, _at),
          d = Math.hypot(o.x - eye.x, o.y - eye.y, o.z - eye.z);
        if (d >= REACH || (sees && !sees(o.x, o.y, o.z, 12))) continue;
        const c = crowds[f.kind][d > PLAIN ? 1 : 0];
        pose(f, shown, Math.min(1, (REACH - d) / FADE), c.at.array, c.tint.array, c.n++, o);
      }
      for (const c of all) {
        for (const mesh of c.meshes) {
          mesh.visible = c.n > 0;
          mesh.count = c.n;
        }
        if (c.n) c.at.needsUpdate = c.tint.needsUpdate = true;
      }
    }
  };
}
