// Flight Academy's lessons: every part's (sfacademyparts.js), what each asks, and when it is done. The panel that shows
// them is sfacademyui.js; the battle they are flown in is sfacademy.js.

import { keysOf, keyName } from './keybinds.js';
import { heatOf } from './sfheat.js';
import { shipHasSFoils } from './sfplayerflight.js';
import { sfCraftFlight, starfighterCapabilities } from './sfdefs.js';
import { cruiseShare } from './sfcruise.js';
import { ALT_FIRE, sfAltFire } from './sfaltfire.js';
import { heroAbilities } from './sfheroabilities.js';

// Every control a lesson can hold back. The rest (pause, the controls list, HUD on and off, inverted pitch) always work.
export const LOCKABLE = new Set([
  'AIM',
  'FIRE',
  'ALT_FIRE',
  'FLIGHT_THROTTLE_UP',
  'FLIGHT_THROTTLE_DOWN',
  'FLIGHT_ROLL_LEFT',
  'FLIGHT_ROLL_RIGHT',
  'FLIGHT_BOOST',
  'FLIGHT_LEVEL',
  'FLIGHT_SFOILS',
  'FLIGHT_CAMERA',
  'FLIGHT_CINEMA',
  'FLIGHT_LOOK_BEHIND',
  'FLIGHT_TARGET',
  'FLIGHT_NEAREST',
  'FLIGHT_HARDPOINT',
  'FLIGHT_TARGET_ATTACKER',
  'FLIGHT_TARGET_CYCLE',
  'FLIGHT_WING_ATTACK',
  'FLIGHT_WING_COVER',
  'FLIGHT_WING_FORM',
  'FLIGHT_WING_SPACING',
  'FLIGHT_WING_FORMATION',
  'FLIGHT_SQUAD_PREV',
  'FLIGHT_SQUAD_NEXT'
]);

// The controller's names for the controls (sfplayerflight.js pollGamepad), and the mouse's.
const PAD = {
  AIM: 'RIGHT STICK',
  FIRE: 'RT',
  ALT_FIRE: 'RB',
  FLIGHT_THROTTLE_UP: 'LEFT STICK UP',
  FLIGHT_THROTTLE_DOWN: 'LEFT STICK DOWN',
  FLIGHT_ROLL_LEFT: 'LEFT STICK LEFT',
  FLIGHT_ROLL_RIGHT: 'LEFT STICK RIGHT',
  FLIGHT_BOOST: 'L3',
  FLIGHT_LEVEL: 'B',
  FLIGHT_SFOILS: 'X',
  FLIGHT_CAMERA: 'Y',
  FLIGHT_CINEMA: 'LB + D-PAD LEFT OR RIGHT',
  FLIGHT_LOOK_BEHIND: 'R3',
  FLIGHT_TARGET: 'LT',
  FLIGHT_NEAREST: 'LB + LT',
  FLIGHT_HARDPOINT: 'A',
  FLIGHT_WING_ATTACK: 'D-PAD UP',
  FLIGHT_WING_COVER: 'D-PAD DOWN',
  FLIGHT_WING_FORM: 'D-PAD LEFT',
  FLIGHT_WING_FORMATION: 'D-PAD RIGHT',
  FLIGHT_WING_SPACING: 'LB + D-PAD UP',
  FLIGHT_HERO_ABILITY: 'LB + RB',
  FLIGHT_CONTROLS: 'VIEW',
  PAUSE: 'MENU'
};
const MOUSE = { AIM: 'THE MOUSE', FIRE: 'LEFT MOUSE', ALT_FIRE: 'RIGHT MOUSE' };

// How a control reads in a lesson: the controller's button, else the mouse, else the pilot's own keys.
export function controlName(id, pad = false) {
  if (pad && PAD[id]) return PAD[id];
  if (MOUSE[id]) return MOUSE[id];
  const k = keysOf(id);
  // (the first of its keys: one name is enough to press it)
  return k.length ? keyName(k[0]).toUpperCase() : 'UNBOUND';
}

