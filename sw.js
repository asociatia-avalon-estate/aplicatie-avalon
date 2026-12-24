// Service worker minimal: face aplicația instalabilă și arată ultima versiune încărcată când nu e internet.
// Nu ține în cache datele (rezervări, tichete) – acestea vin mereu de pe server.
const CACHE = 'avalon-v1';
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.add('/')).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== CACHE).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  if (e.request.mode !== 'navigate') return; // restul (scripturi, date) merge direct la rețea
  // în cache se păstrează doar pagina aplicației (HTML), nu și alte pagini deschise din ea (de ex. gdpr.pdf)
  e.respondWith(fetch(e.request).then(r => { if (r.ok && (r.headers.get('content-type') || '').includes('text/html')) { const c = r.clone(); caches.open(CACHE).then(x => x.put('/', c)); } return r; }).catch(() => caches.match('/')));
});

// ---------- notificări pe telefon ----------
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch { /* mesaj gol */ }
  // iPhone-ul cere ca fiecare mesaj primit să fie arătat
  e.waitUntil(self.registration.showNotification(d.t || 'Avalon Estate', { body: d.b || '', icon: '/icon-192.png', tag: d.k || undefined, data: { u: typeof d.u === 'string' && d.u[0] === '#' ? d.u : '#' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close(); const u = e.notification.data?.u || '#';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async l => {
    const c = l.find(x => new URL(x.url).origin === self.location.origin);
    if (c) { try { await c.focus(); c.postMessage({ go: u }); return; } catch { /* deschidem alta */ } }
    return self.clients.openWindow('/' + u);
  }));
});
