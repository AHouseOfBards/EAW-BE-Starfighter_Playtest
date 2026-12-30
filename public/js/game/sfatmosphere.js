// The light and air of a battle over land: sun and shade, the sky's light, haze. It writes them for all that is lit
// (model.js `lighting`) and into the state the other parts of the picture read (sflandstate.js). Bad weather changes the
// environment before it comes here, and says how far one sees (sfweatherview.js).
import * as THREE from 'three';
import { lighting, setPlanetEnvironment } from '../model.js';
import { LAND } from './sflandstate.js';
import { DIMMEST, lookOf } from './sfairlooks.js';

// How far off the ground starts to fade into the haze, and is all haze (units).
const HAZE = [1100, 17000];
// The least a map's light from all round is. (at 0.56 the shaded side of a hill was nearly as light as the lit one, and every
// map one pale colour; at 0.25 it was black)
const DIM = 0.44;

const lum = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2],
  clamp = v => Math.max(0, Math.min(1, v)),
  mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
// The light of the game's own maps by day: sun, fills and what comes from all round, together. A map of our own can have
// far more (its pictures are painted darker for it), in which the game's craft would be plain white.
const CRAFT_LIGHT = 1.25;
const TAKEN = 0.75; // how far a map's own sun goes over to the colour of its kind of land

// The map's light as the land game has it (landgame.js applyEnvironment), its fog's colour as haze, and what the set-up for
// its land makes of them. `weather`: there is bad weather, which has a light of its own already; `haze`: a map of our own
// has how far one sees in its file; `whole`: it is made whole by us, and the
// share of that its craft get at this hour. Returns how the haze that
// lies low is (sfhaze.js), or null; `shade` sets the light in the shadows, once the sky has its colour.
export function layAir(env, { file, kind, weather, haze, whole } = {}) {
  if (!env) return { haze: null, shade() {} };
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
  // (the share of it the craft take: sfcraftlook.js)
  if (whole) lighting.mapLights.value.craft = whole * Math.min(1, CRAFT_LIGHT / [sun.color, f1.color, f2.color, ambient].reduce((s, c) => s + lum(c), 0));
  // (a space map leaves its own shadows' colour behind)
  lighting.shadowTint.value.setRGB(-1, -1, -1);
  lighting.fogTint.value.setRGB(...(env.fog?.color || [0.75, 0.8, 0.85]));
  const look = !weather && lookOf(file, kind),
    // (a sun as weak as a moon is one)
    share = look ? clamp((lum(sun.color) - 0.3) / 0.15) : 0;
  if (share) {
    const c = lighting.sunColor.value,
      own = c.toArray(),
      L = look.Sun_Color ? look.Sun_Color.map(v => (v * lum(own)) / lum(look.Sun_Color)) : own,
      k = (1 + ((look.Sun ?? 1) - 1) * share) * (look.Exposure ?? 1),
      way = lighting.sunDir.value,
      top = Math.sin(((look.Sun_Height ?? 90) * Math.PI) / 180);
    c.setRGB(...mix(own, L, TAKEN * share).map(v => v * k));
    if (way.z > top) {
      const flat = Math.hypot(way.x, way.y) || 1,
        out = Math.sqrt(1 - top * top) / flat;
      way.set(way.x * out || out, way.y * out, top);
    }
  }
  LAND.hour = String(env.name || '').toLowerCase();
  LAND.day = Math.min(1, Math.max(...sun.color) * 0.7 + Math.max(...sky) * 0.3);
  range = look?.Haze || haze || HAZE;
  airNow();
  return {
    haze: share && look.Air_Reach ? { color: look.Air_Color, height: look.Air_Height ?? 400, reach: look.Air_Reach, most: (look.Air_Most ?? 0.7) * share } : null,
    shade() {
      const A = lighting.ambient.value,
        F = lighting.fillColor.value,
        was = A.toArray().map((v, i) => v + F.toArray()[i]),
        want = share && look.Shade ? mix(was, look.Shade.map(v => v * (look.Exposure ?? 1)), share) : was,
        up = Math.max(1, (look?.Dimmest ?? DIMMEST) / Math.max(lum(want), 0.01));
      for (const c of [A, F]) c.setRGB(...c.toArray().map((v, i) => (v * want[i] * up) / Math.max(was[i], 0.001)));
    }
  };
}

// The haze as it is now, `now` where it starts and where it hides all (the map's own when nothing narrows it), and the light in the
// state: the sky and the weather have both had their say by the first frame.
let range = HAZE;
export function airNow(now = range) {
  lighting.fogRange.value.set(...now);
  const { sunDir, sunColor, ambient, fillColor, fogTint } = lighting,
    { light, haze } = LAND;
  sunDir.value.toArray(light.to);
  sunColor.value.toArray(light.sun);
  ambient.value.toArray(light.shade);
  'rgb'.split('').forEach((c, i) => (light.shade[i] += fillColor.value[c] * 0.5));
  fogTint.value.toArray(haze.color);
  [haze.from, haze.to] = now;
}
