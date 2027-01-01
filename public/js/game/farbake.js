// Pictures of whole trees, for the far ones (sffarwoods.js): a tree of some hundred triangles is drawn here once from all
// round and from several heights, and stands far off as one flat picture that always faces the eye. Two pictures are made of
// each: its color, cut out, and which way what is seen there faces with how light it lies in its crown, so that it is lit as
// the whole tree is, at every hour. Only numbers: sflandtexwork.js runs it off the page's own thread.
import { decodeDXT } from '../ddsdecode.js';
import { blocksOf } from './sflandblocks.js';

// How many ways round it is seen from, and from how high (degrees); the dots of one view, and the copies made of it, each half
// as large.
export const VIEWS = { turns: 8, low: 5, step: 23, tilts: 4 };
export const DOTS = { wide: 128, high: 256, copies: 6 };
const FINE = 2; // dots worked out to each side of one that is kept
export const SHEET = { wide: DOTS.wide * VIEWS.turns, high: DOTS.high * VIEWS.tilts };
const CUT = 0.5; // the alpha a picture is cut out at when it is drawn
const NEVER = -1e30;

// Which part of a tree view `tilt` shows, from its foot: how far up its picture begins and ends. `low`, `high`: of the tree,
// `wide`: how far it reaches from its middle.
export function reachOf({ low, high, wide }, tilt) {
  const up = ((VIEWS.low + VIEWS.step * tilt) * Math.PI) / 180;
  return [low * Math.cos(up) - wide * Math.sin(up), high * Math.cos(up) + wide * Math.sin(up)];
}

// `parts`: [{ place, normal, uv (as many corners), shade (how light each lies), index, leaf (is it leaves), cut (the alpha it
// is cut out at, 0 for one that is solid), color (r, g, b its picture is multiplied by), picture: { kind, mips } }].
// { mips: those of its colors and then those of its ways, half as large, all as DXT5 blocks; box: { low, high, wide } }
export function bakeTree({ parts }) {
  const box = { low: Infinity, high: -Infinity, wide: 0 };
  for (const { place, index } of parts)
    for (const i of index) {
      box.low = Math.min(box.low, place[i * 3 + 2]);
      box.high = Math.max(box.high, place[i * 3 + 2]);
      box.wide = Math.max(box.wide, Math.hypot(place[i * 3], place[i * 3 + 1]));
    }
  // (a tree with a foot deep in the ground, for slopes, is let in no more than this)
  box.low = Math.max(box.low, -0.08 * box.high);
  box.wide *= 1.02;
  const colors = new Uint8Array(SHEET.wide * SHEET.high * 4),
    ways = new Uint8Array(SHEET.wide * SHEET.high * 4),
    pictures = new Map(parts.map(({ picture }) => [picture, null]));
  for (const picture of pictures.keys()) pictures.set(picture, pictureOf(picture));
  const seen = parts.map(part => ({ ...part, dots: pictures.get(part.picture) }));
  for (let tilt = 0; tilt < VIEWS.tilts; tilt++)
    for (let turn = 0; turn < VIEWS.turns; turn++) keep(drawn(seen, box, turn, tilt), colors, ways, turn * DOTS.wide, (VIEWS.tilts - 1 - tilt) * DOTS.high);
  bleed(colors, ways);
  return { mips: [...copiesOf(colors, true), ...copiesOf(half(ways, SHEET.wide, SHEET.high), false)], box };
}

function pictureOf(picture) {
  if (!picture?.mips?.length) return null;
  const { width, height, data } = picture.mips.find(m => m.width <= 256) || picture.mips.at(-1);
  return { width, height, data: picture.kind ? decodeDXT(data, width, height, picture.kind) : data };
}

