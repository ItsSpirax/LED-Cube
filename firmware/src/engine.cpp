#include "engine.h"
#pragma GCC optimize("O2")

// ---------------- frame buffers and refresh (the interrupt is in engine_asm.S) ----------------
extern "C" {
  uint8_t px[N][N][N][3];
  uint8_t planes[2][N][8][10];                   // [buffer][layer][plane, brightest first][byte in shift order]
  volatile uint8_t showBuf, swapPending, passes;
  uint8_t subPass;
  uint8_t *scanPtr;
  uint16_t readLayer(const uint8_t *src, uint8_t *lv);
  void writeLayer(const uint8_t *lv, uint8_t *dst, uint8_t scale);
}
uint8_t stateMem[STATE_BYTES];
uint16_t master = 256;
uint8_t sweepIn = SWEEP, sweepOut;
static uint16_t level;                           // light of the layer being worked on, 0..256
uint16_t rngState = 0x1D2B;

// outputs off before anything else, even before the variables are set up
extern "C" void __attribute__((naked, used, section(".init3"))) outputsOff() {
  PORTB = _BV(2); DDRB = _BV(1) | _BV(2) | _BV(3) | _BV(5);
  PORTD = 0; DDRD = LAYER_BITS;
}

void engineBegin() {
  for (uint8_t i = 0; i < 80; i++) { PORTB |= _BV(5); PORTB &= ~_BV(5); }   // empty the chips: data is low
  PORTB |= _BV(3); PORTB &= ~_BV(3);
  // start as if plane 4 of the top layer were on show: the next interrupt runs into the bottom layer
  scanPtr = &planes[0][N - 1][4][0];
  GPIOR0 = 15; GPIOR1 = 1 << 6;
  uint8_t s = SREG; cli();
  TCCR2A = _BV(WGM21); TCCR2B = _BV(CS22);       // clear on match, 64 cycles per tick
  OCR2A = TAIL_TICKS - 1; TCNT2 = 0; TIFR2 = _BV(OCF2A); TIMSK2 = _BV(OCIE2A);
  SREG = s;
}

// Colour balance of one LED: green and blue lose light, more of it the more red is mixed in. Returns the light taken away.
static inline uint8_t balance(uint8_t r, uint8_t &g, uint8_t &b) {
  // one rounding for both parts: rounded separately, faint amber kept too much green
  uint8_t dg = (g * (256 - PURE_G) + (r < g ? r : g) * (PURE_G - WHITE_G) + 128U) >> 8;
  uint8_t db = (b * (256 - PURE_B) + (r < b ? r : b) * (PURE_B - WHITE_B) + 128U) >> 8;
  g -= dg; b -= db; return (dg >> 1) + (db >> 1);
}
// The 75 levels of a layer in the order of readLayer: 5x R2 RGB1 BGR0 for x = 0..4, then 5x BGR4 RGB3 BG2 for x = 4..0
static uint16_t balanceLayer(uint8_t *f) {
  uint8_t *k = f + 67; uint16_t cut = 0;
  for (uint8_t x = 0; x < N; x++, f += 7, k -= 8)
    cut += balance(f[0], k[7], k[6]) + balance(f[1], f[2], f[3]) + balance(f[6], f[5], f[4]) + balance(k[2], k[1], k[0]) + balance(k[3], k[4], k[5]);
  return cut * 2;
}

// Overall light below full. Values are rounded, and a faint LED (brightest colour under 12 of 255) loses less than a bright one, so
// that tails and glows do not vanish at the low levels. All three colours of an LED get the same factor: its hue stays.
static uint16_t dimLed(uint8_t &r, uint8_t &g, uint8_t &b) {
  uint8_t m = r > g ? r : g; if (b > m) m = b;
  if (!m) return 0;
  uint16_t f = level, lift = (f * (256 - f) >> 8) * 3 >> 1;
  f += m < 12 ? lift : lift * 12 / m; if (f > 256) f = 256;
  r = (r * f + 128) >> 8; g = (g * f + 128) >> 8; b = (b * f + 128) >> 8;
  return (uint16_t)r + g + b;
}
static uint16_t dimLayer(uint8_t *f) {           // same order as balanceLayer
  uint8_t *k = f + 67; uint16_t sum = 0;
  for (uint8_t x = 0; x < N; x++, f += 7, k -= 8)
    sum += dimLed(f[0], k[7], k[6]) + dimLed(f[1], f[2], f[3]) + dimLed(f[6], f[5], f[4]) + dimLed(k[2], k[1], k[0]) + dimLed(k[3], k[4], k[5]);
  return sum;
}

