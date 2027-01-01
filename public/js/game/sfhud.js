// The flight HUD drawn over the view in the Starfighter modes: target brackets, the off-screen pointer, the lead pip,
// the hardpoint marker, the torpedo lock ring, the craft's status card and the controls card [K].

import { ALT_FIRE } from './sfaltfire.js';
import { HEAT } from './sfheat.js';
import { displayName, seconds } from './sfnotices.js';
import * as THREE from '../../vendor/three/build/three.module.js';
import { leadShown, playerLeadPoint, playerMissileLeadPoint, showsMissileLead } from './sfdogfightai.js';
import { drawIonView, shieldsJammed } from './sfion.js';
import { drawHeroThreat } from './sfherohud.js';
import { aimSpoiled, isHeroCraft, spoiledAhead } from './sfheroabilities.js';
import { drawFit, drawRow, fitText } from './hudtext.js';
import { drawTopBar, topBarKey } from './sftopbar.js';
import { keysText } from './keybinds.js';
import { PAD_ACTIONS, PAD_MODIFIER, padName, padStickName, padSticks } from './sfpadbinds.js';
import { TURN_AT_SPEED } from './sfdefs.js';
import { CINE_SHOTS } from './sfcinecams.js';
import { HARDCORE } from './sfhardcore.js';
import { MISSILE_LEAD } from './sfcockpitscopes.js';
import { SCOPE } from './sfnavscope.js';
import { drawHealthTicks, drawTailMark } from './sfreticle.js';
import { arrivalSight, reachOf } from './sflandraid.js';
import { AT_SLACK, shownAt } from './unitposes.js';
import { PIT_FOV, panelAt } from './sfpanels.js';
import { isField } from './sfscenery.js';
import { systemName } from './sfsystems.js';
import { SF_PREFS } from './sfprefs.js';
import { foeRGB, radarMark, sideColour } from './sfcolours.js';
import { weatherHides } from './sfweather.js';

// The key or, for a pilot on a controller, the button of a control: the key where no button has it.
const keyFor = (id, pad, state) => (pad && padName(id, state.sfMode)) || keysText(id);

// The controller's two columns of the controls card, from the buttons in use (sfpadbinds.js).
function padControls(state) {
  const own = !!state.sfMode,
    row = (id, name) => {
      const a = PAD_ACTIONS.find(x => x.id === id),
        key = padName(id, own);
      return key ? [[key + (a.hold ? ' (Hold)' : ''), name || a.short || a.label]] : [];
    };
  const alt = !own ? 'Torpedo / Missile' : state.altFire === 'ion' ? 'Ion Shot (hold)' : state.altFire ? 'Linked Shot (hold)' : state.ordnanceKind === 'missile' ? 'Fire Missile' : 'Fire Torpedo';
  const sticks = padSticks(own),
    does = side => [sticks.aim === side ? 'Pitch' : 'Throttle', sticks.yaw === side ? 'Yaw' : 'Roll'].join(' & ');
  const cameras = padName(['PAD_CINEMA_PREV', 'PAD_CINEMA_NEXT'], own);
  return {
    flight: [
      ['Right Stick', does('RIGHT')],
      ['Left Stick', does('LEFT')],
      ...row('FIRE'),
      ...row('ALT_FIRE', alt),
      ...row('FLIGHT_BOOST'),
      ...row('FLIGHT_THROTTLE_PRESET'),
      ...row('FLIGHT_LEVEL'),
      ...(own ? [] : [[padName('FLIGHT_LEVEL', own) + ' (Hold)', 'Return to RTS']]),
      ...row('FLIGHT_SFOILS'),
      ...row('FLIGHT_TARGET'),
      ...row('FLIGHT_NEAREST'),
      ...row('FLIGHT_TARGET_ATTACKER'),
      ...row('FLIGHT_TARGET_CYCLE'),
      ...row('FLIGHT_HARDPOINT'),
      ...(state.heroAbility?.length ? row('FLIGHT_HERO_ABILITY') : []),
      ...row('FLIGHT_CAMERA'),
      ...row('FLIGHT_LOOK_BEHIND'),
      ...(state.sfMode?.kind === 'free_flight' ? row('FLIGHT_HANGAR') : [])
    ],
    view: [
      ...row(PAD_MODIFIER),
      [`${padName(PAD_MODIFIER, own)} + ${padStickName('aim', own)}`, '360° Free Look'],
      ...(cameras ? [[cameras, own ? 'Cinematic Cameras' : 'Hop Squadron']] : []),
      ...row('FLIGHT_INVERT'),
      ...row('FLIGHT_HUD'),
      ...row('FLIGHT_WING_ATTACK'),
      ...row('FLIGHT_WING_COVER'),
      ...row('FLIGHT_WING_FORM'),
      ...row('FLIGHT_WING_FORMATION'),
      ...row('FLIGHT_WING_SPACING'),
      ...row('FLIGHT_CONTROLS'),
      ...row('PAUSE'),
      ...row('PAD_SCORES'),
      ...row('PAD_MENU')
    ]
  };
}

const _v = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _lead = { x: 0, y: 0, z: 0 },
  _missileLead = { x: 0, y: 0, z: 0 };
const xyz = p => [p.x, p.y, p.z];
const _hpPos = { x: 0, y: 0, z: 0 };
const _aimPos = { x: 0, y: 0, z: 0 };

const FONT_UI = '"EmpireAtWar-Medium", "EmpireAtWar", "Eurostile", "Segoe UI", sans-serif';
const FONT_MONO = '"EmpireAtWar-Medium", Consolas, "Cascadia Code", monospace';
// A teammate's name shows above their craft within NAME_RANGE, cut to NAME_MOST letters (also on an enemy's target pill).
const NAME_RANGE = 6000,
  NAME_MOST = 20,
  GROUP_NEAR = 170; // how near on the screen a strike's bombers share one label

function projectPoint(camera, x, y, z, w, h) {
  _v.set(x, y, z).project(camera);
  if (_v.z > 1 || _v.z < -1) return null;
  return {
    x: (_v.x * 0.5 + 0.5) * w,
    y: (-_v.y * 0.5 + 0.5) * h
  };
}

// How far something `half` across reaches on the screen, `d` away: no less than a marker's own size, and no more than a
// third of the view.
const markSize = (camera, half, d, h, u) => Math.max(22 * u, Math.min(h * 0.32, half ? ((half / Math.max(d, half)) * camera.projectionMatrix.elements[5] * h) / 2 : 0));

// A marker that has to be found (sf.objectives `big`): four corner brackets round the spot, its name and distance above.
// Round something large (`half` across), so that its words are clear of it.
// `free(x, y, w, h)` says whether its words would stand clear of a nearer marker's; if not, it is its brackets alone.
// `under(wide, top, bottom)` says whether its words go under it instead, away from the crosshair.
// Keeps what is drawn next out of `rects` ({ x, y, w, h } each), until ctx.restore().
function keepOut(ctx, width, height, rects) {
  for (const o of rects) {
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    ctx.rect(o.x, o.y, o.w, o.h);
    ctx.clip('evenodd');
  }
}

// Draws the path set up in `ctx` in `color`, on a dark line a little wider, so that it reads over snow, a bright sky or a
// blast too.
function edged(ctx, color, wide, dark = 0.6) {
  ctx.strokeStyle = `rgba(0, 0, 0, ${dark})`;
  ctx.lineWidth = wide + 2.2;
  ctx.stroke();
  ctx.strokeStyle = color;
  ctx.lineWidth = wide;
  ctx.stroke();
}

// Words in the colour already set, with a dark outline (`dark`: how strong, `u`: the HUD's size), to be read over a white
// hull, snow or a blast.
function outlined(ctx, text, x, y, u, dark = 0.75) {
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(2, 3 * u);
  ctx.strokeStyle = `rgba(0, 0, 0, ${dark.toFixed(2)})`;
  ctx.strokeText(text, x, y);
  ctx.fillText(text, x, y);
}

// Whether two places on the screen ({ x, y, w, h }) meet.
const meet = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

// The middle of words `wide` across that should be at `x`, moved in so that all of them are on a screen `width` wide.
export const keptOn = (x, wide, width) => Math.max(wide / 2 + 4, Math.min(width - wide / 2 - 4, x));

// Where the words at `r` go to be clear of the `others` (a nearer mark's words, each with that mark's own `box`): { y, side },
// over them (side -1) or under them (1), or where they were (0). A side is taken only where it is on none of those boxes,
// no higher than `least` and `open(y)`; where neither is, y is null and the words are left out. `was`: their side last
// frame, which they keep until they are well clear, so that they do not jump to and fro.
export function clearOf(r, others, was = 0, least = 0, open = () => true) {
  const room = was ? 8 : 0,
    first = others.find(o => meet(o, { x: r.x, y: r.y - room, w: r.w, h: r.h + 2 * room }));
  if (!first) return { y: r.y, side: 0 };
  const near = was || (r.y + r.h / 2 <= first.y + first.h / 2 ? -1 : 1);
  for (const side of [near, -near]) {
    let y = side < 0 ? first.y - r.h - 2 : first.y + first.h + 2;
    for (let i = 0, o; i < others.length && (o = others.find(o => meet(o, { x: r.x, y, w: r.w, h: r.h }))); i++) y = side < 0 ? o.y - r.h - 2 : o.y + o.h + 2;
    if (y >= least && open(y) && !others.some(o => o.box && meet(o.box, { x: r.x, y, w: r.w, h: r.h }))) return { y, side };
  }
  return { y: null, side: 0 };
}

