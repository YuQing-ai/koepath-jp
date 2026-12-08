// KoePath Service Worker — App shell offline support + Commute MP3 Cache lookup
const SHELL_CACHE = 'koepath-shell-v1';
const AUDIO_CACHE = 'koepath-commute-audio-v1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(['/', '/index.html', '/manifest.webmanifest', '/icons/icon-192.png']).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== AUDIO_CACHE).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

async function respondWithRangeFromCache(request, cachedResponse) {
  const rangeHeader = request.headers.get('range');
  if (!rangeHeader) return cachedResponse;
  const buf = await cachedResponse.arrayBuffer();
  const total = buf.byteLength;
  const m = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
  if (!m) return new Response(buf, { status: 200, headers: cachedResponse.headers });
  const start = m[1] ? parseInt(m[1], 10) : 0;
  const end = m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1;
  const slice = buf.slice(start, end + 1);
  return new Response(slice, {
    status: 206,
    statusText: 'Partial Content',
    headers: {
      'Content-Type': cachedResponse.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${total}`,
      'Content-Length': String(slice.byteLength),
      'Accept-Ranges': 'bytes',
    },
  });
}

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET') return;

  // Serve cached commute MP3s offline with proper 206 Range support!
  if (url.pathname === '/api/media/audio') {
    event.respondWith(
      caches.open(AUDIO_CACHE).then(async (cache) => {
        const cached = await cache.match(url.pathname + url.search);
        if (cached) {
          return respondWithRangeFromCache(event.request, cached.clone());
        }
        return fetch(event.request);
      })
    );
    return;
  }

  // Never cache other live API mutations/PDFs blindly (PDFs can be 150MB)
  if (url.pathname.startsWith('/api/media/pdf')) return;
  if (url.pathname.startsWith('/api/covers/')) {
    event.respondWith(
      caches.open(SHELL_CACHE).then(async (cache) => {
        const hit = await cache.match(event.request);
        if (hit) return hit;
        const net = await fetch(event.request);
        if (net.ok) cache.put(event.request, net.clone());
        return net;
      })
    );
    return;
  }
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(event.request)
        .then((resp) => {
          if (resp.ok && (url.pathname === '/api/dashboard' || url.pathname === '/api/plan' || url.pathname === '/api/cobol-hub' || url.pathname === '/api/books')) {
            const clone = resp.clone();
            caches.open(SHELL_CACHE).then((c) => c.put(event.request, clone)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(event.request).then((hit) => hit || new Response(JSON.stringify({ error: '离线模式：请连接电脑局域网同步' }), { status: 503, headers: { 'Content-Type': 'application/json' } })))
    );
    return;
  }

  // App shell & assets: network-first with cache fallback
  event.respondWith(
    fetch(event.request)
      .then((resp) => {
        if (resp.ok && url.origin === self.location.origin) {
          const clone = resp.clone();
          caches.open(SHELL_CACHE).then((c) => c.put(event.request, clone)).catch(() => {});
        }
        return resp;
      })
      .catch(() => caches.match(event.request).then((hit) => hit || caches.match('/index.html')))
  );
});
