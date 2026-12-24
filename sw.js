// Template: the build fills in VERSION and ASSETS (see vite.config.ts). Same approach as Habit-Quest.
const VERSION = '__VERSION__';
const ASSETS = __ASSETS__;
const PREFIX = 'pareto-lingo-';
const CACHE = `${PREFIX}${VERSION}`;
// Stories and word recordings: too much to download with every update, so each file is kept once it has
// been used (or saved from Settings, see src/media.ts), and updates leave this cache alone. The files
// never change under the same name; if they ever do, raise the number here and in src/media.ts.
const MEDIA = `${PREFIX}media-1`;
const isMedia = (url) => /\/(?:stories|audio\/pt)\//.test(new URL(url).pathname);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', ...ASSETS])).then(() => self.skipWaiting()));
});

// Delete only this app's old caches. Other apps on the same site (another repo on the same github.io
// address) share this cache storage, and wiping theirs would break them offline.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE && k !== MEDIA).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// Pages: network first so updates land; everything else: cache first (file names are hashed, packs are versioned by build).
// cache: 'no-cache' makes the page fetch ask the server every time, because GitHub Pages lets browsers
// reuse the page for 10 minutes, which kept reloads on the old build after a deploy (found in Habit-Quest).
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          // A server error page (a 404 mid-deploy, a 503) must never replace the saved app.
          if (!res.ok) return caches.match('./', { ignoreVary: true }).then((hit) => hit || res);
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./', copy));
          return res;
        })
        .catch(() => caches.match('./', { ignoreVary: true })),
    );
    return;
  }
  // ignoreVary: servers may send "Vary: Origin", and module scripts carry an Origin header the precache didn't.
  const range = req.headers.get('range');
  if (isMedia(req.url)) {
    e.respondWith(media(req.url).then((res) => (range && res.status === 200 ? partial(res, range) : res)));
    return;
  }
  e.respondWith(caches.match(req, { ignoreVary: true }).then((hit) => (hit ? (range ? partial(hit, range) : hit) : fetch(req))));
});

// The whole file from the media cache; the first time, from the server (never in ranges, which can't be kept).
async function media(url) {
  const cache = await caches.open(MEDIA);
  const hit = await cache.match(url, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(url);
  if (res.ok) await cache.put(url, res.clone()).catch(() => undefined); // no space left: play it anyway
  return res;
}

// Safari fetches audio in byte ranges ("Range: bytes=0-1" first) and won't play a file when a
// cached whole-file 200 comes back instead of 206 Partial Content, so slice the cached file.
async function partial(hit, range) {
  const blob = await hit.blob();
  const size = blob.size;
  const m = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (!m || (m[1] === '' && m[2] === '')) return new Response(blob, { status: 200, headers: hit.headers });
  let start, end;
  if (m[1] === '') {
    start = Math.max(0, size - Number(m[2])); // "bytes=-500": the last 500 bytes
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': hit.headers.get('Content-Type') || blob.type,
      'Content-Range': `bytes ${start}-${end}/${size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}