// Fills a lesson's {CONTROL} places, each name marked (KEY_OPEN, KEY_CLOSE) to be shown in bold. {=WORDS} marks
// words that name a control as they are (the controller's sticks).
export const KEY_OPEN = '',
  KEY_CLOSE = '';
export const lessonText = (text, pad = false) =>
  text.replace(/\{(=[^}]+|[A-Z_]+)\}/g, (_, id) => KEY_OPEN + (id[0] === '=' ? id.slice(1) : controlName(id, pad)) + KEY_CLOSE);

// A lesson's text for this craft and input: `padText` where the controller works differently (sticks, a shared
// target button), else `text`; either may be a function of the lesson's context.
export function lessonTextFor(L, c, pad) {
  const t = pad && L.padText ? L.padText : L.text;
  return lessonText(typeof t === 'function' ? t(c) : t, pad);
}

// How far (radians) the steering lesson wants the craft turned each way: left, right, up and down.
const STEER_EACH = 0.4;
// The cruising lesson: how far into its cruising speed the craft must get, and how near the target ship it must then be.
const CRUISE_SHARE = 0.6,
  CRUISE_NEAR = 1800;
const isMissile = c => starfighterCapabilities(c.lead).ordnanceKind === 'missile';
const deadHardpoints = t => (t?.hardpoints || []).filter(h => !h.alive).length;
// (how many of a ship's hardpoints can still be shot off)
const guns = t => (t?.hardpoints || []).filter(h => h.alive && h.destroyable && h.targetable).length;
// The drones of Fighter Types: as fast as their craft is, and a little slower.
const DRONE_FAST = 1,
  DRONE_EVEN = 0.8;
const hasWingmen = c => !!c.lead.squad?.fighters.some(f => f !== c.lead && !f.dead);

// Whether the pilot can give every control lesson `L` needs, with the keys (or the controller) they have.
const reachable = (id, pad) => (pad && !!PAD[id]) || !!MOUSE[id] || keysOf(id).length > 0;
export const canDo = (L, pad = false) => (L.uses || []).every(id => (Array.isArray(id) ? id.some(k => reachable(k, pad)) : reachable(id, pad)));

