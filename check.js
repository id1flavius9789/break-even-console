/* check.js — deploy gate. Build-agnostic: it reads the build out of index.html.
   usage:  node check.js                checks index.html + functions + rules
           node check.js some/file.html checks that file only
   Exit 1 on any failure, and names the offending file line with context.     */
const fs = require("fs"), path = require("path"), vm = require("vm");

let targets = process.argv.slice(2);
if (!targets.length) {
  targets = ["index.html"];
  ["functions/api/data.js", "functions/[[path]].js", "_redirects", "_headers", "check.html"]
    .forEach(f => { if (fs.existsSync(f)) targets.push(f); });
}
let failures = 0, servedBuild = null;
const fail = m => { failures++; console.log("FAIL  " + m); };
const ok = m => console.log("ok    " + m);
const note = m => console.log("note  " + m);

function ctx(src, line) {
  const L = src.split("\n"), out = [];
  for (let i = Math.max(1, line - 3); i <= Math.min(L.length, line + 2); i++)
    out.push("  " + (i === line ? ">" : " ") + " " + String(i).padStart(5) + " | " + L[i - 1]);
  return out.join("\n");
}
/* a unique filename token means the line number is unambiguous on any OS */
function compile(code, label, startLine, token) {
  try { new vm.Script(code, { filename: token }); return true; }
  catch (e) {
    const m = new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ":(\\d+)").exec(e.stack || "");
    const rel = m ? +m[1] : null, abs = rel && startLine != null ? startLine + rel - 1 : null;
    fail(label + "  " + e.message + (abs ? "  (file line " + abs + ")" : ""));
    if (rel) console.log(ctx(code, rel));
    return false;
  }
}
function checkHtml(file) {
  const src = fs.readFileSync(file, "utf8");
  const opens = (src.match(/<script\b/gi) || []).length, closes = (src.match(/<\/script>/gi) || []).length;
  if (opens !== closes) fail(file + "  " + opens + " <script> open, " + closes + " close — a part is missing or doubled");
  ["</body>", "</html>"].forEach(t => { if (src.indexOf(t) < 0) fail(file + "  missing " + t); });
  const bm = /\bBUILD\s*=\s*"([0-9][0-9.\-]*)"/.exec(src);
  if (bm && path.basename(file).toLowerCase() === "index.html") { servedBuild = bm[1]; ok(file + "  declares BUILD " + bm[1]); }
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m, n = 0;
  while ((m = re.exec(src))) {
    if (/\bsrc\s*=/i.test(m[1])) continue;
    n++;
    const code = m[2], start = src.slice(0, m.index + m[0].indexOf(code)).split("\n").length;
    if (compile(code, file + " [inline block " + n + "]", start, "__blk" + n + "__"))
      ok(file + " [inline block " + n + "]  (" + code.split("\n").length + " lines)");
  }
  if (!n) fail(file + "  no inline script — the app did not land");
  const seen = {};
  const dre = /^[ \t]*var\s+([A-Za-z_$][\w$]*)\s*=/gm;
  let d;
  while ((d = dre.exec(src))) {
    if (!/^(DEF|S|POS|PI|MET|BR|BUILD|KEY|PK|PAGES|BIZ|DET|WIN|FB)$/.test(d[1])) continue;
    (seen[d[1]] = seen[d[1]] ||
