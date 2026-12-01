#!/usr/bin/env node
// brief-guard: a lane dispatch that names a BRIEF-/REWORK-/DIAG-*.md file must use a route from
// routing.json and carry what that route requires. PreToolUse on Bash.
// Exit 2 blocks the tool call and shows stderr to the agent; 0 allows it.
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { shellCommands, commandPath } from "./shell-commands.mjs";

const ROUTING_PATH = join(dirname(fileURLToPath(import.meta.url)), "..", "routing.json");
const REVIEW_LINE = "Another agent will review your work";
const BRIEF_PATH = /[^\s"'`;|&]*(?:BRIEF|REWORK|DIAG)-[^\s"'`;|&]*\.md/g;

function loadRouting() {
  try {
    return JSON.parse(readFileSync(ROUTING_PATH, "utf8")).routes;
  } catch (error) {
    process.stderr.write(
      `BRIEF GUARD blocked this dispatch:\nrouting.json unreadable: ${error.message}; fix it or set OBSERVER_SKILL_GUARD=off\n`,
    );
    process.exit(2);
  }
}

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0); // bad payload: fail open, a hook crash must not stop every Bash call
}

const cmd = input.tool_input?.command ?? "";

// Only a simple command whose program (basename, after env/VAR=/bash -c unwrapping) is hc/herdr.
const dispatches = shellCommands(cmd).filter((words) => {
  const path = commandPath(words);
  if (words[0] === "hc") return path[0] === "send";
  if (words[0] === "herdr") return path[0] === "agent" && path[1] === "prompt";
  return false;
});

if (!dispatches.length) process.exit(0); // no guarded command: routing.json is never read

if (process.env.OBSERVER_SKILL_GUARD === "off") {
  process.stderr.write("brief-guard: OBSERVER_SKILL_GUARD=off, allowing dispatch unchecked\n");
  process.exit(0);
}

const ROUTING = loadRouting();

const paths = [
  ...new Set(
    dispatches
      .flatMap((words) => words.join(" ").match(BRIEF_PATH) ?? [])
      .map((path) => path.replace(/^~/, homedir())),
  ),
];
if (!paths.length) process.exit(0); // a prompt that names no brief file is not a brief dispatch

const problems = [];
for (const path of paths) {
  if (!existsSync(path)) continue;
  const text = readFileSync(path, "utf8");
  const rel = path.replace(homedir(), "~");

  const route = text.match(/^[*`\s]*Route:\s*[*`]*\s*([a-z][a-z-]*)/m)?.[1];
  if (!route) {
    problems.push(`${rel}: no "Route: <row>" line`);
  } else if (!ROUTING[route]) {
    problems.push(`${rel}: Route "${route}" is not a row in routing.json (${Object.keys(ROUTING).join(", ")})`);
  } else {
    const skillsAt = text.search(/^.*Skills to load.*$/im);
    const skillsBlock = skillsAt === -1 ? "" : text.slice(skillsAt).split(/\n\s*\n/)[0];
    const missing = ROUTING[route].skills
      .filter((s) => s.lane)
      .map((s) => s.name)
      .filter((name) => !new RegExp(`(^|[^a-z0-9-])${name}([^a-z0-9-]|$)`, "i").test(skillsBlock));
    if (missing.length) problems.push(`${rel}: Skills to load is missing ${missing.join(", ")} for route ${route}`);
  }

  if (!text.includes(REVIEW_LINE)) problems.push(`${rel}: missing "${REVIEW_LINE}"`);

  if (!/^[\s*`]*LANE-(DONE|BLOCKED)-[A-Za-z0-9._-]+/m.test(text)) {
    problems.push(`${rel}: no final LANE-DONE-<id> / LANE-BLOCKED-<id> line`);
  }
}

if (problems.length) {
  process.stderr.write(
    `BRIEF GUARD blocked this dispatch:\n- ${problems.join("\n- ")}\nFix the brief (or, in an emergency, OBSERVER_SKILL_GUARD=off).\n`,
  );
  process.exit(2);
}
process.exit(0);
