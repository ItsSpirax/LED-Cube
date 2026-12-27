/*
  LED cube, firmware 3.0 - 5x5x5 RGB LED cube, Arduino Nano (ATmega328P, 16 MHz)

  Hardware
    10x 74HC595 drive the 75 colour wires (high side, 220/330 ohm per wire).
    5x N-MOSFET (2302) switch the 5 cathode layers to GND.
    Nano D9         -> DS (pin 14) of chip B5 (first in chain)
    Nano D13        -> SH_CP (pin 11) of all chips
    Nano D11        -> ST_CP (pin 12) of all chips (latch)
    Nano D10        -> OE    (pin 13) of all chips, 10k pull-up to 5V (off at boot)
    Nano D2..D6     -> gates of layer L1 (bottom) .. L5 (top), 220R series, 10k pull-down
    Nano A0 + A1    -> push button, 2-pin socket at the board edge (A1 is held LOW and acts as its GND)
    Nano D7         -> also accepted as a button input to GND

  Button. Two modes: A = animations, M = messages, each remembers where it was.
    1 press     : next item of the mode. It starts 0.3 s after the release, when no more presses have followed.
    2 presses   : show the brightness, a bar of 5 to 1 white layers. While the bar is on (2 s after the last press), each press is one
                  step at once: down, then round to full.
    3 presses   : auto on (green triangle) or off (red bars). An animation moves on every 15 s (settable), a message when shown once.
    4 or more   : next item, as 1 press
    hold 0.6 s  : the other mode. The front shows its letter for as long as the button is down and 0.7 s after.
    hold while plugging in : test mode, whole cube red, green, blue, 2 s each, full brightness. Short press leaves it.
    Presses belong together when the button is up for less than 0.3 s between them. Mode, brightness and auto are kept in the EEPROM,
    written 3 s after the last change.

  Files: engine.h + engine.cpp + engine_asm.S = refresh and drawing, modes.h = list of modes, modes_*.cpp = the modes,
  app.h = what the rest shares, settings.cpp = EEPROM, serial.cpp + serial_asm.S = link to the web page (PROTOCOL.md)
*/
#include "app.h"
#include <util/delay.h>

#define HOLD FRAMES(600)
#define GAP FRAMES(300)        // button up this long: no more presses follow
#define BAR_TIME FRAMES(2000)
#define AUTO_TIME FRAMES(900)
#define LETTER_TIME FRAMES(700)   // after the release
// The button is between A0 and A1. A1 is LOW: ground for the button, carries only the pull-up current. D7 to GND works too.
uint8_t held;
static bool pressed() { return !(PINC & _BV(0)) || !(PIND & _BV(7)) || held; }

static const ModeFn MODES[] PROGMEM = {MODE_LIST};
static_assert(sizeof MODES / sizeof MODES[0] == ANIMS, "ANIMS");
uint8_t mode;
uint16_t previewLeft;
static uint8_t last[2];        // the last animation, the last message
Run run;
static bool modeFirst;
static bool leaving;           // the last picture of the one before is still going, the new one has not begun
static uint16_t showLeft;      // frames until auto moves on, 0 = going
static uint8_t moves;          // of the button, down and up count one each: odd = down
static uint8_t sign, signKind; // frames left of a sign
enum { BAR = 1, AUTO_SIGN, LETTER };
static const uint8_t LIGHT[LEVELS] PROGMEM = {255, 168, 104, 58, 28};   // light - 1 in 1/256: 100, 66, 41, 23, 11 % = lightness 100, 85, 70, 55, 40 to the eye

