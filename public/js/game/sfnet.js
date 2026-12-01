// Host-authoritative networking for the starfighter modes (Flash Action, Fleet Battle, Deep Strike), so a pilot can
// join a battle that is already being fought. The host runs the one real battle; every other player's page holds a
// copy of it that the host keeps in step:
// - ships and squadrons the host makes are made on the copy, with the host's ids, and leave it when they leave the
//   host's battle;
// - where every ship is comes 15 times a second (snapshots, drawn SNAP.delay behind so there are two to go between);
// - shots are flown on the copy for the look of them only: the host's battle decides every hit, and tells the pilots
//   whose shots hit and who were hit (sf-n). It tests a pilot's guns against where they saw each fighter (sfhits.js).
//   Homing torpedoes and missiles are not flown on the copy at all: the host says where they are and how they end;
// - the mode's own state (tickets, phases, timers, scores, events) comes 4 times a second, so the HUD, the scoreboard
//   and the ending are worked out on the copy just as on the host;
// - the pilot's own fighter is flown on their page, so steering answers at once: its pose and its controls go to the
//   host, which puts the host's copy of the fighter where the pilot has it and fires its guns from there.
// It goes over the same lobby relay and direct links as the lockstep game (net.js); a battle that takes late
// joiners stays open on the relay (multiplayer.js does not lock it).
import { gunsLocked, lockGuns } from './sfheat.js';
import { db, particleFile } from '../gamedata.js';
import { execute } from './commands.js';
import { encodeDirectState } from './spacebattlehooks.js';
import { Player, HYPER, LOGIC_FPS, directState } from './sim.js';
import { guideOrdnance } from './sfordnance.js';
import { notePast, seenDelay } from './sfhits.js';
import { crash } from './sfcrash.js';
import { fireSound, weaponFireSound } from './weaponswap.js';
import { sfPilotsPerSide, sfSquadsPerSide } from './starfightermodes.js';
import { normalizeFighterStats, normalizeLaunched } from './starfighterfleets.js';
import { sfWeaponVfx } from './shipscale.js';
import { toMainMenu } from './transit.js';

export const SNAP = { every: 1 / 15, delay: 0.15, keep: 12, drift: 0.5 };
const MODE_EVERY = 0.25,
  FLAG_EVERY = 0.5,
  // Ships further than this from a pilot, and ships bigger than fighters, are sent every FAR_EVERY snapshots; shots
// further than this are not sent.
  FAR = 9000,
  FAR_EVERY = 3,
  INPUT_EVERY = 1 / 30,
  // Pilots one battle seats on the lobby relay (each costs the relay about 45 messages a second), and how much less often
  // a pilot on it sends its controls.
  RELAY_SEATS = 12,
  RELAY_INPUT_SLOWER = 2,
  READY_EVERY = 2000,
  // How long a page asks for the host's battle before it gives up (ms), and how long the host's countdown waits for
  // the pilots who are still loading (seconds of battle).
  GIVE_UP = 120000,
  HOLD = 20,
  // Where a pilot's own fighter is (they fly it) counts this long after it last came.
  POSE_FRESH = 0.5,
  // How far a page may move its pilot's fighter: a budget that fills at MOVE_RATE units a second, up to MOVE_MAX (a page
  // that stalled catches up over a few steps), or MOVE_FIRST from where the host has it when there is no recent pose.
  MOVE_RATE = 2500,
  MOVE_MAX = 1500,
  MOVE_FIRST = 3100,
  // How often a page may have the whole battle sent again (seconds of battle), and ask for a seat or vote (ms).
  RESYNC_EVERY = 1.5,
  ASK_EVERY = 400,
  // Where a shot's row has the host's id of a homing one.
  HOMING_ID = 25,
  ANG = 32767 / Math.PI;

// Events of the host's battle the pages see as their own (the HUD, banners, cutscenes and the ending listen for them).
// `killed` and `died` are not among them: a page's copy raises those itself when the host's kill reaches it.
const FORWARD = new Set([
  'sfPhaseBanner',
  'sfVictoryNear',
  'sfPlayerSpawned',
  'sfScore',
  'sfKillNote',
  'sfSquadWiped',
  'sfCutscene',
  'sfOpening',
  'sfEndCutscene',
  'gameover',
  'teamDefeated'
]);
// The mode's fields that are not state: what it is part of, and what the copy works out for itself.
// (A Fleet Battle side's lanes, and the caches of where hulls and obstacles are, only steer the host's set pieces.)
const MODE_SKIP = new Set(['world', 'options', 'lanes', 'hullCache', 'obstacleList', 'story', 'dsCourse', 'dsLead', 'dsBack']),
  // A field bigger than this is working state of the host's, not something a page shows.
  BIG = 16384;

const wrapA = a => {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
};
const lerpA = (a, b, k) => a + wrapA(b - a) * k;
const r1 = v => Math.round(v * 10) / 10;
const r3 = v => Math.round(v * 1000) / 1000;

function toB64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function fromB64(s) {
  const bin = atob(s),
    out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

// --- References between the battles: ships, squadrons, players, sides, hardpoints and game types go by id or name.
const isEntity = v => v.world && v.type && v.id !== undefined && (v.isSquad !== undefined || v.fighters !== undefined || v.hardpoints !== undefined);
const isPlayer = v => v instanceof Player;
const isTeam = v => Array.isArray(v.players) && 'station' in v && 'bit' in v;
const isHardpoint = v => v.unit && v.def && 'alive' in v && Array.isArray(v.unit.hardpoints);
const isGameType = v => typeof v.name === 'string' && typeof v.str === 'function' && typeof v.num === 'function';

export function encodeRef(v, depth = 0) {
  if (v === null || v === undefined) return v === null ? null : undefined;
  const t = typeof v;
  if (t === 'number') return Number.isFinite(v) ? r3(v) : null;
  if (t === 'string' || t === 'boolean') return v;
  if (t !== 'object') return undefined;
  if (depth > 6) return null;
  if (v.isColor || v.isVector3 || v.isQuaternion || v.isObject3D || v.isMatrix4) return undefined;
  if (isHardpoint(v)) return { $h: [v.unit.id, v.unit.hardpoints.indexOf(v)] };
  if (isEntity(v)) return { $u: v.id };
  if (isPlayer(v)) return { $p: v.id };
  if (isTeam(v)) return { $t: v.id };
  if (isGameType(v)) return { $y: v.name };
  if (Array.isArray(v)) return v.map(x => {
    const e = encodeRef(x, depth + 1);
    return e === undefined ? null : e;
  });
  if (v instanceof Map) return { $m: [...v].map(([a, b]) => [encodeRef(a, depth + 1), encodeRef(b, depth + 1)]) };
  if (v instanceof Set) return { $s: [...v].map(x => encodeRef(x, depth + 1)) };
  const o = {};
  for (const k of Object.keys(v)) {
    const e = encodeRef(v[k], depth + 1);
    if (e !== undefined) o[k] = e;
  }
  return o;
}

export function decodeRef(v, find) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(x => decodeRef(x, find));
  if (v.$u !== undefined) return find.entity(v.$u);
  if (v.$p !== undefined) return find.player(v.$p);
  if (v.$t !== undefined) return find.team(v.$t);
  if (v.$y !== undefined) return db.type(v.$y) || null;
  if (v.$h !== undefined) {
    const u = find.entity(v.$h[0]);
    return u?.hardpoints?.[v.$h[1]] || null;
  }
  if (v.$m !== undefined) return new Map(v.$m.map(([a, b]) => [decodeRef(a, find), decodeRef(b, find)]));
  if (v.$s !== undefined) return new Set(v.$s.map(x => decodeRef(x, find)));
  const o = {};
  for (const k of Object.keys(v)) o[k] = decodeRef(v[k], find);
  return o;
}

// The mode's state as path -> JSON text: its own fields, and each field of each side's and each pilot's state.
function modeFlat(mode) {
  const out = new Map();
  for (const k of Object.keys(mode)) {
    if (MODE_SKIP.has(k)) continue;
    const v = mode[k];
    if (typeof v === 'function') continue;
    if (v instanceof Map && (k === 'teamState' || k === 'playerState')) {
      out.set(k, JSON.stringify([...v.keys()]));
      for (const [mk, obj] of v)
        for (const f of Object.keys(obj)) {
          if (MODE_SKIP.has(f)) continue;
          const e = encodeRef(obj[f]);
          if (e === undefined) continue;
          const j = JSON.stringify(e);
          if (j.length <= BIG) out.set(k + '|' + mk + '|' + f, j);
        }
      continue;
    }
    const e = encodeRef(v);
    if (e === undefined) continue;
    const j = JSON.stringify(e);
    if (j.length <= BIG) out.set(k, j);
  }
  return out;
}

// The marks a mode puts on ships (sfCruiser, sfFocus, sfSystems, sfNoHp, ...) and a few the HUD reads.
const FLAG_KEYS = new Set(['cannotDie', 'invulnerable', 'scale']),
  // how the host steers its set pieces, who has hit what (the host works out the assists), and the pilot's own mark
  // (each page has its own)
  FLAG_SKIP = new Set(['sfPiloted', 'sfLane', 'sfFlight', 'sfSlot', 'sfWingLead', 'sfHz', 'sfZ0', 'sfVz', 'sfYaw', 'sfHitBy']);
function unitFlags(u) {
  const out = {};
  for (const k of Object.keys(u)) if ((k.startsWith('sf') && !FLAG_SKIP.has(k)) || FLAG_KEYS.has(k)) {
    const e = encodeRef(u[k]);
    if (e !== undefined && JSON.stringify(e).length <= 512) out[k] = e;
  }
  return out;
}

// A ship's pose and state in a snapshot: id, position, heading/pitch/roll, speed, hull and shields, and its jump.
const REC = 27,
  HYP = 14;
