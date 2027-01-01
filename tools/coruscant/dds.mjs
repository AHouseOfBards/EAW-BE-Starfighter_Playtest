// Writes a picture as a .dds file: DXT1, or DXT5 with its fourth channel, with all its smaller copies.
const to565 = (r, g, b) =>
  (Math.min(31, Math.round((r * 31) / 255)) << 11) |
  (Math.min(63, Math.round((g * 63) / 255)) << 5) |
  Math.min(31, Math.round((b * 31) / 255));
const from565 = c => [((c >> 11) * 255) / 31, (((c >> 5) & 63) * 255) / 63, ((c & 31) * 255) / 31];

function colours(px, out, o) {
  // the two ends: along the way its sixteen dots spread most
  const mean = [0, 0, 0];
  for (let i = 0; i < 16; i++) for (let c = 0; c < 3; c++) mean[c] += px[i * 4 + c] / 16;
  const m = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 16; i++) {
    const r = px[i * 4] - mean[0],
      g = px[i * 4 + 1] - mean[1],
      b = px[i * 4 + 2] - mean[2];
    m[0] += r * r;
    m[1] += r * g;
    m[2] += r * b;
    m[3] += g * g;
    m[4] += g * b;
    m[5] += b * b;
  }
  let v = [1, 1, 1];
  for (let k = 0; k < 6; k++) {
    const w = [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[1] * v[0] + m[3] * v[1] + m[4] * v[2], m[2] * v[0] + m[4] * v[1] + m[5] * v[2]],
      l = Math.hypot(...w);
    if (l < 1e-6) break;
    v = w.map(a => a / l);
  }
  let lo = Infinity,
    hi = -Infinity;
  for (let i = 0; i < 16; i++) {
    const d = (px[i * 4] - mean[0]) * v[0] + (px[i * 4 + 1] - mean[1]) * v[1] + (px[i * 4 + 2] - mean[2]) * v[2];
    lo = Math.min(lo, d);
    hi = Math.max(hi, d);
  }
  const at = d => to565(...mean.map((a, c) => Math.max(0, Math.min(255, a + v[c] * d)))),
    in_ = (hi - lo) / 24;
  let a = at(hi - in_),
    b = at(lo + in_);
  // In a dark block one step of 5 bits is a step the eye sees (at night such a wall is lit three times over): its two ends are
  // moved step by step, in each colour alone, for as long as the block comes nearer to the picture.
  if (mean[0] + mean[1] + mean[2] < 180) {
    const miss = e => {
      const [p, q] = [e.slice(0, 3), e.slice(3)].map(v => [(v[0] * 255) / 31, (v[1] * 255) / 63, (v[2] * 255) / 31]);
      let sum = 0;
      const own = [0, 0, 0];
      for (let i = 0; i < 16; i++) {
        let least = Infinity,
          d;
        for (let k = 0; k < 4; k++) {
          const w = k / 3,
            x = [0, 1, 2].map(c => p[c] + (q[c] - p[c]) * w - px[i * 4 + c]),
            l = x[0] ** 2 + x[1] ** 2 + x[2] ** 2;
          if (l < least) [least, d] = [l, x];
        }
        sum += least;
        for (let c = 0; c < 3; c++) own[c] += d[c];
      }
      return sum + (own[0] ** 2 + own[1] ** 2 + own[2] ** 2) / 4; // (the tint of the whole block counts more than one dot)
    };
    const parts = c => [c >> 11, (c >> 5) & 63, c & 31],
      e = [...parts(a), ...parts(b)];
    let least = miss(e);
    for (let turn = 0, better = true; better && turn < 6; turn++) {
      better = false;
      for (let c = 0; c < 6; c++)
        for (const d of [-1, 1]) {
          const v = e[c] + d;
          if (v < 0 || v > (c % 3 === 1 ? 63 : 31)) continue;
          e[c] = v;
          const m = miss(e);
          if (m < least - 1e-6) (least = m), (better = true);
          else e[c] = v - d;
        }
    }
    [a, b] = [0, 3].map(k => (e[k] << 11) | (e[k + 1] << 5) | e[k + 2]);
  }
  if (a < b) [a, b] = [b, a];
  if (a === b) a < 65535 ? a++ : b--;
  const p = from565(a),
    q = from565(b),
    four = [p, q, p.map((x, c) => (2 * x + q[c]) / 3), p.map((x, c) => (x + 2 * q[c]) / 3)];
  let bits = 0;
  for (let i = 15; i >= 0; i--) {
    let best = 0,
      least = Infinity;
    for (let k = 0; k < 4; k++) {
      const e = (px[i * 4] - four[k][0]) ** 2 + (px[i * 4 + 1] - four[k][1]) ** 2 + (px[i * 4 + 2] - four[k][2]) ** 2;
      if (e < least) [least, best] = [e, k];
    }
    bits = ((bits << 2) | best) >>> 0;
  }
  out.writeUInt16LE(a, o);
  out.writeUInt16LE(b, o + 2);
  out.writeUInt32LE(bits, o + 4);
}
function fourth(px, out, o) {
  let hi = 0,
    lo = 255;
  for (let i = 0; i < 16; i++) {
    hi = Math.max(hi, px[i * 4 + 3]);
    lo = Math.min(lo, px[i * 4 + 3]);
  }
  hi = Math.round(hi);
  lo = Math.round(lo);
  out[o] = hi;
  out[o + 1] = lo;
  let bits = 0n;
  if (hi > lo)
    for (let i = 15; i >= 0; i--) {
      const t = Math.round(((hi - px[i * 4 + 3]) / (hi - lo)) * 7);
      bits = (bits << 3n) | BigInt(t <= 0 ? 0 : t >= 7 ? 1 : t + 1);
    }
  for (let k = 0; k < 6; k++) out[o + 2 + k] = Number((bits >> BigInt(8 * k)) & 255n);
}

