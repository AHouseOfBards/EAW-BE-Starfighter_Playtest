// A ship that comes or goes through a slipspace portal (sfslip.js: Humanity's Retaliation) is only in the battle as far
// as it is through. Every step of a jump, for a craft, a frigate, a capital ship and a command ship of each side: what is
// behind the portal cannot be hit, run into or aimed at and fires nothing, what is through is hit as the same hull is
// anywhere, the ship moves slowly and never jumps, and a joined page works out the same portal. Hyperspace is as it was
// for the base game.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');
const WORKSHOP = process.env.SWR_WORKSHOP || path.join(GAME_DIR, '..', '..', 'workshop', 'content', '32470');

const MOD = process.argv[2];
if (MOD === undefined) {
  // one process per game: the game data is loaded once per process
  const { execFileSync } = await import('node:child_process');
  const ids = ['1886416517', '1463042552'].filter(id => fs.existsSync(path.join(WORKSHOP, id)));
  const self = import.meta.filename || new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1');
  for (const id of ['base', ...ids]) execFileSync(process.execPath, [self, id], { stdio: 'inherit' });
  console.log(`sf slipspace: ok (base${ids.length ? ', ' + ids.join(', ') : ''})`);
  process.exit(0);
}
installMegFetch(openGame(GAME_DIR, MOD === 'base' ? [] : [path.join(WORKSHOP, MOD)]));
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const S = await import('../public/js/game/sim.js');
const { loadMap } = await import('../public/js/ted.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const { preloadModels } = await import('../public/js/model.js');
const F = await import('../public/js/game/sffactions.js');
const { StarfighterMode } = await import('../public/js/game/sfmode.js');
const { slipOf, slipHides, slipHidesPart, jumpSeconds } = await import('../public/js/game/sfslip.js');

const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const map = await loadMap(dynamicName('large', 7));
// (Age of Legends: only the Yuuzhan Vong come this way, and the New Republic through hyperspace)
const AOL = '1463042552';
const FACTIONS = MOD === AOL ? ['Vong', 'New_Republic'] : ['Rebel', 'Empire'];
const names = new Set(),
  seen = new Set();
for (const f of FACTIONS) for (const n of F.fleetTypes(F.fleetForFaction(f), { command: true })) if (db.type(n)) S.modelsForType(db.type(n), null, names, seen);
await preloadModels([...names].filter(Boolean)).catch(() => {});

function newWorld() {
  S.resetEntityIds();
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent: () => {} });
  FACTIONS.forEach((f, j) => w.addPlayer(new S.Player(j, w.addTeam(new S.Team(j, f)), { human: false, difficulty: 'medium', color: new THREE.Color(1), name: 'P' + j })));
  w.starfighterMode = new StarfighterMode(w, 'bf2_fleet_battle');
  return w;
}
const DT = 1 / 30;
const lengthOf = u => (u.model?.box ? (u.model.box.max.y - u.model.box.min.y) * u.scale : 2 * (u.hitA || u.hitRadius));

if (MOD === 'base') {
  const w = newWorld(),
    t = F.fleetTypes(F.fleetForFaction('Rebel')).map(n => db.type(n)).find(x => x && S.sizeClass(x) === 'CAPITAL'),
    u = w.spawn(t, w.players[0], 0, 0, 0.4);
  w.startHyperspace(u);
  assert.equal(slipOf(u), null, 'no portal in the base game');
  let n = 0;
  while (u.hyper && n++ < 400) {
    const f = u.hyper.f + 1;
    w.updateHyper(u, DT);
    if (u.hyper) assert(Math.abs(u.hyper.f - f) < 1e-6, 'hyperspace runs at its own pace');
  }
  assert.equal(n, 150, 'and lasts as long as it did');
  console.log('  base: hyperspace as it was');
  process.exit(0);
}

// One of each size and side, the longest of its kind.
const picks = [];
for (const [side, f] of FACTIONS.entries()) {
  const types = F.fleetTypes(F.fleetForFaction(f), { command: true }).map(n => db.type(n)).filter(Boolean);
  const w = newWorld();
  const made = types.map(t => {
    const e = w.spawn(t, w.players[side], 0, 0, 0);
    const u = e?.isSquad ? e.fighters[0] : e;
    return u && { t, long: lengthOf(u), craft: !!u.isFighter };
  }).filter(Boolean).sort((a, b) => a.long - b.long);
  const ships = made.filter(m => !m.craft);
  picks.push(...[made.find(m => m.craft), ships[0], ships[Math.floor(ships.length / 2)], ships.at(-1)].map(m => ({ ...m, side })));
}

