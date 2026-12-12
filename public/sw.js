/*
 * AUCTUM service worker — offline-first shell (Kolibri pattern).
 *  - navigations: network first, fall back to the cached shell ("/")
 *  - /assets/* (hashed, immutable) + images + samples: cache first
 *  - /offline/learn/* lesson packs are written by the page into
 *    "auctum-learn-v1" and served from cache when offline
 * Supabase requests are never cached here; the app's own offline queues
 * handle writes.
 */
const SHELL = "auctum-shell-v3";
const LEARN = "auctum-learn-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL)
      .then((c) =>
        c.addAll([
          "/",
          "/index.html",
          "/manifest.webmanifest",
          "/icons/icon-192.png",
          "/assets/aistudio/coffeebackground_29773a2d.jpeg",
        ])
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== LEARN).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // lesson audio/images saved with an offline pack live on Supabase Storage (another origin)
  if (url.pathname.includes("/storage/v1/object/public/lesson-media/")) {
    event.respondWith(caches.open(LEARN).then((c) => c.match(req.url).then((hit) => hit || fetch(req))));
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/offline/learn/")) {
    event.respondWith(caches.open(LEARN).then((c) => c.match(req)).then((r) => r || new Response("{}", { status: 404, headers: { "Content-Type": "application/json" } })));
    return;
  }

  // files (guide PDFs, the APK) are not the app shell: never cache them as "/"
  if (/\.(pdf|apk)$/.test(url.pathname)) return;

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(SHELL).then((c) => c.put("/", copy));
          return res;
        })
        .catch(() => caches.match("/").then((r) => r || caches.match("/index.html")))
    );
    return;
  }

  if (url.pathname.startsWith("/assets/") || /\.(png|jpe?g|webp|svg|woff2?|alog)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(SHELL).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
  }
});
