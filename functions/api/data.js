/* functions/api/data.js — published-state store for BUILD 25-01.
   GET    /api/data   public, no-store      -> { ok:true, data: payload|null }
   PUT    /api/data   x-admin-token required-> stores {build, at, state}
   DELETE /api/data   x-admin-token required-> clears
   KV binding name: GTE_DATA.  Secret name:  ADMIN_TOKEN.            */
const KEY = "published";
const MAX_BYTES = 20 * 1024 * 1024;

function json(body, status) {
  return new Response(JSON.stringify(body), {
    status: status || 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store, max-age=0"
    }
  });
}
function authorised(request, env) {
  const want = env && env.ADMIN_TOKEN;
  const got = request.headers.get("x-admin-token") || "";
  if (!want) return { ok: false, code: "NO_TOKEN", status: 503, error: "ADMIN_TOKEN secret is not set on this Pages project." };
  if (got !== want) return { ok: false, code: "BAD_TOKEN", status: 401, error: "The owner token did not match the secret." };
  return { ok: true };
}
function kv(env) {
  return env && env.GTE_DATA ? null : { ok: false, code: "NO_KV", status: 500, error: "KV namespace GTE_DATA is not bound to this project." };
}

export async function onRequestGet(context) {
  const bad = kv(context.env); if (bad) return json(bad, bad.status);
  let raw = null;
  try { raw = await context.env.GTE_DATA.get(KEY, "text"); }
  catch (e) { return json({ ok: false, code: "KV_READ", error: String(e && e.message || e) }, 500); }
  if (!raw) return json({ ok: true, data: null });
  try { return json({ ok: true, data: JSON.parse(raw) }); }
  catch (e) { return json({ ok: false, code: "KV_CORRUPT", error: "The stored payload is not valid JSON. Republish from the console." }, 500); }
}

export async function onRequestPut(context) {
  const bad = kv(context.env); if (bad) return json(bad, bad.status);
  const auth = authorised(context.request, context.env);
  if (!auth.ok) return json(auth, auth.status);
  let text = "";
  try { text = await context.request.text(); }
  catch (e) { return json({ ok: false, code: "BAD_BODY", error: "The request body could not be read." }, 400); }
  if (!text) return json({ ok: false, code: "BAD_BODY", error: "Empty body." }, 400);
  if (text.length > MAX_BYTES) return json({ ok: false, code: "TOO_BIG", error: "Payload exceeds the 20 MB store limit. Remove pictures and republish." }, 413);
  let payload;
  try { payload = JSON.parse(text); }
  catch (e) { return json({ ok: false, code: "BAD_JSON", error: "Body is not JSON." }, 400); }
  if (!payload || typeof payload !== "object" || !payload.state || typeof payload.state !== "object")
    return json({ ok: false, code: "BAD_SHAPE", error: "Payload must carry a state object (the console's packState output)." }, 400);
  payload.build = String(payload.build || "unknown");
  payload.at = payload.at || new Date().toISOString();
  try { await context.env.GTE_DATA.put(KEY, JSON.stringify(payload)); }
  catch (e) { return json({ ok: false, code: "KV_WRITE", error: String(e && e.message || e) }, 500); }
  return json({ ok: true, at: payload.at, build: payload.build, bytes: text.length });
}

export async function onRequestDelete(context) {
  const bad = kv(context.env); if (bad) return json(bad, bad.status);
  const auth = authorised(context.request, context.env);
  if (!auth.ok) return json(auth, auth.status);
  try { await context.env.GTE_DATA.delete(KEY); }
  catch (e) { return json({ ok: false, code: "KV_DELETE", error: String(e && e.message || e) }, 500); }
  return json({ ok: true, deleted: true });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { allow: "GET, PUT, DELETE" } });
}