function writeUnit(dv, o, u) {
  dv.setUint32(o, u.id);
  dv.setFloat32(o + 4, u.x);
  dv.setFloat32(o + 8, u.y);
  dv.setFloat32(o + 12, u.z || 0);
  dv.setInt16(o + 16, Math.round(wrapA(u.heading || 0) * ANG));
  dv.setInt16(o + 18, Math.round(wrapA(u.pitch || 0) * ANG));
  dv.setInt16(o + 20, Math.round(wrapA(u.roll || 0) * ANG));
  dv.setUint16(o + 22, Math.max(0, Math.min(65535, Math.round((u.speed || 0) * 4))));
  dv.setUint8(o + 24, u.maxHealth > 0 ? Math.max(0, Math.min(255, Math.ceil((u.health / u.maxHealth) * 255))) : 255);
  dv.setUint8(o + 25, u.maxShield > 0 ? Math.max(0, Math.min(255, Math.round(((u.shield || 0) / u.maxShield) * 255))) : 0);
  const h = u.hyper,
    hold = h && ((h.holdUntil && u.world.time < h.holdUntil) || u.world.holdHyperspace);
  dv.setUint8(o + 26, (h ? 1 : 0) | (h?.out ? 2 : 0) | (hold ? 4 : 0) | (h?.shown ? 8 : 0));
  if (!h) return REC;
  dv.setFloat32(o + 27, h.f);
  dv.setFloat32(o + 31, h.tx);
  dv.setFloat32(o + 35, h.ty);
  dv.setInt16(o + 39, Math.round(wrapA(h.h) * ANG));
  return REC + HYP;
}

export class SfNet {
  constructor(game, cfg) {
    this.game = game;
    this.world = game.world;
    this.cfg = cfg;
    this.role = cfg.role;
    this.session = cfg.session;
    // host
    this.peers = new Map(); // peer -> { player, ready, focus, n, defs, name }
    this.gone = new Set(); // peers that left (the next battle's set-up drops them)
    this.known = new Map(); // id -> entity the pages have
    this.events = [];
    this.shots = [];
    this.snapAt = 0;
    this.modeAt = 0;
    this.flagAt = 0;
    this.modeSent = new Map();
    this.flagSent = new Map();
    this.hpSent = new Map();
    this.plSent = '';
    this.defIds = new Map();
    this.sentBytes = 0;
    this.homing = new Map(); // id -> homing shot the pages have
    this.homingEnds = new Map(); // id -> where one ended, and the ship it hit
    // client
    this.homers = new Map(); // host's id -> our copy of a homing shot
    this.byId = new Map();
    this.track = new Map();
    this.defs = new Map();
    this.clock = null;
    this.hostT = 0;
    this.recvAt = 0;
    this.ready = false;
    this.applying = 0;
    this.inAt = 0;
    this.lastButtons = '';
  }

  now() {
    return this.cfg.now ? this.cfg.now() : performance.now();
  }

  start() {
    const S = this.session;
    if (this.role === 'host') {
      this.hookHost();
      this.offs = [
        S.on('message', (from, m) => this.hostMessage(from, m)),
        S.on('join', (p, name) => this.peerOf(p, name)),
        S.on('leave', p => this.release(p))
      ];
      for (const p of this.cfg.peers || []) this.peerOf(p);
      // (pilots who left while this page was loading)
      const links = S.links;
      if (links instanceof Map)
        for (const p of this.world.players.filter(x => x.id >= 0 && x.human && x.peer !== undefined && x.peer !== this.hostPeer)) if (!links.has(p.peer)) this.release(p.peer);
      this.holdCountdown();
      // the game list shows the battle as under way, with how many pilots it has and can take
      if (this.cfg.listing) {
        this.list();
        this.listTimer = setInterval(() => this.list(), 30000);
      }
    } else {
      this.hookClient();
      this.offs = [S.on('message', (from, m) => from === 0 && this.clientMessage(m)), S.on('closed', () => this.hostGone('The host has left the game.'))];
      S.watchHost = true;
      // (the host may have gone while this page was loading)
      if (S.closing) return this.hostGone('The host has left the game.');
      const hello = () => !this.ready && S.send(0, { k: 'sf-ready' });
      hello();
      const from = this.now();
      this.readyTimer = setInterval(() => {
        if (this.ready || this.game.over) return clearInterval(this.readyTimer);
        if (this.now() - from < GIVE_UP) return hello();
        clearInterval(this.readyTimer);
        this.hostGone('The battle did not start.');
      }, READY_EVERY);
    }
  }

  // A joined page without its host: says why, then goes back to the main menu. Once the battle is over the end
  // scoreboard says so instead and stays up for Leave Match.
  hostGone(why) {
    clearInterval(this.readyTimer);
    if (this.game.over || this.goneTimer) return;
    this.game.message?.(why, 'bad');
    this.goneTimer = setTimeout(() => {
      if (!this.game.over && globalThis.game === this.game) toMainMenu();
    }, 3000);
  }

  stop() {
    clearInterval(this.readyTimer);
    clearTimeout(this.goneTimer);
    clearInterval(this.listTimer);
    for (const off of this.offs || []) off?.();
    this.offs = null;
  }

  // ---------------------------------------------------------------- host

  peerOf(p, name) {
    let P = this.peers.get(p);
    if (!P) this.peers.set(p, (P = { player: null, ready: false, focus: null, n: 0, defs: new Set(), name: '', notes: [] }));
    if (name) P.name = String(name).slice(0, 24);
    if (!P.player) P.player = this.world.players.find(x => x.peer === p) || null;
    return P;
  }

  hookHost() {
    const w = this.world,
      self = this;
    const updateEnd = w.updateEnd;
    w.updateEnd = function () {
      updateEnd.call(this);
      self.hostStep();
    };
    const kill = w.kill;
    w.kill = function (u, attacker) {
      const was = u.dead;
      kill.call(this, u, attacker);
      if (!was && u.dead && self.known.has(u.id)) {
        self.known.delete(u.id);
        self.events.push(['k', u.id, encodeRef(attacker) ?? null, r1(u.x), r1(u.y), r1(u.z || 0)]);
      }
    };
    const destroyHardpoint = w.destroyHardpoint;
    w.destroyHardpoint = function (unit, hp, attacker) {
      const was = hp.alive;
      const r = destroyHardpoint.call(this, unit, hp, attacker);
      if (was && !hp.alive && self.known.has(unit.id)) self.events.push(['hd', unit.id, unit.hardpoints.indexOf(hp), encodeRef(attacker) ?? null]);
      return r;
    };
    const addShot = w.addShot;
    w.addShot = function (made) {
      if (made.from && !made.homing) made.lag = self.pilotOf(made.from)?.delay || 0;
      const shot = addShot.call(this, made);
      if (self.anyReady() && self.shotOut(made) && made.homing) self.homing.set(made.id, shot);
      return shot;
    };
    // How each homing shot ends: on a ship, or not.
    const shotStruck = w.shotStruck;
    w.shotStruck = function (p, struck, x0, y0, z0) {
      const k = this.strikeAlong,
        hit = this._hitters[struck];
      shotStruck.call(this, p, struck, x0, y0, z0);
      if (p.homing && self.homing.has(p.id)) self.homingEnds.set(p.id, [x0 + (p.x - x0) * k, y0 + (p.y - y0) * k, z0 + (p.z - z0) * k, hit.id]);
    };
    const shotEnded = w.shotEnded;
    w.shotEnded = function (p) {
      if (p.homing && self.homing.has(p.id) && !self.homingEnds.has(p.id)) self.homingEnds.set(p.id, [p.x, p.y, p.z, 0]);
      shotEnded.call(this, p);
    };
    w.flownElsewhere = u => !!this.pilotOf(u);
    const pilotNote = w.pilotNote;
    w.pilotNote = function (u, kind, data) {
      pilotNote.call(this, u, kind, data);
      self.pilotOf(u)?.notes.push([kind, encodeRef(data) ?? null]);
    };
    const onEvent = w.onEvent;
    w.onEvent = (kind, data) => {
      onEvent(kind, data);
      if (FORWARD.has(kind) && this.anyReady()) this.events.push(['ev', kind, encodeRef(data) ?? null]);
    };
    // A pilot's own fighter goes where they fly it.
    const moves = w.fighterMoves,
      run = moves.run;
    moves.run = function (dt) {
      const list = run.call(this, dt);
      for (const u of list) self.posed(u);
      return list;
    };
    const moveFighters = w.moveFighters;
    w.moveFighters = function (dt) {
      moveFighters.call(this, dt);
      for (const P of self.peers.values()) {
        const u = P.flown;
        if (u && !u.dead && !u.hyper && u.netPose && !u.netPose.used) self.place(u, u.netPose);
      }
    };
    // A side's seats: one a squadron. A player who left gives theirs back to an AI pilot.
    const mode = w.starfighterMode;
    if (mode) {
      const left = mode.onPlayerLeft?.bind(mode);
      mode.onPlayerLeft = player => {
        left?.(player);
        this.unseat(player);
      };
    }
  }

  list() {
    const L = this.cfg.listing,
      mode = this.world.starfighterMode;
    if (!L || !this.session.setListing || this.game.over) return;
    const players = this.world.players.filter(p => p.id >= 0 && p.human && !p.left).length;
    // the battle being fought now (after a vote it can be another map or mode than the one the game was listed with)
    const S = this.game.setup || {};
    this.session.setListing({ ...L, map: S.mapFile || L.map, mode: S.starfighterMode || L.mode, started: true, players, slots: sfPilotsPerSide(mode?.kind) * 2 });
  }

  // The joined pilot who is flying `u`, if any.
  pilotOf(u) {
    for (const P of this.peers.values()) if (P.ready && P.flown === u) return P;
    return null;
  }

