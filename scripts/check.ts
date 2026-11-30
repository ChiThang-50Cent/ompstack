#!/usr/bin/env bun

// Checks the shipped skills, agents, and rules: frontmatter parses as strict YAML, and every skill, playbook, agent,
// and bundled-file reference resolves to this package or to a row in the pstack-omp adapter's mapping tables.
// Exits 1 when anything drifts.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, dirname, join, relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const ADAPTER = join(ROOT, "skills", "pstack-omp", "SKILL.md");
const POTETO = join(ROOT, "skills", "poteto-mode", "SKILL.md");
const PLAYBOOKS = join(ROOT, "skills", "poteto-mode", "playbooks");

const SKILL_REFS = [
  /the \*\*([a-z0-9-]+)\*\* skill/g,
  /\*\*(principle-[a-z0-9-]+)\*\*/g,
  /skill:\/\/([a-z0-9-]+)(?![\w<-])/g,
  /\/skill:([a-z0-9-]+)(?![\w<-])/g,
  /`\/([a-z][a-z0-9-]*)`/g,
];
const PRINCIPLE_REF = /the \*\*([a-z0-9-]+)\*\* principle skill/g;
const SKILL_PATH = /skill:\/\/([a-z0-9-]+)\/([\w./-]*\w)/g;
const BUNDLED_PATH = /(?<![\w/.-])((?:playbooks|references)\/[\w-]+\.(?:md|tsv))\b/g;
const LINK = /\]\(<?([^)\s#>]+)[^)]*\)/g;
const SUBAGENT_TYPE = /subagent_type: "?([\w-]+)/g;
const BACKTICKED = /`([^`]+)`/g;

const problems: string[] = [];
const fail = (path: string, message: string) => problems.push(`${relative(ROOT, path)}: ${message}`);
const kebab = (title: string) => title.toLowerCase().replace(/[^a-z0-9\s-]/g, "").trim().replace(/\s+/g, "-");

function section(path: string, heading: string): string {
  const text = readFileSync(path, "utf8");
  const start = text.indexOf(`\n## ${heading}\n`);
  if (start < 0) {
    fail(path, `has no "## ${heading}" section`);
    return "";
  }
  const end = text.indexOf("\n## ", start + 1);
  return text.slice(start, end < 0 ? undefined : end);
}

function column(table: string, index: number): string[] {
  return table
    .split("\n")
    .filter((line) => line.startsWith("|"))
    .flatMap((line) => [...(line.split("|")[index + 1] ?? "").matchAll(BACKTICKED)].map((match) => match[1]));
}

function frontmatter(path: string): Record<string, unknown> {
  const match = readFileSync(path, "utf8").match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!match) {
    fail(path, "has no frontmatter");
    return {};
  }
  try {
    const data: unknown = Bun.YAML.parse(match[1]);
    if (data && typeof data === "object" && !Array.isArray(data)) return data as Record<string, unknown>;
    fail(path, "frontmatter is not a mapping");
  } catch (error) {
    fail(path, `frontmatter is not strict YAML (${(error as Error).message}); quote values that contain ": "`);
  }
  return {};
}

function requireText(path: string, data: Record<string, unknown>, key: string, expected?: string) {
  const value = data[key];
  if (typeof value !== "string" || value.trim() === "") fail(path, `frontmatter needs a "${key}" string`);
  else if (expected !== undefined && value !== expected) fail(path, `frontmatter ${key} "${value}" should be "${expected}"`);
}

function markdownFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { recursive: true, encoding: "utf8" })
    .filter((path) => path.endsWith(".md") && !path.split("/").includes("node_modules"))
    .map((path) => join(ROOT, dir, path))
    .sort();
}

const skillDirs = readdirSync(join(ROOT, "skills")).sort();
const skills = skillDirs.filter((name) => existsSync(join(ROOT, "skills", name, "SKILL.md")));
const agents = readdirSync(join(ROOT, "agents"))
  .filter((name) => name.endsWith(".md"))
  .map((name) => name.slice(0, -3))
  .sort();
const playbooks = readdirSync(PLAYBOOKS)
  .filter((name) => name.endsWith(".md"))
  .map((name) => name.slice(0, -3))
  .sort();

for (const name of skillDirs) {
  if (!skills.includes(name)) fail(join(ROOT, "skills", name), "is a skill folder without SKILL.md");
}

