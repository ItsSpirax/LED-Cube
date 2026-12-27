#include "modes.h"

// tornado: a swaying funnel, narrow at the floor, wide at the top
// The tip goes to random places, every layer runs after the one below, so the funnel bends. The wind gets stronger and weaker.
struct Tornado { int16_t at[N][2], to[2]; uint16_t a, w, gw; uint8_t walk, wind; };   // places in 1/4096 cell from the middle, w = turn per frame
void modeTornado(uint32_t, bool first) {
  Tornado &s = state<Tornado>();
  clearAll();
  if (first) { memset(&s, 0, sizeof s); s.w = 1150; s.walk = s.wind = 1; }
  if (!--s.walk) { s.walk = 45 + rnd(80); for (uint8_t k = 0; k < 2; k++) s.to[k] = (rnd(100) - 50) * 64; }
  if (!--s.wind) { s.wind = 90 + rnd(120); s.gw = 750 + rnd(250) * 4; }
  s.w += (int16_t)(s.gw - s.w) / 32; s.a += s.w;
  int16_t *to = s.to;
  uint16_t q = s.a;
  for (uint8_t z = 0; z < N; z++, q -= 7800) {
    int16_t *at = s.at[z], mid[2];
    for (uint8_t k = 0; k < 2; k++) { glide(at[k], to[k], 16); mid[k] = 512 + (at[k] / 16 * (8 - z) >> 3); }   // the wide top stays in the cube
    to = at;
    uint8_t r = (16 + z * 28) * (uint8_t)(74 + (s.w >> 5)) >> 7;                       // 1/64 cell, wider when it is fast
    Rgb c = {0, (uint8_t)(10 + z * 45), (uint8_t)(195 + z * 15)};      // dark blue to cyan
    for (uint8_t i = 0, v = 255; i < 4; i++, v = v * 5 / 8)
      for (uint8_t arm = 0; arm < 2; arm++) {
        uint16_t u = q - i * 4200 + (arm ? 32768U : 0);
        splat(mid[0] + (sin16(u) * r >> 6), mid[1] + (cos16(u) * r >> 6), z << 8, c, v);
      }
  }
}

// heartbeat: a solid red heart, three layers deep. With every "lub-dub" it bulges out to the front and the back
static uint8_t bump(int16_t d, uint8_t fall) {   // up in 90 ms, down in fall * 8 ms
  if (d < 0) return 0;
  if (d < 90) return ease8(d * 17 / 6);
  d = (d - 90) / 8;
  return d < fall ? ease8(255 - d * 255U / fall) : 0;
}
// no two beats are quite the same: 1.12 to 1.28 s, mostly near 1.2, and a little stronger or weaker
struct Heart { uint16_t at, len; uint8_t force; };
void modeHeart(uint32_t t, bool first) {
  static const uint8_t ROW[N] PROGMEM = {4, 14, 31, 31, 10}, SMALL[N] PROGMEM = {0, 4, 14, 14, 0};
  Heart &s = state<Heart>();
  if (first) s.at = s.len = 0;
  int16_t ph = (uint16_t)t - s.at;
  if (first || ph >= (int16_t)s.len) { s.at += s.len; ph -= s.len; s.len = 1120 + rnd(80); s.len += rnd(80); s.force = 225 + rnd(31); }
  uint8_t b = scale8(add8(bump(ph - 130, 32), scale8(bump(ph - 420, 70), 175)), s.force);
  uint8_t rest = 150 + scale8(105, b), outer = b > 128 ? (b - 128) * 2 : 0;
  uint8_t *p = &px[0][0][0][0];
  for (int8_t x = 0; x < N; x++)
    for (int8_t y = 0; y < N; y++)
      for (int8_t z = 0; z < N; z++, p += 3) {   // whole in the middle, small next to it; a beat fills those up and then reaches the outer layers
        bool small = pgm_read_byte(SMALL + z) >> x & 1;
        p[0] = !(pgm_read_byte(ROW + z) >> x & 1) ? 0 : y == 2 ? rest : y & 1 ? small ? rest : b : small ? outer : 0;
        p[1] = p[2] = 0;
      }
}

