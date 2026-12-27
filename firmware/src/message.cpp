// The message: letters and 3D icons fly in from the back one by one. Text, colour and speed come from the settings.
#include "app.h"

#define G(a, b, c, d, e) (a##UL << 20 | b##UL << 15 | c##UL << 10 | d##UL << 5 | e##UL)
static const uint32_t FONT[] PROGMEM = {
  G(0b01110, 0b10001, 0b11111, 0b10001, 0b10001), G(0b11110, 0b10001, 0b11110, 0b10001, 0b11110), G(0b01111, 0b10000, 0b10000, 0b10000, 0b01111),  // ABC
  G(0b11110, 0b10001, 0b10001, 0b10001, 0b11110), G(0b11111, 0b10000, 0b11110, 0b10000, 0b11111), G(0b11111, 0b10000, 0b11110, 0b10000, 0b10000),  // DEF
  G(0b01111, 0b10000, 0b10011, 0b10001, 0b01111), G(0b10001, 0b10001, 0b11111, 0b10001, 0b10001), G(0b01110, 0b00100, 0b00100, 0b00100, 0b01110),  // GHI
  G(0b00111, 0b00010, 0b00010, 0b10010, 0b01100), G(0b10010, 0b10100, 0b11000, 0b10100, 0b10010), G(0b10000, 0b10000, 0b10000, 0b10000, 0b11111),  // JKL
  G(0b10001, 0b11011, 0b10101, 0b10001, 0b10001), G(0b10001, 0b11001, 0b10101, 0b10011, 0b10001), G(0b01110, 0b10001, 0b10001, 0b10001, 0b01110),  // MNO
  G(0b11110, 0b10001, 0b11110, 0b10000, 0b10000), G(0b01110, 0b10001, 0b10101, 0b10010, 0b01101), G(0b11110, 0b10001, 0b11110, 0b10010, 0b10001),  // PQR
  G(0b01111, 0b10000, 0b01110, 0b00001, 0b11110), G(0b11111, 0b00100, 0b00100, 0b00100, 0b00100), G(0b10001, 0b10001, 0b10001, 0b10001, 0b01110),  // STU
  G(0b10001, 0b10001, 0b10001, 0b01010, 0b00100), G(0b10001, 0b10001, 0b10101, 0b11011, 0b10001), G(0b10001, 0b01010, 0b00100, 0b01010, 0b10001),  // VWX
  G(0b10001, 0b01010, 0b00100, 0b00100, 0b00100), G(0b11111, 0b00010, 0b00100, 0b01000, 0b11111),                                                  // YZ
  G(0b01110, 0b10011, 0b10101, 0b11001, 0b01110), G(0b00100, 0b01100, 0b00100, 0b00100, 0b01110), G(0b11110, 0b00001, 0b01110, 0b10000, 0b11111),  // 012
  G(0b11110, 0b00001, 0b01110, 0b00001, 0b11110), G(0b10010, 0b10010, 0b11111, 0b00010, 0b00010), G(0b11111, 0b10000, 0b11110, 0b00001, 0b11110),  // 345
  G(0b01110, 0b10000, 0b11110, 0b10001, 0b01110), G(0b11111, 0b00010, 0b00100, 0b01000, 0b01000), G(0b01110, 0b10001, 0b01110, 0b10001, 0b01110),  // 678
  G(0b01110, 0b10001, 0b01111, 0b00001, 0b01110),                                                                                                  // 9
  G(0b00100, 0b00100, 0b00100, 0b00000, 0b00100), G(0b01110, 0b00001, 0b00110, 0b00000, 0b00100), G(0, 0, 0, 0, 0b00100), G(0, 0, 0b01110, 0, 0),    // !?.-
  G(0b01010, 0b11111, 0b11111, 0b01110, 0b00100)};                                                                                                 // heart
#undef G
static uint8_t glyph(uint8_t c) {                // 255 = no letter
  return c >= 'A' && c <= 'Z' ? c - 'A' : c >= '0' && c <= '9' ? c - '0' + 26 : c == '!' ? 36 : c == '?' ? 37 : c == '.' ? 38 : c == '-' ? 39 : c == '*' ? 40 : 255;
}
uint32_t letterShape(uint8_t c) { return pgm_read_dword(&FONT[glyph(c)]); }
bool knownChar(uint8_t c) { return c == ' ' || (c & 0xF8) == 0x80 || glyph(c) < 255; }

static const uint8_t PALETTE[48] PROGMEM = {
  0, 0, 0,  235, 235, 235,  110, 110, 110,  255, 0, 0,  249, 100, 0,  224, 165, 0,  30, 180, 10,  0, 160, 105,
  0, 140, 155,  0, 60, 245,  100, 0, 254,  179, 0, 248,  246, 0, 176,  255, 0, 90,  120, 50, 0,  0, 90, 10};