// The lessons, in order. `unlock`: the controls it teaches (they stay unlocked). `needs`: whether this craft has what it
// teaches. `start`: what happens as it begins. `done`: whether its task is done (`s` is the lesson's own state). `wait`:
// a lesson with no task moves on after this many seconds. A title or text can depend on the craft (a function of `c`).
// `uses`: the controls its task cannot be done without (an array in it: any one of these); with a key taken off one,
// and no controller in use, the lesson is passed over.
// `padText`: the text when the pilot flies with a controller, where it works differently from the keys.
export const LESSONS = [
  {
    id: 'welcome',
    title: 'WELCOME TO FLIGHT ACADEMY!',
    text: '',
    wait: 4
  },
  {
    id: 'hud',
    title: 'YOUR HUD',
    text: 'THE BATTLE IS AT THE TOP · YOUR CRAFT, SHIELDS AND RADAR BOTTOM RIGHT · THE MAP BOTTOM LEFT',
    wait: 9
  },
  {
    id: 'aim',
    title: 'STEER',
    text: 'STEER WITH {AIM} · TURN LEFT, RIGHT, UP AND DOWN',
    unlock: ['AIM'],
    // (each of the four ways, this far)
    done: (c, s) => ['yawL', 'yawR', 'up', 'down'].every(k => (s[k] || 0) > STEER_EACH)
  },
  {
    id: 'throttle',
    title: 'THROTTLE',
    text: 'FULL THROTTLE WITH {FLIGHT_THROTTLE_UP} · THEN SLOW TO A THIRD WITH {FLIGHT_THROTTLE_DOWN}',
    padText: 'PUSH THE {=LEFT STICK} UP FOR FULL THROTTLE · THEN PULL IT DOWN TO SLOW TO A THIRD',
    unlock: ['FLIGHT_THROTTLE_UP', 'FLIGHT_THROTTLE_DOWN'],
    uses: ['FLIGHT_THROTTLE_UP', 'FLIGHT_THROTTLE_DOWN'],
    done: (c, s) => {
      if (c.fi.throttle > 0.95) s.full = true;
      return !!s.full && c.fi.throttle < 0.34;
    }
  },
  {
    id: 'roll',
    title: 'ROLL',
    text: 'ROLL LEFT WITH {FLIGHT_ROLL_LEFT} AND RIGHT WITH {FLIGHT_ROLL_RIGHT} · {FLIGHT_LEVEL} LEVELS YOU OUT',
    padText: 'ROLL WITH THE {=LEFT STICK}, LEFT AND RIGHT · TAP {FLIGHT_LEVEL} TO LEVEL OUT',
    unlock: ['FLIGHT_ROLL_LEFT', 'FLIGHT_ROLL_RIGHT', 'FLIGHT_LEVEL'],
    uses: ['FLIGHT_ROLL_LEFT', 'FLIGHT_ROLL_RIGHT', 'FLIGHT_LEVEL'],
    done: (c, s) => (s.left || 0) > 0.5 && (s.right || 0) > 0.5 && !!s.levelled
  },
  {
    id: 'boost',
    title: 'BOOST',
    text: 'HOLD {FLIGHT_BOOST} TO BOOST · THE BOOST BAR DRAINS, THEN REFILLS',
    unlock: ['FLIGHT_BOOST'],
    uses: ['FLIGHT_BOOST'],
    done: (c, s) => (s.boost || 0) > 1.5
  },
  {
    id: 'sfoils',
    title: 'S-FOILS',
    text: '{FLIGHT_SFOILS} CLOSES YOUR S-FOILS TO FLY FASTER · OPEN THEM AGAIN TO FIRE',
    unlock: ['FLIGHT_SFOILS'],
    uses: ['FLIGHT_SFOILS'],
    needs: c => shipHasSFoils(c.lead),
    done: (c, s) => {
      if (c.fi.sFoils === false) s.closed = true;
      return !!s.closed && c.fi.sFoils !== false;
    }
  },
  {
    id: 'cruise',
    title: 'CRUISE',
    text: 'FACE THE TARGET SHIP · HOLD FULL THROTTLE AND FLY STRAIGHT TO CRUISE · FIRING OR A HARD TURN DROPS YOU OUT',
    // (done once the craft has cruised and is near the ship, where the next lessons are flown)
    done: (c, s) => {
      if (cruiseShare(c.lead, c.lead.maxSpeed * sfCraftFlight(c.lead.type).pace) > CRUISE_SHARE) s.cruised = true;
      return !!s.cruised && !!c.target && Math.hypot(c.lead.x - c.target.x, c.lead.y - c.target.y) < CRUISE_NEAR + (c.target.hitA || 0);
    }
  },
  {
    id: 'fire',
    title: 'BLASTERS',
    text: 'FIRE AT THE TARGET SHIP WITH {FIRE} · STOP BEFORE YOUR BLASTERS OVERHEAT',
    unlock: ['FIRE'],
    done: c => heatOf(c.lead, c.world.time) > 0.5
  },
  {
    id: 'target',
    title: 'TARGETING',
    text: 'AIM AT THE SHIP · {FLIGHT_TARGET} TARGETS WHAT IS AHEAD · {FLIGHT_NEAREST} THE NEAREST ENEMY',
    padText: 'AIM AT THE SHIP AND PRESS {FLIGHT_TARGET} TO TARGET IT · {FLIGHT_NEAREST} TARGETS THE NEAREST ENEMY',
    unlock: ['FLIGHT_TARGET', 'FLIGHT_NEAREST'],
    uses: [['FLIGHT_TARGET', 'FLIGHT_NEAREST']],
    done: c => !!c.target && c.ui.battlefrontTarget === c.target
  },
  {
    id: 'hardpoint',
    title: 'DESTROY A HARDPOINT',
    text: '{FLIGHT_HARDPOINT} PICKS A HARDPOINT ON YOUR TARGET · DESTROY ONE',
    unlock: ['FLIGHT_HARDPOINT'],
    start: (c, s) => (s.lost = deadHardpoints(c.target)),
    done: (c, s) => !guns(c.target) || deadHardpoints(c.target) > s.lost
  },
  {
    id: 'torpedo',
    // (a missile is dumbfire: it does not lock)
    title: c => (isMissile(c) ? 'MISSILES' : 'TORPEDOES'),
    text: c => (isMissile(c) ? 'MISSILES FOLLOW ONLY WHAT IS DEAD AHEAD · AIM AT THE SHIP AND FIRE ONE WITH {ALT_FIRE}' : 'KEEP THE SHIP IN YOUR SIGHTS UNTIL THE TORPEDO LOCKS · THEN FIRE WITH {ALT_FIRE}'),
    unlock: ['ALT_FIRE'],
    needs: c => starfighterCapabilities(c.lead).canTorp,
    start: (c, s) => (s.ammo = c.ui.torpAmmo ?? 0),
    // (a torpedo only counts fired with a lock; a missile has none. One fired without is given back, so there is always
    // another to try with.)
    done: (c, s) => {
      if ((c.ui.torpAmmo ?? 0) < s.ammo && (isMissile(c) || s.locked)) s.fired = true;
      c.mode.academyRearm(c.ui);
      s.ammo = c.ui.torpAmmo ?? 0;
      return !!s.fired;
    }
  },
  {
    id: 'alt',
    title: c => ALT_FIRE[sfAltFire(c.lead)]?.label || 'LINKED SHOT',
    text: c =>
      sfAltFire(c.lead) === 'ion'
        ? 'HOLD {ALT_FIRE} TO CHARGE AN ION SHOT · LET GO TO FIRE IT AT THE SHIP'
        : 'HOLD {ALT_FIRE} TO CHARGE A LINKED SHOT · LET GO TO FIRE ALL YOUR BLASTERS AT ONCE',
    unlock: ['ALT_FIRE'],
    needs: c => !starfighterCapabilities(c.lead).canTorp && !!c.ui.altFire(c.lead),
    done: c => (c.lead.fstate?.altCd || 0) > 0
  },
  {
    id: 'views',
    title: 'VIEWS',
    text: '{FLIGHT_CAMERA} SWITCHES BETWEEN CHASE AND COCKPIT VIEWS · HOLD {FLIGHT_LOOK_BEHIND} TO LOOK BEHIND',
    unlock: ['FLIGHT_CAMERA', 'FLIGHT_LOOK_BEHIND'],
    uses: ['FLIGHT_CAMERA', 'FLIGHT_LOOK_BEHIND'],
    start: (c, s) => (s.from = c.fi.cameraMode),
    done: (c, s) => {
      if (c.fi.cameraMode !== s.from) s.switched = true;
      if (c.ui.r?.chase?.lookBehind) s.behind = true;
      return !!s.switched && !!s.behind;
    }
  },
  {
    id: 'cinema',
    title: 'CINEMATIC CAMERAS',
    text: 'HOLD {FLIGHT_CINEMA} AND PRESS A NUMBER, 3 TO 9, FOR A CINEMATIC CAMERA · {FLIGHT_CAMERA} BRINGS BACK YOUR VIEW',
    padText: '{FLIGHT_CINEMA} STEPS THROUGH THE CINEMATIC CAMERAS · {FLIGHT_CAMERA} BRINGS BACK YOUR VIEW',
    unlock: ['FLIGHT_CINEMA'],
    uses: ['FLIGHT_CINEMA'],
    // (done on the first cinematic camera chosen: with 1 and 2 the key gives the chase and cockpit views)
    start: (c, s) => (s.from = c.fi.cameraMode),
    done: (c, s) => {
      const m = c.fi.cameraMode;
      return m !== s.from && (m.startsWith('cine') || m === 'hull');
    }
  },
  {
    id: 'cycle',
    title: 'SWITCH TARGETS',
    text: 'A DRONE FIGHTER HAS ARRIVED · {FLIGHT_TARGET_CYCLE} SWITCHES YOUR TARGET · TARGET THE DRONE, THEN THE SHIP',
    padText: 'A DRONE FIGHTER HAS ARRIVED · AIM AT IT AND PRESS {FLIGHT_TARGET} · THEN TARGET THE SHIP AGAIN',
    unlock: ['FLIGHT_TARGET_CYCLE'],
    uses: [['FLIGHT_TARGET', 'FLIGHT_NEAREST', 'FLIGHT_TARGET_CYCLE']],
    start: c => c.mode.academySpawnDrone(),
    done: (c, s) => {
      // (a drone shot down before it was targeted is sent again)
      if (!s.drone && !c.mode.academyDrone) c.mode.academySpawnDrone();
      const t = c.ui.battlefrontTarget;
      if (t && t === c.target) s.ship = (s.ship || 0) + 1;
      if (t && t === c.mode.academyDrone) s.drone = true;
      return !!s.drone && (s.ship || 0) > 0;
    }
  },
  {
    id: 'drone',
    title: 'SHOOT DOWN THE DRONE',
    text: 'AIM AT THE RING AHEAD OF THE DRONE · IT SHOWS WHERE YOUR SHOTS WILL MEET IT',
    start: c => c.mode.academySpawnDrone(),
    done: (c, s) => {
      if (c.mode.academyDrone) s.seen = true;
      return !!s.seen && !c.mode.academyDrone;
    }
  },
  {
    id: 'wingmen',
    title: 'WINGMEN',
    text: 'GIVE YOUR WINGMEN AN ORDER · {FLIGHT_WING_ATTACK} ATTACK MY TARGET · {FLIGHT_WING_COVER} COVER ME · {FLIGHT_WING_FORM} FORM UP',
    unlock: ['FLIGHT_WING_ATTACK', 'FLIGHT_WING_COVER', 'FLIGHT_WING_FORM'],
    uses: [['FLIGHT_WING_ATTACK', 'FLIGHT_WING_COVER', 'FLIGHT_WING_FORM']],
    needs: hasWingmen,
    start: (c, s) => {
      c.mode.academyWingsFree = true;
      s.order = c.ui.wingmanDirective || 'ENGAGE AT WILL';
    },
    done: (c, s) => (c.ui.wingmanDirective || 'ENGAGE AT WILL') !== s.order
  },
  {
    id: 'formation',
    title: 'FORMATION',
    text: '{FLIGHT_WING_FORMATION} CHANGES THE FORMATION · {FLIGHT_WING_SPACING} CHANGES THE SPACING · TRY BOTH',
    unlock: ['FLIGHT_WING_SPACING', 'FLIGHT_WING_FORMATION'],
    uses: ['FLIGHT_WING_SPACING', 'FLIGHT_WING_FORMATION'],
    needs: hasWingmen,
    start: (c, s) => {
      s.fm = c.ui.ctl?.wingmanFormation;
      s.sp = c.ui.ctl?.wingmanSpacing;
    },
    // (each counts once it has been changed at all: a press that cycles back round to where it began still counts)
    done: (c, s) => {
      if (c.ui.ctl?.wingmanFormation !== s.fm) s.fmDone = true;
      if (c.ui.ctl?.wingmanSpacing !== s.sp) s.spDone = true;
      return !!s.fmDone && !!s.spDone;
    }
  },
  {
    id: 'pause',
    title: 'PAUSE',
    text: 'PAUSE WITH {PAUSE} · PRESS IT AGAIN TO CARRY ON',
    uses: ['PAUSE'],
    done: (c, s) => {
      if (c.ui.game.paused) s.paused = true;
      return !!s.paused && !c.ui.game.paused;
    }
  },
  {
    id: 'end',
    title: 'TRAINING COMPLETE',
    text: '{FLIGHT_CONTROLS} SHOWS EVERY CONTROL IN ANY BATTLE',
    unlock: [...LOCKABLE],
    wait: 4,
    finish: c => c.mode.academyFinish()
  }
];

