// Runs every overlay test; exits non-zero if any fails. Usage: npm test
const { spawnSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const files = fs.readdirSync(path.join(__dirname, "unit")).filter((f) => f.endsWith(".test.cjs")).map((f) => path.join(__dirname, "unit", f));
files.push(path.join(__dirname, "audit", "clickable.cjs"), path.join(__dirname, "audit", "empty-space.cjs"));
// Live sync with several windows (App + browsers / Chrome profiles) against the real sync worker.
files.push(path.join(__dirname, "multiclient", "run.cjs"));
let failed = 0;
for (const f of files) {
  const r = spawnSync(process.execPath, [f], { encoding: "utf8" });
  const out = (r.stdout || "") + (r.stderr || "");
  const isAudit = f.includes(`${path.sep}audit${path.sep}`);
  if (r.status !== 0) { failed++; console.log(`\n✗ ${path.basename(f)}\n${out}`); }
  else console.log(`✓ ${path.basename(f)}${isAudit ? "" : "  " + out.trim().split("\n").pop()}`);
}
console.log(failed ? `\n${failed} test file(s) failed` : "\nAll tests passed");
process.exitCode = failed ? 1 : 0;
