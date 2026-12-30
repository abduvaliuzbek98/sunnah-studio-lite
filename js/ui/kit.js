/* أدوات الواجهة المشتركة: بناء العناصر، الحفظ والنسخ والمشاركة، قراءة الملفات، التخزين المحلي، الرسائل. */
(function (SN) {
  "use strict";
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    if (attrs) for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "style" && typeof v === "object") Object.assign(el.style, v);
      else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v);
      else if (k === "html") el.innerHTML = v;
      else if (v === true) el.setAttribute(k, "");
      else el.setAttribute(k, v);
    }
    for (const c of kids.flat(Infinity)) if (c !== null && c !== undefined && c !== false) el.append(c.nodeType ? c : String(c));
    return el;
  }
  const $ = (sel, root = document) => root.querySelector(sel);

  function field(label, input, hint) {
    return h("label", { class: "field" }, h("span", { class: "lbl" }, label), input, hint ? h("small", { class: "hint" }, hint) : null);
  }
  function select(options, value) {
    const s = h("select");
    for (const o of options) {
      const [v, t] = Array.isArray(o) ? o : [o, o];
      s.append(h("option", { value: v, selected: v === value }, t));
    }
    return s;
  }
  const input = (attrs = {}) => h("input", Object.assign({ type: "text" }, attrs));
  const numInput = (attrs = {}) => h("input", Object.assign({ type: "text", inputmode: "decimal", dir: "ltr", class: "num" }, attrs));
  const button = (text, onclick, cls = "") => h("button", { type: "button", class: cls, onclick }, text);
  const check = (label, checked = false) => {
    const c = h("input", { type: "checkbox", checked });
    return [h("label", { class: "check" }, c, h("span", null, label)), c];
  };

  let toastTimer;
  function toast(msg, kind = "") {
    let t = $("#toast");
    if (!t) { t = h("div", { id: "toast", role: "status" }); document.body.append(t); }
    t.textContent = msg; t.className = "show " + kind;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ""; }, kind === "err" ? 6000 : 3000);
  }

  const MIME = { svg: "image/svg+xml", png: "image/png", pdf: "application/pdf", txt: "text/plain;charset=utf-8",
    csv: "text/csv;charset=utf-8", json: "application/json", zip: "application/zip",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", tsv: "text/tab-separated-values;charset=utf-8" };
  const mimeOf = (name) => MIME[(name.split(".").pop() || "").toLowerCase()] || "application/octet-stream";
  function toBytes(data) {
    if (typeof data === "string") return new TextEncoder().encode(data);
    return data instanceof Uint8Array ? data : new Uint8Array(data);
  }
  function b64(bytes) {
    let s = ""; const n = 0x8000;
    for (let i = 0; i < bytes.length; i += n) s += String.fromCharCode.apply(null, bytes.subarray(i, i + n));
    return btoa(s);
  }
  // الحفظ: في تطبيق أندرويد عبر الجسر (مجلد التنزيلات)، وفي المتصفح تنزيل عادي
  async function save(name, data, mime) {
    const bytes = toBytes(data); mime = mime || mimeOf(name);
    if (globalThis.__snCapture) { globalThis.__snCapture.push({ name, mime, bytes }); return; }   // للاختبار الآلي
    if (globalThis.SNAndroid && SNAndroid.saveFile) {
      const r = SNAndroid.saveFile(name, mime, b64(bytes));
      toast(r ? "حُفظ في التنزيلات: " + r : "تعذّر الحفظ", r ? "" : "err");
      return;
    }
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    const a = h("a", { href: url, download: name, style: { display: "none" } });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    toast("حُفظ: " + name);
  }
  // المشاركة (الهاتف): يُرسل الملف إلى تطبيق آخر
  async function share(name, data, mime) {
    const file = new File([toBytes(data)], name, { type: mime || mimeOf(name) });
    if (globalThis.SNAndroid && SNAndroid.shareFile) { SNAndroid.shareFile(name, file.type, b64(toBytes(data))); return; }
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name !== "AbortError") toast(e.message, "err"); }
    } else save(name, data, mime);
  }
  const canShare = () => !!(globalThis.SNAndroid && SNAndroid.shareFile) ||
    !!(navigator.canShare && navigator.canShare({ files: [new File(["x"], "x.txt", { type: "text/plain" })] }));

  async function copy(text, html) {
    try {
      if (html && globalThis.ClipboardItem) {
        await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }),
          "text/html": new Blob([html], { type: "text/html" }) })]);
      } else await navigator.clipboard.writeText(text);
      toast("نُسخ");
    } catch (e) {
      const ta = h("textarea", { style: { position: "fixed", opacity: 0 } }, text);
      document.body.append(ta); ta.select();
      try { document.execCommand("copy"); toast("نُسخ"); } catch (e2) { toast("تعذّر النسخ", "err"); }
      ta.remove();
    }
  }

  function pickFile(accept, multiple = false) {
    return new Promise((resolve) => {
      const i = h("input", { type: "file", accept, multiple, style: { display: "none" } });
      i.addEventListener("change", () => { resolve([...i.files]); i.remove(); });
      document.body.append(i); i.click();
    });
  }
  const readBytes = (f) => f.arrayBuffer().then((b) => new Uint8Array(b));
  const readText = (f) => f.text();
  const baseName = (n) => n.replace(/\.[^.]+$/, "");

  const store = {
    get(k, d = null) { try { const s = localStorage.getItem("sn_" + k); return s === null ? d : JSON.parse(s); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem("sn_" + k, JSON.stringify(v)); } catch (e) { toast("تعذّر الحفظ في الجهاز: " + e.message, "err"); } },
  };

  function tabs(defs, onchange) {
    const bar = h("div", { class: "subtabs", role: "tablist" });
    const panes = h("div");
    const btns = defs.map(([id, title, pane], k) => {
      pane.classList.add("pane"); pane.hidden = k !== 0; panes.append(pane);
      const b = h("button", { type: "button", role: "tab", class: k === 0 ? "on" : "", onclick: () => {
        btns.forEach((x) => x.classList.remove("on")); b.classList.add("on");
        defs.forEach(([, , p]) => { p.hidden = p !== pane; });
        if (onchange) onchange(id);
      } }, title);
      bar.append(b); return b;
    });
    return h("div", null, bar, panes);
  }

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = h("script", { src }); s.onload = res; s.onerror = () => rej(new Error("تعذّر تحميل " + src));
      document.head.append(s);
    });
  }
  const debounce = (f, ms = 150) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };
  const isolate = (s) => "\u2066" + s + "\u2069";      // مسار أو رمز لاتيني داخل نص عربي

  SN.ui = { h, $, field, select, input, numInput, button, check, toast, save, share, canShare, copy, pickFile, readBytes, readText,
    baseName, store, tabs, loadScript, debounce, isolate, b64, tools: [] };
})(globalThis.SN = globalThis.SN || {});
