// A Starfighter mode's pilot whose craft is destroyed sees it go for PILOT_HANDOVER_S (sim.js World.kill), the squadron
// flying on by itself meanwhile, then takes the squadron's next craft. Outside these modes the pilot takes it at once.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';
import { installMegFetch } from './megfetch.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');
installMegFetch(openGame(GAME_DIR, []));
const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { dynamicName } = await import('../public/js/game/dynamicmap.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { StarfighterMode } = await import('../public/js/game/starfightermode.js');

const DT = 1 / 30;
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });
const map = await loadMap(dynamicName('large', 7));

for (const sfMode of [true, false]) {
  S.resetEntityIds();
  seedSim(3);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  Object.assign(w, { modelOpts: { headless: true }, artReady: () => true, fotgAI: true, onEvent: () => {} });
  const P = w.addPlayer(new S.Player(0, w.addTeam(new S.Team(0, 'REBEL')), { human: true, credits: 0, color: new THREE.Color(1), difficulty: 'medium', name: 'P0' }));
  if (sfMode) {
    w.starfighterMode = new StarfighterMode(w, 'flash_action');
    w.starfighterMode.update = () => {};
  }
  for (const x of [...w.units]) w.removeUnit(x);
  w.units.length = 0;
  const sq = w.spawn(db.type('Rebel_X-Wing_Squadron'), P, 0, 0, 0);
  for (const f of sq.fighters) Object.assign(f, { z: 100, hyper: null, spawnProtectUntil: 0 });
  const D = Object.assign(S.directState(), { battlefront: true, throttle: 0.5 });
  sq.direct = D;
  const first = sq.fighters[0];
  first.sfPiloted = true;
  w.setPossessed(P, first.id);
  w.update(DT);
  assert(w.isPossessed(first), 'the pilot flies the lead craft');
  w.kill(first);
  const next = sq.fighters.find(f => !f.dead);
  assert(next, 'a wingman is left');
  if (!sfMode) {
    assert(w.isPossessed(next), 'outside the Starfighter modes the pilot takes the wingman at once');
    continue;
  }
  const diedAt = w.time;
  while (w.time - diedAt < S.PILOT_HANDOVER_S - 2 * DT) {
    w.update(DT);
    assert(!sq.fighters.some(f => w.isPossessed(f)), `no craft is the pilot's ${(w.time - diedAt).toFixed(2)} s after theirs went`);
  }
  for (let i = 0; i < 4; i++) w.update(DT);
  const now = sq.fighters.find(f => !f.dead);
  assert(w.isPossessed(now) && now.sfPiloted, `after ${S.PILOT_HANDOVER_S} s the pilot flies the next craft`);
}
console.log(`sf pilot handover: ok (${S.PILOT_HANDOVER_S} s)`);
