// Flight Academy's lessons, on the pilot's page: one panel over the flight view with the lesson, the controls it teaches
// (the pilot's own keys, or the controller's buttons when they fly with one), and nothing else to do until it is done.
// A control not taught yet does nothing (keybinds.js setActionGate). The battle side is flightacademy.js.

import { keysOf, keyName, setActionGate } from './keybinds.js';
import { heatOf } from './sfheat.js';
import { shipHasSFoils } from './playerflight.js';
import { sfCraftFlight, starfighterCapabilities } from './starfighterdefs.js';
import { cruiseShare } from './sfcruise.js';
import { ALT_FIRE, sfAltFire } from './sfaltfire.js';

// Every control a lesson can hold back. The rest (pause, the controls list, HUD on and off, inverted pitch) always work.
const LOCKABLE = new Set([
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

// The controller's names for the controls (playerflight.js pollGamepad), and the mouse's.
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
  FLIGHT_LOOK_BEHIND: 'R3',
  FLIGHT_TARGET: 'LT',
  FLIGHT_NEAREST: 'LB + LT',
  FLIGHT_HARDPOINT: 'A',
  FLIGHT_WING_ATTACK: 'D-PAD UP',
  FLIGHT_WING_COVER: 'D-PAD DOWN',
  FLIGHT_WING_FORM: 'D-PAD LEFT',
  FLIGHT_TARGET_CYCLE: 'LT',
  FLIGHT_WING_FORMATION: 'D-PAD RIGHT',
  FLIGHT_WING_SPACING: 'LB + D-PAD UP',
  FLIGHT_CONTROLS: 'VIEW',
  PAUSE: 'MENU'
};
const MOUSE = { AIM: 'THE MOUSE', FIRE: 'LEFT MOUSE', ALT_FIRE: 'RIGHT MOUSE' };

// How a control reads in a lesson: the controller's button, else the mouse, else the pilot's own keys.
export function controlName(id, pad = false) {
  if (pad && PAD[id]) return PAD[id];
  if (MOUSE[id]) return MOUSE[id];
  const k = keysOf(id);
  return k.length ? k.map(keyName).join(' / ').toUpperCase() : 'UNBOUND';
}

// Fills a lesson's {CONTROL} places.
export const lessonText = (text, pad = false) => text.replace(/\{([A-Z_]+)\}/g, (_, id) => controlName(id, pad));

// The lessons, in order. `unlock`: the controls it teaches (they stay unlocked). `needs`: whether this craft has what it
// teaches. `start`: what happens as it begins. `done`: whether its task is done (`s` is the lesson's own state). `wait`:
// a lesson with no task moves on after this many seconds. A title or text can depend on the craft (a function of `c`).
export const LESSONS = [
  {
    id: 'welcome',
    title: 'FLIGHT ACADEMY',
    text: 'YOUR CRAFT CANNOT BE DESTROYED · EACH LESSON UNLOCKS NEW CONTROLS · {FLIGHT_CONTROLS} SHOWS THEM ALL',
    wait: 9
  },
  {
    id: 'hud',
    title: 'YOUR HUD',
    text: 'THE TOP BAR SHOWS THE BATTLE · YOUR CRAFT AND RADAR ARE BOTTOM RIGHT · THE MAP IS BOTTOM LEFT',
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
    unlock: ['FLIGHT_THROTTLE_UP', 'FLIGHT_THROTTLE_DOWN'],
    done: (c, s) => {
      if (c.fi.throttle > 0.95) s.full = true;
      return !!s.full && c.fi.throttle < 0.34;
    }
  },
  {
    id: 'roll',
    title: 'ROLL',
    text: 'ROLL LEFT WITH {FLIGHT_ROLL_LEFT} AND RIGHT WITH {FLIGHT_ROLL_RIGHT} · {FLIGHT_LEVEL} LEVELS YOU OUT',
    unlock: ['FLIGHT_ROLL_LEFT', 'FLIGHT_ROLL_RIGHT', 'FLIGHT_LEVEL'],
    done: (c, s) => (s.left || 0) > 0.5 && (s.right || 0) > 0.5 && !!s.levelled
  },
  {
    id: 'boost',
    title: 'BOOST',
    text: 'HOLD {FLIGHT_BOOST} TO BOOST · IT DRAINS, THEN REFILLS',
    unlock: ['FLIGHT_BOOST'],
    done: (c, s) => (s.boost || 0) > 1.5
  },
  {
    id: 'sfoils',
    title: 'S-FOILS',
    text: 'CLOSE YOUR S-FOILS WITH {FLIGHT_SFOILS} TO FLY FASTER · OPEN THEM AGAIN TO FIRE',
    unlock: ['FLIGHT_SFOILS'],
    needs: c => shipHasSFoils(c.lead),
    done: (c, s) => {
      if (c.fi.sFoils === false) s.closed = true;
      return !!s.closed && c.fi.sFoils !== false;
    }
  },
  {
    id: 'cruise',
    title: 'CRUISE',
    text: 'TURN TOWARD THE TARGET SHIP · HOLD FULL THROTTLE AND FLY STRAIGHT TO CRUISE · FIRING OR A HARD TURN ENDS IT',
    // (done once the craft has cruised and is near the ship, where the next lessons are flown)
    done: (c, s) => {
      if (cruiseShare(c.lead, c.lead.maxSpeed * sfCraftFlight(c.lead.type).pace) > CRUISE_SHARE) s.cruised = true;
      return !!s.cruised && !!c.target && Math.hypot(c.lead.x - c.target.x, c.lead.y - c.target.y) < CRUISE_NEAR + (c.target.hitA || 0);
    }
  },
  {
    id: 'fire',
    title: 'BLASTERS',
    text: 'FIRE AT THE TARGET SHIP WITH {FIRE} · LET GO BEFORE YOUR BLASTERS OVERHEAT',
    unlock: ['FIRE'],
    done: c => heatOf(c.lead, c.world.time) > 0.5
  },
  {
    id: 'target',
    title: 'TARGET THE SHIP',
    text: 'TARGET THE SHIP · {FLIGHT_TARGET} TARGETS WHAT IS AHEAD · {FLIGHT_NEAREST} THE NEAREST ENEMY',
    unlock: ['FLIGHT_TARGET', 'FLIGHT_NEAREST'],
    done: c => !!c.target && c.ui.battlefrontTarget === c.target
  },
  {
    id: 'hardpoint',
    title: 'DESTROY A HARDPOINT',
    text: 'PICK A HARDPOINT WITH {FLIGHT_HARDPOINT} · DESTROY IT',
    unlock: ['FLIGHT_HARDPOINT'],
    start: (c, s) => (s.lost = deadHardpoints(c.target)),
    done: (c, s) => !c.target || deadHardpoints(c.target) > s.lost
  },
  {
    id: 'torpedo',
    // (a missile is dumbfire: it does not lock)
    title: c => (isMissile(c) ? 'MISSILES' : 'TORPEDOES'),
    text: c => (isMissile(c) ? 'AIM AT THE SHIP · FIRE A MISSILE WITH {ALT_FIRE}' : 'KEEP THE SHIP IN YOUR SIGHTS UNTIL THE TORPEDO LOCKS · FIRE WITH {ALT_FIRE}'),
    unlock: ['ALT_FIRE'],
    needs: c => starfighterCapabilities(c.lead).canTorp,
    start: (c, s) => (s.ammo = c.ui.torpAmmo ?? 0),
    // (a torpedo only counts fired with a lock; a missile has none)
    done: (c, s) => (c.ui.torpAmmo ?? 0) < s.ammo && (isMissile(c) || !!s.locked)
  },
  {
    id: 'alt',
    title: c => ALT_FIRE[sfAltFire(c.lead)]?.label || 'LINKED SHOT',
    text: c => (sfAltFire(c.lead) === 'ion' ? 'FIRE AN ION SHOT WITH {ALT_FIRE}' : 'FIRE A LINKED SHOT WITH {ALT_FIRE} · ALL YOUR BLASTERS AT ONCE'),
    unlock: ['ALT_FIRE'],
    needs: c => !starfighterCapabilities(c.lead).canTorp && !!c.ui.altFire(c.lead),
    done: c => (c.lead.fstate?.altCd || 0) > 0
  },
  {
    id: 'views',
    title: 'VIEWS',
    text: '{FLIGHT_CAMERA} SWITCHES BETWEEN CHASE, COCKPIT AND HULL VIEWS · HOLD {FLIGHT_LOOK_BEHIND} TO LOOK BEHIND',
    unlock: ['FLIGHT_CAMERA', 'FLIGHT_LOOK_BEHIND'],
    start: (c, s) => (s.from = c.fi.cameraMode),
    done: (c, s) => {
      if (c.fi.cameraMode !== s.from) s.switched = true;
      if (c.ui.r?.chase?.lookBehind) s.behind = true;
      return !!s.switched && !!s.behind;
    }
  },
  {
    id: 'cycle',
    title: 'SWITCH TARGETS',
    text: 'A DRONE FIGHTER HAS ARRIVED · SWITCH YOUR TARGET BETWEEN THE SHIP AND THE DRONE WITH {FLIGHT_TARGET_CYCLE}',
    unlock: ['FLIGHT_TARGET_CYCLE'],
    start: c => c.mode.academySpawnDrone(),
    done: (c, s) => {
      const t = c.ui.battlefrontTarget;
      if (t && t === c.target) s.ship = (s.ship || 0) + 1;
      if (t && t === c.mode.academyDrone) s.drone = true;
      return !!s.drone && (s.ship || 0) > 0;
    }
  },
  {
    id: 'drone',
    title: 'SHOOT DOWN THE DRONE',
    text: 'AIM AT THE RING AHEAD OF IT · IT SHOWS WHERE YOUR SHOTS MEET IT',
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
    start: (c, s) => {
      s.fm = c.ui.ctl?.wingmanFormation;
      s.sp = c.ui.ctl?.wingmanSpacing;
    },
    done: (c, s) => c.ui.ctl?.wingmanFormation !== s.fm && c.ui.ctl?.wingmanSpacing !== s.sp
  },
  {
    id: 'pause',
    title: 'PAUSE',
    text: 'PAUSE WITH {PAUSE} · PRESS IT AGAIN TO CARRY ON',
    done: (c, s) => {
      if (c.ui.game.paused) s.paused = true;
      return !!s.paused && !c.ui.game.paused;
    }
  },
  {
    id: 'end',
    title: 'TRAINING COMPLETE',
    text: 'ALL CONTROLS UNLOCKED',
    unlock: [...LOCKABLE],
    wait: 4,
    finish: c => c.mode.academyFinish()
  }
];

// How far (radians) the steering lesson wants the craft turned each way: left, right, up and down.
const STEER_EACH = 0.4;
// The cruising lesson: how far into its cruising speed the craft must get, and how near the target ship it must then be.
const CRUISE_SHARE = 0.6,
  CRUISE_NEAR = 1800;
// The pace between lessons: a lesson stays up at least MIN_SHOW seconds before its task can count, stays up marked done
// for DONE_HOLD seconds, and the panel is then away for GAP seconds before the next one.
const MIN_SHOW = 2,
  DONE_HOLD = 2.5,
  GAP = 1.2;
const isMissile = c => starfighterCapabilities(c.lead).ordnanceKind === 'missile';
const deadHardpoints = t => (t?.hardpoints || []).filter(h => !h.alive).length;

// The panel scales with the window's height (--u), on a solid backing so it reads over anything behind it. It stays up
// when the pilot turns the flight HUD off: the lessons are not part of the HUD.
const CSS = `
#sfAcademy{--u:clamp(1px,calc(100vh / 1080),2.2px);position:fixed;left:50%;top:13%;transform:translateX(-50%);
z-index:30;pointer-events:none;min-width:calc(560 * var(--u));max-width:min(calc(1100 * var(--u)),80vw);
padding:calc(16 * var(--u)) calc(30 * var(--u)) calc(18 * var(--u));background:rgba(4,7,12,.93);
border:calc(1.5 * var(--u)) solid var(--acc,#e88b72);border-left-width:calc(6 * var(--u));border-radius:calc(3 * var(--u));
box-shadow:0 0 calc(24 * var(--u)) rgba(0,0,0,.75);font-family:inherit;color:#eef3f8;text-align:left;letter-spacing:.06em;
text-shadow:0 1px 2px #000}
#sfAcademy .step{font-size:calc(15 * var(--u));opacity:.75}
#sfAcademy .title{font-size:calc(30 * var(--u));color:var(--acc,#e88b72);margin:calc(3 * var(--u)) 0 calc(8 * var(--u))}
#sfAcademy .text{font-size:calc(21 * var(--u));line-height:1.45}
#sfAcademy.done .title::after{content:'  ·  DONE';opacity:.8}`;

// The lesson colour: the pilot's side's (as its Hangar shows it).
const accentOf = factionName => {
  const k = String(factionName || '').toUpperCase();
  if (k.includes('EMPIRE')) return '#7bc6f7';
  if (/UNDERWORLD|ZANN|PIRATE|HUTT/.test(k)) return '#f6d872';
  return '#e88b72';
};

export class AcademyLessons {
  constructor(ui) {
    this.ui = ui;
    this.at = -1; // the lesson being flown (index into LESSONS), -1 before the pilot is out of their jump
    this.state = {};
    this.unlocked = new Set();
    this.shown = 0; // seconds the current lesson has been up
    this.doneFor = 0; // seconds since its task was done (it stays up a moment marked done)
    this.el = null;
    setActionGate(id => !LOCKABLE.has(id) || this.unlocked.has(id));
  }

  // The lesson's context: the pilot's craft and controls, the target ship, the battle.
  context() {
    const ui = this.ui,
      world = ui.world,
      mode = world?.starfighterMode,
      sq = ui.direct,
      lead = sq && (sq.isSquad ? sq.fighters.find(f => !f.dead) : sq);
    if (!mode || !lead || !ui.flightInput) return null;
    return { ui, world, mode, lead, fi: ui.flightInput, target: mode.academyParts().target };
  }

  update(dt) {
    const ui = this.ui;
    if (ui.world?.winner) return this.dispose();
    const c = this.context();
    if (!c || ui.sfCutscene || c.lead.hyper) return this.show(false);
    if (this.at < 0) this.begin(0, c);
    const L = LESSONS[this.at],
      s = this.state;
    this.track(c, dt);
    // (between two lessons the panel is away for a moment)
    if (this.gap > 0) {
      this.gap -= dt;
      if (this.gap > 0) return this.show(false);
      this.begin(this.at + 1, c);
      return this.draw(c, false);
    }
    this.shown += dt;
    // (a task done counts once, and only after the lesson has been up long enough to read)
    if (!s.complete && (L.wait ? this.shown >= L.wait : !!L.done?.(c, s) && this.shown >= MIN_SHOW)) {
      s.complete = true;
      if (!L.wait) ui.game.audio?.play?.('GUI_Button_Press_2_SFX');
    }
    if (s.complete) {
      this.doneFor += dt;
      if (L.finish) {
        L.finish(c);
        return this.dispose();
      }
      if (this.doneFor >= (L.wait ? 0 : DONE_HOLD)) {
        this.gap = GAP;
        return this.show(false);
      }
    }
    this.draw(c, !!s.complete && !L.wait);
  }

  // What the lessons count over time: how far the nose has turned, how long the pilot has rolled each way and boosted.
  track(c, dt) {
    const s = this.state,
      L = c.lead;
    if (this.last) {
      let dh = (L.heading || 0) - this.last.h;
      if (dh > Math.PI) dh -= 2 * Math.PI;
      if (dh < -Math.PI) dh += 2 * Math.PI;
      const dp = (L.pitch || 0) - this.last.p;
      if (dh > 0) s.yawL = (s.yawL || 0) + dh;
      else s.yawR = (s.yawR || 0) - dh;
      if (dp > 0) s.up = (s.up || 0) + dp;
      else s.down = (s.down || 0) - dp;
    }
    this.last = { h: L.heading || 0, p: L.pitch || 0 };
    const roll = this.ui.ctl?.roll || 0;
    if (roll > 0.4) s.left = (s.left || 0) + dt;
    if (roll < -0.4) s.right = (s.right || 0) + dt;
    if ((c.fi.boostVisual || 0) > 0.3) s.boost = (s.boost || 0) + dt;
    if ((this.ui.levelTimer || 0) > 0) s.levelled = true;
    if ((this.ui.torpedoLockTimer || 0) >= 2) s.locked = true;
  }

  // Starts lesson `i`, skipping any this craft has nothing for.
  begin(i, c) {
    while (i < LESSONS.length - 1 && LESSONS[i].needs && !LESSONS[i].needs(c)) i++;
    this.at = i;
    this.state = {};
    this.shown = this.doneFor = this.gap = 0;
    const L = LESSONS[i];
    for (const id of L.unlock || []) this.unlocked.add(id);
    L.start?.(c, this.state);
  }

  show(on) {
    if (this.el) this.el.style.display = on ? '' : 'none';
  }

  draw(c, done) {
    if (typeof document === 'undefined') return;
    if (!this.el) {
      if (!document.getElementById('sfAcademyCss')) {
        const st = document.createElement('style');
        st.id = 'sfAcademyCss';
        st.textContent = CSS;
        document.head.appendChild(st);
      }
      this.el = document.createElement('div');
      this.el.id = 'sfAcademy';
      this.el.innerHTML = '<div class="step"></div><div class="title"></div><div class="text"></div>';
      this.el.style.setProperty('--acc', accentOf(this.ui.player?.team?.factionName || this.ui.player?.factionName));
      document.body.appendChild(this.el);
    }
    // (lessons are numbered among those this craft has, without the welcome and the end)
    const L = LESSONS[this.at],
      pad = !!c.fi.usingGamepad,
      // (numbered among the lessons with a task: the timed ones, welcome, HUD and end, are not counted)
      flown = LESSONS.filter(l => !l.wait && (!l.needs || l.needs(c))),
      count = flown.length,
      n = flown.indexOf(L) + 1;
    const key = `${this.at}|${pad}|${done}`;
    if (this.drawn !== key) {
      this.drawn = key;
      const [step, title, text] = this.el.children;
      step.textContent = L.wait ? '' : `LESSON ${n} OF ${count}`;
      title.textContent = typeof L.title === 'function' ? L.title(c) : L.title;
      text.textContent = lessonText(typeof L.text === 'function' ? L.text(c) : L.text, pad);
      this.el.classList.toggle('done', done);
    }
    this.show(true);
  }

  dispose() {
    setActionGate(null);
    this.el?.remove();
    this.el = null;
  }
}

