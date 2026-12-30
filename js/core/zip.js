/* ملفات ZIP (وورد docx حزمة ZIP): قراءة (المضغوط بـDeflate يُفك بـDecompressionStream) وكتابة بلا ضغط. */
(function (SN) {
  "use strict";
  const TABLE = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
    return t;
  })();
  function crc32(bytes, crc = 0) {
    crc = ~crc >>> 0;
    for (let i = 0; i < bytes.length; i++) crc = TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    return (~crc) >>> 0;
  }
  const enc = new TextEncoder();
  const toBytes = (d) => typeof d === "string" ? enc.encode(d) : (d instanceof Uint8Array ? d : new Uint8Array(d));

  // files: [[الاسم، المحتوى (نص أو بايتات)], ...] ← Uint8Array
  function write(files) {
    const parts = [], central = [];
    let off = 0;
    const dosTime = 0, dosDate = (2026 - 1980) << 9 | 12 << 5 | 30;   // تاريخ ثابت: الناتج نفسه في كل مرة
    for (const [name, data] of files) {
      const nb = enc.encode(name), body = toBytes(data), crc = crc32(body);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, dosTime, true); h.setUint16(12, dosDate, true); h.setUint32(14, crc, true);
      h.setUint32(18, body.length, true); h.setUint32(22, body.length, true); h.setUint16(26, nb.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nb, body);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, dosTime, true); c.setUint16(14, dosDate, true); c.setUint32(16, crc, true);
      c.setUint32(20, body.length, true); c.setUint32(24, body.length, true); c.setUint16(28, nb.length, true);
      c.setUint32(42, off, true);
      central.push(new Uint8Array(c.buffer), nb);
      off += 30 + nb.length + body.length;
    }
    const csize = central.reduce((s, b) => s + b.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, csize, true); e.setUint32(16, off, true);
    return concat([...parts, ...central, new Uint8Array(e.buffer)]);
  }

  function concat(list) {
    const out = new Uint8Array(list.reduce((s, b) => s + b.length, 0));
    let p = 0; for (const b of list) { out.set(b, p); p += b.length; }
    return out;
  }

  async function inflateRaw(bytes) {
    const ds = new DecompressionStream("deflate-raw");
    const buf = await new Response(new Blob([bytes]).stream().pipeThrough(ds)).arrayBuffer();
    return new Uint8Array(buf);
  }

  // ← Map(الاسم ← بايتات)، بترتيب الملف
  async function read(bytes) {
    bytes = toBytes(bytes);
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let e = bytes.length - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error("ليس ملف وورد (docx) صحيحًا");
    const count = v.getUint16(e + 10, true);
    let p = v.getUint32(e + 16, true);
    const dec = new TextDecoder();
    const out = new Map();
    for (let i = 0; i < count; i++) {
      if (v.getUint32(p, true) !== 0x02014b50) throw new Error("ملف ZIP تالف");
      const method = v.getUint16(p + 10, true), csize = v.getUint32(p + 20, true);
      const nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true);
      const local = v.getUint32(p + 42, true);
      const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen));
      const ln = v.getUint16(local + 26, true), lx = v.getUint16(local + 28, true);
      const data = bytes.subarray(local + 30 + ln + lx, local + 30 + ln + lx + csize);
      if (method === 0) out.set(name, data.slice());
      else if (method === 8) out.set(name, await inflateRaw(data));
      else throw new Error("طريقة ضغط غير معروفة في الملف");
      p += 46 + nlen + xlen + clen;
    }
    return out;
  }

  SN.zip = { write, read, crc32, concat };
})(globalThis.SN = globalThis.SN || {});
