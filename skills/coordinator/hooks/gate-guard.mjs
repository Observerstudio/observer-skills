#!/usr/bin/env node
// gate-guard: `gh pr merge` (and `gh api … pulls/<n>/merge`) must pin the head, and the PR must
// already carry one gate comment for that head: Route: gate plus every gateComment evidence string
// in routing.json. PreToolUse on Bash. Exit 2 blocks the merge and shows stderr; 0 allows it.
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { shellCommands, commandPath } from "./shell-commands.mjs";

const ROUTING_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "routing.json");
const isGateRoute = (body) => /^[*`\s]*Route:\s*[*`]*\s*gate\b/im.test(body);

function loadRouting() {
  try {
    return JSON.parse(readFileSync(ROUTING_PATH, "utf8")).routes;
  } catch (error) {
    process.stderr.write(
      `GATE GUARD blocked this merge:\nrouting.json unreadable: ${error.message}; fix it or set OBSERVER_SKILL_GUARD=off\n`,
    );
    process.exit(2);
  }
}

function flagValue(words, names) {
  for (let i = 0; i < words.length; i++) {
    for (const name of names) {
      if (words[i] === name) return words[i + 1] ?? "";
      if (words[i].startsWith(`${name}=`)) return words[i].slice(name.length + 1);
    }
  }
  return "";
}

function findMerge(commands) {
  for (const words of commands) {
    if (words[0] !== "gh") continue;
    const path = commandPath(words);
    if (path[0] === "pr" && path[1] === "merge") return { kind: "pr", words, path };
    if (path[0] !== "api") continue;
    const token = words.find((word) => /(^|\/)pulls\/\d+\/merge(?:$|[/?#])/.test(word));
    if (token) return { kind: "api", words, path, token };
  }
  return null;
}

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0); // bad payload: fail open, a hook crash must not stop every Bash call
}

const merge = findMerge(shellCommands(input.tool_input?.command ?? ""));
if (!merge) process.exit(0); // no guarded command: routing.json is never read

if (process.env.OBSERVER_SKILL_GUARD === "off") {
  process.stderr.write("gate-guard: OBSERVER_SKILL_GUARD=off, allowing merge unchecked\n");
  process.exit(0);
}

const ROUTING = loadRouting();
const GATE_EVIDENCE = (ROUTING.gate?.skills ?? [])
  .filter((skill) => skill.evidence?.gateComment)
  .map((skill) => skill.evidence.gateComment);
const block = (message) => {
  process.stderr.write(`GATE GUARD blocked this merge:\n${message}\nFix the gate record (or, in an emergency, OBSERVER_SKILL_GUARD=off).\n`);
  process.exit(2);
};

let pin = "";
let ref = "";
let repo = "";
if (merge.kind === "pr") {
  const pinIndex = merge.words.findIndex((word) => word === "--match-head-commit" || word.startsWith("--match-head-commit="));
  pin =
    pinIndex === -1
      ? ""
      : merge.words[pinIndex].includes("=")
        ? merge.words[pinIndex].split("=").slice(1).join("=")
        : merge.words[pinIndex + 1] ?? "";
  if (!/^[0-9a-f]{7,40}$/i.test(pin)) {
    block("this merge does not pin --match-head-commit <sha>. Repo rule: every merge is pinned to the gated head.");
  }
  ref = merge.path[2] ?? "";
  repo = flagValue(merge.words, ["--repo", "-R"]);
} else {
  pin = merge.words.map((word) => word.match(/sha=([0-9a-f]{7,40})$/i)?.[1]).find(Boolean) ?? "";
  if (!pin) {
    block("this gh api merge does not pin sha=<sha>; pass -f sha=<gated head> (or use gh pr merge with --match-head-commit).");
  }
  const match = merge.token.match(/(?:repos\/([^/]+\/[^/]+)\/)?pulls\/(\d+)\/merge/);
  ref = match?.[2] ?? "";
  repo = match?.[1] || flagValue(merge.words, ["--repo", "-R"]);
  if (!ref) block("could not read the PR number from this gh api merge path.");
}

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
  block(`the pinned head ${pin} is not PR head ${head.slice(0, 12)}. Merge the gated head.`);
}

const short = head.slice(0, 7).toLowerCase();
const comments = (pr.comments ?? []).map((comment) => String(comment.body ?? ""));
const matching = comments.find((body) => {
  const lower = body.toLowerCase();
  return (
    isGateRoute(body) &&
    GATE_EVIDENCE.every((needle) => lower.includes(needle.toLowerCase())) &&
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