void restartAuto() { showLeft = set.secs * 60 - SWEEP; }   // coming and going belong to the time
static void cut() { leaving = false; sweepIn = sweepOut = 0; clearAll(); }
void setMode(uint8_t m) {
  bool message = m >= FIRST_MESSAGE;
  if (message != !!(conf & MESSAGE_MODE)) { conf ^= MESSAGE_MODE; saveSoon(SAVE_CONF, FRAMES(3000)); }
  mode = last[message] = m;
  leaving = sweepIn && !sign;        // behind a sign nobody sees it go
  if (!leaving) cut();
  run.time = 0; run.seed = rngState; modeFirst = true; sign = 0; previewLeft = 0; restartAuto();
  memset(stateMem, 0, sizeof stateMem);
}
void pick(uint8_t m) { setMode(m); shown = m; saveSoon(SAVE_SHOWN, FRAMES(3000)); }   // not when auto moves on: the EEPROM would wear out
uint8_t following(uint8_t m) {
  if (m >= FIRST_MESSAGE) {
    do m = FIRST_MESSAGE + ((m + 1) & (MESSAGES - 1)); while (!(used >> (m - FIRST_MESSAGE) & 1));
    return m;
  }
  uint8_t i = 0;
  while ((set.order[i] & 127) != m) i++;
  do i = (i + 1) % ANIMS; while (set.order[i] & 128);
  return set.order[i];
}
// Shuffled auto: any animation that is switched on and has not had its turn. When all have, a new round begins
static uint8_t shuffled() {
  static uint32_t had;
  had |= 1UL << mode;
  for (;;) {
    uint8_t n = 0, m = mode;
    for (uint8_t i = 0; i < ANIMS; i++) { uint8_t k = set.order[i]; if (k < 128 && !(had >> k & 1) && !rnd(++n)) m = k; }
    if (n) return m;
    had = 1UL << mode;
  }
}
void firstItems() { last[0] = following(set.order[ANIMS - 1] & 127); last[1] = following(FIRST_MESSAGE + MESSAGES - 1); }
// The one picked last comes first after a restart, if it is still there and switched on
static void resume() {
  firstItems();
  bool message = conf & MESSAGE_MODE; uint8_t m = shown;
  if (message) { m -= FIRST_MESSAGE; if (m < MESSAGES && used >> m & 1) last[1] = shown; }
  else for (uint8_t i = 0; i < ANIMS; i++) if (set.order[i] == m) last[0] = m;
  setMode(last[message]);
}
void fillRun() {
  run.sweep = leaving ? 128 | sweepOut : sweepOut ? 64 | sweepOut : sweepIn;
  run.sign = (sign ? signKind : 0) | moves << 2;
}
void preview(const uint8_t *icon) {
  if (!previewLeft) { setMode(mode); cut(); sweepIn = SWEEP; }
  memcpy(stateMem, icon, ICON_BYTES); previewLeft = FRAMES(10000);
}

// ---------------- test mode ----------------
// The whole cube in red, green, blue, 2 s each, repeating until the button is pressed. The page gets no answer meanwhile.
// The light is steady, so a loose joint shows as a blink. What is dark says where to look:
//   one LED in one colour      : that LED or its leg
//   one upright line of 5      : that colour's wire, resistor or chip output
//   one flat layer             : that layer's wire or MOSFET
//   front rows, or a few columns of them : a front chip or its enable, latch, clock or 5 V joints
//   everything                 : power, or the enable, latch or clock joint at the Nano
static void testMode() {
  while (pressed()) {}
  _delay_ms(50);
  for (uint8_t k = 0;; k = k == 2 ? 0 : k + 1) {
    clearAll();
    for (uint8_t *p = &px[0][0][0][k]; p < &px[0][0][0][0] + sizeof px; p += 3) *p = 255;
    for (uint8_t i = 0; i < 120; i++) {   // each commit waits for the one before: 1/60 s
      commit();
      if (pressed()) { clearAll(); commit(); _delay_ms(50); while (pressed()) {} _delay_ms(50); return; }
    }
  }
}

static void startSign(uint8_t kind, uint8_t frames) {
  if (previewLeft) setMode(mode);    // any press ends a preview
  signKind = kind; sign = frames;
}
static void nextLevel() {
  conf = (conf & 7) == LEVELS - 1 ? conf & ~7 : conf + 1;
  startSign(BAR, BAR_TIME); saveSoon(SAVE_CONF, FRAMES(3000));
}
static void otherMode() {
  uint8_t m = last[mode < ANIMS];
  pick(m >= FIRST_MESSAGE && !(used >> (m - FIRST_MESSAGE) & 1) ? following(m) : m);
  cut(); startSign(LETTER, LETTER_TIME);
}

// A sign goes straight into the buffer of the interrupt, so px and the animation stay as they are. Colours are levels 0..255 on the
// outputs. The bar fills whole layers, the others are 5 x 5 shapes on the front. The masks are the outputs of each colour on the front
// and back chips; the last three of a front chip are the front row, blue green red.
extern "C" uint8_t planes[2][N][8][10];
static void drawSign(uint16_t light) {
  uint8_t half = light / 2, third = light / 3, r = 0, g = 0, b = 0; uint32_t shape = 0;
  if (signKind == BAR) { r = half; g = light / 8; b = light / 11; }
  else if (signKind == LETTER) {
    shape = letterShape(conf & MESSAGE_MODE ? 'M' : 'A');
    if (conf & MESSAGE_MODE) { r = half; b = third / 2; } else { g = third; b = third; }
  } else if (conf & AUTO) { shape = 0b1000011100111111110010000UL; g = third; }   // play
  else { shape = 0b1101111011110111101111011UL; r = half; }           // pause
  uint8_t *p = planes[showBuf ^ 1][0][0], layers = LEVELS - (conf & 7);
  for (uint8_t z = 0; z < N; z++, shape >>= 5)
    for (uint8_t bit = 128; bit; bit >>= 1) {
      uint8_t front = 0, back = 0;
      if (r & bit) { front = 0x86; back = 0x0C; }
      if (g & bit) { front |= 0x48; back |= 0x92; }
      if (b & bit) { front |= 0x30; back |= 0x61; }
      if (signKind != BAR) { front &= 0xE0; back = 0; }
      else if (z >= layers) front = back = 0;
      for (uint8_t i = 0; i < 10; i++) *p++ = i > 4 ? back : signKind == BAR || (uint8_t)shape >> (4 - i) & 1 ? front : 0;
    }
  swapPending = 1;
}

