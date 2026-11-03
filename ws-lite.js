'use strict';
/**
 * Minimális WebSocket szerver (RFC 6455) a Node beépített moduljaival, hogy a
 * projekt továbbra is függőség nélküli maradjon. Csak annyit tud, amennyi a 2D
 * módhoz kell: szöveges üzenetek, ping/pong, lezárás. Bináris keret nincs.
 */
const crypto = require('crypto');
const { EventEmitter } = require('events');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_PAYLOAD = 64 * 1024;
// Ha egy kliens ennyinél többet nem olvasott még ki, inkább bontjuk, mint hogy a memóriát egye.
const MAX_BACKLOG = 1024 * 1024;

class Conn extends EventEmitter {
  constructor(socket) {
    super();
    this.socket = socket;
    this.buf = Buffer.alloc(0);
    this.frags = [];
    this.fragLen = 0;
    this.open = true;
    socket.on('data', d => this._data(d));
    // Egy megszakadt kapcsolat hibája sosem dönthet le mindenki más játékát.
    socket.on('error', () => this._closed());
    socket.on('close', () => this._closed());
  }

  send(text) {
    if (!this.open) return;
    if (this.socket.writableLength > MAX_BACKLOG) { this.close(1008); return; }
    this._write(0x1, Buffer.from(text, 'utf8'));
  }

  close(code = 1000) {
    if (!this.open) return;
    const p = Buffer.alloc(2);
    p.writeUInt16BE(code);
    this._write(0x8, p);
    this.open = false;
    this.socket.end();
    this.emit('close', code);
  }

  _data(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (this.open) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = (b[0] & 0x80) !== 0;
      const op = b[0] & 0x0f;
      const masked = (b[1] & 0x80) !== 0;
      let len = b[1] & 0x7f;
      let off = 2;
      if (len === 126) {
        if (b.length < 4) return;
        len = b.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (b.length < 10) return;
        if (b.readUInt32BE(2) !== 0) return this.close(1009);
        len = b.readUInt32BE(6);
        off = 10;
      }
      // A böngésző minden keretét maszkolja; ha nem, az protokollhiba.
      if (!masked) return this.close(1002);
      if (len > MAX_PAYLOAD) return this.close(1009);
      if (b.length < off + 4 + len) return;

      const mask = b.subarray(off, off + 4);
      const data = Buffer.from(b.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < len; i++) data[i] ^= mask[i & 3];
      this.buf = b.subarray(off + 4 + len);
      this._frame(fin, op, data);
    }
  }

  _frame(fin, op, data) {
    if (op === 0x8) return this.close();
    if (op === 0x9) return this._write(0xA, data);
    if (op === 0xA) return;
    if (op !== 0x1 && op !== 0x0) return this.close(1003);

    this.frags.push(data);
    this.fragLen += data.length;
    if (this.fragLen > MAX_PAYLOAD) return this.close(1009);
    if (!fin) return;
    const text = Buffer.concat(this.frags).toString('utf8');
    this.frags = [];
    this.fragLen = 0;
    this.emit('message', text);
  }

  _write(op, payload) {
    const len = payload.length;
    let head;
    if (len < 126) {
      head = Buffer.from([0x80 | op, len]);
    } else if (len < 65536) {
      head = Buffer.alloc(4);
      head[0] = 0x80 | op;
      head[1] = 126;
      head.writeUInt16BE(len, 2);
    } else {
      head = Buffer.alloc(10);
      head[0] = 0x80 | op;
      head[1] = 127;
      head.writeUInt32BE(0, 2);
      head.writeUInt32BE(len, 6);
    }
    if (this.socket.destroyed) return this._closed();
    this.socket.write(Buffer.concat([head, payload]));
  }

  _closed() {
    if (!this.open) return;
    this.open = false;
    this.socket.destroy();
    this.emit('close', 1006);
  }
}

/**
 * A `pathname` címre érkező WebSocket-kéréseket elfogadja, és minden új
 * kapcsolatot átad az `onConnect(conn, url)` függvénynek.
 */
/** Végpontok szerverenként: több útvonal (pl. /ws és /hub) is ráköthető ugyanarra a szerverre. */
const routesOf = new WeakMap();

function attach(server, pathname, onConnect) {
  let routes = routesOf.get(server);
  if (!routes) {
    routes = new Map();
    routesOf.set(server, routes);
    server.on('upgrade', (req, socket) => {
      socket.on('error', () => socket.destroy());
      let url;
      try { url = new URL(req.url, 'http://localhost'); } catch (e) { socket.destroy(); return; }
      const key = req.headers['sec-websocket-key'];
      const handler = routes.get(url.pathname);
      if (!handler || !key || String(req.headers.upgrade).toLowerCase() !== 'websocket') {
        socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
        return;
      }
      const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        'Sec-WebSocket-Accept: ' + accept + '\r\n\r\n'
      );
      socket.setNoDelay(true);
      handler(new Conn(socket), url, req);
    });
  }
  routes.set(pathname, onConnect);
}

module.exports = { attach };