// How far a layer is on its way, 0..256: each one takes 6 frames and starts 2.5 frames after the one below
static uint16_t swept(uint8_t frames, uint8_t z) {
  int16_t v = frames * 43 - z * 107;
  return v < 0 ? 0 : v > 256 ? 256 : v;
}

void commit() {
  uint8_t lv[75];
  while (swapPending) {}
  uint8_t b = showBuf ^ 1;
  for (uint8_t z = 0; z < N; z++) {
    uint16_t sum = readLayer(&px[0][0][z][0], lv);
    sum -= balanceLayer(lv);
    uint16_t in = swept(sweepIn, z), out = 256 - swept(sweepOut, z);
    level = (uint32_t)master * (in < out ? in : out) >> 8;
    if (level < 256) sum = dimLayer(lv);
    uint16_t f = 256;                            // factor in 1/256
    if (sum > LAYER_LIMIT) {                     // 256 * limit / sum, long division
      uint16_t r = LAYER_LIMIT; f = 0;
      for (uint8_t i = 0; i < 8; i++) { r <<= 1; f <<= 1; if (r >= sum) { r -= sum; f |= 1; } }
    }
    writeLayer(lv, &planes[b][z][0][0], f - 1);
  }
  swapPending = 1;
}

// ---------------- numbers ----------------
const uint8_t QS[256] PROGMEM = {
  0, 2, 3, 5, 6, 8, 9, 11, 13, 14, 16, 17, 19, 20, 22, 24, 25, 27, 28, 30, 31, 33, 34, 36, 38, 39, 41, 42, 44, 45, 47, 48,
  50, 51, 53, 55, 56, 58, 59, 61, 62, 64, 65, 67, 68, 70, 71, 73, 74, 76, 77, 79, 80, 82, 83, 85, 86, 88, 89, 91, 92, 94, 95, 96,
  98, 99, 101, 102, 104, 105, 107, 108, 109, 111, 112, 114, 115, 116, 118, 119, 121, 122, 123, 125, 126, 127, 129, 130, 132, 133, 134, 136, 137, 138, 140, 141,
  142, 143, 145, 146, 147, 149, 150, 151, 152, 154, 155, 156, 157, 159, 160, 161, 162, 164, 165, 166, 167, 168, 169, 171, 172, 173, 174, 175, 176, 178, 179, 180,
  181, 182, 183, 184, 185, 186, 187, 188, 190, 191, 192, 193, 194, 195, 196, 197, 198, 199, 200, 201, 202, 203, 203, 204, 205, 206, 207, 208, 209, 210, 211, 212,
  213, 213, 214, 215, 216, 217, 218, 218, 219, 220, 221, 222, 222, 223, 224, 225, 225, 226, 227, 228, 228, 229, 230, 230, 231, 232, 232, 233, 234, 234, 235, 235,
  236, 237, 237, 238, 238, 239, 239, 240, 241, 241, 242, 242, 243, 243, 243, 244, 244, 245, 245, 246, 246, 247, 247, 247, 248, 248, 248, 249, 249, 249, 250, 250,
  250, 251, 251, 251, 251, 252, 252, 252, 252, 253, 253, 253, 253, 253, 254, 254, 254, 254, 254, 254, 254, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255,
};
// 32 * sqrt(n)
static const uint8_t DIST[65] PROGMEM = {0, 32, 45, 55, 64, 72, 78, 85, 91, 96, 101, 106, 111, 115, 120, 124, 128, 132, 136, 139, 143, 147, 150, 153, 157, 160, 163, 166, 169, 172, 175, 178, 181, 184, 187, 189, 192, 195, 197, 200, 202, 205, 207, 210, 212, 215, 217, 219, 222, 224, 226, 229, 231, 233, 235, 237, 239, 242, 244, 246, 248, 250, 252, 254, 255};
uint8_t dist(uint8_t n) { return pgm_read_byte(&DIST[n]); }

