import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const hook = join(here, "..", "hooks", "brief-guard.mjs");

function run(command, env = {}) {
  return spawnSync(process.execPath, [hook], {
    input: JSON.stringify({ tool_input: { command }, cwd: process.cwd() }),
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

function brief(body) {
  const dir = mkdtempSync(join(tmpdir(), "brief-guard-"));
  const path = join(dir, "BRIEF-130.md");
  writeFileSync(path, body);
  return path;
}

const valid = (overrides = {}) =>
  [
    "# Test brief (#130)",
    "",
    overrides.route ?? "Route: build (tooling)",
    "**Another agent will review your work.** Evidence for every claim.",
    "",
    "## Skills to load",
    overrides.skills ?? "`tdd`, `verification-before-completion`, `ponytail-review`, `pr`",
    "",
    "Work.",
    "",
    overrides.finish ?? "LANE-DONE-130 — feat/x 1f7ab65 (uncommitted) done",
  ].join("\n");

test("a grep that mentions hc send is not a dispatch", () => {
  const r = run('grep -n "hc send" notes.md');
  assert.equal(r.status, 0, r.stderr);
});

test("an echo that mentions hc send is not a dispatch", () => {
  const r = run("echo hc send");
  assert.equal(r.status, 0, r.stderr);
});

test("a dispatch that names no brief file passes", () => {
  const r = run('hc send lane "continue with the next step"');
  assert.equal(r.status, 0, r.stderr);
});

test("a valid build brief passes", () => {
  const path = brief(valid());
  const r = run(`hc send lane "read ${path}"`);
  assert.equal(r.status, 0, r.stderr);
});

test("a herdr agent prompt is checked too", () => {
  const path = brief(valid({ route: "Route: diag" }));
  const r = run(`herdr agent prompt lane "read ${path}"`);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /diagnosing-bugs/);
});

test("a brief with no Route line is refused", () => {
  const path = brief(valid({ route: "" }));
  const r = run(`hc send lane "read ${path}"`);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /no "Route: <row>" line/);
});

test("a brief naming an unknown route is refused and lists the rows", () => {
  const path = brief(valid({ route: "Route: nonsense" }));
  const r = run(`hc send lane "read ${path}"`);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /nonsense/);
  assert.match(r.stderr, /build/);
});

test("a build brief missing a required lane skill is refused by name", () => {
  const path = brief(valid({ skills: "`tdd`, `verification-before-completion`, `pr`" }));
  const r = run(`hc send lane "read ${path}"`);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /ponytail-review/);
});

test("a brief missing the reviewer line is refused", () => {
  const path = brief(valid().replace("**Another agent will review your work.** Evidence for every claim.", ""));
  const r = run(`hc send lane "read ${path}"`);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Another agent will review your work/);
});

test("a brief with no finish line is refused", () => {
  const path = brief(valid({ finish: "" }));
  const r = run(`hc send lane "read ${path}"`);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /LANE-DONE/);
});

test("OBSERVER_SKILL_GUARD=off allows it and says so", () => {
  const path = brief(valid({ route: "" }));
  const r = run(`hc send lane "read ${path}"`, { OBSERVER_SKILL_GUARD: "off" });
  assert.equal(r.status, 0);
  assert.match(r.stderr, /OFF|off/);
});
