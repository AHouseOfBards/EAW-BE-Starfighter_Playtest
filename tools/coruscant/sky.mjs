// Coruscant's sky: a dome of our own, and its picture, painted here. The sun stands low along the canyon.
import { rand } from './paint.mjs';
import { Shape, aloOf } from './shape.mjs';

export const SUN = [14, 11]; // degrees round from +x, and up
const HORIZON = [0.98, 0.7, 0.45],
  MIDDLE = [0.56, 0.44, 0.42],
  TOP = [0.2, 0.26, 0.36],
  GOLD = [1, 0.78, 0.45],
  W = 2048,
  H = 1024, // from straight up at its top down to below the horizon
  LOW = -0.35; // how far down it goes (radians)
const DEG = Math.PI / 180;

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function cloudNoise() {
  const r = rand(4711),
    N = 128,
    g = Float32Array.from({ length: N * N }, () => r()),
    at = (x, y, per) => {
      const i = Math.floor(x),
        j = Math.floor(y),
        a = smooth(0, 1, x - i),
        b = smooth(0, 1, y - j),
        q = (p, o) => g[(((o % N) + N) % N) * N + ((((p % per) + per) % per) % N)];
      return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b;
    };
  return (u, v) => {
    let s = 0,
      k = 0.5;
    for (let o = 0, per = 8; o < 6; o++, per *= 2, k *= 0.55) s += k * at(u * per, v * per * 2.6 + o * 17, per);
    return s / 1.08;
  };
}
// The picture, as an uncompressed .dds (a compressed one shows steps in so soft a sky).
export function skyPicture() {
  const n = cloudNoise(),
    r = rand(9),
    [a0, e0] = SUN.map(v => v * DEG),
    sun = [Math.cos(a0) * Math.cos(e0), Math.sin(a0) * Math.cos(e0), Math.sin(e0)],
    levels = [new Uint8Array(W * H * 4)];
  for (let j = 0; j < H; j++) {
    const up = Math.PI / 2 - ((j + 0.5) / H) * (Math.PI / 2 - LOW);
    for (let i = 0; i < W; i++) {
      const a = ((i + 0.5) / W) * 2 * Math.PI,
        d = [Math.cos(a) * Math.cos(up), Math.sin(a) * Math.cos(up), Math.sin(up)],
        s = Math.max(0, d[0] * sun[0] + d[1] * sun[1] + d[2] * sun[2]),
        z = Math.max(0, d[2]),
        k = Math.min(1, z / 0.16),
        m = smooth(0.08, 0.7, z),
        side = 0.5 + 0.5 * smooth(-0.8, 1, d[0] * sun[0] + d[1] * sun[1]);
      let c = [0, 1, 2].map(q => (HORIZON[q] * (1 - k) + MIDDLE[q] * k) * (1 - m) + TOP[q] * m).map(v => v * side);
      // long thin clouds, lit from below on the sun's side
      const u = i / W,
        v = Math.sqrt(z),
        cloud = smooth(0.5, 0.74, n(u, v)) * smooth(0.05, 0.16, z) * (1 - 0.55 * smooth(0.4, 0.9, z)),
        glow = 0.35 + 0.65 * s ** 3,
        under = smooth(0.42, 0.62, n(u, v + 0.012)) - 0.35;
      c = c.map((x, q) => x + (([0.86, 0.5, 0.36][q] * glow + [0.2, 0.17, 0.2][q]) * (0.75 + 0.5 * under) - x) * 0.72 * cloud);
      c = c.map((x, q) => x + GOLD[q] * (s ** 40 * 0.42 * (1 - 0.4 * cloud) + s ** 1400 * 1.6));
      const o = (j * W + i) * 4,
        noise = r() - 0.5;
      // (blue first, as these files have it)
      for (let q = 0; q < 3; q++) levels[0][o + 2 - q] = Math.max(0, Math.min(255, 255 * c[q] + noise));
      levels[0][o + 3] = 255;
    }
  }
  let w = W,
    h = H;
  while (w > 4 && h > 4) {
    const src = levels.at(-1),
      out = new Uint8Array((w / 2) * (h / 2) * 4);
    for (let y = 0; y < h / 2; y++) for (let x = 0; x < w / 2; x++) for (let q = 0; q < 4; q++) out[(y * (w / 2) + x) * 4 + q] = (src[(y * 2 * w + x * 2) * 4 + q] + src[(y * 2 * w + x * 2 + 1) * 4 + q] + src[((y * 2 + 1) * w + x * 2) * 4 + q] + src[((y * 2 + 1) * w + x * 2 + 1) * 4 + q]) / 4;
    levels.push(out);
    w /= 2;
    h /= 2;
  }
  const head = Buffer.alloc(128);
  head.write('DDS ', 0);
  [124, 0x2100f, H, W, W * 4, 0, levels.length].forEach((v, k) => head.writeUInt32LE(v, 4 + k * 4));
  [32, 0x41, 0, 32, 0xff0000, 0xff00, 0xff, 0xff000000].forEach((v, k) => head.writeUInt32LE(v >>> 0, 76 + k * 4));
  head.writeUInt32LE(0x401008, 108);
  return Buffer.concat([head, ...levels.map(l => Buffer.from(l))]);
}
// The dome, seen from inside.
export function skyDome(R = 6000) {
  const s = new Shape('sky'),
    N = 48,
    M = 16,
    p = (i, j) => {
      // (the game turns a sky by a quarter)
      const a = (i / N) * 2 * Math.PI - Math.PI / 2,
        up = Math.PI / 2 - (j / M) * (Math.PI / 2 - LOW);
      return [R * Math.cos(a) * Math.cos(up), R * Math.sin(a) * Math.cos(up), R * Math.sin(up)];
    };
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) s.quad([p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)], [[i / N, j / M], [i / N, (j + 1) / M], [(i + 1) / N, (j + 1) / M], [(i + 1) / N, j / M]], 'sky');
  return s;
}
