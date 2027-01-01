// What a Starfighter battle tells its pilot, in four places by how much it matters (starfighter-hud.md has the rules
// and how to write the words):
//   banner    centre plaque: what your side must do has changed, or you have been shot down
//   reward    line under the top bar: points for an objective (the current event shows there otherwise)
//   news      small plates at the top left: worth knowing, nothing to do about it
//   feed      beside the reticle, small and quick: your own kills and assists
// Warnings about your own craft (missiles, an enemy behind you, leaving the battlefield) are drawn by the HUD itself.
// Client only: nothing here is part of the battle (but displayName, which only reads the game's text).

import { db } from '../gamedata.js';
import { sfCraftName } from './sffactions.js';

export const NOTICE_MS = { banner: 4800, progress: 3000, reward: 2200, news: 3200, feed: 2600 };
const MOST = { banner: 1, reward: 1, news: 2, feed: 3 };

// A unit type's name as players know it, in capitals; never its type name with the underscores showing, nor what a mod's
// build list adds to it (Age of Legends's "Victory II [Standard TIE Loadout]").
export function displayName(type, fallback = 'HOSTILE') {
  if (!type) return fallback;
  return (sfCraftName(type) || type.str?.('SF_Name') || db.t(type.str?.('Text_ID')) || String(type.name || fallback).replace(/_/g, ' ')).replace(/(\S)\s*\[[^\]]*\]\s*$/, '$1').toUpperCase();
}

// A countdown as the HUD writes it: whole seconds, rounded up ("1 SECOND", "12 SECONDS").
export function seconds(t) {
  const n = Math.max(0, Math.ceil(t - 1e-6));
  return `${n} SECOND${n === 1 ? '' : 'S'}`;
}

export class SfNotices {
  constructor(now = () => performance.now()) {
    this.now = now;
    this.lists = { banner: [], reward: [], news: [], feed: [] };
    this.waiting = null; // a progress banner kept until the one showing is done
  }

  // Newest first; a place keeps only its newest few. `what`: { title, subtitle } for a banner, { text } elsewhere.
  show(place, what, ms = NOTICE_MS[place]) {
    const at = this.now();
    // (orders that cut a progress banner short: it comes back after them, unless it was nearly done)
    if (place === 'banner' && !what.progress) this.waiting = this.lists.banner.find(n => n.progress && n.until - at > NOTICE_MS.progress / 2) || this.waiting;
    this.lists[place] = [{ ...what, at, until: at + ms }, ...this.lists[place]].slice(0, MOST[place]);
  }

  // A banner on how the raid goes (`what.progress`: 'good' or 'bad'). It never takes the place of orders: it waits for them
  // to go, and is dropped when a new phase says it better (newOrders).
  progress(what) {
    if (this.live('banner').some(n => !n.progress)) this.waiting = what;
    else this.show('banner', what, NOTICE_MS.progress);
  }

  newOrders(what) {
    this.show('banner', what);
    this.waiting = null;
  }

  live(place) {
    const at = this.now();
    if (place === 'banner' && this.waiting && !this.lists.banner.some(n => n.until > at)) {
      const what = this.waiting;
      this.waiting = null;
      this.show('banner', what, NOTICE_MS.progress);
    }
    return (this.lists[place] = this.lists[place].filter(n => n.until > at));
  }
}
