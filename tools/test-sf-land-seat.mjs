// The foot of everything on the land maps Deep Strike's Ground Base is fought on matches the ground under it: no part of it
// hangs over the ground, none is buried on one side, and the base's buildings and guns stand on a floor, level. For every
// map of the game or mod, with each side defending. One game a run: `node tools/test-sf-land-seat.mjs [Workshop ID]`, the
// base game without one. Skipped where the mod isn't there.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
import { withMade } from './sf-made.mjs';
import { hangsBy, offEdge, offSpan, standsOn as builtUnder } from './sf-stands.mjs';
import { modDirs } from './sf-mods.mjs';

const GAME_DIR =
    process.env.SWR_GAME ||
    ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', '../Star Wars Empire at War'].find(p => fs.existsSync(p)),
  id = process.argv[2] && process.argv[2] !== 'base' ? process.argv[2] : null,
  WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR || '.', '..', '..', 'workshop', 'content', '32470');
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found (set SWR_GAME)');
if (id && !fs.existsSync(path.join(WORKSHOP, id))) {
  console.log(`skipped: no mod ${id} here`);
  process.exit(0);
}
installMegFetch(openGame(GAME_DIR, id ? modDirs(WORKSHOP, id) : []));
withMade();

const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { getModelData } = await import('../public/js/model.js');
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { landSolidOf } = await import('../public/js/game/collmesh.js');
const { isBrook } = await import('../public/js/game/sfland.js');
const { crowdedBy, fitOf, footOf, stonesOf } = await import('../public/js/game/sflandseat.js');
const { decksOf, SLAB } = await import('../public/js/game/sflandslab.js');
const { baseTypes, layRaid } = await import('../public/js/game/sflandraid.js');
const { isGunStage, ownBase } = await import('../public/js/game/sflandbase.js');
const { partsOf } = await import('../public/js/game/sflandguns.js');
const { SF_SOURCES, sfSource } = await import('../public/js/game/sffactions.js');
// each of its sides defends once
const sidesHere = Object.keys(SF_SOURCES[sfSource()]?.factions || {}),
  pairs = (sidesHere.length > 1 ? sidesHere : ['Empire', 'Rebel']).map((side, i, all) => [all[(i + 1) % all.length], side]);

const TREE = /(?<!s)tree|palm|maple|(?<!s)pine|canopy/i,
  PLANT = /bush|fern|cattail|weed|grass|grnd|groundcover|bamboo|shroom|tulip|plant|vine/i,
  ROCK = /rock|crystal|boulder/i;
// how uneven the ground under a thing `tall` high may be (units)
const LEAST = [
  ['tree', TREE, h => 6 + 0.2 * h],
  ['plant', PLANT, h => 4 + 0.45 * h],
  ['rock', ROCK, h => 4 + 0.65 * h],
  ['building', /./, h => Math.min(65, 4 + 0.75 * h)]
];

// `land` with the ground under (x, y) at a height of `z` and lower: of one of its own shapes that are ground, where one lies
// there (a bridge of snow, or the rocks a map of our own has built up: `held` up by themselves), or else the map's.
function standsOn(land, z) {
  const under = land.groundAt || land.heightAt,
    up = new Set((land.made?.types || []).filter(t => t.held === 'up').map(t => t.name)),
    own = land.things.list.filter(o => o.shape && (o.ground || (up.has(o.type.name) && !isBrook(o.file))));
  if (!own.length) return land;
  return {
    ...land,
    groundAt: (x, y) => {
      let best = under(x, y);
      for (const o of own) {
        if (Math.hypot(o.x - x, o.y - y) > o.wide) continue;
        const T = o.shape.T,
          px = x - o.m[12],
          py = y - o.m[13],
          [a, b, c, d] = [o.m[0], o.m[1], o.m[4], o.m[5]],
          n = a * a + b * b,
          u = (a * px + b * py) / n,
          v = (c * px + d * py) / n;
        for (let i = 0; i < T.length; i += 9) {
          const w = (T[i + 4] - T[i + 7]) * (T[i] - T[i + 6]) + (T[i + 6] - T[i + 3]) * (T[i + 1] - T[i + 7]);
          if (Math.abs(w) < 1e-9) continue;
          const j = ((T[i + 4] - T[i + 7]) * (u - T[i + 6]) + (T[i + 6] - T[i + 3]) * (v - T[i + 7])) / w,
            k = ((T[i + 7] - T[i + 1]) * (u - T[i + 6]) + (T[i] - T[i + 6]) * (v - T[i + 7])) / w;
          if (j < 0 || k < 0 || j + k > 1) continue;
          const h = (j * T[i + 2] + k * T[i + 5] + (1 - j - k) * T[i + 8]) * o.m[10] + o.m[14];
          if (h <= z && h > best) best = h;
        }
      }
      return best;
    }
  };
}

