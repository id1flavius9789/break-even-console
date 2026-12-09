const SEC = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "permissions-policy": "camera=(), microphone=(), geolocation=()"
};
const PLAIN = { "content-type": "text/plain; charset=utf-8" };

export async function onRequest(context) {
  const request = context.request;
  const env = context.env;
  const url = new URL(request.url);

  if (url.pathname === "/api" || url.pathname.indexOf("/api/") === 0) {
    return context.next();
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: Object.assign({ allow: "GET, HEAD" }, SEC)
    });
  }

  const assets = env && env.ASSETS ? env.ASSETS : null;

  let asset = null;
  if (assets) {
    try { asset = await assets.fetch(request); } catch (e) { asset = null; }
  }
  if (asset && asset.status !== 404) return asset;

  const ext = (url.pathname.match(/\.([a-z0-9]+)$/i) || [])[1] || "";
  if (ext && ext !== "html" && ext !== "htm") {
    return new Response("Not Found", {
      status: 404,
      headers: Object.assign({ "cache-control": "no-store" }, PLAIN, SEC)
    });
  }

  let index = null;
  if (assets) {
    try {
      index = await assets.fetch(new Request(new URL("/", url).toString(), { method: "GET" }));
    } catch (e) { index = null; }
  }

  if (!index || index.status !== 200) {
    return new Response("Build broken: /index.html is missing from this deployment.", {
      status: 500,
      headers: Object.assign({ "cache-control": "no-store" }, PLAIN, SEC)
    });
  }

  return new Response(request.method === "HEAD" ? null : index.body, {
    status: 200,
    headers: Object.assign(
      { "content-type": "text/html; charset=utf-8", "cache-control": "no-store, max-age=0" },
      SEC
    )
  });
}
