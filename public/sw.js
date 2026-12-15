// Preserve a complete public app shell when the origin is restarting or unavailable.
const SHELL = 'primepipfx-shell-v4-';
const ASSETS = 'primepipfx-assets-v4';
const OLD_CACHE = 'primepipfx-v3';
const limit = 90;
const hashed = /^\/assets\/[\w.-]+-[\w-]{8,}\.(?:js|css)$/;
const boot = /<script\b[^>]*\bsrc=["'](\/assets\/index-[\w-]+\.js)["']/i;
const network = (request, options = {}) => fetch(request, { ...options, signal: AbortSignal.timeout(8_000) });
const updating = new Map();

async function shells() {
  return (await caches.keys()).filter(key => key.startsWith(SHELL)).reverse();
}
async function lastPage() {
  for (const name of await shells()) {
    const page = await (await caches.open(name)).match('/');
    if (page) return page;
  }
  return undefined;
}
function isBuildAsset(response, url) {
  const type = response?.headers.get('Content-Type') || '';
  return response?.ok && (url.endsWith('.css') ? type.includes('text/css') : /(?:java|ecma)script/i.test(type));
}
async function commitShell(entry, page) {
  if (updating.has(entry)) return updating.get(entry);
  const job = (async () => {
    const name = SHELL + entry.split('/').pop();
    const cache = await caches.open(name);
    if (await cache.match('/')) return true;
    try {
      const meta = await network('/version.json', { cache: 'no-store' });
      if (!meta.ok) return false;
      const { shell } = await meta.json();
      // A deploy can switch between the HTML request and the manifest request.
      if (!Array.isArray(shell) || shell.length > 100 || !shell.includes(entry) || shell.some(url => typeof url !== 'string' || !hashed.test(url))) return false;
      const pending = shell.slice();
      const fill = async () => {
        for (let url; (url = pending.shift());) {
          let asset = await caches.match(url, { cacheName: ASSETS });
          if (!isBuildAsset(asset, url)) asset = await network(url);
          if (!isBuildAsset(asset, url)) throw new Error('Missing app asset');
          await cache.put(url, asset);
        }
      };
      const workers = await Promise.allSettled([fill(), fill(), fill()]);
      if (workers.some(worker => worker.status === 'rejected')) return false;
      await cache.put('/', page);
      const recent = await shells();
      await Promise.all(recent.slice(2).map(key => caches.delete(key)));
      return true;
    } finally {
      if (!await cache.match('/')) await caches.delete(name);
    }
  })().finally(() => updating.delete(entry));
  updating.set(entry, job);
  return job;
}

async function checkedPage(req) {
  const response = await network(req, { cache: 'no-store' });
  if (!response.ok || !response.headers.get('Content-Type')?.includes('text/html')) return { response };
  const html = await response.clone().text();
  return { response, entry: boot.exec(html)?.[1] };
}

async function fallback() {
  const page = await lastPage();
  if (page) return page;
  return new Response(`<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>PrimePipFX is reconnecting</title><body style="background:#091525;color:#ecf5ff;margin:12vh auto;padding:24px;max-width:34rem;font:16px system-ui">
  <h1>PrimePipFX is reconnecting</h1><p>The server is temporarily unavailable. Try reopening the terminal in a moment.</p><a style="color:#79e9ff" href="/">Retry connection</a></body></html>`,
  { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open('prime-connection-v1').then(cache=>cache.add('/connection.html')).catch(()=>{}));
  event.waitUntil(checkedPage('/').then(({ response, entry }) => entry && commitShell(entry, response)).catch(() => undefined));
});

self.addEventListener('activate', event => {
  // Keep the old immutable files available to tabs still running the previous deployment.
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/connection.html') {
    event.respondWith(caches.open('prime-connection-v1').then(async cache=>(await cache.match('/connection.html')) || fetch(req)));
    return;
  }
  if (req.mode === 'navigate' && /^\/(?:index\.html)?$/.test(url.pathname)) {
    event.respondWith(checkedPage(req).then(async ({ response, entry }) => {
      if (entry) {
        const check = commitShell(entry, response.clone()).catch(() => false);
        const previous = await lastPage();
        if (!previous) {
          event.waitUntil(check);
          return response;
        }
        return await check ? response : previous;
      }
      // Respect access restrictions and ordinary HTTP redirects. A 200 wake-up page may be transient.
      if (response.status === 429 || response.ok || response.status >= 500) return fallback();
      return response;
    }).catch(fallback));
  } else if (hashed.test(url.pathname)) {
    event.respondWith((async () => {
      const hit = await caches.match(req, { cacheName: ASSETS }) ||
        await caches.match(req, { cacheName: OLD_CACHE });
      if (isBuildAsset(hit, url.pathname)) return hit;
      for (const name of await shells()) {
        const cached = await caches.match(req, { cacheName: name });
        if (isBuildAsset(cached, url.pathname)) return cached;
      }
      // Retry only immutable public chunks. A transient failure otherwise poisons
      // the browser's module cache until the user reloads the entire terminal.
      let response;
      try { response = await network(req); } catch { /* retry below */ }
      if (!response || response.status >= 500) {
        response = await fetch(req, { cache: 'no-store', signal: AbortSignal.timeout(30000) });
      }
      if (isBuildAsset(response, url.pathname)) {
        const copy = response.clone();
        event.waitUntil((async () => {
          const cache = await caches.open(ASSETS);
          await cache.put(req, copy);
          const keys = await cache.keys();
          await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map(key => cache.delete(key)));
        })().catch(() => undefined));
      }
      return response;
    })());
  }
});

// Tapping a PrimePipFX notification focuses (or opens) the app.
// Phone / PC notifications for H1 Level 1 / Level 2 events, delivered even when the app is closed.
self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: 'Prime Pip', body: event.data ? event.data.text() : '' }; }
  event.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'Prime Pip level alert', {
      body: d.body || '', icon: '/pwa-192x192.png', badge: '/pwa-192x192.png', tag: d.tag || 'ppfx-level',
      renotify: d.renotify !== false, requireInteraction: true, data: { url: d.url || '/?tab=FUNDAMENTALS' },
    });
    // If the app is open somewhere, let it speak the announcement too.
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) c.postMessage({ type: 'ppfx-level-push', speech: d.speech || '', title: d.title || '', kind: d.kind || '' });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of all) { if ('focus' in c) return c.focus(); }
    if (self.clients.openWindow) return self.clients.openWindow((event.notification.data && event.notification.data.url) || '/');
  })());
});
