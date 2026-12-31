// The scope: the round radar with the land in it, for battles over land. The way the craft flies is up, and the craft is in
// the lower part, so most of what is seen is what comes next; it reaches farther the faster it flies. Off its edge a gold
// wedge points at what to go for. It takes the place of both the small map and the round radar (sfhud.js); Hardcore has the
// round radar alone, and so has who turns the minimap off.
import { INK, buildingMark, craftMark, eachMark, exitMark, goalMark, heightScale, word } from './sfmapland.js';

const AHEAD = { seconds: 10, least: 2600, most: 4200 }, // how far ahead it reaches
  LOW = 0.4, // how far under the middle the craft is, of its radius
  GLIDE = 1.6; // how long it takes to change its reach (seconds)
export const SCOPE = { wide: 1.1 }; // how wide it is with the height scale beside it, for its height

let reach = 0,
  last = 0;

// Draws it on `cv`, the page's small map, with every picture: it turns and moves with the craft.
let laid = '';
export function flyScope(cv, ui) {
  const me = cv.style.visibility === 'hidden' ? null : ui.flownLead(),
    { world } = ui;
  if (!me || !world.sfLand.mapLand || !cv.classList.contains('sf-scope')) return;
  // (its size on the page is read again only when the window's changes)
  const dpr = window.devicePixelRatio || 1,
    now = `${innerWidth} ${innerHeight} ${dpr} ${cv.width} ${cv.height}`;
  if (laid !== now) {
    const tall = Math.round(cv.offsetHeight * dpr),
      wide = Math.round(cv.offsetWidth * dpr);
    if (!tall) return;
    if (cv.height !== tall) cv.height = tall;
    if (cv.width !== wide) cv.width = wide;
    laid = `${innerWidth} ${innerHeight} ${dpr} ${cv.width} ${cv.height}`;
  }
  drawScope(cv.getContext('2d'), cv.width, cv.height, world, me, ui.battlefrontTarget || null, performance.now());
}

