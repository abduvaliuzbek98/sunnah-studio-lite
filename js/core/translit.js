/* المحوّل السيريلي ⇄ اللاتيني — منقول حرفًا بحرف من core/translit.py في برنامج ويندوز.
   النص يُعامَل مصفوفةَ رموز (code points) كما يعامله بايثون، فالمواضع واحدة في النسختين. */
(function (SN) {
  "use strict";
  const OK = "\u02bb", TT = "\u02bc", SIMPLE_OK = "\u2018", SIMPLE_TT = "\u2019", SHY = "\u00ad";
  const VOW_C = new Set("аеёиоуўэюяыАЕЁИОУЎЭЮЯЫ");
  const BASE = { "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "ж": "j", "з": "z", "и": "i", "й": "y", "к": "k",
    "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f",
    "х": "x", "ъ": TT, "ы": "i", "ь": "", "э": "e", "қ": "q", "ҳ": "h" };
  const FIX = [["сентябр", 4, "a"], ["октябр", 3, "a"], ["бюджет", 1, "u"], ["парашют", 5, "u"],
    ["брошюра", 4, "u"], ["финляндия", 4, "a"], ["адъютант", 2, ""]];
  const ROM = /^[IVXLCDMХСМІ]+$/u, ROML = /[IVXLCDM]/u;
  const LOOK = { "Х": "X", "С": "C", "М": "M", "І": "I" };
  const CYR_RE = /[\u0400-\u04ff]/u;
  const CYR = new Set("абвгғдеёжзийкқлмнопрстуўфхҳчшщъыьэюяц");
  for (const c of [...CYR]) CYR.add(c.toUpperCase());

  const cps = (s) => Array.from(s);
  const lower = (c) => c.toLowerCase();
  const upper = (c) => c.toUpperCase();
  const isup = (c) => !!c && c !== lower(c) && c === upper(c);
  const isalpha = (c) => /^\p{L}$/u.test(c);
  const isWordChar = (c) => isalpha(c) || c === OK || c === TT || /^\p{M}$/u.test(c);
  const marks = (apostrophe) => apostrophe === "simple" ? [SIMPLE_TT, SIMPLE_OK] : [TT, OK];
  const pyIn = (ch, str) => str.includes(ch);          // «ch in str» في بايثون (سلسلة جزئية)

  // ---------------- سيريلي ← لاتيني ----------------
  function c2lWord(w, isNew, tut, tur) {
    const why = [];
    const ws = w.join("");
    if (ROM.test(ws) && ROML.test(ws)) return [w.map((c) => LOOK[c] || c), why];
    const low = lower(ws).split(SHY).join("");
    const fx = {};
    for (const [stem, k, v] of FIX) if (low.startsWith(stem) && !w.includes(SHY)) fx[k] = v;
    const out = [];
    for (let k = 0; k < w.length; k++) {
      const c = w[k], l = lower(c), up = isup(c);
      let P = k - 1; while (P >= 0 && w[P] === SHY) P--;
      let N = k + 1; while (N < w.length && w[N] === SHY) N++;
      const pv = P >= 0 ? w[P] : "", nx = N < w.length ? w[N] : "";
      const pl = lower(pv), nl = lower(nx);
      let r;
      if (k in fx) r = fx[k];
      else if (l === "е") r = (!pv || VOW_C.has(pv) || pyIn(pl, "ъь")) ? "ye" : "e";
      else if (l === "ё") r = "yo";
      else if (l === "ю") r = "yu";
      else if (l === "я") r = "ya";
      else if (l === "ц") r = (pv && VOW_C.has(pv)) ? "ts" : "s";
      else if (pyIn(l, "шщ") && l) r = isNew ? "ş" : "sh";
      else if (l === "ч") r = isNew ? "ç" : "ch";
      else if (l === "ў") r = isNew ? "ö" : "o" + tur;
      else if (l === "ғ") r = isNew ? "ğ" : "g" + tur;
      else if (l === "ъ") r = nl === "е" ? "" : tut;
      else if (l === "ь") r = nl === "о" ? "y" : "";
      else if (l === "ҳ") r = (pl === "с" && !isNew) ? tut + "h" : "h";
      else if (Object.hasOwn(BASE, l)) r = BASE[l];
      else {
        r = c;
        if (CYR_RE.test(c) && c !== SHY) why.push(`حرف غير أوزبكي «${c}»`);
      }
      if (up && r && r !== c) {
        const caps = nx ? isup(nx) : (pv ? isup(pv) : false);
        const rc = cps(r);
        if (caps) r = upper(r);
        else if (rc[0] === tut) r = rc[0] + upper(rc.slice(1).join(""));
        else r = upper(rc[0]) + rc.slice(1).join("");
      }
      out.push(r);
    }
    if (/[ыщ]/u.test(low)) why.push("كلمة روسية (ы أو щ)");
    if (low.includes("ц")) why.push("حرف ц");
    if (/ь[ео]/u.test(low) || /ъ[еёюя]/u.test(low)) why.push("ь أو ъ قبل حرف لين");
    if (/[жшчщ][юяё]/u.test(low)) why.push("ю/я/ё بعد ж ш ч щ");
    if (/[a-z]/iu.test(ws)) why.push("حروف لاتينية داخل كلمة كيريلية");
    return [out, why];
  }

  function* words(t) {
    let i = 0; const n = t.length;
    while (i < n) {
      if (!isWordChar(t[i])) { i++; continue; }
      let e = i;
      while (e < n && (isWordChar(t[e]) || t[e] === SHY)) e++;
      yield [i, e];
      i = e;
    }
  }

  function c2lSegments(t, alphabet = "old", apostrophe = "proper", report = null, skip = null) {
    const isNew = alphabet === "new";
    const [tut, tur] = marks(apostrophe);
    const out = t.map((ch, i) => [i, i + 1, ch]);
    for (const [a, e] of words(t)) {
      const w = t.slice(a, e);
      if (!CYR_RE.test(w.join(""))) continue;
      const [res, why] = c2lWord(w, isNew, tut, tur);
      res.forEach((r, k) => { out[a + k] = [a + k, a + k + 1, r]; });
      if (report && why.length && !(skip && skip[a])) note(report, w.join(""), res.join(""), why);
    }
    return out;
  }

  // ---------------- لاتيني ← سيريلي ----------------
  const APOS = "'\u2018\u2019\u02bb\u02bc`";
  const OKSET = "'\u2018\u02bb`";
  const L2C1 = { "a": "а", "b": "б", "d": "д", "e": "е", "f": "ф", "g": "г", "h": "ҳ", "i": "и", "j": "ж", "k": "к",
    "l": "л", "m": "м", "n": "н", "o": "о", "p": "п", "q": "қ", "r": "р", "s": "с", "t": "т", "u": "у",
    "v": "в", "x": "х", "y": "й", "z": "з", "c": "с" };
  const NEW1 = { "ş": "ш", "ç": "ч", "ö": "ў", "ğ": "ғ" };
  const LAT_EXTRA = new Set("şçöğŞÇÖĞ");
  const isascii = (c) => c.codePointAt(0) < 128;
  const lat = (c) => (isascii(c) && isalpha(c)) || LAT_EXTRA.has(c);

  function wordUpper(t, i) {
    let a = i; while (a > 0 && isalpha(t[a - 1])) a--;
    let b = i; while (b < t.length && isalpha(t[b])) b++;
    const letters = t.slice(a, b).filter(isalpha);
    return letters.length > 1 && letters.every(isup);
  }

  function l2cSegments(t, alphabet = "old", report = null, skip = null) {
    const isNew = alphabet === "new";
    const segs = []; let i = 0; const n = t.length;
    while (i < n) {
      const ch = t[i], low = lower(ch), nx = i + 1 < n ? lower(t[i + 1]) : "";
      const nx2 = i + 2 < n ? t[i + 2] : "";
      const up = isup(ch), allup = wordUpper(t, i);
      const put = (k, cyr) => { segs.push([i, i + k, up ? upper(cyr) : cyr]); i += k; };
      if (!isNew && low === "s" && nx && pyIn(nx, APOS) && lower(nx2) === "h") {
        segs.push([i, i + 3, (up ? "С" : "с") + (allup ? "Ҳ" : "ҳ")]); i += 3; continue;
      }
      if (Object.hasOwn(NEW1, low)) { put(1, NEW1[low]); continue; }
      if (!isNew && pyIn(low, "og") && low && nx && pyIn(nx, OKSET)) { put(2, low === "o" ? "ў" : "ғ"); continue; }
      if (!isNew && low === "s" && nx === "h") { put(2, "ш"); continue; }
      if (!isNew && low === "c" && nx === "h") { put(2, "ч"); continue; }
      if (low === "y" && nx === "o" && nx2 && pyIn(nx2, OKSET) && !isNew) { put(1, "й"); continue; }
      if (low === "y" && nx && pyIn(nx, "oua")) { put(2, { o: "ё", u: "ю", a: "я" }[nx]); continue; }
      if (low === "y" && nx === "e") { put(2, "е"); continue; }
      if (pyIn(ch, APOS) && i && (lat(t[i - 1]) || (pyIn(t[i - 1], APOS) && i > 1 && lat(t[i - 2])))) {
        segs.push([i, i + 1, allup ? "Ъ" : "ъ"]); i += 1; continue;
      }
      if (low === "e") {
        const start = i === 0 || !isalpha(t[i - 1]);
        const prevVowel = i && pyIn(lower(t[i - 1]), "aeiouö");
        put(1, (start || prevVowel) ? "э" : "е"); continue;
      }
      if (Object.hasOwn(L2C1, low) && isascii(ch)) { put(1, L2C1[low]); continue; }
      segs.push([i, i + 1, ch]); i += 1;
    }
    if (report) l2cReview(t, segs, report, skip);
    return segs;
  }

  const L2C_FLAGS = [
    [/ts/iu, "ts: قد تكون ц أو тс"],
    [/(?<=[bcdfghjklmnpqrstvxz])y[aeou]/iu, "قد تحتاج ь أو ъ (كلمة دخيلة)"],
    [/siya$|sion$|siyon$/iu, "قد تكون ц (كلمة دخيلة: -ция)"],
    [/^(sentabr|oktabr|byudjet|parashut|broshura|finlandiya)/iu, "جذع رسمه الكيريلي يخالف اللاتيني"],
  ];

  function l2cReview(t, segs, report, skip) {
    for (const [a, e] of words(t)) {
      const w = t.slice(a, e);
      if (!w.some(lat) || (skip && skip[a])) continue;
      const ws = w.join("");
      const why = L2C_FLAGS.filter(([rx]) => rx.test(ws)).map(([, m]) => m);
      if (why.length) note(report, ws, segs.filter((s) => a <= s[0] && s[0] < e).map((s) => s[2]).join(""), why);
    }
  }

  function note(report, src, dst, why) {
    const key = lower(src).split(SHY).join("");
    const e = report.get(key);
    if (!e) report.set(key, { src, dst, why: [...why], n: 1 });
    else e.n += 1;
  }

  // ---------------- المعجم ----------------
  function oldToNew(latin) {
    let s = latin;
    for (const [a, b] of [[`O${OK}`, "Ö"], [`o${OK}`, "ö"], [`G${OK}`, "Ğ"], [`g${OK}`, "ğ"],
      ["O'", "Ö"], ["o'", "ö"], ["G'", "Ğ"], ["g'", "ğ"]]) s = s.split(a).join(b);
    s = s.replace(/sh/giu, (m) => isup(m[0]) ? "Ş" : "ş");
    s = s.replace(/ch/giu, (m) => isup(m[0]) ? "Ç" : "ç");
    s = s.replace(/(s)[\u02bc'’](h)/giu, "$1$2");
    return s;
  }

  function parseGlossary(text) {
    const g = [];
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim() || line.startsWith("#")) continue;
      const parts = line.split("\t");
      if (parts.length >= 2 && parts[0].trim() && parts[1].trim()) {
        const cyr = parts[0].trim(), latin = parts[1].trim();
        const nw = parts.length > 2 && parts[2].trim() ? parts[2].trim() : oldToNew(latin);
        g.push([cyr, latin, nw]);
      }
    }
    return g;
  }

  function glossaryText(entries) {
    const lines = ["# سيريلي\tلاتيني\t[لاتيني بالأبجدية الجديدة إن خالف الاشتقاق الآلي] — معجم الدار الثابت"];
    const seen = new Set();
    for (const [c0, l0, n0] of entries) {
      const cyr = (c0 || "").trim(), latin = (l0 || "").trim();
      if (!cyr || !latin || seen.has(lower(cyr))) continue;
      seen.add(lower(cyr));
      const nw = (n0 || "").trim();
      lines.push(`${cyr}\t${latin}` + (nw && nw !== oldToNew(latin) ? `\t${nw}` : ""));
    }
    return lines.join("\n") + "\n";
  }

  function matchCase(found, dst) {
    const f = cps(found), d = cps(dst);
    const letters = f.filter(isalpha);
    if (letters.length > 1 && letters.every(isup)) return upper(dst);
    if (f.length && isup(f[0]) && d.length && d[0] !== OK && d[0] !== SIMPLE_OK) return upper(d[0]) + d.slice(1).join("");
    return dst;
  }

  const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&");
  const APOS_CLASS = "[" + reEsc(APOS) + "]";
  function pattern(src) {
    const p = cps(src).map((c) => (c === OK || c === TT) ? APOS_CLASS : reEsc(c)).join("");
    return new RegExp("(?<![\\p{L}\\p{N}_])" + p + "(?![\\p{L}\\p{N}_])", "giu");
  }

  // موضع كل وحدة UTF-16 ← رقم الرمز
  function unitIndex(t) {
    const idx = []; let k = 0;
    t.forEach((c, i) => { for (let j = 0; j < c.length; j++) idx[k++] = i; });
    idx[k] = t.length;
    return idx;
  }

  function segments(text, direction, glossary = [], alphabet = "old", apostrophe = "proper", report = null) {
    const t = Array.isArray(text) ? text : cps(text);
    const [tut, tur] = marks(apostrophe);
    const pairs = [];
    for (const entry of glossary) {
      const cyr = entry[0], latin0 = entry[1];
      const nw = entry.length > 2 ? entry[2] : oldToNew(latin0);
      let latin = alphabet === "new" ? nw : latin0;
      if (apostrophe === "simple") latin = latin.split(OK).join(tur).split(TT).join(tut);
      pairs.push(direction === "c2l" ? [cyr, latin] : [latin, cyr]);
    }
    pairs.sort((a, b) => cps(b[0]).length - cps(a[0]).length);
    const taken = new Array(t.length).fill(false);
    const spans = [];
    if (pairs.length) {
      const str = t.join(""), ui = unitIndex(t);
      for (const [src, dst] of pairs) {
        if (!src) continue;
        for (const m of str.matchAll(pattern(src))) {
          if (m[0] === "") continue;
          const s = ui[m.index], e = ui[m.index + m[0].length];
          if (taken.slice(s, e).some(Boolean)) continue;
          for (let k = s; k < e; k++) taken[k] = true;
          spans.push([s, e, matchCase(m[0], dst)]);
        }
      }
    }
    const base = direction === "c2l" ? c2lSegments(t, alphabet, apostrophe, report, taken)
      : l2cSegments(t, alphabet, report, taken);
    const fixed = [];
    for (const [a0, b0, v0] of spans) {
      const v = cps(v0);
      const segs = base.filter((s) => a0 <= s[0] && s[0] < b0);
      const lens = segs.map((s) => cps(s[2]).length);
      const tot = lens.reduce((x, y) => x + y, 0) || 1;
      let acc = 0;
      segs.forEach((s, j) => {
        const ln = lens[j];
        const a = Math.floor(acc * v.length / tot), b = Math.floor((acc + ln) * v.length / tot);
        acc += ln;
        fixed.push([s[0], s[1], v.slice(a, b).join("")]);
      });
      if (segs.length) {
        const last = fixed[fixed.length - 1];
        fixed[fixed.length - 1] = [last[0], last[1], last[2] + v.slice(Math.floor(acc * v.length / tot)).join("")];
      }
    }
    const out = base.filter((s) => !taken.slice(s[0], s[1]).some(Boolean)).concat(fixed);
    out.sort((x, y) => x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0));
    return out;
  }

  function convert(text, direction, glossary = [], alphabet = "old", apostrophe = "proper", report = null) {
    return segments(text, direction, glossary, alphabet, apostrophe, report).map((s) => s[2]).join("");
  }

  function remainingCyrillic(text) {
    let n = 0; for (const c of text) if (CYR.has(c)) n++;
    return n;
  }

  const anyConvertible = (s) => { for (const c of s) if (CYR.has(c) || lat(c)) return true; return false; };

  SN.translit = { OK, TT, SHY, segments, convert, oldToNew, parseGlossary, glossaryText, remainingCyrillic,
    anyConvertible, cps };
})(globalThis.SN = globalThis.SN || {});
