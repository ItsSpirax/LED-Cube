# LED Cube Web App

Web app for controlling the LED cube over USB. It's plain HTML, CSS and JavaScript with no build step and no external dependencies.

## Running it

Open `index.html` in your browser, or start a local server:

```
python -m http.server
```

Then go to http://localhost:8000. Add `?demo` to the URL to use it without a cube.

All paths are relative, so it can be hosted in any folder, including on GitHub Pages.

## Browser support

- Desktop: Chrome, Edge, Opera 89+, Firefox 151+
- Android: Chrome
- Safari and all iOS browsers: demo only, because they don't support USB devices

## Music mode

The app listens to the microphone, filters out background noise and streams frames to the cube that react to the beat. Audio is processed in the browser and is never recorded or uploaded.

Browsers only allow microphone access on HTTPS pages, on localhost, or when the file is opened directly.

If the frames stop, the cube dims to its bottom layer after 1 second and returns to its animation after 10 seconds.

## Files

| File | Description |
|---|---|
| `index.html`, `css/style.css`, `js/ui.js` | User interface |
| `js/controller.js` | Keeps the app and the cube in sync |
| `js/protocol.js` | Serial packets, retries and commands |
| `js/serial.js` | Web Serial connection |
| `js/webusb.js` | WebUSB connection with a CH340 driver, for Android |
| `js/simcube.js` | Simulated cube for the demo |
| `js/engine.js`, `js/modes.js` | Animations, ported from the firmware |
| `js/message.js` | Message rendering and icon slots |
| `js/icons.js` | Color palette and icon library |
| `js/music.js` | Beat detection and music visuals |
| `js/view.js`, `js/model.js` | 3D view of the cube |
| `js/help.js` | Troubleshooting messages |

## Adding an animation

Add it to the firmware first, then add an entry to `MODES` in `js/modes.js` at the same position. If the entry is missing, the app shows a number instead of a name.

## Adding an icon

Add an entry to `LIBRARY` in `js/icons.js`. The format is described at the top of that file.

## License

The Hanken Grotesk font is licensed under the SIL Open Font License, see `fonts/LICENSE.txt`.
