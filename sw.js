const SHELL=["index.html","assets/index-CuSY7vmB.css","assets/index-DWDmkbvJ.js"], VERSION="6f3961b4e888d753";
// The build supplies SHELL and VERSION. Only static UI files enter Cache Storage.
const scope = self.registration.scope;
const prefix = "dd-shell:" + scope + ":";
const key = prefix + VERSION;
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(key);
      await cache.addAll(
        SHELL.map(
          (path) => new Request(new URL(path, scope), { cache: "reload" }),
        ),
      );
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys())
        if (k.startsWith(prefix) && k !== key) await caches.delete(k);
      await self.clients.claim();
    })(),
  ),
);
async function asset(event, path) {
  const client = await self.clients.get(event.clientId);
  if (!client) return new Response(null, { status: 403 });
  const channel = new MessageChannel();
  const blob = await new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 45000);
    channel.port1.onmessage = (e) => {
      clearTimeout(timer);
      resolve(e.data);
    };
    client.postMessage({ type: "dd-media", path }, [channel.port2]);
  });
  channel.port1.close();
  if (!blob) return new Response(null, { status: 503 });
  const headers = {
    "Cache-Control": "no-store",
    "Accept-Ranges": "bytes",
    "Content-Type": blob.type,
  };
  const range = event.request.headers
    .get("range")
    ?.match(/^bytes=(\d+)-(\d*)$/);
  if (!range) return new Response(blob, { headers });
  const start = Number(range[1]),
    end = range[2] ? Math.min(blob.size - 1, Number(range[2])) : blob.size - 1;
  if (start > end) return new Response(null, { status: 416 });
  headers["Content-Range"] = "bytes " + start + "-" + end + "/" + blob.size;
  return new Response(blob.slice(start, end + 1, blob.type), {
    headers,
    status: 206,
  });
}
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET" || !req.url.startsWith(scope)) return;
  const path = req.url.slice(scope.length).split("?")[0];
  if (/^(grammar|readings|audio)\/[\w.-]+\.(jpg|mp3)$/.test(path)) {
    event.respondWith(asset(event, path));
    return;
  }
  const item = path || "index.html";
  if (!SHELL.includes(item)) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(key);
      return (await cache.match(new URL(item, scope))) || fetch(req);
    })(),
  );
});
