#!/usr/bin/env node
// gate-guard: `gh pr merge` must pin --match-head-commit, and the PR must already carry one
// gate comment for that head: Route: gate plus every gateComment evidence string in routing.json.
// PreToolUse on Bash. Exit 2 blocks the merge and shows stderr; 0 allows it.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROUTING = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "routing.json"), "utf8")).routes;
const GATE_EVIDENCE = (ROUTING.gate?.skills ?? []).filter((s) => s.evidence?.gateComment).map((s) => s.evidence.gateComment);
const isGateRoute = (body) => /^[*`\s]*Route:\s*[*`]*\s*gate\b/im.test(body);

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0);
}

const cmd = input.tool_input?.command ?? "";
const segments = cmd
  .split(/\|\||&&|[;|\n]/)
  .map((s) => s.trim())
  .filter(Boolean);

const merge = segments.find((segment) => {
  const words = segment.split(/\s+/);
  return words[0] === "gh" && words[1] === "pr" && words[2] === "merge";
});

if (!merge) process.exit(0); // `grep "gh pr merge"` or `echo hc send` never gets here

if (process.env.OBSERVER_SKILL_GUARD === "off") {
  process.stderr.write("gate-guard: OBSERVER_SKILL_GUARD=off, allowing merge unchecked\n");
  process.exit(0);
}

const words = merge.split(/\s+/);
const block = (message) => {
  process.stderr.write(`GATE GUARD blocked this merge:\n${message}\nFix the gate record (or, in an emergency, OBSERVER_SKILL_GUARD=off).\n`);
  process.exit(2);
};

// --match-head-commit <sha> or --match-head-commit=<sha>; a merge without it is refused.
const pinIndex = words.findIndex((w) => w === "--match-head-commit" || w.startsWith("--match-head-commit="));
const pin = pinIndex === -1 ? "" : words[pinIndex].includes("=") ? words[pinIndex].split("=").slice(1).join("=") : words[pinIndex + 1] ?? "";
if (!/^[0-9a-f]{7,40}$/i.test(pin)) {
  block("this merge does not pin --match-head-commit <sha>. Repo rule: every merge is pinned to the gated head.");
}

// The PR ref is the first token after `merge` that is not a flag or the flag's value.
const args = words.slice(3);
const ref = args.find((w, i) => !w.startsWith("-") && !(i > 0 && args[i - 1] === "--match-head-commit") && !w.includes("=")) ?? "";
const repoIndex = args.findIndex((w) => w === "--repo" || w === "-R" || w.startsWith("--repo="));
const repo = repoIndex === -1 ? "" : args[repoIndex].includes("=") ? args[repoIndex].split("=")[1] : args[repoIndex + 1] ?? "";

let pr;
try {
  pr = JSON.parse(
    execFileSync("gh", ["pr", "view", ...(ref ? [ref] : []), "--json", "comments,headRefOid,url", ...(repo ? ["--repo", repo] : [])], {
      cwd: input.cwd || process.cwd(),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }),
  );
} catch (error) {
  block(`could not read the PR's comments with gh: ${String(error.stderr || error.message).trim().split("\n")[0]}`);
}

const head = String(pr.headRefOid ?? "");
if (!head.toLowerCase().startsWith(pin.toLowerCase())) {
  block(`--match-head-commit ${pin} is not PR head ${head.slice(0, 12)}. Merge the gated head.`);
}

const short = head.slice(0, 7).toLowerCase();
const comments = (pr.comments ?? []).map((c) => String(c.body ?? ""));
const matching = comments.find((body) => {
  const lower = body.toLowerCase();
  return (
    isGateRoute(body) &&
    GATE_EVIDENCE.every((needle) => body.toLowerCase().includes(needle.toLowerCase())) &&
    lower.includes(short)
  );
});

if (!matching) {
  const body = comments.find(isGateRoute) ?? comments.join("\n\n");
  const missing = [];
  if (!isGateRoute(body)) missing.push("Route: gate");
  for (const needle of GATE_EVIDENCE) if (!body.toLowerCase().includes(needle.toLowerCase())) missing.push(needle);
  if (!body.toLowerCase().includes(short)) missing.push(`head ${short}`);
  block(`${pr.url ?? "the PR"} has no gate comment for head ${short} with: ${missing.join(", ") || "the required evidence"}.`);
}

process.exit(0);