const SEC = n => `${Math.round(n)} SECONDS`;

// What each kind of Hero ability does, for the pilot who has it and for one who meets it (sfheroabilities.js
// SF_HERO_RULES). `d`: the ability as its game defines it, held to those rules.
const ABILITY = {
  INVULNERABILITY: { mine: d => `SHOTS DO NOT HURT YOU FOR ${SEC(d.duration)} · A CRASH STILL DOES`, foe: d => `SHOTS DO NOT HURT IT FOR ${SEC(d.duration)} · WAIT, THEN FIRE` },
  POWER_TO_WEAPONS: { mine: d => `YOUR BLASTERS FIRE FASTER FOR ${SEC(d.duration)}`, foe: d => `ITS BLASTERS FIRE FASTER FOR ${SEC(d.duration)} · STAY BEHIND IT` },
  TURBO: { mine: d => `YOU FLY FASTER FOR ${SEC(d.duration)}`, foe: d => `IT FLIES FASTER FOR ${SEC(d.duration)} · KEEP IT IN SIGHT` },
  STEALTH: { mine: () => 'YOU ARE HIDDEN UNTIL YOU FIRE', foe: () => 'IT IS HIDDEN UNTIL IT FIRES' },
  HARMONIC_BOMB: { mine: () => 'IT DAMAGES EVERY ENEMY NEAR YOU', foe: () => 'IT DAMAGES ANYONE CLOSE BEHIND · KEEP YOUR DISTANCE' },
  SENSOR_JAMMING: { mine: d => `NOTHING CAN LOCK ON TO YOU FOR ${SEC(d.duration)}`, foe: () => 'IT BREAKS TORPEDO LOCKS · USE YOUR BLASTERS' },
  CORRUPT_SYSTEMS: { mine: () => 'IT DRAINS YOUR TARGET\'S SHIELDS', foe: () => 'IT DRAINS YOUR SHIELDS · BREAK AWAY' },
  LUCKY_SHOT: { mine: () => 'ONE SHOT AS STRONG AS TWO TORPEDOES', foe: () => 'ONE SHOT AS STRONG AS TWO TORPEDOES · KEEP TURNING' }
};
const abilityName = st => String(st.def.label || st.def.kind).toUpperCase();

