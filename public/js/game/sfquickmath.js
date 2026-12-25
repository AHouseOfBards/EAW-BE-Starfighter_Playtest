// Quick sines and powers for what is only drawn or heard. The game's own Math.sin, Math.cos and Math.exp are made to give
// the same last digit in every browser (detmath.js), which the battle needs and which takes many times as long. These are
// right to about six digits. Never for the battle itself: its results are compared bit for bit.
const TAU = Math.PI * 2,
  N = 4096,
  WAVE = Float64Array.from({ length: N + 2 }, (_, i) => Math.sin((i / N) * TAU)),
  STEPS = 64, // to 1
  LEAST = -24,
  FALL = Float64Array.from({ length: -LEAST * STEPS + 2 }, (_, i) => Math.exp(-i / STEPS));

export function sin(a) {
  const x = (a / TAU) * N,
    i = Math.floor(x),
    k = i & (N - 1);
  return WAVE[k] + (WAVE[k + 1] - WAVE[k]) * (x - i);
}
export const cos = a => sin(a + Math.PI / 2);
// (0 for anything under e to the -24, and the game's own above 0)
export function exp(a) {
  if (!(a <= 0)) return Math.exp(a);
  if (a <= LEAST) return 0;
  const x = -a * STEPS,
    i = Math.floor(x);
  return FALL[i] + (FALL[i + 1] - FALL[i]) * (x - i);
}
// How long (x, y, z) is. (Math.hypot guards against numbers far larger than any here, and is slow for it.)
export const len = (x, y, z = 0) => Math.sqrt(x * x + y * y + z * z);