int16_t sin16(uint16_t a) {
  uint8_t f = a >> 6, q = a >> 8;
  if (q & 64) f = ~f;
  int16_t v = qs(f);
  return q & 128 ? -v : v;
}
int8_t sin8(uint8_t a) {
  uint8_t f = a << 2;
  if (a & 64) f = ~f;
  uint8_t v = qs(f) >> 1;
  return a & 128 ? -v : v;
}
uint8_t ease8(uint8_t f) { uint8_t s = qs(f); return scale8(s, s); }   // sine squared

void glide(int16_t &at, int16_t to, uint8_t n) { at += (to - at) / n; }

int16_t mul8(int16_t a, int16_t b) { return (int32_t)a * b >> 8; }

uint16_t rnd16() {                               // xorshift 7 9 8, all 65535 values
  uint16_t s = rngState;
  s ^= s << 7; s ^= s >> 9; s ^= s << 8;
  return rngState = s;
}
uint8_t rnd8() { uint16_t s = rnd16(); return (uint8_t)(s >> 8) + (uint8_t)s; }

static inline uint16_t sqr(uint8_t a) { return (uint16_t)a * a; }

static uint8_t hash3(uint8_t x, uint8_t y, uint8_t z) {
  uint8_t h = x * 73 + 41; h ^= h >> 3; h = (h + y) * 157; h ^= h >> 4; h = (h + z) * 97; h ^= h >> 3; h *= 181;
  return h ^ h >> 4;
}
uint8_t noise(uint16_t x, uint16_t y, uint16_t z) {
  uint8_t X = x >> 8, Y = y >> 8, Z = z >> 8, fx = ease8(x), fy = ease8(y), fz = ease8(z), v[2];
  for (uint8_t i = 0; i < 2; i++)
    v[i] = mix8(mix8(hash3(X, Y, Z + i), hash3(X + 1, Y, Z + i), fx), mix8(hash3(X, Y + 1, Z + i), hash3(X + 1, Y + 1, Z + i), fx), fy);
  uint8_t r = mix8(v[0], v[1], fz);              // mostly 64..191, stretched to the full range
  return r < 64 ? 0 : r > 191 ? 255 : (r - 64) * 2;
}

// The colour wheel: 16 colours, evenly spaced and matched in brightness with a camera on the real cube.
static const uint8_t WHEEL[48] PROGMEM = {
  255, 0, 0, 249, 111, 0, 224, 157, 0, 203, 177, 0,
  169, 189, 0, 84, 180, 10, 38, 170, 62, 0, 163, 93,
  0, 157, 118, 0, 140, 155, 0, 85, 237, 126, 0, 254,
  179, 0, 248, 221, 0, 229, 246, 0, 176, 255, 0, 100};
Rgb rgbAt(const uint8_t *p, uint8_t i) { p += i * 3; return {pgm_read_byte(p), pgm_read_byte(p + 1), pgm_read_byte(p + 2)}; }
Rgb hue(uint16_t h, uint8_t v) {
  Rgb c = pal(WHEEL, h >> 8, h >> 4);
  return v < 255 ? dim(c, v) : c;
}
static const uint8_t DEEP[48] PROGMEM = {                    // four shades each of red, green, blue, and gold to violet
  255, 0, 0, 255, 45, 0, 255, 0, 45, 190, 0, 0,
  0, 175, 0, 75, 175, 0, 0, 170, 65, 0, 115, 0,
  0, 0, 255, 0, 85, 250, 75, 0, 255, 0, 0, 180,
  255, 145, 0, 225, 165, 0, 255, 0, 170, 170, 0, 255};
