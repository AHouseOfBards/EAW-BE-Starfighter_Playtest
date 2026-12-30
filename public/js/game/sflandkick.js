// What craft, shots and blasts throw up off the ground of a land map (sfland.js): dust, snow, grit, bits of leaf or
// spray, by what the ground is there and in its own colour. Every craft flying low and fast leaves it behind and to both
// sides, never in front; from its own cockpit the pilot sees a few small bits go by on both sides. Drawing only (sffx.js's smoke, so both renderers show it): the battle knows nothing of it.
import { smallsOf } from './sflandtex.js';
import { SRC_CELL } from './sfland.js';
import { CELL } from './sffxcells.js';
import { enginePlaces } from './sfhyperstreaks.js';
import { nozzlesFor } from './sfengines.js';
import { engineNozzlesForUnit } from './sfdefs.js';
import { getModelData } from '../model.js';
import { washBy } from './sfwaterwake.js';

const PUFFS = 1500; // the most at once
// A craft kicks it up from `high` down, all of it at `low`, from `slow` on and all of it at `fast` (units, units a
// second); every `gap` units of its way when near, less often further off, and none past `far` from the view.
const KICK = { high: 62, low: 22, slow: 55, fast: 190, gap: 5.5, far: 3200 };
// Loose snow comes up in full at cruising speed already, and reaches wider: all of that up to `full`, none from `gone` on,
// where it is as anywhere else. `s` is how strong at the least, `wide` how much farther aside and larger it goes.
const POWDER = { full: 250, gone: 340, s: 1.18, wide: 0.4 };
// Each kind of ground: how long a puff hangs (s), how large it grows, how thick, how high it is thrown, how fast it
// spreads aside, how far toward the light's own colour it pales in the air, and how many bits come with it.
const KINDS = {
  snow: { life: 3.4, grow: 19, thick: 0.55, up: 16, out: 18, pale: 0.9, bits: 0 },
  dust: { life: 2.8, grow: 20, thick: 1.3, up: 13, out: 17, pale: 0.32, bits: 0, heavy: 1.4 },
  grit: { life: 1.5, grow: 12, thick: 0.7, up: 10, out: 14, pale: 0.21, bits: 0.35, heavy: 1.6 },
  // (stone and metal laid by hand: a little of what lies on it)
  paved: { life: 1.1, grow: 9, thick: 0.34, up: 7, out: 13, pale: 0.35, bits: 0.12, heavy: 0.3 },
  grass: { life: 1.8, grow: 14, thick: 0.85, up: 12, out: 15, pale: 0.32, bits: 1, heavy: 0.5 },
  // (the swept plates of a city)
  plate: { life: 0.9, grow: 8, thick: 0.14, up: 5, out: 12, pale: 0.4, bits: 0, heavy: 0.1 },
  // (lava: dark smoke and embers)
  lava: { life: 1.6, grow: 12, thick: 0.5, up: 13, out: 12, pale: 0, bits: 0.7 },
  water: { life: 1, grow: 12, thick: 1, up: 34, out: 22, pale: 0, bits: 1 }
};
// `heavy`: how many grains of the ground itself, dark and soon down again, for each puff.
const GRAIN = { shade: [0.42, 0.62], up: [5, 13], fall: 46, size: [0.35, 0.55] };
// A craft that comes from loose ground onto hard drags the last of its dust along for so long (s), ever less of it.
const LINGERS = 0.7;
const DARK = 0.5; // how bright dust is where no sun shines, against full day
const SUNNY = 1.22; // and in full sun: the folds of a puff take that much away again (sffx.js), and it would look dirty over bright sand
// Thrown water is mostly sheets of drops (`sheets` of its puffs), up at once and soon down, by `fall` units a second each
// second; the rest is mist, this thick, that shows what is behind it.
const SPLASH = { sheets: 0.6, thick: 0.6, size: [0.32, 0.4], fall: 62, life: 0.55, mist: 0.36 };
// What rises off green ground is the earth between the blades: of the ground's own brightness, with this much of its green.
const EARTH = [1.16, 0.98, 0.74],
  GREEN = 0.14;
