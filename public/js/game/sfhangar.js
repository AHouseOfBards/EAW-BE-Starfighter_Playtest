// The Hangar: where a pilot picks the squadron to launch in, at the start and after being shot down. Styled after the
// screens of our own (sfscreen.js). Mouse, keyboard (arrows, WASD, 1-9, Enter) and controller (D-pad or left stick,
// A or Start).

import { ALT_FIRE, altFireOf } from './sfaltfire.js';
import { keyName, keysOf, pressed } from './keybinds.js';
import { padMenuOpen } from './menupad.js';
import { activePad } from './padcursor.js';
import { fleetForFaction, rosterForFaction } from './sfmode.js';
import { craftPace, starfighterProfileForType } from './sfdefs.js';
import { db } from '../gamedata.js';
import { SF_SOURCES, sfSideLabel, sfSource } from './sffactions.js';
import { iconUrlLarge } from '../icons.js';
import { seconds } from './sfnotices.js';
import { heroAbilityNames } from './sfheroabilities.js';
import { esc, screenStyle } from './sfscreen.js';

const STYLE_ID = 'sbf-eaw-hangar-styles';
const STICK_DEADZONE = 0.45;
const STICK_REPEAT_SEC = 0.22;

const HANGAR_CSS = `
#sbf-hangar-picker .hg{--f:rgba(15,14,9,.96);width:calc(128 * var(--u));max-height:calc(102 * var(--u));display:flex;flex-direction:column;gap:calc(1.6 * var(--u));padding:calc(2 * var(--u)) calc(2.4 * var(--u))}
#sbf-hangar-picker .hg-side{margin-top:calc(.7 * var(--u));color:var(--dim)}
#sbf-hangar-picker .hg-points{text-align:right;white-space:nowrap}#sbf-hangar-picker .hg-points b{font-weight:400;font-size:calc(2.3 * var(--u));color:var(--lit)}
#sbf-hangar-picker .hg-well{min-height:0;overflow:hidden auto;scrollbar-width:thin;scrollbar-color:var(--gold) #26231a}
#sbf-hangar-picker .hg-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:calc(1.2 * var(--u))}
#sbf-hangar-picker .hg-tile{--c:calc(.9 * var(--u));--f:#1b1912;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:calc(.6 * var(--u));padding:calc(.9 * var(--u)) calc(1 * var(--u)) calc(1.1 * var(--u))}
#sbf-hangar-picker .hg-tile:hover{--f:#2a2616}
#sbf-hangar-picker .hg-tile.on{background:var(--lit);--f:#43370f;color:var(--lit)}
#sbf-hangar-picker .hg-tile.locked>*{opacity:.55}
#sbf-hangar-picker .hg-top{align-self:stretch;display:flex;justify-content:space-between;padding-left:calc(.6 * var(--u));font-size:calc(1.7 * var(--u));line-height:1.2;color:var(--dim);white-space:nowrap}
#sbf-hangar-picker .hg-top .ready{color:#9fd68a}
#sbf-hangar-picker .hg-pic{height:calc(13 * var(--u));aspect-ratio:1;max-width:100%;display:flex;flex-direction:column;align-items:center;justify-content:center}
#sbf-hangar-picker .hg-pic img{display:block;width:100%;height:100%;object-fit:contain}
#sbf-hangar-picker .hg-pic b{font-size:calc(3 * var(--u));font-weight:400}
#sbf-hangar-picker .hg-name{max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:calc(1.85 * var(--u));line-height:1.2}
#sbf-hangar-picker .hg-name.long{font-size:calc(1.6 * var(--u));letter-spacing:0}
#sbf-hangar-picker .hg-foot{display:flex;align-items:center;gap:calc(2.4 * var(--u));min-height:calc(13.5 * var(--u));padding-top:calc(1.4 * var(--u));border-top:1px solid #3a3420}
#sbf-hangar-picker .hg-brief{flex:1;min-width:0}#sbf-hangar-picker .hg-brief>div+div{margin-top:calc(.7 * var(--u))}
#sbf-hangar-picker .hg-brief h2{display:inline;margin-right:calc(1.2 * var(--u))}
#sbf-hangar-picker .hg-stats{flex:none;width:calc(27 * var(--u));display:grid;grid-template-columns:auto 1fr;gap:calc(.9 * var(--u)) calc(1.2 * var(--u));align-items:center;font-size:calc(1.75 * var(--u));color:var(--dim)}
#sbf-hangar-picker .hg-stats i{display:block;height:calc(.7 * var(--u));background:#3a3420}#sbf-hangar-picker .hg-stats i b{display:block;height:100%;background:var(--gold)}
#sbf-hangar-picker .hg-go{flex:none;width:calc(37 * var(--u));height:calc(7 * var(--u));font-size:calc(2 * var(--u))}
#sbf-hangar-picker .hg-go.on:hover{--f:#f0cd62}
#sbf-hangar-picker .hg-go:disabled{visibility:inherit;cursor:default;--f:#1b1912;color:var(--dim)}
#sbf-hangar-picker .hg-keys{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:calc(.6 * var(--u)) calc(2 * var(--u));font-size:calc(1.75 * var(--u));color:var(--dim)}
body.sf-hangar-up #messages { z-index: 53; }
body:has(#sf-pause) #sbf-hangar-picker .hg{visibility:hidden}
@media (max-width: 640px) {
  #sbf-hangar-picker{--u:min(100vh / 108,100vw / 66)}
  #sbf-hangar-picker .hg{width:calc(63 * var(--u))}
  #sbf-hangar-picker .hg-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
  #sbf-hangar-picker .hg-foot{flex-direction:column;align-items:stretch}
  #sbf-hangar-picker :is(.hg-stats,.hg-go){width:100%}
}
`;

