// What stands in the streets of a city (sflandcity.js) in a raid on the ground: lamps, speeders parked along the walls,
// goods, road blocks, statues, landing pads, and a few wrecks that burn. Only to be seen: the battle knows nothing of it,
// so all of it is low, thin, or close by a wall. The same on every page. The models are the game's own, by their files.
import * as THREE from 'three';
import { loadModel } from '../model.js';
import { placed } from './sflandthings.js';
import { pick } from './sflandcity.js';

// Each kind's models, how long the longest side of one is (units; `up` its height instead, `size` all three), how far off
// it is drawn, and whether it varies in colour.
const crates = [1, 2, 3, 6, 7, 10, 21, 27].map(n => `W_crates${String(n).padStart(2, '0')}.alo`);
const KINDS = {
  lamp: { files: ['W_UrbanStreetLite.ALO'], up: 27, far: 2000 },
  parked: { files: ['NV_Sandspeeder.alo', 'NV_SwampSpeeder.alo'], long: 17, far: 1100, tint: true },
  truck: { files: ['RV_GallofreeHTT26.alo'], long: 30, far: 1400 },
  goods: { files: crates, long: 9, far: 700 },
  block: { files: ['W_UrbanHalfWall_B.ALO'], long: 34, far: 1500 },
  statue: { files: ['W_UrbanObiStatue.ALO', 'W_UrbanPalpStatue.ALO', 'W_UrbanOddStatue.ALO'], up: 44, far: 3000 },
  paving: { files: ['W_UrbanSquare_D.ALO'], size: [120, 120, 1], far: 3000 },
  pad: { files: ['W_UrbanBlock_A.ALO'], size: [62, 62, 3.5], far: 3000 },
  landed: { files: ['UV_TyLander_Landing.alo', 'EV_LambdaShuttle_Landing.alo'], long: 40, far: 2000 },
  wreck: { files: ['RV_Snowspeeder_dmg.ALO'], long: 13, far: 1100 }
};
// How far past the battle there are any, and how many wrecks burn.
const PAST = 1400,
  WRECKS = 12;
// How far in from a wall each stands, and how far apart lamps are.
const IN = { lamp: 13, parked: 19, goods: 15, statue: 22 },
  LAMPS = 140;
// How dark the patch under a thing is, and how much wider than the thing.
const UNDER = 0.72,
  ROUND = 1.5;

// (no side's colour)
const PLAIN = new THREE.Color(0.5, 0.36, 0.27);

