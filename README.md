# 5x5x5 RGB LED Cube

![LED cube demo](images/demo.webp)

A 5x5x5 RGB LED cube built with an Arduino Nano, 74HC595 shift registers and 125 LEDs. It has 17 animations, a music mode and custom messages, and you can control it from the browser over USB.

**[Web app](https://itsspirax.github.io/LED-Cube/)** | **[Try the demo](https://itsspirax.github.io/LED-Cube/?demo)** (no cube needed) | **[Video](https://youtu.be/6uQVJfsOIuA)**

## Contents

- [Features](#features)
- [Animations](#animations)
- [Music mode](#music-mode)
- [Usage](#usage)
- [Build your own](#build-your-own)
- [Project structure](#project-structure)
- [License](#license)

## Features

- 17 animations
- Music mode that reacts to your device's microphone
- Up to 8 custom messages with text and icons
- 32 built-in icons, and you can draw your own
- Adjustable brightness, auto play and shuffle
- Settings are saved on the cube, so it also runs from any USB charger
- Nothing to install, the web app runs in the browser

<table>
<tr><td align="center"><img src="images/finished-cube.jpg" width="270" alt="Finished cube running Rainbow"><br>Finished cube</td><td align="center"><img src="images/close-up.jpg" width="270" alt="Close-up of the LEDs"><br>Hand-soldered LEDs</td><td align="center"><img src="images/lid-glow.jpg" width="270" alt="Lid glowing in the dark"><br>Glow-in-the-dark lid</td></tr>
</table>

## Animations

<table>
<tr><td align="center"><img src="images/animations/fireworks.webp" width="270" alt="Fireworks"><br>Fireworks</td><td align="center"><img src="images/animations/heart.webp" width="270" alt="Heart"><br>Heart</td><td align="center"><img src="images/animations/tornado.webp" width="270" alt="Tornado"><br>Tornado</td></tr>
<tr><td align="center"><img src="images/animations/storm.webp" width="270" alt="Storm"><br>Storm</td><td align="center"><img src="images/animations/snake.webp" width="270" alt="Snake"><br>Snake</td><td align="center"><img src="images/animations/atom.webp" width="270" alt="Atom"><br>Atom</td></tr>
</table>

[See all 17 animations](images/animations/README.md)

## Music mode

<a href="https://youtu.be/6uQVJfsOIuA"><img src="images/video-thumbnail.jpg" width="560" alt="Watch the video"></a>

The web app listens to the microphone and the cube reacts to the beat. Audio is processed in the browser and is never recorded or uploaded.

## Usage

### Web app

1. Plug the cube into a computer or Android phone. Use the USB-C port on the Nano, the other port is power only.
2. Open the [web app](https://itsspirax.github.io/LED-Cube/) and click **Connect**.
3. Select the cube in the list.

| Platform | Supported browsers |
|---|---|
| Desktop | Chrome, Edge, Opera, Firefox |
| Android | Chrome |
| iPhone and iPad | Demo only, iOS browsers don't support USB devices |

### Button

| Button | Action |
|---|---|
| 1 press | Next animation or message |
| 2 presses | Show brightness, then press again to change it |
| 3 presses | Turn auto play on or off |
| Hold | Switch between animations and messages |
| Hold while plugging in | LED test |

## Build your own

1. Get the parts, print the enclosure and solder the cube: [hardware guide](hardware/README.md)
2. Upload the firmware: [firmware guide](firmware/README.md)
3. Connect the cube to the [web app](https://itsspirax.github.io/LED-Cube/)

This one took about 55 hours, including design, soldering and software.

## Project structure

| Folder | Contents |
|---|---|
| [`docs`](docs) | Web app, hosted on GitHub Pages |
| [`firmware`](firmware) | Arduino Nano firmware and [serial protocol](firmware/PROTOCOL.md) |
| [`hardware`](hardware) | Parts list, wiring, STL and CAD files |
| [`images`](images) | Photos and animation previews |

## License

This project is licensed under the [MIT License](LICENSE).

The web app uses the Hanken Grotesk font, licensed under the [SIL Open Font License](docs/fonts/LICENSE.txt).

Music in the video: Janji - Heroes Tonight (feat. Johnning), provided by NoCopyrightSounds.
