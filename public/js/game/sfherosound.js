// The sounds of the Hero abilities that are the Starfighter modes' own (sfheroabilities.js), made here in code: no sound
// files. (And the four a pilot hears in the cockpit: sfcues.js.) Each is worked out once, the first time it is heard, and played where it happens like the battle's others. Only
// the Seismic Charge's blast is a recording, the base game's own, out of the player's game (heroBlast).
import { exp, sin } from './sfquickmath.js';
import { db } from '../gamedata.js';

const TAU = Math.PI * 2;

// A steady hiss, the same each time.
function noise(seed) {
  let s = seed | 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return s / 2147483648;
  };
}
// Hiss with everything above (`low`) or below (`high`) about `f` cycles a second taken out.
const lowOf = (n, rate) => {
  let y = 0;
  return f => (y += (n() - y) * Math.min(1, (TAU * f) / rate));
};
const env = (t, up, down) => Math.min(1, t / up) * exp(-Math.max(0, t - up) / down);
// A tone whose pitch moves: call it with the pitch at each sample.
const tone = rate => {
  let p = 0;
  return (f, shape = sin) => shape((p += (TAU * f) / rate));
};
const saw = p => ((p / TAU) % 1) * 2 - 1;

const ramp = (a, b, t) => {
  const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
// An engine's low note: tones close together that beat slowly, with a little above them for small speakers.
const engineNote = r => {
  const o = [92, 92.9, 46.2, 138.6, 277.5].map(() => tone(r));
  return () => 0.4 * o[0](92) + 0.35 * o[1](92.9) + 0.25 * o[2](46.2) + 0.16 * o[3](138.6) + 0.07 * o[4](277.5);
};

// name: [seconds, how loud, how far it carries, (rate) => t => sample]
const MAKE = {
  // Seismic Charge, let go: a hollow clunk and a falling hum. (Its blast is the game's own recording: heroBlast below.)
  chargeDrop: [1.4, 0.7, 260, r => {
    const a = tone(r), b = tone(r), n = lowOf(noise(3), r);
    return t => env(t, 0.002, 0.05) * n(900) * 2 + env(t, 0.03, 0.5) * 0.5 * (a(210 - 90 * t) + 0.6 * b(316 - 130 * t)) * (0.7 + 0.3 * sin(t * 60));
  }],
  tractor: [3.6, 0.6, 260, r => {
    const a = tone(r), b = tone(r), c = tone(r);
    return t => Math.min(1, t * 6) * Math.min(1, (3.6 - t) * 3) * (0.45 + 0.3 * sin(t * 22)) * (0.6 * a(118) + 0.4 * b(177.5 + 6 * sin(t * 4)) + 0.22 * c(472 + 30 * sin(t * 9)));
  }],
  mark: [0.8, 0.45, 300, r => {
    const a = tone(r);
    return t => {
      const k = Math.floor(t / 0.2), q = t - k * 0.2;
      return env(q, 0.004, 0.05) * a([620, 780, 980, 1240][k] || 1240) * 0.8;
    };
  }],
  focus: [1.1, 0.95, 420, r => {
    const n = lowOf(noise(33), r), a = tone(r);
    return t => {
      let v = 0;
      for (let i = 0; i < 6; i++) v += t > i * 0.05 ? env(t - i * 0.05, 0.002, 0.07) : 0;
      return 0.55 * v * (n(1500) * 1.1 + 0.4 * a(300 * exp(-t * 3) + 60)) + env(t, 0.01, 0.35) * n(220) * 1.6;
    };
  }],
  evade: [1.3, 0.6, 240, r => {
    const n = noise(41), l = lowOf(n, r), h = lowOf(n, r);
    return t => {
      const k = sin(Math.min(1, t / 1.3) * Math.PI) ** 1.5;
      return k * 1.2 * (l(500 + 2600 * k) - h(300 + 700 * k));
    };
  }],
  shield: [1.9, 0.7, 380, r => {
    const o = [220, 330, 440, 660, 880].map(() => tone(r)), l = lowOf(noise(51), r);
    return t => o.reduce((v, w, i) => v + 0.2 * env(Math.max(0, t - i * 0.05), 0.12, 0.6) * (t > i * 0.05) * w([220, 330, 440, 660, 880][i] * (1 + 0.004 * sin(t * 24 + i))), 0) + env(t, 0.15, 0.3) * l(700) * 1.2;
  }],
  cluster: [1.6, 0.85, 340, r => {
    const n = lowOf(noise(61), r), m = lowOf(noise(63), r);
    return t => {
      let v = 0;
      for (let i = 0; i < 8; i++) {
        const q = t - i * 0.09;
        if (q > 0) v += env(q, 0.004, 0.11);
      }
      return v * n(2400) * 0.9 + env(t, 0.05, 0.5) * m(300) * 1.4;
    };
  }],
  buzz: [2.6, 0.6, 220, r => {
    const a = tone(r), b = tone(r), n = lowOf(noise(71), r);
    return t => Math.min(1, t * 12) * Math.min(1, (2.6 - t) * 2) * (0.35 * a(310 + 60 * sin(t * 9), saw) * (0.5 + 0.5 * sin(t * 190)) + 0.2 * b(2150 + 350 * sin(t * 13), saw) * (sin(t * 21) > 0.1 ? 1 : 0.1) + n(3800) * 0.5 * (sin(t * 21) > 0.1 ? 1 : 0.2));
  }],
  cloud: [2.6, 0.6, 260, r => {
    const l = lowOf(noise(81), r), a = tone(r);
    return t => Math.min(1, t * 4) * Math.min(1, (2.6 - t) * 1.4) * (l(1600 + 500 * sin(t * 5)) * 1.3 + 0.18 * a(70 + 8 * sin(t * 7)));
  }],
  luckyCalm: [0.62, 0.6, 300, r => {
    const a = tone(r), b = tone(r), c = tone(r);
    return t => (t / 0.62) ** 1.6 * Math.min(1, (0.62 - t) * 30) * 0.34 * (a(294) + b(441) + c(588 + 300 * t));
  }],
  luckyFire: [1.6, 1, 460, r => {
    const n = lowOf(noise(91), r), a = tone(r), b = tone(r);
    return t => env(t, 0.003, 0.22) * n(1800) * 1.6 + env(t, 0.004, 0.45) * 0.8 * a(150 * exp(-t * 2.4) + 48) + env(t, 0.03, 0.5) * 0.2 * b(882 + 10 * sin(t * 34));
  }],
  corrupt: [1.7, 0.65, 300, r => {
    const a = tone(r), b = tone(r), n = noise(101);
    return t => {
      const k = Math.floor(t * 19), q = ((k * 7919 + 13) % 17) / 17;
      return Math.min(1, t * 30) * exp(-t / 0.8) * (0.42 * a(90 + q * 760, saw) * (k % 4 ? 1 : 0.15) + 0.35 * b(58, saw) + (q > 0.75 ? 0.35 * n() : 0));
    };
  }],
  jam: [2.2, 0.55, 300, r => {
    const a = tone(r), l = lowOf(noise(111), r);
    return t => Math.min(1, t * 8) * Math.min(1, (2.2 - t) * 1.2) * (0.3 * a(640 + 420 * sin(t * 17) * sin(t * 5)) + l(3200) * 0.9 * (0.4 + 0.6 * (sin(t * 47) > 0)));
  }],
  flares: [1.3, 0.7, 260, r => {
    const n = lowOf(noise(121), r);
    return t => {
      let v = 0.12 * Math.min(1, t * 5) * exp(-t);
      for (let i = 0; i < 6; i++) {
        const q = t - i * 0.12;
        if (q > 0) v += env(q, 0.002, 0.035);
      }
      return v * n(2800) * 2.2;
    };
  }],
  rapid: [1, 0.65, 260, r => {
    const a = tone(r), b = tone(r);
    return t => env(t, 0.03, 0.55) * (0.4 * a(90 + 330 * t, saw) + 0.3 * b(182 + 670 * t, saw)) * (0.6 + 0.4 * sin(TAU * (9 + 20 * t) * t));
  }],
  slam: [2, 1, 520, r => {
    const n = lowOf(noise(131), r), m = lowOf(noise(133), r), a = tone(r);
    return t => env(t, 0.002, 0.09) * n(2600) * 2 + env(t, 0.004, 0.5) * 0.9 * a(110 * exp(-t * 3) + 38) + env(t, 0.12, 0.8) * m(520) * 2.4;
  }],
  // Stealth: a low swell of air under an engine's note, both held at one pitch. The craft's own engine is over it (heroEngine).
  hide: [1.1, 0.6, 260, r => {
    const l = lowOf(noise(141), r), d = lowOf(noise(142), r), n = engineNote(r);
    return t => {
      const k = Math.min(1, t / 0.06) * (1 - ramp(0.05, 0.85, t));
      return k * (n(t) * 0.75 + d(110) * 3) + sin(Math.min(1, t / 0.9) * Math.PI) ** 2 * l(260) * 1.6;
    };
  }],
  show: [1.25, 0.6, 260, r => {
    const l = lowOf(noise(143), r), d = lowOf(noise(144), r), n = engineNote(r);
    return t => {
      const k = ramp(0.05, 0.7, t) * (1 - ramp(0.75, 1.2, t));
      return k * (n(t) * 0.75 + d(110) * 3) + sin(Math.min(1, t / 0.95) * Math.PI) ** 2 * l(260) * 1.6;
    };
  }],
  plot: [1.8, 0.55, 300, r => {
    const o = [523, 784, 1046, 1568].map(() => tone(r));
    return t => o.reduce((v, w, i) => v + 0.22 * env(t, 0.004, 0.7 / (1 + i * 0.4)) * w([523, 784, 1046, 1568][i] * (1 + 0.002 * i)), 0);
  }],
  ping: [0.35, 0.4, 200, r => {
    const a = tone(r), b = tone(r);
    return t => env(t, 0.001, 0.06) * (0.5 * a(1900 - 500 * t) + 0.35 * b(3130 - 900 * t));
  }],
  // An enemy fighter's shot going by: a whip of plasma whose note falls as it passes, with a sizzle on its front.
  passBolt: [0.22, 0.8, 0, r => {
    const a = tone(r), b = tone(r), c = tone(r), h = noise(151), l = lowOf(h, r), q = lowOf(h, r);
    return t => {
      const k = ramp(0.015, 0.17, t), f = 2500 * exp(-1.83 * k);
      return Math.min(1, t / 0.022) * exp(-Math.max(0, t - 0.05) / 0.06) * (0.75 * a(f) + 0.42 * b(f * 2.01) + 0.3 * c(f * 0.5, saw) + (l(6500) - q(2200)) * 0.8 * (1 - k));
    };
  }],
  // A ship's or a turret's: heavy, lower and slower, with a tear in it that small speakers can give too.
  passHeavy: [0.52, 0.95, 0, r => {
    const a = tone(r), b = tone(r), c = tone(r), h = noise(161), l = lowOf(h, r), q = lowOf(h, r);
    return t => {
      const k = ramp(0.04, 0.42, t), f = 430 * exp(-1.1 * k), tear = 0.55 + 0.45 * sin(TAU * (58 - 24 * k) * t);
      return Math.min(1, t / 0.06) * exp(-Math.max(0, t - 0.14) / 0.14) * (0.8 * a(f) + 0.5 * b(f * 0.5) + 0.42 * tear * c(f * 3.02, saw) + (l(2300) - q(900)) * 1.5 * tear);
    };
  }],
  // The last torpedo is gone: two dull buzzes down.
  tubesEmpty: [0.38, 0.75, 0, r => {
    const a = tone(r), b = tone(r);
    let v = 0;
    return t => {
      const low = t > 0.15, q = low ? t - 0.15 : t, f = low ? 233 : 311;
      const x = Math.sign(a(f)) * 0.6 + b(f * 1.5, saw) * 0.35;
      v += (x - v) * Math.min(1, (TAU * 1300) / r);
      return Math.min(1, q / 0.004) * Math.min(1, Math.max(0, (low ? 0.2 : 0.125) - q) / 0.02) * v * 1.1;
    };
  }],
  // Torpedoes can be fired again: two bright notes up, from the same small speaker as the lock's.
  tubesReady: [0.28, 0.7, 0, r => {
    const a = tone(r), b = tone(r);
    return t => {
      const high = t > 0.1, q = high ? t - 0.1 : t, f = high ? 1870 : 1250;
      return Math.min(1, q / 0.003) * Math.min(1, Math.max(0, (high ? 0.17 : 0.08) - q) / (high ? 0.09 : 0.02)) * (0.6 * a(f) + 0.22 * b(f * 3) + 0.2 * Math.sign(sin(TAU * f * q)));
    };
  }]
};

// Samples a second: half of what most sound cards play, which halves the work and is enough for these.
const RATE = 24000;
const made = new Map(); // name -> { d: its samples, i: how many are worked out, at }
// Works out up to `most` more samples of the sound `name`; true once it has them all.
function work(name, most = Infinity, rate = RATE, all = made) {
  let m = all.get(name);
  if (!m) {
    const [secs, , , make] = MAKE[name];
    all.set(name, (m = { d: new Float32Array(Math.ceil(secs * rate)), i: 0, at: make(rate) }));
  }
  const n = m.d.length,
    to = Math.min(n, m.i + most);
  // (a short fade at the end, so none clicks as it stops)
  for (; m.i < to; m.i++) m.d[m.i] = Math.tanh(m.at(m.i / rate) * 0.8) * Math.min(1, (n - m.i) / (rate * 0.03));
  return m.i === n;
}
// Called each frame of a battle: works the sounds out a little at a time, so that the first use of one costs no frame.
let ready = 0;
export function heroWarm(audio) {
  if (ready < heroSounds.length && audio?.ctx?.createBuffer && work(heroSounds[ready], 700)) ready++;
}
const buffers = new WeakMap(); // audio context -> name -> its buffer
export function bufferOf(ctx, name) {
  let all = buffers.get(ctx);
  if (!all) buffers.set(ctx, (all = new Map()));
  let buf = all.get(name);
  if (buf) return buf;
  work(name);
  const { d } = made.get(name);
  buf = ctx.createBuffer(1, d.length, RATE);
  buf.getChannelData(0).set(d);
  all.set(name, buf);
  return buf;
}
// (for tools/test-sf-hero-abilities.mjs: the samples of the sound `name`, `rate` a second)
export function heroSamples(name, rate = 8000) {
  const all = new Map();
  work(name, Infinity, rate, all);
  return all.get(name).d;
}
export const heroSounds = Object.keys(MAKE);

// Sends `g` out from a place in the battle, or with none into the pilot's ears.
function route(audio, g, at, carry) {
  const panner = at && !audio.spatial ? audio.placedPanner?.(carry, at.x, at.y, false, at.z || 0) : null;
  if (at && audio.spatial) audio.spatial.route(g, at.x, at.y, at.z || 0);
  else if (panner) g.connect(panner).connect(audio.master);
  else g.connect(audio.master);
}

// The engine of craft `u` as Stealth takes it away or (`back`) gives it back: the game's own recording of it, from muffled to
// clear out of silence and then handed on to the craft's own engine sound, or the same the other way round.
export function heroEngine(audio, u, at, back) {
  const ctx = audio?.ctx,
    ev = db.sfx?.get((u.type?.str?.('SFXEvent_Engine_Cinematic_Focus_Loop') || 'Unit_X_Wing_Cinematic_Engine_Loop').toUpperCase()),
    file = ev?.list('Samples')[0];
  if (!file || !ctx?.createBiquadFilter || !audio.master || audio.sealed || audio.menuOnly || ctx.state === 'closed') return;
  const asked = ctx.currentTime;
  audio.buffer(file).then(buf => {
    // (one that took long to come is no longer of use)
    if (!buf || ctx.state === 'closed' || ctx.currentTime - asked > 0.25) return;
    const now = ctx.currentTime,
      src = ctx.createBufferSource(),
      low = ctx.createBiquadFilter(),
      g = ctx.createGain(),
      v = 0.44 * audio.sfxVolume,
      full = audio.ducked ? audio.ducked(v) : v;
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = 0.9;
    low.type = 'lowpass';
    low.frequency.setValueAtTime(back ? 160 : 1800, now);
    low.frequency.exponentialRampToValueAtTime(back ? 1800 : 160, now + 0.8);
    g.gain.setValueAtTime(back ? 0 : full, now);
    if (back) {
      g.gain.linearRampToValueAtTime(full, now + 0.75);
      g.gain.setTargetAtTime(0, now + 0.8, 0.14);
    } else g.gain.linearRampToValueAtTime(0, now + 0.8);
    src.connect(low).connect(g);
    route(audio, g, at, 260);
    src.start(now, Math.random() * buf.duration * 0.5);
    src.stop(now + 1.8);
  });
}

// Plays `name` at a place in the battle, or with no place (the pilot's own craft) in the pilot's ears. Returns how to stop
// it early.
export function heroSound(audio, name, at = null, loud = 1) {
  const ctx = audio?.ctx;
  if (!ctx?.createBuffer || !audio.master || audio.sealed || audio.menuOnly || ctx.state === 'closed') return () => {};
  const [, level, carry] = MAKE[name],
    src = ctx.createBufferSource(),
    g = ctx.createGain();
  src.buffer = bufferOf(ctx, name);
  const v = level * loud * audio.sfxVolume;
  g.gain.value = audio.ducked ? audio.ducked(v) : v;
  src.connect(g);
  route(audio, g, at, carry);
  src.start();
  return () => {
    g.gain.setTargetAtTime(0, ctx.currentTime, 0.08);
    src.stop(ctx.currentTime + 0.4);
  };
}

// A Seismic Charge's blast: the base game's recording of one, which every mod can reach, with a little of the deeper
// second one under it for its weight.
const CHARGE = ['EXP_SIZEMIC_CHARGE_1.WAV', 'EXP_SIZEMIC_CHARGE_2.WAV'],
  BLAST = 0.72, // (how loud the first is, and the bass of the second)
  WEIGHT = 0.3,
  DEEP = 120, // (what counts as bass, in cycles a second)
  CARRY = 600; // (heard in full about this near, and from there falling slowly)
// Has both ready to play: as the charge is let go, so that the blast is on time.
export function heroBlastReady(audio) {
  if (audio?.ctx?.createBiquadFilter) for (const f of CHARGE) audio.buffer(f);
}
// Plays it at a place. Its bass is all round, the same in both ears, and carries; the rest comes from where the blast is,
// duller the further off. It has its own way out, past the battle's volume, which heroHush holds down before it and brings
// back under it: its first hit is whole, and the two together stay clear of full scale. Returns what to call each frame, as
// the pilot moves and turns while it rings.
export function heroBlast(audio, at) {
  const ctx = audio?.ctx;
  if (!ctx?.createBiquadFilter || !audio.master || audio.sealed || audio.menuOnly || ctx.state === 'closed') return null;
  const z = at.z || 0,
    gain = (v = 1) => {
      const g = ctx.createGain();
      g.gain.value = v;
      return g;
    },
    low = f => {
      const q = ctx.createBiquadFilter();
      q.type = 'lowpass';
      q.frequency.value = f;
      return q;
    },
    out = gain(audio.masterVolume ?? 1),
    bass = gain(), // (its bass, and all of it but its bass: the two add up to the recording as it is)
    side = gain(),
    air = low(20000),
    where = gain(),
    round = gain(0.22 * Math.SQRT1_2); // (so large a blast is not in one ear alone)
  let panner = null,
    pan = null;
  side.connect(air).connect(where);
  air.connect(round).connect(out);
  out.connect(audio.output || ctx.destination);
  where.gain.value = 0.78;
  bass.connect(out);
  if ((panner = audio.placedPanner(CARRY, at.x, at.y, false, z) || (audio.spatial && ctx.createPanner()) || null)) {
    audio.setPanner(panner, at.x, at.y, z);
    if (audio.spatial) panner.panningModel = 'HRTF';
    panner.rolloffFactor = 0; // (how loud it is with distance is set below, for the bass too)
    if (panner.panningModel === 'HRTF') where.gain.value = 0.5; // (which plays all it is given about twice as loud)
    where.connect(panner).connect(out);
  } else if (ctx.createStereoPanner) where.connect((pan = ctx.createStereoPanner())).connect(out);
  else where.connect(out);
  let told = 0;
  const follow = first => {
    const now = ctx.currentTime;
    // (thirty times a second is as smooth: each change is eased into the next)
    if (!first && now - told < 0.03) return;
    told = now;
    const h = audio.reach(CARRY, at.x, at.y, false, z),
      d = audio.listenerDistance(at.x, at.y, z),
      v = BLAST * audio.sfxVolume,
      loud = audio.ducked ? audio.ducked(v) : v,
      to = (param, x) => (first ? (param.value = x) : param.setTargetAtTime(x, now, 0.04));
    to(out.gain, audio.masterVolume ?? 1);
    to(side.gain, loud * h.gain ** 0.6);
    to(bass.gain, loud * h.gain ** 0.4 * Math.SQRT1_2); // (as loud as the rest is in each ear, straight ahead)
    to(air.frequency, Math.min(20000, Math.max(2200, 20000 * (700 / Math.max(d, 1)) ** 0.9)));
    if (pan) to(pan.pan, h.pan);
  };
  follow(true);
  Promise.all(CHARGE.map(f => audio.buffer(f))).then(([one, two]) => {
    if (!one || ctx.state === 'closed') return;
    const now = ctx.currentTime + 0.004,
      play = buf => {
        const s = ctx.createBufferSource();
        s.buffer = buf;
        s.start(now);
        return s;
      },
      s = play(one),
      deep = low(DEEP),
      less = gain(-1);
    s.connect(side);
    s.connect(deep).connect(bass);
    deep.connect(less).connect(side);
    if (two) play(two).connect(low(DEEP)).connect(gain(WEIGHT)).connect(bass);
    s.onended = () => {
      out.disconnect();
      (panner || pan || where).disconnect();
    };
  });
  return () => follow(false);
}

// The battle falls silent near a Seismic Charge, for the moment before it goes off, `secs`, and comes back under it.
export function heroHush(audio, secs) {
  const g = audio?.master?.gain,
    ctx = audio?.ctx;
  if (!g || !ctx) return;
  const now = ctx.currentTime,
    end = now + secs,
    full = () => audio.masterVolume ?? 1;
  g.cancelScheduledValues(now);
  g.setTargetAtTime(full() * 0.06, now, 0.03);
  g.setTargetAtTime(full(), end, 0.55);
  // (left at just what the options have it at)
  const done = () => {
    if (ctx.state === 'closed') return;
    if (ctx.currentTime < end + 3.3) return void setTimeout(done, 100);
    g.cancelScheduledValues(ctx.currentTime);
    g.value = full();
  };
  setTimeout(done, (secs + 3.3) * 1000);
}
