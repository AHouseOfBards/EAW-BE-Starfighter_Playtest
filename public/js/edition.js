const KEY = 'swr.game';

export const EDITIONS = [
  { id: 'foc', name: 'Forces of Corruption' },
  { id: 'eaw', name: 'Empire at War' }
];

// This build plays Forces of Corruption only.
// A worker has no localStorage: the page hands its edition over (spaceprobe.js) and the worker sets it here.
export function useEdition() {}

export function edition() {
  return 'foc';
}

export function setEdition(id) {
  try {
    if (id === 'eaw') localStorage.setItem(KEY, 'eaw');
    else localStorage.removeItem(KEY);
  } catch {}
}

export const expansion = () => edition() !== 'eaw';
