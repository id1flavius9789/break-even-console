const KEY = "published";
const MAX = 20 * 1024 * 1024;
const JH = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store, max-age=0" };

function json(body, status) { return new Response(JSON.stringify(body), { status: status || 200, headers: JH }); }
function kv(env) { return env && env.GTE_DATA ? null : { ok: false, code: "NO_KV", status: 500, error: "KV namespace GTE_DATA is not bound to this project." }; }
function auth(req, env) {
  const want = env && env.ADMIN_TOKEN;
  if (!want) return { ok: false, code: "NO_TOKEN", status: 503, error: "ADMIN_TOKEN secret is not set on this Pages project." };
  if ((req.headers.get("x-admin-token") || "") !== want) return { ok: false, code: "BAD_TOKEN", status: 401, error: "The token did not match the secret." };
  return { ok: true };
}

export async function onRequestGet(context) {
  const bad = kv(context.env); if (bad) return json(bad, bad.status);
  let raw = null;
  try { raw = await context.env.GTE_DATA.get(KEY, "text"); }
  catch (e) { return json({ ok: false, code: "KV_READ", error: String(e && e.message || e) }, 500); }
  if (!raw) return json({ ok: true, data: null });
  try { return json({ ok: true, data: JSON.parse(raw) }); }
  catch (e) { return json({ ok: false, code: "KV_CORRUPT", error: "Stored payload is not valid JSON. Republish." }, 500); }
}

export async function onRequestPost(context) {
  const bad = kv(context.env); if (bad) return json(bad, bad.status);
  const a = auth(context.request, context.env); if (!a.ok) return json(a, a.status);
  return json({ ok: true, verified: true });
}

export async function onRequestPut(context) {
  const bad = kv(context.env); if (bad) return json(bad, bad.status);
  const a = auth(context.request, context.env); if (!a.ok) return json(a, a.status);
  let text = "";
  try { text = await context.request.text(); } catch (e) { return json({ ok: false, code: "BAD_BODY", error: "Body unreadable." }, 400); }
  if (!text) return json({ ok: false, code: "BAD_BODY", error: "Empty body." }, 400);
  if (text.length > MAX) return json({ ok: false, code: "TOO_BIG", error: "Payload exceeds 20 MB. Remove pictures or project files." }, 413);
  let p;
  try { p = JSON.parse(text); } catch (e) { return json({ ok: false, code: "BAD_JSON", error: "Body is not JSON." }, 400); }
  if (!p || typeof p !== "object" || !p.state || typeof p.state !== "object")
    return json({ ok: false, code: "BAD_SHAPE", error: "Payload must carry a state object." }, 400);
  p.build = String(p.build || "unknown");
  p.at = p.at || new Date().toISOString();
  try { await context.env.GTE_DATA.put(KEY, JSON.stringify(p)); }
  catch (e) { return json({ ok: false, code: "KV_WRITE", error: String(e && e.message || e) }, 500); }
  return json({ ok: true, at: p.at, build: p.build, bytes: text.length });
}

export async function onRequestDelete(context) {
  const bad = kv(context.env); if (bad) return json(bad, bad.status);
  const a = auth(context.request, context.env); if (!a.ok) return json(a, a.status);
  try { await context.env.GTE_DATA.delete(KEY); }
  catch (e) { return json({ ok: false, code: "KV_DELETE", error: String(e && e.message || e) }, 500); }
  return json({ ok: true, deleted: true });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: { allow: "GET, POST, PUT, DELETE" } });
}
