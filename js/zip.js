/* ZIP sederhana (tanpa kompresi) untuk backup dan DOCX. Pembaca mendukung 'stored' dan 'deflate' (bila DecompressionStream ada). */
window.KAS = window.KAS || {};
(function () {
  var table = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { var c = 0xFFFFFFFF; for (var i = 0; i < u8.length; i++) c = table[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  var enc = new TextEncoder(), dec = new TextDecoder();

  function toU8(d) {
    if (typeof d === 'string') return Promise.resolve(enc.encode(d));
    if (d instanceof Uint8Array) return Promise.resolve(d);
    if (d && d.arrayBuffer) return d.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return Promise.reject(new Error('Tipe data ZIP tidak didukung.'));
  }
  function dosTime(d) { return { t: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), d: ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() }; }

  /* entries: [{name, data: string|Uint8Array|Blob}] -> Promise<Blob> */
  function build(entries) {
    var parts = [], central = [], offset = 0, dt = dosTime(new Date());
    return entries.reduce(function (chain, e) {
      return chain.then(function () {
        return toU8(e.data).then(function (u8) {
          var name = enc.encode(e.name), crc = crc32(u8);
          var h = new DataView(new ArrayBuffer(30));
          h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
          h.setUint16(10, dt.t, true); h.setUint16(12, dt.d, true); h.setUint32(14, crc, true);
          h.setUint32(18, u8.length, true); h.setUint32(22, u8.length, true); h.setUint16(26, name.length, true); h.setUint16(28, 0, true);
          parts.push(h.buffer, name, u8);
          var c = new DataView(new ArrayBuffer(46));
          c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
          c.setUint16(12, dt.t, true); c.setUint16(14, dt.d, true); c.setUint32(16, crc, true);
          c.setUint32(20, u8.length, true); c.setUint32(24, u8.length, true); c.setUint16(28, name.length, true);
          c.setUint32(42, offset, true);
          central.push(c.buffer, name);
          offset += 30 + name.length + u8.length;
        });
      });
    }, Promise.resolve()).then(function () {
      var csize = 0; central.forEach(function (p) { csize += p.byteLength !== undefined ? p.byteLength : p.length; });
      var end = new DataView(new ArrayBuffer(22));
      end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
      end.setUint32(12, csize, true); end.setUint32(16, offset, true);
      return new Blob(parts.concat(central, [end.buffer]), { type: 'application/zip' });
    });
  }

  /* Membaca ZIP -> Promise<{names:[], getU8(name), getText(name), getBlob(name,mime)}> */
  function read(blob) {
    return (blob.arrayBuffer ? blob.arrayBuffer() : Promise.resolve(blob)).then(function (buf) {
      var u8 = new Uint8Array(buf), dv = new DataView(buf), eocd = -1;
      for (var i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      if (eocd < 0) throw new Error('Bukan file ZIP yang valid.');
      var total = dv.getUint16(eocd + 10, true), p = dv.getUint32(eocd + 16, true), files = {}, names = [];
      for (var k = 0; k < total; k++) {
        if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Struktur ZIP rusak.');
        var method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
        var nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
        var name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
        files[name] = { method: method, csize: csize, usize: usize, off: off }; names.push(name);
        p += 46 + nl + el + cl;
      }
      function data(name) {
        var f = files[name]; if (!f) return Promise.reject(new Error('Berkas tidak ada di ZIP: ' + name));
        var ln = dv.getUint16(f.off + 26, true), le = dv.getUint16(f.off + 28, true), start = f.off + 30 + ln + le;
        var raw = u8.subarray(start, start + f.csize);
        if (f.method === 0) return Promise.resolve(raw);
        if (f.method === 8 && typeof DecompressionStream === 'function') {
          var ds = new DecompressionStream('deflate-raw');
          return new Response(new Blob([raw]).stream().pipeThrough(ds)).arrayBuffer().then(function (b) { return new Uint8Array(b); });
        }
        return Promise.reject(new Error('Metode kompresi ZIP tidak didukung.'));
      }
      return {
        names: names,
        has: function (n) { return !!files[n]; },
        getU8: data,
        getText: function (n) { return data(n).then(function (d) { return dec.decode(d); }); },
        getBlob: function (n, mime) { return data(n).then(function (d) { return new Blob([d], { type: mime || 'application/octet-stream' }); }); }
      };
    });
  }
  KAS.zip = { build: build, read: read, crc32: crc32 };
})();
