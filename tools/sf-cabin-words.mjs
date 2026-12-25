// Every word in a cockpit: node tools/sf-cabin-words.mjs [cabin ...] lists them by the place they are written, and
// tools/test-sf-cabin-words.mjs checks them. (tools/sf-cabin-faults.mjs gives the canvas that takes every call.)
import './sf-cabin-faults.mjs';
import { Kit } from '../public/js/game/sfcockpitkit.js';
import { CABINS } from '../public/js/game/sfcockpitcabins.js';

// Where a panel is, as its pilot would say it (metres from the eye, -z ahead).
const placeOf = ([x, y, z]) => {
  const side = x < -0.2 ? 'left' : x > 0.2 ? 'right' : 'middle';
  if (z > 0.25) return `behind, ${side}`;
  if (y > 0.2) return `overhead, ${side}`;
  if (z < -0.42) return `ahead, ${side}`;
  return side === 'middle' ? 'middle, low' : `${side} side${y < -0.22 ? ' console' : ''}`;
};
// Which part of the panel it belongs to: the function that wrote it (dials, breakers, plate ...).
const byWhom = () => {
  const names = (new Error().stack.match(/at (?:Object\.|Pen\.|Watching\.|k\.)?(\w+) /g) || []).map(s => s.replace(/^at (?:\w+\.)?|\s/g, ''));
  return names.find(n => !/^(byWhom|text|write|say|draw|region|panel|sign|at|both|build|one|note|Kit|new|Array|forEach|eval|map)$/.test(n)) || '';
};

// [{ panel (its number), text, script, at, kind, size, lamp }], in the order they are drawn. `script`: the letters it is written in ('' ours).
const known = new Map();
export function wordsOf(id) {
  if (!known.has(id)) known.set(id, listed(id));
  return known.get(id);
}
function listed(id) {
  const out = [],
    k = new Kit(CABINS[id].seed, CABINS[id].print),
    region = k.sheet.region.bind(k.sheet),
    sign = k.sign.bind(k);
  let lamp = '',
    panel = 0;
  k.sign = (text, w, h, hex, name, o) => ((lamp = name), sign(text, w, h, hex, name, o), (lamp = ''));
  k.sheet.region = (w, h, draw, dots) => {
    panel++;
    const e = k.m.elements,
      at = placeOf([e[12], e[13], e[14]]);
    return region(w, h, p => {
      const text = p.text.bind(p);
      p.text = (t, x, y, size, color, o = {}) => {
        const script = o.script ?? p.s.script,
          said = String(p.s.words[t] ?? t);
        if (said.trim()) out.push({ panel, text: said, script, at, kind: lamp ? 'lamp' : byWhom(), size, lamp, x, y, w, h, wide: o.wide || 1, align: o.align || 'center', far: Math.hypot(e[12], e[13], e[14]) });
        return text(t, x, y, size, color, o);
      };
      draw(p);
    }, dots);
  };
  CABINS[id].build(k);
  return out;
}

if (process.argv[1]?.endsWith('sf-cabin-words.mjs')) {
  const ids = process.argv.slice(2).filter(a => CABINS[a]);
  for (const id of ids.length ? ids : Object.keys(CABINS)) {
    console.log(`\n${id}`);
    for (const w of wordsOf(id)) console.log(`  ${w.at} | ${w.kind}${w.lamp ? ` ${w.lamp}` : ''} | ${w.script || 'English'} | ${w.size.toFixed(2)} | ${w.text}`);
  }
}