// One turn per animation frame. The interrupt shows a new picture every third refresh exactly, however long the drawing took.
static void frame() {
  static uint8_t lastPass, rest, since, clicks;   // since = frames since the button last went up or down
  static bool down, step;            // step = this press began while the bar was on
  do { serialStep(); saveStep(); } while (swapPending);
  serialTick(); saveTick();

  uint8_t n = passes - lastPass, ms = 16;
  lastPass += n;
  if (n != FRAME_PASSES) { uint16_t q = (n > 45 ? 45 : n) * 16 + rest; ms = q / 3; rest = q % 3; }   // only when a frame was late

  if (held) held--;
  bool b = pressed();                // sampled every 17 ms = debounced
  if (b != down) {
    if (b) step = sign && signKind == BAR;
    else if (since < HOLD) { if (step) nextLevel(); else clicks++; }
    down = b; since = 0; moves++;
  } else if (since < 255) since++;
  if (down) {
    if (since == HOLD) { otherMode(); clicks = 0; }
  } else if (clicks && since == GAP) {
    if (clicks == 2) startSign(BAR, BAR_TIME);
    else if (clicks == 3) { conf ^= AUTO; restartAuto(); startSign(AUTO_SIGN, AUTO_TIME); saveSoon(SAVE_CONF, FRAMES(3000)); }
    else pick(following(mode));
    clicks = 0;
  }

  uint16_t light = pgm_read_byte(&LIGHT[conf & 7]) + 1;
  if (sign) {                        // the animation stands still meanwhile. A letter stays while the button is held, the bar until its press is over
    if (!down || (signKind == LETTER ? since < HOLD : signKind != BAR || !step)) sign--;
    drawSign(light);
    return;
  }

  if (previewLeft && !--previewLeft) setMode(mode);
  master = light;
  if (leaving) {
    if (++sweepOut < SWEEP) { commit(); return; }
    cut();
  }
  if (!modeFirst) run.time += ms;
  if (previewLeft) {
    clearAll();
    if (stateMem[ICON_BYTES - 1] > 15 && previewLeft < FRAMES(9000)) drawCalm(stateMem);   // the music stopped coming
    else drawIcon(stateMem, 0, 255);
  }
  else {
    (mode < ANIMS ? (ModeFn)pgm_read_word(&MODES[mode]) : modeMessage)(run.time, modeFirst);
    modeFirst = false;
  }
  uint8_t next = following(mode);
  bool move = conf & AUTO && !previewLeft && next != mode;   // nothing to move on to when there is only one
  if (move && showLeft) {
    if (mode < ANIMS || msgRound == SOLO) showLeft--;
    else if (msgRound == OVER) { showLeft = 0; sweepOut = SWEEP - 1; }   // the cube is dark
  }
  if (move && !showLeft && !clicks && !down) {
    if (++sweepOut >= SWEEP) { cut(); setMode(conf & SHUFFLE && mode < ANIMS ? shuffled() : next); }
  } else if (sweepOut) sweepOut--;
  else if (sweepIn < SWEEP) sweepIn++;
  commit();
}

int main() {                         // the outputs are already off, see outputsOff()
  PORTC = _BV(0); DDRC = _BV(1); PORTD |= _BV(7) | _BV(0);   // pull-ups for the button and the serial input
  loadSettings();
  ADCSRA = _BV(ADEN) | _BV(ADPS2) | _BV(ADPS1) | _BV(ADPS0);
  for (uint8_t i = 0; i < 16; i++) { // noise of the open inputs A6 and A7
    ADMUX = _BV(REFS0) | 6 | (i & 1); ADCSRA |= _BV(ADSC);
    while (ADCSRA & _BV(ADSC)) {}
    rngState ^= ADC; rnd16();
  }
  ADCSRA = 0;
  if (!rngState) rngState = 1;
  engineBegin(); sei();
  _delay_ms(30);
  if (pressed()) testMode();
  serialBegin();
  cut(); resume();
  for (;;) frame();
}
