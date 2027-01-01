// Starfighter music and calls, with no game data: a new piece fades in, a Hero's theme waits for the opening's
// piece and plays on a Hero's first arrival only, and a faction without the base game's announcements still hears a
// call every game has.
import assert from 'node:assert/strict';
const { db } = await import('../public/js/gamedata.js');
db.music = new Map();
db.sfx = new Map();
db.faction = () => null;
const { SfMusic } = await import('../public/js/game/sfmusic.js');

const lists = [];
const audio = { music: null, setPlaylist: (files, fade, once, at, first, fadeIn) => { lists.push({ files, fadeIn }); audio.music = {}; } };
const mode = { matchLive: false };
const world = { time: 0, teams: [{ id: 0, factionName: 'Rebel' }, { id: 1, factionName: 'Empire' }], starfighterMode: mode, lastViewerCombat: -1 };
const music = new SfMusic({ world, human: { factionName: 'Rebel' } }, audio);
const state = () => music.state;
assert.equal(state(), '', 'nothing plays while the battle loads');
music.update();
assert.equal(state(), 'theme', 'the Hangar theme once the loading screen is gone');
music.battle = ['b1.mp3', 'b2.mp3'];

// a Hero picked for the opening waits for the opening's piece
music.state = 'theme';
music.onEvent('sfPlayerSpawned', { entry: { hero: true, key: 'Red_Squadron' }, player: { team: world.teams[0] } });
assert.equal(state(), 'theme', "a Hero's theme does not cut the opening's piece");
assert.ok(music.later, 'it waits');
mode.matchLive = true;
music.update();
world.time = 100;
music.update();
assert.equal(state(), 'hero', 'and plays once the piece is over');
assert.ok(lists.at(-1).fadeIn > 0, 'every new piece fades in');

// the same Hero again: no restart
world.time = 200;
music.update();
assert.equal(state(), 'battle');
music.hero('Red_Squadron', world.teams[0]);
assert.equal(state(), 'battle', "a Hero's return does not play its theme again");
music.hero('Red_Squadron', world.teams[1]);
assert.equal(state(), 'hero', 'the other side bringing in its own does');

// calls: a faction with no announcements of its own hears its announcer's line, or a sound every game has
const { UI } = await import('../public/js/game/ui.js');
const played = [];
const ui = Object.create(UI.prototype);
const tags = { SFXEvent_Mission_Added: 'EHD_Mission_Updated' };
Object.defineProperty(ui, 'player', { value: { faction: { str: t => tags[t] || '' } } });
Object.defineProperty(ui, 'game', { value: { audio: { play: n => played.push(n) } } });
for (const n of ['EHD_Unit_Destroyed', 'EHD_Bombard_Incoming', 'EHD_Mission_Updated', 'GUI_Button_Press_2_SFX', 'GUI_Enemy_Fleet_Alarm']) db.sfx.set(n.toUpperCase(), {});
assert.equal(ui.announcer(), 'EHD', 'the announcer from any of its announcements');
ui.playCall(['SFXEvent_HUD_Advisor_Urgent'], ['*_Unit_Destroyed']);
ui.playStrikeVoice(false);
ui.playCall([], ['*_Enemy_Fleet', 'GUI_Enemy_Fleet_Alarm']);
assert.deepEqual(played, ['EHD_Unit_Destroyed', 'EHD_Bombard_Incoming', 'GUI_Enemy_Fleet_Alarm']);
tags.SFXEvent_HUD_Advisor_Urgent = 'GUI_Button_Press_2_SFX';
played.length = 0;
ui.playCall(['SFXEvent_HUD_Advisor_Urgent'], ['*_Unit_Destroyed']);
assert.deepEqual(played, ['GUI_Button_Press_2_SFX'], "the faction's own comes first");
// an Imperial officer's side does not hear R2's beeps: its own officer's line instead
db.sfx.set('GUI_R2_URGENT_HINT_SFX', {});
tags.SFXEvent_HUD_Advisor_Urgent = 'GUI_R2_Urgent_Hint_SFX';
played.length = 0;
ui.playCall(['SFXEvent_HUD_Advisor_Urgent'], ['*_Mission_Updated']);
assert.deepEqual(played, ['EHD_Mission_Updated'], 'no R2 for the Empire');
// end lines: a defeat never plays a recording named as a victory, and a side with its own lines uses them
const { sfEndLine, craftVoice } = await import('../public/js/game/sfvoice.js');
const lost = { name: 'Republic_Battle_Lost', list: k => (k === 'Samples' ? ['RepDefeat1.wav', 'RepVictory2.wav', 'RepVictory3.wav'] : []) };
db.sfx.set('REPUBLIC_BATTLE_LOST', lost);
const rep = { name: 'Empire', str: t => (t === 'SFXEvent_HUD_Lost_Space_Battle' ? 'Republic_Battle_Lost' : '') };
const line = sfEndLine(rep, 'SFXEvent_HUD_Lost_Space_Battle');
assert.deepEqual(db.sfx.get(line).list('Samples'), ['RepDefeat1.wav'], 'a defeat without its victory recordings');
assert.equal(sfEndLine({ name: 'Rebel', str: () => 'RHD_Won' }, 'SFXEvent_HUD_Won_Space_Battle'), 'RHD_Won', 'the base game as it was');
assert.equal(craftVoice({ name: 'X', str: () => 'Unit_Select_X' }, 'SFXEvent_Select'), 'Unit_Select_X', "a craft's own voice first");
// one shared turbolaser sound is deeper from a bigger ship; a mod's own sound, and a craft's, are left alone
{
  const { sfGunPitch } = await import('../public/js/game/sfvoice.js');
  const at = (hitA, name = 'Unit_Turbo_Fire', isFighter = false) => sfGunPitch({ hitA, isFighter }, name);
  assert.ok(at(50) > at(120) && at(120) > at(500) && at(500) > at(2000), 'the bigger the ship, the deeper its guns');
  assert.ok(at(1) <= 1.12 && at(1e6) >= 0.7, 'within bounds');
  assert.equal(at(500, 'Unit_Ultra_Turbo_Fire'), 1, "a mod's own heavy gun keeps its sound");
  assert.equal(at(500, 'Unit_X_Wing_Fire'), 1);
  assert.equal(at(500, 'Unit_Ion_Fire', true), 1, 'a craft keeps its own');
  assert.equal(sfGunPitch(null, 'Unit_Turbo_Fire'), 1);
}