// A lesson on the pilot's Hero's `n`th ability (they are used in the order the key tries them). One that is aimed gets a
// drone to aim it at.
const abilityLesson = n => ({
  id: 'ability' + (n + 1),
  title: c => abilityName(heroAbilities(c.lead)[n]),
  text: c => {
    const st = heroAbilities(c.lead)[n];
    return `${st.def.target === 'unit' ? '{FLIGHT_TARGET} TARGETS THE DRONE · GET CLOSE AND PRESS' : 'PRESS'} {FLIGHT_HERO_ABILITY} · ${ABILITY[st.def.kind].mine(st.def)}`;
  },
  uses: ['FLIGHT_HERO_ABILITY'],
  needs: c => !!heroAbilities(c.lead)[n],
  start: c => {
    const st = heroAbilities(c.lead)[n];
    if (st.def.target === 'unit') c.mode.academySpawnDrone();
  },
  // (ready until it is used: the key may have been pressed before its lesson)
  done: (c, s) => {
    const st = heroAbilities(c.lead)[n];
    if (!st) return true;
    if (!s.ready) {
      s.ready = true;
      if (!st.active) st.cooldown = 0;
    }
    if (st.def.target === 'unit' && !c.mode.academyDrone) c.mode.academySpawnDrone();
    return st.active || st.cooldown > 0;
  }
});