// `data`: w x h dots of four numbers, 0 to 255. `alpha`: whether to keep the fourth. `unit`: they are directions, and each
// smaller copy's are made as long as one again, and the fourth number is a lamp's (citysurface.js): never a mean of two, but
// the higher one of two of the four dots, so that from afar single lights are left and no even gloom. `far`: by how much of what is missing each smaller copy's fourth number
// goes up, so that a mesh still reads as a sheet from afar.
export function dds(data, w, h, alpha = false, unit = false, far = null) {
  const size = alpha ? 16 : 8,
    parts = [];
  let mips = 0,
    px = Float32Array.from(data);
  for (let a = w, b = h; ; ) {
    mips++;
    const bw = Math.max(1, (a + 3) >> 2),
      bh = Math.max(1, (b + 3) >> 2),
      out = Buffer.alloc(bw * bh * size),
      block = new Float32Array(64);
    for (let j = 0; j < bh; j++)
      for (let i = 0; i < bw; i++) {
        for (let y = 0; y < 4; y++)
          for (let x = 0; x < 4; x++) {
            const s = (Math.min(b - 1, j * 4 + y) * a + Math.min(a - 1, i * 4 + x)) * 4;
            for (let c = 0; c < 4; c++) block[(y * 4 + x) * 4 + c] = px[s + c];
            if (far) block[(y * 4 + x) * 4 + 3] += (255 - px[s + 3]) * (far[mips - 1] ?? far.at(-1));
          }
        const o = (j * bw + i) * size;
        if (alpha) fourth(block, out, o);
        colours(block, out, o + size - 8);
      }
    parts.push(out);
    if (a === 1 && b === 1) break;
    const na = Math.max(1, a >> 1),
      nb = Math.max(1, b >> 1),
      next = new Float32Array(na * nb * 4);
    for (let y = 0; y < nb; y++)
      for (let x = 0; x < na; x++) {
        const o = (y * na + x) * 4;
        for (const [dx, dy] of [
          [0, 0],
          [1, 0],
          [0, 1],
          [1, 1]
        ]) {
          const s = (Math.min(b - 1, y * 2 + dy) * a + Math.min(a - 1, x * 2 + dx)) * 4;
          for (let c = 0; c < 4; c++) next[o + c] += px[s + c] / 4;
        }
        if (unit) {
          const n = [0, 1, 2].map(c => next[o + c] / 127.5 - 1),
            l = Math.hypot(...n) || 1;
          for (let c = 0; c < 3; c++) next[o + c] = (n[c] / l + 1) * 127.5;
          const by = (Math.imul(x * 73856093 + y * 19349663 + mips * 83492791, 2654435761) >>> 28) % 12,
            one = by & 3,
            two = (one + 1 + (by >> 2)) & 3,
            of = k => px[(Math.min(b - 1, y * 2 + (k >> 1)) * a + Math.min(a - 1, x * 2 + (k & 1))) * 4 + 3];
          next[o + 3] = Math.max(of(one), of(two));
        }
      }
    px = next;
    a = na;
    b = nb;
  }
  const head = Buffer.alloc(128);
  head.write('DDS ', 0, 'latin1');
  for (const [at, v] of [
    [4, 124],
    [8, 0xa1007],
    [12, h],
    [16, w],
    [20, Math.max(1, (w + 3) >> 2) * Math.max(1, (h + 3) >> 2) * size],
    [28, mips],
    [76, 32],
    [80, 4],
    [108, 0x401008]
  ])
    head.writeUInt32LE(v, at);
  head.write(alpha ? 'DXT5' : 'DXT1', 84, 'latin1');
  return Buffer.concat([head, ...parts]);
}
