// The one thing the parts of a land battle's picture know of each other. The weather (sfweather.js) and the light and air
// (sfatmosphere.js) write it, each its own fields, at the start of every frame. Clouds, plants, water, ground and smoke
// only read it, and know nothing of who wrote it. It is only for what is seen and heard: the battle's rules never read it.
import * as THREE from 'three';
import { landWind, weatherLevel, weatherTime } from './sfweather.js';

// Units a second of a wind of strength 1, as in the engine's own battles (<Weather Wind="1">).
export const WIND_SPEED = 60;

export const LAND = {
  // --- the weather's
  weather: '', // 'rain', 'snow', 'sand', or '' on a clear day
  strength: 0, // how hard it comes down now, 0 to 1
  wet: 0, // how wet it all is, 0 to 1
  // the way it blows (length 1, never another in one battle), how strong now (1 is WIND_SPEED), how far it has blown in all
  wind: { x: 1, y: 0, strength: 0, blown: 0 },
  // --- the light and air's
  hour: '', // the map's own name for its time of day, in small letters
  day: 1, // how much of a day it is: 1 at noon, near 0 at night
  light: { to: [0, 0, 1], sun: [1, 1, 1], shade: [0.4, 0.4, 0.4] }, // the way to the sun, its colour, and the light in its shadow
  haze: { from: 1100, to: 17000, color: [0.75, 0.8, 0.85] } // where it begins, where it hides all, and its colour
};
// The wind for shaders, in the engine's order: x, y, how far it has blown, how strong it is.
export const LAND_WIND = { value: new THREE.Vector4(1, 0, 0, 0) };

const WET = { rain: 1, snow: 0.25 }; // of how hard it comes down

// The weather's fields, from the battle's clock and its seed alone: the same on every page, and nothing is sent.
export function stepWeather(world) {
  const time = weatherTime(world),
    kind = world.sfLand.weather?.kind || '',
    { x, y, speed, base } = landWind(world.sfLand, time);
  LAND.weather = kind;
  LAND.strength = kind ? weatherLevel(time) : 0;
  LAND.wet = LAND.strength * (WET[kind] || 0);
  Object.assign(LAND.wind, { x, y, strength: speed / WIND_SPEED, blown: base * time });
  LAND_WIND.value.set(x, y, LAND.wind.blown, LAND.wind.strength);
}

// A gust goes over the land with the wind: how much of one is at (x, y) now, 0 to 1. Every part that shows the wind asks
// this, so grass, trees and water bow to the same gust as it passes. Its fronts are some 500 units apart and not straight.
export function gustAt(x, y, { x: wx, y: wy, blown } = LAND.wind) {
  const along = x * wx + y * wy - blown,
    across = y * wx - x * wy,
    s = Math.sin(along * 0.0125 + 1.4 * Math.sin(across * 0.0031) + 0.8 * Math.sin(along * 0.0037)) * 0.5 + 0.5,
    patch = 0.65 + 0.35 * Math.sin(across * 0.0071 - along * 0.0023);
  return s * s * patch;
}
// The same for shaders: `wind` is LAND_WIND.
export const GUST_GLSL = `
  float gustAt(vec2 p, vec4 wind) {
    float along = dot(p, wind.xy) - wind.z, across = p.y * wind.x - p.x * wind.y;
    float s = sin(along * 0.0125 + 1.4 * sin(across * 0.0031) + 0.8 * sin(along * 0.0037)) * 0.5 + 0.5;
    return s * s * (0.65 + 0.35 * sin(across * 0.0071 - along * 0.0023));
  }`;
export const GUST_WGSL = `
  fn gustAt(p: vec2f, wind: vec4f) -> f32 {
    let along = dot(p, wind.xy) - wind.z;
    let across = p.y * wind.x - p.x * wind.y;
    let s = sin(along * 0.0125 + 1.4 * sin(across * 0.0031) + 0.8 * sin(along * 0.0037)) * 0.5 + 0.5;
    return s * s * (0.65 + 0.35 * sin(across * 0.0071 - along * 0.0023));
  }`;
