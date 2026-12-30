/* يكتب دقة الصورة (نقطة في البوصة) في ملف PNG (قطعة pHYs)، لأن المتصفح لا يكتبها. */
(function (SN) {
  "use strict";
  function setDpi(png, dpi) {
    const ppm = Math.round(dpi / 0.0254);
    const chunk = new Uint8Array(21), v = new DataView(chunk.buffer);
    v.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1;
    v.setUint32(17, SN.zip.crc32(chunk.subarray(4, 17)));
    // تُحذف pHYs القديمة إن وُجدت، وتوضع الجديدة بعد IHDR
    const parts = [png.subarray(0, 33)];
    let p = 33;
    while (p < png.length) {
      const len = new DataView(png.buffer, png.byteOffset + p).getUint32(0);
      const type = String.fromCharCode(...png.subarray(p + 4, p + 8));
      if (type !== "pHYs") parts.push(png.subarray(p, p + 12 + len));
      p += 12 + len;
    }
    return SN.zip.concat([parts[0], chunk, ...parts.slice(1)]);
  }
  SN.png = { setDpi };
})(globalThis.SN = globalThis.SN || {});
