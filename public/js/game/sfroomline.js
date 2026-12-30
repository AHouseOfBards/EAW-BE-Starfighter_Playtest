// The room of a hosted battle that runs on a thread of its own (sfbattlelink.js, sfbattleworker.js). The connections to
// the other pilots stay with the host's page. RoomRelay, on the page, hands their messages to the thread and sends what
// the thread has for them; RoomSession, on the thread, is the part of a NetSession (net.js) that SfNet's host uses.
import { letsIn } from './sfnethost.js';
import { toB64 } from './sfnetwire.js';
import { BOLTS_BYTES } from './sffarbolts.js';
import { PortSession } from './sfport.js';

// The same news as a message, for a pilot whose link cannot take bytes.
const textOf = bytes => ({ k: bytes[0] === BOLTS_BYTES ? 'sf-fb' : 'sf-s', B: toB64(bytes) });

export class RoomRelay {
  constructor(port, cfg) {
    const room = (this.room = cfg.session);
    this.port = port;
    // (a pilot whose direct link fails carries on over the relay, and is offered a direct one again: net.js)
    room.watchHost = true;
    for (const link of room.links.values()) if (!link.pc) link.retryLater?.();
    this.offs = [
      room.on('message', (from, m) => {
        // (whether they may come in at all is asked here, where the room's password is)
        if (m?.k !== 'hello' || letsIn(room, cfg, from, m)) port.postMessage({ on: 'message', a: [from, m] });
      }),
      room.on('join', (peer, name) => {
        this.tellLink(peer);
        port.postMessage({ on: 'join', a: [peer, name] });
      }),
      room.on('leave', peer => port.postMessage({ on: 'leave', a: [peer] })),
      room.on('link', peer => this.tellLink(peer))
    ];
    for (const peer of room.links.keys()) this.tellLink(peer);
    // (the pilots here now: those who left while the page was loading are not among them)
    port.postMessage({ on: 'open' });
    port.onmessage = e => this.pass(e.data);
  }

  tellLink(peer) {
    this.port.postMessage({ on: 'link', a: [peer, this.room.linkMode(peer)] });
  }

  pass({ to, m, bytes, fast, call, a }) {
    const { room } = this;
    if (call) room[call](...a);
    else if (bytes) room.sendBytes(to, bytes, () => textOf(bytes));
    else if (fast) room.sendFast(to, m);
    else room.send(to, m);
  }

  close() {
    for (const off of this.offs) off();
    this.port.onmessage = null;
    this.port.close();
  }
}

export class RoomSession extends PortSession {
  constructor(port, id) {
    super(port, id);
    this.links = new Map(); // peer -> { mode }, as the page last told it (pc: the page sees to its direct link)
    this.opened = new Promise(done => (this.open = done));
    port.onmessage = ({ data: { on, a = [] } }) => {
      if (on === 'open') return this.open();
      if (on === 'link') return void this.links.set(a[0], { mode: a[1], pc: true });
      if (on === 'leave') this.links.delete(a[0]);
      this.tell(on, ...a);
    };
  }

  send(to, m) {
    this.port.postMessage({ to, m });
  }

  sendFast(to, m) {
    this.port.postMessage({ to, m, fast: true });
  }

  sendBytes(to, bytes) {
    const own = bytes.byteLength === bytes.buffer.byteLength ? bytes : bytes.slice();
    this.port.postMessage({ to, bytes: own }, [own.buffer]);
  }

  linkMode(peer) {
    return this.links.get(peer)?.mode;
  }

  admit(peer) {
    this.port.postMessage({ call: 'admit', a: [peer] });
  }

  kick(peer) {
    this.port.postMessage({ call: 'kick', a: [peer] });
  }

  setListing(listing) {
    this.port.postMessage({ call: 'setListing', a: [listing] });
  }
}
