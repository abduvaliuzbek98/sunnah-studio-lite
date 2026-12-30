/* تبويب الباركود: تحقق فوري، معاينة، التكبير وارتفاع الأعمدة، خلفية بيضاء أو شفافة، SVG وPNG ‏600 نقطة وPDF ‏(K وحده). */
(function (SN) {
  "use strict";
  const { h, field, select, button, check, toast, save, store, numInput } = SN.ui;
  const B = SN.barcode;

  function build(root) {
    const o = store.get("bc_opts", { code: "", mag: 100, height: 100, label: true, back: "white" });
    const code = SN.ui.input({ dir: "ltr", value: o.code, placeholder: "978-9943-…", inputmode: "numeric", class: "num big-input" });
    const msg = h("div", { class: "msg" });
    const mag = numInput({ value: o.mag }), ht = numInput({ value: o.height });
    const [labL, lab] = check("سطر ISBN فوق الأعمدة", o.label);
    const back = select([["white", "خلفية بيضاء"], ["none", "بلا خلفية (شفافة)"]], o.back);
    const view = h("div", { class: "preview bc" });
    const info = h("div", { class: "muted small" });
    const opts = () => ({ code: code.value, mag: +mag.value / 100, height: +ht.value, label: lab.checked, back: back.value === "white" });
    const draw = () => {
      store.set("bc_opts", { code: code.value, mag: +mag.value, height: +ht.value, label: lab.checked, back: back.value });
      view.replaceChildren(); info.textContent = "";
      if (!code.value.trim()) { msg.textContent = "أدخل رقم ISBN كما أعطته الجهة المانحة (13 رقمًا، أو 12 فيُحسب الأخير، أو ISBN-10)."; msg.className = "msg"; return; }
      try {
        const op = opts();
        const [s, d] = B.svg(op.code, op.mag, op.height, op.label, op.back);
        const g = B.geometry(op.code, op.mag, op.height, op.label);
        msg.textContent = "✓ صحيح: " + d; msg.className = "msg ok";
        view.innerHTML = s;
        const svg = view.querySelector("svg"); svg.removeAttribute("width"); svg.removeAttribute("height");
        info.textContent = `المقاس ${g.width.toFixed(2)} × ${g.height.toFixed(2)} ملم — عرض الوحدة ${g.module.toFixed(3)} ملم`;
      } catch (e) { msg.textContent = e.message; msg.className = "msg err"; }
    };
    [code, mag, ht].forEach((e) => e.addEventListener("input", draw));
    [lab, back].forEach((e) => e.addEventListener("change", draw));
    const name = (ext) => { const d = B.normalize(code.value); return `ISBN ${d}.${ext}`; };
    const exp = (ext) => () => {
      try {
        const op = opts();
        if (ext === "svg") return save(name("svg"), B.svg(op.code, op.mag, op.height, op.label, op.back)[0]);
        if (ext === "pdf") return save(name("pdf"), B.pdf(op.code, op.mag, op.height, op.label, op.back)[0]);
        const cv = document.createElement("canvas");
        B.drawCanvas(cv, op.code, 600, op.mag, op.height, op.label, op.back);
        cv.toBlob(async (blob) => save(name("png"), SN.png.setDpi(new Uint8Array(await blob.arrayBuffer()), 600)), "image/png");
      } catch (e) { toast(e.message, "err"); }
    };
    root.append(h("div", { class: "card" }, field("رقم ISBN", code), msg,
      h("div", { class: "opts" }, field("التكبير ٪ (80–200)", mag), field("ارتفاع الأعمدة ٪ (25–100)", ht), labL, field("الخلفية", back))),
    h("div", { class: "card" }, view, info,
      h("div", { class: "row" }, button("PDF للمطبعة", exp("pdf"), "primary"), button("SVG", exp("svg")), button("PNG ‏600 نقطة", exp("png"))),
      h("p", { class: "muted small" }, "المقاس الاسمي: الوحدة 0.33 ملم والعرض 37.29 ملم. PDF بالأسود K وحده (CMYK 0/0/0/100) والأرقام مسارات فلا يحتاج خطًّا. لا يُخترع رقم: الأداة تتحقق من رقم التحقق فقط.")));
    draw();
  }
  SN.ui.tools.push({ id: "barcode", title: "الباركود", sub: "ISBN / EAN-13", icon: "▮▯▮", build });
})(globalThis.SN = globalThis.SN || {});