// Which kind a ground texture is, by its name, then its bump map's; one that says nothing goes by its colour.
const NAMES = [
  [/^SF_CO_/i, 'plate'],
  [/concrete|carbonite|metal|pave|floor|tile|plaza/i, 'paved'],
  [/snow|ice/i, 'snow'],
  [/moss|grass|leaf|forest|jungle|grn(?!d)/i, 'grass'],
  [/sand|dirt|dust|desert|salt|mud|ash|dune|geo/i, 'dust'],
  [/rock|rck|cliff|mnt|stone|road|tower|riverbed|lava/i, 'grit'],
  [/grnd|ground/i, 'grass']
];
const kindOf = L => {
  for (const name of [L.texture, L.bump]) for (const [is, kind] of NAMES) if (is.test(name || '')) return kind;
  return null;
};
const WHITEST = 0.84, // dust in full sun; only powder snow is whiter
  // (all three together, or bright dust would lose its colour)
  dimmed = c => c.map(v => (v * WHITEST) / Math.max(WHITEST, ...c));
const WAKES = 1600; // no wake is drawn further off than this
const FOAM = [0.98, 1.05, 1.09],
  // (over 1: the folds of a puff darken what it is given by a quarter or so: sffx.js)
  SNOW = [1.09, 1.14, 1.2],
  EMBER = [2, 0.7, 0.15];

// The most a bit is across from a cockpit, as a share of how far off it is.
const FLECK = 0.009;
// What the pilot sees of their own craft's from its cockpit: a few small bits a second (`many`, over water `wet`) that stream
// past to both sides. They come into view `aside` units out and that times `ahead` before the eye, so never less than some 23
// degrees off the nose (just outside a canopy's front struts), and about as high as the eye: lower, the cockpit's own sill hides them.
const PAST = { many: 18, wet: 26, aside: [12, 26], ahead: [1.5, 2.3], fleck: 0.015 };

// The colour of what ground of `kind` and colour `c` throws up under `light`. It pales in the air. Over green ground it is
// earth; and none of it is ever greener than the middle of its red and its blue, or a yellow sun would make a green smoke
// of it. Grey stays grey, and a blue world's dust blue, though never as blue as its light. Over dark ground it pales less,
// or it would stand there like a cloud with a lamp in it.
export function dustColour(kind, c, light) {
  // (powder in the air is whiter than the snow it came off, though it has half of the light's colour, or it would glow at dusk)
  if (kind === 'snow') {
    const most = Math.max(...light, 1e-3);
    return SNOW.map((v, k) => v * (0.37 + 0.63 * Math.min(1, most)) * (0.5 + (0.5 * light[k]) / most));
  }
  const bright = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2],
    green = kind === 'grass' || (c[1] > c[0] * 1.04 && c[1] > c[2] * 1.04),
    lit = dimmed(c.map((v, k) => (green ? EARTH[k] * bright + (v - EARTH[k] * bright) * GREEN : v) * 1.7 * light[k])),
    pale = KINDS[kind].pale * Math.min(1, 0.4 + 1.2 * Math.max(...lit)),
    air = dimmed(light),
    d = lit.map((v, k) => v + (air[k] - v) * pale);
  if (d[2] > Math.max(d[0], d[1])) {
    const grey = 0.3 * d[0] + 0.59 * d[1] + 0.11 * d[2];
    for (let k = 0; k < 3; k++) d[k] += (grey - d[k]) * 0.35;
  }
  d[2] = Math.max(d[2], Math.min(d[0], d[1]) * 0.62);
  d[1] = Math.min(d[1], (d[0] + d[2]) / 2 + 0.03);
  return d;
}

// The mean colour of a ground texture (0 to 1 each), or null.
async function meanColour(name) {
  const d = (await smallsOf(name))?.high8;
  if (!d) return null;
  const sum = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k] / 255 / 64;
  return sum;
}

