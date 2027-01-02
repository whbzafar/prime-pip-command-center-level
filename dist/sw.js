// Preserve a complete public app shell when the origin is restarting or unavailable.
const SHELL = 'primepipfx-shell-v4-';
const ASSETS = 'primepipfx-assets-v4';
const OLD_CACHE = 'primepipfx-v3';
const limit = 220;
const hashed = /^\/assets\/[\w.-]+-[\w-]{8,}\.(?:js|css)$/;
const boot = /<script\b[^>]*\bsrc=["'](\/assets\/index-[\w-]+\.js)["']/i;
const network = (request, options = {}) => fetch(request, { ...options, signal: AbortSignal.timeout(hashed.test(typeof request==='string' ? request : new URL(request.url).pathname) ? 90_000 : 8_000) });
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
          let asset = await caches.match(url);
          if (!isBuildAsset(asset, url)) asset = await network(url, {priority:'low'});
          if (!isBuildAsset(asset, url)) throw new Error('Missing app asset');
          await cache.put(url, asset);
        }
      };
      const workers = await Promise.allSettled([fill(), fill()]);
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

// Public market data, the same for every visitor. Never prices, accounts or anything personal.
const DATA = 'primepipfx-data-v1';
const publicData = /^\/api\/(?:macro|gex|calendar|cot|sentiment|market-lab|quant-edge|radar|strength|correlation|shock|briefing|india|news)(?:\/|$)/;
const PATIENCE = 2500, KEEP = 15 * 60_000, COPIES = 80;
const wait = ms => new Promise(done => setTimeout(done, ms));
/** Fresh data always wins. Only when the server has not answered in time does the page get the last copy (at most 15 minutes old). */
async function patient(event) {
  const url = event.request.url;
  const live = fetch(event.request);
  event.waitUntil(live.then(async response => {
    if (!response.ok || !(response.headers.get('Content-Type') || '').includes('json')) return;
    const headers = new Headers(response.headers);
    headers.set('X-Prime-Saved', String(Date.now()));
    const copy = new Response(await response.clone().blob(), { headers });
    const cache = await caches.open(DATA);
    await cache.put(url, copy);
    const keys = await cache.keys();
    await Promise.all(keys.slice(0, Math.max(0, keys.length - COPIES)).map(key => cache.delete(key)));
  }).catch(() => undefined));
  const saved = async () => {
    const copy = await caches.open(DATA).then(cache => cache.match(url)).catch(() => undefined);
    return copy && Date.now() - Number(copy.headers.get('X-Prime-Saved')) < KEEP ? copy : undefined;
  };
  const first = await Promise.race([live.then(response => response, () => 'failed'), wait(PATIENCE).then(() => 'slow')]);
  if (typeof first !== 'string' && first.status < 500) return first;
  return (await saved()) || live;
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
  event.waitUntil(checkedPage('/').then(({ response, entry }) => entry && commitShell(entry, response)).catch(() => undefined));
});

self.addEventListener('activate', event => {
  // Keep the old immutable files available to tabs still running the previous deployment.
  event.waitUntil(Promise.all([caches.delete('prime-connection-v1'),self.clients.claim()]));
});

// The page has noticed a new version and is about to offer it. It is stored completely first, so "Update now" opens it even
// when the server is slow at that moment; otherwise the reload would bring the old saved terminal again.
self.addEventListener('message', event => {
  if (event.data?.type !== 'ppfx-prepare') return;
  const ready = checkedPage('/').then(({ response, entry }) => (entry ? commitShell(entry, response) : false)).catch(() => false);
  event.waitUntil(ready.then(ok => event.ports?.[0]?.postMessage(ok)));
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (publicData.test(url.pathname) && !(req.headers.get('Accept') || '').includes('event-stream') && !/[?&](?:_|t|ts|cb)=/.test(url.search)) {
    event.respondWith(patient(event));
    return;
  }
  if (req.mode === 'navigate' && /^\/(?:index\.html)?$/.test(url.pathname)) {
    const page = checkedPage(req).then(async ({ response, entry }) => {
      if (entry) {
        const check = commitShell(entry, response.clone()).catch(() => false);
        // Never block navigation on downloading every dependency of the new build.
        // Only commitShell publishes the offline fallback after verifying all files.
        event.waitUntil(check);
        return response;
      }
      // Respect access restrictions and ordinary HTTP redirects. A 200 wake-up page may be transient.
      if (response.status === 429 || response.ok || response.status >= 500) return fallback();
      return response;
    }).catch(fallback);
    event.waitUntil(page.catch(() => undefined));
    // A server that is busy for a moment does not keep the terminal closed: the complete saved app opens, and the new one is stored meanwhile.
    // A reload ("Update now") waits longer, because it is meant to bring the new version.
    const patience = req.cache === 'no-cache' || req.cache === 'reload' ? 3500 : 1500;
    event.respondWith(Promise.race([page, wait(patience).then(lastPage).then(saved => saved || page)]));
  } else if (hashed.test(url.pathname)) {
    event.respondWith((async () => {
      // One browser cache lookup across versions for immutable public content.
      const hit = await caches.match(req).catch(() => undefined);
      if (isBuildAsset(hit, url.pathname)) return hit;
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