const unshipped = new Set(column(section(ADAPTER, "Skills not shipped"), 0));
const cursorNames = new Set(column(section(ADAPTER, "Tools"), 0).map((name) => name.replace(/^\//, "")));
const knownSkills = new Set([...skills, ...unshipped, ...cursorNames]);
const mappedSubagentTypes = new Set(
  column(section(ADAPTER, "Subagent fields"), 0).flatMap((cell) => [...cell.matchAll(SUBAGENT_TYPE)].map((m) => m[1])),
);

for (const name of unshipped) {
  if (skills.includes(name)) fail(ADAPTER, `lists shipped skill "${name}" under Skills not shipped`);
}
for (const name of column(section(ADAPTER, "Models"), 1)) {
  // `task` is OMP's bundled agent, named in "never the default `task` agent".
  if (!agents.includes(name) && name !== "task") {
    fail(ADAPTER, `maps a role to agent "${name}", which agents/ does not ship`);
  }
}

for (const name of skills) {
  const path = join(ROOT, "skills", name, "SKILL.md");
  const data = frontmatter(path);
  requireText(path, data, "name", name);
  requireText(path, data, "description");
}
for (const name of agents) {
  const path = join(ROOT, "agents", `${name}.md`);
  const data = frontmatter(path);
  requireText(path, data, "name", name);
  requireText(path, data, "description");
  const autoload = data.autoloadSkills;
  const autoloadNames = typeof autoload === "string" ? autoload.split(",") : Array.isArray(autoload) ? autoload : [];
  for (const skill of autoloadNames.map((entry) => String(entry).trim())) {
    if (!skills.includes(skill)) fail(path, `autoloads skill "${skill}", which skills/ does not ship`);
  }
}
for (const path of markdownFiles("rules")) requireText(path, frontmatter(path), "description");

// The index is the section's last line: "Investigation, Bug fix, ..., Opening a PR."
const indexLine = section(POTETO, "Playbooks").trim().split("\n").at(-1) ?? "";
const indexed = indexLine.replace(/\.$/, "").split(", ").map(kebab);
for (const name of indexed) {
  if (!playbooks.includes(name)) fail(POTETO, `indexes playbook "${name}", but playbooks/${name}.md does not exist`);
}
for (const name of playbooks) {
  if (!indexed.includes(name)) fail(join(PLAYBOOKS, `${name}.md`), "is missing from poteto-mode's Playbooks index");
}

const principles = section(POTETO, "Principles").matchAll(/^- \*\*(.+?)\.?\*\*(?: \(\*\*(principle-[a-z0-9-]+)\*\*\))?/gm);
for (const { 1: title, 2: explicit } of principles) {
  const name = explicit ?? `principle-${kebab(title)}`;
  if (!knownSkills.has(name)) fail(POTETO, `indexes principle "${title}" as ${name}, which is neither shipped nor mapped`);
}

const files = ["skills", "agents", "rules"].flatMap(markdownFiles);
for (const path of files) {
  const text = readFileSync(path, "utf8");
  const skillRoot = path.startsWith(join(ROOT, "skills"))
    ? join(ROOT, "skills", relative(join(ROOT, "skills"), path).split("/")[0])
    : dirname(path);

  for (const pattern of SKILL_REFS) {
    for (const { 1: name } of text.matchAll(pattern)) {
      if (!knownSkills.has(name)) fail(path, `names skill "${name}", which is neither shipped nor mapped in the adapter`);
    }
  }
  for (const { 1: name } of text.matchAll(PRINCIPLE_REF)) {
    if (!knownSkills.has(`principle-${name}`)) {
      fail(path, `names principle skill "${name}", but principle-${name} is neither shipped nor mapped in the adapter`);
    }
  }
  for (const { 1: name, 2: rest } of text.matchAll(SKILL_PATH)) {
    if (skills.includes(name) && !existsSync(join(ROOT, "skills", name, rest))) {
      fail(path, `names skill://${name}/${rest}, which does not exist`);
    }
  }
  for (const { 1: rest } of text.matchAll(BUNDLED_PATH)) {
    if (!existsSync(join(dirname(path), rest)) && !existsSync(join(skillRoot, rest))) {
      fail(path, `names ${rest}, which exists neither beside it nor in ${relative(ROOT, skillRoot)}`);
    }
  }
  for (const { 1: href } of text.matchAll(LINK)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(href) || !/[./]/.test(href) || existsSync(join(dirname(path), href))) continue;
    const linkedSkill = href.match(/(?:^|\/)([^/]+)\/SKILL\.md$/)?.[1];
    if (linkedSkill === undefined || !unshipped.has(linkedSkill)) fail(path, `links to ${href}, which does not exist`);
  }
  for (const { 1: name } of text.matchAll(SUBAGENT_TYPE)) {
    if (!agents.includes(name) && !mappedSubagentTypes.has(name)) {
      fail(path, `names subagent_type "${name}", which is neither shipped nor mapped in the adapter`);
    }
  }
}

if (problems.length > 0) {
  console.error(problems.join("\n"));
  console.error(`\n${problems.length} problem(s).`);
  process.exit(1);
}
console.log(
  `ok: ${skills.length} skills, ${agents.length} agents, ${playbooks.length} playbooks, ${files.length} markdown files (${basename(ROOT)})`,
);
