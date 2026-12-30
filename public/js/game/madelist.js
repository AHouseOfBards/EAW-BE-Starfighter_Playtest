// The files of a map of our own, written from its packed list (tools/coruscant/pack.mjs makes it): the same bytes the
// game's own model files have, so that everything that reads a model reads these. A place in the list is a whole number of
// steps (a power of two of a unit), so a corner is exactly the same number in every browser: nothing here that a battle
// meets is worked out. Only the way a face looks (its normal and how its picture lies) is, and that is for the eye alone.
//
// The list: 'SFM2', how many files, then of each its name, where its block starts, how long it is; the blocks, each on its
// own deflated (with a checksum, which the browser tests). A block that is not a model's is the file itself, or a picture (madelistpic.js). A model's: how many meshes, then of each its name, its material as the model file has it, and its columns.
import { isPicture, pictureFile } from './madelistpic.js';

const END = true;
export class Reader {
  constructor(bytes, at = 0) {
    this.b = bytes;
    this.v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.at = at;
  }
  u32() {
    const x = this.v.getUint32(this.at, END);
    this.at += 4;
    return x;
  }
  bytes(n) {
    const x = this.b.subarray(this.at, this.at + n);
    this.at += n;
    return x;
  }
  text() {
    return new TextDecoder('latin1').decode(this.bytes(this.u32()));
  }
  // `n` whole numbers, their bytes in columns, those above the first `wide` left out.
  ints(n, signed = true) {
    const wide = this.u32(),
      out = new Int32Array(n);
    for (let k = 0; k < wide; k++) {
      const col = this.bytes(n);
      for (let i = 0; i < n; i++) out[i] |= col[i] << (8 * k);
    }
    if (signed) for (let i = 0; i < n; i++) out[i] = (out[i] >>> 1) ^ -(out[i] & 1);
    return out;
  }
}
// Its table: name to [from, long].
export function tableOf(bytes) {
  const r = new Reader(bytes);
  if (r.u32() !== 0x324d4653) throw new Error('not a list of models');
  const n = r.u32(),
    out = new Map();
  for (let i = 0; i < n; i++) out.set(r.text(), [r.u32(), r.u32()]);
  return out;
}

const F = 32; // (numbers to a corner in the model file)
export const TONE = 256; // (steps to 1 in the colours of a mesh with lamps in it)
// The columns of a mesh as the corners and triangles of a model file.
export function cornersOf(r) {
  const nv = r.u32(),
    nt = r.u32(),
    step = 1 / r.u32(),
    fine = 1 / r.u32(),
    has = r.u32(),
    V = new Float32Array(nv * F),
    idx = new Uint16Array(nt * 3);
  for (let a = 0; a < 3; a++) {
    const c = r.ints(nv);
    for (let i = 0, x = 0; i < nv; i++) V[i * F + a] = (x += c[i]) * step;
  }
  for (let a = 0; a < 2; a++) {
    const c = r.ints(nv);
    for (let i = 0, x = 0; i < nv; i++) V[i * F + 6 + a] = (x += c[i]) * fine;
  }
  const back = r.ints(nt * 3, false);
  for (let i = 0, next = 0; i < back.length; i++) {
    idx[i] = next - back[i];
    if (!back[i]) next++;
  }
  // how each corner looks: 1: its normal is given, 2: it is its face's, turned round; 4: how its picture lies is given; 8: mirrored
  const how = r.ints(nv, false),
    many = r.u32(),
    given = [r.ints(many), r.ints(many), r.ints(many)];
  if (has & 1)
    for (let a = 0; a < 4; a++) {
      const c = r.ints(nv, false);
      for (let i = 0; i < nv; i++) V[i * F + 20 + a] = c[i] / (has & 2 ? TONE : 255);
    }
  else for (let i = 0; i < nv; i++) V.fill(1, i * F + 20, i * F + 24);
  look(V, idx, how, given);
  return { V, idx };
}

