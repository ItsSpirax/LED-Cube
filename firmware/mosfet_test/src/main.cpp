// LED cube: MOSFET test. No LEDs needed, only a multimeter on continuity (beep).
// Black probe on GND, red probe on the free end of a layer wire.
// Wire 1 beeps once, wire 2 twice ... wire 5 five times, then a 2 s pause, repeating.
#include <Arduino.h>

const uint8_t GATE[5] = {2, 3, 4, 5, 6};   // D2..D6 = MOSFET 1..5 (1 = nearest the hinge)
const uint8_t OE = 10;                     // 74HC595 output enable, HIGH = outputs off
const uint16_t ON_MS = 400, OFF_MS = 400, PAUSE_MS = 2000;

void setup() {
  digitalWrite(OE, HIGH); pinMode(OE, OUTPUT);
  for (uint8_t i = 0; i < 5; i++) { digitalWrite(GATE[i], LOW); pinMode(GATE[i], OUTPUT); }
}

void loop() {
  for (uint8_t beat = 0; beat < 5; beat++) {
    for (uint8_t i = 0; i < 5; i++) digitalWrite(GATE[i], beat <= i);   // MOSFET n is on for the first n beats
    delay(ON_MS);
    for (uint8_t i = 0; i < 5; i++) digitalWrite(GATE[i], LOW);
    delay(OFF_MS);
  }
  delay(PAUSE_MS);
}
