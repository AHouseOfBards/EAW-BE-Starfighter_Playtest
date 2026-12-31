// The small map of a land map of our own (sfremake.js, sflandmade.js): its picture is drawn as the battle loads, from the
// land itself and what stands on it, so it is always the map as it is now. Light is high (roofs, ridges), dark is low
// (streets, hollows); water is blue; the ways to fly are lines, and a few places have their names. Where a map has levels one
// above another, those of the level the pilot is on are bright, and a ladder at the side says which it is.
// radar.js draws the marks over it. The map keeps its own shape: past its edge the picture is dark.
import { MADE } from './sflandmade.js';

// `places`: what a pilot flies by: [mark, name, x, y], and with `far` the way there, as it lies past the edge.
// `levels`: from the top, [name, the lowest height of it]; a way is on the level its middle is in.
export const SMALL_MAPS = {
  ENDOR: {
    low: [24, 38, 33],
    high: [112, 142, 104],
    places: [
      ['dish', 'SHIELD', 4150, 900],
      ['home', 'VILLAGE', -2600, 1650],
      ['pad', '', 1330, 330],
      ['', 'LAKE', -4150, -2150]
    ]
  },
  CORUSCANT: {
    low: [10, 15, 25],
    // (its roofs are all but level: they are one middling tone, and what is light is a tower)
    roof: [62, 74, 94],
    high: [196, 206, 218],
    places: [
      ['pad', 'SPACEPORT', 4300, 2450],
      ['', 'OPERA', 2330, -4150],
      ['far', 'TEMPLE', -3900, 7300],
      ['far', 'SENATE', -950, -7500]
    ],
    levels: [
      ['ROOFTOPS', 0],
      ['STREETS', -440],
      ['UNDERCITY', -790],
      ['DEEP LEVEL', -1e9]
    ]
  }
};
const WATER = [47, 112, 158],
  OPEN = [128, 126, 88], // a clearing in a wood
  WAY = '236, 214, 150',
  UNDER = '104, 196, 232';
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k),
  clamp = v => Math.max(0, Math.min(1, v));

const rowOf = land => (/_MP_LAND_ENDOR/i.test(land.map) && land.made ? SMALL_MAPS.ENDOR : Object.hasOwn(MADE, String(land.map).toUpperCase()) ? SMALL_MAPS.CORUSCANT : null);

