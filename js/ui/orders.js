/* تبويب دفتر الطلبات: الطلبات (تصفية وبحث ونافذة الطلب بجدول كتبه)، والكتب والمخزون، والتقارير، والتنبيهات.
   البيانات في هذا الجهاز وحده (localStorage)؛ والنسخة الاحتياطية ملف JSON يحفظه صاحبه. */
(function (SN) {
  "use strict";
  const { h, field, select, button, toast, save, copy, numInput, pickFile, readText, tabs, debounce } = SN.ui;
  const O = SN.orders, C = SN.cost;
  let db = null;

  function build(root) {
    try { db = new O.OrdersDB(O.localStore()); }
    catch (e) { root.append(h("div", { class: "warn" }, "تعذّر فتح الدفتر المحفوظ في هذا الجهاز: " + e.message)); return; }
    const alertsBar = h("div", { class: "alerts" });
    const ordersPane = h("div"), booksPane = h("div"), reportPane = h("div");
    const refreshAll = () => { drawAlerts(); drawOrders(); drawBooks(); };

    // ---------- التنبيهات ----------
    function drawAlerts() {
      const [late, neg] = db.alerts();
      const items = late.map(([r, w]) => h("li", null, h("a", { href: "#", onclick: (e) => { e.preventDefault(); openOrder(r.id); } }, r.code), ` ${r.customer || ""} — ${w}`))
        .concat(neg.map((b) => h("li", null, `مخزون سالب: «${b.title}» (${b.stock})`)));
      alertsBar.replaceChildren(...(items.length ? [h("strong", null, `تنبيهات (${items.length})`), h("ul", null, items)] : []));
      alertsBar.hidden = !items.length;
    }

    // ---------- الطلبات ----------
    const from = h("input", { type: "date" }), to = h("input", { type: "date" });
    const st = select([["", "كل الحالات"], ...O.STATUSES]);
    const q = SN.ui.input({ placeholder: "بحث: رقم، عميل، هاتف، مدينة، كتاب…" });
    const list = h("div", { class: "orders-list" });
    function drawOrders() {
      let rows;
      try { rows = db.orders(from.value || null, to.value || null, st.value || null, q.value || null); }
      catch (e) { list.replaceChildren(h("div", { class: "msg err" }, e.message)); return; }
      list.replaceChildren(rows.length ? h("table", { class: "grid orders" },
        h("thead", null, h("tr", null, ...["الرقم", "التاريخ", "العميل", "الكتب", "المبلغ", "الحالة", "الدفع"].map((t) => h("th", null, t)))),
        h("tbody", null, rows.map((r) => h("tr", { class: "click st-" + O.STATUSES.indexOf(r.status), onclick: () => openOrder(r.id) },
          h("td", { dir: "ltr" }, r.code), h("td", { dir: "ltr" }, r.date), h("td", null, r.customer, r.phone ? h("div", { class: "small muted", dir: "ltr" }, r.phone) : null),
          h("td", { class: "small" }, r.books_text), h("td", null, `${C.fmt(r.total)} ${C.unit(r.currency)}`), h("td", null, r.status), h("td", { class: "small" }, r.pay_status)))))
        : h("p", { class: "muted" }, "لا طلبات."));
    }
    [from, to, st].forEach((e) => e.addEventListener("change", drawOrders));
    q.addEventListener("input", debounce(drawOrders, 200));
    ordersPane.append(h("div", { class: "row" }, button("+ طلب جديد", () => openOrder(null), "primary"), field("من", from), field("إلى", to), st, q), list);

    // نافذة الطلب
    function openOrder(id) {
      const books = db.books();
      if (!books.length) { toast("أضف كتابًا في «الكتب والمخزون» أولًا", "err"); return; }
      const r = id ? db.order(id) : null;
      const d = r ? { ...r, items: r.items.map((i) => ({ ...i })) } :
        { date: O.today(), channel: O.CHANNELS[0], customer: "", phone: "", city: "", currency: books[0].currency || "UZS", pay_method: "",
          pay_status: "غير مدفوع", delivery: "", status: "جديد", notes: "", items: [{ book_id: books[0].id, qty: "1", unit_price: books[0].price }] };
      const dlg = h("dialog", { class: "order-dlg" });
      const date = h("input", { type: "date", value: d.date });
      const ch = select(O.CHANNELS, d.channel), cur = select(Object.entries(C.CURRENCIES).map(([c, [n]]) => [c, `${n} (${c})`]), d.currency);
      const status = select(O.STATUSES, d.status), pay = select(O.PAY_STATUSES, d.pay_status);
      const t = (v, attrs = {}) => SN.ui.input(Object.assign({ value: v || "" }, attrs));
      const cust = t(d.customer), phone = t(d.phone, { dir: "ltr", inputmode: "tel" }), city = t(d.city), pm = t(d.pay_method), del = t(d.delivery);
      const notes = h("textarea", { rows: 2 }); notes.value = d.notes || "";
      const itemsBody = h("tbody"), totalEl = h("strong");
      const recalc = () => {
        try { totalEl.textContent = `${C.fmt(d.items.reduce((s, i) => s.plus(C.num(i.unit_price || 0).times(C.num(i.qty || 0))), new C.D(0)))} ${C.unit(cur.value)}`; }
        catch (e) { totalEl.textContent = "—"; }
      };
      const drawItems = () => {
        itemsBody.replaceChildren(...d.items.map((it, i) => {
          const b = select(books.map((x) => [String(x.id), `${x.title} (المخزون ${x.stock})`]), String(it.book_id));
          const qty = numInput({ value: it.qty, style: { width: "4em" } }), pr = numInput({ value: it.unit_price, style: { width: "7em" } });
          b.addEventListener("change", () => { it.book_id = +b.value; const bk = books.find((x) => x.id === it.book_id); if (bk.price) { it.unit_price = bk.price; pr.value = bk.price; } recalc(); });
          qty.addEventListener("input", () => { it.qty = qty.value; recalc(); }); pr.addEventListener("input", () => { it.unit_price = pr.value; recalc(); });
          return h("tr", null, h("td", null, b), h("td", null, qty), h("td", null, pr), h("td", null, button("×", () => { d.items.splice(i, 1); drawItems(); recalc(); }, "small")));
        }));
      };
      const collect = () => ({ date: date.value, channel: ch.value, customer: cust.value, phone: phone.value, city: city.value, currency: cur.value,
        pay_method: pm.value, pay_status: pay.value, delivery: del.value, status: status.value, notes: notes.value,
        items: d.items.map((i) => ({ book_id: +i.book_id, qty: i.qty, unit_price: i.unit_price })) });
      const msg = h("div", { class: "msg err" });
      const close = () => { dlg.close(); dlg.remove(); };
      dlg.append(h("form", { method: "dialog", onsubmit: (e) => e.preventDefault() },
        h("h3", null, r ? `الطلب ${r.code}` : "طلب جديد"),
        h("div", { class: "opts" }, field("التاريخ", date), field("القناة", ch), field("العميل", cust), field("الهاتف", phone), field("المدينة/البلد", city)),
        h("table", { class: "grid" }, h("thead", null, h("tr", null, h("th", null, "الكتاب"), h("th", null, "الكمية"), h("th", null, "سعر الوحدة"), h("th"))), itemsBody),
        h("div", { class: "row" }, button("+ كتاب", () => { const b0 = books.find((x) => !d.items.some((i) => +i.book_id === x.id)) || books[0]; d.items.push({ book_id: b0.id, qty: "1", unit_price: b0.price }); drawItems(); recalc(); }, "small"),
          h("span", null, "الإجمالي: ", totalEl)),
        h("div", { class: "opts" }, field("العملة", cur), field("الحالة", status), field("الدفع", pay), field("طريقة الدفع", pm), field("التوصيل", del)),
        field("ملاحظات", notes),
        r ? h("details", null, h("summary", null, "السجل"), h("ul", { class: "small" }, db.events(r.id).map((e) => h("li", null, h("span", { dir: "ltr" }, e.at), " — ", e.what)))) : null,
        msg,
        h("div", { class: "row" },
          button("احفظ", () => {
            try { if (r) db.updateOrder(r.id, collect()); else db.addOrder(collect()); close(); refreshAll(); toast("حُفظ الطلب"); }
            catch (e) { msg.textContent = e.message; }
          }, "primary"),
          r ? button("احذف الطلب", () => { if (confirm(`يُحذف الطلب ${r.code} نهائيًّا ويعود مخزونه. أتابع؟`)) { db.deleteOrder(r.id); close(); refreshAll(); } }, "danger") : null,
          button("إلغاء", close))));
      cur.addEventListener("change", recalc);
      drawItems(); recalc();
      document.body.append(dlg); dlg.showModal();
    }

    // ---------- الكتب والمخزون ----------
    function drawBooks() {
      const books = db.books();
      const t = SN.ui.input({ placeholder: "عنوان الكتاب" }), p = numInput({ placeholder: "السعر" });
      const c = select([["", "العملة"], ...Object.entries(C.CURRENCIES).map(([k, [n]]) => [k, n])]);
      booksPane.replaceChildren(
        h("div", { class: "row" }, t, p, c, button("أضف الكتاب", () => {
          try { db.addBook(t.value, p.value, c.value); drawBooks(); } catch (e) { toast(e.message, "err"); }
        }, "primary")),
        books.length ? h("table", { class: "grid" }, h("thead", null, h("tr", null, ...["الكتاب", "السعر", "المخزون", ""].map((x) => h("th", null, x)))),
          h("tbody", null, books.map((b) => {
            const qty = numInput({ placeholder: "± كمية", style: { width: "6em" } });
            const reason = select(["طبعة", "جرد", "تالف", "إرجاع من المطبعة"]);
            const moves = h("div", { class: "small", hidden: true });
            return [h("tr", { class: b.stock < 0 ? "neg" : "" }, h("td", null, b.title), h("td", null, b.price ? `${b.price} ${C.unit(b.currency)}` : "—"), h("td", null, String(b.stock)),
              h("td", null, qty, reason, button("سجّل", () => {
                try { let n = C.num(qty.value); if (reason.value === "تالف" && n && n.gt(0)) n = n.neg(); db.addStock(b.id, n ? n.toString() : qty.value, null, reason.value); refreshAll(); }
                catch (e) { toast(e.message, "err"); }
              }, "small"),
              button("الحركات", () => { moves.hidden = !moves.hidden; moves.replaceChildren(h("ul", null, db.stockMoves(b.id).map((m) => h("li", null, h("span", { dir: "ltr" }, m.date), ` ${m.delta > 0 ? "+" : ""}${m.delta} — ${m.reason || ""}${m.code ? " (" + m.code + ")" : ""}`)))); }, "small"),
              button("عدّل", () => {
                const nt = prompt("العنوان", b.title); if (nt === null) return;
                const np = prompt("السعر", b.price); if (np === null) return;
                try { db.updateBook(b.id, nt, np, b.currency, b.notes); refreshAll(); } catch (e) { toast(e.message, "err"); }
              }, "small"),
              button("احذف", () => { if (confirm(`يُحذف «${b.title}»؟`)) { try { db.deleteBook(b.id); refreshAll(); } catch (e) { toast(e.message, "err"); } } }, "small"))),
            h("tr", null, h("td", { colspan: 4 }, moves))];
          }))) : h("p", { class: "muted" }, "لا كتب بعد."),
        h("p", { class: "muted small" }, "المخزون يُنقص تلقائيًّا حين يصير الطلب «قيد الشحن» أو «مُسلَّم»، ويعود إن أُلغي أو حُذف. «تالف» يُسجَّل بالسالب."));
    }

    // ---------- التقارير والتصدير ----------
    const rf = h("input", { type: "date", value: O.today().slice(0, 8) + "01" }), rt = h("input", { type: "date", value: O.today() });
    const repOut = h("pre", { class: "report-text" });
    let repText = "";
    const run = () => { try { repText = O.reportText(db.report(rf.value, rt.value), C.fmt); repOut.textContent = repText; } catch (e) { repOut.textContent = e.message; } };
    [rf, rt].forEach((e) => e.addEventListener("change", run));
    reportPane.append(
      h("div", { class: "row" }, field("من", rf), field("إلى", rt), button("اليوم", () => { rf.value = rt.value = O.today(); run(); }, "small"),
        button("هذا الشهر", () => { const t = O.today(); rf.value = t.slice(0, 8) + "01"; rt.value = t; run(); }, "small")),
      repOut,
      h("div", { class: "row" },
        button("انسخ التقرير", () => copy(repText)), button("احفظ التقرير", () => save(`تقرير الطلبات ${rf.value} - ${rt.value}.txt`, repText)),
        button("صدّر طلبات الفترة CSV", () => save(`طلبات ${rf.value} - ${rt.value}.csv`, db.csv(db.orders(rf.value, rt.value))), "primary")),
      h("h4", null, "النسخة الاحتياطية"),
      h("p", { class: "muted small" }, "الدفتر محفوظ في متصفح هذا الجهاز وحده؛ إن مُسحت بيانات المتصفح ضاع. احفظ نسخة احتياطية دوريًّا."),
      h("div", { class: "row" },
        button("احفظ نسخة احتياطية", () => save(`دفتر الطلبات ${O.today()}.json`, db.backup()), "primary"),
        button("استعد من نسخة…", async () => {
          const [f] = await pickFile(".json,application/json"); if (!f) return;
          if (!confirm("يُستبدل الدفتر الحالي في هذا الجهاز بالنسخة المختارة. أتابع؟")) return;
          try { db.restore(await readText(f)); refreshAll(); run(); toast("استُعيد الدفتر"); } catch (e) { toast(e.message, "err"); }
        })));

    root.append(alertsBar, tabs([["orders", "الطلبات", ordersPane], ["books", "الكتب والمخزون", booksPane], ["reports", "التقارير والنسخ", reportPane]],
      (id) => { if (id === "reports") run(); }));
    refreshAll(); run();
  }
  SN.ui.tools.push({ id: "orders", title: "دفتر الطلبات", sub: "الطلبات والمخزون", icon: "☰", build });
})(globalThis.SN = globalThis.SN || {});