function ensureStyles() {
  if (typeof document === 'undefined') return;
  screenStyle();
  let style = document.getElementById(STYLE_ID);
  if (!style) {
    style = document.createElement('style');
    style.id = STYLE_ID;
    document.head.appendChild(style);
  }
  style.textContent = HANGAR_CSS;
}

function factionTheme(factionName) {
  const k = String(factionName || '').toUpperCase();
  if (k.includes('EMPIRE')) {
    return { label: 'Galactic Empire', accent: '#7bc6f7', monogram: 'IMP' };
  }
  if (k.includes('UNDERWORLD') || k.includes('CONSORTIUM') || k.includes('ZANN') || k.includes('PIRATE')) {
    return { label: 'Zann Consortium', accent: '#f6d872', monogram: 'ZAN' };
  }
  return { label: 'Rebel Alliance', accent: '#e88b72', monogram: 'REB' };
}

// The short name on a craft's stand-in picture, by faction table row.
const MONOGRAM = {
  REBELLION: 'REB', EMPIRE: 'IMP', ZANN: 'ZAN', REPUBLIC: 'REP', CIS: 'CIS', HUTTS: 'HUT', NEWREPUBLIC: 'NR',
  ERIADU: 'ERI', MALDROOD: 'MAL', UNSC: 'UNSC', COVENANT: 'COV', PENTASTAR: 'PEN', ZSINJ: 'ZSJ', CSA: 'CSA', EOTH: 'EOTH', MANDALORIANS: 'MND', BLACK_SUN: 'BS',
  VONG: 'YV'
};
// A faction's own colour (its Color in the game's data), lightened to read on the Hangar's dark tiles. Null if none.
function factionAccent(factionName) {
  const c = String(db.faction?.(factionName)?.str('Color') || '')
    .split(',')
    .slice(0, 3)
    .map(Number);
  if (c.length < 3 || c.some(v => !Number.isFinite(v))) return null;
  return '#' + c.map(v => Math.round(v + (255 - v) * 0.45).toString(16).padStart(2, '0')).join('');
}

