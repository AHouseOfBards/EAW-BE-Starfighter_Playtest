// The streets of a city (sflandcity.js) as streets: raised pavements with a kerb round every block, lanes, stop lines and
// crossings, a border round each square and a floor laid in it, a ground floor with doors and windows along the foot of
// every building, and the beds, plinths and pads that stand about (sflandstreets.js says where). All of it is made here,
// shapes and pictures, so it is the same in every mod: nothing is read from a file. Only to be seen.
import * as THREE from 'three';
import { getModelData } from '../model.js';
import { landSolidOf } from './collmesh.js';
import { lit, pictureFrom } from './sflandfloor.js';
import { rough } from './sflandfloorwork.js';
import { pick } from './sflandcity.js';
import { FRONT, STEEP, cornerAt, topAt } from './sflandquay.js';

export const KERB = 1.6, // how high a pavement stands over the street (units; an X-wing is 18 long)
  WALK = 18; // how far it reaches into the street
const CELL = 40, // (a city's streets and blocks are whole cells of its ground)
  UNDER = 11, // how far into a block things still stand on it
  STONE = 1.8, // the kerb stone's width
  BORDER = 9, // half the width of the border round a square
  GATE = 44, // and half that of the ways through it
  TILE = 1600,
  FAR = 5200,
  // how far past the battle there are pavements, and houses with a ground floor
  PAST = 2600,
  HOUSES = 1400;

// ---- the pictures, one below another on one sheet that repeats along: `[from, high]` in dots, and `units` how high that is
const S = 2048,
  LONG = 160, // units to its width
  GAP = 8;
const ROWS = {};
{
  let y = 0;
  for (const [k, high, units] of [
    ['walk', 512, 40],
    ['plaza', 368, 40],
    ['house', 208, 15],
    ['shop', 208, 15],
    ['works', 208, 15],
    ['base', 160, 12],
    ['turf', 112, 20],
    ['cap', 64, 6],
    ['kerb', 40, 2],
    ['side', 40, 2],
    ['white', 48, 6],
    ['cloth', 40, 3]
  ]) {
    ROWS[k] = { y, high, units };
    y += high;
  }
}

