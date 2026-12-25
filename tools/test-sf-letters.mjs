// What is written in the cockpits: that each sign is the letter it stands for (sfletters.js), and that every line of
// every cabin can be written, fits its panel and is large enough to read. node tools/test-sf-letters.mjs
//
// starfighter-languages.md shows the signs and says what is written how.
import assert from 'node:assert/strict';
import { wordsOf } from './sf-cabin-words.mjs';
import { CABINS } from '../public/js/game/sfcockpitcabins.js';
import { TOLD, textWide } from '../public/js/game/sfcockpitkit.js';
import { WORDS } from '../public/js/game/sfcabinwords.js';
import { upToDate } from './sf-languages.mjs';
import { SCRIPTS, drawLetters, lettersWide, strokesOf } from '../public/js/game/sfletters.js';

// ---- the signs

// A sign as a grid of 9 by 9 dots, row by row from the top: whether each is under ink.
const N = 9;
const within = ([x, y], l) => {
  let odd = false;
  for (let i = 0, j = l.length - 1; i < l.length; j = i++) if (l[i][1] > y !== l[j][1] > y && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) odd = !odd;
  return odd;
};
const toLine = ([x, y], l) => {
  let d = Infinity;
  for (let i = 1; i < l.length; i++) {
    const [a, b] = [l[i - 1], l[i]],
      n = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1,
      t = Math.max(0, Math.min(1, ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / n));
    d = Math.min(d, Math.hypot(x - a[0] - t * (b[0] - a[0]), y - a[1] - t * (b[1] - a[1])));
  }
  return d;
};
function grid({ lines, shapes }, weight, x0, wide) {
  let out = '';
  for (let r = 0; r < N; r++)
    for (let c = 0; c < N; c++) {
      const p = [x0 + ((c + 0.5) / N) * wide, 1 - (r + 0.5) / N];
      out += lines.some(l => toLine(p, l) <= weight / 2 + 0.02) || shapes.some(l => within(p, l) || toLine(p, [...l, l[0]]) < 0.03) ? 1 : 0;
    }
  return out;
}
const signWide = (S, c) => S.signs[c][0] * S.wide;
const pictureOf = (s, c) => grid(strokesOf(c, s), SCRIPTS[s].weight, 0, signWide(SCRIPTS[s], c));
const short = bits => bits.match(/.{1,4}/g).map(b => parseInt(b.padEnd(4, 0), 2).toString(16)).join('');

