const CACHE_PREFIX = "yolarkadasim-";
const SHELL_CACHE = `${CACHE_PREFIX}shell-v7`;
const PAGE_CACHE = `${CACHE_PREFIX}pages-v2`;
const MAX_PAGE_ENTRIES = 30;
const APP_SHELL = [
  "./",
  "index.html",
  "style.css",
  "app.js",
  "utils.js",
  "routes.js",
  "weather.js",
  "map.js",
  "official-attractions.js",
  "city-foods.js",
  "manifest.webmanifest",
  "offline.html",
  "assets/favicon.svg",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/kapadokya.svg",
  "assets/fallback-1.svg",
  "assets/fallback-2.svg",
  "assets/fallback-3.svg",
  "assets/fallback-4.svg",
  "assets/fallback-5.svg"
];
const SCOPE_URL = self.registration.scope;
const shellUrls = APP_SHELL.map((path) => new URL(path, SCOPE_URL).toString());
const offlineUrl = new URL("offline.html", SCOPE_URL).toString();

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
      .then((cache) => cache.addAll(shellUrls))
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
      }).catch(async () => {
        const cachedPage = await caches.match(request);
        if (cachedPage) return cachedPage;
        const appRoot = new URL("./", SCOPE_URL);
        const indexUrl = new URL("index.html", SCOPE_URL);
        if (url.pathname === appRoot.pathname || url.pathname === indexUrl.pathname) {
          return (await caches.match(appRoot.toString())) || caches.match(indexUrl.toString());
        }
        return (await caches.match(offlineUrl)) || caches.match(new URL("index.html", SCOPE_URL).toString());
      })
    );
    return;
  }

  event.respondWith(
    caches.open(SHELL_CACHE)
      .then((shellCache) => shellCache.match(request))
      .then((shellCached) => shellCached || caches.match(request))
      .then((cached) => cached || fetch(request).then(async (response) => {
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
