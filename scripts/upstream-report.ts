#!/usr/bin/env bun

// Reports what changed in cursor/plugins pstack since the baseline in UPSTREAM, for a manual port. Read-only: it
// never writes files and never fetches.
// Usage: bun scripts/upstream-report.ts <cursor-plugins checkout> [ref, default origin/HEAD]

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const [checkout, ref = "origin/HEAD"] = process.argv.slice(2);
if (!checkout || !existsSync(join(checkout, ".git"))) {
  console.error("usage: bun scripts/upstream-report.ts <cursor-plugins checkout> [ref]");
  process.exit(2);
}

function git(...args: string[]): string {
  const run = Bun.spawnSync(["git", "-C", checkout, ...args]);
  if (run.exitCode !== 0) throw new Error(`git ${args.join(" ")}: ${run.stderr.toString().trim()}`);
  return run.stdout.toString();
}

const lines = (text: string) => text.split("\n").filter(Boolean);
const baseline = readFileSync(join(ROOT, "UPSTREAM"), "utf8").match(/^Source baseline: .* @ ([0-9a-f]{40})$/m)?.[1];
if (!baseline) throw new Error("UPSTREAM has no 'Source baseline: ... @ <sha>' line");
const target = git("rev-parse", ref).trim();
const version = (rev: string) => JSON.parse(git("show", `${rev}:pstack/plugin.json`)).version as string;
const upstreamSkills = (rev: string) => lines(git("ls-tree", "-d", "--name-only", `${rev}:pstack/skills`));

const before = upstreamSkills(baseline);
const after = upstreamSkills(target);
const local = readdirSync(join(ROOT, "skills")).filter((name) => existsSync(join(ROOT, "skills", name, "SKILL.md")));
const vendored = local.filter((name) => before.includes(name));
const adapter = readFileSync(join(ROOT, "skills", "pstack-omp", "SKILL.md"), "utf8");
const notShipped = adapter.slice(adapter.indexOf("\n## Skills not shipped\n"));

console.log(`# pstack ${version(baseline)} (${baseline.slice(0, 7)}) -> ${version(target)} (${target.slice(0, 7)})\n`);

console.log("## Shipped skills changed upstream\n");
for (const name of vendored) {
  const path = `pstack/skills/${name}`;
  if (!after.includes(name)) {
    console.log(`- ${name}: removed upstream`);
    continue;
  }
  const stat = git("diff", "--shortstat", baseline, target, "--", path).trim();
  if (!stat) continue;
  const files = lines(git("diff", "--name-status", "--diff-filter=ADR", baseline, target, "--", path));
  console.log(`- ${name}: ${stat}${files.map((file) => `\n  - ${file.replaceAll("\t", " ").replaceAll(`${path}/`, "")}`).join("")}`);
}

console.log("\n## Local edits to vendored files (differ from the baseline)\n");
for (const name of vendored) {
  const tree = new Map(
    lines(git("ls-tree", "-r", baseline, `pstack/skills/${name}`)).map((row) => {
      const [meta, path] = row.split("\t");
      return [path.slice(`pstack/skills/${name}/`.length), meta.split(" ")[2]];
    }),
  );
  const dir = join(ROOT, "skills", name);
  const files = readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
    .filter((path) => !path.split("/").includes("node_modules") && !path.endsWith("bun.lock"));
  for (const path of files) {
    const body = readFileSync(join(dir, path));
    const blob = createHash("sha1").update(`blob ${body.length}\0`).update(body).digest("hex");
    if (tree.get(path) !== blob) console.log(`- skills/${name}/${path}${tree.has(path) ? "" : " (not in baseline)"}`);
    tree.delete(path);
  }
  for (const path of tree.keys()) {
    if (!path.endsWith("bun.lock")) console.log(`- skills/${name}/${path} (deleted locally)`);
  }
}

console.log("\n## Upstream skill set\n");
for (const name of after.filter((name) => !before.includes(name))) console.log(`- added: ${name}`);
for (const name of before.filter((name) => !after.includes(name))) console.log(`- removed: ${name}`);
for (const name of after.filter((name) => !local.includes(name) && !notShipped.includes(`\`${name}\``))) {
  console.log(`- neither shipped nor in the adapter's Skills not shipped table: ${name}`);
}

console.log("\n## Upstream agents\n");
console.log(git("diff", "--stat", baseline, target, "--", "pstack/agents").trim() || "unchanged");

console.log("\n## Backticked names added to shipped skills that the adapter never mentions\n");
const added = lines(git("diff", "-U0", baseline, target, "--", ...vendored.map((name) => `:(glob)pstack/skills/${name}/**/*.md`)))
  .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
  .join("\n");
const unmapped = new Set([...added.matchAll(/`([^`\n]{2,60})`/g)].map((match) => match[1]).filter((name) => !adapter.includes(name)));
console.log([...unmapped].sort().map((name) => `- \`${name}\``).join("\n") || "none");