// Fighter Types: one craft of each role, launched as its lesson starts.
const ROLE_WORDS = {
  interceptor: { title: 'INTERCEPTOR', text: 'FAST AND LIGHT · BEST AGAINST FIGHTERS AND BOMBERS' },
  multirole: { title: 'MULTIROLE FIGHTER', text: 'GOOD AGAINST BOTH CRAFT AND SHIPS' },
  bomber: { title: 'BOMBER', text: 'SLOW, WITH THE MOST TORPEDOES · BEST AGAINST SHIPS' }
};
const flyRole = role => ({
  id: role,
  title: ROLE_WORDS[role].title,
  text: c => `${c.mode.academyCraftName()} · ${ROLE_WORDS[role].text}`,
  needs: c => !!c.mode.academyRole(role),
  start: c => c.mode.academyFly(c.mode.academyRole(role)),
  wait: 7
});
const withRole = (role, lesson) => ({ ...lesson, needs: c => !!c.mode.academyRole(role) && (!lesson.needs || lesson.needs(c)) });

const droneDown = {
  done: (c, s) => {
    if (c.mode.academyDrone) s.seen = true;
    return !!s.seen && !c.mode.academyDrone;
  }
};
const countTorpedoes = (c, s) => {
  const n = c.ui.torpAmmo ?? 0;
  if (n < (s.ammo ?? n)) s.fired = true;
  s.ammo = n;
};

