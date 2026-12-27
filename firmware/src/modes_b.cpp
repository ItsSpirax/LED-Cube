#include "modes.h"

// ---------------- rainbow ----------------
// One turn of the colour circle laid across the cube, the bands bend into shells and back. Every 6 to 12 s the colours glide into another
// direction: clearly another one, never back the way they came, and never mostly from front to back.
// With it they flow a little faster or slower, in turn.
struct RainbowS { int16_t to[4], mid[4], at[4]; uint16_t hue, wait; };       // hue per cell along x, y and z; hue per 16 frames
void modeRainbow(uint32_t t, bool first) {
  RainbowS &s = state<RainbowS>();
  if (first) s.hue = rnd16();
  if (!s.wait--) {
    s.wait = 360 + (rnd8() * 3 >> 1);
    int16_t u[3]; int32_t dot;
    do {
      uint16_t yaw = rnd16(), tilt = rnd16(); int16_t flat = cos16(tilt);
      u[0] = mul8(flat, cos16(yaw)); u[1] = mul8(flat, sin16(yaw)); u[2] = sin16(tilt); dot = 0;
      for (uint8_t a = 0; a < 3; a++) dot += (int32_t)s.to[a] * u[a];
    } while (abs(u[1]) > 160 || dot < -350000 || dot > 1000000);              // 1769472 = the same direction
    for (uint8_t a = 0; a < 3; a++) s.to[a] = u[a] * 27;
    s.to[3] = ((first ? rnd(2) : s.to[3] < 3328) ? 3650 : 2500) + rnd(36) * 16;
    if (first) for (uint8_t a = 0; a < 4; a++) s.mid[a] = s.at[a] = s.to[a];
  }
  int16_t bend = sin16(t * 5 >> 1) * 3, *g = s.at;
  for (uint8_t a = 0; a < 4; a++) { glide(s.mid[a], s.to[a], 24); glide(g[a], s.mid[a], 24); }
  uint16_t h[3][N];                                           // hue share of every x, y and z
  for (uint8_t a = 0; a < 3; a++)
    for (int8_t i = -2; i <= 2; i++) h[a][i + 2] = g[a] * i + bend * (i * i);
  uint16_t base = s.hue += g[3] >> 4;
  uint8_t *p = &px[0][0][0][0];
  for (uint8_t x = 0; x < N; x++)
    for (uint8_t y = 0; y < N; y++) {
      uint16_t b = base + h[0][x] + h[1][y];
      for (uint8_t z = 0; z < N; z++, p += 3) *(Rgb *)p = hue(b + h[2][z]);
    }
}

// ---------------- fire ----------------
// A campfire: wide and yellow at the bottom, red at the edges, with tongues and a tip that sways, jumps up and down and lets go of embers.
struct Ember { int16_t x, y, z; int8_t vx, vy; uint8_t wait; };
struct Fire { Ember e[2]; uint16_t at; };
void modeFire(uint32_t t, bool first) {
  Fire &s = state<Fire>();
  if (first) s.at = rnd16();                     // a different fire every time
  Ember *e = s.e;
  uint16_t rise = (t * 3 >> 2) + s.at;
  static const uint8_t EDGE[N] PROGMEM = {2, 3, 5, 10, 20};  // how fast it cools from the middle outwards, per layer
  uint8_t tall = 255 - noise(rise, 3000, 500);                // how far the tip has come down
  for (uint8_t z = 0; z < N; z++) {
    uint16_t w = (rise >> 1) - z * 40;                        // it sways, the higher the more and the later
    int8_t cx = (noise(w, 8000, 0) - 128) * z >> 5, cy = (noise(w, 20000, 0) - 128) * z >> 5;   // 1/16 cell
    uint8_t edge = pgm_read_byte(&EDGE[z]), most = 158 - z * 12;   // orange, deeper towards the top
    int16_t top = 212 - z * 13 - (int16_t)((uint16_t)tall * (uint8_t)(z * z) >> 5);
    for (int8_t x = 0; x < N; x++)
      for (int8_t y = 0; y < N; y++) {
        int8_t dx = (x - 2) * 16 - cx, dy = (y - 2) * 16 - cy;
        uint16_t d = dx * dx + dy * dy;
        int16_t h = d > 3000 ? 0 : top - (int16_t)(d * edge >> 5) + ((noise(x * 170 + 900, y * 170 + 700, z * 130 - rise) - 128) * 3 >> 2);
        uint8_t i = h < 0 ? 0 : h > most ? most : h; put(x, y, z, pal(PAL_FIRE, i, i << 4));
      }
  }
  for (uint8_t i = 0; i < 2; i++, e++) {
    if (first) e->wait = 40 + i * 50;
    if (e->wait) {
      if (--e->wait) continue;
      e->x = 384 + rnd8(); e->y = 384 + rnd8(); e->z = 512; e->vx = rnd(9) - 4; e->vy = rnd(9) - 4;
    }
    e->x += e->vx; e->y += e->vy; e->z += 17;
    splat(e->x, e->y, e->z, {255, 120, 0}, e->z < 1024 ? 255 : 255 - (e->z - 1024));
    if (e->z > 1270) e->wait = 30 + rnd(90);
  }
}

