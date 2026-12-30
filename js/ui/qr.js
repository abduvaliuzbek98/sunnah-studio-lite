/* تبويب رمز QR: المضمون (رابط، واتساب، تيليجرام، بريد، بطاقة تعريف، واي فاي، نص)، والتصميم، ودفعة قائمة الدروس. */
(function (SN) {
  "use strict";
  const { h, field, select, button, check, toast, save, store, numInput, tabs, debounce, pickFile, readBytes, readText } = SN.ui;
  const R = SN.qr;
  const KINDS = [["link", "رابط موقع أو درس"], ["whatsapp", "واتساب"], ["telegram", "تيليجرام"], ["email", "بريد"],
    ["contact", "بطاقة تعريف"], ["wifi", "واي فاي"], ["plain", "نص"]];
  const FORMS = {
    link: [["url", "الرابط", "https://…"]],
    whatsapp: [["number", "الرقم برمز الدولة", "+998…"], ["message", "رسالة جاهزة (اختياري)", ""]],
    telegram: [["name", "القناة أو الحساب", "@name"]],
    email: [["address", "العنوان", "name@site.uz"], ["subject", "الموضوع (اختياري)", ""], ["body", "النص (اختياري)", ""]],
    contact: [["name", "الاسم", ""], ["org", "الجهة", ""], ["tel", "الهاتف", "+998…"], ["mail", "البريد", ""], ["url", "الموقع", ""], ["address", "العنوان", ""]],
    wifi: [["name", "اسم الشبكة", ""], ["password", "كلمة المرور", ""]],
    plain: [["text", "النص", ""]],
  };
  const PRESETS = { "كلاسيكي (للطباعة)": { module: "square", eye: "square" }, "ناعم": { module: "round", eye: "round" },
    "نقاط": { module: "dot", eye: "round" }, "نقاط بأركان دائرية": { module: "dot", eye: "circle" } };

  function content(kind, v) {
    switch (kind) {
      case "link": return R.link(v.url || "");
      case "whatsapp": return R.whatsapp(v.number || "", v.message || "");
      case "telegram": return R.telegram(v.name || "");
      case "email": return R.email(v.address || "", v.subject || "", v.body || "");
      case "contact": return R.contact(v.name || "", v.org || "", v.tel || "", v.mail || "", v.url || "", v.address || "");
      case "wifi": return R.wifi(v.name || "", v.password || "", "WPA", false);
      default: return R.plain(v.text || "");
    }
  }

  let logoImg = null, logoData = null, userFont = null;
  const measureCtx = () => (measureCtx.c = measureCtx.c || document.createElement("canvas").getContext("2d"));
  const measurer = (family) => (t, pts) => { const c = measureCtx(); c.font = `${pts}px ${family ? `"${family}"` : "sans-serif"}`; return c.measureText(t).width; };

  function build(root) {
    const o = store.get("qr_opts", { kind: "link", values: {}, style: { module: "square", eye: "square", color: "#000000", eye_color: "", back: "#ffffff",
      caption: "", points: 11, frame: false, size: 30, level: "M", logo_pct: 22 }, font: "" });
    const st = Object.assign({}, R.STYLE, o.style, { logo: null });
    const kind = select(KINDS, o.kind);
    const formBox = h("div", { class: "opts" });
    const inputs = {};
    const drawForm = () => {
      formBox.replaceChildren();
      for (const [k, label, ph] of FORMS[kind.value]) {
        const el = k === "text" || k === "body" || k === "message" ? h("textarea", { rows: 2, dir: "auto", placeholder: ph }) : SN.ui.input({ dir: "auto", placeholder: ph });
        el.value = o.values[kind.value + ":" + k] || "";
        el.addEventListener("input", () => { o.values[kind.value + ":" + k] = el.value; update(); });
        inputs[k] = el; formBox.append(field(label, el));
      }
    };
    kind.addEventListener("change", () => { o.kind = kind.value; drawForm(); update(); });

    const preset = select([["", "تصميم جاهز…"], ...Object.keys(PRESETS)], "");
    const module_ = select(Object.entries(R.MODULES), st.module), eye = select(Object.entries(R.EYES), st.eye);
    const color = h("input", { type: "color", value: st.color }), eyeColor = h("input", { type: "color", value: st.eye_color || st.color });
    const [sameL, same] = check("لون الأركان كلون الرمز", !st.eye_color);
    const back = h("input", { type: "color", value: st.back || "#ffffff" });
    const [noBackL, noBack] = check("بلا خلفية", !st.back);
    const size = numInput({ value: st.size }), level = select([["L", "L ‏(7٪)"], ["M", "M ‏(15٪)"], ["Q", "Q ‏(25٪)"], ["H", "H ‏(30٪)"]], st.level);
    const [frameL, frame] = check("إطار", st.frame);
    const caption = h("textarea", { rows: 2, dir: "auto", placeholder: "ما يُكتب تحت الرمز (اختياري) — يُكتب كما هو" }); caption.value = st.caption;
    const points = numInput({ value: st.points });
    const fontSel = select([["", "خط الجهاز"], ["serif", "serif"], ["user", "ملف خط من جهازك…"]], o.font === "user" ? "" : o.font);
    const logoPct = numInput({ value: st.logo_pct });
    const logoInfo = h("span", { class: "muted small" }, "بلا شعار");
    preset.addEventListener("change", () => { const p = PRESETS[preset.value]; if (p) { module_.value = p.module; eye.value = p.eye; update(); } preset.value = ""; });
    fontSel.addEventListener("change", async () => {
      if (fontSel.value !== "user") { update(); return; }
      const [f] = await pickFile(".ttf,.otf,.woff,.woff2");
      if (!f) { fontSel.value = ""; return; }
      try { const ff = new FontFace("SNUserFont", await readBytes(f)); await ff.load(); document.fonts.add(ff); userFont = "SNUserFont";
        fontSel.querySelector('option[value="user"]').textContent = f.name; } catch (e) { toast("تعذّر فتح الخط", "err"); fontSel.value = ""; }
      update();
    });
    const family = () => fontSel.value === "user" ? userFont : fontSel.value;

    const view = h("div", { class: "preview qrview" }), msg = h("div", { class: "msg" }), warns = h("div", { class: "warn", hidden: true });
    const style = () => ({ module: module_.value, eye: eye.value, color: color.value, eye_color: same.checked ? "" : eyeColor.value,
      back: noBack.checked ? "" : back.value, caption: caption.value, points: +points.value || 11, frame: frame.checked,
      size: +size.value, level: level.value, logo: logoData ? "logo" : null, logo_pct: +logoPct.value || 22 });
    let current = null;
    function update() {
      const s = style(); o.style = Object.assign({}, s, { logo: null }); o.font = fontSel.value === "user" ? "" : fontSel.value; store.set("qr_opts", o);
      eyeColor.disabled = same.checked; back.disabled = noBack.checked;
      current = null; view.replaceChildren(); warns.hidden = true;
      let text;
      try { text = content(kind.value, Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]))); }
      catch (e) { msg.textContent = e.message; msg.className = "msg"; return; }
      try {
        const g = R.scene(text, s, measurer(family()));
        current = { g, text };
        view.innerHTML = R.svg(g, { logoData, fontFamily: family() || "sans-serif" });
        const sv = view.querySelector("svg"); sv.removeAttribute("width"); sv.removeAttribute("height");
        msg.textContent = `الإصدار ${g.version}، التصحيح ${g.level}، ${g.n}×${g.n} مربعًا، المربع ${g.unit.toFixed(2)} ملم — المضمون: ${text.length > 80 ? text.slice(0, 80) + "…" : text}`;
        msg.className = "msg ok";
        const w = R.warnings(g);
        if (s.caption.trim() || logoData) w.push("ملف PDF للمطبعة يحوي الرمز وحده؛ الكتابة والشعار في SVG وPNG.");
        if (w.length) { warns.textContent = w.join("\n"); warns.hidden = false; }
        verify(g, text);
      } catch (e) { msg.textContent = e.message; msg.className = "msg err"; }
    }
    // يُقرأ الرمز بقارئ الجهاز إن وُجد (أندرويد وماك)، ويُقابَل المقروء بالمكتوب
    async function verify(g, text) {
      // في تطبيق أندرويد يُسقط قارئُ WebView التطبيقَ إن لم تكن خدمات Google في الجهاز، فلا يُستعمل فيه
      if (!globalThis.BarcodeDetector || globalThis.SNAndroid) return;
      try {
        const fmts = await BarcodeDetector.getSupportedFormats(); if (!fmts.includes("qr_code")) return;
        const cv = document.createElement("canvas"); R.drawCanvas(cv, Object.assign({}, g, { style: Object.assign({}, g.style, { back: g.style.back || "#ffffff" }) }), { dpi: 150, logoImg, fontFamily: family() });
        const r = await new BarcodeDetector({ formats: ["qr_code"] }).detect(cv);
        if (current && current.g === g) msg.textContent += r.some((x) => x.rawValue === text) ? " — ✓ قرأه قارئ الجهاز كما كُتب" : " — ✗ لم يقرأه قارئ الجهاز: غيّر التصميم";
      } catch (e) { /* لا قارئ */ }
    }
    [module_, eye, color, eyeColor, same, back, noBack, size, level, frame, caption, points, logoPct].forEach((e) => e.addEventListener("input", debounce(update, 120)));
    [same, noBack, frame].forEach((e) => e.addEventListener("change", update));

    const pickLogo = async () => {
      const [f] = await pickFile("image/*");
      if (!f) return;
      const url = URL.createObjectURL(f), img = new Image();
      img.onload = () => {
        const cv = document.createElement("canvas"), px = 700, z = px / Math.max(img.width, img.height);
        cv.width = Math.round(img.width * z); cv.height = Math.round(img.height * z);
        const c = cv.getContext("2d"); c.fillStyle = noBack.checked ? "#ffffff" : back.value; c.fillRect(0, 0, cv.width, cv.height);
        c.drawImage(img, 0, 0, cv.width, cv.height);
        logoData = cv.toDataURL("image/png"); logoImg = cv; logoInfo.textContent = f.name; URL.revokeObjectURL(url);
        if (level.value !== "H") toast("مع الشعار يُرفع التصحيح إلى H");
        update();
      };
      img.src = url;
    };
    const fname = () => { const t = current.text; return "QR " + (t.replace(/^https?:\/\//, "").replace(/[\\/:*?"<>|\s]+/g, "_").slice(0, 40) || "رمز"); };
    const exp = (ext) => async () => {
      if (!current) return toast("أكمل المضمون أولًا", "err");
      const { g } = current;
      if (ext === "svg") return save(fname() + ".svg", R.svg(g, { logoData, fontFamily: family() || "sans-serif" }));
      if (ext === "pdf") return save(fname() + ".pdf", R.pdf(g));
      const cv = document.createElement("canvas"), dpi = R.drawCanvas(cv, g, { dpi: 600, logoImg, fontFamily: family() });
      cv.toBlob(async (b) => save(fname() + ".png", SN.png.setDpi(new Uint8Array(await b.arrayBuffer()), dpi)), "image/png");
    };

    // ---- دفعة: قائمة دروس ----
    const listTa = h("textarea", { rows: 8, dir: "auto", placeholder: "كل سطر: اسم الدرس ثم رابطه (بينهما علامة جدولة أو فاصلة)، أو الرابط وحده" });
    listTa.value = store.get("qr_list", "");
    const [namedL, named] = check("اكتب اسم الدرس تحت كل رمز", true);
    const fmt = select([["png", "PNG"], ["svg", "SVG"], ["both", "PNG وSVG"]], "png");
    const listOut = h("div", { class: "report" });
    const runList = async () => {
      store.set("qr_list", listTa.value);
      const rows = R.parseList(listTa.value), files = [], used = new Set(), errs = [];
      for (const [no, name, url] of rows) {
        if (!url) { errs.push(`السطر ${no}: لا رابط فيه`); continue; }
        try {
          const s = Object.assign(style(), { caption: named.checked ? name : "" });
          const g = R.scene(R.link(url), s, measurer(family()));
          const base = R.fileName(name || url, used);
          if (fmt.value !== "png") files.push([base + ".svg", R.svg(g, { logoData, fontFamily: family() || "sans-serif" })]);
          if (fmt.value !== "svg") {
            const cv = document.createElement("canvas"), dpi = R.drawCanvas(cv, g, { dpi: 600, logoImg, fontFamily: family() });
            const blob = await new Promise((r) => cv.toBlob(r, "image/png"));
            files.push([base + ".png", SN.png.setDpi(new Uint8Array(await blob.arrayBuffer()), dpi)]);
          }
        } catch (e) { errs.push(`السطر ${no}: ${e.message}`); }
      }
      listOut.replaceChildren(h("p", null, `${files.length} ملفًا` + (errs.length ? `، و${errs.length} سطرًا لم يُصنع` : "")), ...errs.map((e) => h("div", { class: "err small" }, e)));
      if (files.length) save("رموز QR.zip", SN.zip.write(files));
    };

    const designPane = h("div", null,
      h("div", { class: "opts" }, field("جاهز", preset), field("المربعات", module_), field("الأركان", eye), field("اللون", color), sameL, field("لون الأركان", eyeColor),
        field("الخلفية", back), noBackL, field("المقاس بالملّيمتر", size), field("تصحيح الخطأ", level), frameL),
      h("div", { class: "opts" }, field("الكتابة تحت الرمز", caption), field("خطها", fontSel), field("حجمها بالنقاط", points)),
      h("div", { class: "opts" }, button("شعار في الوسط…", pickLogo), button("أزل الشعار", () => { logoData = logoImg = null; logoInfo.textContent = "بلا شعار"; update(); }, "small"),
        logoInfo, field("عرض الشعار ٪ (10–28)", logoPct)));
    const listPane = h("div", null, h("p", { class: "muted" }, "يُصنع لكل درس رمز بالتصميم الحالي، وتُجمع الملفات في ملف ZIP."),
      listTa, h("div", { class: "opts" }, namedL, field("الصيغة", fmt), button("اصنع الرموز", runList, "primary")), listOut);
    root.append(
      h("div", { class: "card" }, field("النوع", kind), formBox),
      h("div", { class: "card" }, view, msg, warns,
        h("div", { class: "row" }, button("PNG ‏600 نقطة", exp("png"), "primary"), button("SVG", exp("svg")), button("PDF للمطبعة (CMYK)", exp("pdf"))),
        h("p", { class: "muted small" }, "الرابط في الرمز نفسه بلا موقع وسيط، فلا ينتهي ولا يُتتبَّع. جرّب قراءته بهاتفك قبل الطباعة.")),
      h("div", { class: "card" }, tabs([["design", "التصميم", designPane], ["list", "قائمة دروس", listPane]])));
    drawForm(); update();
  }
  SN.ui.tools.push({ id: "qr", title: "رمز QR", sub: "روابط ودروس", icon: "▦", build });
})(globalThis.SN = globalThis.SN || {});