// Every part's lessons (sfacademyparts.js).
export const PART_LESSONS = {
  basic: LESSONS,
  heroes: [
    {
      id: 'heroes',
      title: 'HEROES AND VILLAINS',
      text: c => `HEROES HAVE FAR STRONGER HULLS THAN OTHER CRAFT · YOUR HERO: ${c.mode.academyCraftName()}`,
      wait: 7
    },
    {
      id: 'cost',
      title: 'GETTING A HERO',
      text: c => `KILLS AND DAMAGE EARN BATTLE POINTS (BP) · A HERO COSTS ${c.mode.academyHeroCost()} BP IN THE HANGAR · ONE A SIDE AT A TIME`,
      wait: 10
    },
    abilityLesson(0),
    abilityLesson(1),
    abilityLesson(2),
    {
      id: 'recharge',
      title: 'RECHARGE',
      text: c => `AN ABILITY TAKES TIME TO RECHARGE · THE HUD COUNTS IT DOWN`,
      needs: c => !!heroAbilities(c.lead)[0],
      wait: 6
    },
    {
      id: 'villain',
      title: 'ENEMY HERO',
      text: c => `THE NEWS AT THE TOP LEFT NAMES EACH HERO THAT ARRIVES · {FLIGHT_TARGET} TARGETS ${c.mode.academyFoeName()}`,
      uses: [['FLIGHT_TARGET', 'FLIGHT_NEAREST', 'FLIGHT_TARGET_CYCLE']],
      needs: c => c.mode.academyHasFoe(),
      start: c => c.mode.academySpawnFoe(),
      done: c => !c.mode.academyFoe || c.ui.battlefrontTarget === c.mode.academyFoe
    },
    {
      id: 'duel',
      title: 'SHOOT DOWN THE HERO',
      text: c => {
        const st = heroAbilities(c.mode.academyFoe)[0];
        return st ? `${abilityName(st)}: ${ABILITY[st.def.kind].foe(st.def)}` : 'STAY BEHIND IT AND KEEP FIRING · STOP BEFORE YOUR BLASTERS OVERHEAT';
      },
      needs: c => c.mode.academyHasFoe(),
      start: c => c.mode.academySpawnFoe(),
      done: c => !c.mode.academyFoe
    },
    // (a side with no Hero to meet: a drone)
    { id: 'drone', title: 'SHOOT DOWN THE DRONE', text: 'AIM AT THE RING AHEAD OF THE DRONE', needs: c => !c.mode.academyHasFoe(), start: c => c.mode.academySpawnDrone(), ...droneDown },
    { id: 'end', title: 'TRAINING COMPLETE', text: 'SAVE YOUR BATTLE POINTS FOR A HERO', wait: 5, finish: c => c.mode.academyFinish() }
  ],
  types: [
    flyRole('interceptor'),
    withRole('interceptor', {
      id: 'catch',
      title: 'CATCH THE DRONE',
      text: 'HOLD {FLIGHT_BOOST} TO CATCH UP WITH THE DRONE · SHOOT IT DOWN',
      start: c => c.mode.academySpawnDrone(DRONE_FAST),
      ...droneDown
    }),
    flyRole('multirole'),
    withRole('multirole', {
      id: 'fighter',
      title: 'SHOOT DOWN THE DRONE',
      text: 'AIM AT THE RING AHEAD OF THE DRONE · SHOOT IT DOWN',
      start: c => c.mode.academySpawnDrone(DRONE_EVEN),
      ...droneDown
    }),
    withRole('multirole', {
      id: 'strike',
      title: 'NOW THE SHIP',
      text: '{FLIGHT_TARGET} TARGETS THE SHIP · {FLIGHT_HARDPOINT} PICKS A HARDPOINT · DESTROY ONE',
      start: (c, s) => (s.lost = deadHardpoints(c.target)),
      done: (c, s) => !guns(c.target) || deadHardpoints(c.target) > s.lost
    }),
    flyRole('bomber'),
    withRole('bomber', {
      id: 'run',
      title: c => (isMissile(c) ? 'MISSILE RUN' : 'TORPEDO RUN'),
      text: c =>
        isMissile(c)
          ? '{FLIGHT_HARDPOINT} PICKS A HARDPOINT · AIM AND FIRE MISSILES WITH {ALT_FIRE} · DESTROY TWO'
          : '{FLIGHT_HARDPOINT} PICKS A HARDPOINT · HOLD IT IN YOUR SIGHTS TO LOCK ON · FIRE WITH {ALT_FIRE} · DESTROY TWO',
      needs: c => starfighterCapabilities(c.lead).canTorp,
      start: (c, s) => {
        s.lost = deadHardpoints(c.target);
        s.want = Math.min(2, guns(c.target));
      },
      done: (c, s) => {
        countTorpedoes(c, s);
        c.mode.academyRearm(c.ui);
        return !guns(c.target) || (!!s.fired && deadHardpoints(c.target) >= s.lost + s.want);
      }
    }),
    // (a bomber with neither torpedoes nor missiles)
    withRole('bomber', {
      id: 'bombard',
      title: 'DESTROY A HARDPOINT',
      text: '{FLIGHT_TARGET} TARGETS THE SHIP · {FLIGHT_HARDPOINT} PICKS A HARDPOINT · DESTROY ONE',
      needs: c => !starfighterCapabilities(c.lead).canTorp,
      start: (c, s) => (s.lost = deadHardpoints(c.target)),
      done: (c, s) => !guns(c.target) || deadHardpoints(c.target) > s.lost
    }),
    { id: 'end', title: 'TRAINING COMPLETE', text: 'PICK YOUR CRAFT FOR THE JOB IN THE HANGAR', wait: 5, finish: c => c.mode.academyFinish() }
  ],
  practice: [
    { id: 'practice', title: 'TARGET PRACTICE', text: 'SHOOT DOWN THE DRONES · THEIR COLOUR SHOWS HOW WELL THEY FLY', wait: 8 },
    {
      id: 'tally',
      title: 'YOUR TALLY',
      text: 'YOUR KILLS AND ACCURACY ARE AT THE TOP · OPEN THE MENU WITH {=ESC} AND QUIT TO FINISH',
      padText: 'YOUR KILLS AND ACCURACY ARE AT THE TOP · OPEN THE MENU WITH {=LB + MENU} AND QUIT TO FINISH',
      wait: 9
    }
  ]
};
