/* باركود ISBN / EAN-13 — منقول من core/barcode.py بالهندسة نفسها (ملّيمتر). الأرقام تُرسم مسارات من Liberation Sans
   (مطابق لمقاييس Arial الذي يرسم به البرنامج)، فلا يحتاج SVG ولا PDF خطًّا. */
(function (SN) {
  "use strict";
  const L = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
  const G = ["0100111", "0110011", "0011011", "0100001", "0011101", "0111001", "0000101", "0010001", "0001001", "0010111"];
  const R = ["1110010", "1100110", "1101100", "1000010", "1011100", "1001110", "1010000", "1000100", "1001000", "1110100"];
  const PARITY = ["LLLLLL", "LLGLGG", "LLGGLG", "LLGGGL", "LGLLGG", "LGGLLG", "LGGGLL", "LGLGLG", "LGLGGL", "LGGLGL"];
  const GUARD = new Set([0, 1, 2, 45, 46, 47, 48, 49, 92, 93, 94]);
  const X_NOMINAL = 0.33, H_NOMINAL = 22.85, DIGIT_EM = 0.716;

  const ean13Check = (d12) => {
    let s = 0; for (let i = 0; i < 12; i++) s += +d12[i] * (i % 2 ? 3 : 1);
    return String((10 - s % 10) % 10);
  };
  const isbn10To13 = (d10) => "978" + d10.slice(0, 9) + ean13Check("978" + d10.slice(0, 9));
  function isbn10Valid(s) {
    s = s.replace(/[^0-9Xx]/g, "");
    if (s.length !== 10 || !/^[0-9]{9}$/.test(s.slice(0, 9)) || !/[0-9Xx]/.test(s[9])) return false;
    let tot = 0; for (let i = 0; i < 10; i++) tot += (10 - i) * ("Xx".includes(s[i]) ? 10 : +s[i]);
    return tot % 11 === 0;
  }
  function normalize(code) {
    const raw = code.replace(/[^0-9Xx]/g, "");
    if (raw.length === 10) {
      if (!isbn10Valid(raw)) throw new Error("رقم ISBN-10 غير صحيح: رقم التحقق لا يطابق");
      return isbn10To13(raw);
    }
    if (raw.length === 12 && /^[0-9]+$/.test(raw)) return raw + ean13Check(raw);
    if (raw.length === 13 && /^[0-9]+$/.test(raw)) {
      if (ean13Check(raw.slice(0, 12)) !== raw[12]) throw new Error(`رقم التحقق خطأ: الأخير يجب أن يكون ${ean13Check(raw.slice(0, 12))}`);
      return raw;
    }
    throw new Error("أدخل 13 رقمًا (أو 12 فيُحسب الأخير، أو ISBN-10)");
  }
  function isbnLabel(code, d13) {
    if (!d13.startsWith("978") && !d13.startsWith("979")) return null;
    const given = code.trim().toUpperCase().split("ISBN").join("").split(":").join("").trim();
    if (given.includes("-") && given.replace(/[^0-9]/g, "") === d13 && /^[0-9]+(-[0-9]+){1,4}$/.test(given)) return "ISBN " + given;
    return "ISBN " + d13;
  }
  function bits(d13) {
    const first = +d13[0];
    let b = "101";
    for (let k = 0; k < 6; k++) b += (PARITY[first][k] === "L" ? L : G)[+d13[1 + k]];
    b += "01010";
    for (let k = 7; k < 13; k++) b += R[+d13[k]];
    return b + "101";
  }
  // round في بايثون: تقريب المنتصف إلى الزوجي
  const pyRound = (v) => { const f = Math.floor(v), d = v - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); };

  function geometry(code, mag = 1.0, heightPct = 100, label = true, snapDpi = null) {
    if (!(mag >= 0.8 && mag <= 2.0)) throw new Error("التكبير المسموح في EAN-13 من 80% إلى 200%");
    if (!(heightPct >= 25 && heightPct <= 100)) throw new Error("ارتفاع الأعمدة من 25% إلى 100% من الاسمي");
    const d = normalize(code), b = bits(d), X = X_NOMINAL * mag;
    const snap = snapDpi ? (v) => pyRound(v * snapDpi / 25.4) * 25.4 / snapDpi : (v) => v;
    const lab = label ? isbnLabel(code, d) : null;
    const fsDigit = 3.2 * mag, fsLabel = 2.4 * mag;
    const top = lab ? snap(fsLabel * DIGIT_EM + 1.2 * mag) : 0.0;
    const Hn = H_NOMINAL * mag * heightPct / 100.0;
    const ql = 11 * X, qr = 7 * X;
    const width = snap(ql + 95 * X + qr);
    const bars = [];
    let i = 0;
    while (i < 95) {
      if (b[i] === "1") {
        let j = i; while (j < 95 && b[j] === "1") j++;
        const guard = GUARD.has(i);
        const x0 = snap(ql + i * X), x1 = snap(ql + j * X);
        bars.push([x0, top, x1 - x0, snap(top + Hn + (guard ? 5 * X : 0)) - top]);
        i = j;
      } else i++;
    }
    const base = top + Hn + 0.35 * mag + fsDigit * DIGIT_EM;
    const texts = [[ql - 0.6 * X, base, d[0], "end", fsDigit]];
    for (let k = 0; k < 6; k++) texts.push([ql + (3 + 7 * k + 3.5) * X, base, d[1 + k], "middle", fsDigit]);
    for (let k = 0; k < 6; k++) texts.push([ql + (50 + 7 * k + 3.5) * X, base, d[7 + k], "middle", fsDigit]);
    if (lab) texts.push([ql + 47.5 * X, top - 0.8 * mag, lab, "middle", fsLabel]);
    const height = snap(base + 0.6 * mag);
    return { digits: d, label: lab, width, height, bars, texts, module: X, bar_height: Hn };
  }

  // ---- الأرقام مسارات ----
  const GL = () => globalThis.SN_GLYPHS.glyphs;
  const textWidth = (t, fs) => [...t].reduce((s, c) => s + (GL()[c] ? GL()[c].adv : 0.5), 0) * fs;
  // مسار SVG لنص عند (x, y خط الأساس) بحجم fs (ملّيمتر)
  function textPath(x, y, t, anchor, fs) {
    const tw = textWidth(t, fs);
    let pen = x - (anchor === "end" ? tw : anchor === "middle" ? tw / 2 : 0);
    let out = "";
    for (const c of t) {
      const g = GL()[c];
      if (g && g.d) out += transform(g.d, fs, pen, y);
      pen += (g ? g.adv : 0.5) * fs;
    }
    return out;
  }
  function transform(d, s, dx, dy) {
    let k = 0;
    return d.replace(/-?[0-9.]+(?:e-?[0-9]+)?/gi, (v) => {
      const n = parseFloat(v) * s + (k++ % 2 === 0 ? dx : dy);
      return (Math.round(n * 10000) / 10000).toString();
    });
  }
  const f4 = (v) => v.toFixed(4);

  function svg(code, mag = 1, heightPct = 100, label = true, background = true) {
    const g = geometry(code, mag, heightPct, label);
    const W = g.width, H = g.height;
    const rects = g.bars.map(([x, y, w, h]) => `<rect x="${f4(x)}" y="${f4(y)}" width="${f4(w)}" height="${f4(h)}"/>`).join("");
    const txt = g.texts.map(([x, y, t, a, fs]) => textPath(x, y, t, a, fs)).join("");
    const bg = background ? '<rect width="100%" height="100%" fill="#fff"/>' : "";
    return [`<svg xmlns="http://www.w3.org/2000/svg" width="${W.toFixed(3)}mm" height="${H.toFixed(3)}mm" viewBox="0 0 ${f4(W)} ${f4(H)}">` +
      `${bg}<g fill="#000">${rects}<path d="${txt}"/></g></svg>`, g.digits];
  }

  // PDF متجه: الأعمدة والأرقام بالأسود K وحده (CMYK 0/0/0/100)
  function pdf(code, mag = 1, heightPct = 100, label = true, background = true) {
    const g = geometry(code, mag, heightPct, label);
    const k = 72 / 25.4, Hp = g.height * k;
    const ops = [];
    if (background) ops.push(`0 0 0 0 k 0 0 ${(g.width * k).toFixed(4)} ${Hp.toFixed(4)} re f`);
    ops.push("0 0 0 1 k");
    for (const [x, y, w, h] of g.bars) ops.push(`${(x * k).toFixed(4)} ${(Hp - (y + h) * k).toFixed(4)} ${(w * k).toFixed(4)} ${(h * k).toFixed(4)} re`);
    ops.push("f");
    const path = g.texts.map(([x, y, t, a, fs]) => textPath(x, y, t, a, fs)).join("");
    ops.push(SN.pdf.svgPathToPdf(path, k, Hp) + " f");
    return [SN.pdf.make([{ w: g.width * k, h: Hp, content: ops.join("\n") }]), g.digits];
  }

  // صورة PNG: الأعمدة على شبكة البكسل (حواف حادة)، والأرقام منعَّمة
  function drawCanvas(canvas, code, dpi = 600, mag = 1, heightPct = 100, label = true, background = true) {
    const g = geometry(code, mag, heightPct, label, dpi);
    const px = (v) => pyRound(v * dpi / 25.4);
    canvas.width = px(g.width); canvas.height = px(g.height);
    const c = canvas.getContext("2d");
    c.clearRect(0, 0, canvas.width, canvas.height);
    if (background) { c.fillStyle = "#fff"; c.fillRect(0, 0, canvas.width, canvas.height); }
    c.fillStyle = "#000";
    const s = dpi / 25.4;
    c.save(); c.scale(s, s);
    c.fill(new Path2D(g.texts.map(([x, y, t, a, fs]) => textPath(x, y, t, a, fs)).join("")));
    c.restore();
    for (const [x, y, w, h] of g.bars) c.fillRect(px(x), px(y), px(x + w) - px(x), px(y + h) - px(y));
    return g.digits;
  }

  SN.barcode = { normalize, ean13Check, isbnLabel, bits, geometry, svg, pdf, drawCanvas, textPath, textWidth, pyRound };
})(globalThis.SN = globalThis.SN || {});
