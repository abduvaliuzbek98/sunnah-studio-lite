/* مُدرِج الآيات — منقول من core/quran.py. النص من ملف مصحف المجمع كما هو (data/quran.js المولَّد منه)، لا يُكتب باليد. */
(function (SN) {
  "use strict";
  const DIAC = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640]/gu;
  const AR = "٠١٢٣٤٥٦٧٨٩";
  const arDigits = (s) => String(s).replace(/[0-9]/g, (d) => AR[+d]);
  const IN = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };
  const inDigits = (s) => s.replace(/[٠-٩۰-۹]/g, (d) => IN[d]);

  function norm(s) {
    s = s.replace(DIAC, "");
    s = s.replace(/[إأآٱا]/gu, "ا");
    s = s.split("ى").join("ي").split("ة").join("ه").split("ؤ").join("و").split("ئ").join("ي");
    s = s.replace(/[^\u0621-\u064A ]/gu, " ");
    return s.replace(/\s+/gu, " ").trim();
  }

  class Quran {
    constructor(data) {
      data = data || globalThis.SN_QURAN;
      this.rows = data.ayat.map(([sora, aya, text, emlaey]) => ({ sora, aya_no: aya, aya_text: text, aya_text_emlaey: emlaey }));
      this.byKey = new Map(this.rows.map((r) => [r.sora * 1000 + r.aya_no, r]));
      this.suras = {};
      data.names.forEach((n, i) => { this.suras[i + 1] = { name: n.replace(DIAC, ""), count: 0 }; });
      for (const r of this.rows) this.suras[r.sora].count = Math.max(this.suras[r.sora].count, r.aya_no);
      this.idx = this.rows.map((r) => [norm(r.aya_text_emlaey), r]);
      this.normNames = Object.entries(this.suras).map(([k, v]) => [+k, norm(v.name)]);
    }
    suraName(s) { return this.suras[s].name; }
    findSura(name) {
      const n = norm(name).replace("سوره ", "");
      for (const [k, v] of this.normNames) if (v === n) return k;
      return null;
    }
    ayat(sura, a, b) {
      b = b || a;
      if (!this.suras[sura]) throw new Error("رقم السورة من 1 إلى 114");
      const mx = this.suras[sura].count;
      if (!(1 <= a && a <= b && b <= mx)) throw new Error(`سورة ${this.suraName(sura)} آياتها 1–${mx}`);
      const out = [];
      for (let k = a; k <= b; k++) out.push(this.byKey.get(sura * 1000 + k));
      return out;
    }
    search(text, limit = 30) {
      const q = norm(text);
      if (!q) return [];
      const out = [];
      for (const [n, r] of this.idx) { if (n.includes(q)) { out.push(r); if (out.length >= limit) break; } }
      return out;
    }
    static body(r, withNumber = true) {
      let t = r.aya_text;
      if (!withNumber) t = t.replace(/\u00a0?[\u0660-\u0669]+$/u, "");
      return t;
    }
    reference(sura, a, b) {
      const nums = (!b || b === a) ? arDigits(a) : `${arDigits(a)}-${arDigits(b)}`;
      return `[${this.suraName(sura)}: ${nums}]`;
    }
    quote(sura, a, b, withNumbers = true) {
      const rows = this.ayat(sura, a, b);
      return [rows.map((r) => Quran.body(r, withNumbers)).join(" "), this.reference(sura, a, b)];
    }
    static parseRef(s) {
      s = inDigits(s);
      const m = /^\s*([0-9]{1,3})\s*[:：/ ]\s*([0-9]{1,3})(?:\s*[-–]\s*([0-9]{1,3}))?\s*$/u.exec(s);
      if (m) return [+m[1], +m[2], m[3] ? +m[3] : null];
      return null;
    }
    resolve(s) {
      const r = Quran.parseRef(s);
      if (r) return r;
      const t = inDigits(s).trim();
      const m = /^(.*?)[\s:：،,]*([0-9]{1,3})(?:\s*[-–]\s*([0-9]{1,3}))?\s*$/u.exec(t);
      let [name, a, b] = m ? [m[1], +m[2], m[3] ? +m[3] : null] : [t, null, null];
      name = name.replace(/^\s*سور[ةه]\s+/u, "").replace(/^[ :،,]+|[ :،,]+$/gu, "");
      let k = name ? this.findSura(name) : null;
      if (k === null && name && !name.startsWith("ال")) k = this.findSura("ال" + name);
      if (k === null) return null;
      if (a === null) return [k, 1, this.suras[k].count];
      return [k, a, b];
    }
  }

  SN.quran = { Quran, norm, arDigits, HAFS_FAMILY: "KFGQPC HAFS Uthmanic Script" };
})(globalThis.SN = globalThis.SN || {});