function sheet(road) {
  const canvas = () => {
      const c = document.createElement('canvas');
      c.width = c.height = S;
      return c.getContext('2d', { willReadFrequently: true });
    },
    G = canvas(),
    H = canvas(), // (how high each dot stands: grey is level)
    per = S / LONG,
    u = (a, b) => pick(a, b, 900);
  H.fillStyle = '#808080';
  H.fillRect(0, 0, S, S);
  // Draws in row `k` in units, `f(rect)`: rect(x, y, w, h, colour, height).
  const row = (k, f) => {
    const { y, high, units } = ROWS[k],
      s = (high - 2 * GAP) / units;
    for (const g of [G, H]) {
      g.save();
      g.beginPath();
      g.rect(0, y, S, high);
      g.clip();
      g.translate(0, y + GAP);
      g.scale(per, s);
    }
    f((x, y0, w, h, c, up = null) => {
      if (c) {
        G.fillStyle = `rgb(${c.map(v => Math.round(255 * Math.max(0, Math.min(1, v)))).join()})`;
        G.fillRect(x, y0, w, h);
      }
      if (up !== null) {
        const v = Math.round(128 + up * 100);
        H.fillStyle = `rgb(${v},${v},${v})`;
        H.fillRect(x, y0, w, h);
      }
    }, units);
    for (const g of [G, H]) g.restore();
  };
  const grey = (v, warm = 0.02) => [v * (1 + warm), v, v * (1 - 1.6 * warm)],
    JOINT = 0.16;
  // Slabs `w` by `h`, each other row moved on by half a slab.
  const slabs = (rect, w, h, high, tone, salt, spread = 0.1) => {
    for (let j = 0; j * h < high; j++) {
      const off = j % 2 ? w / 2 : 0;
      for (let i = 0; i * w < LONG; i++) {
        const v = tone * (1 - spread / 2 + spread * u(i + salt, j)),
          part = [i * w + off, j * h, w, h];
        for (const at of [part[0], part[0] - LONG]) {
          rect(at, part[1], w, h, grey(tone * 0.5), -0.5);
          rect(at + JOINT, part[1] + JOINT, w - 2 * JOINT, h - 2 * JOINT, grey(v, 0.02 + 0.03 * (u(i, j + salt) - 0.5)), 0);
        }
      }
    }
  };
  row('walk', (rect, high) => slabs(rect, 5, 10 / 3, high, 0.55, 3));
  // (a square's: large plates, a darker frame about each field of them)
  row('plaza', (rect, high) => {
    slabs(rect, 10, 5, high, 0.47, 41, 0.12);
    for (let i = 0; i < 4; i++)
      for (const [x, y, w, h] of [
        [i * 40, 0, 40, 2.4],
        [i * 40, 37.6, 40, 2.4],
        [i * 40, 2.4, 2.4, 35.2],
        [i * 40 + 37.6, 2.4, 2.4, 35.2]
      ]) {
        rect(x, y, w, h, grey(0.2), -0.4);
        rect(x + 0.14, y + 0.14, w - 0.28, h - 0.28, grey(0.36 + 0.03 * u(i, x + y)), 0);
      }
  });
  // A ground floor, eight bays to its length: posts between them, a plinth below, a band above. The second and the sixth have
  // a door, the rest windows, or shutters and vents. `kinds`: what is in each: 'D' a door, 'W' a wide window, 'n' two narrow
  // ones, 'S' a shutter, 'v' a vented wall; `on`: which are lit.
  const smooth = (x, y, w, h, a, b) => {
      const g = G.createLinearGradient(0, y, 0, y + h);
      [a, b].forEach((c, i) => g.addColorStop(i, `rgb(${c.map(v => Math.round(255 * v)).join()})`));
      G.fillStyle = g;
      G.fillRect(x, y, w, h);
    };
  const houses = (k, kinds, on, wall, frame, glass, light) =>
    row(k, (rect, high) => {
      const dim = (c, k2) => c.map(v => v * k2);
      rect(0, 0, LONG, high, wall, 0);
      [...kinds].forEach((kind, i) => {
        const x = i * 20;
        for (let q = 0; q < 4; q++) {
          rect(x + q * 5, 0, 5, high, dim(wall, 0.6), -0.4);
          for (const [y0, y1] of [[0, 7.4], [7.4, high]]) rect(x + q * 5 + 0.08, y0 + 0.08, 4.84, y1 - y0 - 0.16, dim(wall, 0.93 + 0.14 * u(i * 4 + q, 77 + y0)), 0);
        }
        const pane = (a, b, w, h, lamp, bars) => {
          rect(x + a - 0.3, b - 0.3, w + 0.6, h + 0.6, frame, 0.25);
          rect(x + a, b, w, h, glass, -0.55);
          if (lamp) {
            smooth(x + a, b, w, h, light, dim(light, 0.45));
            // (what stands behind it)
            for (let s = 0; s < 3; s++) {
              const v = u(i * 7 + s, a + 11),
                t = 0.8 + 1.8 * u(i * 7 + s, a + 12);
              rect(x + a + v * (w - 1.4), b + h - t, 0.6 + 0.8 * u(i, s + 13), t, dim(light, 0.24));
            }
          } else {
            smooth(x + a, b, w, h, dim(glass, 1.7), dim(glass, 0.7));
            rect(x + a, b + h * 0.36, w, h * 0.05, dim(glass, 2.1));
          }
          for (let s = 1; s < bars; s++) rect(x + a + (w * s) / bars - 0.1, b, 0.2, h, frame, 0.1);
        };
        const lamp = on.includes(i);
        if (kind === 'D') {
          rect(x + 5.8, 4.2, 8.4, 11, dim(frame, 0.9), 0.4);
          rect(x + 6.8, 5.2, 6.4, 9.8, [0.05, 0.05, 0.055], -0.8);
          for (const s of [0, 1]) {
            rect(x + 7 + s * 3.05, 5.5, 2.95, 9.4, [0.22, 0.23, 0.25], -0.4);
            rect(x + 7.4 + s * 3.05, 6.2, 2.15, 2.8, [0.31, 0.32, 0.34], -0.25);
            rect(x + 7.4 + s * 3.05, 9.8, 2.15, 4, [0.27, 0.28, 0.3], -0.25);
          }
          rect(x + 7.6, 4.5, 4.8, 0.34, light, 0.4);
          rect(x + 15, 9, 0.5, 0.9, light, 0.2);
          pane(2.4, 6.6, 1.9, 5.6, false, 1);
        } else if (kind === 'W') pane(2.4, 4.6, 15.2, 7.2, lamp, 5);
        else if (kind === 'n') {
          pane(3, 5.2, 5.4, 5.8, lamp, 2);
          pane(11.6, 5.2, 5.4, 5.8, on.includes(-i), 2);
        } else if (kind === 'S') {
          rect(x + 2.6, 4.6, 14.8, 11, dim(frame, 0.8), 0.25);
          for (let s = 0; s < 16; s++) rect(x + 3.2, 5.2 + s * 0.62, 13.6, 0.46, [0.27 + 0.02 * (s % 2), 0.27, 0.26], -0.3);
        } else {
          for (const y of [5, 9]) {
            rect(x + 5, y, 10, 2.4, dim(frame, 0.8), 0.3);
            for (let s = 0; s < 6; s++) rect(x + 5.5, y + 0.3 + s * 0.32, 9, 0.18, [0.06, 0.06, 0.06], -0.5);
          }
        }
        rect(x - 0.95, 0, 1.9, high, dim(frame, 0.55), 0.1);
        rect(x - 0.8, 0, 1.6, high, frame, 0.6);
        if (!i) rect(LONG - 0.8, 0, 0.8, high, frame, 0.6);
      });
      rect(0, 0, LONG, 0.25, dim(wall, 0.4), -0.3);
      rect(0, 0.25, LONG, 1.5, frame, 0.4);
      rect(0, 1.75, LONG, 0.18, dim(wall, 0.35), -0.3);
      // (the plinth, but for the doors)
      [...kinds].forEach((kind, i) => {
        for (const [a, w] of kind === 'D' ? [[0, 5.8], [14.2, 5.8]] : kind === 'S' ? [[0, 2.6], [17.4, 2.6]] : [[0, 20]]) {
          rect(i * 20 + a, 13.4, w, 1.6, dim(frame, 0.62), 0.5);
          rect(i * 20 + a, 13.24, w, 0.16, dim(wall, 0.4), 0.2);
        }
      });
    });
  houses('house', 'nDnvnDnn', [0, -3, 6], grey(0.5, 0.01), grey(0.36, 0.02), [0.09, 0.12, 0.145], [0.7, 0.62, 0.46]);
  houses('shop', 'WDWWnDWS', [0, 3, 4], grey(0.47, 0.05), grey(0.3, 0.04), [0.08, 0.115, 0.14], [0.72, 0.66, 0.54]);
  houses('works', 'nDSvWDSv', [4], grey(0.31, 0), grey(0.21, 0.01), [0.06, 0.09, 0.105], [0.42, 0.58, 0.64]);
  // (large blocks, a coping and a foot)
  row('base', (rect, high) => {
    slabs(rect, 20, 4.6, high, 0.5, 9);
    rect(0, 0, LONG, 1.5, grey(0.58), 0.4);
    rect(0, 1.5, LONG, 0.2, grey(0.2), -0.4);
    rect(0, high - 1.4, LONG, 1.4, grey(0.3), 0.2);
  });
  row('turf', (rect, high) => {
    rect(0, 0, LONG, high, [0.15, 0.2, 0.085], 0);
    for (let k = 0; k < 9000; k++) {
      const v = 0.55 + 0.9 * u(k, 3);
      rect(u(k, 1) * LONG, u(k, 2) * high, 0.12 + 0.1 * u(k, 4), 0.3 + 0.5 * u(k, 5), [0.16 * v, 0.22 * v, 0.085 * v], v - 1);
    }
  });
  const stones = (k, long, tone, salt) =>
    row(k, (rect, high) => {
      for (let i = 0; i * long < LONG; i++) {
        rect(i * long, -1, long, high + 2, grey(tone * 0.45), -0.4);
        rect(i * long + 0.1, -1, long - 0.2, high + 2, grey(tone * (0.93 + 0.14 * u(i, salt))), 0);
      }
    });
  stones('cap', 10, 0.55, 61);
  stones('kerb', 4, 0.68, 62);
  stones('side', 4, 0.52, 63);
  // (paint, worn through to the road)
  row('white', (rect, high) => rect(0, -1, LONG, high + 2, [0.66, 0.66, 0.62], 0));
  // (awnings, eight colours along it)
  row('cloth', (rect, high) =>
    [[0.42, 0.13, 0.1], [0.14, 0.23, 0.33], [0.42, 0.3, 0.12], [0.15, 0.27, 0.2], [0.34, 0.33, 0.3], [0.3, 0.16, 0.1], [0.2, 0.2, 0.22], [0.2, 0.3, 0.33]].forEach((c, i) => {
      rect(i * 20, -1, 20, high + 2, c, 0);
      for (let q = 0; q < 20; q += 2) rect(i * 20 + q, -1, 0.12, high + 2, c.map(v => v * 0.6), -0.2);
    })
  );
  // Dirt and wear over it all, then what stands out as a normal map.
  const im = G.getImageData(0, 0, S, S).data,
    hi = H.getImageData(0, 0, S, S).data,
    map = new Uint8Array(im.buffer),
    bump = new Uint8Array(S * S * 4),
    at = (x, y) => hi[(Math.max(0, Math.min(S - 1, y)) * S + ((x + S) % S)) * 4];
  for (const k in ROWS) {
    const { y: y0, high } = ROWS[k],
      worn = k === 'white' ? 0.6 : 1,
      paint = k === 'white',
      wall = /house|shop|works|base/.test(k);
    for (let j = 0; j < high; j++) {
      // (its edge goes on into the gap about it, or the next one's colour would show from far off)
      const y = y0 + j,
        from = y0 + Math.max(GAP, Math.min(high - GAP - 1, j)),
        d = (from - y0 - GAP) / (high - 2 * GAP);
      for (let x = 0; x < S; x++) {
        const p = (y * S + x) * 4,
          q = (from * S + x) * 4,
          // (smooth noise off a table 256 wide: whole numbers of that to the sheet's length, so it meets itself)
          n = rough((x * 256) / S, from / 9) * 0.5 + rough((x * 512) / S, from / 3.7 + 40) * 0.3 + rough((x * 1024) / S, from / 1.9 + 90) * 0.35,
          run = wall ? 0.13 * Math.max(0, rough((x * 256) / S, from / 90 + 7)) * (0.4 + d) + 0.2 * Math.max(0, d - 0.82) * 4 : 0,
          m = 1 + worn * (0.13 * n - run);
        // (paint is worn through to the road where that is rough)
        const gone = paint ? Math.max(0, Math.min(1, 2.4 * rough((x * 512) / S, from / 5 + 130) + 0.7 * rough((x * 2048) / S, from / 1.3 + 160) - 0.85)) * 0.8 : 0;
        for (let c = 0; c < 3; c++) map[p + c] = Math.max(0, Math.min(255, im[q + c] * m * (1 - gone) + road[c] * 255 * gone));
        map[p + 3] = 255;
        const dx = (at(x - 1, from) - at(x + 1, from)) / 90 + 0.05 * rough((x * 1024) / S, from / 2 + 20),
          dy = (at(x, Math.max(y0 + GAP, from - 1)) - at(x, Math.min(y0 + high - GAP - 1, from + 1))) / 90 + 0.05 * rough((x * 1024) / S, from / 2 + 60),
          l = Math.hypot(dx, dy, 1);
        bump[p] = 128 + (127 * dx) / l;
        bump[p + 1] = 128 + (127 * dy) / l;
        bump[p + 2] = 128 + 127 / l;
        bump[p + 3] = wall ? 60 : 26; // (its gloss)
      }
    }
  }
  const out = [map, bump].map(d => pictureFrom(d, S, S));
  for (const t of out) {
    t.wrapS = THREE.RepeatWrapping;
    t.needsUpdate = true;
  }
  return lit(...out);
}