const seg = (w, u, x, y, z, dx, dy, dz) => {
  const hit = w.meshStep(u, x, y, z, x + dx, y + dy, z + dz),
    hull = w.meshStepNormal(u, x, y, z, x + dx, y + dy, z + dz, null);
  return [hit, hull];
};
let rays = 0,
  hidden = 0,
  met = 0,
  other = 0;
if (MOD === AOL) {
  const w = newWorld(),
    p = picks.find(q => q.side === 1 && !q.craft),
    u = w.spawn(p.t, w.players[1], 0, 0, 0.4);
  w.startHyperspace(u);
  assert.equal(slipOf(u), null, 'a side with no portals of its own jumps through hyperspace');
}
for (const { t, side, long, craft } of picks.filter(p => MOD !== AOL || p.side === 0))
  for (const out of [false, true]) {
    const w = newWorld(),
      made = w.spawn(t, w.players[side], 300, -200, 0.7),
      u = made.isSquad ? made.fighters[0] : made,
      // the same ship lying still, to compare its hull with
      twin0 = newWorld().spawn(t, w.players[side], 0, 0, 0.7),
      twin = twin0.isSquad ? twin0.fighters[0] : twin0,
      tx = u.x,
      ty = u.y,
      what = `${t.name} ${out ? 'leaving' : 'arriving'}`;
    u.pitch = 0.5; // (climbing: it goes through level)
    if (out) w.startHyperOut(u);
    else w.startHyperspace(u);
    // (a joined page is sent these, rounded: sfnetwire.js)
    const h = u.hyper,
      page = { ...u, world: w, isSquad: false, isFighter: u.isFighter, model: u.model, hyper: { f: h.f, tx: Math.fround(h.tx), ty: Math.fround(h.ty), h: Math.round(h.h * 10430) / 10430, shown: h.shown, out } };
    const P = slipOf(u),
      Q = slipOf(page);
    assert(P, `${what}: has a portal`);
    assert(Math.hypot(P.x - Q.x, P.y - Q.y) < 0.02 + long * 2e-4 && Math.abs(P.T - Q.T) < 1e-6, `${what}: a joined page has the same portal`);
    const fx = Math.cos(u.heading),
      fy = Math.sin(u.heading),
      size = Math.max(4, P.B, P.C) * 3;
    let steps = 0,
      last = null,
      shownAt = 0,
      through = out ? 1 : 0,
      top = 0;
    while (u.hyper && !u.dead && steps < 700) {
      w.updateHyper(u, DT);
      steps++;
      if (!u.hyper || u.dead) break;
      if (!u.hyper.shown) {
        assert.equal(w.meshStep(u, u.x - fx * long, u.y - fy * long, u.z, u.x + fx * long, u.y + fy * long, u.z), -1, `${what}: nothing to hit before it shows`);
        continue;
      }
      shownAt ||= steps;
      if (last) {
        const d = (u.x - last.x) * fx + (u.y - last.y) * fy,
          pace = (long / P.ta) * DT;
        assert(d > -1e-6, `${what}: it goes forward`);
        assert(d < (craft ? 160 * DT : pace * 1.2) + 1e-6, `${what}: never faster than its pace (${d} a step)`);
        top = Math.max(top, d / DT);
      }
      last = { x: u.x, y: u.y };
      // how much of its length is through
      const box = u.model.box,
        bow = -box.min.y * u.scale,
        stern = box.max.y * u.scale,
        at = s => (u.x + fx * s - P.x) * P.nx + (u.y + fy * s - P.y) * P.ny;
      const share = [...Array(41)].filter((_, i) => at(-stern + ((bow + stern) * i) / 40) >= 0).length / 41;
      if (out) assert(share <= through + 1e-9, `${what}: goes in and stays in`);
      else assert(share >= through - 1e-9, `${what}: comes out and stays out`);
      through = share;
      if (share < 1) assert(Math.abs(u.pitch || 0) < 1e-3, `${what}: level as it goes through (${u.pitch})`);
      if (steps % 7) continue;
      Object.assign(twin, { x: u.x, y: u.y, z: u.z, heading: u.heading, pitch: u.pitch, roll: u.roll });
      // Lines across the hull all along it, down through it and from the side, and one from behind the portal.
      for (let i = 0; i <= 24; i++) {
        const s = -stern + ((bow + stern) * (i + 0.37)) / 25.5,
          x = u.x + fx * s,
          y = u.y + fy * s,
          z = u.z + P.dz,
          behind = at(s) < -1e-6;
        const X = twin.x + fx * s,
          Y = twin.y + fy * s,
          Z = twin.z + P.dz;
        for (const [dx, dy, dz] of [[0, 0, size], [-fy * size, fx * size, 0]]) {
          const got = seg(w, u, x + dx, y + dy, z + dz, -2 * dx, -2 * dy, -2 * dz),
            whole = seg(twin.world, twin, X + dx, Y + dy, Z + dz, -2 * dx, -2 * dy, -2 * dz);
          rays++;
          if (behind) {
            hidden++;
            assert.deepEqual(got, [-1, -1], `${what}: hit ${(-at(s)).toFixed(1)} behind its portal`);
          } else {
            for (let k = 0; k < 2; k++) if (whole[k] < 0 !== got[k] < 0 || Math.abs(whole[k] - got[k]) > 1e-3) other++;
            if (got[1] >= 0) met++;
          }
        }
        assert.equal(slipHides(u, x, y), at(s) < 0);
      }
      // Along the ship, from its hidden end to the other: the first thing met is not behind the portal.
      const a = at(-stern) < at(bow) ? -1 : 1,
        x0 = u.x + fx * a * long * 1.5,
        y0 = u.y + fy * a * long * 1.5,
        [k] = seg(w, u, x0, y0, u.z + P.dz, -fx * a * long * 3, -fy * a * long * 3, 0);
      if (k >= 0) assert((x0 - fx * a * long * 3 * k - P.x) * P.nx + (y0 - fy * a * long * 3 * k - P.y) * P.ny > -long * 1e-3, `${what}: met behind its portal`);
      // Its guns and systems.
      for (const hp of u.hardpoints) if (slipHidesPart(hp)) assert(!hp.targetable, `${what}: a hidden hardpoint can be aimed at`);
      // Its middle is where it is aimed at as a whole.
      assert.equal(S.inJump(u), slipHides(u, u.x, u.y), `${what}: aimed at only when its middle is through`);
      // A blast behind the portal does it no harm.
      const hp0 = u.health,
        sh0 = u.shield,
        s = at(-stern) < 0 ? -stern : at(bow) < 0 ? bow : null;
      if (s !== null) {
        w.areaDamage(u.x + fx * s, u.y + fy * s, long, 50, 'Damage_Default', w.players[1 - side], { z: u.z });
        assert(u.health === hp0 && u.shield === sh0, `${what}: a blast behind the portal reaches it`);
      }
    }
    const took = steps * DT;
    assert(out ? u.dead : !u.hyper && !u.dead, `${what}: the jump ends`);
    if (!out) assert(Math.hypot(u.x - tx, u.y - ty) < 1e-6, `${what}: it ends in its place`);
    assert(Math.abs(took - (out ? P.T : jumpSeconds({ ...u, hyper: h, world: w, isFighter: u.isFighter, isSquad: false }))) < 0.1, `${what}: takes as long as it says (${took})`);
    console.log(`  ${what}: ${Math.round(long)} long, ${P.T.toFixed(1)} s at up to ${Math.round(top)} a second`);
  }
