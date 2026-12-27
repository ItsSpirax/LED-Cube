// The link to the web page, 38400 baud. Commands and answers are described in PROTOCOL.md.
#include "app.h"
#include <util/crc16.h>

extern "C" { uint8_t rxBuf[RX_BYTES]; }          // filled by the interrupt in serial_asm.S, GPIOR2 = number of bytes in it
static uint8_t quiet;                            // frames without a new byte
static uint8_t txHead[3], txSmall[7 + sizeof(Run)], txPos, txEnd, txCrc;
static const uint8_t *txData;
enum { OK, UNKNOWN, LENGTH, VALUE, CRC, LATER };

uint8_t __attribute__((noinline)) crc8(uint8_t crc, uint8_t v) { return _crc8_ccitt_update(crc, v); }

#define RX_ON (_BV(RXEN0) | _BV(TXEN0) | _BV(RXCIE0))
void serialBegin() { UBRR0 = 51; UCSR0A = _BV(U2X0); UCSR0C = _BV(UCSZ01) | _BV(UCSZ00); UCSR0B = RX_ON; }

static void answer(uint8_t cmd, const uint8_t *data, uint8_t len) {
  txHead[0] = 0x5A; txHead[1] = cmd; txHead[2] = len;
  txData = data; txPos = 0; txEnd = len + 4;
}
static void drop(uint8_t n) {                    // forget the first n bytes
  UCSR0B = RX_ON & ~_BV(RXCIE0);                 // the chip keeps two bytes meanwhile, enough for 0.5 ms
  uint8_t left = GPIOR2 - n;
  asm volatile("" ::: "memory");
  memmove(rxBuf, rxBuf + n, left);
  asm volatile("" ::: "memory");
  GPIOR2 = left; quiet = 0; UCSR0B = RX_ON;
}

static bool goodOrder(const uint8_t *p) {        // every animation once, at least one switched on
  uint32_t seen = 0; bool on = false;
  for (uint8_t i = 0; i < ANIMS; i++) {
    uint8_t m = p[i] & 127;
    if (m >= ANIMS) return false;
    seen |= 1UL << m; if (!(p[i] & 128)) on = true;
  }
  return on && seen == (1UL << ANIMS) - 1;
}

