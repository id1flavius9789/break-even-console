// functions/[[path]].js — SPA shell catch-all for Cloudflare Pages.
// THE FILE NAME IS THE ROUTE: saved as data.js it answers /data only and
// every unknown path 404s again (which is what Facebook then caches).
const PLAIN = { 'content-type': 'text/plain; charset=utf-8' };
const SEC = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin'
};

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);

  // 1 · the KV-backed store owns /api/* — the more specific Function
  //     (functions/api/data.js) wins; context.next() hands over to it.
  if (url.pathname === '/api' || url.pathname.indexOf('/api/') === 0) return context.next();

  if (request.method !== 'GET' && request.method !== 'HEAD')
    return new Response('Method Not Allowed', { status: 405, headers: Object.assign({ allow: 'GET, HEAD' }, SEC) });

  // 2 · real assets first: check.html, samples, published csv, png…
  let asset = null;
  try { asset = await env.ASSETS.fetch(request); } catch (e) { asset = null; }
  if (asset && asset.status !== 404) return asset;

  // 3 · a missing FILE stays a 404. why: the console's self-test fetches
  //     /samples/<name>.csv and trusts res.ok; serving the shell at 200 for
  //     a missing csv turns a clean "absent" into parsed HTML. Facebook
  //     never asks for .csv — it asks for /, /index.html and query variants.
  const ext = (url.pathname.match(/\.([a-z0-9]+)$/i) || [])[1] || '';
  if (ext && ext !== 'html' && ext !== 'htm')
    return new Response('Not Found', { status: 404, headers: Object.assign({ 'cache-control': 'no-store' }, PLAIN, SEC) });

  // 4 · everything else (/, /index.html, /home, mangled share URLs) is the console.
  const index = await env.ASSETS.fetch(new Request(new URL('/', url).toString(), { method: 'GET' }));
  if (!index || index.status !== 200)
    // never serve a 404/500 body at 200 — that is precisely the payload
    // Facebook's scraper holds for days.
    return new Response('Build broken: /index.html missing from this deployment.', { status: 500, headers: Object.assign(PLAIN, SEC) });

  return new Response(index.body, {
    status: 200,
    headers: Object.assign({ 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store, max-age=0' }, SEC)
  });
}