// ---------------- storm ----------------
#define DROPS 9
struct Drop { uint8_t x, y; int16_t z; uint8_t speed, tint; };
struct Storm { Drop d[DROPS]; uint8_t bx[5], by[5], sx[2], sy[2], sz; uint16_t next; uint8_t f, bolt; };
static void newDrop(Drop &d) { d.x = rnd(N); d.y = rnd(N); d.z = 930 + rnd8() * 2; d.speed = 22 + rnd(9); d.tint = rnd(50); }
static uint8_t step1(uint8_t a) { uint8_t b = a + rnd(3) - 1; return b >= N ? a : b; }
void modeStorm(uint32_t t, bool first) {
  Storm &s = state<Storm>();
  if (first) { for (Drop &d : s.d) { newDrop(d); d.z = rnd16() & 1023; } s.next = 130; }
  fadeAll(222);
  // lightning: two pulses 140 ms apart, then an afterglow. Every third time or so only the cloud lights up.
  uint8_t v = 0;
  if (s.next) s.next--;
  else {
    if (!s.f) {
      s.bolt = rnd(3); uint8_t x = rnd(N), y = rnd(3);
      for (int8_t z = 4; z >= 0; z--) { s.bx[z] = x; s.by[z] = y; x = step1(x); y = step1(y); }
      s.sz = 1 + rnd(2);
      s.sx[0] = s.bx[s.sz + 1] + (s.bx[s.sz + 1] > 2 ? -1 : 1); s.sy[0] = step1(s.by[s.sz + 1]);
      s.sx[1] = s.sx[0] + (s.bx[s.sz + 1] > 2 ? -1 : 1); s.sy[1] = step1(s.sy[0]);
    }
    uint8_t f = s.f++;
    v = f < 4 ? 255 : f < 9 ? 120 : f < 14 ? 255 : 255 - (f - 13) * 9;
    if (f == 41) { v = 0; s.f = 0; s.next = 230 + rnd8(); }
  }
  for (Drop &d : s.d) {
    d.z -= d.speed;
    Rgb c = {0, d.tint, 255};
    if (d.z > 0) { if (d.z < 960) splat(d.x << 8, d.y << 8, d.z, c); continue; }
    maxV(d.x, d.y, 0, {0, 110, 255});
    maxV(d.x + 1, d.y, 0, c, 110); maxV(d.x - 1, d.y, 0, c, 110); maxV(d.x, d.y + 1, 0, c, 110); maxV(d.x, d.y - 1, 0, c, 110);
    newDrop(d);
  }
  uint16_t w = t >> 2;
  for (uint8_t x = 0; x < N; x++)
    for (uint8_t y = 0; y < N; y++) {
      uint8_t n = noise(x * 150 + w, y * 150, t >> 4), l = 70 + (n * 3 >> 3);
      Rgb c = mix({160, 172, 195}, {225, 235, 255}, v);
      put(x, y, 4, dim(c, add8(l, v - (v >> 2))));
    }
  if (v && s.bolt) {
    const Rgb c = {215, 225, 255};
    for (uint8_t z = 0; z < N; z++) maxV(s.bx[z], s.by[z], z, c, v);
    maxV(s.sx[0], s.sy[0], s.sz, c, scale8(v, 170)); maxV(s.sx[1], s.sy[1], s.sz - 1, c, scale8(v, 120));
  }
}