// Each sign as it was when it was held against two charts of its script and found to be that letter (one chart for Mandalorian). If you redraw one,
// compare it with the charts again (starfighter-languages.md has the links), then put its new picture here: PRINT=1 lists them.
const CHECKED = {
  aurebesh: {
    "0": 'ffffffe00000000000000', "1": 'f7fbfde00000000000000', "2": 'f7fbfde0f0783c0000000', "3": 'f7fbfde0f0783c1e0f078',
    "4": 'f7fbfdfe0f07800000000', "5": 'f7fbfdfeff7fbc0000000', "6": 'f7fbfdfeff7fbc1e0f078', "7": 'f7fbfdfe0f0783c1e0f00',
    "8": 'f7fbfdfeff7fbfc1e0f00', "9": 'f7fbfdfeff7fbfdfeff78', "A": 'c1e3ff9f0007c3f98fc18', "B": '7f3fb07837f60f06fe7f0',
    "C": 'c060377bbddeef7603018', "D": 'ffbfc0c0efe7e07070300', "E": 'c7e7f36db79bcde663318', "F": '0d87ffdf8cc66331ffff8',
    "G": 'fffffcfe6c363319fcfc0', "H": 'ffffc00007f00001ffff8', "I": '079ffffff0f87c3e1f0f8', "J": '0181c3ffef303819fcfc0',
    "K": 'ffffc06030180c07ffff8', "L": '0180c0783e1bcc761f038', "M": '0f8fc66733038181ffff8', "N": '6c66379bcdb79bcee3618',
    "O": '7f3f98dc7c1e0f07ffff8', "P": '7dbeff7bbc1e0f86ff7f8', "Q": 'fffff0783c06030dfcfc0', "R": 'ffffc0c0e0e0607070300',
    "S": '61b8ce6339df7fde7f038', "T": '1c0e07038ddffdfc7c3e0', "U": 'cfeff67e3c1e0f07ffff8', "V": 'c1f1ddc7c1c0e070381c0',
    "W": 'fffff0783c1e0f07ffff8', "X": '1c1f0d8c66360f07ffff8', "Y": 'f1fcfecf67e1f0f038180', "Z": '0180c7effe1e0f07ffff8',
    "CH": 'fe7f80c060300c07ffff8', "AE": 'fffff07831fe0f07ffff8', "EO": '3e1f1dcc6e3e0c01ffff8', "KH": '0180c06031f9fdc6c3c18',
    "NG": 'ffffce66331b0d87c3c18', "OO": 'fffbf0783c1e0f07efff8', "SH": 'fffffc6060311bd9fcfe0', "TH": 'fffff0783fde0f07ffff8',
    ".": '000000000e3fbfdfeff78', ",": '0000000007f7ffffffff8', "?": 'fe7fb9fc7e783c1e1e1e0', "!": '0387cfdf8f78fdf9f0e00',
    ":": '0000001c0fc1f83fffff8', ";": 'ffffffffffffffffffff8', "-": 'ffffc0000000000000000', "'": 'ffffcfe7f1f8000000000',
    "/": '0783c1e1f7f7c3c1e0f00', "(": '0f87c3e1fff87c3e1f0f8', ")": 'f87c3e1f0fffc3e1f0f80'
  },
  mandalorian: {
    "0": 'ffe0f0783c1e0f0783ff8', "1": 'ffffffffffffffffffff8', "2": 'fff1f8fc7e3f1f8fc7e38', "3": 'f79b0d86c361b0d86c360',
    "4": 'ffe0f0783c1e0f0783c18', "5": 'f79b0d86c361b0d86cf78', "6": 'fffc3e1f0f87c3e1f0ff8', "7": '361b0d86c361b0d86cf78',
    "8": 'f87c3e1f0f87c3e1f0ff8', "9": 'c7e33198cc6633198cfe0', "A": '2e371bcfeff7fbfe1f0f8', "B": 'ff0e0703f1c7e1f0f83c0',
    "C": '0f8603e181c38381c0ff0', "D": 'fff73b9dcee773b9dcff8', "E": 'ff1e0f1fe7e1f0f030180', "F": 'ff9fcf6fc7e1e0f030180',
    "G": '0c06030180605967f30f8', "H": '927fc07ff61b0d86c3618', "I": '0e070381c0e0703effee0', "J": 'ff9f0f87c3e1f0781c060',
    "K": '3fe73f87cff7fff9fc0e0', "L": '3bffbe070f81c3e1f0380', "M": '0f870383c7e7f0781c0f8', "N": '0f870383c7e7f0781c0e0',
    "O": 'cfe73399cce7f3399c0f8', "P": '0e171b8dcee773b8dc0f8', "Q": '3fe73f83c0e07c3e1e0e0', "R": 'fe381c0fe707fff8ff700',
    "S": '3bffbe070381c0e070380', "T": '070381c0e1e1c3c1c0ff8', "U": 'f0381c0e07fb81c4e77f8', "V": '0c07c3e1f0f8603effcc0',
    "W": '6030180e0380f01c06ff0', "X": '7f0e070381c0e371b8ff8', "Y": 'fe381c0ff7fb81c0e0700', "Z": '7f0e070381c6efffffdd8',
    ".": '0000000000000001ffff8', "-": '000000000ff8000000000', ":": '00003ffff007fffe00000'
  },
  huttese: {
    "0": '000000000ff8000000000', "1": 'ff83c1e1e1f0f87838180', "2": '1e3bf8ee773399dccc260', "3": 'ffeef7db6db6f178b85c0',
    "4": '180e07fbfdfecf67ff000', "5": '01bb370f0260786660400', "6": '06079efeffe3c0f03c060', "7": '080706ef3e3f18cc0c040',
    "8": '030787c061b1f8cec0800', "9": '02050383c1e8fbfc7e070', "A": '1219ad7ebfdfffcf261e0', "B": '140a0516cfe7f4fe7e3e0',
    "C": '0007ee7c3738dc1c1c180', "D": 'fc3cc9e47e3e9b7998000', "E": '04030f9cd67390c0300c0', "F": '06361b0d0723d83cffe00',
    "G": 'c0301e07c1e0781fff0f0', "H": '0c021d8769f7fffbbee10', "I": '07ff3e184c371f84fa3f0', "J": '0b0d8ceeff7ffdfc7c3c0',
    "K": '0986c763f1f8ec77fb018', "L": '0187ffe0767338d80c060', "M": '605f2e383432b8f8f0700', "N": '703f387c0e03c0f03c070',
    "O": '07338ce670703b3cfc3c0', "P": '07be381bef67b3f018080', "Q": '0c0300ec7e77b0f01c030', "R": '060f9df8f0381c0e07030',
    "S": '0406060729faecf230100', "T": '7ffffbf1f0e070380c040', "U": 'fff0fc6e370381c0c0600', "V": 'ffffd7eff0f87c2603008',
    "W": '48340f27bdbeda1c7c000', "X": '0f0ece0e0e2719cc770b8', "Y": '201807e330180c07ff000', "Z": '201fcf6fbf51b8d068100',
    ".": '0000000000000001ffff8', "-": '000000000ff8000000000'
  }
};
if (process.env.PRINT) {
  for (const s of Object.keys(SCRIPTS)) console.log(`  ${s}: {\n    ${Object.keys(SCRIPTS[s].signs).map(c => `${JSON.stringify(c)}: '${short(pictureOf(s, c))}'`).join(',\n    ')}\n  },`);
  process.exit();
}
for (const [s, S] of Object.entries(SCRIPTS)) {
  for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789') assert(S.signs[c], `${S.name} has no sign for ${c}`);
  for (const c of Object.keys(S.signs)) assert.equal(short(pictureOf(s, c)), CHECKED[s][c], `${S.name}: the sign for ${c} is not the one that was checked against the charts`);
  const all = Object.keys(S.signs),
    seen = new Map();
  for (const c of all) {
    // (a mark such as a comma may be a part of another; no two letters are alike)
    const p = pictureOf(s, c) + (signWide(S, c) < 0.5 ? 'narrow' : '');
    assert(!seen.has(p) || !/\w/.test(c), `${S.name}: ${c} and ${seen.get(p)} look the same`);
    seen.set(p, c);
  }
}

