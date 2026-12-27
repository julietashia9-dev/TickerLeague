// Keeps the last seen pages for when the connection drops, and shows alerts.
const CACHE = "pages-1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches.keys().then((all) => Promise.all(all.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const fixed = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/assets/");
  const keep = (r) => {
    if (r.ok) {
      const copy = r.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
    }
    return r;
  };
  e.respondWith(
    fixed
      ? caches.match(e.request).then((hit) => hit ?? fetch(e.request).then(keep))
      : fetch(e.request).then(keep).catch(() => caches.match(e.request).then((hit) => hit ?? Response.error())),
  );
});
self.addEventListener("push", (e) => {
  const m = e.data?.json() ?? {};
  e.waitUntil(self.registration.showNotification(m.title, { body: m.body, icon: "/icon-192.png", badge: "/icon-192.png", tag: m.tag, data: m.url ?? "/matchday" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(e.notification.data));
});