// ---------------- corner boxes ----------------
// A wire cube of 2 x 2 x 2 in a corner grows to full size and shrinks into another corner. Smaller would look like switched off.
struct Box { uint16_t hue, old; uint8_t step, f, corner; };
void modeBoxes(uint32_t, bool first) {
  Box &s = state<Box>();
  if (first) { s.hue = rnd16(); s.old = s.hue; }
  // steps 0..2 grow, 3..5 shrink. Each one moves for 8 frames, then rests; longer on the full cube.
  uint8_t e = s.f < 8 ? ease8(s.f * 32) : 255;
  uint16_t size = (s.step < 3 ? (s.step + 1) * 256 + e + (e >> 7) : (7 - s.step) * 256 - e - (e >> 7));
  uint8_t edge[3][N], in[3][N];                  // nearness to an end plane, and to the inside, per axis
  for (uint8_t a = 0; a < 3; a++)
    for (uint8_t i = 0; i < N; i++) {
      int16_t q = (s.corner >> a & 1 ? 4 - i : i) << 8, d = q - size;
      uint8_t far = d > 255 || d < -255 ? 0 : qs(255 - abs(d));
      edge[a][i] = q == 0 ? 255 : far; in[a][i] = d <= 0 ? 255 : far;
    }
  uint16_t h = s.step < 3 ? s.old + (uint32_t)(uint16_t)(s.hue - s.old) * (uint16_t)(s.step * 256 + e) / 768 : s.hue;   // new colour while it grows
  uint8_t *p = &px[0][0][0][0];
  for (uint8_t x = 0; x < N; x++)
    for (uint8_t y = 0; y < N; y++) {
      uint8_t xy = scale8(edge[0][x], edge[1][y]), xi = scale8(edge[0][x], in[1][y]), yi = scale8(in[0][x], edge[1][y]);
      if (yi > xi) xi = yi;
      for (uint8_t z = 0; z < N; z++, p += 3) {
        uint8_t v = scale8(xy, in[2][z]), u = scale8(xi, edge[2][z]);
        if (u > v) v = u;
        *(Rgb *)p = hue(h + (x + y + z) * 900U, v);
      }
    }
  if (++s.f < (s.step == 2 ? 30 : 15)) return;
  s.f = 0;
  if (++s.step == 3) { uint8_t c = rnd(7); s.corner = c >= s.corner ? c + 1 : c; }
  if (s.step == 6) { s.step = 0; s.old = s.hue; s.hue += 14000 + rnd16() % 16384; }
}

// ---------------- atom ----------------
// Two electrons, one time in four three, with tails round a white core, on rings at right angles that slowly turn. Where the rings cross, the electrons pass
// a quarter turn apart. Every start has other colours.
static void electron(const Rot &r, int8_t x, int8_t y, int8_t z, Rgb c) { P3 p = turn(r, x, y, z); dot(p.x, p.y, p.z, c, 28); }
void modeAtom(uint32_t t, bool first) {
  struct Atom { uint16_t shades; bool three; } &s = state<Atom>();
  if (first) { s.shades = rnd16(); s.three = rnd8() < 64; }
  fadeAll(226);
  uint8_t a = t * 30 >> 8;
  int8_t u = cos8(a) >> 1, v = sin8(a) >> 1;
  Rot r = rotation(t >> 1, t * 3 >> 3, 0);
  electron(r, u, v, 0, deep(s.shades, 0));
  electron(r, v, 0, u, deep(s.shades, 1));
  if (s.three) electron(r, 0, u, v, deep(s.shades, 2));
  put(2, 2, 2, dim({255, 235, 200}, 230 + sin16(t * 22) / 11));
}
