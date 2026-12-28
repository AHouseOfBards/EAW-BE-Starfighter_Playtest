// The guard over the loudest moments of a battle's sound (sfpeaks.js): quiet sound passes as it is, nothing reaches full
// scale, and plain Empire at War is left without it.
import assert from 'node:assert/strict';
const { KNEE, curve, dip, excess, guardPeaks, rounded } = await import('../public/js/game/sfpeaks.js');

for (const x of [0, 0.3, -0.7, KNEE, -KNEE]) assert.equal(rounded(x), x, `${x} is left alone`);
let last = 0;
for (let x = 0; x <= 8; x += 0.01) {
  const y = rounded(x);
  assert(y >= last - 1e-12 && y < 1, 'louder in, never softer out, never full scale');
  assert(Math.abs(rounded(-x) + y) < 1e-12, 'the same both ways');
  last = y;
}
assert.equal(excess(0.9), 0);
assert(Math.abs(excess(1.8) - 0.5) < 1e-9);
const c = curve(rounded, 8);
assert.equal(c.length % 2, 1);
assert(Object.is(c[(c.length - 1) / 2], 0), 'silence stays silence');

// Where the sound goes: to the speakers, through the guard in a battle, and back.
const param = v => ({ value: v, setTargetAtTime(x, t) { this.last = [x, t]; }, cancelScheduledValues() { this.last = null; } });
const node = kind => ({ kind, to: [], gain: param(1), delayTime: param(0), connect(o) { this.to.push(o); return o; }, disconnect() { this.to = []; } });
const ctx = { sampleRate: 48000, currentTime: 5, destination: node('speakers'), createGain: () => node('gain'), createWaveShaper: () => node('shaper'), createDelay: () => node('delay'), createIIRFilter: () => node('filter') };
const audio = { ctx, output: node('output'), master: node('master') };
audio.output.connect(ctx.destination);
guardPeaks(audio, false);
assert.deepEqual([audio.output.to[0], audio.peaks], [ctx.destination, undefined], 'nothing is made before a battle');
assert.equal(dip(audio, 3, 1), audio.master, 'without the guard a sound goes the usual way');
guardPeaks(audio, true);
assert.equal(audio.output.to.length, 1);
assert.equal(audio.output.to[0], audio.peaks.input);
assert.equal(audio.peaks.output.to[0], ctx.destination);
audio.master.gain.value = 0.4;
const own = dip(audio, 6, 1);
assert.equal(own.gain.value, 0.4, "at the player's own volume");
assert.equal(own.to[0], audio.peaks.input, 'past the dip');
assert.deepEqual([audio.output.gain.last[0], audio.dipEnd], [1, 6], 'and the rest comes back');
const { peaks } = audio;
guardPeaks(audio, false);
assert.deepEqual([audio.output.to[0], audio.output.to.length, audio.output.gain.value], [ctx.destination, 1, 1], 'after the battle as before it');
guardPeaks(audio, true);
assert.equal(audio.peaks, peaks, 'made once');
// (a browser without one of its nodes plays on as it was)
const old = { ctx: { ...ctx, createIIRFilter: undefined }, output: node('output'), master: node('master') },
  warn = console.warn;
console.warn = () => {};
guardPeaks(old, true);
console.warn = warn;
assert.equal(old.output.to[0], ctx.destination);
assert.equal(dip(old, 3, 1), old.master);
guardPeaks(null, true);
console.log('ok');