// A line as it is drawn, read back: a pen that notes the strokes, and each place compared with every sign.
function readBack(text, s) {
  const S = SCRIPTS[s],
    drawn = { lines: [], shapes: [] };
  let paths = [];
  const g = {
    beginPath: () => (paths = []),
    moveTo: (x, y) => paths.push([[x, y]]),
    lineTo: (x, y) => paths[paths.length - 1].push([x, y]),
    closePath: () => paths[paths.length - 1].push(paths[paths.length - 1][0]),
    stroke: () => drawn.lines.push(...paths),
    fill: () => drawn.shapes.push(...paths)
  };
  drawLetters(g, text, s, '#fff');
  let x = 0,
    said = '';
  const end = lettersWide(text, s),
    near = p => [...drawn.lines, ...drawn.shapes].some(l => l.some(([u]) => u > p - 0.1 && u < p + 0.35));
  while (x < end - 0.01) {
    let best = null;
    for (const c of Object.keys(S.signs)) {
      if (c.length > 1) continue;
      const w = signWide(S, c),
        is = grid(drawn, S.weight, x, w),
        to = pictureOf(s, c);
      let off = 0;
      for (let i = 0; i < is.length; i++) off += is[i] !== to[i];
      // (nothing of the next sign may stand where this one's gap is, or it is only the first part of a wider one)
      off += 9 * [...drawn.lines, ...drawn.shapes].filter(l => Math.min(...l.map(q => q[0])) > x + w + 0.02 && Math.min(...l.map(q => q[0])) < x + w + S.gap - 0.12).length;
      if (!best || off < best.off || (off === best.off && w > best.w)) best = { c, off, w };
    }
    if (best.off > 2 && !near(x)) (said += ' '), (x += S.space);
    else (said += best.c), (x += best.w + S.gap);
  }
  return said;
}
for (const s of Object.keys(SCRIPTS)) for (const t of ['THE QUICK BROWN FOX JUMPS OVER THE LAZY DOG', '0123456789', 'KEEP HANDS CLEAR']) assert.equal(readBack(t, s), t, `${SCRIPTS[s].name}, read back letter by letter`);