// The base game's own wall picture is small and its models stretch it: from as near as craft fly by, a blur of streaks. A
// city's blocks with it wear one made here instead, each as large as it is drawn: panels and courses with a few slits and
// vents up the walls, slabs on what lies level or slopes.
const HIGH = 80; // units up its walls before it repeats (LONG along)
// Two pictures, colours and what stands out, `W` by `H` dots for LONG by `high` units, drawn by `f(rect)`: rect(x, y, w, h,
// tone, up, colour). `worn(x, y)`: how light it is there, in dots.
function drawn(W, H, high, f, worn) {
  const canvas = () => {
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.scale(W / LONG, H / high);
      return g;
    },
    [G, B] = [canvas(), canvas()];
  f((x, y, w, h, tone, up, colour = null) => {
    const c = colour || [tone * 1.01, tone, tone * 0.975];
    G.fillStyle = `rgb(${c.map(v => Math.round(255 * v)).join()})`;
    const v = Math.round(128 + up * 100);
    B.fillStyle = `rgb(${v},${v},${v})`;
    for (const at of x + w > LONG ? [x, x - LONG] : [x]) for (const g of [G, B]) g.fillRect(at, y, w, h);
  });
  const im = G.getImageData(0, 0, W, H).data,
    hi = B.getImageData(0, 0, W, H).data,
    map = new Uint8Array(im.buffer),
    bump = new Uint8Array(W * H * 4),
    at = (x, y) => hi[(((y + H) % H) * W + ((x + W) % W)) * 4];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 4,
        a = (x * 256) / W,
        b = (y * 256) / H,
        m = worn ? worn(x, y) : 1 + 0.05 * rough(a, b) + 0.04 * rough(a * 4, b * 2) + 0.025 * rough(a * 8, b * 8) - 0.09 * Math.max(0, rough(a * 4, b / 2 > 64 ? 128 - b / 2 : b / 2));
      for (let c = 0; c < 3; c++) map[p + c] = Math.max(0, Math.min(255, im[p + c] * m));
      map[p + 3] = 255;
      const dx = (at(x - 1, y) - at(x + 1, y)) / 90 + 0.02 * rough(a * 8, b * 8 + 20),
        dy = (at(x, y - 1) - at(x, y + 1)) / 90 + 0.02 * rough(a * 8, b * 8 + 60),
        l = Math.hypot(dx, dy, 1);
      bump.set([128 + (127 * dx) / l, 128 + (127 * dy) / l, 128 + 127 / l, 60], p);
    }
  const out = [map, bump].map(d => {
    const t = pictureFrom(d, W, H);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
  return out;
}
let faces = null;
function facesOf() {
  const make = (...of) => {
    const m = lit(...drawn(...of));
    m.defines.SIZED = 1;
    return m;
  };
  const u = (a, b) => pick(a, b, 910);
  // One panel: a dark joint round it, and `up` how far it stands out.
  const panel = (rect, x, y, w, h, tone, up) => {
    rect(x, y, w, h, tone * 0.42, -0.6);
    rect(x + 0.14, y + 0.14, w - 0.28, h - 0.28, tone, up);
    // (an edge that catches the light, and one that does not)
    rect(x + 0.14, y + 0.14, w - 0.28, 0.16, tone * 1.18, up);
    rect(x + 0.14, y + h - 0.34, w - 0.28, 0.2, tone * 0.72, up);
  };
  const wall = make(S, S / 2, HIGH, rect => {
    rect(0, 0, LONG, HIGH, 0.4, 0);
    // five courses, each a band and panels of two heights
    for (let c = 0; c < 5; c++) {
      const y = c * 16;
      for (let x = 0, k = 0; x < LONG; k++) {
        const w = Math.min(LONG - x, [8, 12, 16, 20][Math.floor(4 * u(c * 31 + k, 1))]),
          tone = 0.47 + 0.09 * u(c * 31 + k, 2),
          kind = u(c * 31 + k, 3),
          cut = kind < 0.45 ? 6 : 0;
        if (cut) panel(rect, x, y + 2.2, w, cut, tone * (0.92 + 0.16 * u(k, c + 4)), 0);
        panel(rect, x, y + 2.2 + cut, w, 13.8 - cut, tone, 0);
        const mid = x + w / 2;
        if (kind > 0.45 && kind < 0.68 && w > 8)
          // (slits, a few with a light behind)
          for (let q = 0; q < Math.floor((w - 3) / 2.6); q++) {
            const sx = x + (w - Math.floor((w - 3) / 2.6) * 2.6) / 2 + q * 2.6 + 0.65;
            rect(sx - 0.2, y + 5, 1.7, 6.4, tone * 0.62, 0.2);
            const on = u(c * 97 + k * 7 + q, 5) < 0.16;
            rect(sx, y + 5.2, 1.3, 6, 0, -0.7, on ? [0.62, 0.56, 0.42] : [0.075, 0.095, 0.11]);
          }
        else if (kind > 0.86) {
          // (a vent)
          const vw = Math.min(8, w - 3);
          rect(mid - vw / 2 - 0.4, y + 5.6, vw + 0.8, 5.6, tone * 0.66, 0.3);
          for (let q = 0; q < 8; q++) rect(mid - vw / 2, y + 6 + q * 0.62, vw, 0.34, 0.1, -0.6);
        } else if (kind > 0.68 && kind < 0.78) panel(rect, x + 1.6, y + 4.6, w - 3.2, 8.6, tone * 0.86, -0.4);
        x += w;
      }
      rect(0, y, LONG, 2.2, 0.2, -0.5);
      for (let x = 0; x < LONG; x += 20) rect(x + 0.1, y + 0.2, 19.8, 1.6, 0.55 + 0.04 * u(x, c), 0.4);
    }
  });
  const roof = make(S / 2, S / 2, LONG, rect => {
    for (let j = 0; j < 16; j++)
      for (let i = 0; i < 8; i++) {
        const tone = 0.42 + 0.06 * u(i + 60, j);
        panel(rect, i * 20 + (j % 2 ? 10 : 0), j * 10, 20, 10, tone, 0);
      }
    // (hatches and gratings)
    for (let k = 0; k < 9; k++) {
      const x = 4 + 20 * Math.floor(8 * u(k, 71)),
        y = 2 + 10 * Math.floor(16 * u(k, 72));
      rect(x, y, 7, 6, 0.24, 0.4);
      rect(x + 0.5, y + 0.5, 6, 5, k % 2 ? 0.36 : 0.16, 0.2);
      if (!(k % 2)) for (let q = 0; q < 6; q++) rect(x + 0.7, y + 0.8 + q * 0.75, 5.6, 0.3, 0.3, 0.3);
    }
  });
  return { wall, roof };
}
// `inst`: a model as loaded (its shapes are shared with other battles, so it gets its own).
// `low`: one of the walls along the canal, stretched as much: all slabs.
export function calmWalls(inst, low = false) {
  if (inst.calm || (!low && !inst.model.meshes.some(m => m.subs.some(s => /^W_UrbWall_A\./i.test(s.material?.params?.BaseTexture || ''))))) return;
  inst.calm = true;
  const meshes = [];
  // (its own lights went with its own windows)
  if (!low) inst.root.traverse(o => o.isMesh && o.material.userData?.additive && (o.visible = false));
  inst.root.traverse(o => o.isMesh && !Array.isArray(o.material) && !o.material.transparent && !/COLLISION|SHADOW/i.test(o.name || o.parent?.name || '') && meshes.push(o));
  faces ||= facesOf();
  for (const o of meshes) {
    const from = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry,
      P = from.attributes.position.array,
      N = from.attributes.normal.array,
      put = [0, 1].map(() => ({ position: [], normal: [], uv: [], tangent: [], binormal: [] }));
    for (let t = 0; t < P.length; t += 9) {
      const n = [0, 1, 2].map(k => N[t + k] + N[t + 3 + k] + N[t + 6 + k]),
        flat = Math.abs(n[2]) > 0.5 * Math.hypot(n[0], n[1]),
        g = put[flat ? 1 : 0],
        // (the ways its picture runs: along, and down it)
        [a, b] = flat ? [[1, 0, 0], [0, 1, 0]] : [Math.abs(n[0]) > Math.abs(n[1]) ? [0, 1, 0] : [1, 0, 0], [0, 0, -1]];
      for (let v = t; v < t + 9; v += 3) {
        g.position.push(P[v], P[v + 1], P[v + 2]);
        g.normal.push(N[v], N[v + 1], N[v + 2]);
        g.tangent.push(...a);
        g.binormal.push(...b);
        g.uv.push(1 / LONG, 1 / (flat || low ? LONG : HIGH));
      }
    }
    put.forEach((g, k) => {
      const geo = new THREE.BufferGeometry(),
        count = g.position.length / 3;
      for (const key in g) geo.setAttribute(key, new THREE.Float32BufferAttribute(g[key], key === 'uv' ? 2 : 3));
      geo.setIndex([...Array(count).keys()]);
      const mesh = k ? o.clone(false) : o;
      mesh.geometry = geo;
      mesh.material = k || low ? faces.roof : faces.wall;
      if (k) o.parent.add(mesh);
    });
  }
}

// Where there is a pavement in `land`'s city: `{ strips, corners, squares, at }`. A strip runs along a block's edge: `x`: along
// x or y, from `a` to `b` at `line`, the street on the side `out` (1 or -1), `ends` how each of its ends is: 'round' a
// block's corner, 'in' against another strip, 'cut' where it stops. `at(x, y)`: how high it is there.
export function pavesOf(land) {
  const P = land.city,
    R = Math.floor(Math.min(P.solid, land.halfX + PAST) / CELL),
    N = 2 * R,
    mid = i => (i - R + 0.5) * CELL,
    kind = new Uint8Array(N * N);
  const level = (x, y) => {
    const h = land.heightAt(x, y);
    return [[-19, -19], [19, -19], [19, 19], [-19, 19]].every(([a, b]) => Math.abs(land.heightAt(x + a, y + b) - h) < 0.25);
  };
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = mid(i),
        y = mid(j),
        k = P.kindAt(x, y);
      kind[j * N + i] = k === 'block' ? 1 : k === 'street' && P.ownAt(x, y) !== 1 ? 2 : 0;
    }
  const of = (i, j) => (i < 0 || j < 0 || i >= N || j >= N ? 0 : kind[j * N + i]),
    strips = [],
    corners = [];
  for (const along of [true, false])
    for (const out of [1, -1])
      for (let l = 1; l < N - 1; l++) {
        const b = t => (along ? of(t, l) : of(l, t)),
          s = t => (along ? of(t, l + out) : of(l + out, t)),
          flat = t => (along ? level(mid(t), mid(l + out)) && level(mid(t), mid(l)) : level(mid(l + out), mid(t)) && level(mid(l), mid(t)));
        for (let t = 0; t < N; t++) {
          if (b(t) !== 1 || s(t) !== 2 || !flat(t)) continue;
          const from = t;
          while (t + 1 < N && b(t + 1) === 1 && s(t + 1) === 2 && flat(t + 1)) t++;
          const line = (l - R + (out > 0 ? 1 : 0)) * CELL,
            end = q => (s(q) === 1 ? 'in' : b(q) === 2 && s(q) === 2 ? 'round' : 'cut');
          const o = { x: along, a: (from - R) * CELL, b: (t + 1 - R) * CELL, line, out, ends: [end(from - 1), end(t + 1)] };
          strips.push(o);
          if (along) [o.a, o.b].forEach((x, k) => o.ends[k] === 'round' && corners.push({ x, y: line, sx: k ? 1 : -1, sy: out }));
        }
      }
  // (and the ground within the blocks, where there is any between the houses: as few pieces as there can be)
  const floors = [];
  let before = new Map();
  for (let j = 0; j < N; j++) {
    const now = new Map();
    for (let i = 0; i < N; i++) {
      const good = q => of(q, j) === 1 && level(mid(q), mid(j));
      if (!good(i)) continue;
      const from = i;
      while (i + 1 < N && good(i + 1)) i++;
      const key = from + ',' + i,
        f = before.get(key) || [(from - R) * CELL, (j - R) * CELL, (i + 1 - R) * CELL, 0];
      if (!before.has(key)) floors.push(f);
      f[3] = (j + 1 - R) * CELL;
      now.set(key, f);
    }
    before = now;
  }
  // (the borders of the squares, with a way in on each side)
  const squares = [];
  for (let i = 0; i + 1 < P.across.length; i++)
    for (let j = 0; j + 1 < P.along.length; j++) if (P.isSquare(i, j)) squares.push([P.across[i][1], P.along[j][1], P.across[i + 1][0], P.along[j + 1][0]]);
  const targets = land.standing.flatMap(s => {
    const b = landSolidOf(getModelData(s.type.str('Space_Model_Name')))?.box,
      k = s.type.num('Scale_Factor', 1);
    return b ? [{ s, b: b.map(v => v * k) }] : [];
  });
  // (what else of the raid's base stands about, each on paving of its own, 12 wider than it all round)
  const yards = (land.base || []).flatMap(({ x, y }) => {
    const t = land.things.list.find(o => o.x === x && o.y === y && o.shape?.box);
    if (!t) return [];
    const { m } = t,
      b = t.shape.box,
      [k, h] = [Math.hypot(m[0], m[1]), Math.hypot(m[4], m[5])],
      [p, q] = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2];
    return [{ x: m[12] + m[0] * p + m[4] * q, y: m[13] + m[1] * p + m[5] * q, c: m[0] / k, n: m[1] / k, l: (b[3] - b[0]) * k + 24, w: (b[4] - b[1]) * h + 24 }];
  });
  const built = (x, y, room) =>
    targets.some(({ s, b }) => {
      const c = Math.cos(s.heading),
        n = Math.sin(s.heading),
        p = -n * (x - s.x) + c * (y - s.y),
        q = -c * (x - s.x) - n * (y - s.y);
      return p > b[0] - room && p < b[3] + room && q > b[1] - room && q < b[4] + room;
    }) || yards.some(o => Math.abs((x - o.x) * o.c + (y - o.y) * o.n) < o.l / 2 + room && Math.abs((y - o.y) * o.c - (x - o.x) * o.n) < o.w / 2 + room);
  const borders = [];
  for (const [x0, y0, x1, y1] of squares) {
    const mx = (x0 + x1) / 2,
      my = (y0 + y1) / 2,
      free = (x, y) => !built(x, y, BORDER + 6),
      put = (a, b, c, d) => {
        const n = Math.ceil(Math.max(c - a, d - b) / 20);
        for (let k = 0; k <= n; k++) if (!free(a + ((c - a) * k) / n, b + ((d - b) * k) / n)) return;
        borders.push([a, b, c, d]);
      };
    // (the ones along x have the corners; the command center's square has something of its own on each)
    const main = land.standing.some(s => s.stage === 3 && Math.hypot(s.x - mx, s.y - my) < 60),
      c = main ? 46 : -BORDER,
      d = main ? 46 : BORDER;
    for (const y of [y0, y1]) {
      put(x0 + c, y - BORDER, mx - GATE, y + BORDER);
      put(mx + GATE, y - BORDER, x1 - c, y + BORDER);
    }
    for (const x of [x0, x1]) {
      put(x - BORDER, y0 + d, x + BORDER, my - GATE);
      put(x - BORDER, my + GATE, x + BORDER, y1 - d);
    }
  }
  const cells = new Map(),
    note = (x0, y0, x1, y1, f) => {
      for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
        for (let j = Math.floor(y0 / CELL); j <= Math.floor(y1 / CELL); j++) {
          const k = i * 65536 + j;
          if (!cells.has(k)) cells.set(k, []);
          cells.get(k).push([x0, y0, x1, y1, f]);
        }
    };
  for (const o of strips) {
    const u = [o.line - o.out * UNDER, o.line + o.out * WALK].sort((a, b) => a - b);
    note(...(o.x ? [o.a, u[0], o.b, u[1]] : [u[0], o.a, u[1], o.b]), null);
  }
  for (const c of corners) note(...[[c.x, c.x + c.sx * WALK], [c.y, c.y + c.sy * WALK]].map(v => v.sort((a, b) => a - b)).reduce(([a, b], [d, e]) => [a, d, b, e]), (x, y) => Math.hypot(x - c.x, y - c.y) <= WALK);
  for (const b of borders) note(...b, null);
  const at = (x, y) => ((cells.get(Math.floor(x / CELL) * 65536 + Math.floor(y / CELL)) || []).some(([a, b, c, d, f]) => x >= a && x <= c && y >= b && y <= d && (!f || f(x, y))) ? KERB : 0);
  return { strips, corners, floors, borders, squares, yards, at, built };
}

