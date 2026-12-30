/* حاسبة الكعب وفرد الغلاف — منقولة من core/spine.py. سماكة الورق تأتي من المطبعة؛ بلا قيمة منها لا يُحسب الكعب. */
(function (SN) {
  "use strict";
  const SIG = 16;
  // round(x, n) في بايثون للأعداد الموجبة: مع n ≥ 1 لا يقع منتصف تام في الكسر الثنائي، فيطابقه toFixed على القيمة الدقيقة
  const pyRound = (x, n) => Number(x.toFixed(n));
  const g = (v) => String(v);        // ‎:g في بايثون للأعداد المعتادة

  function calc({ pages, trimW, trimH, binding = "soft", gsm = null, bulk = null, caliperUm = null,
    board = 2.5, bleed = 3.0, wrap = 15.0, hinge = 8.0, safe = 5.0, signature = SIG }) {
    if (!(pages > 0) || pages % 2) throw new Error("عدد الصفحات يجب أن يكون زوجيًا أكبر من صفر");
    if (!(trimW > 0) || !(trimH > 0)) throw new Error("المقاس الصافي غير صحيح");
    if (binding !== "soft" && binding !== "hard") throw new Error("نوع التجليد: soft أو hard");
    let caliperMm, source;
    if (caliperUm) { caliperMm = caliperUm / 1000.0; source = `سماكة الورقة ${g(caliperUm)} ميكرون`; }
    else if (gsm && bulk) { caliperMm = gsm * bulk / 1000.0; source = `${g(gsm)} غ/م² × انتفاش ${g(bulk)}`; }
    else throw new Error("أدخل سماكة الورقة من المطبعة، أو وزن الورق مع معامل الانتفاش");
    const block = pages / 2.0 * caliperMm;
    const out = { pages, trim_mm: [trimW, trimH], binding, caliper_mm: pyRound(caliperMm, 4), source,
      text_block_mm: pyRound(block, 2), bleed_mm: bleed, safe_mm: safe };
    const rem = pages % signature;
    out.blank_pages_to_signature = rem ? signature - rem : 0;
    if (binding === "soft") {
      const spine = block + 0.5;
      out.spine_mm = pyRound(spine, 1);
      out.flat_mm = [pyRound(2 * trimW + spine + 2 * bleed, 1), pyRound(trimH + 2 * bleed, 1)];
    } else {
      const spine = block + 2 * board + 1.0;
      const bw = trimW, bh = trimH + 6.0;
      Object.assign(out, { spine_mm: pyRound(spine, 1), board_mm: [pyRound(bw, 1), pyRound(bh, 1)], board_thickness_mm: board,
        wrap_mm: wrap, hinge_mm: hinge, flat_mm: [pyRound(2 * bw + spine + 2 * hinge + 2 * wrap, 1), pyRound(bh + 2 * wrap, 1)] });
    }
    return out;
  }

  function guides(r) {
    const [W, H] = r.flat_mm, S = r.spine_mm, lines = [];
    const v = (kind, x) => lines.push([kind, x, 0, x, H]);
    const h = (kind, y, x0 = 0, x1 = W) => lines.push([kind, x0, y, x1, y]);
    const rect = (kind, x0, y0, x1, y1) => { h(kind, y0, x0, x1); h(kind, y1, x0, x1); lines.push([kind, x0, y0, x0, y1]); lines.push([kind, x1, y0, x1, y1]); };
    if (r.binding === "soft") {
      const b = r.bleed_mm, w = r.trim_mm[0], sf = r.safe_mm;
      rect("trim", b, b, W - b, H - b);
      v("spine", b + w); v("spine", b + w + S);
      rect("safe", b + sf, b + sf, b + w - sf, H - b - sf);
      rect("safe", b + w + S + sf, b + sf, W - b - sf, H - b - sf);
    } else {
      const wr = r.wrap_mm, hg = r.hinge_mm, [bw] = r.board_mm, sf = r.safe_mm;
      rect("trim", wr, wr, W - wr, H - wr);
      v("hinge", wr + bw); v("spine", wr + bw + hg); v("spine", wr + bw + hg + S); v("hinge", wr + bw + 2 * hg + S);
      rect("safe", wr + sf, wr + sf, wr + bw - sf, H - wr - sf);
      rect("safe", wr + bw + 2 * hg + S + sf, wr + sf, W - wr - sf, H - wr - sf);
    }
    return lines;
  }

  const COLORS = { trim: [0, 1, 0, 0], safe: [1, 0, 0, 0], spine: [0, 0, 0, 1], hinge: [0, 0.5, 1, 0] };

  // قالب الغلاف: خطوط فقط بلا نص. أرجواني القص، سماوي متقطع الآمنة، أسود الكعب، برتقالي المفصل
  function templatePdf(r) {
    const k = 72 / 25.4, [W, H] = r.flat_mm, Hp = H * k, n = SN.pdf.n4;
    const ops = ["0.5 w"];
    for (const [kind, x0, y0, x1, y1] of guides(r)) {
      ops.push(`${COLORS[kind].join(" ")} K ${kind === "safe" ? "[3 2] 0 d" : "[] 0 d"} ${n(x0 * k)} ${n(Hp - y0 * k)} m ${n(x1 * k)} ${n(Hp - y1 * k)} l S`);
    }
    return SN.pdf.make([{ w: W * k, h: Hp, content: ops.join("\n") }]);
  }

  function svgPreview(r) {
    const [W, H] = r.flat_mm;
    const col = { trim: "#d0108f", safe: "#1aa3d8", spine: "#111", hinge: "#f08a00" };
    const ls = guides(r).map(([kind, x0, y0, x1, y1]) =>
      `<line x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}" stroke="${col[kind]}" stroke-width="${Math.max(W, H) / 400}"${kind === "safe" ? ` stroke-dasharray="${W / 150} ${W / 300}"` : ""}/>`).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><rect width="${W}" height="${H}" fill="#fff" stroke="#bbb" stroke-width="${W / 500}"/>${ls}</svg>`;
  }

  SN.spine = { calc, guides, templatePdf, svgPreview, pyRound };
})(globalThis.SN = globalThis.SN || {});
