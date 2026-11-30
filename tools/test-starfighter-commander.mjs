// Starfighter commanders at each difficulty (starfighterai.js): when they spend Battle Points on a Hero, whether they
// hold a bomber strike for an opening, whether they send help to a pilot who is outnumbered, and whether they hunt an
// enemy human pilot who has strayed from their team.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openGame } from './megfs.mjs';

const GAME_DIR =
  process.env.SWR_GAME ||
  ['G:\\Program Files (x86)\\Steam\\steamapps\\common\\Star Wars Empire at War', 'D:\\SteamLibrary\\steamapps\\common\\Star Wars Empire at War'].find(p =>
    fs.existsSync(p)
  );
assert(GAME_DIR && fs.existsSync(GAME_DIR), 'EaW game install found');

const archive = openGame(GAME_DIR, []);
globalThis.fetch = async input => {
  const p = String(input);
  if (p.startsWith('api/find?q=')) {
    const re = new RegExp(decodeURIComponent(p.slice(11)), 'i');
    return new Response(JSON.stringify([...archive.index.keys()].filter(n => re.test(n))));
  }
  const key = archive.resolve(decodeURIComponent(p.replace(/^asset\//, '').split('?')[0])),
    data = key && archive.read(key);
  return new Response(data ? new Uint8Array(data) : null, { status: data ? 200 : 404 });
};

const THREE = await import('../public/vendor/three/build/three.module.js');
const { db, loadGameData } = await import('../public/js/gamedata.js');
await loadGameData();
const { loadMap } = await import('../public/js/ted.js');
const { preloadModels } = await import('../public/js/model.js');
const S = await import('../public/js/game/sim.js');
const { seedSim } = await import('../public/js/game/simrandom.js');
const { execute } = await import('../public/js/game/commands.js');
const { StarfighterMode, FACTION_FLEETS, assaultLineFor } = await import('../public/js/game/starfightermode.js');

const maps = [...archive.index.keys()].filter(n => /\\MAPS\\[^\\]*\.TED$/.test(n));
const mapFile = maps.find(n => /_SPACE_PLANET_/.test(n) && /KUAT/.test(n)) || maps.find(n => /SPACE/.test(n));
const map = await loadMap(mapFile.split('\\').pop());

const { rosterForFaction } = await import('../public/js/game/starfightermode.js');
const names = new Set(),
  seen = new Set();
for (const f of Object.values(FACTION_FLEETS)) {
  for (const key of [f.flagship, f.lightFrigate, f.heavyFrigate, f.escort, f.raider, f.convoy, ...f.aiFighters, ...f.aiBombers, ...f.roster.map(r => r.key)]) {
    const t = db.type(key);
    if (t) S.modelsForType(t, null, names, seen);
  }
}
await preloadModels([...names].filter(Boolean));
const nothing = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : nothing), apply: () => undefined });

function battle(diff, kind = 'flash_action') {
  S.resetEntityIds();
  seedSim(11);
  const w = new S.World({ scene: new THREE.Scene(), fx: nothing, audio: nothing, map });
  w.modelOpts = { headless: true };
  w.artReady = () => true;
  w.fotgAI = true;
  w.onEvent = () => {};
  const t0 = w.addTeam(new S.Team(0, 'Rebel')),
    t1 = w.addTeam(new S.Team(1, 'Empire'));
  const p0 = w.addPlayer(new S.Player(0, t0, { human: true, credits: 0, color: new THREE.Color(0x00aaff), name: 'P' }));
  w.addPlayer(new S.Player(1, t1, { human: false, difficulty: diff, credits: 0, color: new THREE.Color(0xff4422), name: 'AI' }));
  const sf = (w.starfighterMode = new StarfighterMode(w, kind));
  sf.init();
  const run = secs => {
    for (let i = 0; i < secs * 30 && !w.winner; i++) w.update(1 / 30);
  };
  const st0 = sf.teamState.get(t0.id),
    st1 = sf.teamState.get(t1.id);
  return { w, sf, p0, st0, st1, run };
}
const moveSquad = (sq, x, y) => {
  sq.fighters.forEach((f, i) => {
    f.x = x + i * 30;
    f.y = y + (i % 2) * 30;
    f.z = 0;
  });
  sq.x = x;
  sq.y = y;
};
const command = (b, st) => {
  st.cmdNext = 0;
  b.w.time += 0.3; // recount the local odds after moving craft
  b.sf.directAiWaves();
};

