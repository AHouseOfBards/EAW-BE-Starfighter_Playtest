// Packs the files of a map of our own into one list (public/js/game/madelist.js writes them from it again); the map
// itself, the .TED, stays a file of its own.
// node tools/coruscant/pack.mjs <folder with .ALO, .DDS and .JSON> <list> [steps to a unit, 64]
// node tools/coruscant/pack.mjs --files <list> <folder>: writes the ordinary files from it, the ones every browser writes
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { deflateSync, inflateSync } from 'node:zlib';
import { TONE, faceLook, fileOf, modelOf, pictureOf, tableOf } from '../../public/js/game/madelist.js';

const F = 32,
  FINE = 16384;
class Writer {
  constructor() {
    this.parts = [];
  }
  u32(...v) {
    for (const x of v) this.parts.push(Buffer.from(new Uint32Array([x]).buffer));
  }
  bytes(b) {
    this.parts.push(Buffer.from(b));
  }
  text(s) {
    this.u32(s.length);
    this.bytes(Buffer.from(s, 'latin1'));
  }
  // whole numbers, their lowest bytes first, then the next: only as many columns as are needed
  ints(a, signed = true) {
    const z = Uint32Array.from(a, x => (signed ? (x << 1) ^ (x >> 31) : x) >>> 0),
      most = z.reduce((m, x) => Math.max(m, x), 0),
      wide = most === 0 ? 0 : most < 256 ? 1 : most < 65536 ? 2 : most < 1 << 24 ? 3 : 4;
    this.u32(wide);
    for (let k = 0; k < wide; k++) this.bytes(Uint8Array.from(z, x => (x >>> (8 * k)) & 255));
  }
  all() {
    return Buffer.concat(this.parts);
  }
}
const chunks = (b, at = 0, end = b.length) => {
  const out = [];
  while (at < end) {
    const type = b.readUInt32LE(at),
      n = b.readUInt32LE(at + 4) & 0x7fffffff;
    out.push({ type, from: at + 8, to: at + 8 + n });
    at += 8 + n;
  }
  return out;
};
const steps = a => a.map((x, i) => (i ? x - a[i - 1] : x));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function packed(b, STEP = 64) {
  const w = new Writer(),
    meshes = chunks(b).filter(c => c.type === 0x400);
  w.u32(meshes.length);
  for (const m of meshes) {
    const own = Object.fromEntries(chunks(b, m.from, m.to).map(c => [c.type, c])),
      data = Object.fromEntries(chunks(b, own[0x10000].from, own[0x10000].to).map(c => [c.type, c])),
      cut = c => new Uint8Array(b.subarray(c.from, c.to)).buffer,
      V = new Float32Array(cut(data[0x10005])),
      idx = new Uint16Array(cut(data[0x10004])),
      nv = V.length / F,
      col = a => Array.from({ length: nv }, (_, i) => V[i * F + a]),
      whole = (a, k) => col(a).map(x => Math.round(x * k));
    w.text(b.toString('latin1', own[0x401].from, own[0x401].to - 1));
    w.u32(own[0x10100].to - own[0x10100].from);
    w.bytes(b.subarray(own[0x10100].from, own[0x10100].to));
    w.text(b.toString('latin1', data[0x10002].from, data[0x10002].to - 1));
    const colour = [20, 21, 22, 23].some(a => col(a).some(x => x !== 1));
    // (a lamp's colour, and what marks it as one, go over 1: those of such a mesh are kept in finer and wider steps)
    const over = colour && [20, 21, 22, 23].some(a => col(a).some(x => x < 0 || x > 1));
    w.u32(nv, idx.length / 3, STEP, FINE, colour ? (over ? 3 : 1) : 0);
    const P = [0, 1, 2].map(a => whole(a, STEP)),
      U = [6, 7].map(a => whole(a, FINE));
    for (const c of [...P, ...U]) w.ints(steps(c));
    let next = 0;
    w.ints(
      Array.from(idx, i => (i === next ? (next++, 0) : next - i)),
      false
    );
    // what the writer would make of each corner's look by itself, and what has to be given
    const Q = new Float32Array(V.length);
    P.forEach((c, a) => c.forEach((x, i) => (Q[i * F + a] = x / STEP)));
    U.forEach((c, a) => c.forEach((x, i) => (Q[i * F + 6 + a] = x / FINE)));
    const how = new Array(nv).fill(0),
      seen = new Uint8Array(nv),
      given = Array.from({ length: nv }, () => []);
    for (let k = 0; k < idx.length; k += 3) {
      const [fn, ft] = faceLook(Q, idx[k] * F, idx[k + 1] * F, idx[k + 2] * F);
      for (let e = 0; e < 3; e++) {
        const i = idx[k + e];
        if (seen[i]++) continue;
        const o = i * F,
          n = [...V.subarray(o + 3, o + 6)],
          t = [...V.subarray(o + 14, o + 17)],
          s = [...V.subarray(o + 17, o + 20)],
          near = dot(n, fn);
        if (Math.abs(near) < 0.998) (how[i] |= 1), given[i].push(n);
        else if (near < 0) how[i] |= 2;
        if (dot(t, ft) < 0.99) (how[i] |= 4), given[i].push(t);
        if (dot(s, [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]]) > 0) how[i] |= 8;
      }
    }
    w.ints(how, false);
    const g = given.flat();
    w.u32(g.length);
    for (let a = 0; a < 3; a++) w.ints(g.map(q => Math.round(q[a] * 32767)));
    if (colour)
      for (let a = 0; a < 4; a++)
        w.ints(
          col(20 + a).map(x => Math.round(over ? Math.max(0, x) * TONE : x * 255)),
          false
        );
  }
  const out = w.all();
  // (a model with more in it than this list has room for must not lose it unseen)
  if (modelOf(out).length !== b.length) throw new Error('this model has parts the list cannot hold');
  return out;
}
// A picture in blocks (DXT1, DXT5) as its columns: the like of every block together, its colours as steps from the block
// before. Another kind of picture stays the file it is.
export function picked(b) {
  const four = b.toString('latin1', 84, 88),
    long = { DXT1: 8, DXT5: 16 }[four];
  if (b.toString('latin1', 0, 4) !== 'DDS ' || !long || (b.length - 128) % long) return b;
  const n = (b.length - 128) / long,
    w = new Writer(),
    at = (i, k) => b[128 + i * long + k],
    c = long - 8,
    column = f => w.bytes(Uint8Array.from({ length: n }, (_, i) => f(i) & 255));
  w.u32(0x50424453, long, n);
  w.bytes(b.subarray(0, 128));
  if (c) {
    for (const k of [0, 1]) column(i => at(i, k) - (i ? at(i - 1, k) : 0));
    for (let k = 2; k < 8; k++) column(i => at(i, k));
  }
  const col = (i, k) => (i < 0 ? 0 : at(i, c + k) | (at(i, c + k + 1) << 8)),
    three = x => [x >> 11, (x >> 5) & 63, x & 31];
  // (the first colour from that of the block before, the second from the first; red and blue have 5 bits, green 6)
  for (let a = 0; a < 3; a++) {
    column(i => three(col(i, 0))[a] - three(col(i - 1, 0))[a]);
    column(i => three(col(i, 2))[a] - three(col(i, 0))[a]);
  }
  for (let k = 4; k < 8; k++) column(i => at(i, c + k));
  const out = w.all();
  if (!Buffer.from(pictureOf(out)).equals(b)) throw new Error('this picture does not come back whole');
  return out;
}
export function listOf(files, step) {
  const names = Object.keys(files).sort(),
    blocks = names.map(n => deflateSync(/\.ALO$/.test(n) ? packed(files[n], step) : /\.DDS$/.test(n) ? picked(files[n]) : files[n], { level: 9 })),
    head = new Writer();
  let at = 8 + names.reduce((s, n) => s + 12 + n.length, 0);
  head.u32(0x324d4653, names.length);
  names.forEach((n, i) => {
    head.text(n);
    head.u32(at, blocks[i].length);
    at += blocks[i].length;
  });
  return Buffer.concat([head.all(), ...blocks]);
}
if (process.argv[1]?.replace(/\\/g, '/').endsWith('coruscant/pack.mjs')) {
  const args = process.argv.slice(2);
  if (args[0] === '--files') {
    const list = readFileSync(args[1]);
    for (const [name, [at, long]] of tableOf(list))
      writeFileSync(args[2] + '/' + name, fileOf(name, inflateSync(list.subarray(at, at + long))));
    console.log(tableOf(list).size, 'files written');
  } else {
    const [dir, to, step] = args,
      files = {};
    for (const f of readdirSync(dir)) if (/\.(ALO|DDS|JSON)$/i.test(f)) files[f.toUpperCase()] = readFileSync(dir + '/' + f);
    const list = listOf(files, step ? Number(step) : 64);
    writeFileSync(to, list);
    console.log(
      Object.keys(files).length,
      'files,',
      (Object.values(files).reduce((s, b) => s + b.length, 0) / 1e6).toFixed(1),
      'MB; the list',
      (list.length / 1e6).toFixed(2),
      'MB'
    );
  }
}