// A colour that starts anywhere and wanders round the circle in 44 s
static uint16_t wander(uint32_t t, bool first) {
  uint16_t &start = state<uint16_t>();
  if (first) start = rnd16();
  return start + t + (t >> 1);
}

// breathing: a small ball in the centre grows for 4 s until it fills the cube, and shrinks back for 6 s
void modeBreathe(uint32_t t, bool first) {
  Rgb c = hue(wander(t, first));
  uint16_t ph = t % 9600;
  uint16_t a = ph < 3840 ? (uint32_t)ph * 128 / 15 : 32768 - (uint32_t)(ph - 3840) * 256 / 45;
  int16_t r = 365 + (int16_t)((sin16(a - 16384) + 255) * 402L >> 8);   // 1/256 cell. The edge is one cell wide: in a slower fade the steps of faint LEDs show
  uint8_t *p = &px[0][0][0][0];
  for (int8_t x = -2; x <= 2; x++) for (int8_t y = -2; y <= 2; y++) for (int8_t z = -2; z <= 2; z++, p += 3)
    *(Rgb *)p = dim(c, clamp8(r - dist(x * x + y * y + z * z) * 8));
}

// pulse: the whole cube glows, never dark. A soft swell runs from the centre outwards every 6 s, neighbouring colours flow across.
// LEDs flash up in their own colour and fade again, each with its own speed and brightness. How often comes and goes, from none to 10 at once
#define TWINKLES 10
struct Pulse { uint16_t start; struct { uint8_t at, f, speed, peak, light; } twinkle[TWINKLES]; };   // start belongs to wander(); f 0 = free
void modePulse(uint32_t t, bool first) {
  uint16_t h = wander(t, first), a = t * 11;
  Pulse &s = state<Pulse>();
  bool more = rnd8() < noise(t >> 3, h, 0) >> 2;
  for (uint8_t i = 0; i < TWINKLES; i++) {
    auto &w = s.twinkle[i];
    if (!w.f) {
      w.light = 0;
      if (!more) continue;
      more = false; w.at = rnd(125); w.speed = 3 + rnd(8); w.peak = 110 + rnd(146);
    }
    uint8_t f = w.f + w.speed;
    w.f = f < w.f ? 0 : f;
    w.light = w.f ? scale8(ease8(f < 64 ? f * 4 : 255 - (uint8_t)(f - 64) * 4 / 3), w.peak) : 0;
  }
  uint8_t n = 0;
  uint8_t *p = &px[0][0][0][0];
  for (int8_t x = -2; x <= 2; x++) for (int8_t y = -2; y <= 2; y++) for (int8_t z = -2; z <= 2; z++, p += 3) {
    // each LED is up to 4 steps ahead, so they do not all change at the same moment: no visible stairs
    int16_t q = 1000 + (sin16(a - dist(x * x + y * y + z * z) * 100U) * 7 >> 2) + ((x * 11 + y * 5 + z * 19) & 31);
    uint8_t v = q >> 3;
    for (uint8_t i = 0; i < TWINKLES; i++) if (s.twinkle[i].at == n) v = add8(v, scale8(v, s.twinkle[i].light) * 3 >> 2);   // up to 3 times the light of the glow, so it swells with it
    n++;
    *(Rgb *)p = hue(h + x * 1300 + z * 1700 - y * 900, v);
  }
}

