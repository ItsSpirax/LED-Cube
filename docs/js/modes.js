// The animations of the cube, for the picture on the page. MODES is in mode id order; a new one is one entry at the end.
// A mode is a function (c, s, t, first): c = canvas, s = its own memory, t = ms since its start in steps of 16.
// The same steps as in the firmware, modes_a.cpp to modes_c.cpp, where they are explained.
(function (C) {
  'use strict';
  const { N, u8, u16, div, qs, scale8, add8, clamp8, mix, dim, sin16, cos16, sin8, cos8, ease8, dist, GLOW, glow, noise, hue, deep, fresh, fire, rotation, turn } = C.engine;
  const each = f => { for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) for (let z = 0; z < N; z++) f(x, y, z); };

  function rainbow(c, s, t, first) {
    if (first) Object.assign(s, { to: [0, 0, 0, 0], hue: c.rnd16(), wait: 0 });
    if (!s.wait--) {
      s.wait = 360 + (c.rnd8() * 3 >> 1); let u, dot;
      do {
        const yaw = c.rnd16(), tilt = c.rnd16(), flat = cos16(tilt);
        u = [flat * cos16(yaw) >> 8, flat * sin16(yaw) >> 8, sin16(tilt)]; dot = u.reduce((q, v, a) => q + v * s.to[a], 0);
      } while (Math.abs(u[1]) > 160 || dot < -350000 || dot > 1000000);
      s.to = [...u.map(v => v * 27), s.to[3]];
      s.to[3] = ((first ? c.rnd(2) : s.to[3] < 3328) ? 3650 : 2500) + c.rnd(36) * 16; if (first) { s.mid = [...s.to]; s.at = [...s.to]; }
    }
    const bend = sin16(t * 5 >> 1) * 3, g = s.at, h = (a, i) => g[a] * i + bend * i * i;
    for (let a = 0; a < 4; a++) { s.mid[a] += div(s.to[a] - s.mid[a], 24); g[a] += div(s.mid[a] - g[a], 24); }
    s.hue = u16(s.hue + (g[3] >> 4));
    each((x, y, z) => c.put(x, y, z, hue(s.hue + h(0, x - 2) + h(1, y - 2) + h(2, z - 2))));
  }

  function dna(c, s, t) {
    c.clear();
    const k = 128 - cos8(u16(t * 3) >> 8), ca = mix([0, 130, 255], [0, 255, 90], k), cb = mix([255, 0, 90], [190, 0, 255], k);
    for (let z = 0; z < N; z++) {
      const a = t * 16 + z * 8192, co = cos16(a), si = sin16(a), h = z << 8;
      if (!(z & 1)) { c.splat(512 + co, 512 + si, h, ca, 90); c.splat(512 - co, 512 - si, h, cb, 90); c.splat(512, 512, h, [255, 150, 0], 120); }
      const v = 215 + (sin8((u16(t * 36) >> 8) - z * 40) * 5 >> 4);
      c.dot(512 + co * 2, 512 + si * 2, h, dim(ca, v), 26);
      c.dot(512 - co * 2, 512 - si * 2, h, dim(cb, v), 26);
    }
  }

  const FW_DIR = [[64, 0, 0], [-64, 0, 0], [0, 64, 0], [0, -64, 0], [0, 0, 64], [0, 0, -64], [37, 37, 37], [37, 37, -37], [37, -37, 37], [37, -37, -37], [-37, 37, 37], [-37, 37, -37], [-37, -37, 37], [-37, -37, -37]];
  const TWO = 1, WILLOW = 2, RING = 3, CRACKLE = 4, CLIMB = 32;
  function shell(c, s) {
    if (s.age <= CLIMB) {
      const r = CLIMB - s.age;
      c.splat(s.c[0], s.c[1], s.c[2] - (s.c[2] * (r * r >> 2) >> 8), [255, 130, 0], 230);
      s.age++; return;
    }
    const life = s.age - CLIMB - 1, end = s.kind === WILLOW ? 84 : 62;
    if (!life) { const a = c.rnd16(), b = c.rnd16(), d = c.rnd16(); s.rot = rotation(d, b, a); s.spread = s.drop = s.fall = 0; s.speed = s.kind === WILLOW ? 250 : 300; }
    s.spread += s.speed; s.speed -= s.speed >> 4;
    s.fall += s.kind === WILLOW ? 5 : 4; s.drop += s.fall;
    const v = life < 20 ? 255 : 255 - div((life - 20) * 230, end - 20);
    const { c1, c2 } = s;
    if (life < 2) c.ball(s.c, 340, c1);
    const sp = s.spread >> 4;
    for (let i = 0; i < 14; i++) {
      const d = s.kind === RING ? [cos8(i * 18) >> 1, sin8(i * 18) >> 1, 0] : FW_DIR[i], p = turn(s.rot, d[0], d[1], d[2]);
      const k = s.kind === RING ? sp : (sp >> 1) * (200 + (i * 37 & 55)) >> 7;
      const u = s.kind === CRACKLE && life > 22 ? (c.rnd8() < 70 ? 255 : v >> 1) : v;
      const q = p.map((a, j) => s.c[j] + ((a - 512) * k >> 8));
      c.dot(q[0], q[1], q[2] - (s.drop >> 4), dim(i & 1 ? c2 : c1, u), 20);
    }
    s.age = life >= end ? 0 : s.age + 1;
  }
  function fireworks(c, f, t, first) {
    if (first) Object.assign(f, { s: [{ age: 0 }, { age: 0 }, { age: 0 }], ink: 0, wait: 0, salvo: 0, kind: 0 });
    c.fade(224);
    const s = f.s.find(q => !q.age);
    if (f.wait) f.wait--;
    else if (s) {
      const x = 256 + (c.rnd(3) << 8), y = 256 + (c.rnd(3) << 8);
      s.c = [x, y, 620 + c.rnd8()];
      s.kind = f.kind = (f.kind + 1 + c.rnd(4)) % 5; s.age = 1;
      s.c1 = s.c2 = fresh(c, f);
      if (s.kind === TWO) s.c2 = fresh(c, f);
      if (s.kind === WILLOW) s.c1 = s.c2 = [255, 120, 0];
      if (f.salvo) f.wait = --f.salvo ? 16 : 120;
      else if (c.rnd8() < 40) { f.salvo = 2; f.wait = 50; }
      else f.wait = 70 + c.rnd(75);
    }
    for (const q of f.s) if (q.age) shell(c, q);
  }

  const PIPE_CELLS = 84;
  function pipes(c, s, t, first) {
    const taken = p => p === 255 || c.px[p * 3] + c.px[p * 3 + 1] + c.px[p * 3 + 2] > 0, room = p => [0, 1, 2, 3, 4, 5].filter(d => !taken(step6(p, d))).length;
    const light = (pipe, i, v) => { const p = s.path[i]; c.put(div(p, 25), div(p, 5) % 5, p % 5, deep(s.hue, pipe, v)); };
    const findWay = () => {
      const a = s.from[s.n], add = p => { s.path[s.i++] = p; c.px[p * 3] = 1; };
      if (s.i === a) { let p, tries = 30; s.dir = c.rnd(6); do p = c.rnd(125); while (taken(p) || (room(p) < 4 && --tries)); add(p); return false; }
      for (let cells = 10; cells--;) {
        if (s.i - a === s.len) { s.from[++s.n] = s.i; return true; }
        const p = s.path[s.i - 1]; let best = 0, go = 0, to = 0;
        for (let d = 0; d < 6; d++) {
          const q = step6(p, d); if (taken(q)) continue;
          const v = 1 + room(q) * 2 + (d === s.dir ? 3 : 0) + c.rnd(4); if (v > best) { best = v; go = d; to = q; }
        }
        if (!best) { while (s.i > a) c.px[s.path[--s.i] * 3] = 0; if (!(++s.k & 7)) s.len--; return false; }
        s.dir = go; add(to);
      }
      return false;
    };
    if (first) Object.assign(s, { path: [], from: [0], all: 0, len: 0 });
    if (!s.all) { c.clear(); s.hue = c.rnd16(); s.n = s.at = s.out = s.k = s.i = 0; s.all = c.rnd(12) ? 3 : 4; }
    if (s.out) {
      if (++s.k < (s.out === 1 ? 70 : 4)) return;
      s.k = 0; let any = false;
      for (let i = 0; i < s.n; i++) {
        const a = s.from[i] + s.out - 1, end = s.from[i + 1];
        if (a < end) light(i, a, 255);
        if (a <= end) { if (s.out > 1) light(i, a - 1, 0); any = true; }
      }
      s.out++; if (!any) s.all = 0;
      return;
    }
    if (s.at === s.from[s.n]) {
      if (s.n === s.all) { s.out = 1; return; }
      if (!s.len) s.len = div(PIPE_CELLS, s.all) - c.rnd(4);
      if (!findWay()) return;
      s.len = s.k = 0; s.pace = 6 + c.rnd(4);
    }
    const a = s.from[s.n - 1], i = s.at, p = s.path;
    s.k++; light(s.n - 1, i, div(s.k * 255, s.pace));
    if (i) light(s.n - 1 - (i === a), i - 1, 255 - div(s.k * (i <= a + 1 || p[i] - p[i - 1] !== p[i - 1] - p[i - 2] ? 85 : 135), s.pace));
    if (s.k === s.pace) { s.k = 0; s.at++; }
  }

  function wave(c, s, t, first) {
    if (first) Object.assign(s, { to: [9500, 9500], mid: [9500, 9500], at: [9500, 9500], side: c.rnd(2) });
    if (u16(t * 25) < 400) { s.to[0] = 8500 + c.rnd8() * 11; s.to[1] = 5000 + c.rnd8() * 32; }
    for (let i = 0; i < 2; i++) { s.mid[i] += div(s.to[i] - s.mid[i], 48); s.at[i] += div(s.mid[i] - s.at[i], 48); }
    c.clear();
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const k = j - 2, u = sin16(i * 12000 + k * k * 900 - t * 25) + 256 >> 1, e = 40 + ((u * u >> 8) * (s.at[0] >> 6) >> 6);
      const x = s.side ? i : 4 - i; let col = [0, 8 + ((e >> 2) * (s.at[1] >> 6) >> 8), 110 + (e >> 3)];
      if (u > 170) col = mix(col, [140, 210, 240], clamp8((u - 170) * noise(j * 230, x * 230, t >> 2) >> 6));
      c.max(x, j, e >> 8, col, qs(~e)); c.max(x, j, (e >> 8) + 1, col, qs(e));
    }
  }

  const SNAKE_MAX = 30, SNAKE_MIN = 4;
  const cell = c => [div(c, 25) << 8, div(c, 5) % 5 << 8, c % 5 << 8];
  const step6 = (c, d) => { const w = [25, 5, 1][d >> 1], q = div(c, w) % 5; return d & 1 ? (q ? c - w : 255) : (q < 4 ? c + w : 255); };
  const cellGap = (a, b) => { const p = cell(a), q = cell(b); return Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) + Math.abs(p[2] - q[2]) >> 8; };
  const snakeOn = (s, c) => s.c.indexOf(c) >= 0 && s.c.indexOf(c) + 1 < s.len;
  function snakeFood(c, s) {
    let tries = 0;
    const on = s.c.filter((v, i) => i > 2 && i + cellGap(s.c[0], v) < s.len).slice(0, 8), behind = () => on.some(v => cellGap(s.c[0], v) + cellGap(v, s.food) === cellGap(s.c[0], s.food));
    do s.food = c.rnd(125); while (snakeOn(s, s.food) || ((cellGap(s.food, s.c[0]) < 3 || (s.len >= s.goal && !behind())) && ++tries < 40));
    s.foodAge = 0;
  }
  const snakeGoal = c => { const r = c.rnd(100); return r < 3 ? 255 : r < 56 ? 4 + c.rnd(2) : r < 78 ? 10 + c.rnd(4) : 18 + c.rnd(8); };
  function snakeStep(c, s) {
    const far = cellGap(s.c[0], s.food), careless = s.len >= s.goal;
    let best = 255, bestScore = 255, bestDir = 0, crash = false;
    for (let d = 0; d < 6; d++) {
      const n = step6(s.c[0], d);
      if (n === 255 || n === s.c[1]) continue;
      const gap = cellGap(n, s.food), on = snakeOn(s, n);
      if (on && !(careless && gap < far)) continue;
      let exits = 0;
      for (let e = 0; e < 6; e++) { const m = step6(n, e); if (m !== 255 && m !== s.c[0] && !snakeOn(s, m)) exits++; }
      const score = on ? gap * 8 - 1 : gap * 8 + c.rnd(4) + (d === s.dir ? 0 : 4) + (exits || careless ? 0 : 120);
      if (score < bestScore) { bestScore = score; best = n; bestDir = d; crash = on; }
    }
    if (best === 255) return false;
    s.c.unshift(best); s.c.length = SNAKE_MAX + 2; s.dir = bestDir; s.hit = crash;
    return true;
  }
  function snake(c, s, t, first) {
    if (first || s.end > 130) { Object.assign(s, { c: Array(SNAKE_MAX + 2).fill(62), len: SNAKE_MIN, k: 0, end: 0, dir: 0, hit: false, goal: snakeGoal(c) }); snakeFood(c, s); snakeStep(c, s); }
    let won = s.goal === 255 && s.len === SNAKE_MAX;
    const frames = Math.max(8, 15 - (s.len >> 2));
    if (!s.end) {
      if (++s.k >= frames) {
        s.k = 0;
        if (s.c[0] === s.food) { if (s.len < SNAKE_MAX) s.len++; won = s.goal === 255 && s.len === SNAKE_MAX; if (!won) snakeFood(c, s); }
        if (won || s.hit || !snakeStep(c, s)) s.end = 1;
        if (s.end) s.k = frames;
      }
    } else {
      if (!won || !(t & (s.end < 48 ? 48 : s.end > 70 && s.end < 100 ? 48 : 0))) s.end++;
      if (s.end > 48) {
        const full = won && s.end < 100, r = (s.end - 48) * (won ? 12 : 6), h = cell(s.c[0]).map(v => v >> 8), col = mix([255, 150, 0], [255, 0, 0], Math.min(r, 255));
        if (!full) c.fade(225);
        if (full || (!won && r < 270)) each((x, y, z) => {
          const d = dist((x - h[0]) ** 2 + (y - h[1]) ** 2 + (z - h[2]) ** 2);
          if (full) c.put(x, y, z, hue(u16(d * 240 - t * 40), clamp8((r - d) * 8))); else c.max(x, y, z, col, glow(d - r, GLOW(44)));
        });
        return;
      }
    }
    c.clear();
    if (s.end && !won && !(div(s.end - 1, 12) & 1)) return;
    const f = s.end ? 255 : div(s.k * 255, frames);
    for (let i = s.len; i >= 0; i--) {
      const d = i ? (i - 1) * 256 + f : 0;
      const col = won && i < s.end ? hue(i * 4000 - t * 40) : s.end && !won && !i ? [255, 70, 0] : mix([0, 255, 0], [0, 115, 5], Math.min(d, 255));
      let p = cell(s.c[i]);
      if (i === 0 || i === s.len) { const a = cell(s.c[i || 1]), b = cell(s.c[i ? i - 1 : 0]); p = a.map((v, j) => v + (div(b[j] - v, 4) * f >> 6)); }
      c.splat(p[0], p[1], p[2], col);
    }
    if (!s.end) {
      if (s.foodAge < 250) s.foodAge += 10;
      const p = cell(s.food);
      c.splat(p[0], p[1], p[2], [255, 0, 0], scale8(190 + (sin8(u16(t * 98) >> 8) >> 1), s.foodAge));
    }
  }

  const FLAME = [2, 3, 5, 10, 20];
  function flames(c, s, t, first) {
    if (first) { s.at = c.rnd16(); s.e = [{ wait: 40 }, { wait: 90 }]; }
    const rise = u16((t * 3 >> 2) + s.at);
    const tall = 255 - noise(rise, 3000, 500);
    for (let z = 0; z < N; z++) {
      const w = u16((rise >> 1) - z * 40), cx = (noise(w, 8000, 0) - 128) * z >> 5, cy = (noise(w, 20000, 0) - 128) * z >> 5, top = 212 - z * 13 - (tall * z * z >> 5);
      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
        const dx = (x - 2) * 16 - cx, dy = (y - 2) * 16 - cy, d = dx * dx + dy * dy;
        const h = d > 3000 ? 0 : top - (d * FLAME[z] >> 5) + ((noise(x * 170 + 900, y * 170 + 700, u16(z * 130 - rise)) - 128) * 3 >> 2);
        c.put(x, y, z, fire(h < 0 ? 0 : Math.min(h, 158 - z * 12)));
      }
    }
    for (const e of s.e) {
      if (e.wait) {
        if (--e.wait) continue;
        e.x = 384 + c.rnd8(); e.y = 384 + c.rnd8(); e.z = 512; e.vx = c.rnd(9) - 4; e.vy = c.rnd(9) - 4;
      }
      e.x += e.vx; e.y += e.vy; e.z += 17;
      c.splat(e.x, e.y, e.z, [255, 120, 0], e.z < 1024 ? 255 : 255 - (e.z - 1024));
      if (e.z > 1270) e.wait = 30 + c.rnd(90);
    }
  }

  const SWAP_ORDER = [1, 6, 7, 1], GAP = 6, FLIGHT = 44, HOLD = 24;
  function swapPlace(face, i, j) {
    if (face & 8) i = 4 - i;
    if (face & 16) j = 4 - j;
    if (face & 32) [i, j] = [j, i];
    const a = i << 8, b = j << 8, w = face & 4 ? 1024 : 0, ax = face & 3;
    return ax === 0 ? [w, a, b] : ax === 1 ? [a, w, b] : [a, b, w];
  }
  function swapNext(c, s) {
    s.from = s.to; s.a = s.b; s.b = fresh(c, s);
    do s.to = c.rnd8() & 63; while ((s.to & 3) === 3 || (s.to & 7) === (s.from & 7));
    s.step = SWAP_ORDER[c.rnd(4)]; s.frame = 0;
  }
  function swap(c, s, t, first) {
    if (first) { s.to = 1; s.ink = 0; s.b = fresh(c, s); swapNext(c, s); s.step = 1; }
    c.fade(190);
    const { a, b } = s;
    let o = 0;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const f = s.frame - HOLD - o * GAP, p = swapPlace(s.from, i, j), q = swapPlace(s.to, i, j);
      o += s.step; if (o >= 25) o -= 25;
      if (f <= 0) c.max(p[0] >> 8, p[1] >> 8, p[2] >> 8, a);
      else if (f >= FLIGHT) c.max(q[0] >> 8, q[1] >> 8, q[2] >> 8, b);
      else {
        const e = ease8(div(f * 255, FLIGHT)), m = p.map((v, k) => v + (q[k] - v >> 8) * e);
        c.dot(m[0], m[1], m[2], mix(a, b, clamp8(e * 4 - 384)), 28);
      }
    }
    if (++s.frame >= HOLD + 24 * GAP + FLIGHT) swapNext(c, s);
  }

  const step1 = (c, a) => { const b = a + c.rnd(3) - 1; return b < 0 || b >= N ? a : b; };
  function newDrop(c, d) { d.x = c.rnd(N); d.y = c.rnd(N); d.z = 930 + c.rnd8() * 2; d.speed = 22 + c.rnd(9); d.tint = c.rnd(50); }
  function storm(c, s, t, first) {
    if (first) { Object.assign(s, { d: [], bx: [], by: [], sx: [], sy: [], f: 0, bolt: 0, next: 130 }); for (let i = 0; i < 9; i++) { const d = {}; newDrop(c, d); d.z = c.rnd16() & 1023; s.d.push(d); } }
    c.fade(222);
    let v = 0;
    if (s.next) s.next--;
    else {
      if (!s.f) {
        s.bolt = c.rnd(3); let x = c.rnd(N), y = c.rnd(3);
        for (let z = 4; z >= 0; z--) { s.bx[z] = x; s.by[z] = y; x = step1(c, x); y = step1(c, y); }
        s.sz = 1 + c.rnd(2);
        const top = s.bx[s.sz + 1], away = top > 2 ? -1 : 1;
        s.sx[0] = top + away; s.sy[0] = step1(c, s.by[s.sz + 1]);
        s.sx[1] = s.sx[0] + away; s.sy[1] = step1(c, s.sy[0]);
      }
      const f = s.f++;
      v = f < 4 ? 255 : f < 9 ? 120 : f < 14 ? 255 : 255 - (f - 13) * 9;
      if (f === 41) { v = 0; s.f = 0; s.next = 230 + c.rnd8(); }
    }
    for (const d of s.d) {
      d.z -= d.speed;
      const col = [0, d.tint, 255];
      if (d.z > 0) { if (d.z < 960) c.splat(d.x << 8, d.y << 8, d.z, col); continue; }
      c.max(d.x, d.y, 0, [0, 110, 255]);
      c.max(d.x + 1, d.y, 0, col, 110); c.max(d.x - 1, d.y, 0, col, 110); c.max(d.x, d.y + 1, 0, col, 110); c.max(d.x, d.y - 1, 0, col, 110);
      newDrop(c, d);
    }
    const w = t >> 2;
    for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
      const l = 70 + (noise(u16(x * 150 + w), y * 150, u16(t >> 4)) * 3 >> 3);
      c.put(x, y, 4, dim(mix([160, 172, 195], [225, 235, 255], v), add8(l, v - (v >> 2))));
    }
    if (v && s.bolt) {
      const col = [215, 225, 255];
      for (let z = 0; z < N; z++) c.max(s.bx[z], s.by[z], z, col, v);
      c.max(s.sx[0], s.sy[0], s.sz, col, scale8(v, 170)); c.max(s.sx[1], s.sy[1], s.sz - 1, col, scale8(v, 120));
    }
  }

  const bump = (d, fall) => { if (d < 0) return 0; if (d < 90) return ease8(div(d * 17, 6)); d = d - 90 >> 3; return d < fall ? ease8(255 - div(d * 255, fall)) : 0; };
  const HEART = [4, 14, 31, 31, 10], SMALL = [0, 4, 14, 14, 0];
  function heart(c, s, t, first) {
    if (first) Object.assign(s, { at: 0, len: 0 });
    let ph = u16(t - s.at);
    if (first || ph >= s.len) { s.at = u16(s.at + s.len); ph = u16(ph - s.len); s.len = 1120 + c.rnd(80); s.len += c.rnd(80); s.force = 225 + c.rnd(31); }
    const b = scale8(add8(bump(ph - 130, 32), scale8(bump(ph - 420, 70), 175)), s.force);
    each((x, y, z) => {
      const small = SMALL[z] >> x & 1, rest = 150 + scale8(105, b);
      c.put(x, y, z, [!(HEART[z] >> x & 1) ? 0 : y === 2 ? rest : y & 1 ? small ? rest : b : small && b > 128 ? (b - 128) * 2 : 0, 0, 0]);
    });
  }

  function fold(c, s, t, first) {
    if (first) { Object.assign(s, { axis: [0, 1, 2], flip: [0, 0, 0], t: 0, pace: 118, rest: 0, stay: 42, was: c.rnd16() }); s.hue = u16(s.was + 16384); }
    const turn = s.rest ? 16384 : (s.t >> 4) * ((s.t >> 4) + 255 >> 1) >> 2, cs = cos16(turn), sn = sin16(turn);
    for (let b = 0; b < N; b++) {
      const col = hue(u16(s.was + ((s.hue - s.was << 16 >> 16) * clamp8(div(s.rest * 64 - (4 - b) * 256, 2)) >> 8)));
      for (let a = 0; a < N; a++) {
        const q = dim(col, a * cs + b * sn > 1150 ? 0 : glow(b * cs - a * sn, GLOW(255))), p = [];
        p[s.axis[0]] = s.flip[0] ? 4 - a : a; p[s.axis[1]] = s.flip[1] ? 4 - b : b;
        for (let i = 0; i < N; i++) { p[s.axis[2]] = i; c.put(p[0], p[1], p[2], q); }
      }
    }
    if (!s.rest && (s.t += s.pace) < 4096) return;
    if (++s.rest < s.stay) return;
    s.t = s.rest = 0; s.was = s.hue; const d = 11000 + c.rnd16() % 13000; s.hue = u16(s.hue + (c.rnd8() & 1 ? d : -d)); s.pace = 108 + c.rnd(20); s.stay = 36 + c.rnd(13);
    const x = s.axis[0], y = s.flip[0], way = c.rnd(3);
    s.axis[0] = s.axis[1]; s.flip[0] = s.flip[1] ? 0 : 1; s.axis[1] = x; s.flip[1] = y;
    if (way) { [s.axis[0], s.axis[2]] = [s.axis[2], s.axis[0]]; s.flip[0] = way - 1; }
  }

  function boxes(c, s, t, first) {
    if (first) { s.hue = s.old = c.rnd16(); s.step = s.f = s.corner = 0; }
    const e = s.f < 8 ? ease8(s.f * 32) : 255, size = s.step < 3 ? (s.step + 1) * 256 + e + (e >> 7) : (7 - s.step) * 256 - e - (e >> 7);
    const edge = [[], [], []], inside = [[], [], []];
    for (let a = 0; a < 3; a++) for (let i = 0; i < N; i++) {
      const q = (s.corner >> a & 1 ? 4 - i : i) << 8, d = q - size, far = Math.abs(d) > 255 ? 0 : qs(255 - Math.abs(d));
      edge[a][i] = q === 0 ? 255 : far; inside[a][i] = d <= 0 ? 255 : far;
    }
    const h = s.step < 3 ? s.old + Math.floor(u16(s.hue - s.old) * (s.step * 256 + e) / 768) : s.hue;
    each((x, y, z) => {
      const xy = scale8(edge[0][x], edge[1][y]), xi = Math.max(scale8(edge[0][x], inside[1][y]), scale8(inside[0][x], edge[1][y]));
      c.put(x, y, z, hue(h + (x + y + z) * 900, Math.max(scale8(xy, inside[2][z]), scale8(xi, edge[2][z]))));
    });
    if (++s.f < (s.step === 2 ? 30 : 15)) return;
    s.f = 0;
    if (++s.step === 3) { const k = c.rnd(7); s.corner = k >= s.corner ? k + 1 : k; }
    if (s.step === 6) { s.step = 0; s.old = s.hue; s.hue = u16(s.hue + 14000 + c.rnd16() % 16384); }
  }

  function tornado(c, s, t, first) {
    c.clear();
    if (first) Object.assign(s, { at: Array.from({ length: N }, () => [0, 0]), to: [0, 0], a: 0, w: 1150, walk: 1, wind: 1 });
    if (!--s.walk) { s.walk = 45 + c.rnd(80); for (let k = 0; k < 2; k++) s.to[k] = (c.rnd(100) - 50) * 64; }
    if (!--s.wind) { s.wind = 90 + c.rnd(120); s.gw = 750 + c.rnd(250) * 4; }
    s.w += Math.trunc((s.gw - s.w) / 32); s.a = u16(s.a + s.w);
    let to = s.to;
    for (let z = 0; z < N; z++) {
      const at = s.at[z], r = (16 + z * 28) * (74 + (s.w >> 5)) >> 7, col = [0, 10 + z * 45, 195 + z * 15];
      const mid = at.map((v, k) => { at[k] = v + Math.trunc((to[k] - v) / 16); return 512 + (Math.trunc(at[k] / 16) * (8 - z) >> 3); }); to = at;
      for (let i = 0, v = 255; i < 4; i++, v = v * 5 >> 3) for (let arm = 0; arm < 2; arm++) {
        const u = u16(s.a - z * 7800 - i * 4200 + arm * 32768);
        c.splat(mid[0] + (sin16(u) * r >> 6), mid[1] + (cos16(u) * r >> 6), z << 8, col, v);
      }
    }
  }

  function atom(c, s, t, first) {
    if (first) { s.shades = c.rnd16(); s.three = c.rnd8() < 64; }
    c.fade(226);
    const a = u8(t * 30 >> 8), u = cos8(a) >> 1, v = sin8(a) >> 1, r = rotation(u16(t >> 1), u16(t * 3 >> 3), 0);
    const electron = (x, y, z, col) => { const p = turn(r, x, y, z); c.dot(p[0], p[1], p[2], col, 28); };
    electron(u, v, 0, deep(s.shades, 0)); electron(v, 0, u, deep(s.shades, 1));
    if (s.three) electron(0, u, v, deep(s.shades, 2));
    c.put(2, 2, 2, dim([255, 235, 200], 230 + div(sin16(t * 22), 11)));
  }

  const drift = (c, s, t, first) => { if (first) s.start = c.rnd16(); return u16(s.start + t + (t >> 1)); };

  function breathe(c, s, t, first) {
    const col = hue(drift(c, s, t, first)), ph = t % 9600, a = ph < 3840 ? div(ph * 32768, 3840) : 32768 - div((ph - 3840) * 32768, 5760), r = 365 + ((sin16(a - 16384) + 255) * 402 >> 8);
    each((x, y, z) => { const X = x - 2, Y = y - 2, Z = z - 2; c.put(x, y, z, dim(col, clamp8(r - dist(X * X + Y * Y + Z * Z) * 8))); });
  }

  function pulse(c, s, t, first) {
    const h = drift(c, s, t, first), a = u16(t * 11); let n = 0;
    if (first) s.twinkle = Array.from({ length: 10 }, () => ({ f: 0 }));
    let more = c.rnd8() < noise(u16(t >> 3), h, 0) >> 2;
    for (const w of s.twinkle) {
      w.light = 0;
      if (!w.f) { if (!more) continue; more = false; w.at = c.rnd(125); w.speed = 3 + c.rnd(8); w.peak = 110 + c.rnd(146); }
      w.f += w.speed; if (w.f > 255) w.f = 0;
      if (w.f) w.light = scale8(ease8(w.f < 64 ? w.f * 4 : 255 - div((w.f - 64) * 4, 3)), w.peak);
    }
    each((x, y, z) => {
      const X = x - 2, Y = y - 2, Z = z - 2, q = 1000 + (sin16(a - dist(X * X + Y * Y + Z * Z) * 100) * 7 >> 2) + (X * 11 + Y * 5 + Z * 19 & 31);
      let v = q >> 3; for (const w of s.twinkle) if (w.at === n) v = add8(v, scale8(v, w.light) * 3 >> 2);
      n++; c.put(x, y, z, hue(u16(h + X * 1300 + Z * 1700 - Y * 900), v));
    });
  }

  // the packings of the firmware: a letter for the piece in every cell, and the colours of the pieces
  const PACKS = [['IICCCHIICDHEEFDAAEDDABBGGIMLLCHMMFDHHFFFJAEKKABGGKMMPLLRQPLORQPOOJBEKKJBGNNRPPVVRQWVOSQWXUJTYUUJTNNURWWVVSQWXOSSXXXSTYYYTTYNU', '0110233103102021301233201'],
    ['EDDDCEEDCCEGFICAHFIBAFFBBKKDLMKELLMGGLICAHHIJAHFBBQKOMMQGOOOQGLIJAHNNJPRRJJSKXWMQQWWOTTYWVPTNNVPURRRSSXXXSSXWYTTYYYPUNVVPUUUV', '2230130101221330321210201'],
    ['AABIHABBIHCBDDGCCCDGEEEFFAKKIHLBKIHLJDDGCJJFGEJEFFAKKIHLNMMMLLQRGOJQRPOOQPPUUUVMNNYVMTNYVWOXRRPOXQQSUUVVWTNYYWTTYWWTXRSPXXSSS', '1023320211233103210232130']];
  function tetris(c, s, t, first) {
    if (first || s.gone === N) Object.assign(s, { hue: c.rnd16(), turn: c.rnd(24), piece: 255, k: 11, lift: 0, gone: 0 });
    const [cells, colours] = PACKS[s.turn >> 3], piece = i => cells.charCodeAt(i) - 65; s.k = s.k + 1 & 255;
    if (s.k === (s.piece < 25 ? 8 : 12)) {
      s.k = 0;
      if (s.piece === 25) s.gone++;
      else if (s.lift) s.lift--;
      else if ((s.piece = s.piece + 1 & 255) === 25) s.k = 200;
      else s.lift = N - 1 - div(cells.indexOf(String.fromCharCode(65 + s.piece)), 25);
    }
    c.clear();
    for (let i = 0; i < 125; i++) {
      const p = piece(i), z = div(i, 25) - s.gone + (p === s.piece ? s.lift : 0); if (p > s.piece || z < 0 || z >= N) continue;
      let x = div(i, 5) % 5, y = i % 5; if (s.turn & 1) x = 4 - x; if (s.turn & 2) y = 4 - y; if (s.turn & 4) [x, y] = [y, x];
      c.put(x, y, z, deep(s.hue, +colours[p]));
    }
  }

  const MODES = [
    { name: 'Rainbow', draw: rainbow }, { name: 'Pulse', draw: pulse }, { name: 'DNA', draw: dna }, { name: 'Fireworks', draw: fireworks },
    { name: 'Wave', draw: wave }, { name: 'Snake', draw: snake }, { name: 'Fire', draw: flames }, { name: 'Swap', draw: swap },
    { name: 'Storm', draw: storm }, { name: 'Heart', draw: heart }, { name: 'Fold', draw: fold }, { name: 'Breathe', draw: breathe },
    { name: 'Boxes', draw: boxes }, { name: 'Tornado', draw: tornado }, { name: 'Atom', draw: atom }, { name: 'Pipes', draw: pipes },
    { name: 'Tetris', draw: tetris }];
  // a firmware newer than this page may have more modes: they get a number and a plain picture
  const mode = id => MODES[id] || { name: 'Animation ' + (id + 1), draw: null };

  // Runs one mode in steps of 16 ms, like the cube.
  class Player {
    constructor(seed) { this.c = new C.engine.Canvas(seed || 1 + Math.floor(Math.random() * 65535)); this.play(null); }
    play(draw, param) { this.draw = draw; this.s = {}; this.param = param; this.t = 0; this.n = 0; this.first = true; this.c.clear(); }
    step() {
      if (!this.draw) return;
      if (!this.first) this.t += 16;
      this.draw(this.c, this.s, this.t, this.first, this.param); this.first = false; this.n++;
    }
    get px() { return this.c.px; }
  }

  // What is on show. One item goes and the next one comes as on the cube: layer by layer from the bottom to the top.
  // By itself it runs freely. With the reports of a cube it draws the picture the cube shows at that moment: the same seed of the
  // random generator and the same number of pictures give the same animation.
  const SWEEP = 16, RATE = 16e3 / 266880;                    // the cube's pictures per ms
  class Show {
    constructor(seed) { this.player = new Player(seed); this.px = new Uint8Array(375); this.comes = SWEEP; this.goes = 0; this.before = null; this.free(); }
    free() { this.seed = null; this.chase = null; this.sign = 0; this.out = null; this.ticks = null; }
    play(draw, param, cut) {
      if (cut) { this.before = null; this.comes = SWEEP; this.goes = 0; } else if (!this.before) this.before = this.player.px.slice();
      this.free(); this.draw = draw; this.param = param; this.player.play(draw, param);
    }
    step() {
      if (this.before && ++this.goes < SWEEP) return;
      if (this.before) { this.before = null; this.comes = this.goes = 0; }
      this.player.step(); if (this.comes < SWEEP) this.comes++;
    }
    // run: seed, time, sweep and sign from the STATUS answer that came at `now` (ms)
    report(run, now) {
      const at = (run.sweep & 128 ? (run.sweep & 63) - SWEEP : run.time / 16 + 1) + .5, guess = this.want(now);
      if (this.seed !== null && (run.seed !== this.seed || at < guess - 30)) this.play(this.draw, this.param);
      if (this.seed === null) { this.seed = run.seed; this.player.play(this.draw, this.param); this.player.c.rng = run.seed; this.at = at; }
      // answers come late by a varying time, so the furthest one is the best
      else this.at = at > guess || run.sign || this.sign || at < guess - 6 ? at : guess + (at - guess) * .05;
      this.since = now; this.sign = run.sign; this.out = run.sweep & 64 ? (run.sweep & 63) : null;
    }
    want(now) { return this.sign ? this.at : this.at + (now - this.since) * RATE; }
    follow(now) {
      const tick = Math.floor(now * RATE), n = this.ticks === null ? 1 : Math.min(tick - this.ticks, 60), want = Math.floor(this.want(now)); this.ticks = tick;
      if (!n) return false;                                  // a fast screen: nothing new yet
      for (let i = 0; i < n; i++) {
        if (this.before) { this.goes += want + SWEEP > this.goes + 1 ? 2 : 1; if (this.goes < SWEEP) continue; this.before = null; this.comes = this.goes = 0; }
        if (this.out !== null) this.goes = Math.min(SWEEP, Math.max(this.goes, Math.floor(this.out + (now - this.since) * RATE))); else if (this.goes) this.goes--;
        if (this.comes < SWEEP && want > 0 && !this.sign) this.comes += want > this.comes + 1 ? 2 : 1;
        if (want - this.player.n > 600) this.player.step();  // far behind: goes on by itself until the other one is there
      }
      this.comes = Math.min(SWEEP, this.comes);
      if (want - this.player.n <= 600) { while (this.player.n < want) this.player.step(); return true; }
      if (!this.chase) { this.chase = new Player(); this.chase.play(this.draw, this.param); this.chase.c.rng = this.seed; }
      const end = performance.now() + 7;
      while (this.chase.n < want && (this.chase.n & 63 || performance.now() < end)) this.chase.step();
      if (this.chase.n >= want) { this.player = this.chase; this.chase = null; }
      return true;
    }
    picture() {
      const px = this.before || this.player.px, way = (n, z) => Math.max(0, Math.min(1, (n * 43 - z * 107) / 256));
      if (this.comes >= SWEEP && !this.goes) return px;
      for (let z = 0; z < N; z++) { const v = Math.sqrt(Math.min(way(this.comes, z), 1 - way(this.goes, z))); for (let i = z * 3; i < 375; i += 15) for (let k = 0; k < 3; k++) this.px[i + k] = px[i + k] * v; }
      return this.px;
    }
  }
  Object.assign(C, { MODES, mode, Player, Show, RATE });
})(globalThis.LedCube = globalThis.LedCube || {});
