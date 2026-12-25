// A glow mesh whose picture the game does not have adds nothing: not for the first material that asks for the picture,
// nor for one made after it is known to be missing (it drew as a plain white patch).
import assert from 'node:assert/strict';
import { buildModel } from '../public/js/model.js';
import { blackTexture, loadTexture, whiteTexture } from '../public/js/dds.js';

globalThis.fetch = async () => new Response(null, { status: 404 });

const geometry = {
  nVerts: 3,
  nPrims: 1,
  format: 'alD3dVertNU2',
  stride: 32,
  vertices: { pos: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]), nrm: new Float32Array(9).fill(1), uv: new Float32Array(6) },
  indices: new Uint16Array([0, 1, 2])
};
const materialFor = (shader, color) => {
  const bone = { name: 'root', parent: -1, visible: true, billboard: 0, matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0] };
  const mesh = { name: 'glow', bone: 0, hidden: false, collision: false, subs: [{ geometry, material: { shader, params: { BaseTexture: 'NOT_THERE.DDS', Color: color } } }] };
  let found;
  buildModel({ bones: [bone], meshes: [mesh], proxies: [], lights: [] }).root.traverse(node => {
    if (node.isMesh) found = node.material;
  });
  return found;
};

const first = materialFor('meshadditive.fx', [1, 1, 1, 1]);
const texture = first.uniforms.map.value;
assert.notEqual(texture, blackTexture(), 'nothing is known yet');
await texture.userData.ready;
await new Promise(done => setTimeout(done, 0));
assert.equal(first.uniforms.map.value, blackTexture(), 'the first adds nothing');
assert.equal(loadTexture('NOT_THERE.DDS').userData.missing, true);

const later = materialFor('meshadditive.fx', [0.5, 0.5, 0.5, 1]);
assert.notEqual(later, first);
assert.equal(later.uniforms.map.value, blackTexture(), 'one made later adds nothing');

const solid = materialFor('meshgloss.fx', [1, 1, 1, 1]);
assert.notEqual(solid.uniforms.map.value, blackTexture(), 'a solid mesh keeps its white');
assert.ok(whiteTexture());

console.log('missing glow: ok');
