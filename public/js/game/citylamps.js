// The lamps of a city of our own, by the time of day: how many of its windows are lit and how strongly, its signs, and the
// light those throw on what is beside them, and the streets. One set of numbers for the whole city (`lamps` of the map, sflandmade.js);
// nothing of it is in the pictures (citysurface.js).
import * as THREE from 'three';
import { lighting } from '../model.js';

const SIGNS = /^SF_CO_SIGN/i,
  SHOP = /^SF_CO_SIGNSHOP/i,
  ROOMS = 0.55, // the most a lit shop gives: past that its goods and people drown in white
  GLOW = /^SF_CO_GLOW/i,
  LIT = /^SF_CO_LIT/i,
  HAZE = /^SF_CO_HAZE/i,
  AIR = 0.15; // how much of a lamp's colour a sheet of lit air adds

// lamps: { windows: 0 to 1, strength, signs, glow, lit }. lit: how much brighter a lamp makes the surface it falls on, which stays to be
// seen: that light multiplies what is behind it. root: what was laid of the map.
export function lightLamps(root, { windows = 0.36, strength = 1, signs = 1, glow = 1, lit = glow, streets = 0.6 } = {}) {
  lighting.cityLit.value.set(windows, strength, streets, 0);
  root.traverse(o => {
    for (const m of [].concat(o.material || [])) {
      const name = m.uniforms?.map?.value?.name || '';
      if (SIGNS.test(name)) m.uniforms.emissive.value.setScalar(SHOP.test(name) ? Math.min(signs, ROOMS) : signs);
      else if (GLOW.test(name)) m.uniforms.glow.value = glow;
      else if (HAZE.test(name)) {
        m.uniforms.glow.value = lit * AIR;
        m.visible = lit > 0;
      } else if (LIT.test(name)) {
        m.uniforms.glow.value = lit;
        m.visible = lit > 0;
        m.blendSrc = THREE.DstColorFactor;
      }
    }
  });
}
