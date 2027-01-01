// The pictures of a packed list (madelist.js): kept as the browser's own small kind (WebP), and made the game's kind of file
// when they are asked for. A block: 'SFWP', what it is (0: colours; 1: colours, and by itself how much is clear, kept
// without loss; 2: relief, the two ways it leans one over the other in grey, and by itself what else it holds, if anything), its width, its mean colour, then each part's
// length and bytes. One that cannot be opened here is that mean colour all over, and the map still comes.
import { blocksOf } from './sflandblocks.js';

export const isPicture = b => b.length > 24 && b[0] === 83 && b[1] === 70 && b[2] === 87 && b[3] === 80;

// The dots of `bytes`, a WebP of `w` by `h`.
async function dotsOf(bytes, w, h) {
  const im = await createImageBitmap(new Blob([bytes], { type: 'image/webp' }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  if (im.width !== w || im.height !== h) throw new Error(`${im.width} by ${im.height}, not ${w} by ${h}`);
  const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  g.drawImage(im, 0, 0);
  im.close();
  return g.getImageData(0, 0, w, h).data;
}

// Half the size; what is clear counts little for the colour, so no edge gets the colour hidden there. `lamps`: the fourth
// number is no clearness but a lamp's, and which copy this is (from 1): the higher one of two of the four dots, never a mean,
// so that from afar single lights are left and no even gloom (as tools/coruscant/dds.mjs does it).
function halved(p, w, clear, lamps) {
  const t = w >> 1,
    q = new Uint8Array(t * t * 4),
    row = w * 4;
  for (let y = 0, i = 0; y < t; y++)
    for (let x = 0, a = y * 2 * row; x < t; x++, a += 8, i += 4) {
      const b = a + 4,
        c = a + row,
        d = c + 4;
      if (!clear || lamps) {
        for (let k = 0; k < 3; k++) q[i + k] = (p[a + k] + p[b + k] + p[c + k] + p[d + k] + 2) >> 2;
        q[i + 3] = 255;
        if (lamps) {
          const by = (Math.imul(x * 73856093 + y * 19349663 + lamps * 83492791, 2654435761) >>> 28) % 12,
            one = by & 3,
            of = k => p[(k & 1 ? (k & 2 ? d : b) : k & 2 ? c : a) + 3];
          q[i + 3] = Math.max(of(one), of((one + 1 + (by >> 2)) & 3));
        }
        continue;
      }
      const e = p[a + 3] + 1,
        f = p[b + 3] + 1,
        g = p[c + 3] + 1,
        h = p[d + 3] + 1,
        s = e + f + g + h;
      for (let k = 0; k < 3; k++) q[i + k] = (p[a + k] * e + p[b + k] * f + p[c + k] * g + p[d + k] * h) / s;
      q[i + 3] = (s - 4) / 4;
    }
  return q;
}

// `rgba`, `n` across, as a file of the game's kind with all its smaller copies.
export function fileOfDots(rgba, n, clear, lamps = false) {
  const all = [];
  for (let s = n, p = rgba; ; p = halved(p, s, clear, lamps && all.length), s >>= 1) {
    all.push(blocksOf(p, s, s, clear));
    if (s === 1) break;
  }
  const out = new Uint8Array(128 + all.reduce((s, b) => s + b.length, 0)),
    v = new DataView(out.buffer);
  [0x20534444, 124, 0xa1007, n, n, all[0].length, 0, all.length].forEach((x, i) => v.setUint32(i * 4, x, true));
  [32, 4, clear ? 0x35545844 : 0x31545844].forEach((x, i) => v.setUint32(76 + i * 4, x, true));
  v.setUint32(108, 0x401008, true);
  let at = 128;
  for (const b of all) {
    out.set(b, at);
    at += b.length;
  }
  return out;
}

const plain = (kind, mean) => {
  const p = new Uint8Array(64);
  // (leaves that cannot be cut out are better not seen than seen as boards)
  for (let i = 0; i < 64; i += 4) p.set([...(kind === 2 ? [128, 128, 255] : mean), kind === 1 ? 0 : 255], i);
  return fileOfDots(p, 4, kind === 1);
};

export async function pictureFile(name, b) {
  const v = new DataView(b.buffer, b.byteOffset, b.length),
    kind = v.getUint32(4, true),
    n = v.getUint32(8, true),
    mean = [...b.subarray(12, 15)],
    long = [v.getUint32(16, true), v.getUint32(20, true)],
    parts = [b.subarray(24, 24 + long[0]), b.subarray(24 + long[0], 24 + long[0] + long[1])];
  try {
    if (kind === 2) {
      const d = await dotsOf(parts[0], n, n * 2),
        out = new Uint8Array(n * n * 4),
        low = n * n * 4;
      for (let i = 0; i < low; i += 4) {
        const x = d[i] / 127.5 - 1,
          y = d[low + i] / 127.5 - 1;
        out[i] = d[i];
        out[i + 1] = d[low + i];
        out[i + 2] = 128 + 127.5 * Math.sqrt(Math.max(0, 1 - x * x - y * y));
        out[i + 3] = 255;
      }
      if (long[1]) {
        const a = await dotsOf(parts[1], n, n);
        for (let i = 0; i < out.length; i += 4) out[i + 3] = a[i];
      }
      return fileOfDots(out, n, !!long[1], true);
    }
    const d = await dotsOf(parts[0], n, n);
    // (a browser that guards what a page can read back gives other colours than were drawn)
    const sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) sum[c] += d[i + c];
    if (sum.some((s, c) => Math.abs(s / (n * n) - mean[c]) > 6)) throw new Error('not the colours it was made of');
    if (kind === 1) {
      const a = await dotsOf(parts[1], n, n);
      for (let i = 0; i < d.length; i += 4) d[i + 3] = a[i];
    }
    return fileOfDots(d, n, kind === 1);
  } catch (e) {
    console.warn('picture', name, e?.message || e);
    return plain(kind, mean);
  }
}
