/* SJEC ATLAS service worker — offline campus shell + cached floor plans.
 *
 * Strategy:
 *  - App shell / navigation: network-first, fall back to the cached shell.
 *  - Hashed build assets (`/assets/`): cache-first (content-hashed, immutable).
 *  - Surveyed floor SVGs, GeoJSON and GLB models: stale-while-revalidate so a
 *    deployed survey update appears on the next visit without a hard reload.
 *  - Third-party requests (map tiles, fonts CDNs) are never cached; OSM /
 *    OpenFreeMap tile usage policies stay with the tile provider.
 *
 * Bump CACHE_VERSION on breaking cache changes.
 */
const CACHE_VERSION = 'v3';
const SHELL_CACHE = `atlas-shell-${CACHE_VERSION}`;
const IMMUTABLE_CACHE = `atlas-immutable-${CACHE_VERSION}`;
const SURVEY_CACHE = `atlas-survey-${CACHE_VERSION}`;

const SCOPE_URL = new URL('./', self.registration.scope);
const SHELL_URL = SCOPE_URL.href;
const MANIFEST_URL = new URL('./manifest.webmanifest', self.registration.scope).href;

const OFFLINE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>SJEC ATLAS — Offline</title>
    <style>
      :root { color-scheme: light dark; }
      body {
        margin: 0; min-height: 100vh; display: grid; place-items: center;
        font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
        background: #FAF9F6; color: #0B1120; padding: 24px;
      }
      main { max-width: 26rem; text-align: center; }
      .mark {
        width: 64px; height: 64px; margin: 0 auto 20px; border-radius: 18px;
        background: #0B1120; color: #FAF9F6; display: grid; place-items: center;
        font-size: 30px; font-weight: 800; letter-spacing: -0.04em;
      }
      h1 { font-size: 1.25rem; margin: 0 0 8px; }
      p { margin: 0 0 16px; color: #475569; line-height: 1.55; }
      a {
        display: inline-block; min-height: 44px; padding: 0 20px; line-height: 44px;
        border-radius: 12px; background: #2563EB; color: #fff; text-decoration: none;
        font-weight: 600;
      }
      @media (prefers-color-scheme: dark) {
        body { background: #0B1120; color: #F8FAFC; }
        p { color: #94A3B8; }
      }
    </style>
  </head>
  <body>
    <main>
      <div class="mark" aria-hidden="true">A</div>
      <h1>You are offline</h1>
      <p>SJEC ATLAS could not reach the network. Cached campus data will load automatically once the app shell is available.</p>
      <a href="${SHELL_URL}">Open cached SJEC ATLAS</a>
    </main>
  </body>
</html>`;

function discoverShellAssets(html) {
  const urls = new Set();
  const pattern = /<(?:script|link)\b[^>]*?(?:src|href)="([^"]+)"/gi;
  let match;
  while ((match = pattern.exec(html))) {
    const raw = match[1];
    if (!raw || raw.startsWith('data:') || raw.startsWith('mailto:')) continue;

    let resolved;
    try {
      resolved = new URL(raw, SHELL_URL);
    } catch {
      continue;
    }
    if (resolved.origin !== self.location.origin) continue;
    if (!resolved.pathname.includes('/assets/')) continue;
    urls.add(resolved.href);
  }
  return [...urls];
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);

      // Fetch the shell once, cache it, and discover the hashed JS/CSS entry
      // points so the very first offline load works (runtime caching alone
      // would only cover assets requested after the worker takes control).
      try {
        const response = await fetch(SHELL_URL, { cache: 'no-store' });
        if (response.ok) {
          await cache.put(SHELL_URL, response.clone());
          const html = await response.text();
          const immutable = await caches.open(IMMUTABLE_CACHE);
          await Promise.allSettled(
            discoverShellAssets(html).map((url) => immutable.add(url))
          );
        }
      } catch {
        // Offline during install: the runtime handlers still populate caches.
      }

      // Individual adds so one missing asset never fails the whole install.
      await Promise.allSettled([cache.add(MANIFEST_URL)]);
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([SHELL_CACHE, IMMUTABLE_CACHE, SURVEY_CACHE]);
      const names = await caches.keys();
      await Promise.all(names.filter((name) => !keep.has(name)).map((name) => caches.delete(name)));
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

function isSameOrigin(url) {
  return url.origin === self.location.origin;
}

function isImmutableAsset(pathname) {
  return pathname.includes('/assets/');
}

function isSurveyAsset(pathname) {
  return (
    pathname.includes('/floors/') ||
    pathname.includes('/data/') ||
    pathname.includes('/models/')
  );
}

function isBrandAsset(pathname) {
  return pathname.includes('/icons/') || pathname.endsWith('/manifest.webmanifest');
}

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) {
      const cache = await caches.open(SHELL_CACHE);
      const url = new URL(request.url);
      // Only client-side routes (and the scope root) are the app shell. A
      // static page such as /qr-checkpoints.html must never overwrite it, or
      // an offline launch would show that page instead of the app.
      const isShellLike =
        url.pathname === SCOPE_URL.pathname || !/\.[a-z0-9]+$/i.test(url.pathname);
      cache.put(isShellLike ? SHELL_URL : request, response.clone());
    }
    return response;
  } catch {
    const cachedRequest = await caches.match(request);
    if (cachedRequest) return cachedRequest;
    const cachedShell = await caches.match(SHELL_URL);
    if (cachedShell) return cachedShell;
    return new Response(OFFLINE_HTML, {
      status: 200,
      headers: { 'Content-Type': 'text/html; charset=utf-8' },
    });
  }
}

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;

  const response = await fetch(request);
  if (response && response.status === 200 && response.type === 'basic') {
    const cache = await caches.open(cacheName);
    cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);

  const network = fetch(request)
    .then((response) => {
      if (response && response.status === 200 && response.type === 'basic') {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);

  if (cached) return cached;
  const response = await network;
  if (response) return response;
  return Response.error();
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (!isSameOrigin(url)) return;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  if (isImmutableAsset(url.pathname)) {
    event.respondWith(cacheFirst(request, IMMUTABLE_CACHE));
    return;
  }

  if (isSurveyAsset(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request, SURVEY_CACHE));
    return;
  }

  if (isBrandAsset(url.pathname)) {
    event.respondWith(cacheFirst(request, SHELL_CACHE));
  }
});