function drawBigMark(ctx, p, obj, d, u, r = 22 * u, free = null, words = null, width = 0, height = 0, under = null, clear = null) {
  const k = 9 * u;
  let top = Math.max(p.y - r, 110 * u); // (its words clear of the top bar)
  ctx.save();
  // (its corners do not run through the words of a nearer mark)
  if (words) {
    ctx.save();
    keepOut(ctx, width, height, words.filter(o => o.x < p.x + r && o.x + o.w > p.x - r && o.y < p.y + r && o.y + o.h > p.y - r));
  }
  ctx.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
    ctx.moveTo(p.x + sx * r, p.y + sy * (r - k));
    ctx.lineTo(p.x + sx * r, p.y + sy * r);
    ctx.lineTo(p.x + sx * (r - k), p.y + sy * r);
  }
  // (edged in black: orange corners on orange ground)
  edged(ctx, ctx.strokeStyle, 2.2 * u, 0.75);
  if (words) ctx.restore();
  ctx.font = `bold ${Math.round(12 * u)}px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  const wide = Math.max(ctx.measureText(obj.label).width, ctx.measureText(`${d}m`).width) + 10 * u;
  if (under?.(wide, top, p.y + r)) top = p.y + r + 35 * u;
  const x = width ? keptOn(p.x, wide, width) : p.x,
    y = clear ? clear({ x: x - wide / 2, y: top - 32 * u, w: wide, h: 28 * u }) : top - 32 * u;
  if (y === null || (free && !free(x - wide / 2, y, wide, 28 * u, { x: p.x - r, y: p.y - r, w: 2 * r, h: 2 * r }))) return ctx.restore();
  // (its text is on a dark plate: over bright ground, sky or a hull too, it reads)
  darkPlate(ctx, x - wide / 2, y, wide, 28 * u);
  ctx.fillText(obj.label, x, y + 11 * u);
  ctx.fillText(`${d}m`, x, y + 24 * u);
  ctx.restore();
}

// Where a label `w` wide goes beside its target: on the right (x) or, where a cabin's screen lies under any of it there, on
// the left (other). Null where neither side is clear: the label is left out. `y` and `h`: its top and height.
export function labelBeside(overPanel, x, other, y, w, h) {
  if (!overPanel) return x;
  const clear = at => {
    for (let i = 0; i <= 4; i++) if (overPanel(at + (w * i) / 4, y) || overPanel(at + (w * i) / 4, y + h)) return false;
    return true;
  };
  return clear(x) ? x : clear(other) ? other : null;
}

// Whether a big mark's words, `wide` across and just above `top`, go under it instead, because the crosshair at `aim` would
// be on them. `was`: they are under it already, and stay there until the crosshair is well clear, so that they do not jump
// to and fro while the nose moves.
export function wordsUnder(aim, x, top, wide, u, was) {
  const room = (was ? 34 : 20) * u;
  return Math.abs(aim.x - x) < wide / 2 + room && aim.y > top - 32 * u - room && aim.y < top - 4 * u + room;
}

// The last place on the way from the middle of the view to `x`, `y` that is `room` short of the cockpit's panels: where an
// arrow at the screen's edge goes in the cockpit, whose instruments fill the bottom of the view.
export function clearOfPanel(overPanel, cx, cy, x, y, room) {
  // (with the middle of the view on the cabin itself, as when looking to the side, there is no glass to stop at)
  if (!overPanel) return [x, y];
  // (looking aside, the middle of the view can be on the cabin's wall: then straight up from there, to the window)
  if (overPanel(cx, cy)) {
    for (let up = y; up > cy * 0.25; up -= room / 4) if (!overPanel(x, up) && !overPanel(x, up + room * 0.6)) return [x, up];
    return [x, y];
  }
  const far = Math.hypot(x - cx, y - cy),
    step = 12,
    dx = (x - cx) / far,
    dy = (y - cy) / far;
  for (let d = step; d < far; d += step)
    if (overPanel(cx + dx * d, cy + dy * d)) {
      const at = Math.max(0, d - room);
      return [cx + dx * at, cy + dy * at];
    }
  return [x, y];
}

// What an arrow at the screen's edge keeps off: the cabin's panels (`overPanel`), the minimap in the bottom left corner
// (`map`: its width from the screen's edge, 0 while it is off) and the ship's card and sensors in the bottom right (`card`).
export function edgeCover(overPanel, map, card, height, room) {
  if (!overPanel && !map && !card) return null;
  return (x, y) =>
    !!overPanel?.(x, y) || (map > 0 && x < map + room && y > height - map - room) || (!!card && x > card.left - room && y > card.top - room);
}

// A dark plate behind words that are over something bright.
function darkPlate(ctx, x, y, w, h) {
  const ink = ctx.fillStyle;
  ctx.fillStyle = 'rgba(8, 7, 6, 0.8)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = ink;
}

// The banner's plaque, `bw` wide from `by` down, with its title and second line.
function drawPlaque(ctx, banner, cx, bw, by, u) {
  const bh = 56 * u;
  const bx = cx - bw * 0.5;
  const bGrad = ctx.createLinearGradient(0, by, 0, by + bh);
  bGrad.addColorStop(0, 'rgba(98, 82, 26, 0.94)');
  bGrad.addColorStop(0.24, 'rgba(42, 35, 13, 0.95)');
  bGrad.addColorStop(1, 'rgba(18, 15, 7, 0.96)');
  ctx.fillStyle = bGrad;
  ctx.fillRect(bx, by, bw, bh);
  // (a loss of the pilot's own side is edged in red)
  const bad = banner.progress === 'bad';
  ctx.strokeStyle = bad ? sideColour('#ff5a36') : '#d8ba56';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(bx, by + bh);
  ctx.lineTo(bx, by);
  ctx.lineTo(bx + bw, by);
  ctx.stroke();
  ctx.strokeStyle = '#4a3b10';
  ctx.beginPath();
  ctx.moveTo(bx + bw, by);
  ctx.lineTo(bx + bw, by + bh);
  ctx.lineTo(bx, by + bh);
  ctx.stroke();
  ctx.fillStyle = 'rgba(10, 10, 7, 0.92)';
  ctx.fillRect(bx + 4 * u, by + 4 * u, bw - 8 * u, bh - 8 * u);
  ctx.strokeStyle = '#7d6827';
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 4 * u, by + 4 * u, bw - 8 * u, bh - 8 * u);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe58a';
  drawFit(ctx, banner.title, cx, by + (banner.subtitle ? 24 : 34) * u, bw - 24 * u, 16 * u, FONT_UI, { shadow: true });
  ctx.fillStyle = '#e6d39c';
  drawFit(ctx, banner.subtitle, cx, by + 43 * u, bw - 24 * u, 10.5 * u, FONT_MONO);
}

// Where an arrow at `x`, `y` goes so that it is not on another (`arrows`): beside it, away from the middle of the view, or
// under it at the screen's sides.
function besideArrows(arrows, x, y, w, u) {
  const room = 30 * u;
  for (const [ax, ay] of arrows)
    if (Math.abs(x - ax) < room && Math.abs(y - ay) < room) {
      if (Math.abs(ax - w / 2) > w * 0.35) y = ay + room;
      else x = ax + (ax < w / 2 ? -room : room);
    }
  return [x, y];
}

// A marker off the screen or behind (sf.objectives `edge`): an arrow at the screen's edge, toward where to turn, with
// its name and distance beside it.
// Returns where its words are.
// `drawn`: the marks already at the edge this frame, which this one keeps clear of, as of the other `arrows`; and it goes under the banner (`plaque`).
function drawEdgeMark(ctx, camera, obj, d, w, h, top, u, overPanel, drawn, plaque, arrows, clear = null) {
  _v.set(obj.x, obj.y, obj.z || 0).applyMatrix4(camera.matrixWorldInverse);
  let dx = _v.x,
    dy = -_v.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) (dx = 0), (dy = 1);
  else (dx /= len), (dy /= len);
  const m = 46 * u,
    cx = w / 2,
    cy = (top + h) / 2,
    hw = w / 2 - m,
    hh = (h - top) / 2 - m,
    t = Math.min(Math.abs(dx) > 1e-6 ? hw / Math.abs(dx) : Infinity, Math.abs(dy) > 1e-6 ? hh / Math.abs(dy) : Infinity),
    [ex, ey] = clearOfPanel(overPanel, w / 2, h / 2, cx + dx * t, cy + dy * t, 46 * u),
    a = Math.atan2(dy, dx),
    s = 15 * u,
    // (along the edge it is at: down a side, or across the top or bottom)
    [ax, ay, step] = Math.abs(ex - cx) > hw - 2 ? [0, ey > cy ? -1 : 1, 36 * u] : [ex > cx ? -1 : 1, 0, 120 * u];
  let x = ex,
    y = ey;
  // (beside the crosshair, not on it, where a cockpit's dash holds it as high as that)
  if (Math.abs(x - w / 2) < 36 * u && Math.abs(y - h / 2) < 36 * u) x = w / 2 + (dx < 0 ? -36 : 36) * u;
  [x, y] = besideArrows(arrows, x, y, w, u);
  if (plaque && x > plaque.left - 70 * u && x < plaque.right + 70 * u && y < plaque.top + plaque.high + 20 * u) y = plaque.top + plaque.high + 20 * u;
  while (drawn.some(m => Math.abs(m[0] - x) < 118 * u && Math.abs(m[1] - y) < 34 * u)) (x += ax * step), (y += ay * step);
  drawn.push([x, y]);
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = sideColour(obj.color) || '#ffd87a';
  ctx.shadowColor = 'rgba(0,0,0,.8)';
  ctx.shadowBlur = 4 * u;
  ctx.translate(x, y);
  ctx.rotate(a);
  ctx.beginPath();
  ctx.moveTo(s, 0);
  ctx.lineTo(-s * 0.7, -s * 0.75);
  ctx.lineTo(-s * 0.35, 0);
  ctx.lineTo(-s * 0.7, s * 0.75);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.fillStyle = sideColour(obj.color) || '#ffd87a';
  ctx.shadowColor = 'rgba(0,0,0,.8)';
  ctx.shadowBlur = 4 * u;
  ctx.font = `bold ${Math.round(12 * u)}px ${FONT_MONO}`;
  ctx.textAlign = 'center';
  // (the label clear of its arrow whichever way that points: moved in until one side of its box is past the arrow)
  const half = Math.max(ctx.measureText(obj.label).width, ctx.measureText(`${d}m`).width) / 2,
    away = Math.min((half + 24 * u) / Math.max(Math.abs(dx), 1e-6), (32 * u) / Math.max(Math.abs(dy), 1e-6)),
    // (beside the arrow where they would be across the crosshair: over a cockpit's dash, which holds the arrow high)
    across = Math.abs(x - dx * away - w / 2) < half + 45 * u && Math.abs(y - dy * away - h / 2) < 60 * u,
    ty = across ? y : y - dy * away,
    // (and all of it on the screen, where it is over or under an arrow at the side)
    rim = half + 9 * u,
    tx = Math.max(rim, Math.min(w - rim, across ? x + (half + 24 * u) * (x < w / 2 ? -1 : 1) : x - dx * away));
  const plate = { x: tx - half - 5 * u, y: ty - 19 * u, w: half * 2 + 10 * u, h: 32 * u };
  plate.box = { x: x - s, y: y - s, w: 2 * s, h: 2 * s }; // (the arrow)
  if (clear) plate.y = clear(plate);
  const left = plate.y === null; // (no room for its words: the arrow alone)
  if (!left) {
    darkPlate(ctx, plate.x, plate.y, plate.w, plate.h);
    ctx.fillText(obj.label, tx, plate.y + 12 * u);
    ctx.fillText(`${d}m`, tx, plate.y + 27 * u);
  }
  ctx.restore();
  return left ? { x: 0, y: 0, w: 0, h: 0 } : plate;
}

function chamferPath(ctx, x, y, w, h, cut) {
  ctx.beginPath();
  ctx.moveTo(x + cut, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - cut);
  ctx.lineTo(x + w - cut, y + h);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x, y + cut);
  ctx.closePath();
}

function drawPill(ctx, x, y, text, fg, bg, border, font) {
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const padX = 7;
  const ph = 16;
  const pw = tw + padX * 2;
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, pw, ph);
  ctx.strokeStyle = border;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, pw - 1, ph - 1);
  ctx.fillStyle = fg;
  ctx.fillText(text, x + padX, y + 11.5);
  return pw;
}

function drawSegmentedBar(ctx, x, y, w, h, frac, color, segs = 12) {
  const f = Math.max(0, Math.min(1, frac));
  const gap = 2;
  const segW = (w - gap * (segs - 1)) / segs;
  for (let i = 0; i < segs; i++) {
    const sx = x + i * (segW + gap);
    const fill = Math.max(0, Math.min(1, f * segs - i));
    ctx.fillStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.fillRect(sx, y, segW, h);
    if (fill > 0) {
      ctx.fillStyle = color;
      ctx.fillRect(sx, y, segW * fill, h);
    }
  }
}

// A part of the HUD that changes only now and then (the bar at the top, the frames of the status card and the radar):
// drawn into a canvas of its own when what it shows changes, and copied onto the HUD every frame. The layer covers a
// rectangle of the HUD's device pixels and is drawn with the HUD's own transform shifted by whole pixels, so the copy
// puts every pixel where drawing in place would have.
class HudLayer {
  constructor() {
    this.canvas = null;
    this.ctx = null;
    this.key = null;
    this.x = 0;
    this.y = 0;
    this.out = null;
  }

  // The context to draw the part into, with the HUD's transform for device pixel ratio `dpr`, when `key` (what the part
  // shows) differs from what the layer holds; null when the layer is current. x, y, w, h: the rectangle covered, in
  // device pixels.
  begin(key, x, y, w, h, dpr) {
    const full = `${key}|${x}|${y}|${w}|${h}|${dpr}`;
    if (this.ctx && full === this.key) return null;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.ctx = this.canvas.getContext('2d');
    }
    const c = this.canvas,
      g = this.ctx;
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.setTransform(dpr, 0, 0, dpr, -x, -y);
    this.key = full;
    this.x = x;
    this.y = y;
    return g;
  }

  paint(ctx) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.canvas, this.x, this.y);
    ctx.restore();
  }
}

// The device pixel rectangle [x, y, w, h] round CSS rectangle left, top, right, bottom, kept on a canvas pw x ph.
function pixelRect(left, top, right, bottom, dpr, pw, ph) {
  const x = Math.max(0, Math.floor(left * dpr)),
    y = Math.max(0, Math.floor(top * dpr));
  return [x, y, Math.max(1, Math.min(pw, Math.ceil(right * dpr)) - x), Math.max(1, Math.min(ph, Math.ceil(bottom * dpr)) - y)];
}

// The status card's frame and the words on it that change only now and then, in the card's own units (310 x 148): the
// bevelled frame, the camera and S-foil pills, the craft's name, the shield and hull labels, the wing strip and the
// hint row. `s`: BattlefrontHUD's cardLook.
function drawCardFrame(ctx, s) {
  const cardW = 310;
  const cardH = 148;
  ctx.textAlign = 'left';
  // Outer beveled EaW olive-bronze / gunmetal tactical console frame
  chamferPath(ctx, 0, 0, cardW, cardH, 10);
  const grad = ctx.createLinearGradient(0, 0, 0, cardH);
  grad.addColorStop(0, 'rgba(42, 36, 18, 0.93)');
  grad.addColorStop(0.24, 'rgba(16, 15, 10, 0.95)');
  grad.addColorStop(1, 'rgba(10, 10, 8, 0.96)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = '#9c8236';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.85)';
  ctx.lineWidth = 1;
  chamferPath(ctx, 2, 2, cardW - 4, cardH - 4, 8);
  ctx.stroke();

  // Gold EaW top-left & bottom-right tactical corner accents
  ctx.strokeStyle = '#ffe07a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, 22);
  ctx.lineTo(0, 10);
  ctx.lineTo(10, 0);
  ctx.lineTo(40, 0);
  ctx.moveTo(cardW - 36, cardH);
  ctx.lineTo(cardW - 10, cardH);
  ctx.lineTo(cardW, cardH - 10);
  ctx.lineTo(cardW, cardH - 22);
  ctx.stroke();

  // Header row: the status pills from the right, then the ship's name
  let px = cardW - 12;
  const camTag = s.cam;
  ctx.font = `bold 9.5px ${FONT_MONO}`;
  const camW = ctx.measureText(camTag).width + 14;
  px -= camW;
  drawPill(ctx, px, 8, camTag, '#efe2b8', 'rgba(42, 36, 16, 0.85)', '#9c8236', `bold 9.5px ${FONT_MONO}`);

  if (s.foils === 'open' || s.foils === 'cruise') {
    const open = s.foils === 'open';
    const sfTag = open ? 'S-FOILS OPEN' : 'CRUISE';
    const sfW = ctx.measureText(sfTag).width + 14;
    px -= sfW + 5;
    drawPill(
      ctx,
      px,
      8,
      sfTag,
      open ? '#7dff9c' : '#ffd27a',
      open ? 'rgba(18, 56, 28, 0.78)' : 'rgba(72, 50, 14, 0.78)',
      open ? '#56c470' : '#c9a646',
      `bold 9.5px ${FONT_MONO}`
    );
  } else if (s.foils === 'turret') {
    const tTag = 'AUTO-TURRET';
    const tW = ctx.measureText(tTag).width + 14;
    px -= tW + 5;
    drawPill(ctx, px, 8, tTag, '#8ee8ff', 'rgba(16, 48, 68, 0.78)', '#4b9ec4', `bold 9.5px ${FONT_MONO}`);
  }

  // The name has what the pills leave.
  ctx.fillStyle = '#ffe58a';
  drawFit(ctx, s.name, 14, 21, px - 14 - 8, 13, FONT_UI, { min: 0.65, shadow: true });

  // Recessed brass divider
  ctx.strokeStyle = 'rgba(216, 186, 86, 0.36)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(12, 30);
  ctx.lineTo(cardW - 12, 30);
  ctx.stroke();

  ctx.font = `bold 10px ${FONT_MONO}`;
  if (s.bare) {
    ctx.fillStyle = '#8f8a78';
    ctx.fillText('NO SHIELDS', 14, 46);
  } else if (!s.jammed) {
    ctx.fillStyle = '#7adfff';
    ctx.fillText('SHD', 14, 46);
  }
  ctx.fillStyle = '#8ef5a8';
  ctx.fillText('HUL', 14, 62);

  // Wingman tactical strip (recessed EaW obsidian well)
  ctx.fillStyle = 'rgba(9, 9, 7, 0.88)';
  ctx.fillRect(12, 104, cardW - 24, 20);
  ctx.strokeStyle = 'rgba(156, 130, 54, 0.45)';
  ctx.strokeRect(12.5, 104.5, cardW - 25, 19);
  ctx.fillStyle = '#d8cba4';
  drawFit(ctx, s.wing, 18, 118, cardW - 36, 10, FONT_MONO, { min: 0.7 });

  // Bottom hint row
  ctx.fillStyle = '#ffe58a';
  drawFit(ctx, s.hint, 14, 140, cardW / 2 - 20, 10, FONT_UI);
  ctx.fillStyle = '#c4b588';
  ctx.textAlign = 'right';
  drawFit(ctx, s.exit, cardW - 14, 140, cardW / 2 - 20, 10, FONT_MONO, { weight: 'normal' });
  ctx.textAlign = 'left';
}

// The radar's bezel, dish, range rings and forward firing cone, round rcx, rcy with radius rad.
function drawRadarFrame(ctx, rcx, rcy, rad, uiScale) {
  // Brushed olive-bronze outer bezel + obsidian scope dish
  ctx.beginPath();
  ctx.arc(rcx, rcy, rad + 3 * uiScale, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(42, 36, 16, 0.92)';
  ctx.fill();
  ctx.strokeStyle = '#c9a646';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(rcx, rcy, rad, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(7, 11, 10, 0.92)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(156, 130, 54, 0.65)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Range rings + crosshairs + forward firing cone
  ctx.strokeStyle = 'rgba(168, 148, 72, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(rcx, rcy, rad * 0.55, 0, Math.PI * 2);
  ctx.moveTo(rcx - rad, rcy);
  ctx.lineTo(rcx + rad, rcy);
  ctx.moveTo(rcx, rcy - rad);
  ctx.lineTo(rcx, rcy + rad);
  ctx.stroke();

  ctx.fillStyle = 'rgba(75, 195, 247, 0.08)';
  ctx.beginPath();
  ctx.moveTo(rcx, rcy);
  ctx.arc(rcx, rcy, rad, -Math.PI * 0.5 - 0.45, -Math.PI * 0.5 + 0.45);
  ctx.closePath();
  ctx.fill();
}

// How long the mark of a kill stays on the reticle (ms).
const KILL_MARK = 600;

export class BattlefrontHUD {
  constructor() {
    this.aimAt = { x: 0, y: 0 }; // where the crosshair is
    this.under = new Set(); // the objectives' marks whose words are under them (wordsUnder)
    this.cleared = new Map(); // and those moved over or under a nearer one's (clearOf)
    this.canvas = null;
    this.ctx = null;
    this.visible = false;
    this.hitUntil = 0;
    this.hitKind = 'hull';
    this.killUntil = 0;
    this.killName = '';
    this.spotUntil = 0;
    this.spotName = '';
    this.damageHits = [];
    this.lastDamageFlashAt = 0;
    this.lastDamageWasShield = false;
    this.smoothLeadX = null;
    this.smoothLeadY = null;
    this.smoothLeadTargetId = 0;
    this.prevBoostVisual = 0;
    this.boostIgnitionPulse = 0;
    this.fontGen = 0;
    this.barLayer = null;
    this.cardLayer = null;
    this.statsRow = { key: '' };
    this.nameType = undefined;
    this.nameText = '';
  }

  noteHit(d) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (d?.kill) {
      this.hitKind = 'kill';
      this.hitUntil = now + KILL_MARK;
      this.killUntil = now + 1800;
      this.killName = (d.name || 'TARGET').replace(/_/g, ' ').toUpperCase();
    } else {
      this.hitKind = d?.shield ? 'shield' : 'hull';
      this.hitUntil = now + 180;
    }
  }

  noteDamaged(d) {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.lastDamageFlashAt = now;
    this.lastDamageWasShield = !!d?.shield;
    if (d && Number.isFinite(d.x) && Number.isFinite(d.y)) {
      this.damageHits.push({ x: d.x, y: d.y, z: d.z || 0, shield: !!d.shield, until: now + 1150 });
      if (this.damageHits.length > 6) this.damageHits.shift();
    }
  }

  // The style that hides the RTS HUD in flight, wanted from the start of a Starfighter battle: the Hangar can come up
  // before this HUD is first shown (a pilot joining a battle sees no opening).
  ensureStyle() {
    if (typeof document !== 'undefined' && !this.styleEl) {
      const st = (this.styleEl = document.createElement('style'));
      st.textContent = `#hud > :not(#minimap):not(#messages) { transition: opacity 0.38s ease; }
