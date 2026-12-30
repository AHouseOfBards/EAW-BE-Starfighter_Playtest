// What a battle that is loading has to say for itself (read by sfloadguard.js): that something came in or was done, and
// that a file of a map of our own is missing or broken. It imports nothing, so that anything can tell it.
let beats = 0,
  trouble = null;
export const beat = () => void beats++;
export const beatsNow = () => beats;

export const fileError = why => Object.assign(new Error(why), { kind: 'file' });
// (the first one is kept: the rest mostly follow from it)
export const fileTrouble = why => void (trouble ||= why);
export const troubleNow = () => trouble;
export const forgetTrouble = () => void (trouble = null);
// A model that is not there is left out without a word (model.js): a map of ours with holes in it is not flown.
export function checkFiles() {
  if (trouble) throw fileError(trouble);
}
