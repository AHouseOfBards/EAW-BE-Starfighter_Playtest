// The chart: the whole battle on one still map, north always up, with the pilot on it and a wedge for what they see ahead.
// The round radar beside the craft's card goes on showing what is near (sfhud.js).
import { INK, MapLand, buildingMark, craftMark, eachMark, exitMark, goalMark, heightScale, word } from './sfmapland.js';

const SEEN = 0.5, // half the wedge (radians)
  FAR = 0.17; // how far it reaches, of the map's width

export function drawChart(g, W, H, world, me, target) {
  const land = world.sfLand,
    map = (land.mapLand ||= new MapLand(land)),
    side = Math.round(W * 0.075),
    px = W / 238,
    fine = Math.max(1, Math.round(px)),
    m = Math.round(4 * px),
    w = W - side - 2 * m,
    h = H - 2 * m,
    k = Math.min(w / (2 * land.outX), h / (2 * land.outY)),
    cx = m + w / 2,
    cy = m + h / 2,
    X = x => cx + x * k,
    Y = y => cy - y * k,
    c = 7 * px;
  g.clearRect(0, 0, W, H);
  // the frame of the craft's card
  const frame = (o, cut) => {
    g.beginPath();
    g.moveTo(o + cut, o);
    g.lineTo(W - o, o);
    g.lineTo(W - o, H - o - cut);
    g.lineTo(W - o - cut, H - o);
    g.lineTo(o, H - o);
    g.lineTo(o, o + cut);
    g.closePath();
  };
  frame(px, c);
  g.fillStyle = INK.dish;
  g.fill();
  g.save();
  frame(m, c - m / 2);
  g.clip();
  g.setTransform(k, 0, 0, -k, cx, cy);
  map.draw(g, me.x, me.y, me.z, k, fine, true);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.restore();
  // (one mark for those side by side)
  const shown = [];
  for (const [o, up] of map.exits(me.z)) {
    if (shown.some(q => q.up === up && Math.hypot(q.x - o.x, q.y - o.y) < 700)) continue;
    shown.push({ x: o.x, y: o.y, up });
    exitMark(g, X(o.x), Y(o.y), 3.2 * px, 0.8 * px, up);
  }
  // what the pilot sees ahead
  const x = X(me.x),
    y = Y(me.y),
    a = -(me.heading || 0);
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, W * FAR, a - SEEN, a + SEEN);
  g.closePath();
  g.fillStyle = 'rgba(255, 255, 255, 0.13)';
  g.fill();
  g.beginPath();
  g.moveTo(x + Math.cos(a - SEEN) * W * FAR, y + Math.sin(a - SEEN) * W * FAR);
  g.lineTo(x, y);
  g.lineTo(x + Math.cos(a + SEEN) * W * FAR, y + Math.sin(a + SEEN) * W * FAR);
  g.strokeStyle = 'rgba(255, 255, 255, 0.6)';
  g.lineWidth = fine;
  g.stroke();
  let goal = null;
  const goals = [];
  eachMark(world, me, Infinity, (ux, uy, kind, enemy, u) => {
    if (kind === 'goal') {
      const far = Math.hypot(ux - me.x, uy - me.y);
      goals.push([X(ux), Y(uy)]);
      if (!goal || far < goal.far) goal = { far, z: u.z };
    } else if (kind === 'building') buildingMark(g, X(ux), Y(uy), 5 * px, fine, enemy);
    else craftMark(g, X(ux), Y(uy), (kind === 'craft' ? 3.6 : 5.5) * px, px, enemy, target && (u === target || u.squad === target), 0);
  });
  for (const [gx, gy] of goals) goalMark(g, gx, gy, 4 * px, px);
  // the pilot
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.beginPath();
  g.moveTo(7 * px, 0);
  g.lineTo(-5 * px, 4.8 * px);
  g.lineTo(-2.4 * px, 0);
  g.lineTo(-5 * px, -4.8 * px);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 2.6 * px;
  g.strokeStyle = INK.free;
  g.stroke();
  g.fillStyle = INK.pilot;
  g.fill();
  g.restore();
  word(g, map.level(me.x, me.y, me.z), m + 40 * px, H - m - 8 * px, px);
  frame(px, c);
  g.strokeStyle = '#9c8236';
  g.lineWidth = 1.3 * px;
  g.stroke();
  // (its two gold corners)
  g.strokeStyle = '#ffe07a';
  g.lineWidth = 1.6 * px;
  g.beginPath();
  g.moveTo(px, px + c * 2.2);
  g.lineTo(px, px + c);
  g.lineTo(px + c, px);
  g.lineTo(px + c * 3.6, px);
  g.moveTo(W - px - c * 3.6, H - px);
  g.lineTo(W - px - c, H - px);
  g.lineTo(W - px, H - px - c);
  g.lineTo(W - px, H - px - c * 2.2);
  g.stroke();
  heightScale(g, W - side * 0.86, m + 5 * px, H - m - 9 * px, px, map, me, goal ? goal.z : null);
}