  get hostPeer() {
    return this.cfg.me ?? 0;
  }

  // The countdown to launch waits for the pilots whose pages are still loading, up to HOLD seconds. Everyone then has
  // the whole of it to choose a craft. Once it has started, it does not wait for a pilot who joins later.
  holdCountdown() {
    const mode = this.world.starfighterMode;
    if (!mode || this.held) return;
    const loading = this.world.players.filter(p => p.id >= 0 && p.human && !p.left && p.peer !== undefined && p.peer !== this.hostPeer && !this.peers.get(p.peer)?.ready).length;
    this.held = mode.matchLive || !loading || this.world.time >= HOLD;
    mode.preMatchWait = this.held ? 0 : loading;
  }

  anyReady() {
    for (const P of this.peers.values()) if (P.ready) return true;
    return false;
  }

  posed(u) {
    const pose = u.netPose;
    if (!pose || !u.fstate || this.world.time - pose.at > POSE_FRESH || !this.world.isPossessed(u)) return;
    u.fstate.battlefrontPose = { x: pose.x, y: pose.y, z: pose.z, heading: pose.heading, pitch: pose.pitch, roll: pose.roll, speed: pose.speed, flip: pose.flip };
    pose.used = true;
  }

  place(u, pose) {
    if (this.world.time - pose.at > POSE_FRESH) return;
    u.x = pose.x;
    u.y = pose.y;
    u.z = pose.z;
    u.heading = pose.heading;
    u.pitch = pose.pitch;
    u.roll = pose.roll;
    u.speed = pose.speed;
    pose.used = true;
  }

  shotOut(made) {
    if (!made.def || made.point || made.wait || !made.target || made.target.spot) return false;
    const name = made.def.name;
    let d = this.defIds.get(name);
    if (d === undefined) {
      this.defIds.set(name, (d = this.defIds.size));
      this.events.push(['d', d, name]);
    }
    const t = made.target,
      hp = made.targetHp && t.hardpoints ? t.hardpoints.indexOf(made.targetHp) : -1;
    this.shots.push({
      from: made.from,
      missile: !!made.missile,
      x: made.x,
      y: made.y,
      r: [
        d,
        made.from?.id || 0,
        t.id || 0,
        hp,
        r1(made.x),
        r1(made.y),
        r1(made.z),
        r1(made.vx),
        r1(made.vy),
        r1(made.vz),
        r1(made.ox || 0),
        r1(made.oy || 0),
        r1(made.oz || 0),
        r1(made.aim?.x ?? 0),
        r1(made.aim?.y ?? 0),
        r1(made.aim?.z ?? 0),
        Math.round(made.reach || 0),
        r3(made.width || 0),
        r3(made.length || 0),
        r3(made.vfx || 1),
        // (32: fired at a point in space, a pilot's free aim or a dumbfire missile, not at a craft)
        (made.homing ? 1 : 0) | (made.missile ? 2 : 0) | (made.cover ? 4 : 0) | (made.shields ? 8 : 0) | (made.hull ? 16 : 0) | (t.free ? 32 : 0),
        made.cat,
        Math.round(made.damage || 0),
        r3(made.ion || 0),
        made.owner?.id ?? -1,
        made.homing ? made.id : 0,
        made.guide || 0,
        t.free ? r1(t.x) : 0,
        t.free ? r1(t.y) : 0,
        t.free ? r1(t.z || 0) : 0
      ]
    });
    return true;
  }

  // Where each homing shot is now, and (reliably) how each one that has ended since the last look did.
  homingOut() {
    if (!this.homing.size) return [];
    const live = new Set(),
      rows = [];
    for (const p of this.world.projectiles) {
      if (!p.homing || p.dead) continue;
      const id = p.id;
      if (!this.homing.has(id)) continue;
      live.add(id);
      rows.push({ x: p.x, y: p.y, r: [id, r1(p.x), r1(p.y), r1(p.z), r1(p.vx), r1(p.vy), r1(p.vz), p.target ? 1 : 0] });
    }
    for (const id of this.homing.keys()) {
      if (live.has(id)) continue;
      this.homing.delete(id);
      // (one with no end noted was shot down)
      const [x, y, z, hit] = this.homingEnds.get(id) || [];
      this.homingEnds.delete(id);
      this.events.push(x === undefined ? ['x', id] : ['x', id, r1(x), r1(y), r1(z), hit]);
    }
    return rows;
  }

  hostMessage(from, m) {
    if (!m || typeof m.k !== 'string') return;
    const P = this.peerOf(from);
    if (m.k === 'hello' || m.k === 'sf-side') {
      // (a battle that is won takes no more pilots: the page keeps asking, and the next battle answers)
      if (this.world.winner) return;
      const t = this.now();
      if (t - (P.asked?.[m.k] ?? -Infinity) < ASK_EVERY) return;
      (P.asked ||= {})[m.k] = t;
      return m.k === 'hello' ? this.hello(from, m, P) : this.seatFor(from, P, m.team);
    }
    if (m.k === 'sf-ready') {
      if (P.ready) return;
      if (!P.player) P.player = this.world.players.find(x => x.peer === from) || null;
      // (the battle's stream is for pilots with a seat)
      if (!P.player) return;
      P.seq = 0;
      this.session.send(from, { ...this.rosterFor(P), q: 0 });
      P.ready = true;
      return;
    }
    const player = P.player;
    if (!player || !P.ready) return;
    if (m.k === 'sf-resync') {
      // a page that missed some of the battle's news: the whole battle again, numbered as the news it last had
      if (this.world.time - (P.resyncAt ?? -Infinity) < RESYNC_EVERY) return;
      P.resyncAt = this.world.time;
      this.session.send(from, { ...this.rosterFor(P), q: P.seq, re: 1 });
      return;
    }
    if (m.k === 'sf-in') this.input(P, player, m);
    else if (m.k === 'sf-crash') P.flown && P.flown.id === m.id && crash(this.world, P.flown, +m.v || 0, 0.4);
    else if (m.k === 'sf-spawn') execute(this.world, player, { c: 'sfSpawn', ship: String(m.ship || '').slice(0, 80) });
    else if (m.k === 'sf-chat') this.chat?.(player, m);
  }

  input(P, player, m) {
    const w = this.world;
    const fin = v => (Number.isFinite(+v) ? +v : 0);
    if (Array.isArray(m.c)) P.focus = { x: fin(m.c[0]), y: fin(m.c[1]) };
    if (m.id === undefined) return;
    const id = fin(m.id);
    if (m.m === null || Array.isArray(m.m)) execute(w, player, { c: 'bfSteer', id, m: m.m === null ? null : m.m.slice(0, 24).map(fin) });
    const fid = w.possessedByPlayer?.get(player.id);
    const u = fid ? this.findUnit(fid) : null;
    P.flown = u && !u.dead ? u : null;
    if (m.t !== undefined) P.delay = seenDelay(P.delay, w.time, m.t);
    // (in hyperspace the jump moves the fighter, not its page)
    if (P.flown && !P.flown.hyper && Array.isArray(m.p) && m.p.length >= 7 && m.p.every(Number.isFinite)) {
      let [x, y, z, heading, pitch, roll, speed, flip] = m.p;
      // where a page says its fighter is: inside the map, and no further than a fighter could have flown since (the
      // moves of a page that sends often, or in bursts, share one budget)
      const u = P.flown,
        last = u.netPose && w.time - u.netPose.at < 1 ? u.netPose : null,
        from = last || { x: u.x, y: u.y, z: u.z || 0 };
      P.move = Math.min(MOVE_MAX, (P.move ?? MOVE_MAX) + MOVE_RATE * Math.max(0, w.time - (P.moveAt ?? w.time)));
      P.moveAt = w.time;
      const reach = last ? P.move : MOVE_FIRST,
        dx = x - from.x,
        dy = y - from.y,
        dz = z - from.z,
        d = Math.hypot(dx, dy, dz);
      if (d > reach) {
        const k = reach / d;
        x = from.x + dx * k;
        y = from.y + dy * k;
        z = from.z + dz * k;
      }
      if (last) P.move = Math.max(0, P.move - Math.min(d, reach));
      if (w.min && w.max) {
        x = Math.max(w.min.x - 2000, Math.min(w.max.x + 2000, x));
        y = Math.max(w.min.y - 2000, Math.min(w.max.y + 2000, y));
      }
      z = Math.max(-20000, Math.min(20000, z));
      speed = Math.max(0, Math.min(5000, speed));
      P.flown.netPose = { x, y, z, heading, pitch, roll, speed, flip: !!flip, at: w.time, used: false };
      P.focus = { x, y };
    }
  }

  findUnit(id) {
    const e = this.known.get(id);
    if (e) return e;
    for (const u of this.world.units) if (u.id === id) return u;
    return null;
  }

  // A player asking to join from the game list once the battle is on: the same checks as the lobby, then a side.
  hello(from, m, P) {
    const C = this.cfg;
    if ((C.version !== undefined && m.version !== C.version) || (C.data !== undefined && m.data !== C.data)) {
      this.session.send(from, { k: 'refuse', why: "Your game version or game data differs from the host's." });
      setTimeout(() => this.session.kick(from), 300);
      return;
    }
    if (C.password && m.password !== C.password) {
      this.session.askPassword(from, m.password !== undefined);
      return;
    }
    P.name = String(m.name || 'Player').slice(0, 24);
    this.session.admit?.(from);
    if (P.player) return this.sendStart(from, P);
    this.session.send(from, { k: 'sf-sides', sides: this.sides() });
  }

  sides() {
    const mode = this.world.starfighterMode,
      cap = sfPilotsPerSide(mode?.kind);
    return (mode?.teams || []).map(t => {
      const humans = this.world.players.filter(p => p.team === t && p.human && !p.left).length;
      return { label: t.factionName || 'Team ' + (t.id + 1), pilots: humans, cap, full: humans >= cap || !this.freeSeat(t) };
    });
  }

