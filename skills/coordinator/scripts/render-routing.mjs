#!/usr/bin/env node
// Render the routing tables in skills/coordinator/SKILL.md from routing.json.
// One source: add a route or a skill in routing.json, run this, commit both.
//   node scripts/render-routing.mjs           write SKILL.md
//   node scripts/render-routing.mjs --check   exit 1 when SKILL.md is stale
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const routing = JSON.parse(readFileSync(join(root, "routing.json"), "utf8")).routes;
const skillMd = join(root, "SKILL.md");

const check = process.argv.includes("--check");

const routeName = (name) => `\`${name}\``;
const skillCell = (s) => (s.lane ? `**${s.name}**` : s.name);
const clean = (text) => String(text).replaceAll("|", "\\|");

const routeTable = [
  "| Row | When | Skills (bold = lane brief must name it) |",
  "|---|---|---|",
  ...Object.entries(routing).map(
    ([row, route]) => `| ${routeName(row)} | ${clean(route.when)} | ${route.skills.map(skillCell).join(", ")} |`,
  ),
].join("\n");

const pstackTable = [
  "| Row | pstack skills | Model |",
  "|---|---|---|",
  ...Object.entries(routing).flatMap(([row, route]) => {
    const pstack = route.skills.filter((s) => s.name.startsWith("pstack-"));
    if (!pstack.length) return [];
    return [
      `| ${routeName(row)} | ${pstack.map((s) => `\`${s.name}\``).join(", ")} | ${pstack.map((s) => s.model ?? "—").join(", ")} |`,
    ];
  }),
].join("\n");

function replaceBetween(text, start, end, body) {
  const re = new RegExp(`${start}[\\s\\S]*?${end}`);
  if (!re.test(text)) throw new Error(`missing markers ${start} / ${end}`);
  return text.replace(re, `${start}\n${body}\n${end}`);
}

const before = readFileSync(skillMd, "utf8");
let after = replaceBetween(before, "<!-- routing:start -->", "<!-- routing:end -->", routeTable);
after = replaceBetween(after, "<!-- pstack-routing:start -->", "<!-- pstack-routing:end -->", pstackTable);

if (check) {
  if (before !== after) {
    console.error("skills/coordinator/SKILL.md routing tables are stale. Run: node scripts/render-routing.mjs");
    process.exit(1);
  }
  console.log("routing tables ok");
} else {
  writeFileSync(skillMd, after);
  console.log("routing tables rendered");
}
