// Puts a cabin together (sfcockpitcabins.js) as plain numbers, ready for the graphics card. It takes a second or so, so the
// page has a worker do it (sfcockpitworker.js) while the pilot is still in the Hangar; without workers it is done here.

import { CABINS } from './sfcockpitcabins.js';
import { seat } from './sfcabinfit.js';
import { Kit, SHEET_H, SHEET_W, packShape } from './sfcockpitkit.js';
import { GROWN_SURFACES } from './sfcockpitgrown.js';
import { moreSurfaces, sightMap, surfacePixels, windowPixels } from './sfcockpitlook.js';

moreSurfaces(GROWN_SURFACES);

// { inside, outside, glass, moving, panels, screens, scopes, sheet, mask, sight }, and the buffers in it that can be handed over.
// `load`: what the craft carries, missile, torpedo or none (its racks are marked with it).
export function makeCabin(id, load = '') {
  const def = CABINS[id],
    k = new Kit(def.seed, def.print);
  k.load = load;
  def.build(k);
  // (one that was grown has nothing in it that was set there by itself)
  if (!def.look?.grown) seat(k);
  return finishCabin(id, k);
}

// The rest of it, once all its parts are where they stay in the Kit `k`.
export function finishCabin(id, k) {
  const def = CABINS[id];
  k.smoothGlass();
  k.shade();
  k.light?.();
  const sheet = k.sheet.finish(),
    shapes = [k.inside, k.outside, k.glass, ...k.moving.map(m => m.shape)];
  // (the sheet is cut off where its panels end)
  if (sheet) for (const s of shapes) for (let i = 0; i < s.count; i++) if (s.look[i * 4] === 4) s.uv[i * 2 + 1] = 1 - ((1 - s.uv[i * 2 + 1]) * SHEET_H) / sheet.h;
  const [inside, outside, glass, ...rest] = shapes.map(packShape),
    made = {
      id,
      inside,
      outside,
      glass,
      moving: k.moving.map(({ name, pivot, hull, swing, face }, i) => ({ name, pivot, hull, swing, face, shape: rest[i] })),
      panels: k.panels(),
      screens: k.screens.map(s => ({ ...s, m: s.m.toArray() })),
      scopes: k.scopes.map(s => ({ ...s, m: s.m.toArray() })),
      sheet: sheet && { ...sheet, w: SHEET_W },
      mask: windowPixels(k.windows, def.mid, inside, def.far),
      sight: sightMap([inside, outside])
    };
  const give = [made.panels.buffer, made.mask.buffer, made.sight.buffer];
  for (const s of [inside, outside, glass, ...rest]) for (const a of Object.values(s)) give.push(a.buffer);
  if (sheet) give.push(sheet.map.buffer, sheet.relief.buffer);
  return { made, give };
}

export { surfacePixels };