// tetris: solid pieces of five drop step by step and fill the cube without a gap. Then it sinks through the floor, layer by layer.
struct TetrisS { uint16_t hue; uint8_t turn, piece, lift, k, gone; };   // turn: which packing, how turned. lift = cells the piece still has to fall
void modeTetris(uint32_t, bool first) {
  // packings, layer by layer from the bottom: number of the piece + 32 * colour. Equal colours never touch
  static const uint8_t PACK[3][125] PROGMEM = {
    {  8,   8,  34,  34,  34,  39,   8,   8,  34,   3,  39,  68,  68, 101,   3,   0,   0,  68,   3,   3,   0,  33,  33, 102, 102,
       8,  76,  11,  11,  34,  39,  76,  76, 101,   3,  39,  39, 101, 101, 101, 105,   0,  68,  42,  42,   0,  33, 102, 102,  42,
      76,  76,  47,  11,  11,  17, 112,  47,  11,  78,  17, 112,  47,  78,  78, 105,  33,  68,  42,  42, 105,  33, 102,  13,  13,
      17,  47,  47, 117, 117,  17, 112,  86, 117,  78,  50, 112,  86,  23, 116, 105,  83,  56, 116, 116, 105,  83,  13,  13, 116,
      17,  86,  86, 117, 117,  50, 112,  86,  23,  78,  50,  50,  23,  23,  23,  50,  83,  56,  56,  56,  83,  83,  56,  13, 116},
    { 36,   3,   3,   3,  98,  36,  36,   3,  98,  98,  36,   6, 101,   8,  98,  64,  39, 101,   8,  65,  64, 101, 101,  65,  65,
      74,  74,   3,  75,  44,  74,  36,  75,  75,  44,   6,   6,  75,   8,  98,  64,  39,  39,   8,  41,  64,  39, 101,  65,  65,
     112,  74, 110,  44,  44, 112,   6, 110, 110, 110, 112,   6,  75,   8,  41,  64,  39, 109, 109,  41,  15,  81,  81,  41,  41,
      50,  74,  23,  86,  44, 112, 112,  86,  86, 110,  83,  83,  56,  86,  21,  15,  83, 109, 109,  21,  15,  52,  81,  81,  81,
      50,  50,  23,  23,  23,  50,  50,  23,  86,  56,  83,  83,  56,  56,  56,  15,  52, 109,  21,  21,  15,  52,  52,  52,  21},
    { 32,  32,   1,  40,  71,  32,   1,   1,  40,  71,  66,   1,  99,  99,   6,  66,  66,  66,  99,   6, 100, 100, 100,  69,  69,
      32,  74,  74,  40,  71, 107,   1,  74,  40,  71, 107,  41,  99,  99,   6,  66,  41,  41,  69,   6, 100,  41, 100,  69,  69,
      32,  74,  74,  40,  71, 107,  45, 108, 108, 108, 107, 107,  80,  49,   6,  14,  41,  80,  49, 111,  14,  14,  80, 111, 111,
     116, 116, 116,  85, 108,  45,  45,  24,  85, 108,  83,  45,  24,  85,  54,  14, 119,  49,  49, 111,  14, 119,  80,  80,  18,
     116, 116,  85,  85,  54,  83,  45,  24,  24,  54,  83,  83,  24,  54,  54,  83, 119,  49,  18, 111, 119, 119,  18,  18,  18}};
  TetrisS &s = state<TetrisS>();
  if (first || s.gone == N) { s.hue = rnd16(); s.turn = rnd(24); s.piece = 255; s.k = 11; s.lift = s.gone = 0; }
  const uint8_t *cell = PACK[s.turn >> 3];
  bool next = false;
  if (++s.k == (s.piece < 25 ? 8 : 12)) {
    s.k = 0;
    if (s.piece == 25) s.gone++;
    else if (s.lift) s.lift--;
    else if (++s.piece == 25) s.k = 200;                     // full: 1 s until it comes round to 12
    else next = true;
  }
  clearAll();
  for (uint8_t z = 0; z < N; z++) for (uint8_t i = 0; i < N; i++) for (uint8_t j = 0; j < N; j++) {
    uint8_t b = pgm_read_byte(cell++), p = b & 31, x = i, y = j, up = z - s.gone;
    if (p > s.piece) continue;
    if (p == s.piece) { if (next) { next = false; s.lift = N - 1 - z; } up += s.lift; }
    if (up >= N) continue;
    if (s.turn & 1) x = 4 - x;
    if (s.turn & 2) y = 4 - y;
    if (s.turn & 4) { uint8_t q = x; x = y; y = q; }
    put(x, y, up, deep(s.hue, b >> 5));
  }
}
