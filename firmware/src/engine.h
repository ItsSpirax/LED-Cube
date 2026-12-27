// Cube engine: refresh, frame buffer and drawing helpers.
// x 0..4 left -> right, y 0..4 front -> back, z 0..4 bottom -> top.
// Positions are in 1/256 cell: LED 0 = 0, the centre = 512, LED 4 = 1024. Angles and hues: 65536 = full turn.
#pragma once
#include <Arduino.h>
#include "config.h"

struct Rgb { uint8_t r, g, b; };
struct P3 { int16_t x, y, z; };

// ---------------- frame ----------------
extern "C" {
  extern uint8_t px[N][N][N][3];                 // the picture to draw into, [x][y][z][rgb], light = value squared
  extern volatile uint8_t showBuf, swapPending;  // buffer on show, new one waiting
  extern volatile uint8_t passes;                // full refreshes, 180 per second
  void clearAll();
  void fadeAll(uint8_t keep);                    // every colour * keep / 256, always reaches 0
}
#define SWEEP 16                                 // frames in which a picture comes or goes, layer by layer from the bottom to the top
extern uint8_t sweepIn, sweepOut;                // 0..SWEEP: how far it has come, how far it has gone
extern uint16_t master;                          // 0..256 overall light
void engineBegin();
void commit();                                   // hand px to the interrupt, px stays as it is

// Memory shared by the modes, zeroed on every mode change:  struct S {...};  S &s = state<S>();
#define STATE_BYTES 104
extern uint8_t stateMem[STATE_BYTES];
template <class T> static inline T &state() { static_assert(sizeof(T) <= STATE_BYTES, "mode state too big"); return *(T *)stateMem; }

// ---------------- numbers ----------------
#define INLINE static inline __attribute__((always_inline))   // everything else is a real function, see -fno-inline in platformio.ini
extern const uint8_t QS[256] PROGMEM;            // quarter sine 0..255
INLINE uint8_t qs(uint8_t f) { return pgm_read_byte(&QS[f]); }
INLINE uint8_t scale8(uint8_t v, uint8_t s) {   // v * s / 255, exact for s = 255
  asm("mul %0, %1 \n add r0, %0 \n clr %0 \n adc %0, r1 \n clr r1" : "+&r"(v) : "r"(s) : "r0"); return v;
}
INLINE uint8_t add8(uint8_t a, uint8_t b) { asm("add %0, %1 \n brcc 1f \n ldi %0, 255 \n1:" : "+d"(a) : "r"(b)); return a; }   // stops at 255
static inline uint8_t clamp8(int16_t v) { return v < 0 ? 0 : v > 255 ? 255 : v; }
INLINE uint8_t mix8(uint8_t a, uint8_t b, uint8_t f) { return a + (((int16_t)((int16_t)b - a) * f) >> 8); }
int16_t sin16(uint16_t a);                       // -255..255
static inline int16_t cos16(uint16_t a) { return sin16(a + 16384); }
int8_t sin8(uint8_t a);                          // 256 = full turn, -127..127
INLINE int8_t cos8(uint8_t a) { return sin8(a + 64); }
void glide(int16_t &at, int16_t to, uint8_t n);  // 1 / n of the way there
int16_t mul8(int16_t a, int16_t b);              // a * b / 256
uint8_t ease8(uint8_t f);                        // 0..255 -> 0..255, slow start and end
extern uint16_t rngState;
uint8_t rnd8();                                  // 0..255
uint16_t rnd16();
static inline uint8_t rnd(uint8_t n) { return (uint16_t)rnd8() * n >> 8; }   // 0..n-1
uint8_t dist(uint8_t n);                         // 32 * sqrt(n), n 0..64: distance in 1/32 cell from dx*dx + dy*dy + dz*dz in cells
uint8_t noise(uint16_t x, uint16_t y, uint16_t z);   // smooth random clouds, 256 = one lump, 0..255

// ---------------- colour ----------------
Rgb hue(uint16_t h, uint8_t v = 255);            // red -> green -> blue -> red, same light all the way round
Rgb deep(uint16_t shades, uint8_t i, uint8_t v = 255);   // four strong colours that stand apart, i 0..3; shades (random): which red, green ... they are
Rgb fresh(uint8_t &last);                        // a random deep colour, never the same kind as the last one
Rgb rgbAt(const uint8_t *p, uint8_t i);         // colour i of a table r g b, r g b ... in PROGMEM
Rgb pal(const uint8_t *p, uint8_t i, uint8_t f); // 16 colours x rgb in PROGMEM: colour i / 16 blended into the next by f, wraps from 15 to 0
extern const uint8_t PAL_FIRE[48] PROGMEM;   // dark -> bright, use i 0..240
static inline Rgb dim(Rgb c, uint8_t v) { return {scale8(c.r, v), scale8(c.g, v), scale8(c.b, v)}; }
Rgb mix(Rgb a, Rgb b, uint8_t f);                // f 0 = a, 255 = nearly b

// ---------------- drawing ----------------
// put needs valid coordinates, everything else clips at the cube.
static inline uint8_t *at(uint8_t x, uint8_t y, uint8_t z) { return &px[0][0][0][0] + (uint16_t)(x * 75U) + (uint8_t)(y * 15 + z * 3); }
static inline void put(uint8_t x, uint8_t y, uint8_t z, Rgb c) { uint8_t *p = at(x, y, z); p[0] = c.r; p[1] = c.g; p[2] = c.b; }
void maxV(uint8_t x, uint8_t y, uint8_t z, Rgb c, uint8_t v = 255);    // keep the brighter one
void splat(int16_t x, int16_t y, int16_t z, Rgb c, uint8_t v = 255);     // a point of light between the LEDs, brighter one wins
void dot(int16_t x, int16_t y, int16_t z, Rgb c, uint8_t gain);   // crisper than splat, dark one LED away; gain 16 = full only on an LED
void ball(P3 m, int16_t r, Rgb c);               // soft ball, dark at distance r (64..1020)

// Shading for sheets, shells and waves: d = signed distance to the shape in any unit, 255 on it, 0 at w and beyond.
// GLOW(w) with a constant w (2 or more), or work it out once per frame.
#define GLOW(w) ((uint16_t)(65280UL / (w)))
static inline uint8_t glow(int16_t d, uint16_t k) {
  if (d < 0) d = -d;
  uint32_t a = (uint32_t)(uint16_t)d * k;
  return a >> 16 ? 0 : qs(255 - (uint8_t)(a >> 8));
}

// ---------------- turning ----------------
struct Rot { int8_t m[9]; };
Rot rotation(uint16_t yaw, uint16_t pitch, uint16_t roll);   // yaw turns around z, pitch around x, roll around y
P3 turn(const Rot &r, int8_t x, int8_t y, int8_t z);         // point relative to the centre, 1/32 cell (64 = 2 cells, up to 100
                                                             // each) -> position in the cube, ready for splat, ball and line
