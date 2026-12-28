// Coruscant's sky: a dome of our own, and its picture, painted here. The sun stands low along the canyon.
import { rand } from './paint.mjs';
import { Shape, aloOf } from './shape.mjs';

export const SUN = [14, 11]; // degrees round from +x, and up
export const HIGH = [38, 47]; // the sun by day
export const MOON = [-140, 38];
// Its sky by the time of day: low down, over that and straight up, what is about the sun or the moon, the clouds where that
// light falls on them and where not, how much darker the side away from it is, stars, and how wide the picture is.
const SKIES = {
  dusk: { horizon: [1, 0.74, 0.48], away: [0.5, 0.47, 0.49], middle: [0.56, 0.44, 0.42], top: [0.2, 0.26, 0.36], gold: [1, 0.78, 0.45], lit: [0.86, 0.5, 0.36], unlit: [0.2, 0.17, 0.2], side: 0.5, stars: 0, wide: 2048 },
  day: { horizon: [0.66, 0.73, 0.8], middle: [0.47, 0.6, 0.74], top: [0.2, 0.35, 0.56], gold: [0.5, 0.48, 0.42], lit: [0.5, 0.48, 0.46], unlit: [0.42, 0.43, 0.46], side: 0.9, stars: 0, wide: 1024 },
  night: { horizon: [0.165, 0.155, 0.215], middle: [0.065, 0.088, 0.175], top: [0.018, 0.036, 0.1], gold: [0.1, 0.13, 0.18], lit: [0.07, 0.08, 0.11], unlit: [0.075, 0.06, 0.06], side: 0.8, stars: 1, wide: 1024 }
};
export const SKY = { dusk: 'SF_CO_SKY', day: 'SF_CO_SKYDAY', night: 'SF_CO_SKYNIGHT' };
const LOW = -0.35; // how far down the picture goes (radians); its top is straight up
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
export function skyPicture(time = 'dusk') {
  const n = cloudNoise(),
    r = rand(9),
    { horizon, away = horizon, middle, top, gold, lit, unlit, side: far, stars, wide: W } = SKIES[time],
    H = W / 2,
    [a0, e0] = { dusk: SUN, day: HIGH, night: MOON }[time].map(v => v * DEG),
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
        side = far + (1 - far) * smooth(-0.8, 1, d[0] * sun[0] + d[1] * sun[1]);
      const low = smooth(-0.3, 1, d[0] * sun[0] + d[1] * sun[1]) ** 1.5;
      let c = [0, 1, 2].map(q => ((horizon[q] * low + away[q] * (1 - low)) * (1 - k) + middle[q] * k) * (1 - m) + top[q] * m).map(v => v * side);
      // long thin clouds, lit from below on the sun's side
      const u = i / W,
        v = Math.sqrt(z),
        cloud = smooth(0.5, 0.74, n(u, v)) * smooth(0.05, 0.16, z) * (1 - 0.55 * smooth(0.4, 0.9, z)),
        glow = 0.35 + 0.65 * s ** 3,
        under = smooth(0.42, 0.62, n(u, v + 0.012)) - 0.35;
      c = c.map((x, q) => x + ((lit[q] * glow + unlit[q]) * (0.75 + 0.5 * under) - x) * 0.72 * cloud);
      c = c.map((x, q) => x + gold[q] * (s ** 40 * 0.42 * (1 - 0.4 * cloud) + s ** 1400 * 1.6));
      if (stars && z > 0.2 && r() > 0.9985) {
        const star = r() ** 3 * 0.6 * smooth(0.2, 0.6, z) * (1 - cloud);
        c = c.map(x => x + star);
      }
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
export function skyDome(look = 'sky', R = 6000) {
  const s = new Shape(look),
    N = 48,
    M = 16,
    p = (i, j) => {
      // (the game turns a sky by a quarter)
      const a = (i / N) * 2 * Math.PI - Math.PI / 2,
        up = Math.PI / 2 - (j / M) * (Math.PI / 2 - LOW);
      return [R * Math.cos(a) * Math.cos(up), R * Math.sin(a) * Math.cos(up), R * Math.sin(up)];
    };
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) s.quad([p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)], [[i / N, j / M], [i / N, (j + 1) / M], [(i + 1) / N, (j + 1) / M], [(i + 1) / N, j / M]], look);
  return s;
}