// Where each stands: `{ kind, n, x, y, turn, up }`, `n` which of its models, `turn` in degrees, `up` how far over the
// ground. `army`: the kinds of vehicle the side that holds the city has.
function placesOf(land, busy, army) {
  const P = land.city,
    out = [],
    most = land.halfX + PAST;
  const clear = (x, y, z, r) =>
    [[1, 0], [0, 1], [0.7, 0.7], [0.7, -0.7]].every(([a, b]) => land.things.hit(x - a * r, y - b * r, z, x + a * r, y + b * r, z) < 0 && land.things.hit(x + a * r, y + b * r, z, x - a * r, y - b * r, z) < 0);
  const free = (x, y, room) =>
    P.kindAt(x, y) === 'street' &&
    [0, 1, 2, 3].every(k => Math.abs(land.heightAt(x + (k < 2 ? (k ? 1 : -1) * room : 0), y + (k > 1 ? (k > 2 ? 1 : -1) * room : 0)) - land.heightAt(x, y)) < 1) &&
    clear(x, y, land.heightAt(x, y) + 5, room) &&
    !busy.some(b => Math.hypot(b.x - x, b.y - y) < (b.r || 60) + room);
  const add = (kind, u, x, y, turn, room, up = 0) => {
    if (Math.max(Math.abs(x), Math.abs(y)) > most || !free(x, y, room)) return false;
    out.push({ kind, n: Math.floor(u * (KINDS[kind]?.files || army).length), x, y, turn, up });
    return true;
  };
  // `m` pieces of goods about (x, y), some alone and some close together.
  const stack = (x, y, m, u) => {
    for (let k = 0; k < m; k++) {
      const a = k * 2.4 + 6 * u(0),
        r = k ? 8 + 5 * Math.sqrt(k) * (0.7 + 0.6 * u(20 + k)) : 0;
      add('goods', (u(1) + k * 0.31 + 0.2 * u(30 + k)) % 1, x + Math.cos(a) * r, y + Math.sin(a) * r, 90 * Math.floor(4 * u(40 + k)) + (u(50 + k) - 0.5) * 30, 4);
    }
  };
  // One side of a piece of street: from `a` to `b` along it, its wall at `w`, the street on the side `s` (1 or -1);
  // `up`: it runs along y. `u` gives its numbers from 0 to 1.
  const side = (a, b, w, s, up, wide, u) => {
    const at = (v, d) => (up ? [w + s * d, v] : [v, w + s * d]),
      along = up ? 90 : 0,
      n = Math.max(1, Math.round((b - a) / LAMPS)),
      step = (b - a) / n;
    if (wide || s > 0) for (let k = 0; k < n; k++) add('lamp', 0, ...at(a + (k + 0.5 + (s > 0 ? 0 : 0.25)) * step, IN.lamp), along, 2);
    // (a row of speeders, all one way round, some places empty)
    if (u(1) < (wide ? 0.8 : 0.4)) {
      const from = a + 40 + (b - a - 180) * u(2),
        m = 2 + Math.floor(u(3) * (wide ? 7 : 5));
      for (let k = 0; k < m; k++) if (u(10 + k) > 0.2) add('parked', u(20 + k), ...at(from + k * 25, IN.parked), along + (s > 0 ? 0 : 180) + (u(30 + k) - 0.5) * 7, 9);
    }
    // (one that unloads, its goods behind it)
    if (wide && u(8) < 0.45) {
      const v = a + 60 + (b - a - 120) * u(9);
      if (add('truck', 0, ...at(v, IN.parked + 3), along + (u(4) < 0.5 ? 180 : 0), 17)) stack(...at(v + 34, IN.goods), 2 + Math.floor(u(7) * 2), k => u(140 + k));
    }
    // (goods by a door)
    if (u(5) < (wide ? 0.55 : 0.3)) stack(...at(a + 30 + (b - a - 90) * u(6), IN.goods + 5), 3 + Math.floor(u(7) * 4), k => u(40 + k));
  };
  // A road block across the end of a street `wide` across, at (x, y): pieces in two rows, with ways through.
  const across = (x, y, wide, up, u) => {
    const n = Math.floor((wide - 24) / 40);
    for (let k = 0; k < n; k++) {
      const d = (k - (n - 1) / 2) * 40,
        e = k % 2 ? 26 : 0;
      add('block', 0, up ? x + d : x + e, up ? y + e : y + d, (up ? 90 : 0) + (u(k) - 0.5) * 12, 14);
    }
  };
  // What a square has about its target: walls in short arcs round it, open towards the streets that lead to it; lamps along
  // the edges; and in each quarter a paved patch with vehicles of the side that holds it, or goods.
  const yard = (i, j, u) => {
    const x0 = P.across[i][1],
      x1 = P.across[i + 1][0],
      y0 = P.along[j][1],
      y1 = P.along[j + 1][0],
      x = (x0 + x1) / 2,
      y = (y0 + y1) / 2,
      s = land.standing.find(q => Math.hypot(q.x - x, q.y - y) < 60),
      R = s?.stage === 3 ? 190 : 118;
    for (let q = 0; q < 4; q++) {
      const a = (q + 0.5) * (Math.PI / 2);
      for (let k = -1; k < 2; k++) {
        const b = a + (k * 39) / R;
        if (u(50 + q * 3 + k) > 0.12) add('block', 0, x + Math.cos(b) * R, y + Math.sin(b) * R, (b * 180) / Math.PI + (u(70 + q * 3 + k) - 0.5) * 8, 12);
      }
    }
    for (const [ax, ay, bx, by] of [
      [x0, y0, x1, y0],
      [x1, y0, x1, y1],
      [x1, y1, x0, y1],
      [x0, y1, x0, y0]
    ]) {
      const n = Math.round(Math.hypot(bx - ax, by - ay) / 130);
      for (let k = 0; k < n; k++) add('lamp', 0, ax + ((bx - ax) * k) / n, ay + ((by - ay) * k) / n, 0, 2);
    }
    for (let q = 0; q < 4; q++) {
      const sx = q & 1 ? 1 : -1,
        sy = q & 2 ? 1 : -1,
        px = x + sx * ((x1 - x0) / 2 - 78),
        py = y + sy * ((y1 - y0) / 2 - 78);
      if ((x1 - x0) / 2 - 78 < 100 || (y1 - y0) / 2 - 78 < 100 || q === Math.floor(u(1) * 4)) continue;
      if (Math.hypot(px - x, py - y) < R + 66) continue;
      add('paving', 0, px, py, 90 * q, 60);
      if (army.length && u(90 + q) < 0.72) {
        const n = u(94 + q),
          wide = Math.max(30, 1.15 * army[Math.floor(n * army.length)].long),
          m = Math.min(2 + Math.floor(u(98 + q) * 2), 1 + Math.floor(100 / wide)),
          face = 90 * Math.floor(u(102 + q) * 4),
          c = Math.cos((face * Math.PI) / 180),
          e = Math.sin((face * Math.PI) / 180);
        for (let k = 0; k < m; k++) {
          const d = (k - (m - 1) / 2) * wide;
          add('army', n, px - e * d, py + c * d, face, 15, 1);
        }
        stack(px + sx * 40, py - sy * 46, 3, k => u(110 + q * 9 + k));
      } else for (const d of [-24, 26]) stack(px + d, py + d * 0.6 * sy, 4 + Math.floor(3 * u(106 + q)), k => u(150 + q * 9 + d + k));
    }
  };
  for (const [L, M, up] of [
    [P.across, P.along, true],
    [P.along, P.across, false]
  ])
    for (let i = 1; i + 1 < L.length; i++) {
      const [a, b, wide] = L[i];
      if (Math.min(Math.abs(a), Math.abs(b)) > most) continue;
      for (let j = 0; j + 1 < M.length; j++) {
        const from = M[j][1],
          to = M[j + 1][0];
        if (Math.min(Math.abs(from), Math.abs(to)) > most) continue;
        if (!wide && (up ? P.joined(i, j, false) : P.joined(j, i, true))) continue;
        const square = k => (up ? P.isSquare(k, j) : P.isSquare(j, k)),
          u = s => k => pick(i * 2 + (up ? 1 : 0), j * 2 + s, 100 + k);
        // (no wall by a square)
        if (!square(i - 1)) side(from, to, a, 1, up, wide, u(0));
        if (!square(i)) side(from, to, b, -1, up, wide, u(1));
        const mid = (a + b) / 2,
          v = u(0)(90);
        if (v < 0.1) across(up ? mid : from + 30, up ? from + 30 : mid, b - a, up, k => u(1)(80 + k));
      }
    }
  // The squares: statues at the corners across from them, and a pad with a craft on it in one or two of its own.
  for (let i = 1; i + 1 < P.across.length; i++)
    for (let j = 1; j + 1 < P.along.length; j++) {
      if (!P.isSquare(i, j)) continue;
      const x = [P.across[i][0], P.across[i + 1][1]],
        y = [P.along[j][0], P.along[j + 1][1]],
        u = k => pick(i, j, 300 + k),
        which = u(0);
      for (const a of [0, 1]) for (const b of [0, 1]) add('statue', which, x[a] + (a ? -IN.statue : IN.statue), y[b] + (b ? -IN.statue : IN.statue), a ? 180 : 0, 9);
      yard(i, j, u);
      const first = Math.floor(u(1) * 4);
      for (let k = 0, n = 0; k < 4 && n < 1 + (u(2) < 0.4 ? 1 : 0); k++) {
        const c = (first + k) % 4,
          px = c & 1 ? P.across[i + 1][0] - 62 : P.across[i][1] + 62,
          py = c & 2 ? P.along[j + 1][0] - 50 : P.along[j][1] + 50;
        if (!add('pad', 0, px, py, 0, 48)) continue;
        n++;
        out.push({ kind: 'landed', n: Math.floor(u(3 + k) * 2), x: px, y: py, turn: 90 * Math.floor(u(7 + k) * 4) });
        for (let q = 0; q < 4; q++) add('goods', u(20 + q + k * 4), px + (c & 1 ? -58 : 58), py - 18 + q * 12, 90 * q + 8 * u(40 + q), 4);
      }
    }
  // The wrecks, in the wide streets about the raid's targets.
  for (let k = 0, n = 0; k < 300 && n < WRECKS; k++) {
    const s = land.standing[k % land.standing.length],
      a = pick(k, 1, 400) * Math.PI * 2,
      r = 420 + 900 * pick(k, 2, 400),
      x = s.x + Math.cos(a) * r,
      y = s.y + Math.sin(a) * r;
    if (P.room(x, y) < 30 || out.some(o => Math.hypot(o.x - x, o.y - y) < (o.kind === 'wreck' ? 700 : 24)) || !add('wreck', 0, x, y, 360 * pick(k, 3, 400), 12)) continue;
    n++;
  }
  return out;
}

