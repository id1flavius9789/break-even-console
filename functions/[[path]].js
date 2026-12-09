/* functions/[[path]].js — SPA shell catch-all for Cloudflare Pages.
   THE FILE NAME IS THE ROUTE. Saved under any other name it answers only
   that path, and every unknown URL 404s again — which is what scrapers cache.

   Order of operations:
     /api and /api/*  -> hand to functions/api/data.js via context.next()
     non-GET/HEAD     -> 405
     real asset       -> served as-is
     missing FILE     -> 404 plain text (has an extension, not .html/.htm)
     anything else    -> index.html at 200, so deep links and scraper
                         mangles land on the console instead of a 404.

   Every await and every return lives inside onRequest. Nothing is at top
   level: a top-level await makes this an ES module, and a top-level return
   is illegal in one — that is the build error this file exists to avoid. */

const SEC = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "permissions-policy": "camera=(), microphone=(), geolocation=()"
};
const PLAIN = { "content-type": "text/plain; charset=utf-8" };
const SHELL = { "content-type": "text/html; charset=utf-8", "cache-control": "no-store, max-age=0" };

export async function onRequest(context) {
  const request = context.request;
  const env = context.env;
  const url = new URL(request.url);

  /* 1 — the store owns /api. Never swallow it. */
  if (url.pathname === "/api" || url.pathname.indexOf("/api/") === 0) {
    return context.next();
  }

  /* 2 — this Function only reads. */
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: Object.assign({ allow: "GET, HEAD" }, SEC)
    });
  }

  const isHead = request.method === "HEAD";
  const assets = env && env.ASSETS ? env.ASSETS : null;

  /* 3 — a real file wins. check.html, og.png, robots.txt, anything present. */
  if (assets) {
    let asset = null;
    try { asset = await assets.fetch(request); } catch (e) { asset = null; }
    if (asset && asset.status !== 404) return asset;
  }

  /* 4 — a missing FILE stays missing. The console probes /samples/*.csv and
         exports by URL; HTML at 200 would blind both. */
  const ext = (url.pathname.match(/\.([a-z0-9]+)$/i) || [])[1] || "";
  if (ext && ext !== "html" && ext !== "htm") {
    return new Response("Not Found", {
      status: 404,
      headers: Object.assign({ "cache-control": "no-store" }, PLAIN, SEC)
    });
  }

  /* 5 — everything else is the shell. */
  let index = null;
  if (assets) {
    try {
      index = await assets.fetch(new Request(new URL("/", url).toString(), { method: "GET" }));
    } catch (e) { index = null; }
  }

  if (!index || index.status !== 200) {
    return new Response(
      "Build broken: /index.html is missing from this deployment, or the ASSETS binding is unavailable.",
      { status: 500, headers: Object.assign({ "cache-control": "no-store" }, PLAIN, SEC) }
    );
  }

  return new Response(isHead ? null : index.body, {
    status: 200,
    headers: Object.assign({}, SHELL, SEC)
  });
}
