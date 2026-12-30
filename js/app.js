/* هيكل الموقع: قائمة الأدوات، والتنقل بالرابط (#qr)، وبناء الأداة عند أول فتح، وتسجيل عامل الخدمة للعمل بلا إنترنت. */
(function (SN) {
  "use strict";
  const { h, $ } = SN.ui;
  const tools = SN.ui.tools, built = {}, panes = {};
  const nav = $("#nav"), main = $("#main");
  main.replaceChildren();
  for (const t of tools) {
    nav.append(h("a", { href: "#" + t.id, "data-id": t.id }, h("span", { class: "ic", "aria-hidden": "true" }, t.icon), h("span", { class: "tx" }, h("b", null, t.title), h("small", null, t.sub))));
    panes[t.id] = h("section", { class: "tool", hidden: true, "aria-label": t.title }, h("h2", null, t.title));
    main.append(panes[t.id]);
  }
  async function show(id) {
    if (!panes[id]) id = tools[0].id;
    for (const t of tools) { panes[t.id].hidden = t.id !== id; nav.querySelector(`[data-id="${t.id}"]`).classList.toggle("on", t.id === id); }
    document.body.classList.remove("nav-open");
    if (!built[id]) {
      built[id] = true;
      const body = h("div", { class: "tool-body" }); panes[id].append(body);
      try { await tools.find((t) => t.id === id).build(body); }
      catch (e) { body.append(h("div", { class: "msg err" }, "تعذّر فتح الأداة: " + e.message)); console.error(e); }
    }
    try { localStorage.setItem("sn_last_tool", id); } catch (e) { /* */ }
  }
  window.addEventListener("hashchange", () => show(location.hash.slice(1)));
  $("#menuBtn").addEventListener("click", () => document.body.classList.toggle("nav-open"));
  // ارتفاع الشريط العلوي (يزيد في الهاتف بشريط الحالة) لتبدأ القائمة تحته
  const topH = () => document.documentElement.style.setProperty("--top-h", $(".top").offsetHeight + "px");
  topH(); window.addEventListener("resize", topH);
  let start = location.hash.slice(1);
  if (!start) { try { start = localStorage.getItem("sn_last_tool") || ""; } catch (e) { /* */ } }
  show(start);

  // عامل الخدمة: يحفظ الملفات في الجهاز فيعمل الموقع بلا إنترنت بعد أول فتح (لا يعمل من file://)
  let nosw = false; try { nosw = localStorage.getItem("sn_nosw") === "1"; } catch (e) { /* */ }   // للتطوير
  if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol) && !globalThis.SNAndroid && !nosw) {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("sw", e));
  }
})(globalThis.SN);
