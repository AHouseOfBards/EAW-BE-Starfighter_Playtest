// The haze that lies low over land (public/js/game/sfhaze.js): there where it is known how far off things are, and only there.
import assert from 'node:assert/strict';
import * as THREE from 'three';

const { LandHaze, airTint } = await import('../public/js/game/sfhaze.js');
const { gfx } = await import('../public/js/gfx.js');

const camera = new THREE.PerspectiveCamera(60, 2, 1, 9000);
camera.updateMatrixWorld();
const shown = (gpu, soft = true) => {
  gfx.soft = soft;
  const scene = new THREE.Scene(),
    haze = new LandHaze({ scene, gpu, renderer: {} }, -40, { color: [0.5, 0.7, 0.8], height: 600, reach: 4000, most: 0.7 });
  haze.frame(camera);
  const { visible } = haze.mesh;
  assert.equal(scene.children.length, 1);
  haze.dispose();
  assert.equal(scene.children.length, 0);
  return visible;
};
assert.equal(shown({ softOn: true }), true, 'WebGPU');
assert.equal(shown({ softOn: false }), false, 'WebGPU without the picture of distances');
assert.equal(shown({ softOn: true }, false), false, 'switched off');
assert.equal(shown(null), false, 'WebGL');

// Under a blue sky it has the land's own colour, under a red one that of the sky low down.
{
  const own = [0.55, 0.69, 0.84],
    far = (a, b) => Math.hypot(...a.map((v, i) => v - b[i])),
    noon = [0.733, 0.802, 0.838],
    dawn = [0.95, 0.8, 0.62];
  assert(far(airTint(own, noon), own) < far(airTint(own, noon), noon) / 3, 'blue by day');
  assert(far(airTint(own, dawn), dawn) < 0.02, 'no blue hills under a red sky');
  assert.deepEqual(airTint(null, dawn), dawn);
}
console.log('land haze ok');
