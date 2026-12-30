/* دفتر الطلبات — منقول من core/orders.py. البيانات في الجهاز نفسه وحده (localStorage)، لا تُرسل إلى أي جهة.
   الطلب الواحد يجمع كتبًا كثيرة وله عملة واحدة؛ المبالغ نصوص تُجمع بالأعداد العشرية الدقيقة، كل عملة وحدها.
   المخزون: تُنقص كتب الطلب حين يخرج (قيد الشحن أو مُسلَّم)، وتعود إن رجع أو أُلغي أو حُذف. */
(function (SN) {
  "use strict";
  const { D, num, numText, pyStr, pyMul, CURRENCIES } = SN.cost;
  const CHANNELS = ["واتساب", "تيليجرام", "موقع", "مباشر"];
  const STATUSES = ["جديد", "مؤكد", "مدفوع", "قيد الشحن", "مُسلَّم", "ملغى"];
  const PAY_STATUSES = ["غير مدفوع", "مدفوع جزئيًا", "مدفوع"];
  const OUT = new Set(["قيد الشحن", "مُسلَّم"]), OPEN = new Set(["جديد", "مؤكد", "مدفوع", "قيد الشحن"]), CANCELLED = "ملغى";
  const CSV_COLUMNS = ["رقم الطلب", "التاريخ", "القناة", "اسم العميل", "الهاتف", "المدينة/البلد", "الكتاب", "الكمية",
    "سعر الوحدة", "الإجمالي", "العملة", "طريقة الدفع", "حالة الدفع", "طريقة التسليم", "الحالة", "ملاحظات"];
  const FIELDS = ["date", "channel", "customer", "phone", "city", "currency", "pay_method", "pay_status", "delivery", "status", "notes"];
  const LABELS = { date: "التاريخ", channel: "القناة", customer: "العميل", phone: "الهاتف", city: "المدينة", currency: "العملة",
    pay_method: "طريقة الدفع", pay_status: "حالة الدفع", delivery: "التسليم", status: "الحالة", notes: "الملاحظات" };

  const p2 = (n) => String(n).padStart(2, "0");
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`; };
  const now = () => { const d = new Date(); return `${today()}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`; };
  function isoDate(s, field = "التاريخ") {
    s = String(s ?? "").trim();
    let m = /^([0-9]{4})-([0-9]{2})-([0-9]{2})$/.exec(s) || /^([0-9]{4})([0-9]{2})([0-9]{2})$/.exec(s);
    if (m) {
      const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
      if (d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]) return `${m[1]}-${m[2]}-${m[3]}`;
    }
    throw new Error(`${field}: «${s}» ليس تاريخًا بصيغة سنة-شهر-يوم (مثل 2026-12-22)`);
  }
  const days = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);
  const like = (hay, needle) => String(hay).replace(/[A-Z]/g, (c) => c.toLowerCase()).includes(needle.replace(/[A-Z]/g, (c) => c.toLowerCase()));
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

  const EMPTY = () => ({ format: "sn-orders", version: 1, ids: { book: 0, order: 0, move: 0, event: 0 },
    books: [], orders: [], items: [], stock_moves: [], events: [] });

  class OrdersDB {
    /* store: {load() ← كائن أو null، save(كائن)} */
    constructor(store) {
      this.store = store;
      const d = store.load();
      if (d && d.format !== "sn-orders") throw new Error("ليس ملف دفتر طلبات");
      this.d = d || EMPTY();
    }
    _commit() { this.store.save(this.d); }
    _id(kind) { return ++this.d.ids[kind]; }

    // ---------- الكتب والمخزون ----------
    _bookFields(title, price, currency) {
      title = (title || "").trim();
      if (!title) throw new Error("عنوان الكتاب فارغ");
      const p = numText(price, "السعر");
      if (p !== null && new D(p).lt(0)) throw new Error("السعر سالب");
      if (currency && !CURRENCIES[currency]) throw new Error("عملة غير معروفة");
      return [title, p === null ? "" : pyStr(p), currency || ""];
    }
    addBook(title, price = "", currency = "", notes = "") {
      const [t, p, c] = this._bookFields(title, price, currency);
      if (this.d.books.some((b) => b.title === t)) throw new Error(`الكتاب «${t}» موجود`);
      const id = this._id("book");
      this.d.books.push({ id, title: t, price: p, currency: c, notes: notes || "" });
      this._commit();
      return id;
    }
    updateBook(id, title, price = "", currency = "", notes = "") {
      const [t, p, c] = this._bookFields(title, price, currency);
      if (this.d.books.some((b) => b.title === t && b.id !== id)) throw new Error(`الكتاب «${t}» موجود`);
      Object.assign(this.book(id), { title: t, price: p, currency: c, notes: notes || "" });
      this._commit();
    }
    books() { return [...this.d.books].sort((a, b) => cmp(a.title, b.title)).map((b) => ({ ...b, stock: this.stock(b.id) })); }
    book(id) { const b = this.d.books.find((x) => x.id === id); if (!b) throw new Error("الكتاب غير موجود"); return b; }
    deleteBook(id) {
      if (this.d.items.some((i) => i.book_id === id)) throw new Error("للكتاب طلبات مسجلة: لا يُحذف");
      this.d.books = this.d.books.filter((b) => b.id !== id);
      this.d.stock_moves = this.d.stock_moves.filter((m) => m.book_id !== id);
      this._commit();
    }
    stock(id) { return this.d.stock_moves.filter((m) => m.book_id === id).reduce((s, m) => s + m.delta, 0); }
    addStock(id, qty, date = null, reason = "") {
      this.book(id);
      const q = num(qty, "العدد");
      if (q === null || q.isZero() || !q.eq(q.round())) throw new Error("العدد يجب أن يكون عددًا صحيحًا غير صفر");
      this.d.stock_moves.push({ id: this._id("move"), book_id: id, date: isoDate(date || today()), delta: q.toNumber(), reason: reason || "", order_id: null });
      this._commit();
    }
    stockMoves(id) {
      return this.d.stock_moves.filter((m) => m.book_id === id).sort((a, b) => cmp(a.date, b.date) || a.id - b.id)
        .map((m) => ({ ...m, code: m.order_id ? (this.d.orders.find((o) => o.id === m.order_id) || {}).code || null : null }));
    }

    // ---------- الطلبات ----------
    _clean(d) {
      const o = {}; for (const k of FIELDS) o[k] = d[k];
      o.date = isoDate(o.date);
      if (!CHANNELS.includes(o.channel)) throw new Error("اختر القناة");
      if (!CURRENCIES[o.currency]) throw new Error("اختر العملة");
      o.status = o.status || "جديد";
      if (!STATUSES.includes(o.status)) throw new Error("حالة غير معروفة");
      o.pay_status = o.pay_status || "غير مدفوع";
      if (!PAY_STATUSES.includes(o.pay_status)) throw new Error("حالة دفع غير معروفة");
      for (const k of ["customer", "phone", "city", "pay_method", "delivery", "notes"]) o[k] = (o[k] || "").trim();
      const items = [], seen = new Set();
      (d.items || []).forEach((it, i) => {
        const n = i + 1;
        if (!it.book_id) throw new Error(`السطر ${n}: اختر الكتاب`);
        const b = this.book(it.book_id);
        if (seen.has(b.id)) throw new Error(`«${b.title}» مكرر في الطلب؛ اجمع كميته في سطر واحد`);
        seen.add(b.id);
        const q = num(it.qty, `كمية «${b.title}»`);
        if (q === null || q.lte(0) || !q.eq(q.round())) throw new Error(`كمية «${b.title}» يجب أن تكون عددًا صحيحًا أكبر من صفر`);
        const p = numText(it.unit_price, `سعر «${b.title}»`);
        if (p === null) throw new Error(`سعر «${b.title}» فارغ (اكتب 0 للهدية)`);
        if (new D(p).lt(0)) throw new Error(`سعر «${b.title}» سالب`);
        items.push({ book_id: b.id, title: b.title, qty: q.toNumber(), unit_price: pyStr(p) });
      });
      if (!items.length) throw new Error("أضف كتابًا واحدًا على الأقل إلى الطلب");
      return [o, items];
    }
    nextCode(date) {
      const d = isoDate(date);
      const prefix = `SN-${d.slice(2, 4)}${d.slice(5, 7)}${d.slice(8, 10)}-`;
      const ns = this.d.orders.filter((o) => o.code.startsWith(prefix)).map((o) => /-(\d+)$/.exec(o.code)).filter(Boolean).map((m) => +m[1]);
      return prefix + p2(Math.max(0, ...ns) + 1);
    }
    _writeItems(oid, items) {
      this.d.items = this.d.items.filter((i) => i.order_id !== oid)
        .concat(items.map((i) => ({ order_id: oid, book_id: i.book_id, qty: i.qty, unit_price: i.unit_price })));
    }
    addOrder(d) {
      const [o, items] = this._clean(d);
      const t = now(), code = this.nextCode(o.date), id = this._id("order");
      this.d.orders.push({ id, code, ...o, status_date: o.date, created: t, updated: t });
      this._writeItems(id, items);
      this._event(id, `أُنشئ بحالة «${o.status}»: ` + items.map((i) => `${i.title} (${i.qty})`).join("، "));
      this._syncStock(id);
      this._commit();
      return code;
    }
    updateOrder(id, d, day = null) {
      const old = this.order(id);
      const [o, items] = this._clean(d);
      const ch = FIELDS.filter((k) => String(old[k]) !== String(o[k]) && k !== "status").map((k) => `${LABELS[k]}: «${old[k]}» ← «${o[k]}»`);
      const sig = (lst) => JSON.stringify(lst.map((i) => [i.book_id, i.qty, i.unit_price]).sort((a, b) => a[0] - b[0]));
      if (sig(old.items) !== sig(items)) {
        const f = (lst) => lst.map((i) => `${i.title} (${i.qty}) بـ${i.unit_price}`).join("، ");
        ch.push(`الكتب: «${f(old.items)}» ← «${f(items)}»`);
      }
      const rec = this._raw(id);
      for (const k of FIELDS) rec[k] = o[k];
      rec.updated = now();
      this._writeItems(id, items);
      if (old.status !== o.status) this._statusChanged(id, old.status, o.status, day);
      if (ch.length) this._event(id, "تعديل: " + ch.join("؛ "));
      this._syncStock(id);
      this._commit();
    }
    setStatus(id, status, day = null) {
      if (!STATUSES.includes(status)) throw new Error("حالة غير معروفة");
      const rec = this._raw(id);
      if (rec.status === status) return;
      const was = rec.status;
      rec.status = status; rec.updated = now();
      this._statusChanged(id, was, status, day);
      this._syncStock(id);
      this._commit();
    }
    _statusChanged(id, a, b, day) {
      const dd = isoDate(day || today());
      this._raw(id).status_date = dd;
      this._event(id, `الحالة: «${a}» ← «${b}» في ${dd}`);
    }
    deleteOrder(id) {
      const rec = this._raw(id);
      rec.status = CANCELLED;
      this._syncStock(id, `حذف الطلب ${rec.code}`);
      this.d.orders = this.d.orders.filter((o) => o.id !== id);
      this.d.items = this.d.items.filter((i) => i.order_id !== id);
      this.d.events = this.d.events.filter((e) => e.order_id !== id);
      for (const m of this.d.stock_moves) if (m.order_id === id) m.order_id = null;
      this._commit();
    }
    _event(id, what) { this.d.events.push({ id: this._id("event"), order_id: id, at: now(), what }); }
    _syncStock(id, reason = null) {
      const o = this.order(id);
      const want = new Map(OUT.has(o.status) ? o.items.map((i) => [i.book_id, -i.qty]) : []);
      const have = new Map();
      for (const m of this.d.stock_moves) if (m.order_id === id) have.set(m.book_id, (have.get(m.book_id) || 0) + m.delta);
      for (const b of new Set([...want.keys(), ...have.keys()])) {
        const diff = (want.get(b) || 0) - (have.get(b) || 0);
        if (diff) this.d.stock_moves.push({ id: this._id("move"), book_id: b, date: o.status_date, delta: diff,
          reason: reason || (diff < 0 ? `خروج الطلب ${o.code}` : `رجوع الطلب ${o.code}`), order_id: id });
      }
    }
    _raw(id) { const r = this.d.orders.find((o) => o.id === id); if (!r) throw new Error("الطلب غير موجود"); return r; }
    _full(r) {
      const items = this.d.items.filter((i) => i.order_id === r.id)
        .map((i) => ({ book_id: i.book_id, title: this.book(i.book_id).title, qty: i.qty, unit_price: i.unit_price }));
      return { ...r, items, copies: items.reduce((s, i) => s + i.qty, 0),
        total: items.reduce((s, i) => s.plus(new D(i.unit_price).times(i.qty)), new D(0)),
        books_text: items.map((i) => `${i.title} (${i.qty})`).join("، ") };
    }
    order(id) { return this._full(this._raw(id)); }
    events(id) { return this.d.events.filter((e) => e.order_id === id).sort((a, b) => a.id - b.id); }
    orders(from = null, to = null, status = null, search = null) {
      if (from) from = isoDate(from);
      if (to) to = isoDate(to);
      const s = search && search.trim();
      return this.d.orders.filter((o) => (!from || o.date >= from) && (!to || o.date <= to) && (!status || o.status === status) &&
        (!s || [o.code, o.customer, o.phone, o.city, o.notes].some((v) => like(v, s)) ||
          this.d.items.some((i) => i.order_id === o.id && like(this.book(i.book_id).title, s))))
        .sort((a, b) => cmp(b.date, a.date) || cmp(b.code, a.code)).map((o) => this._full(o));
    }

    // ---------- التقارير ----------
    report(from, to) {
      const rows = this.orders(from, to), live = rows.filter((r) => r.status !== CANCELLED);
      const sales = {}, paid = {}, byBook = new Map(), byChannel = new Map(), byStatus = new Map();
      const add = (o, k, v) => { o[k] = (o[k] || new D(0)).plus(v); };
      for (const r of rows) byStatus.set(r.status, (byStatus.get(r.status) || 0) + 1);
      for (const r of live) {
        const c = r.currency;
        add(sales, c, r.total);
        if (r.pay_status === "مدفوع") add(paid, c, r.total);
        for (const i of r.items) {
          if (!byBook.has(i.title)) byBook.set(i.title, { copies: 0, orders: 0, sales: {} });
          const b = byBook.get(i.title);
          b.copies += i.qty; b.orders += 1; add(b.sales, c, new D(i.unit_price).times(i.qty));
        }
        if (!byChannel.has(r.channel)) byChannel.set(r.channel, { orders: 0, copies: 0 });
        const ch = byChannel.get(r.channel); ch.orders += 1; ch.copies += r.copies;
      }
      const unpaid = {}; for (const [k, v] of Object.entries(sales)) unpaid[k] = v.minus(paid[k] || new D(0));
      return { from: isoDate(from), to: isoDate(to), orders: live.length, cancelled: byStatus.get(CANCELLED) || 0,
        copies: live.reduce((s, r) => s + r.copies, 0), sales, paid, unpaid,
        by_book: [...byBook.entries()].sort((a, b) => b[1].copies - a[1].copies), by_channel: [...byChannel.entries()],
        by_status: [...byStatus.entries()], open: rows.filter((r) => OPEN.has(r.status)).length };
    }
    dayReport(day) { return this.report(day, day); }
    monthReport(year, month) {
      const last = new Date(Date.UTC(+year, +month, 0)).getUTCDate();
      return this.report(`${year}-${p2(month)}-01`, `${year}-${p2(month)}-${p2(last)}`);
    }
    alerts(day = null) {
      const t = isoDate(day || today()), out = [];
      for (const r of this.orders()) {
        const age = days(r.status_date, t);
        if (r.status === "مؤكد" && r.pay_status !== "مدفوع" && age >= 3) out.push([r, `مؤكد بلا دفع منذ ${age} أيام`]);
        else if (r.status === "قيد الشحن" && age >= 7) out.push([r, `قيد الشحن منذ ${age} أيام`]);
      }
      return [out, this.books().filter((b) => b.stock < 0)];
    }

    // ---------- التصدير ----------
    csv(orders) {
      const q = (v) => { v = String(v ?? ""); return /[",\r\n]/.test(v) ? `"${v.split('"').join('""')}"` : v; };
      const lines = [CSV_COLUMNS.map(q).join(",")];
      for (const r of orders) for (const i of r.items)
        lines.push([r.code, r.date, r.channel, r.customer, r.phone, r.city, i.title, i.qty, i.unit_price,
          pyMul(i.unit_price, i.qty), r.currency, r.pay_method, r.pay_status, r.delivery, r.status, r.notes].map(q).join(","));
      return "\ufeff" + lines.join("\r\n") + "\r\n";
    }
    backup() { return JSON.stringify(this.d, null, 1); }
    restore(text) {
      const d = JSON.parse(text);
      if (!d || d.format !== "sn-orders" || !Array.isArray(d.orders)) throw new Error("ليس ملف نسخة احتياطية للدفتر");
      this.d = d; this._commit();
    }
  }

  function reportText(r, fmt) {
    const money = (dct) => Object.keys(dct).sort().map((k) => `${fmt(dct[k])} ${CURRENCIES[k][1]}`).join("، ") || "0";
    const span = r.from === r.to ? r.from : `${r.from} إلى ${r.to}`;
    const L = [`تقرير الطلبات: ${span}`,
      `الطلبات: ${r.orders} (وأُلغي ${r.cancelled}) — النسخ: ${r.copies} — المفتوحة الآن: ${r.open}`,
      `المبيعات: ${money(r.sales)}`, `المدفوع: ${money(r.paid)}`, `غير المدفوع: ${money(r.unpaid)}`, "حسب الكتاب:"];
    for (const [t, b] of r.by_book) L.push(`  ${t}: النسخ ${b.copies}، الطلبات ${b.orders} — ${money(b.sales)}`);
    L.push("حسب القناة (طلبات/نسخ): " + r.by_channel.map(([k, v]) => `${k} ${v.orders}/${v.copies}`).join("، "));
    L.push("حسب الحالة: " + r.by_status.map(([k, v]) => `${k} ${v}`).join("، "));
    return L.join("\n");
  }

  const memoryStore = (init = null) => { let v = init; return { load: () => v, save: (d) => { v = JSON.parse(JSON.stringify(d)); } }; };
  const localStore = (key = "sn_orders_v1") => ({
    load: () => { const s = globalThis.localStorage.getItem(key); return s ? JSON.parse(s) : null; },
    save: (d) => globalThis.localStorage.setItem(key, JSON.stringify(d)),
  });

  SN.orders = { OrdersDB, reportText, memoryStore, localStore, CHANNELS, STATUSES, PAY_STATUSES, CSV_COLUMNS, isoDate, today };
})(globalThis.SN = globalThis.SN || {});