  freeSeat(team) {
    const st = this.world.starfighterMode?.teamState.get(team.id);
    if (!st) return null;
    // the side's commander (who owns its fleet ships) keeps flying it; any other AI pilot gives up their seat
    const bots = st.aiPilots.filter(p => !p.human && p !== st.owner);
    return bots[bots.length - 1] || null;
  }

  seatFor(from, P, want) {
    if (P.player) return this.sendStart(from, P);
    const mode = this.world.starfighterMode;
    if (!mode) return;
    // (pilots on the relay share what one room of it can carry)
    if (this.relayed(from)) {
      const onRelay = [...this.peers].filter(([p, Q]) => p !== from && Q.player && !Q.player.left && this.relayed(p)).length;
      if (onRelay >= RELAY_SEATS) {
        this.session.send(from, { k: 'refuse', why: 'This battle has no more room for players who cannot connect directly to the host.' });
        setTimeout(() => this.session.kick(from), 300);
        return;
      }
    }
    const sides = this.sides();
    let i = Number.isInteger(want) && sides[want] && !sides[want].full ? want : sides.findIndex(s => !s.full);
    if (i < 0) {
      this.session.send(from, { k: 'refuse', why: 'Both sides are full.' });
      setTimeout(() => this.session.kick(from), 300);
      return;
    }
    const team = mode.teams[i],
      st = mode.teamState.get(team.id),
      p = this.freeSeat(team);
    st.aiPilots = st.aiPilots.filter(x => x !== p);
    // what the AI pilot had in the air flies on for the side's commander
    for (const q of this.world.squads) if (q.player === p && !q.dead) {
      q.player = st.owner;
      for (const f of q.fighters) f.player = st.owner;
    }
    st.aiFighters = st.aiFighters.filter(q => q && !q.dead);
    p.human = true;
    p.left = false;
    p.peer = from;
    p.name = P.name || 'Pilot';
    const ps = mode.playerState.get(p.id);
    if (ps) Object.assign(ps, { bp: 0, score: 0, scoreAt: 0, assists: 0, capDmgAccum: 0, rearmAccum: 0, kills: 0, deaths: 0, hardpoints: 0, squad: null, respawnTimer: 0, needsPick: true, lastShipKey: null });
    P.player = p;
    this.list();
    this.game.message?.(`${p.name} joined the battle.`, 'good');
    this.sendStart(from, P);
  }

  unseat(player) {
    const mode = this.world.starfighterMode,
      st = mode?.teamState.get(player.team?.id);
    if (!st || !player.human) return;
    player.human = false;
    player.peer = undefined;
    if (!st.aiPilots.includes(player)) st.aiPilots.push(player);
    // what the pilot had in the air flies on for the side's AI
    for (const q of this.world.squads)
      if (q.player === player && !q.dead) {
        q.direct = null;
        for (const f of q.fighters) if (f.direct) f.direct = null;
        if (!st.aiFighters.includes(q)) st.aiFighters.push(q);
      }
  }

  release(peer) {
    const P = this.peers.get(peer);
    this.peers.delete(peer);
    if (peer !== undefined) this.gone.add(peer);
    // a lobby pilot whose page never came up has no entry here: find their seat by peer
    const p = P?.player || this.world.players.find(x => x.human && x.peer === peer && x.id >= 0);
    if (!p) return;
    this.game.message?.(`${p.name} left the battle.`, 'bad');
    setTimeout(() => this.list(), 0);
    execute(this.world, p, { c: 'left' });
    // a player who left comes back as an AI pilot of their side (unseat, through onPlayerLeft)
    p.left = false;
  }

  // The battle as a joining page builds it: the host's set-up, with every pilot the battle has now.
  sendStart(from, P) {
    const { net, sfNet, ...rest } = this.game.setup;
    const setup = JSON.parse(JSON.stringify({ ...rest, direct: true }));
    setup.sfNetPlayers = this.playerRows(true);
    this.session.send(from, { k: 'start', late: 1, setup });
  }

  playerRows(full = false) {
    return this.world.players
      .filter(p => p.id >= 0)
      .map(p => (full ? { id: p.id, team: p.team.id, name: p.name, human: !!p.human, peer: p.peer ?? null, difficulty: p.difficulty, color: '#' + p.color.getHexString() } : [p.id, p.team.id, p.name, p.human ? 1 : 0, p.left ? 1 : 0, p.peer ?? -1]));
  }

  entityRec(e) {
    const w = this.world;
    if (e.fighters)
      return ['q', e.id, e.type.name, e.player?.id ?? -1, r1(e.x), r1(e.y), r3(e.heading || 0), e.fighters.filter(f => !f.dead).map(f => [f.id, f.type.name, f.member ?? 0]), e.heroLead ? [e.heroLead.type.name, e.heroLead.member] : 0];
    if (e.squad) return ['f', e.squad.id, e.id, e.type.name, e.member ?? 0, r1(e.x), r1(e.y), r3(e.heading || 0)];
    return ['u', e.id, e.type.name, e.player?.id ?? -1, r1(e.x), r1(e.y), r1(e.z || 0), r3(e.heading || 0), w.units.indexOf(e) < 0 ? 1 : 0];
  }

  // Ships and squadrons new to the battle since the last look (made by the mode, a squadron's replacements, ...).
  scanNew(out) {
    const w = this.world;
    for (const q of w.squads) {
      if (q.dead || this.known.has(q.id)) continue;
      out.push(this.entityRec(q));
      this.known.set(q.id, q);
      for (const f of q.fighters) if (!f.dead) this.known.set(f.id, f);
    }
    for (const u of w.units) {
      if (u.dead || this.known.has(u.id)) continue;
      if (u.squad && !this.known.has(u.squad.id)) continue;
      out.push(this.entityRec(u));
      this.known.set(u.id, u);
    }
  }

  scanGone(out) {
    for (const [id, e] of this.known)
      if (e.dead) {
        out.push(id);
        this.known.delete(id);
      }
  }

  rosterFor(P) {
    const w = this.world,
      c = [];
    for (const q of w.squads) if (!q.dead && this.known.has(q.id)) c.push(this.entityRec(q));
    for (const u of w.units) if (!u.dead && !u.squad && this.known.has(u.id)) c.push(this.entityRec(u));
    const flat = modeFlat(w.starfighterMode || {});
    return {
      k: 'sf-all',
      t: w.time,
      me: P.player ? P.player.id : -1,
      pl: this.playerRows(),
      c,
      d: [...this.defIds].map(([n, i]) => [i, n]),
      m: [...flat].map(([k, v]) => [k, JSON.parse(v)]),
      f: this.flagsAll(),
      h: this.hardpointsAll(),
      W: w.winner ? w.winner.id : -1
    };
  }

  flagsAll() {
    const out = [];
    for (const [id, e] of this.known) if (!e.dead && !e.fighters) out.push([id, unitFlags(e)]);
    return out;
  }

  hpCode(u) {
    return u.hardpoints.map(h => (h.alive ? 1 + Math.round((Math.max(0, h.health) / (h.maxHealth || 1)) * 254) : 0));
  }

  hardpointsAll() {
    const out = [];
    for (const [id, e] of this.known) if (!e.dead && e.hardpoints?.length) out.push([id, this.hpCode(e)]);
    return out;
  }

  hostStep() {
    const w = this.world;
    this.holdCountdown();
    if (w.winner && this.cfg.listing && !this.unlisted) {
      // a battle that is over takes no more pilots
      this.unlisted = true;
      clearInterval(this.listTimer);
      this.session.setListing?.(null);
    }
    if (!this.anyReady()) {
      // nothing to tell anyone, but the pages that come will need to know what is already in the battle
      if (!this.primed) {
        this.primed = true;
        this.scanNew([]);
      }
      this.events.length = 0;
      this.shots.length = 0;
      this.homing.clear();
      this.homingEnds.clear();
      return;
    }
    notePast(w);
    if (w.time < this.snapAt && !(w.winner && !this.endSent)) return;
    this.snapAt = w.time + SNAP.every;
    if (w.winner && !this.endSent) {
      this.endSent = true;
      // the ending (and how long it runs) goes with the news of the win, so the pages show the whole of it
      this.modeAt = 0;
    }
    const c = [],
      g = [];
    this.scanNew(c);
    this.scanGone(g);
    const msg = { k: 'sf-e', t: w.time };
    const homing = this.homingOut();
    if (c.length) msg.c = c;
    if (g.length) msg.g = g;
    if (this.events.length) msg.e = this.events.splice(0);
    if (w.time >= this.modeAt) {
      this.modeAt = w.time + MODE_EVERY;
      const flat = modeFlat(w.starfighterMode || {}),
        diff = [];
      for (const [k, v] of flat)
        if (this.modeSent.get(k) !== v) {
          this.modeSent.set(k, v);
          diff.push([k, JSON.parse(v)]);
        }
      if (diff.length) msg.m = diff;
      const pl = JSON.stringify(this.playerRows());
      if (pl !== this.plSent) {
        this.plSent = pl;
        msg.pl = JSON.parse(pl);
      }
      msg.W = w.winner ? w.winner.id : -1;
    }
    if (w.time >= this.flagAt) {
      this.flagAt = w.time + FLAG_EVERY;
      const f = [],
        h = [];
      for (const [id, e] of this.known) {
        if (e.dead || e.fighters) continue;
        const s = JSON.stringify(unitFlags(e));
        if (this.flagSent.get(id) !== s) {
          this.flagSent.set(id, s);
          f.push([id, JSON.parse(s)]);
        }
        if (e.hardpoints?.length) {
          const code = this.hpCode(e),
            hs = code.join();
          if (this.hpSent.get(id) !== hs) {
            this.hpSent.set(id, hs);
            h.push([id, code]);
          }
        }
      }
      for (const id of this.flagSent.keys()) if (!this.known.has(id)) this.flagSent.delete(id), this.hpSent.delete(id);
      if (f.length) msg.f = f;
      if (h.length) msg.h = h;
    }
    const reliable = msg.c || msg.g || msg.e || msg.m || msg.pl || msg.f || msg.h || msg.W >= 0 ? msg : null;
    const shots = this.shots.splice(0);
    for (const [peer, P] of this.peers) {
      if (!P.ready) continue;
      // what their torpedoes are down to (a Hangar may be re-arming them)
      const ammo = P.flown?.fstate?.torpAmmo;
      if (ammo !== undefined && (ammo !== P.ammo || P.flown !== P.armed)) {
        P.ammo = ammo;
        P.armed = P.flown;
        P.notes.push(['ammo', ammo]);
      }
      const notes = P.notes.length ? { k: 'sf-n', n: P.notes.splice(0) } : null,
        snap = this.snapshotFor(P, shots, homing);
      // (through the relay, the step's messages go as one, in the order they are read)
      const news = reliable && { ...reliable, q: (P.seq = (P.seq || 0) + 1) };
      if (this.relayed(peer)) {
        this.send(peer, { k: 'sf-b', b: [news, notes, snap].filter(Boolean) }, false);
        continue;
      }
      if (news) this.send(peer, news, false);
      if (notes) this.send(peer, notes, false);
      this.send(peer, snap, true);
    }
  }

