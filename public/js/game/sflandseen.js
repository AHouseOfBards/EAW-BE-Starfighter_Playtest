// What can be seen of a city's crowd (sflandcrowd.js) from down in its streets, worked out ahead of time from the map itself: for
// each cell of the air between the houses the boxes of the city of which any piece is in sight from in or near it, whichever
// way one looks. What stands behind the walls of a street is then not sent to the card at all: it was half to nine tenths of
// all that is drawn there. By place alone, never by the last picture, so nothing comes late round a corner. From where nothing
// is known, over the roofs or inside a house, all is drawn as ever; and as well when the city is not the one it was made for.
//
// The file: 'SEE1', the city's sign (signOf), how wide and high a cell, the first cell's
// corner (3), how many cells each way (3), how many boxes; the boxes (3 numbers of 16 bits); then for each cell how many boxes, and which:
// each as so many on from the one before, 7 bits to a byte. It is made anew after each build of the city.
import { fetchBinary } from '../vfs.js';

const MAGIC = 0x31454553;

// What file `name` (packed by gzip) knows of the city whose blocks are `blocks`, or null: all of it is drawn then.
export async function seenFor(name, blocks) {
  try {
    const packed = await fetchBinary(name, { keep: false }),
      seen = packed && Seen.of(new Uint8Array(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), blocks);
    if (!seen) console.log(name + (packed ? ' was made for another build of the city: nothing is left out' : ' is not there: nothing is left out'));
    return seen || null;
  } catch (e) {
    console.log(name + ': ' + (e?.message || e));
    return null;
  }
}

// A number for the pieces of `blocks` (sflandcrowd.js blocksOf): another where any box has more or fewer, or others.
export function signOf(blocks) {
  let h = 2166136261;
  const put = v => (h = Math.imul(h ^ (v | 0), 16777619));
  for (const b of [...blocks].sort((p, q) => p.key - q.key)) for (const v of [...b.box, b.many, b.corners]) put(v);
  return h >>> 0;
}

export class Seen {
  // `bytes`: the file; `blocks`: the city's as it is now. Null if it is not for these.
  static of(bytes, blocks) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (bytes.byteLength < 48 || v.getUint32(0, true) !== MAGIC || v.getUint32(4, true) !== signOf(blocks)) return null;
    return new Seen(bytes, v, blocks);
  }

  constructor(bytes, v, blocks) {
    const n = i => v.getInt32(8 + i * 4, true);
    [this.wide, this.high] = [n(0), n(1)];
    this.from = [n(2), n(3), n(4)];
    this.many = [n(5), n(6), n(7)];
    const boxes = n(8),
      by = new Map(blocks.map((b, i) => [b.box.join(), i]));
    this.bytes = bytes;
    this.of = Int32Array.from({ length: boxes }, (_, i) => by.get([0, 1, 2].map(k => v.getInt16(44 + i * 6 + k * 2, true)).join()) ?? -1);
    // (where each cell's list begins)
    this.starts = new Uint32Array(this.many[0] * this.many[1] * this.many[2]);
    this.at = 44 + boxes * 6;
    for (let c = 0; c < this.starts.length; c++) {
      this.starts[c] = this.at;
      for (let k = this.next(); k > 0; k--) this.next();
    }
    this.on = new Uint8Array(blocks.length);
    this.cell = -1;
  }

  next() {
    let x = 0;
    for (let k = 0; ; k += 7) {
      const b = this.bytes[this.at++];
      x |= (b & 127) << k;
      if (b < 128) return x;
    }
  }

  // The cell the eye is in, or -1 where nothing is known.
  cellOf({ x, y, z }) {
    const { from, many, wide, high } = this,
      i = Math.floor((x - from[0]) / wide),
      j = Math.floor((y - from[1]) / wide),
      k = Math.floor((z - from[2]) / high);
    if (i < 0 || j < 0 || k < 0 || i >= many[0] || j >= many[1] || k >= many[2]) return -1;
    const c = (k * many[1] + j) * many[0] + i;
    return this.bytes[this.starts[c]] ? c : -1;
  }

  // Which blocks can be seen from cell `c`: 1 or 0 for each.
  blocksFrom(c) {
    if (c === this.cell) return this.on;
    this.cell = c;
    this.on.fill(0);
    this.at = this.starts[c];
    for (let k = this.next(), b = -1; k > 0; k--) {
      b += this.next();
      if (this.of[b] >= 0) this.on[this.of[b]] = 1;
    }
    return this.on;
  }
}
