// The Hero abilities' shaders (public/js/game/sfherolight.js) and their WebGPU twins (gpu/programs-sf.js): each has one of
// the same name, that reads the same numbers. One without its twin is out of sight on the page's usual renderer, and says
// nothing. Needs no game files.
import fs from 'node:fs';
import assert from 'node:assert';
const read = f => fs.readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8').replace(/\r/g, '');
const light = read('game/sfherolight.js'),
  twins = read('gpu/programs-sf.js');
const list = light.match(/HERO_SHADERS = \{(.*)\}/)[1],
  shaders = [...list.matchAll(/(\w+): \[(\w+), (\w+)\]/g)];
assert(shaders.length >= 4, 'the shaders are found');
const text = name => light.match(new RegExp(`const ${name} = \`([^\`]*)\``))[1];
for (const [, name, vert, frag] of shaders) {
  const at = twins.indexOf(`name: '${name}'`);
  assert(at > 0, `${name} has a WebGPU twin`);
  const twin = twins.slice(at, twins.indexOf('\n});', at));
  assert(new RegExp(`families\\.push\\([^)]*\\b${name}\\b`).test(twins), `${name}'s twin is in the list of families`);
  const src = text(vert) + text(frag),
    given = new Set([...src.matchAll(/(?:attribute|uniform) (\w+) ([\w, ]+);/g)].filter(m => m[1] !== 'sampler2D').flatMap(m => m[2].split(', ')));
  // (or it is one of the scene's own lights, which every twin has)
  for (const n of given) assert(twin.includes(`'${n}'`) || twin.includes(`P.${n}`), `${name}: the twin reads ${n}`);
  for (const [, n] of twin.matchAll(/\['(\w+)', /g)) assert(n === 'position' || n === 'normal' || given.has(n) || src.includes(`sampler2D ${n};`), `${name}: the shader reads ${n}`);
  // (the kinds each draws are told apart at the same numbers)
  const steps = s => [...new Set([...s.matchAll(/\b[ms] < (\d\.5)\b/g)].map(m => m[1]))].sort().join(' ');
  assert.equal(steps(twin), steps(src), `${name}: the same kinds in both`);
}
console.log(`Hero looks: ${shaders.length} shaders, each with its WebGPU twin`);
