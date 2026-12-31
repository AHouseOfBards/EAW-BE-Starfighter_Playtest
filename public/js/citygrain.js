// The grain of a city's walls and roofs (citysurface.js): one small picture of plain chance, made once in the page. Red: soft
// patches, 32 across it; green: 64; alpha: 8, for whole quarters; blue: a number of its own for every dot.
import * as THREE from '../vendor/three/build/three.module.js';

const SIDE = 256;

// A field of soft patches, `n` across, that joins on itself. next: numbers from 0 to 1.
function patches(n, next) {
  const at = Float32Array.from({ length: n * n }, next),
    out = new Float32Array(SIDE * SIDE),
    soft = t => t * t * (3 - 2 * t);
  for (let y = 0; y < SIDE; y++)
    for (let x = 0; x < SIDE; x++) {
      const u = (x * n) / SIDE,
        v = (y * n) / SIDE,
        [i, j] = [Math.floor(u), Math.floor(v)],
        [f, g] = [soft(u - i), soft(v - j)],
        of = (a, b) => at[((j + b) % n) * n + ((i + a) % n)];
      out[y * SIDE + x] = (of(0, 0) * (1 - f) + of(1, 0) * f) * (1 - g) + (of(0, 1) * (1 - f) + of(1, 1) * f) * g;
    }
  return out;
}

function grain() {
  let s = 7;
  const next = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return (s >>> 8) / 0x1000000;
    },
    fields = [patches(32, next), patches(64, next), Float32Array.from({ length: SIDE * SIDE }, next), patches(8, next)],
    data = new Uint8Array(SIDE * SIDE * 4);
  for (let i = 0; i < data.length; i++) data[i] = Math.round(fields[i & 3][i >> 2] * 255);
  const t = new THREE.DataTexture(data, SIDE, SIDE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.name = 'city grain';
  t.needsUpdate = true;
  return t;
}

export const cityGrain = { value: grain() };