function roleLabel(entry) {
  const r = String(entry.role || '').toUpperCase();
  if (entry.hero || r.includes('HERO')) return 'Hero Squadron';
  const elite = entry.elite ? 'Elite ' : '';
  if (r.includes('BOMBER')) return elite + 'Bomber';
  if (r.includes('INTERCEPTOR')) return elite + 'Interceptor';
  if (r.includes('HEAVY')) return elite + 'Heavy Fighter';
  return elite + 'Starfighter';
}

// The colour the Hangar shows a side in: the base game's three their own, a mod's sides their faction's.
export function hangarAccent(factionName) {
  const identity = fleetForFaction(factionName)?.identity,
    own = identity && !['REBELLION', 'EMPIRE', 'ZANN'].includes(identity) ? factionAccent(factionName) : null;
  return own || factionTheme(factionName).accent;
}

function resolveShipMeta(entry) {
  let t = null;
  let memberType = null;
  let url = '',
    light = 0;
  try {
    t = db.type(entry.key);
    const sqMembers = t?.list?.('Squadron_Units');
    if (sqMembers && sqMembers.length) {
      memberType = db.type(sqMembers[0]) || null;
    }
    const iconName = t?.str?.('Icon_Name') || memberType?.str?.('Icon_Name') || '';
    // (a mod can name an icon it has not got, or one of the pilot: the source's table gives the craft's)
    const stand = SF_SOURCES[sfSource()]?.icons?.[iconName.trim().toUpperCase()] || iconName;
    light = SF_SOURCES[sfSource()]?.iconLight?.[iconName.trim().toUpperCase()] || 0; // (a picture too dark to make out)
    url = stand ? iconUrlLarge(stand) : '';
  } catch {}

  let prof = null;
  try {
    prof = starfighterProfileForType(t || memberType || entry.key);
  } catch {
    prof = { speedScale: 1.2, damp: 0.25, canTorp: true, torpMax: 6, hasAutoTurret: false };
  }

  // (its real top speed: the bombers' from 3, the fighters' from 4)
  const speedPips = Math.max(1, Math.min(5, Math.round((craftPace(prof) - 3.3) / 0.9) + 1));

  // (hull and shield as they are in the battle: the game's own figures are not what these craft fly with, and a mod's can be
  // a tenth of them)
  const hullRaw = (prof?.sfHull || 0) + (prof?.sfShield || 0);
  let hullPips;
  if (hullRaw > 0) {
    hullPips = hullRaw >= 260 ? 5 : hullRaw >= 170 ? 4 : hullRaw >= 110 ? 3 : hullRaw >= 65 ? 2 : 1;
  } else {
    hullPips = entry.hero ? 5 : (prof?.damp ?? 0.25) >= 0.34 ? 4 : (prof?.damp ?? 0.25) >= 0.24 ? 3 : 2;
  }

  // (what its alternate fire is: its torpedoes or missiles, or its guns: sfaltfire.js)
  const alt = altFireOf(memberType || t),
    torpMax = alt ? 0 : prof?.torpMax || 6;
  const torpPips = torpMax <= 0 ? 0 : torpMax <= 4 ? 2 : torpMax <= 8 ? 3 : torpMax <= 14 ? 4 : 5;

  return { t, url, light, prof, speedPips, hullPips, torpPips, torpMax, alt };
}

// A roster craft's own picture ('' for none).
export const craftPicture = entry => resolveShipMeta(entry).url;

const bar = (label, pips) => `<span>${label}</span><i><b style="width:${Math.max(0, Math.min(100, pips * 20))}%"></b></i>`;

