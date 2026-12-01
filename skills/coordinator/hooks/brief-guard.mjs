#!/usr/bin/env node
// brief-guard: a lane dispatch that names a BRIEF-/REWORK-/DIAG-*.md file must use a route from
// routing.json and carry what that route requires. PreToolUse on Bash.
// Exit 2 blocks the tool call and shows stderr to the agent; 0 allows it.
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROUTING = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "routing.json"), "utf8")).routes;
const REVIEW_LINE = "Another agent will review your work";
const BRIEF_PATH = /[^\s"'`;|&]*(?:BRIEF|REWORK|DIAG)-[^\s"'`;|&]*\.md/g;

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8"));
} catch {
  process.exit(0); // not a hook payload: never break a session over parsing
}

const cmd = input.tool_input?.command ?? "";

// A pipeline segment's first word decides the program. `grep "hc send" x` is not a dispatch.
function segments(command) {
  return command
    .split(/\|\||&&|[;|\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
}

const dispatches = segments(cmd).filter((segment) => {
  const words = segment.split(/\s+/);
  if (words[0] === "hc") return words[1] === "send";
  if (words[0] === "herdr") return words[1] === "agent" && words[2] === "prompt";
  return false;
});

if (!dispatches.length) process.exit(0);

if (process.env.OBSERVER_SKILL_GUARD === "off") {
  process.stderr.write("brief-guard: OBSERVER_SKILL_GUARD=off, allowing dispatch unchecked\n");
  process.exit(0);
}

const paths = [...new Set(dispatches.flatMap((s) => s.match(BRIEF_PATH) ?? []).map((p) => p.replace(/^~/, homedir())))];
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
    const skillsBlock =
      skillsAt === -1
        ? ""
        : text.slice(skillsAt).split(/\n\s*\n/)[0];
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
  process.stderr.write(`BRIEF GUARD blocked this dispatch:\n- ${problems.join("\n- ")}\nFix the brief (or, in an emergency, OBSERVER_SKILL_GUARD=off).\n`);
  process.exit(2);
}
process.exit(0);
