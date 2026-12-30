// What the parts of a land battle's picture know of each other (public/js/game/sflandstate.js): the same on every page at the
// same time of the battle, its gust the same in both shader languages as in the game's own code, and read by no rule.
import assert from 'node:assert/strict';
import fs from 'node:fs';

const { GUST_GLSL, GUST_WGSL, LAND, LAND_WIND, WIND_SPEED, gustAt, stepWeather } = await import('../public/js/game/sflandstate.js');

const at = (kind, time, ahead = 0) => {
  stepWeather({ time, sfAhead: ahead, sfLand: { windTo: 2.1, weather: kind ? { kind } : null } });
  return structuredClone({ weather: LAND.weather, strength: LAND.strength, wet: LAND.wet, wind: LAND.wind });
};

// A page that joined late, whose own clock is behind the host's, has the same weather.
for (const kind of ['', 'rain', 'snow', 'sand']) for (const t of [0, 31.7, 902.4]) assert.deepEqual(at(kind, t), at(kind, t - 20, 20), `${kind || 'clear'} at ${t}`);

// A clear day is dry and calm, rain wets, sand does not and blows hardest.
{
  const [clear, rain, snow, sand] = ['', 'rain', 'snow', 'sand'].map(k => at(k, 60));
  assert.equal(clear.strength + clear.wet, 0);
  assert(clear.wind.strength > 0 && clear.wind.strength < 0.25, `a breeze: ${clear.wind.strength}`);
  assert(rain.wet > 0.5 && snow.wet < rain.wet && sand.wet === 0);
  assert(sand.wind.strength > 1.5 && rain.wind.strength < 1);
}

// The wind only ever blows on, and as far as its speed says.
{
  let was = -1;
  for (let t = 0; t < 200; t += 0.5) {
    const { wind } = at('rain', t);
    assert(wind.blown > was);
    assert(Math.abs(Math.hypot(wind.x, wind.y) - 1) < 1e-9);
    was = wind.blown;
  }
  assert(Math.abs(was / 199.5 / WIND_SPEED - 0.5) < 0.01);
  assert.deepEqual(LAND_WIND.value.toArray(), [LAND.wind.x, LAND.wind.y, LAND.wind.blown, LAND.wind.strength]);
}

// A gust goes with the wind: what is here now is further on later, and there are gusts and lulls on a map at any time.
{
  const wind = { x: 0.6, y: 0.8, blown: 100 };
  assert(Math.abs(gustAt(500, 300, wind) - gustAt(500 + 0.6 * 80, 300 + 0.8 * 80, { ...wind, blown: 180 })) < 1e-9);
  const all = [];
  for (let x = -3000; x <= 3000; x += 100) for (let y = -3000; y <= 3000; y += 100) all.push(gustAt(x, y, wind));
  assert(Math.min(...all) >= 0 && Math.max(...all) <= 1);
  assert(all.filter(g => g < 0.15).length > all.length * 0.2 && all.filter(g => g > 0.6).length > all.length * 0.1, 'gusts and lulls');
}

// The shaders' gust is the same sum.
for (const [name, code] of [['GLSL', GUST_GLSL], ['WGSL', GUST_WGSL]]) {
  const body = code
      .slice(code.indexOf('{') + 1, code.lastIndexOf('}'))
      .replace(/float along = (.*), across = (.*);/, 'const along = $1; const across = $2;')
      .replace(/\b(float|let) /g, 'const ')
      .replace(/dot\(p, wind\.xy\)/, '(p.x * wind.x + p.y * wind.y)')
      .replace(/\bsin\(/g, 'Math.sin('),
    run = new Function('p', 'wind', body);
  for (const [x, y] of [[0, 0], [812, -2210], [-1530, 940]])
    assert(Math.abs(run({ x, y }, { x: 0.6, y: 0.8, z: 431, w: 1 }) - gustAt(x, y, { x: 0.6, y: 0.8, blown: 431 })) < 1e-9, name);
}

// It is only for the eye and the ear: nothing the battle is worked out in reads it, and it reads no part of the picture.
{
  const dir = new URL('../public/js/game/', import.meta.url),
    read = f => fs.readFileSync(new URL(f, dir), 'utf8'),
    from = f => [...read(f).matchAll(/from '\.\/([\w-]+\.js)'/g)].map(m => m[1]);
  assert.deepEqual(from('sflandstate.js'), ['sfweather.js']);
  for (const f of ['sim.js', 'sfland.js', 'sflandraid.js', 'sfweather.js', 'sfnet.js']) assert(!from(f).includes('sflandstate.js'), f);
}
console.log('land state ok');
