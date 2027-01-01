import assert from 'node:assert/strict';

// A land map asks for the same pictures again and again while it loads, for its trees, leaves, distant woods and ground:
// each file is fetched once and kept, or a large map takes twice as long to load.
const reads = new Map();
const u32 = (...values) => new Uint8Array(new Uint32Array(values).buffer);

// a 1x1 uncompressed 32-bit DDS
const dds = u32(
  0x20534444,
  124,
  0x100f,
  1,
  1,
  4,
  0,
  1,
  ...Array(11).fill(0),
  32,
  0x41,
  0,
  32,
  0xff0000,
  0xff00,
  0xff,
  0xff000000,
  0x1000,
  0,
  0,
  0,
  0,
  0xffffffff
);
const files = new Map([['DATA\\ART\\TEXTURES\\LEAF.DDS', dds]]);
globalThis.SWR_OVERLAY = {
  names: [],
  read: async key => {
    reads.set(key, (reads.get(key) || 0) + 1);
    return files.get(key)?.slice().buffer ?? null;
  }
};
const { dotsOf } = await import('../public/js/game/sflandsky.js');
const { smallsOf } = await import('../public/js/game/sflandtex.js');

for (let i = 0; i < 3; i++) assert.equal((await dotsOf('leaf.dds')).w, 1);
await smallsOf('leaf.dds').catch(() => null);
assert.equal(reads.get([...files.keys()][0]), 1);

console.log('land pictures: a file asked for again and again is fetched once');
process.exit(0);