  relayed(peer) {
    return this.session.linkMode?.(peer) === 'relay';
  }

  send(peer, msg, fast) {
    const S = this.session;
    if (this.countBytes) this.sentBytes += JSON.stringify(msg).length;
    if (fast && S.sendFast) S.sendFast(peer, msg);
    else S.send(peer, msg);
  }

  snapshotFor(P, shots, homing = []) {
    const w = this.world,
      F = P.focus,
      far2 = FAR * FAR,
      tick = P.n++ % FAR_EVERY === 0,
      flown = P.flown,
      list = [];
    for (const e of this.known.values()) {
      if (e.dead || e.fighters || e === flown) continue;
      // a still ship this page already has, unchanged, needs nothing more (each page is told once, and again on a hit)
      if (!e.hyper && !e.isFighter && e.speed === 0 && !e.hardpoints?.length && P.still?.get(e.id) === e.health + '|' + e.shield) continue;
      // ships bigger than a fighter turn and drift slowly: a third of the snapshots is plenty, as for far fighters
      if (!tick && !e.hyper && (!e.isFighter || (F && (e.x - F.x) ** 2 + (e.y - F.y) ** 2 > far2))) continue;
      list.push(e);
    }
    // the pilot's own fighter: its hull, shields and jump (where it is, is theirs)
    if (flown && !flown.dead) list.push(flown);
    const buf = new ArrayBuffer(list.length * (REC + HYP)),
      dv = new DataView(buf);
    let o = 0;
    for (const e of list) {
      o += writeUnit(dv, o, e);
      if (!e.isFighter && !e.hyper && e.speed === 0) (P.still || (P.still = new Map())).set(e.id, e.health + '|' + e.shield);
    }
    const out = [];
    for (const s of shots) {
      // (their own guns they fire themselves; their torpedoes are the host's)
      if (s.from && s.from === flown && !s.r[HOMING_ID] && !s.missile) continue;
      if (F && (s.x - F.x) ** 2 + (s.y - F.y) ** 2 > far2) continue;
      out.push(s.r);
    }
    const msg = { k: 'sf-s', t: w.time, b: toB64(new Uint8Array(buf, 0, o)) };
    if (out.length) msg.s = out;
    const near = homing.filter(s => !F || (s.x - F.x) ** 2 + (s.y - F.y) ** 2 < far2);
    if (near.length) msg.h = near.map(s => s.r);
    return msg;
  }

  // ---------------------------------------------------------------- client

  hookClient() {
    const w = this.world,
      self = this;
    w.netCopy = true;
    // The copy makes nothing on its own: what is in the battle comes from the host.
    const spawn = w.spawn;
    w.spawn = function (...a) {
      return self.applying ? spawn.apply(this, a) : null;
    };
    const kill = w.kill;
    w.kill = function (u, attacker) {
      if (!self.applying) return;
      self.withoutMode(() => kill.call(this, u, attacker));
    };
    const destroyHardpoint = w.destroyHardpoint;
    w.destroyHardpoint = function (unit, hp, attacker) {
      if (!self.applying) return;
      return self.withoutMode(() => destroyHardpoint.call(this, unit, hp, attacker));
    };
    // A shot that strikes on the copy shows its hit (sparks, the shield's flash), but what it did is the host's to say,
    // and so is what a pilot hears of it (a hit marker for a hit that did not count would be a lie).
    w.pilotNote = () => {};
    w.onCrash = (u, speed) => u.id === w.possessedEntityId && this.session.send(0, { k: 'sf-crash', id: u.id, v: Math.round(speed) });
    const damage = w.damage;
    w.damage = function (target, amount, opts) {
      if (self.applying) return damage.call(this, target, amount, opts);
      const keep = { health: target.health, shield: target.shield, hp: target.hardpoints?.map(h => h.health), st: target.statuses?.length };
      const from = opts?.from,
        vfx = from && !from.isFighter && opts.proj ? sfWeaponVfx(from, opts.proj) : 1;
      self.withoutMode(() => damage.call(this, target, amount, opts ? { ...opts, vfx } : opts));
      target.health = keep.health;
      target.shield = keep.shield;
      if (keep.hp) target.hardpoints.forEach((h, i) => (h.health = keep.hp[i]));
      // An ion hit does stall the pilot's own fighter (it is flown here, so its stun has to be here too); on any other
      // ship, which the copy does not step, a status would never run out.
      if (keep.st !== undefined && target.statuses.length > keep.st && !this.isPossessed(target)) target.statuses.length = keep.st;
    };
    const ionStun = w.ionStun;
    w.ionStun = function (u, d) {
      if (self.applying || this.isPossessed(u)) return ionStun.call(this, u, d);
    };
    for (const k of ['respawnDue', 'tickRepairs', 'losingTeamBonus', 'checkOverrun', 'checkVictory']) w[k] = () => {};
    w.autoTimer = Infinity;
    w.updateSquad = () => {};
    // (a ship still jumping in fires too, and those shots come from the host like any other)
    w.arrivalFire = () => {};
    const updateUnit = w.updateUnit;
    w.updateUnit = function (u, dt) {
      if (this.isPossessed(u) && u.fstate) updateUnit.call(this, u, dt);
    };
    const updateBegin = w.updateBegin;
    w.updateBegin = function (dt) {
      self.clientTick(dt);
      w.autoTimer = Infinity;
      updateBegin.call(this, dt);
    };
    const mode = w.starfighterMode;
    if (mode) {
      mode.update = () => {};
      mode.onUnitKilled = () => {};
      mode.onCapitalDamaged = () => {};
      mode.onHardpointDestroyed = () => {};
      mode.spawnPlayerSquadron = (player, ship) => {
        this.session.send(0, { k: 'sf-spawn', ship });
        return { ok: true };
      };
    }
  }

  withoutMode(fn) {
    const w = this.world,
      sf = w.starfighterMode;
    w.starfighterMode = null;
    const aside = w.sfModeAside;
    w.sfModeAside = sf || aside; // (what still holds with the mode set aside: sim.js sfFighter)
    try {
      return fn();
    } finally {
      w.starfighterMode = sf;
      w.sfModeAside = aside;
    }
  }

  apply(fn) {
    this.applying++;
    try {
      return fn();
    } finally {
      this.applying--;
    }
  }

  find() {
    const w = this.world;
    return (this.finder ||= {
      entity: id => this.byId.get(id) || null,
      player: id => w.players.find(p => p.id === id) || null,
      team: id => w.teams.find(t => t.id === id) || null
    });
  }

  clientMessage(m) {
    if (!m || typeof m.k !== 'string') return;
    // (kept for the scoreboard, which may not be up yet when the host moves on)
    if (m.k === 'sfNextMatch') this.nextMatch = m;
    else if (m.k === 'kicked') this.hostGone('The host removed you from the game.');
    else if (m.k === 'sf-all') {
      if (!this.ready) this.roster(m);
      else if (m.re) this.resync(m);
    } else if (!this.ready) return;
    else if (m.k === 'sf-e') {
      // (news the host numbered: one missing, and this page asks for the whole battle again)
      if (m.q !== undefined && this.seq !== undefined) {
        if (this.resyncing) return this.askResync();
        if (m.q !== this.seq + 1) {
          this.resyncing = true;
          this.resyncAsked = -Infinity;
          return this.askResync();
        }
        this.seq = m.q;
      }
      this.reliable(m);
    }
    else if (m.k === 'sf-s') this.snapshot(m);
    else if (m.k === 'sf-n') this.notes(m.n || []);
    else if (m.k === 'sf-b' && Array.isArray(m.b)) for (const x of m.b.slice(0, 3)) if (x?.k !== 'sf-b') this.clientMessage(x);
  }

  // What the host says happened to this page's pilot.
  notes(list) {
    const w = this.world,
      F = this.find();
    for (const [kind, data] of list) {
      const u = this.byId.get(w.possessedEntityId);
      if (kind === 'ammo') {
        if (u?.fstate) u.fstate.torpAmmo = data;
        if (this.game.ui) this.game.ui.torpAmmo = data;
        continue;
      }
      // The host's word that its guns have overheated, when this page has not worked it out already.
      if (kind === 'sbfGunsHot') {
        if (u?.fstate && !gunsLocked(u, w.time)) lockGuns(u, w.time);
        continue;
      }
      if (kind === 'sbfTorp' && u?.fstate) {
        u.fstate.torpAmmo = data.ammo;
        u.fstate.torpCd = data.reload;
      }
      w.onEvent?.(kind, decodeRef(data, F));
    }
  }

