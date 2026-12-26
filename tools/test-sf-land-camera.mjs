// No camera of a ground raid is under the ground, in the water, in a hill or in a building, and no hill hides what it shows:
// every style of the cutscenes' shots (sfcinema.js), of every building of the base from all round and of craft low over the
// land, on every map of the game or mod with each side defending, in steps as they are drawn. And the base itself: each gun
// and building stands on its ground where its mark is, in the battle and on a page that is told of it.
// And a craft flown low under the trees has the chase and the cinematic views under them with it: none goes from
// under a tree to over it, or back, from one frame to the next, and no tree is between them for long. A camera that is put
// there by something else stays where it was put, and a cutscene's shot of such a craft rises over the trees in one move
// and does not go up and down with each of them. One game a run:
// `node tools/test-sf-land-camera.mjs [Workshop ID]`, the base game without one. Skipped where the mod isn't there.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';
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

const { loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const THREE = await import('../public/vendor/three/build/three.module.js');
const { getModelData } = await import('../public/js/model.js');
const { findRaidMaps } = await import('../public/js/game/sfmodes.js');
const { landSolidOf } = await import('../public/js/game/collmesh.js');
const { divePlace, landRaidMethods, layRaid, RAID } = await import('../public/js/game/sflandraid.js');
const { ownBase } = await import('../public/js/game/sflandbase.js');
const { SF_SOURCES, sfFactionOffer, sfSource } = await import('../public/js/game/sffactions.js');
const { frameShot, stylesFor } = await import('../public/js/game/sfcinema.js');
const { clientMethods } = await import('../public/js/game/sfnetclient.js');
const { ClearView, ownCraft } = await import('../public/js/game/sflandcam.js');
globalThis.document ||= { addEventListener() {}, removeEventListener() {}, pointerLockElement: null };
const { ChaseView } = await import('../public/js/game/chaseview.js');

const maps = await findRaidMaps(),
  sidesOf = Object.keys(SF_SOURCES[sfSource()]?.factions || { REBEL: 1, EMPIRE: 1, UNDERWORLD: 1 }).filter(f => sfFactionOffer(f).ok);
if (!maps.length || !sidesOf.length) {
  console.log(`skipped: it has no ${maps.length ? 'side of ours' : 'raid maps'}`);
  process.exit(0);
}
const DT = 1 / 20,
  cam = new THREE.PerspectiveCamera(50, 1.78, 1, 60000),
  _d = new THREE.Vector3();
let shots = 0,
  raised = 0,
  most = 0,
  woods = 0,
  shotJump = 0;

// Flies a craft straight and low through gaps in the trees of `land`, and looks at it as the page does.
function underTrees(land, name) {
  const SPEED = 130,
    LONG = 420,
    size = 13;
  let r = 5;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647),
    roofed = (x, y, z) => land.things.hit(x, y, z + 300, x + 0.01, y, z) >= 0;
  for (let i = 0, n = 0; i < 6000 && n < 12; i++) {
    const x = (rnd() * 1.6 - 0.8) * land.halfX,
      y = (rnd() * 1.6 - 0.8) * land.halfY,
      h = rnd() * 6.28,
      c = Math.cos(h),
      s = Math.sin(h),
      z = Math.max(...[0, 0.25, 0.5, 0.75, 1].map(k => land.surfaceAt(x + c * LONG * k, y + s * LONG * k))) + 18;
    // (room for its wings all the way, and trees over part of it)
    if ([-10, 0, 10].some(o => [-4, 6].some(u => land.hit(x - s * o, y + c * o, z + u, x - s * o + c * LONG, y + c * o + s * LONG, z + u) >= 0))) continue;
    if (![0.4, 0.5, 0.6, 0.7].some(k => roofed(x + c * LONG * k, y + s * LONG * k, z) && land.things.met.plant)) continue;
    n++;
    woods++;
    for (const mode of ['chase', 'cine5', 'cine6', 'cine9']) {
      const chase = new ChaseView({}),
        view = new ClearView(land),
        what = `${name}: ${mode} of a craft under the trees at ${x | 0}, ${y | 0}, heading ${h.toFixed(2)}`;
      Object.assign(chase, { on: true, k: 1, showReticle() {} });
      chase.fit(size);
      chase.dist = size * 3.8;
      let was = null,
        behind = 0,
        now = 1000;
      for (let d = 60; d < LONG; d += SPEED / 60) {
        const u = { x: x + c * d, y: y + s * d, z };
        chase.setFlightPose(u.x, u.y, u.z, h, 0, 0, mode, 0.66, 0, 0, 0, 0, 'X-Wing', SPEED);
        chase.frameAt = now += 1000 / 60;
        chase.frame(cam, 0, 0, 0, null, null, { sfLand: land, starfighterMode: {}, units: [], meshStepNormal: () => -1 });
        view.step(cam, 1 / 60, ownCraft(chase));
        const p = cam.position,
          at = [p.x - u.x, p.y - u.y, p.z - u.z];
        if (was) assert.ok(Math.hypot(...at.map((v, k) => v - was[k])) < 9, `${what} jumps by ${at.map((v, k) => (v - was[k]).toFixed(0))} at ${d | 0}`);
        was = at;
        behind = land.things.hit(u.x, u.y, u.z, p.x, p.y, p.z) >= 0 && land.things.met.plant ? behind + 1 : 0;
        assert.ok(behind < 24, `${what} has a tree in front of it for ${(behind / 60).toFixed(1)} s at ${d | 0}`);
      }
    }
    // a camera with no craft of the pilot's in it, that says nothing of what it shows: along the same way, twice as fast
    const free = new ClearView(land);
    for (let d = 0; d < LONG; d += SPEED / 30) {
      cam.position.set(x + c * d, y + s * d, z);
      free.step(cam, 1 / 60);
      assert.ok(cam.position.distanceTo(_d.set(x + c * d, y + s * d, z)) < 0.01, `${name}: a camera put under the trees at ${x + c * d | 0}, ${y + s * d | 0} is moved by ${(cam.position.z - z).toFixed(0)}`);
    }
    // and a cutscene's shots of the craft
    for (const style of stylesFor({ isFighter: true }))
      for (const side of [0.65, -0.65]) {
        const u = { isFighter: true, x, y, z, heading: h, speed: SPEED, visualRadius: 9 },
          shot = { unit: u, side, style, dur: 4 },
          view = new ClearView(land),
          what = `${name}: ${style} of a craft under the trees at ${x | 0}, ${y | 0} from ${side}`;
        let up = null,
          turned = null, // the height it last turned back from, and which way it goes
          way = 0,
          turns = 0,
          moved = null,
          behind = 0;
        for (let t = 0; t < 4; t += 1 / 60) {
          u.x = x + c * SPEED * t;
          u.y = y + s * SPEED * t;
          u.z = Math.max(z, land.surfaceAt(u.x, u.y) + 18);
          frameShot(cam, shot, t);
          const was = up,
            from = cam.position.clone(),
            before = moved;
          view.step(cam, 1 / 60);
          const q = cam.position;
          moved = q.clone().sub(from);
          up = moved.z;
          // (it stays with the craft under the trees: none hides it for long, and it is never far over it)
          behind = land.things.hit(u.x, u.y, u.z, q.x, q.y, q.z) >= 0 && land.things.met.plant ? behind + 1 : 0;
          assert.ok(behind < 24, `${what} has a tree in front of it for ${(behind / 60).toFixed(1)} s, ${t.toFixed(2)} s in`);
          cam.getWorldDirection(_d);
          const off = _d.angleTo(from.set(u.x, u.y, u.z).sub(q));
          assert.ok(off < 0.13, `${what} leaves the craft ${off.toFixed(2)} from the middle of the picture, ${t.toFixed(2)} s in`);
          if (was === null) {
            turned = up;
            continue;
          }
          shotJump = Math.max(shotJump, moved.distanceTo(before));
          assert.ok(moved.distanceTo(before) < 9, `${what} jumps by ${moved.distanceTo(before).toFixed(0)}, ${t.toFixed(2)} s in`);
          if (way * (up - turned) >= 0 && way) turned = up;
          else if (Math.abs(up - turned) > 6) {
            if (way) turns++;
            way = Math.sign(up - turned);
            turned = up;
          }
        }
        assert.ok(turns < 3, `${what} goes up and down ${turns} times`);
      }
  }
}
for (const file of maps)
  for (const def of sidesOf) {
    const map = { objects: [], playMin: [-1, -1], playMax: [1, 1], file: 'x' };
    await layRaid(map, { starfighterMode: 'deep_strike', teamFactions: [sidesOf.find(s => s !== def), def], seed: 11, sfOptions: { attackerTeam: 0, variant: 'ground', landMap: file } });
    const land = map.sfLand,
      name = `${file}, ${def} defending`,
      subjects = [];
    if (def === sidesOf[0]) underTrees(land, name);
    assert.equal(land.standing.length, 7, `${name}: four guns, two generators and a command center`);
    for (const s of land.standing) {
      const shape = landSolidOf(getModelData(s.type.str('Space_Model_Name'))),
        k = s.type.num('Scale_Factor', 1),
        c = Math.cos(s.heading) * k,
        n = Math.sin(s.heading) * k,
        at = `${name}: ${s.type.name} at ${s.x | 0}, ${s.y | 0}`;
      // its lowest part, against the ground (or the floor) under that part
      let low = Infinity,
        x0 = Infinity,
        x1 = -Infinity,
        y0 = Infinity,
        y1 = -Infinity;
      for (let i = 0; i < shape.T.length; i += 3) {
        const x = s.x - n * shape.T[i] - c * shape.T[i + 1],
          y = s.y + c * shape.T[i] - n * shape.T[i + 1];
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        low = Math.min(low, s.z + shape.T[i + 2] * k - land.groundAt(x, y));
      }
      const deep = ownBase(def)?.sink?.[s.stage] || 0,
        tall = shape.box[5] * k,
        off = Math.hypot((x0 + x1) / 2 - s.x, (y0 + y1) / 2 - s.y);
      // a page that is told of it (a joined pilot's, and the pilot's own beside the battle's thread) draws it there too: it
      // never moves, so nothing would put its model right later
      const made = {
          x: s.x,
          y: s.y,
          z: 0,
          scale: 1,
          at: null,
          syncObj() {
            this.at = this.z;
          }
        },
        page = { __proto__: clientMethods, byId: new Map(), world: { neutral: {}, modelOpts: { headless: true }, spawn: () => made }, find: () => ({ player: () => null }) };
      page.create(['u', 9, s.type.name, -1, s.x, s.y, s.z, s.heading]);
      assert.equal(made.at, s.z, `${at} is drawn at the height it was made at on a page that is told of it`);
      if (process.env.SHOW) console.log(at, 'floor', (s.z - land.groundAt(s.x, s.y)).toFixed(1), 'low', low.toFixed(1), 'tall', tall.toFixed(0), 'mark off', off.toFixed(1), 'wide', (x1 - x0).toFixed(0), (y1 - y0).toFixed(0));
      // (a Wraith rides on air)
      assert.ok(low < (/WRAITH/i.test(s.type.name) ? 5 : 1), `${at} floats ${low.toFixed(1)} over the ground`);
      // (some models go on under their own floor, as a mast or a wall does: it is that floor that lies on the ground)
      const down = land.groundAt(s.x, s.y) - s.z - deep;
      assert.ok(Math.abs(down) < 1.5 + (deep ? 3 : 0), `${at} has its floor ${down.toFixed(1)} under the ground`);
      assert.ok(off < 0.3 * Math.max(x1 - x0, y1 - y0), `${at} has its middle ${off.toFixed(0)} from its mark`);
      subjects.push({ sfGround: s.stage, x: s.x, y: s.y, z: s.z, heading: s.heading, hitA: Math.max(x1 - x0, y1 - y0) / 2, hitC: tall / 2 });
    }
    // craft low over the land, flying on
    let r = 1;
    const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 24; i++) {
      const x = (rnd() * 1.8 - 0.9) * land.halfX,
        y = (rnd() * 1.8 - 0.9) * land.halfY;
      subjects.push({ isFighter: true, x, y, z: land.floorAt(x, y) + 10, heading: rnd() * 6.28, speed: 150, visualRadius: 9 });
    }
    // a squadron's dive down to the battle, over either edge: through the air, never through a hill, and level at its end. The
    // pilot's own craft goes straight down it, and each wingman in its own way about it (sflandhand.js).
    const squad = { fighters: [] };
    for (let i = 0; i < 5; i++) squad.fighters.push({ id: 100 + i, squad, visualRadius: 13, world: { sfLand: land, time: 0 }, ...(i ? null : { player: { human: true } }) });
    for (let i = 0; i < 150; i++) {
      const side = i % 2 ? 1 : -1,
        tx = side * land.halfX,
        ty = (rnd() * 1.6 - 0.8) * land.halfY,
        h = Math.atan2((rnd() - 0.5) * land.halfY - ty, -tx),
        dive = { fly: 120, h, tx: tx + Math.cos(h) * 120 * RAID.inside, ty: ty + Math.sin(h) * 120 * RAID.inside, z: landRaidMethods.clearHeight.call({ world: { sfLand: land } }, tx, ty, h) },
        own = i % 5 === 0,
        c = squad.fighters[i % 5];
      let was = null;
      for (dive.f = 40; dive.f <= 150; dive.f += 2) {
        divePlace(c, dive);
        if (was) assert.ok(land.hit(...was, c.x, c.y, c.z) < 0, `${name}: a dive from ${tx | 0}, ${ty | 0} meets the land ${((150 - dive.f) / 30).toFixed(1)} s before its end`);
        was = [c.x, c.y, c.z];
        assert.ok(c.pitch > -0.6, 'no steeper than a pilot can see ahead in');
      }
      assert.ok(Math.abs(c.pitch) < (own ? 0.01 : 0.12) && Math.abs(c.z - dive.z) < (own ? 0.1 : 30), `${name}: level at its height at the end (${c.pitch}, ${c.z - dive.z})`);
    }
    for (const u of subjects)
      for (const style of u.isFighter ? stylesFor(u) : [...new Set([...stylesFor(u), 'flyby', 'belly', 'arrive'])])
        for (const side of u.isFighter ? [0.65, -0.65] : [0.65, -0.65, 0.3, -1, 0.05]) {
          const own = { ...u },
            shot = { unit: own, side, style, dur: 4, other: u === subjects[6] ? subjects[0] : subjects[6], ...(style === 'arrive' ? { x: u.x, y: u.y, z: u.z, heading: u.heading, radius: u.hitA } : null) },
            view = new ClearView(land),
            what = `${name}: ${style} of ${u.sfGround ? 'building ' + u.sfGround : 'a craft'} at ${u.x | 0}, ${u.y | 0} from ${side}`;
          shots++;
          for (let t = 0; t < 4; t += DT) {
            if (u.isFighter) {
              own.x += Math.cos(u.heading) * u.speed * DT;
              own.y += Math.sin(u.heading) * u.speed * DT;
              own.z += Math.max(-60 * DT, Math.min(60 * DT, land.floorAt(own.x, own.y) + 10 - own.z));
            }
            frameShot(cam, shot, t);
            const at = cam.userData.shows.clone(),
              of = cam.userData.of.clone(),
              z = cam.position.z;
            view.step(cam, DT);
            const p = cam.position,
              up = p.z - z;
            if (up > 0.02) raised++;
            most = Math.max(most, up);
            assert.ok(p.z > land.surfaceAt(p.x, p.y) + 8, `${what}, ${t.toFixed(1)} s in, is ${(land.surfaceAt(p.x, p.y) - p.z).toFixed(0)} under the ground or water`);
            // (the first frame of each shot sees what it is of, whichever hill is about)
            if (t === 0 && u.sfGround) assert.ok(land.hitGround(p.x, p.y, p.z, p.x + (of.x - p.x) * 0.9, p.y + (of.y - p.y) * 0.9, p.z + (of.z - p.z) * 0.9 + 4) < 0, `${what} has a hill in front of it`);
            if (t === 0 && u.sfGround) assert.ok(!(land.things?.hit(p.x, p.y, p.z, p.x + (of.x - p.x) * 0.9, p.y + (of.y - p.y) * 0.9, p.z + (of.z - p.z) * 0.9 + 4) >= 0 && land.things.met.plant), `${what} has a tree in front of it`);
            cam.getWorldDirection(_d);
            assert.ok(_d.dot((u.isFighter ? of : at).sub(p).normalize()) > 0.99, `${what} looks away from it`);
          }
        }
  }
console.log(`ground raid cameras OK (${id || 'base game'}: ${maps.length} maps, ${shots} shots, ${woods} flights under trees (a shot of one moves up by ${shotJump.toFixed(1)} a frame at most), ${raised} frames raised, by ${most.toFixed(0)} at most)`);
