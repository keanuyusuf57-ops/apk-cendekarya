const CACHE = "cendekarya-v1";
const SHELL = ["/", "/login", "/offline.html", "/manifest.webmanifest", "/ikon.svg"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(SHELL).catch(() => undefined)),
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))),
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigasi halaman: coba jaringan, kalau gagal pakai cache / halaman offline.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const salin = res.clone();
          caches.open(CACHE).then((c) => c.put(req, salin));
          return res;
        })
        .catch(async () => (await caches.match(req)) ?? (await caches.match("/offline.html")) ?? Response.error()),
    );
    return;
  }

  // Aset statis: cache first.
  if (url.pathname.startsWith("/_next/static") || url.pathname.startsWith("/ikon") || url.pathname.endsWith(".svg")) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ??
          fetch(req).then((res) => {
            const salin = res.clone();
            caches.open(CACHE).then((c) => c.put(req, salin));
            return res;
          }),
      ),
    );
  }
});
