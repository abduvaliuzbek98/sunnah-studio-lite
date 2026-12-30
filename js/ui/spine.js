/* تبويب حاسبة الكعب وفرد الغلاف: الحساب حي، ومعاينة، وقالب PDF بخطوط فقط بلا نص. */
(function (SN) {
  "use strict";
  const { h, field, select, button, toast, save, store, numInput } = SN.ui;
  const S = SN.spine;

  function build(root) {
    const o = store.get("spine_opts", { pages: "", trimW: "", trimH: "", binding: "soft", thick: "caliper", caliperUm: "", gsm: "", bulk: "",
      board: "2.5", bleed: "3", wrap: "15", hinge: "8", safe: "5" });
    const inp = {};
    const mk = (k, attrs = {}) => (inp[k] = numInput(Object.assign({ value: o[k] }, attrs)));
    const binding = select([["soft", "ورقي (غلاف لين)"], ["hard", "مقوّى (كرتون)"]], o.binding);
    const thick = select([["caliper", "سماكة الورقة بالميكرون (من المطبعة)"], ["gsm", "الوزن × معامل الانتفاش"]], o.thick);
    const out = h("div", { class: "result" }), view = h("div", { class: "preview spine" }), msg = h("div", { class: "msg" });
    const caliperBox = h("div", { class: "opts" }, field("سماكة الورقة (ميكرون)", mk("caliperUm")));
    const gsmBox = h("div", { class: "opts" }, field("وزن الورق (غ/م²)", mk("gsm")), field("معامل الانتفاش", mk("bulk")));
    const hardBox = h("div", { class: "opts" }, field("سماكة الكرتون (ملم)", mk("board")), field("اللفّة (ملم)", mk("wrap")), field("المفصل (ملم)", mk("hinge")));
    let last = null;
    const n = (k) => { const v = SN.cost.num(inp[k].value); return v === null ? null : v.toNumber(); };
    const draw = () => {
      const st = Object.fromEntries(Object.entries(inp).map(([k, e]) => [k, e.value]));
      Object.assign(st, { binding: binding.value, thick: thick.value }); store.set("spine_opts", st);
      caliperBox.hidden = thick.value !== "caliper"; gsmBox.hidden = thick.value !== "gsm"; hardBox.hidden = binding.value !== "hard";
      last = null; out.replaceChildren(); view.replaceChildren();
      try {
        const a = { pages: n("pages"), trimW: n("trimW"), trimH: n("trimH"), binding: binding.value,
          bleed: n("bleed") ?? 3, safe: n("safe") ?? 5, board: n("board") ?? 2.5, wrap: n("wrap") ?? 15, hinge: n("hinge") ?? 8 };
        if (thick.value === "caliper") a.caliperUm = n("caliperUm"); else { a.gsm = n("gsm"); a.bulk = n("bulk"); }
        if (a.pages === null || a.trimW === null || a.trimH === null) { msg.textContent = "أدخل عدد الصفحات والمقاس الصافي وسماكة الورق."; msg.className = "msg"; return; }
        const r = S.calc(a); last = r; msg.textContent = ""; msg.className = "msg";
        const row = (k, v) => h("tr", null, h("th", null, k), h("td", { dir: "ltr" }, v));
        out.append(h("table", { class: "kv" },
          row("سماكة الكعب", `${r.spine_mm} ملم`),
          row("الفرد كاملًا", `${r.flat_mm[0]} × ${r.flat_mm[1]} ملم`),
          row("كتلة الورق", `${r.text_block_mm} ملم`),
          row("سماكة الورقة", `${r.caliper_mm} ملم (${r.source})`),
          r.board_mm ? row("لوح الكرتون", `${r.board_mm[0]} × ${r.board_mm[1]} ملم`) : null),
        r.blank_pages_to_signature ? h("div", { class: "warn" }, `لتكتمل الملزمة (16 صفحة) يلزم ${r.blank_pages_to_signature} صفحة بيضاء، فيتغير الكعب. تأكد من عدد الصفحات النهائي.`) : "");
        view.innerHTML = S.svgPreview(r);
      } catch (e) { msg.textContent = e.message; msg.className = "msg err"; }
    };
    for (const e of Object.values(inp)) e.addEventListener("input", draw);
    [binding, thick].forEach((e) => e.addEventListener("change", draw));
    root.append(
      h("div", { class: "card" },
        h("div", { class: "opts" }, field("عدد الصفحات", mk("pages")), field("العرض الصافي (ملم)", mk("trimW")), field("الارتفاع الصافي (ملم)", mk("trimH")), field("التجليد", binding)),
        h("div", { class: "opts" }, field("سماكة الورق", thick)), caliperBox, gsmBox, hardBox,
        h("div", { class: "opts" }, field("النزف (ملم)", mk("bleed")), field("الهامش الآمن (ملم)", mk("safe"))), msg),
      h("div", { class: "card" }, out, view,
        h("div", { class: "legend small" }, h("span", { style: { color: "#d0108f" } }, "■ القص"), " ", h("span", { style: { color: "#1aa3d8" } }, "■ الآمنة"), " ",
          h("span", null, "■ الكعب"), " ", h("span", { style: { color: "#f08a00" } }, "■ المفصل")),
        h("div", { class: "row" }, button("قالب الغلاف PDF", () => {
          if (!last) return toast("أكمل البيانات أولًا", "err");
          save(`قالب غلاف ${last.flat_mm[0]}x${last.flat_mm[1]} كعب ${last.spine_mm}.pdf`, S.templatePdf(last));
        }, "primary")),
        h("p", { class: "muted small" }, "القالب خطوط فقط (CMYK) بلا نص. سماكة الكرتون واللفّة والمفصل والنزف قيم شائعة تُؤكَّد من المطبعة؛ والكعب لا يُحسب بلا سماكة الورق منها.")));
    draw();
  }
  SN.ui.tools.push({ id: "spine", title: "حاسبة الكعب", sub: "الكعب وفرد الغلاف", icon: "▯", build });
})(globalThis.SN = globalThis.SN || {});
