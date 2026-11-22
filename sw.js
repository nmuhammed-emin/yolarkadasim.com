const CACHE_PREFIX = "yolarkadasim-";
const SHELL_CACHE = `${CACHE_PREFIX}shell-v1`;
const PAGE_CACHE = `${CACHE_PREFIX}pages-v1`;
const MAX_PAGE_ENTRIES = 30;
const APP_SHELL = [
  "/",
  "/index.html",
  "/style.css",
  "/app.js",
  "/official-attractions.js",
  "/manifest.webmanifest",
  "/assets/favicon.svg",
  "/assets/icon-192.png",
  "/assets/icon-512.png",
  "/assets/kapadokya.svg",
  "/assets/fallback-1.svg",
  "/assets/fallback-2.svg",
  "/assets/fallback-3.svg",
  "/assets/fallback-4.svg",
  "/assets/fallback-5.svg"
];

async function saveVisitedResource(request, response) {
  const cache = await caches.open(PAGE_CACHE);
  await cache.delete(request);
  await cache.put(request, response);
  const requests = await cache.keys();
  const expired = requests.slice(0, Math.max(0, requests.length - MAX_PAGE_ENTRIES));
  await Promise.all(expired.map((entry) => cache.delete(entry)));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys
        .filter((key) => key.startsWith(CACHE_PREFIX) && ![SHELL_CACHE, PAGE_CACHE].includes(key))
        .map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /weather|radar/i.test(`${url.pathname}${url.search}`)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(async (response) => {
        if (response.ok) {
          try {
            await saveVisitedResource(request, response.clone());
          } catch (error) {
            console.warn("Visited page could not be cached.", error);
          }
        }
        return response;
      }).catch(async () => (await caches.match(request)) || caches.match("/index.html"))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => cached || fetch(request).then(async (response) => {
      if (response.ok && response.type === "basic") {
        try {
          await saveVisitedResource(request, response.clone());
        } catch (error) {
          console.warn("Same-origin resource could not be cached.", error);
        }
      }
      return response;
    }))
  );
});
