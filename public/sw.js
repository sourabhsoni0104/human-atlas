/* Hand-written service worker for the anatomy viewer PWA. No build step: this
   file is served verbatim from publicDir at /sw.js. Plain ES2020 only. */

/* Model files (atlas.json, body-*.bin.gz) are NOT content-hashed and are served
   cache-first here plus `immutable` by vercel.json. Bump CACHE_VERSION in the
   SAME commit as any geometry regeneration, or returning users get a fresh
   atlas.json paired with stale chunks (byte-length mismatch, unrecoverable by
   reload). Build assets under /assets/ are hashed, so they are safe. */
const CACHE_VERSION = 'v1';
const SHELL_CACHE = `atlas-shell-${CACHE_VERSION}`;
const MODEL_CACHE = `atlas-models-${CACHE_VERSION}`;
const ASSET_CACHE = `atlas-assets-${CACHE_VERSION}`;
const CURRENT_CACHES = [SHELL_CACHE, MODEL_CACHE, ASSET_CACHE];

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names.filter((name) => name.startsWith('atlas-') && !CURRENT_CACHES.includes(name)).map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

/** Never let a cache write reject the response we are about to hand back. */
async function putSafe(cacheName, request, response) {
  try {
    const cache = await caches.open(cacheName);
    await cache.put(request, response);
  } catch (error) {
    console.warn('[sw] cache put failed', error);
  }
}

async function matchSafe(cacheName, request) {
  try {
    const cache = await caches.open(cacheName);
    return await cache.match(request);
  } catch (error) {
    console.warn('[sw] cache match failed', error);
    return undefined;
  }
}

const OFFLINE_RESPONSE = () => new Response('Offline', {status: 503, statusText: 'Offline', headers: {'Content-Type': 'text/plain'}});

/** Network-first, falling back to the cached app shell. */
async function handleNavigate(request) {
  try {
    const response = await fetch(request);
    if (response && response.ok) await putSafe(SHELL_CACHE, '/index.html', response.clone());
    return response;
  } catch {
    const cached = (await matchSafe(SHELL_CACHE, '/index.html')) || (await matchSafe(SHELL_CACHE, request));
    return cached || OFFLINE_RESPONSE();
  }
}

/** Cache-first: geometry chunks and atlas.json are immutable and large. */
async function handleModel(request) {
  const cached = await matchSafe(MODEL_CACHE, request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.ok) await putSafe(MODEL_CACHE, request, response.clone());
    return response;
  } catch (error) {
    console.warn('[sw] model fetch failed', error);
    return OFFLINE_RESPONSE();
  }
}

/** Stale-while-revalidate for hashed build output. */
async function handleAsset(request) {
  const cached = await matchSafe(ASSET_CACHE, request);
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok) putSafe(ASSET_CACHE, request, response.clone());
      return response;
    })
    .catch((error) => {
      console.warn('[sw] asset fetch failed', error);
      return undefined;
    });
  if (cached) return cached;
  return (await network) || OFFLINE_RESPONSE();
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigate(request));
    return;
  }
  if (url.pathname.startsWith('/models/')) {
    event.respondWith(handleModel(request));
    return;
  }
  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(handleAsset(request));
  }
});