export function drawScope(g, W, H, world, me, target, now) {
  const land = world.sfLand,
    map = land.mapLand,
    D = H,
    R = D / 2 - 1,
    px = D / 222,
    fine = Math.max(1, Math.round(px)),
    rim = 3.2 * px,
    r = R - rim,
    want = Math.max(AHEAD.least, Math.min(AHEAD.most, (me.speed || 0) * AHEAD.seconds)),
    dt = Math.min(0.2, Math.max(0, (now - last) / 1000));
  last = now;
  reach = reach ? reach + (want - reach) * (1 - Math.exp(-dt / GLIDE)) : want;
  const k = (r * (1 + LOW)) / reach,
    cx = D / 2,
    cy = D / 2 + r * LOW,
    ch = Math.cos(me.heading || 0),
    sh = Math.sin(me.heading || 0),
    at = (x, y) => {
      const dx = x - me.x,
        dy = y - me.y;
      return [cx + (dx * sh - dy * ch) * k, cy - (dx * ch + dy * sh) * k];
    };
  g.clearRect(0, 0, W, H);
  g.beginPath();
  g.arc(D / 2, D / 2, R, 0, 7);
  g.fillStyle = 'rgba(42, 36, 16, 0.92)';
  g.fill();
  g.save();
  g.beginPath();
  g.arc(D / 2, D / 2, r, 0, 7);
  g.fillStyle = INK.free;
  g.fill();
  g.clip();
  const [e, f] = at(0, 0);
  g.setTransform(sh * k, -ch * k, -ch * k, -sh * k, e, f);
  map.draw(g, me.x, me.y, me.z, k, fine);
  // past the battle's edge: struck out
  if (Math.abs(me.x) + reach > land.outX || Math.abs(me.y) + reach > land.outY) {
    g.save();
    const big = 9000;
    g.beginPath();
    g.rect(-land.outX - big, -land.outY - big, 2 * (land.outX + big), 2 * (land.outY + big));
    g.rect(-land.outX, -land.outY, 2 * land.outX, 2 * land.outY);
    g.clip('evenodd');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = INK.free;
    g.fillRect(0, 0, D, D);
    g.beginPath();
    for (let x = -D; x < D; x += 7 * px) {
      g.moveTo(x, D);
      g.lineTo(x + D, 0);
    }
    g.lineWidth = fine;
    g.strokeStyle = INK.rule;
    g.stroke();
    g.restore();
    g.lineWidth = (2 * fine) / k;
    g.strokeStyle = INK.line;
    g.strokeRect(-land.outX, -land.outY, 2 * land.outX, 2 * land.outY);
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  // straight on
  g.fillStyle = 'rgba(255, 255, 255, 0.28)';
  g.fillRect(Math.round(cx) - (fine >> 1), D / 2 - r, fine, cy - 9 * px - (D / 2 - r));
  for (const [o, up] of map.exits(me.z)) {
    const [x, y] = at(o.x, o.y);
    exitMark(g, x, y, 4.6 * px, px, up);
  }
  let goal = null;
  const goals = [];
  eachMark(world, me, reach * 1.05, (x, y, kind, enemy, u) => {
    const [X, Y] = at(x, y);
    if (kind === 'goal') {
      const far = Math.hypot(x - me.x, y - me.y);
      goals.push([X, Y]);
      if (!goal || far < goal.far) goal = { far, x: X, y: Y, z: u.z };
    } else if (kind === 'building') buildingMark(g, X, Y, 6 * px, fine, enemy);
    else craftMark(g, X, Y, (kind === 'craft' ? 5.2 : 7) * px, px, enemy, target && (u === target || u.squad === target), u.z - me.z);
  });
  for (const [x, y] of goals) goalMark(g, x, y, 5 * px, px);
  word(g, map.level(me.x, me.y, me.z), D / 2, D / 2 + r * 0.83, px);
  g.restore();
  // the pilot
  g.beginPath();
  g.moveTo(cx, cy - 7 * px);
  g.lineTo(cx + 5 * px, cy + 5 * px);
  g.lineTo(cx, cy + 2.4 * px);
  g.lineTo(cx - 5 * px, cy + 5 * px);
  g.closePath();
  g.lineJoin = 'round';
  g.lineWidth = 2.4 * px;
  g.strokeStyle = INK.free;
  g.stroke();
  g.fillStyle = INK.pilot;
  g.fill();
  // the rim, and on it the way to the nearest thing to go for, when that is off the scope
  g.beginPath();
  g.arc(D / 2, D / 2, R - 0.8 * px, 0, 7);
  g.strokeStyle = INK.bezel;
  g.lineWidth = 1.4 * px;
  g.stroke();
  g.beginPath();
  g.arc(D / 2, D / 2, r, 0, 7);
  g.strokeStyle = 'rgba(156, 130, 54, 0.65)';
  g.lineWidth = fine;
  g.stroke();
  // (where the line from the craft to one meets the rim: the nearest a wedge, the others a small one)
  for (const [X, Y] of goals) {
    if (Math.hypot(X - D / 2, Y - D / 2) < r - 6 * px) continue;
    const near = X === goal.x && Y === goal.y,
      a = Math.atan2(Y - cy, X - cx),
      b = r * LOW * Math.sin(a),
      l = -b + Math.sqrt(b * b + r * r * (1 - LOW * LOW)),
      out = Math.atan2(cy + Math.sin(a) * l - D / 2, cx + Math.cos(a) * l - D / 2),
      deep = l - (near ? 14 : 7) * px,
      half = near ? 0.085 : 0.04;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * deep, cy + Math.sin(a) * deep);
    g.arc(D / 2, D / 2, r + 1.4 * px, out - half, out + half);
    g.closePath();
    g.fillStyle = INK.goal;
    g.fill();
  }
  heightScale(g, D + 4 * px, D * 0.22, D * 0.78, px, map, me, goal ? goal.z : null);
}
