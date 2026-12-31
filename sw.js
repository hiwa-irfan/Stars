/* Keeps the app on the device, so it opens without internet, and shows the reminders. */
const V = 'stars-24e1c29b74', F = ['./', 'app.js', 'badge.png', 'config.js', 'fonts/fonttools-4.69.1-cp313-cp313-manylinux2014_x86_64.manylinux_2_17_x86_64.whl', 'fonts/google-sans.woff2', 'fonts/lalezar-arabic.woff2', 'fonts/lalezar.woff2', 'fonts/vazirmatn.woff2', 'google.js', 'icon-180.png', 'icon-192.png', 'icon-512.png', 'look.js', 'manifest.webmanifest', 'merge.js', 'model.js', 'privacy.html', 'reminders.js', 'style.css'];
self.addEventListener('install', (e) => e.waitUntil((async () => {
  await (await caches.open(V)).addAll(F.map((f) => new Request(f, { cache: 'reload' })));
  await self.skipWaiting();
})()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('stars-') && k !== V) await caches.delete(k);
  await self.clients.claim();
  for (const c of await self.clients.matchAll()) c.postMessage('new');
})()));
const HOME = new URL('./', location);
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(HOME.pathname)) return;
  e.respondWith((async () => {
    const c = await caches.open(V), page = e.request.mode === 'navigate' && /\/(index\.html)?$/.test(u.pathname);
    return (await c.match(page ? './' : e.request, { ignoreSearch: true })) || fetch(e.request);
  })());
});

const box = () => new Promise((ok, no) => { const r = indexedDB.open('stars', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('lit'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
self.addEventListener('push', (e) => {
  let n = {}; try { n = e.data.json(); } catch {}
  const keys = Array.isArray(n.keys) ? n.keys : [];
  e.waitUntil(self.registration.showNotification(String(n.title || 'Everyday stars'), {
    body: String(n.body || ''), tag: String(n.tag || 'stars'), icon: 'icon-192.png', badge: 'badge.png', data: { keys },
    actions: keys.length ? [{ action: 'done', title: keys.length > 1 ? 'All done' : 'Done' }] : [],
  }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const keys = (e.notification.data && e.notification.data.keys) || [];
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (e.action === 'done') {
      const d = await box();
      const dev = await new Promise((ok, no) => { const t = d.transaction(['kv', 'lit'], 'readwrite'), r = t.objectStore('kv').get('device'); for (const k of keys) t.objectStore('lit').put(1, k); t.oncomplete = () => ok(r.result); t.onerror = () => no(t.error); });
      d.close();
      for (const c of all) c.postMessage('lit');
      // So the evening reminder doesn't list it again. The app sends it later if this fails.
      if (dev) await Promise.all(keys.map((key) => fetch(dev.url + '/done', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: dev.id, key }) }).catch(() => {})));
      return;
    }
    const c = all.find((x) => x.url.startsWith(HOME.href));
    return c ? c.focus() : self.clients.openWindow('./');
  })());
});
