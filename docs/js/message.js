// Messages: which characters they may hold, how icons share the 8 slots of the cube, and how a message flies through the cube.
// A message is { color, speed, items }, an item is { ch: 'A' } or { icon: 63 bytes }.
(function (C) {
  'use strict';
  const { N, div, qs, scale8, ease8, dist, GLOW, glow, hue } = C.engine;
  const MAX_CHARS = 24, SLOTS = 8, SLOT_CHAR = 0x80, CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?.-*';
  // 25 dots per letter, top row first, base 36; same order as CHARS. The last one is the flat heart.
  const FONT = '939yp j2uke 9opvz j2kam jomcf jomc0 9osa7 ayp81 8tjm6 4es7g bn4pe ab6zj b5i5t b43n5 92ywe j2uj4 93231 j2ukx 9ony6 jfm2s aye5q aydz8 ayhkh at6q9 at6kk je7mn 94gtq 2qf0u ir9cv ir8zi blv7m jolz2 92jvy je7m0 92wj2 92wxa 2ksn8 8rh8k 4 b28 6v7ic'
    .split(' ').map(s => parseInt(s, 36));
  const INK = [[255, 95, 0], [255, 170, 0], [40, 255, 0], [0, 220, 170], [255, 0, 150], [255, 0, 20]];
  const FLY = [50, 34, 24], STAY = [100, 50, 26], SHELL = 104, SPACE = 16, ICON_FADE = 15;

  const cleanChar = ch => { const c = ch === '\u00a0' ? ' ' : ch.toUpperCase(); return c === ' ' || (c.length === 1 && CHARS.includes(c)) ? c : null; };
  const isBlank = m => m.items.length === 0;
  const frames = (it, speed) => it.ch === ' ' ? SPACE : FLY[speed] + STAY[speed] + (it.icon ? STAY[speed] >> 1 : 0);
  const duration = m => 16 * m.items.reduce((s, it) => s + frames(it, m.speed), SHELL);

  const isAlone = m => m.items.length === 1 && !!m.items[0].icon;      // one single icon: it stays

  // the different icons of some lists of items, as a map from hex to bytes
  function iconsOf(...lists) { const all = new Map(); for (const items of lists) for (const it of items) if (it.icon) all.set(C.icons.hex(it.icon), it.icon); return all; }
  // Gives each of these icons a slot of the cube. Those already there stay; new ones go to slots nothing on the cube uses, as long
  // as there are any. slots: what the cube holds (63 bytes or null each), busy: set of slots in use now.
  function place(wanted, slots, busy) {
    if (wanted.size > SLOTS) throw new RangeError('too many icons');
    const at = new Map(), writes = [];
    slots.forEach((s, i) => { const h = s && C.icons.hex(s); if (h && wanted.has(h) && !at.has(h)) at.set(h, i); });
    const taken = new Set(at.values()), free = slots.map((_, i) => i).filter(i => !taken.has(i)).sort((a, b) => busy.has(a) - busy.has(b) || a - b);
    for (const [h, data] of wanted) if (!at.has(h)) { const slot = free.shift(); at.set(h, slot); writes.push({ slot, data }); }
    return { at, writes };
  }
  const toChars = (items, at) => items.map(it => it.icon ? SLOT_CHAR + at.get(C.icons.hex(it.icon)) : it.ch.charCodeAt(0));
  const usedSlots = chars => new Set(Array.from(chars).filter(c => c >= SLOT_CHAR && c < SLOT_CHAR + SLOTS).map(c => c - SLOT_CHAR));

  // ---- drawing, the same as in the cube ----
  function letter(c, g, y, col, v) {
    const w = [0, 1, 2, 3, 4].map(i => { const d = Math.abs(i * 256 - y); return d < 256 ? scale8(qs(255 - d), v) : 0; });
    for (let n = 0; n < 25; n++) if (g >> n & 1) for (let i = 0; i < N; i++) if (w[i]) c.max(4 - n % 5, i, div(n, 5), col, w[i]);
  }
  function drawIcon(c, data, back, v) {
    const vox = C.icons.unpack(data);
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
      const b = y * 256 + back, near = scale8(v, qs(~b)), far = scale8(v, qs(b));
      for (let z = 0; z < N; z++) {
        const k = vox[x * 25 + y * 5 + z];
        if (k && near) c.max(x, b >> 8, z, C.PALETTE[k].rgb, near);
        if (k && far) c.max(x, (b >> 8) + 1, z, C.PALETTE[k].rgb, far);
      }
    }
  }
  // m.start: the item to begin with, for a look at what was just added
  function drawMessage(c, s, t, first, m) {
    if (first) Object.assign(s, { i: m && m.start || 0, f: 0, ink: 0, last: 0, lastInk: null });
    c.clear();
    if (!m || isBlank(m)) return;
    if (isAlone(m)) return drawIcon(c, m.items[0].icon, 0, 255);
    if (s.last) { letter(c, s.last, 0, s.lastInk, 255 - s.f * 17); if (s.f === 14) s.last = 0; }
    const it = m.items[s.i], fly = FLY[m.speed], stay = STAY[m.speed], y = s.f < fly ? 1024 - ease8(div(s.f * 255, fly)) * 4 : 0;
    let len;
    if (!it) {
      const r = s.f * 2 - 56;
      for (let x = -2; x <= 2; x++) for (let q = -2; q <= 2; q++) for (let z = -2; z <= 2; z++) { const d = dist(x * x + q * q + z * z); c.max(x + 2, q + 2, z + 2, hue(d * 400), glow(d - r, GLOW(40))); }
      len = SHELL;
    } else if (it.ch === ' ') len = SPACE;
    else if (it.icon) {
      len = frames(it, m.speed);
      const left = len - 1 - s.f;       // flies in, stays, fades
      drawIcon(c, it.icon, y, left < ICON_FADE ? left * 17 : s.f < 12 ? 100 + s.f * 13 : 255);
    } else {
      const col = m.color ? C.PALETTE[m.color].rgb : INK[s.ink], g = FONT[CHARS.indexOf(it.ch)];
      if (s.f < fly) { letter(c, g, y + 300, [30, 0, 120], 160); letter(c, g, y, col, s.f < 12 ? 100 + s.f * 13 : 255); } else letter(c, g, 0, col, 255);
      len = frames(it, m.speed);
      if (s.f === len - 1) { s.last = g; s.lastInk = col; }
    }
    if (++s.f < len) return;
    s.f = 0;
    if (!it) s.i = 0; else { s.i++; if (it.ch !== ' ') s.ink = (s.ink + 1) % 6; }
  }
  // the signs of the button: 1 = brightness as a bar, 2 = auto on or off, 3 = the letter of the mode
  function drawSign(c, sign, { level, auto, mode }) {
    if (sign === 1) for (let z = 0; z < N - level; z++) for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) c.put(x, y, z, [180, 180, 180]);
    else if (sign === 2) letter(c, auto ? 0b1000011100111111110010000 : 0b1101111011110111101111011, 0, auto ? [0, 147, 0] : [180, 0, 0], 255);
    else letter(c, FONT[CHARS.indexOf(mode ? 'M' : 'A')], 0, mode ? [180, 0, 104] : [0, 147, 147], 255);
  }
  const drawStill = (c, s, t, first, data) => { c.clear(); drawIcon(c, data, 0, 255); };
  // the flat heart as an icon picture
  const flatHeart = () => { const v = new Uint8Array(125), g = FONT[CHARS.indexOf('*')]; for (let n = 0; n < 25; n++) if (g >> n & 1) v[(4 - n % 5) * 25 + div(n, 5)] = 3; return C.icons.pack(v); };

  Object.assign(C, { MAX_CHARS, SLOTS, SLOT_CHAR, message: { cleanChar, iconsOf, place, toChars, usedSlots, duration, isBlank, isAlone, flatHeart }, drawMessage, drawStill, drawSign });
})(globalThis.LedCube = globalThis.LedCube || {});
