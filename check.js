function checkJs(file) {
  const src = fs.readFileSync(file, "utf8");
  const isFn = file.replace(/\\/g, "/").indexOf("functions/") === 0;
  if (!isFn) {
    if (compile(src, file, 1, "__js__")) ok(file + "  (" + src.split("\n").length + " lines)");
    return;
  }
  let depth = 0, q = null, line = 1, bad = [], neg = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === "\n") { line++; continue; }
    if (q) { if (c === q && src[i - 1] !== "\\") q = null; continue; }
    if (c === '"' || c === "'" || c === "`") { q = c; continue; }
    if (c === "/" && src[i + 1] === "/") { while (i < src.length && src[i] !== "\n") i++; line++; continue; }
    if (c === "/" && src[i + 1] === "*") {
      const e = src.indexOf("*/", i + 2), end = e < 0 ? src.length : e + 2;
      line += (src.slice(i, end).match(/\n/g) || []).length; i = end - 1; continue;
    }
    if (c === "{") { depth++; continue; }
    if (c === "}") { depth--; if (depth < 0) neg = true; continue; }
    if (/[A-Za-z_$]/.test(c) && !/[A-Za-z0-9_$]/.test(src[i - 1] || "")) {
      const m = /^(return|await|yield)\b/.exec(src.slice(i));
      if (m && depth === 0) bad.push(line + "  top-level " + m[1]);
      while (i < src.length && /[A-Za-z0-9_$]/.test(src[i])) i++;
      i--;
    }
  }
  if (neg) fail(file + "  closing brace without an opener");
  if (depth !== 0) fail(file + "  " + Math.abs(depth) + " unbalanced brace(s) — a block is " + (depth > 0 ? "never closed" : "closed twice"));
  if (q) fail(file + "  unterminated string literal");
  bad.forEach(b => fail(file + ":" + b + " — wrap it in export async function onRequest(context) { … }"));
  if (!/export\s+(async\s+)?function\s+onRequest/.test(src))
    fail(file + "  exports no onRequest handler — Pages will never run it");
  if (path.basename(file) === "[[path]].js" && src.indexOf("context.next()") < 0)
    fail(file + "  never calls context.next() — /api/* will be swallowed by the shell");
  if (!bad.length && depth === 0 && !neg && !q)
    ok(file + "  (" + src.split("\n").length + " lines, module)");
}
