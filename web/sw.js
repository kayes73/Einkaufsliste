// Einfacher Service Worker: App-Dateien offline verfügbar machen.
// Die Listendaten selbst cached Firestore (persistentLocalCache).
<<<<<<< HEAD
const CACHE = "einkauf-v9";
=======
const CACHE = "einkauf-v9";
>>>>>>> parent of c523250 (Revert "Artikel aus Prospekten teilen: Share-Target für Android, ?add= für iPhone-Kurzbefehle")
const FILES = ["./", "index.html", "style.css", "js/app.js", "js/parse.js", "js/firebase-config.js", "js/stores.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

// Netzwerk zuerst (damit Updates sofort ankommen), Cache als Rückfall bei Offline.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