Rgb deep(uint16_t shades, uint8_t i, uint8_t v) {
  i = (i + (uint8_t)shades) & 3;
  for (uint8_t n = i; n--;) shades >>= 2;
  return dim(rgbAt(DEEP, i * 4 + ((shades >> 8) & 3)), v);
}
Rgb fresh(uint8_t &last) { last += 1 + rnd(3); return deep(rnd16() << 2, last); }
Rgb mix(Rgb a, Rgb b, uint8_t f) { return {mix8(a.r, b.r, f), mix8(a.g, b.g, f), mix8(a.b, b.b, f)}; }
Rgb pal(const uint8_t *p, uint8_t i, uint8_t f) { i >>= 4; return mix(rgbAt(p, i), rgbAt(p, (i + 1) & 15), f); }
const uint8_t PAL_FIRE[48] PROGMEM = {
  0, 0, 0,  30, 0, 0,  60, 0, 0,  95, 0, 0,  130, 10, 0,  165, 28, 0,  200, 50, 0,  230, 78, 0,
  255, 108, 0,  255, 134, 0,  255, 160, 0,  255, 182, 8,  255, 202, 24,  255, 220, 50,  255, 235, 90,  255, 245, 130};

// ---------------- drawing ----------------
// p = max(p, c * v) for one LED, about 33 cycles
#define MUL(c) "mul " c ", %[v] \n add r0, " c " \n adc r1, %[z] \n"
#define MAX1(i, c) MUL(c) "ldd r0, %a[p]+" i " \n cp r0, r1 \n brsh 1f \n std %a[p]+" i ", r1 \n1: \n"
#define BLEND(m) asm volatile("clr %[z] \n" m("0", "%[r]") m("1", "%[g]") m("2", "%[b]") "clr r1" : [z] "=&r"(z) : [p] "b"(p), [r] "r"(c.r), [g] "r"(c.g), [b] "r"(c.b), [v] "r"(v) : "r0", "memory")
static inline __attribute__((always_inline)) void maxP(uint8_t *p, Rgb c, uint8_t v) { uint8_t z; BLEND(MAX1); }
void maxV(uint8_t x, uint8_t y, uint8_t z, Rgb c, uint8_t v) { if (x < N && y < N && z < N) maxP(at(x, y, z), c, v); }

// Sine and cosine weights: light is value squared, so it stays constant while the point moves.
void splat(int16_t x, int16_t y, int16_t z, Rgb c, uint8_t v) {
  int8_t cx = x >> 8, cy = y >> 8, cz = z >> 8;
  if ((uint8_t)(cx + 1) > N || (uint8_t)(cy + 1) > N || (uint8_t)(cz + 1) > N) return;
  uint8_t wy[2] = {qs(~(uint8_t)y), qs(y)}, wz[2] = {qs(~(uint8_t)z), qs(z)};
  uint8_t *px0 = &px[0][0][0][0] + cx * 75 + cy * 15 + cz * 3;
  for (uint8_t i = 0; i < 2; i++, px0 += 75) {
    if ((uint8_t)(cx + i) >= N) continue;
    uint8_t wx = scale8(i ? qs(x) : qs(~(uint8_t)x), v);
    uint8_t *py = px0;
    for (uint8_t j = 0; j < 2; j++, py += 15) {
      if ((uint8_t)(cy + j) >= N) continue;
      uint8_t w = scale8(wx, wy[j]), *p = py;
      for (uint8_t k = 0; k < 2; k++, p += 3) {
        if ((uint8_t)(cz + k) >= N) continue;
        uint8_t u = scale8(w, wz[k]);
        if (u < 7) continue;
        maxP(p, c, u);
      }
    }
  }
}

// Distance d (1/256 cell) as a share of the radius, squared, 65025 = at the radius. 65535 = outside.
// k = 65280 / (r / 4)
static inline uint16_t part(int16_t d, uint8_t r4, uint16_t k) {
  if (d < 0) d = -d;
  uint16_t a = (uint16_t)d >> 2;
  if (a >= r4) return 65535;
  uint16_t s = (uint8_t)a * (uint16_t)(uint8_t)(k >> 8) + ((uint8_t)a * (uint16_t)(uint8_t)k >> 8);
  return sqr(s);
}
static inline uint8_t radius(int16_t r) { return r > 1020 ? 255 : r < 64 ? 16 : r >> 2; }

