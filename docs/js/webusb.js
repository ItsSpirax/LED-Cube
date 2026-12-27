// The real cube on Android: browsers there have no serial port for a USB cable before Android 17, but they have WebUSB.
// So this talks to the CH340 chip itself. Same interface as the Web Serial transport.
(function (C) {
  'use strict';
  const IDS = [{ vendorId: 0x1A86, productId: 0x7523 }, { vendorId: 0x1A86, productId: 0x5523 }, { vendorId: 0x1A86, productId: 0x7522 }];
  const VERSION = 0x5F, READ_REG = 0x95, WRITE_REG = 0x9A, INIT = 0xA1, MODEM = 0xA4;
  const READS = 32;
  const REG_BAUD = 0x1312, REG_LINE = 0x2518, LINE_8N1 = 0xC3, DTR = 0x20, RTS = 0x40;

  // speed = 48 MHz / (8 * divisor), good from 23.5 kbit/s to 3 Mbit/s: all we need is 38400
  function baudValue(baud, version) {
    const div = Math.round(48e6 / 8 / baud);
    if (div < 2 || div > 255) throw new RangeError('speed not supported');
    return (256 - div) << 8 | 3 | (version > 0x27 ? 0x80 : 0);   // bit 7: hand over bytes at once instead of 32 at a time
  }

  class UsbTransport {
    constructor(device) { this.port = device; this.onData = this.onLost = null; this.open_ = false; this.gone = e => { if (e.device === this.port) this.lost(); }; }
    static get supported() { return typeof navigator !== 'undefined' && 'usb' in navigator; }
    static choose() { return navigator.usb.requestDevice({ filters: IDS }); }

    async out(request, value, index) {
      const r = await this.port.controlTransferOut({ requestType: 'vendor', recipient: 'device', request, value, index });
      if (r.status !== 'ok') throw new Error('the USB chip refused a setting');
    }
    async open() {
      const d = this.port;
      await d.open();
      try {
        if (d.configuration === null) await d.selectConfiguration(1);
        const face = d.configuration.interfaces.find(i => i.alternate.endpoints.some(e => e.type === 'bulk')), ends = face.alternate.endpoints.filter(e => e.type === 'bulk');
        await d.claimInterface(face.interfaceNumber);
        this.input = ends.find(e => e.direction === 'in'); this.output = ends.find(e => e.direction === 'out');
        const v = await d.controlTransferIn({ requestType: 'vendor', recipient: 'device', request: VERSION, value: 0, index: 0 }, 2);
        const version = v.data && v.data.byteLength ? v.data.getUint8(0) : 0;
        // Speed and format go with the start-up command, as in the maker's own driver. Some chips (seen: version 0x31, device 2.4.0) take them
        // only this way and ignore the registers. Others may do the opposite, so look, and write the registers if it did not work.
        const speed = baudValue(C.BAUD, version);
        await this.out(INIT, LINE_8N1 << 8 | 0x9C, speed | 0x88);
        const r = await d.controlTransferIn({ requestType: 'vendor', recipient: 'device', request: READ_REG, value: REG_BAUD, index: 0 }, 2).catch(() => null);
        if (!r || !r.data || r.data.byteLength < 2 || r.data.getUint8(1) !== speed >> 8 || (r.data.getUint8(0) & 7) !== (speed & 7)) {
          await this.out(WRITE_REG, speed, REG_BAUD);
          if (version >= 0x30) await this.out(WRITE_REG, LINE_8N1, REG_LINE);
        }
        await this.out(MODEM, 0xFFFF, 0);                         // lines are inverted: all off, then DTR and RTS on. That restarts the
        await C.wait(20);                                         // board, as opening a serial port does.
        await this.out(MODEM, 0xFFFF & ~(DTR | RTS), 0);
      } catch (e) { await d.close().catch(() => {}); throw e; }
      this.open_ = true;
      navigator.usb.addEventListener('disconnect', this.gone);
      this.reading = this.read();
    }
    // The chip holds few bytes and hands them over in crumbs, each ending a transfer. A phone may need longer for the next one than
    // the chip can wait, so enough of them for the longest answer are under way all the time.
    async read() {
      const next = () => { const p = this.port.transferIn(this.input.endpointNumber, this.input.packetSize * 4); p.catch(() => {}); return p; };
      const queue = Array.from({ length: READS }, next);
      let errors = 0;
      while (this.open_) {
        try {
          const r = await queue.shift();
          if (!this.open_) break;
          if (r.status === 'stall') await this.port.clearHalt('in', this.input.endpointNumber);
          else if (r.data && r.data.byteLength && this.onData) this.onData(new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength));
          errors = 0;
        } catch (e) { if (!this.open_) break; if (++errors > 4) { this.lost(); break; } await C.wait(10); }
        if (this.open_) queue.push(next());
      }
    }
    async write(bytes) {
      const r = await this.port.transferOut(this.output.endpointNumber, bytes);
      if (r.status === 'stall') await this.port.clearHalt('out', this.output.endpointNumber);
    }
    lost() { if (!this.open_) return; this.close().catch(() => {}); if (this.onLost) this.onLost(); }
    async close() {
      if (!this.open_) return;
      this.open_ = false;
      navigator.usb.removeEventListener('disconnect', this.gone);
      await this.port.close().catch(() => {});
    }
  }
  C.UsbTransport = UsbTransport; C.ch340 = { baudValue };
})(globalThis.LedCube = globalThis.LedCube || {});
