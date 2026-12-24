// Craft that share a cockpit's inside but not its canopy (sfcockpitcabins.js: OWN says which). Each has a `frame`, what
// stands between the pilot and the outside, which gives back its sill, and an `outside`, what of the craft can be seen.

import { bubble, HALF, latch, limb, nose, pod, skin, slab } from './sfcabinparts.js';
import { republic, separatist } from './sfcabinsclone.js';
import { chiss, corporate, hutt, veteran } from './sfcabinsrim.js';
import { paint } from './sfcockpitkit.js';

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

// ---------------------------------------------------------------- MorningStar

// A cowl like a diver's helmet: one great window wrapped round its front with nothing across it, and a thick hull after that.
export const morningStar = k =>
  veteran(k, {
    frame(k, s) {
      const yellow = paint(0x8a7c30, 0.55);
      const sill = bubble(k, [{ x: 0.5, y: -0.15, z: -0.9, top: 0.42, lean: 0.42, p: 3.2 }, { x: 0.65, y: -0.08, z: -0.2, top: 0.56, lean: 0.06, p: 3.2 }, { x: 0.64, y: -0.04, z: 0.49, top: 0.54, p: 3.2 }], s.frame, { foot: { y: -0.17, z: -1.16 }, r: 0.02, sill: 0.03, arches: [[1, 0.042, yellow, 1.7]], solid: 1, skin: s.shell });
      // bolts all round the arch: the glass is changed from outside, by two people and a hoist
      for (let i = 1; i < 14; i++) {
        const a = (i / 14) * Math.PI,
          at = [0.59 * Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.625, -0.06 + 0.555 * Math.sin(a) ** 0.625, -0.158 + 0.06 * Math.sin(a)];
        k.at(...at, HALF, 0, 0, () => k.cyl(0.0075, 0.0075, 0.008, s.steel, 6));
      }
      return sill;
    },
    outside(k, s) {
      const green = paint(0x5f7f3c, 0.55),
        yellow = paint(0xa8983a, 0.5);
      nose(k, [[-2.9, 0.06, -0.95, -1.1, 0.03], [-2.3, 0.4, -0.55, -1.3, 0.28], [-1.12, 0.8, -0.2, -1.6, 0.5]], green, i => (i ? green : s.gun));
      k.both(e => {
        skin(k, [[0.52, -0.2, -1.1], [0.68, -0.13, -0.2], [0.68, -0.1, 1.4]].map(p => m(e, p)), [[1.0, -0.8, -1.1], [1.4, -0.8, -0.2], [1.5, -0.8, 1.6]].map(p => m(e, p)), green, [0, -3, 0], { cell: 0.24 });
        // the engines, two above the shoulders and two below, a spike in the mouth of each
        for (const [x, y] of [[1.9, 0.62], [1.6, -1.35]]) pod(k, e * x, y, -0.9, [[0.02, -0.7], [0.3, 0], [0.46, 0.02], [0.62, 0.06], [0.72, 0.9], [0.72, 3.6]], yellow, 26);
      });
    }
  });
