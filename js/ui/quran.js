/* تبويب مُدرِج الآيات: بحث بالرقم أو باسم السورة أو بالنص، معاينة بخط حفص، نسخ، تصدير وورد بحاشية أو في السطر. */
(function (SN) {
  "use strict";
  const { h, field, select, button, check, toast, save, copy, store, debounce, numInput } = SN.ui;
  let Q = null;

  async function build(root) {
    root.append(h("p", { class: "muted" }, "يُحمَّل نص المصحف…"));
    if (!globalThis.SN_QURAN) await SN.ui.loadScript("data/quran.js");
    Q = new SN.quran.Quran();
    root.replaceChildren();
    const o = store.get("quran_opts", { refMode: "footnote", numbers: true, size: 16, fontRef: "AAA GoldenLotus", embed: true });
    const q = SN.ui.input({ dir: "rtl", placeholder: "2:255 · ٩٧:١-٣ · البقرة 255 · آل عمران 1-5 · الكوثر · أو كلمات من الآية" });
    const info = h("div", { class: "muted" });
    const results = h("div", { class: "ayat-results" });
    const picked = [];                    // [سورة، من، إلى]
    const list = h("ol", { class: "picked" });
    const preview = h("div", { class: "hafs preview" });
    const refMode = select([["footnote", "التوثيق في حاشية"], ["inline", "التوثيق في السطر"]], o.refMode);
    const [numLab, nums] = check("أرقام الآيات", o.numbers);
    const size = numInput({ value: o.size, style: { width: "5em" } });
    const fontRef = SN.ui.input({ value: o.fontRef, dir: "ltr" });
    const [embLab, emb] = check("ضمّن خط حفص في ملف وورد", o.embed);
    const opts = () => { const v = { refMode: refMode.value, numbers: nums.checked, size: Math.max(8, Math.min(72, +size.value || 16)), fontRef: fontRef.value.trim() || "Traditional Arabic", embed: emb.checked }; store.set("quran_opts", v); return v; };

    const add = (s, a, b) => { picked.push([s, a, b || a]); draw(); };
    const search = () => {
      const s = q.value.trim(); results.replaceChildren(); info.textContent = "";
      if (!s) return;
      const r = Q.resolve(s);
      if (r) {
        const [k, a, b] = r;
        try {
          const rows = Q.ayat(k, a, b);
          info.textContent = `سورة ${Q.suraName(k)}، ${rows.length > 1 ? `الآيات ${a}–${b || a}` : `الآية ${a}`}`;
          results.append(h("div", { class: "aya hafs" }, rows.map((x) => SN.quran.Quran.body(x, nums.checked)).join(" ")),
            h("div", { class: "row" }, button("أضف إلى القائمة", () => add(k, a, b), "primary"), button("انسخ", () => copyItems([[k, a, b || a]]))));
        } catch (e) { info.textContent = e.message; }
        return;
      }
      const rows = Q.search(s, 40);
      info.textContent = rows.length ? `${rows.length >= 40 ? "أول 40 نتيجة" : rows.length + " نتيجة"} في النص الإملائي` : "لا نتيجة. جرّب كلمات أقل أو اكتب الرقم.";
      for (const x of rows) results.append(h("div", { class: "aya-row" },
        h("div", { class: "aya hafs" }, SN.quran.Quran.body(x, nums.checked)),
        h("div", { class: "ref" }, Q.reference(x.sora, x.aya_no), " ", button("أضف", () => add(x.sora, x.aya_no), "small"))));
    };
    q.addEventListener("input", debounce(search, 200));
    const items = (arr) => arr.map(([s, a, b]) => Q.quote(s, a, b, opts().numbers));
    const draw = () => {
      list.replaceChildren(...picked.map((p, i) => h("li", null, Q.reference(p[0], p[1], p[2]), " ",
        button("▲", () => { if (i) { [picked[i - 1], picked[i]] = [picked[i], picked[i - 1]]; draw(); } }, "small"),
        button("احذف", () => { picked.splice(i, 1); draw(); }, "small"))));
      const its = items(picked);
      preview.replaceChildren(...its.map(([t, r]) => h("p", null, "﴿", t, "﴾ ", h("span", { class: "ref" }, r))));
      preview.style.fontSize = opts().size * 1.4 + "px";
    };
    function copyItems(arr) {
      const its = items(arr);
      const text = its.map(([t, r]) => `﴿${t}﴾ ${r}`).join("\n");
      const html = its.map(([t, r]) => `<p dir="rtl" style="text-align:center"><span style="font-family:'KFGQPC HAFS Uthmanic Script'">﴿${t}﴾</span> <span style="font-family:'${opts().fontRef}'">${r}</span></p>`).join("");
      copy(text, html);
    }
    async function exportDocx() {
      if (!picked.length) return toast("أضف آية إلى القائمة أولًا", "err");
      const op = opts();
      let hafs = null;
      if (op.embed) {
        try { hafs = new Uint8Array(await (await fetch("fonts/hafs.18.ttf")).arrayBuffer()); }
        catch (e) { toast("تعذّر تضمين الخط هنا (افتح الصفحة من موقعها أو من التطبيق)؛ يُحفظ الملف بلا تضمين", "err"); }
      }
      const bytes = SN.docx.quranDocx(items(picked), { refMode: op.refMode, size: op.size, fontRef: op.fontRef, hafs });
      const name = picked.length === 1 ? `آيات - ${Q.reference(...picked[0]).replace(/[\[\]:]/g, "").trim()}.docx` : "آيات.docx";
      save(name, bytes);
    }
    [refMode, nums, size, fontRef, emb].forEach((e) => e.addEventListener("change", () => { opts(); draw(); search(); }));
    root.append(
      h("div", { class: "card" }, field("البحث", q), info, results),
      h("div", { class: "card" }, h("h4", null, "القائمة"), list,
        h("div", { class: "opts" }, field("التوثيق", refMode), numLab, field("حجم الخط", size), field("خط التوثيق في وورد", fontRef), embLab),
        h("div", { class: "row" }, button("صدّر وورد", exportDocx, "primary"), button("انسخ القائمة", () => picked.length ? copyItems(picked) : toast("القائمة فارغة", "err")),
          button("أفرغ القائمة", () => { picked.length = 0; draw(); })),
        h("h4", null, "معاينة"), preview,
        h("p", { class: "muted small" }, "النص من ملف مصحف مجمع الملك فهد (رواية حفص، الإصدار 18) كما هو، لا يُكتب باليد. الخط: KFGQPC HAFS Uthmanic Script.")));
    draw();
  }

  SN.ui.tools.push({ id: "quran", title: "مُدرِج الآيات", sub: "نص المجمع وخط حفص", icon: "ق", build });
})(globalThis.SN = globalThis.SN || {});