// A crisp point of light: only the 8 LEDs around it, dark at a distance of 1 cell. gain 16 = small, 28 = fat.
void dot(int16_t x, int16_t y, int16_t z, Rgb c, uint8_t gain) {
  int8_t cx = x >> 8, cy = y >> 8, cz = z >> 8;
  uint8_t f[3] = {(uint8_t)x, (uint8_t)y, (uint8_t)z};
  uint16_t s[3][2];                                          // squared distances, 16384 = 1 cell
  for (uint8_t i = 0; i < 3; i++) { uint8_t a = f[i], b = ~a; s[i][0] = (uint16_t)a * a >> 2; s[i][1] = (uint16_t)b * b >> 2; }
  for (uint8_t i = 0; i < 8; i++) {
    uint16_t d = s[0][i >> 2] + s[1][i >> 1 & 1] + s[2][i & 1];
    if (d >= 16384) continue;
    uint16_t v = (uint16_t)(16384 - d) / 64 * gain >> 4;
    maxV(cx + (i >> 2), cy + (i >> 1 & 1), cz + (i & 1), c, v > 255 ? 255 : v);
  }
}

void ball(P3 m, int16_t r, Rgb c) {
  uint8_t r4 = radius(r); uint16_t k = 65280U / r4, sx[N], sy[N], sz[N];
  for (uint8_t i = 0; i < N; i++) { int16_t p = i << 8; sx[i] = part(p - m.x, r4, k); sy[i] = part(p - m.y, r4, k); sz[i] = part(p - m.z, r4, k); }
  uint8_t *p = &px[0][0][0][0];
  for (uint8_t x = 0; x < N; x++) {
    if (sx[x] == 65535) { p += 75; continue; }
    for (uint8_t y = 0; y < N; y++) {
      uint16_t a = sx[x] + sy[y];
      if (sy[y] == 65535 || a < sx[x]) { p += 15; continue; }
      for (uint8_t z = 0; z < N; z++, p += 3) {
        uint16_t s = a + sz[z];
        if (s < a) continue;
        uint8_t v = ~(uint8_t)(s >> 8);          // 1 - (d / r) squared
        if (v) maxP(p, c, v);
      }
    }
  }
}


// ---------------- turning ----------------
static inline int8_t m7(int8_t a, int8_t b) { return ((int16_t)a * b + 64) >> 7; }
Rot rotation(uint16_t yaw, uint16_t pitch, uint16_t roll) {
  // 7-bit sines with rounding, from the 16-bit angle so that slow turns stay smooth
  int8_t sy = sin16(yaw) / 2, cy = cos16(yaw) / 2, sp = sin16(pitch) / 2, cp = cos16(pitch) / 2, sr = sin16(roll) / 2, cr = cos16(roll) / 2;
  int8_t a = m7(sp, sr), b = m7(sp, cr);
  // roll around y first, then pitch around x, then yaw around z
  return {{(int8_t)(m7(cy, cr) - m7(sy, a)), (int8_t)-m7(sy, cp), (int8_t)(m7(cy, sr) + m7(sy, b)),
           (int8_t)(m7(sy, cr) + m7(cy, a)), m7(cy, cp), (int8_t)(m7(sy, sr) - m7(cy, b)),
           (int8_t)-m7(cp, sr), sp, m7(cp, cr)}};
}
P3 turn(const Rot &r, int8_t x, int8_t y, int8_t z) {
  const int8_t *m = r.m;
  return {(int16_t)(512 + ((m[0] * x + m[1] * y + m[2] * z) >> 4)), (int16_t)(512 + ((m[3] * x + m[4] * y + m[5] * z) >> 4)),
          (int16_t)(512 + ((m[6] * x + m[7] * y + m[8] * z) >> 4))};
}
