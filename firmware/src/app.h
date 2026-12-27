// Shared by the button loop (main.cpp), the settings (settings.cpp), the serial link (serial.cpp) and the messages (message.cpp).
#pragma once
#include "modes.h"

#define ANIMS 17               // what is on show (mode): 0..16 = animation, FIRST_MESSAGE.. = message
#define FIRST_MESSAGE 32
#define MESSAGES 8
#define ICONS 8
#define TEXT_MAX 24
#define ICON_BYTES 63          // 125 colours, 4 bits each
#define FRAMES(ms) ((ms) * 3L / 50)   // 60 pictures per second

// ---------------- settings ----------------
struct Settings {              // stored as it is: change EE_MARK in settings.cpp when this changes
  uint8_t secs;                // auto, per item
  uint8_t order[ANIMS];        // bit 7 = switched off
};
struct Text { uint8_t colour, speed, text[TEXT_MAX]; };   // the rest of a short text is 0, an empty slot has only 0
extern Settings set;
extern uint8_t conf;           // bits 0-2 = brightness level 0..4, 0 is full; bit 3 = auto on; bit 4 = messages; bit 5 = auto shuffles the animations
#define AUTO 8
#define MESSAGE_MODE 16
#define SHUFFLE 32
#define LEVELS 5
extern uint8_t used;           // message slots with a text, one bit each, never 0
uint8_t crc8(uint8_t crc, uint8_t v);   // polynomial 0x07, for the EEPROM and the link
void loadSettings();
void defaults();
#define SAVE_SET 1
#define SAVE_CONF 2
#define SAVE_SHOWN 4
extern uint8_t shown;          // what was last picked by hand, as in mode: the cube starts with it. 255 = nothing
void saveSoon(uint8_t what, uint8_t frames);   // store set or conf or both when nothing has changed for so long
void saveTick();               // once per frame
void saveStep();               // any time: writes one byte if there is something to write and the EEPROM is ready
bool saving();

// Messages and icons stay in the EEPROM. slot 0..7 = message (struct Text), 8..15 = icon.
#define ICON_SLOT 8
extern struct Block { uint8_t slot, data[ICON_BYTES]; } block;   // one on its way to the EEPROM, or to the page with its number there
extern uint8_t blockSlot;      // which one it is
extern bool blockSave;         // it waits for the EEPROM
void loadBlock(uint8_t slot, void *to);
void putBlock(uint8_t slot, const uint8_t *data, uint8_t n);   // only while !blockSave

// ---------------- serial link ----------------
#define RX_BYTES 100           // longest request is 68, the rest holds what comes in while a picture is drawn
void serialBegin();
void serialTick();             // once per frame
void serialStep();             // any time: sends a byte, reads a request

// ---------------- what is on show ----------------
void pick(uint8_t m);          // setMode by hand: remembered over a restart
extern uint8_t mode;
// The rest of the STATUS answer: with it the page draws the very same picture
extern struct Run {
  uint16_t seed;               // of the random generator when the item began
  uint32_t time;               // ms it has been running, 16 per picture
  uint8_t sweep;               // 0..16 = coming, 64 + 0..16 = going, 128 + 0..16 = the one before is going
  uint8_t sign;                // 0 = none, 1 = brightness, 2 = auto, 3 = letter of the mode; + 4 * moves of the button
} run;
void fillRun();
extern uint8_t held;           // frames left in which the button of the page counts as down. The page renews it, so a lost release cannot hold it for ever
#define HELD FRAMES(1500)
extern uint16_t previewLeft;   // frames, 0 = no preview
void setMode(uint8_t m);
uint8_t following(uint8_t m);  // the next one of the same kind that is switched on or used
void firstItems();             // both modes begin with their first item
void restartAuto();            // full time again for the running item
void preview(const uint8_t *icon);
enum { RUNNING, OVER, SOLO };
extern uint8_t msgRound;       // of the running message. OVER = has just been shown once, SOLO = a single icon, has no end
void modeMessage(uint32_t t, bool first);
bool knownChar(uint8_t c);     // can stand in a message
uint32_t letterShape(uint8_t c);   // 5 x 5 bits, bit 0 = bottom right
void drawIcon(const uint8_t *icon, int16_t back, uint8_t v);   // back = shifted away, 1/256 cell; v = light
void drawCalm(const uint8_t *icon);