const maps = process.env.MAPS?.split(',') || (await findRaidMaps());
if (!maps.length) {
  console.log('skipped: it has no raid maps');
  process.exit(0);
}
for (const file of maps)
  for (const sides of pairs) {
    const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' };
    await layRaid(map, { starfighterMode: 'deep_strike', teamFactions: sides, seed: 7, sfOptions: { attackerTeam: 0, variant: 'ground', landMap: file } });
    const land = map.sfLand,
      base = new Set(land.base.map(b => b.x + ' ' + b.y)),
      name = `${file}, ${sides[1]} defending`,
      gun = baseTypes(sides[1], map.sfLand.source)[1],
      // (what a map of our own holds over the ground: what lies from bank to bank, by its two ends, what leans, by one, and what hangs)
      held = new Map((land.made?.types || []).map(t => [t.name, t.held])),
      // (in a city one building stands on another)
      ground = land.groundAt || land.heightAt,
      stands = land.city ? builtUnder(land.things.list) : null,
      most = {};
    assert.ok(partsOf(gun), `${name}: its gun ${gun.name} has no turret to fire from`);
    for (const t of land.things.list) {
      if (!t.shape || !footOf(t.shape).at.length) continue;
      const over = t.held ?? held.get(t.type.name);
      if (over === 'edge' || over === 'span') {
        const wrong = (over === 'edge' ? offEdge(t, ground) : offSpan(t, ground, stands(t)));
        assert.ok(!wrong, `${name}: ${t.type.name} at ${t.x | 0}, ${t.y | 0} ${wrong}`);
      }
      if (over === 'ends' || over === 'foot') {
        const { box } = t.shape,
          e = box[3] - box[0] > box[4] - box[1] ? 0 : 1,
          m = t.m,
          long = box[3 + e] - box[e],
          high = [];
        for (const end of [box[e], box[3 + e]]) {
          let air = Infinity;
          for (let i = 0; i < t.shape.T.length; i += 3) {
            const [x, y, z] = t.shape.T.subarray(i, i + 3);
            if (Math.abs((e ? y : x) - end) < 0.2 * long) air = Math.min(air, m[2] * x + m[6] * y + m[10] * z + m[14] - (land.groundAt || land.heightAt)(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13]));
          }
          high.push(air);
        }
        assert.ok((over === 'ends' ? Math.max(...high) : Math.min(...high)) < 0, `${name}: ${t.type.name} at ${t.x | 0}, ${t.y | 0} does not lie on the ground, its ends are ${high.map(v => v.toFixed(1)).join(' and ')} over it`);
      }
      if (over && over !== 'flat') continue;
      const fit = on => fitOf(on, t.shape, t.m, land.water !== null && !TREE.test(t.type.name) && !PLANT.test(t.type.name) && !ROCK.test(t.type.name) && t.wide < 150 ? land.water - 2 : -Infinity),
        plain = fit(land),
        // (what the map's own ground bears needs no look at the shapes on it)
        { gap, sunk } = plain.gap < 0.6 && plain.gap + plain.sunk < 4 ? plain : fit(standsOn(land, t.z + 12)),
        { flat, tall } = footOf(t.shape),
        uneven = gap + sunk - flat * t.scale,
        at = `${name}: ${t.type.name} at ${t.x | 0}, ${t.y | 0}`;
      if (base.has(t.x + ' ' + t.y)) {
        assert.ok(gap < flat * t.scale + 0.6 && uneven < 1, `${at} is not level on the ground (${gap.toFixed(1)} over, ${uneven.toFixed(1)} uneven)`);
        continue;
      }
      if (stands && gap >= 1) {
        const by = hangsBy(t, ground, stands(t));
        assert.ok(by.gap < 1, `${at} hangs ${by.gap.toFixed(1)} over the ground and what is built there`);
        if (by.held) continue;
      }
      // (a stone in a cliff of a map of our own, steeper there than the stone is tall, is let into it from the side: more of it
      // lies in the rock than stands out)
      if (land.made && ROCK.test(t.type.name) && uneven > tall * t.scale) {
        assert.ok(gap < 0.8 * tall * t.scale || gap < 0.35 * sunk, `${at} is not let into the rock it is on (${gap.toFixed(1)} over, ${sunk.toFixed(1)} in it)`);
        continue;
      }
      assert.ok(gap < 1, `${at} hangs ${gap.toFixed(1)} over the ground`);
      // (and each stone of a heap by itself: the higher ones hung in the air)
      if (ROCK.test(t.type.name + ' ' + t.file) && !PLANT.test(t.type.name + ' ' + t.file) && !/crystal/i.test(t.type.name + ' ' + t.file))
        for (const c of stonesOf(t.shape) || []) {
          const m = t.m,
            air = Math.max(...c.ring.map(([x, y, z]) => m[2] * x + m[6] * y + m[10] * z + m[14] - (land.groundAt || land.heightAt)(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13])));
          assert.ok(air < 1, `a stone of ${at} hangs ${air.toFixed(1)} over the ground`);
        }
      if (over === 'flat' || (land.water !== null && land.heightAt(t.x, t.y) < land.water)) continue;
      const [kind, , bears] = LEAST.find(([, is]) => is.test(t.type.name + ' ' + t.file));
      assert.ok(uneven <= bears(tall * t.scale), `${at} is ${uneven.toFixed(1)} deeper in the ground on one side than the other, ${(tall * t.scale) | 0} tall`);
      most[kind] = Math.max(most[kind] || 0, uneven);
    }
    // no two floors meet
    const floors = land.footings.filter(f => f.slab);
    for (const f of floors) {
      const { S, c, s } = f.slab,
        rest = decksOf(floors.filter(g => g !== f));
      for (let j = 0; j < S.ny; j++)
        for (let i = 0; i < S.nx; i++) {
          const u = S.ox + (i + 0.5) * SLAB,
            v = S.oy + (j + 0.5) * SLAB;
          if (S.is(i, j)) assert.equal(rest(f.m[12] + c * u - s * v, f.m[13] + s * u + c * v), 0, `${name}: two floors lie over each other`);
        }
    }
    // all that Halo's bases have stands on a floor, wherever it is, with every foot on it
    for (const f of land.footings) {
      if (id === '1886416517') assert.ok(f.slab, `${name}: all of the base has a floor`);
      // (one let into the ground stands on none of it)
      if (!f.slab || f.sunk) continue;
      const { at } = footOf(f.shape),
        low = Math.min(...at.filter((_, i) => i % 3 === 2)),
        k = Math.hypot(f.m[0], f.m[1]);
      for (let i = 0; i < at.length; i += 3) {
        if ((at[i + 2] - low) * k > 1.5) continue;
        const x = f.m[0] * at[i] + f.m[4] * at[i + 1] + f.m[12],
          y = f.m[1] * at[i] + f.m[5] * at[i + 1] + f.m[13];
        assert.ok(land.deckAt(x, y) > 0, `${name}: a foot is off its floor`);
      }
    }
    // no crate, sandbag or parked craft stands half on a floor
    for (const o of land.stores) {
      const on = land.deckAt(o.x, o.y);
      for (let a = 0; a < 6.28; a += 0.3) assert.equal(land.deckAt(o.x + Math.cos(a) * (o.r - 1), o.y + Math.sin(a) * (o.r - 1)), on, `${name}: ${o.type.name} is half off a floor at ${o.x | 0}, ${o.y | 0}`);
    }
    // nothing of the map's stands in the base's buildings, or against them
    const own = new Set([...land.base, ...land.stores, ...land.standing].map(b => b.x + ' ' + b.y));
    for (const t of land.things.list) if (t.shape && !own.has(t.x + ' ' + t.y)) assert.ok(!crowdedBy(land, t.shape, t.m, 10), `${name}: ${t.type.name} stands against a building at ${t.x | 0}, ${t.y | 0}`);
    for (const s of land.standing) {
      const k = s.type.num('Scale_Factor', 1),
        c = Math.cos(s.heading) * k,
        n = Math.sin(s.heading) * k,
        shape = landSolidOf(getModelData(s.type.str('Space_Model_Name'))),
        { gap, sunk } = fitOf(land, shape, [-n, c, 0, 0, -c, -n, 0, 0, 0, 0, k, 0, s.x, s.y, s.z, 1]),
        flat = footOf(shape).flat * k;
      assert.ok(gap + sunk - flat < 1, `${name}: ${s.type.name} is not level`);
      assert.ok(gap < flat + 4.5, `${name}: ${s.type.name} hangs ${gap.toFixed(1)} over the ground`);
      // (a city has its own squares)
      if (land.city) continue;
      // a building's whole foot is on its floor, but for one on concrete the map has already or with a foot of its own
      const o = land.footings.find(f => f.stage === s.stage && f.m[12] === s.x && f.m[13] === s.y);
      assert.ok(o, `${name}: ${s.type.name} has a foot`);
      if (!isGunStage(s.stage) && !land.beyond.made(land.grid.cellAt(s.x, s.y))) {
        assert.equal(!!o.slab, !(o.look?.none?.includes(s.stage) || ownBase(sides[1])?.grown), `${name}: ${s.type.name} has a floor`);
        for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [0, 0]]) {
          const x = o.x + 0.8 * (o.c * u * o.hu - o.s * v * o.hv),
            y = o.y + 0.8 * (o.s * u * o.hu + o.c * v * o.hv);
          assert.ok(Math.abs(land.heightAt(x, y) - land.heightAt(s.x, s.y)) < 3, `${name}: the ground under ${s.type.name} is level`);
        }
      }
    }
    console.log(name, '- most uneven:', Object.entries(most).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ') || 'nothing');
  }
console.log('ok');
process.exit(0);
