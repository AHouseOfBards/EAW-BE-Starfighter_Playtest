// Craft that share a cockpit's inside but not its canopy (sfcockpitcabins.js: OWN says which). Each has a `frame`, what
// stands between the pilot and the outside, which gives back its sill, and an `outside`, what of the craft can be seen.

import { bubble, HALF, latch, limb, nose, pod, skin, slab } from './sfcabinparts.js';
import { republic, separatist } from './sfcabinsclone.js';
import { chiss, corporate, hutt, veteran } from './sfcabinsrim.js';

const m = (e, p) => [e * p[0], p[1], p[2]];

// ---------------------------------------------------------------- V-19 Torrent and NTB-630

// The Torrent: one long drop of glass on the back of a flat wing, a hoop behind the head and no other frame.
export const torrent = k =>
  republic(k, {
    frame(k, s) {
      const sill = bubble(k, [{ x: 0.42, y: -0.14, z: -0.94, top: 0.34, lean: 0.34, p: 2.2 }, { x: 0.565, y: -0.09, z: -0.1, top: 0.56, lean: 0.06, p: 2.3 }, { x: 0.555, y: -0.05, z: 0.49, top: 0.5, p: 2.3 }], s.frame, { foot: { y: -0.165, z: -1.24 }, arches: [[0, 0.0105], [1, 0.02], [2, 0.03]], skin: s.tub });
      k.both(e => {
        // maroon where a hand must not go wrong
        limb(k, [[0.568, -0.05, -0.098], [0.562, 0.06, -0.094]].map(p => m(e, p)), [0.031, 0.024], s.trim, { flat: 1.4, seg: 12, to: [0, 0.05, -0.1] });
        latch(k, s, e * 0.53, -0.045, 0.16);
      });
      return sill;
    },
    outside(k, s) {
      const f = [[-0.6, -0.12, 1.6], [-0.6, -0.15, -0.1], [-0.46, -0.19, -1.0], [-0.3, -0.21, -1.22], [0.3, -0.21, -1.22], [0.46, -0.19, -1.0], [0.6, -0.15, -0.1], [0.6, -0.12, 1.6]],
        o = [[-2.3, -0.5, 2.4], [-2.0, -0.5, 0], [-1.5, -0.52, -1.5], [-0.7, -0.56, -2.5], [0.7, -0.56, -2.5], [1.5, -0.52, -1.5], [2.0, -0.5, 0], [2.3, -0.5, 2.4]];
      skin(k, f, o, s.hull, [0, -3, 0], { cell: 0.22 });
      skin(k, o, o.map(([x, , z]) => [x * 0.96, -0.85, z * 0.94]), s.mark, [0, -0.6, 0], { cell: 0.3 });
      k.both(e => {
        pod(k, e * 2.1, -0.6, -2.0, [[0.12, 0.3], [0.24, 0.02], [0.27, 0], [0.29, 0.05], [0.3, 1.8], [0.22, 3.6]], s.hull, 22);
        pod(k, e * 1.3, -0.72, -4.6, [[0.02, 0], [0.045, 0.02], [0.045, 1.9], [0.09, 2], [0.1, 3.4]], s.gun, 12);
      });
    }
  });
// The NTB: a round bubble behind a bomber's long square snout, an engine by each shoulder.
export const ntb = k =>
  republic(k, {
    frame(k, s) {
      const sill = bubble(k, [{ x: 0.46, y: -0.14, z: -0.86, top: 0.42, lean: 0.2, p: 2 }, { x: 0.565, y: -0.09, z: -0.24, top: 0.58, lean: 0.08, p: 2 }, { x: 0.555, y: -0.05, z: 0.49, top: 0.46, p: 2 }], s.frame, { foot: { y: -0.165, z: -1.12 }, arches: [[0, 0.015], [1, 0.017], [2, 0.03]], spine: [0, 2, 0.016], skin: s.tub });
      k.both(e => {
        latch(k, s, e * 0.53, -0.045, 0.16);
      });
      return sill;
    },
    outside(k, s) {
      nose(k, [[-6.2, 0.7, -0.75, -1.5, 0.7], [-5.8, 0.85, -0.55, -1.8, 0.7], [-1.2, 0.95, -0.24, -1.9, 0.62]], s.hull, (i, j) => (j === 1 ? s.hull : i ? s.hull : s.mark));
      const f = [[0.48, -0.19, -1.2], [0.6, -0.15, -0.24], [0.6, -0.12, 1.6]];
      k.both(e => {
        skin(k, f.map(p => m(e, p)), [[0.95, -0.7, -1.2], [1.2, -0.7, -0.24], [1.3, -0.7, 1.8]].map(p => m(e, p)), s.hull, [0, -3, 0], { cell: 0.22 });
        k.at(e * 1.95, -0.35, 0, () => {
          pod(k, 0, 0, -1.3, [[0.4, 0.4], [0.62, 0.03], [0.66, 0], [0.7, 0.06], [0.74, 1.6], [0.62, 3.8]], s.hull, 28);
          k.at(0, 0, -0.95, HALF, 0, 0, () => k.cyl(0.6, 0.6, 0.02, s.dark, 24));
          k.at(0, 0, -1.2, () => k.box(1.2, 0.1, 0.08, s.gun, 0.02));
        });
        slab(k, [[e * 2.6, 0.2], [e * 8, 1.2], [e * 8, 2.4], [e * 2.6, 3]], -0.42, 0.14, s.hull);
      });
    }
  });
