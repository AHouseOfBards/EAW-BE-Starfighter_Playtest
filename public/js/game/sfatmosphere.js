// The light and air of a battle over land: sun and shade, the sky's light, haze. It writes them for all that is lit
// (model.js `lighting`) and into the state the other parts of the picture read (sflandstate.js). Bad weather changes the
// environment before it comes here, and says how far one sees (sfweatherview.js).
import * as THREE from 'three';
import { lighting, setPlanetEnvironment } from '../model.js';
import { LAND } from './sflandstate.js';

// How far off the ground starts to fade into the haze, and is all haze (units).
const HAZE = [1100, 17000];
// The least a map's light from all round is. (at 0.56 the shaded side of a hill was nearly as light as the lit one, and every
// map one pale colour; at 0.25 it was black)
const DIM = 0.44;

// The map's light as the land game has it (landgame.js applyEnvironment), and its fog's colour as haze.
export function layAir(env) {
  if (!env) return;
  setPlanetEnvironment(env);
  const [sun, f1, f2] = env.lights,
    n = v => new THREE.Vector3(...v).normalize();
  // (what is turned from the sun is still seen: a pilot flies right by it)
  const dim = Math.max(...env.ambient, 0.01),
    sky = env.fog?.color || [1, 1, 1],
    pale = Math.max(...sky, 0.01),
    // (and has some of the sky's own colour)
    ambient = env.ambient.map((c, i) => Math.max(c, DIM * (0.4 + (0.2 * c) / dim + (0.4 * sky[i]) / pale)));
  lighting.sunDir.value.copy(n(sun.dir));
  lighting.sunColor.value.setRGB(...sun.color.map(c => c * 1.6));
  lighting.sunSpecular.value.setRGB(...(sun.specular || [1, 1, 1]).map(c => c * 2 * (sun.intensity ?? 0.5)));
  lighting.fillDir.value.copy(n(f1.dir).add(n(f2.dir)).normalize());
  lighting.fillColor.value.setRGB(...f1.color.map((c, i) => (c + f2.color[i]) * 0.8));
  lighting.fillColor2.value.setRGB(0, 0, 0);
  lighting.fillWrap.value = 0;
  lighting.ambient.value.setRGB(...ambient);
  lighting.mapLights.value = { lights: env.lights.map(l => ({ direction: n(l.dir).toArray(), color: [...l.color], specular: [...(l.specular || [1, 1, 1])] })), ambient: [...ambient] };
  // (a space map leaves its own shadows' colour behind)
  lighting.shadowTint.value.setRGB(-1, -1, -1);
  lighting.fogTint.value.setRGB(...(env.fog?.color || [0.75, 0.8, 0.85]));
  LAND.hour = String(env.name || '').toLowerCase();
  LAND.day = Math.min(1, Math.max(...sun.color) * 0.7 + Math.max(...sky) * 0.3);
  airNow();
}

// The haze as it is now, `range` where it starts and where it hides all (HAZE when nothing narrows it), and the light in the
// state: the sky and the weather have both had their say by the first frame.
export function airNow(range = HAZE) {
  lighting.fogRange.value.set(...range);
  const { sunDir, sunColor, ambient, fillColor, fogTint } = lighting,
    { light, haze } = LAND;
  sunDir.value.toArray(light.to);
  sunColor.value.toArray(light.sun);
  ambient.value.toArray(light.shade);
  'rgb'.split('').forEach((c, i) => (light.shade[i] += fillColor.value[c] * 0.5));
  fogTint.value.toArray(haze.color);
  [haze.from, haze.to] = range;
}