static const uint8_t INK[6][3] PROGMEM = {{255, 95, 0}, {255, 170, 0}, {40, 255, 0}, {0, 220, 170}, {255, 0, 150}, {255, 0, 20}};
// letter at depth y (1/256 cell), light shared between two sheets
static void letter(uint32_t g, int16_t y, Rgb c, uint8_t v) {
  uint8_t w[N];
  for (uint8_t i = 0; i < N; i++) { int16_t d = abs((i << 8) - y); w[i] = d < 256 ? scale8(qs(255 - d), v) : 0; }
  for (uint8_t z = 0; z < N; z++)
    for (int8_t x = 4; x >= 0; x--, g >>= 1)
      if (g & 1) for (uint8_t y = 0; y < N; y++) if (w[y]) maxV(x, y, z, c, w[y]);
}

// An icon, moved away from the viewer: every LED of it is shared by the two sheets it lies between.
void drawIcon(const uint8_t *icon, int16_t back, uint8_t v) {
  bool high = false;
  for (uint8_t x = 0; x < N; x++)
    for (uint8_t y = 0; y < N; y++) {
      int16_t b = (y << 8) + back; uint8_t near = scale8(v, qs(~b)), far = scale8(v, qs(b));
      for (uint8_t z = 0; z < N; z++) {
        uint8_t k = high ? *icon++ >> 4 : *icon & 15; high = !high;
        if (!k) continue;
        Rgb q = rgbAt(PALETTE, k);
        if (near) maxV(x, b >> 8, z, q, near);
        if (far) maxV(x, (b >> 8) + 1, z, q, far);
      }
    }
}

// music mode at rest, as on the page: the lowest layer, in the colour of the last picture
void drawCalm(const uint8_t *icon) {
  uint8_t k = icon[31] & 15;                                 // the middle of the cube
  if (!k) k = *icon & 15;                                    // the lowest layer: it was at rest already
  if (!k) k = 3;
  Rgb c = rgbAt(PALETTE, k);
  for (uint8_t x = 0; x < N; x++) for (uint8_t y = 0; y < N; y++) put(x, y, 0, c);
}

struct Message { uint8_t i, f, ink; bool solo; uint32_t last; Rgb lastInk; Text t; uint8_t end, icon[ICON_BYTES]; };   // end stays 0
uint8_t msgRound;
static const uint8_t FLY[3] PROGMEM = {50, 34, 24};       // frames from back to front, by speed
static const uint8_t STAY[3] PROGMEM = {100, 50, 26};     // at the front, then it fades while the next one starts
#define ICON_FADE 15
void modeMessage(uint32_t, bool first) {
  Message &s = state<Message>();
  clearAll();
  if (first) {
    loadBlock(mode - FIRST_MESSAGE, &s.t);
    s.solo = s.t.text[0] & 128 && !s.t.text[1];
    if (s.solo) loadBlock(ICON_SLOT + (s.t.text[0] & 7), s.icon);
  }
  msgRound = s.solo ? SOLO : RUNNING;
  if (s.solo) { drawIcon(s.icon, 0, 255); return; }
  if (s.last) { letter(s.last, 0, s.lastInk, 255 - s.f * 17); if (s.f == 14) s.last = 0; }
  uint8_t ch = s.t.text[s.i], len, fly = pgm_read_byte(&FLY[s.t.speed]), stay = pgm_read_byte(&STAY[s.t.speed]);
  uint8_t v = s.f < 12 ? 100 + s.f * 13 : 255;
  int16_t y = s.f < fly ? 1024 - ease8(s.f * 255 / fly) * 4 : 0;
  if (!ch) {                                     // between two rounds: a rainbow shell runs out from the centre
    int16_t r = s.f * 2 - 56;
    for (int8_t x = -2; x <= 2; x++) for (int8_t y = -2; y <= 2; y++) for (int8_t z = -2; z <= 2; z++) {
      uint8_t d = dist(x * x + y * y + z * z);
      maxV(x + 2, y + 2, z + 2, hue(d * 400U), glow(d - r, GLOW(40)));
    }
    len = 104;
  } else if (ch == ' ') len = 16;
  else if (ch & 128) {                           // an icon flies in, stays a little longer than a letter and fades
    if (!s.f) loadBlock(ICON_SLOT + (ch & 7), s.icon);
    len = fly + stay + stay / 2;
    uint8_t left = len - 1 - s.f;
    drawIcon(s.icon, y, left < ICON_FADE ? left * 17 : v);
  } else {
    Rgb c = s.t.colour ? rgbAt(PALETTE, s.t.colour) : rgbAt(INK[0], s.ink);
    uint32_t g = letterShape(ch);
    if (s.f < fly) letter(g, y + 300, {30, 0, 120}, 160);
    letter(g, y, c, v);
    len = fly + stay;
    if (s.f == len - 1) { s.last = g; s.lastInk = c; }
  }
  if (++s.f < len) return;
  s.f = 0;
  if (ch) { s.i++; if (ch != ' ') s.ink = s.ink == 5 ? 0 : s.ink + 1; }
  else { s.i = 0; msgRound = OVER; }
}
