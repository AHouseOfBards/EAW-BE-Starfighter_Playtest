// The view goes into a cockpit only once all of it can be drawn: its shaders are made away from the page, and until each is
// there its part is left out of the picture. So a cabin is drawn out of sight first, into a target as the battle's own (what
// was made for the screen is made again for that), and until its shaders are done the view stays outside. Needs no game files.
import assert from 'node:assert/strict';

const pen = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 10 }) : () => ({ addColorStop() {} })), set: (t, k, v) => ((t[k] = v), true) });
const canvas = () => ({ width: 0, height: 0, getContext: () => (canvas.pen ||= pen()) });
let frames = [];
globalThis.requestAnimationFrame = f => frames.push(f);
const frame = () => frames.splice(0).forEach(f => f());
const turn = () => new Promise(r => setTimeout(r));

const THREE = await import('../public/vendor/three/build/three.module.js');
const { uiMethods } = await import('../public/js/game/sfui.js');
const { CockpitView } = await import('../public/js/game/sfcockpitview.js');
globalThis.document = { createElement: canvas, addEventListener() {}, body: null };

const box = () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
// (a cabin of two boxes in place of a real one)
CockpitView.prototype.buildCabin = function () {
  this.procedural.add(box(), box());
};
CockpitView.prototype.initMfdScreens = function () {
  if (!this.mfdMesh) this.interior.add((this.mfdMesh = box()));
};
const picture = { samples: 4, stencilBuffer: false },
  made = { mask: { data: new Uint8Array(4), w: 1, h: 1 } };

for (const kind of ['webgpu', 'webgl']) {
  const drawn = [];
  let ready;
  const gl = {
    target: null,
    getRenderTarget: () => gl.target,
    setRenderTarget: t => (gl.target = t),
    initTexture() {},
    compile() {},
    render(scene) {
      const n = [];
      scene.traverseVisible(o => o.isMesh && n.push(o));
      drawn.push({ n: n.length, samples: gl.target?.samples });
      if (gl.pending && drawn.length === 1) gl.pending.add(new Promise(r => (ready = r)));
    }
  };
  if (kind === 'webgpu') gl.pending = new Set();
  else gl.compileAsync = () => ((gl.asked = gl.target?.samples), new Promise(r => (ready = r)));
  const ui = Object.create(uiMethods({ rideFrac: () => 0 }));
  ui.r = { renderer: gl, camera: new THREE.PerspectiveCamera(), post: { active: true, ensureTargets: () => ({ scene: picture }) } };
  const pit = new CockpitView();
  // the craft is taken, by whatever way: the cockpit is asked for through this
  ui.readyCockpit?.({ prewarmCockpit() {} }, 'X');
  const order = (pit.order = {});
  pit.making = pit.builtCabin = 'rebel_xwing';
  pit.takeCabin('rebel_xwing', made, order);
  for (let i = 0; i < 40; i++) frame();
  await turn();
  assert(pit.making, `${kind}: with its shaders not made yet the cockpit is not there`);
  assert(!pit.root.visible, `${kind}: and none of it is seen`);
  ready();
  await turn();
  await turn();
  assert(!pit.making, `${kind}: once they are, it is`);
  const last = drawn.at(-1);
  assert.equal(last.n, 3, `${kind}: all of it was drawn out of sight, screens too`);
  assert.equal(kind === 'webgpu' ? last.samples : gl.asked, 4, `${kind}: for a target with as many samples as the battle's picture`);
  assert.equal(gl.target, null, `${kind}: and the renderer is left as it was`);

  // another craft taken meanwhile: the first cabin does not come after all
  const two = new CockpitView();
  two.making = two.builtCabin = 'rebel_xwing';
  two.takeCabin('rebel_xwing', made, (two.order = {}));
  two.order = {};
  for (let i = 0; i < 40; i++) frame();
  await turn();
  assert(two.making && !two.procedural.children.length, `${kind}: a cabin no longer wanted is not put in`);
}
console.log('sf cockpit whole: ok');
