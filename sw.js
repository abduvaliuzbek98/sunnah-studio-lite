/* عامل الخدمة: يحفظ ملفات الموقع كلها في الجهاز، فيعمل بلا إنترنت بعد أول فتح. يُولَّد من tools/web/build.py */
const CACHE = "sn-lite-6db3ce7e284f";
const FILES = ["./", "css/app.css", "data/glossary.js", "data/glyphs.js", "data/quran.js", "fonts/LiberationSans.LICENSE.txt", "fonts/hafs.18.ttf", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-48.png", "icons/icon-512.png", "icons/icon-maskable-512.png", "icons/logo.png", "index.html", "js/app.js", "js/core/barcode.js", "js/core/cost.js", "js/core/docx.js", "js/core/orders.js", "js/core/pdf.js", "js/core/png.js", "js/core/qr.js", "js/core/quran.js", "js/core/spine.js", "js/core/translit.js", "js/core/zip.js", "js/ui/barcode.js", "js/ui/converter.js", "js/ui/cost.js", "js/ui/kit.js", "js/ui/orders.js", "js/ui/qr.js", "js/ui/quran.js", "js/ui/spine.js", "js/vendor/decimal.LICENCE.md", "js/vendor/decimal.js", "js/vendor/qrcode.js", "manifest.webmanifest"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((r) => r || fetch(e.request)));
});