const rnd = () => Math.random() - 0.5,
  between = ([a, b]) => a + (b - a) * Math.random(),
  clamp = v => (v < 0 ? 0 : v > 1 ? 1 : v);

// How much of puff `p`, `size` across, shows: little of it where it lies between the view at `eye` and the pilot's own
// craft `own` ({ x, y, z, r }), so that never hides behind its own spray.
export function clearOf(own, eye, p, size) {
  if (!own) return 1;
  const dx = own.x - eye.x,
    dy = own.y - eye.y,
    dz = own.z - eye.z,
    x = p.x - eye.x,
    y = p.y - eye.y,
    z = p.z + size * 0.35 - eye.z,
    k = (x * dx + y * dy + z * dz) / (dx * dx + dy * dy + dz * dz || 1);
  if (k <= 0 || k > 1.05) return 1;
  const off = Math.hypot(x - dx * k, y - dy * k, z - dz * k);
  // (`size` is half its width: whole again once its edge is off the craft)
  return 0.05 + 0.95 * clamp((off - own.r * k * 0.6) / (size * 0.85 + 2)) ** 1.5;
}

// What the engines of craft `u` blow on the ground with: { half, mid, back, power, nozzles }: half the width of their row, where
// its middle is beside the craft's and how far behind it, how strong they are by the size of their mouths (an X-wing's are 1),
// and each of them, { x, y, wide }.
const washes = new WeakMap(); // by craft type
const XWING = 2.5; // the side of a square as large as its four engines
export function washOf(u) {
  const known = washes.get(u.type);
  if (known) return known;
  const r = Math.max(5, Math.min(24, u.visualRadius || 10)),
    model = u.type?.str?.('Space_Model_Name') || '',
    data = u.rawModel || (model ? getModelData(model) : null),
    s = u.scale || 1;
  let nozzles = [];
  if (data?.meshes) nozzles = nozzlesFor(data, engineNozzlesForUnit(u).map(p => ({ ...p, x: p.x / s, y: p.y / s, z: p.z / s })), null, false, model).map(n => ({ x: n.x * s, y: n.y * s, wide: n.wide * s, area: n.wide * n.tall * s * s }));
  // (none known, or it has none: by its size)
  if (!nozzles.length) nozzles = enginePlaces(u, r, r).list.map((p, _, all) => ({ x: p.x, y: p.y, wide: r * 0.2, area: ((XWING * r) / 11) ** 2 / all.length }));
  const left = Math.min(...nozzles.map(n => n.y - n.wide / 2)),
    right = Math.max(...nozzles.map(n => n.y + n.wide / 2)),
    sum = f => nozzles.reduce((t, n) => t + f(n), 0),
    wash = { half: Math.min(24, (right - left) / 2), mid: (left + right) / 2, back: sum(n => n.x) / nozzles.length, nozzles, ...washBy(Math.sqrt(sum(n => n.area)) / XWING) };
  wash.back = Math.min(0, wash.back + wash.ahead);
  if (data?.meshes && u.type) washes.set(u.type, wash);
  return wash;
}

