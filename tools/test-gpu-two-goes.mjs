// WebGPU renderer: a thing with many cut-outs before one another (a plant) is drawn in two goes, its cut-outs and depth first and
// then the light of what is in front, both made from its one shader (public/js/gpu/programs.js twiceOf).
import assert from 'node:assert/strict';

globalThis.GPUBufferUsage ||= {};
globalThis.GPUTextureUsage ||= {};
const { families, twiceOf, CUT_ENDS } = await import('../public/js/gpu/programs.js');
await import('../public/js/gpu/programs-sf.js');
const { GPURenderer } = await import('../public/js/gpu/renderer.js');

const twice = families.filter(f => f.twice);
assert.ok(twice.some(f => f.name === 'sfPlant'));
for (const f of twice) {
  const code = f.code({ defines: {}, uniforms: {} }, true),
    two = twiceOf(code),
    braces = s => s.split('{').length - s.split('}').length;
  assert.ok(two, f.name + ' can be drawn in two goes');
  const cuts = code.split('discard;').length - 1;
  assert.ok(cuts > 0 && two.cut.split('discard;').length - 1 === cuts, f.name + ': the first go cuts all that the whole shader does');
  assert.ok(!two.lit.includes('discard'), f.name + ': the second leaves nothing out');
  assert.equal(braces(two.cut), 0);
  assert.equal(braces(two.lit), 0);
  // (or the second would not find the very depth of the first)
  for (const s of [two.cut, two.lit]) assert.match(s, /@invariant @builtin\(position\) pos/);
  const vs = s => s.slice(0, s.indexOf('@fragment'));
  assert.equal(vs(two.cut), vs(two.lit));
}
// (wood and stone have no holes: their first go asks nothing of a dot)
const wood = twiceOf(twice.find(f => f.name === 'sfPlant').code({ defines: {}, uniforms: { look: { value: { x: -1 } } } }, true));
assert.ok(!wood.cut.includes('discard') && wood.cut.endsWith('@fragment fn fs() {}') && !wood.lit.includes('discard'));
assert.equal(twiceOf('fn a() {}'), null);
assert.equal(twiceOf('fn a() { ' + CUT_ENDS + ' }'), null, 'not without a depth that is the same twice');

// all the cut-outs first, then the light; those that have but one go at their place among the latter
const plant = { pipeline: 'whole', twice: { ready: true, cut: { pipeline: 'cut' }, lit: { pipeline: 'lit' } } },
  coming = { pipeline: 'late', twice: { ready: false } },
  rock = { pipeline: 'rock' },
  list = [plant, rock, plant, coming].map(pipe => ({ pipe })),
  drawn = samples => {
    const out = [],
      r = Object.assign(Object.create(GPURenderer.prototype), {
        inTwo: true,
        passT: { samples },
        info: { render: { calls: 0, triangles: 0 } },
        encode(enc, rec, last, indirect, pipe = rec.pipe) {
          out.push(pipe.pipeline);
          this.info.render.calls++;
        }
      });
    r.encodeAll(null, list, list.length, {}, false);
    assert.equal(r.info.render.calls, 4, 'each is counted once');
    return out;
  };
assert.deepEqual(drawn(4), ['cut', 'cut', 'lit', 'rock', 'lit', 'late']);
assert.deepEqual(drawn(1), ['whole', 'rock', 'whole', 'late'], 'in a small picture, a mirror, all at once');
console.log('gpu two goes: ok');
