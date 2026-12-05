export async function onRequest(context) {
  const request = context.request;
  const env = context.env;
  const url = new URL(request.url);

  if (url.pathname.indexOf('/api/') === 0) return context.next();

  let asset;
  try { asset = await env.ASSETS.fetch(request); }
  catch (e) { asset = null; }

  if (asset && asset.status !== 404) return asset;

  const root = new URL('/', url);
  const index = await env.ASSETS.fetch(new Request(root.toString(), { method: 'GET' }));

  return new Response(index.body, {
    status: 200,
    headers: {
      'content-type': 'text/html; charset=utf-8',
      'cache-control': 'no-store, max-age=0'
    }
  });
}
