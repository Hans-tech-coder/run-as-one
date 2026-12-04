/*
 * The kit-claim desk's service worker (QR_KIT_CLAIM_PLAN.md D12): it lets a
 * staff phone open /admin/events/<id>/kit-claim with no signal.
 *
 * Registered only by the kit-claim page, with scope /admin/events/. It touches
 * two kinds of request and lets every other one through untouched:
 *
 * - Opening a kit-claim page: network first, so a connected phone always gets
 *   the live page; the last good copy when the network fails. The page is a
 *   shell (the roster lives in IndexedDB), so the cached copy holds no
 *   runner's details. A redirect (signed out) is never cached.
 * - /_next/static/*: also network first, cache when offline. Cache first
 *   would be a little faster, but network first means a connected phone can
 *   never be held on an old build by this worker; offline the copy is there.
 *
 * On the first visit the page's scripts loaded before this worker existed, so
 * the page sends their URLs (a `cache` message) and they are fetched here.
 * Bumping VERSION drops every older cache on the next activation.
 */

const VERSION = 'v2';
const CACHE = `rao-kit-claim-${VERSION}`;
const DESK_PAGE = /^\/admin\/events\/[^/]+\/kit-claim\/?$/;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', event => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(names.filter(n => n.startsWith('rao-kit-claim-') && n !== CACHE).map(n => caches.delete(n)));
      await self.clients.claim();
    })(),
  );
});

function sameOrigin(url) {
  return new URL(url, self.location.origin).origin === self.location.origin;
}

async function store(request, response) {
  if (response && response.ok && !response.redirected && response.type === 'basic') {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener('message', event => {
  const data = event.data;
  if (!data || data.type !== 'cache' || !Array.isArray(data.urls)) return;
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      for (const url of data.urls) {
        if (typeof url !== 'string' || !sameOrigin(url)) continue;
        const path = new URL(url, self.location.origin).pathname;
        if (!path.startsWith('/_next/static/') && !DESK_PAGE.test(path)) continue;
        // The page is kept under its path, the way the fetch handler reads it.
        const key = DESK_PAGE.test(path) ? path : url;
        if (await cache.match(key)) continue;
        try {
          await store(new Request(key), await fetch(url, { credentials: 'same-origin' }));
        } catch {
          // Offline already; the next visit online fills it in.
        }
      }
    })(),
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !sameOrigin(request.url)) return;
  const url = new URL(request.url);

  const page = request.mode === 'navigate' && DESK_PAGE.test(url.pathname);
  if (!page && !url.pathname.startsWith('/_next/static/')) return;
  // The page is kept under its path; a script under its full URL.
  const key = page ? url.pathname : request.url;
  event.respondWith(
    (async () => {
      try {
        return await store(new Request(key), await fetch(request));
      } catch (error) {
        const cached = await caches.match(key);
        if (cached) return cached;
        throw error;
      }
    })(),
  );
});