  // The battle as it is when this page comes in: who is in it, every ship, the mode, and which pilot is ours.
  roster(m) {
    if (this.ready) return;
    const w = this.world;
    this.players(m.pl);
    const keep = new Set();
    this.apply(() => {
      // what the copy made itself while loading (the map's starting forces): only the map's own scenery that the
      // host's battle still has stays, under the host's id
      const local = w.units.filter(u => !u.dead && !u.squad);
      for (const r of m.c || []) {
        if (r[0] === 'u') {
          const [, id, name, , x, y] = r;
          let best = null,
            bd = 40;
          for (const u of local) {
            if (keep.has(u) || u.type.name !== name) continue;
            const d = Math.hypot(u.x - x, u.y - y);
            if (d < bd) {
              bd = d;
              best = u;
            }
          }
          if (best) {
            keep.add(best);
            this.bind(id, best);
            continue;
          }
        }
        this.create(r, keep);
      }
      for (const u of [...w.units]) if (!u.dead && !keep.has(u)) this.drop(u);
      for (const q of [...w.squads]) if (!q.dead && !keep.has(q)) {
        q.dead = true;
        for (const f of q.fighters) this.drop(f);
      }
    });
    for (const [i, n] of m.d || []) this.defs.set(i, db.type(n));
    this.modeApply(m.m || []);
    this.flags(m.f || []);
    this.hardpoints(m.h || []);
    this.winner(m.W);
    this.hostT = m.t;
    this.recvAt = this.now();
    this.clock = m.t - SNAP.delay;
    this.me = m.me;
    this.seq = m.q;
    this.ready = true;
    this.onReady?.(m.me);
  }

  askResync() {
    const t = this.now();
    if (t - this.resyncAsked < 2000) return;
    this.resyncAsked = t;
    this.session.send(0, { k: 'sf-resync' });
  }

  // The whole battle again, after this page missed some of the host's news: what it lacks is made, what the host no
  // longer has goes, and the rest is set as the host has it.
  resync(m) {
    const has = new Set();
    for (const r of m.c || []) {
      if (r[0] === 'q') {
        has.add(r[1]);
        for (const f of r[7] || []) has.add(f[0]);
      } else has.add(r[1]);
    }
    this.players(m.pl);
    for (const [i, n] of m.d || []) this.defs.set(i, db.type(n));
    this.apply(() => {
      for (const r of m.c || []) {
        this.create(r);
        // a squadron this page has: the craft of it this page lacks
        const q = r[0] === 'q' && this.byId.get(r[1]);
        if (q?.fighters) for (const [fid, name, member] of r[7] || []) if (!this.byId.has(fid)) this.create(['f', r[1], fid, name, member, r[4], r[5], r[6]]);
      }
      for (const [id, e] of [...this.byId]) {
        if (has.has(id)) continue;
        this.byId.delete(id);
        this.track.delete(id);
        if (e.dead) continue;
        if (e.fighters) {
          e.dead = true;
          for (const f of e.fighters) this.drop(f);
        } else this.drop(e);
      }
    });
    this.modeApply(m.m || []);
    this.flags(m.f || []);
    this.hardpoints(m.h || []);
    this.winner(m.W);
    this.seq = m.q;
    this.resyncing = false;
  }

  players(rows) {
    const w = this.world;
    for (const r of rows || []) {
      const [id, teamId, name, human, left, peer] = r;
      let p = w.players.find(x => x.id === id);
      if (!p) {
        const team = w.teams.find(t => t.id === teamId);
        if (!team) continue;
        p = w.addPlayer(new Player(id, team, { human: !!human, credits: 0, name }));
      }
      p.name = name;
      p.human = !!human;
      p.left = !!left;
      p.peer = peer >= 0 ? peer : undefined;
    }
  }

  bind(id, e) {
    if (e.id !== id) {
      if (this.byId.get(e.id) === e) this.byId.delete(e.id);
      e.id = id;
    }
    this.byId.set(id, e);
  }

  drop(u) {
    if (u.dead && !u.obj?.parent) return;
    u.dead = true;
    this.world.removeUnit(u);
    if (u.squad) u.squad.fighters = u.squad.fighters.filter(f => f !== u);
  }

  // A ship or squadron the host's battle has: made on the copy with the host's ids.
  create(r, keep = null) {
    const w = this.world,
      F = this.find();
    if (r[0] === 'q') {
      const [, id, name, pid, x, y, h, fighters, hero = 0] = r;
      if (this.byId.has(id)) return;
      const type = db.type(name),
        player = F.player(pid) || w.neutral;
      if (!type) return;
      const q = w.spawn(type, player, x, y, h);
      if (!q) return;
      this.bind(id, q);
      // (each craft flies as the host's does: a joined pilot's own at the modes' pace, not the game's)
      q.heroLead = hero && db.type(hero[0]) ? { type: db.type(hero[0]), member: hero[1] } : null;
      for (const f of q.fighters) {
        normalizeLaunched(f);
        this.unseen(f);
      }
      keep?.add(q);
      const want = new Map(fighters.map(([fid, , member]) => [member, fid]));
      for (const f of [...q.fighters]) {
        const fid = want.get(f.member);
        if (fid === undefined) this.drop(f);
        else {
          want.delete(f.member);
          this.bind(fid, f);
          keep?.add(f);
        }
      }
      // fighters the host's squadron has that this one did not make (its replacements)
      for (const [member, fid] of want) {
        const rec = fighters.find(f => f[0] === fid);
        const f = q.launch?.(rec[1], member, x, y, h);
        if (f) {
          normalizeLaunched(f);
          this.unseen(f);
          this.bind(fid, f);
          keep?.add(f);
        }
      }
    } else if (r[0] === 'f') {
      const [, sid, id, name, member, x, y, h] = r;
      const q = this.byId.get(sid);
      if (!q || this.byId.has(id) || !q.launch) return;
      const f = q.launch(name, member, x, y, h);
      if (f) {
        normalizeLaunched(f);
        this.bind(id, f);
        this.unseen(f);
      }
    } else if (r[0] === 'u') {
      const [, id, name, pid, x, y, z, h] = r;
      if (this.byId.has(id)) return;
      const type = db.type(name);
      if (!type) return;
      const u = w.spawn(type, F.player(pid) || w.neutral, x, y, h);
      if (!u) return;
      u.z = z;
      normalizeFighterStats(u);
      this.unseen(u);
      this.bind(id, u);
      keep?.add(u);
    }
  }

  // A ship made on the copy is not drawn until the host says where it is (it may be at the start of its jump).
  unseen(u) {
    if (this.world.modelOpts?.headless || !u.obj) return;
    u.netUnseen = true;
    u.obj.scale.setScalar(1e-4);
    u.obj.updateMatrix();
  }

  seen(u) {
    u.netUnseen = false;
    if (u.hyper && !u.hyper.shown) return;
    u.obj?.scale.setScalar(u.scale);
    u.obj?.updateMatrix();
  }

  reliable(m) {
    this.apply(() => {
      for (const r of m.c || []) this.create(r);
      for (const id of m.g || []) {
        const e = this.byId.get(id);
        this.byId.delete(id);
        this.track.delete(id);
        if (!e || e.dead) continue;
        if (e.fighters) {
          e.dead = true;
          for (const f of e.fighters) this.drop(f);
        } else this.drop(e);
      }
    });
    if (m.pl) this.players(m.pl);
    if (m.m) this.modeApply(m.m);
    if (m.f) this.flags(m.f);
    if (m.h) this.hardpoints(m.h);
    for (const ev of m.e || []) this.event(ev);
    if (m.W !== undefined) this.winner(m.W);
  }

  winner(id) {
    const w = this.world;
    if (!(id >= 0) || w.winner) return;
    w.winner = w.teams.find(t => t.id === id) || null;
  }

  event(ev) {
    const w = this.world,
      F = this.find();
    if (ev[0] === 'd') this.defs.set(ev[1], db.type(ev[2]));
    else if (ev[0] === 'k') {
      const u = this.byId.get(ev[1]);
      this.byId.delete(ev[1]);
      this.track.delete(ev[1]);
      if (!u || u.dead) return;
      if (ev.length > 5 && !w.isPossessed(u)) {
        u.x = ev[3];
        u.y = ev[4];
        u.z = ev[5];
      }
      this.apply(() => w.kill(u, decodeRef(ev[2], F)));
    } else if (ev[0] === 'hd') {
      const u = this.byId.get(ev[1]),
        hp = u?.hardpoints?.[ev[2]];
      if (hp && hp.alive) this.apply(() => w.destroyHardpoint(u, hp, decodeRef(ev[3], F)));
    } else if (ev[0] === 'x') {
      const [, id, x, y, z, hit] = ev,
        p = this.homers.get(id);
      this.homers.delete(id);
      if (!p || p.dead) return;
      p.dead = true;
      if (p.hidden) return;
      if (x === undefined) return void w.fx.hit(p.x, p.y, p.z, 10); // (shot down)
      const u = this.byId.get(hit);
      if (u && !u.dead && u.player?.team !== p.team) w.damage(u, p.damage, { damageType: p.damageType, attacker: p.owner, from: p.from, shields: p.shields, hull: p.hull, x, y, z, fx: p.fx, proj: p.def });
      else w.fx.hit(x, y, z, 24, p.fx && p.fx.hit);
    } else if (ev[0] === 'ev') {
      const data = decodeRef(ev[2], F);
      if (ev[1] === 'gameover' && data?.winner && !w.winner) w.winner = data.winner;
      w.onEvent(ev[1], data);
    }
  }