// All of it as tiles for the view: `{ x, y, wide, far, meshes }`. `boxes`: the beds, plinths and pads to build ([kind, x, y,
// z, turn, long, across, high]).
export function paveStreets(land, paves, boxes, road = [0.3, 0.3, 0.29]) {
  const P = land.city,
    tiles = new Map(),
    material = sheet(road),
    ground = (x, y) => land.heightAt(x, y);
  let tile = null;
  const go = (x, y) => {
    const i = Math.floor(x / TILE),
      j = Math.floor(y / TILE),
      k = i + ',' + j;
    tile = tiles.get(k);
    if (!tile) tiles.set(k, (tile = { x: (i + 0.5) * TILE, y: (j + 0.5) * TILE, wide: TILE, far: FAR, pos: [], nor: [], tan: [], bin: [], uv: [], idx: [] }));
  };
  // A corner of something: `p` its place, on row `k` at `u` (units along) and `f` (0 its top, 1 its foot).
  const point = (p, n, t, b, k, u, f) => {
    const { y, high } = ROWS[k];
    tile.pos.push(...p);
    tile.nor.push(...n);
    tile.tan.push(...t);
    tile.bin.push(...b);
    tile.uv.push(u / LONG, (y + GAP + f * (high - 2 * GAP)) / S);
    return tile.pos.length / 3 - 1;
  };
  // A flat piece from `p`: `l` along `t` and `h` along `b` (its picture runs that way), faced to b x t.
  const face = (p, t, b, l, h, k, u = 0, f0 = 0, f1 = null) => {
    const n = [b[1] * t[2] - b[2] * t[1], b[2] * t[0] - b[0] * t[2], b[0] * t[1] - b[1] * t[0]],
      to = f1 ?? Math.min(1, f0 + h / ROWS[k].units),
      c = [
        [0, 0],
        [0, h],
        [l, h],
        [l, 0]
      ].map(([q, r]) => point([0, 1, 2].map(a => p[a] + t[a] * q + b[a] * r), n, t, b, k, u + q, r ? to : f0));
    tile.idx.push(c[0], c[1], c[2], c[0], c[2], c[3]);
  };
  const DOWN = [0, 0, -1],
    X = [1, 0, 0],
    Y = [0, 1, 0],
    neg = v => v.map(a => -a);
  // A flat top over x0..x1 by y0..y1 at `z`, its picture along x or y; cut where that would run past its row.
  const top = (x0, y0, x1, y1, z, k, along = true, u = null) => {
    if (x1 - x0 < 0.01 || y1 - y0 < 0.01) return;
    const h = ROWS[k].units;
    if (along) for (let y = y1; y > y0 + 0.01; y -= h) face([x0, y, z], X, neg(Y), x1 - x0, Math.min(h, y - y0), k, u ?? x0);
    else for (let x = x0; x < x1 - 0.01; x += h) face([x, y0, z], Y, X, y1 - y0, Math.min(h, x1 - x), k, u ?? y0);
  };
  // An upright side from (ax, ay) to (bx, by), seen with the first at its left; `z` its top.
  const side = (ax, ay, bx, by, z, h, k, u = null, f0 = 0, f1 = null) => {
    const l = Math.hypot(bx - ax, by - ay);
    if (l > 0.01) face([ax, ay, z], [(bx - ax) / l, (by - ay) / l, 0], DOWN, l, h, k, u ?? (Math.abs(bx - ax) > 0.01 ? ax : ay), f0, f1);
  };
  const DEEP = KERB + 0.4;
  // ---- the pavements
  for (const [n, o] of paves.strips.entries()) {
    const { x: along, a, b, line, out, ends } = o,
      z = ground(...(along ? [(a + b) / 2, line + out * 9] : [line + out * 9, (a + b) / 2])) + KERB;
    // (long ones in pieces, each to its tile)
    for (let from = a; from < b - 0.01; from += TILE / 4) {
      const to = Math.min(b, from + TILE / 4),
        first = from === a,
        last = to >= b - 0.01,
        u = from + 40 * Math.floor(4 * pick(n, 0, 910));
      go(...(along ? [(from + to) / 2, line] : [line, (from + to) / 2]));
      const strip = (t0, t1, d0, d1, k) => {
        const [p, q] = [line + out * d0, line + out * d1].sort((m, w) => m - w);
        along ? top(t0, p, t1, q, z, k, true, u + t0 - from) : top(p, t0, q, t1, z, k, false, u + t0 - from);
      };
      // (what is in the corner between two is the one's along x)
      const less = k => (!along && ends[k] === 'in' ? WALK - STONE : 0),
        short = (k, w) => (ends[k] === 'in' ? w : 0),
        t0 = from + (first ? less(0) : 0),
        t1 = to - (last ? less(1) : 0);
      strip(t0, t1, 0, WALK - STONE, 'walk');
      const k0 = from + (first ? short(0, WALK - (along ? STONE : 0)) : 0),
        k1 = to - (last ? short(1, WALK - (along ? STONE : 0)) : 0),
        e = line + out * WALK;
      strip(k0, k1, WALK - STONE, WALK, 'kerb');
      // its edge to the street, seen from there; and to the block, where nothing stands on that
      const f0 = from + (first ? short(0, WALK) : 0),
        f1 = to - (last ? short(1, WALK) : 0),
        ends2 = v => (along ? (out > 0 ? [f1, v, f0, v] : [f0, v, f1, v]) : out > 0 ? [v, f0, v, f1] : [v, f1, v, f0]);
      side(...ends2(e), z, DEEP, 'side');
      const w = line,
        back = ends2(w);
      side(back[2], back[3], back[0], back[1], z, DEEP, 'side');
      for (const [k, t, on] of [
        [0, from, first],
        [1, to, last]
      ]) {
        if (!on || ends[k] !== 'cut') continue;
        const [p, q] = [line, line + out * WALK],
          way = (k ? 1 : -1) * out * (along ? 1 : -1);
        const [m, r] = way > 0 ? [p, q] : [q, p];
        along ? side(t, m, t, r, z, DEEP, 'side') : side(m, t, r, t, z, DEEP, 'side');
      }
    }
  }
  for (const [x0, y0, x1, y1] of paves.floors) {
    go((x0 + x1) / 2, (y0 + y1) / 2);
    top(x0, y0, x1, y1, ground(x0 + 20, y0 + 20) + KERB, 'plaza');
  }
  // round the blocks' corners
  const BITS = 8;
  for (const { x, y, sx, sy } of paves.corners) {
    go(x, y);
    const z = ground(x + sx * 6, y + sy * 6) + KERB,
      UP = [0, 0, 1],
      r = WALK - STONE,
      turn = sx * sy > 0,
      at = (k, d) => {
        const a = (k / BITS) * (Math.PI / 2);
        return [x + sx * Math.cos(a) * d, y + sy * Math.sin(a) * d];
      },
      c = point([x, y, z], UP, X, neg(Y), 'walk', x, 0),
      arc = [],
      ring = [];
    for (let k = 0; k <= BITS; k++) {
      const [px, py] = at(k, r);
      arc.push(point([px, py, z], UP, X, neg(Y), 'walk', px, Math.abs(py - y) / 40));
      const out = at(k, WALK),
        n = [(out[0] - x) / WALK, (out[1] - y) / WALK, 0],
        t = [-n[1], n[0], 0],
        u = ((k / BITS) * Math.PI * WALK) / 2;
      ring.push([point([px, py, z], UP, t, n, 'kerb', u, 0), point([...out, z], UP, t, n, 'kerb', u, 1), point([...out, z], n, t, DOWN, 'side', u, 0), point([...out, z - DEEP], n, t, DOWN, 'side', u, 1)]);
    }
    const tri = (a, b, d) => tile.idx.push(a, ...(turn ? [b, d] : [d, b]));
    for (let k = 0; k < BITS; k++) {
      const [a, b] = [ring[k], ring[k + 1]];
      tri(c, arc[k], arc[k + 1]);
      tri(a[0], a[1], b[1]);
      tri(a[0], b[1], b[0]);
      tri(a[2], a[3], b[3]);
      tri(a[2], b[3], b[2]);
    }
  }
  // Something with four sides and a flat top, turned `turn`: `edge` wide its rim of row `rim`, `k` what is in it, `sunk` lower.
  const block = (x, y, z, turn, long, across, high, walls, rim, edge, k, sunk = 0) => {
    go(x, y);
    // (as the game's models lie: their x along the world's y at no turn)
    const a = ((turn + 90) * Math.PI) / 180,
      t = [Math.cos(a), Math.sin(a), 0],
      b = [-t[1], t[0], 0],
      at = (p, q, h = z) => [x + t[0] * p + b[0] * q, y + t[1] * p + b[1] * q, h],
      [l, w] = [long / 2, across / 2],
      u = 20 * Math.floor(8 * pick(x, y, 911)),
      foot = high + 0.4,
      wall = (p, d, len, h, top) => face(p, d, DOWN, len, h, walls, u, 0, Math.min(1, h / ROWS[walls].units)) || top;
    wall(at(-l, -w), t, long, foot);
    wall(at(l, -w), b, across, foot);
    wall(at(l, w), neg(t), long, foot);
    wall(at(-l, w), neg(b), across, foot);
    // (the rim: the ones along it have the corners)
    face(at(-l, -w + edge), t, neg(b), long, edge, rim, u, 0, 1);
    face(at(l, w - edge), neg(t), b, long, edge, rim, u, 0, 1);
    face(at(-l + edge, w - edge), neg(b), neg(t), across - 2 * edge, edge, rim, u, 0, 1);
    face(at(l - edge, -w + edge), b, t, across - 2 * edge, edge, rim, u, 0, 1);
    const [m, n] = [l - edge, w - edge],
      deep = z - sunk;
    if (sunk) {
      face(at(-m, n), t, DOWN, 2 * m, sunk, 'side', u, 0, 1);
      face(at(m, -n), neg(t), DOWN, 2 * m, sunk, 'side', u, 0, 1);
      face(at(-m, -n), b, DOWN, 2 * n, sunk, 'side', u, 0, 1);
      face(at(m, n), neg(b), DOWN, 2 * n, sunk, 'side', u, 0, 1);
    }
    for (let q = n; q > -n + 0.01; q -= ROWS[k].units) face(at(-m, q, deep), t, neg(b), 2 * m, Math.min(ROWS[k].units, q + n), k, u);
  };
  // the squares: a border round each and a floor within it, plates between the ways in and pavement on those
  for (const [x0, y0, x1, y1] of paves.borders) {
    const x = (x0 + x1) / 2,
      y = (y0 + y1) / 2;
    block(x, y, ground(x, y) + KERB, -90, x1 - x0, y1 - y0, KERB, 'side', 'kerb', STONE, 'walk');
  }
  for (const { x, y, c, n, l, w } of paves.yards) block(x, y, ground(x, y) + 0.7, (Math.atan2(n, c) * 180) / Math.PI - 90, l, w, 0.7, 'side', 'kerb', STONE, 'plaza');
  for (const [x0, y0, x1, y1] of paves.squares) {
    const mx = (x0 + x1) / 2,
      my = (y0 + y1) / 2,
      z = ground(mx, my) + 0.3,
      WAY = GATE - 4,
      w = (a, b, c, d, k, along) => {
        go((a + c) / 2, (b + d) / 2);
        top(a, b, c, d, z, k, along, 0);
      };
    w(x0, my - WAY, x1, my + WAY, 'walk', true);
    w(mx - WAY, y0, mx + WAY, my - WAY, 'walk', false);
    w(mx - WAY, my + WAY, mx + WAY, y1, 'walk', false);
    for (const [a, c] of [[x0, mx - WAY], [mx + WAY, x1]]) for (const [b, d] of [[y0, my - WAY], [my + WAY, y1]]) w(a, b, c, d, 'plaza', true);
  }
  // ---- the paint: along the middle of each street, a line and a crossing where it ends
  const most = land.halfX + HOUSES + 600,
    PAINT = 0.45;
  for (const [L, M, up] of [
    [P.across, P.along, true],
    [P.along, P.across, false]
  ])
    for (let i = 1; i + 1 < L.length; i++) {
      const [a, b, wide] = L[i],
        m = (a + b) / 2;
      if (Math.abs(m) > most) continue;
      for (let j = 0; j + 1 < M.length; j++) {
        const [from, to] = [M[j][1], M[j + 1][0]],
          mid = (from + to) / 2;
        if (Math.abs(mid) > most || (!wide && (up ? P.joined(i, j, false) : P.joined(j, i, true)))) continue;
        const at = (t, d) => (up ? [m + d, t] : [t, m + d]),
          g = ground(...at(mid, 0));
        // (only on a level street all its way, and not on the map's own ground)
        let ok = true;
        for (let t = from + 4; t < to; t += 24) for (const d of [-40, 0, 40]) if (P.kindAt(...at(t, d)) !== 'street' || P.ownAt(...at(t, d)) === 1 || Math.abs(ground(...at(t, d)) - g) > 0.25) ok = false;
        if (!ok) continue;
        go(...at(mid, 0));
        const z = g + PAINT,
          stroke = (t0, t1, d0, d1, k) => {
            const [p, q] = [at(t0, d0), at(t1, d1)];
            const [x0, x1] = [p[0], q[0]].sort((v, w) => v - w),
              [y0, y1] = [p[1], q[1]].sort((v, w) => v - w);
            // (the paint's picture is 6 high)
            up ? face([x0, y0, z], Y, X, y1 - y0, x1 - x0, k, y0, 0, Math.min(1, (x1 - x0) / 6)) : face([x0, y1, z], X, neg(Y), x1 - x0, y1 - y0, k, x0, 0, Math.min(1, (y1 - y0) / 6));
          };
        const half = (b - a) / 2 - WALK,
          CROSS = 14,
          s0 = from + 6,
          s1 = to - 6;
        for (const [e, s] of [
          [s0, 1],
          [s1, -1]
        ]) {
          for (let d = -half + 4; d <= half - 3; d += 6.4) stroke(e, e + s * CROSS, d - 1.6, d + 1.6, 'white');
          // (the line to stop at, for those who come up to it)
          stroke(e + s * (CROSS + 5), e + s * (CROSS + 7), s > 0 === up ? -half + 2 : 2, s > 0 === up ? -2 : half - 2, 'white');
        }
        const t0 = s0 + CROSS + 8,
          t1 = s1 - CROSS - 8;
        if (wide) for (const d of [-1.3, 1.3]) stroke(t0, t1, d - 0.45, d + 0.45, 'white');
        const lanes = wide ? [-half / 2, half / 2] : [0],
          n = Math.floor((t1 - t0 + 14) / 28);
        for (const d of lanes) for (let k = 0; k < n; k++) stroke(t0 + k * 28, t0 + k * 28 + 12, d - 0.5, d + 0.5, 'white');
        for (const d of wide ? [-half + 2.2, half - 2.2] : []) stroke(t0, t1, d - 0.4, d + 0.4, 'white');
      }
    }
  // ---- the houses' ground floors: first where each stands
  const plots = [],
    near = new Map(),
    Q = 200;
  for (const t of land.things.list) {
    if (!/^Tower_Block/.test(t.type.name) || Math.max(Math.abs(t.x) - land.halfX, Math.abs(t.y) - land.halfY) > HOUSES) continue;
    const b = landSolidOf(getModelData(t.file))?.box;
    if (!b) continue;
    const g = ground(t.x, t.y);
    if (t.m[14] + b[2] * t.m[10] > g + 3) continue;
    const span = a => {
        const v = [0, 3].flatMap(i => [1, 4].map(j => t.m[a] * b[i] + t.m[4 + a] * b[j] + t.m[12 + a]));
        return [Math.min(...v), Math.max(...v)];
      },
      [x0, x1] = span(0),
      [y0, y1] = span(1),
      high = (b[5] - b[2]) * t.m[10];
    if (high < 8) continue;
    const o = [t, g, high, x0, x1, y0, y1];
    plots.push(o);
    for (let i = Math.floor(x0 / Q); i <= Math.floor(x1 / Q); i++)
      for (let j = Math.floor(y0 / Q); j <= Math.floor(y1 / Q); j++) {
        const k = i * 65536 + j;
        near.set(k, [...(near.get(k) || []), o]);
      }
  }
  // (`h`: how high it has to be there)
  const taken = (x, y, h) => (near.get(Math.floor(x / Q) * 65536 + Math.floor(y / Q)) || []).some(([, , high, a, b, c, d]) => high >= h && x > a && x < b && y > c && y < d);
  for (const [t, g, high, x0, x1, y0, y1] of plots) {
    const low = high < 20;
    const u = k => pick(t.x, t.y, 920 + k),
      // (no two side by side quite as high or as far out)
      out = low ? 0.6 + 0.4 * u(0) : 1 + 3.4 * u(0),
      H = low ? high - 1.6 : Math.min(high - 8, [13.4, 15.2, 18.6][Math.floor(3 * u(1))] + 0.8 * u(3)),
      row = low ? 'base' : /Wall_[AB]/i.test(t.file) ? (u(4) < 0.75 ? 'works' : 'shop') : u(4) < 0.45 ? 'shop' : 'house',
      z = g + KERB + H;
    go(t.x, t.y);
    for (const [ax, ay, bx, by, nx, ny] of [
      [x0, y0, x1, y0, 0, -1],
      [x1, y0, x1, y1, 1, 0],
      [x1, y1, x0, y1, 0, 1],
      [x0, y1, x0, y0, -1, 0]
    ]) {
      const l = Math.hypot(bx - ax, by - ay);
      // (only where there is a street, a gap or something lower before it, not the next house)
      if ([0.1, 0.3, 0.5, 0.7, 0.9].every(q => taken(ax + (bx - ax) * q + nx * 7, ay + (by - ay) * q + ny * 7, low ? 0 : H))) continue;
      const tx = (bx - ax) / l,
        ty = (by - ay) / l,
        at = (p, o) => [ax + tx * p + nx * o, ay + ty * p + ny * o],
        // (a door in its middle)
        u0 = (u(2) < 0.5 ? 30 : 110) - l / 2 + 160,
        wall = (p0, p1, o, zz, h, k, uu, f0, f1) => side(...at(p0, o), ...at(p1, o), zz, h, k, uu, f0, f1);
      wall(-out, l + out, out, z, H + 0.5, row, u0 - out, 0, 1);
      // (and its foot, down to where there is no pavement)
      wall(-out, l + out, out, z - H - 0.5, KERB, 'side', u0, 0, 1);
      // its ledge: a band that stands out, and its top, back to the wall
      const o2 = out + (low ? 0.8 : 1.5),
        th = low ? 1.2 : 1.7,
        lift = Math.abs(tx) > 0.5 ? 0 : 0.06,
        deep = low ? 8 : 15;
      wall(-o2, l + o2, o2, z + th + lift, th, 'cap', u0, 0, 0.3);
      // (behind it, or from below one looks past the wall's top at the sky)
      wall(-out, l + out, out, z + th, th + 0.1, 'cap', u0, 0.75, 0.95);
      face([...at(-o2, -deep), z + th + lift], [tx, ty, 0], [nx, ny, 0], l + 2 * o2, deep + o2, 'walk', u0, 0, (deep + o2) / ROWS.walk.units);
      if (low) continue;
      // (a post at each end: a window may be cut there)
      for (const [p, q] of [[-out - 0.5, -out + 1.3], [l + out - 1.3, l + out + 0.5]]) {
        const o3 = out + 0.5;
        wall(p, q, o3, z, H + 0.5, row, 159.1, 0, 1);
        side(...at(q, o3), ...at(q, out - 0.5), z, H + 0.5, row, 159.1, 0, 1);
        side(...at(p, out - 0.5), ...at(p, o3), z, H + 0.5, row, 159.1, 0, 1);
      }
      // a hood over each door
      for (let d = 30 - (((u0 % 80) + 80) % 80); d < l - 9; d += 80) {
        if (d < 9) continue;
        const h = z - (3.6 / 15) * (H + 0.5),
          kind = 'cloth',
          // (dark but for the shops')
          c = 20 * (row === 'shop' ? Math.floor(8 * u(5)) : 6) + 3;
        wall(d - 6.6, d + 6.6, out + 2.6, h, 0.9, kind, c, 0, 0.3);
        face([...at(d - 6.6, out), h], [tx, ty, 0], [nx, ny, 0], 13.2, 2.6, kind, c, 0.4, 0.9);
        for (const [p, w] of [[d - 6.6, -1], [d + 6.6, 1]]) w < 0 ? side(...at(p, out), ...at(p, out + 2.6), h, 0.9, kind, c, 0, 0.3) : side(...at(p, out + 2.6), ...at(p, out), h, 0.9, kind, c, 0, 0.3);
      }
    }
  }
  // ---- beds, plinths and pads
  for (const [kind, x, y, z, turn, long, across, high] of boxes) {
    if (kind === 'plinth') block(x, y, z + high, turn, long, across, high, 'base', 'cap', Math.min(3, long / 6), 'walk');
    else if (kind === 'pad') block(x, y, z + high, turn, long, across, high, 'base', 'white', 1.4, 'plaza');
    else if (kind === 'paving') block(x, y, z + high, turn, long, across, high, 'side', 'kerb', STONE, 'plaza');
    else block(x, y, z + high, turn, long, across, high, 'base', 'cap', kind === 'hedge' || kind === 'tub' ? 1.6 : 2.6, 'turf', 0.9);
  }
  return [...meshesOf(tiles, material), ...wallQuays(land)];
}
// (tiles as gathered, each as a mesh)
const meshesOf = (tiles, material) =>
  [...tiles.values()].map(({ pos, nor, tan, bin, uv, idx, ...t }) => {
    const g = new THREE.BufferGeometry(),
      f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n);
    g.setAttribute('position', f(pos, 3));
    g.setAttribute('normal', f(nor, 3));
    g.setAttribute('uv', f(uv, 2));
    g.setAttribute('tangent', f(tan, 3));
    g.setAttribute('binormal', f(bin, 3));
    g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1));
    g.computeBoundingSphere();
    g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, material);
    mesh.matrixAutoUpdate = false;
    mesh.visible = false;
    return { ...t, meshes: [mesh] };
  });

