/* ZHUR — service worker лендинга.
   Кэширует оболочку сайта. Папка /demo/ намеренно не кэшируется:
   у неё собственный service worker и тяжёлые ассеты. */

const CACHE = "zhur-site-v1";
const SHELL = [
  "./",
  "./index.html",
  "./site.css",
  "./site.js",
  "./pwa.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/maskable-512.png",
  "./icons/apple-touch-icon.png",
  "./img/app-dashboard.webp",
  "./img/app-kiosk.webp",
  "./img/app-mobile.webp",
  "./img/app-reports.webp",
  "./img/app-ai.webp",
  "./img/app-camera.webp",
  "./img/app-employees.webp",
  "./img/app-schedule.webp",
  "./img/app-login.webp",
  "./img/app-mobile-stats.webp"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Демо живёт отдельно: не перехватываем его запросы.
  if (url.pathname.includes("/demo/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => {
              cache.put(request, copy);
              cache.put("./index.html", response.clone());
            });
          }
          return response;
        })
        .catch(async () => {
          return (await caches.match(request))
            || (await caches.match("./index.html"))
            || (await caches.match("./"))
            || new Response("ZHUR: нет сети, а страница ещё не сохранена.", {
              status: 503,
              headers: { "Content-Type": "text/plain; charset=utf-8" }
            });
        })
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
