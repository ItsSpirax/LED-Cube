// Music: the cube dances to what the microphone hears. Nothing is recorded or sent anywhere but to the cube, as finished pictures.
//
// First the noise of the room. Between songs it is quiet: far below the music before, or simply faint. What is heard then is the room.
// It is learned frequency by frequency and subtracted from then on, and only what is clearly louder moves the cube. What is left is
// measured against itself: the quiet and the loud moments of the last seconds are the bottom and the top, however loud the music is.
(function (C) {
  'use strict';
  const BANDS = [40, 130, 350, 1000, 3000, 9000], BARS = 36, ALL = 5 + BARS, FALL = 3.2;       // Hz; bars of the picture on the page; their fall per s
  const FAINT = -40, UNDER = 20, OVER = 9;    // dB: fainter than this is a room, or this much under the music; this much over the room is sound
  const HOLD = 400;                           // ms a pause in the music may last
  const LEAST = 9, MOST = 24, PAST = 120, SILENCE = 1e-11;       // dB from bottom to top; loudness kept, 20 per s; power of nothing at all
  const edges = Array.from({ length: BARS + 1 }, (_, i) => 45 * (10000 / 45) ** (i / BARS));
  const key = k => C.PALETTE.findIndex(p => p.key === k), dB = p => 10 * Math.log10(p + 1e-12), clamp = v => Math.max(0, Math.min(1, v));
  // the way around the rainbow. Every hit takes the next one, so neighbours always go together
  const RING = [...'roygtcbipks'].map(key), ring = n => RING[n % RING.length];

  // Loudness of each frequency in (dB, `wide` Hz apart), heights 0..1 out. Knows nothing about microphones, so it can be tested.
  class Meter {
    constructor(wide, wideFast = wide) {
      this.ranges = Array.from({ length: ALL }, (_, i) => { const [from, to] = i < 5 ? [BANDS[i], BANDS[i + 1]] : [edges[i - 5], edges[i - 4]], a = Math.max(1, Math.round(from / wide)); return [a, Math.max(a + 1, Math.round(to / wide))]; });
      const n = this.size = Math.max(...this.ranges.map(r => r[1]));
      this.noise = new Float64Array(n); this.mean = new Float64Array(n); this.clean = new Float64Array(n); this.heights = new Float32Array(ALL);
      this.past = Array.from({ length: ALL }, () => []); this.low = new Float32Array(ALL); this.high = new Float32Array(ALL);
      this.gate = 0; this.loud = false; this.level = this.room = null; this.top = this.even = -120; this.soundAt = this.evenAt = -1e9; this.deep = Math.round(140 / wide);
      this.soft = new Float32Array(n); this.amp = new Float64Array(n); this.hits = new Hits(wideFast);
      this.at = this.began = null; this.known = false; this.kept = 0;
    }
    // raw: exact, for the noise and the bars. fast: from half as much sound, for the hits
    feed(raw, ms, fast = raw) {
      this.hits.feed(fast, ms); const bins = this.soft; for (let k = 1; k < this.size; k++) { const a = 10 ** (raw[k] / 20); this.amp[k] += (a - this.amp[k]) * .5; bins[k] = 20 * Math.log10(this.amp[k] + 1e-12); }
      if (this.at === null) this.at = this.began = ms;
      const dt = Math.min(.1, (ms - this.at) / 1000), first = ms === this.began, slow = first ? 1 : Math.min(1, dt / .7), n = this.size; this.at = ms;
      for (let k = 1; k < n; k++) { const p = 10 ** (bins[k] / 10); this.mean[k] += (p - this.mean[k]) * slow; this.clean[k] = p; }
      this.listen(dt, ms);
      for (let k = 1; k < n; k++) this.clean[k] = Math.max(0, this.clean[k] - this.noise[k] * 2.5);
      const keep = ms - this.kept >= 50; if (keep) this.kept = ms;
      for (let i = 0; i < ALL; i++) {
        const [a, b] = this.ranges[i]; let p = 0, q = 0; for (let k = a; k < b; k++) { p += this.clean[k]; q += this.noise[k]; } p /= b - a; q /= b - a;
        // a single frequency jumps about in the noise far more than many together
        const clear = p < SILENCE ? 0 : this.known ? clamp((dB(p) - dB(q) - 10 / Math.sqrt(b - a)) / 8) : 1, past = this.past[i], v = dB(p);
        if (keep) {
          if (clear > .2) { past.push(v); if (past.length > PAST) past.shift(); }
          if (past.length) { const s = Float32Array.from(past).sort(), top = s[Math.floor(s.length * .97)], range = s.length < 20 ? 14 : Math.max(LEAST, Math.min(MOST, top - s[Math.floor(s.length * .15)])); this.high[i] = top; this.low[i] = top - range; }
        }
        const h = clear && past.length ? this.gate * clear * clamp((v - this.low[i]) / (this.high[i] - this.low[i])) ** 1.3 : 0;
        this.heights[i] = h > this.heights[i] ? this.heights[i] + (h - this.heights[i]) * .7 : Math.max(h, this.heights[i] - FALL * dt);
      }
    }
    // is there more than the room? In a pause the room is learned
    listen(dt, ms) {
      let sum = 0; for (let k = this.deep; k < this.size; k++) sum += this.clean[k];
      const now = dB(sum) + 8.2, fast = Math.min(1, dt * 12); this.level = this.level === null ? now : this.level + (now - this.level) * fast;       // 0 is the loudest there is
      const v = this.level; this.top = Math.max(v, this.top - dt * .1);
      const limit = this.room === null ? Math.max(FAINT, this.top - UNDER) : Math.max(this.room + OVER, this.top - UNDER - 10);
      if (v > limit) this.soundAt = ms;
      this.loud = ms - this.soundAt < HOLD; this.gate = this.loud ? 1 : clamp(this.gate - dt * 10);
      // a steady sound for long, a fan for one, belongs to the room. Loud music may be just as even, so only when it is not loud
      if (Math.abs(v - this.even) > 3) { this.even = v; this.evenAt = ms; }
      const fan = ms - this.evenAt > 12000 && v < FAINT + 8;
      if (!this.loud || fan) {
        // down at once, up only little by little: soft music must not become the room
        this.room = this.room === null || fan ? v : v < this.room ? this.room + (v - this.room) * Math.min(1, dt * 4) : Math.min(v, this.room + dt * .2);
        if (v < this.room + 5) { for (let k = 1; k < this.size; k++) this.noise[k] += (this.mean[k] - this.noise[k]) * (this.known ? Math.min(1, dt * 1.5) : 1); this.known = true; }
      }
    }
    get playing() { return this.loud; }
  }

  // The hits: kicks, snares, new notes. A hit is a sudden rise, not a loud moment.
  const GAP = 150;                            // ms between two hits at least: a fast roll is followed, one drum is not counted twice
  const PARTS = [47, 141, 281, 562, 1219, 2812, 6094, 11000], WEIGHT = [1.5, 1.5, .5, .3, .6, 1, 0];      // Hz, and what a rise there counts. The highest only sparkles
  class Hits {
    constructor(wide) {
      this.edges = PARTS.map(f => Math.max(1, Math.round(f / wide))); this.usual = new Float32Array(7).fill(1e-4);        // how loud each part normally is
      this.past = []; this.noise = 0; this.strong = 1; this.at = -1e9; this.peak = this.force = this.hiss = this.hissUsual = 0; this.hit = this.tick = false; this.armed = true;
    }
    feed(raw, ms) {
      // against the sound 45 ms ago, so that a rise spread over some pictures counts in full. Limited: the first sound after silence is no
      // measure for the beats that follow
      const now = Float32Array.from(raw.subarray(0, this.edges[7]), v => 10 ** (v / 20)); this.past.push([ms, now]); while (this.past.length > 2 && ms - this.past[1][0] >= 45) this.past.shift();
      const old = this.past[0][1]; let v = 0, top = 0;
      for (let b = 0; b < 7; b++) {
        const from = this.edges[b], to = this.edges[b + 1]; let up = 0, all = 0; for (let k = from; k < to; k++) { up += Math.max(0, now[k] - old[k]); all += now[k]; }
        this.usual[b] += (all / (to - from) - this.usual[b]) * .012; top = Math.min(3, up / (to - from) / (this.usual[b] + 1e-5)); v += WEIGHT[b] * top;
      }
      const line = Math.max(this.noise * 1.8, this.strong * .5, .6);
      this.hit = this.armed && v > line && ms - this.at >= GAP; this.tick = top > this.hissUsual * 2.2 + .3 && top > this.hiss * 1.3;
      if (this.hit) { this.at = ms; this.armed = false; this.peak = v; }
      if (ms - this.at < 60) this.peak = Math.max(this.peak, v); else if (this.peak) { this.strong += (this.peak - this.strong) * .3; this.peak = 0; }
      if (v < line * .6) this.armed = true;
      this.force = Math.min(1, v / (this.strong + .1)); this.strong *= .9985; this.noise += (Math.min(v, line) - this.noise) * .03; this.hiss = top; this.hissUsual += (top - this.hissUsual) * .03;
    }
  }

  // The dance. On every hit light shoots out in the next colour, at once, the further the harder the hit, and draws back until the next
  // one, with the colour before in its heart. Now and then, or when the bass comes back, the ball sinks and becomes the floor, or the
  // floor rises and becomes the ball. High sounds sparkle around it. A long note without hits breathes with its loudness.
  const at3 = i => [i % 5 - 2, Math.floor(i / 5) % 5 - 2, Math.floor(i / 25) - 2];
  // 0 is lit first, 1 last. They look the same from every side: up and down, and out from the middle
  const SHAPES = [
    (r, z) => Math.hypot(r, z) / 3.47,                                                   // a ball
    (r, z, t) => (z + 2.8 + .8 * Math.sin(r * 1.7 - t * 5)) / 5.6 ];                             // up from the floor, with rings running outwards
  const MELT = 1400;                          // ms for one to become the other
  const ATTACK = 45;                          // ms until the light is all the way out
  class Dance {
    constructor() { this.cells = new Uint8Array(125); this.shape = this.melt = 0; this.count = 0; this.at = -1e9; this.reach = 0; this.from = 0; this.size = 0; this.sparks = []; this.level = 0; this.slow = 0; this.bass = 0; this.gap = 500; this.changed = 0; this.spin = 0; this.ms = null; }
    step(meter, ms) {
      const t = meter.hits, dt = this.ms === null ? 0 : Math.min(.1, (ms - this.ms) / 1000), on = meter.gate; this.ms = ms;
      const now = (meter.heights[0] + meter.heights[1] + meter.heights[2] + meter.heights[3] + meter.heights[4]) / 5; this.level += (now - this.level) * Math.min(1, dt * (now > this.level ? 14 : 5)); this.slow += (now - this.slow) * Math.min(1, dt / 2);
      const bass = meter.heights[0]; this.bass += (bass - this.bass) * Math.min(1, dt * 1.2);
      if (on > .5 && t.hit) {
        this.gap += (Math.max(200, Math.min(900, ms - this.at)) - this.gap) * .4; this.count++; this.at = ms; this.from = this.size; this.reach = .62 + .38 * t.force;
        const drop = bass > .6 && this.bass < .25 && this.count - this.changed > 16; if (drop) this.reach = 1;
        if (drop || this.count - this.changed >= 32) { this.changed = this.count; this.shape = 1 - this.shape; }
      }
      const age = ms - this.at, rest = .1 + .4 * this.level;
      this.size = age < ATTACK ? this.from + (Math.max(this.from, this.reach) - this.from) * Math.min(1, .5 + age / ATTACK) : rest + Math.max(0, this.reach - rest) * Math.exp(-2.6 * (age - ATTACK) / this.gap);
      this.spin += dt * (.6 + 1.6 * this.slow);
      if (t.tick && on > .5) for (let n = 0; n < 5; n++) this.sparks.push([Math.floor(Math.random() * 125), ms + 90]);
      this.sparks = this.sparks.filter(s => s[1] > ms);
      this.melt += Math.max(-dt * 1000 / MELT, Math.min(dt * 1000 / MELT, this.shape - this.melt)); const soft = this.melt * this.melt * (3 - 2 * this.melt);
      const front = .5 + age / ATTACK, fresh = ring(this.count), before = ring(this.count + RING.length - 1);
      for (let i = 0; i < 125; i++) {
        const [x, y, z] = at3(i), r = Math.hypot(x, y), f = SHAPES[0](r, z) * (1 - soft) + SHAPES[1](r, z, this.spin) * soft; let v = 0;
        if (on > .5) { if (f <= this.size + .001) v = f > front ? before : f < this.size * .45 ? before : fresh; } else if (z === -2) v = fresh;     // at rest the lowest layer stays on
        this.cells[C.icons.index(x + 2, y + 2, z + 2)] = v;
      }
      if (on > .5) for (const [i] of this.sparks) { const [x, y, z] = at3(i), j = C.icons.index(x + 2, y + 2, z + 2); if (!this.cells[j]) this.cells[j] = ring(this.count + 1); }
      return this.cells;
    }
  }

  class Music {
    constructor() { this.on = false; this.dance = new Dance(); }
    static get possible() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia); }
    get cells() { return this.dance.cells; }
    get colors() { return [0, 1, 2, 3, 4].map(i => ring(this.dance.count + i)); }
    // to be called from a click. Throws what the browser throws when there is no microphone or it may not be used
    // stream: another sound instead of the microphone, for a recording
    async start(stream) {
      const Context = window.AudioContext || window.webkitAudioContext, context = new Context({ latencyHint: 'interactive' });
      this.stream = null;
      try {
        // the clean-up for phone calls would take the music for noise
        this.stream = stream || await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, latency: 0 } });
        await context.resume();
      } catch (e) { if (this.stream) this.stream.getTracks().forEach(t => t.stop()); context.close(); throw e; }
      const a = this.analyser = context.createAnalyser(); a.fftSize = 2048; a.smoothingTimeConstant = 0;
      const q = this.quick = context.createAnalyser(); q.fftSize = 1024; q.smoothingTimeConstant = 0;
      this.source = context.createMediaStreamSource(this.stream); this.source.connect(a); this.source.connect(q); this.context = context;
      this.bins = new Float32Array(a.frequencyBinCount); this.fast = new Float32Array(q.frequencyBinCount); this.meter = new Meter(context.sampleRate / a.fftSize, context.sampleRate / q.fftSize); this.dance = new Dance(); this.began = performance.now(); this.on = true;
      this.stream.getAudioTracks()[0].onended = () => { if (this.on) this.onLost(); };
    }
    onLost() {}
    stop() { if (!this.on) return; this.on = false; this.stream.getTracks().forEach(t => t.stop()); this.context.close(); }
    // one look at the sound, and the picture it makes
    step(ms) {
      this.at = performance.now(); if (this.context.state !== 'running') { this.context.resume().catch(() => {}); return; }       // a phone call has paused it
      if (ms - this.began < 400) return;                     // the first sound is still on its way, and silence is not the noise of the room
      this.analyser.getFloatFrequencyData(this.bins);
      this.quick.getFloatFrequencyData(this.fast); this.meter.feed(this.bins, ms, this.fast);
      this.dance.step(this.meter, ms);
    }
    draw(c) { for (let i = 0; i < 125; i++) { const q = C.PALETTE[this.cells[i]].rgb; c.px[i * 3] = q[0]; c.px[i * 3 + 1] = q[1]; c.px[i * 3 + 2] = q[2]; } }
    // the bars on the page
    paint(canvas) {
      const dpr = Math.min(2, window.devicePixelRatio || 1), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr), g = canvas.getContext('2d'); if (!w) return;
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      g.clearRect(0, 0, w, h);
      const pad = 16 * dpr, step = (w - pad * 2) / BARS, wide = Math.max(2, step * .56), most = h - pad * 2, css = k => `rgb(${C.screen(...C.PALETTE[k].rgb).map(v => Math.round(v * 255)).join()})`;
      const paint = g.createLinearGradient(0, h / 2 + most / 2, 0, h / 2 - most / 2), n = this.colors; [2, 1, 0, 1, 2].forEach((k, i) => paint.addColorStop(i / 4, css(n[k * 2])));
      g.fillStyle = this.on ? paint : '#434953'; g.beginPath();
      for (let i = 0; i < BARS; i++) { const l = Math.max(wide, (this.on ? this.meter.heights[5 + i] : 0) * most), x = pad + i * step + (step - wide) / 2, y = (h - l) / 2; if (g.roundRect) g.roundRect(x, y, wide, l, wide / 2); else g.rect(x, y, wide, l); }
      g.fill();
    }
  }
  Object.assign(C, { Music, Meter, Dance });
})(globalThis.LedCube = globalThis.LedCube || {});
