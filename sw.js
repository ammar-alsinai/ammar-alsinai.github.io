/* Service worker for alsinai.com
   Network first: visitors always get the latest content when online;
   the cached copy is used only when the network is unavailable.
   Requests to other sites (GitHub API, Crossref, fonts, WhatsApp) are not touched. */
const CACHE = "alsinai-v1";
const CORE = [
  "/", "/data.js", "/photo.jpg", "/portrait.jpg", "/admin.html",
  "/manifest.webmanifest", "/admin.webmanifest",
  "/icons/icon-192.png", "/icons/icon-512.png", "/icons/admin-192.png"
];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(CORE.map((u) => cache.add(new Request(u, { cache: "no-cache" })).catch(() => {})))
    )
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fresh(request) {
  if (request.mode === "navigate") {
    return new Request(request.url, { cache: "no-cache", credentials: "same-origin", redirect: "follow" });
  }
  return new Request(request, { cache: "no-cache" });
}

// Safari refuses a redirected response for a navigation, so hand back a plain copy.
async function unredirect(response) {
  if (!response.redirected) return response;
  const body = await response.blob();
  return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.headers.has("range")) return;

  event.respondWith((async () => {
    try {
      let res = await fetch(fresh(req));
      if (req.mode === "navigate") res = await unredirect(res);
      if (res.ok && res.type === "basic") {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req.mode === "navigate" ? url.pathname : req, copy)).catch(() => {});
      }
      return res;
    } catch (err) {
      const hit = (await caches.match(req.mode === "navigate" ? url.pathname : req, { ignoreSearch: true }))
        || (req.mode === "navigate" && await caches.match(url.pathname.startsWith("/admin") ? "/admin.html" : "/"));
      if (hit) return hit;
      throw err;
    }
  })());
});
