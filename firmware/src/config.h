// Constants shared by the C and assembler parts.
#pragma once
#define N 5
#define FRAME_PASSES 3        // one animation frame per 3 refreshes
// A layer takes 278 timer ticks of 64 cycles (4 us): 179.9 refreshes and 59.95 pictures per second, so that a camera shutter of 1/60 s
// sees three whole refreshes
#define TAIL_TICKS 166        // 278 - 64 - 32 - 16: from the 4th interrupt of a layer to the 1st of the next
#define LAYER_LIMIT 13560U    // highest sum of the 75 levels of one layer: 53 colours fully on, about 400 mA
#define LAYER_BITS 0x7C       // PD2..PD6 = D2..D6, the 5 layers
// Colour balance, measured on the real cube, as shares of 255. Next to full red, neutral white needs only WHITE_G of green and
// WHITE_B of blue. Without red they get PURE_G and PURE_B, so that they do not outshine it; in between it changes smoothly.
#define WHITE_G 66
#define WHITE_B 46
#define PURE_G 107
#define PURE_B 107
// What a new cube, or one after DEFAULTS, shows as its message: 1 to 24 of A-Z 0-9 ! ? . - space, * = flat heart, \200..\207 = icons
#define MESSAGE "HAPPY NEW YEAR 2027"
#define MESSAGE_SPEED 2      // 0 slow, 1 medium, 2 fast
#define FW_MAJOR 3
#define FW_MINOR 0
