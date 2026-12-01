import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const hook = join(here, "..", "hooks", "gate-guard.mjs");
const HEAD = "5389fd9fe8f0f478e4b386e3172341a03f0c972b";

const fakeBin = mkdtempSync(join(tmpdir(), "gate-guard-bin-"));
const fakeGh = join(fakeBin, "gh");
writeFileSync(fakeGh, '#!/bin/sh\ncat "$FAKE_PR_JSON"\n');
chmodSync(fakeGh, 0o755);

function run(command, { pr, env = {} } = {}) {
  return runHook(hook, command, { pr, env });
}

function runHook(hookPath, command, { pr, env = {} } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "gate-guard-pr-"));
  const json = join(dir, "pr.json");
  writeFileSync(json, JSON.stringify(pr ?? {}));
  return spawnSync(process.execPath, [hookPath], {
    input: JSON.stringify({ tool_input: { command }, cwd: process.cwd() }),
    encoding: "utf8",
    env: { ...process.env, FAKE_PR_JSON: json, PATH: `${fakeBin}:${process.env.PATH}`, ...env },
  });
}

// A copy of the hook beside an unreadable routing.json, so the fail-closed path is testable.
function corruptRoutingHook() {
  const dir = mkdtempSync(join(tmpdir(), "gate-guard-corrupt-"));
  cpSync(join(here, "..", "hooks"), join(dir, "hooks"), { recursive: true });
  writeFileSync(join(dir, "routing.json"), "{ this is not json");
  return join(dir, "hooks", "gate-guard.mjs");
}

const gateBody = (head = "5389fd9", extra = {}) =>
  [
    "Route: gate",
    `## ✅ Gate: MERGE · \`${head}\``,
    "",
    extra.codeReview ?? "### code-review",
    "Standards ✅ · Spec ✅",
    "",
    extra.ponytailReview ?? "### ponytail-review",
    "No over-engineering found.",
    "",
    extra.mergeRisk ?? "Merge risk: low — one file, covered by tests.",
    extra.blastRadius ?? "Blast radius: no caller outside the diff; `rg` proved it.",
  ].join("\n");

const pr = (body) => ({ headRefOid: HEAD, url: "https://github.com/Owner/repo/pull/57", comments: [{ body }] });

test("a grep that mentions gh pr merge is not a merge", () => {
  const r = run('grep -n "gh pr merge" scripts/x.sh');
  assert.equal(r.status, 0, r.stderr);
});

test("an echo that mentions gh pr merge is not a merge", () => {
  const r = run("echo gh pr merge 57");
  assert.equal(r.status, 0, r.stderr);
});

test("a merge without --match-head-commit is refused", () => {
  const r = run("gh pr merge 57 --merge");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /match-head-commit/);
});

test("a merge pinned to the gated head with a full gate comment passes", () => {
  const r = run(`gh pr merge 57 --match-head-commit ${HEAD.slice(0, 7)} --merge`, { pr: pr(gateBody()) });
  assert.equal(r.status, 0, r.stderr);
});

test("--match-head-commit=<sha> is accepted", () => {
  const r = run(`gh pr merge 57 --match-head-commit=${HEAD.slice(0, 7)} --merge`, { pr: pr(gateBody()) });
  assert.equal(r.status, 0, r.stderr);
});

test("a gate comment for an older head is refused", () => {
  const r = run(`gh pr merge 57 --match-head-commit ${HEAD.slice(0, 7)} --merge`, { pr: pr(gateBody("abcdef1")) });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /5389fd9/);
});

test("a comment with no Route: gate is refused", () => {
  const r = run(`gh pr merge 57 --match-head-commit ${HEAD.slice(0, 7)} --merge`, {
    pr: pr(gateBody().replace("Route: gate\n", "")),
  });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Route: gate/);
});

test("a gate comment missing a required evidence section is refused by name", () => {
  const r = run(`gh pr merge 57 --match-head-commit ${HEAD.slice(0, 7)} --merge`, {
    pr: pr(gateBody("5389fd9", { codeReview: "### standards" })),
  });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /## code-review/);
});

test("a pin that is not the PR head is refused", () => {
  const r = run(`gh pr merge 57 --match-head-commit deadbee --merge`, { pr: pr(gateBody()) });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /not PR head/);
});

test("a promotion still needs the gate comment", () => {
  const r = run(`gh pr merge 57 --base staging --match-head-commit ${HEAD.slice(0, 7)} --merge`, {
    pr: pr(gateBody().replace("Route: gate\n", "")),
  });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /Route: gate/);
});

test("a promotion with the gate comment passes", () => {
  const r = run(`gh pr merge 57 --base staging --match-head-commit ${HEAD.slice(0, 7)} --merge`, { pr: pr(gateBody()) });
  assert.equal(r.status, 0, r.stderr);
});

