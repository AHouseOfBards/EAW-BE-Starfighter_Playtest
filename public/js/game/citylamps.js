// The lamps of a city of our own, by the time of day: how many of its windows are lit and how strongly, its signs, and the
// light those throw on what is beside them, and the streets. One set of numbers for the whole city (`lamps` of the map, sflandmade.js);
// nothing of it is in the pictures (citysurface.js).
import { lighting } from '../model.js';

const SIGNS = /^SF_CO_SIGN/i,
  GLOW = /^SF_CO_GLOW/i;

// lamps: { windows: 0 to 1, strength, signs, glow }. root: what was laid of the map.
export function lightLamps(root, { windows = 0.36, strength = 1, signs = 1, glow = 1, streets = 0.6 } = {}) {
  lighting.lamps.value.set(windows, strength, streets, 0);
  root.traverse(o => {
    for (const m of [].concat(o.material || [])) {
      const name = m.uniforms?.map?.value?.name || '';
      if (SIGNS.test(name)) m.uniforms.emissive.value.setScalar(signs);
      else if (GLOW.test(name)) m.uniforms.glow.value = glow;
    }
  });
  // (the traffic: 34 units a second; after 400 units it is where it was)
  return dt => (lighting.lamps.value.w = (lighting.lamps.value.w + dt * 34) % 400);
}