// ---- the walls of its basins (sflandquay.js): a coping along the top, blocks below it down to a ledge at the water, and a
// post every so often. One picture: on its lower part the foot, wet and green, above it blocks that go on up.
const FOOT = 40, // units up the slope that the foot is
  UP = 80, // and the blocks before they repeat
  BAY = 80,
  DRAIN = 126, // where along the picture there is one
  LEAN = Math.hypot(1, STEEP) / STEEP; // units along the slope for one up
let stone = null;
function stoneOf() {
  const W = 2048,
    H = 1536,
    high = FOOT + UP, // (its first 80 the blocks, then the foot; the last 1.6 of the blocks are the coping's)
    k = H / high,
    u = (a, b) => pick(a, b, 940);
  const out = drawn(
    W,
    H,
    high,
    rect => {
      rect(0, 0, LONG, high, 0.2, -0.5);
      for (let j = 0; j < high / 8; j++) {
        const foot = j >= UP / 8;
        for (let i = 0; i < 8; i++) {
          // (blocks of two lengths, each other course moved on)
          const at = i * 20 + (j % 2 ? 7 : 0),
            cut = 8 + 5 * u(i + 9 * j, 1);
          for (const [x, w, q] of [[at, cut, 0], [at + cut, 20 - cut, 1]]) {
            const tone = (0.43 + 0.075 * u(i * 2 + q, j + 20)) * (foot ? 0.94 : 1);
            rect(x + 0.13, j * 8 + 0.13, w - 0.26, 7.74, tone, 0.02 + 0.12 * u(i * 2 + q, j + 50));
            rect(x + 0.13, j * 8 + 0.13, w - 0.26, 0.2, tone * 1.16, 0.1);
            rect(x + 0.13, j * 8 + 7.6, w - 0.26, 0.27, tone * 0.74, 0);
          }
        }
      }
      // (a drain: a dark mouth in a ring)
      for (const [x, y] of [[DRAIN, UP + 9]]) {
        rect(x - 4, y - 4, 8, 7.6, 0.36, 0.45);
        rect(x - 2.9, y - 2.9, 5.8, 5.4, 0.05, -0.7);
        for (let q = 0; q < 4; q++) rect(x - 2.4 + q * 1.45, y - 2.9, 0.4, 5.4, 0.2, -0.1);
      }
    },
    (x, y) => {
      const a = (x * 256) / W,
        b = (y * 256) / (UP * k), // (the blocks go on in themselves, up and along)
        v = y / k - UP, // (units down the foot)
        run = Math.max(0, rough(a * 4, v > 0 ? 200 + v / 9 : Math.abs(b - 128) / 40 + 60));
      let m = 1 + 0.07 * rough(a, b) + 0.05 * rough(a * 4, b * 2) + 0.035 * rough(a * 8, b * 8) - 0.13 * run;
      if (v > 0) {
        // wet, and dark with weed, up to a ragged line
        const wet = Math.max(0, Math.min(1, (v - 13 - 3 * rough(a, 31) - 1.5 * rough(a * 2, 77)) / 9)) ** 1.5;
        m *= 1 - 0.4 * wet - 0.08 * Math.max(0, Math.min(1, v / 20));
        {
          const s = Math.abs((x * LONG) / W - DRAIN) / (1.8 + v * 0.05);
          if (v > 12 && s < 1) m *= 1 - 0.4 * (1 - s * s) * Math.min(1, (v - 12) / 3);
        }
      }
      return m;
    }
  );
  return lit(...out);
}
export function wallQuays(land) {
  const tiles = new Map(),
    basins = land.city.basins || [],
    most = land.halfX + PAST,
    water = land.water,
    level = land.city.up;
  stone ||= stoneOf();
  let tile = null;
  const go = (x, y) => {
    const i = Math.floor(x / TILE),
      j = Math.floor(y / TILE),
      k = i + ',' + j;
    tile = tiles.get(k);
    if (!tile) tiles.set(k, (tile = { x: (i + 0.5) * TILE, y: (j + 0.5) * TILE, wide: TILE, far: FAR, pos: [], nor: [], tan: [], bin: [], uv: [], idx: [] }));
  };
  // Four corners, from the top one on the left as it is seen, round by the foot; `uv` of each in units.
  const quad = (c, uv, turned = 1) => {
    const sub = (a, b) => a.map((v, i) => v - b[i]),
      unit = v => v.map(a => a / (Math.hypot(...v) || 1)),
      x3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
      n = unit(x3(sub(c[2], c[0]), sub(c[3], c[1]))),
      t = unit(sub(c[2], c[1])).map(v => v * turned),
      b = unit(x3(n, t)).map(v => -v * turned),
      at = tile.pos.length / 3;
    c.forEach((p, i) => {
      tile.pos.push(...p);
      tile.nor.push(...n);
      tile.tan.push(...t);
      tile.bin.push(...b);
      tile.uv.push(uv[i][0] / LONG, uv[i][1] / (FOOT + UP));
    });
    tile.idx.push(at, at + 1, at + 2, at, at + 2, at + 3);
  };
  const LIP = FRONT + 2,
    BACK = -14,
    RISE = 1.1, // the coping over the ground
    THICK = 3.6,
    LEDGE = 6, // over the water
    OUT = 2.4,
    DEEP = 14; // the foot under it
  for (const [q, b] of basins.entries())
    b.line.forEach((p, k) => {
      const e = b.line[(k + 1) % b.line.length],
        l = Math.hypot(e[0] - p[0], e[1] - p[1]),
        ways = new Map(),
        // `t` along the side, `d` into the basin
        at = (t, d, z) => {
          if (!ways.has(d)) ways.set(d, [cornerAt(b, k, d), cornerAt(b, (k + 1) % b.line.length, d)]);
          const [v, w] = ways.get(d);
          return [v[0] + (w[0] - v[0]) * t, v[1] + (w[1] - v[1]) * t, z];
        },
        dir = [(e[0] - p[0]) / l, (e[1] - p[1]) / l],
        on = c => (c[0] - p[0]) * dir[0] + (c[1] - p[1]) * dir[1],
        into = [-dir[1], dir[0]],
        n = Math.max(1, Math.round(l / BAY)),
        top = t => level(topAt(b.sides[k], t)) + RISE,
        // (how far out the wall is at height `z`, under a top at `h`)
        out = (h, z) => FRONT + (h - THICK - z) / STEEP;
      for (let i = 0; i < n; i++) {
        const [t0, t1] = [i / n, (i + 1) / n],
          m = at((t0 + t1) / 2, 0, 0);
        if (Math.max(Math.abs(m[0]), Math.abs(m[1])) > most) continue;
        go(m[0], m[1]);
        const [h0, h1] = [top(t0), top(t1)],
          // (seen from the water, with it on the left of the side, the side's end is on the left)
          turned = pick(q * 100 + k, i, 941) < 0.5 ? 1 : -1,
          from = BAY * Math.floor(2 * pick(q * 100 + k, i, 942)),
          u = c => {
            const f = on(c) - t0 * l;
            return from + (turned > 0 ? BAY - f : f);
          },
          ledge = water + LEDGE,
          // a strip of the wall between two heights, `v0` its picture at the lower
          // (no higher than the coping, which may slope)
          strip = (lower, upper, v) => {
            const c4 = [[t1, h1, upper], [t1, h1, lower], [t0, h0, lower], [t0, h0, upper]].map(([t, h, z]) => [t, h, Math.min(z, h - THICK)]).map(([t, h, z]) => at(t, out(h, z), z));
            quad(c4, c4.map(o => [u(o), v - (o[2] - lower) * LEAN]), turned);
          },
          foot = ledge + (FOOT - 20) / LEAN;
        // its foot, then as many heights of the blocks as it takes
        strip(ledge, foot, UP + FOOT - 20);
        for (let z = foot; z < Math.max(h0, h1) - THICK - 0.01; z += UP / LEAN) strip(z, z + UP / LEAN, UP);
        // the ledge at the water
        {
          const [a0, a1] = [out(h0, ledge), out(h1, ledge)],
            c4 = [at(t1, a1 - 1, ledge), at(t1, a1 + OUT, ledge), at(t0, a0 + OUT, ledge), at(t0, a0 - 1, ledge)];
          quad(c4, c4.map((o, j) => [u(o), UP + FOOT - 16 + (j === 1 || j === 2 ? 3.4 : 0)]), turned);
          const c5 = [at(t1, a1 + OUT, ledge), at(t1, a1 + OUT + 2, water - DEEP), at(t0, a0 + OUT + 2, water - DEEP), at(t0, a0 + OUT, ledge)];
          quad(c5, c5.map((o, j) => [u(o), UP + FOOT - (j === 1 || j === 2 ? 0.5 : 16)]), turned);
        }
        // the coping: its top, its front and what is under that; and its back, where no kerb stands on it
        const cap = (c4, v0, v1) => quad(c4, c4.map((o, j) => [u(o), j === 1 || j === 2 ? v1 : v0]), turned);
        cap([at(t1, BACK, h1), at(t1, LIP, h1), at(t0, LIP, h0), at(t0, BACK, h0)], 8.3, 15.7);
        cap([at(t1, LIP, h1), at(t1, LIP, h1 - THICK), at(t0, LIP, h0 - THICK), at(t0, LIP, h0)], 24.2, 27.4);
        cap([at(t1, LIP, h1 - THICK), at(t1, FRONT - 1, h1 - THICK), at(t0, FRONT - 1, h0 - THICK), at(t0, LIP, h0 - THICK)], 30, 31.6);
        cap([at(t0, BACK, h0), at(t0, BACK, h0 - 12), at(t1, BACK, h1 - 12), at(t1, BACK, h1)], 32.3, 39.7);
        // a post where this bay starts, but at a corner, where the walls meet
        if (!i) continue;
        const half = 3.4,
          PROUD = 2,
          s0 = t0 * l;
        const h = h0,
          post = (s, d, z) => [p[0] + dir[0] * (s0 + s) + into[0] * d, p[1] + dir[1] * (s0 + s) + into[1] * d, z];
        for (let z = ledge - 0.5; z < h - THICK - 0.01; ) {
          const z1 = Math.min(h - THICK, z + 40 / LEAN),
            [d0, d1] = [out(h, z), out(h, z1)],
            v = UP - 8,
            uvs = (a, b2) => [[a, v - (z1 - z) * LEAN], [a, v], [b2, v], [b2, v - (z1 - z) * LEAN]];
          quad([post(half, d1 + PROUD, z1), post(half, d0 + PROUD, z), post(-half, d0 + PROUD, z), post(-half, d1 + PROUD, z1)], uvs(1, 1 + 2 * half));
          quad([post(half, d1 - 1, z1), post(half, d0 - 1, z), post(half, d0 + PROUD, z), post(half, d1 + PROUD, z1)], uvs(1, 1 + PROUD + 1));
          quad([post(-half, d1 + PROUD, z1), post(-half, d0 + PROUD, z), post(-half, d0 - 1, z), post(-half, d1 - 1, z1)], uvs(1, 1 + PROUD + 1));
          z = z1;
        }
      }
    });
  return meshesOf(tiles, stone);
}
