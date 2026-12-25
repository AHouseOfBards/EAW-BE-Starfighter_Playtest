import * as THREE from '../../vendor/three/build/three.module.js';

// Which way the pilot sees the cockpit's own panels, so the HUD draws no marker over the instruments (sfhud.js).
// A direction is looked up in the cockpit's frame, a degree at a time, and each degree is worked out once for a cockpit.

const DEG = Math.PI / 180,
  // Only what is well below the nose counts: the window's struts are thin, and a marker behind one is still wanted.
  LOWEST_NOSE = -5,
  THICK = 2,
  // A targeting computer's screen counts at any height, with this much around it.
  ROUND_SCREEN = 1;
// The cockpit is drawn at this field of view in the Starfighter modes, whatever speed and a boost make of the world's
// (render.js).
export const PIT_FOV = 49;
const _ray = new THREE.Raycaster(),
  _dir = new THREE.Vector3(),
  _eye = new THREE.Vector3(),
  _q = new THREE.Quaternion();
// (the cockpit is drawn on a layer of its own)
_ray.layers.enableAll();
const solid = o => o.isMesh && !o.userData.exterior && (!o.material.transparent || o.renderOrder > 10);

// Is there a panel of `view` (a CockpitView) at `x`, `y` of the screen (0 to 1 across, 0 to 1 down)? `fov`: what the
// cockpit is drawn at, where that is not the camera's own.
export function panelAt(view, camera, x, y, fov = camera.fov) {
  const first = view.procedural.children[0];
  if (!first || !view.root.visible) return false;
  if (view.panelsOf !== first) {
    view.panelsOf = first;
    view.panels = new Map();
    view.panelMeshes = [];
    view.screenMeshes = [];
    view.interior.traverse(o => solid(o) && view.panelMeshes.push(o));
    view.interior.traverse(o => o.userData.screen && view.screenMeshes.push(o));
  }
  const k = Math.tan((fov * DEG) / 2) / Math.tan((camera.fov * DEG) / 2);
  _dir.set((x * 2 - 1) * k, (1 - y * 2) * k, 0.5).unproject(camera).sub(camera.position).normalize().applyQuaternion(_q.copy(view.root.quaternion).invert());
  const up = Math.round(Math.asin(Math.max(-1, Math.min(1, _dir.y))) / DEG);
  const side = Math.round(Math.atan2(_dir.x, -_dir.z) / DEG);
  for (const s of [-ROUND_SCREEN, ROUND_SCREEN]) for (const u of [-ROUND_SCREEN, ROUND_SCREEN]) if (hit(view, side + s, up + u, true)) return true;
  if (up > LOWEST_NOSE) return false;
  return hit(view, side, up) && hit(view, side - THICK, up) && hit(view, side + THICK, up) && hit(view, side, up - THICK);
}

function hit(view, side, up, screen = false) {
  // (a cabin made from the kit has worked its panels out as it was built)
  if (!screen && view.cabin) return !!view.cabin.panels[(Math.max(-90, Math.min(90, up)) + 90) * 361 + (((side + 540) % 360))];
  const key = (side * 1000 + up) * 2 + (screen ? 1 : 0);
  let is = view.panels.get(key);
  if (is === undefined) {
    const s = side * DEG,
      u = up * DEG;
    // (from where its meshes are: until they are drawn again they are still in the place of the last frame)
    _ray.set(_eye.setFromMatrixPosition(view.root.matrixWorld), _dir.set(Math.sin(s) * Math.cos(u), Math.sin(u), -Math.cos(s) * Math.cos(u)).transformDirection(view.root.matrixWorld));
    _ray.far = 4;
    is = _ray.intersectObjects(screen ? view.screenMeshes : view.panelMeshes, false).length > 0;
    view.panels.set(key, is);
  }
  return is;
}
