const CACHE_NAME = "caruhun-pwa-v3";
const PRECACHE_URLS = [
  "/admin",
  "/login",
  "/admin/bookings",
  "/admin/bookings/create",
  "/admin/departures",
  "/admin/arrivals",
  "/images/logo.png",
  "/manifest.json",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            fetch(url, { credentials: "same-origin" })
              .then((res) => (res.ok ? cache.put(url, res) : null))
              .catch(() => null)
          )
        )
      )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.pathname.startsWith("/api") || url.hostname.startsWith("api.")) return;

  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response && response.status === 200 && url.origin === self.location.origin) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(async () => {
        const cached = await caches.match(request, { ignoreSearch: true });
        if (cached) return cached;

        if (request.mode === "navigate") {
          const adminFallback = await caches.match("/admin", { ignoreSearch: true });
          if (adminFallback) return adminFallback;

          return new Response(
            `<!doctype html><html lang="id"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Caruhun Trans - Offline</title><style>body{font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0;background:#f8fafc;color:#0f172a;text-align:center;padding:24px}div{max-width:360px;background:#fff;padding:24px;border-radius:16px;border:1px solid #e2e8f0}button{margin-top:16px;padding:10px 18px;border:none;border-radius:10px;background:#d97706;color:#fff;font-weight:bold;cursor:pointer}</style></head><body><div><h3>Mode Offline</h3><p>Tidak ada koneksi internet dan halaman ini belum tersimpan di cache HP. Nyalakan data/WiFi lalu muat ulang.</p><button onclick="location.reload()">Coba Lagi</button></div></body></html>`,
            { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
          );
        }

        return new Response("", { status: 503, statusText: "Offline" });
      })
  );
});
