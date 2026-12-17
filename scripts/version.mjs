#!/usr/bin/env node
// One place to read / change the app version.
//   node scripts/version.mjs            → print the version and check every file agrees
//   node scripts/version.mjs set 1.0.2  → write it to package.json, package-lock.json (if any),
//                                         Cargo.toml and Cargo.lock
// Source of truth: "version" in the root package.json (the release workflow reads it too).

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const rel = (p) => path.join(root, p);
const CRATE = "tv-draw-injector";

function read(p) {
  return fs.existsSync(rel(p)) ? fs.readFileSync(rel(p), "utf8") : null;
}

function versions() {
  const out = {};
  const pkg = read("package.json");
  if (pkg) out["package.json"] = JSON.parse(pkg).version;
  const lock = read("package-lock.json");
  if (lock) {
    const l = JSON.parse(lock);
    out["package-lock.json"] = l.version ?? l.packages?.[""]?.version;
  }
  const cargo = read("Cargo.toml");
  if (cargo) out["Cargo.toml"] = (cargo.match(/^version\s*=\s*"([^"]+)"/m) || [])[1];
  const cargoLock = read("Cargo.lock");
  if (cargoLock) {
    const m = cargoLock.match(new RegExp(`\\[\\[package\\]\\]\\s*\\nname = "${CRATE}"\\s*\\nversion = "([^"]+)"`));
    out["Cargo.lock"] = m ? m[1] : undefined;
  }
  return out;
}

function set(v) {
  if (!/^\d+\.\d+\.\d+$/.test(v)) {
    console.error(`"${v}" is not X.Y.Z`);
    process.exit(1);
  }
  const pkg = JSON.parse(read("package.json"));
  pkg.version = v;
  fs.writeFileSync(rel("package.json"), JSON.stringify(pkg, null, 2) + "\n");
  const lock = read("package-lock.json");
  if (lock) {
    const l = JSON.parse(lock);
    l.version = v;
    if (l.packages && l.packages[""]) l.packages[""].version = v;
    fs.writeFileSync(rel("package-lock.json"), JSON.stringify(l, null, 2) + "\n");
  }
  const cargo = read("Cargo.toml");
  fs.writeFileSync(rel("Cargo.toml"), cargo.replace(/^version\s*=\s*"[^"]+"/m, `version = "${v}"`));
  const cargoLock = read("Cargo.lock");
  if (cargoLock) {
    fs.writeFileSync(
      rel("Cargo.lock"),
      cargoLock.replace(new RegExp(`(\\[\\[package\\]\\]\\s*\\nname = "${CRATE}"\\s*\\nversion = ")[^"]+(")`), `$1${v}$2`)
    );
  }
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === "set") set(arg);
const all = versions();
const want = all["package.json"];
let ok = true;
for (const [file, v] of Object.entries(all)) {
  const same = v === want;
  ok &&= same;
  console.log(`${same ? "✓" : "✗"} ${file.padEnd(18)} ${v ?? "(not found)"}`);
}
if (!ok) {
  console.error(`\nVersions differ. Fix with: node scripts/version.mjs set ${want}`);
  process.exit(1);
}
console.log(`\nVersion ${want}${cmd === "set" ? " written. Next: npm --prefix overlay run build, commit, push with [release]." : ""}`);
