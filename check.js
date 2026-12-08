/* check.js — deploy gate for BUILD 25-01.
   usage:  node check.js                     checks index.html + functions + rules files
           node check.js some/file.html      checks that file only
   Exits 1 if anything fails, and prints the exact offending line with context,
   so a SyntaxError is named before it ever reaches a browser.                */
const fs = require("fs"), path = require("path"), vm = require("vm");

let targets = process.argv.slice(2);
if (!targets.length) {
  targets = ["index.html"];
  ["functions/api/data.js", "functions/[[path]].js", "_redirects", "_headers", "check.html"]
    .forEach(f => { if (fs.existsSync(f)) targets.push(f); });
}

let failures = 0;

function ctx(src, line) {
  const L = src.split("\n");
  const out = [];
  for (let i = Math.max(0, line - 3); i < Math.min(L.length, line + 2); i++)
    out.push("  " + (i + 1 === line ? ">" : " ") + " " + (i + 1) + " | " + L[i]);
  return out.join("\n");
}
function compile(code, label, startLine) {
  try { new vm.Script(code, { filename: label }); return true; }
  catch (e) {
    failures++;
    const m = /:(\d+)/.exec(e.stack || "");
    const rel = m ? +m[1] : null;
    const abs = rel ? startLine + rel - 1 : null;
    console.log("FAIL  " + label + "  " + e.message + (abs ? "  (file line " + abs + ")" : ""));
    if (abs) console.log(ctx(code.split("\n").slice(0, 0).join("\n") || code, rel || 1));
    return false;
  }
}
function checkHtml(file) {
  const src = fs.readFileSync(file, "utf8");
  const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let m, n = 0;
  while ((m = re.exec(src))) {
    if (/\bsrc\s*=/i.test(m[1])) continue;
    n++;
    const code = m[2];
    const start = src.slice(0, m.index + m[0].indexOf(code)).split("\n").length;
    if (compile(code, file + " [inline block " + n + "]", start))
      console.log("ok    " + file + " [inline block " + n + "]  (" + code.split("\n").length + " lines)");
  }
  if (!n) { console.log("note  " + file + " has no inline script blocks"); }
}
function checkJs(file) {
  const src = fs.readFileSync(file, "utf8");
  if (compile(src, file, 1)) console.log("ok    " + file + "  (" + src.split("\n").length + " lines)");
}
function checkRedirects(file) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((l, i) => {
    const t = l.trim();
    if (!t || t.charAt(0) === "#") return;
    const f = t.split(/\s+/);
    if (f.length < 2 || f.length > 3 || f[0].charAt(0) !== "/") {
      failures++; console.log("FAIL  " + file + ":" + (i + 1) + "  bad redirect line: " + t);
    } else if (f.length === 3 && !/^(200|30[1278]|40[345])$/.test(f[2])) {
      failures++; console.log("FAIL  " + file + ":" + (i + 1) + "  bad status: " + f[2]);
    }
  });
  console.log("ok    " + file);
}
function checkHeaders(file) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  let inBlock = false;
  lines.forEach((l, i) => {
    if (!l.trim()) return;
    const isPath = /^\/\S*\s*$/.test(l.trim());
    const isHdr = /^\s*[A-Za-z][A-Za-z-]*\s*:/.test(l);
    if (isPath) { inBlock = true; return; }
    if (isHdr) { if (!inBlock) { failures++; console.log("FAIL  " + file + ":" + (i + 1) + "  header before any path block"); } return; }
    failures++; console.log("FAIL  " + file + ":" + (i + 1) + "  unparseable line: " + l.trim());
  });
  console.log("ok    " + file);
}

targets.forEach(t => {
  const f = path.normalize(t);
  if (!fs.existsSync(f)) { console.log("note  missing (skipped): " + f); return; }
  const base = path.basename(f).toLowerCase();
  if (base.endsWith(".html")) checkHtml(f);
  else if (base.endsWith(".js")) checkJs(f);
  else if (base === "_redirects") checkRedirects(f);
  else if (base === "_headers") checkHeaders(f);
  else console.log("note  unsupported type, skipped: " + f);
});

console.log(failures ? "\n" + failures + " problem(s) — fix before deploying." : "\nAll checks passed. Safe to deploy.");
process.exit(failures ? 1 : 0);
