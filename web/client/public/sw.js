const APP_CACHE = 'cf-steve-app-v1';
const MEDIA_CACHE = 'cf-steve-media-v1';
const CORE_SHELL = ['/', '/manifest.webmanifest', '/icon-192.png', '/icon-512.png'];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(APP_CACHE);
        await Promise.allSettled(
            CORE_SHELL.map((u) => cache.add(new Request(u, { cache: 'reload' }))),
        );
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(
            keys.filter((k) => k !== APP_CACHE && k !== MEDIA_CACHE).map((k) => caches.delete(k)),
        );
        await self.clients.claim();
    })());
});

function isMediaPath(pathname) {
    return (
        pathname.startsWith('/rez-ui/')
        || pathname.startsWith('/suic-ui/')
        || pathname.startsWith('/gpdata/')
        || pathname.startsWith('/hand-tex/')
        || pathname.startsWith('/suic-sound/')
    );
}

self.addEventListener('fetch', (event) => {
    const req = event.request;
    if (req.method !== 'GET') return;

    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    // Large valve.zip (560MB range chunks) and maps are managed in IndexedDB; API/WS routes bypass SW.
    if (url.pathname === '/game/valve.zip' || url.pathname.startsWith('/api/') || req.headers.has('range')) {
        return;
    }

    if (req.mode === 'navigate') {
        event.respondWith((async () => {
            try {
                const res = await fetch(req);
                if (res && res.ok) {
                    const c = await caches.open(APP_CACHE);
                    c.put('/', res.clone()).catch(() => undefined);
                }
                return res;
            } catch {
                const cached = await caches.match('/');
                return cached || Response.error();
            }
        })());
        return;
    }

    if (url.pathname.startsWith('/assets/') || CORE_SHELL.includes(url.pathname)) {
        event.respondWith((async () => {
            const cache = await caches.open(APP_CACHE);
            const cached = await cache.match(req);
            if (cached) return cached;
            const res = await fetch(req);
            if (res && res.status === 200) {
                cache.put(req, res.clone()).catch(() => undefined);
            }
            return res;
        })());
        return;
    }

    if (isMediaPath(url.pathname)) {
        event.respondWith((async () => {
            const cache = await caches.open(MEDIA_CACHE);
            const cached = await cache.match(req);
            if (cached) return cached;
            const res = await fetch(req);
            if (res && res.status === 200) {
                cache.put(req, res.clone()).catch(() => undefined);
            }
            return res;
        })());
    }
});

self.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || data.type !== 'PRECACHE_URLS' || !Array.isArray(data.urls)) return;

    const urls = [...new Set(data.urls.filter((u) => typeof u === 'string' && u.startsWith('/')))];
    const port = event.ports && event.ports[0];

    event.waitUntil((async () => {
        const appCache = await caches.open(APP_CACHE);
        const mediaCache = await caches.open(MEDIA_CACHE);
        let done = 0;
        const total = urls.length;
        const CONCURRENCY = 6;

        for (let i = 0; i < urls.length; i += CONCURRENCY) {
            const batch = urls.slice(i, i + CONCURRENCY);
            await Promise.all(batch.map(async (u) => {
                try {
                    const targetCache = isMediaPath(u) ? mediaCache : appCache;
                    const existing = await targetCache.match(u);
                    if (!existing) {
                        const res = await fetch(u, { cache: 'default' });
                        if (res && res.status === 200) {
                            await targetCache.put(u, res);
                        }
                    }
                } catch { /* ignore individual asset failure */ }
                done++;
            }));
            if (port) port.postMessage({ type: 'PRECACHE_PROGRESS', done, total });
        }
        if (port) port.postMessage({ type: 'PRECACHE_DONE', done, total });
    })());
});
