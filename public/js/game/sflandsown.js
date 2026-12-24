// What a land map gets besides its own things, where it has next to none (sfland.js layLand): put into the map's own list
// before the ground is made, so it is spread out, seated, met and drawn as the rest is, and the country past the edges has
// it too. The same on every page. Nothing of three.js here.
import { db } from '../gamedata.js';

const CELL = 20; // (a land map's own grid: sfland.js SRC_CELL)

// For each: `made`, things made of models the mod has, by the thing they are like; `leave`, those of its own that do not
// belong there; `rows`: [things, how many places, on which grounds, how many at each, how far about it, how steep the
// ground may be, tilt, how far they keep from the base]. A place's things are all of one ground.
const SOWN = {
  // Humanity's Retaliation: the highway across the savanna at Tsavo, which its map has as bare sand
  'MP_LAND_TSAVO_HIGHWAY.TED': {
    made: {
      SF_Wreck_Warthog: ['Prop_Crate01', 'UNSC_WARTHOG'],
      SF_Wreck_Scorpion: ['Prop_Crate01', 'UNSC_SCORPION_TANK'],
      SF_Wreck_Cobra: ['Prop_Crate01', 'UNSC_COBRA']
    },
    rows: [
      [['Prop_Tatooine_RockForm00_big', 'Prop_Tatooine_RockForm01_big', 'Prop_Tatooine_RockForm02_big'], 26, /sand|rock/i, 1, 0, 0.5, 0, 260],
      [['Prop_Tatooine_RockForm00', 'Prop_Tatooine_RockForm01', 'Prop_Tatooine_RockForm02'], 60, /sand|rock/i, 3, 130, 0.6, 0, 110],
      [['Prop_Rockform_00', 'Prop_Rockform_01'], 50, /sand|rock/i, 2, 90, 0.6],
      [['Prop_Tatooine_Tree00', 'Prop_Tatooine_Tree00_Cluster'], 60, /sand|rock/i, 3, 160, 0.35],
      [['Prop_Tatooine_Bush00', 'Prop_Tatooine_Bush01', 'Prop_Tatooine_Bush02'], 150, /sand|rock/i, 4, 110, 0.5],
      [['SF_Wreck_Warthog', 'SF_Wreck_Cobra', 'SF_Wreck_Scorpion', 'SF_Wreck_Warthog'], 13, /asphalt/i, 2, 70, 0.12, 12],
      [['Prop_Urban_HalfWall_Side_Small'], 16, /asphalt/i, 2, 60, 0.12],
      [['Prop_Crate02', 'Prop_Crate05', 'Prop_Crate09', 'Prop_Crate13'], 12, /asphalt/i, 3, 34, 0.12]
    ]
  },
  // (gas collectors, of Bespin, hang over its shore)
  '_MP_LAND_AIRBASE.TED': { leave: /GasCollector/i },
  // Republic at War: its fallen bridge, in two crossed pieces, hangs over ground that is drawn larger here
  // (its green country's yellow grass on the snow, too, and its black rocks, small ones of which show as dots)
  '_LAND_PLANET_RHEN_VAR_02.TED': { leave: /RV_PROP_Bridge|Swamp_Grass|Temperate_Weeds|Rock_Asteroid|Volcano_Rock/i },
  // (one of its grasses is pure black, and lies about the base like holes in the ground)
  '_LAND_PLANET_UMBARA_02.TED': { leave: /GroundCover_C/i }
};

export function sow(map, file) {
  const S = SOWN[file.toUpperCase()];
  if (!S) return;
  if (S.leave) map.objects = map.objects.filter(o => !S.leave.test(o.type?.name || ''));
  if (!S.rows) return;
  for (const [name, [like, of]] of Object.entries(S.made || {})) {
    const from = db.type(of);
    if (from && db.type(like)) db.derive(name, db.type(like), { Land_Model_Name: from.str('Land_Model_Name'), Scale_Factor: String(from.num('Scale_Factor', 1)) });
  }
  let s = 0x2f6e2b1;
  const rnd = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    { heights: H, layers, layerIndex, size: n } = map.terrain,
    at = (x, y) => Math.max(1, Math.min(n - 2, Math.round(y / CELL))) * n + Math.max(1, Math.min(n - 2, Math.round(x / CELL))),
    [x0, y0] = map.playMin,
    [x1, y1] = map.playMax,
    out = [];
  for (const [names, many, on, each, about, steep, tilt = 0, room = 0] of S.rows) {
    const types = names.map(t => db.type(t)).filter(Boolean);
    if (!types.length) continue;
    const fits = (x, y) => {
      const k = at(x, y);
      return x > x0 && x < x1 && y > y0 && y < y1 && on.test(layers[layerIndex[k]]?.texture || '') && Math.hypot(H[k + 1] - H[k - 1], H[k + n] - H[k - n]) / (2 * CELL) < steep;
    };
    for (let k = 0, left = many; k < many * 30 && left; k++) {
      const x = x0 + rnd() * (x1 - x0),
        y = y0 + rnd() * (y1 - y0);
      if (!fits(x, y)) continue;
      left--;
      for (let i = 0; i < 1 + Math.floor(rnd() * each); i++) {
        const a = rnd() * Math.PI * 2,
          d = i ? about * (0.4 + 0.6 * rnd()) : 0,
          px = x + Math.cos(a) * d,
          py = y + Math.sin(a) * d;
        if (!fits(px, py)) continue;
        out.push({ type: types[Math.floor(rnd() * types.length)], pos: [px, py, H[at(px, py)]], rot: [(rnd() - 0.5) * tilt, (rnd() - 0.5) * tilt, rnd() * 360], scale: 0.8 + 0.45 * rnd(), room });
      }
    }
  }
  map.objects = [...map.objects, ...out];
}
