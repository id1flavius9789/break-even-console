  let index = null;
  try { index = await env.ASSETS.fetch(new Request(new URL("/", url).toString(), { method: "GET" })); }
  catch (e) { index = null; }
  if (!index || index.status !== 200)
    return new Response("Build broken: /index.html is missing from this deployment.", { status: 500, headers: Object.assign(PLAIN, SEC) });
