// Packets, and the link that asks the cube one thing at a time. No page code here, so it also runs in node.
// A transport is any object with open(), write(bytes), close() and the callbacks onData(bytes), onLost().
(function (C) {
  'use strict';
  const CMD = { HELLO: 1, STATUS: 2, PLAY: 3, SET: 4, GET_ORDER: 5, SET_ORDER: 6, GET_MESSAGE: 7, SET_MESSAGE: 8, GET_ICON: 9, SET_ICON: 10, PREVIEW: 11, DEFAULTS: 12, BUTTON: 13 };
  const ERRORS = { 1: 'unknown command', 2: 'bad length', 3: 'bad value', 4: 'bad checksum' };
  const VERSION = 1, BAUD = 38400, MAX_PAYLOAD = 64;
  const ANIMATIONS = 0, MESSAGES = 1, OFF = 0x80;                // the two modes; bit of an animation that is switched off

  function crc8(bytes) {
    let c = 0;
    for (const b of bytes) { c ^= b; for (let i = 0; i < 8; i++) c = (c & 128 ? c << 1 ^ 7 : c << 1) & 255; }
    return c;
  }
  function packet(start, cmd, payload) {
    if (payload.length > MAX_PAYLOAD) throw new RangeError('payload too long');
    const body = [cmd, payload.length, ...payload];
    return Uint8Array.from([start, ...body, crc8(body)]);
  }
  const request = (cmd, payload = []) => packet(0xA5, cmd, payload);
  const answer = (cmd, payload = []) => packet(0x5A, cmd | 0x80, payload);
  const errorAnswer = (cmd, code) => packet(0x5A, 0x7F, [cmd, code]);

  // Finds packets in a stream that may hold anything else. A packet is tried at every start byte, so noise that looks like
  // the beginning of a long packet does not hide the real one behind it.
  class Parser {
    constructor(start, accept) { this.start = start; this.accept = accept; this.buf = []; }
    clear() { this.buf.length = 0; }
    push(bytes) {
      for (const b of bytes) this.buf.push(b);
      for (let again = true; again;) {
        again = false;
        let keep = -1;
        for (let i = 0; i < this.buf.length; i++) {
          if (this.buf[i] !== this.start) continue;
          const len = this.buf[i + 2], end = i + 4 + len;
          if (len > MAX_PAYLOAD) continue;
          if (len === undefined || end > this.buf.length) { if (keep < 0) keep = i; continue; }
          const body = this.buf.slice(i + 1, end - 1);
          if (crc8(body) !== this.buf[end - 1]) continue;
          this.buf.splice(0, end);
          this.accept(body[0], Uint8Array.from(body.slice(2)));
          again = true;
          break;
        }
        if (!again) this.buf.splice(0, keep < 0 ? this.buf.length : keep);
      }
    }
  }

  class LinkError extends Error { constructor(kind, text) { super(text); this.name = 'LinkError'; this.kind = kind; } }   // kind: lost, silent, refused
  const wait = ms => new Promise(r => setTimeout(r, ms));

  class Link {
    constructor(transport, opt = {}) {
      this.t = transport;
      this.opt = Object.assign({ timeout: 1000, tries: 3, quiet: 120, boot: 2200, helloTries: 8 }, opt);
      this.parser = new Parser(0x5A, (cmd, p) => this.got(cmd, p));
      this.tail = Promise.resolve(); this.waiting = null; this.queued = 0; this.isOpen = false; this.lastByte = 0;
      this.onLost = null;
      this.onTrace = null;                       // (request bytes) for tests
    }
    async open() {
      this.t.onData = b => { this.lastByte = Date.now(); this.parser.push(b); };
      this.t.onLost = () => this.lost();
      await this.t.open();
      this.isOpen = true;
    }
    async close() { this.stop(); await this.t.close(); }
    stop() { this.isOpen = false; if (this.waiting) this.waiting.end(new LinkError('lost', 'connection closed')); }
    lost() { if (!this.isOpen) return; this.stop(); if (this.onLost) this.onLost(); }

    // The board starts anew when the port opens. The bootloader gets no bytes from us, they could keep it waiting.
    async hello() {
      await wait(this.opt.boot);
      const p = await this.ask(CMD.HELLO, [], { check: p => p.length >= 7, tries: this.opt.helloTries });
      return { version: p[0], firmware: p[1] + '.' + p[2], animations: p[3] };
    }

    // One request at a time, in the order asked. check(payload) says whether an answer belongs to this request.
    // info.tries tells how many attempts were needed.
    ask(cmd, payload = [], opt = {}) {
      this.queued++;
      const run = () => this.exchange(cmd, payload, opt);
      const r = this.tail.then(run, run);
      this.tail = r.catch(() => {});
      return r.finally(() => { this.queued--; });
    }
    async exchange(cmd, payload, { check = p => p.length === 0, tries = this.opt.tries, info = {} }) {
      let err = null;
      const bytes = request(cmd, payload);
      for (info.tries = 1; info.tries <= tries; info.tries++) {
        if (info.tries > 1) await this.silence();            // the cube forgets a half packet after 100 ms
        if (!this.isOpen) throw new LinkError('lost', 'not connected');
        this.parser.clear();
        const answered = new Promise((ok, no) => {
          const timer = setTimeout(() => end(new LinkError('silent', 'no answer')), this.opt.timeout);
          const end = (e, p) => { if (!this.waiting) return; clearTimeout(timer); this.waiting = null; e ? no(e) : ok(p); };
          this.waiting = { cmd, check, end };
        });
        answered.catch(() => {});
        if (this.onTrace) this.onTrace(bytes);
        Promise.resolve(this.t.write(bytes)).catch(() => this.lost());   // not awaited: a stuck port must not stop the clock
        try {
          const p = await answered;
          if (info.tries > 1) await this.silence();          // a late second answer must not count for the next request
          return p;
        } catch (e) { err = e; if (e.kind === 'lost') throw e; }
      }
      throw err;
    }
    async silence() { do await wait(this.opt.quiet); while (this.isOpen && Date.now() - this.lastByte < this.opt.quiet); }
    got(cmd, p) {
      const w = this.waiting;
      if (!w) return;
      if (cmd === (w.cmd | 0x80) && w.check(p)) w.end(null, p);
      // after a damaged request the command in the error can be wrong too
      else if (cmd === 0x7F && p.length === 2 && (p[0] === w.cmd || p[1] === 4)) w.end(new LinkError('refused', ERRORS[p[1]] || 'error ' + p[1]));
    }
  }

  const readStatus = p => ({ mode: p[0], item: p[1], preview: !!p[2], level: p[3], auto: !!(p[4] & 1), shuffle: !!(p[4] & 2), seconds: p[5], saving: !!p[6],
    run: { seed: p[7] | p[8] << 8, time: p[9] + p[10] * 256 + p[11] * 65536 + p[12] * 16777216, sweep: p[13], sign: p[14] & 3, moves: p[14] >> 2 } });

  // The commands as functions. A write that needed more than one try is read back: the answer may have been a late one.
  class Cube {
    constructor(link) { this.link = link; }
    async hello() { return this.info = await this.link.hello(); }
    async status() { return readStatus(await this.link.ask(CMD.STATUS, [], { check: p => p.length === 15 })); }
    async write(cmd, payload, readBack) {
      for (let i = 0; i < 3; i++) {
        const info = {};
        await this.link.ask(cmd, payload, { info });
        if (info.tries === 1 || !readBack || await readBack()) return;
      }
      throw new LinkError('refused', 'the cube did not keep the change');
    }
    play(mode, item) { return this.write(CMD.PLAY, [mode, item], async () => { const s = await this.status(); return s.mode === mode && s.item === item && !s.preview; }); }
    set(level, auto, seconds, shuffle = false) {
      return this.write(CMD.SET, [level, (auto ? 1 : 0) + (shuffle ? 2 : 0), seconds], async () => { const s = await this.status(); return s.level === level && s.auto === !!auto && s.shuffle === !!shuffle && s.seconds === seconds; });
    }
    getOrder() { const m = this.info.animations; return this.link.ask(CMD.GET_ORDER, [], { check: p => p.length === m }); }
    setOrder(o) { return this.write(CMD.SET_ORDER, o, async () => same(await this.getOrder(), o)); }
    async getMessage(slot) {                     // no characters: the slot is empty
      const p = await this.link.ask(CMD.GET_MESSAGE, [slot], { check: p => p.length >= 3 && p[0] === slot });
      return { color: p[1], speed: p[2], chars: p.slice(3) };
    }
    setMessage(slot, m) {
      const p = [slot, m.color, m.speed, ...m.chars];
      return this.write(CMD.SET_MESSAGE, p, async () => { const g = await this.getMessage(slot); return same(g.chars, m.chars) && (!m.chars.length || (g.color === m.color && g.speed === m.speed)); });
    }
    async getIcon(slot) { return (await this.link.ask(CMD.GET_ICON, [slot], { check: p => p.length === 64 && p[0] === slot })).slice(1); }
    setIcon(slot, data) { return this.write(CMD.SET_ICON, [slot, ...data], async () => same(await this.getIcon(slot), data)); }
    preview(data) { return this.write(CMD.PREVIEW, data); }
    button(down) { return this.link.ask(CMD.BUTTON, [+down], { tries: 1 }); }      // never twice: it would count twice
    defaults() { return this.write(CMD.DEFAULTS, [0x5A]); }
  }
  function same(a, b) { return a.length === b.length && a.every((v, i) => v === b[i]); }

  Object.assign(C, { readStatus, CMD, ERRORS, VERSION, BAUD, MAX_PAYLOAD, ANIMATIONS, MESSAGES, OFF, crc8, request, answer, errorAnswer, Parser, Link, LinkError, Cube, same, wait });
})(globalThis.LedCube = globalThis.LedCube || {});
