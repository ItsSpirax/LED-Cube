// What to say when something does not work. Which way of connecting is used is decided by what the browser can do;
// the names of browser and system only choose the words.
(function (C) {
  'use strict';
  const WCH = 'https://www.wch-ic.com/downloads/CH341SER_EXE.html';
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent, plat = typeof navigator === 'undefined' ? '' : (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
  const system = /Android/.test(ua) ? 'android' : /iPhone|iPad|iPod/.test(ua) || (/Mac/.test(plat) && navigator.maxTouchPoints > 1) ? 'ios' : /CrOS|Chrome OS|Chromium OS/.test(ua + plat) ? 'chromeos' : /Win/.test(plat) ? 'windows' : /Mac/.test(plat) ? 'mac' : /Linux/.test(plat) ? 'linux' : 'other';
  const firefox = /Firefox\//.test(ua), safari = /Safari\//.test(ua) && !/Chrome|Chromium|Edg/.test(ua);

  // Browsers on Android know serial ports, but wired ones only from Android 17 on; WebUSB reaches the cube on all of them.
  function transport() {
    const usb = C.UsbTransport.supported, serial = C.SerialTransport.supported;
    if (system === 'android') return usb ? C.UsbTransport : serial ? C.SerialTransport : null;
    return serial ? C.SerialTransport : null;
  }

  function unsupported() {
    if (typeof isSecureContext !== 'undefined' && !isSecureContext) return 'Browsers only allow USB on pages opened over https. Open this page with https at the front of its address.';
    if (system === 'ios') return 'iPhones and iPads do not let web pages use USB devices, in any browser. To control the cube, open this page in Chrome on a computer or an Android phone.';
    if (system === 'android') return 'This browser cannot use USB devices. Open this page in Chrome on this phone to control the cube.';
    if (safari) return 'Safari cannot use USB devices. Open this page in Chrome, Edge or Firefox on this Mac to control the cube.';
    if (firefox) return 'This Firefox is too old to use USB devices. Update it to version 151 or newer, or open this page in Chrome or Edge.';
    return 'This browser cannot use USB devices. Open this page in a current Chrome, Edge or Firefox on a computer to control the cube.';
  }

  const PORT = 'The cube has two USB-C ports. Use the one inside the opening in the box: it belongs to the Arduino and is for connecting and programming. The one on the outside is only for power, for everyday use.';
  const CABLE = 'The cable has to carry data. Some only charge.';
  const driver = {
    windows: ['Windows normally installs the driver by itself when the cube is plugged in. If no port appears, get it from the maker of the USB chip: ', { href: WCH, text: 'CH340 driver by WCH' }, '.'],
    mac: 'macOS has the driver built in. If you once installed another CH340 driver, remove it.',
    linux: ['Linux has the driver built in, but your user may need access to serial ports: ', { code: 'sudo usermod -aG dialout $USER' }, ' (the group is uucp on Arch), then log in again.'],
    android: 'The cube has to be plugged into the phone, with a USB-C cable or an OTG adapter.',
  }[system];
  const TEXT = {
    noport: () => ({ head: 'The cube was not in the list?', items: [PORT, CABLE, driver, 'If the list has something else in it, unplug the cube and see which entry goes away.'], all: system !== 'android' }),
    open: () => ({ head: 'The port is there but could not be opened.', items: ['Another program may be using it: Arduino IDE, a serial monitor, or this page in another tab.', system === 'linux' || system === 'windows' ? driver : null, 'Unplug the cube, plug it in and connect again.'] }),
    silent: () => ({ head: 'Something is connected, but it does not answer like the cube.', items: ['It may be another device: choose a different port.', 'Unplug the cube, plug it in without touching its button, and connect again.'] }),
    version: () => ({ head: 'The cube has newer firmware than this page understands. Reload the page to get its latest version.', items: [] }),
  };
  C.help = { system, firefox, transport, unsupported, text: kind => { const t = TEXT[kind](); return { ...t, items: t.items.filter(Boolean) }; } };
})(globalThis.LedCube = globalThis.LedCube || {});
