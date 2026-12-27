// Settings, messages and icons in the EEPROM, written in the background: one byte at a time, only bytes that differ.
#include "app.h"
#include <avr/eeprom.h>

/* EEPROM layout
     0.. 15  free (address 0 is the first to suffer in a brown-out)
    16       conf: bits 0-2 brightness level, bit 3 auto, bit 4 messages instead of animations, bit 5 shuffle
    17       conf ^ 0x5A. If they do not match: auto on, the rest 0
    18       what was last picked: animation 0..16 or 32 + message
    19       the same ^ 0x5A. If they do not match, the cube starts with the first one in the order
    20.. 63  free
    64.. 83  settings block: mark, struct Settings (18 bytes), crc
    84..127  free, room for later settings
   128..647  8 icon blocks of 65 bytes: mark, 63 bytes, crc
   648..871  8 message blocks of 28 bytes: mark, struct Text (26 bytes), crc
   872..1023 free
   A block counts only with the right mark and crc. The mark holds the version of the layout (EE_MARK). It is cleared before the first
   byte of a block changes and set again after the last one, so a block cut off half-way is never taken for a good one: it then holds
   its default. Later settings: a block of their own in the free space, or a longer block with a new mark. */
#define EE_CONF 16
#define EE_SHOWN 18
#define EE_SET 64
#define EE_ICONS 128
#define EE_TEXTS 648
#define EE_MARK 0xC3
#define CHECK 0x5A
static_assert(EE_SET + sizeof(Settings) + 2 <= EE_ICONS && EE_ICONS + ICONS * (ICON_BYTES + 2) <= EE_TEXTS && EE_TEXTS + MESSAGES * (sizeof(Text) + 2) <= 1024, "EEPROM layout");
#define EE(a) ((uint8_t *)(uint16_t)(a))

Settings set;
uint8_t conf, shown, used, blockSlot;
Block block;
bool blockSave;
static uint8_t dirty, due, saveIn;               // due = will be dirty when saveIn is over
static uint16_t wipe;                            // slots to clear, one bit each

static uint8_t get(uint16_t a) { return eeprom_read_byte(EE(a)); }   // waits while a write is going on, 3.4 ms at most
static bool put1(uint16_t a, uint8_t v) {        // true = written, false = was there already
  if (get(a) == v) return false;
  while ((uint8_t)(OCR2A - TCNT2) < 3) {}        // interrupts will be off for 8 cycles: not when the refresh is about to start
  eeprom_write_byte(EE(a), v); return true;      // starts the write, which goes on alone
}
static uint8_t size(uint8_t slot) { return slot < ICON_SLOT ? sizeof(Text) : ICON_BYTES; }
static uint16_t place(uint8_t slot) { return slot < ICON_SLOT ? EE_TEXTS + slot * (sizeof(Text) + 2) : EE_ICONS + (slot - ICON_SLOT) * (ICON_BYTES + 2); }

// Takes the block one byte further, true = complete. It starts from the top every time, so src may change in between.
static bool store(uint16_t a, const uint8_t *src, uint8_t n) {
  uint8_t crc = 0;
  for (uint8_t i = 0; i <= n; i++) {
    uint8_t v = i < n ? src[i] : crc;
    if (get(a + 1 + i) != v) { if (!put1(a, 0)) put1(a + 1 + i, v); return false; }
    crc = crc8(crc, v);
  }
  return !put1(a, EE_MARK);
}
static bool fetch(uint16_t a, uint8_t *to, uint8_t n) {
  uint8_t crc = 0; bool ok = get(a) == EE_MARK;
  while (n--) crc = crc8(crc, *to++ = get(++a));
  return ok && get(a + 1) == crc;
}

static void defaultSettings() {
  static const uint8_t ORDER[ANIMS] PROGMEM = {0, 2, 11, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 13, 14, 15, 1};
  set.secs = 15; memcpy_P(set.order, ORDER, ANIMS);
}
void defaults() { defaultSettings(); conf = AUTO; used = 1; wipe = 0xFFFF; blockSave = false; }
void loadSettings() {
  if (!fetch(EE_SET, (uint8_t *)&set, sizeof set)) defaultSettings();
  conf = get(EE_CONF);
  if (conf > 63 || (conf & 7) >= LEVELS || get(EE_CONF + 1) != (conf ^ CHECK)) conf = AUTO;
  shown = get(EE_SHOWN);
  if (get(EE_SHOWN + 1) != (shown ^ CHECK)) shown = 255;
  for (uint8_t i = MESSAGES; i--;) { loadBlock(i, block.data); used = used << 1 | (((Text *)block.data)->text[0] != 0); }
  if (!used) used = wipe = 1;                    // the only message was lost: the default one is back
}

void loadBlock(uint8_t slot, void *to) {
  static const uint8_t TEXT[] PROGMEM = MESSAGE;
  static_assert(sizeof TEXT > 1 && sizeof TEXT <= TEXT_MAX + 1, "MESSAGE: 1 to 24 characters");
  uint8_t n = size(slot), *p = (uint8_t *)to;
  if (blockSave && slot == blockSlot) { memcpy(p, block.data, n); return; }
  if (!(wipe >> slot & 1) && fetch(place(slot), p, n)) return;
  memset(p, 0, n);
  if (!slot) { ((Text *)p)->speed = MESSAGE_SPEED; memcpy_P(((Text *)p)->text, TEXT, sizeof TEXT - 1); }
}
void putBlock(uint8_t slot, const uint8_t *data, uint8_t n) {
  memset(block.data, 0, ICON_BYTES); memcpy(block.data, data, n);
  blockSlot = slot; blockSave = true; wipe &= ~(1U << slot);
}

void saveSoon(uint8_t what, uint8_t frames) { due |= what; saveIn = frames; }
void saveTick() { if (saveIn && !--saveIn) { dirty |= due; due = 0; } }
bool saving() { return (due | dirty) & ~SAVE_SHOWN || wipe || blockSave; }   // for the page: what was picked does not count
void saveStep() {
  if (!eeprom_is_ready()) return;
  if (dirty & SAVE_CONF) { if (!put1(EE_CONF + 1, conf ^ CHECK) && !put1(EE_CONF, conf)) dirty &= ~SAVE_CONF; }
  else if (dirty & SAVE_SHOWN) { if (!put1(EE_SHOWN + 1, shown ^ CHECK) && !put1(EE_SHOWN, shown)) dirty &= ~SAVE_SHOWN; }
  else if (dirty) { if (store(EE_SET, (uint8_t *)&set, sizeof set)) dirty = 0; }
  else if (blockSave) blockSave = !store(place(blockSlot), block.data, size(blockSlot));
  else if (wipe) {
    uint8_t slot = 0; while (!(wipe >> slot & 1)) slot++;
    if (get(place(slot)) != EE_MARK || put1(place(slot), 0)) wipe &= ~(1U << slot);
  }
}
