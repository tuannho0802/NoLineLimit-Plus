// Minimal test runner (no dependencies).
let failed = 0, passed = 0, cur = "";
module.exports = {
  test(name, fn) {
    cur = name;
    try { fn(); } catch (e) { failed++; console.log(`FAIL ${name}: ${e.stack || e}`); }
  },
  ok(cond, msg) { if (cond) passed++; else { failed++; console.log(`FAIL ${cur}: ${msg || "assertion"}`); } },
  eq(a, b, msg) { module.exports.ok(a === b, `${msg || ""} expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`); },
  done() {
    console.log(`${require("path").basename(process.argv[1])}: ${passed} passed, ${failed} failed`);
    if (failed) process.exitCode = 1;
  },
};