const unit = (x, y, z) => {
  const l = Math.sqrt(x * x + y * y + z * z) || 1;
  return [x / l, y / l, z / l];
};
// The normal of the triangle a, b, c (places in V), and the way its picture's width runs over it.
export function faceLook(V, a, b, c) {
  const [ex, ey, ez] = [V[b] - V[a], V[b + 1] - V[a + 1], V[b + 2] - V[a + 2]],
    [fx, fy, fz] = [V[c] - V[a], V[c + 1] - V[a + 1], V[c + 2] - V[a + 2]],
    n = unit(ey * fz - ez * fy, ez * fx - ex * fz, ex * fy - ey * fx),
    [u1, v1, u2, v2] = [V[b + 6] - V[a + 6], V[b + 7] - V[a + 7], V[c + 6] - V[a + 6], V[c + 7] - V[a + 7]],
    d = u1 * v2 - u2 * v1;
  // (one colour all over: any way will do)
  if (Math.abs(d) < 1e-12) return [n, Math.abs(n[2]) > 0.6 ? [1, 0, 0] : unit(-n[1], n[0], 0)];
  const s = d < 0 ? -1 : 1;
  return [n, unit(s * (ex * v2 - fx * v1), s * (ey * v2 - fy * v1), s * (ez * v2 - fz * v1))];
}
function look(V, idx, how, given) {
  const done = new Uint8Array(how.length);
  let g = 0;
  const N = new Map();
  // (what is given stands in the corners' own order)
  for (let i = 0; i < how.length; i++) {
    const at = {};
    if (how[i] & 1) at.n = unit(given[0][g] / 32767, given[1][g] / 32767, given[2][g++] / 32767);
    if (how[i] & 4) at.t = unit(given[0][g] / 32767, given[1][g] / 32767, given[2][g++] / 32767);
    if (at.n || at.t) N.set(i, at);
  }
  for (let k = 0; k < idx.length; k += 3) {
    if (done[idx[k]] && done[idx[k + 1]] && done[idx[k + 2]]) continue;
    const [fn, ft] = faceLook(V, idx[k] * F, idx[k + 1] * F, idx[k + 2] * F);
    for (let e = 0; e < 3; e++) {
      const i = idx[k + e];
      if (done[i]) continue;
      done[i] = 1;
      const own = N.get(i),
        n = own?.n || (how[i] & 2 ? fn.map(x => -x) : fn),
        t = own?.t || ft,
        s = how[i] & 8 ? 1 : -1,
        o = i * F;
      for (let a = 0; a < 3; a++) {
        V[o + 3 + a] = n[a];
        V[o + 14 + a] = t[a];
        V[o + 17 + a] = s * (n[(a + 1) % 3] * t[(a + 2) % 3] - n[(a + 2) % 3] * t[(a + 1) % 3]);
      }
    }
  }
}

// ---- the model file
const bytesOf = a => new Uint8Array(a.buffer, a.byteOffset, a.byteLength),
  text = s => Uint8Array.from([...s, '\0'], c => c.charCodeAt(0)),
  u32 = (...v) => bytesOf(new Uint32Array(v)),
  mini = (t, b) => join([Uint8Array.of(t, b.length), b]),
  // (one long run of parts, put together once at the end: a corner's bytes are copied a single time)
  run = parts => parts.flat(Infinity),
  long = parts => parts.reduce((s, p) => s + p.length, 0),
  chunk = (type, body, box = false) => {
    const parts = run([body]);
    return [u32(type, (long(parts) | (box ? 0x80000000 : 0)) >>> 0), ...parts];
  };
