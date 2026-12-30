/* حاسبة تكلفة الطباعة — منقولة من core/costcalc.py. الحساب عشري دقيق (decimal.js بدقة 28 خانة وتقريب المنتصف
   إلى الزوجي، كسياق Decimal الافتراضي في بايثون). لا أرقام مخترعة: كل مبلغ يُدخله المستخدم، والبند الفارغ لا يُحسب. */
(function (SN) {
  "use strict";
  const D = (globalThis.Decimal || require("../vendor/decimal.js")).clone({ precision: 28, rounding: 6 /* HALF_EVEN */ });
  const BASES = { per_copy: "للنسخة", per_page: "للصفحة", per_signature: "للملزمة", per_sheet: "لفرخ الورق",
    fixed: "مبلغ للطبعة كلها", percent: "نسبة ٪ مما قبله" };
  const CURRENCIES = { EGP: ["جنيه مصري", "جنيه"], USD: ["دولار أمريكي", "دولار"], SAR: ["ريال سعودي", "ريال"],
    TRY: ["ليرة تركية", "ليرة"], RUB: ["روبل روسي", "روبل"], UZS: ["سوم أوزبكي", "سوم"] };
  const unit = (code) => CURRENCIES[code] ? CURRENCIES[code][1] : (code || "");
  const DIG = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };
  const NUM_RE = /^[+-]?([0-9]+(\.[0-9]*)?|\.[0-9]+)(e[+-]?[0-9]+)?$/i;

  function num(s, field = "القيمة") {
    const t = numText(s, field);
    return t === null ? null : (s instanceof D ? s : new D(t));
  }
  // النص العشري المنظَّف (كما يقبله Decimal في بايثون) أو null
  function numText(s, field = "القيمة") {
    if (s === null || s === undefined) return null;
    if (s instanceof D) return s.toString();
    if (typeof s === "number") return String(s);
    let t = String(s).trim().replace(/[٠-٩۰-۹]/g, (c) => DIG[c]);
    if (!t) return null;
    t = t.split("\u00a0").join("").split(" ").join("").split("\u202f").join("").split("٬").join("").split("'").join("");
    t = t.split("٫").join(".");
    const commas = t.split(",").length - 1, dots = t.split(".").length - 1;
    if (commas && dots) t = t.split(",").join("");
    else if (commas === 1 && t.split(",")[1].length !== 3) t = t.split(",").join(".");
    else t = t.split(",").join("");
    if (!NUM_RE.test(t)) throw new Error(`${field}: «${s}» ليس رقمًا`);
    return t;
  }

  // str(Decimal) في بايثون: يحفظ الأصفار الأخيرة («12.50» لا «12.5») — للمبالغ المحفوظة نصًّا في الدفتر
  function pyParse(t) {
    const m = /^([+-]?)([0-9]*)(?:\.([0-9]*))?(?:e([+-]?[0-9]+))?$/i.exec(t);
    const frac = m[3] || "";
    let digits = ((m[2] || "") + frac).replace(/^0+/, "") || "0";
    return { sign: m[1] === "-" ? "-" : "", digits, exp: (m[4] ? parseInt(m[4], 10) : 0) - frac.length };
  }
  function pyFormat({ sign, digits, exp }) {
    const left = exp + digits.length;
    const dot = (exp <= 0 && left > -6) ? left : 1;
    let ip, fp = "";
    if (dot <= 0) { ip = "0"; fp = "." + "0".repeat(-dot) + digits; }
    else if (dot >= digits.length) ip = digits + "0".repeat(dot - digits.length);
    else { ip = digits.slice(0, dot); fp = "." + digits.slice(dot); }
    const e = left === dot ? "" : "E" + (left - dot >= 0 ? "+" : "") + (left - dot);
    return sign + ip + fp + e;
  }
  const pyStr = (t) => pyFormat(pyParse(t));
  // str(Decimal(t) * n) لعدد صحيح n
  function pyMul(t, n) {
    const a = pyParse(t), prod = BigInt(a.digits) * BigInt(Math.abs(n));
    const neg = (a.sign === "-") !== (n < 0);
    return pyFormat({ sign: neg ? "-" : "", digits: prod.toString(), exp: a.exp });
  }

  function fmt(d, places = 2, trim = false) {
    if (d === null || d === undefined) return "";
    d = new D(d).toDecimalPlaces(places, D.ROUND_HALF_UP);
    let s = d.toFixed(places);
    const neg = s.startsWith("-"); if (neg) s = s.slice(1);
    let [ip, fp] = s.split(".");
    ip = ip.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    s = (neg ? "-" : "") + ip + (fp !== undefined ? "." + fp : "");
    if (s.includes(".") && (trim || /^0+$/.test(s.split(".")[1]))) s = s.replace(/0+$/, "").replace(/\.$/, "");
    return s;
  }

  const ceilDiv = (a, b) => new D(a).div(new D(b)).ceil().toNumber();
  const isInt = (d) => d.eq(d.round());

  function calculate(q) {
    const qty = num(q.quantity, "عدد النسخ");
    if (qty === null || qty.lte(0) || !isInt(qty)) throw new Error("عدد النسخ يجب أن يكون عددًا صحيحًا أكبر من صفر");
    const pages = num(q.pages, "عدد الصفحات"), sig = num(q.signature_pages, "صفحات الملزمة"), pps = num(q.sheet_pages, "صفحات الفرخ");
    const waste = num(q.waste_pct, "نسبة الهالك") || new D(0);
    if (waste.lt(0)) throw new Error("نسبة الهالك لا تكون سالبة");
    const rows = [];
    let subtotal = new D(0), varCopy = new D(0), fixedTotal = new D(0);
    const lines = (q.lines || []).filter((l) => String(l.amount ?? "").trim());
    if (!lines.length) throw new Error("لم يُدخل أي مبلغ من عرض المطبعة");
    for (const l of lines) {
      const name = (l.name || "").trim() || "بند بلا اسم";
      const basis = l.basis;
      if (!BASES[basis]) throw new Error(`${name}: أساس غير معروف`);
      const amt = num(l.amount, name);
      if (amt.lt(0)) throw new Error(`${name}: المبلغ سالب`);
      let units = null;
      if (["per_page", "per_signature", "per_sheet"].includes(basis))
        if (pages === null || pages.lte(0) || !isInt(pages)) throw new Error(`${name}: يحتاج عدد صفحات النسخة`);
      if (basis === "per_copy") units = new D(1);
      else if (basis === "per_page") units = pages;
      else if (basis === "per_signature") {
        if (!sig || sig.lte(0)) throw new Error(`${name}: يحتاج عدد صفحات الملزمة كما تحسبه المطبعة`);
        units = new D(ceilDiv(pages, sig));
      } else if (basis === "per_sheet") {
        if (!pps || pps.lte(0)) throw new Error(`${name}: يحتاج عدد صفحات الكتاب في فرخ الورق كما تحسبه المطبعة`);
        units = new D(ceilDiv(pages, pps));
      }
      let total, detail;
      if (basis === "fixed") { total = amt; fixedTotal = fixedTotal.plus(total); detail = "مرة واحدة"; }
      else if (basis === "percent") {
        total = subtotal.times(amt).div(100);
        varCopy = varCopy.plus(varCopy.times(amt).div(100));
        fixedTotal = fixedTotal.plus(fixedTotal.times(amt).div(100));
        detail = `${fmt(amt)}٪ من ${fmt(subtotal)}`;
      } else if (basis === "per_sheet") {
        let sheets = units.times(qty);
        if (!waste.isZero()) sheets = sheets.times(new D(1).plus(waste.div(100))).ceil();
        total = amt.times(sheets);
        varCopy = varCopy.plus(total.div(qty));
        detail = `${units.toFixed(0)} فرخ للنسخة × ${fmt(qty, 0)}` + (!waste.isZero() ? ` + هالك ${fmt(waste)}٪` : "") + ` = ${fmt(sheets, 0)} فرخ`;
      } else {
        total = amt.times(units).times(qty);
        varCopy = varCopy.plus(amt.times(units));
        detail = basis !== "per_copy" ? `${fmt(units, 0)} × ${fmt(qty, 0)} نسخة` : `× ${fmt(qty, 0)} نسخة`;
      }
      subtotal = subtotal.plus(total);
      rows.push({ name, basis, amount: amt, detail, total });
    }
    const total = subtotal, perCopy = total.div(qty);
    const out = { quantity: qty, rows, total, per_copy: perCopy, variable_per_copy: varCopy, fixed_total: fixedTotal };
    const mode = q.price_mode || "markup";
    const pct = num(q.profit_pct, "نسبة الربح"), manual = num(q.price, "سعر البيع"), step = num(q.round_step, "التقريب");
    let price = null;
    if (manual !== null) price = manual;
    else if (pct !== null) {
      if (mode === "markup") price = perCopy.times(new D(1).plus(pct.div(100)));
      else if (mode === "margin") {
        if (pct.gte(100)) throw new Error("نسبة الربح من سعر البيع يجب أن تكون أقل من 100٪");
        price = perCopy.div(new D(1).minus(pct.div(100)));
      } else throw new Error("طريقة الربح غير معروفة");
      if (step && step.gt(0)) price = price.div(step).ceil().times(step);
    }
    if (price !== null) {
      out.price = price;
      out.profit_per_copy = price.minus(perCopy);
      out.revenue = price.times(qty);
      out.profit = price.times(qty).minus(total);
      out.markup_pct = !perCopy.isZero() ? price.div(perCopy).minus(1).times(100) : null;
      out.margin_pct = !price.isZero() ? new D(1).minus(perCopy.div(price)).times(100) : null;
      if (price.gt(varCopy)) out.break_even = !fixedTotal.isZero() ? fixedTotal.div(price.minus(varCopy)).ceil().toNumber() : 1;
      else out.break_even = null;
    }
    const fx = convert(q, out);
    if (fx) out.fx = fx;
    const qt = num(q.quote_total, "إجمالي عرض المطبعة");
    if (qt !== null) { out.quote_total = qt; out.quote_diff = total.minus(qt); }
    return out;
  }

  const FX_DIRS = { other_in_base: "1 {other} = السعر {base}", base_in_other: "1 {base} = السعر {other}" };

  function convert(q, r) {
    const to = q.fx_to || "";
    if (!to) return null;
    const base = q.currency || "";
    if (!base) throw new Error("اختر عملة الحساب أولًا ثم العملة التي تحوّل إليها");
    if (to === base) throw new Error("العملة الثانية هي عملة الحساب نفسها");
    const rate = num(q.fx_rate, "سعر الصرف");
    if (rate === null) throw new Error("اكتب سعر الصرف، أو اجعل العملة الثانية «بلا تحويل»");
    if (rate.lte(0)) throw new Error("سعر الصرف يجب أن يكون أكبر من صفر");
    const d = q.fx_dir || "other_in_base";
    if (!FX_DIRS[d]) throw new Error("اتجاه سعر الصرف غير معروف");
    const f = d === "other_in_base" ? (x) => x.div(rate) : (x) => x.times(rate);
    const res = { to, rate, dir: d, total: f(r.total), per_copy: f(r.per_copy) };
    for (const k of ["price", "profit_per_copy", "revenue", "profit"]) if (k in r) res[k] = f(r[k]);
    if ("quote_total" in r) res.quote_total = f(r.quote_total);
    return res;
  }

  function fxLabel(q) {
    const d = q.fx_dir || "other_in_base";
    return FX_DIRS[d].replace("{other}", unit(q.fx_to)).replace("{base}", unit(q.currency)).replace("السعر", fmt(num(q.fx_rate), 6, true));
  }

  function reportText(q, r, currency = "") {
    currency = currency || unit(q.currency);
    const c = currency ? ` ${currency}` : "";
    const L = [];
    if (q.title) L.push(q.title);
    if (CURRENCIES[q.currency]) L.push(`العملة: ${CURRENCIES[q.currency][0]} (${q.currency})`);
    L.push(`عدد النسخ: ${fmt(r.quantity, 0)}` + (q.pages ? ` — الصفحات: ${q.pages}` : ""));
    for (const row of r.rows) L.push(`  ${row.name} (${BASES[row.basis]} ${fmt(row.amount)}): ${row.detail} = ${fmt(row.total)}${c}`);
    L.push(`إجمالي التكلفة: ${fmt(r.total)}${c}`);
    L.push(`تكلفة النسخة: ${fmt(r.per_copy)}${c}`);
    if ("price" in r) {
      L.push(`سعر البيع للنسخة: ${fmt(r.price)}${c} — ربح النسخة ${fmt(r.profit_per_copy)}${c}`);
      L.push(`الإيراد: ${fmt(r.revenue)}${c} — الربح الكلي: ${fmt(r.profit)}${c}`);
      if (r.break_even) L.push(`نقطة التعادل: ${fmt(r.break_even, 0)} نسخة`);
    }
    if ("quote_total" in r) {
      const d = r.quote_diff;
      L.push(`عرض المطبعة: ${fmt(r.quote_total)}${c} — الفرق: ${fmt(d)}${c}` + (d.abs().lt("0.005") ? " (مطابق)" : ""));
    }
    if ("fx" in r) {
      const x = r.fx, u = ` ${unit(x.to)}`;
      L.push(`بالعملة الثانية (${(CURRENCIES[x.to] || [x.to])[0]})، بسعر صرف أدخله المستخدم: ${fxLabel(q)}`);
      L.push(`  إجمالي التكلفة: ${fmt(x.total)}${u} — تكلفة النسخة: ${fmt(x.per_copy)}${u}`);
      if ("price" in x) L.push(`  سعر البيع: ${fmt(x.price)}${u} — الربح الكلي: ${fmt(x.profit)}${u}`);
    }
    return L.join("\n");
  }

  SN.cost = { D, BASES, CURRENCIES, unit, num, numText, pyStr, pyMul, fmt, calculate, convert, fxLabel, reportText };
})(globalThis.SN = globalThis.SN || {});
