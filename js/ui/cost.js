/* تبويب حاسبة التكلفة: الحقول فارغة يملؤها من عرض مطبعته، والبند الفارغ لا يُحسب. حفظ/فتح العرض JSON وتقرير نصي. */
(function (SN) {
  "use strict";
  const { h, field, select, button, toast, save, copy, store, numInput, pickFile, readText, debounce } = SN.ui;
  const C = SN.cost;
  const STARTER = [["ورق المتن", "per_sheet"], ["طباعة المتن", "per_signature"], ["الغلاف", "per_copy"], ["التجليد", "per_copy"], ["ألواح وتجهيز", "fixed"]];
  const EMPTY = () => ({ title: "", currency: "", quantity: "", pages: "", signature_pages: "", sheet_pages: "", waste_pct: "",
    lines: STARTER.map(([name, basis]) => ({ name, basis, amount: "" })), price_mode: "markup", profit_pct: "", price: "", round_step: "",
    quote_total: "", fx_to: "", fx_rate: "", fx_dir: "other_in_base" });

  function build(root) {
    let q = Object.assign(EMPTY(), store.get("cost_quote", {}));
    const out = h("div", { class: "result" }), linesBox = h("tbody"), err = h("div", { class: "msg" });
    const f = {};
    const txt = (k, attrs = {}) => { const e = SN.ui.input(Object.assign({ value: q[k] || "" }, attrs)); e.addEventListener("input", () => { q[k] = e.value; recalc(); }); return (f[k] = e); };
    const nm = (k) => { const e = numInput({ value: q[k] || "" }); e.addEventListener("input", () => { q[k] = e.value; recalc(); }); return (f[k] = e); };
    const sel = (k, opts) => { const e = select(opts, q[k]); e.addEventListener("change", () => { q[k] = e.value; recalc(); }); return (f[k] = e); };
    const curOpts = [["", "—"], ...Object.entries(C.CURRENCIES).map(([c, [n]]) => [c, `${n} (${c})`])];

    const drawLines = () => {
      linesBox.replaceChildren(...q.lines.map((l, i) => {
        const name = SN.ui.input({ value: l.name }); name.addEventListener("input", () => { l.name = name.value; recalc(); });
        const basis = select(Object.entries(C.BASES), l.basis); basis.addEventListener("change", () => { l.basis = basis.value; recalc(); });
        const amt = numInput({ value: l.amount, placeholder: "من عرض المطبعة" }); amt.addEventListener("input", () => { l.amount = amt.value; recalc(); });
        return h("tr", null, h("td", null, name), h("td", null, basis), h("td", null, amt),
          h("td", null, button("▲", () => { if (i) { [q.lines[i - 1], q.lines[i]] = [q.lines[i], q.lines[i - 1]]; drawLines(); recalc(); } }, "small"),
            button("احذف", () => { q.lines.splice(i, 1); drawLines(); recalc(); }, "small")));
      }));
    };
    let last = null;
    function recalc() {
      store.set("cost_quote", q);
      out.replaceChildren(); err.textContent = ""; err.className = "msg"; last = null;
      try {
        const r = C.calculate(q); last = r;
        const u = C.unit(q.currency), c = u ? " " + u : "";
        const row = (k, v, cls) => h("tr", { class: cls }, h("th", null, k), h("td", null, v));
        out.append(h("table", { class: "kv" },
          ...r.rows.map((x) => row(x.name, `${C.fmt(x.total)}${c}`, "sub")).map((tr, i) => { tr.title = r.rows[i].detail; return tr; }),
          row("إجمالي التكلفة", `${C.fmt(r.total)}${c}`, "strong"), row("تكلفة النسخة", `${C.fmt(r.per_copy)}${c}`, "strong"),
          "price" in r ? row("سعر البيع للنسخة", `${C.fmt(r.price)}${c}`) : null,
          "price" in r ? row("ربح النسخة / الربح الكلي", `${C.fmt(r.profit_per_copy)} / ${C.fmt(r.profit)}${c}`) : null,
          "price" in r && r.break_even ? row("نقطة التعادل", `${C.fmt(r.break_even, 0)} نسخة`) : null,
          "fx" in r ? row(`بالعملة الثانية (${C.fxLabel(q)})`, `${C.fmt(r.fx.total)} — النسخة ${C.fmt(r.fx.per_copy)} ${C.unit(r.fx.to)}`) : null),
        "quote_total" in r ? h("div", { class: r.quote_diff.abs().lt("0.005") ? "msg ok" : "warn" },
          r.quote_diff.abs().lt("0.005") ? "مطابق لعرض المطبعة" : `الفرق عن عرض المطبعة: ${C.fmt(r.quote_diff)}${c} — راجع البنود`) : "",
        h("details", null, h("summary", null, "طريقة حساب كل بند"), h("ul", null, r.rows.map((x) => h("li", null, `${x.name}: ${x.detail} = ${C.fmt(x.total)}`)))));
      } catch (e) { err.textContent = e.message; err.className = "msg err"; }
    }
    const fill = () => { for (const [k, e] of Object.entries(f)) e.value = q[k] || ""; drawLines(); recalc(); };
    const fname = () => (q.title || "عرض تكلفة").replace(/[\\/:*?"<>|]+/g, "_");

    root.append(
      h("div", { class: "card" },
        h("div", { class: "opts" }, field("اسم العرض", txt("title")), field("العملة", sel("currency", curOpts)), field("عدد النسخ", nm("quantity")),
          field("صفحات النسخة", nm("pages")), field("صفحات الملزمة", nm("signature_pages")), field("صفحات الكتاب في الفرخ", nm("sheet_pages")), field("الهالك ٪", nm("waste_pct")))),
      h("div", { class: "card" }, h("h4", null, "بنود عرض المطبعة"),
        h("table", { class: "grid" }, h("thead", null, h("tr", null, h("th", null, "البند"), h("th", null, "الأساس"), h("th", null, "المبلغ"), h("th"))), linesBox),
        button("+ بند", () => { q.lines.push({ name: "", basis: "per_copy", amount: "" }); drawLines(); })),
      h("div", { class: "card" },
        h("div", { class: "opts" }, field("الربح", sel("price_mode", [["markup", "نسبة من التكلفة"], ["margin", "نسبة من سعر البيع"]])), field("نسبة الربح ٪", nm("profit_pct")),
          field("أو سعر يدوي", nm("price")), field("تقريب السعر إلى أعلى", nm("round_step")), field("إجمالي عرض المطبعة (للمقارنة)", nm("quote_total"))),
        h("div", { class: "opts" }, field("عملة ثانية", sel("fx_to", [["", "بلا تحويل"], ...curOpts.slice(1)])), field("سعر الصرف (تكتبه أنت)", nm("fx_rate")),
          field("اتجاه السعر", sel("fx_dir", [["other_in_base", "1 من الثانية = السعر من عملة الحساب"], ["base_in_other", "1 من عملة الحساب = السعر من الثانية"]])))),
      h("div", { class: "card" }, err, out,
        h("div", { class: "row" },
          button("انسخ التقرير", () => last ? copy(C.reportText(q, last)) : toast("أكمل البيانات أولًا", "err"), "primary"),
          button("احفظ التقرير", () => last ? save(fname() + ".txt", C.reportText(q, last)) : toast("أكمل البيانات أولًا", "err")),
          button("احفظ العرض JSON", () => save(fname() + ".json", JSON.stringify(q, null, 1))),
          button("افتح عرضًا…", async () => {
            const [file] = await pickFile(".json,application/json"); if (!file) return;
            try { const d = JSON.parse(await readText(file)); if (!d || !Array.isArray(d.lines)) throw new Error("ليس ملف عرض");
              q = Object.assign(EMPTY(), d); fill(); toast("فُتح: " + file.name); } catch (e) { toast("تعذّر فتح الملف: " + e.message, "err"); }
          }),
          button("عرض جديد فارغ", () => { if (confirm("تُمسح الحقول كلها. أتابع؟")) { q = EMPTY(); fill(); } })),
        h("p", { class: "muted small" }, "لا أرقام من البرنامج: كل مبلغ وسعر صرف تكتبه أنت من عرض مطبعتك. الملازم والفروخ تُجبر إلى الأعلى.")));
    fill();
  }
  SN.ui.tools.push({ id: "cost", title: "حاسبة التكلفة", sub: "تكلفة الطبعة والسعر", icon: "Σ", build });
})(globalThis.SN = globalThis.SN || {});