body.sbf-flight #hud > :not(#minimap):not(#messages) { opacity: 0 !important; pointer-events: none !important; }
body.sbf-flight #messages { top: var(--sf-messages-top, calc(var(--unit) * 44)); }
body.sbf-flight #minimap { width: min(20.6vh, 14vw); height: min(20.6vh, 14vw); }
body.sbf-flight #minimap.sf-scope { width: calc(min(20.6vh, 14vw) * ${SCOPE.wide}); border: 0; background: none; }
body.sbf-hud-hidden #minimap, body.sbf-hud-hidden #messages, body.sbf-hud-hidden .chase-reticle { opacity: 0 !important; pointer-events: none !important; }
.sbf-hud { transition: opacity 0.38s ease; }
body.sbf-cinematic #hud > *, body.sbf-cinematic #buildTag, body.sbf-cinematic .objective-panel, body.sbf-cinematic #view canvas.overlay,
body.sbf-cinematic .chase-reticle { display: none !important; }`;
      document.head.appendChild(st);
    }
  }

  // The browser makes a shader the first time a canvas is asked for a kind of shape, and holds the page up while it does
  // (200-300 ms for the chase view's card fading, which a pilot first saw as they changed craft). Drawn here once instead,
  // on a canvas nobody sees, while the battle loads.
  static rehearse() {
    if (BattlefrontHUD.rehearsed || typeof document === 'undefined') return;
    BattlefrontHUD.rehearsed = true;
    const c = document.createElement('canvas');
    c.width = 640;
    c.height = 320;
    const g = c.getContext('2d'),
      pic = document.createElement('canvas');
    if (!g) return;
    pic.width = pic.height = 256;
    pic.getContext('2d').fillRect(8, 8, 200, 200);
    const look = { cam: 'CHASE', foils: 'open', name: 'SHIP', wing: 'WING', hint: 'HINT', exit: 'EXIT' };
    for (const a of [0.5, 1]) {
      g.globalAlpha = a;
      try {
        drawCardFrame(g, look);
        drawRadarFrame(g, 480, 160, 90, 1);
        g.drawImage(pic, 0, 200, 90, 90); // (an icon, half seen: as it is, larger, a part of it, turned)
        g.drawImage(pic, 100, 200);
        g.drawImage(pic, 10, 10, 64, 64, 370.5, 200.5, 40, 40);
        g.strokeStyle = '#fff';
        g.beginPath();
        g.arc(480, 160, 40, 0, 2);
        g.stroke();
        g.save();
        g.translate(330, 260);
        g.rotate(0.6);
        g.drawImage(pic, -20, -20, 40, 40);
        g.restore();
      } catch (e) {
        console.warn('hud rehearsal', e);
      }
    }
    g.getImageData(0, 0, 1, 1); // (the drawing is only sent to the card when something reads it)
  }

  ensureCanvas() {
    if (this.canvas || typeof document === 'undefined') return;
    this.ensureStyle();
    const c = (this.canvas = document.createElement('canvas'));
    c.className = 'sbf-hud';
    c.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:48;display:none;opacity:0;';
    document.body.appendChild(c);
    this.ctx = c.getContext('2d');
    // Text measured or drawn before a font has loaded is measured and drawn again once it has (the layers, the stats
    // row's widths).
    this.fontGen = 0;
    this.onFonts = () => {
      this.fontGen++;
      this.statsRow.key = '';
    };
    document.fonts?.addEventListener?.('loadingdone', this.onFonts);
  }

  show(on) {
    this.visible = !!on;
    if (!on) {
      this.hitUntil = 0;
      this.killUntil = 0;
      this.spotUntil = 0;
      this.spotName = '';
      this.damageHits = [];
      this.lastDamageFlashAt = 0;
      this.smoothLeadX = null;
      this.smoothLeadY = null;
      this.smoothLeadTargetId = 0;
      if (this.canvas) {
        this.canvas.style.opacity = '0';
        setTimeout(() => {
          if (!this.visible && this.canvas) this.canvas.style.display = 'none';
        }, 400);
      }
      return;
    }
    this.ensureCanvas();
    if (this.canvas) {
      this.canvas.style.display = 'block';
      requestAnimationFrame(() => {
        if (this.visible && this.canvas) this.canvas.style.opacity = '1';
      });
    }
  }

  destroy() {
    if (this.onFonts) document.fonts?.removeEventListener?.('loadingdone', this.onFonts);
    this.onFonts = null;
    this.barLayer = this.cardLayer = null;
    this.canvas?.remove();
    this.styleEl?.remove();
    if (typeof document !== 'undefined') document.body.style.removeProperty('--sf-messages-top');
    this.messagesTop = undefined;
    this.canvas = null;
    this.styleEl = null;
    this.ctx = null;
  }

  update(state) {
    if (!this.visible || !this.canvas || !this.ctx) return;
    const {
      width,
      height,
      camera,
      world,
      fighter,
      flightInput,
      target,
      targetHp,
      torpedoLock,
      lockBlocked,
      lockCloud,
      torpAmmo,
      accelNorm = 0,
      cockpitBlend = 0,
      hullBlend = 0,
      threatOnSix,
      hideHud,
      paused,
      wingmanOrder,
      wingmanSpacing,
      wingmanFormation,
      showControls
    } = state;
    const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
    const pw = Math.max(1, Math.floor(width * dpr));
    const ph = Math.max(1, Math.floor(height * dpr));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    const ctx = this.ctx;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const cx = width * 0.5;
    const cy = height * 0.5;
    // The edges of the view darken under the strain of a long hard turn (sfflightfeel.js). The middle stays clear to aim.
    const strain = state.cutsceneOnly || !(fighter && !fighter.hyper) ? 0 : state.strain || 0;
    if (strain > 0.02) {
      const far = Math.hypot(cx, cy),
        edge = ctx.createRadialGradient(cx, cy, far * 0.5, cx, cy, far);
      edge.addColorStop(0, 'rgba(0,0,0,0)');
      edge.addColorStop(1, `rgba(0,0,0,${(0.6 * strain).toFixed(3)})`);
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, width, height);
    }
    const uiScale = Math.min(2.2, Math.max(0.84, height / 920));
    // (in the cockpit, no marker is drawn over the instrument panels: sfpanels.js)
    const pit = cockpitBlend > 0.9 && camera ? state.cockpitView : null,
      overPanel = pit ? (x, y) => panelAt(pit, camera, x / width, y / height, state.sfMode ? PIT_FOV : camera.fov) : null,
      modeBar = state.sfMode ? this.barLayer?.out : null,
      // (the arrows at the edge keep off the minimap and the ship's card too; the map's size: `body.sbf-flight #minimap`)
      // (the notes under the cockpit's reticle, which the arrows keep off as they do its panels)
      overNotes = overPanel && ((x, y) => overPanel(x, y) || (Math.abs(x - cx) < 150 * uiScale && y > cy + 50 * uiScale)),
      underEdge = edgeCover(
        overNotes,
        state.sfMode && SF_PREFS.minimap && !state.hardcore ? Math.min(height * 0.206, width * 0.14) * (world?.sfLand ? SCOPE.wide : 1) + 10 : 0,
        state.sfMode && cockpitBlend < 0.5 ? this.cardLayer?.out : null,
        height,
        18 * uiScale
      ),
      // (nor over the mode's bar at the top: within `room` of it)
      overBar = (x, y, room) => !!modeBar && y < modeBar.bottom + room && x > modeBar.left - room && x < modeBar.right + room,
      // the plaque under it, while there is one, and whether a mark would be behind that
      bannerWide = Math.min(470 * uiScale, width - 24),
      plaque = state.sfBanner ? { left: cx - bannerWide / 2, right: cx + bannerWide / 2, top: Math.max(height * 0.2, (modeBar?.bottom ?? 0) + 10 * uiScale), high: 56 * uiScale } : null,
      behindPlaque = (x, y, room) => !!plaque && x > plaque.left - room && x < plaque.right + room && y > plaque.top - room && y < plaque.top + plaque.high + room,
      // the warning of a missile coming in, which nothing is drawn over (starfighter-hud.md)
      missileText = state.incomingMissile ? `${state.incomingMissile.isTorp ? 'INCOMING TORPEDO' : 'INCOMING MISSILE'}  ${state.incomingMissile.dist}m` : '',
      missileWide = missileText ? ((ctx.font = `bold ${Math.round(11.5 * uiScale)}px ${FONT_MONO}`), Math.max(210 * uiScale, ctx.measureText(missileText).width + 44 * uiScale)) : 0,
      missileBox = !hideHud && missileText ? { x: cx - missileWide / 2 - 2 * uiScale, y: Math.max(58 * uiScale, cy - 118 * uiScale) - 2 * uiScale, w: missileWide + 4 * uiScale, h: 30 * uiScale } : null,
      onWarning = (x, y, room) => !!missileBox && meet(missileBox, { x: x - room, y: y - room, w: 2 * room, h: 2 * room });
    // Sensors & comms stay offline inside the hyperspace tunnel until the ship fully reverts to realspace
    // (over land they fly in: everything is on from the first, and fades up from black with the view)
    const inHyperspace = !!(fighter?.hyper && !fighter.hyper.fly);
    const hideSensors = !!(hideHud || inHyperspace);

    // Cinematic Phase Transition Cutscene: all flight UI off, clean widescreen letterbox + title only.
    // (over the view of the pilot's own craft lost, and of who did it, only the banner that says so)
    if (state.cutsceneOnly && state.lost) {
      ctx.save();
      drawPlaque(ctx, state.sfBanner, cx, bannerWide, height * 0.2, uiScale);
      ctx.restore();
      return;
    }
    if (state.cutsceneOnly) {
      const barH = Math.round(height * 0.11),
        sc = state.scene,
        inBy = Math.round(barH * (sc ? sc.bars : 1));
      ctx.save();
      // (a Fleet Battle's scenes come up from black and end on the flash of the pilot's jump: sfscene.js)
      if (sc?.black > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${sc.black.toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      }
      if (sc?.flash > 0) {
        ctx.fillStyle = `rgba(206, 228, 255, ${(sc.flash * SF_PREFS.flash).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
        this.jumpFlash = { at: performance.now(), k: sc.flash };
      } else this.jumpFlash = null;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, width, inBy);
      ctx.fillRect(0, height - inBy, width, inBy);
      if (sc?.caption?.a > 0) {
        ctx.textAlign = 'center';
        ctx.globalAlpha = sc.caption.a;
        ctx.fillStyle = sc.caption.foe ? sideColour('#ff9a8a') : '#9fdcff';
        drawFit(ctx, sc.caption.text, cx, height - barH * 0.42, width * 0.9, 16 * uiScale, FONT_UI);
      }
      ctx.globalAlpha = sc?.title ?? 1;
      if (state.sfBanner?.title && ctx.globalAlpha > 0) {
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffd87a';
        drawFit(ctx, state.sfBanner.title, cx, height - barH * 0.55, width * 0.9, 20 * uiScale, FONT_UI);
        ctx.fillStyle = '#cdeeff';
        drawFit(ctx, state.sfBanner.subtitle, cx, height - barH * 0.24, width * 0.9, 11.5 * uiScale, FONT_MONO);
      }
      ctx.globalAlpha = 1;
      if (state.skipHint) {
        ctx.textAlign = 'right';
        ctx.font = `bold ${Math.round(9.5 * uiScale)}px ${FONT_MONO}`;
        ctx.fillStyle = 'rgba(205, 238, 255, 0.55)';
        ctx.fillText(state.skipHint, width - 18 * uiScale, barH * 0.6);
      }
      ctx.restore();
      return;
    }
    // The flash at the end of an opening fades over the pilot's own jump.
    if (this.jumpFlash) {
      const a = this.jumpFlash.k * (1 - (performance.now() - this.jumpFlash.at) / 450);
      if (a > 0) {
        ctx.fillStyle = `rgba(206, 228, 255, ${(a * SF_PREFS.flash).toFixed(3)})`;
        ctx.fillRect(0, 0, width, height);
      } else this.jumpFlash = null;
    }

    // 0. Sleek peripheral boost ignition & acceleration lens rim (cool-blue glow + subtle chromatic speed-edge shimmer)
    const bv = flightInput ? flightInput.boostVisual || 0 : 0;
    const accelKick = Math.max(0, accelNorm);
    const accelRim = Math.max(0, (accelKick - 0.18) / 0.82);
    if (!paused) {
      const boostDelta = Math.max(0, bv - (this.prevBoostVisual || 0));
      this.boostIgnitionPulse = Math.min(1, Math.max(0, (this.boostIgnitionPulse || 0) * 0.86 + boostDelta * 2.4));
      this.prevBoostVisual = bv;
    }
    const tunnel = Math.min(1, bv * 0.88 + accelRim * accelRim * 0.34);
    const ignPulse = (this.boostIgnitionPulse || 0) * SF_PREFS.flash;
    if (flightInput && (tunnel > 0.05 || ignPulse > 0.03)) {
      ctx.save();
      const rIn = Math.min(width, height) * (0.43 - tunnel * 0.04);
      const rOut = Math.max(width, height) * 0.78;
      // Sleek cool-blue peripheral rim glow (keeps central 80%+ crystal clear)
      const rimAmt = Math.min(1, tunnel + ignPulse * 0.35);
      const radG = ctx.createRadialGradient(cx, cy, rIn, cx, cy, rOut);
      radG.addColorStop(0, 'rgba(0,0,0,0)');
      radG.addColorStop(0.68, `rgba(26, 126, 224, ${(0.024 * rimAmt).toFixed(3)})`);
      radG.addColorStop(0.9, `rgba(68, 182, 255, ${(0.068 * rimAmt).toFixed(3)})`);
      radG.addColorStop(1, `rgba(145, 224, 255, ${(0.118 * rimAmt + 0.035 * ignPulse).toFixed(3)})`);
      ctx.fillStyle = radG;
      ctx.fillRect(0, 0, width, height);

      // Subtle chromatic speed-edge shimmer only when hard-accelerating or boosting
      if (tunnel > 0.16) {
        const chrom = Math.min(1, (tunnel - 0.16) / 0.84);
        const shift = (3.5 + chrom * 5.5) * uiScale;
        ctx.globalCompositeOperation = 'lighter';
        const cyanG = ctx.createRadialGradient(cx - shift, cy, rIn * 1.04, cx - shift, cy, rOut * 1.02);
        cyanG.addColorStop(0, 'rgba(0,0,0,0)');
        cyanG.addColorStop(0.82, 'rgba(0,0,0,0)');
        cyanG.addColorStop(1, `rgba(72, 232, 255, ${(0.048 * chrom).toFixed(3)})`);
        ctx.fillStyle = cyanG;
        ctx.fillRect(0, 0, width, height);

        const violetG = ctx.createRadialGradient(cx + shift, cy, rIn * 1.04, cx + shift, cy, rOut * 1.02);
        violetG.addColorStop(0, 'rgba(0,0,0,0)');
        violetG.addColorStop(0.82, 'rgba(0,0,0,0)');
        violetG.addColorStop(1, `rgba(110, 125, 255, ${(0.034 * chrom).toFixed(3)})`);
        ctx.fillStyle = violetG;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();
    }

    // 0b. Hit flash & low-hull danger edge vignette + directional damage indicator arcs
    const nowDmg = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const hitAge = nowDmg - (this.lastDamageFlashAt || 0);
    const hullFrac = fighter && fighter.maxHealth > 0 ? Math.max(0, Math.min(1, (fighter.health || 0) / fighter.maxHealth)) : 1;
    const hitPulse = hitAge >= 0 && hitAge < 360 ? (1 - hitAge / 360) * SF_PREFS.flash : 0;
    const lowHullPulse = hullFrac < 0.35 ? (0.35 - hullFrac) * 1.4 * (0.55 + 0.45 * SF_PREFS.flash * Math.sin(nowDmg * 0.008)) : 0;
    const edgeIntensity = Math.min(0.65, Math.max(hitPulse * 0.42, lowHullPulse));
    if (edgeIntensity > 0.02) {
      ctx.save();
      const dmgCol = hitPulse > lowHullPulse && this.lastDamageWasShield ? '65, 195, 255' : '255, 48, 36';
      const dg = ctx.createRadialGradient(cx, cy, Math.min(width, height) * 0.34, cx, cy, Math.max(width, height) * 0.72);
      dg.addColorStop(0, 'rgba(0,0,0,0)');
      dg.addColorStop(0.75, `rgba(${dmgCol}, ${(edgeIntensity * 0.25).toFixed(3)})`);
      dg.addColorStop(1, `rgba(${dmgCol}, ${edgeIntensity.toFixed(3)})`);
      ctx.fillStyle = dg;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
    const ionNote =
      fighter &&
      world?.starfighterMode &&
      !inHyperspace &&
      drawIonView(ctx, fighter, { width, height, scale: uiScale, cockpit: cockpitBlend, label: !hideHud, font: FONT_UI });
    if (state.heroThreat && !inHyperspace) drawHeroThreat(ctx, state.heroThreat, { width, height, scale: uiScale, now: world.time, label: !hideHud, floor: plaque ? plaque.top + plaque.high + 3 * uiScale : 0, high: !!state.incomingMissile && (!!state.zEdge || (state.oobTimer || 0) > 0), font: FONT_UI });
    if (!hideHud && camera && this.damageHits.length) {
      this.damageHits = this.damageHits.filter(h => h.until > nowDmg);
      const rIn = 48 * uiScale;
      const rOut = 64 * uiScale;
      for (const h of this.damageHits) {
        const a = Math.min(1, (h.until - nowDmg) / 480);
        _proj.set(h.x, h.y, h.z || 0).applyMatrix4(camera.matrixWorldInverse);
        const sx = _proj.x,
          sy = -_proj.y;
        const ang = Math.hypot(sx, sy) > 1e-3 ? Math.atan2(sy, sx) : Math.PI * 0.5;
        // Distinct tapered radial impact wedge (visually unmistakable vs targeting chevrons)
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ang);
        const colCore = h.shield ? `rgba(170, 240, 255, ${(0.95 * a).toFixed(2)})` : `rgba(255, 110, 72, ${(0.98 * a).toFixed(2)})`;
        const colGlow = h.shield ? `rgba(50, 185, 255, ${(0.45 * a).toFixed(2)})` : `rgba(255, 38, 28, ${(0.52 * a).toFixed(2)})`;
        ctx.fillStyle = colGlow;
        ctx.beginPath();
        ctx.moveTo(rOut + 6 * uiScale, 0);
        ctx.lineTo(rIn - 2 * uiScale, -16 * uiScale);
        ctx.lineTo(rIn + 4 * uiScale, 0);
        ctx.lineTo(rIn - 2 * uiScale, 16 * uiScale);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = colCore;
        ctx.beginPath();
        ctx.moveTo(rOut + 2 * uiScale, 0);
        ctx.lineTo(rIn + 2 * uiScale, -9 * uiScale);
        ctx.lineTo(rIn + 6 * uiScale, 0);
        ctx.lineTo(rIn + 2 * uiScale, 9 * uiScale);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // 0c. 3rd-Person Nose-Aligned Convergence Crosshair (eliminates parallax offset while banking/diving); not on the
    // hull camera, whose view is the nose's own (the reticle is the aim)
    if (!hideHud && cockpitBlend < 0.5 && hullBlend < 0.5 && fighter && camera) {
      const ch = Math.cos(fighter.heading || 0),
        sh = Math.sin(fighter.heading || 0),
        cp = Math.cos(fighter.pitch || 0),
        sp = Math.sin(fighter.pitch || 0);
      const aimPt = projectPoint(
        camera,
        fighter.x + ch * cp * 600,
        fighter.y + sh * cp * 600,
        (fighter.z || 0) + sp * 600,
        width,
        height
      );
      if (aimPt && Math.hypot(aimPt.x - cx, aimPt.y - cy) > 4) {
        const r = 10 * uiScale;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(aimPt.x - r, aimPt.y);
        ctx.lineTo(aimPt.x - r * 0.4, aimPt.y);
        ctx.moveTo(aimPt.x + r * 0.4, aimPt.y);
        ctx.lineTo(aimPt.x + r, aimPt.y);
        ctx.moveTo(aimPt.x, aimPt.y - r);
        ctx.lineTo(aimPt.x, aimPt.y - r * 0.4);
        ctx.moveTo(aimPt.x, aimPt.y + r * 0.4);
        ctx.lineTo(aimPt.x, aimPt.y + r);
        edged(ctx, 'rgba(130, 225, 255, 0.9)', 1.4);
        ctx.fillStyle = '#f2c96b';
        ctx.beginPath();
        ctx.arc(aimPt.x, aimPt.y, 1.8 * uiScale, 0, Math.PI * 2);
        edged(ctx, 'rgba(0, 0, 0, 0.6)', 1);
        ctx.fill();
        ctx.restore();
      }
    }

    // The hull camera looks down a little to show the hull, so there the reticle sits where the guns aim: on the aim spot
    // 2000 units along the nose (ui.js D.spot), not at the middle of the screen. So does a cinematic camera's, which is
    // hidden while that spot is out of its view.
    {
      if (!this.reticleEl?.isConnected) this.reticleEl = document.querySelector('.chase-reticle');
      const ret = this.reticleEl;
      this.aimAt = { x: cx, y: cy };
      if (ret) {
        let tf = '',
          off = !!showControls; // (not over the list of controls)
        const cine = !!flightInput?.cameraMode?.startsWith('cine');
        if ((hullBlend >= 0.5 || cine) && fighter && camera) {
          const cp = Math.cos(fighter.pitch || 0),
            vw = window.innerWidth,
            vh = window.innerHeight,
            p = projectPoint(
              camera,
              fighter.x + Math.cos(fighter.heading || 0) * cp * 2000,
              fighter.y + Math.sin(fighter.heading || 0) * cp * 2000,
              (fighter.z || 0) + Math.sin(fighter.pitch || 0) * 2000,
              vw,
              vh
            );
          if (p) this.aimAt = { x: (p.x / vw) * width, y: (p.y / vh) * height };
          if (p) tf = `translate(${(p.x - vw / 2).toFixed(1)}px, ${(p.y - vh / 2).toFixed(1)}px)`;
          off ||= cine && (!p || p.x < 0 || p.y < 0 || p.x > vw || p.y > vh);
        }
        if (ret.style.transform !== tf) ret.style.transform = tf;
        if (ret.style.visibility !== (off ? 'hidden' : '')) ret.style.visibility = off ? 'hidden' : '';
      }
    }

    // 1. Virtual joystick ring (auto-hidden when actively steering via Xbox Gamepad or HUD hidden)
    ctx.save();
    if (!hideHud) {
      const usingPad = !!(
        flightInput &&
        (flightInput.usingGamepad ||
          (flightInput.padConnected && (Math.abs(flightInput.padYaw) > 0.01 || Math.abs(flightInput.padPitch) > 0.01)))
      );
      if (!usingPad) {
        const ringR = 40 * uiScale;
        // (a faint dark line just outside it, for snow: under it, it would take the ring away over dark ground)
        for (const [r, color] of [[ringR + 1.5, 'rgba(0, 0, 0, 0.16)'], [ringR, 'rgba(120, 212, 255, 0.26)']]) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(cx, cy, r, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (flightInput) {
          const jx = cx + flightInput.joyX * ringR;
          const jy = cy + flightInput.joyY * ringR;
          ctx.fillStyle = 'rgba(130, 225, 255, 0.88)';
          ctx.beginPath();
          ctx.arc(jx, jy, 3 * uiScale, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.fill();
        }
      }
    }

    // The cockpit's notes under the reticle, one under another: the ion warning (sfion.js), then the guns', then the plates of
    // the craft's state. Gives the top of the next one, `high` tall and no nearer the reticle than `from`.
    let noted = ionNote && !hideHud ? 98 : 0;
    const pitNote = (high, from) => {
      if (cockpitBlend < 0.5) return cy + from * uiScale;
      const top = Math.max(from, noted);
      noted = top + high + 4;
      return cy + top * uiScale;
    };

    // The heat of the guns, left of the reticle (sfheat.js): shown while there is any, and red while they cannot fire.
    if (!hideHud && !inHyperspace && fighter && (state.heat || 0) > 0.02) {
      const heatR = 48 * uiScale,
        from = Math.PI * 0.75,
        span = Math.PI * 0.5,
        color = state.gunsLocked ? '#ff5a47' : state.heat >= HEAT.warn ? '#ff9f1c' : '#f2c96b';
      ctx.lineWidth = 3.4 * uiScale;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.arc(cx, cy, heatR, from, from + span);
      ctx.stroke();
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(cx, cy, heatR, from, from + span * Math.min(1, state.heat));
      ctx.stroke();
      if (state.gunsLocked) {
        const y = pitNote(14, 70) + 12 * uiScale;
        ctx.textAlign = 'center';
        ctx.font = `bold ${Math.round(10.5 * uiScale)}px ${FONT_UI}`;
        // (on a dark plate: a craft's nose may be as red)
        const wide = ctx.measureText('BLASTERS OVERHEATED').width + 14 * uiScale;
        darkPlate(ctx, cx - wide / 2, y - 11 * uiScale, wide, 15 * uiScale);
        ctx.fillStyle = color;
        ctx.fillText('BLASTERS OVERHEATED', cx, y);
        ctx.textAlign = 'left';
      }
    }

    // The alternate fire's charge, right of the reticle, opposite the heat (ui.js chargeAlt): filling from below while
    // it is held, gold once full.
    if (!hideHud && !inHyperspace && fighter && state.altCharge != null) {
      const r = 48 * uiScale,
        from = Math.PI * 0.25,
        span = Math.PI * 0.5;
      ctx.lineWidth = 3.4 * uiScale;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, from - span, from);
      ctx.stroke();
      ctx.strokeStyle = state.altCharge >= 1 ? '#ffd86b' : '#6bd6ff';
      ctx.beginPath();
      ctx.arc(cx, cy, r, from - span * state.altCharge, from);
      ctx.stroke();
    }

    const markWords = [], // where the objectives' words are this frame
      arrows = [], // and the arrows round the view
      foes = []; // and the enemies' diamonds
    if (ionNote?.w) markWords.push(ionNote);
    // The craft's own shields and hull under the reticle (not in Hardcore, sfhardcore.js; the cockpit has them on its dash)
    // (`ownBars`: where they are, while they are shown: no mark's words are drawn over them)
    const ownBars =
      !hideHud && !inHyperspace && fighter && world?.starfighterMode && !state.hardcore && cockpitBlend < 0.5 &&
      drawHealthTicks(ctx, (this.healthTicks ||= {}), fighter, { cx, cy, scale: uiScale, now: nowDmg });

    // 1a. Paused badge (top-center): Native EaW olive-gold beveled command plaque
    const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (paused && !hideHud) {
      const bw = 224 * uiScale;
      const bh = 32 * uiScale;
      const bx = cx - bw * 0.5;
      const by = 22 * uiScale;
      chamferPath(ctx, bx, by, bw, bh, 6 * uiScale);
      const pg = ctx.createLinearGradient(0, by, 0, by + bh);
      pg.addColorStop(0, 'rgba(58, 48, 18, 0.96)');
      pg.addColorStop(0.45, 'rgba(22, 19, 10, 0.96)');
      pg.addColorStop(1, 'rgba(34, 28, 12, 0.96)');
      ctx.fillStyle = pg;
      ctx.fill();
      ctx.strokeStyle = '#d8ba56';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.font = `bold ${Math.round(13.5 * uiScale)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#000';
      ctx.fillText('PAUSED', cx + 1, by + bh * 0.68 + 1);
      ctx.fillStyle = '#ffe58a';
      ctx.fillText('PAUSED', cx, by + bh * 0.68);
      ctx.textAlign = 'left';
    } else if (!hideHud) {
      // (i) INCOMING MISSILE / TORPEDO: Upper-central FOV right above reticle (crimson diamond hazard + double-chevron radar pointer)
      if (state.incomingMissile) {
        const m = state.incomingMissile;
        const urgent = m.dist < 380;
        // (its edge and its marks pulse; its words and plate stay)
        const pulse = 0.7 + 0.3 * Math.sin(nowMs * (urgent ? 0.03 : 0.018));
        ctx.font = `bold ${Math.round(11.5 * uiScale)}px ${FONT_MONO}`;
        const bw = missileWide;
        const bh = 26 * uiScale;
        const bx = cx - bw * 0.5;
        const by = Math.max(58 * uiScale, cy - 118 * uiScale);
        chamferPath(ctx, bx, by, bw, bh, 6 * uiScale);
        ctx.fillStyle = 'rgba(58, 6, 8, 0.9)';
        ctx.fill();
        ctx.strokeStyle = `rgba(${foeRGB()}, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 1.8;
        ctx.stroke();
        // Distinct diamond hazard glyph on left
        const dx0 = bx + 16 * uiScale,
          dy0 = by + bh * 0.5,
          dr = 6.5 * uiScale;
        ctx.fillStyle = `rgba(255, 200, 70, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(dx0, dy0 - dr);
        ctx.lineTo(dx0 + dr, dy0);
        ctx.lineTo(dx0, dy0 + dr);
        ctx.lineTo(dx0 - dr, dy0);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#ffe4be';
        ctx.fillText(missileText, bx + 30 * uiScale, by + bh * 0.68);

        // Pulsing double-chevron missile radar pointer on outer central ring (r = 104)
        if (camera) {
          _proj.set(m.x, m.y, m.z || 0).applyMatrix4(camera.matrixWorldInverse);
          let sx = _proj.x,
            sy = -_proj.y;
          const len = Math.hypot(sx, sy);
          if (len < 1e-3) {
            sx = 0;
            sy = 1;
          } else {
            sx /= len;
            sy /= len;
          }
          let ringR = 104 * uiScale;
          // (beyond the warning's own plate where it would lie on it)
          while (ringR < 190 * uiScale && onWarning(cx + sx * ringR, cy + sy * ringR, 12 * uiScale)) ringR += 3 * uiScale;
          const mx = cx + sx * ringR;
          const my = cy + sy * ringR;
          const ang = Math.atan2(sy, sx);
          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(ang);
          for (const off of [0, -7 * uiScale]) {
            ctx.beginPath();
            ctx.moveTo(off - 5 * uiScale, -7 * uiScale);
            ctx.lineTo(off + 4 * uiScale, 0);
            ctx.lineTo(off - 5 * uiScale, 7 * uiScale);
            edged(ctx, `rgba(${foeRGB()}, ${pulse.toFixed(2)})`, 2.2 * uiScale);
          }
          ctx.restore();
        }
      }

      // Kill feed: small, beside the reticle, fading out (kills bright, assists dim)
      if (!inHyperspace && state.sfFeed?.length) {
        ctx.save();
        ctx.textAlign = 'left';
        ctx.font = `bold ${Math.round(9.5 * uiScale)}px ${FONT_MONO}`;
        state.sfFeed.forEach((n, i) => {
          const age = nowMs - n.at;
          const a = Math.min(1, age / 120) * Math.min(1, (n.until - nowMs) / 600);
          if (a <= 0) return;
          const x = cx + 54 * uiScale,
            y = cy + (30 + i * 13) * uiScale;
          ctx.fillStyle = n.assist ? `rgba(160, 190, 205, ${(0.8 * a).toFixed(2)})` : `rgba(236, 248, 255, ${a.toFixed(2)})`;
          outlined(ctx, n.text, x, y, uiScale, 0.8 * a);
        });
        ctx.restore();
      }

      // (ii) An enemy on the tail: a mark on that side of the reticle, with words the first time in a battle
      if (threatOnSix && camera) {
        if (this.tailWorld !== world) {
          this.tailWorld = world;
          this.tailMemo = {};
        }
        _proj.set(threatOnSix.x, threatOnSix.y, threatOnSix.z).applyMatrix4(camera.matrixWorldInverse);
        const tail = drawTailMark(ctx, this.tailMemo, threatOnSix, _proj, { cx, cy, scale: uiScale, now: nowMs, font: FONT_UI, clear: !state.incomingMissile && !state.zEdge && !((state.oobTimer || 0) > 0), pip: this.smoothLeadX == null ? null : { x: this.smoothLeadX, y: this.smoothLeadY } });
        if (tail) arrows.push(tail);
      }

      // The top or bottom of the battle reached: a brief amber note where the out-of-bounds countdown would be.
      if (state.zEdge && !((state.oobTimer || 0) > 0)) {
        const bw = 300 * uiScale,
          bh = 30 * uiScale,
          bx = cx - bw * 0.5,
          by = cy - (state.incomingMissile ? 156 : 118) * uiScale; // (above an incoming missile's warning)
        ctx.save();
        ctx.fillStyle = 'rgba(70, 44, 6, 0.78)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = 'rgba(255, 196, 92, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffe9c2';
        drawFit(ctx, state.zEdge === 'ceiling' ? 'BATTLE CEILING' : 'BATTLE FLOOR', cx, by + bh * 0.68, bw - 20 * uiScale, 12.5 * uiScale, FONT_MONO);
        ctx.restore();
      }

      // (iv) OUT-OF-BOUNDS COUNTDOWN: Replaces hard invisible map-edge wall with 8s return timer
      if ((state.oobTimer || 0) > 0) {
        const pulse = 0.68 + 0.32 * Math.sin(nowMs * 0.02);
        const bw = 340 * uiScale;
        const bh = 38 * uiScale;
        const bx = cx - bw * 0.5;
        const by = cy - (state.incomingMissile ? 164 : 118) * uiScale;
        ctx.save();
        ctx.fillStyle = 'rgba(110, 12, 12, 0.9)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = `rgba(255, 88, 72, ${pulse.toFixed(2)})`;
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fff3e8';
        drawFit(ctx, `LEAVING BATTLEFIELD · ${seconds(state.oobTimer)}`, cx, by + bh * 0.66, bw - 20 * uiScale, 13.5 * uiScale, FONT_MONO);
        // An arrow round the reticle points the way back: toward the nearest point well inside the battlefield's edge,
        // at the craft's own height. (Straight behind, it points down: turn either way.)
        if (camera && fighter && world?.min && world?.max) {
          const inset = 800,
            hx = Math.max(world.min.x + inset, Math.min(world.max.x - inset, fighter.x)),
            hy = Math.max(world.min.y + inset, Math.min(world.max.y - inset, fighter.y));
          _proj.set(hx, hy, fighter.z || 0).applyMatrix4(camera.matrixWorldInverse);
          let sx = _proj.x,
            sy = -_proj.y;
          const len = Math.hypot(sx, sy);
          if (len < 1e-3 || (_proj.z < 0 && len < -_proj.z * 0.08)) {
            // ahead and near the middle of the view: the arrow points up, straight on
            sx = 0;
            sy = _proj.z < 0 ? -1 : 1;
          } else {
            sx /= len;
            sy /= len;
          }
          const ringR = 132 * uiScale;
          ctx.save();
          ctx.translate(cx + sx * ringR, cy + sy * ringR);
          ctx.rotate(Math.atan2(sy, sx));
          ctx.fillStyle = `rgba(255, 120, 90, ${pulse.toFixed(2)})`;
          ctx.strokeStyle = 'rgba(40, 4, 4, 0.9)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(14 * uiScale, 0);
          ctx.lineTo(-8 * uiScale, -11 * uiScale);
          ctx.lineTo(-3 * uiScale, 0);
          ctx.lineTo(-8 * uiScale, 11 * uiScale);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      // (v-b) INTENSE STAR WARS HYPERSPACE TUNNEL -> RADIAL REALSPACE REVERSION PEEL-AWAY
      if ((state.hyperExitFrac || 0) > 0.01) {
        const hf = Math.min(1, state.hyperExitFrac);
        // hf in [0.65..1.0] = deep inside hyperspace tunnel; hf in [0..0.65] = radially flowing away into realspace.
        const inTunnel = hf >= 0.65;
        const exitT = inTunnel ? 0 : 1 - hf / 0.65; // 0 = full tunnel, 1 = fully cleared into realspace
        const exitEase = exitT * exitT;
        const tAnim = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.0042;
        const maxR = Math.hypot(width, height) * 0.68;
        const wash = 0.4 + 0.6 * SF_PREFS.flash;
        const clearR = maxR * exitEase * 1.05; // Radial iris clearing outward from center into realspace.

        ctx.save();
        // 1. Intense hyperspace cobalt-cyan tunnel wash (radially peels outward from center on reversion)
        const grad = ctx.createRadialGradient(cx, cy, Math.max(4, clearR * 0.72), cx, cy, maxR * 1.15);
        if (inTunnel) {
          const pulse = wash * (0.88 + 0.12 * Math.sin(tAnim * 4.5));
          grad.addColorStop(0, `rgba(230, 250, 255, ${(0.52 * pulse).toFixed(3)})`);
          grad.addColorStop(0.28, `rgba(110, 215, 255, ${(0.44 * pulse).toFixed(3)})`);
          grad.addColorStop(0.68, `rgba(32, 128, 255, ${(0.56 * pulse).toFixed(3)})`);
          grad.addColorStop(1, `rgba(12, 58, 175, ${(0.68 * pulse).toFixed(3)})`);
        } else {
          const fade = wash * (1 - exitT);
          // Crisp reversion shockwave ring expanding outward while center clears to realspace
          grad.addColorStop(0, 'rgba(0, 0, 0, 0)');
          grad.addColorStop(0.18, `rgba(225, 248, 255, ${(0.48 * fade).toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(85, 195, 255, ${(0.42 * fade).toFixed(3)})`);
          grad.addColorStop(1, `rgba(20, 95, 230, ${(0.52 * fade).toFixed(3)})`);
        }
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);

        // 2. Dense additive streaming hyperspace star-streaks (160 rays rushing outward & flowing off-screen on exit.)
        ctx.globalCompositeOperation = 'lighter';
        const streakCount = 160;
        const intensity = inTunnel ? 1.0 : Math.max(0, 1 - exitT * 0.92);
        for (let i = 0; i < streakCount; i++) {
          const ang = i * 2.3999632 + (i % 9) * 0.031;
          const speed = 1.35 + (i % 6) * 0.32;
          const phase = (tAnim * speed + i * 0.137) % 1;
          const ease = phase * phase;
          const baseR0 = maxR * (0.03 + ease * 0.96);
          const r0 = Math.max(baseR0, clearR * (0.85 + (i % 5) * 0.08));
          if (r0 > maxR * 1.05) continue;
          const len = maxR * (0.14 + ease * 0.44) * (inTunnel ? 1.15 : 0.45 + 0.75 * intensity);
          const r1 = r0 + len;
          const alpha = Math.min(1, phase * 2.6) * (1 - Math.max(0, (phase - 0.86) / 0.14)) * intensity;
          if (alpha < 0.03) continue;
          ctx.strokeStyle =
            i % 3 === 0
              ? `rgba(245, 253, 255, ${(alpha * 0.95).toFixed(3)})`
              : i % 3 === 1
                ? `rgba(140, 230, 255, ${(alpha * 0.85).toFixed(3)})`
                : `rgba(70, 175, 255, ${(alpha * 0.72).toFixed(3)})`;
          ctx.lineWidth = (1.3 + ease * 3.2) * uiScale;
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
          ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
          ctx.stroke();
        }
        ctx.restore();
      }

      // The plates of the craft's state stand over its card, the last one lowest, so the craft and the aim stay clear; in
      // the cockpit, which has no card, they are under the reticle. Gives the plate's left edge and top.
      const overCard = cockpitBlend < 0.5;
      let plates = 0;
      const plateAt = (wide, below) =>
        overCard ? [width - 20 * uiScale - wide, height - (20 + 148 + 27 + 25 * plates++) * uiScale] : [cx - wide * 0.5, pitNote(22, below)];
      // (v-c) PROTECTED AFTER LAUNCH PILL
      if ((state.spawnProtectLeft || 0) > 0.05) {
        ctx.save();
        const spTxt = `PROTECTED · ${seconds(state.spawnProtectLeft)}`;
        ctx.font = `bold ${Math.round(10 * uiScale)}px ${FONT_MONO}`;
        const bw = ctx.measureText(spTxt).width + 22 * uiScale;
        ctx.fillStyle = 'rgba(8, 28, 44, 0.82)';
        const [px, py] = plateAt(bw, 70);
        ctx.fillRect(px, py, bw, 20 * uiScale);
        ctx.strokeStyle = 'rgba(92, 242, 255, 0.75)';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(px, py, bw, 20 * uiScale);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#8ef0ff';
        ctx.fillText(spTxt, px + bw * 0.5, py + 14 * uiScale);
        ctx.restore();
      }

      // (v-d) HERO ABILITY PILL: a Hero craft's abilities (sfheroabilities.js), each ready, on or coming back, with the key
      const heroAb = state.heroAbility;
      if (heroAb?.length && !inHyperspace) {
        ctx.save();
        const key = keyFor('FLIGHT_HERO_ABILITY', flightInput?.usingGamepad, state);
        const parts = heroAb.map(([, label, on, wait, , block]) =>
          on > 0
            ? { t: `${label} · ON ${seconds(on)}`, c: '#8ef0ff' }
            : wait > 0
              ? { t: `${label} · ${seconds(wait)}`, c: '#9db4c4' }
              : block
                ? { t: `${label} · ${block}`, c: '#ff9a7a' }
                : { t: `${label} · READY`, c: '#ffd86b' }
        );
        const text = `[${key}] ` + parts.map(p => p.t).join('   ');
        ctx.font = `bold ${Math.round(10 * uiScale)}px ${FONT_MONO}`;
        const bw = ctx.measureText(text).width + 22 * uiScale,
          [px, by] = plateAt(bw, 96); // (under the ion warning, sfion.js, and clear of the cockpit's own warnings)
        const ready = parts.some(p => p.c === '#ffd86b'),
          on = parts.some(p => p.c === '#8ef0ff');
        ctx.fillStyle = 'rgba(8, 22, 34, 0.8)';
        ctx.fillRect(px, by, bw, 20 * uiScale);
        ctx.strokeStyle = on ? 'rgba(92, 242, 255, 0.75)' : ready ? 'rgba(255, 216, 107, 0.7)' : 'rgba(157, 180, 196, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(px, by, bw, 20 * uiScale);
        ctx.textAlign = 'left';
        let x = px + 11 * uiScale;
        ctx.fillStyle = '#e4f5ff';
        ctx.fillText(`[${key}] `, x, by + 14 * uiScale);
        x += ctx.measureText(`[${key}] `).width;
        parts.forEach((p, i) => {
          ctx.fillStyle = p.c;
          const t = (i ? '   ' : '') + p.t;
          ctx.fillText(t, x, by + 14 * uiScale);
          x += ctx.measureText(t).width;
        });
        ctx.restore();
      }

      // (v) HANGAR REPAIR & RE-ARM INDICATOR
      if (state.sfRepairing) {
        ctx.save();
        const label = 'REPAIRING & REARMING';
        ctx.font = `bold ${Math.round(10.5 * uiScale)}px ${FONT_MONO}`;
        const bw = ctx.measureText(label).width + 24 * uiScale;
        ctx.fillStyle = 'rgba(8, 36, 52, 0.84)';
        const [px, py] = plateAt(bw, 70);
        ctx.fillRect(px, py, bw, 22 * uiScale);
        ctx.strokeStyle = 'rgba(92, 242, 255, 0.75)';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(px, py, bw, 22 * uiScale);
        ctx.textAlign = 'center';
        ctx.fillStyle = '#7dff9c';
        ctx.fillText(label, px + bw * 0.5, py + 15 * uiScale);
        ctx.restore();
      }

      // (vi) The mode's bar at the top (sftopbar.js)
      let topBar = null;
      if (state.sfMode) {
        const sf = state.sfMode;
        ctx.save();
        // (drawn into its layer only when its words, bars or size change: once a second for the clock)
        const under = state.sfReward?.text || sf.activeEvent || sf.timeLead || '',
          L = (this.barLayer ||= new HudLayer()),
          [lx, ly, lw, lh] = pixelRect(0, 0, width, 130 * uiScale, dpr, pw, ph),
          lc = L.begin(`${topBarKey(sf, under)}|${width}|${uiScale}|${this.fontGen}`, lx, ly, lw, lh, dpr);
        // (Free Flight has no sides, clock or orders to show there)
        if (lc) L.out = sf.kind === 'free_flight' ? null : drawTopBar(lc, sf, { cx, width, scale: uiScale, fontUi: FONT_UI, fontNum: FONT_MONO, under });
        L.paint(ctx);
        topBar = L.out;
        // (the page's messages, chat among them, go just under it)
        const below = Math.round((topBar?.bottom ?? 8 * uiScale) + 6 * uiScale);
        if (below !== this.messagesTop && typeof document !== 'undefined') document.body.style.setProperty('--sf-messages-top', (this.messagesTop = below) + 'px');

        // 3D Objective Waypoints (suppressed until hyperspace reversion completes)
        // (nor through the cloud a pilot comes in through over land: they come up as it opens)
        const sight = fighter?.hyper?.fly ? arrivalSight(fighter, fighter.world.time) : null,
          open = sight ? (sight.held ? 0 : Math.max(0, 1 - 1.5 * sight.cloud)) : 1;
        if (!inHyperspace && open > 0 && camera && sf.objectives?.length) {
          ctx.globalAlpha = open;
          ctx.font = `bold ${Math.round(9 * uiScale)}px ${FONT_MONO}`;
          ctx.textAlign = 'center';
          const atEdge = [],
            words = [missileBox, ownBars].filter(Boolean);
          // (over a ship's own hull, bright or red, its marks' words are on a dark plate)
          const wordPlate = (x, y, wide) => darkPlate(ctx, x - wide / 2 - 4 * uiScale, y - 9 * uiScale, wide + 8 * uiScale, 12 * uiScale);
          let nearest = false; // (whether the one arrow of those that share one is drawn)
          // (far off, a strike's bombers are a few pixels apart: each keeps its box, only the nearest its words)
          const onWords = [], // (the words of the marks on the screen, and of the arrows: nearer ones move farther ones)
            offWords = [];
          const free = (x, y, w, h, box) => !words.some(o => meet(o, { x, y, w, h })) && !!words.push({ x, y, w, h }) && !!onWords.push({ x, y, w, h, box });
          const near = sf.objectives.map(obj => ({ obj, d: Math.round(Math.hypot(obj.x - fighter.x, obj.y - fighter.y, (obj.z || 0) - (fighter.z || 0))) })).sort((a, b) => a.d - b.d);
          // (the small marks' boxes, which no other mark's words may lie on, and the groups that have their one label)
          for (const o of near) o.p = projectPoint(camera, o.obj.x, o.obj.y, o.obj.z || 0, width, height);
          const boxOf = p => ({ x: p.x - 7 * uiScale, y: p.y - 7 * uiScale, w: 14 * uiScale, h: 14 * uiScale }),
            boxes = near.filter(o => o.p && !o.obj.big).map(o => boxOf(o.p)),
            told = [];
          for (const { obj, d, p } of near) {
            const top = (topBar?.bottom ?? 0) + 24 * uiScale,
              key = sf.objectives.indexOf(obj),
              // (`others`: the nearer words these must be clear of)
              clearing = others => r => {
                // (nor under the screen's foot, nor on a cockpit's screens)
                const c = clearOf(r, others, this.cleared.get(key), top, y => y + r.h <= height - 4 && !(overPanel && [r.x, r.x + r.w / 2, r.x + r.w].some(x => overPanel(x, y) || overPanel(x, y + r.h))));
                this.cleared[c.side ? 'set' : 'delete'](key, c.side);
                return c.y;
              };
            if (!p || p.x < 24 || p.x > width - 24 || p.y < top || p.y > height - 24 || overPanel?.(p.x, p.y)) {
              const one = obj.edge === 'nearest';
              if (obj.edge && !(one && nearest)) {
                const words = drawEdgeMark(ctx, camera, obj, d, width, height, top, uiScale, underEdge, atEdge, plaque, arrows, clearing(onWords));
                markWords.push(words);
                offWords.push(words);
              }
              nearest ||= one;
              continue;
            }
            ctx.strokeStyle = sideColour(obj.color) || '#ffd87a';
            ctx.fillStyle = sideColour(obj.color) || '#ffd87a';
            if (obj.big) {
              // (not under it over a cockpit's screens)
              const under = (wide, t, bottom) => {
                  const on = !overPanel?.(p.x, bottom + 30 * uiScale) && wordsUnder(this.aimAt, p.x, t, wide, uiScale, this.under.has(key));
                  this.under[on ? 'add' : 'delete'](key);
                  return on;
                };
              drawBigMark(ctx, p, obj, d, uiScale, markSize(camera, obj.half, d, height, uiScale), free, words, width, height, under, clearing(offWords));
              continue;
            }
            const said = `${obj.label} ${d}m`;
            if (behindPlaque(p.x, p.y, 7 * uiScale)) {
              // (behind the plaque: its words just under that, with a point up to where it is)
              const wide = ctx.measureText(said).width,
                at = plaque.top + plaque.high + 8 * uiScale;
              if (!free(p.x - wide / 2, at, wide, 20 * uiScale)) continue;
              ctx.beginPath();
              ctx.moveTo(p.x - 5 * uiScale, at + 6 * uiScale);
              ctx.lineTo(p.x, at);
              ctx.lineTo(p.x + 5 * uiScale, at + 6 * uiScale);
              ctx.fill();
              wordPlate(p.x, at + 17 * uiScale, wide);
              ctx.fillText(said, p.x, at + 17 * uiScale);
              continue;
            }
            ctx.lineWidth = 1.4;
            // (its box does not run through the words of a nearer one)
            const box = boxOf(p);
            ctx.save();
            keepOut(ctx, width, height, words.filter(o => meet(o, box)));
            ctx.strokeRect(p.x - 6 * uiScale, p.y - 6 * uiScale, 12 * uiScale, 12 * uiScale);
            ctx.restore();
            // (bombers of one strike that fly close together: the nearest one's label is for all)
            if (obj.group !== undefined) {
              if (told.some(o => o.group === obj.group && Math.hypot(o.x - p.x, o.y - p.y) < GROUP_NEAR * uiScale)) continue;
              told.push({ group: obj.group, x: p.x, y: p.y });
            }
            // (above a craft that is near, not across it)
            const wide = ctx.measureText(said).width,
              above = p.y - Math.min(60, 10 + 7000 / Math.max(d, 1)) * uiScale,
              // (or under it, where they would be behind the plaque)
              y = plaque && above > plaque.top - 2 * uiScale && above - 9 * uiScale < plaque.top + plaque.high && p.x + wide / 2 > plaque.left && p.x - wide / 2 < plaque.right ? p.y + 18 * uiScale : above,
              plate = at => ({ x: p.x - wide / 2 - 4 * uiScale, y: at - 9 * uiScale, w: wide + 8 * uiScale, h: 12 * uiScale }),
              open = at => !boxes.some(o => meet(o, plate(at))),
              // (under it, or a line higher, where another mark's box is in the way)
              at = [y, p.y + 20 * uiScale, y - 14 * uiScale].find(open) ?? y,
              r = plate(at),
              x = keptOn(p.x, r.w, width);
            r.x = x - r.w / 2;
            r.y = clearing(offWords)(r);
            if (r.y !== null && free(r.x, r.y, r.w, r.h, box)) {
              wordPlate(x, r.y + 9 * uiScale, wide);
              ctx.fillText(said, x, r.y + 9 * uiScale);
            }
          }
          markWords.push(...words);
          arrows.push(...atEdge);
          ctx.globalAlpha = 1;
        }

        // Hyperspace Cutscene / Phase Transition Banner (EaW beveled command plaque)
        if (state.sfBanner) {
          drawPlaque(ctx, state.sfBanner, cx, bannerWide, Math.max(height * 0.2, (topBar?.bottom ?? 0) + 10 * uiScale), uiScale);
        }
        ctx.restore();
      }

      // The plates at the top left keep clear of the bar: beside it, or under it in a window too narrow for both.
      const plateW = 190 * uiScale,
        beside = !topBar || topBar.left - 34 * uiScale >= plateW,
        plateMax = beside && topBar ? topBar.left - 34 * uiScale : width * 0.5 - 22 * uiScale,
        plateTop = beside ? 24 * uiScale : topBar.bottom + 8 * uiScale;
      // (iii) HOSTILE CONTACT SPOTTED: EaW obsidian/brass tactical feed in top-left
      if (!inHyperspace && state.spottedHostile) {
        this.spotName = state.spottedHostile;
        this.spotUntil = nowMs + 2800;
      }
      if (!inHyperspace && this.spotUntil > nowMs && this.spotName) {
        const sAlpha = Math.min(1, (this.spotUntil - nowMs) / 450);
        const label = `CONTACT · ${this.spotName}`;
        ctx.save();
        ctx.textAlign = 'left';
        const text = fitText(ctx, label, plateMax - 26 * uiScale, 10.5 * uiScale, FONT_UI);
        const bw = Math.max(Math.min(plateW, plateMax), ctx.measureText(text).width + 26 * uiScale);
        const bh = 23 * uiScale;
        const bx = 22 * uiScale;
        const by = plateTop;
        ctx.globalAlpha = sAlpha;
        ctx.fillStyle = 'rgba(12, 11, 8, 0.88)';
        ctx.fillRect(bx, by, bw, bh);
        ctx.fillStyle = '#d8ba56';
        ctx.fillRect(bx, by, 3 * uiScale, bh);
        ctx.strokeStyle = '#8f7930';
        ctx.lineWidth = 1.1;
        ctx.strokeRect(bx, by, bw, bh);
        ctx.fillStyle = '#f2e0a8';
        ctx.fillText(text, bx + 11 * uiScale, by + bh * 0.7);
        ctx.restore();
      }
      // News of the battle, in the same plates under the contact's
      if (!inHyperspace && state.sfNews?.length) {
        ctx.save();
        ctx.textAlign = 'left';
        state.sfNews.forEach((n, i) => {
          const text = fitText(ctx, n.text, plateMax - 26 * uiScale, 10.5 * uiScale, FONT_UI);
          const bw = Math.max(Math.min(plateW, plateMax), ctx.measureText(text).width + 26 * uiScale);
          const bh = 23 * uiScale;
          const bx = 22 * uiScale;
          const by = plateTop + (28 + i * 28) * uiScale;
          ctx.globalAlpha = Math.min(1, (n.until - nowMs) / 450);
          ctx.fillStyle = 'rgba(12, 11, 8, 0.88)';
          ctx.fillRect(bx, by, bw, bh);
          ctx.fillStyle = '#5cf2ff';
          ctx.fillRect(bx, by, 3 * uiScale, bh);
          ctx.strokeStyle = '#8f7930';
          ctx.lineWidth = 1.1;
          ctx.strokeRect(bx, by, bw, bh);
          ctx.fillStyle = '#f2e0a8';
          ctx.fillText(text, bx + 11 * uiScale, by + bh * 0.7);
        });
        ctx.restore();
      }
    }

    // The word LOCKED on a dark plate: over its ring, or under it where it would be on the pilot's own bars, a missile's
    // warning or an objective's words. Where neither is clear, the ring alone says it.
    let lockedAt = null;
    const sayLocked = (x, above, under, word = 'LOCKED', color = sideColour('#ff4b3e')) => {
      const wide = ctx.measureText(word).width + 8 * uiScale,
        clear = y => {
          const at = { x: x - wide / 2, y: y - 10 * uiScale, w: wide, h: 13 * uiScale };
          return ![missileBox, ownBars, ...markWords].some(o => o && meet(o, at)) && !overPanel?.(x, y);
        },
        y = clear(above) ? above : clear(under) ? under : null;
      if (y === null) return;
      ctx.textAlign = 'center';
      ctx.fillStyle = color;
      lockedAt = { x: x - wide / 2, y: y - 10 * uiScale, w: wide, h: 13 * uiScale };
      darkPlate(ctx, lockedAt.x, lockedAt.y, lockedAt.w, lockedAt.h);
      ctx.fillText(word, x, y);
      ctx.textAlign = 'left';
    };

    // 1c. Subtle 3D IFF Hostile Contact Diamonds so enemy squadrons never blend into the starfield
    if (!hideSensors && fighter && camera && world?.units) {
      const myTeam = fighter.player?.team;
      const maxRange2 = 2600 * 2600;
      ctx.save();
      ctx.font = `bold ${Math.round(9.5 * uiScale)}px ${FONT_MONO}`;
      const units = world.units,
        ranges = [],
        at = shownAt(world),
        near2 = (2600 + AT_SLACK) ** 2;
      for (let i = 0; i < units.length; i++) {
        // (how far off first: most of a big battle's units are out of range, and where each is shown is read side by side)
        if (at !== null) {
          const ax = at[3 * i] - fighter.x,
            ay = at[3 * i + 1] - fighter.y,
            az = at[3 * i + 2] - (fighter.z || 0);
          if (!(ax * ax + ay * ay + az * az <= near2)) continue;
        }
        const u = units[i];
        const dx = u.x - fighter.x,
          dy = u.y - fighter.y,
          dz = (u.z || 0) - (fighter.z || 0);
        const d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > maxRange2 || d2 < 25) continue;
        if (u.dead || u === fighter || u === target || u.sfInvincible || u.sfSetPiece || u.player?.id < 0 || u.player?.team === myTeam || world.starfighterMode?.closedTarget?.(u) || isField(u)) continue;
        if ((world.viewerSees && !world.viewerSees(u)) || weatherHides(world, fighter, u)) continue;
        const p = projectPoint(camera, u.x, u.y, u.z || 0, width, height);
        if (!p || p.x < 24 || p.x > width - 24 || p.y < 24 || p.y > height - 24 || overBar(p.x, p.y, 9 * uiScale) || behindPlaque(p.x, p.y, 9 * uiScale) || onWarning(p.x, p.y, 7 * uiScale) || overPanel?.(p.x, p.y)) continue;
        const dist = Math.round(Math.sqrt(d2));
        const nearK = 1 - Math.min(1, dist / 2600);
        const r = (u.isFighter ? 5.5 : 7.5) * uiScale;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - r);
        ctx.lineTo(p.x + r, p.y);
        ctx.lineTo(p.x, p.y + r);
        ctx.lineTo(p.x - r, p.y);
        ctx.closePath();
        const strong = 0.38 + nearK * 0.52;
        foes.push({ x: p.x - r - 2, y: p.y - r - 2, w: 2 * r + 4, h: 2 * r + 4 });
        // (a Hero's has a second outline: whom to hunt, or keep away from)
        if (isHeroCraft(u)) {
          const o = r + 4 * uiScale;
          ctx.moveTo(p.x, p.y - o);
          ctx.lineTo(p.x + o, p.y);
          ctx.lineTo(p.x, p.y + o);
          ctx.lineTo(p.x - o, p.y);
          ctx.closePath();
        }
        edged(ctx, `rgba(${foeRGB()}, ${strong.toFixed(2)})`, u.isFighter ? 1.3 : 1.5, (strong * 0.65).toFixed(2));
        if (u.isFighter && dist < 1200 && Math.hypot(p.x - cx, p.y - cy) < 220 * uiScale) ranges.push([dist, p.x + r + 4, p.y + 3]);
      }
      // (how far off each is, the nearest first: left out where it would cover a nearer one's or the pilot's own bars)
      const said = [missileBox, ownBars].filter(Boolean);
      ctx.fillStyle = `rgba(${foeRGB(true)}, 0.95)`;
      for (const [dist, x, y] of ranges.sort((a, b) => a[0] - b[0])) {
        const text = `${dist}m`,
          at = { x: x - 2, y: y - 9 * uiScale, w: ctx.measureText(text).width + 4, h: 11 * uiScale };
        if (said.some(o => meet(o, at))) continue;
        said.push(at);
        outlined(ctx, text, x, y, uiScale);
      }
      ctx.restore();
    }

    // 1c'. Teammates' names: above the craft another person on this side flies (sfFlier). An enemy pilot's name is shown
    // only on the target pill, so no one can tell people from the AI at a glance. Kept clear of the reticle's warnings.
    if (!hideSensors && fighter && camera && world?.units) {
      const myTeam = fighter.player?.team,
        units = world.units,
        clear2 = (90 * uiScale) ** 2;
      let opened = false;
      for (let i = 0; i < units.length; i++) {
        const u = units[i];
        if (!u.sfFlier || u === fighter || u.dead || u.player?.team !== myTeam) continue;
        const dx = u.x - fighter.x,
          dy = u.y - fighter.y,
          dz = (u.z || 0) - (fighter.z || 0),
          d2 = dx * dx + dy * dy + dz * dz;
        if (d2 > NAME_RANGE * NAME_RANGE) continue;
        const p = projectPoint(camera, u.x, u.y, u.z || 0, width, height);
        if (!p || p.x < 24 || p.x > width - 24 || p.y < 40 || p.y > height - 24 || overBar(p.x, p.y, 26 * uiScale) || behindPlaque(p.x, p.y, 14 * uiScale) || onWarning(p.x, p.y, 14 * uiScale) || overPanel?.(p.x, p.y)) continue;
        if ((p.x - cx) ** 2 + (p.y - cy) ** 2 < clear2) continue;
        if (!opened) {
          ctx.save();
          ctx.font = `bold ${Math.round(10 * uiScale)}px ${FONT_MONO}`;
          ctx.textAlign = 'center';
          opened = true;
        }
        const k = 1 - Math.min(1, Math.sqrt(d2) / NAME_RANGE),
          name = String(u.sfFlier).slice(0, NAME_MOST),
          wide = ctx.measureText(name).width,
          // (a line higher, or under the craft, where an enemy's diamond would be on it and make it read as theirs)
          y = p.y + ([-14, -27, 24].find(d => !foes.some(o => meet(o, { x: p.x - wide / 2, y: p.y + (d - 9) * uiScale, w: wide, h: 11 * uiScale }))) ?? -14) * uiScale;
        ctx.fillStyle = `rgba(150, 214, 255, ${(0.7 + 0.28 * k).toFixed(2)})`;
        outlined(ctx, name, p.x, y, uiScale, 0.65 + 0.2 * k);
      }
      if (opened) ctx.restore();
    }

    // 1b. Hit-marker X ticks & Kill Confirmation Banner
    if (nowMs < this.hitUntil) {
      // (a kill's mark closes in on the reticle as it goes)
      const left = this.hitUntil - nowMs,
        alpha = Math.min(1, left / 180),
        shut = this.hitKind === 'kill' ? 0.75 + 0.45 * (left / KILL_MARK) : 1;
      const col =
        this.hitKind === 'kill'
          ? `rgba(255, 76, 56, ${alpha})`
          : this.hitKind === 'shield'
            ? `rgba(74, 216, 255, ${alpha})`
            : `rgba(255, 215, 106, ${alpha})`;
      const inner = (this.hitKind === 'kill' ? 10 : 8) * uiScale * shut;
      const outer = (this.hitKind === 'kill' ? 22 : 16) * uiScale * shut;
      ctx.strokeStyle = col;
      ctx.lineWidth = this.hitKind === 'kill' ? 2.4 : 1.8;
      ctx.beginPath();
      for (const [sx, sy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1]
      ]) {
        ctx.moveTo(cx + sx * inner, cy + sy * inner);
        ctx.lineTo(cx + sx * outer, cy + sy * outer);
      }
      ctx.stroke();
    }
    // (a Starfighter battle's kills are in the feed beside the reticle instead)
    if (nowMs < this.killUntil && !world?.starfighterMode) {
      const kAlpha = Math.min(1, (this.killUntil - nowMs) / 400);
      ctx.font = `bold ${Math.round(13 * uiScale)}px ${FONT_UI}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = `rgba(255, 104, 68, ${kAlpha})`;
      ctx.fillText(`DESTROYED · ${this.killName}`, cx, cy - 60 * uiScale);
      ctx.textAlign = 'left';
    }

    // (an enemy craft that a Hero's ability makes hard to hit: under it, or over it where that would cover the crosshair or the pilot's own bars, why the guns get no aim help. Hardcore's HUD has none)
    const spoiled = !hideSensors && fighter && !fighter.dead && camera && world?.starfighterMode && !state.hardcore ? spoiledAhead(world, fighter) : null,
      sp = spoiled && world.viewerSees(spoiled) ? projectPoint(camera, spoiled.x, spoiled.y, spoiled.z || 0, width, height) : null;
    if (sp) {
      const text = aimSpoiled(world, spoiled);
      ctx.font = `bold ${Math.round(9.5 * uiScale)}px ${FONT_MONO}`;
      const w = ctx.measureText(text).width + 10,
        h = 15 * uiScale,
        x = sp.x - w / 2,
        // (what a label may not cover, from the crosshair: its middle; the pilot's shields, hull and heat below; warnings above)
        kept = [[-12, 12, 12], [50, 88, 90], ...(state.incomingMissile ? [[-120, -90, 170]] : []), ...(state.heroThreat ? [[-214, -130, 170]] : [])],
        covers = top => kept.some(([a, b, half]) => top < cy + b * uiScale && top + h > cy + a * uiScale && Math.abs(sp.x - cx) < half * uiScale + w / 2),
        under = sp.y + 40 * uiScale,
        y = covers(under) ? sp.y - 60 * uiScale : under;
      if (![x, x + w].some(at => overBar(at, y, 4) || behindPlaque(at, y, 4) || overPanel?.(at, y) || overPanel?.(at, y + h))) {
        ctx.fillStyle = 'rgba(8, 22, 34, 0.78)';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#ffd87a';
        ctx.fillText(text, x + 5, y + h * 0.72);
      }
    }

    // 2. Target Lock Box, Off-Screen Chevron, Lead Pip, HardPoint Diamond & Torpedo Ring
    if (!hideSensors && target && !target.dead && fighter && camera) {
      const mode = world?.starfighterMode,
        at = mode?.aimPlace?.(target, _aimPos) || target;
      const tp = projectPoint(camera, at.x, at.y, at.z || 0, width, height);
      const dist = Math.round(Math.hypot(at.x - fighter.x, at.y - fighter.y, (at.z || 0) - (fighter.z || 0)));
      const margin = 38;
      const onScreen = !!(tp && tp.x >= margin && tp.x <= width - margin && tp.y >= margin && tp.y <= height - margin && !overBar(tp.x, tp.y, 14 * uiScale) && !overPanel?.(tp.x, tp.y + 14 * uiScale));

      if (onScreen) {
        // (behind the banner, an objective's words and the ion warning, not over them)
        ctx.save();
        keepOut(ctx, width, height, markWords);
        if (plaque) keepOut(ctx, width, height, [{ x: plaque.left, y: plaque.top, w: plaque.right - plaque.left, h: plaque.high }]);
        const box = 22 * uiScale;
        const b = 7 * uiScale;
        ctx.strokeStyle = sideColour('#ff6342');
        ctx.lineWidth = 1.7;
        ctx.beginPath();
        ctx.moveTo(tp.x - box, tp.y - box + b);
        ctx.lineTo(tp.x - box, tp.y - box);
        ctx.lineTo(tp.x - box + b, tp.y - box);
        ctx.moveTo(tp.x + box - b, tp.y - box);
        ctx.lineTo(tp.x + box, tp.y - box);
        ctx.lineTo(tp.x + box, tp.y - box + b);
        ctx.moveTo(tp.x - box, tp.y + box - b);
        ctx.lineTo(tp.x - box, tp.y + box);
        ctx.lineTo(tp.x - box + b, tp.y + box);
        ctx.moveTo(tp.x + box - b, tp.y + box);
        ctx.lineTo(tp.x + box, tp.y + box);
        ctx.lineTo(tp.x + box, tp.y + box - b);
        ctx.stroke();

        // Target label pill + distance
        const who = target.sfFlier && target.player?.team !== fighter?.player?.team ? `${String(target.sfFlier).slice(0, NAME_MOST)} · ` : '';
        const label = `${who}${displayName(target.type)}  ${dist}m`;
        ctx.font = `bold ${Math.round(11 * uiScale)}px ${FONT_MONO}`;
        const lw = ctx.measureText(label).width,
          pad = 5 * uiScale,
          high = 17 * uiScale,
          full = lw + 2 * pad,
          top = tp.y - 14 * uiScale,
          // (beside a ground target, not over it, and clear of the ring that closes round any other while a lock is made)
          side = Math.max(target.sfGround ? markSize(camera, reachOf(target), dist, height, uiScale) : 0, box + 10.5 * uiScale),
          // (on the left where it would run into the mode's bar or the banner; beside the cockpit's sight, not across it)
          left = tp.x - side - 6 * uiScale - full,
          right = tp.x + side + 6 * uiScale,
          underPlaque = x => !!plaque && x < plaque.right && x + full > plaque.left && top + high > plaque.top && top < plaque.top + plaque.high,
          lx = labelBeside(overPanel, right + full > width - 4 || overBar(right + full, top, 4) || (underPlaque(right) && !underPlaque(left)) ? left : right, left, top, full, high);
        if (lx !== null) {
          // (under a missile's warning, the ion warning or the pilot's own bars, never across them)
          let ly = top;
          for (const o of [missileBox, ionNote?.w ? ionNote : null, ownBars]) if (o && meet(o, { x: lx, y: ly, w: full, h: high })) ly = o.y + o.h + 2;
          ctx.fillStyle = 'rgba(6, 14, 24, 0.72)';
          ctx.fillRect(lx, ly, full, high);
          ctx.fillStyle = sideColour('#ffbfa8');
          ctx.fillText(label, lx + pad, ly + 12.5 * uiScale);
        }

        // Hardpoint sub-targeting affordance badge on capital ships & stations (suppressed on sfNoHp set-pieces)
        const subHps = !target.isFighter && !target.sfNoHp && target.hardpoints?.length
          ? target.hardpoints.filter(h => h.alive && h.targetable && h.destroyable && !mode?.closedPart?.(h))
          : [];
        if (subHps.length > 0) {
          const key = keyFor('FLIGHT_HARDPOINT', flightInput?.usingGamepad, state);
          const subHint = targetHp && targetHp.alive
            ? `SUB: ${systemName(targetHp)}  [${key}]`
            : `[${key}] TARGET HARDPOINT (${subHps.length})`;
          ctx.font = `bold ${Math.round(9.5 * uiScale)}px ${FONT_MONO}`;
          const shw = ctx.measureText(subHint).width,
            wide = shw + 2 * pad,
            sy = tp.y + 5 * uiScale,
            sx = labelBeside(overPanel, tp.x + box + 6 * uiScale, tp.x - box - 6 * uiScale - wide, sy, wide, 14 * uiScale);
          if (sx !== null) {
            ctx.fillStyle = 'rgba(8, 22, 34, 0.78)';
            ctx.fillRect(sx, sy, wide, 14 * uiScale);
            ctx.fillStyle = targetHp && targetHp.alive ? '#5cf2ff' : '#ffd87a';
            ctx.fillText(subHint, sx + pad, sy + 10.5 * uiScale);
          }
        }

        // Shield + Hull micro-bars
        const tSh = target.maxShield > 0 ? Math.max(0, Math.min(1, (target.shield || 0) / target.maxShield)) : 0;
        const tCur = target.health ?? target.hp ?? 1;
        const tMax = target.maxHealth ?? target.maxHp ?? 0;
        const hpFrac = tMax > 0 ? Math.max(0, Math.min(1, tCur / tMax)) : 1;
        let barY = tp.y + box + 5;
        if (target.maxShield > 0) {
          ctx.fillStyle = 'rgba(0,0,0,0.58)';
          ctx.fillRect(tp.x - box, barY, box * 2, 3.5);
          ctx.fillStyle = '#4ad8ff';
          ctx.fillRect(tp.x - box, barY, box * 2 * tSh, 3.5);
          barY += 5;
        }
        ctx.fillStyle = 'rgba(0,0,0,0.58)';
        ctx.fillRect(tp.x - box, barY, box * 2, 4);
        ctx.fillStyle = sideColour('#ff5a36');
        ctx.fillRect(tp.x - box, barY, box * 2 * hpFrac, 4);

        // 2.0s Torpedo Lock-on Ring (drawn on locked hardpoint if active, otherwise target center)
        if (torpedoLock > 0 && !(targetHp && targetHp.alive)) {
          const frac = Math.min(1, torpedoLock / 2.0);
          ctx.strokeStyle = frac >= 1 ? sideColour('#ff3b30') : '#f2c96b';
          ctx.lineWidth = 2.3;
          ctx.beginPath();
          ctx.arc(tp.x, tp.y, box + 9 * uiScale, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
          ctx.stroke();
          if (frac >= 1) {
            ctx.font = `bold ${Math.round(10.5 * uiScale)}px ${FONT_MONO}`;
            sayLocked(tp.x, tp.y - box - 12 * uiScale, tp.y + box + 26 * uiScale);
          }
        }
        // (why no ring closes: over a land map something stands between, sflandsight.js)
        if (lockBlocked) {
          ctx.font = `bold ${Math.round(10.5 * uiScale)}px ${FONT_MONO}`;
          sayLocked(tp.x, tp.y - box - 12 * uiScale, tp.y + box + 26 * uiScale, 'BEHIND COVER', '#f2c96b');
        } else if (lockCloud && !(targetHp && targetHp.alive)) {
          // (why the ring closes slowly: sfcloudrule.js)
          ctx.font = `bold ${Math.round(10.5 * uiScale)}px ${FONT_MONO}`;
          sayLocked(tp.x, tp.y - box - 12 * uiScale, tp.y + box + 26 * uiScale, 'CLOUD', '#f2c96b');
        }
        ctx.restore();
      } else {
        // Off-screen directional chevron clamped to viewport rim
        _proj.set(at.x, at.y, at.z || 0).applyMatrix4(camera.matrixWorldInverse);
        let sx = _proj.x,
          sy = -_proj.y;
        const len = Math.hypot(sx, sy);
        if (len < 1e-3) {
          sx = 0;
          sy = 1; // Dead-center behind -> point straight down
        } else {
          sx /= len;
          sy /= len;
        }
        const rx = width * 0.5 - 44 * uiScale;
        // (upward it stops under the mode's bar)
        const bar = state.sfMode && sy < 0 ? this.barLayer?.out : null;
        const ry = height * 0.5 - (bar ? bar.bottom + 20 * uiScale : 44 * uiScale);
        const scale = Math.min(Math.abs(rx / (sx || 1e-4)), Math.abs(ry / (sy || 1e-4)));
        const [ax, ay] = besideArrows(arrows, ...clearOfPanel(underEdge, cx, cy, cx + sx * scale, cy + sy * scale, 36 * uiScale), width, uiScale);
        const ang = Math.atan2(sy, sx);
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = sideColour('#ff5a36');
        ctx.strokeStyle = '#f2c96b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(13 * uiScale, 0);
        ctx.lineTo(-9 * uiScale, -8.5 * uiScale);
        ctx.lineTo(-4 * uiScale, 0);
        ctx.lineTo(-9 * uiScale, 8.5 * uiScale);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
        ctx.font = `bold ${Math.round(10.5 * uiScale)}px ${FONT_MONO}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#f2c96b';
        // (clear of the arrow: moved in by half its width as well where the arrow points sideways)
        const half = ctx.measureText(`${dist}m`).width / 2;
        const tx = ax - sx * (16 * uiScale + half * Math.abs(sx)),
          ty = ay - sy * 20 * uiScale + 3;
        // (dark round the edges, or it is lost against a bright sky)
        ctx.lineJoin = 'round';
        ctx.lineWidth = 3 * uiScale;
        ctx.strokeStyle = 'rgba(8, 7, 6, 0.75)';
        ctx.strokeText(`${dist}m`, tx, ty);
        ctx.fillText(`${dist}m`, tx, ty);
        ctx.textAlign = 'left';
      }

      // 3D Hardpoint Pips (all alive destroyable hardpoints) + Highlighted Locked Subsystem Bracket & Torpedo Lock Ring
      if (!target.isFighter && !target.sfNoHp && target.hardpoints?.length) {
        ctx.save();
        for (const h of target.hardpoints) {
          if (!h.alive || !h.targetable || !h.destroyable || h === targetHp || mode?.closedPart?.(h) || typeof h.worldPos !== 'function') continue;
          h.worldPos(_hpPos);
          const hpP = projectPoint(camera, _hpPos.x, _hpPos.y, _hpPos.z || 0, width, height);
          if (!hpP || hpP.x < 16 || hpP.x > width - 16 || hpP.y < 16 || hpP.y > height - 16 || overBar(hpP.x, hpP.y, 5 * uiScale) || behindPlaque(hpP.x, hpP.y, 5 * uiScale) || overPanel?.(hpP.x, hpP.y)) continue;
          const r = 4.5 * uiScale;
          ctx.strokeStyle = 'rgba(242, 201, 107, 0.55)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(hpP.x, hpP.y - r);
          ctx.lineTo(hpP.x + r, hpP.y);
          ctx.lineTo(hpP.x, hpP.y + r);
          ctx.lineTo(hpP.x - r, hpP.y);
          ctx.closePath();
          ctx.stroke();
        }
        ctx.restore();
      }

      if (targetHp && targetHp.alive && typeof targetHp.worldPos === 'function') {
        targetHp.worldPos(_hpPos);
        const hpP = projectPoint(camera, _hpPos.x, _hpPos.y, _hpPos.z || 0, width, height);
        if (hpP && hpP.x > 16 && hpP.x < width - 16 && hpP.y > 16 && hpP.y < height - 16 && !overBar(hpP.x, hpP.y, 11 * uiScale) && !behindPlaque(hpP.x, hpP.y, 11 * uiScale) && !overPanel?.(hpP.x, hpP.y)) {
          const hb = 11 * uiScale;
          ctx.save();
          ctx.strokeStyle = '#5cf2ff';
          ctx.lineWidth = 1.8;
          ctx.strokeRect(hpP.x - hb, hpP.y - hb, hb * 2, hb * 2);
          const dr = 5 * uiScale;
          ctx.strokeStyle = '#ffd87a';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(hpP.x, hpP.y - dr);
          ctx.lineTo(hpP.x + dr, hpP.y);
          ctx.lineTo(hpP.x, hpP.y + dr);
          ctx.lineTo(hpP.x - dr, hpP.y);
          ctx.closePath();
          ctx.stroke();
          const hpName = systemName(targetHp);
          ctx.font = `bold ${Math.round(9.5 * uiScale)}px ${FONT_MONO}`;
          const hw = ctx.measureText(hpName).width;
          ctx.fillStyle = 'rgba(10, 18, 28, 0.84)';
          ctx.fillRect(hpP.x + hb + 5 * uiScale, hpP.y - 10 * uiScale, hw + 8 * uiScale, 14 * uiScale);
          ctx.fillStyle = '#5cf2ff';
          ctx.fillText(hpName, hpP.x + hb + 9 * uiScale, hpP.y);
          const hpFracSub = targetHp.maxHealth > 0 ? Math.max(0, Math.min(1, (targetHp.health || 0) / targetHp.maxHealth)) : 1;
          ctx.fillStyle = 'rgba(0,0,0,0.68)';
          ctx.fillRect(hpP.x - hb, hpP.y + hb + 3, hb * 2, 3.5);
          ctx.fillStyle = '#5cf2ff';
          ctx.fillRect(hpP.x - hb, hpP.y + hb + 3, hb * 2 * hpFracSub, 3.5);
          if (torpedoLock > 0) {
            const frac = Math.min(1, torpedoLock / 2.0);
            ctx.strokeStyle = frac >= 1 ? sideColour('#ff3b30') : '#f2c96b';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(hpP.x, hpP.y, hb + 7 * uiScale, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
            ctx.stroke();
            if (frac >= 1) {
              ctx.font = `bold ${Math.round(10 * uiScale)}px ${FONT_MONO}`;
              sayLocked(hpP.x, hpP.y - hb - 10 * uiScale, hpP.y + hb + 24 * uiScale);
            } else if (lockCloud) {
              ctx.font = `bold ${Math.round(10 * uiScale)}px ${FONT_MONO}`;
              sayLocked(hpP.x, hpP.y - hb - 10 * uiScale, hpP.y + hb + 24 * uiScale, 'CLOUD', '#f2c96b');
            }
          }
          ctx.restore();
        }
      }

      // Velocity lead pip (the cockpits' targeting computers show the same point), once the target is nearly in reach
      playerLeadPoint(fighter, target, targetHp, _lead);
      const lp = tp && !state.hardcore && leadShown(fighter, target) ? projectPoint(camera, _lead.x, _lead.y, _lead.z, width, height) : null;
      if (lp && !overBar(lp.x, lp.y, 9 * uiScale) && !overPanel?.(lp.x, lp.y)) {
        if (this.smoothLeadTargetId !== target.id || this.smoothLeadX === null) {
          this.smoothLeadTargetId = target.id;
          this.smoothLeadX = lp.x;
          this.smoothLeadY = lp.y;
        } else {
          this.smoothLeadX += (lp.x - this.smoothLeadX) * 0.42;
          this.smoothLeadY += (lp.y - this.smoothLeadY) * 0.42;
        }
        if (onScreen) {
          ctx.save();
          // (it stops at the top bar)
          if (modeBar) keepOut(ctx, width, height, [{ x: modeBar.left - 4, y: 0, w: modeBar.right - modeBar.left + 8, h: modeBar.bottom + 2 }]);
          // (nor through the word LOCKED)
          if (lockedAt) keepOut(ctx, width, height, [lockedAt]);
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(tp.x, tp.y);
          ctx.lineTo(this.smoothLeadX, this.smoothLeadY);
          edged(ctx, 'rgba(242, 201, 107, 0.6)', 1.2, 0.45);
          ctx.restore();
        }
        ctx.beginPath();
        ctx.arc(this.smoothLeadX, this.smoothLeadY, 7.5 * uiScale, 0, Math.PI * 2);
        edged(ctx, '#f2c96b', 1.7);
      } else {
        this.smoothLeadX = null;
      }

      // Missile lead marker: where a concussion missile meets the target, for a craft with missiles left (a diamond, in
      // its own colour; Hardcore leaves it to the cockpit screens)
      const mp = tp && !state.hardcore && showsMissileLead(state) && leadShown(fighter, target, true) ? projectPoint(camera, ...xyz(playerMissileLeadPoint(fighter, target, targetHp, _missileLead)), width, height) : null;
      if (mp && !overBar(mp.x, mp.y, 9 * uiScale) && !overPanel?.(mp.x, mp.y)) {
        if (this.smoothMissileId !== target.id || this.smoothMissileX == null) {
          this.smoothMissileId = target.id;
          this.smoothMissileX = mp.x;
          this.smoothMissileY = mp.y;
        } else {
          this.smoothMissileX += (mp.x - this.smoothMissileX) * 0.42;
          this.smoothMissileY += (mp.y - this.smoothMissileY) * 0.42;
        }
        const r = 8 * uiScale,
          x = this.smoothMissileX,
          y = this.smoothMissileY;
        ctx.beginPath();
        ctx.moveTo(x, y - r);
        ctx.lineTo(x + r, y);
        ctx.lineTo(x, y + r);
        ctx.lineTo(x - r, y);
        ctx.closePath();
        edged(ctx, MISSILE_LEAD, 1.7);
      } else {
        this.smoothMissileX = null;
      }
    }

    // 3. 3rd-Person Side Telemetry Card & Sensor Radar (smoothly cross-fades out when transitioning into 1st-person cockpit.)
    const thirdPersonAlpha = Math.max(0, Math.min(1, 1 - cockpitBlend));
    if (!hideHud && fighter && flightInput && thirdPersonAlpha > 0.01) {
      const cardW = 310;
      const cardH = 148;
      const padEdge = 20 * uiScale;
      const cardX = width - padEdge - cardW * uiScale,
        cardY = height - padEdge - cardH * uiScale;
      // (over land the scope shows what it would: sfnavscope.js)
      const radar = !!world?.units && !(world.sfLand && SF_PREFS.minimap && !state.hardcore);
      const rad = 58 * uiScale;
      const rcx = width - padEdge - cardW * uiScale - rad - 16 * uiScale;
      const rcy = height - padEdge - rad - 6 * uiScale;
      const bare = !(fighter.maxShield > 0),
        shJammed = !bare && shieldsJammed(fighter);
      if (this.nameType !== fighter.type) {
        this.nameType = fighter.type;
        this.nameText = displayName(fighter.type, 'STARFIGHTER');
      }
      const look = (this.cardLook ||= {});
      const cm = flightInput.cameraMode;
      look.cam = cm === 'cockpit' ? 'COCKPIT' : cm === 'hull' ? 'HULL' : cm?.startsWith('cine') ? CINE_SHOTS[cm.slice(4)] || 'CHASE' : 'CHASE';
      look.foils = state.hasSFoils !== false ? (flightInput.sFoils ? 'open' : 'cruise') : state.hasAutoTurret ? 'turret' : '';
      look.name = this.nameText;
      look.wing = `WING: ${wingmanOrder || 'ENGAGE AT WILL'} · ${wingmanFormation || 'DAGGERS'} (${wingmanSpacing || 'REGULAR'})`;
      look.hint = `[${keyFor('FLIGHT_CONTROLS', flightInput.padConnected, state).toUpperCase()}] Controls`;
      look.exit = state.sfMode ? '' : flightInput.padConnected ? 'CONTROLLER' : '[V] EXIT';
      look.jammed = shJammed;
      look.bare = bare;
      // Fully shown, the frames of the card and the radar come from a layer drawn again only when their words or size
      // change. While the card fades for the cockpit they are drawn in place, under its alpha.
      const layered = thirdPersonAlpha === 1;
      if (layered) {
        const m = 4 * uiScale + 2,
          L = (this.cardLayer ||= new HudLayer()),
          [lx, ly, lw, lh] = pixelRect(radar ? rcx - rad - 3 * uiScale - m : cardX - m, Math.min(cardY, rcy - rad - 3 * uiScale) - m, width - padEdge + m, height - padEdge + m, dpr, pw, ph),
          lc = L.begin(
            `${look.cam}|${look.foils}|${look.name}|${look.wing}|${look.hint}|${look.exit}|${look.jammed}|${look.bare}|${radar}|${cardX}|${cardY}|${uiScale}|${this.fontGen}`,
            lx,
            ly,
            lw,
            lh,
            dpr
          );
        L.out = { left: lx / dpr + m, top: ly / dpr + m };
        if (lc) {
          lc.save();
          lc.translate(cardX, cardY);
          lc.scale(uiScale, uiScale);
          drawCardFrame(lc, look);
          lc.restore();
          if (radar) drawRadarFrame(lc, rcx, rcy, rad, uiScale);
        }
        L.paint(ctx);
      }
      ctx.save();
      ctx.globalAlpha = thirdPersonAlpha;
      ctx.translate(cardX, cardY);
      ctx.scale(uiScale, uiScale);
      if (!layered) drawCardFrame(ctx, look);

      // Segmented Shield & Hull bars (shields are off inside an ion storm; a nebula stops abilities, not shields)
      const shCur = fighter.shield || 0;
      const shMax = fighter.maxShield || 0;
      const shFrac = shMax > 0 ? (shJammed ? 0 : shCur / shMax) : 0;
      const hpCur = fighter.health ?? fighter.hp ?? 1;
      const hpMax = fighter.maxHealth ?? fighter.maxHp ?? 1;
      const hpFrac = hpMax > 0 ? hpCur / hpMax : 1;

      ctx.font = `bold 10px ${FONT_MONO}`;
      if (shJammed) {
        const flick = 0.45 + 0.55 * Math.sin(nowMs * 0.022);
        ctx.fillStyle = `rgba(255, 186, 72, ${flick.toFixed(2)})`;
        ctx.fillText('SHD', 14, 46);
        drawSegmentedBar(ctx, 44, 37, 206, 9, 0.14 * flick, '#ffb347', 14);
        ctx.fillStyle = '#ffb347';
        ctx.textAlign = 'right';
        ctx.fillText('ION', cardW - 14, 46);
      } else if (!bare) {
        drawSegmentedBar(ctx, 44, 37, 206, 9, shFrac, '#4bc3f7', 14);
        ctx.fillStyle = '#cdeeff';
        ctx.textAlign = 'right';
        ctx.fillText(`${Math.round(shFrac * 100)}%`, cardW - 14, 46);
      }

      ctx.textAlign = 'left';
      drawSegmentedBar(ctx, 44, 53, 206, 9, hpFrac, hpFrac < 0.3 ? '#ff5a47' : '#6be888', 14);
      ctx.fillStyle = '#d8ffe2';
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round(hpFrac * 100)}%`, cardW - 14, 62);
      ctx.textAlign = 'left';

      // Speed, Throttle & Afterburner Capacitor
      const spd = Math.round(fighter.speed || 0);
      const throt = Math.round(flightInput.throttle * 100);
      const ab = Math.round(flightInput.afterburner * 100);
      const stats = [
        { text: `SPD ${spd}`, widest: 'SPD 000', color: state.cruise > 0.05 ? '#6bd6ff' : '#e4f5ff' },
        // (gold at the best-turn notch: sfplayerflight.js stepThrottle)
        { text: `THR ${throt}%`, widest: 'THR 100%', color: flightInput.notch && flightInput.throttle === TURN_AT_SPEED.bestThrottle ? '#ffd86b' : '#9dd4ee' },
        { text: `BOOST ${ab}%`, widest: 'BOOST 100%', color: flightInput.boosting ? '#ff9f1c' : '#f2c96b' }
      ];
      const alt = ALT_FIRE[state.altFire];
      if (alt) {
        const wait = Math.ceil(state.altWait || 0),
          charge = state.altCharge;
        stats.push(
          charge != null
            ? { text: `${alt.tag} ${Math.round(charge * 100)}%`, widest: `${alt.tag} READY`, color: charge >= 1 ? '#ffd86b' : '#6bd6ff' }
            : { text: wait > 0 ? `${alt.tag} ${wait}s` : `${alt.tag} READY`, widest: `${alt.tag} READY`, color: wait > 0 ? '#9dd4ee' : '#ffd86b' }
        );
      } else if (typeof torpAmmo === 'number' && (state.canTorp || torpAmmo > 0)) {
        const ordTag = state.ordnanceKind === 'missile' ? 'MSL' : 'TRP';
        const empty = state.sfMode && state.sfMode.canRearm !== false ? `${ordTag} 0 (HANGAR)` : `${ordTag} 0`;
        stats.push({ text: torpAmmo > 0 ? `${ordTag} ${torpAmmo}` : empty, widest: torpAmmo > 0 ? `${ordTag} 00` : empty, color: torpAmmo > 0 ? '#ffd86b' : '#ff6b57' });
      }
      drawRow(ctx, stats, 14, 83, cardW - 28, 11.5, FONT_MONO, 8, this.statsRow);

      // Smooth afterburner bar
      ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.fillRect(14, 90, cardW - 28, 6);
      ctx.fillStyle = flightInput.boosting ? '#ff9f1c' : '#f2c96b';
      ctx.fillRect(14, 90, (cardW - 28) * flightInput.afterburner, 6);
      ctx.restore();

      // 3b. 3rd-Person Local Nose-Up 360° Sensor Radar (EaW bronze-bezel tactical scope)
      if (radar) {
        ctx.save();
        ctx.globalAlpha = thirdPersonAlpha;
        if (!layered) drawRadarFrame(ctx, rcx, rcy, rad, uiScale);
        const ch = Math.cos(fighter.heading || 0);
        const sh = Math.sin(fighter.heading || 0);
        const range = state.hardcore ? HARDCORE.radar : 2200;
        const units = world.units,
          at = shownAt(world),
          wide = range + AT_SLACK;
        if (!inHyperspace) for (let i = 0; i < units.length; i++) {
          // (how far off first: most of a big battle's units are out of range, and where each is shown is read side by side)
          if (at !== null) {
            const ax = at[3 * i] - fighter.x,
              ay = at[3 * i + 1] - fighter.y;
            if (!(ax <= wide && ax >= -wide && ay <= wide && ay >= -wide)) continue;
          }
          const u = units[i];
          const dx = u.x - fighter.x;
          const dy = u.y - fighter.y;
          if (dx > range || dx < -range || dy > range || dy < -range) continue;
          const dist = Math.hypot(dx, dy);
          if (dist > range) continue;
          if (u.dead || u === fighter || u.player?.id < 0) continue;
          const isEnemy = u.player?.team !== fighter.player?.team;
          // Respect Fog of War / sensor view & local radar range (no map-wide wallhack.).
          if (isEnemy && ((world.viewerSees && !world.viewerSees(u)) || weatherHides(world, fighter, u))) continue;
          const fwd = dx * ch + dy * sh;
          const right = dx * sh - dy * ch;
          const scaleR = (rad - 5) / range;
          const bx = rcx + right * scaleR;
          const by = rcy - fwd * scaleR;
          const isLocked = target && (u === target || u.squad === target);
          ctx.fillStyle = isLocked ? '#f2c96b' : sideColour(isEnemy ? '#ff5544' : '#5ef29a');
          const sz = (u.isFighter ? 3.2 : 5.0) * uiScale;
          radarMark(ctx, bx, by, sz, isEnemy);
          if (isLocked) {
            ctx.strokeStyle = '#f2c96b';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(bx - 5 * uiScale, by - 5 * uiScale, 10 * uiScale, 10 * uiScale);
          }
        }
        // Player nose caret
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(rcx, rcy - 5 * uiScale);
        ctx.lineTo(rcx - 3.8 * uiScale, rcy + 4 * uiScale);
        ctx.lineTo(rcx + 3.8 * uiScale, rcy + 4 * uiScale);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      }
    }

    // 4. [K] / View Controls Reference Modal (4 Balanced Columns: Every Keybind Gets Its Own Readable Row)
    if (showControls) {
      ctx.save();
      const mw = 1140;
      const mh = 446;
      const modalScale = Math.min(uiScale * 1.3, (width - 36) / mw, (height - 36) / mh);
      const ox = (width - mw * modalScale) * 0.5;
      const oy = (height - mh * modalScale) * 0.5;
      ctx.translate(ox, oy);
      ctx.scale(modalScale, modalScale);

      // EaW olive-gold beveled Tactical Controls Dialog
      chamferPath(ctx, 0, 0, mw, mh, 12);
      const mGrad = ctx.createLinearGradient(0, 0, 0, mh);
      mGrad.addColorStop(0, 'rgba(66, 55, 20, 0.97)');
      mGrad.addColorStop(0.12, 'rgba(20, 18, 11, 0.98)');
      mGrad.addColorStop(0.9, 'rgba(11, 11, 8, 0.98)');
      mGrad.addColorStop(1, 'rgba(38, 32, 13, 0.97)');
      ctx.fillStyle = mGrad;
      ctx.fill();
      ctx.strokeStyle = '#d8ba56';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
      ctx.lineWidth = 1.2;
      chamferPath(ctx, 3, 3, mw - 6, mh - 6, 10);
      ctx.stroke();

      ctx.strokeStyle = '#ffe58a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, 28);
      ctx.lineTo(0, 12);
      ctx.lineTo(12, 0);
      ctx.lineTo(54, 0);
      ctx.moveTo(mw - 54, mh);
      ctx.lineTo(mw - 12, mh);
      ctx.lineTo(mw, mh - 12);
      ctx.lineTo(mw, mh - 28);
      ctx.stroke();

      // The header: two pills set in from the right by their own widths, and the title in what is left.
      const closeTag = `[${[keysText('FLIGHT_CONTROLS'), padName('FLIGHT_CONTROLS', state.sfMode)].filter(Boolean).join(' / ').toUpperCase()}]  CLOSE`;
      ctx.font = `bold 10px ${FONT_MONO}`;
      const closeX = mw - 24 - (ctx.measureText(closeTag).width + 14);
      const pitchKeys = `[${[keysText('FLIGHT_INVERT'), padName('FLIGHT_INVERT', state.sfMode)].filter(Boolean).join(' / ').toUpperCase()}]`,
        pitchTag = flightInput?.invertPitch ? `PITCH: FLIGHT (INVERTED)  ${pitchKeys}` : `PITCH: STANDARD  ${pitchKeys}`;
      ctx.font = `bold 9.5px ${FONT_MONO}`;
      const pitchX = closeX - 10 - (ctx.measureText(pitchTag).width + 14);
      drawPill(
        ctx,
        pitchX,
        16,
        pitchTag,
        flightInput?.invertPitch ? '#7dff9c' : '#efe2b8',
        'rgba(32, 27, 12, 0.88)',
        '#b8993b',
        `bold 9.5px ${FONT_MONO}`
      );
      drawPill(ctx, closeX, 16, closeTag, '#ffe58a', 'rgba(48, 39, 15, 0.9)', '#d8ba56', `bold 10px ${FONT_MONO}`);
      ctx.fillStyle = '#ffe58a';
      drawFit(ctx, 'FLIGHT CONTROLS', 24, 30, pitchX - 40, 17, FONT_UI, { shadow: true });

      ctx.strokeStyle = 'rgba(216, 186, 86, 0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(20, 44);
      ctx.lineTo(mw - 20, 44);
      ctx.stroke();

      const padRows = padControls(state);
      const sections = [
        {
          title: 'KB+M · FLIGHT & VIEW',
          x: 24,
          rows: [
            ['Mouse', 'Pitch & Yaw'],
            [keysText('FLIGHT_THROTTLE_UP'), 'Throttle Up'],
            [keysText('FLIGHT_THROTTLE_DOWN'), 'Throttle Down'],
            ['Wheel', 'Fine Throttle'],
            [keysText('FLIGHT_ROLL_LEFT'), 'Roll Left'],
            [keysText('FLIGHT_ROLL_RIGHT'), 'Roll Right'],
            [keysText('FLIGHT_BOOST'), 'Afterburner Boost'],
            [keysText('FLIGHT_LEVEL'), 'Auto-Level'],
            [keysText('FLIGHT_INVERT'), 'Invert Pitch'],
            [keysText('FLIGHT_SFOILS'), 'Toggle S-Foils'],
            [keysText('FLIGHT_CAMERA'), 'Camera View'],
            ...(state.sfMode ? [[keysText('FLIGHT_CINEMA') + ' + 0-9', 'Cinematic Cameras']] : []),
            [keysText('FLIGHT_LOOK_BEHIND') + ' (Hold)', 'Look Behind'],
            ['Mid Mouse', '360° Free Look'],
            [keysText('FLIGHT_HUD'), 'Toggle HUD'],
            ...(state.sfMode?.kind === 'free_flight' ? [[keysText('FLIGHT_HANGAR') + ' (Hold)', 'Return to Hangar']] : [])
          ]
        },
        {
          title: 'KB+M · COMBAT & SQUAD',
          x: 302,
          rows: [
            ['Left Click', 'Fire Blasters'],
            ['Right Click', !state.sfMode ? 'Torpedo / Missile' : state.altFire === 'ion' ? 'Ion Shot (hold)' : state.altFire ? 'Linked Shot (hold)' : state.ordnanceKind === 'missile' ? 'Fire Missile' : 'Fire Torpedo'],
            [keysText('FLIGHT_TARGET'), 'Target Ahead'],
            [keysText('FLIGHT_NEAREST'), 'Target Nearest Enemy'],
            [keysText('FLIGHT_TARGET_ATTACKER'), 'Target My Attacker'],
            [keysText('FLIGHT_TARGET_CYCLE'), 'Cycle Targets'],
            [keysText('FLIGHT_HARDPOINT'), 'Cycle Hardpoint'],
            ...(state.heroAbility?.length ? [[keysText('FLIGHT_HERO_ABILITY'), 'Hero Ability']] : []),
            [keysText('FLIGHT_WING_ATTACK'), 'Wing: Attack'],
            [keysText('FLIGHT_WING_COVER'), 'Wing: Cover Me'],
            [keysText('FLIGHT_WING_FORM'), 'Wing: Form Up'],
            [keysText('FLIGHT_WING_SPACING'), 'Cycle Spacing'],
            [keysText('FLIGHT_WING_FORMATION'), 'Cycle Formation'],
            state.sfMode && state.online ? [keysText('PAUSE') + ' (Hold)', 'Scoreboard'] : [`Space / ${keysText('PAUSE')}`, 'Pause / Unpause'],
            // (a Starfighter pilot flies one squadron: there is none to hop to)
            ...(state.sfMode ? [] : [[`${keysText('FLIGHT_SQUAD_PREV')} / ${keysText('FLIGHT_SQUAD_NEXT')}`, 'Hop Squadron']]),
            [keysText('FLIGHT_CONTROLS'), 'Controls'],
            state.sfMode ? ['Esc', 'Menu'] : ['V / Esc', 'Return to RTS']
          ]
        },
        { title: 'CONTROLLER · FLIGHT & COMBAT', x: 580, rows: padRows.flight },
        { title: 'CONTROLLER · VIEW & WINGMEN', x: 858, rows: padRows.view }
      ];

      // Each row: a key cap `capW` wide, then what it does, in a column `colW` wide.
      const colW = 258,
        capW = 112;
      // (the rows close up a little when a column has more than the frame holds at the usual spacing: a Hero craft's
      // extra row)
      const most = Math.max(...sections.map(sec => sec.rows.length)),
        rowStep = Math.min(23.5, (mh - 24 - 94) / Math.max(1, most - 1));
      for (const sec of sections) {
        ctx.fillStyle = '#f2c96b';
        drawFit(ctx, sec.title, sec.x, 66, colW, 11.5, FONT_UI);
        ctx.strokeStyle = 'rgba(216, 186, 86, 0.35)';
        ctx.beginPath();
        ctx.moveTo(sec.x, 72);
        ctx.lineTo(sec.x + colW, 72);
        ctx.stroke();

        let ry = 94;
        for (const [key, desc] of sec.rows) {
          ctx.fillStyle = 'rgba(28, 24, 12, 0.94)';
          ctx.fillRect(sec.x, ry - 12, capW, 18);
          ctx.strokeStyle = '#9c8236';
          ctx.lineWidth = 1;
          ctx.strokeRect(sec.x + 0.5, ry - 11.5, capW - 1, 17);
          ctx.fillStyle = '#ffe58a';
          drawFit(ctx, key, sec.x + 6, ry + 1, capW - 12, 10, FONT_MONO, { min: 0.7 });

          ctx.fillStyle = '#ebe2c8';
          drawFit(ctx, desc, sec.x + capW + 8, ry + 1, colW - capW - 8, 11.5, FONT_UI, { weight: 'normal' });
          ry += rowStep;
        }
      }

      ctx.restore();
    }

    ctx.restore();
  }
}
