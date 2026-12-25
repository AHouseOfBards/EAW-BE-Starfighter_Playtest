// The ride through hyperspace shows the pilot's own side's tunnel (sfslip.js slipLook), and changes with the side: the
// chase view (sfchase.js) once dropped it in a merge, with every other test still passing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { slipTunnel } from '../public/js/game/sfslipspace.js';

const made = () => ({ fragmentShader: 'own', uniforms: { uTime: { value: 0 } } });
const [a, b, end] = [made(), made(), made()];
slipTunnel([a, b], end, null);
assert.equal(a.fragmentShader, 'own', "hyperspace's own tunnel stays as it is");
slipTunnel([a, b], end, { ember: 1 });
for (const m of [a, b, end]) {
  assert.match(m.fragmentShader, /^\/\/ Slipspace tunnel/);
  assert.equal(m.uniforms.uEmber.value, 1);
}
const view = readFileSync(new URL('../public/js/game/sfchase.js', import.meta.url), 'utf8');
assert.match(view, /slipTunnel\([^;]*, look\)/, "the chase view passes the pilot's side's look on");
assert.match(view, /userData\.look !== look/, 'and makes the tunnel again when it changes');
console.log('sf tunnel look ok');
