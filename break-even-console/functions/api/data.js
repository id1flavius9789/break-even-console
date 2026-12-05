const KEY = 'live';

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store, no-cache, must-revalidate, max-age=0',
      'pragma': 'no-cache',
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET,PUT,DELETE,OPTIONS',
      'access-control-allow-headers': 'content-type,x-admin-token'
    }
  });
}

export async function onRequest(context) {
  const { request, env } = context;

  if (request.method === 'OPTIONS') return json({ ok: true }, 204);

  if (!env.GTE_DATA) {
    return json({ ok: false, code: 'NO_KV', error: 'KV binding GTE_DATA is missing. Pages → Settings → Functions → KV namespace bindings.' }, 501);
  }

  if (request.method === 'GET') {
    const raw = await env.GTE_DATA.get(KEY);
    if (!raw) return json({ ok: true, empty: true, data: null });
    try { return json({ ok: true, empty: false, data: JSON.parse(raw) }); }
    catch (e) { return json({ ok: false, code: 'CORRUPT', error: 'Stored payload is corrupt. Publish again to replace it.' }, 500); }
  }

  const token = request.headers.get('x-admin-token') || '';
  if (!env.ADMIN_TOKEN) return json({ ok: false, code: 'NO_TOKEN', error: 'ADMIN_TOKEN secret is not set on the Pages project.' }, 501);
  if (token !== env.ADMIN_TOKEN) return json({ ok: false, code: 'BAD_TOKEN', error: 'Wrong admin token.' }, 401);

  if (request.method === 'DELETE') {
    await env.GTE_DATA.delete(KEY);
    return json({ ok: true, wiped: true });
  }

  if (request.method === 'PUT') {
    let body;
    try { body = await request.json(); }
    catch (e) { return json({ ok: false, code: 'BAD_JSON', error: 'Body is not JSON.' }, 400); }
    if (!body || !body.at) return json({ ok: false, code: 'NO_STAMP', error: 'Payload carries no timestamp.' }, 400);
    const text = JSON.stringify(body);
    if (text.length > 24 * 1024 * 1024) return json({ ok: false, code: 'TOO_BIG', error: 'Payload over 24 MB.' }, 413);
    await env.GTE_DATA.put(KEY, text);
    return json({ ok: true, replaced: true, bytes: text.length, at: body.at });
  }

  return json({ ok: false, code: 'METHOD', error: 'Method not allowed.' }, 405);
}