// Hero timing: Easy buys at once; Hard waits through the opening dogfight and buys once a side is on offense.
{
  const easy = battle('easy');
  assert.equal(easy.sf.heroMoment(easy.st1), true, 'Easy commander buys a Hero as soon as it can');
  const hard = battle('hard');
  assert.equal(hard.sf.phase, 'dogfight');
  hard.sf.morale = 0;
  assert.equal(hard.sf.heroMoment(hard.st1), false, 'Hard commander saves its Hero through an even opening dogfight');
  hard.sf.morale = 60; // running toward team 0's offense, against team 1
  assert.equal(hard.sf.heroMoment(hard.st1), true, 'Hard commander buys a Hero when the morale bar runs against it');
  hard.sf.morale = 0;
  hard.sf.beginOffense(0);
  assert.equal(hard.sf.heroMoment(hard.st1), true, 'Hard commander buys a Hero to break the enemy offense');
}

// Bomber strike: Hard holds it while the defenders crowd the target (up to 24 s), Easy launches on the timer.
{
  for (const [diff, holds] of [
    ['hard', true],
    ['easy', false]
  ]) {
    const b = battle(diff);
    b.sf.beginLiveBattle();
    b.run(12); // opening squadrons out of hyperspace
    b.sf.beginOffense(1);
    b.run(14); // the defending fleet jumps in, and every squadron jumps back to its line after the cutscene
    const target = b.sf.bomberTargetOf(b.st0);
    assert(target, 'defenders have a ship for the bombers');
    // Crowd every defending squadron around the target.
    for (const sq of b.w.squads) if (!sq.dead && sq.player.team === b.st0.team) moveSquad(sq, target.x + 200, target.y);
    assert(!b.sf.strikeWindow(b.st1), `${diff}: the crowded target leaves no opening`);
    assert.equal(b.sf.holdBomberStrike(b.st1), holds, `${diff} commander holds the strike while the target is defended: ${holds}`);
    if (holds) {
      let held = 3;
      while (b.sf.holdBomberStrike(b.st1)) held += 3;
      assert(held <= 27, `Hard commander holds a strike at most about 24 s (held ${held})`);
    }
  }
}

// Reinforce and hunt: a Hard commander sends help to its outnumbered squadron and hunts a human pilot alone deep in
// its half; an Easy commander does neither.
for (const [diff, smart] of [
  ['hard', true],
  ['easy', false]
]) {
  const b = battle(diff);
  b.sf.beginLiveBattle();
  b.run(40); // opening waves out of hyperspace
  const mine = b.st1.aiFighters.filter(q => !q.dead && !q.fighters[0]?.hyper);
  const theirs = b.w.squads.filter(q => !q.dead && q.player.team === b.st0.team && !q.fighters[0]?.hyper);
  assert(mine.length >= 2 && theirs.length >= 3, `${diff}: enough squadrons for the test (${mine.length} v ${theirs.length})`);
  const cy = (b.w.min.y + b.w.max.y) * 0.5;
  // Reinforce: one of ours boxed in by three of theirs, far from everyone else.
  moveSquad(mine[0], 0, cy + 2600);
  theirs.slice(0, 3).forEach((q, i) => moveSquad(q, 250 + i * 120, cy + 2600 + (i - 1) * 200));
  for (const q of mine.slice(1)) moveSquad(q, 0, cy - 2600);
  command(b, b.st1);
  const helped = mine.slice(1).some(q => q.cmdUntil > b.w.time && theirs.slice(0, 3).includes(q.order?.target));
  assert.equal(helped, smart, `${diff} commander reinforces its outnumbered squadron: ${smart}`);

  // Hunt: the human pilot alone deep in our half.
  const ps = b.sf.playerState.get(b.p0.id);
  const key = rosterForFaction('Rebel')[0].key;
  // The pilot jumped in when the pre-match timer ran out (or launches now if not).
  const r = ps.squad && !ps.squad.dead ? { ok: true, squad: ps.squad } : b.sf.spawnPlayerSquadron(b.p0, key);
  assert(r.ok, 'human squadron spawned');
  b.run(6);
  const deepX = b.st1.midAnchor.x + (b.st1.anchor.x - b.st1.midAnchor.x) * -0.6;
  for (const q of b.w.squads) if (!q.dead && q !== ps.squad && q.fighters.some(f => !f.dead && Math.hypot(f.x - deepX, f.y - cy) < 2000) && q.player.team === b.st0.team) moveSquad(q, 0, cy - 3500);
  moveSquad(ps.squad, deepX, cy);
  for (const q of mine) q.cmdUntil = 0;
  command(b, b.st1);
  const hunted = b.st1.aiFighters.some(q => !q.dead && q.order?.target === ps.squad);
  assert.equal(hunted, smart, `${diff} commander hunts a stray human pilot: ${smart}`);
}

console.log('starfighter commander: ok');
