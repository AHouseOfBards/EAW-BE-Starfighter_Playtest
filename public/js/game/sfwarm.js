// First draws, out of sight. A shader is compiled for the kind of target it is drawn into, and the battle's picture is
// drawn into the post effects' own (post.js), which has several samples to a dot: what was compiled for the screen, or for
// a plain target, was compiled again when the battle first showed it, and missing until then.
import * as THREE from '../../vendor/three/build/three.module.js';

let small = null;
// A target of 4 by 4 dots that is else as the battle's picture is, or null where that goes straight to the screen.
function likePicture(R) {
  if (!R.post?.active) return null;
  const { samples, stencilBuffer } = R.post.ensureTargets().scene;
  if (small?.samples !== samples) {
    small?.dispose();
    small = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true, stencilBuffer, samples, resolveStencilBuffer: false });
  }
  return small;
}

// Draws all in `o` once, by the renderer `gl`, what is hidden or far off too: its shapes and pictures go to the graphics
// card, and its shaders are compiled. `targets`: what else to draw it into.
export function drawOnce(R, gl, o, ...targets) {
  const scene = new THREE.Scene(),
    off = [],
    cut = [],
    was = gl.getRenderTarget?.() ?? null;
  o.updateMatrixWorld(true);
  o.traverse(q => {
    if (!q.visible) off.push(q);
    if (q.isMesh && q.frustumCulled) cut.push(q);
    q.visible = true;
    if (q.isMesh) q.frustumCulled = false;
  });
  // (it stays where it is: only drawn from here)
  scene.matrixWorldAutoUpdate = false;
  scene.children = [o];
  try {
    for (const t of [likePicture(R), ...targets]) {
      if (t) gl.setRenderTarget(t);
      if (t) gl.render(scene, R.camera);
      else gl.compile(scene, R.camera);
    }
  } finally {
    gl.setRenderTarget(was);
    for (const q of off) q.visible = false;
    for (const q of cut) q.frustumCulled = true;
  }
}

// The same for something that must never be seen half there: resolves once all its shaders are made. They are made away from
// the page, so no frame waits for them, and only then is it drawn once more, for what a draw without its shader leaves out.
export async function drawWhole(R, gl, o) {
  if (gl.pending?.add) {
    drawOnce(R, gl, o);
    await Promise.all([...gl.pending]);
  } else if (gl.compileAsync) {
    // (WebGL makes a shader for the kind of target that is set as it is asked for)
    const was = gl.getRenderTarget?.() ?? null,
      to = likePicture(R);
    let made;
    if (to) gl.setRenderTarget(to);
    try {
      made = gl.compileAsync(o, R.camera);
    } finally {
      if (to) gl.setRenderTarget(was);
    }
    await made;
  }
  if (!gl.disposed) drawOnce(R, gl, o);
}
