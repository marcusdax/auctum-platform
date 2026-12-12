/* AUCTUM.COFFEE Firebase Cloud Messaging & Background Sync Service Worker */
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {
    title: "AUCTUM NDVI Crop Health Alert",
    body: "A significant Sentinel-2 NDVI vegetation drop was detected on one of your registered plots.",
    url: "/cloud?tab=ndvi",
  };
  try {
    if (event.data) {
      const parsed = event.data.json();
      payload = {
        title: parsed.notification?.title || parsed.data?.title || payload.title,
        body: parsed.notification?.body || parsed.data?.body || payload.body,
        url: parsed.data?.url || payload.url,
      };
    }
  } catch {
    // fallback to default payload
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: "/favicon-32.png",
      badge: "/favicon-32.png",
      tag: "auctum-ndvi-alert",
      data: { url: payload.url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "/cloud?tab=ndvi";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(targetUrl);
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
