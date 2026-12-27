// A mode draws one frame into px. t = ms since the mode started, always 16 per frame of 16.7 ms (more only if a frame was late).
// first = first frame of the mode: px is already black and state<>() is zero.
#pragma once
#include "engine.h"
typedef void (*ModeFn)(uint32_t t, bool first);
void modeRainbow(uint32_t t, bool first);
void modeDna(uint32_t t, bool first);
void modeFireworks(uint32_t t, bool first);
void modeWave(uint32_t t, bool first);
void modeSnake(uint32_t t, bool first);
void modeFire(uint32_t t, bool first);
void modeSwap(uint32_t t, bool first);
void modeStorm(uint32_t t, bool first);
void modeHeart(uint32_t t, bool first);
void modeFold(uint32_t t, bool first);
void modeBoxes(uint32_t t, bool first);
void modeTornado(uint32_t t, bool first);
void modeAtom(uint32_t t, bool first);
void modePipes(uint32_t t, bool first);
void modePulse(uint32_t t, bool first);
void modeBreathe(uint32_t t, bool first);
void modeTetris(uint32_t t, bool first);

// The place in this list is the number of the animation, the page counts on it. The order of the button is a setting.
#define MODE_LIST modeRainbow, modePulse, modeDna, modeFireworks, modeWave, modeSnake, modeFire, modeSwap, modeStorm, \
  modeHeart, modeFold, modeBreathe, modeBoxes, modeTornado, modeAtom, modePipes, modeTetris
