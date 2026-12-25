const CACHE = "reportforge-v4";
const SHELL = ["./", "index.html", "styles.css", "app.js", "manifest.webmanifest",
  "lib/html2canvas.min.js", "lib/jspdf-loader.js",
  "lib/jspdf.p1.txt", "lib/jspdf.p2.txt", "lib/jspdf.p3.txt", "lib/jspdf.p4.txt",
  "logo.png", "icons/icon-192.png", "icons/icon-512.png", "icons/favicon-64.png"];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) =>
    Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.pathname.startsWith("/api/")) return; // AI always live
  e.respondWith(
    fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
      return res;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
