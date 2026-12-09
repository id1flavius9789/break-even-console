/* functions/[[path]].js — SPA shell catch-all.
   THE FILE NAME IS THE ROUTE: saved as anything else it answers only that
   path and every unknown URL 404s again (which is what scrapers then cache).
   /api/* is handed to the store Function; real assets are served as-is;
   a missing FILE (has an extension) stays a 404 so the console's own probes
   and exports never receive HTML at 200; everything else is the shell.
   Every await and return lives inside onRequest — never at top level.      */
const SEC = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "permissions-policy": "camera=(), microphone=(), geolocation=()"
};
const PLAIN = { "content-type": "text/plain; charset=utf-8" };

export async function onRequest(context) {
  const request = context.request, env = context.env;
  const url = new URL(request.url);

  if (url.pathname === "/api" || url.pathname.indexOf("/api/") === 0) return context.next();

  if (request.method !== "GET" && request.method !== "HEAD")
    return new Response("Method Not Allowed", {
      status: 405,
      headers: Object.assign({ allow: "GET, HEAD" }, SEC)
    });

  let asset = null;
  try { asset = await env.ASSETS.fetch(request); } catch (e) { asset = null; }
  if (asset && asset.status !== 404) return asset;

  const ext = (url.pathname.match(/\.([a-z0-9]+)$/i) || [])[1] || "";
  if (ext && ext !== "html" && ext !== "htm")
    return new Response("Not Found", {
      status: 404,
      headers: Object.assign({ "cache-control": "no-store" }, PLAIN, SEC)
    });

  let index = null;
  try {
    index = await env.ASSETS.fetch(new Request(new URL("/", url).toString(), { method: "GET" }));
  } catch (e) { index = null; }

  if (!index || index.status !== 200)
    return new Response("Build broken: /index.html is missing from this deployment.", {
      status: 500,
      headers: Object.assign(PLAIN, SEC)
    });

  return new Response(index.body, {
    status: 200,
    headers: Object.assign(
      { "content-type": "text/html; charset=utf-8", "cache-control": "no-store, max-age=0" },
      SEC
    )
  });
}
