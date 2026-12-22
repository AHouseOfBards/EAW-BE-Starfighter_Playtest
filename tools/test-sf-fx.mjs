// The shapes the Starfighter modes draw fire, smoke and blasts with (sffx.js): every cell of the sheet has something in
// it and is clear at its edge (a shape cut off shows as a square), its two shaders take the same inputs, and the battle
// thread's modules do not load it.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { CELL } from '../public/js/game/sffxcells.js';

const read = f => fs.readFileSync(new URL('../public/js/' + f, import.meta.url), 'utf8');
const src = read('game/sffx.js'),
  from = src.indexOf('const SIDE ='),
  to = src.indexOf('function sheet()');
assert.ok(from > 0 && to > from, 'the sheet painter is where it is looked for');
const { paint } = new Function('CELL', src.slice(from, to).replace(/^export /gm, '') + '; return { paint };')(CELL);

const N = 64;
for (let c = 0; c < 16; c++) {
  let most = 0,
    edge = 0;
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const [hot, thick] = paint(c, ((i + 0.5) / N) * 2 - 1, ((j + 0.5) / N) * 2 - 1);
      assert.ok(hot >= 0 && hot <= 1 && thick >= 0 && thick <= 1, `cell ${c} is within 0 to 1`);
      most = Math.max(most, thick);
      if (!i || !j || i === N - 1 || j === N - 1) edge = Math.max(edge, thick);
    }
  assert.ok(most > 0.4, `cell ${c} has a shape (${most.toFixed(2)})`);
  assert.ok(edge < 0.03, `cell ${c} is clear at its edge (${edge.toFixed(2)})`);
}

const wgsl = read('gpu/programs-sf.js');
for (const a of ['fxAt', 'fxTint', 'fxShape', 'fxAxis']) assert.ok(src.includes(`attribute vec4 ${a};`) && wgsl.includes(`['${a}', 4,`), `${a} is in both shaders`);
assert.ok(read('game/render.js').split('programs-sf.js').length === 3, 'the shader is loaded on the page and on the drawing thread');
assert.ok(!read('game/sfdamage.js').includes("from './sffx.js'"), 'the battle thread loads sfdamage.js, so it must not load sffx.js');
console.log('sf fx ok');