// Which of `levels` a craft at (x, y), `z` high, is on. The streets are not all as deep: under the deck of one (`decks`,
// sflandmade.js) it is on the level below them, whatever its height.
export function levelOf(levels, z, x, y, decks = []) {
  if (!levels) return 0;
  const n = Math.max(0, levels.findIndex(([, from]) => z >= from));
  if (n !== 1) return n;
  for (const d of decks)
    for (let i = 1; i < d.p.length; i++) {
      const [a, b] = [d.p[i - 1], d.p[i]],
        [u, v] = [b[0] - a[0], b[1] - a[1]],
        t = clamp(((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1));
      if (Math.hypot(a[0] + u * t - x, a[1] + v * t - y) < d.w / 2 && z < a[2] + (b[2] - a[2]) * t - 6) return 2;
    }
  return n;
}

// How the land lies, from above, as W by H dots: { rgb } each 0 to 255.
export function reliefOf(land, row, W, H) {
  const top = new Float32Array(W * H),
    open = new Float32Array(W * H),
    wet = new Uint8Array(W * H),
    at = (i, j) => [((i + 0.5) / W - 0.5) * 2 * land.outX, (0.5 - (j + 0.5) / H) * 2 * land.outY],
    wood = !!land.made?.wood;
  for (let j = 0, o = 0; j < H; j++)
    for (let i = 0; i < W; i++, o++) {
      const [x, y] = at(i, j),
        h = land.heightAt(x, y);
      wet[o] = land.water !== null && h < land.water ? 1 : 0;
      top[o] = wood ? h : land.surfaceAt(x, y);
      if (wood || !land.things) continue;
      // (a city's roofs)
      const from = 760,
        t = land.things.hit(x, y, from, x + 0.1, y, top[o] + 1);
      if (t > 0) top[o] = from - (from - top[o] - 1) * t;
    }
  // (a wood's roof: how much of each dot its crowns leave open)
  if (wood && land.things)
    for (const o of land.things.list) {
      if (!(o.tall > 120) || !/tree/i.test(o.type.name)) continue;
      const r = 62,
        a = ((o.x + r) / land.outX / 2 + 0.5) * W,
        b = ((o.x - r) / land.outX / 2 + 0.5) * W,
        c = (0.5 - (o.y + r) / land.outY / 2) * H,
        d = (0.5 - (o.y - r) / land.outY / 2) * H;
      for (let j = Math.max(0, Math.round(c)); j < Math.min(H, Math.round(d)); j++) for (let i = Math.max(0, Math.round(b)); i < Math.min(W, Math.round(a)); i++) open[j * W + i]++;
    }
  const sorted = Float32Array.from(top).sort(),
    lo = sorted[(sorted.length * 0.02) | 0],
    hi = sorted[(sorted.length * 0.985) | 0],
    rgb = new Uint8ClampedArray(W * H * 4);
  for (let j = 0, o = 0; j < H; j++)
    for (let i = 0; i < W; i++, o++) {
      // (lit from the upper left, as maps are)
      const e = top[j * W + Math.min(W - 1, i + 1)] - top[j * W + Math.max(0, i - 1)],
        s = top[Math.min(H - 1, j + 1) * W + i] - top[Math.max(0, j - 1) * W + i],
        lit = 1 - (row.roof ? 0.2 : 0.42) * Math.max(-1, Math.min(1, (e + s) / ((4.5 * (hi - lo)) / 10))),
        up = clamp((top[o] - lo) / (hi - lo || 1));
      let c = !row.roof ? mix(row.low, row.high, up) : top[o] < -30 ? mix(row.low, row.roof, 0.45 * clamp(1 + top[o] / 480)) : mix(row.roof, row.high, clamp((top[o] - 40) / 560) ** 0.8);
      if (wood) c = mix(c, OPEN, 0.75 * clamp(1 - open[o] / 1.5));
      c = wet[o] ? WATER : c.map(v => v * lit);
      rgb.set([c[0], c[1], c[2], 255], o * 4);
    }
  return rgb;
}

// The small map of `land`, or null where it is no map of ours: draw(g, W, H, dpr, pilot) lays it out in a box W by H and
// gives back { X, Y }, where a place of the battle is in that box.
export function smallMapOf(land) {
  const row = rowOf(land);
  if (!row) return null;
  // (a city's roofs are felt for one by one, which takes a while: fewer dots)
  const w = row.roof ? 220 : 360,
    h = Math.round((w * land.outY) / land.outX),
    relief = document.createElement('canvas');
  relief.width = w;
  relief.height = h;
  const g0 = relief.getContext('2d'),
    img = g0.createImageData(w, h);
  img.data.set(reliefOf(land, row, w, h));
  g0.putImageData(img, 0, 0);
  // (a raid whose attackers come from the right has its whole map turned round)
  const back = land.made?.turned ? -1 : 1,
    ways = [];
  if (land.made?.ways) for (const v of land.made.ways) if (v.shade) ways.push({ p: v.line, w: v.w, level: 0 });
  for (const v of land.opts.ways || []) ways.push({ p: v.p, w: v.w, level: levelOf(row.levels, (v.z[0] + v.z[1] + v.h) / 2), under: !v.wide, wide: v.wide });
  const kept = new Map();
  const whole = (W, H, dpr, level) => {
    const key = W + 'x' + H + ':' + level;
    if (kept.has(key)) return kept.get(key);
    if (kept.size > 8) kept.clear();
    const cv = document.createElement('canvas');
    cv.width = W;
    cv.height = H;
    const g = cv.getContext('2d'),
      k = W / (2 * land.outX),
      y0 = (H - 2 * land.outY * k) / 2,
      X = x => (x + land.outX) * k,
      Y = y => y0 + (land.outY - y) * k,
      px = Math.max(1, W / 222);
    g.fillStyle = '#05080d';
    g.fillRect(0, 0, W, H);
    g.imageSmoothingQuality = 'high';
    g.drawImage(relief, 0, y0, W, 2 * land.outY * k);
    // (down in the levels the roofs over the pilot matter less)
    if (level > 1) {
      g.fillStyle = 'rgba(4, 8, 16, 0.62)';
      g.fillRect(0, y0, W, 2 * land.outY * k);
    }
    g.lineJoin = g.lineCap = 'round';
    const line = (p, width, style, dash = []) => {
      g.beginPath();
      p.forEach((q, i) => (i ? g.lineTo(X(q[0]), Y(q[1])) : g.moveTo(X(q[0]), Y(q[1]))));
      g.lineWidth = width;
      g.strokeStyle = style;
      g.setLineDash(dash);
      g.stroke();
      g.setLineDash([]);
    };
    for (const v of ways) {
      const here = !row.levels || v.level === level || (v.under && level === 1);
      if (v.wide && !here) continue; // (a level under the streets shows only from it)
      if (v.wide) line(v.p, Math.max(2 * px, v.w * k), `rgba(${UNDER}, 0.5)`);
      else if (v.under) line(v.p, 1.5 * px, `rgba(${UNDER}, ${here ? 0.95 : 0.5})`, [3 * px, 2.6 * px]);
      else {
        line(v.p, 3 * px, 'rgba(8, 14, 12, 0.5)');
        line(v.p, 1.4 * px, `rgba(${WAY}, 0.85)`);
      }
    }
    // (a tunnel's two mouths, where no other goes on from there)
    const ends = ways.filter(v => v.under).flatMap(v => [v.p[0], v.p.at(-1)]);
    for (const q of ends) {
      if (ends.filter(e => Math.hypot(e[0] - q[0], e[1] - q[1]) < 60).length > 1) continue;
      g.beginPath();
      g.arc(X(q[0]), Y(q[1]), 2.2 * px, 0, 7);
      g.fillStyle = `rgb(${UNDER})`;
      g.fill();
    }
    for (const s of land.opts.shafts || []) {
      g.beginPath();
      g.arc(X(s.x), Y(s.y), Math.max(3 * px, s.r * k), 0, 7);
      g.strokeStyle = `rgb(${UNDER})`;
      g.lineWidth = 1.6 * px;
      g.stroke();
    }
    // the edge: out past it a craft has left the battle
    g.strokeStyle = 'rgba(255, 214, 120, 0.7)';
    g.lineWidth = px;
    g.strokeRect(px / 2, y0 + px / 2, W - px, 2 * land.outY * k - px);
    const size = Math.max(9 * dpr, Math.round(8.6 * px));
    g.font = `600 ${size}px 'Eurostile', 'Bank Gothic', 'Segoe UI', Arial, sans-serif`;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    const say = (text, x, y, style = '#ffe7ad') => {
      const half = g.measureText(text).width / 2 + 3 * px;
      x = Math.max(half, Math.min(W - half, x));
      g.strokeStyle = 'rgba(0, 0, 0, 0.85)';
      g.lineWidth = 2.6 * px;
      g.strokeText(text, x, y);
      g.fillStyle = style;
      g.fillText(text, x, y);
    };
    for (const [mark, name, bx, by] of row.places) {
      const x = X(bx * back),
        y = Y(by * back);
      if (mark === 'far') {
        // (past the edge: an arrow at it, and the name out there)
        const up = by * back > 0,
          ax = Math.max(8 * px, Math.min(W - 8 * px, x)),
          t = (up ? -1 : 1) * 5 * px,
          ay = up ? Math.max(9 * px, y0 - 1.5 * px) : Math.min(H - 9 * px, H - y0 + 1.5 * px);
        g.beginPath();
        g.moveTo(ax - 4 * px, ay);
        g.lineTo(ax + 4 * px, ay);
        g.lineTo(ax, ay + t);
        g.fillStyle = '#ffe7ad';
        g.fill();
        say(name, ax + (ax < W / 2 ? 1 : -1) * (g.measureText(name).width / 2 + 8 * px), ay + t * 0.4);
        continue;
      }
      g.lineWidth = 1.5 * px;
      g.strokeStyle = g.fillStyle = '#ffe7ad';
      g.beginPath();
      if (mark === 'dish') g.arc(x, y, 3.6 * px, 0, 7), g.moveTo(x + 1, y), g.arc(x, y, px, 0, 7), g.stroke();
      if (mark === 'home') g.moveTo(x - 4 * px, y + 3 * px), g.lineTo(x, y - 4 * px), g.lineTo(x + 4 * px, y + 3 * px), g.fill();
      if (mark === 'pad') g.strokeRect(x - 3 * px, y - 3 * px, 6 * px, 6 * px);
      if (name) say(name, x, mark ? y + size * 0.6 + 6 * px : y, mark ? undefined : '#bfe4fa');
    }
    if (row.levels) {
      // (the ladder: one step for each level, the pilot's own full, and its name)
      const n = row.levels.length,
        step = 5 * px,
        x = W - 17 * px,
        y = 5 * px,
        text = row.levels[level][0],
        style = level > 1 ? `rgb(${UNDER})` : '#ffe7ad',
        long = g.measureText(text).width;
      g.fillStyle = 'rgba(5, 8, 13, 0.82)';
      g.fillRect(x - long - 9 * px, px, W - x + long + 8 * px, n * step + 6 * px);
      row.levels.forEach((_, i) => {
        g.fillStyle = i === level ? style : 'rgba(150, 170, 190, 0.38)';
        g.fillRect(x, y + i * step, 12 * px, step - 1.5 * px);
      });
      g.textAlign = 'right';
      g.fillStyle = style;
      g.fillText(text, x - 4 * px, y + (n * step) / 2);
    }
    const made = { cv, X, Y };
    kept.set(key, made);
    return made;
  };
  return {
    // where a place is: the same whatever the level
    draw(g, W, H, dpr, pilot) {
      const m = whole(W, H, dpr, levelOf(row.levels, pilot?.z ?? 1e6, pilot?.x, pilot?.y, land.opts.decks));
      g.drawImage(m.cv, 0, 0);
      return m;
    }
  };
}

// The pilot: an arrow the way they face, over everything else.
export function drawPilot(g, x, y, heading, W, H) {
  const s = Math.max(1, W / 222) * 7;
  x = Math.max(s, Math.min(W - s, x));
  y = Math.max(s, Math.min(H - s, y));
  g.save();
  g.translate(x, y);
  g.rotate(-heading);
  g.beginPath();
  g.moveTo(s, 0);
  g.lineTo(-s * 0.75, s * 0.68);
  g.lineTo(-s * 0.35, 0);
  g.lineTo(-s * 0.75, -s * 0.68);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = s * 0.42;
  g.strokeStyle = 'rgba(0, 0, 0, 0.9)';
  g.stroke();
  g.fillStyle = '#ffffff';
  g.fill();
  g.restore();
}