test("OBSERVER_SKILL_GUARD=off allows it and says so", () => {
  const r = run("gh pr merge 57 --merge", { pr: pr(gateBody()), env: { OBSERVER_SKILL_GUARD: "off" } });
  assert.equal(r.status, 0);
  assert.match(r.stderr, /off/);
});

// R1 attacks: text inside quotes/heredocs is not a command; wrappers and gh flags must not skip the guard.
test("a quoted gh pr merge is not a merge", () => {
  const r = run('echo "done; gh pr merge 5"');
  assert.equal(r.status, 0, r.stderr);
});

test("a heredoc containing gh pr merge is not a merge", () => {
  const r = run("cat <<EOF\ngh pr merge 5\nEOF");
  assert.equal(r.status, 0, r.stderr);
});

for (const [name, command] of [
  ["gh -R before the subcommand", "gh -R o/r pr merge 5"],
  ["a VAR= prefix", "FOO=1 gh pr merge 5"],
  ["an absolute gh path", "/opt/homebrew/bin/gh pr merge 5"],
  ["env", "env gh pr merge 5"],
  ["parentheses", "(gh pr merge 5)"],
  ["braces", "{ gh pr merge 5; }"],
  ["bash -c", 'bash -c "gh pr merge 5"'],
  ["gh api", "gh api -X PUT repos/o/r/pulls/5/merge"],
]) {
  test(`${name} still reaches the guard`, () => {
    const r = run(command);
    assert.equal(r.status, 2, r.stderr);
  });
}

test("a corrupt routing.json blocks a guarded merge with the fix message", () => {
  const r = runHook(corruptRoutingHook(), "gh pr merge 5 --merge");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /routing\.json unreadable:.*OBSERVER_SKILL_GUARD=off/);
});

test("a corrupt routing.json does not touch an unguarded command", () => {
  const r = runHook(corruptRoutingHook(), "ls");
  assert.equal(r.status, 0, r.stderr);
});

test("garbage stdin still fails open", () => {
  const r = spawnSync(process.execPath, [hook], { input: "not json", encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
});

test("the PR ref is read after --match-head-commit, not as its value", () => {
  const r = run(`gh pr merge --match-head-commit ${HEAD.slice(0, 7)} 57 --merge`, { pr: pr(gateBody()) });
  assert.equal(r.status, 0, r.stderr);
});

test("a global -R before the subcommand still finds the gate comment", () => {
  const r = run(`gh -R Owner/repo pr merge 57 --match-head-commit ${HEAD.slice(0, 7)} --merge`, { pr: pr(gateBody()) });
  assert.equal(r.status, 0, r.stderr);
});

// R2 attacks: leading shell keywords and herdr global options must not hide the merge.
for (const [name, command] of [
  ["for/do", "for n in 5 6; do gh pr merge $n; done"],
  ["while/do", "while true; do gh pr merge 5; done"],
  ["if/then", "if x; then gh pr merge 5; fi"],
  ["negation", "! gh pr merge 5"],
  ["sudo", "sudo gh pr merge 5"],
  ["nohup", "nohup gh pr merge 5"],
  ["time", "time gh pr merge 5"],
]) {
  test(`${name} still reaches the gate guard`, () => {
    const r = run(command);
    assert.equal(r.status, 2, r.stderr);
  });
}

// R3 attacks: a command in an if/while/until condition, and the other reserved-word positions.
for (const [name, command] of [
  ["if condition", "if gh pr merge 5; then echo; fi"],
  ["while condition", "while gh pr merge 5; do :; done"],
  ["until condition", "until gh pr merge 5; do :; done"],
  ["if negation condition", "if ! gh pr merge 5; then echo; fi"],
  ["coproc", "coproc gh pr merge 5"],
  ["case arm", "case x in y) gh pr merge 5;; esac"],
  ["select body", "select x in a b; do gh pr merge 5; done"],
  ["function body", "function f { gh pr merge 5; }"],
  ["[[ … ]] && merge", "[[ -n x ]] && gh pr merge 5"],
  ["brace group", "{ gh pr merge 5; }"],
]) {
  test(`${name} still reaches the gate guard`, () => {
    const r = run(command);
    assert.equal(r.status, 2, r.stderr);
  });
}

test("quoted conditional forms are not merges", () => {
  for (const command of [
    'echo "if gh pr merge 5; then echo; fi"',
    'echo "while gh pr merge 5; do :; done"',
    'echo "until gh pr merge 5; do :; done"',
    'echo "if ! gh pr merge 5; then echo; fi"',
    'echo "coproc gh pr merge 5"',
  ]) {
    const r = run(command);
    assert.equal(r.status, 0, `${command}: ${r.stderr}`);
  }
});