// All of it, for the view to draw: `{ list, fires }`, `list` as propsOf (sflandview.js) wants it. `busy`: where the ground
// battle's scenes are (sflandfight.js), which it keeps clear of; `army`: its kinds of vehicle of the side that holds the
// city, `{ file, colour, k, long }`. `under`: the dark patches on the ground, a mesh for each tile of the map.
export async function dressStreets(land, busy = [], army = []) {
  const sizes = new Map();
  const load = async file => {
    if (sizes.has(file)) return;
    const inst = await loadModel(file).catch(() => null);
    let box = null;
    if (inst) {
      inst.root.updateMatrixWorld(true);
      box = new THREE.Box3();
      for (const [name, m] of inst.meshByName) if (m.visible !== false && !/SHADOW|COLLISION|STEALTH|BLAST|MUZZLE/i.test(name)) box.expandByObject(m);
      if (box.isEmpty()) box = null;
    }
    sizes.set(file, box);
  };
  // (a mod may be without some of them)
  const have = {};
  for (const [k, { files }] of Object.entries(KINDS)) {
    for (const f of files) await load(f);
    have[k] = files.filter(f => sizes.get(f));
  }
  const list = [],
    fires = [],
    under = [];
  for (const o of placesOf(land, busy, army)) {
    if (o.kind === 'army') {
      const r = army[o.n],
        z = land.heightAt(o.x, o.y) + o.up,
        t = { type: { name: 'Street_army', far: 2600 }, file: r.file, x: o.x, y: o.y, z, rot: [0, 0, o.turn], scale: r.k, colour: r.colour };
      t.m = placed(t).m;
      list.push(t);
      under.push([o.x, o.y, z, o.turn, r.long * 0.62, r.long]);
      continue;
    }

    const K = KINDS[o.kind],
      files = have[o.kind];
    if (!files.length || (o.kind === 'pad' && !have.landed.length)) continue;
    const file = files[o.n % files.length],
      b = sizes.get(file),
      size = K.size && [0, 1, 2].map(k => K.size[k] / (b.max.getComponent(k) - b.min.getComponent(k))),
      scale = size ? size[2] : K.up ? K.up / (b.max.z - b.min.z) : K.long / Math.max(b.max.x - b.min.x, b.max.y - b.min.y),
      z = land.heightAt(o.x, o.y) - b.min.z * scale + (o.up || 0) + (o.kind === 'landed' ? KINDS.pad.size[2] : o.kind === 'wreck' ? -1.2 : K.size ? -0.4 : 0),
      t = { type: { name: 'Street_' + o.kind, far: K.far }, file, x: o.x, y: o.y, z, rot: [0, 0, o.turn], scale, size, colour: PLAIN };
    if (K.tint) {
      const l = 0.6 + 0.6 * pick(o.x, o.y, 500),
        w = pick(o.x, o.y, 501) - 0.5;
      t.tint = [l * (1 + 0.5 * w), l, l * (1 - 0.5 * w)];
    }
    t.m = placed(t).m;
    list.push(t);
    // (what stands on a quarter turn already: placed)
    if (o.kind !== 'paving') under.push([o.x, o.y, z + b.min.z * scale, o.turn, (b.max.y - b.min.y) * (size ? size[1] : scale), (b.max.x - b.min.x) * (size ? size[0] : scale)]);
    if (o.kind === 'wreck') fires.push({ x: o.x, y: o.y, z: land.heightAt(o.x, o.y) + 3, heading: 0.7, size: 5 + 2 * pick(o.x, o.y, 502), p: pick(o.x, o.y, 503) });
  }
  return { list, fires, under: patches(under) };
}

