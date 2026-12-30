/* رمز QR — المضمون والهندسة منقولان من core/qr.py. الرمز ثابت: ما يُكتب فيه هو الرابط نفسه بلا موقع وسيط.
   المرمِّز: qrcode-generator (MIT، Kazuhiko Arase) بوضع البايتات UTF-8. */
(function (SN) {
  "use strict";
  const QUIET = 4, SMALL = 0.4, TINY = 0.25, CONTRAST = 3.0, WEAK = 4.5, PITCH = 1.45, BEND = 0.5522847;
  const MODULES = { square: "مربعات", round: "مستديرة متصلة", dot: "نقاط" };
  const EYES = { square: "مربعة", round: "مستديرة الأركان", circle: "دائرية" };
  const DIG = { "٠": "0", "١": "1", "٢": "2", "٣": "3", "٤": "4", "٥": "5", "٦": "6", "٧": "7", "٨": "8", "٩": "9",
    "۰": "0", "۱": "1", "۲": "2", "۳": "3", "۴": "4", "۵": "5", "۶": "6", "۷": "7", "۸": "8", "۹": "9" };
  // quote(s, safe="") في بايثون
  const quoteAll = (s) => Array.from(new TextEncoder().encode(s)).map((b) => {
    const c = String.fromCharCode(b);
    return /[A-Za-z0-9_.~-]/.test(c) ? c : "%" + b.toString(16).toUpperCase().padStart(2, "0");
  }).join("");

  // ---------- المضمون ----------
  // quote(s, safe) في بايثون
  const quote = (s, safe) => Array.from(new TextEncoder().encode(s)).map((b) => {
    const c = String.fromCharCode(b);
    return (/[A-Za-z0-9_.~-]/.test(c) || (b < 128 && safe.includes(c))) ? c : "%" + b.toString(16).toUpperCase().padStart(2, "0");
  }).join("");
  // الرابط كما كُتب؛ ما لا بروتوكول له يُزاد قبله https://، وغير اللاتيني يُرمَّز كما في urlsplit/quote ببايثون
  function link(url) {
    let u = url.trim();
    if (!u) throw new Error("اكتب الرابط");
    if (/\s/.test(u)) throw new Error("في الرابط مسافة");
    if (!/^[A-Za-z][A-Za-z0-9+.-]*:/.test(u) || /^[^/:]+\.[^/:]+:\d/.test(u)) u = "https://" + u;
    const m = /^([A-Za-z][A-Za-z0-9+.-]*):(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/s.exec(u);
    const scheme = m[1].toLowerCase();
    if (scheme !== "http" && scheme !== "https") return u;
    const netloc = m[2] || "";
    const hostport = netloc.slice(netloc.lastIndexOf("@") + 1);
    const host = hostport.replace(/:[0-9]*$/, "").toLowerCase();
    const port = (/:([0-9]+)$/.exec(hostport) || [])[1];
    if (!host.replace(/^\.+|\.+$/g, "").includes(".") || host.includes("..")) throw new Error("ليس رابطًا صحيحًا: اسم الموقع ناقص");
    if (/^[\x00-\x7f]*$/.test(u)) return u;
    let name;
    try { name = new URL("http://" + host + "/").hostname; } catch (e) { throw new Error("اسم الموقع في الرابط غير صحيح"); }
    const net = netloc.includes(host) ? netloc.split(host).join(name) : name + (port ? ":" + port : "");
    const safe = "%/:=&?~#+!$,;'@()*[]";
    const path = quote(m[3] || "", safe), query = quote(m[4] || "", safe), frag = quote(m[5] || "", safe);
    return `${scheme}://${net}${path}${query ? "?" + query : ""}${frag ? "#" + frag : ""}`;
  }
  function phone(number) {
    const s = number.trim().replace(/[٠-٩۰-۹]/g, (c) => DIG[c]);
    let d = s.replace(/[\s().\-\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
    d = d.startsWith("+") ? d.slice(1) : d.startsWith("00") ? d.slice(2) : d;
    if (!/^[0-9]+$/.test(d) || d.startsWith("0") || d.length < 8 || d.length > 15) throw new Error("اكتب الرقم كاملًا برمز الدولة، مثل ‎+998…");
    return d;
  }
  const whatsapp = (number, message = "") => `https://wa.me/${phone(number)}` + (message.trim() ? `?text=${quoteAll(message.trim())}` : "");
  function telegram(name) {
    const s = name.trim().replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//, "").replace(/^@+/, "");
    if (!/^[A-Za-z0-9_+\-/?=&]{3,}$/.test(s)) throw new Error("اكتب اسم القناة أو الحساب كما في تيليجرام، مثل ‎@name");
    return "https://t.me/" + s;
  }
  function email(address, subject = "", body = "") {
    const a = address.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(a)) throw new Error("عنوان البريد غير صحيح");
    const q = [["subject", subject], ["body", body]].filter(([, v]) => v.trim()).map(([k, v]) => `${k}=${quoteAll(v.trim())}`);
    return "mailto:" + a + (q.length ? "?" + q.join("&") : "");
  }
  function wifi(name, password = "", kind = "WPA", hidden = false) {
    if (!name.trim()) throw new Error("اكتب اسم الشبكة");
    const esc = (s) => s.replace(/([\\;,:"])/g, "\\$1");
    kind = password ? kind : "nopass";
    return `WIFI:T:${kind};S:${esc(name)};` + (password ? `P:${esc(password)};` : "") + (hidden ? "H:true;" : "") + ";";
  }
  function contact(name, org = "", tel = "", mail = "", url = "", address = "") {
    if (!name.trim()) throw new Error("اكتب الاسم");
    const esc = (s) => s.trim().replace(/([\\;,])/g, "\\$1").split("\r").join("").split("\n").join("\\n");
    const out = ["BEGIN:VCARD", "VERSION:3.0", `N:;${esc(name)};;;`, `FN:${esc(name)}`];
    if (org.trim()) out.push("ORG:" + esc(org));
    if (tel.trim()) out.push("TEL;TYPE=CELL:+" + phone(tel));
    if (mail.trim()) out.push("EMAIL:" + email(mail).slice(7));
    if (url.trim()) out.push("URL:" + link(url));
    if (address.trim()) out.push(`ADR:;;${esc(address)};;;;`);
    return out.concat(["END:VCARD"]).join("\n");
  }
  function plain(text) { if (!text.trim()) throw new Error("اكتب النص"); return text.trim(); }

  // ---------- الألوان ----------
  function rgb(c) {
    const m = /^#?([0-9a-fA-F]{6})$/.exec(c.trim());
    if (!m) throw new Error(`اللون «${c}» غير صحيح: يُكتب مثل ‎#1a5c3a`);
    return [0, 2, 4].map((i) => parseInt(m[1].substr(i, 2), 16) / 255);
  }
  function light(c) {
    const f = (v) => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    const [r, g, b] = rgb(c).map(f);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(dark, back) {
    const a = light(dark), b = light(back || "#ffffff");
    return b >= a ? (b + 0.05) / (a + 0.05) : -(a + 0.05) / (b + 0.05);
  }

  // ---------- المصفوفة ----------
  const LEVELS = ["L", "M", "Q", "H"];
  function matrix(text, level = "M") {
    const qrcode = globalThis.qrcode;
    qrcode.stringToBytes = qrcode.stringToBytesFuncs["UTF-8"];
    const tryMake = (type, lev) => { const q = qrcode(type, lev); q.addData(text, "Byte"); q.make(); return q; };
    let q;
    try { q = tryMake(0, level); } catch (e) { throw new Error("النص أطول مما يسعه الرمز: اختصره، أو ضعه في صفحة واكتب رابطها"); }
    const n = q.getModuleCount(), version = (n - 17) / 4;
    let lev = level;
    for (const up of LEVELS.slice(LEVELS.indexOf(level) + 1)) {       // كـ boost_error في segno: أعلى تصحيح يسعه الإصدار نفسه
      try { q = tryMake(version, up); lev = up; } catch (e) { break; }
    }
    const rows = [];
    for (let r = 0; r < n; r++) { const row = []; for (let c = 0; c < n; c++) row.push(q.isDark(r, c)); rows.push(row); }
    return [rows, version, lev];
  }

  // ---------- الهندسة (بوحدة المربع) ----------
  const sg = (v) => (v > 0) - (v < 0);
  const dir = (a, b) => [sg(b[0] - a[0]), sg(b[1] - a[1])];
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  const key = (p) => p[0] + "," + p[1];

  function outlines(on, rounded = false) {
    const n = on.length;
    const dark = (x, y) => x >= 0 && x < n && y >= 0 && y < n && on[y][x];
    const go = new Map();
    const push = (a, b) => { const k = key(a); if (!go.has(k)) go.set(k, { p: a, list: [] }); go.get(k).list.push(b); };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (on[y][x]) {
      if (!dark(x, y - 1)) push([x, y], [x + 1, y]);
      if (!dark(x + 1, y)) push([x + 1, y], [x + 1, y + 1]);
      if (!dark(x, y + 1)) push([x + 1, y + 1], [x, y + 1]);
      if (!dark(x - 1, y)) push([x, y + 1], [x, y]);
    }
    const paths = [];
    while (go.size) {
      const start = go.values().next().value.p;
      let a = start, d = null;
      const pts = [];
      while (go.has(key(a))) {
        const ent = go.get(key(a)), nxt = ent.list;
        const turn = d ? [a[0] - d[1], a[1] + d[0]] : null;
        let bi = turn ? nxt.findIndex((q) => same(q, turn)) : -1;
        if (bi < 0) bi = 0;
        const b = nxt[bi];
        nxt.splice(bi, 1);
        if (!nxt.length) go.delete(key(a));
        const nd = [b[0] - a[0], b[1] - a[1]];
        if (!d || !same(nd, d)) pts.push(a);
        a = b; d = nd;
        if (same(a, start)) {
          const t = [a[0] - d[1], a[1] + d[0]];
          if (!go.has(key(a)) || !go.get(key(a)).list.some((q) => same(q, t))) break;
        }
      }
      if (pts.length > 2 && same(dir(pts[pts.length - 1], pts[0]), dir(pts[0], pts[1]))) pts.shift();
      paths.push(ring(pts, rounded ? 0.5 : 0));
    }
    return paths;
  }

  function ring(pts, r, concave = false) {
    const out = [], n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], u = dir(pts[(i - 1 + n) % n], p), v = dir(p, pts[(i + 1) % n]);
      if (r && (concave || (v[0] === -u[1] && v[1] === u[0]))) {
        const a = [p[0] - u[0] * r, p[1] - u[1] * r], b = [p[0] + v[0] * r, p[1] + v[1] * r], q = r * (1 - BEND);
        out.push(["L", ...a]);
        out.push(["C", p[0] - u[0] * q, p[1] - u[1] * q, p[0] + v[0] * q, p[1] + v[1] * q, ...b]);
      } else out.push(["L", ...p]);
    }
    return [["M", ...out[0].slice(-2)], ...out.slice(1), ["Z"]];
  }
  function box(x, y, w, h, r = 0) {
    r = Math.min(r, w / 2, h / 2);
    return ring([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], r);
  }
  function logoCells(n, pct) { const m = Math.max(3, pyRound(n * pct / 100)); return m % 2 ? m : m + 1; }
  const pyRound = (v) => { const f = Math.floor(v), d = v - f; return d > 0.5 ? f + 1 : d < 0.5 ? f : (f % 2 === 0 ? f : f + 1); };
  const move = (path, d) => path.map((q) => [q[0], ...q.slice(1).map((v) => v + d)]);

  const STYLE = { module: "square", eye: "square", color: "#000000", eye_color: "", back: "#ffffff", logo: null,
    logo_pct: 22, caption: "", font: "", points: 11, frame: false, size: 30, level: "M" };

  /* measure(line, points) ← عرض السطر بالنقاط بالخط المختار (من الواجهة)؛ بلا كتابة لا يلزم. */
  function scene(text, st0, measure = null) {
    const st = Object.assign({}, STYLE, st0);
    if (!MODULES[st.module] || !EYES[st.eye]) throw new Error("شكل غير معروف");
    if (!(st.size >= 10 && st.size <= 1000)) throw new Error("المقاس من 10 إلى 1000 ملم");
    const eyeColor = st.eye_color || st.color;
    for (const c of [st.color, eyeColor]) {
      const k = contrast(c, st.back);
      if (k < CONTRAST) throw new Error(k < 0 ? "لون الرمز أفتح من خلفيته: لا تقرؤه أكثر الهواتف" : "اللون قريب من لون الخلفية: لا يُقرأ الرمز");
    }
    const [on, version, level] = matrix(text, st.logo ? "H" : st.level);
    const n = on.length;
    const edge = QUIET + (st.frame ? 1.5 : 0);
    const w = n + 2 * edge, unit = st.size / w;
    if (unit < TINY) throw new Error(`المقاس صغير لهذا المحتوى: اجعله ${Math.floor(TINY * w) + 1} ملم فأكثر، أو اختصر المحتوى`);
    const corner = (x, y) => ((x < 7 || x >= n - 7) && y < 7) || (x < 7 && y >= n - 7);
    let logo = null;
    if (st.logo) {
      if (!(st.logo_pct >= 10 && st.logo_pct <= 28)) throw new Error("عرض الشعار من 10% إلى 28% من الرمز");
      const m = logoCells(n, st.logo_pct), a = Math.floor((n - m) / 2);
      logo = [edge + a + 0.5, edge + a + 0.5, m - 1];
      for (let y = a; y < a + m; y++) for (let x = a; x < a + m; x++) on[y][x] = false;
    }
    const body = on.map((row, y) => row.map((v, x) => v && !corner(x, y)));
    let shapes;
    if (st.module === "dot") {
      const r = 0.45; shapes = [];
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (body[y][x]) shapes.push(box(x + 0.5 - r, y + 0.5 - r, 2 * r, 2 * r, r));
    } else shapes = outlines(body, st.module === "round");
    const [ro, ri, rc] = { square: [0, 0, 0], round: [1, 0.5, 0.5], circle: [3.5, 2.5, 1.5] }[st.eye];
    const eyes = [];
    for (const [x, y] of [[0, 0], [n - 7, 0], [0, n - 7]]) eyes.push(box(x, y, 7, 7, ro), box(x + 1, y + 1, 5, 5, ri), box(x + 2, y + 2, 3, 3, rc));
    const paths = [[shapes.map((p) => move(p, edge)), st.color], [eyes.map((p) => move(p, edge)), eyeColor]];
    let lines = st.caption.trim().split(/\r?\n/).map((q) => q.trim()).filter(Boolean);
    let cap = null, h = w;
    if (lines.length) {
      if (!measure) throw new Error("اختر خط الكتابة");
      const k = unit * 72 / 25.4;
      lines = wrap(lines, (w - 3) * k, (t) => measure(t, st.points));
      const need = ((lines.length - 1) * PITCH + 1.55) * st.points / k;
      const top = w - (st.frame ? 2 : 1);
      h = Math.floor(top + need + (st.frame ? 1.5 : 0.5)) + 1;
      cap = [1.5, top, w - 3, need, lines];
    }
    if (st.frame) paths.push([[box(0.25, 0.25, w - 0.5, h - 0.5, 2), box(0.6, 0.6, w - 1.2, h - 1.2, 1.65)], st.color]);
    return { n, version, level, w, h, unit, paths, logo, caption: cap, style: st };
  }

  function wrap(lines, width, measure) {
    const fits = (t) => measure(t) <= width + 0.5;
    const out = [];
    for (const ln of lines) {
      let cur = "";
      for (const word of ln.split(/\s+/).filter(Boolean)) {
        if (cur && !fits(cur + " " + word)) { out.push(cur); cur = word; }
        else cur = (cur + " " + word).trim();
      }
      out.push(cur);
    }
    if (!out.every(fits)) throw new Error("في الكتابة كلمة أعرض من الرمز: صغّر الخط أو كبّر المقاس");
    return out;
  }

  function warnings(g) {
    const st = g.style, out = [];
    if (g.unit < SMALL) out.push(`المربع الصغير ${g.unit.toFixed(2)} ملم: صغير للطباعة. اجعل المقاس ${Math.floor(SMALL * g.w) + 1} ملم فأكثر`);
    const k = Math.min(contrast(st.color, st.back), contrast(st.eye_color || st.color, st.back));
    if (k < WEAK) out.push("التباين بين الرمز وخلفيته ضعيف");
    if (st.eye === "circle") out.push("الأركان الدائرية لا تقرؤها بعض القارئات: للمطبوع اختر المربعة أو المستديرة");
    if (!st.back) out.push("بلا خلفية: ضعه على سطح فاتح خالٍ، واترك حوله هامشه");
    return out;
  }

  // ---------- الإخراج ----------
  const num = (v) => v.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  const pathD = (paths) => paths.map((p) => p.map((q) => q[0] + q.slice(1).map(num).join(" ")).join("")).join("");
  const xesc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // logoData: صورة الشعار data URL (PNG) موضوعة على لون الخلفية؛ fontFamily: اسم خط الكتابة
  function svg(g, { logoData = null, fontFamily = "" } = {}) {
    const st = g.style;
    const out = [`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${(g.w * g.unit).toFixed(3)}mm" ` +
      `height="${(g.h * g.unit).toFixed(3)}mm" viewBox="0 0 ${num(g.w)} ${num(g.h)}">`];
    if (st.back) out.push(`<rect width="${num(g.w)}" height="${num(g.h)}" fill="${st.back}"/>`);
    for (const [paths, c] of g.paths) out.push(`<path fill="${c}" fill-rule="evenodd" d="${pathD(paths)}"/>`);
    if (g.logo) {
      const [x, y, m] = g.logo;
      if (!st.back) out.push(`<rect x="${num(x - .5)}" y="${num(y - .5)}" width="${num(m + 1)}" height="${num(m + 1)}" fill="#ffffff"/>`);
      if (logoData) out.push(`<image x="${num(x)}" y="${num(y)}" width="${num(m)}" height="${num(m)}" xlink:href="${logoData}"/>`);
    }
    if (g.caption) {
      const [x, y, w, , lines] = g.caption, k = g.unit * 72 / 25.4, ps = st.points / k;
      lines.forEach((ln, i) => out.push(`<text x="${num(x + w / 2)}" y="${num(y + (1.1 + i * PITCH) * ps)}" text-anchor="middle" ` +
        `font-family="${xesc(fontFamily)}" font-size="${num(ps)}" fill="${st.color}" direction="${/[\u0590-\u08ff]/.test(ln) ? "rtl" : "ltr"}">${xesc(ln)}</text>`));
    }
    return out.join("") + "</svg>";
  }

  // PDF للمطبعة بألوان CMYK (الأسود K وحده). الكتابة والشعار لا يدخلانه (يُنبَّه إليهما في الواجهة).
  function pdf(g) {
    const st = g.st || g.style, k = g.unit * 72 / 25.4, W = g.w * k, H = g.h * k;
    const ink = (c) => SN.pdf.cmyk(c).map((v) => +v.toPrecision(4)).join(" ") + " k";
    const s = [`q ${k.toFixed(8)} 0 0 ${(-k).toFixed(8)} 0 ${H.toFixed(6)} cm`];
    if (st.back) s.push(`${ink(st.back)} 0 0 ${g.w.toFixed(4)} ${g.h.toFixed(4)} re f`);
    for (const [paths, c] of g.paths) {
      s.push(ink(c));
      for (const p of paths) s.push(p.map((q) => q.slice(1).map((v) => v.toFixed(4)).join(" ") + " " + { M: "m", L: "l", C: "c", Z: "h" }[q[0]]).join(" "));
      s.push("f*");
    }
    if (g.logo && !st.back) { const [x, y, m] = g.logo; s.push(`${ink("#ffffff")} ${x - .5} ${y - .5} ${m + 1} ${m + 1} re f`); }
    s.push("Q");
    return SN.pdf.make([{ w: W, h: H, content: s.join("\n") }]);
  }

  // صورة: عدد بكسلات المربع صحيح. ctx من canvas، logoImg صورة محمَّلة، font اسم الخط. يرجع الدقة المسجَّلة
  function drawCanvas(canvas, g, { dpi = 600, logoImg = null, fontFamily = "" } = {}) {
    const st = g.style, px = Math.max(1, pyRound(g.unit * dpi / 25.4));
    canvas.width = Math.round(g.w * px); canvas.height = Math.round(g.h * px);
    const c = canvas.getContext("2d");
    c.clearRect(0, 0, canvas.width, canvas.height);
    c.save(); c.scale(px, px);
    if (st.back) { c.fillStyle = st.back; c.fillRect(0, 0, g.w, g.h); }
    for (const [paths, col] of g.paths) { c.fillStyle = col; c.fill(new Path2D(pathD(paths)), "evenodd"); }
    if (g.logo) {
      const [x, y, m] = g.logo;
      if (!st.back) { c.fillStyle = "#ffffff"; c.fillRect(x - .5, y - .5, m + 1, m + 1); }
      if (logoImg) c.drawImage(logoImg, x, y, m, m);
    }
    c.restore();
    if (g.caption) {
      const [x, y, w, , lines] = g.caption, k = g.unit * 72 / 25.4, ps = st.points / k * px;
      c.fillStyle = st.color; c.textAlign = "center"; c.textBaseline = "alphabetic";
      c.font = `${ps}px ${fontFamily ? `"${fontFamily}"` : "sans-serif"}`;
      lines.forEach((ln, i) => { c.direction = /[\u0590-\u08ff]/.test(ln) ? "rtl" : "ltr"; c.fillText(ln, (x + w / 2) * px, (y * px) + (1.1 + i * PITCH) * ps); });
    }
    return pyRound(px * 25.4 / g.unit);
  }

  // قائمة دروس: كل سطر الاسم ثم الرابط، أو الرابط وحده
  function parseList(text) {
    const out = [];
    text.replace(/^\ufeff/, "").split(/\r\n|\r|\n/).forEach((ln, i) => {
      const no = i + 1;
      if (!ln.trim()) return;
      let cells = ln.includes("\t") ? ln.split("\t") : splitCsv(ln, ln.includes(";") && !ln.includes(",") ? ";" : ",");
      cells = cells.map((c) => c.trim()).filter(Boolean);
      const at = cells.map((c, k) => /^(https?:\/\/|www\.)\S+$/i.test(c) ? k : -1).filter((k) => k >= 0);
      if (cells.length > 1 && at.length) {
        const before = cells.slice(0, at[0]);
        out.push([no, (before.length ? before : cells.slice(at[0] + 1)).join(" "), cells[at[0]]]);
        return;
      }
      const m = /((?:https?:\/\/|www\.)\S+)/i.exec(ln) || /(?:^|\s)((?:[\w-]+\.)+[a-z]{2,}(?:\/\S*)?)\s*$/i.exec(ln);
      if (m) {
        const s = m.index + m[0].indexOf(m[1]);
        out.push([no, (ln.slice(0, s) + ln.slice(s + m[1].length)).replace(/^[ \t,،;؛|:\-–—]+|[ \t,،;؛|:\-–—]+$/g, ""), m[1]]);
      } else out.push([no, ln.trim(), null]);
    });
    return out;
  }
  function splitCsv(line, sep) {
    const out = []; let cur = "", q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
      else if (ch === '"' && cur === "") q = true;
      else if (ch === sep) { out.push(cur); cur = ""; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  }
  function fileName(name, used) {
    let s = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, " ").replace(/\s+/g, " ").replace(/^[ .]+|[ .]+$/g, "").slice(0, 80) || "QR";
    if (/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(s)) s += "_";
    const base = s; let k = 2;
    while (used.has(s.toLowerCase())) { s = `${base} (${k})`; k++; }
    used.add(s.toLowerCase());
    return s;
  }

  SN.qr = { link, phone, whatsapp, telegram, email, wifi, contact, plain, rgb, contrast, matrix, outlines, box, scene,
    warnings, svg, pdf, drawCanvas, parseList, fileName, MODULES, EYES, STYLE, pathD };
})(globalThis.SN = globalThis.SN || {});