  modeApply(diff) {
    const mode = this.world.starfighterMode;
    if (!mode) return;
    const F = this.find();
    for (const [path, v] of diff) {
      const parts = path.split('|');
      if (parts.length === 1) {
        if (path === 'teamState' || path === 'playerState') {
          // which sides or pilots there are: keep those, add the new ones
          const map = mode[path] instanceof Map ? mode[path] : (mode[path] = new Map());
          const keys = new Set(v);
          for (const k of [...map.keys()]) if (!keys.has(k)) map.delete(k);
          for (const k of v) if (!map.has(k)) map.set(k, {});
        } else mode[path] = decodeRef(v, F);
        continue;
      }
      const [name, key, field] = parts,
        map = mode[name] instanceof Map ? mode[name] : (mode[name] = new Map()),
        k = Number.isNaN(+key) ? key : +key;
      let entry = map.get(k);
      if (!entry) map.set(k, (entry = {}));
      entry[field] = decodeRef(v, F);
    }
    // (the fog round Deep Strike's target is lifted for the raiders here too)
    mode.syncReveal?.();
    // (and in a Fleet Battle its pilot can fly as high as everyone else)
    mode.bf2Leash?.();
  }

  flags(list) {
    const F = this.find();
    for (const [id, f] of list) {
      const u = this.byId.get(id);
      if (!u) continue;
      for (const k of Object.keys(f)) u[k] = decodeRef(f[k], F);
    }
  }

  hardpoints(list) {
    for (const [id, code] of list) {
      const u = this.byId.get(id);
      if (!u?.hardpoints) continue;
      code.forEach((c, i) => {
        const h = u.hardpoints[i];
        if (!h) return;
        if (c === 0) {
          // gone before this page saw it go: no explosion
          if (h.alive) {
            h.alive = false;
            h.health = 0;
          }
        } else h.health = ((c - 1) / 254) * h.maxHealth;
      });
    }
  }

  snapshot(m) {
    if (m.t > this.hostT) {
      this.hostT = m.t;
      this.recvAt = this.now();
    }
    const bytes = fromB64(m.b),
      dv = new DataView(bytes.buffer);
    let o = 0;
    while (o + REC <= bytes.length) {
      const id = dv.getUint32(o),
        s = {
          t: m.t,
          x: dv.getFloat32(o + 4),
          y: dv.getFloat32(o + 8),
          z: dv.getFloat32(o + 12),
          h: dv.getInt16(o + 16) / ANG,
          p: dv.getInt16(o + 18) / ANG,
          r: dv.getInt16(o + 20) / ANG,
          v: dv.getUint16(o + 22) / 4,
          hp: dv.getUint8(o + 24) / 255,
          sh: dv.getUint8(o + 25) / 255,
          fl: dv.getUint8(o + 26)
        };
      o += REC;
      if (s.fl & 1) {
        s.hf = dv.getFloat32(o);
        s.tx = dv.getFloat32(o + 4);
        s.ty = dv.getFloat32(o + 8);
        s.th = dv.getInt16(o + 12) / ANG;
        o += HYP;
      }
      let T = this.track.get(id);
      if (!T) {
        // a snapshot that overtook the news of a ship's end makes no new track
        if (!this.byId.has(id)) continue;
        this.track.set(id, (T = { s: [], last: null }));
      }
      if (T.last && m.t <= T.last.t) continue;
      T.s.push(s);
      T.last = s;
      if (T.s.length > SNAP.keep) T.s.splice(0, T.s.length - SNAP.keep);
      this.jump(id, s);
    }
    for (const r of m.s || []) this.shot(r);
    for (const [id, x, y, z, vx, vy, vz, locked] of m.h || []) {
      const p = this.homers.get(id);
      if (!p || p.dead) continue;
      // (most of the way there at once, so a small correction is not seen as a jump)
      p.x += (x - p.x) * 0.6;
      p.y += (y - p.y) * 0.6;
      p.z += (z - p.z) * 0.6;
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
      p.quiet = 0;
      if (!locked) p.target = p.targetHp = null;
    }
    for (const [id, p] of this.homers) if (p.dead || p.quiet >= 1.4) this.homers.delete(id);
  }

  // A ship in its hyperspace jump flies the jump on the copy (updateHyper), from where the host's is in it.
  jump(id, s) {
    const u = this.byId.get(id);
    if (!u || u.dead) return;
    if (!(s.fl & 1)) return;
    // (the copy is drawn SNAP.delay behind the host: an arrival that far less along, a departure that far less gone,
    // held or not, so a jump never steps back when its hold ends)
    const out = !!(s.fl & 2),
      f = Math.max(0, Math.min(HYPER.frames - 1e-3, s.hf + SNAP.delay * LOGIC_FPS * (out ? 1 : -1))),
      h = u.hyper;
    if (!h || !!h.out !== out) {
      // one the copy has flown to its end already is not flown again from a late snapshot
      if (out ? u.netLeft : u.netArrived) return;
      if (out) u.netLeft = true;
      else u.netArrived = true;
      // (an arrival shows once the copy's own jump is that far along, not when the host's is)
      u.hyper = { f, tx: s.tx, ty: s.ty, h: s.th, shown: out || f >= HYPER.show, out };
      if (!u.hyper.shown && u.obj && !this.world.modelOpts?.headless) {
        u.obj.scale.setScalar(1e-4);
        u.obj.updateMatrix();
      }
    } else if (Math.abs(h.f - f) > 3) h.f = f;
    // (the jump itself is flat: only the host knows how high it is)
    if (u.hyper) u.z = s.z;
    if (u.hyper) u.hyper.holdUntil = s.fl & 4 ? this.world.time + 0.3 : 0;
  }

  shot(r) {
    const w = this.world,
      [d, fromId, tid, hpIdx, x, y, z, vx, vy, vz, ox, oy, oz, ax, ay, az, reach, width, length, vfx, fl, cat, damage, ion, ownerId, homingId = 0, guide = 0, px = 0, py = 0, pz = 0] = r;
    const def = this.defs.get(d),
      target = fl & 32 ? { ...(this.freeSpot ||= directState().spot), x: px, y: py, z: pz } : this.byId.get(tid),
      from = fromId ? this.byId.get(fromId) || null : null;
    if (!def || !target || target.dead) return;
    const col = def.vec('Projectile_Laser_Color', [255, 255, 255, 255]),
      owner = w.players.find(p => p.id === ownerId) || from?.player || w.neutral;
    const made = {
      id: -(this.shotN = (this.shotN || 0) + 1),
      def,
      x,
      y,
      z,
      vx,
      vy,
      vz,
      speed: Math.hypot(vx, vy, vz),
      cat,
      target,
      targetHp: hpIdx >= 0 ? target.hardpoints?.[hpIdx] || null : null,
      ox,
      oy,
      oz,
      sx: x,
      sy: y,
      sz: z,
      aim: { x: ax, y: ay, z: az },
      flown: 0,
      reach,
      fall: 0,
      team: owner.team,
      path: null,
      damage,
      mult: 1,
      blastRange: def.num('Projectile_Blast_Area_Range', 0),
      blastDamage: def.num('Projectile_Blast_Area_Damage', 0),
      ion,
      damageType: def.str('Damage_Type'),
      owner,
      from,
      cover: !!(fl & 4),
      remote: homingId > 0,
      shields: !!(fl & 8),
      hull: !!(fl & 16),
      homing: !!(fl & 1),
      turn: def.num('Max_Rate_Of_Turn', 0) * LOGIC_FPS * (Math.PI / 180),
      scan: def.num('Projectile_Max_Scan_Range', 0),
      vfx,
      width,
      length,
      fx: (def._fx ||= {
        hit: particleFile(def.str('Projectile_Object_Detonation_Particle')),
        shield: particleFile(def.str('Projectile_Absorbed_By_Shields_Particle'))
      }),
      r: col[0] / 255,
      g: col[1] / 255,
      b: col[2] / 255,
      missile: !!(fl & 2),
      life: def.num('Projectile_Max_Lifetime', 0),
      end: particleFile(def.str('Projectile_Lifetime_Detonation_Particle')),
      age: 0,
      fxs: null,
      fxSeen: 0
    };
    if (guide) guideOrdnance(made, guide);
    const shot = w.addShot(made);
    shot.hidden = w.shotHidden ? w.shotHidden(shot) : false;
    if (homingId) this.homers.set(homingId, shot);
    if (made.missile && from && w.viewerSees(from)) {
      const sfx = fireSound(from.type, def) || (from.isFighter && 'Unit_Torpedo_Fire');
      if (sfx) w.audio.play(sfx, x, y, undefined, z);
    } else if (from && !made.missile && from.id !== w.possessedEntityId && w.audible(x, y, from.player)) {
      // A gun's report, as the host's battle plays it: once for a burst (its bolts come one by one), and for a ship's
      // hardpoint the hardpoint's own sound.
      if (!(from.netSfxAt > w.time - 0.08)) {
        from.netSfxAt = w.time;
        const hp = !from.isFighter && from.hardpoints?.find(h => h.proj === def);
        const sfx = hp ? weaponFireSound(from.type, hp) : fireSound(from.type, def);
        if (sfx) w.audio.playFrom(from, sfx, x, y, z);
      }
    }
  }

  // Each step of the copy: its clock, where each ship is at that time, and what the pilot is doing.
  clientTick(dt) {
    if (this.clock === null) return;
    const est = this.hostT + (this.now() - this.recvAt) / 1000 - SNAP.delay;
    this.clock += dt;
    if (Math.abs(est - this.clock) > SNAP.drift) this.clock = est;
    else this.clock += (est - this.clock) * Math.min(1, dt * 2);
    this.pose();
    this.sendInput();
  }