// Carries out one request. The answer is empty unless a command sets it.
static uint8_t handle(uint8_t cmd, const uint8_t *p, uint8_t n) {
  static const uint8_t LEN[] PROGMEM = {0, 0, 2, 3, 0, ANIMS, 1, 255, 1, ICON_BYTES + 1, ICON_BYTES, 1, 1};
  static const uint8_t HELLO[] PROGMEM = {1, FW_MAJOR, FW_MINOR, ANIMS, MESSAGES, TEXT_MAX, ICONS};
  if ((uint8_t)(cmd - 1) >= sizeof LEN) return UNKNOWN;
  uint8_t want = pgm_read_byte(&LEN[cmd - 1]);
  if (want == 255 ? n < 3 || n > TEXT_MAX + 3 : n != want) return LENGTH;
  uint8_t v = p[0], len = 0; const uint8_t *data = txSmall;
  switch (cmd) {
    case 1:
      memcpy_P(txSmall, HELLO, len = sizeof HELLO);
      break;
    case 2:
      txSmall[0] = mode >= FIRST_MESSAGE; txSmall[1] = mode % FIRST_MESSAGE; txSmall[2] = previewLeft != 0;
      txSmall[3] = conf & 7; txSmall[4] = (conf & AUTO ? 1 : 0) | (conf & SHUFFLE ? 2 : 0); txSmall[5] = set.secs; txSmall[6] = saving();
      fillRun(); memcpy(txSmall + 7, &run, sizeof run); len = sizeof txSmall;
      break;
    case 3:
      if (v > 1 || p[1] >= (v ? MESSAGES : ANIMS) || (v && !(used >> p[1] & 1))) return VALUE;
      pick(v * FIRST_MESSAGE + p[1]);
      break;
    case 4: {
      if (v >= LEVELS || p[1] > 3 || p[2] < 5 || p[2] > 120) return VALUE;
      uint8_t c = (conf & MESSAGE_MODE) | (p[1] & 1 ? AUTO : 0) | (p[1] & 2 ? SHUFFLE : 0) | v;
      if ((c ^ conf) & AUTO || p[2] != set.secs) { set.secs = p[2]; restartAuto(); }
      conf = c; saveSoon(SAVE_SET | SAVE_CONF, FRAMES(3000));   // these come one after another while a slider is moved
      break;
    }
    case 5:
      data = set.order; len = ANIMS;
      break;
    case 6:
      if (!goodOrder(p)) return VALUE;
      memcpy(set.order, p, ANIMS); saveSoon(SAVE_SET, FRAMES(500));
      break;
    case 8: {
      if (v >= MESSAGES || p[1] > 15 || p[2] > 2) return VALUE;
      for (uint8_t i = 3; i < n; i++) if (!knownChar(p[i])) return VALUE;
      uint8_t bit = 1 << v, u = n > 3 ? used | bit : used & ~bit;
      if (!u) return VALUE;
      if (blockSave) return LATER;               // block is still in use, for 0.7 s at most
      used = u; putBlock(v, p + 1, n - 1);
      if (mode == FIRST_MESSAGE + v && (n == 3 || !previewLeft)) setMode(n > 3 ? mode : following(mode));
      break;
    }
    case 10:
      if (v >= ICONS || p[ICON_BYTES] > 15) return VALUE;
      if (blockSave) return LATER;
      putBlock(ICON_SLOT + v, p + 1, ICON_BYTES);
      if (mode >= FIRST_MESSAGE && !previewLeft) setMode(mode);
      break;
    case 7:
    case 9: {
      if (v >= ICONS) return VALUE;
      uint8_t slot = cmd == 9 ? ICON_SLOT + v : v;
      if (blockSave && slot != blockSlot) return LATER;
      if (!blockSave) { blockSlot = slot; loadBlock(slot, block.data); }
      block.slot = v; data = &block.slot; len = 1 + ICON_BYTES;
      if (cmd == 7) len = 3 + strnlen((const char *)((Text *)block.data)->text, TEXT_MAX);
      break;
    }
    case 11:
      if (p[ICON_BYTES - 1] > 31) return VALUE;
      preview(p);
      break;
    case 13:
      if (v > 1) return VALUE;
      held = v ? HELD : 0;
      break;
    default:
      if (v != 0x5A) return VALUE;
      defaults(); saveSoon(SAVE_SET | SAVE_CONF, 1);
      firstItems(); pick(0);
  }
  answer(cmd | 128, data, len);
  return OK;
}

static void send() {
  uint8_t c = txPos < 3 ? txHead[txPos] : txPos == txEnd - 1 ? txCrc : txData[txPos - 3];
  txCrc = txPos ? crc8(txCrc, c) : 0;
  txPos++; UDR0 = c;
}
void serialStep() {
  if (txPos != txEnd) { if (UCSR0A & _BV(UDRE0)) send(); return; }   // one at a time: requests wait in rxBuf
  uint8_t n = GPIOR2, k = 0;
  asm volatile("" ::: "memory");                 // rxBuf has changed behind the compiler's back
  while (k < n && rxBuf[k] != 0xA5) k++;
  if (k) { drop(k); return; }
  if (n < 3) return;
  uint8_t cmd = rxBuf[1], len = rxBuf[2], e = LENGTH;
  if (len > 64) len = 255;                       // no such packet: only the head goes, 255 + 4 = 3
  else {
    if (n < len + 4) return;
    uint8_t crc = 0;
    for (uint8_t i = 1; i < len + 3; i++) crc = crc8(crc, rxBuf[i]);
    e = crc == rxBuf[len + 3] ? handle(cmd, rxBuf + 3, len) : CRC;
    if (e == LATER) { quiet = 0; return; }
  }
  if (e) { txSmall[0] = cmd; txSmall[1] = e; answer(0x7F, txSmall, 2); }
  drop(len + 4);
}
void serialTick() {                              // half a packet is forgotten after 100 ms of silence
  static uint8_t seen;
  uint8_t n = GPIOR2;
  if (n != seen) { seen = n; quiet = 0; }
  else if (n && ++quiet > 5) drop(n);
}
