# Firmware

Firmware for the Arduino Nano (ATmega328P). It refreshes the cube at 180 Hz with 256 brightness levels per color and limits the LED current to about 400 mA.

## Upload

Install [PlatformIO](https://platformio.org/), then run this in the `firmware` folder:

```
pio run -t upload
```

If you get a "not in sync" error, your Nano has the old bootloader. Use this instead:

```
pio run -e nano_old -t upload
```

## MOSFET test

`mosfet_test` is a separate project for checking the five layer MOSFETs before any LEDs are connected. You need a multimeter in continuity mode.

1. Run `pio run -t upload` in the `mosfet_test` folder.
2. Put the black probe on GND and the red probe on the free end of a layer wire.
3. Layer 1 beeps once, layer 2 twice, and so on up to five times.

## Source files

| File | Description |
|---|---|
| `main.cpp` | Main loop, button, auto play and LED test |
| `engine.cpp`, `engine_asm.S` | LED refresh and drawing functions |
| `modes.h` | List of animations |
| `modes_a.cpp`, `modes_b.cpp`, `modes_c.cpp` | Animations |
| `message.cpp` | Text and icons |
| `serial.cpp`, `serial_asm.S` | USB connection, see [Serial Protocol](PROTOCOL.md) |
| `settings.cpp` | Settings stored in EEPROM |
| `config.h` | Color balance, current limit and default message |

## Adding an animation

Only 88 bytes of flash are free, so you need to remove an animation before adding a new one. The web app needs the same change, see the [web app README](../docs/README.md#adding-an-animation).
