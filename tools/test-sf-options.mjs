// The Starfighter modes' options (sfoptions.js): each tick reads back once picked, a group with one choice always has just
// one on, and Flash Action offers none.
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() {}, removeItem() {} };
const { sfOptionGroups, sfOptionsIn, sfSetupOptions, SF_OPTION_DEFAULTS } = await import('../public/js/game/sfoptions.js');
const { SF_MODES, sfSquadsPerSide } = await import('../public/js/game/sfmodes.js');

for (const kind of Object.keys(SF_MODES))
  for (const multiplayer of [false, true])
    for (const { title, one, ticks } of sfOptionGroups(kind, { multiplayer })) {
      const st = { ...SF_OPTION_DEFAULTS },
        on = () => ticks.filter(t => t.on(st)).length;
      if (one) assert.equal(on(), 1, `${kind} ${title}: one choice at first`);
      for (const t of ticks) {
        t.pick(st, true);
        assert(t.on(st), `${kind} ${title}: ${t.label} is on once picked`);
        if (one) assert.equal(on(), 1, `${kind} ${title}: only ${t.label} is on`);
      }
    }
assert.deepEqual(sfOptionGroups('flash_action', { multiplayer: true }), []);
assert.equal(sfOptionGroups('deep_strike').length, 1, 'on your own the role is picked elsewhere');
const fleet = st => sfSetupOptions({ ...SF_OPTION_DEFAULTS, ...st }, 'bf2_fleet_battle');
assert.deepEqual(fleet({}), { squads: 84 });
assert.deepEqual(fleet({ fbSquads: 32, fbNoCommand: true, fbFewerShips: true, fbNoBackdrop: true }), { squads: 32, noBackdrop: true, noCommand: true, fewerShips: true });
assert.deepEqual(fleet({ fbSquads: 32, fbHalfBackdrop: true }), { squads: 32, halfBackdrop: true });
assert.deepEqual(fleet({ fbSquads: 32, fbHalfBackdrop: true, fbNoBackdrop: true }), { squads: 32, noBackdrop: true });
assert.equal(sfSquadsPerSide('bf2_fleet_battle', { squads: 64 }), 64);
assert.equal(sfSquadsPerSide('bf2_fleet_battle', { squads: 1000 }), 84, 'a count the mode does not have');
assert.deepEqual(sfOptionsIn({ fbSquads: 'x', fbNoCommand: true, other: 1 }), { ...SF_OPTION_DEFAULTS, fbNoCommand: true });
assert.deepEqual(sfSetupOptions({ dsVariant: 'station' }, 'deep_strike', 1), { attackerTeam: 1, variant: 'station' });
assert.equal(sfSetupOptions({}, 'flash_action'), undefined);
console.log('sf options ok');
