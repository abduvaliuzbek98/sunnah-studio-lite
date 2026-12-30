/* ملفات وورد: كتابة ملف الآيات (منقول من quran.write_docx)، وتحويل نص ملف وورد بالمحوّل (من translit.convert_docx).
   التحويل يغيّر نص عناصر w:t وحدها ويترك سائر الملف بايتًا بايتًا كما هو. */
(function (SN) {
  "use strict";
  const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const xesc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const unesc = (s) => s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos);/g, (m, e) =>
    e === "amp" ? "&" : e === "lt" ? "<" : e === "gt" ? ">" : e === "quot" ? '"' : e === "apos" ? "'"
      : String.fromCodePoint(e[1] === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)));

  function newGuid() {
    const b = new Uint8Array(16);
    (globalThis.crypto || require("crypto").webcrypto).getRandomValues(b);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();
    return `{${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}}`;
  }

  // تعمية ECMA-376 للخط المضمَّن (17.8.1): أول 32 بايتًا XOR بمفتاح المعرّف معكوسًا
  function obfuscate(data, guid) {
    const hex = guid.replace(/[{}-]/g, "");
    const key = []; for (let i = 0; i < 16; i++) key.push(parseInt(hex.substr(i * 2, 2), 16));
    key.reverse();
    const out = new Uint8Array(data);
    for (let i = 0; i < 32 && i < out.length; i++) out[i] ^= key[i % 16];
    return out;
  }

  function rpr(font, half, extra = "") {
    return `<w:rPr><w:rFonts w:ascii="${xesc(font)}" w:hAnsi="${xesc(font)}" w:cs="${xesc(font)}" w:eastAsia="${xesc(font)}"/>` +
      `<w:sz w:val="${half}"/><w:szCs w:val="${half}"/>${extra}<w:rtl/></w:rPr>`;
  }
  const run = (text, font, size) => `<w:r>${rpr(font, Math.round(size * 2))}<w:t xml:space="preserve">${xesc(text)}</w:t></w:r>`;

  /* items: [[نص الآية، التوثيق]]، refMode: footnote | inline. hafs: بايتات hafs.18.ttf إن ضُمِّن الخط. */
  function quranDocx(items, { fontQuran = "KFGQPC HAFS Uthmanic Script", fontRef = "Traditional Arabic", size = 16,
    refMode = "footnote", hafs = null, footnoteDigits = "decimal" } = {}) {
    const paras = [], notes = [];
    items.forEach(([text, ref]) => {
      let p = `<w:p><w:pPr><w:bidi/><w:jc w:val="center"/></w:pPr>` + run("﴿", fontRef, size) + run(text, fontQuran, size) + run("﴾", fontRef, size);
      if (refMode === "inline") p += run(" " + ref, fontRef, size - 4);
      else {
        const id = notes.length + 1, half = Math.round((size - 6) * 2), f = xesc(fontRef);
        notes.push(`<w:footnote w:id="${id}"><w:p><w:pPr><w:bidi/></w:pPr>` +
          `<w:r><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/><w:vertAlign w:val="superscript"/><w:rtl/></w:rPr><w:footnoteRef/></w:r>` +
          `<w:r><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/><w:sz w:val="${half}"/><w:szCs w:val="${half}"/><w:rtl/></w:rPr>` +
          `<w:t xml:space="preserve"> ${xesc(ref)}</w:t></w:r></w:p></w:footnote>`);
        p += `<w:r><w:rPr><w:rFonts w:ascii="${f}" w:hAnsi="${f}" w:cs="${f}"/><w:vertAlign w:val="superscript"/><w:rtl/></w:rPr>` +
          `<w:footnoteReference w:id="${id}"/></w:r>`;
      }
      paras.push(p + "</w:p>");
    });
    const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
    const doc = head + `<w:document xmlns:w="${W}" xmlns:r="${R}"><w:body>${paras.join("")}` +
      `<w:sectPr><w:footnotePr><w:numFmt w:val="${footnoteDigits}"/></w:footnotePr>` +
      `<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="708" w:footer="708" w:gutter="0"/>` +
      `<w:cols w:space="708"/><w:bidi/><w:docGrid w:linePitch="360"/></w:sectPr></w:body></w:document>`;
    const styles = head + `<w:styles xmlns:w="${W}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${xesc(fontRef)}" w:hAnsi="${xesc(fontRef)}" w:cs="${xesc(fontRef)}"/>` +
      `<w:lang w:val="ar-SA" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
      `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
      `<w:style w:type="character" w:default="1" w:styleId="DefaultParagraphFont"><w:name w:val="Default Paragraph Font"/><w:uiPriority w:val="1"/><w:semiHidden/></w:style></w:styles>`;
    const embed = !!(hafs && fontQuran === "KFGQPC HAFS Uthmanic Script");
    const guid = embed ? newGuid() : "";
    const settings = head + `<w:settings xmlns:w="${W}"><w:zoom w:percent="100"/>${embed ? "<w:embedTrueTypeFonts/>" : ""}<w:defaultTabStop w:val="720"/>` +
      (notes.length ? `<w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr>` : "") + `</w:settings>`;
    const fq = xesc(fontQuran);
    const fontTable = head + `<w:fonts xmlns:w="${W}" xmlns:r="${R}">` +
      `<w:font w:name="${fq}"><w:charset w:val="00"/><w:family w:val="auto"/><w:pitch w:val="variable"/>` +
      (embed ? `<w:embedRegular r:id="rIdF1" w:fontKey="${guid}"/>` : "") + `</w:font>` +
      `<w:font w:name="${xesc(fontRef)}"><w:charset w:val="00"/><w:family w:val="roman"/><w:pitch w:val="variable"/></w:font></w:fonts>`;
    const footnotes = head + `<w:footnotes xmlns:w="${W}">` +
      `<w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote>` +
      `<w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>` +
      notes.join("") + `</w:footnotes>`;
    const CT = "application/vnd.openxmlformats-officedocument.wordprocessingml.";
    const types = head + `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
      `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>` +
      (embed ? `<Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/>` : "") +
      `<Override PartName="/word/document.xml" ContentType="${CT}document.main+xml"/>` +
      `<Override PartName="/word/styles.xml" ContentType="${CT}styles+xml"/>` +
      `<Override PartName="/word/settings.xml" ContentType="${CT}settings+xml"/>` +
      `<Override PartName="/word/fontTable.xml" ContentType="${CT}fontTable+xml"/>` +
      `<Override PartName="/word/footnotes.xml" ContentType="${CT}footnotes+xml"/></Types>`;
    const rel = (id, type, target) => `<Relationship Id="${id}" Type="${R}/${type}" Target="${target}"/>`;
    const PR = "http://schemas.openxmlformats.org/package/2006/relationships";
    const files = [
      ["[Content_Types].xml", types],
      ["_rels/.rels", head + `<Relationships xmlns="${PR}">${rel("rId1", "officeDocument", "word/document.xml")}</Relationships>`],
      ["word/document.xml", doc],
      ["word/_rels/document.xml.rels", head + `<Relationships xmlns="${PR}">${rel("rId1", "styles", "styles.xml")}` +
        `${rel("rId2", "settings", "settings.xml")}${rel("rId3", "fontTable", "fontTable.xml")}${rel("rId4", "footnotes", "footnotes.xml")}</Relationships>`],
      ["word/styles.xml", styles], ["word/settings.xml", settings], ["word/fontTable.xml", fontTable], ["word/footnotes.xml", footnotes],
    ];
    if (embed) {
      files.push(["word/_rels/fontTable.xml.rels", head + `<Relationships xmlns="${PR}">${rel("rIdF1", "font", "fonts/font1.odttf")}</Relationships>`]);
      files.push(["word/fonts/font1.odttf", obfuscate(hafs, guid)]);
    }
    return SN.zip.write(files);
  }

  // ---------- تحويل ملف وورد بالمحوّل ----------
  const TEXT_PARTS = ["document.main", "header", "footer", "footnotes", "endnotes", "comments"];
  const OLD_FONTS = /panda|_uz\b|uzb|\buz\b|kudr|^aga|^fs_|hesham/i;
  const NO_OK_FONTS = /^(PT Serif|PT Sans|PT Sans Caption|Open Sans|Roboto|Roboto Slab|Futura PT|Golos Text|Playfair Display SC)$/i;

  function partTypes(files) {
    const ct = new TextDecoder().decode(files.get("[Content_Types].xml"));
    const out = [];
    for (const m of ct.matchAll(/<Override\b[^>]*>/g)) {
      const name = /PartName="([^"]+)"/.exec(m[0]), type = /ContentType="([^"]+)"/.exec(m[0]);
      if (name && type) out.push([name[1].replace(/^\//, ""), type[1]]);
    }
    return out;
  }

  function fontsIn(xml, set) {
    for (const m of xml.matchAll(/<w:rFonts\b[^>]*>/g))
      for (const a of m[0].matchAll(/w:(ascii|hAnsi|cs)="([^"]*)"/g)) set.add(unesc(a[2]));
  }

  /* يرجع {xml الجديد، عدد الفقرات}. كل فقرة تُحوَّل كاملة (نص عناصر w:t التي تخصها هي لا فقرة مربع نص بداخلها). */
  function convertXml(xml, conv) {
    const tok = /<w:p(?=[\s>\/])[^>]*?(\/?)>|<\/w:p>|<w:t(?=[\s>\/])([^>]*?)(\/?)>([^<]*)<\/w:t>|<w:t(?=[\s>\/])[^>]*\/>/g;
    const paras = [], stack = [], ts = [];
    let m;
    while ((m = tok.exec(xml))) {
      const s = m[0];
      if (s.startsWith("</w:p>")) stack.pop();
      else if (s.startsWith("<w:p")) { if (m[1] !== "/") { paras.push([]); stack.push(paras.length - 1); } }
      else if (m[4] !== undefined && s.startsWith("<w:t")) {
        const t = { start: m.index, end: m.index + s.length, attrs: m[2], text: unesc(m[4]), changed: false };
        ts.push(t);
        if (stack.length) paras[stack[stack.length - 1]].push(t);
      }
    }
    for (const nodes of paras) if (nodes.length) conv(nodes);
    let out = "", p = 0;
    for (const t of ts) {
      if (!t.changed) continue;
      const attrs = /xml:space=/.test(t.attrs) ? t.attrs : t.attrs + ' xml:space="preserve"';
      out += xml.slice(p, t.start) + `<w:t${attrs}>${xesc(t.text)}</w:t>`;
      p = t.end;
    }
    return { xml: out + xml.slice(p), paragraphs: paras.length };
  }

  async function convertDocx(bytes, direction, glossary = [], { alphabet = "old", apostrophe = "proper", progress = null } = {}) {
    const T = SN.translit;
    const files = await SN.zip.read(bytes);
    const report = new Map(), fonts = new Set();
    const dec = new TextDecoder(), enc = new TextEncoder();
    const types = partTypes(files);
    const parts = types.filter(([, t]) => TEXT_PARTS.some((k) => t.includes(k + "+xml"))).map(([n]) => n)
      .sort((a, b) => (b === "word/document.xml") - (a === "word/document.xml"));
    for (const [n, t] of types) if (t.endsWith("styles+xml") && files.has(n)) fontsIn(dec.decode(files.get(n)), fonts);
    let left = 0, done = 0;
    const conv = (nodes) => {
      const full = T.cps(nodes.map((n) => n.text).join(""));
      if (!T.anyConvertible(full.join(""))) return;
      const owner = []; const lens = nodes.map((n) => T.cps(n.text).length);
      lens.forEach((ln, k) => { for (let j = 0; j < ln; j++) owner.push(k); });
      const res = nodes.map(() => "");
      for (const [a, , o] of T.segments(full, direction, glossary, alphabet, apostrophe, report)) res[owner[a]] += o;
      nodes.forEach((n, k) => {
        if (res[k] !== n.text) { n.text = res[k]; n.changed = true; }
        if (direction === "c2l") left += T.remainingCyrillic(n.text);
      });
    };
    for (const name of parts) {
      if (!files.has(name)) continue;
      const xml = dec.decode(files.get(name));
      const r = convertXml(xml, conv);
      fontsIn(xml, fonts);
      files.set(name, enc.encode(r.xml));
      done++; if (progress) progress(Math.round(95 * done / parts.length));
    }
    const warnings = [];
    const old = [...fonts].filter((f) => OLD_FONTS.test(f)).sort();
    if (old.length) warnings.push("في الملف خطوط أوزبكية قديمة غير موحدة (" + old.join("، ") +
      "). قد تكون حروفها رموزًا غير قياسية فلا تتحول بصواب؛ افحص صفحة كُتبت بها.");
    const nob = [...fonts].filter((f) => NO_OK_FONTS.test(f)).sort();
    if (nob.length && direction === "c2l" && alphabet === "old" && apostrophe !== "simple")
      warnings.push("الخط " + nob.join("، ") + " لا يحوي العلامة ʻ؛ اختر «الفاصلة العادية ‘» في الخيارات.");
    if (left) warnings.push(`بقيت حروف كيريلية في ${left} موضعًا؛ راجعها في التقرير.`);
    return { bytes: SN.zip.write([...files.entries()]), report, fonts: [...fonts].sort(), warnings, left };
  }

  SN.docx = { quranDocx, convertDocx, convertXml, obfuscate };
})(globalThis.SN = globalThis.SN || {});
