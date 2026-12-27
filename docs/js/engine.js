// The drawing part of the cube's own engine, rebuilt so that the picture on the page moves like the one in the glass.
// Same integer maths, same tables. px holds [x][y][z][rgb]; x left to right, y front to back, z bottom to top.
// Positions: 256 = one LED apart. Angles and hues: 65536 = full turn. Light = value squared.
(function (C) {
  'use strict';
  const N = 5, QS = new Uint8Array(256), DIST = new Uint8Array(65);
  for (let i = 0; i < 256; i++) QS[i] = Math.round(255 * Math.sin(i / 255 * Math.PI / 2));
  for (let i = 0; i < 65; i++) DIST[i] = Math.min(255, Math.round(32 * Math.sqrt(i)));
  const WHEEL = [255, 0, 0, 249, 111, 0, 224, 157, 0, 203, 177, 0, 169, 189, 0, 84, 180, 10, 38, 170, 62, 0, 163, 93,
    0, 157, 118, 0, 140, 155, 0, 85, 237, 126, 0, 254, 179, 0, 248, 221, 0, 229, 246, 0, 176, 255, 0, 100];
  const FIRE = [0, 0, 0, 30, 0, 0, 60, 0, 0, 95, 0, 0, 130, 10, 0, 165, 28, 0, 200, 50, 0, 230, 78, 0,
    255, 108, 0, 255, 134, 0, 255, 160, 0, 255, 182, 8, 255, 202, 24, 255, 220, 50, 255, 235, 90, 255, 245, 130];

  const u8 = v => v & 255, u16 = v => v & 65535, i8 = v => v << 24 >> 24, div = (a, b) => Math.trunc(a / b);
  const qs = f => QS[f & 255];
  const scale8 = (v, s) => v * s + v >> 8;
  const add8 = (a, b) => Math.min(255, a + b), clamp8 = v => v < 0 ? 0 : v > 255 ? 255 : v;
  const mix8 = (a, b, f) => u8(a + ((b - a) * f >> 8));
  const mix = (a, b, f) => [mix8(a[0], b[0], f), mix8(a[1], b[1], f), mix8(a[2], b[2], f)];
  const dim = (c, v) => [scale8(c[0], v), scale8(c[1], v), scale8(c[2], v)];
  const at3 = (p, i) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2]];
  function sin16(a) { a = u16(a); const q = a >> 8, v = qs(q & 64 ? ~(a >> 6) : a >> 6); return q & 128 ? -v : v; }
  const cos16 = a => sin16(a + 16384);
  function sin8(a) { a = u8(a); const v = qs(a & 64 ? ~(a << 2) : a << 2) >> 1; return a & 128 ? -v : v; }
  const cos8 = a => sin8(a + 64);
  const ease8 = f => { const s = qs(f); return scale8(s, s); };
  const dist = n => DIST[n];
  const GLOW = w => div(65280, w);
  const glow = (d, k) => { const a = Math.abs(d) * k; return a > 65535 ? 0 : qs(255 - (a >> 8)); };
  function hash3(x, y, z) { let h = u8(x * 73 + 41); h ^= h >> 3; h = u8((h + y) * 157); h ^= h >> 4; h = u8((h + z) * 97); h ^= h >> 3; h = u8(h * 181); return h ^ h >> 4; }
  function noise(x, y, z) {
    const X = x >> 8, Y = y >> 8, Z = z >> 8, fx = ease8(x), fy = ease8(y), fz = ease8(z), v = [];
    const h = (a, b, c) => hash3(u8(a), u8(b), u8(c));
    for (let i = 0; i < 2; i++) v[i] = mix8(mix8(h(X, Y, Z + i), h(X + 1, Y, Z + i), fx), mix8(h(X, Y + 1, Z + i), h(X + 1, Y + 1, Z + i), fx), fy);
    const r = mix8(v[0], v[1], fz);
    return r < 64 ? 0 : r > 191 ? 255 : (r - 64) * 2;
  }
  function hue(h, v = 255) { h = u16(h); const i = h >> 12, c = mix(at3(WHEEL, i), at3(WHEEL, i + 1 & 15), u8(h >> 4)); return v < 255 ? dim(c, v) : c; }
  const DEEP = [255, 0, 0, 255, 45, 0, 255, 0, 45, 190, 0, 0,
    0, 175, 0, 75, 175, 0, 0, 170, 65, 0, 115, 0,
    0, 0, 255, 0, 85, 250, 75, 0, 255, 0, 0, 180,
    255, 145, 0, 225, 165, 0, 255, 0, 170, 170, 0, 255];
  function deep(shades, i, v = 255) { i = i + shades & 3; return dim(at3(DEEP, i * 4 + (shades >> 8 + i * 2 & 3)), v); }
  function fresh(c, s) { s.ink = s.ink + 1 + c.rnd(3) & 255; return deep(c.rnd16() << 2 & 65535, s.ink); }
  const fire = i => mix(at3(FIRE, i >> 4), at3(FIRE, (i >> 4) + 1 & 15), u8(i << 4));
  const m7 = (a, b) => i8(a * b + 64 >> 7);
  function rotation(yaw, pitch, roll) {
    const h = a => div(a, 2), sy = h(sin16(yaw)), cy = h(cos16(yaw)), sp = h(sin16(pitch)), cp = h(cos16(pitch)), sr = h(sin16(roll)), cr = h(cos16(roll));
    const a = m7(sp, sr), b = m7(sp, cr);
    return [m7(cy, cr) - m7(sy, a), -m7(sy, cp), m7(cy, sr) + m7(sy, b), m7(sy, cr) + m7(cy, a), m7(cy, cp), m7(sy, sr) - m7(cy, b), -m7(cp, sr), sp, m7(cp, cr)].map(i8);
  }
  const turn = (m, x, y, z) => [0, 3, 6].map(i => 512 + (m[i] * x + m[i + 1] * y + m[i + 2] * z >> 4));

  // One cube of light and the random numbers behind it.
  class Canvas {
    constructor(seed) { this.px = new Uint8Array(375); this.rng = seed || 1; }
    rnd16() { let s = this.rng; s ^= u16(s << 7); s ^= s >> 9; s ^= u16(s << 8); return this.rng = s; }
    rnd8() { const s = this.rnd16(); return u8((s >> 8) + s); }
    rnd(n) { return this.rnd8() * n >> 8; }
    clear() { this.px.fill(0); }
    fade(keep) { const p = this.px; for (let i = 0; i < 375; i++) p[i] = p[i] * keep >> 8; }
    put(x, y, z, c) { this.px.set(c, x * 75 + y * 15 + z * 3); }
    max(x, y, z, c, v = 255) {
      if (x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N) return;
      const p = this.px, i = x * 75 + y * 15 + z * 3;
      for (let k = 0; k < 3; k++) { const u = scale8(c[k], v); if (u > p[i + k]) p[i + k] = u; }
    }
    // a point of light between the LEDs
    splat(x, y, z, c, v = 255) {
      const cx = x >> 8, cy = y >> 8, cz = z >> 8;
      for (let i = 0; i < 2; i++) {
        const wx = scale8(qs(i ? x : ~x), v);
        for (let j = 0; j < 2; j++) {
          const w = scale8(wx, qs(j ? y : ~y));
          for (let k = 0; k < 2; k++) { const u = scale8(w, qs(k ? z : ~z)); if (u >= 7) this.max(cx + i, cy + j, cz + k, c, u); }
        }
      }
    }
    // a crisper one, dark at a distance of one LED
    dot(x, y, z, c, gain) {
      const s = [x, y, z].map(p => { const a = u8(p), b = 255 - a; return [a * a >> 2, b * b >> 2]; });
      for (let i = 0; i < 8; i++) {
        const d = s[0][i >> 2] + s[1][i >> 1 & 1] + s[2][i & 1];
        if (d < 16384) this.max((x >> 8) + (i >> 2), (y >> 8) + (i >> 1 & 1), (z >> 8) + (i & 1), c, Math.min(255, div(16384 - d, 64) * gain >> 4));
      }
    }
    // a soft ball, dark at distance r
    ball(m, r, c) {
      const r4 = r > 1020 ? 255 : r < 64 ? 16 : r >> 2, k = div(65280, r4);
      const part = d => { const a = Math.abs(d) >> 2; if (a >= r4) return 65535; const s = a * (k >> 8) + (a * (k & 255) >> 8); return s * s; };
      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) for (let z = 0; z < N; z++) {
        const s = part(x * 256 - m[0]) + part(y * 256 - m[1]) + part(z * 256 - m[2]);
        if (s < 65536) { const v = 255 - (s >> 8); if (v) this.max(x, y, z, c, v); }
      }
    }
  }
  C.engine = { N, u8, u16, div, qs, scale8, add8, clamp8, mix, dim, at3, sin16, cos16, sin8, cos8, ease8, dist, GLOW, glow, noise, hue, deep, fresh, fire, rotation, turn, Canvas };
})(globalThis.LedCube = globalThis.LedCube || {});