// A crowded battle: of the others' guns and of blasts only the nearest few are heard, whatever their events allow; the
// pilot's own are not counted, and get a little softer in a long burst.
{
  const { Audio } = await import('../public/js/audio.js'),
    { ObjType } = await import('../public/js/gamedata.js'),
    { SF_CROWD } = await import('../public/js/game/sfvoice.js'),
    { burstLevel } = await import('../public/js/game/sfguns.js');
  const near = new Audio();
  near.ctx = { currentTime: 0, state: 'running' };
  near.buffer = () => new Promise(() => {});
  near.listener = { x: 0, y: 0, dist: 1500 };
  near.falloff = 1;
  const ev = (name, most) => {
    const e = new ObjType('SFXEvent', name);
    for (const [k, v] of Object.entries({ samples: 'a.wav', is_3d: 'Yes', max_instances: most, volume_saturation_distance: 1e5, min_volume: 100, max_volume: 100 })) e.props.set(k, [String(v)]);
    db.sfx.set(name.toUpperCase(), e);
  };
  for (let i = 0; i < 5; i++) ev('Gun_' + i, 4);
  ev('Big_Explosion', 20);
  const shoot = (n, from, more) => { for (let i = 0; i < n; i++) near.play('Gun_' + (i % 5), from + i * 10, 0, undefined, { z: 0, reach: 1, ...more }); },
    of = kind => [...near.positional].filter(i => i.kind === kind);
  shoot(15, 500, { kind: 'shot' });
  assert.equal(near.positional.size, 15, 'outside our modes nothing is capped');
  for (const i of [...near.positional]) near.stopInstance(i);
  near.crowd = SF_CROWD;
  shoot(15, 500, { kind: 'shot' });
  assert.equal(of('shot').length, SF_CROWD.most.shot);
  near.play('Gun_4', 90, 0, undefined, { z: 0, kind: 'shot' });
  assert.equal(of('shot').length, SF_CROWD.most.shot);
  assert(of('shot').some(i => i.x === 90) && Math.max(...of('shot').map(i => i.x)) < 560, 'the farthest makes room for a near one');
  near.play('Gun_0', 5, 0, undefined, { z: 0 });
  assert(of('').some(i => i.x === 5), "the pilot's own are always heard");
  for (let i = 0; i < 12; i++) near.play('Big_Explosion', 300 - i, 0);
  assert.equal(of('blast').length, SF_CROWD.most.blast, 'blasts have a number of their own');
  near.reset();
  assert.equal(near.crowd, null, 'and it ends with the battle');
  const own = {},
    burst = [...Array(20)].map((_, i) => burstLevel(own, 10 + i * 0.2));
  assert(burst[0] === 1 && burst[3] === 1 && burst[19] === 0.75 && burst.every((v, i) => !i || v <= burst[i - 1]));
  assert.equal(burstLevel(own, 15), 1, 'at full again after a rest');
}
console.log('sf sound: ok (fade-in, Hero themes after the opening and once each, calls for every faction, end lines, voices, gun pitch)');
process.exit(0);