// One view of it, with nothing of the way it is looked at but the turn and the tilt: every dot has the nearest of its triangles.
function drawn(parts, box, turn, tilt) {
  const W = DOTS.wide * FINE,
    H = DOTS.high * FINE,
    out = { rgba: new Float32Array(W * H * 4), way: new Float32Array(W * H * 4) },
    near = new Float32Array(W * H).fill(NEVER),
    round = (turn * 2 * Math.PI) / VIEWS.turns,
    up = ((VIEWS.low + VIEWS.step * tilt) * Math.PI) / 180,
    [cos, sin, level, steep] = [Math.cos(round), Math.sin(round), Math.cos(up), Math.sin(up)],
    [from, to] = reachOf(box, tilt);
  for (const part of parts) {
    const { place, normal, uv, shade, index, leaf, cut, color, dots } = part,
      many = place.length / 3,
      X = new Float32Array(many),
      Y = new Float32Array(many),
      Z = new Float32Array(many);
    for (let i = 0; i < many; i++) {
      const [x, y, z] = [place[i * 3], place[i * 3 + 1], place[i * 3 + 2]],
        ahead = x * cos + y * sin;
      X[i] = ((y * cos - x * sin) / box.wide / 2 + 0.5) * W;
      Y[i] = ((z * level - ahead * steep - from) / (to - from)) * H;
      Z[i] = ahead * level + z * steep;
    }
    for (let k = 0; k + 2 < index.length; k += 3) {
      const [a, b, c] = [index[k], index[k + 1], index[k + 2]],
        area = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]);
      if (Math.abs(area) < 1e-6) continue;
      const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[c]) - 0.5)),
        x1 = Math.min(W - 1, Math.floor(Math.max(X[a], X[b], X[c]) - 0.5)),
        y0 = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[c]) - 0.5)),
        y1 = Math.min(H - 1, Math.floor(Math.max(Y[a], Y[b], Y[c]) - 0.5));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const v = ((x + 0.5 - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (y + 0.5 - Y[a])) / area,
            w = ((X[b] - X[a]) * (y + 0.5 - Y[a]) - (x + 0.5 - X[a]) * (Y[b] - Y[a])) / area,
            u = 1 - v - w;
          if (u < 0 || v < 0 || w < 0) continue;
          const at = y * W + x,
            z = Z[a] * u + Z[b] * v + Z[c] * w;
          if (z <= near[at]) continue;
          let r = 0.5,
            g = 0.5,
            l = 0.5;
          if (dots) {
            const s = uv[a * 2] * u + uv[b * 2] * v + uv[c * 2] * w,
              t = uv[a * 2 + 1] * u + uv[b * 2 + 1] * v + uv[c * 2 + 1] * w,
              q = (Math.min(dots.height - 1, Math.floor((t - Math.floor(t)) * dots.height)) * dots.width + Math.min(dots.width - 1, Math.floor((s - Math.floor(s)) * dots.width))) * 4;
            if (cut && dots.data[q + 3] <= cut * 255) continue;
            r = dots.data[q] / 255;
            g = dots.data[q + 1] / 255;
            l = dots.data[q + 2] / 255;
          }
          near[at] = z;
          let nx = normal[a * 3] * u + normal[b * 3] * v + normal[c * 3] * w,
            ny = normal[a * 3 + 1] * u + normal[b * 3 + 1] * v + normal[c * 3 + 1] * w,
            nz = normal[a * 3 + 2] * u + normal[b * 3 + 2] * v + normal[c * 3 + 2] * w;
          // (wood is seen from outside; a leaf from both sides, lit as its crown is)
          const side = !leaf && (nx * cos + ny * sin) * level + nz * steep < 0 ? -1 : 1,
            long = side / (Math.hypot(nx, ny, nz) || 1);
          // (wood that has its light worked out is as dark in its crown as its model is: PLANT_LIGHT's, about halfway between
          // the sky's share and the sun's. With all of it the trunks of far trees shone out between their boughs)
          const lies = !leaf && part.baked ? Math.min(1, Math.max(0, shade[a] * u + shade[b] * v + shade[c] * w)) : 1,
            lit = lies < 1 ? 0.5 * (lies + Math.min(1, 1.3 * lies) * (0.4 + 0.6 * lies)) : 1;
          out.rgba.set([r * color[0] * lit, g * color[1] * lit, l * color[2] * lit, 1], at * 4);
          // (how light it lies: wood under a half, leaves over it)
          out.way.set([nx * long, ny * long, nz * long, leaf ? 0.6 + 0.4 * Math.min(1, shade[a] * u + shade[b] * v + shade[c] * w) : 0.3], at * 4);
        }
    }
  }
  return out;
}

