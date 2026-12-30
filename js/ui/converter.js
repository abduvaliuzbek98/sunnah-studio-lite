/* تبويب المحوّل: نص حي، وملف نص أو وورد، والمعجم، وتقرير الكلمات الملتبسة. */
(function (SN) {
  "use strict";
  const { h, field, select, button, check, toast, save, copy, pickFile, readBytes, readText, baseName, store, tabs, debounce } = SN.ui;
  const T = SN.translit;

  function glossary() {
    const g = store.get("glossary");
    return T.parseGlossary(g === null ? (globalThis.SN_GLOSSARY || "") : g);
  }
  const setGlossary = (entries) => store.set("glossary", T.glossaryText(entries));

  function build(root) {
    const o = store.get("conv_opts", { direction: "c2l", alphabet: "old", apostrophe: "proper", useG: true });
    const dir = select([["c2l", "سيريلي ← لاتيني"], ["l2c", "لاتيني ← سيريلي"]], o.direction);
    const alpha = select([["old", "الأبجدية الحالية (oʻ gʻ sh ch)"], ["new", "الأبجدية الجديدة 2027 (ö ğ ş ç)"]], o.alphabet);
    const apo = select([["proper", "الفاصلة الصحيحة ʻ ʼ"], ["simple", "الفاصلة العادية ‘ ’ (للخطوط التي لا تحويها)"]], o.apostrophe);
    const [gLab, useG] = check("استعمل معجم الدار", o.useG);
    const opts = () => ({ direction: dir.value, alphabet: alpha.value, apostrophe: apo.value, useG: useG.checked });

    // ---- النص ----
    const src = h("textarea", { class: "big", dir: "auto", placeholder: "الصق النص هنا…" });
    const dst = h("textarea", { class: "big", dir: "auto", readonly: true, placeholder: "الناتج" });
    const rep = h("div", { class: "report" });
    src.value = store.get("conv_text", "");
    const run = () => {
      const op = opts(); store.set("conv_opts", op); store.set("conv_text", src.value.slice(0, 200000));
      alpha.disabled = false;
      const report = new Map();
      dst.value = T.convert(src.value, op.direction, op.useG ? glossary() : [], op.alphabet, op.apostrophe, report);
      showReport(rep, report, op, run);
    };
    const live = debounce(run, 120);
    [dir, alpha, apo, useG].forEach((e) => e.addEventListener("change", () => { run(); updName(); }));
    src.addEventListener("input", live);
    const textPane = h("div", null,
      h("div", { class: "cols2" }, field("النص", src), field("الناتج", dst)),
      h("div", { class: "row" }, button("انسخ الناتج", () => copy(dst.value), "primary"),
        button("احفظ الناتج ملف نص", () => save(`نص - ${suffix()}.txt`, dst.value)),
        button("امسح", () => { src.value = ""; run(); })),
      rep);

    // ---- الملف ----
    let file = null, last = null;
    const fileName = h("div", { class: "muted" }, "لم يُختر ملف (docx أو txt)");
    const outName = h("div", { class: "muted" });
    const frep = h("div", { class: "report" });
    const warn = h("div", { class: "warn", hidden: true });
    const prog = h("progress", { max: 100, value: 0, hidden: true });
    const suffix = () => dir.value === "l2c" ? "кирилл" : (alpha.value === "new" ? "lotin yangi" : "lotin");
    const updName = () => { if (file) outName.textContent = "الناتج: " + baseName(file.name) + " - " + suffix() + (file.name.match(/\.[^.]+$/) || [""])[0]; };
    const go = button("حوّل الملف", async () => {
      if (!file) return;
      const op = opts(); const g = op.useG ? glossary() : [];
      go.disabled = true; prog.hidden = false; prog.value = 0; warn.hidden = true;
      try {
        const ext = (file.name.split(".").pop() || "").toLowerCase();
        const name = baseName(file.name) + " - " + suffix() + "." + ext;
        if (ext === "docx") {
          const r = await SN.docx.convertDocx(await readBytes(file), op.direction, g, { alphabet: op.alphabet, apostrophe: op.apostrophe, progress: (p) => { prog.value = p; } });
          last = { name, bytes: r.bytes };
          if (r.warnings.length) { warn.textContent = r.warnings.join("\n"); warn.hidden = false; }
          showReport(frep, r.report, op, () => go.click());
        } else {
          const report = new Map();
          const out = T.convert(await readText(file), op.direction, g, op.alphabet, op.apostrophe, report);
          last = { name, bytes: new TextEncoder().encode(out) };
          showReport(frep, report, op, () => go.click());
        }
        prog.value = 100;
        await save(last.name, last.bytes);
      } catch (e) { toast(e.message, "err"); }
      go.disabled = false; prog.hidden = true;
    }, "primary");
    go.disabled = true;
    const filePane = h("div", null,
      h("p", { class: "muted" }, "ملف وورد يُحوَّل كله (المتن والجداول والترويسات والتذييلات والحواشي والتعليقات ومربعات النص) والتنسيق كما هو. الناتج ملف جديد باسم جديد؛ ملفك لا يُمس."),
      h("div", { class: "row" }, button("اختر ملفًا…", async () => {
        const [f] = await pickFile(".docx,.txt,text/plain,application/vnd.openxmlformats-officedocument.wordprocessingml.document");
        if (!f) return;
        file = f; last = null; fileName.textContent = f.name; go.disabled = false; frep.replaceChildren(); updName();
      }), go), fileName, outName, prog, warn, frep);

    // ---- المعجم ----
    const gPane = h("div");
    const drawG = () => {
      const entries = glossary();
      const rows = entries.map((e, i) => h("tr", null,
        h("td", { dir: "ltr" }, e[0]), h("td", { dir: "ltr" }, e[1]), h("td", { dir: "ltr" }, e[2]),
        h("td", null, button("احذف", () => { entries.splice(i, 1); setGlossary(entries); drawG(); run(); }, "small"))));
      const c = SN.ui.input({ dir: "ltr", placeholder: "سيريلي" }), l = SN.ui.input({ dir: "ltr", placeholder: "لاتيني" }),
        n = SN.ui.input({ dir: "ltr", placeholder: "بالجديدة (اختياري)" });
      gPane.replaceChildren(
        h("p", { class: "muted" }, "كلمات رسمها ثابت عند الدار، تُقدَّم على القواعد في الاتجاهين. العمود الثالث يُكتب إن خالف رسمُ الأبجدية الجديدة الاشتقاقَ الآلي."),
        h("div", { class: "row" }, c, l, n, button("أضف", () => {
          if (!c.value.trim() || !l.value.trim()) return toast("اكتب الكلمة بالحرفين", "err");
          const e2 = entries.filter((e) => e[0].toLowerCase() !== c.value.trim().toLowerCase());
          e2.push([c.value.trim(), l.value.trim(), n.value.trim()]); setGlossary(e2); drawG(); run();
        }, "primary")),
        h("table", { class: "grid" }, h("thead", null, h("tr", null, h("th", null, "سيريلي"), h("th", null, "لاتيني"), h("th", null, "بالجديدة"), h("th"))), h("tbody", null, rows)),
        h("div", { class: "row" },
          button("صدّر المعجم TSV", () => save("glossary.tsv", T.glossaryText(entries))),
          button("استورد ملف معجم…", async () => {
            const [f] = await pickFile(".tsv,.txt"); if (!f) return;
            const add = T.parseGlossary(await readText(f));
            if (!add.length) return toast("لم يُعرف في الملف سطر «سيريلي<TAB>لاتيني»", "err");
            const map = new Map(entries.map((e) => [e[0].toLowerCase(), e])); add.forEach((e) => map.set(e[0].toLowerCase(), e));
            setGlossary([...map.values()]); drawG(); run(); toast(`أُضيف أو حُدّث ${add.length}`);
          }),
          button("أعد معجم الدار الأصلي", () => { if (confirm("يُستبدل المعجم في هذا الجهاز بمعجم الدار الأصلي. أتابع؟")) { localStorage.removeItem("sn_glossary"); drawG(); run(); } })));
    };
    drawG();

    root.append(
      h("div", { class: "card opts" }, field("الاتجاه", dir), field("الأبجدية", alpha), field("الفاصلة العليا", apo), gLab),
      tabs([["text", "نص", textPane], ["file", "ملف وورد أو نص", filePane], ["glossary", "المعجم", gPane]], (id) => { if (id === "glossary") drawG(); }));
    run();
  }

  // التقرير: الكلمات الملتبسة؛ يصحَّح المقابل فيدخل المعجم ويُعاد التحويل
  function showReport(el, report, op, rerun) {
    if (!report.size) { el.replaceChildren(); return; }
    const rows = [...report.values()].sort((a, b) => b.n - a.n);
    el.replaceChildren(h("h4", null, `كلمات تحتاج نظرك (${rows.length}) — صحّح المقابل ثم «أضف إلى المعجم»`),
      h("table", { class: "grid" }, h("thead", null, h("tr", null, h("th", null, "الكلمة"), h("th", null, "الناتج"), h("th", null, "السبب"), h("th", null, "مرات"), h("th"))),
        h("tbody", null, rows.slice(0, 300).map((r) => {
          const fix = SN.ui.input({ dir: "ltr", value: r.dst, class: "fix" });
          return h("tr", null, h("td", { dir: "ltr" }, r.src), h("td", null, fix), h("td", { class: "small" }, r.why.join("؛ ")), h("td", null, r.n),
            h("td", null, button("أضف إلى المعجم", () => {
              const entries = glossary();
              const [cyr, lat] = op.direction === "c2l" ? [r.src, fix.value.trim()] : [fix.value.trim(), r.src];
              if (!cyr || !lat) return;
              const e2 = entries.filter((e) => e[0].toLowerCase() !== cyr.toLowerCase());
              e2.push([cyr, lat, ""]); setGlossary(e2); toast("أُضيف: " + cyr + " ⇄ " + lat); rerun();
            }, "small")));
        }))));
  }

  SN.ui.tools.push({ id: "converter", title: "المحوّل", sub: "سيريلي ⇄ لاتيني", icon: "Aa", build });
})(globalThis.SN = globalThis.SN || {});