assert(other === 0, `what is through is hit as the same hull is anywhere (${other} of ${rays} lines not)`);
assert(hidden > 500 && met > 300, `enough was tried (${hidden} behind, ${met} hits)`);

// A battle round one arriving: nothing it fires starts behind the portal, and a craft flown into each half.
{
  const big = picks.filter(p => p.side === 0 && !p.craft).at(-2),
    w = newWorld(),
    u = w.spawn(big.t, w.players[0], 0, 0, 0);
  const foes = [0.3, 0.9, 1.6].map((k, i) => w.spawn(picks.find(p => p.side === 1 && !p.craft).t, w.players[1], big.long * k, (i % 2 ? 1 : -1) * 500, 0));
  w.startHyperspace(u);
  let shots = 0;
  const add = w.addShot.bind(w);
  w.addShot = m => {
    if (m.from === u && u.hyper) {
      shots++;
      const S0 = slipOf(u);
      assert((m.x - S0.x) * S0.nx + (m.y - S0.y) * S0.ny > -30, 'a gun behind the portal fired');
    }
    return add(m);
  };
  for (let n = 0; n < 600 && u.hyper; n++) {
    for (const o of [u, ...foes]) o.health = o.maxHealth;
    w.update(DT);
    if (u.hyper?.shown && !slipHides(u, u.x, u.y)) assert(w.obstacles.includes(u), 'what is through is in the way');
  }
  console.log(`  ${shots} shots fired while coming through, none from behind`);
  // destroyed halfway
  const v = w.spawn(big.t, w.players[0], 0, 0, 0);
  w.startHyperspace(v);
  while (!v.hyper.shown || slipHides(v, v.x + 1, v.y)) w.updateHyper(v, DT);
  v.sfNoWreck = true;
  w.kill(v, w.players[1]);
  assert(v.dead, 'a ship can be lost halfway through');
  w.update(DT);
}
console.log(`  ${MOD}: ${rays} lines, ${hidden} of them behind a portal, ${met} hits on what was through`);
process.exit(0);