// The patches under things, `[x, y, z, turn, along, across]` each: soft and dark, so that a thing in the shade, or too small
// for the sun's shadows, still stands on the ground.
function patches(rows, TILE = 1600) {
  const S = 64,
    cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const g = cv.getContext('2d'),
    im = g.createImageData(S, S);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      // (dark as far as the thing goes, then less and less to the edge)
      const d = [i, j].map(v => Math.max(0, (Math.abs(((v + 0.5) / S) * 2 - 1) - 0.5 / ROUND) / (1 - 0.5 / ROUND))),
        k = Math.max(0, 1 - Math.hypot(d[0], d[1])) ** 1.6;
      im.data.set([k * 255, k * 255, k * 255, 255], (j * S + i) * 4);
    }
  g.putImageData(im, 0, 0);
  const map = new THREE.CanvasTexture(cv),
    // (what is under it keeps all but the picture's share of its light)
    material = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(UNDER, UNDER, UNDER), transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcColorFactor }),
    tiles = new Map();
  map.colorSpace = THREE.NoColorSpace;
  for (const r of rows) {
    const k = [0, 1].map(a => Math.floor(r[a] / TILE)),
      key = k.join();
    if (!tiles.has(key)) tiles.set(key, { x: (k[0] + 0.5) * TILE, y: (k[1] + 0.5) * TILE, wide: TILE, far: 1100, rows: [] });
    tiles.get(key).rows.push(r);
  }
  for (const t of tiles.values()) {
    const pos = [],
      uv = [],
      idx = [];
    for (const [x, y, z, turn, along, across] of t.rows) {
      const c = Math.cos((turn * Math.PI) / 180),
        s = Math.sin((turn * Math.PI) / 180),
        o = pos.length / 3;
      for (const [a, b] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1]
      ]) {
        const p = a * (along * 0.5 * ROUND + 1.5),
          q = b * (across * 0.5 * ROUND + 1.5);
        pos.push(x + c * p - s * q, y + s * p + c * q, z + 0.7);
        uv.push((a + 1) / 2, (b + 1) / 2);
      }
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(uv), 2));
    g.setIndex(idx);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = 1;
    mesh.visible = false;
    t.meshes = [mesh];
  }
  return [...tiles.values()];
}
