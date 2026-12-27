// The real cube: a transport over Web Serial.
(function (C) {
  'use strict';
  // USB chips found on Nano boards. "Show all ports" in the page leaves the filter out.
  const CHIPS = [0x1A86, 0x0403, 0x2341, 0x2A03, 0x10C4, 0x067B].map(usbVendorId => ({ usbVendorId }));

  class SerialTransport {
    constructor(port) { this.port = port; this.onData = this.onLost = null; this.open_ = false; this.gone = () => this.lost(); }
    static get supported() { return typeof navigator !== 'undefined' && 'serial' in navigator; }
    static choose(all) { return navigator.serial.requestPort(all ? {} : { filters: CHIPS }); }

    async open() {
      await this.port.open({ baudRate: C.BAUD });
      this.open_ = true;
      this.port.addEventListener('disconnect', this.gone);
      this.writer = this.port.writable.getWriter();
      this.reading = this.read();
    }
    async read() {
      // Noise while the board starts ends a reader, but the port gives a new one. Only a lost device leaves readable empty.
      while (this.open_ && this.port.readable) {
        const reader = this.reader = this.port.readable.getReader();
        try {
          for (;;) { const { value, done } = await reader.read(); if (done) break; if (value && this.onData) this.onData(value); }
        } catch (e) { await C.wait(5); } finally { reader.releaseLock(); }
      }
      this.reader = null;
      if (this.open_) this.lost();
    }
    write(bytes) { return this.writer.write(bytes); }
    lost() { if (!this.open_) return; this.close().catch(() => {}); if (this.onLost) this.onLost(); }
    async close() {
      if (!this.open_) return;
      this.open_ = false;
      this.port.removeEventListener('disconnect', this.gone);
      try { if (this.reader) await this.reader.cancel(); } catch (e) { /* already gone */ }
      await this.reading;
      try { this.writer.releaseLock(); await this.port.close(); } catch (e) { /* already gone */ }
    }
  }
  C.SerialTransport = SerialTransport;
})(globalThis.LedCube = globalThis.LedCube || {});
