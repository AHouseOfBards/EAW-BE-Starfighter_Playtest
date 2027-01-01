// What both sides are told when the raiders of a Deep Strike or a Ground Base destroy something that counts
// (starfighter-hud.md): the words only; sfdeepstrike.js tellLosses says when.
import { SETS } from './sflandsets.js';
import { systemName } from './sfsystems.js';

// One, and several.
const UNITS = {
  cruiser: ['A CRUISER', 'CRUISERS'],
  escort: ['AN ESCORT', 'ESCORTS'],
  transport: ['A TRANSPORT', 'TRANSPORTS'],
  shield: ['A SHIELD GENERATOR', 'SHIELD GENERATORS']
};
// Key systems, by their marks' names (sfsystems.js systemName), where the name alone does not make a sentence. `all`: what
// the ship has lost when the last of them goes.
const SYSTEMS = {
  ENGINES: { one: 'AN ENGINE', many: 'ENGINES', all: 'ENGINES' },
  SHIELDS: { one: 'A SHIELD GENERATOR', many: 'SHIELD GENERATORS', all: 'SHIELDS' },
  TORPEDOES: { one: 'A TORPEDO LAUNCHER', many: 'TORPEDO LAUNCHERS' },
  MISSILES: { one: 'A MISSILE LAUNCHER', many: 'MISSILE LAUNCHERS' },
  HULL: { one: 'A HULL SECTION', many: 'HULL SECTIONS' }
};

const isSystem = p => p.unit !== undefined;
const unitKind = u => (u.sfGround ? 'shield' : u.sfTransport ? 'transport' : u.sfRole === 'escort' ? 'escort' : 'cruiser');
const wordsOf = p => {
  if (p.sfGround === 1) return (SETS[p.world?.sfLand?.first] || SETS.guns).news;
  if (!isSystem(p)) return UNITS[unitKind(p)];
  const name = systemName(p),
    S = SYSTEMS[name];
  return S ? [S.one, S.many] : [`${/^[AEIOU]/.test(name) ? 'AN' : 'A'} ${name}`, `${name}S`];
};

// `lost`: the ships, buildings or hardpoints destroyed; `left`: those of the stage still there.
export function lossText(lost, left) {
  const n = lost.length,
    [one, many] = wordsOf(lost[0]),
    same = lost.every(p => wordsOf(p)[1] === many),
    parts = isSystem(lost[0]),
    all = parts && same && SYSTEMS[systemName(lost[0])]?.all,
    what = !same ? `${n} SYSTEMS` : n === 1 ? one : `${n} ${many}`,
    rest = `${left.length}${parts ? (left.length === 1 ? ' SYSTEM' : ' SYSTEMS') : ''} LEFT`;
  const whole = all && !left.some(p => systemName(p) === systemName(lost[0]));
  return {
    atkTitle: whole ? `THEIR ${all} ARE DOWN` : `WE DESTROYED ${what}`,
    atkSubtitle: rest,
    defTitle: whole ? `WE LOST OUR ${all}` : `WE LOST ${what}`,
    defSubtitle: rest
  };
}
