// A picture's dots as the blocks a graphics card reads: used where land pictures are made (sflandtexwork.js) and where those
// of a map of our own are unpacked (madelistpic.js).
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// `rgba` as DXT5 blocks, or with `clear` false as DXT1 ones, which have no alpha and are half as long. The page has one for all kinds (ddsmips.js); this one is many times as quick, which counts when a
// battle waits for a hundred pictures. Each block's colours lie on the line that runs through most of them.
export function blocksOf(rgba, W, H, clear = true) {
  const bw = Math.max(1, (W + 3) >> 2),
    bh = Math.max(1, (H + 3) >> 2),
    long = clear ? 16 : 8,
    out = new Uint8Array(bw * bh * long),
    R = new Float32Array(16),
    G = new Float32Array(16),
    Q = new Float32Array(16),
    A = new Uint8Array(16);
  let p = 0;
  for (let by = 0; by < bh; by++)
    for (let bx = 0; bx < bw; bx++, p += long) {
      let mr = 0,
        mg = 0,
        mb = 0,
        lo = 255,
        hi = 0;
      for (let i = 0; i < 16; i++) {
        const x = Math.min(W - 1, bx * 4 + (i & 3)),
          o = (Math.min(H - 1, by * 4 + (i >> 2)) * W + x) * 4,
          a = rgba[o + 3];
        mr += R[i] = rgba[o];
        mg += G[i] = rgba[o + 1];
        mb += Q[i] = rgba[o + 2];
        A[i] = a;
        if (a < lo) lo = a;
        if (a > hi) hi = a;
      }
      if (clear) {
        out[p] = hi;
        out[p + 1] = lo;
      }
      if (clear && hi > lo) {
        const step = 7 / (hi - lo);
        for (let half = 0; half < 2; half++) {
          let bits = 0;
          for (let i = 0; i < 8; i++) {
            const k = ((A[half * 8 + i] - lo) * step + 0.5) | 0;
            bits |= (k === 7 ? 0 : k === 0 ? 1 : 8 - k) << (3 * i);
          }
          out[p + 2 + half * 3] = bits;
          out[p + 3 + half * 3] = bits >> 8;
          out[p + 4 + half * 3] = bits >> 16;
        }
      }
      mr /= 16;
      mg /= 16;
      mb /= 16;
      let xx = 0,
        xy = 0,
        xz = 0,
        yy = 0,
        yz = 0,
        zz = 0;
      for (let i = 0; i < 16; i++) {
        const r = (R[i] -= mr),
          g = (G[i] -= mg),
          b = (Q[i] -= mb);
        xx += r * r;
        xy += r * g;
        xz += r * b;
        yy += g * g;
        yz += g * b;
        zz += b * b;
      }
      let vr = 1,
        vg = 1,
        vb = 1;
      for (let k = 0; k < 4; k++) {
        const r = xx * vr + xy * vg + xz * vb,
          g = xy * vr + yy * vg + yz * vb,
          b = xz * vr + yz * vg + zz * vb,
          m = Math.max(Math.abs(r), Math.abs(g), Math.abs(b));
        if (m < 1e-6) break;
        vr = r / m;
        vg = g / m;
        vb = b / m;
      }
      const l = 1 / Math.sqrt(vr * vr + vg * vg + vb * vb);
      vr *= l;
      vg *= l;
      vb *= l;
      let s0 = 1e9,
        s1 = -1e9;
      for (let i = 0; i < 16; i++) {
        const t = R[i] * vr + G[i] * vg + Q[i] * vb;
        if (t < s0) s0 = t;
        if (t > s1) s1 = t;
      }
      const pack = t => (Math.round((clamp(mr + vr * t, 0, 255) * 31) / 255) << 11) | (Math.round((clamp(mg + vg * t, 0, 255) * 63) / 255) << 5) | Math.round((clamp(mb + vb * t, 0, 255) * 31) / 255);
      let a = pack(s1),
        b = pack(s0);
      if (a < b) [a, b] = [b, a];
      const c = p + long - 8;
      out[c] = a;
      out[c + 1] = a >> 8;
      out[c + 2] = b;
      out[c + 3] = b >> 8;
      if (a === b) continue;
      const r0 = ((a >> 11) * 255) / 31,
        g0 = (((a >> 5) & 63) * 255) / 63,
        b0 = ((a & 31) * 255) / 31;
      let dr = ((b >> 11) * 255) / 31 - r0,
        dg = (((b >> 5) & 63) * 255) / 63 - g0,
        db = ((b & 31) * 255) / 31 - b0;
      const f = 3 / (dr * dr + dg * dg + db * db);
      dr *= f;
      dg *= f;
      db *= f;
      const from = (mr - r0) * dr + (mg - g0) * dg + (mb - b0) * db + 0.5;
      let bits = 0;
      for (let i = 0; i < 16; i++) {
        const t = R[i] * dr + G[i] * dg + Q[i] * db + from;
        // (first end, second end, then the two between)
        bits |= (t < 1 ? 0 : t < 2 ? 2 : t < 3 ? 3 : 1) << (2 * i);
      }
      out[c + 4] = bits;
      out[c + 5] = bits >> 8;
      out[c + 6] = bits >> 16;
      out[c + 7] = bits >> 24;
    }
  return out;
}
