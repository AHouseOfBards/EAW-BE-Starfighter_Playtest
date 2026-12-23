// The mod folders a Starfighter test opens for a Workshop id: a submod brings its parent, as it does in the launcher.
// (Which mods the modes support is SF_SOURCES' business, in public/js/game/sffactions.js.)
import fs from 'node:fs';
import path from 'node:path';

const PARENT = { 2794270450: '1770851727' };
/** Relatives of Remake 4.0 (1770851727): Clone Wars Holdout Factions, over it, and Remake 3.5 and 5.0. */
export const REMAKES = ['2794270450', '2894927178', '3689306867'];

/** The folders to open for `id`, in load order: the parent's first. None for the base game. */
export function modDirs(workshop, id) {
  if (!id || id === 'base') return [];
  return [PARENT[id], id].filter(Boolean).map(i => path.join(workshop, i));
}

/** Is the mod installed, with everything it needs? */
export const hasMod = (workshop, id) => modDirs(workshop, id).every(d => fs.existsSync(d));
