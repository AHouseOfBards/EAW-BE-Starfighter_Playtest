// The ground's pictures that the land game's ground (terrain.js) draws as plain grey: ones a mod keeps at one size only,
// as it looks for a copy 512 across, and ones packed as DXT3, which it does not read. Here they are made.
import * as THREE from 'three';
import { loadDDS } from '../dds.js';
import { decodeDXT } from '../ddsdecode.js';
import { buildMips, encodeDXT } from '../ddsmips.js';

// No picture is brighter than this in all: a pure white one burns out in the sun, and its hills with it.
const BRIGHT = 215;

const breath = () => new Promise(done => setTimeout(done));

// The picture at `size` across and all its smaller copies, as DXT5 blocks; null for one the ground could read by itself.
export function smaller(dds, size) {
  if (!dds?.compressed || dds.width !== dds.height || dds.width & (dds.width - 1)) return null;
  const kind = { [THREE.RGBA_S3TC_DXT1_Format]: 1, [THREE.RGBA_S3TC_DXT3_Format]: 3, [THREE.RGBA_S3TC_DXT5_Format]: 5 }[dds.format],
    big = dds.mipmaps.filter(m => m.width >= size),
    last = big[big.length - 1] || dds.mipmaps[0];
  if (!kind || !last || (kind !== 3 && last.width <= size)) return null;
  // (a picture under `size` is repeated, dot by dot)
  const w = last.width,
    apart = w / size,
    k = Math.max(1, apart),
    from = decodeDXT(last.data, w, w, kind),
    to = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) sum += from[((Math.floor(y * apart) + j) * w + Math.floor(x * apart) + i) * 4 + c];
        to[(y * size + x) * 4 + c] = Math.round(sum / (k * k));
      }
  const top = encodeDXT(to, size, size, 5);
  return [top, ...buildMips(top, size, size, 5).map(m => m.data)];
}

// Puts them in the ground's material, `slot` saying where in it each of `layers` lies.
export async function fillGround(material, layers, slot) {
  for (const [name, field] of [
    ['map', 'texture'],
    ['bump', 'bump']
  ]) {
    const all = material?.uniforms?.[name]?.value;
    if (!all?.mipmaps?.length) continue;
    const at = new Map();
    for (const [layer, place] of slot) {
      const file = layers[layer]?.[field];
      if (file) at.set(file, [...(at.get(file) || []), place]);
    }
    for (const [file, places] of at) {
      const made = smaller(await loadDDS(file), all.mipmaps[0].width);
      if (!made) continue;
      all.mipmaps.forEach((m, k) => {
        if (made[k]) for (const p of places) m.data.set(made[k], p * made[k].length);
      });
      if (name === 'map') {
        const [r, g, b] = decodeDXT(made[made.length - 1], 4, 4, 5),
          k = Math.min(1, BRIGHT / Math.max(r, g, b, 1));
        for (const p of places) material.uniforms.matDiffuse.value[p]?.multiplyScalar(k);
      }
      all.needsUpdate = true;
      await breath();
    }
  }
}
