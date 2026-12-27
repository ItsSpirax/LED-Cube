# Hardware

- [Parts](#parts)
- [3D printed parts](#3d-printed-parts)
- [Assembly](#assembly)
- [Wiring](#wiring)
- [Testing](#testing)

## Parts

| Part | Quantity |
|---|---|
| 5 mm RGB LED, common cathode, diffused | 125, plus spares |
| Arduino Nano (ATmega328P, CH340) | 1 |
| 74HC595 shift register with 16-pin socket | 10 |
| 2302 N-channel MOSFET (SOT-23) | 5 |
| Resistor 330 Ω, for red | 25 |
| Resistor 220 Ω, for green and blue (50) and the MOSFET gates (5) | 55 |
| Resistor 10 kΩ, gate to ground (5) and enable to 5 V (1) | 6 |
| Capacitor 0.1 µF, one per 74HC595 | 10 |
| Capacitor 1000 µF, across 5 V | 1 |
| Perfboard 150 × 100 mm | 2 |
| Push button 12 × 12 mm, USB-C breakout, slide switch | 1 each |
| M3 screw with 5 mm thread, and heat-set insert | 4 each |
| M2 screw for the slide switch | 2 |
| Tinned copper wire and ribbon cable | |

If your USB-C breakout doesn't have resistors on the CC pins, add a 5.1 kΩ resistor from each CC pin to ground. Some chargers won't turn on without them.

## 3D printed parts

| Folder | Contents |
|---|---|
| [`stl/enclosure`](stl/enclosure) | Box, lid, button cap and the clips and spacers that hold the boards |
| [`stl/jigs`](stl/jigs) | Jigs for bending the wires and spacing the LEDs |
| [`cad`](cad) | Fusion and STEP files |
| [`scripts`](scripts) | Python scripts used to generate the parts |

- The enclosure is printed in black PETG with a 0.6 mm nozzle and 0.3 mm layer height.
- The hexagons in the lid (`Lid_glow_inlay.stl`) and the button cap are printed in glow-in-the-dark PLA.

## Assembly

| | |
|---|---|
| ![LED panel on the jig](../images/build/panel.jpg) | ![Five panels soldered together](../images/build/cube-assembled.jpg) |
| 1. Solder five panels of 25 LEDs on the printed jig | 2. Mount the panels on a perfboard and connect the layers |
| ![Top of the driver board](../images/build/driver-board.jpg) | ![Bottom of the driver board](../images/build/driver-board-back.jpg) |
| 3. Solder the Nano, shift registers and resistors on the second perfboard | 4. Solder the MOSFETs on the bottom |
| ![Wires between the boards](../images/build/wiring.jpg) | ![Back of the finished cube](../images/build/back.jpg) |
| 5. Connect the boards: 75 color wires, 5 layer wires and 2 button wires | 6. Mount everything in the enclosure. The USB-C breakout is held in place with hot glue |

## Wiring

| Nano | Goes to |
|---|---|
| D9 | data in (pin 14) of the first 74HC595 |
| D10 | output enable (pin 13) of all 74HC595, with 10 kΩ to 5 V |
| D11 | latch (pin 12) of all 74HC595 |
| D13 | clock (pin 11) of all 74HC595 |
| D2 to D6 | through 220 Ω to the gates of the MOSFETs for layers 1 (bottom) to 5 (top) |
| A0 and A1 | the button |

Each MOSFET switches the cathodes of one layer to ground. The shift registers drive the 75 color columns through the resistors. They are daisy-chained, so pin 9 of each chip goes to pin 14 of the next one. Connect pin 10 to 5 V.

### Shift register outputs

This table shows which LED column each output drives. Looking at the cube from the front, x goes from left to right and y from front to back, both starting at 0. Chips 1 to 5 drive x = 0 to 4 and chips 6 to 10 drive x = 4 to 0.

| Output (pin) | Q0 (15) | Q1 (1) | Q2 (2) | Q3 (3) | Q4 (4) | Q5 (5) | Q6 (6) | Q7 (7) |
|---|---|---|---|---|---|---|---|---|
| Chips 1 to 5 | y4 blue | y4 green | y4 red | y3 red | y3 green | y3 blue | y2 blue | y2 green |
| Chips 6 to 10 | not used | y2 red | y1 red | y1 green | y1 blue | y0 blue | y0 green | y0 red |

If you wire it differently, change the mapping in `readLayer` in [`engine_asm.S`](../firmware/src/engine_asm.S).

## Testing

- Before connecting any LEDs, use the [MOSFET test](../firmware/README.md#mosfet-test) to check the five layers.
- Hold the button while plugging in the cube to start the LED test. All LEDs light up in red, green and blue.
