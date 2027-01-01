// Hosting a Starfighter battle from its set-up screen (sfsetup.js). The game is open from the moment the screen is, so the join
// code works at once: a pilot who uses it early waits, and is let into the battle as it starts (sfnethost.js hello), like
// everyone after. It is on the game list only once the battle runs.
import { NetSession, cleanName, newGameId } from '../net.js';
import { shareDynamicMap } from './dynamicmap.js';
import { contentNow } from '../content.js';
import { listingContent, listLocalPref } from './lobbycontent.js';
import { helloRefusal } from './mathcheck.js';
import { hostBefore } from './sfloadguard.js';
import { dataFingerprint, inviteLink, storeName, storedName } from './multiplayer.js';

// The host's own row and the battle's, as a joining page needs them, from the set-up as it is played alone.
export function hostBattle(setup, name, seed) {
  return {
    ...setup,
    type: setup.starfighterMode,
    seed,
    spaceWorker: false,
    players: setup.players.map(p => (p.human ? { ...p, peer: 0, name } : p))
  };
}

// `launch`: main.js relaunch, `version`: this build. `say(text)`: a line for the host, set by the screen.
export class HostGame {
  constructor({ version, launch, kind = 'internet' }) {
    Object.assign(this, { version, launch, kind, id: newGameId(), data: dataFingerprint(), say: () => {} });
    this.name = storedName() || 'Player' + (1000 + Math.floor(Math.random() * 9000));
    // (a battle that did not load has its name and password again)
    ({ title: this.title = '', password: this.password = '' } = hostBefore());
    this.link = inviteLink(this.id, kind) + '&sf';
  }

  // Opens the game to those with the code. Resolves to whether it is open.
  open() {
    return (this.opening ||= this.connect().finally(() => (this.opening = null)));
  }

  async connect() {
    if (this.net) return true;
    const net = new NetSession();
    this.offs = [
      // (one with the right version waits past the time a stranger has; behind a password nobody is let in before it is set)
      net.on('message', (from, m) => {
        if (m?.k !== 'hello' || this.password) return;
        const why = helloRefusal(m, this.data, this.version);
        if (!why) return net.admit(from);
        net.send(from, { k: 'refuse', why });
        setTimeout(() => net.kick(from), 300);
      }),
      net.on('closed', () => {
        if (this.net === net) this.drop();
        this.say('Connection lost');
      })
    ];
    try {
      await net.connect(this.id, { host: true, name: this.name, gated: true });
    } catch {
      net.close();
      this.say('No connection to the lobby');
      return false;
    }
    if (this.shut) return net.close(), false;
    this.net = net;
    this.say('');
    return true;
  }

  drop() {
    for (const off of this.offs || []) off();
    this.offs = this.net = null;
  }

  // Back to the menu without a battle.
  close() {
    const net = this.net;
    this.shut = true;
    this.drop();
    net?.close();
  }

  // Starts the battle of `setup` (sfsetup.js setupBattle). Resolves to false, with the reason said, when it could not.
  async start(setup) {
    this.name = cleanName(this.name.trim(), 'Player').slice(0, 24);
    storeName(this.name);
    this.say('Starting');
    if (!(await this.open())) return false;
    const net = this.net,
      battle = hostBattle(setup, this.name, crypto.getRandomValues(new Uint32Array(1))[0]);
    try {
      await net.protect(this.id, this.password);
      await shareDynamicMap(battle);
    } catch (e) {
      this.say(e.message);
      return false;
    }
    if (this.net !== net) return false;
    this.drop();
    const listing =
      this.kind === 'lan'
        ? null
        : {
            name: (this.title.trim() || `${this.name}'s battle`).slice(0, 48),
            host: this.name,
            map: battle.mapFile,
            mode: battle.starfighterMode,
            locked: net.locked,
            players: 1,
            slots: 2,
            version: this.version,
            mod: this.data,
            content: listingContent(contentNow(), { listLocal: listLocalPref() }),
            ai: battle.players.find(p => !p.human)?.difficulty || 'medium'
          };
    this.launch({ ...battle, sfNet: { role: 'host', session: net, me: net.id, name: this.name, version: this.version, data: this.data, relaunch: this.launch, listing, title: this.title, password: this.password } });
    return true;
  }
}