function join(parts) {
  const all = run([parts]),
    out = new Uint8Array(long(all));
  let at = 0;
  for (const p of all) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
const room = (n, ...v) => {
  const out = new Uint8Array(n);
  out.set(u32(...v));
  return out;
};
// The bytes of the model whose block (opened) is `bytes`.
export function modelOf(bytes) {
  const r = new Reader(bytes),
    n = r.u32(),
    meshes = [];
  for (let k = 0; k < n; k++) {
    const name = r.text(),
      material = r.bytes(r.u32()),
      kind = r.text(),
      { V, idx } = cornersOf(r),
      box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    for (let i = 0; i < V.length; i += F)
      for (let a = 0; a < 3; a++) {
        if (V[i + a] < box[a]) box[a] = V[i + a];
        if (V[i + a] > box[a + 3]) box[a + 3] = V[i + a];
      }
    const info = room(128, 1);
    info.set(bytesOf(new Float32Array(box)), 4);
    meshes.push(
      chunk(
        0x400,
        [
          chunk(0x401, text(name)),
          chunk(0x402, info),
          chunk(0x10100, material, true),
          chunk(
            0x10000,
            [
              chunk(0x10001, room(128, V.length / F, idx.length / 3)),
              chunk(0x10002, text(kind)),
              chunk(0x10005, bytesOf(V)),
              chunk(0x10004, bytesOf(idx))
            ],
            true
          )
        ],
        true
      )
    );
  }
  const root = chunk(0x203, text('Root')),
    place = chunk(0x205, [bytesOf(new Int32Array([-1, 1])), bytesOf(new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]))]);
  return join([
    chunk(0x200, [chunk(0x201, room(128, 1)), chunk(0x202, [root, place], true)], true),
    meshes,
    chunk(
      0x600,
      [chunk(0x601, [mini(1, u32(n)), mini(4, u32(0))]), ...meshes.map((_, i) => chunk(0x602, [mini(2, u32(i)), mini(3, u32(0))]))],
      true
    )
  ]);
}
// The bytes of a picture from its columns (pack.mjs picked), or the block itself where it is the picture.
export function pictureOf(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (v.getUint32(0, END) !== 0x50424453) return bytes;
  const long = v.getUint32(4, END),
    n = v.getUint32(8, END),
    out = new Uint8Array(128 + n * long),
    c = long - 8;
  out.set(bytes.subarray(12, 140));
  let at = 140;
  const column = () => bytes.subarray(at, (at += n));
  if (c) {
    for (let k = 0; k < 2; k++) for (let i = 0, x = 0, q = column(); i < n; i++) out[128 + i * long + k] = x += q[i];
    for (let k = 2; k < 8; k++) for (let i = 0, q = column(); i < n; i++) out[128 + i * long + k] = q[i];
  }
  const C = Array.from({ length: 6 }, column),
    most = [31, 63, 31];
  for (let i = 0, was = [0, 0, 0]; i < n; i++) {
    const b = [0, 0, 0];
    for (let a = 0; a < 3; a++) {
      was[a] = (was[a] + C[2 * a][i]) & most[a];
      b[a] = (was[a] + C[2 * a + 1][i]) & most[a];
    }
    const o = 128 + i * long + c,
      p = (was[0] << 11) | (was[1] << 5) | was[2],
      q = (b[0] << 11) | (b[1] << 5) | b[2];
    out[o] = p;
    out[o + 1] = p >> 8;
    out[o + 2] = q;
    out[o + 3] = q >> 8;
  }
  for (let k = 4; k < 8; k++) for (let i = 0, q = column(); i < n; i++) out[128 + i * long + c + k] = q[i];
  return out;
}
// A file from its block, unpacked: a model or a picture kept without loss is written from it; anything else (a text, another picture) is the block.
export const fileOf = (name, block) => (/\.ALO$/i.test(name) ? modelOf(block) : /\.DDS$/i.test(name) ? pictureOf(block) : block);
// The same from the whole list `bytes`: opens the block of the file `name` with the browser's own unpacking.
export async function writeFile(bytes, table, name) {
  const at = table.get(name);
  if (!at) return null;
  const open = new Blob([bytes.subarray(at[0], at[0] + at[1])]).stream().pipeThrough(new DecompressionStream('deflate'));
  const block = new Uint8Array(await new Response(open).arrayBuffer());
  return isPicture(block) ? pictureFile(name, block) : fileOf(name, block);
}
// The file `name` of the list at `url`, as its bytes; null where there is no list, or none of that name in it. `alive` is
// told of every piece of the list that comes in. A list that stops coming, or is broken, fails (and is not asked for again
// until forgetLists).
const lists = new Map(),
  SILENT = 30000;
const open = async (url, alive) => {
  const stop = new AbortController();
  let late = 0;
  const wait = () => {
    clearTimeout(late);
    late = setTimeout(() => stop.abort(new Error('the list stopped coming')), SILENT);
    alive?.();
  };
  wait();
  try {
    const r = await fetch(url, { signal: stop.signal });
    if (!r.ok || r.status === 204) return null;
    const parts = [],
      from = r.body.getReader();
    for (let p; !(p = await from.read()).done; wait()) parts.push(p.value);
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    return { bytes, table: tableOf(bytes) };
  } finally {
    clearTimeout(late);
  }
};
export async function listedHere(url, name, alive) {
  if (!lists.has(url)) lists.set(url, open(url, alive));
  const l = await lists.get(url),
    out = l && (await writeFile(l.bytes, l.table, name));
  return out ? out.buffer : null;
}
export const forgetLists = () => lists.clear();