export class LandKick {
  // `light` is how bright the land is lit (red, green, blue).
  // `day`: how strong the sun is, 0 to 1.
  constructor(land, light, day = 1) {
    this.land = land;
    this.light = light;
    this.day = day;
    this.ground = []; // by texture layer: { kind, colour }
    this.puffs = [];
    this.owed = new WeakMap();
    this.loose = new WeakMap(); // craft -> the loose ground it was last over, and how long ago
    this.frames = 0;
    this.wake = null; // what craft leave on water (sfwaterwake.js), when the view has made one
  }
  async ready() {
    const t = this.land.source.terrain,
      seen = new Map();
    // (all asked for at once)
    for (const i of new Set(t.layerIndex)) smallsOf(t.layers[i]?.texture || '');
    for (const i of new Set(t.layerIndex)) {
      const L = t.layers[i];
      if (!L) continue;
      if (!seen.has(L.texture)) seen.set(L.texture, await meanColour(L.texture));
      const c = (seen.get(L.texture) || [0.5, 0.45, 0.4]).map((v, k) => v * (L.diffuse?.[k] ?? 1)),
        most = Math.max(...c),
        // (nothing known by name: green ground is grass, bright grey is snow, the rest dust)
        kind = kindOf(L) || (c[1] === most && c[1] > c[0] * 1.08 ? 'grass' : Math.min(...c) > 0.62 ? 'snow' : 'dust');
      // (`blade`: the bits of grass torn off, in its own colour)
      this.ground[i] = { kind, blade: kind === 'grass' && c.map((v, k) => Math.min(1, v * 1.7 * this.light[k])), colour: dustColour(kind, c, this.light).map(v => v * (kind === 'snow' ? 1 : DARK + (SUNNY - DARK) * this.day)) };
    }
    // (the land game's water is water, lava or ice: terrain.js)
    const wet = FOAM.map((v, k) => v * (0.55 + 0.45 * Math.min(1, Math.max(...this.light))));
    this.water = { 2: { kind: 'lava', colour: [0.2, 0.16, 0.15] }, 3: { kind: 'snow', colour: wet } }[t.water?.mode] || { kind: 'water', colour: wet };
  }
  // What lies at (x, y).
  at(x, y) {
    const land = this.land;
    if (land.water !== null && land.heightAt(x, y) < land.water) return this.water;
    return this.ground[land.source.terrain.layerIndex[land.grid.cellAt(x, y)]] || this.ground.find(Boolean) || this.water;
  }
  puff(G, x, y, z, vx, vy, vz, size, strength) {
    if (this.puffs.length >= PUFFS) return;
    const K = KINDS[G.kind];
    if (G.kind === 'water') {
      const sheet = Math.random() < SPLASH.sheets;
      this.puffs.push({ G, x, y, z, vx, vy, vz: vz * (sheet ? 0.9 : 0.6), size: size * (sheet ? SPLASH.size[0] + SPLASH.size[1] * Math.random() : 0.9), thick: strength * (sheet ? SPLASH.thick : SPLASH.mist), grow: sheet ? size * 0.7 : K.grow * (0.7 + 0.6 * Math.random()), life: (sheet ? SPLASH.life : K.life) * (0.7 + 0.6 * Math.random()), age: 0, spin: Math.random() * 6.3, turn: rnd() * 0.6, cell: (sheet ? CELL.spray : CELL.mist) + ((Math.random() * 2) | 0), bit: 0, tall: sheet ? 0.7 + 0.7 * Math.random() : 0, shade: 0.95 + 0.2 * Math.random() });
      return;
    }
    this.puffs.push({ G, x, y, z, vx, vy, vz, size, thick: K.thick * strength, grow: K.grow * (0.7 + 0.6 * Math.random()), life: K.life * (0.7 + 0.6 * Math.random()), age: 0, spin: Math.random() * 6.3, turn: rnd() * 0.9, cell: CELL.smoke + ((Math.random() * 4) | 0), bit: 0, shade: 0.9 + 0.2 * Math.random() });
  }
  bit(G, x, y, z, vx, vy, vz) {
    if (this.puffs.length >= PUFFS) return;
    const wet = G.kind === 'water';
    this.puffs.push({ G, x, y, z, vx, vy, vz, size: wet ? 0.18 + 0.32 * Math.random() : 0.3 + 0.35 * Math.random(), thick: 0.9, grow: 0, life: 0.6 + 0.7 * Math.random(), age: 0, spin: Math.random() * 6.3, turn: rnd() * 14, cell: wet ? CELL.smoke : CELL.shard, bit: 1, shade: 0.8 + 0.4 * Math.random() });
  }
  // A grain of the ground itself: dark, thrown low and soon down again.
  grain(G, x, y, z, vx, vy) {
    if (this.puffs.length >= PUFFS) return;
    const { shade, up, size } = GRAIN;
    this.puffs.push({ G, x, y, z, vx, vy, vz: between(up), size: between(size), thick: 0.95, grow: 0, life: 0.9, age: 0, spin: Math.random() * 6.3, turn: rnd() * 14, cell: CELL.shard, bit: 1, falls: GRAIN.fall, bare: true, shade: between(shade) });
  }
  // Something of `size` across meets the ground at (x, y): a shot, a crash, a blast.
  burst(x, y, size, strength = 1) {
    const G = this.at(x, y),
      K = KINDS[G.kind],
      z = this.land.surfaceAt(x, y),
      n = Math.min(16, 3 + Math.round(size / 3)),
      f = Math.sqrt(size / 6);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.3,
        w = (4 + 12 * Math.random()) * f;
      this.puff(G, x + rnd() * size * 0.3, y + rnd() * size * 0.3, z + 1, Math.cos(a) * w, Math.sin(a) * w, K.up * (0.6 + 1.6 * Math.random()) * f * (G.kind === 'water' ? 1.3 : 1), size * 0.28, 1.6 * strength);
    }
    for (let i = 0; i < n * 0.8; i++) {
      const a = Math.random() * 6.3,
        w = 14 * Math.random() * f;
      this.bit(G, x, y, z + 1, Math.cos(a) * w, Math.sin(a) * w, (12 + 26 * Math.random()) * f);
    }
    if (G.kind === 'water') this.foam(x, y, size * 0.5, 0.6);
  }
  // White water lying on the surface, that spreads.
  foam(x, y, size, strength, vx = 0, vy = 0) {
    if (this.puffs.length >= PUFFS) return;
    this.puffs.push({ G: this.water, x, y, z: this.land.water + 0.4, vx, vy, vz: 0, size, thick: 0.8 * strength, grow: 10, life: 2.6 + Math.random(), age: 0, spin: Math.random() * 6.3, turn: 0, cell: CELL.smoke + ((Math.random() * 4) | 0), bit: 2, shade: 1 });
  }
  // Where craft `u` blows on what is `under` units below it, for one puff: { back, side } from its middle,
  // `back` behind it. Its engines blow astern and down, so the higher it is, the farther behind it that lands.
  blown(u, under, { nozzles, half, power } = washOf(u)) {
    const r = Math.max(5, Math.min(24, u.visualRadius || 10)),
      lean = Math.cos(u.roll || 0),
      down = Math.max(0, under) * 0.35;
    // (some of it: the air that rolls up off its wing tips)
    if (Math.random() < 0.3) return { back: r * (0.6 + 0.5 * Math.random()) + down * 0.7, side: (Math.random() < 0.5 ? -1 : 1) * Math.max(r * 0.85, half) * lean, tip: true };
    // (the wider an engine, the more of it, all along its mouth)
    let at = Math.random() * nozzles.reduce((t, n) => t + n.wide, 0);
    const n = nozzles.find(({ wide }) => (at -= wide) <= 0) || nozzles[0];
    return { back: Math.max(0, -n.x) + r * 0.5 + down, side: (n.y + rnd() * n.wide) * lean + rnd() * 5 * power };
  }
  // The low craft of this frame.
  fly(world, dt, eye) {
    const land = this.land;
    land.under = null;
    this.own = null;
    this.inside = false;
    for (const u of world.units) {
      if (!u.isFighter || u.dead || !((u.speed || 0) > KICK.slow) || (u.hyper && !u.hyper.shown)) continue;
      const far = Math.hypot(u.x - eye.x, u.y - eye.y, u.z - eye.z);
      if (far > KICK.far) continue;
      const g = land.surfaceAt(u.x, u.y),
        up = clamp((KICK.high - (u.z - g)) / (KICK.high - KICK.low));
      if (!up) continue;
      const v = u.speed,
        wash = washOf(u),
        strong = wash.power ** 0.9,
        going = clamp((v - KICK.slow) / (KICK.fast - KICK.slow)),
        usual = up ** 1.3 * (0.35 + 0.65 * going) * (v > KICK.fast * 1.2 ? 1.25 : 1),
        here = this.at(u.x, u.y),
        under = here.kind,
        powder = under === 'snow' ? going * clamp((POWDER.gone - v) / (POWDER.gone - POWDER.full)) : 0,
        s = usual + powder * Math.max(0, POWDER.s * up - usual),
        wide = 1 + POWDER.wide * powder;
      // (for the sound of it: sfflightfeel.js)
      if (u.id === world.possessedEntityId) land.under = { kind: under, k: Math.min(1, usual) };
      let owed = (this.owed.get(u) || Math.random()) + (v * dt * (0.35 + 0.65 * s)) / ((KICK.gap * (u.id === world.possessedEntityId ? 0.6 : 1 + far / 420)) / Math.sqrt(wash.power));
      const n = Math.min(8, Math.floor(owed));
      this.owed.set(u, owed - Math.floor(owed));
      const c = Math.cos(u.heading),
        q = Math.sin(u.heading),
        // (the craft as it is drawn: between two steps of the battle that is behind where the battle has it)
        m = u.obj?.visible ? u.obj.matrix.elements : null,
        // (the pilot's own: the view is right behind it, so it stays lower, opens to the sides and thins over it: clearOf)
        own = u.id === world.possessedEntityId,
        // (from its cockpit it is not drawn at all: the view is where it is)
        inside = own && !m && far < 60,
        ux = m ? m[12] : inside ? eye.x : u.x,
        uy = m ? m[13] : inside ? eye.y : u.y;
      this.inside ||= inside;
      if (own && m) this.own = { x: ux, y: uy, z: m[14], r: Math.max(5, Math.min(24, u.visualRadius || 10)) };
      if (inside) this.past(u, s, dt, eye, g);
      if (this.wake && under === 'water') {
        if (far < WAKES) this.wake.follow(u, { x: ux, y: uy, z: g }, { heading: u.heading, speed: v, high: (m ? m[14] : u.z) - g, lean: Math.sin(u.roll || 0) * Math.cos(u.pitch || 0), share: Math.min(1, s), wash, isOwn: own });
        continue;
      }
      let loose = this.loose.get(u);
      if (under !== 'paved' && under !== 'water') this.loose.set(u, (loose = { G: here, since: 0 }));
      else if (loose) loose.since += dt;
      const drags = loose ? 1 - loose.since / LINGERS : 0;
      for (let i = 0; i < n; i++) {
        const { back: astern, side: beside, tip } = this.blown(u, u.z - g, wash),
          back = astern + (v * dt * (i + Math.random())) / n,
          side = beside < 0 ? -1 : 1,
          x = ux - c * back - q * beside,
          y = uy - q * back + c * beside,
          there = this.at(x, y),
          G = there.kind === 'paved' && Math.random() < drags ? loose.G : there,
          K = KINDS[G.kind],
          // (the higher the craft, the taller the column its wash stirs up under it)
          z = land.surfaceAt(x, y) + Math.random() * Math.max(0, u.z - g - 9) * 0.75,
          out = side * K.out * (0.5 + 0.8 * Math.random()) * (0.6 + 0.6 * s) * (own ? 1.7 : 1) * wide * wash.out,
          // (the wash drags it along behind the craft for a moment, the harder the faster: left to stand, it would be past
          // the view before it shows)
          on = v - Math.min(v * 0.6, 95 + 55 * Math.random());
        this.puff(G, x, y, z + 1, c * on - q * out, q * on + c * out, K.up * (0.35 + 0.9 * Math.random()) * (0.5 + 0.7 * s) * (own ? 0.65 : 1) * (tip ? 1.35 : 1) * wash.high, (5 + 4 * s) * wide * strong * (tip ? 0.7 : 1), s);
        // (it curls inward over the wing tip)
        if (tip && G.kind !== 'water') this.puffs.at(-1).turn = -side * (1.6 + Math.random());
        if (K.heavy && far < 700) for (let owes = K.heavy * s; Math.random() < owes; owes--) this.grain(G, x + rnd() * 8, y + rnd() * 8, land.surfaceAt(x, y) + 0.4, c * on * 0.8 - q * out * 0.6, q * on * 0.8 + c * out * 0.6);
        if (far < 700 && Math.random() < K.bits * s) this.bit(G, x, y, z + 1, c * on - q * out, q * on + c * out, 10 + 16 * Math.random());
        if (G.kind === 'water' && far < 1500 && i === 0) this.foam(x, y, 4, s, -q * side * 13, c * side * 13);
      }
    }
  }
  // The few bits of the pilot's own spray that go by its canopy, from `g` (the ground) up to a little under the eye.
  past(u, s, dt, eye, g) {
    const c = Math.cos(u.heading),
      q = Math.sin(u.heading);
    this.way = [c, q, Math.sin(u.pitch || 0)];
    this.passing = (this.passing || 0) + dt * s * (this.at(u.x, u.y).kind === 'water' ? PAST.wet : PAST.many);
    for (; this.passing >= 1; this.passing--) {
      if (this.puffs.length >= PUFFS) return;
      const side = Math.random() < 0.5 ? -1 : 1,
        aside = between(PAST.aside),
        ahead = aside * between(PAST.ahead),
        G = this.at(eye.x + c * ahead - q * aside * side, eye.y + q * ahead + c * aside * side);
      // (it goes by with the canopy, `by`: ahead, aside and up from the eye. Left to fly on its own it would cross the nose
      // whenever the craft turns)
      this.puffs.push({ G, x: eye.x, y: eye.y, z: eye.z, by: [ahead, aside * side, Math.max(g + 1 - eye.z, 5 * Math.random() - 4)], vx: -(40 + 35 * Math.random()), vy: side * (6 + 8 * Math.random()), vz: 6 + 8 * Math.random(), size: 0.2 + 0.2 * Math.random(), thick: 0.95, grow: 0, life: 0.55, age: 0, spin: 0, turn: 0, cell: CELL.smoke + ((Math.random() * 4) | 0), bit: 3, shade: 0.95 + 0.25 * Math.random() });
    }
  }
  draw(world, fx, dt, eye) {
    if (!this.water) return;
    if (dt > 0) this.fly(world, Math.min(dt, 0.1), eye);
    const smoke = fx.smoke,
      land = this.land;
    let n = 0;
    for (const p of this.puffs) {
      p.age += dt;
      if (p.age >= p.life) continue;
      this.puffs[n++] = p;
      const t = p.age / p.life,
        [r, g, b] = p.bit === 1 ? (p.G.kind === 'lava' ? EMBER : (!p.bare && p.G.blade) || p.G.colour) : p.G.colour;
      if (p.bit === 2) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        smoke.add(p.x, p.y, p.z, p.size + p.grow * t, r, g, b, p.thick * (1 - t) * Math.min(1, t * 12), p.cell, p.spin, 1, 0.95, 2, 0, 0, 1);
        continue;
      }
      const slow = Math.exp(-dt * (p.bit ? 0.6 : 1.9)),
        wet = p.G.kind === 'water';
      p.vx *= slow;
      p.vy *= slow;
      p.vz = wet && !p.bit ? p.vz - (p.tall ? SPLASH.fall : 26) * dt : p.bit ? p.vz - (p.falls || 34) * dt : p.vz * slow - 1.2 * dt;
      if (p.by) {
        if (!this.inside) p.age = p.life;
        const [c, q, up] = this.way,
          [ahead, aside, high] = (p.by = [p.by[0] + p.vx * dt, p.by[1] + p.vy * dt, p.by[2] + p.vz * dt]);
        p.x = eye.x + c * ahead - q * aside;
        p.y = eye.y + q * ahead + c * aside;
        p.z = eye.z + high + up * ahead;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
      }
      const low = land.surfaceAt(p.x, p.y) + (p.bit ? 0.2 : 0.6);
      if (p.z < low) {
        if (p.bit) p.age = p.life;
        p.z = low;
        p.vz = 0;
      }
      const away = Math.hypot(p.x - eye.x, p.y - eye.y, p.z - eye.z),
        // (from a cockpit no bit is ever more than a fleck, whoever threw it up)
        size = p.bit ? (this.inside ? Math.min(p.size, away * (p.bit === 3 ? PAST.fleck : FLECK)) : p.size) : p.size + p.grow * (1 - (1 - t) ** 3),
        // (none of it right against the view; the pilot's own view has all of it clear a little farther out)
        near = p.bit === 3 ? clamp((away - 4) / 8) : clamp((away - size * 0.6 - (this.inside ? 7 : 3)) / (this.inside ? 34 : 14)),
        a = p.thick * near * (p.bit ? 1 - t * t : Math.min(1, p.age * 25) * (1 - t) ** 1.3) * (p.bit ? 1 : clearOf(this.own, eye, p, size));
      if (a < 0.008) continue;
      // (those that go by the pilot's own canopy are drawn out along its way)
      if (p.bit === 3) {
        smoke.add(p.x, p.y, p.z, size, r * p.shade, g * p.shade, b * p.shade, a, p.cell, 0, 3.2, 0.92, 1, this.way[0], this.way[1], 0);
        continue;
      }
      // (a sheet of water stands on its foot, and leans the way it is thrown)
      if (p.tall) {
        const l = Math.hypot(p.vx, p.vy) || 1,
          lean = 0.45 * Math.min(1, l / 40);
        smoke.add(p.x, p.y, p.z + size * p.tall * 0.8, size, r * p.shade, g * p.shade, b * p.shade, a, p.cell, 0, p.tall, 0.92, 1, (p.vx / l) * lean, (p.vy / l) * lean, 1);
        continue;
      }
      smoke.add(p.x, p.y, p.z + (p.bit ? 0 : size * 0.35), size, r * p.shade, g * p.shade, b * p.shade, a, p.cell, p.spin + p.turn * p.age, 1, 0.92);
    }
    this.puffs.length = n;
    if (!this.wake) return;
    const { own, sun } = this.wake;
    if (this.own) own.set(this.own.x, this.own.y, this.own.z, this.own.r);
    else own.w = 0;
    this.wake.tint.setRGB(...this.water.colour);
    if (this.sun) sun.set(...this.sun);
    this.wake.step(dt, eye);
  }
}

