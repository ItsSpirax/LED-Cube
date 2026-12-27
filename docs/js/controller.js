// Keeps the page's idea of the cube and the cube itself the same. No page code here: the page listens to onChange.
(function (C) {
  'use strict';
  const POLL = 150, HIDDEN = 1000;      // nobody looks: once a second is enough

  class Controller {
    constructor(opt = {}) {
      this.opt = opt;
      this.state = 'off';                 // off, starting, on, silent (stopped answering, trying again), lost (unplugged), failed
      this.reason = null;                 // failed: open, silent, version
      this.detail = '';                   // the browser's own words when the port could not be opened
      this.status = { mode: 0, item: 0, preview: false, level: 0, auto: false, shuffle: false, seconds: 15, saving: false };
      this.info = null; this.order = [];
      this.messages = Array(C.SLOTS).fill(null);                        // { color, speed, items } or null, by message slot
      this.last = [0, 0];                                               // what was on last in each of the two modes
      this.slots = Array(C.SLOTS).fill(null); this.dirty = new Set();   // icons in the cube; messages still to be sent
      this.jobs = new Map(); this.timers = new Map(); this.epoch = 0; this.pumping = null; this.session = 0;
      this.run = null; this.onRun = () => {};                           // how far the item on the cube is, see C.Show
      this.onChange = () => {}; this.onProblem = () => {};
    }
    go(state, reason = null) { this.state = state; this.reason = reason; this.onChange('state'); }
    get ready() { return this.state === 'on'; }

    // ---- connection ----
    async connect(transport) {
      const me = ++this.session;
      this.drop();
      const link = this.link = new C.Link(transport, this.opt.link);
      link.onTrace = this.opt.trace || null;
      this.cube = new C.Cube(link);
      link.onLost = () => { if (me === this.session) { this.drop(); this.go('lost'); } };
      this.go('starting');
      try { await link.open(); } catch (e) { if (me === this.session) { this.detail = e && e.message || ''; this.go('failed', 'open'); } return false; }
      if (me !== this.session) { await link.close(); return false; }
      return this.start(me);
    }
    async start(me) {
      try {
        const info = await this.cube.hello();
        if (me !== this.session) return false;
        if (info.version !== C.VERSION) { await this.link.close(); if (me === this.session) this.go('failed', 'version'); return false; }
        this.info = info;
        this.pumping = null;
        if (this.jobs.size) await this.pump(true);     // changes made while the cube was away come first
        await this.load();
        if (me !== this.session) return false;
        this.go('on');
        this.poll(me);
        return true;
      } catch (e) {
        if (me !== this.session || this.state === 'lost') return false;
        await this.link.close().catch(() => {});
        if (me === this.session) this.go('failed', 'silent');
        return false;
      }
    }
    async disconnect() { this.session++; const l = this.link; this.drop(); this.go('off'); if (l) await l.close().catch(() => {}); }
    drop() { for (const t of this.timers.values()) clearTimeout(t); this.timers.clear(); this.jobs.clear(); this.dirty.clear(); this.again = false; this.pumping = null; clearTimeout(this.pollTimer); clearInterval(this.holding); }

    // Everything the cube knows. Only the icons its messages use are read.
    async load() {
      const status = await this.cube.status(), order = await this.cube.getOrder(), raw = [];
      for (let i = 0; i < C.SLOTS; i++) raw.push(await this.cube.getMessage(i));
      for (const i of C.message.usedSlots(raw.flatMap(m => Array.from(m.chars)))) this.slots[i] = await this.cube.getIcon(i);
      this.held = raw.map(m => m.chars); this.order = Array.from(order); this.dirty.clear();
      this.messages = raw.map(m => m.chars.length ? { color: m.color, speed: m.speed, items: Array.from(m.chars, c => c >= C.SLOT_CHAR ? { icon: this.slots[c - C.SLOT_CHAR] } : { ch: String.fromCharCode(c) }) } : null);
      this.last = [(order.find(m => !(m & C.OFF)) || 0) & 127, this.used()[0] || 0];
      this.take(status); this.epoch++;
      this.onChange('all');
    }
    take({ run, ...status }) { if (run) this.run = run; this.status = status; this.last[status.mode] = status.item; }
    poll(me) {
      this.pollTimer = setTimeout(async () => {
        if (me !== this.session || this.state !== 'on') return;
        const epoch = this.epoch;
        try {
          const s = await this.cube.status();
          if (me !== this.session) return;
          // an answer from before a change made on the page must not put the old value back
          if (epoch === this.epoch && !this.jobs.size && !this.pumping) { const old = this.status; this.take(s); if (Object.keys(this.status).some(k => s[k] !== old[k])) this.onChange('status', old); this.onRun(); }
        } catch (e) { return this.trouble(e, me); }
        this.poll(me);
      }, this.opt.poll || (typeof document !== 'undefined' && document.hidden ? HIDDEN : POLL));
    }
    async trouble(e, me) {
      if (me !== this.session || this.state !== 'on') return;
      if (e.kind === 'silent') { clearTimeout(this.pollTimer); this.go('silent'); await this.start(me); }      // the board may have started anew
      else if (e.kind !== 'lost') { this.onProblem(e.message); try { await this.load(); } catch (x) { return this.trouble(x, me); } this.poll(me); }
    }

    // ---- changes: the newest one of each kind is sent, after a short pause ----
    later(key, ms, run) {
      this.epoch++;
      this.jobs.set(key, run);
      clearTimeout(this.timers.get(key));
      this.timers.set(key, setTimeout(() => { this.timers.delete(key); if (this.state === 'on') this.pump(); }, ms));
    }
    async pump(quiet) {
      if (this.pumping) return quiet ? this.pumping : null;             // the running one also sends what has come since
      const me = this.session;
      const work = async () => {
        for (;;) {
          const key = [...this.jobs.keys()].find(k => quiet || !this.timers.has(k));
          if (!key) return;
          const run = this.jobs.get(key); this.jobs.delete(key);
          if (quiet) { clearTimeout(this.timers.get(key)); this.timers.delete(key); }
          try { await run(); if (key !== 'preview' && key !== 'play') this.status = { ...this.status, saving: true }; } catch (e) {
            if (e.kind === 'silent' && !this.jobs.has(key)) this.jobs.set(key, run);
            throw e;
          }
          if (me !== this.session) return;
        }
      };
      this.pumping = work();
      try { await this.pumping; this.pumping = null; this.epoch++; if (me === this.session) this.onChange('sent'); } catch (e) { this.pumping = null; if (quiet) throw e; clearTimeout(this.pollTimer); this.trouble(e, me); }
    }
    play(mode, item) { this.take({ ...this.status, mode, item, preview: false }); this.jobs.delete('preview'); this.later('play', 0, () => this.sendPlay()); this.onChange('status'); }
    async sendPlay() {
      if (this.dirty.size) await this.sendMessages();                   // the cube must know a message to play it
      const { mode, item } = this.status;
      if (mode === C.MESSAGES && this.dirty.has(item)) { this.again = true; return; }      // changed meanwhile: played after it is sent
      this.again = false; await this.cube.play(mode, item);
    }
    // The button of the picture. The cube itself tells one press from two, three or a long one, so down and up are all it gets.
    press(down) {
      clearInterval(this.holding); if (this.state !== 'on') return;
      const me = this.session, send = v => this.cube.button(v).catch(() => {});                  // the next status finds out what is wrong
      this.presses = (this.presses || Promise.resolve()).then(() => me === this.session && send(down)).then(() => C.wait(down ? 60 : 30));   // a quick tap must not be missed
      if (down) this.holding = setInterval(() => { if (me === this.session) send(true); }, 500);
    }
    // the other of the two modes, where it was left
    enter(mode) { if (mode !== this.status.mode) this.play(mode, mode && !this.messages[this.last[1]] ? this.used()[0] : this.last[mode]); }
    setLight(change) {
      this.status = { ...this.status, ...change };
      this.later('light', 120, () => this.cube.set(this.status.level, this.status.auto, this.status.seconds, this.status.shuffle)); this.onChange('status');
    }
    setOrder(order) { this.order = order; this.later('order', 200, () => this.cube.setOrder(this.order)); this.onChange('order'); }

    // ---- messages ----
    used() { return this.messages.map((m, i) => m ? i : -1).filter(i => i >= 0); }
    // would these items fit beside the other messages? All together may use 8 different icons.
    fits(slot, items) { return C.message.iconsOf(items, ...this.messages.filter((m, i) => m && i !== slot).map(m => m.items)).size <= C.SLOTS; }
    setMessage(slot, m) { this.messages[slot] = m; this.sendLater([slot], 400); }
    removeMessage(slot) {
      const used = this.used(); if (used.length < 2 || !this.messages[slot]) return;
      const next = used[(used.indexOf(slot) + 1) % used.length];
      this.messages[slot] = null; if (this.last[1] === slot) this.follow(next);
      this.sendLater([slot], 0);
    }
    // Puts the messages into the slots 0, 1, 2 ... in the order given (a list of slots). Returns where slot number `slot` is now.
    arrange(list, slot) {
      const old = this.messages, changed = [];
      this.messages = old.map((_, i) => i < list.length ? old[list[i]] : null);
      old.forEach((m, i) => { if (m !== this.messages[i]) changed.push(i); });
      if (changed.length) { this.follow(list.indexOf(this.last[1])); this.sendLater(changed, 200); }
      return list.indexOf(slot);
    }
    // the message that is playing has a new slot, or another one takes its place
    follow(item) { if (this.status.mode === C.MESSAGES) { this.status = { ...this.status, item }; this.again = true; } this.last[1] = item; }
    sendLater(slots, ms) { for (const i of slots) this.dirty.add(i); this.later('messages', ms, () => this.sendMessages()); this.onChange('messages'); }
    async sendMessages() {
      const all = [...this.messages], now = [...this.dirty].sort((a, b) => !all[a] - !all[b] || a - b);      // empty ones last: one message must always remain
      const { at, writes } = C.message.place(C.message.iconsOf(...all.filter(Boolean).map(m => m.items)), this.slots, C.message.usedSlots(this.held.flatMap(c => Array.from(c))));
      for (const w of writes) { this.slots[w.slot] = null; await this.cube.setIcon(w.slot, w.data); this.slots[w.slot] = w.data; }
      const show = async () => { if (this.again && this.status.mode === C.MESSAGES && !this.dirty.has(this.status.item)) { this.again = false; await this.cube.play(C.MESSAGES, this.status.item); } };
      for (const i of now) {
        const m = all[i]; if (!m) await show();
        const chars = m ? C.message.toChars(m.items, at) : [];
        await this.cube.setMessage(i, { color: m ? m.color : 0, speed: m ? m.speed : 1, chars }); this.held[i] = chars;
        if (this.messages[i] === m) this.dirty.delete(i);
      }
      await show();
    }
    previewIcon(data) { this.later('preview', 60, () => this.cube.preview(data)); }
    // pictures one after the other, as fast as the cable takes them, until streaming is something else. When none come any more (null, the
    // page is hidden, the cable is out) the cube goes back to its own item after a second
    async stream(next) {
      const me = this.session; let last = null, at = 0; this.streaming = next;
      try {
        while (this.streaming === next && me === this.session && this.state === 'on') {
          const data = next(), now = Date.now(); if (!data) { await C.wait(50); continue; }
          data[62] |= 16;
          if (last && C.same(data, last) && now - at < 400) await C.wait(12); else { await this.cube.preview(data); last = data; at = now; }
        }
      } catch (e) { this.trouble(e, me); }
    }
    async reset() {
      const me = this.session;
      for (const t of this.timers.values()) clearTimeout(t);
      this.timers.clear(); this.jobs.clear(); this.dirty.clear(); this.epoch++;
      try { await this.cube.defaults(); this.slots.fill(null); await this.load(); return true; } catch (e) { clearTimeout(this.pollTimer); this.trouble(e, me); return false; }
    }
  }
  C.Controller = Controller;
})(globalThis.LedCube = globalThis.LedCube || {});
