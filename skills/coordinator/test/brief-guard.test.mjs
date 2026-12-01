import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const hook = join(here, "..", "hooks", "brief-guard.mjs");

function run(command, env = {}) {
  return runHook(hook, command, env);
}

function runHook(hookPath, command, env = {}) {
  return spawnSync(process.execPath, [hookPath], {
    input: JSON.stringify({ tool_input: { command }, cwd: process.cwd() }),
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

// A copy of the hook beside an unreadable routing.json, so the fail-closed path is testable.
function corruptRoutingHook() {
  const dir = mkdtempSync(join(tmpdir(), "brief-guard-corrupt-"));
  cpSync(join(here, "..", "hooks"), join(dir, "hooks"), { recursive: true });
  writeFileSync(join(dir, "routing.json"), "{ this is not json");
  return join(dir, "hooks", "brief-guard.mjs");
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

// R1 attacks: text inside quotes/heredocs is not a dispatch; wrappers must not skip the guard.
test("a quoted hc send is not a dispatch", () => {
  const r = run('echo "done; hc send p /tmp/BRIEF-9.md"');
  assert.equal(r.status, 0, r.stderr);
});

test("a heredoc containing hc send is not a dispatch", () => {
  const path = brief(valid({ route: "" }));
  const r = run(`cat <<EOF\nhc send p ${path}\nEOF`);
  assert.equal(r.status, 0, r.stderr);
});

for (const [name, wrap] of [
  ["a VAR= prefix", (p) => `FOO=1 hc send p ${p}`],
  ["an absolute hc path", (p) => `/opt/homebrew/bin/hc send p ${p}`],
  ["env", (p) => `env hc send p ${p}`],
  ["parentheses", (p) => `(hc send p ${p})`],
  ["braces", (p) => `{ hc send p ${p}; }`],
  ["bash -c", (p) => `bash -c "hc send p ${p}"`],
  ["herdr behind a VAR= prefix", (p) => `FOO=1 herdr agent prompt p ${p}`],
  ["herdr behind bash -c", (p) => `bash -c "herdr agent prompt p ${p}"`],
]) {
  test(`${name} still reaches the brief guard`, () => {
    const path = brief(valid({ route: "" }));
    const r = run(wrap(path));
    assert.equal(r.status, 2, r.stderr);
  });
}

test("a corrupt routing.json blocks a guarded dispatch with the fix message", () => {
  const path = brief(valid());
  const r = runHook(corruptRoutingHook(), `hc send p ${path}`);
  assert.equal(r.status, 2);
  assert.match(r.stderr, /routing\.json unreadable:.*OBSERVER_SKILL_GUARD=off/);
});

test("a corrupt routing.json does not touch an unguarded command", () => {
  const r = runHook(corruptRoutingHook(), "ls");
  assert.equal(r.status, 0, r.stderr);
});

// R2 attacks: leading shell keywords and herdr global options must not hide a dispatch.
for (const [name, wrap] of [
  ["do", (p) => `do hc send p ${p}`],
  ["for/do", (p) => `for n in 5 6; do hc send p ${p}; done`],
  ["if/then", (p) => `if x; then hc send p ${p}; fi`],
  ["sudo", (p) => `sudo hc send p ${p}`],
  ["nohup", (p) => `nohup hc send p ${p}`],
  ["time", (p) => `time hc send p ${p}`],
  ["herdr --session before the subcommand", (p) => `herdr --session s agent prompt p "read ${p}"`],
  ["herdr --machine before the subcommand", (p) => `herdr --machine m agent prompt p "read ${p}"`],
  ["herdr --remote before the subcommand", (p) => `herdr --remote r agent prompt p "read ${p}"`],
]) {
  test(`${name} still reaches the brief guard`, () => {
    const path = brief(valid({ route: "" }));
    const r = run(wrap(path));
    assert.equal(r.status, 2, r.stderr);
  });
}

// R3 attacks: a dispatch in an if/while/until condition, and the other reserved-word positions.
for (const [name, wrap] of [
  ["if condition", (p) => `if hc send p ${p}; then echo; fi`],
  ["while condition", (p) => `while hc send p ${p}; do :; done`],
  ["until condition", (p) => `until hc send p ${p}; do :; done`],
  ["if negation condition", (p) => `if ! hc send p ${p}; then echo; fi`],
  ["coproc", (p) => `coproc hc send p ${p}`],
  ["case arm", (p) => `case x in y) hc send p ${p};; esac`],
  ["select body", (p) => `select x in a b; do hc send p ${p}; done`],
  ["function body", (p) => `function f { hc send p ${p}; }`],
  ["[[ … ]] && dispatch", (p) => `[[ -n x ]] && hc send p ${p}`],
]) {
  test(`${name} still reaches the brief guard`, () => {
    const path = brief(valid({ route: "" }));
    const r = run(wrap(path));
    assert.equal(r.status, 2, r.stderr);
  });
}

test("quoted conditional dispatch forms are not dispatches", () => {
  const path = brief(valid({ route: "" }));
  for (const command of [
    `echo "if hc send p ${path}; then echo; fi"`,
    `echo "while hc send p ${path}; do :; done"`,
    `echo "until hc send p ${path}; do :; done"`,
    `echo "if ! hc send p ${path}; then echo; fi"`,
    `echo "coproc hc send p ${path}"`,
  ]) {
    const r = run(command);
    assert.equal(r.status, 0, `${command}: ${r.stderr}`);
  }
});
