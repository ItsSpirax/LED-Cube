// A simulated cube that speaks the whole protocol, byte by byte, and a transport to it. Used by the demo and by the tests.
(function (C) {
  'use strict';
  const EMPTY = () => ({ color: 0, speed: 1, chars: [] }), ascii = t => [...t].map(c => c.charCodeAt(0));
  function FACTORY() {
    const s = { level: 0, auto: true, shuffle: false, seconds: 15, mode: 0, order: [0, 2, 11, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 13, 14, 15, 1], messages: Array.from({ length: C.SLOTS }, EMPTY), icons: Array.from({ length: C.SLOTS }, () => new Uint8Array(63)) };
    s.messages[0] = { color: 0, speed: 2, chars: ascii('HAPPY NEW YEAR 2027') };
    return s;
  }

  class SimCube {
    constructor(opt = {}) {
      this.opt = Object.assign({ boot: 1800, save: 700, forget: 100, now: () => Date.now() }, opt);
      this.set = FACTORY(); this.onBytes = null; this.log = []; this.savedAt = 0; this.last = 0;
      this.reset();
    }
    now() { return this.opt.now(); }
    reset() {
      this.buf = []; this.moves = 0; this.readyAt = this.now() + this.opt.boot; this.previewEnds = 0; this.barEnds = 0; this.since = this.readyAt; this.begin(this.readyAt);
      this.items = [this.following(0, this.set.order[this.set.order.length - 1] & 127), this.following(1, C.SLOTS - 1)];
      const p = this.picked, s = this.set; if (p && p[0] === s.mode && (p[0] ? s.messages[p[1]].chars.length : s.order.includes(p[1]))) this.items[p[0]] = p[1];   // the last one picked by hand
    }
    get mode() { return this.set.mode; }
    get item() { return this.items[this.mode]; }
    // the picture on show: a new seed for every item, then 16 pictures in which the one before goes
    begin(at) { this.seed = 1 + Math.floor(Math.random() * 65535); this.began = at; }
    get running() {
      const bar = this.now() < this.barEnds, f = Math.max(0, Math.floor((Math.max(this.now(), this.barEnds) - this.began) * C.RATE)), t = Math.max(0, f - 16) * 16;
      return [this.seed & 255, this.seed >> 8, t & 255, t >> 8 & 255, t >> 16 & 255, t >>> 24, f < 16 ? 128 + f : Math.min(16, f - 16), (bar ? this.signKind : 0) | (this.moves & 63) << 2];
    }
    get saving() { return this.now() < this.savedAt; }
    save() { this.savedAt = this.now() + this.opt.save; }
    play(mode, item) { this.picked = [mode, item]; this.set.mode = mode; this.items[mode] = item; this.since = this.now(); this.previewEnds = 0; this.barEnds = 0; this.begin(this.now()); }
    following(mode, from) {
      if (mode) { let i = from; do i = (i + 1) % C.SLOTS; while (!this.set.messages[i].chars.length); return i; }
      const o = this.set.order; let i = o.findIndex(m => (m & 127) === from);
      do i = (i + 1) % o.length; while (o[i] & C.OFF);
      return o[i];
    }
    // any animation that is on and has not had its turn in this round
    shuffled() {
      const had = this.had = this.had || new Set(), left = () => this.set.order.filter(m => !(m & C.OFF) && !had.has(m)); had.add(this.item);
      if (!left().length) { had.clear(); had.add(this.item); }
      const l = left(); return l[Math.floor(Math.random() * l.length)];
    }
    // the button: 1, 2, 3 or more presses, and holding it. Two show the brightness for 2 s, single presses then change it
    press(n = 1) {
      this.advance(); const s = this.set, bar = n === 1 && this.signKind === 1 && this.now() < this.barEnds;
      if (n === 2 || bar) this.sign(1, 2000);
      if (bar) s.level = (s.level + 1) % 5; else if (n === 2) return; else if (n === 3) { s.auto = !s.auto; this.since = this.now(); this.sign(2, 900); } else if (this.previewEnds) this.play(this.mode, this.item); else this.play(this.mode, this.following(this.mode, this.item));
      this.save();
    }
    hold() { this.advance(); this.play(1 - this.mode, this.items[1 - this.mode]); this.sign(3, 700); this.save(); }
    // a sign in front of the animation, which stands still meanwhile: 1 brightness, 2 auto play, 3 letter of the mode
    sign(kind, ms) { const end = this.now() + ms; this.began += end - Math.max(this.now(), this.barEnds); this.barEnds = end; this.signKind = kind; }
    // the button going down and up, with the times of the real cube
    button(down) {
      this.advance(); const now = this.now();
      if (down === !!this.downAt) return; this.moves++;
      if (down) { this.downAt = now; this.isHeld = false; this.onBar = this.signKind === 1 && now < this.barEnds; return; }
      this.downAt = 0; if (this.isHeld) return;
      if (this.onBar) this.press(); else { this.clicks = (this.clicks || 0) + 1; this.upAt = now; }
    }
    // what has happened by itself since the last look
    advance() {
      if (this.downAt && !this.isHeld && this.now() >= this.downAt + 600) { this.isHeld = true; this.clicks = 0; this.hold(); }
      if (this.clicks && !this.downAt && this.now() >= this.upAt + 300) { const n = this.clicks; this.clicks = 0; this.press(n); }
      if (this.previewEnds && this.now() >= this.previewEnds) this.play(this.mode, this.item);
      while (this.set.auto && !this.previewEnds) {
        const m = this.set.messages[this.item], items = this.mode && m.chars.map(c => c & 128 ? { icon: 1 } : { ch: String.fromCharCode(c) });
        const time = this.mode && !C.message.isAlone({ items }) ? C.message.duration({ speed: m.speed, items }) : this.set.seconds * 1000;
        const next = this.following(this.mode, this.item);
        if (next === this.item || this.now() < this.since + time) break;
        this.since += time; this.items[this.mode] = this.set.shuffle && !this.mode ? this.shuffled() : next; this.begin(this.since);
      }
    }
    feed(bytes) {
      const now = this.now();
      if (now < this.readyAt) return;
      if (now - this.last > this.opt.forget) this.buf = [];
      this.last = now; this.buf.push(...bytes);
      for (;;) {
        const at = this.buf.indexOf(0xA5);
        this.buf.splice(0, at < 0 ? this.buf.length : at);
        if (this.buf.length < 3) return;
        const [, cmd, len] = this.buf;
        if (len > C.MAX_PAYLOAD) { this.buf.splice(0, 3); this.reply(C.errorAnswer(cmd, 2)); continue; }
        if (this.buf.length < len + 4) return;
        const packet = this.buf.splice(0, len + 4), body = packet.slice(1, -1), payload = body.slice(2);
        if (C.crc8(body) !== packet[len + 3]) { this.reply(C.errorAnswer(cmd, 4)); continue; }
        this.advance();
        const r = this.handle(cmd, payload);
        this.log.push({ cmd, payload, ok: typeof r !== 'number' });
        this.reply(typeof r === 'number' ? C.errorAnswer(cmd, r) : C.answer(cmd, r));
      }
    }
    reply(b) { if (this.onBytes) this.onBytes(b); }
    // the payload of the answer, or an error number
    handle(cmd, p) {
      const s = this.set, M = C.MODES.length, K = C.CMD, size = { [K.HELLO]: 0, [K.STATUS]: 0, [K.PLAY]: 2, [K.SET]: 3, [K.GET_ORDER]: 0, [K.SET_ORDER]: M, [K.GET_MESSAGE]: 1, [K.GET_ICON]: 1, [K.SET_ICON]: 64, [K.PREVIEW]: 63, [K.DEFAULTS]: 1, [K.BUTTON]: 1 };
      if (cmd === K.SET_MESSAGE ? p.length < 3 || p.length > 3 + C.MAX_CHARS : size[cmd] !== undefined && p.length !== size[cmd]) return 2;
      switch (cmd) {
        case K.HELLO: return [C.VERSION, 3, 0, M, C.SLOTS, C.MAX_CHARS, C.SLOTS];
        case K.STATUS: return [this.mode, this.item, this.previewEnds ? 1 : 0, s.level, (s.auto ? 1 : 0) + (s.shuffle ? 2 : 0), s.seconds, this.saving ? 1 : 0, ...this.running];
        case K.PLAY: if (p[0] > 1 || p[1] >= (p[0] ? C.SLOTS : M) || (p[0] && !s.messages[p[1]].chars.length)) return 3; this.play(p[0], p[1]); this.save(); return [];
        case K.SET:
          if (p[0] > 4 || p[1] > 3 || p[2] < 5 || p[2] > 120) return 3;
          if (!!(p[1] & 1) !== s.auto || p[2] !== s.seconds) this.since = this.now();
          s.level = p[0]; s.auto = !!(p[1] & 1); s.shuffle = !!(p[1] & 2); s.seconds = p[2]; this.save(); return [];
        case K.GET_ORDER: return s.order;
        case K.SET_ORDER: if (new Set(p.map(m => m & 127)).size !== M || p.some(m => (m & 127) >= M) || p.every(m => m & C.OFF)) return 3; s.order = p; this.save(); return [];
        case K.GET_MESSAGE: { if (p[0] >= C.SLOTS) return 3; const m = s.messages[p[0]]; return [p[0], m.color, m.speed, ...m.chars]; }
        case K.SET_MESSAGE: {
          const [slot, color, speed, ...chars] = p;
          if (slot >= C.SLOTS || color > 15 || speed > 2 || chars.some(c => !(c >= 0x80 && c <= 0x87) && !(c < 128 && C.message.cleanChar(String.fromCharCode(c)) === String.fromCharCode(c)))) return 3;
          if (!chars.length && s.messages.every((m, i) => i === slot || !m.chars.length)) return 3;
          s.messages[slot] = chars.length ? { color, speed, chars } : EMPTY();
          if (!chars.length && this.items[1] === slot) { this.items[1] = this.following(1, slot); if (this.mode) this.play(1, this.items[1]); } else if (this.mode && this.item === slot) this.play(1, slot);
          this.save(); return [];
        }
        case K.GET_ICON: return p[0] > 7 ? 3 : [p[0], ...s.icons[p[0]]];
        case K.SET_ICON: if (p[0] > 7 || p[63] > 15) return 3; s.icons[p[0]] = Uint8Array.from(p.slice(1)); this.save(); return [];
        case K.PREVIEW: if (p[62] > 31) return 3; this.previewEnds = this.now() + 10000; return [];
        case K.BUTTON: if (p[0] > 1) return 3; this.button(!!p[0]); return [];
        case K.DEFAULTS: if (p[0] !== 0x5A) return 3; this.set = FACTORY(); { const boot = this.readyAt; this.reset(); this.readyAt = boot; this.since = this.now(); } this.save(); return [];
        default: return 1;
      }
    }
  }

  // The cable. fault(bytes) may change what the cube sends: it returns a list of { after: ms, bytes }.
  class SimTransport {
    constructor(cube, opt = {}) { this.cube = cube; this.delay = opt.delay === undefined ? 12 : opt.delay; this.fault = null; this.faultOut = null; this.onData = this.onLost = null; this.connected = false; }
    async open() {
      if (this.connected) throw new Error('already open');
      this.connected = true; this.cube.reset();
      this.cube.onBytes = b => { for (const part of this.fault ? this.fault(b) : [{ after: 0, bytes: b }]) setTimeout(() => { if (this.connected && this.onData) this.onData(part.bytes); }, this.delay + part.after); };
    }
    async write(bytes) {
      if (!this.connected) throw new Error('not open');
      const b = this.faultOut ? this.faultOut(bytes) : bytes;
      if (b) this.cube.feed(b);
    }
    unplug() { if (!this.connected) return; this.connected = false; this.cube.onBytes = null; if (this.onLost) this.onLost(); }
    async close() { this.connected = false; this.cube.onBytes = null; }
  }
  Object.assign(C, { SimCube, SimTransport });
})(globalThis.LedCube = globalThis.LedCube || {});