function renderPortrait(url, entry, theme, light = 0) {
  if (url) return `<div class="hg-pic"><img src="${url}"${light ? ` style="filter:brightness(${light})"` : ''} alt="" draggable="false"></div>`;
  const initials = entry.name
    .replace(/[^A-Za-z0-9 ]/g, '')
    .split(/\s+/)
    .slice(0, 2)
    .map(w => w[0] || '')
    .join('')
    .toUpperCase() || theme.monogram;
  return `<div class="hg-pic"><b style="color:${theme.accent}">${initials}</b><span class="dim">${theme.monogram}</span></div>`;
}

// What shows behind the Hangar: the battle, dimmed; or (the first time a pilot goes in) nothing of it.
const HANGAR_DIM = 'radial-gradient(ellipse at center, rgba(10,9,5,0.62) 0%, rgba(3,3,2,0.86) 100%)',
  HANGAR_COVER = 'radial-gradient(ellipse at center, rgb(16,14,9) 0%, rgb(3,3,2) 100%)';

// The keys the Hangar has for itself. Of the chat keys, one that is among them (Enter) launches here.
const OWN_KEYS = new Set(['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'KeyD', 'KeyA', 'KeyS', 'KeyW', 'Enter', 'Space', 'Escape', ...'123456789'].map(k => (/^\d$/.test(k) ? 'Digit' + k : k)));
const chatKeys = () => keysOf('INITIATE_CHAT').filter(k => !OWN_KEYS.has(k)).map(k => (k === 'NumpadEnter' ? 'Num Enter' : keyName(k)));

// (a countdown in a menu's small letters)
const wait = t => seconds(t).toLowerCase();

export class HangarPicker {
  constructor(onLaunch) {
    this.onLaunch = onLaunch;
    this.visible = false;
    this.selectedIdx = 0;
    this.roster = [];
    this.factionName = '';
    this.lastState = null;
    this.padPrev = {};
    this._stickDir = '0,0';
    this._stickNextTime = 0;
    this._lastRenderKey = '';

    if (typeof document !== 'undefined') {
      ensureStyles();
      this.el = document.createElement('div');
      this.el.id = 'sbf-hangar-picker';
      this.el.className = 'sf-screen';
      this.el.style.cssText = [
        'position:fixed',
        'inset:0',
        'z-index:52', // (over the flight display, under the menu and the chat box)
        'display:none',
        'align-items:center',
        'justify-content:center',
        'background:' + HANGAR_DIM
      ].join(';');
      document.body.appendChild(this.el);

      this._onKey = e => {
        // (a menu over the Hangar has the keys)
        if (!this.visible || !this.roster.length || window.game?.menus?.open || padMenuOpen()) return;
        // (nor keys typed into a text field: the multiplayer chat)
        if (e.target?.closest?.('input, textarea, select, [contenteditable]')) return;
        if (e.code === 'ArrowRight' || e.code === 'KeyD') {
          this._moveSelection(1, 0);
          e.preventDefault();
        } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
          this._moveSelection(-1, 0);
          e.preventDefault();
        } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
          this._moveSelection(0, 1);
          e.preventDefault();
        } else if (e.code === 'ArrowUp' || e.code === 'KeyW') {
          this._moveSelection(0, -1);
          e.preventDefault();
        } else if (this.sides && (e.code === 'KeyQ' || e.code === 'KeyE')) {
          this._moveSide(e.code === 'KeyQ' ? -1 : 1);
          e.preventDefault();
        } else if (e.code === 'Enter' || e.code === 'Space') {
          this.tryLaunch(this.selectedIdx);
          e.preventDefault();
        } else if (e.code.startsWith('Digit')) {
          const n = parseInt(e.code.slice(5), 10) - 1;
          if (n >= 0 && n < this.roster.length) {
            this.selectedIdx = n;
            this.render();
            this.tryLaunch(n);
            e.preventDefault();
          }
        } else if (window.game?.sfNet && !OWN_KEYS.has(e.code) && pressed(e, 'INITIATE_CHAT')) {
          window.game.openChat();
          e.preventDefault();
        }
      };
      window.addEventListener('keydown', this._onKey);
    }
  }

  _getCols() {
    const len = this.roster.length;
    if (len <= 1) return 1;
    if (this.el) {
      const grid = this.el.querySelector('.hg-grid');
      if (grid && typeof getComputedStyle === 'function') {
        const tpl = getComputedStyle(grid).gridTemplateColumns || '';
        const count = tpl.trim().split(/\s+/).filter(Boolean).length;
        if (count >= 1) return Math.min(count, len);
      }
    }
    const narrow = typeof window !== 'undefined' && window.innerWidth <= 640;
    return Math.min(narrow ? 2 : 4, len);
  }

  _moveSelection(dx, dy) {
    const len = this.roster.length;
    if (!len) return false;
    const prev = this.selectedIdx;
    // (from nothing picked, the first move lands on the first card)
    if (this.selectedIdx < 0) this.selectedIdx = 0;
    else if (dx !== 0) {
      this.selectedIdx = (this.selectedIdx + dx + len) % len;
    } else if (dy !== 0) {
      const cols = this._getCols();
      const lastRow = Math.floor((len - 1) / cols);
      if (lastRow > 0) {
        const curRow = Math.floor(this.selectedIdx / cols);
        const col = this.selectedIdx % cols;
        if (dy > 0) {
          if (this.selectedIdx + cols < len) {
            this.selectedIdx += cols;
          } else if (curRow < lastRow) {
            this.selectedIdx = len - 1;
          } else {
            this.selectedIdx = Math.min(col, len - 1);
          }
        } else {
          if (this.selectedIdx - cols >= 0) {
            this.selectedIdx -= cols;
          } else {
            const target = lastRow * cols + col;
            this.selectedIdx = target < len ? target : len - 1;
          }
        }
      }
    }
    if (this.selectedIdx !== prev) {
      this.render();
      if (this.el) {
        const tile = this.el.querySelector(`[data-sf-idx="${this.selectedIdx}"]`);
        tile?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      }
      return true;
    }
    return false;
  }

  // Free Flight: another side's craft, `by` tabs along.
  _moveSide(by, to = null) {
    const n = this.sides.length,
      at = to ?? (this.sides.indexOf(this.factionName) + by + n) % n;
    if (this.sides[at] === this.factionName) return;
    this.factionName = this.sides[at];
    this.roster = rosterForFaction(this.factionName);
    this.selectedIdx = -1;
    this.render();
  }

  // `cover`: the battle behind is hidden (a pilot's first look at it is their own jump in). In Free Flight the Hangar has a
  // tab for each side (hudState.factions), and craft `last` is picked out.
  show(factionName, hudState, cover = false, last = null) {
    this.sides = hudState?.factions || null;
    this.factionName = factionName || '';
    this.roster = rosterForFaction(factionName);
    this.lastState = hudState || {};
    this._lastRenderKey = '';
    this._stickDir = '0,0';
    this._stickNextTime = 0;
    // (the Hangar opens with nothing picked: the pilot chooses, and nothing launches until they do; a pick already held
    // for the battle's start shows as picked)
    this.selectedIdx = this.roster.findIndex(r => r.key === ((this.sides && last) || hudState?.queuedShip));
    this.visible = true;
    if (this.el) {
      this.el.style.display = 'flex';
      document.body.classList.add('sf-hangar-up');
      this.el.style.background = cover ? HANGAR_COVER : HANGAR_DIM;
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock?.();
        } catch {}
      }
    }
    this.render();
  }

  hide() {
    this.visible = false;
    if (this.el) this.el.style.display = 'none';
    if (typeof document !== 'undefined') document.body.classList.remove('sf-hangar-up');
  }

  update(hudState) {
    if (!this.visible) return;
    this.lastState = hudState || this.lastState;
    this.pollGamepad();
    this.render();
  }

  pollGamepad() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads || !this.roster.length) return;
    const pad = activePad();
    if (!pad) return;

    const btns = pad.buttons || [];
    const down = i => !!(btns[i] && (btns[i].pressed || btns[i].value > 0.4));
    const just = i => down(i) && !this.padPrev[i];
    // A menu over the Hangar has the controller.
    if (padMenuOpen()) {
      for (const i of [0, 1, 3, 6, 7, 8, 9, 12, 13, 14, 15]) this.padPrev[i] = true;
      return;
    }

    if (just(15)) this._moveSelection(1, 0);
    if (just(14)) this._moveSelection(-1, 0);
    if (just(13)) this._moveSelection(0, 1);
    if (just(12)) this._moveSelection(0, -1);

    const axes = pad.axes || [];
    const ax = axes[0] || 0;
    const ay = axes[1] || 0;
    let sx = ax > STICK_DEADZONE ? 1 : ax < -STICK_DEADZONE ? -1 : 0;
    let sy = ay > STICK_DEADZONE ? 1 : ay < -STICK_DEADZONE ? -1 : 0;
    if (sx !== 0 && sy !== 0) {
      if (Math.abs(ax) >= Math.abs(ay)) sy = 0;
      else sx = 0;
    }

    const now = (typeof performance !== 'undefined' ? performance.now() : Date.now()) / 1000;
    if (sx === 0 && sy === 0) {
      this._stickDir = '0,0';
      this._stickNextTime = 0;
    } else {
      const dirKey = `${sx},${sy}`;
      if (dirKey !== this._stickDir || now >= this._stickNextTime) {
        this._moveSelection(sx, sy);
        this._stickDir = dirKey;
        this._stickNextTime = now + STICK_REPEAT_SEC;
      }
    }

    // LB + Menu opens the menu, as in flight; A or Menu alone launches
    if (down(4) && just(9)) window.game?.toggleMenu?.();
    else if (just(0) || just(9)) this.tryLaunch(this.selectedIdx);
    // (Y opens the chat box of a network battle, B shuts it)
    const box = window.game?.chatDlg;
    if (window.game?.sfNet && just(3)) window.game.openChat();
    else if (box && just(1)) box.edit('IDC_IME_EDITBOX')?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    if (this.sides && just(6)) this._moveSide(-1);
    else if (this.sides && just(7)) this._moveSide(1);
    for (const i of [0, 1, 3, 6, 7, 8, 9, 12, 13, 14, 15]) this.padPrev[i] = down(i);
  }

  canLaunch(entry) {
    const st = this.lastState || {};
    if (this.sides) return { ok: true, reason: 'Launch Squadron' };
    if ((st.respawnTimer || 0) > 0.05) return { ok: false, reason: `Launch in ${wait(st.respawnTimer)}` };
    // Elite and Hero craft both cost Battle Points; only Heroes have a team limit and cooldown.
    if (entry.bp > 0 && (st.bp || 0) < entry.bp) return { ok: false, reason: `Needs ${entry.bp} BP` };
    if (entry.hero) {
      if (st.heroActive) return { ok: false, reason: 'Hero Active' };
      if ((st.heroCooldown || 0) > 0.5) return { ok: false, reason: `Cooldown: ${wait(st.heroCooldown)}` };
    }
    // Before the battle goes live the pick is held, and every pilot jumps in together when the timer runs out.
    if ((st.preMatchTimer || 0) > 0.05)
      return { ok: true, reason: entry.key !== st.queuedShip ? 'Select for Launch' : st.preMatchWait ? 'Ready' : `Ready, launch in ${wait(st.preMatchTimer)}` };
    return { ok: true, reason: 'Launch Squadron' };
  }

  tryLaunch(idx) {
    const entry = this.roster[idx];
    if (!entry) return;
    const check = this.canLaunch(entry);
    if (!check.ok) return;
    this.onLaunch?.(entry.key);
  }

  render() {
    if (!this.el) return;
    const st = this.lastState || {};
    const bp = Math.floor(st.bp || 0);
    const respawnSec = (st.respawnTimer || 0) > 0.05 ? Math.ceil(st.respawnTimer) : 0;
    const preMatchSec = (st.preMatchTimer || 0) > 0.05 ? Math.ceil(st.preMatchTimer) : 0;
    const heroCdSec = (st.heroCooldown || 0) > 0.5 ? Math.ceil(st.heroCooldown) : 0;
    // (the roster's details are looked up again only when it changes, or twice a second while an icon is still loading)
    const now = performance.now();
    if (this._metasFor !== this.roster || (this._metasMissing && now > this._metasAt + 500)) {
      this._metas = this.roster.map(r => resolveShipMeta(r));
      this._metasFor = this.roster;
      this._metasAt = now;
      this._metasMissing = this._metas.some(m => !m.url);
    }
    const metas = this._metas;
    const iconFlags = metas.map(m => (m.url ? '1' : '0')).join('');
    const renderKey = `${this.factionName}|${st.kind || ''}|${this.selectedIdx}|${st.queuedShip || ''}|${bp}|${respawnSec}|${preMatchSec}|${st.preMatchWait || 0}|${heroCdSec}|${st.heroActive ? 1 : 0}|${this.roster.length}|${iconFlags}|${window.game?.sfNet ? 1 : 0}`;
    if (renderKey === this._lastRenderKey) return;
    this._lastRenderKey = renderKey;

    // (the name from the faction table: a mod's REBEL may be the Confederacy)
    const theme = { ...factionTheme(this.factionName), accent: hangarAccent(this.factionName) },
      identity = fleetForFaction(this.factionName)?.identity;
    theme.label = (fleetForFaction(this.factionName)?.label || theme.label);
    // (a mod's sides have their own short name)
    theme.monogram = MONOGRAM[identity] || theme.monogram;

    const tilesHtml = this.roster
      .map((r, i) => {
        const meta = metas[i],
          tier = r.hero ? 'Hero' : r.elite ? 'Elite' : '',
          short = !this.sides && r.bp > bp;
        const cost = this.sides ? tier : r.bp > 0 ? `${r.bp} BP · ${tier}` : 'Free';
        return `<div class="pl hg-tile${i === this.selectedIdx ? ' on' : ''}${r.bp > 0 && !this.canLaunch(r).ok ? ' locked' : ''}" data-sf-idx="${i}">
          <div class="hg-top">${preMatchSec > 0 && r.key === st.queuedShip ? '<span class="ready">Ready</span>' : `<span>${i + 1}</span>`}<span style="color:${short ? '#f2643f' : r.hero ? '#ffd968' : r.elite ? '#7fe0ff' : 'inherit'}">${cost}</span></div>
          ${renderPortrait(meta.url, r, theme, meta.light)}
          <div class="hg-name${r.name.length > 21 ? ' long' : ''}">${esc(r.name)}</div>
        </div>`;
      })
      .join('');

    const cur = this.roster[this.selectedIdx];
    const curMeta = cur ? metas[this.selectedIdx] : null;
    const curCheck = cur ? this.canLaunch(cur) : { ok: false, reason: 'Select a squadron' };
    const isMsl = curMeta?.prof?.ordnanceKind === 'missile';
    const abilities = cur?.hero ? heroAbilityNames(cur.key) : [];
    const facts = cur && [
      curMeta.torpMax > 0 ? `${curMeta.torpMax} ${isMsl ? 'missiles' : 'torpedoes'}` : `Alternate fire: ${ALT_FIRE[curMeta.alt].label.toLowerCase()}`,
      curMeta.prof?.hasAutoTurret && 'Auto-turret',
      abilities.length && `Ability: ${esc(abilities.join(', '))}`
    ];

    const footHtml = cur
      ? `<div class="hg-brief">
          <div><h2>${esc(cur.name)}</h2><span class="dim">${roleLabel(cur)}</span></div>
          <div>${esc(cur.desc)}</div>
          <div class="dim">${facts.filter(Boolean).join(' · ')}</div>
        </div>
        <div class="hg-stats">${bar('Speed', curMeta.speedPips)}${bar('Hull', curMeta.hullPips)}${curMeta.alt ? '' : bar(isMsl ? 'Missiles' : 'Torpedoes', curMeta.torpPips)}</div>`
      : '<span class="sp"></span>';
    const status = preMatchSec > 0 && (st.preMatchWait ? `Waiting for ${st.preMatchWait} pilot${st.preMatchWait === 1 ? '' : 's'}` : `Battle starts in ${wait(preMatchSec)}`);

    const was = this.el.querySelector('.hg-well')?.scrollTop || 0;
    this.el.innerHTML = `<div class="pl hg">
      <div class="row">
        <div><h1>Hangar</h1>${this.sides ? '' : `<div class="hg-side">${esc(theme.label)}</div>`}</div>
        <span class="sp"></span>
        ${this.sides ? '' : `<div class="hg-points"><b>Battle Points: ${bp.toLocaleString()}</b>${status ? `<div>${status}</div>` : ''}</div>`}
      </div>
      ${this.sides ? `<div class="set">${this.sides.map((f, i) => `<button class="pl sfb${f === this.factionName ? ' on' : ''}" data-sf-side="${i}" style="--line:${hangarAccent(f)}"><span>${esc(sfSideLabel(f, this.sides, fleetForFaction(f).label))}</span></button>`).join('')}</div>` : ''}
      <div class="hg-well"><div class="hg-grid">${tilesHtml}</div></div>
      <div class="hg-foot">
        ${footHtml}
        <button class="pl sfb hg-go${curCheck.ok ? ' on' : ''}" data-sf-launch="1"${curCheck.ok ? '' : ' disabled'}><span>${curCheck.reason}</span></button>
      </div>
      <div class="hg-keys">
        <span>Arrows / D-pad: Select</span>
        ${this.sides ? '<span>Q, E / Triggers: Faction</span>' : ''}
        <span>Enter / A: Launch</span>
        <span>1-${Math.min(9, this.roster.length)}: Quick launch</span>
        ${window.game?.sfNet ? `<button class="pl sfb" data-sf-chat><span>Chat: ${esc([...chatKeys(), 'Y'].join(' / '))}</span></button>` : ''}
      </div>
    </div>`;
    this.el.querySelector('.hg-well').scrollTop = was;

    // (on press: the Hangar is rebuilt as its clock counts, which would lose a click between press and release)
    this.el.querySelectorAll('[data-sf-idx]').forEach(tile => {
      tile.onpointerdown = e => {
        if (e.button !== 0) return;
        const idx = parseInt(tile.getAttribute('data-sf-idx'), 10);
        if (this.selectedIdx === idx) this.tryLaunch(idx);
        else {
          this.selectedIdx = idx;
          this.render();
        }
      };
    });
    this.el.querySelectorAll('[data-sf-side]').forEach(tab => {
      tab.onpointerdown = e => {
        if (e.button === 0) this._moveSide(0, +tab.getAttribute('data-sf-side'));
      };
    });
    const chat = this.el.querySelector('[data-sf-chat]');
    if (chat) {
      chat.onpointerdown = e => {
        if (e.button === 0) window.game.openChat();
      };
      chat.onmousedown = e => e.preventDefault(); // (the box keeps the keys)
    }
    const btn = this.el.querySelector('[data-sf-launch]');
    if (btn)
      btn.onpointerdown = e => {
        if (e.button === 0) this.tryLaunch(this.selectedIdx);
      };
  }

  destroy() {
    this.hide();
    if (this._onKey) window.removeEventListener('keydown', this._onKey);
    if (this.el?.parentNode) this.el.parentNode.removeChild(this.el);
  }
}