// ---- the cabins

const F = 720 / Math.tan((24.5 * Math.PI) / 180), // (pixels to one metre a metre away, on a screen 1440 high: PIT_FOV)
  LEAST = 8, // pixels of height there: under this nobody reads it, even leaning in
  bad = [];
let lines = 0;
const scripts = new Set(),
  // (nothing of our own world: its makes, its agencies, its towns)
  OURS = /\b(NASA|USAF|RAF|BOEING|LOCKHEED|EARTH|GPS|FAA|MPH|LBS|EXIT|PSI|USB)\b/;
for (const id of Object.keys(CABINS)) {
  const all = wordsOf(id),
    has = new Set(all.map(w => w.text));
  for (const w of all) {
    lines++;
    scripts.add(w.script);
    const no = m => bad.push(`${id}, ${w.at}, ${w.kind} '${w.text}': ${m}`);
    if (!(w.size > 0)) no('it has no size');
    if (w.lamp && TOLD.has(w.lamp) && w.script) no('a lamp he needs in the fight is not in our letters');
    if (OURS.test(w.text) && !id.startsWith('halo_')) no('a word of our own world');
    if (!w.script) continue;
    for (const c of w.text) if (c !== ' ' && !SCRIPTS[w.script].signs[c]) no(`${SCRIPTS[w.script].name} has no sign for ${c}`);
    const wide = textWide(w.text, w.script) * w.size * w.wide,
      left = w.align === 'left' ? w.x : w.align === 'right' ? w.x - wide : w.x - wide / 2;
    if (left < -0.02 || left + wide > w.w + 0.02) no(`${wide.toFixed(1)} cm wide on a panel of ${w.w.toFixed(1)}`);
    // (two words of one panel must not run into each other)
    const box = (w.box = [left, left + wide, w.y - w.size / 2, w.y + w.size / 2]);
    for (const o of all) {
      if (o === w) break;
      if (o.panel !== w.panel || !o.box) continue;
      const over = Math.min(box[1], o.box[1]) - Math.max(box[0], o.box[0]),
        up = Math.min(box[3], o.box[3]) - Math.max(box[2], o.box[2]);
      if (over > 0.03 && up > 0.03) no(`it runs ${over.toFixed(2)} cm into '${o.text}'`);
    }
    if (((w.size / 100 / w.far) * F).toFixed(1) < LEAST) no(`only ${((w.size / 100 / w.far) * F).toFixed(1)} pixels high at 3440x1440`);
  }
  // (what a readout was given to say is all said: tell() leaves out what does not fit)
  for (const [label, said] of Object.entries(WORDS[id]?.lines || {})) {
    const together = all.map(w => w.text).join(' ');
    for (const l of said) if (!together.includes(l)) bad.push(`${id}, readout ${label}: no room for '${l}'`);
  }
  for (const [from, to] of Object.entries(WORDS[id]?.words || {})) if (!has.has(to)) bad.push(`${id}: nothing here says '${to}' for '${from}'`);
}
assert.deepEqual(bad, [], `${bad.length} lines to put right:\n${bad.join('\n')}`);
for (const s of ['', ...Object.keys(SCRIPTS)]) assert(scripts.has(s), `no cabin is written in ${s || 'our own letters'}`);

assert(upToDate(), 'starfighter-languages.md is behind the cabins: node tools/sf-languages.mjs');

console.log(`ok: ${Object.keys(SCRIPTS).length} scripts, ${lines} lines in ${Object.keys(CABINS).length} cabins`);