// Puts a view into the two sheets, each of its dots the mean of the finer ones.
function keep({ rgba, way }, colors, ways, left, top) {
  const W = DOTS.wide * FINE;
  for (let y = 0; y < DOTS.high; y++)
    for (let x = 0; x < DOTS.wide; x++) {
      const sum = [0, 0, 0, 0, 0, 0, 0, 0];
      for (let j = 0; j < FINE; j++)
        for (let i = 0; i < FINE; i++) {
          const from = ((y * FINE + j) * W + x * FINE + i) * 4;
          if (!rgba[from + 3]) continue;
          for (let c = 0; c < 4; c++) {
            sum[c] += rgba[from + c];
            sum[c + 4] += way[from + c];
          }
        }
      // (up in the picture is up in the sheet: its first row is its lowest)
      const at = ((top + DOTS.high - 1 - y) * SHEET.wide + left + x) * 4,
        n = sum[3];
      // (none at the border of a view, or the next one's would show in it)
      if (!n || x < 1 || y < 1 || x > DOTS.wide - 2 || y > DOTS.high - 2) continue;
      for (let c = 0; c < 3; c++) {
        colors[at + c] = Math.min(255, (sum[c] / n) * 255);
        ways[at + c] = (sum[c + 4] / n) * 127.5 + 127.5;
      }
      colors[at + 3] = (n / (FINE * FINE)) * 255;
      ways[at + 3] = (sum[7] / n) * 255;
    }
}

// What is not to be seen gets the color of what is next to it, for the smaller copies: from a copy half as large, and so on.
function bleed(colors, ways) {
  const levels = [];
  let w = SHEET.wide,
    h = SHEET.high,
    now = new Float32Array(w * h * 8);
  for (let i = 0; i < w * h; i++) if (colors[i * 4 + 3]) now.set([colors[i * 4], colors[i * 4 + 1], colors[i * 4 + 2], 1, ways[i * 4], ways[i * 4 + 1], ways[i * 4 + 2], ways[i * 4 + 3]], i * 8);
  for (;;) {
    levels.push({ now, w, h });
    if (w <= DOTS.wide / 8) break;
    const [W, H] = [w >> 1, h >> 1],
      next = new Float32Array(W * H * 8);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const at = (y * W + x) * 8;
        let n = 0;
        for (const from of [(2 * y * w + 2 * x) * 8, (2 * y * w + 2 * x + 1) * 8, ((2 * y + 1) * w + 2 * x) * 8, ((2 * y + 1) * w + 2 * x + 1) * 8])
          if (now[from + 3]) {
            n++;
            for (let c = 0; c < 8; c++) next[at + c] += now[from + c];
          }
        if (n) for (let c = 0; c < 8; c++) next[at + c] /= n;
      }
    [now, w, h] = [next, W, H];
  }
  for (let y = 0; y < SHEET.high; y++)
    for (let x = 0; x < SHEET.wide; x++) {
      const at = (y * SHEET.wide + x) * 4;
      if (colors[at + 3]) continue;
      for (let k = 1; k < levels.length; k++) {
        const { now: from, w: W } = levels[k],
          i = ((y >> k) * W + (x >> k)) * 8;
        if (!from[i + 3]) continue;
        for (let c = 0; c < 3; c++) colors[at + c] = from[i + c];
        for (let c = 0; c < 4; c++) ways[at + c] = from[i + 4 + c];
        break;
      }
    }
}

function half(src, w, h) {
  const [W, H] = [w >> 1, h >> 1],
    out = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      for (let c = 0; c < 4; c++) {
        const i = (2 * y * w + 2 * x) * 4 + c;
        out[(y * W + x) * 4 + c] = (src[i] + src[i + 4] + src[i + w * 4] + src[i + w * 4 + 4] + 2) >> 2;
      }
  return out;
}

// The sheet and its smaller copies as blocks. `isCut`: each copy keeps as much of the tree as the first has, or far trees
// would thin out.
function copiesOf(rgba, isCut) {
  const out = [];
  let w = SHEET.wide / (isCut ? 1 : 2),
    h = SHEET.high / (isCut ? 1 : 2),
    now = rgba;
  const share = (px, k) => {
    let n = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] * k > CUT * 255) n++;
    return n / (px.length / 4);
  };
  let sum = 0;
  if (isCut) for (let i = 3; i < rgba.length; i += 4) sum += rgba[i] / 255;
  const whole = sum / (rgba.length / 4);
  for (let k = 0; k < DOTS.copies - (isCut ? 0 : 1); k++) {
    let level = now;
    if (isCut) {
      let [lo, hi] = [0.5, 6];
      for (let i = 0; i < 9; i++) {
        const mid = (lo + hi) / 2;
        if (share(now, mid) < whole) lo = mid;
        else hi = mid;
      }
      level = now.slice();
      for (let i = 3; i < level.length; i += 4) level[i] = Math.min(255, level[i] * hi);
    }
    out.push({ data: blocksOf(level, w, h), width: w, height: h });
    now = half(now, w, h);
    [w, h] = [w >> 1, h >> 1];
  }
  return out;
}
