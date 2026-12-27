# Serial Protocol

Protocol version 1, used between the web app and the cube.

## Connection

- USB serial, 38400 baud, 8N1
- Opening the port resets the Nano. Wait up to 2 seconds for the bootloader before sending anything.
- The cube only replies to requests. It never sends data on its own.
- Send one request at a time and wait for the reply.

## Packet format

```
Request:  A5 cmd len payload[len] crc
Reply:    5A cmd|80 len payload[len] crc
Error:    5A 7F 02 cmd error crc
```

- All values are in hex. `len` is 0 to 64 (decimal).
- `crc` is CRC-8 with polynomial 0x07 and initial value 0, calculated over cmd, len and payload.
- Multi-byte values are little-endian.
- An incomplete packet is dropped after 100 ms without new data.

| Error | Meaning |
|---|---|
| 1 | Unknown command |
| 2 | Wrong length |
| 3 | Invalid value |
| 4 | Wrong CRC |

The web app waits up to 1 second for a reply and tries 3 times. It ignores any bytes that aren't part of a valid reply.

Write commands are confirmed as soon as the new value is active. Saving to EEPROM continues in the background, and `saving` in STATUS is 1 until it's done.

## Commands

| Cmd | Name | Payload | Reply payload |
|---|---|---|---|
| 01 | HELLO | - | protocol version (1), firmware major, firmware minor, number of animations (17), message slots (8), max message length (24), icon slots (8) |
| 02 | STATUS | - | mode, item, preview (0/1), brightness level (0 to 4, 0 = full), auto, seconds, saving (0/1), seed (2 bytes), time in ms (4 bytes), sweep, sign |
| 03 | PLAY | mode, item | - |
| 04 | SET | level, auto, seconds (5 to 120) | - |
| 05 | GET ORDER | - | 17 bytes, see [Animation order](#animation-order) |
| 06 | SET ORDER | 17 bytes | - |
| 07 | GET MESSAGE | slot (0 to 7) | slot, color, speed, 0 to 24 characters. No characters means the slot is empty |
| 08 | SET MESSAGE | slot, color, speed, 0 to 24 characters | - |
| 09 | GET ICON | slot (0 to 7) | slot, 63 bytes |
| 0A | SET ICON | slot, 63 bytes | - |
| 0B | PREVIEW | 63 bytes | - |
| 0C | DEFAULTS | 5A | - |
| 0D | BUTTON | 1 = down, 0 = up | - |

Notes:

- `auto` is 0 for off and 1 for on. Add 2 to enable shuffle.
- PLAY returns error 3 for an empty message slot. It can play animations that are turned off.
- SET MESSAGE returns error 3 if it would delete the last message.
- PREVIEW shows an icon until the next PLAY, a button press, or 10 seconds without another PREVIEW. For live frames such as music mode, add 16 to the last byte. If the frames stop for 1 second, only the bottom layer stays on, in the color of the last frame, until the 10 seconds are over.
- DEFAULTS resets all settings: one message (HAPPY NEW YEAR 2027, fast) and auto play on.
- BUTTON does the same as the button on the cube. A press is released after 1.5 seconds, so repeat it to hold the button longer.

## Modes

| Mode | Shown as | Item |
|---|---|---|
| 0 | A | Animation ID |
| 1 | M | Message slot |

The cube remembers the last mode. After a restart it shows the last animation or message that was picked by hand.

## Animation order

GET ORDER and SET ORDER use one byte per animation, in playback order. Bit 7 is set if the animation is turned off. Each animation has to appear exactly once, and at least one has to be on.

Animation IDs never change:

| ID | Name | ID | Name | ID | Name |
|---|---|---|---|---|---|
| 0 | Rainbow | 6 | Fire | 12 | Boxes |
| 1 | Pulse | 7 | Swap | 13 | Tornado |
| 2 | DNA | 8 | Storm | 14 | Atom |
| 3 | Fireworks | 9 | Heart | 15 | Pipes |
| 4 | Wave | 10 | Fold | 16 | Tetris |
| 5 | Snake | 11 | Breathe | | |

Default order: 0, 2, 11, 3, 4, 5, 6, 7, 8, 9, 10, 12, 16, 13, 14, 15, 1

## Button

| Button | Action |
|---|---|
| 1 press | Next item in the current mode |
| 2 presses | Show the brightness as 1 to 5 white layers. While it's visible (2 seconds), each press changes it by one step |
| 3 presses | Turn auto play on (green play symbol) or off (red pause symbol) for both modes |
| 4 or more presses | Same as 1 press |
| Hold for 0.6 s | Switch mode. The letter A or M stays on while the button is held and for 0.7 s after |
| Hold while plugging in | LED test. Press once to exit |

The button and auto play skip empty message slots and animations that are turned off.

## Auto play

- Animations change after the set number of seconds.
- Messages change after they have been shown once. A message with a single icon changes after the set number of seconds.
- With shuffle on, animations play in random order, and each one plays once before any repeats. Messages always play in order.
- With auto play off, messages repeat and single icons stay on.

## Messages

- Allowed characters are space, `A-Z`, `0-9`, `!`, `?`, `.` and `-` in ASCII. `*` is a flat heart. Bytes 80 to 87 (hex) are icon slots 0 to 7. Anything else returns error 3.
- Color 0 gives each letter a different color. Colors 1 to 15 are palette colors.
- Speed is 0 (slow), 1 (normal) or 2 (fast).
- All messages share the 8 icon slots, so the cube can store up to 8 different icons.

## Icons

An icon is 5x5x5 voxels with 4 bits per voxel, stored in 63 bytes.

Voxel number: `n = x * 25 + y * 5 + z`

- x: 0 to 4, left to right
- y: 0 to 4, front to back
- z: 0 to 4, bottom to top

Voxel `n` is in byte `n / 2`. Even voxels use the low nibble and odd voxels the high nibble. The last high nibble is 0.

### Palette

The RGB values are engine values. The light output is the value squared, and the firmware corrects the color balance for the LEDs.

| n | name | r g b | n | name | r g b |
|---|---|---|---|---|---|
| 0 | off | 0 0 0 | 8 | cyan | 0 140 155 |
| 1 | white | 235 235 235 | 9 | blue | 0 60 245 |
| 2 | soft white | 110 110 110 | 10 | indigo | 100 0 254 |
| 3 | red | 255 0 0 | 11 | purple | 179 0 248 |
| 4 | orange | 249 100 0 | 12 | pink | 246 0 176 |
| 5 | yellow | 224 165 0 | 13 | rose | 255 0 90 |
| 6 | green | 30 180 10 | 14 | brown | 120 50 0 |
| 7 | teal | 0 160 105 | 15 | dark green | 0 90 10 |

## Syncing the animation

The web app uses the STATUS reply to show the same frame as the cube. It asks about 7 times per second.

- `seed` is the state of the random generator when the item started.
- `time` is the time since the item started. A frame takes 16.68 ms but counts as 16 ms, so the current frame is `time / 16 + 1`.
- `sweep` is the progress of the transition between two items:

| Value | Meaning |
|---|---|
| 0 to 16 | The item is appearing, layer by layer from the bottom. 16 = fully visible |
| 64 + n | The item is disappearing, step n of 16 |
| 128 + n | The previous item is still disappearing and this one hasn't started |

- The lower two bits of `sign` show which symbol is on the cube. The animation is paused while a symbol is shown.

| Value | Symbol |
|---|---|
| 0 | None |
| 1 | Brightness |
| 2 | Auto play on or off |
| 3 | Mode letter |

- The upper six bits of `sign` count button events. The counter goes up once for each press and once for each release, so an odd number means the button is down.