// Has the renderer's hits and blasts at the ground throw it up too: `sfKick` is the land on show's (sfrender.js), if any.
export function kickHits(renderer) {
  if (renderer.sfKick !== undefined) return;
  renderer.sfKick = null;
  const { hit, explosion } = renderer;
  renderer.hit = function (x, y, z, ...rest) {
    const k = this.sfKick;
    // (a shot on the base's shield is the shield's to show)
    if (k && x !== undefined && k.shield?.(x, y, z || 0, 6, rest[0]) && !(rest[3] > 1)) return;
    if (k && x !== undefined && (z || 0) - k.land.surfaceAt(x, y) < 5) {
      k.burst(x, y, 9, 0.8);
      k.burn?.(x, y);
    }
    return hit.call(this, x, y, z, ...rest);
  };
  renderer.explosion = function (x, y, z, size, ...rest) {
    const k = this.sfKick;
    if (k && x !== undefined) k.shield?.(x, y, z || 0, 25, (size || 20) * 1.6);
    if (k && x !== undefined && (z || 0) - k.land.surfaceAt(x, y) < (size || 20) * 0.7) {
      k.burst(x, y, Math.min(60, (size || 20) * 0.7));
      k.burn?.(x, y, size || 20);
    }
    return explosion.call(this, x, y, z, size, ...rest);
  };
}
