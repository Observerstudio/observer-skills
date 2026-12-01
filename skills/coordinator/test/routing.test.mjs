import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, globSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const coordinator = join(here, "..");
const routing = JSON.parse(readFileSync(join(coordinator, "routing.json"), "utf8")).routes;

const ROWS = ["idea", "plan", "build", "rework", "diag", "screen", "gate", "bug", "tickets", "promotion", "research", "human-steps"];
const EVIDENCE = new Set(["brief", "gateComment", "handoff"]);

function skillExists(name) {
  const roots = [
    join(homedir(), ".agents", "skills", name, "SKILL.md"),
    join(homedir(), ".claude", "skills", name, "SKILL.md"),
  ];
  const globs = [
    join(homedir(), ".claude", "plugins", "cache", "*", "*", "*", "skills", name, "SKILL.md"),
    join(homedir(), ".claude", "plugins", "marketplaces", "*", "skills", name, "SKILL.md"),
    join(homedir(), ".claude", "plugins", "marketplaces", "*", "*", "skills", name, "SKILL.md"),
  ];
  return [...roots, ...globs.flatMap((g) => globSync(g))].some((p) => {
    try {
      readFileSync(p);
      return true;
    } catch {
      return false;
    }
  });
}

test("routing.json names exactly the twelve workflow rows", () => {
  assert.deepEqual(Object.keys(routing).sort(), [...ROWS].sort());
});

test("every route says when it applies and every skill has a known evidence kind", () => {
  for (const [row, route] of Object.entries(routing)) {
    assert.ok(route.when, `${row}: no when`);
    for (const skill of route.skills) {
      const [kind] = Object.keys(skill.evidence ?? {});
      assert.ok(EVIDENCE.has(kind), `${row}/${skill.name}: evidence must be brief, gateComment or handoff`);
      if (skill.lane) assert.equal(kind, "brief", `${row}/${skill.name}: a lane skill leaves a brief line`);
    }
  }
});

test("every skill name resolves on this machine", (t) => {
  if (process.env.CI === "true") {
    t.skip("CI=true: skill directories are the operator's machine, not CI's");
    return;
  }
  const missing = Object.values(routing)
    .flatMap((route) => route.skills.map((s) => s.name))
    .filter((name) => !skillExists(name));
  assert.deepEqual(missing, [], `skills not found: ${missing.join(", ")}`);
});

test("the gate-comment template carries every gate evidence string", () => {
  const template = readFileSync(join(coordinator, "..", "pr-review", "gate-comment.md"), "utf8");
  const required = routing.gate.skills.filter((s) => s.evidence?.gateComment).map((s) => s.evidence.gateComment);
  const missing = required.filter((needle) => !template.includes(needle));
  assert.deepEqual(missing, [], `gate-comment.md is missing: ${missing.join(", ")}`);
});

test("the brief template carries the build route's lane skills and reviewer line", () => {
  const template = readFileSync(join(coordinator, "..", "writing-lane-briefs", "brief-template.md"), "utf8");
  const missing = routing.build.skills
    .filter((s) => s.lane)
    .map((s) => s.name)
    .filter((name) => !template.includes(name));
  assert.deepEqual(missing, [], `brief-template.md is missing: ${missing.join(", ")}`);
  assert.ok(template.includes("Route:"), "brief-template.md has no Route: line");
  assert.ok(template.includes("Another agent will review your work"));
});

test("the rendered routing tables are current", () => {
  execFileSync(process.execPath, [join(coordinator, "scripts", "render-routing.mjs"), "--check"], { encoding: "utf8" });
});

test("editing routing.json without re-rendering fails the render check", () => {
  const dir = mkdtempSync(join(tmpdir(), "routing-stale-"));
  cpSync(join(coordinator, "routing.json"), join(dir, "routing.json"));
  cpSync(join(coordinator, "SKILL.md"), join(dir, "SKILL.md"));
  cpSync(join(coordinator, "scripts"), join(dir, "scripts"), { recursive: true });

  const changed = JSON.parse(readFileSync(join(dir, "routing.json"), "utf8"));
  changed.routes.build.when = "a stale table check";
  writeFileSync(join(dir, "routing.json"), JSON.stringify(changed, null, 2));

  assert.throws(
    () => execFileSync(process.execPath, [join(dir, "scripts", "render-routing.mjs"), "--check"], { encoding: "utf8", stdio: "pipe" }),
    /stale/,
  );
});
