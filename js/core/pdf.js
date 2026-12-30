/* ملف PDF متجه صغير بلا خطوط (كل نص مسارات)، ألوانه CMYK — للباركود ورمز QR وقالب الغلاف. */
(function (SN) {
  "use strict";
  const n4 = (v) => { const s = (Math.round(v * 10000) / 10000).toString(); return s === "-0" ? "0" : s; };

  // مسار SVG مطلق (M L Q C Z) بالملّيمتر ← أوامر PDF بالنقاط (الصادي معكوس)
  function svgPathToPdf(d, k, Hp) {
    const toks = d.match(/[MLQCZ]|-?[0-9.]+(?:e-?[0-9]+)?/gi) || [];
    const out = [];
    let i = 0, cmd = null, cx = 0, cy = 0, sx = 0, sy = 0;
    const num = () => parseFloat(toks[i++]);
    const X = (x) => n4(x * k), Y = (y) => n4(Hp - y * k);
    while (i < toks.length) {
      if (/^[MLQCZ]$/i.test(toks[i])) cmd = toks[i++].toUpperCase();
      if (cmd === "Z") { out.push("h"); cx = sx; cy = sy; cmd = null; continue; }
      if (cmd === "M") { cx = num(); cy = num(); sx = cx; sy = cy; out.push(`${X(cx)} ${Y(cy)} m`); cmd = "L"; }
      else if (cmd === "L") { cx = num(); cy = num(); out.push(`${X(cx)} ${Y(cy)} l`); }
      else if (cmd === "Q") {
        const qx = num(), qy = num(), ex = num(), ey = num();
        const c1x = cx + 2 / 3 * (qx - cx), c1y = cy + 2 / 3 * (qy - cy), c2x = ex + 2 / 3 * (qx - ex), c2y = ey + 2 / 3 * (qy - ey);
        out.push(`${X(c1x)} ${Y(c1y)} ${X(c2x)} ${Y(c2y)} ${X(ex)} ${Y(ey)} c`); cx = ex; cy = ey;
      } else if (cmd === "C") {
        const a = [num(), num(), num(), num(), num(), num()];
        out.push(`${X(a[0])} ${Y(a[1])} ${X(a[2])} ${Y(a[3])} ${X(a[4])} ${Y(a[5])} c`); cx = a[4]; cy = a[5];
      } else i++;
    }
    return out.join("\n");
  }

  // pages: [{w, h (نقاط)، content (أوامر الرسم)}] ← بايتات PDF
  function make(pages, { title = "" } = {}) {
    const objs = [];
    const add = (s) => { objs.push(s); return objs.length; };
    const catalog = add(null), pagesId = add(null);
    const kids = [];
    for (const p of pages) {
      const body = new TextEncoder().encode(p.content);
      const content = add(`<< /Length ${body.length} >>\nstream\n${p.content}\nendstream`);
      const box = `[0 0 ${n4(p.w)} ${n4(p.h)}]`;
      kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox ${box} /TrimBox ${box} /Resources << >> /Contents ${content} 0 R >>`));
    }
    objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => k + " 0 R").join(" ")}] /Count ${kids.length} >>`;
    const info = add(`<< /Producer (Sunnah Nashriyoti Studio Lite)${title ? ` /Title <FEFF${[...title].map((c) => c.codePointAt(0) > 0xffff ? "" : c.charCodeAt(0).toString(16).padStart(4, "0")).join("")}>` : ""} >>`);
    const enc = new TextEncoder();
    const chunks = [enc.encode("%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")];
    let off = chunks[0].length;
    const xref = [];
    objs.forEach((o, idx) => {
      xref.push(off);
      const b = enc.encode(`${idx + 1} 0 obj\n${o}\nendobj\n`);
      chunks.push(b); off += b.length;
    });
    let tail = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + xref.map((x) => String(x).padStart(10, "0") + " 00000 n \n").join("");
    tail += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${off}\n%%EOF\n`;
    chunks.push(enc.encode(tail));
    return SN.zip.concat(chunks);
  }

  // لون #rrggbb ← CMYK (كما في core/qr.cmyk)
  function cmyk(hex) {
    const m = /^#?([0-9a-fA-F]{6})$/.exec(hex.trim());
    if (!m) throw new Error(`اللون «${hex}» غير صحيح: يُكتب مثل ‎#1a5c3a`);
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].substr(i, 2), 16) / 255);
    const k = 1 - Math.max(r, g, b);
    if (k > 0.999) return [0, 0, 0, 1];
    return [r, g, b].map((v) => Math.round((1 - v - k) / (1 - k) * 10000) / 10000).concat([Math.round(k * 10000) / 10000]);
  }

  SN.pdf = { make, svgPathToPdf, cmyk, n4 };
})(globalThis.SN = globalThis.SN || {});
