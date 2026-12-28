// Runs the multi-client live-sync scenarios, each in its own Node process (the fake clock is
// process-wide), several at a time.
//
//   node overlay/test/multiclient/run.cjs                 all scenarios
//   node overlay/test/multiclient/run.cjs 3a 4 random     only ids / groups that start with these
//   node overlay/test/multiclient/run.cjs --trace         print the event trace of failing scenarios
//   node overlay/test/multiclient/run.cjs --json out.json write the results as JSON
//   SRC=/path/to/overlay/src WORKER_SRC=/path/to/worker/src node .../run.cjs   test another copy
"use strict";
const path = require("path");
const os = require("os");
const fs = require("fs");
const { spawn } = require("child_process");

async function runOne(id) {
  const S = require("./sim.cjs");
  const { scenarios } = require("./scenarios.cjs");
  const sc = scenarios.find((s) => s.id === id);
  const checks = [];
  const ck = (name, ok, detail) => checks.push({ name, ok: !!ok, detail: ok ? "" : String(detail || "") });
  let sim = null, error = null;
  try {
    sim = await S.createSim();
    await sc.run(sim, ck);
  } catch (e) {
    error = (e && e.stack) || String(e);
  }
  const out = {
    id, group: sc.group, title: sc.title,
    pass: !error && checks.length > 0 && checks.every((c) => c.ok),
    checks, error,
    trace: sim ? sim.trace : [],
    server: sim ? sim.server.log.map((l) => `${((l.t - sim.t0) / 1000).toFixed(2)}s ${l.who} ${l.method} ${l.path.replace(/^\/sync\/?/, "") || "(create)"} -> ${l.status}${l.version != null ? ` v${l.version}` : ""}${l.expectedVersion != null ? ` (expected v${l.expectedVersion})` : ""}`) : [],
  };
  process.stdout.write("@@RESULT@@" + JSON.stringify(out) + "\n");
}

async function main() {
  const args = process.argv.slice(2);
  if (args[0] === "--one") return runOne(args[1]);
  const showTrace = args.includes("--trace");
  const traceAll = args.includes("--trace-all");
  const jsonIdx = args.indexOf("--json");
  const jsonOut = jsonIdx >= 0 ? args[jsonIdx + 1] : null;
  const filters = args.filter((a, i) => !a.startsWith("--") && !(jsonIdx >= 0 && i === jsonIdx + 1));
  const { scenarios } = require("./scenarios.cjs");
  const todo = scenarios.filter((s) => !filters.length || filters.some((f) => s.id.startsWith(f) || s.group === f));
  const results = [];
  let next = 0;
  const workers = Math.max(1, Math.min(os.cpus().length, 8));
  const runChild = (sc) => new Promise((resolve) => {
    const ch = spawn(process.execPath, [__filename, "--one", sc.id], { env: process.env });
    let out = "", err = "";
    ch.stdout.on("data", (d) => (out += d));
    ch.stderr.on("data", (d) => (err += d));
    ch.on("close", () => {
      const line = out.split("\n").find((l) => l.startsWith("@@RESULT@@"));
      if (line) resolve(JSON.parse(line.slice(10)));
      else resolve({ id: sc.id, group: sc.group, title: sc.title, pass: false, checks: [], error: err || out || "no result", trace: [], server: [] });
    });
  });
  await Promise.all(Array.from({ length: workers }, async () => {
    while (next < todo.length) {
      const sc = todo[next++];
      results.push(await runChild(sc));
    }
  }));
  const order = new Map(scenarios.map((s, i) => [s.id, i]));
  results.sort((a, b) => order.get(a.id) - order.get(b.id));
  let failed = 0;
  for (const r of results) {
    if (!r.pass) failed++;
    console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.id.padEnd(4)} ${r.title}`);
    for (const c of r.checks) if (!c.ok) console.log(`        x ${c.name}${c.detail ? `\n            ${c.detail}` : ""}`);
    if (r.error) console.log(`        ! ${String(r.error).split("\n").slice(0, 4).join("\n          ")}`);
    if ((!r.pass && showTrace) || traceAll) {
      for (const t of r.trace) console.log(`            ${t}`);
      console.log("          server log:");
      for (const t of r.server) console.log(`            ${t}`);
    }
  }
  console.log(`\n${results.length - failed}/${results.length} scenarios passed (source: ${require("./sim.cjs").SRC})`);
  if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify(results, null, 2));
  process.exitCode = failed ? 1 : 0;
}
main().catch((e) => { console.error(e); process.exit(2); });