  pose() {
    const w = this.world,
      c = this.clock;
    for (const [id, T] of this.track) {
      const u = this.byId.get(id);
      if (!u || u.dead || !T.s.length) continue;
      const S = T.s;
      let a = S[0],
        b = S[0];
      for (let i = 0; i < S.length; i++) {
        b = S[i];
        if (S[i].t >= c) break;
        a = S[i];
      }
      // Past the newest news, a ship sent less often than every snapshot (ships, far fighters) goes on as it was going,
      // for at most one more gap between its news, instead of stopping until the next.
      if (c > b.t && a === b && S.length > 1) a = S[S.length - 2];
      const k = b.t > a.t ? Math.max(0, Math.min(2, (c - a.t) / (b.t - a.t))) : 1,
        n = k < 0.5 ? a : b;
      if (u.netUnseen) this.seen(u);
      if (u.maxHealth > 0) u.health = Math.max(n.hp > 0 ? 1e-3 : 0, n.hp * u.maxHealth);
      if (u.maxShield > 0) u.shield = n.sh * u.maxShield;
      // The pilot's own craft has been hit when the newest news has less hull or shields than the last did. This page
      // flies it, and a hit ends its cruising (sfcruise.js). (An ion storm takes shields without a hit.)
      if (w.isPossessed(u)) {
        const now = S[S.length - 1];
        if (T.hp > now.hp + 1e-6 || (T.sh > now.sh + 1e-6 && !w.inIonStorm(u))) u.lastHitTime = w.time;
        T.hp = now.hp;
        T.sh = now.sh;
      }
      // the pilot's own fighter is where they fly it, and one in its jump where the jump has it
      if (u.hyper || w.isPossessed(u)) continue;
      // (a page's jump can end a moment before the host's does in the news: a place on the way in, far behind it, is
      // not where it is now)
      if (b.fl & 1) continue;
      if (a.fl & 1) a = b;
      u.x = a.x + (b.x - a.x) * k;
      u.y = a.y + (b.y - a.y) * k;
      u.z = a.z + (b.z - a.z) * k;
      u.heading = lerpA(a.h, b.h, k);
      u.pitch = lerpA(a.p, b.p, k);
      u.roll = lerpA(a.r, b.r, k);
      u.speed = a.v + (b.v - a.v) * k;
    }
  }

  // What the pilot does goes to the host: their controls, and where their fighter is. A press of a button goes
  // reliably and at once; the stick and the pose 30 times a second on the fast link.
  sendInput() {
    const now = this.now();
    const ui = this.game.ui,
      e = ui?.direct,
      D = ui?.ctl,
      cam = this.game.renderer?.camera?.position;
    const msg = { k: 'sf-in' };
    if (cam) msg.c = [Math.round(cam.x), Math.round(cam.y)];
    // the time in the host's battle that this page is showing
    if (this.clock !== null) msg.t = r3(this.clock);
    let reliable = false;
    if (e && !e.dead && D) {
      const enc = encodeDirectState(e, D);
      if (enc) {
        msg.id = enc.id;
        msg.m = enc.m;
        const lead = e.isSquad ? e.fighters.find(f => !f.dead) : e;
        if (lead) msg.p = [r1(lead.x), r1(lead.y), r1(lead.z || 0), r3(lead.heading || 0), r3(lead.pitch || 0), r3(lead.roll || 0), r1(lead.speed || 0), lead.flip ? 1 : 0];
        const buttons = enc.m ? [2, 10, 11, 13, 14, 15, 17, 18, 19].map(i => enc.m[i]).join() + '|' + enc.m[3] : '-';
        if (buttons !== this.lastButtons) {
          this.lastButtons = buttons;
          reliable = true;
        }
        this.flying = enc.id;
      }
    } else if (this.flying) {
      // let go of the craft
      msg.id = this.flying;
      msg.m = null;
      this.flying = 0;
      this.lastButtons = '';
      reliable = true;
    }
    const every = msg.m ? INPUT_EVERY * 1000 * (this.session.linkMode?.(0) === 'relay' ? RELAY_INPUT_SLOWER : 1) : 500;
    if (!reliable && now - this.inAt < every - 1) return;
    this.inAt = now;
    if (!reliable && this.session.sendFast) this.session.sendFast(0, msg);
    else this.session.send(0, msg);
  }
}

// Who is in the battle now, as a set-up's players: the rows it started from, with the pilots who have joined since, and
// an AI pilot for each who has left.
export function pilotRows(game) {
  const W = game.world.players.filter(p => p.id >= 0),
    seen = new Set();
  const rows = (game.setup.players || []).map((row, i) => {
    const { id, ...r } = row,
      p = W.find(x => x.id === (id ?? i));
    if (!p) return r;
    seen.add(p);
    if (p.human && !p.left) return { ...r, human: true, peer: p.peer ?? r.peer, name: p.name };
    if (!r.human) return r;
    return { human: false, team: r.team, difficulty: r.difficulty || 'medium', color: r.color };
  });
  for (const p of W)
    if (p.human && !p.left && !seen.has(p) && p.peer !== undefined) rows.push({ human: true, peer: p.peer, name: p.name, team: p.team.id, color: '#' + p.color.getHexString() });
  return rows;
}

// Those rows for a battle with `cap` seats a side: a pilot too many on one side flies for the other, the host is always
// seated, and one there is no seat for is left out, as is an AI seat past the cap. A side always has at least one
// pilot, if only an AI one.
export function seatPilots(rows, cap, humanCap = cap) {
  const on = [0, 0],
    seat = new Map();
  for (const p of rows.filter(r => r.human).sort((a, b) => (b.peer === 0) - (a.peer === 0))) {
    const t = on[p.team] < humanCap ? p.team : on[1 - p.team] < humanCap ? 1 - p.team : -1;
    if (t < 0) continue;
    on[t]++;
    seat.set(p, t);
  }
  // (an AI seat is kept only while its side has room: a battle with fewer seats a side has fewer AI pilots too)
  const out = rows.filter(r => (r.human ? seat.has(r) : !(r.team === 0 || r.team === 1) || on[r.team]++ < cap)).map(r => (r.human ? { ...r, team: seat.get(r) } : r));
  for (const t of [0, 1]) if (!out.some(r => r.team === t)) out.push({ human: false, team: t, difficulty: 'medium' });
  return out;
}

// The link a host-run battle's scoreboard votes on the next battle over (starfighterscoreboard.js). The host starts the
// next one on the same room, and every pilot with a seat in it loads it at the same time, as from the lobby. A page
// with no seat joins it once it is being fought.
export function sfNetLink(game) {
  const cfg = game.setup?.sfNet;
  if (!cfg?.session || !cfg.relaunch) return null;
  const host = cfg.role === 'host',
    base = { session: cfg.session, name: cfg.name, version: cfg.version, data: cfg.data, password: cfg.password, listing: cfg.listing, relaunch: cfg.relaunch };
  return {
    sf: true,
    session: cfg.session,
    // pilots who left this battle (the next battle's set-up leaves them out)
    get gone() {
      return [...(game.sfNet?.gone || [])];
    },
    me: host ? 0 : cfg.session.id,
    epoch: 0,
    // the next battle's set-up, with everyone who is here now in a seat
    seat(setup, swap) {
      const rows = pilotRows(game).map(r => (swap && (r.team === 0 || r.team === 1) ? { ...r, team: 1 - r.team } : r));
      return { ...setup, players: seatPilots(rows, sfSquadsPerSide(setup.starfighterMode), sfPilotsPerSide(setup.starfighterMode)) };
    },
    next(setup) {
      game.sfNet?.stop();
      cfg.relaunch({ ...setup, sfNet: { ...base, role: 'host', me: 0 } });
    },
    follow(swap, setup) {
      game.sfNet?.stop();
      if (setup?.players?.some(p => p.human && p.peer === base.session.id)) {
        cfg.relaunch({ ...setup, sfNet: { ...base, role: 'client', me: base.session.id } });
        return;
      }
      const team = game.human?.team?.id ?? 0;
      rejoinBattle(base, swap ? 1 - team : team, why => {
        globalThis.alert?.(why);
        toMainMenu();
      });
    }
  };
}

// Joins the host's (next) battle on a room this page is already in: asks until the host's battle answers, takes a seat
// on `team` if it has room, and starts the battle the host sends.
export function rejoinBattle(cfg, team, fail = null) {
  const S = cfg.session;
  let done = false;
  const hello = () => !done && S.send(0, { k: 'hello', name: cfg.name, version: cfg.version, data: cfg.data, ...(cfg.password ? { password: cfg.password } : {}) });
  const stop = why => {
    if (done) return;
    done = true;
    off();
    offClosed?.();
    clearInterval(timer);
    clearTimeout(giveUp);
    if (why !== null) fail?.(why);
  };
  const off = S.on('message', (from, m) => {
    if (from !== 0 || done || !m) return;
    if (m.k === 'sf-sides') {
      // the side this pilot flew for, or the other one when it is full
      const sides = Array.isArray(m.sides) ? m.sides : [];
      const pick = sides[team] && !sides[team].full ? team : sides.findIndex(s => s && !s.full);
      S.send(0, { k: 'sf-side', team: pick >= 0 ? pick : team });
    } else if (m.k === 'start' && m.late && m.setup) {
      stop(null);
      cfg.relaunch({ ...m.setup, sfNet: { ...cfg, role: 'client', me: S.id } });
    } else if (m.k === 'refuse') stop(m.why || 'The host would not take you into the next battle.');
    else if (m.k === 'password') stop('The next battle asks for a password this page does not have.');
    else if (m.k === 'kicked') stop('The host removed you from the game.');
  });
  const offClosed = S.on('closed', () => stop('The host has left the game.'));
  const timer = setInterval(hello, 2000);
  const giveUp = setTimeout(() => stop('The next battle did not start.'), GIVE_UP);
  hello();
}
