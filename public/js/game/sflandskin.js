// Another picture on a mod's vehicle than the one it comes with, for those whose own does not hold up from close by
// (sflandbase.js OWN `skins`). Only the raid's own copies wear it: the model's materials, which the land game shares, stay
// as they are.
import * as THREE from 'three';
import { loadDDS } from '../dds.js';
import { decodeDXT } from '../ddsdecode.js';

// The picture is used at this many pixels across; a patch of plain hull this wide fills its empty places; what is darker
// than `dark` over more than `room` pixels each way is empty, and no gap or grille.
const SIZE = 1024,
  PATCH = 96,
  DARK = 26,
  ROOM = 10,
  TONE = 0.62; // (such a picture is meant for the shade of a relief it goes without here)

const made = new Map();

// `name` without its empty places: parts of some models lie on the black between the picture's pieces.
export function filled(px, w) {
  const light = new Uint8Array(w * w),
    sum = new Uint32Array((w + 1) * (w + 1));
  for (let i = 0; i < w * w; i++) light[i] = Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  const table = of => {
      for (let y = 0; y < w; y++) for (let x = 0, row = 0; x < w; x++) sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + (row += of(y * w + x));
    },
    within = (x0, y0, x1, y1) => sum[y1 * (w + 1) + x1] - sum[y0 * (w + 1) + x1] - sum[y1 * (w + 1) + x0] + sum[y0 * (w + 1) + x0],
    about = (x, y, r) => within(Math.max(0, x - r), Math.max(0, y - r), Math.min(w, x + r + 1), Math.min(w, y + r + 1));
  // the plainest patch: none of it dark, and the least bright in it
  table(i => (light[i] < 40 ? 4000 : light[i]));
  let best = Infinity,
    bx = 0,
    by = 0;
  for (let y = 0; y + PATCH <= w; y += 16)
    for (let x = 0; x + PATCH <= w; x += 16) {
      const s = within(x, y, x + PATCH, y + PATCH);
      if (s < best) [best, bx, by] = [s, x, y];
    }
  table(i => (light[i] < DARK ? 1 : 0));
  const core = new Uint8Array(w * w),
    all = (2 * ROOM + 1) ** 2;
  for (let y = ROOM; y < w - ROOM; y++) for (let x = ROOM; x < w - ROOM; x++) core[y * w + x] = about(x, y, ROOM) === all ? 1 : 0;
  table(i => core[i]);
  // (the hull itself no brighter than the rest of its army stands in the sun)
  const out = new Uint8Array(px),
    // (there and back, so the patch meets itself)
    fold = v => ((v %= 2 * PATCH), v < PATCH ? v : 2 * PATCH - 1 - v);
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        // (its edges fade into the dark: they are filled by as much as they are dark)
        k = about(x, y, ROOM + 12) ? Math.min(1, Math.max(0, (90 - light[i]) / 60)) : 0;
      if (!k) continue;
      const from = ((by + fold(y)) * w + bx + fold(x)) * 4;
      for (let c = 0; c < 4; c++) out[i * 4 + c] = px[i * 4 + c] * (1 - k) + px[from + c] * k;
    }
  for (let i = 0; i < w * w * 4; i += 4) {
    const grey = 0.3 * out[i] + 0.5 * out[i + 1] + 0.2 * out[i + 2];
    for (let c = 0; c < 3; c++) out[i + c] = (out[i + c] * 0.82 + grey * 0.18) * TONE;
  }
  return out;
}

// `px` in other paint: `gain`, how much of its red, green and blue there is, on `base`, what there is where it is black.
function painted(px, { gain, base = [0, 0, 0] }) {
  const out = new Uint8Array(px);
  for (let i = 0; i < px.length; i += 4) for (let c = 0; c < 3; c++) out[i + c] = Math.min(255, base[c] + px[i + c] * gain[c]);
  return out;
}

const picture = (name, paint = null) => {
  const key = name + (paint ? '|' + [...paint.gain, ...(paint.base || [])] : '');
  if (!made.has(key))
    made.set(
      key,
      loadDDS(name, true).then(dds => {
        const m = dds?.mipmaps.find(m => m.width <= SIZE && m.width === m.height),
          kind = dds?.format === THREE.RGBA_S3TC_DXT1_Format ? 1 : dds?.format === THREE.RGBA_S3TC_DXT3_Format ? 3 : dds?.format === THREE.RGBA_S3TC_DXT5_Format ? 5 : 0;
        if (!m || !dds.compressed || !kind) return null;
        const t = new THREE.DataTexture(paint ? painted(decodeDXT(m.data, m.width, m.height, kind), paint) : filled(decodeDXT(m.data, m.width, m.height, kind), m.width), m.width, m.height, THREE.RGBAFormat);
        t.generateMipmaps = true;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.magFilter = THREE.LinearFilter;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.anisotropy = 8;
        t.colorSpace = THREE.NoColorSpace;
        t.needsUpdate = true;
        return t;
      })
    );
  return made.get(key);
};
let level = null;
const flat = () => {
  if (!level) {
    level = new THREE.DataTexture(new Uint8Array([128, 128, 255, 50]), 1, 1, THREE.RGBAFormat);
    level.needsUpdate = true;
  }
  return level;
};

// Every part of the model under `root` that wears one of `skins` ({ its picture: the one instead }) gets that one, and no
// relief: what these have for it is made for another model, or is no relief at all.
// (`paints`: those that keep theirs in other paint, by its name: painted. `flat`: without its relief.)
export async function reskin(root, skins, paints = null) {
  if (!root || !(skins || paints)) return;
  const parts = [];
  root.traverse(o => o.material?.uniforms?.map && (o.material.uniforms.normalMap || o.material.userData.modEffect) && parts.push(o));
  await Promise.all(parts.map(o => o.material.uniforms.map.value?.userData?.ready));
  const worn = new Map();
  for (const o of parts) {
    const m = o.material,
      name = String(o.userData.texture || m.uniforms.map.value?.name || '').toUpperCase().replace(/\.\w+$/, ''),
      // (a part the mod has its own shader for keeps that, and has no picture but its own)
      to = m.uniforms.normalMap ? skins?.[name] : null,
      paint = to ? null : paints?.[name],
      map = to ? await picture(to) : paint && (await picture(name, paint));
    if (!map) continue;
    if (!worn.has(m)) {
      const own = m.clone(),
        was = m.uniforms.map.value;
      own.uniforms = { ...m.uniforms };
      // (the mod's shader has it under a name of its own)
      for (const [k, u] of Object.entries(m.uniforms)) if (u?.value === was) own.uniforms[k] = { value: map };
      if (m.uniforms.normalMap && (to || paint.flat)) own.uniforms.normalMap = { value: flat() };
      own.userData = m.userData;
      worn.set(m, own);
    }
    o.material = worn.get(m);
  }
}
